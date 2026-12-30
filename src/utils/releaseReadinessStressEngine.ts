/**
 * Stability & UX Overhaul — Phase 30 (Final End-to-End Stress Test,
 * Offline `schemaVersion: 2` Verification & v1.0 Release Readiness Gate).
 *
 * Pure, deterministic, SSR/test-safe audit engine combining all Wave 1–6
 * stability, performance, offline-resilience, registry, LOD/streaming,
 * combat/VFX/audio pooling, and lazy GLB budget-guard modules.
 *
 * Guarantees:
 * - Zero side effects on import.
 * - Zero mandatory `window` / `document` / `WebGL` / `AudioContext` dependencies.
 * - All numeric inputs strictly guarded with `Number.isFinite`.
 */

import {
  CANONICAL_ANIMAL_CATALOG,
  resolveAnimalVisualProfile,
  resolveHybridAnimalRenderPlan,
} from './animalVisualRegistryEngine';
import {
  DEFAULT_AUDIO_VOLUME_SETTINGS,
  computeEffectiveChannelGain,
  createAudioHapticConcurrencyController,
} from './audioHapticConcurrencyEngine';
import {
  createCombatVfxPool,
  resetCombatVfxPoolInPlace,
  resolveAnimVfxSyncCue,
  resolveVfxThermalPoolPolicy,
  shouldFireSyncedVfxCue,
  spawnCombatVfxInPlace,
  stepCombatVfxPoolInPlace,
} from './combatVfxSyncPoolEngine';
import {
  createCrowdMatrixWriteBuffer,
  planCrowdInstancedBatches,
  writeInstanceTransformMatrixInPlace,
  type CrowdEntityCategory,
  type CrowdInstanceInput,
} from './crowdInstancedLodEngine';
import {
  createFramePacerState,
  shouldRenderFrameInPlace,
} from './framePacerEngine';
import {
  createGlbLazyAssetLoader,
  normalizeGlbAssetPath,
  resolveGlbLoaderThermalPolicy,
} from './glbLazyAssetLoaderEngine';
import {
  addCompanionBondXp,
  assignCompanionToHero,
  computeCompanionBonuses,
  createTamedCompanionRecord,
  evaluateTamingAttempt,
  resolveHeroCompanionDisplay,
  sanitizeTamedCompanionRecords,
} from './heroCompanionTamingEngine';
import {
  buildTenRoomDungeonProgress,
  computeBalancedEnemyStats,
  evaluateHunterDispatchProgress,
  generateEndlessHunterMissions,
} from './heroHunterDungeonBalanceEngine';
import {
  formatCompactResourceValue,
  partitionHudResources,
  resolveTopBarLayoutPlan,
  type HudResourceSummaryItem,
} from './hudAntiOverlapLayoutEngine';
import {
  LOCAL_SAVE_SCHEMA_VERSION,
  getSaveStatusLabelFa,
  loadResilientSaveWithFallback,
  writeResilientSaveWithBackup,
  type StorageLike,
} from './localSaveResilienceEngine';
import {
  generateMultiRoomDungeon,
  getDungeonExplorationStats,
  movePlayerToDungeonRoom,
} from './multiRoomDungeonGenerator';
import {
  RESIDENTIAL_HOUSE_MAX_LEVEL,
  commitMasteredLawId,
  isLawOrbMastered,
  mergeCosmeticPurchaseSafely,
  resolveHouseUpgradeState,
  selectNextNonRepeatingDecisionId,
} from './offlineStateIntegrityEngine';
import {
  createFpsRollingWindow,
  evaluatePerformanceHealth,
  pushFpsSampleInPlace,
} from './performanceDiagnosticsEngine';
import {
  generatePlanetWildlifePlan,
  stepWildlifeWanderInPlace,
} from './planetWildlifeEcosystemEngine';
import {
  computeWorldScopeCounter,
  evaluateConquestRoadmap,
} from './progressionRoadmapEngine';
import { runFullRaceRegistryAudit } from './raceRegistryAuditEngine';
import { CANONICAL_100_RACE_IDS } from './raceVisualRegistryEngine';
import { evaluateGlbAssetBudget } from './sharedRaceAssetCacheEngine';
import {
  THERMAL_PRESETS,
  getThermalProfile,
  isThermalPresetId,
  recommendDefaultThermalPreset,
  resolveActiveTargetFps,
  resolveEffectiveDpr,
  type ThermalPresetId,
} from './thermalPerformanceEngine';
import { resolveViewportMetrics } from './touchViewportGuardEngine';
import { createWorldChunkStreamingController } from './worldChunkStreamingLodEngine';

export type ReleaseCheckCategory =
  | 'thermal_pacer'
  | 'offline_save_v2'
  | 'race_animal_registries'
  | 'crowd_chunk_lod'
  | 'combat_vfx_audio_pool'
  | 'glb_lazy_loader';

export type ReleaseReadinessCheckItem = {
  readonly category: ReleaseCheckCategory;
  readonly passed: boolean;
  readonly durationMs: number;
  readonly detailsFa: string;
};

export type ReleaseReadinessAuditReport = {
  readonly versionTag: '1.0.0';
  readonly schemaVersion: 2;
  readonly presetId: ThermalPresetId;
  readonly isReleaseReady: boolean;
  readonly passedChecks: number;
  readonly totalChecks: number;
  readonly checks: ReadonlyArray<ReleaseReadinessCheckItem>;
  readonly leakFree: boolean;
  readonly summaryFa: string;
};

export interface ReleaseReadinessAuditOptions {
  readonly presetId?: ThermalPresetId;
  readonly raceIds?: ReadonlyArray<string>;
  readonly stressFrames?: number;
}

const RELEASE_VERSION_TAG = '1.0.0' as const;
const DEFAULT_STRESS_FRAMES = 120;
const MIN_STRESS_FRAMES = 24;
const MAX_STRESS_FRAMES = 600;
const ALL_PRESET_IDS: ReadonlyArray<ThermalPresetId> = Object.freeze([
  'ultra_cool',
  'balanced',
  'high_quality',
]);

const PERSIAN_DIGITS: ReadonlyArray<string> = Object.freeze([
  '۰',
  '۱',
  '۲',
  '۳',
  '۴',
  '۵',
  '۶',
  '۷',
  '۸',
  '۹',
]);

function toPersianDigits(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  return String(safe).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

function getSafeNowMs(): number {
  try {
    if (
      typeof performance !== 'undefined' &&
      typeof performance.now === 'function'
    ) {
      const val = performance.now();
      if (Number.isFinite(val) && val >= 0) {
        return val;
      }
    }
  } catch {
    // Fallback to Date.now() cleanly
  }
  const now = Date.now();
  return Number.isFinite(now) && now >= 0 ? now : 0;
}

function measureDurationMs(startMs: number): number {
  const elapsed = getSafeNowMs() - startMs;
  if (!Number.isFinite(elapsed) || elapsed < 0) {
    return 0;
  }
  return Math.round(elapsed * 1000) / 1000;
}

function clampStressFrames(rawFrames: unknown): number {
  if (typeof rawFrames !== 'number' || !Number.isFinite(rawFrames)) {
    return DEFAULT_STRESS_FRAMES;
  }
  const floored = Math.floor(rawFrames);
  if (floored < MIN_STRESS_FRAMES) return MIN_STRESS_FRAMES;
  if (floored > MAX_STRESS_FRAMES) return MAX_STRESS_FRAMES;
  return floored;
}

function sanitizeRaceIds(
  raceIds: ReadonlyArray<string> | undefined,
): ReadonlyArray<string> {
  if (!Array.isArray(raceIds) || raceIds.length === 0) {
    return CANONICAL_100_RACE_IDS;
  }
  const cleaned: string[] = [];
  for (let i = 0; i < raceIds.length; i += 1) {
    const id = raceIds[i];
    if (typeof id === 'string' && id.trim().length > 0) {
      cleaned.push(id.trim());
    }
  }
  return cleaned.length > 0 ? cleaned : CANONICAL_100_RACE_IDS;
}

function createInMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem(key: string): string | null {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    setItem(key: string, value: string): void {
      store.set(key, String(value));
    },
    removeItem(key: string): void {
      store.delete(key);
    },
  };
}

function runThermalPacerCheck(
  presetId: ThermalPresetId,
  stressFrames: number,
): ReleaseReadinessCheckItem {
  const startMs = getSafeNowMs();
  try {
    let allProfilesValid = true;
    for (let i = 0; i < ALL_PRESET_IDS.length; i += 1) {
      const id = ALL_PRESET_IDS[i];
      const profile = getThermalProfile(id);
      const expected = THERMAL_PRESETS[id];
      const clampedDpr = resolveEffectiveDpr(3, profile);
      const hiddenFps = resolveActiveTargetFps(profile, {
        isDocumentHidden: true,
        isModalOverlayOpen: false,
        isUserInteracting: false,
      });
      const idleModalFps = resolveActiveTargetFps(profile, {
        isDocumentHidden: false,
        isModalOverlayOpen: true,
        isUserInteracting: false,
      });

      if (
        profile.presetId !== expected.presetId ||
        profile.targetFps <= 0 ||
        clampedDpr > profile.maxDpr ||
        clampedDpr < 0.75 ||
        hiddenFps !== 0 ||
        idleModalFps !== profile.menuIdleFps
      ) {
        allProfilesValid = false;
      }
    }

    const mobileRec = recommendDefaultThermalPreset({
      isMobileViewport: true,
      isCapacitorNative: true,
      devicePixelRatio: 3,
      hardwareConcurrency: 4,
      deviceMemoryGb: 4,
    });
    const desktopRec = recommendDefaultThermalPreset({
      isMobileViewport: false,
      isCapacitorNative: false,
      devicePixelRatio: 1.5,
      hardwareConcurrency: 8,
      deviceMemoryGb: 16,
    });

    const activeProfile = getThermalProfile(presetId);
    const pacerState = createFramePacerState(0);
    for (let f = 1; f <= stressFrames; f += 1) {
      shouldRenderFrameInPlace(pacerState, f * 16.6667, {
        profile: activeProfile,
        isDocumentHidden: false,
        isModalOverlayOpen: false,
      });
    }
    const pacerValid =
      pacerState.renderedFrameCount > 0 &&
      pacerState.renderedFrameCount + pacerState.skippedFrameCount === stressFrames &&
      Number.isFinite(pacerState.lastDeltaSec) &&
      (presetId !== 'ultra_cool' || pacerState.skippedFrameCount > 0);

    const mobileLayout = resolveTopBarLayoutPlan(resolveViewportMetrics(390, 844));
    const tabletLayout = resolveTopBarLayoutPlan(resolveViewportMetrics(900, 768));
    const desktopLayout = resolveTopBarLayoutPlan(resolveViewportMetrics(1440, 900));

    const sampleResources: ReadonlyArray<HudResourceSummaryItem> = [
      { id: 'gold', labelFa: 'طلا', amount: 12450, ratePerCycle: 120, category: 'primary' },
      { id: 'food', labelFa: 'غذا', amount: 4800, ratePerCycle: 45, category: 'primary' },
      { id: 'wood', labelFa: 'چوب', amount: 3100, ratePerCycle: 30, category: 'primary' },
      { id: 'mana', labelFa: 'مانا', amount: 950, ratePerCycle: 18, category: 'strategic' },
      { id: 'iron', labelFa: 'آهن', amount: 640, ratePerCycle: 12, category: 'strategic' },
      { id: 'soul', labelFa: 'جوهر', amount: 42, ratePerCycle: 2, category: 'special' },
    ];
    const partitionedMobile = partitionHudResources(
      sampleResources,
      mobileLayout.maxPrimaryResourcesVisible,
    );

    const hudValid =
      mobileLayout.maxPrimaryResourcesVisible === 3 &&
      tabletLayout.maxPrimaryResourcesVisible === 4 &&
      desktopLayout.maxPrimaryResourcesVisible === 5 &&
      partitionedMobile.primaryStrip.length === 3 &&
      partitionedMobile.hiddenCount === 3 &&
      partitionedMobile.allItems.length === 6 &&
      formatCompactResourceValue(12400) === '12.4K' &&
      formatCompactResourceValue(Number.NaN) === '0';

    const rollingWindow = createFpsRollingWindow(24);
    let rollingAvg = 0;
    for (let i = 0; i < 12; i += 1) {
      rollingAvg = pushFpsSampleInPlace(rollingWindow, activeProfile.targetFps);
    }
    const health = evaluatePerformanceHealth({
      fps: rollingAvg,
      targetFps: activeProfile.targetFps,
      frameTimeMs: 1000 / activeProfile.targetFps,
      presetId,
      saveStatus: 'saved_local',
    });
    const healthValid =
      health.grade === 'excellent' &&
      Number.isFinite(health.fpsRatio) &&
      health.fpsRatio >= 0.9 &&
      health.recommendationFa.trim().length > 0;

    const passed =
      allProfilesValid &&
      mobileRec === 'ultra_cool' &&
      desktopRec === 'balanced' &&
      pacerValid &&
      hudValid &&
      healthValid;

    return Object.freeze({
      category: 'thermal_pacer' as const,
      passed,
      durationMs: measureDurationMs(startMs),
      detailsFa: passed
        ? `پروفایل حرارتی «${activeProfile.labelFa}»، زمان‌بندی فریم (${toPersianDigits(pacerState.renderedFrameCount)} رندر / ${toPersianDigits(pacerState.skippedFrameCount)} صرفه‌جویی)، چیدمان ضدهم‌پوشانی موبایل/تبلت/دسکتاپ و سلامت عملکرد تأیید شد.`
        : 'خطا در اعتبارسنجی پروفایل حرارتی، زمان‌بند فریم یا چیدمان رابط کاربری.',
    });
  } catch {
    return Object.freeze({
      category: 'thermal_pacer' as const,
      passed: false,
      durationMs: measureDurationMs(startMs),
      detailsFa: 'بروز خطای غیرمنتظره هنگام آزمون پروفایل حرارتی و زمان‌بند فریم.',
    });
  }
}

function runOfflineSaveV2Check(): ReleaseReadinessCheckItem {
  const startMs = getSafeNowMs();
  try {
    const memoryStorage = createInMemoryStorage();
    const primaryKey = 'takvin_release_gate_save_v2';
    const backupKey = 'takvin_release_gate_save_v2_backup';

    const stableSnapshot = {
      schemaVersion: LOCAL_SAVE_SCHEMA_VERSION,
      year: 42,
      gold: 5400,
      buildings: [{ id: 'palace_1', level: 3 }],
    };

    const firstWrite = writeResilientSaveWithBackup(
      memoryStorage,
      primaryKey,
      backupKey,
      stableSnapshot,
      {
        reason: 'release_gate_seed',
        nowMs: 1_700_000_000_000,
        createPreMutationBackup: true,
      },
    );

    const mutatedSnapshot = {
      schemaVersion: LOCAL_SAVE_SCHEMA_VERSION,
      year: 43,
      gold: 6100,
      buildings: [
        { id: 'palace_1', level: 3 },
        { id: 'temple_1', level: 1 },
      ],
    };

    const secondWrite = writeResilientSaveWithBackup(
      memoryStorage,
      primaryKey,
      backupKey,
      mutatedSnapshot,
      {
        reason: 'release_gate_mutation',
        nowMs: 1_700_000_005_000,
        createPreMutationBackup: true,
      },
    );

    memoryStorage.setItem(primaryKey, '{"meta":{"schemaVersion":2,"checksum":"deadbeef"');
    const recovered = loadResilientSaveWithFallback<typeof stableSnapshot>(
      memoryStorage,
      primaryKey,
      backupKey,
    );
    const restoredLabel = getSaveStatusLabelFa(recovered.status);

    const saveCycleValid =
      firstWrite.ok &&
      firstWrite.meta?.schemaVersion === 2 &&
      secondWrite.ok &&
      recovered.source === 'backup' &&
      recovered.status === 'backup_restored' &&
      recovered.payload?.year === 42 &&
      recovered.payload?.gold === 5400 &&
      restoredLabel.labelFa.trim().length > 0;

    const committedLaws = commitMasteredLawId(['dao_fire'], 'Dao Water');
    const lawMasteryValid =
      isLawOrbMastered(committedLaws, 'dao_fire') &&
      isLawOrbMastered(committedLaws, 'dao_water') &&
      committedLaws.length === 2;

    const decisionPool = ['dec_a', 'dec_b', 'dec_c', 'dec_d'];
    let decisionHistory: ReadonlyArray<string> = [];
    const selectedDecisions: string[] = [];
    for (let i = 0; i < 4; i += 1) {
      const next = selectNextNonRepeatingDecisionId(decisionPool, decisionHistory, i);
      if (next.nextId) {
        selectedDecisions.push(next.nextId);
      }
      decisionHistory = next.nextHistory;
    }
    const noAdjacentRepeat = selectedDecisions.every(
      (id, idx) => idx === 0 || id !== selectedDecisions[idx - 1],
    );

    const houseLv3 = resolveHouseUpgradeState(3);
    const houseLv5 = resolveHouseUpgradeState(RESIDENTIAL_HOUSE_MAX_LEVEL);
    const houseOverflow = resolveHouseUpgradeState(99);
    const houseCapValid =
      houseLv3.canUpgrade &&
      !houseLv3.isMaxLevel &&
      houseLv5.isMaxLevel &&
      !houseLv5.canUpgrade &&
      houseLv5.safeLevel === 5 &&
      houseOverflow.isMaxLevel &&
      houseOverflow.safeLevel === 5;

    const baseCityVisuals = {
      themeId: 'persian_turquoise',
      buildings: [
        { id: 'citadel_1', level: 4 },
        { id: 'house_1', level: 5 },
      ],
      ornaments: ['cypress_row'],
    };
    const mergedCityVisuals = mergeCosmeticPurchaseSafely(baseCityVisuals, {
      themeId: '',
      buildings: [],
      ornaments: ['golden_lantern'],
    });
    const cosmeticMergeValid =
      mergedCityVisuals.themeId === 'persian_turquoise' &&
      Array.isArray(mergedCityVisuals.buildings) &&
      mergedCityVisuals.buildings.length === 2 &&
      mergedCityVisuals.ornaments.includes('cypress_row') &&
      mergedCityVisuals.ornaments.includes('golden_lantern');

    const roadmap = evaluateConquestRoadmap({
      playerLevel: 6,
      buildingCount: 4,
      masteredLawCount: 3,
      dungeonsCleared: 3,
      hellUnlocked: true,
      citiesConquered: 2,
      planetsUnlocked: 1,
      phoenixTamed: false,
    });
    const worldScope = computeWorldScopeCounter({
      dungeonsCleared: 3,
      citiesConquered: 2,
      planetsUnlocked: 1,
    });

    const roadmapValid =
      roadmap.totalCount === 7 &&
      roadmap.completedCount >= 4 &&
      roadmap.nextUnlock !== null &&
      Number.isFinite(roadmap.overallPercent) &&
      Number.isFinite(worldScope.overallScopePercent) &&
      worldScope.summaryFa.trim().length > 0;

    const passed =
      saveCycleValid &&
      lawMasteryValid &&
      noAdjacentRepeat &&
      selectedDecisions.length === 4 &&
      houseCapValid &&
      cosmeticMergeValid &&
      roadmapValid;

    return Object.freeze({
      category: 'offline_save_v2' as const,
      passed,
      durationMs: measureDurationMs(startMs),
      detailsFa: passed
        ? 'ذخیره محلی schemaVersion: 2، بکاپ پیش از تغییر و بازیابی خودکار ذخیره خراب، پایداری گوی قوانین، صف بدون تکرار، سقف سطح ۵ خانه و نقشه راه پیشرفت با موفقیت تأیید شد.'
        : 'خطا در چرخه ذخیره آفلاین schemaVersion: 2 یا یکپارچگی وضعیت بازی.',
    });
  } catch {
    return Object.freeze({
      category: 'offline_save_v2' as const,
      passed: false,
      durationMs: measureDurationMs(startMs),
      detailsFa: 'بروز خطای غیرمنتظره در بررسی ذخیره آفلاین و یکپارچگی داده‌ها.',
    });
  }
}

function runRaceAnimalRegistriesCheck(
  presetId: ThermalPresetId,
  raceIds: ReadonlyArray<string>,
  stressFrames: number,
): { readonly item: ReleaseReadinessCheckItem; readonly leakFree: boolean } {
  const startMs = getSafeNowMs();
  try {
    const raceAudit = runFullRaceRegistryAudit(raceIds, { presetId });
    const racesValid =
      raceAudit.totalRacesAudited >= 100 &&
      raceAudit.passedCount === raceAudit.totalRacesAudited &&
      raceAudit.failedCount === 0 &&
      raceAudit.issues.length === 0 &&
      raceAudit.leakFree;

    const animalCountValid = CANONICAL_ANIMAL_CATALOG.length >= 100;
    const phoenixProfile = resolveAnimalVisualProfile('phoenix');
    const wolfPlan = resolveHybridAnimalRenderPlan('gray_wolf', {
      thermalPresetId: presetId,
    });

    const tamingEval = evaluateTamingAttempt('phoenix', {
      heroLevel: 10,
      spiritOrCharmPower: 24,
      ownedAnimalIds: ['gray_wolf'],
    });
    const baseCompanion = createTamedCompanionRecord('phoenix', {
      assignedHeroId: 'hero_alpha',
      nowMs: 1_700_000_000_000,
    });
    const bondedCompanion = addCompanionBondXp(baseCompanion, 350);
    const reassignedList = assignCompanionToHero(
      [bondedCompanion],
      bondedCompanion.companionId,
      'hero_beta',
    );
    const sanitizedCompanions = sanitizeTamedCompanionRecords(reassignedList);
    const companionDisplay = resolveHeroCompanionDisplay(sanitizedCompanions, 'hero_beta');
    const companionBonus = computeCompanionBonuses(sanitizedCompanions[0]);

    const companionValid =
      tamingEval.canAttempt &&
      tamingEval.successChance >= 0.15 &&
      tamingEval.successChance <= 0.95 &&
      bondedCompanion.bondLevel > 1 &&
      companionDisplay !== null &&
      companionBonus.attackMultiplier > 1 &&
      companionBonus.explorationSpeedBonus > 0;

    const ecosystemPlan = generatePlanetWildlifePlan(
      {
        temperatureCelsius: 21,
        oceanCoveragePercent: 42,
        volcanicActivityPercent: 12,
        forestCoveragePercent: 46,
        mysticEnergyLevel: 65,
        planetRadius: 140,
      },
      {
        presetId,
        seed: 2026,
      },
    );

    let wanderFinite = ecosystemPlan.instances.length > 0 &&
      ecosystemPlan.instances.length <= ecosystemPlan.budget.maxActiveWildlife;

    if (ecosystemPlan.instances.length > 0) {
      const first = ecosystemPlan.instances[0];
      const mutableWanderer = {
        x: first.x,
        y: first.y,
        z: first.z,
        headingRad: first.headingRad,
      };
      const wanderSteps = Math.min(60, stressFrames);
      for (let step = 0; step < wanderSteps; step += 1) {
        stepWildlifeWanderInPlace(
          mutableWanderer,
          first.x,
          first.z,
          first.wanderRadius,
          first.speed,
          0.05,
          step,
        );
      }
      if (
        !Number.isFinite(mutableWanderer.x) ||
        !Number.isFinite(mutableWanderer.y) ||
        !Number.isFinite(mutableWanderer.z) ||
        !Number.isFinite(mutableWanderer.headingRad)
      ) {
        wanderFinite = false;
      }
    }

    const passed =
      racesValid &&
      animalCountValid &&
      phoenixProfile.isMythical &&
      wolfPlan.animalId === 'gray_wolf' &&
      companionValid &&
      wanderFinite;

    return {
      item: Object.freeze({
        category: 'race_animal_registries' as const,
        passed,
        durationMs: measureDurationMs(startMs),
        detailsFa: passed
          ? `ممیزی ${toPersianDigits(raceAudit.totalRacesAudited)} نژاد و ${toPersianDigits(CANONICAL_ANIMAL_CATALOG.length)} گونه جانوری، سیستم رام‌سازی همراه قهرمان و اکوسیستم ${toPersianDigits(ecosystemPlan.instances.length)} جانور بدون نشت حافظه تأیید شد.`
          : 'خطا در ممیزی رجیستری نژادها، حیوانات، پیوند همراه یا اکوسیستم حیات‌وحش.',
      }),
      leakFree: raceAudit.leakFree,
    };
  } catch {
    return {
      item: Object.freeze({
        category: 'race_animal_registries' as const,
        passed: false,
        durationMs: measureDurationMs(startMs),
        detailsFa: 'بروز خطای غیرمنتظره هنگام بررسی رجیستری نژادها و جانوران.',
      }),
      leakFree: false,
    };
  }
}

function runCrowdChunkLodCheck(
  presetId: ThermalPresetId,
): { readonly item: ReleaseReadinessCheckItem; readonly leakFree: boolean } {
  const startMs = getSafeNowMs();
  try {
    const categories: ReadonlyArray<CrowdEntityCategory> = [
      'citizen',
      'wildlife',
      'soldier',
    ];
    const entities: CrowdInstanceInput[] = [];
    for (let i = 0; i < 240; i += 1) {
      const category = categories[i % 3];
      const batchVariant = i % 2 === 0 ? 'a' : 'b';
      const angle = (i / 240) * Math.PI * 2;
      const radius = 4 + (i % 40) * 3;
      entities.push({
        id: `crowd_${i}`,
        category,
        batchKey: `${category}_${batchVariant}`,
        x: Math.cos(angle) * radius,
        y: 0,
        z: Math.sin(angle) * radius,
        rotationY: angle,
        scale: 1,
      });
    }

    const batchPlan = planCrowdInstancedBatches(
      entities,
      { x: 0, z: 0 },
      presetId,
    );
    const matrixBuffer = createCrowdMatrixWriteBuffer(
      batchPlan.budget.maxTotalInstances,
    );

    const writeLimit = Math.min(
      batchPlan.totalRenderedCount,
      matrixBuffer.capacity,
    );
    let matrixWritesValid = writeLimit > 0;
    for (let slot = 0; slot < writeLimit; slot += 1) {
      const entity = entities[slot];
      const wrote = writeInstanceTransformMatrixInPlace(
        matrixBuffer,
        slot,
        entity.x,
        entity.y,
        entity.z,
        entity.rotationY,
        entity.scale,
      );
      if (!wrote) {
        matrixWritesValid = false;
        break;
      }
    }

    const writtenFloatCount = matrixBuffer.count * 16;
    for (let idx = 0; idx < writtenFloatCount; idx += 1) {
      if (!Number.isFinite(matrixBuffer.matrices[idx])) {
        matrixWritesValid = false;
        break;
      }
    }

    const crowdValid =
      batchPlan.totalInputCount === 240 &&
      batchPlan.totalRenderedCount > 0 &&
      batchPlan.totalRenderedCount <= batchPlan.budget.maxTotalInstances &&
      batchPlan.totalRenderedCount + batchPlan.totalCulledCount === 240 &&
      batchPlan.estimatedDrawCalls <= batchPlan.budget.maxDrawCallsTarget &&
      matrixWritesValid;

    const chunkController = createWorldChunkStreamingController({
      presetId,
      worldRadiusChunks: 12,
    });
    const policy = chunkController.getThermalPolicy();

    let chunkPanValid = true;
    for (let step = 0; step < 16; step += 1) {
      const panCoord = -320 + step * 42;
      const delta = chunkController.updateFocus(panCoord, -panCoord);
      if (
        delta.stats.loadedCount <= 0 ||
        delta.stats.loadedCount > policy.maxLoadedChunks
      ) {
        chunkPanValid = false;
        break;
      }
    }

    const disposedChunks = chunkController.disposeAll();
    const afterDisposeStats = chunkController.getStats();
    const chunkLeakFree =
      disposedChunks > 0 &&
      afterDisposeStats.loadedCount === 0 &&
      chunkController.getLoadedChunks().length === 0;

    const passed = crowdValid && chunkPanValid && chunkLeakFree;

    return {
      item: Object.freeze({
        category: 'crowd_chunk_lod' as const,
        passed,
        durationMs: measureDurationMs(startMs),
        detailsFa: passed
          ? `دسته‌بندی ${toPersianDigits(240)} موجود در InstancedMesh (رندر فعال: ${toPersianDigits(batchPlan.totalRenderedCount)} / فراخوانی رسم: ${toPersianDigits(batchPlan.estimatedDrawCalls)}) و استریمینگ نقشه ۱۰ برابری با پاکسازی کامل ${toPersianDigits(disposedChunks)} چانک تأیید شد.`
          : 'خطا در بودجه دسته‌بندی ازدحام InstancedMesh یا پاکسازی چانک‌های نقشه.',
      }),
      leakFree: chunkLeakFree,
    };
  } catch {
    return {
      item: Object.freeze({
        category: 'crowd_chunk_lod' as const,
        passed: false,
        durationMs: measureDurationMs(startMs),
        detailsFa: 'بروز خطای غیرمنتظره هنگام آزمون دسته‌بندی ازدحام و استریمینگ چانک‌ها.',
      }),
      leakFree: false,
    };
  }
}

function runCombatVfxAudioPoolCheck(
  presetId: ThermalPresetId,
  stressFrames: number,
): { readonly item: ReleaseReadinessCheckItem; readonly leakFree: boolean } {
  const startMs = getSafeNowMs();
  try {
    const playerHp = 500;
    const normalEnemy = computeBalancedEnemyStats({
      playerPower: 150,
      playerHp,
      stageLevel: 12,
      difficultyTier: 'normal',
    });
    const bossEnemy = computeBalancedEnemyStats({
      playerPower: 150,
      playerHp,
      stageLevel: 12,
      difficultyTier: 'boss',
    });

    const combatBalanceValid =
      Number.isFinite(normalEnemy.enemyHp) &&
      normalEnemy.enemyHp >= Math.ceil(playerHp * 0.75) &&
      normalEnemy.enemyHp <= Math.floor(playerHp * 2.4) &&
      Number.isFinite(bossEnemy.enemyHp) &&
      bossEnemy.enemyHp <= Math.floor(playerHp * 4.5) &&
      normalEnemy.winChanceEstimate >= 0.12 &&
      normalEnemy.winChanceEstimate <= 0.96;

    const missions = generateEndlessHunterMissions({
      hunterGuildLevel: 5,
      completedCount: 12,
      seed: 77,
      count: 6,
    });
    const rankSMission = missions.find((m) => m.rank === 'S');
    let hunterValid = false;
    if (rankSMission) {
      const startedAtMs = 10_000;
      const halfMs = startedAtMs + Math.floor(rankSMission.durationSec * 500);
      const doneMs = startedAtMs + rankSMission.durationSec * 1000;
      const midProgress = evaluateHunterDispatchProgress(
        rankSMission,
        startedAtMs,
        halfMs,
        'balanced_assault',
        850,
      );
      const doneProgress = evaluateHunterDispatchProgress(
        rankSMission,
        startedAtMs,
        doneMs,
        'balanced_assault',
        850,
      );
      hunterValid =
        !midProgress.isReadyToClaim &&
        doneProgress.isReadyToClaim &&
        doneProgress.progressPercent === 100;
    }

    const tenRoomProgress = buildTenRoomDungeonProgress(5, 1);
    const dungeonMap = generateMultiRoomDungeon({
      seed: 'release_gate_dungeon',
      dungeonLevel: 4,
      hasHotelRumor: true,
    });
    const entranceRoom = dungeonMap.rooms[dungeonMap.entranceRoomId];
    const firstAdjacentId = Object.values(entranceRoom?.connections ?? {}).find(
      (id): id is string => typeof id === 'string' && id.length > 0,
    );
    const movedMap = firstAdjacentId
      ? movePlayerToDungeonRoom(dungeonMap, firstAdjacentId)
      : dungeonMap;
    const dungeonStats = getDungeonExplorationStats(movedMap);

    const dungeonValid =
      tenRoomProgress.totalRooms === 10 &&
      tenRoomProgress.rooms.length === 10 &&
      tenRoomProgress.rooms[4]?.kind === 'mini_boss' &&
      tenRoomProgress.rooms[9]?.kind === 'boss' &&
      dungeonStats.totalRooms >= 10 &&
      dungeonStats.visitedRooms >= (firstAdjacentId ? 2 : 1);

    const vfxPool = createCombatVfxPool(8);
    const vfxPolicy = resolveVfxThermalPoolPolicy(presetId);
    const attackCue = resolveAnimVfxSyncCue('attack');
    let animTime = 0;
    let vfxLoopValid = attackCue !== null;

    for (let frame = 0; frame < stressFrames; frame += 1) {
      const nextTime = animTime + 0.12;
      if (shouldFireSyncedVfxCue(animTime, nextTime, attackCue)) {
        spawnCombatVfxInPlace(vfxPool, {
          kind: attackCue?.vfxKind ?? 'melee_hit',
          x: (frame % 7) - 3,
          y: 1.1,
          z: ((frame * 2) % 5) - 2,
          durationMs: 650,
          presetId,
        });
      }
      // Burst-spawn every 2nd frame so oldest slots recycle deterministically at cap
      if (frame % 2 === 0) {
        spawnCombatVfxInPlace(vfxPool, {
          kind: 'crit_slash',
          x: 1,
          y: 1,
          z: 1,
          durationMs: 650,
          presetId,
        });
      }
      stepCombatVfxPoolInPlace(vfxPool, 16.67);
      if (vfxPool.activeCount > Math.min(vfxPool.capacity, vfxPolicy.maxActiveVfx)) {
        vfxLoopValid = false;
      }
      animTime = nextTime;
    }

    const vfxSlotsFinite = vfxPool.slots.every(
      (s) =>
        Number.isFinite(s.x) &&
        Number.isFinite(s.y) &&
        Number.isFinite(s.z) &&
        Number.isFinite(s.elapsedMs) &&
        Number.isFinite(s.durationMs) &&
        Number.isFinite(s.progress),
    );
    const spawnedCount = vfxPool.totalSpawned;
    const recycledCount = vfxPool.totalRecycled;
    resetCombatVfxPoolInPlace(vfxPool);
    const vfxLeakFree = vfxPool.activeCount === 0;
    const vfxValid =
      vfxLoopValid &&
      vfxSlotsFinite &&
      spawnedCount > 0 &&
      recycledCount > 0 &&
      vfxLeakFree;

    const audioController = createAudioHapticConcurrencyController({ presetId });
    const audioPolicy = audioController.getThermalPolicy();
    let audioCapValid = true;
    for (let i = 0; i < 16; i += 1) {
      const channel =
        i % 4 === 0
          ? 'combat'
          : i % 4 === 1
            ? 'ui'
            : i % 4 === 2
              ? 'sfx'
              : 'ambient';
      audioController.requestPlayback({
        soundId: `sfx_gate_${i}`,
        channel,
        durationMs: 500,
        nowMs: 1000 + i * 25,
        priority: i % 5,
        hapticPattern: 'tap',
      });
      if (audioController.getStats().activeVoices > audioPolicy.maxConcurrentVoices) {
        audioCapValid = false;
      }
    }

    const singleGain = computeEffectiveChannelGain(
      DEFAULT_AUDIO_VOLUME_SETTINGS,
      'combat',
      1,
    );
    const duckedGain = computeEffectiveChannelGain(
      DEFAULT_AUDIO_VOLUME_SETTINGS,
      'combat',
      4,
    );
    const audioDuckValid =
      Number.isFinite(singleGain) &&
      Number.isFinite(duckedGain) &&
      duckedGain > 0 &&
      duckedGain < singleGain;

    audioController.reset();
    const audioLeakFree = audioController.getStats().activeVoices === 0;
    const audioValid = audioCapValid && audioDuckValid && audioLeakFree;

    const passed =
      combatBalanceValid &&
      hunterValid &&
      dungeonValid &&
      vfxValid &&
      audioValid;

    return {
      item: Object.freeze({
        category: 'combat_vfx_audio_pool' as const,
        passed,
        durationMs: measureDurationMs(startMs),
        detailsFa: passed
          ? `توازن نبرد، اعزام شکارچی رتبه S، سیاه‌چال ۱۰ اتاقه، بازیافت ${toPersianDigits(recycledCount)} افکت VFX در ${toPersianDigits(stressFrames)} فریم و کنترل هم‌زمانی/داکینگ صدا تأیید شد.`
          : 'خطا در توازن نبرد، مأموریت شکارچی، سیاه‌چال ۱۰ اتاقه یا استخر VFX/صدا.',
      }),
      leakFree: vfxLeakFree && audioLeakFree,
    };
  } catch {
    return {
      item: Object.freeze({
        category: 'combat_vfx_audio_pool' as const,
        passed: false,
        durationMs: measureDurationMs(startMs),
        detailsFa: 'بروز خطای غیرمنتظره هنگام آزمون نبرد، سیاه‌چال و استخر VFX/صدا.',
      }),
      leakFree: false,
    };
  }
}

function runGlbLazyLoaderCheck(
  presetId: ThermalPresetId,
): { readonly item: ReleaseReadinessCheckItem; readonly leakFree: boolean } {
  const startMs = getSafeNowMs();
  try {
    const ultraPolicy = resolveGlbLoaderThermalPolicy('ultra_cool');
    const balancedPolicy = resolveGlbLoaderThermalPolicy('balanced');
    const highPolicy = resolveGlbLoaderThermalPolicy('high_quality');

    const policyValid =
      ultraPolicy.maxConcurrentLoads === 1 &&
      !ultraPolicy.allowBackgroundPrefetch &&
      balancedPolicy.maxConcurrentLoads >= 2 &&
      highPolicy.maxCachedModels >= 32;

    const validLocalPath = normalizeGlbAssetPath(' /models/humanoid_base.glb ');
    const validHttpsPath = normalizeGlbAssetPath(
      'https://cdn.example.com/models/dragon_beast.glb?v=1',
    );
    const rejectedTraversal = normalizeGlbAssetPath('../secret/model.glb');
    const rejectedScript = normalizeGlbAssetPath('javascript:alert(1).glb');
    const rejectedNonGlb = normalizeGlbAssetPath('/textures/grass.png');

    const pathsValid =
      validLocalPath === '/models/humanoid_base.glb' &&
      validHttpsPath === 'https://cdn.example.com/models/dragon_beast.glb?v=1' &&
      rejectedTraversal === null &&
      rejectedScript === null &&
      rejectedNonGlb === null;

    let budgetGuardValid = true;
    for (let i = 0; i < ALL_PRESET_IDS.length; i += 1) {
      const pId = ALL_PRESET_IDS[i];
      const okEval = evaluateGlbAssetBudget(
        {
          path: '/models/humanoid_base.glb',
          fileSizeKb: 280,
          triangles: 1200,
          drawCalls: 1,
        },
        pId,
      );
      const oversizedEval = evaluateGlbAssetBudget(
        {
          path: '/models/oversized_boss.glb',
          fileSizeKb: 512,
          triangles: 1200,
          drawCalls: 1,
        },
        pId,
      );
      const nanEval = evaluateGlbAssetBudget(
        {
          path: '/models/corrupt.glb',
          fileSizeKb: Number.NaN,
        },
        pId,
      );

      if (
        !okEval.allowed ||
        oversizedEval.allowed ||
        oversizedEval.reasonCode !== 'FILE_TOO_LARGE' ||
        nanEval.allowed ||
        nanEval.reasonCode !== 'INVALID_METADATA'
      ) {
        budgetGuardValid = false;
      }
    }

    const lazyLoader = createGlbLazyAssetLoader({ presetId });
    const activeLoaderPolicy = lazyLoader.getThermalPolicy();
    const disposedAssets = lazyLoader.disposeAll();
    const statsAfterDispose = lazyLoader.getStats();
    const loaderLeakFree =
      disposedAssets === 0 &&
      statsAfterDispose.cachedCount === 0 &&
      statsAfterDispose.activeLoads === 0 &&
      statsAfterDispose.queuedCount === 0 &&
      activeLoaderPolicy.maxConcurrentLoads > 0;

    const passed = policyValid && pathsValid && budgetGuardValid && loaderLeakFree;

    return {
      item: Object.freeze({
        category: 'glb_lazy_loader' as const,
        passed,
        durationMs: measureDurationMs(startMs),
        detailsFa: passed
          ? 'سیاست بارگذاری تنبل .glb، اعتبارسنجی مسیرها و مسدودسازی خودکار فایل‌های بالای ۵۰۰ کیلوبایت در تمام پروفایل‌های حرارتی تأیید شد.'
          : 'خطا در سیاست بارگذاری تنبل .glb یا مسدودسازی فایل‌های بیش‌ازحد حجیم.',
      }),
      leakFree: loaderLeakFree,
    };
  } catch {
    return {
      item: Object.freeze({
        category: 'glb_lazy_loader' as const,
        passed: false,
        durationMs: measureDurationMs(startMs),
        detailsFa: 'بروز خطای غیرمنتظره در بررسی بارگذار تنبل و بودجه فایل‌های .glb.',
      }),
      leakFree: false,
    };
  }
}

/**
 * Executes the full deterministic Phase 30 v1.0 release-readiness & multi-wave
 * stress audit across all 6 core stability subsystems without requiring WebGL or DOM.
 */
export function runReleaseReadinessStressAudit(
  options?: ReleaseReadinessAuditOptions,
): ReleaseReadinessAuditReport {
  const safePresetId: ThermalPresetId = isThermalPresetId(options?.presetId)
    ? options.presetId
    : 'balanced';
  const safeRaceIds = sanitizeRaceIds(options?.raceIds);
  const safeStressFrames = clampStressFrames(options?.stressFrames);

  const checkThermal = runThermalPacerCheck(safePresetId, safeStressFrames);
  const checkOffline = runOfflineSaveV2Check();
  const checkRegistries = runRaceAnimalRegistriesCheck(
    safePresetId,
    safeRaceIds,
    safeStressFrames,
  );
  const checkCrowdChunk = runCrowdChunkLodCheck(safePresetId);
  const checkCombatVfxAudio = runCombatVfxAudioPoolCheck(
    safePresetId,
    safeStressFrames,
  );
  const checkGlbLoader = runGlbLazyLoaderCheck(safePresetId);

  const checks: ReadonlyArray<ReleaseReadinessCheckItem> = Object.freeze([
    checkThermal,
    checkOffline,
    checkRegistries.item,
    checkCrowdChunk.item,
    checkCombatVfxAudio.item,
    checkGlbLoader.item,
  ]);

  const totalChecks = checks.length;
  let passedChecks = 0;
  for (let i = 0; i < checks.length; i += 1) {
    if (checks[i].passed) {
      passedChecks += 1;
    }
  }

  const leakFree =
    checkRegistries.leakFree &&
    checkCrowdChunk.leakFree &&
    checkCombatVfxAudio.leakFree &&
    checkGlbLoader.leakFree;

  const isReleaseReady = passedChecks === totalChecks && leakFree;

  const summaryFa = isReleaseReady
    ? 'نسخه ۱.۰ آماده انتشار است — تمام ۶ سامانه کلیدی بدون خطا و نشت حافظه تأیید شدند ✓'
    : `دروازه انتشار نسخه ۱.۰ تکمیل نشد: ${toPersianDigits(passedChecks)} از ${toPersianDigits(totalChecks)} سامانه تأیید شدند${leakFree ? '' : ' (نشت حافظه شناسایی شد)'}`;

  return Object.freeze({
    versionTag: RELEASE_VERSION_TAG,
    schemaVersion: LOCAL_SAVE_SCHEMA_VERSION,
    presetId: safePresetId,
    isReleaseReady,
    passedChecks,
    totalChecks,
    checks,
    leakFree,
    summaryFa,
  });
}
