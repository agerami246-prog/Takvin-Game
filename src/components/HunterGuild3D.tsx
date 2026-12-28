import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { WebGLSceneLifecycleGuard } from './WebGLSceneLifecycleGuard';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  ArrowRight,
  Award,
  ChevronDown,
  ChevronUp,
  Coins,
  Compass,
  Flame,
  Shield,
  Sparkles,
  Swords,
} from 'lucide-react';
import {
  getHunterGuildContracts,
  getHunterRankFromXp,
  getHunterSkillTrainings,
  type HuntContractSpec,
  type HunterGuildProgress,
  type HunterRankTier,
  type HunterSkillTrainingSpec,
} from '../utils/hunterGuildEngine';
import {
  evaluateHunterDispatchProgress,
  generateEndlessHunterMissions,
  type EndlessHunterMission,
  type HunterTacticalApproach,
} from '../utils/heroHunterDungeonBalanceEngine';

export interface HunterGuild3DProps {
  cityName?: string;
  cityLevel: number;
  currentGameDay: number;
  playerPower: number;
  gold: number;
  progress: HunterGuildProgress;
  onAcceptAndRunContract: (contract: HuntContractSpec) => void;
  onStartEndlessDispatch?: (
    mission: EndlessHunterMission,
    approach: HunterTacticalApproach,
  ) => void;
  onClaimEndlessDispatch?: () => void;
  onTrainSkill: (skill: HunterSkillTrainingSpec) => void;
  onClose: () => void;
}

type GuildStationId = 'quest_board' | 'training_corner' | 'rank_wall' | 'contract_desk';
type GuildTabId = 'contracts' | 'training' | 'ranks';

interface MoteSlot {
  baseX: number;
  baseY: number;
  baseZ: number;
  radius: number;
  speed: number;
  phase: number;
  scaleBase: number;
  isAmber: boolean;
}

const MAX_MOTES = 24;

const RANK_ORDER: readonly HunterRankTier[] = ['F', 'E', 'D', 'C', 'B', 'A', 'S'];

const RANK_COLOR_MAP: Record<
  HunterRankTier,
  { hex: string; emissive: string; badgeClass: string; labelFa: string; minXp: number }
> = {
  F: {
    hex: '#94a3b8',
    emissive: '#475569',
    badgeClass: 'border-slate-400/50 text-slate-200 bg-slate-800/90',
    labelFa: 'شکارچی تازه‌کار',
    minXp: 0,
  },
  E: {
    hex: '#4ade80',
    emissive: '#16a34a',
    badgeClass: 'border-emerald-400/50 text-emerald-200 bg-emerald-950/90',
    labelFa: 'ردیاب دشت‌ها',
    minXp: 100,
  },
  D: {
    hex: '#38bdf8',
    emissive: '#0284c7',
    badgeClass: 'border-sky-400/50 text-sky-200 bg-sky-950/90',
    labelFa: 'نگهبان مرزها',
    minXp: 280,
  },
  C: {
    hex: '#a855f7',
    emissive: '#7e22ce',
    badgeClass: 'border-purple-400/50 text-purple-200 bg-purple-950/90',
    labelFa: 'شکارچی نقره‌ای',
    minXp: 550,
  },
  B: {
    hex: '#f59e0b',
    emissive: '#d97706',
    badgeClass: 'border-amber-400/50 text-amber-200 bg-amber-950/90',
    labelFa: 'سلحشور سیاهچال',
    minXp: 950,
  },
  A: {
    hex: '#f43f5e',
    emissive: '#e11d48',
    badgeClass: 'border-rose-400/50 text-rose-200 bg-rose-950/90',
    labelFa: 'استاد شکارچیان',
    minXp: 1500,
  },
  S: {
    hex: '#fde047',
    emissive: '#eab308',
    badgeClass: 'border-yellow-300/70 text-yellow-200 bg-yellow-950/90',
    labelFa: 'اسطوره انجمن',
    minXp: 2300,
  },
};

const STATION_TARGETS: Record<GuildStationId, { x: number; y: number; z: number; tab: GuildTabId }> =
  {
    quest_board: { x: -3.2, y: 1.35, z: -1.4, tab: 'contracts' },
    rank_wall: { x: 0, y: 1.85, z: -3.2, tab: 'ranks' },
    training_corner: { x: 3.3, y: 1.25, z: -1.1, tab: 'training' },
    contract_desk: { x: 0, y: 1.15, z: 0.9, tab: 'contracts' },
  };

// Module-level pre-allocated scratch instances for strictly zero-allocation useFrame
const _camTargetGoal = new THREE.Vector3(0, 1.25, -0.5);
const _moteDummy = new THREE.Object3D();
const _moteColorAmber = new THREE.Color('#fbbf24');
const _moteColorEmber = new THREE.Color('#fb923c');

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

function createGuildHallFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#231b16';
    ctx.fillRect(0, 0, size, size);

    // Warm stone flagstone tiles and timber borders
    const tileCount = 8;
    const step = size / tileCount;
    for (let r = 0; r < tileCount; r += 1) {
      for (let c = 0; c < tileCount; c += 1) {
        const shade = 30 + ((r * 7 + c * 11) % 14);
        ctx.fillStyle = `rgb(${shade + 12}, ${shade + 4}, ${shade - 2})`;
        ctx.fillRect(c * step + 3, r * step + 3, step - 6, step - 6);
        ctx.strokeStyle = '#140f0c';
        ctx.lineWidth = 2;
        ctx.strokeRect(c * step + 3, r * step + 3, step - 6, step - 6);
      }
    }

    // Center crimson-and-gold hunter guild carpet runner
    const cx = size * 0.5;
    const cy = size * 0.5;
    const rugGrad = ctx.createRadialGradient(cx, cy, 16, cx, cy, 155);
    rugGrad.addColorStop(0, '#7f1d1d');
    rugGrad.addColorStop(0.75, '#450a0a');
    rugGrad.addColorStop(1, 'rgba(69,10,10,0)');
    ctx.fillStyle = rugGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 155, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 128, 0, Math.PI * 2);
    ctx.stroke();

    // Crossed swords emblem in center of rug
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.42)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx - 55, cy - 55);
    ctx.lineTo(cx + 55, cy + 55);
    ctx.moveTo(cx + 55, cy - 55);
    ctx.lineTo(cx - 55, cy + 55);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  return tex;
}

function createParchmentBoardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#3b2416';
    ctx.fillRect(0, 0, 512, 320);

    // Timber planks on noticeboard
    ctx.strokeStyle = '#23140b';
    ctx.lineWidth = 3;
    for (let y = 40; y < 320; y += 45) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    // 6 pinned glowing parchment contract scrolls
    const cards = [
      { x: 34, y: 28, w: 126, h: 118, seal: '#ef4444' },
      { x: 192, y: 24, w: 128, h: 124, seal: '#f59e0b' },
      { x: 350, y: 30, w: 124, h: 116, seal: '#38bdf8' },
      { x: 44, y: 170, w: 122, h: 118, seal: '#a855f7' },
      { x: 196, y: 168, w: 124, h: 120, seal: '#22c55e' },
      { x: 346, y: 172, w: 128, h: 116, seal: '#eab308' },
    ];

    for (let i = 0; i < cards.length; i += 1) {
      const c = cards[i];
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(c.x, c.y, c.w, c.h);

      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2;
      ctx.strokeRect(c.x + 4, c.y + 4, c.w - 8, c.h - 8);

      // Script lines
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 3;
      for (let line = 0; line < 4; line += 1) {
        ctx.beginPath();
        ctx.moveTo(c.x + 16, c.y + 26 + line * 18);
        ctx.lineTo(c.x + c.w - 18, c.y + 26 + line * 18);
        ctx.stroke();
      }

      // Wax seal
      ctx.fillStyle = c.seal;
      ctx.beginPath();
      ctx.arc(c.x + c.w - 24, c.y + c.h - 22, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  return tex;
}

const GuildEnvironmentRig: React.FC = () => {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);

    const prevEnv = scene.environment;
    const prevBg = scene.background;
    const prevFog = scene.fog;

    scene.environment = envTarget.texture;
    scene.background = new THREE.Color('#120d0a');
    scene.fog = new THREE.FogExp2('#120d0a', 0.025);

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

interface GuildHallSceneProps {
  activeStation: GuildStationId;
  activeRank: HunterRankTier;
  isSoftwareGl: boolean;
  onSelectStation: (station: GuildStationId) => void;
}

const GuildHallScene: React.FC<GuildHallSceneProps> = ({
  activeStation,
  activeRank,
  isSoftwareGl,
  onSelectStation,
}) => {
  const { gl } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const pointerDownRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const isUserInteractingRef = useRef(false);
  const cameraGlideActiveRef = useRef(false);

  const motesMeshRef = useRef<THREE.InstancedMesh>(null);
  const dummyTargetRef = useRef<THREE.Group>(null);
  const deskLampGemRef = useRef<THREE.Mesh>(null);
  const stationRingRefs = useRef<Record<GuildStationId, THREE.Mesh | null>>({
    quest_board: null,
    rank_wall: null,
    training_corner: null,
    contract_desk: null,
  });

  const activeStationRef = useRef<GuildStationId>(activeStation);
  activeStationRef.current = activeStation;

  useEffect(() => {
    const target = STATION_TARGETS[activeStation];
    if (target) {
      _camTargetGoal.set(target.x * 0.55, target.y, target.z * 0.55);
      cameraGlideActiveRef.current = true;
    }
  }, [activeStation]);

  const textures = useMemo(() => {
    const maxAniso = gl.capabilities.getMaxAnisotropy();
    return {
      floor: createGuildHallFloorTexture(maxAniso),
      parchment: createParchmentBoardTexture(maxAniso),
    };
  }, [gl]);

  useEffect(() => {
    return () => {
      textures.floor.dispose();
      textures.parchment.dispose();
    };
  }, [textures]);

  const moteGeos = useMemo(() => {
    return {
      mote: new THREE.OctahedronGeometry(0.085, 0),
      stationHalo: new THREE.RingGeometry(0.95, 1.16, 28),
    };
  }, []);

  useEffect(() => {
    return () => {
      moteGeos.mote.dispose();
      moteGeos.stationHalo.dispose();
    };
  }, [moteGeos]);

  // 24 deterministic warm hearth/lantern motes
  const moteSlots = useMemo<MoteSlot[]>(() => {
    const slots: MoteSlot[] = [];
    for (let i = 0; i < MAX_MOTES; i += 1) {
      const a = (i / MAX_MOTES) * Math.PI * 2;
      const r = 1.2 + ((i * 5) % 9) * 0.52;
      slots.push({
        baseX: Math.cos(a) * r,
        baseY: 0.8 + (i % 5) * 0.58,
        baseZ: Math.sin(a) * r - 0.5,
        radius: 0.22 + (i % 4) * 0.09,
        speed: 0.65 + (i % 5) * 0.16,
        phase: i * 0.83,
        scaleBase: 0.72 + (i % 3) * 0.24,
        isAmber: i % 2 === 0,
      });
    }
    return slots;
  }, []);

  useEffect(() => {
    const mesh = motesMeshRef.current;
    if (!mesh) return;
    for (let i = 0; i < MAX_MOTES; i += 1) {
      const slot = moteSlots[i];
      _moteDummy.position.set(slot.baseX, slot.baseY, slot.baseZ);
      _moteDummy.scale.setScalar(slot.scaleBase);
      _moteDummy.updateMatrix();
      mesh.setMatrixAt(i, _moteDummy.matrix);
      mesh.setColorAt(i, slot.isAmber ? _moteColorAmber : _moteColorEmber);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [moteSlots]);

  // Strictly zero-allocation useFrame
  useFrame((state, rawDelta) => {
    const dt = rawDelta < 0.05 ? rawDelta : 0.05;
    const t = state.clock.elapsedTime;

    // 1. Smooth damped camera focus toward active station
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

    // 2. Single InstancedMesh update for 24 warm flickering hearth/lantern motes
    const motes = motesMeshRef.current;
    if (motes) {
      for (let i = 0; i < MAX_MOTES; i += 1) {
        const slot = moteSlots[i];
        const angle = t * slot.speed + slot.phase;
        const mx = slot.baseX + Math.cos(angle) * slot.radius;
        const my = slot.baseY + Math.sin(t * 1.35 + slot.phase) * 0.28;
        const mz = slot.baseZ + Math.sin(angle) * slot.radius;
        const flicker = slot.scaleBase * (0.84 + Math.sin(t * 4.2 + slot.phase) * 0.22);

        _moteDummy.position.set(mx, my, mz);
        _moteDummy.rotation.set(0, angle, t * 0.7);
        _moteDummy.scale.setScalar(flicker);
        _moteDummy.updateMatrix();
        motes.setMatrixAt(i, _moteDummy.matrix);
      }
      motes.instanceMatrix.needsUpdate = true;
    }

    // 3. Training dummy gentle combat sway & contract desk lamp crystal bob
    if (dummyTargetRef.current) {
      dummyTargetRef.current.rotation.z = Math.sin(t * 2.2) * 0.045;
      dummyTargetRef.current.rotation.y = -0.45 + Math.cos(t * 1.5) * 0.06;
    }
    if (deskLampGemRef.current) {
      deskLampGemRef.current.position.y = 1.62 + Math.sin(t * 2.4) * 0.05;
      deskLampGemRef.current.rotation.y = t * 1.1;
    }

    // 4. Station floor selection halos
    const curStation = activeStationRef.current;
    const keys: GuildStationId[] = [
      'quest_board',
      'rank_wall',
      'training_corner',
      'contract_desk',
    ];
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i];
      const ring = stationRingRefs.current[k];
      if (!ring) continue;
      const isSel = k === curStation;
      const targetScale = isSel ? 1.05 + Math.sin(t * 3.0) * 0.05 : 0.65;
      const nextS = THREE.MathUtils.damp(ring.scale.x, targetScale, 8.0, dt);
      ring.scale.set(nextS, nextS, 1);
      ring.rotation.z = t * 0.45;
    }
  });

  const handlePointerDown = useCallback((e: ThreeEvent<PointerEvent>) => {
    pointerDownRef.current.x = e.clientX;
    pointerDownRef.current.y = e.clientY;
  }, []);

  const handleStationTap = useCallback(
    (station: GuildStationId, e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      const dx = e.clientX - pointerDownRef.current.x;
      const dy = e.clientY - pointerDownRef.current.y;
      if (dx * dx + dy * dy > 100) return;
      onSelectStation(station);
    },
    [onSelectStation]
  );

  const activeRankSpec = RANK_COLOR_MAP[activeRank];

  return (
    <>
      <GuildEnvironmentRig />

      <OrbitControls
        ref={controlsRef}
        makeDefault
        target={[0, 1.25, -0.5]}
        enableDamping={!isSoftwareGl}
        dampingFactor={0.06}
        enablePan
        screenSpacePanning={false}
        panSpeed={0.65}
        rotateSpeed={0.72}
        enableZoom
        minDistance={4.4}
        maxDistance={13.5}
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

      {/* Warm Stone-and-Timber Guild Hall Lighting Rig */}
      <hemisphereLight args={['#fde68a', '#1c130e', 0.72]} />
      <directionalLight
        position={[6, 11, 8]}
        intensity={1.2}
        color="#fed7aa"
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[-7, 6, -5]} intensity={0.45} color="#38bdf8" />
      <pointLight position={[0, 3.4, 0.2]} color="#f59e0b" intensity={15} distance={14} decay={1.7} />

      {/* 24 Warm Flickering Hearth/Lantern Motes (Single InstancedMesh) */}
      <instancedMesh
        ref={motesMeshRef}
        args={[moteGeos.mote, undefined, MAX_MOTES]}
        frustumCulled={false}
      >
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.9}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </instancedMesh>

      {/* Guild Hall Floor, Stone Foundation & Timber Pillars */}
      <group>
        {/* Stepped stone foundation base */}
        <mesh position={[0, -0.26, -0.4]} receiveShadow={!isSoftwareGl}>
          <cylinderGeometry args={[7.4, 7.9, 0.42, 32]} />
          <meshStandardMaterial color="#18120e" roughness={0.92} metalness={0.12} />
        </mesh>

        {/* Main flagstone & hunter rug floor */}
        <mesh position={[0, -0.02, -0.4]} receiveShadow={!isSoftwareGl}>
          <cylinderGeometry args={[6.95, 7.15, 0.08, 36]} />
          <meshStandardMaterial map={textures.floor} roughness={0.82} metalness={0.14} />
        </mesh>

        {/* North stone hearth wall & timber framing beams */}
        <mesh position={[0, 2.2, -4.2]} receiveShadow={!isSoftwareGl} castShadow={!isSoftwareGl}>
          <boxGeometry args={[8.8, 4.4, 0.42]} />
          <meshStandardMaterial color="#271f1a" roughness={0.88} metalness={0.16} />
        </mesh>
        {/* Heavy oak ceiling crossbeam */}
        <mesh position={[0, 4.35, -4.05]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[9.2, 0.36, 0.64]} />
          <meshStandardMaterial color="#3e2415" roughness={0.78} metalness={0.12} />
        </mesh>
        {/* Left & Right timber support pillars */}
        {[-4.2, 4.2].map((px, idx) => (
          <group key={`timber_pillar_${idx}`} position={[px, 0, -3.95]}>
            <mesh position={[0, 0.25, 0]}>
              <boxGeometry args={[0.74, 0.5, 0.74]} />
              <meshStandardMaterial color="#332922" roughness={0.86} metalness={0.2} />
            </mesh>
            <mesh position={[0, 2.3, 0]} castShadow={!isSoftwareGl}>
              <boxGeometry args={[0.52, 4.1, 0.52]} />
              <meshStandardMaterial color="#452715" roughness={0.76} metalness={0.14} />
            </mesh>
            {/* Warm wall lantern mounted on pillar */}
            <mesh position={[0, 2.55, 0.36]}>
              <sphereGeometry args={[0.14, 10, 10]} />
              <meshStandardMaterial
                color="#fef08a"
                emissive="#f59e0b"
                emissiveIntensity={2.1}
                roughness={0.2}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* STATION 1: تابلوی مأموریت‌ها (Quest Board) — Left Side */}
      <group
        position={[-3.35, 0, -1.45]}
        rotation={[0, 0.42, 0]}
        onPointerDown={handlePointerDown}
        onClick={(e) => handleStationTap('quest_board', e)}
      >
        <mesh
          ref={(el) => {
            stationRingRefs.current.quest_board = el;
          }}
          geometry={moteGeos.stationHalo}
          position={[0, 0.03, 0.2]}
          rotation={[-Math.PI * 0.5, 0, 0]}
        >
          <meshBasicMaterial
            color={activeStation === 'quest_board' ? '#fbbf24' : '#f59e0b'}
            transparent
            opacity={activeStation === 'quest_board' ? 0.88 : 0.35}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        {/* Left & Right wooden legs */}
        <mesh position={[-1.08, 1.15, 0]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[0.18, 2.3, 0.22]} />
          <meshStandardMaterial color="#422514" roughness={0.82} metalness={0.14} />
        </mesh>
        <mesh position={[1.08, 1.15, 0]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[0.18, 2.3, 0.22]} />
          <meshStandardMaterial color="#422514" roughness={0.82} metalness={0.14} />
        </mesh>

        {/* Pitched wooden roof overhang */}
        <mesh position={[0, 2.36, 0.05]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[2.56, 0.22, 0.56]} />
          <meshStandardMaterial color="#2e190d" roughness={0.85} metalness={0.18} />
        </mesh>

        {/* Main oak backing board */}
        <mesh position={[0, 1.38, 0]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[2.12, 1.44, 0.14]} />
          <meshStandardMaterial color="#3b2112" roughness={0.8} metalness={0.15} />
        </mesh>

        {/* Glowing pinned parchment contracts face */}
        <mesh position={[0, 1.38, 0.082]}>
          <planeGeometry args={[1.96, 1.26]} />
          <meshStandardMaterial
            map={textures.parchment}
            emissiveMap={textures.parchment}
            emissive="#fbbf24"
            emissiveIntensity={activeStation === 'quest_board' ? 0.72 : 0.38}
            roughness={0.5}
          />
        </mesh>

        {/* Hanging lantern above quest board */}
        <mesh position={[0, 2.15, 0.24]}>
          <octahedronGeometry args={[0.13, 0]} />
          <meshStandardMaterial
            color="#fef08a"
            emissive="#f59e0b"
            emissiveIntensity={2.0}
            roughness={0.2}
          />
        </mesh>
      </group>

      {/* STATION 2: تالار رتبه‌بندی F تا S (Rank Banner Wall) — Center North Wall */}
      <group
        position={[0, 0, -3.72]}
        onPointerDown={handlePointerDown}
        onClick={(e) => handleStationTap('rank_wall', e)}
      >
        <mesh
          ref={(el) => {
            stationRingRefs.current.rank_wall = el;
          }}
          geometry={moteGeos.stationHalo}
          position={[0, 0.03, 0.65]}
          rotation={[-Math.PI * 0.5, 0, 0]}
        >
          <meshBasicMaterial
            color={activeRankSpec.hex}
            transparent
            opacity={activeStation === 'rank_wall' ? 0.92 : 0.42}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        {/* Stepped honor podium under the banners */}
        <mesh position={[0, 0.18, 0.25]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[5.8, 0.36, 0.72]} />
          <meshStandardMaterial color="#231c18" roughness={0.86} metalness={0.22} />
        </mesh>

        {/* 7 Heraldic Banners for Ranks F → E → D → C → B → A → S */}
        {RANK_ORDER.map((rTier, idx) => {
          const xPos = (idx - 3) * 0.82;
          const isCurrentRank = rTier === activeRank;
          const spec = RANK_COLOR_MAP[rTier];

          return (
            <group key={`banner_${rTier}`} position={[xPos, 2.35, 0]}>
              {/* Brass banner crossbar */}
              <mesh position={[0, 0.82, 0.04]} rotation={[0, 0, Math.PI * 0.5]}>
                <cylinderGeometry args={[0.035, 0.035, 0.66, 8]} />
                <meshStandardMaterial color="#fbbf24" roughness={0.3} metalness={0.82} />
              </mesh>

              {/* Main heraldic cloth banner */}
              <mesh position={[0, 0.06, 0.04]} castShadow={!isSoftwareGl}>
                <boxGeometry args={[0.56, 1.48, 0.04]} />
                <meshStandardMaterial
                  color={spec.hex}
                  emissive={spec.emissive}
                  emissiveIntensity={isCurrentRank ? 1.45 : 0.28}
                  roughness={0.62}
                  metalness={0.18}
                />
              </mesh>

              {/* Pointed swallowtail bottom pennant */}
              <mesh position={[0, -0.82, 0.04]} rotation={[0, 0, Math.PI]}>
                <coneGeometry args={[0.28, 0.32, 4]} />
                <meshStandardMaterial
                  color={spec.hex}
                  emissive={spec.emissive}
                  emissiveIntensity={isCurrentRank ? 1.45 : 0.28}
                  roughness={0.62}
                  metalness={0.18}
                />
              </mesh>

              {/* Glowing crest gem on active player rank banner */}
              {isCurrentRank && (
                <mesh position={[0, 0.15, 0.1]}>
                  <octahedronGeometry args={[0.16, 0]} />
                  <meshStandardMaterial
                    color="#ffffff"
                    emissive={spec.hex}
                    emissiveIntensity={2.4}
                    roughness={0.15}
                  />
                </mesh>
              )}
            </group>
          );
        })}
      </group>

      {/* STATION 3: مربی مهارت‌ها (Training Corner) — Right Side */}
      <group
        position={[3.35, 0, -1.15]}
        rotation={[0, -0.45, 0]}
        onPointerDown={handlePointerDown}
        onClick={(e) => handleStationTap('training_corner', e)}
      >
        <mesh
          ref={(el) => {
            stationRingRefs.current.training_corner = el;
          }}
          geometry={moteGeos.stationHalo}
          position={[0, 0.03, 0]}
          rotation={[-Math.PI * 0.5, 0, 0]}
        >
          <meshBasicMaterial
            color={activeStation === 'training_corner' ? '#38bdf8' : '#0284c7'}
            transparent
            opacity={activeStation === 'training_corner' ? 0.9 : 0.35}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        {/* Stone training platform */}
        <mesh position={[0, 0.1, 0]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
          <cylinderGeometry args={[1.35, 1.48, 0.2, 16]} />
          <meshStandardMaterial color="#26201c" roughness={0.86} metalness={0.22} />
        </mesh>

        {/* Armored Training Dummy (Composite Multi-Part Silhouette) */}
        <group ref={dummyTargetRef} position={[-0.38, 0.2, 0.1]}>
          {/* Central wooden post */}
          <mesh position={[0, 0.75, 0]} castShadow={!isSoftwareGl}>
            <cylinderGeometry args={[0.11, 0.14, 1.5, 10]} />
            <meshStandardMaterial color="#4a2c18" roughness={0.84} />
          </mesh>
          {/* Armored torso barrel */}
          <mesh position={[0, 0.95, 0]} castShadow={!isSoftwareGl}>
            <cylinderGeometry args={[0.32, 0.28, 0.72, 12]} />
            <meshStandardMaterial color="#475569" roughness={0.42} metalness={0.68} />
          </mesh>
          {/* Glowing target chest sigil */}
          <mesh position={[0, 0.96, 0.31]}>
            <torusGeometry args={[0.14, 0.025, 8, 20]} />
            <meshStandardMaterial
              color="#38bdf8"
              emissive="#0284c7"
              emissiveIntensity={1.6}
              roughness={0.2}
            />
          </mesh>
          {/* Crossbar arms */}
          <mesh position={[0, 1.12, 0]} rotation={[0, 0, Math.PI * 0.5]} castShadow={!isSoftwareGl}>
            <cylinderGeometry args={[0.07, 0.07, 1.25, 8]} />
            <meshStandardMaterial color="#5c361e" roughness={0.8} />
          </mesh>
          {/* Iron helmet head */}
          <mesh position={[0, 1.54, 0]} castShadow={!isSoftwareGl}>
            <sphereGeometry args={[0.22, 12, 12]} />
            <meshStandardMaterial color="#64748b" roughness={0.35} metalness={0.78} />
          </mesh>
        </group>

        {/* Timber & Steel Weapon Rack */}
        <group position={[0.58, 0.2, -0.18]}>
          <mesh position={[-0.38, 0.65, 0]} castShadow={!isSoftwareGl}>
            <boxGeometry args={[0.12, 1.3, 0.28]} />
            <meshStandardMaterial color="#3d2212" roughness={0.82} />
          </mesh>
          <mesh position={[0.38, 0.65, 0]} castShadow={!isSoftwareGl}>
            <boxGeometry args={[0.12, 1.3, 0.28]} />
            <meshStandardMaterial color="#3d2212" roughness={0.82} />
          </mesh>
          <mesh position={[0, 1.15, 0]}>
            <boxGeometry args={[0.92, 0.12, 0.22]} />
            <meshStandardMaterial color="#4f2d18" roughness={0.78} />
          </mesh>
          {/* 3 Rack Greatswords / Spears */}
          {[-0.22, 0, 0.22].map((sx, sIdx) => (
            <mesh key={`weapon_${sIdx}`} position={[sx, 0.78, 0.06]} rotation={[0.12, 0, 0]}>
              <boxGeometry args={[0.06, 1.18, 0.025]} />
              <meshStandardMaterial color="#cbd5e1" roughness={0.25} metalness={0.88} />
            </mesh>
          ))}
        </group>
      </group>

      {/* STATION 4: میز ثبت قرارداد (Contract Desk & Guild Master) — Center Foreground */}
      <group
        position={[0, 0, 0.95]}
        onPointerDown={handlePointerDown}
        onClick={(e) => handleStationTap('contract_desk', e)}
      >
        <mesh
          ref={(el) => {
            stationRingRefs.current.contract_desk = el;
          }}
          geometry={moteGeos.stationHalo}
          position={[0, 0.03, 0]}
          rotation={[-Math.PI * 0.5, 0, 0]}
        >
          <meshBasicMaterial
            color={activeStation === 'contract_desk' ? '#fde047' : '#d97706'}
            transparent
            opacity={activeStation === 'contract_desk' ? 0.92 : 0.36}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        {/* Heavy Oak Guild Counter Desk */}
        <mesh position={[0, 0.54, 0.25]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
          <boxGeometry args={[2.45, 1.08, 0.76]} />
          <meshStandardMaterial color="#3b2213" roughness={0.78} metalness={0.16} />
        </mesh>
        {/* Polished top counter slab with brass trim */}
        <mesh position={[0, 1.12, 0.25]} castShadow={!isSoftwareGl}>
          <boxGeometry args={[2.62, 0.12, 0.88]} />
          <meshStandardMaterial color="#52301b" roughness={0.55} metalness={0.24} />
        </mesh>

        {/* Open ledger book on counter */}
        <mesh position={[-0.35, 1.21, 0.28]} rotation={[0, 0.18, 0]}>
          <boxGeometry args={[0.52, 0.06, 0.38]} />
          <meshStandardMaterial color="#fef3c7" roughness={0.7} />
        </mesh>

        {/* Warm Lamp-Lit Brass Lantern on Oak Counter */}
        <mesh position={[0.72, 1.28, 0.25]}>
          <cylinderGeometry args={[0.12, 0.16, 0.22, 8]} />
          <meshStandardMaterial color="#d97706" roughness={0.32} metalness={0.82} />
        </mesh>
        <mesh ref={deskLampGemRef} position={[0.72, 1.62, 0.25]}>
          <octahedronGeometry args={[0.15, 0]} />
          <meshStandardMaterial
            color="#fef08a"
            emissive="#f59e0b"
            emissiveIntensity={2.4}
            roughness={0.15}
          />
        </mesh>

        {/* Guild Master Silhouette Behind the Counter */}
        <group position={[0, 0, -0.45]}>
          {/* Cloaked robe lower body */}
          <mesh position={[0, 0.72, 0]} castShadow={!isSoftwareGl}>
            <cylinderGeometry args={[0.28, 0.44, 1.44, 12]} />
            <meshStandardMaterial color="#1e1b2e" roughness={0.82} metalness={0.18} />
          </mesh>
          {/* Armored shoulder mantle */}
          <mesh position={[0, 1.48, 0]} castShadow={!isSoftwareGl}>
            <cylinderGeometry args={[0.42, 0.34, 0.36, 10]} />
            <meshStandardMaterial color="#b45309" roughness={0.42} metalness={0.65} />
          </mesh>
          {/* Guild Master head & hood */}
          <mesh position={[0, 1.84, 0]} castShadow={!isSoftwareGl}>
            <sphereGeometry args={[0.22, 12, 12]} />
            <meshStandardMaterial color="#312e43" roughness={0.7} metalness={0.22} />
          </mesh>
          {/* Golden hunter crest floating above Guild Master */}
          <mesh position={[0, 2.26, 0]}>
            <octahedronGeometry args={[0.11, 0]} />
            <meshStandardMaterial
              color="#fde047"
              emissive="#f59e0b"
              emissiveIntensity={1.9}
              roughness={0.2}
            />
          </mesh>
        </group>
      </group>
    </>
  );
};

export const HunterGuild3D: React.FC<HunterGuild3DProps> = ({
  cityName,
  cityLevel,
  currentGameDay,
  playerPower,
  gold,
  progress,
  onAcceptAndRunContract,
  onStartEndlessDispatch,
  onClaimEndlessDispatch,
  onTrainSkill,
  onClose,
}) => {
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);

  const [activeStation, setActiveStation] = useState<GuildStationId>('quest_board');
  const [activeTab, setActiveTab] = useState<GuildTabId>('contracts');
  const [isDrawerCollapsed, setIsDrawerCollapsed] = useState<boolean>(false);
  const [selectedApproach, setSelectedApproach] =
    useState<HunterTacticalApproach>('balanced_assault');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const safeXp = Number.isFinite(progress?.hunterXp) ? Math.max(0, Math.floor(progress.hunterXp)) : 0;
  const safeGold = Number.isFinite(gold) ? Math.max(0, Math.floor(gold)) : 0;
  const safePower = Number.isFinite(playerPower) ? Math.max(0, Math.floor(playerPower)) : 0;

  const rankInfo = useMemo(() => getHunterRankFromXp(safeXp), [safeXp]);
  const contracts = useMemo(
    () => getHunterGuildContracts(cityLevel, currentGameDay),
    [cityLevel, currentGameDay]
  );
  const trainings = useMemo(() => getHunterSkillTrainings(), []);

  const completedSet = useMemo(() => {
    return new Set(Array.isArray(progress?.completedContractIds) ? progress.completedContractIds : []);
  }, [progress?.completedContractIds]);

  const trainedSet = useMemo(() => {
    return new Set(Array.isArray(progress?.trainedSkillIds) ? progress.trainedSkillIds : []);
  }, [progress?.trainedSkillIds]);

  const currentRankIndex = useMemo(
    () => RANK_ORDER.indexOf(rankInfo.rank),
    [rankInfo.rank]
  );

  const completedEndlessCount = Number.isFinite(progress?.completedEndlessCount)
    ? Math.max(0, Math.floor(progress.completedEndlessCount as number))
    : 0;

  const endlessMissions = useMemo(
    () =>
      generateEndlessHunterMissions({
        hunterGuildLevel: Math.max(1, Math.floor(cityLevel) + currentRankIndex),
        completedCount: completedEndlessCount,
        seed: Math.max(1, Math.floor(currentGameDay) + completedEndlessCount),
        count: 6,
      }),
    [cityLevel, completedEndlessCount, currentGameDay, currentRankIndex],
  );

  const activeDispatch = progress?.activeDispatch ?? null;

  useEffect(() => {
    if (!activeDispatch) return undefined;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeDispatch]);

  const activeDispatchEval = useMemo(() => {
    if (!activeDispatch) return null;
    return evaluateHunterDispatchProgress(
      activeDispatch.mission,
      activeDispatch.startedAtMs,
      nowMs,
      activeDispatch.approach,
      activeDispatch.squadPower,
    );
  }, [activeDispatch, nowMs]);

  const handleSelectStationIn3D = useCallback((station: GuildStationId) => {
    setActiveStation(station);
    setActiveTab(STATION_TARGETS[station].tab);
    setIsDrawerCollapsed(false);
  }, []);

  const handleSelectTab = useCallback((tab: GuildTabId) => {
    setActiveTab(tab);
    setIsDrawerCollapsed(false);
    if (tab === 'contracts') {
      setActiveStation('quest_board');
    } else if (tab === 'training') {
      setActiveStation('training_corner');
    } else {
      setActiveStation('rank_wall');
    }
  }, []);

  const activeRankStyle = RANK_COLOR_MAP[rankInfo.rank];

  return (
    <div
      dir="rtl"
      className="relative w-full h-full min-h-[480px] bg-[#120d0a] text-slate-100 overflow-hidden select-none font-sans"
    >
      {/* Dedicated WebGL Canvas Container */}
      <div className="absolute inset-0">
        <Canvas
          shadows={!isSoftwareGl}
          dpr={isSoftwareGl ? 1 : [1, 2]}
          camera={{ position: [0, 5.4, 7.6], fov: 46, near: 0.2, far: 80 }}
          gl={{
            antialias: !isSoftwareGl,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.12,
          }}
        >
          <WebGLSceneLifecycleGuard sceneId="hunter_guild" />
          <GuildHallScene
            activeStation={activeStation}
            activeRank={rankInfo.rank}
            isSoftwareGl={isSoftwareGl}
            onSelectStation={handleSelectStationIn3D}
          />
        </Canvas>
      </div>

      {/* Top RTL HUD Bar: Top-Right Title Badge + Active Rank Pill, Top-Left Return Button */}
      <div className="pointer-events-none absolute top-0 inset-x-0 z-10 flex items-start justify-between p-3 sm:p-4 gap-2">
        {/* Top-Right Badge «انجمن شکارچیان» + Active Rank Pill */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-2xl bg-[#1c140f]/95 border border-amber-500/40 px-3.5 py-2 shadow-xl">
            <Swords className="w-4 h-4 text-amber-400 shrink-0" />
            <div className="flex flex-col">
              <h2 className="text-xs sm:text-sm font-bold text-amber-200">
                انجمن شکارچیان{cityName ? ` — ${cityName}` : ''}
              </h2>
              <span className="text-[11px] text-amber-100/75">
                قدرت رزمی: {safePower.toLocaleString('fa-IR')} • طلا: {safeGold.toLocaleString('fa-IR')}
              </span>
            </div>
          </div>

          {/* Active Rank Pill: «رتبه F • امتیاز X» */}
          <div
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs sm:text-sm font-bold shadow-lg ${activeRankStyle.badgeClass}`}
          >
            <Award className="w-3.5 h-3.5 shrink-0" />
            <span>
              رتبه {rankInfo.rank} • امتیاز {safeXp.toLocaleString('fa-IR')}
            </span>
          </div>
        </div>

        {/* Top-Left «بازگشت» Button */}
        <button
          type="button"
          onClick={onClose}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-xl bg-[#1c140f]/95 hover:bg-[#291d15] active:scale-95 border border-amber-500/40 px-3.5 py-2 text-xs sm:text-sm font-semibold text-amber-100 shadow-lg transition cursor-pointer"
        >
          <span>بازگشت</span>
          <ArrowRight className="w-4 h-4 text-amber-400 rotate-180" />
        </button>
      </div>

      {/* Quick 3D Station Switcher Pills & Collapsible Bottom Drawer */}
      <div className="pointer-events-none absolute bottom-0 inset-x-0 z-10 flex flex-col items-center px-2.5 pb-2.5 sm:px-4 sm:pb-4">
        <div className="pointer-events-auto w-full max-w-3xl rounded-2xl bg-[#18110d]/95 border border-amber-500/35 shadow-2xl overflow-hidden">
          {/* Header Row: 3 Tabs + Collapse/Expand Toggle */}
          <div className="flex items-center justify-between gap-1.5 border-b border-amber-500/20 px-2.5 py-2 bg-[#211711]">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() => handleSelectTab('contracts')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer shrink-0 ${
                  activeTab === 'contracts'
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'bg-[#2c1f17] text-amber-100/80 hover:bg-[#38281e]'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>قراردادهای شکار</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectTab('training')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer shrink-0 ${
                  activeTab === 'training'
                    ? 'bg-sky-400 text-slate-950 shadow-sm'
                    : 'bg-[#2c1f17] text-amber-100/80 hover:bg-[#38281e]'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                <span>آموزش مهارت</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectTab('ranks')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer shrink-0 ${
                  activeTab === 'ranks'
                    ? 'bg-amber-400 text-slate-950 shadow-sm'
                    : 'bg-[#2c1f17] text-amber-100/80 hover:bg-[#38281e]'
                }`}
              >
                <Award className="w-3.5 h-3.5" />
                <span>رتبه‌بندی F تا S</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsDrawerCollapsed((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#2c1f17] hover:bg-[#3a291f] px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 transition cursor-pointer shrink-0"
              title={isDrawerCollapsed ? 'نمایش پنل' : 'مشاهده تالار سه‌بعدی'}
            >
              <span>{isDrawerCollapsed ? 'نمایش' : 'نمای ۳بعدی'}</span>
              {isDrawerCollapsed ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* Drawer Content */}
          {!isDrawerCollapsed && (
            <div className="p-2.5 sm:p-3 max-h-[38vh] overflow-y-auto">
              {/* TAB 1: قراردادهای شکار بی‌پایان و اعزام تاکتیکی */}
              {activeTab === 'contracts' && (
                <div className="space-y-3">
                  {/* اعزام فعال شکارچیان با شمارش معکوس (بدون تکمیل یک‌کلیکی) */}
                  {activeDispatch && activeDispatchEval && (
                    <div className="rounded-xl bg-[#271b13] border border-amber-400/60 p-3 space-y-2 shadow-lg">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold shrink-0 ${
                              RANK_COLOR_MAP[activeDispatch.mission.rank].badgeClass
                            }`}
                          >
                            رتبه {activeDispatch.mission.rank}
                          </span>
                          <span className="text-xs sm:text-sm font-black text-amber-100 truncate">
                            {activeDispatch.mission.titleFa}
                          </span>
                        </div>
                        <span className="text-[11px] font-bold text-cyan-300 tabular-nums shrink-0">
                          شانس موفقیت: {Math.round(activeDispatchEval.successChance * 100).toLocaleString('fa-IR')}٪
                        </span>
                      </div>

                      <div className="w-full h-2.5 rounded-full bg-slate-950 border border-amber-500/30 overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            activeDispatchEval.isReadyToClaim
                              ? 'bg-gradient-to-l from-emerald-400 to-amber-300'
                              : 'bg-gradient-to-l from-amber-500 to-orange-400'
                          }`}
                          style={{ width: `${activeDispatchEval.progressPercent}%` }}
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-amber-200 font-bold tabular-nums">
                          {activeDispatchEval.isReadyToClaim
                            ? 'تیم بازگشت! آماده دریافت غنایم مأموریت'
                            : `زمان باقی‌مانده: ${activeDispatchEval.remainingSec.toLocaleString('fa-IR')} ثانیه (${activeDispatchEval.progressPercent.toLocaleString('fa-IR')}٪)`}
                        </span>
                        <button
                          type="button"
                          disabled={!activeDispatchEval.isReadyToClaim || !onClaimEndlessDispatch}
                          onClick={() => onClaimEndlessDispatch?.()}
                          className={`min-h-[44px] min-w-[44px] rounded-xl px-3.5 py-2 text-xs font-black transition ${
                            activeDispatchEval.isReadyToClaim
                              ? 'bg-emerald-400 hover:bg-emerald-300 active:scale-95 text-slate-950 cursor-pointer shadow-md'
                              : 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed'
                          }`}
                        >
                          {activeDispatchEval.isReadyToClaim
                            ? 'دریافت غنایم مأموریت'
                            : 'در حال اعزام...'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* انتخاب رویکرد تاکتیکی برای اعزام */}
                  <div className="rounded-xl bg-[#211711] border border-amber-500/20 p-2 space-y-1.5">
                    <div className="text-[11px] font-bold text-amber-200">
                      انتخاب تاکتیک اعزام (تأثیر بر مدت و شانس موفقیت):
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                      {(
                        [
                          {
                            id: 'stealth_recon' as const,
                            labelFa: 'شناسایی مخفیانه',
                            hintFa: '+۱۲٪ شانس • زمان بیشتر',
                          },
                          {
                            id: 'balanced_assault' as const,
                            labelFa: 'هجوم متوازن',
                            hintFa: 'استاندارد • پایدار',
                          },
                          {
                            id: 'all_out_blitz' as const,
                            labelFa: 'یورش همه‌جانبه',
                            hintFa: 'سریع‌تر • +۲۰٪ طلا • ریسک بیشتر',
                          },
                        ] as const
                      ).map((opt) => {
                        const isSel = selectedApproach === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setSelectedApproach(opt.id)}
                            className={`min-h-[44px] rounded-xl border px-2.5 py-1.5 text-right transition cursor-pointer ${
                              isSel
                                ? 'bg-amber-500/20 border-amber-400 text-amber-100 shadow-sm'
                                : 'bg-[#2a1d16] border-amber-500/20 text-slate-300 hover:border-amber-400/50'
                            }`}
                          >
                            <div className="text-xs font-extrabold">{opt.labelFa}</div>
                            <div className="text-[10px] opacity-80">{opt.hintFa}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* مأموریت‌های بی‌پایان اعزام شکارچی (شامل رتبه‌های A و S) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {endlessMissions.map((mission) => {
                      const rankBadge = RANK_COLOR_MAP[mission.rank];
                      const previewEval = evaluateHunterDispatchProgress(
                        mission,
                        0,
                        0,
                        selectedApproach,
                        safePower,
                      );
                      const canDispatch = !activeDispatch && Boolean(onStartEndlessDispatch);

                      return (
                        <div
                          key={mission.missionId}
                          className="flex flex-col justify-between gap-2 rounded-xl bg-[#241913] border border-amber-500/25 p-2.5"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <span
                                className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${rankBadge.badgeClass}`}
                              >
                                رتبه {mission.rank}
                              </span>
                              <span className="text-[10px] text-cyan-300 font-bold tabular-nums">
                                ⏱ {previewEval.durationSec.toLocaleString('fa-IR')} ثانیه • شانس {Math.round(previewEval.successChance * 100).toLocaleString('fa-IR')}٪
                              </span>
                            </div>
                            <h3 className="text-xs font-bold text-amber-100 leading-snug">
                              {mission.titleFa}
                            </h3>
                            <p className="text-[11px] text-slate-300 tabular-nums">
                              قدرت پیشنهادی:{' '}
                              <span
                                className={
                                  safePower >= mission.recommendedPower
                                    ? 'text-emerald-300 font-semibold'
                                    : 'text-amber-300 font-semibold'
                                }
                              >
                                {mission.recommendedPower.toLocaleString('fa-IR')}
                              </span>
                            </p>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-amber-500/15">
                            <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
                              <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                                <Coins className="w-3 h-3" />+{mission.rewardGold.toLocaleString('fa-IR')} طلا
                              </span>
                              <span className="text-purple-300 font-semibold">
                                +{mission.rewardXp.toLocaleString('fa-IR')} XP
                              </span>
                            </div>

                            <button
                              type="button"
                              disabled={!canDispatch}
                              onClick={() => onStartEndlessDispatch?.(mission, selectedApproach)}
                              className={`min-h-[44px] min-w-[44px] rounded-lg px-3 py-1.5 text-xs font-bold transition shrink-0 ${
                                canDispatch
                                  ? 'bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 cursor-pointer shadow-sm'
                                  : 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed'
                              }`}
                            >
                              {activeDispatch ? 'در حال اعزام...' : 'اعزام شکارچیان'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* قراردادهای کلاسیک انجمن (برای سوابق روزانه) */}
                  {contracts.length > 0 && (
                    <div className="pt-2 border-t border-amber-500/15 space-y-1.5">
                      <div className="text-[11px] font-bold text-slate-400">
                        قراردادهای ثابت تالار (سریع):
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {contracts.map((contract) => {
                          const isDone = completedSet.has(contract.id);
                          const reqRankIdx = RANK_ORDER.indexOf(contract.requiredRank);
                          const hasRank = currentRankIndex >= reqRankIdx;
                          const hasPower = safePower >= contract.difficultyPower;
                          const canRun = hasRank && hasPower;
                          const rankBadge = RANK_COLOR_MAP[contract.requiredRank];

                          return (
                            <div
                              key={contract.id}
                              className="flex flex-col justify-between gap-2 rounded-xl bg-[#1e1510] border border-amber-500/20 p-2.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${rankBadge.badgeClass}`}
                                    >
                                      رتبه {contract.requiredRank}
                                    </span>
                                    <h3 className="text-xs font-bold text-amber-100">
                                      {contract.titleFa}
                                    </h3>
                                  </div>
                                  <p className="text-[11px] text-slate-300 mt-0.5">
                                    هدف: <strong className="text-amber-300">{contract.targetCreatureFa}</strong> • قدرت لازم:{' '}
                                    <span className={hasPower ? 'text-emerald-300 font-semibold' : 'text-rose-400 font-semibold'}>
                                      {contract.difficultyPower.toLocaleString('fa-IR')}
                                    </span>
                                  </p>
                                </div>
                                {isDone && (
                                  <span className="rounded-lg bg-emerald-950/90 border border-emerald-500/40 px-2 py-0.5 text-[10px] font-bold text-emerald-300 shrink-0">
                                    تکمیل‌شده
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center justify-between gap-2 pt-1 border-t border-amber-500/15">
                                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                  <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                                    <Coins className="w-3 h-3" />+{contract.goldReward.toLocaleString('fa-IR')} طلا
                                  </span>
                                  <span className="inline-flex items-center gap-1 text-cyan-300 font-semibold">
                                    <Sparkles className="w-3 h-3" />+{contract.manaStoneReward.toLocaleString('fa-IR')} مانا
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  disabled={!canRun}
                                  onClick={() => onAcceptAndRunContract(contract)}
                                  className={`min-h-[44px] min-w-[44px] rounded-lg px-2.5 py-1 text-xs font-bold transition shrink-0 ${
                                    canRun
                                      ? 'bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 cursor-pointer shadow-sm'
                                      : 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed'
                                  }`}
                                >
                                  {!hasRank
                                    ? `نیاز رتبه ${contract.requiredRank}`
                                    : !hasPower
                                      ? 'قدرت ناکافی'
                                      : 'شروع شکار'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: آموزش مهارت */}
              {activeTab === 'training' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {trainings.map((skill) => {
                    const isTrained = trainedSet.has(skill.id);
                    const canAfford = safeGold >= skill.goldCost && !isTrained;

                    return (
                      <div
                        key={skill.id}
                        className="flex flex-col justify-between gap-2 rounded-xl bg-[#241913] border border-sky-500/25 p-2.5"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-xs font-bold text-sky-200">{skill.titleFa}</h3>
                            <span className="text-[11px] font-bold text-amber-300">
                              {skill.goldCost.toLocaleString('fa-IR')} طلا
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-300 mt-0.5">{skill.shortEffectFa}</p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-sky-500/15">
                          <div className="flex items-center gap-2 text-[11px]">
                            <span className="text-rose-300 font-semibold">
                              +{skill.attackBonus.toLocaleString('fa-IR')} حمله
                            </span>
                            <span className="text-sky-300 font-semibold">
                              +{skill.defenseBonus.toLocaleString('fa-IR')} دفاع
                            </span>
                          </div>

                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => onTrainSkill(skill)}
                            className={`rounded-lg px-2.5 py-1 text-xs font-bold transition shrink-0 ${
                              isTrained
                                ? 'bg-emerald-950/90 text-emerald-300 border border-emerald-500/40 cursor-default'
                                : canAfford
                                  ? 'bg-sky-400 hover:bg-sky-300 active:scale-95 text-slate-950 cursor-pointer shadow-sm'
                                  : 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed'
                            }`}
                          >
                            {isTrained ? 'آموخته‌شده' : canAfford ? 'آموزش فن' : 'طلای ناکافی'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* TAB 3: رتبه‌بندی F تا S */}
              {activeTab === 'ranks' && (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#241913] border border-amber-500/30 px-3 py-2">
                    <div className="flex items-center gap-2">
                      <Flame className="w-4 h-4 text-amber-400 shrink-0" />
                      <span className="text-xs font-bold text-amber-100">
                        {rankInfo.titleFa}
                      </span>
                    </div>
                    <div className="text-xs text-amber-200">
                      {rankInfo.nextRankXp !== null ? (
                        <span>
                          پیشرفت تا رتبه بعدی: <strong>{rankInfo.progressPct.toLocaleString('fa-IR')}٪</strong> ({safeXp.toLocaleString('fa-IR')} /{' '}
                          {rankInfo.nextRankXp.toLocaleString('fa-IR')} XP)
                        </span>
                      ) : (
                        <span className="text-yellow-300 font-bold">بالاترین رتبه اسطوره‌ای (S-Rank)</span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-7 gap-1.5">
                    {RANK_ORDER.map((rTier, idx) => {
                      const spec = RANK_COLOR_MAP[rTier];
                      const isCurrent = rTier === rankInfo.rank;
                      const isUnlocked = idx <= currentRankIndex;

                      return (
                        <div
                          key={rTier}
                          className={`flex flex-col items-center justify-center rounded-xl border p-2 text-center transition ${
                            isCurrent
                              ? `${spec.badgeClass} ring-2 ring-amber-400/70`
                              : isUnlocked
                                ? 'bg-[#241913] border-amber-500/25 text-slate-200'
                                : 'bg-[#17100c] border-slate-800 text-slate-500'
                          }`}
                        >
                          <span className="text-sm font-black">رتبه {rTier}</span>
                          <span className="text-[10px] mt-0.5 line-clamp-1">{spec.labelFa}</span>
                          <span className="text-[10px] opacity-80 mt-0.5">
                            {spec.minXp.toLocaleString('fa-IR')}+ XP
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default HunterGuild3D;
