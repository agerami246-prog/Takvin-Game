import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  NATIVE_ARCH_STYLE_PALETTES,
  createAtmosphereLightingScratch,
  evaluateAtmosphereLightingInPlace,
  evaluateNightSunsetSnowAtmosphere,
  type ArchitecturalStylePalette,
  type AtmosphereLightingScratch,
} from '../utils/architecturalStyleAtmosphereEngine';

export interface NightWindowAnchor {
  x: number;
  y: number;
  z: number;
  rotationY?: number;
  scale?: number;
}

export interface NightWindowAndAtmosphereLayer3DProps {
  /** Local or world origin for the capital atmosphere layer */
  origin?: [number, number, number];
  /** Uniform scale multiplier (defaults to 1) */
  scale?: number;
  /** Resolved architectural style palette controlling warm window glow & accent hues */
  palette?: ArchitecturalStylePalette;
  /** Normalized time-of-day [0..1] (0 = midnight, 0.5 = noon, 0.75 = sunset). Ignored if `timeOfDayRef` is supplied. */
  timeOfDay01?: number;
  /** Optional continuous 24h ref (`0..24`) updated in parent `useFrame` for zero-re-render smooth transitions */
  timeOfDayRef?: React.MutableRefObject<number>;
  /** Current world season ('spring' | 'summer' | 'autumn' | 'winter') */
  season?: 'spring' | 'summer' | 'autumn' | 'winter' | string;
  /** Optional building anchors where warm nighttime windows should be placed */
  windowAnchors?: ReadonlyArray<NightWindowAnchor>;
  /** Number of soft nocturnal energy fireflies orbiting the capital */
  fireflyCount?: number;
  /** Orbit radius of the fireflies in local coordinate units */
  fireflyRadius?: number;
  /** Honors reduced motion accessibility preference */
  prefersReducedMotion?: boolean;
  /** Toggle layer visibility (e.g. hide in orbital or hell views) */
  visible?: boolean;
}

// Module-level reusable Three.js scratch instances -> 100% zero allocations in `useFrame`
const _dummyObj = new THREE.Object3D();
const _scratchColor = new THREE.Color();
const _warmGlowColor = new THREE.Color();
const _accentGlowColor = new THREE.Color();

const MAX_WINDOWS = 72;
const MAX_FIREFLIES = 48;

function sanitizeFiniteNumber(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function deterministicHash01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

interface WindowTransformBuffers {
  count: number;
  /** Packed stride-6 per window: [x, y, z, rotY, sx, sy] */
  data: Float32Array;
}

interface FireflySeedBuffers {
  count: number;
  /** Packed stride-6 per firefly: [radius, baseAngle, speed, baseY, bobAmp, phase] */
  data: Float32Array;
}

/**
 * Builds deterministic warm window positions around provided building anchors,
 * or falls back to a graceful capital courtyard ring if no anchors are passed.
 */
function buildWindowBuffers(
  anchors?: ReadonlyArray<NightWindowAnchor>,
): WindowTransformBuffers {
  const safeAnchors = Array.isArray(anchors) ? anchors : [];
  const entries: number[] = [];

  if (safeAnchors.length > 0) {
    const maxBuildings = Math.min(safeAnchors.length, Math.floor(MAX_WINDOWS / 2));
    for (let i = 0; i < maxBuildings; i += 1) {
      const a = safeAnchors[i];
      if (!a) continue;
      const ax = sanitizeFiniteNumber(a.x, 0);
      const ay = sanitizeFiniteNumber(a.y, 0);
      const az = sanitizeFiniteNumber(a.z, 0);
      const rotY = sanitizeFiniteNumber(a.rotationY, (i * 0.85) % (Math.PI * 2));
      const sc = Math.max(0.5, Math.min(2.4, sanitizeFiniteNumber(a.scale, 1)));

      // Place two subtle glowing window panes on opposite/front-side facades of each building
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      const facadeOffset = 0.42 * sc;
      const winY = ay + 0.36 * sc;

      // Front glowing window
      entries.push(
        ax + sinR * facadeOffset,
        winY,
        az + cosR * facadeOffset,
        rotY,
        0.13 * sc,
        0.15 * sc,
      );
      // Side glowing window
      entries.push(
        ax + cosR * facadeOffset,
        winY + 0.04 * sc,
        az - sinR * facadeOffset,
        rotY + Math.PI * 0.5,
        0.12 * sc,
        0.14 * sc,
      );
    }
  } else {
    // Fallback deterministic ring of 24 capital windows
    const count = 24;
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2;
      const ring = i % 2 === 0 ? 3.2 : 5.1;
      const wx = Math.cos(angle) * ring;
      const wz = Math.sin(angle) * ring;
      entries.push(wx, 0.42 + (i % 3) * 0.08, wz, -angle + Math.PI * 0.5, 0.14, 0.16);
    }
  }

  return {
    count: Math.floor(entries.length / 6),
    data: new Float32Array(entries),
  };
}

function buildFireflyBuffers(count: number, radius: number): FireflySeedBuffers {
  const safeCount = Math.max(0, Math.min(MAX_FIREFLIES, Math.floor(sanitizeFiniteNumber(count, 24))));
  const safeRadius = Math.max(1.5, Math.min(120, sanitizeFiniteNumber(radius, 7.2)));
  const data = new Float32Array(safeCount * 6);

  for (let i = 0; i < safeCount; i += 1) {
    const h1 = deterministicHash01(i * 17 + 3);
    const h2 = deterministicHash01(i * 31 + 11);
    const h3 = deterministicHash01(i * 47 + 23);
    const h4 = deterministicHash01(i * 61 + 41);

    const offset = i * 6;
    data[offset] = safeRadius * (0.28 + h1 * 0.72); // orbit radius
    data[offset + 1] = h2 * Math.PI * 2; // base angle
    data[offset + 2] = (h3 > 0.5 ? 1 : -1) * (0.14 + h4 * 0.24); // angular speed
    data[offset + 3] = 0.65 + h1 * 1.45; // base height
    data[offset + 4] = 0.18 + h3 * 0.34; // vertical bob amplitude
    data[offset + 5] = h4 * Math.PI * 2; // phase offset
  }

  return { count: safeCount, data };
}

/**
 * Lightweight, self-contained 3D layer rendering:
 * 1. Warm glowing nighttime windows (`InstancedMesh`) synced to `evaluateNightSunsetSnowAtmosphere`
 * 2. Soft nighttime energy fireflies orbiting the capital (`InstancedMesh`, zero allocations in `useFrame`)
 *
 * Properly disposes all created geometries and materials on unmount and is 100% SSR/headless-safe.
 */
export const NightWindowAndAtmosphereLayer3D: React.FC<NightWindowAndAtmosphereLayer3DProps> =
  React.memo(
    ({
      origin = [0, 0, 0],
      scale = 1,
      palette = NATIVE_ARCH_STYLE_PALETTES.imperial_capital,
      timeOfDay01 = 0.5,
      timeOfDayRef,
      season = 'spring',
      windowAnchors,
      fireflyCount = 24,
      fireflyRadius = 7.2,
      prefersReducedMotion = false,
      visible = true,
    }) => {
      const windowsMeshRef = useRef<THREE.InstancedMesh | null>(null);
      const firefliesMeshRef = useRef<THREE.InstancedMesh | null>(null);
      const evalScratchRef = useRef<AtmosphereLightingScratch>(createAtmosphereLightingScratch());

      const safeOrigin: [number, number, number] = [
        sanitizeFiniteNumber(origin[0], 0),
        sanitizeFiniteNumber(origin[1], 0),
        sanitizeFiniteNumber(origin[2], 0),
      ];
      const safeScale = Math.max(0.01, sanitizeFiniteNumber(scale, 1));
      const safeTimeOfDay01 = sanitizeFiniteNumber(timeOfDay01, 0.5);

      const windowBuffers = useMemo(() => buildWindowBuffers(windowAnchors), [windowAnchors]);
      const fireflyBuffers = useMemo(
        () => buildFireflyBuffers(fireflyCount, fireflyRadius),
        [fireflyCount, fireflyRadius],
      );

      // Initial snapshot so first frame (and headless/static renders) have accurate initial intensity
      const initialAtmosphere = useMemo(
        () =>
          evaluateNightSunsetSnowAtmosphere({
            timeOfDay01: timeOfDayRef
              ? sanitizeFiniteNumber(timeOfDayRef.current, 12) / 24
              : safeTimeOfDay01,
            season,
          }),
        [timeOfDayRef, safeTimeOfDay01, season],
      );

      const windowGeometry = useMemo(() => new THREE.BoxGeometry(1, 1, 0.03), []);
      const windowMaterial = useMemo(
        () =>
          new THREE.MeshStandardMaterial({
            color: palette.windowGlowHex,
            emissive: palette.windowGlowHex,
            emissiveIntensity: initialAtmosphere.windowEmissiveIntensity,
            roughness: 0.25,
            metalness: 0.05,
            transparent: true,
            opacity: Math.min(1, initialAtmosphere.windowEmissiveIntensity * 0.65),
            depthWrite: false,
            toneMapped: false,
          }),
        // Recreate only if mounted anew; palette colors sync via effect below
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [],
      );

      const fireflyGeometry = useMemo(() => new THREE.OctahedronGeometry(0.048, 0), []);
      const fireflyMaterial = useMemo(
        () =>
          new THREE.MeshBasicMaterial({
            color: '#ffffff',
            transparent: true,
            opacity: initialAtmosphere.fireflyIntensity01 * 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
          }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [],
      );

      // Sync palette hex colors onto persistent materials without reallocating materials
      useEffect(() => {
        windowMaterial.color.set(palette.windowGlowHex);
        windowMaterial.emissive.set(palette.windowGlowHex);
      }, [palette.windowGlowHex, windowMaterial]);

      // Dispose all GPU geometries & materials cleanly on unmount
      useEffect(() => {
        return () => {
          windowGeometry.dispose();
          windowMaterial.dispose();
          fireflyGeometry.dispose();
          fireflyMaterial.dispose();
        };
      }, [windowGeometry, windowMaterial, fireflyGeometry, fireflyMaterial]);

      // Populate static window instance transforms once when anchors change
      useLayoutEffect(() => {
        const mesh = windowsMeshRef.current;
        if (!mesh || windowBuffers.count <= 0) return;

        const data = windowBuffers.data;
        for (let i = 0; i < windowBuffers.count; i += 1) {
          const o = i * 6;
          _dummyObj.position.set(data[o], data[o + 1], data[o + 2]);
          _dummyObj.rotation.set(0, data[o + 3], 0);
          _dummyObj.scale.set(data[o + 4], data[o + 5], 1);
          _dummyObj.updateMatrix();
          mesh.setMatrixAt(i, _dummyObj.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
      }, [windowBuffers]);

      // Populate initial firefly instance transforms & colors
      useLayoutEffect(() => {
        const mesh = firefliesMeshRef.current;
        if (!mesh || fireflyBuffers.count <= 0) return;

        _warmGlowColor.set(palette.windowGlowHex);
        _accentGlowColor.set(palette.accentHex);

        const data = fireflyBuffers.data;
        for (let i = 0; i < fireflyBuffers.count; i += 1) {
          const o = i * 6;
          const r = data[o];
          const angle = data[o + 1];
          const baseY = data[o + 3];
          _dummyObj.position.set(Math.cos(angle) * r, baseY, Math.sin(angle) * r);
          _dummyObj.rotation.set(0, 0, 0);
          _dummyObj.scale.setScalar(1);
          _dummyObj.updateMatrix();
          mesh.setMatrixAt(i, _dummyObj.matrix);

          const blend = (i % 5) * 0.16;
          _scratchColor.copy(_warmGlowColor).lerp(_accentGlowColor, blend);
          mesh.setColorAt(i, _scratchColor);
        }
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }, [fireflyBuffers, palette.windowGlowHex, palette.accentHex]);

      // Continuous zero-allocation frame loop (no React state updates, no object allocations)
      useFrame((state) => {
        if (!visible) return;

        const currentTime01 = timeOfDayRef
          ? sanitizeFiniteNumber(timeOfDayRef.current, 12) / 24
          : safeTimeOfDay01;

        const atmo = evaluateAtmosphereLightingInPlace(
          evalScratchRef.current,
          currentTime01,
          season,
        );

        const elapsed = state.clock.elapsedTime;
        const winMesh = windowsMeshRef.current;
        if (winMesh) {
          const isLit = atmo.windowEmissiveIntensity > 0.18;
          winMesh.visible = isLit;
          if (isLit) {
            const gentleFlicker = prefersReducedMotion
              ? 1
              : 0.95 + Math.sin(elapsed * 2.1) * 0.05;
            windowMaterial.emissiveIntensity = atmo.windowEmissiveIntensity * gentleFlicker;
            windowMaterial.opacity = Math.min(0.95, (atmo.windowEmissiveIntensity - 0.12) * 0.62);
          }
        }

        const flyMesh = firefliesMeshRef.current;
        if (flyMesh && fireflyBuffers.count > 0) {
          const flyIntensity = atmo.fireflyIntensity01;
          const showFireflies = flyIntensity > 0.02;
          flyMesh.visible = showFireflies;
          if (!showFireflies) return;

          fireflyMaterial.opacity = Math.min(0.92, flyIntensity * 0.85);
          const motionTime = prefersReducedMotion ? 0 : elapsed;
          const data = fireflyBuffers.data;

          _warmGlowColor.set(palette.windowGlowHex);
          _accentGlowColor.set(palette.accentHex);

          for (let i = 0; i < fireflyBuffers.count; i += 1) {
            const o = i * 6;
            const radius = data[o];
            const baseAngle = data[o + 1];
            const speed = data[o + 2];
            const baseY = data[o + 3];
            const bobAmp = data[o + 4];
            const phase = data[o + 5];

            const angle = baseAngle + motionTime * speed;
            const radialDrift = Math.sin(motionTime * 0.85 + phase) * 0.35;
            const r = radius + radialDrift;
            const y = baseY + Math.sin(motionTime * 1.45 + phase) * bobAmp;
            const pulse = 0.55 + 0.45 * Math.sin(motionTime * 2.6 + phase * 1.7);
            const s = (0.55 + pulse * 0.75) * flyIntensity;

            _dummyObj.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
            _dummyObj.rotation.set(motionTime * 0.7 + phase, angle, 0);
            _dummyObj.scale.setScalar(s);
            _dummyObj.updateMatrix();
            flyMesh.setMatrixAt(i, _dummyObj.matrix);

            _scratchColor.copy(_warmGlowColor).lerp(_accentGlowColor, pulse * 0.45);
            flyMesh.setColorAt(i, _scratchColor);
          }

          flyMesh.instanceMatrix.needsUpdate = true;
          if (flyMesh.instanceColor) flyMesh.instanceColor.needsUpdate = true;
        }
      });

      return (
        <group
          name="night_window_and_atmosphere_layer_3d"
          position={safeOrigin}
          scale={safeScale}
          visible={visible}
          userData={{ schemaVersion: 2, styleId: palette.styleId }}
        >
          {windowBuffers.count > 0 && (
            <instancedMesh
              ref={windowsMeshRef}
              name="capital_warm_night_windows_instanced"
              args={[windowGeometry, windowMaterial, windowBuffers.count]}
              frustumCulled={false}
            />
          )}
          {fireflyBuffers.count > 0 && (
            <instancedMesh
              ref={firefliesMeshRef}
              name="capital_night_fireflies_instanced"
              args={[fireflyGeometry, fireflyMaterial, fireflyBuffers.count]}
              frustumCulled={false}
            />
          )}
        </group>
      );
    },
  );

NightWindowAndAtmosphereLayer3D.displayName = 'NightWindowAndAtmosphereLayer3D';
