/**
 * @file ShushtarWatermills3D.tsx
 * @description 3D Historical Hydraulic System of Shushtar (Roadmap 3, Phase 7 — [جشنواره]).
 * Features stone aqueduct arches, stone water channels, instanced waterfall foam ribbons,
 * rotating waterwheels, zero-allocation useFrame loop, full GPU dispose(), and reduced-motion support.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WorldHtml } from './WorldHtml';
import type { GraphicsQualityMode } from '../types/game';
import { sampleSlopedFoundation } from '../utils/worldPhysics3D';
import type { ShushtarHydrologySnapshot } from '../utils/iranShahrShushtarEngine';

export interface ShushtarWatermills3DProps {
  worldX: number;
  worldZ: number;
  groundY: number;
  getGroundY?: (x: number, z: number) => number;
  snapshot: ShushtarHydrologySnapshot;
  prefersReducedMotion?: boolean;
  nightIntensity?: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality?: GraphicsQualityMode;
  onSelectShushtar?: () => void;
}

const _shushtarInstObj = new THREE.Object3D();

const ARCH_POSITIONS_X = [-3.1, -1.55, 0, 1.55, 3.1] as const;
const WATERWHEEL_POSITIONS_X = [-2.25, 0, 2.25] as const;

export const ShushtarWatermills3D: React.FC<ShushtarWatermills3DProps> = ({
  worldX,
  worldZ,
  groundY,
  getGroundY,
  snapshot,
  prefersReducedMotion = false,
  nightIntensity = 0,
  focusTargetRef,
  graphicsQuality = 'high',
  onSelectShushtar,
}) => {
  const [hovered, setHovered] = useState(false);
  const rootRef = useRef<THREE.Group | null>(null);
  const wheelRefs = useRef<Array<THREE.Group | null>>([]);
  const waterfallDropsRef = useRef<THREE.InstancedMesh | null>(null);
  const mistRingRef = useRef<THREE.Mesh | null>(null);

  const dropCount = graphicsQuality === 'medium' ? 24 : 42;

  const foundationSample = useMemo(
    () => sampleSlopedFoundation(getGroundY, worldX, worldZ, 44, groundY, 9.2, 0.85),
    [getGroundY, worldX, worldZ, groundY],
  );

  // پیش‌تخصیص هندسه‌ها و متریال‌های اشتراکی با dispose قطعی هنگام خروج
  const sharedResources = useMemo(() => {
    const flowTimeRef = { value: 0 };
    const dropGeo = new THREE.BoxGeometry(0.18, 0.56, 0.14);
    const dropMat = new THREE.MeshStandardMaterial({
      color: '#d8f7fb',
      emissive: '#38bdf8',
      emissiveIntensity: 0.62,
      roughness: 0.18,
      transparent: true,
      opacity: 0.88,
    });
    dropMat.customProgramCacheKey = () => 'takvin-shushtar-waterfall-drops-v2';
    dropMat.onBeforeCompile = (shader) => {
      shader.uniforms.uShushtarFlowTime = flowTimeRef;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec2 vShushtarUv;`,
        )
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
vShushtarUv = uv;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float uShushtarFlowTime;
varying vec2 vShushtarUv;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
{
  float sWave1 = sin(vShushtarUv.y * 18.0 + uShushtarFlowTime * 7.5 + vShushtarUv.x * 6.0) * 0.5 + 0.5;
  float sWave2 = cos(vShushtarUv.y * 30.0 + uShushtarFlowTime * 11.2 - vShushtarUv.x * 9.0) * 0.5 + 0.5;
  float sFoam = smoothstep(0.45, 0.92, sWave1 * 0.62 + sWave2 * 0.38);
  float sCap = smoothstep(0.68, 0.98, vShushtarUv.y) * 0.55 + smoothstep(0.28, 0.0, vShushtarUv.y) * 0.45;
  diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.72, 0.96, 1.0), vec3(0.98, 0.97, 0.94), clamp(sFoam * 0.68 + sCap * 0.52, 0.0, 1.0));
}`,
        );
    };

    const stoneWallGeo = new THREE.BoxGeometry(1, 1, 1);
    const wheelRimGeo = new THREE.TorusGeometry(0.72, 0.08, 6, 14);
    const spokeGeo = new THREE.BoxGeometry(1.36, 0.08, 0.08);
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#b89f7d',
      roughness: 0.9,
      metalness: 0.06,
    });
    const darkStoneMat = new THREE.MeshStandardMaterial({
      color: '#7c6a54',
      roughness: 0.92,
      metalness: 0.08,
    });
    const turquoiseTileMat = new THREE.MeshStandardMaterial({
      color: '#0d9488',
      emissive: '#14b8a6',
      emissiveIntensity: 0.35,
      roughness: 0.35,
      metalness: 0.25,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: '#78350f',
      roughness: 0.82,
      metalness: 0.05,
    });
    const waterChannelMat = new THREE.MeshStandardMaterial({
      color: '#0fa3b1',
      emissive: '#14b8a6',
      emissiveIntensity: 0.36,
      roughness: 0.14,
      metalness: 0.24,
      transparent: true,
      opacity: 0.92,
    });
    waterChannelMat.customProgramCacheKey = () => 'takvin-shushtar-channel-flow-v2';
    waterChannelMat.onBeforeCompile = (shader) => {
      shader.uniforms.uShushtarFlowTime = flowTimeRef;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec2 vShushtarChanUv;`,
        )
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
vShushtarChanUv = uv;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float uShushtarFlowTime;
varying vec2 vShushtarChanUv;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
{
  float cA = sin(vShushtarChanUv.x * 16.0 - uShushtarFlowTime * 3.8 + sin(vShushtarChanUv.y * 12.0));
  float cB = cos(vShushtarChanUv.y * 22.0 + uShushtarFlowTime * 5.2 + vShushtarChanUv.x * 9.0);
  float cNormalLift = smoothstep(0.35, 0.95, cA * 0.55 + cB * 0.45);
  float cFoamLip = smoothstep(0.76, 0.96, vShushtarChanUv.y) * 0.42;
  vec3 cHighlight = vec3(0.95, 0.96, 0.92) * (cNormalLift * 0.36 + cFoamLip);
  diffuseColor.rgb = clamp(diffuseColor.rgb + cHighlight, vec3(0.0), vec3(1.15));
}`,
        );
    };

    const mistRingGeo = new THREE.RingGeometry(2.9, 4.45, 28);
    const mistRingMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    });

    return {
      flowTimeRef,
      dropGeo,
      dropMat,
      stoneWallGeo,
      wheelRimGeo,
      spokeGeo,
      stoneMat,
      darkStoneMat,
      turquoiseTileMat,
      woodMat,
      waterChannelMat,
      mistRingGeo,
      mistRingMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      sharedResources.dropGeo.dispose();
      sharedResources.dropMat.dispose();
      sharedResources.stoneWallGeo.dispose();
      sharedResources.wheelRimGeo.dispose();
      sharedResources.spokeGeo.dispose();
      sharedResources.stoneMat.dispose();
      sharedResources.darkStoneMat.dispose();
      sharedResources.turquoiseTileMat.dispose();
      sharedResources.woodMat.dispose();
      sharedResources.waterChannelMat.dispose();
      sharedResources.mistRingGeo.dispose();
      sharedResources.mistRingMat.dispose();
      if (typeof document !== 'undefined') {
        document.body.style.cursor = 'auto';
      }
    };
  }, [sharedResources]);

  useEffect(() => {
    sharedResources.dropMat.emissiveIntensity = 0.65 + nightIntensity * 0.55;
    sharedResources.waterChannelMat.emissiveIntensity = 0.38 + nightIntensity * 0.45;
    sharedResources.mistRingMat.opacity = 0.26 + nightIntensity * 0.14;
  }, [nightIntensity, sharedResources]);

  // داده‌های قطعی ذرات آبشار (بدون تخصیص جدید در useFrame)
  const dropSeeds = useMemo(() => {
    return Array.from({ length: dropCount }, (_, i) => {
      const chuteIndex = i % 3;
      const chuteX = WATERWHEEL_POSITIONS_X[chuteIndex];
      const jitterX = (((i * 19) % 11) - 5) * 0.095;
      const speed = 1.45 + ((i * 7) % 5) * 0.22;
      const phase = (i / dropCount) * 1.0;
      const scaleY = 0.75 + ((i * 13) % 4) * 0.22;
      return { chuteX, jitterX, speed, phase, scaleY };
    });
  }, [dropCount]);

  useFrame((state, delta) => {
    const fx = focusTargetRef ? focusTargetRef.current.x : state.camera.position.x;
    const fz = focusTargetRef ? focusTargetRef.current.z : state.camera.position.z;
    const distSq = (worldX - fx) ** 2 + (worldZ - fz) ** 2;
    const maxDistSq = graphicsQuality === 'medium' ? 920 * 920 : 1380 * 1380;
    const showRoot = distSq <= maxDistSq;

    if (rootRef.current && rootRef.current.visible !== showRoot) {
      rootRef.current.visible = showRoot;
    }
    if (!showRoot) return;

    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const flowRate =
      snapshot.sluiceMode === 'mill_overdrive'
        ? 1.55
        : snapshot.sluiceMode === 'irrigation_surge'
          ? 1.3
          : 1.0;
    const effectiveSpeed = flowRate * Math.max(0.45, snapshot.efficiencyFactor || 0.8);
    sharedResources.flowTimeRef.value = prefersReducedMotion ? 0 : t * effectiveSpeed;

    // چرخش چرخ‌آسیاب‌ها (Zero-Allocation)
    if (!prefersReducedMotion) {
      for (let i = 0; i < WATERWHEEL_POSITIONS_X.length; i += 1) {
        const wheel = wheelRefs.current[i];
        if (wheel) {
          wheel.rotation.x += dt * 2.1 * effectiveSpeed;
        }
      }
      if (mistRingRef.current) {
        const pulse = 1 + Math.sin(t * 2.8) * 0.06;
        mistRingRef.current.scale.set(pulse, pulse, 1);
      }
    }

    // به‌روزرسانی نوارهای آبشار با InstancedMesh
    const dropsMesh = waterfallDropsRef.current;
    if (dropsMesh) {
      for (let i = 0; i < dropSeeds.length; i += 1) {
        const seed = dropSeeds[i];
        const cycle = prefersReducedMotion
          ? seed.phase
          : (t * seed.speed * effectiveSpeed + seed.phase) % 1;
        const y = 2.65 - cycle * 2.35;
        const z = 1.02 + Math.sin(cycle * Math.PI) * 0.24 + cycle * 0.35;
        _shushtarInstObj.position.set(seed.chuteX + seed.jitterX, y, z);
        _shushtarInstObj.rotation.set(0.18, 0, 0);
        _shushtarInstObj.scale.set(1, seed.scaleY, 1);
        _shushtarInstObj.updateMatrix();
        dropsMesh.setMatrixAt(i, _shushtarInstObj.matrix);
      }
      dropsMesh.instanceMatrix.needsUpdate = true;
    }
  });

  if (!snapshot.isConstructed) {
    return null;
  }

  return (
    <group
      ref={rootRef}
      position={[worldX, groundY, worldZ]}
      scale={9.2}
      onClick={(e) => {
        e.stopPropagation();
        onSelectShushtar?.();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        if (typeof document !== 'undefined') {
          document.body.style.cursor = 'pointer';
        }
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        setHovered(false);
        if (typeof document !== 'undefined') {
          document.body.style.cursor = 'auto';
        }
      }}
    >
      {/* برچسب شناور وضعیت هیدرولوژی شوشتر */}
      <WorldHtml
        position={[0, 5.2, 0]}
        center
        distanceFactor={275}
        zIndexRange={[14, 0]}
        style={{ pointerEvents: 'auto' }}
      >
        <button
          type="button"
          dir="rtl"
          onClick={(e) => {
            e.stopPropagation();
            onSelectShushtar?.();
          }}
          className={`min-w-[44px] min-h-[44px] cursor-pointer select-none whitespace-nowrap rounded-xl border px-3 py-1.5 text-center shadow-xl transition-transform ${
            hovered ? 'scale-105' : ''
          } ${
            snapshot.needsDesilting
              ? 'bg-amber-950/95 border-amber-400/90 text-amber-100'
              : 'bg-[#071a24]/95 border-teal-400/85 text-teal-100'
          }`}
        >
          <div className="text-[11px] font-black">
            🌊 سازه‌های آبی شوشتر
          </div>
          <div className="text-[9.5px] font-bold text-cyan-200 mt-0.5 tabular-nums">
            +{snapshot.populationCapBonusPercent.toLocaleString('fa-IR')}٪ سقف جمعیت · آبیاری خودکار فعال
            {snapshot.needsDesilting ? ' · ⚠️ نیاز به لایروبی' : ''}
          </div>
        </button>
      </WorldHtml>

      {/* سکوی سنگی پایه منطبق با شیب زمین */}
      <mesh
        geometry={sharedResources.stoneWallGeo}
        material={sharedResources.darkStoneMat}
        position={[0, foundationSample.floorLocalY - foundationSample.foundationHeight * 0.5, 0]}
        scale={[9.2, Math.max(0.6, foundationSample.foundationHeight), 5.6]}
        receiveShadow
        castShadow
      />

      {/* دیواره سنگی سد و آب‌بند شوشتر با تاج کاشی فیروزه‌ای */}
      <group position={[0, foundationSample.floorLocalY, 0]}>
        <mesh
          geometry={sharedResources.stoneWallGeo}
          material={sharedResources.stoneMat}
          position={[0, 1.55, -0.3]}
          scale={[8.6, 3.1, 2.2]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={sharedResources.stoneWallGeo}
          material={sharedResources.turquoiseTileMat}
          position={[0, 3.18, -0.3]}
          scale={[8.75, 0.22, 2.32]}
          castShadow
        />

        {/* ۵ پایه و طاق سنگی پل‌بند */}
        {ARCH_POSITIONS_X.map((ax, idx) => (
          <mesh
            key={`shushtar_pier_${idx}`}
            geometry={sharedResources.stoneWallGeo}
            material={sharedResources.darkStoneMat}
            position={[ax, 1.45, 0.95]}
            scale={[0.56, 2.9, 0.72]}
            castShadow
            receiveShadow
          />
        ))}

        {/* حوضچه بالایی پشت سد */}
        <mesh
          geometry={sharedResources.stoneWallGeo}
          material={sharedResources.waterChannelMat}
          position={[0, 2.86, -1.65]}
          scale={[8.1, 0.26, 1.9]}
        />

        {/* ۳ کانال سنگی خروجی آب و چرخ‌آسیاب‌های متحرک */}
        {WATERWHEEL_POSITIONS_X.map((wx, idx) => (
          <group key={`shushtar_mill_${idx}`} position={[wx, 0, 0]}>
            {/* کانال بالایی آب روی تاج سد */}
            <mesh
              geometry={sharedResources.stoneWallGeo}
              material={sharedResources.waterChannelMat}
              position={[0, 2.86, 0.35]}
              scale={[1.08, 0.24, 1.65]}
            />
            {/* چرخ‌آسیاب چوبی */}
            <group
              ref={(el) => {
                wheelRefs.current[idx] = el;
              }}
              position={[0, 1.15, 1.42]}
            >
              <mesh
                geometry={sharedResources.wheelRimGeo}
                material={sharedResources.woodMat}
                rotation={[0, Math.PI / 2, 0]}
                castShadow
              />
              <mesh
                geometry={sharedResources.spokeGeo}
                material={sharedResources.woodMat}
                rotation={[0, Math.PI / 2, 0]}
              />
              <mesh
                geometry={sharedResources.spokeGeo}
                material={sharedResources.woodMat}
                rotation={[Math.PI / 2, Math.PI / 2, 0]}
              />
            </group>
          </group>
        ))}

        {/* نوارهای سه‌بعدی آبشار با InstancedMesh */}
        <instancedMesh
          ref={waterfallDropsRef}
          args={[sharedResources.dropGeo, sharedResources.dropMat, dropCount]}
          frustumCulled={false}
        />

        {/* حوضچه پایاب و هاله آبیاری خودکار پیرامونی */}
        <mesh
          geometry={sharedResources.stoneWallGeo}
          material={sharedResources.waterChannelMat}
          position={[0, 0.16, 1.85]}
          scale={[8.2, 0.22, 1.85]}
          receiveShadow
        />
        <mesh
          ref={mistRingRef}
          geometry={sharedResources.mistRingGeo}
          material={sharedResources.mistRingMat}
          position={[0, 0.28, 1.85]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      </group>
    </group>
  );
};
