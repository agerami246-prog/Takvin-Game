export type BiomeZoneId =
  | 'arid_desert'
  | 'coastal_basin'
  | 'frozen_tundra'
  | 'barren_crater';

export type BiomeStateType =
  | 'desert'
  | 'forest'
  | 'ocean'
  | 'tundra'
  | 'lush_plains';

export type WeatherControlMode =
  | 'natural'
  | 'gentle_rain'
  | 'solar_bloom'
  | 'cryo_stabilize';

export type TerraformingProjectType =
  | 'desert_to_forest'
  | 'create_artificial_ocean'
  | 'thaw_tundra'
  | 'green_crater';

export interface PlanetBiomeZone {
  id: BiomeZoneId;
  nameFa: string;
  currentBiome: BiomeStateType;
  fertilityPercent: number;
  waterCoveragePercent: number;
  terraformed: boolean;
}

export interface TerraformingClimateState {
  climateEngineLevel: number;
  globalTemperatureC: number;
  atmosphereOxygenPercent: number;
  waterCoveragePercent: number;
  activeWeatherMode: WeatherControlMode;
  zones: PlanetBiomeZone[];
  completedProjectsCount: number;
}

export interface ClimateHabitabilityReport {
  habitabilityScore: number;
  statusFa: string;
  foodOutputBonusPercent: number;
  energyUpkeepPerYear: number;
}

export interface TerraformingResourcePool {
  energy: number;
  materials: number;
}

export const MAX_CLIMATE_ENGINE_LEVEL = 10;
export const OPTIMAL_TEMPERATURE_C = 22;
export const MIN_TEMPERATURE_C = -60;
export const MAX_TEMPERATURE_C = 80;

const VALID_BIOME_STATES: ReadonlySet<BiomeStateType> = new Set<BiomeStateType>([
  'desert',
  'forest',
  'ocean',
  'tundra',
  'lush_plains',
]);

const VALID_WEATHER_MODES: ReadonlySet<WeatherControlMode> = new Set<WeatherControlMode>([
  'natural',
  'gentle_rain',
  'solar_bloom',
  'cryo_stabilize',
]);

const VALID_PROJECTS: ReadonlySet<TerraformingProjectType> = new Set<TerraformingProjectType>([
  'desert_to_forest',
  'create_artificial_ocean',
  'thaw_tundra',
  'green_crater',
]);

interface ProjectSpec {
  cost: TerraformingResourcePool;
  targetBiome: BiomeStateType;
  zoneFertilityGain: number;
  zoneWaterGain: number;
  planetOxygenGain: number;
  planetWaterGain: number;
  tempNudgeTowardOptimal: number;
  labelFa: string;
}

const PROJECT_SPECS: Record<TerraformingProjectType, ProjectSpec> = {
  desert_to_forest: {
    cost: { energy: 70, materials: 60 },
    targetBiome: 'forest',
    zoneFertilityGain: 55,
    zoneWaterGain: 18,
    planetOxygenGain: 5,
    planetWaterGain: 4,
    tempNudgeTowardOptimal: 1.5,
    labelFa: 'تبدیل به جنگل',
  },
  create_artificial_ocean: {
    cost: { energy: 90, materials: 80 },
    targetBiome: 'ocean',
    zoneFertilityGain: 30,
    zoneWaterGain: 72,
    planetOxygenGain: 3,
    planetWaterGain: 16,
    tempNudgeTowardOptimal: 2,
    labelFa: 'ساخت اقیانوس مصنوعی',
  },
  thaw_tundra: {
    cost: { energy: 65, materials: 55 },
    targetBiome: 'lush_plains',
    zoneFertilityGain: 52,
    zoneWaterGain: 25,
    planetOxygenGain: 4,
    planetWaterGain: 7,
    tempNudgeTowardOptimal: 1.5,
    labelFa: 'ذوب توندرا',
  },
  green_crater: {
    cost: { energy: 75, materials: 70 },
    targetBiome: 'forest',
    zoneFertilityGain: 58,
    zoneWaterGain: 20,
    planetOxygenGain: 6,
    planetWaterGain: 5,
    tempNudgeTowardOptimal: 1,
    labelFa: 'سبزسازی دهانه',
  },
};

const WEATHER_MODE_META: Record<
  WeatherControlMode,
  { nameFa: string; baseUpkeep: number }
> = {
  natural: { nameFa: 'طبیعی', baseUpkeep: 0 },
  gentle_rain: { nameFa: 'باران ملایم', baseUpkeep: 18 },
  solar_bloom: { nameFa: 'تابش زیستزا', baseUpkeep: 20 },
  cryo_stabilize: { nameFa: 'تثبیت دمایی', baseUpkeep: 22 },
};

function safeFinite(val: number, fallback = 0): number {
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

function safeNonNegative(val: number): number {
  const n = safeFinite(val, 0);
  return n < 0 ? 0 : n;
}

function clamp(val: number, min: number, max: number): number {
  const n = safeFinite(val, min);
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

function roundToOneDecimal(val: number): number {
  return Math.round(safeFinite(val, 0) * 10) / 10;
}

function nudgeToward(current: number, target: number, maxStep: number): number {
  const diff = target - current;
  if (Math.abs(diff) <= maxStep) {
    return target;
  }
  return current + Math.sign(diff) * maxStep;
}

function deterministicUnit(seed: number, salt: number): number {
  const safeSeed = Math.floor(safeFinite(seed, 0)) | 0;
  const safeSalt = Math.floor(safeFinite(salt, 0)) | 0;
  let t = (safeSeed + Math.imul(safeSalt, 0x9e3779b1) + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function sanitizeResources(
  resources: TerraformingResourcePool
): TerraformingResourcePool {
  return {
    energy: safeNonNegative(resources?.energy),
    materials: safeNonNegative(resources?.materials),
  };
}

function sanitizeZone(zone: PlanetBiomeZone): PlanetBiomeZone {
  const currentBiome: BiomeStateType = VALID_BIOME_STATES.has(zone?.currentBiome)
    ? zone.currentBiome
    : 'desert';

  return {
    id: zone?.id ?? 'arid_desert',
    nameFa:
      typeof zone?.nameFa === 'string' && zone.nameFa.length > 0
        ? zone.nameFa
        : 'منطقه اقلیمی',
    currentBiome,
    fertilityPercent: Math.round(clamp(zone?.fertilityPercent, 0, 100)),
    waterCoveragePercent: Math.round(clamp(zone?.waterCoveragePercent, 0, 100)),
    terraformed: Boolean(zone?.terraformed),
  };
}

function sanitizeState(
  state: TerraformingClimateState
): TerraformingClimateState {
  const fallback = createInitialTerraformingState();
  const safeLevel = Math.round(
    clamp(Math.floor(safeFinite(state?.climateEngineLevel, 1)), 1, MAX_CLIMATE_ENGINE_LEVEL)
  );
  const safeTemp = roundToOneDecimal(
    clamp(safeFinite(state?.globalTemperatureC, 28), MIN_TEMPERATURE_C, MAX_TEMPERATURE_C)
  );
  const safeOxygen = roundToOneDecimal(
    clamp(safeFinite(state?.atmosphereOxygenPercent, 19), 0, 100)
  );
  const safeWater = roundToOneDecimal(
    clamp(safeFinite(state?.waterCoveragePercent, 28), 0, 100)
  );
  const safeMode: WeatherControlMode = VALID_WEATHER_MODES.has(
    state?.activeWeatherMode
  )
    ? state.activeWeatherMode
    : 'natural';
  const safeZones =
    Array.isArray(state?.zones) && state.zones.length > 0
      ? state.zones.map(sanitizeZone)
      : fallback.zones;
  const safeCompleted = Math.floor(
    safeNonNegative(state?.completedProjectsCount)
  );

  return {
    climateEngineLevel: safeLevel,
    globalTemperatureC: safeTemp,
    atmosphereOxygenPercent: safeOxygen,
    waterCoveragePercent: safeWater,
    activeWeatherMode: safeMode,
    zones: safeZones,
    completedProjectsCount: safeCompleted,
  };
}

export function createInitialTerraformingState(): TerraformingClimateState {
  return {
    climateEngineLevel: 1,
    globalTemperatureC: 28,
    atmosphereOxygenPercent: 19,
    waterCoveragePercent: 28,
    activeWeatherMode: 'natural',
    completedProjectsCount: 0,
    zones: [
      {
        id: 'arid_desert',
        nameFa: 'بیابان سوزان شرق',
        currentBiome: 'desert',
        fertilityPercent: 12,
        waterCoveragePercent: 6,
        terraformed: false,
      },
      {
        id: 'coastal_basin',
        nameFa: 'حوضه خشک ساحلی',
        currentBiome: 'desert',
        fertilityPercent: 18,
        waterCoveragePercent: 14,
        terraformed: false,
      },
      {
        id: 'frozen_tundra',
        nameFa: 'توندرای یخزده شمال',
        currentBiome: 'tundra',
        fertilityPercent: 15,
        waterCoveragePercent: 22,
        terraformed: false,
      },
      {
        id: 'barren_crater',
        nameFa: 'دهانه بایر مرکزی',
        currentBiome: 'desert',
        fertilityPercent: 10,
        waterCoveragePercent: 8,
        terraformed: false,
      },
    ],
  };
}

export function getClimateEngineUpgradeCost(
  level: number
): TerraformingResourcePool {
  const safeLevel = Math.round(
    clamp(Math.floor(safeFinite(level, 1)), 1, MAX_CLIMATE_ENGINE_LEVEL)
  );
  return {
    energy: 60 + safeLevel * 40,
    materials: 50 + safeLevel * 35,
  };
}

export function upgradeClimateEngine(
  state: TerraformingClimateState,
  resources: TerraformingResourcePool
): {
  success: boolean;
  updatedState: TerraformingClimateState;
  updatedResources: TerraformingResourcePool;
  reasonFa: string;
} {
  const safeState = sanitizeState(state);
  const safeResources = sanitizeResources(resources);

  if (safeState.climateEngineLevel >= MAX_CLIMATE_ENGINE_LEVEL) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      reasonFa: 'دستگاه کنترل اقلیم به حداکثر سطح ممکن (۱۰) رسیده است.',
    };
  }

  const cost = getClimateEngineUpgradeCost(safeState.climateEngineLevel);
  if (
    safeResources.energy < cost.energy ||
    safeResources.materials < cost.materials
  ) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      reasonFa: `منابع کافی برای ارتقای دستگاه اقلیم وجود ندارد (نیاز به ${cost.energy} انرژی و ${cost.materials} مصالح).`,
    };
  }

  const nextLevel = safeState.climateEngineLevel + 1;
  const nextTemp = roundToOneDecimal(
    clamp(
      nudgeToward(safeState.globalTemperatureC, OPTIMAL_TEMPERATURE_C, 1.5),
      MIN_TEMPERATURE_C,
      MAX_TEMPERATURE_C
    )
  );
  const nextOxygen = roundToOneDecimal(
    clamp(safeState.atmosphereOxygenPercent + 1, 0, 100)
  );

  return {
    success: true,
    updatedState: {
      ...safeState,
      climateEngineLevel: nextLevel,
      globalTemperatureC: nextTemp,
      atmosphereOxygenPercent: nextOxygen,
    },
    updatedResources: {
      energy: safeResources.energy - cost.energy,
      materials: safeResources.materials - cost.materials,
    },
    reasonFa: `دستگاه کنترل اقلیم به سطح ${nextLevel} ارتقا یافت و تعادل جو بهبود پیدا کرد.`,
  };
}

export function getTerraformingProjectCost(
  project: TerraformingProjectType
): TerraformingResourcePool {
  const spec = PROJECT_SPECS[project];
  if (!spec) {
    return { energy: 70, materials: 60 };
  }
  return {
    energy: spec.cost.energy,
    materials: spec.cost.materials,
  };
}

export function executeTerraformingProject(
  state: TerraformingClimateState,
  zoneId: BiomeZoneId,
  project: TerraformingProjectType,
  resources: TerraformingResourcePool
): {
  success: boolean;
  updatedState: TerraformingClimateState;
  updatedResources: TerraformingResourcePool;
  reasonFa: string;
} {
  const safeState = sanitizeState(state);
  const safeResources = sanitizeResources(resources);

  if (!VALID_PROJECTS.has(project)) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      reasonFa: 'پروژه شکل‌دهی زمین انتخاب‌شده معتبر نیست.',
    };
  }

  const zoneIndex = safeState.zones.findIndex((z) => z.id === zoneId);
  if (zoneIndex === -1) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      reasonFa: 'منطقه اقلیمی مورد نظر یافت نشد.',
    };
  }

  const targetZone = safeState.zones[zoneIndex];
  if (targetZone.terraformed) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      reasonFa: `منطقه «${targetZone.nameFa}» قبلاً ترافرم شده است.`,
    };
  }

  const cost = getTerraformingProjectCost(project);
  if (
    safeResources.energy < cost.energy ||
    safeResources.materials < cost.materials
  ) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      reasonFa: `منابع کافی برای اجرای پروژه وجود ندارد (نیاز به ${cost.energy} انرژی و ${cost.materials} مصالح).`,
    };
  }

  const spec = PROJECT_SPECS[project];
  const updatedZone: PlanetBiomeZone = {
    ...targetZone,
    currentBiome: spec.targetBiome,
    fertilityPercent: Math.round(
      clamp(targetZone.fertilityPercent + spec.zoneFertilityGain, 0, 100)
    ),
    waterCoveragePercent: Math.round(
      clamp(targetZone.waterCoveragePercent + spec.zoneWaterGain, 0, 100)
    ),
    terraformed: true,
  };

  const nextZones = safeState.zones.map((z, idx) =>
    idx === zoneIndex ? updatedZone : z
  );
  const nextWater = roundToOneDecimal(
    clamp(safeState.waterCoveragePercent + spec.planetWaterGain, 0, 100)
  );
  const nextOxygen = roundToOneDecimal(
    clamp(safeState.atmosphereOxygenPercent + spec.planetOxygenGain, 0, 100)
  );
  const nextTemp = roundToOneDecimal(
    clamp(
      nudgeToward(
        safeState.globalTemperatureC,
        OPTIMAL_TEMPERATURE_C,
        spec.tempNudgeTowardOptimal
      ),
      MIN_TEMPERATURE_C,
      MAX_TEMPERATURE_C
    )
  );

  return {
    success: true,
    updatedState: {
      ...safeState,
      globalTemperatureC: nextTemp,
      atmosphereOxygenPercent: nextOxygen,
      waterCoveragePercent: nextWater,
      zones: nextZones,
      completedProjectsCount: safeState.completedProjectsCount + 1,
    },
    updatedResources: {
      energy: safeResources.energy - cost.energy,
      materials: safeResources.materials - cost.materials,
    },
    reasonFa: `پروژه «${spec.labelFa}» در منطقه «${targetZone.nameFa}» با موفقیت اجرا شد.`,
  };
}

export function setWeatherControlMode(
  state: TerraformingClimateState,
  mode: WeatherControlMode
): {
  updatedState: TerraformingClimateState;
  reasonFa: string;
} {
  const safeState = sanitizeState(state);
  const validMode: WeatherControlMode = VALID_WEATHER_MODES.has(mode)
    ? mode
    : safeState.activeWeatherMode;

  const modeLabel = WEATHER_MODE_META[validMode].nameFa;

  return {
    updatedState: {
      ...safeState,
      activeWeatherMode: validMode,
    },
    reasonFa: `حالت کنترل آبوهوای سیاره روی «${modeLabel}» تنظیم شد.`,
  };
}

export function evaluateClimateHabitability(
  state: TerraformingClimateState
): ClimateHabitabilityReport {
  const safeState = sanitizeState(state);

  const tempDelta = Math.abs(
    safeState.globalTemperatureC - OPTIMAL_TEMPERATURE_C
  );
  const tempScore = clamp(35 - tempDelta * 1.1, 0, 35);
  const oxygenScore = clamp((safeState.atmosphereOxygenPercent / 30) * 25, 0, 25);
  const waterScore = clamp((safeState.waterCoveragePercent / 65) * 25, 0, 25);

  const totalZones = Math.max(1, safeState.zones.length);
  const terraformedZones = safeState.zones.filter((z) => z.terraformed).length;
  const terraformedScore = (terraformedZones / totalZones) * 15;

  const habitabilityScore = Math.round(
    clamp(tempScore + oxygenScore + waterScore + terraformedScore, 0, 100)
  );

  let statusFa: string;
  if (habitabilityScore >= 80) {
    statusFa = 'بهشت اقلیمی';
  } else if (habitabilityScore >= 50) {
    statusFa = 'زیستپذیر و پایدار';
  } else {
    statusFa = 'اقلیم ناپایدار';
  }

  const avgFertility =
    safeState.zones.reduce((sum, z) => sum + z.fertilityPercent, 0) / totalZones;
  const foodOutputBonusPercent = Math.max(
    0,
    Math.round((habitabilityScore - 30) * 0.65 + avgFertility * 0.2)
  );

  const baseUpkeep = WEATHER_MODE_META[safeState.activeWeatherMode].baseUpkeep;
  const energyUpkeepPerYear =
    baseUpkeep === 0
      ? 0
      : Math.max(
          5,
          Math.round(baseUpkeep - (safeState.climateEngineLevel - 1) * 1.2)
        );

  return {
    habitabilityScore,
    statusFa,
    foodOutputBonusPercent,
    energyUpkeepPerYear,
  };
}

export function advanceClimateTick(
  state: TerraformingClimateState,
  seed: number
): {
  updatedState: TerraformingClimateState;
  energyUpkeep: number;
  report: ClimateHabitabilityReport;
} {
  const safeState = sanitizeState(state);
  const safeSeed = safeFinite(seed, 0);

  const levelEfficiency = 1 + (safeState.climateEngineLevel - 1) * 0.06;
  const driftDampening = 1 - (safeState.climateEngineLevel - 1) * 0.05;

  const tempDrift =
    (deterministicUnit(safeSeed, 11) * 2 - 1) * 0.6 * driftDampening;
  const oxygenDrift =
    (deterministicUnit(safeSeed, 23) * 2 - 1) * 0.3 * driftDampening;
  const waterDrift =
    (deterministicUnit(safeSeed, 37) * 2 - 1) * 0.4 * driftDampening;

  let nextTemp = safeState.globalTemperatureC;
  let nextOxygen = safeState.atmosphereOxygenPercent + oxygenDrift;
  let nextWater = safeState.waterCoveragePercent + waterDrift;

  switch (safeState.activeWeatherMode) {
    case 'gentle_rain': {
      nextTemp = safeState.globalTemperatureC + tempDrift - 1.4 * levelEfficiency;
      nextWater += 2.2 * levelEfficiency;
      nextOxygen += 0.3;
      break;
    }
    case 'solar_bloom': {
      nextTemp = safeState.globalTemperatureC + tempDrift + 1.4 * levelEfficiency;
      nextOxygen += 1.8 * levelEfficiency;
      nextWater -= 0.3;
      break;
    }
    case 'cryo_stabilize': {
      const pullStep = 2.5 * levelEfficiency;
      const stabilizedTemp = nudgeToward(
        safeState.globalTemperatureC,
        OPTIMAL_TEMPERATURE_C,
        pullStep
      );
      const microDrift = (deterministicUnit(safeSeed, 11) * 2 - 1) * 0.15;
      const candidateTemp = stabilizedTemp + microDrift;
      const initialDist = Math.abs(
        safeState.globalTemperatureC - OPTIMAL_TEMPERATURE_C
      );
      const candidateDist = Math.abs(candidateTemp - OPTIMAL_TEMPERATURE_C);
      nextTemp =
        initialDist > 0.2 && candidateDist >= initialDist
          ? stabilizedTemp
          : candidateTemp;
      break;
    }
    case 'natural':
    default: {
      nextTemp = safeState.globalTemperatureC + tempDrift;
      break;
    }
  }

  const updatedState: TerraformingClimateState = {
    ...safeState,
    globalTemperatureC: roundToOneDecimal(
      clamp(nextTemp, MIN_TEMPERATURE_C, MAX_TEMPERATURE_C)
    ),
    atmosphereOxygenPercent: roundToOneDecimal(clamp(nextOxygen, 0, 100)),
    waterCoveragePercent: roundToOneDecimal(clamp(nextWater, 0, 100)),
  };

  const report = evaluateClimateHabitability(updatedState);

  return {
    updatedState,
    energyUpkeep: report.energyUpkeepPerYear,
    report,
  };
}
