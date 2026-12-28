import { ALL_RACES, type RaceDataItem } from '../data/raceData';
import { ALL_SEEDS, type SeedDataItem } from '../data/seedData';
import { resolveSeedBranchTheme } from './creationMenuVisualCatalog';
import {
  resolveRaceVisualProfile,
  type RaceVisualArchetypeId,
} from './raceArchetypeVisuals';

export interface CreationPlanetPreviewTheme {
  seedKey: string;
  surfaceHex: string;
  atmosphereHex: string;
  cloudHex: string;
  ringHex: string | null;
  rotationSpeed: number;
  atmosphereIntensity: number;
  labelFa: string;
}

export interface ResolveCreationPlanetPreviewThemeParams {
  selectedSeedId?: string | null;
  selectedRaceId?: string | null;
}

interface BranchPreviewPreset {
  surfaceHex: string;
  atmosphereHex: string;
  cloudHex: string;
  ringHex: string | null;
  rotationSpeed: number;
  atmosphereIntensity: number;
  labelFa: string;
}

interface RacePreviewModifier {
  tintHex: string;
  cloudTintHex: string;
  rotationDelta: number;
  intensityDelta: number;
  ringFallbackHex: string | null;
}

const DEFAULT_SURFACE_HEX = '#1E293B';
const DEFAULT_ATMOSPHERE_HEX = '#6366F1';
const DEFAULT_CLOUD_HEX = '#CBD5E1';

const BRANCH_PREVIEW_PRESETS: Readonly<Record<string, BranchPreviewPreset>> = {
  scifi: {
    surfaceHex: '#0F2E4D',
    atmosphereHex: '#22D3EE',
    cloudHex: '#BAE6FD',
    ringHex: '#7DD3FC',
    rotationSpeed: 0.22,
    atmosphereIntensity: 1.05,
    labelFa: 'سیاره مداری و فناورانه',
  },
  fantasy: {
    surfaceHex: '#331A5C',
    atmosphereHex: '#C084FC',
    cloudHex: '#E9D5FF',
    ringHex: null,
    rotationSpeed: 0.16,
    atmosphereIntensity: 1.0,
    labelFa: 'اقلیم آرکین و جادویی',
  },
  cosmic: {
    surfaceHex: '#18143B',
    atmosphereHex: '#818CF8',
    cloudHex: '#C7D2FE',
    ringHex: '#A5B4FC',
    rotationSpeed: 0.2,
    atmosphereIntensity: 1.15,
    labelFa: 'سپهر کیهانی و کوانتومی',
  },
  mythic: {
    surfaceHex: '#4E1D08',
    atmosphereHex: '#FB923C',
    cloudHex: '#FDE68A',
    ringHex: '#FCD34D',
    rotationSpeed: 0.18,
    atmosphereIntensity: 1.1,
    labelFa: 'عرصه اساطیری و خورشیدی',
  },
  nature: {
    surfaceHex: '#0F4432',
    atmosphereHex: '#34D399',
    cloudHex: '#D1FAE5',
    ringHex: null,
    rotationSpeed: 0.14,
    atmosphereIntensity: 0.92,
    labelFa: 'جهان زنده و زیست‌سپهر',
  },
  mechanical: {
    surfaceHex: '#332823',
    atmosphereHex: '#F97316',
    cloudHex: '#D6D3D1',
    ringHex: null,
    rotationSpeed: 0.25,
    atmosphereIntensity: 0.88,
    labelFa: 'کوره مکانیکی و صنعتی',
  },
};

const RACE_PREVIEW_MODIFIERS: Readonly<Record<RaceVisualArchetypeId, RacePreviewModifier>> = {
  humanoid: {
    tintHex: '#38BDF8',
    cloudTintHex: '#E2E8F0',
    rotationDelta: 0.0,
    intensityDelta: 0.0,
    ringFallbackHex: null,
  },
  elven_celestial: {
    tintHex: '#FDE68A',
    cloudTintHex: '#FEF3C7',
    rotationDelta: -0.02,
    intensityDelta: 0.1,
    ringFallbackHex: '#FDE68A',
  },
  dwarven_heavy: {
    tintHex: '#EA580C',
    cloudTintHex: '#E7E5E4',
    rotationDelta: -0.03,
    intensityDelta: -0.04,
    ringFallbackHex: null,
  },
  quadruped_beast: {
    tintHex: '#EF4444',
    cloudTintHex: '#FED7AA',
    rotationDelta: 0.04,
    intensityDelta: 0.06,
    ringFallbackHex: null,
  },
  elemental_spirit: {
    tintHex: '#22D3EE',
    cloudTintHex: '#CFFAFE',
    rotationDelta: 0.05,
    intensityDelta: 0.16,
    ringFallbackHex: '#67E8F9',
  },
  insectoid_chitin: {
    tintHex: '#84CC16',
    cloudTintHex: '#ECFCCB',
    rotationDelta: 0.03,
    intensityDelta: 0.02,
    ringFallbackHex: null,
  },
};

const LEGACY_SEED_LABELS_FA: Readonly<Record<string, { labelFa: string; categoryHint: string; surfaceHex: string; atmosphereHex: string }>> = {
  magic: {
    labelFa: 'بذر جادو',
    categoryHint: 'فانتزی',
    surfaceHex: '#3B1D6E',
    atmosphereHex: '#C084FC',
  },
  science: {
    labelFa: 'بذر علمی',
    categoryHint: 'علمی-تخیلی',
    surfaceHex: '#0C3559',
    atmosphereHex: '#06B6D4',
  },
  mystic: {
    labelFa: 'بذر عرفانی',
    categoryHint: 'انتزاعی و فلسفی',
    surfaceHex: '#0F3D3E',
    atmosphereHex: '#2DD4BF',
  },
  mythic: {
    labelFa: 'بذر اسطوره‌ای',
    categoryHint: 'اساطیری',
    surfaceHex: '#5C220A',
    atmosphereHex: '#F59E0B',
  },
  steampunk: {
    labelFa: 'بذر استیمپانک',
    categoryHint: 'سایبرنتیک و صنعتی',
    surfaceHex: '#3E2B1F',
    atmosphereHex: '#EA580C',
  },
  cyberpunk: {
    labelFa: 'بذر سایبرپانک',
    categoryHint: 'علمی-تخیلی',
    surfaceHex: '#1A133B',
    atmosphereHex: '#EC4899',
  },
  norse: {
    labelFa: 'بذر نورس',
    categoryHint: 'اساطیری',
    surfaceHex: '#153448',
    atmosphereHex: '#7DD3FC',
  },
  egyptian: {
    labelFa: 'بذر خورشید کهن',
    categoryHint: 'باستانی و تاریخی',
    surfaceHex: '#5B3A12',
    atmosphereHex: '#FBBF24',
  },
  cthulhu: {
    labelFa: 'بذر ژرفای کیهان',
    categoryHint: 'ترسناک و گوتیک',
    surfaceHex: '#0D2B27',
    atmosphereHex: '#14B8A6',
  },
  atlantis: {
    labelFa: 'بذر آتلانتیس',
    categoryHint: 'طبیعت و کیهانی',
    surfaceHex: '#0A3B5C',
    atmosphereHex: '#38BDF8',
  },
  apocalyptic: {
    labelFa: 'بذر آخرالزمان',
    categoryHint: 'آخرالزمانی و تاریک',
    surfaceHex: '#3B1815',
    atmosphereHex: '#EF4444',
  },
  dreams: {
    labelFa: 'بذر رؤیاها',
    categoryHint: 'عاشقانه و رویایی',
    surfaceHex: '#3B1D5E',
    atmosphereHex: '#F472B6',
  },
  celestial: {
    labelFa: 'بذر آسمانی',
    categoryHint: 'کیهانی',
    surfaceHex: '#1C2252',
    atmosphereHex: '#FDE047',
  },
  shadow: {
    labelFa: 'بذر سایه',
    categoryHint: 'تاریک',
    surfaceHex: '#1A1629',
    atmosphereHex: '#9333EA',
  },
  random: {
    labelFa: 'بذر سرنوشت تصادفی',
    categoryHint: 'کیهانی',
    surfaceHex: '#1E1B4B',
    atmosphereHex: '#A78BFA',
  },
};

const SEED_BY_ID: ReadonlyMap<string, SeedDataItem> = new Map(
  ALL_SEEDS.map((seed) => [seed.id.toLowerCase(), seed])
);

const RACE_BY_ID: ReadonlyMap<string, RaceDataItem> = new Map(
  ALL_RACES.map((race) => [race.id.toLowerCase(), race])
);

function safeFinite(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  const safeMin = safeFinite(min, 0);
  const safeMax = safeFinite(max, 1);
  const lo = Math.min(safeMin, safeMax);
  const hi = Math.max(safeMin, safeMax);
  const safeVal = safeFinite(value, safeFinite(fallback, lo));
  return Math.max(lo, Math.min(hi, safeVal));
}

function normalizeKey(raw?: string | null): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().toLowerCase();
}

function stableHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const unsigned = hash >>> 0;
  return Number.isFinite(unsigned) ? unsigned : 0;
}

function isValidHex6(hex: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(hex);
}

function sanitizeHex(hex: string | null | undefined, fallback: string): string {
  if (typeof hex === 'string') {
    const trimmed = hex.trim();
    if (isValidHex6(trimmed)) {
      return trimmed.toUpperCase();
    }
  }
  return isValidHex6(fallback) ? fallback.toUpperCase() : DEFAULT_SURFACE_HEX;
}

function hexToRgb(hex: string, fallback: string): [number, number, number] {
  const valid = sanitizeHex(hex, fallback);
  const r = Number.parseInt(valid.slice(1, 3), 16);
  const g = Number.parseInt(valid.slice(3, 5), 16);
  const b = Number.parseInt(valid.slice(5, 7), 16);
  return [
    clampFinite(r, 0, 255, 30),
    clampFinite(g, 0, 255, 41),
    clampFinite(b, 0, 255, 59),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toByte = (n: number): string =>
    Math.round(clampFinite(n, 0, 255, 0))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

function blendHex(hexA: string, hexB: string, weightB: number, fallback: string): string {
  const t = clampFinite(weightB, 0, 1, 0.5);
  const [r1, g1, b1] = hexToRgb(hexA, fallback);
  const [r2, g2, b2] = hexToRgb(hexB, fallback);
  const r = r1 + (r2 - r1) * t;
  const g = g1 + (g2 - g1) * t;
  const b = b1 + (b2 - b1) * t;
  return rgbToHex(r, g, b);
}

/**
 * Pure, deterministic resolver mapping the active Dao law seed and race
 * into rich 3D planet preview visuals for the creation menu backdrop.
 */
export function resolveCreationPlanetPreviewTheme(
  params: ResolveCreationPlanetPreviewThemeParams = {}
): CreationPlanetPreviewTheme {
  const safeParams = params ?? {};
  const normalizedSeedId = normalizeKey(safeParams.selectedSeedId);
  const normalizedRaceId = normalizeKey(safeParams.selectedRaceId);

  if (
    normalizedSeedId === 'seed_23' ||
    normalizedSeedId.includes('iran') ||
    normalizedSeedId.includes('اهورایی') ||
    normalizedSeedId.includes('ایرانشهر')
  ) {
    return {
      seedKey: 'seed_23',
      surfaceHex: '#0F3D3E',
      atmosphereHex: '#14B8A6',
      cloudHex: '#F8FAFC',
      ringHex: '#06B6D4',
      rotationSpeed: 0.18,
      atmosphereIntensity: 1.25,
      labelFa: 'سیاره ایران‌شهر (قله برفی، دشت سبز، هاله فیروزه‌ای)',
    };
  }

  const matchedSeed = normalizedSeedId ? SEED_BY_ID.get(normalizedSeedId) ?? null : null;
  const matchedLegacy = normalizedSeedId ? LEGACY_SEED_LABELS_FA[normalizedSeedId] ?? null : null;
  const matchedRace = normalizedRaceId ? RACE_BY_ID.get(normalizedRaceId) ?? null : null;

  const branchInput =
    matchedSeed?.category ||
    matchedSeed?.name ||
    matchedLegacy?.categoryHint ||
    normalizedSeedId ||
    'cosmic';
  const branchTheme = resolveSeedBranchTheme(branchInput);
  const preset =
    BRANCH_PREVIEW_PRESETS[branchTheme.branchKey] ?? BRANCH_PREVIEW_PRESETS.cosmic;

  const raceProfile = resolveRaceVisualProfile(matchedRace?.id ?? (normalizedRaceId || undefined));
  const raceMod =
    RACE_PREVIEW_MODIFIERS[raceProfile.archetype] ?? RACE_PREVIEW_MODIFIERS.humanoid;

  const combinedHash = stableHash(`${normalizedSeedId || branchTheme.branchKey}|${normalizedRaceId || 'none'}`);
  const microSpeedVariance = ((combinedHash % 9) - 4) * 0.008;
  const microIntensityVariance = (((combinedHash >>> 4) % 9) - 4) * 0.025;

  // Resolve base seed surface & atmosphere before subtle race harmonization
  let rawSurface = preset.surfaceHex;
  let rawAtmosphere = preset.atmosphereHex;

  if (matchedSeed) {
    rawSurface = blendHex(preset.surfaceHex, matchedSeed.colors.secondary, 0.48, DEFAULT_SURFACE_HEX);
    rawAtmosphere = blendHex(preset.atmosphereHex, matchedSeed.colors.primary, 0.62, DEFAULT_ATMOSPHERE_HEX);
  } else if (matchedLegacy) {
    rawSurface = matchedLegacy.surfaceHex;
    rawAtmosphere = matchedLegacy.atmosphereHex;
  } else if (normalizedSeedId.length > 0) {
    rawSurface = branchTheme.planetSurfaceHex;
    rawAtmosphere = branchTheme.atmosphereHex;
  }

  const hasRaceSelection = normalizedRaceId.length > 0;
  const surfaceHex = hasRaceSelection
    ? blendHex(rawSurface, raceProfile.primaryHex, 0.22, DEFAULT_SURFACE_HEX)
    : sanitizeHex(rawSurface, DEFAULT_SURFACE_HEX);

  const atmosphereHex = hasRaceSelection
    ? blendHex(rawAtmosphere, raceMod.tintHex, 0.28, DEFAULT_ATMOSPHERE_HEX)
    : sanitizeHex(rawAtmosphere, DEFAULT_ATMOSPHERE_HEX);

  const cloudBase = blendHex(preset.cloudHex, atmosphereHex, 0.24, DEFAULT_CLOUD_HEX);
  const cloudHex = hasRaceSelection
    ? blendHex(cloudBase, raceMod.cloudTintHex, 0.32, DEFAULT_CLOUD_HEX)
    : sanitizeHex(cloudBase, DEFAULT_CLOUD_HEX);

  // Optional planetary ring: enabled by ringed branches, ringed seed names, or celestial/elemental races
  const seedRingKeyword =
    Boolean(matchedSeed) &&
    (matchedSeed!.name.includes('حلقه') ||
      matchedSeed!.name.includes('مدار') ||
      matchedSeed!.name.includes('کهکشان') ||
      matchedSeed!.name.includes('دایسون') ||
      matchedSeed!.name.includes('کوانتوم'));

  let ringHex: string | null = null;
  if (preset.ringHex) {
    ringHex = hasRaceSelection
      ? blendHex(preset.ringHex, atmosphereHex, 0.3, preset.ringHex)
      : sanitizeHex(preset.ringHex, DEFAULT_ATMOSPHERE_HEX);
  } else if (seedRingKeyword) {
    ringHex = blendHex(atmosphereHex, '#F8FAFC', 0.3, DEFAULT_ATMOSPHERE_HEX);
  } else if (hasRaceSelection && raceMod.ringFallbackHex) {
    ringHex = blendHex(raceMod.ringFallbackHex, atmosphereHex, 0.35, raceMod.ringFallbackHex);
  }

  const rawRotationSpeed =
    preset.rotationSpeed + (hasRaceSelection ? raceMod.rotationDelta : 0) + microSpeedVariance;
  const rotationSpeed = Number(
    clampFinite(rawRotationSpeed, 0.08, 0.42, 0.18).toFixed(3)
  );

  const rawAtmosphereIntensity =
    preset.atmosphereIntensity +
    (hasRaceSelection ? raceMod.intensityDelta : 0) +
    microIntensityVariance;
  const atmosphereIntensity = Number(
    clampFinite(rawAtmosphereIntensity, 0.55, 1.35, 1.0).toFixed(3)
  );

  const seedTitleFa =
    matchedSeed?.name ?? matchedLegacy?.labelFa ?? preset.labelFa;
  const raceTitleFa = matchedRace?.name ?? (hasRaceSelection ? raceProfile.labelFa : '');

  const labelFa = raceTitleFa
    ? `پیش‌نمایش زنده: ${seedTitleFa} · ${raceTitleFa}`
    : `پیش‌نمایش زنده: ${seedTitleFa}`;

  const seedKey = normalizedSeedId || branchTheme.branchKey || 'cosmic';

  return {
    seedKey,
    surfaceHex: sanitizeHex(surfaceHex, DEFAULT_SURFACE_HEX),
    atmosphereHex: sanitizeHex(atmosphereHex, DEFAULT_ATMOSPHERE_HEX),
    cloudHex: sanitizeHex(cloudHex, DEFAULT_CLOUD_HEX),
    ringHex: ringHex ? sanitizeHex(ringHex, DEFAULT_ATMOSPHERE_HEX) : null,
    rotationSpeed: safeFinite(rotationSpeed, 0.18),
    atmosphereIntensity: safeFinite(atmosphereIntensity, 1.0),
    labelFa,
  };
}
