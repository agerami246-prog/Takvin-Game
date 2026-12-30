import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { HeroVisualProfile } from '../utils/heroVisualProfile';
import {
  THERMAL_PROFILE_CHANGE_EVENT,
  applyThermalProfileToRenderer,
  resolveInitialThermalProfile,
} from '../utils/planetThermalRuntimeBridge';
import { getThermalProfile, isThermalPresetId } from '../utils/thermalPerformanceEngine';
import { resolveHeroTrainingViewportSpec } from '../utils/heroTrainingViewportEngine';
import { startVisibilityAwareAnimationLoop } from '../utils/visibilityAwareAnimationLoop';
import {
  DEFAULT_DAO_CHARACTER_RADIUS,
  DEFAULT_DAO_SAFE_MARGIN,
  computeSafeDaoEffectPlacement,
  computeSafeDaoEffectPlacementInPlace,
  createSafeDaoEffectPlacementScratch,
} from '../utils/lawComprehensionSafetyEngine';

type DisposableRenderer = Pick<THREE.WebGLRenderer, 'dispose'>;

export function disposeHeroTraining3DResources(
  scene: THREE.Scene,
  renderer: DisposableRenderer | null,
): void {
  const disposedGeometries = new Set<THREE.BufferGeometry>();
  const disposedMaterials = new Set<THREE.Material>();
  const disposedTextures = new Set<THREE.Texture>();

  const disposeTextures = (value: unknown, visited: WeakSet<object>): void => {
    if (value instanceof THREE.Texture) {
      if (!disposedTextures.has(value)) {
        disposedTextures.add(value);
        value.dispose();
      }
      return;
    }
    if (!value || typeof value !== 'object' || visited.has(value)) return;
    visited.add(value);
    if (Array.isArray(value)) {
      value.forEach((item) => disposeTextures(item, visited));
      return;
    }
    if (Object.getPrototypeOf(value) === Object.prototype) {
      Object.values(value).forEach((item) => disposeTextures(item, visited));
    }
  };

  scene.traverse((object) => {
    const renderable = object as THREE.Mesh;
    const geometry = renderable.geometry;
    if (geometry && !disposedGeometries.has(geometry)) {
      disposedGeometries.add(geometry);
      geometry.dispose();
    }

    const materials = Array.isArray(renderable.material)
      ? renderable.material
      : renderable.material
        ? [renderable.material]
        : [];
    for (const material of materials) {
      if (disposedMaterials.has(material)) continue;
      disposedMaterials.add(material);
      const visited = new WeakSet<object>();
      Object.values(material).forEach((value) => disposeTextures(value, visited));
      material.dispose();
    }
  });

  renderer?.dispose();
}

export const HERO_TRAINING_MODES = [
  { id: 'workout', label: 'ورزش', ariaLabel: 'تمرین ورزش' },
  { id: 'combat', label: 'مبارزه', ariaLabel: 'تمرین مبارزه' },
  { id: 'study', label: 'مطالعه', ariaLabel: 'تمرین مطالعه' },
  { id: 'dao', label: 'درک قانون', ariaLabel: 'تمرین درک قانون' },
] as const;

export type HeroTrainingMode = (typeof HERO_TRAINING_MODES)[number]['id'];

export interface HeroTraining3DViewportProps {
  heroName?: string;
  mode?: HeroTrainingMode;
  visualProfile?: HeroVisualProfile;
  raceId?: string;
  activeAnimation?: string;
  animationTriggerKey?: number;
  className?: string;
}

const POSE_SIZE = 11;

function setTrainingPose(mode: HeroTrainingMode, phase: number, pose: Float32Array): void {
  pose.fill(0);
  switch (mode) {
    case 'workout':
      pose[1] = Math.max(0, Math.sin(phase * 2)) * -0.15;
      pose[3] = 0.12 + Math.max(0, Math.sin(phase * 2)) * 0.24;
      pose[5] = -0.04;
      pose[7] = -0.34 + Math.sin(phase * 2) * 0.1;
      pose[8] = 0.34 - Math.sin(phase * 2) * 0.1;
      pose[9] = Math.sin(phase * 2) * 0.16;
      pose[10] = -Math.sin(phase * 2) * 0.16;
      break;
    case 'combat': {
      const strike = Math.pow(Math.max(0, Math.sin(phase * 2.4)), 5);
      pose[0] = strike * 0.12;
      pose[2] = strike * -0.2;
      pose[3] = -0.16 - strike * 0.22;
      pose[4] = -0.08;
      pose[6] = Math.sin(phase * 2.4) * 0.12;
      pose[7] = -0.45 + strike * 1.25;
      pose[8] = 0.44 - strike * 0.5;
      pose[9] = 0.34 + strike * 0.2;
      pose[10] = -0.32 - strike * 0.18;
      break;
    }
    case 'study':
      pose[1] = Math.sin(phase * 1.4) * 0.018;
      pose[3] = 0.08 + Math.sin(phase * 1.4) * 0.025;
      pose[5] = 0.2 + Math.sin(phase * 0.7) * 0.04;
      pose[7] = -0.38 + Math.sin(phase * 1.8) * 0.12;
      pose[8] = 0.32 + Math.sin(phase * 1.8 + 1) * 0.1;
      pose[9] = 0.04;
      pose[10] = -0.04;
      break;
    case 'dao':
      pose[1] = 0.16 + Math.sin(phase * 1.2) * 0.045;
      pose[3] = -0.08;
      pose[5] = Math.sin(phase * 0.8) * 0.04;
      pose[7] = -0.92;
      pose[8] = 0.92;
      pose[9] = -0.18;
      pose[10] = 0.18;
      break;
  }
}

export const HeroTraining3DViewport: React.FC<HeroTraining3DViewportProps> = ({
  heroName,
  mode = 'workout',
  visualProfile,
  raceId,
  className,
}) => {
  const safeHeroName = heroName && heroName.trim().length > 0 ? heroName : 'قهرمان تمرینی';
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isUnavailable, setIsUnavailable] = useState(false);
  const modeRef = useRef<HeroTrainingMode>(mode);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !visualProfile) return;

    const scene = new THREE.Scene();
    let renderer: THREE.WebGLRenderer | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let activeThermalProfile = resolveInitialThermalProfile();
    let removeThermalProfileListener: (() => void) | null = null;
    let activeMode: HeroTrainingMode = modeRef.current;
    let previousMode = activeMode;
    let transitionStart = 0;

    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: activeThermalProfile.enableAntialias,
        powerPreference: activeThermalProfile.powerPreference,
      });
      applyThermalProfileToRenderer(
        renderer,
        activeThermalProfile,
        window.devicePixelRatio || 1,
      );
      renderer.outputColorSpace = THREE.SRGBColorSpace;

      const handleThermalProfileChange = (event: Event) => {
        const detail = (event as CustomEvent<unknown>).detail;
        activeThermalProfile = isThermalPresetId(detail)
          ? getThermalProfile(detail)
          : resolveInitialThermalProfile();
        if (renderer) {
          applyThermalProfileToRenderer(
            renderer,
            activeThermalProfile,
            window.devicePixelRatio || 1,
          );
        }
      };
      window.addEventListener(THERMAL_PROFILE_CHANGE_EVENT, handleThermalProfileChange);
      removeThermalProfileListener = () => {
        window.removeEventListener(THERMAL_PROFILE_CHANGE_EVENT, handleThermalProfileChange);
      };

      const camera = new THREE.PerspectiveCamera(37, 1, 0.1, 50);
      camera.position.set(0, 2.45, 7.8);
      camera.lookAt(0, 1.1, 0);

      scene.background = new THREE.Color(0x17100b);
      scene.fog = new THREE.Fog(0x17100b, 9, 23);
      scene.add(new THREE.HemisphereLight(0xffdfb5, 0x33231a, 2.1));
      const keyLight = new THREE.DirectionalLight(0xffd49a, 3.2);
      keyLight.position.set(-3.5, 6, 4);
      scene.add(keyLight);
      const rimLight = new THREE.PointLight(0xff8a43, 26, 12, 2);
      rimLight.position.set(3.2, 3.6, -2.4);
      scene.add(rimLight);
      const tomeLight = new THREE.PointLight(0x52e6d1, 9, 5, 2);
      tomeLight.position.set(0.7, 1.8, 0.3);
      scene.add(tomeLight);

      const rig = new THREE.Group();
      rig.position.set(-0.45, 0, 0.15);
      scene.add(rig);

      const heroMaterial = new THREE.MeshStandardMaterial({
        color: visualProfile.armorColor,
        roughness: 0.55,
        metalness: 0.12,
      });
      const trimMaterial = new THREE.MeshStandardMaterial({
        color: visualProfile.accentColor,
        roughness: 0.38,
        metalness: 0.32,
      });
      const skinMaterial = new THREE.MeshStandardMaterial({ color: visualProfile.skinColor, roughness: 0.75 });
      const cloakMaterial = new THREE.MeshStandardMaterial({
        color: visualProfile.cloakColor,
        roughness: 0.82,
        side: THREE.DoubleSide,
      });
      const headgearMaterial = new THREE.MeshStandardMaterial({
        color: visualProfile.headgearColor,
        metalness: 0.32,
        roughness: 0.48,
      });
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.56, 4, 8), heroMaterial);
      torso.position.y = 1.03;
      rig.add(torso);

      const cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.32), cloakMaterial);
      cloak.position.set(0, 1.02, -0.22);
      cloak.rotation.x = 0.08;
      if (visualProfile.cloakStyle === 'split_cape') {
        cloak.scale.set(0.82, 1, 1);
        cloak.rotation.z = 0.08;
      } else if (visualProfile.cloakStyle === 'royal_mantle') {
        cloak.scale.set(1.12, 1.13, 1);
      } else if (visualProfile.cloakStyle === 'starfall_cape') {
        cloak.scale.set(1.2, 1.22, 1);
      } else if (visualProfile.cloakStyle === 'arcane_cloak') {
        cloak.scale.set(1.05, 1.08, 1);
      }
      rig.add(cloak);

      const chestPlate = new THREE.Mesh(
        visualProfile.armorStyle === 'arcane_robes'
          ? new THREE.ConeGeometry(0.37, 0.62, 6)
          : visualProfile.armorStyle === 'celestial_armor'
            ? new THREE.OctahedronGeometry(0.39, 0)
            : new THREE.BoxGeometry(0.58, visualProfile.armorStyle === 'relic_armor' ? 0.68 : 0.58, 0.16),
        heroMaterial,
      );
      chestPlate.position.set(0, 1.02, 0.29);
      chestPlate.rotation.x = visualProfile.armorStyle === 'arcane_robes' ? 0.16 : 0;
      rig.add(chestPlate);
      const armorTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.055, 0.035),
        new THREE.MeshStandardMaterial({ color: visualProfile.armorTrimColor, metalness: 0.48, roughness: 0.36 }),
      );
      armorTrim.position.set(0, 0.83, 0.39);
      rig.add(armorTrim);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.245, 16, 12), skinMaterial);
      head.position.y = 1.78;
      if (visualProfile.rarity !== 'common') {
        if (visualProfile.headModel === 'reptilian') head.scale.set(0.92, 0.94, 1.18);
        else if (visualProfile.headModel === 'mechanical') head.scale.set(1.02, 0.98, 1.02);
        else if (visualProfile.headModel === 'fae') head.scale.set(0.94, 1.04, 0.94);
      }
      rig.add(head);

      const headgear = new THREE.Group();
      if (visualProfile.headgear === 'hood') {
        const hood = new THREE.Mesh(new THREE.SphereGeometry(0.29, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), headgearMaterial);
        hood.scale.set(1.12, 1.02, 1.05);
        headgear.add(hood);
      } else if (visualProfile.headgear === 'circlet' || visualProfile.headgear === 'arcane_circlet') {
        const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 6, 24), headgearMaterial);
        circlet.position.y = 0.02;
        circlet.rotation.x = Math.PI / 2;
        headgear.add(circlet);
      } else if (visualProfile.headgear === 'visor') {
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.1, 0.29), headgearMaterial);
        visor.position.set(0, -0.04, 0.17);
        headgear.add(visor);
      } else {
        const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), headgearMaterial);
        helmet.scale.set(1.12, 1.08, 1.05);
        headgear.add(helmet);
        if (visualProfile.headgear === 'horned_helm' || visualProfile.headgear === 'rune_helm') {
          for (const side of [-1, 1]) {
            const horn = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.34, 6), trimMaterial);
            horn.position.set(side * 0.23, 0.1, -0.015);
            horn.rotation.z = side * -0.48;
            headgear.add(horn);
          }
        } else {
          const crest = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.24, 6), trimMaterial);
          crest.position.set(0, 0.27, 0);
          headgear.add(crest);
        }
        if (visualProfile.headgear === 'legendary_crest' || visualProfile.headgear === 'mythic_crown') {
          for (const side of [-1, 1]) {
            const crownPoint = new THREE.Mesh(new THREE.ConeGeometry(0.055, visualProfile.headgear === 'mythic_crown' ? 0.42 : 0.3, 5), headgearMaterial);
            crownPoint.position.set(side * 0.19, 0.2, 0);
            crownPoint.rotation.z = side * -0.28;
            headgear.add(crownPoint);
          }
        }
      }
      headgear.position.y = 1.99;
      rig.add(headgear);

      const auraMaterial = new THREE.MeshBasicMaterial({
        color: visualProfile.auraColor,
        transparent: true,
        opacity: visualProfile.rarity === 'mythic' ? 0.75 : 0.58,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const auraRing = visualProfile.auraStyle === 'none'
        ? null
        : new THREE.Mesh(
            new THREE.TorusGeometry(visualProfile.rarity === 'mythic' ? 0.62 : 0.54, visualProfile.rarity === 'mythic' ? 0.025 : 0.016, 6, 48),
            auraMaterial,
          );
      if (auraRing) {
        auraRing.position.set(0, visualProfile.auraStyle === 'celestial_halo' ? 2.35 : 1.9, -0.08);
        auraRing.rotation.x = visualProfile.auraStyle === 'arcane_orbit' ? 0.8 : Math.PI / 2;
        rig.add(auraRing);
      }

      const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0x20140f });
      for (const eyeX of [-0.085, 0.085]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), eyeMaterial);
        eye.position.set(eyeX, 1.8, 0.226);
        rig.add(eye);
      }

      const leftArmPivot = new THREE.Group();
      leftArmPivot.position.set(-0.39, 1.3, 0);
      rig.add(leftArmPivot);
      const rightArmPivot = new THREE.Group();
      rightArmPivot.position.set(0.39, 1.3, 0);
      rig.add(rightArmPivot);
      const armGeometry = new THREE.CapsuleGeometry(0.095, 0.39, 3, 7);
      const leftArm = new THREE.Mesh(armGeometry, heroMaterial);
      leftArm.position.y = -0.29;
      leftArmPivot.add(leftArm);
      const rightArm = new THREE.Mesh(armGeometry, heroMaterial);
      rightArm.position.y = -0.29;
      rightArmPivot.add(rightArm);

      const leftLegPivot = new THREE.Group();
      leftLegPivot.position.set(-0.19, 0.62, 0);
      rig.add(leftLegPivot);
      const rightLegPivot = new THREE.Group();
      rightLegPivot.position.set(0.19, 0.62, 0);
      rig.add(rightLegPivot);
      const legGeometry = new THREE.CapsuleGeometry(0.12, 0.42, 3, 7);
      const leftLeg = new THREE.Mesh(legGeometry, heroMaterial);
      leftLeg.position.y = -0.29;
      leftLegPivot.add(leftLeg);
      const rightLeg = new THREE.Mesh(legGeometry, heroMaterial);
      rightLeg.position.y = -0.29;
      rightLegPivot.add(rightLeg);

      if (visualProfile.rarity === 'common') {
        const shield = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.17, 0.3, 3, 6),
          new THREE.MeshStandardMaterial({ color: visualProfile.shieldColor, metalness: 0.32, roughness: 0.48 }),
        );
        shield.position.set(-0.49, 0.9, 0.17);
        shield.rotation.z = -0.16;
        rig.add(shield);
      }

      const weapon = new THREE.Group();
      const weaponMaterial = new THREE.MeshStandardMaterial({
        color: visualProfile.weaponColor,
        metalness: 0.74,
        roughness: 0.26,
        emissive: visualProfile.weapon === 'plasma' ? visualProfile.weaponColor : 0x000000,
        emissiveIntensity: visualProfile.weapon === 'plasma' ? 0.65 : 0,
      });
      const weaponHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.25, 8), trimMaterial);
      weaponHandle.position.y = -0.56;
      weapon.add(weaponHandle);
      if (visualProfile.weapon === 'staff') {
        const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.94, 8), weaponMaterial);
        staff.position.y = -0.88;
        weapon.add(staff);
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), trimMaterial);
        orb.position.y = -0.38;
        weapon.add(orb);
      } else if (visualProfile.weapon === 'hammer') {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.72, 8), trimMaterial);
        shaft.position.y = -0.84;
        weapon.add(shaft);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.2), weaponMaterial);
        head.position.y = -0.53;
        weapon.add(head);
      } else if (visualProfile.weapon === 'bow') {
        const bow = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.035, 6, 16, Math.PI), weaponMaterial);
        bow.position.y = -0.77;
        bow.rotation.z = Math.PI / 2;
        weapon.add(bow);
      } else if (visualProfile.weapon === 'scythe') {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.9, 8), trimMaterial);
        shaft.position.y = -0.83;
        weapon.add(shaft);
        const blade = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 6, 16, Math.PI * 0.72), weaponMaterial);
        blade.position.set(0.08, -0.45, 0);
        blade.rotation.set(0, 0, 0.75);
        weapon.add(blade);
      } else if (visualProfile.weapon === 'plasma') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.58, 0.14), weaponMaterial);
        body.position.y = -0.78;
        weapon.add(body);
      } else {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.72, 0.035), weaponMaterial);
        blade.position.y = -0.96;
        weapon.add(blade);
      }
      rig.add(weapon);

      const floorMaterial = new THREE.MeshStandardMaterial({ color: 0x493326, roughness: 0.9 });
      const tileMaterialA = new THREE.MeshStandardMaterial({ color: 0x604634, roughness: 0.85 });
      const tileMaterialB = new THREE.MeshStandardMaterial({ color: 0x533c2d, roughness: 0.88 });
      const woodMaterial = new THREE.MeshStandardMaterial({ color: 0x67452d, roughness: 0.82 });
      const darkWoodMaterial = new THREE.MeshStandardMaterial({ color: 0x38271e, roughness: 0.76 });
      const stoneMaterial = new THREE.MeshStandardMaterial({ color: 0x71645a, roughness: 0.78 });
      const glowMaterial = new THREE.MeshStandardMaterial({
        color: 0x68dccc,
        emissive: 0x0f736b,
        emissiveIntensity: 1.2,
        roughness: 0.28,
      });

      const floor = new THREE.Mesh(new THREE.BoxGeometry(12, 0.16, 9), floorMaterial);
      floor.position.set(0, -0.14, 0);
      scene.add(floor);
      const tileGeometry = new THREE.BoxGeometry(1.1, 0.025, 1.1);
      for (let x = -5; x <= 5; x += 1) {
        for (let z = -4; z <= 4; z += 1) {
          const tile = new THREE.Mesh((x + z) % 2 === 0 ? tileGeometry : new THREE.BoxGeometry(1.1, 0.025, 1.1), (x + z) % 2 === 0 ? tileMaterialA : tileMaterialB);
          tile.position.set(x, -0.045, z);
          scene.add(tile);
        }
      }
      const pillarGeometry = new THREE.CylinderGeometry(0.22, 0.28, 4.2, 8);
      for (const x of [-4.6, 4.6]) {
        for (const z of [-3.1, 3.1]) {
          const pillar = new THREE.Mesh(pillarGeometry, darkWoodMaterial);
          pillar.position.set(x, 2.02, z);
          scene.add(pillar);
          const capital = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.22, 0.65), trimMaterial);
          capital.position.set(x, 3.9, z);
          scene.add(capital);
        }
      }
      const topBeam = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.24, 0.3), darkWoodMaterial);
      topBeam.position.set(0, 4.08, -3.1);
      scene.add(topBeam);

      const modeStations: Record<HeroTrainingMode, THREE.Group> = {
        workout: new THREE.Group(),
        combat: new THREE.Group(),
        study: new THREE.Group(),
        dao: new THREE.Group(),
      };
      Object.values(modeStations).forEach((station) => scene.add(station));

      const mat = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.045, 1.5), new THREE.MeshStandardMaterial({ color: 0x286a63, roughness: 0.82 }));
      mat.position.set(-0.2, 0.03, 0.35);
      modeStations.workout.add(mat);
      const weightBar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.35, 10), trimMaterial);
      weightBar.rotation.z = Math.PI / 2;
      weightBar.position.set(-0.2, 0.22, -0.85);
      modeStations.workout.add(weightBar);
      for (const side of [-1, 1]) {
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.13, 16), darkWoodMaterial);
        plate.rotation.z = Math.PI / 2;
        plate.position.set(-0.2 + side * 0.9, 0.22, -0.85);
        modeStations.workout.add(plate);
        const kettlebell = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), trimMaterial);
        kettlebell.scale.set(0.82, 1.1, 0.78);
        kettlebell.position.set(1.7, 0.18, 0.25 + side * 0.35);
        modeStations.workout.add(kettlebell);
      }

      const dummyPost = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 1.55, 10), darkWoodMaterial);
      dummyPost.position.set(1.55, 0.76, 0.1);
      modeStations.combat.add(dummyPost);
      const dummyBody = new THREE.Group();
      dummyBody.position.set(1.55, 1.65, 0.1);
      modeStations.combat.add(dummyBody);
      const dummyTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.3, 0.92, 10), woodMaterial);
      dummyBody.add(dummyTorso);
      const dummyHead = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), woodMaterial);
      dummyHead.position.y = 0.68;
      dummyBody.add(dummyHead);
      const dummyArms = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 1.14, 8), trimMaterial);
      dummyArms.rotation.z = Math.PI / 2;
      dummyArms.position.y = 0.22;
      dummyBody.add(dummyArms);
      const combatRing = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.035, 8, 48), trimMaterial);
      combatRing.rotation.x = -Math.PI / 2;
      combatRing.position.set(0.2, 0.035, 0.1);
      modeStations.combat.add(combatRing);

      const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.75), woodMaterial);
      deskTop.position.set(1.35, 1.02, -0.6);
      modeStations.study.add(deskTop);
      for (const legX of [0.78, 1.92]) {
        const deskLeg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1, 0.1), darkWoodMaterial);
        deskLeg.position.set(legX, 0.52, -0.6);
        modeStations.study.add(deskLeg);
      }
      const tomeBase = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.12, 0.58), darkWoodMaterial);
      tomeBase.position.set(1.25, 1.16, -0.58);
      modeStations.study.add(tomeBase);
      const tomePageMaterial = new THREE.MeshStandardMaterial({ color: 0xf4d99e, emissive: 0xa97736, emissiveIntensity: 0.65, roughness: 0.7 });
      const tomePages = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.035, 0.52), tomePageMaterial);
      tomePages.position.set(1.25, 1.24, -0.58);
      modeStations.study.add(tomePages);
      const tomeSpine = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.54), trimMaterial);
      tomeSpine.position.set(1.25, 1.22, -0.58);
      modeStations.study.add(tomeSpine);
      const floatingScrolls: THREE.Group[] = [];
      for (let scrollIndex = 0; scrollIndex < 3; scrollIndex += 1) {
        const scroll = new THREE.Group();
        const paper = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.48, 12), tomePageMaterial);
        paper.rotation.z = Math.PI / 2;
        scroll.add(paper);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 12), trimMaterial);
        cap.rotation.z = Math.PI / 2;
        cap.position.x = 0.25;
        scroll.add(cap);
        scroll.position.set(2.2 + scrollIndex * 0.12, 1.65 + scrollIndex * 0.42, -0.4 - scrollIndex * 0.18);
        modeStations.study.add(scroll);
        floatingScrolls.push(scroll);
      }

      const heroCenterX = -0.45;
      const heroCenterZ = 0.15;
      const safeGroundRing = computeSafeDaoEffectPlacement({
        mode: 'orbit_ring',
        characterX: heroCenterX,
        characterY: 0,
        characterZ: heroCenterZ,
        characterRadius: DEFAULT_DAO_CHARACTER_RADIUS,
        effectRadius: 0.04,
        minMargin: DEFAULT_DAO_SAFE_MARGIN,
        requestedOrbitRadius: 1.02,
        effectY: 0.04,
      });
      // Offset the stone dao altar cleanly aside so it never slices through the hero's legs
      const safeAltarPos = computeSafeDaoEffectPlacement({
        mode: 'offset_orb',
        characterX: heroCenterX,
        characterY: 0,
        characterZ: heroCenterZ,
        characterRadius: DEFAULT_DAO_CHARACTER_RADIUS,
        effectRadius: 0.68,
        minMargin: DEFAULT_DAO_SAFE_MARGIN,
        requestedOffsetX: 1.65,
        requestedOffsetZ: -0.25,
        effectY: 0.24,
      });
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.68, 0.48, 8), stoneMaterial);
      pedestal.position.set(safeAltarPos.x, 0.24, safeAltarPos.z);
      modeStations.dao.add(pedestal);
      const pedestalTop = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.56, 0.12, 8), trimMaterial);
      pedestalTop.position.set(safeAltarPos.x, 0.54, safeAltarPos.z);
      modeStations.dao.add(pedestalTop);
      const lawRings: THREE.Mesh[] = [];
      for (let ringIndex = 0; ringIndex < 3; ringIndex += 1) {
        const ringPlacement = computeSafeDaoEffectPlacement({
          mode: 'orbit_ring',
          characterX: heroCenterX,
          characterY: 0,
          characterZ: heroCenterZ,
          characterRadius: DEFAULT_DAO_CHARACTER_RADIUS,
          effectRadius: 0.08,
          minMargin: DEFAULT_DAO_SAFE_MARGIN + 0.1,
          requestedOrbitRadius: 1.04 + ringIndex * 0.17,
          effectY: 1.48 + ringIndex * 0.18,
        });
        const lawRing = new THREE.Mesh(
          new THREE.TorusGeometry(ringPlacement.orbitRadius, 0.018, 6, 72),
          ringIndex === 1 ? trimMaterial : glowMaterial,
        );
        lawRing.position.set(ringPlacement.x, ringPlacement.y, ringPlacement.z);
        lawRing.rotation.set(0.45 + ringIndex * 0.38, 0, ringIndex * 0.5);
        modeStations.dao.add(lawRing);
        lawRings.push(lawRing);
      }
      const daoAura = new THREE.Mesh(
        new THREE.TorusGeometry(safeGroundRing.orbitRadius, 0.02, 6, 56),
        glowMaterial,
      );
      daoAura.rotation.x = -Math.PI / 2;
      daoAura.position.set(safeGroundRing.x, 0.08, safeGroundRing.z);
      modeStations.dao.add(daoAura);
      const daoSparkPlacementScratch = createSafeDaoEffectPlacementScratch();

      const ambientPositions = new Float32Array(84 * 3);
      for (let index = 0; index < 84; index += 1) {
        ambientPositions[index * 3] = ((index * 37) % 100) / 10 - 5;
        ambientPositions[index * 3 + 1] = 0.25 + ((index * 17) % 360) / 100;
        ambientPositions[index * 3 + 2] = ((index * 53) % 80) / 10 - 4;
      }
      const ambientGeometry = new THREE.BufferGeometry();
      ambientGeometry.setAttribute('position', new THREE.BufferAttribute(ambientPositions, 3));
      const ambientParticles = new THREE.Points(
        ambientGeometry,
        new THREE.PointsMaterial({ color: 0xffd28a, size: 0.035, transparent: true, opacity: 0.58, depthWrite: false }),
      );
      scene.add(ambientParticles);

      const sparkPositions = new Float32Array(24 * 3);
      const sparkGeometry = new THREE.BufferGeometry();
      sparkGeometry.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
      const sparks = new THREE.Points(
        sparkGeometry,
        new THREE.PointsMaterial({ color: 0xffc45a, size: 0.075, transparent: true, opacity: 0.95, depthWrite: false }),
      );
      scene.add(sparks);

      const trainingRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.018, 6, 56), glowMaterial);
      trainingRing.rotation.x = -Math.PI / 2;
      trainingRing.position.set(-0.45, 0.035, 0.15);
      scene.add(trainingRing);

      for (const trainingMode of Object.keys(modeStations) as HeroTrainingMode[]) {
        modeStations[trainingMode].visible = trainingMode === activeMode;
      }
      weapon.visible = true;
      if (activeMode === 'dao') rig.position.y = 0.16;

      const resize = () => {
        if (!renderer) return;
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;
        if (width <= 0 || height <= 0) return;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      };

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(canvas);
      } else {
        window.addEventListener('resize', resize);
      }
      resize();

      const currentPose = new Float32Array(POSE_SIZE);
      const previousPose = new Float32Array(POSE_SIZE);
      let frameTime = 0;
      let lastFrameTime = 0;
      const renderFrame = (now: number) => {
        frameTime = now * 0.001;
        if (lastFrameTime === 0) lastFrameTime = frameTime;
        const delta = Math.min(0.05, Math.max(0, frameTime - lastFrameTime));
        lastFrameTime = frameTime;
        const requestedMode = modeRef.current;
        if (requestedMode !== activeMode) {
          previousMode = activeMode;
          activeMode = requestedMode;
          transitionStart = frameTime;
          modeStations[previousMode].visible = true;
          modeStations[activeMode].visible = true;
          modeStations[previousMode].scale.y = 1;
          modeStations[activeMode].scale.y = 0.001;
        }
        const transitionProgress = Math.min(1, (frameTime - transitionStart) / 0.62);
        const blend = transitionProgress * transitionProgress * (3 - 2 * transitionProgress);
        const phase = frameTime * 2.5;
        setTrainingPose(previousMode, phase, previousPose);
        setTrainingPose(activeMode, phase, currentPose);
        weapon.visible = true;
        if (activeMode === 'combat') {
          weapon.position.set(0.39, 1.3, 0.12);
          weapon.rotation.set(0, 0, rightArmPivot.rotation.z);
        } else {
          weapon.position.set(0.5, 0.9, -0.22);
          weapon.rotation.set(0, Math.PI, 0);
        }
        rig.position.x = -0.45 + Math.sin(frameTime * 0.75) * 0.015;
        rig.position.y = THREE.MathUtils.lerp(previousPose[1], currentPose[1], blend) + Math.sin(frameTime * 2.8) * 0.008;
        rig.position.z = 0.15 + THREE.MathUtils.lerp(previousPose[2], currentPose[2], blend);
        torso.rotation.x = THREE.MathUtils.lerp(previousPose[3], currentPose[3], blend) + Math.sin(frameTime * 2.8) * 0.012;
        torso.rotation.z = THREE.MathUtils.lerp(previousPose[4], currentPose[4], blend);
        head.rotation.x = THREE.MathUtils.lerp(previousPose[5], currentPose[5], blend);
        head.rotation.y = THREE.MathUtils.lerp(previousPose[6], currentPose[6], blend);
        leftArmPivot.rotation.z = THREE.MathUtils.lerp(previousPose[7], currentPose[7], blend);
        rightArmPivot.rotation.z = THREE.MathUtils.lerp(previousPose[8], currentPose[8], blend);
        leftLegPivot.rotation.z = THREE.MathUtils.lerp(previousPose[9], currentPose[9], blend);
        rightLegPivot.rotation.z = THREE.MathUtils.lerp(previousPose[10], currentPose[10], blend);

        const oldStation = modeStations[previousMode];
        const newStation = modeStations[activeMode];
        if (transitionProgress < 1) {
          oldStation.scale.y = Math.max(0.001, 1 - blend);
          newStation.scale.y = Math.max(0.001, blend);
        } else {
          oldStation.visible = false;
          oldStation.scale.y = 1;
          newStation.visible = true;
          newStation.scale.y = 1;
          previousMode = activeMode;
        }

        trainingRing.rotation.z = frameTime * 0.12;
        lawRings[0].rotation.y += delta * 0.55;
        lawRings[1].rotation.y -= delta * 0.72;
        lawRings[2].rotation.y += delta * 0.94;
        daoAura.scale.setScalar(1 + Math.sin(frameTime * 2.4) * 0.045);
        tomeLight.intensity = activeMode === 'study' ? 8 + Math.sin(frameTime * 3) * 2 : 1.5;
        rimLight.intensity = activeMode === 'dao' ? 30 + Math.sin(frameTime * 2.2) * 4 : 20;
        for (let scrollIndex = 0; scrollIndex < floatingScrolls.length; scrollIndex += 1) {
          const scroll = floatingScrolls[scrollIndex];
          scroll.position.y = 1.65 + scrollIndex * 0.42 + Math.sin(frameTime * 1.2 + scrollIndex) * 0.07;
          scroll.rotation.y = Math.sin(frameTime * 0.8 + scrollIndex) * 0.12;
        }

        const ambientAttribute = ambientGeometry.getAttribute('position') as THREE.BufferAttribute;
        const ambientArray = ambientAttribute.array as Float32Array;
        for (let index = 0; index < 84; index += 1) {
          const verticalIndex = index * 3 + 1;
          ambientArray[verticalIndex] += delta * (0.12 + (index % 4) * 0.025);
          if (ambientArray[verticalIndex] > 4.5) ambientArray[verticalIndex] = 0.2;
        }
        ambientAttribute.needsUpdate = true;

        const sparkAttribute = sparkGeometry.getAttribute('position') as THREE.BufferAttribute;
        const sparkArray = sparkAttribute.array as Float32Array;
        const combatStrike = Math.pow(Math.max(0, Math.sin(phase * 0.96)), 12);
        for (let index = 0; index < 24; index += 1) {
          const angle = index * 2.399 + frameTime * (activeMode === 'dao' ? -0.7 : 0.9);
          if (activeMode === 'dao') {
            computeSafeDaoEffectPlacementInPlace(
              {
                mode: 'offset_orb',
                characterX: rig.position.x,
                characterY: rig.position.y,
                characterZ: rig.position.z,
                characterRadius: DEFAULT_DAO_CHARACTER_RADIUS,
                effectRadius: 0.08,
                minMargin: DEFAULT_DAO_SAFE_MARGIN + 0.08,
                requestedOrbitRadius: 0.96 + (index % 5) * 0.06,
                effectY: 1.1 + (index % 6) * 0.12 + Math.sin(frameTime * 2 + index) * 0.08,
                angleRad: angle,
              },
              daoSparkPlacementScratch,
            );
            sparkArray[index * 3] = daoSparkPlacementScratch.x;
            sparkArray[index * 3 + 1] = daoSparkPlacementScratch.y;
            sparkArray[index * 3 + 2] = daoSparkPlacementScratch.z;
          } else {
            const radius =
              activeMode === 'combat'
                ? 0.18 + combatStrike * (0.22 + (index % 4) * 0.09)
                : 0.32 + (index % 5) * 0.045;
            sparkArray[index * 3] = (activeMode === 'combat' ? 1.55 : -0.45) + Math.cos(angle) * radius;
            sparkArray[index * 3 + 1] = 1.1 + (index % 6) * 0.11 + Math.sin(frameTime * 2 + index) * 0.08;
            sparkArray[index * 3 + 2] = 0.12 + Math.sin(angle) * radius;
          }
        }
        sparkAttribute.needsUpdate = true;
        sparks.visible = activeMode === 'combat' || activeMode === 'workout' || activeMode === 'dao';
        (sparks.material as THREE.PointsMaterial).color.setHex(activeMode === 'dao' ? 0x72e7dc : 0xffc45a);
        (sparks.material as THREE.PointsMaterial).opacity = activeMode === 'combat' ? 0.4 + combatStrike * 0.6 : 0.5;
        if (activeMode === 'combat') dummyBody.rotation.z = Math.sin(phase * 0.96) > 0.94 ? -0.22 : dummyBody.rotation.z * 0.88;
        else dummyBody.rotation.z *= 0.9;

        rig.rotation.y = Math.sin(frameTime * 0.65) * 0.035;
        renderer?.render(scene, camera);
      };
      const stopAnimationLoop = startVisibilityAwareAnimationLoop(
        renderFrame,
        () => activeThermalProfile.targetFps,
      );

      return () => {
        stopAnimationLoop();
        removeThermalProfileListener?.();
        resizeObserver?.disconnect();
        if (!resizeObserver) window.removeEventListener('resize', resize);
        disposeHeroTraining3DResources(scene, renderer);
      };
    } catch {
      removeThermalProfileListener?.();
      disposeHeroTraining3DResources(scene, renderer);
      setIsUnavailable(true);
      return;
    }
  }, [visualProfile?.identityKey]);

  if (!visualProfile) {
    const spec = resolveHeroTrainingViewportSpec(raceId ?? '');
    return (
      <div
        dir="rtl"
        data-race-id={raceId ?? ''}
        data-archetype={spec.archetype}
        className={`relative aspect-[16/10] min-h-44 overflow-hidden rounded-lg border border-teal-300/20 bg-[#081517] p-4 text-teal-100 ${className ?? ''}`.trim()}
      >
        <div className="text-sm font-bold">{`پیش‌نمایش قهرمان ${safeHeroName}`}</div>
        <div className="mt-1 text-xs text-teal-200/80">{`${raceId ?? ''} · ${spec.archetype}`}</div>
      </div>
    );
  }

  return (
    <div
      data-hero-visual-profile={visualProfile.identityKey}
      data-head-model={visualProfile.headModel}
      data-headgear={visualProfile.headgear}
      data-weapon={visualProfile.weapon}
      data-skin-color={visualProfile.skinColor}
      data-armor-color={visualProfile.armorColor}
      data-cloak-color={visualProfile.cloakColor}
      data-accent-color={visualProfile.accentColor}
      data-headgear-color={visualProfile.headgearColor}
      data-weapon-color={visualProfile.weaponColor}
      data-rarity={visualProfile.rarity}
      data-concept={visualProfile.concept}
      data-armor-style={visualProfile.armorStyle}
      data-cloak-style={visualProfile.cloakStyle}
      data-aura-style={visualProfile.auraStyle}
      data-shield-color={visualProfile.shieldColor}
      data-armor-trim-color={visualProfile.armorTrimColor}
      data-aura-color={visualProfile.auraColor}
      data-role={visualProfile.role}
      className={`relative aspect-[16/10] min-h-44 overflow-hidden rounded-lg border border-teal-300/20 bg-[#081517] ${className ?? ''}`.trim()}
    >
      <canvas
        ref={canvasRef}
        aria-label={`نمای سه‌بعدی میدان تمرین ${safeHeroName}`}
        className="absolute inset-0 h-full w-full"
      />
      {isUnavailable && (
        <div className="absolute inset-0 grid place-items-center px-4 text-center text-xs text-teal-100/70">
          نمای سه‌بعدی در این دستگاه در دسترس نیست.
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#081517] to-transparent" />
      <div className="pointer-events-none absolute bottom-3 right-3 text-[11px] font-semibold text-teal-100/80">
        میدان تمرین · {safeHeroName}
      </div>
    </div>
  );
};

export default HeroTraining3DViewport;