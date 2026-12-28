import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  getCitySectSpec,
  type CitySectId,
  type WorldDiplomacySnapshot,
} from '../utils/worldDiplomacyAndSectsEngine';

export interface PlanetDiplomacyAndSects3DProps {
  snapshot: WorldDiplomacySnapshot;
  settlementRadius?: number;
  showWorldOverlay?: boolean;
}

const MAX_BORDER_RINGS = 50;
const MAX_CARAVANS = 16;
const MAX_RITUAL_MOTES = 12;

const SHRINE_ANGLES: readonly number[] = [
  Math.PI * 0.22,
  Math.PI * 0.92,
  Math.PI * 1.58,
];

// Pre-allocated scratch helpers for strictly zero-allocation useFrame updates
const _scratchObj = new THREE.Object3D();
const _scratchPos = new THREE.Vector3();
const _scratchNextPos = new THREE.Vector3();
const _scratchColor = new THREE.Color();
const _scratchTint = new THREE.Color();
const _scratchMoteColor = new THREE.Color();

function finiteOr(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export const PlanetDiplomacyAndSects3D: React.FC<PlanetDiplomacyAndSects3DProps> = ({
  snapshot,
  settlementRadius = 56,
  showWorldOverlay = true,
}) => {
  const ringsMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const caravansMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const motesMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const spireRefs = useRef<Array<THREE.Mesh | null>>([null, null, null]);
  const haloRefs = useRef<Array<THREE.Mesh | null>>([null, null, null]);

  const safeSettlementRadius = Math.max(18, finiteOr(settlementRadius, 56));

  const dominantSectSpec = useMemo(() => {
    const sectId: CitySectId = snapshot.dominantSect?.id ?? 'dao_celestial';
    return getCitySectSpec(sectId);
  }, [snapshot.dominantSect]);

  const visibleEntries = useMemo(
    () => snapshot.entries.slice(0, MAX_BORDER_RINGS),
    [snapshot.entries]
  );

  const visibleCaravans = useMemo(
    () => snapshot.caravans.slice(0, MAX_CARAVANS),
    [snapshot.caravans]
  );

  const settlementAnchor = useMemo(() => {
    if (visibleCaravans.length > 0) {
      const c = visibleCaravans[0];
      return {
        x: finiteOr(c.fromX, 0),
        y: finiteOr(c.fromY, 0),
        z: finiteOr(c.fromZ, 0),
      };
    }
    if (visibleEntries.length > 0) {
      const e = visibleEntries[0];
      return {
        x: finiteOr(e.x, 0),
        y: finiteOr(e.y, 0),
        z: finiteOr(e.z, 0),
      };
    }
    return { x: 0, y: 0, z: 0 };
  }, [visibleCaravans, visibleEntries]);

  const shrinePlacements = useMemo(() => {
    const ringDist = safeSettlementRadius * 0.92;
    return SHRINE_ANGLES.map((angle, idx) => ({
      id: `sect-shrine-${idx}`,
      x: settlementAnchor.x + Math.cos(angle) * ringDist,
      y: settlementAnchor.y,
      z: settlementAnchor.z + Math.sin(angle) * ringDist,
      yaw: -angle + Math.PI * 0.5,
      phase: idx * 2.1,
    }));
  }, [safeSettlementRadius, settlementAnchor.x, settlementAnchor.y, settlementAnchor.z]);

  // Shared geometries (disposed cleanly on unmount)
  const geometries = useMemo(() => {
    const borderRing = new THREE.RingGeometry(15.5, 19.2, 28);
    borderRing.rotateX(-Math.PI / 2);

    const caravanVessel = new THREE.ConeGeometry(1.75, 5.4, 5);
    caravanVessel.rotateX(Math.PI / 2);

    const ritualMote = new THREE.OctahedronGeometry(0.45, 0);

    const shrineBaseLower = new THREE.CylinderGeometry(3.4, 4.1, 0.9, 8);
    const shrineBaseUpper = new THREE.CylinderGeometry(2.55, 2.95, 0.65, 8);
    const shrineTrimCollar = new THREE.CylinderGeometry(2.75, 2.85, 0.2, 8);
    const shrinePillar = new THREE.CylinderGeometry(0.24, 0.3, 2.9, 6);
    const shrineObelisk = new THREE.CylinderGeometry(0.22, 1.05, 5.4, 6);
    const shrineApex = new THREE.OctahedronGeometry(0.88, 0);
    const shrineHalo = new THREE.TorusGeometry(1.65, 0.11, 8, 22);

    return {
      borderRing,
      caravanVessel,
      ritualMote,
      shrineBaseLower,
      shrineBaseUpper,
      shrineTrimCollar,
      shrinePillar,
      shrineObelisk,
      shrineApex,
      shrineHalo,
    };
  }, []);

  // Shared materials (disposed cleanly on unmount)
  const materials = useMemo(() => {
    const borderRingMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const caravanMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#38bdf8',
      emissiveIntensity: 0.7,
      roughness: 0.25,
      metalness: 0.55,
    });

    const ritualMoteMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.9,
      metalness: 0.08,
      flatShading: true,
    });

    const pillarMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.78,
      metalness: 0.14,
    });

    const trimMat = new THREE.MeshStandardMaterial({
      color: dominantSectSpec.trimHex,
      emissive: dominantSectSpec.trimHex,
      emissiveIntensity: 0.45,
      roughness: 0.32,
      metalness: 0.72,
    });

    const spireMat = new THREE.MeshStandardMaterial({
      color: dominantSectSpec.primaryHex,
      emissive: dominantSectSpec.primaryHex,
      emissiveIntensity: 1.05,
      roughness: 0.18,
      metalness: 0.25,
      flatShading: true,
    });

    const apexMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: dominantSectSpec.trimHex,
      emissiveIntensity: 1.45,
      roughness: 0.14,
      metalness: 0.35,
    });

    return {
      borderRingMat,
      caravanMat,
      ritualMoteMat,
      stoneMat,
      pillarMat,
      trimMat,
      spireMat,
      apexMat,
    };
  }, [dominantSectSpec.primaryHex, dominantSectSpec.trimHex]);

  useEffect(() => {
    return () => {
      Object.values(geometries).forEach((geo) => geo.dispose());
    };
  }, [geometries]);

  useEffect(() => {
    return () => {
      Object.values(materials).forEach((mat) => mat.dispose());
    };
  }, [materials]);

  // Populate static city territory border rings and caravan colors when snapshot changes
  useEffect(() => {
    const ringMesh = ringsMeshRef.current;
    if (ringMesh) {
      const count = showWorldOverlay ? visibleEntries.length : 0;
      ringMesh.count = count;
      for (let i = 0; i < count; i += 1) {
        const entry = visibleEntries[i];
        const isNeutral = entry.stance === 'neutral';
        const ringScale =
          entry.stance === 'war' ? 1.12 : entry.stance === 'allied' ? 1.05 : isNeutral ? 0.88 : 1.0;

        _scratchObj.position.set(
          finiteOr(entry.x, 0),
          finiteOr(entry.y, 0) + 0.42,
          finiteOr(entry.z, 0)
        );
        _scratchObj.rotation.set(0, 0, 0);
        _scratchObj.scale.set(ringScale, 1, ringScale);
        _scratchObj.updateMatrix();
        ringMesh.setMatrixAt(i, _scratchObj.matrix);

        _scratchColor.set(entry.borderHex);
        if (isNeutral) {
          _scratchColor.multiplyScalar(0.55);
        }
        ringMesh.setColorAt(i, _scratchColor);
      }
      ringMesh.instanceMatrix.needsUpdate = true;
      if (ringMesh.instanceColor) {
        ringMesh.instanceColor.needsUpdate = true;
      }
    }
  }, [showWorldOverlay, visibleEntries]);

  useEffect(() => {
    const caravanMesh = caravansMeshRef.current;
    if (caravanMesh) {
      const count = showWorldOverlay ? visibleCaravans.length : 0;
      caravanMesh.count = count;
      _scratchTint.set('#38bdf8');
      for (let i = 0; i < count; i += 1) {
        const caravan = visibleCaravans[i];
        _scratchColor.set(caravan.colorHex).lerp(_scratchTint, 0.22);
        caravanMesh.setColorAt(i, _scratchColor);
      }
      if (caravanMesh.instanceColor) {
        caravanMesh.instanceColor.needsUpdate = true;
      }
    }
  }, [showWorldOverlay, visibleCaravans]);

  useEffect(() => {
    const moteMesh = motesMeshRef.current;
    if (!moteMesh) return;
    moteMesh.count = MAX_RITUAL_MOTES;
    _scratchColor.set(dominantSectSpec.primaryHex);
    _scratchTint.set(dominantSectSpec.trimHex);
    for (let i = 0; i < MAX_RITUAL_MOTES; i += 1) {
      _scratchMoteColor.copy(_scratchColor).lerp(_scratchTint, (i % 4) / 3);
      moteMesh.setColorAt(i, _scratchMoteColor);
    }
    if (moteMesh.instanceColor) {
      moteMesh.instanceColor.needsUpdate = true;
    }
  }, [dominantSectSpec.primaryHex, dominantSectSpec.trimHex]);

  useFrame((state) => {
    const elapsed = state.clock.elapsedTime;

    // 1. Subtle pulse for active alliance/war territory border rings (zero allocations)
    const ringMesh = ringsMeshRef.current;
    if (ringMesh && showWorldOverlay && visibleEntries.length > 0) {
      for (let i = 0; i < visibleEntries.length; i += 1) {
        const entry = visibleEntries[i];
        const isWar = entry.stance === 'war';
        const isNeutral = entry.stance === 'neutral';
        const baseScale = isWar ? 1.12 : entry.stance === 'allied' ? 1.05 : isNeutral ? 0.88 : 1.0;
        const pulseAmp = isWar ? 0.075 : isNeutral ? 0.0 : 0.035;
        const pulseSpeed = isWar ? 3.2 : 1.6;
        const s = baseScale + Math.sin(elapsed * pulseSpeed + i * 0.7) * pulseAmp;

        _scratchObj.position.set(
          finiteOr(entry.x, 0),
          finiteOr(entry.y, 0) + 0.42,
          finiteOr(entry.z, 0)
        );
        _scratchObj.rotation.set(0, elapsed * (isWar ? -0.35 : 0.18), 0);
        _scratchObj.scale.set(s, 1, s);
        _scratchObj.updateMatrix();
        ringMesh.setMatrixAt(i, _scratchObj.matrix);
      }
      ringMesh.instanceMatrix.needsUpdate = true;
    }

    // 2. Diplomatic envoy caravans gliding along elevated parabolic arcs (zero allocations)
    const caravanMesh = caravansMeshRef.current;
    if (caravanMesh && showWorldOverlay && visibleCaravans.length > 0) {
      for (let i = 0; i < visibleCaravans.length; i += 1) {
        const arc = visibleCaravans[i];
        const speed = Math.max(0.02, finiteOr(arc.speed, 0.2));
        const phase = finiteOr(arc.phase, 0);
        const rawT = (elapsed * speed * 0.45 + phase) % 1;
        const t = rawT < 0 ? rawT + 1 : rawT;
        const tNext = Math.min(1, t + 0.015);

        const fx = finiteOr(arc.fromX, 0);
        const fy = finiteOr(arc.fromY, 0);
        const fz = finiteOr(arc.fromZ, 0);
        const tx = finiteOr(arc.toX, 0);
        const ty = finiteOr(arc.toY, 0);
        const tz = finiteOr(arc.toZ, 0);

        const dx = tx - fx;
        const dz = tz - fz;
        const horizDist = Math.hypot(dx, dz);
        const arcHeight = THREE.MathUtils.clamp(horizDist * 0.14, 14, 92);

        const curY = fy + (ty - fy) * t + 4 * t * (1 - t) * arcHeight + 4.5;
        const nextY = fy + (ty - fy) * tNext + 4 * tNext * (1 - tNext) * arcHeight + 4.5;

        _scratchPos.set(fx + dx * t, curY, fz + dz * t);
        _scratchNextPos.set(fx + dx * tNext, nextY, fz + dz * tNext);

        _scratchObj.position.copy(_scratchPos);
        _scratchObj.lookAt(_scratchNextPos);
        const vesselScale = 0.85 + Math.sin(t * Math.PI) * 0.3;
        _scratchObj.scale.setScalar(vesselScale);
        _scratchObj.updateMatrix();
        caravanMesh.setMatrixAt(i, _scratchObj.matrix);
      }
      caravanMesh.instanceMatrix.needsUpdate = true;
    }

    // 3. Animate sect temple apex crystals, halos, and rising ritual motes (zero allocations)
    for (let sIdx = 0; sIdx < shrinePlacements.length; sIdx += 1) {
      const shrine = shrinePlacements[sIdx];
      const apex = spireRefs.current[sIdx];
      if (apex) {
        apex.position.y = 7.75 + Math.sin(elapsed * 2.1 + shrine.phase) * 0.35;
        apex.rotation.y = elapsed * 1.15 + shrine.phase;
      }
      const halo = haloRefs.current[sIdx];
      if (halo) {
        halo.rotation.z = elapsed * 0.75 + shrine.phase;
        halo.rotation.x = Math.PI * 0.45 + Math.sin(elapsed * 1.2 + shrine.phase) * 0.14;
      }
    }

    const moteMesh = motesMeshRef.current;
    if (moteMesh) {
      const shrineCount = shrinePlacements.length;
      for (let i = 0; i < MAX_RITUAL_MOTES; i += 1) {
        const shrine = shrinePlacements[i % shrineCount];
        const localIdx = Math.floor(i / shrineCount);
        const cycle = (elapsed * 0.28 + localIdx * 0.25 + shrine.phase * 0.17) % 1;
        const orbitAngle = elapsed * 1.25 + i * 1.57;
        const orbitRadius = 1.45 + Math.sin(cycle * Math.PI) * 0.85;
        const moteScale = Math.sin(cycle * Math.PI) * 0.95 + 0.12;

        _scratchObj.position.set(
          shrine.x + Math.cos(orbitAngle) * orbitRadius,
          shrine.y + 1.6 + cycle * 7.8,
          shrine.z + Math.sin(orbitAngle) * orbitRadius
        );
        _scratchObj.rotation.set(elapsed * 1.6 + i, elapsed * 1.2 + i, 0);
        _scratchObj.scale.setScalar(moteScale);
        _scratchObj.updateMatrix();
        moteMesh.setMatrixAt(i, _scratchObj.matrix);
      }
      moteMesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="planet-diplomacy-and-sects-3d">
      {/* 1. Alliance & War Territory Border Rings (InstancedMesh, max 50) */}
      <instancedMesh
        ref={ringsMeshRef}
        args={[geometries.borderRing, materials.borderRingMat, MAX_BORDER_RINGS]}
        visible={showWorldOverlay && visibleEntries.length > 0}
        frustumCulled={false}
        renderOrder={3}
      />

      {/* 2. Diplomatic Envoy Caravans along elevated parabolic arcs (InstancedMesh, max 16) */}
      <instancedMesh
        ref={caravansMeshRef}
        args={[geometries.caravanVessel, materials.caravanMat, MAX_CARAVANS]}
        visible={showWorldOverlay && visibleCaravans.length > 0}
        frustumCulled={false}
      />

      {/* 3. Outer Cultural District Sect Shrines (3 compact stylized temples, zero central clutter) */}
      <group name="city-district-sect-temples">
        {shrinePlacements.map((shrine, idx) => (
          <group
            key={shrine.id}
            position={[shrine.x, shrine.y, shrine.z]}
            rotation={[0, shrine.yaw, 0]}
          >
            {/* Carved stone stepped plinth */}
            <mesh
              geometry={geometries.shrineBaseLower}
              material={materials.stoneMat}
              position={[0, 0.45, 0]}
            />
            <mesh
              geometry={geometries.shrineBaseUpper}
              material={materials.stoneMat}
              position={[0, 1.2, 0]}
            />
            {/* Metallic ideological trim collar */}
            <mesh
              geometry={geometries.shrineTrimCollar}
              material={materials.trimMat}
              position={[0, 1.56, 0]}
            />

            {/* 4 flanking shrine columns */}
            {[0, 1, 2, 3].map((pIdx) => {
              const pAngle = (pIdx / 4) * Math.PI * 2 + Math.PI / 4;
              return (
                <mesh
                  key={`${shrine.id}-pillar-${pIdx}`}
                  geometry={geometries.shrinePillar}
                  material={materials.pillarMat}
                  position={[Math.cos(pAngle) * 2.05, 2.95, Math.sin(pAngle) * 2.05]}
                />
              );
            })}

            {/* Central glowing obelisk spire */}
            <mesh
              geometry={geometries.shrineObelisk}
              material={materials.spireMat}
              position={[0, 4.3, 0]}
            />

            {/* Rotating ideological halo */}
            <mesh
              ref={(el) => {
                haloRefs.current[idx] = el;
              }}
              geometry={geometries.shrineHalo}
              material={materials.trimMat}
              position={[0, 5.75, 0]}
              rotation={[Math.PI * 0.45, 0, 0]}
            />

            {/* Levitating apex crystal */}
            <mesh
              ref={(el) => {
                spireRefs.current[idx] = el;
              }}
              geometry={geometries.shrineApex}
              material={materials.apexMat}
              position={[0, 7.75, 0]}
            />
          </group>
        ))}

        {/* Rising ritual motes shared across all sect temples (single InstancedMesh, max 12) */}
        <instancedMesh
          ref={motesMeshRef}
          args={[geometries.ritualMote, materials.ritualMoteMat, MAX_RITUAL_MOTES]}
          frustumCulled={false}
        />
      </group>
    </group>
  );
};

export default PlanetDiplomacyAndSects3D;
