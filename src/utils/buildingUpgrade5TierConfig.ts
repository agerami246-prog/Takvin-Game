export const MAX_BUILDING_LEVEL = 5;

export interface BuildingTierSpec {
  level: 1 | 2 | 3 | 4 | 5;
  tierNameFa: string;
  outputMultiplier: number;
  upgradeGoldCost: number;
  upgradeEnergyCost: number;
  visualHeightScale: number;
  visualFootprintScale: number;
  accentTrimHex: string;
}

const TIER_NAMES_FA: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: 'ابتدایی',
  2: 'توسعه‌یافته',
  3: 'پیشرفته',
  4: 'باشکوه',
  5: 'افسانه‌ای',
};

const OUTPUT_MULTIPLIERS: Record<1 | 2 | 3 | 4 | 5, number> = {
  1: 1.0,
  2: 1.6,
  3: 2.4,
  4: 3.5,
  5: 5.0,
};

const VISUAL_HEIGHT_SCALES: Record<1 | 2 | 3 | 4 | 5, number> = {
  1: 1.0,
  2: 1.12,
  3: 1.24,
  4: 1.36,
  5: 1.48,
};

const VISUAL_FOOTPRINT_SCALES: Record<1 | 2 | 3 | 4 | 5, number> = {
  1: 1.0,
  2: 1.045,
  3: 1.09,
  4: 1.135,
  5: 1.18,
};

const ACCENT_TRIM_HEX: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: '#8B5A2B', // Wood
  2: '#808A9F', // Stone
  3: '#CD7F32', // Bronze
  4: '#C0C8D8', // Silver
  5: '#FFD700', // Gold
};

const BUILDING_COST_WEIGHTS: Record<string, { goldBase: number; energyBase: number }> = {
  house: { goldBase: 80, energyBase: 5 },
  residential: { goldBase: 80, energyBase: 5 },
  farm: { goldBase: 90, energyBase: 6 },
  water_mill: { goldBase: 120, energyBase: 8 },
  watermill: { goldBase: 120, energyBase: 8 },
  bakery: { goldBase: 110, energyBase: 7 },
  market: { goldBase: 130, energyBase: 8 },
  wall: { goldBase: 100, energyBase: 6 },
  blacksmith: { goldBase: 150, energyBase: 10 },
  forge: { goldBase: 150, energyBase: 10 },
  barracks: { goldBase: 160, energyBase: 11 },
  school: { goldBase: 180, energyBase: 12 },
  academy: { goldBase: 180, energyBase: 12 },
  laboratory: { goldBase: 220, energyBase: 15 },
  town_hall: { goldBase: 300, energyBase: 20 },
};

const LEVEL_COST_MULTIPLIERS: Record<1 | 2 | 3 | 4 | 5, number> = {
  1: 1.0,
  2: 1.8,
  3: 3.2,
  4: 5.5,
  5: 9.0,
};

/**
 * Lifts the old 6-plot cap so player cities scale smoothly
 * (18 plots at Lv.1, +12 per city level, up to 200 for megacities).
 */
export function getMaxCityBuildingPlots(cityLevel: number, isMegacity = false): number {
  const safeLevel = Math.max(1, Math.floor(Number.isFinite(cityLevel) ? cityLevel : 1));
  const basePlots = 18 + (safeLevel - 1) * 12;
  const cap = isMegacity ? 200 : 120;
  const megacityBonus = isMegacity ? 36 : 0;
  return Math.min(cap, basePlots + megacityBonus);
}

/**
 * Pure deterministic 5-tier spec lookup for all city building types.
 */
export function getBuildingTierSpec(buildingType: string, level: number): BuildingTierSpec {
  const rawLevel = Number.isFinite(level) ? Math.round(level) : 1;
  const clampedLevel = Math.min(MAX_BUILDING_LEVEL, Math.max(1, rawLevel)) as 1 | 2 | 3 | 4 | 5;

  const normalizedType = (buildingType || '').trim().toLowerCase();
  const weights = BUILDING_COST_WEIGHTS[normalizedType] ?? { goldBase: 120, energyBase: 8 };
  const costMult = LEVEL_COST_MULTIPLIERS[clampedLevel];

  return {
    level: clampedLevel,
    tierNameFa: TIER_NAMES_FA[clampedLevel],
    outputMultiplier: OUTPUT_MULTIPLIERS[clampedLevel],
    upgradeGoldCost: Math.round(weights.goldBase * costMult),
    upgradeEnergyCost: Math.round(weights.energyBase * costMult),
    visualHeightScale: VISUAL_HEIGHT_SCALES[clampedLevel],
    visualFootprintScale: VISUAL_FOOTPRINT_SCALES[clampedLevel],
    accentTrimHex: ACCENT_TRIM_HEX[clampedLevel],
  };
}
