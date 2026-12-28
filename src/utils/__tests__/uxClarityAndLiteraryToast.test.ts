import { describe, expect, it } from 'vitest';
import {
  calculateLiteraryToastDurationMs,
  createLiterarySealPayload,
  createToastCountdownState,
  dequeueLiterarySeal,
  enqueueLiterarySeal,
  getToastProgressRatio,
  getToastRemainingMs,
  MAX_LITERARY_SEAL_DURATION_MS,
  MIN_LITERARY_SEAL_DURATION_MS,
  pauseToastCountdown,
  resolveLiterarySealDurationMs,
  resumeToastCountdown,
} from '../iranShahrLiterarySealEngine';
import {
  getTerraformingToolUnlockNoticeForTier,
  resolveMinimalToolbarItemSpec,
  resolveTerraformingLiveHintFa,
  TERRAFORMING_MODE_LABEL_FA,
} from '../terraformingMinimalToolbarEngine';
import { getUnlockNotificationForTierChange } from '../progressiveUnlockEngine';
import {
  evaluateDeadlockAlerts,
  FAMINE_RESOLUTION_HINT_FA,
} from '../deadlockPreventionEngine';

describe('literary & event toast reading duration, pause, and queue', () => {
  it('keeps literary toast duration strictly between 9 and 12 seconds scaled by text length', () => {
    expect(MIN_LITERARY_SEAL_DURATION_MS).toBe(9000);
    expect(MAX_LITERARY_SEAL_DURATION_MS).toBe(12000);

    const shortDuration = calculateLiteraryToastDurationMs('کوتاه');
    const mediumDuration = calculateLiteraryToastDurationMs(
      'بنی‌آدم اعضای یک پیکرند که در آفرینش ز یک گوهرند چو عضوی به درد آورد روزگار',
    );
    const longDuration = calculateLiteraryToastDurationMs('ا'.repeat(180));
    const reducedDuration = calculateLiteraryToastDurationMs('کوتاه', true);

    expect(shortDuration).toBe(9000);
    expect(mediumDuration).toBeGreaterThan(9000);
    expect(mediumDuration).toBeLessThanOrEqual(12000);
    expect(longDuration).toBe(12000);
    expect(reducedDuration).toBe(12000);
    expect(calculateLiteraryToastDurationMs(null)).toBe(9000);
    expect(calculateLiteraryToastDurationMs(undefined)).toBe(9000);

    const payload = createLiterarySealPayload({
      trigger: 'victory',
      contextLabel: 'مهر پیروزی در هفت‌خوان',
      seedIndex: 0,
      prefersReducedMotion: false,
    });
    const effectiveMs = resolveLiterarySealDurationMs(payload);
    expect(effectiveMs).toBeGreaterThanOrEqual(9000);
    expect(effectiveMs).toBeLessThanOrEqual(12000);
  });

  it('pauses and resumes countdown accurately without losing remaining reading time', () => {
    let state = createToastCountdownState(10000, 1000);
    expect(getToastRemainingMs(state, 3500)).toBe(7500);
    expect(getToastProgressRatio(state, 3500)).toBeCloseTo(0.75, 2);

    // Hover/touch pauses timer at t=3500
    state = pauseToastCountdown(state, 3500);
    expect(state.paused).toBe(true);
    // Time passes while hovered; remaining time must stay frozen
    expect(getToastRemainingMs(state, 20000)).toBe(7500);

    // Resume at t=20000
    state = resumeToastCountdown(state, 20000);
    expect(state.paused).toBe(false);
    expect(getToastRemainingMs(state, 22500)).toBe(5000);
    expect(getToastRemainingMs(state, 30000)).toBe(0);
  });

  it('queues multiple literary toasts in FIFO order without dropping unread texts', () => {
    const seal1 = createLiterarySealPayload({ trigger: 'victory', contextLabel: 'اول', seedIndex: 0 });
    const seal2 = createLiterarySealPayload({ trigger: 'discovery', contextLabel: 'دوم', seedIndex: 1 });
    const seal3 = createLiterarySealPayload({ trigger: 'haft_khan', contextLabel: 'سوم', seedIndex: 2 });

    let queue = enqueueLiterarySeal([], seal1);
    queue = enqueueLiterarySeal(queue, seal2);
    queue = enqueueLiterarySeal(queue, seal3);
    expect(queue).toHaveLength(3);

    const first = dequeueLiterarySeal(queue);
    expect(first.active?.contextLabel).toBe('اول');
    expect(first.rest).toHaveLength(2);

    const second = dequeueLiterarySeal(first.rest);
    expect(second.active?.contextLabel).toBe('دوم');
    expect(second.rest).toHaveLength(1);
  });
});

describe('Persianized terraforming labels, live hints, and tool unlock alerts', () => {
  it('uses شکل‌دهی زمین and clear Persian tool badges without ترافرمینگ', () => {
    expect(TERRAFORMING_MODE_LABEL_FA).toBe('شکل‌دهی زمین');

    const raiseSpec = resolveMinimalToolbarItemSpec('raise');
    const digSpec = resolveMinimalToolbarItemSpec('dig');
    const springSpec = resolveMinimalToolbarItemSpec('spring');

    expect(raiseSpec.shortBadgeFa).toBe('بلندی');
    expect(digSpec.shortBadgeFa).toBe('حفر');
    expect(springSpec.shortBadgeFa).toBe('چشمه');

    for (const spec of [raiseSpec, digSpec, springSpec]) {
      expect(spec.labelFa).not.toContain('ترافرمینگ');
      expect(spec.ariaLabelFa).not.toContain('ترافرمینگ');
    }
  });

  it('returns device-aware 1-line live guidance for mouse (desktop) and touch (mobile)', () => {
    const desktopDig = resolveTerraformingLiveHintFa({
      activeTool: 'dig',
      interactionMode: 'brush',
      inputMode: 'desktop',
    });
    const touchDig = resolveTerraformingLiveHintFa({
      activeTool: 'dig',
      interactionMode: 'brush',
      inputMode: 'touch',
    });
    const touchCamera = resolveTerraformingLiveHintFa({
      activeTool: 'spring',
      interactionMode: 'camera',
      inputMode: 'touch',
    });

    expect(desktopDig).toContain('کلیک چپ');
    expect(touchDig).toContain('انگشت');
    expect(touchCamera).toContain('قلم‌مو');
  });

  it('announces dig and spring tool unlocks clearly with location inside شکل‌دهی زمین', () => {
    const digUnlock = getTerraformingToolUnlockNoticeForTier(0, 1);
    expect(digUnlock?.toolId).toBe('dig');
    expect(digUnlock?.locationFa).toContain('شکل‌دهی زمین');

    const springUnlock = getTerraformingToolUnlockNoticeForTier(1, 2);
    expect(springUnlock?.toolId).toBe('spring');
    expect(springUnlock?.locationFa).toContain('شکل‌دهی زمین');

    const tier1Notice = getUnlockNotificationForTierChange(0, 1, false);
    expect(tier1Notice?.messageFa).toContain('حفر');
    expect(tier1Notice?.messageFa).toContain('شکل‌دهی زمین');

    const tier2Notice = getUnlockNotificationForTierChange(1, 2, false);
    expect(tier2Notice?.messageFa).toContain('چشمه');
    expect(tier2Notice?.messageFa).toContain('شکل‌دهی زمین');
  });
});

describe('food vs energy clarity and famine resolution hint', () => {
  it('provides direct 1-line famine resolution guidance for both critical and warning food alerts', () => {
    const critical = evaluateDeadlockAlerts({ food: 2, population: 40 });
    expect(critical.activeAlert?.id).toBe('deadlock_food_critical');
    expect(critical.activeAlert?.diagnosisFa).toBe(FAMINE_RESOLUTION_HINT_FA);
    expect(critical.activeAlert?.diagnosisFa).toContain('مزرعه');
    expect(critical.activeAlert?.diagnosisFa).toContain('نانوایی');

    const warning = evaluateDeadlockAlerts({ food: 40, population: 40 });
    expect(warning.activeAlert?.id).toBe('deadlock_food_warning');
    expect(warning.activeAlert?.diagnosisFa).toBe(FAMINE_RESOLUTION_HINT_FA);
  });
});
