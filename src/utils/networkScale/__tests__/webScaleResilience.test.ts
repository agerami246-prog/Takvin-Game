import { describe, expect, it } from 'vitest';
import {
  ClientWriteRateLimiter,
  coalesceCachedRead,
  computeJitteredBackoffMs,
  TtlReadCache,
  WebScaleCircuitBreaker,
} from '../index';

describe('Web Scale Resilience Engine (1,000+ Concurrent Players)', () => {
  it('deduplicates parallel in-flight reads and serves subsequent reads from TTL cache', async () => {
    const cache = new TtlReadCache<string[]>(8);
    let fetchCalls = 0;
    const fetcher = async () => {
      fetchCalls += 1;
      await Promise.resolve();
      return ['planet_a', 'planet_b'];
    };

    const [r1, r2, r3] = await Promise.all([
      coalesceCachedRead('public_planets', fetcher, { cache, ttlMs: 60_000 }),
      coalesceCachedRead('public_planets', fetcher, { cache, ttlMs: 60_000 }),
      coalesceCachedRead('public_planets', fetcher, { cache, ttlMs: 60_000 }),
    ]);

    expect(fetchCalls).toBe(1);
    expect(r1).toEqual(['planet_a', 'planet_b']);
    expect(r2).toEqual(r1);
    expect(r3).toEqual(r1);

    // Subsequent read hits TTL cache directly
    const r4 = await coalesceCachedRead('public_planets', fetcher, { cache, ttlMs: 60_000 });
    expect(fetchCalls).toBe(1);
    expect(r4).toEqual(r1);
  });

  it('enforces LRU cache eviction cap and TTL expiration', () => {
    const cache = new TtlReadCache<number>(4);
    cache.set('k1', 1, 5000, 1000);
    cache.set('k2', 2, 5000, 1000);
    cache.set('k3', 3, 5000, 1000);
    cache.set('k4', 4, 5000, 1000);
    cache.set('k5', 5, 5000, 1000); // evicts k1

    expect(cache.size).toBe(4);
    expect(cache.get('k1', 2000)).toBeUndefined();
    expect(cache.get('k5', 2000)).toBe(5);
    expect(cache.get('k5', 7000)).toBeUndefined(); // expired
  });

  it('computes jittered exponential backoff within safe bounds to prevent Thundering Herd', () => {
    const low = computeJitteredBackoffMs(1, 1000, 30_000, 0);
    const high = computeJitteredBackoffMs(1, 1000, 30_000, 1);
    expect(low).toBe(1400);
    expect(high).toBe(2600);
    expect(computeJitteredBackoffMs(10, 1000, 30_000, 1)).toBeLessThanOrEqual(39_000);
  });

  it('opens circuit breaker after consecutive failures and half-opens after cooldown', () => {
    const breaker = new WebScaleCircuitBreaker(3, 30_000);
    expect(breaker.canExecute(1000)).toBe(true);
    breaker.recordFailure(1000);
    breaker.recordFailure(1100);
    expect(breaker.getState(1200)).toBe('closed');
    breaker.recordFailure(1200);
    expect(breaker.getState(1200)).toBe('open');
    expect(breaker.canExecute(15_000)).toBe(false);
    expect(breaker.getState(32_000)).toBe('half_open');
    expect(breaker.canExecute(32_000)).toBe(true);
    breaker.recordSuccess();
    expect(breaker.getState(32_100)).toBe('closed');
  });

  it('throttles per-client burst writes to protect shared Firestore quota', () => {
    const limiter = new ClientWriteRateLimiter(3, 60_000);
    expect(limiter.tryConsume(1000)).toBe(true);
    expect(limiter.tryConsume(2000)).toBe(true);
    expect(limiter.tryConsume(3000)).toBe(true);
    expect(limiter.tryConsume(4000)).toBe(false);
    expect(limiter.remainingQuota(4000)).toBe(0);
    // Window slides past 61_000ms
    expect(limiter.tryConsume(62_000)).toBe(true);
  });
});
