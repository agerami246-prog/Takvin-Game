import {
  isOnSettlementRoadCorridor,
  sampleTerrainElevation,
} from './realisticNatureTerrainEngine';

export type ArchitectureEraTier = 1 | 2 | 3 | 4 | 5;

export type CityHouseRoofStyle = 'thatch' | 'pitched' | 'dome';

export interface CityHouseInstance {
  x: number;
  y: number;
  z: number;
  rotationY: number;
  width: number;
  height: number;
  depth: number;
  stories: 1 | 2 | 3;
  roofStyle: CityHouseRoofStyle;
  wallTintHex: string;
  roofTintHex: string;
  hasUpperTier: boolean;
}

export interface CityWallSegment {
  x: number;
  y: number;
  z: number;
  rotationY: number;
  length: number;
  height: number;
  isTower: boolean;
}

export interface ScalableCityDistrictInput {
  cityLevel?: number;
  population?: number;
  settlementRadius?: number;
  innerClearRadius?: number;
  seed?: number;
}

export interface ScalableCityDistrictLayout {
  eraTier: ArchitectureEraTier;
  houseCount: number;
  houses: CityHouseInstance[];
  wallSegments: CityWallSegment[];
}

export interface BuildingVisualTierProfile {
  buildingType: string;
  level: number;
  footprintScale: number;
  heightScale: number;
  stories: number;
  hasSideWings: boolean;
  hasCornerTowers: boolean;
  hasGrandDome: boolean;
  hasGildedSpireAndAura: boolean;
  wallHex: string;
  roofHex: string;
  accentHex: string;
}

const TIER_1_WALLS: ReadonlyArray<string> = ['#c9b38c', '#bfa37a', '#d4c29e', '#a98d67'];
const TIER_1_ROOFS: ReadonlyArray<string> = ['#9e8447', '#8c723b', '#ad9353', '#7c6533'];

const TIER_2_WALLS: ReadonlyArray<string> = ['#d9d1c3', '#cfc4b0', '#c2b69f', '#e0d8ca'];
const TIER_2_ROOFS: ReadonlyArray<string> = ['#9e4f38', '#8a4532', '#6e5644', '#ad5a3f'];

const TIER_3_WALLS: ReadonlyArray<string> = ['#dfd6c7', '#d4c7b4', '#c9bca6', '#e5ded0'];
const TIER_3_ROOFS: ReadonlyArray<string> = ['#a84632', '#b85038', '#505b66', '#8f3b2b'];

const TIER_4_WALLS: ReadonlyArray<string> = ['#e6e0d4', '#dcd4c6', '#d2c9b8', '#ece7dd'];
const TIER_4_ROOFS: ReadonlyArray<string> = ['#3b5f78', '#2f6b5b', '#9c4332', '#4b687d'];

const TIER_5_WALLS: ReadonlyArray<string> = ['#f0ece1', '#e8e2d3', '#dde5dc', '#f5f1e6'];
const TIER_5_ROOFS: ReadonlyArray<string> = ['#c99a3b', '#2d5478', '#a83b2e', '#d4a94a'];

const FOOTPRINT_SCALE_BY_LEVEL: ReadonlyArray<number> = [0.72, 0.88, 1.05, 1.22, 1.42];
const HEIGHT_SCALE_BY_LEVEL: ReadonlyArray<number> = [0.62, 0.85, 1.12, 1.42, 1.78];

interface BuildingPaletteEntry {
  wallByLevel: ReadonlyArray<string>;
  roofByLevel: ReadonlyArray<string>;
  accentByLevel: ReadonlyArray<string>;
}

const BUILDING_PALETTES: Record<string, BuildingPaletteEntry> = {
  town_hall: {
    wallByLevel: ['#baa282', '#cfc0a6', '#ddd3c2', '#e8e0d2', '#f4efe4'],
    roofByLevel: ['#8f5a38', '#9e4736', '#ad3e2d', '#b83c2a', '#c99338'],
    accentByLevel: ['#c99742', '#d4a144', '#deb04b', '#e6bd53', '#f2cd63'],
  },
  barracks: {
    wallByLevel: ['#a89b89', '#b8b1a6', '#c2beb5', '#cfd0cc', '#dde0dd'],
    roofByLevel: ['#5c6166', '#4e5863', '#424f5e', '#364659', '#2b3e54'],
    accentByLevel: ['#943f35', '#a33c32', '#b53a2e', '#c43e31', '#d94c38'],
  },
  market: {
    wallByLevel: ['#c7b08d', '#d4c3a3', '#e0d3ba', '#ebe2cf', '#f5efe2'],
    roofByLevel: ['#ab7735', '#ba7e2e', '#c98626', '#d69022', '#e3a127'],
    accentByLevel: ['#347d64', '#2f8a6c', '#299674', '#27a37d', '#2fb88e'],
  },
  forge: {
    wallByLevel: ['#8f8378', '#857d76', '#7d7874', '#757270', '#6d6b6b'],
    roofByLevel: ['#4d413b', '#453a35', '#3d3430', '#362e2b', '#2e2725'],
    accentByLevel: ['#c45725', '#d15e24', '#de6522', '#eb6e21', '#fa7d23'],
  },
  academy: {
    wallByLevel: ['#c4bba8', '#d1cbbe', '#dedad0', '#e8e6de', '#f2f2ed'],
    roofByLevel: ['#435f78', '#385878', '#2e5178', '#254a78', '#1e4680'],
    accentByLevel: ['#4c98a6', '#46a3b3', '#3fafc2', '#39bcd1', '#42cfe6'],
  },
};

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function normalizeSettlementRadius(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return 12;
  }
  return clampFinite(value, 6, 60, 12);
}

function normalizeSeed(seed: unknown): number {
  if (typeof seed !== 'number' || !Number.isFinite(seed)) {
    return 108;
  }
  return Math.trunc(seed);
}

function createPrng(seed: number): () => number {
  let state = (normalizeSeed(seed) ^ 0x9e3779b9) >>> 0;
  if (state === 0) state = 0x6d2b79f5;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getCorridorHalfWidth(settlementRadius: number): number {
  return Math.max(1.4, settlementRadius * 0.14);
}

function computeEraTier(cityLevel: number, population: number): ArchitectureEraTier {
  let tier = 1;
  if (cityLevel >= 5) tier = 5;
  else if (cityLevel >= 4) tier = 4;
  else if (cityLevel >= 3) tier = 3;
  else if (cityLevel >= 2) tier = 2;

  if (population >= 20000) tier = Math.max(tier, 5);
  else if (population >= 8000) tier = Math.max(tier, 4);
  else if (population >= 3000) tier = Math.max(tier, 3);
  else if (population >= 1000) tier = Math.max(tier, 2);

  return Math.min(5, Math.max(1, tier)) as ArchitectureEraTier;
}

function computeHouseCount(cityLevel: number, population: number): number {
  let levelBase: number;
  if (cityLevel <= 1) {
    levelBase = 60;
  } else if (cityLevel < 2) {
    levelBase = 60 + (cityLevel - 1) * 80;
  } else if (cityLevel < 3) {
    levelBase = 140 + (cityLevel - 2) * 160;
  } else if (cityLevel < 4) {
    levelBase = 300 + (cityLevel - 3) * 260;
  } else if (cityLevel < 5) {
    levelBase = 560 + (cityLevel - 4) * 240;
  } else {
    levelBase = 800 + Math.min(200, (cityLevel - 5) * 40);
  }

  const popAboveBase = Math.max(0, population - 80);
  const popBonus = Math.min(400, Math.sqrt(popAboveBase) * 2.8);

  return Math.round(clampFinite(levelBase + popBonus, 60, 1200, 60));
}

function pickPaletteColor(palette: ReadonlyArray<string>, rand: () => number): string {
  const idx = Math.floor(rand() * palette.length);
  return palette[Math.min(palette.length - 1, Math.max(0, idx))];
}

function selectHouseAppearance(
  eraTier: ArchitectureEraTier,
  rand: () => number,
): {
  stories: 1 | 2 | 3;
  roofStyle: CityHouseRoofStyle;
  wallTintHex: string;
  roofTintHex: string;
  hasUpperTier: boolean;
} {
  const roll = rand();
  switch (eraTier) {
    case 1:
      return {
        stories: 1,
        roofStyle: 'thatch',
        wallTintHex: pickPaletteColor(TIER_1_WALLS, rand),
        roofTintHex: pickPaletteColor(TIER_1_ROOFS, rand),
        hasUpperTier: false,
      };
    case 2: {
      const stories: 1 | 2 = roll < 0.7 ? 1 : 2;
      const roofStyle: CityHouseRoofStyle = rand() < 0.85 ? 'pitched' : 'thatch';
      return {
        stories,
        roofStyle,
        wallTintHex: pickPaletteColor(TIER_2_WALLS, rand),
        roofTintHex: pickPaletteColor(TIER_2_ROOFS, rand),
        hasUpperTier: stories > 1,
      };
    }
    case 3: {
      const stories: 1 | 2 = roll < 0.25 ? 1 : 2;
      return {
        stories,
        roofStyle: 'pitched',
        wallTintHex: pickPaletteColor(TIER_3_WALLS, rand),
        roofTintHex: pickPaletteColor(TIER_3_ROOFS, rand),
        hasUpperTier: stories > 1,
      };
    }
    case 4: {
      const stories: 2 | 3 = roll < 0.45 ? 2 : 3;
      const roofStyle: CityHouseRoofStyle = rand() < 0.28 ? 'dome' : 'pitched';
      return {
        stories,
        roofStyle,
        wallTintHex: pickPaletteColor(TIER_4_WALLS, rand),
        roofTintHex: pickPaletteColor(TIER_4_ROOFS, rand),
        hasUpperTier: true,
      };
    }
    case 5: {
      const stories: 2 | 3 = roll < 0.25 ? 2 : 3;
      const roofStyle: CityHouseRoofStyle = rand() < 0.45 ? 'dome' : 'pitched';
      return {
        stories,
        roofStyle,
        wallTintHex: pickPaletteColor(TIER_5_WALLS, rand),
        roofTintHex: pickPaletteColor(TIER_5_ROOFS, rand),
        hasUpperTier: true,
      };
    }
  }
}

function buildPerimeterWalls(
  eraTier: ArchitectureEraTier,
  settlementRadius: number,
  seed: number,
): CityWallSegment[] {
  if (eraTier === 1) {
    return [];
  }

  const wallSegments: CityWallSegment[] = [];
  const wallR = settlementRadius * 1.015;
  const corridorHalfW = getCorridorHalfWidth(settlementRadius);
  const gateMargin = corridorHalfW + 0.65;
  const sinGate = Math.min(0.45, gateMargin / wallR);
  const gateAnglePad = Math.asin(sinGate);

  const wallHeight =
    eraTier === 2 ? 0.68 : eraTier === 3 ? 1.35 : eraTier === 4 ? 1.65 : 1.95;
  const segmentsPerQuadrant = eraTier === 2 ? 5 : eraTier === 3 ? 6 : 7;
  const bastionCount = eraTier <= 2 ? 0 : eraTier === 3 ? 1 : eraTier === 4 ? 2 : 3;

  for (let q = 0; q < 4; q += 1) {
    const arcStart = (q * Math.PI) / 2 + gateAnglePad;
    const arcEnd = ((q + 1) * Math.PI) / 2 - gateAnglePad;
    if (arcEnd <= arcStart) continue;

    const arcSpan = arcEnd - arcStart;
    const stepAngle = arcSpan / segmentsPerQuadrant;

    for (let s = 0; s < segmentsPerQuadrant; s += 1) {
      const a0 = arcStart + s * stepAngle;
      const a1 = a0 + stepAngle;
      const midA = (a0 + a1) * 0.5;
      const x = Math.cos(midA) * wallR;
      const z = Math.sin(midA) * wallR;
      if (isOnSettlementRoadCorridor(x, z, settlementRadius)) continue;

      const chordLen = 2 * wallR * Math.sin(stepAngle * 0.5) * 1.04;
      const tangentRot = -midA + Math.PI / 2;
      const y = sampleTerrainElevation(x, z, settlementRadius, seed);

      wallSegments.push({
        x,
        y,
        z,
        rotationY: tangentRot,
        length: chordLen,
        height: wallHeight,
        isTower: false,
      });
    }

    if (eraTier >= 3) {
      const towerAngles: number[] = [arcStart, arcEnd];
      for (let b = 1; b <= bastionCount; b += 1) {
        towerAngles.push(arcStart + (arcSpan * b) / (bastionCount + 1));
      }

      for (const tAngle of towerAngles) {
        const tx = Math.cos(tAngle) * wallR;
        const tz = Math.sin(tAngle) * wallR;
        if (isOnSettlementRoadCorridor(tx, tz, settlementRadius)) continue;

        const ty = sampleTerrainElevation(tx, tz, settlementRadius, seed);
        wallSegments.push({
          x: tx,
          y: ty,
          z: tz,
          rotationY: -tAngle,
          length: 0.72 + eraTier * 0.08,
          height: wallHeight * 1.48,
          isTower: true,
        });
      }
    }
  }

  return wallSegments;
}

/**
 * Deterministically arranges 60..1,200 urban houses and era-appropriate perimeter
 * defenses between `innerClearRadius` and `settlementRadius * 1.06`, keeping the
 * 4 cardinal road corridors unobstructed and grounding every element on terrain.
 */
export function computeScalableCityDistrictLayout(
  input?: ScalableCityDistrictInput | null,
): ScalableCityDistrictLayout {
  const settlementRadius = normalizeSettlementRadius(input?.settlementRadius ?? 12);
  const rawCityLevel = input?.cityLevel;
  const cityLevel =
    typeof rawCityLevel === 'number' && Number.isFinite(rawCityLevel)
      ? clampFinite(rawCityLevel, 1, 100, 1)
      : 1;

  const defaultPopulation =
    cityLevel <= 1 ? 50 : Math.round(Math.pow(cityLevel, 3) * 100);
  const rawPopulation = input?.population;
  const population =
    typeof rawPopulation === 'number' && Number.isFinite(rawPopulation)
      ? clampFinite(rawPopulation, 0, 10_000_000, defaultPopulation)
      : defaultPopulation;

  const seed = normalizeSeed(input?.seed ?? 108);
  const defaultInnerClear = settlementRadius * 0.42;
  const rawInnerClear = input?.innerClearRadius;
  const innerClearRadius =
    typeof rawInnerClear === 'number' && Number.isFinite(rawInnerClear) && rawInnerClear > 0
      ? clampFinite(rawInnerClear, settlementRadius * 0.15, settlementRadius * 0.82, defaultInnerClear)
      : defaultInnerClear;

  const eraTier = computeEraTier(cityLevel, population);
  const houseCount = computeHouseCount(cityLevel, population);
  const rand = createPrng(seed + eraTier * 313 + houseCount * 17);

  const corridorHalfW = getCorridorHalfWidth(settlementRadius);
  const densityScale = clampFinite(Math.sqrt(180 / Math.max(60, houseCount)), 0.36, 1.0, 0.7);
  const radiusScale = Math.sqrt(settlementRadius / 12);
  const baseWidth = 0.76 * densityScale * radiusScale;
  const baseDepth = 0.68 * densityScale * radiusScale;

  const outerLimit = eraTier >= 2 ? settlementRadius * 0.965 : settlementRadius * 1.05;
  const safeCorridorPad = Math.max(0.18, Math.max(baseWidth, baseDepth) * 0.52);
  const minCorridorSafeR = (corridorHalfW + safeCorridorPad) * Math.SQRT2 + 0.12;
  const rMin = Math.min(outerLimit - 0.5, Math.max(innerClearRadius + safeCorridorPad * 0.6, minCorridorSafeR));
  const rMax = Math.max(rMin + 0.5, outerLimit);

  const numRings = Math.round(clampFinite(Math.sqrt(houseCount / 5.5), 3, 18, 4));
  const ringRadii: number[] = [];
  const ringWeights: number[] = [];
  let weightSum = 0;

  for (let ri = 0; ri < numRings; ri += 1) {
    const frac = numRings === 1 ? 0.5 : ri / (numRings - 1);
    const r = rMin + frac * (rMax - rMin);
    ringRadii.push(r);
    ringWeights.push(r);
    weightSum += r;
  }

  // Allocate exact total `houseCount` across rings proportional to ring radius
  const ringCounts: number[] = new Array<number>(numRings).fill(0);
  let assigned = 0;
  for (let ri = 0; ri < numRings; ri += 1) {
    const count = Math.floor((ringWeights[ri] / weightSum) * houseCount);
    ringCounts[ri] = count;
    assigned += count;
  }
  let remainderIdx = numRings - 1;
  while (assigned < houseCount) {
    ringCounts[remainderIdx] += 1;
    assigned += 1;
    remainderIdx = (remainderIdx - 1 + numRings) % numRings;
  }

  const ringStep = numRings > 1 ? (rMax - rMin) / (numRings - 1) : 0.6;
  const houses: CityHouseInstance[] = [];

  for (let ri = 0; ri < numRings; ri += 1) {
    const totalInRing = ringCounts[ri];
    if (totalInRing <= 0) continue;

    const rBase = ringRadii[ri];
    const sinPad = Math.min(0.48, (corridorHalfW + safeCorridorPad) / rBase);
    const anglePad = Math.asin(sinPad);

    // Distribute across 4 quadrants
    const quadCounts: [number, number, number, number] = [0, 0, 0, 0];
    const basePerQuad = Math.floor(totalInRing / 4);
    let qRem = totalInRing - basePerQuad * 4;
    for (let q = 0; q < 4; q += 1) {
      quadCounts[q] = basePerQuad + (qRem > 0 ? 1 : 0);
      if (qRem > 0) qRem -= 1;
    }

    for (let q = 0; q < 4; q += 1) {
      const qCount = quadCounts[q];
      if (qCount <= 0) continue;

      const arcStart = (q * Math.PI) / 2 + anglePad;
      const arcEnd = ((q + 1) * Math.PI) / 2 - anglePad;
      const arcSpan = Math.max(0.05, arcEnd - arcStart);
      const slotSpan = arcSpan / qCount;

      for (let s = 0; s < qCount; s += 1) {
        const angleJitter = (rand() - 0.5) * slotSpan * (eraTier <= 2 ? 0.36 : 0.16);
        const angle = clampFinite(
          arcStart + (s + 0.5) * slotSpan + angleJitter,
          arcStart + 0.005,
          arcEnd - 0.005,
          (arcStart + arcEnd) * 0.5,
        );
        const rJitter = (rand() - 0.5) * ringStep * (eraTier <= 2 ? 0.28 : 0.14);
        const r = clampFinite(rBase + rJitter, innerClearRadius + 0.05, settlementRadius * 1.055, rBase);

        let x = Math.cos(angle) * r;
        let z = Math.sin(angle) * r;

        if (Math.hypot(x, z) < innerClearRadius || isOnSettlementRoadCorridor(x, z, settlementRadius)) {
          const safeMidAngle = (q * Math.PI) / 2 + Math.PI / 4;
          const safeR = Math.max(innerClearRadius + 0.25, rBase);
          x = Math.cos(safeMidAngle) * safeR;
          z = Math.sin(safeMidAngle) * safeR;
        }

        const appearance = selectHouseAppearance(eraTier, rand);
        const width = baseWidth * (0.85 + rand() * 0.34);
        const depth = baseDepth * (0.85 + rand() * 0.34);
        const storyHeight = (0.36 + rand() * 0.1) * densityScale * radiusScale;
        const height = storyHeight * (appearance.stories === 1 ? 1.15 : appearance.stories === 2 ? 1.85 : 2.55);

        const baseRotation = -angle + (s % 2 === 0 ? Math.PI / 2 : 0);
        const rotJitter = (rand() - 0.5) * (eraTier <= 2 ? 0.22 : 0.06);
        const y = sampleTerrainElevation(x, z, settlementRadius, seed);

        houses.push({
          x,
          y,
          z,
          rotationY: baseRotation + rotJitter,
          width,
          height,
          depth,
          stories: appearance.stories,
          roofStyle: appearance.roofStyle,
          wallTintHex: appearance.wallTintHex,
          roofTintHex: appearance.roofTintHex,
          hasUpperTier: appearance.hasUpperTier,
        });
      }
    }
  }

  const wallSegments = buildPerimeterWalls(eraTier, settlementRadius, seed);

  return {
    eraTier,
    houseCount: houses.length,
    houses,
    wallSegments,
  };
}

function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function resolveBuildingPalette(buildingType: string, levelIdx: number): {
  wallHex: string;
  roofHex: string;
  accentHex: string;
} {
  const known = BUILDING_PALETTES[buildingType];
  if (known) {
    return {
      wallHex: known.wallByLevel[levelIdx],
      roofHex: known.roofByLevel[levelIdx],
      accentHex: known.accentByLevel[levelIdx],
    };
  }

  const keys = Object.keys(BUILDING_PALETTES);
  const fallbackKey = keys[hashString(buildingType) % keys.length];
  const entry = BUILDING_PALETTES[fallbackKey];
  return {
    wallHex: entry.wallByLevel[levelIdx],
    roofHex: entry.roofByLevel[levelIdx],
    accentHex: entry.accentByLevel[levelIdx],
  };
}

/**
 * Computes the 5-tier progressive architectural profile for an interactive city
 * building (`town_hall`, `barracks`, `market`, `forge`, `academy`, etc.).
 * Level 1 starts as a humble grounded timber/mudbrick hall and evolves smoothly
 * up to a Level 5 imperial citadel.
 */
export function computeBuildingVisualTierProfile(
  buildingType: string,
  level: number,
): BuildingVisualTierProfile {
  const safeType =
    typeof buildingType === 'string' && buildingType.trim().length > 0
      ? buildingType.trim().toLowerCase()
      : 'town_hall';
  const clampedLevel = Math.round(clampFinite(level, 1, 5, 1));
  const levelIdx = clampedLevel - 1;
  const palette = resolveBuildingPalette(safeType, levelIdx);

  return {
    buildingType: safeType,
    level: clampedLevel,
    footprintScale: FOOTPRINT_SCALE_BY_LEVEL[levelIdx],
    heightScale: HEIGHT_SCALE_BY_LEVEL[levelIdx],
    stories: clampedLevel,
    hasSideWings: clampedLevel >= 2,
    hasCornerTowers: clampedLevel >= 3,
    hasGrandDome: clampedLevel >= 4,
    hasGildedSpireAndAura: clampedLevel >= 5,
    wallHex: palette.wallHex,
    roofHex: palette.roofHex,
    accentHex: palette.accentHex,
  };
}
