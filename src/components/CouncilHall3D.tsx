import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { WebGLSceneLifecycleGuard } from './WebGLSceneLifecycleGuard';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crown,
  Heart,
  Landmark,
  Shield,
} from 'lucide-react';
import {
  getCityPolicyDecrees,
  getCityPolicyVisualProfile,
  type CityPolicyDecreeId,
  type CityPolicyDecreeSpec,
  type CityPolicyState,
  type CityPolicyVisualProfile,
} from '../utils/cityPolicyVisualEngine';
import {
  computeBannerWaveAngle,
  resolveCouncilVisualProfile,
  type CouncilVisualProfile,
} from '../utils/councilPolicyVisualEngine';

export interface CouncilHall3DProps {
  cityName?: string;
  policyState: CityPolicyState;
  moralePct?: number;
  onEnactPolicy: (decreeId: CityPolicyDecreeId) => void;
  onClose: () => void;
}

interface MoteSlot {
  angle: number;
  radius: number;
  baseY: number;
  riseRange: number;
  orbitSpeed: number;
  bobSpeed: number;
  phase: number;
  scale: number;
  nearPodium: boolean;
}

interface ColumnPlacement {
  index: number;
  x: number;
  z: number;
  rotY: number;
  phase: number;
}

const COLUMN_COUNT = 6;
const COLUMN_RING_RADIUS = 6.15;
const MAX_MOTES = 24;
const PULSE_DURATION_SEC = 1.8;

const COLUMN_PLACEMENTS: readonly ColumnPlacement[] = Object.freeze(
  Array.from({ length: COLUMN_COUNT }, (_, index) => {
    const angle = (index / COLUMN_COUNT) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(angle) * COLUMN_RING_RADIUS;
    const z = Math.sin(angle) * COLUMN_RING_RADIUS;
    // Rotate so local +Z points directly toward hall center (0, 0, 0)
    const rotY = Math.atan2(-x, -z);
    return Object.freeze({
      index,
      x,
      z,
      rotY,
      phase: index * 1.07,
    });
  })
);

const SEAT_ANGLES: readonly number[] = Object.freeze([
  Math.PI * 0.14,
  Math.PI * 0.36,
  Math.PI * 0.64,
  Math.PI * 0.86,
  -Math.PI * 0.14,
  -Math.PI * 0.86,
]);

const MOTE_SLOTS: readonly MoteSlot[] = Object.freeze(
  Array.from({ length: MAX_MOTES }, (_, i) => {
    const nearPodium = i < 10;
    const angle = (i / (nearPodium ? 10 : MAX_MOTES - 10)) * Math.PI * 2 + i * 0.37;
    return Object.freeze({
      angle,
      radius: nearPodium ? 0.55 + (i % 4) * 0.28 : 1.35 + (i % 5) * 0.34,
      baseY: nearPodium ? 1.45 + (i % 3) * 0.45 : 1.35 + (i % 4) * 0.52,
      riseRange: nearPodium ? 1.45 : 1.9,
      orbitSpeed: (nearPodium ? 0.42 : 0.24) * (i % 2 === 0 ? 1 : -1),
      bobSpeed: 0.55 + (i % 5) * 0.12,
      phase: i * 0.73,
      scale: 0.65 + (i % 4) * 0.16,
      nearPodium,
    });
  })
);

// Pre-allocated scratch objects for strictly zero-allocation useFrame
const _moteDummy = new THREE.Object3D();
const _targetPrimaryColor = new THREE.Color('#1e3a5f');
const _targetAccentColor = new THREE.Color('#cbd5e1');
const _targetHallTrimColor = new THREE.Color('#94a3b8');
const _targetTorchFlameColor = new THREE.Color('#ffcf70');
const _currentPrimaryColor = new THREE.Color('#1e3a5f');
const _currentAccentColor = new THREE.Color('#cbd5e1');
const _currentHallTrimColor = new THREE.Color('#94a3b8');
const _currentTorchFlameColor = new THREE.Color('#ffcf70');
const _moteGoldTint = new THREE.Color('#fde68a');
const _moteMixedTint = new THREE.Color('#ffcf70');

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererStr = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return false;
  }
}

function createMarbleFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const cx = size * 0.5;
    const cy = size * 0.5;

    // Deep honed slate-marble radial base
    const bgGrad = ctx.createRadialGradient(cx, cy, 24, cx, cy, size * 0.52);
    bgGrad.addColorStop(0, '#3a352f');
    bgGrad.addColorStop(0.45, '#2b2a2c');
    bgGrad.addColorStop(0.82, '#1f2229');
    bgGrad.addColorStop(1, '#171a21');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, size, size);

    // Subtle stone veining
    ctx.strokeStyle = 'rgba(226, 214, 192, 0.08)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 24; i += 1) {
      const startAngle = (i / 24) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(startAngle) * 32, cy + Math.sin(startAngle) * 32);
      ctx.quadraticCurveTo(
        cx + Math.cos(startAngle + 0.22) * 145,
        cy + Math.sin(startAngle + 0.22) * 145,
        cx + Math.cos(startAngle + 0.08) * 248,
        cy + Math.sin(startAngle + 0.08) * 248
      );
      ctx.stroke();
    }

    // Concentric inlaid stone rings & brass dividers
    const rings = [78, 126, 178, 224];
    rings.forEach((radius, idx) => {
      ctx.strokeStyle = idx % 2 === 0 ? 'rgba(217, 164, 65, 0.42)' : 'rgba(203, 213, 225, 0.22)';
      ctx.lineWidth = idx === 1 ? 3 : 1.75;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
    });

    // 12 radial ceremonial floor joints
    ctx.strokeStyle = 'rgba(217, 164, 65, 0.24)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 78, cy + Math.sin(a) * 78);
      ctx.lineTo(cx + Math.cos(a) * 224, cy + Math.sin(a) * 224);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  return tex;
}

function createMarbleColumnTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#ddd6c8';
    ctx.fillRect(0, 0, size, size);

    // Soft vertical fluting shading
    const flutes = 16;
    const fluteW = size / flutes;
    for (let i = 0; i < flutes; i += 1) {
      const x = i * fluteW;
      const g = ctx.createLinearGradient(x, 0, x + fluteW, 0);
      g.addColorStop(0, 'rgba(92, 84, 72, 0.24)');
      g.addColorStop(0.45, 'rgba(255, 252, 245, 0.28)');
      g.addColorStop(1, 'rgba(84, 76, 66, 0.22)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, fluteW, size);
    }

    // Subtle warm marble veins
    ctx.strokeStyle = 'rgba(120, 108, 92, 0.22)';
    ctx.lineWidth = 1.2;
    for (let v = 0; v < 10; v += 1) {
      const y0 = (v * 27) % size;
      ctx.beginPath();
      ctx.moveTo(0, y0);
      ctx.bezierCurveTo(size * 0.3, y0 + 18, size * 0.7, y0 - 16, size, y0 + 10);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  return tex;
}

function createCouncilMapTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const cx = size * 0.5;
    const cy = size * 0.5;

    // Carved dark bronze-slate map surface
    const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, size * 0.5);
    grad.addColorStop(0, '#2a3342');
    grad.addColorStop(0.6, '#1d2532');
    grad.addColorStop(1, '#121822');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Concentric city districts
    [52, 104, 158, 206].forEach((r, i) => {
      ctx.strokeStyle = i === 0 ? 'rgba(251, 191, 36, 0.65)' : 'rgba(217, 164, 65, 0.34)';
      ctx.lineWidth = i === 0 ? 3 : 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Axial city avenues
    ctx.strokeStyle = 'rgba(217, 164, 65, 0.38)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 24, cy + Math.sin(a) * 24);
      ctx.lineTo(cx + Math.cos(a) * 212, cy + Math.sin(a) * 212);
      ctx.stroke();
    }

    // Stylized map blocks
    ctx.fillStyle = 'rgba(226, 206, 164, 0.16)';
    for (let ring = 0; ring < 3; ring += 1) {
      const r = 74 + ring * 50;
      const segments = 10 + ring * 4;
      for (let s = 0; s < segments; s += 1) {
        const a = (s / segments) * Math.PI * 2 + ring * 0.25;
        ctx.save();
        ctx.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        ctx.rotate(a);
        ctx.fillRect(-10, -6, 20, 12);
        ctx.restore();
      }
    }

    // Central compass rose
    ctx.fillStyle = 'rgba(251, 191, 36, 0.72)';
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const len = i % 2 === 0 ? 32 : 13;
      const px = cx + Math.cos(a) * len;
      const py = cy + Math.sin(a) * len;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  return tex;
}

const CouncilEnvironmentRig: React.FC = () => {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);

    const prevEnv = scene.environment;
    const prevBg = scene.background;
    const prevFog = scene.fog;

    scene.environment = envTarget.texture;
    scene.background = new THREE.Color('#0e121a');
    scene.fog = new THREE.FogExp2('#0e121a', 0.022);

    return () => {
      scene.environment = prevEnv;
      scene.background = prevBg;
      scene.fog = prevFog;
      envTarget.dispose();
      roomEnv.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);

  return null;
};

interface CouncilChamberSceneProps {
  visualProfile: CityPolicyVisualProfile;
  councilVisual: CouncilVisualProfile;
  isSoftwareGl: boolean;
}

const CouncilChamberScene: React.FC<CouncilChamberSceneProps> = ({
  visualProfile,
  councilVisual,
  isSoftwareGl,
}) => {
  const { gl } = useThree();

  const floorTex = useMemo(
    () => createMarbleFloorTexture(gl.capabilities.getMaxAnisotropy()),
    [gl]
  );
  const marbleTex = useMemo(
    () => createMarbleColumnTexture(gl.capabilities.getMaxAnisotropy()),
    [gl]
  );
  const mapTex = useMemo(
    () => createCouncilMapTexture(gl.capabilities.getMaxAnisotropy()),
    [gl]
  );

  // Shared reactive hall-trim material reused across architectural trim rings (zero per-frame allocations)
  const hallTrimMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: councilVisual.hallTrimHex,
        emissive: councilVisual.hallTrimHex,
        emissiveIntensity: 0.14,
        roughness: 0.28,
        metalness: 0.84,
      }),
    // Created once and smoothly interpolated in useFrame
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    return () => {
      floorTex.dispose();
      marbleTex.dispose();
      mapTex.dispose();
      hallTrimMaterial.dispose();
    };
  }, [floorTex, marbleTex, mapTex, hallTrimMaterial]);

  // Shared reactive materials updated smoothly inside useFrame (zero-allocation)
  const bannerPrimaryMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const bannerTrimMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const torchFlameMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const emblemRingMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const innerHaloMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const podiumCrestMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const moteMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const bannerPivotRefs = useRef<(THREE.Group | null)[]>(Array(COLUMN_COUNT).fill(null));
  const torchFlameRefs = useRef<(THREE.Mesh | null)[]>(Array(COLUMN_COUNT).fill(null));
  const podiumCrestGroupRef = useRef<THREE.Group | null>(null);
  const hallLightRef = useRef<THREE.PointLight | null>(null);
  const podiumLightRef = useRef<THREE.PointLight | null>(null);
  const motesMeshRef = useRef<THREE.InstancedMesh | null>(null);

  // Track decree changes to fire a brief 1.8s pulse
  const prevDecreeIdRef = useRef<CityPolicyDecreeId>(visualProfile.activeDecreeId);
  const pulseRemainingRef = useRef<number>(0);

  // Sync initial scratch colors on mount
  useEffect(() => {
    _currentPrimaryColor.set(councilVisual.bannerPrimaryHex);
    _currentAccentColor.set(councilVisual.bannerAccentHex);
    _currentHallTrimColor.set(councilVisual.hallTrimHex);
    _currentTorchFlameColor.set(councilVisual.torchFlameHex);
    _targetPrimaryColor.set(councilVisual.bannerPrimaryHex);
    _targetAccentColor.set(councilVisual.bannerAccentHex);
    _targetHallTrimColor.set(councilVisual.hallTrimHex);
    _targetTorchFlameColor.set(councilVisual.torchFlameHex);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update pre-allocated target colors outside useFrame so render loop stays 100% zero-allocation
  useEffect(() => {
    _targetPrimaryColor.set(councilVisual.bannerPrimaryHex);
    _targetAccentColor.set(councilVisual.bannerAccentHex);
    _targetHallTrimColor.set(councilVisual.hallTrimHex);
    _targetTorchFlameColor.set(councilVisual.torchFlameHex);
  }, [
    councilVisual.bannerPrimaryHex,
    councilVisual.bannerAccentHex,
    councilVisual.hallTrimHex,
    councilVisual.torchFlameHex,
  ]);

  useEffect(() => {
    if (prevDecreeIdRef.current !== visualProfile.activeDecreeId) {
      prevDecreeIdRef.current = visualProfile.activeDecreeId;
      pulseRemainingRef.current = PULSE_DURATION_SEC;
    }
  }, [visualProfile.activeDecreeId]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const elapsed = state.clock.elapsedTime;

    // 1. Update 1.8s decree enactment pulse envelope
    let pulseEnv = 0;
    if (pulseRemainingRef.current > 0) {
      pulseRemainingRef.current = Math.max(0, pulseRemainingRef.current - dt);
      const progress = 1 - pulseRemainingRef.current / PULSE_DURATION_SEC;
      pulseEnv = Math.sin(progress * Math.PI);
    }

    // 2. Smoothly blend council visual colors with zero allocations
    const colorAlpha = 1 - Math.exp(-8.5 * dt);
    _currentPrimaryColor.lerp(_targetPrimaryColor, colorAlpha);
    _currentAccentColor.lerp(_targetAccentColor, colorAlpha);
    _currentHallTrimColor.lerp(_targetHallTrimColor, colorAlpha);
    _currentTorchFlameColor.lerp(_targetTorchFlameColor, colorAlpha);

    if (bannerPrimaryMatRef.current) {
      bannerPrimaryMatRef.current.color.copy(_currentPrimaryColor);
      bannerPrimaryMatRef.current.emissive.copy(_currentPrimaryColor);
      bannerPrimaryMatRef.current.emissiveIntensity = 0.16 + pulseEnv * 0.55;
    }

    if (bannerTrimMatRef.current) {
      bannerTrimMatRef.current.color.copy(_currentAccentColor);
      bannerTrimMatRef.current.emissive.copy(_currentAccentColor);
      bannerTrimMatRef.current.emissiveIntensity = 0.22 + pulseEnv * 0.65;
    }

    hallTrimMaterial.color.copy(_currentHallTrimColor);
    hallTrimMaterial.emissive.copy(_currentHallTrimColor);
    hallTrimMaterial.emissiveIntensity = 0.14 + pulseEnv * 0.45;

    const gentleBreath = 0.5 + 0.5 * Math.sin(elapsed * 2.1);

    if (torchFlameMatRef.current) {
      torchFlameMatRef.current.color.copy(_currentTorchFlameColor);
      torchFlameMatRef.current.emissive.copy(_currentTorchFlameColor);
      torchFlameMatRef.current.emissiveIntensity =
        1.45 + gentleBreath * 0.45 + pulseEnv * 1.4;
    }

    if (emblemRingMatRef.current) {
      emblemRingMatRef.current.color.copy(_currentTorchFlameColor);
      emblemRingMatRef.current.emissive.copy(_currentTorchFlameColor);
      emblemRingMatRef.current.emissiveIntensity =
        1.15 + gentleBreath * 0.3 + pulseEnv * 1.65;
    }

    if (innerHaloMatRef.current) {
      innerHaloMatRef.current.color.copy(_currentTorchFlameColor);
      innerHaloMatRef.current.emissive.copy(_currentTorchFlameColor);
      innerHaloMatRef.current.emissiveIntensity =
        0.85 + gentleBreath * 0.25 + pulseEnv * 1.4;
    }

    if (podiumCrestMatRef.current) {
      podiumCrestMatRef.current.color.copy(_currentTorchFlameColor);
      podiumCrestMatRef.current.emissive.copy(_currentTorchFlameColor);
      podiumCrestMatRef.current.emissiveIntensity =
        1.1 + gentleBreath * 0.35 + pulseEnv * 1.85;
    }

    if (hallLightRef.current) {
      hallLightRef.current.color.copy(_currentTorchFlameColor);
      hallLightRef.current.intensity = 2.6 + gentleBreath * 0.25 + pulseEnv * 2.8;
    }

    if (podiumLightRef.current) {
      podiumLightRef.current.color.copy(_currentTorchFlameColor);
      podiumLightRef.current.intensity = 1.9 + gentleBreath * 0.2 + pulseEnv * 2.4;
    }

    // 3. Animate all 6 heraldic banners & column torches via computeBannerWaveAngle (zero allocations)
    const waveSpeed = councilVisual.flagWaveSpeed;
    const pulseBoost = 1 + pulseEnv * 0.5;

    for (let i = 0; i < COLUMN_COUNT; i += 1) {
      const phase = COLUMN_PLACEMENTS[i].phase;
      const pivot = bannerPivotRefs.current[i];
      if (pivot) {
        const waveX = computeBannerWaveAngle(elapsed, waveSpeed, phase);
        const waveZ = computeBannerWaveAngle(elapsed, waveSpeed * 0.72, phase + 1.25);
        pivot.rotation.x = 0.05 + waveX * 0.34 * pulseBoost;
        pivot.rotation.z = waveZ * 0.16 * pulseBoost;
      }

      const flame = torchFlameRefs.current[i];
      if (flame) {
        const flicker = 0.92 + 0.14 * Math.sin(elapsed * 7.2 + phase * 2.1);
        const flameScaleY = flicker * (1 + pulseEnv * 0.32);
        flame.scale.set(0.94 + flicker * 0.06, flameScaleY, 0.94 + flicker * 0.06);
      }
    }

    // 4. Gently rotate & hover Sovereign Podium Crest
    if (podiumCrestGroupRef.current) {
      podiumCrestGroupRef.current.rotation.y = elapsed * (0.55 + pulseEnv * 1.35);
      podiumCrestGroupRef.current.position.y =
        2.36 + Math.sin(elapsed * 1.8) * 0.055 + pulseEnv * 0.14;
      const crestScale = 1 + pulseEnv * 0.22;
      podiumCrestGroupRef.current.scale.set(crestScale, crestScale, crestScale);
    }

    // 5. Update 24 instanced ambient light motes with zero allocations
    const motes = motesMeshRef.current;
    if (motes) {
      if (moteMatRef.current) {
        _moteMixedTint.copy(_moteGoldTint).lerp(_currentTorchFlameColor, 0.55 + pulseEnv * 0.35);
        moteMatRef.current.color.copy(_moteMixedTint);
        moteMatRef.current.emissive.copy(_moteMixedTint);
        moteMatRef.current.emissiveIntensity = 1.25 + pulseEnv * 1.8;
      }

      for (let i = 0; i < MAX_MOTES; i += 1) {
        const slot = MOTE_SLOTS[i];
        const theta = slot.angle + elapsed * slot.orbitSpeed * (1 + pulseEnv * 1.6);
        const radialBoost = 1 + pulseEnv * (slot.nearPodium ? 0.42 : 0.24);
        const r = slot.radius * radialBoost;
        const centerZ = slot.nearPodium ? -4.45 : 0;
        const riseCycle = ((elapsed * (0.22 + pulseEnv * 0.45) + slot.phase) % 1 + 1) % 1;
        const y =
          slot.baseY +
          riseCycle * slot.riseRange +
          Math.sin(elapsed * slot.bobSpeed + slot.phase) * 0.14;

        const fadeEnvelope = Math.sin(riseCycle * Math.PI);
        const s = slot.scale * (0.45 + fadeEnvelope * 0.7) * (1 + pulseEnv * 0.85);

        _moteDummy.position.set(Math.cos(theta) * r, y, centerZ + Math.sin(theta) * r);
        _moteDummy.rotation.set(elapsed * 0.9 + slot.phase, elapsed * 1.2, 0);
        _moteDummy.scale.set(s, s, s);
        _moteDummy.updateMatrix();
        motes.setMatrixAt(i, _moteDummy.matrix);
      }
      motes.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <CouncilEnvironmentRig />

      {/* Warm/Cool Balanced Chamber Lighting (1 Shadow Caster) */}
      <hemisphereLight args={['#c8d9f0', '#2a2219', 0.72]} />
      <directionalLight
        position={[5.5, 11.5, 6.5]}
        intensity={1.35}
        color="#fff2dc"
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={1}
        shadow-camera-far={28}
        shadow-camera-left={-9.5}
        shadow-camera-right={9.5}
        shadow-camera-top={9.5}
        shadow-camera-bottom={-9.5}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />
      <directionalLight position={[-6, 6.5, -5.5]} intensity={0.48} color="#93c5fd" />

      {/* Reactive Hall & Podium Decree Point Lights */}
      <pointLight
        ref={hallLightRef}
        position={[0, 4.9, 0]}
        intensity={2.7}
        distance={16}
        decay={1.8}
        color={councilVisual.torchFlameHex}
      />
      <pointLight
        ref={podiumLightRef}
        position={[0, 2.75, -4.15]}
        intensity={2.0}
        distance={9}
        decay={2}
        color={councilVisual.torchFlameHex}
      />

      {/* Circular Stone-and-Marble Chamber Floor & Architectural Shell */}
      <group>
        {/* Main Circular Inlaid Marble Floor (y=0 top surface) */}
        <mesh position={[0, -0.18, 0]} receiveShadow>
          <cylinderGeometry args={[8.6, 8.9, 0.36, 48]} />
          <meshStandardMaterial map={floorTex} roughness={0.42} metalness={0.14} />
        </mesh>

        {/* Raised Outer Ambulatory Step Ring */}
        <mesh position={[0, 0.04, 0]} receiveShadow>
          <cylinderGeometry args={[8.4, 8.55, 0.08, 48, 1, true]} />
          <meshStandardMaterial color="#3c3730" roughness={0.65} metalness={0.1} />
        </mesh>
        <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <ringGeometry args={[6.95, 8.45, 48]} />
          <meshStandardMaterial color="#2f2d2c" roughness={0.52} metalness={0.15} />
        </mesh>

        {/* Low Circular Perimeter Stone Balustrade Wall */}
        <mesh position={[0, 0.72, 0]} receiveShadow>
          <cylinderGeometry args={[8.42, 8.42, 1.28, 48, 1, true]} />
          <meshStandardMaterial
            color="#292c34"
            roughness={0.78}
            metalness={0.08}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh position={[0, 1.38, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[8.4, 0.16, 12, 48]} />
          <meshStandardMaterial color="#8f836d" roughness={0.46} metalness={0.32} />
        </mesh>

        {/* Upper Circular Marble Entablature / Crown Ring above the 6 Columns */}
        <mesh position={[0, 6.26, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[COLUMN_RING_RADIUS, 0.34, 14, 48]} />
          <meshStandardMaterial map={marbleTex} roughness={0.48} metalness={0.12} />
        </mesh>
        <mesh position={[0, 6.56, 0]} rotation={[Math.PI / 2, 0, 0]} material={hallTrimMaterial}>
          <torusGeometry args={[COLUMN_RING_RADIUS - 0.15, 0.1, 10, 48]} />
        </mesh>

        {/* Overhead Oculus Light Ring */}
        <mesh position={[0, 6.75, 0]} rotation={[Math.PI / 2, 0, 0]} material={hallTrimMaterial}>
          <torusGeometry args={[2.55, 0.12, 12, 36]} />
        </mesh>
      </group>

      {/* 1. Central Carved Council Map Table with Illuminated Emblem Ring */}
      <group position={[0, 0, 0]}>
        {/* Stepped Octagonal Marble Plinth */}
        <mesh position={[0, 0.12, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[1.55, 1.75, 0.24, 8]} />
          <meshStandardMaterial color="#cbc2b2" roughness={0.56} metalness={0.1} />
        </mesh>

        {/* Carved Pedestal Core */}
        <mesh position={[0, 0.58, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.92, 1.12, 0.7, 16]} />
          <meshStandardMaterial map={marbleTex} roughness={0.5} metalness={0.12} />
        </mesh>

        {/* 4 Bronze Pedestal Buttresses */}
        {[0, 1, 2, 3].map((idx) => {
          const angle = (idx / 4) * Math.PI * 2 + Math.PI / 4;
          return (
            <mesh
              key={idx}
              position={[Math.cos(angle) * 1.05, 0.56, Math.sin(angle) * 1.05]}
              rotation={[0, -angle, 0]}
              castShadow
            >
              <boxGeometry args={[0.38, 0.66, 0.18]} />
              <meshStandardMaterial color="#8f6b32" roughness={0.3} metalness={0.84} />
            </mesh>
          );
        })}

        {/* Broad Carved Stone Tabletop */}
        <mesh position={[0, 1.02, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[2.28, 2.12, 0.22, 36]} />
          <meshStandardMaterial color="#252933" roughness={0.52} metalness={0.22} />
        </mesh>

        {/* Gilded Tabletop Rim Molding */}
        <mesh position={[0, 1.11, 0]} rotation={[Math.PI / 2, 0, 0]} material={hallTrimMaterial}>
          <torusGeometry args={[2.24, 0.055, 10, 48]} />
        </mesh>

        {/* Inset Carved Strategic City Map Surface (offset >= 0.02 above tabletop) */}
        <mesh position={[0, 1.15, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[1.94, 40]} />
          <meshStandardMaterial map={mapTex} roughness={0.44} metalness={0.26} />
        </mesh>

        {/* Miniature Brass Citadel Relief Centerpiece on the Map Table */}
        <group position={[0, 1.16, 0]}>
          <mesh position={[0, 0.09, 0]} castShadow>
            <cylinderGeometry args={[0.24, 0.3, 0.18, 6]} />
            <meshStandardMaterial color="#d4aa4f" roughness={0.24} metalness={0.86} />
          </mesh>
          <mesh position={[0, 0.25, 0]} castShadow>
            <coneGeometry args={[0.2, 0.18, 6]} />
            <meshStandardMaterial color="#e8c36c" roughness={0.2} metalness={0.9} />
          </mesh>
          {[0, 1, 2, 3, 4, 5].map((mIdx) => {
            const a = (mIdx / 6) * Math.PI * 2;
            return (
              <mesh
                key={mIdx}
                position={[Math.cos(a) * 0.72, 0.05, Math.sin(a) * 0.72]}
                castShadow
              >
                <boxGeometry args={[0.14, 0.1, 0.14]} />
                <meshStandardMaterial color="#a68646" roughness={0.34} metalness={0.78} />
              </mesh>
            );
          })}
        </group>

        {/* Illuminated Outer Emblem Ring tinted by councilVisual.torchFlameHex */}
        <mesh position={[0, 1.175, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[2.02, 0.048, 12, 48]} />
          <meshStandardMaterial
            ref={emblemRingMatRef}
            color={councilVisual.torchFlameHex}
            emissive={councilVisual.torchFlameHex}
            emissiveIntensity={1.2}
            roughness={0.2}
            metalness={0.35}
          />
        </mesh>

        {/* Illuminated Inner Rune Halo Ring */}
        <mesh position={[0, 1.17, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.12, 0.025, 10, 40]} />
          <meshStandardMaterial
            ref={innerHaloMatRef}
            color={councilVisual.torchFlameHex}
            emissive={councilVisual.torchFlameHex}
            emissiveIntensity={0.95}
            roughness={0.22}
            metalness={0.3}
          />
        </mesh>

        {/* 6 Low Carved Marble Council Seats Around the Table */}
        {SEAT_ANGLES.map((angle, idx) => {
          const r = 3.18;
          const sx = Math.cos(angle) * r;
          const sz = Math.sin(angle) * r;
          const rotY = Math.atan2(-sx, -sz);
          return (
            <group key={idx} position={[sx, 0, sz]} rotation={[0, rotY, 0]}>
              <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
                <boxGeometry args={[0.96, 0.48, 0.46]} />
                <meshStandardMaterial color="#c4bba9" roughness={0.58} metalness={0.1} />
              </mesh>
              <mesh position={[0, 0.51, 0]} castShadow>
                <boxGeometry args={[0.88, 0.08, 0.42]} />
                <meshStandardMaterial color="#3c2820" roughness={0.78} metalness={0.05} />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* 2. Six Tall Marble Columns with Hanging Swaying Heraldic Banners & Column Torches */}
      <group>
        <SharedColumnsAndBanners
          marbleTex={marbleTex}
          councilVisual={councilVisual}
          hallTrimMaterial={hallTrimMaterial}
          bannerPrimaryMatRef={bannerPrimaryMatRef}
          bannerTrimMatRef={bannerTrimMatRef}
          torchFlameMatRef={torchFlameMatRef}
          bannerPivotRefs={bannerPivotRefs}
          torchFlameRefs={torchFlameRefs}
        />
      </group>

      {/* 3. Raised Sovereign Decree Podium with Glowing Crest */}
      <group position={[0, 0, -4.45]}>
        {/* 3-Tier Stepped Marble Dais (grounded at y=0) */}
        <mesh position={[0, 0.08, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[2.1, 2.22, 0.16, 24]} />
          <meshStandardMaterial color="#c7beae" roughness={0.54} metalness={0.1} />
        </mesh>
        <mesh position={[0, 0.24, -0.06]} receiveShadow castShadow>
          <cylinderGeometry args={[1.62, 1.74, 0.16, 24]} />
          <meshStandardMaterial color="#d4cbb8" roughness={0.5} metalness={0.12} />
        </mesh>
        <mesh position={[0, 0.4, -0.1]} receiveShadow castShadow>
          <cylinderGeometry args={[1.18, 1.28, 0.16, 24]} />
          <meshStandardMaterial color="#dfd6c5" roughness={0.46} metalness={0.14} />
        </mesh>

        {/* Gold Trim Collar on Top Dais Step */}
        <mesh position={[0, 0.49, -0.1]} rotation={[Math.PI / 2, 0, 0]} material={hallTrimMaterial}>
          <torusGeometry args={[1.2, 0.032, 10, 32]} />
        </mesh>

        {/* Carved Sovereign Lectern Body */}
        <mesh position={[0, 1.06, -0.08]} castShadow receiveShadow>
          <boxGeometry args={[0.92, 1.16, 0.62]} />
          <meshStandardMaterial map={marbleTex} roughness={0.46} metalness={0.15} />
        </mesh>

        {/* Lectern Bronze Corner Pilasters & Sloped Desk */}
        <mesh position={[-0.44, 1.06, 0.2]} castShadow>
          <cylinderGeometry args={[0.055, 0.065, 1.16, 10]} />
          <meshStandardMaterial color="#b38838" roughness={0.28} metalness={0.86} />
        </mesh>
        <mesh position={[0.44, 1.06, 0.2]} castShadow>
          <cylinderGeometry args={[0.055, 0.065, 1.16, 10]} />
          <meshStandardMaterial color="#b38838" roughness={0.28} metalness={0.86} />
        </mesh>
        <mesh position={[0, 1.66, -0.04]} rotation={[0.24, 0, 0]} castShadow>
          <boxGeometry args={[1.12, 0.12, 0.76]} />
          <meshStandardMaterial color="#252933" roughness={0.44} metalness={0.34} />
        </mesh>

        {/* Decree Parchment Scroll Atop Lectern */}
        <mesh position={[0, 1.75, -0.02]} rotation={[0.24, 0, 0]} castShadow>
          <boxGeometry args={[0.72, 0.035, 0.46]} />
          <meshStandardMaterial color="#efe3c8" roughness={0.82} metalness={0.04} />
        </mesh>

        {/* Floating / Mounted Glowing Sovereign Crest */}
        <group ref={podiumCrestGroupRef} position={[0, 2.36, -0.08]}>
          {/* Outer Gilded Gyro Ring */}
          <mesh>
            <torusGeometry args={[0.42, 0.036, 10, 28]} />
            <meshStandardMaterial color="#d4a648" roughness={0.22} metalness={0.9} />
          </mesh>
          {/* Inner Orthogonal Ring */}
          <mesh rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.32, 0.024, 10, 24]} />
            <meshStandardMaterial color="#e5c16c" roughness={0.22} metalness={0.9} />
          </mesh>
          {/* Radiant Core Octahedron Crest */}
          <mesh>
            <octahedronGeometry args={[0.22, 0]} />
            <meshStandardMaterial
              ref={podiumCrestMatRef}
              color={councilVisual.torchFlameHex}
              emissive={councilVisual.torchFlameHex}
              emissiveIntensity={1.25}
              roughness={0.16}
              metalness={0.3}
            />
          </mesh>
        </group>
      </group>

      {/* Single Lightweight InstancedMesh (24 Ambient Golden/Colored Light Motes) */}
      <instancedMesh
        ref={motesMeshRef}
        args={[undefined, undefined, MAX_MOTES]}
        frustumCulled={false}
      >
        <octahedronGeometry args={[0.062, 0]} />
        <meshStandardMaterial
          ref={moteMatRef}
          color={councilVisual.torchFlameHex}
          emissive={councilVisual.torchFlameHex}
          emissiveIntensity={1.35}
          roughness={0.18}
          metalness={0.25}
        />
      </instancedMesh>

      {/* Smooth Mobile Touch OrbitControls with Clamped Bounds */}
      <OrbitControls
        makeDefault
        enablePan={false}
        enableDamping={!isSoftwareGl}
        dampingFactor={0.07}
        rotateSpeed={0.72}
        zoomSpeed={0.75}
        minDistance={4.8}
        maxDistance={11.8}
        minPolarAngle={Math.PI * 0.19}
        maxPolarAngle={Math.PI * 0.46}
        target={[0, 1.55, -0.8]}
      />
    </>
  );
};

interface SharedColumnsAndBannersProps {
  marbleTex: THREE.CanvasTexture;
  councilVisual: CouncilVisualProfile;
  hallTrimMaterial: THREE.MeshStandardMaterial;
  bannerPrimaryMatRef: React.MutableRefObject<THREE.MeshStandardMaterial | null>;
  bannerTrimMatRef: React.MutableRefObject<THREE.MeshStandardMaterial | null>;
  torchFlameMatRef: React.MutableRefObject<THREE.MeshStandardMaterial | null>;
  bannerPivotRefs: React.MutableRefObject<(THREE.Group | null)[]>;
  torchFlameRefs: React.MutableRefObject<(THREE.Mesh | null)[]>;
}

const SharedColumnsAndBanners: React.FC<SharedColumnsAndBannersProps> = ({
  marbleTex,
  councilVisual,
  hallTrimMaterial,
  bannerPrimaryMatRef,
  bannerTrimMatRef,
  torchFlameMatRef,
  bannerPivotRefs,
  torchFlameRefs,
}) => {
  const bannerMaterials = useMemo(() => {
    const primary = new THREE.MeshStandardMaterial({
      color: councilVisual.bannerPrimaryHex,
      emissive: councilVisual.bannerPrimaryHex,
      emissiveIntensity: 0.16,
      roughness: 0.72,
      metalness: 0.08,
    });
    const trim = new THREE.MeshStandardMaterial({
      color: councilVisual.bannerAccentHex,
      emissive: councilVisual.bannerAccentHex,
      emissiveIntensity: 0.22,
      roughness: 0.3,
      metalness: 0.72,
    });
    const torchFlame = new THREE.MeshStandardMaterial({
      color: councilVisual.torchFlameHex,
      emissive: councilVisual.torchFlameHex,
      emissiveIntensity: 1.55,
      roughness: 0.18,
      metalness: 0.1,
    });
    return { primary, trim, torchFlame };
    // Create once and animate colors smoothly in useFrame
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    bannerPrimaryMatRef.current = bannerMaterials.primary;
    bannerTrimMatRef.current = bannerMaterials.trim;
    torchFlameMatRef.current = bannerMaterials.torchFlame;
    return () => {
      bannerPrimaryMatRef.current = null;
      bannerTrimMatRef.current = null;
      torchFlameMatRef.current = null;
      bannerMaterials.primary.dispose();
      bannerMaterials.trim.dispose();
      bannerMaterials.torchFlame.dispose();
    };
  }, [bannerMaterials, bannerPrimaryMatRef, bannerTrimMatRef, torchFlameMatRef]);

  return (
    <>
      {COLUMN_PLACEMENTS.map((col) => (
        <group key={col.index} position={[col.x, 0, col.z]} rotation={[0, col.rotY, 0]}>
          {/* Square Stepped Stone Plinth */}
          <mesh position={[0, 0.18, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.12, 0.36, 1.12]} />
            <meshStandardMaterial color="#bdb4a3" roughness={0.6} metalness={0.08} />
          </mesh>
          {/* Base Torus Collar */}
          <mesh position={[0, 0.42, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.44, 0.09, 10, 20]} />
            <meshStandardMaterial color="#cfc6b5" roughness={0.5} metalness={0.12} />
          </mesh>
          {/* Tall Marble Shaft */}
          <mesh position={[0, 3.12, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.35, 0.41, 5.36, 20]} />
            <meshStandardMaterial map={marbleTex} roughness={0.45} metalness={0.12} />
          </mesh>
          {/* Council Trim Necking Band */}
          <mesh position={[0, 5.66, 0]} rotation={[Math.PI / 2, 0, 0]} material={hallTrimMaterial}>
            <torusGeometry args={[0.38, 0.045, 10, 20]} />
          </mesh>
          {/* Layered Marble Capital */}
          <mesh position={[0, 5.88, 0]} castShadow>
            <cylinderGeometry args={[0.56, 0.37, 0.36, 16]} />
            <meshStandardMaterial color="#d8d0c0" roughness={0.46} metalness={0.12} />
          </mesh>
          <mesh position={[0, 6.12, 0]} castShadow>
            <boxGeometry args={[1.16, 0.18, 1.16]} />
            <meshStandardMaterial color="#c9c0af" roughness={0.52} metalness={0.1} />
          </mesh>

          {/* Forged Bronze Bracket & Banner Crossbar Facing Hall Center (+Z) */}
          <mesh position={[0, 5.18, 0.34]} castShadow>
            <boxGeometry args={[0.09, 0.09, 0.68]} />
            <meshStandardMaterial color="#8f6b32" roughness={0.3} metalness={0.86} />
          </mesh>
          <mesh position={[0, 5.18, 0.64]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.038, 0.038, 1.24, 10]} />
            <meshStandardMaterial color="#b38838" roughness={0.28} metalness={0.88} />
          </mesh>
          <mesh position={[-0.64, 5.18, 0.64]}>
            <sphereGeometry args={[0.065, 10, 10]} />
            <meshStandardMaterial color="#dfb75e" roughness={0.22} metalness={0.9} />
          </mesh>
          <mesh position={[0.64, 5.18, 0.64]}>
            <sphereGeometry args={[0.065, 10, 10]} />
            <meshStandardMaterial color="#dfb75e" roughness={0.22} metalness={0.9} />
          </mesh>

          {/* Pivoted Hanging Heraldic Banner */}
          <group
            ref={(el) => {
              bannerPivotRefs.current[col.index] = el;
            }}
            position={[0, 5.14, 0.64]}
          >
            {/* Primary Banner Cloth */}
            <mesh position={[0, -1.28, 0]} material={bannerMaterials.primary} castShadow>
              <boxGeometry args={[0.96, 2.48, 0.036]} />
            </mesh>
            {/* Pointed Bottom Heraldic Tail */}
            <mesh
              position={[0, -2.76, 0]}
              rotation={[0, 0, Math.PI]}
              material={bannerMaterials.primary}
            >
              <coneGeometry args={[0.48, 0.56, 4]} />
            </mesh>
            {/* Left & Right Vertical Trim Borders */}
            <mesh position={[-0.45, -1.28, 0.008]} material={bannerMaterials.trim}>
              <boxGeometry args={[0.075, 2.48, 0.044]} />
            </mesh>
            <mesh position={[0.45, -1.28, 0.008]} material={bannerMaterials.trim}>
              <boxGeometry args={[0.075, 2.48, 0.044]} />
            </mesh>
            {/* Horizontal Top & Lower Trim Bands */}
            <mesh position={[0, -0.09, 0.008]} material={bannerMaterials.trim}>
              <boxGeometry args={[0.98, 0.11, 0.046]} />
            </mesh>
            <mesh position={[0, -2.42, 0.008]} material={bannerMaterials.trim}>
              <boxGeometry args={[0.98, 0.1, 0.046]} />
            </mesh>
            {/* Central Heraldic Medallion Crest */}
            <mesh
              position={[0, -1.16, 0.028]}
              rotation={[0, 0, Math.PI / 4]}
              material={bannerMaterials.trim}
            >
              <boxGeometry args={[0.34, 0.34, 0.032]} />
            </mesh>
          </group>

          {/* Ceremonial Column Torch Sconce & Reactive Flame */}
          <group position={[0, 1.72, 0.46]}>
            <mesh position={[0, -0.08, -0.06]} material={hallTrimMaterial}>
              <boxGeometry args={[0.08, 0.08, 0.2]} />
            </mesh>
            <mesh position={[0, 0.02, 0.04]} material={hallTrimMaterial}>
              <cylinderGeometry args={[0.13, 0.075, 0.24, 10]} />
            </mesh>
            <mesh
              ref={(el) => {
                torchFlameRefs.current[col.index] = el;
              }}
              position={[0, 0.25, 0.04]}
              material={bannerMaterials.torchFlame}
            >
              <coneGeometry args={[0.11, 0.32, 8]} />
            </mesh>
          </group>
        </group>
      ))}
    </>
  );
};

function formatMultiplierChip(label: string, mult: number): string | null {
  if (!Number.isFinite(mult) || Math.abs(mult - 1) < 0.001) return null;
  const pct = Math.round((mult - 1) * 100);
  const sign = pct > 0 ? '+' : '−';
  return `${label} ${sign}${Math.abs(pct).toLocaleString('fa-IR')}٪`;
}

function formatDeltaChip(label: string, delta: number): string | null {
  if (!Number.isFinite(delta) || delta === 0) return null;
  const sign = delta > 0 ? '+' : '−';
  return `${label} ${sign}${Math.abs(Math.round(delta)).toLocaleString('fa-IR')}`;
}

function getDecreeStatChips(spec: CityPolicyDecreeSpec): string[] {
  const raw: (string | null)[] = [
    formatMultiplierChip('طلا', spec.goldMultiplier),
    formatMultiplierChip('دانش', spec.wisdomMultiplier),
    formatDeltaChip('روحیه', spec.moraleDelta),
    formatDeltaChip('امنیت', spec.securityDelta),
  ];
  return raw.filter((item): item is string => item !== null).slice(0, 3);
}

export const CouncilHall3D: React.FC<CouncilHall3DProps> = ({
  cityName,
  policyState,
  moralePct,
  onEnactPolicy,
  onClose,
}) => {
  const [isDrawerCollapsed, setIsDrawerCollapsed] = useState(false);
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);

  const decrees = useMemo(() => getCityPolicyDecrees(), []);
  const activeDecreeId: CityPolicyDecreeId = policyState?.activeDecreeId ?? 'balanced_tax';
  const visualProfile = useMemo(
    () => getCityPolicyVisualProfile(activeDecreeId),
    [activeDecreeId]
  );

  const councilVisual = useMemo<CouncilVisualProfile>(() => {
    switch (activeDecreeId) {
      case 'martial_law':
        return resolveCouncilVisualProfile({ martialLawActive: true });
      case 'free_trade':
        return resolveCouncilVisualProfile({ freeTradeActive: true });
      case 'heavy_tax':
        return resolveCouncilVisualProfile({ taxRate: 0.35 });
      case 'light_tax':
        return resolveCouncilVisualProfile({ festivalActive: true });
      default:
        return resolveCouncilVisualProfile({ activeDecree: 'balanced' });
    }
  }, [activeDecreeId]);

  const safeMoralePct =
    typeof moralePct === 'number' && Number.isFinite(moralePct)
      ? Math.max(0, Math.min(100, Math.round(moralePct)))
      : 75;

  const modeLabelFa = visualProfile.isStrictMode
    ? 'نظم سخت‌گیرانه'
    : visualProfile.isFestiveMode
      ? 'فضای جشن و رفاه'
      : 'حکمرانی متعادل';

  return (
    <div
      dir="rtl"
      className="relative w-full h-full min-h-[480px] bg-[#0e121a] text-slate-100 overflow-hidden select-none font-sans"
    >
      {/* Dedicated WebGL Canvas Container */}
      <div className="absolute inset-0">
        <Canvas
          shadows={!isSoftwareGl}
          dpr={isSoftwareGl ? 1 : [1, 2]}
          camera={{ position: [0, 4.9, 8.2], fov: 46, near: 0.2, far: 70 }}
          gl={{
            antialias: !isSoftwareGl,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.1,
          }}
        >
          <WebGLSceneLifecycleGuard sceneId="council_hall" />
          <CouncilChamberScene
            visualProfile={visualProfile}
            councilVisual={councilVisual}
            isSoftwareGl={isSoftwareGl}
          />
        </Canvas>
      </div>

      {/* Top RTL Mobile HUD Bar */}
      <div className="pointer-events-none absolute top-0 inset-x-0 z-10 flex items-start justify-between gap-2 p-2.5 sm:p-4">
        {/* Top-Right Badge «تالار شورا و سیاست» + Active Decree Pill + Morale Pill */}
        <div className="pointer-events-auto flex flex-col gap-1.5 max-w-[74%]">
          <div className="inline-flex items-center gap-2 rounded-2xl bg-[#131926]/95 border border-amber-400/35 px-3 py-2 shadow-xl">
            <Landmark className="w-4 h-4 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-bold text-amber-100 truncate">
                تالار شورا و سیاست{cityName ? ` — ${cityName}` : ''}
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Active Decree Pill */}
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#131926]/95 border border-slate-600/60 px-2.5 py-1 text-[11px] font-semibold text-slate-100 shadow-md">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0 border"
                style={{
                  backgroundColor: councilVisual.bannerPrimaryHex,
                  borderColor: councilVisual.bannerAccentHex,
                }}
                aria-hidden="true"
              />
              <span className="truncate max-w-[140px] sm:max-w-[200px]">
                {visualProfile.titleFa}
              </span>
            </div>

            {/* City Morale Pill */}
            <div className="inline-flex items-center gap-1 rounded-xl bg-[#131926]/95 border border-emerald-500/35 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 tabular-nums shadow-md whitespace-nowrap">
              <Heart className="w-3 h-3 text-emerald-400 shrink-0" />
              <span>روحیه: {safeMoralePct.toLocaleString('fa-IR')}٪</span>
            </div>
          </div>

          {/* Compact 1-line RTL Council Policy Visual Summary Pill */}
          <div
            className="inline-flex items-center rounded-xl bg-[#131926]/95 border border-amber-400/30 px-2.5 py-1 text-[11px] font-medium text-amber-100/95 shadow-md max-w-full overflow-hidden"
            title={`${councilVisual.emblemGlyph} ${councilVisual.titleFa} — ${councilVisual.summaryFa}`}
          >
            <span className="truncate">
              {`${councilVisual.emblemGlyph} ${councilVisual.titleFa} — ${councilVisual.summaryFa}`}
            </span>
          </div>
        </div>

        {/* Top-Left «بازگشت» Button */}
        <button
          type="button"
          onClick={onClose}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-xl bg-[#131926]/95 hover:bg-[#1e273a] active:scale-95 border border-amber-400/40 px-3 py-2 text-xs sm:text-sm font-semibold text-amber-100 shadow-lg transition cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>بازگشت</span>
          <ArrowRight className="w-4 h-4 text-amber-400 rotate-180" />
        </button>
      </div>

      {/* Compact Collapsible Bottom RTL Drawer with 6 Policy Decree Cards */}
      <div className="pointer-events-none absolute bottom-0 inset-x-0 z-10 flex flex-col items-center px-2.5 pb-2.5 sm:px-4 sm:pb-4">
        <div className="pointer-events-auto w-full max-w-4xl rounded-2xl bg-[#111622]/95 border border-amber-400/35 shadow-2xl overflow-hidden">
          {/* Drawer Header Bar */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-700/70 bg-[#182032] px-3 py-2">
            <div className="flex items-center gap-2 min-w-0">
              <Crown className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="text-xs sm:text-sm font-bold text-amber-100 truncate">
                فرمان‌های حکومتی
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 rounded-lg bg-[#222c42] border border-slate-600/60 px-2 py-0.5 text-[11px] text-slate-200 whitespace-nowrap">
                <Shield className="w-3 h-3 text-amber-300" />
                {modeLabelFa}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setIsDrawerCollapsed((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#232d44] hover:bg-[#2d3a57] px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 transition cursor-pointer whitespace-nowrap shrink-0"
              title={isDrawerCollapsed ? 'نمایش فرمان‌ها' : 'نمای کامل تالار سه‌بعدی'}
            >
              <span>{isDrawerCollapsed ? 'فرمان‌ها' : 'نمای ۳بعدی'}</span>
              {isDrawerCollapsed ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* 6 Policy Decree Cards */}
          {!isDrawerCollapsed && (
            <div className="p-2.5 sm:p-3 max-h-[38vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {decrees.map((spec) => {
                  const isActive = spec.id === activeDecreeId;
                  const statChips = getDecreeStatChips(spec);

                  return (
                    <div
                      key={spec.id}
                      className={`flex flex-col justify-between gap-2 rounded-xl p-2.5 border transition ${
                        isActive
                          ? 'bg-[#1c2538] border-amber-400/75 shadow-md'
                          : 'bg-[#161d2d] border-slate-700/70 hover:border-slate-500/80'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            {/* Banner Color Swatch matching the 3D heraldic banners */}
                            <span
                              className="w-4 h-4 rounded-md shrink-0 border-2"
                              style={{
                                backgroundColor: spec.bannerPrimaryHex,
                                borderColor: spec.bannerTrimHex,
                              }}
                              aria-hidden="true"
                            />
                            <h3 className="text-xs sm:text-sm font-bold text-slate-100 truncate">
                              {spec.titleFa}
                            </h3>
                          </div>

                          {isActive && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-950/90 border border-emerald-500/45 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300 whitespace-nowrap shrink-0">
                              <CheckCircle2 className="w-3 h-3" />
                              فرمان فعال
                            </span>
                          )}
                        </div>

                        {/* 1-line Persian effect */}
                        <p
                          className="text-[11px] text-slate-300/90 mt-1 truncate"
                          title={spec.shortEffectFa}
                        >
                          {spec.shortEffectFa}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-700/60">
                        <div className="flex items-center gap-1 overflow-hidden">
                          {statChips.length > 0 ? (
                            statChips.map((chip) => (
                              <span
                                key={chip}
                                className="rounded bg-[#222c42] px-1.5 py-0.5 text-[10px] font-medium text-amber-200/90 tabular-nums whitespace-nowrap"
                              >
                                {chip}
                              </span>
                            ))
                          ) : (
                            <span className="rounded bg-[#222c42] px-1.5 py-0.5 text-[10px] font-medium text-slate-300 whitespace-nowrap">
                              متوازن
                            </span>
                          )}
                        </div>

                        {isActive ? (
                          <span className="text-[11px] font-semibold text-amber-300 whitespace-nowrap shrink-0">
                            در حال اجرا
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onEnactPolicy(spec.id)}
                            className="rounded-lg bg-amber-500 hover:bg-amber-400 active:scale-95 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition cursor-pointer whitespace-nowrap shrink-0"
                          >
                            تصویب فرمان
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CouncilHall3D;
