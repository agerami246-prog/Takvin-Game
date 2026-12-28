/**
 * Architectural Style Visual Identity & Night/Sunset/Snow Atmosphere Engine (Phase 12)
 *
 * Pure, deterministic, SSR/test-safe module:
 * - Defines visual palettes & GLB asset paths for all 11 native architectural styles.
 * - Maps biome / race / explicit style identifiers deterministically to a style palette.
 * - Evaluates smooth day → sunset (pink/amber) → deep-blue night lighting curves,
 *   warm glowing nighttime house windows, nocturnal firefly intensity, and winter snow-cap tinting.
 * - Provides a zero-allocation in-place evaluator for 60fps Three.js `useFrame` loops.
 * - Preserves `schemaVersion: 2` (no save schema mutation).
 */

export type NativeArchStyleId =
  | 'imperial_capital'
  | 'desert_sandstone'
  | 'forest_timber'
  | 'nordic_frost'
  | 'volcanic_obsidian'
  | 'celestial_jade'
  | 'oceanic_coral'
  | 'steppe_nomad'
  | 'mountain_citadel'
  | 'arcane_crystal'
  | 'persian_turquoise';

export interface ArchitecturalStylePalette {
  styleId: NativeArchStyleId;
  labelFa: string;
  wallHex: string;
  roofHex: string;
  accentHex: string;
  windowGlowHex: string;
  trimHex: string;
  townHallGlbPath: string;
  houseGlbPath: string;
}

export type AtmosphereDayPhase = 'day' | 'sunset' | 'night';

export interface NightSunsetSnowAtmosphere {
  phase: AtmosphereDayPhase;
  skyTintHex: string;
  sunColorHex: string;
  sunIntensity: number;
  ambientColorHex: string;
  ambientIntensity: number;
  windowEmissiveIntensity: number;
  snowRoofBlend01: number;
  fireflyIntensity01: number;
}

/**
 * Mutable numeric scratch struct for 100% zero-allocation updates inside Three.js `useFrame`.
 * RGB channels are normalized to `[0, 1]` so `THREE.Color.setRGB(r, g, b)` allocates nothing.
 */
export interface AtmosphereLightingScratch {
  phaseCode: 0 | 1 | 2; // 0 = day, 1 = sunset, 2 = night
  skyR: number;
  skyG: number;
  skyB: number;
  sunR: number;
  sunG: number;
  sunB: number;
  sunIntensity: number;
  ambientR: number;
  ambientG: number;
  ambientB: number;
  ambientIntensity: number;
  windowEmissiveIntensity: number;
  snowRoofBlend01: number;
  fireflyIntensity01: number;
  sunsetWeight01: number;
  nightWeight01: number;
}

export const NATIVE_ARCH_STYLE_IDS: readonly NativeArchStyleId[] = [
  'imperial_capital',
  'desert_sandstone',
  'forest_timber',
  'nordic_frost',
  'volcanic_obsidian',
  'celestial_jade',
  'oceanic_coral',
  'steppe_nomad',
  'mountain_citadel',
  'arcane_crystal',
  'persian_turquoise',
] as const;

function buildPalette(
  styleId: NativeArchStyleId,
  labelFa: string,
  wallHex: string,
  roofHex: string,
  accentHex: string,
  windowGlowHex: string,
  trimHex: string,
): ArchitecturalStylePalette {
  return Object.freeze({
    styleId,
    labelFa,
    wallHex,
    roofHex,
    accentHex,
    windowGlowHex,
    trimHex,
    townHallGlbPath: `/models/styles/${styleId}_townhall.glb`,
    houseGlbPath: `/models/styles/${styleId}_house.glb`,
  });
}

export const NATIVE_ARCH_STYLE_PALETTES: Readonly<
  Record<NativeArchStyleId, ArchitecturalStylePalette>
> = Object.freeze({
  imperial_capital: buildPalette(
    'imperial_capital',
    'پایتخت امپراتوری',
    '#e8dfc9',
    '#355070',
    '#eab308',
    '#ffbe55',
    '#5c4028',
  ),
  desert_sandstone: buildPalette(
    'desert_sandstone',
    'ماسه و کویر',
    '#e6c896',
    '#b85d3b',
    '#f59e0b',
    '#ffaa44',
    '#6b4423',
  ),
  forest_timber: buildPalette(
    'forest_timber',
    'چوبستان جنگلی',
    '#dfd7c3',
    '#2f6b48',
    '#4ade80',
    '#ffd06b',
    '#4b3621',
  ),
  nordic_frost: buildPalette(
    'nordic_frost',
    'دژ یخ‌بندان شمالی',
    '#d6e4f0',
    '#3b6998',
    '#7dd3fc',
    '#ffba66',
    '#475569',
  ),
  volcanic_obsidian: buildPalette(
    'volcanic_obsidian',
    'آتشفشانی ابسیدین',
    '#4a434c',
    '#6d2c28',
    '#f97316',
    '#ff6b2b',
    '#29232b',
  ),
  celestial_jade: buildPalette(
    'celestial_jade',
    'یشم آسمانی',
    '#ecebe4',
    '#1f8a70',
    '#fbbf24',
    '#ffd873',
    '#6b2737',
  ),
  oceanic_coral: buildPalette(
    'oceanic_coral',
    'مرجان اقیانوسی',
    '#d9ecee',
    '#1a6f82',
    '#fb7185',
    '#ffca7a',
    '#3c5b6b',
  ),
  steppe_nomad: buildPalette(
    'steppe_nomad',
    'کوچ‌نشین دشت',
    '#dfd0b8',
    '#9e472a',
    '#d97706',
    '#ffb347',
    '#5e432c',
  ),
  mountain_citadel: buildPalette(
    'mountain_citadel',
    'ارگ کوهستان',
    '#c9ced6',
    '#3f4b5b',
    '#ca8a04',
    '#ffc05c',
    '#47505c',
  ),
  arcane_crystal: buildPalette(
    'arcane_crystal',
    'کریستال جادویی',
    '#dcd8f2',
    '#5b3e96',
    '#60a5fa',
    '#f7c96e',
    '#43386b',
  ),
  persian_turquoise: buildPalette(
    'persian_turquoise',
    'فیروزه‌ای ایرانی',
    '#e5cfa8',
    '#0ea5a8',
    '#eab308',
    '#ffbe55',
    '#614124',
  ),
});

const STYLE_ALIAS_MAP: Readonly<Record<string, NativeArchStyleId>> = {
  imperial_capital: 'imperial_capital',
  architect_citadel: 'imperial_capital',
  medieval_kingdom: 'imperial_capital',
  desert_sandstone: 'desert_sandstone',
  desert_sultanate: 'desert_sandstone',
  forest_timber: 'forest_timber',
  celestial_elf: 'forest_timber',
  bio_hive: 'forest_timber',
  nordic_frost: 'nordic_frost',
  frost_bastion: 'nordic_frost',
  volcanic_obsidian: 'volcanic_obsidian',
  obsidian_forge: 'volcanic_obsidian',
  celestial_jade: 'celestial_jade',
  eastern_jade: 'celestial_jade',
  oceanic_coral: 'oceanic_coral',
  sunken_coral: 'oceanic_coral',
  steppe_nomad: 'steppe_nomad',
  ash_nomad: 'steppe_nomad',
  primal_tribal: 'steppe_nomad',
  mountain_citadel: 'mountain_citadel',
  arcane_crystal: 'arcane_crystal',
  persian_turquoise: 'persian_turquoise',
};

function normalizeToken(value?: string | null): string {
  if (typeof value !== 'string') return '';
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

function matchStyleFromKeywords(token: string): NativeArchStyleId | null {
  if (!token) return null;

  if (STYLE_ALIAS_MAP[token]) {
    return STYLE_ALIAS_MAP[token];
  }

  if (
    token.includes('persian') ||
    token.includes('turquoise') ||
    token.includes('iran') ||
    token.includes('isfahan') ||
    token.includes('فیروزه') ||
    token.includes('ایران') ||
    token.includes('پارسی')
  ) {
    return 'persian_turquoise';
  }

  if (
    token.includes('arcane') ||
    token.includes('crystal') ||
    token.includes('magic') ||
    token.includes('mage') ||
    token.includes('astral') ||
    token.includes('ether') ||
    token.includes('جادو') ||
    token.includes('کریستال')
  ) {
    return 'arcane_crystal';
  }

  if (
    token.includes('volcan') ||
    token.includes('obsidian') ||
    token.includes('lava') ||
    token.includes('magma') ||
    token.includes('inferno') ||
    token.includes('hell') ||
    token.includes('demon') ||
    token.includes('dragon') ||
    token.includes('آتشفشان') ||
    token.includes('گدازه') ||
    token.includes('آتش') ||
    token.includes('ابسیدین')
  ) {
    return 'volcanic_obsidian';
  }

  if (
    token.includes('nordic') ||
    token.includes('norse') ||
    token.includes('frost') ||
    token.includes('arctic') ||
    token.includes('ice') ||
    token.includes('snow') ||
    token.includes('tundra') ||
    token.includes('glacier') ||
    token.includes('یخ') ||
    token.includes('برف') ||
    token.includes('قطب') ||
    token.includes('شمال')
  ) {
    return 'nordic_frost';
  }

  if (
    token.includes('ocean') ||
    token.includes('coral') ||
    token.includes('atlantis') ||
    token.includes('reef') ||
    token.includes('aqua') ||
    token.includes('sunken') ||
    token.includes('sea') ||
    token.includes('merfolk') ||
    token.includes('مرجان') ||
    token.includes('اقیانوس') ||
    token.includes('دریا')
  ) {
    return 'oceanic_coral';
  }

  if (
    token.includes('desert') ||
    token.includes('sand') ||
    token.includes('dune') ||
    token.includes('egypt') ||
    token.includes('sultan') ||
    token.includes('oasis') ||
    token.includes('sahara') ||
    token.includes('صحرا') ||
    token.includes('کویر') ||
    token.includes('شن') ||
    token.includes('مصر')
  ) {
    return 'desert_sandstone';
  }

  if (
    token.includes('jade') ||
    token.includes('celestial') ||
    token.includes('eastern') ||
    token.includes('xian') ||
    token.includes('angel') ||
    token.includes('dao') ||
    token.includes('یشم') ||
    token.includes('آسمانی') ||
    token.includes('شرقی')
  ) {
    return 'celestial_jade';
  }

  if (
    token.includes('mountain') ||
    token.includes('citadel') ||
    token.includes('dwarf') ||
    token.includes('highland') ||
    token.includes('alpine') ||
    token.includes('crag') ||
    token.includes('titan') ||
    token.includes('کوه') ||
    token.includes('دورف') ||
    token.includes('ارگ')
  ) {
    return 'mountain_citadel';
  }

  if (
    token.includes('steppe') ||
    token.includes('nomad') ||
    token.includes('tribal') ||
    token.includes('orc') ||
    token.includes('savanna') ||
    token.includes('ash') ||
    token.includes('کوچ') ||
    token.includes('دشت') ||
    token.includes('قبیله')
  ) {
    return 'steppe_nomad';
  }

  if (
    token.includes('forest') ||
    token.includes('timber') ||
    token.includes('wood') ||
    token.includes('elf') ||
    token.includes('sylvan') ||
    token.includes('jungle') ||
    token.includes('grove') ||
    token.includes('nature') ||
    token.includes('جنگل') ||
    token.includes('چوب') ||
    token.includes('الف')
  ) {
    return 'forest_timber';
  }

  if (
    token.includes('imperial') ||
    token.includes('capital') ||
    token.includes('kingdom') ||
    token.includes('human') ||
    token.includes('temperate') ||
    token.includes('امپراتوری') ||
    token.includes('پایتخت')
  ) {
    return 'imperial_capital';
  }

  return null;
}

/**
 * Deterministic resolver mapping explicit `styleId`, `raceId`, or `biome`
 * to one of the 11 native architectural style palettes.
 */
export function resolveArchitecturalStylePalette(params: {
  biome?: string | null;
  raceId?: string | null;
  styleId?: string | null;
}): ArchitecturalStylePalette {
  const safeParams = params ?? {};

  const explicitToken = normalizeToken(safeParams.styleId);
  const explicitMatch = matchStyleFromKeywords(explicitToken);
  if (explicitMatch) {
    return NATIVE_ARCH_STYLE_PALETTES[explicitMatch];
  }

  const raceToken = normalizeToken(safeParams.raceId);
  const raceMatch = matchStyleFromKeywords(raceToken);
  if (raceMatch) {
    return NATIVE_ARCH_STYLE_PALETTES[raceMatch];
  }

  const biomeToken = normalizeToken(safeParams.biome);
  const biomeMatch = matchStyleFromKeywords(biomeToken);
  if (biomeMatch) {
    return NATIVE_ARCH_STYLE_PALETTES[biomeMatch];
  }

  return NATIVE_ARCH_STYLE_PALETTES.imperial_capital;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value <= 0 ? 0 : value >= 1 ? 1 : value;
}

function smoothstep01(edge0: number, edge1: number, x: number): number {
  if (!Number.isFinite(x) || !Number.isFinite(edge0) || !Number.isFinite(edge1)) return 0;
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerpNum(a: number, b: number, t: number): number {
  const safeT = clamp01(t);
  return a + (b - a) * safeT;
}

function parseHexChannel(hex: string, offset: number, fallback: number): number {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  if (clean.length !== 6) return fallback;
  const parsed = Number.parseInt(clean.slice(offset, offset + 2), 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function channelToHex(value01: number): string {
  const byte = Math.max(0, Math.min(255, Math.round(clamp01(value01) * 255)));
  return byte.toString(16).padStart(2, '0');
}

function rgb01ToHex(r: number, g: number, b: number): string {
  return `#${channelToHex(r)}${channelToHex(g)}${channelToHex(b)}`;
}

/**
 * Pure, finite-guarded sRGB hex color blender (useful for winter snow-cap roof tinting).
 */
export function blendHexColors(hexA: string, hexB: string, t: number): string {
  const safeA = typeof hexA === 'string' ? hexA : '#ffffff';
  const safeB = typeof hexB === 'string' ? hexB : '#ffffff';
  const weight = clamp01(t);
  const rA = parseHexChannel(safeA, 0, 255) / 255;
  const gA = parseHexChannel(safeA, 2, 255) / 255;
  const bA = parseHexChannel(safeA, 4, 255) / 255;
  const rB = parseHexChannel(safeB, 0, 255) / 255;
  const gB = parseHexChannel(safeB, 2, 255) / 255;
  const bB = parseHexChannel(safeB, 4, 255) / 255;
  return rgb01ToHex(
    lerpNum(rA, rB, weight),
    lerpNum(gA, gB, weight),
    lerpNum(bA, bB, weight),
  );
}

// Pre-normalized RGB anchor constants (zero runtime allocations in `useFrame`)
const SKY_DAY_R = 0x8e / 255;
const SKY_DAY_G = 0xc5 / 255;
const SKY_DAY_B = 0xfc / 255;

const SKY_DAY_WINTER_R = 0xb9 / 255;
const SKY_DAY_WINTER_G = 0xd7 / 255;
const SKY_DAY_WINTER_B = 0xee / 255;

const SKY_DAY_AUTUMN_R = 0xc4 / 255;
const SKY_DAY_AUTUMN_G = 0xd0 / 255;
const SKY_DAY_AUTUMN_B = 0xe2 / 255;

const SKY_SUNSET_R = 0xee / 255;
const SKY_SUNSET_G = 0x7e / 255;
const SKY_SUNSET_B = 0x86 / 255; // Pink/amber sunset glow

const SKY_NIGHT_R = 0x0b / 255;
const SKY_NIGHT_G = 0x16 / 255;
const SKY_NIGHT_B = 0x33 / 255; // Deep midnight blue

const SKY_NIGHT_WINTER_R = 0x11 / 255;
const SKY_NIGHT_WINTER_G = 0x22 / 255;
const SKY_NIGHT_WINTER_B = 0x48 / 255; // Crisp snowy moonlit sapphire

const SUN_DAY_R = 0xff / 255;
const SUN_DAY_G = 0xf1 / 255;
const SUN_DAY_B = 0xd0 / 255;

const SUN_DAY_WINTER_R = 0xe6 / 255;
const SUN_DAY_WINTER_G = 0xf2 / 255;
const SUN_DAY_WINTER_B = 0xff / 255;

const SUN_SUNSET_R = 0xff / 255;
const SUN_SUNSET_G = 0x8c / 255;
const SUN_SUNSET_B = 0x5a / 255; // Warm amber-pink sunset light

const SUN_NIGHT_R = 0x8f / 255;
const SUN_NIGHT_G = 0xb8 / 255;
const SUN_NIGHT_B = 0xf5 / 255; // Silvery-blue moonlight

const SUN_NIGHT_WINTER_R = 0xb4 / 255;
const SUN_NIGHT_WINTER_G = 0xd4 / 255;
const SUN_NIGHT_WINTER_B = 0xff / 255;

const AMB_DAY_R = 0xb7 / 255;
const AMB_DAY_G = 0xd9 / 255;
const AMB_DAY_B = 0xff / 255;

const AMB_DAY_WINTER_R = 0xd8 / 255;
const AMB_DAY_WINTER_G = 0xec / 255;
const AMB_DAY_WINTER_B = 0xff / 255;

const AMB_SUNSET_R = 0xf4 / 255;
const AMB_SUNSET_G = 0x9f / 255;
const AMB_SUNSET_B = 0x8e / 255;

const AMB_NIGHT_R = 0x23 / 255;
const AMB_NIGHT_G = 0x37 / 255;
const AMB_NIGHT_B = 0x63 / 255;

const AMB_NIGHT_WINTER_R = 0x36 / 255;
const AMB_NIGHT_WINTER_G = 0x52 / 255;
const AMB_NIGHT_WINTER_B = 0x85 / 255;

export function createAtmosphereLightingScratch(): AtmosphereLightingScratch {
  return {
    phaseCode: 0,
    skyR: SKY_DAY_R,
    skyG: SKY_DAY_G,
    skyB: SKY_DAY_B,
    sunR: SUN_DAY_R,
    sunG: SUN_DAY_G,
    sunB: SUN_DAY_B,
    sunIntensity: 2.05,
    ambientR: AMB_DAY_R,
    ambientG: AMB_DAY_G,
    ambientB: AMB_DAY_B,
    ambientIntensity: 0.88,
    windowEmissiveIntensity: 0.08,
    snowRoofBlend01: 0,
    fireflyIntensity01: 0,
    sunsetWeight01: 0,
    nightWeight01: 0,
  };
}

function resolveSeasonFlags(season?: string): 0 | 1 | 2 {
  // 0 = spring/summer, 1 = autumn, 2 = winter
  if (typeof season !== 'string') return 0;
  const s = season.trim().toLowerCase();
  if (s === 'winter' || s === 'زمستان') return 2;
  if (s === 'autumn' || s === 'fall' || s === 'پاییز') return 1;
  return 0;
}

/**
 * Zero-allocation atmosphere lighting evaluator for Three.js `useFrame` loops.
 * Writes normalized RGB channels and scalar lighting curves directly into `out`.
 */
export function evaluateAtmosphereLightingInPlace(
  out: AtmosphereLightingScratch,
  timeOfDay01?: number,
  season?: string,
): AtmosphereLightingScratch {
  const rawT =
    typeof timeOfDay01 === 'number' && Number.isFinite(timeOfDay01) ? timeOfDay01 : 0.5;
  const t = ((rawT % 1) + 1) % 1;
  const seasonFlag = resolveSeasonFlags(season);
  const isWinter = seasonFlag === 2;
  const isAutumn = seasonFlag === 1;

  // Smooth twilight bells peaking at dusk (0.75 = 18:00) and gentle dawn (0.24 = ~05:45)
  const duskBell = Math.exp(-Math.pow((t - 0.75) / 0.068, 2));
  const dawnBell = Math.exp(-Math.pow((t - 0.245) / 0.055, 2)) * 0.78;
  const sunsetWeight = clamp01(duskBell + dawnBell);

  // Smooth night mask: 0 during day, smoothly ramps through dusk (0.68 -> 0.84) and dawn (0.17 -> 0.30)
  let nightWeight = 0;
  if (t >= 0.68 && t < 0.84) {
    nightWeight = smoothstep01(0.68, 0.84, t);
  } else if (t >= 0.84 || t < 0.17) {
    nightWeight = 1;
  } else if (t >= 0.17 && t < 0.3) {
    nightWeight = 1 - smoothstep01(0.17, 0.3, t);
  }

  // Phase classification: day [0.29..0.67), sunset [0.67..0.83) or [0.19..0.29), night otherwise
  let phaseCode: 0 | 1 | 2 = 0;
  if (t >= 0.29 && t < 0.67) {
    phaseCode = 0;
  } else if ((t >= 0.67 && t < 0.83) || (t >= 0.19 && t < 0.29)) {
    phaseCode = 1;
  } else {
    phaseCode = 2;
  }

  const daySkyR = isWinter ? SKY_DAY_WINTER_R : isAutumn ? SKY_DAY_AUTUMN_R : SKY_DAY_R;
  const daySkyG = isWinter ? SKY_DAY_WINTER_G : isAutumn ? SKY_DAY_AUTUMN_G : SKY_DAY_G;
  const daySkyB = isWinter ? SKY_DAY_WINTER_B : isAutumn ? SKY_DAY_AUTUMN_B : SKY_DAY_B;

  const nightSkyR = isWinter ? SKY_NIGHT_WINTER_R : SKY_NIGHT_R;
  const nightSkyG = isWinter ? SKY_NIGHT_WINTER_G : SKY_NIGHT_G;
  const nightSkyB = isWinter ? SKY_NIGHT_WINTER_B : SKY_NIGHT_B;

  const baseSkyR = lerpNum(daySkyR, nightSkyR, nightWeight);
  const baseSkyG = lerpNum(daySkyG, nightSkyG, nightWeight);
  const baseSkyB = lerpNum(daySkyB, nightSkyB, nightWeight);

  out.skyR = lerpNum(baseSkyR, SKY_SUNSET_R, sunsetWeight * 0.82);
  out.skyG = lerpNum(baseSkyG, SKY_SUNSET_G, sunsetWeight * 0.82);
  out.skyB = lerpNum(baseSkyB, SKY_SUNSET_B, sunsetWeight * 0.82);

  const daySunR = isWinter ? SUN_DAY_WINTER_R : SUN_DAY_R;
  const daySunG = isWinter ? SUN_DAY_WINTER_G : SUN_DAY_G;
  const daySunB = isWinter ? SUN_DAY_WINTER_B : SUN_DAY_B;

  const nightSunR = isWinter ? SUN_NIGHT_WINTER_R : SUN_NIGHT_R;
  const nightSunG = isWinter ? SUN_NIGHT_WINTER_G : SUN_NIGHT_G;
  const nightSunB = isWinter ? SUN_NIGHT_WINTER_B : SUN_NIGHT_B;

  const baseSunR = lerpNum(daySunR, nightSunR, nightWeight);
  const baseSunG = lerpNum(daySunG, nightSunG, nightWeight);
  const baseSunB = lerpNum(daySunB, nightSunB, nightWeight);

  out.sunR = lerpNum(baseSunR, SUN_SUNSET_R, sunsetWeight * 0.85);
  out.sunG = lerpNum(baseSunG, SUN_SUNSET_G, sunsetWeight * 0.85);
  out.sunB = lerpNum(baseSunB, SUN_SUNSET_B, sunsetWeight * 0.85);

  const dayAmbR = isWinter ? AMB_DAY_WINTER_R : AMB_DAY_R;
  const dayAmbG = isWinter ? AMB_DAY_WINTER_G : AMB_DAY_G;
  const dayAmbB = isWinter ? AMB_DAY_WINTER_B : AMB_DAY_B;

  const nightAmbR = isWinter ? AMB_NIGHT_WINTER_R : AMB_NIGHT_R;
  const nightAmbG = isWinter ? AMB_NIGHT_WINTER_G : AMB_NIGHT_G;
  const nightAmbB = isWinter ? AMB_NIGHT_WINTER_B : AMB_NIGHT_B;

  const baseAmbR = lerpNum(dayAmbR, nightAmbR, nightWeight);
  const baseAmbG = lerpNum(dayAmbG, nightAmbG, nightWeight);
  const baseAmbB = lerpNum(dayAmbB, nightAmbB, nightWeight);

  out.ambientR = lerpNum(baseAmbR, AMB_SUNSET_R, sunsetWeight * 0.72);
  out.ambientG = lerpNum(baseAmbG, AMB_SUNSET_G, sunsetWeight * 0.72);
  out.ambientB = lerpNum(baseAmbB, AMB_SUNSET_B, sunsetWeight * 0.72);

  // Intensities: warm bright day -> rich sunset -> crisp moonlit night (brighter bounce in winter snow)
  const noonPeak = Math.max(0, Math.sin(((t - 0.25) / 0.5) * Math.PI));
  const daySunIntensity = (isWinter ? 1.82 : 2.02) + noonPeak * 0.26;
  const nightSunIntensity = isWinter ? 0.74 : 0.6;
  const baseSunIntensity = lerpNum(daySunIntensity, nightSunIntensity, nightWeight);
  out.sunIntensity = lerpNum(baseSunIntensity, isWinter ? 1.32 : 1.44, sunsetWeight * 0.55);

  const dayAmbientIntensity = isWinter ? 0.94 : 0.88;
  const nightAmbientIntensity = isWinter ? 0.48 : 0.36;
  const baseAmbientIntensity = lerpNum(dayAmbientIntensity, nightAmbientIntensity, nightWeight);
  out.ambientIntensity = lerpNum(baseAmbientIntensity, 0.68, sunsetWeight * 0.45);

  // Warm orange/amber house windows light up gently at dusk and glow warmly at night
  const windowCurve = clamp01(nightWeight * 0.92 + sunsetWeight * 0.48);
  out.windowEmissiveIntensity =
    0.06 + windowCurve * (isWinter ? 2.18 : 1.98);

  // Winter snow cap on roofs
  out.snowRoofBlend01 = isWinter ? clamp01(0.68 + nightWeight * 0.08) : 0;

  // Soft nighttime energy fireflies (off during full daylight, active at dusk/night)
  const rawFirefly = clamp01(smoothstep01(0.18, 0.82, nightWeight) + duskBell * 0.32);
  out.fireflyIntensity01 = clamp01(rawFirefly * (isWinter ? 0.72 : 1.0));

  out.phaseCode = phaseCode;
  out.sunsetWeight01 = sunsetWeight;
  out.nightWeight01 = nightWeight;
  return out;
}

const _pureEvalScratch = createAtmosphereLightingScratch();

function round4(value: number): number {
  return Number.isFinite(value) ? Math.round(value * 10000) / 10000 : 0;
}

/**
 * Pure, finite-guarded atmosphere evaluator returning lighting colors, intensities,
 * nighttime window emissive glow, winter roof snow blend, and nocturnal firefly intensity.
 */
export function evaluateNightSunsetSnowAtmosphere(params: {
  timeOfDay01?: number;
  season?: 'spring' | 'summer' | 'autumn' | 'winter' | string;
}): NightSunsetSnowAtmosphere {
  const safeParams = params ?? {};
  const s = evaluateAtmosphereLightingInPlace(
    _pureEvalScratch,
    safeParams.timeOfDay01,
    safeParams.season,
  );

  const phase: AtmosphereDayPhase =
    s.phaseCode === 0 ? 'day' : s.phaseCode === 1 ? 'sunset' : 'night';

  return {
    phase,
    skyTintHex: rgb01ToHex(s.skyR, s.skyG, s.skyB),
    sunColorHex: rgb01ToHex(s.sunR, s.sunG, s.sunB),
    sunIntensity: round4(s.sunIntensity),
    ambientColorHex: rgb01ToHex(s.ambientR, s.ambientG, s.ambientB),
    ambientIntensity: round4(s.ambientIntensity),
    windowEmissiveIntensity: round4(s.windowEmissiveIntensity),
    snowRoofBlend01: round4(s.snowRoofBlend01),
    fireflyIntensity01: round4(s.fireflyIntensity01),
  };
}
