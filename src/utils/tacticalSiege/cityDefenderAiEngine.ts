/**
 * @file cityDefenderAiEngine.ts
 * @description Roadmap 5 — Wave 2, Phase 8 (Global Phase 188/200):
 * Dynamic City Defender AI: detects breach & flank pressure, deploys garrison reserves
 * to plug gaps, prioritizes archer tower fire on high-threat siege/archers,
 * and enforces an Anti-Stalemate Aggression Timer so sieges never stall.
 */

import {
  deployGarrisonReinforcements,
  type CityFortificationState,
} from './cityFortificationEngine';
import type { SiegeFlankId } from './tacticalSiegeMapEngine';
import type { TacticalUnitClassId } from './armyFormationEngine';

export const TACTICAL_SIEGE_DEFENDER_AI_STORAGE_PREFIX =
  'takvin_tactical_siege_defender_ai_v1_' as const;

export type DefenderPostureId =
  | 'perimeter_watch'
  | 'plug_breach'
  | 'flank_intercept'
  | 'sally_counterattack';

export interface DefenderThreatTelemetry {
  readonly mainGateAttackers: number;
  readonly leftFlankAttackers: number;
  readonly rightFlankAttackers: number;
  readonly activeSiegeWeapons: number;
  readonly activeEnemyArchers: number;
  readonly elapsedSecWithoutContact: number;
}

export interface DefenderAiDecision {
  readonly posture: DefenderPostureId;
  readonly focusFlank: SiegeFlankId;
  readonly towerPriorityTargetClass: TacticalUnitClassId;
  readonly reinforcementsDispatched: number;
  readonly antiStalemateSallyTriggered: boolean;
  readonly statusBarkFa: string;
}

export interface CityDefenderAiState {
  posture: DefenderPostureId;
  aggressionTimerSec: number;
  totalReinforcementsSent: number;
  lastDecisionSec: number;
}

export function createCityDefenderAiState(): CityDefenderAiState {
  return {
    posture: 'perimeter_watch',
    aggressionTimerSec: 0,
    totalReinforcementsSent: 0,
    lastDecisionSec: 0,
  };
}

export function evaluateCityDefenderAi(
  aiState: CityDefenderAiState,
  fortification: CityFortificationState,
  telemetry: DefenderThreatTelemetry,
  dtSec = 1.0,
): DefenderAiDecision {
  const dt = Number.isFinite(dtSec) ? Math.max(0.016, Math.min(5, dtSec)) : 1.0;
  aiState.lastDecisionSec += dt;

  // Anti-Stalemate timer: if attackers stall outside range for >= 22s, defenders launch a sally counterattack
  if (telemetry.elapsedSecWithoutContact >= 22) {
    aiState.aggressionTimerSec += dt;
  } else {
    aiState.aggressionTimerSec = Math.max(0, aiState.aggressionTimerSec - dt * 0.5);
  }

  const breachedGate = fortification.gates.find((g) => g.isBreached);

  // Tower target priority: siege weapons first, then archers, then infantry
  const towerPriorityTargetClass: TacticalUnitClassId =
    telemetry.activeSiegeWeapons > 0
      ? 'siege'
      : telemetry.activeEnemyArchers > 0
        ? 'archer'
        : 'infantry';

  if (breachedGate) {
    const dispatched = deployGarrisonReinforcements(fortification, 24);
    aiState.posture = 'plug_breach';
    aiState.totalReinforcementsSent += dispatched;
    return {
      posture: 'plug_breach',
      focusFlank: breachedGate.id,
      towerPriorityTargetClass,
      reinforcementsDispatched: dispatched,
      antiStalemateSallyTriggered: false,
      statusBarkFa: `پادگان مدافع برای بستن شکاف ${breachedGate.labelFa} نیروی ذخیره اعزام کرد!`,
    };
  }

  if (aiState.aggressionTimerSec >= 4.0) {
    const dispatched = deployGarrisonReinforcements(fortification, 14);
    aiState.posture = 'sally_counterattack';
    aiState.totalReinforcementsSent += dispatched;
    aiState.aggressionTimerSec = 0;
    return {
      posture: 'sally_counterattack',
      focusFlank: 'main_gate',
      towerPriorityTargetClass,
      reinforcementsDispatched: dispatched,
      antiStalemateSallyTriggered: true,
      statusBarkFa: 'مدافعان برای شکستن رکود محاصره، یورش متقابل از دروازه آغاز کردند!',
    };
  }

  // Determine highest-pressure flank
  let focusFlank: SiegeFlankId = 'main_gate';
  let maxPressure = telemetry.mainGateAttackers;
  if (telemetry.leftFlankAttackers > maxPressure) {
    maxPressure = telemetry.leftFlankAttackers;
    focusFlank = 'left_flank';
  }
  if (telemetry.rightFlankAttackers > maxPressure) {
    maxPressure = telemetry.rightFlankAttackers;
    focusFlank = 'right_flank';
  }

  if (focusFlank !== 'main_gate' && maxPressure >= 15) {
    const dispatched = deployGarrisonReinforcements(fortification, 12);
    aiState.posture = 'flank_intercept';
    aiState.totalReinforcementsSent += dispatched;
    return {
      posture: 'flank_intercept',
      focusFlank,
      towerPriorityTargetClass,
      reinforcementsDispatched: dispatched,
      antiStalemateSallyTriggered: false,
      statusBarkFa: 'سواره مدافع به سمت جناح تحت فشار برای مهار دور زدن حرکت کرد.',
    };
  }

  aiState.posture = 'perimeter_watch';
  return {
    posture: 'perimeter_watch',
    focusFlank,
    towerPriorityTargetClass,
    reinforcementsDispatched: 0,
    antiStalemateSallyTriggered: false,
    statusBarkFa: 'برج‌های تیرانداز و پادگان بارو روی خط اصلی دروازه متمرکز هستند.',
  };
}

export function buildTacticalDefenderAiStorageKey(saveId: string): string {
  const safeId = (saveId || 'default').trim() || 'default';
  return `${TACTICAL_SIEGE_DEFENDER_AI_STORAGE_PREFIX}${safeId}`;
}
