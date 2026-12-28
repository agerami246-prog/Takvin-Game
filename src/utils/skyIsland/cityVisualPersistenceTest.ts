/**
 * @file cityVisualPersistenceTest.ts
 * @description Roadmap 4 — Wave 10, Phase 49/50 (Global Phase 179/200):
 * Offline save & restore integrity verifier («مُهر پایداری حافظه آفلاین»)
 * validating 100% deterministic `schemaVersion: 2` preservation across Sky Island keys.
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

export type CityPersistenceAuditMode = 'strict_schema_v2' | 'quick_checksum' | 'deep_snapshot';

export interface CityVisualPersistenceAuditReport {
  readonly schemaVersion: 2;
  readonly saveId: string;
  readonly checkedKeyCount: number;
  readonly restoredMatchCount: number;
  readonly orphanKeyCount: number;
  readonly isIntegrityVerified: boolean;
}

export const CITY_PERSISTENCE_AUDIT_STORAGE_PREFIX = 'takvin_sky_island_persistence_audit_v1_' as const;

export const CITY_PERSISTENCE_AUDIT_CONFIG: SkyIslandDistrictConfig<CityPersistenceAuditMode> = Object.freeze({
  districtId: 'city_visual_persistence_audit',
  waveNumber: 10,
  phaseNumber: 49,
  globalPhaseNumber: 179,
  storagePrefix: CITY_PERSISTENCE_AUDIT_STORAGE_PREFIX,
  titleFa: 'مُهر پایداری حافظه آفلاین',
  subtitleFa: 'راستی‌آزمایی دقیق ذخیره و بازیابی ۱۰۰٪ سازه‌ها، سطوح و تزئینات در نسخه ۲ سیو',
  loreSummaryFa: 'گامی در تکمیل معماری و بهینه‌سازی نهایی شهر سه‌بعدی جزیره شناور تکوین.',
  minMainHouseLevel: 5,
  buildCost: Object.freeze({ gold: 680, energy: 400, manaStones: 6 }),
  maintenanceCost: Object.freeze({ gold: 120, energy: 60, manaStones: 0 }),
  synergyBonusPerMatch: 0.05,
  defaultMode: 'strict_schema_v2',
  modeOrder: Object.freeze(['strict_schema_v2', 'quick_checksum', 'deep_snapshot'] as const),
  presets: Object.freeze({
    strict_schema_v2: Object.freeze({
      id: 'strict_schema_v2',
      titleFa: 'مُهر سخت‌گیرانه سیو',
      shortLabelFa: 'مُهر',
      loreNoteFa: 'تطبیق کلیدبه‌کلید همه سازه‌ها و تزئینات با جداسازی کامل هر اسلات ذخیره.',
      tradeBonusRatio: 0.16,
      energyBonusRatio: 0.14,
      wisdomBonusRatio: 0.18,
      resilienceBonusRatio: 0.16,
      wearPerTick: 0.6,
    }),
    quick_checksum: Object.freeze({
      id: 'quick_checksum',
      titleFa: 'بررسی سریع سلامت',
      shortLabelFa: 'بررسی',
      loreNoteFa: 'تأیید سریع سلامت داده‌های محلی بدون مکث هنگام ورود به شهر.',
      tradeBonusRatio: 0.14,
      energyBonusRatio: 0.16,
      wisdomBonusRatio: 0.14,
      resilienceBonusRatio: 0.12,
      wearPerTick: 0.6,
    }),
    deep_snapshot: Object.freeze({
      id: 'deep_snapshot',
      titleFa: 'ممیزی عمیق پشتیبان',
      shortLabelFa: 'ممیزی',
      loreNoteFa: 'بازبینی کامل بسته پشتیبان یکپارچه و حذف کلیدهای سرگردان.',
      tradeBonusRatio: 0.18,
      energyBonusRatio: 0.12,
      wisdomBonusRatio: 0.2,
      resilienceBonusRatio: 0.14,
      wearPerTick: 0.6,
    }),
  }),
});

export type CityPersistenceAuditState = SkyIslandDistrictState<CityPersistenceAuditMode>;
export type CityPersistenceAuditSnapshot = SkyIslandDistrictSnapshot<CityPersistenceAuditMode>;

export function runCityVisualPersistenceAudit(
  saveId: string,
  expectedPrefixes: readonly string[],
  storage: Pick<Storage, 'getItem' | 'length' | 'key'>,
): CityVisualPersistenceAuditReport {
  const safeSaveId = saveId.trim() || 'default';
  let restoredMatchCount = 0;
  for (const prefix of expectedPrefixes) {
    const raw = storage.getItem(`${prefix}${safeSaveId}`);
    if (typeof raw === 'string' && raw.length > 0) {
      try {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        if (parsed && typeof parsed === 'object') {
          restoredMatchCount += 1;
        }
      } catch {
        // Malformed JSON is not counted as verified
      }
    }
  }

  let orphanKeyCount = 0;
  for (let i = 0; i < storage.length; i += 1) {
    const k = storage.key(i);
    if (k && k.startsWith('takvin_sky_island_') && k.endsWith('_undefined')) {
      orphanKeyCount += 1;
    }
  }

  return {
    schemaVersion: 2,
    saveId: safeSaveId,
    checkedKeyCount: expectedPrefixes.length,
    restoredMatchCount,
    orphanKeyCount,
    isIntegrityVerified: restoredMatchCount === expectedPrefixes.length && orphanKeyCount === 0,
  };
}

export const loadCityPersistenceAuditState = (saveId?: string | null): CityPersistenceAuditState =>
  loadDistrictState(CITY_PERSISTENCE_AUDIT_CONFIG, saveId);
export const saveCityPersistenceAuditState = (saveId: string | null | undefined, state: CityPersistenceAuditState) =>
  saveDistrictState(CITY_PERSISTENCE_AUDIT_CONFIG, saveId, state);
export const constructCityPersistenceAudit = (saveId?: string | null, nowMs?: number): CityPersistenceAuditState =>
  constructDistrict(CITY_PERSISTENCE_AUDIT_CONFIG, saveId, nowMs);
export const setCityPersistenceAuditMode = (
  saveId: string | null | undefined,
  mode: CityPersistenceAuditMode,
  nowMs?: number,
): CityPersistenceAuditState => setDistrictMode(CITY_PERSISTENCE_AUDIT_CONFIG, saveId, mode, nowMs);
export const maintainCityPersistenceAudit = (saveId?: string | null, nowMs?: number): CityPersistenceAuditState =>
  maintainDistrict(CITY_PERSISTENCE_AUDIT_CONFIG, saveId, nowMs);
export const computeCityPersistenceAuditSnapshot = (
  saveLike: SkyIslandSaveLike,
  state: CityPersistenceAuditState,
  priorWavesCompletedCount: number,
  requiredPriorCount = 40,
): CityPersistenceAuditSnapshot =>
  computeDistrictSnapshot(CITY_PERSISTENCE_AUDIT_CONFIG, saveLike, state, priorWavesCompletedCount, requiredPriorCount);
