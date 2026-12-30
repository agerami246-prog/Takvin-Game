export type CityHubId = 'plaza' | 'market' | 'hunter_guild' | 'hotel' | 'home';

export type CityAgentRole = 'citizen' | 'merchant' | 'hunter';

export interface RoutineWaypointTarget {
  x: number;
  z: number;
  hub: CityHubId;
}

const CITIZEN_TUNIC_HEXES: readonly string[] = [
  '#b57b52',
  '#c89b6e',
  '#2f7f7a',
  '#3f938a',
  '#9c6644',
  '#5c8a7a',
];

const MERCHANT_TUNIC_HEXES: readonly string[] = [
  '#d4a017',
  '#e09f3e',
  '#c98a1c',
  '#b87d14',
  '#e6b44c',
];

const HUNTER_TUNIC_HEXES: readonly string[] = [
  '#4a5568',
  '#9b2c2c',
  '#3b4a5a',
  '#7f1d1d',
  '#5a6678',
  '#b0303b',
];

const AFTERNOON_HUBS: readonly CityHubId[] = ['market', 'hunter_guild', 'hotel'];

const MORNING_START = 0.22;
const AFTERNOON_START = 0.52;
const EVENING_START = 0.76;
const TWO_PI = Math.PI * 2;
const DEFAULT_SETTLEMENT_RADIUS = 24;

function normalizeIndex(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.abs(Math.trunc(value));
}

function normalizeDayProgress(dayProgress01: number): number {
  if (!Number.isFinite(dayProgress01)) return 0.35;
  const wrapped = dayProgress01 % 1;
  return wrapped < 0 ? wrapped + 1 : wrapped;
}

function deterministicUnit01(seed: number): number {
  const n = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  const frac = n - Math.floor(n);
  return Number.isFinite(frac) ? frac : 0.5;
}

/**
 * Deterministically assigns agent roles (~60% citizens, ~22% merchants, ~18% hunters).
 */
export function getAgentRoleForIndex(agentIndex: number): CityAgentRole {
  const idx = normalizeIndex(agentIndex);
  const bucket = (idx * 73 + 17) % 100;
  if (bucket < 60) return 'citizen';
  if (bucket < 82) return 'merchant';
  return 'hunter';
}

/**
 * Returns a deterministic tunic/cloak hex color based on agent role and seed index.
 */
export function getAgentRoleTunicHex(role: CityAgentRole, seedIndex: number): string {
  const idx = normalizeIndex(seedIndex);
  if (role === 'merchant') {
    return MERCHANT_TUNIC_HEXES[idx % MERCHANT_TUNIC_HEXES.length];
  }
  if (role === 'hunter') {
    return HUNTER_TUNIC_HEXES[idx % HUNTER_TUNIC_HEXES.length];
  }
  return CITIZEN_TUNIC_HEXES[idx % CITIZEN_TUNIC_HEXES.length];
}

function resolveHubForRoutine(
  idx: number,
  role: CityAgentRole,
  dayT: number,
): CityHubId {
  // Morning: citizens & merchants -> market/plaza; hunters -> hunter_guild
  if (dayT >= MORNING_START && dayT < AFTERNOON_START) {
    if (role === 'hunter') return 'hunter_guild';
    if (role === 'merchant') {
      return (idx % 5) === 0 ? 'plaza' : 'market';
    }
    const morningSlot = Math.floor((dayT - MORNING_START) * 6);
    return ((idx + morningSlot) % 3) === 0 ? 'plaza' : 'market';
  }

  // Afternoon: lively circulation between market, hunter_guild, and hotel
  if (dayT >= AFTERNOON_START && dayT < EVENING_START) {
    const afternoonSlot = Math.floor((dayT - AFTERNOON_START) * 8);
    const roleOffset = role === 'hunter' ? 1 : role === 'merchant' ? 2 : 0;
    return AFTERNOON_HUBS[(idx + afternoonSlot + roleOffset) % AFTERNOON_HUBS.length];
  }

  // Evening / Night: hunters & merchants -> hotel; citizens -> home/plaza
  if (role === 'hunter' || role === 'merchant') {
    return 'hotel';
  }
  return (idx % 4) === 0 ? 'plaza' : 'home';
}

/**
 * Computes a deterministic district waypoint directly into `outTarget` with zero heap allocations.
 */
export function computeRoutineWaypoint(
  agentIndex: number,
  role: CityAgentRole,
  dayProgress01: number,
  settlementRadius: number,
  outTarget: RoutineWaypointTarget,
): RoutineWaypointTarget {
  const idx = normalizeIndex(agentIndex);
  const dayT = normalizeDayProgress(dayProgress01);
  const radius =
    Number.isFinite(settlementRadius) && settlementRadius > 0
      ? settlementRadius
      : DEFAULT_SETTLEMENT_RADIUS;

  const hub = resolveHubForRoutine(idx, role, dayT);

  const angleSeed = deterministicUnit01(idx * 3.17 + 1.1);
  const radialSeed = deterministicUnit01(idx * 7.31 + 4.7);
  const phaseAngle = angleSeed * TWO_PI + Math.floor(dayT * 12) * 0.45;

  let x = 0;
  let z = 0;

  if (hub === 'home') {
    const homeAngle = ((idx * 2.399963229728653) % TWO_PI) + angleSeed * 0.25;
    const homeRadius = radius * (0.76 + radialSeed * 0.18);
    x = Math.cos(homeAngle) * homeRadius;
    z = Math.sin(homeAngle) * homeRadius;
  } else {
    let baseX = 0;
    let baseZ = 0;
    let spread = radius * 0.14;

    if (hub === 'market') {
      baseX = radius * 0.44;
      baseZ = radius * 0.24;
      spread = radius * 0.16;
    } else if (hub === 'hunter_guild') {
      baseX = -radius * 0.46;
      baseZ = -radius * 0.32;
      spread = radius * 0.15;
    } else if (hub === 'hotel') {
      baseX = -radius * 0.42;
      baseZ = radius * 0.34;
      spread = radius * 0.15;
    } else {
      // plaza
      baseX = 0;
      baseZ = 0;
      spread = radius * 0.18;
    }

    const offsetR = spread * (0.25 + radialSeed * 0.75);
    x = baseX + Math.cos(phaseAngle) * offsetR;
    z = baseZ + Math.sin(phaseAngle) * offsetR;
  }

  outTarget.x = Number.isFinite(x) ? x : 0;
  outTarget.z = Number.isFinite(z) ? z : 0;
  outTarget.hub = hub;
  return outTarget;
}

/**
 * Returns a concise 1-line Persian city mood label for the current time of day.
 */
export function getCityRoutineStatusFa(dayProgress01: number): string {
  const dayT = normalizeDayProgress(dayProgress01);
  if (dayT >= MORNING_START && dayT < AFTERNOON_START) {
    return 'صبح پرجنب‌وجوش؛ رونق بازار و تجمع شکارچیان در انجمن';
  }
  if (dayT >= AFTERNOON_START && dayT < EVENING_START) {
    return 'بعدازظهر پویا؛ رفت‌وآمد مردم میان بازار، انجمن و هتل';
  }
  return 'شامگاه آرام؛ دورهمی تاجران در هتل و بازگشت مردم به خانه';
}
