import {
  resolveHybridRaceRenderPlan,
  resolveRaceVisualProfile as resolveRegistryRaceVisualProfile,
  type RaceVisualArchetype,
  type ResolvedRaceRenderPlan,
  type ResolveHybridRaceRenderPlanOptions,
} from './raceVisualRegistryEngine';

export type RaceVisualArchetypeId =
  | 'humanoid'
  | 'elven_celestial'
  | 'dwarven_heavy'
  | 'quadruped_beast'
  | 'elemental_spirit'
  | 'insectoid_chitin';

export type RaceVisualFeatureType =
  | 'crown_crest'
  | 'tall_ears_halo'
  | 'horned_helm'
  | 'beast_mane'
  | 'floating_orb'
  | 'chitin_antennae';

export interface RaceVisualProfile {
  archetype: RaceVisualArchetypeId;
  labelFa: string;
  bodyScale: [number, number, number];
  headScale: number;
  strideSpeedMul: number;
  floatsAboveGround: boolean;
  primaryHex: string;
  accentHex: string;
  armorTrimHex: string;
  featureType: RaceVisualFeatureType;
}

const ARCHETYPE_PROFILES: Readonly<Record<RaceVisualArchetypeId, RaceVisualProfile>> = {
  humanoid: {
    archetype: 'humanoid',
    labelFa: 'انسان‌گونه',
    bodyScale: [1.0, 1.0, 1.0],
    headScale: 1.0,
    strideSpeedMul: 1.0,
    floatsAboveGround: false,
    primaryHex: '#2E5B88',
    accentHex: '#D9A441',
    armorTrimHex: '#CBD5E1',
    featureType: 'crown_crest',
  },
  elven_celestial: {
    archetype: 'elven_celestial',
    labelFa: 'الف و آسمانی',
    bodyScale: [0.84, 1.18, 0.84],
    headScale: 0.94,
    strideSpeedMul: 1.16,
    floatsAboveGround: false,
    primaryHex: '#1F6F5B',
    accentHex: '#F4D37B',
    armorTrimHex: '#E8F7EE',
    featureType: 'tall_ears_halo',
  },
  dwarven_heavy: {
    archetype: 'dwarven_heavy',
    labelFa: 'سنگین‌زره و تایتان',
    bodyScale: [1.28, 0.82, 1.24],
    headScale: 1.12,
    strideSpeedMul: 0.82,
    floatsAboveGround: false,
    primaryHex: '#6B3E2E',
    accentHex: '#E07A2F',
    armorTrimHex: '#94A3B8',
    featureType: 'horned_helm',
  },
  quadruped_beast: {
    archetype: 'quadruped_beast',
    labelFa: 'درنده و اساطیری',
    bodyScale: [1.22, 0.94, 1.38],
    headScale: 1.16,
    strideSpeedMul: 1.24,
    floatsAboveGround: false,
    primaryHex: '#7C2D12',
    accentHex: '#DC2626',
    armorTrimHex: '#D6B48A',
    featureType: 'beast_mane',
  },
  elemental_spirit: {
    archetype: 'elemental_spirit',
    labelFa: 'عنصری و کیهانی',
    bodyScale: [0.92, 1.14, 0.92],
    headScale: 0.98,
    strideSpeedMul: 1.08,
    floatsAboveGround: true,
    primaryHex: '#3B2F8F',
    accentHex: '#38BDF8',
    armorTrimHex: '#C4B5FD',
    featureType: 'floating_orb',
  },
  insectoid_chitin: {
    archetype: 'insectoid_chitin',
    labelFa: 'حشره‌گونه و کندو',
    bodyScale: [1.12, 0.92, 1.26],
    headScale: 0.88,
    strideSpeedMul: 1.28,
    floatsAboveGround: false,
    primaryHex: '#365314',
    accentHex: '#A3E635',
    armorTrimHex: '#4D7C0F',
    featureType: 'chitin_antennae',
  },
};

const WEAPON_TINT_BY_ARCHETYPE: Readonly<Record<RaceVisualArchetypeId, string>> = {
  humanoid: '#DCE6F2',
  elven_celestial: '#F7E08B',
  dwarven_heavy: '#F08A3C',
  quadruped_beast: '#E1483B',
  elemental_spirit: '#4EE1FF',
  insectoid_chitin: '#A6F038',
};

/**
 * Deterministic mapping for all 50 canonical race IDs (race_1..race_50)
 * plus genetic base race IDs (human, mantis, titan, starborn).
 */
const RACE_ID_TO_ARCHETYPE: Readonly<Record<string, RaceVisualArchetypeId>> = {
  race_1: 'humanoid',
  race_2: 'elven_celestial',
  race_3: 'quadruped_beast',
  race_4: 'dwarven_heavy',
  race_5: 'elven_celestial',
  race_6: 'elven_celestial',
  race_7: 'humanoid',
  race_8: 'dwarven_heavy',
  race_9: 'dwarven_heavy',
  race_10: 'elven_celestial',
  race_11: 'quadruped_beast',
  race_12: 'elven_celestial',
  race_13: 'dwarven_heavy',
  race_14: 'elemental_spirit',
  race_15: 'quadruped_beast',
  race_16: 'humanoid',
  race_17: 'quadruped_beast',
  race_18: 'elven_celestial',
  race_19: 'quadruped_beast',
  race_20: 'dwarven_heavy',
  race_21: 'humanoid',
  race_22: 'elemental_spirit',
  race_23: 'humanoid',
  race_24: 'humanoid',
  race_25: 'insectoid_chitin',
  race_26: 'dwarven_heavy',
  race_27: 'humanoid',
  race_28: 'elemental_spirit',
  race_29: 'elemental_spirit',
  race_30: 'humanoid',
  race_31: 'elemental_spirit',
  race_32: 'elemental_spirit',
  race_33: 'elemental_spirit',
  race_34: 'elven_celestial',
  race_35: 'elven_celestial',
  race_36: 'elemental_spirit',
  race_37: 'elemental_spirit',
  race_38: 'elemental_spirit',
  race_39: 'quadruped_beast',
  race_40: 'elemental_spirit',
  race_41: 'quadruped_beast',
  race_42: 'quadruped_beast',
  race_43: 'humanoid',
  race_44: 'insectoid_chitin',
  race_45: 'humanoid',
  race_46: 'insectoid_chitin',
  race_47: 'insectoid_chitin',
  race_48: 'dwarven_heavy',
  race_49: 'quadruped_beast',
  race_50: 'elven_celestial',
  human: 'humanoid',
  mantis: 'insectoid_chitin',
  titan: 'dwarven_heavy',
  starborn: 'elemental_spirit',
};

const ARCHETYPE_KEYWORD_RULES: ReadonlyArray<
  readonly [RaceVisualArchetypeId, readonly string[]]
> = [
  [
    'insectoid_chitin',
    [
      'insectoid',
      'insect',
      'swarm',
      'arachnid',
      'spider',
      'mantis',
      'chitin',
      'hive',
      'nanobot',
      'mycelium',
      'fungal',
      'abyssal',
      'حشره',
      'کندو',
      'مانتیس',
      'کیتین',
      'نانوربات',
      'قارچی',
      'میسلیوم',
      'ژرفانشین',
      'دوزیست',
    ],
  ],
  [
    'humanoid',
    [
      'human',
      'hobbit',
      'valkyrie',
      'cyborg',
      'android',
      'synthetic',
      'transhuman',
      'clone',
      'vampire',
      'orbital',
      'radioactive',
      'انسان',
      'هابیت',
      'والکیری',
      'سایبورگ',
      'اندروید',
      'سینتتیک',
      'ترابشر',
      'کلون',
      'لژیون',
      'خونآشام',
      'مداری',
      'رادیواکتیو',
    ],
  ],
  [
    'elemental_spirit',
    [
      'elemental',
      'spirit',
      'ghost',
      'wraith',
      'plasma',
      'quantum',
      'star',
      'astral',
      'nebula',
      'void',
      'crystal',
      'singularity',
      'matrix',
      'horizon',
      'dimension',
      'روح',
      'ارواح',
      'کوانتوم',
      'پلاسما',
      'ستاره',
      'اختری',
      'سحابی',
      'خلاء',
      'بلور',
      'منشوری',
      'تکینگی',
      'ماتریکس',
      'افق رویداد',
      'بعد چهارم',
      'عنصری',
    ],
  ],
  [
    'quadruped_beast',
    [
      'orc',
      'wolf',
      'werewolf',
      'dragon',
      'beast',
      'centaur',
      'phoenix',
      'anubis',
      'lizard',
      'chimera',
      'leviathan',
      'lion',
      'اورک',
      'گرگ',
      'اژدها',
      'درنده',
      'سنتور',
      'قنطورس',
      'ققنوس',
      'آنوبیس',
      'لیزارد',
      'سوسمار',
      'کیمرا',
      'لویاتان',
    ],
  ],
  [
    'dwarven_heavy',
    [
      'dwarf',
      'dwarven',
      'golem',
      'titan',
      'troll',
      'goblin',
      'giant',
      'automaton',
      'mecha',
      'magma',
      'lava',
      'کوتوله',
      'دورف',
      'تایتان',
      'ترول',
      'گابلین',
      'غول',
      'دیو',
      'مکانیکوس',
      'اتوماتون',
      'گدازه',
      'صخره',
    ],
  ],
  [
    'elven_celestial',
    [
      'elf',
      'elven',
      'fairy',
      'fae',
      'angel',
      'celestial',
      'siren',
      'arcane',
      'psionic',
      'dream',
      'aether',
      'solar',
      'sunborn',
      'الف',
      'پریان',
      'فیری',
      'فرشته',
      'سیرن',
      'آرکین',
      'جادوزاده',
      'سایونیک',
      'ذهنخوان',
      'رویا',
      'اثیر',
      'خورشید',
    ],
  ],
];

const PERSIAN_DIGITS: Readonly<Record<string, string>> = {
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

function safeFinite(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function normalizeRaceKey(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[۰-۹]/g, (ch) => PERSIAN_DIGITS[ch] ?? ch)
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\u200c/g, '')
    .replace(/\s+/g, ' ');
}

function cloneSafeProfile(profile: RaceVisualProfile): RaceVisualProfile {
  return {
    archetype: profile.archetype,
    labelFa: profile.labelFa,
    bodyScale: [
      safeFinite(profile.bodyScale[0], 1),
      safeFinite(profile.bodyScale[1], 1),
      safeFinite(profile.bodyScale[2], 1),
    ],
    headScale: safeFinite(profile.headScale, 1),
    strideSpeedMul: safeFinite(profile.strideSpeedMul, 1),
    floatsAboveGround: Boolean(profile.floatsAboveGround),
    primaryHex: profile.primaryHex,
    accentHex: profile.accentHex,
    armorTrimHex: profile.armorTrimHex,
    featureType: profile.featureType,
  };
}

const REGISTRY_TO_LEGACY_ARCHETYPE: Readonly<
  Record<RaceVisualArchetype, RaceVisualArchetypeId>
> = Object.freeze({
  humanoid: 'humanoid',
  winged: 'elven_celestial',
  horned: 'dwarven_heavy',
  aquatic: 'elven_celestial',
  mechanical: 'dwarven_heavy',
  ethereal: 'elemental_spirit',
  beastkin: 'quadruped_beast',
  elemental: 'elemental_spirit',
  draconic: 'quadruped_beast',
  undead: 'humanoid',
});

export function resolveRaceVisualProfile(raceIdOrName?: string): RaceVisualProfile {
  if (typeof raceIdOrName !== 'string' || raceIdOrName.trim().length === 0) {
    return cloneSafeProfile(ARCHETYPE_PROFILES.humanoid);
  }

  const normalized = normalizeRaceKey(raceIdOrName);
  const compactKey = normalized.replace(/[\s-]+/g, '_');

  const directArchetype = RACE_ID_TO_ARCHETYPE[compactKey];
  if (directArchetype) {
    return cloneSafeProfile(ARCHETYPE_PROFILES[directArchetype]);
  }

  // Handle canonical archetype IDs passed directly
  if (compactKey in ARCHETYPE_PROFILES) {
    return cloneSafeProfile(ARCHETYPE_PROFILES[compactKey as RaceVisualArchetypeId]);
  }

  // Keyword matching across English & Persian names (normalized without ZWNJ)
  const stripped = normalized.replace(/\s+/g, '');
  for (const [archetype, keywords] of ARCHETYPE_KEYWORD_RULES) {
    for (const keyword of keywords) {
      if (normalized.includes(keyword) || stripped.includes(keyword)) {
        return cloneSafeProfile(ARCHETYPE_PROFILES[archetype]);
      }
    }
  }

  // Delegate scalable race_51..race_100+ and custom IDs to the canonical Phase 16 registry
  const canonicalProfile = resolveRegistryRaceVisualProfile(raceIdOrName);
  const mappedArchetype = REGISTRY_TO_LEGACY_ARCHETYPE[canonicalProfile.archetype] ?? 'humanoid';
  const base = cloneSafeProfile(ARCHETYPE_PROFILES[mappedArchetype]);
  return {
    ...base,
    primaryHex: canonicalProfile.primaryColorHex,
    accentHex: canonicalProfile.accentColorHex,
    armorTrimHex: canonicalProfile.secondaryColorHex,
  };
}

/**
 * Resolves the canonical Phase 16 hybrid `.glb` / procedural fallback render plan
 * for any race ID or name.
 */
export function resolveCanonicalRaceRenderPlan(
  raceIdOrName?: string | null,
  options?: ResolveHybridRaceRenderPlanOptions,
): ResolvedRaceRenderPlan {
  return resolveHybridRaceRenderPlan(raceIdOrName, options);
}

export function getSoldierWeaponTintHex(archetype: RaceVisualArchetypeId): string {
  return WEAPON_TINT_BY_ARCHETYPE[archetype] ?? WEAPON_TINT_BY_ARCHETYPE.humanoid;
}
