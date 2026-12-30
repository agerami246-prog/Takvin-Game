/**
 * @file decorSnapPlacement.ts
 * @description Roadmap 4 — Wave 7, Phase 35/50 (Global Phase 165/200):
 * Smart Decor Snap & Preview («چیدمان هوشمند تزئینات») snapping ornaments cleanly
 * along parks and roadsides with green highlight validation.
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

export type DecorSnapMode = 'park_ring_snap' | 'roadside_symmetry' | 'plaza_highlight';

export interface DecorSnapAnchor {
  readonly slotId: string;
  readonly zone: 'park' | 'roadside' | 'plaza';
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly highlightHex: string;
}

export interface DecorSnapResolution {
  readonly anchor: DecorSnapAnchor;
  readonly distance: number;
  readonly isValid: boolean;
  readonly reasonFa: string;
}

export const DECOR_SNAP_STORAGE_PREFIX = 'takvin_sky_island_decor_snap_v1_';

export const DECOR_SNAP_CONFIG: SkyIslandDistrictConfig<DecorSnapMode> = Object.freeze({
  phaseNumber: 35,
  globalPhaseNumber: 165,
  waveNumber: 7,
  districtId: 'decor_snap_placement',
  storagePrefix: DECOR_SNAP_STORAGE_PREFIX,
  titleFa: 'چیدمان هوشمند تزئینات',
  subtitleFa: 'اسنپ تمیز المان‌های تزئینی در پارک‌ها و حاشیه خیابان‌ها با هایلایت سبز',
  loreSummaryFa:
    'شبکه هندسی نامرئی در پارک‌ها و حاشیه معابر، هر تندیس و چراغ را با تقارن بی‌نقص در جای خود می‌نشاند.',
  defaultMode: 'park_ring_snap',
  modeOrder: Object.freeze(['park_ring_snap', 'roadside_symmetry', 'plaza_highlight'] as const),
  presets: Object.freeze({
    park_ring_snap: {
      id: 'park_ring_snap',
      titleFa: 'اسنپ حلقه پارک',
      shortLabelFa: 'پارک',
      loreNoteFa: 'چیدمان دایره‌ای هماهنگ پیرامون فضای سبز شهر.',
      tradeBonusRatio: 0.06,
      energyBonusRatio: 0.04,
      wisdomBonusRatio: 0.09,
      resilienceBonusRatio: 0.08,
      wearPerTick: 0.6,
    },
    roadside_symmetry: {
      id: 'roadside_symmetry',
      titleFa: 'تقارن حاشیه معبر',
      shortLabelFa: 'معبر',
      loreNoteFa: 'جانمایی منظم در دو سوی خیابان‌های شعاعی بدون تداخل با مسیر.',
      tradeBonusRatio: 0.08,
      energyBonusRatio: 0.05,
      wisdomBonusRatio: 0.08,
      resilienceBonusRatio: 0.07,
      wearPerTick: 0.65,
    },
    plaza_highlight: {
      id: 'plaza_highlight',
      titleFa: 'پیش‌نمایش میدان',
      shortLabelFa: 'میدان',
      loreNoteFa: 'تمرکز آذین‌ها گرد میدان اصلی با هاله راهنمای سبز.',
      tradeBonusRatio: 0.09,
      energyBonusRatio: 0.04,
      wisdomBonusRatio: 0.09,
      resilienceBonusRatio: 0.07,
      wearPerTick: 0.7,
    },
  }),
  buildCost: Object.freeze({ gold: 860, energy: 360, manaStones: 8 }),
  maintenanceCost: Object.freeze({ gold: 115, energy: 58, manaStones: 0 }),
  minMainHouseLevel: 5,
  synergyBonusPerMatch: 0.055,
});

export type DecorSnapState = SkyIslandDistrictState<DecorSnapMode>;
export type DecorSnapSnapshot = SkyIslandDistrictSnapshot<DecorSnapMode>;

export function computeDecorSnapAnchors(): readonly DecorSnapAnchor[] {
  const anchors: DecorSnapAnchor[] = [];
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const radius = i % 2 === 0 ? 2.05 : 3.45;
    const zone: 'park' | 'roadside' | 'plaza' =
      i % 3 === 0 ? 'plaza' : i % 2 === 0 ? 'park' : 'roadside';
    anchors.push(
      Object.freeze({
        slotId: `decor_slot_${i + 1}`,
        zone,
        x: Number((Math.cos(angle) * radius).toFixed(3)),
        y: 0.065,
        z: Number((Math.sin(angle) * radius).toFixed(3)),
        highlightHex: '#22c55e',
      }),
    );
  }
  return Object.freeze(anchors);
}

export function findNearestDecorSnapSlot(
  x: number,
  z: number,
  occupiedSlotIds: readonly string[] = [],
): DecorSnapResolution {
  const anchors = computeDecorSnapAnchors();
  let best = anchors[0];
  let bestDist = Infinity;
  for (const anchor of anchors) {
    const d = Math.hypot(anchor.x - x, anchor.z - z);
    if (d < bestDist) {
      bestDist = d;
      best = anchor;
    }
  }
  const isOccupied = occupiedSlotIds.includes(best.slotId);
  return Object.freeze({
    anchor: best,
    distance: Number(bestDist.toFixed(3)),
    isValid: !isOccupied && bestDist <= 2.5,
    reasonFa: isOccupied
      ? 'این جایگاه تزئینی قبلاً اشغال شده است.'
      : bestDist <= 2.5
        ? 'جایگاه آزاد و هم‌تراز با معابر است.'
        : 'خارج از محدوده مجاز چیدمان تزئینات.',
  });
}

export const loadDecorSnapState = (saveId?: string | null) =>
  loadDistrictState(DECOR_SNAP_CONFIG, saveId);
export const saveDecorSnapState = (saveId: string | null | undefined, state: DecorSnapState) =>
  saveDistrictState(DECOR_SNAP_CONFIG, saveId, state);
export const constructDecorSnap = (saveId?: string | null, nowMs?: number) =>
  constructDistrict(DECOR_SNAP_CONFIG, saveId, nowMs);
export const setDecorSnapMode = (
  saveId: string | null | undefined,
  mode: DecorSnapMode,
  nowMs?: number,
) => setDistrictMode(DECOR_SNAP_CONFIG, saveId, mode, nowMs);
export const maintainDecorSnap = (saveId?: string | null, nowMs?: number) =>
  maintainDistrict(DECOR_SNAP_CONFIG, saveId, nowMs);
export const computeDecorSnapSnapshot = (
  saveLike: SkyIslandSaveLike,
  state: DecorSnapState,
  completedPriorCount: number,
  requiredPriorCount = 34,
): DecorSnapSnapshot =>
  computeDistrictSnapshot(DECOR_SNAP_CONFIG, saveLike, state, completedPriorCount, requiredPriorCount);
