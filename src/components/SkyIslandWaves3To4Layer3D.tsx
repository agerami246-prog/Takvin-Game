/**
 * @file SkyIslandWaves3To4Layer3D.tsx
 * @description 3D Low-Poly rendering layer for Roadmap 4 — Waves 3 & 4 (Phases 11–20 / Global 141–150):
 * Radial roads, marble plaza & stairs, stone curbs, aligned walkways, animated InstancedMesh citizens,
 * grand white-and-crimson town hall, Lv.1–5 evolving terracotta houses, golden dome monuments,
 * and InstancedMesh neighborhood props.
 *
 * Guarantees:
 * - Strictly 0 Draw Calls before construction; <= +1 Draw Call per built phase.
 * - Strict Zero-Allocation inside `useFrame` (module-level scratch object & buffer).
 * - Anti-Z-fighting stepped surface elevation offsets.
 * - Automatic quality scaling (`high`/`medium`/`low`/`ultra_cool`) & `prefersReducedMotion` freeze.
 * - Deterministic `.dispose()` on unmount.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GraphicsQualityMode } from '../types/game';
import type { ThermalPresetId } from '../utils/thermalPerformanceEngine';
import { SKY_ISLAND_STATE_CHANGE_EVENT } from '../utils/skyIsland/skyIslandCoreEngine';
import { computeRadialRoadLayout, loadRadialRoadState } from '../utils/skyIsland/radialRoadNetwork';
import { computeCentralPlazaTerraceSpec, loadCentralPlazaState } from '../utils/skyIsland/centralPlazaTerrace';
import { computeRoadCurbSegments, loadRoadCurbsState } from '../utils/skyIsland/roadCurbDetails';
import {
  SMART_PLOT_WALKWAY_SURFACE_Y,
  computeSmartPlotAlignments,
  loadSmartPlotsState,
} from '../utils/skyIsland/smartPlotAlignmentGrid';
import {
  createCityCitizenTransformBuffer,
  fillCityCitizenTransformInto,
  getCityCitizenCountForQuality,
  loadCityCitizensState,
} from '../utils/skyIsland/instancedCityCitizens';
import { computeGrandTownHallSpec, loadGrandTownHallState } from '../utils/skyIsland/grandTownHallMesh';
import { computeResidentialHouseInstances, loadResidentialPackState } from '../utils/skyIsland/residentialHousePack';
import { loadHouseVisualsState, resolveHouseLevelVisualSpec } from '../utils/skyIsland/houseLevelVisuals';
import { computeGoldenDomeMonumentsSpec, loadGoldenDomesState } from '../utils/skyIsland/goldenDomeMonuments';
import {
  createNeighborhoodPropTransformBuffer,
  fillNeighborhoodPropTransformInto,
  getNeighborhoodPropCountForQuality,
  loadNeighborhoodPropsState,
} from '../utils/skyIsland/neighborhoodPropsInstancer';

export interface SkyIslandWaves3To4Layer3DProps {
  saveId?: string | null;
  graphicsQuality?: GraphicsQualityMode;
  thermalPresetId?: ThermalPresetId;
  prefersReducedMotion?: boolean;
}

const _citizenScratchObj = new THREE.Object3D();
const _citizenScratchBuf = createCityCitizenTransformBuffer();
const _propScratchObj = new THREE.Object3D();
const _propScratchColor = new THREE.Color();
const _propScratchBuf = createNeighborhoodPropTransformBuffer();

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

export const SkyIslandWaves3To4Layer3D: React.FC<SkyIslandWaves3To4Layer3DProps> = ({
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
      roads: loadRadialRoadState(saveId),
      plaza: loadCentralPlazaState(saveId),
      curbs: loadRoadCurbsState(saveId),
      plots: loadSmartPlotsState(saveId),
      citizens: loadCityCitizensState(saveId),
      townHall: loadGrandTownHallState(saveId),
      houses: loadResidentialPackState(saveId),
      houseVisuals: loadHouseVisualsState(saveId),
      goldenDomes: loadGoldenDomesState(saveId),
      props: loadNeighborhoodPropsState(saveId),
    }),
    [saveId, revision],
  );

  // Phase 11: Radial & Ring Cobblestone Roads (+1 Draw Call when built)
  const roadsGeo = useMemo(() => {
    if (!states.roads.isConstructed) return null;
    const parts: THREE.BufferGeometry[] = [];
    for (const seg of computeRadialRoadLayout()) {
      if (seg.kind === 'ring') {
        const ring = new THREE.RingGeometry(seg.innerRadius, seg.outerRadius, 36);
        ring.rotateX(-Math.PI / 2);
        ring.translate(0, seg.surfaceY, 0);
        parts.push(paintVertexColor(ring, '#d6cfc2'));
      } else {
        const len = seg.outerRadius - seg.innerRadius;
        const midR = (seg.innerRadius + seg.outerRadius) * 0.5;
        const box = new THREE.BoxGeometry(len, 0.03, seg.width);
        box.rotateY(-seg.angleRad);
        box.translate(Math.cos(seg.angleRad) * midR, seg.surfaceY, Math.sin(seg.angleRad) * midR);
        parts.push(paintVertexColor(box, '#cfc7b8'));
      }
    }
    return safeMerge(parts);
  }, [states.roads.isConstructed]);

  // Phase 12: Central Marble Plaza & 4 Staircase Flights (+1 Draw Call when built)
  const plazaGeo = useMemo(() => {
    if (!states.plaza.isConstructed) return null;
    const spec = computeCentralPlazaTerraceSpec();
    const parts: THREE.BufferGeometry[] = [];
    const disk = new THREE.CylinderGeometry(spec.radius, spec.radius + 0.14, 0.09, 28);
    disk.translate(0, spec.surfaceY, 0);
    parts.push(paintVertexColor(disk, '#f3efe6'));

    for (const flight of spec.stairFlights) {
      for (let s = 0; s < flight.stepCount; s += 1) {
        const t = (s + 1) / flight.stepCount;
        const step = new THREE.BoxGeometry(0.24, 0.045, flight.width);
        const r = flight.radius + (flight.stepCount - s) * 0.14;
        step.rotateY(-flight.angleRad);
        step.translate(
          Math.cos(flight.angleRad) * r,
          flight.baseY + t * (flight.topY - flight.baseY) * 0.55,
          Math.sin(flight.angleRad) * r,
        );
        parts.push(paintVertexColor(step, '#e7e1d3'));
      }
    }
    return safeMerge(parts);
  }, [states.plaza.isConstructed]);

  // Phase 13: Stone Curbs (+1 Draw Call when built)
  const curbsGeo = useMemo(() => {
    if (!states.curbs.isConstructed) return null;
    const parts: THREE.BufferGeometry[] = [];
    const curbHex = states.curbs.mode === 'turquoise_inlay' ? '#38bdf8' : '#b7b0a2';
    for (const seg of computeRoadCurbSegments()) {
      const box = new THREE.BoxGeometry(0.08, seg.height, seg.length);
      box.rotateY(seg.rotY);
      box.translate(seg.x, seg.y, seg.z);
      parts.push(paintVertexColor(box, curbHex));
    }
    return safeMerge(parts);
  }, [states.curbs.isConstructed, states.curbs.mode]);

  // Phase 14: Smart Plot Entrance Walkways (+1 Draw Call when built)
  const walkwaysGeo = useMemo(() => {
    if (!states.plots.isConstructed) return null;
    const parts: THREE.BufferGeometry[] = [];
    for (const plot of computeSmartPlotAlignments()) {
      const dx = plot.walkwayEndX - plot.walkwayStartX;
      const dz = plot.walkwayEndZ - plot.walkwayStartZ;
      const len = Math.hypot(dx, dz);
      const midX = (plot.walkwayStartX + plot.walkwayEndX) * 0.5;
      const midZ = (plot.walkwayStartZ + plot.walkwayEndZ) * 0.5;
      const box = new THREE.BoxGeometry(0.28, 0.025, len);
      box.rotateY(plot.facingRad);
      box.translate(midX, SMART_PLOT_WALKWAY_SURFACE_Y, midZ);
      parts.push(paintVertexColor(box, '#dfd7c8'));
    }
    return safeMerge(parts);
  }, [states.plots.isConstructed]);

  // Phase 16: Grand White-and-Crimson Town Hall (+1 Draw Call when built)
  const townHallGeo = useMemo(() => {
    if (!states.townHall.isConstructed) return null;
    const spec = computeGrandTownHallSpec();
    const parts: THREE.BufferGeometry[] = [];
    const body = new THREE.BoxGeometry(spec.width, spec.wallHeight, spec.depth);
    body.translate(0, spec.baseY + spec.wallHeight * 0.5, 0);
    parts.push(paintVertexColor(body, spec.wallHex));

    const roof = new THREE.ConeGeometry(spec.width * 0.78, spec.roofHeight, 4);
    roof.rotateY(Math.PI / 4);
    roof.translate(0, spec.baseY + spec.wallHeight + spec.roofHeight * 0.5, 0);
    parts.push(paintVertexColor(roof, spec.roofHex));

    for (let i = 0; i < spec.columnCount; i += 1) {
      const offsetX = ((i / (spec.columnCount - 1)) - 0.5) * (spec.width * 0.78);
      const col = new THREE.CylinderGeometry(0.055, 0.065, spec.wallHeight * 0.92, 6);
      col.translate(offsetX, spec.baseY + spec.wallHeight * 0.46, spec.depth * 0.54);
      parts.push(paintVertexColor(col, '#ede8dd'));
    }

    const finial = new THREE.OctahedronGeometry(0.14, 0);
    finial.translate(0, spec.baseY + spec.wallHeight + spec.roofHeight + 0.12, 0);
    parts.push(paintVertexColor(finial, spec.accentGoldHex));
    return safeMerge(parts);
  }, [states.townHall.isConstructed]);

  // Phase 17 + 18: Residential House Pack with Lv.1–5 Evolution (+1 Draw Call when built)
  const housesGeo = useMemo(() => {
    if (!states.houses.isConstructed) return null;
    const visualSpec = resolveHouseLevelVisualSpec(
      states.houseVisuals.isConstructed ? states.houseVisuals.level : 1,
    );
    const parts: THREE.BufferGeometry[] = [];
    for (const h of computeResidentialHouseInstances()) {
      const w = 0.62 * visualSpec.footprintScale;
      const d = 0.54 * visualSpec.footprintScale;
      const wallH = 0.46 * visualSpec.heightScale;

      const body = new THREE.BoxGeometry(w, wallH, d);
      body.rotateY(h.facingRad);
      body.translate(h.x, h.y + wallH * 0.5, h.z);
      parts.push(paintVertexColor(body, h.wallHex));

      const roof = new THREE.ConeGeometry(Math.max(w, d) * 0.76, 0.34, 4);
      roof.rotateY(h.facingRad + Math.PI / 4);
      roof.translate(h.x, h.y + wallH + 0.17, h.z);
      parts.push(paintVertexColor(roof, h.roofHex));

      if (visualSpec.hasChimney && h.hasChimney) {
        const chim = new THREE.BoxGeometry(0.1, 0.24, 0.1);
        chim.translate(h.x + 0.14, h.y + wallH + 0.22, h.z - 0.08);
        parts.push(paintVertexColor(chim, '#8c5346'));
      }

      if (visualSpec.hasSolarRoofPanels) {
        const panel = new THREE.BoxGeometry(w * 0.55, 0.04, d * 0.42);
        panel.rotateY(h.facingRad);
        panel.translate(h.x, h.y + wallH + 0.31, h.z);
        parts.push(paintVertexColor(panel, '#2563eb'));
      }
    }
    return safeMerge(parts);
  }, [states.houses.isConstructed, states.houseVisuals.isConstructed, states.houseVisuals.level]);

  // Phase 19: Cultural Halls & Golden Domes (+1 Draw Call when built)
  const goldenDomesGeo = useMemo(() => {
    if (!states.goldenDomes.isConstructed) return null;
    const parts: THREE.BufferGeometry[] = [];
    for (const m of computeGoldenDomeMonumentsSpec()) {
      const base = new THREE.CylinderGeometry(m.domeRadius * 1.15, m.domeRadius * 1.25, 0.62, 8);
      base.translate(m.x, m.y + 0.31, m.z);
      parts.push(paintVertexColor(base, '#f4efe4'));

      const dome = new THREE.SphereGeometry(m.domeRadius, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
      dome.translate(m.x, m.y + 0.60, m.z);
      parts.push(paintVertexColor(dome, m.domeHex));
    }
    return safeMerge(parts);
  }, [states.goldenDomes.isConstructed]);

  // Phase 15: InstancedMesh Citizens (+1 Draw Call when built, Zero-Allocation useFrame)
  const citizenCount = useMemo(
    () => (states.citizens.isConstructed ? getCityCitizenCountForQuality(graphicsQuality, thermalPresetId) : 0),
    [states.citizens.isConstructed, graphicsQuality, thermalPresetId],
  );
  const citizenMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const citizenGeo = useMemo(() => new THREE.CapsuleGeometry(0.055, 0.14, 4, 6), []);
  const citizenMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.65 }), []);

  useFrame(({ clock }) => {
    const mesh = citizenMeshRef.current;
    if (!mesh || citizenCount <= 0) return;
    const t = clock.getElapsedTime();
    for (let i = 0; i < citizenCount; i += 1) {
      fillCityCitizenTransformInto(_citizenScratchBuf, i, citizenCount, t, prefersReducedMotion);
      _citizenScratchObj.position.set(_citizenScratchBuf.x, _citizenScratchBuf.y, _citizenScratchBuf.z);
      _citizenScratchObj.rotation.set(0, _citizenScratchBuf.rotY, 0);
      _citizenScratchObj.scale.set(1, _citizenScratchBuf.scaleY, 1);
      _citizenScratchObj.updateMatrix();
      mesh.setMatrixAt(i, _citizenScratchObj.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  // Phase 20: InstancedMesh Neighborhood Props (+1 Draw Call when built)
  const propCount = useMemo(
    () => (states.props.isConstructed ? getNeighborhoodPropCountForQuality(graphicsQuality, thermalPresetId) : 0),
    [states.props.isConstructed, graphicsQuality, thermalPresetId],
  );
  const propMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const propGeo = useMemo(() => new THREE.BoxGeometry(0.11, 0.24, 0.11), []);
  const propMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.15 }), []);

  useEffect(() => {
    const mesh = propMeshRef.current;
    if (!mesh || propCount <= 0) return;
    for (let i = 0; i < propCount; i += 1) {
      fillNeighborhoodPropTransformInto(_propScratchBuf, i, propCount);
      _propScratchObj.position.set(_propScratchBuf.x, _propScratchBuf.y, _propScratchBuf.z);
      _propScratchObj.rotation.set(0, _propScratchBuf.rotY, 0);
      _propScratchObj.scale.setScalar(_propScratchBuf.scale);
      _propScratchObj.updateMatrix();
      mesh.setMatrixAt(i, _propScratchObj.matrix);

      const hex =
        _propScratchBuf.kind === 'lantern'
          ? '#fbbf24'
          : _propScratchBuf.kind === 'garden_bed'
            ? '#34d399'
            : '#a16207';
      _propScratchColor.set(hex);
      mesh.setColorAt(i, _propScratchColor);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [propCount]);

  // Shared materials + deterministic dispose
  const vertexColorMat = useMemo(
    () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.08 }),
    [],
  );
  const goldenMat = useMemo(
    () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.26, metalness: 0.75 }),
    [],
  );

  useEffect(() => () => roadsGeo?.dispose(), [roadsGeo]);
  useEffect(() => () => plazaGeo?.dispose(), [plazaGeo]);
  useEffect(() => () => curbsGeo?.dispose(), [curbsGeo]);
  useEffect(() => () => walkwaysGeo?.dispose(), [walkwaysGeo]);
  useEffect(() => () => townHallGeo?.dispose(), [townHallGeo]);
  useEffect(() => () => housesGeo?.dispose(), [housesGeo]);
  useEffect(() => () => goldenDomesGeo?.dispose(), [goldenDomesGeo]);
  useEffect(() => {
    return () => {
      citizenGeo.dispose();
      citizenMat.dispose();
      propGeo.dispose();
      propMat.dispose();
      vertexColorMat.dispose();
      goldenMat.dispose();
    };
  }, [citizenGeo, citizenMat, propGeo, propMat, vertexColorMat, goldenMat]);

  return (
    <group name="sky-island-waves-3-to-4-layer">
      {roadsGeo && <mesh geometry={roadsGeo} material={vertexColorMat} receiveShadow />}
      {plazaGeo && <mesh geometry={plazaGeo} material={vertexColorMat} receiveShadow />}
      {curbsGeo && <mesh geometry={curbsGeo} material={vertexColorMat} receiveShadow />}
      {walkwaysGeo && <mesh geometry={walkwaysGeo} material={vertexColorMat} receiveShadow />}
      {townHallGeo && <mesh geometry={townHallGeo} material={vertexColorMat} castShadow receiveShadow />}
      {housesGeo && <mesh geometry={housesGeo} material={vertexColorMat} castShadow receiveShadow />}
      {goldenDomesGeo && <mesh geometry={goldenDomesGeo} material={goldenMat} castShadow receiveShadow />}
      {citizenCount > 0 && (
        <instancedMesh
          ref={citizenMeshRef}
          args={[citizenGeo, citizenMat, citizenCount]}
          frustumCulled={false}
        />
      )}
      {propCount > 0 && (
        <instancedMesh
          ref={propMeshRef}
          args={[propGeo, propMat, propCount]}
          frustumCulled={false}
        />
      )}
    </group>
  );
};
