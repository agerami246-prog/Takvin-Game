/**
 * @file cityFortificationEngine.ts
 * @description Roadmap 5 — Wave 1, Phase 5 (Global Phase 185/200):
 * City wall & gate HP, archer tower firing range/cooldowns, defender garrison pool,
 * and automatic breach opening on TacticalSiegeMapGrid.
 */

import {
  markMapBreachCell,
  type SiegeFlankId,
  type TacticalSiegeMapGrid,
} from './tacticalSiegeMapEngine';

export const TACTICAL_SIEGE_FORTIFICATION_STORAGE_PREFIX =
  'takvin_tactical_siege_fortification_v1_' as const;

export interface SiegeGateState {
  readonly id: Exclude<SiegeFlankId, 'central_plaza'>;
  readonly labelFa: string;
  readonly cellX: number;
  readonly cellZ: number;
  readonly maxHp: number;
  hp: number;
  isBreached: boolean;
}

export interface SiegeArcherTowerState {
  readonly id: string;
  readonly cellX: number;
  readonly cellZ: number;
  readonly rangeMeters: number;
  readonly volleyDamage: number;
  readonly reloadSec: number;
  cooldownSec: number;
  readonly maxHp: number;
  hp: number;
  isDestroyed: boolean;
}

export interface CityFortificationState {
  readonly cityTier: number;
  readonly gates: readonly SiegeGateState[];
  readonly towers: readonly SiegeArcherTowerState[];
  readonly maxGarrisonUnits: number;
  garrisonReserveUnits: number;
  deployedGarrisonUnits: number;
  totalBreachesOpened: number;
}

export function createCityFortificationState(map: TacticalSiegeMapGrid): CityFortificationState {
  const tier = Math.max(1, Math.min(10, map.cityTier));
  const mainPoi = map.pointsOfInterest.find((p) => p.id === 'main_gate') ?? map.pointsOfInterest[0];
  const leftPoi = map.pointsOfInterest.find((p) => p.id === 'left_flank') ?? map.pointsOfInterest[0];
  const rightPoi = map.pointsOfInterest.find((p) => p.id === 'right_flank') ?? map.pointsOfInterest[0];

  const mainGateHp = 1200 + tier * 350;
  const flankGateHp = 780 + tier * 210;

  const gates: SiegeGateState[] = [
    {
      id: 'main_gate',
      labelFa: 'دروازه اصلی ارگ',
      cellX: mainPoi.cellX,
      cellZ: mainPoi.cellZ,
      maxHp: mainGateHp,
      hp: mainGateHp,
      isBreached: false,
    },
    {
      id: 'left_flank',
      labelFa: 'دروازه جناح غربی',
      cellX: leftPoi.cellX,
      cellZ: leftPoi.cellZ,
      maxHp: flankGateHp,
      hp: flankGateHp,
      isBreached: false,
    },
    {
      id: 'right_flank',
      labelFa: 'دروازه جناح شرقی',
      cellX: rightPoi.cellX,
      cellZ: rightPoi.cellZ,
      maxHp: flankGateHp,
      hp: flankGateHp,
      isBreached: false,
    },
  ];

  const towers: SiegeArcherTowerState[] = map.towerCells.map((tc, idx) => ({
    id: `tower_${idx + 1}`,
    cellX: tc.cellX,
    cellZ: tc.cellZ,
    rangeMeters: 16 + tier * 0.8,
    volleyDamage: 18 + tier * 4,
    reloadSec: Math.max(1.4, 2.4 - tier * 0.08),
    cooldownSec: 0,
    maxHp: 500 + tier * 120,
    hp: 500 + tier * 120,
    isDestroyed: false,
  }));

  const maxGarrisonUnits = Math.min(240, 40 + tier * 20);

  return {
    cityTier: tier,
    gates,
    towers,
    maxGarrisonUnits,
    garrisonReserveUnits: maxGarrisonUnits,
    deployedGarrisonUnits: 0,
    totalBreachesOpened: 0,
  };
}

export function applyGateDamage(
  state: CityFortificationState,
  map: TacticalSiegeMapGrid,
  gateId: Exclude<SiegeFlankId, 'central_plaza'>,
  rawDamage: number,
  isSiegeWeapon: boolean,
): { readonly damageApplied: number; readonly breachJustOpened: boolean; readonly map: TacticalSiegeMapGrid } {
  const gate = state.gates.find((g) => g.id === gateId);
  if (!gate || gate.isBreached || !Number.isFinite(rawDamage) || rawDamage <= 0) {
    return { damageApplied: 0, breachJustOpened: false, map };
  }

  const effectiveDamage = Math.round(rawDamage * (isSiegeWeapon ? 2.2 : 0.75));
  gate.hp = Math.max(0, gate.hp - effectiveDamage);

  if (gate.hp === 0) {
    gate.isBreached = true;
    state.totalBreachesOpened += 1;
    let updatedMap = markMapBreachCell(map, gate.cellX, gate.cellZ);
    if (gate.id === 'main_gate') {
      updatedMap = markMapBreachCell(updatedMap, gate.cellX - 1, gate.cellZ);
      updatedMap = markMapBreachCell(updatedMap, gate.cellX + 1, gate.cellZ);
    }
    return { damageApplied: effectiveDamage, breachJustOpened: true, map: updatedMap };
  }

  return { damageApplied: effectiveDamage, breachJustOpened: false, map };
}

export function stepArcherTowers(
  state: CityFortificationState,
  dtSec: number,
  nearestEnemyDistMeters: number,
): { readonly volleysFired: number; readonly totalDamage: number } {
  const dt = Number.isFinite(dtSec) ? Math.max(0.001, Math.min(1.0, dtSec)) : 0.016;
  let volleysFired = 0;
  let totalDamage = 0;

  for (let i = 0; i < state.towers.length; i++) {
    const tower = state.towers[i];
    if (tower.isDestroyed) continue;
    tower.cooldownSec = Math.max(0, tower.cooldownSec - dt);
    if (tower.cooldownSec <= 0 && nearestEnemyDistMeters <= tower.rangeMeters) {
      tower.cooldownSec = tower.reloadSec;
      volleysFired += 1;
      totalDamage += tower.volleyDamage;
    }
  }

  return { volleysFired, totalDamage };
}

export function deployGarrisonReinforcements(
  state: CityFortificationState,
  requestedCount: number,
): number {
  const safeReq = Math.max(0, Math.floor(requestedCount));
  const dispatched = Math.min(safeReq, state.garrisonReserveUnits);
  state.garrisonReserveUnits -= dispatched;
  state.deployedGarrisonUnits += dispatched;
  return dispatched;
}

export function buildTacticalFortificationStorageKey(saveId: string): string {
  const safeId = (saveId || 'default').trim() || 'default';
  return `${TACTICAL_SIEGE_FORTIFICATION_STORAGE_PREFIX}${safeId}`;
}
