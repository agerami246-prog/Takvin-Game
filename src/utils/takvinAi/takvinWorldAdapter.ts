/**
 * TakvinGenesisAI (Phase 3) — Dual 3D Coordinate Adapter, Hunter Guild Bridge,
 * and Scoped HITL Proposal Decision Store.
 *
 * - Pure TypeScript, SSR-safe, zero eval, zero DOM/WebGL dependencies in math paths.
 * - Matches real repository constants from `src/components/Planet3D.tsx`:
 *   `DAO_MANIFESTATION_PLANET_RADIUS = 420`, `VILLAGE_RADIUS = 8.4`.
 * - Matches real repository types from `src/utils/hunterGuildEngine.ts`:
 *   `HuntContractSpec`, `HunterRankTier`, and `EndlessHunterMission`.
 * - Zero-allocation coordinate transforms using caller-supplied `out` buffers
 *   and `clampFinite` anti-poisoning protection (safe inside 16.6ms / 60 FPS budgets).
 */

import type { EndlessHunterMission } from '../heroHunterDungeonBalanceEngine';
import type { HuntContractSpec, HunterRankTier } from '../hunterGuildEngine';
import { sanitizePhysicsProfile, type PlanetaryPhysicsProfile } from './planetaryPhysicsAndWorldFactory';
import { clampFinite, sanitizeNonNegativeInt } from './prngAndSecurity';
import {
  TERRAIN_TYPE_GROUND,
  TERRAIN_TYPE_MAGMA,
  TERRAIN_TYPE_WATER,
  type HunterContract,
  type HunterPromotionExam,
  type TacticalSpatialMap,
} from './tacticalEnemyAndHunterEngine';
import {
  translateConstraintFa,
  translateCreatureArchetypeFa,
  translateRankFa,
  translateSchoolFa,
  translateTacticFa,
} from './takvinAiNarrativeDictionary';
import {
  SPATIAL_BUFFER_LEN,
  SPATIAL_CHANNELS,
  SPATIAL_GRID_SIZE,
  type AiActionProposal,
  type CosmicSchoolId,
} from './types';

/** Real sphere radius used by `Planet3D.tsx` (`DAO_MANIFESTATION_PLANET_RADIUS`). */
export const DEFAULT_PLANET3D_RADIUS = 420 as const;

/** Real village plateau radius used by `Planet3D.tsx` (`VILLAGE_RADIUS`). */
export const DEFAULT_VILLAGE_RADIUS = 8.4 as const;

/** Channel indices inside the 32×32×4 Float32Array spatial perception grid. */
export const SPATIAL_CH_MOISTURE = 0 as const;
export const SPATIAL_CH_HAZARD = 1 as const;
export const SPATIAL_CH_SLOPE_NORM = 2 as const;
export const SPATIAL_CH_IMPASSABLE = 3 as const;

/** Scoped localStorage prefix for HITL Architect proposal decisions (saveId + realmId). */
export const ARCHITECT_PROPOSAL_DECISIONS_PREFIX = 'takvin_ai_hitl_decisions_v1_' as const;
export const MAX_ARCHITECT_DECISIONS_PER_SCOPE = 128 as const;

const TWO_PI = Math.PI * 2;
const HALF_PI = Math.PI * 0.5;
const GRID_MAX_IDX = SPATIAL_GRID_SIZE - 1;
const INV_TWO_PI = 1 / TWO_PI;
const INV_PI = 1 / Math.PI;

export interface GridCellOut {
  gx: number;
  gy: number;
}

export interface WorldPosOut {
  x: number;
  y: number;
  z: number;
}

export type SpatialGridTarget = Float32Array | TacticalSpatialMap;

export type ArchitectProposalDecision = 'approved' | 'rejected';

export interface ArchitectProposalDecisionRecord {
  readonly proposalId: string;
  readonly action: 'PROPOSE_EMERGENT_BUILDING' | 'PROPOSE_REACTIVE_JOB';
  readonly decision: ArchitectProposalDecision;
  readonly decidedAtMs: number;
  readonly reasonKey?: string;
}

export interface GuildPromotionChallenge {
  readonly examId: string;
  readonly currentRank: HunterRankTier;
  readonly targetRank: HunterRankTier;
  readonly isMaxRank: boolean;
  readonly requiredPoints: number;
  readonly timeLimitSec: number;
  readonly isCounterSchoolBoss: boolean;
  readonly bossSchool: CosmicSchoolId;
  readonly bossSchoolLabelFa: string;
  readonly constraintKey: string;
  readonly constraintTitleFa: string;
  readonly constraintDescriptionFa: string;
  readonly constraintSeverity: number;
  readonly bossArchetypeFa: string;
  readonly titleFa: string;
  readonly summaryFa: string;
  readonly contract: HuntContractSpec;
  readonly mission: EndlessHunterMission;
}

export function createGridCellOut(): GridCellOut {
  return { gx: 0, gy: 0 };
}

export function createWorldPosOut(): WorldPosOut {
  return { x: 0, y: 0, z: 0 };
}

function normalizePlanetRadius(planetRadius: number): number {
  return clampFinite(planetRadius, 0.5, 100_000, DEFAULT_PLANET3D_RADIUS);
}

/**
 * Zero-Allocation spherical conversion: `Planet3D` world `(x, y, z)` → `32×32` grid cell.
 * Mutates `out` in place and returns `out`. Never allocates objects or produces `NaN`.
 */
export function worldToSpatialGrid(
  x: number,
  y: number,
  z: number,
  planetRadius: number,
  out: GridCellOut,
): GridCellOut {
  const sx = Number.isFinite(x) ? x : 0;
  const sy = Number.isFinite(y) ? y : 0;
  const sz = Number.isFinite(z) ? z : 0;
  // Radius guard keeps contract symmetrical even if callers pass corrupted scale
  normalizePlanetRadius(planetRadius);

  const lenSq = sx * sx + sy * sy + sz * sz;
  if (!Number.isFinite(lenSq) || lenSq <= 1e-12) {
    // Degenerate origin maps deterministically to equator center
    out.gx = SPATIAL_GRID_SIZE >> 1;
    out.gy = SPATIAL_GRID_SIZE >> 1;
    return out;
  }

  const invLen = 1 / Math.sqrt(lenSq);
  const nx = sx * invLen;
  let ny = sy * invLen;
  const nz = sz * invLen;

  if (ny < -1) ny = -1;
  else if (ny > 1) ny = 1;

  const lat = Math.asin(ny);
  const lon = Math.atan2(nz, nx);

  const u = (lon + Math.PI) * INV_TWO_PI;
  const v = (HALF_PI - lat) * INV_PI;

  let gx = Math.floor(u * SPATIAL_GRID_SIZE);
  let gy = Math.floor(v * SPATIAL_GRID_SIZE);

  if (gx < 0) gx = 0;
  else if (gx > GRID_MAX_IDX) gx = GRID_MAX_IDX;
  if (gy < 0) gy = 0;
  else if (gy > GRID_MAX_IDX) gy = GRID_MAX_IDX;

  out.gx = gx;
  out.gy = gy;
  return out;
}

/**
 * Zero-Allocation inverse spherical conversion: `32×32` grid cell → `Planet3D` surface `(x, y, z)`.
 * Uses cell centers `(gx + 0.5, gy + 0.5)` so every cell round-trips strictly back to itself.
 */
export function spatialGridToWorld(
  gx: number,
  gy: number,
  planetRadius: number,
  out: WorldPosOut,
): WorldPosOut {
  const safeGx = Math.floor(clampFinite(gx, 0, GRID_MAX_IDX, 0));
  const safeGy = Math.floor(clampFinite(gy, 0, GRID_MAX_IDX, 0));
  const r = normalizePlanetRadius(planetRadius);

  const u = (safeGx + 0.5) / SPATIAL_GRID_SIZE;
  const v = (safeGy + 0.5) / SPATIAL_GRID_SIZE;

  const lon = u * TWO_PI - Math.PI;
  const lat = HALF_PI - v * Math.PI;
  const cosLat = Math.cos(lat);

  out.x = r * cosLat * Math.cos(lon);
  out.y = r * Math.sin(lat);
  out.z = r * cosLat * Math.sin(lon);
  return out;
}

function isTacticalSpatialMap(target: SpatialGridTarget): target is TacticalSpatialMap {
  return !(target instanceof Float32Array);
}

/**
 * Zero-Allocation hazard sync onto either:
 * - `Float32Array` (`32×32×4` AI spatial perception buffer), OR
 * - `TacticalSpatialMap` (SoA enemy navigation grid).
 *
 * Returns a finite scalar hazard score in `[0, 1]` (`1.0` for magma or impassable slope).
 */
export function syncTerrainHazardToGrid(
  spatialGrid: SpatialGridTarget,
  gx: number,
  gy: number,
  moisture: number,
  isMagma: boolean,
  slopeDeg: number,
  maxWalkableSlopeDeg: number,
): number {
  const safeMoisture = clampFinite(moisture, 0, 1, 0);
  const safeSlope = clampFinite(slopeDeg, 0, 90, 0);
  const safeMaxSlope = clampFinite(maxWalkableSlopeDeg, 15, 55, 36);
  const magma = Boolean(isMagma);
  const slopeBlocked = safeSlope > safeMaxSlope;
  const blocked = magma || slopeBlocked;

  const slopeNorm = clampFinite(safeSlope / 90, 0, 1, 0);
  const slopeRatio = safeMaxSlope > 0 ? clampFinite(safeSlope / safeMaxSlope, 0, 1, 0) : 1;
  const hazardScore = magma
    ? 1.0
    : slopeBlocked
      ? Math.max(0.85, clampFinite(0.75 + (safeSlope - safeMaxSlope) / 60, 0.85, 1.0, 0.9))
      : clampFinite(slopeRatio * 0.45 + (safeMoisture > 0.7 ? 0.12 : 0), 0, 0.79, 0);

  if (isTacticalSpatialMap(spatialGrid)) {
    const safeGx = Math.floor(clampFinite(gx, 0, spatialGrid.width - 1, 0));
    const safeGy = Math.floor(clampFinite(gy, 0, spatialGrid.height - 1, 0));
    const idx = safeGy * spatialGrid.width + safeGx;
    if (idx >= 0 && idx < spatialGrid.terrainTypes.length) {
      spatialGrid.slopesDeg[idx] = safeSlope;
      spatialGrid.terrainTypes[idx] = magma
        ? TERRAIN_TYPE_MAGMA
        : safeMoisture >= 0.55
          ? TERRAIN_TYPE_WATER
          : TERRAIN_TYPE_GROUND;
    }
    return hazardScore;
  }

  if (spatialGrid.length < SPATIAL_BUFFER_LEN) {
    return hazardScore;
  }

  const safeGx = Math.floor(clampFinite(gx, 0, GRID_MAX_IDX, 0));
  const safeGy = Math.floor(clampFinite(gy, 0, GRID_MAX_IDX, 0));
  const base = (safeGy * SPATIAL_GRID_SIZE + safeGx) * SPATIAL_CHANNELS;

  spatialGrid[base + SPATIAL_CH_MOISTURE] = safeMoisture;
  spatialGrid[base + SPATIAL_CH_HAZARD] = hazardScore;
  spatialGrid[base + SPATIAL_CH_SLOPE_NORM] = slopeNorm;
  spatialGrid[base + SPATIAL_CH_IMPASSABLE] = blocked ? 1.0 : 0.0;
  return hazardScore;
}

/**
 * O(1) Zero-Allocation read of normalized hazard score `[0, 1]` from either grid representation.
 */
export function readSpatialCellHazard(
  spatialGrid: SpatialGridTarget,
  gx: number,
  gy: number,
  maxWalkableSlopeDeg = 36,
): number {
  const safeMaxSlope = clampFinite(maxWalkableSlopeDeg, 15, 55, 36);
  if (isTacticalSpatialMap(spatialGrid)) {
    const safeGx = Math.floor(clampFinite(gx, 0, spatialGrid.width - 1, 0));
    const safeGy = Math.floor(clampFinite(gy, 0, spatialGrid.height - 1, 0));
    const idx = safeGy * spatialGrid.width + safeGx;
    if (spatialGrid.terrainTypes[idx] === TERRAIN_TYPE_MAGMA) return 1.0;
    const slope = spatialGrid.slopesDeg[idx];
    if (!Number.isFinite(slope) || slope > safeMaxSlope) return 0.95;
    return clampFinite((slope / safeMaxSlope) * 0.45, 0, 0.79, 0);
  }
  if (spatialGrid.length < SPATIAL_BUFFER_LEN) return 0;
  const safeGx = Math.floor(clampFinite(gx, 0, GRID_MAX_IDX, 0));
  const safeGy = Math.floor(clampFinite(gy, 0, GRID_MAX_IDX, 0));
  const base = (safeGy * SPATIAL_GRID_SIZE + safeGx) * SPATIAL_CHANNELS;
  return clampFinite(spatialGrid[base + SPATIAL_CH_HAZARD], 0, 1, 0);
}

/**
 * O(1) Zero-Allocation passability query honoring magma and steep slope guards.
 */
export function isSpatialCellPassable(
  spatialGrid: SpatialGridTarget,
  gx: number,
  gy: number,
  maxWalkableSlopeDeg = 36,
): boolean {
  const safeMaxSlope = clampFinite(maxWalkableSlopeDeg, 15, 55, 36);
  if (isTacticalSpatialMap(spatialGrid)) {
    const safeGx = Math.floor(clampFinite(gx, 0, spatialGrid.width - 1, 0));
    const safeGy = Math.floor(clampFinite(gy, 0, spatialGrid.height - 1, 0));
    const idx = safeGy * spatialGrid.width + safeGx;
    if (spatialGrid.terrainTypes[idx] === TERRAIN_TYPE_MAGMA) return false;
    const slope = spatialGrid.slopesDeg[idx];
    return Number.isFinite(slope) && slope <= safeMaxSlope;
  }
  if (spatialGrid.length < SPATIAL_BUFFER_LEN) return true;
  const safeGx = Math.floor(clampFinite(gx, 0, GRID_MAX_IDX, 0));
  const safeGy = Math.floor(clampFinite(gy, 0, GRID_MAX_IDX, 0));
  const base = (safeGy * SPATIAL_GRID_SIZE + safeGx) * SPATIAL_CHANNELS;
  return spatialGrid[base + SPATIAL_CH_IMPASSABLE] < 0.5 && spatialGrid[base + SPATIAL_CH_HAZARD] < 0.99;
}

const RANK_BASE_POWER: Readonly<Record<HunterRankTier, number>> = Object.freeze({
  F: 35,
  E: 75,
  D: 135,
  C: 220,
  B: 340,
  A: 480,
  S: 650,
});

const RANK_ENERGY_COST: Readonly<Record<HunterRankTier, number>> = Object.freeze({
  F: 12,
  E: 16,
  D: 20,
  C: 24,
  B: 28,
  A: 32,
  S: 36,
});

function sanitizeGuildRank(rank: unknown): HunterRankTier {
  if (
    rank === 'F' ||
    rank === 'E' ||
    rank === 'D' ||
    rank === 'C' ||
    rank === 'B' ||
    rank === 'A' ||
    rank === 'S'
  ) {
    return rank;
  }
  return 'F';
}

function computePhysicsDifficultyScale(physics: PlanetaryPhysicsProfile): number {
  const p = sanitizePhysicsProfile(physics);
  const gravStress = Math.abs(p.gravityG - 1.0) * 0.14;
  const tempStress = p.surfaceTempC > 55 || p.surfaceTempC < -15 ? 0.12 : 0;
  const airStress = p.atmosphereDensity < 0.45 ? 0.1 : 0;
  const quakeStress = (1 - p.tectonicStability) * 0.1;
  return clampFinite(1 + gravStress + tempStress + airStress + quakeStress, 0.9, 1.6, 1.0);
}

/**
 * Non-destructive bridge: converts an AI-generated `HunterContract` into the exact
 * `HuntContractSpec` structure expected by `src/utils/hunterGuildEngine.ts`.
 */
export function adaptAiContractToGuildContract(
  aiContract: HunterContract,
  physics: PlanetaryPhysicsProfile,
): HuntContractSpec {
  const rank = sanitizeGuildRank(aiContract?.rank);
  const physScale = computePhysicsDifficultyScale(physics);
  const dangerMul = clampFinite(aiContract?.dangerMultiplier, 0.5, 20, 1.0);
  const basePower = RANK_BASE_POWER[rank];

  const creatureFa = translateCreatureArchetypeFa(aiContract?.monsterBlueprint?.archetypeKey ?? '');
  const constraintInfo = translateConstraintFa(aiContract?.physicalConstraintKey ?? '');
  const rankLabelFa = translateRankFa(rank);
  const rawId = typeof aiContract?.contractId === 'string' && aiContract.contractId.trim().length > 0
    ? aiContract.contractId.trim()
    : `cnt_${rank}_fallback`;
  const id = rawId.startsWith('ai_') ? rawId : `ai_${rawId}`;

  const difficultyPower = Math.max(10, Math.round(basePower * Math.min(2.4, 0.65 + dangerMul * 0.22) * physScale));
  const goldReward = Math.max(25, Math.round(clampFinite(aiContract?.rewardCredits, 25, 1_000_000, 120)));
  const manaStoneReward = Math.max(1, Math.round(clampFinite(aiContract?.rewardMaterials, 1, 10_000, 4) * 0.45));
  const hunterXpReward = Math.max(15, Math.round(clampFinite(aiContract?.rewardReputation, 15, 50_000, 45) * 1.4));
  const energyCost = Math.max(
    8,
    Math.min(50, Math.round(RANK_ENERGY_COST[rank] * clampFinite(physScale, 0.9, 1.35, 1.0))),
  );

  return {
    id,
    titleFa: `مأموریت ${rankLabelFa}: شکار ${creatureFa} در ${constraintInfo.titleFa}`,
    targetCreatureFa: creatureFa,
    requiredRank: rank,
    difficultyPower,
    goldReward,
    manaStoneReward,
    hunterXpReward,
    energyCost,
  };
}

/**
 * Non-destructive bridge: converts an AI-generated `HunterPromotionExam` into a rich
 * challenge bundle containing BOTH a `HuntContractSpec` and an `EndlessHunterMission`
 * compatible with `startEndlessHunterDispatch` / `claimEndlessHunterDispatch`.
 */
export function adaptPromotionExamToGuildChallenge(
  exam: HunterPromotionExam,
  physics: PlanetaryPhysicsProfile,
): GuildPromotionChallenge {
  const currentRank = sanitizeGuildRank(exam?.currentRank);
  const targetRank = sanitizeGuildRank(exam?.targetRank);
  const physScale = computePhysicsDifficultyScale(physics);
  const dangerMul = clampFinite(exam?.bossDangerMultiplier, 0.8, 24, 1.5);
  const bossSchool = (
    exam?.bossSchool === 0 ||
    exam?.bossSchool === 1 ||
    exam?.bossSchool === 2 ||
    exam?.bossSchool === 3
      ? exam.bossSchool
      : 0
  ) as CosmicSchoolId;

  const bossSchoolLabelFa = translateSchoolFa(bossSchool);
  const bossArchetypeFa = translateCreatureArchetypeFa(exam?.bossBlueprint?.archetypeKey ?? '');
  const constraintInfo = translateConstraintFa(exam?.physicalConstraintKey ?? '');
  const tacticFa = translateTacticFa(exam?.tacticKey ?? '');
  const currentRankFa = translateRankFa(currentRank);
  const targetRankFa = translateRankFa(targetRank);

  const rawExamId = typeof exam?.examId === 'string' && exam.examId.trim().length > 0
    ? exam.examId.trim()
    : `exm_${currentRank}_${targetRank}`;
  const missionId = rawExamId.startsWith('ai_exam_') ? rawExamId : `ai_exam_${rawExamId}`;

  const requiredPoints = sanitizeNonNegativeInt(exam?.requiredPoints, 1_000_000, 100);
  const timeLimitSec = Math.max(60, Math.min(900, Math.round(clampFinite(exam?.timeLimitSec, 60, 900, 180))));
  const constraintSeverity = clampFinite(exam?.constraintSeverity, 0, 1, 0.35);

  const recommendedPower = Math.max(
    25,
    Math.round(RANK_BASE_POWER[targetRank] * Math.min(2.6, 0.72 + dangerMul * 0.16) * physScale),
  );
  const rewardGold = Math.max(120, Math.round(recommendedPower * 2.4));
  const rewardXp = Math.max(60, Math.round(60 + requiredPoints * 0.25));
  const manaStoneReward = Math.max(4, Math.round(4 + constraintSeverity * 12));

  const titleFa = exam?.isMaxRank
    ? `آزمون اوج ${currentRankFa}: نبرد با ${bossArchetypeFa}`
    : `آزمون ارتقا از ${currentRankFa} به ${targetRankFa}`;
  const summaryFa = `رویارویی با ${bossArchetypeFa} هم‌سوی مکتب ${bossSchoolLabelFa} در اقلیم ${constraintInfo.titleFa}. ${tacticFa}`;

  const contract: HuntContractSpec = {
    id: missionId,
    titleFa,
    targetCreatureFa: bossArchetypeFa,
    requiredRank: currentRank,
    difficultyPower: recommendedPower,
    goldReward: rewardGold,
    manaStoneReward,
    hunterXpReward: rewardXp,
    energyCost: Math.min(50, RANK_ENERGY_COST[targetRank] + 6),
  };

  const mission: EndlessHunterMission = {
    missionId,
    titleFa,
    rank: targetRank,
    durationSec: timeLimitSec,
    recommendedPower,
    rewardGold,
    rewardXp,
    isEndlessGenerated: false,
  };

  return {
    examId: rawExamId,
    currentRank,
    targetRank,
    isMaxRank: Boolean(exam?.isMaxRank),
    requiredPoints,
    timeLimitSec,
    isCounterSchoolBoss: Boolean(exam?.isCounterSchoolBoss),
    bossSchool,
    bossSchoolLabelFa,
    constraintKey: exam?.physicalConstraintKey ?? 'constraint_high_gravity',
    constraintTitleFa: constraintInfo.titleFa,
    constraintDescriptionFa: constraintInfo.descriptionFa,
    constraintSeverity,
    bossArchetypeFa,
    titleFa,
    summaryFa,
    contract,
    mission,
  };
}

/** Checks whether an `AiActionProposal` requires the HITL Architect approval card. */
export function isHitlProposalAction(
  proposal: AiActionProposal | null | undefined,
): proposal is AiActionProposal & { action: 'PROPOSE_EMERGENT_BUILDING' | 'PROPOSE_REACTIVE_JOB' } {
  if (!proposal) return false;
  return (
    proposal.action === 'PROPOSE_EMERGENT_BUILDING' ||
    proposal.action === 'PROPOSE_REACTIVE_JOB'
  );
}

/** Builds a saveId + realmId scoped key for HITL Architect proposal decisions. */
export function buildArchitectDecisionsStorageKey(saveId: string, realmId: string): string {
  const safeSave = typeof saveId === 'string' && saveId.trim().length > 0 ? saveId.trim() : 'default';
  const safeRealm = typeof realmId === 'string' && realmId.trim().length > 0 ? realmId.trim() : 'home';
  return `${ARCHITECT_PROPOSAL_DECISIONS_PREFIX}${safeSave}_${safeRealm}`;
}

export function loadArchitectProposalDecisions(
  saveId: string,
  realmId: string,
): ArchitectProposalDecisionRecord[] {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(buildArchitectDecisionsStorageKey(saveId, realmId));
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((item): item is ArchitectProposalDecisionRecord => {
          if (!item || typeof item !== 'object') return false;
          const rec = item as Partial<ArchitectProposalDecisionRecord>;
          return (
            typeof rec.proposalId === 'string' &&
            rec.proposalId.length > 0 &&
            (rec.action === 'PROPOSE_EMERGENT_BUILDING' || rec.action === 'PROPOSE_REACTIVE_JOB') &&
            (rec.decision === 'approved' || rec.decision === 'rejected')
          );
        })
        .slice(-MAX_ARCHITECT_DECISIONS_PER_SCOPE);
    }
  } catch {
    // Recover cleanly on corrupted local cache
  }
  return [];
}

export function recordArchitectProposalDecision(
  saveId: string,
  realmId: string,
  proposal: AiActionProposal,
  decision: ArchitectProposalDecision,
  decidedAtMs: number = Date.now(),
): ArchitectProposalDecisionRecord[] {
  const existing = loadArchitectProposalDecisions(saveId, realmId);
  if (!isHitlProposalAction(proposal)) {
    return existing;
  }

  const proposalId =
    typeof proposal.cityProposalId === 'string' && proposal.cityProposalId.trim().length > 0
      ? proposal.cityProposalId.trim()
      : `${proposal.action}_${proposal.timestampMs}`;

  const safeDecidedAt = sanitizeNonNegativeInt(decidedAtMs, Number.MAX_SAFE_INTEGER, 0);
  const nextRecord: ArchitectProposalDecisionRecord = {
    proposalId,
    action: proposal.action,
    decision: decision === 'approved' ? 'approved' : 'rejected',
    decidedAtMs: safeDecidedAt,
    reasonKey: proposal.cityProposalReasonKey,
  };

  const filtered = existing.filter((rec) => rec.proposalId !== proposalId);
  const next = [...filtered, nextRecord].slice(-MAX_ARCHITECT_DECISIONS_PER_SCOPE);

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        buildArchitectDecisionsStorageKey(saveId, realmId),
        JSON.stringify(next),
      );
    }
  } catch {
    // Ignore storage quota errors in restricted webviews
  }

  return next;
}

export function clearArchitectProposalDecisionsForSave(saveId: string): number {
  const cleanSaveId = typeof saveId === 'string' ? saveId.trim() : '';
  if (!cleanSaveId) return 0;
  let removed = 0;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const prefix = `${ARCHITECT_PROPOSAL_DECISIONS_PREFIX}${cleanSaveId}_`;
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(prefix)) {
          keysToRemove.push(k);
        }
      }
      for (let i = 0; i < keysToRemove.length; i += 1) {
        window.localStorage.removeItem(keysToRemove[i]);
        removed += 1;
      }
    }
  } catch {
    // Ignore cleanup errors
  }
  return removed;
}

/**
 * Pure HITL queue helper: enqueues emergent building / reactive job proposals only
 * when `unlockLayer >= 2` and the proposal has not already been decided or queued.
 */
export function enqueueHitlProposalIfEligible(
  currentQueue: readonly AiActionProposal[],
  decidedProposalIds: ReadonlySet<string>,
  proposal: AiActionProposal,
  unlockLayer: number,
  maxQueueLen = 8,
): readonly AiActionProposal[] {
  if (!Number.isFinite(unlockLayer) || unlockLayer < 2) return currentQueue;
  if (!isHitlProposalAction(proposal)) return currentQueue;

  const id =
    typeof proposal.cityProposalId === 'string' && proposal.cityProposalId.trim().length > 0
      ? proposal.cityProposalId.trim()
      : `${proposal.action}_${proposal.timestampMs}`;

  if (decidedProposalIds.has(id)) return currentQueue;
  const alreadyQueued = currentQueue.some((item) => {
    const itemId =
      typeof item.cityProposalId === 'string' && item.cityProposalId.trim().length > 0
        ? item.cityProposalId.trim()
        : `${item.action}_${item.timestampMs}`;
    return itemId === id;
  });
  if (alreadyQueued) return currentQueue;

  const safeCap = Math.max(1, Math.min(32, Math.floor(maxQueueLen)));
  if (currentQueue.length >= safeCap) return currentQueue;
  return [...currentQueue, proposal];
}

export interface ArchitectProposalEconomyEffect {
  readonly goldCost: number;
  readonly energyCost: number;
  readonly energyDelta: number;
  readonly populationDelta: number;
  readonly powerDelta: number;
  readonly wisdomDelta: number;
  readonly populationCapDelta: number;
  readonly stabilityDelta: number;
  readonly energyRateDelta: number;
  readonly powerRateDelta: number;
  readonly wisdomRateDelta: number;
  readonly summaryBenefitFa: string;
  readonly summaryCostFa: string;
}

/**
 * Pure deterministic calculator mapping an approved HITL Architect proposal
 * to concrete, bounded treasury upkeep costs and planetary economy bonuses.
 */
export function resolveArchitectProposalEconomyEffect(
  proposal: AiActionProposal,
): ArchitectProposalEconomyEffect {
  const reasonKey = proposal?.cityProposalReasonKey ?? '';

  if (proposal?.action === 'PROPOSE_EMERGENT_BUILDING') {
    switch (reasonKey) {
      case 'reason_seismic_reinforcement':
        return {
          goldCost: 60,
          energyCost: 15,
          energyDelta: 0,
          populationDelta: 0,
          powerDelta: 10,
          wisdomDelta: 0,
          populationCapDelta: 20,
          stabilityDelta: 8,
          energyRateDelta: 0.6,
          powerRateDelta: 0.3,
          wisdomRateDelta: 0,
          summaryBenefitFa: '+۸ پایداری شهر و +۲۰ ظرفیت جمعیت',
          summaryCostFa: '۶۰ سکه طلا و ۱۵ انرژی نگهداری',
        };
      case 'reason_high_gravity_habitation':
        return {
          goldCost: 55,
          energyCost: 12,
          energyDelta: 0,
          populationDelta: 18,
          powerDelta: 0,
          wisdomDelta: 0,
          populationCapDelta: 45,
          stabilityDelta: 6,
          energyRateDelta: 0.4,
          powerRateDelta: 0,
          wisdomRateDelta: 0,
          summaryBenefitFa: '+۱۸ جمعیت، +۴۵ ظرفیت و +۶ پایداری',
          summaryCostFa: '۵۵ سکه طلا و ۱۲ انرژی نگهداری',
        };
      case 'reason_thermal_shielding':
        return {
          goldCost: 70,
          energyCost: 10,
          energyDelta: 30,
          populationDelta: 0,
          powerDelta: 0,
          wisdomDelta: 0,
          populationCapDelta: 15,
          stabilityDelta: 5,
          energyRateDelta: 1.1,
          powerRateDelta: 0,
          wisdomRateDelta: 0,
          summaryBenefitFa: '+۳۰ انرژی، +۵ پایداری و بهبود تولید انرژی',
          summaryCostFa: '۷۰ سکه طلا و ۱۰ انرژی راه‌اندازی',
        };
      case 'reason_housing_pressure':
        return {
          goldCost: 50,
          energyCost: 10,
          energyDelta: 0,
          populationDelta: 25,
          powerDelta: 0,
          wisdomDelta: 0,
          populationCapDelta: 60,
          stabilityDelta: 4,
          energyRateDelta: 0,
          powerRateDelta: 0,
          wisdomRateDelta: 0,
          summaryBenefitFa: '+۲۵ جمعیت و +۶۰ ظرفیت اسکان',
          summaryCostFa: '۵۰ سکه طلا و ۱۰ انرژی نگهداری',
        };
      case 'reason_border_security':
        return {
          goldCost: 65,
          energyCost: 14,
          energyDelta: 0,
          populationDelta: 0,
          powerDelta: 20,
          wisdomDelta: 0,
          populationCapDelta: 0,
          stabilityDelta: 7,
          energyRateDelta: 0,
          powerRateDelta: 0.9,
          wisdomRateDelta: 0,
          summaryBenefitFa: '+۲۰ قدرت دفاعی و +۷ پایداری شهر',
          summaryCostFa: '۶۵ سکه طلا و ۱۴ انرژی نگهداری',
        };
      case 'reason_trade_revitalization':
        return {
          goldCost: 45,
          energyCost: 8,
          energyDelta: 25,
          populationDelta: 0,
          powerDelta: 0,
          wisdomDelta: 15,
          populationCapDelta: 15,
          stabilityDelta: 3,
          energyRateDelta: 0.8,
          powerRateDelta: 0,
          wisdomRateDelta: 0.3,
          summaryBenefitFa: '+۲۵ انرژی، +۱۵ دانایی و رونق تولید',
          summaryCostFa: '۴۵ سکه طلا و ۸ انرژی نگهداری',
        };
      default:
        return {
          goldCost: 40,
          energyCost: 10,
          energyDelta: 15,
          populationDelta: 0,
          powerDelta: 0,
          wisdomDelta: 8,
          populationCapDelta: 30,
          stabilityDelta: 5,
          energyRateDelta: 0.5,
          powerRateDelta: 0,
          wisdomRateDelta: 0,
          summaryBenefitFa: '+۵ پایداری، +۱۵ انرژی و +۳۰ ظرفیت جمعیت',
          summaryCostFa: '۴۰ سکه طلا و ۱۰ انرژی نگهداری',
        };
    }
  }

  if (proposal?.action === 'PROPOSE_REACTIVE_JOB') {
    switch (reasonKey) {
      case 'need_magma_climate':
        return {
          goldCost: 35,
          energyCost: 8,
          energyDelta: 15,
          populationDelta: 0,
          powerDelta: 10,
          wisdomDelta: 0,
          populationCapDelta: 0,
          stabilityDelta: 2,
          energyRateDelta: 1.2,
          powerRateDelta: 0.4,
          wisdomRateDelta: 0,
          summaryBenefitFa: 'جهش تولید انرژی و +۱۰ قدرت کارگاهی',
          summaryCostFa: '۳۵ سکه طلا و ۸ انرژی دستمزد اولیه',
        };
      case 'need_high_humidity_fluid':
        return {
          goldCost: 30,
          energyCost: 6,
          energyDelta: 12,
          populationDelta: 0,
          powerDelta: 0,
          wisdomDelta: 0,
          populationCapDelta: 25,
          stabilityDelta: 3,
          energyRateDelta: 0.9,
          powerRateDelta: 0,
          wisdomRateDelta: 0,
          summaryBenefitFa: '+۲۵ ظرفیت جمعیت، +۳ پایداری و نیروی آبی',
          summaryCostFa: '۳۰ سکه طلا و ۶ انرژی دستمزد اولیه',
        };
      case 'need_dense_origin_energy':
        return {
          goldCost: 45,
          energyCost: 10,
          energyDelta: 0,
          populationDelta: 0,
          powerDelta: 0,
          wisdomDelta: 25,
          populationCapDelta: 0,
          stabilityDelta: 3,
          energyRateDelta: 0.6,
          powerRateDelta: 0,
          wisdomRateDelta: 0.9,
          summaryBenefitFa: '+۲۵ دانایی و تقویت جریان علمی شهر',
          summaryCostFa: '۴۵ سکه طلا و ۱۰ انرژی دستمزد اولیه',
        };
      case 'need_tectonic_instability':
        return {
          goldCost: 40,
          energyCost: 8,
          energyDelta: 0,
          populationDelta: 0,
          powerDelta: 8,
          wisdomDelta: 0,
          populationCapDelta: 0,
          stabilityDelta: 7,
          energyRateDelta: 0,
          powerRateDelta: 0.5,
          wisdomRateDelta: 0,
          summaryBenefitFa: '+۷ پایداری در برابر لرزش زمین',
          summaryCostFa: '۴۰ سکه طلا و ۸ انرژی دستمزد اولیه',
        };
      case 'need_thin_atmosphere':
        return {
          goldCost: 38,
          energyCost: 9,
          energyDelta: 0,
          populationDelta: 0,
          powerDelta: 0,
          wisdomDelta: 0,
          populationCapDelta: 20,
          stabilityDelta: 6,
          energyRateDelta: 0.5,
          powerRateDelta: 0,
          wisdomRateDelta: 0,
          summaryBenefitFa: '+۶ پایداری و +۲۰ ظرفیت هوای ایمن',
          summaryCostFa: '۳۸ سکه طلا و ۹ انرژی دستمزد اولیه',
        };
      case 'need_economy_recovery':
        return {
          goldCost: 25,
          energyCost: 5,
          energyDelta: 35,
          populationDelta: 0,
          powerDelta: 0,
          wisdomDelta: 0,
          populationCapDelta: 0,
          stabilityDelta: 2,
          energyRateDelta: 1.0,
          powerRateDelta: 0,
          wisdomRateDelta: 0,
          summaryBenefitFa: '+۳۵ انرژی و رونق دوباره تولید شهر',
          summaryCostFa: '۲۵ سکه طلا و ۵ انرژی دستمزد اولیه',
        };
      case 'need_border_vigilance':
        return {
          goldCost: 35,
          energyCost: 8,
          energyDelta: 0,
          populationDelta: 0,
          powerDelta: 25,
          wisdomDelta: 0,
          populationCapDelta: 0,
          stabilityDelta: 4,
          energyRateDelta: 0,
          powerRateDelta: 0.8,
          wisdomRateDelta: 0,
          summaryBenefitFa: '+۲۵ قدرت و +۴ پایداری مرزی',
          summaryCostFa: '۳۵ سکه طلا و ۸ انرژی دستمزد اولیه',
        };
      default:
        return {
          goldCost: 30,
          energyCost: 6,
          energyDelta: 20,
          populationDelta: 0,
          powerDelta: 0,
          wisdomDelta: 12,
          populationCapDelta: 0,
          stabilityDelta: 4,
          energyRateDelta: 0.6,
          powerRateDelta: 0,
          wisdomRateDelta: 0.3,
          summaryBenefitFa: '+۲۰ انرژی، +۱۲ دانایی و +۴ پایداری',
          summaryCostFa: '۳۰ سکه طلا و ۶ انرژی دستمزد اولیه',
        };
    }
  }

  return {
    goldCost: 0,
    energyCost: 0,
    energyDelta: 0,
    populationDelta: 0,
    powerDelta: 0,
    wisdomDelta: 0,
    populationCapDelta: 0,
    stabilityDelta: 0,
    energyRateDelta: 0,
    powerRateDelta: 0,
    wisdomRateDelta: 0,
    summaryBenefitFa: 'بدون تغییر مستقیم',
    summaryCostFa: 'بدون هزینه',
  };
}

