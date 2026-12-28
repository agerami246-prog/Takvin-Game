/**
 * @file hedgesAndFlowerbeds.ts
 * @description Roadmap 4 — Wave 7, Phase 32/50 (Global Phase 162/200):
 * Trimmed Hedges & Canal Flowerbeds («باغچه‌های پیرامون آبراهه») with pink,
 * yellow, and violet blossoms flanking bridges and walkways.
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

export type HedgesFlowerbedsMode = 'spring_blossom' | 'royal_trim' | 'petal_carpet';

export interface FlowerbedStripSpec {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotY: number;
  readonly length: number;
  readonly flowerHex: string;
}

export const HEDGES_FLOWERBEDS_STORAGE_PREFIX = 'takvin_sky_island_hedges_flowers_v1_';

export const HEDGES_FLOWERBEDS_CONFIG: SkyIslandDistrictConfig<HedgesFlowerbedsMode> = Object.freeze({
  phaseNumber: 32,
  globalPhaseNumber: 162,
  waveNumber: 7,
  districtId: 'hedges_and_flowerbeds',
  storagePrefix: HEDGES_FLOWERBEDS_STORAGE_PREFIX,
  titleFa: 'باغچه‌های پیرامون آبراهه',
  subtitleFa: 'پرچین‌های هرس‌شده و گل‌های صورتی، زرد و بنفش در حاشیه کانال و پل‌ها',
  loreSummaryFa:
    'در دو سوی آبراهه مرکزی، باغبانان آسمانی پرچین‌های زمردین را با گل‌های رنگین می‌آرایند.',
  defaultMode: 'spring_blossom',
  modeOrder: Object.freeze(['spring_blossom', 'royal_trim', 'petal_carpet'] as const),
  presets: Object.freeze({
    spring_blossom: {
      id: 'spring_blossom',
      titleFa: 'شکوفه بهاری',
      shortLabelFa: 'شکوفه',
      loreNoteFa: 'ترکیب متعادل گل‌های صورتی، طلایی و ارغوانی در حاشیه پل‌ها.',
      tradeBonusRatio: 0.06,
      energyBonusRatio: 0.03,
      wisdomBonusRatio: 0.07,
      resilienceBonusRatio: 0.07,
      wearPerTick: 0.75,
    },
    royal_trim: {
      id: 'royal_trim',
      titleFa: 'هرس شاهانه',
      shortLabelFa: 'شاهانه',
      loreNoteFa: 'پرچین‌های هندسی منظم با استهلاک بسیار کم.',
      tradeBonusRatio: 0.05,
      energyBonusRatio: 0.04,
      wisdomBonusRatio: 0.08,
      resilienceBonusRatio: 0.1,
      wearPerTick: 0.55,
    },
    petal_carpet: {
      id: 'petal_carpet',
      titleFa: 'فرش گلبرگ',
      shortLabelFa: 'گلبرگ',
      loreNoteFa: 'اوج زیبایی و شکوفایی برای جذب کاروان‌های تجاری.',
      tradeBonusRatio: 0.09,
      energyBonusRatio: 0.04,
      wisdomBonusRatio: 0.08,
      resilienceBonusRatio: 0.05,
      wearPerTick: 0.95,
    },
  }),
  buildCost: Object.freeze({ gold: 820, energy: 320, manaStones: 7 }),
  maintenanceCost: Object.freeze({ gold: 110, energy: 55, manaStones: 0 }),
  minMainHouseLevel: 5,
  synergyBonusPerMatch: 0.05,
});

export type HedgesFlowerbedsState = SkyIslandDistrictState<HedgesFlowerbedsMode>;
export type HedgesFlowerbedsSnapshot = SkyIslandDistrictSnapshot<HedgesFlowerbedsMode>;

const FLOWER_COLORS = ['#f472b6', '#facc15', '#a855f7'] as const;

export function computeFlowerbedStrips(): readonly FlowerbedStripSpec[] {
  const strips: FlowerbedStripSpec[] = [];
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2 + 0.22;
    const radius = i % 2 === 0 ? 1.85 : 3.15;
    strips.push(
      Object.freeze({
        id: i,
        x: Number((Math.cos(angle) * radius).toFixed(3)),
        y: 0.06,
        z: Number((Math.sin(angle) * radius).toFixed(3)),
        rotY: Number((-angle).toFixed(3)),
        length: 0.55,
        flowerHex: FLOWER_COLORS[i % FLOWER_COLORS.length],
      }),
    );
  }
  return Object.freeze(strips);
}

export const loadHedgesFlowerbedsState = (saveId?: string | null) =>
  loadDistrictState(HEDGES_FLOWERBEDS_CONFIG, saveId);
export const saveHedgesFlowerbedsState = (saveId: string | null | undefined, state: HedgesFlowerbedsState) =>
  saveDistrictState(HEDGES_FLOWERBEDS_CONFIG, saveId, state);
export const constructHedgesFlowerbeds = (saveId?: string | null, nowMs?: number) =>
  constructDistrict(HEDGES_FLOWERBEDS_CONFIG, saveId, nowMs);
export const setHedgesFlowerbedsMode = (
  saveId: string | null | undefined,
  mode: HedgesFlowerbedsMode,
  nowMs?: number,
) => setDistrictMode(HEDGES_FLOWERBEDS_CONFIG, saveId, mode, nowMs);
export const maintainHedgesFlowerbeds = (saveId?: string | null, nowMs?: number) =>
  maintainDistrict(HEDGES_FLOWERBEDS_CONFIG, saveId, nowMs);
export const computeHedgesFlowerbedsSnapshot = (
  saveLike: SkyIslandSaveLike,
  state: HedgesFlowerbedsState,
  completedPriorCount: number,
  requiredPriorCount = 31,
): HedgesFlowerbedsSnapshot =>
  computeDistrictSnapshot(HEDGES_FLOWERBEDS_CONFIG, saveLike, state, completedPriorCount, requiredPriorCount);
