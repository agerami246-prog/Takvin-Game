import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { WebGLSceneLifecycleGuard } from './WebGLSceneLifecycleGuard';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { ArrowLeft, ChevronLeft, ChevronRight, Flame, Lock, ShieldAlert, Swords } from 'lucide-react';
import {
  getHellLayerByNumber,
  HELL_LAYERS,
  HELL_RIFT_X,
  HELL_RIFT_Z,
  type HellDemonType,
  type HellLayerSpec,
} from '../data/hellLayers';
import type { GraphicsQualityMode } from '../types/game';
import {
  getTrappedSoulForHellLayer,
  resolveHellSoulRescue,
  type HellRescueOutcome,
} from '../utils/hellReincarnationBridgeEngine';
import { WorldHtml } from './WorldHtml';

// Re-export legacy world coordinates from pure data module for compatibility
export { HELL_RIFT_X, HELL_RIFT_Z };

export interface HellWorld3DStandaloneProps {
  layerNumber: number;
  layerName?: string;
  maxUnlockedLayer?: number;
  onChallengeGuardian: (layerNumber: number) => void;
  onSelectLayer?: (layerNumber: number) => void;
  onClose: () => void;
}

export interface HellWorld3DPlanetEmbeddedProps {
  isHellModeActive: boolean;
  activeLayer: HellLayerSpec | null;
  previewLayer: HellLayerSpec;
  unlockedHellLayer: number;
  clearedHellLayers: number[];
  getGroundY: (x: number, z: number) => number;
  prefersReducedMotion: boolean;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality?: GraphicsQualityMode;
  onActivateHellRift: () => void;
  onChallengeHellLayer: (layer: HellLayerSpec) => void;
}

export type HellWorld3DProps = HellWorld3DStandaloneProps | HellWorld3DPlanetEmbeddedProps;

// Module-scope scratch objects to guarantee strictly zero allocations inside useFrame
const _emberDummy = new THREE.Object3D();

const EMBER_COUNT_GPU = 140;
const EMBER_COUNT_SW = 64;

interface EmberParticleSeed {
  baseX: number;
  baseZ: number;
  speedY: number;
  swirlSpeed: number;
  swirlRadius: number;
  phase: number;
  scale: number;
  initialY: number;
}

interface RockIslandSpec {
  x: number;
  z: number;
  rotY: number;
  radiusX: number;
  radiusZ: number;
  height: number;
  spireHeight: number;
  spireTilt: number;
}

interface BrazierCoordinate {
  x: number;
  y: number;
  z: number;
  phase: number;
  hasPointLight?: boolean;
}

const BRAZIER_COORDS: ReadonlyArray<BrazierCoordinate> = [
  { x: -3.25, y: 0.45, z: 6.4, phase: 0.0, hasPointLight: true },
  { x: 3.25, y: 0.45, z: 6.4, phase: 1.1 },
  { x: -4.9, y: 0.55, z: 0.4, phase: 2.2, hasPointLight: true },
  { x: 4.9, y: 0.55, z: 0.4, phase: 3.3 },
  { x: -3.85, y: 0.85, z: -6.6, phase: 4.4, hasPointLight: true },
  { x: 3.85, y: 0.85, z: -6.6, phase: 5.5 },
];

const ROCK_ISLANDS: ReadonlyArray<RockIslandSpec> = [
  { x: -11.5, z: 8.5, rotY: 0.4, radiusX: 2.8, radiusZ: 2.2, height: 1.8, spireHeight: 4.6, spireTilt: 0.14 },
  { x: 11.8, z: 8.2, rotY: -0.5, radiusX: 3.1, radiusZ: 2.4, height: 2.0, spireHeight: 5.1, spireTilt: -0.16 },
  { x: -14.2, z: -0.8, rotY: 1.1, radiusX: 3.5, radiusZ: 2.9, height: 2.4, spireHeight: 6.4, spireTilt: 0.18 },
  { x: 14.4, z: -1.1, rotY: -1.2, radiusX: 3.4, radiusZ: 2.7, height: 2.3, spireHeight: 6.1, spireTilt: -0.15 },
  { x: -11.6, z: -10.8, rotY: 0.75, radiusX: 3.8, radiusZ: 3.1, height: 2.8, spireHeight: 7.4, spireTilt: 0.2 },
  { x: 11.9, z: -10.6, rotY: -0.8, radiusX: 3.7, radiusZ: 3.0, height: 2.7, spireHeight: 7.2, spireTilt: -0.19 },
  { x: -5.8, z: -15.4, rotY: 0.35, radiusX: 3.2, radiusZ: 2.6, height: 3.1, spireHeight: 8.2, spireTilt: 0.12 },
  { x: 5.9, z: -15.2, rotY: -0.35, radiusX: 3.2, radiusZ: 2.6, height: 3.1, spireHeight: 8.0, spireTilt: -0.12 },
  { x: -8.2, z: 14.0, rotY: 0.9, radiusX: 2.5, radiusZ: 2.1, height: 1.5, spireHeight: 3.9, spireTilt: 0.11 },
  { x: 8.4, z: 13.8, rotY: -0.85, radiusX: 2.6, radiusZ: 2.2, height: 1.6, spireHeight: 4.1, spireTilt: -0.12 },
];

function toPersianDigits(value: number): string {
  return value.toLocaleString('fa-IR');
}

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

interface LayerVisualPalette {
  skyHex: string;
  fogHex: string;
  lavaPrimaryHex: string;
  lavaBrightHex: string;
  emberHex: string;
  obsidianHex: string;
  throneTrimHex: string;
  guardianArmorHex: string;
  guardianCoreHex: string;
  guardianScale: number;
}

function resolveLayerPalette(layerNumber: number, spec: HellLayerSpec): LayerVisualPalette {
  const clamped = Math.max(1, Math.min(8, Math.round(layerNumber)));
  // Blend the layer's unique accent with an unmistakable crimson-orange volcanic abyssal palette
  const baseSky = new THREE.Color('#180404').lerp(new THREE.Color(spec.skyColor), 0.35);
  const baseFog = new THREE.Color('#2d0907').lerp(new THREE.Color(spec.fogColor), 0.38);
  const lavaPrimary = new THREE.Color('#ea580c').lerp(new THREE.Color(spec.lavaColor), 0.42);
  const lavaBright = new THREE.Color('#fb923c').lerp(new THREE.Color(spec.fireColor), 0.45);
  const ember = new THREE.Color('#fde047').lerp(new THREE.Color(spec.accentColor), 0.35);
  const armor = new THREE.Color('#1c1012').lerp(new THREE.Color(spec.groundHighColor), 0.35);

  return {
    skyHex: `#${baseSky.getHexString()}`,
    fogHex: `#${baseFog.getHexString()}`,
    lavaPrimaryHex: `#${lavaPrimary.getHexString()}`,
    lavaBrightHex: `#${lavaBright.getHexString()}`,
    emberHex: `#${ember.getHexString()}`,
    obsidianHex: '#120b0d',
    throneTrimHex: `#${lavaBright.getHexString()}`,
    guardianArmorHex: `#${armor.getHexString()}`,
    guardianCoreHex: `#${lavaBright.getHexString()}`,
    guardianScale: 1 + (clamped - 1) * 0.065,
  };
}

function createMagmaLakeTexture(
  lavaPrimaryHex: string,
  lavaBrightHex: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Deep cooled volcanic crust background
    ctx.fillStyle = '#140505';
    ctx.fillRect(0, 0, size, size);

    // Molten glowing undercurrent radial pools
    for (let i = 0; i < 28; i += 1) {
      const s1 = Math.abs((Math.sin(i * 19.31 + 1.7) * 43758.5453) % 1);
      const s2 = Math.abs((Math.sin(i * 73.17 + 4.2) * 43758.5453) % 1);
      const s3 = Math.abs((Math.sin(i * 41.89 + 2.9) * 43758.5453) % 1);
      const px = s1 * size;
      const py = s2 * size;
      const rad = 70 + s3 * 130;
      const grad = ctx.createRadialGradient(px, py, 6, px, py, rad);
      grad.addColorStop(0, lavaBrightHex);
      grad.addColorStop(0.45, lavaPrimaryHex);
      grad.addColorStop(1, 'rgba(20, 5, 5, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Jagged glowing magma veins / tectonic fissures
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let v = 0; v < 36; v += 1) {
      let x = Math.abs((Math.sin(v * 31.7) * 43758.5453) % 1) * size;
      let y = Math.abs((Math.sin(v * 67.3) * 43758.5453) % 1) * size;
      let angle = Math.abs((Math.sin(v * 13.9) * 43758.5453) % 1) * Math.PI * 2;

      ctx.strokeStyle = v % 3 === 0 ? '#fef08a' : lavaBrightHex;
      ctx.shadowColor = lavaPrimaryHex;
      ctx.shadowBlur = 12;
      ctx.lineWidth = v % 3 === 0 ? 3.5 : 5.5;
      ctx.beginPath();
      ctx.moveTo(x, y);

      for (let step = 0; step < 7; step += 1) {
        const turn = (Math.abs((Math.sin((v * 11 + step) * 29.1) * 43758.5453) % 1) - 0.5) * 1.3;
        angle += turn;
        const len = 28 + Math.abs((Math.sin((v + step * 7) * 51.3) * 43758.5453) % 1) * 44;
        x = (x + Math.cos(angle) * len + size) % size;
        y = (y + Math.sin(angle) * len + size) % size;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Dark floating obsidian slag plates
    ctx.shadowBlur = 0;
    for (let p = 0; p < 55; p += 1) {
      const cx = Math.abs((Math.sin(p * 47.11) * 43758.5453) % 1) * size;
      const cy = Math.abs((Math.sin(p * 89.23) * 43758.5453) % 1) * size;
      const r = 18 + Math.abs((Math.sin(p * 23.57) * 43758.5453) % 1) * 42;
      ctx.fillStyle = p % 2 === 0 ? 'rgba(18, 7, 8, 0.84)' : 'rgba(28, 10, 10, 0.76)';
      ctx.beginPath();
      for (let k = 0; k < 6; k += 1) {
        const a = (k / 6) * Math.PI * 2;
        const jitter = 0.7 + Math.abs((Math.sin((p * 6 + k) * 17.3) * 43758.5453) % 1) * 0.45;
        const vx = cx + Math.cos(a) * r * jitter;
        const vy = cy + Math.sin(a) * r * jitter;
        if (k === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createObsidianArenaTexture(
  lavaBrightHex: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const cx = size * 0.5;
    const cy = size * 0.5;

    const grad = ctx.createRadialGradient(cx, cy, 16, cx, cy, size * 0.5);
    grad.addColorStop(0, '#271215');
    grad.addColorStop(0.65, '#190b0d');
    grad.addColorStop(1, '#100608');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Carved octagonal obsidian tile seams
    ctx.strokeStyle = 'rgba(8, 3, 4, 0.9)';
    ctx.lineWidth = 4;
    const rings = [72, 136, 198, 244];
    for (let i = 0; i < rings.length; i += 1) {
      ctx.beginPath();
      ctx.arc(cx, cy, rings[i], 0, Math.PI * 2);
      ctx.stroke();
    }

    // Glowing molten rune grooves inlaid in the arena stone
    ctx.strokeStyle = lavaBrightHex;
    ctx.shadowColor = lavaBrightHex;
    ctx.shadowBlur = 10;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 166, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 74, cy + Math.sin(a) * 74);
      ctx.lineTo(cx + Math.cos(a) * 238, cy + Math.sin(a) * 238);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

const VolcanicEnvironmentRig: React.FC<{ skyHex: string; fogHex: string }> = ({ skyHex, fogHex }) => {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);

    const prevEnv = scene.environment;
    const prevBg = scene.background;
    const prevFog = scene.fog;

    scene.environment = envTarget.texture;
    scene.background = new THREE.Color(skyHex);
    scene.fog = new THREE.FogExp2(fogHex, 0.028);

    return () => {
      scene.environment = prevEnv;
      scene.background = prevBg;
      scene.fog = prevFog;
      envTarget.dispose();
      roomEnv.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, skyHex, fogHex]);

  return null;
};

interface HellGuardianWardenMeshProps {
  layerNumber: number;
  demonType: HellDemonType;
  palette: LayerVisualPalette;
  isSoftwareGl: boolean;
  onChallenge: () => void;
}

/**
 * Menacing 11-part procedural 3D Hell Guardian / Warden standing on the far obsidian throne/altar,
 * scaled and tinted subtly by layerNumber.
 */
const HellGuardianWardenMesh: React.FC<HellGuardianWardenMeshProps> = ({
  layerNumber,
  demonType,
  palette,
  isSoftwareGl,
  onChallenge,
}) => {
  const rootRef = useRef<THREE.Group | null>(null);
  const chestCoreRef = useRef<THREE.Mesh | null>(null);
  const leftWingRef = useRef<THREE.Group | null>(null);
  const rightWingRef = useRef<THREE.Group | null>(null);
  const weaponArmRef = useRef<THREE.Group | null>(null);
  const haloRingRef = useRef<THREE.Mesh | null>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (rootRef.current) {
      rootRef.current.position.y = 1.18 + Math.sin(t * 1.7) * 0.08;
    }
    if (chestCoreRef.current) {
      const s = 1 + Math.sin(t * 3.4) * 0.14;
      chestCoreRef.current.scale.set(s, s, s);
      chestCoreRef.current.rotation.y = t * 1.2;
    }
    if (leftWingRef.current && rightWingRef.current) {
      const flap = Math.sin(t * 2.1) * 0.16;
      leftWingRef.current.rotation.y = 0.38 + flap;
      rightWingRef.current.rotation.y = -0.38 - flap;
    }
    if (weaponArmRef.current) {
      weaponArmRef.current.rotation.x = -0.22 + Math.sin(t * 1.9) * 0.1;
    }
    if (haloRingRef.current) {
      haloRingRef.current.rotation.z = t * 0.85;
    }
  });

  const handleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      onChallenge();
    },
    [onChallenge],
  );

  const hornScale = 1 + (layerNumber - 1) * 0.08;

  return (
    <group
      ref={rootRef}
      position={[0, 1.18, -8.35]}
      scale={palette.guardianScale}
      onClick={handleClick}
    >
      {/* 1. Grounded Ritual Sigil Ring under the Warden's feet */}
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.25, 1.58, 32]} />
        <meshBasicMaterial
          color={palette.lavaBrightHex}
          transparent
          opacity={0.85}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* 2 & 3. Armored Obsidian Greaves / Lower Stance */}
      <mesh position={[-0.42, 0.68, 0]} castShadow={!isSoftwareGl}>
        <cylinderGeometry args={[0.24, 0.32, 1.36, 6]} />
        <meshStandardMaterial
          color={palette.guardianArmorHex}
          roughness={0.78}
          metalness={0.32}
          flatShading
        />
      </mesh>
      <mesh position={[0.42, 0.68, 0]} castShadow={!isSoftwareGl}>
        <cylinderGeometry args={[0.24, 0.32, 1.36, 6]} />
        <meshStandardMaterial
          color={palette.guardianArmorHex}
          roughness={0.78}
          metalness={0.32}
          flatShading
        />
      </mesh>

      {/* 4. Armored Belt & Obsidian Waist Plate */}
      <mesh position={[0, 1.42, 0]} castShadow={!isSoftwareGl}>
        <cylinderGeometry args={[0.72, 0.62, 0.42, 8]} />
        <meshStandardMaterial
          color="#0f0708"
          emissive={palette.lavaPrimaryHex}
          emissiveIntensity={0.28}
          roughness={0.5}
          metalness={0.68}
        />
      </mesh>

      {/* 5. Broad Infernal Cuirass (Primary Silhouette Torso) */}
      <mesh position={[0, 2.24, 0]} castShadow={!isSoftwareGl}>
        <cylinderGeometry args={[1.05, 0.72, 1.42, 8]} />
        <meshStandardMaterial
          color={palette.guardianArmorHex}
          emissive={palette.lavaPrimaryHex}
          emissiveIntensity={0.22}
          roughness={0.62}
          metalness={0.45}
          flatShading
        />
      </mesh>

      {/* 6. Blazing Molten Heart Core embedded in Chest */}
      <mesh ref={chestCoreRef} position={[0, 2.32, 0.88]}>
        <octahedronGeometry args={[0.32, 0]} />
        <meshStandardMaterial
          color={palette.emberHex}
          emissive={palette.lavaBrightHex}
          emissiveIntensity={1.9}
          roughness={0.18}
          metalness={0.25}
        />
      </mesh>

      {/* 7 & 8. Spiked Obsidian Shoulder Pauldrons */}
      <group position={[-1.18, 2.78, 0]} rotation={[0, 0, 0.32]}>
        <mesh castShadow={!isSoftwareGl}>
          <dodecahedronGeometry args={[0.48, 0]} />
          <meshStandardMaterial color="#14090b" roughness={0.45} metalness={0.72} flatShading />
        </mesh>
        <mesh position={[-0.22, 0.46, 0]} rotation={[0, 0, 0.35]}>
          <coneGeometry args={[0.16, 0.75 * hornScale, 5]} />
          <meshStandardMaterial
            color="#1c0d10"
            emissive={palette.lavaPrimaryHex}
            emissiveIntensity={0.65}
            roughness={0.35}
            metalness={0.6}
          />
        </mesh>
      </group>

      <group position={[1.18, 2.78, 0]} rotation={[0, 0, -0.32]}>
        <mesh castShadow={!isSoftwareGl}>
          <dodecahedronGeometry args={[0.48, 0]} />
          <meshStandardMaterial color="#14090b" roughness={0.45} metalness={0.72} flatShading />
        </mesh>
        <mesh position={[0.22, 0.46, 0]} rotation={[0, 0, -0.35]}>
          <coneGeometry args={[0.16, 0.75 * hornScale, 5]} />
          <meshStandardMaterial
            color="#1c0d10"
            emissive={palette.lavaPrimaryHex}
            emissiveIntensity={0.65}
            roughness={0.35}
            metalness={0.6}
          />
        </mesh>
      </group>

      {/* 9. Crowned Demonic Helm, Blazing Eyes & Twin Great Horns */}
      <group position={[0, 3.32, 0.08]}>
        <mesh castShadow={!isSoftwareGl}>
          <dodecahedronGeometry args={[0.46, 0]} />
          <meshStandardMaterial color="#12080a" roughness={0.5} metalness={0.68} flatShading />
        </mesh>
        {/* Glowing Visor Eyes */}
        <mesh position={[-0.15, 0.05, 0.41]}>
          <sphereGeometry args={[0.075, 8, 8]} />
          <meshBasicMaterial color={palette.emberHex} />
        </mesh>
        <mesh position={[0.15, 0.05, 0.41]}>
          <sphereGeometry args={[0.075, 8, 8]} />
          <meshBasicMaterial color={palette.emberHex} />
        </mesh>
        {/* Left & Right Sweeping Obsidian Horns */}
        <mesh position={[-0.36, 0.48, -0.05]} rotation={[0.22, 0, 0.48]} castShadow={!isSoftwareGl}>
          <coneGeometry args={[0.15, 1.05 * hornScale, 6]} />
          <meshStandardMaterial
            color="#090406"
            emissive={palette.lavaBrightHex}
            emissiveIntensity={0.55}
            roughness={0.32}
            metalness={0.75}
          />
        </mesh>
        <mesh position={[0.36, 0.48, -0.05]} rotation={[0.22, 0, -0.48]} castShadow={!isSoftwareGl}>
          <coneGeometry args={[0.15, 1.05 * hornScale, 6]} />
          <meshStandardMaterial
            color="#090406"
            emissive={palette.lavaBrightHex}
            emissiveIntensity={0.55}
            roughness={0.32}
            metalness={0.75}
          />
        </mesh>
      </group>

      {/* 10. Articulated Infernal Wings / Back Spines */}
      <group ref={leftWingRef} position={[-0.75, 2.55, -0.55]} rotation={[0.12, 0.38, 0.25]}>
        <mesh position={[-0.95, 0.35, 0]} rotation={[0, 0, -0.28]}>
          <boxGeometry args={[1.9, 1.15, 0.1]} />
          <meshStandardMaterial
            color={palette.lavaPrimaryHex}
            emissive={palette.lavaBrightHex}
            emissiveIntensity={0.95}
            roughness={0.4}
            metalness={0.3}
          />
        </mesh>
        <mesh position={[-0.95, 0.92, 0.02]} rotation={[0, 0, 1.3]}>
          <cylinderGeometry args={[0.06, 0.1, 2.05, 6]} />
          <meshStandardMaterial color="#120708" roughness={0.5} metalness={0.75} />
        </mesh>
      </group>

      <group ref={rightWingRef} position={[0.75, 2.55, -0.55]} rotation={[0.12, -0.38, -0.25]}>
        <mesh position={[0.95, 0.35, 0]} rotation={[0, 0, 0.28]}>
          <boxGeometry args={[1.9, 1.15, 0.1]} />
          <meshStandardMaterial
            color={palette.lavaPrimaryHex}
            emissive={palette.lavaBrightHex}
            emissiveIntensity={0.95}
            roughness={0.4}
            metalness={0.3}
          />
        </mesh>
        <mesh position={[0.95, 0.92, 0.02]} rotation={[0, 0, -1.3]}>
          <cylinderGeometry args={[0.06, 0.1, 2.05, 6]} />
          <meshStandardMaterial color="#120708" roughness={0.5} metalness={0.75} />
        </mesh>
      </group>

      {/* Left Gauntleted Arm */}
      <group position={[-1.22, 2.1, 0.15]} rotation={[-0.25, 0, 0.18]}>
        <mesh position={[0, -0.45, 0]} castShadow={!isSoftwareGl}>
          <cylinderGeometry args={[0.22, 0.18, 1.15, 6]} />
          <meshStandardMaterial color={palette.guardianArmorHex} roughness={0.7} metalness={0.4} />
        </mesh>
      </group>

      {/* 11. Right Weapon Arm + Great Infernal Halberd / Doom Warhammer */}
      <group ref={weaponArmRef} position={[1.25, 2.25, 0.2]}>
        <mesh position={[0, -0.45, 0]} castShadow={!isSoftwareGl}>
          <cylinderGeometry args={[0.22, 0.18, 1.15, 6]} />
          <meshStandardMaterial color={palette.guardianArmorHex} roughness={0.7} metalness={0.4} />
        </mesh>

        {/* Infernal Great-Weapon */}
        <group position={[0.08, -0.75, 0.48]} rotation={[0.35, 0, 0]}>
          {/* Obsidian & Dark-Iron Shaft */}
          <mesh position={[0, 0.55, 0]}>
            <cylinderGeometry args={[0.065, 0.065, 3.4, 8]} />
            <meshStandardMaterial color="#27171a" roughness={0.4} metalness={0.82} />
          </mesh>
          {demonType === 'chained_giant' ? (
            /* Molten Doom Great-Hammer Head */
            <mesh position={[0, 2.05, 0]}>
              <boxGeometry args={[0.92, 0.58, 1.18]} />
              <meshStandardMaterial
                color="#180b0d"
                emissive={palette.lavaBrightHex}
                emissiveIntensity={1.35}
                roughness={0.3}
                metalness={0.72}
              />
            </mesh>
          ) : (
            /* Blazing Molten Runic Halberd Blade */
            <mesh position={[0, 1.95, 0.24]}>
              <boxGeometry args={[0.12, 1.45, 0.62]} />
              <meshStandardMaterial
                color={palette.emberHex}
                emissive={palette.lavaBrightHex}
                emissiveIntensity={1.65}
                roughness={0.22}
                metalness={0.55}
              />
            </mesh>
          )}
        </group>
      </group>

      {/* 12. Floating Infernal Halo Ring behind the Guardian */}
      <mesh ref={haloRingRef} position={[0, 2.75, -0.82]}>
        <torusGeometry args={[1.55, 0.065, 8, 32]} />
        <meshStandardMaterial
          color={palette.emberHex}
          emissive={palette.lavaBrightHex}
          emissiveIntensity={1.55}
          roughness={0.22}
          metalness={0.7}
        />
      </mesh>
    </group>
  );
};

interface VolcanicSanctuarySceneProps {
  layerNumber: number;
  layerSpec: HellLayerSpec;
  palette: LayerVisualPalette;
  isSoftwareGl: boolean;
  onChallengeGuardian: () => void;
}

const VolcanicSanctuaryScene: React.FC<VolcanicSanctuarySceneProps> = ({
  layerNumber,
  layerSpec,
  palette,
  isSoftwareGl,
  onChallengeGuardian,
}) => {
  const { gl } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  const magmaVeinOverlayRef = useRef<THREE.Mesh | null>(null);
  const arenaRuneRingRef = useRef<THREE.Mesh | null>(null);
  const throneCrownRef = useRef<THREE.Mesh | null>(null);
  const emberInstancedRef = useRef<THREE.InstancedMesh | null>(null);
  const brazierOuterFlameRefs = useRef<Array<THREE.Mesh | null>>([]);
  const brazierInnerFlameRefs = useRef<Array<THREE.Mesh | null>>([]);

  const emberCount = isSoftwareGl ? EMBER_COUNT_SW : EMBER_COUNT_GPU;

  // Procedural volcanic textures
  const textures = useMemo(() => {
    const maxAniso = gl.capabilities.getMaxAnisotropy();
    return {
      magmaLake: createMagmaLakeTexture(palette.lavaPrimaryHex, palette.lavaBrightHex, maxAniso),
      obsidianArena: createObsidianArenaTexture(palette.lavaBrightHex, maxAniso),
    };
  }, [gl, palette.lavaPrimaryHex, palette.lavaBrightHex]);

  useEffect(() => {
    return () => {
      textures.magmaLake.dispose();
      textures.obsidianArena.dispose();
    };
  }, [textures]);

  // Pre-computed deterministic seeds for rising glowing embers
  const emberSeeds = useMemo<EmberParticleSeed[]>(() => {
    const seeds: EmberParticleSeed[] = [];
    for (let i = 0; i < emberCount; i += 1) {
      const u = Math.abs((Math.sin(i * 12.9898 + 1.1) * 43758.5453) % 1);
      const v = Math.abs((Math.sin(i * 78.233 + 2.7) * 43758.5453) % 1);
      const w = Math.abs((Math.sin(i * 39.415 + 5.3) * 43758.5453) % 1);
      const angle = u * Math.PI * 2;
      const dist = 2.2 + v * 17.5;
      seeds.push({
        baseX: Math.cos(angle) * dist,
        baseZ: Math.sin(angle) * dist - 1.5,
        speedY: 0.75 + w * 1.15,
        swirlSpeed: 0.6 + (i % 5) * 0.22,
        swirlRadius: 0.25 + (i % 4) * 0.14,
        phase: i * 0.47,
        scale: 0.055 + (i % 4) * 0.024,
        initialY: w * 11.5,
      });
    }
    return seeds;
  }, [emberCount]);

  // Shared geometries for instanced embers & repeated braziers (disposed cleanly on unmount)
  const sharedGeos = useMemo(() => {
    return {
      emberGeo: new THREE.OctahedronGeometry(1, 0),
      brazierPlinth: new THREE.CylinderGeometry(0.46, 0.62, 0.9, 6),
      brazierBowl: new THREE.CylinderGeometry(0.62, 0.36, 0.38, 6),
      brazierHorn: new THREE.ConeGeometry(0.11, 0.56, 5),
      brazierOuterFlame: new THREE.ConeGeometry(0.44, 1.38, 6),
      brazierInnerFlame: new THREE.ConeGeometry(0.24, 0.92, 6),
    };
  }, []);

  useEffect(() => {
    return () => {
      sharedGeos.emberGeo.dispose();
      sharedGeos.brazierPlinth.dispose();
      sharedGeos.brazierBowl.dispose();
      sharedGeos.brazierHorn.dispose();
      sharedGeos.brazierOuterFlame.dispose();
      sharedGeos.brazierInnerFlame.dispose();
    };
  }, [sharedGeos]);

  // Strictly zero-allocation per-frame loop
  useFrame((state) => {
    const t = state.clock.elapsedTime;

    // 1. Slow magma lake flow & glowing pulse
    textures.magmaLake.offset.x = Math.sin(t * 0.08) * 0.06;
    textures.magmaLake.offset.y = t * 0.018;

    if (magmaVeinOverlayRef.current) {
      const mat = magmaVeinOverlayRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.28 + Math.sin(t * 1.8) * 0.1;
    }

    // 2. Central arena runic ring & throne floating crown
    if (arenaRuneRingRef.current) {
      arenaRuneRingRef.current.rotation.z = t * 0.18;
    }
    if (throneCrownRef.current) {
      throneCrownRef.current.rotation.y = t * 0.75;
      throneCrownRef.current.position.y = 7.45 + Math.sin(t * 2.1) * 0.16;
    }

    // 3. Horned obsidian braziers flame flicker
    for (let i = 0; i < BRAZIER_COORDS.length; i += 1) {
      const phase = BRAZIER_COORDS[i].phase;
      const outer = brazierOuterFlameRefs.current[i];
      if (outer) {
        const sy = 1 + Math.sin(t * 5.4 + phase) * 0.16;
        const sx = 1 + Math.cos(t * 4.6 + phase) * 0.09;
        outer.scale.set(sx, sy, sx);
        outer.rotation.y = t * 1.3 + phase;
      }
      const inner = brazierInnerFlameRefs.current[i];
      if (inner) {
        const sy = 1 + Math.cos(t * 6.5 + phase) * 0.18;
        inner.scale.set(1, sy, 1);
      }
    }

    // 4. Rising glowing embers (InstancedMesh, zero allocations)
    const instanced = emberInstancedRef.current;
    if (instanced) {
      for (let i = 0; i < emberSeeds.length; i += 1) {
        const seed = emberSeeds[i];
        const y = ((seed.initialY + t * seed.speedY) % 11.5) - 0.1;
        const lifeRatio = y / 11.5;
        const x = seed.baseX + Math.sin(t * seed.swirlSpeed + seed.phase) * seed.swirlRadius;
        const z = seed.baseZ + Math.cos(t * seed.swirlSpeed + seed.phase) * seed.swirlRadius;
        const fadeScale = seed.scale * (1 - lifeRatio * 0.55);

        _emberDummy.position.set(x, y, z);
        _emberDummy.rotation.set(t * 1.2 + seed.phase, t * 0.9 + seed.phase, 0);
        _emberDummy.scale.set(fadeScale, fadeScale * 1.35, fadeScale);
        _emberDummy.updateMatrix();
        instanced.setMatrixAt(i, _emberDummy.matrix);
      }
      instanced.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <VolcanicEnvironmentRig skyHex={palette.skyHex} fogHex={palette.fogHex} />

      {/* Mobile-Friendly Touch Orbit & Pan Controls with Clamped Polar & Zoom Limits */}
      <OrbitControls
        ref={controlsRef}
        makeDefault
        target={[0, 1.8, -2.6]}
        enableDamping={!isSoftwareGl}
        dampingFactor={0.06}
        enablePan
        screenSpacePanning={false}
        enableZoom
        rotateSpeed={0.75}
        panSpeed={0.7}
        minDistance={6.5}
        maxDistance={26}
        minPolarAngle={0.28}
        maxPolarAngle={Math.PI * 0.465}
      />

      {/* Volcanic 3-Point + Abyssal Magma Lighting Rig */}
      <hemisphereLight args={[palette.lavaBrightHex, '#120406', 0.85]} />
      <directionalLight
        position={[11, 18, 10]}
        intensity={1.35}
        color={palette.emberHex}
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[-12, 9, -14]} intensity={0.65} color={palette.lavaPrimaryHex} />
      <pointLight
        position={[0, 3.8, -7.8]}
        color={palette.lavaBrightHex}
        intensity={22}
        distance={24}
        decay={1.8}
      />
      <pointLight
        position={[0, 2.2, 0]}
        color={palette.lavaPrimaryHex}
        intensity={14}
        distance={20}
        decay={1.9}
      />

      {/* Glowing Animated Magma / Lava Lake Floor */}
      <group>
        <mesh position={[0, -0.18, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[46, 48]} />
          <meshStandardMaterial
            map={textures.magmaLake}
            emissiveMap={textures.magmaLake}
            emissive={palette.lavaPrimaryHex}
            emissiveIntensity={1.35}
            roughness={0.38}
            metalness={0.12}
          />
        </mesh>

        {/* Secondary Pulsing Molten Magma Surface Glow Layer (Coplanar offset + polygonOffset) */}
        <mesh
          ref={magmaVeinOverlayRef}
          position={[0, -0.14, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <circleGeometry args={[44, 40]} />
          <meshBasicMaterial
            map={textures.magmaLake}
            color={palette.lavaBrightHex}
            transparent
            opacity={0.3}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-1}
            polygonOffsetUnits={-1}
          />
        </mesh>
      </group>

      {/* Perimeter of Jagged Dark Obsidian Rock Islands Emerging from the Magma Lake */}
      <group>
        {ROCK_ISLANDS.map((rock, idx) => (
          <group
            key={`obsidian_island_${idx}`}
            position={[rock.x, -0.15, rock.z]}
            rotation={[0, rock.rotY, 0]}
          >
            {/* Glowing molten shoreline ring */}
            <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[rock.radiusX * 0.88, rock.radiusX * 1.14, 16]} />
              <meshBasicMaterial
                color={palette.lavaBrightHex}
                transparent
                opacity={0.55}
                depthWrite={false}
              />
            </mesh>

            {/* Primary Basalt Island Base */}
            <mesh
              position={[0, rock.height * 0.45, 0]}
              scale={[rock.radiusX, rock.height, rock.radiusZ]}
              castShadow={!isSoftwareGl}
              receiveShadow={!isSoftwareGl}
            >
              <dodecahedronGeometry args={[1, 0]} />
              <meshStandardMaterial
                color="#160b0d"
                roughness={0.92}
                metalness={0.15}
                flatShading
              />
            </mesh>

            {/* Secondary Jagged Obsidian Crag Spire */}
            <mesh
              position={[0.18, rock.spireHeight * 0.46, -0.15]}
              rotation={[rock.spireTilt, 0.4, -rock.spireTilt]}
              castShadow={!isSoftwareGl}
            >
              <coneGeometry args={[rock.radiusX * 0.56, rock.spireHeight, 5]} />
              <meshStandardMaterial
                color="#0f0708"
                emissive={palette.lavaPrimaryHex}
                emissiveIntensity={0.18}
                roughness={0.82}
                metalness={0.28}
                flatShading
              />
            </mesh>

            {/* Accent Side Shard */}
            <mesh
              position={[-rock.radiusX * 0.48, rock.spireHeight * 0.28, 0.25]}
              rotation={[-0.18, 0.2, 0.28]}
              castShadow={!isSoftwareGl}
            >
              <coneGeometry args={[rock.radiusX * 0.36, rock.spireHeight * 0.62, 5]} />
              <meshStandardMaterial
                color="#1c0d10"
                roughness={0.86}
                metalness={0.22}
                flatShading
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Central Stone Bridge & Octagonal Obsidian Arena Platform */}
      <group>
        {/* Southern Approach Stone Bridge Causeway */}
        <mesh position={[0, 0.14, 6.6]} receiveShadow={!isSoftwareGl} castShadow={!isSoftwareGl}>
          <boxGeometry args={[3.8, 0.56, 5.2]} />
          <meshStandardMaterial color="#180c0e" roughness={0.88} metalness={0.2} />
        </mesh>
        {/* Molten Trim Channels along Southern Bridge */}
        <mesh position={[-1.68, 0.43, 6.6]}>
          <boxGeometry args={[0.14, 0.04, 5.1]} />
          <meshStandardMaterial
            color={palette.lavaBrightHex}
            emissive={palette.lavaPrimaryHex}
            emissiveIntensity={1.4}
          />
        </mesh>
        <mesh position={[1.68, 0.43, 6.6]}>
          <boxGeometry args={[0.14, 0.04, 5.1]} />
          <meshStandardMaterial
            color={palette.lavaBrightHex}
            emissive={palette.lavaPrimaryHex}
            emissiveIntensity={1.4}
          />
        </mesh>

        {/* Central Octagonal Arena Plinth */}
        <mesh position={[0, 0.12, 0]} receiveShadow={!isSoftwareGl}>
          <cylinderGeometry args={[5.45, 6.15, 0.56, 8]} />
          <meshStandardMaterial color="#13080a" roughness={0.9} metalness={0.18} flatShading />
        </mesh>

        {/* Carved Arena Combat Deck */}
        <mesh position={[0, 0.44, 0]} receiveShadow={!isSoftwareGl}>
          <cylinderGeometry args={[4.95, 5.25, 0.16, 16]} />
          <meshStandardMaterial
            map={textures.obsidianArena}
            roughness={0.8}
            metalness={0.24}
          />
        </mesh>

        {/* Glowing Rotating Runic Ring on Arena Floor */}
        <mesh
          ref={arenaRuneRingRef}
          position={[0, 0.54, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[3.45, 3.72, 32]} />
          <meshBasicMaterial
            color={palette.lavaBrightHex}
            transparent
            opacity={0.78}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        {/* Northern Obsidian Bridge Causeway Leading to the Guardian Throne Altar */}
        <mesh position={[0, 0.36, -5.2]} rotation={[0.08, 0, 0]} receiveShadow={!isSoftwareGl}>
          <boxGeometry args={[3.5, 0.52, 4.4]} />
          <meshStandardMaterial color="#1a0d10" roughness={0.86} metalness={0.24} />
        </mesh>
      </group>

      {/* Far Obsidian Throne & Guardian Altar */}
      <group position={[0, 0, -9.2]}>
        {/* Lower Stepped Volcanic Altar Base */}
        <mesh position={[0, 0.42, 0]} receiveShadow={!isSoftwareGl} castShadow={!isSoftwareGl}>
          <cylinderGeometry args={[4.6, 5.5, 0.84, 8]} />
          <meshStandardMaterial color="#120709" roughness={0.9} metalness={0.22} flatShading />
        </mesh>

        {/* Upper Obsidian Dais */}
        <mesh position={[0, 0.98, 0]} receiveShadow={!isSoftwareGl} castShadow={!isSoftwareGl}>
          <cylinderGeometry args={[3.6, 4.15, 0.42, 8]} />
          <meshStandardMaterial
            color="#1d0d11"
            emissive={palette.lavaPrimaryHex}
            emissiveIntensity={0.22}
            roughness={0.76}
            metalness={0.3}
          />
        </mesh>

        {/* Molten Ring Encircling the Throne Platform */}
        <mesh position={[0, 0.86, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[4.18, 4.52, 32]} />
          <meshBasicMaterial color={palette.lavaBrightHex} transparent opacity={0.85} />
        </mesh>

        {/* Obsidian Throne Seat & Monolith Backrest */}
        <mesh position={[0, 1.75, -1.35]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[2.8, 1.15, 1.7]} />
          <meshStandardMaterial color="#14090b" roughness={0.68} metalness={0.42} />
        </mesh>
        <mesh position={[0, 4.2, -2.05]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[3.1, 4.6, 0.65]} />
          <meshStandardMaterial
            color="#0b0506"
            emissive={palette.lavaPrimaryHex}
            emissiveIntensity={0.32}
            roughness={0.52}
            metalness={0.55}
          />
        </mesh>

        {/* 4 Towering Horned Spires Behind the Obsidian Throne */}
        {[-1.9, -0.95, 0.95, 1.9].map((ox, idx) => {
          const isInner = idx === 1 || idx === 2;
          return (
            <mesh
              key={`throne_horn_${idx}`}
              position={[ox, isInner ? 5.35 : 4.55, -2.2]}
              rotation={[-0.12, 0, ox * -0.15]}
              castShadow={!isSoftwareGl}
            >
              <coneGeometry args={[0.42, isInner ? 3.8 : 3.1, 5]} />
              <meshStandardMaterial
                color="#14080a"
                emissive={palette.lavaBrightHex}
                emissiveIntensity={0.48}
                roughness={0.46}
                metalness={0.58}
                flatShading
              />
            </mesh>
          );
        })}

        {/* Floating Crown Sigil Above the Obsidian Throne */}
        <mesh ref={throneCrownRef} position={[0, 7.45, -1.65]}>
          <octahedronGeometry args={[0.62, 0]} />
          <meshStandardMaterial
            color={palette.emberHex}
            emissive={palette.lavaBrightHex}
            emissiveIntensity={1.75}
            roughness={0.18}
            metalness={0.55}
          />
        </mesh>
      </group>

      {/* Menacing Multi-Part 3D Hell Guardian / Warden Standing on the Throne Altar */}
      <HellGuardianWardenMesh
        layerNumber={layerNumber}
        demonType={layerSpec.demonType}
        palette={palette}
        isSoftwareGl={isSoftwareGl}
        onChallenge={onChallengeGuardian}
      />

      {/* 6 Horned Obsidian Braziers Lining the Bridge, Arena & Altar */}
      <group>
        {BRAZIER_COORDS.map((b, idx) => (
          <group key={`horned_brazier_${idx}`} position={[b.x, b.y, b.z]}>
            {/* Stepped Obsidian Plinth */}
            <mesh
              geometry={sharedGeos.brazierPlinth}
              position={[0, 0.45, 0]}
              castShadow={!isSoftwareGl}
              receiveShadow={!isSoftwareGl}
            >
              <meshStandardMaterial color="#160a0c" roughness={0.88} metalness={0.24} flatShading />
            </mesh>

            {/* Dark-Iron Brazier Bowl */}
            <mesh
              geometry={sharedGeos.brazierBowl}
              position={[0, 1.05, 0]}
              castShadow={!isSoftwareGl}
            >
              <meshStandardMaterial
                color="#241114"
                emissive={palette.lavaPrimaryHex}
                emissiveIntensity={0.35}
                roughness={0.62}
                metalness={0.55}
              />
            </mesh>

            {/* 4 Curved Obsidian Horns around the Brazier Rim */}
            {[0, 1, 2, 3].map((hIdx) => {
              const ang = (hIdx / 4) * Math.PI * 2 + Math.PI / 4;
              return (
                <mesh
                  key={`brazier_${idx}_horn_${hIdx}`}
                  geometry={sharedGeos.brazierHorn}
                  position={[Math.cos(ang) * 0.56, 1.28, Math.sin(ang) * 0.56]}
                  rotation={[Math.sin(ang) * 0.38, 0, -Math.cos(ang) * 0.38]}
                >
                  <meshStandardMaterial
                    color="#0d0506"
                    emissive={palette.lavaPrimaryHex}
                    emissiveIntensity={0.45}
                    roughness={0.42}
                    metalness={0.68}
                  />
                </mesh>
              );
            })}

            {/* Animated Outer & Inner Brazier Flames */}
            <mesh
              ref={(el) => {
                brazierOuterFlameRefs.current[idx] = el;
              }}
              geometry={sharedGeos.brazierOuterFlame}
              position={[0, 1.85, 0]}
            >
              <meshStandardMaterial
                color={palette.lavaBrightHex}
                emissive={palette.lavaPrimaryHex}
                emissiveIntensity={1.75}
                transparent
                opacity={0.86}
                roughness={0.25}
              />
            </mesh>
            <mesh
              ref={(el) => {
                brazierInnerFlameRefs.current[idx] = el;
              }}
              geometry={sharedGeos.brazierInnerFlame}
              position={[0, 1.68, 0]}
            >
              <meshBasicMaterial color={palette.emberHex} transparent opacity={0.94} />
            </mesh>

            {b.hasPointLight && !isSoftwareGl && (
              <pointLight
                position={[0, 2.2, 0]}
                color={palette.lavaBrightHex}
                intensity={5.5}
                distance={9.5}
                decay={2}
              />
            )}
          </group>
        ))}
      </group>

      {/* Rising Glowing Embers (Lightweight InstancedMesh Particles) */}
      <instancedMesh
        ref={emberInstancedRef}
        args={[sharedGeos.emberGeo, undefined, emberCount]}
        frustumCulled={false}
      >
        <meshBasicMaterial
          color={palette.emberHex}
          transparent
          opacity={0.88}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </instancedMesh>
    </>
  );
};

// ============================================================================
// Legacy In-Planet Embedded Rift & Throne Group (keeps Planet3D.tsx compiling)
// ============================================================================
const HELL_THRONE_X = 240;
const HELL_THRONE_Z = -420;
const HELL_CULL_HIGH_SQ = 660 * 660;
const HELL_CULL_MED_SQ = 500 * 500;

const LegacyPlanetHellOverlay: React.FC<HellWorld3DPlanetEmbeddedProps> = ({
  isHellModeActive,
  activeLayer,
  previewLayer,
  getGroundY,
  prefersReducedMotion,
  focusTargetRef,
  graphicsQuality = 'high',
  onActivateHellRift,
  onChallengeHellLayer,
}) => {
  const rootRef = useRef<THREE.Group | null>(null);
  const outerRingRef = useRef<THREE.Mesh | null>(null);
  const beaconRef = useRef<THREE.Mesh | null>(null);

  const riftGroundY = useMemo(() => getGroundY(HELL_RIFT_X, HELL_RIFT_Z), [getGroundY]);
  const throneGroundY = useMemo(() => getGroundY(HELL_THRONE_X, HELL_THRONE_Z), [getGroundY]);
  const displayLayer = activeLayer ?? previewLayer;

  useFrame((state) => {
    const root = rootRef.current;
    if (root) {
      const fx = focusTargetRef ? focusTargetRef.current.x : state.camera.position.x;
      const fz = focusTargetRef ? focusTargetRef.current.z : state.camera.position.z;
      const distSq = (HELL_RIFT_X - fx) ** 2 + (HELL_RIFT_Z - fz) ** 2;
      const maxDistSq = graphicsQuality === 'medium' ? HELL_CULL_MED_SQ : HELL_CULL_HIGH_SQ;
      const isVisible = distSq <= maxDistSq;
      if (root.visible !== isVisible) root.visible = isVisible;
      if (!isVisible) return;
    }
    if (prefersReducedMotion) return;
    const t = state.clock.elapsedTime;
    if (outerRingRef.current) outerRingRef.current.rotation.z = t * 0.75;
    if (beaconRef.current) {
      beaconRef.current.position.y = 3.2 + Math.sin(t * 2.1) * 0.35;
      beaconRef.current.rotation.y = t * 1.1;
    }
  });

  const handleRiftClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (isHellModeActive && activeLayer) {
      onChallengeHellLayer(activeLayer);
    } else {
      onActivateHellRift();
    }
  };

  return (
    <group>
      <group
        ref={rootRef}
        position={[HELL_RIFT_X, riftGroundY, HELL_RIFT_Z]}
        scale={8.5}
        onClick={handleRiftClick}
      >
        <mesh position={[0, 0.22, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[4.4, 5.4, 0.48, 10]} />
          <meshStandardMaterial color="#181214" roughness={0.94} metalness={0.12} flatShading />
        </mesh>
        <mesh position={[0, 0.49, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[3.1, 24]} />
          <meshStandardMaterial
            color={displayLayer.lavaColor}
            emissive={displayLayer.fireColor}
            emissiveIntensity={1.65}
            roughness={0.25}
          />
        </mesh>
        <mesh ref={outerRingRef} position={[0, 0.65, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <torusGeometry args={[3.45, 0.16, 8, 32]} />
          <meshStandardMaterial
            color={displayLayer.accentColor}
            emissive={displayLayer.lavaColor}
            emissiveIntensity={1.4}
            roughness={0.3}
          />
        </mesh>
        <mesh ref={beaconRef} position={[0, 3.2, 0]}>
          <octahedronGeometry args={[0.75, 0]} />
          <meshStandardMaterial
            color={displayLayer.fireColor}
            emissive={displayLayer.lavaColor}
            emissiveIntensity={1.5}
            roughness={0.2}
            metalness={0.35}
          />
        </mesh>
        <WorldHtml
          position={[0, 5.1, 0]}
          center
          distanceFactor={320}
          zIndexRange={[11, 0]}
          style={{ pointerEvents: 'auto' }}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (isHellModeActive && activeLayer) {
                onChallengeHellLayer(activeLayer);
              } else {
                onActivateHellRift();
              }
            }}
            dir="rtl"
            className="cursor-pointer whitespace-nowrap rounded-2xl border-2 px-3 py-1.5 text-center shadow-[0_8px_24px_rgba(0,0,0,0.85)]"
            style={{
              backgroundColor: 'rgba(20, 6, 10, 0.92)',
              borderColor: displayLayer.fireColor,
            }}
          >
            <div className="flex items-center justify-center gap-1.5 text-xs font-black text-amber-100">
              <span>
                {isHellModeActive
                  ? `شکاف طبقه ${toPersianDigits(displayLayer.layerNumber)} · نبرد با باس`
                  : 'شکاف جهنمی · ورود به ۸ طبقه دوزخ'}
              </span>
            </div>
          </button>
        </WorldHtml>
      </group>

      {isHellModeActive && activeLayer && (
        <group position={[HELL_THRONE_X, throneGroundY, HELL_THRONE_Z]} scale={7.5}>
          <mesh position={[0, 0.45, 0]} receiveShadow castShadow>
            <cylinderGeometry args={[6.2, 7.2, 0.9, 8]} />
            <meshStandardMaterial color="#140c12" roughness={0.88} metalness={0.2} flatShading />
          </mesh>
        </group>
      )}
    </group>
  );
};

// ============================================================================
// Standalone Full-Screen 3D Volcanic Hell Sanctuary + Clean Action-First RTL HUD
// ============================================================================
const StandaloneHellWorld3D: React.FC<HellWorld3DStandaloneProps> = ({
  layerNumber,
  layerName,
  maxUnlockedLayer = 1,
  onChallengeGuardian,
  onSelectLayer,
  onClose,
}) => {
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);

  const clampedLayer = Math.max(1, Math.min(8, Math.round(layerNumber)));
  const effectiveMaxUnlocked = Math.max(clampedLayer, Math.min(8, Math.round(maxUnlockedLayer)));
  const layerSpec = useMemo(() => getHellLayerByNumber(clampedLayer), [clampedLayer]);
  const resolvedTitle = layerName && layerName.trim().length > 0 ? layerName : layerSpec.name;
  const palette = useMemo(
    () => resolveLayerPalette(clampedLayer, layerSpec),
    [clampedLayer, layerSpec],
  );

  const trappedSoul = useMemo(
    () => getTrappedSoulForHellLayer(clampedLayer),
    [clampedLayer],
  );
  const [rescuedByLayer, setRescuedByLayer] = useState<Record<number, HellRescueOutcome>>({});
  const [rescueToastFa, setRescueToastFa] = useState<string | null>(null);
  const rescueToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (rescueToastTimerRef.current) {
        clearTimeout(rescueToastTimerRef.current);
      }
    };
  }, []);

  const activeRescueOutcome = rescuedByLayer[clampedLayer];
  const isCurrentSoulRescued = Boolean(activeRescueOutcome?.returnedToReincarnation);

  const canSelectPrev = Boolean(onSelectLayer && clampedLayer > 1);
  const canSelectNext = Boolean(
    onSelectLayer && clampedLayer < 8 && clampedLayer < effectiveMaxUnlocked,
  );

  const handleChallengeClick = useCallback(() => {
    onChallengeGuardian(clampedLayer);
  }, [onChallengeGuardian, clampedLayer]);

  const handleRescueTrappedSoul = useCallback(() => {
    const outcome = resolveHellSoulRescue({
      layerNumber: clampedLayer,
      isLayerCleared: clampedLayer < effectiveMaxUnlocked,
      architectWillUsed: true,
    });

    if (outcome.returnedToReincarnation) {
      setRescuedByLayer((prev) => ({
        ...prev,
        [clampedLayer]: outcome,
      }));
    }

    setRescueToastFa(outcome.messageFa);
    if (rescueToastTimerRef.current) {
      clearTimeout(rescueToastTimerRef.current);
    }
    rescueToastTimerRef.current = setTimeout(() => {
      setRescueToastFa(null);
      rescueToastTimerRef.current = null;
    }, 4500);
  }, [clampedLayer, effectiveMaxUnlocked]);

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 select-none overflow-hidden bg-[#120303] text-amber-50"
    >
      {/* Dedicated WebGL 3D Canvas Container */}
      <div className="absolute inset-0 touch-none">
        <Canvas
          shadows={!isSoftwareGl}
          dpr={isSoftwareGl ? 1 : [1, 2]}
          camera={{ position: [0, 6.4, 12.8], fov: 50, near: 0.1, far: 120 }}
          gl={{
            antialias: !isSoftwareGl,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.12,
          }}
        >
          <WebGLSceneLifecycleGuard sceneId="hell_world" />
          <VolcanicSanctuaryScene
            layerNumber={clampedLayer}
            layerSpec={layerSpec}
            palette={palette}
            isSoftwareGl={isSoftwareGl}
            onChallengeGuardian={handleChallengeClick}
          />
        </Canvas>
      </div>

      {/* Top HUD Bar: Top-Right Hell Layer Badge & Top-Left "بازگشت" Button */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 p-3 sm:p-5">
        {/* Top-Right Badge (in RTL flex start is Right) */}
        <div
          className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-orange-500/45 px-3.5 py-2 shadow-[0_10px_30px_rgba(0,0,0,0.85)]"
          style={{ backgroundColor: 'rgba(20, 6, 7, 0.92)' }}
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-orange-400/40 bg-gradient-to-br from-orange-600/35 to-red-900/50 text-orange-300">
            <Flame className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-black tracking-wide text-orange-300 sm:text-sm">
                {`طبقه ${toPersianDigits(clampedLayer)} جهنم`}
              </span>
              <span className="rounded-md border border-red-500/40 bg-red-950/80 px-1.5 py-0.5 text-[10px] font-bold text-rose-200 tabular-nums">
                {`قدرت ${toPersianDigits(layerSpec.bossPower)}`}
              </span>
            </div>
            <div className="truncate text-xs font-bold text-amber-100 sm:text-sm">
              {resolvedTitle}
            </div>
          </div>
        </div>

        {/* Top-Left Return ("بازگشت") Button */}
        <button
          type="button"
          onClick={onClose}
          className="pointer-events-auto flex cursor-pointer items-center gap-1.5 rounded-xl border border-stone-600/70 px-3.5 py-2.5 text-xs font-black text-stone-100 shadow-[0_8px_24px_rgba(0,0,0,0.85)] transition-colors hover:border-orange-400/70 hover:text-amber-200 active:scale-95 sm:text-sm"
          style={{ backgroundColor: 'rgba(22, 10, 12, 0.92)' }}
        >
          <span>بازگشت</span>
          <ArrowLeft className="h-4 w-4 text-orange-300" />
        </button>
      </div>

      {/* Compact Bottom Action Dock (Unobstructed 3D Center, No Backdrop-Filter Stall) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-center px-3 pb-4 sm:px-6 sm:pb-6">
        {rescueToastFa && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-auto mb-2 max-w-xl rounded-xl border border-emerald-400/60 bg-emerald-950/95 px-3 py-1.5 text-center text-[11px] font-bold text-emerald-100 shadow-[0_8px_24px_rgba(0,0,0,0.88)]"
          >
            {rescueToastFa}
          </div>
        )}
        <div
          className="pointer-events-auto flex w-full max-w-xl flex-col gap-2.5 rounded-2xl border border-orange-500/45 p-3 shadow-[0_14px_40px_rgba(0,0,0,0.92)]"
          style={{ backgroundColor: 'rgba(18, 6, 8, 0.94)' }}
        >
          {/* Subtle Layer Selector Row (1..8) if onSelectLayer or multiple layers unlocked */}
          {(onSelectLayer || effectiveMaxUnlocked > 1) && (
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1 overflow-x-auto py-0.5">
                {HELL_LAYERS.map((item) => {
                  const num = item.layerNumber;
                  const isCurrent = num === clampedLayer;
                  const isUnlocked = num <= effectiveMaxUnlocked;
                  return (
                    <button
                      key={`hell_layer_pill_${num}`}
                      type="button"
                      disabled={!isUnlocked || !onSelectLayer}
                      onClick={() => {
                        if (isUnlocked && onSelectLayer) {
                          onSelectLayer(num);
                        }
                      }}
                      className={`flex h-7 min-w-7 items-center justify-center rounded-lg border px-2 text-xs font-black transition-colors ${
                        isCurrent
                          ? 'border-amber-400 bg-orange-600 text-stone-950 shadow-[0_0_12px_rgba(249,115,22,0.6)]'
                          : isUnlocked
                            ? 'cursor-pointer border-orange-500/35 bg-stone-900/90 text-orange-200 hover:border-orange-400 hover:bg-stone-800'
                            : 'cursor-not-allowed border-stone-800 bg-stone-950/70 text-stone-600'
                      }`}
                      title={`طبقه ${toPersianDigits(num)}: ${item.name}`}
                    >
                      {isUnlocked ? (
                        toPersianDigits(num)
                      ) : (
                        <Lock className="h-3 w-3 text-stone-600" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Quick Prev / Next Layer Controls */}
              {onSelectLayer && (
                <div className="flex shrink-0 items-center gap-1">
                  {canSelectPrev && (
                    <button
                      type="button"
                      onClick={() => onSelectLayer(clampedLayer - 1)}
                      className="flex cursor-pointer items-center gap-0.5 rounded-lg border border-stone-700 bg-stone-900 px-2 py-1 text-[11px] font-bold text-stone-200 transition-colors hover:border-orange-400/60 hover:text-amber-200"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                      <span>قبلی</span>
                    </button>
                  )}
                  {canSelectNext && (
                    <button
                      type="button"
                      onClick={() => onSelectLayer(clampedLayer + 1)}
                      className="flex cursor-pointer items-center gap-0.5 rounded-lg border border-orange-500/50 bg-orange-950/80 px-2.5 py-1 text-[11px] font-black text-amber-200 transition-colors hover:border-amber-400 hover:bg-orange-900/80"
                    >
                      <span>طبقه بعدی</span>
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Compact 1-Row Trapped Soul Penance Pill + 1-Tap Reincarnation Rescue Bridge */}
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 transition-colors ${
              isCurrentSoulRescued
                ? 'border-emerald-500/45 bg-emerald-950/45'
                : 'border-amber-500/35 bg-stone-950/75'
            }`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-1.5 text-[10px] sm:text-[11px]">
              <span className="shrink-0 font-black text-amber-300">
                🔥 روح گرفتار این طبقه:
              </span>
              <span className="shrink-0 font-bold text-amber-100">
                {trappedSoul.nameFa}
              </span>
              <span className="shrink-0 rounded border border-rose-500/40 bg-rose-950/80 px-1.5 py-0.5 text-[10px] font-bold text-rose-200 tabular-nums">
                {`بدهی کارما ${toPersianDigits(trappedSoul.karmaDebt)}`}
              </span>
              <span
                className="min-w-0 truncate text-stone-300"
                title={trappedSoul.sinSummaryFa}
              >
                {trappedSoul.sinSummaryFa}
              </span>
            </div>

            {isCurrentSoulRescued ? (
              <span className="shrink-0 rounded-lg border border-emerald-400/60 bg-emerald-900/70 px-2 py-1 text-[10px] font-black text-emerald-100 sm:text-[11px]">
                ✓ روح آزاد شد و به چرخه تناسخ بازگشت
              </span>
            ) : (
              <button
                type="button"
                onClick={handleRescueTrappedSoul}
                className="shrink-0 cursor-pointer rounded-lg border border-amber-300/60 bg-amber-950/85 px-2.5 py-1 text-[10px] font-black text-amber-100 transition-colors hover:border-amber-300 hover:bg-amber-900/90 active:scale-95 sm:text-[11px]"
              >
                ✨ رهایی روح به پل فراموشی
              </button>
            )}
          </div>

          {/* Guardian Identity Summary + Primary "نبرد با نگهبان طبقه" Action Button */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-orange-400" />
              <div className="min-w-0">
                <div className="truncate text-xs font-black text-amber-100 sm:text-sm">
                  {layerSpec.bossName}
                </div>
                <div className="truncate text-[11px] font-semibold text-orange-300/85">
                  {`${layerSpec.bossTitle} · ${layerSpec.demonLabel}`}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleChallengeClick}
              className="flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-amber-300/70 bg-gradient-to-r from-red-600 via-orange-600 to-amber-500 px-4 py-2.5 text-xs font-black text-stone-950 shadow-[0_6px_20px_rgba(234,88,12,0.5)] transition-transform hover:scale-[1.02] active:scale-95 sm:px-5 sm:text-sm"
            >
              <Swords className="h-4 w-4 stroke-[2.5]" />
              <span>نبرد با نگهبان طبقه</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const HellWorld3D: React.FC<HellWorld3DProps> = (props) => {
  if ('layerNumber' in props) {
    return <StandaloneHellWorld3D {...props} />;
  }
  return <LegacyPlanetHellOverlay {...props} />;
};

export default HellWorld3D;
