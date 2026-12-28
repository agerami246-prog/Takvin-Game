import { ALL_RACES, type RaceDataItem } from './raceData';
import {
  resolveHybridRaceRenderPlan,
  resolveRaceVisualProfile as resolveRegistryRaceVisualProfile,
  type RaceVisualArchetype,
  type ResolvedRaceRenderPlan,
  type ResolveHybridRaceRenderPlanOptions,
} from '../utils/raceVisualRegistryEngine';

/**
 * Modular Character Rig Contract (Blender-to-Three.js).
 *
 * Defines canonical bone/socket naming, age-stage morphological modifiers,
 * modular slot recipes, and deterministic asset path resolution for
 * `/public/models/characters/<category>/<assetId>.glb`.
 */

export const CHARACTER_SOCKETS = {
  head: 'socket_head',
  hair: 'socket_hair',
  horns: 'socket_horns',
  back: 'socket_back',
  chest: 'socket_chest',
  handR: 'socket_hand_r',
  handL: 'socket_hand_l',
  tail: 'socket_tail',
} as const;

export type CharacterSocketKey = keyof typeof CHARACTER_SOCKETS;
export type CharacterSocketName = (typeof CHARACTER_SOCKETS)[CharacterSocketKey];

export type CharacterAgeStage = 'child' | 'adult' | 'elder';

export interface CharacterAgeStageModifier {
  /** Uniform body scale multiplier applied to the character root. */
  bodyScale: number;
  /** Relative head scale multiplier applied to the head/socket_head node. */
  headScale: number;
  /** Forward torso pitch in radians (positive leans slightly forward). */
  postureTilt: number;
  /** Blend factor [0..1] shifting hair pigment toward silver-gray. */
  hairGrayFactor: number;
}

export const AGE_STAGE_MODIFIERS: Readonly<
  Record<CharacterAgeStage, Readonly<CharacterAgeStageModifier>>
> = Object.freeze({
  child: Object.freeze({
    bodyScale: 0.72,
    headScale: 1.22,
    postureTilt: 0,
    hairGrayFactor: 0,
  }),
  adult: Object.freeze({
    bodyScale: 1.0,
    headScale: 1.0,
    postureTilt: 0,
    hairGrayFactor: 0,
  }),
  elder: Object.freeze({
    bodyScale: 0.94,
    headScale: 0.98,
    postureTilt: 0.14,
    hairGrayFactor: 0.75,
  }),
});

export interface CharacterModularSlots {
  base?: string;
  hair?: string;
  headgear?: string;
  outfit?: string;
  cape?: string;
  weapon?: string;
  accessory?: string;
}

export type CharacterSlotCategory = keyof CharacterModularSlots;

export type CharacterAttachableSlot = Exclude<CharacterSlotCategory, 'base'>;

export const CHARACTER_SLOT_SOCKETS: Readonly<
  Record<CharacterAttachableSlot, CharacterSocketName>
> = Object.freeze({
  hair: CHARACTER_SOCKETS.hair,
  headgear: CHARACTER_SOCKETS.head,
  outfit: CHARACTER_SOCKETS.chest,
  cape: CHARACTER_SOCKETS.back,
  weapon: CHARACTER_SOCKETS.handR,
  accessory: CHARACTER_SOCKETS.handL,
});

export interface CharacterModularRecipe {
  raceId: string;
  jobId: string;
  ageStage: CharacterAgeStage;
  skinColor: string;
  outfitColor: string;
  emissiveColor: string;
  emissiveIntensity: number;
  slots?: CharacterModularSlots;
}

export interface BuildCharacterRecipeParams {
  raceId?: string;
  jobId?: string;
  ageStage?: CharacterAgeStage;
  skinColor?: string;
  outfitColor?: string;
  emissiveColor?: string;
  emissiveIntensity?: number;
  slots?: CharacterModularSlots;
}

export const DEFAULT_CHARACTER_RECIPE: Readonly<
  Omit<CharacterModularRecipe, 'slots'>
> = Object.freeze({
  raceId: 'race_1',
  jobId: 'citizen',
  ageStage: 'adult',
  skinColor: '#e0b899',
  outfitColor: '#3b5998',
  emissiveColor: '#38bdf8',
  emissiveIntensity: 0.35,
});

const VALID_AGE_STAGES: ReadonlySet<string> = new Set<CharacterAgeStage>([
  'child',
  'adult',
  'elder',
]);

const SLOT_KEYS: readonly CharacterSlotCategory[] = [
  'base',
  'hair',
  'headgear',
  'outfit',
  'cape',
  'weapon',
  'accessory',
];

function sanitizeSegment(value: string): string {
  return value.trim().replace(/^\/+|\/+$/g, '');
}

function normalizeNonEmptyString(value: string | undefined, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function normalizeEmissiveIntensity(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(5, Math.max(0, value));
}

function normalizeAgeStage(stage: CharacterAgeStage | undefined): CharacterAgeStage {
  if (typeof stage === 'string' && VALID_AGE_STAGES.has(stage)) {
    return stage as CharacterAgeStage;
  }
  return DEFAULT_CHARACTER_RECIPE.ageStage;
}

function normalizeSlots(
  slots: CharacterModularSlots | undefined,
): CharacterModularSlots | undefined {
  if (!slots) return undefined;

  const cleaned: CharacterModularSlots = {};
  let hasAnySlot = false;

  for (const key of SLOT_KEYS) {
    const raw = slots[key];
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (trimmed.length > 0) {
        cleaned[key] = trimmed;
        hasAnySlot = true;
      }
    }
  }

  return hasAnySlot ? cleaned : undefined;
}

/**
 * Resolves a modular character asset category and ID to its public GLB path.
 */
export function resolveCharacterAssetPath(category: string, assetId: string): string {
  const cleanCategory = sanitizeSegment(category);
  const cleanAssetId = sanitizeSegment(assetId).replace(/\.glb$/i, '');
  return `/models/characters/${cleanCategory}/${cleanAssetId}.glb`;
}

/**
 * Returns a safe copy of the morphological modifiers for a given age stage.
 */
export function getAgeStageModifiers(
  stage: CharacterAgeStage,
): CharacterAgeStageModifier {
  const safeStage = normalizeAgeStage(stage);
  const modifier = AGE_STAGE_MODIFIERS[safeStage];
  return {
    bodyScale: modifier.bodyScale,
    headScale: modifier.headScale,
    postureTilt: modifier.postureTilt,
    hairGrayFactor: modifier.hairGrayFactor,
  };
}

/**
 * Builds a normalized CharacterModularRecipe with safe defaults.
 */
export function buildCharacterRecipe(
  params: BuildCharacterRecipeParams = {},
): CharacterModularRecipe {
  const normalizedSlots = normalizeSlots(params.slots);

  const recipe: CharacterModularRecipe = {
    raceId: normalizeNonEmptyString(params.raceId, DEFAULT_CHARACTER_RECIPE.raceId),
    jobId: normalizeNonEmptyString(params.jobId, DEFAULT_CHARACTER_RECIPE.jobId),
    ageStage: normalizeAgeStage(params.ageStage),
    skinColor: normalizeNonEmptyString(
      params.skinColor,
      DEFAULT_CHARACTER_RECIPE.skinColor,
    ),
    outfitColor: normalizeNonEmptyString(
      params.outfitColor,
      DEFAULT_CHARACTER_RECIPE.outfitColor,
    ),
    emissiveColor: normalizeNonEmptyString(
      params.emissiveColor,
      DEFAULT_CHARACTER_RECIPE.emissiveColor,
    ),
    emissiveIntensity: normalizeEmissiveIntensity(
      params.emissiveIntensity,
      DEFAULT_CHARACTER_RECIPE.emissiveIntensity,
    ),
  };

  if (normalizedSlots) {
    recipe.slots = normalizedSlots;
  }

  return recipe;
}

export interface MapRaceToCharacterRecipeInput {
  /** Canonical race ID (e.g. `race_1`, `race_48`) or race key. */
  raceId?: string;
  /** Legacy race name or identifier passed by scene callers (e.g. Persian name or archetype). */
  race?: string;
  /** Explicit role/job identifier (e.g. `warrior`, `mage`, `farmer`). */
  role?: string;
  /** Alias for `role`. */
  jobId?: string;
  /** Hero class key from existing avatar props. */
  heroClassKey?: 'warrior' | 'mage' | 'researcher' | 'guardian';
  /** Current unit activity used to infer a sensible job fallback. */
  activityMode?: string;
  /** Explicit age stage override (`child` | `adult` | `elder`). */
  ageStage?: CharacterAgeStage;
  /** Optional age stage string or numeric age in years (`<15` child, `>=60` elder). */
  age?: CharacterAgeStage | number;
  /** World-space scale (accepted for caller parity; does not distort ageStage). */
  scale?: number;
  /** Primary outfit / faction color. */
  primaryColor?: string;
  /** Secondary accent / trim color. */
  secondaryColor?: string;
  /** Accent / emissive highlight color (legacy `RaceAvatar3DProps` name). */
  accentColor?: string;
  /** Hero rarity highlight color. */
  rarityColor?: string;
  /** Explicit skin pigment override. */
  skinColor?: string;
  /** Explicit outfit color override. */
  outfitColor?: string;
  /** Explicit emissive accent override. */
  emissiveColor?: string;
  /** Explicit emissive intensity override. */
  emissiveIntensity?: number;
  isHero?: boolean;
  isMercenary?: boolean;
  isEnemy?: boolean;
  isHellLord?: boolean;
  underwaterForm?: string;
  /** Optional explicit modular slot overrides. */
  slots?: CharacterModularSlots;
}

interface RaceVisualPalette {
  baseSlot: string;
  skinColor: string;
  outfitColor: string;
  emissiveColor: string;
  emissiveIntensity: number;
}

const VOLCANIC_RACE_IDS = new Set(['race_48', 'race_15', 'race_35']);
const DARK_ELF_RACE_IDS = new Set(['race_6']);
const ELF_RACE_IDS = new Set(['race_2', 'race_5']);
const DWARF_RACE_IDS = new Set(['race_4', 'race_7']);
const ORC_TITAN_RACE_IDS = new Set(['race_3', 'race_8', 'race_9', 'race_13', 'race_20']);
const DRAGON_VAMPIRE_RACE_IDS = new Set(['race_11', 'race_41', 'race_45', 'race_49']);
const CYBORG_SCIFI_RACE_IDS = new Set([
  'race_21',
  'race_22',
  'race_23',
  'race_24',
  'race_25',
  'race_26',
  'race_27',
  'race_28',
  'race_29',
  'race_30',
]);
const CELESTIAL_COSMIC_RACE_IDS = new Set([
  'race_12',
  'race_14',
  'race_16',
  'race_31',
  'race_32',
  'race_33',
  'race_34',
  'race_36',
  'race_37',
  'race_38',
  'race_39',
  'race_40',
]);
const AQUATIC_RACE_IDS = new Set(['race_18', 'race_47']);

function findMatchingRaceItem(identifier: string): RaceDataItem | undefined {
  const trimmed = identifier.trim();
  if (!trimmed) return undefined;

  const byId = ALL_RACES.find((r) => r.id === trimmed);
  if (byId) return byId;

  const byExactName = ALL_RACES.find((r) => r.name === trimmed);
  if (byExactName) return byExactName;

  return ALL_RACES.find((r) => r.name.includes(trimmed) || trimmed.includes(r.name));
}

function includesAny(haystack: string, needles: readonly string[]): boolean {
  for (let i = 0; i < needles.length; i += 1) {
    if (haystack.includes(needles[i])) return true;
  }
  return false;
}

function resolveRacePalette(
  raceId: string,
  searchText: string,
  options: { isHellLord?: boolean; underwaterForm?: string },
): RaceVisualPalette {
  const lower = searchText.toLowerCase();

  // Volcanic / magma / inferno / phoenix / solar / hell-lord emissive races
  if (
    options.isHellLord ||
    VOLCANIC_RACE_IDS.has(raceId) ||
    includesAny(lower, [
      'volcan',
      'lava',
      'magma',
      'inferno',
      'ember',
      'flame',
      'fire',
      'phoenix',
      'hell',
      'گدازه',
      'آتشفشان',
      'آتشین',
      'آتش',
      'ققنوس',
      'اینفرنو',
      'دوزخ',
      'جهنم',
      'ارباب تاریکی',
      'خورشید',
    ])
  ) {
    const isSolarOrPhoenix =
      raceId === 'race_15' ||
      raceId === 'race_35' ||
      includesAny(lower, ['phoenix', 'ققنوس', 'خورشید']);

    return {
      baseSlot: 'volcanic_base',
      skinColor: isSolarOrPhoenix ? '#d97706' : '#3b2320',
      outfitColor: isSolarOrPhoenix ? '#9a3412' : '#7f1d1d',
      emissiveColor: isSolarOrPhoenix ? '#fbbf24' : '#f97316',
      emissiveIntensity: options.isHellLord ? 1.65 : 1.35,
    };
  }

  // Aquatic / underwater species
  if (
    options.underwaterForm ||
    AQUATIC_RACE_IDS.has(raceId) ||
    includesAny(lower, ['mermaid', 'aquatic', 'siren', 'atlant', 'سیرن', 'سایرن', 'ژرفانشین', 'دوزیست', 'آتلانتی'])
  ) {
    return {
      baseSlot: 'aquatic_base',
      skinColor: '#7dd3fc',
      outfitColor: '#0369a1',
      emissiveColor: '#22d3ee',
      emissiveIntensity: 0.75,
    };
  }

  // Dark elf
  if (
    DARK_ELF_RACE_IDS.has(raceId) ||
    includesAny(lower, ['dark elf', 'dark_elf', 'الف تاریک', 'دارک الف'])
  ) {
    return {
      baseSlot: 'elf_base',
      skinColor: '#6b6485',
      outfitColor: '#312e81',
      emissiveColor: '#c084fc',
      emissiveIntensity: 0.6,
    };
  }

  // High elf / fairy
  if (
    ELF_RACE_IDS.has(raceId) ||
    includesAny(lower, ['elf', 'fae', 'fairy', 'الف', 'پریان', 'فیری'])
  ) {
    return {
      baseSlot: 'elf_base',
      skinColor: '#f1d6c1',
      outfitColor: '#047857',
      emissiveColor: '#34d399',
      emissiveIntensity: 0.45,
    };
  }

  // Cyborg / sci-fi / quantum / matrix
  if (
    CYBORG_SCIFI_RACE_IDS.has(raceId) ||
    includesAny(lower, [
      'cyborg',
      'cyber',
      'android',
      'synth',
      'mech',
      'quantum',
      'matrix',
      'plasma',
      'nano',
      'سایبورگ',
      'سایبر',
      'اندروید',
      'سینتتیک',
      'کوانتوم',
      'ماتریکس',
      'پلاسما',
      'مکانیکوس',
      'نانو',
    ])
  ) {
    return {
      baseSlot: 'cyborg_base',
      skinColor: '#94a3b8',
      outfitColor: '#1e293b',
      emissiveColor: '#22d3ee',
      emissiveIntensity: 0.95,
    };
  }

  // Celestial / angel / cosmic / crystal / spirit
  if (
    CELESTIAL_COSMIC_RACE_IDS.has(raceId) ||
    includesAny(lower, [
      'angel',
      'valkyrie',
      'celestial',
      'star',
      'nebula',
      'crystal',
      'spirit',
      'فرشته',
      'والکیری',
      'ستاره‌زاد',
      'سحابی',
      'بلورزاد',
      'روح',
      'تکینگی',
      'اثیر',
    ])
  ) {
    const isCrystalOrSpirit =
      raceId === 'race_14' ||
      raceId === 'race_37' ||
      includesAny(lower, ['crystal', 'spirit', 'بلورزاد', 'روح']);

    return {
      baseSlot: 'angel_base',
      skinColor: isCrystalOrSpirit ? '#bae6fd' : '#f8fafc',
      outfitColor: isCrystalOrSpirit ? '#0284c7' : '#cbd5e1',
      emissiveColor: isCrystalOrSpirit ? '#38bdf8' : '#fde047',
      emissiveIntensity: 0.85,
    };
  }

  // Dragon / reptilian / vampire / chimera
  if (
    DRAGON_VAMPIRE_RACE_IDS.has(raceId) ||
    includesAny(lower, ['dragon', 'lizard', 'vampire', 'chimera', 'اژدها', 'سوسمار', 'لیزارد', 'خون‌آشام', 'کیمرا'])
  ) {
    const isReptilian = raceId === 'race_41' || includesAny(lower, ['lizard', 'سوسمار', 'لیزارد']);
    return {
      baseSlot: 'dragon_base',
      skinColor: isReptilian ? '#4d7c0f' : '#7f1d1d',
      outfitColor: isReptilian ? '#14532d' : '#450a0a',
      emissiveColor: isReptilian ? '#a3e635' : '#fb7185',
      emissiveIntensity: 0.7,
    };
  }

  // Orc / troll / titan / golem / goblin / demon
  if (
    ORC_TITAN_RACE_IDS.has(raceId) ||
    includesAny(lower, ['orc', 'troll', 'goblin', 'titan', 'golem', 'demon', 'اورک', 'ترول', 'گابلین', 'تایتان', 'غول', 'گولم', 'دیو', 'شیطان'])
  ) {
    const isStone =
      raceId === 'race_9' ||
      raceId === 'race_13' ||
      includesAny(lower, ['troll', 'titan', 'golem', 'ترول', 'تایتان', 'گولم']);
    return {
      baseSlot: 'orc_base',
      skinColor: isStone ? '#6b7280' : '#5c7c4f',
      outfitColor: '#7c2d12',
      emissiveColor: '#f59e0b',
      emissiveIntensity: 0.35,
    };
  }

  // Dwarf / hobbit
  if (
    DWARF_RACE_IDS.has(raceId) ||
    includesAny(lower, ['dwarf', 'hobbit', 'کوتوله', 'دورف', 'هابیت'])
  ) {
    return {
      baseSlot: 'dwarf_base',
      skinColor: '#dca986',
      outfitColor: '#78350f',
      emissiveColor: '#fbbf24',
      emissiveIntensity: 0.3,
    };
  }

  // Standard human / default fallback (race_1 or empty)
  const normalizedRaceId = raceId.trim().toLowerCase();
  const isDefaultHuman =
    normalizedRaceId.length === 0 ||
    normalizedRaceId === 'race_1' ||
    normalizedRaceId === 'human' ||
    includesAny(lower, ['human', 'انسان']);

  if (!isDefaultHuman) {
    const registryProfile = resolveRegistryRaceVisualProfile(normalizedRaceId);
    const baseSlotByArchetype: Readonly<Record<RaceVisualArchetype, string>> = {
      humanoid: 'human_base',
      winged: 'angel_base',
      horned: 'orc_base',
      aquatic: 'aquatic_base',
      mechanical: 'cyborg_base',
      ethereal: 'angel_base',
      beastkin: 'orc_base',
      elemental: 'volcanic_base',
      draconic: 'dragon_base',
      undead: 'elf_base',
    };
    return {
      baseSlot: baseSlotByArchetype[registryProfile.archetype] ?? 'human_base',
      skinColor: registryProfile.secondaryColorHex,
      outfitColor: registryProfile.primaryColorHex,
      emissiveColor: registryProfile.accentColorHex,
      emissiveIntensity: registryProfile.traits.hasAura ? 0.72 : DEFAULT_CHARACTER_RECIPE.emissiveIntensity,
    };
  }

  return {
    baseSlot: 'human_base',
    skinColor: DEFAULT_CHARACTER_RECIPE.skinColor,
    outfitColor: DEFAULT_CHARACTER_RECIPE.outfitColor,
    emissiveColor: DEFAULT_CHARACTER_RECIPE.emissiveColor,
    emissiveIntensity: DEFAULT_CHARACTER_RECIPE.emissiveIntensity,
  };
}

function resolveMappedAgeStage(input: MapRaceToCharacterRecipeInput): CharacterAgeStage {
  if (input.ageStage && VALID_AGE_STAGES.has(input.ageStage)) {
    return input.ageStage;
  }
  if (typeof input.age === 'string' && VALID_AGE_STAGES.has(input.age)) {
    return input.age as CharacterAgeStage;
  }
  if (typeof input.age === 'number' && Number.isFinite(input.age)) {
    if (input.age < 15) return 'child';
    if (input.age >= 60) return 'elder';
    return 'adult';
  }
  return DEFAULT_CHARACTER_RECIPE.ageStage;
}

function resolveMappedJobId(input: MapRaceToCharacterRecipeInput): string {
  const explicit = normalizeNonEmptyString(input.jobId ?? input.role, '');
  if (explicit) return explicit;
  if (input.heroClassKey) return input.heroClassKey;
  if (input.isHellLord) return 'hell_lord';
  if (input.isMercenary) return 'mercenary';
  if (input.isHero) return 'hero';
  if (input.isEnemy) return 'raider';

  const activity = (input.activityMode ?? '').trim().toLowerCase();
  if (activity === 'sword_training' || activity === 'patrol') return 'guard';
  if (activity === 'hunt') return 'hunter';
  if (activity === 'work' || activity === 'carry') return 'worker';
  if (activity === 'swim') return 'swimmer';

  return DEFAULT_CHARACTER_RECIPE.jobId;
}

function resolveDefaultSlotsForJob(
  baseSlot: string,
  jobId: string,
  isHero?: boolean,
): CharacterModularSlots {
  const normalizedJob = jobId.toLowerCase();
  const slots: CharacterModularSlots = {
    base: baseSlot,
    outfit: `${normalizedJob}_outfit`,
  };

  if (normalizedJob === 'warrior' || normalizedJob === 'hero') {
    slots.weapon = 'sword';
  } else if (normalizedJob === 'mage' || normalizedJob === 'archmage') {
    slots.weapon = 'staff';
  } else if (normalizedJob === 'guardian' || normalizedJob === 'guard') {
    slots.weapon = 'spear';
  } else if (normalizedJob === 'mercenary') {
    slots.weapon = 'blade';
  } else if (normalizedJob === 'hell_lord') {
    slots.weapon = 'infernal_scythe';
  } else if (normalizedJob === 'hunter') {
    slots.weapon = 'bow';
  } else if (normalizedJob === 'raider') {
    slots.weapon = 'axe';
  }

  if (
    isHero ||
    normalizedJob === 'hero' ||
    normalizedJob === 'hell_lord' ||
    normalizedJob === 'mercenary' ||
    normalizedJob === 'mage' ||
    normalizedJob === 'guardian'
  ) {
    slots.cape = normalizedJob === 'hell_lord' ? 'infernal_cape' : 'royal_cape';
  }

  return slots;
}

function pickFirstNonEmpty(...candidates: Array<string | undefined>): string | undefined {
  for (let i = 0; i < candidates.length; i += 1) {
    const val = candidates[i];
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed.length > 0) return trimmed;
    }
  }
  return undefined;
}

/**
 * Pure mapper converting legacy race/unit avatar props into a normalized
 * `CharacterModularRecipe` consumed by `<CharacterAssembler />`.
 */
export function mapRaceToCharacterRecipe(
  input: MapRaceToCharacterRecipeInput = {},
): CharacterModularRecipe {
  const rawRaceInput = pickFirstNonEmpty(input.raceId, input.race) ?? '';
  const matchedRace = findMatchingRaceItem(rawRaceInput);

  // Preserve explicit `raceId` strings (e.g. 'race_48', 'volcanic_giant'),
  // while canonicalizing matched Persian names from `race` to their `race_N` ID.
  const resolvedRaceId = input.raceId?.trim()
    ? input.raceId.trim()
    : matchedRace?.id ?? (rawRaceInput || DEFAULT_CHARACTER_RECIPE.raceId);

  const searchText = [rawRaceInput, matchedRace?.id ?? '', matchedRace?.name ?? '']
    .filter(Boolean)
    .join(' ');

  const palette = resolveRacePalette(matchedRace?.id ?? resolvedRaceId, searchText, {
    isHellLord: input.isHellLord,
    underwaterForm: input.underwaterForm,
  });

  const jobId = resolveMappedJobId(input);
  const ageStage = resolveMappedAgeStage(input);

  const skinColor = pickFirstNonEmpty(input.skinColor, palette.skinColor);
  const outfitColor = pickFirstNonEmpty(
    input.outfitColor,
    input.primaryColor,
    palette.outfitColor,
  );
  const emissiveColor = pickFirstNonEmpty(
    input.emissiveColor,
    input.isHero ? input.rarityColor : undefined,
    input.accentColor,
    input.secondaryColor,
    palette.emissiveColor,
  );

  let emissiveIntensity = palette.emissiveIntensity;
  if (typeof input.emissiveIntensity === 'number' && Number.isFinite(input.emissiveIntensity)) {
    emissiveIntensity = input.emissiveIntensity;
  } else {
    if (input.isHero) emissiveIntensity += 0.15;
    if (input.isHellLord) emissiveIntensity = Math.max(emissiveIntensity, 1.5);
  }

  const defaultSlots = resolveDefaultSlotsForJob(palette.baseSlot, jobId, input.isHero);
  const mergedSlots: CharacterModularSlots = input.slots
    ? { ...defaultSlots, ...input.slots }
    : defaultSlots;

  return buildCharacterRecipe({
    raceId: resolvedRaceId,
    jobId,
    ageStage,
    skinColor,
    outfitColor,
    emissiveColor,
    emissiveIntensity,
    slots: mergedSlots,
  });
}

/**
 * Resolves the canonical Phase 16 hybrid `.glb` / procedural fallback render plan
 * for a character rig race ID.
 */
export function resolveCharacterHybridRenderPlan(
  raceId?: string | null,
  options?: ResolveHybridRaceRenderPlanOptions,
): ResolvedRaceRenderPlan {
  return resolveHybridRaceRenderPlan(raceId, options);
}
