import { ALL_RACES } from '../data/raceData';
import type { ThermalPresetId } from './thermalPerformanceEngine';

export type RaceVisualArchetype =
  | 'humanoid'
  | 'winged'
  | 'horned'
  | 'aquatic'
  | 'mechanical'
  | 'ethereal'
  | 'beastkin'
  | 'elemental'
  | 'draconic'
  | 'undead';

export type RaceVisualAssetMode = 'glb_asset' | 'procedural_fallback';

export type RaceRenderFallbackReason =
  | 'NO_GLB_CONFIGURED'
  | 'GLB_UNAVAILABLE'
  | 'THERMAL_FORCE_PROCEDURAL';

export interface RaceVisualTraitSpec {
  readonly hasWings: boolean;
  readonly hasHorns: boolean;
  readonly hasCape: boolean;
  readonly hasArmor: boolean;
  readonly hasAura: boolean;
  readonly scaleMultiplier: number;
}

export interface RaceVisualProfile {
  readonly raceId: string;
  readonly archetype: RaceVisualArchetype;
  readonly primaryColorHex: string;
  readonly secondaryColorHex: string;
  readonly accentColorHex: string;
  readonly traits: RaceVisualTraitSpec;
  readonly glbPath: string | null;
  readonly maxGlbSizeKb: number;
}

export interface ResolveHybridRaceRenderPlanOptions {
  readonly availableGlbPaths?: ReadonlySet<string> | ReadonlyArray<string>;
  readonly thermalPresetId?: ThermalPresetId;
  readonly forceProcedural?: boolean;
}

export interface ResolvedRaceRenderPlan {
  readonly raceId: string;
  readonly mode: RaceVisualAssetMode;
  readonly glbPath: string | null;
  readonly profile: RaceVisualProfile;
  readonly fallbackReason?: RaceRenderFallbackReason;
}

export const DEFAULT_CANONICAL_RACE_ID = 'race_1' as const;
export const MAX_RACE_GLB_SIZE_KB = 500 as const;

const MIN_SCALE_MULTIPLIER = 0.72;
const MAX_SCALE_MULTIPLIER = 1.38;

export const RACE_VISUAL_ARCHETYPES: ReadonlyArray<RaceVisualArchetype> = Object.freeze([
  'humanoid',
  'winged',
  'horned',
  'aquatic',
  'mechanical',
  'ethereal',
  'beastkin',
  'elemental',
  'draconic',
  'undead',
]);

export const CANONICAL_100_RACE_IDS: ReadonlyArray<string> = Object.freeze(
  Array.from({ length: 100 }, (_, index) => `race_${index + 1}`),
);

/**
 * Shipped low-poly character `.glb` assets currently present in `/public/models/`.
 * Used by runtime callers when checking static availability without network probes.
 */
export const DEFAULT_AVAILABLE_RACE_GLB_PATHS: ReadonlySet<string> = new Set<string>([
  '/models/humanoid_base.glb',
  '/models/humanoid_knight.glb',
  '/models/humanoid_elf.glb',
  '/models/humanoid_cyborg.glb',
  '/models/humanoid_mage.glb',
  '/models/angel_winged.glb',
  '/models/dragon_beast.glb',
  '/models/golem_titan.glb',
  '/models/demon_boss.glb',
  '/models/animal_aquatic.glb',
  '/models/insect_creature.glb',
]);

interface CanonicalRaceBlueprint {
  readonly archetype: RaceVisualArchetype;
  readonly primaryColorHex: string;
  readonly secondaryColorHex: string;
  readonly accentColorHex: string;
  readonly traits: RaceVisualTraitSpec;
  readonly glbPath: string | null;
}

interface ArchetypePaletteSeed {
  readonly hueStartDeg: number;
  readonly hueSpanDeg: number;
  readonly saturation: number;
  readonly lightness: number;
  readonly secondaryHueOffsetDeg: number;
  readonly accentHueOffsetDeg: number;
  readonly baseTraits: RaceVisualTraitSpec;
}

const ARCHETYPE_SEEDS: Readonly<Record<RaceVisualArchetype, ArchetypePaletteSeed>> = Object.freeze({
  humanoid: Object.freeze({
    hueStartDeg: 205,
    hueSpanDeg: 40,
    saturation: 0.56,
    lightness: 0.42,
    secondaryHueOffsetDeg: -22,
    accentHueOffsetDeg: -165,
    baseTraits: Object.freeze({
      hasWings: false,
      hasHorns: false,
      hasCape: false,
      hasArmor: true,
      hasAura: false,
      scaleMultiplier: 1.0,
    }),
  }),
  winged: Object.freeze({
    hueStartDeg: 38,
    hueSpanDeg: 36,
    saturation: 0.68,
    lightness: 0.58,
    secondaryHueOffsetDeg: 170,
    accentHueOffsetDeg: 12,
    baseTraits: Object.freeze({
      hasWings: true,
      hasHorns: false,
      hasCape: true,
      hasArmor: false,
      hasAura: true,
      scaleMultiplier: 1.04,
    }),
  }),
  horned: Object.freeze({
    hueStartDeg: 350,
    hueSpanDeg: 34,
    saturation: 0.64,
    lightness: 0.34,
    secondaryHueOffsetDeg: 24,
    accentHueOffsetDeg: 44,
    baseTraits: Object.freeze({
      hasWings: false,
      hasHorns: true,
      hasCape: false,
      hasArmor: true,
      hasAura: false,
      scaleMultiplier: 1.14,
    }),
  }),
  aquatic: Object.freeze({
    hueStartDeg: 175,
    hueSpanDeg: 38,
    saturation: 0.68,
    lightness: 0.44,
    secondaryHueOffsetDeg: 28,
    accentHueOffsetDeg: -18,
    baseTraits: Object.freeze({
      hasWings: false,
      hasHorns: false,
      hasCape: false,
      hasArmor: false,
      hasAura: true,
      scaleMultiplier: 1.02,
    }),
  }),
  mechanical: Object.freeze({
    hueStartDeg: 196,
    hueSpanDeg: 32,
    saturation: 0.34,
    lightness: 0.4,
    secondaryHueOffsetDeg: -16,
    accentHueOffsetDeg: -6,
    baseTraits: Object.freeze({
      hasWings: false,
      hasHorns: false,
      hasCape: false,
      hasArmor: true,
      hasAura: true,
      scaleMultiplier: 1.06,
    }),
  }),
  ethereal: Object.freeze({
    hueStartDeg: 248,
    hueSpanDeg: 52,
    saturation: 0.66,
    lightness: 0.52,
    secondaryHueOffsetDeg: -42,
    accentHueOffsetDeg: -60,
    baseTraits: Object.freeze({
      hasWings: false,
      hasHorns: false,
      hasCape: true,
      hasArmor: false,
      hasAura: true,
      scaleMultiplier: 1.02,
    }),
  }),
  beastkin: Object.freeze({
    hueStartDeg: 20,
    hueSpanDeg: 42,
    saturation: 0.54,
    lightness: 0.38,
    secondaryHueOffsetDeg: 26,
    accentHueOffsetDeg: -14,
    baseTraits: Object.freeze({
      hasWings: false,
      hasHorns: false,
      hasCape: false,
      hasArmor: false,
      hasAura: false,
      scaleMultiplier: 1.1,
    }),
  }),
  elemental: Object.freeze({
    hueStartDeg: 12,
    hueSpanDeg: 46,
    saturation: 0.72,
    lightness: 0.44,
    secondaryHueOffsetDeg: 32,
    accentHueOffsetDeg: 42,
    baseTraits: Object.freeze({
      hasWings: false,
      hasHorns: false,
      hasCape: false,
      hasArmor: true,
      hasAura: true,
      scaleMultiplier: 1.18,
    }),
  }),
  draconic: Object.freeze({
    hueStartDeg: 356,
    hueSpanDeg: 44,
    saturation: 0.7,
    lightness: 0.36,
    secondaryHueOffsetDeg: 34,
    accentHueOffsetDeg: 46,
    baseTraits: Object.freeze({
      hasWings: true,
      hasHorns: true,
      hasCape: false,
      hasArmor: true,
      hasAura: true,
      scaleMultiplier: 1.22,
    }),
  }),
  undead: Object.freeze({
    hueStartDeg: 332,
    hueSpanDeg: 46,
    saturation: 0.58,
    lightness: 0.28,
    secondaryHueOffsetDeg: -40,
    accentHueOffsetDeg: 18,
    baseTraits: Object.freeze({
      hasWings: false,
      hasHorns: false,
      hasCape: true,
      hasArmor: false,
      hasAura: true,
      scaleMultiplier: 1.03,
    }),
  }),
});

/**
 * Curated canonical visual blueprints for all 100 lore-defined races in `ALL_RACES` (`race_1..race_100`).
 * Races with existing low-poly `.glb` assets map directly to them; races awaiting bespoke Blender
 * exports keep `glbPath: null` so the hybrid resolver safely selects `'procedural_fallback'`.
 */
const CANONICAL_100_BLUEPRINTS: Readonly<Record<string, CanonicalRaceBlueprint>> = Object.freeze({
  // Category 1: Fantasy (race_1..race_10)
  race_1: Object.freeze({
    archetype: 'humanoid',
    primaryColorHex: '#2e5b88',
    secondaryColorHex: '#475569',
    accentColorHex: '#d9a441',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: false, scaleMultiplier: 1.0 }),
    glbPath: '/models/humanoid_knight.glb',
  }),
  race_2: Object.freeze({
    archetype: 'humanoid',
    primaryColorHex: '#047857',
    secondaryColorHex: '#d1fae5',
    accentColorHex: '#fbbf24',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: false, hasAura: true, scaleMultiplier: 1.03 }),
    glbPath: '/models/humanoid_elf.glb',
  }),
  race_3: Object.freeze({
    archetype: 'horned',
    primaryColorHex: '#3f6212',
    secondaryColorHex: '#7c2d12',
    accentColorHex: '#ef4444',
    traits: Object.freeze({ hasWings: false, hasHorns: true, hasCape: false, hasArmor: true, hasAura: false, scaleMultiplier: 1.14 }),
    glbPath: '/models/golem_titan.glb',
  }),
  race_4: Object.freeze({
    archetype: 'humanoid',
    primaryColorHex: '#78350f',
    secondaryColorHex: '#64748b',
    accentColorHex: '#f59e0b',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: false, scaleMultiplier: 0.84 }),
    glbPath: '/models/humanoid_knight.glb',
  }),
  race_5: Object.freeze({
    archetype: 'winged',
    primaryColorHex: '#10b981',
    secondaryColorHex: '#f0fdf4',
    accentColorHex: '#fde047',
    traits: Object.freeze({ hasWings: true, hasHorns: false, hasCape: false, hasArmor: false, hasAura: true, scaleMultiplier: 0.82 }),
    glbPath: '/models/angel_winged.glb',
  }),
  race_6: Object.freeze({
    archetype: 'humanoid',
    primaryColorHex: '#312e81',
    secondaryColorHex: '#1e1b4b',
    accentColorHex: '#c084fc',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: true, hasAura: true, scaleMultiplier: 1.02 }),
    glbPath: '/models/humanoid_elf.glb',
  }),
  race_7: Object.freeze({
    archetype: 'humanoid',
    primaryColorHex: '#4d7c0f',
    secondaryColorHex: '#a16207',
    accentColorHex: '#fcd34d',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: false, hasAura: false, scaleMultiplier: 0.8 }),
    glbPath: '/models/humanoid_base.glb',
  }),
  race_8: Object.freeze({
    archetype: 'horned',
    primaryColorHex: '#65a30d',
    secondaryColorHex: '#713f12',
    accentColorHex: '#fb923c',
    traits: Object.freeze({ hasWings: false, hasHorns: true, hasCape: false, hasArmor: true, hasAura: false, scaleMultiplier: 0.84 }),
    glbPath: '/models/humanoid_base.glb',
  }),
  race_9: Object.freeze({
    archetype: 'elemental',
    primaryColorHex: '#57534e',
    secondaryColorHex: '#3f3f46',
    accentColorHex: '#a3e635',
    traits: Object.freeze({ hasWings: false, hasHorns: true, hasCape: false, hasArmor: true, hasAura: false, scaleMultiplier: 1.22 }),
    glbPath: '/models/golem_titan.glb',
  }),
  race_10: Object.freeze({
    archetype: 'ethereal',
    primaryColorHex: '#4c1d95',
    secondaryColorHex: '#1e1b4b',
    accentColorHex: '#38bdf8',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: false, hasAura: true, scaleMultiplier: 1.0 }),
    glbPath: '/models/humanoid_mage.glb',
  }),

  // Category 2: Mythic (race_11..race_20)
  race_11: Object.freeze({
    archetype: 'draconic',
    primaryColorHex: '#991b1b',
    secondaryColorHex: '#450a0a',
    accentColorHex: '#f97316',
    traits: Object.freeze({ hasWings: true, hasHorns: true, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 1.26 }),
    glbPath: '/models/dragon_beast.glb',
  }),
  race_12: Object.freeze({
    archetype: 'winged',
    primaryColorHex: '#f1f5f9',
    secondaryColorHex: '#cbd5e1',
    accentColorHex: '#facc15',
    traits: Object.freeze({ hasWings: true, hasHorns: false, hasCape: true, hasArmor: true, hasAura: true, scaleMultiplier: 1.08 }),
    glbPath: '/models/angel_winged.glb',
  }),
  race_13: Object.freeze({
    archetype: 'elemental',
    primaryColorHex: '#64748b',
    secondaryColorHex: '#334155',
    accentColorHex: '#38bdf8',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 1.3 }),
    glbPath: '/models/golem_titan.glb',
  }),
  race_14: Object.freeze({
    archetype: 'ethereal',
    primaryColorHex: '#38bdf8',
    secondaryColorHex: '#1e3a8a',
    accentColorHex: '#e0f2fe',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: false, hasAura: true, scaleMultiplier: 1.02 }),
    glbPath: '/models/humanoid_mage.glb',
  }),
  race_15: Object.freeze({
    archetype: 'winged',
    primaryColorHex: '#ea580c',
    secondaryColorHex: '#7c2d12',
    accentColorHex: '#fde047',
    traits: Object.freeze({ hasWings: true, hasHorns: false, hasCape: false, hasArmor: false, hasAura: true, scaleMultiplier: 1.06 }),
    glbPath: '/models/angel_winged.glb',
  }),
  race_16: Object.freeze({
    archetype: 'winged',
    primaryColorHex: '#1d4ed8',
    secondaryColorHex: '#e2e8f0',
    accentColorHex: '#fbbf24',
    traits: Object.freeze({ hasWings: true, hasHorns: false, hasCape: true, hasArmor: true, hasAura: false, scaleMultiplier: 1.05 }),
    glbPath: '/models/angel_winged.glb',
  }),
  race_17: Object.freeze({
    archetype: 'beastkin',
    primaryColorHex: '#92400e',
    secondaryColorHex: '#451a03',
    accentColorHex: '#f59e0b',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: true, hasAura: false, scaleMultiplier: 1.16 }),
    glbPath: null,
  }),
  race_18: Object.freeze({
    archetype: 'aquatic',
    primaryColorHex: '#0284c7',
    secondaryColorHex: '#0f766e',
    accentColorHex: '#67e8f9',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: false, hasAura: true, scaleMultiplier: 1.0 }),
    glbPath: '/models/animal_aquatic.glb',
  }),
  race_19: Object.freeze({
    archetype: 'undead',
    primaryColorHex: '#1e1b4b',
    secondaryColorHex: '#78350f',
    accentColorHex: '#fbbf24',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: true, hasAura: true, scaleMultiplier: 1.08 }),
    glbPath: '/models/humanoid_mage.glb',
  }),
  race_20: Object.freeze({
    archetype: 'horned',
    primaryColorHex: '#cbd5e1',
    secondaryColorHex: '#475569',
    accentColorHex: '#ef4444',
    traits: Object.freeze({ hasWings: false, hasHorns: true, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 1.26 }),
    glbPath: '/models/demon_boss.glb',
  }),

  // Category 3: Sci-Fi (race_21..race_30)
  race_21: Object.freeze({
    archetype: 'mechanical',
    primaryColorHex: '#334155',
    secondaryColorHex: '#0f172a',
    accentColorHex: '#22d3ee',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 1.04 }),
    glbPath: '/models/humanoid_cyborg.glb',
  }),
  race_22: Object.freeze({
    archetype: 'ethereal',
    primaryColorHex: '#6366f1',
    secondaryColorHex: '#1e1b4b',
    accentColorHex: '#22d3ee',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: false, hasAura: true, scaleMultiplier: 1.02 }),
    glbPath: '/models/humanoid_cyborg.glb',
  }),
  race_23: Object.freeze({
    archetype: 'mechanical',
    primaryColorHex: '#64748b',
    secondaryColorHex: '#1e293b',
    accentColorHex: '#38bdf8',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: false, scaleMultiplier: 1.02 }),
    glbPath: '/models/humanoid_cyborg.glb',
  }),
  race_24: Object.freeze({
    archetype: 'mechanical',
    primaryColorHex: '#1d4ed8',
    secondaryColorHex: '#0f172a',
    accentColorHex: '#60a5fa',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: true, hasAura: true, scaleMultiplier: 1.02 }),
    glbPath: '/models/humanoid_cyborg.glb',
  }),
  race_25: Object.freeze({
    archetype: 'mechanical',
    primaryColorHex: '#0f766e',
    secondaryColorHex: '#134e4a',
    accentColorHex: '#34d399',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 0.96 }),
    glbPath: '/models/insect_creature.glb',
  }),
  race_26: Object.freeze({
    archetype: 'mechanical',
    primaryColorHex: '#92400e',
    secondaryColorHex: '#44403c',
    accentColorHex: '#fbbf24',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: false, scaleMultiplier: 1.14 }),
    glbPath: '/models/golem_titan.glb',
  }),
  race_27: Object.freeze({
    archetype: 'humanoid',
    primaryColorHex: '#475569',
    secondaryColorHex: '#1e293b',
    accentColorHex: '#ef4444',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: false, scaleMultiplier: 1.0 }),
    glbPath: '/models/humanoid_cyborg.glb',
  }),
  race_28: Object.freeze({
    archetype: 'mechanical',
    primaryColorHex: '#065f46',
    secondaryColorHex: '#022c22',
    accentColorHex: '#4ade80',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: false, hasAura: true, scaleMultiplier: 1.0 }),
    glbPath: '/models/humanoid_cyborg.glb',
  }),
  race_29: Object.freeze({
    archetype: 'mechanical',
    primaryColorHex: '#1e3a8a',
    secondaryColorHex: '#172554',
    accentColorHex: '#38bdf8',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 1.12 }),
    glbPath: '/models/golem_titan.glb',
  }),
  race_30: Object.freeze({
    archetype: 'mechanical',
    primaryColorHex: '#0369a1',
    secondaryColorHex: '#334155',
    accentColorHex: '#fde047',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: true, hasAura: false, scaleMultiplier: 1.04 }),
    glbPath: '/models/humanoid_cyborg.glb',
  }),

  // Category 4: Cosmic (race_31..race_40)
  race_31: Object.freeze({
    archetype: 'ethereal',
    primaryColorHex: '#4f46e5',
    secondaryColorHex: '#1e1b4b',
    accentColorHex: '#fde047',
    traits: Object.freeze({ hasWings: true, hasHorns: false, hasCape: false, hasArmor: false, hasAura: true, scaleMultiplier: 1.06 }),
    glbPath: '/models/angel_winged.glb',
  }),
  race_32: Object.freeze({
    archetype: 'ethereal',
    primaryColorHex: '#18181b',
    secondaryColorHex: '#3b0764',
    accentColorHex: '#c084fc',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: true, hasAura: true, scaleMultiplier: 1.1 }),
    glbPath: '/models/demon_boss.glb',
  }),
  race_33: Object.freeze({
    archetype: 'ethereal',
    primaryColorHex: '#7e22ce',
    secondaryColorHex: '#312e81',
    accentColorHex: '#f472b6',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: false, hasAura: true, scaleMultiplier: 1.04 }),
    glbPath: '/models/angel_winged.glb',
  }),
  race_34: Object.freeze({
    archetype: 'ethereal',
    primaryColorHex: '#8b5cf6',
    secondaryColorHex: '#4c1d95',
    accentColorHex: '#a5f3fc',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: false, hasAura: true, scaleMultiplier: 1.0 }),
    glbPath: '/models/angel_winged.glb',
  }),
  race_35: Object.freeze({
    archetype: 'elemental',
    primaryColorHex: '#d97706',
    secondaryColorHex: '#9a3412',
    accentColorHex: '#fef08a',
    traits: Object.freeze({ hasWings: true, hasHorns: false, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 1.08 }),
    glbPath: '/models/angel_winged.glb',
  }),
  race_36: Object.freeze({
    archetype: 'horned',
    primaryColorHex: '#1f1635',
    secondaryColorHex: '#09090b',
    accentColorHex: '#a855f7',
    traits: Object.freeze({ hasWings: false, hasHorns: true, hasCape: true, hasArmor: false, hasAura: true, scaleMultiplier: 1.08 }),
    glbPath: '/models/demon_boss.glb',
  }),
  race_37: Object.freeze({
    archetype: 'elemental',
    primaryColorHex: '#0284c7',
    secondaryColorHex: '#7dd3fc',
    accentColorHex: '#f0abfc',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 1.1 }),
    glbPath: '/models/golem_titan.glb',
  }),
  race_38: Object.freeze({
    archetype: 'ethereal',
    primaryColorHex: '#0f766e',
    secondaryColorHex: '#1e1b4b',
    accentColorHex: '#2dd4bf',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: false, hasAura: true, scaleMultiplier: 1.02 }),
    glbPath: '/models/humanoid_cyborg.glb',
  }),
  race_39: Object.freeze({
    archetype: 'aquatic',
    primaryColorHex: '#1e3a8a',
    secondaryColorHex: '#0c4a6e',
    accentColorHex: '#38bdf8',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 1.28 }),
    glbPath: '/models/dragon_beast.glb',
  }),
  race_40: Object.freeze({
    archetype: 'ethereal',
    primaryColorHex: '#312e81',
    secondaryColorHex: '#020617',
    accentColorHex: '#818cf8',
    traits: Object.freeze({ hasWings: true, hasHorns: false, hasCape: true, hasArmor: false, hasAura: true, scaleMultiplier: 1.08 }),
    glbPath: '/models/angel_winged.glb',
  }),

  // Category 5: Mutant (race_41..race_50)
  race_41: Object.freeze({
    archetype: 'draconic',
    primaryColorHex: '#3f6212',
    secondaryColorHex: '#14532d',
    accentColorHex: '#a3e635',
    traits: Object.freeze({ hasWings: false, hasHorns: true, hasCape: false, hasArmor: true, hasAura: false, scaleMultiplier: 1.08 }),
    glbPath: '/models/dragon_beast.glb',
  }),
  race_42: Object.freeze({
    archetype: 'beastkin',
    primaryColorHex: '#57534e',
    secondaryColorHex: '#7f1d1d',
    accentColorHex: '#ef4444',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: false, hasAura: false, scaleMultiplier: 1.14 }),
    glbPath: null,
  }),
  race_43: Object.freeze({
    archetype: 'humanoid',
    primaryColorHex: '#365314',
    secondaryColorHex: '#3f3f46',
    accentColorHex: '#bef264',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 1.0 }),
    glbPath: '/models/humanoid_base.glb',
  }),
  race_44: Object.freeze({
    archetype: 'beastkin',
    primaryColorHex: '#4d7c0f',
    secondaryColorHex: '#1a2e05',
    accentColorHex: '#a3e635',
    traits: Object.freeze({ hasWings: true, hasHorns: false, hasCape: false, hasArmor: true, hasAura: false, scaleMultiplier: 1.04 }),
    glbPath: '/models/insect_creature.glb',
  }),
  race_45: Object.freeze({
    archetype: 'undead',
    primaryColorHex: '#4c0519',
    secondaryColorHex: '#18181b',
    accentColorHex: '#e11d48',
    traits: Object.freeze({ hasWings: true, hasHorns: false, hasCape: true, hasArmor: false, hasAura: true, scaleMultiplier: 1.04 }),
    glbPath: '/models/humanoid_mage.glb',
  }),
  race_46: Object.freeze({
    archetype: 'elemental',
    primaryColorHex: '#6d28d9',
    secondaryColorHex: '#14532d',
    accentColorHex: '#34d399',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: false, hasAura: true, scaleMultiplier: 0.96 }),
    glbPath: null,
  }),
  race_47: Object.freeze({
    archetype: 'aquatic',
    primaryColorHex: '#115e59',
    secondaryColorHex: '#0f172a',
    accentColorHex: '#2dd4bf',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: false, scaleMultiplier: 1.04 }),
    glbPath: '/models/animal_aquatic.glb',
  }),
  race_48: Object.freeze({
    archetype: 'elemental',
    primaryColorHex: '#7f1d1d',
    secondaryColorHex: '#292524',
    accentColorHex: '#f97316',
    traits: Object.freeze({ hasWings: false, hasHorns: true, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 1.24 }),
    glbPath: '/models/golem_titan.glb',
  }),
  race_49: Object.freeze({
    archetype: 'winged',
    primaryColorHex: '#b45309',
    secondaryColorHex: '#7f1d1d',
    accentColorHex: '#fbbf24',
    traits: Object.freeze({ hasWings: true, hasHorns: true, hasCape: false, hasArmor: false, hasAura: false, scaleMultiplier: 1.18 }),
    glbPath: '/models/dragon_beast.glb',
  }),
  race_50: Object.freeze({
    archetype: 'ethereal',
    primaryColorHex: '#5b21b6',
    secondaryColorHex: '#1e1b4b',
    accentColorHex: '#e879f9',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: false, hasAura: true, scaleMultiplier: 1.0 }),
    glbPath: '/models/humanoid_mage.glb',
  }),

  // Category 1 Wave 2: Fantasy (race_51..race_60)
  race_51: Object.freeze({
    archetype: 'humanoid',
    primaryColorHex: '#15803d',
    secondaryColorHex: '#14532d',
    accentColorHex: '#86efac',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: false, hasAura: false, scaleMultiplier: 1.01 }),
    glbPath: '/models/humanoid_elf.glb',
  }),
  race_52: Object.freeze({
    archetype: 'humanoid',
    primaryColorHex: '#0e7490',
    secondaryColorHex: '#334155',
    accentColorHex: '#f59e0b',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 0.78 }),
    glbPath: '/models/humanoid_base.glb',
  }),
  race_53: Object.freeze({
    archetype: 'horned',
    primaryColorHex: '#7c2d12',
    secondaryColorHex: '#451a03',
    accentColorHex: '#facc15',
    traits: Object.freeze({ hasWings: false, hasHorns: true, hasCape: false, hasArmor: true, hasAura: false, scaleMultiplier: 1.24 }),
    glbPath: '/models/golem_titan.glb',
  }),
  race_54: Object.freeze({
    archetype: 'horned',
    primaryColorHex: '#65a30d',
    secondaryColorHex: '#854d0e',
    accentColorHex: '#fde047',
    traits: Object.freeze({ hasWings: false, hasHorns: true, hasCape: true, hasArmor: false, hasAura: false, scaleMultiplier: 0.96 }),
    glbPath: '/models/humanoid_elf.glb',
  }),
  race_55: Object.freeze({
    archetype: 'elemental',
    primaryColorHex: '#166534',
    secondaryColorHex: '#422006',
    accentColorHex: '#4ade80',
    traits: Object.freeze({ hasWings: false, hasHorns: true, hasCape: false, hasArmor: false, hasAura: true, scaleMultiplier: 1.08 }),
    glbPath: null,
  }),
  race_56: Object.freeze({
    archetype: 'draconic',
    primaryColorHex: '#9a3412',
    secondaryColorHex: '#44403c',
    accentColorHex: '#fbbf24',
    traits: Object.freeze({ hasWings: false, hasHorns: true, hasCape: false, hasArmor: true, hasAura: false, scaleMultiplier: 0.82 }),
    glbPath: '/models/dragon_beast.glb',
  }),
  race_57: Object.freeze({
    archetype: 'horned',
    primaryColorHex: '#475569',
    secondaryColorHex: '#334155',
    accentColorHex: '#93c5fd',
    traits: Object.freeze({ hasWings: false, hasHorns: true, hasCape: true, hasArmor: true, hasAura: false, scaleMultiplier: 1.28 }),
    glbPath: '/models/golem_titan.glb',
  }),
  race_58: Object.freeze({
    archetype: 'winged',
    primaryColorHex: '#0f766e',
    secondaryColorHex: '#1e293b',
    accentColorHex: '#5eead4',
    traits: Object.freeze({ hasWings: true, hasHorns: false, hasCape: false, hasArmor: false, hasAura: false, scaleMultiplier: 0.98 }),
    glbPath: '/models/angel_winged.glb',
  }),
  race_59: Object.freeze({
    archetype: 'winged',
    primaryColorHex: '#52525b',
    secondaryColorHex: '#27272a',
    accentColorHex: '#38bdf8',
    traits: Object.freeze({ hasWings: true, hasHorns: true, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 1.12 }),
    glbPath: '/models/demon_boss.glb',
  }),
  race_60: Object.freeze({
    archetype: 'undead',
    primaryColorHex: '#312e81',
    secondaryColorHex: '#18181b',
    accentColorHex: '#22d3ee',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: false, hasAura: true, scaleMultiplier: 1.04 }),
    glbPath: '/models/humanoid_mage.glb',
  }),

  // Category 2 Wave 2: Mythic (race_61..race_70)
  race_61: Object.freeze({
    archetype: 'winged',
    primaryColorHex: '#0284c7',
    secondaryColorHex: '#0f766e',
    accentColorHex: '#fde047',
    traits: Object.freeze({ hasWings: true, hasHorns: false, hasCape: true, hasArmor: false, hasAura: true, scaleMultiplier: 1.1 }),
    glbPath: '/models/angel_winged.glb',
  }),
  race_62: Object.freeze({
    archetype: 'beastkin',
    primaryColorHex: '#ea580c',
    secondaryColorHex: '#fef3c7',
    accentColorHex: '#f43f5e',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: false, hasAura: true, scaleMultiplier: 0.98 }),
    glbPath: null,
  }),
  race_63: Object.freeze({
    archetype: 'winged',
    primaryColorHex: '#b45309',
    secondaryColorHex: '#f8fafc',
    accentColorHex: '#facc15',
    traits: Object.freeze({ hasWings: true, hasHorns: false, hasCape: false, hasArmor: true, hasAura: false, scaleMultiplier: 1.16 }),
    glbPath: '/models/angel_winged.glb',
  }),
  race_64: Object.freeze({
    archetype: 'aquatic',
    primaryColorHex: '#047857',
    secondaryColorHex: '#064e3b',
    accentColorHex: '#34d399',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 1.12 }),
    glbPath: '/models/animal_aquatic.glb',
  }),
  race_65: Object.freeze({
    archetype: 'winged',
    primaryColorHex: '#dc2626',
    secondaryColorHex: '#92400e',
    accentColorHex: '#fde047',
    traits: Object.freeze({ hasWings: true, hasHorns: false, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 1.14 }),
    glbPath: '/models/angel_winged.glb',
  }),
  race_66: Object.freeze({
    archetype: 'beastkin',
    primaryColorHex: '#a16207',
    secondaryColorHex: '#451a03',
    accentColorHex: '#38bdf8',
    traits: Object.freeze({ hasWings: true, hasHorns: false, hasCape: true, hasArmor: true, hasAura: true, scaleMultiplier: 1.18 }),
    glbPath: null,
  }),
  race_67: Object.freeze({
    archetype: 'horned',
    primaryColorHex: '#b91c1c',
    secondaryColorHex: '#1f2937',
    accentColorHex: '#fb923c',
    traits: Object.freeze({ hasWings: false, hasHorns: true, hasCape: false, hasArmor: true, hasAura: false, scaleMultiplier: 1.2 }),
    glbPath: '/models/demon_boss.glb',
  }),
  race_68: Object.freeze({
    archetype: 'aquatic',
    primaryColorHex: '#0369a1',
    secondaryColorHex: '#1e3a8a',
    accentColorHex: '#7dd3fc',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: true, hasAura: false, scaleMultiplier: 1.06 }),
    glbPath: '/models/animal_aquatic.glb',
  }),
  race_69: Object.freeze({
    archetype: 'winged',
    primaryColorHex: '#e2e8f0',
    secondaryColorHex: '#94a3b8',
    accentColorHex: '#38bdf8',
    traits: Object.freeze({ hasWings: true, hasHorns: false, hasCape: true, hasArmor: false, hasAura: true, scaleMultiplier: 1.08 }),
    glbPath: '/models/angel_winged.glb',
  }),
  race_70: Object.freeze({
    archetype: 'horned',
    primaryColorHex: '#6d28d9',
    secondaryColorHex: '#1e1b4b',
    accentColorHex: '#facc15',
    traits: Object.freeze({ hasWings: false, hasHorns: true, hasCape: true, hasArmor: true, hasAura: true, scaleMultiplier: 1.22 }),
    glbPath: '/models/demon_boss.glb',
  }),

  // Category 3 Wave 2: Sci-Fi (race_71..race_80)
  race_71: Object.freeze({
    archetype: 'mechanical',
    primaryColorHex: '#b45309',
    secondaryColorHex: '#292524',
    accentColorHex: '#fcd34d',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 1.02 }),
    glbPath: '/models/humanoid_cyborg.glb',
  }),
  race_72: Object.freeze({
    archetype: 'humanoid',
    primaryColorHex: '#1e40af',
    secondaryColorHex: '#0f172a',
    accentColorHex: '#38bdf8',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: true, hasAura: false, scaleMultiplier: 1.01 }),
    glbPath: '/models/humanoid_cyborg.glb',
  }),
  race_73: Object.freeze({
    archetype: 'mechanical',
    primaryColorHex: '#3f3f46',
    secondaryColorHex: '#18181b',
    accentColorHex: '#f97316',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: false, scaleMultiplier: 1.28 }),
    glbPath: '/models/golem_titan.glb',
  }),
  race_74: Object.freeze({
    archetype: 'mechanical',
    primaryColorHex: '#0891b2',
    secondaryColorHex: '#164e63',
    accentColorHex: '#67e8f9',
    traits: Object.freeze({ hasWings: true, hasHorns: false, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 0.94 }),
    glbPath: '/models/insect_creature.glb',
  }),
  race_75: Object.freeze({
    archetype: 'mechanical',
    primaryColorHex: '#7e22ce',
    secondaryColorHex: '#1e1b4b',
    accentColorHex: '#e879f9',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 1.06 }),
    glbPath: '/models/humanoid_cyborg.glb',
  }),
  race_76: Object.freeze({
    archetype: 'humanoid',
    primaryColorHex: '#0d9488',
    secondaryColorHex: '#134e4a',
    accentColorHex: '#5eead4',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: false, hasAura: true, scaleMultiplier: 1.0 }),
    glbPath: '/models/humanoid_base.glb',
  }),
  race_77: Object.freeze({
    archetype: 'humanoid',
    primaryColorHex: '#2563eb',
    secondaryColorHex: '#1e293b',
    accentColorHex: '#22d3ee',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: true, hasAura: true, scaleMultiplier: 1.04 }),
    glbPath: '/models/humanoid_knight.glb',
  }),
  race_78: Object.freeze({
    archetype: 'ethereal',
    primaryColorHex: '#06b6d4',
    secondaryColorHex: '#0f172a',
    accentColorHex: '#a5f3fc',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: false, hasAura: true, scaleMultiplier: 1.0 }),
    glbPath: '/models/humanoid_mage.glb',
  }),
  race_79: Object.freeze({
    archetype: 'mechanical',
    primaryColorHex: '#57534e',
    secondaryColorHex: '#1c1917',
    accentColorHex: '#fbbf24',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: false, scaleMultiplier: 1.12 }),
    glbPath: '/models/golem_titan.glb',
  }),
  race_80: Object.freeze({
    archetype: 'elemental',
    primaryColorHex: '#0284c7',
    secondaryColorHex: '#0c4a6e',
    accentColorHex: '#a7f3d0',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 1.08 }),
    glbPath: '/models/golem_titan.glb',
  }),

  // Category 4 Wave 2: Cosmic (race_81..race_90)
  race_81: Object.freeze({
    archetype: 'elemental',
    primaryColorHex: '#0ea5e9',
    secondaryColorHex: '#1e3a8a',
    accentColorHex: '#fef08a',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: false, hasAura: true, scaleMultiplier: 1.06 }),
    glbPath: '/models/angel_winged.glb',
  }),
  race_82: Object.freeze({
    archetype: 'ethereal',
    primaryColorHex: '#4338ca',
    secondaryColorHex: '#0f172a',
    accentColorHex: '#f0abfc',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: false, hasAura: true, scaleMultiplier: 1.05 }),
    glbPath: '/models/humanoid_mage.glb',
  }),
  race_83: Object.freeze({
    archetype: 'ethereal',
    primaryColorHex: '#1e1b4b',
    secondaryColorHex: '#09090b',
    accentColorHex: '#a855f7',
    traits: Object.freeze({ hasWings: false, hasHorns: true, hasCape: true, hasArmor: true, hasAura: true, scaleMultiplier: 1.1 }),
    glbPath: '/models/demon_boss.glb',
  }),
  race_84: Object.freeze({
    archetype: 'elemental',
    primaryColorHex: '#f97316',
    secondaryColorHex: '#7c2d12',
    accentColorHex: '#fef08a',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 1.16 }),
    glbPath: null,
  }),
  race_85: Object.freeze({
    archetype: 'draconic',
    primaryColorHex: '#3730a3',
    secondaryColorHex: '#0f172a',
    accentColorHex: '#38bdf8',
    traits: Object.freeze({ hasWings: true, hasHorns: true, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 1.28 }),
    glbPath: '/models/dragon_beast.glb',
  }),
  race_86: Object.freeze({
    archetype: 'undead',
    primaryColorHex: '#334155',
    secondaryColorHex: '#020617',
    accentColorHex: '#818cf8',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: false, hasAura: true, scaleMultiplier: 1.04 }),
    glbPath: '/models/humanoid_mage.glb',
  }),
  race_87: Object.freeze({
    archetype: 'ethereal',
    primaryColorHex: '#6366f1',
    secondaryColorHex: '#312e81',
    accentColorHex: '#fde68a',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: false, hasAura: true, scaleMultiplier: 1.02 }),
    glbPath: '/models/humanoid_mage.glb',
  }),
  race_88: Object.freeze({
    archetype: 'elemental',
    primaryColorHex: '#38bdf8',
    secondaryColorHex: '#0c4a6e',
    accentColorHex: '#e0f2fe',
    traits: Object.freeze({ hasWings: false, hasHorns: true, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 1.26 }),
    glbPath: '/models/golem_titan.glb',
  }),
  race_89: Object.freeze({
    archetype: 'winged',
    primaryColorHex: '#60a5fa',
    secondaryColorHex: '#1e3a8a',
    accentColorHex: '#fef08a',
    traits: Object.freeze({ hasWings: true, hasHorns: false, hasCape: true, hasArmor: false, hasAura: true, scaleMultiplier: 1.06 }),
    glbPath: '/models/angel_winged.glb',
  }),
  race_90: Object.freeze({
    archetype: 'ethereal',
    primaryColorHex: '#7c3aed',
    secondaryColorHex: '#1e1b4b',
    accentColorHex: '#67e8f9',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: false, hasAura: true, scaleMultiplier: 1.03 }),
    glbPath: null,
  }),

  // Category 5 Wave 2: Mutant (race_91..race_100)
  race_91: Object.freeze({
    archetype: 'beastkin',
    primaryColorHex: '#27272a',
    secondaryColorHex: '#18181b',
    accentColorHex: '#f59e0b',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: false, hasAura: false, scaleMultiplier: 1.06 }),
    glbPath: null,
  }),
  race_92: Object.freeze({
    archetype: 'beastkin',
    primaryColorHex: '#4c1d95',
    secondaryColorHex: '#18181b',
    accentColorHex: '#c084fc',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: false, scaleMultiplier: 0.98 }),
    glbPath: '/models/insect_creature.glb',
  }),
  race_93: Object.freeze({
    archetype: 'beastkin',
    primaryColorHex: '#cbd5e1',
    secondaryColorHex: '#475569',
    accentColorHex: '#38bdf8',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: false, scaleMultiplier: 1.24 }),
    glbPath: null,
  }),
  race_94: Object.freeze({
    archetype: 'draconic',
    primaryColorHex: '#c2410c',
    secondaryColorHex: '#431407',
    accentColorHex: '#facc15',
    traits: Object.freeze({ hasWings: false, hasHorns: true, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 1.04 }),
    glbPath: '/models/dragon_beast.glb',
  }),
  race_95: Object.freeze({
    archetype: 'aquatic',
    primaryColorHex: '#f43f5e',
    secondaryColorHex: '#0f766e',
    accentColorHex: '#5eead4',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: true, scaleMultiplier: 1.02 }),
    glbPath: '/models/animal_aquatic.glb',
  }),
  race_96: Object.freeze({
    archetype: 'undead',
    primaryColorHex: '#1f2937',
    secondaryColorHex: '#0f172a',
    accentColorHex: '#34d399',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: true, hasArmor: false, hasAura: true, scaleMultiplier: 1.02 }),
    glbPath: '/models/humanoid_mage.glb',
  }),
  race_97: Object.freeze({
    archetype: 'beastkin',
    primaryColorHex: '#a16207',
    secondaryColorHex: '#422006',
    accentColorHex: '#ef4444',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: true, hasAura: false, scaleMultiplier: 1.1 }),
    glbPath: '/models/insect_creature.glb',
  }),
  race_98: Object.freeze({
    archetype: 'draconic',
    primaryColorHex: '#6b7280',
    secondaryColorHex: '#374151',
    accentColorHex: '#f59e0b',
    traits: Object.freeze({ hasWings: true, hasHorns: true, hasCape: false, hasArmor: true, hasAura: false, scaleMultiplier: 1.2 }),
    glbPath: '/models/dragon_beast.glb',
  }),
  race_99: Object.freeze({
    archetype: 'elemental',
    primaryColorHex: '#10b981',
    secondaryColorHex: '#065f46',
    accentColorHex: '#bef264',
    traits: Object.freeze({ hasWings: false, hasHorns: false, hasCape: false, hasArmor: false, hasAura: true, scaleMultiplier: 1.04 }),
    glbPath: null,
  }),
  race_100: Object.freeze({
    archetype: 'undead',
    primaryColorHex: '#e5e7eb',
    secondaryColorHex: '#1f2937',
    accentColorHex: '#a855f7',
    traits: Object.freeze({ hasWings: false, hasHorns: true, hasCape: true, hasArmor: true, hasAura: true, scaleMultiplier: 1.08 }),
    glbPath: '/models/humanoid_knight.glb',
  }),
});

/**
 * Thematic keyword rules for custom or English/Persian race identifiers outside `race_1..race_50`.
 * Order matters: specific archetypes (undead/draconic/mechanical/aquatic) match before generic humanoid.
 */
const THEMATIC_ARCHETYPE_RULES: ReadonlyArray<
  readonly [RaceVisualArchetype, readonly string[]]
> = Object.freeze([
  [
    'undead',
    Object.freeze([
      'vampire',
      'vampyr',
      'nosferatu',
      'undead',
      'lich',
      'necromancer',
      'zombie',
      'skeleton',
      'revenant',
      'ghoul',
      'mummy',
      'anubis',
      'bloodlord',
      'خونآشام',
      'خون‌آشام',
      'ومپایر',
      'نامیرا',
      'آنوبیس',
      'لیچ',
      'اسکلت',
    ]),
  ],
  [
    'draconic',
    Object.freeze([
      'draconic',
      'dragon',
      'wyvern',
      'drake',
      'wyrm',
      'lizard',
      'reptil',
      'kobold',
      'salamander',
      'اژدها',
      'ویورن',
      'لیزارد',
      'سوسمار',
      'سمندر',
    ]),
  ],
  [
    'mechanical',
    Object.freeze([
      'mechanical',
      'mecha',
      'mech',
      'cyborg',
      'cyber',
      'android',
      'robot',
      'automaton',
      'clockwork',
      'synth',
      'nanobot',
      'matrix',
      'drone',
      'construct',
      'سایبورگ',
      'اندروید',
      'سینتتیک',
      'مکانیک',
      'اتوماتون',
      'ربات',
      'نانو',
      'ماتریکس',
    ]),
  ],
  [
    'aquatic',
    Object.freeze([
      'aquatic',
      'mermaid',
      'merfolk',
      'siren',
      'triton',
      'atlant',
      'naga',
      'leviathan',
      'amphib',
      'abyssal',
      'ocean',
      'tide',
      'coral',
      'سیرن',
      'آتلانتی',
      'دوزیست',
      'ژرفانشین',
      'اقیانوس',
      'لویاتان',
    ]),
  ],
  [
    'winged',
    Object.freeze([
      'winged',
      'angel',
      'seraph',
      'valkyrie',
      'phoenix',
      'fairy',
      'fae',
      'harpy',
      'avian',
      'griffin',
      'gryphon',
      'chimera',
      'garuda',
      'فرشته',
      'سرافیم',
      'والکیری',
      'ققنوس',
      'پریان',
      'فیری',
      'بالدار',
      'بال‌دار',
      'کیمرا',
    ]),
  ],
  [
    'horned',
    Object.freeze([
      'horned',
      'demon',
      'devil',
      'fiend',
      'tiefling',
      'minotaur',
      'satyr',
      'orc',
      'goblin',
      'oni',
      'imp',
      'hell',
      'شیطان',
      'دیو',
      'اهریمن',
      'دوزخ',
      'جهنم',
      'اورک',
      'گابلین',
    ]),
  ],
  [
    'beastkin',
    Object.freeze([
      'beastkin',
      'beast',
      'werewolf',
      'lycan',
      'wolf',
      'feline',
      'leonin',
      'tabaxi',
      'centaur',
      'mantis',
      'insect',
      'arachnid',
      'ursine',
      'fox',
      'kitsune',
      'گرگینه',
      'سنتور',
      'قنطورس',
      'حشره',
      'مانتیس',
      'درنده',
    ]),
  ],
  [
    'elemental',
    Object.freeze([
      'elemental',
      'golem',
      'titan',
      'lava',
      'magma',
      'volcan',
      'pyro',
      'flame',
      'frost',
      'ice',
      'crystal',
      'stone',
      'troll',
      'earth',
      'solar',
      'fungal',
      'mycelium',
      'تایتان',
      'گدازه',
      'آتش',
      'بلور',
      'صخره',
      'ترول',
      'خورشید',
      'قارچی',
      'میسلیوم',
    ]),
  ],
  [
    'ethereal',
    Object.freeze([
      'ethereal',
      'spirit',
      'wraith',
      'ghost',
      'phantom',
      'astral',
      'starborn',
      'nebula',
      'quantum',
      'cosmic',
      'void',
      'singularity',
      'psionic',
      'arcane',
      'aether',
      'dream',
      'روح',
      'ارواح',
      'ستاره',
      'سحابی',
      'کوانتوم',
      'تکینگی',
      'اثیر',
      'رویا',
      'سایونیک',
      'آرکین',
    ]),
  ],
  [
    'humanoid',
    Object.freeze([
      'humanoid',
      'human',
      'elf',
      'elven',
      'dwarf',
      'hobbit',
      'halfling',
      'knight',
      'clone',
      'nomad',
      'انسان',
      'الف',
      'کوتوله',
      'دورف',
      'هابیت',
      'کلون',
    ]),
  ],
]);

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

/**
 * Lightweight runtime GLB override map (`normalizedRaceId -> glbPath | null`).
 * Populated only via `registerRaceGlbOverride` and reset via `clearRaceGlbOverrides`.
 */
const raceGlbOverrideRegistry = new Map<string, string | null>();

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

const ALL_RACES_BY_NORMALIZED_NAME: ReadonlyMap<string, string> = (() => {
  const map = new Map<string, string>();
  for (let i = 0; i < ALL_RACES.length; i += 1) {
    const race = ALL_RACES[i];
    map.set(normalizeLookupText(race.name), race.id.toLowerCase());
  }
  return map;
})();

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

function hslToHex(hueDeg: number, saturation: number, lightness: number): string {
  const safeHue = Number.isFinite(hueDeg) ? ((hueDeg % 360) + 360) % 360 : 210;
  const s = clampFinite(saturation, 0, 1, 0.55);
  const l = clampFinite(lightness, 0, 1, 0.45);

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

function inferThematicArchetype(normalizedId: string): RaceVisualArchetype | null {
  const clean = normalizeLookupText(normalizedId);
  const stripped = clean.replace(/[\s_-]+/g, '');

  for (let i = 0; i < THEMATIC_ARCHETYPE_RULES.length; i += 1) {
    const [archetype, keywords] = THEMATIC_ARCHETYPE_RULES[i];
    for (let k = 0; k < keywords.length; k += 1) {
      const kw = keywords[k];
      if (clean.includes(kw) || stripped.includes(kw)) {
        return archetype;
      }
    }
  }
  return null;
}

function deriveWave2NumberedArchetype(raceNumber: number): RaceVisualArchetype {
  // Deterministic balanced coverage across all 10 visual archetypes for race_51..race_100+
  const safeNum = Number.isFinite(raceNumber) && raceNumber > 0 ? Math.floor(raceNumber) : 1;
  return RACE_VISUAL_ARCHETYPES[(safeNum - 1) % RACE_VISUAL_ARCHETYPES.length];
}

function synthesizeVisualBlueprint(
  raceId: string,
  archetype: RaceVisualArchetype,
): CanonicalRaceBlueprint {
  const seed = ARCHETYPE_SEEDS[archetype];
  const hash = fnv1aHash(`${raceId}::${archetype}`);
  const hashB = fnv1aHash(`${raceId}::traits`);

  const hueFraction = (hash % 1000) / 1000;
  const satJitter = (((hash >>> 10) % 21) - 10) * 0.008;
  const lightJitter = (((hash >>> 16) % 21) - 10) * 0.006;

  const primaryHue = seed.hueStartDeg + hueFraction * seed.hueSpanDeg;
  const primarySat = clampFinite(seed.saturation + satJitter, 0.22, 0.88, seed.saturation);
  const primaryLight = clampFinite(seed.lightness + lightJitter, 0.22, 0.68, seed.lightness);

  const primaryColorHex = hslToHex(primaryHue, primarySat, primaryLight);
  const secondaryColorHex = hslToHex(
    primaryHue + seed.secondaryHueOffsetDeg,
    clampFinite(primarySat * 0.85, 0.18, 0.82, 0.45),
    clampFinite(primaryLight - 0.12, 0.14, 0.54, 0.3),
  );
  const accentColorHex = hslToHex(
    primaryHue + seed.accentHueOffsetDeg,
    clampFinite(primarySat + 0.16, 0.45, 0.94, 0.78),
    clampFinite(primaryLight + 0.16, 0.46, 0.76, 0.6),
  );

  const scaleJitter = (((hashB % 21) - 10) / 100); // [-0.10, +0.10]
  const scaleMultiplier = roundToTwo(
    clampFinite(
      seed.baseTraits.scaleMultiplier + scaleJitter,
      MIN_SCALE_MULTIPLIER,
      MAX_SCALE_MULTIPLIER,
      1.0,
    ),
    1.0,
  );

  const lower = normalizeLookupText(raceId);
  const isVampireLike =
    lower.includes('vampire') ||
    lower.includes('vampyr') ||
    lower.includes('nosferatu') ||
    lower.includes('خونآشام') ||
    lower.includes('ومپایر');

  const traits: RaceVisualTraitSpec = Object.freeze({
    hasWings:
      seed.baseTraits.hasWings ||
      lower.includes('wing') ||
      lower.includes('بال') ||
      (isVampireLike && (hashB & 1) === 0),
    hasHorns:
      seed.baseTraits.hasHorns ||
      lower.includes('horn') ||
      lower.includes('شاخ'),
    hasCape:
      seed.baseTraits.hasCape ||
      isVampireLike ||
      lower.includes('lord') ||
      lower.includes('royal') ||
      ((hashB >>> 2) % 4 === 0),
    hasArmor:
      seed.baseTraits.hasArmor ||
      lower.includes('knight') ||
      lower.includes('guard') ||
      lower.includes('armor') ||
      lower.includes('زره'),
    hasAura:
      seed.baseTraits.hasAura ||
      lower.includes('arcane') ||
      lower.includes('astral') ||
      lower.includes('cosmic'),
    scaleMultiplier,
  });

  return Object.freeze({
    archetype,
    primaryColorHex,
    secondaryColorHex,
    accentColorHex,
    traits,
    glbPath: null,
  });
}

function sanitizeGlbPath(path: string | null | undefined): string | null {
  if (typeof path !== 'string') {
    return null;
  }
  const trimmed = path.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function resolveEffectiveRaceKey(normalizedId: string): string {
  const byName = ALL_RACES_BY_NORMALIZED_NAME.get(normalizeLookupText(normalizedId));
  return byName ?? normalizedId;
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
 * Normalizes any race identifier by trimming and lowercasing safely,
 * falling back to the canonical default race ID (`'race_1'`) when empty or non-string.
 */
export function normalizeRaceId(raceId?: string | null): string {
  if (typeof raceId !== 'string') {
    return DEFAULT_CANONICAL_RACE_ID;
  }
  const trimmed = raceId.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : DEFAULT_CANONICAL_RACE_ID;
}

/**
 * Registers or clears a runtime `.glb` asset path override for a specific race ID.
 * Setting a non-empty path immediately enables `'glb_asset'` mode for that race;
 * passing `null` explicitly disables `.glb` resolution for that race.
 */
export function registerRaceGlbOverride(raceId: string, glbPath: string | null): void {
  if (typeof raceId !== 'string' || raceId.trim().length === 0) {
    return;
  }
  const normalized = normalizeRaceId(raceId);
  const canonicalKey = resolveEffectiveRaceKey(normalized);
  const safePath = sanitizeGlbPath(glbPath);

  raceGlbOverrideRegistry.set(canonicalKey, safePath);
  if (normalized !== canonicalKey) {
    raceGlbOverrideRegistry.set(normalized, safePath);
  }
}

/**
 * Clears all runtime `.glb` overrides registered via `registerRaceGlbOverride`.
 */
export function clearRaceGlbOverrides(): void {
  raceGlbOverrideRegistry.clear();
}

/**
 * Deterministically resolves a complete, thermal-budget-safe `RaceVisualProfile`
 * for any of the 100 canonical races (`race_1..race_100`), Persian race names,
 * thematic IDs, or arbitrary custom/unknown race identifiers.
 */
export function resolveRaceVisualProfile(raceId?: string | null): RaceVisualProfile {
  const normalized = normalizeRaceId(raceId);
  const effectiveId = resolveEffectiveRaceKey(normalized);

  let blueprint: CanonicalRaceBlueprint | undefined = CANONICAL_100_BLUEPRINTS[effectiveId];

  if (!blueprint) {
    const thematic = inferThematicArchetype(effectiveId);
    if (thematic) {
      blueprint = synthesizeVisualBlueprint(effectiveId, thematic);
    } else {
      const numericMatch = /^race_(\d+)$/.exec(effectiveId);
      const archetype = numericMatch
        ? deriveWave2NumberedArchetype(Number.parseInt(numericMatch[1], 10))
        : RACE_VISUAL_ARCHETYPES[fnv1aHash(effectiveId) % RACE_VISUAL_ARCHETYPES.length];
      blueprint = synthesizeVisualBlueprint(effectiveId, archetype);
    }
  }

  let resolvedGlbPath = blueprint.glbPath;
  if (raceGlbOverrideRegistry.has(effectiveId)) {
    resolvedGlbPath = raceGlbOverrideRegistry.get(effectiveId) ?? null;
  } else if (raceGlbOverrideRegistry.has(normalized)) {
    resolvedGlbPath = raceGlbOverrideRegistry.get(normalized) ?? null;
  }

  const safeScale = roundToTwo(
    clampFinite(
      blueprint.traits.scaleMultiplier,
      MIN_SCALE_MULTIPLIER,
      MAX_SCALE_MULTIPLIER,
      1.0,
    ),
    1.0,
  );

  const traits: RaceVisualTraitSpec = Object.freeze({
    hasWings: Boolean(blueprint.traits.hasWings),
    hasHorns: Boolean(blueprint.traits.hasHorns),
    hasCape: Boolean(blueprint.traits.hasCape),
    hasArmor: Boolean(blueprint.traits.hasArmor),
    hasAura: Boolean(blueprint.traits.hasAura),
    scaleMultiplier: safeScale,
  });

  return Object.freeze({
    raceId: effectiveId,
    archetype: blueprint.archetype,
    primaryColorHex: blueprint.primaryColorHex,
    secondaryColorHex: blueprint.secondaryColorHex,
    accentColorHex: blueprint.accentColorHex,
    traits,
    glbPath: sanitizeGlbPath(resolvedGlbPath),
    maxGlbSizeKb: MAX_RACE_GLB_SIZE_KB,
  });
}

/**
 * Resolves the hybrid 3D rendering plan for a race:
 * - Honors `forceProcedural: true` with `fallbackReason: 'THERMAL_FORCE_PROCEDURAL'`.
 * - Selects `'glb_asset'` when a `.glb` path is configured and available (when `availableGlbPaths` is provided).
 * - Cleanly falls back to `'procedural_fallback'` (`'NO_GLB_CONFIGURED'` or `'GLB_UNAVAILABLE'`)
 *   so no race ever renders invisible or fails on missing assets.
 */
export function resolveHybridRaceRenderPlan(
  raceId: string | null | undefined,
  options?: ResolveHybridRaceRenderPlanOptions,
): ResolvedRaceRenderPlan {
  const profile = resolveRaceVisualProfile(raceId);

  if (options?.forceProcedural === true) {
    return Object.freeze({
      raceId: profile.raceId,
      mode: 'procedural_fallback' as const,
      glbPath: null,
      profile,
      fallbackReason: 'THERMAL_FORCE_PROCEDURAL' as const,
    });
  }

  if (!profile.glbPath) {
    return Object.freeze({
      raceId: profile.raceId,
      mode: 'procedural_fallback' as const,
      glbPath: null,
      profile,
      fallbackReason: 'NO_GLB_CONFIGURED' as const,
    });
  }

  if (options?.availableGlbPaths !== undefined) {
    if (!isGlbPathAvailable(profile.glbPath, options.availableGlbPaths)) {
      return Object.freeze({
        raceId: profile.raceId,
        mode: 'procedural_fallback' as const,
        glbPath: null,
        profile,
        fallbackReason: 'GLB_UNAVAILABLE' as const,
      });
    }
  }

  return Object.freeze({
    raceId: profile.raceId,
    mode: 'glb_asset' as const,
    glbPath: profile.glbPath,
    profile,
  });
}

/**
 * Batch-resolves visual profiles for a list of race IDs (e.g., all 100 races for UI/testing).
 */
export function getAllRegisteredRaceVisualProfiles(
  raceIds: ReadonlyArray<string>,
): ReadonlyArray<RaceVisualProfile> {
  if (!Array.isArray(raceIds)) {
    return Object.freeze([]);
  }
  return Object.freeze(raceIds.map((raceId) => resolveRaceVisualProfile(raceId)));
}
