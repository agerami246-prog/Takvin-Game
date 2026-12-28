import type { CityArchStyle, CityModelBuildingKey } from './cityModelKitLoader';
import type { GraphicsQuality } from './graphicsProfile';

export type RivalCityTierLevel = 1 | 2 | 3 | 4 | 5;

export type RivalCityStructureRole =
  | 'town_hall'
  | 'house'
  | 'civic'
  | 'wall_tower'
  | 'landmark'
  | 'tree';

export type RivalCityLodLayer = 'core' | 'district' | 'detail';

export type RivalCityLodBand = 'near' | 'medium' | 'far' | 'culled';

export interface RivalCityGrowthInput {
  cityId?: string;
  gameYear?: number;
  baseGuardPower?: number;
  playerLevel?: number;
  relationStatus?: string;
  seed?: number;
}

export interface RivalCityGrowthState {
  level: RivalCityTierLevel;
  effectiveYear: number;
  growthScore: number;
  growthProgressToNext: number;
  estimatedPopulation: number;
  townHallKey:
    | 'town_hall_lv1'
    | 'town_hall_lv2'
    | 'town_hall_lv3'
    | 'town_hall_lv4'
    | 'town_hall_lv5';
  cityFootprintRadius: number;
  hasPerimeterWalls: boolean;
  isFullFortifiedPerimeter: boolean;
}

export interface RivalCityStructureSlot {
  id: string;
  buildingKey: CityModelBuildingKey;
  role: RivalCityStructureRole;
  lodLayer: RivalCityLodLayer;
  x: number;
  z: number;
  rotationY: number;
  scale: number;
}

export interface RivalCityWallSegment {
  id: string;
  x: number;
  z: number;
  length: number;
  rotationY: number;
  height: number;
}

export interface RivalCityLayoutPlan {
  level: RivalCityTierLevel;
  townHallKey: RivalCityGrowthState['townHallKey'];
  footprintRadius: number;
  structures: RivalCityStructureSlot[];
  wallSegments: RivalCityWallSegment[];
  houseCount: number;
  treeCount: number;
  wallTowerCount: number;
}

export interface RivalCityLodThresholds {
  nearDistSq: number;
  mediumDistSq: number;
  cullDistSq: number;
}

export interface RivalCityLodResult {
  band: RivalCityLodBand;
  showCity: boolean;
  showDistricts: boolean;
  showMinorProps: boolean;
  showCitizens: boolean;
  animateCitizens: boolean;
  animateMotes: boolean;
}

const LEVEL_THRESHOLDS: readonly number[] = [0, 8, 20, 38, 62];

const RIVAL_LOD_THRESHOLDS: Readonly<Record<GraphicsQuality, RivalCityLodThresholds>> = {
  low: {
    nearDistSq: 230 * 230,
    mediumDistSq: 360 * 360,
    cullDistSq: 720 * 720,
  },
  medium: {
    nearDistSq: 320 * 320,
    mediumDistSq: 480 * 480,
    cullDistSq: 920 * 920,
  },
  high: {
    nearDistSq: 400 * 400,
    mediumDistSq: 600 * 600,
    cullDistSq: 1120 * 1120,
  },
};

function sanitizeFinite(value: number | undefined | null, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function deterministicUnit(seed: number): number {
  const v = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return v - Math.floor(v);
}

function hashCityId(cityId?: string): number {
  if (!cityId) return 17;
  let h = 2166136261;
  for (let i = 0; i < cityId.length; i += 1) {
    h ^= cityId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function resolveRelationGrowthMultiplier(relationStatus?: string): number {
  switch ((relationStatus || '').toLowerCase()) {
    case 'allied':
      return 1.15;
    case 'hostile':
      return 1.08;
    case 'peace':
      return 1.05;
    case 'conquered':
      return 0.9;
    default:
      return 1.0;
  }
}

/**
 * Computes a rival/native city's autonomous visual growth tier (1..5) and population
 * from the current game year, base city strength, diplomatic status, and deterministic city seed.
 */
export function computeRivalCityGrowthState(
  input?: RivalCityGrowthInput | null,
): RivalCityGrowthState {
  const safe = input ?? {};
  const safePlayerLevel = Math.max(1, Math.floor(sanitizeFinite(safe.playerLevel, 1)));
  const rawYear =
    typeof safe.gameYear === 'number' && Number.isFinite(safe.gameYear)
      ? safe.gameYear
      : Math.max(1, (safePlayerLevel - 1) * 5 + 1);
  const effectiveYear = Math.max(1, Math.floor(rawYear));
  const safeGuardPower = Math.max(40, sanitizeFinite(safe.baseGuardPower, 120));
  const seed = Math.abs(Math.trunc(sanitizeFinite(safe.seed, hashCityId(safe.cityId))));

  // Small deterministic city growth tempo variation (0.90x .. 1.12x)
  const tempoVariance = 0.9 + deterministicUnit(seed + 13) * 0.22;
  const relationMultiplier = resolveRelationGrowthMultiplier(safe.relationStatus);
  const yearElapsed = Math.max(0, effectiveYear - 1);

  // Stronger ancient settlements begin with a modest head start, while modest frontier villages start at Lv.1
  const guardHeadStart = Math.max(0, Math.min(18, ((safeGuardPower - 100) / 240) * 8));
  const growthScore = yearElapsed * tempoVariance * relationMultiplier + guardHeadStart;

  let level: RivalCityTierLevel = 1;
  if (growthScore >= LEVEL_THRESHOLDS[4]) {
    level = 5;
  } else if (growthScore >= LEVEL_THRESHOLDS[3]) {
    level = 4;
  } else if (growthScore >= LEVEL_THRESHOLDS[2]) {
    level = 3;
  } else if (growthScore >= LEVEL_THRESHOLDS[1]) {
    level = 2;
  }

  let growthProgressToNext = 1;
  if (level < 5) {
    const minScore = LEVEL_THRESHOLDS[level - 1] ?? 0;
    const maxScore = LEVEL_THRESHOLDS[level] ?? 62;
    growthProgressToNext = Math.max(
      0,
      Math.min(1, (growthScore - minScore) / Math.max(1, maxScore - minScore)),
    );
  }

  const basePopByLevel: Readonly<Record<RivalCityTierLevel, number>> = {
    1: 180,
    2: 520,
    3: 1250,
    4: 2600,
    5: 4800,
  };
  const estimatedPopulation = Math.round(
    basePopByLevel[level] +
      safeGuardPower * (1.8 + level * 0.45) +
      yearElapsed * (14 + level * 6),
  );

  const footprintByLevel: Readonly<Record<RivalCityTierLevel, number>> = {
    1: 48,
    2: 60,
    3: 72,
    4: 84,
    5: 94,
  };

  return {
    level,
    effectiveYear,
    growthScore,
    growthProgressToNext,
    estimatedPopulation,
    townHallKey: `town_hall_lv${level}`,
    cityFootprintRadius: footprintByLevel[level],
    hasPerimeterWalls: level >= 3,
    isFullFortifiedPerimeter: level >= 4,
  };
}

/**
 * Generates a deterministic, non-overlapping 3D building and fortification plan for a rival city
 * across Levels 1 to 5 using cityModelKitLoader building keys:
 * - Lv.1: town_hall_lv1 + 4 houses + trees
 * - Lv.2: town_hall_lv2 + 7 houses + market + blacksmith + trees
 * - Lv.3: town_hall_lv3 + 11 houses + market + blacksmith + barracks + partial wall_tower perimeter + trees
 * - Lv.4: town_hall_lv4 + 14 houses + market + blacksmith + barracks + academy + landmark + fortified walls + trees
 * - Lv.5: town_hall_lv5 + 18 houses + expanded residential rings + academy + landmark + fortified walls + trees
 */
export function buildRivalCityLayoutPlan(input: {
  level: RivalCityTierLevel;
  radius?: number;
  seed?: number;
  archStyle?: Exclude<CityArchStyle, 'architect_citadel'>;
}): RivalCityLayoutPlan {
  const safeLevel = Math.max(
    1,
    Math.min(5, Math.floor(sanitizeFinite(input.level, 1))),
  ) as RivalCityTierLevel;
  const defaultRadius = 48 + (safeLevel - 1) * 11.5;
  const footprintRadius = Math.max(36, Math.min(115, sanitizeFinite(input.radius, defaultRadius)));
  const seed = Math.abs(Math.trunc(sanitizeFinite(input.seed, 101)));

  const townHallKey: RivalCityGrowthState['townHallKey'] = `town_hall_lv${safeLevel}`;
  const structures: RivalCityStructureSlot[] = [];
  const wallSegments: RivalCityWallSegment[] = [];

  // 1. Central Town Hall (core)
  structures.push({
    id: `town_hall_lv${safeLevel}`,
    buildingKey: townHallKey,
    role: 'town_hall',
    lodLayer: 'core',
    x: 0,
    z: 0,
    rotationY: 0,
    scale: 1 + (safeLevel - 1) * 0.06,
  });

  // 2. Civic buildings unlocked progressively by tier
  const civicRadius = footprintRadius * 0.34;
  if (safeLevel >= 2) {
    structures.push(
      {
        id: 'civic_market',
        buildingKey: 'market',
        role: 'civic',
        lodLayer: 'core',
        x: Math.cos(Math.PI * 0.18) * civicRadius,
        z: Math.sin(Math.PI * 0.18) * civicRadius,
        rotationY: -Math.PI * 0.68,
        scale: 0.96 + (safeLevel - 2) * 0.04,
      },
      {
        id: 'civic_blacksmith',
        buildingKey: 'blacksmith',
        role: 'civic',
        lodLayer: 'core',
        x: Math.cos(Math.PI * 0.82) * civicRadius,
        z: Math.sin(Math.PI * 0.82) * civicRadius,
        rotationY: Math.PI * 0.68,
        scale: 0.96 + (safeLevel - 2) * 0.04,
      },
    );
  }

  if (safeLevel >= 3) {
    structures.push({
      id: 'civic_barracks',
      buildingKey: 'barracks',
      role: 'civic',
      lodLayer: 'core',
      x: Math.cos(-Math.PI * 0.25) * (civicRadius * 1.12),
      z: Math.sin(-Math.PI * 0.25) * (civicRadius * 1.12),
      rotationY: -Math.PI * 0.25,
      scale: 1.0 + (safeLevel - 3) * 0.05,
    });
  }

  if (safeLevel >= 4) {
    structures.push(
      {
        id: 'civic_academy',
        buildingKey: 'academy',
        role: 'civic',
        lodLayer: 'core',
        x: Math.cos(-Math.PI * 0.75) * (civicRadius * 1.14),
        z: Math.sin(-Math.PI * 0.75) * (civicRadius * 1.14),
        rotationY: Math.PI * 0.25,
        scale: safeLevel === 5 ? 1.12 : 1.04,
      },
      {
        id: 'civic_landmark',
        buildingKey: 'landmark',
        role: 'landmark',
        lodLayer: 'core',
        x: 0,
        z: -civicRadius * 1.24,
        rotationY: 0,
        scale: safeLevel === 5 ? 1.2 : 1.05,
      },
    );
  }

  // 3. Residential rings (Lv.1: 4 houses, Lv.2: 7, Lv.3: 11, Lv.4: 14, Lv.5: 18)
  const houseConfigByLevel: Readonly<
    Record<RivalCityTierLevel, { innerCount: number; outerCount: number }>
  > = {
    1: { innerCount: 4, outerCount: 0 },
    2: { innerCount: 7, outerCount: 0 },
    3: { innerCount: 6, outerCount: 5 },
    4: { innerCount: 7, outerCount: 7 },
    5: { innerCount: 8, outerCount: 10 },
  };
  const { innerCount, outerCount } = houseConfigByLevel[safeLevel];
  const innerHouseRadius = footprintRadius * (safeLevel === 1 ? 0.48 : 0.52);
  const outerHouseRadius = footprintRadius * 0.72;
  const angleBase = deterministicUnit(seed + 31) * 0.35;

  let houseCount = 0;
  for (let i = 0; i < innerCount; i += 1) {
    const jitter = (deterministicUnit(seed + i * 19 + 7) - 0.5) * 0.14;
    // Leave south entrance road (around +PI/2) clear
    const rawAngle = angleBase + (i / innerCount) * Math.PI * 2 + jitter;
    const angle =
      Math.abs(Math.atan2(Math.sin(rawAngle - Math.PI * 0.5), Math.cos(rawAngle - Math.PI * 0.5))) <
      0.24
        ? rawAngle + 0.28
        : rawAngle;
    const r = innerHouseRadius * (0.94 + deterministicUnit(seed + i * 23 + 3) * 0.12);
    const hx = Math.cos(angle) * r;
    const hz = Math.sin(angle) * r;
    structures.push({
      id: `house_inner_${i}`,
      buildingKey: 'house',
      role: 'house',
      lodLayer: 'district',
      x: hx,
      z: hz,
      rotationY: Math.atan2(-hx, -hz),
      scale: 0.9 + deterministicUnit(seed + i * 29) * 0.18,
    });
    houseCount += 1;
  }

  for (let i = 0; i < outerCount; i += 1) {
    const jitter = (deterministicUnit(seed + i * 37 + 53) - 0.5) * 0.12;
    const rawAngle = angleBase + ((i + 0.5) / outerCount) * Math.PI * 2 + jitter;
    const angle =
      Math.abs(Math.atan2(Math.sin(rawAngle - Math.PI * 0.5), Math.cos(rawAngle - Math.PI * 0.5))) <
      0.22
        ? rawAngle + 0.26
        : rawAngle;
    const r = outerHouseRadius * (0.94 + deterministicUnit(seed + i * 41 + 11) * 0.1);
    const hx = Math.cos(angle) * r;
    const hz = Math.sin(angle) * r;
    structures.push({
      id: `house_outer_${i}`,
      buildingKey: 'house',
      role: 'house',
      lodLayer: 'district',
      x: hx,
      z: hz,
      rotationY: Math.atan2(-hx, -hz),
      scale: 0.92 + deterministicUnit(seed + i * 47 + 5) * 0.2,
    });
    houseCount += 1;
  }

  // 4. Perimeter wall towers & fortified walls (Lv.3 partial perimeter, Lv.4-5 full fortified ring)
  let wallTowerCount = 0;
  if (safeLevel >= 3) {
    const wallRadius = footprintRadius * 0.88;
    const towerCount = safeLevel === 3 ? 5 : safeLevel === 4 ? 8 : 10;
    const isPartial = safeLevel === 3;
    const towerCoords: Array<{ x: number; z: number; angle: number }> = [];

    for (let i = 0; i < towerCount; i += 1) {
      let angle: number;
      if (isPartial) {
        // Partial fortified arc around the northern/flank approaches (-1.15*PI .. +0.15*PI)
        const frac = towerCount > 1 ? i / (towerCount - 1) : 0.5;
        angle = -Math.PI * 1.12 + frac * Math.PI * 1.24;
      } else {
        // Full ring with a clean southern gate corridor (centered around +PI/2)
        const gateHalfGap = 0.22;
        const arcSpan = Math.PI * 2 - gateHalfGap * 2;
        const frac = towerCount > 1 ? i / (towerCount - 1) : 0;
        angle = Math.PI * 0.5 + gateHalfGap + frac * arcSpan;
      }

      const tx = Math.cos(angle) * wallRadius;
      const tz = Math.sin(angle) * wallRadius;
      towerCoords.push({ x: tx, z: tz, angle });
      structures.push({
        id: `wall_tower_${i}`,
        buildingKey: 'wall_tower',
        role: 'wall_tower',
        lodLayer: 'core',
        x: tx,
        z: tz,
        rotationY: Math.atan2(-tx, -tz),
        scale: safeLevel === 5 ? 1.15 : safeLevel === 4 ? 1.05 : 0.95,
      });
      wallTowerCount += 1;
    }

    const wallHeight = safeLevel === 5 ? 9.8 : safeLevel === 4 ? 8.6 : 7.2;
    for (let i = 0; i < towerCoords.length - 1; i += 1) {
      const a = towerCoords[i];
      const b = towerCoords[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const length = Math.hypot(dx, dz);
      if (length > 1) {
        wallSegments.push({
          id: `wall_seg_${i}`,
          x: (a.x + b.x) * 0.5,
          z: (a.z + b.z) * 0.5,
          length,
          rotationY: Math.atan2(dx, dz),
          height: wallHeight,
        });
      }
    }
  }

  // 5. Trees / foliage around the settlement (detail LOD layer)
  const treeCountByLevel: Readonly<Record<RivalCityTierLevel, number>> = {
    1: 5,
    2: 6,
    3: 6,
    4: 8,
    5: 8,
  };
  const treeCount = treeCountByLevel[safeLevel];
  const treeRingRadius = footprintRadius * (safeLevel >= 3 ? 1.02 : 0.78);
  for (let i = 0; i < treeCount; i += 1) {
    const a = (i / treeCount) * Math.PI * 2 + deterministicUnit(seed + i * 59 + 17) * 0.4;
    const r = treeRingRadius * (0.92 + deterministicUnit(seed + i * 61 + 23) * 0.16);
    structures.push({
      id: `tree_${i}`,
      buildingKey: 'tree',
      role: 'tree',
      lodLayer: 'detail',
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      rotationY: deterministicUnit(seed + i * 67) * Math.PI * 2,
      scale: 0.85 + deterministicUnit(seed + i * 71) * 0.35,
    });
  }

  return {
    level: safeLevel,
    townHallKey,
    footprintRadius,
    structures,
    wallSegments,
    houseCount,
    treeCount,
    wallTowerCount,
  };
}

/**
 * Evaluates distance-based LOD for a rival city in place with strictly zero allocations inside `useFrame`.
 * Hides minor props (trees, lanterns, ambient motes) and stylized citizens/patrols beyond medium camera distance.
 */
export function evaluateRivalCityLodInPlace(
  cameraDistSq: number,
  graphicsQuality: GraphicsQuality,
  out: RivalCityLodResult,
): RivalCityLodResult {
  const safeDistSq =
    typeof cameraDistSq === 'number' && Number.isFinite(cameraDistSq) && cameraDistSq >= 0
      ? cameraDistSq
      : 0;
  const thresholds = RIVAL_LOD_THRESHOLDS[graphicsQuality] ?? RIVAL_LOD_THRESHOLDS.high;

  if (safeDistSq > thresholds.cullDistSq) {
    out.band = 'culled';
    out.showCity = false;
    out.showDistricts = false;
    out.showMinorProps = false;
    out.showCitizens = false;
    out.animateCitizens = false;
    out.animateMotes = false;
    return out;
  }

  if (safeDistSq > thresholds.mediumDistSq) {
    out.band = 'far';
    out.showCity = true;
    out.showDistricts = graphicsQuality === 'high';
    out.showMinorProps = false;
    out.showCitizens = false;
    out.animateCitizens = false;
    out.animateMotes = false;
    return out;
  }

  if (safeDistSq > thresholds.nearDistSq) {
    out.band = 'medium';
    out.showCity = true;
    out.showDistricts = true;
    out.showMinorProps = graphicsQuality !== 'low';
    out.showCitizens = graphicsQuality !== 'low';
    out.animateCitizens = graphicsQuality === 'high';
    out.animateMotes = false;
    return out;
  }

  out.band = 'near';
  out.showCity = true;
  out.showDistricts = true;
  out.showMinorProps = true;
  out.showCitizens = true;
  out.animateCitizens = true;
  out.animateMotes = true;
  return out;
}
