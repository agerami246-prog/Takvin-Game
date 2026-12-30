import { describe, expect, it } from 'vitest';
import {
  createBlackHoleAiSnapshot,
  evaluateBlackHoleAiSnapshotInPlace,
  evaluateCosmicMissionOutcome,
} from '../blackHoleAiEngine';
import {
  BATTLEFIELD_ATMOSPHERES,
  buildMergedSiegeFortificationGeometries,
  buildMergedSiegeWarriorGeometry,
  resolveBattlefieldBiome,
} from '../battlefieldRealismEngine';

describe('blackHoleAiEngine & battlefieldRealismEngine', () => {
  it('computes finite black hole AI lifecycle and reduces instability with containment pulse', () => {
    const snapBase = createBlackHoleAiSnapshot();
    const snapContained = createBlackHoleAiSnapshot();

    evaluateBlackHoleAiSnapshotInPlace(
      { planetSeedId: 'seed_persia_1', gameYear: 42, playerLevel: 8, singularityTechLevel: 1, containmentBoost: 0, timeSec: 12.5 },
      snapBase,
    );
    evaluateBlackHoleAiSnapshotInPlace(
      { planetSeedId: 'seed_persia_1', gameYear: 42, playerLevel: 8, singularityTechLevel: 3, containmentBoost: 0.85, timeSec: 12.5 },
      snapContained,
    );

    expect(Number.isFinite(snapBase.instability)).toBe(true);
    expect(Number.isFinite(snapBase.massSolar)).toBe(true);
    expect(snapContained.instability).toBeLessThan(snapBase.instability);
    expect(snapContained.containmentStrength).toBeGreaterThan(snapBase.containmentStrength);
    expect(snapContained.phaseLabelFa.length).toBeGreaterThan(3);
  });

  it('evaluates cosmic mission risk/reward with anti-soft-lock partial salvage on setback', () => {
    const snap = createBlackHoleAiSnapshot();
    evaluateBlackHoleAiSnapshotInPlace(
      { planetSeedId: 'seed_void', gameYear: 99, playerLevel: 10, singularityTechLevel: 2, containmentBoost: 0.5, timeSec: 5 },
      snap,
    );

    const outcome = evaluateCosmicMissionOutcome({
      missionId: 'bh_hawking_harvest',
      riskLabel: 'متوسط',
      armyPower: 600,
      minPower: 400,
      heroCount: 3,
      snapshot: snap,
      rollSeed: 1001,
    });

    expect(outcome.successChance).toBeGreaterThanOrEqual(0.38);
    expect(outcome.successChance).toBeLessThanOrEqual(0.98);
    expect(outcome.yieldMultiplier).toBeGreaterThanOrEqual(0.45);
    expect(outcome.statusNoteFa.length).toBeGreaterThan(5);
  });

  it('resolves all 5 battlefield biomes and builds merged siege warrior & fortification geometries', () => {
    expect(resolveBattlefieldBiome({ isHellBattle: true })).toBe('hell_volcanic');
    expect(resolveBattlefieldBiome({ biomeHint: 'کویر و بیابان' })).toBe('desert');
    expect(resolveBattlefieldBiome({ biomeHint: 'tundra_snow' })).toBe('tundra');
    expect(resolveBattlefieldBiome({ biomeHint: 'dungeon_crypt' })).toBe('dungeon_stone');
    expect(resolveBattlefieldBiome({ biomeHint: 'temperate' })).toBe('grassland');
    expect(BATTLEFIELD_ATMOSPHERES.hell_volcanic.fogColor).toBe('#3b1212');

    const warriorGeo = buildMergedSiegeWarriorGeometry();
    expect(warriorGeo.attributes.position.count).toBeGreaterThan(30);
    warriorGeo.dispose();

    const { wallGeo, towerGeo } = buildMergedSiegeFortificationGeometries(2);
    expect(wallGeo.attributes.position.count).toBeGreaterThan(36);
    expect(towerGeo.attributes.position.count).toBeGreaterThan(36);
    wallGeo.dispose();
    towerGeo.dispose();
  });
});
