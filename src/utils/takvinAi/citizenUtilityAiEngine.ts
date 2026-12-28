/**
 * TakvinGenesisAI (v1.2) — Zero-Allocation Citizens Utility AI Engine
 *
 * - Pure TypeScript, zero external dependencies, zero eval, zero DOM/WebGL/React deps.
 * - Replaces repetitive random citizen wandering with reactive utility-curve scoring:
 *   1. `seek_shelter_danger`   (Lv.2+ only; Spatial Influence Map danger > threshold)
 *   2. `seek_shelter_weather`  (storm_lightning, sandstorm, rainWeight > 0.6, heavy snow)
 *   3. `work_commute`          (daytime nightIntensity < 0.35 with built workshops/farms)
 *   4. `market_socialize`      (day/evening with moralePct >= 65 & clear weather)
 *   5. `rest_home_night`       (nightIntensity > 0.55)
 * - Strictly Zero-Allocation in hot loops: pre-allocated SoA TypedArrays (`Uint8Array` /
 *   `Float32Array`), staggered evaluation cadence (0.6s–1.2s), frozen Persian labels,
 *   action hysteresis + minimum dwell time (`minDwellSec`) to eliminate flip-flop jitter.
 * - Full `Number.isFinite` input guards, Lv.1 Calm Rule, `prefersReducedMotion`,
 *   `Auto-Lite` / `graphicsQuality === 'low'`, and `isModalOverlayOpen` pause support.
 */

import type { DynamicWeatherMode } from '../dynamicWeatherStateEngine';
import { clampFinite } from './prngAndSecurity';
import {
  createSpatialInfluenceSampleOut,
  sampleInfluenceAtWorldInto,
  type SpatialInfluenceMapBuffer,
  type SpatialInfluenceSampleOut,
} from './spatialInfluenceMapEngine';

export const CITIZEN_UTILITY_AI_VERSION = '1.2' as const;

export type CitizenUtilityAction =
  | 'work_commute'
  | 'market_socialize'
  | 'rest_home_night'
  | 'seek_shelter_weather'
  | 'seek_shelter_danger';

export const CITIZEN_ACTION_CODE_WORK_COMMUTE = 0 as const;
export const CITIZEN_ACTION_CODE_MARKET_SOCIALIZE = 1 as const;
export const CITIZEN_ACTION_CODE_REST_HOME_NIGHT = 2 as const;
export const CITIZEN_ACTION_CODE_SEEK_SHELTER_WEATHER = 3 as const;
export const CITIZEN_ACTION_CODE_SEEK_SHELTER_DANGER = 4 as const;
export const CITIZEN_ACTION_COUNT = 5 as const;

export const CITIZEN_UTILITY_ACTIONS: readonly CitizenUtilityAction[] = Object.freeze([
  'work_commute',
  'market_socialize',
  'rest_home_night',
  'seek_shelter_weather',
  'seek_shelter_danger',
]);

export const CITIZEN_UTILITY_ACTION_LABELS_FA: Readonly<Record<CitizenUtilityAction, string>> =
  Object.freeze({
    work_commute: 'رفت‌وآمد به کارگاه',
    market_socialize: 'تجمع در بازارچه و میدان',
    rest_home_night: 'بازگشت شبانه به خانه',
    seek_shelter_weather: 'پناه گرفتن از آب‌وهوای شدید',
    seek_shelter_danger: 'پناه گرفتن از خطر یورش',
  });

export const CITIZEN_UTILITY_SPEED_MULTIPLIERS: Readonly<Record<CitizenUtilityAction, number>> =
  Object.freeze({
    work_commute: 1.0,
    market_socialize: 0.92,
    rest_home_night: 0.75,
    seek_shelter_weather: 1.18,
    seek_shelter_danger: 1.35,
  });

const ACTION_SPEED_BY_CODE = new Float32Array([
  1.0,  // work_commute
  0.92, // market_socialize
  0.75, // rest_home_night
  1.18, // seek_shelter_weather
  1.35, // seek_shelter_danger
]);

export const CITIZEN_DANGER_SHELTER_THRESHOLD = 0.25 as const;
export const CITIZEN_RAIN_SHELTER_THRESHOLD = 0.6 as const;
export const CITIZEN_WORK_MAX_NIGHT_INTENSITY = 0.35 as const;
export const CITIZEN_NIGHT_REST_THRESHOLD = 0.55 as const;
export const CITIZEN_MARKET_MORALE_THRESHOLD = 65 as const;

export const DEFAULT_ACTION_HYSTERESIS_BONUS = 0.1 as const;
export const DEFAULT_MIN_DWELL_SEC = 2.0 as const;
export const DEFAULT_EVAL_INTERVAL_MIN_SEC = 0.6 as const;
export const DEFAULT_EVAL_INTERVAL_MAX_SEC = 1.2 as const;
export const LOW_QUALITY_EVAL_INTERVAL_MULTIPLIER = 1.75 as const;

export const CITIZEN_ROLE_CODE_GENERAL = 0 as const;
export const CITIZEN_ROLE_CODE_WORKER = 1 as const;
export const CITIZEN_ROLE_CODE_SCHOLAR = 2 as const;
export const CITIZEN_ROLE_CODE_SOLDIER = 3 as const;

const TWO_PI = Math.PI * 2;
const GOLDEN_RATIO_FRAC = 0.61803398875;

// Pre-allocated scratch buffers (never allocated per frame)
const _sampleScratch: SpatialInfluenceSampleOut = createSpatialInfluenceSampleOut();

export interface CitizenUtilityEvalInput {
  readonly mainHouseLevel?: number;
  readonly nightIntensity?: number;
  readonly weatherMode?: DynamicWeatherMode | string | null;
  readonly rainWeight?: number;
  readonly stormWeight?: number;
  readonly snowWeight?: number;
  readonly sandstormWeight?: number;
  readonly localDanger?: number;
  readonly moralePct?: number;
  readonly isFestivalActive?: boolean;
  readonly hasWorkplaces?: boolean;
  readonly workplaceCount?: number;
  readonly roleCode?: number;
  readonly traitBias?: number;
  readonly timeInPrevActionSec?: number;
  readonly minDwellSec?: number;
  readonly hysteresisBonus?: number;
}

export interface CitizenUtilityEvalOut {
  action: CitizenUtilityAction;
  actionCode: number;
  score: number;
  speedMultiplier: number;
  switched: boolean;
  scoreWork: number;
  scoreMarket: number;
  scoreRestNight: number;
  scoreShelterWeather: number;
  scoreShelterDanger: number;
}

export interface CitizenUtilityAgentAnchors {
  readonly homeX: number;
  readonly homeZ: number;
  readonly workX: number;
  readonly workZ: number;
  readonly marketX: number;
  readonly marketZ: number;
  readonly retreatX?: number;
  readonly retreatZ?: number;
  readonly roleCode?: number;
  readonly posX?: number;
  readonly posZ?: number;
  readonly yaw?: number;
}

export interface CitizenUtilityPool {
  readonly capacity: number;
  activeCount: number;
  readonly actionCode: Uint8Array;
  readonly scores: Float32Array; // length = capacity * 5
  readonly posX: Float32Array;
  readonly posZ: Float32Array;
  readonly targetX: Float32Array;
  readonly targetZ: Float32Array;
  readonly homeX: Float32Array;
  readonly homeZ: Float32Array;
  readonly workX: Float32Array;
  readonly workZ: Float32Array;
  readonly marketX: Float32Array;
  readonly marketZ: Float32Array;
  readonly retreatX: Float32Array;
  readonly retreatZ: Float32Array;
  readonly yaw: Float32Array;
  readonly speedMultiplier: Float32Array;
  readonly timeInAction: Float32Array;
  readonly evalTimer: Float32Array;
  readonly evalInterval: Float32Array;
  readonly roleCode: Uint8Array;
  readonly traitBias: Float32Array;
  readonly needsTargetUpdate: Uint8Array;
}

export interface CitizenUtilityStepContext {
  readonly mainHouseLevel?: number;
  readonly nightIntensity?: number;
  readonly weatherMode?: DynamicWeatherMode | string | null;
  readonly rainWeight?: number;
  readonly stormWeight?: number;
  readonly snowWeight?: number;
  readonly sandstormWeight?: number;
  readonly moralePct?: number;
  readonly isFestivalActive?: boolean;
  readonly hasWorkplaces?: boolean;
  readonly workplaceCount?: number;
  readonly influenceMap?: SpatialInfluenceMapBuffer | null;
  readonly localDangerOverride?: number;
  readonly worldOriginX?: number;
  readonly worldOriginZ?: number;
  readonly worldScale?: number;
  readonly retreatWorldX?: number;
  readonly retreatWorldZ?: number;
  readonly prefersReducedMotion?: boolean;
  readonly isAutoLite?: boolean;
  readonly graphicsQuality?: 'low' | 'medium' | 'high' | string | null;
  readonly isModalOverlayOpen?: boolean;
  readonly baseMoveSpeed?: number;
  readonly turnRateRadPerSec?: number;
  readonly arriveThreshold?: number;
  readonly minDwellSec?: number;
  readonly hysteresisBonus?: number;
  readonly forceReevaluate?: boolean;
  readonly integratePositions?: boolean;
}

// ---------------------------------------------------------------------------
// Conversion & Label Helpers (Zero-Allocation)
// ---------------------------------------------------------------------------

export function citizenUtilityActionToCode(action: CitizenUtilityAction | number | null | undefined): number {
  if (typeof action === 'number' && Number.isFinite(action)) {
    const idx = Math.floor(action);
    if (idx >= 0 && idx < CITIZEN_ACTION_COUNT) return idx;
    return CITIZEN_ACTION_CODE_WORK_COMMUTE;
  }
  switch (action) {
    case 'work_commute':
      return CITIZEN_ACTION_CODE_WORK_COMMUTE;
    case 'market_socialize':
      return CITIZEN_ACTION_CODE_MARKET_SOCIALIZE;
    case 'rest_home_night':
      return CITIZEN_ACTION_CODE_REST_HOME_NIGHT;
    case 'seek_shelter_weather':
      return CITIZEN_ACTION_CODE_SEEK_SHELTER_WEATHER;
    case 'seek_shelter_danger':
      return CITIZEN_ACTION_CODE_SEEK_SHELTER_DANGER;
    default:
      return -1;
  }
}

export function codeToCitizenUtilityAction(code: number): CitizenUtilityAction {
  const idx = Number.isFinite(code) ? Math.floor(code) : 0;
  if (idx >= 0 && idx < CITIZEN_ACTION_COUNT) {
    return CITIZEN_UTILITY_ACTIONS[idx];
  }
  return 'work_commute';
}

export function resolveCitizenActionSpeedMultiplier(
  action: CitizenUtilityAction | number,
  prefersReducedMotion = false,
): number {
  const code = citizenUtilityActionToCode(action);
  const raw = code >= 0 && code < CITIZEN_ACTION_COUNT ? ACTION_SPEED_BY_CODE[code] : 1.0;
  if (prefersReducedMotion && raw > 1.0) {
    return 0.72;
  }
  return raw;
}

export function resolveCitizenActionLabelFa(action: CitizenUtilityAction | number): string {
  const key = typeof action === 'number' ? codeToCitizenUtilityAction(action) : action;
  return CITIZEN_UTILITY_ACTION_LABELS_FA[key] ?? CITIZEN_UTILITY_ACTION_LABELS_FA.work_commute;
}

export function resolveCitizenRoleCodeFromRoutineRole(role: string | null | undefined): number {
  switch (role) {
    case 'soldier':
      return CITIZEN_ROLE_CODE_SOLDIER;
    case 'scholar':
    case 'child_student':
      return CITIZEN_ROLE_CODE_SCHOLAR;
    case 'farmer':
    case 'fisher':
    case 'miner':
    case 'craftsman':
    case 'blacksmith':
    case 'baker':
    case 'hunter_guild':
      return CITIZEN_ROLE_CODE_WORKER;
    default:
      return CITIZEN_ROLE_CODE_GENERAL;
  }
}

// ---------------------------------------------------------------------------
// Factories
// ---------------------------------------------------------------------------

export function createCitizenUtilityEvalOut(): CitizenUtilityEvalOut {
  return {
    action: 'work_commute',
    actionCode: CITIZEN_ACTION_CODE_WORK_COMMUTE,
    score: 0,
    speedMultiplier: 1.0,
    switched: false,
    scoreWork: 0,
    scoreMarket: 0,
    scoreRestNight: 0,
    scoreShelterWeather: 0,
    scoreShelterDanger: 0,
  };
}

export function createCitizenUtilityPool(capacity = 32): CitizenUtilityPool {
  const safeCap = Math.max(1, Math.min(2048, Math.floor(clampFinite(capacity, 1, 2048, 32))));
  const evalInterval = new Float32Array(safeCap);
  const evalTimer = new Float32Array(safeCap);
  const traitBias = new Float32Array(safeCap);
  const speedMultiplier = new Float32Array(safeCap);

  for (let i = 0; i < safeCap; i += 1) {
    const frac = (i * GOLDEN_RATIO_FRAC) % 1;
    const interval =
      DEFAULT_EVAL_INTERVAL_MIN_SEC +
      frac * (DEFAULT_EVAL_INTERVAL_MAX_SEC - DEFAULT_EVAL_INTERVAL_MIN_SEC);
    evalInterval[i] = interval;
    // Stagger starting timers evenly so citizens evaluate in rotating batches
    evalTimer[i] = ((i * 0.37) % 1) * interval;
    traitBias[i] = (frac - 0.5) * 0.14; // [-0.07 .. +0.07]
    speedMultiplier[i] = 1.0;
  }

  return {
    capacity: safeCap,
    activeCount: 0,
    actionCode: new Uint8Array(safeCap),
    scores: new Float32Array(safeCap * CITIZEN_ACTION_COUNT),
    posX: new Float32Array(safeCap),
    posZ: new Float32Array(safeCap),
    targetX: new Float32Array(safeCap),
    targetZ: new Float32Array(safeCap),
    homeX: new Float32Array(safeCap),
    homeZ: new Float32Array(safeCap),
    workX: new Float32Array(safeCap),
    workZ: new Float32Array(safeCap),
    marketX: new Float32Array(safeCap),
    marketZ: new Float32Array(safeCap),
    retreatX: new Float32Array(safeCap),
    retreatZ: new Float32Array(safeCap),
    yaw: new Float32Array(safeCap),
    speedMultiplier,
    timeInAction: new Float32Array(safeCap),
    evalTimer,
    evalInterval,
    roleCode: new Uint8Array(safeCap),
    traitBias,
    needsTargetUpdate: new Uint8Array(safeCap),
  };
}

export function configureCitizenUtilityAgentAnchorsInPlace(
  pool: CitizenUtilityPool,
  index: number,
  anchors: CitizenUtilityAgentAnchors,
): void {
  if (index < 0 || index >= pool.capacity) return;
  const homeX = clampFinite(anchors.homeX, -50_000, 50_000, 0);
  const homeZ = clampFinite(anchors.homeZ, -50_000, 50_000, 0);
  const workX = clampFinite(anchors.workX, -50_000, 50_000, homeX);
  const workZ = clampFinite(anchors.workZ, -50_000, 50_000, homeZ);
  const marketX = clampFinite(anchors.marketX, -50_000, 50_000, 0);
  const marketZ = clampFinite(anchors.marketZ, -50_000, 50_000, 0);
  const retreatX =
    typeof anchors.retreatX === 'number' && Number.isFinite(anchors.retreatX)
      ? clampFinite(anchors.retreatX, -50_000, 50_000, homeX)
      : homeX;
  const retreatZ =
    typeof anchors.retreatZ === 'number' && Number.isFinite(anchors.retreatZ)
      ? clampFinite(anchors.retreatZ, -50_000, 50_000, homeZ)
      : homeZ;

  pool.homeX[index] = homeX;
  pool.homeZ[index] = homeZ;
  pool.workX[index] = workX;
  pool.workZ[index] = workZ;
  pool.marketX[index] = marketX;
  pool.marketZ[index] = marketZ;
  pool.retreatX[index] = retreatX;
  pool.retreatZ[index] = retreatZ;

  if (typeof anchors.roleCode === 'number' && Number.isFinite(anchors.roleCode)) {
    pool.roleCode[index] = Math.max(0, Math.min(3, Math.floor(anchors.roleCode)));
  }
  if (typeof anchors.posX === 'number' && Number.isFinite(anchors.posX)) {
    pool.posX[index] = clampFinite(anchors.posX, -50_000, 50_000, homeX);
  }
  if (typeof anchors.posZ === 'number' && Number.isFinite(anchors.posZ)) {
    pool.posZ[index] = clampFinite(anchors.posZ, -50_000, 50_000, homeZ);
  }
  if (typeof anchors.yaw === 'number' && Number.isFinite(anchors.yaw)) {
    pool.yaw[index] = anchors.yaw;
  }
}

export function getCitizenUtilityActionFromPool(
  pool: CitizenUtilityPool,
  index: number,
): CitizenUtilityAction {
  if (index < 0 || index >= pool.capacity) return 'work_commute';
  return codeToCitizenUtilityAction(pool.actionCode[index]);
}

// ---------------------------------------------------------------------------
// Utility Evaluation (Strictly Zero-Allocation & NaN-Safe)
// ---------------------------------------------------------------------------

/**
 * Computes normalized utility scores for all 5 citizen behaviors into `out` with
 * zero heap allocations, action hysteresis, minimum dwell time, and Lv.1 Calm Rule.
 */
export function evaluateCitizenUtilityActionInto(
  input: CitizenUtilityEvalInput | null | undefined,
  prevAction: CitizenUtilityAction | number | null | undefined,
  out: CitizenUtilityEvalOut,
): CitizenUtilityEvalOut {
  const safeLevel = Math.max(
    1,
    Math.floor(clampFinite(input?.mainHouseLevel, 1, 100, 1)),
  );
  const nightIntensity = clampFinite(input?.nightIntensity, 0, 1, 0);
  const rainWeight = clampFinite(input?.rainWeight, 0, 1, 0);
  const stormWeight = clampFinite(input?.stormWeight, 0, 1, 0);
  const snowWeight = clampFinite(input?.snowWeight, 0, 1, 0);
  const sandstormWeight = clampFinite(input?.sandstormWeight, 0, 1, 0);
  const localDanger = clampFinite(input?.localDanger, 0, 100, 0);
  const moralePct = clampFinite(input?.moralePct, 0, 100, 50);
  const weatherMode = typeof input?.weatherMode === 'string' ? input.weatherMode : 'clear';
  const isFestivalActive = input?.isFestivalActive === true;
  const workplaceCount =
    typeof input?.workplaceCount === 'number' && Number.isFinite(input.workplaceCount)
      ? Math.max(0, Math.floor(input.workplaceCount))
      : 0;
  const hasWorkplaces =
    input?.hasWorkplaces === true ||
    (input?.hasWorkplaces !== false && workplaceCount > 0);
  const roleCode =
    typeof input?.roleCode === 'number' && Number.isFinite(input.roleCode)
      ? Math.max(0, Math.min(3, Math.floor(input.roleCode)))
      : CITIZEN_ROLE_CODE_GENERAL;
  const traitBias = clampFinite(input?.traitBias, -0.15, 0.15, 0);
  const timeInPrevActionSec = clampFinite(input?.timeInPrevActionSec, 0, 100_000, 999);
  const minDwellSec = clampFinite(input?.minDwellSec, 0, 30, DEFAULT_MIN_DWELL_SEC);
  const hysteresisBonus = clampFinite(
    input?.hysteresisBonus,
    0,
    0.5,
    DEFAULT_ACTION_HYSTERESIS_BONUS,
  );

  // 1. Seek shelter from danger (STRICT Lv.1 Calm Rule: strictly 0 when mainHouseLevel < 2)
  let scoreShelterDanger = 0;
  const hasActiveDanger = safeLevel >= 2 && localDanger > CITIZEN_DANGER_SHELTER_THRESHOLD;
  if (hasActiveDanger) {
    const excessNorm = clampFinite(
      (localDanger - CITIZEN_DANGER_SHELTER_THRESHOLD) / 0.75,
      0,
      1,
      0,
    );
    scoreShelterDanger = 1.02 + excessNorm * 0.28;
    // Soldiers stay slightly calmer near danger than civilians, still retreat under severe raid
    if (roleCode === CITIZEN_ROLE_CODE_SOLDIER && localDanger < 0.75) {
      scoreShelterDanger -= 0.12;
    }
  } else if (safeLevel >= 2 && localDanger > 0) {
    scoreShelterDanger = localDanger * 0.35;
  }

  // 2. Seek shelter from severe weather (storm_lightning, sandstorm, rainWeight > 0.6, heavy snow)
  const isStormMode = weatherMode === 'storm_lightning';
  const isSandstormMode = weatherMode === 'sandstorm';
  const isSevereWeather =
    isStormMode ||
    isSandstormMode ||
    rainWeight > CITIZEN_RAIN_SHELTER_THRESHOLD ||
    stormWeight > 0.45 ||
    sandstormWeight > 0.45;

  const rainScore =
    rainWeight > CITIZEN_RAIN_SHELTER_THRESHOLD
      ? 0.9 + ((rainWeight - CITIZEN_RAIN_SHELTER_THRESHOLD) / 0.4) * 0.12
      : rainWeight * 0.45;
  const stormScore = isStormMode
    ? Math.max(0.96, 0.88 + stormWeight * 0.16)
    : stormWeight > 0.45
      ? 0.9 + (stormWeight - 0.45) * 0.2
      : stormWeight * 0.4;
  const sandScore = isSandstormMode
    ? Math.max(0.94, 0.86 + sandstormWeight * 0.18)
    : sandstormWeight > 0.45
      ? 0.9 + (sandstormWeight - 0.45) * 0.18
      : sandstormWeight * 0.4;
  const snowScore = snowWeight > 0.65 ? 0.82 + (snowWeight - 0.65) * 0.3 : snowWeight * 0.3;

  const scoreShelterWeather = clampFinite(
    Math.max(rainScore, stormScore, sandScore, snowScore),
    0,
    1.04,
    0,
  );

  // 3. Rest home at night (high when nightIntensity > 0.55)
  let scoreRestNight = 0;
  if (nightIntensity > CITIZEN_NIGHT_REST_THRESHOLD) {
    const nightNorm = (nightIntensity - CITIZEN_NIGHT_REST_THRESHOLD) / 0.45;
    scoreRestNight = 0.68 + nightNorm * 0.18;
  } else if (nightIntensity > 0.35) {
    const duskNorm = (nightIntensity - 0.35) / 0.2;
    scoreRestNight = 0.2 + duskNorm * 0.48;
  } else {
    scoreRestNight = 0.08 + nightIntensity * 0.24;
  }
  if (roleCode === CITIZEN_ROLE_CODE_SOLDIER) {
    scoreRestNight *= 0.72;
  }
  scoreRestNight = clampFinite(scoreRestNight, 0, 0.86, 0);

  // Weather attenuation for outdoor work/socializing
  const weatherClearPenalty = clampFinite(
    Math.max(
      rainWeight > 0.6 ? 0.65 : rainWeight * 0.35,
      stormWeight * 0.78,
      sandstormWeight * 0.78,
      snowWeight * 0.35,
    ),
    0,
    0.9,
    0,
  );
  const isClearWeather =
    !isStormMode &&
    !isSandstormMode &&
    rainWeight < 0.3 &&
    stormWeight < 0.2 &&
    sandstormWeight < 0.2 &&
    snowWeight < 0.45;

  // 4. Work commute (daytime nightIntensity < 0.35 when workshops/farms are built)
  let scoreWork = 0;
  if (hasWorkplaces) {
    const dayFactor =
      nightIntensity < CITIZEN_WORK_MAX_NIGHT_INTENSITY
        ? 1.0
        : nightIntensity < 0.55
          ? 1.0 - (nightIntensity - CITIZEN_WORK_MAX_NIGHT_INTENSITY) / 0.2
          : 0.08;
    const workplaceBonus = Math.min(0.05, Math.max(1, workplaceCount) * 0.012);
    const roleBonus =
      roleCode === CITIZEN_ROLE_CODE_WORKER || roleCode === CITIZEN_ROLE_CODE_SCHOLAR
        ? 0.03
        : roleCode === CITIZEN_ROLE_CODE_SOLDIER
          ? 0.05
          : 0;
    scoreWork =
      (0.67 + workplaceBonus + roleBonus + traitBias * 0.35) *
      dayFactor *
      (1 - weatherClearPenalty * 0.65);
  } else {
    scoreWork = 0.08 * (1 - nightIntensity * 0.6);
  }
  scoreWork = clampFinite(scoreWork, 0, 0.76, 0);

  // 5. Market socialize (day & evening with moralePct >= 65 and clear weather)
  const socialDayEveningFactor =
    nightIntensity <= CITIZEN_NIGHT_REST_THRESHOLD
      ? 1.0
      : nightIntensity < 0.75
        ? 1.0 - (nightIntensity - CITIZEN_NIGHT_REST_THRESHOLD) / 0.2
        : 0.08;

  let scoreMarket = 0;
  if (moralePct >= CITIZEN_MARKET_MORALE_THRESHOLD && isClearWeather) {
    const moraleBonus = ((moralePct - CITIZEN_MARKET_MORALE_THRESHOLD) / 35) * 0.09;
    const festivalBonus = isFestivalActive ? 0.05 : 0;
    const socialTrait = roleCode === CITIZEN_ROLE_CODE_SOLDIER ? -0.06 : -traitBias * 0.35;
    scoreMarket =
      (0.77 + moraleBonus + festivalBonus + socialTrait) * socialDayEveningFactor;
  } else {
    const baseMoraleRatio = moralePct / 100;
    scoreMarket =
      (0.18 + baseMoraleRatio * 0.24 + (isFestivalActive ? 0.14 : 0)) *
      socialDayEveningFactor *
      (1 - weatherClearPenalty * 0.7);
  }
  scoreMarket = clampFinite(scoreMarket, 0, 0.89, 0);

  out.scoreWork = scoreWork;
  out.scoreMarket = scoreMarket;
  out.scoreRestNight = scoreRestNight;
  out.scoreShelterWeather = scoreShelterWeather;
  out.scoreShelterDanger = scoreShelterDanger;

  // Choose highest score with hysteresis bonus on previous action
  const prevCode = citizenUtilityActionToCode(prevAction);
  const hasValidPrev = prevCode >= 0 && prevCode < CITIZEN_ACTION_COUNT;
  // Strictly forbid staying on `seek_shelter_danger` at Lv.1 or once danger is gone
  const prevBlocked =
    prevCode === CITIZEN_ACTION_CODE_SEEK_SHELTER_DANGER && !hasActiveDanger;

  let bestCode: number = CITIZEN_ACTION_CODE_WORK_COMMUTE;
  let bestScore = scoreWork;

  // Track raw scores plus hysteresis on prevCode
  const effWork =
    scoreWork +
    (hasValidPrev && !prevBlocked && prevCode === CITIZEN_ACTION_CODE_WORK_COMMUTE
      ? hysteresisBonus
      : 0);
  const effMarket =
    scoreMarket +
    (hasValidPrev && !prevBlocked && prevCode === CITIZEN_ACTION_CODE_MARKET_SOCIALIZE
      ? hysteresisBonus
      : 0);
  const effRest =
    scoreRestNight +
    (hasValidPrev && !prevBlocked && prevCode === CITIZEN_ACTION_CODE_REST_HOME_NIGHT
      ? hysteresisBonus
      : 0);
  const effWeather =
    scoreShelterWeather +
    (hasValidPrev && !prevBlocked && prevCode === CITIZEN_ACTION_CODE_SEEK_SHELTER_WEATHER
      ? hysteresisBonus
      : 0);
  const effDanger =
    hasActiveDanger
      ? scoreShelterDanger +
        (hasValidPrev && !prevBlocked && prevCode === CITIZEN_ACTION_CODE_SEEK_SHELTER_DANGER
          ? hysteresisBonus
          : 0)
      : 0;

  let bestEff = effWork;
  bestCode = CITIZEN_ACTION_CODE_WORK_COMMUTE;
  bestScore = scoreWork;

  if (effMarket > bestEff) {
    bestEff = effMarket;
    bestCode = CITIZEN_ACTION_CODE_MARKET_SOCIALIZE;
    bestScore = scoreMarket;
  }
  if (effRest > bestEff) {
    bestEff = effRest;
    bestCode = CITIZEN_ACTION_CODE_REST_HOME_NIGHT;
    bestScore = scoreRestNight;
  }
  if (effWeather > bestEff) {
    bestEff = effWeather;
    bestCode = CITIZEN_ACTION_CODE_SEEK_SHELTER_WEATHER;
    bestScore = scoreShelterWeather;
  }
  if (hasActiveDanger && effDanger > bestEff) {
    bestEff = effDanger;
    bestCode = CITIZEN_ACTION_CODE_SEEK_SHELTER_DANGER;
    bestScore = scoreShelterDanger;
  }

  // Respect minDwellSec unless an urgent emergency override triggers
  const isEmergencyOverride =
    (bestCode === CITIZEN_ACTION_CODE_SEEK_SHELTER_DANGER && hasActiveDanger) ||
    (bestCode === CITIZEN_ACTION_CODE_SEEK_SHELTER_WEATHER &&
      isSevereWeather &&
      prevCode !== CITIZEN_ACTION_CODE_SEEK_SHELTER_DANGER);

  if (
    hasValidPrev &&
    !prevBlocked &&
    bestCode !== prevCode &&
    timeInPrevActionSec < minDwellSec &&
    !isEmergencyOverride
  ) {
    bestCode = prevCode;
    switch (prevCode) {
      case CITIZEN_ACTION_CODE_WORK_COMMUTE:
        bestScore = scoreWork;
        break;
      case CITIZEN_ACTION_CODE_MARKET_SOCIALIZE:
        bestScore = scoreMarket;
        break;
      case CITIZEN_ACTION_CODE_REST_HOME_NIGHT:
        bestScore = scoreRestNight;
        break;
      case CITIZEN_ACTION_CODE_SEEK_SHELTER_WEATHER:
        bestScore = scoreShelterWeather;
        break;
      case CITIZEN_ACTION_CODE_SEEK_SHELTER_DANGER:
        bestScore = scoreShelterDanger;
        break;
      default:
        break;
    }
  }

  out.actionCode = bestCode;
  out.action = codeToCitizenUtilityAction(bestCode);
  out.score = clampFinite(bestScore, 0, 2, 0);
  out.speedMultiplier = ACTION_SPEED_BY_CODE[bestCode];
  out.switched = hasValidPrev ? bestCode !== prevCode : false;
  return out;
}

// ---------------------------------------------------------------------------
// Staggered Pool Stepping (Strictly Zero-Allocation)
// ---------------------------------------------------------------------------

const _poolEvalOutScratch: CitizenUtilityEvalOut = createCitizenUtilityEvalOut();
const _poolEvalInputScratch: {
  mainHouseLevel: number;
  nightIntensity: number;
  weatherMode: string;
  rainWeight: number;
  stormWeight: number;
  snowWeight: number;
  sandstormWeight: number;
  localDanger: number;
  moralePct: number;
  isFestivalActive: boolean;
  hasWorkplaces: boolean;
  workplaceCount: number;
  roleCode: number;
  traitBias: number;
  timeInPrevActionSec: number;
  minDwellSec: number;
  hysteresisBonus: number;
} = {
  mainHouseLevel: 1,
  nightIntensity: 0,
  weatherMode: 'clear',
  rainWeight: 0,
  stormWeight: 0,
  snowWeight: 0,
  sandstormWeight: 0,
  localDanger: 0,
  moralePct: 50,
  isFestivalActive: false,
  hasWorkplaces: false,
  workplaceCount: 0,
  roleCode: 0,
  traitBias: 0,
  timeInPrevActionSec: 0,
  minDwellSec: DEFAULT_MIN_DWELL_SEC,
  hysteresisBonus: DEFAULT_ACTION_HYSTERESIS_BONUS,
};

function assignTargetByActionInPlace(
  pool: CitizenUtilityPool,
  i: number,
  actionCode: number,
  hasRetreatOverride: boolean,
  retreatLocalX: number,
  retreatLocalZ: number,
): void {
  switch (actionCode) {
    case CITIZEN_ACTION_CODE_SEEK_SHELTER_DANGER:
      if (hasRetreatOverride) {
        pool.targetX[i] = retreatLocalX;
        pool.targetZ[i] = retreatLocalZ;
      } else {
        pool.targetX[i] = pool.retreatX[i];
        pool.targetZ[i] = pool.retreatZ[i];
      }
      break;
    case CITIZEN_ACTION_CODE_SEEK_SHELTER_WEATHER:
    case CITIZEN_ACTION_CODE_REST_HOME_NIGHT:
      pool.targetX[i] = pool.homeX[i];
      pool.targetZ[i] = pool.homeZ[i];
      break;
    case CITIZEN_ACTION_CODE_MARKET_SOCIALIZE:
      pool.targetX[i] = pool.marketX[i];
      pool.targetZ[i] = pool.marketZ[i];
      break;
    case CITIZEN_ACTION_CODE_WORK_COMMUTE:
    default:
      pool.targetX[i] = pool.workX[i];
      pool.targetZ[i] = pool.workZ[i];
      break;
  }
}

function stepYawSmoothly(currentYaw: number, targetYaw: number, maxDeltaRad: number): number {
  const cur = Number.isFinite(currentYaw) ? currentYaw : 0;
  const tgt = Number.isFinite(targetYaw) ? targetYaw : cur;
  const diff = Math.atan2(Math.sin(tgt - cur), Math.cos(tgt - cur));
  if (Math.abs(diff) <= maxDeltaRad) return tgt;
  const next = cur + Math.sign(diff) * maxDeltaRad;
  if (next > Math.PI) return next - TWO_PI;
  if (next < -Math.PI) return next + TWO_PI;
  return next;
}

/**
 * Advances a pre-allocated SoA `CitizenUtilityPool` in-place with ZERO heap allocations.
 * Uses staggered per-citizen evaluation intervals (0.6s–1.2s; stretched on low/Auto-Lite)
 * and smooth heading interpolation with no in-place spinning.
 *
 * Returns the number of citizens that re-evaluated their utility curves this step.
 */
export function stepCitizenUtilityPoolInPlace(
  pool: CitizenUtilityPool,
  context: CitizenUtilityStepContext | null | undefined,
  dt: number,
): number {
  if (!pool || !context || pool.activeCount <= 0) return 0;
  if (context.isModalOverlayOpen === true) return 0;

  const safeDt = typeof dt === 'number' && Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
  const count = Math.min(pool.activeCount, pool.capacity);

  const isLowQuality = context.isAutoLite === true || context.graphicsQuality === 'low';
  const intervalScale = isLowQuality ? LOW_QUALITY_EVAL_INTERVAL_MULTIPLIER : 1.0;
  const prefersReducedMotion = context.prefersReducedMotion === true;
  const forceReevaluate = context.forceReevaluate === true;
  const integratePositions = context.integratePositions !== false;

  const mainHouseLevel = Math.max(
    1,
    Math.floor(clampFinite(context.mainHouseLevel, 1, 100, 1)),
  );
  const worldOriginX = clampFinite(context.worldOriginX, -100_000, 100_000, 0);
  const worldOriginZ = clampFinite(context.worldOriginZ, -100_000, 100_000, 0);
  const worldScale = clampFinite(context.worldScale, 0.01, 1000, 1);
  const invWorldScale = 1 / worldScale;
  const baseMoveSpeed = clampFinite(context.baseMoveSpeed, 0, 100, 0.72);
  const turnRate = clampFinite(context.turnRateRadPerSec, 0.1, 20, 6.5);
  const arriveThreshold = clampFinite(context.arriveThreshold, 0.02, 10, 0.22);
  const arriveSq = arriveThreshold * arriveThreshold;

  const hasRetreatOverride =
    typeof context.retreatWorldX === 'number' &&
    Number.isFinite(context.retreatWorldX) &&
    typeof context.retreatWorldZ === 'number' &&
    Number.isFinite(context.retreatWorldZ);
  const retreatLocalX = hasRetreatOverride
    ? (context.retreatWorldX! - worldOriginX) * invWorldScale
    : 0;
  const retreatLocalZ = hasRetreatOverride
    ? (context.retreatWorldZ! - worldOriginZ) * invWorldScale
    : 0;

  const influenceMap = mainHouseLevel >= 2 ? context.influenceMap ?? null : null;
  const hasDangerOverride =
    typeof context.localDangerOverride === 'number' &&
    Number.isFinite(context.localDangerOverride);
  const safeDangerOverride = hasDangerOverride
    ? clampFinite(context.localDangerOverride, 0, 100, 0)
    : 0;

  // Fill shared context fields once per tick (zero allocation)
  _poolEvalInputScratch.mainHouseLevel = mainHouseLevel;
  _poolEvalInputScratch.nightIntensity = clampFinite(context.nightIntensity, 0, 1, 0);
  _poolEvalInputScratch.weatherMode =
    typeof context.weatherMode === 'string' ? context.weatherMode : 'clear';
  _poolEvalInputScratch.rainWeight = clampFinite(context.rainWeight, 0, 1, 0);
  _poolEvalInputScratch.stormWeight = clampFinite(context.stormWeight, 0, 1, 0);
  _poolEvalInputScratch.snowWeight = clampFinite(context.snowWeight, 0, 1, 0);
  _poolEvalInputScratch.sandstormWeight = clampFinite(context.sandstormWeight, 0, 1, 0);
  _poolEvalInputScratch.moralePct = clampFinite(context.moralePct, 0, 100, 50);
  _poolEvalInputScratch.isFestivalActive = context.isFestivalActive === true;
  _poolEvalInputScratch.workplaceCount =
    typeof context.workplaceCount === 'number' && Number.isFinite(context.workplaceCount)
      ? Math.max(0, Math.floor(context.workplaceCount))
      : 0;
  _poolEvalInputScratch.hasWorkplaces =
    context.hasWorkplaces === true ||
    (context.hasWorkplaces !== false && _poolEvalInputScratch.workplaceCount > 0);
  _poolEvalInputScratch.minDwellSec = clampFinite(
    context.minDwellSec,
    0,
    30,
    DEFAULT_MIN_DWELL_SEC,
  );
  _poolEvalInputScratch.hysteresisBonus = clampFinite(
    context.hysteresisBonus,
    0,
    0.5,
    DEFAULT_ACTION_HYSTERESIS_BONUS,
  );

  let evaluatedCount = 0;

  for (let i = 0; i < count; i += 1) {
    pool.timeInAction[i] += safeDt;
    const prevTimer = pool.evalTimer[i] - safeDt;

    const shouldEval = forceReevaluate || prevTimer <= 0;
    if (shouldEval) {
      pool.evalTimer[i] = pool.evalInterval[i] * intervalScale;
      evaluatedCount += 1;

      let localDanger = 0;
      if (mainHouseLevel >= 2) {
        if (influenceMap) {
          const wx = worldOriginX + pool.posX[i] * worldScale;
          const wz = worldOriginZ + pool.posZ[i] * worldScale;
          sampleInfluenceAtWorldInto(influenceMap, wx, wz, _sampleScratch);
          localDanger = _sampleScratch.danger;
        }
        if (hasDangerOverride && safeDangerOverride > localDanger) {
          localDanger = safeDangerOverride;
        }
      }

      _poolEvalInputScratch.localDanger = localDanger;
      _poolEvalInputScratch.roleCode = pool.roleCode[i];
      _poolEvalInputScratch.traitBias = pool.traitBias[i];
      _poolEvalInputScratch.timeInPrevActionSec = pool.timeInAction[i];

      const prevCode = pool.actionCode[i];
      evaluateCitizenUtilityActionInto(_poolEvalInputScratch, prevCode, _poolEvalOutScratch);

      const scoreBase = i * CITIZEN_ACTION_COUNT;
      pool.scores[scoreBase + CITIZEN_ACTION_CODE_WORK_COMMUTE] = _poolEvalOutScratch.scoreWork;
      pool.scores[scoreBase + CITIZEN_ACTION_CODE_MARKET_SOCIALIZE] =
        _poolEvalOutScratch.scoreMarket;
      pool.scores[scoreBase + CITIZEN_ACTION_CODE_REST_HOME_NIGHT] =
        _poolEvalOutScratch.scoreRestNight;
      pool.scores[scoreBase + CITIZEN_ACTION_CODE_SEEK_SHELTER_WEATHER] =
        _poolEvalOutScratch.scoreShelterWeather;
      pool.scores[scoreBase + CITIZEN_ACTION_CODE_SEEK_SHELTER_DANGER] =
        _poolEvalOutScratch.scoreShelterDanger;

      const nextCode = _poolEvalOutScratch.actionCode;
      if (nextCode !== prevCode) {
        pool.actionCode[i] = nextCode;
        pool.timeInAction[i] = 0;
        pool.needsTargetUpdate[i] = 1;
      } else if (forceReevaluate) {
        pool.needsTargetUpdate[i] = 1;
      }

      const speedMult =
        prefersReducedMotion && _poolEvalOutScratch.speedMultiplier > 1.0
          ? 0.72
          : _poolEvalOutScratch.speedMultiplier;
      pool.speedMultiplier[i] = speedMult;

      assignTargetByActionInPlace(
        pool,
        i,
        nextCode,
        hasRetreatOverride,
        retreatLocalX,
        retreatLocalZ,
      );
    } else {
      pool.evalTimer[i] = prevTimer;
    }

    if (integratePositions && safeDt > 0) {
      const dx = pool.targetX[i] - pool.posX[i];
      const dz = pool.targetZ[i] - pool.posZ[i];
      const distSq = dx * dx + dz * dz;
      if (distSq > arriveSq) {
        const dist = Math.sqrt(distSq);
        const speed = baseMoveSpeed * pool.speedMultiplier[i];
        const step = Math.min(dist, speed * safeDt);
        const dirX = dx / dist;
        const dirZ = dz / dist;
        pool.posX[i] += dirX * step;
        pool.posZ[i] += dirZ * step;
        if (!prefersReducedMotion) {
          const desiredYaw = Math.atan2(dirX, dirZ);
          pool.yaw[i] = stepYawSmoothly(pool.yaw[i], desiredYaw, turnRate * safeDt);
        }
      }
      // When within arriveThreshold, intentionally NEVER rotate yaw (zero in-place spinning)
    }
  }

  return evaluatedCount;
}
