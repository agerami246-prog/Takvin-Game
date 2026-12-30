/**
 * Pure Fleet Formation, Routing & Logistics Engine (Phase 6 · Module 6.3a).
 *
 * Pure, deterministic, side-effect-free simulation module for fleet creation,
 * aggregate fleet statistics (slowest-ship speed rule), ship assignment and
 * conflict prevention, dispatch validation (cargo & per-ship fuel checks),
 * interplanetary tick progression, and fleet recall.
 */

import {
  SPACESHIP_ENGINE_CONFIG,
  calculateTripFuelCost,
  refuelShip,
  type ShipStatus,
  type SpaceshipState,
} from './spaceshipEngine';

export const LOW_FUEL_WARNING_THRESHOLD = 0.3;
export const DEFAULT_FLEET_TICK_INTERVAL_SECONDS = 15;

export type FleetMissionType =
  | 'idle'
  | 'transport'
  | 'patrol'
  | 'expedition'
  | 'colonize';

export const FLEET_MISSION_TYPES: readonly FleetMissionType[] = [
  'idle',
  'transport',
  'patrol',
  'expedition',
  'colonize',
] as const;

export type FleetStatus = 'docked' | 'in_transit' | 'on_mission' | 'returning';

export const FLEET_STATUSES: readonly FleetStatus[] = [
  'docked',
  'in_transit',
  'on_mission',
  'returning',
] as const;

export interface FleetCargo {
  food: number;
  materials: number;
  energy: number;
  gold: number;
}

export interface FleetState {
  id: string;
  name: string;
  commanderName?: string;
  shipIds: string[];
  originPlanetId: string;
  targetPlanetId: string | null;
  mission: FleetMissionType;
  status: FleetStatus;
  distance: number;
  travelProgress: number;
  etaTicks: number;
  cargo: FleetCargo;
}

export interface FleetAggregateStats {
  shipCount: number;
  totalCombatPower: number;
  totalCargoCapacity: number;
  minSpeed: number;
  totalFuel: number;
  maxFuel: number;
  averageHpRatio: number;
}

export interface FleetShipAssignmentResult {
  success: boolean;
  updatedFleet: FleetState;
  reason?: string;
}

export interface FleetShipRemovalResult {
  success: boolean;
  updatedFleet: FleetState;
  reason?: string;
}

export interface FleetDispatchResult {
  success: boolean;
  updatedFleet: FleetState;
  updatedShips: SpaceshipState[];
  reason?: string;
}

export interface FleetTickResult {
  updatedFleet: FleetState;
  updatedShips: SpaceshipState[];
  arrived: boolean;
}

export interface FleetRecallResult {
  success: boolean;
  updatedFleet: FleetState;
  updatedShips: SpaceshipState[];
  reason?: string;
}

export interface FleetArrivalEstimate {
  distance: number;
  fleetSpeed: number;
  limitingShipId: string | null;
  limitingShipName: string | null;
  etaTicks: number;
  etaSeconds: number;
  roundTripTicks: number;
  roundTripSeconds: number;
  estimatedArrivalTimestampMs: number | null;
  totalRequiredFuel: number;
  projectedFuelRatioAfterTrip: number;
  willDropBelowLowFuelThreshold: boolean;
  canReachDestination: boolean;
}

export interface ReturningLowFuelAlert {
  fleetId: string;
  fleetName: string;
  originPlanetId: string;
  fuelRatio: number;
  fuelPercent: number;
  currentFuel: number;
  maxFuel: number;
  missingFuel: number;
  requiredEnergyForFullRefuel: number;
  requiredEnergyForSafeRefuel: number;
  etaTicks: number;
  etaSeconds: number;
  shipIds: string[];
}

export interface FleetRefuelResult {
  updatedShips: SpaceshipState[];
  totalFuelAdded: number;
  totalEnergySpent: number;
  remainingEnergy: number;
  refueledShipIds: string[];
}

export interface FleetEfficiencyPoint {
  fleetId: string;
  fleetName: string;
  status: FleetStatus;
  shipCount: number;
  efficiencyScore: number;
  fuelPercent: number;
  hullIntegrityPercent: number;
  speedScore: number;
  combatPower: number;
  cargoCapacity: number;
  isLowFuelReturning: boolean;
}

export interface PlanetFuelStatusInput {
  id: string;
  name: string;
  currentFuel: number;
  maxFuel: number;
  netRate?: number;
  isHome?: boolean;
}

export interface PlanetFuelStatusPoint {
  planetId: string;
  planetName: string;
  currentFuel: number;
  maxFuel: number;
  fuelPercent: number;
  netRate: number;
  isHome: boolean;
  status: 'optimal' | 'moderate' | 'critical';
}

function toSafeFinite(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return value;
}

function toSafeNonNegative(value: unknown, fallback = 0): number {
  return Math.max(0, toSafeFinite(value, fallback));
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function roundProgress(value: number): number {
  return clamp(Math.round(toSafeFinite(value, 0) * 1_000_000) / 1_000_000, 0, 1);
}

function isValidFleetMission(value: unknown): value is FleetMissionType {
  return (
    typeof value === 'string' &&
    (FLEET_MISSION_TYPES as readonly string[]).includes(value)
  );
}

function isValidFleetStatus(value: unknown): value is FleetStatus {
  return (
    typeof value === 'string' &&
    (FLEET_STATUSES as readonly string[]).includes(value)
  );
}

function createEmptyCargo(): FleetCargo {
  return { food: 0, materials: 0, energy: 0, gold: 0 };
}

function sanitizeCargo(raw?: Partial<FleetCargo>): FleetCargo {
  return {
    food: Math.floor(toSafeNonNegative(raw?.food, 0)),
    materials: Math.floor(toSafeNonNegative(raw?.materials, 0)),
    energy: Math.floor(toSafeNonNegative(raw?.energy, 0)),
    gold: Math.floor(toSafeNonNegative(raw?.gold, 0)),
  };
}

function getTotalCargoAmount(cargo: FleetCargo): number {
  return cargo.food + cargo.materials + cargo.energy + cargo.gold;
}

function sanitizeShipIds(raw?: readonly string[]): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (trimmed.length === 0 || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

function cloneShip(ship: SpaceshipState): SpaceshipState {
  return {
    ...ship,
    components: { ...ship.components },
  };
}

function cloneShips(allShips: readonly SpaceshipState[]): SpaceshipState[] {
  if (!Array.isArray(allShips)) {
    return [];
  }
  return allShips.map(cloneShip);
}

function sanitizeFleetState(fleet: FleetState): FleetState {
  const id =
    typeof fleet?.id === 'string' && fleet.id.trim().length > 0
      ? fleet.id.trim()
      : 'fleet_unknown';
  const name =
    typeof fleet?.name === 'string' && fleet.name.trim().length > 0
      ? fleet.name.trim()
      : id;
  const commanderName =
    typeof fleet?.commanderName === 'string' &&
    fleet.commanderName.trim().length > 0
      ? fleet.commanderName.trim()
      : undefined;
  const originPlanetId =
    typeof fleet?.originPlanetId === 'string' &&
    fleet.originPlanetId.trim().length > 0
      ? fleet.originPlanetId.trim()
      : 'planet_origin';
  const targetPlanetId =
    typeof fleet?.targetPlanetId === 'string' &&
    fleet.targetPlanetId.trim().length > 0
      ? fleet.targetPlanetId.trim()
      : null;

  const base: FleetState = {
    id,
    name,
    shipIds: sanitizeShipIds(fleet?.shipIds),
    originPlanetId,
    targetPlanetId,
    mission: isValidFleetMission(fleet?.mission) ? fleet.mission : 'idle',
    status: isValidFleetStatus(fleet?.status) ? fleet.status : 'docked',
    distance: toSafeNonNegative(fleet?.distance, 0),
    travelProgress: roundProgress(fleet?.travelProgress),
    etaTicks: Math.ceil(toSafeNonNegative(fleet?.etaTicks, 0)),
    cargo: sanitizeCargo(fleet?.cargo),
  };

  if (commanderName !== undefined) {
    base.commanderName = commanderName;
  }

  return base;
}

function resolveFleetShips(
  shipIds: readonly string[],
  allShips: readonly SpaceshipState[],
): SpaceshipState[] {
  if (!Array.isArray(allShips) || shipIds.length === 0) {
    return [];
  }
  const shipById = new Map<string, SpaceshipState>();
  for (const ship of allShips) {
    if (ship && typeof ship.id === 'string' && ship.id.trim().length > 0) {
      shipById.set(ship.id.trim(), ship);
    }
  }

  const matched: SpaceshipState[] = [];
  for (const id of shipIds) {
    const ship = shipById.get(id);
    if (ship) {
      matched.push(ship);
    }
  }
  return matched;
}

/**
 * Initializes a docked fleet at `originPlanetId` with optional initial ship IDs
 * and optional commander name.
 */
export function createFleet(
  id: string,
  name: string,
  originPlanetId: string,
  shipIds?: string[],
  commanderName?: string,
): FleetState {
  const safeId =
    typeof id === 'string' && id.trim().length > 0 ? id.trim() : 'fleet_1';
  const safeName =
    typeof name === 'string' && name.trim().length > 0 ? name.trim() : safeId;
  const safeOrigin =
    typeof originPlanetId === 'string' && originPlanetId.trim().length > 0
      ? originPlanetId.trim()
      : 'planet_origin';
  const safeCommander =
    typeof commanderName === 'string' && commanderName.trim().length > 0
      ? commanderName.trim()
      : undefined;

  const fleet: FleetState = {
    id: safeId,
    name: safeName,
    shipIds: sanitizeShipIds(shipIds),
    originPlanetId: safeOrigin,
    targetPlanetId: null,
    mission: 'idle',
    status: 'docked',
    distance: 0,
    travelProgress: 0,
    etaTicks: 0,
    cargo: createEmptyCargo(),
  };

  if (safeCommander !== undefined) {
    fleet.commanderName = safeCommander;
  }

  return fleet;
}

/**
 * Computes aggregate fleet statistics from the participating ships.
 * The fleet moves at the slowest ship's speed (`minSpeed`).
 */
export function calculateFleetStats(
  fleet: FleetState,
  allShips: SpaceshipState[],
): FleetAggregateStats {
  const safeFleet = sanitizeFleetState(fleet);
  const participatingShips = resolveFleetShips(safeFleet.shipIds, allShips);

  if (participatingShips.length === 0) {
    return {
      shipCount: 0,
      totalCombatPower: 0,
      totalCargoCapacity: 0,
      minSpeed: 0,
      totalFuel: 0,
      maxFuel: 0,
      averageHpRatio: 0,
    };
  }

  let totalCombatPower = 0;
  let totalCargoCapacity = 0;
  let minSpeed = Number.POSITIVE_INFINITY;
  let totalFuel = 0;
  let maxFuel = 0;
  let hpRatioSum = 0;

  for (const ship of participatingShips) {
    const safeCombatPower = toSafeNonNegative(ship.combatPower, 0);
    const safeCargoCapacity = toSafeNonNegative(ship.cargoCapacity, 0);
    const safeSpeed = toSafeNonNegative(ship.speed, 0);
    const safeMaxFuel = toSafeNonNegative(ship.maxFuel, 0);
    const safeCurrentFuel = clamp(
      toSafeFinite(ship.currentFuel, 0),
      0,
      safeMaxFuel,
    );
    const safeMaxHp = toSafeNonNegative(ship.maxHp, 0);
    const safeCurrentHp = clamp(toSafeFinite(ship.currentHp, 0), 0, safeMaxHp);

    totalCombatPower += safeCombatPower;
    totalCargoCapacity += safeCargoCapacity;
    if (safeSpeed < minSpeed) {
      minSpeed = safeSpeed;
    }
    totalFuel += safeCurrentFuel;
    maxFuel += safeMaxFuel;
    hpRatioSum += safeMaxHp > 0 ? clamp(safeCurrentHp / safeMaxHp, 0, 1) : 0;
  }

  const shipCount = participatingShips.length;
  const averageHpRatio = clamp(
    Math.round((hpRatioSum / shipCount) * 1_000_000) / 1_000_000,
    0,
    1,
  );

  return {
    shipCount,
    totalCombatPower: Math.round(totalCombatPower),
    totalCargoCapacity: Math.round(totalCargoCapacity),
    minSpeed: Number.isFinite(minSpeed) ? minSpeed : 0,
    totalFuel: Math.round(totalFuel),
    maxFuel: Math.round(maxFuel),
    averageHpRatio,
  };
}

/**
 * Assigns a ship to a docked fleet after validating that the ship is not
 * already assigned to this fleet or any other fleet in `allFleets`.
 */
export function assignShipToFleet(
  fleet: FleetState,
  shipId: string,
  allFleets: FleetState[],
): FleetShipAssignmentResult {
  const safeFleet = sanitizeFleetState(fleet);
  const safeShipId = typeof shipId === 'string' ? shipId.trim() : '';

  if (safeShipId.length === 0) {
    return {
      success: false,
      updatedFleet: safeFleet,
      reason: 'Invalid ship ID.',
    };
  }

  if (safeFleet.status !== 'docked') {
    return {
      success: false,
      updatedFleet: safeFleet,
      reason: 'Cannot assign ships while fleet is not docked.',
    };
  }

  if (safeFleet.shipIds.includes(safeShipId)) {
    return {
      success: false,
      updatedFleet: safeFleet,
      reason: `Ship "${safeShipId}" is already assigned to fleet "${safeFleet.id}".`,
    };
  }

  if (Array.isArray(allFleets)) {
    for (const other of allFleets) {
      if (!other || other.id === safeFleet.id) continue;
      const otherShipIds = sanitizeShipIds(other.shipIds);
      if (otherShipIds.includes(safeShipId)) {
        return {
          success: false,
          updatedFleet: safeFleet,
          reason: `Ship "${safeShipId}" is already assigned to fleet "${other.id}".`,
        };
      }
    }
  }

  return {
    success: true,
    updatedFleet: {
      ...safeFleet,
      shipIds: [...safeFleet.shipIds, safeShipId],
    },
  };
}

/**
 * Removes a ship from a fleet cleanly. Only permitted when the fleet is `'docked'`.
 */
export function removeShipFromFleet(
  fleet: FleetState,
  shipId: string,
): FleetShipRemovalResult {
  const safeFleet = sanitizeFleetState(fleet);
  const safeShipId = typeof shipId === 'string' ? shipId.trim() : '';

  if (safeFleet.status !== 'docked') {
    return {
      success: false,
      updatedFleet: safeFleet,
      reason: 'Cannot remove ships while fleet is not docked.',
    };
  }

  if (safeShipId.length === 0 || !safeFleet.shipIds.includes(safeShipId)) {
    return {
      success: false,
      updatedFleet: safeFleet,
      reason: `Ship "${safeShipId}" is not assigned to fleet "${safeFleet.id}".`,
    };
  }

  return {
    success: true,
    updatedFleet: {
      ...safeFleet,
      shipIds: safeFleet.shipIds.filter((id) => id !== safeShipId),
    },
  };
}

/**
 * Validates fleet readiness, cargo capacity, and per-ship fuel requirements
 * (via `calculateTripFuelCost`), then dispatches the fleet to `targetPlanetId`.
 * Never mutates input objects or arrays.
 */
export function dispatchFleet(
  fleet: FleetState,
  allShips: SpaceshipState[],
  targetPlanetId: string,
  distance: number,
  mission: FleetMissionType,
  cargo?: Partial<FleetCargo>,
): FleetDispatchResult {
  const safeFleet = sanitizeFleetState(fleet);
  const clonedShips = cloneShips(allShips);

  if (safeFleet.status !== 'docked') {
    return {
      success: false,
      updatedFleet: safeFleet,
      updatedShips: clonedShips,
      reason: `Fleet "${safeFleet.id}" must be docked before dispatch.`,
    };
  }

  const safeTarget =
    typeof targetPlanetId === 'string' ? targetPlanetId.trim() : '';
  if (safeTarget.length === 0) {
    return {
      success: false,
      updatedFleet: safeFleet,
      updatedShips: clonedShips,
      reason: 'Target planet ID is required.',
    };
  }

  if (!isValidFleetMission(mission)) {
    return {
      success: false,
      updatedFleet: safeFleet,
      updatedShips: clonedShips,
      reason: 'Invalid fleet mission type.',
    };
  }

  if (typeof distance !== 'number' || !Number.isFinite(distance) || distance < 0) {
    return {
      success: false,
      updatedFleet: safeFleet,
      updatedShips: clonedShips,
      reason: 'Route distance must be a non-negative finite number.',
    };
  }

  const participatingShips = resolveFleetShips(safeFleet.shipIds, clonedShips);
  if (participatingShips.length === 0) {
    return {
      success: false,
      updatedFleet: safeFleet,
      updatedShips: clonedShips,
      reason: 'Cannot dispatch an empty fleet with no active ships.',
    };
  }

  for (const ship of participatingShips) {
    if (ship.status !== 'docked') {
      return {
        success: false,
        updatedFleet: safeFleet,
        updatedShips: clonedShips,
        reason: `Ship "${ship.name}" (${ship.id}) is not docked (status: ${ship.status}).`,
      };
    }
  }

  const stats = calculateFleetStats(safeFleet, clonedShips);
  if (stats.minSpeed <= 0) {
    return {
      success: false,
      updatedFleet: safeFleet,
      updatedShips: clonedShips,
      reason: 'Fleet minimum speed must be greater than zero.',
    };
  }

  const safeCargo = sanitizeCargo(cargo);
  const totalCargo = getTotalCargoAmount(safeCargo);
  if (totalCargo > stats.totalCargoCapacity) {
    return {
      success: false,
      updatedFleet: safeFleet,
      updatedShips: clonedShips,
      reason: `Cargo load (${totalCargo}) exceeds fleet capacity (${stats.totalCargoCapacity}).`,
    };
  }

  const fuelCostByShipId = new Map<string, number>();
  for (const ship of participatingShips) {
    const requiredFuel = calculateTripFuelCost(ship, distance);
    const availableFuel = toSafeNonNegative(ship.currentFuel, 0);
    if (availableFuel < requiredFuel) {
      return {
        success: false,
        updatedFleet: safeFleet,
        updatedShips: clonedShips,
        reason: `Insufficient fuel for ship "${ship.name}" (${ship.id}): requires ${requiredFuel}, has ${Math.floor(availableFuel)}.`,
      };
    }
    fuelCostByShipId.set(ship.id, requiredFuel);
  }

  const updatedShips = clonedShips.map((ship) => {
    const fuelCost = fuelCostByShipId.get(ship.id);
    if (fuelCost === undefined) {
      return ship;
    }
    const safeCurrentFuel = toSafeNonNegative(ship.currentFuel, 0);
    const nextFuel = Math.max(0, safeCurrentFuel - fuelCost);
    return {
      ...ship,
      currentFuel: nextFuel,
      status: 'in_transit' as ShipStatus,
    };
  });

  const etaTicks =
    distance === 0 ? 0 : Math.max(1, Math.ceil(distance / stats.minSpeed));

  const updatedFleet: FleetState = {
    ...safeFleet,
    targetPlanetId: safeTarget,
    mission,
    status: 'in_transit',
    distance,
    travelProgress: distance === 0 ? 1 : 0,
    etaTicks,
    cargo: safeCargo,
  };

  return {
    success: true,
    updatedFleet,
    updatedShips,
  };
}

/**
 * Advances fleet transit by `ticks` (default 1). Upon arrival (`etaTicks <= 0`),
 * transitions `'in_transit'` fleets to `'on_mission'` (ships -> `'exploring'`)
 * and `'returning'` fleets to `'docked'` (ships -> `'docked'`).
 */
export function advanceFleetTick(
  fleet: FleetState,
  allShips: SpaceshipState[],
  ticks = 1,
): FleetTickResult {
  const safeFleet = sanitizeFleetState(fleet);
  const clonedShips = cloneShips(allShips);
  const safeTicks = Math.floor(toSafeNonNegative(ticks, 0));

  if (
    (safeFleet.status !== 'in_transit' && safeFleet.status !== 'returning') ||
    safeTicks <= 0
  ) {
    return {
      updatedFleet: safeFleet,
      updatedShips: clonedShips,
      arrived: false,
    };
  }

  const shipIdSet = new Set(safeFleet.shipIds);
  const nextEtaTicks = Math.max(0, safeFleet.etaTicks - safeTicks);
  const remainingDistance = Math.max(
    0,
    safeFleet.distance * (1 - safeFleet.travelProgress),
  );
  const stepFraction =
    nextEtaTicks <= 0
      ? 1
      : safeFleet.etaTicks > 0
        ? Math.min(1, safeTicks / safeFleet.etaTicks)
        : 1;
  const coveredReturnDistance =
    safeFleet.status === 'returning' ? remainingDistance * stepFraction : 0;

  const applyReturnFuelBurn = (ship: SpaceshipState): SpaceshipState => {
    if (
      safeFleet.status !== 'returning' ||
      !shipIdSet.has(ship.id) ||
      coveredReturnDistance <= 0
    ) {
      return ship;
    }
    const legFuelCost = calculateTripFuelCost(ship, coveredReturnDistance);
    const burnAmount = Math.max(1, Math.round(legFuelCost * 0.65));
    const currentFuel = toSafeNonNegative(ship.currentFuel, 0);
    return {
      ...ship,
      currentFuel: Math.max(0, Math.round(currentFuel - burnAmount)),
    };
  };

  if (nextEtaTicks <= 0) {
    if (safeFleet.status === 'returning') {
      const updatedFleet: FleetState = {
        ...safeFleet,
        targetPlanetId: null,
        mission: 'idle',
        status: 'docked',
        distance: 0,
        travelProgress: 0,
        etaTicks: 0,
      };

      const updatedShips = clonedShips.map((ship) => {
        if (!shipIdSet.has(ship.id)) return ship;
        const burned = applyReturnFuelBurn(ship);
        const nextStatus: ShipStatus =
          burned.status === 'damaged' ? 'damaged' : 'docked';
        return {
          ...burned,
          status: nextStatus,
        };
      });

      return {
        updatedFleet,
        updatedShips,
        arrived: true,
      };
    }

    const updatedFleet: FleetState = {
      ...safeFleet,
      status: 'on_mission',
      travelProgress: 1,
      etaTicks: 0,
    };

    const updatedShips = clonedShips.map((ship) => {
      if (!shipIdSet.has(ship.id)) return ship;
      const nextStatus: ShipStatus =
        ship.status === 'damaged' ? 'damaged' : 'exploring';
      return {
        ...ship,
        status: nextStatus,
      };
    });

    return {
      updatedFleet,
      updatedShips,
      arrived: true,
    };
  }

  const remainingProgress = Math.max(0, 1 - safeFleet.travelProgress);
  const progressIncrement =
    safeFleet.etaTicks > 0
      ? remainingProgress * (safeTicks / safeFleet.etaTicks)
      : remainingProgress;
  const nextProgress = roundProgress(
    safeFleet.travelProgress + progressIncrement,
  );

  const updatedFleet: FleetState = {
    ...safeFleet,
    travelProgress: nextProgress,
    etaTicks: nextEtaTicks,
  };

  const updatedShips =
    safeFleet.status === 'returning'
      ? clonedShips.map(applyReturnFuelBurn)
      : clonedShips;

  return {
    updatedFleet,
    updatedShips,
    arrived: false,
  };
}

/**
 * Initiates a return trip to `originPlanetId` with status `'returning'` for
 * fleets currently `'in_transit'` or `'on_mission'`.
 */
export function recallFleet(
  fleet: FleetState,
  allShips: SpaceshipState[],
): FleetRecallResult {
  const safeFleet = sanitizeFleetState(fleet);
  const clonedShips = cloneShips(allShips);

  if (safeFleet.status === 'docked') {
    return {
      success: false,
      updatedFleet: safeFleet,
      updatedShips: clonedShips,
      reason: `Fleet "${safeFleet.id}" is already docked at origin.`,
    };
  }

  if (safeFleet.status === 'returning') {
    return {
      success: false,
      updatedFleet: safeFleet,
      updatedShips: clonedShips,
      reason: `Fleet "${safeFleet.id}" is already returning to origin.`,
    };
  }

  const stats = calculateFleetStats(safeFleet, clonedShips);
  const effectiveSpeed = stats.minSpeed > 0 ? stats.minSpeed : 1;

  const returnDistance =
    safeFleet.status === 'on_mission'
      ? safeFleet.distance
      : Math.round(safeFleet.distance * safeFleet.travelProgress * 1_000_000) /
        1_000_000;

  const returnEtaTicks =
    returnDistance > 0
      ? Math.max(1, Math.ceil(returnDistance / effectiveSpeed))
      : safeFleet.distance > 0
        ? 1
        : 0;

  const shipIdSet = new Set(safeFleet.shipIds);
  const updatedShips = clonedShips.map((ship) => {
    if (!shipIdSet.has(ship.id)) return ship;
    const nextStatus: ShipStatus =
      ship.status === 'damaged' ? 'damaged' : 'in_transit';
    return {
      ...ship,
      status: nextStatus,
    };
  });

  const updatedFleet: FleetState = {
    ...safeFleet,
    targetPlanetId: safeFleet.originPlanetId,
    status: 'returning',
    distance: returnDistance,
    travelProgress: 0,
    etaTicks: returnEtaTicks,
  };

  return {
    success: true,
    updatedFleet,
    updatedShips,
  };
}

/**
 * Returns the aggregate fuel ratio (`0..1`) of a fleet across its active ships.
 */
export function calculateFleetFuelRatio(
  fleet: FleetState,
  allShips: SpaceshipState[],
): number {
  const stats = calculateFleetStats(fleet, allShips);
  if (stats.maxFuel <= 0) return 0;
  return clamp(stats.totalFuel / stats.maxFuel, 0, 1);
}

/**
 * Automatically calculates travel time (ETA in ticks and real-world seconds),
 * round-trip duration, limiting slowest ship, and projected post-trip fuel
 * ratio for a given target planet `distance`.
 */
export function calculateFleetArrivalEstimate(
  fleet: FleetState,
  allShips: SpaceshipState[],
  distance: number,
  options?: {
    tickIntervalSeconds?: number;
    nowMs?: number;
  },
): FleetArrivalEstimate {
  const safeFleet = sanitizeFleetState(fleet);
  const safeDistance = toSafeNonNegative(distance, 0);
  const tickIntervalSeconds = Math.max(
    1,
    toSafeNonNegative(
      options?.tickIntervalSeconds,
      DEFAULT_FLEET_TICK_INTERVAL_SECONDS,
    ),
  );
  const participatingShips = resolveFleetShips(safeFleet.shipIds, allShips);
  const stats = calculateFleetStats(safeFleet, allShips);

  if (participatingShips.length === 0 || stats.minSpeed <= 0) {
    return {
      distance: safeDistance,
      fleetSpeed: 0,
      limitingShipId: null,
      limitingShipName: null,
      etaTicks: 0,
      etaSeconds: 0,
      roundTripTicks: 0,
      roundTripSeconds: 0,
      estimatedArrivalTimestampMs: null,
      totalRequiredFuel: 0,
      projectedFuelRatioAfterTrip: 0,
      willDropBelowLowFuelThreshold: false,
      canReachDestination: false,
    };
  }

  let limitingShip = participatingShips[0];
  let totalRequiredFuel = 0;
  let allShipsHaveFuel = true;

  for (const ship of participatingShips) {
    if (toSafeNonNegative(ship.speed, 0) < toSafeNonNegative(limitingShip.speed, 0)) {
      limitingShip = ship;
    }
    const requiredFuel = calculateTripFuelCost(ship, safeDistance);
    totalRequiredFuel += requiredFuel;
    if (toSafeNonNegative(ship.currentFuel, 0) < requiredFuel) {
      allShipsHaveFuel = false;
    }
  }

  const etaTicks =
    safeDistance === 0 ? 0 : Math.max(1, Math.ceil(safeDistance / stats.minSpeed));
  const etaSeconds = Math.round(etaTicks * tickIntervalSeconds);
  const roundTripTicks = etaTicks * 2;
  const roundTripSeconds = etaSeconds * 2;
  const estimatedArrivalTimestampMs =
    typeof options?.nowMs === 'number' && Number.isFinite(options.nowMs)
      ? options.nowMs + etaSeconds * 1000
      : null;

  const remainingTotalFuel = Math.max(0, stats.totalFuel - totalRequiredFuel);
  const projectedFuelRatioAfterTrip =
    stats.maxFuel > 0 ? clamp(remainingTotalFuel / stats.maxFuel, 0, 1) : 0;

  return {
    distance: safeDistance,
    fleetSpeed: stats.minSpeed,
    limitingShipId: limitingShip.id,
    limitingShipName: limitingShip.name,
    etaTicks,
    etaSeconds,
    roundTripTicks,
    roundTripSeconds,
    estimatedArrivalTimestampMs,
    totalRequiredFuel,
    projectedFuelRatioAfterTrip,
    willDropBelowLowFuelThreshold:
      allShipsHaveFuel && projectedFuelRatioAfterTrip < LOW_FUEL_WARNING_THRESHOLD,
    canReachDestination: allShipsHaveFuel,
  };
}

/**
 * Identifies returning fleets whose aggregate fuel level has fallen strictly
 * below `threshold` (default 30%), returning actionable refuel decision data.
 */
export function getReturningLowFuelFleets(
  fleets: readonly FleetState[],
  allShips: SpaceshipState[],
  options?: {
    threshold?: number;
    tickIntervalSeconds?: number;
  },
): ReturningLowFuelAlert[] {
  if (!Array.isArray(fleets) || fleets.length === 0) {
    return [];
  }

  const threshold = clamp(
    toSafeFinite(options?.threshold, LOW_FUEL_WARNING_THRESHOLD),
    0.05,
    0.95,
  );
  const tickIntervalSeconds = Math.max(
    1,
    toSafeNonNegative(
      options?.tickIntervalSeconds,
      DEFAULT_FLEET_TICK_INTERVAL_SECONDS,
    ),
  );
  const maxDisplayedPercent = Math.max(0, Math.floor(threshold * 100) - 1);
  const alerts: ReturningLowFuelAlert[] = [];

  for (const fleet of fleets) {
    if (!fleet) continue;
    const safeFleet = sanitizeFleetState(fleet);
    if (safeFleet.status !== 'returning') continue;

    const stats = calculateFleetStats(safeFleet, allShips);
    if (stats.shipCount === 0 || stats.maxFuel <= 0) continue;

    const fuelRatio = clamp(stats.totalFuel / stats.maxFuel, 0, 1);
    if (fuelRatio >= threshold) continue;

    const missingFuel = Math.max(0, stats.maxFuel - stats.totalFuel);
    const safeTargetFuel = Math.ceil(stats.maxFuel * Math.max(0.5, threshold + 0.2));
    const missingForSafe = Math.max(0, safeTargetFuel - stats.totalFuel);
    const fuelPercent = Math.min(
      maxDisplayedPercent,
      Math.max(0, Math.floor(fuelRatio * 100)),
    );

    alerts.push({
      fleetId: safeFleet.id,
      fleetName: safeFleet.name,
      originPlanetId: safeFleet.originPlanetId,
      fuelRatio,
      fuelPercent,
      currentFuel: stats.totalFuel,
      maxFuel: stats.maxFuel,
      missingFuel,
      requiredEnergyForFullRefuel:
        missingFuel * SPACESHIP_ENGINE_CONFIG.energyPerFuelUnit,
      requiredEnergyForSafeRefuel:
        missingForSafe * SPACESHIP_ENGINE_CONFIG.energyPerFuelUnit,
      etaTicks: safeFleet.etaTicks,
      etaSeconds: Math.round(safeFleet.etaTicks * tickIntervalSeconds),
      shipIds: [...safeFleet.shipIds],
    });
  }

  return alerts;
}

/**
 * Refuels all ships in a fleet (prioritizing lowest-fuel-ratio ships first)
 * up to `targetFillRatio` (default 1.0 = 100%) using `availableEnergy`.
 * Never mutates input arrays or objects.
 */
export function refuelFleet(
  fleet: FleetState,
  allShips: SpaceshipState[],
  availableEnergy: number,
  targetFillRatio = 1,
): FleetRefuelResult {
  const safeFleet = sanitizeFleetState(fleet);
  const clonedShips = cloneShips(allShips);
  const safeTargetRatio = clamp(toSafeFinite(targetFillRatio, 1), 0.1, 1);
  let remainingEnergy = Math.floor(toSafeNonNegative(availableEnergy, 0));

  if (safeFleet.shipIds.length === 0 || remainingEnergy <= 0) {
    return {
      updatedShips: clonedShips,
      totalFuelAdded: 0,
      totalEnergySpent: 0,
      remainingEnergy,
      refueledShipIds: [],
    };
  }

  const shipIndexById = new Map<string, number>();
  clonedShips.forEach((ship, index) => {
    shipIndexById.set(ship.id, index);
  });

  // Prioritize ships with the lowest current fuel ratio first
  const fleetShipIndices = safeFleet.shipIds
    .map((id) => shipIndexById.get(id))
    .filter((idx): idx is number => idx !== undefined)
    .sort((a, b) => {
      const shipA = clonedShips[a];
      const shipB = clonedShips[b];
      const ratioA = shipA.maxFuel > 0 ? shipA.currentFuel / shipA.maxFuel : 1;
      const ratioB = shipB.maxFuel > 0 ? shipB.currentFuel / shipB.maxFuel : 1;
      return ratioA - ratioB;
    });

  let totalFuelAdded = 0;
  let totalEnergySpent = 0;
  const refueledShipIds: string[] = [];

  for (const idx of fleetShipIndices) {
    if (remainingEnergy <= 0) break;
    const ship = clonedShips[idx];
    const targetFuel = Math.ceil(ship.maxFuel * safeTargetRatio);
    const neededFuel = Math.max(0, targetFuel - ship.currentFuel);
    if (neededFuel <= 0) continue;

    const result = refuelShip(ship, remainingEnergy, neededFuel);
    if (result.fuelAdded > 0) {
      clonedShips[idx] = result.updatedShip;
      totalFuelAdded += result.fuelAdded;
      totalEnergySpent += result.energySpent;
      remainingEnergy = result.remainingEnergy;
      refueledShipIds.push(ship.id);
    }
  }

  return {
    updatedShips: clonedShips,
    totalFuelAdded,
    totalEnergySpent,
    remainingEnergy,
    refueledShipIds,
  };
}

/**
 * Computes visual dashboard efficiency telemetry for each fleet based on fuel
 * readiness, hull integrity, speed profile, and active mission utilization.
 */
export function calculateFleetEfficiencyMetrics(
  fleets: readonly FleetState[],
  allShips: SpaceshipState[],
): FleetEfficiencyPoint[] {
  if (!Array.isArray(fleets) || fleets.length === 0) {
    return [];
  }

  return fleets.map((fleet) => {
    const safeFleet = sanitizeFleetState(fleet);
    const stats = calculateFleetStats(safeFleet, allShips);

    if (stats.shipCount === 0) {
      return {
        fleetId: safeFleet.id,
        fleetName: safeFleet.name,
        status: safeFleet.status,
        shipCount: 0,
        efficiencyScore: 0,
        fuelPercent: 0,
        hullIntegrityPercent: 0,
        speedScore: 0,
        combatPower: 0,
        cargoCapacity: 0,
        isLowFuelReturning: false,
      };
    }

    const fuelRatio = stats.maxFuel > 0 ? clamp(stats.totalFuel / stats.maxFuel, 0, 1) : 0;
    const hullRatio = clamp(stats.averageHpRatio, 0, 1);
    const speedRatio = clamp(stats.minSpeed / 25, 0, 1);
    const activityRatio =
      safeFleet.status === 'on_mission'
        ? 1
        : safeFleet.status === 'in_transit'
          ? 0.9
          : safeFleet.status === 'returning'
            ? 0.75
            : 0.6;

    const efficiencyScore = Math.round(
      clamp(
        (fuelRatio * 0.35 +
          hullRatio * 0.3 +
          speedRatio * 0.2 +
          activityRatio * 0.15) *
          100,
        0,
        100,
      ),
    );

    return {
      fleetId: safeFleet.id,
      fleetName: safeFleet.name,
      status: safeFleet.status,
      shipCount: stats.shipCount,
      efficiencyScore,
      fuelPercent: Math.round(fuelRatio * 100),
      hullIntegrityPercent: Math.round(hullRatio * 100),
      speedScore: Math.round(speedRatio * 100),
      combatPower: stats.totalCombatPower,
      cargoCapacity: stats.totalCargoCapacity,
      isLowFuelReturning:
        safeFleet.status === 'returning' &&
        stats.maxFuel > 0 &&
        fuelRatio < LOW_FUEL_WARNING_THRESHOLD,
    };
  });
}

/**
 * Normalizes owned planets and colonies into planetary fuel reserve telemetry
 * points for the game dashboard data visualization.
 */
export function buildPlanetaryFuelStatusSeries(
  planets: readonly PlanetFuelStatusInput[],
): PlanetFuelStatusPoint[] {
  if (!Array.isArray(planets) || planets.length === 0) {
    return [];
  }

  return planets.map((item) => {
    const maxFuel = Math.max(1, Math.round(toSafeNonNegative(item.maxFuel, 1)));
    const currentFuel = Math.round(
      clamp(toSafeNonNegative(item.currentFuel, 0), 0, maxFuel),
    );
    const fuelPercent = Math.round(clamp((currentFuel / maxFuel) * 100, 0, 100));
    const status: PlanetFuelStatusPoint['status'] =
      fuelPercent < Math.round(LOW_FUEL_WARNING_THRESHOLD * 100)
        ? 'critical'
        : fuelPercent < 60
          ? 'moderate'
          : 'optimal';

    return {
      planetId: item.id,
      planetName: item.name,
      currentFuel,
      maxFuel,
      fuelPercent,
      netRate: Math.round(toSafeFinite(item.netRate, 0)),
      isHome: Boolean(item.isHome),
      status,
    };
  });
}

/**
 * Formats an ETA duration in seconds into concise, natural Persian prose.
 */
export function formatEtaDurationFa(seconds: number): string {
  const safeSeconds = Math.max(0, Math.round(toSafeFinite(seconds, 0)));
  if (safeSeconds === 0) {
    return 'آنی';
  }
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const secs = safeSeconds % 60;

  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours.toLocaleString('fa-IR')} ساعت`);
  if (minutes > 0) parts.push(`${minutes.toLocaleString('fa-IR')} دقیقه`);
  if (secs > 0 && hours === 0) parts.push(`${secs.toLocaleString('fa-IR')} ثانیه`);

  return parts.join(' و ') || 'کمتر از ۱ ثانیه';
}
