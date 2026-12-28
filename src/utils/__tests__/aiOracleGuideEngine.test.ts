import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildAutoGuideCatalog,
  clearDynamicGuideModules,
  clearOracleGuideStorage,
  computeSmartOracleRecommendations,
  getCivilizationRoadmapStages,
  getNextLevelUnlockSummaryFa,
  getOracleCapsuleStorageKey,
  getRegisteredDynamicGuideModules,
  loadOracleCapsuleCollapsed,
  normalizePersianSearchText,
  registerDynamicGuideModule,
  saveOracleCapsuleCollapsed,
  searchOracleGuideCatalog,
  unregisterDynamicGuideModule,
} from '../aiOracleGuideEngine';
import { computePlayerGuidanceState } from '../playerGuidanceEngine';
import {
  PROFESSION_WORKPLACES_CHANGE_EVENT,
  mergeBuiltProfessionWorkplacesWithCityData,
  saveBuiltProfessionWorkplaces,
} from '../mainHouseProgressionEngine';
import { computeCivilizationCyclesSnapshot } from '../civilizationCyclesEngine';
import {
  buildHomeOwnedPlanet,
  clearSaveLocalCaches,
  createInitialGameSave,
} from '../../services/gameService';
import { HOME_PLANET_ID } from '../../data/galaxyConquest';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('aiOracleGuideEngine — Step 2 («ساخت نانوایی») fix & Never-Stuck Invariant', () => {
  const originalWindow = (globalThis as { window?: unknown }).window;

  afterEach(() => {
    clearDynamicGuideModules();
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  });

  it('advances past Step 2 immediately when bakery exists in builtWorkplaces, villagePlots, or cityBuildingLevels', () => {
    // Before bakery is built -> Step 2 (lv1_build_bakery)
    const before = computePlayerGuidanceState({
      mainHouseLevel: 1,
      farmCount: 1,
      bakeryCount: 0,
      builtWorkplaces: [],
    });
    expect(before.stepId).toBe('lv1_build_bakery');
    expect(before.currentStepNumber).toBe(2);

    // Fix A: builtWorkplaces includes 'bakery' even when explicit bakeryCount is omitted/0
    const viaBuiltWorkplaces = computePlayerGuidanceState({
      mainHouseLevel: 1,
      farmCount: 1,
      bakeryCount: 0,
      builtWorkplaces: ['bakery'],
    });
    expect(viaBuiltWorkplaces.stepId).toBe('lv1_upgrade_lv2');
    expect(viaBuiltWorkplaces.currentStepNumber).toBe(3);

    // Fix B: bakery built as a village plot (subKind: 'bakery') or cityBuildingLevels
    const mergedFromPlot = mergeBuiltProfessionWorkplacesWithCityData({
      explicitWorkplaces: [],
      villagePlots: [
        { kind: 'farm', subKind: 'farm' },
        { kind: 'farm', subKind: 'bakery' },
      ],
      cityBuildingLevels: {},
      mainHouseLevel: 1,
    });
    expect(mergedFromPlot).toContain('bakery');

    const mergedFromLevels = mergeBuiltProfessionWorkplacesWithCityData({
      explicitWorkplaces: [],
      villagePlots: [],
      cityBuildingLevels: { hub_bakery: 1, academy: 1, kind_forge: 1 },
      mainHouseLevel: 1,
    });
    expect(mergedFromLevels).toContain('bakery');
    expect(mergedFromLevels).toContain('university');
    expect(mergedFromLevels).toContain('blacksmith');

    const oracleAfterBakery = computeSmartOracleRecommendations({
      mainHouseLevel: 1,
      farmCount: 1,
      builtWorkplaces: mergedFromPlot,
    });
    expect(oracleAfterBakery.activeStep.stepId).toBe('lv1_upgrade_lv2');
    expect(oracleAfterBakery.primaryUrgent.id).toBe('step_lv1_upgrade_lv2');
  });

  it('never gets stuck on Step 2 or any Lv.1 step once mainHouseLevel >= 2', () => {
    const lv2Guidance = computePlayerGuidanceState({
      mainHouseLevel: 2,
      farmCount: 0,
      bakeryCount: 0,
      builtWorkplaces: [],
    });
    expect(lv2Guidance.phaseLevel).toBe(2);
    expect(lv2Guidance.stepId).toBe('lv2_forge_or_market');

    const lv2Oracle = computeSmartOracleRecommendations({
      mainHouseLevel: 2,
      farmCount: 0,
      bakeryCount: 0,
      builtWorkplaces: [],
    });
    expect(lv2Oracle.activeStep.stepId).not.toBe('lv1_build_bakery');
    expect(lv2Oracle.primaryUrgent.id).not.toBe('step_lv1_build_bakery');
  });

  it('dispatches PROFESSION_WORKPLACES_CHANGE_EVENT on saveBuiltProfessionWorkplaces', () => {
    const listeners = new Map<string, Array<(ev: Event) => void>>();
    const storage = createMemoryStorage();
    const mockWindow = {
      localStorage: storage,
      addEventListener(type: string, cb: (ev: Event) => void) {
        const list = listeners.get(type) ?? [];
        list.push(cb);
        listeners.set(type, list);
      },
      removeEventListener() {},
      dispatchEvent(ev: Event) {
        const list = listeners.get(ev.type) ?? [];
        for (const cb of list) cb(ev);
        return true;
      },
    };
    (globalThis as { window?: unknown }).window = mockWindow;

    let observedKeys: string[] = [];
    mockWindow.addEventListener(PROFESSION_WORKPLACES_CHANGE_EVENT, (ev: Event) => {
      const detail = (ev as CustomEvent<{ keys?: string[] }>).detail;
      observedKeys = detail?.keys ?? [];
    });

    const saved = saveBuiltProfessionWorkplaces('save_sync_test', HOME_PLANET_ID, ['bakery']);
    expect(saved).toEqual(['bakery']);
    expect(observedKeys).toEqual(['bakery']);
  });
});

describe('aiOracleGuideEngine — Auto-Registry Discovery & Future-Update Self-Extension', () => {
  afterEach(() => {
    clearDynamicGuideModules();
  });

  it('automatically builds catalog entries from live game registries', () => {
    const catalog = buildAutoGuideCatalog();

    // Base plots + 16 professions + 6 cycles + 11 sculpting tools + climates + combat/cemetery + 20 Iran-Shahr monuments + stories
    expect(catalog.generatedFromRegistryCount).toBeGreaterThan(50);
    expect(catalog.totalClimateCount).toBeGreaterThanOrEqual(8);
    expect(catalog.dynamicModuleCount).toBe(0);

    const ids = new Set(catalog.entries.map((e) => e.id));
    expect(ids.has('workplace_bakery')).toBe(true);
    expect(ids.has('workplace_university')).toBe(true);
    expect(ids.has('cycle_food')).toBe(true);
    expect(ids.has('pillar_cemetery_3d')).toBe(true);
    expect(ids.has('iranshahr_monument_shushtar_watermills')).toBe(true);
  });

  it('self-extends catalog, Persian search, and smart recommendations via registerDynamicGuideModule without UI changes', () => {
    registerDynamicGuideModule({
      moduleId: 'sky_observatory_dlc',
      titleFa: 'رصدخانه کیهانی و تلسکوپ فیروزه',
      category: 'dynamic',
      summaryFa: 'رصد سیارک‌ها و شکار بارش شهابی برای استخراج غبار ستاره',
      benefitFa: '+۱۲ دانش و پیش‌بینی رویدادهای فضایی در هر چرخه',
      minMainHouseLevel: 2,
      actionTarget: 'open_town_hall',
      actionLabelFa: 'گشودن رصدخانه',
      priorityHint: 88,
      whyNowFa: 'ساخت رصدخانه در سطح ۲ هشدار شهاب‌سنگ‌ها را فعال می‌کند.',
      keywordsFa: ['تلسکوپ', 'غبار ستاره', 'شهاب سنگ'],
      items: [
        {
          id: 'meteor_collector',
          titleFa: 'جمع‌آور شهاب‌سنگ فیروزه‌ای',
          summaryFa: 'جذب خودکار سنگ‌های آسمانی در مدار سیاره',
          benefitFa: 'تأمین مانا و فلزات نایاب',
          unlockLevel: 2,
          keywordsFa: ['شهاب', 'آسمانی'],
        },
      ],
    });

    expect(getRegisteredDynamicGuideModules()).toHaveLength(1);

    const catalog = buildAutoGuideCatalog();
    expect(catalog.dynamicModuleCount).toBe(1);

    const dynamicCategory = catalog.categories.find((c) => c.id === 'dynamic');
    expect(dynamicCategory).toBeDefined();
    expect(dynamicCategory!.count).toBe(2);

    const searchByModule = searchOracleGuideCatalog(catalog, 'تلسکوپ');
    expect(searchByModule.some((e) => e.id === 'dyn_mod_sky_observatory_dlc')).toBe(true);

    const searchByItem = searchOracleGuideCatalog(catalog, 'شهاب');
    expect(
      searchByItem.some((e) => e.id === 'dyn_item_sky_observatory_dlc_meteor_collector'),
    ).toBe(true);

    const recs = computeSmartOracleRecommendations({
      mainHouseLevel: 2,
      blacksmithCount: 1,
      domesticLivestockCount: 2,
      builtWorkplaces: ['bakery', 'blacksmith', 'market', 'fishing_dock', 'mine_shaft'],
      waterCoveragePercent: 45,
      waterMillCount: 1,
      hasSavedTerraforming: true,
    });

    const allRecs = [recs.primaryUrgent, ...recs.nextSuggestions];
    expect(allRecs.some((r) => r.id === 'rec_dyn_sky_observatory_dlc' && r.isDynamicModule)).toBe(
      true,
    );

    expect(unregisterDynamicGuideModule('sky_observatory_dlc')).toBe(true);
    expect(getRegisteredDynamicGuideModules()).toHaveLength(0);
  });
});

describe('aiOracleGuideEngine — Smart Prioritization, Persian Search & Roadmap', () => {
  afterEach(() => {
    clearDynamicGuideModules();
  });

  it('prioritizes active crisis and critical/warning 6-cycle states ahead of routine tasks', () => {
    const redFoodSnapshot = computeCivilizationCyclesSnapshot({
      mainHouseLevel: 3,
      population: 180,
      moralePct: 42,
      farmCount: 0,
      bakeryCount: 0,
      domesticLivestockCount: 0,
      waterMillCount: 0,
      blacksmithCount: 1,
      barracksCount: 1,
      schoolCount: 1,
      labCount: 1,
    });

    const withCrisis = computeSmartOracleRecommendations({
      mainHouseLevel: 3,
      manaStones: 0,
      hasActiveCrisis: true,
      cyclesSnapshot: redFoodSnapshot,
    });
    expect(withCrisis.primaryUrgent.id).toBe('urgent_active_crisis');
    expect(withCrisis.primaryUrgent.priority).toBe('urgent');
    expect(withCrisis.primaryUrgent.actionTarget).toBe('open_crisis');
    expect(withCrisis.nextSuggestions.length).toBeGreaterThanOrEqual(1);
    expect(withCrisis.nextSuggestions.length).toBeLessThanOrEqual(3);

    const withoutCrisisRedFood = computeSmartOracleRecommendations({
      mainHouseLevel: 3,
      manaStones: 1,
      hasActiveCrisis: false,
      cyclesSnapshot: redFoodSnapshot,
    });
    expect(withoutCrisisRedFood.criticalCyclesCount).toBeGreaterThanOrEqual(1);
    expect(withoutCrisisRedFood.primaryUrgent.id).toMatch(/^cycle_alert_/);
    expect(withoutCrisisRedFood.primaryUrgent.priority).toBe('urgent');
  });

  it('supports offline Persian search across bakery, water, mana stone, volcano, and cemetery (with Arabic variants)', () => {
    const catalog = buildAutoGuideCatalog();

    expect(normalizePersianSearchText('كیمیای آب‌رسانی')).toBe('کیمیای اب رسانی');
    expect(normalizePersianSearchText('نانوايي')).toBe('نانوایی');

    const bakeryResults = searchOracleGuideCatalog(catalog, 'نانوایی');
    expect(bakeryResults[0]?.id).toBe('workplace_bakery');

    const waterResults = searchOracleGuideCatalog(catalog, 'آب');
    expect(waterResults.length).toBeGreaterThan(0);

    const manaResults = searchOracleGuideCatalog(catalog, 'سنگ مانا');
    expect(manaResults.length).toBeGreaterThan(0);
    expect(manaResults.some((e) => e.category === 'combat_dungeon')).toBe(true);

    const volcanoResults = searchOracleGuideCatalog(catalog, 'آتشفشان');
    expect(volcanoResults.length).toBeGreaterThan(0);
    expect(volcanoResults.some((e) => e.category === 'terraforming')).toBe(true);

    const cemeteryResults = searchOracleGuideCatalog(catalog, 'آرامستان');
    expect(cemeteryResults[0]?.id).toBe('pillar_cemetery_3d');
  });

  it('returns valid 5-stage roadmap, next-level summary, and safe endgame recommendations', () => {
    const stages = getCivilizationRoadmapStages(3);
    expect(stages).toHaveLength(5);
    expect(stages[0].status).toBe('completed');
    expect(stages[1].status).toBe('completed');
    expect(stages[2].status).toBe('current');
    expect(stages[3].status).toBe('upcoming');
    expect(stages[4].status).toBe('upcoming');

    const nextUnlock = getNextLevelUnlockSummaryFa(1);
    expect(nextUnlock.nextLevelNumber).toBe(2);
    expect(nextUnlock.summaryFa).toContain('۲');

    const lv5Recs = computeSmartOracleRecommendations({
      mainHouseLevel: 5,
      farmCount: 2,
      waterMillCount: 1,
      bakeryCount: 1,
      blacksmithCount: 1,
      marketCount: 1,
      universityCount: 1,
      cemeteryCeremonyCount: 2,
      hasCouncilActivity: true,
      hasSavedTerraforming: true,
      waterCoveragePercent: 55,
      builtWorkplaces: [
        'bakery',
        'blacksmith',
        'market',
        'fishing_dock',
        'mine_shaft',
        'school',
        'craftsman_workshop',
        'hunter_guild',
        'university',
        'healing_house',
        'arts_pavilion',
      ],
    });
    expect(lv5Recs.primaryUrgent).toBeDefined();
    expect(lv5Recs.primaryUrgent.titleFa.length).toBeGreaterThan(0);
    expect(lv5Recs.nextLevelNumber).toBeNull();
  });

  it('guards NaN, Infinity, negative numbers, and empty inputs cleanly', () => {
    const result = computeSmartOracleRecommendations({
      mainHouseLevel: Number.NaN,
      gold: Number.NEGATIVE_INFINITY,
      energy: Number.NaN,
      population: -50,
      waterCoveragePercent: Number.POSITIVE_INFINITY,
      farmCount: -3,
      bakeryCount: Number.NaN,
      manaStones: Number.NEGATIVE_INFINITY,
    });

    expect(result.activeStep.phaseLevel).toBe(1);
    expect(result.primaryUrgent).toBeDefined();
    expect(Number.isFinite(result.criticalCyclesCount)).toBe(true);
    expect(Number.isFinite(result.warningCyclesCount)).toBe(true);

    const roadmap = getCivilizationRoadmapStages(Number.NaN);
    expect(roadmap[0].status).toBe('current');
  });
});

describe('aiOracleGuideEngine — saveId isolation, clearSaveLocalCaches & schemaVersion 2', () => {
  const originalWindow = (globalThis as { window?: unknown }).window;

  beforeEach(() => {
    (globalThis as { window?: unknown }).window = {
      localStorage: createMemoryStorage(),
    };
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  });

  it('isolates capsule collapse preferences by saveId and clears only target save on clearSaveLocalCaches', () => {
    saveOracleCapsuleCollapsed('save_alpha', true);
    saveOracleCapsuleCollapsed('save_beta', true);

    expect(loadOracleCapsuleCollapsed('save_alpha')).toBe(true);
    expect(loadOracleCapsuleCollapsed('save_beta')).toBe(true);
    expect(getOracleCapsuleStorageKey('save_alpha')).not.toBe(
      getOracleCapsuleStorageKey('save_beta'),
    );

    clearSaveLocalCaches('save_alpha');

    expect(loadOracleCapsuleCollapsed('save_alpha')).toBe(false);
    expect(loadOracleCapsuleCollapsed('save_beta')).toBe(true);

    clearOracleGuideStorage('save_beta');
    expect(loadOracleCapsuleCollapsed('save_beta')).toBe(false);
  });

  it('preserves schemaVersion 2 compatibility and builtProfessionWorkplaces during buildHomeOwnedPlanet', () => {
    const baseSave = createInitialGameSave('save_schema_test', 'owner_test', 'نام تست', 'earth_like');
    expect(baseSave.schemaVersion).toBe(2);

    const nowIso = new Date().toISOString();
    const saveWithBakery = {
      ...baseSave,
      createdAt: nowIso,
      updatedAt: nowIso,
      builtProfessionWorkplaces: ['bakery'],
    };
    const rebuiltHome = buildHomeOwnedPlanet(saveWithBakery);
    expect(rebuiltHome.builtProfessionWorkplaces).toEqual(['bakery']);
  });
});
