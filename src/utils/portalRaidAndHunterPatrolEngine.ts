/**
 * Pure, deterministic, Zero-Allocation engine for:
 *  1) Periodic Lv.2+ portal/gate monster raids (100% peaceful at Lv.1)
 *  2) Barracks defense resolution (repelled with small reward vs mild loss without barracks)
 *  3) Patrolling hunters around plains/gates/guild (in-place typed struct updates for InstancedMesh)
 *
 * Zero side effects on import, zero window/document/WebGL dependencies.
 */

import {
  createCityGuardBlackboard,
  createHunterPatrolBlackboard,
  evaluateCityGuardBehaviorInPlace,
  evaluateHunterPatrolBehaviorInPlace,
  type CityGuardBlackboard,
  type CityGuardBtState,
  type HunterPatrolBlackboard,
  type HunterPatrolBtState,
} from './takvinAi/takvinTacticalBehaviorTree';
import {
  DEFAULT_SAFE_MAP_RADIUS,
  createCrowdNavUnitStepOut,
  createCrowdSpatialGrid,
  insertCrowdAgentInPlace,
  resetCrowdSpatialGrid,
  stepTacticalCrowdUnitInPlace,
  type CrowdNavUnitStepOut,
  type CrowdSpatialGrid,
  type NavObstacleCircle,
} from './tacticalCrowdNavigationEngine';
import {
  computeInfluenceSteerBiasInto,
  createInfluenceTargetPointOut,
  findBestVulnerablePatrolTargetInto,
  type InfluenceTargetPointOut,
  type SpatialInfluenceMapBuffer,
} from './takvinAi/spatialInfluenceMapEngine';

export interface PeriodicGateRaidInput {
  readonly playerLevel: number;
  readonly barracksCount: number;
  readonly elapsedSec: number;
  readonly lastRaidElapsedSec: number;
  readonly raidIntervalSec?: number;
  readonly activeRaidersCount: number;
  readonly maxRaiders?: number;
  readonly riskyStreak?: number;
}

export interface PeriodicGateRaidDecision {
  readonly shouldSpawn: boolean;
  readonly spawnCount: number;
  readonly nextIntervalSec: number;
  readonly reason: 'level_1_calm' | 'max_raiders_reached' | 'cooldown_active' | 'spawn_wave';
}

export interface GateRaidDefenseInput {
  readonly playerLevel: number;
  readonly barracksCount: number;
  readonly activeSoldiersCount?: number;
  readonly monsterCount: number;
  readonly monsterPower: number;
  readonly currentEnergy: number;
  readonly currentPopulation: number;
  readonly currentStability: number;
}

export interface GateRaidDefenseOutcome {
  readonly repelled: boolean;
  readonly goldReward: number;
  readonly xpReward: number;
  readonly energyLoss: number;
  readonly populationLoss: number;
  readonly stabilityDelta: number;
  readonly nextEnergy: number;
  readonly nextPopulation: number;
  readonly nextStability: number;
  readonly summaryFa: string;
}

export interface HunterPatrolState {
  x: number;
  z: number;
  yaw: number;
  phase: number;
  orbitAngle: number;
  orbitRadius: number;
  speed: number;
  centerX: number;
  centerZ: number;
  engagedIndex: number;
  bobOffset: number;
  hpRatio?: number;
  retreating?: boolean;
  btState?: HunterPatrolBtState;
  guildX?: number;
  guildZ?: number;
}

export interface RaidMonsterPoint {
  readonly x: number;
  readonly z: number;
}

export const DEFAULT_GATE_RAID_INTERVAL_SEC = 110;
export const MIN_GATE_RAID_INTERVAL_SEC = 70;
export const MAX_GATE_RAID_INTERVAL_SEC = 160;
export const GATE_RAID_UNLOCK_LEVEL = 2;
export const ANTI_SOFTLOCK_ENERGY_FLOOR = 10;
export const ANTI_SOFTLOCK_POPULATION_FLOOR = 10;
export const ANTI_SOFTLOCK_STABILITY_FLOOR = 15;

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * Decides whether a small monster wave should emerge from a dungeon portal toward the city.
 * Strictly disabled at Lv.1 so new players experience a completely calm onboarding.
 */
export function evaluatePeriodicGateRaid(
  input: PeriodicGateRaidInput,
): PeriodicGateRaidDecision {
  const safeLevel = Math.max(1, Math.floor(finiteOr(input.playerLevel, 1)));
  const safeInterval = clamp(
    finiteOr(input.raidIntervalSec, DEFAULT_GATE_RAID_INTERVAL_SEC),
    MIN_GATE_RAID_INTERVAL_SEC,
    MAX_GATE_RAID_INTERVAL_SEC,
  );
  const safeRiskyStreak = clamp(Math.floor(finiteOr(input.riskyStreak, 0)), 0, 6);
  const streakSpeedup = safeRiskyStreak >= 2 ? (safeRiskyStreak - 1) * 10 : 0;
  const effectiveInterval = clamp(
    safeInterval - Math.min(20, (safeLevel - 2) * 3) - streakSpeedup,
    MIN_GATE_RAID_INTERVAL_SEC,
    MAX_GATE_RAID_INTERVAL_SEC,
  );

  if (safeLevel < GATE_RAID_UNLOCK_LEVEL) {
    return {
      shouldSpawn: false,
      spawnCount: 0,
      nextIntervalSec: safeInterval,
      reason: 'level_1_calm',
    };
  }

  const safeMaxRaiders = Math.max(1, Math.min(9, Math.floor(finiteOr(input.maxRaiders, 6))));
  const safeActive = Math.max(0, Math.floor(finiteOr(input.activeRaidersCount, 0)));
  if (safeActive >= safeMaxRaiders) {
    return {
      shouldSpawn: false,
      spawnCount: 0,
      nextIntervalSec: effectiveInterval,
      reason: 'max_raiders_reached',
    };
  }

  const safeElapsed = Math.max(0, finiteOr(input.elapsedSec, 0));
  const safeLastRaid = Math.max(0, finiteOr(input.lastRaidElapsedSec, 0));
  if (safeElapsed - safeLastRaid < effectiveInterval) {
    return {
      shouldSpawn: false,
      spawnCount: 0,
      nextIntervalSec: effectiveInterval,
      reason: 'cooldown_active',
    };
  }

  const roomLeft = safeMaxRaiders - safeActive;
  const desiredCount = safeLevel >= 4 || safeRiskyStreak >= 3 ? 3 : 2;
  const spawnCount = Math.max(1, Math.min(roomLeft, desiredCount));

  return {
    shouldSpawn: true,
    spawnCount,
    nextIntervalSec: effectiveInterval,
    reason: 'spawn_wave',
  };
}

/**
 * Resolves a gate monster raid hitting the city perimeter:
 *  - With at least 1 Barracks (`barracksCount >= 1`), guards repel the wave and grant a small reward.
 *  - Without Barracks, raiders inflict mild, anti-Soft-Lock damage to energy, population, and stability.
 */
export function resolveGateRaidDefense(
  input: GateRaidDefenseInput,
): GateRaidDefenseOutcome {
  const safeBarracks = Math.max(0, Math.floor(finiteOr(input.barracksCount, 0)));
  const safeSoldiers = Math.max(0, Math.floor(finiteOr(input.activeSoldiersCount, 0)));
  const safeCount = Math.max(1, Math.min(6, Math.floor(finiteOr(input.monsterCount, 1))));
  const safePower = Math.max(10, Math.round(finiteOr(input.monsterPower, 30)));
  const curEnergy = Math.max(0, Math.round(finiteOr(input.currentEnergy, 50)));
  const curPop = Math.max(0, Math.round(finiteOr(input.currentPopulation, 25)));
  const curStability = clamp(Math.round(finiteOr(input.currentStability, 75)), 0, 100);

  if (safeBarracks >= 1) {
    const soldierBonus = Math.min(25, Math.floor(safeSoldiers * 0.6));
    const goldReward = safeCount * 22 + Math.round(safePower * 0.25) + soldierBonus;
    const xpReward = 14 + safeCount * 6;
    const nextStability = Math.min(100, curStability + 1);
    return {
      repelled: true,
      goldReward,
      xpReward,
      energyLoss: 0,
      populationLoss: 0,
      stabilityDelta: nextStability - curStability,
      nextEnergy: curEnergy,
      nextPopulation: curPop,
      nextStability,
      summaryFa: `🛡️ نگهبانان سربازخانه یورش ${safeCount.toLocaleString('fa-IR')} هیولا را دفع کردند! (+${goldReward.toLocaleString('fa-IR')} طلا)`,
    };
  }

  // No barracks: mild but tangible loss strictly bounded by anti-Soft-Lock floors
  const rawEnergyLoss = Math.min(12, 3 + safeCount * 2);
  const rawPopLoss = curPop > ANTI_SOFTLOCK_POPULATION_FLOOR + 1 ? Math.min(3, safeCount) : 0;
  const rawStabilityLoss = -Math.min(6, 2 + safeCount);

  const nextEnergy = Math.max(Math.min(curEnergy, ANTI_SOFTLOCK_ENERGY_FLOOR), curEnergy - rawEnergyLoss);
  const nextPopulation = Math.max(
    Math.min(curPop, ANTI_SOFTLOCK_POPULATION_FLOOR),
    curPop - rawPopLoss,
  );
  const nextStability = Math.max(ANTI_SOFTLOCK_STABILITY_FLOOR, curStability + rawStabilityLoss);

  const energyLoss = Math.max(0, curEnergy - nextEnergy);
  const populationLoss = Math.max(0, curPop - nextPopulation);
  const stabilityDelta = nextStability - curStability;

  return {
    repelled: false,
    goldReward: 0,
    xpReward: 0,
    energyLoss,
    populationLoss,
    stabilityDelta,
    nextEnergy,
    nextPopulation,
    nextStability,
    summaryFa: `⚠️ یورش ${safeCount.toLocaleString('fa-IR')} هیولا از دروازه! نبود سربازخانه باعث خسارت (-${energyLoss.toLocaleString('fa-IR')} انرژی، ${stabilityDelta.toLocaleString('fa-IR')}٪ روحیه) شد.`,
  };
}

/**
 * Pre-allocates a small reusable hunter patrol pool (zero runtime allocations in useFrame).
 */
export function createHunterPatrolPool(
  count: number,
  villageX: number,
  villageZ: number,
  gateX: number,
  gateZ: number,
): HunterPatrolState[] {
  const safeCount = Math.max(1, Math.min(8, Math.floor(finiteOr(count, 4))));
  const vx = finiteOr(villageX, 0);
  const vz = finiteOr(villageZ, 600);
  const gx = finiteOr(gateX, 0);
  const gz = finiteOr(gateZ, -200);

  const pool: HunterPatrolState[] = [];
  for (let i = 0; i < safeCount; i += 1) {
    const nearGate = i % 2 === 1;
    const cx = nearGate ? vx * 0.35 + gx * 0.65 : vx * 0.72 + gx * 0.28;
    const cz = nearGate ? vz * 0.35 + gz * 0.65 : vz * 0.72 + gz * 0.28;
    const angle = (i / safeCount) * Math.PI * 2;
    const radius = nearGate ? 62 + (i % 3) * 18 : 74 + (i % 2) * 24;
    pool.push({
      x: cx + Math.cos(angle) * radius,
      z: cz + Math.sin(angle) * radius,
      yaw: angle + Math.PI * 0.5,
      phase: i * 1.37,
      orbitAngle: angle,
      orbitRadius: radius,
      speed: nearGate ? 0.36 + (i % 2) * 0.08 : 0.28 + (i % 3) * 0.06,
      centerX: cx,
      centerZ: cz,
      engagedIndex: -1,
      bobOffset: 0,
      hpRatio: 1,
      retreating: false,
      btState: 'patrol_route',
      guildX: vx,
      guildZ: vz,
    });
  }
  return pool;
}

// Pre-allocated module scratch blackboards & navigation buffers (strictly zero-allocation in useFrame)
const _hunterBtScratch: HunterPatrolBlackboard = createHunterPatrolBlackboard();
const _cityGuardBtScratch: CityGuardBlackboard = createCityGuardBlackboard();
const _hunterNavGrid: CrowdSpatialGrid = createCrowdSpatialGrid(16, 24, 96);
const _hunterNavStepOut: CrowdNavUnitStepOut = createCrowdNavUnitStepOut();
const _hunterInfluenceTargetScratch: InfluenceTargetPointOut = createInfluenceTargetPointOut();
const _raidInfluenceBiasScratch: InfluenceTargetPointOut = createInfluenceTargetPointOut();
const _hunterNavInputScratch: {
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  yaw: number;
  speed: number;
  dtSec: number;
  unitIndex: number;
  unitRadius: number;
  separationRadius: number;
  separationWeight: number;
  avoidWeight: number;
  lookAheadDist: number;
  clearancePadding: number;
  mapRadius: number;
  arriveDist: number;
  obstacles: ReadonlyArray<NavObstacleCircle> | null;
  grid: CrowdSpatialGrid | null;
} = {
  x: 0,
  z: 0,
  targetX: 0,
  targetZ: 0,
  yaw: 0,
  speed: 28,
  dtSec: 0.016,
  unitIndex: 0,
  unitRadius: 2.2,
  separationRadius: 9.5,
  separationWeight: 0.9,
  avoidWeight: 2.0,
  lookAheadDist: 16,
  clearancePadding: 3.0,
  mapRadius: DEFAULT_SAFE_MAP_RADIUS,
  arriveDist: 0.5,
  obstacles: null,
  grid: _hunterNavGrid,
};

export interface HunterPatrolNavigationOptions {
  readonly obstacles?: ReadonlyArray<NavObstacleCircle> | null;
  readonly unitRadius?: number;
  readonly separationRadius?: number;
  readonly mapRadius?: number;
  /** Optional 32×32 Spatial Influence Map so idle hunters cover vulnerable sectors. */
  readonly influenceMap?: SpatialInfluenceMapBuffer | null;
  /** Blend weight in [0, 1] pulling idle patrol orbit toward the top vulnerable cell. */
  readonly influencePatrolWeight?: number;
}

export interface CityGuardDefenseState {
  readonly state: CityGuardBtState;
  readonly moveSpeed: number;
  readonly canRepelRaid: boolean;
  readonly labelFa: string;
}

/**
 * Evaluates city guard gate defense & patrol return state via the v1.1 Behavior Tree.
 */
export function evaluateCityGuardDefenseState(params: {
  readonly barracksCount: number;
  readonly activeRaidersCount: number;
  readonly distFromPatrolPost?: number;
}): CityGuardDefenseState {
  const safeBarracks = Math.max(0, Math.floor(finiteOr(params.barracksCount, 0)));
  _cityGuardBtScratch.hasBarracks = safeBarracks >= 1;
  _cityGuardBtScratch.activeRaidersCount = Math.max(
    0,
    Math.floor(finiteOr(params.activeRaidersCount, 0)),
  );
  _cityGuardBtScratch.distFromPatrolPost = Math.max(
    0,
    finiteOr(params.distFromPatrolPost, 0),
  );
  evaluateCityGuardBehaviorInPlace(_cityGuardBtScratch);
  return {
    state: _cityGuardBtScratch.state,
    moveSpeed: _cityGuardBtScratch.moveSpeed,
    canRepelRaid: _cityGuardBtScratch.canRepelRaid,
    labelFa: _cityGuardBtScratch.labelFa,
  };
}

/**
 * Steps all patrolling hunters in-place with ZERO heap allocations inside useFrame.
 * Driven by the deterministic Hunter Behavior Tree + Tactical Crowd & Obstacle-Avoidance Navigation:
 *  - low HP (< 30%) -> retreat temporarily toward Hunter Guild (heals back to 100%)
 *  - monster detected -> intercept and engage
 *  - otherwise -> follow patrol orbit
 */
export function stepPatrollingHuntersInPlace(
  pool: HunterPatrolState[],
  dtSec: number,
  elapsedSec: number,
  monsters: readonly RaidMonsterPoint[],
  engageRadius = 210,
  navOptions?: HunterPatrolNavigationOptions,
): void {
  const dt = clamp(finiteOr(dtSec, 0.016), 0, 0.08);
  const t = finiteOr(elapsedSec, 0);
  const engageR2 = Math.max(25, finiteOr(engageRadius, 210)) ** 2;
  const obstacles = navOptions?.obstacles ?? null;
  const unitRadius = clamp(finiteOr(navOptions?.unitRadius, 2.2), 0.25, 25);
  const separationRadius = clamp(finiteOr(navOptions?.separationRadius, 9.5), 1, 80);
  const mapRadius = clamp(finiteOr(navOptions?.mapRadius, DEFAULT_SAFE_MAP_RADIUS), 20, 5000);

  // Build spatial grid once per step (O(N), strictly zero-allocation)
  resetCrowdSpatialGrid(_hunterNavGrid);
  const activeCount = Math.min(pool.length, _hunterNavGrid.capacity);
  for (let i = 0; i < activeCount; i += 1) {
    const h = pool[i];
    h.x = finiteOr(h.x, h.centerX);
    h.z = finiteOr(h.z, h.centerZ);
    insertCrowdAgentInPlace(_hunterNavGrid, i, h.x, h.z);
  }

  _hunterNavInputScratch.dtSec = dt;
  _hunterNavInputScratch.unitRadius = unitRadius;
  _hunterNavInputScratch.separationRadius = separationRadius;
  _hunterNavInputScratch.mapRadius = mapRadius;
  _hunterNavInputScratch.obstacles = obstacles;
  _hunterNavInputScratch.grid = activeCount > 1 ? _hunterNavGrid : null;

  for (let i = 0; i < pool.length; i += 1) {
    const h = pool[i];
    let nearestIdx = -1;
    let nearestDist2 = engageR2;

    for (let m = 0; m < monsters.length; m += 1) {
      const mx = finiteOr(monsters[m].x, 0);
      const mz = finiteOr(monsters[m].z, 0);
      const dx = mx - h.x;
      const dz = mz - h.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < nearestDist2) {
        nearestDist2 = d2;
        nearestIdx = m;
      }
    }

    // Evaluate Hunter Behavior Tree in-place with zero heap allocations
    _hunterBtScratch.hpRatio = clamp(finiteOr(h.hpRatio, 1), 0, 1);
    _hunterBtScratch.retreating = Boolean(h.retreating);
    _hunterBtScratch.monsterDetected = nearestIdx >= 0;
    evaluateHunterPatrolBehaviorInPlace(_hunterBtScratch);

    h.btState = _hunterBtScratch.state;
    h.retreating = _hunterBtScratch.retreating;

    let targetX: number;
    let targetZ: number;
    const moveSpeed = _hunterBtScratch.moveSpeed;

    if (_hunterBtScratch.state === 'retreat_to_guild') {
      h.engagedIndex = -1;
      targetX = finiteOr(h.guildX, h.centerX);
      targetZ = finiteOr(h.guildZ, h.centerZ);
      const gDist = Math.hypot(targetX - h.x, targetZ - h.z);
      if (gDist < 12) {
        h.hpRatio = clamp(finiteOr(h.hpRatio, 0.2) + 0.35 * dt, 0, 1);
        if (h.hpRatio >= 0.72) {
          h.retreating = false;
        }
      }
    } else if (_hunterBtScratch.state === 'intercept_and_engage' && nearestIdx >= 0) {
      h.engagedIndex = nearestIdx;
      const monster = monsters[nearestIdx];
      targetX = finiteOr(monster.x, h.centerX);
      targetZ = finiteOr(monster.z, h.centerZ);
    } else {
      h.engagedIndex = -1;
      h.orbitAngle += h.speed * dt;
      let patrolCenterX = h.centerX;
      let patrolCenterZ = h.centerZ;
      let foundVulnerable = false;
      const influenceMap = navOptions?.influenceMap;
      if (influenceMap) {
        const patrolWeight = clamp(finiteOr(navOptions?.influencePatrolWeight, 0.72), 0, 1);
        if (patrolWeight > 0) {
          findBestVulnerablePatrolTargetInto(
            influenceMap,
            h.x,
            h.z,
            _hunterInfluenceTargetScratch,
          );
          if (_hunterInfluenceTargetScratch.found) {
            foundVulnerable = true;
            patrolCenterX = h.centerX + (_hunterInfluenceTargetScratch.x - h.centerX) * patrolWeight;
            patrolCenterZ = h.centerZ + (_hunterInfluenceTargetScratch.z - h.centerZ) * patrolWeight;
          }
        }
      }
      const effectiveRadius = foundVulnerable
        ? Math.min(h.orbitRadius, 48)
        : h.orbitRadius;
      targetX = patrolCenterX + Math.cos(h.orbitAngle) * effectiveRadius;
      targetZ = patrolCenterZ + Math.sin(h.orbitAngle) * effectiveRadius;
    }

    _hunterNavInputScratch.x = h.x;
    _hunterNavInputScratch.z = h.z;
    _hunterNavInputScratch.targetX = targetX;
    _hunterNavInputScratch.targetZ = targetZ;
    _hunterNavInputScratch.yaw = finiteOr(h.yaw, 0);
    _hunterNavInputScratch.speed = moveSpeed;
    _hunterNavInputScratch.unitIndex = i;
    _hunterNavInputScratch.lookAheadDist = Math.max(12, unitRadius * 5.2);
    _hunterNavInputScratch.clearancePadding = Math.max(2.0, unitRadius * 1.15);

    stepTacticalCrowdUnitInPlace(_hunterNavInputScratch, _hunterNavStepOut);
    h.x = _hunterNavStepOut.x;
    h.z = _hunterNavStepOut.z;
    h.yaw = _hunterNavStepOut.yaw;

    h.bobOffset = Math.abs(Math.sin(t * (_hunterBtScratch.state === 'intercept_and_engage' ? 9.5 : 5.2) + h.phase)) * 0.45;
  }
}

/**
 * Computes a gentle raid-monster target adjustment guided by the 32×32 Spatial Influence Map
 * (favoring prosperous, weakly defended sectors away from strong defense towers) while
 * preserving forward pressure toward the base city target and zero heap allocations.
 */
export function resolveRaidMonsterInfluenceTargetInto(
  x: number,
  z: number,
  baseTargetX: number,
  baseTargetZ: number,
  influenceMap: SpatialInfluenceMapBuffer | null | undefined,
  out: { x: number; z: number; biased: boolean },
  biasStrength = 0.35,
  probeRadius = 140,
): { x: number; z: number; biased: boolean } {
  const sx = finiteOr(x, 0);
  const sz = finiteOr(z, 0);
  const bx = finiteOr(baseTargetX, sx);
  const bz = finiteOr(baseTargetZ, sz);

  if (!influenceMap) {
    out.x = bx;
    out.z = bz;
    out.biased = false;
    return out;
  }

  const safeWeight = clamp(finiteOr(biasStrength, 0.35), 0, 0.75);
  const distToBase = Math.hypot(bx - sx, bz - sz);
  if (safeWeight <= 0 || distToBase < 12) {
    out.x = bx;
    out.z = bz;
    out.biased = false;
    return out;
  }

  computeInfluenceSteerBiasInto(
    influenceMap,
    sx,
    sz,
    probeRadius,
    'raid_monster',
    _raidInfluenceBiasScratch,
  );
  if (!_raidInfluenceBiasScratch.found) {
    out.x = bx;
    out.z = bz;
    out.biased = false;
    return out;
  }

  const offsetDist = Math.min(distToBase * 0.42, finiteOr(probeRadius, 140) * safeWeight);
  out.x = bx + _raidInfluenceBiasScratch.x * offsetDist;
  out.z = bz + _raidInfluenceBiasScratch.z * offsetDist;
  out.biased = true;
  return out;
}
