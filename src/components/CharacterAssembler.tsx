import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  CHARACTER_SLOT_SOCKETS,
  CHARACTER_SOCKETS,
  getAgeStageModifiers,
  resolveCharacterAssetPath,
  type CharacterAttachableSlot,
  type CharacterModularRecipe,
} from '../data/characterRigConfig';
import { getGraphicsProfile, type GraphicsQuality } from '../utils/graphicsProfile';
import {
  DEFAULT_AVAILABLE_RACE_GLB_PATHS,
  resolveHybridRaceRenderPlan,
  type RaceVisualArchetype,
  type RaceVisualProfile,
} from '../utils/raceVisualRegistryEngine';
import {
  buildProceduralRacePartsPlan,
  resolvePartColorHex,
  resolveProceduralPartMaterialHints,
  type ProceduralAttachSocket,
  type ProceduralLodLevel,
  type ProceduralPartSpec,
} from '../utils/proceduralRacePartsEngine';
import {
  buildGeometryCacheKey,
  buildMaterialCacheKey,
  createSharedRaceAssetCache,
  evaluateGlbAssetBudget,
  type GeometryDetailLevel,
  type SharedAssetCacheStats,
} from '../utils/sharedRaceAssetCacheEngine';
import {
  createProceduralPoseOutput,
  evaluateProceduralPoseInPlace,
  matchGlbAnimationClip,
  resolveAnimThermalProfile,
  type EvaluateProceduralPoseOptions,
  type ProceduralPoseOutput,
  type UnitAnimState,
} from '../utils/raceAnimationControllerEngine';
import {
  resolveAnimVfxSyncCue,
  shouldFireSyncedVfxCue,
  spawnCombatVfxInPlace,
  type AnimVfxSyncCue,
  type CombatVfxKind,
  type CombatVfxPoolState,
  type PooledCombatVfxSlot,
} from '../utils/combatVfxSyncPoolEngine';
import type { ThermalPresetId } from '../utils/thermalPerformanceEngine';
import {
  createMermaidSwimWaveOutput,
  evaluateMermaidSwimWaveInPlace,
  resolveAquaticTailConfig,
  type MermaidSwimWaveOutput,
} from '../utils/worldWaterBehaviorHelpers';
import { SafeGLTFModel, type SafeGLTFBounds } from './SafeGLTFModel';
import { patchFresnelRimIntoMaterial } from '../utils/livingWindShader';
import { resolveLivingPhysicsQualityConfig } from '../utils/livingPhysicsAndIkEngine';

export type CharacterTeamAffiliation = 'ally' | 'enemy' | 'boss';

function resolveTeamRimColor(team: CharacterTeamAffiliation): string {
  if (team === 'boss') return '#c084fc';
  if (team === 'enemy') return '#f43f5e';
  return '#38bdf8';
}

export interface CharacterAssemblerProps {
  recipe: CharacterModularRecipe;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  graphicsQuality?: GraphicsQuality;
  thermalPresetId?: ThermalPresetId;
  forceProcedural?: boolean;
  /** Phase 19 logical unit animation state (`'idle' | 'walk' | 'attack' | 'celebrate'`). */
  animState?: UnitAnimState;
  /** Deterministic phase offset (seconds) so neighboring units do not move in lockstep. */
  phaseOffset?: number;
  /** Enables/disables per-frame animation updates (default: true). */
  animate?: boolean;
  /** Optional Phase 27 fixed VFX pool for animation-synced combat/level-up bursts. */
  combatVfxPool?: CombatVfxPoolState;
  /** Optional Phase 27 VFX kind override for synced animation cues. */
  vfxKindOverride?: CombatVfxKind;
  /** Optional callback fired once per animation cycle when the strike/celebrate cue crosses its trigger frame. */
  onAnimVfxCue?: (cue: AnimVfxSyncCue, spawnedSlot: PooledCombatVfxSlot | null) => void;
  /** Optional underwater form forcing a swimming mermaid/leviathan tail rig. */
  underwaterForm?: 'mermaid' | 'aquatic_human' | 'leviathan';
  /** Optional combat affiliation driving ACES-safe Fresnel Rim silhouette tinting. */
  team?: CharacterTeamAffiliation;
}

const ATTACHABLE_SLOTS: readonly CharacterAttachableSlot[] = [
  'hair', 'headgear', 'outfit', 'cape', 'weapon', 'accessory',
];
const GRAY_HAIR_TARGET = new THREE.Color('#c8cdd4');

interface GlbProbeResult {
  readonly exists: boolean;
  readonly fileSizeKb: number | null;
}

/** Cached HEAD-probe map avoiding 404/HTML parse warnings and enforcing `.glb` size budgets. */
const glbAvailabilityCache = new Map<string, GlbProbeResult>();
const glbAvailabilityPending = new Map<string, Promise<GlbProbeResult>>();

/** Shared bounded GPU cache for procedural character geometries and materials (zero WebGL calls on import). */
const sharedCharacterAssetCache = createSharedRaceAssetCache<
  THREE.BufferGeometry,
  THREE.Material
>(256);

/**
 * Clean disposal hook for scene teardown or WebGL context reset.
 * Safely disposes all cached procedural race/character geometries and materials.
 */
export function disposeSharedCharacterAssets(): number {
  return sharedCharacterAssetCache.disposeAll();
}

/**
 * Returns live diagnostic counters for the shared procedural character GPU cache.
 */
export function getSharedCharacterAssetCacheStats(): SharedAssetCacheStats {
  return sharedCharacterAssetCache.getStats();
}

function probeGlbAvailability(url: string): Promise<GlbProbeResult> {
  const cached = glbAvailabilityCache.get(url);
  if (cached !== undefined) return Promise.resolve(cached);
  const pending = glbAvailabilityPending.get(url);
  if (pending) return pending;
  if (typeof fetch !== 'function') {
    const unavailable: GlbProbeResult = { exists: false, fileSizeKb: null };
    glbAvailabilityCache.set(url, unavailable);
    return Promise.resolve(unavailable);
  }
  const req = fetch(url, { method: 'HEAD' })
    .then((res) => {
      const ok = res.ok && !(res.headers.get('content-type') ?? '').includes('text/html');
      const rawLength = res.headers.get('content-length');
      const parsedBytes = rawLength !== null ? Number(rawLength) : Number.NaN;
      const fileSizeKb =
        Number.isFinite(parsedBytes) && parsedBytes > 0 ? parsedBytes / 1024 : null;
      const result: GlbProbeResult = { exists: ok, fileSizeKb };
      glbAvailabilityCache.set(url, result);
      return result;
    })
    .catch(() => {
      const unavailable: GlbProbeResult = { exists: false, fileSizeKb: null };
      glbAvailabilityCache.set(url, unavailable);
      return unavailable;
    })
    .finally(() => glbAvailabilityPending.delete(url));
  glbAvailabilityPending.set(url, req);
  return req;
}

function isGlbProbeAllowed(
  url: string,
  probe: GlbProbeResult | undefined,
  thermalPresetId?: ThermalPresetId,
): boolean {
  if (!probe || !probe.exists) return false;
  if (probe.fileSizeKb === null) return true;
  return evaluateGlbAssetBudget(
    { path: url, fileSizeKb: probe.fileSizeKb },
    thermalPresetId,
  ).allowed;
}

function useGlbAvailable(url: string | null, thermalPresetId?: ThermalPresetId): boolean {
  const [probe, setProbe] = useState<GlbProbeResult | undefined>(() =>
    url ? glbAvailabilityCache.get(url) : undefined,
  );
  useEffect(() => {
    if (!url) {
      setProbe(undefined);
      return;
    }
    const cached = glbAvailabilityCache.get(url);
    if (cached !== undefined) {
      setProbe(cached);
      return;
    }
    let cancelled = false;
    probeGlbAvailability(url).then((result) => {
      if (!cancelled) setProbe(result);
    });
    return () => { cancelled = true; };
  }, [url]);
  if (!url) return false;
  return isGlbProbeAllowed(url, probe, thermalPresetId);
}

interface ProceduralCharacterGeometries {
  readonly leg: THREE.BufferGeometry;
  readonly torso: THREE.BufferGeometry;
  readonly arm: THREE.BufferGeometry;
  readonly head: THREE.BufferGeometry;
  readonly hairCap: THREE.BufferGeometry;
  readonly trimBand: THREE.BufferGeometry;
  readonly visor: THREE.BufferGeometry;
  readonly mermaidTailUpper: THREE.BufferGeometry;
  readonly mermaidTailLower: THREE.BufferGeometry;
  readonly mermaidCaudalFin: THREE.BufferGeometry;
}

function createMermaidCaudalFinGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.18, -0.05, 0.34, -0.26);
  shape.quadraticCurveTo(0.16, -0.2, 0, -0.14);
  shape.quadraticCurveTo(-0.16, -0.2, -0.34, -0.26);
  shape.quadraticCurveTo(-0.18, -0.05, 0, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.02,
    bevelEnabled: false,
    curveSegments: 8,
  });
  geo.translate(0, 0, -0.01);
  geo.computeVertexNormals();
  return geo;
}

function resolveSegmentConfig(detailLevel: GeometryDetailLevel) {
  if (detailLevel === 'low') {
    return { limb: 6, torso: 8, headW: 8, headH: 7, hairW: 8, hairH: 6 };
  }
  if (detailLevel === 'high') {
    return { limb: 10, torso: 12, headW: 16, headH: 12, hairW: 12, hairH: 10 };
  }
  return { limb: 8, torso: 10, headW: 12, headH: 10, hairW: 10, hairH: 8 };
}

function getSharedCharacterGeometries(
  archetype: RaceVisualArchetype,
  detailLevel: GeometryDetailLevel,
): ProceduralCharacterGeometries {
  const seg = resolveSegmentConfig(detailLevel);
  return {
    leg: sharedCharacterAssetCache.getOrCreateGeometry(
      buildGeometryCacheKey(archetype, 'leg', detailLevel),
      () => new THREE.CylinderGeometry(0.08, 0.065, 0.56, seg.limb),
    ),
    torso: sharedCharacterAssetCache.getOrCreateGeometry(
      buildGeometryCacheKey(archetype, 'torso', detailLevel),
      () => new THREE.CylinderGeometry(0.22, 0.16, 0.62, seg.torso),
    ),
    arm: sharedCharacterAssetCache.getOrCreateGeometry(
      buildGeometryCacheKey(archetype, 'arm', detailLevel),
      () => new THREE.CylinderGeometry(0.06, 0.05, 0.48, seg.limb),
    ),
    head: sharedCharacterAssetCache.getOrCreateGeometry(
      buildGeometryCacheKey(archetype, 'head', detailLevel),
      () => new THREE.SphereGeometry(0.19, seg.headW, seg.headH),
    ),
    hairCap: sharedCharacterAssetCache.getOrCreateGeometry(
      buildGeometryCacheKey(archetype, 'hair_cap', detailLevel),
      () => new THREE.SphereGeometry(0.205, seg.hairW, seg.hairH, 0, Math.PI * 2, 0, Math.PI * 0.58),
    ),
    trimBand: sharedCharacterAssetCache.getOrCreateGeometry(
      buildGeometryCacheKey(archetype, 'trim_band', detailLevel),
      () => new THREE.CylinderGeometry(0.185, 0.185, 0.09, seg.torso),
    ),
    visor: sharedCharacterAssetCache.getOrCreateGeometry(
      buildGeometryCacheKey(archetype, 'visor', detailLevel),
      () => new THREE.BoxGeometry(0.2, 0.055, 0.06),
    ),
    mermaidTailUpper: sharedCharacterAssetCache.getOrCreateGeometry(
      buildGeometryCacheKey(archetype, 'mermaid_tail_upper', detailLevel),
      () => new THREE.CylinderGeometry(0.155, 0.095, 0.36, seg.torso),
    ),
    mermaidTailLower: sharedCharacterAssetCache.getOrCreateGeometry(
      buildGeometryCacheKey(archetype, 'mermaid_tail_lower', detailLevel),
      () => new THREE.CylinderGeometry(0.092, 0.045, 0.34, seg.limb),
    ),
    mermaidCaudalFin: sharedCharacterAssetCache.getOrCreateGeometry(
      buildGeometryCacheKey(archetype, 'mermaid_caudal_fin', detailLevel),
      createMermaidCaudalFinGeometry,
    ),
  };
}

function createWingBladeGeometry(
  geometryCacheKey: string,
  lodLevel: ProceduralLodLevel,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  if (lodLevel === 'low') {
    shape.moveTo(-0.48, -0.32);
    shape.lineTo(0.5, 0.45);
    shape.lineTo(0.22, -0.45);
    shape.lineTo(-0.48, -0.32);
  } else if (geometryCacheKey.includes('wing_draconic') || geometryCacheKey.includes('wing_bat')) {
    shape.moveTo(-0.48, 0.05);
    shape.lineTo(0.08, 0.5);
    shape.lineTo(0.5, 0.34);
    shape.lineTo(0.32, -0.14);
    shape.lineTo(0.06, -0.48);
    shape.lineTo(-0.18, -0.2);
    shape.lineTo(-0.48, -0.34);
    shape.closePath();
  } else if (geometryCacheKey.includes('fin_crest')) {
    shape.moveTo(-0.48, -0.45);
    shape.lineTo(-0.12, 0.5);
    shape.lineTo(0.48, 0.12);
    shape.lineTo(0.34, -0.45);
    shape.closePath();
  } else {
    shape.moveTo(-0.48, 0.15);
    shape.lineTo(0.14, 0.5);
    shape.lineTo(0.5, 0.24);
    shape.lineTo(0.36, -0.36);
    shape.lineTo(-0.16, -0.48);
    shape.lineTo(-0.48, -0.24);
    shape.closePath();
  }

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 1,
    bevelEnabled: false,
    steps: 1,
    curveSegments: 1,
  });
  geometry.translate(0, 0, -0.5);
  return geometry;
}

function createProceduralPartGeometry(
  spec: ProceduralPartSpec,
  lodLevel: ProceduralLodLevel,
): THREE.BufferGeometry {
  switch (spec.shape) {
    case 'cone': {
      const radialSegments = lodLevel === 'low' ? 5 : lodLevel === 'high' ? 10 : 7;
      return new THREE.ConeGeometry(0.5, 1, radialSegments);
    }
    case 'cylinder': {
      const radialSegments = lodLevel === 'low' ? 6 : lodLevel === 'high' ? 12 : 8;
      return new THREE.CylinderGeometry(0.45, 0.5, 1, radialSegments);
    }
    case 'octahedron':
      return new THREE.OctahedronGeometry(0.5, lodLevel === 'high' ? 1 : 0);
    case 'torus_ring': {
      const radialSegments = lodLevel === 'low' ? 4 : lodLevel === 'high' ? 6 : 5;
      const tubularSegments = lodLevel === 'low' ? 8 : lodLevel === 'high' ? 16 : 12;
      return new THREE.TorusGeometry(0.34, 0.024, radialSegments, tubularSegments);
    }
    case 'plane_wing':
      return createWingBladeGeometry(spec.geometryCacheKey, lodLevel);
    case 'box':
    default:
      return new THREE.BoxGeometry(1, 1, 1);
  }
}

interface ResolvedProceduralPartMesh {
  readonly spec: ProceduralPartSpec;
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.Material;
}

const ProceduralSocketParts: React.FC<{
  items: ReadonlyArray<ResolvedProceduralPartMesh>;
  shadows: boolean;
}> = ({ items, shadows }) => {
  if (items.length === 0) return null;
  return (
    <>
      {items.map(({ spec, geometry, material }) => {
        const allowShadows = shadows && spec.emissiveIntensity <= 0;
        return (
          <mesh
            key={spec.id}
            name={`part_${spec.id}`}
            geometry={geometry}
            material={material}
            position={[spec.offset[0], spec.offset[1], spec.offset[2]]}
            rotation={[spec.rotationRad[0], spec.rotationRad[1], spec.rotationRad[2]]}
            scale={[spec.scale[0], spec.scale[1], spec.scale[2]]}
            castShadow={allowShadows}
            receiveShadow={allowShadows}
          />
        );
      })}
    </>
  );
};

interface CachedSecondaryAnimNodes {
  wingLeft: THREE.Object3D | null;
  wingLeftBaseRotZ: number;
  wingRight: THREE.Object3D | null;
  wingRightBaseRotZ: number;
  capeMain: THREE.Object3D | null;
  capeMainBaseRotX: number;
}

const PROCEDURAL_CYCLE_SEC_BY_STATE: Readonly<Record<UnitAnimState, number>> = {
  idle: 1.0,
  walk: (Math.PI * 2) / 7.5,
  attack: (Math.PI * 2) / 7.2,
  celebrate: (Math.PI * 2) / 6.2,
};

function computeProceduralNormalizedTime(elapsedSec: number, state: UnitAnimState): number {
  const cycleSec = PROCEDURAL_CYCLE_SEC_BY_STATE[state] ?? 1.0;
  const wrapped = ((elapsedSec % cycleSec) + cycleSec) % cycleSec;
  return wrapped / cycleSec;
}

const StylizedCharacterPlaceholder: React.FC<{
  recipe: CharacterModularRecipe;
  shadows: boolean;
  isLowQuality: boolean;
  raceProfile: RaceVisualProfile;
  detailLevel: GeometryDetailLevel;
  thermalPresetId?: ThermalPresetId;
  animState?: UnitAnimState;
  phaseOffset?: number;
  animate?: boolean;
  position?: [number, number, number];
  combatVfxPool?: CombatVfxPoolState;
  vfxKindOverride?: CombatVfxKind;
  onAnimVfxCue?: (cue: AnimVfxSyncCue, spawnedSlot: PooledCombatVfxSlot | null) => void;
  underwaterForm?: 'mermaid' | 'aquatic_human' | 'leviathan';
  team?: CharacterTeamAffiliation;
}> = ({
  recipe,
  shadows,
  isLowQuality,
  raceProfile,
  detailLevel,
  thermalPresetId,
  animState = 'idle',
  phaseOffset = 0,
  animate = true,
  position = [0, 0, 0],
  combatVfxPool,
  vfxKindOverride,
  onAnimVfxCue,
  underwaterForm,
  team = 'ally',
}) => {
  const age = getAgeStageModifiers(recipe.ageStage);
  const archetype = raceProfile.archetype;
  const tailConfig = useMemo(
    () => resolveAquaticTailConfig(recipe.raceId, underwaterForm),
    [recipe.raceId, underwaterForm],
  );
  const useMermaidTail = tailConfig.useMermaidTail;
  const animThermalProfile = useMemo(
    () => resolveAnimThermalProfile(thermalPresetId),
    [thermalPresetId],
  );
  const animVfxCue = useMemo(
    () => resolveAnimVfxSyncCue(animState, vfxKindOverride),
    [animState, vfxKindOverride],
  );
  const bodyRootRef = useRef<THREE.Group | null>(null);
  const torsoRef = useRef<THREE.Group | null>(null);
  const leftLegRef = useRef<THREE.Mesh | null>(null);
  const rightLegRef = useRef<THREE.Mesh | null>(null);
  const tailPelvisRef = useRef<THREE.Group | null>(null);
  const tailUpperRef = useRef<THREE.Group | null>(null);
  const tailLowerRef = useRef<THREE.Group | null>(null);
  const tailFinRef = useRef<THREE.Group | null>(null);
  const swimWaveRef = useRef<MermaidSwimWaveOutput>(createMermaidSwimWaveOutput());
  const leftArmRef = useRef<THREE.Mesh | null>(null);
  const rightArmRef = useRef<THREE.Mesh | null>(null);
  const backSocketRef = useRef<THREE.Group | null>(null);
  const poseRef = useRef<ProceduralPoseOutput>(createProceduralPoseOutput());
  const poseOptionsRef = useRef<EvaluateProceduralPoseOptions>({
    phaseOffset,
    archetype,
    enableSecondaryMotion: animThermalProfile.enableSecondaryMotion,
  });
  const secondaryNodesRef = useRef<CachedSecondaryAnimNodes>({
    wingLeft: null,
    wingLeftBaseRotZ: 0,
    wingRight: null,
    wingRightBaseRotZ: 0,
    capeMain: null,
    capeMainBaseRotX: 0,
  });
  const elapsedSecRef = useRef<number>(0);
  const accumulatedMsRef = useRef<number>(0);
  const prevAnimNormTimeRef = useRef<number>(0);
  const vfxCallbackRef = useRef(onAnimVfxCue);
  vfxCallbackRef.current = onAnimVfxCue;
  const vfxPositionRef = useRef(position);
  vfxPositionRef.current = position;
  const geos = useMemo(
    () => getSharedCharacterGeometries(archetype, detailLevel),
    [archetype, detailLevel],
  );

  const mats = useMemo(() => {
    const safeHairGray = Number.isFinite(age.hairGrayFactor)
      ? Math.min(1, Math.max(0, age.hairGrayFactor))
      : 0;
    const hairColor = new THREE.Color(recipe.outfitColor)
      .multiplyScalar(0.55)
      .lerp(GRAY_HAIR_TARGET, safeHairGray);
    const hairHex = `#${hairColor.getHexString()}`;
    const safeEmissiveIntensity = Number.isFinite(recipe.emissiveIntensity)
      ? Math.max(0, recipe.emissiveIntensity)
      : 0;

    const rimColorHex = resolveTeamRimColor(team);
    const physicsCfg = resolveLivingPhysicsQualityConfig(
      isLowQuality ? 'low' : detailLevel,
      false,
      thermalPresetId === 'ultra_cool' ? 'hot' : thermalPresetId === 'balanced' ? 'warm' : 'cool',
      false,
    );
    const baseRimIntensity = (team === 'boss' ? 0.62 : team === 'enemy' ? 0.52 : 0.44) * physicsCfg.fresnelIntensityScale;
    const rimSuffix = `|rim:${team}:${baseRimIntensity.toFixed(2)}`;

    const skinKey = `${buildMaterialCacheKey(recipe.skinColor, undefined, 0.72, 0.04, false)}${rimSuffix}`;
    const outfitKey = `${buildMaterialCacheKey(recipe.outfitColor, undefined, 0.78, 0.12, false)}${rimSuffix}`;
    const hairKey = `${buildMaterialCacheKey(hairHex, undefined, 0.85, 0.05, false)}${rimSuffix}`;
    const accentKey = `${buildMaterialCacheKey(
      recipe.emissiveColor,
      recipe.emissiveColor,
      0.3,
      0.45,
      false,
    )}|ei:${safeEmissiveIntensity.toFixed(2)}`;

    return {
      skin: sharedCharacterAssetCache.getOrCreateMaterial(skinKey, () =>
        patchFresnelRimIntoMaterial(
          new THREE.MeshStandardMaterial({ color: recipe.skinColor, roughness: 0.72, metalness: 0.04 }),
          { enabled: physicsCfg.enableFresnelRim, rimColorHex, rimPower: 2.7, rimIntensity: baseRimIntensity },
        ),
      ),
      outfit: sharedCharacterAssetCache.getOrCreateMaterial(outfitKey, () =>
        patchFresnelRimIntoMaterial(
          new THREE.MeshStandardMaterial({ color: recipe.outfitColor, roughness: 0.78, metalness: 0.12 }),
          { enabled: physicsCfg.enableFresnelRim, rimColorHex, rimPower: 2.5, rimIntensity: baseRimIntensity * 1.08 },
        ),
      ),
      hair: sharedCharacterAssetCache.getOrCreateMaterial(hairKey, () =>
        patchFresnelRimIntoMaterial(
          new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.85, metalness: 0.05 }),
          { enabled: physicsCfg.enableFresnelRim, rimColorHex, rimPower: 2.8, rimIntensity: baseRimIntensity * 0.82 },
        ),
      ),
      accent: sharedCharacterAssetCache.getOrCreateMaterial(
        accentKey,
        () =>
          new THREE.MeshStandardMaterial({
            color: recipe.emissiveColor,
            emissive: new THREE.Color(recipe.emissiveColor),
            emissiveIntensity: safeEmissiveIntensity,
            roughness: 0.3,
            metalness: 0.45,
          }),
      ),
    };
  }, [recipe.skinColor, recipe.outfitColor, recipe.emissiveColor, recipe.emissiveIntensity, age.hairGrayFactor, team, isLowQuality, detailLevel, thermalPresetId]);

  const partsBySocket = useMemo<Record<ProceduralAttachSocket, ResolvedProceduralPartMesh[]>>(() => {
    const plan = buildProceduralRacePartsPlan(
      raceProfile,
      thermalPresetId ? { presetId: thermalPresetId } : { detailLevel },
    );
    const grouped: Record<ProceduralAttachSocket, ResolvedProceduralPartMesh[]> = {
      head: [],
      torso: [],
      back: [],
      shoulders: [],
      base: [],
    };

    for (let i = 0; i < plan.parts.length; i += 1) {
      const spec = plan.parts[i];
      const geometry = sharedCharacterAssetCache.getOrCreateGeometry(
        spec.geometryCacheKey,
        () => createProceduralPartGeometry(spec, plan.lodLevel),
      );
      const material = sharedCharacterAssetCache.getOrCreateMaterial(
        spec.materialCacheKey,
        () => {
          const colorHex = resolvePartColorHex(raceProfile, spec.colorRole);
          const hints = resolveProceduralPartMaterialHints(spec.kind, plan.lodLevel);
          const safeEmissive =
            Number.isFinite(spec.emissiveIntensity) && spec.emissiveIntensity > 0
              ? spec.emissiveIntensity
              : 0;
          return new THREE.MeshStandardMaterial({
            color: colorHex,
            roughness: hints.roughness,
            metalness: hints.metalness,
            flatShading: hints.flatShading,
            ...(safeEmissive > 0
              ? {
                  emissive: new THREE.Color(colorHex),
                  emissiveIntensity: safeEmissive,
                }
              : {}),
          });
        },
      );
      grouped[spec.attachSocket].push({ spec, geometry, material });
    }

    return grouped;
  }, [raceProfile, thermalPresetId, detailLevel]);

  useEffect(() => {
    poseOptionsRef.current = {
      phaseOffset,
      archetype,
      enableSecondaryMotion: animThermalProfile.enableSecondaryMotion,
    };
  }, [phaseOffset, archetype, animThermalProfile.enableSecondaryMotion]);

  useEffect(() => {
    const backGroup = backSocketRef.current;
    const cache = secondaryNodesRef.current;
    cache.wingLeft = null;
    cache.wingRight = null;
    cache.capeMain = null;
    cache.wingLeftBaseRotZ = 0;
    cache.wingRightBaseRotZ = 0;
    cache.capeMainBaseRotX = 0;

    if (!backGroup) return;

    const backSpecs = partsBySocket.back;
    for (let i = 0; i < backSpecs.length; i += 1) {
      const spec = backSpecs[i].spec;
      if (spec.id === 'wing_left') {
        cache.wingLeft = backGroup.getObjectByName('part_wing_left') ?? null;
        cache.wingLeftBaseRotZ = spec.rotationRad[2];
      } else if (spec.id === 'wing_right') {
        cache.wingRight = backGroup.getObjectByName('part_wing_right') ?? null;
        cache.wingRightBaseRotZ = spec.rotationRad[2];
      } else if (spec.id === 'cape_main') {
        cache.capeMain = backGroup.getObjectByName('part_cape_main') ?? null;
        cache.capeMainBaseRotX = spec.rotationRad[0];
      }
    }
  }, [partsBySocket.back]);

  useEffect(() => {
    prevAnimNormTimeRef.current = 0;
  }, [animState]);

  useFrame((_, delta) => {
    if (!animate) return;
    const safeDelta = Number.isFinite(delta) && delta > 0 ? Math.min(delta, 0.1) : 0;
    elapsedSecRef.current += safeDelta;
    accumulatedMsRef.current += safeDelta * 1000;

    const intervalMs = animThermalProfile.updateIntervalMs;
    if (accumulatedMsRef.current < intervalMs) {
      return;
    }
    accumulatedMsRef.current %= intervalMs;

    const pose = evaluateProceduralPoseInPlace(
      poseRef.current,
      animState,
      elapsedSecRef.current,
      poseOptionsRef.current,
    );

    if (animVfxCue && (combatVfxPool || vfxCallbackRef.current)) {
      const nextNorm = computeProceduralNormalizedTime(elapsedSecRef.current, animState);
      if (shouldFireSyncedVfxCue(prevAnimNormTimeRef.current, nextNorm, animVfxCue)) {
        const pos = vfxPositionRef.current;
        const spawned = combatVfxPool
          ? spawnCombatVfxInPlace(combatVfxPool, {
              kind: animVfxCue.vfxKind,
              x: pos[0],
              y: pos[1] + 0.95,
              z: pos[2],
              colorHex: animVfxCue.defaultColorHex,
              durationMs: animVfxCue.defaultDurationMs,
              presetId: thermalPresetId,
            })
          : null;
        vfxCallbackRef.current?.(animVfxCue, spawned);
      }
      prevAnimNormTimeRef.current = nextNorm;
    }

    if (useMermaidTail) {
      const swim = evaluateMermaidSwimWaveInPlace(
        swimWaveRef.current,
        elapsedSecRef.current,
        phaseOffset,
        animState === 'walk' ? 1.2 : animState === 'attack' ? 1.45 : 0.9,
      );
      if (bodyRootRef.current) {
        bodyRootRef.current.position.y = swim.bodyHeaveY;
        bodyRootRef.current.rotation.z = swim.bodyRollZ;
      }
      if (tailPelvisRef.current) {
        tailPelvisRef.current.rotation.x = swim.pelvisPitchX;
      }
      if (tailUpperRef.current) {
        tailUpperRef.current.rotation.x = swim.upperTailRotX;
      }
      if (tailLowerRef.current) {
        tailLowerRef.current.rotation.x = swim.lowerTailRotX;
      }
      if (tailFinRef.current) {
        tailFinRef.current.rotation.x = swim.caudalFinRotX;
      }
    } else {
      if (bodyRootRef.current) {
        bodyRootRef.current.position.y = pose.bodyBobY;
      }
      if (leftLegRef.current) {
        leftLegRef.current.rotation.x = pose.leftLimbRotX;
      }
      if (rightLegRef.current) {
        rightLegRef.current.rotation.x = pose.rightLimbRotX;
      }
    }
    if (torsoRef.current) {
      const baseTilt = Number.isFinite(age.postureTilt) ? age.postureTilt : 0;
      torsoRef.current.rotation.x = baseTilt + pose.bodyTiltX;
    }
    if (leftArmRef.current) {
      leftArmRef.current.rotation.x =
        animState === 'celebrate' ? pose.leftLimbRotX : pose.rightLimbRotX * 0.7;
    }
    if (rightArmRef.current) {
      rightArmRef.current.rotation.x =
        animState === 'attack' || animState === 'celebrate'
          ? pose.weaponSwingX
          : pose.leftLimbRotX * 0.7;
    }

    const sec = secondaryNodesRef.current;
    if (sec.wingLeft) {
      sec.wingLeft.rotation.z = sec.wingLeftBaseRotZ + pose.wingFlapZ;
    }
    if (sec.wingRight) {
      sec.wingRight.rotation.z = sec.wingRightBaseRotZ - pose.wingFlapZ;
    }
    if (sec.capeMain) {
      sec.capeMain.rotation.x = sec.capeMainBaseRotX + pose.capeSwayX;
    }
  });

  return (
    <group ref={bodyRootRef} name="character_placeholder">
      {useMermaidTail ? (
        <group ref={tailPelvisRef} name="mermaid_tail_rig" position={[0, 0.56, 0]} rotation={[0.56, 0, 0]}>
          <group ref={tailUpperRef} position={[0, -0.02, 0]}>
            <mesh geometry={geos.mermaidTailUpper} material={mats.outfit} position={[0, -0.18, 0]} castShadow={shadows} receiveShadow={shadows} />
            <group ref={tailLowerRef} position={[0, -0.34, 0]}>
              <mesh geometry={geos.mermaidTailLower} material={mats.accent} position={[0, -0.17, 0]} castShadow={shadows} receiveShadow={shadows} />
              <group ref={tailFinRef} position={[0, -0.32, 0]}>
                <mesh geometry={geos.mermaidCaudalFin} material={mats.accent} scale={[1.15, 1.15, 1]} />
              </group>
            </group>
          </group>
        </group>
      ) : (
        <>
          <mesh ref={leftLegRef} geometry={geos.leg} material={mats.outfit} position={[-0.095, 0.28, 0]} castShadow={shadows} receiveShadow={shadows} />
          <mesh ref={rightLegRef} geometry={geos.leg} material={mats.outfit} position={[0.095, 0.28, 0]} castShadow={shadows} receiveShadow={shadows} />
        </>
      )}
      <group ref={torsoRef} position={[0, 0.56, 0]} rotation={[age.postureTilt, 0, 0]}>
        <mesh geometry={geos.torso} material={mats.outfit} position={[0, 0.31, 0]} castShadow={shadows} receiveShadow={shadows} />
        {!isLowQuality && (
          <mesh geometry={geos.trimBand} material={mats.accent} position={[0, 0.18, 0]} castShadow={shadows} />
        )}
        <group name="socket_torso" position={[0, 0.31, 0]}>
          <ProceduralSocketParts items={partsBySocket.torso} shadows={shadows} />
        </group>
        <group ref={backSocketRef} name="socket_back" position={[0, 0.34, -0.17]}>
          <ProceduralSocketParts items={partsBySocket.back} shadows={shadows} />
        </group>
        <group name="socket_shoulders" position={[0, 0.54, 0]}>
          <ProceduralSocketParts items={partsBySocket.shoulders} shadows={shadows} />
        </group>
        <mesh ref={leftArmRef} geometry={geos.arm} material={mats.skin} position={[-0.27, 0.32, 0]} rotation={[0, 0, 0.12]} castShadow={shadows} receiveShadow={shadows} />
        <mesh ref={rightArmRef} geometry={geos.arm} material={mats.skin} position={[0.27, 0.32, 0]} rotation={[0, 0, -0.12]} castShadow={shadows} receiveShadow={shadows} />
        <group position={[0, 0.78, 0]} scale={age.headScale}>
          <mesh geometry={geos.head} material={mats.skin} castShadow={shadows} receiveShadow={shadows} />
          <mesh geometry={geos.hairCap} material={mats.hair} position={[0, 0.02, -0.01]} castShadow={shadows} />
          <mesh geometry={geos.visor} material={mats.accent} position={[0, 0.02, 0.165]} />
          <group name="socket_head">
            <ProceduralSocketParts items={partsBySocket.head} shadows={shadows} />
          </group>
        </group>
      </group>
      <group name="socket_base">
        <ProceduralSocketParts items={partsBySocket.base} shadows={shadows} />
      </group>
    </group>
  );
};

const SocketAttachment: React.FC<{
  url: string;
  socketNode: THREE.Object3D;
  shadows: boolean;
  thermalPresetId?: ThermalPresetId;
}> = ({
  url,
  socketNode,
  shadows,
  thermalPresetId,
}) => {
  const isAvailable = useGlbAvailable(url, thermalPresetId);
  if (!isAvailable) return null;
  return createPortal(
    <SafeGLTFModel url={url} castShadow={shadows} receiveShadow={shadows} fallback={null} loadingFallback={null} />,
    socketNode,
  );
};

export const CharacterAssembler: React.FC<CharacterAssemblerProps> = ({
  recipe,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  graphicsQuality = 'medium',
  thermalPresetId,
  forceProcedural = false,
  animState = 'idle',
  phaseOffset = 0,
  animate = true,
  combatVfxPool,
  vfxKindOverride,
  onAnimVfxCue,
  underwaterForm,
  team = 'ally',
}) => {
  const age = getAgeStageModifiers(recipe.ageStage);
  const profile = getGraphicsProfile(graphicsQuality);
  const animThermalProfile = useMemo(
    () => resolveAnimThermalProfile(thermalPresetId),
    [thermalPresetId],
  );
  const animVfxCue = useMemo(
    () => resolveAnimVfxSyncCue(animState, vfxKindOverride),
    [animState, vfxKindOverride],
  );
  const hybridRenderPlan = useMemo(
    () =>
      resolveHybridRaceRenderPlan(recipe.raceId, {
        availableGlbPaths: DEFAULT_AVAILABLE_RACE_GLB_PATHS,
        thermalPresetId,
        forceProcedural,
      }),
    [recipe.raceId, thermalPresetId, forceProcedural],
  );
  const isThermalForcedProcedural =
    hybridRenderPlan.mode === 'procedural_fallback' &&
    hybridRenderPlan.fallbackReason === 'THERMAL_FORCE_PROCEDURAL';
  const baseUrl =
    !isThermalForcedProcedural && recipe.slots?.base
      ? resolveCharacterAssetPath('base', recipe.slots.base)
      : null;
  const isBaseAvailable = useGlbAvailable(baseUrl, thermalPresetId);
  const isGlbRuntimeActive = Boolean(!isThermalForcedProcedural && baseUrl && isBaseAvailable);
  const [socketNodes, setSocketNodes] = useState<Partial<Record<string, THREE.Object3D>>>({});

  // Pre-allocated Phase 19 runtime animation controller refs (zero per-frame allocations)
  const glbMotionRootRef = useRef<THREE.Group | null>(null);
  const glbSceneRef = useRef<THREE.Object3D | null>(null);
  const glbClipsRef = useRef<ReadonlyArray<THREE.AnimationClip>>([]);
  const glbClipNamesRef = useRef<string[]>([]);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const activeActionRef = useRef<THREE.AnimationAction | null>(null);
  const useProceduralFallbackRef = useRef<boolean>(true);
  const weaponSocketRef = useRef<THREE.Object3D | null>(null);
  const weaponSocketBaseRotXRef = useRef<number>(0);
  const glbPoseRef = useRef<ProceduralPoseOutput>(createProceduralPoseOutput());
  const glbPoseOptionsRef = useRef<EvaluateProceduralPoseOptions>({
    phaseOffset,
    archetype: hybridRenderPlan.profile.archetype,
    enableSecondaryMotion: animThermalProfile.enableSecondaryMotion,
  });
  const glbElapsedSecRef = useRef<number>(0);
  const glbAccumulatedMsRef = useRef<number>(0);
  const glbStepDeltaSecRef = useRef<number>(0);
  const glbPrevNormTimeRef = useRef<number>(0);
  const glbVfxCallbackRef = useRef(onAnimVfxCue);
  glbVfxCallbackRef.current = onAnimVfxCue;
  const glbPositionRef = useRef(position);
  glbPositionRef.current = position;
  const animStateRef = useRef<UnitAnimState>(animState);
  animStateRef.current = animState;

  const combinedScale = useMemo<[number, number, number]>(() => {
    if (Array.isArray(scale)) {
      return [scale[0] * age.bodyScale, scale[1] * age.bodyScale, scale[2] * age.bodyScale];
    }
    const uniform = scale * age.bodyScale;
    return [uniform, uniform, uniform];
  }, [scale, age.bodyScale]);

  const applyGlbClipSelection = useCallback((state: UnitAnimState) => {
    const mixer = mixerRef.current;
    const clips = glbClipsRef.current;
    const match = matchGlbAnimationClip(glbClipNamesRef.current, state);

    if (!mixer || match.useProceduralFallback || !match.matchedClipName) {
      if (activeActionRef.current) {
        activeActionRef.current.stop();
        activeActionRef.current = null;
      }
      useProceduralFallbackRef.current = true;
      return;
    }

    let matchedClip: THREE.AnimationClip | null = null;
    for (let i = 0; i < clips.length; i += 1) {
      if (clips[i].name === match.matchedClipName) {
        matchedClip = clips[i];
        break;
      }
    }

    if (!matchedClip) {
      if (activeActionRef.current) {
        activeActionRef.current.stop();
        activeActionRef.current = null;
      }
      useProceduralFallbackRef.current = true;
      return;
    }

    const nextAction = mixer.clipAction(matchedClip);
    nextAction.timeScale = match.playbackSpeed;

    const prevAction = activeActionRef.current;
    if (prevAction && prevAction !== nextAction) {
      prevAction.crossFadeTo(nextAction.reset().play(), 0.18, false);
    } else if (!nextAction.isRunning()) {
      nextAction.reset().fadeIn(0.18).play();
    }

    activeActionRef.current = nextAction;
    useProceduralFallbackRef.current = false;

    // Reset procedural wrapper offsets cleanly when switching back to authored GLB clips.
    if (glbMotionRootRef.current) {
      glbMotionRootRef.current.position.y = 0;
      glbMotionRootRef.current.rotation.x = 0;
    }
    if (weaponSocketRef.current) {
      weaponSocketRef.current.rotation.x = weaponSocketBaseRotXRef.current;
    }
  }, []);

  const handleBaseReady = useCallback(
    (
      clonedScene: THREE.Object3D,
      _bounds: SafeGLTFBounds,
      animations?: ReadonlyArray<THREE.AnimationClip>,
    ) => {
      const discovered: Partial<Record<string, THREE.Object3D>> = {};
      for (const socketName of Object.values(CHARACTER_SOCKETS)) {
        const node = clonedScene.getObjectByName(socketName);
        if (node) discovered[socketName] = node;
      }
      discovered[CHARACTER_SOCKETS.head]?.scale.setScalar(age.headScale);
      setSocketNodes(discovered);

      const weaponNode = discovered[CHARACTER_SOCKETS.handR] ?? null;
      weaponSocketRef.current = weaponNode;
      weaponSocketBaseRotXRef.current = weaponNode ? weaponNode.rotation.x : 0;

      // Dispose any previous mixer before binding the new cloned scene.
      if (mixerRef.current && glbSceneRef.current) {
        mixerRef.current.stopAllAction();
        mixerRef.current.uncacheRoot(glbSceneRef.current);
      }

      const rimColorHex = resolveTeamRimColor(team);
      const rimIntensity = team === 'boss' ? 0.62 : team === 'enemy' ? 0.52 : 0.44;
      clonedScene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh || !mesh.isMesh || !mesh.material) return;
        const matsArr = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (let i = 0; i < matsArr.length; i += 1) {
          const mat = matsArr[i];
          if (mat && (mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
            patchFresnelRimIntoMaterial(mat as THREE.MeshStandardMaterial, {
              enabled: true,
              rimColorHex,
              rimPower: 2.6,
              rimIntensity,
            });
          }
        }
      });

      glbSceneRef.current = clonedScene;
      const safeClips = animations ?? [];
      glbClipsRef.current = safeClips;
      glbClipNamesRef.current = safeClips.map((clip) => clip.name);
      mixerRef.current = safeClips.length > 0 ? new THREE.AnimationMixer(clonedScene) : null;
      activeActionRef.current = null;
      applyGlbClipSelection(animStateRef.current);
    },
    [age.headScale, applyGlbClipSelection, team],
  );

  useEffect(() => {
    glbPoseOptionsRef.current = {
      phaseOffset,
      archetype: hybridRenderPlan.profile.archetype,
      enableSecondaryMotion: animThermalProfile.enableSecondaryMotion,
    };
  }, [phaseOffset, hybridRenderPlan.profile.archetype, animThermalProfile.enableSecondaryMotion]);

  useEffect(() => {
    glbPrevNormTimeRef.current = 0;
    if (isGlbRuntimeActive) {
      applyGlbClipSelection(animState);
    }
  }, [isGlbRuntimeActive, animState, applyGlbClipSelection]);

  useEffect(() => {
    return () => {
      if (mixerRef.current && glbSceneRef.current) {
        mixerRef.current.stopAllAction();
        mixerRef.current.uncacheRoot(glbSceneRef.current);
      }
      mixerRef.current = null;
      activeActionRef.current = null;
      glbSceneRef.current = null;
    };
  }, []);

  useFrame((_, delta) => {
    if (!animate || !isGlbRuntimeActive) return;

    const safeDelta = Number.isFinite(delta) && delta > 0 ? Math.min(delta, 0.1) : 0;
    glbElapsedSecRef.current += safeDelta;
    glbStepDeltaSecRef.current += safeDelta;
    glbAccumulatedMsRef.current += safeDelta * 1000;

    const intervalMs = animThermalProfile.updateIntervalMs;
    if (glbAccumulatedMsRef.current < intervalMs) {
      return;
    }
    const stepDeltaSec = glbStepDeltaSecRef.current;
    glbStepDeltaSecRef.current = 0;
    glbAccumulatedMsRef.current %= intervalMs;

    if (!useProceduralFallbackRef.current && mixerRef.current) {
      mixerRef.current.update(stepDeltaSec);
      if (animVfxCue && (combatVfxPool || glbVfxCallbackRef.current)) {
        const activeAction = activeActionRef.current;
        const clipDuration = activeAction ? activeAction.getClip().duration : 0;
        const nextNorm =
          activeAction && Number.isFinite(clipDuration) && clipDuration > 0
            ? (((activeAction.time % clipDuration) + clipDuration) % clipDuration) / clipDuration
            : computeProceduralNormalizedTime(glbElapsedSecRef.current, animState);
        if (shouldFireSyncedVfxCue(glbPrevNormTimeRef.current, nextNorm, animVfxCue)) {
          const pos = glbPositionRef.current;
          const spawned = combatVfxPool
            ? spawnCombatVfxInPlace(combatVfxPool, {
                kind: animVfxCue.vfxKind,
                x: pos[0],
                y: pos[1] + 0.95,
                z: pos[2],
                colorHex: animVfxCue.defaultColorHex,
                durationMs: animVfxCue.defaultDurationMs,
                presetId: thermalPresetId,
              })
            : null;
          glbVfxCallbackRef.current?.(animVfxCue, spawned);
        }
        glbPrevNormTimeRef.current = nextNorm;
      }
      return;
    }

    // Procedural fallback motion for `.glb` models lacking a clip for the active state.
    const pose = evaluateProceduralPoseInPlace(
      glbPoseRef.current,
      animState,
      glbElapsedSecRef.current,
      glbPoseOptionsRef.current,
    );

    if (animVfxCue && (combatVfxPool || glbVfxCallbackRef.current)) {
      const nextNorm = computeProceduralNormalizedTime(glbElapsedSecRef.current, animState);
      if (shouldFireSyncedVfxCue(glbPrevNormTimeRef.current, nextNorm, animVfxCue)) {
        const pos = glbPositionRef.current;
        const spawned = combatVfxPool
          ? spawnCombatVfxInPlace(combatVfxPool, {
              kind: animVfxCue.vfxKind,
              x: pos[0],
              y: pos[1] + 0.95,
              z: pos[2],
              colorHex: animVfxCue.defaultColorHex,
              durationMs: animVfxCue.defaultDurationMs,
              presetId: thermalPresetId,
            })
          : null;
        glbVfxCallbackRef.current?.(animVfxCue, spawned);
      }
      glbPrevNormTimeRef.current = nextNorm;
    }

    if (glbMotionRootRef.current) {
      glbMotionRootRef.current.position.y = pose.bodyBobY;
      glbMotionRootRef.current.rotation.x = pose.bodyTiltX;
    }
    if (weaponSocketRef.current) {
      weaponSocketRef.current.rotation.x =
        weaponSocketBaseRotXRef.current + pose.weaponSwingX;
    }
  });

  const detailLevel: GeometryDetailLevel =
    graphicsQuality === 'low' || graphicsQuality === 'high' ? graphicsQuality : 'medium';

  const placeholder = (
    <StylizedCharacterPlaceholder
      recipe={recipe}
      shadows={profile.shadows}
      isLowQuality={graphicsQuality === 'low' || thermalPresetId === 'ultra_cool'}
      raceProfile={hybridRenderPlan.profile}
      detailLevel={detailLevel}
      thermalPresetId={thermalPresetId}
      animState={animState}
      phaseOffset={phaseOffset}
      animate={animate}
      position={position}
      combatVfxPool={combatVfxPool}
      vfxKindOverride={vfxKindOverride}
      onAnimVfxCue={onAnimVfxCue}
      underwaterForm={underwaterForm}
      team={team}
    />
  );

  return (
    <group position={position} rotation={rotation} scale={combinedScale}>
      {isGlbRuntimeActive && baseUrl ? (
        <group ref={glbMotionRootRef} name="character_glb_motion_root">
          <SafeGLTFModel
            url={baseUrl}
            alignBottomToZero
            cloneMaterials
            castShadow={profile.shadows}
            receiveShadow={profile.shadows}
            fallback={placeholder}
            loadingFallback={placeholder}
            onSceneReady={handleBaseReady}
          />
          {ATTACHABLE_SLOTS.map((slotKey) => {
            const assetId = recipe.slots?.[slotKey];
            const socketNode = socketNodes[CHARACTER_SLOT_SOCKETS[slotKey]];
            if (!assetId || !socketNode) return null;
            return (
              <SocketAttachment
                key={`${slotKey}:${assetId}`}
                url={resolveCharacterAssetPath(slotKey, assetId)}
                socketNode={socketNode}
                shadows={profile.shadows}
                thermalPresetId={thermalPresetId}
              />
            );
          })}
        </group>
      ) : (
        placeholder
      )}
    </group>
  );
};

export default CharacterAssembler;
