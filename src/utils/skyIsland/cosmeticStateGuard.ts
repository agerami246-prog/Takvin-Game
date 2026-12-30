/**
 * @file cosmeticStateGuard.ts
 * @description Roadmap 4 — Wave 7, Phase 34/50 (Global Phase 164/200):
 * Cosmetic Shop Non-Destructive Guard («نگهبان پایداری تزئینات») ensuring
 * purchasing or equipping decorative items only adds visual layers and NEVER
 * deletes, resets, or downgrades existing city buildings or levels.
 */

import {
  computeDistrictSnapshot,
  constructDistrict,
  loadDistrictState,
  maintainDistrict,
  saveDistrictState,
  setDistrictMode,
  type SkyIslandDistrictConfig,
  type SkyIslandDistrictSnapshot,
  type SkyIslandDistrictState,
} from './skyIslandDistrictFactory';
import type { SkyIslandSaveLike } from './skyIslandCoreEngine';

export type CosmeticGuardMode = 'strict_additive' | 'audit_snapshot' | 'vault_lock';

export interface CityBuildingRecord {
  readonly id: string;
  readonly level: number;
  readonly isConstructed: boolean;
}

export interface CityCosmeticLayerState {
  readonly buildings: readonly CityBuildingRecord[];
  readonly activeCosmetics: readonly string[];
}

export interface CosmeticGuardAuditResult {
  readonly isSafe: boolean;
  readonly preservedBuildingCount: number;
  readonly addedCosmeticId: string | null;
  readonly violations: readonly string[];
}

export const COSMETIC_GUARD_STORAGE_PREFIX = 'takvin_sky_island_cosmetic_guard_v1_';

export const COSMETIC_GUARD_CONFIG: SkyIslandDistrictConfig<CosmeticGuardMode> = Object.freeze({
  phaseNumber: 34,
  globalPhaseNumber: 164,
  waveNumber: 7,
  districtId: 'cosmetic_state_guard',
  storagePrefix: COSMETIC_GUARD_STORAGE_PREFIX,
  titleFa: 'نگهبان پایداری تزئینات',
  subtitleFa: 'تضمین افزودن امن لایه‌های تزئینی بدون پاک‌سازی یا ریست ساختمان‌های شهر',
  loreSummaryFa:
    'معماران حافظ، هر آذین تازه را بر لایه‌ای جداگانه می‌نشانند تا هیچ بنایی در شهر هرگز آسیب نبیند.',
  defaultMode: 'strict_additive',
  modeOrder: Object.freeze(['strict_additive', 'audit_snapshot', 'vault_lock'] as const),
  presets: Object.freeze({
    strict_additive: {
      id: 'strict_additive',
      titleFa: 'افزایش صرفاً ایمن',
      shortLabelFa: 'ایمن',
      loreNoteFa: 'قفل کامل روی لیست سازه‌ها هنگام نصب تزئینات تازه.',
      tradeBonusRatio: 0.05,
      energyBonusRatio: 0.04,
      wisdomBonusRatio: 0.09,
      resilienceBonusRatio: 0.14,
      wearPerTick: 0.45,
    },
    audit_snapshot: {
      id: 'audit_snapshot',
      titleFa: 'بازبینی مداوم',
      shortLabelFa: 'بازبینی',
      loreNoteFa: 'مقایسه سطح تمام بناها پیش و پس از هر خرید تزئینی.',
      tradeBonusRatio: 0.06,
      energyBonusRatio: 0.05,
      wisdomBonusRatio: 0.11,
      resilienceBonusRatio: 0.12,
      wearPerTick: 0.6,
    },
    vault_lock: {
      id: 'vault_lock',
      titleFa: 'مهر خزانه بناها',
      shortLabelFa: 'خزانه',
      loreNoteFa: 'بالاترین سطح حفاظت برای شهرهای پرتراکم و چندفصلی.',
      tradeBonusRatio: 0.07,
      energyBonusRatio: 0.05,
      wisdomBonusRatio: 0.1,
      resilienceBonusRatio: 0.15,
      wearPerTick: 0.5,
    },
  }),
  buildCost: Object.freeze({ gold: 760, energy: 340, manaStones: 8 }),
  maintenanceCost: Object.freeze({ gold: 95, energy: 50, manaStones: 0 }),
  minMainHouseLevel: 5,
  synergyBonusPerMatch: 0.05,
});

export type CosmeticGuardState = SkyIslandDistrictState<CosmeticGuardMode>;
export type CosmeticGuardSnapshot = SkyIslandDistrictSnapshot<CosmeticGuardMode>;

export function applyCosmeticPurchaseSafely(
  current: CityCosmeticLayerState,
  cosmeticId: string,
): CityCosmeticLayerState {
  const cleanId = cosmeticId.trim();
  if (!cleanId) return current;
  const alreadyPresent = current.activeCosmetics.includes(cleanId);
  const nextCosmetics = alreadyPresent
    ? [...current.activeCosmetics]
    : [...current.activeCosmetics, cleanId];
  // Deeply preserve every existing building record untouched.
  const preservedBuildings = current.buildings.map((b) => Object.freeze({ ...b }));
  return Object.freeze({
    buildings: Object.freeze(preservedBuildings),
    activeCosmetics: Object.freeze(nextCosmetics),
  });
}

export function validateNonDestructiveCosmeticMerge(
  before: CityCosmeticLayerState,
  after: CityCosmeticLayerState,
  expectedCosmeticId?: string,
): CosmeticGuardAuditResult {
  const violations: string[] = [];
  const afterMap = new Map(after.buildings.map((b) => [b.id, b]));
  for (const prev of before.buildings) {
    const next = afterMap.get(prev.id);
    if (!next) {
      violations.push(`missing_building:${prev.id}`);
    } else {
      if (next.level < prev.level) violations.push(`downgraded_building:${prev.id}`);
      if (prev.isConstructed && !next.isConstructed) violations.push(`reset_building:${prev.id}`);
    }
  }
  const added =
    expectedCosmeticId && after.activeCosmetics.includes(expectedCosmeticId)
      ? expectedCosmeticId
      : null;
  return Object.freeze({
    isSafe: violations.length === 0,
    preservedBuildingCount: before.buildings.length,
    addedCosmeticId: added,
    violations: Object.freeze(violations),
  });
}

export const loadCosmeticGuardState = (saveId?: string | null) =>
  loadDistrictState(COSMETIC_GUARD_CONFIG, saveId);
export const saveCosmeticGuardState = (saveId: string | null | undefined, state: CosmeticGuardState) =>
  saveDistrictState(COSMETIC_GUARD_CONFIG, saveId, state);
export const constructCosmeticGuard = (saveId?: string | null, nowMs?: number) =>
  constructDistrict(COSMETIC_GUARD_CONFIG, saveId, nowMs);
export const setCosmeticGuardMode = (
  saveId: string | null | undefined,
  mode: CosmeticGuardMode,
  nowMs?: number,
) => setDistrictMode(COSMETIC_GUARD_CONFIG, saveId, mode, nowMs);
export const maintainCosmeticGuard = (saveId?: string | null, nowMs?: number) =>
  maintainDistrict(COSMETIC_GUARD_CONFIG, saveId, nowMs);
export const computeCosmeticGuardSnapshot = (
  saveLike: SkyIslandSaveLike,
  state: CosmeticGuardState,
  completedPriorCount: number,
  requiredPriorCount = 33,
): CosmeticGuardSnapshot =>
  computeDistrictSnapshot(COSMETIC_GUARD_CONFIG, saveLike, state, completedPriorCount, requiredPriorCount);
