/**
 * TakvinGenesisAI (v1.1) — Deterministic Zero-Allocation Tactical Behavior Trees
 *
 * - Pure TypeScript, zero external dependencies, zero eval, zero DOM/WebGL requirements.
 * - Provides classic `Selector / Sequence / Guard / Action` Behavior Tree primitives
 *   with seedable deterministic RNG and in-place Blackboard evaluation (ZERO heap
 *   allocations inside `useFrame` loops).
 * - Implements 3 live tactical trees:
 *   1) Dungeon Boss & Enemy BT (3-row formation awareness + HP < 35% Guard phase)
 *   2) Patrolling Hunters BT (patrol -> detect/intercept -> retreat to guild on low HP)
 *   3) City Guards BT (defend gate with barracks -> orderly return to patrol)
 */

import { clampFinite } from './prngAndSecurity';

export const TAKVIN_BT_VERSION = '1.1' as const;
export const BOSS_ENRAGE_HP_THRESHOLD = 0.35 as const;
export const HUNTER_RETREAT_HP_THRESHOLD = 0.3 as const;
export const HUNTER_RESUME_HP_THRESHOLD = 0.72 as const;

export type BtStatus = 'success' | 'failure' | 'running';

export interface BtGuardNode<T> {
  readonly kind: 'guard';
  readonly id: string;
  readonly predicate: (bb: T) => boolean;
  readonly child: BtNode<T>;
}

export interface BtActionNode<T> {
  readonly kind: 'action';
  readonly id: string;
  readonly run: (bb: T) => BtStatus;
}

export interface BtSelectorNode<T> {
  readonly kind: 'selector';
  readonly id: string;
  readonly children: readonly BtNode<T>[];
}

export interface BtSequenceNode<T> {
  readonly kind: 'sequence';
  readonly id: string;
  readonly children: readonly BtNode<T>[];
}

export type BtNode<T> = BtGuardNode<T> | BtActionNode<T> | BtSelectorNode<T> | BtSequenceNode<T>;

export function createGuard<T>(
  id: string,
  predicate: (bb: T) => boolean,
  child: BtNode<T>,
): BtGuardNode<T> {
  return { kind: 'guard', id, predicate, child };
}

export function createAction<T>(id: string, run: (bb: T) => BtStatus): BtActionNode<T> {
  return { kind: 'action', id, run };
}

export function createSelector<T>(
  id: string,
  children: readonly BtNode<T>[],
): BtSelectorNode<T> {
  return { kind: 'selector', id, children };
}

export function createSequence<T>(
  id: string,
  children: readonly BtNode<T>[],
): BtSequenceNode<T> {
  return { kind: 'sequence', id, children };
}

/**
 * Zero-allocation recursive Behavior Tree evaluator.
 */
export function tickBehaviorTree<T>(node: BtNode<T>, blackboard: T): BtStatus {
  switch (node.kind) {
    case 'action':
      return node.run(blackboard);
    case 'guard':
      return node.predicate(blackboard) ? tickBehaviorTree(node.child, blackboard) : 'failure';
    case 'selector': {
      for (let i = 0; i < node.children.length; i += 1) {
        const res = tickBehaviorTree(node.children[i], blackboard);
        if (res !== 'failure') return res;
      }
      return 'failure';
    }
    case 'sequence': {
      for (let i = 0; i < node.children.length; i += 1) {
        const res = tickBehaviorTree(node.children[i], blackboard);
        if (res !== 'success') return res;
      }
      return 'success';
    }
  }
}

/**
 * Zero-allocation deterministic Mulberry32 step operating on a caller-owned integer seed.
 * Returns `{ nextSeed, value }` or callers can use `nextSeededUnit` on a mutable holder.
 */
export interface SeededRngState {
  state: number;
}

export function nextSeededUnit(holder: SeededRngState): number {
  let s = (holder.state | 0) + 0x6d2b79f5;
  holder.state = s | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// ---------------------------------------------------------------------------
// 1. Dungeon Boss & Enemy Tactical Behavior Tree
// ---------------------------------------------------------------------------

export type DungeonBossTacticId =
  | 'enrage_berserk'
  | 'summon_reinforcements'
  | 'focus_backline'
  | 'shield_breaker'
  | 'aoe_cleave'
  | 'pressure_frontline';

export type DungeonBossTargetRow = 'frontline' | 'midline' | 'backline' | 'all';

const BOSS_LABELS_FA: Readonly<Record<DungeonBossTacticId, string>> = Object.freeze({
  enrage_berserk: 'خشم و یورش بی‌امان فرمانده',
  summon_reinforcements: 'فراخوانی نیروی کمکی تاریکی',
  focus_backline: 'حمله متمرکز به خط پشتیبان',
  shield_breaker: 'ضربه سپرشکن به خط مقدم',
  aoe_cleave: 'موج ضربه منطقه‌ای به صف نیروها',
  pressure_frontline: 'فشار مستقیم بر سپر خط مقدم',
});

export interface DungeonBossBlackboard {
  // Inputs (written in-place before tick)
  hpRatio: number;
  frontlineCount: number;
  midlineCount: number;
  backlineCount: number;
  frontlineHpRatio: number;
  hasShieldedFrontline: boolean;
  summonAvailable: boolean;
  enragedTriggered: boolean;
  rngRoll: number;
  // Outputs (mutated in-place by BT actions)
  decision: DungeonBossTacticId;
  targetRow: DungeonBossTargetRow;
  damageMult: number;
  speedMult: number;
  shouldSummon: boolean;
  isEnraged: boolean;
  labelFa: string;
}

export function createDungeonBossBlackboard(): DungeonBossBlackboard {
  return {
    hpRatio: 1,
    frontlineCount: 1,
    midlineCount: 0,
    backlineCount: 0,
    frontlineHpRatio: 1,
    hasShieldedFrontline: false,
    summonAvailable: true,
    enragedTriggered: false,
    rngRoll: 0.5,
    decision: 'pressure_frontline',
    targetRow: 'frontline',
    damageMult: 1,
    speedMult: 1,
    shouldSummon: false,
    isEnraged: false,
    labelFa: BOSS_LABELS_FA.pressure_frontline,
  };
}

function isLowHpCrisis(bb: DungeonBossBlackboard): boolean {
  return bb.hpRatio < BOSS_ENRAGE_HP_THRESHOLD && !bb.enragedTriggered;
}

function isFrontlineCollapsed(bb: DungeonBossBlackboard): boolean {
  return bb.frontlineCount <= 0 && (bb.midlineCount > 0 || bb.backlineCount > 0);
}

function isStrongFrontline(bb: DungeonBossBlackboard): boolean {
  return bb.frontlineCount >= 2 && bb.frontlineHpRatio >= 0.45;
}

const DUNGEON_BOSS_BT: BtNode<DungeonBossBlackboard> = createSelector('boss_root', [
  createGuard('guard_low_hp_crisis', isLowHpCrisis,
    createSelector('low_hp_response', [
      createGuard(
        'guard_summon_roll',
        (bb) => bb.summonAvailable && bb.rngRoll < 0.45,
        createAction('act_summon_reinforcements', (bb) => {
          bb.decision = 'summon_reinforcements';
          bb.targetRow = 'all';
          bb.shouldSummon = true;
          bb.summonAvailable = false;
          bb.enragedTriggered = true;
          bb.isEnraged = true;
          bb.damageMult = 1.18;
          bb.speedMult = 1.12;
          bb.labelFa = BOSS_LABELS_FA.summon_reinforcements;
          return 'success';
        }),
      ),
      createAction('act_enrage_berserk', (bb) => {
        bb.decision = 'enrage_berserk';
        bb.targetRow = bb.backlineCount > 0 && bb.frontlineCount <= 0 ? 'backline' : 'all';
        bb.shouldSummon = false;
        bb.enragedTriggered = true;
        bb.isEnraged = true;
        bb.damageMult = 1.38;
        bb.speedMult = 1.24;
        bb.labelFa = BOSS_LABELS_FA.enrage_berserk;
        return 'success';
      }),
    ]),
  ),
  createGuard(
    'guard_frontline_collapsed',
    isFrontlineCollapsed,
    createAction('act_focus_backline', (bb) => {
      bb.decision = 'focus_backline';
      bb.targetRow = bb.backlineCount > 0 ? 'backline' : 'midline';
      bb.shouldSummon = false;
      bb.damageMult = bb.isEnraged ? 1.35 : 1.16;
      bb.speedMult = bb.isEnraged ? 1.22 : 1.12;
      bb.labelFa = BOSS_LABELS_FA.focus_backline;
      return 'success';
    }),
  ),
  createGuard(
    'guard_strong_frontline',
    isStrongFrontline,
    createSelector('frontline_counter', [
      createGuard(
        'guard_shield_breaker',
        (bb) => bb.hasShieldedFrontline || bb.rngRoll < 0.55,
        createAction('act_shield_breaker', (bb) => {
          bb.decision = 'shield_breaker';
          bb.targetRow = 'frontline';
          bb.shouldSummon = false;
          bb.damageMult = bb.isEnraged ? 1.42 : 1.22;
          bb.speedMult = bb.isEnraged ? 1.18 : 1.04;
          bb.labelFa = BOSS_LABELS_FA.shield_breaker;
          return 'success';
        }),
      ),
      createAction('act_aoe_cleave', (bb) => {
        bb.decision = 'aoe_cleave';
        bb.targetRow = 'all';
        bb.shouldSummon = false;
        bb.damageMult = bb.isEnraged ? 1.28 : 1.1;
        bb.speedMult = bb.isEnraged ? 1.16 : 1.0;
        bb.labelFa = BOSS_LABELS_FA.aoe_cleave;
        return 'success';
      }),
    ]),
  ),
  createAction('act_pressure_frontline', (bb) => {
    bb.decision = 'pressure_frontline';
    bb.targetRow = bb.frontlineCount > 0 ? 'frontline' : bb.midlineCount > 0 ? 'midline' : 'backline';
    bb.shouldSummon = false;
    bb.damageMult = bb.isEnraged ? 1.26 : 1.0;
    bb.speedMult = bb.isEnraged ? 1.16 : 1.0;
    bb.labelFa = BOSS_LABELS_FA.pressure_frontline;
    return 'success';
  }),
]);

/**
 * Evaluates the dungeon boss/enemy tactical Behavior Tree in-place (Zero-Allocation).
 */
export function evaluateDungeonBossBehaviorInPlace(
  bb: DungeonBossBlackboard,
  rngState?: SeededRngState,
): DungeonBossBlackboard {
  bb.hpRatio = clampFinite(bb.hpRatio, 0, 1, 1);
  bb.frontlineCount = Math.max(0, Math.floor(clampFinite(bb.frontlineCount, 0, 200, 0)));
  bb.midlineCount = Math.max(0, Math.floor(clampFinite(bb.midlineCount, 0, 200, 0)));
  bb.backlineCount = Math.max(0, Math.floor(clampFinite(bb.backlineCount, 0, 200, 0)));
  bb.frontlineHpRatio = clampFinite(bb.frontlineHpRatio, 0, 1, bb.frontlineCount > 0 ? 1 : 0);
  bb.isEnraged = bb.enragedTriggered || bb.hpRatio < BOSS_ENRAGE_HP_THRESHOLD;
  bb.rngRoll = rngState
    ? nextSeededUnit(rngState)
    : clampFinite(bb.rngRoll, 0, 0.9999, 0.5);
  bb.shouldSummon = false;

  tickBehaviorTree(DUNGEON_BOSS_BT, bb);
  return bb;
}

// ---------------------------------------------------------------------------
// 2. Patrolling Hunters Behavior Tree
// ---------------------------------------------------------------------------

export type HunterPatrolBtState = 'retreat_to_guild' | 'intercept_and_engage' | 'patrol_route';

const HUNTER_LABELS_FA: Readonly<Record<HunterPatrolBtState, string>> = Object.freeze({
  retreat_to_guild: 'عقب‌نشینی موقت به انجمن شکارچیان',
  intercept_and_engage: 'تعقیب و درگیری با هیولای دروازه',
  patrol_route: 'گشت‌زنی هدفمند در دشت و پیرامون شهر',
});

export interface HunterPatrolBlackboard {
  hpRatio: number;
  retreating: boolean;
  monsterDetected: boolean;
  // Outputs
  state: HunterPatrolBtState;
  moveSpeed: number;
  shouldHealAtGuild: boolean;
  labelFa: string;
}

export function createHunterPatrolBlackboard(): HunterPatrolBlackboard {
  return {
    hpRatio: 1,
    retreating: false,
    monsterDetected: false,
    state: 'patrol_route',
    moveSpeed: 28,
    shouldHealAtGuild: false,
    labelFa: HUNTER_LABELS_FA.patrol_route,
  };
}

const HUNTER_PATROL_BT: BtNode<HunterPatrolBlackboard> = createSelector('hunter_root', [
  createGuard(
    'guard_hunter_low_hp',
    (bb) =>
      bb.hpRatio < HUNTER_RETREAT_HP_THRESHOLD ||
      (bb.retreating && bb.hpRatio < HUNTER_RESUME_HP_THRESHOLD),
    createAction('act_retreat_to_guild', (bb) => {
      bb.retreating = true;
      bb.state = 'retreat_to_guild';
      bb.moveSpeed = 58;
      bb.shouldHealAtGuild = true;
      bb.labelFa = HUNTER_LABELS_FA.retreat_to_guild;
      return 'success';
    }),
  ),
  createGuard(
    'guard_monster_detected',
    (bb) => bb.monsterDetected,
    createAction('act_intercept_monster', (bb) => {
      bb.retreating = false;
      bb.state = 'intercept_and_engage';
      bb.moveSpeed = 52;
      bb.shouldHealAtGuild = false;
      bb.labelFa = HUNTER_LABELS_FA.intercept_and_engage;
      return 'success';
    }),
  ),
  createAction('act_patrol_route', (bb) => {
    bb.retreating = false;
    bb.state = 'patrol_route';
    bb.moveSpeed = 28;
    bb.shouldHealAtGuild = false;
    bb.labelFa = HUNTER_LABELS_FA.patrol_route;
    return 'success';
  }),
]);

/**
 * Evaluates the patrolling hunter Behavior Tree in-place (Zero-Allocation).
 */
export function evaluateHunterPatrolBehaviorInPlace(
  bb: HunterPatrolBlackboard,
): HunterPatrolBlackboard {
  bb.hpRatio = clampFinite(bb.hpRatio, 0, 1, 1);
  bb.monsterDetected = Boolean(bb.monsterDetected);
  tickBehaviorTree(HUNTER_PATROL_BT, bb);
  return bb;
}

// ---------------------------------------------------------------------------
// 3. City Guards Behavior Tree
// ---------------------------------------------------------------------------

export type CityGuardBtState =
  | 'defend_gate'
  | 'alert_militia_hold'
  | 'return_to_patrol'
  | 'patrol_wall';

const CITY_GUARD_LABELS_FA: Readonly<Record<CityGuardBtState, string>> = Object.freeze({
  defend_gate: 'دفاع منظم از دروازه شهر',
  alert_militia_hold: 'آماده‌باش و نگهبانی محدود',
  return_to_patrol: 'بازگشت منظم به مسیر گشت‌زنی',
  patrol_wall: 'گشت‌زنی بر فراز حصار و دروازه',
});

export interface CityGuardBlackboard {
  hasBarracks: boolean;
  activeRaidersCount: number;
  distFromPatrolPost: number;
  // Outputs
  state: CityGuardBtState;
  moveSpeed: number;
  canRepelRaid: boolean;
  labelFa: string;
}

export function createCityGuardBlackboard(): CityGuardBlackboard {
  return {
    hasBarracks: false,
    activeRaidersCount: 0,
    distFromPatrolPost: 0,
    state: 'patrol_wall',
    moveSpeed: 22,
    canRepelRaid: false,
    labelFa: CITY_GUARD_LABELS_FA.patrol_wall,
  };
}

const CITY_GUARD_BT: BtNode<CityGuardBlackboard> = createSelector('city_guard_root', [
  createSequence('seq_defend_gate', [
    createGuard(
      'guard_barracks_and_raid',
      (bb) => bb.hasBarracks && bb.activeRaidersCount > 0,
      createAction('act_defend_gate', (bb) => {
        bb.state = 'defend_gate';
        bb.moveSpeed = 48;
        bb.canRepelRaid = true;
        bb.labelFa = CITY_GUARD_LABELS_FA.defend_gate;
        return 'success';
      }),
    ),
  ]),
  createGuard(
    'guard_raid_without_barracks',
    (bb) => !bb.hasBarracks && bb.activeRaidersCount > 0,
    createAction('act_alert_militia_hold', (bb) => {
      bb.state = 'alert_militia_hold';
      bb.moveSpeed = 30;
      bb.canRepelRaid = false;
      bb.labelFa = CITY_GUARD_LABELS_FA.alert_militia_hold;
      return 'success';
    }),
  ),
  createGuard(
    'guard_returning_to_post',
    (bb) => bb.distFromPatrolPost > 2.5,
    createAction('act_return_to_patrol', (bb) => {
      bb.state = 'return_to_patrol';
      bb.moveSpeed = 28;
      bb.canRepelRaid = bb.hasBarracks;
      bb.labelFa = CITY_GUARD_LABELS_FA.return_to_patrol;
      return 'success';
    }),
  ),
  createAction('act_patrol_wall', (bb) => {
    bb.state = 'patrol_wall';
    bb.moveSpeed = 22;
    bb.canRepelRaid = bb.hasBarracks;
    bb.labelFa = CITY_GUARD_LABELS_FA.patrol_wall;
    return 'success';
  }),
]);

/**
 * Evaluates the city guard Behavior Tree in-place (Zero-Allocation).
 */
export function evaluateCityGuardBehaviorInPlace(
  bb: CityGuardBlackboard,
): CityGuardBlackboard {
  bb.hasBarracks = Boolean(bb.hasBarracks);
  bb.activeRaidersCount = Math.max(0, Math.floor(clampFinite(bb.activeRaidersCount, 0, 99, 0)));
  bb.distFromPatrolPost = Math.max(0, clampFinite(bb.distFromPatrolPost, 0, 50_000, 0));
  tickBehaviorTree(CITY_GUARD_BT, bb);
  return bb;
}
