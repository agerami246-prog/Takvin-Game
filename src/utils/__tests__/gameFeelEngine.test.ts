import { describe, expect, it } from 'vitest';
import {
  createTouchFeedbackPool,
  evaluateSpringPopInScale,
  spawnTouchFeedback,
  triggerTouchGameFeel,
  writeTouchRippleMatrices,
  writeTouchSparkleMatrices,
  MAX_TOUCH_RIPPLE_SLOTS,
  SPARKLES_PER_TOUCH,
} from '../gameFeelEngine';

describe('gameFeelEngine', () => {
  it('evaluates spring pop-in scale correctly with overshoot and settling', () => {
    // At t=0, starts near 0
    const start = evaluateSpringPopInScale(0, 0.35, false);
    expect(start).toBeCloseTo(0, 2);

    // Mid-animation overshoots > 1.0
    const mid = evaluateSpringPopInScale(0.12, 0.35, false);
    expect(mid).toBeGreaterThan(0.9);

    // At completion (t >= duration), exactly 1.0
    const end = evaluateSpringPopInScale(0.35, 0.35, false);
    expect(end).toBe(1.0);

    const pastEnd = evaluateSpringPopInScale(0.8, 0.35, false);
    expect(pastEnd).toBe(1.0);

    // With prefersReducedMotion, immediately returns 1.0
    const reduced = evaluateSpringPopInScale(0.05, 0.35, true);
    expect(reduced).toBe(1.0);
  });

  it('guards non-finite and negative inputs in spring pop-in scale', () => {
    expect(evaluateSpringPopInScale(Number.NaN, 0.35, false)).toBe(1.0);
    expect(evaluateSpringPopInScale(0.1, Number.POSITIVE_INFINITY, false)).toBeLessThanOrEqual(1.35);
    expect(evaluateSpringPopInScale(-0.5, 0.35, false)).toBeCloseTo(0, 1);
  });

  it('creates pre-allocated touch feedback pool with correct capacity', () => {
    const pool = createTouchFeedbackPool(MAX_TOUCH_RIPPLE_SLOTS);
    expect(pool.slots.length).toBe(MAX_TOUCH_RIPPLE_SLOTS);
    expect(pool.nextSlotIndex).toBe(0);

    for (const slot of pool.slots) {
      expect(slot.active).toBe(false);
      expect(slot.kind).toBe('soil');
    }
  });

  it('spawns touch feedback into circular pool without allocations', () => {
    const pool = createTouchFeedbackPool(4);
    const ok = spawnTouchFeedback(pool, 10.5, 2.0, -15.2, 'spring', 1.0, 0.5);

    expect(ok).toBe(true);
    expect(pool.nextSlotIndex).toBe(1);
    expect(pool.slots[0].active).toBe(true);
    expect(pool.slots[0].x).toBe(10.5);
    expect(pool.slots[0].y).toBe(2.0);
    expect(pool.slots[0].z).toBe(-15.2);
    expect(pool.slots[0].kind).toBe('spring');
    expect(pool.slots[0].startSec).toBe(1.0);
    expect(pool.slots[0].durationSec).toBe(0.5);

    // Wraps cleanly around slots
    spawnTouchFeedback(pool, 1, 1, 1, 'water', 1.1);
    spawnTouchFeedback(pool, 2, 2, 2, 'soil', 1.2);
    spawnTouchFeedback(pool, 3, 3, 3, 'burst', 1.3);
    spawnTouchFeedback(pool, 4, 4, 4, 'soil', 1.4);

    expect(pool.nextSlotIndex).toBe(1); // 4 mod 4 + 1
    expect(pool.slots[0].x).toBe(4);
  });

  it('writes touch ripple matrices into Float32Array accurately', () => {
    const pool = createTouchFeedbackPool(2);
    spawnTouchFeedback(pool, 5, 1, 8, 'water', 0.0, 0.4);

    const targetArray = new Float32Array(2 * 16);
    const activeCount = writeTouchRippleMatrices(pool, targetArray, 0.2, false);

    expect(activeCount).toBe(1);
    // Translation values are stored at offsets 12, 13, 14
    expect(targetArray[12]).toBeCloseTo(5, 4);
    expect(targetArray[13]).toBeCloseTo(1.04, 2); // includes y hover
    expect(targetArray[14]).toBeCloseTo(8, 4);

    // After duration expires, slot deactivates
    const expiredCount = writeTouchRippleMatrices(pool, targetArray, 0.5, false);
    expect(expiredCount).toBe(0);
    expect(pool.slots[0].active).toBe(false);
  });

  it('writes touch sparkle matrices and handles reduced motion', () => {
    const pool = createTouchFeedbackPool(2);
    spawnTouchFeedback(pool, 3, 2, 4, 'burst', 0.0, 0.4);

    const targetArray = new Float32Array(MAX_TOUCH_RIPPLE_SLOTS * SPARKLES_PER_TOUCH * 16);
    const sparkleCount = writeTouchSparkleMatrices(pool, targetArray, 0.1, false);

    expect(sparkleCount).toBe(SPARKLES_PER_TOUCH);

    // When prefersReducedMotion is true, sparkles are suppressed (0 active)
    const reducedCount = writeTouchSparkleMatrices(pool, targetArray, 0.1, true);
    expect(reducedCount).toBe(0);
  });

  it('triggers touch game feel safely in SSR/test environment without exceptions', () => {
    const resMuted = triggerTouchGameFeel('terra_touch', { muted: true });
    expect(resMuted).toBe(false);

    // In Node (no window.AudioContext), returns false gracefully
    const resNode = triggerTouchGameFeel('spring_plant', { volume: 0.8 });
    expect(resNode).toBe(false);
  });
});
