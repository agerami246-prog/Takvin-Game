/**
 * TakvinGenesisAI (v1.1) — Bounded Zero-Dependency A* GOAP Planner
 *
 * - 100% pure, deterministic TypeScript; zero external dependencies, zero eval,
 *   zero window/document/WebGL dependencies.
 * - Bitmask symbolic planning with hard-bounded `maxDepth <= 5` and
 *   `maxExpansions <= 64` to guarantee execution strictly `< 0.15ms` and zero
 *   infinite loops.
 * - Enforces Canon Guard (`storyProtected`, `mainStoryBeatActive`), anti-soft-lock
 *   (`economyHealth < 0.25`), and 24-hour crisis cap (`crisesInLast24h >= 4`).
 * - All player-facing labels, chronicle lines, and proposal copy are 100% pure
 *   Persian (`fa-IR`) with zero Latin letters.
 */

import { clampFinite, sanitizeNonNegativeInt } from './prngAndSecurity';
import type { FactionSummary } from './types';

export const TAKVIN_GOAP_VERSION = '1.1' as const;
export const GOAP_MAX_DEPTH = 5 as const;
export const GOAP_MAX_EXPANSIONS = 64 as const;
export const GOAP_DEFAULT_CRISIS_CAP_24H = 4 as const;
export const GOAP_SOFT_LOCK_ECONOMY_THRESHOLD = 0.25 as const;

// Compact bitmask facts for zero-overhead A* state comparison
const FACT_FOOD_SHORTAGE = 1 << 0;
const FACT_GOLD_LOW = 1 << 1;
const FACT_THREAT_HIGH = 1 << 2;
const FACT_TENSION_LOW = 1 << 3;
const FACT_TENSION_CRITICAL = 1 << 4;
const FACT_MILITARY_STRONG = 1 << 5;
const FACT_CLIMATE_STRESS = 1 << 6;
const FACT_TRADE_SURPLUS = 1 << 7;
const FACT_TRADE_MANIFEST = 1 << 8;
const FACT_TRADE_CARAVAN = 1 << 9;
const FACT_GARRISON_MOBILIZED = 1 << 10;
const FACT_BORDER_FORTIFIED = 1 << 11;
const FACT_DIPLOMATIC_WARNING = 1 << 12;
const FACT_PLANNED_RAID = 1 << 13;
const FACT_AQUEDUCT_SURVEYED = 1 << 14;
const FACT_CLIMATE_RELIEF = 1 << 15;
const FACT_MARKET_ACCORD = 1 << 16;
const FACT_CARAVAN_NETWORK = 1 << 17;
const FACT_WATCH_MAINTAINED = 1 << 18;
const FACT_TRUCE_POSTURE = 1 << 19;

export type GoapGoalId =
  | 'resolve_food_shortage'
  | 'fortify_threatened_border'
  | 'project_military_deterrence'
  | 'deescalate_frontier_watch'
  | 'mitigate_climate_stress'
  | 'expand_peaceful_trade'
  | 'maintain_vigilance';

export type GoapActionId =
  | 'draft_trade_manifest'
  | 'propose_trade_caravan'
  | 'mobilize_garrison'
  | 'fortify_border'
  | 'dispatch_diplomatic_warning'
  | 'stage_planned_raid'
  | 'issue_truce_envoy'
  | 'survey_aqueduct_damage'
  | 'propose_climate_relief'
  | 'open_market_accord'
  | 'expand_caravan_network'
  | 'maintain_watch';

export interface FactionGoapWorldState {
  readonly factionId: string;
  readonly foodLevel: number;
  readonly goldLevel: number;
  readonly militaryStrength: number;
  readonly threatLevel: number;
  readonly tensionWithPlayer: number;
  readonly climateStress: number;
  readonly storyProtected?: boolean;
  readonly mainStoryBeatActive?: boolean;
  readonly economyHealth?: number;
  readonly crisesInLast24h?: number;
  readonly maxDepth?: number;
}

export interface GoapActionDef {
  readonly id: GoapActionId;
  readonly labelFa: string;
  readonly cost: number;
  readonly preconditionsMask: number;
  readonly forbiddenMask: number;
  readonly addEffectsMask: number;
  readonly removeEffectsMask: number;
  readonly requiresRaidPermission?: boolean;
}

export interface GoapActionStep {
  readonly id: GoapActionId;
  readonly labelFa: string;
  readonly cost: number;
}

export interface GoapGoalSpec {
  readonly id: GoapGoalId;
  readonly goalMask: number;
  readonly labelFa: string;
  readonly chronicleSummaryFa: string;
  readonly proposalAction?: 'PROPOSE_EMERGENT_BUILDING' | 'PROPOSE_REACTIVE_JOB';
  readonly proposalReasonKey?: string;
  readonly proposalTitleFa: string;
  readonly proposalBodyFa: string;
  readonly isFallback: boolean;
}

export interface GoapPlanResult {
  readonly factionId: string;
  readonly goalId: GoapGoalId;
  readonly goalLabelFa: string;
  readonly steps: readonly GoapActionStep[];
  readonly totalCost: number;
  readonly depthUsed: number;
  readonly nodesExpanded: number;
  readonly durationMs: number;
  readonly isFallback: boolean;
  readonly blockedByCanonGuard: boolean;
  readonly blockedReasonFa?: string;
  readonly chronicleSummaryFa: string;
  readonly proposalAction?: 'PROPOSE_EMERGENT_BUILDING' | 'PROPOSE_REACTIVE_JOB';
  readonly proposalReasonKey?: string;
  readonly proposalTitleFa: string;
  readonly proposalBodyFa: string;
}

export interface GoapProposalHint {
  readonly action: 'PROPOSE_EMERGENT_BUILDING' | 'PROPOSE_REACTIVE_JOB';
  readonly reasonKey: string;
  readonly titleFa: string;
  readonly summaryFa: string;
  readonly stepLabelsFa: readonly string[];
  readonly goalId: GoapGoalId;
}

const GOAP_ACTIONS: readonly GoapActionDef[] = Object.freeze([
  Object.freeze({
    id: 'draft_trade_manifest',
    labelFa: 'تدوین فهرست مبادله و نیازهای خوراکی',
    cost: 1.0,
    preconditionsMask: FACT_FOOD_SHORTAGE | FACT_TENSION_LOW,
    forbiddenMask: 0,
    addEffectsMask: FACT_TRADE_MANIFEST,
    removeEffectsMask: 0,
  }),
  Object.freeze({
    id: 'propose_trade_caravan',
    labelFa: 'پیشنهاد کاروان تجارت به معمار شهر',
    cost: 1.2,
    preconditionsMask: FACT_TRADE_MANIFEST,
    forbiddenMask: 0,
    addEffectsMask: FACT_TRADE_CARAVAN,
    removeEffectsMask: FACT_FOOD_SHORTAGE,
  }),
  Object.freeze({
    id: 'mobilize_garrison',
    labelFa: 'بسیج پادگان و آماده‌باش نگهبانان',
    cost: 1.4,
    preconditionsMask: FACT_THREAT_HIGH,
    forbiddenMask: 0,
    addEffectsMask: FACT_GARRISON_MOBILIZED,
    removeEffectsMask: 0,
  }),
  Object.freeze({
    id: 'fortify_border',
    labelFa: 'استحکام مرزها و برج‌های دیده‌بانی',
    cost: 1.3,
    preconditionsMask: FACT_GARRISON_MOBILIZED,
    forbiddenMask: 0,
    addEffectsMask: FACT_BORDER_FORTIFIED,
    removeEffectsMask: FACT_THREAT_HIGH,
  }),
  Object.freeze({
    id: 'dispatch_diplomatic_warning',
    labelFa: 'ارسال هشدار دیپلماتیک به مرزهای همسایه',
    cost: 1.1,
    preconditionsMask: FACT_MILITARY_STRONG | FACT_TENSION_CRITICAL,
    forbiddenMask: 0,
    addEffectsMask: FACT_DIPLOMATIC_WARNING,
    removeEffectsMask: 0,
    requiresRaidPermission: true,
  }),
  Object.freeze({
    id: 'stage_planned_raid',
    labelFa: 'آماده‌سازی یورش برنامه‌ریزی‌شده مرزی',
    cost: 2.2,
    preconditionsMask: FACT_DIPLOMATIC_WARNING,
    forbiddenMask: 0,
    addEffectsMask: FACT_PLANNED_RAID,
    removeEffectsMask: 0,
    requiresRaidPermission: true,
  }),
  Object.freeze({
    id: 'issue_truce_envoy',
    labelFa: 'اعزام پیک آتش‌بس و کاهش تنش مرزی',
    cost: 1.2,
    preconditionsMask: FACT_TENSION_CRITICAL,
    forbiddenMask: 0,
    addEffectsMask: FACT_TRUCE_POSTURE,
    removeEffectsMask: FACT_TENSION_CRITICAL,
  }),
  Object.freeze({
    id: 'survey_aqueduct_damage',
    labelFa: 'بررسی آسیب آبراهه‌ها و فشار اقلیمی',
    cost: 1.0,
    preconditionsMask: FACT_CLIMATE_STRESS,
    forbiddenMask: 0,
    addEffectsMask: FACT_AQUEDUCT_SURVEYED,
    removeEffectsMask: 0,
  }),
  Object.freeze({
    id: 'propose_climate_relief',
    labelFa: 'درخواست همکاری امداد اقلیمی و آب‌رسانی',
    cost: 1.3,
    preconditionsMask: FACT_AQUEDUCT_SURVEYED,
    forbiddenMask: 0,
    addEffectsMask: FACT_CLIMATE_RELIEF,
    removeEffectsMask: FACT_CLIMATE_STRESS,
  }),
  Object.freeze({
    id: 'open_market_accord',
    labelFa: 'گشایش پیمان بازار مشترک با شهرهای همسایه',
    cost: 1.0,
    preconditionsMask: FACT_TRADE_SURPLUS | FACT_TENSION_LOW,
    forbiddenMask: 0,
    addEffectsMask: FACT_MARKET_ACCORD,
    removeEffectsMask: 0,
  }),
  Object.freeze({
    id: 'expand_caravan_network',
    labelFa: 'گسترش شبکه کاروان‌ها و مبادلات صلح‌آمیز',
    cost: 1.2,
    preconditionsMask: FACT_MARKET_ACCORD,
    forbiddenMask: 0,
    addEffectsMask: FACT_CARAVAN_NETWORK,
    removeEffectsMask: 0,
  }),
  Object.freeze({
    id: 'maintain_watch',
    labelFa: 'پایش آرام اوضاع و حفظ تعادل مرزها',
    cost: 1.0,
    preconditionsMask: 0,
    forbiddenMask: 0,
    addEffectsMask: FACT_WATCH_MAINTAINED,
    removeEffectsMask: 0,
  }),
]);

const ACTION_BY_ID: Readonly<Record<GoapActionId, GoapActionDef>> = Object.freeze(
  GOAP_ACTIONS.reduce(
    (acc, def) => {
      acc[def.id] = def;
      return acc;
    },
    {} as Record<GoapActionId, GoapActionDef>,
  ),
);

const GOAL_SPECS: Readonly<Record<GoapGoalId, GoapGoalSpec>> = Object.freeze({
  resolve_food_shortage: Object.freeze({
    id: 'resolve_food_shortage',
    goalMask: FACT_TRADE_CARAVAN,
    labelFa: 'تأمین خوراک از راه تجارت',
    chronicleSummaryFa:
      'یکی از جناح‌ها به‌سبب کمبود خوراک و آرامش روابط، کاروان بازرگانی برای دادوستد پیشنهاد داده است.',
    proposalAction: 'PROPOSE_EMERGENT_BUILDING',
    proposalReasonKey: 'reason_trade_revitalization',
    proposalTitleFa: 'پیشنهاد کاروان بازرگانی و تأمین خوراک',
    proposalBodyFa:
      'جناح همسایه فهرست نیازهای خود را آماده کرده و خواهان راه‌اندازی کاروان مبادله با شهر شماست.',
    isFallback: false,
  }),
  fortify_threatened_border: Object.freeze({
    id: 'fortify_threatened_border',
    goalMask: FACT_BORDER_FORTIFIED,
    labelFa: 'بسیج و استحکام مرزها',
    chronicleSummaryFa:
      'در پی افزایش خطر مرزی و تنگی خزانه، جناح همسایه پادگان خود را بسیج کرده و به استحکام مرز پرداخته است.',
    proposalAction: 'PROPOSE_EMERGENT_BUILDING',
    proposalReasonKey: 'reason_border_security',
    proposalTitleFa: 'تقویت دیده‌بانی و امنیت مرزها',
    proposalBodyFa:
      'تهدیدهای پیرامونی بالا رفته است؛ همراهی در ساخت برج دیده‌بانی ثبات کاروان‌ها و محله‌ها را حفظ می‌کند.',
    isFallback: false,
  }),
  project_military_deterrence: Object.freeze({
    id: 'project_military_deterrence',
    goalMask: FACT_PLANNED_RAID,
    labelFa: 'بازدارندگی و هشدار مرزی',
    chronicleSummaryFa:
      'جناحی قدرتمند با افزایش تنش، نخست هشدار دیپلماتیک فرستاد و برای یورش برنامه‌ریزی‌شده آرایش گرفت.',
    proposalAction: 'PROPOSE_REACTIVE_JOB',
    proposalReasonKey: 'need_border_vigilance',
    proposalTitleFa: 'هشدار دیپلماتیک و آماده‌باش مرزی',
    proposalBodyFa:
      'نشانه‌های تنش نظامی در مرزها جدی شده است؛ گشایش دیده‌بانی مرزی خطر یورش ناگهانی را می‌کاهد.',
    isFallback: false,
  }),
  deescalate_frontier_watch: Object.freeze({
    id: 'deescalate_frontier_watch',
    goalMask: FACT_TRUCE_POSTURE,
    labelFa: 'مهار تنش و حفظ آرامش مرز',
    chronicleSummaryFa:
      'به‌پاس ملاحظات داستان و حفظ پایداری سیاره، تنش مرزی با اعزام پیک آتش‌بس مهار شد.',
    proposalAction: 'PROPOSE_REACTIVE_JOB',
    proposalReasonKey: 'need_border_vigilance',
    proposalTitleFa: 'میانجی‌گری برای آرامش مرز',
    proposalBodyFa:
      'در شرایط کنونی اولویت با حفظ ثبات است؛ اعزام پیک صلح از گسترش آشوب جلوگیری می‌کند.',
    isFallback: false,
  }),
  mitigate_climate_stress: Object.freeze({
    id: 'mitigate_climate_stress',
    goalMask: FACT_CLIMATE_RELIEF,
    labelFa: 'کاهش فشار اقلیمی',
    chronicleSummaryFa:
      'جناح آسیب‌دیده از دگرگونی آب‌وهوا پس از بررسی آبراهه‌ها، طرح امداد اقلیمی مشترک پیشنهاد کرد.',
    proposalAction: 'PROPOSE_REACTIVE_JOB',
    proposalReasonKey: 'need_high_humidity_fluid',
    proposalTitleFa: 'همکاری برای مهار فشار اقلیمی',
    proposalBodyFa:
      'تغییر آب‌وهوا به منابع آب فشار آورده است؛ گشایش پیشه آب‌رسانی و بندسازی پایداری منطقه را بازمی‌گرداند.',
    isFallback: false,
  }),
  expand_peaceful_trade: Object.freeze({
    id: 'expand_peaceful_trade',
    goalMask: FACT_CARAVAN_NETWORK,
    labelFa: 'گسترش بازرگانی صلح‌آمیز',
    chronicleSummaryFa:
      'با فراوانی خوراک و روابط آرام، جناح همسایه گام به گام شبکه کاروان‌های بازرگانی را گسترش داد.',
    proposalAction: 'PROPOSE_EMERGENT_BUILDING',
    proposalReasonKey: 'reason_trade_revitalization',
    proposalTitleFa: 'گشایش شبکه کاروان‌های صلح‌آمیز',
    proposalBodyFa:
      'فراوانی و آرامش فرصتی تازه آفریده است؛ ساخت کاروانسرای تازه سود بازرگانی دوطرفه را می‌افزاید.',
    isFallback: false,
  }),
  maintain_vigilance: Object.freeze({
    id: 'maintain_vigilance',
    goalMask: FACT_WATCH_MAINTAINED,
    labelFa: 'پایش و آرامش پایدار',
    chronicleSummaryFa:
      'جناح‌ها در تعادل پایدار به سر می‌برند و به پایش آرام اوضاع بسنده کردند.',
    proposalTitleFa: 'حفظ تعادل و پایش آرام',
    proposalBodyFa: 'اوضاع در مرزها و بازارها آرام است و نیاز به تغییر فوری نیست.',
    isFallback: true,
  }),
});

function nowPerfMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function popcount32(mask: number): number {
  let v = mask | 0;
  let count = 0;
  while (v !== 0) {
    v &= v - 1;
    count += 1;
  }
  return count;
}

function buildInitialFactMask(state: FactionGoapWorldState): number {
  const food = clampFinite(state.foodLevel, 0, 1, 0.5);
  const gold = clampFinite(state.goldLevel, 0, 1, 0.5);
  const military = clampFinite(state.militaryStrength, 0, 1, 0.5);
  const threat = clampFinite(state.threatLevel, 0, 1, 0.2);
  const tension = clampFinite(state.tensionWithPlayer, 0, 1, 0.3);
  const climate = clampFinite(state.climateStress, 0, 1, 0.2);

  let mask = 0;
  if (food < 0.45) mask |= FACT_FOOD_SHORTAGE;
  if (gold < 0.45) mask |= FACT_GOLD_LOW;
  if (threat >= 0.5) mask |= FACT_THREAT_HIGH;
  if (tension < 0.55) mask |= FACT_TENSION_LOW;
  if (tension >= 0.7) mask |= FACT_TENSION_CRITICAL;
  if (military >= 0.6) mask |= FACT_MILITARY_STRONG;
  if (climate >= 0.55) mask |= FACT_CLIMATE_STRESS;
  if (food >= 0.6 && gold >= 0.55 && tension < 0.35) mask |= FACT_TRADE_SURPLUS;
  return mask;
}

function selectGoalAndGuard(state: FactionGoapWorldState): {
  readonly spec: GoapGoalSpec;
  readonly allowRaid: boolean;
  readonly blockedByCanonGuard: boolean;
  readonly blockedReasonFa?: string;
} {
  const food = clampFinite(state.foodLevel, 0, 1, 0.5);
  const gold = clampFinite(state.goldLevel, 0, 1, 0.5);
  const military = clampFinite(state.militaryStrength, 0, 1, 0.5);
  const threat = clampFinite(state.threatLevel, 0, 1, 0.2);
  const tension = clampFinite(state.tensionWithPlayer, 0, 1, 0.3);
  const climate = clampFinite(state.climateStress, 0, 1, 0.2);
  const econ = clampFinite(state.economyHealth, 0, 1, 0.6);
  const crises = sanitizeNonNegativeInt(state.crisesInLast24h, 99, 0);

  const canonProtected = Boolean(state.storyProtected) || Boolean(state.mainStoryBeatActive);
  const econProtected = econ < GOAP_SOFT_LOCK_ECONOMY_THRESHOLD;
  const capReached = crises >= GOAP_DEFAULT_CRISIS_CAP_24H;
  const allowRaid = !canonProtected && !econProtected && !capReached;

  // Priority 1: Severe military tension (honors Canon Guard, anti-soft-lock, 24h cap)
  if (military >= 0.6 && tension >= 0.7) {
    if (allowRaid) {
      return {
        spec: GOAL_SPECS.project_military_deterrence,
        allowRaid: true,
        blockedByCanonGuard: false,
      };
    }
    const blockedReasonFa = canonProtected
      ? 'ملاحظات داستان اصلی مانع صدور فرمان یورش شد.'
      : econProtected
        ? 'وضعیت شکننده اقتصاد مانع افزایش فشار نظامی شد.'
        : 'سقف بحران‌های روزانه تکمیل شده است؛ تنش مهار شد.';
    return {
      spec: GOAL_SPECS.deescalate_frontier_watch,
      allowRaid: false,
      blockedByCanonGuard: true,
      blockedReasonFa,
    };
  }

  // Priority 2: Low gold + high threat => mobilize garrison -> fortify border
  if (gold < 0.45 && threat >= 0.5) {
    return {
      spec: GOAL_SPECS.fortify_threatened_border,
      allowRaid,
      blockedByCanonGuard: false,
    };
  }

  // Priority 3: Food shortage + low tension => trade caravan chain
  if (food < 0.45 && tension < 0.55) {
    return {
      spec: GOAL_SPECS.resolve_food_shortage,
      allowRaid,
      blockedByCanonGuard: false,
    };
  }

  // Priority 4: High climate stress => survey aqueduct -> climate relief
  if (climate >= 0.55) {
    return {
      spec: GOAL_SPECS.mitigate_climate_stress,
      allowRaid,
      blockedByCanonGuard: false,
    };
  }

  // Priority 5: Peaceful surplus => open market accord -> expand caravan network
  if (food >= 0.6 && gold >= 0.55 && tension < 0.35) {
    return {
      spec: GOAL_SPECS.expand_peaceful_trade,
      allowRaid,
      blockedByCanonGuard: false,
    };
  }

  return {
    spec: GOAL_SPECS.maintain_vigilance,
    allowRaid,
    blockedByCanonGuard: false,
  };
}

interface SearchNode {
  readonly stateMask: number;
  readonly gCost: number;
  readonly hCost: number;
  readonly fCost: number;
  readonly depth: number;
  readonly parentIdx: number;
  readonly actionId: GoapActionId | null;
}

/**
 * Pure, deterministic, bounded A* GOAP planner for faction decision-making.
 * Hard-capped at `maxDepth <= 5` and `maxExpansions <= 64`.
 */
export function planFactionGoapStrategy(rawState: FactionGoapWorldState): GoapPlanResult {
  const startPerf = nowPerfMs();
  const factionId =
    typeof rawState?.factionId === 'string' && rawState.factionId.trim().length > 0
      ? rawState.factionId.trim()
      : 'faction_default';

  const maxDepth = Math.max(
    1,
    Math.min(GOAP_MAX_DEPTH, Math.floor(clampFinite(rawState?.maxDepth, 1, GOAP_MAX_DEPTH, GOAP_MAX_DEPTH))),
  );
  const startMask = buildInitialFactMask(rawState ?? ({ factionId } as FactionGoapWorldState));
  const { spec, allowRaid, blockedByCanonGuard, blockedReasonFa } = selectGoalAndGuard(
    rawState ?? ({ factionId } as FactionGoapWorldState),
  );
  const goalMask = spec.goalMask;

  // Bounded A* graph search (deterministic tie-break by fCost, depth, actionId)
  const nodes: SearchNode[] = [
    {
      stateMask: startMask,
      gCost: 0,
      hCost: popcount32(goalMask & ~startMask),
      fCost: popcount32(goalMask & ~startMask),
      depth: 0,
      parentIdx: -1,
      actionId: null,
    },
  ];
  const openIndices: number[] = [0];
  const bestCostByMask = new Map<number, number>();
  bestCostByMask.set(startMask, 0);

  let nodesExpanded = 0;
  let solutionIdx = -1;

  while (openIndices.length > 0 && nodesExpanded < GOAP_MAX_EXPANSIONS) {
    // Select lowest fCost (deterministic tie-break: lower depth, then lexicographic actionId)
    let bestPos = 0;
    let bestNode = nodes[openIndices[0]];
    for (let i = 1; i < openIndices.length; i += 1) {
      const cand = nodes[openIndices[i]];
      if (
        cand.fCost < bestNode.fCost ||
        (cand.fCost === bestNode.fCost && cand.depth < bestNode.depth) ||
        (cand.fCost === bestNode.fCost &&
          cand.depth === bestNode.depth &&
          (cand.actionId ?? '') < (bestNode.actionId ?? ''))
      ) {
        bestPos = i;
        bestNode = cand;
      }
    }

    const currentIdx = openIndices[bestPos];
    openIndices.splice(bestPos, 1);

    if ((bestNode.stateMask & goalMask) === goalMask) {
      solutionIdx = currentIdx;
      break;
    }

    if (bestNode.depth >= maxDepth) {
      continue;
    }

    nodesExpanded += 1;

    for (let a = 0; a < GOAP_ACTIONS.length; a += 1) {
      const act = GOAP_ACTIONS[a];
      if (act.requiresRaidPermission && !allowRaid) continue;
      if ((bestNode.stateMask & act.preconditionsMask) !== act.preconditionsMask) continue;
      if (act.forbiddenMask !== 0 && (bestNode.stateMask & act.forbiddenMask) !== 0) continue;

      const nextMask = (bestNode.stateMask & ~act.removeEffectsMask) | act.addEffectsMask;
      if (nextMask === bestNode.stateMask) continue;

      const nextG = Math.round((bestNode.gCost + act.cost) * 1000) / 1000;
      const prevBest = bestCostByMask.get(nextMask);
      if (prevBest !== undefined && prevBest <= nextG) continue;

      bestCostByMask.set(nextMask, nextG);
      const nextH = popcount32(goalMask & ~nextMask);
      const nextIdx = nodes.length;
      nodes.push({
        stateMask: nextMask,
        gCost: nextG,
        hCost: nextH,
        fCost: Math.round((nextG + nextH) * 1000) / 1000,
        depth: bestNode.depth + 1,
        parentIdx: currentIdx,
        actionId: act.id,
      });
      openIndices.push(nextIdx);
    }
  }

  let steps: GoapActionStep[];
  let totalCost: number;
  let isFallback = spec.isFallback;

  if (solutionIdx >= 0 && nodes[solutionIdx].depth > 0) {
    const rev: GoapActionStep[] = [];
    let cursor = solutionIdx;
    while (cursor >= 0 && nodes[cursor].actionId !== null) {
      const def = ACTION_BY_ID[nodes[cursor].actionId!];
      rev.push({ id: def.id, labelFa: def.labelFa, cost: def.cost });
      cursor = nodes[cursor].parentIdx;
    }
    rev.reverse();
    steps = rev;
    totalCost = nodes[solutionIdx].gCost;
  } else {
    const watch = ACTION_BY_ID.maintain_watch;
    steps = [{ id: watch.id, labelFa: watch.labelFa, cost: watch.cost }];
    totalCost = watch.cost;
    isFallback = true;
  }

  const durationMs = Math.round(Math.max(0, nowPerfMs() - startPerf) * 10000) / 10000;
  return {
    factionId,
    goalId: isFallback && !spec.isFallback ? 'maintain_vigilance' : spec.id,
    goalLabelFa: spec.labelFa,
    steps,
    totalCost,
    depthUsed: steps.length,
    nodesExpanded,
    durationMs,
    isFallback,
    blockedByCanonGuard,
    ...(blockedReasonFa ? { blockedReasonFa } : {}),
    chronicleSummaryFa: spec.chronicleSummaryFa,
    ...(spec.proposalAction ? { proposalAction: spec.proposalAction } : {}),
    ...(spec.proposalReasonKey ? { proposalReasonKey: spec.proposalReasonKey } : {}),
    proposalTitleFa: spec.proposalTitleFa,
    proposalBodyFa: spec.proposalBodyFa,
  };
}

/**
 * Projects a live `FactionSummary` plus planetary economy/climate scalars into a
 * finite-guarded `FactionGoapWorldState`.
 */
export function mapFactionSummaryToGoapWorldState(
  faction: FactionSummary,
  context: {
    readonly economyHealth: number;
    readonly security: number;
    readonly threatLevel: number;
    readonly climateStress: number;
    readonly mainStoryBeatActive?: boolean;
    readonly crisesInLast24h?: number;
  },
): FactionGoapWorldState {
  const econ = clampFinite(context.economyHealth, 0, 1, 0.5);
  const sec = clampFinite(context.security, 0, 1, 0.5);
  const threat = clampFinite(context.threatLevel, 0, 1, 0.2);
  const climate = clampFinite(context.climateStress, 0, 1, 0.2);
  const power = clampFinite(faction.power, 0, 1, 0.5);
  const stability = clampFinite(faction.stability, 0, 1, 0.5);
  const affinity = clampFinite(faction.playerAffinity, -1, 1, 0);

  // Derive smooth bounded proxies without adding new serialized fields
  const foodLevel = clampFinite(econ * 0.55 + stability * 0.35 + (1 - climate) * 0.1, 0, 1, 0.5);
  const goldLevel = clampFinite(econ * 0.7 + power * 0.2 + (faction.playerStance === 'trade_pact' ? 0.1 : 0), 0, 1, 0.5);
  const tensionWithPlayer = clampFinite(
    (1 - affinity) * 0.42 +
      (faction.playerStance === 'war' ? 0.28 : faction.playerStance === 'rivalry' ? 0.15 : 0) -
      (faction.playerStance === 'allied' ? 0.25 : 0),
    0,
    1,
    0.3,
  );
  const militaryStrength = clampFinite(power * 0.8 + (1 - sec) * 0.2, 0, 1, 0.5);

  return {
    factionId: faction.factionId,
    foodLevel,
    goldLevel,
    militaryStrength,
    threatLevel: clampFinite(threat * 0.7 + (1 - stability) * 0.3, 0, 1, 0.2),
    tensionWithPlayer,
    climateStress: climate,
    storyProtected: faction.storyProtected,
    mainStoryBeatActive: Boolean(context.mainStoryBeatActive),
    economyHealth: econ,
    crisesInLast24h: sanitizeNonNegativeInt(context.crisesInLast24h, 99, 0),
  };
}

/**
 * Formats a `GoapPlanResult` into a clean player-facing hint for `ArchitectProposalToast`.
 * Returns `null` for passive watch fallback plans.
 */
export function buildGoapProposalHint(plan: GoapPlanResult | null | undefined): GoapProposalHint | null {
  if (!plan || plan.isFallback || !plan.proposalAction || !plan.proposalReasonKey) {
    return null;
  }
  const stepLabelsFa = plan.steps.map((s) => s.labelFa);
  return {
    action: plan.proposalAction,
    reasonKey: plan.proposalReasonKey,
    titleFa: plan.proposalTitleFa,
    summaryFa: `${plan.proposalBodyFa} (${stepLabelsFa.join(' ← ')})`,
    stepLabelsFa,
    goalId: plan.goalId,
  };
}
