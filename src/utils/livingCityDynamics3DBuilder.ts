import * as THREE from 'three';
import {
  computeCityRoadPoint,
  evaluateDayNightCycle,
  type CityRoadPoint,
  type DayNightLightingState,
  type LivingCityProfile,
} from './livingCityDynamicsEngine';

import {
  computeRoutineWaypoint,
  getAgentRoleForIndex,
  getAgentRoleTunicHex,
  type CityAgentRole,
  type RoutineWaypointTarget,
} from './cityDailyRoutineRouter';
import {
  resolveRaceVisualProfile,
  type RaceVisualProfile,
} from './raceArchetypeVisuals';
import {
  classifyCrowdEntityLod,
  resolveCrowdThermalBatchPolicy,
  writeInstanceTransformMatrixInPlace,
  type CrowdMatrixWriteBuffer,
} from './crowdInstancedLodEngine';
import type { ThermalPresetId } from './thermalPerformanceEngine';

export const LIVING_CITY_DYNAMICS_ROOT_NAME = 'living_city_dynamics_root';

export interface LivingCityLodOptions {
  presetId?: ThermalPresetId;
  cameraX?: number;
  cameraZ?: number;
}

interface SafeProfileMetrics {
  cityRadius: number;
  walkerCount: number;
  caravanCount: number;
  cloudCount: number;
  lanternCount: number;
  ambientMoteCount: number;
  trafficSpeedMultiplier: number;
  lanternAccentHex: string;
}

// Module-level scratch helpers reused across frames for strictly zero allocations inside updateLivingCityDynamicsGroup
const _scratchObj = new THREE.Object3D();
const _scratchColor = new THREE.Color();
const _scratchColorB = new THREE.Color();
const _scratchPos: CityRoadPoint = { x: 0, y: 0, z: 0 };
const _scratchNextPos: CityRoadPoint = { x: 0, y: 0, z: 0 };
const _scratchRoutineTarget: RoutineWaypointTarget = { x: 0, z: 0, hub: 'plaza' };
const _scratchProfileMetrics: SafeProfileMetrics = {
  cityRadius: 12,
  walkerCount: 6,
  caravanCount: 2,
  cloudCount: 3,
  lanternCount: 6,
  ambientMoteCount: 8,
  trafficSpeedMultiplier: 1,
  lanternAccentHex: '#fbbf24',
};
const _defaultRaceVisualProfile: RaceVisualProfile = resolveRaceVisualProfile('human');

const CARAVAN_PALETTE: ReadonlyArray<string> = ['#d97706', '#b45309', '#ca8a04', '#9a3412'];
const DEFAULT_INITIAL_DAY_PROGRESS = 0.35;

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function sanitizeCount(value: number, min: number, max: number, fallback: number): number {
  return Math.round(clampFinite(value, min, max, fallback));
}

function populateSafeProfileMetrics(
  profile: LivingCityProfile | null | undefined,
  out: SafeProfileMetrics,
): SafeProfileMetrics {
  out.cityRadius = clampFinite(profile?.cityRadius ?? 12, 4, 60, 12);
  out.walkerCount = sanitizeCount(profile?.walkerCount ?? 6, 6, 32, 6);
  out.caravanCount = sanitizeCount(profile?.caravanCount ?? 2, 2, 8, 2);
  out.cloudCount = sanitizeCount(profile?.cloudCount ?? 3, 3, 8, 3);
  out.lanternCount = sanitizeCount(profile?.lanternCount ?? 6, 6, 16, 6);
  out.ambientMoteCount = sanitizeCount(profile?.ambientMoteCount ?? 8, 8, 24, 8);
  out.trafficSpeedMultiplier = clampFinite(profile?.trafficSpeedMultiplier ?? 1, 0.55, 1.45, 1);
  out.lanternAccentHex =
    typeof profile?.lanternAccentHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(profile.lanternAccentHex)
      ? profile.lanternAccentHex
      : '#fbbf24';
  return out;
}

function resolveActiveDayProgress01(
  dayProgress01: number | undefined,
  lighting: DayNightLightingState,
  safeElapsed: number,
): number {
  if (typeof dayProgress01 === 'number' && Number.isFinite(dayProgress01)) {
    const wrapped = dayProgress01 % 1;
    return wrapped < 0 ? wrapped + 1 : wrapped;
  }
  const lightingRec = lighting as unknown as {
    dayProgress01?: unknown;
    dayProgress?: unknown;
    cycleProgress?: unknown;
  };
  const candidate =
    typeof lightingRec?.dayProgress01 === 'number'
      ? lightingRec.dayProgress01
      : typeof lightingRec?.dayProgress === 'number'
        ? lightingRec.dayProgress
        : typeof lightingRec?.cycleProgress === 'number'
          ? lightingRec.cycleProgress
          : NaN;
  if (Number.isFinite(candidate)) {
    const wrapped = candidate % 1;
    return wrapped < 0 ? wrapped + 1 : wrapped;
  }
  const fallback = (DEFAULT_INITIAL_DAY_PROGRESS + safeElapsed * 0.006) % 1;
  return fallback < 0 ? fallback + 1 : fallback;
}

function createRaceFeatureGeometry(
  featureType: RaceVisualProfile['featureType'],
): THREE.BufferGeometry {
  switch (featureType) {
    case 'tall_ears_halo': {
      const geo = new THREE.TorusGeometry(0.095, 0.017, 6, 14);
      geo.rotateX(Math.PI / 2);
      return geo;
    }
    case 'horned_helm': {
      const geo = new THREE.TorusGeometry(0.092, 0.022, 6, 12, Math.PI * 1.15);
      geo.rotateZ(Math.PI * 0.925);
      return geo;
    }
    case 'beast_mane': {
      const geo = new THREE.DodecahedronGeometry(0.098, 0);
      geo.scale(1.16, 0.84, 1.22);
      return geo;
    }
    case 'floating_orb': {
      return new THREE.OctahedronGeometry(0.068, 0);
    }
    case 'chitin_antennae': {
      const geo = new THREE.TorusGeometry(0.09, 0.016, 5, 10, Math.PI * 0.95);
      geo.rotateZ(Math.PI * 1.025);
      return geo;
    }
    case 'crown_crest':
    default: {
      return new THREE.CylinderGeometry(0.072, 0.054, 0.062, 6);
    }
  }
}

function resolveBuilderRaceId(profile: LivingCityProfile, raceId?: string): string {
  if (typeof raceId === 'string' && raceId.trim().length > 0) {
    return raceId;
  }
  const profileRaceId = (profile as LivingCityProfile & { raceId?: unknown })?.raceId;
  if (typeof profileRaceId === 'string' && profileRaceId.trim().length > 0) {
    return profileRaceId;
  }
  return 'human';
}

function computeWalkerBobY(
  floatsAboveGround: boolean,
  safeElapsed: number,
  strideMul: number,
  trafficSpeedMultiplier: number,
  index: number,
): number {
  if (floatsAboveGround) {
    const hover = 0.16 + Math.sin(safeElapsed * 2.8 + index * 1.15) * 0.055;
    return clampFinite(hover, 0.08, 0.28, 0.16);
  }
  const stepBob =
    Math.abs(Math.sin(safeElapsed * 6.5 * strideMul * trafficSpeedMultiplier + index * 1.3)) * 0.04;
  return clampFinite(stepBob, 0, 0.06, 0);
}

/**
 * Populates `_scratchObj` for a specific walker instanced layer with strictly zero allocations.
 */
function setWalkerPartTransform(
  partKind: 'body' | 'head' | 'shadow' | 'feature' | 'tool',
  posX: number,
  posZ: number,
  yaw: number,
  baseScale: number,
  bobY: number,
  safeElapsed: number,
  index: number,
  role: CityAgentRole,
  raceVisual: RaceVisualProfile,
): void {
  const bx = clampFinite(raceVisual.bodyScale[0], 0.65, 1.6, 1);
  const by = clampFinite(raceVisual.bodyScale[1], 0.65, 1.6, 1);
  const bz = clampFinite(raceVisual.bodyScale[2], 0.65, 1.6, 1);
  const hs = clampFinite(raceVisual.headScale, 0.7, 1.4, 1);
  const headCenterY = bobY + (0.27 * by + 0.072 * hs) * baseScale;

  if (partKind === 'body') {
    _scratchObj.position.set(posX, bobY, posZ);
    _scratchObj.rotation.set(0, yaw, 0);
    _scratchObj.scale.set(baseScale * bx, baseScale * by, baseScale * bz);
    _scratchObj.updateMatrix();
    return;
  }

  if (partKind === 'head') {
    _scratchObj.position.set(posX, headCenterY, posZ);
    _scratchObj.rotation.set(0, yaw, 0);
    _scratchObj.scale.setScalar(baseScale * hs);
    _scratchObj.updateMatrix();
    return;
  }

  if (partKind === 'shadow') {
    const hoverShrink = raceVisual.floatsAboveGround
      ? clampFinite(0.86 - (bobY - 0.16) * 1.2, 0.62, 0.94, 0.82)
      : 1;
    _scratchObj.position.set(posX, 0, posZ);
    _scratchObj.rotation.set(0, yaw, 0);
    _scratchObj.scale.set(baseScale * bx * hoverShrink, 1, baseScale * bz * hoverShrink);
    _scratchObj.updateMatrix();
    return;
  }

  if (partKind === 'feature') {
    const fScale = baseScale * hs;
    switch (raceVisual.featureType) {
      case 'tall_ears_halo':
        _scratchObj.position.set(posX, headCenterY + 0.115 * fScale, posZ);
        _scratchObj.rotation.set(0, yaw + safeElapsed * 0.9 + index, 0);
        _scratchObj.scale.setScalar(fScale);
        break;
      case 'horned_helm':
        _scratchObj.position.set(posX, headCenterY + 0.068 * fScale, posZ);
        _scratchObj.rotation.set(0, yaw, 0);
        _scratchObj.scale.set(fScale * 1.12, fScale * 1.05, fScale * 1.05);
        break;
      case 'beast_mane':
        _scratchObj.position.set(posX, headCenterY - 0.015 * fScale, posZ);
        _scratchObj.rotation.set(0, yaw, 0);
        _scratchObj.scale.set(fScale * 1.14, fScale * 0.94, fScale * 1.14);
        break;
      case 'floating_orb': {
        const orbBob = Math.sin(safeElapsed * 4.2 + index * 1.7) * 0.02;
        _scratchObj.position.set(posX, headCenterY + 0.135 * fScale + orbBob, posZ);
        _scratchObj.rotation.set(safeElapsed * 1.1 + index, yaw + safeElapsed * 1.7, 0);
        _scratchObj.scale.setScalar(fScale);
        break;
      }
      case 'chitin_antennae': {
        const twitch = Math.sin(safeElapsed * 7.2 + index * 2.1) * 0.07;
        _scratchObj.position.set(posX, headCenterY + 0.082 * fScale, posZ);
        _scratchObj.rotation.set(0.28 + twitch, yaw, 0);
        _scratchObj.scale.setScalar(fScale);
        break;
      }
      case 'crown_crest':
      default:
        _scratchObj.position.set(posX, headCenterY + 0.088 * fScale, posZ);
        _scratchObj.rotation.set(0, yaw, 0);
        _scratchObj.scale.setScalar(fScale);
        break;
    }
    _scratchObj.updateMatrix();
    return;
  }

  // 'tool' — compact merchant supply pack on back or hunter spear at right flank (citizens stay sleek)
  const sinYaw = Math.sin(yaw);
  const cosYaw = Math.cos(yaw);
  if (role === 'merchant') {
    const localZ = -0.145 * baseScale * bz;
    _scratchObj.position.set(
      posX + sinYaw * localZ,
      bobY + 0.165 * baseScale * by,
      posZ + cosYaw * localZ,
    );
    _scratchObj.rotation.set(0, yaw, 0);
    _scratchObj.scale.set(baseScale * 1.12, baseScale * 1.04, baseScale * 0.94);
  } else if (role === 'hunter') {
    const localX = 0.165 * baseScale * bx;
    const localZ = 0.04 * baseScale * bz;
    _scratchObj.position.set(
      posX + cosYaw * localX + sinYaw * localZ,
      bobY + 0.25 * baseScale * by,
      posZ - sinYaw * localX + cosYaw * localZ,
    );
    _scratchObj.rotation.set(0.14, yaw, 0);
    _scratchObj.scale.set(baseScale * 0.24, baseScale * 3.4, baseScale * 0.24);
  } else {
    _scratchObj.position.set(posX, bobY, posZ);
    _scratchObj.rotation.set(0, yaw, 0);
    _scratchObj.scale.setScalar(0.0001);
  }
  _scratchObj.updateMatrix();
}

/**
 * Builds a lightweight, mobile-safe 3D living city dynamics group using InstancedMesh
 * for strolling citizens, supply caravans, glowing street lanterns, drifting clouds, and ambient motes.
 */
export function buildLivingCityDynamicsGroup(
  profile: LivingCityProfile,
  raceId?: string,
): THREE.Group {
  const root = new THREE.Group();
  root.name = LIVING_CITY_DYNAMICS_ROOT_NAME;

  const safe = populateSafeProfileMetrics(profile, _scratchProfileMetrics);
  const resolvedRaceId = resolveBuilderRaceId(profile, raceId);
  const raceVisual = resolveRaceVisualProfile(resolvedRaceId);
  const strideMul = clampFinite(raceVisual.strideSpeedMul, 0.65, 1.5, 1);

  const walkerRoles: CityAgentRole[] = new Array(safe.walkerCount);
  const walkerPosX = new Float32Array(safe.walkerCount);
  const walkerPosZ = new Float32Array(safe.walkerCount);
  const walkerYaw = new Float32Array(safe.walkerCount);

  // 1. Stylized strolling villagers (race-scaled tunic + tinted head + silhouette crest + role tool + soft shadow)
  const walkerTunicGeo = new THREE.CylinderGeometry(0.108, 0.148, 0.25, 8);
  walkerTunicGeo.translate(0, 0.145, 0);
  const walkerTunicMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.78,
    metalness: 0.06,
  });
  const walkersMesh = new THREE.InstancedMesh(walkerTunicGeo, walkerTunicMat, safe.walkerCount);
  walkersMesh.name = 'city_walkers_instanced';
  walkersMesh.frustumCulled = false;

  const walkerHeadGeo = new THREE.SphereGeometry(0.082, 8, 8);
  const isGlowingSpirit = raceVisual.archetype === 'elemental_spirit';
  const walkerHeadMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: isGlowingSpirit ? raceVisual.accentHex : '#000000',
    emissiveIntensity: isGlowingSpirit ? 0.35 : 0,
    roughness: isGlowingSpirit ? 0.38 : 0.62,
    metalness: isGlowingSpirit ? 0.12 : 0.02,
  });
  const walkerHeadsMesh = new THREE.InstancedMesh(walkerHeadGeo, walkerHeadMat, safe.walkerCount);
  walkerHeadsMesh.name = 'city_walker_heads_instanced';
  walkerHeadsMesh.frustumCulled = false;

  const walkerFeatureGeo = createRaceFeatureGeometry(raceVisual.featureType);
  const hasGlowingFeature =
    raceVisual.featureType === 'floating_orb' || raceVisual.featureType === 'tall_ears_halo';
  const walkerFeatureMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: hasGlowingFeature ? raceVisual.accentHex : '#000000',
    emissiveIntensity: hasGlowingFeature ? 0.55 : 0,
    roughness: 0.34,
    metalness: 0.58,
  });
  const walkerFeaturesMesh = new THREE.InstancedMesh(
    walkerFeatureGeo,
    walkerFeatureMat,
    safe.walkerCount,
  );
  walkerFeaturesMesh.name = 'city_walker_features_instanced';
  walkerFeaturesMesh.frustumCulled = false;

  const walkerToolGeo = new THREE.BoxGeometry(0.11, 0.14, 0.09);
  const walkerToolMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.42,
    metalness: 0.48,
  });
  const walkerToolsMesh = new THREE.InstancedMesh(walkerToolGeo, walkerToolMat, safe.walkerCount);
  walkerToolsMesh.name = 'city_walker_tools_instanced';
  walkerToolsMesh.frustumCulled = false;

  const walkerShadowGeo = new THREE.CircleGeometry(0.17, 12);
  walkerShadowGeo.rotateX(-Math.PI / 2);
  walkerShadowGeo.translate(0, 0.014, 0);
  const walkerShadowMat = new THREE.MeshBasicMaterial({
    color: '#090d16',
    transparent: true,
    opacity: raceVisual.floatsAboveGround ? 0.32 : 0.4,
    depthWrite: false,
  });
  const walkerShadowsMesh = new THREE.InstancedMesh(walkerShadowGeo, walkerShadowMat, safe.walkerCount);
  walkerShadowsMesh.name = 'city_walker_shadows_instanced';
  walkerShadowsMesh.frustumCulled = false;

  const headRaceBlend =
    raceVisual.archetype === 'elemental_spirit'
      ? 0.78
      : raceVisual.archetype === 'insectoid_chitin'
        ? 0.62
        : raceVisual.archetype === 'quadruped_beast'
          ? 0.44
          : 0.14;

  for (let i = 0; i < safe.walkerCount; i += 1) {
    const role = getAgentRoleForIndex(i);
    walkerRoles[i] = role;
    computeRoutineWaypoint(i, role, DEFAULT_INITIAL_DAY_PROGRESS, safe.cityRadius, _scratchRoutineTarget);
    walkerPosX[i] = _scratchRoutineTarget.x;
    walkerPosZ[i] = _scratchRoutineTarget.z;
    walkerYaw[i] = (i * 1.1) % (Math.PI * 2);

    const s = 0.9 + (i % 3) * 0.08;
    const initialBobY = computeWalkerBobY(
      raceVisual.floatsAboveGround,
      0,
      strideMul,
      safe.trafficSpeedMultiplier,
      i,
    );

    setWalkerPartTransform('body', walkerPosX[i], walkerPosZ[i], walkerYaw[i], s, initialBobY, 0, i, role, raceVisual);
    walkersMesh.setMatrixAt(i, _scratchObj.matrix);

    setWalkerPartTransform('head', walkerPosX[i], walkerPosZ[i], walkerYaw[i], s, initialBobY, 0, i, role, raceVisual);
    walkerHeadsMesh.setMatrixAt(i, _scratchObj.matrix);

    setWalkerPartTransform('shadow', walkerPosX[i], walkerPosZ[i], walkerYaw[i], s, initialBobY, 0, i, role, raceVisual);
    walkerShadowsMesh.setMatrixAt(i, _scratchObj.matrix);

    setWalkerPartTransform('feature', walkerPosX[i], walkerPosZ[i], walkerYaw[i], s, initialBobY, 0, i, role, raceVisual);
    walkerFeaturesMesh.setMatrixAt(i, _scratchObj.matrix);

    setWalkerPartTransform('tool', walkerPosX[i], walkerPosZ[i], walkerYaw[i], s, initialBobY, 0, i, role, raceVisual);
    walkerToolsMesh.setMatrixAt(i, _scratchObj.matrix);

    // Blend role tunic cleanly with racial primary/accent palette
    const roleHex = getAgentRoleTunicHex(role, i);
    const raceWeight = role === 'citizen' ? 0.54 : role === 'hunter' ? 0.46 : 0.4;
    _scratchColor.set(roleHex);
    _scratchColorB.set(i % 4 === 0 ? raceVisual.accentHex : raceVisual.primaryHex);
    _scratchColor.lerp(_scratchColorB, raceWeight);
    walkersMesh.setColorAt(i, _scratchColor);

    // Subtle racial harmony on head material
    _scratchColor.set('#f3cfb3');
    _scratchColorB.set(isGlowingSpirit ? raceVisual.accentHex : raceVisual.primaryHex);
    _scratchColor.lerp(_scratchColorB, headRaceBlend);
    walkerHeadsMesh.setColorAt(i, _scratchColor);

    // Distinct racial crest / halo / horn accent tint
    _scratchColor.set(i % 2 === 0 ? raceVisual.accentHex : raceVisual.armorTrimHex);
    _scratchColorB.set(roleHex);
    _scratchColor.lerp(_scratchColorB, 0.22);
    walkerFeaturesMesh.setColorAt(i, _scratchColor);

    // Distinct role tool tint (warm merchant leather pack / trimmed hunter spear)
    if (role === 'merchant') {
      _scratchColor.set('#b45309');
      _scratchColorB.set(raceVisual.accentHex);
      _scratchColor.lerp(_scratchColorB, 0.35);
    } else if (role === 'hunter') {
      _scratchColor.set(raceVisual.armorTrimHex);
      _scratchColorB.set(raceVisual.accentHex);
      _scratchColor.lerp(_scratchColorB, 0.42);
    } else {
      _scratchColor.set(raceVisual.armorTrimHex);
    }
    walkerToolsMesh.setColorAt(i, _scratchColor);
  }
  walkersMesh.instanceMatrix.needsUpdate = true;
  walkerHeadsMesh.instanceMatrix.needsUpdate = true;
  walkerShadowsMesh.instanceMatrix.needsUpdate = true;
  walkerFeaturesMesh.instanceMatrix.needsUpdate = true;
  walkerToolsMesh.instanceMatrix.needsUpdate = true;
  if (walkersMesh.instanceColor) walkersMesh.instanceColor.needsUpdate = true;
  if (walkerHeadsMesh.instanceColor) walkerHeadsMesh.instanceColor.needsUpdate = true;
  if (walkerFeaturesMesh.instanceColor) walkerFeaturesMesh.instanceColor.needsUpdate = true;
  if (walkerToolsMesh.instanceColor) walkerToolsMesh.instanceColor.needsUpdate = true;

  walkersMesh.userData.walkerRoles = walkerRoles;
  const walkerHeadMatrixBuffer: CrowdMatrixWriteBuffer | null =
    walkerHeadsMesh.instanceMatrix?.array instanceof Float32Array
      ? {
          matrices: walkerHeadsMesh.instanceMatrix.array,
          count: safe.walkerCount,
          capacity: safe.walkerCount,
        }
      : null;
  const walkerBodyMatrixBuffer: CrowdMatrixWriteBuffer | null =
    walkersMesh.instanceMatrix?.array instanceof Float32Array
      ? {
          matrices: walkersMesh.instanceMatrix.array,
          count: safe.walkerCount,
          capacity: safe.walkerCount,
        }
      : null;
  const walkerShadowMatrixBuffer: CrowdMatrixWriteBuffer | null =
    walkerShadowsMesh.instanceMatrix?.array instanceof Float32Array
      ? {
          matrices: walkerShadowsMesh.instanceMatrix.array,
          count: safe.walkerCount,
          capacity: safe.walkerCount,
        }
      : null;
  const walkerLodBuffer = new Uint8Array(safe.walkerCount);

  root.userData.schemaVersion = 2;
  root.userData.raceId = resolvedRaceId;
  root.userData.raceVisualProfile = raceVisual;
  root.userData.walkerRoles = walkerRoles;
  root.userData.walkerPosX = walkerPosX;
  root.userData.walkerPosZ = walkerPosZ;
  root.userData.walkerYaw = walkerYaw;
  root.userData.walkerLastElapsed = 0;
  root.userData.maxWalkerCount = safe.walkerCount;
  root.userData.maxCaravanCount = safe.caravanCount;
  root.userData.maxMoteCount = safe.ambientMoteCount;
  root.userData.walkerHeadMatrixBuffer = walkerHeadMatrixBuffer;
  root.userData.walkerBodyMatrixBuffer = walkerBodyMatrixBuffer;
  root.userData.walkerShadowMatrixBuffer = walkerShadowMatrixBuffer;
  root.userData.walkerLodBuffer = walkerLodBuffer;
  root.add(walkerShadowsMesh, walkersMesh, walkerHeadsMesh, walkerFeaturesMesh, walkerToolsMesh);

  // 2. Supply caravans (InstancedMesh gliding along the outer ring road)
  const caravanGeo = new THREE.BoxGeometry(0.64, 0.42, 1.02);
  caravanGeo.translate(0, 0.25, 0);
  const caravanMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.65,
    metalness: 0.28,
  });
  const caravansMesh = new THREE.InstancedMesh(caravanGeo, caravanMat, safe.caravanCount);
  caravansMesh.name = 'city_caravans_instanced';
  caravansMesh.frustumCulled = false;

  for (let i = 0; i < safe.caravanCount; i += 1) {
    const outerRoute = i % 2 === 0 ? 4 : 2;
    computeCityRoadPoint(outerRoute, i / safe.caravanCount, safe.cityRadius, _scratchPos);
    _scratchObj.position.set(_scratchPos.x, 0, _scratchPos.z);
    _scratchObj.rotation.set(0, 0, 0);
    _scratchObj.scale.setScalar(1);
    _scratchObj.updateMatrix();
    caravansMesh.setMatrixAt(i, _scratchObj.matrix);
    _scratchColor.set(CARAVAN_PALETTE[i % CARAVAN_PALETTE.length]);
    caravansMesh.setColorAt(i, _scratchColor);
  }
  caravansMesh.instanceMatrix.needsUpdate = true;
  if (caravansMesh.instanceColor) caravansMesh.instanceColor.needsUpdate = true;
  root.add(caravansMesh);

  // 3. Compact low warm-stone courtyard bollards + subtle glowing lantern crystals (zero tall dark vertical poles)
  const postGeo = new THREE.CylinderGeometry(0.072, 0.096, 0.14, 6);
  postGeo.translate(0, 0.07, 0);
  const postMat = new THREE.MeshStandardMaterial({
    color: '#a89984',
    roughness: 0.9,
    metalness: 0.05,
  });
  const postsMesh = new THREE.InstancedMesh(postGeo, postMat, safe.lanternCount);
  postsMesh.name = 'city_lantern_posts_instanced';
  postsMesh.frustumCulled = false;

  const lanternGeo = new THREE.OctahedronGeometry(0.072, 0);
  lanternGeo.translate(0, 0.175, 0);
  const lanternMat = new THREE.MeshStandardMaterial({
    color: safe.lanternAccentHex,
    emissive: safe.lanternAccentHex,
    emissiveIntensity: 0.4,
    roughness: 0.25,
    metalness: 0.15,
  });
  const lanternsMesh = new THREE.InstancedMesh(lanternGeo, lanternMat, safe.lanternCount);
  lanternsMesh.name = 'city_lanterns_instanced';
  lanternsMesh.frustumCulled = false;

  for (let i = 0; i < safe.lanternCount; i += 1) {
    const progress = (i + 0.5) / safe.lanternCount;
    const route = i % 3 === 0 ? 0 : i % 3 === 1 ? 2 : 4;
    computeCityRoadPoint(route, progress, safe.cityRadius, _scratchPos);
    _scratchObj.position.set(_scratchPos.x, 0, _scratchPos.z);
    _scratchObj.rotation.set(0, (i * Math.PI) / 4, 0);
    _scratchObj.scale.setScalar(1);
    _scratchObj.updateMatrix();
    postsMesh.setMatrixAt(i, _scratchObj.matrix);
    lanternsMesh.setMatrixAt(i, _scratchObj.matrix);
  }
  postsMesh.instanceMatrix.needsUpdate = true;
  lanternsMesh.instanceMatrix.needsUpdate = true;
  root.add(postsMesh, lanternsMesh);

  // 4. Low-poly drifting cloud puffs
  const cloudsGroup = new THREE.Group();
  cloudsGroup.name = 'city_clouds_group';
  const cloudPuffGeo = new THREE.IcosahedronGeometry(1, 0);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.92,
    metalness: 0.0,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });

  for (let i = 0; i < safe.cloudCount; i += 1) {
    const cloudCluster = new THREE.Group();
    cloudCluster.name = `city_cloud_${i}`;
    const frac = safe.cloudCount > 1 ? i / (safe.cloudCount - 1) : 0.5;
    const baseY = safe.cityRadius * (0.65 + frac * 0.3);
    const orbitRadius = safe.cityRadius * (0.35 + ((i * 0.37) % 0.6));
    const baseAngle = (i / safe.cloudCount) * Math.PI * 2;
    const scaleBase = clampFinite(safe.cityRadius * 0.09, 0.55, 2.8, 1.1);

    cloudCluster.position.set(
      Math.cos(baseAngle) * orbitRadius,
      baseY,
      Math.sin(baseAngle) * orbitRadius,
    );
    cloudCluster.userData = {
      baseY,
      orbitRadius,
      baseAngle,
      speed: 0.045 + (i % 3) * 0.015,
    };

    const puffOffsets: ReadonlyArray<[number, number, number, number]> = [
      [0, 0, 0, 1.0],
      [-0.85, -0.14, 0.12, 0.72],
      [0.88, -0.1, -0.1, 0.76],
    ];
    for (let p = 0; p < puffOffsets.length; p += 1) {
      const [ox, oy, oz, s] = puffOffsets[p];
      const puff = new THREE.Mesh(cloudPuffGeo, cloudMat);
      puff.position.set(ox * scaleBase, oy * scaleBase, oz * scaleBase);
      puff.scale.set(scaleBase * s * 1.25, scaleBase * s * 0.65, scaleBase * s * 0.9);
      cloudCluster.add(puff);
    }

    cloudsGroup.add(cloudCluster);
  }
  root.add(cloudsGroup);

  // 5. Rising ambient hearth/energy motes (InstancedMesh)
  const moteGeo = new THREE.OctahedronGeometry(0.11, 0);
  const moteMat = new THREE.MeshStandardMaterial({
    color: safe.lanternAccentHex,
    emissive: safe.lanternAccentHex,
    emissiveIntensity: 1.15,
    roughness: 0.2,
    metalness: 0.1,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const motesMesh = new THREE.InstancedMesh(moteGeo, moteMat, safe.ambientMoteCount);
  motesMesh.name = 'city_ambient_motes_instanced';
  motesMesh.frustumCulled = false;

  for (let i = 0; i < safe.ambientMoteCount; i += 1) {
    const angle = (i / safe.ambientMoteCount) * Math.PI * 2;
    const dist = safe.cityRadius * (0.18 + ((i * 0.29) % 0.62));
    _scratchObj.position.set(Math.cos(angle) * dist, 0.6 + (i % 4) * 0.8, Math.sin(angle) * dist);
    _scratchObj.rotation.set(0, angle, 0);
    _scratchObj.scale.setScalar(0.8);
    _scratchObj.updateMatrix();
    motesMesh.setMatrixAt(i, _scratchObj.matrix);
  }
  motesMesh.instanceMatrix.needsUpdate = true;
  root.add(motesMesh);

  return root;
}

/**
 * Updates all dynamic city instances and clouds for the current elapsed time with strictly zero allocations,
 * and returns the evaluated DayNightLightingState so scene lighting can synchronize smoothly.
 */
export function updateLivingCityDynamicsGroup(
  group: THREE.Group,
  profile: LivingCityProfile,
  elapsedSeconds: number,
  dayProgress01?: number,
  lodOptions?: LivingCityLodOptions,
): DayNightLightingState {
  const safeElapsed = typeof elapsedSeconds === 'number' && Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0;
  const lighting = evaluateDayNightCycle(safeElapsed);

  if (!group || !Array.isArray(group.children) || group.children.length === 0) {
    return lighting;
  }

  const safe = populateSafeProfileMetrics(profile, _scratchProfileMetrics);
  const activeDayProgress = resolveActiveDayProgress01(dayProgress01, lighting, safeElapsed);
  const raceVisual =
    (group.userData?.raceVisualProfile as RaceVisualProfile | undefined) ??
    _defaultRaceVisualProfile;
  const strideMul = clampFinite(raceVisual.strideSpeedMul, 0.65, 1.5, 1);

  const policy = resolveCrowdThermalBatchPolicy(
    lodOptions?.presetId ?? (group.userData?.thermalPresetId as ThermalPresetId | undefined),
  );
  const maxWalkerCapacity =
    typeof group.userData?.maxWalkerCount === 'number' && Number.isFinite(group.userData.maxWalkerCount)
      ? Math.max(0, Math.floor(group.userData.maxWalkerCount))
      : safe.walkerCount;
  const maxCaravanCapacity =
    typeof group.userData?.maxCaravanCount === 'number' && Number.isFinite(group.userData.maxCaravanCount)
      ? Math.max(0, Math.floor(group.userData.maxCaravanCount))
      : safe.caravanCount;
  const maxMoteCapacity =
    typeof group.userData?.maxMoteCount === 'number' && Number.isFinite(group.userData.maxMoteCount)
      ? Math.max(0, Math.floor(group.userData.maxMoteCount))
      : safe.ambientMoteCount;

  const activeWalkerBudget = Math.min(maxWalkerCapacity, safe.walkerCount, policy.maxCitizens);
  const hasCameraCoords =
    lodOptions !== undefined &&
    typeof lodOptions.cameraX === 'number' &&
    typeof lodOptions.cameraZ === 'number' &&
    Number.isFinite(lodOptions.cameraX) &&
    Number.isFinite(lodOptions.cameraZ);
  const camX = hasCameraCoords ? (lodOptions.cameraX as number) : 0;
  const camZ = hasCameraCoords ? (lodOptions.cameraZ as number) : 0;

  // Advance walker daily-routine positions once per frame so tunic, head, crest, tool, and shadow stay strictly synced
  const walkerRoles = Array.isArray(group.userData?.walkerRoles)
    ? (group.userData.walkerRoles as CityAgentRole[])
    : null;
  const walkerPosX = group.userData?.walkerPosX instanceof Float32Array ? group.userData.walkerPosX : null;
  const walkerPosZ = group.userData?.walkerPosZ instanceof Float32Array ? group.userData.walkerPosZ : null;
  const walkerYaw = group.userData?.walkerYaw instanceof Float32Array ? group.userData.walkerYaw : null;
  const walkerLodBuffer =
    group.userData?.walkerLodBuffer instanceof Uint8Array ? group.userData.walkerLodBuffer : null;
  const walkerHeadMatrixBuffer =
    (group.userData?.walkerHeadMatrixBuffer as CrowdMatrixWriteBuffer | null | undefined) ?? null;
  const walkerBodyMatrixBuffer =
    (group.userData?.walkerBodyMatrixBuffer as CrowdMatrixWriteBuffer | null | undefined) ?? null;
  const walkerShadowMatrixBuffer =
    (group.userData?.walkerShadowMatrixBuffer as CrowdMatrixWriteBuffer | null | undefined) ?? null;

  let anyNear = false;
  let anyNearOrMid = false;

  if (walkerPosX && walkerPosZ && walkerYaw) {
    const prevElapsed =
      typeof group.userData.walkerLastElapsed === 'number' && Number.isFinite(group.userData.walkerLastElapsed)
        ? group.userData.walkerLastElapsed
        : safeElapsed;
    const rawDt = safeElapsed - prevElapsed;
    group.userData.walkerLastElapsed = safeElapsed;

    const trackedCount = Math.min(activeWalkerBudget, walkerPosX.length, walkerPosZ.length, walkerYaw.length);
    for (let i = 0; i < trackedCount; i += 1) {
      const role = walkerRoles && i < walkerRoles.length ? walkerRoles[i] : getAgentRoleForIndex(i);
      computeRoutineWaypoint(i, role, activeDayProgress, safe.cityRadius, _scratchRoutineTarget);

      const patrolSpeed = (0.34 + (i % 4) * 0.08) * safe.trafficSpeedMultiplier * strideMul;
      const patrolPhase = safeElapsed * patrolSpeed + i * 1.73;
      const patrolRadius = safe.cityRadius * (role === 'hunter' ? 0.08 : role === 'merchant' ? 0.055 : 0.068);
      const targetX = _scratchRoutineTarget.x + Math.cos(patrolPhase) * patrolRadius;
      const targetZ = _scratchRoutineTarget.z + Math.sin(patrolPhase * 0.85) * patrolRadius;

      const curX = Number.isFinite(walkerPosX[i]) ? walkerPosX[i] : targetX;
      const curZ = Number.isFinite(walkerPosZ[i]) ? walkerPosZ[i] : targetZ;
      const dx = targetX - curX;
      const dz = targetZ - curZ;
      const dist = Math.hypot(dx, dz);

      let nextX = curX;
      let nextZ = curZ;
      let nextYaw = Number.isFinite(walkerYaw[i]) ? walkerYaw[i] : 0;

      if (rawDt > 0 && rawDt <= 1.5) {
        const walkSpeed =
          safe.cityRadius * (0.15 + (i % 3) * 0.025) * safe.trafficSpeedMultiplier * strideMul;
        const step = dist > 1e-5 ? Math.min(dist, walkSpeed * rawDt) : 0;
        if (step > 0) {
          const invDist = step / dist;
          nextX = curX + dx * invDist;
          nextZ = curZ + dz * invDist;
          nextYaw = Math.atan2(dx, dz);
        }
      } else if (rawDt > 1.5) {
        const jumpAlpha = 1 - Math.exp(-Math.min(rawDt, 12) * 0.65);
        nextX = curX + dx * jumpAlpha;
        nextZ = curZ + dz * jumpAlpha;
        if (dist > 1e-4) {
          nextYaw = Math.atan2(dx, dz);
        }
      } else if (rawDt < 0) {
        nextX = targetX;
        nextZ = targetZ;
        nextYaw = Math.atan2(-Math.sin(patrolPhase), Math.cos(patrolPhase * 0.85) * 0.85);
      }

      const safeX = Number.isFinite(nextX) ? nextX : 0;
      const safeZ = Number.isFinite(nextZ) ? nextZ : 0;
      walkerPosX[i] = safeX;
      walkerPosZ[i] = safeZ;
      walkerYaw[i] = Number.isFinite(nextYaw) ? nextYaw : 0;

      if (walkerLodBuffer && i < walkerLodBuffer.length) {
        if (hasCameraCoords) {
          const tier = classifyCrowdEntityLod(safeX, safeZ, camX, camZ, policy);
          const code =
            tier === 'near_full' ? 0 : tier === 'mid_simple' ? 1 : tier === 'far_billboard' ? 2 : 3;
          walkerLodBuffer[i] = code;
          if (code === 0) {
            anyNear = true;
            anyNearOrMid = true;
          } else if (code === 1) {
            anyNearOrMid = true;
          }
        } else {
          walkerLodBuffer[i] = 0;
          anyNear = true;
          anyNearOrMid = true;
        }
      }
    }
  } else {
    anyNear = true;
    anyNearOrMid = true;
  }

  const uniformBodyScale =
    Math.abs(raceVisual.bodyScale[0] - raceVisual.bodyScale[1]) < 0.001 &&
    Math.abs(raceVisual.bodyScale[1] - raceVisual.bodyScale[2]) < 0.001;
  const uniformShadowScale =
    !raceVisual.floatsAboveGround &&
    Math.abs(raceVisual.bodyScale[0] - raceVisual.bodyScale[2]) < 0.001 &&
    Math.abs(raceVisual.bodyScale[0] - 1) < 0.001;

  for (let c = 0; c < group.children.length; c += 1) {
    const child = group.children[c];

    if (
      child.name === 'city_walkers_instanced' ||
      child.name === 'city_walker_heads_instanced' ||
      child.name === 'city_walker_shadows_instanced' ||
      child.name === 'city_walker_features_instanced' ||
      child.name === 'city_walker_tools_instanced'
    ) {
      if (!child.visible) continue;
      const walkersMesh = child as THREE.InstancedMesh;
      const partKind =
        child.name === 'city_walkers_instanced'
          ? 'body'
          : child.name === 'city_walker_heads_instanced'
            ? 'head'
            : child.name === 'city_walker_shadows_instanced'
              ? 'shadow'
              : child.name === 'city_walker_features_instanced'
                ? 'feature'
                : 'tool';

      if (partKind === 'feature' && !anyNearOrMid) {
        walkersMesh.count = 0;
        continue;
      }
      if (partKind === 'tool' && !anyNear) {
        walkersMesh.count = 0;
        continue;
      }

      const count = activeWalkerBudget;
      walkersMesh.count = count;

      for (let i = 0; i < count; i += 1) {
        const lodCode = walkerLodBuffer && i < walkerLodBuffer.length ? walkerLodBuffer[i] : 0;
        const role = walkerRoles && i < walkerRoles.length ? walkerRoles[i] : getAgentRoleForIndex(i);
        let posX = 0;
        let posZ = 0;
        let yaw = 0;

        if (walkerPosX && walkerPosZ && walkerYaw && i < walkerPosX.length) {
          posX = walkerPosX[i];
          posZ = walkerPosZ[i];
          yaw = walkerYaw[i];
        } else {
          computeRoutineWaypoint(i, role, activeDayProgress, safe.cityRadius, _scratchRoutineTarget);
          const patrolSpeed = (0.34 + (i % 4) * 0.08) * safe.trafficSpeedMultiplier * strideMul;
          const patrolPhase = safeElapsed * patrolSpeed + i * 1.73;
          const patrolRadius = safe.cityRadius * 0.065;
          posX = _scratchRoutineTarget.x + Math.cos(patrolPhase) * patrolRadius;
          posZ = _scratchRoutineTarget.z + Math.sin(patrolPhase * 0.85) * patrolRadius;
          yaw = Math.atan2(-Math.sin(patrolPhase), Math.cos(patrolPhase * 0.85) * 0.85);
        }

        const isHiddenByLod =
          lodCode === 3 ||
          (partKind === 'feature' && lodCode >= 2) ||
          (partKind === 'tool' && lodCode >= 1);
        const baseScale = isHiddenByLod ? 0 : 0.9 + (i % 3) * 0.08;
        const bobY = isHiddenByLod
          ? 0
          : computeWalkerBobY(
              raceVisual.floatsAboveGround,
              safeElapsed,
              strideMul,
              safe.trafficSpeedMultiplier,
              i,
            );

        if (partKind === 'head' && walkerHeadMatrixBuffer) {
          const by = clampFinite(raceVisual.bodyScale[1], 0.65, 1.6, 1);
          const hs = clampFinite(raceVisual.headScale, 0.7, 1.4, 1);
          const headCenterY = bobY + (0.27 * by + 0.072 * hs) * baseScale;
          writeInstanceTransformMatrixInPlace(
            walkerHeadMatrixBuffer,
            i,
            posX,
            headCenterY,
            posZ,
            yaw,
            baseScale * hs,
          );
          continue;
        }

        if (partKind === 'body' && walkerBodyMatrixBuffer && (isHiddenByLod || uniformBodyScale)) {
          const bx = clampFinite(raceVisual.bodyScale[0], 0.65, 1.6, 1);
          writeInstanceTransformMatrixInPlace(
            walkerBodyMatrixBuffer,
            i,
            posX,
            bobY,
            posZ,
            yaw,
            baseScale * bx,
          );
          continue;
        }

        if (partKind === 'shadow' && walkerShadowMatrixBuffer && (isHiddenByLod || uniformShadowScale)) {
          writeInstanceTransformMatrixInPlace(
            walkerShadowMatrixBuffer,
            i,
            posX,
            0,
            posZ,
            yaw,
            baseScale,
          );
          continue;
        }

        setWalkerPartTransform(
          partKind,
          posX,
          posZ,
          yaw,
          baseScale,
          bobY,
          safeElapsed,
          i,
          role,
          raceVisual,
        );
        walkersMesh.setMatrixAt(i, _scratchObj.matrix);
      }
      walkersMesh.instanceMatrix.needsUpdate = true;
    } else if (child.name === 'city_caravans_instanced') {
      const caravansMesh = child as THREE.InstancedMesh;
      const count = Math.min(maxCaravanCapacity, safe.caravanCount);
      caravansMesh.count = count;
      for (let i = 0; i < count; i += 1) {
        const outerRoute = i % 2 === 0 ? 4 : 2;
        const speed = (0.015 + (i % 2) * 0.003) * safe.trafficSpeedMultiplier;
        const progress = i / count + safeElapsed * speed;
        computeCityRoadPoint(outerRoute, progress, safe.cityRadius, _scratchPos);
        computeCityRoadPoint(outerRoute, progress + 0.006, safe.cityRadius, _scratchNextPos);

        const dx = _scratchNextPos.x - _scratchPos.x;
        const dz = _scratchNextPos.z - _scratchPos.z;
        const yaw = dx !== 0 || dz !== 0 ? Math.atan2(dx, dz) : 0;
        const swayRoll = Math.sin(safeElapsed * 3.2 + i * 2.1) * 0.03;

        _scratchObj.position.set(_scratchPos.x, 0, _scratchPos.z);
        _scratchObj.rotation.set(0, yaw, swayRoll);
        _scratchObj.scale.setScalar(1);
        _scratchObj.updateMatrix();
        caravansMesh.setMatrixAt(i, _scratchObj.matrix);
      }
      caravansMesh.instanceMatrix.needsUpdate = true;
    } else if (child.name === 'city_lanterns_instanced') {
      const lanternsMesh = child as THREE.InstancedMesh;
      const mat = lanternsMesh.material as THREE.MeshStandardMaterial | undefined;
      if (mat && typeof mat.emissiveIntensity === 'number') {
        mat.emissiveIntensity = lighting.lanternGlowIntensity;
      }
    } else if (child.name === 'city_clouds_group') {
      const clouds = child.children;
      for (let i = 0; i < clouds.length; i += 1) {
        const cloud = clouds[i];
        const baseY = typeof cloud.userData.baseY === 'number' ? cloud.userData.baseY : safe.cityRadius * 0.78;
        const orbitRadius =
          typeof cloud.userData.orbitRadius === 'number' ? cloud.userData.orbitRadius : safe.cityRadius * 0.55;
        const baseAngle = typeof cloud.userData.baseAngle === 'number' ? cloud.userData.baseAngle : i;
        const speed = typeof cloud.userData.speed === 'number' ? cloud.userData.speed : 0.05;

        const angle = baseAngle + safeElapsed * speed;
        const bob = Math.sin(safeElapsed * 0.55 + i * 1.4) * 0.25;
        cloud.position.set(
          Math.cos(angle) * orbitRadius,
          clampFinite(baseY + bob, safe.cityRadius * 0.65, safe.cityRadius * 0.95, safe.cityRadius * 0.8),
          Math.sin(angle) * orbitRadius,
        );
        cloud.rotation.y = -angle;
      }
    } else if (child.name === 'city_ambient_motes_instanced') {
      const motesMesh = child as THREE.InstancedMesh;
      const thermalMoteFactor =
        policy.maxCitizens <= 24 ? 0.5 : policy.maxCitizens <= 48 ? 0.75 : 1;
      const count = Math.min(
        maxMoteCapacity,
        safe.ambientMoteCount,
        Math.max(4, Math.round(safe.ambientMoteCount * thermalMoteFactor)),
      );
      motesMesh.count = count;
      const maxHeight = safe.cityRadius * 0.55;
      for (let i = 0; i < count; i += 1) {
        const baseAngle = (i / count) * Math.PI * 2;
        const baseDist = safe.cityRadius * (0.18 + ((i * 0.29) % 0.62));
        const lifeRaw = (i / count + safeElapsed * (0.11 + (i % 3) * 0.025) * safe.trafficSpeedMultiplier) % 1;
        const life = lifeRaw < 0 ? lifeRaw + 1 : lifeRaw;

        const spiralAngle = baseAngle + life * 1.6 + safeElapsed * 0.35;
        const y = 0.4 + life * maxHeight;
        const scale = Math.sin(life * Math.PI) * (0.65 + (lighting.lanternGlowIntensity / 1.8) * 0.45);

        _scratchObj.position.set(
          Math.cos(spiralAngle) * baseDist,
          y,
          Math.sin(spiralAngle) * baseDist,
        );
        _scratchObj.rotation.set(life * Math.PI, spiralAngle, 0);
        _scratchObj.scale.setScalar(Math.max(0.05, scale));
        _scratchObj.updateMatrix();
        motesMesh.setMatrixAt(i, _scratchObj.matrix);
      }
      motesMesh.instanceMatrix.needsUpdate = true;
    }
  }

  return lighting;
}

/**
 * Cleanly traverses and disposes all unique geometries, materials, and instanced buffers with zero WebGL leaks.
 */
export function disposeLivingCityDynamicsGroup(group: THREE.Group): void {
  if (!group) return;

  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  group.traverse((obj) => {
    const renderable = obj as THREE.Object3D & {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
      dispose?: () => void;
    };
    if (renderable.geometry) {
      geometries.add(renderable.geometry);
    }
    if (renderable.material) {
      if (Array.isArray(renderable.material)) {
        for (let i = 0; i < renderable.material.length; i += 1) {
          const mat = renderable.material[i];
          if (mat) materials.add(mat);
        }
      } else {
        materials.add(renderable.material);
      }
    }
    if (obj instanceof THREE.InstancedMesh && typeof obj.dispose === 'function') {
      obj.dispose();
    }
  });

  geometries.forEach((geo) => geo.dispose());
  materials.forEach((mat) => mat.dispose());
  group.clear();
}
