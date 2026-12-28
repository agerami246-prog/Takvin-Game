import { describe, expect, it } from 'vitest';
import type { CitizenRoutineRole } from '../livingWorldRoutines';
import { getTownHallLevelRequirements } from '../townHallUpgradeRequirementsEngine';
import {
  BUILDABLE_PROFESSION_WORKPLACE_KEYS,
  MAIN_HOUSE_MAX_LEVEL,
  MAIN_HOUSE_MIN_LEVEL,
  PROFESSION_UNLOCK_REGISTRY,
  PROFESSION_WORKPLACE_CYCLE_YIELDS,
  PROFESSION_WORKPLACE_SPECS,
  buildProfessionWorkplaceAtomic,
  clearBuiltProfessionWorkplacesStorage,
  computeBuiltWorkplacesCycleBonuses,
  formatMainHouseUnlockNotificationFa,
  getBuildingLockBadgeFa,
  getBuiltProfessionWorkplacesStorageKey,
  getNewlyUnlockedContentAtLevel,
  getProfessionWorkplaceBuildCost,
  getProfessionWorkplaceCycleYield,
  getProfessionWorkplaceSpec,
  getRequiredMainHouseLevelForBuilding,
  getUnlockedProfessionsForMainHouseLevel,
  isBuildingUnlockedAtMainHouseLevel,
  loadBuiltProfessionWorkplaces,
  migrateLegacyBuiltProfessionWorkplaces,
  sanitizeBuiltProfessionWorkplaces,
  sanitizeMainHouseLevel,
  saveBuiltProfessionWorkplaces,
  shouldShowProfessionBuilding3D,
  toPersianDigits,
} from '../mainHouseProgressionEngine';

const ALL_CITIZEN_ROUTINE_ROLES: readonly CitizenRoutineRole[] = [
  'farmer',
  'fisher',
  'miner',
  'craftsman',
  'blacksmith',
  'baker',
  'scholar',
  'child_student',
  'hunter_guild',
  'soldier',
  'citizen',
];

describe('mainHouseProgressionEngine', () => {
  it('maps every discovered profession to a unique dedicated 3D building', () => {
    expect(PROFESSION_UNLOCK_REGISTRY.length).toBe(16);

    const registeredIds = new Set(PROFESSION_UNLOCK_REGISTRY.map((entry) => entry.id));
    for (const role of ALL_CITIZEN_ROUTINE_ROLES) {
      expect(registeredIds.has(role)).toBe(true);
    }

    expect(registeredIds.has('merchant')).toBe(true);
    expect(registeredIds.has('water_miller')).toBe(true);
    expect(registeredIds.has('lab_researcher')).toBe(true);
    expect(registeredIds.has('medicine')).toBe(true);
    expect(registeredIds.has('arts_media')).toBe(true);

    // Strict 1:1 unique buildingKey and meshComponentName mapping
    const buildingKeys = PROFESSION_UNLOCK_REGISTRY.map((entry) => entry.buildingKey);
    const meshNames = PROFESSION_UNLOCK_REGISTRY.map((entry) => entry.meshComponentName);
    expect(new Set(buildingKeys).size).toBe(PROFESSION_UNLOCK_REGISTRY.length);
    expect(new Set(meshNames).size).toBe(PROFESSION_UNLOCK_REGISTRY.length);

    const existingCount = PROFESSION_UNLOCK_REGISTRY.filter((e) => e.isExistingMesh).length;
    const newCount = PROFESSION_UNLOCK_REGISTRY.filter((e) => !e.isExistingMesh).length;
    expect(existingCount).toBe(9);
    expect(newCount).toBe(7);

    // Every unlock level is within [1, 5]
    for (const entry of PROFESSION_UNLOCK_REGISTRY) {
      expect(entry.unlockMainHouseLevel).toBeGreaterThanOrEqual(MAIN_HOUSE_MIN_LEVEL);
      expect(entry.unlockMainHouseLevel).toBeLessThanOrEqual(MAIN_HOUSE_MAX_LEVEL);
      expect(entry.titleFa.trim().length).toBeGreaterThan(0);
      expect(entry.buildingTitleFa.trim().length).toBeGreaterThan(0);
      expect(getRequiredMainHouseLevelForBuilding(entry.buildingKey)).toBe(
        entry.unlockMainHouseLevel,
      );
    }
  });

  it('places all 7 new StaticMergedGroup workplaces with finite, non-overlapping outer-ring coordinates', () => {
    expect(PROFESSION_WORKPLACE_SPECS.length).toBe(7);

    const newRegistryEntries = PROFESSION_UNLOCK_REGISTRY.filter((e) => !e.isExistingMesh);
    const specKeys = new Set(PROFESSION_WORKPLACE_SPECS.map((s) => s.buildingKey));
    expect(specKeys.size).toBe(7);

    for (const entry of newRegistryEntries) {
      const spec = PROFESSION_WORKPLACE_SPECS.find((s) => s.buildingKey === entry.buildingKey);
      expect(spec).toBeDefined();
      expect(spec?.unlockMainHouseLevel).toBe(entry.unlockMainHouseLevel);
      expect(getProfessionWorkplaceSpec(spec!.buildingKey)).toBe(spec);
    }

    for (let i = 0; i < PROFESSION_WORKPLACE_SPECS.length; i += 1) {
      const a = PROFESSION_WORKPLACE_SPECS[i];
      expect(Number.isFinite(a.x)).toBe(true);
      expect(Number.isFinite(a.z)).toBe(true);
      expect(Number.isFinite(a.rotationY)).toBe(true);
      expect(Number.isFinite(a.scale)).toBe(true);
      expect(a.scale).toBeGreaterThan(0);
      expect(Number.isFinite(a.footprintRadius)).toBe(true);
      expect(a.footprintRadius).toBeGreaterThan(0);

      // Must sit outside the inner starter village ring (~6.2)
      const distFromOrigin = Math.hypot(a.x, a.z);
      expect(distFromOrigin).toBeGreaterThan(7.5);

      for (let j = i + 1; j < PROFESSION_WORKPLACE_SPECS.length; j += 1) {
        const b = PROFESSION_WORKPLACE_SPECS[j];
        const pairwiseDist = Math.hypot(a.x - b.x, a.z - b.z);
        expect(pairwiseDist).toBeGreaterThan(a.footprintRadius + b.footprintRadius);
      }
    }
  });

  it('has zero progression soft-locks against Town Hall upgrade requirements', () => {
    for (let level = 1; level <= 4; level += 1) {
      const reqs = getTownHallLevelRequirements(level);
      const buildingEntries = Object.entries(reqs.buildings);
      for (const [buildingKey, count] of buildingEntries) {
        if ((count ?? 0) <= 0) continue;
        const requiredMainHouseLevel = getRequiredMainHouseLevelForBuilding(buildingKey);
        expect(requiredMainHouseLevel).toBeLessThanOrEqual(level);
        expect(isBuildingUnlockedAtMainHouseLevel(buildingKey, level, 0)).toBe(true);
      }
    }
  });

  it('gates construction by Main House level and preserves schemaVersion: 2 backward compatibility', () => {
    // At Lv.1, starter structures are unlocked and higher-tier ones are locked
    expect(isBuildingUnlockedAtMainHouseLevel('house', 1)).toBe(true);
    expect(isBuildingUnlockedAtMainHouseLevel('farm', 1)).toBe(true);
    expect(isBuildingUnlockedAtMainHouseLevel('bakery', 1)).toBe(true);
    expect(isBuildingUnlockedAtMainHouseLevel('water_mill', 1)).toBe(true);

    expect(isBuildingUnlockedAtMainHouseLevel('barracks', 1)).toBe(false);
    expect(isBuildingUnlockedAtMainHouseLevel('blacksmith', 1)).toBe(false);
    expect(isBuildingUnlockedAtMainHouseLevel('market', 1)).toBe(false);
    expect(isBuildingUnlockedAtMainHouseLevel('school', 2)).toBe(false);
    expect(isBuildingUnlockedAtMainHouseLevel('lab', 2)).toBe(false);
    expect(isBuildingUnlockedAtMainHouseLevel('university', 3)).toBe(false);
    expect(isBuildingUnlockedAtMainHouseLevel('hunter_guild', 3)).toBe(false);
    expect(isBuildingUnlockedAtMainHouseLevel('healing_house', 3)).toBe(false);
    expect(isBuildingUnlockedAtMainHouseLevel('arts_pavilion', 4)).toBe(false);

    // Clear Persian lock labels
    expect(getBuildingLockBadgeFa('barracks', 1)).toBe('بازگشایی در سطح ۲ خانه اصلی');
    expect(getBuildingLockBadgeFa('school', 1)).toBe('بازگشایی در سطح ۳ خانه اصلی');
    expect(getBuildingLockBadgeFa('university', 2)).toBe('بازگشایی در سطح ۴ خانه اصلی');
    expect(getBuildingLockBadgeFa('arts_pavilion', 4)).toBe('بازگشایی در سطح ۵ خانه اصلی');
    expect(getBuildingLockBadgeFa('school', 3)).toBeNull();

    // schemaVersion: 2 legacy saves — already-built structures are NEVER locked or hidden
    expect(isBuildingUnlockedAtMainHouseLevel('barracks', 1, 1)).toBe(true);
    expect(isBuildingUnlockedAtMainHouseLevel('lab', 1, 1)).toBe(true);
    expect(isBuildingUnlockedAtMainHouseLevel('arts_pavilion', 1, 2)).toBe(true);
    expect(getBuildingLockBadgeFa('lab', 1, 1)).toBeNull();
    expect(shouldShowProfessionBuilding3D('hunter_guild', 1, true)).toBe(true);
    expect(shouldShowProfessionBuilding3D('hunter_guild', 1, false)).toBe(false);

    // Normalization of alias keys
    expect(getRequiredMainHouseLevelForBuilding('WATERMILL')).toBe(1);
    expect(getRequiredMainHouseLevelForBuilding('laboratory')).toBe(3);
    expect(getRequiredMainHouseLevelForBuilding('academy')).toBe(4);
    expect(getRequiredMainHouseLevelForBuilding('forge')).toBe(2);
    expect(getRequiredMainHouseLevelForBuilding('unknown_legacy_key')).toBe(1);
  });

  it('computes progressive unlocks and concise Persian announcements on upgrade', () => {
    expect(getUnlockedProfessionsForMainHouseLevel(1).length).toBe(4);
    expect(getUnlockedProfessionsForMainHouseLevel(2).length).toBe(9);
    expect(getUnlockedProfessionsForMainHouseLevel(3).length).toBe(12);
    expect(getUnlockedProfessionsForMainHouseLevel(4).length).toBe(15);
    expect(getUnlockedProfessionsForMainHouseLevel(5).length).toBe(16);

    const diff1to2 = getNewlyUnlockedContentAtLevel(1, 2);
    expect(diff1to2.unlockedProfessions.length).toBe(5);
    const msg1to2 = formatMainHouseUnlockNotificationFa(1, 2);
    expect(msg1to2).not.toBeNull();
    expect(msg1to2).toContain('سطح ۲');
    expect(msg1to2).toContain('سربازخانه');
    expect(msg1to2).toContain('آهنگری و زرادخانه');

    const diff2to3 = getNewlyUnlockedContentAtLevel(2, 3);
    expect(diff2to3.unlockedProfessions.map((p) => p.buildingKey)).toEqual([
      'school',
      'lab',
      'craftsman_workshop',
    ]);

    const diff3to4 = getNewlyUnlockedContentAtLevel(3, 4);
    expect(diff3to4.unlockedProfessions.map((p) => p.buildingKey)).toEqual([
      'university',
      'hunter_guild',
      'healing_house',
    ]);

    const diff4to5 = getNewlyUnlockedContentAtLevel(4, 5);
    expect(diff4to5.unlockedProfessions.map((p) => p.buildingKey)).toEqual(['arts_pavilion']);
    expect(formatMainHouseUnlockNotificationFa(4, 5)).toContain('تالار هنر و فرهنگ');

    // No-op / downgrade cases produce empty diff and null message
    expect(getNewlyUnlockedContentAtLevel(5, 5).unlockedProfessions).toEqual([]);
    expect(formatMainHouseUnlockNotificationFa(5, 5)).toBeNull();
    expect(getNewlyUnlockedContentAtLevel(3, 2).unlockedProfessions).toEqual([]);
    expect(formatMainHouseUnlockNotificationFa(3, 2)).toBeNull();
  });

  it('guards non-finite and out-of-range inputs cleanly', () => {
    expect(sanitizeMainHouseLevel(NaN)).toBe(1);
    expect(sanitizeMainHouseLevel(Infinity)).toBe(1);
    expect(sanitizeMainHouseLevel(-Infinity)).toBe(1);
    expect(sanitizeMainHouseLevel(0)).toBe(1);
    expect(sanitizeMainHouseLevel(-5)).toBe(1);
    expect(sanitizeMainHouseLevel(2.9)).toBe(2);
    expect(sanitizeMainHouseLevel(99)).toBe(MAIN_HOUSE_MAX_LEVEL);
    expect(sanitizeMainHouseLevel(undefined)).toBe(1);

    expect(isBuildingUnlockedAtMainHouseLevel('barracks', NaN, NaN)).toBe(false);
    expect(isBuildingUnlockedAtMainHouseLevel('barracks', Infinity, -3)).toBe(false);
    expect(getBuildingLockBadgeFa('school', NaN, -2)).toBe('بازگشایی در سطح ۳ خانه اصلی');

    expect(toPersianDigits(NaN)).toBe('۰');
    expect(toPersianDigits(-10)).toBe('۰');
    expect(toPersianDigits(12345)).toBe('۱۲۳۴۵');
  });

  it('keeps registries deeply frozen and helper outputs deterministic', () => {
    expect(Object.isFrozen(PROFESSION_UNLOCK_REGISTRY)).toBe(true);
    expect(Object.isFrozen(PROFESSION_WORKPLACE_SPECS)).toBe(true);
    for (const entry of PROFESSION_UNLOCK_REGISTRY) {
      expect(Object.isFrozen(entry)).toBe(true);
      expect(Object.isFrozen(entry.linkedJobBranchIds)).toBe(true);
      expect(Object.isFrozen(entry.linkedBuildOptionIds)).toBe(true);
    }
    for (const spec of PROFESSION_WORKPLACE_SPECS) {
      expect(Object.isFrozen(spec)).toBe(true);
    }

    const first = getNewlyUnlockedContentAtLevel(1, 3);
    const second = getNewlyUnlockedContentAtLevel(1, 3);
    expect(first).toEqual(second);
  });

  describe('player-buildable profession workplaces (atomic, saveId-scoped, migration-safe)', () => {
    it('supports atomic construction, level locks, double-build protection, and anti-soft-lock floors', () => {
      expect(BUILDABLE_PROFESSION_WORKPLACE_KEYS.length).toBe(11);
      const bakeryCost = getProfessionWorkplaceBuildCost('bakery');
      const marketCost = getProfessionWorkplaceBuildCost('market');

      // Lv.1 can build bakery atomically
      const initialKeys: string[] = [];
      const builtBakery = buildProfessionWorkplaceAtomic({
        buildingKey: 'bakery',
        mainHouseLevel: 1,
        builtKeys: initialKeys,
        gold: bakeryCost.gold + 50,
        energy: bakeryCost.energy + 10,
      });
      expect(builtBakery.ok).toBe(true);
      expect(builtBakery.nextBuiltKeys).toEqual(['bakery']);
      expect(builtBakery.deductedGold).toBe(bakeryCost.gold);
      expect(builtBakery.deductedEnergy).toBe(bakeryCost.energy);
      expect(builtBakery.nextGold).toBe(50);
      expect(builtBakery.nextEnergy).toBe(10);
      expect(initialKeys).toEqual([]); // immutable

      // Double-build is rejected with zero deduction
      const doubleBuild = buildProfessionWorkplaceAtomic({
        buildingKey: 'bakery',
        mainHouseLevel: 1,
        builtKeys: builtBakery.nextBuiltKeys,
        gold: 9999,
        energy: 9999,
      });
      expect(doubleBuild.ok).toBe(false);
      expect(doubleBuild.deductedGold).toBe(0);
      expect(doubleBuild.deductedEnergy).toBe(0);

      // Market is locked at Lv.1 with clear Persian lock message
      const lockedMarket = buildProfessionWorkplaceAtomic({
        buildingKey: 'market',
        mainHouseLevel: 1,
        builtKeys: [],
        gold: 9999,
        energy: 9999,
      });
      expect(lockedMarket.ok).toBe(false);
      expect(lockedMarket.errorFa).toBe('بازگشایی در سطح ۲ خانه اصلی');
      expect(lockedMarket.deductedGold).toBe(0);

      // Anti-soft-lock floor prevents dropping below reserved gold
      const softLocked = buildProfessionWorkplaceAtomic({
        buildingKey: 'market',
        mainHouseLevel: 2,
        builtKeys: [],
        gold: marketCost.gold + 10,
        energy: marketCost.energy + 10,
        minGoldFloor: 25,
      });
      expect(softLocked.ok).toBe(false);
      expect(softLocked.nextGold).toBe(marketCost.gold + 10);

      // Non-finite inputs are safely clamped to 0 and never produce NaN
      const nanInput = buildProfessionWorkplaceAtomic({
        buildingKey: 'market',
        mainHouseLevel: Number.NaN,
        builtKeys: ['invalid_key', 'market', 'MARKET'] as string[],
        gold: Number.NaN,
        energy: -100,
      });
      expect(nanInput.ok).toBe(false);
      expect(Number.isFinite(nanInput.nextGold)).toBe(true);
      expect(Number.isFinite(nanInput.nextEnergy)).toBe(true);
    });

    it('keeps Lv.1 brand-new saves empty while migrating legacy Lv.>=2 saves safely', () => {
      expect(migrateLegacyBuiltProfessionWorkplaces(1, null)).toEqual([]);
      expect(migrateLegacyBuiltProfessionWorkplaces(1, undefined)).toEqual([]);

      const legacyLv2 = migrateLegacyBuiltProfessionWorkplaces(2, null);
      expect(legacyLv2).toContain('bakery');
      expect(legacyLv2).toContain('blacksmith');
      expect(legacyLv2).toContain('market');
      expect(legacyLv2).not.toContain('arts_pavilion');

      // Explicit empty array on Lv.2 is respected (no forced re-populating)
      expect(migrateLegacyBuiltProfessionWorkplaces(2, [])).toEqual([]);
      expect(sanitizeBuiltProfessionWorkplaces(['bakery', 'BAKERY', 'nope', 42])).toEqual([
        'bakery',
      ]);
    });

    it('isolates built workplaces per saveId/planetId and clears cleanly', () => {
      const store = new Map<string, string>();
      const fakeStorage = {
        get length() {
          return store.size;
        },
        key(index: number) {
          return Array.from(store.keys())[index] ?? null;
        },
        getItem(k: string) {
          return store.get(k) ?? null;
        },
        setItem(k: string, v: string) {
          store.set(k, v);
        },
        removeItem(k: string) {
          store.delete(k);
        },
      };
      const prevWindow = (globalThis as { window?: unknown }).window;
      (globalThis as { window?: unknown }).window = { localStorage: fakeStorage };
      try {
        expect(getBuiltProfessionWorkplacesStorageKey('save_a', 'home')).toBe(
          'takvin_profession_workplaces_save_a_home',
        );
        saveBuiltProfessionWorkplaces('save_a', 'home', ['bakery', 'market']);
        saveBuiltProfessionWorkplaces('save_b', 'home', ['school']);

        expect(loadBuiltProfessionWorkplaces('save_a', 'home')).toEqual(['bakery', 'market']);
        expect(loadBuiltProfessionWorkplaces('save_b', 'home')).toEqual(['school']);

        clearBuiltProfessionWorkplacesStorage('save_a');
        expect(loadBuiltProfessionWorkplaces('save_a', 'home')).toBeNull();
        expect(loadBuiltProfessionWorkplaces('save_b', 'home')).toEqual(['school']);
      } finally {
        (globalThis as { window?: unknown }).window = prevWindow;
      }
    });
    it('grants tangible per-cycle yields for every buildable workplace and keeps Lv.1/Lv.2 costs light', () => {
      expect(getProfessionWorkplaceBuildCost('bakery')).toMatchObject({ gold: 70, energy: 10 });
      expect(getProfessionWorkplaceBuildCost('blacksmith')).toMatchObject({ gold: 120, energy: 20 });
      expect(getProfessionWorkplaceBuildCost('market')).toMatchObject({ gold: 145, energy: 22 });
      expect(getProfessionWorkplaceBuildCost('fishing_dock')).toMatchObject({ gold: 125, energy: 18 });
      expect(getProfessionWorkplaceBuildCost('mine_shaft')).toMatchObject({ gold: 135, energy: 22 });

      for (const key of BUILDABLE_PROFESSION_WORKPLACE_KEYS) {
        const y = getProfessionWorkplaceCycleYield(key);
        expect(y).toEqual(PROFESSION_WORKPLACE_CYCLE_YIELDS[key]);
        expect(Number.isFinite(y.goldPerCycle)).toBe(true);
        const totalBenefit =
          y.goldPerCycle +
          (y.energyRate ?? 0) +
          (y.powerRate ?? 0) +
          (y.wisdomRate ?? 0) +
          (y.populationRate ?? 0) +
          (y.waterCoveragePerCycle ?? 0);
        expect(totalBenefit).toBeGreaterThan(0);
      }

      const bonuses = computeBuiltWorkplacesCycleBonuses([
        'bakery',
        'bakery', // duplicate ignored
        'market',
        'fishing_dock',
        'invalid_workplace',
      ]);
      expect(bonuses.goldPerCycle).toBe(1 + 6 + 2);
      expect(bonuses.energyRate).toBe(4 + 2 + 4);
      expect(bonuses.populationRate).toBe(2);
      expect(bonuses.waterCoveragePerCycle).toBeCloseTo(1.5, 5);

      // Atomic rejection when gold is insufficient by 1
      const atomicFail = buildProfessionWorkplaceAtomic({
        buildingKey: 'bakery',
        mainHouseLevel: 1,
        builtKeys: [],
        gold: 69,
        energy: 100,
      });
      expect(atomicFail.ok).toBe(false);
      expect(atomicFail.nextGold).toBe(69);
      expect(atomicFail.nextEnergy).toBe(100);
      expect(atomicFail.deductedGold).toBe(0);
      expect(atomicFail.nextBuiltKeys).toEqual([]);
    });
  });
});
