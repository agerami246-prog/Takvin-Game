import { describe, expect, it } from 'vitest';
import {
  compute100kSyncCoalesceMs,
  computeDeterministicShardId,
  createVisibilityAwareSubscription,
  estimate100kTrafficProjection,
  evaluate100kBackpressure,
  formatShardBucketName,
  PersistentSwrCache,
  SCALE_100K_SHARD_COUNT,
} from '../index';

describe('100,000-User Scale Architecture Engine', () => {
  it('distributes 10,000 simulated user IDs uniformly across 16 shards without hotspots', () => {
    const counts = new Array<number>(SCALE_100K_SHARD_COUNT).fill(0);
    for (let i = 0; i < 10_000; i += 1) {
      const shard = computeDeterministicShardId(`player_uid_${i}`);
      expect(shard).toBeGreaterThanOrEqual(0);
      expect(shard).toBeLessThan(SCALE_100K_SHARD_COUNT);
      counts[shard] += 1;
    }
    const minCount = Math.min(...counts);
    const maxCount = Math.max(...counts);
    // Ideal average = 625; uniform hash keeps every shard within +/-20%
    expect(minCount).toBeGreaterThan(500);
    expect(maxCount).toBeLessThan(760);
    expect(formatShardBucketName('public_planets', 'player_uid_42')).toMatch(/^public_planets_s\d{2}$/);
  });

  it('persists SWR cache entries across reads and tracks freshness accurately', () => {
    const cache = new PersistentSwrCache('test_swr_');
    expect(cache.write('planets', [{ id: 'p1' }], 60_000, 1000, 0.5)).toBe(true);

    const fresh = cache.read<Array<{ id: string }>>('planets', 10_000);
    expect(fresh).not.toBeNull();
    expect(fresh?.isFresh).toBe(true);
    expect(fresh?.data).toEqual([{ id: 'p1' }]);

    const stale = cache.read<Array<{ id: string }>>('planets', 90_000);
    expect(stale).not.toBeNull();
    expect(stale?.isFresh).toBe(false);
    cache.remove('planets');
    expect(cache.read('planets', 10_000)).toBeNull();
  });

  it('adapts backpressure and spreads 100K sync intervals with jitter', () => {
    expect(
      evaluate100kBackpressure({
        recentFailureCount: 0,
        lastLatencyMs: 300,
        isQuotaCooldownActive: false,
      }),
    ).toBe('normal');
    expect(
      evaluate100kBackpressure({
        recentFailureCount: 1,
        lastLatencyMs: 2800,
        isQuotaCooldownActive: false,
      }),
    ).toBe('elevated');
    expect(
      evaluate100kBackpressure({
        recentFailureCount: 3,
        lastLatencyMs: 1000,
        isQuotaCooldownActive: false,
      }),
    ).toBe('shedding');

    const normalLow = compute100kSyncCoalesceMs('normal', 0);
    const normalHigh = compute100kSyncCoalesceMs('normal', 1);
    const shedding = compute100kSyncCoalesceMs('shedding', 0.5);
    expect(normalHigh).toBeGreaterThan(normalLow);
    expect(shedding).toBeGreaterThan(normalHigh);
  });

  it('manages visibility-aware realtime subscription cleanly and projects >= 85% load reduction at 100K DAU', () => {
    let attaches = 0;
    let detaches = 0;
    const unsub = createVisibilityAwareSubscription(() => {
      attaches += 1;
      return () => {
        detaches += 1;
      };
    });
    expect(attaches).toBe(1);
    unsub();
    expect(detaches).toBe(1);

    const projection = estimate100kTrafficProjection(100_000);
    expect(projection.dailyActiveUsers).toBe(100_000);
    expect(projection.estimatedWriteReductionPercent).toBeGreaterThanOrEqual(85);
    expect(projection.estimatedReadReductionPercent).toBeGreaterThanOrEqual(90);
  });
});
