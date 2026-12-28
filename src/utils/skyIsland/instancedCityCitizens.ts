/**
 * @file instancedCityCitizens.ts
 * @description Roadmap 4 — Wave 3, Phase 15/50 (Global Phase 145/200 — Wave 3 Finale):
 * «تردد زنده شهروندان در خیابان‌ها»
 * Zero-Allocation InstancedMesh walker engine along radial/ring roads and canal bridges,
 * automatically scaled by mobile graphics quality & thermal tier with reduced-motion freeze.
 */

import {
  clearDistrictState,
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
import type { GraphicsQualityMode } from '../../types/game';
import type { ThermalPresetId } from '../thermalPerformanceEngine';
import {
  RADIAL_ROAD_INNER_RING_RADIUS,
  RADIAL_ROAD_OUTER_RING_RADIUS,
} from './radialRoadNetwork';

export const SKY_ISLAND_CITY_CITIZENS_DISTRICT_ID = 'instanced_city_citizens' as const;
export const SKY_ISLAND_CITY_CITIZENS_STORAGE_PREFIX = 'takvin_sky_island_city_citizens_v1_' as const;
export const CITY_CITIZEN_MAX_COUNT = 48 as const;

export type CityCitizensMode = 'bustling_bazaar' | 'scholar_promenade' | 'twilight_patrol';

export interface CityCitizenTransformBuffer {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scaleY: number;
  bobOffset: number;
}

export const CITY_CITIZENS_CONFIG: SkyIslandDistrictConfig<CityCitizensMode> = Object.freeze({
  phaseNumber: 15,
  globalPhaseNumber: 145,
  waveNumber: 3,
  districtId: SKY_ISLAND_CITY_CITIZENS_DISTRICT_ID,
  storagePrefix: SKY_ISLAND_CITY_CITIZENS_STORAGE_PREFIX,
  titleFa: 'تردد زنده شهروندان (پایان موج ۳)',
  subtitleFa: 'رفت‌وآمد پویا روی سنگفرش‌ها و پل‌ها با رندر جمعیتی',
  loreSummaryFa: 'گام‌های شهروندان و پیشه‌وران بر سنگفرش‌ها جان تازه‌ای به جزیره می‌دمد؛ شهری که بی‌وقفه نفس می‌کشد.',
  defaultMode: 'bustling_bazaar',
  modeOrder: ['bustling_bazaar', 'scholar_promenade', 'twilight_patrol'] as const,
  presets: Object.freeze({
    bustling_bazaar: {
      id: 'bustling_bazaar',
      titleFa: 'هیاهوی بازار روز',
      shortLabelFa: 'بازار روز',
      loreNoteFa: 'تردد پرجنب‌وجوش بازرگانان و صنعتگران میان دو حلقه؛ رونق سکه و دادوستد.',
      tradeBonusRatio: 0.12,
      energyBonusRatio: 0.04,
      wisdomBonusRatio: 0.04,
      resilienceBonusRatio: 0.05,
      wearPerTick: 1.0,
    },
    scholar_promenade: {
      id: 'scholar_promenade',
      titleFa: 'گشت‌وگذار شاگردان',
      shortLabelFa: 'شاگردان',
      loreNoteFa: 'گروه‌های کوچک پژوهندگان میان میدان و پل‌ها؛ دانش شهر با هم‌افزایی بالا می‌رود.',
      tradeBonusRatio: 0.05,
      energyBonusRatio: 0.05,
      wisdomBonusRatio: 0.12,
      resilienceBonusRatio: 0.05,
      wearPerTick: 0.8,
    },
    twilight_patrol: {
      id: 'twilight_patrol',
      titleFa: 'گشت آرام نگهبانان',
      shortLabelFa: 'نگهبانان',
      loreNoteFa: 'نظم آرام در کوچه‌ها و پل‌های کانال؛ تاب‌آوری و امنیت محله‌ها را تضمین می‌کند.',
      tradeBonusRatio: 0.06,
      energyBonusRatio: 0.04,
      wisdomBonusRatio: 0.05,
      resilienceBonusRatio: 0.11,
      wearPerTick: 0.7,
    },
  }),
  buildCost: Object.freeze({ gold: 680, energy: 340, manaStones: 6 }),
  maintenanceCost: Object.freeze({ gold: 110, energy: 65, manaStones: 0 }),
  synergyBonusPerMatch: 0.045,
});

export type CityCitizensState = SkyIslandDistrictState<CityCitizensMode>;
export type CityCitizensSnapshot = SkyIslandDistrictSnapshot<CityCitizensMode>;

export function getCityCitizenCountForQuality(
  quality: GraphicsQualityMode | undefined,
  thermalPresetId?: ThermalPresetId,
): number {
  if (thermalPresetId === 'ultra_cool') return 8;
  if (quality === 'medium' && thermalPresetId === 'balanced') return 14;
  if (quality === 'medium') return 28;
  return CITY_CITIZEN_MAX_COUNT;
}

export function createCityCitizenTransformBuffer(): CityCitizenTransformBuffer {
  return { x: 0, y: 0.09, z: 0, rotY: 0, scaleY: 1, bobOffset: 0 };
}

/**
 * Strict Zero-Allocation citizen transform writer for `useFrame`.
 */
export function fillCityCitizenTransformInto(
  out: CityCitizenTransformBuffer,
  index: number,
  totalCount: number,
  elapsedSec: number,
  prefersReducedMotion: boolean,
): CityCitizenTransformBuffer {
  const safeTotal = Math.max(1, totalCount);
  const t = prefersReducedMotion ? 0 : Math.max(0, Number.isFinite(elapsedSec) ? elapsedSec : 0);
  const lane = index % 3;
  const dir = index % 2 === 0 ? 1 : -1;
  const basePhase = (index / safeTotal) * Math.PI * 2;
  const speed = 0.14 + (index % 5) * 0.025;

  if (lane === 0 || lane === 1) {
    const baseRadius = lane === 0 ? RADIAL_ROAD_INNER_RING_RADIUS : RADIAL_ROAD_OUTER_RING_RADIUS;
    const laneOffset = ((index % 4) - 1.5) * 0.11;
    const r = baseRadius + laneOffset;
    const theta = basePhase + dir * t * speed;
    out.x = Math.cos(theta) * r;
    out.z = Math.sin(theta) * r;
    out.rotY = -theta + (dir > 0 ? 0 : Math.PI);
  } else {
    const avenueAngle = ((index % 8) * Math.PI * 2) / 8;
    const cycle = (Math.sin(basePhase + t * speed * 2.2) + 1) * 0.5;
    const r = 2.6 + cycle * (RADIAL_ROAD_OUTER_RING_RADIUS - 2.6);
    const side = (index % 2 === 0 ? 1 : -1) * 0.14;
    out.x = Math.cos(avenueAngle) * r - Math.sin(avenueAngle) * side;
    out.z = Math.sin(avenueAngle) * r + Math.cos(avenueAngle) * side;
    const goingOut = Math.cos(basePhase + t * speed * 2.2) >= 0;
    out.rotY = -avenueAngle + (goingOut ? Math.PI / 2 : -Math.PI / 2);
  }

  out.bobOffset = prefersReducedMotion ? 0 : Math.abs(Math.sin(t * 7.5 + index * 1.7)) * 0.032;
  out.y = 0.09 + out.bobOffset;
  out.scaleY = 0.92 + (index % 4) * 0.06;
  return out;
}

export const loadCityCitizensState = (saveId?: string | null, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  loadDistrictState(CITY_CITIZENS_CONFIG, saveId, storage);
export const saveCityCitizensState = (saveId: string | null | undefined, state: CityCitizensState, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  saveDistrictState(CITY_CITIZENS_CONFIG, saveId, state, storage);
export const clearCityCitizensState = (saveId?: string | null, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  clearDistrictState(CITY_CITIZENS_CONFIG, saveId, storage);
export const constructInstancedCityCitizens = (saveId?: string | null, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  constructDistrict(CITY_CITIZENS_CONFIG, saveId, nowMs, storage);
export const setCityCitizensMode = (saveId: string | null | undefined, mode: CityCitizensMode, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  setDistrictMode(CITY_CITIZENS_CONFIG, saveId, mode, nowMs, storage);
export const maintainInstancedCityCitizens = (saveId?: string | null, nowMs?: number, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null) =>
  maintainDistrict(CITY_CITIZENS_CONFIG, saveId, nowMs, storage);
export const computeCityCitizensSnapshot = (
  save: SkyIslandSaveLike | null | undefined,
  state: CityCitizensState | null | undefined,
  prereqBuiltCount: number,
): CityCitizensSnapshot => computeDistrictSnapshot(CITY_CITIZENS_CONFIG, save, state, prereqBuiltCount, 14);
