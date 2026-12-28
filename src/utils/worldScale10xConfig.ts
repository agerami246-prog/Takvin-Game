export const WORLD_SCALE_FACTOR = 10 as const;
export const TARGET_WORLD_CITY_COUNT = 50 as const;
export const MEGACITY_MAX_BUILDINGS = 200 as const;
export const WORLD_TIME_SCALE_UNCHANGED = 1 as const;

export type WorldCityTier = 'village' | 'town' | 'city' | 'megacity';

export interface ExpandedCityCoords {
  x: number;
  y: number;
  z: number;
  maxBuildings: number;
  tier: WorldCityTier;
  biomeIndex: number;
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const BASE_SPHERE_RADIUS = 100 * WORLD_SCALE_FACTOR;
const MIN_SEPARATION_SQ = Math.pow(BASE_SPHERE_RADIUS * 0.18, 2);

function hashSeed(seed: string | number): number {
  const str = String(seed);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

function resolveTierAndMaxBuildings(index: number): { tier: WorldCityTier; maxBuildings: number } {
  // Deterministic balanced distribution across 50 slots:
  // Every 10th city (5 total) -> megacity (200)
  // Every 5th city (5 total)  -> city (120)
  // Even remaining (20 total) -> town (60)
  // Odd remaining (20 total)  -> village (30)
  if (index % 10 === 0) {
    return { tier: 'megacity', maxBuildings: MEGACITY_MAX_BUILDINGS };
  }
  if (index % 5 === 0) {
    return { tier: 'city', maxBuildings: 120 };
  }
  if (index % 2 === 0) {
    return { tier: 'town', maxBuildings: 60 };
  }
  return { tier: 'village', maxBuildings: 30 };
}

function computeFibonacciSpherePoint(
  sampleIndex: number,
  totalSamples: number,
  seedHash: number,
  radius: number
): { x: number; y: number; z: number } {
  const safeTotal = Math.max(totalSamples, 1);
  const offset = 2 / safeTotal;
  const yNorm = ((sampleIndex * offset) - 1) + (offset / 2);
  const clampedY = Math.max(-0.98, Math.min(0.98, yNorm));
  const r = Math.sqrt(Math.max(0, 1 - clampedY * clampedY));
  const angleOffset = ((seedHash % 3600) / 3600) * Math.PI * 2;
  const phi = sampleIndex * GOLDEN_ANGLE + angleOffset;

  return {
    x: Number((Math.cos(phi) * r * radius).toFixed(3)),
    y: Number((clampedY * radius).toFixed(3)),
    z: Number((Math.sin(phi) * r * radius).toFixed(3)),
  };
}

export function expandWorldCitiesTo50<
  T extends {
    id: string;
    name?: string;
    x?: number;
    y?: number;
    z?: number;
    maxBuildings?: number;
  }
>(
  seed: string | number,
  existingCities: readonly T[],
  createCityTemplate: (index: number, coords: ExpandedCityCoords) => T
): T[] {
  const result: T[] = existingCities.slice();
  if (result.length >= TARGET_WORLD_CITY_COUNT) {
    return result;
  }

  const seedHash = hashSeed(seed);
  const occupiedPoints: Array<{ x: number; y: number; z: number }> = [];

  for (let i = 0; i < result.length; i++) {
    const c = result[i];
    if (
      typeof c.x === 'number' &&
      Number.isFinite(c.x) &&
      typeof c.y === 'number' &&
      Number.isFinite(c.y) &&
      typeof c.z === 'number' &&
      Number.isFinite(c.z)
    ) {
      occupiedPoints.push({ x: c.x, y: c.y, z: c.z });
    }
  }

  let candidateCursor = result.length;
  const maxAttempts = TARGET_WORLD_CITY_COUNT * 4;

  for (let index = result.length; index < TARGET_WORLD_CITY_COUNT; index++) {
    let chosenPoint = computeFibonacciSpherePoint(
      candidateCursor,
      TARGET_WORLD_CITY_COUNT,
      seedHash,
      BASE_SPHERE_RADIUS
    );

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const probeIndex = (candidateCursor + attempt) % (TARGET_WORLD_CITY_COUNT * 2);
      const probeTotal =
        attempt < TARGET_WORLD_CITY_COUNT
          ? TARGET_WORLD_CITY_COUNT
          : TARGET_WORLD_CITY_COUNT * 2;
      const candidate = computeFibonacciSpherePoint(
        probeIndex,
        probeTotal,
        seedHash + attempt * 31,
        BASE_SPHERE_RADIUS
      );

      let overlaps = false;
      for (let j = 0; j < occupiedPoints.length; j++) {
        const existing = occupiedPoints[j];
        const dx = candidate.x - existing.x;
        const dy = candidate.y - existing.y;
        const dz = candidate.z - existing.z;
        if (dx * dx + dy * dy + dz * dz < MIN_SEPARATION_SQ) {
          overlaps = true;
          break;
        }
      }

      if (!overlaps) {
        chosenPoint = candidate;
        candidateCursor = probeIndex + 1;
        break;
      }
    }

    occupiedPoints.push(chosenPoint);
    const { tier, maxBuildings } = resolveTierAndMaxBuildings(index);
    const biomeIndex = ((seedHash >>> 4) + index * 7) % 8;

    const newCity = createCityTemplate(index, {
      x: chosenPoint.x,
      y: chosenPoint.y,
      z: chosenPoint.z,
      maxBuildings,
      tier,
      biomeIndex,
    });

    result.push(newCity);
  }

  return result;
}

export function getScaledWorldCapacity(baseValue: number): number {
  if (!Number.isFinite(baseValue) || baseValue <= 0) {
    return 0;
  }
  const scaled = Math.round(baseValue * WORLD_SCALE_FACTOR);
  return Number.isFinite(scaled) ? scaled : Number.MAX_SAFE_INTEGER;
}
