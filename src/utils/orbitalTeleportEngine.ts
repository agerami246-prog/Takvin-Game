/**
 * Pure Bilingual Dimensional Gate Teleportation & Simultaneous Orbital-Ground
 * Combined Warfare Engine (Roadmap Phase 29 · Part 1/2).
 *
 * Pure, deterministic, side-effect-free simulation module with explicit seed
 * PRNG and full NaN / Infinity / negative-value defensive guards.
 */

export type WarTheaterId =
  | 'orbital_ring'
  | 'surface_citadel'
  | 'subspace_rift'
  | 'colony_frontier';

export interface OrbitalAssaultTarget {
  id: WarTheaterId;
  nameFa: string;
  nameEn: string;
  orbitalDefense: number;
  groundDefense: number;
  warpChargeCost: number;
  rewardGold: number;
  rewardMaterials: number;
  controlled: boolean;
}

export interface CombinedOperationLog {
  id: string;
  theaterNameFa: string;
  theaterNameEn: string;
  orbitalVictory: boolean;
  groundVictory: boolean;
  fullVictory: boolean;
  rewardGold: number;
  rewardMaterials: number;
  year: number;
}

export interface OrbitalTeleportState {
  gateLevel: number;
  warpChargePercent: number;
  teleportedTroopsCount: number;
  operationsCompleted: number;
  theaters: OrbitalAssaultTarget[];
  recentOps: CombinedOperationLog[];
}

export interface OrbitalCommandSummary {
  rankFa: string;
  rankEn: string;
  controlledTheaters: number;
  totalTheaters: number;
  warpReady: boolean;
  synergyBonusPercent: number;
}

export interface GateResourceBag {
  materials: number;
  energy: number;
  gold: number;
}

export interface UpgradeDimensionalGateResult {
  success: boolean;
  updatedState: OrbitalTeleportState;
  updatedResources: GateResourceBag;
  reasonFa: string;
  reasonEn: string;
}

export interface ChargeDimensionalGateResult {
  success: boolean;
  updatedState: OrbitalTeleportState;
  updatedEnergy: number;
  reasonFa: string;
  reasonEn: string;
}

export interface TeleportArmyReinforcementResult {
  success: boolean;
  updatedState: OrbitalTeleportState;
  updatedEnergy: number;
  troopsDeployed: number;
  reasonFa: string;
  reasonEn: string;
}

export interface CombinedOrbitalAssaultResult {
  success: boolean;
  orbitalVictory: boolean;
  groundVictory: boolean;
  fullVictory: boolean;
  updatedState: OrbitalTeleportState;
  rewardGold: number;
  rewardMaterials: number;
  summaryFa: string;
  summaryEn: string;
}

export interface OrbitalGateTickResult {
  updatedState: OrbitalTeleportState;
  tributeGold: number;
  summary: OrbitalCommandSummary;
}

export const ORBITAL_TELEPORT_CONFIG = {
  minGateLevel: 1,
  maxGateLevel: 10,
  initialWarpChargePercent: 60,
  upgradeWarpBoostPercent: 20,
  chargeEnergyCost: 40,
  chargeWarpGainPercent: 35,
  teleportEnergyCost: 30,
  teleportWarpCostPercent: 25,
  minTroopBatch: 1,
  maxTroopBatch: 500,
  maxRecentOps: 10,
} as const;

const VALID_THEATER_IDS: ReadonlySet<WarTheaterId> = new Set<WarTheaterId>([
  'orbital_ring',
  'surface_citadel',
  'subspace_rift',
  'colony_frontier',
]);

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

/**
 * Deterministic 32-bit seeded PRNG returning a float in `[0, 1)`.
 */
function seededUnitFloat(seed: number, salt = 0): number {
  const safeSeed = Math.floor(toSafeFinite(seed, 1)) | 0;
  const safeSalt = Math.floor(toSafeFinite(salt, 0)) | 0;
  let t = (safeSeed + Math.imul(safeSalt, 0x9e3779b1) + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const normalized = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return clamp(normalized, 0, 0.999999);
}

function createDefaultTheaters(): OrbitalAssaultTarget[] {
  return [
    {
      id: 'orbital_ring',
      nameFa: 'حلقه مداری',
      nameEn: 'Orbital Ring',
      orbitalDefense: 80,
      groundDefense: 65,
      warpChargeCost: 15,
      rewardGold: 180,
      rewardMaterials: 140,
      controlled: false,
    },
    {
      id: 'surface_citadel',
      nameFa: 'دژ سطحی',
      nameEn: 'Surface Citadel',
      orbitalDefense: 145,
      groundDefense: 175,
      warpChargeCost: 25,
      rewardGold: 320,
      rewardMaterials: 260,
      controlled: false,
    },
    {
      id: 'colony_frontier',
      nameFa: 'مرز مستعمره',
      nameEn: 'Colony Frontier',
      orbitalDefense: 230,
      groundDefense: 260,
      warpChargeCost: 35,
      rewardGold: 520,
      rewardMaterials: 420,
      controlled: false,
    },
    {
      id: 'subspace_rift',
      nameFa: 'شکاف زیرفضایی',
      nameEn: 'Subspace Rift',
      orbitalDefense: 360,
      groundDefense: 400,
      warpChargeCost: 50,
      rewardGold: 850,
      rewardMaterials: 680,
      controlled: false,
    },
  ];
}

function sanitizeTheater(
  theater: Partial<OrbitalAssaultTarget> | undefined,
  fallback: OrbitalAssaultTarget,
): OrbitalAssaultTarget {
  const id =
    theater?.id && VALID_THEATER_IDS.has(theater.id) ? theater.id : fallback.id;
  return {
    id,
    nameFa:
      typeof theater?.nameFa === 'string' && theater.nameFa.trim().length > 0
        ? theater.nameFa.trim()
        : fallback.nameFa,
    nameEn:
      typeof theater?.nameEn === 'string' && theater.nameEn.trim().length > 0
        ? theater.nameEn.trim()
        : fallback.nameEn,
    orbitalDefense: Math.max(
      1,
      Math.round(toSafeNonNegative(theater?.orbitalDefense, fallback.orbitalDefense)),
    ),
    groundDefense: Math.max(
      1,
      Math.round(toSafeNonNegative(theater?.groundDefense, fallback.groundDefense)),
    ),
    warpChargeCost: Math.round(
      clamp(
        toSafeFinite(theater?.warpChargeCost, fallback.warpChargeCost),
        15,
        50,
      ),
    ),
    rewardGold: Math.round(
      toSafeNonNegative(theater?.rewardGold, fallback.rewardGold),
    ),
    rewardMaterials: Math.round(
      toSafeNonNegative(theater?.rewardMaterials, fallback.rewardMaterials),
    ),
    controlled: Boolean(theater?.controlled),
  };
}

function sanitizeOpLog(
  log: Partial<CombinedOperationLog> | undefined,
  index: number,
): CombinedOperationLog {
  return {
    id:
      typeof log?.id === 'string' && log.id.trim().length > 0
        ? log.id.trim()
        : `op_log_${index}`,
    theaterNameFa:
      typeof log?.theaterNameFa === 'string' && log.theaterNameFa.trim().length > 0
        ? log.theaterNameFa.trim()
        : 'جبهه نبرد',
    theaterNameEn:
      typeof log?.theaterNameEn === 'string' && log.theaterNameEn.trim().length > 0
        ? log.theaterNameEn.trim()
        : 'War Theater',
    orbitalVictory: Boolean(log?.orbitalVictory),
    groundVictory: Boolean(log?.groundVictory),
    fullVictory: Boolean(log?.fullVictory),
    rewardGold: Math.round(toSafeNonNegative(log?.rewardGold, 0)),
    rewardMaterials: Math.round(toSafeNonNegative(log?.rewardMaterials, 0)),
    year: Math.max(1, Math.floor(toSafeNonNegative(log?.year, 1))),
  };
}

function sanitizeState(
  state?: Partial<OrbitalTeleportState>,
): OrbitalTeleportState {
  const defaults = createDefaultTheaters();
  const gateLevel = Math.round(
    clamp(
      Math.floor(
        toSafeFinite(state?.gateLevel, ORBITAL_TELEPORT_CONFIG.minGateLevel),
      ),
      ORBITAL_TELEPORT_CONFIG.minGateLevel,
      ORBITAL_TELEPORT_CONFIG.maxGateLevel,
    ),
  );
  const warpChargePercent = Math.round(
    clamp(
      toSafeFinite(
        state?.warpChargePercent,
        ORBITAL_TELEPORT_CONFIG.initialWarpChargePercent,
      ),
      0,
      100,
    ),
  );
  const teleportedTroopsCount = Math.floor(
    toSafeNonNegative(state?.teleportedTroopsCount, 0),
  );
  const operationsCompleted = Math.floor(
    toSafeNonNegative(state?.operationsCompleted, 0),
  );

  const rawTheaters = Array.isArray(state?.theaters) ? state.theaters : [];
  const theaters: OrbitalAssaultTarget[] =
    rawTheaters.length > 0
      ? rawTheaters.map((t, idx) =>
          sanitizeTheater(t, defaults[idx] ?? defaults[0]),
        )
      : defaults;

  const recentOps: CombinedOperationLog[] = Array.isArray(state?.recentOps)
    ? state.recentOps
        .slice(0, ORBITAL_TELEPORT_CONFIG.maxRecentOps)
        .map((op, idx) => sanitizeOpLog(op, idx))
    : [];

  return {
    gateLevel,
    warpChargePercent,
    teleportedTroopsCount,
    operationsCompleted,
    theaters,
    recentOps,
  };
}

function sanitizeResourceBag(raw?: Partial<GateResourceBag>): GateResourceBag {
  return {
    materials: Math.floor(toSafeNonNegative(raw?.materials, 0)),
    energy: Math.floor(toSafeNonNegative(raw?.energy, 0)),
    gold: Math.floor(toSafeNonNegative(raw?.gold, 0)),
  };
}

/**
 * Creates the initial Phase 29 dimensional gate & combined-warfare state.
 */
export function createInitialOrbitalTeleportState(): OrbitalTeleportState {
  return {
    gateLevel: 1,
    warpChargePercent: 60,
    teleportedTroopsCount: 0,
    operationsCompleted: 0,
    theaters: createDefaultTheaters(),
    recentOps: [],
  };
}

/**
 * Computes deterministic scaling cost for upgrading the Dimensional Gate.
 * Returns zero cost once max level (10) is reached.
 */
export function getDimensionalGateUpgradeCost(
  gateLevel: number,
): GateResourceBag {
  const safeLevel = Math.round(
    clamp(
      Math.floor(toSafeFinite(gateLevel, ORBITAL_TELEPORT_CONFIG.minGateLevel)),
      ORBITAL_TELEPORT_CONFIG.minGateLevel,
      ORBITAL_TELEPORT_CONFIG.maxGateLevel,
    ),
  );

  if (safeLevel >= ORBITAL_TELEPORT_CONFIG.maxGateLevel) {
    return { materials: 0, energy: 0, gold: 0 };
  }

  const scale = Math.pow(safeLevel, 1.35);
  return {
    materials: Math.round(140 * scale),
    energy: Math.round(110 * scale),
    gold: Math.round(100 * scale),
  };
}

/**
 * Validates max-level cap (10) and resource affordability, upgrading the
 * Dimensional Gate and boosting warpChargePercent by +20 (clamped <= 100).
 */
export function upgradeDimensionalGate(
  state: OrbitalTeleportState,
  resources: GateResourceBag,
): UpgradeDimensionalGateResult {
  const safeState = sanitizeState(state);
  const safeResources = sanitizeResourceBag(resources);

  if (safeState.gateLevel >= ORBITAL_TELEPORT_CONFIG.maxGateLevel) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      reasonFa: 'دروازه بُعدی به حداکثر سطح (۱۰) رسیده است.',
      reasonEn: 'Dimensional Gate has already reached maximum level (10).',
    };
  }

  const cost = getDimensionalGateUpgradeCost(safeState.gateLevel);
  if (
    safeResources.materials < cost.materials ||
    safeResources.energy < cost.energy ||
    safeResources.gold < cost.gold
  ) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      reasonFa: 'منابع کافی (مصالح، انرژی یا طلا) برای ارتقای دروازه بُعدی وجود ندارد.',
      reasonEn: 'Insufficient materials, energy, or gold to upgrade the Dimensional Gate.',
    };
  }

  const nextLevel = safeState.gateLevel + 1;
  const nextWarp = Math.min(
    100,
    safeState.warpChargePercent + ORBITAL_TELEPORT_CONFIG.upgradeWarpBoostPercent,
  );

  const updatedState: OrbitalTeleportState = {
    ...safeState,
    gateLevel: nextLevel,
    warpChargePercent: nextWarp,
  };

  const updatedResources: GateResourceBag = {
    materials: safeResources.materials - cost.materials,
    energy: safeResources.energy - cost.energy,
    gold: safeResources.gold - cost.gold,
  };

  return {
    success: true,
    updatedState,
    updatedResources,
    reasonFa: `دروازه بُعدی با موفقیت به سطح ${nextLevel} ارتقا یافت و شارژ پرش ۲۰٪ افزایش یافت.`,
    reasonEn: `Dimensional Gate upgraded to level ${nextLevel} with +20% warp charge boost.`,
  };
}

/**
 * Validates warpChargePercent < 100 and energy >= 40; deducts 40 energy and
 * adds +35 warpChargePercent (clamped <= 100).
 */
export function chargeDimensionalGate(
  state: OrbitalTeleportState,
  resources: { energy: number },
): ChargeDimensionalGateResult {
  const safeState = sanitizeState(state);
  const safeEnergy = Math.floor(toSafeNonNegative(resources?.energy, 0));

  if (safeState.warpChargePercent >= 100) {
    return {
      success: false,
      updatedState: safeState,
      updatedEnergy: safeEnergy,
      reasonFa: 'شارژ دروازه بُعدی هم‌اکنون کامل (۱۰۰٪) است.',
      reasonEn: 'Dimensional Gate warp charge is already full (100%).',
    };
  }

  if (safeEnergy < ORBITAL_TELEPORT_CONFIG.chargeEnergyCost) {
    return {
      success: false,
      updatedState: safeState,
      updatedEnergy: safeEnergy,
      reasonFa: 'انرژی کافی (۴۰ واحد) برای شارژ دروازه بُعدی وجود ندارد.',
      reasonEn: 'Insufficient energy (40 required) to charge the Dimensional Gate.',
    };
  }

  const nextWarp = Math.min(
    100,
    safeState.warpChargePercent + ORBITAL_TELEPORT_CONFIG.chargeWarpGainPercent,
  );

  return {
    success: true,
    updatedState: {
      ...safeState,
      warpChargePercent: nextWarp,
    },
    updatedEnergy: safeEnergy - ORBITAL_TELEPORT_CONFIG.chargeEnergyCost,
    reasonFa: `دروازه بُعدی شارژ شد (شارژ فعلی: ${nextWarp}٪).`,
    reasonEn: `Dimensional Gate charged (current warp charge: ${nextWarp}%).`,
  };
}

/**
 * Teleports troop reinforcements instantly across dimensional space.
 * Validates finite troopBatch >= 1 (clamped 1..500), warpChargePercent >= 25,
 * and energy >= 30.
 */
export function teleportArmyReinforcement(
  state: OrbitalTeleportState,
  troopBatch: number,
  resources: { energy: number },
): TeleportArmyReinforcementResult {
  const safeState = sanitizeState(state);
  const safeEnergy = Math.floor(toSafeNonNegative(resources?.energy, 0));

  if (
    typeof troopBatch !== 'number' ||
    !Number.isFinite(troopBatch) ||
    troopBatch < ORBITAL_TELEPORT_CONFIG.minTroopBatch
  ) {
    return {
      success: false,
      updatedState: safeState,
      updatedEnergy: safeEnergy,
      troopsDeployed: 0,
      reasonFa: 'تعداد نیروهای اعزامی برای تلپورت نامعتبر است.',
      reasonEn: 'Invalid troop batch size for dimensional teleportation.',
    };
  }

  const troopsDeployed = Math.min(
    ORBITAL_TELEPORT_CONFIG.maxTroopBatch,
    Math.max(ORBITAL_TELEPORT_CONFIG.minTroopBatch, Math.floor(troopBatch)),
  );

  if (safeState.warpChargePercent < ORBITAL_TELEPORT_CONFIG.teleportWarpCostPercent) {
    return {
      success: false,
      updatedState: safeState,
      updatedEnergy: safeEnergy,
      troopsDeployed: 0,
      reasonFa: 'شارژ دروازه برای تلپورت نیروها کافی نیست (حداقل ۲۵٪ نیاز است).',
      reasonEn: 'Insufficient warp charge for troop teleportation (25% required).',
    };
  }

  if (safeEnergy < ORBITAL_TELEPORT_CONFIG.teleportEnergyCost) {
    return {
      success: false,
      updatedState: safeState,
      updatedEnergy: safeEnergy,
      troopsDeployed: 0,
      reasonFa: 'انرژی کافی برای تلپورت آنی نیروها وجود ندارد (۳۰ انرژی نیاز است).',
      reasonEn: 'Insufficient energy for instant troop teleportation (30 required).',
    };
  }

  const updatedState: OrbitalTeleportState = {
    ...safeState,
    warpChargePercent: Math.max(
      0,
      safeState.warpChargePercent - ORBITAL_TELEPORT_CONFIG.teleportWarpCostPercent,
    ),
    teleportedTroopsCount: safeState.teleportedTroopsCount + troopsDeployed,
  };

  return {
    success: true,
    updatedState,
    updatedEnergy: safeEnergy - ORBITAL_TELEPORT_CONFIG.teleportEnergyCost,
    troopsDeployed,
    reasonFa: `${troopsDeployed} نیروی تقویتی با موفقیت از طریق دروازه بُعدی تلپورت شد.`,
    reasonEn: `${troopsDeployed} reinforcement troops teleported successfully through the gate.`,
  };
}

/**
 * Simultaneously resolves Space (Orbital) and Ground combat deterministically
 * using `seed`. Winning the orbital theater grants +15% orbital bombardment
 * support to ground forces; losing orbital imposes -10% ground penalty.
 */
export function launchCombinedOrbitalAssault(
  state: OrbitalTeleportState,
  theaterId: WarTheaterId,
  forces: { orbitalPower: number; groundPower: number },
  currentYear: number,
  seed: number,
): CombinedOrbitalAssaultResult {
  const safeState = sanitizeState(state);
  const safeOrbitalPower = Math.max(
    1,
    toSafeNonNegative(forces?.orbitalPower, 1),
  );
  const safeGroundPower = Math.max(
    1,
    toSafeNonNegative(forces?.groundPower, 1),
  );
  const safeYear = Math.max(1, Math.floor(toSafeNonNegative(currentYear, 1)));
  const safeSeed = Math.floor(toSafeFinite(seed, 1));

  const targetTheater = safeState.theaters.find((t) => t.id === theaterId);
  if (!targetTheater) {
    return {
      success: false,
      orbitalVictory: false,
      groundVictory: false,
      fullVictory: false,
      updatedState: safeState,
      rewardGold: 0,
      rewardMaterials: 0,
      summaryFa: 'جبهه نبرد مورد نظر یافت نشد.',
      summaryEn: 'Target war theater not found.',
    };
  }

  if (targetTheater.controlled) {
    return {
      success: false,
      orbitalVictory: false,
      groundVictory: false,
      fullVictory: false,
      updatedState: safeState,
      rewardGold: 0,
      rewardMaterials: 0,
      summaryFa: `جبهه ${targetTheater.nameFa} پیش‌تر تحت کنترل کامل درآمده است.`,
      summaryEn: `${targetTheater.nameEn} is already under full control.`,
    };
  }

  if (safeState.warpChargePercent < targetTheater.warpChargeCost) {
    return {
      success: false,
      orbitalVictory: false,
      groundVictory: false,
      fullVictory: false,
      updatedState: safeState,
      rewardGold: 0,
      rewardMaterials: 0,
      summaryFa: `شارژ دروازه برای عملیات ${targetTheater.nameFa} کافی نیست (${targetTheater.warpChargeCost}٪ نیاز است).`,
      summaryEn: `Insufficient warp charge for ${targetTheater.nameEn} assault (${targetTheater.warpChargeCost}% required).`,
    };
  }

  const seededFactorA = 0.9 + seededUnitFloat(safeSeed, 17) * 0.2;
  const seededFactorB = 0.9 + seededUnitFloat(safeSeed, 53) * 0.2;

  const effectiveOrbital =
    safeOrbitalPower * (1 + safeState.gateLevel * 0.06) * seededFactorA;
  const orbitalVictory = effectiveOrbital >= targetTheater.orbitalDefense;

  const effectiveGround =
    (safeGroundPower + safeState.teleportedTroopsCount * 2) *
    (orbitalVictory ? 1.15 : 0.9) *
    seededFactorB;
  const groundVictory = effectiveGround >= targetTheater.groundDefense;

  const fullVictory = orbitalVictory && groundVictory;
  const partialVictory = orbitalVictory !== groundVictory;

  const rewardGold = fullVictory
    ? targetTheater.rewardGold
    : partialVictory
      ? Math.round(targetTheater.rewardGold * 0.3)
      : 0;
  const rewardMaterials = fullVictory
    ? targetTheater.rewardMaterials
    : partialVictory
      ? Math.round(targetTheater.rewardMaterials * 0.3)
      : 0;

  const nextTheaters = safeState.theaters.map((t) =>
    t.id === targetTheater.id
      ? { ...t, controlled: fullVictory ? true : t.controlled }
      : t,
  );

  const nextWarpCharge = Math.max(
    0,
    safeState.warpChargePercent - targetTheater.warpChargeCost,
  );

  const logEntry: CombinedOperationLog = {
    id: `op_${targetTheater.id}_${safeYear}_${Math.abs(safeSeed)}_${safeState.recentOps.length + 1}`,
    theaterNameFa: targetTheater.nameFa,
    theaterNameEn: targetTheater.nameEn,
    orbitalVictory,
    groundVictory,
    fullVictory,
    rewardGold,
    rewardMaterials,
    year: safeYear,
  };

  const updatedState: OrbitalTeleportState = {
    ...safeState,
    warpChargePercent: nextWarpCharge,
    operationsCompleted: safeState.operationsCompleted + (fullVictory ? 1 : 0),
    theaters: nextTheaters,
    recentOps: [logEntry, ...safeState.recentOps].slice(
      0,
      ORBITAL_TELEPORT_CONFIG.maxRecentOps,
    ),
  };

  const summaryFa = fullVictory
    ? `پیروزی کامل ترکیبی در ${targetTheater.nameFa}! هر دو جبهه فضایی و زمینی تصرف شدند.`
    : partialVictory
      ? `پیروزی نسبی در ${targetTheater.nameFa} (${orbitalVictory ? 'برتری مداری' : 'پیشروی زمینی'})؛ غنیمت جزئی بازیابی شد.`
      : `عملیات ترکیبی در ${targetTheater.nameFa} با شکست در هر دو جبهه متوقف شد.`;

  const summaryEn = fullVictory
    ? `Full combined victory at ${targetTheater.nameEn}! Both orbital and ground theaters secured.`
    : partialVictory
      ? `Partial victory at ${targetTheater.nameEn} (${orbitalVictory ? 'orbital superiority' : 'ground breakthrough'}); salvage recovered.`
      : `Combined assault on ${targetTheater.nameEn} repelled across both orbital and ground fronts.`;

  return {
    success: true,
    orbitalVictory,
    groundVictory,
    fullVictory,
    updatedState,
    rewardGold,
    rewardMaterials,
    summaryFa,
    summaryEn,
  };
}

/**
 * Evaluates current orbital command rank, readiness, and synergy bonus.
 */
export function evaluateOrbitalCommandSummary(
  state: OrbitalTeleportState,
): OrbitalCommandSummary {
  const safeState = sanitizeState(state);
  const controlledTheaters = safeState.theaters.filter((t) => t.controlled).length;
  const totalTheaters = safeState.theaters.length;
  const warpReady =
    safeState.warpChargePercent >= ORBITAL_TELEPORT_CONFIG.teleportWarpCostPercent;
  const synergyBonusPercent =
    safeState.gateLevel * 5 + controlledTheaters * 10;

  let rankFa = 'اپراتور دروازه';
  let rankEn = 'Gate Operator';

  if (controlledTheaters >= 3) {
    rankFa = 'فرمانده بُعدی مطلق';
    rankEn = 'Dimensional Grand Marshal';
  } else if (controlledTheaters >= 1 || safeState.operationsCompleted >= 1) {
    rankFa = 'استراتژیست مداری';
    rankEn = 'Orbital Strategist';
  }

  return {
    rankFa,
    rankEn,
    controlledTheaters,
    totalTheaters,
    warpReady,
    synergyBonusPercent,
  };
}

/**
 * Advances the Dimensional Gate by one yearly tick: recharges warp charge by
 * `15 + gateLevel * 3` (clamped <= 100) and computes deterministic tribute gold
 * from controlled theaters.
 */
export function advanceOrbitalGateTick(
  state: OrbitalTeleportState,
  seed: number,
): OrbitalGateTickResult {
  const safeState = sanitizeState(state);
  const safeSeed = Math.floor(toSafeFinite(seed, 1));

  const rechargeAmount = 15 + safeState.gateLevel * 3;
  const nextWarp = Math.min(100, safeState.warpChargePercent + rechargeAmount);

  const controlledTheaters = safeState.theaters.filter((t) => t.controlled).length;
  const seededBonus = Math.floor(seededUnitFloat(safeSeed, 71) * 16);
  const tributeGold =
    controlledTheaters * 25 + (controlledTheaters > 0 ? seededBonus : 0);

  const updatedState: OrbitalTeleportState = {
    ...safeState,
    warpChargePercent: nextWarp,
  };

  return {
    updatedState,
    tributeGold,
    summary: evaluateOrbitalCommandSummary(updatedState),
  };
}
