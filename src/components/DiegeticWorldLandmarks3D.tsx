/**
 * لایه سه‌بعدی یکپارچه هر ۸ لندمارک زنده سیاره (نقشه‌راه ۶ — فازهای ۲۰۱ تا ۲۲۰ کل)
 *
 * دسته اول (فازهای ۱ تا ۱۰):
 * 1. لنگرگاه اتر جزیره شناور (همیشه دیدنی و قابل کلیک روی سیاره)
 * 2. لشکرگاه محاصره و دژ مرزی ۵۰۰ یگانی
 *
 * دسته دوم (فازهای ۱۱ تا ۲۰):
 * 3. محراب شکل‌دهی اقلیم (Terraforming Monolith)
 * 4. بازارچه و کاروانسرای زنده (Bazaar Pavilion)
 * 5. بندرگاه مداری ناوگان و ابرسازه‌ها (Orbital Shipyard Ring)
 * 6. اسطرلاب دائو و آزمایشگاه یکپارچه (Dao Astrolabe Hub)
 * 7. تالار شورا و انجمن شکارچیان (Council & Guild Precinct)
 * 8. باغ آرامستان و محراب تناسخ (Ancestral Cemetery Shrine)
 *
 * معماری عملکردی:
 * - InstancedMesh + هندسه‌های اشتراکی (مجموع Draw Call لایه <= 19، کل سیاره < 100)
 * - Zero-Allocation کامل در useFrame با Object3D و بافرهای Float32Array از پیش تخصیص‌یافته
 * - پشتیبانی کامل از ultra_cool و prefersReducedMotion
 * - .dispose() قطعی تمام هندسه‌ها و متریال‌ها هنگام unmount
 */

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
  buildArticulatedHumanoidGeometry,
  buildSculptedLandmarkGeometry,
  createHumanoidMotionPoolSoA,
  resolveProceduralArtLod,
  stepHumanoidMotionPoolInPlace,
} from '../utils/proceduralArt';
import { getOrCreateCachedPbrMapSet } from '../utils/proceduralPbrLighting';
import { WorldHtml } from './WorldHtml';
import type { ThermalPresetId } from '../utils/thermalPerformanceEngine';
import {
  markDiegeticLandmarkVisited,
  resolveDiegeticLandmarkWorldPosition,
  type DiegeticLandmarkId,
} from '../utils/diegeticWorld/diegeticLandmarkRegistry';
import {
  computeSkyIslandAnchorRenderState,
  fillSkyIslandCrystalRingInstances,
  fillSkyIslandPylonInstances,
} from '../utils/diegeticWorld/skyIslandWorldAnchor3D';
import {
  computeTacticalSiegeCampRenderState,
  fillPalisadeTowerInstances,
  fillSiegeCampBannerInstances,
  fillSiegeCampTentInstances,
  fillSiegeEngineInstances,
} from '../utils/diegeticWorld/tacticalSiegeCampWorld3D';
import {
  computeBatch2DistrictsRenderState,
  fillBazaarCanopyInstances,
  fillCemeteryLanternInstances,
  fillCouncilPillarInstances,
  fillOrbitalDockInstances,
  fillTerraformingCrystalInstances,
} from '../utils/diegeticWorld/diegeticWorldDistricts3D';
import { selectDiegeticLandmark } from '../utils/diegeticWorld/diegeticInteractionRingEngine';

export interface DiegeticWorldLandmarks3DProps {
  villageOriginX: number;
  villageOriginZ: number;
  getGroundY?: (x: number, z: number) => number;
  isSkyIslandConstructed: boolean;
  isHellModeActive: boolean;
  isUnderwater: boolean;
  graphicsQuality: 'high' | 'medium' | 'low';
  thermalPresetId: ThermalPresetId;
  prefersReducedMotion: boolean;
  nightIntensity: number;
  saveId?: string;
}

const MAX_PYLONS = 6;
const MAX_CRYSTALS = 8;
const MAX_TENTS = 8;
const MAX_BANNERS = 10;
const MAX_SIEGE_ENGINES = 4;
const MAX_TOWERS = 6;
const MAX_ORBITAL_DOCKS = 8;
const MAX_BAZAAR_CANOPIES = 6;
const MAX_COUNCIL_PILLARS = 8;
const MAX_CEMETERY_LANTERNS = 6;
const MAX_TERRA_CRYSTALS = 5;

export const DiegeticWorldLandmarks3D: React.FC<DiegeticWorldLandmarks3DProps> = ({
  villageOriginX,
  villageOriginZ,
  getGroundY,
  isSkyIslandConstructed,
  isHellModeActive,
  isUnderwater,
  graphicsQuality,
  thermalPresetId,
  prefersReducedMotion,
  nightIntensity,
  saveId = 'default',
}) => {
  const skyAnchorState = useMemo(
    () =>
      computeSkyIslandAnchorRenderState({
        isConstructed: isSkyIslandConstructed,
        isHellModeActive,
        isUnderwater,
        graphicsQuality,
        thermalPresetId,
      }),
    [isSkyIslandConstructed, isHellModeActive, isUnderwater, graphicsQuality, thermalPresetId],
  );

  const siegeCampState = useMemo(
    () =>
      computeTacticalSiegeCampRenderState({
        isHellModeActive,
        isUnderwater,
        graphicsQuality,
        thermalPresetId,
      }),
    [isHellModeActive, isUnderwater, graphicsQuality, thermalPresetId],
  );

  const batch2State = useMemo(
    () =>
      computeBatch2DistrictsRenderState({
        isHellModeActive,
        isUnderwater,
        graphicsQuality,
        thermalPresetId,
      }),
    [isHellModeActive, isUnderwater, graphicsQuality, thermalPresetId],
  );

  const positions = useMemo(() => {
    const resolve = (id: DiegeticLandmarkId) =>
      resolveDiegeticLandmarkWorldPosition(id, villageOriginX, villageOriginZ, getGroundY);
    return {
      sky: resolve('sky_island_anchor'),
      siege: resolve('tactical_siege_camp'),
      terra: resolve('terraforming_monolith'),
      bazaar: resolve('bazaar_pavilion'),
      orbit: resolve('orbital_shipyard_ring'),
      dao: resolve('dao_astrolabe_hub'),
      council: resolve('council_guild_precinct'),
      cemetery: resolve('ancestral_cemetery_shrine'),
    };
  }, [villageOriginX, villageOriginZ, getGroundY]);

  // هندسه‌ها و متریال‌های اشتراکی با .dispose() قطعی
  const resources = useMemo(() => {
    const pylonGeo = new THREE.CylinderGeometry(0.85, 1.45, 6.4, 6);
    const crystalGeo = new THREE.OctahedronGeometry(1.85, 0);
    const beamGeo = new THREE.CylinderGeometry(1.1, 3.6, 26, 10, 1, true);
    const plinthGeo = new THREE.CylinderGeometry(13.5, 15.2, 1.8, 12);

    const tentGeo = new THREE.ConeGeometry(3.1, 4.2, 4);
    const bannerGeo = new THREE.BoxGeometry(0.45, 6.4, 2.2);
    const siegeEngineGeo = new THREE.BoxGeometry(3.8, 4.8, 5.4);
    const towerGeo = new THREE.CylinderGeometry(2.1, 2.6, 8.4, 6);

    const orbitalRingGeo = new THREE.TorusGeometry(22, 1.35, 8, 28);
    const astrolabeRingGeo = new THREE.TorusGeometry(8.5, 0.55, 8, 24);
    const monolithGeo = new THREE.ConeGeometry(4.2, 16.5, 6);
    const domeGeo = new THREE.SphereGeometry(6.2, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);

    const pylonMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      roughness: 0.35,
      metalness: 0.45,
      emissive: '#0284c7',
      emissiveIntensity: 0.35,
    });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: '#67e8f9',
      roughness: 0.2,
      metalness: 0.25,
      emissive: '#22d3ee',
      emissiveIntensity: 0.65,
    });
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const plinthMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.72,
      metalness: 0.25,
    });

    const tentMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.78,
      metalness: 0.1,
    });
    const bannerMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      roughness: 0.6,
      metalness: 0.15,
      emissive: '#7f1d1d',
      emissiveIntensity: 0.25,
    });
    const siegeEngineMat = new THREE.MeshStandardMaterial({
      color: '#78350f',
      roughness: 0.85,
      metalness: 0.2,
    });
    const towerMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.82,
      metalness: 0.18,
    });

    const terraMat = new THREE.MeshStandardMaterial({
      color: '#14b8a6',
      roughness: 0.32,
      metalness: 0.38,
      emissive: '#0f766e',
      emissiveIntensity: 0.4,
    });
    const bazaarMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.65,
      metalness: 0.18,
    });
    const orbitalMat = new THREE.MeshStandardMaterial({
      color: '#818cf8',
      roughness: 0.28,
      metalness: 0.65,
      emissive: '#4f46e5',
      emissiveIntensity: 0.45,
    });
    const daoMat = new THREE.MeshStandardMaterial({
      color: '#e879f9',
      roughness: 0.25,
      metalness: 0.5,
      emissive: '#a21caf',
      emissiveIntensity: 0.55,
    });
    const councilMat = new THREE.MeshStandardMaterial({
      color: '#34d399',
      roughness: 0.45,
      metalness: 0.3,
    });
    const cemeteryMat = new THREE.MeshStandardMaterial({
      color: '#c084fc',
      roughness: 0.35,
      metalness: 0.25,
      emissive: '#7e22ce',
      emissiveIntensity: 0.48,
    });

    // معماری چندلایه ۸ لندمارک + کالبد انسانی چندبخشی سرباز و فرمانده (نقشه‌راه ۷ — فازهای ۲۳۱ تا ۲۳۹)
    const artLod = resolveProceduralArtLod(graphicsQuality, thermalPresetId);
    const stonePbr = getOrCreateCachedPbrMapSet('carved_stone', {
      graphicsQuality,
      thermalPresetId,
    });
    const fabricPbr = getOrCreateCachedPbrMapSet('woven_fabric', {
      graphicsQuality,
      thermalPresetId,
    });
    const sculptedArchMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      bumpMap: stonePbr.bumpMap,
      bumpScale: thermalPresetId === 'ultra_cool' ? 0.08 : stonePbr.recommendedBumpScale,
      roughnessMap: stonePbr.roughnessMap,
      roughness: stonePbr.recommendedRoughness,
      metalness: 0.22,
    });
    const sculptedHumanoidMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      bumpMap: fabricPbr.bumpMap,
      bumpScale: thermalPresetId === 'ultra_cool' ? 0.05 : fabricPbr.recommendedBumpScale,
      roughnessMap: fabricPbr.roughnessMap,
      roughness: fabricPbr.recommendedRoughness,
      metalness: 0.18,
    });
    const sculptedSkyGeo = buildSculptedLandmarkGeometry('sky_island_anchor', undefined, artLod);
    const sculptedSiegeGeo = buildSculptedLandmarkGeometry('tactical_siege_camp', undefined, artLod);
    const sculptedTerraGeo = buildSculptedLandmarkGeometry('terraforming_monolith', undefined, artLod);
    const sculptedBazaarGeo = buildSculptedLandmarkGeometry('bazaar_pavilion', undefined, artLod);
    const sculptedOrbitGeo = buildSculptedLandmarkGeometry('orbital_shipyard_ring', undefined, artLod);
    const sculptedDaoGeo = buildSculptedLandmarkGeometry('dao_astrolabe_hub', undefined, artLod);
    const sculptedCouncilGeo = buildSculptedLandmarkGeometry('council_guild_precinct', undefined, artLod);
    const sculptedCemeteryGeo = buildSculptedLandmarkGeometry('ancestral_cemetery_shrine', undefined, artLod);
    const soldierHumanoidGeo = buildArticulatedHumanoidGeometry({
      role: 'soldier',
      lod: artLod,
      targetHeight: 4.8,
    });
    const commanderHumanoidGeo = buildArticulatedHumanoidGeometry({
      role: 'commander',
      lod: artLod,
      targetHeight: 5.5,
    });

    return {
      sculptedArchMat,
      sculptedHumanoidMat,
      sculptedSkyGeo,
      sculptedSiegeGeo,
      sculptedTerraGeo,
      sculptedBazaarGeo,
      sculptedOrbitGeo,
      sculptedDaoGeo,
      sculptedCouncilGeo,
      sculptedCemeteryGeo,
      soldierHumanoidGeo,
      commanderHumanoidGeo,
      pylonGeo,
      crystalGeo,
      beamGeo,
      plinthGeo,
      tentGeo,
      bannerGeo,
      siegeEngineGeo,
      towerGeo,
      orbitalRingGeo,
      astrolabeRingGeo,
      monolithGeo,
      domeGeo,
      pylonMat,
      crystalMat,
      beamMat,
      plinthMat,
      tentMat,
      bannerMat,
      siegeEngineMat,
      towerMat,
      terraMat,
      bazaarMat,
      orbitalMat,
      daoMat,
      councilMat,
      cemeteryMat,
    };
  }, [graphicsQuality, thermalPresetId]);

  useEffect(() => {
    return () => {
      resources.pylonGeo.dispose();
      resources.crystalGeo.dispose();
      resources.beamGeo.dispose();
      resources.plinthGeo.dispose();
      resources.tentGeo.dispose();
      resources.bannerGeo.dispose();
      resources.siegeEngineGeo.dispose();
      resources.towerGeo.dispose();
      resources.orbitalRingGeo.dispose();
      resources.astrolabeRingGeo.dispose();
      resources.monolithGeo.dispose();
      resources.domeGeo.dispose();
      resources.pylonMat.dispose();
      resources.crystalMat.dispose();
      resources.beamMat.dispose();
      resources.plinthMat.dispose();
      resources.tentMat.dispose();
      resources.bannerMat.dispose();
      resources.siegeEngineMat.dispose();
      resources.towerMat.dispose();
      resources.terraMat.dispose();
      resources.bazaarMat.dispose();
      resources.orbitalMat.dispose();
      resources.daoMat.dispose();
      resources.councilMat.dispose();
      resources.cemeteryMat.dispose();
      resources.sculptedArchMat.dispose();
      resources.sculptedHumanoidMat.dispose();
      resources.sculptedSkyGeo.dispose();
      resources.sculptedSiegeGeo.dispose();
      resources.sculptedTerraGeo.dispose();
      resources.sculptedBazaarGeo.dispose();
      resources.sculptedOrbitGeo.dispose();
      resources.sculptedDaoGeo.dispose();
      resources.sculptedCouncilGeo.dispose();
      resources.sculptedCemeteryGeo.dispose();
      resources.soldierHumanoidGeo.dispose();
      resources.commanderHumanoidGeo.dispose();
    };
  }, [resources]);

  // مراجع InstancedMesh و بافرهای Zero-Allocation
  const pylonMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const crystalMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const tentMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const bannerMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const siegeEngineMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const towerMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const orbitalDockMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const bazaarCanopyMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const councilPillarMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const cemeteryLanternMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const terraCrystalMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const astrolabeGroupRef = useRef<THREE.Group | null>(null);
  const siegeSoldiersMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const soldierMotionPoolRef = useRef(createHumanoidMotionPoolSoA(12, 'march'));

  const dummyRef = useRef<THREE.Object3D>(new THREE.Object3D());
  const pylonBufRef = useRef<Float32Array>(new Float32Array(MAX_PYLONS * 4));
  const crystalBufRef = useRef<Float32Array>(new Float32Array(MAX_CRYSTALS * 4));
  const tentBufRef = useRef<Float32Array>(new Float32Array(MAX_TENTS * 4));
  const bannerBufRef = useRef<Float32Array>(new Float32Array(MAX_BANNERS * 4));
  const siegeEngineBufRef = useRef<Float32Array>(new Float32Array(MAX_SIEGE_ENGINES * 4));
  const towerBufRef = useRef<Float32Array>(new Float32Array(MAX_TOWERS * 4));
  const orbitalBufRef = useRef<Float32Array>(new Float32Array(MAX_ORBITAL_DOCKS * 4));
  const bazaarBufRef = useRef<Float32Array>(new Float32Array(MAX_BAZAAR_CANOPIES * 4));
  const councilBufRef = useRef<Float32Array>(new Float32Array(MAX_COUNCIL_PILLARS * 4));
  const cemeteryBufRef = useRef<Float32Array>(new Float32Array(MAX_CEMETERY_LANTERNS * 4));
  const terraBufRef = useRef<Float32Array>(new Float32Array(MAX_TERRA_CRYSTALS * 4));
  const frameAccumRef = useRef<number>(0);

  // پر کردن ماتریس‌های ایستا فقط هنگام تغییر LOD
  useEffect(() => {
    const dummy = dummyRef.current;

    const writeInstances = (
      mesh: THREE.InstancedMesh | null,
      buf: Float32Array,
      count: number,
      useScaleFromFourth = false,
    ) => {
      if (!mesh) return;
      for (let i = 0; i < count; i += 1) {
        const b = i * 4;
        dummy.position.set(buf[b], buf[b + 1], buf[b + 2]);
        dummy.rotation.set(0, useScaleFromFourth ? 0 : buf[b + 3], 0);
        dummy.scale.setScalar(useScaleFromFourth ? buf[b + 3] : 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };

    if (skyAnchorState.shouldRenderAnchorPlinth) {
      const c = fillSkyIslandPylonInstances(pylonBufRef.current, skyAnchorState.pylonCount);
      writeInstances(pylonMeshRef.current, pylonBufRef.current, c, true);
    }

    if (siegeCampState.shouldRender) {
      writeInstances(
        tentMeshRef.current,
        tentBufRef.current,
        fillSiegeCampTentInstances(tentBufRef.current, siegeCampState.tentCount),
      );
      writeInstances(
        siegeEngineMeshRef.current,
        siegeEngineBufRef.current,
        fillSiegeEngineInstances(siegeEngineBufRef.current, siegeCampState.siegeEngineCount),
      );
      writeInstances(
        towerMeshRef.current,
        towerBufRef.current,
        fillPalisadeTowerInstances(towerBufRef.current, siegeCampState.palisadeTowerCount),
      );
    }

    if (batch2State.shouldRender) {
      writeInstances(
        bazaarCanopyMeshRef.current,
        bazaarBufRef.current,
        fillBazaarCanopyInstances(bazaarBufRef.current, batch2State.bazaarCanopies),
      );
      writeInstances(
        councilPillarMeshRef.current,
        councilBufRef.current,
        fillCouncilPillarInstances(councilBufRef.current, batch2State.councilPillars),
      );
    }
  }, [skyAnchorState, siegeCampState, batch2State]);

  // تنظیم شدت نور شبانه بدون تخصیص شیء جدید
  useEffect(() => {
    const nightBoost = 0.35 + nightIntensity * 0.55;
    resources.crystalMat.emissiveIntensity = nightBoost + 0.25;
    resources.pylonMat.emissiveIntensity = nightBoost * 0.6;
    resources.beamMat.opacity = skyAnchorState.beamOpacity + nightIntensity * 0.12;
    resources.terraMat.emissiveIntensity = nightBoost * 0.7;
    resources.daoMat.emissiveIntensity = nightBoost * 0.85;
    resources.cemeteryMat.emissiveIntensity = nightBoost * 0.8;
  }, [nightIntensity, resources, skyAnchorState.beamOpacity]);

  // انیمیشن Zero-Allocation برای اجزای زنده
  useFrame((state, delta) => {
    if (
      !skyAnchorState.shouldRenderAnchorPlinth &&
      !siegeCampState.shouldRender &&
      !batch2State.shouldRender
    ) {
      return;
    }
    frameAccumRef.current += delta;
    const stepInterval =
      prefersReducedMotion || skyAnchorState.lodTier === 'ultra_cool' ? 0.16 : 0.033;
    if (frameAccumRef.current < stepInterval) return;
    frameAccumRef.current = 0;

    const elapsed = state.clock.elapsedTime;
    const dummy = dummyRef.current;

    if (crystalMeshRef.current && skyAnchorState.shouldRenderAnchorPlinth) {
      const buf = crystalBufRef.current;
      const count = fillSkyIslandCrystalRingInstances(
        buf,
        skyAnchorState.crystalRingCount,
        skyAnchorState.hoverAltitude,
        15,
        elapsed,
        prefersReducedMotion,
      );
      for (let i = 0; i < count; i += 1) {
        const b = i * 4;
        dummy.position.set(buf[b], buf[b + 1], buf[b + 2]);
        dummy.rotation.set(0, prefersReducedMotion ? 0 : elapsed * 0.8 + i, 0);
        dummy.scale.setScalar(buf[b + 3]);
        dummy.updateMatrix();
        crystalMeshRef.current.setMatrixAt(i, dummy.matrix);
      }
      crystalMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (bannerMeshRef.current && siegeCampState.shouldRender) {
      const buf = bannerBufRef.current;
      const count = fillSiegeCampBannerInstances(
        buf,
        siegeCampState.bannerCount,
        elapsed,
        prefersReducedMotion,
      );
      for (let i = 0; i < count; i += 1) {
        const b = i * 4;
        dummy.position.set(buf[b], buf[b + 1], buf[b + 2]);
        dummy.rotation.set(0, buf[b + 3], 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        bannerMeshRef.current.setMatrixAt(i, dummy.matrix);
      }
      bannerMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (batch2State.shouldRender) {
      if (orbitalDockMeshRef.current) {
        const buf = orbitalBufRef.current;
        const count = fillOrbitalDockInstances(
          buf,
          batch2State.orbitalDockNodes,
          elapsed,
          prefersReducedMotion,
        );
        for (let i = 0; i < count; i += 1) {
          const b = i * 4;
          dummy.position.set(buf[b], buf[b + 1], buf[b + 2]);
          dummy.rotation.set(0, buf[b + 3], 0);
          dummy.scale.setScalar(0.95);
          dummy.updateMatrix();
          orbitalDockMeshRef.current.setMatrixAt(i, dummy.matrix);
        }
        orbitalDockMeshRef.current.instanceMatrix.needsUpdate = true;
      }

      if (terraCrystalMeshRef.current) {
        const buf = terraBufRef.current;
        const count = fillTerraformingCrystalInstances(
          buf,
          batch2State.terraformingCrystals,
          elapsed,
          prefersReducedMotion,
        );
        for (let i = 0; i < count; i += 1) {
          const b = i * 4;
          dummy.position.set(buf[b], buf[b + 1], buf[b + 2]);
          dummy.rotation.set(0, buf[b + 3], 0);
          dummy.scale.setScalar(0.9);
          dummy.updateMatrix();
          terraCrystalMeshRef.current.setMatrixAt(i, dummy.matrix);
        }
        terraCrystalMeshRef.current.instanceMatrix.needsUpdate = true;
      }

      if (cemeteryLanternMeshRef.current) {
        const buf = cemeteryBufRef.current;
        const count = fillCemeteryLanternInstances(
          buf,
          batch2State.cemeteryLanterns,
          elapsed,
          prefersReducedMotion,
        );
        for (let i = 0; i < count; i += 1) {
          const b = i * 4;
          dummy.position.set(buf[b], buf[b + 1], buf[b + 2]);
          dummy.rotation.set(0, buf[b + 3], 0);
          dummy.scale.setScalar(0.7);
          dummy.updateMatrix();
          cemeteryLanternMeshRef.current.setMatrixAt(i, dummy.matrix);
        }
        cemeteryLanternMeshRef.current.instanceMatrix.needsUpdate = true;
      }

      if (astrolabeGroupRef.current && !prefersReducedMotion) {
        astrolabeGroupRef.current.rotation.y = elapsed * 0.45;
      }

      if (siegeSoldiersMeshRef.current && siegeCampState.shouldRender) {
        const pool = soldierMotionPoolRef.current;
        stepHumanoidMotionPoolInPlace(pool, 0.016, 'march', prefersReducedMotion);
        for (let i = 0; i < pool.count; i += 1) {
          const row = Math.floor(i / 4);
          const col = i % 4;
          const sx = -4.5 + col * 3.0;
          const sz = 6.5 + row * 2.8;
          dummy.position.set(sx, 1.05 + pool.bobY[i], sz);
          dummy.rotation.set(pool.leanPitch[i], Math.PI, pool.swayRoll[i]);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          siegeSoldiersMeshRef.current.setMatrixAt(i, dummy.matrix);
        }
        siegeSoldiersMeshRef.current.instanceMatrix.needsUpdate = true;
      }
    }
  });

  const handleSelectLandmark = (id: DiegeticLandmarkId) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    markDiegeticLandmarkVisited(saveId, id);
    selectDiegeticLandmark(id);
  };

  const triggerHtmlSelect = (id: DiegeticLandmarkId) => (ev: React.MouseEvent) => {
    ev.stopPropagation();
    markDiegeticLandmarkVisited(saveId, id);
    selectDiegeticLandmark(id);
  };

  if (
    !skyAnchorState.shouldRenderAnchorPlinth &&
    !siegeCampState.shouldRender &&
    !batch2State.shouldRender
  ) {
    return null;
  }

  return (
    <group name="diegetic-world-landmarks-layer">
      {/* ۱. لنگرگاه اتر جزیره شناور */}
      {skyAnchorState.shouldRenderAnchorPlinth && (
        <group
          name="diegetic-sky-island-anchor"
          position={[positions.sky.x, positions.sky.y - 22, positions.sky.z]}
          onClick={handleSelectLandmark('sky_island_anchor')}
        >
          <mesh geometry={resources.sculptedSkyGeo} material={resources.sculptedArchMat} position={[0, 0, 0]} />
          <instancedMesh
            ref={pylonMeshRef}
            args={[resources.pylonGeo, resources.pylonMat, skyAnchorState.pylonCount]}
          />
          <instancedMesh
            ref={crystalMeshRef}
            args={[resources.crystalGeo, resources.crystalMat, skyAnchorState.crystalRingCount]}
          />
          <mesh geometry={resources.beamGeo} material={resources.beamMat} position={[0, 14, 0]} />
          <WorldHtml position={[0, 26, 0]} center distanceFactor={210}>
            <button
              type="button"
              onClick={triggerHtmlSelect('sky_island_anchor')}
              className="pointer-events-auto min-h-[36px] rounded-xl border border-cyan-400/60 bg-slate-950/90 px-2.5 py-1 text-right text-[11px] font-extrabold text-cyan-200 shadow-lg transition hover:border-cyan-300 cursor-pointer whitespace-nowrap"
              dir="rtl"
            >
              ☁️ {skyAnchorState.badgeTitleFa}
            </button>
          </WorldHtml>
        </group>
      )}

      {/* ۲. لشکرگاه محاصره و دژ مرزی ۵۰۰ یگانی */}
      {siegeCampState.shouldRender && (
        <group
          name="diegetic-tactical-siege-camp"
          position={[positions.siege.x, positions.siege.y, positions.siege.z]}
          onClick={handleSelectLandmark('tactical_siege_camp')}
        >
          <mesh geometry={resources.sculptedSiegeGeo} material={resources.sculptedArchMat} position={[0, 0, 0]} />
          <mesh
            geometry={resources.commanderHumanoidGeo}
            material={resources.sculptedHumanoidMat}
            position={[0, 1.1, 4.2]}
          />
          <instancedMesh
            ref={siegeSoldiersMeshRef}
            args={[resources.soldierHumanoidGeo, resources.sculptedHumanoidMat, 12]}
          />
          <instancedMesh
            ref={tentMeshRef}
            args={[resources.tentGeo, resources.tentMat, siegeCampState.tentCount]}
          />
          <instancedMesh
            ref={bannerMeshRef}
            args={[resources.bannerGeo, resources.bannerMat, siegeCampState.bannerCount]}
          />
          <instancedMesh
            ref={siegeEngineMeshRef}
            args={[resources.siegeEngineGeo, resources.siegeEngineMat, siegeCampState.siegeEngineCount]}
          />
          <instancedMesh
            ref={towerMeshRef}
            args={[resources.towerGeo, resources.towerMat, siegeCampState.palisadeTowerCount]}
          />
          <WorldHtml position={[0, 14.5, 0]} center distanceFactor={210}>
            <button
              type="button"
              onClick={triggerHtmlSelect('tactical_siege_camp')}
              className="pointer-events-auto min-h-[36px] rounded-xl border border-amber-400/65 bg-slate-950/90 px-2.5 py-1 text-right text-[11px] font-extrabold text-amber-200 shadow-lg transition hover:border-amber-300 cursor-pointer whitespace-nowrap"
              dir="rtl"
            >
              ⚔️ {siegeCampState.badgeTitleFa}
            </button>
          </WorldHtml>
        </group>
      )}

      {/* ۳ تا ۸: مکان‌های زنده دسته دوم (فازهای ۱۱ تا ۱۶) */}
      {batch2State.shouldRender && (
        <>
          {/* فاز ۱۱: محراب شکل‌دهی اقلیم */}
          <group
            name="diegetic-terraforming-monolith"
            position={[positions.terra.x, positions.terra.y, positions.terra.z]}
            onClick={handleSelectLandmark('terraforming_monolith')}
          >
            <mesh geometry={resources.sculptedTerraGeo} material={resources.sculptedArchMat} position={[0, 0, 0]} />
            <instancedMesh
              ref={terraCrystalMeshRef}
              args={[resources.crystalGeo, resources.terraMat, batch2State.terraformingCrystals]}
            />
            <WorldHtml position={[0, 19, 0]} center distanceFactor={210}>
              <button
                type="button"
                onClick={triggerHtmlSelect('terraforming_monolith')}
                className="pointer-events-auto min-h-[36px] rounded-xl border border-teal-400/60 bg-slate-950/90 px-2.5 py-1 text-right text-[11px] font-extrabold text-teal-200 shadow-lg transition hover:border-teal-300 cursor-pointer whitespace-nowrap"
                dir="rtl"
              >
                🏔️ محراب شکل‌دهی اقلیم
              </button>
            </WorldHtml>
          </group>

          {/* فاز ۱۲: بازارچه و کاروانسرای زنده */}
          <group
            name="diegetic-bazaar-pavilion"
            position={[positions.bazaar.x, positions.bazaar.y, positions.bazaar.z]}
            onClick={handleSelectLandmark('bazaar_pavilion')}
          >
            <mesh geometry={resources.plinthGeo} material={resources.plinthMat} position={[0, 0.9, 0]} />
            <instancedMesh
              ref={bazaarCanopyMeshRef}
              args={[resources.tentGeo, resources.bazaarMat, batch2State.bazaarCanopies]}
            />
            <WorldHtml position={[0, 11, 0]} center distanceFactor={210}>
              <button
                type="button"
                onClick={triggerHtmlSelect('bazaar_pavilion')}
                className="pointer-events-auto min-h-[36px] rounded-xl border border-amber-300/60 bg-slate-950/90 px-2.5 py-1 text-right text-[11px] font-extrabold text-amber-100 shadow-lg transition hover:border-amber-200 cursor-pointer whitespace-nowrap"
                dir="rtl"
              >
                🏪 بازارچه و کاروانسرای زنده
              </button>
            </WorldHtml>
          </group>

          {/* فاز ۱۳: بندرگاه مداری ناوگان و ابرسازه‌ها در مدار آسمان */}
          <group
            name="diegetic-orbital-shipyard-ring"
            position={[positions.orbit.x, positions.orbit.y, positions.orbit.z]}
            onClick={handleSelectLandmark('orbital_shipyard_ring')}
          >
            <mesh
              geometry={resources.orbitalRingGeo}
              material={resources.orbitalMat}
              rotation={[Math.PI / 2, 0, 0]}
            />
            <instancedMesh
              ref={orbitalDockMeshRef}
              args={[resources.siegeEngineGeo, resources.orbitalMat, batch2State.orbitalDockNodes]}
            />
            <WorldHtml position={[0, 14, 0]} center distanceFactor={240}>
              <button
                type="button"
                onClick={triggerHtmlSelect('orbital_shipyard_ring')}
                className="pointer-events-auto min-h-[36px] rounded-xl border border-indigo-400/65 bg-slate-950/90 px-2.5 py-1 text-right text-[11px] font-extrabold text-indigo-200 shadow-lg transition hover:border-indigo-300 cursor-pointer whitespace-nowrap"
                dir="rtl"
              >
                🛸 بندرگاه مداری ناوگان
              </button>
            </WorldHtml>
          </group>

          {/* فاز ۱۴: اسطرلاب دائو و آزمایشگاه یکپارچه */}
          <group
            name="diegetic-dao-astrolabe-hub"
            position={[positions.dao.x, positions.dao.y, positions.dao.z]}
            onClick={handleSelectLandmark('dao_astrolabe_hub')}
          >
            <mesh geometry={resources.plinthGeo} material={resources.plinthMat} position={[0, 0.9, 0]} />
            <group ref={astrolabeGroupRef} position={[0, 11.5, 0]}>
              <mesh geometry={resources.astrolabeRingGeo} material={resources.daoMat} />
              <mesh
                geometry={resources.astrolabeRingGeo}
                material={resources.daoMat}
                rotation={[Math.PI / 2, 0.4, 0]}
                scale={0.78}
              />
            </group>
            <WorldHtml position={[0, 22, 0]} center distanceFactor={210}>
              <button
                type="button"
                onClick={triggerHtmlSelect('dao_astrolabe_hub')}
                className="pointer-events-auto min-h-[36px] rounded-xl border border-fuchsia-400/65 bg-slate-950/90 px-2.5 py-1 text-right text-[11px] font-extrabold text-fuchsia-200 shadow-lg transition hover:border-fuchsia-300 cursor-pointer whitespace-nowrap"
                dir="rtl"
              >
                ✨ اسطرلاب دائو و آزمایشگاه
              </button>
            </WorldHtml>
          </group>

          {/* فاز ۱۵: تالار شورا و انجمن شکارچیان */}
          <group
            name="diegetic-council-guild-precinct"
            position={[positions.council.x, positions.council.y, positions.council.z]}
            onClick={handleSelectLandmark('council_guild_precinct')}
          >
            <mesh geometry={resources.domeGeo} material={resources.councilMat} position={[0, 5.2, 0]} />
            <instancedMesh
              ref={councilPillarMeshRef}
              args={[resources.pylonGeo, resources.councilMat, batch2State.councilPillars]}
            />
            <WorldHtml position={[0, 14.5, 0]} center distanceFactor={210}>
              <button
                type="button"
                onClick={triggerHtmlSelect('council_guild_precinct')}
                className="pointer-events-auto min-h-[36px] rounded-xl border border-emerald-400/65 bg-slate-950/90 px-2.5 py-1 text-right text-[11px] font-extrabold text-emerald-200 shadow-lg transition hover:border-emerald-300 cursor-pointer whitespace-nowrap"
                dir="rtl"
              >
                🏛️ تالار شورا و انجمن شکارچیان
              </button>
            </WorldHtml>
          </group>

          {/* فاز ۱۶: باغ آرامستان و محراب تناسخ */}
          <group
            name="diegetic-ancestral-cemetery-shrine"
            position={[positions.cemetery.x, positions.cemetery.y, positions.cemetery.z]}
            onClick={handleSelectLandmark('ancestral_cemetery_shrine')}
          >
            <mesh geometry={resources.plinthGeo} material={resources.plinthMat} position={[0, 0.9, 0]} />
            <instancedMesh
              ref={cemeteryLanternMeshRef}
              args={[resources.crystalGeo, resources.cemeteryMat, batch2State.cemeteryLanterns]}
            />
            <WorldHtml position={[0, 11.5, 0]} center distanceFactor={210}>
              <button
                type="button"
                onClick={triggerHtmlSelect('ancestral_cemetery_shrine')}
                className="pointer-events-auto min-h-[36px] rounded-xl border border-purple-400/65 bg-slate-950/90 px-2.5 py-1 text-right text-[11px] font-extrabold text-purple-200 shadow-lg transition hover:border-purple-300 cursor-pointer whitespace-nowrap"
                dir="rtl"
              >
                🕯️ باغ آرامستان و محراب تناسخ
              </button>
            </WorldHtml>
          </group>
        </>
      )}
    </group>
  );
};

export default DiegeticWorldLandmarks3D;
