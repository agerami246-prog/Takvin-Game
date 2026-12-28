import { describe, expect, it } from 'vitest';
import {
  TACTICAL_SIEGE_ROADMAP_CURRENT_PHASE,
  TACTICAL_SIEGE_GLOBAL_PHASE_NUMBER,
  TACTICAL_SIEGE_WAVES_1_TO_2_STORAGE_PREFIXES,
  SIEGE_TILE_BREACH,
  SIEGE_TILE_MAIN_GATE,
  SIEGE_TILE_CENTRAL_PLAZA,
  createTacticalSiegeMap,
  getSiegeCellIndex,
  getElevationAdvantage,
  serializeTacticalSiegeMapSummary,
  TACTICAL_UNIT_CLASSES,
  TACTICAL_FORMATIONS,
  computeFormationOffsetsInto,
  MAX_TACTICAL_CROWD_UNITS,
  createTacticalFlowFieldContext,
  spawnUnitIntoCrowd,
  recomputeFlowFieldZeroAlloc,
  stepCrowdZeroAlloc,
  packCrowdRenderBufferInto,
  createCombatResolutionScratch,
  resolveCombatExchangeInto,
  getCosmicSchoolMultiplier,
  createCityFortificationState,
  applyGateDamage,
  stepArcherTowers,
  createCommanderOrderState,
  issueCommanderOrder,
  createTacticalSelectionState,
  applyDesktopBoxSelect,
  applyMobileTapSelect,
  appendMobileDragWaypoint,
  resolveRightClickContextOrder,
  createCityDefenderAiState,
  evaluateCityDefenderAi,
  createHeroAbilityCooldownMap,
  triggerTacticalHeroAbility,
  tickHeroAbilityCooldowns,
  createActiveSiegeAsset,
  executeSiegeAssetStrike,
  tickSiegeAssetCooldowns,
} from '../index';
import {
  UNIFIED_GAMEPLAY_SUBSYSTEM_PREFIXES,
} from '../../unifiedSubsystemBackupEngine';

describe('Roadmap 5 — Waves 1 & 2 Tactical Siege Engines (Phases 1–10 / Global 181–190)', () => {
  it('registers all 10 Wave 1–2 storage prefixes in unifiedSubsystemBackupEngine & tracks phase pointers', () => {
    expect(TACTICAL_SIEGE_ROADMAP_CURRENT_PHASE).toBeGreaterThanOrEqual(10);
    expect(TACTICAL_SIEGE_GLOBAL_PHASE_NUMBER).toBeGreaterThanOrEqual(190);
    expect(TACTICAL_SIEGE_WAVES_1_TO_2_STORAGE_PREFIXES).toHaveLength(10);

    for (const prefix of TACTICAL_SIEGE_WAVES_1_TO_2_STORAGE_PREFIXES) {
      expect(UNIFIED_GAMEPLAY_SUBSYSTEM_PREFIXES).toContain(prefix);
    }
  });

  it('Phase 181: builds deterministic tactical city map with gates, towers, high ground, central plaza & compact summary', () => {
    const mapA = createTacticalSiegeMap(23, 5, 32);
    const mapB = createTacticalSiegeMap(23, 5, 32);

    expect(mapA.tiles.length).toBe(32 * 32);
    expect(mapA.elevations.length).toBe(32 * 32);
    expect(mapA.towerCells.length).toBe(6);
    expect(mapA.wallCount).toBeGreaterThan(20);
    expect(Array.from(mapA.tiles)).toEqual(Array.from(mapB.tiles));

    const mainGate = mapA.pointsOfInterest.find((p) => p.id === 'main_gate')!;
    const plaza = mapA.pointsOfInterest.find((p) => p.id === 'central_plaza')!;
    expect(mapA.tiles[getSiegeCellIndex(mapA.width, mainGate.cellX, mainGate.cellZ)]).toBe(
      SIEGE_TILE_MAIN_GATE,
    );
    expect(mapA.tiles[getSiegeCellIndex(mapA.width, plaza.cellX, plaza.cellZ)]).toBe(
      SIEGE_TILE_CENTRAL_PLAZA,
    );

    const tower = mapA.towerCells[0];
    expect(getElevationAdvantage(mapA, tower.cellX, tower.cellZ, mainGate.cellX, mainGate.cellZ)).toBe(1.2);

    const summary = serializeTacticalSiegeMapSummary(mapA, 1000);
    expect(summary.schemaVersion).toBe(2);
    expect(summary.breachedCellIndices).toEqual([]);
  });

  it('Phase 182: generates Zero-Allocation formation slots for all 4 formations & 4 unit classes', () => {
    expect(Object.keys(TACTICAL_UNIT_CLASSES)).toHaveLength(4);
    expect(Object.keys(TACTICAL_FORMATIONS)).toHaveLength(4);

    const outX = new Float32Array(60);
    const outZ = new Float32Array(60);
    for (const formId of ['wedge', 'shield_wall', 'encirclement', 'flank_strike'] as const) {
      const written = computeFormationOffsetsInto(formId, 50, 32, 48, 0, 1.2, outX, outZ);
      expect(written).toBe(50);
      expect(Number.isFinite(outX[0])).toBe(true);
      expect(Number.isFinite(outZ[49])).toBe(true);
    }
  });

  it('Phase 183: runs 500-unit Zero-Allocation Flow Field & spatial separation smoothly inside frame budget', () => {
    const map = createTacticalSiegeMap(42, 4, 32);
    const ctx = createTacticalFlowFieldContext(map, MAX_TACTICAL_CROWD_UNITS);

    for (let i = 0; i < MAX_TACTICAL_CROWD_UNITS; i++) {
      const row = Math.floor(i / 25);
      const col = i % 25;
      const x = 10 + col * 1.6;
      const z = 48 + row * 0.7;
      const spawned = spawnUnitIntoCrowd(ctx, x, z, i < 350 ? 0 : 1, (i % 4) as 0 | 1 | 2 | 3, 4.0, 0.45, 95);
      expect(spawned).toBe(i);
    }

    const plaza = map.pointsOfInterest.find((p) => p.id === 'central_plaza')!;
    expect(recomputeFlowFieldZeroAlloc(ctx, map, plaza.cellX, plaza.cellZ)).toBe(true);

    const t0 = performance.now();
    let moved = 0;
    for (let step = 0; step < 5; step++) {
      moved = stepCrowdZeroAlloc(ctx, map, 0.016);
    }
    const elapsedMs = performance.now() - t0;

    expect(moved).toBeGreaterThan(200);
    expect(elapsedMs).toBeLessThan(250);

    const renderBuf = new Float32Array(MAX_TACTICAL_CROWD_UNITS * 4);
    const packed = packCrowdRenderBufferInto(ctx, renderBuf);
    expect(packed).toBe(MAX_TACTICAL_CROWD_UNITS);
  });

  it('Phase 184: resolves counter matrix, 4-school cycle, rear/flank bonus, morale rout & hero protection', () => {
    expect(getCosmicSchoolMultiplier('science', 'mythic')).toBe(1.18);
    expect(getCosmicSchoolMultiplier('mythic', 'science')).toBe(0.88);

    const out = createCombatResolutionScratch();
    resolveCombatExchangeInto(
      {
        attackerClass: 'cavalry',
        defenderClass: 'archer',
        attackerFormation: 'wedge',
        defenderFormation: 'flank_strike',
        attackerSchool: 'arcane',
        defenderSchool: 'science',
        attackerMorale: 90,
        defenderMorale: 30,
        attackerFacingRad: 0,
        defenderFacingRad: 0, // same facing => rear strike
        isDefenderHero: true,
      },
      out,
    );

    expect(out.angleZone).toBe('rear');
    expect(out.angleMultiplier).toBe(1.5);
    expect(out.counterMultiplier).toBe(1.42);
    expect(out.schoolMultiplier).toBe(1.18);
    expect(out.damageDealt).toBeGreaterThan(35);
    expect(out.triggeredRout).toBe(true);
    expect(out.defenderMoraleBand).toBe('routed');
    expect(out.heroProtectedFromPermadeath).toBe(true);
  });

  it('Phases 185 & 188 & 190: breaches gate via siege weapon/dragon, triggers Defender AI plug_breach & anti-stalemate sally', () => {
    let map = createTacticalSiegeMap(99, 3, 32);
    const fort = createCityFortificationState(map);
    const ai = createCityDefenderAiState();

    // Archer towers fire when enemy in range
    const volley = stepArcherTowers(fort, 0.016, 12);
    expect(volley.volleysFired).toBe(fort.towers.length);
    expect(volley.totalDamage).toBeGreaterThan(0);

    // Battering ram + Elder Dragon breach main gate
    const ram = createActiveSiegeAsset('ram_1', 'battering_ram', 32, 46);
    const dragon = createActiveSiegeAsset('dragon_1', 'dragon', 30, 50);
    expect(dragon.altitude).toBeGreaterThan(0);

    let breached = false;
    for (let i = 0; i < 6 && !breached; i++) {
      const r1 = executeSiegeAssetStrike(ram, fort, map, 'main_gate');
      map = r1.map;
      if (r1.breachJustOpened) breached = true;
      if (!breached) {
        const r2 = executeSiegeAssetStrike(dragon, fort, map, 'main_gate');
        map = r2.map;
        if (r2.breachJustOpened) breached = true;
      }
      tickSiegeAssetCooldowns([ram, dragon], 5);
      tickSiegeAssetCooldowns([ram, dragon], 5);
      tickSiegeAssetCooldowns([ram, dragon], 5);
    }

    expect(breached).toBe(true);
    const mainGatePoi = map.pointsOfInterest.find((p) => p.id === 'main_gate')!;
    expect(map.tiles[getSiegeCellIndex(map.width, mainGatePoi.cellX, mainGatePoi.cellZ)]).toBe(
      SIEGE_TILE_BREACH,
    );

    const decision = evaluateCityDefenderAi(
      ai,
      fort,
      {
        mainGateAttackers: 60,
        leftFlankAttackers: 10,
        rightFlankAttackers: 10,
        activeSiegeWeapons: 1,
        activeEnemyArchers: 20,
        elapsedSecWithoutContact: 0,
      },
      1.0,
    );
    expect(decision.posture).toBe('plug_breach');
    expect(decision.towerPriorityTargetClass).toBe('siege');
    expect(decision.reinforcementsDispatched).toBeGreaterThan(0);

    // Anti-stalemate sally check on unbreached fort
    const freshMap = createTacticalSiegeMap(101, 2, 32);
    const freshFort = createCityFortificationState(freshMap);
    const freshAi = createCityDefenderAiState();
    const sallyDecision = evaluateCityDefenderAi(
      freshAi,
      freshFort,
      {
        mainGateAttackers: 10,
        leftFlankAttackers: 0,
        rightFlankAttackers: 0,
        activeSiegeWeapons: 0,
        activeEnemyArchers: 5,
        elapsedSecWithoutContact: 30,
      },
      4.5,
    );
    expect(sallyDecision.antiStalemateSallyTriggered).toBe(true);
    expect(sallyDecision.posture).toBe('sally_counterattack');
  });

  it('Phases 186, 187 & 189: handles commander orders (with double-tap guard), mobile/desktop selection, and F–S hero abilities', () => {
    const orderState = createCommanderOrderState('shield_wall');
    const first = issueCommanderOrder(orderState, {
      type: 'advance',
      squadIds: ['sq_1', 'sq_2'],
      nowMs: 1000,
    });
    expect(first.accepted).toBe(true);

    // Duplicate within 250ms rejected
    const dup = issueCommanderOrder(orderState, {
      type: 'advance',
      squadIds: ['sq_1', 'sq_2'],
      nowMs: 1100,
    });
    expect(dup.accepted).toBe(false);
    expect(dup.reason).toBe('double_tap_guard');

    const retreat = issueCommanderOrder(orderState, {
      type: 'tactical_retreat',
      squadIds: ['sq_1'],
      nowMs: 1500,
    });
    expect(retreat.accepted).toBe(true);
    expect(orderState.retreatActive).toBe(true);

    // Selection: Desktop Box Select & Mobile Tap + Drag Waypoints
    const map = createTacticalSiegeMap(7, 2, 32);
    const crowd = createTacticalFlowFieldContext(map, 20);
    spawnUnitIntoCrowd(crowd, 12, 50, 0, 0, 3.6, 0.45);
    spawnUnitIntoCrowd(crowd, 14, 51, 0, 1, 3.9, 0.45);
    spawnUnitIntoCrowd(crowd, 30, 50, 1, 0, 3.6, 0.45); // defender ignored

    const sel = createTacticalSelectionState('desktop_mouse');
    expect(applyDesktopBoxSelect(sel, crowd, 10, 48, 20, 54)).toBe(2);
    expect(applyMobileTapSelect(sel, crowd, 12, 50, 2.0, 0)).toBe(1);
    expect(appendMobileDragWaypoint(sel, 12, 48)).toBe(true);
    expect(appendMobileDragWaypoint(sel, 12.2, 48.1)).toBe(false); // too close
    expect(appendMobileDragWaypoint(sel, 15, 44)).toBe(true);
    expect(sel.dragWaypointCount).toBe(2);

    const rc = resolveRightClickContextOrder({
      clickedGateId: 'main_gate',
      targetX: 32,
      targetZ: 44,
    });
    expect(rc.orderType).toBe('focus_target');

    // Hero F vs S ability scaling & cooldown
    const cdsF = createHeroAbilityCooldownMap();
    const cdsS = createHeroAbilityCooldownMap();
    const resF = triggerTacticalHeroAbility(cdsF, 'shockwave', 'F');
    const resS = triggerTacticalHeroAbility(cdsS, 'shockwave', 'S');
    expect(resF.activated).toBe(true);
    expect(resS.activated).toBe(true);
    expect(resS.shockwaveDamage).toBeGreaterThan(resF.shockwaveDamage);
    expect(resS.shockwaveDamage).toBeLessThanOrEqual(120); // anti-Power-Creep cap

    const blocked = triggerTacticalHeroAbility(cdsS, 'shockwave', 'S');
    expect(blocked.activated).toBe(false);
    expect(blocked.reason).toBe('on_cooldown');

    tickHeroAbilityCooldowns(cdsS, 5);
    tickHeroAbilityCooldowns(cdsS, 5);
    tickHeroAbilityCooldowns(cdsS, 5);
    expect(cdsS.shockwave).toBe(0);
  });
});
