import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type {
  GraphicsQualityMode,
  PlanetCardTheme,
  RecentCardChoice,
  SeedSkin,
} from '../types/game';
import { getActiveLawVisualProfile, type LawVisualProfile } from '../utils/lawVisualEffects';
import { getSeasonalVisualTheme } from '../utils/seasonalThemeAndEvents';
import type { GameSeasonId } from '../utils/gameCalendarTimeEngine';
import {
  computeCityMoraleVisualProfile,
  type CityMoraleVisualProfile,
} from '../utils/cityMoraleVisualEngine';
import type { CityPolicyDecreeId } from '../utils/cityPolicyVisualEngine';
import {
  SENSORY_PRECIP_MAX_INSTANCES_COOL,
  type MutableSensoryRenderState,
} from '../utils/takvinAiSensoryBridge';
import type { ThermalTier } from '../utils/takvinAi/types';
import type { MutableDynamicWeatherState } from '../utils/dynamicWeatherStateEngine';

export interface ReactiveCityPlacement {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
}

export interface ReactivePlanetProfile {
  energyFactor: number;
  natureIntensity: number;
  techIntensity: number;
  warIntensity: number;
  magicIntensity: number;
  wisdomFactor: number;
  populationFactor: number;
}

export function computeReactivePlanetProfile(
  energy: number,
  wisdom: number,
  population: number,
  recentCardHistory: readonly RecentCardChoice[] = [],
): ReactivePlanetProfile {
  const safeEnergy = Math.max(0, Number.isFinite(energy) ? energy : 0);
  const safeWisdom = Math.max(0, Number.isFinite(wisdom) ? wisdom : 0);
  const safePopulation = Math.max(0, Number.isFinite(population) ? population : 0);

  const energyFactor = THREE.MathUtils.clamp(safeEnergy / 280, 0, 1.45);
  const wisdomFactor = THREE.MathUtils.clamp(safeWisdom / 320, 0, 1.35);
  const populationFactor = THREE.MathUtils.clamp(safePopulation / 450, 0, 1.35);

  const counts: Record<PlanetCardTheme, number> = {
    nature: 0,
    war: 0,
    magic: 0,
    technology: 0,
  };

  // Weighted recency: newest cards carry stronger visual weight while older recent cards keep lingering impact
  const windowSlice = recentCardHistory.slice(-20);
  const total = windowSlice.length;
  for (let i = 0; i < total; i += 1) {
    const entry = windowSlice[i];
    const recencyWeight = 0.55 + ((i + 1) / Math.max(1, total)) * 0.75;
    if (entry.theme in counts) {
      counts[entry.theme] += recencyWeight;
    }
  }

  const natureIntensity = THREE.MathUtils.clamp(
    counts.nature * 0.34 + (counts.nature > 0 ? populationFactor * 0.14 : 0),
    0,
    1.4,
  );
  const techIntensity = THREE.MathUtils.clamp(
    counts.technology * 0.36 + (counts.technology > 0 ? energyFactor * 0.12 : 0),
    0,
    1.4,
  );
  const warIntensity = THREE.MathUtils.clamp(counts.war * 0.36, 0, 1.4);
  const magicIntensity = THREE.MathUtils.clamp(
    counts.magic * 0.36 + (counts.magic > 0 ? wisdomFactor * 0.16 : 0),
    0,
    1.4,
  );

  return {
    energyFactor,
    natureIntensity,
    techIntensity,
    warIntensity,
    magicIntensity,
    wisdomFactor,
    populationFactor,
  };
}

function hashSeed(n: number): number {
  const x = Math.sin(n * 19.371 + 47.913) * 43758.5453;
  return x - Math.floor(x);
}

// Reusable scratch objects to keep render loop GC-free
const _scratchObj = new THREE.Object3D();
const _scratchColor = new THREE.Color();
const _scratchTargetColor = new THREE.Color();

/**
 * War crater impact zones exported so Terrain shader can also scorch the ground around these craters.
 */
export const WAR_CRATER_RAW_SPOTS: ReadonlyArray<{ x: number; z: number; radius: number }> = [
  { x: -165, z: 335, radius: 52 },
  { x: 185, z: 245, radius: 58 },
  { x: -245, z: 85, radius: 64 },
  { x: 295, z: 410, radius: 50 },
  { x: -115, z: -175, radius: 60 },
  { x: 155, z: -265, radius: 54 },
  { x: -390, z: 390, radius: 56 },
];

/* -------------------------------------------------------------------------- */
/* 1. Atmosphere Shader / Fresnel Glow around the Planet                      */
/* -------------------------------------------------------------------------- */

interface PlanetAtmosphereFresnel3DProps {
  seedSkin: SeedSkin;
  energyFactor: number;
  magicIntensity: number;
  nightIntensity: number;
  isHellModeActive: boolean;
  focusTargetRef: React.MutableRefObject<{ x: number; z: number }>;
  prefersReducedMotion: boolean;
  activeLawIds?: string[];
  season?: GameSeasonId;
}

export const PlanetAtmosphereFresnel3D: React.FC<PlanetAtmosphereFresnel3DProps> = ({
  seedSkin,
  energyFactor,
  magicIntensity,
  nightIntensity,
  isHellModeActive,
  focusTargetRef,
  prefersReducedMotion,
  activeLawIds,
  season = 'spring',
}) => {
  const outerShellRef = useRef<THREE.Mesh | null>(null);
  const innerShellRef = useRef<THREE.Mesh | null>(null);
  const smoothedEnergyRef = useRef(energyFactor);
  const smoothedMagicRef = useRef(magicIntensity);

  const lawProfile = useMemo(
    () => getActiveLawVisualProfile(activeLawIds ?? []),
    [activeLawIds],
  );
  const seasonalTheme = useMemo(() => getSeasonalVisualTheme(season), [season]);

  const primaryCol = useMemo(() => {
    const base = new THREE.Color(seedSkin.accentColor)
      .lerp(new THREE.Color('#38bdf8'), 0.45)
      .lerp(new THREE.Color(seasonalTheme.daylightTintHex), 0.22);
    if (lawProfile.hasActiveLaw) {
      base.lerp(new THREE.Color(lawProfile.skyTintHex), lawProfile.auraIntensity * 0.65);
    }
    return base;
  }, [seedSkin.accentColor, lawProfile, seasonalTheme.daylightTintHex]);
  const energyCol = useMemo(() => {
    const base = new THREE.Color('#22d3ee')
      .lerp(new THREE.Color(seedSkin.primaryColor), 0.28)
      .lerp(new THREE.Color(seasonalTheme.particleColorHex), 0.18);
    if (lawProfile.hasActiveLaw) {
      base.lerp(new THREE.Color(lawProfile.primaryHex), lawProfile.auraIntensity * 0.7);
    }
    return base;
  }, [seedSkin.primaryColor, lawProfile, seasonalTheme.particleColorHex]);
  const magicCol = useMemo(
    () =>
      lawProfile.hasActiveLaw
        ? new THREE.Color('#c084fc').lerp(new THREE.Color(lawProfile.secondaryHex), 0.55)
        : new THREE.Color('#c084fc'),
    [lawProfile],
  );

  const outerMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uEnergy: { value: 0.25 },
        uMagic: { value: 0 },
        uNight: { value: 0 },
        uPrimaryColor: { value: new THREE.Color('#38bdf8') },
        uEnergyColor: { value: new THREE.Color('#22d3ee') },
        uMagicColor: { value: new THREE.Color('#c084fc') },
      },
      vertexShader: `
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        varying vec3 vLocalDir;

        void main() {
          vLocalDir = normalize(position);
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPos.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uEnergy;
        uniform float uMagic;
        uniform float uNight;
        uniform vec3 uPrimaryColor;
        uniform vec3 uEnergyColor;
        uniform vec3 uMagicColor;

        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        varying vec3 vLocalDir;

        void main() {
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          // BackSide sphere: invert normal for inward-facing Fresnel grazing glow
          vec3 n = normalize(-vWorldNormal);
          float ndotv = clamp(abs(dot(viewDir, n)), 0.0, 1.0);
          float fresnelPower = mix(3.4, 1.85, clamp(uEnergy * 0.8, 0.0, 1.0));
          float fresnel = pow(1.0 - ndotv, fresnelPower);

          // Horizon / atmospheric limb band
          float horizonBand = smoothstep(-0.25, 0.16, vLocalDir.y) * (1.0 - smoothstep(0.28, 0.85, vLocalDir.y));
          float upperAurora = smoothstep(0.18, 0.55, vLocalDir.y) * (1.0 - smoothstep(0.55, 0.92, vLocalDir.y));

          // Shimmering plasma / aurora ribbons driven by planet energy & magic
          float waveA = sin(vLocalDir.x * 11.0 + uTime * 0.42 + vLocalDir.z * 6.0);
          float waveB = cos(vLocalDir.z * 9.0 - uTime * 0.31 + vLocalDir.x * 4.0);
          float auroraRibbon = smoothstep(0.15, 0.95, 0.5 + 0.5 * waveA * waveB);

          vec3 baseAtmo = mix(uPrimaryColor, uEnergyColor, clamp(uEnergy * 0.72, 0.0, 1.0));
          baseAtmo = mix(baseAtmo, uMagicColor, clamp(uMagic * 0.45, 0.0, 0.65));

          float energyBoost = 0.32 + uEnergy * 0.85;
          float auroraContribution = upperAurora * auroraRibbon * (0.14 + uEnergy * 0.58 + uMagic * 0.35);
          float glow = (fresnel * (0.48 + horizonBand * 0.75) + auroraContribution) * energyBoost;

          // Brighter visual contrast at dusk/night
          float nightBoost = mix(1.0, 1.38, uNight);
          float alpha = clamp(glow * nightBoost, 0.0, 0.82);

          gl_FragColor = vec4(baseAtmo * (1.05 + uEnergy * 0.55), alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      fog: false,
    });
  }, []);

  const limbMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uEnergy: { value: 0.25 },
        uColor: { value: new THREE.Color('#38bdf8') },
      },
      vertexShader: `
        varying vec3 vNormalWorld;
        varying vec3 vWorldPos;
        varying vec3 vLocalDir;

        void main() {
          vLocalDir = normalize(position);
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPos.xyz;
          vNormalWorld = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uEnergy;
        uniform vec3 uColor;

        varying vec3 vNormalWorld;
        varying vec3 vWorldPos;
        varying vec3 vLocalDir;

        void main() {
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float rim = pow(1.0 - clamp(abs(dot(viewDir, normalize(vNormalWorld))), 0.0, 1.0), 2.4);
          float pulse = 0.88 + 0.12 * sin(uTime * 1.4 + vLocalDir.x * 5.0);
          float bandMask = smoothstep(-0.15, 0.32, vLocalDir.y);
          float alpha = clamp(rim * bandMask * (0.12 + uEnergy * 0.45) * pulse, 0.0, 0.65);
          gl_FragColor = vec4(uColor * (1.1 + uEnergy * 0.5), alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      fog: false,
    });
  }, []);

  useEffect(() => {
    return () => {
      outerMaterial.dispose();
      limbMaterial.dispose();
    };
  }, [outerMaterial, limbMaterial]);

  useFrame((state, delta) => {
    if (isHellModeActive) return;
    const dt = Math.min(delta, 0.05);
    smoothedEnergyRef.current = THREE.MathUtils.damp(
      smoothedEnergyRef.current,
      energyFactor,
      2.6,
      dt,
    );
    smoothedMagicRef.current = THREE.MathUtils.damp(
      smoothedMagicRef.current,
      magicIntensity,
      2.6,
      dt,
    );

    const t = prefersReducedMotion ? 0 : state.clock.elapsedTime;
    const fx = focusTargetRef.current.x;
    const fz = focusTargetRef.current.z;

    if (outerShellRef.current) {
      outerShellRef.current.position.set(fx, -120, fz);
    }
    if (innerShellRef.current) {
      innerShellRef.current.position.set(fx, -120, fz);
    }

    outerMaterial.uniforms.uTime.value = t;
    outerMaterial.uniforms.uEnergy.value = smoothedEnergyRef.current;
    outerMaterial.uniforms.uMagic.value = smoothedMagicRef.current;
    outerMaterial.uniforms.uNight.value = nightIntensity;
    outerMaterial.uniforms.uPrimaryColor.value.copy(primaryCol);
    outerMaterial.uniforms.uEnergyColor.value.copy(energyCol);
    outerMaterial.uniforms.uMagicColor.value.copy(magicCol);

    limbMaterial.uniforms.uTime.value = t;
    limbMaterial.uniforms.uEnergy.value = smoothedEnergyRef.current;
    limbMaterial.uniforms.uColor.value
      .copy(primaryCol)
      .lerp(energyCol, Math.min(1, smoothedEnergyRef.current * 0.7));
  });

  if (isHellModeActive) return null;

  return (
    <group>
      <mesh ref={outerShellRef} position={[0, -120, 0]} renderOrder={1} frustumCulled={false}>
        <sphereGeometry args={[2060, 48, 32]} />
        <primitive object={outerMaterial} attach="material" />
      </mesh>
      <mesh ref={innerShellRef} position={[0, -120, 0]} renderOrder={2} frustumCulled={false}>
        <sphereGeometry args={[1720, 40, 24]} />
        <primitive object={limbMaterial} attach="material" />
      </mesh>
    </group>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. Glowing Energy Crystals System (scales with planet energy)              */
/* -------------------------------------------------------------------------- */

interface CrystalNodePlacement {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  baseSize: number;
  phase: number;
}

interface EnergyCrystalsSystem3DProps {
  seedSkin: SeedSkin;
  energyFactor: number;
  cityPlacements: readonly ReactiveCityPlacement[];
  playerVillagePos: { x: number; z: number };
  findSafeDryLand: (
    targetX: number,
    targetZ: number,
    footprintRadius: number,
  ) => { x: number; y: number; z: number };
  prefersReducedMotion: boolean;
  isHighQuality: boolean;
}

const EnergyCrystalCluster: React.FC<{
  node: CrystalNodePlacement;
  energyFactor: number;
  crystalColor: string;
  emissiveColor: string;
  prefersReducedMotion: boolean;
  isHighQuality: boolean;
}> = ({
  node,
  energyFactor,
  crystalColor,
  emissiveColor,
  prefersReducedMotion,
  isHighQuality,
}) => {
  const clusterRef = useRef<THREE.Group | null>(null);
  const haloRef = useRef<THREE.Mesh | null>(null);
  const shardOrbitRef = useRef<THREE.Group | null>(null);
  const coreMatRef = useRef<THREE.MeshPhysicalMaterial | null>(null);
  const currentScaleRef = useRef(0.18);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const targetScale =
      node.baseSize * (0.24 + Math.pow(Math.min(1.4, energyFactor), 0.85) * 1.15);
    currentScaleRef.current = THREE.MathUtils.damp(
      currentScaleRef.current,
      targetScale,
      3.4,
      dt,
    );

    const t = prefersReducedMotion ? 0 : state.clock.elapsedTime;
    const pulse = 1 + Math.sin(t * 2.1 + node.phase) * 0.05 * Math.min(1, energyFactor);

    if (clusterRef.current) {
      const s = currentScaleRef.current;
      clusterRef.current.scale.set(s, s * pulse, s);
    }

    if (haloRef.current) {
      haloRef.current.visible = energyFactor > 0.22;
      if (!prefersReducedMotion && haloRef.current.visible) {
        haloRef.current.rotation.z = t * 0.85 + node.phase;
        haloRef.current.position.y = 8.4 + Math.sin(t * 1.9 + node.phase) * 0.55;
      }
    }

    if (shardOrbitRef.current) {
      shardOrbitRef.current.visible = energyFactor > 0.38;
      if (!prefersReducedMotion && shardOrbitRef.current.visible) {
        shardOrbitRef.current.rotation.y = -t * 0.72 + node.phase;
      }
    }

    if (coreMatRef.current) {
      coreMatRef.current.emissiveIntensity =
        0.35 + energyFactor * 1.65 + Math.sin(t * 2.5 + node.phase) * 0.18;
    }
  });

  return (
    <group
      position={[node.x, node.y, node.z]}
      rotation={[0, node.yaw, 0]}
      ref={clusterRef}
    >
      {/* 1. Mineral stone cradle */}
      <mesh position={[0, 0.45, 0]} castShadow={isHighQuality} receiveShadow={isHighQuality}>
        <cylinderGeometry args={[2.5, 3.4, 1.3, 6]} />
        <meshStandardMaterial color="#334155" roughness={0.9} metalness={0.12} flatShading />
      </mesh>

      {/* 2. Primary central luminous spire */}
      <mesh position={[0, 5.2, 0]} castShadow={isHighQuality}>
        <cylinderGeometry args={[0.16, 1.35, 9.6, 6]} />
        <meshPhysicalMaterial
          ref={coreMatRef}
          color={crystalColor}
          emissive={emissiveColor}
          emissiveIntensity={0.95}
          roughness={0.15}
          metalness={0.22}
          clearcoat={0.9}
          clearcoatRoughness={0.15}
          flatShading
        />
      </mesh>

      {/* 3-5. Flanking crystal shards */}
      <mesh position={[1.45, 2.9, 0.45]} rotation={[0.18, 0.3, -0.34]} castShadow={isHighQuality}>
        <cylinderGeometry args={[0.12, 0.78, 5.4, 5]} />
        <meshStandardMaterial
          color={crystalColor}
          emissive={emissiveColor}
          emissiveIntensity={0.85}
          roughness={0.2}
          metalness={0.25}
          flatShading
        />
      </mesh>
      <mesh position={[-1.3, 2.5, -0.55]} rotation={[-0.22, 0.4, 0.36]} castShadow={isHighQuality}>
        <cylinderGeometry args={[0.1, 0.68, 4.6, 5]} />
        <meshStandardMaterial
          color={crystalColor}
          emissive={emissiveColor}
          emissiveIntensity={0.85}
          roughness={0.2}
          metalness={0.25}
          flatShading
        />
      </mesh>
      <mesh position={[0.15, 2.2, -1.35]} rotation={[-0.38, 0.1, 0.12]}>
        <cylinderGeometry args={[0.1, 0.62, 4.0, 5]} />
        <meshStandardMaterial
          color={crystalColor}
          emissive={emissiveColor}
          emissiveIntensity={0.85}
          roughness={0.22}
          metalness={0.25}
          flatShading
        />
      </mesh>

      {/* 6. Floating resonance ring */}
      <mesh ref={haloRef} position={[0, 8.4, 0]} rotation={[Math.PI / 2.2, 0.25, 0]}>
        <torusGeometry args={[2.1, 0.12, 8, 24]} />
        <meshStandardMaterial
          color={emissiveColor}
          emissive={emissiveColor}
          emissiveIntensity={1.6}
          roughness={0.2}
          metalness={0.4}
        />
      </mesh>

      {/* 7. Orbiting floating crystal motes */}
      <group ref={shardOrbitRef} position={[0, 6.2, 0]}>
        <mesh position={[2.8, 0.4, 0]}>
          <octahedronGeometry args={[0.48, 0]} />
          <meshStandardMaterial
            color="#e0f2fe"
            emissive={emissiveColor}
            emissiveIntensity={1.8}
            roughness={0.18}
          />
        </mesh>
        <mesh position={[-2.6, -0.5, 0.9]}>
          <octahedronGeometry args={[0.38, 0]} />
          <meshStandardMaterial
            color="#e0f2fe"
            emissive={emissiveColor}
            emissiveIntensity={1.8}
            roughness={0.18}
          />
        </mesh>
      </group>
    </group>
  );
};

const EnergyCrystalsSystem3D: React.FC<EnergyCrystalsSystem3DProps> = ({
  seedSkin,
  energyFactor,
  cityPlacements,
  playerVillagePos,
  findSafeDryLand,
  prefersReducedMotion,
  isHighQuality,
}) => {
  const crystalColor = useMemo(
    () => new THREE.Color('#38bdf8').lerp(new THREE.Color(seedSkin.accentColor), 0.42).getStyle(),
    [seedSkin.accentColor],
  );
  const emissiveColor = useMemo(
    () => new THREE.Color('#22d3ee').lerp(new THREE.Color(seedSkin.primaryColor), 0.35).getStyle(),
    [seedSkin.primaryColor],
  );

  const nodes = useMemo<CrystalNodePlacement[]>(() => {
    const rawTargets: Array<{ id: string; x: number; z: number; baseSize: number }> = [
      { id: 'crys_village_w', x: playerVillagePos.x - 102, z: playerVillagePos.z - 55, baseSize: 1.55 },
      { id: 'crys_village_e', x: playerVillagePos.x + 104, z: playerVillagePos.z - 48, baseSize: 1.5 },
      { id: 'crys_center_w', x: -78, z: 24, baseSize: 1.7 },
      { id: 'crys_center_e', x: 82, z: -28, baseSize: 1.7 },
      { id: 'crys_north_l', x: -115, z: -560, baseSize: 1.65 },
      { id: 'crys_north_r', x: 120, z: -555, baseSize: 1.65 },
    ];

    cityPlacements.slice(0, 4).forEach((city, idx) => {
      const angle = idx * 1.45 + 0.6;
      rawTargets.push({
        id: `crys_city_${city.id}`,
        x: city.x + Math.cos(angle) * 96,
        z: city.z + Math.sin(angle) * 96,
        baseSize: 1.45,
      });
    });

    return rawTargets.map((spot, idx) => {
      const safe = findSafeDryLand(spot.x, spot.z, 18);
      return {
        id: spot.id,
        x: safe.x,
        y: safe.y - 0.35,
        z: safe.z,
        yaw: hashSeed(idx * 17 + 3) * Math.PI * 2,
        baseSize: spot.baseSize,
        phase: idx * 1.15,
      };
    });
  }, [cityPlacements, findSafeDryLand, playerVillagePos.x, playerVillagePos.z]);

  return (
    <group>
      {nodes.map((node) => (
        <EnergyCrystalCluster
          key={node.id}
          node={node}
          energyFactor={energyFactor}
          crystalColor={crystalColor}
          emissiveColor={emissiveColor}
          prefersReducedMotion={prefersReducedMotion}
          isHighQuality={isHighQuality}
        />
      ))}
    </group>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. Technology & Industry Structures around Cities                          */
/* -------------------------------------------------------------------------- */

type TechStructureKind = 'beacon' | 'reactor' | 'relay';

interface TechStructurePlacement {
  id: string;
  kind: TechStructureKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  threshold: number;
  phase: number;
}

const TechStructureModel: React.FC<{
  item: TechStructurePlacement;
  techIntensity: number;
  accentColor: string;
  prefersReducedMotion: boolean;
  isHighQuality: boolean;
}> = ({ item, techIntensity, accentColor, prefersReducedMotion, isHighQuality }) => {
  const groupRef = useRef<THREE.Group | null>(null);
  const ringARef = useRef<THREE.Mesh | null>(null);
  const ringBRef = useRef<THREE.Mesh | null>(null);
  const scaleRef = useRef(0);

  const neonHex = useMemo(
    () => new THREE.Color('#22d3ee').lerp(new THREE.Color(accentColor), 0.3).getStyle(),
    [accentColor],
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const active = techIntensity >= item.threshold;
    const targetScale = active
      ? 1.0 + Math.max(0, techIntensity - item.threshold) * 0.25
      : 0;
    scaleRef.current = THREE.MathUtils.damp(scaleRef.current, targetScale, 4.2, dt);

    if (groupRef.current) {
      const s = scaleRef.current;
      groupRef.current.visible = s > 0.01;
      groupRef.current.scale.setScalar(s * 1.45);
    }

    if (!prefersReducedMotion && scaleRef.current > 0.05) {
      const t = state.clock.elapsedTime;
      if (ringARef.current) {
        ringARef.current.rotation.y = t * 1.45 + item.phase;
        ringARef.current.rotation.x = Math.sin(t * 0.9 + item.phase) * 0.35;
      }
      if (ringBRef.current) {
        ringBRef.current.rotation.z = -t * 1.7 + item.phase;
        ringBRef.current.rotation.y = t * 0.8;
      }
    }
  });

  return (
    <group
      ref={groupRef}
      position={[item.x, item.y - 0.3, item.z]}
      rotation={[0, item.yaw, 0]}
      visible={false}
    >
      {item.kind === 'beacon' && (
        <>
          {/* 1. Armored octagonal pad */}
          <mesh position={[0, 0.5, 0]} castShadow={isHighQuality} receiveShadow={isHighQuality}>
            <cylinderGeometry args={[3.4, 4.1, 1.0, 8]} />
            <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.35} />
          </mesh>
          {/* 2. Tapered main metallic pylon */}
          <mesh position={[0, 7.2, 0]} castShadow={isHighQuality}>
            <cylinderGeometry args={[0.9, 2.2, 13.0, 8]} />
            <meshStandardMaterial color="#475569" metalness={0.82} roughness={0.28} />
          </mesh>
          {/* 3-6. Diagonal lattice buttresses */}
          {[0, 1, 2, 3].map((b) => {
            const ang = (b * Math.PI) / 2 + Math.PI / 4;
            return (
              <mesh
                key={b}
                position={[Math.cos(ang) * 2.1, 3.0, Math.sin(ang) * 2.1]}
                rotation={[Math.sin(ang) * 0.25, 0, -Math.cos(ang) * 0.25]}
                castShadow={isHighQuality}
              >
                <boxGeometry args={[0.48, 5.4, 0.48]} />
                <meshStandardMaterial color="#334155" metalness={0.85} roughness={0.3} />
              </mesh>
            );
          })}
          {/* 7. Collar energy ring */}
          <mesh position={[0, 10.6, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[1.65, 0.22, 8, 20]} />
            <meshStandardMaterial
              color={neonHex}
              emissive={neonHex}
              emissiveIntensity={1.6}
              metalness={0.4}
              roughness={0.2}
            />
          </mesh>
          {/* 8. Rotating scanner dish ring */}
          <mesh ref={ringARef} position={[0, 14.3, 0]}>
            <torusGeometry args={[2.0, 0.16, 8, 24]} />
            <meshStandardMaterial
              color="#e0f2fe"
              emissive={neonHex}
              emissiveIntensity={1.5}
              metalness={0.6}
              roughness={0.2}
            />
          </mesh>
          {/* 9. Plasma beacon core */}
          <mesh position={[0, 14.3, 0]}>
            <octahedronGeometry args={[0.95, 0]} />
            <meshStandardMaterial
              color="#ffffff"
              emissive={neonHex}
              emissiveIntensity={2.3}
              roughness={0.12}
            />
          </mesh>
        </>
      )}

      {item.kind === 'reactor' && (
        <>
          {/* 1. Industrial foundation platform */}
          <mesh position={[0, 0.65, 0]} castShadow={isHighQuality} receiveShadow={isHighQuality}>
            <boxGeometry args={[7.4, 1.3, 7.4]} />
            <meshStandardMaterial color="#1e293b" metalness={0.78} roughness={0.38} />
          </mesh>
          {/* 2-4. Three containment cooling pylons */}
          {[0, 1, 2].map((pIdx) => {
            const ang = (pIdx / 3) * Math.PI * 2;
            return (
              <mesh
                key={pIdx}
                position={[Math.cos(ang) * 2.55, 3.6, Math.sin(ang) * 2.55]}
                rotation={[Math.sin(ang) * 0.18, 0, -Math.cos(ang) * 0.18]}
                castShadow={isHighQuality}
              >
                <cylinderGeometry args={[0.45, 0.72, 5.6, 8]} />
                <meshStandardMaterial color="#64748b" metalness={0.86} roughness={0.24} />
              </mesh>
            );
          })}
          {/* 5. Fusion plasma core sphere */}
          <mesh position={[0, 4.4, 0]}>
            <sphereGeometry args={[1.65, 16, 14]} />
            <meshStandardMaterial
              color="#e0f2fe"
              emissive="#06b6d4"
              emissiveIntensity={2.1}
              roughness={0.15}
              metalness={0.2}
            />
          </mesh>
          {/* 6-7. Counter-rotating magnetic containment rings */}
          <mesh ref={ringARef} position={[0, 4.4, 0]}>
            <torusGeometry args={[2.35, 0.18, 8, 24]} />
            <meshStandardMaterial
              color="#f59e0b"
              emissive="#fbbf24"
              emissiveIntensity={1.45}
              metalness={0.7}
              roughness={0.2}
            />
          </mesh>
          <mesh ref={ringBRef} position={[0, 4.4, 0]}>
            <torusGeometry args={[2.75, 0.14, 8, 24]} />
            <meshStandardMaterial
              color={neonHex}
              emissive={neonHex}
              emissiveIntensity={1.5}
              metalness={0.7}
              roughness={0.2}
            />
          </mesh>
          {/* 8-9. Twin exhaust vents */}
          <mesh position={[-2.6, 2.5, -2.6]} castShadow={isHighQuality}>
            <cylinderGeometry args={[0.45, 0.58, 3.4, 8]} />
            <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.35} />
          </mesh>
          <mesh position={[2.6, 2.5, 2.6]} castShadow={isHighQuality}>
            <cylinderGeometry args={[0.45, 0.58, 3.4, 8]} />
            <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.35} />
          </mesh>
        </>
      )}

      {item.kind === 'relay' && (
        <>
          {/* 1. Hexagonal plinth */}
          <mesh position={[0, 0.45, 0]} castShadow={isHighQuality} receiveShadow={isHighQuality}>
            <cylinderGeometry args={[3.2, 3.8, 0.9, 6]} />
            <meshStandardMaterial color="#0f172a" metalness={0.75} roughness={0.38} />
          </mesh>
          {/* 2-3. Twin energy coils */}
          <mesh position={[-1.4, 3.8, 0]} castShadow={isHighQuality}>
            <cylinderGeometry args={[0.55, 0.85, 6.6, 10]} />
            <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.22} />
          </mesh>
          <mesh position={[1.4, 3.8, 0]} castShadow={isHighQuality}>
            <cylinderGeometry args={[0.55, 0.85, 6.6, 10]} />
            <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.22} />
          </mesh>
          {/* 4-5. Glowing coil rings */}
          <mesh position={[-1.4, 5.4, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.85, 0.14, 8, 18]} />
            <meshStandardMaterial
              color={neonHex}
              emissive={neonHex}
              emissiveIntensity={1.65}
            />
          </mesh>
          <mesh position={[1.4, 5.4, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.85, 0.14, 8, 18]} />
            <meshStandardMaterial
              color={neonHex}
              emissive={neonHex}
              emissiveIntensity={1.65}
            />
          </mesh>
          {/* 6. Suspended energy conduit orb */}
          <mesh ref={ringARef} position={[0, 6.8, 0]}>
            <octahedronGeometry args={[0.9, 0]} />
            <meshStandardMaterial
              color="#ffffff"
              emissive="#38bdf8"
              emissiveIntensity={2.0}
              roughness={0.15}
            />
          </mesh>
        </>
      )}
    </group>
  );
};

interface TechStructuresSystem3DProps {
  seedSkin: SeedSkin;
  techIntensity: number;
  cityPlacements: readonly ReactiveCityPlacement[];
  playerVillagePos: { x: number; z: number };
  findSafeDryLand: (
    targetX: number,
    targetZ: number,
    footprintRadius: number,
  ) => { x: number; y: number; z: number };
  prefersReducedMotion: boolean;
  isHighQuality: boolean;
}

const TechStructuresSystem3D: React.FC<TechStructuresSystem3DProps> = ({
  seedSkin,
  techIntensity,
  cityPlacements,
  playerVillagePos,
  findSafeDryLand,
  prefersReducedMotion,
  isHighQuality,
}) => {
  const structures = useMemo<TechStructurePlacement[]>(() => {
    const spots: Array<{
      id: string;
      kind: TechStructureKind;
      x: number;
      z: number;
      threshold: number;
    }> = [
      {
        id: 'tech_v_beacon_e',
        kind: 'beacon',
        x: playerVillagePos.x + 88,
        z: playerVillagePos.z + 24,
        threshold: 0.2,
      },
      {
        id: 'tech_v_reactor_w',
        kind: 'reactor',
        x: playerVillagePos.x - 92,
        z: playerVillagePos.z + 18,
        threshold: 0.25,
      },
      {
        id: 'tech_v_relay_n',
        kind: 'relay',
        x: playerVillagePos.x + 62,
        z: playerVillagePos.z - 86,
        threshold: 0.45,
      },
      {
        id: 'tech_v_beacon_nw',
        kind: 'beacon',
        x: playerVillagePos.x - 68,
        z: playerVillagePos.z - 92,
        threshold: 0.65,
      },
    ];

    const kinds: TechStructureKind[] = ['reactor', 'beacon', 'relay'];
    cityPlacements.slice(0, 4).forEach((city, idx) => {
      const baseAngle = idx * 1.2 + 0.35;
      spots.push({
        id: `tech_city_${city.id}_a`,
        kind: kinds[idx % kinds.length],
        x: city.x + Math.cos(baseAngle) * 84,
        z: city.z + Math.sin(baseAngle) * 84,
        threshold: 0.22 + idx * 0.14,
      });
      spots.push({
        id: `tech_city_${city.id}_b`,
        kind: kinds[(idx + 1) % kinds.length],
        x: city.x + Math.cos(baseAngle + 2.35) * 88,
        z: city.z + Math.sin(baseAngle + 2.35) * 88,
        threshold: 0.52 + idx * 0.15,
      });
    });

    return spots.map((sp, idx) => {
      const safe = findSafeDryLand(sp.x, sp.z, 20);
      return {
        id: sp.id,
        kind: sp.kind,
        x: safe.x,
        y: safe.y,
        z: safe.z,
        yaw: hashSeed(idx * 23 + 7) * Math.PI * 2,
        threshold: sp.threshold,
        phase: idx * 0.9,
      };
    });
  }, [cityPlacements, findSafeDryLand, playerVillagePos.x, playerVillagePos.z]);

  return (
    <group>
      {structures.map((item) => (
        <TechStructureModel
          key={item.id}
          item={item}
          techIntensity={techIntensity}
          accentColor={seedSkin.accentColor}
          prefersReducedMotion={prefersReducedMotion}
          isHighQuality={isHighQuality}
        />
      ))}
    </group>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. War Craters, Scorched Earth & Rising Smoke Plumes                       */
/* -------------------------------------------------------------------------- */

interface CraterPlacement {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  yaw: number;
  threshold: number;
}

interface SmokeParticle {
  craterIdx: number;
  offsetX: number;
  offsetZ: number;
  height: number;
  speed: number;
  maxHeight: number;
  swirlPhase: number;
  baseScale: number;
}

const WarCratersAndSmokeSystem3D: React.FC<{
  warIntensity: number;
  findSafeDryLand: (
    targetX: number,
    targetZ: number,
    footprintRadius: number,
  ) => { x: number; y: number; z: number };
  prefersReducedMotion: boolean;
  isHighQuality: boolean;
}> = ({ warIntensity, findSafeDryLand, prefersReducedMotion, isHighQuality }) => {
  const scorchTexture = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, 256, 256);
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
    grad.addColorStop(0, 'rgba(12, 10, 9, 0.95)');
    grad.addColorStop(0.35, 'rgba(28, 25, 23, 0.85)');
    grad.addColorStop(0.7, 'rgba(41, 37, 36, 0.45)');
    grad.addColorStop(1, 'rgba(28, 25, 23, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(128, 128, 124, 0, Math.PI * 2);
    ctx.fill();

    // Glowing magma fractures
    ctx.strokeStyle = 'rgba(234, 88, 12, 0.65)';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 12; i += 1) {
      const ang = (i / 12) * Math.PI * 2 + hashSeed(i * 5) * 0.4;
      const len = 34 + hashSeed(i * 11) * 48;
      ctx.beginPath();
      ctx.moveTo(128, 128);
      ctx.lineTo(
        128 + Math.cos(ang + 0.12) * (len * 0.55),
        128 + Math.sin(ang + 0.12) * (len * 0.55),
      );
      ctx.lineTo(128 + Math.cos(ang) * len, 128 + Math.sin(ang) * len);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, []);

  useEffect(() => {
    return () => {
      scorchTexture?.dispose();
    };
  }, [scorchTexture]);

  const craters = useMemo<CraterPlacement[]>(() => {
    return WAR_CRATER_RAW_SPOTS.map((spot, idx) => {
      const safe = findSafeDryLand(spot.x, spot.z, 28);
      return {
        id: `war_crater_${idx}`,
        x: safe.x,
        y: safe.y,
        z: safe.z,
        radius: spot.radius,
        yaw: hashSeed(idx * 31 + 9) * Math.PI * 2,
        threshold: 0.18 + idx * 0.14,
      };
    });
  }, [findSafeDryLand]);

  const craterGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const craterScalesRef = useRef<number[]>(craters.map(() => 0));
  const smokeMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const emberMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const smokeCount = isHighQuality ? 70 : 35;
  const emberCount = isHighQuality ? 42 : 21;

  const smokeParticles = useMemo<SmokeParticle[]>(() => {
    return Array.from({ length: smokeCount }, (_, i) => ({
      craterIdx: i % craters.length,
      offsetX: (hashSeed(i * 13 + 1) - 0.5) * 14,
      offsetZ: (hashSeed(i * 19 + 2) - 0.5) * 14,
      height: hashSeed(i * 23 + 3) * 44,
      speed: 7.5 + hashSeed(i * 29 + 4) * 8.5,
      maxHeight: 36 + hashSeed(i * 31 + 5) * 28,
      swirlPhase: hashSeed(i * 37 + 6) * Math.PI * 2,
      baseScale: 2.6 + hashSeed(i * 41 + 7) * 3.8,
    }));
  }, [craters.length, smokeCount]);

  const emberParticles = useMemo<SmokeParticle[]>(() => {
    return Array.from({ length: emberCount }, (_, i) => ({
      craterIdx: i % craters.length,
      offsetX: (hashSeed(i * 17 + 9) - 0.5) * 11,
      offsetZ: (hashSeed(i * 21 + 11) - 0.5) * 11,
      height: hashSeed(i * 27 + 13) * 24,
      speed: 10 + hashSeed(i * 33 + 15) * 10,
      maxHeight: 22 + hashSeed(i * 39 + 17) * 18,
      swirlPhase: hashSeed(i * 43 + 19) * Math.PI * 2,
      baseScale: 0.45 + hashSeed(i * 47 + 21) * 0.55,
    }));
  }, [craters.length, emberCount]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = prefersReducedMotion ? 0 : state.clock.elapsedTime;

    for (let i = 0; i < craters.length; i += 1) {
      const c = craters[i];
      const active = warIntensity >= c.threshold;
      const target = active ? 1.0 + Math.max(0, warIntensity - c.threshold) * 0.22 : 0;
      craterScalesRef.current[i] = THREE.MathUtils.damp(
        craterScalesRef.current[i],
        target,
        3.8,
        dt,
      );
      const grp = craterGroupRefs.current[i];
      if (grp) {
        const s = craterScalesRef.current[i];
        grp.visible = s > 0.01;
        grp.scale.setScalar(s);
      }
    }

    const smokeMesh = smokeMeshRef.current;
    if (smokeMesh) {
      let visibleAny = false;
      for (let i = 0; i < smokeParticles.length; i += 1) {
        const p = smokeParticles[i];
        const c = craters[p.craterIdx];
        const cScale = craterScalesRef.current[p.craterIdx] ?? 0;
        if (cScale <= 0.04) {
          _scratchObj.position.set(0, -500, 0);
          _scratchObj.scale.setScalar(0.0001);
          _scratchObj.updateMatrix();
          smokeMesh.setMatrixAt(i, _scratchObj.matrix);
          continue;
        }
        visibleAny = true;
        if (!prefersReducedMotion) {
          p.height += p.speed * dt;
          if (p.height > p.maxHeight) p.height = 0;
        }
        const progress = p.height / p.maxHeight;
        const puffScale =
          p.baseScale *
          cScale *
          (0.65 + progress * 1.85) *
          (1 - Math.pow(progress, 2.2));
        const swirlX = Math.sin(t * 0.9 + p.swirlPhase + progress * 3.0) * (2.5 + progress * 7);
        const swirlZ = Math.cos(t * 0.75 + p.swirlPhase + progress * 2.5) * (2.5 + progress * 7);

        _scratchObj.position.set(
          c.x + p.offsetX + swirlX,
          c.y + 1.5 + p.height,
          c.z + p.offsetZ + swirlZ,
        );
        _scratchObj.rotation.set(t * 0.3 + i, t * 0.4 + i, 0);
        _scratchObj.scale.setScalar(Math.max(0.01, puffScale));
        _scratchObj.updateMatrix();
        smokeMesh.setMatrixAt(i, _scratchObj.matrix);
      }
      smokeMesh.visible = visibleAny;
      smokeMesh.instanceMatrix.needsUpdate = true;
    }

    const emberMesh = emberMeshRef.current;
    if (emberMesh) {
      let visibleAny = false;
      for (let i = 0; i < emberParticles.length; i += 1) {
        const p = emberParticles[i];
        const c = craters[p.craterIdx];
        const cScale = craterScalesRef.current[p.craterIdx] ?? 0;
        if (cScale <= 0.04) {
          _scratchObj.position.set(0, -500, 0);
          _scratchObj.scale.setScalar(0.0001);
          _scratchObj.updateMatrix();
          emberMesh.setMatrixAt(i, _scratchObj.matrix);
          continue;
        }
        visibleAny = true;
        if (!prefersReducedMotion) {
          p.height += p.speed * dt;
          if (p.height > p.maxHeight) p.height = 0;
        }
        const progress = p.height / p.maxHeight;
        const s = p.baseScale * cScale * (1 - progress * 0.75);
        _scratchObj.position.set(
          c.x + p.offsetX + Math.sin(t * 2.2 + p.swirlPhase) * 3.5,
          c.y + 1.2 + p.height,
          c.z + p.offsetZ + Math.cos(t * 2.0 + p.swirlPhase) * 3.5,
        );
        _scratchObj.rotation.set(t * 2.0, t * 1.5, 0);
        _scratchObj.scale.setScalar(Math.max(0.01, s));
        _scratchObj.updateMatrix();
        emberMesh.setMatrixAt(i, _scratchObj.matrix);
      }
      emberMesh.visible = visibleAny;
      emberMesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {craters.map((c, idx) => (
        <group
          key={c.id}
          ref={(el) => {
            craterGroupRefs.current[idx] = el;
          }}
          position={[c.x, c.y, c.z]}
          rotation={[0, c.yaw, 0]}
          visible={false}
        >
          {/* 1. Scorched earth decal */}
          <mesh
            position={[0, 0.25, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            receiveShadow={isHighQuality}
          >
            <circleGeometry args={[c.radius * 0.72, 24]} />
            <meshStandardMaterial
              map={scorchTexture ?? undefined}
              transparent
              depthWrite={false}
              roughness={0.98}
              polygonOffset
              polygonOffsetFactor={-1}
              polygonOffsetUnits={-1}
            />
          </mesh>

          {/* 2. Charred crater depression floor */}
          <mesh position={[0, 0.35, 0]} receiveShadow={isHighQuality}>
            <cylinderGeometry args={[12.5, 9.5, 0.85, 14]} />
            <meshStandardMaterial color="#1c1917" roughness={0.96} metalness={0.08} />
          </mesh>

          {/* 3-10. Jagged basalt crater rim rocks */}
          {Array.from({ length: 8 }, (_, rIdx) => {
            const ang = (rIdx / 8) * Math.PI * 2 + hashSeed(idx * 10 + rIdx) * 0.35;
            const rDist = 11.5 + hashSeed(rIdx * 7 + idx) * 2.5;
            const rockScale = 2.6 + hashSeed(rIdx * 13 + idx) * 2.4;
            return (
              <mesh
                key={rIdx}
                position={[Math.cos(ang) * rDist, 1.35, Math.sin(ang) * rDist]}
                rotation={[ang * 0.4, ang, 0.25]}
                scale={[rockScale * 1.3, rockScale * 0.75, rockScale]}
                castShadow={isHighQuality}
                receiveShadow={isHighQuality}
              >
                <dodecahedronGeometry args={[1, 0]} />
                <meshStandardMaterial color="#292524" roughness={0.94} flatShading />
              </mesh>
            );
          })}

          {/* 11. Smoldering meteorite core fragment */}
          <mesh
            position={[0, 2.2, 0]}
            rotation={[0.35, 0.6, -0.28]}
            scale={[3.4, 4.4, 3.1]}
            castShadow={isHighQuality}
          >
            <dodecahedronGeometry args={[1, 0]} />
            <meshStandardMaterial
              color="#292524"
              emissive="#ea580c"
              emissiveIntensity={1.6}
              roughness={0.62}
              metalness={0.35}
              flatShading
            />
          </mesh>
        </group>
      ))}

      {/* Rising instanced smoke plumes */}
      <instancedMesh
        ref={smokeMeshRef}
        args={[undefined, undefined, smokeCount]}
        frustumCulled={false}
        visible={false}
      >
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial
          color="#3f3f46"
          roughness={1}
          transparent
          opacity={0.42}
          depthWrite={false}
        />
      </instancedMesh>

      {/* Rising instanced hot embers */}
      <instancedMesh
        ref={emberMeshRef}
        args={[undefined, undefined, emberCount]}
        frustumCulled={false}
        visible={false}
      >
        <octahedronGeometry args={[1, 0]} />
        <meshStandardMaterial
          color="#fdba74"
          emissive="#f97316"
          emissiveIntensity={2.2}
          roughness={0.3}
        />
      </instancedMesh>
    </group>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. Magic & Dao Ancient Runic Pillars with Floating Particles               */
/* -------------------------------------------------------------------------- */

interface RunicPillarPlacement {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  threshold: number;
  phase: number;
}

const RUNIC_PILLAR_RAW_SPOTS: ReadonlyArray<{ x: number; z: number; threshold: number }> = [
  { x: -72, z: 390, threshold: 0.16 },
  { x: 76, z: 385, threshold: 0.2 },
  { x: -125, z: 120, threshold: 0.34 },
  { x: 130, z: 115, threshold: 0.44 },
  { x: -165, z: -260, threshold: 0.56 },
  { x: 165, z: -275, threshold: 0.68 },
  { x: -295, z: -65, threshold: 0.82 },
  { x: 310, z: 140, threshold: 0.96 },
];

const RunicPillarsSystem3D: React.FC<{
  seedSkin: SeedSkin;
  magicIntensity: number;
  findSafeDryLand: (
    targetX: number,
    targetZ: number,
    footprintRadius: number,
  ) => { x: number; y: number; z: number };
  prefersReducedMotion: boolean;
  isHighQuality: boolean;
}> = ({ seedSkin, magicIntensity, findSafeDryLand, prefersReducedMotion, isHighQuality }) => {
  const runeColorHex = useMemo(
    () => new THREE.Color('#c084fc').lerp(new THREE.Color(seedSkin.accentColor), 0.35).getStyle(),
    [seedSkin.accentColor],
  );
  const secondaryRuneHex = '#38bdf8';

  const { shaftTexture, magicCircleTexture, particleTexture } = useMemo(() => {
    if (typeof document === 'undefined') {
      return { shaftTexture: null, magicCircleTexture: null, particleTexture: null };
    }

    // 1. Engraved runic monolith shaft texture
    const sCanvas = document.createElement('canvas');
    sCanvas.width = 256;
    sCanvas.height = 512;
    const sCtx = sCanvas.getContext('2d');
    if (sCtx) {
      sCtx.fillStyle = '#1e293b';
      sCtx.fillRect(0, 0, 256, 512);
      sCtx.strokeStyle = runeColorHex;
      sCtx.lineWidth = 3;
      for (let col = 0; col < 4; col += 1) {
        const cx = 32 + col * 64;
        for (let row = 0; row < 8; row += 1) {
          const cy = 36 + row * 58;
          sCtx.beginPath();
          sCtx.moveTo(cx, cy - 16);
          sCtx.lineTo(cx, cy + 16);
          sCtx.moveTo(cx - 10, cy - 6);
          sCtx.lineTo(cx, cy - 16);
          sCtx.lineTo(cx + 10, cy - 6);
          if ((col + row) % 2 === 0) {
            sCtx.moveTo(cx - 10, cy + 8);
            sCtx.lineTo(cx + 10, cy - 2);
          } else {
            sCtx.arc(cx, cy + 4, 7, 0, Math.PI * 2);
          }
          sCtx.stroke();
        }
      }
    }
    const sTex = new THREE.CanvasTexture(sCanvas);
    sTex.colorSpace = THREE.SRGBColorSpace;
    sTex.needsUpdate = true;

    // 2. Luminous ground magic circle sigil texture
    const mCanvas = document.createElement('canvas');
    mCanvas.width = 256;
    mCanvas.height = 256;
    const mCtx = mCanvas.getContext('2d');
    if (mCtx) {
      mCtx.clearRect(0, 0, 256, 256);
      mCtx.strokeStyle = runeColorHex;
      mCtx.lineWidth = 4;
      mCtx.beginPath();
      mCtx.arc(128, 128, 112, 0, Math.PI * 2);
      mCtx.stroke();
      mCtx.lineWidth = 2;
      mCtx.beginPath();
      mCtx.arc(128, 128, 86, 0, Math.PI * 2);
      mCtx.stroke();
      // Hexagram sigil
      for (let t = 0; t < 2; t += 1) {
        mCtx.beginPath();
        for (let k = 0; k <= 3; k += 1) {
          const ang = (k / 3) * Math.PI * 2 + (t * Math.PI) / 3;
          const px = 128 + Math.cos(ang) * 98;
          const py = 128 + Math.sin(ang) * 98;
          if (k === 0) mCtx.moveTo(px, py);
          else mCtx.lineTo(px, py);
        }
        mCtx.stroke();
      }
    }
    const mTex = new THREE.CanvasTexture(mCanvas);
    mTex.colorSpace = THREE.SRGBColorSpace;
    mTex.needsUpdate = true;

    // 3. Soft glowing particle sprite texture
    const pCanvas = document.createElement('canvas');
    pCanvas.width = 64;
    pCanvas.height = 64;
    const pCtx = pCanvas.getContext('2d');
    if (pCtx) {
      const grad = pCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
      grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
      grad.addColorStop(0.35, 'rgba(216, 180, 254, 0.85)');
      grad.addColorStop(1, 'rgba(168, 85, 247, 0)');
      pCtx.fillStyle = grad;
      pCtx.fillRect(0, 0, 64, 64);
    }
    const pTex = new THREE.CanvasTexture(pCanvas);
    pTex.colorSpace = THREE.SRGBColorSpace;
    pTex.needsUpdate = true;

    return { shaftTexture: sTex, magicCircleTexture: mTex, particleTexture: pTex };
  }, [runeColorHex]);

  useEffect(() => {
    return () => {
      shaftTexture?.dispose();
      magicCircleTexture?.dispose();
      particleTexture?.dispose();
    };
  }, [shaftTexture, magicCircleTexture, particleTexture]);

  const pillars = useMemo<RunicPillarPlacement[]>(() => {
    return RUNIC_PILLAR_RAW_SPOTS.map((spot, idx) => {
      const safe = findSafeDryLand(spot.x, spot.z, 22);
      return {
        id: `runic_pillar_${idx}`,
        x: safe.x,
        y: safe.y,
        z: safe.z,
        yaw: hashSeed(idx * 27 + 5) * Math.PI * 2,
        threshold: spot.threshold,
        phase: idx * 1.1,
      };
    });
  }, [findSafeDryLand]);

  const pillarRefs = useRef<Array<THREE.Group | null>>([]);
  const capstoneRefs = useRef<Array<THREE.Mesh | null>>([]);
  const haloRefs = useRef<Array<THREE.Mesh | null>>([]);
  const circleRefs = useRef<Array<THREE.Mesh | null>>([]);
  const pillarScalesRef = useRef<number[]>(pillars.map(() => 0));

  const particleCount = isHighQuality ? 192 : 96;
  const particleGeometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(particleCount * 3);
    const col = new Float32Array(particleCount * 3);
    const c1 = new THREE.Color(runeColorHex);
    const c2 = new THREE.Color(secondaryRuneHex);
    for (let i = 0; i < particleCount; i += 1) {
      pos[i * 3] = 0;
      pos[i * 3 + 1] = -500;
      pos[i * 3 + 2] = 0;
      const c = i % 2 === 0 ? c1 : c2;
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return geo;
  }, [particleCount, runeColorHex]);

  useEffect(() => {
    return () => {
      particleGeometry.dispose();
    };
  }, [particleGeometry]);

  const particleMeta = useMemo(
    () =>
      Array.from({ length: particleCount }, (_, i) => ({
        pillarIdx: i % pillars.length,
        angleOffset: (i / particleCount) * Math.PI * 2 * 6,
        radius: 4.5 + hashSeed(i * 19 + 3) * 8.5,
        speed: 0.45 + hashSeed(i * 23 + 7) * 0.55,
        yOffset: hashSeed(i * 29 + 11) * 32,
      })),
    [particleCount, pillars.length],
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = prefersReducedMotion ? 0 : state.clock.elapsedTime;

    for (let i = 0; i < pillars.length; i += 1) {
      const p = pillars[i];
      const active = magicIntensity >= p.threshold;
      const targetScale = active
        ? 1.0 + Math.max(0, magicIntensity - p.threshold) * 0.25
        : 0;
      pillarScalesRef.current[i] = THREE.MathUtils.damp(
        pillarScalesRef.current[i],
        targetScale,
        3.6,
        dt,
      );

      const s = pillarScalesRef.current[i];
      const grp = pillarRefs.current[i];
      if (grp) {
        grp.visible = s > 0.01;
        grp.scale.setScalar(s * 1.45);
      }
      if (!prefersReducedMotion && s > 0.05) {
        const cap = capstoneRefs.current[i];
        if (cap) {
          cap.rotation.y = t * 1.15 + p.phase;
          cap.position.y = 14.8 + Math.sin(t * 2.0 + p.phase) * 0.85;
        }
        const halo = haloRefs.current[i];
        if (halo) {
          halo.rotation.z = t * 0.9 + p.phase;
          halo.rotation.x = Math.PI / 2.3 + Math.sin(t * 0.8 + p.phase) * 0.2;
        }
        const circ = circleRefs.current[i];
        if (circ) {
          circ.rotation.z = -t * 0.35 + p.phase;
        }
      }
    }

    const posAttr = particleGeometry.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    for (let i = 0; i < particleMeta.length; i += 1) {
      const m = particleMeta[i];
      const p = pillars[m.pillarIdx];
      const s = pillarScalesRef.current[m.pillarIdx] ?? 0;
      if (s <= 0.05) {
        arr[i * 3] = 0;
        arr[i * 3 + 1] = -500;
        arr[i * 3 + 2] = 0;
        continue;
      }
      const heightCycle = (m.yOffset + t * m.speed * 7.5) % 30;
      const theta = m.angleOffset + t * m.speed + heightCycle * 0.14;
      const r = m.radius * s * (1 - (heightCycle / 30) * 0.25);
      arr[i * 3] = p.x + Math.cos(theta) * r;
      arr[i * 3 + 1] = p.y + 1.5 + heightCycle * s;
      arr[i * 3 + 2] = p.z + Math.sin(theta) * r;
    }
    posAttr.needsUpdate = true;
  });

  return (
    <group>
      {pillars.map((p, idx) => (
        <group
          key={p.id}
          ref={(el) => {
            pillarRefs.current[idx] = el;
          }}
          position={[p.x, p.y - 0.35, p.z]}
          rotation={[0, p.yaw, 0]}
          visible={false}
        >
          {/* 1. Lower stepped altar dais */}
          <mesh position={[0, 0.55, 0]} castShadow={isHighQuality} receiveShadow={isHighQuality}>
            <cylinderGeometry args={[3.9, 4.6, 1.1, 8]} />
            <meshStandardMaterial color="#1e293b" roughness={0.86} metalness={0.18} />
          </mesh>
          {/* 2. Upper stone plinth */}
          <mesh position={[0, 1.35, 0]} castShadow={isHighQuality} receiveShadow={isHighQuality}>
            <cylinderGeometry args={[2.6, 3.1, 0.6, 8]} />
            <meshStandardMaterial color="#334155" roughness={0.82} metalness={0.22} />
          </mesh>
          {/* 3. Engraved ancient runic monolith shaft */}
          <mesh position={[0, 7.2, 0]} castShadow={isHighQuality}>
            <cylinderGeometry args={[1.15, 1.65, 11.4, 8]} />
            <meshStandardMaterial
              map={shaftTexture ?? undefined}
              emissiveMap={shaftTexture ?? undefined}
              emissive={runeColorHex}
              emissiveIntensity={1.55}
              roughness={0.55}
              metalness={0.25}
            />
          </mesh>
          {/* 4. Levitating crystal capstone */}
          <mesh
            ref={(el) => {
              capstoneRefs.current[idx] = el;
            }}
            position={[0, 14.8, 0]}
          >
            <octahedronGeometry args={[1.35, 0]} />
            <meshStandardMaterial
              color="#f3e8ff"
              emissive={runeColorHex}
              emissiveIntensity={2.2}
              roughness={0.15}
              metalness={0.3}
            />
          </mesh>
          {/* 5. Tilted arcane halo ring */}
          <mesh
            ref={(el) => {
              haloRefs.current[idx] = el;
            }}
            position={[0, 11.5, 0]}
            rotation={[Math.PI / 2.3, 0, 0]}
          >
            <torusGeometry args={[2.55, 0.14, 8, 28]} />
            <meshStandardMaterial
              color={secondaryRuneHex}
              emissive={secondaryRuneHex}
              emissiveIntensity={1.8}
              roughness={0.2}
            />
          </mesh>
          {/* 6. Ground luminous runic circle */}
          <mesh
            ref={(el) => {
              circleRefs.current[idx] = el;
            }}
            position={[0, 1.25, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <circleGeometry args={[6.4, 32]} />
            <meshBasicMaterial
              map={magicCircleTexture ?? undefined}
              transparent
              opacity={0.78}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      ))}

      {/* Floating spiraling arcane particles */}
      <points geometry={particleGeometry} frustumCulled={false}>
        <pointsMaterial
          map={particleTexture ?? undefined}
          size={4.4}
          sizeAttenuation
          vertexColors
          transparent
          opacity={0.92}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
};

/* -------------------------------------------------------------------------- */
/* 6. Active Law Dao Motes, Citadel Ground Aura & Subtle Sky Tint Pulse       */
/* -------------------------------------------------------------------------- */

interface DaoMoteMeta {
  angle: number;
  radius: number;
  baseY: number;
  driftSpeed: number;
  verticalAmp: number;
  verticalSpeed: number;
  phase: number;
  baseScale: number;
  isSecondary: boolean;
}

const ActiveLawSettlementAura3D: React.FC<{
  lawProfile: LawVisualProfile;
  playerVillagePos: { x: number; z: number };
  findSafeDryLand: (
    targetX: number,
    targetZ: number,
    footprintRadius: number,
  ) => { x: number; y: number; z: number };
  prefersReducedMotion: boolean;
  isHighQuality: boolean;
}> = ({
  lawProfile,
  playerVillagePos,
  findSafeDryLand,
  prefersReducedMotion,
  isHighQuality,
}) => {
  const motesMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const groundOuterMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const groundInnerMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const skyCanopyMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const groundRingGroupRef = useRef<THREE.Group | null>(null);

  const moteCount = isHighQuality ? 44 : 36;

  const centerPos = useMemo(
    () => findSafeDryLand(playerVillagePos.x, playerVillagePos.z, 14),
    [findSafeDryLand, playerVillagePos.x, playerVillagePos.z],
  );

  const moteMeta = useMemo<DaoMoteMeta[]>(() => {
    return Array.from({ length: moteCount }, (_, i) => ({
      angle: (i / moteCount) * Math.PI * 2 + hashSeed(i * 11 + 3) * 0.5,
      radius: 10 + hashSeed(i * 17 + 5) * 44,
      baseY: 2.2 + hashSeed(i * 23 + 7) * 16.5,
      driftSpeed: (0.14 + hashSeed(i * 29 + 11) * 0.22) * (i % 2 === 0 ? 1 : -1),
      verticalAmp: 0.7 + hashSeed(i * 31 + 13) * 1.6,
      verticalSpeed: 0.7 + hashSeed(i * 37 + 17) * 0.9,
      phase: hashSeed(i * 41 + 19) * Math.PI * 2,
      baseScale: 0.24 + hashSeed(i * 43 + 23) * 0.28,
      isSecondary: i % 3 === 0,
    }));
  }, [moteCount]);

  const groundAuraTexture = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 256, 256);
      const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
      grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.26)');
      grad.addColorStop(0.82, 'rgba(255, 255, 255, 0.42)');
      grad.addColorStop(0.94, 'rgba(255, 255, 255, 0.14)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(128, 128, 124, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, []);

  useEffect(() => {
    return () => {
      groundAuraTexture?.dispose();
    };
  }, [groundAuraTexture]);

  useEffect(() => {
    const mesh = motesMeshRef.current;
    if (!mesh || !lawProfile.hasActiveLaw) return;
    _scratchColor.set(lawProfile.primaryHex);
    _scratchTargetColor.set(lawProfile.secondaryHex);
    for (let i = 0; i < moteMeta.length; i += 1) {
      mesh.setColorAt(i, moteMeta[i].isSecondary ? _scratchTargetColor : _scratchColor);
    }
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
  }, [lawProfile.hasActiveLaw, lawProfile.primaryHex, lawProfile.secondaryHex, moteMeta]);

  useFrame((state) => {
    if (!lawProfile.hasActiveLaw) return;
    const t = prefersReducedMotion ? 0 : state.clock.elapsedTime;
    const intensity = lawProfile.auraIntensity;

    const pulseSlow = 0.85 + Math.sin(t * 1.15) * 0.15;
    const pulseSubtle = 0.88 + Math.cos(t * 0.85) * 0.12;

    if (groundOuterMatRef.current) {
      groundOuterMatRef.current.opacity = intensity * 0.28 * pulseSlow;
    }
    if (groundInnerMatRef.current) {
      groundInnerMatRef.current.opacity = intensity * 0.22 * pulseSubtle;
    }
    if (skyCanopyMatRef.current) {
      skyCanopyMatRef.current.opacity = intensity * 0.11 * pulseSubtle;
    }
    if (groundRingGroupRef.current && !prefersReducedMotion) {
      groundRingGroupRef.current.rotation.y = t * 0.08;
    }

    const mesh = motesMeshRef.current;
    if (!mesh) return;

    const isPetal = lawProfile.particleStyle === 'petals';
    const isSpark = lawProfile.particleStyle === 'sparks';
    const speedMult = isSpark ? 1.35 : isPetal ? 0.8 : 1.0;

    for (let i = 0; i < moteMeta.length; i += 1) {
      const m = moteMeta[i];
      const theta = m.angle + t * m.driftSpeed * speedMult;
      const radialBreath = m.radius + Math.sin(t * 0.65 + m.phase) * 2.2;
      const yOffset = Math.sin(t * m.verticalSpeed + m.phase) * m.verticalAmp;
      const flicker = 0.72 + Math.sin(t * 2.3 + m.phase) * 0.28;
      const s = m.baseScale * (0.75 + intensity * 0.55) * flicker;

      _scratchObj.position.set(
        centerPos.x + Math.cos(theta) * radialBreath,
        centerPos.y + m.baseY + yOffset,
        centerPos.z + Math.sin(theta) * radialBreath,
      );
      _scratchObj.rotation.set(
        t * 0.6 + m.phase,
        theta,
        isPetal ? Math.sin(t * 1.4 + m.phase) * 0.6 : t * 0.4,
      );
      _scratchObj.scale.set(s, isPetal ? s * 0.45 : s, s);
      _scratchObj.updateMatrix();
      mesh.setMatrixAt(i, _scratchObj.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  if (!lawProfile.hasActiveLaw) return null;

  return (
    <group>
      {/* 1. Low-profile ground aura shimmer around the central citadel (no tall beams or walls) */}
      <group
        ref={groundRingGroupRef}
        position={[centerPos.x, centerPos.y + 0.28, centerPos.z]}
      >
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[42, 48]} />
          <meshBasicMaterial
            ref={groundOuterMatRef}
            map={groundAuraTexture ?? undefined}
            color={lawProfile.primaryHex}
            transparent
            opacity={lawProfile.auraIntensity * 0.24}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
        <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[24, 26.2, 48]} />
          <meshBasicMaterial
            ref={groundInnerMatRef}
            color={lawProfile.secondaryHex}
            transparent
            opacity={lawProfile.auraIntensity * 0.2}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>

      {/* 2. Subtle soft atmosphere/sky tint pulse high above the settlement */}
      <mesh
        position={[centerPos.x, centerPos.y + 46, centerPos.z]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <circleGeometry args={[135, 36]} />
        <meshBasicMaterial
          ref={skyCanopyMatRef}
          map={groundAuraTexture ?? undefined}
          color={lawProfile.skyTintHex}
          transparent
          opacity={lawProfile.auraIntensity * 0.1}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* 3. Lightweight instanced ambient Dao motes (36–44 tiny glowing particles) */}
      <instancedMesh
        ref={motesMeshRef}
        args={[undefined, undefined, moteCount]}
        frustumCulled={false}
      >
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.82}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </instancedMesh>
    </group>
  );
};

/* -------------------------------------------------------------------------- */
/* 7. Seasonal Weather Particles & Subtle Seasonal Atmospheric Light Tint     */
/* -------------------------------------------------------------------------- */

interface SeasonalParticleMeta {
  angle: number;
  radius: number;
  heightOffset: number;
  fallSpeed: number;
  driftSpeed: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  baseScale: number;
  isSecondary: boolean;
}

const SeasonalWeatherAtmosphere3D: React.FC<{
  season: GameSeasonId;
  playerVillagePos: { x: number; z: number };
  findSafeDryLand: (
    targetX: number,
    targetZ: number,
    footprintRadius: number,
  ) => { x: number; y: number; z: number };
  prefersReducedMotion: boolean;
  isHighQuality: boolean;
  hideParticlesAndRing?: boolean;
  dynamicWeatherStateRef?: React.MutableRefObject<MutableDynamicWeatherState>;
}> = ({
  season,
  playerVillagePos,
  findSafeDryLand,
  prefersReducedMotion,
  isHighQuality,
  hideParticlesAndRing = false,
  dynamicWeatherStateRef,
}) => {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const ambientLightRef = useRef<THREE.PointLight | null>(null);
  const perimeterRingMatRef = useRef<THREE.MeshBasicMaterial | null>(null);

  const seasonalTheme = useMemo(() => getSeasonalVisualTheme(season), [season]);
  const particleCount = isHighQuality ? 42 : 36;

  const centerPos = useMemo(
    () => findSafeDryLand(playerVillagePos.x, playerVillagePos.z, 14),
    [findSafeDryLand, playerVillagePos.x, playerVillagePos.z],
  );

  const particleMeta = useMemo<SeasonalParticleMeta[]>(() => {
    return Array.from({ length: particleCount }, (_, i) => ({
      angle: (i / particleCount) * Math.PI * 2 + hashSeed(i * 13 + 7) * 0.45,
      // Keep particles in a comfortable ring (16..58) so the central citadel remains completely unobstructed
      radius: 16 + hashSeed(i * 19 + 11) * 42,
      heightOffset: hashSeed(i * 23 + 17) * 22,
      fallSpeed: 1.15 + hashSeed(i * 29 + 19) * 0.95,
      driftSpeed: (0.12 + hashSeed(i * 31 + 23) * 0.18) * (i % 2 === 0 ? 1 : -1),
      swayAmp: 1.1 + hashSeed(i * 37 + 29) * 1.8,
      swayFreq: 0.75 + hashSeed(i * 41 + 31) * 0.85,
      phase: hashSeed(i * 43 + 37) * Math.PI * 2,
      baseScale: 0.21 + hashSeed(i * 47 + 41) * 0.16,
      isSecondary: i % 3 === 0,
    }));
  }, [particleCount]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    _scratchColor.set(seasonalTheme.particleColorHex);
    _scratchTargetColor.set(seasonalTheme.particleSecondaryColorHex);
    for (let i = 0; i < particleMeta.length; i += 1) {
      mesh.setColorAt(
        i,
        particleMeta[i].isSecondary ? _scratchTargetColor : _scratchColor,
      );
    }
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
  }, [
    seasonalTheme.particleColorHex,
    seasonalTheme.particleSecondaryColorHex,
    particleMeta,
  ]);

  useFrame((state) => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const t = prefersReducedMotion ? 0 : state.clock.elapsedTime;
    const kind = seasonalTheme.particleKind;
    const spanY = 22;

    if (ambientLightRef.current) {
      const gentlePulse = 0.92 + Math.sin(t * 0.7) * 0.08;
      ambientLightRef.current.intensity = 0.38 * gentlePulse;
    }
    if (perimeterRingMatRef.current) {
      perimeterRingMatRef.current.opacity = 0.11 + Math.sin(t * 0.85) * 0.025;
    }

    const dw = dynamicWeatherStateRef?.current;
    const isDynamicWeatherOverriding =
      Boolean(dw) &&
      !dw!.isSuppressed &&
      (dw!.rainWeight > 0.04 ||
        dw!.snowWeight > 0.04 ||
        dw!.sandstormWeight > 0.04 ||
        dw!.auroraWeight > 0.04);
    if (isDynamicWeatherOverriding) {
      if (mesh.visible) mesh.visible = false;
      return;
    }
    if (!mesh.visible && !hideParticlesAndRing) {
      mesh.visible = true;
    }

    for (let i = 0; i < particleMeta.length; i += 1) {
      const m = particleMeta[i];
      const theta = m.angle + t * m.driftSpeed;
      const swayX = Math.sin(t * m.swayFreq + m.phase) * m.swayAmp;
      const swayZ = Math.cos(t * (m.swayFreq * 0.85) + m.phase) * m.swayAmp;

      let localY: number;
      if (kind === 'sunmotes') {
        // Floating summer sun-motes gently bobbing in warm air
        localY =
          3.5 +
          ((m.heightOffset + t * 0.45 * m.fallSpeed) % (spanY * 0.75)) +
          Math.sin(t * 1.3 + m.phase) * 0.85;
      } else {
        // Drifting spring blossoms, falling autumn leaves, or gentle winter snowflakes
        const speedMult = kind === 'leaves' ? 1.25 : kind === 'snow' ? 0.95 : 1.05;
        const descended = (t * m.fallSpeed * speedMult + m.heightOffset) % spanY;
        localY = 2.2 + (spanY - descended);
      }

      const px = centerPos.x + Math.cos(theta) * m.radius + swayX;
      const py = centerPos.y + localY;
      const pz = centerPos.z + Math.sin(theta) * m.radius + swayZ;

      _scratchObj.position.set(px, py, pz);

      const s = m.baseScale;
      if (kind === 'blossoms') {
        _scratchObj.rotation.set(
          t * 1.1 + m.phase,
          theta + t * 0.7,
          Math.sin(t * 1.6 + m.phase) * 0.65,
        );
        _scratchObj.scale.set(s * 1.1, s * 0.42, s * 0.85);
      } else if (kind === 'leaves') {
        _scratchObj.rotation.set(
          t * 1.45 + m.phase,
          theta + t * 0.9,
          Math.cos(t * 1.8 + m.phase) * 0.85,
        );
        _scratchObj.scale.set(s * 1.3, s * 0.36, s * 0.82);
      } else if (kind === 'sunmotes') {
        const pulse = 0.8 + Math.sin(t * 2.1 + m.phase) * 0.25;
        _scratchObj.rotation.set(t * 0.5, theta, t * 0.5);
        _scratchObj.scale.setScalar(s * 0.88 * pulse);
      } else {
        // 'snow'
        _scratchObj.rotation.set(t * 0.65 + m.phase, theta, t * 0.45);
        _scratchObj.scale.setScalar(s * 0.92);
      }

      _scratchObj.updateMatrix();
      mesh.setMatrixAt(i, _scratchObj.matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      {/* Subtle overhead seasonal atmospheric light tint (soft, zero glare, keeps city center crisp) */}
      <pointLight
        ref={ambientLightRef}
        position={[centerPos.x, centerPos.y + 34, centerPos.z]}
        color={seasonalTheme.daylightTintHex}
        intensity={0.38}
        distance={135}
        decay={1.6}
      />

      {/* Subtle outer foliage/ground perimeter accent ring (radius 30..33, leaves center clear) */}
      {!hideParticlesAndRing && (
        <mesh
          position={[centerPos.x, centerPos.y + 0.24, centerPos.z]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[30, 33.2, 48]} />
          <meshBasicMaterial
            ref={perimeterRingMatRef}
            color={seasonalTheme.foliageTintHex}
            transparent
            opacity={0.11}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Single lightweight InstancedMesh for seasonal weather particles (36–42 tiny particles) */}
      {!hideParticlesAndRing && (
        <instancedMesh
          ref={meshRef}
          args={[undefined, undefined, particleCount]}
          frustumCulled={false}
        >
          <octahedronGeometry args={[1, 0]} />
          <meshBasicMaterial
            color="#ffffff"
            transparent
            opacity={seasonalTheme.particleKind === 'sunmotes' ? 0.86 : 0.82}
            depthWrite={false}
            blending={
              seasonalTheme.particleKind === 'sunmotes' ||
              seasonalTheme.particleKind === 'snow'
                ? THREE.AdditiveBlending
                : THREE.NormalBlending
            }
          />
        </instancedMesh>
      )}
    </group>
  );
};

/* -------------------------------------------------------------------------- */
/* 8. City Morale Street Feedback (Festival Lanterns & Unrest Plaza Crowd)    */
/* -------------------------------------------------------------------------- */

const MAX_FESTIVAL_LANTERNS = 20;
const MAX_UNREST_PROTESTERS = 16;
const MAX_UNREST_SMOKE = 16;

interface FestivalLanternMeta {
  offsetX: number;
  offsetZ: number;
  baseY: number;
  bobAmp: number;
  bobSpeed: number;
  swayAmp: number;
  swaySpeed: number;
  phase: number;
  baseScale: number;
}

interface UnrestProtesterMeta {
  offsetX: number;
  offsetZ: number;
  facingYaw: number;
  torchDirX: number;
  torchDirZ: number;
  chantSpeed: number;
  phase: number;
  scale: number;
}

interface UnrestSmokeMeta {
  offsetX: number;
  offsetZ: number;
  initialHeight: number;
  riseSpeed: number;
  maxHeight: number;
  swirlAmp: number;
  phase: number;
  baseScale: number;
}

const UNREST_TUNIC_PALETTE: readonly string[] = [
  '#334155',
  '#475569',
  '#7f1d1d',
  '#3f3f46',
];

const UNREST_FLAME_PALETTE: readonly string[] = [
  '#fbbf24',
  '#f97316',
  '#fb923c',
  '#ef4444',
];

const FestivalLanternsInstanced3D: React.FC<{
  centerPos: { x: number; y: number; z: number };
  moraleVisual: CityMoraleVisualProfile;
  prefersReducedMotion: boolean;
}> = ({ centerPos, moraleVisual, prefersReducedMotion }) => {
  const bodyMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const capMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const haloMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const activeCount = Math.min(
    MAX_FESTIVAL_LANTERNS,
    Math.max(0, Math.floor(moraleVisual.lanternCount)),
  );

  const lanternMeta = useMemo<FestivalLanternMeta[]>(() => {
    return Array.from({ length: MAX_FESTIVAL_LANTERNS }, (_, i) => {
      // First 10 hover in an airy halo over the central plaza rim; remaining 10 flank the market avenue
      if (i < 10) {
        const angle = (i / 10) * Math.PI * 2 + 0.18;
        const radius = 15.5 + hashSeed(i * 13 + 3) * 6.5;
        return {
          offsetX: Math.cos(angle) * radius,
          offsetZ: Math.sin(angle) * radius,
          baseY: 6.4 + hashSeed(i * 17 + 5) * 3.4,
          bobAmp: 0.42 + hashSeed(i * 23 + 7) * 0.34,
          bobSpeed: 1.15 + hashSeed(i * 29 + 11) * 0.65,
          swayAmp: 0.3 + hashSeed(i * 31 + 13) * 0.28,
          swaySpeed: 0.65 + hashSeed(i * 37 + 17) * 0.45,
          phase: hashSeed(i * 41 + 19) * Math.PI * 2,
          baseScale: 0.88 + hashSeed(i * 43 + 23) * 0.26,
        };
      }
      const avenueIdx = i - 10;
      const side = avenueIdx % 2 === 0 ? -1 : 1;
      const row = Math.floor(avenueIdx / 2);
      const laneX = side * (7.2 + hashSeed(i * 19 + 5) * 3.2);
      const laneZ = 16.5 + row * 4.8 + (hashSeed(i * 23 + 9) - 0.5) * 1.4;
      return {
        offsetX: laneX,
        offsetZ: laneZ,
        baseY: 5.8 + hashSeed(i * 17 + 7) * 3.0,
        bobAmp: 0.38 + hashSeed(i * 29 + 13) * 0.32,
        bobSpeed: 1.2 + hashSeed(i * 31 + 17) * 0.55,
        swayAmp: 0.25 + hashSeed(i * 37 + 19) * 0.24,
        swaySpeed: 0.7 + hashSeed(i * 41 + 23) * 0.4,
        phase: hashSeed(i * 43 + 29) * Math.PI * 2,
        baseScale: 0.84 + hashSeed(i * 47 + 31) * 0.24,
      };
    });
  }, []);

  useEffect(() => {
    const bodyMesh = bodyMeshRef.current;
    const haloMesh = haloMeshRef.current;
    const colors =
      moraleVisual.lanternColorsHex.length > 0
        ? moraleVisual.lanternColorsHex
        : ['#fbbf24'];

    for (let i = 0; i < MAX_FESTIVAL_LANTERNS; i += 1) {
      _scratchColor.set(colors[i % colors.length]);
      if (bodyMesh) bodyMesh.setColorAt(i, _scratchColor);
      if (haloMesh) haloMesh.setColorAt(i, _scratchColor);
    }
    if (bodyMesh?.instanceColor) bodyMesh.instanceColor.needsUpdate = true;
    if (haloMesh?.instanceColor) haloMesh.instanceColor.needsUpdate = true;
  }, [moraleVisual.lanternColorsHex]);

  useFrame((state) => {
    const bodyMesh = bodyMeshRef.current;
    const capMesh = capMeshRef.current;
    const haloMesh = haloMeshRef.current;
    if (!bodyMesh || !capMesh || !haloMesh) return;

    const t = prefersReducedMotion ? 0 : state.clock.elapsedTime;

    for (let i = 0; i < MAX_FESTIVAL_LANTERNS; i += 1) {
      if (i >= activeCount) {
        _scratchObj.position.set(0, -500, 0);
        _scratchObj.rotation.set(0, 0, 0);
        _scratchObj.scale.setScalar(0.0001);
        _scratchObj.updateMatrix();
        bodyMesh.setMatrixAt(i, _scratchObj.matrix);
        capMesh.setMatrixAt(i, _scratchObj.matrix);
        haloMesh.setMatrixAt(i, _scratchObj.matrix);
        continue;
      }

      const m = lanternMeta[i];
      const bobY = Math.sin(t * m.bobSpeed + m.phase) * m.bobAmp;
      const swayX = Math.sin(t * m.swaySpeed + m.phase) * m.swayAmp;
      const swayZ = Math.cos(t * (m.swaySpeed * 0.85) + m.phase) * m.swayAmp;
      const px = centerPos.x + m.offsetX + swayX;
      const py = centerPos.y + m.baseY + bobY;
      const pz = centerPos.z + m.offsetZ + swayZ;
      const tiltZ = Math.sin(t * m.swaySpeed + m.phase) * 0.12;
      const shimmer = 0.94 + Math.sin(t * 2.4 + m.phase) * 0.08;
      const s = m.baseScale * shimmer;

      // 1. Glowing paper lantern body
      _scratchObj.position.set(px, py, pz);
      _scratchObj.rotation.set(0, t * 0.35 + m.phase, tiltZ);
      _scratchObj.scale.set(s * 0.62, s * 0.86, s * 0.62);
      _scratchObj.updateMatrix();
      bodyMesh.setMatrixAt(i, _scratchObj.matrix);

      // 2. Bronze lantern top cap
      _scratchObj.position.set(px, py + s * 0.78, pz);
      _scratchObj.rotation.set(0, t * 0.35 + m.phase, tiltZ);
      _scratchObj.scale.set(s * 0.75, s * 0.75, s * 0.75);
      _scratchObj.updateMatrix();
      capMesh.setMatrixAt(i, _scratchObj.matrix);

      // 3. Soft warm outer lantern aura halo
      _scratchObj.position.set(px, py, pz);
      _scratchObj.rotation.set(0, 0, 0);
      _scratchObj.scale.setScalar(s * (1.28 + Math.sin(t * 2.2 + m.phase) * 0.1));
      _scratchObj.updateMatrix();
      haloMesh.setMatrixAt(i, _scratchObj.matrix);
    }

    bodyMesh.instanceMatrix.needsUpdate = true;
    capMesh.instanceMatrix.needsUpdate = true;
    haloMesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh
        ref={bodyMeshRef}
        args={[undefined, undefined, MAX_FESTIVAL_LANTERNS]}
        frustumCulled={false}
      >
        <sphereGeometry args={[1, 10, 8]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </instancedMesh>

      <instancedMesh
        ref={capMeshRef}
        args={[undefined, undefined, MAX_FESTIVAL_LANTERNS]}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.34, 0.42, 0.22, 8]} />
        <meshStandardMaterial color="#292524" roughness={0.55} metalness={0.5} />
      </instancedMesh>

      <instancedMesh
        ref={haloMeshRef}
        args={[undefined, undefined, MAX_FESTIVAL_LANTERNS]}
        frustumCulled={false}
      >
        <sphereGeometry args={[1, 8, 6]} />
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.22}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </instancedMesh>
    </group>
  );
};

const UnrestPlazaCrowdInstanced3D: React.FC<{
  centerPos: { x: number; y: number; z: number };
  moraleVisual: CityMoraleVisualProfile;
  prefersReducedMotion: boolean;
}> = ({ centerPos, moraleVisual, prefersReducedMotion }) => {
  const bodyMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const headMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const stickMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const flameMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const smokeMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const activeProtesters = Math.min(
    MAX_UNREST_PROTESTERS,
    Math.max(0, Math.floor(moraleVisual.protesterCount)),
  );
  const activeSmoke = Math.min(
    MAX_UNREST_SMOKE,
    Math.max(6, Math.round(moraleVisual.smokeIntensity01 * 18)),
  );
  const smokeOpacity = THREE.MathUtils.clamp(
    0.13 + moraleVisual.smokeIntensity01 * 0.12,
    0.14,
    0.24,
  );

  const protesterMeta = useMemo<UnrestProtesterMeta[]>(() => {
    return Array.from({ length: MAX_UNREST_PROTESTERS }, (_, i) => {
      // Compact crowd ring along the central plaza perimeter (radius 17.5..22.2) leaving center completely clear
      const angle = (i / MAX_UNREST_PROTESTERS) * Math.PI * 2 + (hashSeed(i * 11 + 5) - 0.5) * 0.16;
      const radius = 17.6 + hashSeed(i * 17 + 7) * 4.4;
      const offsetX = Math.cos(angle) * radius;
      const offsetZ = Math.sin(angle) * radius;
      return {
        offsetX,
        offsetZ,
        facingYaw: Math.atan2(-offsetX, -offsetZ),
        torchDirX: -Math.cos(angle) * 0.55 - Math.sin(angle) * 0.35,
        torchDirZ: -Math.sin(angle) * 0.55 + Math.cos(angle) * 0.35,
        chantSpeed: 3.1 + hashSeed(i * 23 + 11) * 1.4,
        phase: hashSeed(i * 29 + 13) * Math.PI * 2,
        scale: 0.92 + hashSeed(i * 31 + 17) * 0.2,
      };
    });
  }, []);

  const smokeMeta = useMemo<UnrestSmokeMeta[]>(() => {
    return Array.from({ length: MAX_UNREST_SMOKE }, (_, i) => {
      const angle = (i / MAX_UNREST_SMOKE) * Math.PI * 2 + hashSeed(i * 19 + 3) * 0.32;
      const radius = 18.2 + hashSeed(i * 23 + 7) * 5.2;
      return {
        offsetX: Math.cos(angle) * radius,
        offsetZ: Math.sin(angle) * radius,
        initialHeight: hashSeed(i * 29 + 11) * 16,
        riseSpeed: 2.1 + hashSeed(i * 31 + 13) * 1.4,
        maxHeight: 15 + hashSeed(i * 37 + 17) * 7,
        swirlAmp: 0.9 + hashSeed(i * 41 + 19) * 1.3,
        phase: hashSeed(i * 43 + 23) * Math.PI * 2,
        baseScale: 1.15 + hashSeed(i * 47 + 29) * 0.9,
      };
    });
  }, []);

  useEffect(() => {
    const bodyMesh = bodyMeshRef.current;
    const flameMesh = flameMeshRef.current;
    for (let i = 0; i < MAX_UNREST_PROTESTERS; i += 1) {
      if (bodyMesh) {
        _scratchColor.set(UNREST_TUNIC_PALETTE[i % UNREST_TUNIC_PALETTE.length]);
        bodyMesh.setColorAt(i, _scratchColor);
      }
      if (flameMesh) {
        _scratchColor.set(UNREST_FLAME_PALETTE[i % UNREST_FLAME_PALETTE.length]);
        flameMesh.setColorAt(i, _scratchColor);
      }
    }
    if (bodyMesh?.instanceColor) bodyMesh.instanceColor.needsUpdate = true;
    if (flameMesh?.instanceColor) flameMesh.instanceColor.needsUpdate = true;
  }, []);

  useFrame((state) => {
    const bodyMesh = bodyMeshRef.current;
    const headMesh = headMeshRef.current;
    const stickMesh = stickMeshRef.current;
    const flameMesh = flameMeshRef.current;
    const smokeMesh = smokeMeshRef.current;
    if (!bodyMesh || !headMesh || !stickMesh || !flameMesh || !smokeMesh) return;

    const t = prefersReducedMotion ? 0 : state.clock.elapsedTime;

    for (let i = 0; i < MAX_UNREST_PROTESTERS; i += 1) {
      if (i >= activeProtesters) {
        _scratchObj.position.set(0, -500, 0);
        _scratchObj.rotation.set(0, 0, 0);
        _scratchObj.scale.setScalar(0.0001);
        _scratchObj.updateMatrix();
        bodyMesh.setMatrixAt(i, _scratchObj.matrix);
        headMesh.setMatrixAt(i, _scratchObj.matrix);
        stickMesh.setMatrixAt(i, _scratchObj.matrix);
        flameMesh.setMatrixAt(i, _scratchObj.matrix);
        continue;
      }

      const p = protesterMeta[i];
      const chantBounce = Math.abs(Math.sin(t * p.chantSpeed + p.phase)) * 0.16;
      const armPump = Math.sin(t * p.chantSpeed + p.phase) * 0.18;
      const sway = Math.sin(t * 1.8 + p.phase) * 0.08;
      const px = centerPos.x + p.offsetX;
      const py = centerPos.y;
      const pz = centerPos.z + p.offsetZ;
      const s = p.scale;

      // 1. Protester cloaked body
      _scratchObj.position.set(px, py + 0.78 * s + chantBounce, pz);
      _scratchObj.rotation.set(0, p.facingYaw, sway);
      _scratchObj.scale.setScalar(s);
      _scratchObj.updateMatrix();
      bodyMesh.setMatrixAt(i, _scratchObj.matrix);

      // 2. Protester head
      _scratchObj.position.set(px, py + 1.82 * s + chantBounce, pz);
      _scratchObj.rotation.set(0, p.facingYaw, 0);
      _scratchObj.scale.setScalar(s);
      _scratchObj.updateMatrix();
      headMesh.setMatrixAt(i, _scratchObj.matrix);

      // 3. Raised torch shaft
      const tx = px + p.torchDirX * s;
      const tz = pz + p.torchDirZ * s;
      const torchBaseY = py + 1.65 * s + chantBounce + armPump;
      _scratchObj.position.set(tx, torchBaseY, tz);
      _scratchObj.rotation.set(0.14, p.facingYaw, -0.18 + sway);
      _scratchObj.scale.setScalar(s);
      _scratchObj.updateMatrix();
      stickMesh.setMatrixAt(i, _scratchObj.matrix);

      // 4. Flickering torch flame tip
      const flicker = 0.8 + Math.sin(t * 9.5 + p.phase * 3.1) * 0.22;
      _scratchObj.position.set(tx, torchBaseY + 0.72 * s, tz);
      _scratchObj.rotation.set(0, t * 2.6 + p.phase, 0);
      _scratchObj.scale.set(
        s * 0.75 * flicker,
        s * 1.18 * flicker,
        s * 0.75 * flicker,
      );
      _scratchObj.updateMatrix();
      flameMesh.setMatrixAt(i, _scratchObj.matrix);
    }

    bodyMesh.instanceMatrix.needsUpdate = true;
    headMesh.instanceMatrix.needsUpdate = true;
    stickMesh.instanceMatrix.needsUpdate = true;
    flameMesh.instanceMatrix.needsUpdate = true;

    const smokeScaleIntensity = 0.75 + moraleVisual.smokeIntensity01 * 0.55;
    for (let i = 0; i < MAX_UNREST_SMOKE; i += 1) {
      if (i >= activeSmoke) {
        _scratchObj.position.set(0, -500, 0);
        _scratchObj.rotation.set(0, 0, 0);
        _scratchObj.scale.setScalar(0.0001);
        _scratchObj.updateMatrix();
        smokeMesh.setMatrixAt(i, _scratchObj.matrix);
        continue;
      }

      const sm = smokeMeta[i];
      const height = (sm.initialHeight + t * sm.riseSpeed) % sm.maxHeight;
      const progress = height / sm.maxHeight;
      const swirlX = Math.sin(t * 0.65 + sm.phase + progress * 2.2) * sm.swirlAmp * (0.4 + progress);
      const swirlZ = Math.cos(t * 0.55 + sm.phase + progress * 2.0) * sm.swirlAmp * (0.4 + progress);
      const fadeEnvelope = Math.sin(progress * Math.PI);
      const puffScale =
        sm.baseScale *
        smokeScaleIntensity *
        (0.55 + progress * 1.35) *
        Math.max(0.02, fadeEnvelope);

      _scratchObj.position.set(
        centerPos.x + sm.offsetX + swirlX,
        centerPos.y + 2.4 + height,
        centerPos.z + sm.offsetZ + swirlZ,
      );
      _scratchObj.rotation.set(t * 0.25 + sm.phase, t * 0.3 + i, 0);
      _scratchObj.scale.setScalar(puffScale);
      _scratchObj.updateMatrix();
      smokeMesh.setMatrixAt(i, _scratchObj.matrix);
    }

    smokeMesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh
        ref={bodyMeshRef}
        args={[undefined, undefined, MAX_UNREST_PROTESTERS]}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.34, 0.56, 1.55, 7]} />
        <meshStandardMaterial color="#ffffff" roughness={0.88} metalness={0.08} />
      </instancedMesh>

      <instancedMesh
        ref={headMeshRef}
        args={[undefined, undefined, MAX_UNREST_PROTESTERS]}
        frustumCulled={false}
      >
        <sphereGeometry args={[0.31, 8, 6]} />
        <meshStandardMaterial color="#d6b89c" roughness={0.82} metalness={0.05} />
      </instancedMesh>

      <instancedMesh
        ref={stickMeshRef}
        args={[undefined, undefined, MAX_UNREST_PROTESTERS]}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.055, 0.065, 1.15, 5]} />
        <meshStandardMaterial color="#451a03" roughness={0.92} metalness={0.05} />
      </instancedMesh>

      <instancedMesh
        ref={flameMeshRef}
        args={[undefined, undefined, MAX_UNREST_PROTESTERS]}
        frustumCulled={false}
      >
        <octahedronGeometry args={[0.34, 0]} />
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.92}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </instancedMesh>

      <instancedMesh
        ref={smokeMeshRef}
        args={[undefined, undefined, MAX_UNREST_SMOKE]}
        frustumCulled={false}
      >
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial
          color="#4b5563"
          roughness={1}
          metalness={0}
          transparent
          opacity={smokeOpacity}
          depthWrite={false}
        />
      </instancedMesh>
    </group>
  );
};

const CityMoraleStreetFeedback3D: React.FC<{
  moraleVisual: CityMoraleVisualProfile;
  playerVillagePos: { x: number; z: number };
  findSafeDryLand: (
    targetX: number,
    targetZ: number,
    footprintRadius: number,
  ) => { x: number; y: number; z: number };
  prefersReducedMotion: boolean;
}> = ({ moraleVisual, playerVillagePos, findSafeDryLand, prefersReducedMotion }) => {
  const centerPos = useMemo(
    () => findSafeDryLand(playerVillagePos.x, playerVillagePos.z, 14),
    [findSafeDryLand, playerVillagePos.x, playerVillagePos.z],
  );

  if (moraleVisual.mood === 'festival') {
    return (
      <FestivalLanternsInstanced3D
        centerPos={centerPos}
        moraleVisual={moraleVisual}
        prefersReducedMotion={prefersReducedMotion}
      />
    );
  }

  if (moraleVisual.mood === 'unrest') {
    return (
      <UnrestPlazaCrowdInstanced3D
        centerPos={centerPos}
        moraleVisual={moraleVisual}
        prefersReducedMotion={prefersReducedMotion}
      />
    );
  }

  return null;
};

/* -------------------------------------------------------------------------- */
/* 9. Perimeter City Security Visuals (Guards, Watchtowers & Outskirt Gangs)  */
/* -------------------------------------------------------------------------- */

const MAX_GUARD_PATROLS = 12;
const MAX_WATCHTOWERS = 4;
const MAX_OUTSKIRT_GANGS = 3;
const OUTLAWS_PER_GANG = 4;
const MAX_OUTLAW_FIGURES = MAX_OUTSKIRT_GANGS * OUTLAWS_PER_GANG;

interface GuardPatrolMeta {
  baseAngle: number;
  radius: number;
  direction: 1 | -1;
  angularSpeed: number;
  strideSpeed: number;
  phase: number;
  scale: number;
}

interface WatchtowerSpot {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  phase: number;
}

interface OutskirtGangCampSpot {
  id: string;
  x: number;
  y: number;
  z: number;
  phase: number;
}

interface OutlawFigureMeta {
  campIdx: number;
  offsetX: number;
  offsetZ: number;
  facingYaw: number;
  swaySpeed: number;
  phase: number;
  scale: number;
}

const GUARD_ARMOR_PALETTE: readonly string[] = [
  '#334155',
  '#3b4a62',
  '#2f3e52',
  '#3f4e66',
];

function clampSecurityCount(
  value: number | undefined,
  fallback: number,
  max: number,
): number {
  const safe = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return THREE.MathUtils.clamp(Math.floor(safe), 0, max);
}

const PatrollingGuardsInstanced3D: React.FC<{
  centerPos: { x: number; y: number; z: number };
  guardPatrolCount: number;
  prefersReducedMotion: boolean;
}> = ({ centerPos, guardPatrolCount, prefersReducedMotion }) => {
  const bodyMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const helmMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const shieldMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const torchShaftMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const torchFlameMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const guardMeta = useMemo<GuardPatrolMeta[]>(() => {
    return Array.from({ length: MAX_GUARD_PATROLS }, (_, i) => {
      const isOuterLane = i % 2 === 1;
      return {
        baseAngle: (i / MAX_GUARD_PATROLS) * Math.PI * 2 + 0.14,
        radius: isOuterLane ? 37.2 : 35.4,
        direction: isOuterLane ? -1 : 1,
        angularSpeed: 0.085 + hashSeed(i * 17 + 5) * 0.025,
        strideSpeed: 4.8 + hashSeed(i * 23 + 11) * 1.1,
        phase: hashSeed(i * 29 + 7) * Math.PI * 2,
        scale: 0.94 + hashSeed(i * 31 + 13) * 0.14,
      };
    });
  }, []);

  useEffect(() => {
    const bodyMesh = bodyMeshRef.current;
    if (!bodyMesh) return;
    for (let i = 0; i < MAX_GUARD_PATROLS; i += 1) {
      _scratchColor.set(GUARD_ARMOR_PALETTE[i % GUARD_ARMOR_PALETTE.length]);
      bodyMesh.setColorAt(i, _scratchColor);
    }
    if (bodyMesh.instanceColor) {
      bodyMesh.instanceColor.needsUpdate = true;
    }
  }, []);

  useFrame((state) => {
    const bodyMesh = bodyMeshRef.current;
    const helmMesh = helmMeshRef.current;
    const shieldMesh = shieldMeshRef.current;
    const shaftMesh = torchShaftMeshRef.current;
    const flameMesh = torchFlameMeshRef.current;
    if (!bodyMesh || !helmMesh || !shieldMesh || !shaftMesh || !flameMesh) return;

    const t = prefersReducedMotion ? 0 : state.clock.elapsedTime;
    const activeCount = guardPatrolCount;

    for (let i = 0; i < MAX_GUARD_PATROLS; i += 1) {
      if (i >= activeCount) {
        _scratchObj.position.set(0, -500, 0);
        _scratchObj.rotation.set(0, 0, 0);
        _scratchObj.scale.setScalar(0.0001);
        _scratchObj.updateMatrix();
        bodyMesh.setMatrixAt(i, _scratchObj.matrix);
        helmMesh.setMatrixAt(i, _scratchObj.matrix);
        shieldMesh.setMatrixAt(i, _scratchObj.matrix);
        shaftMesh.setMatrixAt(i, _scratchObj.matrix);
        flameMesh.setMatrixAt(i, _scratchObj.matrix);
        continue;
      }

      const g = guardMeta[i];
      const theta = g.baseAngle + t * g.angularSpeed * g.direction;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const gx = centerPos.x + cosT * g.radius;
      const gy = centerPos.y;
      const gz = centerPos.z + sinT * g.radius;

      // Tangent forward vector along outer ring road
      const fwdX = -sinT * g.direction;
      const fwdZ = cosT * g.direction;
      const facingYaw = Math.atan2(fwdX, fwdZ);
      // Right-hand perpendicular vector on XZ plane
      const rightX = -fwdZ;
      const rightZ = fwdX;

      const stridePhase = t * g.strideSpeed + g.phase;
      const strideBob = Math.abs(Math.sin(stridePhase)) * 0.14;
      const marchLean = Math.sin(stridePhase) * 0.055;
      const s = g.scale;

      // 1. Armored torso & greaves
      _scratchObj.position.set(gx, gy + 0.78 * s + strideBob, gz);
      _scratchObj.rotation.set(0.04, facingYaw, marchLean);
      _scratchObj.scale.setScalar(s);
      _scratchObj.updateMatrix();
      bodyMesh.setMatrixAt(i, _scratchObj.matrix);

      // 2. Steel crested helmet
      _scratchObj.position.set(gx, gy + 1.76 * s + strideBob, gz);
      _scratchObj.rotation.set(0, facingYaw, 0);
      _scratchObj.scale.set(s, s * 1.08, s);
      _scratchObj.updateMatrix();
      helmMesh.setMatrixAt(i, _scratchObj.matrix);

      // 3. Metallic shield carried on left flank
      const shieldX = gx + (-rightX * 0.56 + fwdX * 0.24) * s;
      const shieldZ = gz + (-rightZ * 0.56 + fwdZ * 0.24) * s;
      _scratchObj.position.set(shieldX, gy + 1.08 * s + strideBob, shieldZ);
      _scratchObj.rotation.set(0, facingYaw + 0.25, -0.08);
      _scratchObj.scale.setScalar(s);
      _scratchObj.updateMatrix();
      shieldMesh.setMatrixAt(i, _scratchObj.matrix);

      // 4. Torch handle carried forward-right
      const torchX = gx + (rightX * 0.52 + fwdX * 0.42) * s;
      const torchZ = gz + (rightZ * 0.52 + fwdZ * 0.42) * s;
      const torchY = gy + 1.48 * s + strideBob;
      _scratchObj.position.set(torchX, torchY, torchZ);
      _scratchObj.rotation.set(0.18, facingYaw, -0.14);
      _scratchObj.scale.setScalar(s);
      _scratchObj.updateMatrix();
      shaftMesh.setMatrixAt(i, _scratchObj.matrix);

      // 5. Tiny warm-orange glowing torch tip
      const flicker = 0.84 + Math.sin(t * 9.2 + g.phase * 2.7) * 0.18;
      _scratchObj.position.set(
        torchX + fwdX * 0.08 * s,
        torchY + 0.56 * s,
        torchZ + fwdZ * 0.08 * s,
      );
      _scratchObj.rotation.set(0, t * 2.4 + g.phase, 0);
      _scratchObj.scale.set(
        s * 0.85 * flicker,
        s * 1.25 * flicker,
        s * 0.85 * flicker,
      );
      _scratchObj.updateMatrix();
      flameMesh.setMatrixAt(i, _scratchObj.matrix);
    }

    bodyMesh.instanceMatrix.needsUpdate = true;
    helmMesh.instanceMatrix.needsUpdate = true;
    shieldMesh.instanceMatrix.needsUpdate = true;
    shaftMesh.instanceMatrix.needsUpdate = true;
    flameMesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh
        ref={bodyMeshRef}
        args={[undefined, undefined, MAX_GUARD_PATROLS]}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.35, 0.48, 1.48, 7]} />
        <meshStandardMaterial color="#ffffff" roughness={0.38} metalness={0.68} />
      </instancedMesh>

      <instancedMesh
        ref={helmMeshRef}
        args={[undefined, undefined, MAX_GUARD_PATROLS]}
        frustumCulled={false}
      >
        <sphereGeometry args={[0.3, 8, 6]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.26} metalness={0.82} />
      </instancedMesh>

      <instancedMesh
        ref={shieldMeshRef}
        args={[undefined, undefined, MAX_GUARD_PATROLS]}
        frustumCulled={false}
      >
        <boxGeometry args={[0.14, 0.96, 0.66]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.22} metalness={0.88} />
      </instancedMesh>

      <instancedMesh
        ref={torchShaftMeshRef}
        args={[undefined, undefined, MAX_GUARD_PATROLS]}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.045, 0.055, 0.96, 5]} />
        <meshStandardMaterial color="#451a03" roughness={0.9} metalness={0.1} />
      </instancedMesh>

      <instancedMesh
        ref={torchFlameMeshRef}
        args={[undefined, undefined, MAX_GUARD_PATROLS]}
        frustumCulled={false}
      >
        <octahedronGeometry args={[0.22, 0]} />
        <meshBasicMaterial
          color="#fb923c"
          transparent
          opacity={0.95}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </instancedMesh>
    </group>
  );
};

const PerimeterWatchtowers3D: React.FC<{
  centerPos: { x: number; y: number; z: number };
  watchtowerCount: number;
  findSafeDryLand: (
    targetX: number,
    targetZ: number,
    footprintRadius: number,
  ) => { x: number; y: number; z: number };
  prefersReducedMotion: boolean;
  isHighQuality: boolean;
}> = ({
  centerPos,
  watchtowerCount,
  findSafeDryLand,
  prefersReducedMotion,
  isHighQuality,
}) => {
  const beaconCoreRefs = useRef<Array<THREE.Mesh | null>>([]);
  const beaconHaloMatRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);

  // Ordered diagonally opposite (NE, SW, NW, SE) so 2 or 4 towers stay symmetrical
  const towers = useMemo<WatchtowerSpot[]>(() => {
    const cornerAngles = [
      Math.PI * 0.25,
      Math.PI * 1.25,
      Math.PI * 0.75,
      Math.PI * 1.75,
    ];
    return cornerAngles.map((ang, idx) => {
      const safe = findSafeDryLand(
        centerPos.x + Math.cos(ang) * 45,
        centerPos.z + Math.sin(ang) * 45,
        8,
      );
      return {
        id: `sec_watchtower_${idx}`,
        x: safe.x,
        y: safe.y - 0.22,
        z: safe.z,
        yaw: ang + Math.PI * 0.5,
        phase: idx * 1.55,
      };
    });
  }, [centerPos.x, centerPos.z, findSafeDryLand]);

  const visibleTowers = useMemo(
    () => towers.slice(0, watchtowerCount),
    [towers, watchtowerCount],
  );

  useFrame((state) => {
    if (visibleTowers.length === 0) return;
    const t = prefersReducedMotion ? 0 : state.clock.elapsedTime;
    for (let i = 0; i < visibleTowers.length; i += 1) {
      const pulse = 0.9 + Math.sin(t * 2.2 + visibleTowers[i].phase) * 0.12;
      const core = beaconCoreRefs.current[i];
      if (core) {
        core.scale.set(pulse, pulse * 1.15, pulse);
        core.rotation.y = t * 0.9 + visibleTowers[i].phase;
      }
      const haloMat = beaconHaloMatRefs.current[i];
      if (haloMat) {
        haloMat.opacity = 0.24 + Math.sin(t * 2.2 + visibleTowers[i].phase) * 0.06;
      }
    }
  });

  if (visibleTowers.length === 0) return null;

  return (
    <group>
      {visibleTowers.map((tower, idx) => (
        <group
          key={tower.id}
          position={[tower.x, tower.y, tower.z]}
          rotation={[0, tower.yaw, 0]}
        >
          {/* 1. Stepped stone foundation plinth */}
          <mesh
            position={[0, 0.5, 0]}
            castShadow={isHighQuality}
            receiveShadow={isHighQuality}
          >
            <cylinderGeometry args={[2.25, 2.7, 1.0, 8]} />
            <meshStandardMaterial color="#475569" roughness={0.92} metalness={0.08} />
          </mesh>

          {/* 2. Compact tapered masonry watchtower shaft */}
          <mesh
            position={[0, 4.1, 0]}
            castShadow={isHighQuality}
            receiveShadow={isHighQuality}
          >
            <cylinderGeometry args={[1.4, 1.92, 6.2, 8]} />
            <meshStandardMaterial color="#64748b" roughness={0.86} metalness={0.1} />
          </mesh>

          {/* 3. Overhanging parapet watch deck */}
          <mesh
            position={[0, 7.55, 0]}
            castShadow={isHighQuality}
            receiveShadow={isHighQuality}
          >
            <cylinderGeometry args={[2.1, 1.78, 0.78, 8]} />
            <meshStandardMaterial color="#334155" roughness={0.8} metalness={0.2} />
          </mesh>

          {/* 4-7. Corner stone merlons */}
          {[0, 1, 2, 3].map((mIdx) => {
            const ang = (mIdx * Math.PI) / 2;
            return (
              <mesh
                key={mIdx}
                position={[Math.cos(ang) * 1.68, 8.28, Math.sin(ang) * 1.68]}
                rotation={[0, -ang, 0]}
                castShadow={isHighQuality}
              >
                <boxGeometry args={[0.52, 0.72, 0.68]} />
                <meshStandardMaterial color="#475569" roughness={0.88} metalness={0.12} />
              </mesh>
            );
          })}

          {/* 8. Iron brazier cup */}
          <mesh position={[0, 8.2, 0]}>
            <cylinderGeometry args={[0.72, 0.42, 0.52, 6]} />
            <meshStandardMaterial color="#1e293b" roughness={0.42} metalness={0.78} />
          </mesh>

          {/* 9. Warm glowing watchtower beacon flame */}
          <mesh
            ref={(el) => {
              beaconCoreRefs.current[idx] = el;
            }}
            position={[0, 8.92, 0]}
          >
            <octahedronGeometry args={[0.58, 0]} />
            <meshStandardMaterial
              color="#fef3c7"
              emissive="#f59e0b"
              emissiveIntensity={1.95}
              roughness={0.2}
            />
          </mesh>

          {/* 10. Soft warm beacon halo */}
          <mesh position={[0, 8.95, 0]}>
            <sphereGeometry args={[1.42, 10, 8]} />
            <meshBasicMaterial
              ref={(el) => {
                beaconHaloMatRefs.current[idx] = el;
              }}
              color="#fbbf24"
              transparent
              opacity={0.26}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
};

const OutskirtGangsInstanced3D: React.FC<{
  centerPos: { x: number; y: number; z: number };
  activeGangCount: number;
  findSafeDryLand: (
    targetX: number,
    targetZ: number,
    footprintRadius: number,
  ) => { x: number; y: number; z: number };
  prefersReducedMotion: boolean;
}> = ({ centerPos, activeGangCount, findSafeDryLand, prefersReducedMotion }) => {
  const cloakMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const hoodMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const ringMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const beaconMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial | null>(null);

  const camps = useMemo<OutskirtGangCampSpot[]>(() => {
    const campAngles = [Math.PI * 0.09, Math.PI * 0.94, Math.PI * 1.54];
    return campAngles.map((ang, idx) => {
      const safe = findSafeDryLand(
        centerPos.x + Math.cos(ang) * 62,
        centerPos.z + Math.sin(ang) * 62,
        10,
      );
      return {
        id: `outskirt_gang_${idx}`,
        x: safe.x,
        y: safe.y,
        z: safe.z,
        phase: idx * 2.05,
      };
    });
  }, [centerPos.x, centerPos.z, findSafeDryLand]);

  const outlawMeta = useMemo<OutlawFigureMeta[]>(() => {
    return Array.from({ length: MAX_OUTLAW_FIGURES }, (_, i) => {
      const campIdx = Math.floor(i / OUTLAWS_PER_GANG);
      const localIdx = i % OUTLAWS_PER_GANG;
      const ang =
        (localIdx / OUTLAWS_PER_GANG) * Math.PI * 2 +
        hashSeed(i * 19 + 3) * 0.55;
      const dist = 2.1 + hashSeed(i * 23 + 7) * 1.3;
      const ox = Math.cos(ang) * dist;
      const oz = Math.sin(ang) * dist;
      return {
        campIdx,
        offsetX: ox,
        offsetZ: oz,
        facingYaw: Math.atan2(-ox, -oz),
        swaySpeed: 1.7 + hashSeed(i * 29 + 11) * 0.9,
        phase: hashSeed(i * 31 + 13) * Math.PI * 2,
        scale: 0.92 + hashSeed(i * 37 + 17) * 0.18,
      };
    });
  }, []);

  useFrame((state) => {
    const cloakMesh = cloakMeshRef.current;
    const hoodMesh = hoodMeshRef.current;
    const ringMesh = ringMeshRef.current;
    const beaconMesh = beaconMeshRef.current;
    if (!cloakMesh || !hoodMesh || !ringMesh || !beaconMesh) return;

    const t = prefersReducedMotion ? 0 : state.clock.elapsedTime;
    const pulseWave = 0.5 + 0.5 * Math.sin(t * 2.8);

    if (ringMatRef.current) {
      ringMatRef.current.opacity = 0.34 + pulseWave * 0.32;
    }

    for (let c = 0; c < MAX_OUTSKIRT_GANGS; c += 1) {
      if (c >= activeGangCount) {
        _scratchObj.position.set(0, -500, 0);
        _scratchObj.rotation.set(0, 0, 0);
        _scratchObj.scale.setScalar(0.0001);
        _scratchObj.updateMatrix();
        ringMesh.setMatrixAt(c, _scratchObj.matrix);
        beaconMesh.setMatrixAt(c, _scratchObj.matrix);
        continue;
      }

      const camp = camps[c];
      const campPulse = 0.92 + Math.sin(t * 2.9 + camp.phase) * 0.14;

      // Low red pulsing perimeter camp-marker ring
      _scratchObj.position.set(camp.x, camp.y + 0.24, camp.z);
      _scratchObj.rotation.set(-Math.PI / 2, 0, t * 0.35 + camp.phase);
      _scratchObj.scale.setScalar(campPulse);
      _scratchObj.updateMatrix();
      ringMesh.setMatrixAt(c, _scratchObj.matrix);

      // Low smoldering crimson camp marker core
      _scratchObj.position.set(camp.x, camp.y + 0.72, camp.z);
      _scratchObj.rotation.set(0, t * 1.4 + camp.phase, 0);
      _scratchObj.scale.set(
        0.78 * campPulse,
        1.05 * campPulse,
        0.78 * campPulse,
      );
      _scratchObj.updateMatrix();
      beaconMesh.setMatrixAt(c, _scratchObj.matrix);
    }

    for (let i = 0; i < MAX_OUTLAW_FIGURES; i += 1) {
      const m = outlawMeta[i];
      if (m.campIdx >= activeGangCount) {
        _scratchObj.position.set(0, -500, 0);
        _scratchObj.rotation.set(0, 0, 0);
        _scratchObj.scale.setScalar(0.0001);
        _scratchObj.updateMatrix();
        cloakMesh.setMatrixAt(i, _scratchObj.matrix);
        hoodMesh.setMatrixAt(i, _scratchObj.matrix);
        continue;
      }

      const camp = camps[m.campIdx];
      const sway = Math.sin(t * m.swaySpeed + m.phase) * 0.08;
      const bob = Math.abs(Math.sin(t * m.swaySpeed + m.phase)) * 0.08;
      const px = camp.x + m.offsetX;
      const py = camp.y;
      const pz = camp.z + m.offsetZ;
      const s = m.scale;

      // Shadowy hooded outlaw cloak
      _scratchObj.position.set(px, py + 0.78 * s + bob, pz);
      _scratchObj.rotation.set(0.08, m.facingYaw, sway);
      _scratchObj.scale.setScalar(s);
      _scratchObj.updateMatrix();
      cloakMesh.setMatrixAt(i, _scratchObj.matrix);

      // Outlaw cowl / head
      _scratchObj.position.set(px, py + 1.66 * s + bob, pz);
      _scratchObj.rotation.set(0, m.facingYaw, 0);
      _scratchObj.scale.setScalar(s);
      _scratchObj.updateMatrix();
      hoodMesh.setMatrixAt(i, _scratchObj.matrix);
    }

    ringMesh.instanceMatrix.needsUpdate = true;
    beaconMesh.instanceMatrix.needsUpdate = true;
    cloakMesh.instanceMatrix.needsUpdate = true;
    hoodMesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      {/* Shadowy outlaw cloaked silhouettes */}
      <instancedMesh
        ref={cloakMeshRef}
        args={[undefined, undefined, MAX_OUTLAW_FIGURES]}
        frustumCulled={false}
      >
        <coneGeometry args={[0.52, 1.58, 6]} />
        <meshStandardMaterial color="#18181b" roughness={0.92} metalness={0.12} />
      </instancedMesh>

      <instancedMesh
        ref={hoodMeshRef}
        args={[undefined, undefined, MAX_OUTLAW_FIGURES]}
        frustumCulled={false}
      >
        <sphereGeometry args={[0.28, 7, 6]} />
        <meshStandardMaterial color="#27272a" roughness={0.86} metalness={0.14} />
      </instancedMesh>

      {/* Low red pulsing camp-marker ground rings */}
      <instancedMesh
        ref={ringMeshRef}
        args={[undefined, undefined, MAX_OUTSKIRT_GANGS]}
        frustumCulled={false}
      >
        <ringGeometry args={[3.1, 4.15, 24]} />
        <meshBasicMaterial
          ref={ringMatRef}
          color="#ef4444"
          transparent
          opacity={0.48}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          side={THREE.DoubleSide}
        />
      </instancedMesh>

      {/* Low pulsing crimson outlaw campfire/marker core */}
      <instancedMesh
        ref={beaconMeshRef}
        args={[undefined, undefined, MAX_OUTSKIRT_GANGS]}
        frustumCulled={false}
      >
        <octahedronGeometry args={[0.68, 0]} />
        <meshBasicMaterial
          color="#dc2626"
          transparent
          opacity={0.88}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </instancedMesh>
    </group>
  );
};

const CitySecurityPerimeter3D: React.FC<{
  guardPatrolCount: number;
  watchtowerCount: number;
  activeGangCount: number;
  playerVillagePos: { x: number; z: number };
  findSafeDryLand: (
    targetX: number,
    targetZ: number,
    footprintRadius: number,
  ) => { x: number; y: number; z: number };
  prefersReducedMotion: boolean;
  isHighQuality: boolean;
}> = ({
  guardPatrolCount,
  watchtowerCount,
  activeGangCount,
  playerVillagePos,
  findSafeDryLand,
  prefersReducedMotion,
  isHighQuality,
}) => {
  const centerPos = useMemo(
    () => findSafeDryLand(playerVillagePos.x, playerVillagePos.z, 14),
    [findSafeDryLand, playerVillagePos.x, playerVillagePos.z],
  );

  if (guardPatrolCount <= 0 && watchtowerCount <= 0 && activeGangCount <= 0) {
    return null;
  }

  return (
    <group>
      {guardPatrolCount > 0 && (
        <PatrollingGuardsInstanced3D
          centerPos={centerPos}
          guardPatrolCount={guardPatrolCount}
          prefersReducedMotion={prefersReducedMotion}
        />
      )}
      {watchtowerCount > 0 && (
        <PerimeterWatchtowers3D
          centerPos={centerPos}
          watchtowerCount={watchtowerCount}
          findSafeDryLand={findSafeDryLand}
          prefersReducedMotion={prefersReducedMotion}
          isHighQuality={isHighQuality}
        />
      )}
      {activeGangCount > 0 && (
        <OutskirtGangsInstanced3D
          centerPos={centerPos}
          activeGangCount={activeGangCount}
          findSafeDryLand={findSafeDryLand}
          prefersReducedMotion={prefersReducedMotion}
        />
      )}
    </group>
  );
};

/* -------------------------------------------------------------------------- */
/* Single-Draw-Call Sensory Climate Precipitation (Zero-Allocation)           */
/* -------------------------------------------------------------------------- */

const SensoryClimatePrecipitation3D: React.FC<{
  sensoryStateRef?: React.MutableRefObject<MutableSensoryRenderState>;
  playerVillagePos: { x: number; z: number };
  findSafeDryLand: (
    targetX: number,
    targetZ: number,
    footprintRadius: number,
  ) => { x: number; y: number; z: number };
  prefersReducedMotion: boolean;
  isModalOverlayOpen?: boolean;
  thermalTier?: ThermalTier;
  effectiveMainHouseLevel?: number;
  dynamicWeatherStateRef?: React.MutableRefObject<MutableDynamicWeatherState>;
}> = ({
  sensoryStateRef,
  playerVillagePos,
  findSafeDryLand,
  prefersReducedMotion,
  isModalOverlayOpen = false,
  thermalTier = 'warm',
  effectiveMainHouseLevel = 2,
  dynamicWeatherStateRef,
}) => {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const centerPos = useMemo(
    () => findSafeDryLand(playerVillagePos.x, playerVillagePos.z, 14),
    [findSafeDryLand, playerVillagePos.x, playerVillagePos.z],
  );

  // Explicit Geometry & Material instances with guaranteed deterministic .dispose() on unmount
  const geometry = useMemo(() => new THREE.OctahedronGeometry(1, 0), []);
  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  // Pre-allocated flat typed arrays (zero per-frame allocations)
  const seeds = useMemo(() => {
    const n = SENSORY_PRECIP_MAX_INSTANCES_COOL;
    const angles = new Float32Array(n);
    const radii = new Float32Array(n);
    const heights = new Float32Array(n);
    const fallSpeeds = new Float32Array(n);
    const swayAmps = new Float32Array(n);
    const phases = new Float32Array(n);
    const baseScales = new Float32Array(n);
    for (let i = 0; i < n; i += 1) {
      angles[i] = (i / n) * Math.PI * 2 + hashSeed(i * 17 + 3) * 0.4;
      // Keep precipitation gently framed around/above the village without obscuring the core plaza
      radii[i] = 12 + hashSeed(i * 23 + 7) * 56;
      heights[i] = hashSeed(i * 29 + 11) * 34;
      fallSpeeds[i] = 0.78 + hashSeed(i * 31 + 13) * 0.56;
      swayAmps[i] = 0.8 + hashSeed(i * 37 + 17) * 1.9;
      phases[i] = hashSeed(i * 41 + 19) * Math.PI * 2;
      baseScales[i] = 0.16 + hashSeed(i * 43 + 23) * 0.14;
    }
    return { angles, radii, heights, fallSpeeds, swayAmps, phases, baseScales };
  }, []);

  useFrame((state) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const s = sensoryStateRef?.current;
    if (
      !s ||
      !s.precipActive ||
      s.precipType === 'none' ||
      s.precipParticleCount <= 0 ||
      prefersReducedMotion ||
      thermalTier === 'hot' ||
      isModalOverlayOpen ||
      effectiveMainHouseLevel <= 1 ||
      (Boolean(dynamicWeatherStateRef) && (s.precipType === 'rain' || s.precipType === 'snow'))
    ) {
      if (mesh.visible) mesh.visible = false;
      if (mesh.count !== 0) mesh.count = 0;
      return;
    }

    const activeCount = Math.min(
      SENSORY_PRECIP_MAX_INSTANCES_COOL,
      Math.max(0, s.precipParticleCount | 0),
    );
    if (activeCount === 0) {
      if (mesh.visible) mesh.visible = false;
      if (mesh.count !== 0) mesh.count = 0;
      return;
    }

    if (!mesh.visible) mesh.visible = true;
    if (mesh.count !== activeCount) mesh.count = activeCount;

    const kind = s.precipType;
    const intensity = s.precipIntensity;
    material.color.setRGB(s.precipColorR, s.precipColorG, s.precipColorB);
    material.opacity =
      kind === 'rain'
        ? Math.min(0.72, 0.25 + intensity * 0.45)
        : kind === 'ether'
          ? Math.min(0.78, 0.28 + intensity * 0.48)
          : Math.min(0.74, 0.24 + intensity * 0.48);

    const t = state.clock.elapsedTime;
    const spanY = 34;
    const cx = centerPos.x;
    const cy = centerPos.y;
    const cz = centerPos.z;
    const { angles, radii, heights, fallSpeeds, swayAmps, phases, baseScales } = seeds;

    for (let i = 0; i < activeCount; i += 1) {
      const ph = phases[i];
      const fs = fallSpeeds[i];
      const rad = radii[i];
      const baseAngle = angles[i];
      const swayAmp = swayAmps[i];
      const bs = baseScales[i];

      let localY: number;
      let driftX = 0;
      let driftZ = 0;

      if (kind === 'rain') {
        const fell = (t * (13.5 + intensity * 6.5) * fs + heights[i]) % spanY;
        localY = 2.4 + (spanY - fell);
        driftX = Math.sin(t * 0.3 + ph) * 0.35;
        driftZ = 0.4 * (spanY - localY) * 0.08;
        _scratchObj.rotation.set(0.08, 0, -0.14);
        _scratchObj.scale.set(0.085, 1.3 + intensity * 0.65, 0.085);
      } else if (kind === 'snow') {
        const fell = (t * (2.6 + intensity * 1.4) * fs + heights[i]) % spanY;
        localY = 2.2 + (spanY - fell);
        driftX = Math.sin(t * 0.85 + ph) * swayAmp;
        driftZ = Math.cos(t * 0.72 + ph) * swayAmp;
        _scratchObj.rotation.set(t * 0.55 + ph, t * 0.35, t * 0.4);
        const f = bs * (1.05 + intensity * 0.35);
        _scratchObj.scale.set(f, f * 0.65, f);
      } else if (kind === 'ash') {
        const fell = (t * (3.6 + intensity * 2.1) * fs + heights[i]) % spanY;
        localY = 2.2 + (spanY - fell);
        driftX = Math.sin(t * 1.3 + ph) * (swayAmp * 1.25);
        driftZ = Math.cos(t * 1.1 + ph) * (swayAmp * 1.1);
        _scratchObj.rotation.set(t * 1.1 + ph, t * 0.8, ph);
        const a = bs * (0.95 + intensity * 0.3);
        _scratchObj.scale.set(a, a * 0.55, a);
      } else {
        // 'ether' — gently rising luminous motes
        const rose = (t * (2.1 + intensity * 1.3) * fs + heights[i]) % spanY;
        localY = 2.6 + rose;
        driftX = Math.sin(t * 0.65 + ph) * swayAmp * 0.9;
        driftZ = Math.cos(t * 0.58 + ph) * swayAmp * 0.9;
        const pulse = 0.8 + Math.sin(t * 1.9 + ph) * 0.25;
        const e = bs * (0.85 + intensity * 0.35) * pulse;
        _scratchObj.rotation.set(t * 0.45, t * 0.65 + ph, t * 0.3);
        _scratchObj.scale.set(e * 0.75, e * 1.45, e * 0.75);
      }

      const theta = baseAngle + (kind === 'rain' ? 0 : t * 0.08 * (i % 2 === 0 ? 1 : -1));
      _scratchObj.position.set(
        cx + Math.cos(theta) * rad + driftX,
        cy + localY,
        cz + Math.sin(theta) * rad + driftZ,
      );
      _scratchObj.updateMatrix();
      mesh.setMatrixAt(i, _scratchObj.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, SENSORY_PRECIP_MAX_INSTANCES_COOL]}
      visible={false}
      frustumCulled={false}
    />
  );
};

/* -------------------------------------------------------------------------- */
/* Combined Wrapper Exported to Planet3D.tsx                                  */
/* -------------------------------------------------------------------------- */

export interface PlanetReactiveEffects3DProps {
  seedSkin: SeedSkin;
  reactiveProfile: ReactivePlanetProfile;
  cityPlacements: readonly ReactiveCityPlacement[];
  playerVillagePos: { x: number; z: number };
  findSafeDryLand: (
    targetX: number,
    targetZ: number,
    footprintRadius: number,
  ) => { x: number; y: number; z: number };
  prefersReducedMotion: boolean;
  isHighQuality: boolean;
  mainHouseLevel?: number;
  activeLawIds?: string[];
  season?: GameSeasonId;
  moralePct?: number;
  activeDecreeId?: CityPolicyDecreeId;
  guardPatrolCount?: number;
  watchtowerCount?: number;
  activeGangCount?: number;
  sensoryStateRef?: React.MutableRefObject<MutableSensoryRenderState>;
  isModalOverlayOpen?: boolean;
  thermalTier?: ThermalTier;
  dynamicWeatherStateRef?: React.MutableRefObject<MutableDynamicWeatherState>;
}

export const PlanetReactiveEffects3D: React.FC<PlanetReactiveEffects3DProps> = ({
  seedSkin,
  reactiveProfile,
  cityPlacements,
  playerVillagePos,
  findSafeDryLand,
  prefersReducedMotion,
  isHighQuality,
  mainHouseLevel = 2,
  activeLawIds,
  season = 'spring',
  moralePct = 70,
  activeDecreeId = 'balanced_tax',
  guardPatrolCount = 6,
  watchtowerCount = 2,
  activeGangCount = 0,
  sensoryStateRef,
  isModalOverlayOpen = false,
  thermalTier = 'warm',
  dynamicWeatherStateRef,
}) => {
  const safeMainHouseLevel =
    typeof mainHouseLevel === 'number' && Number.isFinite(mainHouseLevel)
      ? Math.max(1, Math.floor(mainHouseLevel))
      : 2;
  const isLv1CleanStart = safeMainHouseLevel <= 1;
  const safeGuardPatrolCount = isLv1CleanStart
    ? 0
    : clampSecurityCount(guardPatrolCount, 6, MAX_GUARD_PATROLS);
  const safeWatchtowerCount = isLv1CleanStart
    ? 0
    : clampSecurityCount(watchtowerCount, 2, MAX_WATCHTOWERS);
  const safeActiveGangCount = isLv1CleanStart
    ? 0
    : clampSecurityCount(activeGangCount, 0, MAX_OUTSKIRT_GANGS);

  const resolvedLawIds = useMemo<string[]>(() => {
    if (Array.isArray(activeLawIds)) {
      return activeLawIds;
    }
    const derived: string[] = [];
    if (reactiveProfile.magicIntensity >= 0.25) derived.push('cosmic_aether');
    if (reactiveProfile.natureIntensity >= 0.25) derived.push('nature_life');
    if (reactiveProfile.warIntensity >= 0.25) derived.push('fire_solar');
    if (reactiveProfile.techIntensity >= 0.25) derived.push('thunder_spark');
    return derived;
  }, [
    activeLawIds,
    reactiveProfile.magicIntensity,
    reactiveProfile.natureIntensity,
    reactiveProfile.warIntensity,
    reactiveProfile.techIntensity,
  ]);

  const lawProfile = useMemo(
    () => getActiveLawVisualProfile(resolvedLawIds),
    [resolvedLawIds],
  );

  const moraleVisual = useMemo(
    () =>
      computeCityMoraleVisualProfile({
        moralePct,
        activeDecreeId,
      }),
    [moralePct, activeDecreeId],
  );

  return (
    <group>
      <SeasonalWeatherAtmosphere3D
        season={season}
        playerVillagePos={playerVillagePos}
        findSafeDryLand={findSafeDryLand}
        prefersReducedMotion={prefersReducedMotion}
        isHighQuality={isHighQuality}
        hideParticlesAndRing={isLv1CleanStart}
        dynamicWeatherStateRef={dynamicWeatherStateRef}
      />
      {sensoryStateRef && !isLv1CleanStart && (
        <SensoryClimatePrecipitation3D
          sensoryStateRef={sensoryStateRef}
          playerVillagePos={playerVillagePos}
          findSafeDryLand={findSafeDryLand}
          prefersReducedMotion={prefersReducedMotion}
          isModalOverlayOpen={isModalOverlayOpen}
          thermalTier={thermalTier}
          effectiveMainHouseLevel={safeMainHouseLevel}
          dynamicWeatherStateRef={dynamicWeatherStateRef}
        />
      )}
      {!isLv1CleanStart && (
        <CityMoraleStreetFeedback3D
          moraleVisual={moraleVisual}
          playerVillagePos={playerVillagePos}
          findSafeDryLand={findSafeDryLand}
          prefersReducedMotion={prefersReducedMotion}
        />
      )}
      {!isLv1CleanStart && (
        <CitySecurityPerimeter3D
          guardPatrolCount={safeGuardPatrolCount}
          watchtowerCount={safeWatchtowerCount}
          activeGangCount={safeActiveGangCount}
          playerVillagePos={playerVillagePos}
          findSafeDryLand={findSafeDryLand}
          prefersReducedMotion={prefersReducedMotion}
          isHighQuality={isHighQuality}
        />
      )}
      {!isLv1CleanStart && (
        <ActiveLawSettlementAura3D
          lawProfile={lawProfile}
          playerVillagePos={playerVillagePos}
          findSafeDryLand={findSafeDryLand}
          prefersReducedMotion={prefersReducedMotion}
          isHighQuality={isHighQuality}
        />
      )}
      {!isLv1CleanStart && (
        <EnergyCrystalsSystem3D
          seedSkin={seedSkin}
          energyFactor={reactiveProfile.energyFactor}
          cityPlacements={cityPlacements}
          playerVillagePos={playerVillagePos}
          findSafeDryLand={findSafeDryLand}
          prefersReducedMotion={prefersReducedMotion}
          isHighQuality={isHighQuality}
        />
      )}
      {!isLv1CleanStart && (
        <TechStructuresSystem3D
          seedSkin={seedSkin}
          techIntensity={reactiveProfile.techIntensity}
          cityPlacements={cityPlacements}
          playerVillagePos={playerVillagePos}
          findSafeDryLand={findSafeDryLand}
          prefersReducedMotion={prefersReducedMotion}
          isHighQuality={isHighQuality}
        />
      )}
      {!isLv1CleanStart && (
        <WarCratersAndSmokeSystem3D
          warIntensity={reactiveProfile.warIntensity}
          findSafeDryLand={findSafeDryLand}
          prefersReducedMotion={prefersReducedMotion}
          isHighQuality={isHighQuality}
        />
      )}
      {!isLv1CleanStart && (
        <RunicPillarsSystem3D
          seedSkin={seedSkin}
          magicIntensity={reactiveProfile.magicIntensity}
          findSafeDryLand={findSafeDryLand}
          prefersReducedMotion={prefersReducedMotion}
          isHighQuality={isHighQuality}
        />
      )}
    </group>
  );
};
