import {
  WILDLIFE_SPECIES,
  type WildlifeBiome,
  type WildlifeBodyType,
  type WildlifeSpecies,
} from '../data/wildlifeSpecies';
import {
  evaluateGlbAssetBudget,
  resolveGlbBudgetPolicy,
  type GlbAssetBudgetPolicy,
  type GlbAssetMetadata,
  type GlbBudgetEvaluation,
} from './sharedRaceAssetCacheEngine';
import { isThermalPresetId, type ThermalPresetId } from './thermalPerformanceEngine';

export type AnimalRarityTier = 'common' | 'uncommon' | 'rare' | 'epic' | 'mythical';

export type AnimalBiomeAffinity =
  | 'forest'
  | 'plains'
  | 'desert'
  | 'tundra'
  | 'volcanic'
  | 'ocean'
  | 'sky'
  | 'mystic';

export type AnimalLocomotionType =
  | 'quadruped'
  | 'avian'
  | 'aquatic'
  | 'serpentine'
  | 'biped_beast'
  | 'floating_spirit';

export type AnimalVisualAssetMode = 'glb_asset' | 'procedural_fallback';

export type AnimalRenderFallbackReason =
  | 'NO_GLB_CONFIGURED'
  | 'GLB_UNAVAILABLE'
  | 'THERMAL_FORCE_PROCEDURAL';

export interface AnimalVisualProfile {
  readonly animalId: string;
  readonly nameFa: string;
  readonly rarity: AnimalRarityTier;
  readonly biome: AnimalBiomeAffinity;
  readonly locomotion: AnimalLocomotionType;
  readonly isMythical: boolean;
  readonly isTameable: boolean;
  readonly primaryColorHex: string;
  readonly secondaryColorHex: string;
  readonly accentColorHex: string;
  readonly scaleMultiplier: number;
  readonly hasWings: boolean;
  readonly hasTail: boolean;
  readonly hasAura: boolean;
  readonly glbPath: string | null;
  readonly maxGlbSizeKb: number;
}

export interface ResolveHybridAnimalRenderPlanOptions {
  readonly availableGlbPaths?: ReadonlySet<string> | ReadonlyArray<string>;
  readonly thermalPresetId?: ThermalPresetId;
  readonly forceProcedural?: boolean;
  readonly glbMetadata?: GlbAssetMetadata;
}

export interface ResolvedAnimalRenderPlan {
  readonly animalId: string;
  readonly mode: AnimalVisualAssetMode;
  readonly glbPath: string | null;
  readonly profile: AnimalVisualProfile;
  readonly fallbackReason?: AnimalRenderFallbackReason;
}

export const DEFAULT_CANONICAL_ANIMAL_ID = 'gray_wolf' as const;
export const MAX_ANIMAL_GLB_SIZE_KB = 500 as const;

const MIN_SCALE_MULTIPLIER = 0.28;
const MAX_SCALE_MULTIPLIER = 2.25;
const MIN_GLB_BUDGET_KB = 120;

export const ANIMAL_RARITY_TIERS: ReadonlyArray<AnimalRarityTier> = Object.freeze([
  'common',
  'uncommon',
  'rare',
  'epic',
  'mythical',
]);

export const ANIMAL_BIOME_AFFINITIES: ReadonlyArray<AnimalBiomeAffinity> = Object.freeze([
  'forest',
  'plains',
  'desert',
  'tundra',
  'volcanic',
  'ocean',
  'sky',
  'mystic',
]);

export const ANIMAL_LOCOMOTION_TYPES: ReadonlyArray<AnimalLocomotionType> = Object.freeze([
  'quadruped',
  'avian',
  'aquatic',
  'serpentine',
  'biped_beast',
  'floating_spirit',
]);

/**
 * Shipped low-poly fauna & mythical beast `.glb` assets currently present in `/public/models/`.
 * Used by runtime callers when checking static availability without network probes.
 */
export const DEFAULT_AVAILABLE_ANIMAL_GLB_PATHS: ReadonlySet<string> = new Set<string>([
  '/models/animal_quadruped.glb',
  '/models/animal_herbivore.glb',
  '/models/animal_bird.glb',
  '/models/animal_aquatic.glb',
  '/models/animal_turtle.glb',
  '/models/dragon_beast.glb',
  '/models/insect_creature.glb',
  '/models/golem_titan.glb',
]);

const VALID_BIOME_SET: ReadonlySet<string> = new Set<string>(ANIMAL_BIOME_AFFINITIES);

const PERSIAN_DIGIT_MAP: Readonly<Record<string, string>> = Object.freeze({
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
});

interface WildlifeVisualOverride {
  readonly rarity?: AnimalRarityTier;
  readonly biome?: AnimalBiomeAffinity;
  readonly locomotion?: AnimalLocomotionType;
  readonly isMythical?: boolean;
  readonly isTameable?: boolean;
  readonly accentColorHex?: string;
  readonly hasWings?: boolean;
  readonly hasTail?: boolean;
  readonly hasAura?: boolean;
  readonly glbPath?: string | null;
  readonly maxGlbSizeKb?: number;
}

/**
 * Curated per-species overrides for canonical `WILDLIFE_SPECIES` IDs so mythical beasts,
 * sky predators, rare fauna, and bespoke `.glb` vs procedural fallback assignments are accurate.
 */
const WILDLIFE_VISUAL_OVERRIDES: Readonly<Record<string, WildlifeVisualOverride>> = Object.freeze({
  // Iconic mythical species already present in WILDLIFE_SPECIES
  phoenix: Object.freeze({
    rarity: 'mythical',
    biome: 'volcanic',
    locomotion: 'avian',
    isMythical: true,
    isTameable: true,
    accentColorHex: '#fef08a',
    hasWings: true,
    hasTail: true,
    hasAura: true,
    glbPath: '/models/animal_bird.glb',
    maxGlbSizeKb: 480,
  }),
  griffin: Object.freeze({
    rarity: 'mythical',
    biome: 'sky',
    locomotion: 'avian',
    isMythical: true,
    isTameable: true,
    accentColorHex: '#fbbf24',
    hasWings: true,
    hasTail: true,
    hasAura: true,
    glbPath: '/models/animal_bird.glb',
    maxGlbSizeKb: 480,
  }),
  abyssal_leviathan: Object.freeze({
    rarity: 'mythical',
    biome: 'ocean',
    locomotion: 'aquatic',
    isMythical: true,
    isTameable: true,
    accentColorHex: '#22d3ee',
    hasWings: false,
    hasTail: true,
    hasAura: true,
    glbPath: '/models/animal_aquatic.glb',
    maxGlbSizeKb: 500,
  }),
  mini_dragon: Object.freeze({
    rarity: 'mythical',
    biome: 'volcanic',
    locomotion: 'avian',
    isMythical: true,
    isTameable: true,
    accentColorHex: '#fb923c',
    hasWings: true,
    hasTail: true,
    hasAura: true,
    glbPath: '/models/dragon_beast.glb',
    maxGlbSizeKb: 480,
  }),
  magma_drake: Object.freeze({
    rarity: 'mythical',
    biome: 'volcanic',
    locomotion: 'avian',
    isMythical: true,
    isTameable: true,
    accentColorHex: '#fde047',
    hasWings: true,
    hasTail: true,
    hasAura: true,
    glbPath: '/models/dragon_beast.glb',
    maxGlbSizeKb: 500,
  }),
  ash_wyvern: Object.freeze({
    rarity: 'mythical',
    biome: 'volcanic',
    locomotion: 'avian',
    isMythical: true,
    isTameable: false,
    accentColorHex: '#f97316',
    hasWings: true,
    hasTail: true,
    hasAura: true,
    glbPath: '/models/dragon_beast.glb',
    maxGlbSizeKb: 480,
  }),

  // Sky-affinity high-altitude birds
  golden_eagle: Object.freeze({
    rarity: 'rare',
    biome: 'sky',
    locomotion: 'avian',
    isTameable: true,
    accentColorHex: '#facc15',
    glbPath: '/models/animal_bird.glb',
    maxGlbSizeKb: 420,
  }),
  peregrine_falcon: Object.freeze({
    rarity: 'uncommon',
    biome: 'sky',
    locomotion: 'avian',
    isTameable: true,
    accentColorHex: '#38bdf8',
    glbPath: '/models/animal_bird.glb',
    maxGlbSizeKb: 380,
  }),
  messenger_pigeon: Object.freeze({
    rarity: 'common',
    biome: 'sky',
    locomotion: 'avian',
    isTameable: true,
    accentColorHex: '#e2e8f0',
    glbPath: '/models/animal_bird.glb',
    maxGlbSizeKb: 340,
  }),
  ocean_albatross: Object.freeze({
    rarity: 'uncommon',
    biome: 'sky',
    locomotion: 'avian',
    accentColorHex: '#7dd3fc',
    glbPath: '/models/animal_bird.glb',
    maxGlbSizeKb: 380,
  }),
  sea_gull: Object.freeze({
    rarity: 'common',
    biome: 'sky',
    locomotion: 'avian',
    accentColorHex: '#fbbf24',
    glbPath: '/models/animal_bird.glb',
    maxGlbSizeKb: 340,
  }),
  frost_hawk: Object.freeze({
    rarity: 'rare',
    biome: 'sky',
    locomotion: 'avian',
    isTameable: true,
    accentColorHex: '#bae6fd',
    hasAura: true,
    glbPath: '/models/animal_bird.glb',
    maxGlbSizeKb: 420,
  }),
  mountain_condor: Object.freeze({
    rarity: 'rare',
    biome: 'sky',
    locomotion: 'avian',
    accentColorHex: '#cbd5e1',
    glbPath: '/models/animal_bird.glb',
    maxGlbSizeKb: 420,
  }),

  // Epic / Rare wild fauna
  frost_mammoth: Object.freeze({
    rarity: 'epic',
    biome: 'tundra',
    isTameable: true,
    accentColorHex: '#bae6fd',
    glbPath: '/models/animal_herbivore.glb',
    maxGlbSizeKb: 480,
  }),
  persian_cheetah: Object.freeze({
    rarity: 'epic',
    biome: 'desert',
    isTameable: true,
    accentColorHex: '#fde047',
    glbPath: '/models/animal_quadruped.glb',
    maxGlbSizeKb: 450,
  }),
  snow_leopard: Object.freeze({
    rarity: 'epic',
    biome: 'tundra',
    isTameable: true,
    accentColorHex: '#93c5fd',
    glbPath: '/models/animal_quadruped.glb',
    maxGlbSizeKb: 450,
  }),
  blue_whale: Object.freeze({
    rarity: 'epic',
    biome: 'ocean',
    accentColorHex: '#38bdf8',
    glbPath: '/models/animal_aquatic.glb',
    maxGlbSizeKb: 480,
  }),
  orca_whale: Object.freeze({
    rarity: 'rare',
    biome: 'tundra',
    accentColorHex: '#e0f2fe',
    glbPath: '/models/animal_aquatic.glb',
    maxGlbSizeKb: 450,
  }),
  narwhal: Object.freeze({
    rarity: 'rare',
    biome: 'tundra',
    accentColorHex: '#7dd3fc',
    glbPath: '/models/animal_aquatic.glb',
    maxGlbSizeKb: 450,
  }),
  great_white_shark: Object.freeze({
    rarity: 'epic',
    biome: 'ocean',
    accentColorHex: '#94a3b8',
    glbPath: '/models/animal_aquatic.glb',
    maxGlbSizeKb: 460,
  }),
  whale_shark: Object.freeze({
    rarity: 'rare',
    biome: 'ocean',
    accentColorHex: '#7dd3fc',
    glbPath: '/models/animal_aquatic.glb',
    maxGlbSizeKb: 460,
  }),
  bioluminescent_jellyfish: Object.freeze({
    rarity: 'rare',
    biome: 'ocean',
    locomotion: 'floating_spirit',
    accentColorHex: '#f0abfc',
    hasTail: true,
    hasAura: true,
    glbPath: null,
    maxGlbSizeKb: 380,
  }),
  thermal_sea_serpent: Object.freeze({
    rarity: 'epic',
    biome: 'volcanic',
    locomotion: 'serpentine',
    accentColorHex: '#fdba74',
    hasAura: true,
    glbPath: null,
    maxGlbSizeKb: 460,
  }),
  magma_salamander: Object.freeze({
    rarity: 'rare',
    biome: 'volcanic',
    isTameable: true,
    accentColorHex: '#fbbf24',
    hasAura: true,
    glbPath: '/models/animal_quadruped.glb',
    maxGlbSizeKb: 420,
  }),
  lava_hound: Object.freeze({
    rarity: 'rare',
    biome: 'volcanic',
    isTameable: true,
    accentColorHex: '#f97316',
    hasAura: true,
    glbPath: '/models/animal_quadruped.glb',
    maxGlbSizeKb: 420,
  }),
  basalt_tortoise: Object.freeze({
    rarity: 'rare',
    biome: 'volcanic',
    accentColorHex: '#fb923c',
    glbPath: '/models/animal_turtle.glb',
    maxGlbSizeKb: 420,
  }),
  emperor_penguin: Object.freeze({
    rarity: 'uncommon',
    biome: 'tundra',
    locomotion: 'biped_beast',
    isTameable: true,
    accentColorHex: '#fbbf24',
    hasWings: true,
    hasTail: true,
    glbPath: '/models/animal_bird.glb',
    maxGlbSizeKb: 380,
  }),
  giant_forest_mantis: Object.freeze({
    rarity: 'rare',
    biome: 'forest',
    locomotion: 'biped_beast',
    accentColorHex: '#4ade80',
    hasWings: true,
    glbPath: '/models/insect_creature.glb',
    maxGlbSizeKb: 400,
  }),
  gray_wolf: Object.freeze({
    rarity: 'common',
    biome: 'forest',
    isTameable: true,
    accentColorHex: '#cbd5e1',
    glbPath: '/models/animal_quadruped.glb',
    maxGlbSizeKb: 350,
  }),
  maned_stag: Object.freeze({
    rarity: 'uncommon',
    biome: 'forest',
    isTameable: true,
    accentColorHex: '#fde68a',
    glbPath: '/models/animal_herbivore.glb',
    maxGlbSizeKb: 380,
  }),
  arctic_fox: Object.freeze({
    rarity: 'uncommon',
    biome: 'tundra',
    isTameable: true,
    accentColorHex: '#bae6fd',
    glbPath: '/models/animal_quadruped.glb',
    maxGlbSizeKb: 360,
  }),
  red_fox: Object.freeze({
    rarity: 'common',
    biome: 'forest',
    isTameable: true,
    accentColorHex: '#fed7aa',
    glbPath: '/models/animal_quadruped.glb',
    maxGlbSizeKb: 350,
  }),
  savanna_lion: Object.freeze({
    rarity: 'rare',
    biome: 'plains',
    isTameable: true,
    accentColorHex: '#fbbf24',
    glbPath: '/models/animal_quadruped.glb',
    maxGlbSizeKb: 420,
  }),
  bengal_tiger: Object.freeze({
    rarity: 'rare',
    biome: 'forest',
    isTameable: true,
    accentColorHex: '#fdba74',
    glbPath: '/models/animal_quadruped.glb',
    maxGlbSizeKb: 420,
  }),
  savanna_elephant: Object.freeze({
    rarity: 'rare',
    biome: 'plains',
    isTameable: true,
    accentColorHex: '#f5f5f4',
    glbPath: '/models/animal_herbivore.glb',
    maxGlbSizeKb: 450,
  }),
  polar_bear: Object.freeze({
    rarity: 'rare',
    biome: 'tundra',
    accentColorHex: '#e0f2fe',
    glbPath: '/models/animal_quadruped.glb',
    maxGlbSizeKb: 430,
  }),
  glacier_bear: Object.freeze({
    rarity: 'epic',
    biome: 'tundra',
    accentColorHex: '#38bdf8',
    hasAura: true,
    glbPath: '/models/animal_quadruped.glb',
    maxGlbSizeKb: 460,
  }),
  royal_peacock: Object.freeze({
    rarity: 'rare',
    biome: 'forest',
    isTameable: true,
    accentColorHex: '#34d399',
    glbPath: '/models/animal_bird.glb',
    maxGlbSizeKb: 400,
  }),
  sand_viper: Object.freeze({
    rarity: 'uncommon',
    biome: 'desert',
    locomotion: 'serpentine',
    glbPath: null,
    maxGlbSizeKb: 360,
  }),
  forest_python: Object.freeze({
    rarity: 'uncommon',
    biome: 'forest',
    locomotion: 'serpentine',
    glbPath: null,
    maxGlbSizeKb: 380,
  }),
  king_cobra: Object.freeze({
    rarity: 'rare',
    biome: 'desert',
    locomotion: 'serpentine',
    accentColorHex: '#facc15',
    glbPath: null,
    maxGlbSizeKb: 400,
  }),
  banded_sea_snake: Object.freeze({
    rarity: 'uncommon',
    biome: 'ocean',
    locomotion: 'serpentine',
    glbPath: null,
    maxGlbSizeKb: 360,
  }),
  electric_eel: Object.freeze({
    rarity: 'rare',
    biome: 'forest',
    locomotion: 'serpentine',
    accentColorHex: '#fde047',
    hasAura: true,
    glbPath: null,
    maxGlbSizeKb: 380,
  }),
  giant_octopus: Object.freeze({
    rarity: 'rare',
    biome: 'ocean',
    locomotion: 'aquatic',
    glbPath: null,
    maxGlbSizeKb: 420,
  }),
  reef_squid: Object.freeze({
    rarity: 'uncommon',
    biome: 'ocean',
    locomotion: 'aquatic',
    hasAura: true,
    glbPath: null,
    maxGlbSizeKb: 380,
  }),
});

/**
 * Curated canonical mythical & exotic creature entries spanning `beastTamingEngine`,
 * `ecologyEngine`, `wildlifeEconomy`, and iconic Persian/world mythical fauna.
 */
const MYTHICAL_AND_EXOTIC_CATALOG: ReadonlyArray<AnimalVisualProfile> = Object.freeze([
  Object.freeze({
    animalId: 'fire_dragon',
    nameFa: 'اژدهای آتشین',
    rarity: 'mythical',
    biome: 'volcanic',
    locomotion: 'avian',
    isMythical: true,
    isTameable: true,
    primaryColorHex: '#991b1b',
    secondaryColorHex: '#450a0a',
    accentColorHex: '#f97316',
    scaleMultiplier: 1.95,
    hasWings: true,
    hasTail: true,
    hasAura: true,
    glbPath: '/models/dragon_beast.glb',
    maxGlbSizeKb: 500,
  }),
  Object.freeze({
    animalId: 'simurgh',
    nameFa: 'سیمرغ',
    rarity: 'mythical',
    biome: 'mystic',
    locomotion: 'avian',
    isMythical: true,
    isTameable: true,
    primaryColorHex: '#0f766e',
    secondaryColorHex: '#d97706',
    accentColorHex: '#fde047',
    scaleMultiplier: 1.85,
    hasWings: true,
    hasTail: true,
    hasAura: true,
    glbPath: null,
    maxGlbSizeKb: 500,
  }),
  Object.freeze({
    animalId: 'leviathan',
    nameFa: 'لویاتان',
    rarity: 'mythical',
    biome: 'ocean',
    locomotion: 'aquatic',
    isMythical: true,
    isTameable: true,
    primaryColorHex: '#0c4a6e',
    secondaryColorHex: '#0f172a',
    accentColorHex: '#38bdf8',
    scaleMultiplier: 2.1,
    hasWings: false,
    hasTail: true,
    hasAura: true,
    glbPath: '/models/animal_aquatic.glb',
    maxGlbSizeKb: 500,
  }),
  Object.freeze({
    animalId: 'unicorn',
    nameFa: 'تک‌شاخ',
    rarity: 'mythical',
    biome: 'mystic',
    locomotion: 'quadruped',
    isMythical: true,
    isTameable: true,
    primaryColorHex: '#f8fafc',
    secondaryColorHex: '#e2e8f0',
    accentColorHex: '#c084fc',
    scaleMultiplier: 1.4,
    hasWings: false,
    hasTail: true,
    hasAura: true,
    glbPath: null,
    maxGlbSizeKb: 480,
  }),
  Object.freeze({
    animalId: 'solar_dragon',
    nameFa: 'اژدهای خورشیدی',
    rarity: 'mythical',
    biome: 'sky',
    locomotion: 'avian',
    isMythical: true,
    isTameable: true,
    primaryColorHex: '#d97706',
    secondaryColorHex: '#92400e',
    accentColorHex: '#fef08a',
    scaleMultiplier: 2.0,
    hasWings: true,
    hasTail: true,
    hasAura: true,
    glbPath: '/models/dragon_beast.glb',
    maxGlbSizeKb: 500,
  }),
  Object.freeze({
    animalId: 'void_behemoth',
    nameFa: 'بهیموث خلأ',
    rarity: 'mythical',
    biome: 'mystic',
    locomotion: 'biped_beast',
    isMythical: true,
    isTameable: true,
    primaryColorHex: '#312e81',
    secondaryColorHex: '#09090b',
    accentColorHex: '#a855f7',
    scaleMultiplier: 2.05,
    hasWings: false,
    hasTail: true,
    hasAura: true,
    glbPath: '/models/golem_titan.glb',
    maxGlbSizeKb: 500,
  }),
  Object.freeze({
    animalId: 'star_phoenix',
    nameFa: 'ققنوس اختر',
    rarity: 'mythical',
    biome: 'sky',
    locomotion: 'avian',
    isMythical: true,
    isTameable: true,
    primaryColorHex: '#4f46e5',
    secondaryColorHex: '#f59e0b',
    accentColorHex: '#fef08a',
    scaleMultiplier: 1.6,
    hasWings: true,
    hasTail: true,
    hasAura: true,
    glbPath: '/models/animal_bird.glb',
    maxGlbSizeKb: 480,
  }),
  Object.freeze({
    animalId: 'aether_stag',
    nameFa: 'گوزن اثیری',
    rarity: 'mythical',
    biome: 'mystic',
    locomotion: 'quadruped',
    isMythical: true,
    isTameable: true,
    primaryColorHex: '#38bdf8',
    secondaryColorHex: '#1e3a8a',
    accentColorHex: '#e0f2fe',
    scaleMultiplier: 1.45,
    hasWings: false,
    hasTail: true,
    hasAura: true,
    glbPath: null,
    maxGlbSizeKb: 460,
  }),
  Object.freeze({
    animalId: 'void_manta',
    nameFa: 'سفره‌ماهی خلأ',
    rarity: 'epic',
    biome: 'mystic',
    locomotion: 'floating_spirit',
    isMythical: false,
    isTameable: false,
    primaryColorHex: '#4c1d95',
    secondaryColorHex: '#1e1b4b',
    accentColorHex: '#22d3ee',
    scaleMultiplier: 1.5,
    hasWings: true,
    hasTail: true,
    hasAura: true,
    glbPath: null,
    maxGlbSizeKb: 450,
  }),
  Object.freeze({
    animalId: 'crystal_drake',
    nameFa: 'اژدهای بلورین',
    rarity: 'mythical',
    biome: 'mystic',
    locomotion: 'avian',
    isMythical: true,
    isTameable: true,
    primaryColorHex: '#0284c7',
    secondaryColorHex: '#6366f1',
    accentColorHex: '#e0f2fe',
    scaleMultiplier: 1.8,
    hasWings: true,
    hasTail: true,
    hasAura: true,
    glbPath: '/models/dragon_beast.glb',
    maxGlbSizeKb: 500,
  }),
  Object.freeze({
    animalId: 'mana_scarab',
    nameFa: 'سوسک ماناخوار',
    rarity: 'rare',
    biome: 'mystic',
    locomotion: 'quadruped',
    isMythical: false,
    isTameable: false,
    primaryColorHex: '#6d28d9',
    secondaryColorHex: '#1e1b4b',
    accentColorHex: '#34d399',
    scaleMultiplier: 0.55,
    hasWings: true,
    hasTail: false,
    hasAura: true,
    glbPath: '/models/insect_creature.glb',
    maxGlbSizeKb: 380,
  }),
  Object.freeze({
    animalId: 'ice_titan',
    nameFa: 'نگهبان تایتان یخی',
    rarity: 'mythical',
    biome: 'tundra',
    locomotion: 'biped_beast',
    isMythical: true,
    isTameable: true,
    primaryColorHex: '#bae6fd',
    secondaryColorHex: '#1e3a8a',
    accentColorHex: '#38bdf8',
    scaleMultiplier: 2.0,
    hasWings: false,
    hasTail: false,
    hasAura: true,
    glbPath: '/models/golem_titan.glb',
    maxGlbSizeKb: 500,
  }),
  Object.freeze({
    animalId: 'pegasus',
    nameFa: 'اسب بالدار پگاسوس',
    rarity: 'mythical',
    biome: 'sky',
    locomotion: 'quadruped',
    isMythical: true,
    isTameable: true,
    primaryColorHex: '#f1f5f9',
    secondaryColorHex: '#cbd5e1',
    accentColorHex: '#38bdf8',
    scaleMultiplier: 1.48,
    hasWings: true,
    hasTail: true,
    hasAura: true,
    glbPath: null,
    maxGlbSizeKb: 480,
  }),
  Object.freeze({
    animalId: 'kitsune_spirit',
    nameFa: 'روباه روحانی نه‌دم',
    rarity: 'mythical',
    biome: 'mystic',
    locomotion: 'floating_spirit',
    isMythical: true,
    isTameable: true,
    primaryColorHex: '#f97316',
    secondaryColorHex: '#fff7ed',
    accentColorHex: '#f472b6',
    scaleMultiplier: 0.95,
    hasWings: false,
    hasTail: true,
    hasAura: true,
    glbPath: null,
    maxGlbSizeKb: 460,
  }),
  Object.freeze({
    animalId: 'thunderbird',
    nameFa: 'پرنده تندر',
    rarity: 'mythical',
    biome: 'sky',
    locomotion: 'avian',
    isMythical: true,
    isTameable: true,
    primaryColorHex: '#1e40af',
    secondaryColorHex: '#0f172a',
    accentColorHex: '#facc15',
    scaleMultiplier: 1.72,
    hasWings: true,
    hasTail: true,
    hasAura: true,
    glbPath: '/models/animal_bird.glb',
    maxGlbSizeKb: 480,
  }),
  Object.freeze({
    animalId: 'seed_beast',
    nameFa: 'نگهبان بذر کیهانی',
    rarity: 'epic',
    biome: 'mystic',
    locomotion: 'biped_beast',
    isMythical: false,
    isTameable: true,
    primaryColorHex: '#047857',
    secondaryColorHex: '#14532d',
    accentColorHex: '#a3e635',
    scaleMultiplier: 1.65,
    hasWings: false,
    hasTail: true,
    hasAura: true,
    glbPath: '/models/golem_titan.glb',
    maxGlbSizeKb: 480,
  }),
]);

/**
 * Common short aliases and cross-module IDs (e.g., `wildlifeEconomy.ts`) mapped to canonical catalog IDs.
 */
const ANIMAL_ID_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  wolf: 'gray_wolf',
  deer: 'maned_stag',
  stag: 'maned_stag',
  eagle: 'golden_eagle',
  camel: 'desert_camel',
  snow_fox: 'arctic_fox',
  desert_fox: 'red_fox',
  fox: 'red_fox',
  whale: 'blue_whale',
  dragon: 'fire_dragon',
  volcano_phoenix: 'phoenix',
  horse: 'arabian_horse',
  cow: 'dairy_cow',
  sheep: 'wool_sheep',
  goat: 'domestic_goat',
  cat: 'domestic_cat',
  dog: 'sheepdog',
  donkey: 'village_donkey',
  yak: 'snow_yak',
  pig: 'farm_pig',
  bear: 'brown_bear',
  lion: 'savanna_lion',
  tiger: 'bengal_tiger',
  elephant: 'savanna_elephant',
  shark: 'great_white_shark',
  dolphin: 'bottlenose_dolphin',
  turtle: 'sea_turtle',
  owl: 'snowy_owl',
  falcon: 'peregrine_falcon',
  raven: 'black_raven',
  penguin: 'emperor_penguin',
  cheetah: 'persian_cheetah',
  gryphon: 'griffin',
  simorgh: 'simurgh',
});

/**
 * Lightweight runtime GLB override map (`canonicalAnimalId -> glbPath | null`).
 * Populated only via `registerAnimalGlbOverride` and reset via `clearAnimalGlbOverrides`.
 */
const animalGlbOverrideRegistry = new Map<string, string | null>();

function normalizeLookupText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[۰-۹]/g, (ch) => PERSIAN_DIGIT_MAP[ch] ?? ch)
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\u200c/g, '')
    .replace(/\s+/g, ' ');
}

function fnv1aHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const unsigned = hash >>> 0;
  return Number.isFinite(unsigned) ? unsigned : 0;
}

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function roundToTwo(value: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const rounded = Math.round(value * 100) / 100;
  return Number.isFinite(rounded) ? rounded : fallback;
}

function toHexByte(channel01: number): string {
  const safe = clampFinite(channel01, 0, 1, 0.5);
  const byte = Math.round(safe * 255);
  return byte.toString(16).padStart(2, '0');
}

function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') {
    return fallback;
  }
  const trimmed = raw.trim().toLowerCase();
  const body = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
  if (/^[0-9a-f]{6}$/.test(body)) {
    return `#${body}`;
  }
  if (/^[0-9a-f]{3}$/.test(body)) {
    return `#${body[0]}${body[0]}${body[1]}${body[1]}${body[2]}${body[2]}`;
  }
  return fallback;
}

function hslToHex(hueDeg: number, saturation: number, lightness: number): string {
  const safeHue = Number.isFinite(hueDeg) ? ((hueDeg % 360) + 360) % 360 : 180;
  const s = clampFinite(saturation, 0, 1, 0.58);
  const l = clampFinite(lightness, 0, 1, 0.48);

  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((safeHue / 60) % 2) - 1));
  const m = l - c / 2;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;

  if (safeHue < 60) {
    r1 = c;
    g1 = x;
  } else if (safeHue < 120) {
    r1 = x;
    g1 = c;
  } else if (safeHue < 180) {
    g1 = c;
    b1 = x;
  } else if (safeHue < 240) {
    g1 = x;
    b1 = c;
  } else if (safeHue < 300) {
    r1 = x;
    b1 = c;
  } else {
    r1 = c;
    b1 = x;
  }

  return `#${toHexByte(r1 + m)}${toHexByte(g1 + m)}${toHexByte(b1 + m)}`;
}

function sanitizeGlbPath(path: string | null | undefined): string | null {
  if (typeof path !== 'string') {
    return null;
  }
  const trimmed = path.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function sanitizeMaxGlbSizeKb(value: number | undefined, fallback: number): number {
  const safeFallback = clampFinite(fallback, MIN_GLB_BUDGET_KB, MAX_ANIMAL_GLB_SIZE_KB, 400);
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return Math.round(safeFallback);
  }
  return Math.round(clampFinite(value, MIN_GLB_BUDGET_KB, MAX_ANIMAL_GLB_SIZE_KB, safeFallback));
}

function mapWildlifeBiome(biome: WildlifeBiome): AnimalBiomeAffinity {
  switch (biome) {
    case 'forest':
      return 'forest';
    case 'grassland':
      return 'plains';
    case 'desert':
      return 'desert';
    case 'snow':
      return 'tundra';
    case 'volcano':
      return 'volcanic';
    case 'ocean':
      return 'ocean';
    default:
      return 'plains';
  }
}

function mapWildlifeLocomotion(species: WildlifeSpecies): AnimalLocomotionType {
  if (species.bodyType === 'serpent') {
    return 'serpentine';
  }
  if (species.habitat === 'air' || species.bodyType === 'bird') {
    return 'avian';
  }
  if (
    species.habitat === 'water' ||
    species.bodyType === 'fish' ||
    species.bodyType === 'shark' ||
    species.bodyType === 'whale'
  ) {
    return 'aquatic';
  }
  return 'quadruped';
}

function deriveDefaultWildlifeGlbPath(
  species: WildlifeSpecies,
  locomotion: AnimalLocomotionType,
): string | null {
  if (species.modelUrl) {
    return sanitizeGlbPath(species.modelUrl);
  }
  if (species.bodyType === 'turtle') {
    return '/models/animal_turtle.glb';
  }
  if (species.bodyType === 'insect') {
    return '/models/insect_creature.glb';
  }
  if (locomotion === 'avian') {
    return '/models/animal_bird.glb';
  }
  if (locomotion === 'aquatic') {
    return '/models/animal_aquatic.glb';
  }
  if (locomotion === 'quadruped') {
    return species.diet === 'herbivore'
      ? '/models/animal_herbivore.glb'
      : '/models/animal_quadruped.glb';
  }
  return null;
}

function deriveDefaultRarity(species: WildlifeSpecies): AnimalRarityTier {
  if (species.isDomestic) {
    return 'common';
  }
  if (species.biome === 'volcano') {
    return 'rare';
  }
  if (species.scale >= 1.55) {
    return 'rare';
  }
  if (species.scale >= 0.85 || species.speed >= 6.0) {
    return 'uncommon';
  }
  return 'common';
}

function deriveMaxGlbSizeKbForRarity(rarity: AnimalRarityTier): number {
  switch (rarity) {
    case 'common':
      return 350;
    case 'uncommon':
      return 400;
    case 'rare':
      return 440;
    case 'epic':
      return 480;
    case 'mythical':
      return MAX_ANIMAL_GLB_SIZE_KB;
  }
}

function deriveAccentHex(speciesId: string, primaryHex: string, secondaryHex: string): string {
  const hash = fnv1aHash(`${speciesId}::${primaryHex}::${secondaryHex}`);
  const hue = hash % 360;
  return hslToHex(hue, 0.72, 0.62);
}

function hasDefaultTail(bodyType: WildlifeBodyType, locomotion: AnimalLocomotionType): boolean {
  if (bodyType === 'crab' || bodyType === 'insect') {
    return false;
  }
  return (
    locomotion === 'quadruped' ||
    locomotion === 'avian' ||
    locomotion === 'aquatic' ||
    locomotion === 'serpentine'
  );
}

function buildProfileFromWildlifeSpecies(species: WildlifeSpecies): AnimalVisualProfile {
  const override = WILDLIFE_VISUAL_OVERRIDES[species.id];
  const locomotion = override?.locomotion ?? mapWildlifeLocomotion(species);
  const biome = override?.biome ?? mapWildlifeBiome(species.biome);
  const rarity = override?.rarity ?? deriveDefaultRarity(species);
  const isMythical = override?.isMythical ?? rarity === 'mythical';
  const isTameable = override?.isTameable ?? (species.isDomestic || isMythical);

  const primaryColorHex = sanitizeHexColor(species.primaryColor, '#64748b');
  const secondaryColorHex = sanitizeHexColor(species.secondaryColor, '#cbd5e1');
  const accentColorHex = sanitizeHexColor(
    override?.accentColorHex ?? deriveAccentHex(species.id, primaryColorHex, secondaryColorHex),
    '#f59e0b',
  );

  const hasWings =
    override?.hasWings ??
    (species.habitat === 'air' || species.bodyType === 'bird' || locomotion === 'avian');
  const hasTail = override?.hasTail ?? hasDefaultTail(species.bodyType, locomotion);
  const hasAura = override?.hasAura ?? isMythical;

  const glbPath =
    override && 'glbPath' in override
      ? sanitizeGlbPath(override.glbPath)
      : deriveDefaultWildlifeGlbPath(species, locomotion);

  const scaleMultiplier = roundToTwo(
    clampFinite(species.scale, MIN_SCALE_MULTIPLIER, MAX_SCALE_MULTIPLIER, 1.0),
    1.0,
  );
  const maxGlbSizeKb = sanitizeMaxGlbSizeKb(
    override?.maxGlbSizeKb,
    deriveMaxGlbSizeKbForRarity(rarity),
  );

  return Object.freeze({
    animalId: species.id.trim().toLowerCase(),
    nameFa: species.name.trim().length > 0 ? species.name.trim() : 'جانور ناشناخته',
    rarity,
    biome,
    locomotion,
    isMythical,
    isTameable,
    primaryColorHex,
    secondaryColorHex,
    accentColorHex,
    scaleMultiplier,
    hasWings,
    hasTail,
    hasAura,
    glbPath,
    maxGlbSizeKb,
  });
}

function buildCanonicalAnimalCatalog(): ReadonlyArray<AnimalVisualProfile> {
  const seenIds = new Set<string>();
  const catalog: AnimalVisualProfile[] = [];

  for (let i = 0; i < WILDLIFE_SPECIES.length; i += 1) {
    const profile = buildProfileFromWildlifeSpecies(WILDLIFE_SPECIES[i]);
    if (!seenIds.has(profile.animalId)) {
      seenIds.add(profile.animalId);
      catalog.push(profile);
    }
  }

  for (let i = 0; i < MYTHICAL_AND_EXOTIC_CATALOG.length; i += 1) {
    const entry = MYTHICAL_AND_EXOTIC_CATALOG[i];
    const safeId = entry.animalId.trim().toLowerCase();
    if (!seenIds.has(safeId)) {
      seenIds.add(safeId);
      catalog.push(
        Object.freeze({
          ...entry,
          animalId: safeId,
          primaryColorHex: sanitizeHexColor(entry.primaryColorHex, '#6366f1'),
          secondaryColorHex: sanitizeHexColor(entry.secondaryColorHex, '#1e1b4b'),
          accentColorHex: sanitizeHexColor(entry.accentColorHex, '#facc15'),
          scaleMultiplier: roundToTwo(
            clampFinite(entry.scaleMultiplier, MIN_SCALE_MULTIPLIER, MAX_SCALE_MULTIPLIER, 1.2),
            1.2,
          ),
          glbPath: sanitizeGlbPath(entry.glbPath),
          maxGlbSizeKb: sanitizeMaxGlbSizeKb(entry.maxGlbSizeKb, MAX_ANIMAL_GLB_SIZE_KB),
        }),
      );
    }
  }

  return Object.freeze(catalog);
}

/**
 * Canonical 100+ animal & mythical creature visual catalog respecting all existing
 * `WILDLIFE_SPECIES`, `BEAST_SPECIES`, `ECOLOGICAL_SPECIES_PROFILES`, and mythical creature IDs.
 */
export const CANONICAL_ANIMAL_CATALOG: ReadonlyArray<AnimalVisualProfile> =
  buildCanonicalAnimalCatalog();

const CATALOG_BY_ID: ReadonlyMap<string, AnimalVisualProfile> = (() => {
  const map = new Map<string, AnimalVisualProfile>();
  for (let i = 0; i < CANONICAL_ANIMAL_CATALOG.length; i += 1) {
    const entry = CANONICAL_ANIMAL_CATALOG[i];
    map.set(entry.animalId, entry);
  }
  return map;
})();

const CATALOG_ID_BY_NORMALIZED_FA_NAME: ReadonlyMap<string, string> = (() => {
  const map = new Map<string, string>();
  for (let i = 0; i < CANONICAL_ANIMAL_CATALOG.length; i += 1) {
    const entry = CANONICAL_ANIMAL_CATALOG[i];
    const normName = normalizeLookupText(entry.nameFa);
    if (!map.has(normName)) {
      map.set(normName, entry.animalId);
    }
  }
  return map;
})();

const ANIMALS_BY_BIOME: Readonly<Record<AnimalBiomeAffinity, ReadonlyArray<AnimalVisualProfile>>> =
  (() => {
    const buckets: Record<AnimalBiomeAffinity, AnimalVisualProfile[]> = {
      forest: [],
      plains: [],
      desert: [],
      tundra: [],
      volcanic: [],
      ocean: [],
      sky: [],
      mystic: [],
    };
    for (let i = 0; i < CANONICAL_ANIMAL_CATALOG.length; i += 1) {
      const entry = CANONICAL_ANIMAL_CATALOG[i];
      buckets[entry.biome].push(entry);
    }
    return Object.freeze({
      forest: Object.freeze(buckets.forest),
      plains: Object.freeze(buckets.plains),
      desert: Object.freeze(buckets.desert),
      tundra: Object.freeze(buckets.tundra),
      volcanic: Object.freeze(buckets.volcanic),
      ocean: Object.freeze(buckets.ocean),
      sky: Object.freeze(buckets.sky),
      mystic: Object.freeze(buckets.mystic),
    });
  })();

const MYTHICAL_ANIMALS_LIST: ReadonlyArray<AnimalVisualProfile> = Object.freeze(
  CANONICAL_ANIMAL_CATALOG.filter((entry) => entry.isMythical),
);

function resolveEffectiveAnimalKey(normalizedId: string): string {
  if (CATALOG_BY_ID.has(normalizedId)) {
    return normalizedId;
  }
  const aliasTarget = ANIMAL_ID_ALIASES[normalizedId];
  if (aliasTarget && CATALOG_BY_ID.has(aliasTarget)) {
    return aliasTarget;
  }
  const byFaName = CATALOG_ID_BY_NORMALIZED_FA_NAME.get(normalizeLookupText(normalizedId));
  if (byFaName) {
    return byFaName;
  }
  return normalizedId;
}

function inferSyntheticAnimalProfile(animalId: string): AnimalVisualProfile {
  const clean = normalizeLookupText(animalId);
  const hash = fnv1aHash(`animal::${animalId}`);
  const hashB = fnv1aHash(`traits::${animalId}`);

  const isMythical =
    clean.includes('phoenix') ||
    clean.includes('dragon') ||
    clean.includes('drake') ||
    clean.includes('wyvern') ||
    clean.includes('griffin') ||
    clean.includes('simurgh') ||
    clean.includes('leviathan') ||
    clean.includes('unicorn') ||
    clean.includes('mythic') ||
    clean.includes('ققنوس') ||
    clean.includes('اژدها') ||
    clean.includes('سیمرغ') ||
    clean.includes('افسانه');

  let biome: AnimalBiomeAffinity =
    ANIMAL_BIOME_AFFINITIES[hash % ANIMAL_BIOME_AFFINITIES.length];
  if (clean.includes('lava') || clean.includes('fire') || clean.includes('magma') || clean.includes('volcan')) {
    biome = 'volcanic';
  } else if (clean.includes('snow') || clean.includes('ice') || clean.includes('frost') || clean.includes('arctic')) {
    biome = 'tundra';
  } else if (clean.includes('sea') || clean.includes('ocean') || clean.includes('aqua') || clean.includes('fish') || clean.includes('whale')) {
    biome = 'ocean';
  } else if (clean.includes('sand') || clean.includes('desert') || clean.includes('dune')) {
    biome = 'desert';
  } else if (clean.includes('sky') || clean.includes('wind') || clean.includes('cloud') || clean.includes('star')) {
    biome = 'sky';
  } else if (clean.includes('void') || clean.includes('aether') || clean.includes('spirit') || clean.includes('mystic')) {
    biome = 'mystic';
  } else if (clean.includes('forest') || clean.includes('wood') || clean.includes('jungle')) {
    biome = 'forest';
  }

  let locomotion: AnimalLocomotionType =
    ANIMAL_LOCOMOTION_TYPES[(hash >>> 4) % ANIMAL_LOCOMOTION_TYPES.length];
  if (clean.includes('bird') || clean.includes('hawk') || clean.includes('eagle') || clean.includes('phoenix') || clean.includes('dragon') || clean.includes('wing')) {
    locomotion = 'avian';
  } else if (biome === 'ocean' || clean.includes('shark') || clean.includes('whale') || clean.includes('leviathan')) {
    locomotion = 'aquatic';
  } else if (clean.includes('snake') || clean.includes('viper') || clean.includes('serpent') || clean.includes('eel')) {
    locomotion = 'serpentine';
  } else if (clean.includes('spirit') || clean.includes('wisp') || clean.includes('jelly')) {
    locomotion = 'floating_spirit';
  } else if (clean.includes('titan') || clean.includes('behemoth') || clean.includes('gorilla')) {
    locomotion = 'biped_beast';
  }

  const rarity: AnimalRarityTier = isMythical
    ? 'mythical'
    : ANIMAL_RARITY_TIERS[(hashB % 4)]; // common..epic

  const primaryHue = hash % 360;
  const primaryColorHex = hslToHex(primaryHue, 0.58, 0.44);
  const secondaryColorHex = hslToHex((primaryHue + 34) % 360, 0.46, 0.32);
  const accentColorHex = hslToHex((primaryHue + 165) % 360, 0.78, 0.6);

  const scaleMultiplier = roundToTwo(
    clampFinite(0.65 + ((hashB % 95) / 100), MIN_SCALE_MULTIPLIER, MAX_SCALE_MULTIPLIER, 1.0),
    1.0,
  );

  const hasWings =
    locomotion === 'avian' || clean.includes('wing') || (isMythical && (hashB & 1) === 0);
  const hasTail = locomotion !== 'floating_spirit' || (hashB & 2) === 0;
  const hasAura = isMythical || biome === 'mystic' || locomotion === 'floating_spirit';

  return Object.freeze({
    animalId,
    nameFa: isMythical ? 'موجود افسانه‌ای ناشناخته' : 'جانور بومی ناشناخته',
    rarity,
    biome,
    locomotion,
    isMythical,
    isTameable: isMythical || (hashB & 4) === 0,
    primaryColorHex,
    secondaryColorHex,
    accentColorHex,
    scaleMultiplier,
    hasWings,
    hasTail,
    hasAura,
    glbPath: null,
    maxGlbSizeKb: deriveMaxGlbSizeKbForRarity(rarity),
  });
}

function isGlbPathAvailable(
  glbPath: string,
  availableGlbPaths: ReadonlySet<string> | ReadonlyArray<string>,
): boolean {
  if (Array.isArray(availableGlbPaths)) {
    return availableGlbPaths.includes(glbPath);
  }
  if (
    availableGlbPaths &&
    typeof (availableGlbPaths as ReadonlySet<string>).has === 'function'
  ) {
    return (availableGlbPaths as ReadonlySet<string>).has(glbPath);
  }
  return false;
}

/**
 * Normalizes any animal identifier by trimming and lowercasing safely,
 * falling back to `DEFAULT_CANONICAL_ANIMAL_ID` (`'gray_wolf'`) when empty or non-string.
 */
export function normalizeAnimalId(animalId?: string | null): string {
  if (typeof animalId !== 'string') {
    return DEFAULT_CANONICAL_ANIMAL_ID;
  }
  const trimmed = animalId.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : DEFAULT_CANONICAL_ANIMAL_ID;
}

/**
 * Registers or clears a runtime `.glb` asset path override for a specific animal ID.
 * Passing a non-empty path enables `'glb_asset'` mode for that animal;
 * passing `null` explicitly forces procedural fallback (`'NO_GLB_CONFIGURED'`).
 */
export function registerAnimalGlbOverride(animalId: string, glbPath: string | null): void {
  if (typeof animalId !== 'string' || animalId.trim().length === 0) {
    return;
  }
  const normalized = normalizeAnimalId(animalId);
  const canonicalKey = resolveEffectiveAnimalKey(normalized);
  const safePath = sanitizeGlbPath(glbPath);

  animalGlbOverrideRegistry.set(canonicalKey, safePath);
  if (normalized !== canonicalKey) {
    animalGlbOverrideRegistry.set(normalized, safePath);
  }
}

/**
 * Clears all runtime `.glb` overrides registered via `registerAnimalGlbOverride`.
 */
export function clearAnimalGlbOverrides(): void {
  animalGlbOverrideRegistry.clear();
}

/**
 * Deterministically resolves a complete, thermal-budget-safe `AnimalVisualProfile`
 * for any canonical animal/mythical creature ID, Persian name, alias, or custom/unknown ID.
 */
export function resolveAnimalVisualProfile(animalId?: string | null): AnimalVisualProfile {
  const normalized = normalizeAnimalId(animalId);
  const effectiveId = resolveEffectiveAnimalKey(normalized);

  const baseProfile =
    CATALOG_BY_ID.get(effectiveId) ?? inferSyntheticAnimalProfile(effectiveId);

  let resolvedGlbPath = baseProfile.glbPath;
  if (animalGlbOverrideRegistry.has(effectiveId)) {
    resolvedGlbPath = animalGlbOverrideRegistry.get(effectiveId) ?? null;
  } else if (animalGlbOverrideRegistry.has(normalized)) {
    resolvedGlbPath = animalGlbOverrideRegistry.get(normalized) ?? null;
  }

  const sanitizedOverridePath = sanitizeGlbPath(resolvedGlbPath);
  if (sanitizedOverridePath === baseProfile.glbPath) {
    return baseProfile;
  }

  return Object.freeze({
    ...baseProfile,
    glbPath: sanitizedOverridePath,
  });
}

/**
 * Resolves the thermal `.glb` budget policy for animal assets (delegates to Wave 4 policy).
 */
export function resolveAnimalGlbBudgetPolicy(presetId?: ThermalPresetId): GlbAssetBudgetPolicy {
  return resolveGlbBudgetPolicy(isThermalPresetId(presetId) ? presetId : undefined);
}

/**
 * Evaluates an animal `.glb` asset's metadata against both the active thermal budget policy
 * and the animal profile's `maxGlbSizeKb` ceiling (`<= 500 KB`).
 */
export function evaluateAnimalGlbBudget(
  animalId: string | null | undefined,
  meta: GlbAssetMetadata,
  presetId?: ThermalPresetId,
): GlbBudgetEvaluation {
  const safePreset = isThermalPresetId(presetId) ? presetId : undefined;
  const baseEval = evaluateGlbAssetBudget(meta, safePreset);
  if (!baseEval.allowed) {
    return baseEval;
  }

  const profile = resolveAnimalVisualProfile(animalId);
  const policy = resolveAnimalGlbBudgetPolicy(safePreset);
  const effectiveCapKb = Math.min(policy.maxFileSizeKb, profile.maxGlbSizeKb);

  if (
    typeof meta.fileSizeKb === 'number' &&
    Number.isFinite(meta.fileSizeKb) &&
    meta.fileSizeKb > effectiveCapKb
  ) {
    return {
      allowed: false,
      reasonCode: 'FILE_TOO_LARGE',
      reasonFa: `حجم مدل جانور «${profile.nameFa}» (${Math.round(meta.fileSizeKb)} کیلوبایت) از سقف مجاز (${effectiveCapKb} کیلوبایت) بیشتر است؛ مدل سبک رویه‌ای جایگزین می‌شود.`,
    };
  }

  return baseEval;
}

/**
 * Resolves the hybrid 3D rendering plan for an animal or mythical creature:
 * - Honors `forceProcedural: true` with `fallbackReason: 'THERMAL_FORCE_PROCEDURAL'`.
 * - Falls back cleanly when no `.glb` is configured (`'NO_GLB_CONFIGURED'`) or unavailable (`'GLB_UNAVAILABLE'`).
 * - Optionally enforces thermal `.glb` budget checks when `glbMetadata` is provided.
 */
export function resolveHybridAnimalRenderPlan(
  animalId: string | null | undefined,
  options?: ResolveHybridAnimalRenderPlanOptions,
): ResolvedAnimalRenderPlan {
  const profile = resolveAnimalVisualProfile(animalId);

  if (options?.forceProcedural === true) {
    return Object.freeze({
      animalId: profile.animalId,
      mode: 'procedural_fallback' as const,
      glbPath: null,
      profile,
      fallbackReason: 'THERMAL_FORCE_PROCEDURAL' as const,
    });
  }

  if (!profile.glbPath) {
    return Object.freeze({
      animalId: profile.animalId,
      mode: 'procedural_fallback' as const,
      glbPath: null,
      profile,
      fallbackReason: 'NO_GLB_CONFIGURED' as const,
    });
  }

  if (options?.availableGlbPaths !== undefined) {
    if (!isGlbPathAvailable(profile.glbPath, options.availableGlbPaths)) {
      return Object.freeze({
        animalId: profile.animalId,
        mode: 'procedural_fallback' as const,
        glbPath: null,
        profile,
        fallbackReason: 'GLB_UNAVAILABLE' as const,
      });
    }
  }

  if (options?.glbMetadata !== undefined) {
    const budget = evaluateAnimalGlbBudget(
      profile.animalId,
      options.glbMetadata,
      options.thermalPresetId,
    );
    if (!budget.allowed) {
      return Object.freeze({
        animalId: profile.animalId,
        mode: 'procedural_fallback' as const,
        glbPath: null,
        profile,
        fallbackReason: 'THERMAL_FORCE_PROCEDURAL' as const,
      });
    }
  }

  return Object.freeze({
    animalId: profile.animalId,
    mode: 'glb_asset' as const,
    glbPath: profile.glbPath,
    profile,
  });
}

/**
 * Returns all canonical animals belonging to a specific `AnimalBiomeAffinity`.
 * Safely returns an empty frozen array for unrecognized biome values.
 */
export function filterAnimalsByBiome(
  biome: AnimalBiomeAffinity,
): ReadonlyArray<AnimalVisualProfile> {
  if (typeof biome !== 'string' || !VALID_BIOME_SET.has(biome)) {
    return Object.freeze([]);
  }
  return ANIMALS_BY_BIOME[biome];
}

/**
 * Returns all canonical mythical creatures (`isMythical === true`) from `CANONICAL_ANIMAL_CATALOG`.
 */
export function getMythicalAnimals(): ReadonlyArray<AnimalVisualProfile> {
  return MYTHICAL_ANIMALS_LIST;
}
