import {
  RACE_VISUAL_ARCHETYPES,
  type RaceVisualArchetype,
  type RaceVisualProfile,
} from './raceVisualRegistryEngine';
import {
  buildGeometryCacheKey,
  buildMaterialCacheKey,
  type GeometryDetailLevel,
} from './sharedRaceAssetCacheEngine';
import { isThermalPresetId, type ThermalPresetId } from './thermalPerformanceEngine';

export type ProceduralPartKind =
  | 'wing_pair'
  | 'horn_pair'
  | 'cape'
  | 'shoulder_armor'
  | 'chest_plate'
  | 'halo_or_aura'
  | 'tail'
  | 'fin_crest'
  | 'mechanical_core';

export type ProceduralPartShape =
  | 'cone'
  | 'box'
  | 'plane_wing'
  | 'torus_ring'
  | 'octahedron'
  | 'cylinder';

export type ProceduralAttachSocket = 'head' | 'torso' | 'back' | 'shoulders' | 'base';

export type ProceduralColorRole = 'primary' | 'secondary' | 'accent';

export type ProceduralLodLevel = GeometryDetailLevel;

export interface ProceduralPartSpec {
  readonly id: string;
  readonly kind: ProceduralPartKind;
  readonly shape: ProceduralPartShape;
  readonly attachSocket: ProceduralAttachSocket;
  readonly offset: readonly [number, number, number];
  readonly rotationRad: readonly [number, number, number];
  readonly scale: readonly [number, number, number];
  readonly colorRole: ProceduralColorRole;
  readonly emissiveIntensity: number;
  readonly geometryCacheKey: string;
  readonly materialCacheKey: string;
}

export interface ProceduralRaceAssemblyPlan {
  readonly raceId: string;
  readonly archetype: RaceVisualArchetype;
  readonly parts: ReadonlyArray<ProceduralPartSpec>;
  readonly estimatedTriangles: number;
  readonly lodLevel: ProceduralLodLevel;
}

export interface BuildProceduralRacePartsOptions {
  readonly presetId?: ThermalPresetId;
  readonly detailLevel?: ProceduralLodLevel;
}

export interface ProceduralMaterialHints {
  readonly roughness: number;
  readonly metalness: number;
  readonly flatShading: boolean;
}

interface LodBudgetCap {
  readonly maxParts: number;
  readonly maxTriangles: number;
}

const LOD_BUDGET_CAPS: Readonly<Record<ProceduralLodLevel, LodBudgetCap>> = Object.freeze({
  low: Object.freeze({ maxParts: 4, maxTriangles: 120 }),
  medium: Object.freeze({ maxParts: 10, maxTriangles: 420 }),
  high: Object.freeze({ maxParts: 12, maxTriangles: 680 }),
});

const TRIANGLE_ESTIMATES: Readonly<
  Record<ProceduralPartShape, Readonly<Record<ProceduralLodLevel, number>>>
> = Object.freeze({
  box: Object.freeze({ low: 12, medium: 12, high: 12 }),
  plane_wing: Object.freeze({ low: 6, medium: 14, high: 22 }),
  cone: Object.freeze({ low: 10, medium: 14, high: 20 }),
  cylinder: Object.freeze({ low: 24, medium: 32, high: 48 }),
  octahedron: Object.freeze({ low: 8, medium: 8, high: 32 }),
  torus_ring: Object.freeze({ low: 64, medium: 120, high: 192 }),
});

const DEFAULT_ROLE_COLORS: Readonly<Record<ProceduralColorRole, string>> = Object.freeze({
  primary: '#64748b',
  secondary: '#334155',
  accent: '#38bdf8',
});

const VALID_ARCHETYPE_SET: ReadonlySet<string> = new Set<string>(RACE_VISUAL_ARCHETYPES);

const VAMPIRE_TOKENS: ReadonlyArray<string> = Object.freeze([
  'vampire',
  'vampyr',
  'nosferatu',
  'bloodlord',
  'race_45',
  'خونآشام',
  'خون‌آشام',
  'ومپایر',
]);

function isLodLevel(value: unknown): value is ProceduralLodLevel {
  return value === 'low' || value === 'medium' || value === 'high';
}

function sanitizeFinite(value: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  const safe = sanitizeFinite(value, fallback);
  if (safe < min) return min;
  if (safe > max) return max;
  return safe;
}

function roundToThree(value: number, fallback: number): number {
  const safe = sanitizeFinite(value, fallback);
  const rounded = Math.round(safe * 1000) / 1000;
  return Number.isFinite(rounded) ? rounded : fallback;
}

function makeVec3(x: number, y: number, z: number): readonly [number, number, number] {
  return Object.freeze([roundToThree(x, 0), roundToThree(y, 0), roundToThree(z, 0)] as const);
}

function normalizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') {
    return fallback;
  }
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) {
    return fallback;
  }
  const body = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
  if (/^[0-9a-f]{3}$/.test(body)) {
    return `#${body[0]}${body[0]}${body[1]}${body[1]}${body[2]}${body[2]}`;
  }
  if (/^[0-9a-f]{6}$/.test(body)) {
    return `#${body}`;
  }
  return fallback;
}

function normalizeArchetype(raw: unknown): RaceVisualArchetype {
  if (typeof raw === 'string' && VALID_ARCHETYPE_SET.has(raw)) {
    return raw as RaceVisualArchetype;
  }
  return 'humanoid';
}

function isVampireProfile(raceId: string, archetype: RaceVisualArchetype): boolean {
  if (archetype === 'undead') {
    return true;
  }
  const lower = raceId.trim().toLowerCase();
  for (let i = 0; i < VAMPIRE_TOKENS.length; i += 1) {
    if (lower.includes(VAMPIRE_TOKENS[i])) {
      return true;
    }
  }
  return false;
}

/**
 * Maps a thermal performance preset to the procedural accessory geometry LOD tier.
 */
export function resolveProceduralLodForThermal(presetId?: ThermalPresetId): ProceduralLodLevel {
  if (isThermalPresetId(presetId)) {
    if (presetId === 'ultra_cool') return 'low';
    if (presetId === 'high_quality') return 'high';
    return 'medium';
  }
  return 'medium';
}

/**
 * Resolves a validated canonical `#rrggbb` color from a `RaceVisualProfile` for a part color role.
 */
export function resolvePartColorHex(
  profile: RaceVisualProfile,
  role: ProceduralColorRole,
): string {
  if (role === 'primary') {
    return normalizeHexColor(profile?.primaryColorHex, DEFAULT_ROLE_COLORS.primary);
  }
  if (role === 'secondary') {
    return normalizeHexColor(profile?.secondaryColorHex, DEFAULT_ROLE_COLORS.secondary);
  }
  return normalizeHexColor(profile?.accentColorHex, DEFAULT_ROLE_COLORS.accent);
}

/**
 * Returns deterministic PBR roughness/metalness/flatShading hints for a procedural part kind and LOD.
 * Used both for canonical `materialCacheKey` construction and runtime Three.js material creation.
 */
export function resolveProceduralPartMaterialHints(
  kind: ProceduralPartKind,
  lodLevel: ProceduralLodLevel,
): ProceduralMaterialHints {
  const flatShading = lodLevel === 'low';
  switch (kind) {
    case 'shoulder_armor':
    case 'chest_plate':
      return Object.freeze({ roughness: 0.36, metalness: 0.62, flatShading });
    case 'mechanical_core':
      return Object.freeze({ roughness: 0.2, metalness: 0.78, flatShading });
    case 'halo_or_aura':
      return Object.freeze({ roughness: 0.24, metalness: 0.2, flatShading });
    case 'cape':
      return Object.freeze({ roughness: 0.86, metalness: 0.04, flatShading });
    case 'horn_pair':
      return Object.freeze({ roughness: 0.44, metalness: 0.18, flatShading });
    case 'fin_crest':
      return Object.freeze({ roughness: 0.32, metalness: 0.24, flatShading });
    case 'tail':
      return Object.freeze({ roughness: 0.66, metalness: 0.1, flatShading });
    case 'wing_pair':
    default:
      return Object.freeze({ roughness: 0.56, metalness: 0.14, flatShading });
  }
}

function estimatePartTriangles(shape: ProceduralPartShape, lodLevel: ProceduralLodLevel): number {
  const byShape = TRIANGLE_ESTIMATES[shape];
  return byShape ? byShape[lodLevel] : 12;
}

interface CandidatePartDraft {
  readonly id: string;
  readonly kind: ProceduralPartKind;
  readonly shape: ProceduralPartShape;
  readonly geometryPartId: string;
  readonly attachSocket: ProceduralAttachSocket;
  readonly offset: readonly [number, number, number];
  readonly rotationRad: readonly [number, number, number];
  readonly scale: readonly [number, number, number];
  readonly colorRole: ProceduralColorRole;
  readonly emissiveIntensity: number;
}

function finalizePartSpec(
  draft: CandidatePartDraft,
  profile: RaceVisualProfile,
  archetype: RaceVisualArchetype,
  lodLevel: ProceduralLodLevel,
): ProceduralPartSpec {
  const colorHex = resolvePartColorHex(profile, draft.colorRole);
  const hints = resolveProceduralPartMaterialHints(draft.kind, lodLevel);
  const safeEmissive = clampFinite(draft.emissiveIntensity, 0, 2, 0);
  const secondaryForKey = safeEmissive > 0 ? colorHex : undefined;

  return Object.freeze({
    id: draft.id,
    kind: draft.kind,
    shape: draft.shape,
    attachSocket: draft.attachSocket,
    offset: makeVec3(draft.offset[0], draft.offset[1], draft.offset[2]),
    rotationRad: makeVec3(draft.rotationRad[0], draft.rotationRad[1], draft.rotationRad[2]),
    scale: makeVec3(
      clampFinite(draft.scale[0], 0.01, 4, 0.2),
      clampFinite(draft.scale[1], 0.01, 4, 0.2),
      clampFinite(draft.scale[2], 0.01, 4, 0.2),
    ),
    colorRole: draft.colorRole,
    emissiveIntensity: roundToThree(safeEmissive, 0),
    geometryCacheKey: buildGeometryCacheKey(archetype, draft.geometryPartId, lodLevel),
    materialCacheKey: buildMaterialCacheKey(
      colorHex,
      secondaryForKey,
      hints.roughness,
      hints.metalness,
      hints.flatShading,
    ),
  });
}

function buildWingPairDrafts(
  archetype: RaceVisualArchetype,
  isVampire: boolean,
  hasAura: boolean,
  lodLevel: ProceduralLodLevel,
): ReadonlyArray<CandidatePartDraft> {
  if (archetype === 'draconic') {
    const scale = makeVec3(0.56, 0.48, 0.045);
    return [
      {
        id: 'wing_left',
        kind: 'wing_pair',
        shape: 'plane_wing',
        geometryPartId: 'wing_draconic',
        attachSocket: 'back',
        offset: makeVec3(-0.31, 0.1, -0.05),
        rotationRad: makeVec3(0.16, -0.44, 0.34),
        scale,
        colorRole: 'secondary',
        emissiveIntensity: 0,
      },
      {
        id: 'wing_right',
        kind: 'wing_pair',
        shape: 'plane_wing',
        geometryPartId: 'wing_draconic',
        attachSocket: 'back',
        offset: makeVec3(0.31, 0.1, -0.05),
        rotationRad: makeVec3(0.16, 0.44, -0.34),
        scale,
        colorRole: 'secondary',
        emissiveIntensity: 0,
      },
    ];
  }

  if (isVampire) {
    const scale = makeVec3(0.48, 0.54, 0.036);
    return [
      {
        id: 'wing_left',
        kind: 'wing_pair',
        shape: 'plane_wing',
        geometryPartId: 'wing_bat',
        attachSocket: 'back',
        offset: makeVec3(-0.28, 0.08, -0.06),
        rotationRad: makeVec3(0.18, -0.4, 0.28),
        scale,
        colorRole: 'secondary',
        emissiveIntensity: 0,
      },
      {
        id: 'wing_right',
        kind: 'wing_pair',
        shape: 'plane_wing',
        geometryPartId: 'wing_bat',
        attachSocket: 'back',
        offset: makeVec3(0.28, 0.08, -0.06),
        rotationRad: makeVec3(0.18, 0.4, -0.28),
        scale,
        colorRole: 'secondary',
        emissiveIntensity: 0,
      },
    ];
  }

  if (archetype === 'winged') {
    const scale = makeVec3(0.44, 0.64, 0.035);
    const wingGlow = hasAura ? (lodLevel === 'low' ? 0.12 : 0.22) : 0;
    return [
      {
        id: 'wing_left',
        kind: 'wing_pair',
        shape: 'plane_wing',
        geometryPartId: 'wing_feathered',
        attachSocket: 'back',
        offset: makeVec3(-0.27, 0.12, -0.04),
        rotationRad: makeVec3(0.1, -0.32, 0.24),
        scale,
        colorRole: 'accent',
        emissiveIntensity: wingGlow,
      },
      {
        id: 'wing_right',
        kind: 'wing_pair',
        shape: 'plane_wing',
        geometryPartId: 'wing_feathered',
        attachSocket: 'back',
        offset: makeVec3(0.27, 0.12, -0.04),
        rotationRad: makeVec3(0.1, 0.32, -0.24),
        scale,
        colorRole: 'accent',
        emissiveIntensity: wingGlow,
      },
    ];
  }

  const scale = makeVec3(0.36, 0.46, 0.03);
  return [
    {
      id: 'wing_left',
      kind: 'wing_pair',
      shape: 'plane_wing',
      geometryPartId: 'wing_generic',
      attachSocket: 'back',
      offset: makeVec3(-0.24, 0.09, -0.04),
      rotationRad: makeVec3(0.12, -0.34, 0.2),
      scale,
      colorRole: 'accent',
      emissiveIntensity: 0,
    },
    {
      id: 'wing_right',
      kind: 'wing_pair',
      shape: 'plane_wing',
      geometryPartId: 'wing_generic',
      attachSocket: 'back',
      offset: makeVec3(0.24, 0.09, -0.04),
      rotationRad: makeVec3(0.12, 0.34, -0.2),
      scale,
      colorRole: 'accent',
      emissiveIntensity: 0,
    },
  ];
}

function buildHornPairDrafts(
  archetype: RaceVisualArchetype,
): ReadonlyArray<CandidatePartDraft> {
  if (archetype === 'draconic') {
    const scale = makeVec3(0.085, 0.24, 0.085);
    return [
      {
        id: 'horn_left',
        kind: 'horn_pair',
        shape: 'cone',
        geometryPartId: 'horn_draconic',
        attachSocket: 'head',
        offset: makeVec3(-0.11, 0.17, -0.02),
        rotationRad: makeVec3(-0.38, 0, 0.42),
        scale,
        colorRole: 'accent',
        emissiveIntensity: 0,
      },
      {
        id: 'horn_right',
        kind: 'horn_pair',
        shape: 'cone',
        geometryPartId: 'horn_draconic',
        attachSocket: 'head',
        offset: makeVec3(0.11, 0.17, -0.02),
        rotationRad: makeVec3(-0.38, 0, -0.42),
        scale,
        colorRole: 'accent',
        emissiveIntensity: 0,
      },
    ];
  }

  const isHeavyHorned = archetype === 'horned' || archetype === 'elemental';
  const scale = isHeavyHorned ? makeVec3(0.09, 0.22, 0.09) : makeVec3(0.075, 0.18, 0.075);
  return [
    {
      id: 'horn_left',
      kind: 'horn_pair',
      shape: 'cone',
      geometryPartId: isHeavyHorned ? 'horn_heavy' : 'horn_standard',
      attachSocket: 'head',
      offset: makeVec3(-0.1, 0.18, 0.03),
      rotationRad: makeVec3(0.18, 0, 0.34),
      scale,
      colorRole: 'accent',
      emissiveIntensity: 0,
    },
    {
      id: 'horn_right',
      kind: 'horn_pair',
      shape: 'cone',
      geometryPartId: isHeavyHorned ? 'horn_heavy' : 'horn_standard',
      attachSocket: 'head',
      offset: makeVec3(0.1, 0.18, 0.03),
      rotationRad: makeVec3(0.18, 0, -0.34),
      scale,
      colorRole: 'accent',
      emissiveIntensity: 0,
    },
  ];
}

function buildCapeDraft(
  archetype: RaceVisualArchetype,
  isVampire: boolean,
): CandidatePartDraft {
  const isDramatic = isVampire || archetype === 'ethereal';
  return {
    id: 'cape_main',
    kind: 'cape',
    shape: 'box',
    geometryPartId: isDramatic ? 'cape_mantle' : 'cape_cloak',
    attachSocket: 'back',
    offset: makeVec3(0, isDramatic ? -0.11 : -0.14, -0.035),
    rotationRad: makeVec3(isDramatic ? 0.14 : 0.18, 0, 0),
    scale: isDramatic ? makeVec3(0.4, 0.66, 0.03) : makeVec3(0.34, 0.56, 0.028),
    colorRole: isVampire ? 'primary' : 'secondary',
    emissiveIntensity: 0,
  };
}

function buildChestPlateDraft(archetype: RaceVisualArchetype): CandidatePartDraft {
  const heavy =
    archetype === 'mechanical' ||
    archetype === 'elemental' ||
    archetype === 'horned' ||
    archetype === 'draconic';
  return {
    id: 'chest_plate_main',
    kind: 'chest_plate',
    shape: 'box',
    geometryPartId: heavy ? 'chest_plate_heavy' : 'chest_plate_light',
    attachSocket: 'torso',
    offset: makeVec3(0, 0.07, 0.155),
    rotationRad: makeVec3(0.06, 0, 0),
    scale: heavy ? makeVec3(0.36, 0.3, 0.13) : makeVec3(0.32, 0.25, 0.1),
    colorRole: 'secondary',
    emissiveIntensity: 0,
  };
}

function buildShoulderArmorDrafts(
  archetype: RaceVisualArchetype,
): ReadonlyArray<CandidatePartDraft> {
  const bulky =
    archetype === 'mechanical' ||
    archetype === 'elemental' ||
    archetype === 'horned' ||
    archetype === 'draconic';
  const scale = bulky ? makeVec3(0.18, 0.15, 0.2) : makeVec3(0.15, 0.12, 0.17);
  return [
    {
      id: 'shoulder_armor_left',
      kind: 'shoulder_armor',
      shape: 'box',
      geometryPartId: bulky ? 'pauldron_heavy' : 'pauldron_standard',
      attachSocket: 'shoulders',
      offset: makeVec3(-0.26, 0.02, 0),
      rotationRad: makeVec3(0, 0, 0.28),
      scale,
      colorRole: 'secondary',
      emissiveIntensity: 0,
    },
    {
      id: 'shoulder_armor_right',
      kind: 'shoulder_armor',
      shape: 'box',
      geometryPartId: bulky ? 'pauldron_heavy' : 'pauldron_standard',
      attachSocket: 'shoulders',
      offset: makeVec3(0.26, 0.02, 0),
      rotationRad: makeVec3(0, 0, -0.28),
      scale,
      colorRole: 'secondary',
      emissiveIntensity: 0,
    },
  ];
}

function buildAuraDraft(
  archetype: RaceVisualArchetype,
  lodLevel: ProceduralLodLevel,
): CandidatePartDraft {
  const isHeadHalo = archetype === 'winged' || archetype === 'ethereal';
  const emissiveIntensity = lodLevel === 'low' ? 0.38 : 0.56;

  if (isHeadHalo) {
    return {
      id: 'halo_crown',
      kind: 'halo_or_aura',
      shape: 'torus_ring',
      geometryPartId: 'halo_ring',
      attachSocket: 'head',
      offset: makeVec3(0, 0.28, -0.02),
      rotationRad: makeVec3(Math.PI / 2 - 0.12, 0, 0),
      scale: makeVec3(0.68, 0.68, 0.72),
      colorRole: 'accent',
      emissiveIntensity,
    };
  }

  return {
    id: 'aura_ground_ring',
    kind: 'halo_or_aura',
    shape: 'torus_ring',
    geometryPartId: 'aura_ring',
    attachSocket: 'base',
    offset: makeVec3(0, 0.055, 0),
    rotationRad: makeVec3(Math.PI / 2, 0, 0),
    scale: makeVec3(1, 1, 1),
    colorRole: 'accent',
    emissiveIntensity,
  };
}

function buildArchetypeAccentDraft(
  archetype: RaceVisualArchetype,
  lodLevel: ProceduralLodLevel,
): CandidatePartDraft | null {
  if (archetype === 'mechanical') {
    return {
      id: 'mechanical_core_chest',
      kind: 'mechanical_core',
      shape: 'octahedron',
      geometryPartId: 'mech_core',
      attachSocket: 'torso',
      offset: makeVec3(0, 0.085, 0.22),
      rotationRad: makeVec3(0, 0, Math.PI / 4),
      scale: makeVec3(0.11, 0.11, 0.08),
      colorRole: 'accent',
      emissiveIntensity: lodLevel === 'low' ? 0.5 : 0.72,
    };
  }

  if (archetype === 'aquatic') {
    return {
      id: 'fin_crest_dorsal',
      kind: 'fin_crest',
      shape: 'plane_wing',
      geometryPartId: 'fin_crest',
      attachSocket: 'head',
      offset: makeVec3(0, 0.21, -0.04),
      rotationRad: makeVec3(-0.22, Math.PI / 2, 0),
      scale: makeVec3(0.26, 0.22, 0.038),
      colorRole: 'accent',
      emissiveIntensity: 0,
    };
  }

  if (archetype === 'draconic' || archetype === 'beastkin') {
    const isDraconic = archetype === 'draconic';
    return {
      id: 'tail_spine',
      kind: 'tail',
      shape: 'cone',
      geometryPartId: isDraconic ? 'tail_draconic' : 'tail_beast',
      attachSocket: 'back',
      offset: makeVec3(0, -0.29, -0.1),
      rotationRad: makeVec3(isDraconic ? -1.08 : -0.92, 0, 0),
      scale: isDraconic ? makeVec3(0.11, 0.52, 0.11) : makeVec3(0.095, 0.42, 0.095),
      colorRole: 'primary',
      emissiveIntensity: 0,
    };
  }

  return null;
}

/**
 * Deterministically builds a thermal-LOD-aware procedural body-part & silhouette accessory blueprint
 * from a `RaceVisualProfile`. Every generated part carries canonical Phase 17 geometry & material
 * cache keys so units of the same race share GPU resources with zero per-unit allocations.
 */
export function buildProceduralRacePartsPlan(
  profile: RaceVisualProfile,
  options?: BuildProceduralRacePartsOptions,
): ProceduralRaceAssemblyPlan {
  const safeRaceId =
    typeof profile?.raceId === 'string' && profile.raceId.trim().length > 0
      ? profile.raceId.trim().toLowerCase()
      : 'race_1';
  const safeArchetype = normalizeArchetype(profile?.archetype);
  const lodLevel: ProceduralLodLevel = isLodLevel(options?.detailLevel)
    ? options.detailLevel
    : resolveProceduralLodForThermal(options?.presetId);
  const budget = LOD_BUDGET_CAPS[lodLevel];

  const traits = profile?.traits;
  const hasWings = Boolean(traits?.hasWings);
  const hasHorns = Boolean(traits?.hasHorns);
  const hasCape = Boolean(traits?.hasCape);
  const hasArmor = Boolean(traits?.hasArmor);
  const hasAura = Boolean(traits?.hasAura);
  const vampireLike = isVampireProfile(safeRaceId, safeArchetype);

  // Assemble candidate groups atomically in silhouette-priority order so symmetric pairs
  // (wings, horns, shoulder pauldrons) are never split in half by LOD caps.
  const candidateGroups: Array<ReadonlyArray<CandidatePartDraft>> = [];

  if (hasWings) {
    candidateGroups.push(buildWingPairDrafts(safeArchetype, vampireLike, hasAura, lodLevel));
  }

  if (hasHorns) {
    candidateGroups.push(buildHornPairDrafts(safeArchetype));
  }

  if (hasCape) {
    candidateGroups.push([buildCapeDraft(safeArchetype, vampireLike)]);
  }

  const archetypeAccent = buildArchetypeAccentDraft(safeArchetype, lodLevel);
  if (archetypeAccent) {
    candidateGroups.push([archetypeAccent]);
  }

  if (hasArmor) {
    candidateGroups.push([buildChestPlateDraft(safeArchetype)]);
    // Shoulder pauldrons are omitted on 'low' LOD to preserve triangle & draw-call headroom.
    if (lodLevel !== 'low') {
      candidateGroups.push(buildShoulderArmorDrafts(safeArchetype));
    }
  }

  if (hasAura) {
    candidateGroups.push([buildAuraDraft(safeArchetype, lodLevel)]);
  }

  const selectedParts: ProceduralPartSpec[] = [];
  let estimatedTriangles = 0;

  for (let i = 0; i < candidateGroups.length; i += 1) {
    const group = candidateGroups[i];
    if (group.length === 0) {
      continue;
    }

    let groupTriangles = 0;
    for (let j = 0; j < group.length; j += 1) {
      groupTriangles += estimatePartTriangles(group[j].shape, lodLevel);
    }

    if (
      selectedParts.length + group.length > budget.maxParts ||
      estimatedTriangles + groupTriangles > budget.maxTriangles
    ) {
      continue;
    }

    for (let j = 0; j < group.length; j += 1) {
      selectedParts.push(finalizePartSpec(group[j], profile, safeArchetype, lodLevel));
    }
    estimatedTriangles += groupTriangles;
  }

  return Object.freeze({
    raceId: safeRaceId,
    archetype: safeArchetype,
    parts: Object.freeze(selectedParts),
    estimatedTriangles,
    lodLevel,
  });
}
