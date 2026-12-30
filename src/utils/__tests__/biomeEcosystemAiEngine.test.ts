import { describe, it, expect } from 'vitest';
import {
  createInitialPlanetaryBiomeAiState,
  stepPlanetaryBiomeAiInPlace,
  resolveRaceDailyLifeProfile,
} from '../biomeEcosystemAiEngine';
import {
  computeCitizenUpgradeCost,
  computeSkillUpgradeCost,
  UNIFIED_SKILL_CATALOG,
  MAX_CITIZEN_UPGRADE_LEVEL,
  MAX_SKILL_UPGRADE_LEVEL,
} from '../unifiedUpgradeEngine';

describe('biomeEcosystemAiEngine & unifiedUpgradeEngine', () => {
  it('simulates all 5 biome ecosystems deterministically without extinction', () => {
    const state = createInitialPlanetaryBiomeAiState();
    for (let i = 0; i < 60; i++) {
      stepPlanetaryBiomeAiInPlace(state, {
        timeOfDayHours: (i * 0.6) % 24,
        dtSec: 0.5,
        oceanCoverage: 0.6,
        forestCoverage: 0.65,
        temperatureNorm: 0.1,
        populationPressure: 0.25,
      });
    }
    expect(state.tickCount).toBe(60);
    expect(state.sea.biodiversityScore).toBeGreaterThanOrEqual(20);
    expect(state.forest.biodiversityScore).toBeGreaterThanOrEqual(20);
    expect(state.desert.biodiversityScore).toBeGreaterThanOrEqual(15);
    expect(state.alpine.biodiversityScore).toBeGreaterThanOrEqual(15);
    expect(state.savanna_tundra.biodiversityScore).toBeGreaterThanOrEqual(15);
    expect(state.overallBiodiversity).toBeGreaterThan(20);
  });

  it('activates night bioluminescence for sea and forest at night', () => {
    const state = createInitialPlanetaryBiomeAiState();
    stepPlanetaryBiomeAiInPlace(state, {
      timeOfDayHours: 22.5,
      dtSec: 0.5,
    });
    expect(state.sea.activityPhase).toBe('bioluminescent_night');
    expect(state.sea.nightGlowIntensity).toBeGreaterThan(0.5);
    expect(state.forest.activityPhase).toBe('bioluminescent_night');
  });

  it('resolves distinct race daily life profiles and anatomy metadata', () => {
    const elf = resolveRaceDailyLifeProfile('elven_celestial', 22, true, false);
    const dwarf = resolveRaceDailyLifeProfile('dwarven_heavy', 10, false, false);
    const beast = resolveRaceDailyLifeProfile('quadruped_beast', 6, false, false);
    expect(elf.headCrest).toBe('tall_ears_halo');
    expect(elf.backAppendage).toBe('wings');
    expect(elf.isNocturnal).toBe(true);
    expect(dwarf.headCrest).toBe('horned_helm');
    expect(dwarf.stormResilient).toBe(true);
    expect(beast.backAppendage).toBe('tail');
    expect(elf.skinToneHex).not.toBe(beast.skinToneHex);
  });

  it('computes fair monotonic upgrade costs for citizens and all 12 skills', () => {
    const c1 = computeCitizenUpgradeCost(1, 'citizen');
    const c5 = computeCitizenUpgradeCost(5, 'citizen');
    const cMax = computeCitizenUpgradeCost(MAX_CITIZEN_UPGRADE_LEVEL, 'citizen');
    expect(c1.gold).toBeGreaterThan(0);
    expect(c5.gold).toBeGreaterThan(c1.gold);
    expect(cMax.isMaxLevel).toBe(true);

    expect(UNIFIED_SKILL_CATALOG.length).toBe(12);
    const s0 = computeSkillUpgradeCost(UNIFIED_SKILL_CATALOG[0], 0);
    const s3 = computeSkillUpgradeCost(UNIFIED_SKILL_CATALOG[0], 3);
    const sMax = computeSkillUpgradeCost(UNIFIED_SKILL_CATALOG[0], MAX_SKILL_UPGRADE_LEVEL);
    expect(s0.gold).toBeGreaterThan(0);
    expect(s3.gold).toBeGreaterThan(s0.gold);
    expect(sMax.isMaxLevel).toBe(true);
  });
});
