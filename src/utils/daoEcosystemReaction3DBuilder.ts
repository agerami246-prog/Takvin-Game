import * as THREE from 'three';
import {
  DEFAULT_PILGRIM_HEX,
  DEFAULT_SWARM_HEX,
  MAX_PILGRIM_COUNT,
  MAX_SWARM_COUNT,
  MIN_PILGRIM_COUNT,
  MIN_SWARM_COUNT,
  evaluateSurfaceAgentPosition,
  type DaoEcosystemReactionProfile,
} from './daoEcosystemReactionEngine';
import {
  resolveCrowdThermalBatchPolicy,
  writeInstanceTransformMatrixInPlace,
  type CrowdMatrixWriteBuffer,
} from './crowdInstancedLodEngine';
import type { ThermalPresetId } from './thermalPerformanceEngine';

export const DAO_ECOSYSTEM_REACTION_ROOT_NAME = 'dao_ecosystem_reaction_root';
export const CITIZEN_PILGRIMS_INSTANCED_NAME = 'citizen_pilgrims_instanced';
export const ECOSYSTEM_SWARM_INSTANCED_NAME = 'ecosystem_swarm_instanced';

interface DaoEcosystemReactionUserData {
  pilgrimsMesh: THREE.InstancedMesh;
  swarmMesh: THREE.InstancedMesh;
  scratchDummy: THREE.Object3D;
  maxPilgrimCount: number;
  maxSwarmCount: number;
  pilgrimMatrixBuffer: CrowdMatrixWriteBuffer | null;
}

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, value));
}

function createAdditiveEmissiveMaterial(
  colorHex: string,
  emissiveIntensity: number,
  opacity: number,
): THREE.MeshStandardMaterial {
  const safeHex =
    typeof colorHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(colorHex.trim())
      ? colorHex.trim()
      : DEFAULT_PILGRIM_HEX;
  const color = new THREE.Color(safeHex);
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: clampFinite(emissiveIntensity, 0.4, 3.0, 1.4),
    roughness: 0.22,
    metalness: 0.35,
    transparent: true,
    opacity: clampFinite(opacity, 0.2, 1.0, 0.88),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
}

/**
 * Builds the 3D citizen pilgrimage caravan & ecosystem swarm group using ONLY two
 * mobile-safe `THREE.InstancedMesh` draw calls (`citizen_pilgrims_instanced` and
 * `ecosystem_swarm_instanced`).
 */
export function buildDaoEcosystemReactionGroup(
  profile: DaoEcosystemReactionProfile,
  planetRadius: number,
): THREE.Group {
  const root = new THREE.Group();
  root.name = DAO_ECOSYSTEM_REACTION_ROOT_NAME;

  if (!profile) {
    return root;
  }

  const safeRadius = clampFinite(planetRadius, 0.5, 10000, 10);
  const pilgrimCount = Math.floor(
    clampFinite(
      profile.pilgrimCount,
      MIN_PILGRIM_COUNT,
      MAX_PILGRIM_COUNT,
      MIN_PILGRIM_COUNT,
    ),
  );
  const swarmCount = Math.floor(
    clampFinite(
      profile.swarmCount,
      MIN_SWARM_COUNT,
      MAX_SWARM_COUNT,
      MIN_SWARM_COUNT,
    ),
  );

  // 1. Citizen pilgrim light-caravans (glowing low-poly octahedron lanterns)
  const pilgrimBaseSize = safeRadius * 0.0125;
  const pilgrimGeo = new THREE.OctahedronGeometry(pilgrimBaseSize, 0);
  const pilgrimMat = createAdditiveEmissiveMaterial(
    profile.pilgrimHex || DEFAULT_PILGRIM_HEX,
    1.65,
    0.92,
  );
  const pilgrimsMesh = new THREE.InstancedMesh(
    pilgrimGeo,
    pilgrimMat,
    pilgrimCount,
  );
  pilgrimsMesh.name = CITIZEN_PILGRIMS_INSTANCED_NAME;
  pilgrimsMesh.frustumCulled = false;

  // 2. Ecosystem biome swarm sprites (low-poly elongated diamond/winglet motes)
  const swarmBaseSize = safeRadius * 0.0095;
  const swarmGeo = new THREE.OctahedronGeometry(swarmBaseSize, 0);
  swarmGeo.scale(1.35, 0.65, 1.35);
  const swarmMat = createAdditiveEmissiveMaterial(
    profile.swarmHex || DEFAULT_SWARM_HEX,
    1.45,
    0.84,
  );
  const swarmMesh = new THREE.InstancedMesh(swarmGeo, swarmMat, swarmCount);
  swarmMesh.name = ECOSYSTEM_SWARM_INSTANCED_NAME;
  swarmMesh.frustumCulled = false;

  const scratchDummy = new THREE.Object3D();
  const pilgrimMatrixBuffer: CrowdMatrixWriteBuffer | null =
    pilgrimsMesh.instanceMatrix?.array instanceof Float32Array
      ? {
          matrices: pilgrimsMesh.instanceMatrix.array,
          count: pilgrimCount,
          capacity: pilgrimCount,
        }
      : null;

  root.userData = {
    pilgrimsMesh,
    swarmMesh,
    scratchDummy,
    maxPilgrimCount: pilgrimCount,
    maxSwarmCount: swarmCount,
    pilgrimMatrixBuffer,
  } satisfies DaoEcosystemReactionUserData;

  root.add(pilgrimsMesh, swarmMesh);

  // Populate initial matrices at t = 0
  updateDaoEcosystemReactionGroup(root, profile, safeRadius, 0);

  return root;
}

/**
 * Updates both `THREE.InstancedMesh` transforms per frame with zero garbage allocation.
 */
export function updateDaoEcosystemReactionGroup(
  group: THREE.Group,
  profile: DaoEcosystemReactionProfile,
  planetRadius: number,
  elapsedSeconds: number,
  presetId?: ThermalPresetId,
): void {
  if (!group || !profile) return;

  const userData = group.userData as Partial<DaoEcosystemReactionUserData> | undefined;
  const pilgrimsMesh =
    userData?.pilgrimsMesh ??
    (group.getObjectByName(CITIZEN_PILGRIMS_INSTANCED_NAME) as
      | THREE.InstancedMesh
      | undefined);
  const swarmMesh =
    userData?.swarmMesh ??
    (group.getObjectByName(ECOSYSTEM_SWARM_INSTANCED_NAME) as
      | THREE.InstancedMesh
      | undefined);

  if (!pilgrimsMesh || !swarmMesh) return;

  let dummy = userData?.scratchDummy;
  if (!dummy) {
    dummy = new THREE.Object3D();
    group.userData = {
      ...group.userData,
      pilgrimsMesh,
      swarmMesh,
      scratchDummy: dummy,
    };
  }

  const safeRadius = clampFinite(planetRadius, 0.5, 10000, 10);
  const safeElapsed =
    typeof elapsedSeconds === 'number' && Number.isFinite(elapsedSeconds)
      ? elapsedSeconds
      : 0;
  const lanternPulseFreq = clampFinite(
    profile.templeLanternPulseHz,
    0.6,
    3.5,
    1.2,
  );
  const globalLanternPulse =
    1 + Math.sin(safeElapsed * lanternPulseFreq * Math.PI * 2) * 0.12;

  const policy = resolveCrowdThermalBatchPolicy(presetId);
  const maxPilgrims =
    typeof userData?.maxPilgrimCount === 'number' && Number.isFinite(userData.maxPilgrimCount)
      ? userData.maxPilgrimCount
      : pilgrimsMesh.count;
  const maxSwarm =
    typeof userData?.maxSwarmCount === 'number' && Number.isFinite(userData.maxSwarmCount)
      ? userData.maxSwarmCount
      : swarmMesh.count;

  const pilgrimSeeds = Array.isArray(profile.pilgrimSeeds)
    ? profile.pilgrimSeeds
    : [];
  const pilgrimLimit = Math.min(maxPilgrims, pilgrimSeeds.length, policy.maxCitizens);
  pilgrimsMesh.count = pilgrimLimit;

  const pilgrimMatrixBuffer = userData?.pilgrimMatrixBuffer ?? null;

  for (let i = 0; i < pilgrimLimit; i += 1) {
    const seed = pilgrimSeeds[i];
    const pos = evaluateSurfaceAgentPosition(
      seed,
      safeElapsed,
      profile.pilgrimSpeed,
      profile.convergeTowardCapital,
      safeRadius,
    );
    const rotY = safeElapsed * 1.4 + i * 0.5;
    const scale = pos.scalePulse * globalLanternPulse;
    if (
      pilgrimMatrixBuffer &&
      writeInstanceTransformMatrixInPlace(
        pilgrimMatrixBuffer,
        i,
        pos.x,
        pos.y,
        pos.z,
        rotY,
        scale,
      )
    ) {
      continue;
    }
    dummy.position.set(pos.x, pos.y, pos.z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    pilgrimsMesh.setMatrixAt(i, dummy.matrix);
  }
  pilgrimsMesh.instanceMatrix.needsUpdate = true;

  const swarmSeeds = Array.isArray(profile.swarmSeeds) ? profile.swarmSeeds : [];
  const swarmLimit = Math.min(maxSwarm, swarmSeeds.length, policy.maxWildlife);
  swarmMesh.count = swarmLimit;

  for (let i = 0; i < swarmLimit; i += 1) {
    const seed = swarmSeeds[i];
    const pos = evaluateSurfaceAgentPosition(
      seed,
      safeElapsed,
      profile.swarmSpeed,
      profile.convergeTowardCapital,
      safeRadius,
    );
    dummy.position.set(pos.x, pos.y, pos.z);
    dummy.rotation.set(
      Math.sin(safeElapsed * 2.2 + i) * 0.35,
      safeElapsed * 2.1 + i * 0.7,
      0,
    );
    dummy.scale.setScalar(pos.scalePulse);
    dummy.updateMatrix();
    swarmMesh.setMatrixAt(i, dummy.matrix);
  }
  swarmMesh.instanceMatrix.needsUpdate = true;
}

/**
 * Cleanly disposes all geometries and materials inside the Dao ecosystem reaction group.
 */
export function disposeDaoEcosystemReactionGroup(group: THREE.Group): void {
  if (!group) return;

  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  group.traverse((obj) => {
    const renderable = obj as THREE.Object3D & {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };
    if (renderable.geometry) {
      geometries.add(renderable.geometry);
    }
    if (renderable.material) {
      if (Array.isArray(renderable.material)) {
        for (const mat of renderable.material) {
          if (mat) materials.add(mat);
        }
      } else {
        materials.add(renderable.material);
      }
    }
  });

  geometries.forEach((geo) => geo.dispose());
  materials.forEach((mat) => mat.dispose());
  group.userData = {};
  group.clear();
}
