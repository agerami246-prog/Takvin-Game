import {
  SUPREME_DAO_PILLARS,
  type DaoLawDefinition,
  type SupremeDaoPillarId,
} from './threeThousandDaosEngine';

export type DaoCombatVfxArchetype =
  | 'time_stasis_cage'
  | 'space_rift_slash'
  | 'life_bloom_sanctuary'
  | 'death_eclipse_scythe'
  | 'flame_meteor_pillar'
  | 'lightning_chain_bolt'
  | 'gravity_well_pull'
  | 'sword_qi_barrage'
  | 'fate_seal_chains'
  | 'karma_balance_wave'
  | 'soul_lotus_nova'
  | 'chaos_void_collapse';

export interface DaoCombatVfxProfile {
  active: boolean;
  lawId: number | null;
  primaryPillar: SupremeDaoPillarId | null;
  vfxArchetype: DaoCombatVfxArchetype | null;
  secondaryPillar: SupremeDaoPillarId | null;
  primaryHex: string;
  secondaryHex: string;
  enemyTimeScale: number;
  enemyPullStrength: number;
  elementCount: number;
  burstCycleSeconds: number;
  arenaRadiusScale: number;
  intensity: number;
}

export interface CombatVfxFrameState {
  cycleProgress: number;
  shockwaveScale: number;
  slashTravelOffset: number;
  spinRad: number;
  opacity: number;
  enemySlowMultiplier: number;
  pullDisplacement: number;
}

export interface ComputeDaoCombatVfxProfileInput {
  heroAvatarLaw?: DaoLawDefinition | null;
  activePlanetLaws?: DaoLawDefinition[];
  combatIntensity?: number;
}

const PILLAR_TO_COMBAT_ARCHETYPE: Readonly<Record<SupremeDaoPillarId, DaoCombatVfxArchetype>> = {
  time: 'time_stasis_cage',
  space: 'space_rift_slash',
  life: 'life_bloom_sanctuary',
  death: 'death_eclipse_scythe',
  flame: 'flame_meteor_pillar',
  lightning: 'lightning_chain_bolt',
  gravity: 'gravity_well_pull',
  sword: 'sword_qi_barrage',
  fate: 'fate_seal_chains',
  karma: 'karma_balance_wave',
  soul: 'soul_lotus_nova',
  chaos: 'chaos_void_collapse',
};

const PILLAR_BASE_ENEMY_TIME_SCALE: Readonly<Record<SupremeDaoPillarId, number>> = {
  time: 0.25,
  fate: 0.55,
  gravity: 0.62,
  space: 0.7,
  death: 0.75,
  chaos: 0.78,
  soul: 0.84,
  karma: 0.88,
  life: 0.94,
  sword: 0.95,
  flame: 0.96,
  lightning: 0.96,
};

const PILLAR_BASE_ENEMY_PULL_STRENGTH: Readonly<Record<SupremeDaoPillarId, number>> = {
  gravity: 0.85,
  chaos: 0.75,
  space: 0.45,
  fate: 0.4,
  death: 0.3,
  time: 0.25,
  karma: 0.22,
  soul: 0.18,
  flame: 0.14,
  lightning: 0.12,
  sword: 0.12,
  life: 0.1,
};

const VALID_PILLARS = new Set<SupremeDaoPillarId>(SUPREME_DAO_PILLARS.map((p) => p.id));

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, value));
}

function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function isValidHex(hex: unknown): hex is string {
  return typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex);
}

function isValidDaoLaw(law: unknown): law is DaoLawDefinition {
  if (!law || typeof law !== 'object') return false;
  const candidate = law as Partial<DaoLawDefinition>;
  return (
    typeof candidate.id === 'number' &&
    Number.isFinite(candidate.id) &&
    candidate.id >= 1 &&
    typeof candidate.primaryPillar === 'string' &&
    VALID_PILLARS.has(candidate.primaryPillar as SupremeDaoPillarId) &&
    Boolean(candidate.visualDna) &&
    typeof candidate.visualDna === 'object'
  );
}

/**
 * Deterministically maps all 12 SupremeDaoPillarId values to their 1-to-1 iconic 3D combat VFX archetype.
 */
export function resolveCombatVfxArchetype(pillar: SupremeDaoPillarId): DaoCombatVfxArchetype {
  if (typeof pillar === 'string' && pillar in PILLAR_TO_COMBAT_ARCHETYPE) {
    return PILLAR_TO_COMBAT_ARCHETYPE[pillar];
  }
  return 'time_stasis_cage';
}

/**
 * Builds the deterministic 3D combat VFX & physical law profile for the active battle arena.
 * Prefers heroAvatarLaw, falling back to activePlanetLaws[0].
 */
export function computeDaoCombatVfxProfile(
  input?: ComputeDaoCombatVfxProfileInput | null,
): DaoCombatVfxProfile {
  const safeInput = input && typeof input === 'object' ? input : {};

  let effectiveLaw: DaoLawDefinition | null = null;
  if (isValidDaoLaw(safeInput.heroAvatarLaw)) {
    effectiveLaw = safeInput.heroAvatarLaw;
  } else if (Array.isArray(safeInput.activePlanetLaws)) {
    for (let i = 0; i < safeInput.activePlanetLaws.length; i += 1) {
      if (isValidDaoLaw(safeInput.activePlanetLaws[i])) {
        effectiveLaw = safeInput.activePlanetLaws[i];
        break;
      }
    }
  }

  if (!effectiveLaw) {
    return {
      active: false,
      lawId: null,
      primaryPillar: null,
      vfxArchetype: null,
      secondaryPillar: null,
      primaryHex: '#38bdf8',
      secondaryHex: '#fde047',
      enemyTimeScale: 1.0,
      enemyPullStrength: 0,
      elementCount: 3,
      burstCycleSeconds: 2.4,
      arenaRadiusScale: 1.0,
      intensity: 1.0,
    };
  }

  const primaryPillar = effectiveLaw.primaryPillar;
  const secondaryPillar = VALID_PILLARS.has(effectiveLaw.secondaryPillar)
    ? effectiveLaw.secondaryPillar
    : primaryPillar;
  const vfxArchetype = resolveCombatVfxArchetype(primaryPillar);
  const dna = effectiveLaw.visualDna;

  const primaryHex = isValidHex(dna.primaryHex) ? dna.primaryHex : '#38bdf8';
  const secondaryHex = isValidHex(dna.secondaryHex) ? dna.secondaryHex : '#fde047';

  // Compute deterministic enemyTimeScale (0.2..1.0)
  let baseTimeScale = PILLAR_BASE_ENEMY_TIME_SCALE[primaryPillar] ?? 1.0;
  if (secondaryPillar !== primaryPillar) {
    const secondaryTimeScale = PILLAR_BASE_ENEMY_TIME_SCALE[secondaryPillar] ?? 1.0;
    baseTimeScale = baseTimeScale * 0.8 + secondaryTimeScale * 0.2;
  }
  const enemyTimeScale = roundTo(clampFinite(baseTimeScale, 0.2, 1.0, 1.0), 2);

  // Compute deterministic enemyPullStrength (0..1.0)
  let basePull = PILLAR_BASE_ENEMY_PULL_STRENGTH[primaryPillar] ?? 0.1;
  if (secondaryPillar !== primaryPillar) {
    const secondaryPull = PILLAR_BASE_ENEMY_PULL_STRENGTH[secondaryPillar] ?? 0.1;
    basePull = Math.max(basePull, basePull * 0.78 + secondaryPull * 0.28);
  }
  const enemyPullStrength = roundTo(clampFinite(basePull, 0, 1.0, 0), 2);

  // Clamped mobile-safe element count (3..12) from symmetryOrder
  const elementCount = Math.round(clampFinite(dna.symmetryOrder, 3, 12, 6));

  // Deterministic burst cycle seconds (1.6..3.6)
  const safePulseFreq = clampFinite(dna.pulseFrequency, 0.5, 4.0, 1.5);
  const burstCycleSeconds = roundTo(
    clampFinite(3.55 - (safePulseFreq - 0.5) * 0.52, 1.6, 3.6, 2.4),
    2,
  );

  // Arena radius scale (0.8..1.6)
  const safeDomainScale = clampFinite(dna.domainRadiusScale, 1.0, 2.4, 2.0);
  const arenaRadiusScale = roundTo(
    clampFinite(0.8 + ((safeDomainScale - 1.0) / 1.4) * 0.8, 0.8, 1.6, 1.15),
    2,
  );

  // Combat intensity modulation (0.6..2.2)
  const safeCombatIntensity = clampFinite(safeInput.combatIntensity ?? 1.0, 0.5, 2.0, 1.0);
  const safeEmissive = clampFinite(dna.emissiveIntensity, 0.7, 2.6, 1.8);
  const intensity = roundTo(
    clampFinite(safeEmissive * 0.65 * safeCombatIntensity, 0.6, 2.2, 1.2),
    2,
  );

  return {
    active: true,
    lawId: Math.floor(effectiveLaw.id),
    primaryPillar,
    vfxArchetype,
    secondaryPillar,
    primaryHex,
    secondaryHex,
    enemyTimeScale,
    enemyPullStrength,
    elementCount,
    burstCycleSeconds,
    arenaRadiusScale,
    intensity,
  };
}

/**
 * Evaluates a zero-allocation deterministic combat VFX frame state for the 3D battle loop.
 */
export function evaluateCombatVfxFrame(
  profile: DaoCombatVfxProfile | null | undefined,
  elapsedSeconds: number,
): CombatVfxFrameState {
  if (!profile || typeof profile !== 'object' || !profile.active) {
    return {
      cycleProgress: 0,
      shockwaveScale: 0.2,
      slashTravelOffset: 0,
      spinRad: 0,
      opacity: 0,
      enemySlowMultiplier: 1.0,
      pullDisplacement: 0,
    };
  }

  const safeElapsed =
    typeof elapsedSeconds === 'number' && Number.isFinite(elapsedSeconds) && elapsedSeconds >= 0
      ? elapsedSeconds
      : 0;

  const cycleDuration = clampFinite(profile.burstCycleSeconds, 1.6, 3.6, 2.4);
  const rawCycleProgress = (safeElapsed % cycleDuration) / cycleDuration;
  const cycleProgress = roundTo(clampFinite(rawCycleProgress, 0, 1, 0), 4);

  const shockwaveScale = roundTo(clampFinite(0.2 + cycleProgress * 1.6, 0.2, 1.8, 0.2), 4);
  const slashTravelOffset = roundTo(
    clampFinite(Math.sin(cycleProgress * Math.PI * 2), -1, 1, 0),
    4,
  );

  const safeIntensity = clampFinite(profile.intensity, 0.6, 2.2, 1.2);
  const spinSpeed = 0.75 + safeIntensity * 0.45;
  const spinRad = roundTo((safeElapsed * spinSpeed) % (Math.PI * 2), 4);

  const opacity = roundTo(
    clampFinite(0.32 + Math.sin(cycleProgress * Math.PI) * 0.66, 0, 1, 0.6),
    4,
  );

  const enemySlowMultiplier = roundTo(clampFinite(profile.enemyTimeScale, 0.2, 1.0, 1.0), 4);

  const safePull = clampFinite(profile.enemyPullStrength, 0, 1.0, 0);
  const pullDisplacement = roundTo(
    clampFinite(safePull * (0.45 + 0.55 * Math.sin(cycleProgress * Math.PI)), 0, 1.0, 0),
    4,
  );

  return {
    cycleProgress,
    shockwaveScale,
    slashTravelOffset,
    spinRad,
    opacity,
    enemySlowMultiplier,
    pullDisplacement,
  };
}
