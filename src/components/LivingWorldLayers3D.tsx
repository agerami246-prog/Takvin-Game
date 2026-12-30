import React, { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { GraphicsQualityMode, SeedSkin } from '../types/game';
import type { GraphicsQuality } from '../utils/graphicsProfile';
import { resolveLivingWorldLayerBudget } from '../utils/deviceTierEngine';
import {
  computeObstacleAvoidanceSteer,
  resolveCircleCollisions,
  type CollisionCircle,
} from '../utils/worldPhysics3D';
import {
  RaceAvatar3D,
  resolveRaceArchetype,
  type AvatarActivityMode,
  type CarryPropKind,
  type RaceArchetype,
  type UnderwaterAvatarForm,
} from './RaceAvatar3D';
import type { SelectedCreatureInfo } from './PlanetWildlife3D';
import {
  classifyCrowdEntityLod,
  resolveCrowdThermalBatchPolicy,
  writeInstanceTransformMatrixInPlace,
  type CrowdMatrixWriteBuffer,
} from '../utils/crowdInstancedLodEngine';
import {
  createWorldChunkStreamingController,
  worldPosToChunkCoord,
  type WorldChunkStreamingController,
} from '../utils/worldChunkStreamingLodEngine';
import type { ThermalPresetId } from '../utils/thermalPerformanceEngine';
import {
  applyLivingWindShaderToMaterial,
  createLivingWindController,
  disposeLivingWindMaterial,
  shouldEnableLivingWindShader,
  type LivingWindController,
} from '../utils/livingWindShader';
import {
  LAND_DRY_CLEARANCE,
  computeUnderwaterCitadelPlacement,
  computeWingedHoverAltitude,
  isDryLandPosition,
  isWingedOrAerialRaceId,
} from '../utils/worldWaterBehaviorHelpers';

export interface MercenarySquadInfo {
  id: string;
  guildName: string;
  raceName: string;
  archetypeLabel: string;
  bannerColor: string;
  primaryColor: string;
  accentColor: string;
  memberCount: number;
  goldCost: number;
  powerBonus: number;
  soldiersBonus: number;
  activityLabel: string;
  isHired: boolean;
  position: [number, number, number];
}

export interface UnderwaterHubPlacement {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
}

export interface LivingWorldCityAnchor {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
}

export interface LivingWorldLayers3DProps {
  planetId: string;
  seedSkin: SeedSkin;
  race?: string;
  oceanLevel: number;
  cityPlacements?: ReadonlyArray<LivingWorldCityAnchor>;
  villageOrigin: [number, number];
  villageGroundY: number;
  getGroundY: (x: number, z: number) => number;
  prefersReducedMotion: boolean;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  timeOfDayRef?: React.MutableRefObject<number>;
  timeOfDay?: number;
  graphicsQuality: GraphicsQualityMode | GraphicsQuality;
  thermalPresetId?: ThermalPresetId;
  obstacles?: ReadonlyArray<CollisionCircle>;
  hiredMercenaryIds?: ReadonlySet<string>;
  selectedCreatureId?: string | null;
  selectedCreaturePosRef?: React.MutableRefObject<THREE.Vector3 | null>;
  onSelectCreature?: (creature: SelectedCreatureInfo | null) => void;
  onSelectMercenary?: (squad: MercenarySquadInfo) => void;
  onUnderwaterHubsReady?: (hubs: ReadonlyArray<UnderwaterHubPlacement>) => void;
}

// ── Shared geography anchors mirroring Planet3D's deep oceans & major rivers ──
const DEEP_OCEAN_BASINS: ReadonlyArray<{
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  tint: string;
}> = [
  { id: 'atlantis_se', name: 'تمدن مرجانی جنوب‌شرق', x: 545, z: 585, radius: 240, tint: '#22d3ee' },
  { id: 'atlantis_nw', name: 'ارگ درخشان اقیانوس شمال‌غرب', x: -630, z: -260, radius: 245, tint: '#38bdf8' },
  { id: 'atlantis_sw', name: 'پناهگاه اعماق جنوب‌غرب', x: -685, z: 585, radius: 210, tint: '#2dd4bf' },
  { id: 'atlantis_ne', name: 'معبد مروارید شمال‌شرق', x: 750, z: -520, radius: 200, tint: '#67e8f9' },
];

const RIVER_CHANNEL_POLYLINES: ReadonlyArray<{
  id: string;
  name: string;
  points: ReadonlyArray<[number, number]>;
}> = [
  {
    id: 'emerald_river',
    name: 'رودخانه زمردین',
    points: [
      [306, -248],
      [272, -162],
      [245, -65],
      [252, 48],
      [286, 152],
      [314, 245],
      [386, 368],
      [462, 472],
      [525, 558],
    ],
  },
  {
    id: 'silver_river',
    name: 'رودخانه نقره‌ای',
    points: [
      [-482, 134],
      [-425, 178],
      [-375, 225],
      [-430, 315],
      [-492, 412],
      [-566, 496],
      [-645, 566],
    ],
  },
];

// Deterministic PRNG for stable placements across renders
function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1337;
}

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function normalizeAngleDelta(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Procedural metallic sword draw SFX on mercenary click (zero external audio files)
function playMercenarySwordSfx(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(1480, now + 0.14);
    osc2.frequency.setValueAtTime(1040, now);
    osc2.frequency.exponentialRampToValueAtTime(2200, now + 0.18);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.28);

    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.3);
    osc2.stop(now + 0.3);
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 380);
  } catch {
    // Ignore autoplay-blocked audio context
  }
}

// Find guaranteed dry land point near (baseX, baseZ)
function findDryLandSpot(
  baseX: number,
  baseZ: number,
  oceanLevel: number,
  getGroundY: (x: number, z: number) => number,
  minClearance = 2.8,
  maxRadius = 210,
): { x: number; y: number; z: number } {
  const isSafe = (x: number, z: number): number | null => {
    if (Math.abs(x) > 880 || Math.abs(z) > 880) return null;
    const y = getGroundY(x, z);
    if (y < oceanLevel + minClearance || y > 56) return null;
    // Check a small ring so buildings don't overhang water or steep cliffs
    const r = 8;
    const y1 = getGroundY(x + r, z);
    const y2 = getGroundY(x - r, z);
    const y3 = getGroundY(x, z + r);
    const y4 = getGroundY(x, z - r);
    if (Math.min(y1, y2, y3, y4) < oceanLevel + 1.4) return null;
    if (Math.max(Math.abs(y1 - y), Math.abs(y2 - y), Math.abs(y3 - y), Math.abs(y4 - y)) > 7.5) {
      return null;
    }
    return y;
  };

  const direct = isSafe(baseX, baseZ);
  if (direct !== null) return { x: baseX, y: direct, z: baseZ };

  for (let radius = 16; radius <= maxRadius; radius += 16) {
    for (let k = 0; k < 16; k += 1) {
      const a = (k / 16) * Math.PI * 2;
      const cx = baseX + Math.cos(a) * radius;
      const cz = baseZ + Math.sin(a) * radius;
      const cy = isSafe(cx, cz);
      if (cy !== null) return { x: cx, y: cy, z: cz };
    }
  }
  const fallbackY = Math.max(oceanLevel + 3, getGroundY(baseX, baseZ));
  return { x: baseX, y: fallbackY, z: baseZ };
}

// Reusable scratch objects (zero allocations in useFrame)
const _tmpObj = new THREE.Object3D();
const _tmpColor = new THREE.Color();
const _tmpPos = new THREE.Vector3();
const _tmpAhead = new THREE.Vector3();
const _selectedCreaturePosScratch = new THREE.Vector3();

function writeSelectedCreaturePos(
  ref: React.MutableRefObject<THREE.Vector3 | null> | undefined,
  x: number,
  y: number,
  z: number,
): void {
  if (!ref) return;
  if (!ref.current) {
    ref.current = _selectedCreaturePosScratch.set(x, y, z);
  } else {
    ref.current.set(x, y, z);
  }
}

// ============================================================================
// 1. LAND LAYER: CARAVANSERAIS, MERCENARIES & DAILY-LIFE CITIZENS
// ============================================================================

interface CaravanseraiHub {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  minePos: [number, number, number];
  farmPos: [number, number, number];
  bannerColor: string;
}

interface MercenaryGuildConfig {
  id: string;
  guildName: string;
  raceName: string;
  archetype: RaceArchetype;
  archetypeLabel: string;
  bannerColor: string;
  primaryColor: string;
  accentColor: string;
  goldCost: number;
  powerBonus: number;
  soldiersBonus: number;
  memberCount: number;
}

const MERCENARY_GUILDS: readonly MercenaryGuildConfig[] = [
  {
    id: 'merc_golden_blade',
    guildName: 'نگهبانان تیغ زرین',
    raceName: 'شوالیه‌های آزاد',
    archetype: 'human',
    archetypeLabel: 'مزدوران شمشیرزن',
    bannerColor: '#eab308',
    primaryColor: '#b91c1c',
    accentColor: '#facc15',
    goldCost: 180,
    powerBonus: 35,
    soldiersBonus: 3,
    memberCount: 4,
  },
  {
    id: 'merc_iron_wolves',
    guildName: 'گرگ‌های آهنین کاروانسرا',
    raceName: 'اورک‌های آهنین',
    archetype: 'orc',
    archetypeLabel: 'جنگجویان سنگین‌زره',
    bannerColor: '#f97316',
    primaryColor: '#57534e',
    accentColor: '#fb923c',
    goldCost: 240,
    powerBonus: 48,
    soldiersBonus: 4,
    memberCount: 4,
  },
  {
    id: 'merc_silver_shadow',
    guildName: 'تیراندازان سایه نقره‌ای',
    raceName: 'الف‌های گشت‌زن',
    archetype: 'elf',
    archetypeLabel: 'دیده‌بانان چابک',
    bannerColor: '#10b981',
    primaryColor: '#065f46',
    accentColor: '#34d399',
    goldCost: 210,
    powerBonus: 42,
    soldiersBonus: 3,
    memberCount: 3,
  },
  {
    id: 'merc_chrome_legion',
    guildName: 'لژیون کروم مزدور',
    raceName: 'سایبورگ‌های تهاجمی',
    archetype: 'cyborg',
    archetypeLabel: 'کماندوهای زرهی',
    bannerColor: '#38bdf8',
    primaryColor: '#1e293b',
    accentColor: '#38bdf8',
    goldCost: 310,
    powerBonus: 65,
    soldiersBonus: 5,
    memberCount: 4,
  },
];

interface MercenaryAgentSim {
  id: string;
  squadId: string;
  guildIndex: number;
  hubIndex: number;
  roleKind: 'spar_a' | 'spar_b' | 'patrol';
  archetype: RaceArchetype;
  primaryColor: string;
  accentColor: string;
  bannerColor: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  speed: number;
  phase: number;
  patrolRadius: number;
  patrolAngle: number;
  anchorX: number;
  anchorZ: number;
  motionState: {
    isResting: boolean;
    activity: AvatarActivityMode;
    carryProp: CarryPropKind;
  };
}

interface DailyCitizenSim {
  id: string;
  name: string;
  raceLabel: string;
  jobKind: 'miner' | 'farmer' | 'porter' | 'stroller';
  jobLabel: string;
  archetype: RaceArchetype;
  primaryColor: string;
  accentColor: string;
  hubX: number;
  hubZ: number;
  workX: number;
  workZ: number;
  homeX: number;
  homeZ: number;
  x: number;
  y: number;
  z: number;
  rotY: number;
  speed: number;
  phase: number;
  cycleTimer: number;
  subStage: 'to_work' | 'working' | 'to_hub' | 'unloading';
  motionState: {
    isResting: boolean;
    activity: AvatarActivityMode;
    carryProp: CarryPropKind;
  };
}

const CITIZEN_RACE_POOL: ReadonlyArray<{
  archetype: RaceArchetype;
  raceLabel: string;
  primary: string;
  accent: string;
}> = [
  { archetype: 'human', raceLabel: 'انسان شهروند', primary: '#2563eb', accent: '#f59e0b' },
  { archetype: 'elf', raceLabel: 'الف جنگل‌بان', primary: '#059669', accent: '#a7f3d0' },
  { archetype: 'orc', raceLabel: 'دورف معدن‌چی', primary: '#b45309', accent: '#fbbf24' },
  { archetype: 'orc', raceLabel: 'اورک آهنگر', primary: '#65a30d', accent: '#d97706' },
  { archetype: 'alien', raceLabel: 'بلورین کارگر', primary: '#0891b2', accent: '#67e8f9' },
  { archetype: 'angel', raceLabel: 'فرشته نگهبان', primary: '#eab308', accent: '#fef08a' },
  { archetype: 'cyborg', raceLabel: 'سایبورگ مهندس', primary: '#475569', accent: '#38bdf8' },
  { archetype: 'dragon', raceLabel: 'اژدهازاده صنعتگر', primary: '#dc2626', accent: '#fbbf24' },
];

const CaravanseraiCompound3D = memo<{
  hub: CaravanseraiHub;
  isHighQuality: boolean;
  isLowSafeMode: boolean;
  graphicsQuality: GraphicsQualityMode | GraphicsQuality;
  prefersReducedMotion: boolean;
  timeOfDayRef?: React.MutableRefObject<number>;
}>(({ hub, isHighQuality, isLowSafeMode, graphicsQuality, prefersReducedMotion, timeOfDayRef }) => {
  const fireRef = useRef<THREE.Mesh>(null);
  const fireLightRef = useRef<THREE.PointLight>(null);
  const flagRef = useRef<THREE.Mesh>(null);
  const mineGlowRef = useRef<THREE.Mesh>(null);
  const windControllerRef = useRef<LivingWindController | null>(null);
  if (!windControllerRef.current) {
    windControllerRef.current = createLivingWindController(0.45);
  }
  const flagWindEnabled = shouldEnableLivingWindShader(
    graphicsQuality,
    isLowSafeMode,
    prefersReducedMotion,
  );
  const flagMaterial = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      color: hub.bannerColor,
      emissive: hub.bannerColor,
      emissiveIntensity: 0.25,
      roughness: 0.65,
    });
    const ctrl = windControllerRef.current;
    if (ctrl) {
      applyLivingWindShaderToMaterial(mat, ctrl, {
        mode: 'flag',
        enabled: flagWindEnabled,
        enableSss: flagWindEnabled && graphicsQuality !== 'low' && !isLowSafeMode,
        baseOffset: -1.4,
        topOffset: 1.4,
        amplitude: 0.24,
      });
    }
    return mat;
  }, [hub.bannerColor, flagWindEnabled, graphicsQuality, isLowSafeMode]);

  useEffect(() => {
    return () => {
      disposeLivingWindMaterial(flagMaterial);
    };
  }, [flagMaterial]);

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    const hour = timeOfDayRef ? timeOfDayRef.current : 10;
    const isNight = hour >= 19.5 || hour < 5.5;
    if (windControllerRef.current) {
      windControllerRef.current.update(delta, {
        prefersReducedMotion,
        enabled: flagWindEnabled,
        windStrength: 0.45,
      });
    }
    if (fireRef.current) {
      const flicker = prefersReducedMotion ? 1 : 0.88 + Math.sin(t * 11 + hub.x) * 0.18;
      fireRef.current.scale.set(flicker, flicker * (isNight ? 1.25 : 0.85), flicker);
    }
    if (fireLightRef.current) {
      fireLightRef.current.intensity = isNight ? 3.2 : 0.7;
    }
    if (flagRef.current && !prefersReducedMotion) {
      flagRef.current.rotation.y = flagWindEnabled
        ? Math.sin(t * 1.4 + hub.z * 0.1) * 0.1
        : Math.sin(t * 3.6 + hub.z * 0.1) * 0.24;
    }
    if (mineGlowRef.current && !prefersReducedMotion) {
      const mat = mineGlowRef.current.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 0.75 + Math.sin(t * 2.4 + hub.x) * 0.25;
    }
  });

  const relMineX = hub.minePos[0] - hub.x;
  const relMineY = hub.minePos[1] - hub.y;
  const relMineZ = hub.minePos[2] - hub.z;
  const relFarmX = hub.farmPos[0] - hub.x;
  const relFarmY = hub.farmPos[1] - hub.y;
  const relFarmZ = hub.farmPos[2] - hub.z;

  return (
    <group position={[hub.x, hub.y, hub.z]}>
      {/* Main Caravanserai Courtyard & Inn */}
      <group rotation={[0, hub.rotY, 0]}>
        {/* Grounded stone foundation extending below terrain to prevent floating */}
        <mesh position={[0, -1.6, 0]} receiveShadow={isHighQuality}>
          <boxGeometry args={[20, 3.8, 17]} />
          <meshStandardMaterial color="#78716c" roughness={0.92} flatShading />
        </mesh>
        {/* Warm cobbled courtyard floor */}
        <mesh position={[0, 0.34, 0]} receiveShadow={isHighQuality}>
          <boxGeometry args={[18.6, 0.16, 15.6]} />
          <meshStandardMaterial color="#d6c5a7" roughness={0.9} />
        </mesh>

        {/* Back Caravanserai Hall */}
        <mesh position={[0, 2.5, -5.6]} castShadow={isHighQuality} receiveShadow={isHighQuality}>
          <boxGeometry args={[17.2, 4.4, 4.2]} />
          <meshStandardMaterial color="#c9b392" roughness={0.85} />
        </mesh>
        {/* Terracotta sloped roof */}
        <mesh position={[0, 5.2, -5.6]} castShadow={isHighQuality}>
          <boxGeometry args={[18.2, 1.1, 5.0]} />
          <meshStandardMaterial color="#9a3412" roughness={0.78} flatShading />
        </mesh>
        {/* Side arcade wings */}
        {([-7.4, 7.4] as const).map((wx, idx) => (
          <group key={idx} position={[wx, 2.0, 0.8]}>
            <mesh castShadow={isHighQuality} receiveShadow={isHighQuality}>
              <boxGeometry args={[2.8, 3.4, 10.6]} />
              <meshStandardMaterial color="#b89f7d" roughness={0.86} />
            </mesh>
            <mesh position={[0, 2.0, 0]} castShadow={isHighQuality}>
              <boxGeometry args={[3.3, 0.8, 11.2]} />
              <meshStandardMaterial color="#9a3412" roughness={0.78} />
            </mesh>
          </group>
        ))}

        {/* Front Grand Arched Gate Pillars & Banner */}
        {([-3.8, 3.8] as const).map((px, idx) => (
          <mesh key={idx} position={[px, 2.8, 7.2]} castShadow={isHighQuality}>
            <boxGeometry args={[1.8, 5.2, 1.8]} />
            <meshStandardMaterial color="#a89070" roughness={0.85} />
          </mesh>
        ))}
        <mesh position={[0, 5.1, 7.2]} castShadow={isHighQuality}>
          <boxGeometry args={[9.6, 1.3, 2.0]} />
          <meshStandardMaterial color="#8c7355" roughness={0.84} />
        </mesh>

        {/* Tall Mercenary Guild Flagpole */}
        <group position={[5.6, 0.4, 7.2]}>
          <mesh position={[0, 4.8, 0]} castShadow={isHighQuality}>
            <cylinderGeometry args={[0.14, 0.18, 9.6, 6]} />
            <meshStandardMaterial color="#44403c" roughness={0.6} metalness={0.4} />
          </mesh>
          <mesh position={[0, 9.75, 0]}>
            <sphereGeometry args={[0.28, 8, 6]} />
            <meshStandardMaterial color="#facc15" metalness={0.75} roughness={0.25} />
          </mesh>
          <mesh
            ref={flagRef}
            position={[1.45, 8.3, 0]}
            castShadow={isHighQuality}
            material={flagMaterial}
          >
            <boxGeometry args={[2.8, 1.5, 0.08, flagWindEnabled ? 6 : 1, 1, 1]} />
          </mesh>
        </group>

        {/* Central Courtyard Campfire / Brazier */}
        <group position={[0, 0.45, 0.5]}>
          <mesh position={[0, 0.25, 0]}>
            <cylinderGeometry args={[1.35, 1.6, 0.5, 8]} />
            <meshStandardMaterial color="#57534e" roughness={0.9} flatShading />
          </mesh>
          <mesh ref={fireRef} position={[0, 1.05, 0]}>
            <coneGeometry args={[0.78, 1.75, 6]} />
            <meshStandardMaterial
              color="#fb923c"
              emissive="#f97316"
              emissiveIntensity={1.65}
              roughness={0.4}
            />
          </mesh>
          {isHighQuality && (
            <pointLight
              ref={fireLightRef}
              position={[0, 2.6, 0]}
              color="#fb923c"
              intensity={1.5}
              distance={42}
              decay={2}
            />
          )}
        </group>

        {/* Weapon Rack & Training Dummy in Courtyard */}
        <group position={[-4.2, 0.45, 2.6]}>
          <mesh position={[0, 1.1, 0]}>
            <cylinderGeometry args={[0.22, 0.28, 2.2, 6]} />
            <meshStandardMaterial color="#78350f" roughness={0.88} />
          </mesh>
          <mesh position={[0, 1.65, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.16, 0.16, 1.7, 6]} />
            <meshStandardMaterial color="#92400e" roughness={0.88} />
          </mesh>
          <mesh position={[0, 1.75, 0]}>
            <cylinderGeometry args={[0.45, 0.48, 0.9, 7]} />
            <meshStandardMaterial color="#eab308" roughness={0.92} />
          </mesh>
        </group>

        {/* Trade Wagon & Crates */}
        <group position={[4.5, 0.45, -1.2]}>
          <mesh position={[0, 0.9, 0]} castShadow={isHighQuality}>
            <boxGeometry args={[2.6, 1.1, 1.6]} />
            <meshStandardMaterial color="#92400e" roughness={0.85} />
          </mesh>
          <mesh position={[0, 1.85, 0]} castShadow={isHighQuality}>
            <cylinderGeometry args={[0.85, 0.85, 2.5, 8, 1, false, 0, Math.PI]} />
            <meshStandardMaterial color="#f5f0e1" roughness={0.88} />
          </mesh>
        </group>
      </group>

      {/* Nearby Procedural Ore Mine Portal */}
      <group position={[relMineX, relMineY, relMineZ]}>
        <mesh position={[0, 2.1, 0]} castShadow={isHighQuality}>
          <dodecahedronGeometry args={[3.4, 0]} />
          <meshStandardMaterial color="#475569" roughness={0.94} flatShading />
        </mesh>
        <mesh position={[0, 1.4, 2.3]}>
          <boxGeometry args={[2.4, 2.6, 1.1]} />
          <meshStandardMaterial color="#0f172a" roughness={0.96} />
        </mesh>
        {/* Timber support beams */}
        <mesh position={[-1.25, 1.45, 2.75]}>
          <boxGeometry args={[0.36, 2.8, 0.36]} />
          <meshStandardMaterial color="#78350f" roughness={0.88} />
        </mesh>
        <mesh position={[1.25, 1.45, 2.75]}>
          <boxGeometry args={[0.36, 2.8, 0.36]} />
          <meshStandardMaterial color="#78350f" roughness={0.88} />
        </mesh>
        <mesh position={[0, 2.8, 2.75]}>
          <boxGeometry args={[3.1, 0.38, 0.44]} />
          <meshStandardMaterial color="#78350f" roughness={0.88} />
        </mesh>
        {/* Glowing ore crystals */}
        <mesh ref={mineGlowRef} position={[2.2, 0.9, 1.9]} rotation={[0.2, 0.4, -0.25]}>
          <octahedronGeometry args={[0.85, 0]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#0284c7"
            emissiveIntensity={0.85}
            roughness={0.2}
            metalness={0.5}
          />
        </mesh>
      </group>

      {/* Nearby Procedural Golden Crop Field & Depot */}
      <group position={[relFarmX, relFarmY, relFarmZ]}>
        <mesh position={[0, -0.5, 0]} receiveShadow={isHighQuality}>
          <boxGeometry args={[9.5, 1.4, 7.6]} />
          <meshStandardMaterial color="#5c4028" roughness={0.95} />
        </mesh>
        {/* Rows of golden wheat */}
        {([-2.4, -0.8, 0.8, 2.4] as const).map((rz, idx) => (
          <mesh key={idx} position={[0, 0.62, rz]}>
            <boxGeometry args={[8.2, 0.9, 0.85]} />
            <meshStandardMaterial color="#eab308" roughness={0.88} />
          </mesh>
        ))}
      </group>
    </group>
  );
});
CaravanseraiCompound3D.displayName = 'CaravanseraiCompound3D';

const LivingWorldLandLayer = memo<{
  planetId: string;
  seedSkin: SeedSkin;
  race?: string;
  oceanLevel: number;
  cityPlacements?: ReadonlyArray<LivingWorldCityAnchor>;
  villageOrigin: [number, number];
  getGroundY: (x: number, z: number) => number;
  prefersReducedMotion: boolean;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  timeOfDayRef?: React.MutableRefObject<number>;
  timeOfDay?: number;
  graphicsQuality: GraphicsQualityMode | GraphicsQuality;
  thermalPresetId?: ThermalPresetId;
  obstacles?: ReadonlyArray<CollisionCircle>;
  hiredMercenaryIds?: ReadonlySet<string>;
  selectedCreatureId?: string | null;
  selectedCreaturePosRef?: React.MutableRefObject<THREE.Vector3 | null>;
  onSelectCreature?: (creature: SelectedCreatureInfo | null) => void;
  onSelectMercenary?: (squad: MercenarySquadInfo) => void;
}>(({
  planetId,
  seedSkin,
  race,
  oceanLevel,
  cityPlacements,
  villageOrigin,
  getGroundY,
  prefersReducedMotion,
  focusTargetRef,
  timeOfDayRef,
  timeOfDay,
  graphicsQuality,
  thermalPresetId,
  obstacles,
  hiredMercenaryIds,
  selectedCreatureId,
  selectedCreaturePosRef,
  onSelectCreature,
  onSelectMercenary,
}) => {
  const layerBudget = useMemo(
    () => resolveLivingWorldLayerBudget(graphicsQuality, thermalPresetId),
    [graphicsQuality, thermalPresetId],
  );
  const isHighQuality = graphicsQuality === 'high' && layerBudget.enableShadows;
  const crowdPolicy = useMemo(
    () => resolveCrowdThermalBatchPolicy(thermalPresetId),
    [thermalPresetId],
  );
  const primaryArchetype = useMemo(
    () => resolveRaceArchetype(race),
    [race],
  );

  // Build 4 Caravanserai hubs on guaranteed dry land near player village & native cities
  const caravanserais = useMemo<CaravanseraiHub[]>(() => {
    const rng = createRng(hashSeed(`${planetId}_caravanserai_v1`));
    const rawAnchors: Array<{ name: string; x: number; z: number; banner: string }> = [
      {
        name: 'کاروانسرای دروازه جنوب',
        x: villageOrigin[0] + 108,
        z: villageOrigin[1] - 78,
        banner: MERCENARY_GUILDS[0].bannerColor,
      },
    ];

    if (cityPlacements && cityPlacements.length > 0) {
      for (let i = 0; i < Math.min(3, cityPlacements.length); i += 1) {
        const c = cityPlacements[i];
        const angle = rng() * Math.PI * 2;
        rawAnchors.push({
          name: `کاروانسرای ${c.name}`,
          x: c.x + Math.cos(angle) * 78,
          z: c.z + Math.sin(angle) * 78,
          banner: MERCENARY_GUILDS[(i + 1) % MERCENARY_GUILDS.length].bannerColor,
        });
      }
    }

    const fallbacks: Array<{ name: string; x: number; z: number; banner: string }> = [
      { name: 'کاروانسرای جاده شرق', x: 185, z: 225, banner: MERCENARY_GUILDS[1].bannerColor },
      { name: 'کاروانسرای جنگل غرب', x: -245, z: 345, banner: MERCENARY_GUILDS[2].bannerColor },
      { name: 'کاروانسرای کوهپایه شمال', x: -65, z: -265, banner: MERCENARY_GUILDS[3].bannerColor },
    ];
    let fbIdx = 0;
    while (rawAnchors.length < 4 && fbIdx < fallbacks.length) {
      rawAnchors.push(fallbacks[fbIdx]);
      fbIdx += 1;
    }

    return rawAnchors.slice(0, layerBudget.maxCaravanseraiHubs).map((raw, idx) => {
      const spot = findDryLandSpot(raw.x, raw.z, oceanLevel, getGroundY, 3.0);
      const mineSpot = findDryLandSpot(spot.x + 28, spot.z - 22, oceanLevel, getGroundY, 2.5, 70);
      const farmSpot = findDryLandSpot(spot.x - 26, spot.z + 20, oceanLevel, getGroundY, 2.5, 70);
      return {
        id: `caravanserai_${idx}`,
        name: raw.name,
        x: spot.x,
        y: spot.y,
        z: spot.z,
        rotY: (idx * 1.15) % (Math.PI * 2),
        minePos: [mineSpot.x, mineSpot.y, mineSpot.z],
        farmPos: [farmSpot.x, farmSpot.y, farmSpot.z],
        bannerColor: raw.banner,
      };
    });
  }, [planetId, villageOrigin, cityPlacements, oceanLevel, getGroundY, layerBudget.maxCaravanseraiHubs]);

  // Mercenary agents across the active guilds
  const mercenaries = useMemo<MercenaryAgentSim[]>(() => {
    const list: MercenaryAgentSim[] = [];
    caravanserais.forEach((hub, hIdx) => {
      const guild = MERCENARY_GUILDS[hIdx % MERCENARY_GUILDS.length];
      const memberLimit = Math.min(guild.memberCount, layerBudget.maxMercenariesPerGuild);
      for (let m = 0; m < memberLimit; m += 1) {
        const isSparA = m === 0;
        const isSparB = m === 1;
        const roleKind: MercenaryAgentSim['roleKind'] = isSparA
          ? 'spar_a'
          : isSparB
            ? 'spar_b'
            : 'patrol';
        const sparOffset = isSparA ? -2.1 : isSparB ? 2.1 : 0;
        const patrolAngle = (m / Math.max(1, memberLimit)) * Math.PI * 2;
        const patrolRadius = 15 + (m % 2) * 8;
        const startX =
          roleKind === 'patrol'
            ? hub.x + Math.cos(patrolAngle) * patrolRadius
            : hub.x + sparOffset;
        const startZ =
          roleKind === 'patrol'
            ? hub.z + Math.sin(patrolAngle) * patrolRadius
            : hub.z + 11.5;
        const startY = Math.max(oceanLevel + 1.5, getGroundY(startX, startZ));

        list.push({
          id: `${guild.id}_m${m}`,
          squadId: guild.id,
          guildIndex: hIdx % MERCENARY_GUILDS.length,
          hubIndex: hIdx,
          roleKind,
          archetype: guild.archetype,
          primaryColor: guild.primaryColor,
          accentColor: guild.accentColor,
          bannerColor: guild.bannerColor,
          x: startX,
          y: startY,
          z: startZ,
          rotY: isSparA ? Math.PI * 0.5 : isSparB ? -Math.PI * 0.5 : patrolAngle,
          speed: 5.4 + (m % 3) * 0.65,
          phase: hIdx * 1.9 + m * 1.37,
          patrolRadius,
          patrolAngle,
          anchorX: hub.x,
          anchorZ: hub.z,
          motionState: {
            isResting: false,
            activity: roleKind === 'patrol' ? 'patrol' : 'sword_training',
            carryProp: 'none',
          },
        });
      }
    });
    return list;
  }, [caravanserais, oceanLevel, getGroundY, layerBudget.maxMercenariesPerGuild]);

  // Multi-race daily life citizens (miners, farmers, porters, street citizens)
  const citizens = useMemo<DailyCitizenSim[]>(() => {
    const rng = createRng(hashSeed(`${planetId}_daily_citizens_v1`));
    const list: DailyCitizenSim[] = [];
    const perHub = layerBudget.maxCitizensPerHub;
    const jobs: Array<{ kind: DailyCitizenSim['jobKind']; label: string }> = [
      { kind: 'miner', label: 'معدن‌چی در حال استخراج' },
      { kind: 'farmer', label: 'کشاورز در مزرعه' },
      { kind: 'porter', label: 'باربر کاروانسرا' },
      { kind: 'stroller', label: 'شهروند در خیابان' },
    ];

    caravanserais.forEach((hub, hIdx) => {
      for (let c = 0; c < perHub; c += 1) {
        const job = jobs[c % jobs.length];
        const raceEntry =
          c === 0
            ? {
                archetype: primaryArchetype,
                raceLabel: race || 'شهروند بومی',
                primary: seedSkin.primaryColor,
                accent: seedSkin.accentColor,
              }
            : CITIZEN_RACE_POOL[(hIdx * 3 + c) % CITIZEN_RACE_POOL.length];

        const workX =
          job.kind === 'miner'
            ? hub.minePos[0]
            : job.kind === 'farmer'
              ? hub.farmPos[0]
              : hub.x + (rng() - 0.5) * 34;
        const workZ =
          job.kind === 'miner'
            ? hub.minePos[2] + 3.2
            : job.kind === 'farmer'
              ? hub.farmPos[2]
              : hub.z + (rng() - 0.5) * 34;

        const homeAngle = (c / perHub) * Math.PI * 2;
        const homeX = hub.x + Math.cos(homeAngle) * 5.2;
        const homeZ = hub.z + Math.sin(homeAngle) * 4.2 + 0.5;
        const startX = THREE.MathUtils.lerp(homeX, workX, rng());
        const startZ = THREE.MathUtils.lerp(homeZ, workZ, rng());
        const startY = Math.max(oceanLevel + 1.4, getGroundY(startX, startZ));

        list.push({
          id: `living_citizen_${hIdx}_${c}`,
          name: `${raceEntry.raceLabel} #${hIdx * perHub + c + 1}`,
          raceLabel: raceEntry.raceLabel,
          jobKind: job.kind,
          jobLabel: job.label,
          archetype: raceEntry.archetype,
          primaryColor: raceEntry.primary,
          accentColor: raceEntry.accent,
          hubX: hub.x,
          hubZ: hub.z + 2.5,
          workX,
          workZ,
          homeX,
          homeZ,
          x: startX,
          y: startY,
          z: startZ,
          rotY: rng() * Math.PI * 2,
          speed: 3.6 + rng() * 1.4,
          phase: rng() * Math.PI * 2,
          cycleTimer: rng() * 5,
          subStage: c % 2 === 0 ? 'to_work' : 'working',
          motionState: {
            isResting: false,
            activity: 'walk',
            carryProp: 'none',
          },
        });
      }
    });
    return list;
  }, [
    planetId,
    caravanserais,
    layerBudget.maxCitizensPerHub,
    primaryArchetype,
    race,
    seedSkin.primaryColor,
    seedSkin.accentColor,
    oceanLevel,
    getGroundY,
  ]);

  const caravanseraiRefs = useRef<Array<THREE.Group | null>>([]);
  const mercRefs = useRef<Array<THREE.Group | null>>([]);
  const sparkRefs = useRef<Array<THREE.Mesh | null>>([]);
  const citizenRefs = useRef<Array<THREE.Group | null>>([]);

  const chunkControllerRef = useRef<WorldChunkStreamingController | null>(null);
  if (!chunkControllerRef.current) {
    chunkControllerRef.current = createWorldChunkStreamingController({
      presetId: thermalPresetId,
      worldRadiusChunks: 12,
    });
  }

  useEffect(() => {
    chunkControllerRef.current?.setThermalPreset(thermalPresetId);
  }, [thermalPresetId]);

  useEffect(() => {
    return () => {
      chunkControllerRef.current?.disposeAll();
      chunkControllerRef.current = null;
    };
  }, []);

  const caravanseraiChunks = useMemo(
    () => caravanserais.map((hub) => worldPosToChunkCoord(hub.x / 6, hub.z / 6, 32)),
    [caravanserais],
  );

  const handleClickMercenary = useCallback(
    (e: ThreeEvent<MouseEvent>, agent: MercenaryAgentSim) => {
      e.stopPropagation();
      playMercenarySwordSfx();
      const guild = MERCENARY_GUILDS[agent.guildIndex];
      const isHired = Boolean(hiredMercenaryIds?.has(guild.id));
      const activityLabel =
        agent.motionState.activity === 'sword_training'
          ? 'تمرین شمشیرزنی و رزم'
          : 'گشت‌زنی در اطراف شهر و کاروانسرا';
      onSelectMercenary?.({
        id: guild.id,
        guildName: guild.guildName,
        raceName: guild.raceName,
        archetypeLabel: guild.archetypeLabel,
        bannerColor: guild.bannerColor,
        primaryColor: guild.primaryColor,
        accentColor: guild.accentColor,
        memberCount: guild.memberCount,
        goldCost: guild.goldCost,
        powerBonus: guild.powerBonus,
        soldiersBonus: guild.soldiersBonus,
        activityLabel,
        isHired,
        position: [agent.x, agent.y, agent.z],
      });
    },
    [hiredMercenaryIds, onSelectMercenary],
  );

  const handleClickCitizen = useCallback(
    (e: ThreeEvent<MouseEvent>, c: DailyCitizenSim) => {
      e.stopPropagation();
      if (!onSelectCreature) return;
      if (selectedCreaturePosRef) {
        writeSelectedCreaturePos(selectedCreaturePosRef, c.x, c.y + 1.8, c.z);
      }
      const stateLabel =
        c.motionState.activity === 'sleep'
          ? 'استراحت شبانه کنار آتش'
          : c.motionState.activity === 'work'
            ? c.jobKind === 'miner'
              ? 'استخراج سنگ معدن'
              : 'برداشت محصول در مزرعه'
            : c.motionState.activity === 'carry'
              ? 'حمل بار به کاروانسرا و شهر'
              : 'تردد روزمره در خیابان';
      onSelectCreature({
        id: c.id,
        speciesId: `citizen_${c.archetype}`,
        name: c.name,
        speciesName: c.raceLabel,
        emoji: c.jobKind === 'miner' ? '⛏️' : c.jobKind === 'farmer' ? '🌾' : '🏛️',
        habitat: 'land',
        habitatLabel: 'خشکی و شهرها',
        biome: 'forest',
        biomeLabel: c.jobLabel,
        diet: 'omnivore',
        dietLabel: 'شهروند زنده سیاره',
        isDomestic: true,
        isTamed: false,
        isBaby: false,
        isHerdOutcast: false,
        socialStatusLabel: 'زندگی روزمره تمدن',
        state: c.motionState.activity === 'sleep' ? 'sleeping' : 'grazing',
        stateLabel,
        age: 26,
        maxAge: 85,
        ageYears: 26,
        maxAgeYears: 85,
        agePercent: 31,
        hunger: 18,
        satietyPercent: 82,
        worldScale: 3.4,
        position: [c.x, c.y, c.z],
      });
    },
    [onSelectCreature, selectedCreaturePosRef],
  );

  useFrame(({ clock, camera }, delta) => {
    const dt = Math.min(delta, 0.06);
    const t = clock.elapsedTime;
    const hour = timeOfDayRef ? timeOfDayRef.current : (timeOfDay ?? 10);
    const isNight = hour >= 20 || hour < 5;
    const obs = obstacles ?? [];
    const fx = focusTargetRef ? focusTargetRef.current.x : camera.position.x;
    const fz = focusTargetRef ? focusTargetRef.current.z : camera.position.z;
    const camScaledX = fx / 6;
    const camScaledZ = fz / 6;

    const chunkController = chunkControllerRef.current;
    if (chunkController) {
      chunkController.updateFocus(camScaledX, camScaledZ, { presetId: thermalPresetId });
      for (let h = 0; h < caravanserais.length; h += 1) {
        const hubGrp = caravanseraiRefs.current[h];
        const hubCoord = caravanseraiChunks[h];
        if (!hubGrp || !hubCoord) continue;
        const hubLod = chunkController.getChunkLod(hubCoord.cx, hubCoord.cz);
        const showHub = hubLod !== 'unloaded';
        if (hubGrp.visible !== showHub) {
          hubGrp.visible = showHub;
        }
      }
    }

    // 1. Update Mercenaries (sparring pairs + armed patrollers) with thermal soldier cap & distance LOD
    let activeSoldiers = 0;
    for (let i = 0; i < mercenaries.length; i += 1) {
      const m = mercenaries[i];
      const grp = mercRefs.current[i];
      if (!grp) continue;

      const lodTier = classifyCrowdEntityLod(
        m.x / 6,
        m.z / 6,
        camScaledX,
        camScaledZ,
        crowdPolicy,
      );
      const isHired = Boolean(hiredMercenaryIds?.has(m.squadId));
      const isVisible =
        isHired || (lodTier !== 'culled' && activeSoldiers < crowdPolicy.maxSoldiers);
      if (grp.visible !== isVisible) {
        grp.visible = isVisible;
      }
      if (!isVisible) continue;
      activeSoldiers += 1;

      if (m.roleKind === 'spar_a' || m.roleKind === 'spar_b') {
        m.motionState.activity = 'sword_training';
        m.motionState.isResting = false;
        m.motionState.carryProp = 'none';
        const lunge = prefersReducedMotion ? 0 : Math.sin(t * 3.8 + m.hubIndex) * 0.42;
        const sideSign = m.roleKind === 'spar_a' ? 1 : -1;
        m.x = m.anchorX - sideSign * (2.05 - lunge * sideSign * 0.4);
        m.z = m.anchorZ + 11.5;
        m.y = getGroundY(m.x, m.z);
        m.rotY = m.roleKind === 'spar_a' ? Math.PI * 0.5 : -Math.PI * 0.5;
      } else {
        m.motionState.activity = 'patrol';
        m.motionState.isResting = false;
        m.motionState.carryProp = 'none';
        if (!prefersReducedMotion) {
          m.patrolAngle += (dt * m.speed) / Math.max(8, m.patrolRadius);
          const targetX = m.anchorX + Math.cos(m.patrolAngle) * m.patrolRadius;
          const targetZ = m.anchorZ + Math.sin(m.patrolAngle) * m.patrolRadius;
          let vx = targetX - m.x;
          let vz = targetZ - m.z;
          const dist = Math.hypot(vx, vz) || 1;
          vx = (vx / dist) * m.speed;
          vz = (vz / dist) * m.speed;

          if (obs.length > 0 && lodTier !== 'far_billboard') {
            const steer = computeObstacleAvoidanceSteer(m.x, m.z, vx, vz, 1.4, obs);
            vx += steer.steerX * 6;
            vz += steer.steerZ * 6;
          }

          let nextX = m.x + vx * dt;
          let nextZ = m.z + vz * dt;
          if (obs.length > 0 && lodTier !== 'far_billboard') {
            const resolved = resolveCircleCollisions(nextX, nextZ, 1.2, obs);
            nextX = resolved.x;
            nextZ = resolved.z;
          }
          const nextY = getGroundY(nextX, nextZ);
          if (nextY >= oceanLevel + 1.1) {
            m.x = nextX;
            m.z = nextZ;
            m.y = nextY;
            const desiredRot = Math.atan2(vx, vz);
            m.rotY += normalizeAngleDelta(m.rotY, desiredRot) * Math.min(1, dt * 7);
          }
        }
      }

      grp.position.set(m.x, m.y, m.z);
      grp.rotation.y = m.rotY;
    }

    // Sword clash sparks between sparring mercenaries at each caravanserai
    for (let h = 0; h < caravanserais.length; h += 1) {
      const spark = sparkRefs.current[h];
      if (!spark) continue;
      const pulse = Math.pow(Math.max(0, Math.sin(t * 6.5 + h * 1.7)), 10);
      const scale = prefersReducedMotion ? 0.001 : Math.max(0.001, pulse * 1.35);
      spark.scale.setScalar(scale);
    }

    // 2. Update Daily-Life Citizens (work -> carry -> depot, and night sleep!) with thermal citizen cap & distance LOD
    let activeCitizens = 0;
    for (let i = 0; i < citizens.length; i += 1) {
      const c = citizens[i];
      const grp = citizenRefs.current[i];
      if (!grp) continue;

      const lodTier = classifyCrowdEntityLod(
        c.x / 6,
        c.z / 6,
        camScaledX,
        camScaledZ,
        crowdPolicy,
      );
      const isSelected = selectedCreatureId === c.id;
      const isVisible =
        isSelected || (lodTier !== 'culled' && activeCitizens < crowdPolicy.maxCitizens);
      if (grp.visible !== isVisible) {
        grp.visible = isVisible;
      }
      if (!isVisible) continue;
      activeCitizens += 1;

      if (isNight) {
        const dx = c.homeX - c.x;
        const dz = c.homeZ - c.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 1.2 && !prefersReducedMotion) {
          c.motionState.activity = 'walk';
          c.motionState.isResting = false;
          c.motionState.carryProp = 'none';
          const step = Math.min(dist, c.speed * dt);
          const nx = c.x + (dx / dist) * step;
          const nz = c.z + (dz / dist) * step;
          const ny = getGroundY(nx, nz);
          if (ny >= oceanLevel + 1.0) {
            c.x = nx;
            c.z = nz;
            c.y = ny;
          }
          c.rotY += normalizeAngleDelta(c.rotY, Math.atan2(dx, dz)) * Math.min(1, dt * 7);
        } else {
          c.motionState.activity = 'sleep';
          c.motionState.isResting = true;
          c.motionState.carryProp = 'none';
          c.y = getGroundY(c.x, c.z);
        }
      } else {
        c.motionState.isResting = false;
        c.cycleTimer += dt;

        if (c.jobKind === 'stroller') {
          c.motionState.activity = 'walk';
          c.motionState.carryProp = 'none';
          if (!prefersReducedMotion) {
            const ang = t * 0.24 + c.phase;
            const tx = c.hubX + Math.cos(ang) * 18 + Math.sin(ang * 2.1) * 4;
            const tz = c.hubZ + Math.sin(ang) * 16;
            const dx = tx - c.x;
            const dz = tz - c.z;
            const dist = Math.hypot(dx, dz) || 1;
            const step = Math.min(dist, c.speed * 0.78 * dt);
            const nx = c.x + (dx / dist) * step;
            const nz = c.z + (dz / dist) * step;
            const ny = getGroundY(nx, nz);
            if (ny >= oceanLevel + 1.0) {
              c.x = nx;
              c.z = nz;
              c.y = ny;
              c.rotY += normalizeAngleDelta(c.rotY, Math.atan2(dx, dz)) * Math.min(1, dt * 6);
            }
          }
        } else {
          // Miner / Farmer / Porter loop
          if (c.subStage === 'to_work') {
            c.motionState.activity = 'walk';
            c.motionState.carryProp = 'none';
            const dx = c.workX - c.x;
            const dz = c.workZ - c.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 1.8) {
              c.subStage = 'working';
              c.cycleTimer = 0;
            } else if (!prefersReducedMotion) {
              const step = Math.min(dist, c.speed * dt);
              const nx = c.x + (dx / dist) * step;
              const nz = c.z + (dz / dist) * step;
              const ny = getGroundY(nx, nz);
              if (ny >= oceanLevel + 1.0) {
                c.x = nx;
                c.z = nz;
                c.y = ny;
                c.rotY += normalizeAngleDelta(c.rotY, Math.atan2(dx, dz)) * Math.min(1, dt * 7);
              }
            }
          } else if (c.subStage === 'working') {
            c.motionState.activity = 'work';
            c.motionState.carryProp = 'none';
            if (c.cycleTimer > 5.2) {
              c.subStage = 'to_hub';
              c.cycleTimer = 0;
            }
          } else if (c.subStage === 'to_hub') {
            c.motionState.activity = 'carry';
            c.motionState.carryProp =
              c.jobKind === 'miner' ? 'ore' : c.jobKind === 'farmer' ? 'wheat' : 'crate';
            const dx = c.hubX - c.x;
            const dz = c.hubZ - c.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 2.2) {
              c.subStage = 'unloading';
              c.cycleTimer = 0;
            } else if (!prefersReducedMotion) {
              const step = Math.min(dist, c.speed * 0.85 * dt);
              const nx = c.x + (dx / dist) * step;
              const nz = c.z + (dz / dist) * step;
              const ny = getGroundY(nx, nz);
              if (ny >= oceanLevel + 1.0) {
                c.x = nx;
                c.z = nz;
                c.y = ny;
                c.rotY += normalizeAngleDelta(c.rotY, Math.atan2(dx, dz)) * Math.min(1, dt * 7);
              }
            }
          } else {
            c.motionState.activity = 'idle';
            c.motionState.carryProp = 'none';
            if (c.cycleTimer > 2.2) {
              c.subStage = 'to_work';
              c.cycleTimer = 0;
            }
          }
        }
      }

      const isFlyingCitizen =
        c.archetype === 'angel' || isWingedOrAerialRaceId(c.raceLabel);
      const renderY = isFlyingCitizen
        ? computeWingedHoverAltitude(
            getGroundY(c.x, c.z),
            oceanLevel,
            2.6,
            prefersReducedMotion ? 0 : Math.sin(t * 2.8 + c.phase) * 0.45,
          )
        : isDryLandPosition(c.y, oceanLevel, LAND_DRY_CLEARANCE)
          ? c.y
          : oceanLevel + LAND_DRY_CLEARANCE + 0.05;
      grp.position.set(c.x, renderY, c.z);
      grp.rotation.y = c.rotY;

      if (selectedCreatureId === c.id && selectedCreaturePosRef) {
        writeSelectedCreaturePos(selectedCreaturePosRef, c.x, c.y + 1.8, c.z);
      }
    }
  });

  return (
    <group name="living_world_land_layer">
      {/* Caravanserais, Mines & Crop Fields */}
      {caravanserais.map((hub, idx) => (
        <group
          key={hub.id}
          ref={(el) => {
            caravanseraiRefs.current[idx] = el;
          }}
        >
          <CaravanseraiCompound3D
            hub={hub}
            isHighQuality={isHighQuality}
            isLowSafeMode={layerBudget.isLowSafeMode}
            graphicsQuality={graphicsQuality}
            prefersReducedMotion={prefersReducedMotion}
            timeOfDayRef={timeOfDayRef}
          />
          {/* Periodic sword-clash spark at sparring point */}
          <mesh
            ref={(el) => {
              sparkRefs.current[idx] = el;
            }}
            position={[hub.x, getGroundY(hub.x, hub.z + 11.5) + 2.3, hub.z + 11.5]}
            scale={0.001}
          >
            <octahedronGeometry args={[0.68, 0]} />
            <meshBasicMaterial color="#fef08a" transparent opacity={0.92} />
          </mesh>
        </group>
      ))}

      {/* Mercenary Squads (with custom armor, back war-banner, sparring/patrol AI & hire on click) */}
      {mercenaries.map((m, idx) => {
        const isHired = Boolean(hiredMercenaryIds?.has(m.squadId));
        return (
          <group
            key={m.id}
            ref={(el) => {
              mercRefs.current[idx] = el;
            }}
            position={[m.x, m.y, m.z]}
            rotation={[0, m.rotY, 0]}
            onClick={(e) => handleClickMercenary(e, m)}
          >
            <RaceAvatar3D
              race={m.archetype}
              primaryColor={m.primaryColor}
              accentColor={m.accentColor}
              heroClassKey="warrior"
              scale={1.85}
              isMercenary
              bannerColor={m.bannerColor}
              motionState={m.motionState}
              phaseOffset={m.phase}
              prefersReducedMotion={prefersReducedMotion}
            />
            {/* Guild ground aura ring */}
            <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.95, 1.28, 16]} />
              <meshBasicMaterial
                color={isHired ? '#34d399' : m.bannerColor}
                transparent
                opacity={isHired ? 0.72 : 0.42}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
          </group>
        );
      })}

      {/* Multi-race Daily-Life Citizens (miners, farmers, porters, street citizens) */}
      {citizens.map((c, idx) => (
        <group
          key={c.id}
          ref={(el) => {
            citizenRefs.current[idx] = el;
          }}
          position={[c.x, c.y, c.z]}
          rotation={[0, c.rotY, 0]}
          onClick={(e) => handleClickCitizen(e, c)}
        >
          <RaceAvatar3D
            race={c.archetype}
            primaryColor={c.primaryColor}
            accentColor={c.accentColor}
            scale={1.55}
            motionState={c.motionState}
            phaseOffset={c.phase}
            prefersReducedMotion={prefersReducedMotion}
          />
          {selectedCreatureId === c.id && (
            <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.85, 1.15, 16]} />
              <meshBasicMaterial color="#38bdf8" transparent opacity={0.8} side={THREE.DoubleSide} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
});
LivingWorldLandLayer.displayName = 'LivingWorldLandLayer';

// ============================================================================
// 2. SURFACE WATER LAYER: HARBOR PIERS, MERCHANT & MILITARY SHIPS, RIVER SKIFFS
// ============================================================================

interface HarborPierPlacement {
  id: string;
  name: string;
  x: number;
  z: number;
  rotY: number;
}

interface ShipRouteSpec {
  id: string;
  name: string;
  raceLabel: string;
  vesselKind: 'merchant' | 'warship' | 'river_skiff';
  hullColor: string;
  sailColor: string;
  trimColor: string;
  scale: number;
  speed: number;
  phase: number;
  curve: THREE.CatmullRomCurve3;
  dockParams: number[];
}

const HarborPier3D = memo<{
  pier: HarborPierPlacement;
  oceanLevel: number;
  isHighQuality: boolean;
}>(({ pier, oceanLevel, isHighQuality }) => (
  <group position={[pier.x, oceanLevel, pier.z]} rotation={[0, pier.rotY, 0]}>
    {/* Wooden deck just above water surface */}
    <mesh position={[0, 1.05, 5.5]} castShadow={isHighQuality} receiveShadow={isHighQuality}>
      <boxGeometry args={[4.8, 0.42, 13.5]} />
      <meshStandardMaterial color="#854d0e" roughness={0.86} />
    </mesh>
    {/* Deep pilings descending into seabed */}
    {([-1.9, 1.9] as const).map((px) =>
      ([0.5, 5.5, 10.5] as const).map((pz) => (
        <mesh key={`${px}_${pz}`} position={[px, -3.5, pz]}>
          <cylinderGeometry args={[0.26, 0.3, 9.8, 6]} />
          <meshStandardMaterial color="#5c3a18" roughness={0.92} />
        </mesh>
      )),
    )}
    {/* Pier crates & warm harbor lantern */}
    <mesh position={[-1.2, 1.75, 2.2]}>
      <boxGeometry args={[1.1, 1.0, 1.1]} />
      <meshStandardMaterial color="#a16207" roughness={0.85} />
    </mesh>
    <mesh position={[1.7, 2.8, 11.2]}>
      <cylinderGeometry args={[0.1, 0.14, 3.4, 6]} />
      <meshStandardMaterial color="#3f2a14" roughness={0.85} />
    </mesh>
    <mesh position={[1.7, 4.5, 11.2]}>
      <octahedronGeometry args={[0.45, 0]} />
      <meshStandardMaterial
        color="#fde68a"
        emissive="#f59e0b"
        emissiveIntensity={1.6}
        roughness={0.2}
      />
    </mesh>
  </group>
));
HarborPier3D.displayName = 'HarborPier3D';

const CompositeShipMesh3D = memo<{
  spec: ShipRouteSpec;
  isSelected: boolean;
  isHighQuality: boolean;
  onClick: (e: ThreeEvent<MouseEvent>) => void;
}>(({ spec, isSelected, isHighQuality, onClick }) => {
  const isWarship = spec.vesselKind === 'warship';
  const isSkiff = spec.vesselKind === 'river_skiff';
  const hullLen = isSkiff ? 5.2 : isWarship ? 10.4 : 9.2;
  const hullW = isSkiff ? 1.8 : isWarship ? 3.2 : 3.5;

  return (
    <group scale={spec.scale} onClick={onClick}>
      {/* Sculpted Hull */}
      <mesh position={[0, 0.45, 0]} castShadow={isHighQuality}>
        <boxGeometry args={[hullW, 1.35, hullLen * 0.72]} />
        <meshStandardMaterial color={spec.hullColor} roughness={0.78} />
      </mesh>
      {/* Tapered Bow */}
      <mesh position={[0, 0.55, hullLen * 0.46]} rotation={[Math.PI * 0.5, 0, 0]} castShadow={isHighQuality}>
        <coneGeometry args={[hullW * 0.52, hullLen * 0.36, 4]} />
        <meshStandardMaterial color={spec.hullColor} roughness={0.76} />
      </mesh>
      {/* Raised Stern Quarterdeck */}
      {!isSkiff && (
        <mesh position={[0, 1.45, -hullLen * 0.25]} castShadow={isHighQuality}>
          <boxGeometry args={[hullW * 0.94, 1.05, hullLen * 0.28]} />
          <meshStandardMaterial color={spec.trimColor} roughness={0.62} metalness={0.25} />
        </mesh>
      )}
      {/* Deck Planks */}
      <mesh position={[0, 1.15, 0]}>
        <boxGeometry args={[hullW * 0.88, 0.14, hullLen * 0.66]} />
        <meshStandardMaterial color="#b4844a" roughness={0.86} />
      </mesh>

      {/* Main Mast & Billowing Sail */}
      <mesh position={[0, isSkiff ? 2.8 : 4.6, 0.3]} castShadow={isHighQuality}>
        <cylinderGeometry args={[0.11, 0.16, isSkiff ? 4.4 : 7.6, 6]} />
        <meshStandardMaterial color="#5c3a18" roughness={0.85} />
      </mesh>
      <mesh position={[0, isSkiff ? 3.1 : 5.2, 0.75]} castShadow={isHighQuality}>
        <boxGeometry args={[isSkiff ? 2.4 : hullW * 1.55, isSkiff ? 2.4 : 4.2, 0.16]} />
        <meshStandardMaterial
          color={spec.sailColor}
          emissive={spec.sailColor}
          emissiveIntensity={0.14}
          roughness={0.7}
        />
      </mesh>
      {/* Pennant atop mast */}
      <mesh position={[0, isSkiff ? 5.1 : 8.5, -0.45]}>
        <boxGeometry args={[0.12, 0.55, 1.6]} />
        <meshStandardMaterial color={spec.trimColor} emissive={spec.trimColor} emissiveIntensity={0.35} />
      </mesh>

      {/* Merchant Cargo Crates OR Warship Side Shields & Armored Ram */}
      {spec.vesselKind === 'merchant' && (
        <group position={[0, 1.55, 0.9]}>
          <mesh position={[-0.65, 0, 0]}>
            <boxGeometry args={[0.85, 0.8, 0.85]} />
            <meshStandardMaterial color="#a16207" roughness={0.85} />
          </mesh>
          <mesh position={[0.55, 0.1, -0.35]}>
            <boxGeometry args={[0.95, 0.95, 0.95]} />
            <meshStandardMaterial color="#ca8a04" roughness={0.82} />
          </mesh>
        </group>
      )}
      {isWarship && (
        <>
          {/* Bronze Armored Prow Ram */}
          <mesh position={[0, 0.35, hullLen * 0.66]} rotation={[Math.PI * 0.5, 0, 0]}>
            <coneGeometry args={[0.35, 1.7, 6]} />
            <meshStandardMaterial color="#d97706" metalness={0.8} roughness={0.25} />
          </mesh>
          {/* Side Battle Shields */}
          {([-1, 1] as const).map((side) =>
            ([-1.6, 0, 1.6] as const).map((sz) => (
              <mesh
                key={`${side}_${sz}`}
                position={[side * (hullW * 0.53), 1.05, sz]}
                rotation={[0, 0, Math.PI * 0.5]}
              >
                <cylinderGeometry args={[0.45, 0.45, 0.12, 8]} />
                <meshStandardMaterial color={spec.trimColor} metalness={0.65} roughness={0.3} />
              </mesh>
            )),
          )}
        </>
      )}

      {/* Visible Deck Sailors (2 figures on large ships, 1 on river skiff) */}
      <group position={[0, 1.24, isSkiff ? -0.6 : -hullLen * 0.24]}>
        <mesh position={[0, 0.55, 0]}>
          <capsuleGeometry args={[0.24, 0.55, 4, 6]} />
          <meshStandardMaterial color={spec.trimColor} roughness={0.65} />
        </mesh>
        <mesh position={[0, 1.12, 0]}>
          <sphereGeometry args={[0.22, 7, 6]} />
          <meshStandardMaterial color="#f5d0b5" roughness={0.75} />
        </mesh>
      </group>
      {!isSkiff && (
        <group position={[0.65, 1.24, 1.5]}>
          <mesh position={[0, 0.52, 0]}>
            <capsuleGeometry args={[0.22, 0.5, 4, 6]} />
            <meshStandardMaterial color={spec.sailColor} roughness={0.7} />
          </mesh>
          <mesh position={[0, 1.06, 0]}>
            <sphereGeometry args={[0.2, 7, 6]} />
            <meshStandardMaterial color="#f5d0b5" roughness={0.75} />
          </mesh>
        </group>
      )}

      {/* Warm Stern Lantern */}
      <mesh position={[0, isSkiff ? 1.55 : 2.55, -hullLen * 0.42]}>
        <sphereGeometry args={[0.28, 7, 6]} />
        <meshStandardMaterial
          color="#fef08a"
          emissive="#f59e0b"
          emissiveIntensity={1.6}
          roughness={0.2}
        />
      </mesh>

      {/* V-Shaped Water Wake Foam Trails */}
      <mesh position={[-hullW * 0.42, 0.08, -hullLen * 0.65]} rotation={[-Math.PI / 2, 0, -0.22]}>
        <planeGeometry args={[0.75, hullLen * 0.72]} />
        <meshBasicMaterial color="#e0f2fe" transparent opacity={0.42} depthWrite={false} />
      </mesh>
      <mesh position={[hullW * 0.42, 0.08, -hullLen * 0.65]} rotation={[-Math.PI / 2, 0, 0.22]}>
        <planeGeometry args={[0.75, hullLen * 0.72]} />
        <meshBasicMaterial color="#e0f2fe" transparent opacity={0.42} depthWrite={false} />
      </mesh>

      {isSelected && (
        <mesh position={[0, 0.14, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[hullLen * 0.58, hullLen * 0.66, 24]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.85} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
});
CompositeShipMesh3D.displayName = 'CompositeShipMesh3D';

const LivingWorldShipsLayer = memo<{
  seedSkin: SeedSkin;
  oceanLevel: number;
  getGroundY: (x: number, z: number) => number;
  prefersReducedMotion: boolean;
  graphicsQuality: GraphicsQualityMode | GraphicsQuality;
  thermalPresetId?: ThermalPresetId;
  selectedCreatureId?: string | null;
  selectedCreaturePosRef?: React.MutableRefObject<THREE.Vector3 | null>;
  onSelectCreature?: (creature: SelectedCreatureInfo | null) => void;
}>(({
  seedSkin,
  oceanLevel,
  getGroundY,
  prefersReducedMotion,
  graphicsQuality,
  thermalPresetId,
  selectedCreatureId,
  selectedCreaturePosRef,
  onSelectCreature,
}) => {
  const layerBudget = useMemo(
    () => resolveLivingWorldLayerBudget(graphicsQuality, thermalPresetId),
    [graphicsQuality, thermalPresetId],
  );
  const isHighQuality = graphicsQuality === 'high' && layerBudget.enableShadows;

  // Scan shoreline edges around each ocean basin to build coastal Harbor Piers
  const harborPiers = useMemo<HarborPierPlacement[]>(() => {
    const piers: HarborPierPlacement[] = [];
    const scanAngles = [Math.PI * 0.85, Math.PI * 1.25, Math.PI * 0.25, Math.PI * 1.75];

    DEEP_OCEAN_BASINS.forEach((basin, bIdx) => {
      if (piers.length >= layerBudget.maxHarborPiers) return;
      const targetAngle = scanAngles[bIdx % scanAngles.length];
      for (let r = 80; r <= 340; r += 10) {
        const px = basin.x + Math.cos(targetAngle) * r;
        const pz = basin.z + Math.sin(targetAngle) * r;
        const gy = getGroundY(px, pz);
        if (gy > oceanLevel + 0.5) {
          // Point pier inward toward the deep water center
          const rotY = Math.atan2(basin.x - px, basin.z - pz);
          piers.push({
            id: `harbor_pier_${bIdx}`,
            name: `بندر ${basin.name}`,
            x: px,
            z: pz,
            rotY,
          });
          break;
        }
      }
    });
    return piers;
  }, [oceanLevel, getGroundY, layerBudget.maxHarborPiers]);

  // Build water-validated closed CatmullRom shipping routes on oceans & rivers
  const shipRoutes = useMemo<ShipRouteSpec[]>(() => {
    const specs: ShipRouteSpec[] = [];

    // Helper: build a guaranteed water loop inside an ocean basin
    const buildOceanLoop = (
      cx: number,
      cz: number,
      rx: number,
      rz: number,
      samples = 12,
    ): THREE.CatmullRomCurve3 | null => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < samples; i += 1) {
        const a = (i / samples) * Math.PI * 2;
        let radMult = 1.0;
        let wx = cx + Math.cos(a) * rx;
        let wz = cz + Math.sin(a) * rz;
        // Shrink point toward basin center if shoreline is too shallow
        while (radMult > 0.25 && getGroundY(wx, wz) > oceanLevel - 2.4) {
          radMult -= 0.14;
          wx = cx + Math.cos(a) * rx * radMult;
          wz = cz + Math.sin(a) * rz * radMult;
        }
        if (getGroundY(wx, wz) <= oceanLevel - 1.2) {
          pts.push(new THREE.Vector3(wx, oceanLevel, wz));
        }
      }
      if (pts.length < 4) return null;
      return new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.45);
    };

    const fleetPresets: ReadonlyArray<{
      basinIdx: number;
      name: string;
      raceLabel: string;
      vesselKind: 'merchant' | 'warship';
      hullColor: string;
      sailColor: string;
      trimColor: string;
      rx: number;
      rz: number;
      scale: number;
      speed: number;
      phase: number;
    }> = [
      {
        basinIdx: 0,
        name: 'ناوچه تجاری مروارید جنوب',
        raceLabel: 'دریانوردان انسانی',
        vesselKind: 'merchant',
        hullColor: '#713f12',
        sailColor: '#fef3c7',
        trimColor: '#eab308',
        rx: 155,
        rz: 145,
        scale: 1.55,
        speed: 0.017,
        phase: 0.05,
      },
      {
        basinIdx: 0,
        name: 'ناو جنگی محافظ ساحل',
        raceLabel: 'ناوگان سلطنتی سیاره',
        vesselKind: 'warship',
        hullColor: '#451a03',
        sailColor: seedSkin.accentColor,
        trimColor: '#f59e0b',
        rx: 105,
        rz: 120,
        scale: 1.75,
        speed: 0.021,
        phase: 0.52,
      },
      {
        basinIdx: 1,
        name: 'کشتی قو الف‌های دریایی',
        raceLabel: 'ملوانان الف ساحلی',
        vesselKind: 'merchant',
        hullColor: '#e2e8f0',
        sailColor: '#5eead4',
        trimColor: '#0ea5e9',
        rx: 160,
        rz: 148,
        scale: 1.6,
        speed: 0.018,
        phase: 0.18,
      },
      {
        basinIdx: 1,
        name: 'ناوشکن زره‌پوش شمال‌غرب',
        raceLabel: 'دورف‌های دریانورد',
        vesselKind: 'warship',
        hullColor: '#334155',
        sailColor: '#cbd5e1',
        trimColor: '#f97316',
        rx: 112,
        rz: 104,
        scale: 1.7,
        speed: 0.02,
        phase: 0.66,
      },
      {
        basinIdx: 2,
        name: 'کشتی بازرگانی ادویه',
        raceLabel: 'تاجران کاروان دریایی',
        vesselKind: 'merchant',
        hullColor: '#7c2d12',
        sailColor: '#fde68a',
        trimColor: '#dc2626',
        rx: 135,
        rz: 125,
        scale: 1.55,
        speed: 0.019,
        phase: 0.32,
      },
      {
        basinIdx: 3,
        name: 'کشتی بلورین سپیده‌دم',
        raceLabel: 'دریانوردان بلورین',
        vesselKind: 'warship',
        hullColor: '#1e3a8a',
        sailColor: '#bae6fd',
        trimColor: '#38bdf8',
        rx: 125,
        rz: 120,
        scale: 1.6,
        speed: 0.018,
        phase: 0.74,
      },
    ];

    fleetPresets.slice(0, layerBudget.maxOceanShips).forEach((p, idx) => {
      const basin = DEEP_OCEAN_BASINS[p.basinIdx];
      const curve = buildOceanLoop(basin.x, basin.z, p.rx, p.rz);
      if (!curve) return;
      specs.push({
        id: `ocean_ship_${idx}`,
        name: p.name,
        raceLabel: p.raceLabel,
        vesselKind: p.vesselKind,
        hullColor: p.hullColor,
        sailColor: p.sailColor,
        trimColor: p.trimColor,
        scale: p.scale,
        speed: p.speed,
        phase: p.phase,
        curve,
        dockParams: [0.08, 0.56],
      });
    });

    // River Skiffs cruising back and forth along validated river channels
    RIVER_CHANNEL_POLYLINES.slice(0, layerBudget.maxRiverSkiffs).forEach((river, rIdx) => {
      const validPts: THREE.Vector3[] = [];
      for (const [rx, rz] of river.points) {
        if (getGroundY(rx, rz) < oceanLevel + 1.8) {
          validPts.push(new THREE.Vector3(rx, oceanLevel, rz));
        }
      }
      if (validPts.length >= 3) {
        // Out-and-back loop along the river
        const backPts = [...validPts].reverse().slice(1, -1).map((v) => v.clone().add(new THREE.Vector3(4, 0, -4)));
        const loopPts = [...validPts, ...backPts];
        const curve = new THREE.CatmullRomCurve3(loopPts, true, 'catmullrom', 0.35);
        specs.push({
          id: `river_skiff_${rIdx}`,
          name: `قایق تجاری ${river.name}`,
          raceLabel: 'قایقرانان رودخانه',
          vesselKind: 'river_skiff',
          hullColor: '#92400e',
          sailColor: '#fef9c3',
          trimColor: '#10b981',
          scale: 1.3,
          speed: 0.022,
          phase: rIdx * 0.42,
          curve,
          dockParams: [0.02],
        });
      }
    });

    return specs;
  }, [oceanLevel, getGroundY, seedSkin.accentColor, layerBudget.maxOceanShips, layerBudget.maxRiverSkiffs]);

  const shipRefs = useRef<Array<THREE.Group | null>>([]);
  const progressRef = useRef<number[]>([]);
  const dockPauseRef = useRef<number[]>([]);

  useEffect(() => {
    progressRef.current = shipRoutes.map((s) => s.phase);
    dockPauseRef.current = shipRoutes.map(() => 0);
  }, [shipRoutes]);

  const handleSelectShip = useCallback(
    (e: ThreeEvent<MouseEvent>, spec: ShipRouteSpec, idx: number) => {
      e.stopPropagation();
      if (!onSelectCreature) return;
      const grp = shipRefs.current[idx];
      const pos = grp ? grp.position : spec.curve.getPointAt(spec.phase);
      if (selectedCreaturePosRef) {
        writeSelectedCreaturePos(selectedCreaturePosRef, pos.x, pos.y + 3.5, pos.z);
      }
      const isDocking = (dockPauseRef.current[idx] ?? 0) > 0;
      onSelectCreature({
        id: spec.id,
        speciesId: `ship_${spec.vesselKind}`,
        name: spec.name,
        speciesName: spec.raceLabel,
        emoji: spec.vesselKind === 'warship' ? '⚔️' : spec.vesselKind === 'river_skiff' ? '⛵' : '🚢',
        habitat: 'water',
        habitatLabel: 'سطح آب و بنادر',
        biome: 'ocean',
        biomeLabel: spec.vesselKind === 'warship' ? 'ناوگان نظامی دریایی' : 'خط کشتیرانی تجاری',
        diet: 'omnivore',
        dietLabel: 'کشتی فعال روی سطح دریا',
        isDomestic: true,
        isTamed: false,
        isBaby: false,
        isHerdOutcast: false,
        socialStatusLabel: 'دریانوردی بین بنادر',
        state: 'swimming',
        stateLabel: isDocking
          ? 'پهلوگیری و تخلیه بار در اسکله'
          : spec.vesselKind === 'warship'
            ? 'گشت‌زنی نظامی در آب‌های ساحلی'
            : 'حرکت تجاری بین شهرهای بندری',
        age: 12,
        maxAge: 60,
        ageYears: 12,
        maxAgeYears: 60,
        agePercent: 20,
        hunger: 10,
        satietyPercent: 90,
        worldScale: 6.5,
        position: [pos.x, pos.y, pos.z],
      });
    },
    [onSelectCreature, selectedCreaturePosRef],
  );

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.06);
    const t = clock.elapsedTime;

    for (let i = 0; i < shipRoutes.length; i += 1) {
      const spec = shipRoutes[i];
      const grp = shipRefs.current[i];
      if (!grp) continue;

      let u = progressRef.current[i] ?? spec.phase;
      let pauseLeft = dockPauseRef.current[i] ?? 0;

      if (!prefersReducedMotion) {
        if (pauseLeft > 0) {
          pauseLeft = Math.max(0, pauseLeft - dt);
          dockPauseRef.current[i] = pauseLeft;
        } else {
          const prevU = u;
          u = (u + spec.speed * dt) % 1;
          progressRef.current[i] = u;
          // Brief docking pause near harbor waypoints
          for (let d = 0; d < spec.dockParams.length; d += 1) {
            const dp = spec.dockParams[d];
            if (prevU < dp && u >= dp) {
              dockPauseRef.current[i] = 3.2;
              break;
            }
          }
        }
      }

      spec.curve.getPointAt(u, _tmpPos);
      spec.curve.getPointAt((u + 0.008) % 1, _tmpAhead);

      const waveBob = prefersReducedMotion ? 0 : Math.sin(t * 1.45 + spec.phase * 9.0) * 0.28;
      // Strict water surface elevation y = oceanLevel + waveBob
      grp.position.set(_tmpPos.x, oceanLevel + waveBob, _tmpPos.z);

      const heading = Math.atan2(_tmpAhead.x - _tmpPos.x, _tmpAhead.z - _tmpPos.z);
      grp.rotation.y = heading;
      grp.rotation.z = prefersReducedMotion ? 0 : Math.sin(t * 1.6 + i * 1.3) * 0.06;
      grp.rotation.x = prefersReducedMotion ? 0 : Math.cos(t * 1.2 + i * 0.9) * 0.035;

      if (selectedCreatureId === spec.id && selectedCreaturePosRef) {
        writeSelectedCreaturePos(selectedCreaturePosRef, _tmpPos.x, oceanLevel + 3.5, _tmpPos.z);
      }
    }
  });

  return (
    <group name="living_world_ships_layer">
      {/* Coastal Harbor Piers */}
      {harborPiers.map((pier) => (
        <HarborPier3D
          key={pier.id}
          pier={pier}
          oceanLevel={oceanLevel}
          isHighQuality={isHighQuality}
        />
      ))}

      {/* Commercial, Military & River Vessels sailing on y = oceanLevel */}
      {shipRoutes.map((spec, idx) => (
        <group
          key={spec.id}
          ref={(el) => {
            shipRefs.current[idx] = el;
          }}
        >
          <CompositeShipMesh3D
            spec={spec}
            isSelected={selectedCreatureId === spec.id}
            isHighQuality={isHighQuality}
            onClick={(e) => handleSelectShip(e, spec, idx)}
          />
        </group>
      ))}
    </group>
  );
});
LivingWorldShipsLayer.displayName = 'LivingWorldShipsLayer';

// ============================================================================
// 3. DEEP UNDERWATER CIVILIZATION: LUMINOUS DOMES, GLOWING CORALS & MARINE RACES
// ============================================================================

interface UnderwaterDomeHub extends UnderwaterHubPlacement {
  tint: string;
  domeRadius: number;
  maxClearance: number;
  pedestalHeight: number;
}

interface MarineAgentSim {
  id: string;
  name: string;
  raceLabel: string;
  form: UnderwaterAvatarForm;
  archetype: RaceArchetype;
  primaryColor: string;
  accentColor: string;
  hubX: number;
  hubZ: number;
  floorY: number;
  orbitRadius: number;
  orbitAngle: number;
  orbitSpeed: number;
  depthOffset: number;
  scale: number;
  phase: number;
  x: number;
  y: number;
  z: number;
  rotY: number;
  pitch: number;
  motionState: {
    isResting: boolean;
    activity: AvatarActivityMode;
    carryProp: CarryPropKind;
  };
}

const UnderwaterDomeCitadel3D = memo<{
  hub: UnderwaterDomeHub;
  isLowSafeMode: boolean;
  enableSatelliteDomes: boolean;
  prefersReducedMotion: boolean;
  onSelectHub?: (e: ThreeEvent<MouseEvent>, hub: UnderwaterDomeHub) => void;
}>(({ hub, isLowSafeMode, enableSatelliteDomes, prefersReducedMotion, onSelectHub }) => {
  const coreCrystalRef = useRef<THREE.Mesh>(null);
  const ringHaloRef = useRef<THREE.Mesh>(null);
  const r = hub.domeRadius;

  useFrame(({ clock }) => {
    if (prefersReducedMotion) return;
    const t = clock.elapsedTime;
    if (coreCrystalRef.current) {
      coreCrystalRef.current.rotation.y = t * 0.85;
      coreCrystalRef.current.position.y = r * 0.56 + Math.sin(t * 2.1 + hub.x) * 0.45;
    }
    if (ringHaloRef.current) {
      ringHaloRef.current.rotation.z = t * 0.45;
    }
  });

  const domeWidthSegs = isLowSafeMode ? 12 : 20;
  const domeHeightSegs = isLowSafeMode ? 8 : 14;
  const archCount = isLowSafeMode ? 2 : 3;
  const pillarCount = isLowSafeMode ? 4 : 6;
  const pedestalH = Math.max(4.5, Number.isFinite(hub.pedestalHeight) ? hub.pedestalHeight : 10.5);
  const satPedH = Math.max(4.0, pedestalH - 0.55);

  return (
    <group
      name={`underwater_citadel_${hub.id}`}
      position={[hub.x, hub.y, hub.z]}
      onClick={onSelectHub ? (e) => onSelectHub(e, hub) : undefined}
    >
      {/* Grounded Atlantean Seabed Plinth extending down below minFootprintGroundY so slopes never float */}
      <mesh position={[0, 1.2 - pedestalH * 0.5, 0]} renderOrder={1}>
        <cylinderGeometry args={[r * 1.24, r * 1.48, pedestalH, isLowSafeMode ? 8 : 12]} />
        <meshStandardMaterial
          color="#0f2942"
          emissive="#0e7490"
          emissiveIntensity={0.34}
          roughness={0.72}
          metalness={0.28}
          flatShading
        />
      </mesh>
      {/* Glowing turquoise & gold perimeter halo ring */}
      <mesh ref={ringHaloRef} position={[0, 1.24, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <ringGeometry args={[r * 1.04, r * 1.22, isLowSafeMode ? 16 : 24]} />
        <meshStandardMaterial
          color="#fbbf24"
          emissive="#2dd4bf"
          emissiveIntensity={1.15}
          transparent
          opacity={0.86}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Coral-Turquoise & Gold Illuminated Perimeter Pillars (no extra pointLight) */}
      {Array.from({ length: pillarCount }).map((_, idx) => {
        const ang = (idx / pillarCount) * Math.PI * 2;
        const px = Math.cos(ang) * r * 1.12;
        const pz = Math.sin(ang) * r * 1.12;
        const pillarH = r * 0.62;
        const isGoldAccent = idx % 2 === 0;
        return (
          <group key={`pillar_${idx}`} position={[px, 1.15, pz]}>
            <mesh position={[0, pillarH * 0.5, 0]} renderOrder={1}>
              <cylinderGeometry args={[r * 0.08, r * 0.11, pillarH, 6]} />
              <meshStandardMaterial
                color={isGoldAccent ? '#f59e0b' : '#2dd4bf'}
                emissive={isGoldAccent ? '#d97706' : '#0891b2'}
                emissiveIntensity={0.78}
                roughness={0.34}
                metalness={0.38}
                flatShading
              />
            </mesh>
            <mesh position={[0, pillarH + r * 0.08, 0]} renderOrder={1}>
              <octahedronGeometry args={[r * 0.11, 0]} />
              <meshStandardMaterial
                color={isGoldAccent ? '#fef08a' : '#a5f3fc'}
                emissive={isGoldAccent ? '#fbbf24' : '#22d3ee'}
                emissiveIntensity={1.45}
                roughness={0.18}
                metalness={0.35}
              />
            </mesh>
          </group>
        );
      })}

      {/* Main Luminous Coral-Turquoise Underwater Dome */}
      <mesh position={[0, 1.1, 0]} renderOrder={1}>
        <sphereGeometry args={[r, domeWidthSegs, domeHeightSegs, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
        <meshStandardMaterial
          color="#2dd4bf"
          emissive={hub.tint}
          emissiveIntensity={0.92}
          transparent
          opacity={0.48}
          roughness={0.12}
          metalness={0.22}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* Geodesic structural dome arches (gold & turquoise glow) */}
      {([0, Math.PI / 3, (2 * Math.PI) / 3] as const).slice(0, archCount).map((ang, i) => (
        <mesh key={i} position={[0, 1.1, 0]} rotation={[0, ang, 0]} renderOrder={1}>
          <torusGeometry args={[r * 1.01, 0.28, 5, isLowSafeMode ? 14 : 24, Math.PI]} />
          <meshStandardMaterial
            color="#fef3c7"
            emissive={i % 2 === 0 ? '#fbbf24' : hub.tint}
            emissiveIntensity={1.1}
            metalness={0.62}
            roughness={0.22}
          />
        </mesh>
      ))}

      {/* Inner Illuminated Sanctuary Spire & Floating Crystal */}
      <mesh position={[0, 1.1 + r * 0.25, 0]} renderOrder={1}>
        <cylinderGeometry args={[r * 0.16, r * 0.28, r * 0.5, 8]} />
        <meshStandardMaterial
          color="#0f766e"
          emissive="#14b8a6"
          emissiveIntensity={0.42}
          roughness={0.42}
          metalness={0.4}
        />
      </mesh>
      <mesh ref={coreCrystalRef} position={[0, 1.1 + r * 0.56, 0]} renderOrder={1}>
        <octahedronGeometry args={[r * 0.26, 0]} />
        <meshStandardMaterial
          color="#ecfeff"
          emissive="#22d3ee"
          emissiveIntensity={1.65}
          roughness={0.12}
          metalness={0.35}
        />
      </mesh>

      {/* 3 Satellite Mini-Domes Linked by Luminous Bridges */}
      {enableSatelliteDomes &&
        ([0, (2 * Math.PI) / 3, (4 * Math.PI) / 3] as const).map((ang, i) => {
          const dist = r * 1.65;
          const sx = Math.cos(ang) * dist;
          const sz = Math.sin(ang) * dist;
          const subR = r * 0.46;
          return (
            <group key={i}>
              {/* Crystal walkway tunnel */}
              <mesh position={[sx * 0.5, 1.5, sz * 0.5]} rotation={[0, -ang, 0]} renderOrder={1}>
                <boxGeometry args={[dist * 0.65, 1.4, 1.8]} />
                <meshStandardMaterial
                  color="#2dd4bf"
                  emissive="#fbbf24"
                  emissiveIntensity={0.55}
                  transparent
                  opacity={0.56}
                  depthWrite={false}
                />
              </mesh>
              {/* Satellite Dome */}
              <group position={[sx, 0.55, sz]}>
                <mesh position={[0, 0.55 - satPedH * 0.5, 0]} renderOrder={1}>
                  <cylinderGeometry args={[subR * 1.15, subR * 1.38, satPedH, 10]} />
                  <meshStandardMaterial
                    color="#0f2942"
                    emissive="#0e7490"
                    emissiveIntensity={0.3}
                    roughness={0.78}
                  />
                </mesh>
                <mesh position={[0, 0.55, 0]} renderOrder={1}>
                  <sphereGeometry args={[subR, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
                  <meshStandardMaterial
                    color="#5eead4"
                    emissive={i % 2 === 0 ? '#2dd4bf' : '#fbbf24'}
                    emissiveIntensity={0.9}
                    transparent
                    opacity={0.52}
                    depthWrite={false}
                    side={THREE.DoubleSide}
                  />
                </mesh>
                <mesh position={[0, 0.55 + subR * 0.44, 0]} renderOrder={1}>
                  <octahedronGeometry args={[subR * 0.28, 0]} />
                  <meshStandardMaterial
                    color="#fef3c7"
                    emissive={i % 2 === 0 ? '#22d3ee' : '#fbbf24'}
                    emissiveIntensity={1.5}
                  />
                </mesh>
              </group>
            </group>
          );
        })}
    </group>
  );
});
UnderwaterDomeCitadel3D.displayName = 'UnderwaterDomeCitadel3D';

const LivingWorldUnderwaterLayer = memo<{
  planetId: string;
  oceanLevel: number;
  getGroundY: (x: number, z: number) => number;
  prefersReducedMotion: boolean;
  graphicsQuality: GraphicsQualityMode | GraphicsQuality;
  thermalPresetId?: ThermalPresetId;
  selectedCreatureId?: string | null;
  selectedCreaturePosRef?: React.MutableRefObject<THREE.Vector3 | null>;
  onSelectCreature?: (creature: SelectedCreatureInfo | null) => void;
  onUnderwaterHubsReady?: (hubs: ReadonlyArray<UnderwaterHubPlacement>) => void;
}>(({
  planetId,
  oceanLevel,
  getGroundY,
  prefersReducedMotion,
  graphicsQuality,
  thermalPresetId,
  selectedCreatureId,
  selectedCreaturePosRef,
  onSelectCreature,
  onUnderwaterHubsReady,
}) => {
  const layerBudget = useMemo(
    () => resolveLivingWorldLayerBudget(graphicsQuality, thermalPresetId),
    [graphicsQuality, thermalPresetId],
  );
  const crowdPolicy = useMemo(
    () => resolveCrowdThermalBatchPolicy(thermalPresetId),
    [thermalPresetId],
  );

  // Locate deepest ocean basin sites via center+8 footprint sampling so citadels never bury in terrain or breach surface
  const underwaterHubs = useMemo<UnderwaterDomeHub[]>(() => {
    const hubs: UnderwaterDomeHub[] = [];
    const maxHubs = Math.min(3, layerBudget.maxUnderwaterHubs);
    for (let i = 0; i < maxHubs; i += 1) {
      const basin = DEEP_OCEAN_BASINS[i];
      const placement = computeUnderwaterCitadelPlacement({
        x: basin.x,
        z: basin.z,
        waterLevel: oceanLevel,
        getGroundY,
        footprintRadius: 26,
        minDomeRadius: 4.5,
        maxDomeRadius: 11.5,
        domeBaseOffsetY: 1.1,
        domeArchClearance: 0.38,
        searchRadius: 96,
      });

      if (placement.valid) {
        hubs.push({
          id: basin.id,
          name: basin.name,
          x: placement.x,
          y: placement.baseY,
          z: placement.z,
          tint: basin.tint,
          domeRadius: placement.domeRadius,
          maxClearance: placement.depthBelowSurface,
          pedestalHeight: placement.pedestalHeight,
        });
      }
    }
    return hubs;
  }, [oceanLevel, getGroundY, layerBudget.maxUnderwaterHubs]);

  const onUnderwaterHubsReadyRef = useRef(onUnderwaterHubsReady);
  onUnderwaterHubsReadyRef.current = onUnderwaterHubsReady;
  const lastHubsSigRef = useRef<string>('');
  useEffect(() => {
    const sig = underwaterHubs
      .map((h) => `${h.id}:${h.x.toFixed(2)}:${h.y.toFixed(2)}:${h.z.toFixed(2)}`)
      .join('|');
    if (sig === lastHubsSigRef.current) return;
    lastHubsSigRef.current = sig;
    onUnderwaterHubsReadyRef.current?.(
      underwaterHubs.map((h) => ({
        id: h.id,
        name: h.name,
        x: h.x,
        y: h.y,
        z: h.z,
      })),
    );
  }, [underwaterHubs]);

  // Glowing Coral Reefs + Sea Kelp transforms (strictly on deep seabed y < oceanLevel - 3)
  const coralTransforms = useMemo(() => {
    const rng = createRng(hashSeed(`${planetId}_corals_v1`));
    const items: Array<{
      x: number;
      y: number;
      z: number;
      sx: number;
      sy: number;
      sz: number;
      rotY: number;
      color: string;
    }> = [];
    const coralPalette = ['#f43f5e', '#2dd4bf', '#a855f7', '#fb923c', '#38bdf8', '#ec4899'];
    const perHub = layerBudget.maxCoralsPerHub;

    underwaterHubs.forEach((hub) => {
      for (let i = 0; i < perHub; i += 1) {
        const a = rng() * Math.PI * 2;
        const r = hub.domeRadius * 1.4 + 6 + rng() * 88;
        const cx = hub.x + Math.cos(a) * r;
        const cz = hub.z + Math.sin(a) * r;
        const cy = getGroundY(cx, cz);
        if (cy < oceanLevel - 4.2) {
          const baseS = 1.1 + rng() * 2.4;
          items.push({
            x: cx,
            y: cy + baseS * 0.45,
            z: cz,
            sx: baseS * (0.7 + rng() * 0.6),
            sy: baseS * (0.9 + rng() * 1.25),
            sz: baseS * (0.7 + rng() * 0.6),
            rotY: rng() * Math.PI * 2,
            color: coralPalette[Math.floor(rng() * coralPalette.length)],
          });
        }
      }
    });
    return items;
  }, [planetId, underwaterHubs, oceanLevel, getGroundY, layerBudget.maxCoralsPerHub]);

  // Instanced rising underwater bubbles
  const bubbleSeeds = useMemo(() => {
    const rng = createRng(hashSeed(`${planetId}_bubbles_v1`));
    const count = layerBudget.maxUnderwaterBubbles;
    const items: Array<{
      hubIdx: number;
      ox: number;
      oz: number;
      speed: number;
      phase: number;
      radius: number;
    }> = [];
    if (underwaterHubs.length === 0) return items;
    for (let i = 0; i < count; i += 1) {
      const hubIdx = i % underwaterHubs.length;
      const a = rng() * Math.PI * 2;
      const dist = 4 + rng() * 44;
      items.push({
        hubIdx,
        ox: Math.cos(a) * dist,
        oz: Math.sin(a) * dist,
        speed: 1.6 + rng() * 2.2,
        phase: rng() * 12,
        radius: 0.24 + rng() * 0.34,
      });
    }
    return items;
  }, [planetId, underwaterHubs, layerBudget.maxUnderwaterBubbles]);

  const coralMeshRef = useRef<THREE.InstancedMesh>(null);
  const bubbleMeshRef = useRef<THREE.InstancedMesh>(null);
  const bubbleMatrixBufferRef = useRef<CrowdMatrixWriteBuffer | null>(null);

  useEffect(() => {
    const bMesh = bubbleMeshRef.current;
    if (bMesh && bMesh.instanceMatrix?.array instanceof Float32Array && bubbleSeeds.length > 0) {
      bubbleMatrixBufferRef.current = {
        matrices: bMesh.instanceMatrix.array,
        count: bubbleSeeds.length,
        capacity: bubbleSeeds.length,
      };
    } else {
      bubbleMatrixBufferRef.current = null;
    }
  }, [bubbleSeeds]);

  useEffect(() => {
    const mesh = coralMeshRef.current;
    if (!mesh || coralTransforms.length === 0) return;
    for (let i = 0; i < coralTransforms.length; i += 1) {
      const c = coralTransforms[i];
      _tmpObj.position.set(c.x, c.y, c.z);
      _tmpObj.rotation.set(0.12 * Math.sin(i), c.rotY, 0.1 * Math.cos(i));
      _tmpObj.scale.set(c.sx, c.sy, c.sz);
      _tmpObj.updateMatrix();
      mesh.setMatrixAt(i, _tmpObj.matrix);
      _tmpColor.set(c.color);
      mesh.setColorAt(i, _tmpColor);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [coralTransforms]);

  // Marine Race Agents: Mermaids, Aquatic Humans, and Abyssal Leviathans
  const marineAgents = useMemo<MarineAgentSim[]>(() => {
    const list: MarineAgentSim[] = [];
    const perHubLimit = layerBudget.maxMarineAgentsPerHub;
    const mermaidCount = perHubLimit <= 2 ? 1 : perHubLimit <= 5 ? 2 : 3;
    const aquaticCount = perHubLimit <= 2 ? 1 : perHubLimit <= 5 ? 2 : 3;

    underwaterHubs.forEach((hub, hIdx) => {
      // Mermaids per underwater citadel
      for (let m = 0; m < mermaidCount; m += 1) {
        const ang = (m / Math.max(1, mermaidCount)) * Math.PI * 2 + hIdx;
        const r = hub.domeRadius + 12 + m * 7;
        const sx = hub.x + Math.cos(ang) * r;
        const sz = hub.z + Math.sin(ang) * r;
        const floorY = getGroundY(sx, sz);
        const swimY = Math.min(oceanLevel - 3.2, Math.max(floorY + 3.2, hub.y + 5.5 + m * 1.8));
        list.push({
          id: `marine_mermaid_${hIdx}_${m}`,
          name: `پری دریایی ${hub.name.split(' ')[1] || 'اعماق'} #${m + 1}`,
          raceLabel: 'پری دریایی (سیرن مرجانی)',
          form: 'mermaid',
          archetype: 'elf',
          primaryColor: m % 2 === 0 ? '#06b6d4' : '#2dd4bf',
          accentColor: '#f472b6',
          hubX: hub.x,
          hubZ: hub.z,
          floorY,
          orbitRadius: r,
          orbitAngle: ang,
          orbitSpeed: 0.24 + m * 0.04,
          depthOffset: 5.5 + m * 1.9,
          scale: 2.1,
          phase: hIdx * 2.1 + m * 1.6,
          x: sx,
          y: swimY,
          z: sz,
          rotY: ang + Math.PI * 0.5,
          pitch: 0,
          motionState: { isResting: false, activity: 'swim', carryProp: 'none' },
        });
      }

      // Aquatic Humans (Atlantean trident patrols/hunters) per citadel
      for (let aIdx = 0; aIdx < aquaticCount; aIdx += 1) {
        const ang = (aIdx / Math.max(1, aquaticCount)) * Math.PI * 2 + 0.7 + hIdx;
        const r = hub.domeRadius + 24 + aIdx * 9;
        const sx = hub.x + Math.cos(ang) * r;
        const sz = hub.z + Math.sin(ang) * r;
        const floorY = getGroundY(sx, sz);
        const swimY = Math.min(oceanLevel - 3.4, Math.max(floorY + 3.6, hub.y + 7.2 + aIdx * 1.4));
        list.push({
          id: `marine_aquatic_${hIdx}_${aIdx}`,
          name: `نگهبان آبی آتلانتیس #${hIdx * 3 + aIdx + 1}`,
          raceLabel: 'انسان آبی (نگهبان اعماق)',
          form: 'aquatic_human',
          archetype: 'human',
          primaryColor: '#0284c7',
          accentColor: '#38bdf8',
          hubX: hub.x,
          hubZ: hub.z,
          floorY,
          orbitRadius: r,
          orbitAngle: ang,
          orbitSpeed: -(0.2 + aIdx * 0.035),
          depthOffset: 7.4 + aIdx * 1.5,
          scale: 2.15,
          phase: hIdx * 3.1 + aIdx * 1.9,
          x: sx,
          y: swimY,
          z: sz,
          rotY: ang - Math.PI * 0.5,
          pitch: 0,
          motionState: {
            isResting: false,
            activity: aIdx === 0 ? 'hunt' : 'swim',
            carryProp: 'none',
          },
        });
      }

      // Abyssal Leviathans patrolling outer deep trenches (omitted in low-safe mode)
      const levCount = perHubLimit <= 2 ? 0 : perHubLimit <= 5 ? 1 : hIdx === 0 ? 2 : 1;
      for (let l = 0; l < levCount; l += 1) {
        const ang = l * Math.PI + hIdx * 1.4;
        const r = hub.domeRadius + 46 + l * 18;
        const sx = hub.x + Math.cos(ang) * r;
        const sz = hub.z + Math.sin(ang) * r;
        const floorY = getGroundY(sx, sz);
        const swimY = Math.min(oceanLevel - 4.2, Math.max(floorY + 5.5, hub.y + 10.5));
        list.push({
          id: `marine_leviathan_${hIdx}_${l}`,
          name: `لویاتان اعماق #${hIdx + l + 1}`,
          raceLabel: 'لویاتان اقیانوس عمیق',
          form: 'leviathan',
          archetype: 'dragon',
          primaryColor: '#0f766e',
          accentColor: '#22d3ee',
          hubX: hub.x,
          hubZ: hub.z,
          floorY,
          orbitRadius: r,
          orbitAngle: ang,
          orbitSpeed: 0.13 + l * 0.03,
          depthOffset: 10.5 + l * 2.2,
          scale: 3.1,
          phase: hIdx * 4.2 + l * 2.7,
          x: sx,
          y: swimY,
          z: sz,
          rotY: ang + Math.PI * 0.5,
          pitch: 0,
          motionState: { isResting: false, activity: 'swim', carryProp: 'none' },
        });
      }
    });
    return list;
  }, [underwaterHubs, oceanLevel, getGroundY, layerBudget.maxMarineAgentsPerHub]);

  const marineRefs = useRef<Array<THREE.Group | null>>([]);

  const handleSelectMarine = useCallback(
    (e: ThreeEvent<MouseEvent>, m: MarineAgentSim) => {
      e.stopPropagation();
      if (!onSelectCreature) return;
      if (selectedCreaturePosRef) {
        writeSelectedCreaturePos(selectedCreaturePosRef, m.x, m.y, m.z);
      }
      onSelectCreature({
        id: m.id,
        speciesId: `marine_${m.form}`,
        name: m.name,
        speciesName: m.raceLabel,
        emoji: m.form === 'mermaid' ? '🧜‍♀️' : m.form === 'leviathan' ? '🐉' : '🔱',
        habitat: 'water',
        habitatLabel: 'اعماق اقیانوس و تمدن زیرآبی',
        biome: 'ocean',
        biomeLabel: 'شهر گنبدهای نورانی زیرآب',
        diet: m.form === 'leviathan' ? 'carnivore' : 'omnivore',
        dietLabel: m.form === 'leviathan' ? 'شکارچی اعماق دریا' : 'نژاد دریایی هوشمند',
        isDomestic: false,
        isTamed: false,
        isBaby: false,
        isHerdOutcast: false,
        socialStatusLabel: 'ساکن تمدن زیرآبی',
        state: m.motionState.activity === 'hunt' ? 'hunting' : 'swimming',
        stateLabel:
          m.motionState.activity === 'hunt'
            ? 'شکار و تعقیب در اعماق دریا'
            : 'شنا و گشت‌زنی پیرامون گنبدهای نورانی',
        age: m.form === 'leviathan' ? 140 : 32,
        maxAge: m.form === 'leviathan' ? 400 : 120,
        ageYears: m.form === 'leviathan' ? 140 : 32,
        maxAgeYears: m.form === 'leviathan' ? 400 : 120,
        agePercent: 30,
        hunger: 15,
        satietyPercent: 85,
        worldScale: m.form === 'leviathan' ? 7.5 : 3.8,
        position: [m.x, m.y, m.z],
      });
    },
    [onSelectCreature, selectedCreaturePosRef],
  );

  const handleSelectUnderwaterHub = useCallback(
    (e: ThreeEvent<MouseEvent>, hub: UnderwaterDomeHub) => {
      e.stopPropagation();
      if (!onSelectCreature) return;
      if (selectedCreaturePosRef) {
        writeSelectedCreaturePos(selectedCreaturePosRef, hub.x, hub.y + 4, hub.z);
      }
      onSelectCreature({
        id: `underwater_city_${hub.id}`,
        speciesId: 'underwater_citadel',
        name: hub.name || 'شهر زیرآبی مرجانی',
        speciesName: 'تمدن گنبدهای مرجانی-فیروزه‌ای',
        emoji: '🏛️',
        habitat: 'water',
        habitatLabel: 'اعماق اقیانوس',
        biome: 'ocean',
        biomeLabel: 'شهر زیرآبی نورانی',
        diet: 'omnivore',
        dietLabel: 'پایتخت نژادهای آبزی',
        isDomestic: false,
        isTamed: false,
        isBaby: false,
        isHerdOutcast: false,
        socialStatusLabel: 'تمدن فعال در اعماق',
        state: 'swimming',
        stateLabel: 'گنبدها و ستون‌های مرجانی در حال درخشش',
        age: 500,
        maxAge: 999,
        ageYears: 500,
        maxAgeYears: 999,
        agePercent: 50,
        hunger: 0,
        satietyPercent: 100,
        worldScale: hub.domeRadius,
        position: [hub.x, hub.y + 4, hub.z],
      });
    },
    [onSelectCreature, selectedCreaturePosRef],
  );

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.06);
    const t = clock.elapsedTime;

    // Animate rising bubbles strictly below oceanLevel - 1.2 with zero-allocation in-place matrix writes
    const bMesh = bubbleMeshRef.current;
    if (bMesh && bubbleSeeds.length > 0 && underwaterHubs.length > 0) {
      const bubbleScaleFactor =
        crowdPolicy.maxWildlife <= 14 ? 0.5 : crowdPolicy.maxWildlife <= 28 ? 0.75 : 1;
      const activeBubbleCount = Math.min(
        bubbleSeeds.length,
        Math.max(4, Math.round(bubbleSeeds.length * bubbleScaleFactor)),
      );
      bMesh.count = activeBubbleCount;
      const bubbleBuffer = bubbleMatrixBufferRef.current;

      for (let i = 0; i < activeBubbleCount; i += 1) {
        const b = bubbleSeeds[i];
        const hub = underwaterHubs[b.hubIdx];
        const travelHeight = Math.max(4, oceanLevel - 1.5 - hub.y);
        const progress = prefersReducedMotion
          ? ((b.phase * 0.1) % 1)
          : ((t * b.speed + b.phase) % travelHeight) / travelHeight;
        const bx = hub.x + b.ox + Math.sin(t * 2.2 + b.phase) * 0.9;
        const bz = hub.z + b.oz + Math.cos(t * 1.9 + b.phase) * 0.9;
        const by = hub.y + 1.2 + progress * travelHeight;
        const fadeScale = Math.max(0.01, b.radius * (1 - Math.max(0, progress - 0.85) * 5.5));
        if (
          bubbleBuffer &&
          writeInstanceTransformMatrixInPlace(bubbleBuffer, i, bx, by, bz, 0, fadeScale)
        ) {
          continue;
        }
        _tmpObj.position.set(bx, by, bz);
        _tmpObj.rotation.set(0, 0, 0);
        _tmpObj.scale.setScalar(fadeScale);
        _tmpObj.updateMatrix();
        bMesh.setMatrixAt(i, _tmpObj.matrix);
      }
      bMesh.instanceMatrix.needsUpdate = true;
    }

    // Animate swimming Marine Races strictly below oceanLevel - 2.4
    for (let i = 0; i < marineAgents.length; i += 1) {
      const m = marineAgents[i];
      const grp = marineRefs.current[i];
      if (!grp) continue;

      // Alternate between patrolling/swimming and active hunting bursts
      const huntCycle = Math.sin(t * 0.25 + m.phase);
      const isHunting = huntCycle > 0.58;
      m.motionState.activity = isHunting ? 'hunt' : 'swim';
      const speedMult = isHunting ? 1.55 : 1.0;

      if (!prefersReducedMotion) {
        const prevX = m.x;
        const prevY = m.y;
        const prevZ = m.z;

        m.orbitAngle += m.orbitSpeed * speedMult * dt;
        const wobbleR = m.orbitRadius + Math.sin(t * 0.7 + m.phase) * 6.5;
        const targetX = m.hubX + Math.cos(m.orbitAngle) * wobbleR;
        const targetZ = m.hubZ + Math.sin(m.orbitAngle) * wobbleR;
        const localFloor = getGroundY(targetX, targetZ);

        // Ensure swimmer stays deep in the basin (y < oceanLevel - 2.4)
        const maxSwimY = oceanLevel - 2.6;
        const minSwimY = Math.min(maxSwimY - 0.8, localFloor + (m.form === 'leviathan' ? 4.4 : 2.6));
        const desiredY = THREE.MathUtils.clamp(
          localFloor + m.depthOffset + Math.sin(t * 1.15 + m.phase) * 2.4,
          minSwimY,
          maxSwimY,
        );

        if (localFloor < oceanLevel - 4.2) {
          m.x = THREE.MathUtils.lerp(m.x, targetX, Math.min(1, dt * 3.5));
          m.z = THREE.MathUtils.lerp(m.z, targetZ, Math.min(1, dt * 3.5));
          m.y = THREE.MathUtils.lerp(m.y, desiredY, Math.min(1, dt * 3.2));
        }

        const dx = m.x - prevX;
        const dy = m.y - prevY;
        const dz = m.z - prevZ;
        const horiz = Math.hypot(dx, dz);
        if (horiz > 0.001) {
          const desiredYaw = Math.atan2(dx, dz);
          m.rotY += normalizeAngleDelta(m.rotY, desiredYaw) * Math.min(1, dt * 6);
          const desiredPitch = THREE.MathUtils.clamp(-Math.atan2(dy, horiz), -0.35, 0.35);
          m.pitch = THREE.MathUtils.lerp(m.pitch, desiredPitch, Math.min(1, dt * 5));
        }
      }

      grp.position.set(m.x, m.y, m.z);
      grp.rotation.set(m.pitch, m.rotY, 0);

      if (selectedCreatureId === m.id && selectedCreaturePosRef) {
        writeSelectedCreaturePos(selectedCreaturePosRef, m.x, m.y, m.z);
      }
    }
  });

  if (underwaterHubs.length === 0) return null;

  return (
    <group name="living_world_underwater_layer">
      {/* Glowing Underwater Citadels & Domes */}
      {underwaterHubs.map((hub) => (
        <UnderwaterDomeCitadel3D
          key={hub.id}
          hub={hub}
          isLowSafeMode={layerBudget.isLowSafeMode}
          enableSatelliteDomes={layerBudget.enableSatelliteUnderwaterDomes}
          prefersReducedMotion={prefersReducedMotion}
          onSelectHub={handleSelectUnderwaterHub}
        />
      ))}

      {/* Instanced Glowing Coral Reefs */}
      {coralTransforms.length > 0 && (
        <instancedMesh
          ref={coralMeshRef}
          args={[undefined, undefined, coralTransforms.length]}
          frustumCulled={false}
        >
          <dodecahedronGeometry args={[1, 0]} />
          <meshStandardMaterial
            color="#ffffff"
            emissive="#22d3ee"
            emissiveIntensity={0.48}
            roughness={0.45}
            metalness={0.12}
            flatShading
          />
        </instancedMesh>
      )}

      {/* Instanced Rising Underwater Air Bubbles */}
      {bubbleSeeds.length > 0 && (
        <instancedMesh
          ref={bubbleMeshRef}
          args={[undefined, undefined, bubbleSeeds.length]}
          frustumCulled={false}
        >
          <sphereGeometry args={[1, 7, 6]} />
          <meshBasicMaterial color="#cffafe" transparent opacity={0.48} depthWrite={false} />
        </instancedMesh>
      )}

      {/* Swimming Marine Races (Mermaids, Aquatic Humans, Abyssal Leviathans) */}
      {marineAgents.map((m, idx) => (
        <group
          key={m.id}
          ref={(el) => {
            marineRefs.current[idx] = el;
          }}
          position={[m.x, m.y, m.z]}
          rotation={[0, m.rotY, 0]}
          onClick={(e) => handleSelectMarine(e, m)}
        >
          <RaceAvatar3D
            race={m.archetype}
            primaryColor={m.primaryColor}
            accentColor={m.accentColor}
            heroClassKey="warrior"
            scale={m.scale}
            underwaterForm={m.form}
            motionState={m.motionState}
            phaseOffset={m.phase}
            prefersReducedMotion={prefersReducedMotion}
          />
          {selectedCreatureId === m.id && (
            <mesh position={[0, -0.4, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[1.4, 1.8, 18]} />
              <meshBasicMaterial color="#22d3ee" transparent opacity={0.85} side={THREE.DoubleSide} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
});
LivingWorldUnderwaterLayer.displayName = 'LivingWorldUnderwaterLayer';

// ============================================================================
// COMBINED LIVING WORLD ORCHESTRATOR (Mounted inside PlanetWildlife3D)
// ============================================================================

export const LivingWorldLayers3D: React.FC<LivingWorldLayers3DProps> = memo((props) => {
  return (
    <group name="living_world_simulation_3d">
      <LivingWorldLandLayer
        planetId={props.planetId}
        seedSkin={props.seedSkin}
        race={props.race}
        oceanLevel={props.oceanLevel}
        cityPlacements={props.cityPlacements}
        villageOrigin={props.villageOrigin}
        getGroundY={props.getGroundY}
        prefersReducedMotion={props.prefersReducedMotion}
        focusTargetRef={props.focusTargetRef}
        timeOfDayRef={props.timeOfDayRef}
        timeOfDay={props.timeOfDay}
        graphicsQuality={props.graphicsQuality}
        thermalPresetId={props.thermalPresetId}
        obstacles={props.obstacles}
        hiredMercenaryIds={props.hiredMercenaryIds}
        selectedCreatureId={props.selectedCreatureId}
        selectedCreaturePosRef={props.selectedCreaturePosRef}
        onSelectCreature={props.onSelectCreature}
        onSelectMercenary={props.onSelectMercenary}
      />
      <LivingWorldShipsLayer
        seedSkin={props.seedSkin}
        oceanLevel={props.oceanLevel}
        getGroundY={props.getGroundY}
        prefersReducedMotion={props.prefersReducedMotion}
        graphicsQuality={props.graphicsQuality}
        thermalPresetId={props.thermalPresetId}
        selectedCreatureId={props.selectedCreatureId}
        selectedCreaturePosRef={props.selectedCreaturePosRef}
        onSelectCreature={props.onSelectCreature}
      />
      <LivingWorldUnderwaterLayer
        planetId={props.planetId}
        oceanLevel={props.oceanLevel}
        getGroundY={props.getGroundY}
        prefersReducedMotion={props.prefersReducedMotion}
        graphicsQuality={props.graphicsQuality}
        thermalPresetId={props.thermalPresetId}
        selectedCreatureId={props.selectedCreatureId}
        selectedCreaturePosRef={props.selectedCreaturePosRef}
        onSelectCreature={props.onSelectCreature}
        onUnderwaterHubsReady={props.onUnderwaterHubsReady}
      />
    </group>
  );
});
LivingWorldLayers3D.displayName = 'LivingWorldLayers3D';
