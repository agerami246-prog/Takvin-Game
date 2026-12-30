import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  createInitialPlanetaryBiomeAiState,
  stepPlanetaryBiomeAiInPlace,
  type PlanetaryBiomeAiState,
} from '../utils/biomeEcosystemAiEngine';

export interface OceanAndBiomeEcosystem3DProps {
  planetId: string;
  oceanLevel: number;
  getGroundY: (x: number, z: number) => number;
  anchorX?: number;
  anchorZ?: number;
  timeOfDayRef: React.MutableRefObject<number>;
  graphicsQuality?: 'low' | 'medium' | 'high';
  isAutoLite?: boolean;
  prefersReducedMotion?: boolean;
  isModalOverlayOpen?: boolean;
  onBiomeAiSnapshot?: (snapshot: PlanetaryBiomeAiState) => void;
}

interface SeabedAnchor {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  colorHex: string;
  phase: number;
}

interface PelagicAgent {
  cx: number;
  cz: number;
  radius: number;
  angle: number;
  speed: number;
  depthOffset: number;
  scale: number;
  colorHex: string;
  breachPhase: number;
}

interface TreeInstance {
  x: number;
  y: number;
  z: number;
  trunkHeight: number;
  canopyScale: number;
  rotY: number;
  canopyColorHex: string;
  trunkColorHex: string;
  swayPhase: number;
}

interface BiomePropInstance {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  colorHex: string;
}

interface WildlifeAgent {
  cx: number;
  cz: number;
  radius: number;
  angle: number;
  speed: number;
  scale: number;
  colorHex: string;
  biome: 'forest' | 'desert' | 'alpine' | 'savanna';
}

function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CORAL_PALETTE = ['#14b8a6', '#f472b6', '#fb923c', '#a78bfa', '#38bdf8', '#fbbf24'];
const KELP_PALETTE = ['#0f766e', '#15803d', '#0d9488', '#16a34a'];
const PELAGIC_PALETTE = ['#38bdf8', '#2dd4bf', '#f59e0b', '#60a5fa', '#e0f2fe'];
const FOREST_CANOPY_PALETTE = ['#14532d', '#166534', '#15803d', '#1e7b3c', '#2d6a4f', '#3f6212'];
const ALPINE_CANOPY_PALETTE = ['#1e3a34', '#1b4332', '#2d4f46', '#3a5a40'];
const DESERT_PALM_PALETTE = ['#65a30d', '#84cc16', '#4d7c0f'];
const UNDERGROWTH_PALETTE = ['#228b22', '#3f6212', '#4d7c0f', '#ca8a04', '#0f766e'];
const WILDLIFE_PALETTE = {
  forest: '#b45309',
  desert: '#d97706',
  alpine: '#cbd5e1',
  savanna: '#a16207',
} as const;

/**
 * Ultra-lightweight 7-Draw-Call Living World Ecosystem Layer (InstancedMesh only, 0 extra lights).
 * Anchored directly around the player's actual village & coastline (anchorX, anchorZ) + wider planet:
 * 1. Coastal & Reef Coral Clusters (glows at night via offline AI)
 * 2. Swaying Underwater Kelp & Seagrass Forests
 * 3. Visible Swimming Marine Life (Schools of fish, manta rays & surfacing sea creatures)
 * 4. Dense Multi-Tiered Forest Trunks (clumped real woods, alpine pines, desert oasis palms)
 * 5. Lush Forest Canopies (swaying in wind via offline AI)
 * 6. Forest Floor Undergrowth, Oasis Reeds & Alpine Crags
 * 7. Offline-AI Roaming Terrestrial Wildlife (forest deer, desert gazelles, alpine goats, savanna herds)
 */
export const OceanAndBiomeEcosystem3D: React.FC<OceanAndBiomeEcosystem3DProps> = ({
  planetId,
  oceanLevel,
  getGroundY,
  anchorX = 0,
  anchorZ = 0,
  timeOfDayRef,
  graphicsQuality = 'medium',
  isAutoLite = false,
  prefersReducedMotion = false,
  isModalOverlayOpen = false,
  onBiomeAiSnapshot,
}) => {
  const isLite = graphicsQuality === 'low' || isAutoLite;

  const coralRef = useRef<THREE.InstancedMesh>(null);
  const kelpRef = useRef<THREE.InstancedMesh>(null);
  const pelagicRef = useRef<THREE.InstancedMesh>(null);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const canopyRef = useRef<THREE.InstancedMesh>(null);
  const undergrowthRef = useRef<THREE.InstancedMesh>(null);
  const wildlifeRef = useRef<THREE.InstancedMesh>(null);

  const aiStateRef = useRef<PlanetaryBiomeAiState>(createInitialPlanetaryBiomeAiState());
  const aiTickAccumRef = useRef(0);
  const frameCounterRef = useRef(0);

  // Reusable scratch object (Zero-Allocation in useFrame)
  const dummyObj = useMemo(() => new THREE.Object3D(), []);

  // Deterministic placement centered around the player's real village & coast + outer biomes
  const layout = useMemo(() => {
    const rng = mulberry32(hashSeed(`takvin_eco_v2_${planetId}_${Math.round(anchorX)}_${Math.round(anchorZ)}`));
    const maxCorals = isLite ? 75 : graphicsQuality === 'high' ? 165 : 115;
    const maxKelp = isLite ? 85 : graphicsQuality === 'high' ? 185 : 130;
    const maxPelagic = isLite ? 34 : graphicsQuality === 'high' ? 72 : 50;
    const maxTrees = isLite ? 120 : graphicsQuality === 'high' ? 260 : 185;
    const maxUndergrowth = isLite ? 90 : graphicsQuality === 'high' ? 190 : 135;
    const maxWildlife = isLite ? 22 : graphicsQuality === 'high' ? 48 : 34;

    const corals: SeabedAnchor[] = [];
    const kelps: SeabedAnchor[] = [];
    const pelagics: PelagicAgent[] = [];
    const trees: TreeInstance[] = [];
    const undergrowth: BiomePropInstance[] = [];
    const wildlife: WildlifeAgent[] = [];

    // Sample in two concentric rings around the player's village (near 26..240 & wider 240..560)
    // so both the starting coastline/forest AND distant biomes are richly populated!
    for (let attempt = 0; attempt < 4200; attempt++) {
      if (
        corals.length >= maxCorals &&
        kelps.length >= maxKelp &&
        pelagics.length >= maxPelagic &&
        trees.length >= maxTrees &&
        undergrowth.length >= maxUndergrowth &&
        wildlife.length >= maxWildlife
      ) {
        break;
      }

      const isNearRing = attempt < 2600;
      const angle = rng() * Math.PI * 2;
      const dist = isNearRing
        ? 24 + Math.pow(rng(), 0.72) * 235
        : 220 + rng() * 340;
      const x = anchorX + Math.cos(angle) * dist;
      const z = anchorZ + Math.sin(angle) * dist;
      const y = getGroundY(x, z);
      if (!Number.isFinite(y)) continue;

      const depth = oceanLevel - y;

      // -----------------------------------------------------------
      // 1. REAL LIVING SEA ECOSYSTEM (Shallow Coast -> Deep Reefs)
      // -----------------------------------------------------------
      if (depth >= 0.25 && depth <= 280.0) {
        if (corals.length < maxCorals && depth >= 0.35 && depth <= 190.0) {
          const clusterCount = Math.min(3, maxCorals - corals.length);
          for (let c = 0; c < clusterCount; c++) {
            const ox = c === 0 ? 0 : (rng() - 0.5) * 7.5;
            const oz = c === 0 ? 0 : (rng() - 0.5) * 7.5;
            const cy = getGroundY(x + ox, z + oz);
            const cDepth = oceanLevel - cy;
            if (cDepth >= 0.25 && cDepth <= 210) {
              // Shallow coastal reefs sit right near the shelf; deep abyssal reefs anchor directly on the 10x seabed
              const coralY = cDepth <= 24 ? Math.max(cy + 0.6, oceanLevel - Math.min(cDepth * 0.45, 5.5)) : cy + 1.2;
              corals.push({
                x: x + ox,
                y: coralY,
                z: z + oz,
                scale: 1.15 + rng() * 1.65,
                rotY: rng() * Math.PI * 2,
                colorHex: CORAL_PALETTE[Math.floor(rng() * CORAL_PALETTE.length)],
                phase: rng() * Math.PI * 2,
              });
            }
          }
        }
        if (kelps.length < maxKelp && depth >= 0.55 && depth <= 185.0) {
          const kelpY = depth <= 26 ? Math.max(y + 0.25, oceanLevel - Math.min(depth * 0.6, 6.5)) : y + 0.4;
          kelps.push({
            x,
            y: kelpY,
            z,
            scale: 1.15 + rng() * 1.9,
            rotY: rng() * Math.PI * 2,
            colorHex: KELP_PALETTE[Math.floor(rng() * KELP_PALETTE.length)],
            phase: rng() * Math.PI * 2,
          });
        }
        if (pelagics.length < maxPelagic && depth >= 0.85 && dist < 340) {
          // Spawn a small school (2-3) of visible marine swimmers near the surface
          const schoolSize = Math.min(2, maxPelagic - pelagics.length);
          const baseRadius = 6 + rng() * 16;
          const baseSpeed = (0.32 + rng() * 0.48) * (rng() > 0.5 ? 1 : -1);
          const schoolColor = PELAGIC_PALETTE[Math.floor(rng() * PELAGIC_PALETTE.length)];
          for (let s = 0; s < schoolSize; s++) {
            pelagics.push({
              cx: x + (s === 0 ? 0 : (rng() - 0.5) * 6),
              cz: z + (s === 0 ? 0 : (rng() - 0.5) * 6),
              radius: baseRadius + s * 1.8,
              angle: rng() * Math.PI * 2,
              speed: baseSpeed,
              // Multi-layer ocean fauna: half swim near sunlit surface (-0.15..-2.2), half glide through mid/deep abyss (-4..-38)
              depthOffset: (s === 0 && rng() < 0.6) ? (0.15 + rng() * 1.8) : Math.min(depth - 1.5, 4.5 + rng() * 36.0),
              scale: 1.15 + rng() * 1.35,
              colorHex: schoolColor,
              breachPhase: rng() * Math.PI * 2,
            });
          }
        }
        continue;
      }

      // -----------------------------------------------------------
      // 2. REAL DENSE FORESTS, ALPINE, DESERT & SAVANNA BIOMES
      //    Keep immediate village plaza clear (dist > 46)
      // -----------------------------------------------------------
      const aboveWater = y - oceanLevel;
      if (aboveWater >= 0.9 && dist > 46) {
        const isAlpine = aboveWater >= 17.5;
        const isCoastalDesert = aboveWater < 3.6 && Math.sin(x * 0.015 + z * 0.012) > 0.35;

        if (trees.length < maxTrees) {
          // Clump 4-6 trees together into real, unmistakable forest groves!
          const groveSize = Math.min(isCoastalDesert ? 2 : 5, maxTrees - trees.length);
          for (let g = 0; g < groveSize; g++) {
            const ox = g === 0 ? 0 : (rng() - 0.5) * 16.5;
            const oz = g === 0 ? 0 : (rng() - 0.5) * 16.5;
            const gx = x + ox;
            const gz = z + oz;
            // Ensure grove doesn't intrude on player's central village
            const dVillage = Math.hypot(gx - anchorX, gz - anchorZ);
            if (dVillage < 44) continue;
            const gy = getGroundY(gx, gz);
            if (gy <= oceanLevel + 0.85) continue;

            const palette = isAlpine
              ? ALPINE_CANOPY_PALETTE
              : isCoastalDesert
                ? DESERT_PALM_PALETTE
                : FOREST_CANOPY_PALETTE;
            const trunkH = isCoastalDesert
              ? 3.2 + rng() * 2.1
              : isAlpine
                ? 2.8 + rng() * 2.6
                : 2.6 + rng() * 2.8;
            trees.push({
              x: gx,
              y: gy - 0.15,
              z: gz,
              trunkHeight: trunkH,
              canopyScale: (isCoastalDesert ? 1.1 : 1.45) + rng() * 1.35,
              rotY: rng() * Math.PI * 2,
              canopyColorHex: palette[Math.floor(rng() * palette.length)],
              trunkColorHex: isCoastalDesert ? '#78502b' : '#5c3d24',
              swayPhase: rng() * Math.PI * 2,
            });
          }
        }

        if (undergrowth.length < maxUndergrowth) {
          const bushCount = Math.min(2, maxUndergrowth - undergrowth.length);
          for (let b = 0; b < bushCount; b++) {
            const ox = (rng() - 0.5) * 12;
            const oz = (rng() - 0.5) * 12;
            const bx = x + ox;
            const bz = z + oz;
            if (Math.hypot(bx - anchorX, bz - anchorZ) < 42) continue;
            const by = getGroundY(bx, bz);
            if (by <= oceanLevel + 0.7) continue;
            undergrowth.push({
              x: bx,
              y: by + 0.1,
              z: bz,
              scale: 0.9 + rng() * 1.45,
              rotY: rng() * Math.PI * 2,
              colorHex: UNDERGROWTH_PALETTE[Math.floor(rng() * UNDERGROWTH_PALETTE.length)],
            });
          }
        }

        if (wildlife.length < maxWildlife && dist < 310) {
          const biomeKind: WildlifeAgent['biome'] = isAlpine
            ? 'alpine'
            : isCoastalDesert
              ? 'desert'
              : aboveWater < 11
                ? 'forest'
                : 'savanna';
          wildlife.push({
            cx: x,
            cz: z,
            radius: 7 + rng() * 14,
            angle: rng() * Math.PI * 2,
            speed: (0.22 + rng() * 0.28) * (rng() > 0.5 ? 1 : -1),
            scale: 0.95 + rng() * 0.55,
            colorHex: WILDLIFE_PALETTE[biomeKind],
            biome: biomeKind,
          });
        }
      }
    }

    return { corals, kelps, pelagics, trees, undergrowth, wildlife };
  }, [planetId, oceanLevel, getGroundY, anchorX, anchorZ, isLite, graphicsQuality]);

  // Geometries & Materials (all cleanly disposed on unmount)
  const assets = useMemo(() => {
    const coralGeo = new THREE.DodecahedronGeometry(1.15, 0);
    coralGeo.scale(1.3, 0.78, 1.2);
    const coralMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.6,
      metalness: 0.08,
      emissive: new THREE.Color('#0f766e'),
      emissiveIntensity: 0.22,
    });

    const kelpGeo = new THREE.ConeGeometry(0.45, 3.6, 5);
    kelpGeo.translate(0, 1.8, 0);
    const kelpMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.72,
      metalness: 0.04,
      emissive: new THREE.Color('#065f46'),
      emissiveIntensity: 0.16,
    });

    // Sleek manta-ray / large reef-fish silhouette clearly readable from above water
    const pelagicGeo = new THREE.ConeGeometry(1.05, 2.5, 4);
    pelagicGeo.rotateX(Math.PI / 2);
    pelagicGeo.scale(1.5, 0.34, 1.0);
    const pelagicMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.28,
      metalness: 0.22,
      emissive: new THREE.Color('#0284c7'),
      emissiveIntensity: 0.32,
    });

    // Tree trunk (tapered organic bark cylinder)
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.52, 1.0, 6);
    trunkGeo.translate(0, 0.5, 0);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.92,
      metalness: 0.02,
    });

    // Lush layered forest canopy crown
    const canopyGeo = new THREE.DodecahedronGeometry(1.65, 0);
    canopyGeo.scale(1.18, 1.08, 1.18);
    const canopyMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.84,
      metalness: 0.02,
    });

    // Forest floor undergrowth / fern / shrub mound
    const undergrowthGeo = new THREE.IcosahedronGeometry(1.05, 0);
    undergrowthGeo.scale(1.3, 0.65, 1.2);
    undergrowthGeo.translate(0, 0.45, 0);
    const undergrowthMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.88,
      metalness: 0.02,
    });

    // Stylized grazing terrestrial animal body (deer / gazelle / mountain goat silhouette)
    const wildlifeGeo = new THREE.BoxGeometry(0.85, 0.72, 1.55);
    wildlifeGeo.translate(0, 0.62, 0);
    const wildlifeMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.76,
      metalness: 0.05,
    });

    return {
      coralGeo,
      coralMat,
      kelpGeo,
      kelpMat,
      pelagicGeo,
      pelagicMat,
      trunkGeo,
      trunkMat,
      canopyGeo,
      canopyMat,
      undergrowthGeo,
      undergrowthMat,
      wildlifeGeo,
      wildlifeMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      assets.coralGeo.dispose();
      assets.coralMat.dispose();
      assets.kelpGeo.dispose();
      assets.kelpMat.dispose();
      assets.pelagicGeo.dispose();
      assets.pelagicMat.dispose();
      assets.trunkGeo.dispose();
      assets.trunkMat.dispose();
      assets.canopyGeo.dispose();
      assets.canopyMat.dispose();
      assets.undergrowthGeo.dispose();
      assets.undergrowthMat.dispose();
      assets.wildlifeGeo.dispose();
      assets.wildlifeMat.dispose();
    };
  }, [assets]);

  // Populate initial transforms & colors once
  useEffect(() => {
    const tmpColor = new THREE.Color();

    if (coralRef.current) {
      layout.corals.forEach((c, i) => {
        dummyObj.position.set(c.x, c.y, c.z);
        dummyObj.rotation.set(0, c.rotY, 0);
        dummyObj.scale.setScalar(c.scale);
        dummyObj.updateMatrix();
        coralRef.current!.setMatrixAt(i, dummyObj.matrix);
        tmpColor.set(c.colorHex);
        coralRef.current!.setColorAt(i, tmpColor);
      });
      coralRef.current.instanceMatrix.needsUpdate = true;
      if (coralRef.current.instanceColor) coralRef.current.instanceColor.needsUpdate = true;
    }

    if (kelpRef.current) {
      layout.kelps.forEach((k, i) => {
        dummyObj.position.set(k.x, k.y, k.z);
        dummyObj.rotation.set(0, k.rotY, 0);
        dummyObj.scale.set(k.scale * 0.85, k.scale, k.scale * 0.85);
        dummyObj.updateMatrix();
        kelpRef.current!.setMatrixAt(i, dummyObj.matrix);
        tmpColor.set(k.colorHex);
        kelpRef.current!.setColorAt(i, tmpColor);
      });
      kelpRef.current.instanceMatrix.needsUpdate = true;
      if (kelpRef.current.instanceColor) kelpRef.current.instanceColor.needsUpdate = true;
    }

    if (pelagicRef.current) {
      layout.pelagics.forEach((p, i) => {
        tmpColor.set(p.colorHex);
        pelagicRef.current!.setColorAt(i, tmpColor);
      });
      if (pelagicRef.current.instanceColor) pelagicRef.current.instanceColor.needsUpdate = true;
    }

    if (trunkRef.current && canopyRef.current) {
      layout.trees.forEach((tr, i) => {
        dummyObj.position.set(tr.x, tr.y, tr.z);
        dummyObj.rotation.set(0, tr.rotY, 0);
        dummyObj.scale.set(1, tr.trunkHeight, 1);
        dummyObj.updateMatrix();
        trunkRef.current!.setMatrixAt(i, dummyObj.matrix);
        tmpColor.set(tr.trunkColorHex);
        trunkRef.current!.setColorAt(i, tmpColor);

        dummyObj.position.set(tr.x, tr.y + tr.trunkHeight + tr.canopyScale * 0.55, tr.z);
        dummyObj.rotation.set(0, tr.rotY, 0);
        dummyObj.scale.setScalar(tr.canopyScale);
        dummyObj.updateMatrix();
        canopyRef.current!.setMatrixAt(i, dummyObj.matrix);
        tmpColor.set(tr.canopyColorHex);
        canopyRef.current!.setColorAt(i, tmpColor);
      });
      trunkRef.current.instanceMatrix.needsUpdate = true;
      if (trunkRef.current.instanceColor) trunkRef.current.instanceColor.needsUpdate = true;
      canopyRef.current.instanceMatrix.needsUpdate = true;
      if (canopyRef.current.instanceColor) canopyRef.current.instanceColor.needsUpdate = true;
    }

    if (undergrowthRef.current) {
      layout.undergrowth.forEach((u, i) => {
        dummyObj.position.set(u.x, u.y, u.z);
        dummyObj.rotation.set(0, u.rotY, 0);
        dummyObj.scale.setScalar(u.scale);
        dummyObj.updateMatrix();
        undergrowthRef.current!.setMatrixAt(i, dummyObj.matrix);
        tmpColor.set(u.colorHex);
        undergrowthRef.current!.setColorAt(i, tmpColor);
      });
      undergrowthRef.current.instanceMatrix.needsUpdate = true;
      if (undergrowthRef.current.instanceColor) undergrowthRef.current.instanceColor.needsUpdate = true;
    }

    if (wildlifeRef.current) {
      layout.wildlife.forEach((w, i) => {
        tmpColor.set(w.colorHex);
        wildlifeRef.current!.setColorAt(i, tmpColor);
      });
      if (wildlifeRef.current.instanceColor) wildlifeRef.current.instanceColor.needsUpdate = true;
    }
  }, [layout, dummyObj]);

  // Animate living sea creatures, ocean kelp, and offline-AI terrestrial wildlife
  useFrame((state, delta) => {
    if (prefersReducedMotion || isModalOverlayOpen) return;
    frameCounterRef.current += 1;
    if (isLite ? frameCounterRef.current % 3 !== 0 : frameCounterRef.current % 2 !== 0) return;

    const dt = Math.min(delta, 0.1);
    const t = state.clock.elapsedTime;

    // Step offline 5-biome food-web AI every ~1.5s
    aiTickAccumRef.current += dt;
    if (aiTickAccumRef.current >= 3.5) {
      const stepDt = aiTickAccumRef.current;
      aiTickAccumRef.current = 0;
      const ai = stepPlanetaryBiomeAiInPlace(aiStateRef.current, {
        timeOfDayHours: timeOfDayRef.current || 12,
        dtSec: stepDt,
        oceanCoverage: 0.58,
        forestCoverage: 0.68,
      });
      assets.coralMat.emissiveIntensity = 0.2 + ai.sea.nightGlowIntensity * 0.48;
      assets.pelagicMat.emissiveIntensity = 0.28 + ai.sea.nightGlowIntensity * 0.52;
      if (onBiomeAiSnapshot) {
        onBiomeAiSnapshot(ai);
      }
    }

    const seaMotion = aiStateRef.current.sea.motionEnergy;
    const landMotion = aiStateRef.current.forest.motionEnergy;

    // 1. Swim pelagic marine life near the surface (occasionally breaching slightly above waves)
    if (pelagicRef.current && layout.pelagics.length > 0) {
      for (let i = 0; i < layout.pelagics.length; i++) {
        const p = layout.pelagics[i];
        const ang = p.angle + t * p.speed * seaMotion;
        const px = p.cx + Math.cos(ang) * p.radius;
        const pz = p.cz + Math.sin(ang) * p.radius;
        const breach = Math.max(0, Math.sin(t * 1.15 + p.breachPhase) - 0.72) * 1.35;
        const py = oceanLevel - p.depthOffset + Math.sin(t * 2.2 + i) * 0.18 + breach;
        const tangentYaw = -ang + (p.speed >= 0 ? Math.PI : 0);
        dummyObj.position.set(px, py, pz);
        dummyObj.rotation.set(
          Math.sin(t * 2.6 + i) * 0.1 + breach * 0.25,
          tangentYaw,
          Math.cos(t * 2.0 + i) * 0.12,
        );
        dummyObj.scale.setScalar(p.scale);
        dummyObj.updateMatrix();
        pelagicRef.current.setMatrixAt(i, dummyObj.matrix);
      }
      pelagicRef.current.instanceMatrix.needsUpdate = true;
    }

    // 2. Roaming offline-AI terrestrial wildlife (forest, desert, alpine, savanna)
    if (wildlifeRef.current && layout.wildlife.length > 0 && frameCounterRef.current % 2 === 0) {
      for (let i = 0; i < layout.wildlife.length; i++) {
        const w = layout.wildlife[i];
        const ang = w.angle + t * w.speed * landMotion;
        const wx = w.cx + Math.cos(ang) * w.radius;
        const wz = w.cz + Math.sin(ang) * w.radius;
        const wy = getGroundY(wx, wz);
        if (!Number.isFinite(wy) || wy < oceanLevel + 0.5) continue;
        const hop = Math.abs(Math.sin(t * 4.2 + i)) * 0.16;
        const yaw = -ang + (w.speed >= 0 ? Math.PI : 0);
        dummyObj.position.set(wx, wy + hop, wz);
        dummyObj.rotation.set(0, yaw, 0);
        dummyObj.scale.setScalar(w.scale);
        dummyObj.updateMatrix();
        wildlifeRef.current.setMatrixAt(i, dummyObj.matrix);
      }
      wildlifeRef.current.instanceMatrix.needsUpdate = true;
    }

    // 3. Gentle ocean current sway on kelp (every 3rd frame to keep CPU near 0%)
    if (kelpRef.current && layout.kelps.length > 0 && frameCounterRef.current % 3 === 0) {
      for (let i = 0; i < layout.kelps.length; i++) {
        const k = layout.kelps[i];
        const sway = Math.sin(t * 1.45 * seaMotion + k.phase) * 0.18;
        dummyObj.position.set(k.x, k.y, k.z);
        dummyObj.rotation.set(sway, k.rotY, sway * 0.7);
        dummyObj.scale.set(k.scale * 0.85, k.scale, k.scale * 0.85);
        dummyObj.updateMatrix();
        kelpRef.current.setMatrixAt(i, dummyObj.matrix);
      }
      kelpRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="ocean_and_biome_ecosystem_3d">
      {layout.corals.length > 0 && (
        <instancedMesh
          ref={coralRef}
          args={[assets.coralGeo, assets.coralMat, layout.corals.length]}
          frustumCulled={false}
          renderOrder={1}
        />
      )}
      {layout.kelps.length > 0 && (
        <instancedMesh
          ref={kelpRef}
          args={[assets.kelpGeo, assets.kelpMat, layout.kelps.length]}
          frustumCulled={false}
          renderOrder={1}
        />
      )}
      {layout.pelagics.length > 0 && (
        <instancedMesh
          ref={pelagicRef}
          args={[assets.pelagicGeo, assets.pelagicMat, layout.pelagics.length]}
          frustumCulled={false}
          renderOrder={2}
        />
      )}
      {layout.trees.length > 0 && (
        <>
          <instancedMesh
            ref={trunkRef}
            args={[assets.trunkGeo, assets.trunkMat, layout.trees.length]}
            frustumCulled={false}
          />
          <instancedMesh
            ref={canopyRef}
            args={[assets.canopyGeo, assets.canopyMat, layout.trees.length]}
            frustumCulled={false}
          />
        </>
      )}
      {layout.undergrowth.length > 0 && (
        <instancedMesh
          ref={undergrowthRef}
          args={[assets.undergrowthGeo, assets.undergrowthMat, layout.undergrowth.length]}
          frustumCulled={false}
        />
      )}
      {layout.wildlife.length > 0 && (
        <instancedMesh
          ref={wildlifeRef}
          args={[assets.wildlifeGeo, assets.wildlifeMat, layout.wildlife.length]}
          frustumCulled={false}
        />
      )}
    </group>
  );
};
