import {
  ANIMAL_BIOME_AFFINITIES,
  filterAnimalsByBiome,
  resolveAnimalVisualProfile,
  type AnimalBiomeAffinity,
  type AnimalVisualProfile,
} from './animalVisualRegistryEngine';
import { isThermalPresetId, type ThermalPresetId } from './thermalPerformanceEngine';

/**
 * Phase 23 (Wave 5): Planet Wildlife Ecosystem — Biome & Temperature-Aware
 * Lightweight Fauna Distribution Engine.
 *
 * Pure, deterministic, zero-allocation-friendly, SSR/test-safe module with
 * zero side effects on import and zero mandatory WebGL/DOM dependencies.
 */

export interface WildlifeThermalBudget {
  readonly maxActiveWildlife: number;
  readonly maxHerds: number;
  readonly wanderTickIntervalMs: number;
  readonly allowMythicalRoamers: boolean;
}

export interface PlanetEnvironmentSnapshot {
  readonly temperatureCelsius: number;
  readonly oceanCoveragePercent: number;
  readonly volcanicActivityPercent: number;
  readonly forestCoveragePercent?: number;
  readonly mysticEnergyLevel?: number;
  readonly planetRadius?: number;
}

export interface WildlifeSpawnInstance {
  readonly instanceId: string;
  readonly animalId: string;
  readonly biome: AnimalBiomeAffinity;
  readonly herdId: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly headingRad: number;
  readonly wanderRadius: number;
  readonly speed: number;
  readonly isMythical: boolean;
}

export interface WildlifeEcosystemPlan {
  readonly dominantBiomes: ReadonlyArray<AnimalBiomeAffinity>;
  readonly instances: ReadonlyArray<WildlifeSpawnInstance>;
  readonly budget: WildlifeThermalBudget;
  readonly summaryFa: string;
}

export const MAX_MYTHICAL_ROAMERS_PER_PLANET = 2 as const;

const DEFAULT_TEMPERATURE_CELSIUS = 18;
const DEFAULT_PLANET_RADIUS = 140;
const MIN_PLANET_RADIUS = 24;
const MAX_PLANET_RADIUS = 1500;
const DEFAULT_EXCLUDED_CENTER_RADIUS = 18;
const MAX_EXCLUDED_CENTER_RADIUS = 1000;
const DEFAULT_SEED = 1337;
const TWO_PI = Math.PI * 2;
const MAX_STEP_DELTA_SEC = 0.5;

const PERSIAN_DIGITS: ReadonlyArray<string> = [
  '۰',
  '۱',
  '۲',
  '۳',
  '۴',
  '۵',
  '۶',
  '۷',
  '۸',
  '۹',
];

export const WILDLIFE_THERMAL_BUDGETS: Readonly<Record<ThermalPresetId, WildlifeThermalBudget>> =
  Object.freeze({
    ultra_cool: Object.freeze({
      maxActiveWildlife: 14,
      maxHerds: 4,
      wanderTickIntervalMs: 120,
      allowMythicalRoamers: true,
    }),
    balanced: Object.freeze({
      maxActiveWildlife: 28,
      maxHerds: 7,
      wanderTickIntervalMs: 66,
      allowMythicalRoamers: true,
    }),
    high_quality: Object.freeze({
      maxActiveWildlife: 48,
      maxHerds: 12,
      wanderTickIntervalMs: 33,
      allowMythicalRoamers: true,
    }),
  });

function clampFinite(value: number | undefined, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function roundToThree(value: number, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const rounded = Math.round(value * 1000) / 1000;
  return Number.isFinite(rounded) ? rounded : fallback;
}

function formatPersianInt(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  return String(safe).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

function normalizeAngleRad(angleRad: number): number {
  if (!Number.isFinite(angleRad)) {
    return 0;
  }
  let normalized = angleRad % TWO_PI;
  if (normalized < 0) {
    normalized += TWO_PI;
  }
  return normalized;
}

/**
 * Deterministic stateless integer hash mixer (Murmur/Mulberry-inspired) returning [0, 1).
 */
function deterministicUnit(seed: number, step: number): number {
  let t = (seed + Math.imul(step | 0, 0x6d2b79f5)) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function sanitizeSeed(seed?: number): number {
  if (typeof seed !== 'number' || !Number.isFinite(seed)) {
    return DEFAULT_SEED;
  }
  return Math.floor(seed) >>> 0;
}

/**
 * Resolves the thermal wildlife spawn and simulation budget for a given thermal preset.
 * Falls back safely to `'balanced'` when `presetId` is omitted or invalid.
 */
export function resolveWildlifeThermalBudget(presetId?: ThermalPresetId): WildlifeThermalBudget {
  if (isThermalPresetId(presetId)) {
    return WILDLIFE_THERMAL_BUDGETS[presetId];
  }
  return WILDLIFE_THERMAL_BUDGETS.balanced;
}

/**
 * Deterministically derives active biome affinities from planetary climate and surface coverage.
 * Guards all numeric inputs with `Number.isFinite` and degrades safely on invalid/extreme inputs.
 */
export function classifyActivePlanetBiomes(
  env: PlanetEnvironmentSnapshot,
): ReadonlyArray<AnimalBiomeAffinity> {
  const temperatureCelsius = clampFinite(
    env?.temperatureCelsius,
    -200,
    500,
    DEFAULT_TEMPERATURE_CELSIUS,
  );
  const oceanCoveragePercent = clampFinite(env?.oceanCoveragePercent, 0, 100, 0);
  const volcanicActivityPercent = clampFinite(env?.volcanicActivityPercent, 0, 100, 0);
  const forestCoveragePercent = clampFinite(env?.forestCoveragePercent, 0, 100, 0);
  const mysticEnergyLevel = clampFinite(env?.mysticEnergyLevel, 0, 100, 0);

  const scored: Array<{ biome: AnimalBiomeAffinity; score: number }> = [];

  if (temperatureCelsius <= 2) {
    scored.push({
      biome: 'tundra',
      score: 65 + Math.min(35, 2 - temperatureCelsius),
    });
  }

  if (temperatureCelsius >= 34) {
    scored.push({
      biome: 'desert',
      score: 65 + Math.min(35, temperatureCelsius - 34),
    });
  }

  if (volcanicActivityPercent >= 45) {
    scored.push({
      biome: 'volcanic',
      score: 50 + volcanicActivityPercent * 0.55,
    });
  }

  if (oceanCoveragePercent >= 35) {
    scored.push({
      biome: 'ocean',
      score: 45 + oceanCoveragePercent * 0.55,
    });
  }

  if (forestCoveragePercent >= 25) {
    scored.push({
      biome: 'forest',
      score: 40 + forestCoveragePercent * 0.5,
    });
  }

  if (mysticEnergyLevel >= 40) {
    scored.push({
      biome: 'mystic',
      score: 42 + mysticEnergyLevel * 0.5,
    });
  }

  const isTemperateClimate =
    temperatureCelsius > 2 && temperatureCelsius < 34 && volcanicActivityPercent < 70;

  if (isTemperateClimate) {
    if (oceanCoveragePercent < 85) {
      scored.push({
        biome: 'plains',
        score: 34,
      });
    }
    scored.push({
      biome: 'sky',
      score: 28,
    });
  }

  if (scored.length === 0) {
    scored.push({
      biome: 'plains',
      score: 20,
    });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    return ANIMAL_BIOME_AFFINITIES.indexOf(a.biome) - ANIMAL_BIOME_AFFINITIES.indexOf(b.biome);
  });

  const seen = new Set<AnimalBiomeAffinity>();
  const result: AnimalBiomeAffinity[] = [];
  for (let i = 0; i < scored.length; i += 1) {
    const biome = scored[i].biome;
    if (!seen.has(biome)) {
      seen.add(biome);
      result.push(biome);
    }
  }

  return Object.freeze(result);
}

function resolveSpeedForAnimal(profile: AnimalVisualProfile, unitRand: number): number {
  let baseSpeed = 3.2;
  switch (profile.locomotion) {
    case 'avian':
      baseSpeed = 5.4;
      break;
    case 'aquatic':
      baseSpeed = 4.2;
      break;
    case 'floating_spirit':
      baseSpeed = 3.6;
      break;
    case 'serpentine':
      baseSpeed = 2.8;
      break;
    case 'biped_beast':
      baseSpeed = 3.1;
      break;
    case 'quadruped':
    default:
      baseSpeed = 3.4;
      break;
  }
  const scaleFactor = clampFinite(1.18 - profile.scaleMultiplier * 0.12, 0.72, 1.25, 1.0);
  const raw = baseSpeed * scaleFactor * (0.9 + unitRand * 0.25);
  return roundToThree(clampFinite(raw, 1.2, 8.5, 3.2), 3.2);
}

function resolveElevationY(
  profile: AnimalVisualProfile,
  biome: AnimalBiomeAffinity,
  unitRand: number,
): number {
  if (profile.locomotion === 'avian' || profile.biome === 'sky' || biome === 'sky') {
    return roundToThree(8 + unitRand * 10, 10);
  }
  if (profile.locomotion === 'floating_spirit') {
    return roundToThree(2.4 + unitRand * 3.2, 3.0);
  }
  return 0;
}

/**
 * Deterministically generates a herd-grouped, biome-matched, thermal-budget-capped
 * wildlife spawn plan outside `excludedCenterRadius`.
 */
export function generatePlanetWildlifePlan(
  env: PlanetEnvironmentSnapshot,
  options?: {
    seed?: number;
    presetId?: ThermalPresetId;
    excludedCenterRadius?: number;
  },
): WildlifeEcosystemPlan {
  const budget = resolveWildlifeThermalBudget(options?.presetId);
  const dominantBiomes = classifyActivePlanetBiomes(env);
  const safeSeed = sanitizeSeed(options?.seed);

  const safePlanetRadius = clampFinite(
    env?.planetRadius,
    MIN_PLANET_RADIUS,
    MAX_PLANET_RADIUS,
    DEFAULT_PLANET_RADIUS,
  );
  const safeExcludedRadius = clampFinite(
    options?.excludedCenterRadius,
    0,
    MAX_EXCLUDED_CENTER_RADIUS,
    DEFAULT_EXCLUDED_CENTER_RADIUS,
  );
  const minSpawnRadius = safeExcludedRadius + 4;
  const maxSpawnRadius = Math.max(minSpawnRadius + 24, safePlanetRadius * 0.88);

  const nonMythicalByBiome = new Map<AnimalBiomeAffinity, ReadonlyArray<AnimalVisualProfile>>();
  const mythicalPool: AnimalVisualProfile[] = [];
  const seenMythicalIds = new Set<string>();

  for (let i = 0; i < dominantBiomes.length; i += 1) {
    const biome = dominantBiomes[i];
    const filtered = filterAnimalsByBiome(biome);
    const normals: AnimalVisualProfile[] = [];
    for (let j = 0; j < filtered.length; j += 1) {
      const candidate = filtered[j];
      const profile = resolveAnimalVisualProfile(candidate.animalId);
      if (profile.isMythical) {
        if (!seenMythicalIds.has(profile.animalId)) {
          seenMythicalIds.add(profile.animalId);
          mythicalPool.push(profile);
        }
      } else {
        normals.push(profile);
      }
    }
    nonMythicalByBiome.set(biome, normals);
  }

  const mysticLevel = clampFinite(env?.mysticEnergyLevel, 0, 100, 0);
  const desiredMythicalMax =
    !budget.allowMythicalRoamers || mythicalPool.length === 0 || budget.maxActiveWildlife <= 0
      ? 0
      : budget.maxHerds <= 4
        ? 1
        : mysticLevel >= 40 || mythicalPool.length >= 2
          ? Math.min(MAX_MYTHICAL_ROAMERS_PER_PLANET, mythicalPool.length)
          : 1;

  const actualMythicalCount = Math.min(
    MAX_MYTHICAL_ROAMERS_PER_PLANET,
    desiredMythicalMax,
    budget.maxHerds,
    budget.maxActiveWildlife,
  );

  const normalHerdSlots = Math.max(0, budget.maxHerds - actualMythicalCount);
  const remainingNormalBudget = Math.max(0, budget.maxActiveWildlife - actualMythicalCount);

  const instances: WildlifeSpawnInstance[] = [];
  let rngStep = 1;
  const nextRand = (): number => {
    const val = deterministicUnit(safeSeed, rngStep);
    rngStep += 1;
    return val;
  };

  // Build ordered normal herd specs distributed across dominantBiomes (weighted toward index 0)
  const biomesWithNormalFauna = dominantBiomes.filter(
    (b) => (nonMythicalByBiome.get(b)?.length ?? 0) > 0,
  );

  const plannedNormalHerds: Array<{
    biome: AnimalBiomeAffinity;
    profile: AnimalVisualProfile;
    size: number;
  }> = [];

  if (biomesWithNormalFauna.length > 0 && normalHerdSlots > 0 && remainingNormalBudget > 0) {
    const usedAnimalIds = new Set<string>();
    const activeHerdCount = Math.min(normalHerdSlots, remainingNormalBudget);

    for (let h = 0; h < activeHerdCount; h += 1) {
      // Slightly favor dominantBiomes[0] on slot 0 and every 3rd slot when multiple biomes exist
      const biomeIdx =
        h === 0 || (biomesWithNormalFauna.length > 1 && h % 3 === 0)
          ? 0
          : h % biomesWithNormalFauna.length;
      const biome = biomesWithNormalFauna[biomeIdx];
      const pool = nonMythicalByBiome.get(biome) ?? [];
      if (pool.length === 0) continue;

      const freshPool = pool.filter((p) => !usedAnimalIds.has(p.animalId));
      const pickPool = freshPool.length > 0 ? freshPool : pool;
      const pickedProfile = pickPool[Math.floor(nextRand() * pickPool.length) % pickPool.length];
      usedAnimalIds.add(pickedProfile.animalId);

      plannedNormalHerds.push({
        biome,
        profile: pickedProfile,
        size: 0,
      });
    }

    if (plannedNormalHerds.length > 0) {
      const baseSize = Math.floor(remainingNormalBudget / plannedNormalHerds.length);
      let extra = remainingNormalBudget % plannedNormalHerds.length;
      for (let h = 0; h < plannedNormalHerds.length; h += 1) {
        const bonus = extra > 0 ? 1 : 0;
        if (extra > 0) extra -= 1;
        plannedNormalHerds[h].size = baseSize + bonus;
      }
    }
  }

  const pushSpawnInstance = (
    herdId: string,
    memberIdx: number,
    biome: AnimalBiomeAffinity,
    profile: AnimalVisualProfile,
    anchorX: number,
    anchorZ: number,
    wanderRadius: number,
  ): void => {
    const memberAngle = nextRand() * TWO_PI;
    const memberDist = nextRand() * wanderRadius * 0.65;
    let x = anchorX + Math.cos(memberAngle) * memberDist;
    let z = anchorZ + Math.sin(memberAngle) * memberDist;

    const radialDist = Math.hypot(x, z);
    if (!Number.isFinite(radialDist) || radialDist <= safeExcludedRadius + 1) {
      const pushAngle =
        radialDist > 1e-5 ? Math.atan2(z, x) : normalizeAngleRad(nextRand() * TWO_PI);
      const safeDist = safeExcludedRadius + 2 + nextRand() * 4;
      x = Math.cos(pushAngle) * safeDist;
      z = Math.sin(pushAngle) * safeDist;
    } else if (radialDist > maxSpawnRadius) {
      const scale = maxSpawnRadius / radialDist;
      x *= scale;
      z *= scale;
    }

    const y = resolveElevationY(profile, biome, nextRand());
    const headingRad = roundToThree(normalizeAngleRad(nextRand() * TWO_PI), 0);
    const speed = resolveSpeedForAnimal(profile, nextRand());

    instances.push(
      Object.freeze({
        instanceId: `${herdId}_m${memberIdx}`,
        animalId: profile.animalId,
        biome,
        herdId,
        x: roundToThree(x, minSpawnRadius),
        y,
        z: roundToThree(z, 0),
        headingRad,
        wanderRadius: roundToThree(wanderRadius, 14),
        speed,
        isMythical: profile.isMythical,
      }),
    );
  };

  // Spawn normal herds
  for (let h = 0; h < plannedNormalHerds.length; h += 1) {
    if (instances.length >= budget.maxActiveWildlife) break;
    const herdSpec = plannedNormalHerds[h];
    const wanderRadius = roundToThree(12 + nextRand() * 10, 15);

    const anchorMinR = Math.min(maxSpawnRadius - 2, minSpawnRadius + wanderRadius * 0.5);
    const anchorMaxR = Math.max(anchorMinR + 4, maxSpawnRadius - wanderRadius * 0.5);
    const anchorAngle = normalizeAngleRad(
      (h / Math.max(1, plannedNormalHerds.length)) * TWO_PI + (nextRand() - 0.5) * 0.7,
    );
    const anchorDist = anchorMinR + nextRand() * (anchorMaxR - anchorMinR);
    const anchorX = Math.cos(anchorAngle) * anchorDist;
    const anchorZ = Math.sin(anchorAngle) * anchorDist;
    const herdId = `herd_${herdSpec.biome}_${h}`;

    for (let m = 0; m < herdSpec.size; m += 1) {
      if (instances.length >= budget.maxActiveWildlife) break;
      pushSpawnInstance(
        herdId,
        m,
        herdSpec.biome,
        herdSpec.profile,
        anchorX,
        anchorZ,
        wanderRadius,
      );
    }
  }

  // Spawn mythical roamers (strictly capped <= 2 and within budget)
  if (actualMythicalCount > 0 && instances.length < budget.maxActiveWildlife) {
    const usedMythical = new Set<string>();
    for (let r = 0; r < actualMythicalCount; r += 1) {
      if (instances.length >= budget.maxActiveWildlife) break;
      const freshMythicals = mythicalPool.filter((p) => !usedMythical.has(p.animalId));
      const pickList = freshMythicals.length > 0 ? freshMythicals : mythicalPool;
      const mythicProfile = pickList[Math.floor(nextRand() * pickList.length) % pickList.length];
      usedMythical.add(mythicProfile.animalId);

      const wanderRadius = roundToThree(22 + nextRand() * 12, 26);
      const anchorMinR = Math.min(maxSpawnRadius - 2, minSpawnRadius + wanderRadius * 0.4);
      const anchorMaxR = Math.max(anchorMinR + 6, maxSpawnRadius);
      const anchorAngle = normalizeAngleRad(nextRand() * TWO_PI);
      const anchorDist = anchorMinR + nextRand() * (anchorMaxR - anchorMinR);
      const anchorX = Math.cos(anchorAngle) * anchorDist;
      const anchorZ = Math.sin(anchorAngle) * anchorDist;
      const herdId = `herd_mythic_${mythicProfile.biome}_${r}`;

      pushSpawnInstance(
        herdId,
        0,
        mythicProfile.biome,
        mythicProfile,
        anchorX,
        anchorZ,
        wanderRadius,
      );
    }
  }

  const activeBiomeSet = new Set<AnimalBiomeAffinity>();
  for (let i = 0; i < instances.length; i += 1) {
    activeBiomeSet.add(instances[i].biome);
  }
  const biomeCountForSummary = Math.max(activeBiomeSet.size, dominantBiomes.length);
  const summaryFa =
    instances.length > 0
      ? `اکوسیستم فعال: ${formatPersianInt(instances.length)} جانور در ${formatPersianInt(biomeCountForSummary)} زیست‌بوم`
      : 'اکوسیستم در حالت آماده بدون جانور فعال';

  return Object.freeze({
    dominantBiomes,
    instances: Object.freeze(instances),
    budget,
    summaryFa,
  });
}

/**
 * Updates a wildlife instance's position and heading in-place along a smooth bounded
 * wander orbit around `(anchorX, anchorZ)` with ZERO heap allocations.
 * Safe for per-frame `requestAnimationFrame` / `useFrame` loops.
 */
export function stepWildlifeWanderInPlace(
  instance: { x: number; y: number; z: number; headingRad: number },
  anchorX: number,
  anchorZ: number,
  wanderRadius: number,
  speed: number,
  deltaSec: number,
  phaseSeed: number,
): void {
  if (!instance || typeof instance !== 'object') {
    return;
  }

  const safeAx = Number.isFinite(anchorX) ? anchorX : 0;
  const safeAz = Number.isFinite(anchorZ) ? anchorZ : 0;
  const safeRadius = Number.isFinite(wanderRadius) && wanderRadius > 0 ? wanderRadius : 1;
  const safeSpeed = Number.isFinite(speed) && speed > 0 ? speed : 0;
  const safeDt =
    Number.isFinite(deltaSec) && deltaSec > 0 ? Math.min(deltaSec, MAX_STEP_DELTA_SEC) : 0;
  const safePhase = Number.isFinite(phaseSeed) ? phaseSeed : 0;

  if (!Number.isFinite(instance.x)) instance.x = safeAx;
  if (!Number.isFinite(instance.y)) instance.y = 0;
  if (!Number.isFinite(instance.z)) instance.z = safeAz;
  if (!Number.isFinite(instance.headingRad)) instance.headingRad = 0;

  let dx = instance.x - safeAx;
  let dz = instance.z - safeAz;
  let dist = Math.hypot(dx, dz);

  if (safeDt > 0 && safeSpeed > 0) {
    const orbitSign = Math.floor(Math.abs(safePhase)) % 2 === 0 ? 1 : -1;
    const organicTurn =
      Math.sin(safePhase + instance.headingRad * 1.65 + dist * 0.14) * 0.55;

    let heading = instance.headingRad + organicTurn * safeDt;

    if (dist > safeRadius * 0.65) {
      const radialAngle = Math.atan2(dz, dx);
      const pullRatio = Math.min(1, (dist - safeRadius * 0.65) / (safeRadius * 0.35));
      const targetOrbitAngle = radialAngle + Math.PI + orbitSign * (Math.PI * 0.32);
      const angleDelta = Math.atan2(
        Math.sin(targetOrbitAngle - heading),
        Math.cos(targetOrbitAngle - heading),
      );
      heading += angleDelta * Math.min(1, pullRatio * (2.6 * safeDt + 0.12));
    }

    heading = normalizeAngleRad(heading);
    instance.headingRad = heading;

    const stepDist = Math.min(safeSpeed * safeDt, safeRadius * 0.45);
    instance.x += Math.cos(heading) * stepDist;
    instance.z += Math.sin(heading) * stepDist;

    dx = instance.x - safeAx;
    dz = instance.z - safeAz;
    dist = Math.hypot(dx, dz);
  }

  if (dist > safeRadius && dist > 1e-6) {
    const clampScale = (safeRadius * 0.995) / dist;
    instance.x = safeAx + dx * clampScale;
    instance.z = safeAz + dz * clampScale;
  }
}
