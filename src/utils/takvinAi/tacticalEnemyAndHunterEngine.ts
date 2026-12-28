/**
 * TakvinGenesisAI (Phase 2 — Track B)
 * Tactical Enemy Squad AI (Zero-Allocation SoA) & Hunter Guild System (F → S)
 *
 * - Pure TypeScript, SSR-safe, zero eval, zero WebGL/DOM dependencies.
 * - Zero per-frame allocations inside `stepSquadZeroAlloc` (safe within 16.6ms / 60 FPS).
 * - Physics-respecting navigation: direct spatial grid lookups (no heavy raycasts).
 *   Ground units strictly avoid magma cells and slopes exceeding `maxWalkableSlopeDeg`.
 * - Anti-attrition combat: ranks B–S flank/retreat intelligently, exploit the 4-school cycle
 *   (science > myth > mysticism > arcana), and honor `aggressionTimer` to commit attacks.
 * - Full Hunter Guild F → S contracts, promotion exams with evolved counter-school bosses (C..S),
 *   and active planetary physical constraints.
 */

import {
  hashPhysicsProfile,
  sanitizePhysicsProfile,
  type PlanetaryPhysicsProfile,
} from './planetaryPhysicsAndWorldFactory';
import {
  DeterministicPrng,
  clampFinite,
  fnv1a32Uint,
  sanitizeNonNegativeInt,
} from './prngAndSecurity';
import {
  synthesizeModularCreature,
  type CreatureAssemblyBlueprint,
} from './proceduralLifeAndCityFactory';
import {
  doesSchoolBeat,
  getCounterSchool,
  sanitizeCosmicSchoolId,
  type CosmicSchoolId,
} from './types';

export const HUNTER_GUILD_STORAGE_PREFIX = 'takvin_ai_hunter_v1_' as const;

export const TERRAIN_TYPE_GROUND = 0 as const;
export const TERRAIN_TYPE_WATER = 1 as const;
export const TERRAIN_TYPE_MAGMA = 2 as const;

export type HunterRank = 'F' | 'E' | 'D' | 'C' | 'B' | 'A' | 'S';
export const HUNTER_RANKS: readonly HunterRank[] = Object.freeze([
  'F',
  'E',
  'D',
  'C',
  'B',
  'A',
  'S',
]);

export type SquadRole = 'vanguard' | 'ranged' | 'flanker' | 'support';
export const SQUAD_ROLES: readonly SquadRole[] = Object.freeze([
  'vanguard',
  'ranged',
  'flanker',
  'support',
]);

export type TacticalOrder =
  | 'HOLD'
  | 'ADVANCE'
  | 'ATTACK'
  | 'FLANK'
  | 'RETREAT'
  | 'KITE'
  | 'SUPPORT_ALLY'
  | 'COMMIT_RUSH';

export const TACTICAL_ORDERS: readonly TacticalOrder[] = Object.freeze([
  'HOLD',
  'ADVANCE',
  'ATTACK',
  'FLANK',
  'RETREAT',
  'KITE',
  'SUPPORT_ALLY',
  'COMMIT_RUSH',
]);

export interface TacticalSpatialMap {
  readonly width: number;
  readonly height: number;
  readonly cellSize: number;
  readonly elevations: Float32Array;
  readonly slopesDeg: Float32Array;
  readonly terrainTypes: Uint8Array;
}

export interface TacticalUnitInit {
  readonly x: number;
  readonly y: number;
  readonly maxHp: number;
  readonly hp?: number;
  readonly speedBase?: number;
  readonly jumpRangeBase?: number;
  readonly maxAggressionTime?: number;
  readonly role: SquadRole;
  readonly rank: HunterRank;
  readonly school: CosmicSchoolId;
  readonly isAirborne?: boolean;
}

export interface TacticalUnitSnapshot {
  readonly index: number;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly role: SquadRole;
  readonly rank: HunterRank;
  readonly school: CosmicSchoolId;
  readonly order: TacticalOrder;
  readonly aggressionTimer: number;
  readonly effectiveSpeed: number;
  readonly effectiveJumpRange: number;
  readonly schoolMatchupMul: number;
  readonly alive: boolean;
}

export interface HunterContract {
  readonly contractId: string;
  readonly rank: HunterRank;
  readonly dangerMultiplier: number;
  readonly monsterBlueprint: CreatureAssemblyBlueprint;
  readonly bossSchool: CosmicSchoolId;
  readonly tacticKey: string;
  readonly roleComposition: readonly SquadRole[];
  readonly rewardCredits: number;
  readonly rewardReputation: number;
  readonly rewardMaterials: number;
  readonly estimatedDurationSec: number;
  readonly physicalConstraintKey: string;
}

export interface HunterPromotionExam {
  readonly examId: string;
  readonly currentRank: HunterRank;
  readonly targetRank: HunterRank;
  readonly isMaxRank: boolean;
  readonly requiredPoints: number;
  readonly timeLimitSec: number;
  readonly bossBlueprint: CreatureAssemblyBlueprint;
  readonly bossSchool: CosmicSchoolId;
  readonly isCounterSchoolBoss: boolean;
  readonly bossDangerMultiplier: number;
  readonly tacticKey: string;
  readonly physicalConstraintKey: string;
  readonly constraintSeverity: number;
  readonly constraintParameterKey: string;
}

export interface PromotionAttemptInput {
  readonly currentScore: number;
  readonly bossDefeated: boolean;
  readonly constraintRespected: boolean;
  readonly elapsedSec: number;
}

export interface PromotionEvaluationResult {
  readonly passed: boolean;
  readonly previousRank: HunterRank;
  readonly nextRank: HunterRank;
  readonly promoted: boolean;
  readonly failureReasonKeys: readonly string[];
  readonly reputationDelta: number;
  readonly bonusRewardCredits: number;
}

export interface ScopedHunterGuildState {
  readonly saveId: string;
  readonly realmId: string;
  readonly currentRank: HunterRank;
  readonly totalPoints: number;
  readonly reputation: number;
  readonly completedContracts: number;
  readonly examsPassed: number;
}

interface RankSpec {
  readonly index: number;
  readonly dangerMultiplier: number;
  readonly rewardCreditsBase: number;
  readonly rewardRepBase: number;
  readonly rewardMatBase: number;
  readonly promotionScoreRequired: number;
  readonly examTimeLimitSec: number;
  readonly tacticKey: string;
  readonly squadRoles: readonly SquadRole[];
}

const RANK_SPECS: Readonly<Record<HunterRank, RankSpec>> = Object.freeze({
  F: Object.freeze({
    index: 0,
    dangerMultiplier: 1.0,
    rewardCreditsBase: 120,
    rewardRepBase: 15,
    rewardMatBase: 8,
    promotionScoreRequired: 100,
    examTimeLimitSec: 180,
    tacticKey: 'tactic_rank_f_direct_charge',
    squadRoles: Object.freeze(['vanguard'] as const),
  }),
  E: Object.freeze({
    index: 1,
    dangerMultiplier: 1.35,
    rewardCreditsBase: 210,
    rewardRepBase: 26,
    rewardMatBase: 14,
    promotionScoreRequired: 240,
    examTimeLimitSec: 195,
    tacticKey: 'tactic_rank_e_pair_pressure',
    squadRoles: Object.freeze(['vanguard', 'ranged'] as const),
  }),
  D: Object.freeze({
    index: 2,
    dangerMultiplier: 1.85,
    rewardCreditsBase: 360,
    rewardRepBase: 42,
    rewardMatBase: 24,
    promotionScoreRequired: 460,
    examTimeLimitSec: 210,
    tacticKey: 'tactic_rank_d_mixed_screen',
    squadRoles: Object.freeze(['vanguard', 'ranged', 'support'] as const),
  }),
  C: Object.freeze({
    index: 3,
    dangerMultiplier: 2.55,
    rewardCreditsBase: 620,
    rewardRepBase: 65,
    rewardMatBase: 38,
    promotionScoreRequired: 780,
    examTimeLimitSec: 225,
    tacticKey: 'tactic_rank_c_school_counter',
    squadRoles: Object.freeze(['vanguard', 'flanker', 'ranged'] as const),
  }),
  B: Object.freeze({
    index: 4,
    dangerMultiplier: 3.55,
    rewardCreditsBase: 1050,
    rewardRepBase: 95,
    rewardMatBase: 58,
    promotionScoreRequired: 1200,
    examTimeLimitSec: 240,
    tacticKey: 'tactic_rank_b_pincer_retreat',
    squadRoles: Object.freeze(['vanguard', 'flanker', 'ranged', 'support'] as const),
  }),
  A: Object.freeze({
    index: 5,
    dangerMultiplier: 4.9,
    rewardCreditsBase: 1750,
    rewardRepBase: 140,
    rewardMatBase: 88,
    promotionScoreRequired: 1800,
    examTimeLimitSec: 260,
    tacticKey: 'tactic_rank_a_adaptive_matrix',
    squadRoles: Object.freeze(['vanguard', 'flanker', 'flanker', 'ranged', 'support'] as const),
  }),
  S: Object.freeze({
    index: 6,
    dangerMultiplier: 6.8,
    rewardCreditsBase: 2900,
    rewardRepBase: 220,
    rewardMatBase: 135,
    promotionScoreRequired: 2600,
    examTimeLimitSec: 300,
    tacticKey: 'tactic_rank_s_apex_doctrine',
    squadRoles: Object.freeze(['vanguard', 'flanker', 'flanker', 'ranged', 'ranged', 'support'] as const),
  }),
});

export function getHunterRankIndex(rank: HunterRank): number {
  return RANK_SPECS[rank]?.index ?? 0;
}

export function getNextHunterRank(rank: HunterRank): HunterRank {
  const idx = getHunterRankIndex(rank);
  if (idx >= HUNTER_RANKS.length - 1) return 'S';
  return HUNTER_RANKS[idx + 1];
}

function roleToIndex(role: SquadRole): number {
  switch (role) {
    case 'ranged':
      return 1;
    case 'flanker':
      return 2;
    case 'support':
      return 3;
    default:
      return 0;
  }
}

function indexToRole(idx: number): SquadRole {
  return SQUAD_ROLES[idx] ?? 'vanguard';
}

function indexToOrder(idx: number): TacticalOrder {
  return TACTICAL_ORDERS[idx] ?? 'HOLD';
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * Checks whether a grid cell is passable for a ground unit under planetary physics.
 * O(1) direct typed-array read; zero allocation; no raycasts.
 */
export function isCellWalkable(
  map: TacticalSpatialMap,
  gx: number,
  gy: number,
  maxWalkableSlopeDeg: number,
): boolean {
  if (gx < 0 || gy < 0 || gx >= map.width || gy >= map.height) return false;
  const idx = gy * map.width + gx;
  if (map.terrainTypes[idx] === TERRAIN_TYPE_MAGMA) return false;
  const slope = map.slopesDeg[idx];
  if (!Number.isFinite(slope) || slope > maxWalkableSlopeDeg) return false;
  return true;
}

/**
 * Creates a clean flat ground spatial map (useful for callers and unit tests).
 */
export function createTacticalSpatialMap(
  width: number,
  height: number,
  cellSize = 1.0,
): TacticalSpatialMap {
  const w = Math.max(4, Math.min(256, Math.floor(Number.isFinite(width) ? width : 16)));
  const h = Math.max(4, Math.min(256, Math.floor(Number.isFinite(height) ? height : 16)));
  const cs = clampFinite(cellSize, 0.25, 32, 1.0);
  const len = w * h;
  return {
    width: w,
    height: h,
    cellSize: cs,
    elevations: new Float32Array(len),
    slopesDeg: new Float32Array(len),
    terrainTypes: new Uint8Array(len),
  };
}

/**
 * Zero-Allocation Structure-of-Arrays (SoA) tactical brain for enemy squads.
 * Safe to step inside a 60 FPS loop (16.6ms budget) with zero GC churn.
 */
export class TacticalEnemySquadAI {
  public readonly capacity: number;

  public readonly posX: Float32Array;
  public readonly posY: Float32Array;
  public readonly velX: Float32Array;
  public readonly velY: Float32Array;
  public readonly hp: Float32Array;
  public readonly maxHp: Float32Array;
  public readonly speedBase: Float32Array;
  public readonly jumpRangeBase: Float32Array;
  public readonly aggressionTimer: Float32Array;
  public readonly maxAggressionTime: Float32Array;
  public readonly effectiveSpeed: Float32Array;
  public readonly effectiveJumpRange: Float32Array;
  public readonly schoolMatchupMul: Float32Array;

  public readonly role: Uint8Array;
  public readonly rankIndex: Uint8Array;
  public readonly school: Uint8Array;
  public readonly order: Uint8Array;
  public readonly alive: Uint8Array;
  public readonly isAirborne: Uint8Array;

  private activeCount = 0;

  constructor(maxUnits = 64) {
    const cap = Math.floor(clampFinite(maxUnits, 1, 512, 64));
    this.capacity = cap;

    this.posX = new Float32Array(cap);
    this.posY = new Float32Array(cap);
    this.velX = new Float32Array(cap);
    this.velY = new Float32Array(cap);
    this.hp = new Float32Array(cap);
    this.maxHp = new Float32Array(cap);
    this.speedBase = new Float32Array(cap);
    this.jumpRangeBase = new Float32Array(cap);
    this.aggressionTimer = new Float32Array(cap);
    this.maxAggressionTime = new Float32Array(cap);
    this.effectiveSpeed = new Float32Array(cap);
    this.effectiveJumpRange = new Float32Array(cap);
    this.schoolMatchupMul = new Float32Array(cap);

    this.role = new Uint8Array(cap);
    this.rankIndex = new Uint8Array(cap);
    this.school = new Uint8Array(cap);
    this.order = new Uint8Array(cap);
    this.alive = new Uint8Array(cap);
    this.isAirborne = new Uint8Array(cap);
  }

  public getActiveCount(): number {
    return this.activeCount;
  }

  public resetSquad(units: readonly TacticalUnitInit[]): number {
    const n = Math.min(this.capacity, units.length);
    this.activeCount = n;

    for (let i = 0; i < n; i += 1) {
      const u = units[i];
      const maxHp = clampFinite(u.maxHp, 1, 1_000_000, 100);
      this.posX[i] = clampFinite(u.x, -4096, 4096, 0);
      this.posY[i] = clampFinite(u.y, -4096, 4096, 0);
      this.velX[i] = 0;
      this.velY[i] = 0;
      this.maxHp[i] = maxHp;
      this.hp[i] = clampFinite(u.hp ?? maxHp, 0, maxHp, maxHp);
      this.speedBase[i] = clampFinite(u.speedBase, 0.5, 25, 4.0);
      this.jumpRangeBase[i] = clampFinite(u.jumpRangeBase, 0.5, 25, 3.0);
      this.aggressionTimer[i] = 0;
      this.maxAggressionTime[i] = clampFinite(u.maxAggressionTime, 1.0, 20.0, 5.5);
      this.effectiveSpeed[i] = this.speedBase[i];
      this.effectiveJumpRange[i] = this.jumpRangeBase[i];
      this.schoolMatchupMul[i] = 1.0;

      this.role[i] = roleToIndex(u.role);
      this.rankIndex[i] = getHunterRankIndex(u.rank);
      this.school[i] = sanitizeCosmicSchoolId(u.school, 0);
      this.order[i] = 0;
      this.alive[i] = this.hp[i] > 0 ? 1 : 0;
      this.isAirborne[i] = u.isAirborne ? 1 : 0;
    }

    return n;
  }

  /**
   * Zero-Allocation tactical simulation step.
   * Contains NO `new`, NO object/array literals, NO closures, NO raycasts.
   */
  public stepSquadZeroAlloc(
    dtSec: number,
    playerX: number,
    playerY: number,
    playerSchool: CosmicSchoolId,
    physics: PlanetaryPhysicsProfile,
    map: TacticalSpatialMap,
  ): void {
    const safeDt = dtSec > 0 && Number.isFinite(dtSec) ? (dtSec > 0.2 ? 0.2 : dtSec) : 0;
    if (safeDt === 0) return;

    const px = Number.isFinite(playerX) ? playerX : 0;
    const py = Number.isFinite(playerY) ? playerY : 0;
    const pSchool = sanitizeCosmicSchoolId(playerSchool, 0);

    const grav =
      Number.isFinite(physics.gravityG) && physics.gravityG >= 0.3
        ? physics.gravityG > 2.8
          ? 2.8
          : physics.gravityG
        : 1.0;
    const maxSlope =
      Number.isFinite(physics.maxWalkableSlopeDeg)
        ? physics.maxWalkableSlopeDeg < 15
          ? 15
          : physics.maxWalkableSlopeDeg > 55
            ? 55
            : physics.maxWalkableSlopeDeg
        : 36;
    const viscosity =
      Number.isFinite(physics.fluidViscosity) && physics.fluidViscosity >= 0.2
        ? physics.fluidViscosity > 3.0
          ? 3.0
          : physics.fluidViscosity
        : 1.0;

    const gravitySpeedFactor = 1.0 / (0.65 + grav * 0.35);
    const gravityJumpFactor = 1.0 / Math.sqrt(grav);

    const invCell = 1.0 / (map.cellSize > 0.01 ? map.cellSize : 1.0);
    const mapW = map.width;
    const mapH = map.height;
    const maxWorldX = mapW * map.cellSize - 0.001;
    const maxWorldY = mapH * map.cellSize - 0.001;

    const count = this.activeCount;
    for (let i = 0; i < count; i += 1) {
      if (this.alive[i] === 0) continue;
      if (this.hp[i] <= 0) {
        this.alive[i] = 0;
        this.velX[i] = 0;
        this.velY[i] = 0;
        continue;
      }

      const ux = this.posX[i];
      const uy = this.posY[i];
      const dx = px - ux;
      const dy = py - uy;
      const distSq = dx * dx + dy * dy;
      const dist = distSq > 1e-6 ? Math.sqrt(distSq) : 0.001;
      const dirX = dx / dist;
      const dirY = dy / dist;

      const gxCurr = Math.floor(ux * invCell);
      const gyCurr = Math.floor(uy * invCell);
      const clampedGxCurr = gxCurr < 0 ? 0 : gxCurr >= mapW ? mapW - 1 : gxCurr;
      const clampedGyCurr = gyCurr < 0 ? 0 : gyCurr >= mapH ? mapH - 1 : gyCurr;
      const currCellIdx = clampedGyCurr * mapW + clampedGxCurr;
      const inWater = map.terrainTypes[currCellIdx] === TERRAIN_TYPE_WATER && this.isAirborne[i] === 0;
      const fluidFactor = inWater ? 1.0 / (0.65 + viscosity * 0.55) : 1.0;

      const effSpeed = this.speedBase[i] * gravitySpeedFactor * fluidFactor;
      const effJump = this.jumpRangeBase[i] * gravityJumpFactor;
      this.effectiveSpeed[i] = effSpeed;
      this.effectiveJumpRange[i] = effJump;

      // 4-school cycle matchup (0 > 1 > 2 > 3 > 0)
      const uSchool = this.school[i] as CosmicSchoolId;
      let matchup = 1.0;
      if (doesSchoolBeat(uSchool, pSchool)) matchup = 1.3;
      else if (doesSchoolBeat(pSchool, uSchool)) matchup = 0.78;
      this.schoolMatchupMul[i] = matchup;

      const hpRatio = this.hp[i] / this.maxHp[i];
      const rIdx = this.rankIndex[i];
      const uRole = this.role[i];
      let aggTimer = this.aggressionTimer[i];
      const maxAgg = this.maxAggressionTime[i];

      // Determine tactical order (0:HOLD, 1:ADVANCE, 2:ATTACK, 3:FLANK, 4:RETREAT, 5:KITE, 6:SUPPORT_ALLY, 7:COMMIT_RUSH)
      let ord = 1; // ADVANCE
      let moveX = dirX;
      let moveY = dirY;

      const mustCommit = aggTimer >= maxAgg;

      if (mustCommit && rIdx >= 4) {
        // Anti-attrition rule: high-rank units stop kiting/retreating when aggressionTimer expires
        ord = 7; // COMMIT_RUSH
        moveX = dirX;
        moveY = dirY;
        if (dist <= 2.2) {
          aggTimer = 0;
        }
      } else if (rIdx <= 1) {
        // Ranks F & E: direct, simple charge
        if (dist <= 1.8) {
          ord = 2; // ATTACK
          moveX = 0;
          moveY = 0;
          aggTimer = 0;
        } else {
          ord = 1; // ADVANCE
          moveX = dirX;
          moveY = dirY;
          aggTimer += safeDt;
        }
      } else if (rIdx <= 3) {
        // Ranks D & C: role-aware spacing
        if (uRole === 1 && dist < 4.5) {
          ord = 5; // KITE
          moveX = -dirX;
          moveY = -dirY;
          aggTimer += safeDt;
        } else if (uRole === 3 && hpRatio < 0.75) {
          ord = 6; // SUPPORT_ALLY
          moveX = -dirX * 0.5;
          moveY = -dirY * 0.5;
          aggTimer += safeDt;
        } else if (uRole === 2 && dist > 2.0 && dist < 8.5) {
          ord = 3; // FLANK
          const sign = (i & 1) === 0 ? 1 : -1;
          moveX = dirX * 0.55 - dirY * 0.83 * sign;
          moveY = dirY * 0.55 + dirX * 0.83 * sign;
          aggTimer += safeDt;
        } else if (dist <= 2.0) {
          ord = 2; // ATTACK
          moveX = 0;
          moveY = 0;
          aggTimer = 0;
        } else {
          ord = 1;
          moveX = dirX;
          moveY = dirY;
          aggTimer += safeDt;
        }
      } else {
        // Ranks B, A, S: full adaptive tactics with low-HP retreat, school awareness & flanking
        const retreatThreshold = matchup < 0.9 ? 0.45 : 0.34;
        if (hpRatio <= retreatThreshold) {
          ord = 4; // RETREAT
          moveX = -dirX;
          moveY = -dirY;
          aggTimer += safeDt * 1.15;
        } else if (uRole === 2) {
          ord = 3; // FLANK
          const sign = (i & 1) === 0 ? 1 : -1;
          moveX = dirX * 0.45 - dirY * 0.89 * sign;
          moveY = dirY * 0.45 + dirX * 0.89 * sign;
          aggTimer += safeDt;
        } else if (uRole === 1 && dist < 5.5) {
          ord = 5; // KITE
          const strafe = (i & 1) === 0 ? 0.35 : -0.35;
          moveX = -dirX * 0.9 + dirY * strafe;
          moveY = -dirY * 0.9 - dirX * strafe;
          aggTimer += safeDt;
        } else if (uRole === 3) {
          ord = 6; // SUPPORT_ALLY
          moveX = dist < 6.0 ? -dirX * 0.6 : dirX * 0.4;
          moveY = dist < 6.0 ? -dirY * 0.6 : dirY * 0.4;
          aggTimer += safeDt;
        } else if (matchup < 0.9 && dist > 2.4 && dist < 7.0) {
          ord = 3; // Out-matched vanguard flanks instead of blindly trading
          const sign = (i & 1) === 0 ? 1 : -1;
          moveX = dirX * 0.45 - dirY * 0.89 * sign;
          moveY = dirY * 0.45 + dirX * 0.89 * sign;
          aggTimer += safeDt;
        } else if (dist <= 2.1) {
          ord = 2; // ATTACK
          moveX = 0;
          moveY = 0;
          aggTimer = 0;
        } else {
          ord = 1; // ADVANCE
          moveX = dirX;
          moveY = dirY;
          aggTimer += safeDt;
        }
      }

      // Normalize move vector if non-zero
      const mLenSq = moveX * moveX + moveY * moveY;
      if (mLenSq > 1e-6) {
        const mLen = Math.sqrt(mLenSq);
        moveX /= mLen;
        moveY /= mLen;
      }

      // Candidate step with physics-aware ground navigation (no magma, no slope > maxSlope)
      const stepDist = effSpeed * safeDt;
      let nextX = ux + moveX * stepDist;
      let nextY = uy + moveY * stepDist;
      let vx = moveX * effSpeed;
      let vy = moveY * effSpeed;

      if (this.isAirborne[i] === 0 && mLenSq > 1e-6) {
        const tgtGx = Math.floor(nextX * invCell);
        const tgtGy = Math.floor(nextY * invCell);
        if (!isCellWalkable(map, tgtGx, tgtGy, maxSlope)) {
          // Try steering along left tangent, then right tangent, then hold safely
          const leftX = -moveY;
          const leftY = moveX;
          const lNx = ux + leftX * stepDist;
          const lNy = uy + leftY * stepDist;
          const rNx = ux - leftX * stepDist;
          const rNy = uy - leftY * stepDist;

          if (isCellWalkable(map, Math.floor(lNx * invCell), Math.floor(lNy * invCell), maxSlope)) {
            nextX = lNx;
            nextY = lNy;
            vx = leftX * effSpeed;
            vy = leftY * effSpeed;
          } else if (isCellWalkable(map, Math.floor(rNx * invCell), Math.floor(rNy * invCell), maxSlope)) {
            nextX = rNx;
            nextY = rNy;
            vx = -leftX * effSpeed;
            vy = -leftY * effSpeed;
          } else {
            nextX = ux;
            nextY = uy;
            vx = 0;
            vy = 0;
            ord = 0; // HOLD safely before hazard
          }
        }
      }

      // Clamp to world boundaries
      if (nextX < 0) nextX = 0;
      else if (nextX > maxWorldX) nextX = maxWorldX;
      if (nextY < 0) nextY = 0;
      else if (nextY > maxWorldY) nextY = maxWorldY;

      this.posX[i] = nextX;
      this.posY[i] = nextY;
      this.velX[i] = vx;
      this.velY[i] = vy;
      this.order[i] = ord;
      this.aggressionTimer[i] = aggTimer;
    }
  }

  public getUnitSnapshot(index: number): TacticalUnitSnapshot {
    const i = sanitizeNonNegativeInt(index, Math.max(0, this.capacity - 1), 0);
    const rIdx = this.rankIndex[i];
    return {
      index: i,
      x: round3(this.posX[i]),
      y: round3(this.posY[i]),
      vx: round3(this.velX[i]),
      vy: round3(this.velY[i]),
      hp: round2(this.hp[i]),
      maxHp: round2(this.maxHp[i]),
      role: indexToRole(this.role[i]),
      rank: HUNTER_RANKS[rIdx] ?? 'F',
      school: sanitizeCosmicSchoolId(this.school[i], 0),
      order: indexToOrder(this.order[i]),
      aggressionTimer: round3(this.aggressionTimer[i]),
      effectiveSpeed: round3(this.effectiveSpeed[i]),
      effectiveJumpRange: round3(this.effectiveJumpRange[i]),
      schoolMatchupMul: round3(this.schoolMatchupMul[i]),
      alive: this.alive[i] === 1,
    };
  }
}

/**
 * Selects the dominant active physical constraint from the host planet's physics.
 */
function pickPlanetaryConstraint(physics: PlanetaryPhysicsProfile): {
  key: string;
  parameterKey: string;
  severity: number;
} {
  const p = sanitizePhysicsProfile(physics);
  const candidates = [
    { key: 'constraint_high_gravity', parameterKey: 'gravityG', severity: clampFinite((p.gravityG - 1.0) / 1.8, 0, 1, 0) },
    { key: 'constraint_low_gravity', parameterKey: 'gravityG', severity: clampFinite((1.0 - p.gravityG) / 0.7, 0, 1, 0) },
    { key: 'constraint_thin_atmosphere', parameterKey: 'atmosphereDensity', severity: clampFinite((0.85 - p.atmosphereDensity) / 0.75, 0, 1, 0) },
    { key: 'constraint_extreme_heat', parameterKey: 'surfaceTempC', severity: clampFinite((p.surfaceTempC - 35) / 145, 0, 1, 0) },
    { key: 'constraint_extreme_cold', parameterKey: 'surfaceTempC', severity: clampFinite((-p.surfaceTempC) / 120, 0, 1, 0) },
    { key: 'constraint_viscous_fluid', parameterKey: 'fluidViscosity', severity: clampFinite((p.fluidViscosity - 1.2) / 1.8, 0, 1, 0) },
    { key: 'constraint_seismic_instability', parameterKey: 'tectonicStability', severity: clampFinite(1 - p.tectonicStability, 0, 1, 0) },
    { key: 'constraint_origin_surge', parameterKey: 'originEnergyDensity', severity: clampFinite((p.originEnergyDensity - 1.1) / 1.4, 0, 1, 0) },
  ];

  let best = candidates[0];
  for (let i = 1; i < candidates.length; i += 1) {
    if (candidates[i].severity > best.severity) {
      best = candidates[i];
    }
  }
  return {
    key: best.key,
    parameterKey: best.parameterKey,
    severity: round3(clampFinite(Math.max(0.2, best.severity), 0.2, 1.0, 0.35)),
  };
}

/**
 * Generates a balanced, rank-scaled Hunter Guild contract using `synthesizeModularCreature`.
 */
export function generateHunterContract(
  rank: HunterRank,
  physics: PlanetaryPhysicsProfile,
  playerDominantSchool: CosmicSchoolId,
  prng: DeterministicPrng,
): HunterContract {
  const safeRank: HunterRank = RANK_SPECS[rank] ? rank : 'F';
  const spec = RANK_SPECS[safeRank];
  const p = sanitizePhysicsProfile(physics);
  const pSchool = sanitizeCosmicSchoolId(playerDominantSchool, 0);
  const monsterSeed = prng.nextUint32();

  // From rank C upward, monsters lean toward countering player's dominant school
  const bossSchool: CosmicSchoolId =
    spec.index >= 3 && prng.next() < 0.65
      ? getCounterSchool(pSchool)
      : sanitizeCosmicSchoolId(prng.nextInt(0, 4), 0);

  const monsterBlueprint = synthesizeModularCreature(monsterSeed, p, bossSchool);
  const constraint = pickPlanetaryConstraint(p);
  const physHazardMul = round3(clampFinite(0.9 + constraint.severity * 0.45, 0.9, 1.45, 1.0));
  const dangerMultiplier = round3(clampFinite(spec.dangerMultiplier * physHazardMul * prng.nextRange(0.92, 1.1), 0.85, 12.0, 1.0));

  const rewardCredits = Math.round(spec.rewardCreditsBase * physHazardMul * prng.nextRange(0.92, 1.12));
  const rewardReputation = Math.round(spec.rewardRepBase * prng.nextRange(0.95, 1.15));
  const rewardMaterials = Math.round(spec.rewardMatBase * physHazardMul * prng.nextRange(0.9, 1.15));
  const estimatedDurationSec = Math.round(clampFinite(75 + spec.index * 22 + constraint.severity * 30, 60, 300, 120));

  return {
    contractId: `cnt_${safeRank}_${fnv1a32Uint(`${safeRank}:${monsterSeed}:${hashPhysicsProfile(p)}`).toString(16).padStart(8, '0')}`,
    rank: safeRank,
    dangerMultiplier,
    monsterBlueprint,
    bossSchool,
    tacticKey: spec.tacticKey,
    roleComposition: [...spec.squadRoles],
    rewardCredits,
    rewardReputation,
    rewardMaterials,
    estimatedDurationSec,
    physicalConstraintKey: constraint.key,
  };
}

/**
 * Generates a dedicated Hunter promotion exam (`F->E` through `A->S`, plus `S` mastery).
 * Ranks C and above always feature an evolved boss using the player's counter-school.
 */
export function generatePromotionExam(
  currentRank: HunterRank,
  physics: PlanetaryPhysicsProfile,
  playerDominantSchool: CosmicSchoolId,
  prng: DeterministicPrng,
): HunterPromotionExam {
  const safeRank: HunterRank = RANK_SPECS[currentRank] ? currentRank : 'F';
  const spec = RANK_SPECS[safeRank];
  const targetRank = getNextHunterRank(safeRank);
  const isMaxRank = safeRank === 'S';
  const p = sanitizePhysicsProfile(physics);
  const pSchool = sanitizeCosmicSchoolId(playerDominantSchool, 0);

  const isCounterSchoolBoss = spec.index >= 3; // C, B, A, S
  const bossSchool: CosmicSchoolId = isCounterSchoolBoss
    ? getCounterSchool(pSchool)
    : sanitizeCosmicSchoolId(prng.nextInt(0, 4), 0);

  const examSeed = prng.nextUint32();
  const bossBlueprint = synthesizeModularCreature(examSeed, p, bossSchool);
  const constraint = pickPlanetaryConstraint(p);
  const bossDangerMultiplier = round3(
    clampFinite(spec.dangerMultiplier * (isCounterSchoolBoss ? 1.55 : 1.32) * (0.95 + constraint.severity * 0.3), 1.15, 16.0, 1.5),
  );

  return {
    examId: `exm_${safeRank}_${targetRank}_${fnv1a32Uint(`${safeRank}:${targetRank}:${examSeed}:${hashPhysicsProfile(p)}`).toString(16).padStart(8, '0')}`,
    currentRank: safeRank,
    targetRank,
    isMaxRank,
    requiredPoints: spec.promotionScoreRequired,
    timeLimitSec: spec.examTimeLimitSec,
    bossBlueprint,
    bossSchool,
    isCounterSchoolBoss,
    bossDangerMultiplier,
    tacticKey: `exam_${spec.tacticKey}`,
    physicalConstraintKey: constraint.key,
    constraintSeverity: constraint.severity,
    constraintParameterKey: constraint.parameterKey,
  };
}

/**
 * Deterministically evaluates a Hunter Guild promotion exam attempt.
 */
export function evaluatePromotionResult(
  exam: HunterPromotionExam,
  attempt: PromotionAttemptInput,
): PromotionEvaluationResult {
  const score = clampFinite(attempt.currentScore, 0, 1_000_000, 0);
  const elapsedSec = clampFinite(attempt.elapsedSec, 0, 86_400, 9999);
  const failures: string[] = [];

  if (score < exam.requiredPoints) {
    failures.push('fail_insufficient_points');
  }
  if (!attempt.bossDefeated) {
    failures.push('fail_boss_not_defeated');
  }
  if (!attempt.constraintRespected) {
    failures.push('fail_constraint_violated');
  }
  if (elapsedSec > exam.timeLimitSec) {
    failures.push('fail_time_limit_exceeded');
  }

  const passed = failures.length === 0;
  const promoted = passed && !exam.isMaxRank && exam.targetRank !== exam.currentRank;
  const targetSpec = RANK_SPECS[exam.targetRank];

  return {
    passed,
    previousRank: exam.currentRank,
    nextRank: passed ? exam.targetRank : exam.currentRank,
    promoted,
    failureReasonKeys: failures,
    reputationDelta: passed ? targetSpec.rewardRepBase : -Math.max(4, Math.round(targetSpec.rewardRepBase * 0.15)),
    bonusRewardCredits: passed ? Math.round(targetSpec.rewardCreditsBase * 1.4) : 0,
  };
}

export function buildHunterGuildStorageKey(saveId: string, realmId: string): string {
  const safeSave = typeof saveId === 'string' && saveId.trim().length > 0 ? saveId.trim() : 'default';
  const safeRealm = typeof realmId === 'string' && realmId.trim().length > 0 ? realmId.trim() : 'home';
  return `${HUNTER_GUILD_STORAGE_PREFIX}${safeSave}_${safeRealm}`;
}

export function saveHunterGuildStateToStorage(state: ScopedHunterGuildState): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        buildHunterGuildStorageKey(state.saveId, state.realmId),
        JSON.stringify(state),
      );
      return true;
    }
  } catch {
    // Ignore storage quota errors
  }
  return false;
}

export function loadHunterGuildStateFromStorage(
  saveId: string,
  realmId: string,
): ScopedHunterGuildState {
  const safeSave = typeof saveId === 'string' && saveId.trim().length > 0 ? saveId.trim() : 'default';
  const safeRealm = typeof realmId === 'string' && realmId.trim().length > 0 ? realmId.trim() : 'home';
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(buildHunterGuildStorageKey(safeSave, safeRealm));
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ScopedHunterGuildState>;
        const rank: HunterRank =
          parsed.currentRank && RANK_SPECS[parsed.currentRank] ? parsed.currentRank : 'F';
        return {
          saveId: safeSave,
          realmId: safeRealm,
          currentRank: rank,
          totalPoints: sanitizeNonNegativeInt(parsed.totalPoints, 10_000_000, 0),
          reputation: sanitizeNonNegativeInt(parsed.reputation, 10_000_000, 0),
          completedContracts: sanitizeNonNegativeInt(parsed.completedContracts, 1_000_000, 0),
          examsPassed: sanitizeNonNegativeInt(parsed.examsPassed, 1000, 0),
        };
      }
    }
  } catch {
    // Recover cleanly with fresh F-rank guild state
  }
  return {
    saveId: safeSave,
    realmId: safeRealm,
    currentRank: 'F',
    totalPoints: 0,
    reputation: 0,
    completedContracts: 0,
    examsPassed: 0,
  };
}

export function clearHunterGuildStorageForSave(saveId: string): number {
  const cleanSaveId = typeof saveId === 'string' ? saveId.trim() : '';
  if (!cleanSaveId) return 0;
  let removed = 0;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const prefix = `${HUNTER_GUILD_STORAGE_PREFIX}${cleanSaveId}_`;
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(prefix)) keysToRemove.push(k);
      }
      for (let i = 0; i < keysToRemove.length; i += 1) {
        window.localStorage.removeItem(keysToRemove[i]);
        removed += 1;
      }
    }
  } catch {
    // Ignore storage cleanup errors
  }
  return removed;
}
