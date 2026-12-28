import { describe, it, expect } from 'vitest';
import {
  createInitialAndroidReleaseState,
  toggleReleaseChecklistItem,
  bumpAndroidVersionCode,
  evaluateApkSizeBudget,
  evaluateReleaseReadiness,
} from '../androidReleaseEngine';

describe('androidReleaseEngine (Phase 20 Part 1)', () => {
  it('1. creates initial v1.0.0 Android release state with 6 checklist items (3 completed, 3 pending)', () => {
    const state = createInitialAndroidReleaseState();
    expect(state.metadata.appNameFa).toBe('تکوین: معمار سیارات');
    expect(state.metadata.packageId).toBe('ir.takvin.planetarchitect');
    expect(state.metadata.versionName).toBe('1.0.0');
    expect(state.metadata.versionCode).toBe(1);
    expect(state.metadata.minSdk).toBe(24);
    expect(state.metadata.targetSdk).toBe(35);
    expect(state.metadata.signedRelease).toBe(false);
    expect(state.checklist).toHaveLength(6);
    expect(state.checklist.filter((i) => i.completed)).toHaveLength(3);
    expect(state.checklist.filter((i) => !i.completed)).toHaveLength(3);
  });

  it('2. toggles checklist items and syncs metadata.signedRelease with digital_signing item', () => {
    const initial = createInitialAndroidReleaseState();
    expect(initial.metadata.signedRelease).toBe(false);

    const afterSign = toggleReleaseChecklistItem(initial, 'digital_signing');
    expect(afterSign.metadata.signedRelease).toBe(true);
    expect(
      afterSign.checklist.find((i) => i.id === 'digital_signing')?.completed
    ).toBe(true);

    const afterUnsign = toggleReleaseChecklistItem(afterSign, 'digital_signing');
    expect(afterUnsign.metadata.signedRelease).toBe(false);
  });

  it('3. increments versionCode cleanly via bumpAndroidVersionCode', () => {
    const initial = createInitialAndroidReleaseState();
    const bumped1 = bumpAndroidVersionCode(initial);
    const bumped2 = bumpAndroidVersionCode(bumped1);

    expect(initial.metadata.versionCode).toBe(1);
    expect(bumped1.metadata.versionCode).toBe(2);
    expect(bumped2.metadata.versionCode).toBe(3);
  });

  it('4. evaluates APK size budget within limit accurately', () => {
    const initial = createInitialAndroidReleaseState();
    const report = evaluateApkSizeBudget(initial.sizeBreakdown);

    expect(report.totalMb).toBe(25);
    expect(report.maxBudgetMb).toBe(50);
    expect(report.withinBudget).toBe(true);
    expect(report.usagePercent).toBe(50);
  });

  it('5. flags APK size budget when total exceeds maxBudgetMb and clamps usagePercent to 100', () => {
    const report = evaluateApkSizeBudget({
      webBundleMb: 20,
      assetsMb: 25,
      capacitorNativeMb: 15,
      maxBudgetMb: 50,
    });

    expect(report.totalMb).toBe(60);
    expect(report.withinBudget).toBe(false);
    expect(report.usagePercent).toBe(100);
  });

  it('6. evaluates incomplete release readiness and lists remaining blockers', () => {
    const initial = createInitialAndroidReleaseState();
    const readiness = evaluateReleaseReadiness(initial);

    expect(readiness.completedRequired).toBe(3);
    expect(readiness.totalRequired).toBe(6);
    expect(readiness.readinessPercent).toBe(50);
    expect(readiness.readyForV1Launch).toBe(false);
    expect(readiness.statusFa).toBe('در حال آمادهسازی انتشار');
    expect(readiness.blockersFa).toHaveLength(3);
  });

  it('7. achieves readyForV1Launch: true when all 6 required items are completed and APK is within budget', () => {
    let state = createInitialAndroidReleaseState();
    state = toggleReleaseChecklistItem(state, 'apk_size');
    state = toggleReleaseChecklistItem(state, 'digital_signing');
    state = toggleReleaseChecklistItem(state, 'real_device_qa');

    const readiness = evaluateReleaseReadiness(state);
    expect(readiness.readinessPercent).toBe(100);
    expect(readiness.readyForV1Launch).toBe(true);
    expect(readiness.statusFa).toBe('آماده انتشار رسمی ۱.۰');
    expect(readiness.blockersFa).toHaveLength(0);
  });

  it('8. blocks v1.0 launch if APK size exceeds budget even when all checklist items are completed', () => {
    let state = createInitialAndroidReleaseState();
    state = toggleReleaseChecklistItem(state, 'apk_size');
    state = toggleReleaseChecklistItem(state, 'digital_signing');
    state = toggleReleaseChecklistItem(state, 'real_device_qa');
    state = {
      ...state,
      sizeBreakdown: {
        ...state.sizeBreakdown,
        assetsMb: 45,
      },
    };

    const readiness = evaluateReleaseReadiness(state);
    expect(readiness.completedRequired).toBe(6);
    expect(readiness.readyForV1Launch).toBe(false);
    expect(readiness.statusFa).toBe('در حال آمادهسازی انتشار');
    expect(readiness.blockersFa.length).toBeGreaterThan(0);
  });

  it('9. preserves immutability across checklist toggle and versionCode bump', () => {
    const initial = createInitialAndroidReleaseState();
    const snapshot = JSON.stringify(initial);

    toggleReleaseChecklistItem(initial, 'apk_size');
    bumpAndroidVersionCode(initial);

    expect(JSON.stringify(initial)).toBe(snapshot);
  });

  it('10. guards against NaN, Infinity, and negative values in size budget and versionCode', () => {
    const sizeReport = evaluateApkSizeBudget({
      webBundleMb: -10,
      assetsMb: Number.NaN,
      capacitorNativeMb: Number.POSITIVE_INFINITY,
      maxBudgetMb: 0,
    });

    expect(sizeReport.totalMb).toBe(0);
    expect(sizeReport.maxBudgetMb).toBe(1);
    expect(sizeReport.withinBudget).toBe(true);
    expect(sizeReport.usagePercent).toBe(0);

    const corruptedState = {
      ...createInitialAndroidReleaseState(),
      metadata: {
        ...createInitialAndroidReleaseState().metadata,
        versionCode: Number.NaN,
      },
    };
    const fixedBumped = bumpAndroidVersionCode(corruptedState);
    expect(fixedBumped.metadata.versionCode).toBe(2);
  });
});
