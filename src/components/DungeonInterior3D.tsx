import { createHeroVisualProfile, type HeroVisualProfile } from '../utils/heroVisualProfile';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { WebGLSceneLifecycleGuard } from './WebGLSceneLifecycleGuard';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Coins,
  Compass,
  Crown,
  DoorOpen,
  Eye,
  FastForward,
  Flame,
  Gem,
  Map as MapIcon,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { SEED_SKINS } from '../config/seedSkins';
import { getHeroLevel, HERO_BATTLE_XP_GAIN, resolveHeroRole } from '../data/heroes';
import type { DungeonMonsterModelUrl, DungeonSpec } from '../data/planetLore';
import {
  playArrowReleaseAndHitSfx,
  playBattleHitSfx,
  playDragonRoarAndFireSfx,
  playLaserShotSfx,
  playLevelUpSfx,
  playSoldierDeathSfx,
  playSwordDrawAndClashSfx,
} from '../services/soundEffects';
import type { DungeonDeploymentConfig, DungeonFormationRow, Hero, SeedSkin } from '../types/game';
import { rollDungeonTreasureChest, type DungeonChestOutcome } from '../utils/dungeonTreasureEngine';
import { stepDungeonCombatAiInPlace } from '../utils/dungeonCombatAiEngine';
import {
  createDungeonBossBlackboard,
  evaluateDungeonBossBehaviorInPlace,
  type DungeonBossBlackboard,
  type SeededRngState,
} from '../utils/takvinAi/takvinTacticalBehaviorTree';
import {
  buildDungeonCasualtySummaryFa,
  computeFormationCombatModifiers,
} from '../utils/dungeonSquadPrepEngine';
import {
  preloadRaceCharacterModels,
  RaceAvatar3D,
  resolveRaceArchetype,
  type AvatarActivityMode,
} from './RaceAvatar3D';
import { preloadSafeGLTF, SafeGLTFModel } from './SafeGLTFModel';
import { getGraphicsProfile, type GraphicsQuality } from '../utils/graphicsProfile';
import { patchFresnelRimIntoMaterial } from '../utils/livingWindShader';
import {
  createTwoBoneIkOut,
  solveTwoBoneIkInPlace,
} from '../utils/livingPhysicsAndIkEngine';

const _dungeonIkOut = createTwoBoneIkOut();
import type { DaoLawDefinition } from '../utils/threeThousandDaosEngine';
import { computeDaoCombatVfxProfile } from '../utils/daoCombatVfxEngine';
import {
  buildDaoCombatVfxGroup,
  disposeDaoCombatVfxGroup,
  updateDaoCombatVfxGroup,
} from '../utils/daoCombatVfx3DBuilder';
import { createDungeonArenaAuraVisualDescriptor } from '../utils/dungeonArenaAuraVisual';
import {
  movePlayerToDungeonRoom,
  revealSecretDungeonRoom,
  type DungeonCreatureProfile,
  type DungeonDirection,
  type DungeonRoomNode,
  type MultiRoomDungeonMap,
} from '../utils/multiRoomDungeonGenerator';
import {
  buildMultiRoomDungeonMapFromWfc,
  computeWfcRoomArchitecture,
  generateDungeonWfcLayout,
  type DungeonWfcLayoutResult,
  type WfcRoomArchitecturePlan,
} from '../utils/dungeonWfcLayoutEngine';
import DungeonCreatureInspectCard from './DungeonCreatureInspectCard';
import DungeonMinimapHud from './DungeonMinimapHud';
import {
  evaluateDungeonBossChestLock,
  resolveDungeonRoomCombat,
  rollDungeonLootForRoom,
  type DungeonLootReward,
} from '../utils/dungeonLootAndBossEngine';
import {
  mergeLootIntoBag,
  rollDungeonRoomLoot,
  type DungeonRoomLootType,
  type LootRarity,
  type SecretBossDropResult,
} from '../utils/dungeonSecretLootEngine';
import {
  buildTenRoomDungeonProgress,
  computeBalancedEnemyStats,
  resolveInheritedUnitRaceId,
} from '../utils/heroHunterDungeonBalanceEngine';
import { type CombatVfxKind } from '../utils/combatVfxSyncPoolEngine';
import {
  createCombatVfxPool as createParticleVfxPool,
  MAX_COMBAT_VFX_PARTICLES,
  resetCombatVfxPoolInPlace as resetParticleVfxPoolInPlace,
  resolveCombatVfxCapacity,
  setCombatVfxPoolCapacityInPlace,
  spawnVfxBurst,
  type CombatVfxBurstKind,
  type CombatVfxPool,
} from '../utils/combatVfxPoolEngine';
import { CombatVfxInstancedLayer3D } from './CombatVfxInstancedLayer3D';
import {
  createShatterDebrisPool,
  MAX_SHATTER_DEBRIS,
  resetShatterDebrisPoolInPlace,
  resolveShatterDebrisCapacity,
  setShatterDebrisPoolCapacityInPlace,
  spawnShatterBurst,
  type ShatterDebrisPool,
} from '../utils/meshShatterDebrisEngine';
import { MeshShatterDebrisLayer3D } from './MeshShatterDebrisLayer3D';
import { isThermalPresetId, type ThermalPresetId } from '../utils/thermalPerformanceEngine';
import {
  resolveInitialThermalProfile,
  THERMAL_PROFILE_CHANGE_EVENT,
} from '../utils/planetThermalRuntimeBridge';
import {
  buildDungeonDoorways,
  buildDungeonObstacles,
  checkPrefersReducedMotion,
  DEFAULT_DUNGEON_CAMERA_CONFIG,
  DEFAULT_DUNGEON_CHAMBER,
  getDungeonOrbitControllerConstraints,
  resolveDungeonCameraCollisionInPlace,
  type AABBBox,
  type DungeonCameraCollisionResult,
  type DungeonDoorDirection,
  type DungeonDoorwayOpening,
} from '../utils/dungeonCameraConstraintEngine';

// Preload dungeon & monster GLB assets once
preloadSafeGLTF('/models/dungeon_gate.glb');
preloadSafeGLTF('/models/golem_titan.glb');
preloadSafeGLTF('/models/dragon_beast.glb');
preloadSafeGLTF('/models/insect_creature.glb');
preloadRaceCharacterModels();

export interface DungeonRoomRewardPayload {
  gold?: number;
  energy?: number;
  messageFa: string;
}

export interface DungeonCasualtiesReportPayload {
  readonly soldiersDeployed: number;
  readonly soldiersLost: number;
  readonly deployedHeroIds: string[];
  readonly fallenHeroIds: string[];
  readonly outcome: 'VICTORY' | 'DEFEAT' | 'RETREAT';
}

export interface DungeonCasualtiesSummaryResult {
  readonly remainingTotalSoldiers: number;
  readonly summaryFa: string;
}

export interface DungeonInterior3DProps {
  dungeon: DungeonSpec;
  seedSkin: SeedSkin;
  planetRace: string;
  heroes: Hero[];
  deployment: DungeonDeploymentConfig | null;
  availableSoldiers: number;
  isCleared: boolean;
  graphicsQuality?: GraphicsQuality;
  thermalPresetId?: ThermalPresetId;
  activeCombatDaoLaw?: DaoLawDefinition | null;
  hasHotelRumor?: boolean;
  playerPower?: number;
  onRoomReward?: (reward: DungeonRoomRewardPayload) => void;
  onClaimDungeonLoot?: (loot: DungeonLootReward) => void;
  onCasualtiesResolved?: (
    payload: DungeonCasualtiesReportPayload,
  ) => DungeonCasualtiesSummaryResult | void;
  onOpenBarracks?: () => void;
  onVictory: (
    dungeon: DungeonSpec,
    squadHeroIds: string[],
    chestOutcome: DungeonChestOutcome,
    deployment: DungeonDeploymentConfig | null,
  ) => Promise<void> | void;
  onReturnToPlanet: () => void;
}

type BattleOutcome = 'FIGHTING' | 'VICTORY' | 'DEFEAT';
type CameraPreset = 'tactical' | 'closeup' | 'boss';
type CombatWeaponRole = 'melee' | 'arrow' | 'bullet' | 'magic';
type UnitKind = 'hero' | 'soldier' | 'guardian' | 'boss';
type ProjectileKind = 'arrow' | 'bullet' | 'magic' | 'enemy_bolt';

interface CombatUnit {
  id: string;
  name: string;
  team: 'player' | 'enemy';
  kind: UnitKind;
  weaponRole: CombatWeaponRole;
  x: number;
  y: number;
  z: number;
  facingYaw: number;
  radius: number;
  hp: number;
  maxHp: number;
  damage: number;
  attackRange: number;
  attackCooldown: number;
  cooldownTimer: number;
  moveSpeed: number;
  alive: boolean;
  deathTimer: number;
  attackAnimTimer: number;
  hitFlashTimer: number;
  walkPhase: number;
  // Visual metadata
  hero?: Hero;
  visualProfile?: HeroVisualProfile;
  heroClassKey?: 'warrior' | 'mage' | 'researcher' | 'guardian';
  formationRow?: DungeonFormationRow;
  primaryColor: string;
  accentColor: string;
  isMercenary?: boolean;
  modelUrl?: DungeonMonsterModelUrl;
  barHeight: number;
  barWidth: number;
}

interface ProjectileState {
  active: boolean;
  kind: ProjectileKind;
  startX: number;
  startY: number;
  startZ: number;
  endX: number;
  endY: number;
  endZ: number;
  arcHeight: number;
  progress: number;
  duration: number;
  targetId: string;
  damage: number;
  isCrit: boolean;
  fromHero: boolean;
  color: string;
}

interface FloatingDamageEntry {
  active: boolean;
  worldX: number;
  worldY: number;
  worldZ: number;
  text: string;
  color: string;
  isCrit: boolean;
  age: number;
  duration: number;
}

interface HeroHudStatus {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  alive: boolean;
}

interface HudSnapshot {
  outcome: BattleOutcome;
  bossHp: number;
  bossMaxHp: number;
  allyHp: number;
  allyMaxHp: number;
  heroesAlive: number;
  heroesTotal: number;
  soldiersAlive: number;
  soldiersTotal: number;
  enemiesAlive: number;
  enemiesTotal: number;
  elapsedSec: number;
  heroStatuses: HeroHudStatus[];
}

// Pre-allocated HP bar colors (Zero-Allocation in useFrame)
const _hpColorHealthy = new THREE.Color('#22c55e');
const _hpColorWarn = new THREE.Color('#facc15');
const _hpColorCritical = new THREE.Color('#ef4444');

const MAX_PROJECTILES = 48;
const MAX_FLOATING_NUMBERS = 24;

// Pre-allocated scratch objects to guarantee zero GC allocations inside useFrame
const _projVec = new THREE.Vector3();
const _dirVec = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _lookQuat = new THREE.Quaternion();
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _dungeonCamScratchRes: DungeonCameraCollisionResult = {
  hasCollision: false,
  hitDistance: 0,
  safeDistance: 0,
  originalDistance: 0,
  obstacleKind: 'none',
};
const _dungeonBossBtScratch: DungeonBossBlackboard = createDungeonBossBlackboard();
const _dungeonBossBtRng: SeededRngState = { state: 0x7a4b9c23 };
let _lastDungeonBossUnitId = '';

// Pre-allocated scratch transforms for WFC InstancedMesh architecture (zero GC churn)
const _wfcMat4 = new THREE.Matrix4();
const _wfcPos = new THREE.Vector3();
const _wfcQuat = new THREE.Quaternion();
const _wfcScale = new THREE.Vector3();
const _wfcEuler = new THREE.Euler();

const WFC_MAX_PILLARS = 12;
const WFC_MAX_ARCHES = 6;
const WFC_MAX_BUTTRESSES = 10;

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return false;
  }
}

function resolveHeroCombatRole(hero: Hero): CombatWeaponRole {
  const role = resolveHeroRole(hero.heroClass);
  const arch = resolveRaceArchetype(hero.race);
  if (arch === 'cyborg' || arch === 'alien') return 'bullet';
  if (arch === 'elf') return role === 'warrior' ? 'arrow' : 'arrow';
  if (role === 'mage' || role === 'researcher' || arch === 'angel' || arch === 'dragon') {
    return 'magic';
  }
  return 'melee';
}

function createMossyFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1d2228';
    ctx.fillRect(0, 0, 512, 512);

    const tile = 64;
    for (let gy = 0; gy < 8; gy += 1) {
      for (let gx = 0; gx < 8; gx += 1) {
        const offsetX = gy % 2 === 1 ? tile * 0.5 : 0;
        const x = (gx * tile + offsetX) % 512;
        const y = gy * tile;
        const shade = 44 + ((gx * 17 + gy * 31) % 18);
        const greenTint = (gx + gy) % 3 === 0 ? 5 : 0;
        ctx.fillStyle = `rgb(${shade}, ${shade + 4 + greenTint}, ${shade + 8})`;
        ctx.fillRect(x + 3, y + 3, tile - 6, tile - 6);

        // Bevel highlight
        ctx.strokeStyle = 'rgba(200, 215, 225, 0.08)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 4, y + 4, tile - 8, tile - 8);

        // Deep mortar seam
        ctx.strokeStyle = 'rgba(8, 10, 14, 0.78)';
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 1.5, y + 1.5, tile - 3, tile - 3);
      }
    }

    // Organic stone grain & damp moss patches in crevices
    for (let i = 0; i < 420; i += 1) {
      const rx = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      const ry = (Math.sin(i * 78.233) * 43758.5453) % 1;
      const px = Math.abs(rx) * 512;
      const py = Math.abs(ry) * 512;
      const isMoss = i % 3 === 0;
      ctx.fillStyle = isMoss
        ? `rgba(${34 + (i % 18)}, ${68 + (i % 28)}, ${38 + (i % 16)}, ${0.22 + (i % 5) * 0.05})`
        : `rgba(18, 22, 28, ${0.18 + (i % 4) * 0.05})`;
      ctx.beginPath();
      ctx.arc(px, py, isMoss ? 4 + (i % 9) : 1.5 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 8);
  tex.anisotropy = 4;
  return tex;
}

function createCarvedStoneWallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#181c22';
    ctx.fillRect(0, 0, 512, 512);

    const rowH = 48;
    for (let r = 0; r < 11; r += 1) {
      const y = r * rowH;
      const offset = r % 2 === 0 ? 0 : 48;
      for (let c = -1; c < 6; c += 1) {
        const x = c * 96 + offset;
        const v = 40 + ((r * 19 + c * 29 + 100) % 20);
        ctx.fillStyle = `rgb(${v}, ${v + 3}, ${v + 6})`;
        ctx.fillRect(x + 2, y + 2, 92, rowH - 4);
        ctx.strokeStyle = 'rgba(210, 220, 235, 0.06)';
        ctx.strokeRect(x + 3, y + 3, 90, rowH - 6);
      }
    }

    // Carved ancient frieze band across the middle
    ctx.fillStyle = 'rgba(14, 18, 24, 0.65)';
    ctx.fillRect(0, 214, 512, 54);
    ctx.strokeStyle = 'rgba(130, 155, 175, 0.25)';
    ctx.lineWidth = 2;
    for (let x = 12; x < 512; x += 32) {
      ctx.strokeRect(x, 224, 20, 34);
      ctx.beginPath();
      ctx.moveTo(x + 10, 228);
      ctx.lineTo(x + 10, 254);
      ctx.stroke();
    }

    // Climbing damp moss near the bottom of stone blocks
    const mossGrad = ctx.createLinearGradient(0, 370, 0, 512);
    mossGrad.addColorStop(0, 'rgba(30, 62, 36, 0)');
    mossGrad.addColorStop(1, 'rgba(36, 76, 42, 0.55)');
    ctx.fillStyle = mossGrad;
    ctx.fillRect(0, 370, 512, 142);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = 4;
  return tex;
}

function createMagicRuneCircleTexture(accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 512);
    const cx = 256;
    const cy = 256;

    // Soft radial inner glow
    const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, 248);
    grad.addColorStop(0, `${accentHex}55`);
    grad.addColorStop(0.55, `${accentHex}24`);
    grad.addColorStop(0.85, `${accentHex}12`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 248, 0, Math.PI * 2);
    ctx.fill();

    // Concentric arcane rings
    ctx.strokeStyle = accentHex;
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 12;

    [232, 206, 152, 92].forEach((r, idx) => {
      ctx.lineWidth = idx === 0 || idx === 2 ? 5 : 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Twin interlocking hexagrams
    const drawPolygon = (sides: number, radius: number, phase: number) => {
      ctx.beginPath();
      for (let i = 0; i <= sides; i += 1) {
        const a = (i / sides) * Math.PI * 2 + phase;
        const px = cx + Math.cos(a) * radius;
        const py = cy + Math.sin(a) * radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };
    ctx.lineWidth = 3;
    drawPolygon(6, 204, 0);
    drawPolygon(6, 204, Math.PI / 6);
    drawPolygon(3, 150, -Math.PI / 2);
    drawPolygon(3, 150, Math.PI / 2);

    // Runic notches around the outer ring
    ctx.lineWidth = 3;
    for (let i = 0; i < 24; i += 1) {
      const a = (i / 24) * Math.PI * 2;
      const r1 = 210;
      const r2 = 228;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftParticleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255, 245, 214, 1)');
    grad.addColorStop(0.4, 'rgba(255, 210, 140, 0.55)');
    grad.addColorStop(1, 'rgba(255, 180, 90, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const ROOM_DIRECTIONS: readonly DungeonDirection[] = ['N', 'S', 'E', 'W'];

const DOOR_DIRECTION_LABEL_FA: Record<DungeonDirection, string> = {
  N: 'شمال',
  S: 'جنوب',
  E: 'شرق',
  W: 'غرب',
};

const DOOR_WALL_TRANSFORMS: Record<
  DungeonDirection,
  { pos: [number, number, number]; rotY: number }
> = {
  N: { pos: [0, 0, -16.62], rotY: 0 },
  S: { pos: [0, 0, 13.78], rotY: Math.PI },
  E: { pos: [8.64, 0, 1.5], rotY: -Math.PI / 2 },
  W: { pos: [-8.64, 0, 1.5], rotY: Math.PI / 2 },
};

function findAdjacentHiddenSecretDirection(
  map: MultiRoomDungeonMap,
  room: DungeonRoomNode | undefined,
): DungeonDirection | null {
  if (!room) return null;
  for (let i = 0; i < ROOM_DIRECTIONS.length; i += 1) {
    const dir = ROOM_DIRECTIONS[i];
    const targetId = room.connections[dir];
    if (!targetId) continue;
    const neighbor = map.rooms[targetId];
    if (neighbor && neighbor.type === 'secret_boss' && neighbor.isHiddenSecret) {
      return dir;
    }
  }
  return null;
}

function isCombatEncounterRoom(room: DungeonRoomNode | undefined): boolean {
  if (!room || room.cleared) return false;
  return room.type === 'combat' || room.type === 'boss' || room.type === 'secret_boss';
}

interface CollectedDungeonLootBagItem {
  itemId: string;
  nameFa?: string;
  kind?: string;
  rarity?: LootRarity;
  quantity: number;
}

function computeDungeonRoomLootSeed(
  seedKey: string,
  roomId: string,
  battleNonce: number,
): number {
  const text = `${seedKey}:${roomId}:${battleNonce}`;
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) || 1;
}

const SECRET_LOOT_RARITY_BADGE_STYLE: Record<
  LootRarity,
  { badgeCls: string; labelFa: string }
> = {
  common: {
    badgeCls: 'bg-slate-800/90 border-slate-600/70 text-slate-200',
    labelFa: 'معمولی',
  },
  rare: {
    badgeCls: 'bg-sky-500/20 border-sky-400/60 text-sky-200',
    labelFa: 'کمیاب',
  },
  epic: {
    badgeCls: 'bg-purple-500/20 border-purple-400/60 text-purple-200',
    labelFa: 'حماسی',
  },
  legendary: {
    badgeCls: 'bg-amber-500/20 border-amber-400/70 text-amber-200',
    labelFa: 'افسانه‌ای',
  },
};

function buildInitialUnits(
  dungeon: DungeonSpec,
  seedSkin: SeedSkin,
  planetRace: string,
  heroes: Hero[],
  deployment: DungeonDeploymentConfig | null,
  availableSoldiers: number,
  currentRoom?: DungeonRoomNode,
): CombatUnit[] {
  const units: CombatUnit[] = [];
  const sortedHeroes = heroes.slice().sort((a, b) => b.power - a.power);
  const deployedHeroes =
    deployment && deployment.heroIds.length > 0
      ? sortedHeroes.filter((h) => deployment.heroIds.includes(h.id))
      : sortedHeroes.slice(0, 5);
  const effectiveHeroes = deployedHeroes.length > 0 ? deployedHeroes : sortedHeroes.slice(0, 1);

  const isSolo = deployment?.mode === 'solo_hero';
  const isMerc = deployment?.mode === 'mercenaries';
  const deploymentBonusPerHero = deployment
    ? Math.round(((deployment.bonusPower ?? 0) / Math.max(1, effectiveHeroes.length)) * 0.22)
    : 0;

  const hasRoomCombat = !currentRoom || isCombatEncounterRoom(currentRoom);

  // 1) Player Heroes entering through the chamber (z ~ +7.5 to +9.8)
  const heroCount = effectiveHeroes.length;
  effectiveHeroes.forEach((hero, idx) => {
    const heroSkin = SEED_SKINS[hero.seedId] ?? seedSkin;
    const role = resolveHeroRole(hero.heroClass);
    const weaponRole = resolveHeroCombatRole(hero);
    const lvl = getHeroLevel(hero);
    const heroFormationRow: DungeonFormationRow =
      deployment?.heroFormationRows?.[hero.id] ??
      (weaponRole === 'melee' ? 'frontline' : 'backline');
    const spreadX = heroCount === 1 ? 0 : (idx - (heroCount - 1) / 2) * 2.15;
    const startZ = hasRoomCombat
      ? heroFormationRow === 'frontline'
        ? 6.9 + Math.abs(spreadX) * 0.14
        : heroFormationRow === 'midline'
          ? 8.4 + Math.abs(spreadX) * 0.14
          : 10.2 + Math.abs(spreadX) * 0.12
      : 0.85 + Math.abs(spreadX) * 0.14;
    const effectivePower = Math.max(24, hero.power + lvl * 4 + deploymentBonusPerHero);
    const maxHp = Math.round((isSolo ? 560 : 320) + effectivePower * (isSolo ? 6.8 : 4.6));
    const dmg = Math.round((isSolo ? 24 : 16) + effectivePower * (isSolo ? 0.56 : 0.42));

    units.push({
      id: `hero_${hero.id}`,
      name: hero.name,
      team: 'player',
      kind: 'hero',
      weaponRole,
      x: spreadX,
      y: 0,
      z: startZ,
      facingYaw: Math.PI,
      radius: 0.65,
      hp: maxHp,
      maxHp,
      damage: dmg,
      attackRange: weaponRole === 'melee' ? 2.15 : weaponRole === 'bullet' ? 11.2 : 9.8,
      attackCooldown: weaponRole === 'bullet' ? 0.85 : weaponRole === 'melee' ? 0.92 : 1.08,
      cooldownTimer: 0.25 + idx * 0.12,
      moveSpeed: weaponRole === 'melee' ? 3.55 : 2.85,
      alive: true,
      deathTimer: 0,
      attackAnimTimer: 0,
      hitFlashTimer: 0,
      walkPhase: idx * 1.1,
      hero,
      visualProfile: createHeroVisualProfile(hero),
      heroClassKey: role,
      formationRow: heroFormationRow,
      primaryColor: heroSkin.primaryColor,
      accentColor: heroSkin.accentColor,
      barHeight: 2.35,
      barWidth: 1.45,
    });
  });

  // 2) Player Soldier Squads (full squad in combat/boss rooms; compact escort in peaceful rooms)
  if (!isSolo) {
    const prepFormation = deployment?.formationCounts;
    const hasExplicitFormation = Boolean(prepFormation);
    const explicitTotal = hasExplicitFormation
      ? Math.max(
          0,
          (prepFormation!.frontline ?? 0) +
            (prepFormation!.midline ?? 0) +
            (prepFormation!.backline ?? 0),
        )
      : 0;
    const rawCount = hasExplicitFormation
      ? Math.min(20, explicitTotal)
      : isMerc
        ? Math.max(12, Math.min(20, Math.round((deployment?.mercenaryCount ?? 18) * 0.5 + 8)))
        : Math.max(10, Math.min(20, Math.round(Math.max(availableSoldiers, 12) * 0.45 + 6)));
    const effectiveSoldierCount = hasRoomCombat ? rawCount : Math.min(6, rawCount);
    const inheritedSoldierRace = resolveInheritedUnitRaceId(undefined, planetRace);
    const arch = resolveRaceArchetype(inheritedSoldierRace);
    const rangedTypeForRace: CombatWeaponRole =
      arch === 'cyborg' || arch === 'alien' ? 'bullet' : 'arrow';

    let meleeCount = Math.ceil(effectiveSoldierCount * 0.55);
    let midCount = 0;
    let rangedCount = effectiveSoldierCount - meleeCount;
    if (hasExplicitFormation && explicitTotal > 0 && effectiveSoldierCount > 0) {
      const scale = effectiveSoldierCount / explicitTotal;
      meleeCount = Math.round((prepFormation!.frontline ?? 0) * scale);
      rangedCount = Math.round((prepFormation!.backline ?? 0) * scale);
      midCount = Math.max(0, effectiveSoldierCount - meleeCount - rangedCount);
      while (meleeCount + midCount + rangedCount > effectiveSoldierCount) {
        if (midCount > 0) midCount -= 1;
        else if (rangedCount > 0) rangedCount -= 1;
        else meleeCount -= 1;
      }
      while (meleeCount + midCount + rangedCount < effectiveSoldierCount) {
        meleeCount += 1;
      }
    }
    const avgHeroPower =
      effectiveHeroes.reduce((sum, h) => sum + h.power, 0) / Math.max(1, effectiveHeroes.length);
    const squadScale = Math.max(1, (avgHeroPower + (isMerc ? 30 : 0)) / 55);

    const meleeSlots = meleeCount + midCount;
    for (let i = 0; i < meleeSlots; i += 1) {
      const isMidRow = i >= meleeCount;
      const rowIdx = isMidRow ? i - meleeCount : i;
      const col = rowIdx % 6;
      const row = Math.floor(rowIdx / 6);
      const sx =
        (col - Math.min(2.5, ((isMidRow ? midCount : meleeCount) - 1) / 2)) * 1.45 +
        (row % 2 === 1 ? 0.45 : 0);
      const sz = (hasRoomCombat ? (isMidRow ? 7.8 : 5.9) : isMidRow ? 3.55 : 2.55) + row * 1.0;
      const hp = Math.round((105 + (isMerc ? 35 : 0)) * (0.85 + squadScale * 0.35));
      const dmg = Math.round((9 + (isMerc ? 4 : 0)) * (0.85 + squadScale * 0.32));

      units.push({
        id: `soldier_m_${i}`,
        visualProfile: createHeroVisualProfile({
          id: `soldier_m_${i}`,
          race: inheritedSoldierRace,
          heroClass: 'warrior',
          rarity: 'common',
        }),
        name: isMerc ? 'مزدور پیاده‌نظام' : isMidRow ? 'سرباز میان‌دار' : 'سرباز خط مقدم',
        team: 'player',
        kind: 'soldier',
        weaponRole: 'melee',
        formationRow: isMidRow ? 'midline' : 'frontline',
        x: sx,
        y: 0,
        z: sz,
        facingYaw: Math.PI,
        radius: 0.44,
        hp,
        maxHp: hp,
        damage: dmg,
        attackRange: 1.75,
        attackCooldown: 1.05 + (i % 3) * 0.08,
        cooldownTimer: 0.3 + (i % 5) * 0.14,
        moveSpeed: 3.15 + (i % 3) * 0.15,
        alive: true,
        deathTimer: 0,
        attackAnimTimer: 0,
        hitFlashTimer: 0,
        walkPhase: i * 0.7,
        primaryColor: isMerc ? '#d97706' : seedSkin.primaryColor,
        accentColor: isMerc ? '#fde68a' : seedSkin.accentColor,
        isMercenary: isMerc,
        barHeight: 1.48,
        barWidth: 0.82,
      });
    }

    for (let i = 0; i < rangedCount; i += 1) {
      const col = i % 5;
      const row = Math.floor(i / 5);
      const sx = (col - Math.min(2, (rangedCount - 1) / 2)) * 1.7 + (row % 2 === 1 ? 0.5 : 0);
      const sz = (hasRoomCombat ? 10.6 : 9.2) + row * 1.25;
      const rKind: CombatWeaponRole =
        rangedTypeForRace === 'bullet'
          ? i % 3 === 0
            ? 'arrow'
            : 'bullet'
          : i % 3 === 2
            ? 'bullet'
            : 'arrow';
      const hp = Math.round((82 + (isMerc ? 24 : 0)) * (0.85 + squadScale * 0.32));
      const dmg = Math.round((11 + (isMerc ? 4 : 0)) * (0.85 + squadScale * 0.34));

      units.push({
        id: `soldier_r_${i}`,
        visualProfile: createHeroVisualProfile({
          id: `soldier_r_${i}`,
          race: inheritedSoldierRace,
          heroClass: rKind === 'bullet' ? 'mage' : 'researcher',
          rarity: 'common',
        }),
        name: rKind === 'bullet' ? 'تفنگدار یگان' : 'کماندار یگان',
        team: 'player',
        kind: 'soldier',
        weaponRole: rKind,
        formationRow: 'backline',
        x: sx,
        y: 0,
        z: sz,
        facingYaw: Math.PI,
        radius: 0.42,
        hp,
        maxHp: hp,
        damage: dmg,
        attackRange: rKind === 'bullet' ? 11.4 : 10.2,
        attackCooldown: rKind === 'bullet' ? 1.05 : 1.22,
        cooldownTimer: 0.35 + (i % 4) * 0.18,
        moveSpeed: 2.6,
        alive: true,
        deathTimer: 0,
        attackAnimTimer: 0,
        hitFlashTimer: 0,
        walkPhase: i * 0.9,
        primaryColor: isMerc ? '#b45309' : seedSkin.primaryColor,
        accentColor: rKind === 'bullet' ? '#38bdf8' : '#fbbf24',
        isMercenary: isMerc,
        barHeight: 1.48,
        barWidth: 0.82,
      });
    }
  }

  // Non-combat or already-cleared rooms do not spawn enemies
  if (!hasRoomCombat) {
    return units;
  }

  const isBossRoom = !currentRoom || currentRoom.type === 'boss';
  const isSecretBossRoom = currentRoom?.type === 'secret_boss';

  const playerSquadHpSum = Math.max(
    220,
    units.reduce((sum, u) => sum + u.maxHp, 0),
  );
  const playerSquadPowerSum = Math.max(
    45,
    effectiveHeroes.reduce((sum, h) => sum + Math.max(20, h.power + getHeroLevel(h) * 4), 0) +
      Math.max(0, units.length - effectiveHeroes.length) * 14,
  );
  const guardianCount = isBossRoom
    ? Math.min(8, Math.max(5, 4 + dungeon.recommendedLevel))
    : isSecretBossRoom
      ? Math.min(6, Math.max(4, 3 + dungeon.recommendedLevel))
      : Math.min(6, Math.max(3, 2 + (currentRoom?.creatures.length ?? 1) * 2));

  const balancedGuardianEncounter = computeBalancedEnemyStats({
    playerPower: playerSquadPowerSum,
    playerHp: Math.round(playerSquadHpSum / Math.max(2, guardianCount * 0.8)),
    stageLevel: Math.max(1, dungeon.recommendedLevel),
    difficultyTier: isSecretBossRoom || isBossRoom ? 'elite' : 'normal',
  });
  const guardianHpBase = balancedGuardianEncounter.enemyHp;
  const dungeonDeficitMult =
    playerSquadPowerSum < balancedGuardianEncounter.recommendedPower
      ? Math.min(
          1.45,
          1 +
            ((balancedGuardianEncounter.recommendedPower - playerSquadPowerSum) /
              Math.max(1, balancedGuardianEncounter.recommendedPower)) *
              0.7,
        )
      : 1;
  const guardianDmgBase = Math.max(
    8,
    Math.round(balancedGuardianEncounter.enemyAttack * 0.95 * dungeonDeficitMult),
  );

  for (let i = 0; i < guardianCount; i += 1) {
    const isFront = i < Math.ceil(guardianCount * 0.65);
    const groupIdx = isFront ? i : i - Math.ceil(guardianCount * 0.65);
    const groupSize = isFront
      ? Math.ceil(guardianCount * 0.65)
      : guardianCount - Math.ceil(guardianCount * 0.65);
    const gx = groupSize === 1 ? 0 : (groupIdx - (groupSize - 1) / 2) * 2.55;
    const gz = isFront ? -5.8 - (i % 2) * 1.1 : -8.4;
    const isRangedGuardian = !isFront && i % 2 === 1;
    const gModel: DungeonMonsterModelUrl =
      (dungeon.id === 'dungeon_abyssal_sanctum' || isSecretBossRoom) && i % 2 === 1
        ? '/models/insect_creature.glb'
        : dungeon.guardianModelUrl;
    const roomCreature =
      currentRoom && currentRoom.creatures.length > 0
        ? currentRoom.creatures[i % currentRoom.creatures.length]
        : undefined;

    units.push({
      id: `guardian_${i}`,
      name:
        roomCreature?.nameFa ??
        dungeon.floorWaves[i % dungeon.floorWaves.length]?.name ??
        'نگهبان سیاهچال',
      team: 'enemy',
      kind: 'guardian',
      weaponRole: isRangedGuardian ? 'magic' : 'melee',
      x: gx,
      y: 0,
      z: gz,
      facingYaw: 0,
      radius: 0.72,
      hp: guardianHpBase,
      maxHp: guardianHpBase,
      damage: guardianDmgBase,
      attackRange: isRangedGuardian ? 10.2 : 2.25,
      attackCooldown: isRangedGuardian ? 1.45 : 1.18 + (i % 3) * 0.08,
      cooldownTimer: 0.25 + (i % 4) * 0.1,
      moveSpeed: isRangedGuardian ? 2.35 : 3.05,
      alive: true,
      deathTimer: 0,
      attackAnimTimer: 0,
      hitFlashTimer: 0,
      walkPhase: i * 1.3,
      primaryColor: isSecretBossRoom ? '#581c87' : '#4c1d95',
      accentColor: isSecretBossRoom ? '#e879f9' : dungeon.accentColor,
      modelUrl: gModel,
      barHeight: 2.15,
      barWidth: 1.25,
    });
  }

  // 4) Boss / Secret Boss stationed on the raised sanctum dais at z = -10.8
  if (isBossRoom || isSecretBossRoom) {
    const balancedBossEncounter = computeBalancedEnemyStats({
      playerPower: playerSquadPowerSum,
      playerHp: Math.round(playerSquadHpSum * 0.65),
      stageLevel: Math.max(1, dungeon.recommendedLevel),
      difficultyTier: isSecretBossRoom ? 'boss' : 'mini_boss',
    });
    const bossHp = balancedBossEncounter.enemyHp;
    const bossDeficitMult =
      playerSquadPowerSum < balancedBossEncounter.recommendedPower
        ? Math.min(
            1.5,
            1 +
              ((balancedBossEncounter.recommendedPower - playerSquadPowerSum) /
                Math.max(1, balancedBossEncounter.recommendedPower)) *
                0.8,
          )
        : 1;
    const bossDmg = Math.max(
      16,
      Math.round(balancedBossEncounter.enemyAttack * 1.08 * bossDeficitMult),
    );
    const secretCreatureName = isSecretBossRoom
      ? currentRoom?.creatures[0]?.nameFa ?? 'باس مخفی سیاه‌چال'
      : dungeon.bossName;

    units.push({
      id: 'dungeon_boss',
      name: secretCreatureName,
      team: 'enemy',
      kind: 'boss',
      weaponRole: dungeon.bossModelUrl === '/models/dragon_beast.glb' ? 'magic' : 'melee',
      x: 0,
      y: 0.28,
      z: -10.8,
      facingYaw: 0,
      radius: 1.45,
      hp: bossHp,
      maxHp: bossHp,
      damage: bossDmg,
      attackRange: dungeon.bossModelUrl === '/models/dragon_beast.glb' ? 8.8 : 3.15,
      attackCooldown: 1.38,
      cooldownTimer: 0.45,
      moveSpeed: 2.55,
      alive: true,
      deathTimer: 0,
      attackAnimTimer: 0,
      hitFlashTimer: 0,
      walkPhase: 0,
      primaryColor: isSecretBossRoom ? '#4a044e' : '#7f1d1d',
      accentColor: isSecretBossRoom ? '#fbbf24' : dungeon.accentColor,
      modelUrl: dungeon.bossModelUrl,
      barHeight: 3.95,
      barWidth: 2.7,
    });
  }

  return units;
}

/**
 * Mounts procedural RoomEnvironment PMREM + atmospheric exponential fog
 */
const DungeonEnvironmentRig: React.FC<{ isFiery: boolean }> = ({ isFiery }) => {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    const prevEnv = scene.environment;
    const prevFog = scene.fog;
    const prevBg = scene.background;

    const bgHex = isFiery ? '#140908' : '#0b0c14';
    scene.environment = envTarget.texture;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.022);

    return () => {
      scene.environment = prevEnv;
      scene.fog = prevFog;
      scene.background = prevBg;
      envTarget.dispose();
      roomEnv.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, isFiery]);

  return null;
};

/**
 * Instanced Low-Poly WFC Architecture Layer (replaces ~60+ individual pillar/arch/buttress
 * draw calls with 7-8 shared InstancedMeshes and deterministic .dispose() cleanup).
 */
const WfcInstancedArchitectureLayer: React.FC<{
  plan: WfcRoomArchitecturePlan;
  wallTex: THREE.CanvasTexture;
  wallColor: string;
  mossColor: string;
  roomAccentColor: string;
  isSoftwareGl: boolean;
  isLowQuality: boolean;
}> = ({
  plan,
  wallTex,
  wallColor,
  mossColor,
  roomAccentColor,
  isSoftwareGl,
  isLowQuality,
}) => {
  const plinthRef = useRef<THREE.InstancedMesh>(null);
  const collarRef = useRef<THREE.InstancedMesh>(null);
  const shaftRef = useRef<THREE.InstancedMesh>(null);
  const runeBandRef = useRef<THREE.InstancedMesh>(null);
  const capitalRef = useRef<THREE.InstancedMesh>(null);
  const mossTuftRef = useRef<THREE.InstancedMesh>(null);
  const archRef = useRef<THREE.InstancedMesh>(null);
  const buttressRef = useRef<THREE.InstancedMesh>(null);

  const resources = useMemo(() => {
    const plinthGeo = new THREE.CylinderGeometry(1.02, 1.18, 0.64, 8);
    const collarGeo = new THREE.CylinderGeometry(0.8, 0.88, 0.44, 10);
    const shaftGeo = new THREE.CylinderGeometry(0.64, 0.72, 6.3, 12);
    const runeBandGeo = new THREE.CylinderGeometry(0.71, 0.71, 0.38, 12);
    const capitalGeo = new THREE.CylinderGeometry(1.16, 0.9, 0.58, 8);
    const mossGeo = new THREE.DodecahedronGeometry(0.32, 0);
    const archGeo = new THREE.CylinderGeometry(0.38, 0.38, 15.2, 8);
    archGeo.rotateZ(Math.PI / 2);
    const buttressGeo = new THREE.BoxGeometry(0.85, 1.0, 1.0);

    const plinthMat = new THREE.MeshStandardMaterial({ color: '#2a313b', roughness: 0.9 });
    const collarMat = new THREE.MeshStandardMaterial({ color: '#1b6b76', roughness: 0.46, metalness: 0.28 });
    const shaftMat = new THREE.MeshStandardMaterial({ map: wallTex, color: wallColor, roughness: 0.86 });
    const runeBandMat = new THREE.MeshStandardMaterial({
      color: roomAccentColor,
      emissive: roomAccentColor,
      emissiveIntensity: 0.85,
      roughness: 0.4,
    });
    const capitalMat = new THREE.MeshStandardMaterial({ color: '#343c48', roughness: 0.84 });
    const archMat = new THREE.MeshStandardMaterial({ color: '#222730', roughness: 0.9 });
    const buttressMat = new THREE.MeshStandardMaterial({ map: wallTex, color: wallColor, roughness: 0.92 });

    return {
      plinthGeo,
      collarGeo,
      shaftGeo,
      runeBandGeo,
      capitalGeo,
      mossGeo,
      archGeo,
      buttressGeo,
      plinthMat,
      collarMat,
      shaftMat,
      runeBandMat,
      capitalMat,
      archMat,
      buttressMat,
    };
  }, [wallTex, wallColor, mossColor, roomAccentColor]);

  useEffect(() => {
    return () => {
      resources.plinthGeo.dispose();
      resources.collarGeo.dispose();
      resources.shaftGeo.dispose();
      resources.runeBandGeo.dispose();
      resources.capitalGeo.dispose();
      resources.mossGeo.dispose();
      resources.archGeo.dispose();
      resources.buttressGeo.dispose();
      resources.plinthMat.dispose();
      resources.collarMat.dispose();
      resources.shaftMat.dispose();
      resources.runeBandMat.dispose();
      resources.capitalMat.dispose();
      resources.archMat.dispose();
      resources.buttressMat.dispose();
    };
  }, [resources]);

  useEffect(() => {
    const pCount = Math.min(WFC_MAX_PILLARS, plan.pillarInstances.length);

    if (plinthRef.current) {
      plinthRef.current.count = pCount;
      for (let i = 0; i < pCount; i += 1) {
        const p = plan.pillarInstances[i];
        _wfcPos.set(p.x, 0.32, p.z);
        _wfcEuler.set(0, 0, 0);
        _wfcQuat.setFromEuler(_wfcEuler);
        _wfcScale.set(p.scaleX, 1, p.scaleZ);
        _wfcMat4.compose(_wfcPos, _wfcQuat, _wfcScale);
        plinthRef.current.setMatrixAt(i, _wfcMat4);
      }
      plinthRef.current.instanceMatrix.needsUpdate = true;
      plinthRef.current.computeBoundingSphere();
    }

    if (collarRef.current) {
      collarRef.current.count = pCount;
      for (let i = 0; i < pCount; i += 1) {
        const p = plan.pillarInstances[i];
        _wfcPos.set(p.x, 0.82, p.z);
        _wfcEuler.set(0, p.rotY, 0);
        _wfcQuat.setFromEuler(_wfcEuler);
        _wfcScale.set(p.scaleX, 1, p.scaleZ);
        _wfcMat4.compose(_wfcPos, _wfcQuat, _wfcScale);
        collarRef.current.setMatrixAt(i, _wfcMat4);
      }
      collarRef.current.instanceMatrix.needsUpdate = true;
      collarRef.current.computeBoundingSphere();
    }

    if (shaftRef.current) {
      shaftRef.current.count = pCount;
      for (let i = 0; i < pCount; i += 1) {
        const p = plan.pillarInstances[i];
        _wfcPos.set(p.x, 4.1 * p.scaleY, p.z);
        _wfcEuler.set(0, p.rotY, 0);
        _wfcQuat.setFromEuler(_wfcEuler);
        _wfcScale.set(p.scaleX, p.scaleY, p.scaleZ);
        _wfcMat4.compose(_wfcPos, _wfcQuat, _wfcScale);
        shaftRef.current.setMatrixAt(i, _wfcMat4);
      }
      shaftRef.current.instanceMatrix.needsUpdate = true;
      shaftRef.current.computeBoundingSphere();
    }

    if (runeBandRef.current) {
      const rCount = Math.min(WFC_MAX_PILLARS, plan.runeBandInstances.length);
      runeBandRef.current.count = rCount;
      for (let i = 0; i < rCount; i += 1) {
        const r = plan.runeBandInstances[i];
        _wfcPos.set(r.x, r.y, r.z);
        _wfcEuler.set(0, 0, 0);
        _wfcQuat.setFromEuler(_wfcEuler);
        _wfcScale.set(1, 1, 1);
        _wfcMat4.compose(_wfcPos, _wfcQuat, _wfcScale);
        runeBandRef.current.setMatrixAt(i, _wfcMat4);
      }
      runeBandRef.current.instanceMatrix.needsUpdate = true;
      runeBandRef.current.computeBoundingSphere();
    }

    if (capitalRef.current) {
      capitalRef.current.count = pCount;
      for (let i = 0; i < pCount; i += 1) {
        const p = plan.pillarInstances[i];
        _wfcPos.set(p.x, 7.45 * p.scaleY, p.z);
        _wfcEuler.set(0, 0, 0);
        _wfcQuat.setFromEuler(_wfcEuler);
        _wfcScale.set(p.scaleX, 1, p.scaleZ);
        _wfcMat4.compose(_wfcPos, _wfcQuat, _wfcScale);
        capitalRef.current.setMatrixAt(i, _wfcMat4);
      }
      capitalRef.current.instanceMatrix.needsUpdate = true;
      capitalRef.current.computeBoundingSphere();
    }

    if (mossTuftRef.current && !isLowQuality) {
      const mCount = Math.min(WFC_MAX_PILLARS, plan.mossTuftInstances.length);
      mossTuftRef.current.count = mCount;
      for (let i = 0; i < mCount; i += 1) {
        const m = plan.mossTuftInstances[i];
        _wfcPos.set(m.x, m.y, m.z);
        _wfcEuler.set(0, m.rotY, 0);
        _wfcQuat.setFromEuler(_wfcEuler);
        _wfcScale.set(m.scaleX, m.scaleY, m.scaleZ);
        _wfcMat4.compose(_wfcPos, _wfcQuat, _wfcScale);
        mossTuftRef.current.setMatrixAt(i, _wfcMat4);
      }
      mossTuftRef.current.instanceMatrix.needsUpdate = true;
      mossTuftRef.current.computeBoundingSphere();
    }

    if (archRef.current) {
      const aCount = Math.min(WFC_MAX_ARCHES, plan.archInstances.length);
      archRef.current.count = aCount;
      for (let i = 0; i < aCount; i += 1) {
        const a = plan.archInstances[i];
        _wfcPos.set(a.x, a.y, a.z);
        _wfcEuler.set(0, a.rotY, 0);
        _wfcQuat.setFromEuler(_wfcEuler);
        _wfcScale.set(a.scaleX, a.scaleY, a.scaleZ);
        _wfcMat4.compose(_wfcPos, _wfcQuat, _wfcScale);
        archRef.current.setMatrixAt(i, _wfcMat4);
      }
      archRef.current.instanceMatrix.needsUpdate = true;
      archRef.current.computeBoundingSphere();
    }

    if (buttressRef.current) {
      const bCount = Math.min(WFC_MAX_BUTTRESSES, plan.wallBlockInstances.length);
      buttressRef.current.count = bCount;
      for (let i = 0; i < bCount; i += 1) {
        const b = plan.wallBlockInstances[i];
        _wfcPos.set(b.x, b.y, b.z);
        _wfcEuler.set(0, b.rotY, 0);
        _wfcQuat.setFromEuler(_wfcEuler);
        _wfcScale.set(b.scaleX, b.scaleY, b.scaleZ);
        _wfcMat4.compose(_wfcPos, _wfcQuat, _wfcScale);
        buttressRef.current.setMatrixAt(i, _wfcMat4);
      }
      buttressRef.current.instanceMatrix.needsUpdate = true;
      buttressRef.current.computeBoundingSphere();
    }
  }, [plan, isLowQuality]);

  return (
    <group>
      <instancedMesh
        ref={plinthRef}
        args={[resources.plinthGeo, resources.plinthMat, WFC_MAX_PILLARS]}
        castShadow={!isSoftwareGl && !isLowQuality}
        receiveShadow={!isSoftwareGl && !isLowQuality}
      />
      <instancedMesh
        ref={collarRef}
        args={[resources.collarGeo, resources.collarMat, WFC_MAX_PILLARS]}
      />
      <instancedMesh
        ref={shaftRef}
        args={[resources.shaftGeo, resources.shaftMat, WFC_MAX_PILLARS]}
        castShadow={!isSoftwareGl && !isLowQuality}
        receiveShadow={!isSoftwareGl && !isLowQuality}
      />
      <instancedMesh
        ref={runeBandRef}
        args={[resources.runeBandGeo, resources.runeBandMat, WFC_MAX_PILLARS]}
      />
      <instancedMesh
        ref={capitalRef}
        args={[resources.capitalGeo, resources.capitalMat, WFC_MAX_PILLARS]}
      />
      {!isLowQuality && (
        <instancedMesh
          ref={mossTuftRef}
          args={[resources.mossGeo, resources.collarMat, WFC_MAX_PILLARS]}
        />
      )}
      <instancedMesh
        ref={archRef}
        args={[resources.archGeo, resources.archMat, WFC_MAX_ARCHES]}
      />
      <instancedMesh
        ref={buttressRef}
        args={[resources.buttressGeo, resources.buttressMat, WFC_MAX_BUTTRESSES]}
      />
    </group>
  );
};

/**
 * Ancient Mossy Stone Hall with Instanced WFC Architecture, Vaulted Arches, Magic Rune Circles,
 * Interactive N/S/E/W Arched Stone Doors, Dynamic Room-Type 3D Props (Trap / Rest Brazier / Treasure Chest / Boss Altar),
 * and Faintly Shimmering Cracked Rune Wall for Hidden Secret Boss Clues
 */
const DungeonHallArchitecture: React.FC<{
  dungeon: DungeonSpec;
  dungeonMap: MultiRoomDungeonMap;
  wfcLayout: DungeonWfcLayoutResult;
  currentRoom: DungeonRoomNode;
  adjacentHiddenSecretDir: DungeonDirection | null;
  hasRestedHere: boolean;
  outcome: BattleOutcome;
  chestOpened: boolean;
  trapsDisarmed: boolean;
  onMoveToRoom: (roomId: string) => void;
  onRevealSecretWall: () => void;
  onRestAtBrazier: () => void;
  onInteractChest: () => void;
  onDisarmTraps: () => void;
  onChallengeBoss: () => void;
  isSoftwareGl: boolean;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  isLowQuality: boolean;
  prefersReducedMotion: boolean;
}> = ({
  dungeon,
  dungeonMap,
  wfcLayout,
  currentRoom,
  adjacentHiddenSecretDir,
  hasRestedHere,
  outcome,
  chestOpened,
  trapsDisarmed,
  onMoveToRoom,
  onRevealSecretWall,
  onRestAtBrazier,
  onInteractChest,
  onDisarmTraps,
  onChallengeBoss,
  isSoftwareGl,
  shadowsEnabled,
  shadowMapSize,
  isLowQuality,
  prefersReducedMotion,
}) => {
  const isFiery = dungeon.portalTheme === 'fiery';
  const isBossRoom = currentRoom.type === 'boss' || currentRoom.type === 'secret_boss';
  const isSecretBossRoom = currentRoom.type === 'secret_boss';
  const isTrapRoom = currentRoom.type === 'trap';
  const isRestRoom = currentRoom.type === 'rest';
  const isTreasureRoom = currentRoom.type === 'treasure';
  const roomAccentColor = isSecretBossRoom
    ? '#fbbf24'
    : isRestRoom
      ? '#38bdf8'
      : isTreasureRoom
        ? '#f59e0b'
        : isTrapRoom
          ? '#f43f5e'
          : dungeon.accentColor;

  const floorTex = useMemo(() => createMossyFloorTexture(), []);
  const wallTex = useMemo(() => createCarvedStoneWallTexture(), []);
  const runeTex = useMemo(
    () => createMagicRuneCircleTexture(roomAccentColor),
    [roomAccentColor],
  );
  const dustTex = useMemo(() => createSoftParticleTexture(), []);

  useEffect(() => {
    return () => {
      floorTex.dispose();
      wallTex.dispose();
      runeTex.dispose();
      dustTex.dispose();
    };
  }, [floorTex, wallTex, runeTex, dustTex]);

  const setPointerCursor = useCallback((active: boolean) => {
    if (typeof document !== 'undefined') {
      document.body.style.cursor = active ? 'pointer' : 'auto';
    }
  }, []);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.body.style.cursor = 'auto';
      }
    };
  }, []);

  const runeCenterRef = useRef<THREE.Mesh>(null);
  const runeBossRef = useRef<THREE.Mesh>(null);
  const runeGateRef = useRef<THREE.Mesh>(null);
  const torchFlameRefs = useRef<Array<THREE.Mesh | null>>([]);
  const torchLightRefs = useRef<Array<THREE.PointLight | null>>([]);
  const chestLidRefs = useRef<Array<THREE.Group | null>>([]);
  const chestGlowRef = useRef<THREE.Mesh>(null);
  const chestCrystalRef = useRef<THREE.Mesh>(null);
  const roomChestLidRef = useRef<THREE.Group>(null);
  const roomChestGlowRef = useRef<THREE.Mesh>(null);
  const roomChestCrystalRef = useRef<THREE.Mesh>(null);
  const trapSpikesGroupRef = useRef<THREE.Group>(null);
  const bossAltarHaloRef = useRef<THREE.Mesh>(null);
  const dustPointsRef = useRef<THREE.Points>(null);

  // Interactive 3D stone door rune & portal animation refs (fixed length 4 for N, S, E, W)
  const doorRuneRingRefs = useRef<Array<THREE.Mesh | null>>([null, null, null, null]);
  const doorGemRefs = useRef<Array<THREE.Mesh | null>>([null, null, null, null]);

  // Rest room healing brazier animation refs
  const brazierOuterFlameRef = useRef<THREE.Mesh>(null);
  const brazierInnerFlameRef = useRef<THREE.Mesh>(null);
  const brazierAuraRingRef = useRef<THREE.Mesh>(null);
  const brazierLightRef = useRef<THREE.PointLight>(null);

  // Hidden secret boss cracked rune wall shimmer refs
  const secretCrackMatRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([
    null,
    null,
    null,
    null,
  ]);
  const secretShimmerVeilRef = useRef<THREE.MeshBasicMaterial>(null);

  // Dust particle geometry (reduced on low-quality / Auto-Lite / software WebGL)
  const dustGeo = useMemo(() => {
    const count = isLowQuality ? 55 : isSoftwareGl ? 90 : 180;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const s1 = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
      const s2 = Math.abs(Math.sin(i * 78.233) * 43758.5453) % 1;
      const s3 = Math.abs(Math.sin(i * 39.425) * 43758.5453) % 1;
      positions[i * 3] = (s1 - 0.5) * 16.5;
      positions[i * 3 + 1] = 0.4 + s2 * 7.5;
      positions[i * 3 + 2] = -15 + s3 * 29;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, [isSoftwareGl, isLowQuality]);

  useEffect(() => {
    return () => {
      dustGeo.dispose();
    };
  }, [dustGeo]);

  // Derive unique per-room architecture & prop placements directly from Bitmask WFC layout
  const wfcRoomPlan = useMemo(
    () =>
      computeWfcRoomArchitecture(
        wfcLayout,
        currentRoom.gridX,
        currentRoom.gridY,
        currentRoom.type,
        isLowQuality,
      ),
    [wfcLayout, currentRoom.gridX, currentRoom.gridY, currentRoom.type, isLowQuality],
  );
  const torchConfigs = wfcRoomPlan.torchMounts;

  // Strictly zero-allocation per-frame animations (honors prefersReducedMotion)
  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = prefersReducedMotion ? 0 : state.clock.elapsedTime;
    const motionScale = prefersReducedMotion ? 0 : 1;

    // Rotate glowing floor rune circles gently
    if (runeCenterRef.current) runeCenterRef.current.rotation.z = t * 0.16;
    if (runeBossRef.current) runeBossRef.current.rotation.z = -t * 0.22;
    if (runeGateRef.current) runeGateRef.current.rotation.z = t * 0.28;
    if (bossAltarHaloRef.current) bossAltarHaloRef.current.rotation.z = t * 0.35;

    // Flicker wall torches & warm point lights
    const flames = torchFlameRefs.current;
    for (let idx = 0; idx < flames.length; idx += 1) {
      const flame = flames[idx];
      if (!flame) continue;
      const ph = idx * 1.37;
      const flicker = prefersReducedMotion
        ? 1.0
        : 0.88 + Math.sin(t * 11.5 + ph) * 0.1 + Math.sin(t * 18.2 + ph * 2.1) * 0.07;
      flame.scale.set(
        0.95 + (flicker - 0.9) * 0.4,
        flicker * 1.15,
        0.95 + (flicker - 0.9) * 0.4,
      );
    }

    const lights = torchLightRefs.current;
    for (let idx = 0; idx < lights.length; idx += 1) {
      const light = lights[idx];
      if (!light) continue;
      const ph = idx * 1.9;
      light.intensity =
        15 + motionScale * (Math.sin(t * 9.5 + ph) * 2.4 + Math.cos(t * 16.3 + ph) * 1.3);
    }

    // Animate interactive 3D stone door runes & keystone sigils
    const doorRings = doorRuneRingRefs.current;
    const doorGems = doorGemRefs.current;
    for (let i = 0; i < 4; i += 1) {
      const ring = doorRings[i];
      if (ring) {
        ring.rotation.z = t * (i % 2 === 0 ? 0.55 : -0.55) + i * 0.8;
        const pulse = prefersReducedMotion ? 1.0 : 0.96 + Math.sin(t * 2.6 + i * 1.1) * 0.06;
        ring.scale.setScalar(pulse);
      }
      const gem = doorGems[i];
      if (gem) {
        gem.rotation.y = t * 1.35 + i * 0.7;
        gem.position.y = 4.65 + motionScale * Math.sin(t * 2.4 + i) * 0.08;
      }
    }

    // Animate Rest room warm healing brazier
    if (brazierOuterFlameRef.current) {
      const f1 = prefersReducedMotion
        ? 1.0
        : 0.92 + Math.sin(t * 10.2) * 0.1 + Math.cos(t * 16.4) * 0.06;
      brazierOuterFlameRef.current.scale.set(0.95 + (f1 - 0.9) * 0.4, f1 * 1.18, 0.95 + (f1 - 0.9) * 0.4);
    }
    if (brazierInnerFlameRef.current) {
      const f2 = prefersReducedMotion ? 1.0 : 0.94 + Math.cos(t * 13.5) * 0.1;
      brazierInnerFlameRef.current.scale.set(0.96, f2 * 1.12, 0.96);
    }
    if (brazierAuraRingRef.current) {
      brazierAuraRingRef.current.rotation.z = t * 0.42;
    }
    if (brazierLightRef.current) {
      brazierLightRef.current.intensity =
        22 + motionScale * (Math.sin(t * 8.4) * 3.2 + Math.cos(t * 14.1) * 1.6);
    }

    // Animate faintly shimmering cracked rune wall for hidden secret boss clue
    const shimmerWave = prefersReducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(t * 2.4);
    const crackMats = secretCrackMatRefs.current;
    for (let i = 0; i < crackMats.length; i += 1) {
      const mat = crackMats[i];
      if (!mat) continue;
      mat.emissiveIntensity = 0.55 + shimmerWave * 0.95;
    }
    if (secretShimmerVeilRef.current) {
      secretShimmerVeilRef.current.opacity = 0.12 + shimmerWave * 0.16;
    }

    // Drift dust particles gently upward (frozen under prefersReducedMotion)
    if (dustPointsRef.current && !prefersReducedMotion) {
      const posAttr = dustPointsRef.current.geometry.getAttribute(
        'position',
      ) as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i += 1) {
        let py = posAttr.getY(i) + dt * (0.18 + (i % 4) * 0.04);
        if (py > 8.2) py = 0.35;
        posAttr.setY(i, py);
      }
      posAttr.needsUpdate = true;
    }

    // Open boss victory chests smoothly ONLY after boss is defeated / room cleared / VICTORY
    const bossChestLockNow = evaluateDungeonBossChestLock({
      roomType: currentRoom.type,
      roomCleared: Boolean(currentRoom.cleared),
      outcome,
    });
    const isBossChestOpen = !bossChestLockNow.locked && (outcome === 'VICTORY' || chestOpened);
    const targetLidRot = isBossChestOpen ? -1.18 : 0;
    const lids = chestLidRefs.current;
    for (let idx = 0; idx < lids.length; idx += 1) {
      const lid = lids[idx];
      if (!lid) continue;
      lid.rotation.x = THREE.MathUtils.damp(lid.rotation.x, targetLidRot, 4.5, dt);
    }

    if (chestGlowRef.current) {
      const targetScale = isBossChestOpen
        ? 1.0 + Math.sin(t * 4.2) * 0.12
        : bossChestLockNow.locked
          ? 0.22 + Math.sin(t * 2.2) * 0.03
          : 0.35 + Math.sin(t * 3.0) * 0.06;
      chestGlowRef.current.scale.setScalar(
        THREE.MathUtils.damp(chestGlowRef.current.scale.x, targetScale, 5, dt),
      );
    }

    if (chestCrystalRef.current) {
      chestCrystalRef.current.rotation.y = t * 1.4;
      chestCrystalRef.current.position.y = 1.65 + Math.sin(t * 2.8) * 0.14;
    }

    // Open treasure room carved chest smoothly when opened
    const isRoomChestOpen = Boolean(currentRoom.treasureOpened);
    if (roomChestLidRef.current) {
      roomChestLidRef.current.rotation.x = THREE.MathUtils.damp(
        roomChestLidRef.current.rotation.x,
        isRoomChestOpen ? -1.2 : 0,
        5,
        dt,
      );
    }
    if (roomChestGlowRef.current) {
      const targetRoomGlow = isRoomChestOpen
        ? 1.15 + Math.sin(t * 4.0) * 0.12
        : 0.45 + Math.sin(t * 2.8) * 0.07;
      roomChestGlowRef.current.scale.setScalar(
        THREE.MathUtils.damp(roomChestGlowRef.current.scale.x, targetRoomGlow, 5, dt),
      );
    }
    if (roomChestCrystalRef.current) {
      roomChestCrystalRef.current.rotation.y = t * 1.6;
      roomChestCrystalRef.current.position.y = 2.05 + Math.sin(t * 3.1) * 0.15;
    }

    // Retract trap room spikes smoothly when disarmed
    if (trapSpikesGroupRef.current) {
      const isDisarmed = Boolean(currentRoom.trapDisarmed) || trapsDisarmed;
      const targetTrapY = isDisarmed ? -0.58 : Math.sin(t * 3.6) * 0.08;
      trapSpikesGroupRef.current.position.y = THREE.MathUtils.damp(
        trapSpikesGroupRef.current.position.y,
        targetTrapY,
        6,
        dt,
      );
    }
  });

  const wallColor = isSecretBossRoom
    ? '#31203d'
    : isFiery
      ? '#3a2b29'
      : isRestRoom
        ? '#283640'
        : '#2e3540';
  const mossColor = isFiery ? '#4c3828' : '#2f5236';
  const isCurrentTrapDisarmed = Boolean(currentRoom.trapDisarmed) || trapsDisarmed;
  const isCurrentTreasureOpened = Boolean(currentRoom.treasureOpened);
  const showSouthEntranceGate =
    currentRoom.type === 'entrance' && !currentRoom.connections.S;

  return (
    <group>
      {/* Cool ambient contrast + soft directional key */}
      <hemisphereLight
        args={[isFiery ? '#f5b895' : '#9eb8e6', isFiery ? '#1d0d0a' : '#131720', 0.65]}
      />
      <directionalLight
        position={[8, 16, 10]}
        intensity={0.92}
        color={isFiery ? '#ffd7b5' : '#d6e3ff'}
        castShadow={shadowsEnabled}
        shadow-mapSize-width={shadowMapSize}
        shadow-mapSize-height={shadowMapSize}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-bias={-0.0005}
      />

      {/* Chamber accent light */}
      <pointLight
        position={[0, 4.8, isBossRoom ? -10.8 : -2.2]}
        color={roomAccentColor}
        intensity={isBossRoom ? 18 : 13}
        distance={16}
        decay={1.8}
      />

      {/* Ancient Mossy Flagstone Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -0.5]} receiveShadow={!isSoftwareGl}>
        <planeGeometry args={[19, 36]} />
        <meshStandardMaterial map={floorTex} roughness={0.86} metalness={0.08} />
      </mesh>

      {/* Center Royal Persian Lapis & Gold-Bordered Processional Runner */}
      <mesh position={[0, 0.015, 0.2]} receiveShadow={!isSoftwareGl}>
        <boxGeometry args={[4.2, 0.03, 25]} />
        <meshStandardMaterial
          color={isFiery ? '#451a1a' : '#172544'}
          roughness={0.78}
          metalness={0.14}
        />
      </mesh>
      <mesh position={[-2.18, 0.022, 0.2]}>
        <boxGeometry args={[0.14, 0.032, 25]} />
        <meshStandardMaterial color="#c9933b" metalness={0.62} roughness={0.34} />
      </mesh>
      <mesh position={[2.18, 0.022, 0.2]}>
        <boxGeometry args={[0.14, 0.032, 25]} />
        <meshStandardMaterial color="#c9933b" metalness={0.62} roughness={0.34} />
      </mesh>

      {/* =====================================================================
          INTERACTIVE 3D STONE DOORS (N / S / E / W)
          ===================================================================== */}
      {ROOM_DIRECTIONS.map((dir, dirIdx) => {
        const targetId = currentRoom.connections[dir];
        if (!targetId) return null;
        const targetRoom = dungeonMap.rooms[targetId];
        if (!targetRoom || targetRoom.isHiddenSecret) return null;

        const { pos, rotY } = DOOR_WALL_TRANSFORMS[dir];
        const leadsToBossOrSecret =
          targetRoom.type === 'boss' || targetRoom.type === 'secret_boss';
        const runeGlowColor = leadsToBossOrSecret
          ? '#fbbf24'
          : targetRoom.type === 'treasure'
            ? '#fcd34d'
            : targetRoom.cleared
              ? '#34d399'
              : '#38bdf8';
        const portalTintColor =
          targetRoom.type === 'secret_boss'
            ? '#e879f9'
            : targetRoom.type === 'boss'
              ? '#f59e0b'
              : '#22d3ee';

        return (
          <group
            key={`stone_door_${dir}_${targetId}`}
            position={pos}
            rotation={[0, rotY, 0]}
            onPointerOver={(e) => {
              e.stopPropagation();
              setPointerCursor(true);
            }}
            onPointerOut={() => setPointerCursor(false)}
            onClick={(e) => {
              e.stopPropagation();
              onMoveToRoom(targetId);
            }}
          >
            {/* Touch-friendly invisible hit volume */}
            <mesh position={[0, 2.6, 0.42]}>
              <boxGeometry args={[4.4, 5.4, 1.1]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>

            {/* Left & Right Stepped Stone Plinths */}
            <mesh position={[-1.88, 0.28, 0.16]} castShadow={!isSoftwareGl}>
              <boxGeometry args={[0.92, 0.56, 0.88]} />
              <meshStandardMaterial color="#272e39" roughness={0.92} metalness={0.06} />
            </mesh>
            <mesh position={[1.88, 0.28, 0.16]} castShadow={!isSoftwareGl}>
              <boxGeometry args={[0.92, 0.56, 0.88]} />
              <meshStandardMaterial color="#272e39" roughness={0.92} metalness={0.06} />
            </mesh>

            {/* Left & Right Carved Stone Door Jamb Pilasters */}
            <mesh position={[-1.82, 2.08, 0.12]} castShadow={!isSoftwareGl}>
              <boxGeometry args={[0.72, 3.1, 0.72]} />
              <meshStandardMaterial map={wallTex} color="#3b4352" roughness={0.86} metalness={0.1} />
            </mesh>
            <mesh position={[1.82, 2.08, 0.12]} castShadow={!isSoftwareGl}>
              <boxGeometry args={[0.72, 3.1, 0.72]} />
              <meshStandardMaterial map={wallTex} color="#3b4352" roughness={0.86} metalness={0.1} />
            </mesh>

            {/* Impost Capitals */}
            <mesh position={[-1.84, 3.68, 0.18]}>
              <boxGeometry args={[0.94, 0.28, 0.86]} />
              <meshStandardMaterial color="#475569" roughness={0.78} metalness={0.16} />
            </mesh>
            <mesh position={[1.84, 3.68, 0.18]}>
              <boxGeometry args={[0.94, 0.28, 0.86]} />
              <meshStandardMaterial color="#475569" roughness={0.78} metalness={0.16} />
            </mesh>

            {/* Arched Stone Voussoir Crown */}
            <mesh position={[0, 3.66, 0.14]}>
              <torusGeometry args={[1.82, 0.36, 8, 22, Math.PI]} />
              <meshStandardMaterial map={wallTex} color="#3e4756" roughness={0.84} metalness={0.12} />
            </mesh>

            {/* Recessed Dark Stone Passageway Interior */}
            <mesh position={[0, 1.85, 0.03]}>
              <planeGeometry args={[3.0, 3.7]} />
              <meshBasicMaterial color="#05070e" />
            </mesh>
            <mesh position={[0, 3.66, 0.03]}>
              <circleGeometry args={[1.5, 18, 0, Math.PI]} />
              <meshBasicMaterial color="#05070e" />
            </mesh>

            {/* Soft Glowing Threshold Sill Strip */}
            <mesh position={[0, 0.05, 0.38]}>
              <boxGeometry args={[3.2, 0.08, 0.54]} />
              <meshStandardMaterial
                color="#1f2937"
                emissive={runeGlowColor}
                emissiveIntensity={leadsToBossOrSecret ? 1.15 : 0.65}
                roughness={0.45}
                metalness={0.45}
              />
            </mesh>

            {/* Soft Glowing Portal Veil */}
            <mesh position={[0, 2.25, 0.12]}>
              <planeGeometry args={[2.8, 4.1]} />
              <meshBasicMaterial
                color={portalTintColor}
                transparent
                opacity={leadsToBossOrSecret ? 0.24 : 0.15}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>

            {/* Rotating Glowing Rune Sign Ring inside Door Arch */}
            <mesh
              ref={(el) => {
                doorRuneRingRefs.current[dirIdx] = el;
              }}
              position={[0, 2.45, 0.18]}
            >
              <ringGeometry args={[0.72, 0.94, 24]} />
              <meshBasicMaterial
                color={runeGlowColor}
                transparent
                opacity={leadsToBossOrSecret ? 0.88 : 0.68}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>

            {/* Carved Keystone Medallion + Floating Glowing Rune Crystal */}
            <mesh position={[0, 5.45, 0.32]}>
              <boxGeometry args={[0.72, 0.72, 0.34]} />
              <meshStandardMaterial
                color={leadsToBossOrSecret ? '#78350f' : '#1e293b'}
                emissive={runeGlowColor}
                emissiveIntensity={leadsToBossOrSecret ? 1.25 : 0.65}
                metalness={0.62}
                roughness={0.28}
              />
            </mesh>
            <mesh
              ref={(el) => {
                doorGemRefs.current[dirIdx] = el;
              }}
              position={[0, 4.65, 0.42]}
            >
              <octahedronGeometry args={[0.3, 0]} />
              <meshStandardMaterial
                color={leadsToBossOrSecret ? '#fef08a' : '#bae6fd'}
                emissive={runeGlowColor}
                emissiveIntensity={leadsToBossOrSecret ? 2.1 : 1.35}
                metalness={0.55}
                roughness={0.18}
              />
            </mesh>
          </group>
        );
      })}

      {/* =====================================================================
          HIDDEN SECRET BOSS ADJACENCY CLUE: FAINTLY SHIMMERING CRACKED RUNE WALL
          ===================================================================== */}
      {adjacentHiddenSecretDir && (
        <group
          position={DOOR_WALL_TRANSFORMS[adjacentHiddenSecretDir].pos}
          rotation={[0, DOOR_WALL_TRANSFORMS[adjacentHiddenSecretDir].rotY, 0]}
          onPointerOver={(e) => {
            e.stopPropagation();
            setPointerCursor(true);
          }}
          onPointerOut={() => setPointerCursor(false)}
          onClick={(e) => {
            e.stopPropagation();
            onRevealSecretWall();
          }}
        >
          {/* Touch-friendly click hitbox */}
          <mesh position={[0, 2.5, 0.45]}>
            <boxGeometry args={[4.4, 5.0, 1.1]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>

          {/* Weathered recessed masonry slab */}
          <mesh position={[0, 2.45, 0.14]}>
            <boxGeometry args={[3.9, 4.7, 0.28]} />
            <meshStandardMaterial map={wallTex} color="#342d3e" roughness={0.94} metalness={0.08} />
          </mesh>

          {/* Jagged fractured masonry relief blocks */}
          <mesh position={[-1.05, 3.1, 0.28]} rotation={[0, 0, 0.08]}>
            <boxGeometry args={[1.3, 1.6, 0.18]} />
            <meshStandardMaterial color="#2a2433" roughness={0.95} />
          </mesh>
          <mesh position={[1.05, 1.75, 0.28]} rotation={[0, 0, -0.07]}>
            <boxGeometry args={[1.4, 1.75, 0.18]} />
            <meshStandardMaterial color="#272130" roughness={0.95} />
          </mesh>

          {/* Faintly shimmering glowing rune cracks */}
          {[
            { pos: [-0.25, 2.9, 0.34] as [number, number, number], rotZ: 0.42, len: 2.4 },
            { pos: [0.32, 2.15, 0.34] as [number, number, number], rotZ: -0.58, len: 2.1 },
            { pos: [-0.45, 1.45, 0.34] as [number, number, number], rotZ: -0.25, len: 1.5 },
            { pos: [0.1, 3.55, 0.34] as [number, number, number], rotZ: 0.78, len: 1.35 },
          ].map((crack, cIdx) => (
            <mesh
              key={`secret_crack_${cIdx}`}
              position={crack.pos}
              rotation={[0, 0, crack.rotZ]}
            >
              <boxGeometry args={[0.07, crack.len, 0.05]} />
              <meshStandardMaterial
                ref={(el) => {
                  secretCrackMatRefs.current[cIdx] = el;
                }}
                color="#f5d0fe"
                emissive="#e879f9"
                emissiveIntensity={0.85}
                roughness={0.25}
                metalness={0.4}
              />
            </mesh>
          ))}

          {/* Faint shimmering arcane mist veil over the cracked wall */}
          <mesh position={[0, 2.45, 0.39]}>
            <planeGeometry args={[3.4, 4.2]} />
            <meshBasicMaterial
              ref={secretShimmerVeilRef}
              color="#fcd34d"
              transparent
              opacity={0.18}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}

      {/* =====================================================================
          ROOM-TYPE 3D PROP: TRAP ROOM (Glowing Floor Spike / Pressure Plate)
          ===================================================================== */}
      {isTrapRoom && (
        <group
          position={[0, 0, 1.0]}
          onPointerOver={(e) => {
            e.stopPropagation();
            setPointerCursor(true);
          }}
          onPointerOut={() => setPointerCursor(false)}
          onClick={(e) => {
            e.stopPropagation();
            onDisarmTraps();
          }}
        >
          {/* Touch-friendly hit zone */}
          <mesh position={[0, 0.5, 0]}>
            <boxGeometry args={[5.4, 1.2, 3.2]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>

          {/* Central Glowing Rune Pressure Plate */}
          <mesh position={[0, 0.04, 0]}>
            <cylinderGeometry args={[1.05, 1.18, 0.08, 8]} />
            <meshStandardMaterial
              color={isCurrentTrapDisarmed ? '#1e293b' : '#4c0519'}
              emissive={isCurrentTrapDisarmed ? '#10b981' : '#f43f5e'}
              emissiveIntensity={isCurrentTrapDisarmed ? 0.35 : 1.15}
              metalness={0.72}
              roughness={0.28}
            />
          </mesh>

          {/* Flanking Stone Trap Grate Plates */}
          {[-1.75, 1.75].map((tx) => (
            <mesh key={`trap_plate_${tx}`} position={[tx, 0.03, 0]}>
              <boxGeometry args={[1.65, 0.05, 2.3]} />
              <meshStandardMaterial
                color={isCurrentTrapDisarmed ? '#1e293b' : '#3f1d28'}
                emissive={isCurrentTrapDisarmed ? '#10b981' : '#f43f5e'}
                emissiveIntensity={isCurrentTrapDisarmed ? 0.25 : 0.72}
                metalness={0.65}
                roughness={0.35}
              />
            </mesh>
          ))}

          {/* Retractable Metallic Rune Spikes */}
          <group ref={trapSpikesGroupRef}>
            {[-2.05, -1.45, 1.45, 2.05].map((sx) =>
              [-0.68, 0, 0.68].map((sz) => (
                <mesh key={`spike_${sx}_${sz}`} position={[sx, 0.32, sz]}>
                  <coneGeometry args={[0.12, 0.64, 6]} />
                  <meshStandardMaterial
                    color={isCurrentTrapDisarmed ? '#64748b' : '#fda4af'}
                    emissive={isCurrentTrapDisarmed ? '#000000' : '#e11d48'}
                    emissiveIntensity={isCurrentTrapDisarmed ? 0 : 0.95}
                    metalness={0.85}
                    roughness={0.2}
                  />
                </mesh>
              )),
            )}
          </group>
        </group>
      )}

      {/* =====================================================================
          ROOM-TYPE 3D PROP: REST ROOM (Warm Healing Brazier / Campfire)
          ===================================================================== */}
      {isRestRoom && (
        <group
          position={[wfcRoomPlan.brazierOffset.x, 0, wfcRoomPlan.brazierOffset.z]}
          onPointerOver={(e) => {
            e.stopPropagation();
            setPointerCursor(true);
          }}
          onPointerOut={() => setPointerCursor(false)}
          onClick={(e) => {
            e.stopPropagation();
            onRestAtBrazier();
          }}
        >
          {/* Touch-friendly hit volume */}
          <mesh position={[0, 1.3, 0]}>
            <cylinderGeometry args={[2.3, 2.3, 2.6, 12]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>

          {/* Stepped Octagonal Sanctuary Hearth Base */}
          <mesh position={[0, 0.14, 0]} receiveShadow={!isSoftwareGl}>
            <cylinderGeometry args={[1.95, 2.25, 0.28, 8]} />
            <meshStandardMaterial color="#2b3340" roughness={0.9} metalness={0.1} />
          </mesh>

          {/* Ring of 8 Rough Hearth Stones */}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
            const ang = (i / 8) * Math.PI * 2;
            return (
              <mesh
                key={`hearth_stone_${i}`}
                position={[Math.cos(ang) * 1.45, 0.34, Math.sin(ang) * 1.45]}
                rotation={[i * 0.4, ang, 0]}
              >
                <dodecahedronGeometry args={[0.28, 0]} />
                <meshStandardMaterial color="#3c4657" roughness={0.94} />
              </mesh>
            );
          })}

          {/* Hammered Iron Brazier Pedestal & Bowl */}
          <mesh position={[0, 0.56, 0]} castShadow={!isSoftwareGl}>
            <cylinderGeometry args={[0.42, 0.62, 0.6, 8]} />
            <meshStandardMaterial color="#1f242e" metalness={0.8} roughness={0.34} />
          </mesh>
          <mesh position={[0, 0.96, 0]} castShadow={!isSoftwareGl}>
            <cylinderGeometry args={[1.05, 0.58, 0.42, 10]} />
            <meshStandardMaterial color="#272c36" metalness={0.82} roughness={0.3} />
          </mesh>

          {/* Glowing Ember Bed & Crossed Logs */}
          <mesh position={[0, 1.12, 0]}>
            <cylinderGeometry args={[0.82, 0.72, 0.14, 10]} />
            <meshStandardMaterial
              color="#7c2d12"
              emissive={hasRestedHere ? '#10b981' : '#f97316'}
              emissiveIntensity={1.15}
              roughness={0.7}
            />
          </mesh>
          <mesh position={[0, 1.24, 0]} rotation={[0.18, 0.5, Math.PI / 2]}>
            <cylinderGeometry args={[0.09, 0.1, 1.25, 6]} />
            <meshStandardMaterial color="#3f2314" roughness={0.92} />
          </mesh>
          <mesh position={[0, 1.24, 0]} rotation={[-0.18, -0.6, Math.PI / 2]}>
            <cylinderGeometry args={[0.09, 0.1, 1.25, 6]} />
            <meshStandardMaterial color="#3f2314" roughness={0.92} />
          </mesh>

          {/* Animated Healing Campfire Flames */}
          <mesh ref={brazierOuterFlameRef} position={[0, 1.82, 0]}>
            <coneGeometry args={[0.56, 1.38, 8]} />
            <meshBasicMaterial
              color={hasRestedHere ? '#34d399' : '#fb923c'}
              transparent
              opacity={0.9}
            />
          </mesh>
          <mesh ref={brazierInnerFlameRef} position={[0, 1.65, 0]}>
            <coneGeometry args={[0.3, 0.88, 7]} />
            <meshBasicMaterial color={hasRestedHere ? '#a7f3d0' : '#fef08a'} />
          </mesh>

          {/* Soft Rotating Healing Aura Ring on Floor */}
          <mesh
            ref={brazierAuraRingRef}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, 0.045, 0]}
          >
            <ringGeometry args={[2.35, 2.72, 32]} />
            <meshBasicMaterial
              color={hasRestedHere ? '#34d399' : '#38bdf8'}
              transparent
              opacity={0.72}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>

          {/* Warm Healing PointLight */}
          <pointLight
            ref={brazierLightRef}
            position={[0, 2.4, 0]}
            color={hasRestedHere ? '#6ee7b7' : '#ffad5a'}
            intensity={22}
            distance={18}
            decay={1.7}
          />
        </group>
      )}

      {/* =====================================================================
          ROOM-TYPE 3D PROP: TREASURE ROOM (Glowing Carved Chest on Pedestal)
          ===================================================================== */}
      {isTreasureRoom && (
        <group
          position={[wfcRoomPlan.chestOffset.x, 0, wfcRoomPlan.chestOffset.z]}
          onPointerOver={(e) => {
            e.stopPropagation();
            setPointerCursor(true);
          }}
          onPointerOut={() => setPointerCursor(false)}
          onClick={(e) => {
            e.stopPropagation();
            onInteractChest();
          }}
        >
          {/* Touch-friendly hit volume */}
          <mesh position={[0, 1.25, 0]}>
            <boxGeometry args={[3.4, 2.6, 2.6]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>

          {/* Stepped Ornate Stone Pedestal */}
          <mesh position={[0, 0.18, 0]} receiveShadow={!isSoftwareGl}>
            <cylinderGeometry args={[2.1, 2.45, 0.36, 8]} />
            <meshStandardMaterial color="#2b3140" roughness={0.86} metalness={0.14} />
          </mesh>
          <mesh position={[0, 0.38, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[2.05, 0.06, 8, 28]} />
            <meshStandardMaterial
              color="#fbbf24"
              emissive="#f59e0b"
              emissiveIntensity={1.2}
              metalness={0.82}
              roughness={0.22}
            />
          </mesh>

          {/* Carved Treasure Chest Assembly */}
          <group position={[0, 0.36, 0]} scale={[1.38, 1.38, 1.38]}>
            <mesh position={[0, 0.42, 0]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
              <boxGeometry args={[1.42, 0.84, 0.94]} />
              <meshStandardMaterial color="#5c3518" roughness={0.76} metalness={0.14} />
            </mesh>
            <mesh position={[-0.48, 0.42, 0]}>
              <boxGeometry args={[0.13, 0.88, 0.98]} />
              <meshStandardMaterial color="#eab308" metalness={0.88} roughness={0.22} />
            </mesh>
            <mesh position={[0.48, 0.42, 0]}>
              <boxGeometry args={[0.13, 0.88, 0.98]} />
              <meshStandardMaterial color="#eab308" metalness={0.88} roughness={0.22} />
            </mesh>
            {/* Jeweled Glowing Lockplate */}
            <mesh position={[0, 0.56, 0.49]}>
              <boxGeometry args={[0.26, 0.3, 0.06]} />
              <meshStandardMaterial
                color="#fbbf24"
                emissive="#f59e0b"
                emissiveIntensity={isCurrentTreasureOpened ? 2.4 : 1.35}
                metalness={0.84}
                roughness={0.18}
              />
            </mesh>
            {/* Gold Coins & Relics Pile Inside */}
            <mesh position={[0, 0.72, 0]}>
              <boxGeometry args={[1.2, 0.24, 0.76]} />
              <meshStandardMaterial
                color="#facc15"
                emissive="#eab308"
                emissiveIntensity={1.0}
                metalness={0.88}
                roughness={0.2}
              />
            </mesh>
            {/* Hinged Curved Chest Lid */}
            <group ref={roomChestLidRef} position={[0, 0.84, -0.47]}>
              <mesh position={[0, 0.16, 0.47]} castShadow={!isSoftwareGl}>
                <boxGeometry args={[1.46, 0.34, 0.96]} />
                <meshStandardMaterial color="#6e3f1c" roughness={0.72} metalness={0.16} />
              </mesh>
              <mesh position={[-0.48, 0.17, 0.47]}>
                <boxGeometry args={[0.14, 0.37, 1.0]} />
                <meshStandardMaterial color="#eab308" metalness={0.88} roughness={0.22} />
              </mesh>
              <mesh position={[0.48, 0.17, 0.47]}>
                <boxGeometry args={[0.14, 0.37, 1.0]} />
                <meshStandardMaterial color="#eab308" metalness={0.88} roughness={0.22} />
              </mesh>
            </group>
          </group>

          {/* Floating Golden Relic Crystal */}
          <mesh ref={roomChestCrystalRef} position={[0, 2.05, 0]}>
            <octahedronGeometry args={[0.38, 0]} />
            <meshStandardMaterial
              color="#fef08a"
              emissive="#f59e0b"
              emissiveIntensity={1.8}
              metalness={0.68}
              roughness={0.15}
            />
          </mesh>

          {/* Rising Golden Light Beacon */}
          <mesh ref={roomChestGlowRef} position={[0, 2.35, 0]} scale={[0.45, 0.45, 0.45]}>
            <cylinderGeometry args={[1.5, 2.6, 4.4, 16, 1, true]} />
            <meshBasicMaterial
              color="#fde047"
              transparent
              opacity={0.28}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}

      {/* Glowing Magic Rune Circles on the Floor (Concentric with Arena Aura at z = -1.5) */}
      <mesh
        ref={runeCenterRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.038, -1.5]}
      >
        <planeGeometry args={[6.2, 6.2]} />
        <meshBasicMaterial
          map={runeTex}
          transparent
          opacity={0.82}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.032, -1.5]}>
        <ringGeometry args={[3.15, 3.38, 40]} />
        <meshStandardMaterial
          color="#d97706"
          emissive="#b45309"
          emissiveIntensity={0.42}
          metalness={0.65}
          roughness={0.32}
        />
      </mesh>

      {isBossRoom && (
        <mesh
          ref={runeBossRef}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.31, -10.8]}
        >
          <planeGeometry args={[7.4, 7.4]} />
          <meshBasicMaterial
            map={runeTex}
            transparent
            opacity={0.9}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>
      )}

      <mesh
        ref={runeGateRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.035, 11.4]}
      >
        <planeGeometry args={[4.6, 4.6]} />
        <meshBasicMaterial
          map={runeTex}
          transparent
          opacity={0.62}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>

      {/* Raised Octagonal Boss Sanctum Altar & Horned Obsidian Monoliths (Boss / Secret Boss Rooms) */}
      {isBossRoom && (
        <group
          position={[wfcRoomPlan.bossAltarOffset.x, 0, wfcRoomPlan.bossAltarOffset.z]}
          onClick={(e) => {
            e.stopPropagation();
            onChallengeBoss();
          }}
        >
          <mesh position={[0, 0.14, 0]} receiveShadow={!isSoftwareGl}>
            <cylinderGeometry args={[4.4, 4.85, 0.28, 8]} />
            <meshStandardMaterial color={wallColor} roughness={0.85} metalness={0.12} />
          </mesh>
          <mesh position={[0, 0.29, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[4.35, 0.08, 8, 32]} />
            <meshStandardMaterial
              color={roomAccentColor}
              emissive={roomAccentColor}
              emissiveIntensity={1.25}
              roughness={0.35}
              metalness={0.6}
            />
          </mesh>
          {/* Horned Altar Monolith Pillars framing the Boss Silhouette */}
          {[-3.4, 3.4].map((px) => (
            <group key={`altar_monolith_${px}`} position={[px, 0.28, -1.2]}>
              <mesh position={[0, 1.7, 0]}>
                <boxGeometry args={[0.68, 3.4, 0.68]} />
                <meshStandardMaterial color="#181524" roughness={0.65} metalness={0.35} />
              </mesh>
              <mesh
                position={[px < 0 ? 0.25 : -0.25, 3.7, 0]}
                rotation={[0, 0, px < 0 ? -0.42 : 0.42]}
              >
                <coneGeometry args={[0.36, 1.45, 6]} />
                <meshStandardMaterial
                  color="#1f162b"
                  emissive={roomAccentColor}
                  emissiveIntensity={0.75}
                  roughness={0.35}
                  metalness={0.6}
                />
              </mesh>
            </group>
          ))}
          {/* Standing Arcane Halo behind the Boss Altar */}
          <mesh ref={bossAltarHaloRef} position={[0, 2.35, -1.65]}>
            <torusGeometry args={[2.35, 0.07, 8, 32]} />
            <meshBasicMaterial
              color={roomAccentColor}
              transparent
              opacity={0.78}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
        </group>
      )}

      {/* Left, Right & Far Back Ancient Stone Walls */}
      <mesh position={[-9.2, 4.8, -0.5]} receiveShadow={!isSoftwareGl}>
        <boxGeometry args={[0.9, 10, 36]} />
        <meshStandardMaterial map={wallTex} color={wallColor} roughness={0.9} metalness={0.08} />
      </mesh>
      <mesh position={[9.2, 4.8, -0.5]} receiveShadow={!isSoftwareGl}>
        <boxGeometry args={[0.9, 10, 36]} />
        <meshStandardMaterial map={wallTex} color={wallColor} roughness={0.9} metalness={0.08} />
      </mesh>
      <mesh position={[0, 4.8, -17.4]} receiveShadow={!isSoftwareGl}>
        <boxGeometry args={[19, 10, 1.2]} />
        <meshStandardMaterial map={wallTex} color={wallColor} roughness={0.9} metalness={0.08} />
      </mesh>

      {/* Entrance / South Flanking Walls + Optional /models/dungeon_gate.glb */}
      <mesh position={[-6.4, 4.4, 15.2]}>
        <boxGeometry args={[6.2, 9.2, 1.1]} />
        <meshStandardMaterial map={wallTex} color={wallColor} roughness={0.9} />
      </mesh>
      <mesh position={[6.4, 4.4, 15.2]}>
        <boxGeometry args={[6.2, 9.2, 1.1]} />
        <meshStandardMaterial map={wallTex} color={wallColor} roughness={0.9} />
      </mesh>
      {!showSouthEntranceGate && (
        <mesh position={[0, 4.4, 15.2]}>
          <boxGeometry args={[7.2, 9.2, 1.1]} />
          <meshStandardMaterial map={wallTex} color={wallColor} roughness={0.9} />
        </mesh>
      )}
      {showSouthEntranceGate && (
        <group position={[0, 0, 14.3]} rotation={[0, Math.PI, 0]}>
          <SafeGLTFModel
            url="/models/dungeon_gate.glb"
            targetHeight={6.6}
            alignBottomToZero
            centerXZ
            castShadow={!isSoftwareGl}
            receiveShadow={!isSoftwareGl}
            fallback={
              <group>
                <mesh position={[-2.2, 3.0, 0]}>
                  <boxGeometry args={[1.1, 6.0, 1.3]} />
                  <meshStandardMaterial color="#3b4252" roughness={0.88} />
                </mesh>
                <mesh position={[2.2, 3.0, 0]}>
                  <boxGeometry args={[1.1, 6.0, 1.3]} />
                  <meshStandardMaterial color="#3b4252" roughness={0.88} />
                </mesh>
                <mesh position={[0, 6.0, 0]}>
                  <boxGeometry args={[5.8, 1.2, 1.5]} />
                  <meshStandardMaterial color="#2e3440" roughness={0.85} />
                </mesh>
              </group>
            }
          />
          {/* Glowing arcane portal veil inside the dungeon gate */}
          <mesh position={[0, 2.75, -0.15]}>
            <planeGeometry args={[3.4, 4.9]} />
            <meshBasicMaterial
              color={dungeon.accentColor}
              transparent
              opacity={0.28}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}

      {/* Instanced WFC Carved Stone Columns, Vaulted Arch Ribs & Outer Buttresses (<= 8 Draw Calls) */}
      <WfcInstancedArchitectureLayer
        plan={wfcRoomPlan}
        wallTex={wallTex}
        wallColor={wallColor}
        mossColor={mossColor}
        roomAccentColor={roomAccentColor}
        isSoftwareGl={isSoftwareGl}
        isLowQuality={isLowQuality}
      />

      {/* Wall-Mounted Flaming Torches + Warm Flickering PointLights */}
      {torchConfigs.map((torch, idx) => {
        const isLeft = torch.x < 0;
        const lightIdx = torchConfigs.slice(0, idx).filter((t) => t.hasLight).length;
        return (
          <group key={`torch_${idx}`} position={[torch.x, 3.3, torch.z]}>
            {/* Iron wall sconce bracket */}
            <mesh position={[isLeft ? -0.22 : 0.22, -0.1, 0]}>
              <boxGeometry args={[0.55, 0.12, 0.14]} />
              <meshStandardMaterial color="#2d3138" metalness={0.78} roughness={0.35} />
            </mesh>
            {/* Torch wooden shaft */}
            <mesh position={[0, 0.08, 0]} rotation={[0, 0, isLeft ? -0.28 : 0.28]}>
              <cylinderGeometry args={[0.07, 0.05, 0.82, 6]} />
              <meshStandardMaterial color="#4a311e" roughness={0.9} />
            </mesh>
            {/* Iron flame basket */}
            <mesh position={[isLeft ? 0.12 : -0.12, 0.45, 0]}>
              <cylinderGeometry args={[0.16, 0.09, 0.2, 6]} />
              <meshStandardMaterial color="#1f242c" metalness={0.82} roughness={0.32} />
            </mesh>
            {/* Animated outer torch flame */}
            <mesh
              ref={(el) => {
                torchFlameRefs.current[idx] = el;
              }}
              position={[isLeft ? 0.14 : -0.14, 0.72, 0]}
            >
              <coneGeometry args={[0.19, 0.58, 7]} />
              <meshBasicMaterial color="#ff7a1f" transparent opacity={0.92} />
            </mesh>
            {/* Bright inner core flame */}
            <mesh position={[isLeft ? 0.14 : -0.14, 0.66, 0]}>
              <coneGeometry args={[0.1, 0.34, 6]} />
              <meshBasicMaterial color="#fef08a" />
            </mesh>
            {/* Soft warm radial torch glow halo (zero extra GPU light cost) */}
            <sprite position={[isLeft ? 0.18 : -0.18, 0.74, 0]} scale={[1.55, 1.55, 1]}>
              <spriteMaterial
                map={dustTex}
                color="#ff9b3d"
                transparent
                opacity={0.55}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </sprite>

            {torch.hasLight && (
              <pointLight
                ref={(el) => {
                  torchLightRefs.current[lightIdx] = el;
                }}
                position={[isLeft ? 0.45 : -0.45, 0.85, 0]}
                color="#ff9442"
                intensity={15}
                distance={18}
                decay={1.8}
              />
            )}
          </group>
        );
      })}

      {/* Floating Dust Motes & Warm Embers */}
      <points ref={dustPointsRef} geometry={dustGeo}>
        <pointsMaterial
          map={dustTex}
          color={isRestRoom ? '#7dd3fc' : isFiery ? '#fdba74' : '#cbd5e1'}
          size={0.28}
          transparent
          opacity={0.62}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </points>

      {/* Boss Sanctum Victory Treasure Chests behind the Dais (Boss / Secret Boss Rooms) */}
      {isBossRoom && (
        <group
          position={[0, 0, -14.1]}
          onClick={(e) => {
            e.stopPropagation();
            onInteractChest();
          }}
        >
          {[-2.5, 0, 2.5].map((cx, cIdx) => {
            const isCenter = cIdx === 1;
            const sc = isCenter ? 1.2 : 0.92;
            return (
              <group
                key={`chest_${cIdx}`}
                position={[cx, 0, isCenter ? -0.35 : 0.15]}
                rotation={[0, isCenter ? 0 : cx < 0 ? 0.25 : -0.25, 0]}
                scale={[sc, sc, sc]}
              >
                <mesh position={[0, 0.42, 0]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
                  <boxGeometry args={[1.38, 0.84, 0.92]} />
                  <meshStandardMaterial color="#5c3518" roughness={0.78} metalness={0.12} />
                </mesh>
                <mesh position={[-0.48, 0.42, 0]}>
                  <boxGeometry args={[0.12, 0.88, 0.96]} />
                  <meshStandardMaterial color="#eab308" metalness={0.85} roughness={0.25} />
                </mesh>
                <mesh position={[0.48, 0.42, 0]}>
                  <boxGeometry args={[0.12, 0.88, 0.96]} />
                  <meshStandardMaterial color="#eab308" metalness={0.85} roughness={0.25} />
                </mesh>
                <mesh position={[0, 0.56, 0.48]}>
                  <boxGeometry args={[0.24, 0.28, 0.06]} />
                  <meshStandardMaterial
                    color={
                      evaluateDungeonBossChestLock({
                        roomType: currentRoom.type,
                        roomCleared: Boolean(currentRoom.cleared),
                        outcome,
                      }).locked
                        ? '#ef4444'
                        : '#fbbf24'
                    }
                    emissive={
                      evaluateDungeonBossChestLock({
                        roomType: currentRoom.type,
                        roomCleared: Boolean(currentRoom.cleared),
                        outcome,
                      }).locked
                        ? '#dc2626'
                        : '#f59e0b'
                    }
                    emissiveIntensity={
                      evaluateDungeonBossChestLock({
                        roomType: currentRoom.type,
                        roomCleared: Boolean(currentRoom.cleared),
                        outcome,
                      }).locked
                        ? 1.5
                        : outcome === 'VICTORY' || chestOpened
                          ? 2.2
                          : 1.25
                    }
                    metalness={0.8}
                    roughness={0.2}
                  />
                </mesh>
                <mesh position={[0, 0.72, 0]}>
                  <boxGeometry args={[1.18, 0.22, 0.74]} />
                  <meshStandardMaterial
                    color="#facc15"
                    emissive="#eab308"
                    emissiveIntensity={0.85}
                    metalness={0.85}
                    roughness={0.22}
                  />
                </mesh>
                <group
                  ref={(el) => {
                    chestLidRefs.current[cIdx] = el;
                  }}
                  position={[0, 0.84, -0.46]}
                >
                  <mesh position={[0, 0.16, 0.46]} castShadow={!isSoftwareGl}>
                    <boxGeometry args={[1.42, 0.32, 0.94]} />
                    <meshStandardMaterial color="#6e3f1c" roughness={0.72} metalness={0.15} />
                  </mesh>
                  <mesh position={[-0.48, 0.17, 0.46]}>
                    <boxGeometry args={[0.13, 0.35, 0.98]} />
                    <meshStandardMaterial color="#eab308" metalness={0.85} roughness={0.24} />
                  </mesh>
                  <mesh position={[0.48, 0.17, 0.46]}>
                    <boxGeometry args={[0.13, 0.35, 0.98]} />
                    <meshStandardMaterial color="#eab308" metalness={0.85} roughness={0.24} />
                  </mesh>
                </group>
              </group>
            );
          })}

          <mesh ref={chestCrystalRef} position={[0, 1.65, -0.35]}>
            <octahedronGeometry args={[0.38, 0]} />
            <meshStandardMaterial
              color="#fef08a"
              emissive="#f59e0b"
              emissiveIntensity={1.6}
              metalness={0.65}
              roughness={0.15}
            />
          </mesh>

          <mesh ref={chestGlowRef} position={[0, 2.2, -0.2]} scale={[0.35, 0.35, 0.35]}>
            <cylinderGeometry args={[1.8, 3.2, 4.4, 16, 1, true]} />
            <meshBasicMaterial
              color="#fde047"
              transparent
              opacity={0.26}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}
    </group>
  );
};

/**
 * Multi-part 3D Soldier Model (Melee Swordsman with Shield, Archer with Bow, or Gunner with Rifle)
 */
const SoldierUnitMesh: React.FC<{
  weaponRole: CombatWeaponRole;
  primaryColor: string;
  accentColor: string;
  visualProfile?: HeroVisualProfile;
  isMercenary?: boolean;
}> = React.memo(({ weaponRole, primaryColor, accentColor, visualProfile, isMercenary }) => {
  const armorColor = visualProfile?.armorColor ?? primaryColor;
  const trimColor = visualProfile?.armorTrimColor ?? accentColor;
  const rootRef = useRef<THREE.Group | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh || !mesh.isMesh || !mesh.material) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat && mat.isMeshStandardMaterial) {
        patchFresnelRimIntoMaterial(mat, {
          enabled: true,
          rimColorHex: isMercenary ? '#fbbf24' : '#38bdf8',
          rimPower: 2.6,
          rimIntensity: 0.46,
        });
      }
    });
  }, [isMercenary]);

  return (
    <group ref={rootRef} userData={visualProfile ? { heroVisualProfile: visualProfile.identityKey, concept: visualProfile.concept } : undefined}>
      {/* Legs */}
      <mesh position={[-0.12, 0.24, 0]}>
        <boxGeometry args={[0.13, 0.46, 0.15]} />
        <meshStandardMaterial color="#1e293b" roughness={0.8} />
      </mesh>
      <mesh position={[0.12, 0.24, 0]}>
        <boxGeometry args={[0.13, 0.46, 0.15]} />
        <meshStandardMaterial color="#1e293b" roughness={0.8} />
      </mesh>
      {/* Armored Torso */}
      <mesh position={[0, 0.68, 0]}>
        <boxGeometry args={[0.42, 0.5, 0.26]} />
        <meshStandardMaterial color={armorColor} metalness={0.45} roughness={0.42} />
      </mesh>
      <mesh position={[0, 0.45, -0.15]} rotation={[0.12, 0, 0]}>
        <planeGeometry args={[0.44, 0.72]} />
        <meshStandardMaterial color={visualProfile?.cloakColor ?? armorColor} side={THREE.DoubleSide} roughness={0.8} />
      </mesh>
      {/* Shoulder Pauldrons */}
      <mesh position={[-0.27, 0.84, 0]}>
        <sphereGeometry args={[0.13, 8, 8]} />
        <meshStandardMaterial color={trimColor} metalness={0.62} roughness={0.32} />
      </mesh>
      <mesh position={[0.27, 0.84, 0]}>
        <sphereGeometry args={[0.13, 8, 8]} />
        <meshStandardMaterial color={trimColor} metalness={0.62} roughness={0.32} />
      </mesh>
      {/* Helmeted Head */}
      <mesh position={[0, 1.08, 0]}>
        <sphereGeometry args={[0.17, 10, 10]} />
        <meshStandardMaterial
          color={visualProfile?.headgearColor ?? (isMercenary ? '#fbbf24' : '#94a3b8')}
          metalness={0.7}
          roughness={0.28}
        />
      </mesh>
      {/* Visor slit */}
      <mesh position={[0, 1.07, 0.15]}>
        <boxGeometry args={[0.18, 0.05, 0.04]} />
        <meshBasicMaterial color={visualProfile?.accentColor ?? accentColor} />
      </mesh>

      {/* Role-specific Weapon */}
      {weaponRole === 'melee' && (
        <>
          {/* Left Shield */}
          <mesh position={[-0.31, 0.66, 0.18]} rotation={[0, 0.25, 0]}>
            <boxGeometry args={[0.08, 0.46, 0.34]} />
            <meshStandardMaterial color={visualProfile?.shieldColor ?? accentColor} metalness={0.68} roughness={0.3} />
          </mesh>
          {/* Right Sword */}
          <group position={[0.31, 0.72, 0.24]} rotation={[0.45, 0, -0.1]}>
            <mesh position={[0, 0.34, 0]}>
              <boxGeometry args={[0.06, 0.68, 0.03]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.16} />
            </mesh>
            <mesh position={[0, 0.0, 0]}>
              <boxGeometry args={[0.2, 0.05, 0.06]} />
              <meshStandardMaterial color="#f59e0b" metalness={0.8} roughness={0.25} />
            </mesh>
          </group>
        </>
      )}

      {weaponRole === 'arrow' && (
        /* Curved Longbow */
        <group position={[0.24, 0.74, 0.28]}>
          <mesh rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.36, 0.035, 6, 14, Math.PI]} />
            <meshStandardMaterial color="#a16207" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0, 0.04]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.015, 0.015, 0.56, 5]} />
            <meshBasicMaterial color="#fde047" />
          </mesh>
        </group>
      )}

      {weaponRole === 'bullet' && (
        /* Sci-Fi / Iron Rifle */
        <group position={[0.22, 0.72, 0.32]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.045, 0.055, 0.78, 8]} />
            <meshStandardMaterial color="#334155" metalness={0.85} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.04, 0.34]}>
            <boxGeometry args={[0.05, 0.05, 0.16]} />
            <meshBasicMaterial color="#38bdf8" />
          </mesh>
        </group>
      )}
    </group>
  );
});

/**
 * Monster / Boss 3D Visual Wrapper using /models/golem_titan.glb, dragon_beast.glb, or insect_creature.glb
 * Includes an unmistakable multi-part 3D Boss silhouette (armored core, horned crown, shoulder spikes & glowing aura)
 */
const DungeonMonsterVisual: React.FC<{
  modelUrl: DungeonMonsterModelUrl;
  isBoss: boolean;
  accentColor: string;
  isSoftwareGl: boolean;
}> = React.memo(({ modelUrl, isBoss, accentColor, isSoftwareGl }) => {
  const isDragon = modelUrl === '/models/dragon_beast.glb';
  const isInsect = modelUrl === '/models/insect_creature.glb';
  const targetHeight = isBoss ? (isDragon ? 3.5 : 3.35) : isInsect ? 1.45 : 1.78;
  // dragon_beast.glb faces +X natively; rotate -PI/2 so it faces +Z (toward the entrance/players)
  const modelYaw = isDragon ? -Math.PI / 2 : 0;
  const monsterRootRef = useRef<THREE.Group | null>(null);
  const rimHex = isBoss ? '#c084fc' : '#f43f5e';
  const rimIntensity = isBoss ? 0.66 : 0.54;

  useEffect(() => {
    const root = monsterRootRef.current;
    if (!root) return;
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh || !mesh.isMesh || !mesh.material) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat && mat.isMeshStandardMaterial) {
        patchFresnelRimIntoMaterial(mat, {
          enabled: true,
          rimColorHex: rimHex,
          rimPower: 2.4,
          rimIntensity,
        });
      }
    });
  }, [rimHex, rimIntensity]);

  const handleMonsterSceneReady = useCallback(
    (clonedScene: THREE.Object3D) => {
      clonedScene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh || !mesh.isMesh || !mesh.material) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (let i = 0; i < mats.length; i += 1) {
          const mat = mats[i] as THREE.MeshStandardMaterial;
          if (mat && mat.isMeshStandardMaterial) {
            patchFresnelRimIntoMaterial(mat, {
              enabled: true,
              rimColorHex: rimHex,
              rimPower: 2.4,
              rimIntensity,
            });
          }
        }
      });
    },
    [rimHex, rimIntensity],
  );

  return (
    <group ref={monsterRootRef}>
      <group rotation={[0, modelYaw, 0]}>
        <SafeGLTFModel
          url={modelUrl}
          targetHeight={targetHeight}
          alignBottomToZero
          centerXZ
          cloneMaterials
          castShadow={!isSoftwareGl}
          receiveShadow={!isSoftwareGl}
          hiddenNodeNames={isDragon ? ['Dragon_Stage_Ground'] : undefined}
          onSceneReady={handleMonsterSceneReady}
          fallback={
            <group>
              {/* Multi-part imposing 3D Boss / Guardian Silhouette fallback */}
              <mesh position={[0, targetHeight * 0.42, 0]}>
                <cylinderGeometry args={[targetHeight * 0.24, targetHeight * 0.34, targetHeight * 0.78, 8]} />
                <meshStandardMaterial
                  color={isBoss ? '#1e1024' : '#261436'}
                  emissive={accentColor}
                  emissiveIntensity={0.32}
                  roughness={0.45}
                  metalness={0.55}
                />
              </mesh>
              <mesh position={[0, targetHeight * 0.84, 0.1]}>
                <dodecahedronGeometry args={[targetHeight * 0.2, 1]} />
                <meshStandardMaterial color="#110b18" roughness={0.35} metalness={0.7} />
              </mesh>
              {/* Horned silhouette crown */}
              <mesh position={[-targetHeight * 0.16, targetHeight * 1.02, 0]} rotation={[0, 0, 0.38]}>
                <coneGeometry args={[targetHeight * 0.07, targetHeight * 0.34, 6]} />
                <meshStandardMaterial
                  color={accentColor}
                  emissive={accentColor}
                  emissiveIntensity={1.1}
                />
              </mesh>
              <mesh position={[targetHeight * 0.16, targetHeight * 1.02, 0]} rotation={[0, 0, -0.38]}>
                <coneGeometry args={[targetHeight * 0.07, targetHeight * 0.34, 6]} />
                <meshStandardMaterial
                  color={accentColor}
                  emissive={accentColor}
                  emissiveIntensity={1.1}
                />
              </mesh>
            </group>
          }
        />
      </group>
      {isBoss && (
        <group>
          {/* Distinct 3D Boss Silhouette Mantle & Horned Aura Ring at the Altar */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
            <ringGeometry args={[1.35, 1.78, 32]} />
            <meshBasicMaterial
              color={accentColor}
              transparent
              opacity={0.78}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
          {/* Flanking dark-energy silhouette wings/horns behind the Boss */}
          <mesh position={[-1.05, 2.25, -0.35]} rotation={[0.15, 0.25, 0.48]}>
            <coneGeometry args={[0.24, 1.65, 5]} />
            <meshStandardMaterial
              color="#140c1c"
              emissive={accentColor}
              emissiveIntensity={0.65}
              metalness={0.75}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[1.05, 2.25, -0.35]} rotation={[0.15, -0.25, -0.48]}>
            <coneGeometry args={[0.24, 1.65, 5]} />
            <meshStandardMaterial
              color="#140c1c"
              emissive={accentColor}
              emissiveIntensity={0.65}
              metalness={0.75}
              roughness={0.25}
            />
          </mesh>
        </group>
      )}
    </group>
  );
});

function resolveCreatureElementAccent(elementFa: string): string {
  if (elementFa.includes('آتش')) return '#fb923c';
  if (elementFa.includes('یخ') || elementFa.includes('آب') || elementFa.includes('بلور')) {
    return '#38bdf8';
  }
  if (elementFa.includes('سم') || elementFa.includes('زمین') || elementFa.includes('کیمیا')) {
    return '#4ade80';
  }
  if (elementFa.includes('تاریکی') || elementFa.includes('خلأ')) return '#c084fc';
  if (elementFa.includes('فلز') || elementFa.includes('سنگ')) return '#94a3b8';
  return '#f59e0b';
}

/**
 * Stylized, lightweight clickable 3D creature figures standing inside active
 * combat, boss, and secret_boss rooms with distinct floor rings and a crisp
 * cyan scan highlight when inspected. Strictly zero-allocation inside useFrame.
 */
const DungeonRoomCreatureFigures: React.FC<{
  creatures: DungeonCreatureProfile[];
  inspectedCreatureId: string | null;
  scannedCreatureIds: Record<string, boolean>;
  onSelectCreature: (creature: DungeonCreatureProfile) => void;
  isSoftwareGl: boolean;
}> = React.memo(
  ({
    creatures,
    inspectedCreatureId,
    scannedCreatureIds,
    onSelectCreature,
    isSoftwareGl,
  }) => {
    const bodyGroupRefs = useRef<Array<THREE.Group | null>>([]);
    const floorRingRefs = useRef<Array<THREE.Mesh | null>>([]);
    const scanRingRefs = useRef<Array<THREE.Mesh | null>>([]);
    const scanSweepRefs = useRef<Array<THREE.Mesh | null>>([]);
    const crownRefs = useRef<Array<THREE.Mesh | null>>([]);

    const setPointerCursor = useCallback((active: boolean) => {
      if (typeof document !== 'undefined') {
        document.body.style.cursor = active ? 'pointer' : 'auto';
      }
    }, []);

    useEffect(() => {
      return () => {
        if (typeof document !== 'undefined') {
          document.body.style.cursor = 'auto';
        }
      };
    }, []);

    // Strictly zero-allocation per-frame idle breathing, ring rotation & scan sweep
    useFrame((state) => {
      const t = state.clock.elapsedTime;
      const count = creatures.length;
      const bodies = bodyGroupRefs.current;
      const floorRings = floorRingRefs.current;
      const scanRings = scanRingRefs.current;
      const scanSweeps = scanSweepRefs.current;
      const crowns = crownRefs.current;

      for (let i = 0; i < count; i += 1) {
        const phase = i * 1.45;
        const body = bodies[i];
        if (body) {
          body.position.y = Math.sin(t * 2.3 + phase) * 0.085;
          body.scale.y = 1 + Math.sin(t * 2.3 + phase) * 0.025;
        }
        const ring = floorRings[i];
        if (ring) {
          ring.rotation.z = t * (i % 2 === 0 ? 0.52 : -0.52) + phase;
        }
        const scanRing = scanRings[i];
        if (scanRing) {
          scanRing.rotation.z = -t * 1.15;
          const pulse = 1 + Math.sin(t * 4.4) * 0.045;
          scanRing.scale.set(pulse, pulse, 1);
        }
        const scanSweep = scanSweeps[i];
        if (scanSweep) {
          scanSweep.position.y = 1.15 + Math.sin(t * 2.8) * 0.78;
          scanSweep.rotation.z = t * 1.4;
        }
        const crown = crowns[i];
        if (crown) {
          crown.rotation.y = t * 0.95 + phase;
          crown.position.y = 2.68 + Math.sin(t * 2.6 + phase) * 0.08;
        }
      }
    });

    const count = creatures.length;
    if (count === 0) return null;

    return (
      <group>
        {creatures.map((creature, idx) => {
          const isSecretBoss = Boolean(creature.isSecretBoss);
          const isBoss = !isSecretBoss && Boolean(creature.isBoss);
          const isInspected = inspectedCreatureId === creature.id;
          const isScanned = Boolean(scannedCreatureIds[creature.id]);

          const figureScale = isSecretBoss ? 1.56 : isBoss ? 1.42 : 1.0;
          const spreadX = count === 1 ? 0 : (idx - (count - 1) / 2) * 3.15;
          const posY = isSecretBoss || isBoss ? 0.28 : 0;
          const posZ = isSecretBoss || isBoss ? -8.6 : -3.4 - (idx % 2) * 1.15;

          const primaryRingColor = isSecretBoss
            ? '#a855f7'
            : isBoss
              ? '#ef4444'
              : '#f59e0b';
          const secondaryRingColor = isSecretBoss
            ? '#fbbf24'
            : isBoss
              ? '#fb7185'
              : '#fb923c';
          const bodyArmorColor = isSecretBoss
            ? '#241038'
            : isBoss
              ? '#2e1018'
              : '#1e2636';
          const accentColor = isSecretBoss
            ? '#fbbf24'
            : isBoss
              ? '#f43f5e'
              : resolveCreatureElementAccent(creature.elementFa);

          return (
            <group
              key={creature.id}
              position={[spreadX, posY, posZ]}
              onPointerOver={(e) => {
                e.stopPropagation();
                setPointerCursor(true);
              }}
              onPointerOut={() => setPointerCursor(false)}
              onClick={(e) => {
                e.stopPropagation();
                onSelectCreature(creature);
              }}
            >
              {/* Generous touch-friendly invisible hit cylinder */}
              <mesh position={[0, 1.35 * figureScale, 0]}>
                <cylinderGeometry
                  args={[0.92 * figureScale, 1.05 * figureScale, 2.75 * figureScale, 10]}
                />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} />
              </mesh>

              {/* Distinct Glowing Floor Ring (Normal amber vs Boss crimson vs Secret Boss violet-gold) */}
              <mesh
                ref={(el) => {
                  floorRingRefs.current[idx] = el;
                }}
                rotation={[-Math.PI / 2, 0, 0]}
                position={[0, 0.04, 0]}
              >
                <ringGeometry
                  args={[0.78 * figureScale, 1.06 * figureScale, isSecretBoss ? 32 : 24]}
                />
                <meshBasicMaterial
                  color={primaryRingColor}
                  transparent
                  opacity={isSecretBoss || isBoss ? 0.9 : 0.72}
                  side={THREE.DoubleSide}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                />
              </mesh>

              {/* Secondary Inner Accent Ring (Gold inlay for Secret Boss, soft crimson/amber halo otherwise) */}
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.048, 0]}>
                <ringGeometry args={[0.5 * figureScale, 0.68 * figureScale, 24]} />
                <meshBasicMaterial
                  color={secondaryRingColor}
                  transparent
                  opacity={isSecretBoss ? 0.92 : 0.45}
                  side={THREE.DoubleSide}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                />
              </mesh>

              {/* Crisp Cyan Scan Ring Highlight when Currently Inspected */}
              {isInspected && (
                <>
                  <mesh
                    ref={(el) => {
                      scanRingRefs.current[idx] = el;
                    }}
                    rotation={[-Math.PI / 2, 0, 0]}
                    position={[0, 0.068, 0]}
                  >
                    <ringGeometry args={[1.14 * figureScale, 1.34 * figureScale, 32]} />
                    <meshBasicMaterial
                      color="#22d3ee"
                      transparent
                      opacity={0.96}
                      side={THREE.DoubleSide}
                      blending={THREE.AdditiveBlending}
                      depthWrite={false}
                    />
                  </mesh>
                  <mesh
                    ref={(el) => {
                      scanSweepRefs.current[idx] = el;
                    }}
                    rotation={[-Math.PI / 2, 0, 0]}
                    position={[0, 1.15, 0]}
                  >
                    <ringGeometry args={[0.88 * figureScale, 0.98 * figureScale, 28]} />
                    <meshBasicMaterial
                      color="#67e8f9"
                      transparent
                      opacity={0.78}
                      side={THREE.DoubleSide}
                      blending={THREE.AdditiveBlending}
                      depthWrite={false}
                    />
                  </mesh>
                </>
              )}

              {/* Animated Stylized Multi-Part Creature Silhouette (grounded bottom-center pivot) */}
              <group
                scale={figureScale}
                ref={(el) => {
                  bodyGroupRefs.current[idx] = el;
                }}
              >
                {/* Armored Lower Stance / Greaves Base */}
                <mesh position={[0, 0.46, 0]} castShadow={!isSoftwareGl}>
                  <cylinderGeometry args={[0.34, 0.52, 0.92, 8]} />
                  <meshStandardMaterial
                    color={bodyArmorColor}
                    roughness={0.72}
                    metalness={0.28}
                  />
                </mesh>

                {/* Sculpted Torso Cuirass */}
                <mesh position={[0, 1.24, 0]} castShadow={!isSoftwareGl}>
                  <octahedronGeometry args={[0.48, 0]} />
                  <meshStandardMaterial
                    color={bodyArmorColor}
                    roughness={0.42}
                    metalness={0.58}
                  />
                </mesh>

                {/* Glowing Elemental Core Crystal in Chest */}
                <mesh position={[0, 1.24, 0.32]}>
                  <octahedronGeometry args={[0.16, 0]} />
                  <meshStandardMaterial
                    color={accentColor}
                    emissive={accentColor}
                    emissiveIntensity={isInspected ? 2.4 : 1.55}
                    roughness={0.18}
                    metalness={0.45}
                  />
                </mesh>

                {/* Flanking Armored Pauldrons / Spiked Mantle */}
                <mesh
                  position={[-0.56, 1.48, -0.02]}
                  rotation={[0.12, 0, 0.48]}
                  castShadow={!isSoftwareGl}
                >
                  <coneGeometry args={[0.19, 0.64, 5]} />
                  <meshStandardMaterial
                    color={bodyArmorColor}
                    emissive={primaryRingColor}
                    emissiveIntensity={0.35}
                    roughness={0.4}
                    metalness={0.62}
                  />
                </mesh>
                <mesh
                  position={[0.56, 1.48, -0.02]}
                  rotation={[0.12, 0, -0.48]}
                  castShadow={!isSoftwareGl}
                >
                  <coneGeometry args={[0.19, 0.64, 5]} />
                  <meshStandardMaterial
                    color={bodyArmorColor}
                    emissive={primaryRingColor}
                    emissiveIntensity={0.35}
                    roughness={0.4}
                    metalness={0.62}
                  />
                </mesh>

                {/* Helm / Head Silhouette + Glowing Eyes */}
                <mesh position={[0, 1.92, 0.04]} castShadow={!isSoftwareGl}>
                  <dodecahedronGeometry args={[0.3, 0]} />
                  <meshStandardMaterial
                    color={isSecretBoss ? '#3b0764' : isBoss ? '#450a0a' : '#263044'}
                    roughness={0.35}
                    metalness={0.65}
                  />
                </mesh>
                <mesh position={[-0.1, 1.94, 0.27]}>
                  <sphereGeometry args={[0.045, 8, 8]} />
                  <meshBasicMaterial color={isInspected ? '#67e8f9' : accentColor} />
                </mesh>
                <mesh position={[0.1, 1.94, 0.27]}>
                  <sphereGeometry args={[0.045, 8, 8]} />
                  <meshBasicMaterial color={isInspected ? '#67e8f9' : accentColor} />
                </mesh>

                {/* Boss / Secret Boss Floating Arcane Crown Halo */}
                {(isBoss || isSecretBoss) && (
                  <mesh
                    ref={(el) => {
                      crownRefs.current[idx] = el;
                    }}
                    position={[0, 2.68, 0]}
                    rotation={[Math.PI / 2, 0, 0]}
                  >
                    <torusGeometry args={[0.42, 0.055, 8, isSecretBoss ? 24 : 6]} />
                    <meshStandardMaterial
                      color={isSecretBoss ? '#fde047' : '#fb7185'}
                      emissive={isSecretBoss ? '#f59e0b' : '#ef4444'}
                      emissiveIntensity={1.9}
                      roughness={0.2}
                      metalness={0.8}
                    />
                  </mesh>
                )}

                {/* Subtle Emerald Tactical Intel Marker Above Scanned Creatures */}
                {isScanned && (
                  <mesh position={[0, isBoss || isSecretBoss ? 3.12 : 2.52, 0]}>
                    <octahedronGeometry args={[0.13, 0]} />
                    <meshBasicMaterial color="#34d399" />
                  </mesh>
                )}
              </group>
            </group>
          );
        })}
      </group>
    );
  },
);

/**
 * Core Live 3D Combat Scene inside R3F Canvas
 */
const DungeonCombatScene: React.FC<{
  dungeon: DungeonSpec;
  planetRace: string;
  dungeonMap: MultiRoomDungeonMap;
  wfcLayout: DungeonWfcLayoutResult;
  currentRoom: DungeonRoomNode;
  adjacentHiddenSecretDir: DungeonDirection | null;
  hasRestedHere: boolean;
  roomHasActiveCombat: boolean;
  inspectedCreatureId: string | null;
  scannedCreatureIds: Record<string, boolean>;
  onSelectCreature: (creature: DungeonCreatureProfile) => void;
  unitsRef: React.MutableRefObject<CombatUnit[]>;
  initialUnits: CombatUnit[];
  isPaused: boolean;
  speedMultiplier: number;
  isMuted: boolean;
  cameraPreset: CameraPreset;
  presetNonce: number;
  outcome: BattleOutcome;
  chestOpened: boolean;
  trapsDisarmed: boolean;
  onMoveToRoom: (roomId: string) => void;
  onRevealSecretWall: () => void;
  onRestAtBrazier: () => void;
  onInteractChest: () => void;
  onDisarmTraps: () => void;
  onChallengeBoss: () => void;
  onRoomCombatCleared: (roomId: string) => void;
  isSoftwareGl: boolean;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  graphicsQuality: GraphicsQuality;
  thermalPresetId: ThermalPresetId;
  activeCombatDaoLaw?: DaoLawDefinition | null;
  onHudSync: (snapshot: HudSnapshot) => void;
  onOutcomeResolved: (result: 'VICTORY' | 'DEFEAT') => void;
  damageDomRefs: React.MutableRefObject<Array<HTMLDivElement | null>>;
}> = ({
  dungeon,
  planetRace,
  dungeonMap,
  wfcLayout,
  currentRoom,
  adjacentHiddenSecretDir,
  hasRestedHere,
  roomHasActiveCombat,
  inspectedCreatureId,
  scannedCreatureIds,
  onSelectCreature,
  unitsRef,
  initialUnits,
  isPaused,
  speedMultiplier,
  isMuted,
  cameraPreset,
  presetNonce,
  outcome,
  chestOpened,
  trapsDisarmed,
  onMoveToRoom,
  onRevealSecretWall,
  onRestAtBrazier,
  onInteractChest,
  onDisarmTraps,
  onChallengeBoss,
  onRoomCombatCleared,
  isSoftwareGl,
  shadowsEnabled,
  shadowMapSize,
  graphicsQuality,
  thermalPresetId,
  activeCombatDaoLaw = null,
  onHudSync,
  onOutcomeResolved,
  damageDomRefs,
}) => {
  const { camera, size } = useThree();
  const thermalPresetRef = useRef<ThermalPresetId>(thermalPresetId);
  thermalPresetRef.current = thermalPresetId;
  const prefersReducedMotionRef = useRef<boolean>(checkPrefersReducedMotion());
  const prevBossEnragedRef = useRef<boolean>(false);
  const bossRagePulseTimerRef = useRef<number>(0);
  const prevRestedHereRef = useRef<boolean>(hasRestedHere);
  const prevTrapsDisarmedRef = useRef<boolean>(trapsDisarmed);
  const combatVfxProfile = useMemo(
    () => computeDaoCombatVfxProfile({ heroAvatarLaw: activeCombatDaoLaw }),
    [activeCombatDaoLaw],
  );
  const daoVfxMountRef = useRef<THREE.Group | null>(null);
  const daoVfxGroupRef = useRef<THREE.Group | null>(null);
  const arenaAuraMeshRef = useRef<THREE.Mesh | null>(null);

  const arenaAuraDescriptor = useMemo(
    () =>
      createDungeonArenaAuraVisualDescriptor({
        arenaRadius: 4.5,
        colorHex: combatVfxProfile.active ? combatVfxProfile.primaryHex : dungeon.accentColor,
        opacity: 0.22,
        heightY: 0.042,
      }),
    [combatVfxProfile.active, combatVfxProfile.primaryHex, dungeon.accentColor],
  );

  const arenaAuraGeometry = useMemo(
    () =>
      new THREE.RingGeometry(
        arenaAuraDescriptor.innerRadius,
        arenaAuraDescriptor.outerRadius,
        arenaAuraDescriptor.segments,
      ),
    [
      arenaAuraDescriptor.innerRadius,
      arenaAuraDescriptor.outerRadius,
      arenaAuraDescriptor.segments,
    ],
  );

  const arenaAuraMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(arenaAuraDescriptor.colorHex),
        transparent: arenaAuraDescriptor.transparent,
        opacity: arenaAuraDescriptor.opacity,
        wireframe: arenaAuraDescriptor.wireframe,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: arenaAuraDescriptor.depthWrite,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        fog: false,
      }),
    [arenaAuraDescriptor],
  );

  useEffect(() => {
    return () => {
      arenaAuraGeometry.dispose();
    };
  }, [arenaAuraGeometry]);

  useEffect(() => {
    return () => {
      arenaAuraMaterial.dispose();
    };
  }, [arenaAuraMaterial]);

  useEffect(() => {
    const mount = daoVfxMountRef.current;
    if (!mount) return;
    if (daoVfxGroupRef.current) {
      mount.remove(daoVfxGroupRef.current);
      disposeDaoCombatVfxGroup(daoVfxGroupRef.current);
      daoVfxGroupRef.current = null;
    }
    const built = buildDaoCombatVfxGroup(combatVfxProfile, 4.5);
    daoVfxGroupRef.current = built;
    mount.add(built);
    return () => {
      if (daoVfxGroupRef.current) {
        mount.remove(daoVfxGroupRef.current);
        disposeDaoCombatVfxGroup(daoVfxGroupRef.current);
        daoVfxGroupRef.current = null;
      }
    };
  }, [combatVfxProfile]);

  const isEntranceRoom = currentRoom.type === 'entrance';
  const showSouthEntranceGate = isEntranceRoom;
  const openDoorsMap = useMemo<Partial<Record<DungeonDoorDirection, boolean>>>(() => {
    const map: Partial<Record<DungeonDoorDirection, boolean>> = {};
    const dirs: DungeonDoorDirection[] = ['N', 'S', 'E', 'W'];
    for (let i = 0; i < dirs.length; i += 1) {
      const d = dirs[i];
      const targetId = currentRoom.connections[d];
      if (targetId) {
        const neighbor = dungeonMap.rooms[targetId];
        if (neighbor && !neighbor.isHiddenSecret) {
          map[d] = true;
        }
      }
    }
    if (showSouthEntranceGate) {
      map.S = true;
    }
    return map;
  }, [currentRoom.connections, dungeonMap.rooms, showSouthEntranceGate]);

  const dungeonObstacles = useMemo<AABBBox[]>(
    () => buildDungeonObstacles(DEFAULT_DUNGEON_CHAMBER, openDoorsMap),
    [openDoorsMap],
  );
  const dungeonDoorways = useMemo<DungeonDoorwayOpening[]>(
    () => buildDungeonDoorways(openDoorsMap),
    [openDoorsMap],
  );
  const orbitConstraints = useMemo(
    () => getDungeonOrbitControllerConstraints(DEFAULT_DUNGEON_CAMERA_CONFIG),
    [],
  );

  useEffect(() => {
    camera.near = 0.2;
    camera.updateProjectionMatrix();
  }, [camera]);

  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const userInteractingRef = useRef(false);
  const cameraSwoopTimerRef = useRef(0);
  const activePresetRef = useRef<CameraPreset>('tactical');
  const outcomeReportedRef = useRef(false);
  const elapsedBattleSecRef = useRef(0);
  const lastHudSyncAtRef = useRef(0);

  // Per-unit scene refs for 60fps imperative transforms (zero React re-renders!)
  const unitGroupRefs = useRef<Record<string, THREE.Group | null>>({});
  const unitVisualRefs = useRef<Record<string, THREE.Group | null>>({});
  const hpBarGroupRefs = useRef<Record<string, THREE.Group | null>>({});
  const hpBarFillRefs = useRef<Record<string, THREE.Mesh | null>>({});

  // Fixed pools for projectiles, impact sparks, and floating damage numbers
  const projectilesRef = useRef<ProjectileState[]>(
    Array.from({ length: MAX_PROJECTILES }, () => ({
      active: false,
      kind: 'arrow',
      startX: 0,
      startY: 0,
      startZ: 0,
      endX: 0,
      endY: 0,
      endZ: 0,
      arcHeight: 1.5,
      progress: 0,
      duration: 0.45,
      targetId: '',
      damage: 0,
      isCrit: false,
      fromHero: false,
      color: '#fde047',
    })),
  );
  const projectileMeshRefs = useRef<Array<THREE.Group | null>>([]);
  const projectileHeadMatRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);

  const particleVfxPoolRef = useRef<CombatVfxPool>(
    createParticleVfxPool({ capacityOverride: MAX_COMBAT_VFX_PARTICLES }),
  );
  const shatterDebrisPoolRef = useRef<ShatterDebrisPool>(
    createShatterDebrisPool({ capacityOverride: MAX_SHATTER_DEBRIS }),
  );
  useEffect(() => {
    setCombatVfxPoolCapacityInPlace(
      particleVfxPoolRef.current,
      resolveCombatVfxCapacity(graphicsQuality, false, thermalPresetId),
    );
    setShatterDebrisPoolCapacityInPlace(
      shatterDebrisPoolRef.current,
      resolveShatterDebrisCapacity(graphicsQuality, false, thermalPresetId),
    );
  }, [graphicsQuality, thermalPresetId]);

  const damagePoolRef = useRef<FloatingDamageEntry[]>(
    Array.from({ length: MAX_FLOATING_NUMBERS }, () => ({
      active: false,
      worldX: 0,
      worldY: 0,
      worldZ: 0,
      text: '',
      color: '#ffffff',
      isCrit: false,
      age: 0,
      duration: 0.95,
    })),
  );

  // Reset camera swoop on preset click
  useEffect(() => {
    activePresetRef.current = cameraPreset;
    userInteractingRef.current = false;
    cameraSwoopTimerRef.current = 1.35;
  }, [cameraPreset, presetNonce]);

  // Reset pooled effects and gently frame chamber whenever entering a new room
  useEffect(() => {
    outcomeReportedRef.current = false;
    userInteractingRef.current = false;
    cameraSwoopTimerRef.current = 1.25;

    const projectiles = projectilesRef.current;
    for (let i = 0; i < projectiles.length; i += 1) {
      projectiles[i].active = false;
    }
    resetParticleVfxPoolInPlace(particleVfxPoolRef.current);
    resetShatterDebrisPoolInPlace(shatterDebrisPoolRef.current);
    prevBossEnragedRef.current = false;
    bossRagePulseTimerRef.current = 0;
    const dmgPool = damagePoolRef.current;
    for (let i = 0; i < dmgPool.length; i += 1) {
      dmgPool[i].active = false;
      const domEl = damageDomRefs.current[i];
      if (domEl) domEl.style.opacity = '0';
    }
  }, [currentRoom.id, damageDomRefs]);

  useEffect(() => {
    const pool = particleVfxPoolRef.current;
    const debrisPool = shatterDebrisPoolRef.current;
    return () => {
      resetParticleVfxPoolInPlace(pool);
      resetShatterDebrisPoolInPlace(debrisPool);
    };
  }, []);

  // Initial entrance swoop from the dungeon gate looking into the chamber
  useEffect(() => {
    camera.position.set(0.6, 4.4, 13.8);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 1.8, -8.5);
      controlsRef.current.update();
    }
    cameraSwoopTimerRef.current = 1.85;
  }, [camera]);

  const spawnFloatingDamage = useCallback(
    (x: number, y: number, z: number, amount: number, isCrit: boolean, isEnemyTarget: boolean) => {
      const pool = damagePoolRef.current;
      let slot: FloatingDamageEntry | undefined;
      for (let i = 0; i < pool.length; i += 1) {
        if (!pool[i].active) {
          slot = pool[i];
          break;
        }
      }
      if (!slot) {
        let oldest = pool[0];
        for (let i = 1; i < pool.length; i += 1) {
          if (pool[i].age > oldest.age) oldest = pool[i];
        }
        slot = oldest;
      }
      slot.active = true;
      slot.worldX = x + (Math.random() - 0.5) * 0.55;
      slot.worldY = y;
      slot.worldZ = z + (Math.random() - 0.5) * 0.35;
      slot.text = isCrit ? `-${amount}!` : `-${amount}`;
      slot.color = isCrit ? '#fde047' : isEnemyTarget ? '#ffffff' : '#fb7185';
      slot.isCrit = isCrit;
      slot.age = 0;
      slot.duration = isCrit ? 1.05 : 0.82;
    },
    [],
  );

  const spawnImpactBurst = useCallback(
    (
      x: number,
      y: number,
      z: number,
      _color: string,
      scale = 1,
      kind: CombatVfxKind = 'melee_hit',
    ) => {
      const burstKind: CombatVfxBurstKind =
        kind === 'crit_slash'
          ? 'crit_burst'
          : kind === 'magic_cast'
            ? 'arcane_fire'
            : kind === 'heal_pulse' || kind === 'shield_block'
              ? 'heal_shield'
              : kind === 'level_up'
                ? 'crit_burst'
                : 'hit_spark';
      spawnVfxBurst(particleVfxPoolRef.current, burstKind, x, y, z, {
        intensity: scale,
        reducedMotion: prefersReducedMotionRef.current,
      });
    },
    [],
  );

  // Heal burst when player rests at the sanctuary brazier
  useEffect(() => {
    if (hasRestedHere && !prevRestedHereRef.current) {
      const units = unitsRef.current;
      for (let i = 0; i < units.length; i += 1) {
        const u = units[i];
        if (u.alive && u.team === 'player') {
          spawnVfxBurst(particleVfxPoolRef.current, 'heal_shield', u.x, u.y + 0.55, u.z, {
            intensity: u.kind === 'hero' ? 1.2 : 0.8,
            reducedMotion: prefersReducedMotionRef.current,
          });
        }
      }
    }
    prevRestedHereRef.current = hasRestedHere;
  }, [hasRestedHere, unitsRef]);

  // Arcane fire shock when dungeon traps are disarmed against enemies
  useEffect(() => {
    if (trapsDisarmed && !prevTrapsDisarmedRef.current) {
      const units = unitsRef.current;
      for (let i = 0; i < units.length; i += 1) {
        const u = units[i];
        if (u.alive && u.team === 'enemy') {
          spawnVfxBurst(particleVfxPoolRef.current, 'arcane_fire', u.x, u.y + 0.8, u.z, {
            intensity: 1.05,
            reducedMotion: prefersReducedMotionRef.current,
          });
          spawnShatterBurst(shatterDebrisPoolRef.current, 'stone_masonry', u.x, u.y + 0.7, u.z, {
            intensity: 0.9,
            groundY: 0.04,
            reducedMotion: prefersReducedMotionRef.current,
            countOverride: 8,
          });
        }
      }
    }
    prevTrapsDisarmedRef.current = trapsDisarmed;
  }, [trapsDisarmed, unitsRef]);

  const spawnProjectile = useCallback(
    (
      attacker: CombatUnit,
      target: CombatUnit,
      damage: number,
      isCrit: boolean,
      kind: ProjectileKind,
    ) => {
      const pool = projectilesRef.current;
      let slot: ProjectileState | undefined;
      for (let i = 0; i < pool.length; i += 1) {
        if (!pool[i].active) {
          slot = pool[i];
          break;
        }
      }
      if (!slot) return;
      const dist = Math.hypot(target.x - attacker.x, target.z - attacker.z);
      slot.active = true;
      slot.kind = kind;
      slot.startX = attacker.x;
      slot.startY = attacker.kind === 'boss' ? 2.2 : attacker.kind === 'hero' ? 1.35 : 0.95;
      slot.startZ = attacker.z;
      slot.endX = target.x;
      slot.endY = target.kind === 'boss' ? 1.85 : 1.05;
      slot.endZ = target.z;
      slot.arcHeight = kind === 'arrow' ? Math.min(2.6, 0.75 + dist * 0.14) : kind === 'bullet' ? 0.08 : 0.65;
      slot.progress = 0;
      slot.duration =
        kind === 'bullet'
          ? Math.max(0.14, dist / 34)
          : kind === 'arrow'
            ? Math.max(0.24, dist / 20)
            : Math.max(0.28, dist / 16);
      slot.targetId = target.id;
      slot.damage = damage;
      slot.isCrit = isCrit;
      slot.fromHero = attacker.kind === 'hero';
      slot.color =
        kind === 'bullet'
          ? '#38bdf8'
          : kind === 'arrow'
            ? '#fde047'
            : kind === 'enemy_bolt'
              ? dungeon.accentColor
              : attacker.accentColor || '#c084fc';
    },
    [dungeon.accentColor],
  );

  const applyUnitDamage = useCallback(
    (
      target: CombatUnit,
      amount: number,
      isCrit: boolean,
      hitColor: string,
      soundKind: 'sword' | 'arrow' | 'laser' | 'magic' | 'hit',
      fromHero: boolean,
    ) => {
      if (!target.alive) return;
      let effectiveAmount = amount;
      if (target.team === 'player' && target.formationRow) {
        let aliveFrontline = 0;
        const unitList = unitsRef.current;
        for (let fIdx = 0; fIdx < unitList.length; fIdx += 1) {
          const cand = unitList[fIdx];
          if (cand.alive && cand.team === 'player' && cand.formationRow === 'frontline') {
            aliveFrontline += 1;
          }
        }
        const rowMult =
          target.formationRow === 'frontline'
            ? 0.78
            : target.formationRow === 'midline'
              ? 0.95
              : aliveFrontline > 0
                ? 0.62
                : 1.18;
        effectiveAmount = Math.max(1, Math.round(amount * rowMult));
      }
      target.hp = Math.max(0, target.hp - effectiveAmount);
      target.hitFlashTimer = 0.16;

      spawnFloatingDamage(
        target.x,
        target.y + target.barHeight + 0.25,
        target.z,
        effectiveAmount,
        isCrit,
        target.team === 'enemy',
      );
      const vfxKind: CombatVfxKind = isCrit
        ? 'crit_slash'
        : soundKind === 'magic'
          ? 'magic_cast'
          : 'melee_hit';
      spawnImpactBurst(
        target.x,
        target.y + (target.kind === 'boss' ? 1.7 : 1.0),
        target.z,
        hitColor,
        isCrit ? 1.45 : 0.95,
        vfxKind,
      );
      if (isCrit && (target.kind === 'boss' || target.kind === 'guardian')) {
        spawnShatterBurst(
          shatterDebrisPoolRef.current,
          target.kind === 'boss' ? 'crystal_shield' : 'stone_masonry',
          target.x,
          target.y + (target.kind === 'boss' ? 1.4 : 0.9),
          target.z,
          {
            intensity: target.kind === 'boss' ? 1.05 : 0.8,
            groundY: 0.04,
            reducedMotion: prefersReducedMotionRef.current,
            countOverride: target.kind === 'boss' ? 8 : 5,
          },
        );
      }

      if (!isMuted) {
        if (soundKind === 'sword') playSwordDrawAndClashSfx(fromHero);
        else if (soundKind === 'arrow') playArrowReleaseAndHitSfx(true, fromHero);
        else if (soundKind === 'laser') playLaserShotSfx(fromHero);
        else if (soundKind === 'magic') playDragonRoarAndFireSfx(fromHero);
        else playBattleHitSfx('warrior', target.team === 'player');
      }

      if (target.hp <= 0) {
        target.alive = false;
        target.deathTimer = 0.001;
        if (target.kind === 'boss') {
          spawnVfxBurst(
            particleVfxPoolRef.current,
            'crit_burst',
            target.x,
            target.y + 1.4,
            target.z,
            { intensity: 1.85, reducedMotion: prefersReducedMotionRef.current },
          );
          spawnVfxBurst(
            particleVfxPoolRef.current,
            'boss_rage',
            target.x,
            target.y + 0.5,
            target.z,
            { intensity: 1.45, reducedMotion: prefersReducedMotionRef.current },
          );
          spawnShatterBurst(
            shatterDebrisPoolRef.current,
            'obsidian_boss',
            target.x,
            target.y + 1.5,
            target.z,
            {
              intensity: 1.65,
              groundY: 0.04,
              reducedMotion: prefersReducedMotionRef.current,
            },
          );
          spawnShatterBurst(
            shatterDebrisPoolRef.current,
            'crystal_shield',
            target.x,
            target.y + 1.85,
            target.z,
            {
              intensity: 1.25,
              groundY: 0.04,
              reducedMotion: prefersReducedMotionRef.current,
              countOverride: 12,
            },
          );
          spawnShatterBurst(
            shatterDebrisPoolRef.current,
            'stone_masonry',
            target.x - 2.1,
            0.55,
            target.z - 0.6,
            {
              intensity: 1.1,
              groundY: 0.04,
              reducedMotion: prefersReducedMotionRef.current,
              countOverride: 9,
            },
          );
          spawnShatterBurst(
            shatterDebrisPoolRef.current,
            'stone_masonry',
            target.x + 2.1,
            0.55,
            target.z - 0.6,
            {
              intensity: 1.1,
              groundY: 0.04,
              reducedMotion: prefersReducedMotionRef.current,
              countOverride: 9,
            },
          );
        }
        if (!isMuted && target.kind !== 'soldier') {
          playSoldierDeathSfx();
        }
      }
    },
    [isMuted, spawnFloatingDamage, spawnImpactBurst],
  );

  const handleCombatAttackRef = useRef<
    (attacker: CombatUnit, target: CombatUnit, rolledDmg: number, isCrit: boolean) => void
  >(() => {});
  handleCombatAttackRef.current = (attacker, target, rolledDmg, isCrit) => {
    let adjustedDmg = rolledDmg;
    if (attacker.team === 'player' && attacker.formationRow) {
      let aliveFrontline = 0;
      const unitList = unitsRef.current;
      for (let fIdx = 0; fIdx < unitList.length; fIdx += 1) {
        const cand = unitList[fIdx];
        if (cand.alive && cand.team === 'player' && cand.formationRow === 'frontline') {
          aliveFrontline += 1;
        }
      }
      const mods = computeFormationCombatModifiers({
        formationCounts: { frontline: aliveFrontline, midline: 0, backline: 0 },
        aliveFrontlineCount: aliveFrontline,
      });
      if (attacker.formationRow === 'frontline' && attacker.weaponRole === 'melee') {
        adjustedDmg = Math.max(2, Math.round(rolledDmg * mods.frontlineMeleeBonusMult));
      } else if (attacker.formationRow === 'backline' && attacker.weaponRole !== 'melee') {
        adjustedDmg = Math.max(2, Math.round(rolledDmg * mods.backlineRangedBonusMult));
      }
    }
    if (attacker.weaponRole === 'melee') {
      applyUnitDamage(
        target,
        adjustedDmg,
        isCrit,
        attacker.team === 'player' ? '#fbbf24' : '#f43f5e',
        'sword',
        attacker.kind === 'hero',
      );
      if (attacker.kind === 'boss') {
        const units = unitsRef.current;
        for (let j = 0; j < units.length; j += 1) {
          const sec = units[j];
          if (!sec.alive || sec.team === 'enemy' || sec.id === target.id) continue;
          if (Math.hypot(sec.x - target.x, sec.z - target.z) < 2.8) {
            applyUnitDamage(
              sec,
              Math.max(4, Math.round(rolledDmg * 0.55)),
              false,
              '#fb923c',
              'hit',
              false,
            );
            break;
          }
        }
      }
    } else {
      const pKind: ProjectileKind =
        attacker.team === 'enemy'
          ? 'enemy_bolt'
          : attacker.weaponRole === 'arrow'
            ? 'arrow'
            : attacker.weaponRole === 'bullet'
              ? 'bullet'
              : 'magic';
      spawnProjectile(attacker, target, rolledDmg, isCrit, pKind);
      if (!isMuted) {
        if (pKind === 'arrow') playArrowReleaseAndHitSfx(false, attacker.kind === 'hero');
        else if (pKind === 'bullet') playLaserShotSfx(attacker.kind === 'hero');
        else if (attacker.kind === 'boss' || attacker.kind === 'hero') {
          playDragonRoarAndFireSfx(attacker.kind === 'hero');
        }
      }
    }
  };

  const dispatchCombatAttack = useCallback(
    (attacker: Parameters<NonNullable<Parameters<typeof stepDungeonCombatAiInPlace>[2]>['onAttack'] & object>[0], target: Parameters<NonNullable<Parameters<typeof stepDungeonCombatAiInPlace>[2]>['onAttack'] & object>[1], rolledDmg: number, isCrit: boolean) => {
      handleCombatAttackRef.current(attacker as CombatUnit, target as CombatUnit, rolledDmg, isCrit);
    },
    [],
  );

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const simDt =
      isPaused || outcome !== 'FIGHTING' || !roomHasActiveCombat ? 0 : dt * speedMultiplier;
    const units = unitsRef.current;

    // 1) Camera choreography, OrbitControls constraints & collision-free Spring-Arm (Zero-Allocation)
    if (controlsRef.current) {
      const prefersReduced = checkPrefersReducedMotion();

      if (!userInteractingRef.current && cameraSwoopTimerRef.current > 0) {
        cameraSwoopTimerRef.current = Math.max(0, cameraSwoopTimerRef.current - dt);
        if (activePresetRef.current === 'closeup') {
          _camGoalPos.set(5.2, 3.8, 3.6);
          _camGoalTarget.set(0, 1.3, -2.5);
        } else if (activePresetRef.current === 'boss') {
          _camGoalPos.set(-4.6, 4.8, -3.2);
          _camGoalTarget.set(0, 1.9, -11.4);
        } else {
          _camGoalPos.set(5.6, 6.1, 11.4);
          _camGoalTarget.set(0, 1.15, 0.2);
        }

        if (prefersReduced) {
          camera.position.copy(_camGoalPos);
          controlsRef.current.target.copy(_camGoalTarget);
          cameraSwoopTimerRef.current = 0;
        } else {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoalPos.x, 3.4, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoalPos.y, 3.4, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoalPos.z, 3.4, dt);
          controlsRef.current.target.x = THREE.MathUtils.damp(
            controlsRef.current.target.x,
            _camGoalTarget.x,
            3.6,
            dt,
          );
          controlsRef.current.target.y = THREE.MathUtils.damp(
            controlsRef.current.target.y,
            _camGoalTarget.y,
            3.6,
            dt,
          );
          controlsRef.current.target.z = THREE.MathUtils.damp(
            controlsRef.current.target.z,
            _camGoalTarget.z,
            3.6,
            dt,
          );
        }
      }

      // قفل محدودیت‌های استاندارد کنترلر برای جلوگیری از خروج از اتاق یا نفوذ به کف
      controlsRef.current.minDistance = orbitConstraints.minDistance;
      controlsRef.current.maxDistance = orbitConstraints.maxDistance;
      controlsRef.current.minPolarAngle = orbitConstraints.minPolarAngle;
      controlsRef.current.maxPolarAngle = orbitConstraints.maxPolarAngle;

      controlsRef.current.update();

      // اعمال سه لایه مهار: بازوی فنری برخورد با دیوار/ستون/در، مهار مرزی اتاق و راهروها (Room Bounds Clamp) و مهار تارگت
      resolveDungeonCameraCollisionInPlace(
        camera.position,
        controlsRef.current.target,
        dungeonObstacles,
        DEFAULT_DUNGEON_CHAMBER,
        dungeonDoorways,
        DEFAULT_DUNGEON_CAMERA_CONFIG,
        _dungeonCamScratchRes,
      );
    }

    // 1.5) Update 3D Dao Manifestation Combat VFX & Subtle Flat Ground Arena Aura (zero allocation)
    let enemySlowMult = combatVfxProfile.enemyTimeScale;
    if (daoVfxGroupRef.current) {
      const vfxFrame = updateDaoCombatVfxGroup(
        daoVfxGroupRef.current,
        combatVfxProfile,
        state.clock.elapsedTime,
      );
      enemySlowMult = vfxFrame.enemySlowMultiplier;
    }
    if (arenaAuraMeshRef.current) {
      const t = state.clock.elapsedTime;
      arenaAuraMeshRef.current.rotation.z = t * 0.14;
      const mat = arenaAuraMeshRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = arenaAuraDescriptor.opacity * (0.82 + 0.18 * Math.sin(t * 2.1));
    }

    // 2) Live Combat AI & Movement Simulation (anti-stuck zero-allocation stepper + v1.1 Boss BT)
    if (simDt > 0) {
      elapsedBattleSecRef.current += simDt;

      let activeBossUnit: CombatUnit | null = null;
      let frontAlive = 0;
      let midAlive = 0;
      let backAlive = 0;
      let frontHpSum = 0;
      let frontMaxHpSum = 0;
      let hasShieldFront = false;

      for (let i = 0; i < units.length; i += 1) {
        const u = units[i];
        if (!u || !u.alive) continue;
        if (u.kind === 'boss' && u.team === 'enemy') {
          activeBossUnit = u;
        } else if (u.team === 'player') {
          const row = u.formationRow ?? (u.weaponRole === 'melee' ? 'frontline' : 'backline');
          if (row === 'frontline') {
            frontAlive += 1;
            frontHpSum += u.hp;
            frontMaxHpSum += Math.max(1, u.maxHp);
            if (u.heroClassKey === 'guardian') hasShieldFront = true;
          } else if (row === 'midline') {
            midAlive += 1;
          } else {
            backAlive += 1;
          }
        }
      }

      if (activeBossUnit) {
        if (activeBossUnit.id !== _lastDungeonBossUnitId) {
          _lastDungeonBossUnitId = activeBossUnit.id;
          _dungeonBossBtScratch.enragedTriggered = false;
          _dungeonBossBtScratch.summonAvailable = true;
          _dungeonBossBtScratch.isEnraged = false;
          prevBossEnragedRef.current = false;
          bossRagePulseTimerRef.current = 0;
        }
        _dungeonBossBtScratch.hpRatio = activeBossUnit.hp / Math.max(1, activeBossUnit.maxHp);
        _dungeonBossBtScratch.frontlineCount = frontAlive;
        _dungeonBossBtScratch.midlineCount = midAlive;
        _dungeonBossBtScratch.backlineCount = backAlive;
        _dungeonBossBtScratch.frontlineHpRatio = frontMaxHpSum > 0 ? frontHpSum / frontMaxHpSum : 0;
        _dungeonBossBtScratch.hasShieldedFrontline = hasShieldFront;
        evaluateDungeonBossBehaviorInPlace(_dungeonBossBtScratch, _dungeonBossBtRng);

        // Wire takvinTacticalBehaviorTree boss enrage (< 35% HP) to boss_rage shockwave VFX
        if (_dungeonBossBtScratch.isEnraged) {
          if (!prevBossEnragedRef.current) {
            prevBossEnragedRef.current = true;
            bossRagePulseTimerRef.current = 1.9;
            spawnVfxBurst(
              particleVfxPoolRef.current,
              'boss_rage',
              activeBossUnit.x,
              activeBossUnit.y + 0.75,
              activeBossUnit.z,
              { intensity: 1.55, reducedMotion: prefersReducedMotionRef.current },
            );
            spawnShatterBurst(
              shatterDebrisPoolRef.current,
              'crystal_shield',
              activeBossUnit.x,
              activeBossUnit.y + 1.25,
              activeBossUnit.z,
              {
                intensity: 1.45,
                groundY: 0.04,
                reducedMotion: prefersReducedMotionRef.current,
              },
            );
            spawnShatterBurst(
              shatterDebrisPoolRef.current,
              'stone_masonry',
              activeBossUnit.x,
              activeBossUnit.y + 0.65,
              activeBossUnit.z,
              {
                intensity: 1.1,
                groundY: 0.04,
                reducedMotion: prefersReducedMotionRef.current,
                countOverride: 10,
              },
            );
          } else {
            bossRagePulseTimerRef.current -= simDt;
            if (bossRagePulseTimerRef.current <= 0) {
              bossRagePulseTimerRef.current = 2.1;
              spawnVfxBurst(
                particleVfxPoolRef.current,
                'boss_rage',
                activeBossUnit.x,
                activeBossUnit.y + 0.5,
                activeBossUnit.z,
                { intensity: 0.95, reducedMotion: prefersReducedMotionRef.current },
              );
            }
          }
        }
      } else if (_lastDungeonBossUnitId !== '') {
        _lastDungeonBossUnitId = '';
        prevBossEnragedRef.current = false;
        bossRagePulseTimerRef.current = 0;
      }

      stepDungeonCombatAiInPlace(units, simDt, {
        enemySlowMultiplier: enemySlowMult,
        minEnemyCadence: 0.35,
        bossBehavior: activeBossUnit ? _dungeonBossBtScratch : undefined,
        onAttack: dispatchCombatAttack,
      });

      // 3) Advance Projectiles (Arrows, Bullets, Magic Bolts) - zero allocation loop
      const projectiles = projectilesRef.current;
      for (let i = 0; i < projectiles.length; i += 1) {
        const p = projectiles[i];
        if (!p.active) continue;
        p.progress += simDt / p.duration;
        if (p.progress >= 1) {
          p.active = false;
          let target: CombatUnit | null = null;
          for (let uIdx = 0; uIdx < units.length; uIdx += 1) {
            if (units[uIdx].id === p.targetId) {
              target = units[uIdx];
              break;
            }
          }
          if (target && target.alive) {
            applyUnitDamage(
              target,
              p.damage,
              p.isCrit,
              p.color,
              p.kind === 'arrow' ? 'arrow' : p.kind === 'bullet' ? 'laser' : 'magic',
              p.fromHero,
            );
          }
        }
      }

      // 4) Check Room Clear / Boss Victory / Defeat conditions
      let playersAlive = 0;
      let enemiesAlive = 0;
      let enemiesTotalInRoom = 0;
      for (let i = 0; i < units.length; i += 1) {
        if (units[i].team === 'enemy') {
          enemiesTotalInRoom += 1;
          if (units[i].alive) enemiesAlive += 1;
        } else if (units[i].alive) {
          playersAlive += 1;
        }
      }

      if (!outcomeReportedRef.current && enemiesTotalInRoom > 0) {
        if (enemiesAlive === 0) {
          outcomeReportedRef.current = true;
          for (let i = 0; i < units.length; i += 1) {
            const u = units[i];
            if (u.alive && u.team === 'player' && u.kind === 'hero') {
              spawnVfxBurst(particleVfxPoolRef.current, 'heal_shield', u.x, u.y + 0.65, u.z, {
                intensity: 1.35,
                reducedMotion: prefersReducedMotionRef.current,
              });
            }
          }
          onRoomCombatCleared(currentRoom.id);
          if (currentRoom.type === 'boss') {
            onOutcomeResolved('VICTORY');
          }
        } else if (playersAlive === 0) {
          outcomeReportedRef.current = true;
          onOutcomeResolved('DEFEAT');
        }
      }
    }

    // 5) Sync Unit 3D Transforms + Camera-Facing Overhead HP Bars (every frame, zero React state)
    for (let i = 0; i < units.length; i += 1) {
      const u = units[i];
      const grp = unitGroupRefs.current[u.id];
      const vis = unitVisualRefs.current[u.id];
      const barGrp = hpBarGroupRefs.current[u.id];
      const barFill = hpBarFillRefs.current[u.id];

      if (grp) {
        if (!u.alive) {
          const fade = Math.max(0, 1 - u.deathTimer / 0.85);
          grp.visible = fade > 0.02;
          grp.position.set(u.x, u.y - (1 - fade) * 0.45, u.z);
          grp.rotation.set((1 - fade) * 1.25, u.facingYaw, 0);
          grp.scale.setScalar(Math.max(0.01, fade));
        } else {
          grp.visible = true;
          const strideBob = Math.abs(Math.sin(u.walkPhase)) * (u.kind === 'boss' ? 0.08 : 0.11);
          const lungeOffset = u.attackAnimTimer > 0 ? Math.sin((u.attackAnimTimer / 0.3) * Math.PI) * 0.38 : 0;
          const hitShakeX = u.hitFlashTimer > 0 ? Math.sin(state.clock.elapsedTime * 75) * 0.09 : 0;
          grp.position.set(
            u.x + Math.sin(u.facingYaw) * lungeOffset + hitShakeX,
            u.y + strideBob,
            u.z + Math.cos(u.facingYaw) * lungeOffset,
          );
          grp.rotation.set(0, u.facingYaw, 0);
          grp.scale.setScalar(1);
        }
      }

      if (vis && u.alive) {
        if ((u.kind === 'boss' || u.kind === 'guardian') && u.attackAnimTimer > 0) {
          // Find nearest living player target for Analytical Two-Bone IK strike aim (zero allocations)
          let tx = u.x + Math.sin(u.facingYaw) * 2.1;
          let ty = u.y + 1.05;
          let tz = u.z + Math.cos(u.facingYaw) * 2.1;
          let bestDistSq = Infinity;
          for (let j = 0; j < units.length; j += 1) {
            const cand = units[j];
            if (!cand.alive || cand.team !== 'player') continue;
            const dSq = (cand.x - u.x) * (cand.x - u.x) + (cand.z - u.z) * (cand.z - u.z);
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              tx = cand.x;
              ty = cand.y + 1.0;
              tz = cand.z;
            }
          }
          const strikeSin = Math.sin((u.attackAnimTimer / 0.3) * Math.PI);
          const rootY = u.y + (u.kind === 'boss' ? 1.85 : 1.15);
          solveTwoBoneIkInPlace(
            u.x,
            rootY,
            u.z,
            tx,
            ty + (1 - strikeSin) * 0.65,
            tz,
            u.kind === 'boss' ? 1.45 : 0.85,
            u.kind === 'boss' ? 1.35 : 0.75,
            u.x,
            rootY + 1.5,
            u.z,
            _dungeonIkOut,
          );
          vis.rotation.x = Math.min(0.42, (_dungeonIkOut.upperAngle * 0.45 + 0.1) * strikeSin);
          vis.rotation.z = (_dungeonIkOut.lowerAngle - 1.57) * 0.08 * strikeSin;
        } else {
          const swingLean = u.attackAnimTimer > 0 ? Math.sin((u.attackAnimTimer / 0.3) * Math.PI) * 0.28 : 0;
          vis.rotation.x = swingLean;
          vis.rotation.z = 0;
        }
      }

      if (barGrp) {
        barGrp.visible = u.alive;
        if (u.alive) {
          barGrp.position.set(0, u.barHeight, 0);
          barGrp.quaternion.copy(camera.quaternion);
        }
      }

      if (barFill && u.alive) {
        const ratio = THREE.MathUtils.clamp(u.hp / Math.max(1, u.maxHp), 0.001, 1);
        barFill.scale.x = ratio;
        barFill.position.x = -(1 - ratio) * (u.barWidth * 0.5);
        if (u.team === 'player') {
          const mat = barFill.material as THREE.MeshBasicMaterial;
          if (mat && mat.color) {
            mat.color.copy(
              ratio <= 0.3
                ? _hpColorCritical
                : ratio <= 0.6
                  ? _hpColorWarn
                  : _hpColorHealthy,
            );
          }
        }
      }
    }

    // 6) Sync 3D Projectile Meshes
    const projectiles = projectilesRef.current;
    for (let i = 0; i < MAX_PROJECTILES; i += 1) {
      const p = projectiles[i];
      const meshGrp = projectileMeshRefs.current[i];
      if (!meshGrp) continue;
      if (!p.active) {
        meshGrp.visible = false;
        continue;
      }
      meshGrp.visible = true;
      const t0 = THREE.MathUtils.clamp(p.progress, 0, 1);
      const t1 = Math.min(1, t0 + 0.04);
      const cx = THREE.MathUtils.lerp(p.startX, p.endX, t0);
      const cz = THREE.MathUtils.lerp(p.startZ, p.endZ, t0);
      const cy = THREE.MathUtils.lerp(p.startY, p.endY, t0) + Math.sin(t0 * Math.PI) * p.arcHeight;

      const nx = THREE.MathUtils.lerp(p.startX, p.endX, t1);
      const nz = THREE.MathUtils.lerp(p.startZ, p.endZ, t1);
      const ny = THREE.MathUtils.lerp(p.startY, p.endY, t1) + Math.sin(t1 * Math.PI) * p.arcHeight;

      meshGrp.position.set(cx, cy, cz);
      _dirVec.set(nx - cx, ny - cy, nz - cz);
      if (_dirVec.lengthSq() > 0.00001) {
        _dirVec.normalize();
        _lookQuat.setFromUnitVectors(_upAxis, _dirVec);
        meshGrp.quaternion.copy(_lookQuat);
      }

      const scaleZ = p.kind === 'bullet' ? 1.45 : p.kind === 'arrow' ? 1.15 : 0.95;
      const scaleXY = p.kind === 'magic' || p.kind === 'enemy_bolt' ? 2.1 : 1.0;
      meshGrp.scale.set(scaleXY, scaleZ, scaleXY);

      const mat = projectileHeadMatRefs.current[i];
      if (mat) {
        mat.color.set(p.color);
      }
    }

    // 7) Combat VFX particle stepping & GPU sync handled by CombatVfxInstancedLayer3D (<= 2 InstancedMeshes, Zero-Allocation)

    // 8) Project Floating Damage Numbers to 2D Screen DOM Pool (zero React re-renders!)
    const dmgPool = damagePoolRef.current;
    for (let i = 0; i < MAX_FLOATING_NUMBERS; i += 1) {
      const entry = dmgPool[i];
      const domEl = damageDomRefs.current[i];
      if (!domEl) continue;
      if (!entry.active) {
        domEl.style.opacity = '0';
        continue;
      }
      entry.age += dt;
      if (entry.age >= entry.duration) {
        entry.active = false;
        domEl.style.opacity = '0';
        continue;
      }
      const frac = entry.age / entry.duration;
      _projVec.set(entry.worldX, entry.worldY + frac * 1.45, entry.worldZ);
      _projVec.project(camera);
      if (_projVec.z > 1) {
        domEl.style.opacity = '0';
        continue;
      }
      const screenX = (_projVec.x * 0.5 + 0.5) * size.width;
      const screenY = (-_projVec.y * 0.5 + 0.5) * size.height;
      const alpha = frac < 0.15 ? frac / 0.15 : Math.max(0, 1 - (frac - 0.15) / 0.85);
      const sc = entry.isCrit ? 1.18 - frac * 0.15 : 0.96 - frac * 0.08;
      domEl.textContent = entry.text;
      domEl.style.color = entry.color;
      domEl.style.fontSize = entry.isCrit ? '18px' : '14px';
      domEl.style.opacity = alpha.toFixed(3);
      domEl.style.transform = `translate3d(${screenX.toFixed(1)}px, ${screenY.toFixed(1)}px, 0) translate(-50%, -50%) scale(${sc.toFixed(2)})`;
    }

    // 9) Throttled HUD snapshot update (every ~180ms)
    const now = performance.now();
    if (now - lastHudSyncAtRef.current > 180) {
      lastHudSyncAtRef.current = now;
      let bossHp = 0;
      let bossMaxHp = 1;
      let heroesAlive = 0;
      let heroesTotal = 0;
      let soldiersAlive = 0;
      let soldiersTotal = 0;
      let enemiesAlive = 0;
      let enemiesTotal = 0;
      let allyHp = 0;
      let allyMaxHp = 0;
      const heroStatuses: HeroHudStatus[] = [];

      for (let i = 0; i < units.length; i += 1) {
        const u = units[i];
        if (u.kind === 'boss') {
          bossHp = u.hp;
          bossMaxHp = u.maxHp;
          enemiesTotal += 1;
          if (u.alive) enemiesAlive += 1;
        } else if (u.kind === 'hero') {
          heroesTotal += 1;
          allyHp += Math.max(0, u.hp);
          allyMaxHp += Math.max(1, u.maxHp);
          if (u.alive) heroesAlive += 1;
          heroStatuses.push({
            id: u.id,
            name: u.name,
            hp: Math.max(0, Math.round(u.hp)),
            maxHp: Math.max(1, Math.round(u.maxHp)),
            alive: u.alive && u.hp > 0,
          });
        } else if (u.kind === 'soldier') {
          soldiersTotal += 1;
          allyHp += Math.max(0, u.hp);
          allyMaxHp += Math.max(1, u.maxHp);
          if (u.alive) soldiersAlive += 1;
        } else {
          enemiesTotal += 1;
          if (u.alive) enemiesAlive += 1;
        }
      }

      onHudSync({
        outcome,
        bossHp,
        bossMaxHp,
        allyHp: Math.round(allyHp),
        allyMaxHp: Math.max(1, Math.round(allyMaxHp)),
        heroesAlive,
        heroesTotal,
        soldiersAlive,
        soldiersTotal,
        enemiesAlive,
        enemiesTotal,
        elapsedSec: Math.floor(elapsedBattleSecRef.current),
        heroStatuses,
      });
    }
  });

  return (
    <>
      <DungeonEnvironmentRig isFiery={dungeon.portalTheme === 'fiery'} />
      <DungeonHallArchitecture
        dungeon={dungeon}
        dungeonMap={dungeonMap}
        wfcLayout={wfcLayout}
        currentRoom={currentRoom}
        adjacentHiddenSecretDir={adjacentHiddenSecretDir}
        hasRestedHere={hasRestedHere}
        outcome={outcome}
        chestOpened={chestOpened}
        trapsDisarmed={trapsDisarmed}
        onMoveToRoom={onMoveToRoom}
        onRevealSecretWall={onRevealSecretWall}
        onRestAtBrazier={onRestAtBrazier}
        onInteractChest={onInteractChest}
        onDisarmTraps={onDisarmTraps}
        onChallengeBoss={onChallengeBoss}
        isSoftwareGl={isSoftwareGl}
        shadowsEnabled={shadowsEnabled}
        shadowMapSize={shadowMapSize}
        isLowQuality={graphicsQuality === 'low'}
        prefersReducedMotion={prefersReducedMotionRef.current}
      />

      {/* Clean, Subtle Flat Ground-Level Arena Center Aura Ring (no wireframe, no vertical cage) */}
      <mesh
        ref={arenaAuraMeshRef}
        geometry={arenaAuraGeometry}
        material={arenaAuraMaterial}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, arenaAuraDescriptor.heightY, -1.5]}
      />

      {/* 3D Dao Manifestation Combat VFX & Physical Law Field (ground-aligned) */}
      <group ref={daoVfxMountRef} position={[0, 0.01, -1.5]} />

      {/* Clickable 3D Creature Figures for Tactical Inspection inside active combat/boss/secret_boss rooms */}
      {roomHasActiveCombat &&
        !currentRoom.cleared &&
        currentRoom.creatures.length > 0 && (
          <DungeonRoomCreatureFigures
            creatures={currentRoom.creatures}
            inspectedCreatureId={inspectedCreatureId}
            scannedCreatureIds={scannedCreatureIds}
            onSelectCreature={onSelectCreature}
            isSoftwareGl={isSoftwareGl}
          />
        )}

      {/* All Live Combat Units (Heroes with RaceAvatar3D + Soldiers + Guardians + Boss) */}
      {initialUnits.map((unit) => {
        const barFillColor =
          unit.kind === 'hero'
            ? '#38bdf8'
            : unit.kind === 'soldier'
              ? '#22c55e'
              : unit.kind === 'boss'
                ? '#ef4444'
                : '#f43f5e';
        const activity: AvatarActivityMode =
          outcome === 'FIGHTING' && roomHasActiveCombat ? 'sword_training' : 'idle';

        return (
          <group
            key={`${currentRoom.id}_${unit.id}`}
            ref={(el) => {
              unitGroupRefs.current[unit.id] = el;
            }}
            position={[unit.x, unit.y, unit.z]}
            rotation={[0, unit.facingYaw, 0]}
            onClick={
              unit.kind === 'boss'
                ? (e) => {
                    e.stopPropagation();
                    onChallengeBoss();
                  }
                : undefined
            }
          >
            <group
              ref={(el) => {
                unitVisualRefs.current[unit.id] = el;
              }}
            >
              {unit.kind === 'hero' && unit.hero && (
                <RaceAvatar3D
                  race={resolveInheritedUnitRaceId(unit.hero.raceId ?? unit.hero.race, planetRace)}
                  isHero
                  scale={0.74}
                  primaryColor={unit.primaryColor}
                  accentColor={unit.accentColor}
                  rarityColor="#fbbf24"
                  heroClassKey={unit.heroClassKey}
                  visualProfile={unit.visualProfile}
                  activityMode={activity}
                  phaseOffset={unit.walkPhase}
                />
              )}

              {unit.kind === 'soldier' && (
                <SoldierUnitMesh
                  weaponRole={unit.weaponRole}
                  primaryColor={unit.primaryColor}
                  accentColor={unit.accentColor}
                  visualProfile={unit.visualProfile}
                  isMercenary={unit.isMercenary}
                />
              )}

              {(unit.kind === 'guardian' || unit.kind === 'boss') && unit.modelUrl && (
                <DungeonMonsterVisual
                  modelUrl={unit.modelUrl}
                  isBoss={unit.kind === 'boss'}
                  accentColor={unit.accentColor}
                  isSoftwareGl={isSoftwareGl}
                />
              )}
            </group>

            {/* Camera-facing 3D Billboard Overhead HP Bar (Heroes, Soldiers, Guardians, Boss) */}
            <group
              ref={(el) => {
                hpBarGroupRefs.current[unit.id] = el;
              }}
              position={[0, unit.barHeight, 0]}
            >
              {/* Dark border frame (thicker & brighter for allies so HP is unmistakable) */}
              <mesh position={[0, 0, -0.01]}>
                <planeGeometry
                  args={[
                    unit.barWidth + (unit.team === 'player' ? 0.14 : 0.08),
                    unit.kind === 'boss' ? 0.24 : unit.kind === 'hero' ? 0.22 : unit.team === 'player' ? 0.18 : 0.14,
                  ]}
                />
                <meshBasicMaterial
                  color={unit.team === 'player' ? '#040812' : '#090d16'}
                  transparent
                  opacity={unit.team === 'player' ? 0.94 : 0.86}
                  depthTest={false}
                />
              </mesh>
              {/* Live HP fill */}
              <mesh
                ref={(el) => {
                  hpBarFillRefs.current[unit.id] = el;
                }}
                position={[0, 0, 0.01]}
              >
                <planeGeometry
                  args={[
                    unit.barWidth,
                    unit.kind === 'boss' ? 0.16 : unit.kind === 'hero' ? 0.15 : unit.team === 'player' ? 0.12 : 0.09,
                  ]}
                />
                <meshBasicMaterial color={barFillColor} depthTest={false} />
              </mesh>
            </group>
          </group>
        );
      })}

      {/* Pooled 3D Projectiles (Arrows, Bullets/Lasers, Magic Bolts) */}
      {Array.from({ length: MAX_PROJECTILES }).map((_, idx) => (
        <group
          key={`proj_${idx}`}
          ref={(el) => {
            projectileMeshRefs.current[idx] = el;
          }}
          visible={false}
        >
          {/* Shaft / Energy Core */}
          <mesh>
            <cylinderGeometry args={[0.04, 0.03, 0.78, 6]} />
            <meshBasicMaterial
              ref={(el) => {
                projectileHeadMatRefs.current[idx] = el;
              }}
              color="#fde047"
            />
          </mesh>
          {/* Glowing tip */}
          <mesh position={[0, 0.42, 0]}>
            <coneGeometry args={[0.08, 0.2, 6]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
        </group>
      ))}

      {/* Wave 4 Combat VFX InstancedMesh Layer (2 draw calls total, Zero-Allocation, ACESFilmic-tuned) */}
      <CombatVfxInstancedLayer3D
        poolRef={particleVfxPoolRef}
        graphicsQuality={graphicsQuality}
        thermalPresetId={thermalPresetId}
      />

      {/* Mesh Shatter & Debris InstancedMesh Layer (1 draw call, Zero-Allocation, flatShading) */}
      <MeshShatterDebrisLayer3D
        poolRef={shatterDebrisPoolRef}
        graphicsQuality={graphicsQuality}
        thermalPresetId={thermalPresetId}
      />

      <OrbitControls
        ref={controlsRef}
        enableDamping={!isSoftwareGl}
        dampingFactor={0.07}
        enableRotate
        enableZoom
        enablePan
        screenSpacePanning={false}
        rotateSpeed={0.85}
        panSpeed={0.85}
        zoomSpeed={0.95}
        minDistance={orbitConstraints.minDistance}
        maxDistance={orbitConstraints.maxDistance}
        maxPolarAngle={orbitConstraints.maxPolarAngle}
        minPolarAngle={orbitConstraints.minPolarAngle}
        touches={{
          ONE: THREE.TOUCH.ROTATE,
          TWO: THREE.TOUCH.DOLLY_PAN,
        }}
        onStart={() => {
          userInteractingRef.current = true;
          cameraSwoopTimerRef.current = 0;
        }}
      />
    </>
  );
};

export const DungeonInterior3D: React.FC<DungeonInterior3DProps> = ({
  dungeon,
  seedSkin,
  planetRace,
  heroes,
  deployment,
  availableSoldiers,
  isCleared,
  graphicsQuality = 'medium',
  thermalPresetId,
  activeCombatDaoLaw = null,
  hasHotelRumor = false,
  playerPower,
  onRoomReward,
  onClaimDungeonLoot,
  onCasualtiesResolved,
  onOpenBarracks,
  onVictory,
  onReturnToPlanet,
}) => {
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const [activeThermalPresetId, setActiveThermalPresetId] = useState<ThermalPresetId>(
    () => resolveInitialThermalProfile(thermalPresetId).presetId,
  );
  useEffect(() => {
    if (isThermalPresetId(thermalPresetId)) {
      setActiveThermalPresetId(thermalPresetId);
    }
  }, [thermalPresetId]);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleThermalChange = (event: Event) => {
      const customEvent = event as CustomEvent<ThermalPresetId | undefined>;
      const detail = customEvent?.detail;
      setActiveThermalPresetId(
        isThermalPresetId(detail)
          ? detail
          : resolveInitialThermalProfile(thermalPresetId).presetId,
      );
    };
    window.addEventListener(THERMAL_PROFILE_CHANGE_EVENT, handleThermalChange);
    return () => {
      window.removeEventListener(THERMAL_PROFILE_CHANGE_EVENT, handleThermalChange);
    };
  }, [thermalPresetId]);

  const graphicsProfile = useMemo(
    () => getGraphicsProfile(graphicsQuality),
    [graphicsQuality],
  );
  const effectiveShadows = !isSoftwareGl && graphicsProfile.shadows;
  const effectiveAntialias = !isSoftwareGl && graphicsProfile.antialias;
  const effectiveDpr: number | [number, number] = isSoftwareGl ? 1 : graphicsProfile.dpr;

  const [battleNonce, setBattleNonce] = useState(0);
  const [outcome, setOutcome] = useState<BattleOutcome>('FIGHTING');
  const [isPaused, setIsPaused] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 2>(1);
  const [isMuted, setIsMuted] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('tactical');
  const [presetNonce, setPresetNonce] = useState(0);
  const [chestOpened, setChestOpened] = useState(false);
  const [trapsDisarmed, setTrapsDisarmed] = useState(false);
  const [bossChallenged, setBossChallenged] = useState(false);
  const [victoryRewards, setVictoryRewards] = useState<{
    chest: DungeonChestOutcome;
    daoEnergy: number;
    heroXp: number;
  } | null>(null);
  const [casualtyReport, setCasualtyReport] = useState<{
    lost: number;
    remaining: number;
    summaryFa: string;
  } | null>(null);
  const casualtyReportedRef = useRef(false);

  // Deterministic Bitmask WFC Dungeon Layout & synchronized Multi-Room Minimap
  const [wfcLayout, setWfcLayout] = useState<DungeonWfcLayoutResult>(() =>
    generateDungeonWfcLayout(`${dungeon.id}_0`, dungeon.recommendedLevel),
  );
  const [dungeonMap, setDungeonMap] = useState<MultiRoomDungeonMap>(() =>
    buildMultiRoomDungeonMapFromWfc(wfcLayout, { hasHotelRumor }),
  );
  const [restedRoomIds, setRestedRoomIds] = useState<Record<string, boolean>>({});
  const [roomToastFa, setRoomToastFa] = useState<string | null>(null);
  const [inspectedCreature, setInspectedCreature] = useState<DungeonCreatureProfile | null>(null);
  const [scannedCreatureIds, setScannedCreatureIds] = useState<Record<string, boolean>>({});
  const [activeLootBanner, setActiveLootBanner] = useState<{
    loot: DungeonLootReward;
    headlineFa: string;
    tacticalBonusApplied?: boolean;
  } | null>(null);
  const [collectedLootBag, setCollectedLootBag] = useState<CollectedDungeonLootBagItem[]>([]);
  const [activeSecretLootDrop, setActiveSecretLootDrop] = useState<{
    drop: SecretBossDropResult;
    headlineFa: string;
    tacticalBonusApplied?: boolean;
  } | null>(null);
  const [combatHintFa, setCombatHintFa] = useState<string | null>(null);
  const [isMinimapOpen, setIsMinimapOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true,
  );
  const lootedCombatRoomIdsRef = useRef<Set<string>>(new Set());
  const scannedCreatureIdsRef = useRef<Record<string, boolean>>(scannedCreatureIds);
  scannedCreatureIdsRef.current = scannedCreatureIds;

  // Regenerate dungeon map when dungeon or run retry nonce changes
  const mapInitKeyRef = useRef(`${dungeon.id}_${dungeon.recommendedLevel}_0`);
  useEffect(() => {
    const nextKey = `${dungeon.id}_${dungeon.recommendedLevel}_${battleNonce}`;
    if (mapInitKeyRef.current === nextKey) return;
    mapInitKeyRef.current = nextKey;
    lootedCombatRoomIdsRef.current.clear();
    const nextLayout = generateDungeonWfcLayout(
      `${dungeon.id}_${battleNonce}`,
      dungeon.recommendedLevel,
    );
    setWfcLayout(nextLayout);
    setDungeonMap(buildMultiRoomDungeonMapFromWfc(nextLayout, { hasHotelRumor }));
    setRestedRoomIds({});
    setInspectedCreature(null);
    setScannedCreatureIds({});
    setActiveLootBanner(null);
    setCollectedLootBag([]);
    setActiveSecretLootDrop(null);
    setCombatHintFa(null);
    setRoomToastFa(null);
  }, [dungeon.id, dungeon.recommendedLevel, battleNonce, hasHotelRumor]);

  // If hotel rumor becomes active during a run, reveal the secret boss room automatically
  useEffect(() => {
    if (!hasHotelRumor) return;
    setDungeonMap((prev) => revealSecretDungeonRoom(prev));
  }, [hasHotelRumor]);

  // Auto-dismiss transient Persian room feedback toast
  useEffect(() => {
    if (!roomToastFa) return;
    const timer = window.setTimeout(() => {
      setRoomToastFa(null);
    }, 3600);
    return () => window.clearTimeout(timer);
  }, [roomToastFa]);

  const currentRoom: DungeonRoomNode =
    dungeonMap.rooms[dungeonMap.currentRoomId] ??
    dungeonMap.rooms[dungeonMap.entranceRoomId] ??
    Object.values(dungeonMap.rooms)[0];

  const adjacentHiddenSecretDir = useMemo(
    () => findAdjacentHiddenSecretDirection(dungeonMap, currentRoom),
    [dungeonMap, currentRoom],
  );

  const hasRestedHere = Boolean(currentRoom && restedRoomIds[currentRoom.id]);
  const roomHasActiveCombat = isCombatEncounterRoom(currentRoom);

  // Build room-specific units cleanly on room entry / dungeon retry
  const dungeonMapRef = useRef(dungeonMap);
  dungeonMapRef.current = dungeonMap;

  const initialUnits = useMemo(() => {
    const entryRoom = dungeonMapRef.current.rooms[dungeonMapRef.current.currentRoomId];
    return buildInitialUnits(
      dungeon,
      seedSkin,
      planetRace,
      heroes,
      deployment,
      availableSoldiers,
      entryRoom,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dungeon.id, battleNonce, currentRoom.id]);

  const unitsRef = useRef<CombatUnit[]>(initialUnits);
  useEffect(() => {
    unitsRef.current = initialUnits;
  }, [initialUnits]);

  const damageDomRefs = useRef<Array<HTMLDivElement | null>>([]);
  const victoryRewardAppliedRef = useRef(false);

  const buildAllyHudStats = useCallback((units: CombatUnit[]) => {
    let allyHp = 0;
    let allyMaxHp = 0;
    const heroStatuses: HeroHudStatus[] = [];
    for (let i = 0; i < units.length; i += 1) {
      const u = units[i];
      if (u.kind === 'hero' || u.kind === 'soldier') {
        allyHp += Math.max(0, u.hp);
        allyMaxHp += Math.max(1, u.maxHp);
      }
      if (u.kind === 'hero') {
        heroStatuses.push({
          id: u.id,
          name: u.name,
          hp: Math.max(0, Math.round(u.hp)),
          maxHp: Math.max(1, Math.round(u.maxHp)),
          alive: u.alive && u.hp > 0,
        });
      }
    }
    return {
      allyHp: Math.round(allyHp),
      allyMaxHp: Math.max(1, Math.round(allyMaxHp)),
      heroStatuses,
    };
  }, []);

  const [hud, setHud] = useState<HudSnapshot>(() => {
    const boss = initialUnits.find((u) => u.kind === 'boss');
    const heroesTotal = initialUnits.filter((u) => u.kind === 'hero').length;
    const soldiersTotal = initialUnits.filter((u) => u.kind === 'soldier').length;
    const enemiesTotal = initialUnits.filter((u) => u.team === 'enemy').length;
    const allyStats = buildAllyHudStats(initialUnits);
    return {
      outcome: 'FIGHTING',
      bossHp: boss?.hp ?? 1,
      bossMaxHp: boss?.maxHp ?? 1,
      allyHp: allyStats.allyHp,
      allyMaxHp: allyStats.allyMaxHp,
      heroesAlive: heroesTotal,
      heroesTotal,
      soldiersAlive: soldiersTotal,
      soldiersTotal,
      enemiesAlive: enemiesTotal,
      enemiesTotal,
      elapsedSec: 0,
      heroStatuses: allyStats.heroStatuses,
    };
  });

  // Track severe team HP drop for crisp red warning flash in the ally HUD
  const prevAllyHpRef = useRef<number>(hud.allyHp);
  const [allyDamageFlash, setAllyDamageFlash] = useState(false);
  useEffect(() => {
    const prev = prevAllyHpRef.current;
    prevAllyHpRef.current = hud.allyHp;
    const drop = prev - hud.allyHp;
    if (drop > 0 && drop >= Math.max(20, hud.allyMaxHp * 0.08)) {
      setAllyDamageFlash(true);
      const t = window.setTimeout(() => setAllyDamageFlash(false), 380);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [hud.allyHp, hud.allyMaxHp]);

  // Sync HUD counters immediately on room entry
  useEffect(() => {
    const boss = initialUnits.find((u) => u.kind === 'boss');
    const heroesTotal = initialUnits.filter((u) => u.kind === 'hero').length;
    const soldiersTotal = initialUnits.filter((u) => u.kind === 'soldier').length;
    const enemiesTotal = initialUnits.filter((u) => u.team === 'enemy').length;
    const allyStats = buildAllyHudStats(initialUnits);
    prevAllyHpRef.current = allyStats.allyHp;
    setHud((prev) => ({
      ...prev,
      bossHp: boss?.hp ?? 0,
      bossMaxHp: boss?.maxHp ?? 1,
      allyHp: allyStats.allyHp,
      allyMaxHp: allyStats.allyMaxHp,
      heroesAlive: heroesTotal,
      heroesTotal,
      soldiersAlive: soldiersTotal,
      soldiersTotal,
      enemiesAlive: enemiesTotal,
      enemiesTotal,
      heroStatuses: allyStats.heroStatuses,
    }));
  }, [buildAllyHudStats, initialUnits]);

  const handleMoveToRoom = useCallback(
    (targetRoomId: string) => {
      if (outcome !== 'FIGHTING') return;
      setDungeonMap((prev) => {
        const next = movePlayerToDungeonRoom(prev, targetRoomId);
        if (next.currentRoomId !== prev.currentRoomId && !isMuted) {
          playBattleHitSfx('warrior', false);
        }
        return next;
      });
      setInspectedCreature(null);
      setCombatHintFa(null);
      setBossChallenged(false);
    },
    [isMuted, outcome],
  );

  const handleSelectCreature3D = useCallback((creature: DungeonCreatureProfile) => {
    setInspectedCreature(creature);
  }, []);

  const handleMarkCreatureScanned = useCallback(
    (creatureId: string) => {
      if (!creatureId) return;
      setScannedCreatureIds((prev) => {
        if (prev[creatureId]) return prev;
        return { ...prev, [creatureId]: true };
      });
      if (!isMuted) {
        playLevelUpSfx();
      }
    },
    [isMuted],
  );

  const handleRevealSecretWall = useCallback(() => {
    if (!adjacentHiddenSecretDir) return;
    setDungeonMap((prev) => revealSecretDungeonRoom(prev));
    if (!isMuted) {
      playLevelUpSfx();
    }
    const dirName = DOOR_DIRECTION_LABEL_FA[adjacentHiddenSecretDir];
    setRoomToastFa(`دیوار مشکوک سمت ${dirName} شکافت! دروازه باس مخفی آشکار شد.`);
  }, [adjacentHiddenSecretDir, isMuted]);

  const collectClearedCombatRoomLoot = useCallback(
    (
      targetRoom: DungeonRoomNode,
      options?: { tacticalBonusApplied?: boolean; scannedTarget?: boolean },
    ) => {
      if (
        targetRoom.type !== 'combat' &&
        targetRoom.type !== 'boss' &&
        targetRoom.type !== 'secret_boss'
      ) {
        return;
      }
      if (lootedCombatRoomIdsRef.current.has(targetRoom.id)) {
        return;
      }
      lootedCombatRoomIdsRef.current.add(targetRoom.id);

      const roomType: DungeonRoomLootType = targetRoom.type;
      const scannedTarget =
        options?.scannedTarget ??
        targetRoom.creatures.some((c) => Boolean(scannedCreatureIdsRef.current[c.id]));
      const seed = computeDungeonRoomLootSeed(
        dungeonMapRef.current.seedKey,
        targetRoom.id,
        battleNonce,
      );

      const secretDrop = rollDungeonRoomLoot({
        dungeonLevel: dungeon.recommendedLevel,
        roomType,
        seed,
        rumorRevealed: hasHotelRumor,
        scannedTarget,
      });

      setCollectedLootBag((prevBag) => mergeLootIntoBag(prevBag, secretDrop.items));
      setActiveLootBanner(null);
      setActiveSecretLootDrop({
        drop: secretDrop,
        headlineFa:
          roomType === 'secret_boss'
            ? '👑 پیروزی بر باس مخفی!'
            : roomType === 'boss'
              ? '🔥 فرمانروای سیاه‌چال شکست خورد!'
              : `⚔️ ${targetRoom.titleFa} پاک‌سازی شد!`,
        tacticalBonusApplied: options?.tacticalBonusApplied ?? scannedTarget,
      });
      setRoomToastFa(secretDrop.summaryFa);

      const energy = roomType === 'secret_boss' ? 25 : undefined;
      const forwardedReward: DungeonLootReward = {
        gold: secretDrop.goldGained,
        manaStones: secretDrop.manaStonesGained,
        droppedItems: secretDrop.items.map((item) => ({
          itemId: item.itemId,
          nameFa: item.nameFa,
          category: item.kind,
          rarity: item.rarity,
          quantity: item.quantity,
        })),
        isBossLoot: roomType === 'boss' || roomType === 'secret_boss',
        isSecretBossLoot: roomType === 'secret_boss',
        summaryFa: secretDrop.summaryFa,
      };

      if (onClaimDungeonLoot) {
        onClaimDungeonLoot(forwardedReward);
        if (energy) {
          onRoomReward?.({ energy, messageFa: secretDrop.summaryFa });
        }
      } else {
        onRoomReward?.({
          gold: secretDrop.goldGained,
          ...(energy ? { energy } : {}),
          messageFa: secretDrop.summaryFa,
        });
      }
    },
    [battleNonce, dungeon.recommendedLevel, hasHotelRumor, onClaimDungeonLoot, onRoomReward],
  );

  const handleRoomCombatCleared = useCallback(
    (roomId: string) => {
      const targetRoom = dungeonMapRef.current.rooms[roomId];
      if (!targetRoom || targetRoom.cleared) return;

      setDungeonMap((prev) => {
        const room = prev.rooms[roomId];
        if (!room || room.cleared) return prev;
        return {
          ...prev,
          rooms: {
            ...prev.rooms,
            [roomId]: {
              ...room,
              cleared: true,
            },
          },
        };
      });

      setInspectedCreature((prev) =>
        prev && targetRoom.creatures.some((c) => c.id === prev.id) ? null : prev,
      );

      if (
        targetRoom.type === 'combat' ||
        targetRoom.type === 'boss' ||
        targetRoom.type === 'secret_boss'
      ) {
        if (!isMuted) {
          playLevelUpSfx();
        }
        setCombatHintFa(null);
        collectClearedCombatRoomLoot(targetRoom);
      }
    },
    [collectClearedCombatRoomLoot, isMuted],
  );

  const reportRunCasualties = useCallback(
    (result: 'VICTORY' | 'DEFEAT' | 'RETREAT') => {
      if (casualtyReportedRef.current) return null;
      casualtyReportedRef.current = true;
      const units = unitsRef.current;
      let visualSoldiersTotal = 0;
      let visualSoldiersLost = 0;
      const deployedHeroIds: string[] = [];
      const fallenHeroIds: string[] = [];

      for (let i = 0; i < units.length; i += 1) {
        const u = units[i];
        if (u.team !== 'player') continue;
        if (u.kind === 'soldier' && !u.isMercenary) {
          visualSoldiersTotal += 1;
          if (!u.alive || u.hp <= 0) visualSoldiersLost += 1;
        } else if (u.kind === 'hero' && u.hero) {
          deployedHeroIds.push(u.hero.id);
          if (!u.alive || u.hp <= 0) fallenHeroIds.push(u.hero.id);
        }
      }

      const deployedFromPrep =
        deployment?.mode === 'hero_army' && typeof deployment.armySoldiersSent === 'number'
          ? Math.max(0, Math.round(deployment.armySoldiersSent))
          : visualSoldiersTotal;
      const scaledLost =
        visualSoldiersTotal > 0 && deployedFromPrep > visualSoldiersTotal
          ? Math.round((visualSoldiersLost / visualSoldiersTotal) * deployedFromPrep)
          : Math.min(deployedFromPrep, visualSoldiersLost);

      const resolved = onCasualtiesResolved?.({
        soldiersDeployed: deployedFromPrep,
        soldiersLost: scaledLost,
        deployedHeroIds,
        fallenHeroIds,
        outcome: result,
      });

      const remaining =
        resolved && Number.isFinite(resolved.remainingTotalSoldiers)
          ? Math.max(0, Math.round(resolved.remainingTotalSoldiers))
          : Math.max(0, availableSoldiers - scaledLost);
      const summaryFa =
        resolved?.summaryFa ??
        buildDungeonCasualtySummaryFa({
          soldiersLostApplied: scaledLost,
          remainingTotalSoldiers: remaining,
          fallenHeroesCount: fallenHeroIds.length,
        });

      const report = { lost: scaledLost, remaining, summaryFa };
      setCasualtyReport(report);
      return report;
    },
    [availableSoldiers, deployment, onCasualtiesResolved],
  );

  const handleReturnToPlanetSafe = useCallback(() => {
    reportRunCasualties(outcome === 'VICTORY' ? 'VICTORY' : outcome === 'DEFEAT' ? 'DEFEAT' : 'RETREAT');
    onReturnToPlanet();
  }, [onReturnToPlanet, outcome, reportRunCasualties]);

  const handleOpenBarracksFromOutcome = useCallback(() => {
    reportRunCasualties(outcome === 'VICTORY' ? 'VICTORY' : outcome === 'DEFEAT' ? 'DEFEAT' : 'RETREAT');
    if (onOpenBarracks) {
      onOpenBarracks();
    } else {
      onReturnToPlanet();
    }
  }, [onOpenBarracks, onReturnToPlanet, outcome, reportRunCasualties]);

  const handleOutcomeResolved = useCallback(
    (result: 'VICTORY' | 'DEFEAT') => {
      setOutcome(result);
      reportRunCasualties(result);
      if (result === 'VICTORY' && !victoryRewardAppliedRef.current) {
        victoryRewardAppliedRef.current = true;
        setChestOpened(true);
        if (!isMuted) {
          playLevelUpSfx();
        }
        const chest = rollDungeonTreasureChest(dungeon, isCleared);
        const daoEnergy = dungeon.rewards.daoEnergy ?? 65;
        const heroXp = Math.round(
          HERO_BATTLE_XP_GAIN * 1.5 * (deployment?.xpMultiplier ?? 1),
        );
        setVictoryRewards({ chest, daoEnergy, heroXp });

        const deployedHeroIds = initialUnits
          .filter((u) => u.kind === 'hero' && u.hero)
          .map((u) => u.hero!.id);

        void Promise.resolve(onVictory(dungeon, deployedHeroIds, chest, deployment)).catch(
          () => {},
        );
      }
    },
    [deployment, dungeon, initialUnits, isCleared, isMuted, onVictory, reportRunCasualties],
  );

  // Interactive 3D & HUD Action: Disarm Floor Traps
  const handleDisarmTraps = useCallback(() => {
    if (currentRoom.type === 'trap') {
      if (currentRoom.trapDisarmed) return;
      setDungeonMap((prev) => {
        const target = prev.rooms[currentRoom.id];
        if (!target || target.trapDisarmed) return prev;
        return {
          ...prev,
          rooms: {
            ...prev.rooms,
            [currentRoom.id]: {
              ...target,
              trapDisarmed: true,
              cleared: true,
            },
          },
        };
      });
      if (!isMuted) {
        playLaserShotSfx(true);
      }
      setRoomToastFa('تله‌های کف اتاق خنثی شدند و مسیر کاملاً امن شد.');
      return;
    }

    if (trapsDisarmed) return;
    setTrapsDisarmed(true);
    if (!isMuted) {
      playLaserShotSfx(true);
    }
    const units = unitsRef.current;
    for (let i = 0; i < units.length; i += 1) {
      const u = units[i];
      if (u.alive && u.team === 'enemy') {
        const trapShock = Math.max(12, Math.round(u.maxHp * 0.14));
        u.hp = Math.max(1, u.hp - trapShock);
        u.hitFlashTimer = 0.22;
      }
    }
  }, [currentRoom.id, currentRoom.trapDisarmed, currentRoom.type, isMuted, trapsDisarmed]);

  // Interactive 3D & HUD Action: Short Rest at Brazier (+15 Energy & Squad Heal)
  const handleRestAtBrazier = useCallback(() => {
    if (currentRoom.type !== 'rest' || restedRoomIds[currentRoom.id]) return;
    setRestedRoomIds((prev) => ({ ...prev, [currentRoom.id]: true }));
    setDungeonMap((prev) => {
      const target = prev.rooms[currentRoom.id];
      if (!target) return prev;
      return {
        ...prev,
        rooms: {
          ...prev.rooms,
          [currentRoom.id]: {
            ...target,
            cleared: true,
          },
        },
      };
    });
    const units = unitsRef.current;
    for (let i = 0; i < units.length; i += 1) {
      const u = units[i];
      if (u.alive && u.team === 'player') {
        u.hp = u.maxHp;
      }
    }
    if (!isMuted) {
      playLevelUpSfx();
    }
    const messageFa = 'استراحت کوتاه در کنار آتشدان پناهگاه انجام شد؛ ۱۵ انرژی بازیابی گردید.';
    setRoomToastFa(messageFa);
    onRoomReward?.({ energy: 15, messageFa });
  }, [currentRoom.id, currentRoom.type, isMuted, onRoomReward, restedRoomIds]);

  // Interactive 3D & HUD Action: Open Treasure Room Carved Chest or Boss Chest
  const handleInteractChest = useCallback(() => {
    if (currentRoom.type === 'treasure') {
      if (currentRoom.treasureOpened) return;
      setDungeonMap((prev) => {
        const target = prev.rooms[currentRoom.id];
        if (!target || target.treasureOpened) return prev;
        return {
          ...prev,
          rooms: {
            ...prev.rooms,
            [currentRoom.id]: {
              ...target,
              treasureOpened: true,
              cleared: true,
            },
          },
        };
      });
      if (!isMuted) {
        playLevelUpSfx();
      }
      const loot = rollDungeonLootForRoom({
        room: currentRoom,
        dungeonLevel: dungeon.recommendedLevel,
        hasHotelRumor,
        seedKey: dungeonMap.seedKey,
      });
      setActiveSecretLootDrop(null);
      setActiveLootBanner({
        loot,
        headlineFa: 'گنجینه صندوقچه کشف شد!',
      });
      setRoomToastFa(loot.summaryFa);
      if (onClaimDungeonLoot) {
        onClaimDungeonLoot(loot);
      } else {
        onRoomReward?.({ gold: loot.gold, messageFa: loot.summaryFa });
      }
      return;
    }

    const liveUnits = unitsRef.current;
    let hasLivingBossUnit: boolean | null = null;
    for (let i = 0; i < liveUnits.length; i += 1) {
      const u = liveUnits[i];
      if (u.team === 'enemy' && (u.kind === 'boss' || currentRoom.type === 'secret_boss')) {
        if (u.alive) {
          hasLivingBossUnit = true;
          break;
        }
        hasLivingBossUnit = false;
      }
    }
    const lockState = evaluateDungeonBossChestLock({
      roomType: currentRoom.type,
      roomCleared: Boolean(currentRoom.cleared),
      bossAlive: hasLivingBossUnit,
      outcome,
    });
    if (lockState.locked) {
      setRoomToastFa(
        lockState.messageFa ?? 'صندوق قفل است؛ ابتدا فرمانروای اتاق را شکست بده',
      );
      return;
    }

    setCameraPreset('boss');
    setPresetNonce((n) => n + 1);
    if (chestOpened) return;
    setChestOpened(true);
    if (!isMuted) {
      playLevelUpSfx();
    }
    const units = unitsRef.current;
    for (let i = 0; i < units.length; i += 1) {
      const u = units[i];
      if (u.alive && u.team === 'player') {
        u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.22));
        u.damage = Math.round(u.damage * 1.15);
      }
    }
  }, [
    chestOpened,
    currentRoom,
    dungeon.recommendedLevel,
    dungeonMap.seedKey,
    hasHotelRumor,
    isMuted,
    onClaimDungeonLoot,
    onRoomReward,
    outcome,
  ]);

  // Interactive 3D & HUD Action: Challenge 3D Boss ("نبرد با باس")
  const handleChallengeBoss = useCallback(() => {
    setIsPaused(false);
    setCameraPreset('boss');
    setPresetNonce((n) => n + 1);
    setBossChallenged(true);
    if (!isMuted) {
      playSwordDrawAndClashSfx(true);
    }
    const units = unitsRef.current;
    for (let i = 0; i < units.length; i += 1) {
      const u = units[i];
      if (!u.alive) continue;
      if (u.team === 'player') {
        u.z = Math.min(u.z, -4.2 + (i % 3) * 0.85);
        u.cooldownTimer = 0;
      } else if (u.kind === 'boss') {
        u.hitFlashTimer = 0.25;
      }
    }
  }, [isMuted]);

  const handleRetryBattle = useCallback(() => {
    victoryRewardAppliedRef.current = false;
    casualtyReportedRef.current = false;
    setCasualtyReport(null);
    lootedCombatRoomIdsRef.current.clear();
    setVictoryRewards(null);
    setChestOpened(false);
    setTrapsDisarmed(false);
    setBossChallenged(false);
    setRestedRoomIds({});
    setInspectedCreature(null);
    setScannedCreatureIds({});
    setActiveLootBanner(null);
    setCollectedLootBag([]);
    setActiveSecretLootDrop(null);
    setCombatHintFa(null);
    setRoomToastFa(null);
    setOutcome('FIGHTING');
    setIsPaused(false);
    setBattleNonce((n) => n + 1);
  }, []);

  const playerCombatPower = useMemo(() => {
    const sortedHeroes = heroes.slice().sort((a, b) => b.power - a.power);
    const deployedHeroes =
      deployment && deployment.heroIds.length > 0
        ? sortedHeroes.filter((h) => deployment.heroIds.includes(h.id))
        : sortedHeroes.slice(0, 5);
    const effectiveHeroes = deployedHeroes.length > 0 ? deployedHeroes : sortedHeroes.slice(0, 1);
    const baseHeroPower = effectiveHeroes.reduce((sum, h) => sum + h.power, 0);
    return Math.max(0, Math.round(baseHeroPower + (deployment?.bonusPower ?? 0)));
  }, [heroes, deployment]);

  const resolvedPlayerPower = useMemo(() => {
    if (typeof playerPower === 'number' && Number.isFinite(playerPower) && playerPower > 0) {
      return Math.round(playerPower);
    }
    return Math.max(10, playerCombatPower);
  }, [playerPower, playerCombatPower]);

  const handleResolveRoomCombat = useCallback(() => {
    if (outcome !== 'FIGHTING' || currentRoom.cleared) return;
    if (
      currentRoom.type !== 'combat' &&
      currentRoom.type !== 'boss' &&
      currentRoom.type !== 'secret_boss'
    ) {
      return;
    }

    const scannedList = Object.keys(scannedCreatureIds).filter((id) =>
      Boolean(scannedCreatureIds[id]),
    );

    const combatResult = resolveDungeonRoomCombat({
      room: currentRoom,
      playerPower: resolvedPlayerPower,
      scannedCreatureIds: scannedList,
      dungeonLevel: dungeon.recommendedLevel,
      hasHotelRumor,
      seedKey: dungeonMap.seedKey,
    });

    if (combatResult.victory && combatResult.loot) {
      setDungeonMap((prev) => {
        const target = prev.rooms[currentRoom.id];
        if (!target || target.cleared) return prev;
        return {
          ...prev,
          rooms: {
            ...prev.rooms,
            [currentRoom.id]: {
              ...target,
              cleared: true,
            },
          },
        };
      });

      const units = unitsRef.current;
      for (let i = 0; i < units.length; i += 1) {
        const u = units[i];
        if (u.team === 'enemy') {
          u.alive = false;
          u.hp = 0;
          u.deathTimer = 1;
        }
      }
      setHud((prev) => ({
        ...prev,
        bossHp: 0,
        enemiesAlive: 0,
      }));
      setInspectedCreature(null);
      setCombatHintFa(null);
      if (!isMuted) {
        playLevelUpSfx();
      }
      collectClearedCombatRoomLoot(currentRoom, {
        tacticalBonusApplied: combatResult.tacticalScanBonusApplied,
        scannedTarget: combatResult.tacticalScanBonusApplied,
      });
      return;
    }

    if (!isMuted) {
      playSwordDrawAndClashSfx(false);
    }
    setCombatHintFa(combatResult.messageFa);
  }, [
    collectClearedCombatRoomLoot,
    currentRoom,
    dungeon.recommendedLevel,
    dungeonMap.seedKey,
    hasHotelRumor,
    isMuted,
    outcome,
    resolvedPlayerPower,
    scannedCreatureIds,
  ]);

  const hasActiveTacticalIntel = useMemo(
    () => Object.keys(scannedCreatureIds).length > 0,
    [scannedCreatureIds],
  );

  const bossHpPct = Math.max(
    0,
    Math.min(100, Math.round((hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100)),
  );
  const isFiery = dungeon.portalTheme === 'fiery';
  const isBossChamber = currentRoom.type === 'boss' || currentRoom.type === 'secret_boss';
  const activeBossTitle =
    currentRoom.type === 'secret_boss'
      ? currentRoom.creatures[0]?.nameFa ?? 'باس مخفی سیاه‌چال'
      : dungeon.bossName;

  const discoveredRoomsCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < dungeonMap.roomOrder.length; i += 1) {
      const rm = dungeonMap.rooms[dungeonMap.roomOrder[i]];
      if (rm && rm.discovered && !rm.isHiddenSecret) count += 1;
    }
    return count;
  }, [dungeonMap]);

  // Compute current room Persian status badge styling
  const roomStatusBadge = useMemo(() => {
    if (currentRoom.type === 'trap') {
      return currentRoom.trapDisarmed
        ? {
            labelFa: 'تله خنثی شد',
            cls: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200',
          }
        : {
            labelFa: 'تله فعال',
            cls: 'bg-rose-500/25 border-rose-400/55 text-rose-200',
          };
    }
    if (currentRoom.type === 'treasure') {
      return currentRoom.treasureOpened
        ? {
            labelFa: 'خزانه گشوده',
            cls: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200',
          }
        : {
            labelFa: 'صندوق مهرشده',
            cls: 'bg-amber-500/25 border-amber-400/55 text-amber-200',
          };
    }
    if (currentRoom.type === 'rest') {
      return hasRestedHere
        ? {
            labelFa: 'استراحت انجام شد',
            cls: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200',
          }
        : {
            labelFa: 'پناهگاه امن',
            cls: 'bg-sky-500/25 border-sky-400/55 text-sky-200',
          };
    }
    if (currentRoom.type === 'boss') {
      return currentRoom.cleared
        ? {
            labelFa: 'باس شکست خورد',
            cls: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200',
          }
        : {
            labelFa: 'اتاق باس',
            cls: 'bg-red-500/25 border-red-400/60 text-red-200',
          };
    }
    if (currentRoom.type === 'secret_boss') {
      return currentRoom.cleared
        ? {
            labelFa: 'باس مخفی شکست خورد',
            cls: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200',
          }
        : {
            labelFa: 'باس مخفی',
            cls: 'bg-fuchsia-500/25 border-fuchsia-400/60 text-fuchsia-200',
          };
    }
    if (currentRoom.type === 'combat') {
      return currentRoom.cleared
        ? {
            labelFa: 'پاک‌سازی شده',
            cls: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200',
          }
        : {
            labelFa: 'نبرد فعال',
            cls: 'bg-rose-500/25 border-rose-400/55 text-rose-200',
          };
    }
    if (currentRoom.type === 'entrance') {
      return {
        labelFa: 'ورودی',
        cls: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200',
      };
    }
    return {
      labelFa: 'دالان امن',
      cls: 'bg-slate-700/70 border-slate-500/50 text-slate-200',
    };
  }, [currentRoom, hasRestedHere]);

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-40 w-full h-[100dvh] bg-[#090a10] text-slate-100 overflow-hidden select-none"
    >
      {/* Full-Viewport 3D Dungeon Interior Canvas (kept stable across room transitions) */}
      <Canvas
        key={`dungeon_canvas_${dungeon.id}_${battleNonce}`}
        shadows={effectiveShadows}
        dpr={effectiveDpr}
        camera={{ fov: 46, near: 0.2, far: 120, position: [0.6, 4.4, 13.8] }}
        gl={{
          antialias: effectiveAntialias,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
          powerPreference: 'high-performance',
        }}
        className="w-full h-full block touch-none"
      >
        <WebGLSceneLifecycleGuard sceneId="dungeon_interior" />
        <DungeonCombatScene
          dungeon={dungeon}
          planetRace={planetRace}
          dungeonMap={dungeonMap}
          wfcLayout={wfcLayout}
          currentRoom={currentRoom}
          adjacentHiddenSecretDir={adjacentHiddenSecretDir}
          hasRestedHere={hasRestedHere}
          roomHasActiveCombat={roomHasActiveCombat}
          inspectedCreatureId={inspectedCreature?.id ?? null}
          scannedCreatureIds={scannedCreatureIds}
          onSelectCreature={handleSelectCreature3D}
          unitsRef={unitsRef}
          initialUnits={initialUnits}
          isPaused={isPaused}
          speedMultiplier={speedMultiplier}
          isMuted={isMuted}
          cameraPreset={cameraPreset}
          presetNonce={presetNonce}
          outcome={outcome}
          chestOpened={chestOpened}
          trapsDisarmed={trapsDisarmed}
          onMoveToRoom={handleMoveToRoom}
          onRevealSecretWall={handleRevealSecretWall}
          onRestAtBrazier={handleRestAtBrazier}
          onInteractChest={handleInteractChest}
          onDisarmTraps={handleDisarmTraps}
          onChallengeBoss={handleChallengeBoss}
          onRoomCombatCleared={handleRoomCombatCleared}
          isSoftwareGl={isSoftwareGl}
          shadowsEnabled={effectiveShadows}
          shadowMapSize={graphicsProfile.shadowMapSize}
          graphicsQuality={graphicsQuality}
          thermalPresetId={activeThermalPresetId}
          activeCombatDaoLaw={activeCombatDaoLaw}
          onHudSync={setHud}
          onOutcomeResolved={handleOutcomeResolved}
          damageDomRefs={damageDomRefs}
        />
      </Canvas>

      {/* Screen-Projected Floating Damage Numbers Overlay (Direct DOM pool, zero re-render lag) */}
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
        {Array.from({ length: MAX_FLOATING_NUMBERS }).map((_, idx) => (
          <div
            key={`dmg_num_${idx}`}
            ref={(el) => {
              damageDomRefs.current[idx] = el;
            }}
            dir="ltr"
            style={{ opacity: 0, willChange: 'transform, opacity' }}
            className="fixed top-0 left-0 font-black tracking-tight tabular-nums drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]"
          />
        ))}
      </div>

      {/* Sleek RTL Mobile Top HUD: safe-area-inset-top protects against phone status bar/clock */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 px-2.5 pb-2 pt-[max(env(safe-area-inset-top),28px)] sm:px-3.5 sm:pb-3 flex flex-col items-center gap-1.5 max-h-[75dvh] overflow-y-auto overscroll-contain">
        <div className="w-full max-w-6xl flex items-start justify-between gap-2">
          {/* Top-Right in RTL: Dungeon Name + Squad Counters */}
          <div className="pointer-events-auto rounded-xl bg-[#0e111b]/95 border border-white/15 px-2.5 sm:px-3 py-1.5 shadow-xl flex items-center gap-2 min-w-0 flex-1 max-w-[60vw] sm:max-w-xs">
            <span className="text-base sm:text-lg shrink-0" aria-hidden="true">
              {dungeon.icon}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs sm:text-sm font-black text-white truncate">
                  {dungeon.name}
                </span>
                <span className="shrink-0 rounded-md bg-amber-500/20 border border-amber-400/40 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                  سطح {dungeon.recommendedLevel.toLocaleString('fa-IR')}
                </span>
              </div>
              <div className="text-[10px] text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums mt-0.5">
                <span className="text-sky-300 font-bold">
                  قهرمان: {hud.heroesAlive.toLocaleString('fa-IR')}/{hud.heroesTotal.toLocaleString('fa-IR')}
                </span>
                {hud.soldiersTotal > 0 && (
                  <span className="text-emerald-300 font-bold">
                    یگان: {hud.soldiersAlive.toLocaleString('fa-IR')}
                  </span>
                )}
                {hud.enemiesTotal > 0 && (
                  <span className="text-rose-300 font-bold">
                    دشمن: {hud.enemiesAlive.toLocaleString('fa-IR')}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Top-Left in RTL: 44px Touch-Friendly Return + Collapsible Room Map Toggle */}
          <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsMinimapOpen((open) => !open)}
              aria-expanded={isMinimapOpen}
              className={`min-h-[44px] min-w-[44px] shrink-0 inline-flex items-center justify-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-black shadow-lg transition-colors cursor-pointer whitespace-nowrap ${
                isMinimapOpen
                  ? 'bg-cyan-500/25 border-cyan-400/70 text-cyan-100'
                  : 'bg-[#151824]/95 hover:bg-[#1e2436] border-white/15 text-slate-100'
              }`}
            >
              <MapIcon className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">🗺️ نقشه اتاق‌ها</span>
              <span className="sm:hidden">نقشه</span>
              <span className="text-[10px] text-cyan-300/95 tabular-nums">
                {discoveredRoomsCount.toLocaleString('fa-IR')}/
                {dungeonMap.roomOrder.length.toLocaleString('fa-IR')}
              </span>
            </button>

            <button
              type="button"
              onClick={handleReturnToPlanetSafe}
              className="min-h-[44px] min-w-[44px] shrink-0 inline-flex items-center justify-center gap-1 rounded-xl bg-[#151824]/95 hover:bg-[#1e2436] border border-white/15 px-2.5 py-1.5 text-xs font-black text-slate-100 shadow-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowRight className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
              <span>بازگشت</span>
            </button>
          </div>
        </div>

        {/* Compact Transparent Live Ally Team Health Bar (Green -> Yellow -> Red <30% + Damage Flash) */}
        {(() => {
          const teamPct = Math.max(
            0,
            Math.min(100, Math.round((hud.allyHp / Math.max(1, hud.allyMaxHp)) * 100)),
          );
          const teamBarColor =
            teamPct <= 30
              ? 'bg-rose-500'
              : teamPct <= 60
                ? 'bg-amber-400'
                : 'bg-emerald-400';
          const borderClass =
            allyDamageFlash || teamPct <= 30
              ? 'border-rose-400/90 bg-rose-950/80'
              : teamPct <= 60
                ? 'border-amber-400/55 bg-[#0b1220]/78'
                : 'border-emerald-400/45 bg-[#0b1220]/78';
          return (
            <div
              dir="rtl"
              data-testid="dungeon-ally-hp-hud"
              className={`pointer-events-none w-full max-w-6xl rounded-xl border px-2.5 py-1.5 shadow-lg transition-colors duration-200 ${borderClass}`}
            >
              <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-black tabular-nums">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={teamPct <= 30 ? 'text-rose-200' : 'text-emerald-200'}>
                    جان تیم: {teamPct.toLocaleString('fa-IR')}٪
                  </span>
                  <span className="text-slate-300 font-bold truncate">
                    ({hud.allyHp.toLocaleString('fa-IR')}/{hud.allyMaxHp.toLocaleString('fa-IR')})
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {hud.soldiersTotal > 0 && (
                    <span className="text-emerald-300 font-extrabold">
                      🛡️ {hud.soldiersAlive.toLocaleString('fa-IR')}/{hud.soldiersTotal.toLocaleString('fa-IR')} سرباز
                    </span>
                  )}
                  {teamPct <= 30 && (
                    <span className="text-rose-300 font-black">خطر!</span>
                  )}
                </div>
              </div>
              <div className="mt-1 h-2 w-full rounded-full bg-slate-950/90 border border-white/10 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-[width] duration-200 ${teamBarColor}`}
                  style={{ width: `${teamPct}%` }}
                />
              </div>
              {hud.heroStatuses.length > 0 && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {hud.heroStatuses.map((h) => {
                    const hpPct = h.alive
                      ? Math.max(0, Math.min(100, Math.round((h.hp / Math.max(1, h.maxHp)) * 100)))
                      : 0;
                    const miniBarCls =
                      !h.alive || hpPct <= 30
                        ? 'bg-rose-500'
                        : hpPct <= 60
                          ? 'bg-amber-400'
                          : 'bg-emerald-400';
                    return (
                      <div
                        key={h.id}
                        className={`flex items-center gap-1.5 rounded-lg border px-1.5 py-0.5 text-[9.5px] sm:text-[10px] font-bold tabular-nums min-w-[88px] max-w-[144px] flex-1 ${
                          h.alive
                            ? hpPct <= 30
                              ? 'border-rose-400/70 bg-rose-950/60 text-rose-100'
                              : 'border-white/15 bg-slate-900/75 text-slate-100'
                            : 'border-slate-700 bg-slate-950/75 text-slate-400 line-through opacity-75'
                        }`}
                      >
                        <span className="truncate flex-1">{h.name}</span>
                        <div className="w-9 h-1.5 rounded-full bg-slate-950 overflow-hidden shrink-0">
                          <div
                            className={`h-full ${miniBarCls}`}
                            style={{ width: `${hpPct}%` }}
                          />
                        </div>
                        <span className="shrink-0">
                          {h.alive ? `${hpPct.toLocaleString('fa-IR')}٪` : 'افتاد'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* Dedicated Corner-Anchored Collapsible Room Minimap (never pushes center HUD down) */}
        {isMinimapOpen && outcome === 'FIGHTING' && (
          <div className="pointer-events-auto fixed top-[134px] start-3 z-20 w-[224px] max-w-[44vw]">
            <DungeonMinimapHud
              map={dungeonMap}
              onSelectAdjacentRoom={handleMoveToRoom}
              compact
            />
          </div>
        )}

        {/* Compact RTL 10-Room Dungeon Progress Bar (Phase 25) */}
        {(() => {
          const activeTenRoomNumber =
            currentRoom.type === 'boss' || currentRoom.type === 'secret_boss'
              ? 10
              : Math.min(9, Math.max(1, discoveredRoomsCount));
          const tenProgress = buildTenRoomDungeonProgress(
            activeTenRoomNumber,
            dungeon.recommendedLevel,
          );
          const renderProgressRoomIcon = (kind: string) => {
            switch (kind) {
              case 'trap':
                return <AlertTriangle className="w-3 h-3" />;
              case 'treasure':
                return <Coins className="w-3 h-3" />;
              case 'shrine':
                return <Sparkles className="w-3 h-3" />;
              case 'elite':
                return <Shield className="w-3 h-3" />;
              case 'mini_boss':
                return <Skull className="w-3 h-3" />;
              case 'boss':
                return <Crown className="w-3 h-3" />;
              default:
                return <Swords className="w-3 h-3" />;
            }
          };
          return (
            <div
              dir="rtl"
              className="pointer-events-auto w-full max-w-xl rounded-xl bg-[#0b101d]/92 border border-amber-400/30 px-2.5 py-1.5 shadow-lg"
            >
              <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-slate-200 mb-1">
                <span className="text-amber-200 truncate">{tenProgress.summaryFa}</span>
                <span className="text-cyan-300 tabular-nums shrink-0">
                  {tenProgress.progressPercent.toLocaleString('fa-IR')}٪
                </span>
              </div>
              <div className="grid grid-cols-10 gap-1">
                {tenProgress.rooms.map((rNode) => (
                  <div
                    key={`hud_10r_${rNode.roomNumber}`}
                    title={`اتاق ${rNode.roomNumber}: ${rNode.labelFa}`}
                    className={`h-5 rounded-md border flex items-center justify-center text-[9px] font-black tabular-nums transition-all ${
                      rNode.status === 'current'
                        ? 'bg-amber-400 text-slate-950 border-amber-200 shadow-[0_0_8px_rgba(251,191,36,0.65)]'
                        : rNode.status === 'cleared'
                          ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50'
                          : 'bg-slate-900/90 text-slate-400 border-slate-700/70'
                    }`}
                  >
                    {renderProgressRoomIcon(rNode.kind)}
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {/* Active Room Title, Status Badge & Compact Contextual Room Prop Action(s) */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 max-w-[94vw] rounded-xl bg-[#0e111b]/95 border border-white/15 px-2.5 py-1.5 shadow-xl">
          <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-black text-white">
            <DoorOpen className="w-3.5 h-3.5 text-cyan-300 shrink-0" aria-hidden="true" />
            <span className="truncate max-w-[180px] sm:max-w-[260px]">
              {currentRoom.titleFa}
            </span>
          </span>

          <span
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-black shrink-0 ${roomStatusBadge.cls}`}
          >
            {currentRoom.cleared ? (
              <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
            ) : currentRoom.type === 'trap' ? (
              <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
            ) : (
              <Compass className="w-3 h-3 shrink-0" aria-hidden="true" />
            )}
            <span>{roomStatusBadge.labelFa}</span>
          </span>

          {/* Contextual Action Button: Trap Room */}
          {currentRoom.type === 'trap' && !currentRoom.trapDisarmed && (
            <button
              type="button"
              onClick={handleDisarmTraps}
              className="min-h-[30px] px-2.5 py-1 rounded-lg bg-gradient-to-l from-rose-500 to-orange-500 hover:from-rose-400 hover:to-orange-400 text-slate-950 text-[11px] font-black inline-flex items-center gap-1 shadow-md transition-transform active:scale-95 cursor-pointer"
            >
              <Zap className="w-3 h-3" aria-hidden="true" />
              <span>خنثی کردن تله</span>
            </button>
          )}

          {/* Contextual Action Button: Rest Room */}
          {currentRoom.type === 'rest' && !hasRestedHere && (
            <button
              type="button"
              onClick={handleRestAtBrazier}
              className="min-h-[30px] px-2.5 py-1 rounded-lg bg-gradient-to-l from-sky-400 to-emerald-400 hover:from-sky-300 hover:to-emerald-300 text-slate-950 text-[11px] font-black inline-flex items-center gap-1 shadow-md transition-transform active:scale-95 cursor-pointer"
            >
              <Flame className="w-3 h-3" aria-hidden="true" />
              <span>استراحت کوتاه</span>
            </button>
          )}

          {/* Contextual Action Button: Treasure Room */}
          {currentRoom.type === 'treasure' && !currentRoom.treasureOpened && (
            <button
              type="button"
              onClick={handleInteractChest}
              className="min-h-[30px] px-2.5 py-1 rounded-lg bg-gradient-to-l from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-slate-950 text-[11px] font-black inline-flex items-center gap-1 shadow-md transition-transform active:scale-95 cursor-pointer"
            >
              <Gem className="w-3 h-3" aria-hidden="true" />
              <span>باز کردن صندوق</span>
            </button>
          )}

          {/* Contextual Action Button: Combat / Boss / Secret Boss Room */}
          {roomHasActiveCombat && !currentRoom.cleared && outcome === 'FIGHTING' && (
            <button
              type="button"
              onClick={handleResolveRoomCombat}
              className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-black inline-flex items-center gap-1 shadow-md transition-transform active:scale-95 cursor-pointer ${
                currentRoom.type === 'secret_boss'
                  ? 'bg-gradient-to-l from-fuchsia-500 via-purple-500 to-amber-400 hover:from-fuchsia-400 hover:to-amber-300 text-white border border-amber-300/60'
                  : currentRoom.type === 'boss'
                    ? 'bg-gradient-to-l from-red-500 via-orange-500 to-amber-400 hover:from-red-400 hover:to-amber-300 text-slate-950'
                    : 'bg-gradient-to-l from-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 text-slate-950'
              }`}
            >
              <span>
                {currentRoom.type === 'secret_boss'
                  ? '👑 چالش باس مخفی'
                  : currentRoom.type === 'boss'
                    ? '🔥 نبرد با باس'
                    : '⚔️ نبرد اتاق'}
              </span>
            </button>
          )}

          {/* Tiny Active Tactical Intel Indicator once any creature is scanned in this run */}
          {hasActiveTacticalIntel && (
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/50 bg-emerald-950/85 px-2 py-0.5 text-[10px] font-bold text-emerald-200 shrink-0 whitespace-nowrap">
              <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>شناخت تاکتیکی فعال</span>
            </span>
          )}

          {/* Contextual Action Button: Adjacent Hidden Secret Boss Cracked Rune Wall */}
          {adjacentHiddenSecretDir && (
            <button
              type="button"
              onClick={handleRevealSecretWall}
              title={`دیوار ترک‌خورده سمت ${DOOR_DIRECTION_LABEL_FA[adjacentHiddenSecretDir]}`}
              className="min-h-[30px] px-2.5 py-1 rounded-lg bg-gradient-to-l from-fuchsia-500 to-amber-400 hover:from-fuchsia-400 hover:to-amber-300 text-slate-950 text-[11px] font-black inline-flex items-center gap-1 shadow-md transition-transform active:scale-95 cursor-pointer"
            >
              <Eye className="w-3 h-3" aria-hidden="true" />
              <span>بررسی دیوار مشکوک</span>
            </button>
          )}
        </div>

        {/* Compact Quick-Select Creature Inspect Pills (Combat / Boss / Secret Boss rooms) */}
        {roomHasActiveCombat &&
          !currentRoom.cleared &&
          currentRoom.creatures.length > 0 &&
          outcome === 'FIGHTING' && (
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 max-w-[94vw]">
              {currentRoom.creatures.map((creature) => {
                const isSelected = inspectedCreature?.id === creature.id;
                const isScanned = Boolean(scannedCreatureIds[creature.id]);
                return (
                  <button
                    key={creature.id}
                    type="button"
                    onClick={() =>
                      setInspectedCreature((prev) =>
                        prev?.id === creature.id ? null : creature,
                      )
                    }
                    aria-pressed={isSelected}
                    className={`min-h-[32px] max-w-[220px] inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold shadow-md transition-all active:scale-95 cursor-pointer ${
                      isSelected
                        ? 'border-cyan-300 bg-cyan-950/92 text-cyan-100 ring-1 ring-cyan-400/70'
                        : creature.isSecretBoss
                          ? 'border-fuchsia-400/65 bg-fuchsia-950/88 text-fuchsia-100 hover:border-amber-300'
                          : creature.isBoss
                            ? 'border-red-400/65 bg-red-950/88 text-red-100 hover:border-red-300'
                            : 'border-slate-600/80 bg-[#0e111b]/95 text-slate-100 hover:border-cyan-400/60'
                    }`}
                  >
                    {creature.isSecretBoss ? (
                      <Sparkles className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />
                    ) : creature.isBoss ? (
                      <Crown className="w-3 h-3 text-rose-300 shrink-0" aria-hidden="true" />
                    ) : (
                      <Eye className="w-3 h-3 text-cyan-300 shrink-0" aria-hidden="true" />
                    )}
                    <span className="truncate">{creature.nameFa}</span>
                    <span className="shrink-0 text-[10px] font-black text-amber-300">
                      {creature.dangerRank}
                    </span>
                    {isScanned && (
                      <CheckCircle2
                        className="w-3 h-3 text-emerald-400 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}

        {/* Compact Boss HP Bar (shown in active Boss / Secret Boss chambers) */}
        {isBossChamber && !currentRoom.cleared && hud.enemiesTotal > 0 && (
          <div className="w-full max-w-sm rounded-xl bg-[#110d17]/95 border border-rose-500/40 px-3 py-1.5 shadow-xl">
            <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
              <span className="inline-flex items-center gap-1 font-black text-rose-200 truncate">
                <Skull className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-hidden="true" />
                <span className="truncate">{activeBossTitle}</span>
              </span>
              <span className="font-extrabold text-amber-300 tabular-nums shrink-0">
                {bossHpPct.toLocaleString('fa-IR')}٪
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-950 border border-white/10 overflow-hidden">
              <div
                className={`h-full transition-[width] duration-150 ${
                  currentRoom.type === 'secret_boss'
                    ? 'bg-gradient-to-l from-amber-300 via-fuchsia-500 to-purple-700'
                    : isFiery
                      ? 'bg-gradient-to-l from-orange-400 via-red-500 to-rose-700'
                      : 'bg-gradient-to-l from-fuchsia-400 via-rose-500 to-purple-700'
                }`}
                style={{ width: `${bossHpPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Compact Non-Blocking RTL Room Loot Summary Banner (Combat / Boss / Secret Boss) */}
        {activeSecretLootDrop && outcome === 'FIGHTING' && (
          <div
            dir="rtl"
            role="status"
            aria-live="polite"
            className={`pointer-events-auto w-full max-w-[94vw] sm:max-w-md rounded-xl bg-[#0d1323]/95 border px-2.5 sm:px-3 py-2 shadow-2xl space-y-1.5 text-right ${
              activeSecretLootDrop.drop.roomType === 'secret_boss'
                ? 'border-amber-400/75'
                : activeSecretLootDrop.drop.roomType === 'boss'
                  ? 'border-purple-400/65'
                  : 'border-sky-400/55'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1 min-w-0">
                <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                <span className="text-[11px] sm:text-xs font-black text-amber-200 truncate">
                  {activeSecretLootDrop.headlineFa}
                </span>
                {activeSecretLootDrop.drop.rumorBonusApplied && (
                  <span className="shrink-0 rounded-md bg-amber-500/20 border border-amber-400/55 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                    +۲۵٪ شایعه
                  </span>
                )}
                {activeSecretLootDrop.tacticalBonusApplied && (
                  <span className="shrink-0 rounded-md bg-emerald-500/20 border border-emerald-400/50 px-1.5 py-0.5 text-[10px] font-black text-emerald-200">
                    +۱۰٪ اسکن
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveSecretLootDrop(null)}
                aria-label="بستن خلاصه غنیمت"
                className="w-6 h-6 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <p className="text-[11px] leading-snug font-bold text-slate-100">
              {activeSecretLootDrop.drop.summaryFa}
            </p>

            <div className="flex flex-wrap items-center gap-1 text-[10px] sm:text-[11px] font-bold tabular-nums">
              {activeSecretLootDrop.drop.items.map((item) => {
                const style = SECRET_LOOT_RARITY_BADGE_STYLE[item.rarity];
                const icon =
                  item.kind === 'weapon' ? '⚔️' : item.kind === 'elixir' ? '🧪' : '💎';
                return (
                  <span
                    key={item.itemId}
                    className={`inline-flex items-center gap-1 rounded-lg border px-1.5 sm:px-2 py-0.5 ${style.badgeCls}`}
                  >
                    <span aria-hidden="true">{icon}</span>
                    <span>
                      {item.quantity > 1
                        ? `${item.quantity.toLocaleString('fa-IR')}× ${item.nameFa}`
                        : item.nameFa}
                    </span>
                    {item.rarity !== 'common' && (
                      <span className="opacity-80 text-[9px] font-extrabold">
                        ({style.labelFa})
                      </span>
                    )}
                  </span>
                );
              })}
              {collectedLootBag.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-slate-900/90 border border-white/15 px-1.5 py-0.5 text-[10px] text-slate-300">
                  🎒{' '}
                  {collectedLootBag
                    .reduce((sum, entry) => sum + entry.quantity, 0)
                    .toLocaleString('fa-IR')}{' '}
                  آیتم
                </span>
              )}
            </div>
          </div>
        )}

        {/* Compact Dismissible RTL Loot Reward Banner (Treasure Chest) */}
        {activeLootBanner && !activeSecretLootDrop && outcome === 'FIGHTING' && (
          <div className="pointer-events-auto w-full max-w-md rounded-xl bg-[#0e1424]/95 border border-amber-400/60 px-3 py-2 shadow-2xl space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                <span className="text-xs font-black text-amber-200 truncate">
                  {activeLootBanner.headlineFa}
                </span>
                {activeLootBanner.tacticalBonusApplied && (
                  <span className="shrink-0 rounded-md bg-emerald-500/20 border border-emerald-400/50 px-1.5 py-0.5 text-[10px] font-black text-emerald-200">
                    +۱۰٪ اسکن
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveLootBanner(null)}
                aria-label="بستن اعلان غنیمت"
                className="w-6 h-6 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold tabular-nums">
              {activeLootBanner.loot.gold > 0 && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 border border-amber-400/40 px-2 py-0.5 text-amber-200">
                  <Coins className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />
                  <span>+{activeLootBanner.loot.gold.toLocaleString('fa-IR')} طلا</span>
                </span>
              )}
              {activeLootBanner.loot.manaStones > 0 && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/15 border border-cyan-400/40 px-2 py-0.5 text-cyan-200">
                  <Gem className="w-3 h-3 text-cyan-300 shrink-0" aria-hidden="true" />
                  <span>+{activeLootBanner.loot.manaStones.toLocaleString('fa-IR')} سنگ مانا</span>
                </span>
              )}
              {activeLootBanner.loot.droppedItems.map((drop) => (
                <span
                  key={drop.itemId}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 ${
                    drop.rarity === 'legendary'
                      ? 'bg-amber-500/20 border-amber-300/60 text-amber-100'
                      : drop.rarity === 'epic'
                        ? 'bg-purple-500/20 border-purple-400/55 text-purple-100'
                        : drop.rarity === 'rare'
                          ? 'bg-sky-500/20 border-sky-400/50 text-sky-100'
                          : 'bg-slate-800/90 border-slate-600/70 text-slate-100'
                  }`}
                >
                  <span>
                    {drop.category === 'weapon' ? '⚔️' : '🧪'}{' '}
                    {drop.quantity > 1
                      ? `${drop.quantity.toLocaleString('fa-IR')}× ${drop.nameFa}`
                      : drop.nameFa}
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Compact Dismissible Tactical Defeat Hint Banner (keeps dungeon open) */}
        {combatHintFa && outcome === 'FIGHTING' && (
          <div className="pointer-events-auto w-full max-w-md rounded-xl bg-[#1b1018]/95 border border-rose-400/55 px-3 py-2 shadow-2xl flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-[11px] leading-relaxed font-bold text-rose-100">{combatHintFa}</p>
            </div>
            <button
              type="button"
              onClick={() => setCombatHintFa(null)}
              aria-label="بستن راهنمای تاکتیکی"
              className="w-6 h-6 rounded-lg bg-white/5 hover:bg-white/15 text-rose-200 hover:text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Transient Persian Room Feedback Toast */}
        {roomToastFa && !activeLootBanner && !activeSecretLootDrop && (
          <div className="rounded-xl bg-[#0f172a]/95 border border-amber-400/50 px-3 py-1.5 text-[11px] font-bold text-amber-100 shadow-xl max-w-[90vw] text-center">
            {roomToastFa}
          </div>
        )}
      </div>

      {/* Docked minimap now renders inline in the top HUD flow above to prevent overlapping boss bar/room text */}

      {/* Compact Bottom Dock: Contextual Boss Action & Camera/Speed/Audio Controls */}
      {outcome === 'FIGHTING' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 p-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] flex justify-center">
          <div className="pointer-events-auto rounded-2xl bg-[#0e111b]/95 border border-white/15 px-2.5 py-2 shadow-2xl flex flex-wrap items-center justify-center gap-1.5 text-xs font-bold max-w-[96vw]">
            {/* Direct Boss / Secret Boss Challenge Action when inside an active Boss / Secret Boss room */}
            {isBossChamber && !currentRoom.cleared && (
              <button
                type="button"
                onClick={handleResolveRoomCombat}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl inline-flex items-center gap-1.5 font-black transition-transform active:scale-95 cursor-pointer ${
                  currentRoom.type === 'secret_boss'
                    ? 'bg-gradient-to-l from-fuchsia-500 via-purple-500 to-amber-400 text-white border border-amber-300/60 shadow-md'
                    : bossChallenged
                      ? 'bg-rose-600 text-white border border-rose-300/50 shadow-md'
                      : 'bg-gradient-to-l from-rose-500 to-amber-500 text-slate-950 shadow-md'
                }`}
              >
                <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {currentRoom.type === 'secret_boss' ? '👑 چالش باس مخفی' : '🔥 نبرد با باس'}
                </span>
              </button>
            )}

            {/* Quick Interactive Door Navigation Buttons synced with 3D Stone Doors */}
            {ROOM_DIRECTIONS.map((dir) => {
              const targetId = currentRoom.connections[dir];
              if (!targetId) return null;
              const targetRoom = dungeonMap.rooms[targetId];
              if (!targetRoom || targetRoom.isHiddenSecret) return null;
              const isGoldenDoor =
                targetRoom.type === 'boss' || targetRoom.type === 'secret_boss';

              return (
                <button
                  key={`hud_door_${dir}_${targetId}`}
                  type="button"
                  onClick={() => handleMoveToRoom(targetId)}
                  title={targetRoom.titleFa}
                  className={`min-h-[36px] px-2.5 py-1.5 rounded-xl inline-flex items-center gap-1 transition-colors cursor-pointer ${
                    isGoldenDoor
                      ? 'bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/60 text-amber-200 font-black'
                      : 'bg-slate-800/95 hover:bg-slate-700 border border-cyan-400/25 text-cyan-200'
                  }`}
                >
                  <DoorOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{DOOR_DIRECTION_LABEL_FA[dir]}</span>
                </button>
              );
            })}

            <span className="h-5 w-px bg-white/15 mx-0.5 hidden sm:inline-block" aria-hidden="true" />

            {/* Camera View Cycle Button */}
            <button
              type="button"
              onClick={() => {
                const nextPreset: CameraPreset =
                  cameraPreset === 'tactical'
                    ? 'closeup'
                    : cameraPreset === 'closeup'
                      ? 'boss'
                      : 'tactical';
                setCameraPreset(nextPreset);
                setPresetNonce((n) => n + 1);
              }}
              className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-800/95 hover:bg-slate-700 text-slate-200 inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
              <span>
                {cameraPreset === 'tactical'
                  ? 'نمای تاکتیکی'
                  : cameraPreset === 'closeup'
                    ? 'نمای نبرد'
                    : 'نمای باس'}
              </span>
            </button>

            {/* Speed Toggle */}
            <button
              type="button"
              onClick={() => setSpeedMultiplier((s) => (s === 1 ? 2 : 1))}
              className={`min-h-[36px] px-2.5 py-1.5 rounded-xl inline-flex items-center gap-1 transition-colors cursor-pointer ${
                speedMultiplier === 2
                  ? 'bg-cyan-400 text-slate-950 font-black'
                  : 'bg-slate-800/95 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{speedMultiplier === 2 ? '۲×' : '۱×'}</span>
            </button>

            {/* Pause / Resume */}
            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              aria-label={isPaused ? 'ادامه' : 'توقف'}
              className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-800/95 hover:bg-slate-700 text-slate-200 inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              {isPaused ? (
                <Play className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
              ) : (
                <Pause className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
              )}
            </button>

            {/* Sound Mute / Unmute */}
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              aria-label={isMuted ? 'فعال کردن صدا' : 'قطع صدا'}
              className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-800/95 hover:bg-slate-700 text-slate-200 inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              {isMuted ? (
                <VolumeX className="w-3.5 h-3.5 text-rose-300" aria-hidden="true" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      )}

      {/* Interactive Creature Inspection Card Overlay at Bottom of Screen */}
      {inspectedCreature && outcome === 'FIGHTING' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))]">
          <div className="pointer-events-auto w-full max-w-md">
            <DungeonCreatureInspectCard
              creature={inspectedCreature}
              playerPower={resolvedPlayerPower}
              isScanned={Boolean(scannedCreatureIds[inspectedCreature.id])}
              onMarkScanned={handleMarkCreatureScanned}
              onClose={() => setInspectedCreature(null)}
            />
          </div>
        </div>
      )}

      {/* Compact Victory / Defeat Result Modal */}
      {outcome !== 'FIGHTING' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/55">
          <div
            className={`w-full max-w-md rounded-2xl border p-4 sm:p-5 shadow-2xl space-y-3.5 ${
              outcome === 'VICTORY'
                ? 'bg-[#101420]/96 border-amber-400/65'
                : 'bg-[#170f16]/96 border-rose-500/60'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center border shrink-0 ${
                  outcome === 'VICTORY'
                    ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                    : 'bg-rose-500/20 border-rose-500/60 text-rose-300'
                }`}
              >
                {outcome === 'VICTORY' ? (
                  <Crown className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <Shield className="w-5 h-5" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-black text-white truncate">
                  {outcome === 'VICTORY'
                    ? `پیروزی در ${dungeon.name}!`
                    : `عقب‌نشینی از ${dungeon.name}`}
                </h2>
                <p className="text-xs text-slate-300 truncate">
                  {outcome === 'VICTORY'
                    ? `${dungeon.bossName} شکست خورد و غنایم آزاد شد.`
                    : 'قهرمانان را تقویت کرده و دوباره تلاش کنید.'}
                </p>
              </div>
            </div>

            {outcome === 'VICTORY' && victoryRewards && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-4 gap-1.5 text-center tabular-nums">
                  <div className="rounded-xl bg-[#181f33] border border-amber-400/35 p-2">
                    <Coins className="w-3.5 h-3.5 text-amber-300 mx-auto mb-0.5" aria-hidden="true" />
                    <div className="text-xs font-black text-amber-200">
                      +{victoryRewards.chest.gold.toLocaleString('fa-IR')}
                    </div>
                    <div className="text-[10px] text-slate-400">طلا</div>
                  </div>
                  <div className="rounded-xl bg-[#181f33] border border-cyan-400/35 p-2">
                    <Gem className="w-3.5 h-3.5 text-cyan-300 mx-auto mb-0.5" aria-hidden="true" />
                    <div className="text-xs font-black text-cyan-200">
                      +{victoryRewards.chest.diamonds.toLocaleString('fa-IR')}
                    </div>
                    <div className="text-[10px] text-slate-400">الماس</div>
                  </div>
                  <div className="rounded-xl bg-[#181f33] border border-emerald-400/35 p-2">
                    <Zap className="w-3.5 h-3.5 text-emerald-300 mx-auto mb-0.5" aria-hidden="true" />
                    <div className="text-xs font-black text-emerald-200">
                      +{victoryRewards.daoEnergy.toLocaleString('fa-IR')}
                    </div>
                    <div className="text-[10px] text-slate-400">دائو</div>
                  </div>
                  <div className="rounded-xl bg-[#181f33] border border-violet-400/35 p-2">
                    <Sparkles className="w-3.5 h-3.5 text-violet-300 mx-auto mb-0.5" aria-hidden="true" />
                    <div className="text-xs font-black text-violet-200">
                      +{victoryRewards.heroXp.toLocaleString('fa-IR')}
                    </div>
                    <div className="text-[10px] text-slate-400">تجربه</div>
                  </div>
                </div>

                {victoryRewards.chest.items.length > 0 && (
                  <div className="rounded-xl bg-[#141a2b] border border-amber-400/35 p-2.5 space-y-1">
                    {victoryRewards.chest.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 text-xs bg-[#0d1220] rounded-lg px-2.5 py-1.5 border border-white/10"
                      >
                        <span className="font-bold text-white truncate">
                          {item.icon} {item.name}
                        </span>
                        <span className="text-amber-300 font-black tabular-nums shrink-0">
                          +{item.powerBonus.toLocaleString('fa-IR')} ⚔️
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {activeSecretLootDrop && (
                  <div className="rounded-xl bg-[#12182b] border border-purple-400/40 p-2.5 space-y-1.5 text-right">
                    <p className="text-[11px] font-bold text-slate-100 leading-snug">
                      {activeSecretLootDrop.drop.summaryFa}
                    </p>
                    <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold tabular-nums">
                      {activeSecretLootDrop.drop.items.map((item) => {
                        const style = SECRET_LOOT_RARITY_BADGE_STYLE[item.rarity];
                        const icon =
                          item.kind === 'weapon' ? '⚔️' : item.kind === 'elixir' ? '🧪' : '💎';
                        return (
                          <span
                            key={`victory_drop_${item.itemId}`}
                            className={`inline-flex items-center gap-1 rounded-lg border px-1.5 py-0.5 ${style.badgeCls}`}
                          >
                            <span aria-hidden="true">{icon}</span>
                            <span>
                              {item.quantity > 1
                                ? `${item.quantity.toLocaleString('fa-IR')}× ${item.nameFa}`
                                : item.nameFa}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {casualtyReport && (
              <div
                dir="rtl"
                data-testid="dungeon-casualty-summary"
                className={`rounded-xl border px-3 py-2.5 text-xs font-bold leading-relaxed ${
                  casualtyReport.lost > 0
                    ? 'bg-rose-950/55 border-rose-500/50 text-rose-100'
                    : 'bg-emerald-950/45 border-emerald-500/45 text-emerald-100'
                }`}
              >
                {casualtyReport.summaryFa}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleReturnToPlanetSafe}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-amber-400 via-yellow-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-black text-sm px-4 py-2.5 shadow-lg transition-transform active:scale-[0.99] cursor-pointer"
              >
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
                <span>بازگشت</span>
              </button>

              {casualtyReport && casualtyReport.lost > 0 && onOpenBarracks && (
                <button
                  type="button"
                  onClick={handleOpenBarracksFromOutcome}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-500/25 hover:bg-rose-500/35 border border-rose-400/60 text-rose-100 font-extrabold text-xs sm:text-sm px-3.5 py-2.5 transition-colors cursor-pointer"
                >
                  <Shield className="w-4 h-4 text-rose-300 shrink-0" aria-hidden="true" />
                  <span>آموزش سرباز در سربازخانه</span>
                </button>
              )}

              {outcome === 'DEFEAT' && (
                <button
                  type="button"
                  onClick={handleRetryBattle}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-white font-extrabold text-sm px-4 py-2.5 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-amber-300" aria-hidden="true" />
                  <span>تلاش مجدد</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
