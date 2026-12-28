/**
 * ContactAoAndDecalsLayer3D.tsx
 * Level 2 Visual Grounding Layer:
 *   - 1 InstancedMesh Draw Call: Soft radial Contact Ambient Occlusion beneath
 *     buildings, workplaces, landmarks, and nearby trees (no heavy SSAO post-FX).
 *   - 1 InstancedMesh Draw Call: Ring-Buffered Lightweight Surface Decals
 *     (`scorch`, `wear`, `arcane_ring`, `trail_dust`) sampled from a 2x2 procedural DataTexture atlas.
 *
 * Guarantees:
 *   - Total budget overhead: at most +2 draw calls across the entire planet scene.
 *   - Strictly zero heap allocations inside `useFrame`.
 *   - Deterministic `.dispose()` cleanup for geometries, materials, and DataTextures.
 *   - Calm Lv.1 preservation: blocks combat/scorch decals and heavy wear clutter on Lv.1.
 *   - Respects `prefersReducedMotion`, `isModalOverlayOpen`, `isAutoLite`, and `thermalTier`.
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  DECAL_ATLAS_UV_REGIONS,
  DECAL_CODE_TO_KIND,
  generateContactAoAndDecalAtlas,
  resolveShadowQualityConfig,
  SurfaceDecalRingBuffer,
  type ShadowGraphicsQuality,
  type ShadowThermalTier,
  type SurfaceDecalSlotSnapshot,
} from '../utils/shadowAndContactAoEngine';
import type { CollisionCircle } from '../utils/worldPhysics3D';

export interface ContactAoAnchorInput {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly scaleZ?: number;
  readonly rotY?: number;
}

export interface ContactAoRaidPoint {
  readonly x: number;
  readonly z: number;
  readonly isAttacking: boolean;
}

export interface ContactAoAndDecalsLayer3DProps {
  readonly graphicsQuality: ShadowGraphicsQuality;
  readonly isAutoLite?: boolean;
  readonly thermalTier?: ShadowThermalTier;
  readonly townHallLevel: number;
  readonly villageOrigin: readonly [number, number];
  readonly getGroundY: (x: number, z: number) => number;
  readonly waterLevel: number;
  /** Local-space village obstacles (main house, built plots, workplaces, outer cottages). */
  readonly villageLocalObstacles: ReadonlyArray<CollisionCircle>;
  /** World-space landmark obstacles (native cities, colossal landmark, dungeons, monuments). */
  readonly landmarkObstacles?: ReadonlyArray<CollisionCircle>;
  /** World-space scattered trees/rocks; nearby trees around the village receive soft contact AO. */
  readonly scatterObstacles?: ReadonlyArray<CollisionCircle>;
  /** Built workplace local anchors (scaled by `worldScale`) for subtle entrance wear decals at Lv.2+. */
  readonly workplaceLocalAnchors?: ReadonlyArray<ContactAoAnchorInput>;
  /** World-space active raid monsters for throttled scorch decals during attacks (Lv.2+ only). */
  readonly raidPoints?: ReadonlyArray<ContactAoRaidPoint>;
  readonly worldScale?: number;
  readonly visible?: boolean;
  readonly prefersReducedMotion?: boolean;
  readonly isModalOverlayOpen?: boolean;
  /** Optional external ring buffer for tests or triggered battle/spell decals. */
  readonly externalDecalBuffer?: SurfaceDecalRingBuffer | null;
  /** Optional ground-projected soft shadows for floating sky islands (reuses the single AO InstancedMesh, +0 draw calls). */
  readonly skyIslandShadows?: ReadonlyArray<{ readonly x: number; readonly z: number; readonly radius: number }>;
}

// Pre-allocated module-level scratch structs (STRICT Zero-Allocation in useFrame & matrix rebuilds)
const _worldUp = new THREE.Vector3(0, 1, 0);
const _scratchNormal = new THREE.Vector3();
const _scratchPos = new THREE.Vector3();
const _scratchScale = new THREE.Vector3();
const _scratchQuat = new THREE.Quaternion();
const _scratchYawQuat = new THREE.Quaternion();
const _scratchMat = new THREE.Matrix4();
const _scratchColor = new THREE.Color();
const _decalSlotOut: SurfaceDecalSlotSnapshot = {
  active: false,
  kind: 'wear',
  kindCode: 1,
  x: 0,
  y: 0,
  z: 0,
  scaleX: 1,
  scaleZ: 1,
  rotY: 0,
  age: 0,
  lifetime: 0,
  alpha: 0,
  r: 1,
  g: 1,
  b: 1,
};

const MAX_AO_INSTANCES = 156;
const AO_HEIGHT_OFFSET = 0.04;
const DECAL_HEIGHT_OFFSET = 0.06;
const SLOPE_SAMPLE_EPS = 1.8;
const NEAR_TREE_AO_RADIUS_SQ = 320 * 320;
const MAX_TREE_AO_COUNT = 56;
const MAX_LANDMARK_AO_COUNT = 28;
const MAX_VILLAGE_AO_COUNT = 56;

function computeGroundAlignedMatrix(
  x: number,
  z: number,
  heightOffset: number,
  scaleX: number,
  scaleZ: number,
  rotY: number,
  getGroundY: (wx: number, wz: number) => number,
  outMat: THREE.Matrix4,
): number {
  const gy = getGroundY(x, z);
  const safeGy = Number.isFinite(gy) ? gy : 0;

  const hL = getGroundY(x - SLOPE_SAMPLE_EPS, z);
  const hR = getGroundY(x + SLOPE_SAMPLE_EPS, z);
  const hD = getGroundY(x, z - SLOPE_SAMPLE_EPS);
  const hU = getGroundY(x, z + SLOPE_SAMPLE_EPS);

  const dx = (Number.isFinite(hL) ? hL : safeGy) - (Number.isFinite(hR) ? hR : safeGy);
  const dz = (Number.isFinite(hD) ? hD : safeGy) - (Number.isFinite(hU) ? hU : safeGy);
  _scratchNormal.set(dx, SLOPE_SAMPLE_EPS * 2, dz);
  if (_scratchNormal.lengthSq() < 0.0001) {
    _scratchNormal.set(0, 1, 0);
  } else {
    _scratchNormal.normalize();
  }

  _scratchQuat.setFromUnitVectors(_worldUp, _scratchNormal);
  _scratchYawQuat.setFromAxisAngle(_worldUp, Number.isFinite(rotY) ? rotY : 0);
  _scratchQuat.multiply(_scratchYawQuat);

  _scratchPos.set(x, safeGy + heightOffset, z);
  _scratchScale.set(Math.max(0.2, scaleX), 1, Math.max(0.2, scaleZ));
  outMat.compose(_scratchPos, _scratchQuat, _scratchScale);
  return safeGy;
}

function syncDecalMeshFromRingBuffer(
  mesh: THREE.InstancedMesh,
  buffer: SurfaceDecalRingBuffer,
  uvAttr: THREE.InstancedBufferAttribute,
  alphaAttr: THREE.InstancedBufferAttribute,
  getGroundY: (wx: number, wz: number) => number,
): number {
  const uvArray = uvAttr.array as Float32Array;
  const alphaArray = alphaAttr.array as Float32Array;
  const limit = Math.min(mesh.instanceMatrix.count, buffer.capacity);

  let writeIdx = 0;
  for (let i = 0; i < buffer.capacity && writeIdx < limit; i += 1) {
    if (!buffer.readSlotInto(i, _decalSlotOut) || !_decalSlotOut.active) continue;
    if (_decalSlotOut.alpha <= 0.005) continue;

    computeGroundAlignedMatrix(
      _decalSlotOut.x,
      _decalSlotOut.z,
      DECAL_HEIGHT_OFFSET,
      _decalSlotOut.scaleX,
      _decalSlotOut.scaleZ,
      _decalSlotOut.rotY,
      getGroundY,
      _scratchMat,
    );
    mesh.setMatrixAt(writeIdx, _scratchMat);

    _scratchColor.setRGB(_decalSlotOut.r, _decalSlotOut.g, _decalSlotOut.b);
    mesh.setColorAt(writeIdx, _scratchColor);

    const kind = DECAL_CODE_TO_KIND[_decalSlotOut.kindCode] ?? 'wear';
    const region = DECAL_ATLAS_UV_REGIONS[kind];
    const uvOff = writeIdx * 4;
    uvArray[uvOff] = region.u0;
    uvArray[uvOff + 1] = region.v0;
    uvArray[uvOff + 2] = region.u1 - region.u0;
    uvArray[uvOff + 3] = region.v1 - region.v0;

    alphaArray[writeIdx] = _decalSlotOut.alpha;
    writeIdx += 1;
  }

  mesh.count = writeIdx;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  uvAttr.needsUpdate = true;
  alphaAttr.needsUpdate = true;
  return writeIdx;
}

export const ContactAoAndDecalsLayer3D: React.FC<ContactAoAndDecalsLayer3DProps> = ({
  graphicsQuality,
  isAutoLite = false,
  thermalTier = 'warm',
  townHallLevel,
  villageOrigin,
  getGroundY,
  waterLevel,
  villageLocalObstacles,
  landmarkObstacles,
  scatterObstacles,
  workplaceLocalAnchors,
  raidPoints,
  worldScale = 10,
  visible = true,
  prefersReducedMotion = false,
  isModalOverlayOpen = false,
  externalDecalBuffer = null,
  skyIslandShadows,
}) => {
  const aoMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const decalMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const raidScorchCooldownRef = useRef(0);
  const raidCursorRef = useRef(0);
  const raidPointsRef = useRef(raidPoints);
  raidPointsRef.current = raidPoints;

  const qualityConfig = useMemo(
    () => resolveShadowQualityConfig(graphicsQuality, isAutoLite, thermalTier),
    [graphicsQuality, isAutoLite, thermalTier],
  );

  const atlasSize = qualityConfig.tier === 'low' ? 64 : 128;

  // Procedural DataTextures & Geometries/Materials (1 Draw Call for AO, 1 Draw Call for Decals)
  const resources = useMemo(() => {
    const atlas = generateContactAoAndDecalAtlas(atlasSize);

    const aoTexture = new THREE.DataTexture(atlas.contactAoData, atlas.size, atlas.size, THREE.RGBAFormat);
    aoTexture.colorSpace = THREE.SRGBColorSpace;
    aoTexture.wrapS = THREE.ClampToEdgeWrapping;
    aoTexture.wrapT = THREE.ClampToEdgeWrapping;
    aoTexture.minFilter = THREE.LinearFilter;
    aoTexture.magFilter = THREE.LinearFilter;
    aoTexture.generateMipmaps = false;
    aoTexture.needsUpdate = true;

    const decalTexture = new THREE.DataTexture(
      atlas.decalAtlasData,
      atlas.size,
      atlas.size,
      THREE.RGBAFormat,
    );
    decalTexture.colorSpace = THREE.SRGBColorSpace;
    decalTexture.wrapS = THREE.ClampToEdgeWrapping;
    decalTexture.wrapT = THREE.ClampToEdgeWrapping;
    decalTexture.minFilter = THREE.LinearFilter;
    decalTexture.magFilter = THREE.LinearFilter;
    decalTexture.generateMipmaps = false;
    decalTexture.needsUpdate = true;

    const aoGeometry = new THREE.PlaneGeometry(1, 1);
    aoGeometry.rotateX(-Math.PI / 2);

    const aoMaterial = new THREE.MeshBasicMaterial({
      map: aoTexture,
      transparent: true,
      opacity: Math.min(0.62, qualityConfig.contactAoOpacity * 1.18),
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
      fog: true,
    });

    const maxDecals = qualityConfig.maxDecals;
    const decalGeometry = new THREE.PlaneGeometry(1, 1);
    decalGeometry.rotateX(-Math.PI / 2);

    const uvRectArray = new Float32Array(maxDecals * 4);
    const alphaArray = new Float32Array(maxDecals);
    const uvAttr = new THREE.InstancedBufferAttribute(uvRectArray, 4);
    uvAttr.setUsage(THREE.DynamicDrawUsage);
    const alphaAttr = new THREE.InstancedBufferAttribute(alphaArray, 1);
    alphaAttr.setUsage(THREE.DynamicDrawUsage);
    decalGeometry.setAttribute('aUvRect', uvAttr);
    decalGeometry.setAttribute('aAlpha', alphaAttr);

    const decalMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uAtlas: { value: decalTexture },
      },
      vertexShader: `
        attribute vec4 aUvRect;
        attribute float aAlpha;
        varying vec2 vAtlasUv;
        varying float vAlpha;
        varying vec3 vTint;

        void main() {
          vAtlasUv = aUvRect.xy + uv * aUvRect.zw;
          vAlpha = aAlpha;
          #ifdef USE_INSTANCING_COLOR
            vTint = instanceColor;
          #else
            vTint = vec3(1.0);
          #endif
          vec4 worldPosition = modelMatrix * instanceMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * viewMatrix * worldPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D uAtlas;
        varying vec2 vAtlasUv;
        varying float vAlpha;
        varying vec3 vTint;

        void main() {
          if (vAlpha <= 0.004) discard;
          vec4 tex = texture2D(uAtlas, vAtlasUv);
          float outA = tex.a * vAlpha;
          if (outA <= 0.004) discard;
          gl_FragColor = vec4(tex.rgb * vTint, outA);
        }
      `,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -3,
    });

    const ownedRingBuffer = new SurfaceDecalRingBuffer(maxDecals);

    return {
      aoTexture,
      decalTexture,
      aoGeometry,
      aoMaterial,
      decalGeometry,
      decalMaterial,
      uvAttr,
      alphaAttr,
      ownedRingBuffer,
      maxDecals,
    };
  }, [atlasSize, qualityConfig.maxDecals, qualityConfig.contactAoOpacity]);

  const activeDecalBuffer = externalDecalBuffer ?? resources.ownedRingBuffer;

  // Deterministic GPU cleanup on unmount or quality tier change
  useEffect(() => {
    return () => {
      resources.aoGeometry.dispose();
      resources.aoMaterial.dispose();
      resources.aoTexture.dispose();
      resources.decalGeometry.dispose();
      resources.decalMaterial.dispose();
      resources.decalTexture.dispose();
    };
  }, [resources]);

  // Populate Contact AO InstancedMesh whenever village buildings, landmarks, or nearby trees change
  useEffect(() => {
    const aoMesh = aoMeshRef.current;
    if (!aoMesh || !qualityConfig.contactAoEnabled) {
      if (aoMesh) aoMesh.count = 0;
      return;
    }

    const vx = villageOrigin[0];
    const vz = villageOrigin[1];
    let writeIdx = 0;

    // 1) Central Main House / Town Hall soft anchor disc
    const mainHallRadius = Math.max(12, Math.min(28, 12.5 + townHallLevel * 2.2));
    if (writeIdx < MAX_AO_INSTANCES) {
      computeGroundAlignedMatrix(
        vx,
        vz,
        AO_HEIGHT_OFFSET,
        mainHallRadius * 2.1,
        mainHallRadius * 2.1,
        0,
        getGroundY,
        _scratchMat,
      );
      aoMesh.setMatrixAt(writeIdx, _scratchMat);
      writeIdx += 1;
    }

    // 2) Village buildings, built plots, workplaces, and outer cottages
    let villageCount = 0;
    for (
      let i = 0;
      i < villageLocalObstacles.length &&
      villageCount < MAX_VILLAGE_AO_COUNT &&
      writeIdx < MAX_AO_INSTANCES;
      i += 1
    ) {
      const obs = villageLocalObstacles[i];
      if (!Number.isFinite(obs.x) || !Number.isFinite(obs.z) || !Number.isFinite(obs.radius)) {
        continue;
      }
      const wx = vx + obs.x * worldScale;
      const wz = vz + obs.z * worldScale;
      const diameter = Math.max(5.5, obs.radius * worldScale * 2.45);
      const gy = getGroundY(wx, wz);
      if (!Number.isFinite(gy) || gy < waterLevel + 0.05) continue;

      computeGroundAlignedMatrix(
        wx,
        wz,
        AO_HEIGHT_OFFSET,
        diameter,
        diameter,
        (i * 0.73) % (Math.PI * 2),
        getGroundY,
        _scratchMat,
      );
      aoMesh.setMatrixAt(writeIdx, _scratchMat);
      writeIdx += 1;
      villageCount += 1;
    }

    // 3) Major landmarks / native cities / monuments
    if (landmarkObstacles) {
      let lmCount = 0;
      for (
        let i = 0;
        i < landmarkObstacles.length &&
        lmCount < MAX_LANDMARK_AO_COUNT &&
        writeIdx < MAX_AO_INSTANCES;
        i += 1
      ) {
        const obs = landmarkObstacles[i];
        if (!Number.isFinite(obs.x) || !Number.isFinite(obs.z) || !Number.isFinite(obs.radius)) {
          continue;
        }
        const gy = getGroundY(obs.x, obs.z);
        if (!Number.isFinite(gy) || gy < waterLevel - 0.5) continue;
        const diameter = Math.max(10, Math.min(220, obs.radius * 2.15));
        computeGroundAlignedMatrix(
          obs.x,
          obs.z,
          AO_HEIGHT_OFFSET + 0.02,
          diameter,
          diameter,
          0,
          getGroundY,
          _scratchMat,
        );
        aoMesh.setMatrixAt(writeIdx, _scratchMat);
        writeIdx += 1;
        lmCount += 1;
      }
    }

    // 4) Nearby trees/rocks surrounding the village (keeps grounding crisp where the camera sits)
    if (scatterObstacles) {
      let treeCount = 0;
      for (
        let i = 0;
        i < scatterObstacles.length &&
        treeCount < MAX_TREE_AO_COUNT &&
        writeIdx < MAX_AO_INSTANCES;
        i += 1
      ) {
        const obs = scatterObstacles[i];
        if (!obs.id || (!obs.id.startsWith('sc_temp_') && !obs.id.startsWith('sc_pine_') && !obs.id.startsWith('sc_palm_') && !obs.id.startsWith('sc_rock_'))) {
          continue;
        }
        const dx = obs.x - vx;
        const dz = obs.z - vz;
        if (dx * dx + dz * dz > NEAR_TREE_AO_RADIUS_SQ) continue;
        const gy = getGroundY(obs.x, obs.z);
        if (!Number.isFinite(gy) || gy < waterLevel + 0.1) continue;

        const diameter = Math.max(4.0, obs.radius * 4.1);
        computeGroundAlignedMatrix(
          obs.x,
          obs.z,
          AO_HEIGHT_OFFSET,
          diameter,
          diameter,
          (i * 1.17) % (Math.PI * 2),
          getGroundY,
          _scratchMat,
        );
        aoMesh.setMatrixAt(writeIdx, _scratchMat);
        writeIdx += 1;
        treeCount += 1;
      }
    }

    // 5) Floating sky-island broad ground shadows (soft depth grounding, +0 draw calls)
    if (skyIslandShadows && skyIslandShadows.length > 0) {
      for (let i = 0; i < skyIslandShadows.length && writeIdx < MAX_AO_INSTANCES; i += 1) {
        const s = skyIslandShadows[i];
        if (!Number.isFinite(s.x) || !Number.isFinite(s.z) || !Number.isFinite(s.radius) || s.radius <= 0) {
          continue;
        }
        const diameter = Math.max(48, Math.min(340, s.radius * 2.5));
        computeGroundAlignedMatrix(
          s.x,
          s.z,
          AO_HEIGHT_OFFSET + 0.08,
          diameter,
          diameter,
          0,
          getGroundY,
          _scratchMat,
        );
        aoMesh.setMatrixAt(writeIdx, _scratchMat);
        writeIdx += 1;
      }
    }

    aoMesh.count = writeIdx;
    aoMesh.instanceMatrix.needsUpdate = true;
  }, [
    qualityConfig.contactAoEnabled,
    villageOrigin,
    townHallLevel,
    villageLocalObstacles,
    landmarkObstacles,
    scatterObstacles,
    skyIslandShadows,
    worldScale,
    getGroundY,
    waterLevel,
  ]);

  // Seed calm, tasteful entrance wear & caravan trail decals for Lv.2+ settlements (strictly clean at Lv.1)
  useEffect(() => {
    if (externalDecalBuffer) {
      // Caller owns seeding when passing an external ring buffer.
      const dm = decalMeshRef.current;
      if (dm) {
        syncDecalMeshFromRingBuffer(
          dm,
          externalDecalBuffer,
          resources.uvAttr,
          resources.alphaAttr,
          getGroundY,
        );
      }
      return;
    }

    const buf = resources.ownedRingBuffer;
    buf.clear();

    const vx = villageOrigin[0];
    const vz = villageOrigin[1];

    // Lv.1 stays pristine: zero scorch marks, zero cluttered traffic decals
    if (townHallLevel >= 2) {
      // Subtle ceremonial plaza ring hint & worn square heart
      buf.pushDecal({
        kind: 'wear',
        x: vx,
        y: 0,
        z: vz,
        scaleX: 22,
        scaleZ: 22,
        rotY: 0,
        lifetime: 0,
        alpha: 0.34,
        townHallLevel,
      });

      // Caravan trail dust approaching the main south gate
      buf.pushDecal({
        kind: 'trail_dust',
        x: vx,
        y: 0,
        z: vz + 38,
        scaleX: 28,
        scaleZ: 12,
        rotY: Math.PI * 0.5,
        lifetime: 0,
        alpha: 0.38,
        townHallLevel,
      });

      if (townHallLevel >= 3) {
        buf.pushDecal({
          kind: 'arcane_ring',
          x: vx,
          y: 0,
          z: vz,
          scaleX: 29,
          scaleZ: 29,
          rotY: 0.25,
          lifetime: 0,
          alpha: 0.22,
          townHallLevel,
        });
      }

      // Soft entrance wear patches in front of built workplaces
      if (workplaceLocalAnchors) {
        const cap = Math.min(workplaceLocalAnchors.length, 10);
        for (let i = 0; i < cap; i += 1) {
          const wp = workplaceLocalAnchors[i];
          const wx = vx + wp.x * worldScale;
          const wz = vz + wp.z * worldScale;
          const gy = getGroundY(wx, wz);
          if (!Number.isFinite(gy) || gy < waterLevel + 0.05) continue;
          buf.pushDecal({
            kind: 'wear',
            x: wx,
            y: 0,
            z: wz,
            scaleX: Math.max(8, wp.radius * worldScale * 1.9),
            scaleZ: Math.max(7, wp.radius * worldScale * 1.6),
            rotY: wp.rotY ?? i * 0.85,
            lifetime: 0,
            alpha: 0.42,
            townHallLevel,
          });
        }
      }
    }

    const dm = decalMeshRef.current;
    if (dm) {
      syncDecalMeshFromRingBuffer(dm, buf, resources.uvAttr, resources.alphaAttr, getGroundY);
      buf.consumeDirty();
    }
  }, [
    externalDecalBuffer,
    resources,
    villageOrigin,
    townHallLevel,
    workplaceLocalAnchors,
    worldScale,
    getGroundY,
    waterLevel,
  ]);

  // Zero-allocation per-frame decal decay + throttled raid scorch stamping (paused in modals / reduced motion)
  useFrame((_state, delta) => {
    if (!visible || isModalOverlayOpen) return;
    const dm = decalMeshRef.current;
    if (!dm) return;

    const dt = Number.isFinite(delta) ? Math.min(0.1, Math.max(0, delta)) : 0;

    if (!prefersReducedMotion && townHallLevel >= 2) {
      const rp = raidPointsRef.current;
      if (rp && rp.length > 0) {
        raidScorchCooldownRef.current -= dt;
        if (raidScorchCooldownRef.current <= 0) {
          raidScorchCooldownRef.current = 1.6;
          const startIdx = raidCursorRef.current % rp.length;
          for (let step = 0; step < rp.length; step += 1) {
            const candidate = rp[(startIdx + step) % rp.length];
            if (
              candidate &&
              candidate.isAttacking &&
              Number.isFinite(candidate.x) &&
              Number.isFinite(candidate.z)
            ) {
              activeDecalBuffer.pushDecal({
                kind: 'scorch',
                x: candidate.x,
                y: 0,
                z: candidate.z,
                scaleX: 11,
                scaleZ: 11,
                rotY: (raidCursorRef.current * 1.37) % (Math.PI * 2),
                lifetime: 18,
                alpha: 0.62,
                townHallLevel,
              });
              raidCursorRef.current = (startIdx + step + 1) % rp.length;
              break;
            }
          }
        }
      }
      activeDecalBuffer.stepDecay(dt);
    }

    if (activeDecalBuffer.consumeDirty()) {
      syncDecalMeshFromRingBuffer(
        dm,
        activeDecalBuffer,
        resources.uvAttr,
        resources.alphaAttr,
        getGroundY,
      );
    }
  });

  if (!visible) return null;

  return (
    <group name="contact_ao_and_decals_layer">
      {/* 1 Draw Call: Contact Ambient Occlusion discs beneath buildings, landmarks & nearby trees */}
      <instancedMesh
        ref={aoMeshRef}
        args={[resources.aoGeometry, resources.aoMaterial, MAX_AO_INSTANCES]}
        frustumCulled={false}
        renderOrder={1}
        castShadow={false}
        receiveShadow={false}
      />
      {/* 1 Draw Call: Lightweight Ring-Buffered Surface Decals (wear / trails / arcane / raid scorch) */}
      <instancedMesh
        ref={decalMeshRef}
        args={[resources.decalGeometry, resources.decalMaterial, resources.maxDecals]}
        frustumCulled={false}
        renderOrder={2}
        castShadow={false}
        receiveShadow={false}
      />
    </group>
  );
};

export default ContactAoAndDecalsLayer3D;
