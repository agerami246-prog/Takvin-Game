/**
 * Pure Spaceship Design & Upgrade Engine (Phase 6 · Module 6.2a).
 *
 * Pure, deterministic, side-effect-free simulation module for spaceship
 * blueprint definitions, vessel construction, stat derivation, component
 * upgrades (Lv 1–10), bounded refueling/repair, and interplanetary trip
 * fuel cost calculations.
 */

export type ShipClass =
  | 'scout'
  | 'freighter'
  | 'corvette'
  | 'colony_ship'
  | 'dreadnought';

export const SHIP_CLASSES: readonly ShipClass[] = [
  'scout',
  'freighter',
  'corvette',
  'colony_ship',
  'dreadnought',
] as const;

export type ShipComponentType =
  | 'hull'
  | 'engine'
  | 'fuel_tank'
  | 'armor'
  | 'weapons'
  | 'cargo_bay';

export const SHIP_COMPONENT_TYPES: readonly ShipComponentType[] = [
  'hull',
  'engine',
  'fuel_tank',
  'armor',
  'weapons',
  'cargo_bay',
] as const;

export type ShipStatus = 'docked' | 'in_transit' | 'exploring' | 'damaged';

export const SHIP_STATUSES: readonly ShipStatus[] = [
  'docked',
  'in_transit',
  'exploring',
  'damaged',
] as const;

export interface ShipResources {
  materials: number;
  energy: number;
  gold: number;
}

export type ShipComponentLevels = Record<ShipComponentType, number>;

export interface ShipDerivedStats {
  maxHp: number;
  speed: number;
  maxFuel: number;
  armorRating: number;
  firepower: number;
  cargoCapacity: number;
  combatPower: number;
}

export interface SpaceshipBlueprint {
  shipClass: ShipClass;
  tier: number;
  buildCost: ShipResources;
  baseStats: {
    maxHp: number;
    speed: number;
    maxFuel: number;
    armorRating: number;
    firepower: number;
    cargoCapacity: number;
  };
  perLevelGain: {
    hull: number;
    engine: number;
    fuel_tank: number;
    armor: number;
    weapons: number;
    cargo_bay: number;
  };
  fuelBurnPerDistance: number;
}

export interface SpaceshipState {
  id: string;
  name: string;
  shipClass: ShipClass;
  tier: number;
  components: ShipComponentLevels;
  maxHp: number;
  currentHp: number;
  speed: number;
  maxFuel: number;
  currentFuel: number;
  armorRating: number;
  firepower: number;
  cargoCapacity: number;
  combatPower: number;
  status: ShipStatus;
}

export interface ShipComponentUpgradeResult {
  success: boolean;
  updatedShip: SpaceshipState;
  costPaid: ShipResources;
  reason?: string;
}

export interface ShipRefuelResult {
  updatedShip: SpaceshipState;
  fuelAdded: number;
  energySpent: number;
  remainingEnergy: number;
}

export interface ShipRepairResult {
  updatedShip: SpaceshipState;
  hpRestored: number;
  materialsSpent: number;
  remainingMaterials: number;
}

export const SPACESHIP_ENGINE_CONFIG = {
  minComponentLevel: 1,
  maxComponentLevel: 10,
  minTier: 1,
  maxTier: 5,
  energyPerFuelUnit: 1,
  materialsPerHpUnit: 1,
  engineEfficiencyStep: 0.06,
  minFuelBurnMultiplier: 0.4,
  tierCostScaleStep: 0.35,
  levelCostExponent: 1.35,
} as const;

export const SPACESHIP_BLUEPRINTS: Readonly<Record<ShipClass, SpaceshipBlueprint>> = {
  scout: {
    shipClass: 'scout',
    tier: 1,
    buildCost: { materials: 80, energy: 60, gold: 50 },
    baseStats: {
      maxHp: 120,
      speed: 22,
      maxFuel: 120,
      armorRating: 10,
      firepower: 15,
      cargoCapacity: 60,
    },
    perLevelGain: {
      hull: 25,
      engine: 3,
      fuel_tank: 25,
      armor: 4,
      weapons: 5,
      cargo_bay: 20,
    },
    fuelBurnPerDistance: 0.8,
  },
  freighter: {
    shipClass: 'freighter',
    tier: 2,
    buildCost: { materials: 160, energy: 100, gold: 120 },
    baseStats: {
      maxHp: 220,
      speed: 11,
      maxFuel: 200,
      armorRating: 22,
      firepower: 12,
      cargoCapacity: 320,
    },
    perLevelGain: {
      hull: 40,
      engine: 2,
      fuel_tank: 40,
      armor: 6,
      weapons: 4,
      cargo_bay: 80,
    },
    fuelBurnPerDistance: 1.2,
  },
  corvette: {
    shipClass: 'corvette',
    tier: 3,
    buildCost: { materials: 240, energy: 180, gold: 200 },
    baseStats: {
      maxHp: 280,
      speed: 18,
      maxFuel: 160,
      armorRating: 35,
      firepower: 55,
      cargoCapacity: 110,
    },
    perLevelGain: {
      hull: 50,
      engine: 3,
      fuel_tank: 30,
      armor: 9,
      weapons: 14,
      cargo_bay: 25,
    },
    fuelBurnPerDistance: 1.1,
  },
  colony_ship: {
    shipClass: 'colony_ship',
    tier: 4,
    buildCost: { materials: 420, energy: 320, gold: 380 },
    baseStats: {
      maxHp: 450,
      speed: 10,
      maxFuel: 320,
      armorRating: 45,
      firepower: 25,
      cargoCapacity: 500,
    },
    perLevelGain: {
      hull: 75,
      engine: 2,
      fuel_tank: 60,
      armor: 10,
      weapons: 6,
      cargo_bay: 120,
    },
    fuelBurnPerDistance: 1.6,
  },
  dreadnought: {
    shipClass: 'dreadnought',
    tier: 5,
    buildCost: { materials: 700, energy: 550, gold: 650 },
    baseStats: {
      maxHp: 750,
      speed: 9,
      maxFuel: 360,
      armorRating: 80,
      firepower: 120,
      cargoCapacity: 240,
    },
    perLevelGain: {
      hull: 120,
      engine: 1,
      fuel_tank: 65,
      armor: 18,
      weapons: 28,
      cargo_bay: 50,
    },
    fuelBurnPerDistance: 2.2,
  },
};

const COMPONENT_UPGRADE_BASE_COSTS: Readonly<Record<ShipComponentType, ShipResources>> = {
  hull: { materials: 35, energy: 15, gold: 20 },
  engine: { materials: 25, energy: 35, gold: 25 },
  fuel_tank: { materials: 30, energy: 25, gold: 15 },
  armor: { materials: 40, energy: 20, gold: 25 },
  weapons: { materials: 35, energy: 35, gold: 35 },
  cargo_bay: { materials: 30, energy: 15, gold: 20 },
};

function createZeroCost(): ShipResources {
  return { materials: 0, energy: 0, gold: 0 };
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

function isValidShipClass(value: unknown): value is ShipClass {
  return (
    typeof value === 'string' &&
    (SHIP_CLASSES as readonly string[]).includes(value)
  );
}

function isValidComponentType(value: unknown): value is ShipComponentType {
  return (
    typeof value === 'string' &&
    (SHIP_COMPONENT_TYPES as readonly string[]).includes(value)
  );
}

function isValidShipStatus(value: unknown): value is ShipStatus {
  return (
    typeof value === 'string' &&
    (SHIP_STATUSES as readonly string[]).includes(value)
  );
}

function resolveBlueprint(shipClass: ShipClass): SpaceshipBlueprint {
  return isValidShipClass(shipClass)
    ? SPACESHIP_BLUEPRINTS[shipClass]
    : SPACESHIP_BLUEPRINTS.scout;
}

function sanitizeComponentLevel(level: unknown): number {
  return Math.round(
    clamp(
      toSafeFinite(level, SPACESHIP_ENGINE_CONFIG.minComponentLevel),
      SPACESHIP_ENGINE_CONFIG.minComponentLevel,
      SPACESHIP_ENGINE_CONFIG.maxComponentLevel,
    ),
  );
}

function sanitizeComponents(
  raw?: Partial<ShipComponentLevels>,
): ShipComponentLevels {
  return {
    hull: sanitizeComponentLevel(raw?.hull),
    engine: sanitizeComponentLevel(raw?.engine),
    fuel_tank: sanitizeComponentLevel(raw?.fuel_tank),
    armor: sanitizeComponentLevel(raw?.armor),
    weapons: sanitizeComponentLevel(raw?.weapons),
    cargo_bay: sanitizeComponentLevel(raw?.cargo_bay),
  };
}

function sanitizeResources(raw?: Partial<ShipResources>): ShipResources {
  return {
    materials: Math.floor(toSafeNonNegative(raw?.materials, 0)),
    energy: Math.floor(toSafeNonNegative(raw?.energy, 0)),
    gold: Math.floor(toSafeNonNegative(raw?.gold, 0)),
  };
}

function computeDerivedStats(
  blueprint: SpaceshipBlueprint,
  components: ShipComponentLevels,
): ShipDerivedStats {
  const hullSteps = components.hull - 1;
  const engineSteps = components.engine - 1;
  const fuelSteps = components.fuel_tank - 1;
  const armorSteps = components.armor - 1;
  const weaponSteps = components.weapons - 1;
  const cargoSteps = components.cargo_bay - 1;

  const maxHp = Math.round(
    blueprint.baseStats.maxHp + hullSteps * blueprint.perLevelGain.hull,
  );
  const speed = Math.round(
    blueprint.baseStats.speed + engineSteps * blueprint.perLevelGain.engine,
  );
  const maxFuel = Math.round(
    blueprint.baseStats.maxFuel + fuelSteps * blueprint.perLevelGain.fuel_tank,
  );
  const armorRating = Math.round(
    blueprint.baseStats.armorRating + armorSteps * blueprint.perLevelGain.armor,
  );
  const firepower = Math.round(
    blueprint.baseStats.firepower + weaponSteps * blueprint.perLevelGain.weapons,
  );
  const cargoCapacity = Math.round(
    blueprint.baseStats.cargoCapacity +
      cargoSteps * blueprint.perLevelGain.cargo_bay,
  );

  const combatPower = Math.round(
    firepower * 2.5 + armorRating * 1.8 + maxHp * 0.35 + speed * 1.2,
  );

  return {
    maxHp,
    speed,
    maxFuel,
    armorRating,
    firepower,
    cargoCapacity,
    combatPower,
  };
}

function sanitizeSpaceshipState(ship: SpaceshipState): SpaceshipState {
  const blueprint = resolveBlueprint(ship?.shipClass);
  const components = sanitizeComponents(ship?.components);
  const derived = computeDerivedStats(blueprint, components);

  const id =
    typeof ship?.id === 'string' && ship.id.trim().length > 0
      ? ship.id.trim()
      : 'ship_unknown';
  const name =
    typeof ship?.name === 'string' && ship.name.trim().length > 0
      ? ship.name.trim()
      : id;
  const tier = Math.round(
    clamp(
      toSafeFinite(ship?.tier, blueprint.tier),
      SPACESHIP_ENGINE_CONFIG.minTier,
      SPACESHIP_ENGINE_CONFIG.maxTier,
    ),
  );
  const currentHp = Math.round(
    clamp(toSafeFinite(ship?.currentHp, derived.maxHp), 0, derived.maxHp),
  );
  const currentFuel = Math.round(
    clamp(toSafeFinite(ship?.currentFuel, derived.maxFuel), 0, derived.maxFuel),
  );
  const status: ShipStatus = isValidShipStatus(ship?.status)
    ? ship.status
    : currentHp <= 0
      ? 'damaged'
      : 'docked';

  return {
    id,
    name,
    shipClass: blueprint.shipClass,
    tier,
    components,
    ...derived,
    currentHp,
    currentFuel,
    status,
  };
}

/**
 * Returns the deterministic construction cost `{ materials, energy, gold }`
 * for a given `ShipClass`.
 */
export function getShipBuildCost(shipClass: ShipClass): ShipResources {
  const blueprint = resolveBlueprint(shipClass);
  return {
    materials: blueprint.buildCost.materials,
    energy: blueprint.buildCost.energy,
    gold: blueprint.buildCost.gold,
  };
}

/**
 * Deterministically recalculates all derived combat, movement, fuel, and cargo
 * stats from a ship's `shipClass` and component levels.
 */
export function calculateShipStats(ship: SpaceshipState): ShipDerivedStats {
  const blueprint = resolveBlueprint(ship?.shipClass);
  const components = sanitizeComponents(ship?.components);
  return computeDerivedStats(blueprint, components);
}

/**
 * Creates a fully initialized spaceship with level-1 components, full HP,
 * full fuel, `'docked'` status, and class-appropriate tier and derived stats.
 */
export function createSpaceship(
  id: string,
  name: string,
  shipClass: ShipClass,
): SpaceshipState {
  const blueprint = resolveBlueprint(shipClass);
  const safeId =
    typeof id === 'string' && id.trim().length > 0 ? id.trim() : 'ship_1';
  const safeName =
    typeof name === 'string' && name.trim().length > 0 ? name.trim() : safeId;

  const components: ShipComponentLevels = {
    hull: SPACESHIP_ENGINE_CONFIG.minComponentLevel,
    engine: SPACESHIP_ENGINE_CONFIG.minComponentLevel,
    fuel_tank: SPACESHIP_ENGINE_CONFIG.minComponentLevel,
    armor: SPACESHIP_ENGINE_CONFIG.minComponentLevel,
    weapons: SPACESHIP_ENGINE_CONFIG.minComponentLevel,
    cargo_bay: SPACESHIP_ENGINE_CONFIG.minComponentLevel,
  };

  const derived = computeDerivedStats(blueprint, components);

  return {
    id: safeId,
    name: safeName,
    shipClass: blueprint.shipClass,
    tier: blueprint.tier,
    components,
    ...derived,
    currentHp: derived.maxHp,
    currentFuel: derived.maxFuel,
    status: 'docked',
  };
}

/**
 * Returns the `{ materials, energy, gold }` cost to upgrade the specified
 * component by one level. Scales deterministically with ship tier and current
 * component level, returning zero cost once max level (10) is reached.
 */
export function getComponentUpgradeCost(
  ship: SpaceshipState,
  component: ShipComponentType,
): ShipResources {
  if (!isValidComponentType(component)) {
    return createZeroCost();
  }

  const safeShip = sanitizeSpaceshipState(ship);
  const currentLevel = safeShip.components[component];

  if (currentLevel >= SPACESHIP_ENGINE_CONFIG.maxComponentLevel) {
    return createZeroCost();
  }

  const blueprint = resolveBlueprint(safeShip.shipClass);
  const baseCost = COMPONENT_UPGRADE_BASE_COSTS[component];
  const tierScale =
    1 + (blueprint.tier - 1) * SPACESHIP_ENGINE_CONFIG.tierCostScaleStep;
  const levelScale = Math.pow(
    currentLevel,
    SPACESHIP_ENGINE_CONFIG.levelCostExponent,
  );
  const totalScale = tierScale * levelScale;

  return {
    materials: Math.max(1, Math.round(baseCost.materials * totalScale)),
    energy: Math.max(1, Math.round(baseCost.energy * totalScale)),
    gold: Math.max(1, Math.round(baseCost.gold * totalScale)),
  };
}

/**
 * Validates max-level cap and resource affordability, and upgrades the target
 * spaceship component by +1 level if allowed. Never mutates the input ship.
 */
export function upgradeShipComponent(
  ship: SpaceshipState,
  component: ShipComponentType,
  resources: ShipResources,
): ShipComponentUpgradeResult {
  const safeShip = sanitizeSpaceshipState(ship);

  if (!isValidComponentType(component)) {
    return {
      success: false,
      updatedShip: safeShip,
      costPaid: createZeroCost(),
      reason: 'Invalid ship component specified.',
    };
  }

  const currentLevel = safeShip.components[component];
  if (currentLevel >= SPACESHIP_ENGINE_CONFIG.maxComponentLevel) {
    return {
      success: false,
      updatedShip: safeShip,
      costPaid: createZeroCost(),
      reason: `Component "${component}" is already at maximum level (${SPACESHIP_ENGINE_CONFIG.maxComponentLevel}).`,
    };
  }

  const cost = getComponentUpgradeCost(safeShip, component);
  const safeResources = sanitizeResources(resources);

  const missing: string[] = [];
  if (safeResources.materials < cost.materials) missing.push('materials');
  if (safeResources.energy < cost.energy) missing.push('energy');
  if (safeResources.gold < cost.gold) missing.push('gold');

  if (missing.length > 0) {
    return {
      success: false,
      updatedShip: safeShip,
      costPaid: createZeroCost(),
      reason: `Insufficient resources: ${missing.join(', ')}.`,
    };
  }

  const nextComponents: ShipComponentLevels = {
    ...safeShip.components,
    [component]: currentLevel + 1,
  };

  const nextDerived = computeDerivedStats(
    resolveBlueprint(safeShip.shipClass),
    nextComponents,
  );

  // If the ship was at full HP when upgrading hull, preserve full HP;
  // otherwise keep currentHp bounded cleanly by the new maxHp.
  const nextCurrentHp =
    component === 'hull' && safeShip.currentHp === safeShip.maxHp
      ? nextDerived.maxHp
      : Math.min(nextDerived.maxHp, safeShip.currentHp);

  const nextCurrentFuel = Math.min(nextDerived.maxFuel, safeShip.currentFuel);

  const updatedShip: SpaceshipState = {
    ...safeShip,
    components: nextComponents,
    ...nextDerived,
    currentHp: nextCurrentHp,
    currentFuel: nextCurrentFuel,
  };

  return {
    success: true,
    updatedShip,
    costPaid: cost,
  };
}

/**
 * Restores fuel cleanly using available energy without exceeding `maxFuel`
 * or going negative. If `amount` is omitted, refuels up to tank capacity.
 */
export function refuelShip(
  ship: SpaceshipState,
  availableEnergy: number,
  amount?: number,
): ShipRefuelResult {
  const safeShip = sanitizeSpaceshipState(ship);
  const safeEnergy = Math.floor(toSafeNonNegative(availableEnergy, 0));
  const missingFuel = Math.max(0, safeShip.maxFuel - safeShip.currentFuel);

  const requestedFuel =
    amount === undefined
      ? missingFuel
      : Math.floor(toSafeNonNegative(amount, 0));

  const maxAffordableFuel = Math.floor(
    safeEnergy / SPACESHIP_ENGINE_CONFIG.energyPerFuelUnit,
  );
  const fuelAdded = Math.max(
    0,
    Math.min(missingFuel, requestedFuel, maxAffordableFuel),
  );
  const energySpent = fuelAdded * SPACESHIP_ENGINE_CONFIG.energyPerFuelUnit;
  const remainingEnergy = Math.max(0, safeEnergy - energySpent);

  const updatedShip: SpaceshipState = {
    ...safeShip,
    components: { ...safeShip.components },
    currentFuel: Math.min(safeShip.maxFuel, safeShip.currentFuel + fuelAdded),
  };

  return {
    updatedShip,
    fuelAdded,
    energySpent,
    remainingEnergy,
  };
}

/**
 * Restores hull HP cleanly using available materials without exceeding `maxHp`
 * or going negative. Transitions `'damaged'` ships back to `'docked'` once
 * fully repaired.
 */
export function repairShip(
  ship: SpaceshipState,
  availableMaterials: number,
): ShipRepairResult {
  const safeShip = sanitizeSpaceshipState(ship);
  const safeMaterials = Math.floor(toSafeNonNegative(availableMaterials, 0));
  const missingHp = Math.max(0, safeShip.maxHp - safeShip.currentHp);

  const maxAffordableHp = Math.floor(
    safeMaterials / SPACESHIP_ENGINE_CONFIG.materialsPerHpUnit,
  );
  const hpRestored = Math.max(0, Math.min(missingHp, maxAffordableHp));
  const materialsSpent = hpRestored * SPACESHIP_ENGINE_CONFIG.materialsPerHpUnit;
  const remainingMaterials = Math.max(0, safeMaterials - materialsSpent);
  const nextHp = Math.min(safeShip.maxHp, safeShip.currentHp + hpRestored);

  const nextStatus: ShipStatus =
    safeShip.status === 'damaged' && nextHp >= safeShip.maxHp
      ? 'docked'
      : safeShip.status;

  const updatedShip: SpaceshipState = {
    ...safeShip,
    components: { ...safeShip.components },
    currentHp: nextHp,
    status: nextStatus,
  };

  return {
    updatedShip,
    hpRestored,
    materialsSpent,
    remainingMaterials,
  };
}

/**
 * Computes fuel required for interplanetary travel based on `distance`,
 * ship class mass/burn profile, and engine efficiency level.
 * Returns `0` for zero, negative, or non-finite distances.
 */
export function calculateTripFuelCost(
  ship: SpaceshipState,
  distance: number,
): number {
  const safeDistance = toSafeFinite(distance, 0);
  if (safeDistance <= 0) {
    return 0;
  }

  const safeShip = sanitizeSpaceshipState(ship);
  const blueprint = resolveBlueprint(safeShip.shipClass);
  const engineLevel = safeShip.components.engine;

  const efficiencyMultiplier = Math.max(
    SPACESHIP_ENGINE_CONFIG.minFuelBurnMultiplier,
    1 - (engineLevel - 1) * SPACESHIP_ENGINE_CONFIG.engineEfficiencyStep,
  );

  const rawFuelCost =
    safeDistance * blueprint.fuelBurnPerDistance * efficiencyMultiplier;

  return Math.max(1, Math.ceil(rawFuelCost));
}
