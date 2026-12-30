/**
 * @file commanderOrderEngine.ts
 * @description Roadmap 5 — Wave 2, Phase 6 (Global Phase 186/200):
 * Real-time commander order dispatcher: advance, hold, focus_target,
 * switch_formation, and tactical_retreat (anti-Soft-Lock safe withdrawal),
 * with 250ms Double-Tap guard, fixed ring-buffer history, and concise Persian tactical barks.
 */

import type { TacticalFormationId } from './armyFormationEngine';

export const TACTICAL_SIEGE_ORDERS_STORAGE_PREFIX = 'takvin_tactical_siege_orders_v1_' as const;
export const COMMANDER_ORDER_DOUBLE_TAP_GUARD_MS = 250 as const;
export const MAX_ORDER_HISTORY = 16 as const;

export type CommanderOrderType =
  | 'advance'
  | 'hold'
  | 'focus_target'
  | 'switch_formation'
  | 'tactical_retreat';

export interface CommanderOrderRecord {
  readonly seq: number;
  readonly type: CommanderOrderType;
  readonly squadIds: readonly string[];
  readonly targetX?: number;
  readonly targetZ?: number;
  readonly targetEntityId?: string;
  readonly formationId?: TacticalFormationId;
  readonly issuedAtMs: number;
  readonly barkFa: string;
}

export interface CommanderOrderState {
  activeOrder: CommanderOrderType;
  activeFormation: TacticalFormationId;
  lastIssuedAtMs: number;
  nextSeq: number;
  retreatActive: boolean;
  readonly recentOrders: CommanderOrderRecord[];
}

export function createCommanderOrderState(
  initialFormation: TacticalFormationId = 'shield_wall',
): CommanderOrderState {
  return {
    activeOrder: 'hold',
    activeFormation: initialFormation,
    lastIssuedAtMs: -10_000,
    nextSeq: 1,
    retreatActive: false,
    recentOrders: [],
  };
}

export function getCommanderOrderBarkFa(
  type: CommanderOrderType,
  formationId?: TacticalFormationId,
): string {
  switch (type) {
    case 'advance':
      return 'پیشروی هم‌زمان! صف‌ها را به سمت بارو و دروازه برانید.';
    case 'hold':
      return 'ایست و پایداری! سپرها بالا و خط نبرد را محکم نگه دارید.';
    case 'focus_target':
      return 'آتش و یورش متمرکز روی هدف فرمانده!';
    case 'switch_formation':
      if (formationId === 'wedge') return 'تغییر آرایش به گوه شکافنده برای نفوذ!';
      if (formationId === 'shield_wall') return 'سپرها در هم قفل! آرایش سپربند آهنین.';
      if (formationId === 'encirclement') return 'گسترش جناحین؛ حلقه محاصره را ببندید!';
      return 'آرایش یورش جناحی؛ از پهلوی دشمن بتازید!';
    case 'tactical_retreat':
      return 'عقب‌نشینی تاکتیکی منظم؛ قهرمانان و نیروهای زنده را حفظ کنید.';
  }
}

export function issueCommanderOrder(
  state: CommanderOrderState,
  input: {
    readonly type: CommanderOrderType;
    readonly squadIds: readonly string[];
    readonly targetX?: number;
    readonly targetZ?: number;
    readonly targetEntityId?: string;
    readonly formationId?: TacticalFormationId;
    readonly nowMs?: number;
  },
): { readonly accepted: boolean; readonly reason?: 'double_tap_guard' | 'empty_squads'; readonly record?: CommanderOrderRecord } {
  const nowMs = Number.isFinite(input.nowMs) ? (input.nowMs as number) : Date.now();
  if (input.squadIds.length === 0) {
    return { accepted: false, reason: 'empty_squads' };
  }
  if (
    nowMs - state.lastIssuedAtMs < COMMANDER_ORDER_DOUBLE_TAP_GUARD_MS &&
    input.type === state.activeOrder &&
    (input.type !== 'switch_formation' || input.formationId === state.activeFormation)
  ) {
    return { accepted: false, reason: 'double_tap_guard' };
  }

  const resolvedFormation =
    input.type === 'switch_formation' && input.formationId
      ? input.formationId
      : state.activeFormation;

  const record: CommanderOrderRecord = {
    seq: state.nextSeq++,
    type: input.type,
    squadIds: [...input.squadIds],
    targetX: input.targetX,
    targetZ: input.targetZ,
    targetEntityId: input.targetEntityId,
    formationId: resolvedFormation,
    issuedAtMs: nowMs,
    barkFa: getCommanderOrderBarkFa(input.type, resolvedFormation),
  };

  state.activeOrder = input.type;
  state.activeFormation = resolvedFormation;
  state.lastIssuedAtMs = nowMs;
  state.retreatActive = input.type === 'tactical_retreat';

  if (state.recentOrders.length >= MAX_ORDER_HISTORY) {
    state.recentOrders.shift();
  }
  state.recentOrders.push(record);

  return { accepted: true, record };
}

export function buildTacticalOrdersStorageKey(saveId: string): string {
  const safeId = (saveId || 'default').trim() || 'default';
  return `${TACTICAL_SIEGE_ORDERS_STORAGE_PREFIX}${safeId}`;
}
