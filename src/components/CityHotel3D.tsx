import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { WebGLSceneLifecycleGuard } from './WebGLSceneLifecycleGuard';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  ArrowRight,
  BedDouble,
  ChevronDown,
  ChevronUp,
  Coins,
  Flame,
  ScrollText,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  getHotelRestPackages,
  getHotelRareTravelers,
  getHotelDungeonRumors,
  type CityHotelState,
  type HotelRestPackage,
  type RareTravelerSpec,
  type DungeonRumorSpec,
} from '../utils/cityHotelEngine';

export interface CityHotel3DProps {
  cityName?: string;
  cityLevel: number;
  currentGameDay: number;
  gold: number;
  hotelState: CityHotelState;
  feedback?: { readonly ok: boolean; readonly messageFa: string } | null;
  battleEnergy?: number;
  maxBattleEnergy?: number;
  planetEnergy?: number;
  planetEnergyCap?: number;
  moralePct?: number;
  onRest: (pkg: HotelRestPackage) => void;
  onInteractTraveler: (traveler: RareTravelerSpec) => void;
  onUnlockRumor: (rumor: DungeonRumorSpec) => void;
  onClose: () => void;
}

type HotelZoneId = 'hearth_lounge' | 'rest_chambers' | 'travelers_corner';
type HotelTabId = 'rest' | 'travelers' | 'rumors';

interface EmberSlot {
  baseX: number;
  baseY: number;
  baseZ: number;
  driftX: number;
  driftZ: number;
  riseHeight: number;
  speed: number;
  phase: number;
  scaleBase: number;
  isHot: boolean;
}

const MAX_EMBERS = 24;
const ZONE_KEYS: readonly HotelZoneId[] = [
  'hearth_lounge',
  'rest_chambers',
  'travelers_corner',
];

const ZONE_TARGETS: Record<
  HotelZoneId,
  { x: number; y: number; z: number; tab: HotelTabId }
> = {
  hearth_lounge: { x: 0, y: 1.25, z: -2.4, tab: 'rumors' },
  rest_chambers: { x: -3.25, y: 1.35, z: -0.6, tab: 'rest' },
  travelers_corner: { x: 3.1, y: 1.25, z: 0.2, tab: 'travelers' },
};

const TAB_TO_ZONE: Record<HotelTabId, HotelZoneId> = {
  rest: 'rest_chambers',
  travelers: 'travelers_corner',
  rumors: 'hearth_lounge',
};

const TRAVELER_REWARD_ACCENT: Record<
  RareTravelerSpec['rewardType'],
  { cloak: string; glow: string; labelFa: string }
> = {
  mana_stone: { cloak: '#1e293b', glow: '#38bdf8', labelFa: 'سنگ مانا' },
  army_power: { cloak: '#3f1d1d', glow: '#f97316', labelFa: 'قدرت ارتش' },
  wisdom: { cloak: '#2e1f47', glow: '#c084fc', labelFa: 'خرد و دانش' },
};

// Module-level pre-allocated scratch objects for strictly zero-allocation useFrame
const _camTargetGoal = new THREE.Vector3(0, 1.2, -0.6);
const _emberDummy = new THREE.Object3D();
const _emberColorBright = new THREE.Color('#fde047');
const _emberColorOrange = new THREE.Color('#f97316');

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

function createInnFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Warm timber floorboards
    ctx.fillStyle = '#2b1b12';
    ctx.fillRect(0, 0, size, size);

    const plankRows = 16;
    const rowH = size / plankRows;
    for (let r = 0; r < plankRows; r += 1) {
      const y = r * rowH;
      const shade = 36 + ((r * 9) % 14);
      ctx.fillStyle = `rgb(${shade + 16}, ${shade + 2}, ${Math.max(12, shade - 10)})`;
      ctx.fillRect(0, y + 1, size, rowH - 2);

      // Subtle wood grain lines
      ctx.strokeStyle = 'rgba(20, 11, 6, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, y + rowH);
      ctx.lineTo(size, y + rowH);
      ctx.stroke();

      // Plank seams
      const seamX = ((r * 137) % 360) + 70;
      ctx.beginPath();
      ctx.moveTo(seamX, y);
      ctx.lineTo(seamX, y + rowH);
      ctx.stroke();
    }

    // Woven warm crimson & gold hearth rug in the center
    const rugX = 122;
    const rugY = 128;
    const rugW = 268;
    const rugH = 236;
    ctx.fillStyle = '#6b1c1c';
    ctx.fillRect(rugX, rugY, rugW, rugH);

    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 8;
    ctx.strokeRect(rugX + 8, rugY + 8, rugW - 16, rugH - 16);

    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(rugX + 20, rugY + 20, rugW - 40, rugH - 40);

    // Persian diamond medallion motif
    const cx = rugX + rugW * 0.5;
    const cy = rugY + rugH * 0.5;
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 52);
    ctx.lineTo(cx + 62, cy);
    ctx.lineTo(cx, cy + 52);
    ctx.lineTo(cx - 62, cy);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  return tex;
}

function createStoneHearthTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#25201c';
    ctx.fillRect(0, 0, size, size);

    const rows = 8;
    const cols = 4;
    const h = size / rows;
    const w = size / cols;
    for (let r = 0; r < rows; r += 1) {
      const offset = (r % 2) * (w * 0.5);
      for (let c = -1; c <= cols; c += 1) {
        const shade = 48 + ((r * 13 + (c + 2) * 17) % 24);
        ctx.fillStyle = `rgb(${shade + 8}, ${shade + 2}, ${shade - 4})`;
        ctx.fillRect(c * w + offset + 2, r * h + 2, w - 4, h - 4);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  return tex;
}

const HotelEnvironmentRig: React.FC = () => {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);

    const prevEnv = scene.environment;
    const prevBg = scene.background;
    const prevFog = scene.fog;

    scene.environment = envTarget.texture;
    scene.background = new THREE.Color('#140d09');
    scene.fog = new THREE.FogExp2('#140d09', 0.026);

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

interface HotelLobbySceneProps {
  activeZone: HotelZoneId;
  travelers: readonly RareTravelerSpec[];
  isSoftwareGl: boolean;
  onSelectZone: (zone: HotelZoneId) => void;
}

const HotelLobbyScene: React.FC<HotelLobbySceneProps> = ({
  activeZone,
  travelers,
  isSoftwareGl,
  onSelectZone,
}) => {
  const { gl } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const pointerDownRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const isUserInteractingRef = useRef(false);
  const cameraGlideActiveRef = useRef(false);

  const embersMeshRef = useRef<THREE.InstancedMesh>(null);
  const hearthLightRef = useRef<THREE.PointLight>(null);
  const flameCoreRef = useRef<THREE.Mesh>(null);
  const flameOuterRef = useRef<THREE.Mesh>(null);
  const deskLanternRef = useRef<THREE.Mesh>(null);
  const zoneRingRefs = useRef<Record<HotelZoneId, THREE.Mesh | null>>({
    hearth_lounge: null,
    rest_chambers: null,
    travelers_corner: null,
  });

  const activeZoneRef = useRef<HotelZoneId>(activeZone);
  activeZoneRef.current = activeZone;

  useEffect(() => {
    const target = ZONE_TARGETS[activeZone];
    if (target) {
      _camTargetGoal.set(target.x * 0.55, target.y, target.z * 0.55);
      cameraGlideActiveRef.current = true;
    }
  }, [activeZone]);

  const textures = useMemo(() => {
    const maxAniso = gl.capabilities.getMaxAnisotropy();
    return {
      floor: createInnFloorTexture(maxAniso),
      stone: createStoneHearthTexture(maxAniso),
    };
  }, [gl]);

  useEffect(() => {
    return () => {
      textures.floor.dispose();
      textures.stone.dispose();
    };
  }, [textures]);

  const sharedGeos = useMemo(() => {
    return {
      ember: new THREE.OctahedronGeometry(0.055, 0),
      zoneHalo: new THREE.RingGeometry(0.95, 1.15, 28),
      doorArch: new THREE.CylinderGeometry(0.46, 0.46, 0.16, 14, 1, false, 0, Math.PI),
      sconceBulb: new THREE.SphereGeometry(0.11, 10, 10),
    };
  }, []);

  useEffect(() => {
    return () => {
      sharedGeos.ember.dispose();
      sharedGeos.zoneHalo.dispose();
      sharedGeos.doorArch.dispose();
      sharedGeos.sconceBulb.dispose();
    };
  }, [sharedGeos]);

  // 24 deterministic warm fireplace ember slots
  const emberSlots = useMemo<EmberSlot[]>(() => {
    const slots: EmberSlot[] = [];
    for (let i = 0; i < MAX_EMBERS; i += 1) {
      const spreadX = (((i * 7) % 11) / 10 - 0.5) * 1.1;
      const spreadZ = (((i * 5) % 9) / 8 - 0.5) * 0.45;
      slots.push({
        baseX: spreadX,
        baseY: 0.45 + (i % 4) * 0.14,
        baseZ: -3.28 + spreadZ,
        driftX: 0.12 + (i % 4) * 0.04,
        driftZ: 0.08 + (i % 3) * 0.03,
        riseHeight: 1.55 + (i % 5) * 0.32,
        speed: 0.34 + (i % 6) * 0.08,
        phase: (i / MAX_EMBERS) * Math.PI * 2,
        scaleBase: 0.65 + (i % 4) * 0.2,
        isHot: i % 2 === 0,
      });
    }
    return slots;
  }, []);

  useEffect(() => {
    const mesh = embersMeshRef.current;
    if (!mesh) return;
    for (let i = 0; i < MAX_EMBERS; i += 1) {
      const slot = emberSlots[i];
      _emberDummy.position.set(slot.baseX, slot.baseY, slot.baseZ);
      _emberDummy.scale.setScalar(slot.scaleBase);
      _emberDummy.updateMatrix();
      mesh.setMatrixAt(i, _emberDummy.matrix);
      mesh.setColorAt(i, slot.isHot ? _emberColorBright : _emberColorOrange);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [emberSlots]);

  // Strictly zero-allocation animation loop
  useFrame((state, rawDelta) => {
    const dt = rawDelta < 0.05 ? rawDelta : 0.05;
    const t = state.clock.elapsedTime;

    // 1. Damped camera focus glide toward tapped zone
    const controls = controlsRef.current;
    if (controls && cameraGlideActiveRef.current && !isUserInteractingRef.current) {
      controls.target.x = THREE.MathUtils.damp(controls.target.x, _camTargetGoal.x, 5.5, dt);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, _camTargetGoal.y, 5.5, dt);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, _camTargetGoal.z, 5.5, dt);
      const dx = controls.target.x - _camTargetGoal.x;
      const dy = controls.target.y - _camTargetGoal.y;
      const dz = controls.target.z - _camTargetGoal.z;
      if (dx * dx + dy * dy + dz * dz < 0.0004) {
        controls.target.copy(_camTargetGoal);
        cameraGlideActiveRef.current = false;
      }
      controls.update();
    }

    // 2. Single InstancedMesh rising warm fireplace embers (24 max)
    const embers = embersMeshRef.current;
    if (embers) {
      for (let i = 0; i < MAX_EMBERS; i += 1) {
        const slot = emberSlots[i];
        const cycle = (t * slot.speed + slot.phase * 0.25) % 1;
        const ex = slot.baseX + Math.sin(t * 1.9 + slot.phase) * slot.driftX;
        const ey = slot.baseY + cycle * slot.riseHeight;
        const ez = slot.baseZ + Math.cos(t * 1.5 + slot.phase) * slot.driftZ + cycle * 0.22;
        const fade = Math.sin(cycle * Math.PI);
        const s = slot.scaleBase * (0.35 + fade * 0.85);

        _emberDummy.position.set(ex, ey, ez);
        _emberDummy.rotation.set(t * 0.8, slot.phase + t, 0);
        _emberDummy.scale.setScalar(s);
        _emberDummy.updateMatrix();
        embers.setMatrixAt(i, _emberDummy.matrix);
      }
      embers.instanceMatrix.needsUpdate = true;
    }

    // 3. Fireplace flame flicker and warm hearth glow
    const flicker = 1 + Math.sin(t * 8.5) * 0.08 + Math.cos(t * 13.7) * 0.05;
    if (hearthLightRef.current) {
      hearthLightRef.current.intensity = 15.5 * flicker;
    }
    if (flameCoreRef.current) {
      flameCoreRef.current.scale.set(0.95 + Math.sin(t * 7.2) * 0.08, flicker * 1.06, 0.95);
    }
    if (flameOuterRef.current) {
      flameOuterRef.current.scale.set(1.0 + Math.cos(t * 6.4) * 0.07, 0.96 + Math.sin(t * 9.8) * 0.12, 1.0);
    }
    if (deskLanternRef.current) {
      deskLanternRef.current.position.y = 1.44 + Math.sin(t * 2.4) * 0.035;
      deskLanternRef.current.rotation.y = t * 0.9;
    }

    // 4. Interactive zone ground halos
    const currentZone = activeZoneRef.current;
    for (let i = 0; i < ZONE_KEYS.length; i += 1) {
      const zoneId = ZONE_KEYS[i];
      const ring = zoneRingRefs.current[zoneId];
      if (!ring) continue;
      const isSelected = zoneId === currentZone;
      const goalScale = isSelected ? 1.04 + Math.sin(t * 3.0) * 0.04 : 0.68;
      const nextScale = THREE.MathUtils.damp(ring.scale.x, goalScale, 8.0, dt);
      ring.scale.set(nextScale, nextScale, 1);
      ring.rotation.z = t * 0.4;
    }
  });

  const handlePointerDown = useCallback((e: ThreeEvent<PointerEvent>) => {
    pointerDownRef.current.x = e.clientX;
    pointerDownRef.current.y = e.clientY;
  }, []);

  const handleZoneTap = useCallback(
    (zone: HotelZoneId, e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      const dx = e.clientX - pointerDownRef.current.x;
      const dy = e.clientY - pointerDownRef.current.y;
      if (dx * dx + dy * dy > 100) return;
      onSelectZone(zone);
    },
    [onSelectZone]
  );

  return (
    <>
      <HotelEnvironmentRig />

      <OrbitControls
        ref={controlsRef}
        makeDefault
        target={[0, 1.2, -0.6]}
        enableDamping={!isSoftwareGl}
        dampingFactor={0.06}
        enablePan
        screenSpacePanning={false}
        panSpeed={0.62}
        rotateSpeed={0.7}
        enableZoom
        minDistance={4.2}
        maxDistance={13.0}
        minPolarAngle={0.32}
        maxPolarAngle={Math.PI * 0.46}
        onStart={() => {
          isUserInteractingRef.current = true;
          cameraGlideActiveRef.current = false;
        }}
        onEnd={() => {
          isUserInteractingRef.current = false;
        }}
      />

      {/* Warm Cozy Inn Lighting Rig */}
      <hemisphereLight args={['#fde68a', '#1b110b', 0.68]} />
      <directionalLight
        position={[5.5, 10.5, 7.5]}
        intensity={1.08}
        color="#fed7aa"
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-8.5}
        shadow-camera-right={8.5}
        shadow-camera-top={8.5}
        shadow-camera-bottom={-8.5}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[-6.5, 5.5, -4.5]} intensity={0.35} color="#93c5fd" />
      <pointLight
        ref={hearthLightRef}
        position={[0, 1.6, -2.55]}
        color="#fb923c"
        intensity={15.5}
        distance={14}
        decay={1.7}
      />
      <pointLight position={[3.0, 2.6, 0.3]} color="#fbbf24" intensity={6.5} distance={9} decay={1.8} />

      {/* 24 Warm Flickering Fireplace Ember Motes (Single InstancedMesh) */}
      <instancedMesh
        ref={embersMeshRef}
        args={[sharedGeos.ember, undefined, MAX_EMBERS]}
        frustumCulled={false}
      >
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.92}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </instancedMesh>

      {/* Inn Lobby Foundation, Timber Floor & Perimeter Stone-and-Wood Architecture */}
      <group>
        {/* Stepped stone plinth foundation */}
        <mesh position={[0, -0.26, -0.35]} receiveShadow={!isSoftwareGl}>
          <cylinderGeometry args={[7.15, 7.65, 0.42, 32]} />
          <meshStandardMaterial color="#19120e" roughness={0.92} metalness={0.12} />
        </mesh>

        {/* Main warm wood plank & woven rug lobby floor */}
        <mesh position={[0, -0.02, -0.35]} receiveShadow={!isSoftwareGl}>
          <cylinderGeometry args={[6.75, 6.95, 0.08, 36]} />
          <meshStandardMaterial map={textures.floor} roughness={0.78} metalness={0.1} />
        </mesh>

        {/* North stone-and-timber hearth back wall */}
        <mesh position={[0, 2.2, -4.0]} receiveShadow={!isSoftwareGl} castShadow={!isSoftwareGl}>
          <boxGeometry args={[8.6, 4.4, 0.4]} />
          <meshStandardMaterial map={textures.stone} color="#8a796b" roughness={0.88} metalness={0.12} />
        </mesh>

        {/* Overhead heavy oak beam */}
        <mesh position={[0, 4.28, -3.85]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[9.0, 0.34, 0.58]} />
          <meshStandardMaterial color="#3c2213" roughness={0.76} metalness={0.14} />
        </mesh>

        {/* Corner oak support posts with iron bands */}
        {[-4.05, 4.05].map((px, idx) => (
          <group key={`lobby_post_${idx}`} position={[px, 0, -3.72]}>
            <mesh position={[0, 0.24, 0]}>
              <boxGeometry args={[0.66, 0.48, 0.66]} />
              <meshStandardMaterial color="#2b231d" roughness={0.88} metalness={0.18} />
            </mesh>
            <mesh position={[0, 2.25, 0]} castShadow={!isSoftwareGl}>
              <boxGeometry args={[0.46, 4.0, 0.46]} />
              <meshStandardMaterial color="#462816" roughness={0.74} metalness={0.14} />
            </mesh>
          </group>
        ))}
      </group>

      {/* ZONE 1: شومینه و لابی (Hearth & Lounge) — Center North & Fireside Tables */}
      <group
        position={[0, 0, -3.25]}
        onPointerDown={handlePointerDown}
        onClick={(e) => handleZoneTap('hearth_lounge', e)}
      >
        <mesh
          ref={(el) => {
            zoneRingRefs.current.hearth_lounge = el;
          }}
          geometry={sharedGeos.zoneHalo}
          position={[0, 0.03, 1.45]}
          rotation={[-Math.PI * 0.5, 0, 0]}
        >
          <meshBasicMaterial
            color={activeZone === 'hearth_lounge' ? '#fb923c' : '#d97706'}
            transparent
            opacity={activeZone === 'hearth_lounge' ? 0.9 : 0.34}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        {/* Composite Stone Fireplace Hearth */}
        <group position={[0, 0, 0]}>
          {/* Raised stone hearth apron */}
          <mesh position={[0, 0.14, 0.25]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
            <boxGeometry args={[2.95, 0.28, 1.25]} />
            <meshStandardMaterial map={textures.stone} color="#7a6d62" roughness={0.9} metalness={0.12} />
          </mesh>
          {/* Left & Right stone fireplace jambs */}
          <mesh position={[-1.02, 1.05, -0.05]} castShadow={!isSoftwareGl}>
            <boxGeometry args={[0.66, 1.65, 0.95]} />
            <meshStandardMaterial map={textures.stone} color="#827366" roughness={0.88} metalness={0.14} />
          </mesh>
          <mesh position={[1.02, 1.05, -0.05]} castShadow={!isSoftwareGl}>
            <boxGeometry args={[0.66, 1.65, 0.95]} />
            <meshStandardMaterial map={textures.stone} color="#827366" roughness={0.88} metalness={0.14} />
          </mesh>
          {/* Chimney hood tapering upward */}
          <mesh position={[0, 2.95, -0.15]} castShadow={!isSoftwareGl}>
            <boxGeometry args={[2.35, 2.35, 0.82]} />
            <meshStandardMaterial map={textures.stone} color="#76685c" roughness={0.9} metalness={0.12} />
          </mesh>
          {/* Dark recessed firebox backing */}
          <mesh position={[0, 0.96, -0.35]}>
            <boxGeometry args={[1.45, 1.45, 0.18]} />
            <meshStandardMaterial color="#140c08" roughness={0.95} />
          </mesh>
          {/* Heavy carved oak mantelpiece */}
          <mesh position={[0, 1.92, 0.1]} castShadow={!isSoftwareGl}>
            <boxGeometry args={[2.88, 0.24, 1.15]} />
            <meshStandardMaterial color="#4a2815" roughness={0.68} metalness={0.18} />
          </mesh>
          {/* Charred firewood logs */}
          <mesh position={[0, 0.38, -0.04]} rotation={[0, 0.22, Math.PI * 0.5]}>
            <cylinderGeometry args={[0.1, 0.11, 1.08, 8]} />
            <meshStandardMaterial color="#2a170c" roughness={0.92} />
          </mesh>
          <mesh position={[0, 0.42, 0.06]} rotation={[0, -0.28, Math.PI * 0.5]}>
            <cylinderGeometry args={[0.09, 0.1, 0.98, 8]} />
            <meshStandardMaterial color="#361c0f" roughness={0.9} />
          </mesh>
          {/* Glowing ember coal bed */}
          <mesh position={[0, 0.31, 0.02]}>
            <boxGeometry args={[1.18, 0.09, 0.46]} />
            <meshStandardMaterial
              color="#fb923c"
              emissive="#ea580c"
              emissiveIntensity={2.0}
              roughness={0.4}
            />
          </mesh>
          {/* Flickering layered hearth flames */}
          <mesh ref={flameOuterRef} position={[0, 0.72, 0.0]}>
            <coneGeometry args={[0.38, 0.76, 7]} />
            <meshStandardMaterial
              color="#f97316"
              emissive="#ea580c"
              emissiveIntensity={2.3}
              roughness={0.2}
              transparent
              opacity={0.92}
            />
          </mesh>
          <mesh ref={flameCoreRef} position={[0, 0.66, 0.04]}>
            <coneGeometry args={[0.2, 0.52, 6]} />
            <meshStandardMaterial
              color="#fef08a"
              emissive="#facc15"
              emissiveIntensity={2.8}
              roughness={0.15}
            />
          </mesh>
        </group>

        {/* Two Cozy Wooden Lounge Tables & Stools by the Hearth */}
        {[-1.35, 1.35].map((tx, idx) => (
          <group key={`lounge_table_${idx}`} position={[tx, 0, 2.35]}>
            {/* Pedestal table base & column */}
            <mesh position={[0, 0.06, 0]}>
              <cylinderGeometry args={[0.34, 0.4, 0.12, 10]} />
              <meshStandardMaterial color="#381f11" roughness={0.82} />
            </mesh>
            <mesh position={[0, 0.42, 0]} castShadow={!isSoftwareGl}>
              <cylinderGeometry args={[0.1, 0.14, 0.68, 10]} />
              <meshStandardMaterial color="#452715" roughness={0.78} />
            </mesh>
            {/* Round oak tabletop */}
            <mesh position={[0, 0.78, 0]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
              <cylinderGeometry args={[0.72, 0.72, 0.09, 16]} />
              <meshStandardMaterial color="#5c351d" roughness={0.56} metalness={0.14} />
            </mesh>
            {/* Glowing brass candle cup on table */}
            <mesh position={[0, 0.89, 0]}>
              <cylinderGeometry args={[0.055, 0.075, 0.14, 8]} />
              <meshStandardMaterial color="#d97706" roughness={0.3} metalness={0.82} />
            </mesh>
            <mesh position={[0, 1.0, 0]}>
              <sphereGeometry args={[0.06, 8, 8]} />
              <meshStandardMaterial
                color="#fef08a"
                emissive="#f59e0b"
                emissiveIntensity={2.4}
                roughness={0.15}
              />
            </mesh>
            {/* Wooden tankard mug */}
            <mesh position={[0.28, 0.9, 0.18]}>
              <cylinderGeometry args={[0.065, 0.075, 0.16, 8]} />
              <meshStandardMaterial color="#92400e" roughness={0.55} metalness={0.35} />
            </mesh>
            {/* Two wooden lounge stools flanking table */}
            {[-0.86, 0.86].map((sx, sIdx) => (
              <group key={`stool_${idx}_${sIdx}`} position={[sx, 0, 0.15]}>
                <mesh position={[0, 0.24, 0]} castShadow={!isSoftwareGl}>
                  <cylinderGeometry args={[0.16, 0.22, 0.46, 8]} />
                  <meshStandardMaterial color="#3c2213" roughness={0.82} />
                </mesh>
                <mesh position={[0, 0.49, 0]}>
                  <cylinderGeometry args={[0.25, 0.24, 0.07, 12]} />
                  <meshStandardMaterial color="#6b3d22" roughness={0.62} />
                </mesh>
              </group>
            ))}
          </group>
        ))}
      </group>

      {/* ZONE 2: راهروی اتاق‌های استراحت (Rest Chambers) — Left Wing */}
      <group
        position={[-3.45, 0, -0.55]}
        rotation={[0, 0.52, 0]}
        onPointerDown={handlePointerDown}
        onClick={(e) => handleZoneTap('rest_chambers', e)}
      >
        <mesh
          ref={(el) => {
            zoneRingRefs.current.rest_chambers = el;
          }}
          geometry={sharedGeos.zoneHalo}
          position={[0, 0.03, 0.95]}
          rotation={[-Math.PI * 0.5, 0, 0]}
        >
          <meshBasicMaterial
            color={activeZone === 'rest_chambers' ? '#fde047' : '#ca8a04'}
            transparent
            opacity={activeZone === 'rest_chambers' ? 0.9 : 0.34}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        {/* Corridor timber-and-plaster backing wall */}
        <mesh position={[0, 1.78, -0.22]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
          <boxGeometry args={[4.4, 3.55, 0.34]} />
          <meshStandardMaterial color="#352419" roughness={0.86} metalness={0.12} />
        </mesh>
        {/* Top timber corridor cornice */}
        <mesh position={[0, 3.6, -0.12]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[4.68, 0.24, 0.56]} />
          <meshStandardMaterial color="#4a2a17" roughness={0.72} metalness={0.16} />
        </mesh>

        {/* 3 Arched Wooden Guest-Room Doors (Common, Warm Suite, Royal Chamber) */}
        {[
          { x: -1.35, wood: '#57331d', trim: '#78350f', accent: '#cbd5e1' },
          { x: 0, wood: '#6b361c', trim: '#b45309', accent: '#fbbf24' },
          { x: 1.35, wood: '#5b1f1f', trim: '#eab308', accent: '#fde047' },
        ].map((door, dIdx) => (
          <group key={`guest_door_${dIdx}`} position={[door.x, 0, 0]}>
            {/* Door frame jambs */}
            <mesh position={[0, 1.05, -0.02]} castShadow={!isSoftwareGl}>
              <boxGeometry args={[1.06, 2.1, 0.16]} />
              <meshStandardMaterial color={door.trim} roughness={0.62} metalness={0.35} />
            </mesh>
            {/* Main wooden door leaf */}
            <mesh position={[0, 0.96, 0.04]} castShadow={!isSoftwareGl}>
              <boxGeometry args={[0.88, 1.92, 0.12]} />
              <meshStandardMaterial color={door.wood} roughness={0.68} metalness={0.14} />
            </mesh>
            {/* Arched crown above door */}
            <mesh
              geometry={sharedGeos.doorArch}
              position={[0, 1.92, 0.04]}
              rotation={[0, 0, Math.PI * 0.5]}
              castShadow={!isSoftwareGl}
            >
              <meshStandardMaterial color={door.trim} roughness={0.52} metalness={0.42} />
            </mesh>
            {/* Brass doorknob */}
            <mesh position={[0.28, 0.98, 0.14]}>
              <sphereGeometry args={[0.055, 8, 8]} />
              <meshStandardMaterial color={door.accent} roughness={0.25} metalness={0.86} />
            </mesh>
            {/* Small glowing room crest plaque */}
            <mesh position={[0, 1.62, 0.12]}>
              <octahedronGeometry args={[0.08, 0]} />
              <meshStandardMaterial
                color={door.accent}
                emissive={door.trim}
                emissiveIntensity={activeZone === 'rest_chambers' ? 1.7 : 0.85}
                roughness={0.22}
                metalness={0.65}
              />
            </mesh>
          </group>
        ))}

        {/* Warm Wall Lantern Sconces Mounted Between Doors */}
        {[-0.68, 0.68].map((lx, lIdx) => (
          <group key={`door_sconce_${lIdx}`} position={[lx, 2.25, 0.06]}>
            <mesh position={[0, -0.08, 0.04]}>
              <boxGeometry args={[0.1, 0.24, 0.14]} />
              <meshStandardMaterial color="#44403c" roughness={0.45} metalness={0.78} />
            </mesh>
            <mesh geometry={sharedGeos.sconceBulb} position={[0, 0.1, 0.12]}>
              <meshStandardMaterial
                color="#fef08a"
                emissive="#f59e0b"
                emissiveIntensity={2.35}
                roughness={0.18}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* ZONE 3: میز مهمان‌دار و مسافران نادر (Innkeeper & Travelers Corner) — Right Wing */}
      <group
        position={[3.25, 0, 0.15]}
        rotation={[0, -0.48, 0]}
        onPointerDown={handlePointerDown}
        onClick={(e) => handleZoneTap('travelers_corner', e)}
      >
        <mesh
          ref={(el) => {
            zoneRingRefs.current.travelers_corner = el;
          }}
          geometry={sharedGeos.zoneHalo}
          position={[0, 0.03, 0.55]}
          rotation={[-Math.PI * 0.5, 0, 0]}
        >
          <meshBasicMaterial
            color={activeZone === 'travelers_corner' ? '#38bdf8' : '#0284c7'}
            transparent
            opacity={activeZone === 'travelers_corner' ? 0.9 : 0.34}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        {/* Heavy Oak Reception Counter */}
        <group position={[0, 0, -0.55]}>
          <mesh position={[0, 0.52, 0]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
            <boxGeometry args={[2.55, 1.04, 0.78]} />
            <meshStandardMaterial color="#3f2414" roughness={0.76} metalness={0.14} />
          </mesh>
          {/* Polished timber counter slab */}
          <mesh position={[0, 1.08, 0]} castShadow={!isSoftwareGl}>
            <boxGeometry args={[2.72, 0.12, 0.92]} />
            <meshStandardMaterial color="#5c351d" roughness={0.5} metalness={0.22} />
          </mesh>
          {/* Guest register ledger book */}
          <mesh position={[-0.42, 1.17, 0.08]} rotation={[0, 0.14, 0]}>
            <boxGeometry args={[0.5, 0.06, 0.36]} />
            <meshStandardMaterial color="#fef3c7" roughness={0.72} />
          </mesh>
          {/* Brass reception bell */}
          <mesh position={[0.22, 1.18, 0.14]}>
            <sphereGeometry args={[0.07, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
            <meshStandardMaterial color="#fbbf24" roughness={0.22} metalness={0.88} />
          </mesh>
          {/* Floating warm reception lantern crystal */}
          <mesh position={[0.88, 1.24, 0.04]}>
            <cylinderGeometry args={[0.1, 0.14, 0.18, 8]} />
            <meshStandardMaterial color="#b45309" roughness={0.34} metalness={0.8} />
          </mesh>
          <mesh ref={deskLanternRef} position={[0.88, 1.44, 0.04]}>
            <octahedronGeometry args={[0.13, 0]} />
            <meshStandardMaterial
              color="#fef08a"
              emissive="#f59e0b"
              emissiveIntensity={2.3}
              roughness={0.16}
            />
          </mesh>

          {/* Innkeeper Silhouette Behind Counter */}
          <group position={[0, 0, -0.68]}>
            <mesh position={[0, 0.7, 0]} castShadow={!isSoftwareGl}>
              <cylinderGeometry args={[0.25, 0.38, 1.4, 10]} />
              <meshStandardMaterial color="#451a03" roughness={0.82} />
            </mesh>
            <mesh position={[0, 1.38, 0]} castShadow={!isSoftwareGl}>
              <cylinderGeometry args={[0.36, 0.3, 0.32, 10]} />
              <meshStandardMaterial color="#b45309" roughness={0.55} metalness={0.3} />
            </mesh>
            <mesh position={[0, 1.72, 0]} castShadow={!isSoftwareGl}>
              <sphereGeometry args={[0.2, 10, 10]} />
              <meshStandardMaterial color="#d6b49c" roughness={0.68} />
            </mesh>
          </group>
        </group>

        {/* 3 Stylized Cloaked Rare Traveler Silhouettes Seated Nearby */}
        <group position={[0, 0, 1.12]}>
          {travelers.slice(0, 3).map((traveler, tIdx) => {
            const xOff = (tIdx - 1) * 0.96;
            const accent = TRAVELER_REWARD_ACCENT[traveler.rewardType];
            return (
              <group key={traveler.id} position={[xOff, 0, (tIdx === 1 ? 0.25 : 0)]}>
                {/* Wooden seat bench */}
                <mesh position={[0, 0.24, 0]} castShadow={!isSoftwareGl}>
                  <cylinderGeometry args={[0.26, 0.24, 0.48, 10]} />
                  <meshStandardMaterial color="#3c2213" roughness={0.84} />
                </mesh>
                {/* Cloaked traveler lower robe */}
                <mesh position={[0, 0.68, 0]} castShadow={!isSoftwareGl}>
                  <cylinderGeometry args={[0.18, 0.32, 0.88, 10]} />
                  <meshStandardMaterial color={accent.cloak} roughness={0.82} metalness={0.16} />
                </mesh>
                {/* Shoulder cloak mantle */}
                <mesh position={[0, 1.15, 0]} castShadow={!isSoftwareGl}>
                  <coneGeometry args={[0.31, 0.42, 10]} />
                  <meshStandardMaterial color={accent.cloak} roughness={0.76} metalness={0.22} />
                </mesh>
                {/* Hooded traveler head */}
                <mesh position={[0, 1.44, 0]} castShadow={!isSoftwareGl}>
                  <sphereGeometry args={[0.17, 10, 10]} />
                  <meshStandardMaterial color="#1f2430" roughness={0.75} />
                </mesh>
                {/* Floating traveler emblem gem */}
                <mesh position={[0, 1.82, 0]}>
                  <octahedronGeometry args={[0.095, 0]} />
                  <meshStandardMaterial
                    color={accent.glow}
                    emissive={accent.glow}
                    emissiveIntensity={1.9}
                    roughness={0.18}
                  />
                </mesh>
              </group>
            );
          })}
        </group>
      </group>
    </>
  );
};

export const CityHotel3D: React.FC<CityHotel3DProps> = ({
  cityName,
  cityLevel,
  currentGameDay,
  gold,
  hotelState,
  feedback = null,
  battleEnergy,
  maxBattleEnergy,
  planetEnergy,
  planetEnergyCap,
  moralePct,
  onRest,
  onInteractTraveler,
  onUnlockRumor,
  onClose,
}) => {
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);

  const [activeTab, setActiveTab] = useState<HotelTabId>('rest');
  const [activeZone, setActiveZone] = useState<HotelZoneId>('rest_chambers');
  const [isDrawerCollapsed, setIsDrawerCollapsed] = useState<boolean>(false);

  const safeGold = Number.isFinite(gold) ? Math.max(0, Math.floor(gold)) : 0;
  const safeDay = Number.isFinite(currentGameDay) ? Math.max(1, Math.floor(currentGameDay)) : 1;

  const restPackages = useMemo(() => getHotelRestPackages(cityLevel), [cityLevel]);
  const rareTravelers = useMemo(
    () => getHotelRareTravelers(cityLevel, currentGameDay),
    [cityLevel, currentGameDay]
  );
  const dungeonRumors = useMemo(
    () => getHotelDungeonRumors(cityLevel, currentGameDay),
    [cityLevel, currentGameDay]
  );

  const discoveredRumorIds = useMemo(
    () =>
      new Set(
        Array.isArray(hotelState?.discoveredRumorIds) ? hotelState.discoveredRumorIds : []
      ),
    [hotelState?.discoveredRumorIds]
  );

  const greetedTravelerIds = useMemo(
    () =>
      new Set(
        Array.isArray(hotelState?.greetedTravelerIds) ? hotelState.greetedTravelerIds : []
      ),
    [hotelState?.greetedTravelerIds]
  );

  const discoveredCount = discoveredRumorIds.size;
  const restedToday =
    Number.isFinite(hotelState?.lastRestGameDay) && hotelState.lastRestGameDay === safeDay;

  const handleSelectZoneIn3D = useCallback((zone: HotelZoneId) => {
    setActiveZone(zone);
    setActiveTab(ZONE_TARGETS[zone].tab);
    setIsDrawerCollapsed(false);
  }, []);

  const handleSelectTab = useCallback((tab: HotelTabId) => {
    setActiveTab(tab);
    setActiveZone(TAB_TO_ZONE[tab]);
    setIsDrawerCollapsed(false);
  }, []);

  return (
    <div
      dir="rtl"
      className="relative w-full h-full min-h-[480px] bg-[#140d09] text-amber-50 overflow-hidden select-none font-sans"
    >
      {/* Dedicated WebGL Canvas Container */}
      <div className="absolute inset-0">
        <Canvas
          shadows={!isSoftwareGl}
          dpr={isSoftwareGl ? 1 : [1, 2]}
          camera={{ position: [0, 5.1, 7.6], fov: 46, near: 0.2, far: 80 }}
          gl={{
            antialias: !isSoftwareGl,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.12,
          }}
        >
          <WebGLSceneLifecycleGuard sceneId="city_hotel" />
          <HotelLobbyScene
            activeZone={activeZone}
            travelers={rareTravelers}
            isSoftwareGl={isSoftwareGl}
            onSelectZone={handleSelectZoneIn3D}
          />
        </Canvas>
      </div>

      {/* Top RTL Mobile HUD Bar */}
      <div className="pointer-events-none absolute top-0 inset-x-0 z-10 flex items-start justify-between p-2.5 sm:p-4 gap-2">
        {/* Top-Right Badge «هتل و مهمان‌خانه» + city name + discovered rumors count */}
        <div className="pointer-events-auto flex items-center gap-2 rounded-2xl bg-[#1c130d]/95 border border-amber-500/35 px-3 py-2 shadow-xl max-w-[70%]">
          <Flame className="w-4 h-4 text-amber-400 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-bold text-amber-200 truncate">
              هتل و مهمان‌خانه{cityName ? ` — ${cityName}` : ''}
            </h2>
            <div className="flex items-center gap-2 text-[11px] text-amber-100/80 tabular-nums whitespace-nowrap">
              <span>طلا: {safeGold.toLocaleString('fa-IR')}</span>
              <span aria-hidden="true">·</span>
              <span>شایعات کشف‌شده: {discoveredCount.toLocaleString('fa-IR')}</span>
            </div>
          </div>
        </div>

        {/* Top-Left «بازگشت» Button */}
        <button
          type="button"
          onClick={onClose}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-xl bg-[#1c130d]/95 hover:bg-[#2a1d14] active:scale-95 border border-amber-500/40 px-3 py-2 text-xs sm:text-sm font-semibold text-amber-100 shadow-lg transition cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>بازگشت</span>
          <ArrowRight className="w-4 h-4 text-amber-400 rotate-180" />
        </button>
      </div>

      {/* Compact Collapsible Bottom Drawer with 3 Tabs */}
      <div className="pointer-events-none absolute bottom-0 inset-x-0 z-10 flex flex-col items-center px-2.5 pb-2.5 sm:px-4 sm:pb-4">
        <div className="pointer-events-auto w-full max-w-3xl rounded-2xl bg-[#19110c]/95 border border-amber-500/35 shadow-2xl overflow-hidden">
          {/* Tab Bar + 3D Collapse Toggle */}
          <div className="flex items-center justify-between gap-1.5 border-b border-amber-500/20 px-2.5 py-2 bg-[#231710]">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() => handleSelectTab('rest')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 sm:px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'rest'
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'bg-[#2e1f16] text-amber-100/85 hover:bg-[#3a281d]'
                }`}
              >
                <BedDouble className="w-3.5 h-3.5" />
                <span>استراحت قهرمانان</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectTab('travelers')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 sm:px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'travelers'
                    ? 'bg-sky-400 text-slate-950 shadow-sm'
                    : 'bg-[#2e1f16] text-amber-100/85 hover:bg-[#3a281d]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>مسافران نادر</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectTab('rumors')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 sm:px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'rumors'
                    ? 'bg-orange-400 text-slate-950 shadow-sm'
                    : 'bg-[#2e1f16] text-amber-100/85 hover:bg-[#3a281d]'
                }`}
              >
                <ScrollText className="w-3.5 h-3.5" />
                <span>شایعات دانجن</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsDrawerCollapsed((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#2e1f16] hover:bg-[#3c2a1f] px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 transition cursor-pointer whitespace-nowrap shrink-0"
              title={isDrawerCollapsed ? 'نمایش پنل' : 'مشاهده لابی سه‌بعدی'}
            >
              <span>{isDrawerCollapsed ? 'نمایش' : 'نمای ۳بعدی'}</span>
              {isDrawerCollapsed ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* Active Tab Content */}
          {!isDrawerCollapsed && (
            <div className="p-2.5 sm:p-3 max-h-[38vh] overflow-y-auto space-y-2">
              {feedback && (
                <div
                  role={feedback.ok ? 'status' : 'alert'}
                  data-testid="city-hotel-3d-feedback"
                  className={`rounded-xl border px-3 py-2 text-xs font-extrabold leading-relaxed ${
                    feedback.ok
                      ? 'border-emerald-400/50 bg-emerald-950/75 text-emerald-100'
                      : 'border-amber-400/55 bg-amber-950/75 text-amber-100'
                  }`}
                >
                  {feedback.messageFa}
                </div>
              )}

              {/* TAB 1: استراحت قهرمانان */}
              {activeTab === 'rest' && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-amber-100/85 tabular-nums">
                    {restedToday ? (
                      <span className="text-emerald-300/95">
                        امروز استراحت کرده‌اید؛ در صورت نیاز می‌توانید دوباره اتاق بگیرید.
                      </span>
                    ) : (
                      <span>برای بازیابی انرژی و روحیه، یک بسته اقامت انتخاب کنید.</span>
                    )}
                    <div className="flex flex-wrap items-center gap-2 text-amber-200/90">
                      {Number.isFinite(battleEnergy) && Number.isFinite(maxBattleEnergy) && (
                        <span>
                          نبرد: {Math.max(0, Math.floor(battleEnergy!)).toLocaleString('fa-IR')}/
                          {Math.max(0, Math.floor(maxBattleEnergy!)).toLocaleString('fa-IR')}
                        </span>
                      )}
                      {Number.isFinite(planetEnergy) && Number.isFinite(planetEnergyCap) && (
                        <span>
                          انرژی: {Math.max(0, Math.floor(planetEnergy!)).toLocaleString('fa-IR')}/
                          {Math.max(0, Math.floor(planetEnergyCap!)).toLocaleString('fa-IR')}
                        </span>
                      )}
                      {Number.isFinite(moralePct) && (
                        <span>
                          روحیه: {Math.max(0, Math.min(100, Math.round(moralePct!))).toLocaleString('fa-IR')}٪
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {restPackages.map((pkg) => {
                      const canAfford = safeGold >= pkg.goldCost;
                      return (
                        <div
                          key={pkg.id}
                          className="flex flex-col justify-between gap-2 rounded-xl bg-[#251912] border border-amber-500/25 p-2.5"
                        >
                          <div>
                            <h3 className="text-xs sm:text-sm font-bold text-amber-200">
                              {pkg.titleFa}
                            </h3>
                            <p className="text-[11px] text-amber-100/80 mt-0.5 tabular-nums">
                              {pkg.shortEffectFa}
                            </p>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-amber-500/15">
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 tabular-nums">
                              <Coins className="w-3.5 h-3.5 shrink-0" />
                              {pkg.goldCost.toLocaleString('fa-IR')} طلا
                            </span>
                            <button
                              type="button"
                              aria-disabled={!canAfford}
                              onClick={() => onRest(pkg)}
                              className={`min-h-[44px] rounded-lg px-3 py-1.5 text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                                canAfford
                                  ? 'bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950'
                                  : 'bg-stone-800 hover:bg-stone-700 text-stone-300 border border-stone-600'
                              }`}
                            >
                              اقامت ({pkg.goldCost.toLocaleString('fa-IR')} طلا)
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 2: مسافران نادر */}
              {activeTab === 'travelers' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {rareTravelers.map((traveler) => {
                    const isGreeted = greetedTravelerIds.has(traveler.id);
                    const canAfford = safeGold >= traveler.goldCost && !isGreeted;
                    const accent = TRAVELER_REWARD_ACCENT[traveler.rewardType];

                    return (
                      <div
                        key={traveler.id}
                        className="flex flex-col justify-between gap-2 rounded-xl bg-[#251912] border border-sky-400/25 p-2.5"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1.5">
                            <h3 className="text-xs sm:text-sm font-bold text-amber-100 truncate">
                              {traveler.nameFa}
                            </h3>
                            <span className="text-[10px] text-sky-300 shrink-0">
                              {accent.labelFa}
                            </span>
                          </div>
                          <p className="text-[11px] text-amber-100/70 mt-0.5 truncate">
                            {traveler.titleFa}
                          </p>
                          <p className="text-[11px] text-emerald-300 font-semibold mt-1 tabular-nums">
                            {traveler.giftDescFa}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-amber-500/15">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 tabular-nums">
                            <Coins className="w-3.5 h-3.5 shrink-0" />
                            {traveler.goldCost.toLocaleString('fa-IR')} طلا
                          </span>
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => onInteractTraveler(traveler)}
                            className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition whitespace-nowrap shrink-0 ${
                              isGreeted
                                ? 'bg-emerald-950/90 text-emerald-300 border border-emerald-500/40 cursor-default'
                                : canAfford
                                  ? 'bg-sky-400 hover:bg-sky-300 active:scale-95 text-slate-950 cursor-pointer'
                                  : 'bg-stone-800 text-stone-400 border border-stone-700 cursor-not-allowed'
                            }`}
                          >
                            {isGreeted ? 'دیدار شد' : canAfford ? 'دیدار و هدیه' : 'طلای ناکافی'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* TAB 3: شایعات دانجن */}
              {activeTab === 'rumors' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {dungeonRumors.map((rumor) => {
                    const isUnlocked = discoveredRumorIds.has(rumor.id);
                    const canAfford = safeGold >= rumor.goldCost && !isUnlocked;

                    return (
                      <div
                        key={rumor.id}
                        className="flex flex-col justify-between gap-2 rounded-xl bg-[#251912] border border-orange-400/25 p-2.5"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1.5">
                            <h3 className="text-xs sm:text-sm font-bold text-orange-200 truncate">
                              {rumor.titleFa}
                            </h3>
                            <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-300 tabular-nums shrink-0">
                              <Sparkles className="w-3 h-3" />+
                              {rumor.bonusLootPct.toLocaleString('fa-IR')}٪
                            </span>
                          </div>
                          <p className="text-[11px] text-amber-100/80 mt-0.5 truncate">
                            باس مخفی: <strong className="text-amber-300">{rumor.secretBossNameFa}</strong>
                          </p>
                          {isUnlocked && (
                            <p className="text-[11px] text-orange-100/90 mt-1 leading-relaxed">
                              {rumor.hintFa}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-amber-500/15">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 tabular-nums">
                            <Coins className="w-3.5 h-3.5 shrink-0" />
                            {rumor.goldCost.toLocaleString('fa-IR')} طلا
                          </span>
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => onUnlockRumor(rumor)}
                            className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition whitespace-nowrap shrink-0 ${
                              isUnlocked
                                ? 'bg-emerald-950/90 text-emerald-300 border border-emerald-500/40 cursor-default'
                                : canAfford
                                  ? 'bg-orange-400 hover:bg-orange-300 active:scale-95 text-slate-950 cursor-pointer'
                                  : 'bg-stone-800 text-stone-400 border border-stone-700 cursor-not-allowed'
                            }`}
                          >
                            {isUnlocked ? 'کشف شد' : canAfford ? 'خرید شایعه' : 'طلای ناکافی'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CityHotel3D;
