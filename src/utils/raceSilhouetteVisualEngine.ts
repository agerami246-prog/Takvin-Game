export type RaceBodyArchetype = 'humanoid' | 'quadruped' | 'elemental' | 'insectoid';

export type CitizenRoleGear = 'civilian' | 'worker' | 'scholar' | 'soldier';

export interface RaceSilhouetteSpec {
  archetype: RaceBodyArchetype;
  titleFa: string;
  bodyScale: readonly [number, number, number];
  headScale: readonly [number, number, number];
  primaryTunicHex: string;
  accentArmorHex: string;
  toolColorHex: string;
  hoverOffsetY: number;
  strideFrequency: number;
  badgeFa: string;
}

const ARCHETYPE_CONFIGS: Record<
  RaceBodyArchetype,
  {
    titleFa: string;
    bodyScale: readonly [number, number, number];
    headScale: readonly [number, number, number];
    hoverOffsetY: number;
    strideFrequency: number;
  }
> = {
  humanoid: {
    titleFa: 'انسان‌نما',
    bodyScale: [1.0, 1.35, 0.85],
    headScale: [0.95, 0.95, 0.95],
    hoverOffsetY: 0,
    strideFrequency: 3.2,
  },
  quadruped: {
    titleFa: 'چهارپا',
    bodyScale: [1.25, 0.85, 1.55],
    headScale: [0.9, 0.85, 1.1],
    hoverOffsetY: 0,
    strideFrequency: 4.1,
  },
  elemental: {
    titleFa: 'عنصری معلق',
    bodyScale: [1.15, 1.5, 1.15],
    headScale: [0.8, 1.1, 0.8],
    hoverOffsetY: 0.28,
    strideFrequency: 2.1,
  },
  insectoid: {
    titleFa: 'حشره‌ای زره‌پوش',
    bodyScale: [1.3, 0.95, 1.35],
    headScale: [1.05, 0.75, 1.15],
    hoverOffsetY: 0,
    strideFrequency: 4.8,
  },
};

const ROLE_CONFIGS: Record<
  CitizenRoleGear,
  {
    primaryTunicHex: string;
    accentArmorHex: string;
    toolColorHex: string;
    badgeFa: string;
  }
> = {
  civilian: {
    primaryTunicHex: '#64748b',
    accentArmorHex: '#94a3b8',
    toolColorHex: '#cbd5e1',
    badgeFa: 'شهروند عادی',
  },
  worker: {
    primaryTunicHex: '#d97706',
    accentArmorHex: '#78350f',
    toolColorHex: '#f59e0b',
    badgeFa: 'کارگر و صنعتگر',
  },
  scholar: {
    primaryTunicHex: '#2563eb',
    accentArmorHex: '#38bdf8',
    toolColorHex: '#a855f7',
    badgeFa: 'پژوهشگر و دانشمند',
  },
  soldier: {
    primaryTunicHex: '#dc2626',
    accentArmorHex: '#facc15',
    toolColorHex: '#e2e8f0',
    badgeFa: 'سرباز رزمی',
  },
};

const ARCHETYPE_ORDER: readonly RaceBodyArchetype[] = [
  'humanoid',
  'quadruped',
  'elemental',
  'insectoid',
];

function hashStringDeterministically(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function resolveRaceSilhouetteSpec(params: {
  raceCategory?: string;
  raceId?: string;
  role?: CitizenRoleGear;
  seed?: number;
}): RaceSilhouetteSpec {
  const safeParams = params ?? {};
  const rawCategory = (safeParams.raceCategory ?? '').trim().toLowerCase();
  const rawId = (safeParams.raceId ?? '').trim().toLowerCase();
  const combinedKey = `${rawCategory}:${rawId}`;

  let archetype: RaceBodyArchetype | null = null;

  if (
    rawCategory.includes('insect') ||
    rawCategory.includes('arthropod') ||
    rawCategory.includes('swarm') ||
    rawCategory.includes('chitin') ||
    rawId.includes('insect') ||
    rawId.includes('mantis') ||
    rawId.includes('hive')
  ) {
    archetype = 'insectoid';
  } else if (
    rawCategory.includes('elemental') ||
    rawCategory.includes('energy') ||
    rawCategory.includes('crystal') ||
    rawCategory.includes('silicon') ||
    rawCategory.includes('plasma') ||
    rawCategory.includes('ethereal') ||
    rawId.includes('elemental') ||
    rawId.includes('wisp') ||
    rawId.includes('golem')
  ) {
    archetype = 'elemental';
  } else if (
    rawCategory.includes('quadruped') ||
    rawCategory.includes('beast') ||
    rawCategory.includes('fauna') ||
    rawCategory.includes('centaur') ||
    rawCategory.includes('feline') ||
    rawCategory.includes('reptil') ||
    rawId.includes('quad') ||
    rawId.includes('wolf') ||
    rawId.includes('stag')
  ) {
    archetype = 'quadruped';
  } else if (
    rawCategory.includes('human') ||
    rawCategory.includes('biped') ||
    rawCategory.includes('mammal') ||
    rawCategory.includes('avian') ||
    rawId.includes('human') ||
    rawId.includes('elf') ||
    rawId.includes('dwarf')
  ) {
    archetype = 'humanoid';
  }

  if (!archetype) {
    const safeSeed =
      typeof safeParams.seed === 'number' && Number.isFinite(safeParams.seed)
        ? Math.abs(Math.trunc(safeParams.seed))
        : 0;
    const hashValue =
      combinedKey.length > 1
        ? hashStringDeterministically(combinedKey) + safeSeed
        : safeSeed;
    archetype = ARCHETYPE_ORDER[hashValue % ARCHETYPE_ORDER.length];
  }

  const validRole: CitizenRoleGear =
    safeParams.role && safeParams.role in ROLE_CONFIGS
      ? safeParams.role
      : 'civilian';

  const archSpec = ARCHETYPE_CONFIGS[archetype];
  const roleSpec = ROLE_CONFIGS[validRole];

  return {
    archetype,
    titleFa: archSpec.titleFa,
    bodyScale: archSpec.bodyScale,
    headScale: archSpec.headScale,
    primaryTunicHex: roleSpec.primaryTunicHex,
    accentArmorHex: roleSpec.accentArmorHex,
    toolColorHex: roleSpec.toolColorHex,
    hoverOffsetY: archSpec.hoverOffsetY,
    strideFrequency: archSpec.strideFrequency,
    badgeFa: `${archSpec.titleFa} • ${roleSpec.badgeFa}`,
  };
}

export function computeRoleBobOffset(
  timeSec: number,
  strideFrequency: number,
  hoverOffsetY: number,
  phaseOffset?: number
): number {
  const safeTime = Number.isFinite(timeSec) ? timeSec : 0;
  const safeFreq = Number.isFinite(strideFrequency)
    ? Math.max(0, strideFrequency)
    : 2.5;
  const safeHover = Number.isFinite(hoverOffsetY)
    ? Math.max(0, hoverOffsetY)
    : 0;
  const safePhase =
    typeof phaseOffset === 'number' && Number.isFinite(phaseOffset)
      ? phaseOffset
      : 0;

  const angle = safeTime * safeFreq + safePhase;
  if (safeHover > 0) {
    return safeHover + Math.sin(angle) * 0.06;
  }
  return Math.abs(Math.sin(angle)) * 0.045;
}
