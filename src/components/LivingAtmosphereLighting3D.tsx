import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingTerrainGrid } from '../utils/livingTerrainGridEngine';
import type { LivingSoilMoistureState } from '../utils/livingSoilMoistureEngine';
import {
  disposeLivingAtmosphereResources,
  LivingAtmosphereState,
  MAX_ATMOSPHERE_PARTICLES,
  MAX_TWILIGHT_FIREFLIES,
  stepLivingAtmosphere,
  writeAtmosphereWeatherParticleMatrices,
  writeTwilightFireflyMatrices,
} from '../utils/livingAtmosphereLightingEngine';
import {
  type LivingDayNightPaletteState,
  MAX_NIGHT_STARS,
  stepLivingDayNightPalette,
  writeNightStarMatrices,
} from '../utils/livingDayNightPaletteEngine';

export interface LivingAtmosphereLighting3DProps {
  grid: LivingTerrainGrid;
  atmosphere: LivingAtmosphereState;
  dayNight?: LivingDayNightPaletteState;
  moisture?: LivingSoilMoistureState;
  springImpactPos?: readonly [number, number, number];
  stepSimulation?: boolean;
  prefersReducedMotion?: boolean;
  enableShadows?: boolean;
  shadowMapSize?: number;
  particleMultiplier?: number;
  fireflyMultiplier?: number;
}

const REDUCED_MOTION_WRITE_OPTIONS = { prefersReducedMotion: true } as const;

const FIREFLY_TINT_PALETTE = [
  '#ffe58f',
  '#ffd166',
  '#fff2b2',
  '#ffb703',
  '#e9ff70',
] as const;

function pushColoredTriangle(
  positions: number[],
  colors: number[],
  ax: number,
  ay: number,
  az: number,
  ar: number,
  ag: number,
  ab: number,
  bx: number,
  by: number,
  bz: number,
  br: number,
  bg: number,
  bb: number,
  cx: number,
  cy: number,
  cz: number,
  cr: number,
  cg: number,
  cb: number,
): void {
  positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  colors.push(ar, ag, ab, br, bg, bb, cr, cg, cb);
}

/**
 * Builds a low-poly 6-pointed faceted crystal / pollen mote BufferGeometry
 * with radial vertex color shading (bright core -> soft translucent edge tint).
 */
export function createAtmosphereCrystalGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const sides = 6;
  const outerRadius = 1.0;
  const innerRadius = 0.42;
  const halfHeight = 0.36;

  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const aMid = ((i + 0.5) / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;

    const x0 = Math.cos(a0) * outerRadius;
    const z0 = Math.sin(a0) * outerRadius;
    const xm = Math.cos(aMid) * innerRadius;
    const zm = Math.sin(aMid) * innerRadius;
    const x1 = Math.cos(a1) * outerRadius;
    const z1 = Math.sin(a1) * outerRadius;

    // Upper star facets
    pushColoredTriangle(
      positions,
      colors,
      0, halfHeight, 0, 1.0, 1.0, 1.0,
      x0, 0, z0, 0.84, 0.92, 1.0,
      xm, 0, zm, 0.94, 0.97, 1.0,
    );
    pushColoredTriangle(
      positions,
      colors,
      0, halfHeight, 0, 1.0, 1.0, 1.0,
      xm, 0, zm, 0.94, 0.97, 1.0,
      x1, 0, z1, 0.84, 0.92, 1.0,
    );

    // Lower star facets
    pushColoredTriangle(
      positions,
      colors,
      0, -halfHeight, 0, 0.78, 0.88, 0.98,
      xm, 0, zm, 0.9, 0.95, 1.0,
      x0, 0, z0, 0.82, 0.9, 1.0,
    );
    pushColoredTriangle(
      positions,
      colors,
      0, -halfHeight, 0, 0.78, 0.88, 0.98,
      x1, 0, z1, 0.82, 0.9, 1.0,
      xm, 0, zm, 0.9, 0.95, 1.0,
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Builds a low-poly faceted diamond lantern geometry for twilight fireflies.
 */
export function createFireflyLanternGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const sides = 5;
  const r = 0.65;
  const topY = 0.95;
  const botY = -0.85;

  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const x0 = Math.cos(a0) * r;
    const z0 = Math.sin(a0) * r;
    const x1 = Math.cos(a1) * r;
    const z1 = Math.sin(a1) * r;

    pushColoredTriangle(
      positions,
      colors,
      0, topY, 0, 1.0, 1.0, 0.92,
      x0, 0.08, z0, 1.0, 0.88, 0.45,
      x1, 0.08, z1, 1.0, 0.88, 0.45,
    );
    pushColoredTriangle(
      positions,
      colors,
      0, botY, 0, 0.96, 0.65, 0.2,
      x1, 0.08, z1, 1.0, 0.88, 0.45,
      x0, 0.08, z0, 1.0, 0.88, 0.45,
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Builds a low-poly icosahedral celestial orb for sun / harvest sunset / frost moon.
 */
export function createCelestialOrbGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(1.0, 1);
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Builds a lightweight faceted octahedron star geometry for the 24-hour night sky dome.
 */
export function createNightStarGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.OctahedronGeometry(1.0, 0);
  geometry.computeBoundingSphere();
  return geometry;
}

export const LivingAtmosphereLighting3D: React.FC<LivingAtmosphereLighting3DProps> = ({
  grid,
  atmosphere,
  dayNight,
  moisture,
  springImpactPos = [6.9, 2.5, -0.5],
  stepSimulation = false,
  prefersReducedMotion = false,
  enableShadows = true,
  shadowMapSize = 1024,
  particleMultiplier = 1.0,
  fireflyMultiplier = 1.0,
}) => {
  const { scene, camera } = useThree();
  const particleMultiplierRef = useRef(particleMultiplier);
  const fireflyMultiplierRef = useRef(fireflyMultiplier);
  particleMultiplierRef.current = particleMultiplier;
  fireflyMultiplierRef.current = fireflyMultiplier;
  const safeShadowSize = Number.isFinite(shadowMapSize)
    ? Math.max(512, Math.min(2048, Math.round(shadowMapSize)))
    : 1024;

  const ambientLightRef = useRef<THREE.AmbientLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const springLightRef = useRef<THREE.PointLight | null>(null);

  const celestialGroupRef = useRef<THREE.Group | null>(null);
  const celestialOrbRef = useRef<THREE.Mesh | null>(null);
  const celestialHaloRef = useRef<THREE.Mesh | null>(null);
  const celestialOuterRingRef = useRef<THREE.Mesh | null>(null);
  const weatherMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const fireflyMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const starMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const prevWeatherCountRef = useRef(0);
  const prevFireflyCountRef = useRef(0);
  const prevStarCountRef = useRef(0);

  // Pre-allocated scene background & fog instances mutated in-place (zero GC)
  const managedBackground = useMemo(
    () =>
      new THREE.Color(
        atmosphere.skyRgb[0],
        atmosphere.skyRgb[1],
        atmosphere.skyRgb[2],
      ),
    [],
  );
  const managedFog = useMemo(
    () =>
      new THREE.Fog(
        new THREE.Color(
          atmosphere.fogRgb[0],
          atmosphere.fogRgb[1],
          atmosphere.fogRgb[2],
        ),
        atmosphere.fogNear,
        atmosphere.fogFar,
      ),
    [],
  );

  // Pre-allocated geometries & materials (deterministically disposed on unmount)
  const celestialOrbGeo = useMemo(() => createCelestialOrbGeometry(), []);
  const celestialHaloGeo = useMemo(() => new THREE.CircleGeometry(1.75, 24), []);
  const celestialRingGeo = useMemo(() => new THREE.RingGeometry(1.38, 1.56, 24), []);
  const weatherCrystalGeo = useMemo(() => createAtmosphereCrystalGeometry(), []);
  const fireflyLanternGeo = useMemo(() => createFireflyLanternGeometry(), []);
  const nightStarGeo = useMemo(() => createNightStarGeometry(), []);

  const celestialOrbMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#fff0b8',
        toneMapped: false,
      }),
    [],
  );

  const celestialHaloMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffd984',
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    [],
  );

  const celestialRingMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffe8a8',
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    [],
  );

  const weatherMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        vertexColors: true,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );

  const fireflyMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );

  const nightStarMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#e2eeff',
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );

  // Attach managed background & fog once without replacing scene objects per frame
  useEffect(() => {
    const prevBg = scene.background;
    const prevFog = scene.fog;
    scene.background = managedBackground;
    scene.fog = managedFog;
    return () => {
      if (scene.background === managedBackground) {
        scene.background = prevBg;
      }
      if (scene.fog === managedFog) {
        scene.fog = prevFog;
      }
    };
  }, [scene, managedBackground, managedFog]);

  // Seed deterministic per-instance colors on fireflies once
  useEffect(() => {
    const fireflies = fireflyMeshRef.current;
    if (!fireflies) return;
    const tint = new THREE.Color();
    for (let i = 0; i < MAX_TWILIGHT_FIREFLIES; i += 1) {
      tint.set(FIREFLY_TINT_PALETTE[i % FIREFLY_TINT_PALETTE.length]);
      fireflies.setColorAt(i, tint);
    }
    if (fireflies.instanceColor) {
      fireflies.instanceColor.needsUpdate = true;
    }
  }, []);

  // Deterministic Three.js disposal of every geometry and material on unmount
  useEffect(
    () => () => {
      disposeLivingAtmosphereResources(
        celestialOrbGeo,
        celestialHaloGeo,
        celestialRingGeo,
        weatherCrystalGeo,
        fireflyLanternGeo,
        nightStarGeo,
        celestialOrbMat,
        celestialHaloMat,
        celestialRingMat,
        weatherMat,
        fireflyMat,
        nightStarMat,
      );
    },
    [
      celestialOrbGeo,
      celestialHaloGeo,
      celestialRingGeo,
      weatherCrystalGeo,
      fireflyLanternGeo,
      nightStarGeo,
      celestialOrbMat,
      celestialHaloMat,
      celestialRingMat,
      weatherMat,
      fireflyMat,
      nightStarMat,
    ],
  );

  // Reusable step options objects (zero allocation in useFrame)
  const stepOptionsRef = useRef({
    prefersReducedMotion,
    moisture: moisture ?? null,
  });
  stepOptionsRef.current.prefersReducedMotion = prefersReducedMotion;
  stepOptionsRef.current.moisture = moisture ?? null;

  const dayNightOptionsRef = useRef({
    prefersReducedMotion,
    atmosphere,
  });
  dayNightOptionsRef.current.prefersReducedMotion = prefersReducedMotion;
  dayNightOptionsRef.current.atmosphere = atmosphere;

  useFrame((_, delta) => {
    if (stepSimulation) {
      if (dayNight) {
        stepLivingDayNightPalette(grid, dayNight, delta, dayNightOptionsRef.current);
      }
      stepLivingAtmosphere(grid, atmosphere, delta, stepOptionsRef.current);
    }

    // 1. Update scene background & fog in-place (zero GC)
    managedBackground.setRGB(
      atmosphere.skyRgb[0],
      atmosphere.skyRgb[1],
      atmosphere.skyRgb[2],
    );
    managedFog.color.setRGB(
      atmosphere.fogRgb[0],
      atmosphere.fogRgb[1],
      atmosphere.fogRgb[2],
    );
    managedFog.near = atmosphere.fogNear;
    managedFog.far = atmosphere.fogFar;

    // 2. Update 3-point lighting rig in-place
    const ambient = ambientLightRef.current;
    if (ambient) {
      ambient.intensity = atmosphere.ambientIntensity;
    }

    const hemi = hemiLightRef.current;
    if (hemi) {
      hemi.color.setRGB(
        atmosphere.hemiSkyRgb[0],
        atmosphere.hemiSkyRgb[1],
        atmosphere.hemiSkyRgb[2],
      );
      hemi.groundColor.setRGB(
        atmosphere.hemiGroundRgb[0],
        atmosphere.hemiGroundRgb[1],
        atmosphere.hemiGroundRgb[2],
      );
      hemi.intensity = atmosphere.hemiIntensity;
    }

    const key = keyLightRef.current;
    if (key) {
      key.color.setRGB(
        atmosphere.keyLightRgb[0],
        atmosphere.keyLightRgb[1],
        atmosphere.keyLightRgb[2],
      );
      key.intensity = atmosphere.keyLightIntensity;
      key.position.set(
        atmosphere.keyLightPosX,
        atmosphere.keyLightPosY,
        atmosphere.keyLightPosZ,
      );
    }

    const rim = rimLightRef.current;
    if (rim) {
      if (dayNight) {
        const pal = dayNight.palette;
        rim.color.setRGB(pal.rimLightRgb[0], pal.rimLightRgb[1], pal.rimLightRgb[2]);
        rim.intensity = pal.rimLightIntensity;
        rim.position.set(pal.rimLightPos[0], pal.rimLightPos[1], pal.rimLightPos[2]);
      } else {
        rim.intensity = 0.28;
      }
    }

    const springLight = springLightRef.current;
    if (springLight) {
      springLight.color.setRGB(
        atmosphere.springGlowRgb[0],
        atmosphere.springGlowRgb[1],
        atmosphere.springGlowRgb[2],
      );
      springLight.intensity = Math.min(
        1.4,
        Math.max(0, Number.isFinite(atmosphere.springGlowIntensity) ? atmosphere.springGlowIntensity : 0),
      );
    }

    // 3. Update celestial sun/moon orb & billboarded corona rings
    const celestial = celestialGroupRef.current;
    if (celestial) {
      celestial.position.set(
        atmosphere.celestialPosX,
        atmosphere.celestialPosY,
        atmosphere.celestialPosZ,
      );
      celestial.scale.setScalar(atmosphere.celestialScale);
    }
    const orb = celestialOrbRef.current;
    if (orb && !prefersReducedMotion) {
      orb.rotation.y = atmosphere.elapsedSimTime * 0.16;
    }
    celestialOrbMat.color.setRGB(
      atmosphere.celestialRgb[0],
      atmosphere.celestialRgb[1],
      atmosphere.celestialRgb[2],
    );
    celestialHaloMat.color.setRGB(
      atmosphere.celestialHaloRgb[0],
      atmosphere.celestialHaloRgb[1],
      atmosphere.celestialHaloRgb[2],
    );
    celestialRingMat.color.setRGB(
      atmosphere.celestialHaloRgb[0],
      atmosphere.celestialHaloRgb[1],
      atmosphere.celestialHaloRgb[2],
    );
    const halo = celestialHaloRef.current;
    if (halo) {
      halo.quaternion.copy(camera.quaternion);
    }
    const ring = celestialOuterRingRef.current;
    if (ring) {
      ring.quaternion.copy(camera.quaternion);
    }

    // 4. Update instanced weather particles (snowflakes / sunset motes / pollen)
    const weatherMesh = weatherMeshRef.current;
    if (weatherMesh) {
      weatherMat.color.setRGB(
        atmosphere.particleRgb[0],
        atmosphere.particleRgb[1],
        atmosphere.particleRgb[2],
      );
      const strength = Math.max(atmosphere.snowIntensity01, atmosphere.moteIntensity01);
      weatherMat.opacity = 0.25 + strength * 0.65;
      const nextWeatherCount = writeAtmosphereWeatherParticleMatrices(
        atmosphere,
        weatherMesh.instanceMatrix.array as Float32Array,
        prefersReducedMotion ? REDUCED_MOTION_WRITE_OPTIONS : undefined,
      );
      const rawParticleMul = particleMultiplierRef.current;
      const safeParticleMul =
        typeof rawParticleMul === 'number' && Number.isFinite(rawParticleMul) && rawParticleMul > 0
          ? Math.min(1.0, rawParticleMul)
          : 1.0;
      const rawFireflyMul = fireflyMultiplierRef.current;
      const safeFireflyMul =
        typeof rawFireflyMul === 'number' && Number.isFinite(rawFireflyMul) && rawFireflyMul > 0
          ? Math.min(1.0, rawFireflyMul)
          : 1.0;

      const targetWeatherCount = Math.min(
        nextWeatherCount,
        Math.max(0, Math.round(nextWeatherCount * safeParticleMul)),
      );
      weatherMesh.count = targetWeatherCount;
      if (targetWeatherCount > 0 || prevWeatherCountRef.current > 0) {
        weatherMesh.instanceMatrix.needsUpdate = true;
        prevWeatherCountRef.current = targetWeatherCount;
      }
    }

    // 5. Update instanced twilight fireflies
    const fireflyMesh = fireflyMeshRef.current;
    if (fireflyMesh) {
      fireflyMat.opacity = 0.2 + atmosphere.fireflyGlow01 * 0.78;
      const nextFireflyCount = writeTwilightFireflyMatrices(
        atmosphere,
        fireflyMesh.instanceMatrix.array as Float32Array,
        prefersReducedMotion ? REDUCED_MOTION_WRITE_OPTIONS : undefined,
      );
      const rawFireflyMul = fireflyMultiplierRef.current;
      const safeFireflyMul =
        typeof rawFireflyMul === 'number' && Number.isFinite(rawFireflyMul) && rawFireflyMul > 0
          ? Math.min(1.0, rawFireflyMul)
          : 1.0;

      const targetFireflyCount = Math.min(
        nextFireflyCount,
        Math.max(0, Math.round(nextFireflyCount * safeFireflyMul)),
      );
      fireflyMesh.count = targetFireflyCount;
      if (targetFireflyCount > 0 || prevFireflyCountRef.current > 0) {
        fireflyMesh.instanceMatrix.needsUpdate = true;
        prevFireflyCountRef.current = targetFireflyCount;
      }
    }

    // 6. Update instanced night stars (twilight & deep blue night)
    const starMesh = starMeshRef.current;
    if (starMesh) {
      let nextStarCount = 0;
      if (dayNight && dayNight.palette.starVisibility01 > 0.03) {
        nightStarMat.opacity = 0.22 + dayNight.palette.starVisibility01 * 0.72;
        nextStarCount = writeNightStarMatrices(
          dayNight,
          starMesh.instanceMatrix.array as Float32Array,
          prefersReducedMotion ? REDUCED_MOTION_WRITE_OPTIONS : undefined,
        );
      }
      const rawParticleMul = particleMultiplierRef.current;
      const safeParticleMul =
        typeof rawParticleMul === 'number' && Number.isFinite(rawParticleMul) && rawParticleMul > 0
          ? Math.min(1.0, rawParticleMul)
          : 1.0;
      const targetStarCount = Math.min(
        nextStarCount,
        Math.max(0, Math.round(nextStarCount * safeParticleMul)),
      );
      starMesh.count = targetStarCount;
      if (targetStarCount > 0 || prevStarCountRef.current > 0) {
        starMesh.instanceMatrix.needsUpdate = true;
        prevStarCountRef.current = targetStarCount;
      }
    }
  });

  return (
    <group name="living_atmosphere_lighting_3d">
      <ambientLight ref={ambientLightRef} intensity={atmosphere.ambientIntensity} />
      <hemisphereLight
        ref={hemiLightRef}
        args={['#c8e8ed', '#29392f', atmosphere.hemiIntensity]}
      />
      <directionalLight
        ref={keyLightRef}
        position={[
          atmosphere.keyLightPosX,
          atmosphere.keyLightPosY,
          atmosphere.keyLightPosZ,
        ]}
        intensity={atmosphere.keyLightIntensity}
        color="#fff3d8"
        castShadow={enableShadows}
        shadow-mapSize-width={safeShadowSize}
        shadow-mapSize-height={safeShadowSize}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />
      <directionalLight
        ref={rimLightRef}
        position={[15, 7, 11]}
        intensity={dayNight ? dayNight.palette.rimLightIntensity : 0.28}
        color="#f57ca8"
      />
      <pointLight
        ref={springLightRef}
        position={[springImpactPos[0], springImpactPos[1], springImpactPos[2]]}
        intensity={Math.min(1.4, Math.max(0, atmosphere.springGlowIntensity))}
        distance={8}
        decay={2}
        color="#7ad6e8"
      />

      <group
        ref={celestialGroupRef}
        position={[
          atmosphere.celestialPosX,
          atmosphere.celestialPosY,
          atmosphere.celestialPosZ,
        ]}
      >
        <mesh ref={celestialOrbRef} geometry={celestialOrbGeo} material={celestialOrbMat} />
        <mesh
          ref={celestialHaloRef}
          geometry={celestialHaloGeo}
          material={celestialHaloMat}
          renderOrder={1}
        />
        <mesh
          ref={celestialOuterRingRef}
          geometry={celestialRingGeo}
          material={celestialRingMat}
          renderOrder={1}
        />
      </group>

      <instancedMesh
        ref={weatherMeshRef}
        args={[weatherCrystalGeo, weatherMat, MAX_ATMOSPHERE_PARTICLES]}
        frustumCulled={false}
        renderOrder={4}
      />

      <instancedMesh
        ref={fireflyMeshRef}
        args={[fireflyLanternGeo, fireflyMat, MAX_TWILIGHT_FIREFLIES]}
        frustumCulled={false}
        renderOrder={5}
      />

      <instancedMesh
        ref={starMeshRef}
        args={[nightStarGeo, nightStarMat, MAX_NIGHT_STARS]}
        frustumCulled={false}
        renderOrder={2}
      />
    </group>
  );
};

export default LivingAtmosphereLighting3D;
