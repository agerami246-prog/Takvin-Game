import { describe, expect, it } from 'vitest';
import {
  TACTICAL_SIEGE_ROADMAP_CURRENT_PHASE,
  TACTICAL_SIEGE_GLOBAL_PHASE_NUMBER,
  TACTICAL_SIEGE_ALL_STORAGE_PREFIXES,
  createTacticalSiegeMap,
  createTacticalFlowFieldContext,
  spawnUnitIntoCrowd,
  createInstancedArmyMatrixBuffers,
  resolveInstancedArmyDrawBudget,
  writeInstancedArmyMatricesZeroAlloc,
  createTacticalVfxPool,
  spawnTacticalVfxZeroAlloc,
  stepTacticalVfxPoolZeroAlloc,
  VFX_TYPE_ARROW,
  createTacticalCameraRigState,
  setTacticalCameraPreset,
  panTacticalCamera,
  zoomTacticalCamera,
  stepTacticalCameraRigZeroAlloc,
  createAutoDeploymentPlan,
  reassignSquadDeploymentZone,
  computeSiegePowerForecast,
  runDeterministicAutoResolve,
  createInitialSiegeCampaignState,
  recordSiegeCampaignOutcome,
  buildBattleAfterActionReport,
  runTacticalSiege500UnitStressAudit,
} from '../index';
import { UNIFIED_GAMEPLAY_SUBSYSTEM_PREFIXES } from '../../unifiedSubsystemBackupEngine';

describe('Roadmap 5 — Waves 3 & 4 Tactical Siege Complete (Phases 11–20 / Global 191–200)', () => {
  it('completes all 200/200 phases and registers all 18 tactical siege prefixes in unifiedSubsystemBackupEngine', () => {
    expect(TACTICAL_SIEGE_ROADMAP_CURRENT_PHASE).toBe(20);
    expect(TACTICAL_SIEGE_GLOBAL_PHASE_NUMBER).toBe(200);
    expect(TACTICAL_SIEGE_ALL_STORAGE_PREFIXES).toHaveLength(18);
    for (const prefix of TACTICAL_SIEGE_ALL_STORAGE_PREFIXES) {
      expect(UNIFIED_GAMEPLAY_SUBSYSTEM_PREFIXES).toContain(prefix);
    }
  });

  it('Phases 192 & 193: packs 500-unit InstancedMesh matrices Zero-Alloc within <= 6 Draw Calls & enforces ultra_cool VFX cap', () => {
    const map = createTacticalSiegeMap(192, 5, 32);
    const crowd = createTacticalFlowFieldContext(map, 500);
    for (let i = 0; i < 500; i++) {
      spawnUnitIntoCrowd(crowd, 10 + (i % 25), 20 + Math.floor(i / 25), i < 300 ? 0 : 1, (i % 4) as 0 | 1 | 2 | 3, 4, 0.45);
    }

    const budget = resolveInstancedArmyDrawBudget('ultra_cool');
    expect(budget.withinBudget).toBe(true);
    expect(budget.totalArmyDrawCalls).toBeLessThanOrEqual(6);

    const buffers = createInstancedArmyMatrixBuffers(500);
    const counts = writeInstancedArmyMatricesZeroAlloc(crowd, buffers, 1.5, true);
    expect(counts.attackers).toBe(300);
    expect(counts.defenders).toBe(200);

    const vfx = createTacticalVfxPool('ultra_cool', false);
    expect(vfx.activeCap).toBe(128);
    for (let k = 0; k < 200; k++) {
      spawnTacticalVfxZeroAlloc(vfx, VFX_TYPE_ARROW, 20, 8, 40, 0, 2, -6, 1.0);
    }
    expect(vfx.activeCount).toBeLessThanOrEqual(128);
    const remaining = stepTacticalVfxPoolZeroAlloc(vfx, 0.05);
    expect(remaining).toBeGreaterThan(0);
  });

  it('Phase 195: smoothly interpolates tactical camera rig between battle_close and strategic_top_down', () => {
    const rig = createTacticalCameraRigState(64, 'battle_close');
    const outPos = new Float32Array(3);

    setTacticalCameraPreset(rig, 'strategic_top_down');
    panTacticalCamera(rig, 5, -4);
    zoomTacticalCamera(rig, -2);
    stepTacticalCameraRigZeroAlloc(rig, 0.016, true, outPos);

    expect(outPos[1]).toBeGreaterThan(35);
    expect(Number.isFinite(outPos[0])).toBe(true);
    expect(Number.isFinite(outPos[2])).toBe(true);
  });

  it('Phases 196–199: runs pre-battle deployment, Live vs Auto-Resolve forecast, campaign loot persistence, and After-Action Report', () => {
    const plan = createAutoDeploymentPlan({ cityTier: 5, infantryCount: 150, archerCount: 90, cavalryCount: 60, siegeCount: 20 });
    expect(plan.totalAttackerUnits).toBe(320);
    expect(reassignSquadDeploymentZone(plan, 'sq_cavalry', 'east_flank')).toBe(true);

    const forecast = computeSiegePowerForecast(plan, 160, 5);
    expect(forecast.estimatedLiveCommandCasualtyPct).toBeLessThan(forecast.estimatedAutoResolveCasualtyPct);

    const autoRes = runDeterministicAutoResolve(plan, 160, 5, 197);
    const campaign = createInitialSiegeCampaignState(1000);
    const outcome = recordSiegeCampaignOutcome(campaign, {
      cityId: 'city_kohan_5',
      cityNameFa: 'دژ کهن‌بارو',
      cityTier: 5,
      victory: autoRes.victory,
      commandMode: 'auto_resolve',
      startingArmyCount: plan.totalAttackerUnits,
      rawCasualties: autoRes.attackerCasualties,
      nowMs: 2000,
    });
    expect(outcome.survivingArmyCount).toBeGreaterThanOrEqual(0);
    expect(outcome.loot.gold).toBeGreaterThan(0);
    if (autoRes.victory) {
      expect(outcome.newlyConquered).toBe(true);
      expect(campaign.conqueredCities).toHaveLength(1);
    }

    const report = buildBattleAfterActionReport({
      victory: autoRes.victory,
      cityNameFa: 'دژ کهن‌بارو',
      durationSec: autoRes.durationSecSimulated,
      finalAttackerMorale: autoRes.finalAttackerMorale,
      squads: [
        { squadId: 'sq_infantry', unitClass: 'infantry', deployed: 150, survived: 130, damageDealt: 4200, kills: 70 },
        { squadId: 'sq_archer', unitClass: 'archer', deployed: 90, survived: 85, damageDealt: 5100, kills: 64 },
      ],
      heroes: [
        { heroId: 'h1', nameFa: 'پهلوان رستم دستان', damageDealt: 2400, abilitiesCast: 3, moraleRestored: 40 },
      ],
      loot: outcome.loot,
    });
    expect(report.schemaVersion).toBe(2);
    expect(report.topDamageSquadLabelFa).toBe('کمانداران تیرباران');
    expect(report.mvpHeroNameFa).toBe('پهلوان رستم دستان');
  });

  it('Phase 200 (FINAL): passes 500-unit ultra_cool stress audit & issues 200/200 Gold Completion Seal', () => {
    const cert = runTacticalSiege500UnitStressAudit('ultra_cool', 10);
    expect(cert.globalPhaseCompleted).toBe(200);
    expect(cert.totalGlobalPhases).toBe(200);
    expect(cert.simulatedUnits).toBe(500);
    expect(cert.passedFrameBudget).toBe(true);
    expect(cert.passedDrawCallBudget).toBe(true);
    expect(cert.certified).toBe(true);
    expect(cert.goldSealTitleFa).toContain('۲۰۰/۲۰۰');
  });
});
