import { describe, expect, it } from 'vitest';
import {
  INITIAL_RELEASE_GATES,
  MAX_DIAGNOSTICS_LOG,
  advanceGoldMasterTick,
  certifyGoldMasterRelease,
  clearResolvedDiagnostics,
  createInitialGoldMasterState,
  evaluateGoldMasterSummary,
  recordRuntimeDiagnostic,
  resolveDiagnosticEntry,
  runGlobalBalanceAudit,
  toggleReleaseGateCheck,
  type GoldMasterAuditInput,
  type ReleaseGateId,
} from '../goldMasterEngine';

const HEALTHY_AUDIT_INPUT: GoldMasterAuditInput = {
  gold: 1200,
  population: 250,
  empirePower: 1100,
  localizationCoveragePercent: 100,
  payToWinPowerDelta: 0,
  automatedTestsCount: 607,
  onlineModulesActiveCount: 6,
};

describe('goldMasterEngine (Phase 40 Gold Master 2.0)', () => {
  it('initializes canonical v2.0.0 state with 40 phases, 6 bilingual gates, and 6 balance pillars', () => {
    const state = createInitialGoldMasterState();

    expect(state.targetVersion).toBe('2.0.0');
    expect(state.completedPhasesCount).toBe(40);
    expect(state.diagnostics).toEqual([]);
    expect(state.gates).toHaveLength(6);
    expect(INITIAL_RELEASE_GATES).toHaveLength(6);
    expect(state.lastBalancePillars).toHaveLength(6);
    expect(state.certified).toBe(false);
    expect(state.buildSignature).toBe('');
    expect(state.certifiedYear).toBe(0);
    expect(state.monitoredYears).toBe(0);

    for (const gate of state.gates) {
      expect(gate.titleFa.length).toBeGreaterThan(0);
      expect(gate.titleEn.length).toBeGreaterThan(0);
    }

    // Mutating returned state must not mutate INITIAL_RELEASE_GATES
    state.gates[0].passed = false;
    expect(INITIAL_RELEASE_GATES[0].passed).toBe(true);
  });

  it('records info/warning/critical diagnostics, enforces 20-entry cap, and revokes certification on critical error', () => {
    let state = createInitialGoldMasterState();

    // Prepare a certified state first
    state = runGlobalBalanceAudit(state, HEALTHY_AUDIT_INPUT, 50).updatedState;
    state = toggleReleaseGateCheck(state, 'mobile_ux_verified').updatedState;
    const cert = certifyGoldMasterRelease(state, 50, 2026);
    expect(cert.success).toBe(true);
    state = cert.updatedState;

    // Record 21 non-critical entries to test deterministic cap at 20
    for (let i = 0; i < 21; i += 1) {
      const res = recordRuntimeDiagnostic(state, {
        subsystem: i % 2 === 0 ? 'core_sim' : 'rendering_ui',
        severity: i % 3 === 0 ? 'warning' : 'info',
        messageFa: `رویداد پایش ${i}`,
        messageEn: `Telemetry event ${i}`,
        year: 51 + i,
      });
      expect(res.success).toBe(true);
      expect(res.createdEntry).not.toBeNull();
      state = res.updatedState;
    }

    expect(state.diagnostics).toHaveLength(MAX_DIAGNOSTICS_LOG);
    expect(state.diagnostics[0].messageEn).toBe('Telemetry event 20');
    expect(state.certified).toBe(true);

    // Recording a critical error revokes certification and fails zero_critical_errors gate
    const critRes = recordRuntimeDiagnostic(state, {
      subsystem: 'online_sync',
      severity: 'critical',
      messageFa: 'خطای بحرانی همگام‌سازی ابری',
      messageEn: 'Critical cloud sync desync detected',
      year: 80,
    });

    expect(critRes.success).toBe(true);
    expect(critRes.updatedState.diagnostics).toHaveLength(MAX_DIAGNOSTICS_LOG);
    expect(critRes.updatedState.certified).toBe(false);
    expect(critRes.updatedState.buildSignature).toBe('');
    const zeroCritGate = critRes.updatedState.gates.find(
      (g) => g.id === 'zero_critical_errors',
    );
    expect(zeroCritGate?.passed).toBe(false);
  });

  it('resolves diagnostics, auto-restores zero_critical_errors when clear, and clears resolved logs', () => {
    let state = createInitialGoldMasterState();

    const crit1 = recordRuntimeDiagnostic(state, {
      subsystem: 'combat_pvp',
      severity: 'critical',
      messageFa: 'خطای محاسبه ناوگان',
      messageEn: 'Fleet combat overflow',
      year: 12,
    });
    state = crit1.updatedState;

    const warn1 = recordRuntimeDiagnostic(state, {
      subsystem: 'economy_macro',
      severity: 'warning',
      messageFa: 'نوسان تورم',
      messageEn: 'Inflation spike warning',
      year: 13,
    });
    state = warn1.updatedState;

    // Resolving warning alone keeps zero_critical_errors failed
    const resWarn = resolveDiagnosticEntry(state, warn1.createdEntry!.id);
    expect(resWarn.success).toBe(true);
    state = resWarn.updatedState;
    expect(
      state.gates.find((g) => g.id === 'zero_critical_errors')?.passed,
    ).toBe(false);

    // Resolving the final critical restores zero_critical_errors automatically
    const resCrit = resolveDiagnosticEntry(state, crit1.createdEntry!.id);
    expect(resCrit.success).toBe(true);
    state = resCrit.updatedState;
    expect(
      state.gates.find((g) => g.id === 'zero_critical_errors')?.passed,
    ).toBe(true);

    // Clearing resolved entries removes both and reports exact removedCount
    const cleared = clearResolvedDiagnostics(state);
    expect(cleared.removedCount).toBe(2);
    expect(cleared.updatedState.diagnostics).toHaveLength(0);
  });

  it('toggles release gates and blocks forcing zero_critical_errors while a critical diagnostic is unresolved', () => {
    let state = createInitialGoldMasterState();
    state = recordRuntimeDiagnostic(state, {
      subsystem: 'core_sim',
      severity: 'critical',
      messageFa: 'خطای شبیه‌ساز',
      messageEn: 'Simulation loop fault',
      year: 5,
    }).updatedState;

    // Attempting to manually pass zero_critical_errors must be blocked
    const blocked = toggleReleaseGateCheck(state, 'zero_critical_errors');
    expect(blocked.success).toBe(false);
    expect(
      blocked.updatedState.gates.find((g) => g.id === 'zero_critical_errors')
        ?.passed,
    ).toBe(false);

    // Toggling mobile_ux_verified succeeds cleanly
    const toggled = toggleReleaseGateCheck(state, 'mobile_ux_verified');
    expect(toggled.success).toBe(true);
    expect(
      toggled.updatedState.gates.find((g) => g.id === 'mobile_ux_verified')
        ?.passed,
    ).toBe(true);

    // Invalid gate ID returns failure cleanly
    const invalid = toggleReleaseGateCheck(
      state,
      'unknown_gate' as ReleaseGateId,
    );
    expect(invalid.success).toBe(false);
  });

  it('runs 40-phase global balance audit scoring all 6 pillars and flags any Pay-to-Win power delta', () => {
    const initial = createInitialGoldMasterState();

    // Healthy audit yields high scores and 100 fair_play
    const healthy = runGlobalBalanceAudit(initial, HEALTHY_AUDIT_INPUT, 100);
    expect(healthy.pillars).toHaveLength(6);
    expect(healthy.harmonyScore).toBe(100);
    expect(healthy.updatedState.lastAuditYear).toBe(100);
    expect(
      healthy.pillars.find((p) => p.id === 'fair_play')?.score,
    ).toBe(100);
    expect(
      healthy.updatedState.gates.find((g) => g.id === 'zero_p2w_verified')
        ?.passed,
    ).toBe(true);
    expect(
      healthy.updatedState.gates.find((g) => g.id === 'tests_600_green')
        ?.passed,
    ).toBe(true);

    // Non-zero Pay-to-Win delta immediately drops fair_play to 0 and fails zero_p2w_verified
    const p2wAudit = runGlobalBalanceAudit(
      healthy.updatedState,
      {
        ...HEALTHY_AUDIT_INPUT,
        payToWinPowerDelta: 15,
        automatedTestsCount: 540,
        localizationCoveragePercent: 72,
      },
      105,
    );

    const fairPlay = p2wAudit.pillars.find((p) => p.id === 'fair_play');
    expect(fairPlay?.score).toBe(0);
    expect(fairPlay?.status).toBe('critical');
    expect(
      p2wAudit.updatedState.gates.find((g) => g.id === 'zero_p2w_verified')
        ?.passed,
    ).toBe(false);
    expect(
      p2wAudit.updatedState.gates.find((g) => g.id === 'tests_600_green')
        ?.passed,
    ).toBe(false);
    expect(
      p2wAudit.updatedState.gates.find((g) => g.id === 'global_i18n_ready')
        ?.passed,
    ).toBe(false);
  });

  it('fails certification when gates are incomplete, critical diagnostics exist, or harmony is under 80', () => {
    const initial = createInitialGoldMasterState();
    // Initial state has 2 pending gates
    const failGates = certifyGoldMasterRelease(initial, 40, 1001);
    expect(failGates.success).toBe(false);
    expect(failGates.buildSignature).toBe('');

    // Pass all gates, then drop harmony below 80 via low economy/combat/online
    let lowHarmony = runGlobalBalanceAudit(
      initial,
      {
        gold: 10,
        population: 5,
        empirePower: 20,
        localizationCoveragePercent: 92,
        payToWinPowerDelta: 0,
        automatedTestsCount: 605,
        onlineModulesActiveCount: 1,
      },
      45,
    ).updatedState;
    lowHarmony = toggleReleaseGateCheck(
      lowHarmony,
      'mobile_ux_verified',
    ).updatedState;

    const failHarmony = certifyGoldMasterRelease(lowHarmony, 45, 1001);
    expect(failHarmony.success).toBe(false);
    expect(failHarmony.updatedState.certified).toBe(false);
  });

  it('certifies Gold Master 2.0 with a deterministic v2.0.0-GM-XXXX build signature', () => {
    let state = createInitialGoldMasterState();
    state = runGlobalBalanceAudit(state, HEALTHY_AUDIT_INPUT, 120).updatedState;
    state = toggleReleaseGateCheck(state, 'mobile_ux_verified').updatedState;

    const certA = certifyGoldMasterRelease(state, 120, 4242);
    const certB = certifyGoldMasterRelease(state, 120, 4242);
    const certDifferentSeed = certifyGoldMasterRelease(state, 120, 9999);

    expect(certA.success).toBe(true);
    expect(certA.buildSignature).toMatch(/^v2\.0\.0-GM-[0-9A-F]{4}$/);
    expect(certA.buildSignature).toBe(certB.buildSignature);
    expect(certA.buildSignature).not.toBe(certDifferentSeed.buildSignature);
    expect(certA.updatedState.certified).toBe(true);
    expect(certA.updatedState.certifiedYear).toBe(120);
  });

  it('calculates crashFreeRatePercent accurately and transitions bilingual summary statuses cleanly', () => {
    let state = createInitialGoldMasterState();

    // 1. Calibration Needed initially
    const initialSummary = evaluateGoldMasterSummary(state);
    expect(initialSummary.statusEn).toBe('Calibration Needed');
    expect(initialSummary.statusFa).toBe('نیازمند تعادلبخشی');
    expect(initialSummary.crashFreeRatePercent).toBe(100);
    expect(initialSummary.canCertify).toBe(false);

    // Add 1 critical (-4.5) and 2 warnings (-1.6) => 93.9%
    state = recordRuntimeDiagnostic(state, {
      subsystem: 'core_sim',
      severity: 'critical',
      messageFa: 'خطا',
      messageEn: 'Critical error',
      year: 20,
    }).updatedState;
    state = recordRuntimeDiagnostic(state, {
      subsystem: 'localization',
      severity: 'warning',
      messageFa: 'هشدار ۱',
      messageEn: 'Warning 1',
      year: 21,
    }).updatedState;
    state = recordRuntimeDiagnostic(state, {
      subsystem: 'rendering_ui',
      severity: 'warning',
      messageFa: 'هشدار ۲',
      messageEn: 'Warning 2',
      year: 22,
    }).updatedState;

    const degradedSummary = evaluateGoldMasterSummary(state);
    expect(degradedSummary.openCriticalCount).toBe(1);
    expect(degradedSummary.openWarningCount).toBe(2);
    expect(degradedSummary.crashFreeRatePercent).toBe(93.9);

    // Resolve critical, run healthy audit, verify mobile UX => Ready for Certification
    const critId = state.diagnostics.find((d) => d.severity === 'critical')!.id;
    state = resolveDiagnosticEntry(state, critId).updatedState;
    state = runGlobalBalanceAudit(state, HEALTHY_AUDIT_INPUT, 30).updatedState;
    state = toggleReleaseGateCheck(state, 'mobile_ux_verified').updatedState;

    const readySummary = evaluateGoldMasterSummary(state);
    expect(readySummary.canCertify).toBe(true);
    expect(readySummary.statusEn).toBe('Ready for Certification');
    expect(readySummary.statusFa).toBe('آماده تأیید نهایی');

    // Certify => Gold Master 2.0 Certified
    state = certifyGoldMasterRelease(state, 30, 777).updatedState;
    const certifiedSummary = evaluateGoldMasterSummary(state);
    expect(certifiedSummary.statusEn).toBe('Gold Master 2.0 Certified');
    expect(certifiedSummary.statusFa).toBe('نسخه طلایی ۲.۰ تأیید شد');
  });

  it('increments monitoredYears immutably on advanceGoldMasterTick', () => {
    const state = createInitialGoldMasterState();
    const tick1 = advanceGoldMasterTick(state);
    const tick2 = advanceGoldMasterTick(tick1.updatedState);

    expect(state.monitoredYears).toBe(0);
    expect(tick1.updatedState.monitoredYears).toBe(1);
    expect(tick2.updatedState.monitoredYears).toBe(2);
    expect(tick2.summary.totalGatesCount).toBe(6);
  });

  it('guards against NaN, Infinity, negative numbers, and empty diagnostic messages', () => {
    const state = createInitialGoldMasterState();

    // Empty message rejected
    const emptyDiag = recordRuntimeDiagnostic(state, {
      subsystem: 'core_sim',
      severity: 'info',
      messageFa: '   ',
      messageEn: 'Valid English',
      year: NaN,
    });
    expect(emptyDiag.success).toBe(false);
    expect(emptyDiag.createdEntry).toBeNull();

    // NaN/Infinity/negative audit inputs produce finite clamped pillar scores
    const audited = runGlobalBalanceAudit(
      state,
      {
        gold: Number.NaN,
        population: Number.NEGATIVE_INFINITY,
        empirePower: -500,
        localizationCoveragePercent: Number.POSITIVE_INFINITY,
        payToWinPowerDelta: -10,
        automatedTestsCount: Number.NaN,
        onlineModulesActiveCount: -3,
      },
      Number.NaN,
    );

    expect(Number.isFinite(audited.harmonyScore)).toBe(true);
    expect(audited.harmonyScore).toBeGreaterThanOrEqual(0);
    expect(audited.harmonyScore).toBeLessThanOrEqual(100);
    for (const pillar of audited.pillars) {
      expect(Number.isFinite(pillar.score)).toBe(true);
      expect(pillar.score).toBeGreaterThanOrEqual(0);
      expect(pillar.score).toBeLessThanOrEqual(100);
    }

    // Certification with NaN year & Infinity seed stays deterministic and finite
    let certifiable = runGlobalBalanceAudit(
      state,
      HEALTHY_AUDIT_INPUT,
      10,
    ).updatedState;
    certifiable = toggleReleaseGateCheck(
      certifiable,
      'mobile_ux_verified',
    ).updatedState;
    const cert = certifyGoldMasterRelease(
      certifiable,
      Number.NaN,
      Number.POSITIVE_INFINITY,
    );
    expect(cert.success).toBe(true);
    expect(cert.updatedState.certifiedYear).toBe(0);
    expect(cert.buildSignature).toMatch(/^v2\.0\.0-GM-[0-9A-F]{4}$/);
  });
});
