import { describe, expect, it } from 'vitest';
import {
  advanceDayNightStageId,
  calculateFloatingToolbarLayout,
  createInitialMinimalToolbarState,
  deserializeMinimalToolbarState,
  getAllToolbarItemSpecs,
  isMinimalToolbarToolId,
  isSculptToolId,
  resolveDayNightCompactBadgeFa,
  resolveDayNightIconVariant,
  resolveMinimalToolbarItemSpec,
  sanitizeSculptToolId,
  serializeMinimalToolbarState,
  TERRAFORMING_MINIMAL_TOOLBAR_SCHEMA_VERSION,
  TOOLBAR_TOOL_IDS,
  transitionMinimalToolbarState,
} from '../terraformingMinimalToolbarEngine';
import { DAY_NIGHT_STAGE_ORDER } from '../livingDayNightPaletteEngine';

describe('terraformingMinimalToolbarEngine (Phase 45)', () => {
  it('conforms strictly to schemaVersion: 2', () => {
    expect(TERRAFORMING_MINIMAL_TOOLBAR_SCHEMA_VERSION).toBe(2);
    const initial = createInitialMinimalToolbarState();
    expect(initial.schemaVersion).toBe(2);
    expect(initial.activeSculptTool).toBe('raise');
  });

  it('validates sculpt and toolbar tool IDs with finite guards', () => {
    expect(isSculptToolId('raise')).toBe(true);
    expect(isSculptToolId('dig')).toBe(true);
    expect(isSculptToolId('spring')).toBe(true);
    expect(isSculptToolId('day_night')).toBe(false);
    expect(isSculptToolId('back')).toBe(false);
    expect(isSculptToolId(null)).toBe(false);
    expect(isSculptToolId(undefined)).toBe(false);
    expect(isSculptToolId(123)).toBe(false);

    expect(isMinimalToolbarToolId('raise')).toBe(true);
    expect(isMinimalToolbarToolId('dig')).toBe(true);
    expect(isMinimalToolbarToolId('spring')).toBe(true);
    expect(isMinimalToolbarToolId('day_night')).toBe(true);
    expect(isMinimalToolbarToolId('back')).toBe(true);
    expect(isMinimalToolbarToolId('unknown')).toBe(false);

    expect(sanitizeSculptToolId('dig')).toBe('dig');
    expect(sanitizeSculptToolId('spring')).toBe('spring');
    expect(sanitizeSculptToolId('invalid')).toBe('raise');
    expect(sanitizeSculptToolId(null, 'spring')).toBe('spring');
  });

  it('resolves exactly 5 circular toolbar items in consistent RTL order', () => {
    expect(TOOLBAR_TOOL_IDS).toEqual(['raise', 'dig', 'spring', 'day_night', 'back']);
    const specs = getAllToolbarItemSpecs('pink_orange_sunset');
    expect(specs).toHaveLength(5);

    const [raiseSpec, digSpec, springSpec, dayNightSpec, backSpec] = specs;

    expect(raiseSpec.id).toBe('raise');
    expect(raiseSpec.shortBadgeFa).toBe('بلندی');
    expect(raiseSpec.isSculptTool).toBe(true);
    expect(raiseSpec.primaryHex).toBe('#FBBF24');

    expect(digSpec.id).toBe('dig');
    expect(digSpec.shortBadgeFa).toBe('حفر');
    expect(digSpec.isSculptTool).toBe(true);
    expect(digSpec.primaryHex).toBe('#38BDF8');

    expect(springSpec.id).toBe('spring');
    expect(springSpec.shortBadgeFa).toBe('چشمه');
    expect(springSpec.isSculptTool).toBe(true);
    expect(springSpec.primaryHex).toBe('#34D399');

    expect(dayNightSpec.id).toBe('day_night');
    expect(dayNightSpec.shortBadgeFa).toBe('غروب');
    expect(dayNightSpec.isSculptTool).toBe(false);
    expect(dayNightSpec.dayNightVariant).toBe('sunset');

    expect(backSpec.id).toBe('back');
    expect(backSpec.shortBadgeFa).toBe('بازگشت');
    expect(backSpec.isSculptTool).toBe(false);
    expect(backSpec.primaryHex).toBe('#7ADFD5');
  });

  it('correctly maps day/night stages to dynamic icon variants and Persian badges', () => {
    expect(resolveDayNightIconVariant('warm_day')).toBe('sun');
    expect(resolveDayNightIconVariant('pink_orange_sunset')).toBe('sunset');
    expect(resolveDayNightIconVariant('violet_twilight')).toBe('sunset');
    expect(resolveDayNightIconVariant('deep_night')).toBe('moon');

    expect(resolveDayNightCompactBadgeFa('warm_day')).toBe('روز');
    expect(resolveDayNightCompactBadgeFa('pink_orange_sunset')).toBe('غروب');
    expect(resolveDayNightCompactBadgeFa('violet_twilight')).toBe('شامگاه');
    expect(resolveDayNightCompactBadgeFa('deep_night')).toBe('شب');
  });

  it('cycles day/night stage sequentially across all 7 diurnal anchor stages and wraps around', () => {
    let current = DAY_NIGHT_STAGE_ORDER[0];
    const visited: string[] = [current];

    for (let i = 1; i < DAY_NIGHT_STAGE_ORDER.length; i += 1) {
      current = advanceDayNightStageId(current);
      visited.push(current);
    }

    expect(visited).toEqual(DAY_NIGHT_STAGE_ORDER);

    // One more step wraps around to index 0
    const wrapped = advanceDayNightStageId(current);
    expect(wrapped).toBe(DAY_NIGHT_STAGE_ORDER[0]);
  });

  it('computes floating toolbar layout safely with 44px minimum touch targets and mobile adaptation', () => {
    const desktopLayout = calculateFloatingToolbarLayout({
      viewportWidth: 1200,
      viewportHeight: 800,
      isCompactMobile: false,
    });
    expect(desktopLayout.buttonSizePx).toBeGreaterThanOrEqual(44);
    expect(desktopLayout.isCompact).toBe(false);
    expect(desktopLayout.containerWidthPx).toBeGreaterThan(200);

    const mobileLayout = calculateFloatingToolbarLayout({
      viewportWidth: 375,
      viewportHeight: 667,
      isCompactMobile: true,
    });
    expect(mobileLayout.buttonSizePx).toBe(44);
    expect(mobileLayout.isCompact).toBe(true);
    expect(mobileLayout.containerWidthPx).toBeLessThanOrEqual(375);

    // Non-finite guards
    const fallbackLayout = calculateFloatingToolbarLayout({
      viewportWidth: NaN,
      viewportHeight: -Infinity,
    });
    expect(Number.isFinite(fallbackLayout.containerWidthPx)).toBe(true);
    expect(fallbackLayout.buttonSizePx).toBeGreaterThanOrEqual(44);
  });

  it('handles state transitions immutably and records actions', () => {
    const state0 = createInitialMinimalToolbarState({ initialTool: 'raise' });
    expect(state0.activeSculptTool).toBe('raise');

    // Select dig
    const res1 = transitionMinimalToolbarState(state0, 'dig', 1500);
    expect(res1.actionType).toBe('sculpt_tool_changed');
    expect(res1.nextState.activeSculptTool).toBe('dig');
    expect(res1.nextState.actionCount).toBe(1);
    expect(res1.nextState.lastActionTimestampMs).toBe(1500);

    // Re-select dig (noop)
    const res2 = transitionMinimalToolbarState(res1.nextState, 'dig', 1600);
    expect(res2.actionType).toBe('noop');
    expect(res2.nextState.activeSculptTool).toBe('dig');
    expect(res2.nextState.actionCount).toBe(1);

    // Advance day/night
    const res3 = transitionMinimalToolbarState(res2.nextState, 'day_night', 2000);
    expect(res3.actionType).toBe('day_night_advanced');
    expect(res3.nextState.actionCount).toBe(2);
    expect(res3.nextDayNightStage).toBeDefined();

    // Trigger back
    const res4 = transitionMinimalToolbarState(res3.nextState, 'back', 2500);
    expect(res4.actionType).toBe('back_triggered');
    expect(res4.nextState.actionCount).toBe(3);
  });

  it('safely serializes and deserializes snapshots preserving schemaVersion: 2', () => {
    const state = createInitialMinimalToolbarState({
      initialTool: 'spring',
      initialDayNightStage: 'deep_night',
    });
    const snapshot = serializeMinimalToolbarState(state);
    expect(snapshot.schemaVersion).toBe(2);
    expect(snapshot.activeSculptTool).toBe('spring');

    const restored = deserializeMinimalToolbarState(snapshot);
    expect(restored.schemaVersion).toBe(2);
    expect(restored.activeSculptTool).toBe('spring');
    expect(restored.currentDayNightStage).toBe('deep_night');

    // Fallback on corrupt or invalid schemaVersion
    const corruptSnapshot = { schemaVersion: 99, activeSculptTool: 'unknown' };
    const fallbackRestored = deserializeMinimalToolbarState(corruptSnapshot);
    expect(fallbackRestored.schemaVersion).toBe(2);
    expect(fallbackRestored.activeSculptTool).toBe('raise');
  });
});
