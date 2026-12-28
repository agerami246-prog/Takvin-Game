/**
 * @file SkyIslandWaves5To6Layer3D.tsx
 * @description 3D Low-Poly rendering layer for Roadmap 4 — Waves 5 & 6 (Phases 21–30 / Global 151–160):
 * Cosmic Observatory, Quantum Reactor, Planetary Defense Bastion, Solar Islet Arrays,
 * Workshop Lv.1–10 Visual Evolution, Bio-Dome Interior (`renderOrder: 10`) & Glass Shell
 * (`renderOrder: 12`, `depthWrite: false`), Spaceport Pad & Gantry, Galactic Rocket,
 * and Zero-Allocation Launch & Return Sequence with pre-allocated `<points>` exhaust pool.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GraphicsQualityMode } from '../types/game';
import type { ThermalPresetId } from '../utils/thermalPerformanceEngine';
import { SKY_ISLAND_STATE_CHANGE_EVENT } from '../utils/skyIsland/skyIslandCoreEngine';
import {
  computeObservatorySpec,
  getObservatorySweepAngle,
  loadObservatoryState,
} from '../utils/skyIsland/observatoryBuildingMesh';
import {
  computeQuantumReactorSpec,
  getQuantumCorePulse,
  loadQuantumReactorState,
} from '../utils/skyIsland/quantumReactorMesh';
import {
  computePlanetaryDefenseSpec,
  loadPlanetaryDefenseState,
} from '../utils/skyIsland/planetaryDefenseMesh';
import {
  computeSolarIsletArraySpecs,
  getSolarPanelCountForQuality,
  loadSolarIsletsState,
} from '../utils/skyIsland/solarIsletStructures';
import {
  loadWorkshopVisualsState,
  resolveWorkshopLevelVisualSpec,
} from '../utils/skyIsland/workshopLevelVisuals';
import {
  computeBioDomeShellSpec,
  loadBioDomeShellState,
} from '../utils/skyIsland/bioDomeShellMesh';
import {
  computeBioDomeInteriorSpec,
  loadBioDomeInteriorState,
} from '../utils/skyIsland/bioDomeInteriorWorld';
import {
  computeSpaceportPadSpec,
  loadSpaceportPadState,
} from '../utils/skyIsland/spaceportPadMesh';
import {
  computeGalacticRocketSpec,
  loadGalacticRocketState,
} from '../utils/skyIsland/galacticRocketMesh';
import {
  createRocketLaunchFrameBuffer,
  fillRocketLaunchFrameInto,
  getRocketExhaustParticleCount,
  loadRocketLaunchState,
} from '../utils/skyIsland/rocketLaunchSequence';

export interface SkyIslandWaves5To6Layer3DProps {
  saveId?: string | null;
  graphicsQuality?: GraphicsQualityMode;
  thermalPresetId?: ThermalPresetId;
  prefersReducedMotion?: boolean;
}

const _launchFrameBuf = createRocketLaunchFrameBuffer();

function paintVertexColor(geom: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const nonIndexed = geom.index ? geom.toNonIndexed() : geom.clone();
  if (geom.index) geom.dispose();
  const count = nonIndexed.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color(hex);
  for (let i = 0; i < count; i += 1) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return nonIndexed;
}

function safeMerge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (parts.length === 0) return null;
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

export const SkyIslandWaves5To6Layer3D: React.FC<SkyIslandWaves5To6Layer3DProps> = ({
  saveId,
  graphicsQuality,
  thermalPresetId,
  prefersReducedMotion = false,
}) => {
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const onStateChange = () => setRevision((r) => r + 1);
    if (typeof window !== 'undefined') {
      window.addEventListener(SKY_ISLAND_STATE_CHANGE_EVENT, onStateChange);
      return () => window.removeEventListener(SKY_ISLAND_STATE_CHANGE_EVENT, onStateChange);
    }
    return undefined;
  }, []);

  const states = useMemo(
    () => ({
      observatory: loadObservatoryState(saveId),
      quantum: loadQuantumReactorState(saveId),
      defense: loadPlanetaryDefenseState(saveId),
      solarIslets: loadSolarIsletsState(saveId),
      workshopVisuals: loadWorkshopVisualsState(saveId),
      bioDomeShell: loadBioDomeShellState(saveId),
      bioDomeInterior: loadBioDomeInteriorState(saveId),
      spaceportPad: loadSpaceportPadState(saveId),
      rocket: loadGalacticRocketState(saveId),
      launch: loadRocketLaunchState(saveId),
    }),
    [saveId, revision],
  );

  // Phase 21: Observatory (+1 Draw Call when built)
  const obsSpec = useMemo(() => computeObservatorySpec(), []);
  const observatoryGeo = useMemo(() => {
    if (!states.observatory.isConstructed) return null;
    const parts: THREE.BufferGeometry[] = [];
    const base = new THREE.CylinderGeometry(obsSpec.domeRadius * 1.05, obsSpec.balconyRadius, obsSpec.towerHeight, 12);
    base.translate(0, obsSpec.towerHeight * 0.5, 0);
    parts.push(paintVertexColor(base, '#e2e8f0'));

    const balcony = new THREE.CylinderGeometry(obsSpec.balconyRadius * 1.06, obsSpec.balconyRadius * 1.06, 0.08, 12);
    balcony.translate(0, obsSpec.towerHeight * 0.65, 0);
    parts.push(paintVertexColor(balcony, '#cbd5e1'));

    const dome = new THREE.SphereGeometry(obsSpec.domeRadius, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    dome.translate(0, obsSpec.towerHeight, 0);
    parts.push(paintVertexColor(dome, '#f8fafc'));

    const barrel = new THREE.CylinderGeometry(0.11, 0.14, 0.9, 8);
    barrel.rotateZ(-obsSpec.telescopeTiltRad);
    barrel.translate(0.32, obsSpec.towerHeight + 0.42, 0);
    parts.push(paintVertexColor(barrel, '#334155'));

    for (let i = 0; i < obsSpec.dishCount; i += 1) {
      const a = (i / obsSpec.dishCount) * Math.PI * 2;
      const dish = new THREE.ConeGeometry(0.18, 0.12, 8);
      dish.rotateX(Math.PI * 0.35);
      dish.translate(Math.cos(a) * obsSpec.balconyRadius * 0.92, obsSpec.towerHeight * 0.78, Math.sin(a) * obsSpec.balconyRadius * 0.92);
      parts.push(paintVertexColor(dish, '#38bdf8'));
    }
    return safeMerge(parts);
  }, [states.observatory.isConstructed, obsSpec]);

  // Phase 22: Quantum Reactor (+1 Draw Call when built)
  const quantumSpec = useMemo(() => computeQuantumReactorSpec(), []);
  const quantumGeo = useMemo(() => {
    if (!states.quantum.isConstructed) return null;
    const parts: THREE.BufferGeometry[] = [];
    const plinth = new THREE.CylinderGeometry(0.7, 0.85, 0.32, 8);
    plinth.translate(0, 0.16, 0);
    parts.push(paintVertexColor(plinth, '#334155'));

    const core = new THREE.OctahedronGeometry(quantumSpec.coreRadius, 1);
    core.translate(0, 0.88, 0);
    parts.push(paintVertexColor(core, quantumSpec.coreHex));

    quantumSpec.ringRadii.forEach((r, idx) => {
      const ring = new THREE.TorusGeometry(r, 0.04, 6, 18);
      ring.rotateX(idx === 0 ? Math.PI * 0.5 : idx === 1 ? Math.PI * 0.3 : -Math.PI * 0.3);
      ring.rotateY(idx * 0.8);
      ring.translate(0, 0.88, 0);
      parts.push(paintVertexColor(ring, quantumSpec.ringHex));
    });

    for (let i = 0; i < quantumSpec.conduitCount; i += 1) {
      const a = (i / quantumSpec.conduitCount) * Math.PI * 2;
      const pipe = new THREE.CylinderGeometry(0.06, 0.06, 0.65, 6);
      pipe.translate(Math.cos(a) * 0.55, 0.55, Math.sin(a) * 0.55);
      parts.push(paintVertexColor(pipe, '#0ea5e9'));
    }
    return safeMerge(parts);
  }, [states.quantum.isConstructed, quantumSpec]);

  // Phase 23: Planetary Defense Bastion (+1 Draw Call when built)
  const defenseSpec = useMemo(() => computePlanetaryDefenseSpec(), []);
  const defenseGeo = useMemo(() => {
    if (!states.defense.isConstructed) return null;
    const parts: THREE.BufferGeometry[] = [];
    const pad = new THREE.CylinderGeometry(defenseSpec.shieldPadRadius, defenseSpec.shieldPadRadius * 1.12, 0.22, 8);
    pad.translate(0, 0.11, 0);
    parts.push(paintVertexColor(pad, defenseSpec.armorHex));

    const glowRing = new THREE.TorusGeometry(defenseSpec.shieldPadRadius * 0.82, 0.05, 6, 16);
    glowRing.rotateX(Math.PI * 0.5);
    glowRing.translate(0, 0.24, 0);
    parts.push(paintVertexColor(glowRing, defenseSpec.energyHex));

    const radar = new THREE.CylinderGeometry(0.07, 0.11, defenseSpec.radarHeight, 6);
    radar.translate(-0.28, defenseSpec.radarHeight * 0.5 + 0.15, -0.2);
    parts.push(paintVertexColor(radar, '#94a3b8'));

    for (let i = 0; i < defenseSpec.turretCount; i += 1) {
      const ox = i === 0 ? 0.34 : -0.1;
      const oz = i === 0 ? 0.22 : 0.38;
      const turret = new THREE.BoxGeometry(0.32, 0.28, 0.32);
      turret.translate(ox, 0.36, oz);
      parts.push(paintVertexColor(turret, '#64748b'));
      const emitter = new THREE.ConeGeometry(0.1, 0.36, 6);
      emitter.rotateZ(-Math.PI * 0.35);
      emitter.translate(ox + 0.2, 0.44, oz);
      parts.push(paintVertexColor(emitter, defenseSpec.energyHex));
    }
    return safeMerge(parts);
  }, [states.defense.isConstructed, defenseSpec]);

  // Phase 24: Solar Islet Structures (+1 Draw Call when built)
  const solarCount = getSolarPanelCountForQuality(graphicsQuality, thermalPresetId);
  const solarGeo = useMemo(() => {
    if (!states.solarIslets.isConstructed) return null;
    const parts: THREE.BufferGeometry[] = [];
    for (const s of computeSolarIsletArraySpecs(solarCount)) {
      const panel = new THREE.BoxGeometry(0.68, 0.05, 0.44);
      panel.rotateX(s.panelTiltRad);
      panel.rotateY(s.facingRad);
      panel.translate(s.x, s.y + 0.26, s.z);
      parts.push(paintVertexColor(panel, '#2563eb'));

      const pylon = new THREE.CylinderGeometry(0.04, 0.06, 0.38, 6);
      pylon.translate(s.x, s.y + 0.18, s.z);
      parts.push(paintVertexColor(pylon, '#cbd5e1'));
    }
    return safeMerge(parts);
  }, [states.solarIslets.isConstructed, solarCount]);

  // Phase 25: Workshop Lv.1–10 Visual Evolution (+1 Draw Call when built)
  const workshopSpec = useMemo(
    () => resolveWorkshopLevelVisualSpec(states.workshopVisuals.level),
    [states.workshopVisuals.level],
  );
  const workshopGeo = useMemo(() => {
    if (!states.workshopVisuals.isConstructed) return null;
    const parts: THREE.BufferGeometry[] = [];
    const base = new THREE.CylinderGeometry(0.65, 0.78, 0.48, 8);
    base.translate(0, 0.24, 0);
    parts.push(paintVertexColor(base, '#e2e8f0'));

    for (let i = 0; i < workshopSpec.spireCount; i += 1) {
      const a = (i / Math.max(1, workshopSpec.spireCount)) * Math.PI * 2;
      const h = 0.55 + workshopSpec.level * 0.06;
      const spire = new THREE.ConeGeometry(0.12, h, 6);
      spire.translate(Math.cos(a) * 0.4, 0.48 + h * 0.5, Math.sin(a) * 0.4);
      parts.push(paintVertexColor(spire, workshopSpec.accentHex));
    }

    if (workshopSpec.hasCrownRing) {
      const crown = new THREE.TorusGeometry(workshopSpec.auraRadius * 0.72, 0.035, 6, 18);
      crown.rotateX(Math.PI * 0.5);
      crown.translate(0, 0.95 + workshopSpec.level * 0.04, 0);
      parts.push(paintVertexColor(crown, '#fbbf24'));
    }
    return safeMerge(parts);
  }, [states.workshopVisuals.isConstructed, workshopSpec]);

  // Phase 27: Bio-Dome Interior World (`renderOrder: 10`, strictly before shell `12`)
  const bioInteriorSpec = useMemo(() => computeBioDomeInteriorSpec(), []);
  const bioInteriorGeo = useMemo(() => {
    if (!states.bioDomeInterior.isConstructed) return null;
    const parts: THREE.BufferGeometry[] = [];
    const ground = new THREE.CylinderGeometry(0.96, 1.02, 0.1, 14);
    ground.translate(0, 0.05, 0);
    parts.push(paintVertexColor(ground, '#22c55e'));

    const rock = new THREE.ConeGeometry(0.28, bioInteriorSpec.rockSpireHeight, 7);
    rock.translate(0, 0.08 + bioInteriorSpec.rockSpireHeight * 0.5, -0.05);
    parts.push(paintVertexColor(rock, '#475569'));

    const waterfall = new THREE.BoxGeometry(0.14, bioInteriorSpec.rockSpireHeight * 0.85, 0.08);
    waterfall.translate(0, 0.08 + bioInteriorSpec.rockSpireHeight * 0.4, 0.14);
    parts.push(paintVertexColor(waterfall, bioInteriorSpec.waterfallHex));

    for (const t of bioInteriorSpec.trees) {
      const trunk = new THREE.CylinderGeometry(0.03, 0.04, t.height * 0.45, 5);
      trunk.translate(t.offsetX, 0.08 + t.height * 0.22, t.offsetZ);
      parts.push(paintVertexColor(trunk, '#78350f'));
      const crown = new THREE.ConeGeometry(t.crownRadius, t.height * 0.7, 6);
      crown.translate(t.offsetX, 0.08 + t.height * 0.65, t.offsetZ);
      parts.push(paintVertexColor(crown, t.foliageHex));
    }
    return safeMerge(parts);
  }, [states.bioDomeInterior.isConstructed, bioInteriorSpec]);

  // Phase 26: Bio-Dome Glass Shell (`renderOrder: 12`, `depthWrite: false`)
  const bioShellSpec = useMemo(() => computeBioDomeShellSpec(), []);
  const bioShellGeo = useMemo(() => {
    if (!states.bioDomeShell.isConstructed) return null;
    return new THREE.IcosahedronGeometry(bioShellSpec.radius, bioShellSpec.detailLevel);
  }, [states.bioDomeShell.isConstructed, bioShellSpec]);

  // Phase 28: Spaceport Launch Pad & Steel Gantry (+1 Draw Call when built)
  const padSpec = useMemo(() => computeSpaceportPadSpec(), []);
  const spaceportGeo = useMemo(() => {
    if (!states.spaceportPad.isConstructed) return null;
    const parts: THREE.BufferGeometry[] = [];
    const pad = new THREE.CylinderGeometry(padSpec.padRadius, padSpec.padRadius * 1.08, 0.14, 8);
    pad.translate(0, 0.07, 0);
    parts.push(paintVertexColor(pad, padSpec.concreteHex));

    const hazardRing = new THREE.TorusGeometry(padSpec.padRadius * 0.86, 0.045, 4, 8);
    hazardRing.rotateX(Math.PI * 0.5);
    hazardRing.translate(0, 0.15, 0);
    parts.push(paintVertexColor(hazardRing, padSpec.hazardHex));

    const gantry = new THREE.BoxGeometry(0.24, padSpec.gantryHeight, 0.24);
    gantry.translate(padSpec.padRadius * 0.68, padSpec.gantryHeight * 0.5 + 0.1, -0.18);
    parts.push(paintVertexColor(gantry, '#94a3b8'));

    const arm = new THREE.BoxGeometry(0.55, 0.08, 0.12);
    arm.translate(padSpec.padRadius * 0.35, padSpec.gantryHeight * 0.72, -0.12);
    parts.push(paintVertexColor(arm, '#cbd5e1'));

    for (let i = 0; i < padSpec.beaconCount; i += 1) {
      const a = (i / padSpec.beaconCount) * Math.PI * 2 + Math.PI * 0.25;
      const beacon = new THREE.CylinderGeometry(0.05, 0.06, 0.16, 6);
      beacon.translate(Math.cos(a) * padSpec.padRadius * 0.9, 0.2, Math.sin(a) * padSpec.padRadius * 0.9);
      parts.push(paintVertexColor(beacon, '#38bdf8'));
    }
    return safeMerge(parts);
  }, [states.spaceportPad.isConstructed, padSpec]);

  // Phase 29: Galactic Rocket Mesh (+1 Draw Call when built)
  const rocketSpec = useMemo(() => computeGalacticRocketSpec(), []);
  const rocketGeo = useMemo(() => {
    if (!states.rocket.isConstructed) return null;
    const parts: THREE.BufferGeometry[] = [];
    const hull = new THREE.CylinderGeometry(rocketSpec.bodyRadius * 0.85, rocketSpec.bodyRadius, rocketSpec.bodyHeight, 10);
    hull.translate(0, rocketSpec.bodyHeight * 0.5, 0);
    parts.push(paintVertexColor(hull, rocketSpec.hullHex));

    const nose = new THREE.ConeGeometry(rocketSpec.bodyRadius * 0.85, 0.45, 10);
    nose.translate(0, rocketSpec.bodyHeight + 0.225, 0);
    parts.push(paintVertexColor(nose, rocketSpec.noseHex));

    for (let i = 0; i < rocketSpec.finCount; i += 1) {
      const a = (i / rocketSpec.finCount) * Math.PI * 2;
      const fin = new THREE.BoxGeometry(0.18, 0.32, 0.05);
      fin.rotateY(a);
      fin.translate(Math.cos(a) * (rocketSpec.bodyRadius + 0.07), 0.18, Math.sin(a) * (rocketSpec.bodyRadius + 0.07));
      parts.push(paintVertexColor(fin, rocketSpec.trimHex));
    }

    for (let i = 0; i < rocketSpec.boosterCount; i += 1) {
      const sign = i === 0 ? -1 : 1;
      const booster = new THREE.CylinderGeometry(0.08, 0.09, 0.85, 8);
      booster.translate(sign * (rocketSpec.bodyRadius + 0.1), 0.45, 0);
      parts.push(paintVertexColor(booster, '#cbd5e1'));
    }
    return safeMerge(parts);
  }, [states.rocket.isConstructed, rocketSpec]);

  // Phase 30: Pre-allocated Exhaust Plume `<points>` Geometry
  const exhaustCount = getRocketExhaustParticleCount(
    graphicsQuality,
    thermalPresetId,
    prefersReducedMotion,
  );
  const exhaustGeo = useMemo(() => {
    if (!states.launch.isConstructed || exhaustCount <= 0) return null;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(exhaustCount * 3);
    for (let i = 0; i < exhaustCount; i += 1) {
      const a = (i / exhaustCount) * Math.PI * 2;
      const r = (i % 5) * 0.08;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = -(i / exhaustCount) * 0.6;
      pos[i * 3 + 2] = Math.sin(a) * r;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return geo;
  }, [states.launch.isConstructed, exhaustCount]);

  // Deterministic `.dispose()` cleanup for all geometries
  useEffect(
    () => () => {
      observatoryGeo?.dispose();
      quantumGeo?.dispose();
      defenseGeo?.dispose();
      solarGeo?.dispose();
      workshopGeo?.dispose();
      bioInteriorGeo?.dispose();
      bioShellGeo?.dispose();
      spaceportGeo?.dispose();
      rocketGeo?.dispose();
      exhaustGeo?.dispose();
    },
    [
      observatoryGeo,
      quantumGeo,
      defenseGeo,
      solarGeo,
      workshopGeo,
      bioInteriorGeo,
      bioShellGeo,
      spaceportGeo,
      rocketGeo,
      exhaustGeo,
    ],
  );

  const observatoryRef = useRef<THREE.Mesh>(null);
  const quantumRef = useRef<THREE.Mesh>(null);
  const rocketGroupRef = useRef<THREE.Group>(null);
  const exhaustRef = useRef<THREE.Points>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (observatoryRef.current) {
      observatoryRef.current.rotation.y = getObservatorySweepAngle(t, prefersReducedMotion);
    }
    if (quantumRef.current) {
      const s = getQuantumCorePulse(t, prefersReducedMotion);
      quantumRef.current.scale.set(s, s, s);
      if (!prefersReducedMotion) {
        quantumRef.current.rotation.y = t * 0.45;
      }
    }
    if (rocketGroupRef.current && states.rocket.isConstructed) {
      if (states.launch.isConstructed) {
        fillRocketLaunchFrameInto(_launchFrameBuf, t, states.launch.mode, prefersReducedMotion);
        rocketGroupRef.current.position.set(
          rocketSpec.padX + _launchFrameBuf.shakeOffsetX,
          rocketSpec.restY + _launchFrameBuf.altitudeOffset,
          rocketSpec.padZ,
        );
        rocketGroupRef.current.rotation.z = _launchFrameBuf.tiltZ;
        if (exhaustRef.current) {
          exhaustRef.current.visible = _launchFrameBuf.plumeIntensity > 0.12;
          const pScale = 0.6 + _launchFrameBuf.plumeIntensity * 1.1;
          exhaustRef.current.scale.set(pScale, pScale, pScale);
        }
      } else {
        rocketGroupRef.current.position.set(rocketSpec.padX, rocketSpec.restY, rocketSpec.padZ);
        rocketGroupRef.current.rotation.z = 0;
      }
    }
  });

  return (
    <group name="sky-island-waves-5-to-6-layer">
      {observatoryGeo && (
        <mesh
          ref={observatoryRef}
          geometry={observatoryGeo}
          position={[obsSpec.centerX, obsSpec.baseY, obsSpec.centerZ]}
        >
          <meshStandardMaterial vertexColors roughness={0.55} metalness={0.18} />
        </mesh>
      )}

      {quantumGeo && (
        <mesh
          ref={quantumRef}
          geometry={quantumGeo}
          position={[quantumSpec.centerX, quantumSpec.baseY, quantumSpec.centerZ]}
        >
          <meshStandardMaterial
            vertexColors
            emissive="#0284c7"
            emissiveIntensity={0.35}
            roughness={0.35}
            metalness={0.45}
          />
        </mesh>
      )}

      {defenseGeo && (
        <mesh
          geometry={defenseGeo}
          position={[defenseSpec.centerX, defenseSpec.baseY, defenseSpec.centerZ]}
        >
          <meshStandardMaterial vertexColors roughness={0.5} metalness={0.4} />
        </mesh>
      )}

      {solarGeo && (
        <mesh geometry={solarGeo}>
          <meshStandardMaterial vertexColors roughness={0.35} metalness={0.55} />
        </mesh>
      )}

      {workshopGeo && (
        <mesh geometry={workshopGeo} position={[-1.9, 0.05, -3.55]}>
          <meshStandardMaterial
            vertexColors
            emissive={workshopSpec.accentHex}
            emissiveIntensity={0.22}
            roughness={0.45}
            metalness={0.35}
          />
        </mesh>
      )}

      {bioInteriorGeo && (
        <mesh
          geometry={bioInteriorGeo}
          position={[bioInteriorSpec.centerX, bioInteriorSpec.baseY, bioInteriorSpec.centerZ]}
          renderOrder={bioInteriorSpec.renderOrder}
        >
          <meshStandardMaterial vertexColors roughness={0.75} metalness={0.05} />
        </mesh>
      )}

      {bioShellGeo && (
        <mesh
          geometry={bioShellGeo}
          position={[bioShellSpec.centerX, bioShellSpec.baseY + bioShellSpec.radius * 0.45, bioShellSpec.centerZ]}
          scale={[1, 0.72, 1]}
          renderOrder={bioShellSpec.renderOrder}
        >
          <meshStandardMaterial
            color={bioShellSpec.glassHex}
            transparent
            opacity={bioShellSpec.glassOpacity}
            depthWrite={bioShellSpec.depthWrite}
            roughness={0.15}
            metalness={0.15}
          />
        </mesh>
      )}

      {spaceportGeo && (
        <mesh
          geometry={spaceportGeo}
          position={[padSpec.centerX, padSpec.baseY, padSpec.centerZ]}
        >
          <meshStandardMaterial vertexColors roughness={0.68} metalness={0.28} />
        </mesh>
      )}

      {rocketGeo && (
        <group
          ref={rocketGroupRef}
          position={[rocketSpec.padX, rocketSpec.restY, rocketSpec.padZ]}
        >
          <mesh geometry={rocketGeo}>
            <meshStandardMaterial vertexColors roughness={0.38} metalness={0.42} />
          </mesh>
          {exhaustGeo && (
            <points ref={exhaustRef} geometry={exhaustGeo} position={[0, 0.05, 0]}>
              <pointsMaterial
                color="#fde68a"
                size={0.16}
                transparent
                opacity={0.78}
                depthWrite={false}
              />
            </points>
          )}
        </group>
      )}
    </group>
  );
};

export default SkyIslandWaves5To6Layer3D;
