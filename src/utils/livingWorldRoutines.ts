import type { GraphicsQuality } from './graphicsProfile';

export interface RoutineVec3 {
  x: number;
  y: number;
  z: number;
}

export type CitizenRoutineState =
  | 'home'
  | 'commute_work'
  | 'working'
  | 'market_social'
  | 'commute_home';

export type CitizenRoutineRole =
  | 'farmer'
  | 'fisher'
  | 'miner'
  | 'craftsman'
  | 'blacksmith'
  | 'baker'
  | 'scholar'
  | 'child_student'
  | 'hunter_guild'
  | 'soldier'
  | 'citizen';

export type CitizenRoutineActivityMode =
  | 'idle'
  | 'walk'
  | 'patrol'
  | 'work'
  | 'sleep'
  | 'carry'
  | 'hunt';

export interface CitizenRoutineAnchors {
  home: RoutineVec3;
  market: RoutineVec3;
  /** Optional specialized craft & education anchors resolved automatically by role. */
  forge?: RoutineVec3;
  bakery?: RoutineVec3;
  school?: RoutineVec3;
  university?: RoutineVec3;
  plaza?: RoutineVec3;
  workByRole?: Partial<Record<CitizenRoutineRole, RoutineVec3>>;
  workFallback?: RoutineVec3;
}

export interface CitizenRoutineAgentState {
  id: string;
  role: CitizenRoutineRole;
  state: CitizenRoutineState;
  stateElapsed: number;
  stateDuration: number;
  position: RoutineVec3;
  velocity: RoutineVec3;
  target: RoutineVec3;
  facingYaw: number;
  speed: number;
  phase: number;
  actionProgress: number;
}

export interface CitizenRoutineStepContext {
  dt: number;
  elapsed?: number;
  timeOfDay?: number;
  arrivalThreshold?: number;
  turnRate?: number;
  /** Optional planar radial clamp around origin or anchor center. */
  boundsRadius?: number;
  boundsMinRadius?: number;
  boundsCenter?: { x: number; z: number };
  /** Optional spherical clamp radius (when placing agents directly on a sphere). */
  surfaceMode?: 'planar' | 'spherical';
  planetRadius?: number;
  /** Optional terrain height sampler for planar mode. */
  sampleGroundY?: (x: number, z: number) => number;
}

export interface CitizenAnimationPose {
  bobY: number;
  leanX: number;
  swayZ: number;
  actionTwist: number;
  activityMode: CitizenRoutineActivityMode;
}

export type WildlifeRoutineState =
  | 'roaming'
  | 'foraging'
  | 'hunting'
  | 'fleeing'
  | 'resting';

export type WildlifeRoutineDiet = 'herbivore' | 'carnivore' | 'omnivore';

export interface WildlifeRoutineAgentState {
  id: string;
  diet: WildlifeRoutineDiet;
  state: WildlifeRoutineState;
  stateElapsed: number;
  stateDuration: number;
  position: RoutineVec3;
  velocity: RoutineVec3;
  waypoint: RoutineVec3;
  home: RoutineVec3;
  roamRadius: number;
  facingYaw: number;
  baseSpeed: number;
  hunger: number;
  energy: number;
  phase: number;
}

export interface WildlifeRoutineStepContext {
  dt: number;
  elapsed?: number;
  isNight?: boolean;
  nearestThreatPos?: RoutineVec3 | null;
  nearestPreyPos?: RoutineVec3 | null;
  threatDetectRadius?: number;
  preyDetectRadius?: number;
  turnRate?: number;
  surfaceMode?: 'planar' | 'spherical';
  planetRadius?: number;
  worldLimit?: number;
  sampleGroundY?: (x: number, z: number) => number;
  minGroundY?: number;
}

export interface LivingWorldAgentCaps {
  maxVillageCitizens: number;
  maxVillageSoldiers: number;
  maxWildlife: number;
  maxSpotlightCitizens: number;
}

const MAX_SAFE_DT = 0.1;
const TWO_PI = Math.PI * 2;

const CITIZEN_STATE_ORDER: readonly CitizenRoutineState[] = [
  'home',
  'commute_work',
  'working',
  'market_social',
  'commute_home',
];

const CITIZEN_STATE_BASE_DURATIONS: Readonly<Record<CitizenRoutineState, number>> = {
  home: 4.5,
  commute_work: 14.0,
  working: 7.5,
  market_social: 6.0,
  commute_home: 14.0,
};

const ROLE_WORK_OFFSETS: Readonly<Record<CitizenRoutineRole, { x: number; z: number }>> = {
  farmer: { x: 4.2, z: -2.4 },
  fisher: { x: 3.6, z: 3.4 },
  miner: { x: -4.4, z: -2.6 },
  craftsman: { x: -3.2, z: 2.2 },
  blacksmith: { x: -4.6, z: 3.5 },
  baker: { x: 4.4, z: -3.4 },
  scholar: { x: -4.6, z: -3.6 },
  child_student: { x: -1.9, z: -5.2 },
  hunter_guild: { x: 0.4, z: -5.2 },
  soldier: { x: 4.0, z: 2.8 },
  citizen: { x: 2.8, z: -2.2 },
};

export const CITIZEN_ROLE_LABELS_FA: Readonly<Record<CitizenRoutineRole, string>> = {
  farmer: 'کشاورز',
  fisher: 'صیاد و ماهیگیر',
  miner: 'معدن‌چی',
  craftsman: 'صنعتگر کارگاه',
  blacksmith: 'آهنگر',
  baker: 'نانوا',
  scholar: 'استاد و دانش‌پژوه',
  child_student: 'کودک و دانش‌آموز',
  hunter_guild: 'شکارچی صنف',
  soldier: 'سرباز نگهبان دهکده',
  citizen: 'شهروند دهکده',
};

export const CITIZEN_ROUTINE_STATUS_FA: Readonly<Record<CitizenRoutineState, string>> = {
  home: 'در حال استراحت در خانه',
  commute_work: 'در مسیر رفتن به محل کار',
  working: 'مشغول فعالیت و کار روزانه',
  market_social: 'در حال گفت‌وگو و دادوستد در بازار',
  commute_home: 'در حال بازگشت به خانه',
};

export function formatCitizenRoutineStatusFa(
  state: CitizenRoutineState,
  role: CitizenRoutineRole,
): string {
  if (role === 'child_student') {
    if (state === 'commute_work') return 'در مسیر رفتن به مدرسه';
    if (state === 'working') return 'در حال یادگیری در مدرسه';
    if (state === 'market_social') return 'در حال بازی در میدان شهر';
  } else if (role === 'scholar') {
    if (state === 'commute_work') return 'در مسیر رفتن به دانشگاه';
    if (state === 'working') return 'در حال تدریس و پژوهش در دانشگاه';
  } else if (role === 'blacksmith') {
    if (state === 'commute_work') return 'در مسیر رفتن به آهنگری';
    if (state === 'working') return 'در حال آهنگری کنار کوره و سندان';
  } else if (role === 'baker') {
    if (state === 'commute_work') return 'در مسیر رفتن به نانوایی';
    if (state === 'working') return 'در حال پخت نان تازه در نانوایی';
  }
  return CITIZEN_ROUTINE_STATUS_FA[state];
}

export const SPOTLIGHT_CITIZEN_ROLES: readonly CitizenRoutineRole[] = [
  'blacksmith',
  'baker',
  'child_student',
  'scholar',
  'hunter_guild',
  'farmer',
  'child_student',
  'fisher',
  'miner',
  'craftsman',
];

export function getLivingWorldAgentCaps(
  graphicsQuality: GraphicsQuality | 'high' | 'medium' | 'low' = 'high',
): LivingWorldAgentCaps {
  if (graphicsQuality === 'low') {
    return {
      maxVillageCitizens: 6,
      maxVillageSoldiers: 4,
      maxWildlife: 44,
      maxSpotlightCitizens: 4,
    };
  }
  if (graphicsQuality === 'medium') {
    return {
      maxVillageCitizens: 12,
      maxVillageSoldiers: 8,
      maxWildlife: 80,
      maxSpotlightCitizens: 8,
    };
  }
  return {
    maxVillageCitizens: 18,
    maxVillageSoldiers: 12,
    maxWildlife: 120,
    maxSpotlightCitizens: 12,
  };
}

function safeFinite(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return value < min ? min : value > max ? max : value;
}

function sanitizeDt(dt: number): number {
  if (!Number.isFinite(dt) || dt <= 0) return 0;
  return dt > MAX_SAFE_DT ? MAX_SAFE_DT : dt;
}

export function hashRoutineSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 100000;
}

export function deterministicUnitRandom(seed: number): number {
  const s = safeFinite(seed, 1);
  const x = Math.sin(s * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export function normalizeAngleDelta(fromYaw: number, toYaw: number): number {
  const f = safeFinite(fromYaw, 0);
  const t = safeFinite(toYaw, 0);
  return Math.atan2(Math.sin(t - f), Math.cos(t - f));
}

export function dampAngle(
  currentYaw: number,
  targetYaw: number,
  lambda: number,
  dt: number,
): number {
  const safeDt = sanitizeDt(dt);
  const cur = safeFinite(currentYaw, 0);
  if (safeDt === 0) return cur;
  const delta = normalizeAngleDelta(cur, targetYaw);
  const factor = 1 - Math.exp(-Math.max(0.1, safeFinite(lambda, 6)) * safeDt);
  const next = cur + delta * factor;
  return Math.atan2(Math.sin(next), Math.cos(next));
}

export function computeFacingYaw(vx: number, vz: number, fallbackYaw = 0): number {
  const svx = safeFinite(vx, 0);
  const svz = safeFinite(vz, 0);
  if (svx * svx + svz * svz < 1e-6) {
    return safeFinite(fallbackYaw, 0);
  }
  return Math.atan2(svx, svz);
}

export function normalizeCitizenRole(role?: string): CitizenRoutineRole {
  const text = (role ?? '').trim().toLowerCase();
  if (!text) return 'citizen';
  if (
    text.includes('child') ||
    text.includes('student') ||
    text.includes('pupil') ||
    text.includes('kid') ||
    text.includes('کودک') ||
    text.includes('بچه') ||
    text.includes('دانش‌آموز') ||
    text.includes('دانش آموز') ||
    text.includes('شاگرد')
  ) {
    return 'child_student';
  }
  if (
    text.includes('scholar') ||
    text.includes('teacher') ||
    text.includes('professor') ||
    text.includes('academy') ||
    text.includes('university') ||
    text.includes('استاد') ||
    text.includes('معلم') ||
    text.includes('دانشمند') ||
    text.includes('دانش‌پژوه') ||
    text.includes('پژوهشگر')
  ) {
    return 'scholar';
  }
  if (
    text.includes('blacksmith') ||
    text.includes('forge') ||
    text.includes('smith') ||
    text.includes('آهنگر')
  ) {
    return 'blacksmith';
  }
  if (
    text.includes('baker') ||
    text.includes('bakery') ||
    text.includes('نانوا') ||
    text.includes('خباز')
  ) {
    return 'baker';
  }
  if (
    text.includes('farmer') ||
    text.includes('farm') ||
    text.includes('کشاورز') ||
    text.includes('مزرعه')
  ) {
    return 'farmer';
  }
  if (
    text.includes('fisher') ||
    text.includes('fish') ||
    text.includes('صیاد') ||
    text.includes('ماهیگیر')
  ) {
    return 'fisher';
  }
  if (
    text.includes('miner') ||
    text.includes('mine') ||
    text.includes('معدن') ||
    text.includes('کارگر')
  ) {
    return 'miner';
  }
  if (
    text.includes('craft') ||
    text.includes('artisan') ||
    text.includes('صنعتگر')
  ) {
    return 'craftsman';
  }
  if (
    text.includes('hunter') ||
    text.includes('guild') ||
    text.includes('scout') ||
    text.includes('شکارچی') ||
    text.includes('دیده')
  ) {
    return 'hunter_guild';
  }
  if (
    text.includes('soldier') ||
    text.includes('guard') ||
    text.includes('warrior') ||
    text.includes('سرباز') ||
    text.includes('نگهبان')
  ) {
    return 'soldier';
  }
  return 'citizen';
}

export function resolveCitizenRoleTarget(
  role: CitizenRoutineRole,
  anchors: CitizenRoutineAnchors,
  seed = 0,
): RoutineVec3 {
  const explicit = anchors.workByRole?.[role];
  if (explicit) {
    return {
      x: safeFinite(explicit.x, 0),
      y: safeFinite(explicit.y, 0),
      z: safeFinite(explicit.z, 0),
    };
  }
  if (role === 'blacksmith' && anchors.forge) {
    return {
      x: safeFinite(anchors.forge.x, 0),
      y: safeFinite(anchors.forge.y, 0),
      z: safeFinite(anchors.forge.z, 0),
    };
  }
  if (role === 'baker' && anchors.bakery) {
    return {
      x: safeFinite(anchors.bakery.x, 0),
      y: safeFinite(anchors.bakery.y, 0),
      z: safeFinite(anchors.bakery.z, 0),
    };
  }
  if (role === 'child_student') {
    const eduAnchor =
      anchors.school && anchors.university
        ? seed % 3 === 0
          ? anchors.university
          : anchors.school
        : (anchors.school ?? anchors.university);
    if (eduAnchor) {
      return {
        x: safeFinite(eduAnchor.x, 0),
        y: safeFinite(eduAnchor.y, 0),
        z: safeFinite(eduAnchor.z, 0),
      };
    }
  }
  if (role === 'scholar') {
    const acadAnchor = anchors.university ?? anchors.school;
    if (acadAnchor) {
      return {
        x: safeFinite(acadAnchor.x, 0),
        y: safeFinite(acadAnchor.y, 0),
        z: safeFinite(acadAnchor.z, 0),
      };
    }
  }
  if (anchors.workFallback) {
    return {
      x: safeFinite(anchors.workFallback.x, 0),
      y: safeFinite(anchors.workFallback.y, 0),
      z: safeFinite(anchors.workFallback.z, 0),
    };
  }
  const baseOffset = ROLE_WORK_OFFSETS[role] ?? ROLE_WORK_OFFSETS.citizen;
  const jitter = (deterministicUnitRandom(seed + 13) - 0.5) * 0.8;
  return {
    x: safeFinite(anchors.market.x, 0) + baseOffset.x + jitter,
    y: safeFinite(anchors.market.y, 0),
    z: safeFinite(anchors.market.z, 0) + baseOffset.z - jitter * 0.6,
  };
}

function assignTargetForCitizenState(
  outTarget: RoutineVec3,
  state: CitizenRoutineState,
  role: CitizenRoutineRole,
  anchors: CitizenRoutineAnchors,
  seed: number,
): void {
  if (state === 'home' || state === 'commute_home') {
    outTarget.x = safeFinite(anchors.home.x, 0);
    outTarget.y = safeFinite(anchors.home.y, 0);
    outTarget.z = safeFinite(anchors.home.z, 0);
    return;
  }
  if (state === 'commute_work' || state === 'working') {
    const work = resolveCitizenRoleTarget(role, anchors, seed);
    outTarget.x = work.x;
    outTarget.y = work.y;
    outTarget.z = work.z;
    return;
  }
  // market_social (plaza/play for children & students)
  const socialCenter = role === 'child_student' && anchors.plaza ? anchors.plaza : anchors.market;
  const angle = deterministicUnitRandom(seed + 41) * TWO_PI;
  const socialSpread = role === 'child_student' ? 0.95 : 0.65;
  outTarget.x = safeFinite(socialCenter.x, 0) + Math.cos(angle) * socialSpread;
  outTarget.y = safeFinite(socialCenter.y, 0);
  outTarget.z = safeFinite(socialCenter.z, 0) + Math.sin(angle) * socialSpread;
}

function computeCitizenStateDuration(state: CitizenRoutineState, seed: number): number {
  const base = CITIZEN_STATE_BASE_DURATIONS[state];
  const variance = 0.78 + deterministicUnitRandom(seed * 1.37 + base) * 0.44;
  return base * variance;
}

export function getNextCitizenRoutineState(
  current: CitizenRoutineState,
  isNight = false,
  role: CitizenRoutineRole = 'citizen',
): CitizenRoutineState {
  if (isNight && role !== 'soldier' && role !== 'hunter_guild') {
    if (current === 'home') return 'home';
    return 'commute_home';
  }
  const idx = CITIZEN_STATE_ORDER.indexOf(current);
  if (idx < 0) return 'home';
  return CITIZEN_STATE_ORDER[(idx + 1) % CITIZEN_STATE_ORDER.length];
}

export function createCitizenRoutineState(params: {
  id: string;
  role?: string | CitizenRoutineRole;
  anchors: CitizenRoutineAnchors;
  initialState?: CitizenRoutineState;
  speed?: number;
  phase?: number;
}): CitizenRoutineAgentState {
  const role = normalizeCitizenRole(params.role);
  const seed = hashRoutineSeed(`${params.id}_${role}`);
  const state: CitizenRoutineState =
    params.initialState ?? CITIZEN_STATE_ORDER[seed % CITIZEN_STATE_ORDER.length];
  const target: RoutineVec3 = { x: 0, y: 0, z: 0 };
  assignTargetForCitizenState(target, state, role, params.anchors, seed);

  const startPos: RoutineVec3 =
    state === 'home'
      ? {
          x: safeFinite(params.anchors.home.x, 0),
          y: safeFinite(params.anchors.home.y, 0),
          z: safeFinite(params.anchors.home.z, 0),
        }
      : state === 'working'
        ? { x: target.x, y: target.y, z: target.z }
        : {
            x: (safeFinite(params.anchors.home.x, 0) + target.x) * 0.5,
            y: (safeFinite(params.anchors.home.y, 0) + target.y) * 0.5,
            z: (safeFinite(params.anchors.home.z, 0) + target.z) * 0.5,
          };

  const baseRoleSpeed =
    role === 'child_student'
      ? 0.84
      : role === 'hunter_guild' || role === 'soldier'
        ? 0.78
        : role === 'fisher' || role === 'miner'
          ? 0.62
          : role === 'scholar'
            ? 0.52
            : 0.56;

  return {
    id: params.id,
    role,
    state,
    stateElapsed: deterministicUnitRandom(seed + 7) * 1.2,
    stateDuration: computeCitizenStateDuration(state, seed),
    position: startPos,
    velocity: { x: 0, y: 0, z: 0 },
    target,
    facingYaw: computeFacingYaw(target.x - startPos.x, target.z - startPos.z, 0),
    speed: Math.max(0.15, safeFinite(params.speed ?? baseRoleSpeed, baseRoleSpeed)),
    phase: safeFinite(params.phase ?? deterministicUnitRandom(seed + 29) * TWO_PI, 0),
    actionProgress: 0,
  };
}

function projectOntoSphereInPlace(pos: RoutineVec3, vel: RoutineVec3, radius: number): void {
  const safeR = Math.max(0.1, safeFinite(radius, 10));
  let len = Math.hypot(pos.x, pos.y, pos.z);
  if (!Number.isFinite(len) || len < 1e-5) {
    pos.x = 0;
    pos.y = safeR;
    pos.z = 0;
    len = safeR;
  }
  const nx = pos.x / len;
  const ny = pos.y / len;
  const nz = pos.z / len;
  pos.x = nx * safeR;
  pos.y = ny * safeR;
  pos.z = nz * safeR;

  // Project velocity onto tangent plane of the sphere
  const radialDot = vel.x * nx + vel.y * ny + vel.z * nz;
  vel.x = safeFinite(vel.x - radialDot * nx, 0);
  vel.y = safeFinite(vel.y - radialDot * ny, 0);
  vel.z = safeFinite(vel.z - radialDot * nz, 0);
}

function clampPlanarPositionInPlace(
  pos: RoutineVec3,
  boundsRadius?: number,
  boundsMinRadius?: number,
  boundsCenter?: { x: number; z: number },
  sampleGroundY?: (x: number, z: number) => number,
): void {
  pos.x = safeFinite(pos.x, 0);
  pos.y = safeFinite(pos.y, 0);
  pos.z = safeFinite(pos.z, 0);

  const cx = safeFinite(boundsCenter?.x ?? 0, 0);
  const cz = safeFinite(boundsCenter?.z ?? 0, 0);
  const dx = pos.x - cx;
  const dz = pos.z - cz;
  const dist = Math.hypot(dx, dz);

  if (boundsRadius !== undefined && Number.isFinite(boundsRadius) && boundsRadius > 0 && dist > boundsRadius) {
    const scale = boundsRadius / dist;
    pos.x = cx + dx * scale;
    pos.z = cz + dz * scale;
  } else if (
    boundsMinRadius !== undefined &&
    Number.isFinite(boundsMinRadius) &&
    boundsMinRadius > 0 &&
    dist < boundsMinRadius
  ) {
    if (dist > 1e-5) {
      const scale = boundsMinRadius / dist;
      pos.x = cx + dx * scale;
      pos.z = cz + dz * scale;
    } else {
      pos.x = cx + boundsMinRadius;
      pos.z = cz;
    }
  }

  if (sampleGroundY) {
    const sampledY = sampleGroundY(pos.x, pos.z);
    if (Number.isFinite(sampledY)) {
      pos.y = sampledY;
    }
  }
}

/**
 * Zero-allocation in-place Citizen Daily Routine state machine step (safe for `useFrame`).
 */
export function stepCitizenRoutineInPlace(
  agent: CitizenRoutineAgentState,
  anchors: CitizenRoutineAnchors,
  ctx: CitizenRoutineStepContext,
): CitizenRoutineAgentState {
  const dt = sanitizeDt(ctx.dt);
  const seed = hashRoutineSeed(`${agent.id}_${agent.role}`);
  const arrivalThreshold = Math.max(0.08, safeFinite(ctx.arrivalThreshold ?? 0.32, 0.32));
  const turnRate = Math.max(1, safeFinite(ctx.turnRate ?? 7.5, 7.5));
  const isNight =
    ctx.timeOfDay !== undefined &&
    Number.isFinite(ctx.timeOfDay) &&
    (ctx.timeOfDay >= 21 || ctx.timeOfDay < 5);

  // Sanitize any corrupted external values
  agent.position.x = safeFinite(agent.position.x, anchors.home.x);
  agent.position.y = safeFinite(agent.position.y, anchors.home.y);
  agent.position.z = safeFinite(agent.position.z, anchors.home.z);
  agent.velocity.x = safeFinite(agent.velocity.x, 0);
  agent.velocity.y = safeFinite(agent.velocity.y, 0);
  agent.velocity.z = safeFinite(agent.velocity.z, 0);
  agent.facingYaw = safeFinite(agent.facingYaw, 0);

  if (dt === 0) {
    return agent;
  }

  agent.stateElapsed += dt;

  // Night transition guard: send non-guard citizens home smoothly
  if (
    isNight &&
    agent.role !== 'soldier' &&
    agent.role !== 'hunter_guild' &&
    agent.state !== 'home' &&
    agent.state !== 'commute_home'
  ) {
    agent.state = 'commute_home';
    agent.stateElapsed = 0;
    agent.stateDuration = computeCitizenStateDuration('commute_home', seed + 3);
    assignTargetForCitizenState(agent.target, 'commute_home', agent.role, anchors, seed);
  }

  const dx = safeFinite(agent.target.x, 0) - agent.position.x;
  const dy = safeFinite(agent.target.y, 0) - agent.position.y;
  const dz = safeFinite(agent.target.z, 0) - agent.position.z;
  const dist2D = Math.hypot(dx, dz);
  const isSpherical = ctx.surfaceMode === 'spherical' && (ctx.planetRadius ?? 0) > 0;
  const distToTarget = isSpherical ? Math.hypot(dx, dy, dz) : dist2D;

  const isCommute = agent.state === 'commute_work' || agent.state === 'commute_home';
  const needsWalkToMarket = agent.state === 'market_social' && distToTarget > arrivalThreshold;

  if (isCommute || needsWalkToMarket) {
    const speedMult = agent.state === 'commute_home' ? 1.08 : 1.0;
    const moveSpeed = Math.max(0.15, safeFinite(agent.speed, 0.6)) * speedMult;

    if (distToTarget > arrivalThreshold) {
      const stepDist = Math.min(distToTarget, moveSpeed * dt);
      const invDist = 1 / Math.max(1e-5, distToTarget);
      const dirX = dx * invDist;
      const dirY = isSpherical ? dy * invDist : 0;
      const dirZ = dz * invDist;

      agent.velocity.x = dirX * moveSpeed;
      agent.velocity.y = dirY * moveSpeed;
      agent.velocity.z = dirZ * moveSpeed;

      agent.position.x += dirX * stepDist;
      agent.position.y += dirY * stepDist;
      agent.position.z += dirZ * stepDist;

      const desiredYaw = computeFacingYaw(agent.velocity.x, agent.velocity.z, agent.facingYaw);
      agent.facingYaw = dampAngle(agent.facingYaw, desiredYaw, turnRate, dt);
      agent.actionProgress = clamp(agent.actionProgress + dt * 1.4, 0, 1);
    } else {
      agent.velocity.x = 0;
      agent.velocity.y = 0;
      agent.velocity.z = 0;
      if (isCommute) {
        const nextState = getNextCitizenRoutineState(agent.state, isNight, agent.role);
        agent.state = nextState;
        agent.stateElapsed = 0;
        agent.stateDuration = computeCitizenStateDuration(nextState, seed + Math.floor(ctx.elapsed ?? 0));
        assignTargetForCitizenState(agent.target, nextState, agent.role, anchors, seed);
      }
    }

    // Commute failsafe timeout so citizens never stall indefinitely on rough terrain
    if (isCommute && agent.stateElapsed >= agent.stateDuration) {
      const nextState = getNextCitizenRoutineState(agent.state, isNight, agent.role);
      agent.state = nextState;
      agent.stateElapsed = 0;
      agent.stateDuration = computeCitizenStateDuration(nextState, seed + 17);
      assignTargetForCitizenState(agent.target, nextState, agent.role, anchors, seed);
    }
  } else {
    // Stationary/local-action phases: 'home', 'working', 'market_social' (arrived)
    const decay = Math.exp(-6.5 * dt);
    agent.velocity.x *= decay;
    agent.velocity.y *= decay;
    agent.velocity.z *= decay;

    if (agent.state === 'working') {
      // Subtle role-based facing toward work focus (no spinning in place)
      const workLookAngle =
        Math.atan2(
          safeFinite(anchors.market.x, 0) - agent.position.x,
          safeFinite(anchors.market.z, 0) - agent.position.z,
        ) + Math.sin(agent.stateElapsed * 1.1 + agent.phase) * 0.25;
      agent.facingYaw = dampAngle(agent.facingYaw, workLookAngle, turnRate * 0.5, dt);
      agent.actionProgress = (agent.stateElapsed % 1.4) / 1.4;
    } else if (agent.state === 'market_social') {
      const marketLook = Math.atan2(
        safeFinite(anchors.market.x, 0) - agent.position.x,
        safeFinite(anchors.market.z, 0) - agent.position.z,
      );
      agent.facingYaw = dampAngle(agent.facingYaw, marketLook, turnRate * 0.45, dt);
      agent.actionProgress = 0.35;
    } else {
      agent.actionProgress = 0;
    }

    if (agent.stateElapsed >= agent.stateDuration) {
      const nextState = getNextCitizenRoutineState(agent.state, isNight, agent.role);
      agent.state = nextState;
      agent.stateElapsed = 0;
      agent.stateDuration = computeCitizenStateDuration(nextState, seed + Math.floor(ctx.elapsed ?? 0) + 5);
      assignTargetForCitizenState(agent.target, nextState, agent.role, anchors, seed);
    }
  }

  if (isSpherical && ctx.planetRadius !== undefined) {
    projectOntoSphereInPlace(agent.position, agent.velocity, ctx.planetRadius);
  } else {
    clampPlanarPositionInPlace(
      agent.position,
      ctx.boundsRadius,
      ctx.boundsMinRadius,
      ctx.boundsCenter,
      ctx.sampleGroundY,
    );
  }

  return agent;
}

/**
 * Pure immutable Citizen Daily Routine transition helper (ideal for unit tests & functional usage).
 */
export function stepCitizenRoutine(
  agent: CitizenRoutineAgentState,
  anchors: CitizenRoutineAnchors,
  ctx: CitizenRoutineStepContext,
): CitizenRoutineAgentState {
  const clone: CitizenRoutineAgentState = {
    ...agent,
    position: { ...agent.position },
    velocity: { ...agent.velocity },
    target: { ...agent.target },
  };
  return stepCitizenRoutineInPlace(clone, anchors, ctx);
}

/**
 * Computes lightweight procedural bobbing & role-aware work-action pose for `RaceAvatar3D`.
 */
export function computeCitizenAnimationPose(
  state: CitizenRoutineState,
  role: CitizenRoutineRole,
  elapsed: number,
  phase: number,
  scale = 1,
  prefersReducedMotion = false,
): CitizenAnimationPose {
  const safeScale = Math.max(0.05, safeFinite(scale, 1));
  const t = safeFinite(elapsed, 0) + safeFinite(phase, 0);

  if (prefersReducedMotion) {
    return {
      bobY: 0,
      leanX: 0,
      swayZ: 0,
      actionTwist: 0,
      activityMode: state === 'home' ? 'idle' : state === 'working' ? 'work' : 'walk',
    };
  }

  if (state === 'commute_work' || state === 'commute_home') {
    const strideFreq =
      role === 'child_student'
        ? 9.4
        : role === 'hunter_guild' || role === 'soldier'
          ? 7.6
          : role === 'scholar'
            ? 5.6
            : 6.4;
    const step = Math.sin(t * strideFreq);
    const bobAmp = role === 'child_student' ? 0.056 : 0.042;
    return {
      bobY: Math.abs(step) * bobAmp * safeScale,
      leanX: role === 'child_student' ? 0.095 : 0.075,
      swayZ: step * (role === 'child_student' ? 0.064 : 0.048),
      actionTwist: step * (role === 'child_student' ? 0.07 : 0.055),
      activityMode:
        role === 'hunter_guild'
          ? 'hunt'
          : role === 'soldier'
            ? 'patrol'
            : state === 'commute_home' && (role === 'farmer' || role === 'miner')
              ? 'carry'
              : 'walk',
    };
  }

  if (state === 'working') {
    // Role-tailored work strokes (never continuous spinning!)
    const workFreq =
      role === 'blacksmith'
        ? 5.8
        : role === 'miner' || role === 'craftsman'
          ? 5.2
          : role === 'baker'
            ? 4.6
            : role === 'farmer'
              ? 3.8
              : role === 'scholar' || role === 'child_student'
                ? 2.4
                : role === 'fisher'
                  ? 2.2
                  : 4.4;
    const stroke = Math.sin(t * workFreq);
    const leanBase =
      role === 'farmer' || role === 'miner' || role === 'blacksmith'
        ? 0.16
        : role === 'baker'
          ? 0.14
          : role === 'scholar' || role === 'child_student'
            ? 0.05
            : 0.09;
    return {
      bobY: Math.max(0, stroke) * (role === 'child_student' ? 0.018 : 0.022) * safeScale,
      leanX: leanBase + stroke * (role === 'fisher' || role === 'scholar' ? 0.05 : 0.11),
      swayZ: Math.cos(t * workFreq * 0.5) * 0.035,
      actionTwist:
        stroke *
        (role === 'blacksmith'
          ? 0.16
          : role === 'craftsman' || role === 'miner'
            ? 0.14
            : role === 'baker'
              ? 0.11
              : 0.08),
      activityMode: role === 'hunter_guild' ? 'patrol' : 'work',
    };
  }

  if (state === 'market_social') {
    if (role === 'child_student') {
      // Playful plaza hop & energetic movement
      const hop = Math.sin(t * 5.6);
      return {
        bobY: Math.abs(hop) * 0.036 * safeScale,
        leanX: 0.06,
        swayZ: hop * 0.052,
        actionTwist: hop * 0.11,
        activityMode: 'walk',
      };
    }
    const talk = Math.sin(t * 2.8);
    return {
      bobY: Math.abs(talk) * 0.014 * safeScale,
      leanX: 0.03,
      swayZ: talk * 0.025,
      actionTwist: talk * 0.08,
      activityMode: 'idle',
    };
  }

  // 'home'
  return {
    bobY: Math.sin(t * 2.0) * 0.012 * safeScale,
    leanX: 0,
    swayZ: 0,
    actionTwist: 0,
    activityMode: 'idle',
  };
}

// =============================================================================
// Wildlife Ecosystem Routine State Machine
// =============================================================================

export function selectNextWildlifeState(params: {
  diet: WildlifeRoutineDiet;
  currentState: WildlifeRoutineState;
  hunger: number;
  energy: number;
  isNight?: boolean;
  hasThreat?: boolean;
  hasPrey?: boolean;
  seed?: number;
}): WildlifeRoutineState {
  const {
    diet,
    currentState,
    hunger,
    energy,
    isNight = false,
    hasThreat = false,
    hasPrey = false,
    seed = 1,
  } = params;

  const h = clamp(hunger, 0, 100);
  const e = clamp(energy, 0, 100);

  // 1) Immediate survival override: prey species flee nearby predators
  if (hasThreat && (diet === 'herbivore' || (diet === 'omnivore' && e > 15))) {
    return 'fleeing';
  }

  // 2) Active predation: hungry carnivores (or very hungry omnivores) hunt nearby prey
  if (diet === 'carnivore' && hasPrey && h >= 42 && e >= 22) {
    return 'hunting';
  }
  if (diet === 'omnivore' && hasPrey && h >= 68 && e >= 30) {
    return 'hunting';
  }

  // 3) Night / low-energy rest cycle
  if (e <= 24 || (isNight && (diet === 'herbivore' || h < 76))) {
    return 'resting';
  }

  // 4) Diet-specific routine cycling: roaming -> foraging | hunting -> resting -> roaming
  if (currentState === 'resting') {
    return 'roaming';
  }

  if (currentState === 'roaming') {
    if (diet === 'carnivore') {
      return h >= 35 ? 'hunting' : 'resting';
    }
    if (diet === 'herbivore') {
      return 'foraging';
    }
    // omnivore
    if (hasPrey && h >= 58) return 'hunting';
    return deterministicUnitRandom(seed + 19) < 0.75 ? 'foraging' : 'resting';
  }

  if (currentState === 'foraging' || currentState === 'hunting') {
    return e < 55 || deterministicUnitRandom(seed + 31) < 0.45 ? 'resting' : 'roaming';
  }

  // Coming out of 'fleeing' once safe
  return e < 40 ? 'resting' : 'roaming';
}

function pickWildlifeWaypointInPlace(
  outWaypoint: RoutineVec3,
  home: RoutineVec3,
  roamRadius: number,
  seed: number,
  worldLimit: number,
  isSpherical: boolean,
  planetRadius: number,
): void {
  const safeRadius = Math.max(4, safeFinite(roamRadius, 36));
  const ang = deterministicUnitRandom(seed * 2.13 + 7) * TWO_PI;
  const dist = safeRadius * (0.3 + deterministicUnitRandom(seed * 3.71 + 19) * 0.65);

  if (isSpherical) {
    const safeR = Math.max(0.1, safeFinite(planetRadius, 10));
    const hx = safeFinite(home.x, 0);
    const hy = safeFinite(home.y, safeR);
    const hz = safeFinite(home.z, 0);
    const hLen = Math.hypot(hx, hy, hz) || safeR;
    const nx = hx / hLen;
    const ny = hy / hLen;
    const nz = hz / hLen;

    // Build orthonormal tangent basis around home normal
    const refX = Math.abs(ny) < 0.9 ? 0 : 1;
    const refY = Math.abs(ny) < 0.9 ? 1 : 0;
    const refZ = 0;
    let tx = refY * nz - refZ * ny;
    let ty = refZ * nx - refX * nz;
    let tz = refX * ny - refY * nx;
    const tLen = Math.hypot(tx, ty, tz) || 1;
    tx /= tLen;
    ty /= tLen;
    tz /= tLen;
    const bx = ny * tz - nz * ty;
    const by = nz * tx - nx * tz;
    const bz = nx * ty - ny * tx;

    const angularSpan = Math.min(Math.PI * 0.35, dist / safeR);
    const wx = nx * Math.cos(angularSpan) + (tx * Math.cos(ang) + bx * Math.sin(ang)) * Math.sin(angularSpan);
    const wy = ny * Math.cos(angularSpan) + (ty * Math.cos(ang) + by * Math.sin(ang)) * Math.sin(angularSpan);
    const wz = nz * Math.cos(angularSpan) + (tz * Math.cos(ang) + bz * Math.sin(ang)) * Math.sin(angularSpan);
    const wLen = Math.hypot(wx, wy, wz) || 1;
    outWaypoint.x = (wx / wLen) * safeR;
    outWaypoint.y = (wy / wLen) * safeR;
    outWaypoint.z = (wz / wLen) * safeR;
    return;
  }

  const limit = Math.max(10, safeFinite(worldLimit, 840));
  outWaypoint.x = clamp(safeFinite(home.x, 0) + Math.cos(ang) * dist, -limit, limit);
  outWaypoint.y = safeFinite(home.y, 0);
  outWaypoint.z = clamp(safeFinite(home.z, 0) + Math.sin(ang) * dist, -limit, limit);
}

function computeWildlifeStateDuration(state: WildlifeRoutineState, seed: number): number {
  const base =
    state === 'roaming'
      ? 9.0
      : state === 'foraging'
        ? 6.2
        : state === 'hunting'
          ? 7.5
          : state === 'fleeing'
            ? 4.2
            : 6.8;
  return base * (0.75 + deterministicUnitRandom(seed + base * 3.1) * 0.5);
}

export function createWildlifeRoutineState(params: {
  id: string;
  diet: WildlifeRoutineDiet;
  home: RoutineVec3;
  position?: RoutineVec3;
  roamRadius?: number;
  baseSpeed?: number;
  hunger?: number;
  energy?: number;
  phase?: number;
  initialState?: WildlifeRoutineState;
  surfaceMode?: 'planar' | 'spherical';
  planetRadius?: number;
  worldLimit?: number;
}): WildlifeRoutineAgentState {
  const seed = hashRoutineSeed(`${params.id}_${params.diet}`);
  const home: RoutineVec3 = {
    x: safeFinite(params.home.x, 0),
    y: safeFinite(params.home.y, 0),
    z: safeFinite(params.home.z, 0),
  };
  const position: RoutineVec3 = params.position
    ? {
        x: safeFinite(params.position.x, home.x),
        y: safeFinite(params.position.y, home.y),
        z: safeFinite(params.position.z, home.z),
      }
    : { ...home };

  const roamRadius = Math.max(4, safeFinite(params.roamRadius ?? 42, 42));
  const isSpherical = params.surfaceMode === 'spherical' && (params.planetRadius ?? 0) > 0;
  const waypoint: RoutineVec3 = { ...home };
  pickWildlifeWaypointInPlace(
    waypoint,
    home,
    roamRadius,
    seed,
    params.worldLimit ?? 840,
    isSpherical,
    params.planetRadius ?? 10,
  );

  const initialState: WildlifeRoutineState = params.initialState ?? 'roaming';
  const facingYaw = computeFacingYaw(waypoint.x - position.x, waypoint.z - position.z, 0);

  return {
    id: params.id,
    diet: params.diet,
    state: initialState,
    stateElapsed: deterministicUnitRandom(seed + 5) * 1.5,
    stateDuration: computeWildlifeStateDuration(initialState, seed),
    position,
    velocity: { x: 0, y: 0, z: 0 },
    waypoint,
    home,
    roamRadius,
    facingYaw,
    baseSpeed: Math.max(0.25, safeFinite(params.baseSpeed ?? 4.2, 4.2)),
    hunger: clamp(params.hunger ?? 24 + deterministicUnitRandom(seed + 11) * 32, 0, 100),
    energy: clamp(params.energy ?? 68 + deterministicUnitRandom(seed + 23) * 28, 0, 100),
    phase: safeFinite(params.phase ?? deterministicUnitRandom(seed + 37) * TWO_PI, 0),
  };
}

/**
 * Zero-allocation in-place Wildlife Ecosystem Routine step (safe for `useFrame`).
 */
export function stepWildlifeRoutineInPlace(
  agent: WildlifeRoutineAgentState,
  ctx: WildlifeRoutineStepContext,
): WildlifeRoutineAgentState {
  const dt = sanitizeDt(ctx.dt);
  const worldLimit = Math.max(10, safeFinite(ctx.worldLimit ?? 840, 840));
  const isSpherical = ctx.surfaceMode === 'spherical' && (ctx.planetRadius ?? 0) > 0;
  const planetRadius = Math.max(0.1, safeFinite(ctx.planetRadius ?? 10, 10));
  const turnRate = Math.max(1, safeFinite(ctx.turnRate ?? 6.2, 6.2));
  const threatDetectRadius = Math.max(2, safeFinite(ctx.threatDetectRadius ?? 95, 95));
  const preyDetectRadius = Math.max(2, safeFinite(ctx.preyDetectRadius ?? 180, 180));
  const seedBase = hashRoutineSeed(agent.id) + Math.floor(safeFinite(ctx.elapsed ?? 0, 0) * 7);

  // Sanitize incoming state to guarantee NaN-free bounded execution
  agent.position.x = safeFinite(agent.position.x, agent.home.x);
  agent.position.y = safeFinite(agent.position.y, agent.home.y);
  agent.position.z = safeFinite(agent.position.z, agent.home.z);
  agent.velocity.x = safeFinite(agent.velocity.x, 0);
  agent.velocity.y = safeFinite(agent.velocity.y, 0);
  agent.velocity.z = safeFinite(agent.velocity.z, 0);
  agent.facingYaw = safeFinite(agent.facingYaw, 0);
  agent.hunger = clamp(agent.hunger, 0, 100);
  agent.energy = clamp(agent.energy, 0, 100);

  if (dt === 0) {
    return agent;
  }

  agent.stateElapsed += dt;

  // Measure threat and prey proximity
  let threatDist = Infinity;
  let threatDx = 0;
  let threatDy = 0;
  let threatDz = 0;
  if (ctx.nearestThreatPos) {
    threatDx = agent.position.x - safeFinite(ctx.nearestThreatPos.x, agent.position.x);
    threatDy = agent.position.y - safeFinite(ctx.nearestThreatPos.y, agent.position.y);
    threatDz = agent.position.z - safeFinite(ctx.nearestThreatPos.z, agent.position.z);
    threatDist = isSpherical ? Math.hypot(threatDx, threatDy, threatDz) : Math.hypot(threatDx, threatDz);
  }
  const hasThreat = threatDist < threatDetectRadius;

  let preyDist = Infinity;
  let preyDx = 0;
  let preyDy = 0;
  let preyDz = 0;
  if (ctx.nearestPreyPos) {
    preyDx = safeFinite(ctx.nearestPreyPos.x, agent.position.x) - agent.position.x;
    preyDy = safeFinite(ctx.nearestPreyPos.y, agent.position.y) - agent.position.y;
    preyDz = safeFinite(ctx.nearestPreyPos.z, agent.position.z) - agent.position.z;
    preyDist = isSpherical ? Math.hypot(preyDx, preyDy, preyDz) : Math.hypot(preyDx, preyDz);
  }
  const hasPrey = preyDist < preyDetectRadius;

  // Hunger & energy metabolism
  if (agent.state === 'foraging') {
    agent.hunger = clamp(agent.hunger - dt * 7.5, 0, 100);
    agent.energy = clamp(agent.energy + dt * 2.2, 0, 100);
  } else if (agent.state === 'resting') {
    agent.hunger = clamp(agent.hunger + dt * 0.6, 0, 100);
    agent.energy = clamp(agent.energy + dt * 9.5, 0, 100);
  } else if (agent.state === 'hunting' || agent.state === 'fleeing') {
    agent.hunger = clamp(agent.hunger + dt * 2.1, 0, 100);
    agent.energy = clamp(agent.energy - dt * 5.2, 0, 100);
  } else {
    agent.hunger = clamp(agent.hunger + dt * (agent.diet === 'carnivore' ? 1.8 : 0.9), 0, 100);
    agent.energy = clamp(agent.energy - dt * 1.4, 0, 100);
  }

  // Immediate state overrides (threat flee / predator hunt / night rest)
  if (hasThreat && (agent.diet === 'herbivore' || agent.diet === 'omnivore')) {
    if (agent.state !== 'fleeing') {
      agent.state = 'fleeing';
      agent.stateElapsed = 0;
      agent.stateDuration = computeWildlifeStateDuration('fleeing', seedBase);
    }
  } else if (
    hasPrey &&
    agent.state !== 'hunting' &&
    ((agent.diet === 'carnivore' && agent.hunger >= 45 && agent.energy >= 24) ||
      (agent.diet === 'omnivore' && agent.hunger >= 70 && agent.energy >= 30))
  ) {
    agent.state = 'hunting';
    agent.stateElapsed = 0;
    agent.stateDuration = computeWildlifeStateDuration('hunting', seedBase);
  } else if (
    ctx.isNight &&
    agent.state !== 'resting' &&
    agent.state !== 'fleeing' &&
    (agent.diet === 'herbivore' || agent.hunger < 76)
  ) {
    agent.state = 'resting';
    agent.stateElapsed = 0;
    agent.stateDuration = computeWildlifeStateDuration('resting', seedBase);
  }

  // Compute desired steering direction & speed for active state
  let desiredDirX = 0;
  let desiredDirY = 0;
  let desiredDirZ = 0;
  let targetSpeed = 0;

  if (agent.state === 'fleeing') {
    targetSpeed = agent.baseSpeed * 1.55;
    if (hasThreat && threatDist > 1e-4) {
      desiredDirX = threatDx / threatDist;
      desiredDirY = isSpherical ? threatDy / threatDist : 0;
      desiredDirZ = threatDz / threatDist;
    } else {
      desiredDirX = Math.sin(agent.facingYaw);
      desiredDirZ = Math.cos(agent.facingYaw);
    }
  } else if (agent.state === 'hunting') {
    targetSpeed = agent.baseSpeed * 1.42;
    if (hasPrey && preyDist > 1e-4) {
      desiredDirX = preyDx / preyDist;
      desiredDirY = isSpherical ? preyDy / preyDist : 0;
      desiredDirZ = preyDz / preyDist;
      if (preyDist < Math.max(1.2, agent.baseSpeed * 0.45)) {
        // Successful hunt completion -> satiated & rest
        agent.hunger = clamp(agent.hunger - 55, 0, 100);
        agent.state = 'resting';
        agent.stateElapsed = 0;
        agent.stateDuration = computeWildlifeStateDuration('resting', seedBase + 11);
        targetSpeed = 0;
      }
    } else {
      // Stalk along waypoint if prey moved out of range
      const wx = agent.waypoint.x - agent.position.x;
      const wy = isSpherical ? agent.waypoint.y - agent.position.y : 0;
      const wz = agent.waypoint.z - agent.position.z;
      const wDist = isSpherical ? Math.hypot(wx, wy, wz) : Math.hypot(wx, wz);
      if (wDist > 2.0) {
        desiredDirX = wx / wDist;
        desiredDirY = wy / wDist;
        desiredDirZ = wz / wDist;
        targetSpeed = agent.baseSpeed * 1.12;
      } else {
        pickWildlifeWaypointInPlace(
          agent.waypoint,
          agent.home,
          agent.roamRadius,
          seedBase + 17,
          worldLimit,
          isSpherical,
          planetRadius,
        );
      }
    }
  } else if (agent.state === 'roaming') {
    const wx = agent.waypoint.x - agent.position.x;
    const wy = isSpherical ? agent.waypoint.y - agent.position.y : 0;
    const wz = agent.waypoint.z - agent.position.z;
    const wDist = isSpherical ? Math.hypot(wx, wy, wz) : Math.hypot(wx, wz);
    const arriveDist = Math.max(1.4, agent.roamRadius * 0.08);
    if (wDist > arriveDist) {
      desiredDirX = wx / wDist;
      desiredDirY = wy / wDist;
      desiredDirZ = wz / wDist;
      targetSpeed = agent.baseSpeed * 0.92;
    } else {
      // Arrived at roam waypoint -> transition to foraging / hunting / resting
      const nextState = selectNextWildlifeState({
        diet: agent.diet,
        currentState: 'roaming',
        hunger: agent.hunger,
        energy: agent.energy,
        isNight: ctx.isNight,
        hasThreat,
        hasPrey,
        seed: seedBase + 29,
      });
      agent.state = nextState;
      agent.stateElapsed = 0;
      agent.stateDuration = computeWildlifeStateDuration(nextState, seedBase + 31);
      pickWildlifeWaypointInPlace(
        agent.waypoint,
        agent.home,
        agent.roamRadius,
        seedBase + 37,
        worldLimit,
        isSpherical,
        planetRadius,
      );
    }
  } else if (agent.state === 'foraging') {
    // Slow grazing drift (never spinning in place)
    const wx = agent.waypoint.x - agent.position.x;
    const wy = isSpherical ? agent.waypoint.y - agent.position.y : 0;
    const wz = agent.waypoint.z - agent.position.z;
    const wDist = isSpherical ? Math.hypot(wx, wy, wz) : Math.hypot(wx, wz);
    if (wDist > 1.2) {
      desiredDirX = wx / wDist;
      desiredDirY = wy / wDist;
      desiredDirZ = wz / wDist;
      targetSpeed = agent.baseSpeed * 0.22;
    } else {
      targetSpeed = 0;
    }
  } else {
    // resting
    targetSpeed = 0;
  }

  // Smoothly accelerate/damp velocity toward desired movement vector
  const accelBlend = 1 - Math.exp(-3.8 * dt);
  agent.velocity.x += (desiredDirX * targetSpeed - agent.velocity.x) * accelBlend;
  agent.velocity.y += (desiredDirY * targetSpeed - agent.velocity.y) * accelBlend;
  agent.velocity.z += (desiredDirZ * targetSpeed - agent.velocity.z) * accelBlend;

  // Integrate position
  agent.position.x += agent.velocity.x * dt;
  agent.position.y += agent.velocity.y * dt;
  agent.position.z += agent.velocity.z * dt;

  // Surface-clamped bounds enforcement (planar or spherical)
  if (isSpherical) {
    projectOntoSphereInPlace(agent.position, agent.velocity, planetRadius);
  } else {
    agent.position.x = clamp(agent.position.x, -worldLimit, worldLimit);
    agent.position.z = clamp(agent.position.z, -worldLimit, worldLimit);
    if (ctx.sampleGroundY) {
      const groundY = ctx.sampleGroundY(agent.position.x, agent.position.z);
      if (Number.isFinite(groundY)) {
        const clampedY =
          ctx.minGroundY !== undefined && Number.isFinite(ctx.minGroundY)
            ? Math.max(ctx.minGroundY, groundY)
            : groundY;
        const yBlend = 1 - Math.exp(-10 * dt);
        agent.position.y += (clampedY - agent.position.y) * yBlend;
      }
    }
    agent.velocity.y = 0;
  }

  // Smooth facing alignment toward horizontal movement direction
  const horizSpd = Math.hypot(agent.velocity.x, agent.velocity.z);
  if (horizSpd > 0.08) {
    const desiredYaw = computeFacingYaw(agent.velocity.x, agent.velocity.z, agent.facingYaw);
    agent.facingYaw = dampAngle(agent.facingYaw, desiredYaw, turnRate, dt);
  }

  // State duration transition
  if (agent.stateElapsed >= agent.stateDuration) {
    const nextState = selectNextWildlifeState({
      diet: agent.diet,
      currentState: agent.state,
      hunger: agent.hunger,
      energy: agent.energy,
      isNight: ctx.isNight,
      hasThreat,
      hasPrey,
      seed: seedBase + 43,
    });
    agent.state = nextState;
    agent.stateElapsed = 0;
    agent.stateDuration = computeWildlifeStateDuration(nextState, seedBase + 53);
    if (nextState === 'roaming' || nextState === 'foraging' || nextState === 'hunting') {
      pickWildlifeWaypointInPlace(
        agent.waypoint,
        agent.home,
        agent.roamRadius,
        seedBase + 59,
        worldLimit,
        isSpherical,
        planetRadius,
      );
    }
  }

  return agent;
}

/**
 * Pure immutable Wildlife Ecosystem Routine transition helper (ideal for unit tests).
 */
export function stepWildlifeRoutine(
  agent: WildlifeRoutineAgentState,
  ctx: WildlifeRoutineStepContext,
): WildlifeRoutineAgentState {
  const clone: WildlifeRoutineAgentState = {
    ...agent,
    position: { ...agent.position },
    velocity: { ...agent.velocity },
    waypoint: { ...agent.waypoint },
    home: { ...agent.home },
  };
  return stepWildlifeRoutineInPlace(clone, ctx);
}
