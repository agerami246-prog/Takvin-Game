/**
 * Takvin: Architect of Planets — Visual Upgrade Level 3
 * Coastal Buoyant Fishing Boats (`InstancedMesh` — strictly +1 Draw Call).
 *
 * - Assembles a multi-part composite Low-Poly boat (hull, keel, bench, mast, sail, bow tip)
 *   into a single vertex-colored BufferGeometry via `mergeGeometries`.
 * - Drives each boat's real-time heave (`y`), `pitch`, and `roll` directly from the shared
 *   CPU Gerstner evaluator (`computeBuoyancyPoseInPlace`), matching the ocean vertex shader 1:1.
 * - Zero per-frame allocations inside `useFrame`.
 * - Strictly disabled at `Lv.1`, Hell mode, orbital view, and frozen in `prefersReducedMotion`
 *   and `isModalOverlayOpen`.
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GraphicsQuality } from '../utils/graphicsProfile';
import type { MutableDynamicWeatherState } from '../utils/dynamicWeatherStateEngine';
import {
  computeBuoyancyPoseInPlace,
  createBuoyancyPoseOut,
  resolveGerstnerWaveCount,
  type BuoyancyPoseOut,
} from '../utils/waterBuoyancyAndWetnessEngine';
import {
  disposeLivingWindMaterial,
  patchClothAndSssIntoMaterial,
  type ClothSssUniformRefs,
} from '../utils/livingWindShader';
import { resolveLivingPhysicsQualityConfig } from '../utils/livingPhysicsAndIkEngine';

export interface CoastalBuoyantBoats3DProps {
  readonly planetId: string;
  readonly waterLevel: number;
  readonly getGroundY: (x: number, z: number) => number;
  readonly anchorX: number;
  readonly anchorZ: number;
  readonly mainHouseLevel: number;
  readonly graphicsQuality: GraphicsQuality;
  readonly isLowSafeMode?: boolean;
  readonly thermalTier?: string | null;
  readonly prefersReducedMotion: boolean;
  readonly isModalOverlayOpen: boolean;
  readonly isHellModeActive: boolean;
  readonly dynamicWeatherStateRef?: React.MutableRefObject<MutableDynamicWeatherState>;
}

interface BoatPlacement {
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
  readonly scale: number;
}

const _boatObj = new THREE.Object3D();
const _boatPoseScratch: BuoyancyPoseOut = createBuoyancyPoseOut();
const _boatBuoyancyOpts = {
  headingRad: 0,
  waveCount: 4,
  reducedMotion: false,
};

function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function nextRand(stateRef: { s: number }): number {
  stateRef.s = (Math.imul(stateRef.s, 1664525) + 1013904223) >>> 0;
  return stateRef.s / 4294967296;
}

function bakeColorGeometry(
  raw: THREE.BufferGeometry,
  hex: string,
): THREE.BufferGeometry {
  const geo = raw.index ? raw.toNonIndexed() : raw.clone();
  raw.dispose();
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  const attrNames = Object.keys(geo.attributes);
  for (let i = 0; i < attrNames.length; i += 1) {
    const name = attrNames[i];
    if (name !== 'position' && name !== 'normal') {
      geo.deleteAttribute(name);
    }
  }
  const pos = geo.getAttribute('position');
  const col = new THREE.Color(hex);
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    const idx = i * 3;
    colors[idx] = col.r;
    colors[idx + 1] = col.g;
    colors[idx + 2] = col.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function buildCompositeBoatGeometry(): THREE.BufferGeometry {
  // Primary silhouette: timber hull + tapered bow
  const hull = new THREE.BoxGeometry(2.2, 0.72, 4.6);
  hull.translate(0, 0.14, 0);

  const bow = new THREE.ConeGeometry(1.18, 1.85, 4);
  bow.rotateY(Math.PI * 0.25);
  bow.rotateX(Math.PI * 0.5);
  bow.scale(0.95, 0.52, 1.0);
  bow.translate(0, 0.22, 3.1);

  const keel = new THREE.BoxGeometry(0.36, 0.38, 3.8);
  keel.translate(0, -0.26, -0.1);

  // Secondary read: thwart bench + stern rim
  const bench = new THREE.BoxGeometry(1.88, 0.16, 0.75);
  bench.translate(0, 0.52, -0.35);

  const sternCabin = new THREE.BoxGeometry(1.62, 0.42, 1.15);
  sternCabin.translate(0, 0.68, -1.55);

  // Accent detail: mast + billowing triangular lateen sail + bow brass lamp
  const mast = new THREE.CylinderGeometry(0.11, 0.14, 3.6, 5);
  mast.translate(0, 2.05, 0.35);

  const sail = new THREE.ConeGeometry(1.65, 2.65, 3);
  sail.rotateZ(-Math.PI * 0.08);
  sail.scale(0.14, 1.0, 0.92);
  sail.translate(0.12, 2.35, -0.18);

  const lantern = new THREE.OctahedronGeometry(0.24, 0);
  lantern.translate(0, 0.74, 3.45);

  const parts = [
    bakeColorGeometry(hull, '#6d4023'),
    bakeColorGeometry(bow, '#5a321a'),
    bakeColorGeometry(keel, '#3a2011'),
    bakeColorGeometry(bench, '#9c6639'),
    bakeColorGeometry(sternCabin, '#824d27'),
    bakeColorGeometry(mast, '#4a2b17'),
    bakeColorGeometry(sail, '#f2eadc'),
    bakeColorGeometry(lantern, '#fbbf24'),
  ];

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i += 1) {
    parts[i].dispose();
  }
  if (!merged) {
    return new THREE.BoxGeometry(2.0, 0.8, 4.2);
  }
  merged.computeBoundingSphere();
  return merged;
}

export const CoastalBuoyantBoats3D: React.FC<CoastalBuoyantBoats3DProps> = React.memo(
  ({
    planetId,
    waterLevel,
    getGroundY,
    anchorX,
    anchorZ,
    mainHouseLevel,
    graphicsQuality,
    isLowSafeMode = false,
    thermalTier = null,
    prefersReducedMotion,
    isModalOverlayOpen,
    isHellModeActive,
    dynamicWeatherStateRef,
  }) => {
    const meshRef = useRef<THREE.InstancedMesh | null>(null);
    const waveCount = resolveGerstnerWaveCount(graphicsQuality, isLowSafeMode, thermalTier);
    const boatCap =
      isHellModeActive || mainHouseLevel < 2
        ? 0
        : isLowSafeMode || graphicsQuality === 'low'
          ? 2
          : graphicsQuality === 'medium'
            ? 4
            : 6;

    const placements = useMemo<readonly BoatPlacement[]>(() => {
      if (boatCap <= 0) return [];
      const rng = { s: hashSeed(`${planetId}_coastal_boats_v1`) };
      const list: BoatPlacement[] = [];

      // Deterministic ring search for deep open coastal water well clear of dry shore & river mouths
      for (let radius = 140; radius <= 760 && list.length < boatCap; radius += 48) {
        const samples = 16;
        for (let k = 0; k < samples && list.length < boatCap; k += 1) {
          const angle = (k / samples) * Math.PI * 2 + nextRand(rng) * 0.25;
          const cx = anchorX + Math.cos(angle) * radius;
          const cz = anchorZ + Math.sin(angle) * radius;
          if (Math.abs(cx) > 960 || Math.abs(cz) > 960) continue;

          const bedY = getGroundY(cx, cz);
          if (!Number.isFinite(bedY) || bedY > waterLevel - 4.8) continue;

          // Keep clean spacing between neighboring boats
          let tooClose = false;
          for (let j = 0; j < list.length; j += 1) {
            const dx = cx - list[j].x;
            const dz = cz - list[j].z;
            if (dx * dx + dz * dz < 68 * 68) {
              tooClose = true;
              break;
            }
          }
          if (tooClose) continue;

          list.push({
            x: cx,
            z: cz,
            headingRad: nextRand(rng) * Math.PI * 2,
            scale: 1.45 + nextRand(rng) * 0.55,
          });
        }
      }
      return list;
    }, [anchorX, anchorZ, boatCap, getGroundY, planetId, waterLevel]);

    const boatGeometry = useMemo<THREE.BufferGeometry | null>(() => {
      if (placements.length === 0) return null;
      return buildCompositeBoatGeometry();
    }, [placements.length]);

    const physicsCfg = resolveLivingPhysicsQualityConfig(
      graphicsQuality,
      isLowSafeMode,
      thermalTier,
      prefersReducedMotion,
    );

    const clothRefsRef = useRef<ClothSssUniformRefs | null>(null);

    const boatMaterial = useMemo<THREE.MeshStandardMaterial | null>(() => {
      if (placements.length === 0) return null;
      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.72,
        metalness: 0.08,
        flatShading: true,
      });
      // Mask strictly the cream lateen sail (y > 1.05 & bright vertex color lum > 0.55)
      // so the wooden hull, mast, and cabin remain completely rigid (+0 Draw Calls).
      clothRefsRef.current = patchClothAndSssIntoMaterial(mat, {
        enabled: physicsCfg.enableCloth,
        pinAxis: 'y',
        pinStart: 1.05,
        pinEnd: 3.65,
        amplitude: 0.22,
        twoFrequency: physicsCfg.clothTwoFrequency,
        enableSss: physicsCfg.enableSss,
        sssStrength: physicsCfg.sssFullSunDir ? 0.42 : 0.24,
        sssColorHex: '#ffefc7',
        minLocalY: 1.05,
        minColorLuminance: 0.55,
      });
      return mat;
    }, [
      placements.length,
      physicsCfg.enableCloth,
      physicsCfg.clothTwoFrequency,
      physicsCfg.enableSss,
      physicsCfg.sssFullSunDir,
    ]);

    useEffect(() => {
      return () => {
        clothRefsRef.current = null;
        boatGeometry?.dispose();
        disposeLivingWindMaterial(boatMaterial);
      };
    }, [boatGeometry, boatMaterial]);

    // Apply initial flat seated matrices immediately on mount/update so boats are never at origin
    useEffect(() => {
      const mesh = meshRef.current;
      if (!mesh || placements.length === 0) return;
      for (let i = 0; i < placements.length; i += 1) {
        const b = placements[i];
        _boatObj.position.set(b.x, waterLevel, b.z);
        _boatObj.rotation.set(0, b.headingRad, 0);
        _boatObj.scale.set(b.scale, b.scale, b.scale);
        _boatObj.updateMatrix();
        mesh.setMatrixAt(i, _boatObj.matrix);
      }
      mesh.count = placements.length;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }, [placements, waterLevel]);

    useFrame((state) => {
      const mesh = meshRef.current;
      if (!mesh || placements.length === 0 || isModalOverlayOpen) return;

      const t = prefersReducedMotion ? 0 : state.clock.elapsedTime;
      const dw = dynamicWeatherStateRef?.current;
      const stormIntensity = dw ? Math.min(1, Math.max(dw.stormWeight, dw.rainWeight * 0.45)) : 0;

      const clothRefs = clothRefsRef.current;
      if (clothRefs) {
        clothRefs.uClothTime.value = t;
        clothRefs.uClothStrength.value = prefersReducedMotion
          ? 0
          : 0.65 + stormIntensity * 0.95;
      }

      _boatBuoyancyOpts.waveCount = waveCount;
      _boatBuoyancyOpts.reducedMotion = prefersReducedMotion;

      for (let i = 0; i < placements.length; i += 1) {
        const b = placements[i];
        _boatBuoyancyOpts.headingRad = b.headingRad;
        computeBuoyancyPoseInPlace(
          b.x,
          b.z,
          waterLevel,
          t,
          stormIntensity,
          2.35 * b.scale,
          1.12 * b.scale,
          _boatPoseScratch,
          _boatBuoyancyOpts,
        );
        _boatObj.position.set(b.x, _boatPoseScratch.y, b.z);
        _boatObj.rotation.order = 'YXZ';
        _boatObj.rotation.set(_boatPoseScratch.pitch, b.headingRad, _boatPoseScratch.roll);
        _boatObj.scale.set(b.scale, b.scale, b.scale);
        _boatObj.updateMatrix();
        mesh.setMatrixAt(i, _boatObj.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    });

    if (!boatGeometry || !boatMaterial || placements.length === 0) {
      return null;
    }

    return (
      <instancedMesh
        ref={meshRef}
        name="coastal_buoyant_boats_instanced"
        args={[boatGeometry, boatMaterial, placements.length]}
        castShadow={false}
        receiveShadow={false}
        frustumCulled={false}
      />
    );
  },
);

CoastalBuoyantBoats3D.displayName = 'CoastalBuoyantBoats3D';

export default CoastalBuoyantBoats3D;
