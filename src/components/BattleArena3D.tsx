import { createHeroVisualProfile } from '../utils/heroVisualProfile';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera } from '@react-three/drei';
import { WebGLSceneLifecycleGuard } from './WebGLSceneLifecycleGuard';
import * as THREE from 'three';
import {
  BATTLEFIELD_ATMOSPHERES,
  BATTLEFIELD_BANNER_PROPS,
  BATTLEFIELD_BARRICADE_PROPS,
  getCachedBattlefieldTextures,
  getCachedContactShadowTexture,
  resolveBattlefieldBiome,
  type BattlefieldBiomeId,
} from '../utils/battlefieldRealismEngine';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SEED_SKINS } from '../config/seedSkins';
import type { Hero, HeroRarity, SeedSkin } from '../types/game';
import { RaceAvatar3D, resolveRaceArchetype, type RaceArchetype } from './RaceAvatar3D';
import { patchFresnelRimIntoMaterial } from '../utils/livingWindShader';
import {
  createTwoBoneIkOut,
  solveTwoBoneIkInPlace,
} from '../utils/livingPhysicsAndIkEngine';

const _bossIkOut = createTwoBoneIkOut();
const _armyIkOut = createTwoBoneIkOut();
import {
  playArrowReleaseAndHitSfx,
  playDragonRoarAndFireSfx,
  playLaserShotSfx,
  playSoldierDeathSfx,
  playSwordDrawAndClashSfx,
} from '../services/soundEffects';
import { getGraphicsProfile, type GraphicsQuality } from '../utils/graphicsProfile';
import type { DaoLawDefinition } from '../utils/threeThousandDaosEngine';
import { computeDaoCombatVfxProfile } from '../utils/daoCombatVfxEngine';
import {
  buildDaoCombatVfxGroup,
  disposeDaoCombatVfxGroup,
  updateDaoCombatVfxGroup,
} from '../utils/daoCombatVfx3DBuilder';
import { computeSpeciesBodyEvolutionProfile } from '../utils/speciesBodyEvolution3DEngine';
import {
  buildEvolvedSpecies3DGroup,
  disposeEvolvedSpecies3DGroup,
  updateEvolvedSpecies3DGroup,
} from '../utils/speciesBodyEvolution3DBuilder';
import { getActiveLawVisualProfile, type LawVisualProfile } from '../utils/lawVisualEffects';
import { resolveInheritedUnitRaceId } from '../utils/heroHunterDungeonBalanceEngine';
import {
  resolveAnimVfxSyncCue,
  resolveVfxThermalPoolPolicy,
  shouldFireSyncedVfxCue,
  type CombatVfxKind,
} from '../utils/combatVfxSyncPoolEngine';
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
import {
  createDungeonBossBlackboard,
  evaluateDungeonBossBehaviorInPlace,
  type DungeonBossBlackboard,
} from '../utils/takvinAi/takvinTacticalBehaviorTree';
import { isThermalPresetId, type ThermalPresetId } from '../utils/thermalPerformanceEngine';
import {
  resolveInitialThermalProfile,
  THERMAL_PROFILE_CHANGE_EVENT,
} from '../utils/planetThermalRuntimeBridge';
import { computeSafeSoldierStrikeDamage } from '../utils/battleTacticsEngine';

export type BattleHeroClassKey = 'warrior' | 'mage' | 'researcher' | 'guardian';

export interface HeroStrikeRequest {
  id: number;
  heroId: string;
  heroClassKey: BattleHeroClassKey;
  slotIndex: number;
  isSpecialSkill?: boolean;
}

export interface EnemyLungeRequest {
  id: number;
  blockedByShield: boolean;
}

export interface ArenaFloatingDamage {
  id: string;
  text: string;
  target?: 'enemy' | 'hero';
  heroId?: string;
  isCritical?: boolean;
  isHeal?: boolean;
  offsetX?: number;
}

export interface HitBurstEffect {
  id: number;
  color: string;
  isCritical?: boolean;
}

export interface HeroMoveCommand {
  id: number;
  heroId: string;
  x: number;
  z: number;
}

export interface HeroAttackCommand {
  id: number;
  heroId: string;
  targetType: 'boss' | 'soldier';
  soldierIndex?: number;
  x: number;
  z: number;
}

export interface CameraShakeTrigger {
  id: number;
  intensity?: number;
  duration?: number;
}

interface BattleArena3DProps {
  squad: Hero[];
  controlledHeroId?: string;
  deadHeroIds?: string[];
  moveCommand?: HeroMoveCommand | null;
  attackCommand?: HeroAttackCommand | null;
  playerArmyCount?: number;
  enemyArmyCount?: number;
  isBattleActive?: boolean;
  battleOutcome?: 'VICTORY' | 'DEFEAT' | null;
  victoryRewardSummary?: { gold: number; diamonds: number } | null;
  battleResetKey?: number;
  activeAttackerId?: string;
  playerSkin: SeedSkin;
  playerRace?: string;
  opponentName: string;
  opponentRace?: string;
  opponentColor?: string;
  opponentAccentColor?: string;
  isHellBattle?: boolean;
  biomeHint?: string;
  opponentHp: number;
  opponentMaxHp: number;
  opponentAttackPower: number;
  isOpponentShaking: boolean;
  isGuardianShieldVisible: boolean;
  strikeRequest: HeroStrikeRequest | null;
  enemyLungeRequest: EnemyLungeRequest | null;
  hitBurst?: HitBurstEffect | null;
  floatingDamages: ArenaFloatingDamage[];
  prefersReducedMotion: boolean;
  onStrikeImpact: (requestId: number) => void;
  onStrikeComplete: (requestId: number) => void;
  onEnemyLungeImpact: (requestId: number) => void;
  onEnemyLungeComplete: (requestId: number) => void;
  onSelectHeroStrike?: (hero: Hero, slotIndex: number) => void;
  onSelectControlledHero?: (heroId: string) => void;
  onGroundClickMove?: (x: number, z: number) => void;
  onEnemyClickAttack?: (
    targetType: 'boss' | 'soldier',
    soldierIndex: number | undefined,
    x: number,
    z: number,
  ) => void;
  onControlledHeroAttackHit?: (
    hero: Hero,
    targetType: 'boss' | 'soldier',
    damage: number,
  ) => void;
  onSoldiersStrikeBoss?: (damage: number) => void;
  onEnemySoldiersStrikeHero?: (heroId: string, damage: number) => void;
  onArmyCountsChange?: (alivePlayer: number, aliveEnemy: number) => void;
  canClickHeroToAttack?: boolean;
  cameraShakeTrigger?: CameraShakeTrigger | null;
  daoCombatMultiplier?: number;
  activeCombatDaoLaw?: DaoLawDefinition | null;
  activeLawIds?: string[];
  evolutionStage?: number;
  population?: number;
  graphicsQuality?: GraphicsQuality;
  thermalPresetId?: ThermalPresetId;
}

export const MAX_VISIBLE_SOLDIERS_PER_SIDE = 16;
const MAX_INSTANCED_SOLDIERS = MAX_VISIBLE_SOLDIERS_PER_SIDE;
const MAX_SOLDIER_SPARKS = 150;
const MAX_HERO_PROJECTILES = 10;
const MAX_AOE_RINGS = 48;
const MAX_RACE_PROJECTILES = 280;
const MAX_FIRE_CONES = 80;
const MAX_FIRE_SMOKE = 96;
const HERO_SOLDIER_MATCH_SCALE = 0.46;
const LEFT_HERO_X = -1.75;
const ENEMY_HOME_X = 2.05;
const ENEMY_STRIKE_FRONT_X = 0.72;
const HERO_COUNTER_TARGET_X = -0.55;
const SLOT_Z_POSITIONS = [-2.2, -1.1, 0, 1.1, 2.2];
const IMPACT_PARTICLE_COUNT = 36;
const CSS_SPARK_VECTORS: ReadonlyArray<{ x: string; y: string }> = [
  { x: '-32px', y: '-26px' },
  { x: '34px', y: '-24px' },
  { x: '-38px', y: '4px' },
  { x: '38px', y: '6px' },
  { x: '-22px', y: '-40px' },
  { x: '22px', y: '-38px' },
];

function sanitizeFiniteNumber(
  value: unknown,
  fallback: number,
  min: number = Number.NEGATIVE_INFINITY,
  max: number = Number.POSITIVE_INFINITY,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function clampEnemySlowMultiplier(value: unknown): number {
  return sanitizeFiniteNumber(value, 1, 0.25, 2);
}

const RARITY_NEON: Record<HeroRarity, string> = {
  common: '#38bdf8',
  rare: '#22d3ee',
  epic: '#c084fc',
  legendary: '#fbbf24',
  mythic: '#fb7185',
};

export interface BattleCameraPreset {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  minDistance: number;
  maxDistance: number;
}

export function computeBattleCameraPreset(aspect: number): BattleCameraPreset {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 9;
  const portraitT = THREE.MathUtils.clamp((1.15 - safeAspect) / (1.15 - 0.56), 0, 1);
  const narrowExtra = Math.max(0, 0.56 - safeAspect);

  const fov = THREE.MathUtils.lerp(41, 52, portraitT);
  const camX = THREE.MathUtils.lerp(-1.1, 0, portraitT);
  const camY = THREE.MathUtils.lerp(9.0, 12.6, portraitT) + narrowExtra * 15;
  const camZ = THREE.MathUtils.lerp(11.2, 16.8, portraitT) + narrowExtra * 25;

  // Frame the central fighting lane cleanly in the unobstructed middle window
  // between the top HP header and bottom skill/retreat dock on vertical screens.
  const targetX = THREE.MathUtils.lerp(0.1, 0, portraitT);
  const targetY = THREE.MathUtils.lerp(0.35, 0.1, portraitT);
  const targetZ = THREE.MathUtils.lerp(0.4, 1.55, portraitT);

  const dist = Math.hypot(camX - targetX, camY - targetY, camZ - targetZ);
  return {
    position: [camX, camY, camZ],
    target: [targetX, targetY, targetZ],
    fov,
    minDistance: 8.5,
    maxDistance: Math.max(30, Math.ceil(dist + 8)),
  };
}

export function computeVisibleArmyCount(count: number): number {
  if (!Number.isFinite(count) || count <= 0) return 0;
  return Math.min(MAX_VISIBLE_SOLDIERS_PER_SIDE, Math.floor(count));
}

export interface ArmySlotCoord {
  x: number;
  z: number;
}

export function buildArmyFormationSlots(
  count: number,
  side: 'player' | 'enemy',
): ArmySlotCoord[] {
  const n = computeVisibleArmyCount(count);
  if (n === 0) return [];
  const rows = n <= 4 ? n : n <= 9 ? 3 : 4;
  const cols = Math.ceil(n / rows);
  const dz = rows > 1 ? Math.min(0.92, 3.4 / (rows - 1)) : 0;
  const dx = cols > 1 ? 0.62 : 0;
  const frontX = side === 'player' ? -2.55 : 2.65;
  const dirSign = side === 'player' ? -1 : 1;

  const slots: ArmySlotCoord[] = [];
  for (let i = 0; i < n; i += 1) {
    const col = Math.floor(i / rows);
    const row = i % rows;
    const rowsInCol = col === cols - 1 ? n - col * rows : rows;
    const staggerZ = cols > 1 && rowsInCol > 1 ? (col % 2 === 1 ? dz * 0.14 : -dz * 0.14) : 0;
    const sx = frontX + dirSign * col * dx;
    const sz = (row - (rowsInCol - 1) / 2) * dz + staggerZ;
    slots.push({ x: sx, z: sz });
  }
  return slots;
}

const _targetVec = new THREE.Vector3();
const _hudAnchorWorld = new THREE.Vector3();
const _hudProjected = new THREE.Vector3();
const _particleDummy = new THREE.Object3D();
const _sparkDummy = new THREE.Object3D();
const _projDummy = new THREE.Object3D();
const _ringDummy = new THREE.Object3D();
const _particleColor = new THREE.Color();
const _lawBurstScratchColor = new THREE.Color();
const _sparkColor = new THREE.Color();
const _particleWhite = new THREE.Color('#ffffff');

// Pre-allocated matrix/quaternion scratchpad for 5-part race InstancedMesh composition & projectiles (zero GC in useFrame)
const _rootPos = new THREE.Vector3();
const _rootEuler = new THREE.Euler();
const _rootQuat = new THREE.Quaternion();
const _localPos = new THREE.Vector3();
const _localEuler = new THREE.Euler();
const _localQuat = new THREE.Quaternion();
const _worldQuat = new THREE.Quaternion();
const _worldScale = new THREE.Vector3();
const _partMat = new THREE.Matrix4();
const _zeroScaleVec = new THREE.Vector3(0, 0, 0);
const _rayNdc = new THREE.Vector2();
const _rayWorldPos = new THREE.Vector3();
const _yAxis = new THREE.Vector3(0, 1, 0);
const _negYAxis = new THREE.Vector3(0, -1, 0);
const _projDirVec = new THREE.Vector3();
const _projQuat = new THREE.Quaternion();
const _projScaleVec = new THREE.Vector3();
const _projPosVec = new THREE.Vector3();
const _projMat = new THREE.Matrix4();
const _smokeDummy = new THREE.Object3D();
const _smokeColor = new THREE.Color();
const _shakeOffset = new THREE.Vector3();
const _arenaBossBtScratch: DungeonBossBlackboard = createDungeonBossBlackboard();

type RaceAttackMode = 'arrow' | 'laser' | 'fire_cone' | 'magic_orb' | 'melee';

interface RaceCombatProfile {
  mode: RaceAttackMode;
  isMelee: boolean;
  isAoe: boolean;
  soldierEngageDist: number;
  heroAttackRange: number;
  attackInterval: number;
}

function getRaceCombatProfile(archetype: RaceArchetype): RaceCombatProfile {
  switch (archetype) {
    case 'elf':
      return {
        mode: 'arrow',
        isMelee: false,
        isAoe: false,
        soldierEngageDist: 3.15,
        heroAttackRange: 3.55,
        attackInterval: 0.85,
      };
    case 'dragon':
      return {
        mode: 'fire_cone',
        isMelee: false,
        isAoe: true,
        soldierEngageDist: 1.55,
        heroAttackRange: 2.05,
        attackInterval: 1.08,
      };
    case 'cyborg':
      return {
        mode: 'laser',
        isMelee: false,
        isAoe: false,
        soldierEngageDist: 2.75,
        heroAttackRange: 3.15,
        attackInterval: 0.9,
      };
    case 'angel':
      return {
        mode: 'magic_orb',
        isMelee: false,
        isAoe: false,
        soldierEngageDist: 2.25,
        heroAttackRange: 2.85,
        attackInterval: 0.95,
      };
    case 'alien':
      return {
        mode: 'magic_orb',
        isMelee: false,
        isAoe: false,
        soldierEngageDist: 2.0,
        heroAttackRange: 2.5,
        attackInterval: 0.92,
      };
    case 'orc':
    case 'human':
    default:
      return {
        mode: 'melee',
        isMelee: true,
        isAoe: false,
        soldierEngageDist: 0.38,
        heroAttackRange: 1.05,
        attackInterval: 0.96,
      };
  }
}

interface ArenaSimBridge {
  groundMesh: THREE.Mesh | null;
  bossGroup: THREE.Group | null;
  isEnemyBossAlive: boolean;
  enemyBuf: ArmyBuffers | null;
  enemyHitMeshes: Array<THREE.InstancedMesh | null>;
  heroGroups: Record<string, THREE.Group | null>;
  deadHeroIds: Set<string>;
  enemySlowMultiplier: number;
  triggerHeroStrikeEffect:
    | ((
        originX: number,
        originZ: number,
        targetX: number,
        targetZ: number,
        heroPower: number,
        heroClassKey: BattleHeroClassKey,
        aoeRadius: number,
        maxTargets: number,
      ) => void)
    | null;
  triggerRaceAttackEffect:
    | ((
        archetype: RaceArchetype,
        side: 'player' | 'enemy',
        originX: number,
        originY: number,
        originZ: number,
        targetX: number,
        targetY: number,
        targetZ: number,
        power: number,
        isHeroScale?: boolean,
      ) => void)
    | null;
  spawnImpactSparks:
    | ((x: number, y: number, z: number, colorHex: string, count?: number, scale?: number) => void)
    | null;
  spawnCombatVfxBurst:
    | ((
        kind: CombatVfxKind,
        x: number,
        y: number,
        z: number,
        colorHex?: string,
        intensity?: number,
      ) => void)
    | null;
  damagePlayerSoldiers:
    | ((x: number, z: number, radius: number, maxHits: number, damage: number) => void)
    | null;
  triggerCameraShake: ((intensity?: number, duration?: number) => void) | null;
}

interface RaceArmyPalette {
  body: string;
  bodyEmissive?: string;
  bodyEmissiveIntensity?: number;
  bodyMetalness: number;
  bodyRoughness: number;
  head: string;
  headMetalness: number;
  headRoughness: number;
  limb: string;
  limbEmissive?: string;
  limbEmissiveIntensity?: number;
  limbMetalness: number;
  limbRoughness: number;
  leg?: string;
  legMetalness?: number;
  legRoughness?: number;
  weapon?: string;
  weaponEmissive?: string;
  weaponEmissiveIntensity?: number;
  weaponMetalness?: number;
  weaponRoughness?: number;
  crest: string;
  crestEmissive?: string;
  crestEmissiveIntensity?: number;
  crestMetalness: number;
  crestRoughness: number;
}

function resolveRaceArmyPalette(
  archetype: RaceArchetype,
  side: 'player' | 'enemy',
  fallbackPrimary: string,
): RaceArmyPalette {
  const isEnemy = side === 'enemy';
  switch (archetype) {
    case 'angel':
      return isEnemy
        ? {
            body: '#fee2e2',
            bodyMetalness: 0.15,
            bodyRoughness: 0.38,
            head: '#fecaca',
            headMetalness: 0.12,
            headRoughness: 0.4,
            limb: '#fda4af',
            limbEmissive: '#e11d48',
            limbEmissiveIntensity: 0.45,
            limbMetalness: 0.15,
            limbRoughness: 0.35,
            crest: '#fb7185',
            crestEmissive: '#f43f5e',
            crestEmissiveIntensity: 1.2,
            crestMetalness: 0.7,
            crestRoughness: 0.2,
          }
        : {
            body: '#f8fafc',
            bodyMetalness: 0.15,
            bodyRoughness: 0.35,
            head: '#fef3c7',
            headMetalness: 0.1,
            headRoughness: 0.4,
            limb: '#fef08a',
            limbEmissive: '#fbbf24',
            limbEmissiveIntensity: 0.42,
            limbMetalness: 0.2,
            limbRoughness: 0.32,
            crest: '#fbbf24',
            crestEmissive: '#f59e0b',
            crestEmissiveIntensity: 1.25,
            crestMetalness: 0.85,
            crestRoughness: 0.2,
          };
    case 'dragon':
      return isEnemy
        ? {
            body: '#b91c1c',
            bodyMetalness: 0.35,
            bodyRoughness: 0.45,
            head: '#991b1b',
            headMetalness: 0.35,
            headRoughness: 0.42,
            limb: '#fb923c',
            limbEmissive: '#ea580c',
            limbEmissiveIntensity: 0.4,
            limbMetalness: 0.25,
            limbRoughness: 0.4,
            crest: '#dc2626',
            crestMetalness: 0.3,
            crestRoughness: 0.48,
          }
        : {
            body: '#7c3aed',
            bodyMetalness: 0.32,
            bodyRoughness: 0.45,
            head: '#6d28d9',
            headMetalness: 0.35,
            headRoughness: 0.4,
            limb: '#f97316',
            limbEmissive: '#ea580c',
            limbEmissiveIntensity: 0.38,
            limbMetalness: 0.25,
            limbRoughness: 0.4,
            crest: '#a855f7',
            crestMetalness: 0.3,
            crestRoughness: 0.48,
          };
    case 'cyborg':
      return isEnemy
        ? {
            body: '#7f1d1d',
            bodyMetalness: 0.88,
            bodyRoughness: 0.22,
            head: '#991b1b',
            headMetalness: 0.9,
            headRoughness: 0.18,
            limb: '#f43f5e',
            limbEmissive: '#e11d48',
            limbEmissiveIntensity: 0.65,
            limbMetalness: 0.82,
            limbRoughness: 0.25,
            crest: '#fb7185',
            crestEmissive: '#ff2a55',
            crestEmissiveIntensity: 1.6,
            crestMetalness: 0.3,
            crestRoughness: 0.15,
          }
        : {
            body: '#94a3b8',
            bodyMetalness: 0.88,
            bodyRoughness: 0.2,
            head: '#cbd5e1',
            headMetalness: 0.92,
            headRoughness: 0.16,
            limb: '#38bdf8',
            limbEmissive: '#0284c7',
            limbEmissiveIntensity: 0.55,
            limbMetalness: 0.82,
            limbRoughness: 0.24,
            crest: '#22d3ee',
            crestEmissive: '#06b6d4',
            crestEmissiveIntensity: 1.6,
            crestMetalness: 0.3,
            crestRoughness: 0.15,
          };
    case 'alien':
      return isEnemy
        ? {
            body: '#be123c',
            bodyMetalness: 0.22,
            bodyRoughness: 0.36,
            head: '#fda4af',
            headMetalness: 0.18,
            headRoughness: 0.32,
            limb: '#fb7185',
            limbEmissive: '#f43f5e',
            limbEmissiveIntensity: 0.75,
            limbMetalness: 0.15,
            limbRoughness: 0.3,
            crest: '#f43f5e',
            crestEmissive: '#e11d48',
            crestEmissiveIntensity: 1.15,
            crestMetalness: 0.2,
            crestRoughness: 0.25,
          }
        : {
            body: '#10b981',
            bodyMetalness: 0.22,
            bodyRoughness: 0.35,
            head: '#a3e635',
            headMetalness: 0.18,
            headRoughness: 0.32,
            limb: '#bef264',
            limbEmissive: '#84cc16',
            limbEmissiveIntensity: 0.75,
            limbMetalness: 0.15,
            limbRoughness: 0.3,
            crest: '#22c55e',
            crestEmissive: '#16a34a',
            crestEmissiveIntensity: 1.15,
            crestMetalness: 0.2,
            crestRoughness: 0.25,
          };
    case 'orc':
      return isEnemy
        ? {
            body: '#991b1b',
            bodyMetalness: 0.15,
            bodyRoughness: 0.78,
            head: '#ef4444',
            headMetalness: 0.12,
            headRoughness: 0.72,
            limb: '#450a0a',
            limbMetalness: 0.45,
            limbRoughness: 0.6,
            crest: '#fef3c7',
            crestMetalness: 0.2,
            crestRoughness: 0.5,
          }
        : {
            body: '#15803d',
            bodyMetalness: 0.15,
            bodyRoughness: 0.76,
            head: '#4ade80',
            headMetalness: 0.12,
            headRoughness: 0.7,
            limb: '#78350f',
            limbMetalness: 0.42,
            limbRoughness: 0.58,
            crest: '#fef3c7',
            crestMetalness: 0.2,
            crestRoughness: 0.5,
          };
    case 'elf':
      return isEnemy
        ? {
            body: '#be123c',
            bodyMetalness: 0.28,
            bodyRoughness: 0.44,
            head: '#fecdd3',
            headMetalness: 0.12,
            headRoughness: 0.45,
            limb: '#fb7185',
            limbMetalness: 0.35,
            limbRoughness: 0.38,
            crest: '#fbbf24',
            crestEmissive: '#d97706',
            crestEmissiveIntensity: 0.55,
            crestMetalness: 0.7,
            crestRoughness: 0.25,
          }
        : {
            body: '#059669',
            bodyMetalness: 0.28,
            bodyRoughness: 0.44,
            head: '#fef08a',
            headMetalness: 0.12,
            headRoughness: 0.45,
            limb: '#fde047',
            limbMetalness: 0.35,
            limbRoughness: 0.38,
            crest: '#fbbf24',
            crestEmissive: '#eab308',
            crestEmissiveIntensity: 0.6,
            crestMetalness: 0.72,
            crestRoughness: 0.25,
          };
    default:
      return isEnemy
        ? {
            body: '#dc2626',
            bodyMetalness: 0.45,
            bodyRoughness: 0.45,
            head: '#7f1d1d',
            headMetalness: 0.65,
            headRoughness: 0.35,
            limb: '#991b1b',
            limbMetalness: 0.55,
            limbRoughness: 0.4,
            crest: '#f43f5e',
            crestMetalness: 0.4,
            crestRoughness: 0.38,
          }
        : {
            body: fallbackPrimary || '#3b82f6',
            bodyMetalness: 0.45,
            bodyRoughness: 0.45,
            head: '#e2e8f0',
            headMetalness: 0.68,
            headRoughness: 0.32,
            limb: '#cbd5e1',
            limbMetalness: 0.6,
            limbRoughness: 0.36,
            crest: '#fbbf24',
            crestMetalness: 0.5,
            crestRoughness: 0.32,
          };
  }
}

const _tintColorScratchA = new THREE.Color();
const _tintColorScratchB = new THREE.Color();

function tintColor(hex: string, targetHex: string, amount: number): string {
  try {
    return `#${_tintColorScratchA.set(hex).lerp(_tintColorScratchB.set(targetHex), amount).getHexString()}`;
  } catch {
    return targetHex;
  }
}

function resolveClassKey(heroClass: string): BattleHeroClassKey {
  if (heroClass.includes('جنگجو')) return 'warrior';
  if (heroClass.includes('جادوگر')) return 'mage';
  if (heroClass.includes('محافظ')) return 'guardian';
  return 'researcher';
}

/**
 * Procedural Studio Environment (Zero external HDR/network requests)
 */
const ProceduralArenaEnvironment: React.FC = () => {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    return () => {
      scene.environment = null;
      envTarget.dispose();
    };
  }, [gl, scene]);

  return null;
};

function terrainHeightAt(x: number, z: number): number {
  const ox = Math.max(0, Math.abs(x) - 7.15);
  const oz = Math.max(0, Math.abs(z) - 3.55);
  const outsideDist = Math.hypot(ox, oz);

  // Micro stone relief inside combat zone so soldiers/heroes remain grounded cleanly
  const microRelief =
    (Math.sin(x * 1.15) * Math.cos(z * 1.35) * 0.5 +
      Math.sin(x * 2.4 + z * 1.9) * 0.3) *
    0.012;

  if (outsideDist <= 0) {
    return microRelief;
  }

  // Rolling jagged hills rising organically around the battle valley
  const hillRamp = Math.min(3.4, Math.pow(outsideDist, 1.18) * 0.24);
  const ridgeNoise =
    Math.sin(x * 0.42 + 0.7) * Math.cos(z * 0.48 - 0.3) * 0.48 +
    Math.sin(x * 0.95 - z * 0.78) * 0.24 +
    Math.cos(x * 1.6 + z * 1.4) * 0.1;

  return hillRamp + Math.max(-0.1, ridgeNoise * Math.min(1, outsideDist * 0.45));
}

/**
 * Cosmic Dusk Gradient Skybox + Twinkling Starfield (Zero external assets)
 */
const ArenaSkyAndStars: React.FC<{ prefersReducedMotion: boolean }> = ({
  prefersReducedMotion,
}) => {
  const skyUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
    }),
    [],
  );

  const starData = useMemo(() => {
    const count = 480;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const sizes = new Float32Array(count);

    const palette = [
      new THREE.Color('#f8fafc'),
      new THREE.Color('#bae6fd'),
      new THREE.Color('#fde68a'),
      new THREE.Color('#e9d5ff'),
      new THREE.Color('#fecdd3'),
    ];

    // Deterministic pseudo-random helper so sky stars are stable across renders
    let seed = 1337;
    const nextRand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < count; i += 1) {
      const theta = nextRand() * Math.PI * 2;
      const phi = Math.acos(0.06 + nextRand() * 0.94); // Mostly upper hemisphere
      const radius = 38 + nextRand() * 9;

      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.cos(phi);
      positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

      const col = palette[Math.floor(nextRand() * palette.length)];
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;

      phases[i] = nextRand() * Math.PI * 2;
      sizes[i] = 1.4 + nextRand() * 2.6;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uReducedMotion: { value: prefersReducedMotion ? 1.0 : 0.0 },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aPhase;
        attribute float aSize;
        uniform float uTime;
        uniform float uReducedMotion;
        varying vec3 vColor;
        varying float vTwinkle;

        void main() {
          vColor = aColor;
          float wave = 0.55 + 0.45 * sin(uTime * (1.8 + mod(aPhase, 1.7)) + aPhase * 3.0);
          vTwinkle = mix(wave, 0.85, uReducedMotion);
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * (210.0 / max(10.0, -mvPosition.z)) * (0.78 + 0.4 * vTwinkle);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vTwinkle;

        void main() {
          vec2 cxy = 2.0 * gl_PointCoord - 1.0;
          float r2 = dot(cxy, cxy);
          if (r2 > 1.0) discard;
          float glow = pow(1.0 - r2, 2.2);
          gl_FragColor = vec4(vColor, glow * vTwinkle);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    return { geo, mat };
  }, [prefersReducedMotion]);

  useEffect(() => {
    return () => {
      starData.geo.dispose();
      starData.mat.dispose();
    };
  }, [starData]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    skyUniforms.uTime.value = t;
    starData.mat.uniforms.uTime.value = t;
  });

  return (
    <group>
      {/* Cosmic Twilight & Sunset Horizon Gradient Skybox */}
      <mesh frustumCulled={false} renderOrder={-10}>
        <sphereGeometry args={[52, 32, 24]} />
        <shaderMaterial
          side={THREE.BackSide}
          depthWrite={false}
          uniforms={skyUniforms}
          vertexShader={`
            varying vec3 vWorldDir;
            void main() {
              vWorldDir = normalize(position);
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `}
          fragmentShader={`
            varying vec3 vWorldDir;
            uniform float uTime;

            void main() {
              float h = clamp(vWorldDir.y, -0.2, 1.0);
              vec3 nadir = vec3(0.03, 0.02, 0.06);
              vec3 horizonSunset = vec3(0.46, 0.16, 0.14);
              vec3 midTwilight = vec3(0.11, 0.07, 0.22);
              vec3 galaxyZenith = vec3(0.02, 0.03, 0.09);

              vec3 col = mix(nadir, horizonSunset, smoothstep(-0.15, 0.06, h));
              col = mix(col, midTwilight, smoothstep(0.05, 0.34, h));
              col = mix(col, galaxyZenith, smoothstep(0.32, 0.88, h));

              // Subtle warm sunset glow band & galactic nebula shimmer
              float horizonBand = exp(-pow((h - 0.03) * 7.5, 2.0));
              float sunDir = max(0.0, dot(normalize(vec2(vWorldDir.x, vWorldDir.z)), normalize(vec2(-0.6, -0.8))));
              col += vec3(0.55, 0.22, 0.08) * horizonBand * (0.35 + 0.65 * pow(sunDir, 2.0));

              float nebula = sin(vWorldDir.x * 4.5 + uTime * 0.03) * cos(vWorldDir.z * 3.8 - vWorldDir.y * 2.5);
              col += vec3(0.08, 0.04, 0.15) * smoothstep(0.15, 0.85, h) * max(0.0, nebula) * 0.55;

              gl_FragColor = vec4(col, 1.0);
            }
          `}
        />
      </mesh>

      {/* Procedural Twinkling Starfield */}
      <points geometry={starData.geo} material={starData.mat} frustumCulled={false} />
    </group>
  );
};

interface BoulderSpec {
  x: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  ry: number;
  rz: number;
  tint: string;
}

interface DeadTreeSpec {
  x: number;
  z: number;
  scale: number;
  ry: number;
  lean: number;
}

// Keep boulders strictly along the back horizon and far flanks so the +Z camera
// has a 100% unobstructed view of the central fighting lane on mobile and desktop.
const PERIMETER_BOULDERS: ReadonlyArray<BoulderSpec> = [
  { x: -8.6, z: -4.6, sx: 1.05, sy: 0.72, sz: 0.9, ry: 0.4, rz: 0.12, tint: '#282d3a' },
  { x: -4.8, z: -5.0, sx: 0.92, sy: 0.65, sz: 0.85, ry: 1.2, rz: -0.08, tint: '#222632' },
  { x: -0.8, z: -5.4, sx: 1.18, sy: 0.8, sz: 0.95, ry: 2.1, rz: 0.1, tint: '#2e3342' },
  { x: 3.6, z: -5.0, sx: 1.05, sy: 0.72, sz: 0.9, ry: 0.85, rz: -0.14, tint: '#252a36' },
  { x: 8.6, z: -4.5, sx: 1.2, sy: 0.86, sz: 1.0, ry: 2.6, rz: -0.1, tint: '#202430' },
  { x: -9.3, z: -0.9, sx: 1.1, sy: 0.82, sz: 1.0, ry: 0.9, rz: 0.15, tint: '#252a36' },
  { x: 9.4, z: -0.7, sx: 1.15, sy: 0.84, sz: 1.02, ry: 1.4, rz: 0.11, tint: '#232834' },
  { x: 0.0, z: -7.2, sx: 1.75, sy: 1.15, sz: 1.25, ry: 1.5, rz: 0.06, tint: '#202430' },
];

const PERIMETER_DEAD_TREES: ReadonlyArray<DeadTreeSpec> = [
  { x: -8.2, z: -5.1, scale: 0.96, ry: 0.45, lean: 0.08 },
  { x: -3.2, z: -5.45, scale: 0.88, ry: 2.1, lean: -0.06 },
  { x: 2.4, z: -5.35, scale: 0.94, ry: 3.4, lean: -0.09 },
  { x: 8.4, z: -4.95, scale: 0.98, ry: 5.1, lean: 0.07 },
];

const DeadTreeProp: React.FC<{ spec: DeadTreeSpec }> = ({ spec }) => {
  const groundY = useMemo(() => terrainHeightAt(spec.x, spec.z) - 0.06, [spec.x, spec.z]);

  return (
    <group
      position={[spec.x, groundY, spec.z]}
      rotation={[0, spec.ry, spec.lean]}
      scale={spec.scale}
    >
      {/* Flared dead root base */}
      <mesh position={[0, 0.16, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.14, 0.24, 0.34, 7]} />
        <meshStandardMaterial color="#231b18" roughness={0.95} metalness={0.04} />
      </mesh>
      {/* Main gnarled trunk */}
      <mesh position={[0.03, 0.95, 0]} rotation={[0.04, 0, -0.06]} castShadow receiveShadow>
        <cylinderGeometry args={[0.075, 0.145, 1.38, 7]} />
        <meshStandardMaterial color="#2d231f" roughness={0.93} metalness={0.05} />
      </mesh>
      {/* Upper crooked crown spire */}
      <mesh position={[0.12, 1.72, 0.04]} rotation={[0.16, 0.2, -0.26]} castShadow>
        <cylinderGeometry args={[0.025, 0.07, 0.65, 6]} />
        <meshStandardMaterial color="#352a25" roughness={0.92} metalness={0.04} />
      </mesh>
      {/* Primary left dead branch */}
      <mesh position={[-0.24, 1.24, 0.08]} rotation={[0.25, 0.1, 0.82]} castShadow>
        <cylinderGeometry args={[0.024, 0.058, 0.72, 6]} />
        <meshStandardMaterial color="#2c221e" roughness={0.94} metalness={0.04} />
      </mesh>
      {/* Sub-twig on left branch */}
      <mesh position={[-0.48, 1.54, 0.18]} rotation={[0.38, 0, 0.35]} castShadow>
        <cylinderGeometry args={[0.01, 0.026, 0.38, 5]} />
        <meshStandardMaterial color="#382c27" roughness={0.92} />
      </mesh>
      {/* Primary right dead branch */}
      <mesh position={[0.26, 1.38, -0.1]} rotation={[-0.28, 0.2, -0.78]} castShadow>
        <cylinderGeometry args={[0.02, 0.052, 0.68, 6]} />
        <meshStandardMaterial color="#2a201c" roughness={0.94} metalness={0.04} />
      </mesh>
      {/* Back gnarled limb */}
      <mesh position={[-0.08, 1.48, -0.22]} rotation={[-0.78, 0.15, 0.22]} castShadow>
        <cylinderGeometry args={[0.014, 0.04, 0.54, 5]} />
        <meshStandardMaterial color="#332823" roughness={0.93} />
      </mesh>
    </group>
  );
};

interface ArenaPlatformProps {
  playerColor: string;
  opponentColor?: string;
  bridgeRef: React.MutableRefObject<ArenaSimBridge>;
  battleBiome: BattlefieldBiomeId;
}

const ArenaPlatform: React.FC<ArenaPlatformProps> = ({
  playerColor,
  opponentColor = '#ef4444',
  bridgeRef,
  battleBiome,
}) => {
  const pbrTex = useMemo(() => getCachedBattlefieldTextures(battleBiome), [battleBiome]);
  const contactShadowTex = useMemo(() => getCachedContactShadowTexture(), []);
  const atmo = BATTLEFIELD_ATMOSPHERES[battleBiome];
  const padColor = useMemo(() => tintColor(playerColor, '#10b981', 0.45), [playerColor]);
  const enemyPadColor = useMemo(() => tintColor(opponentColor, '#ef4444', 0.45), [opponentColor]);
  const groundRef = useRef<THREE.Mesh>(null);

  // Uneven rocky & dark mossy combat floor PlaneGeometry (Raycaster-clickable)
  const combatTerrainGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(14.4, 7.4, 48, 26);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const slateDark = new THREE.Color('#191e28');
    const mossDark = new THREE.Color('#1b2622');
    const basaltMid = new THREE.Color('#242936');
    const c = new THREE.Color();

    for (let i = 0; i < pos.count; i += 1) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const vy =
        (Math.sin(vx * 1.15) * Math.cos(vz * 1.35) * 0.5 +
          Math.sin(vx * 2.4 + vz * 1.9) * 0.3) *
          0.011 +
        0.008;
      pos.setY(i, vy);

      const mossBlend = THREE.MathUtils.clamp(
        0.5 + 0.5 * Math.sin(vx * 0.65 - vz * 0.85),
        0,
        1,
      );
      c.copy(slateDark).lerp(mossDark, mossBlend * 0.72);
      if (Math.abs(vx) > 5.4 || Math.abs(vz) > 2.8) {
        c.lerp(basaltMid, 0.42);
      }
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }, []);

  // Extended surrounding rugged mountain valley terrain (eliminates floating void)
  const outerValleyGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(46, 36, 72, 56);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const deepStone = new THREE.Color('#141822');
    const darkMoss = new THREE.Color('#18241e');
    const highlandSlate = new THREE.Color('#282e3d');
    const c = new THREE.Color();

    for (let i = 0; i < pos.count; i += 1) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const isInsideCombat = Math.abs(vx) < 7.0 && Math.abs(vz) < 3.5;
      const vy = isInsideCombat ? -0.06 : terrainHeightAt(vx, vz) - 0.03;
      pos.setY(i, vy);

      const ridgeT = THREE.MathUtils.clamp(vy / 2.4, 0, 1);
      const mossT = THREE.MathUtils.clamp(0.5 + 0.5 * Math.cos(vx * 0.5 + vz * 0.6), 0, 1);
      c.copy(deepStone).lerp(darkMoss, mossT * 0.65).lerp(highlandSlate, ridgeT * 0.75);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      combatTerrainGeo.dispose();
      outerValleyGeo.dispose();
    };
  }, [combatTerrainGeo, outerValleyGeo]);

  useEffect(() => {
    bridgeRef.current.groundMesh = groundRef.current;
    return () => {
      if (bridgeRef.current.groundMesh === groundRef.current) {
        bridgeRef.current.groundMesh = null;
      }
    };
  }, [bridgeRef]);

  return (
    <group>
      {/* Extended Displaced Valley Terrain surrounding the combat arena */}
      <mesh geometry={outerValleyGeo} receiveShadow>
        <meshStandardMaterial
          vertexColors
          roughness={0.95}
          metalness={0.05}
          flatShading
        />
      </mesh>

      {/* Grounded PBR Biome Combat Terrain with Procedural Soil/Stone/Basalt Albedo & Bump */}
      <mesh ref={groundRef} geometry={combatTerrainGeo} receiveShadow>
        <meshStandardMaterial
          color={atmo.groundTint}
          map={pbrTex?.map ?? null}
          bumpMap={pbrTex?.bumpMap ?? null}
          bumpScale={0.06}
          vertexColors
          roughness={0.9}
          metalness={0.06}
        />
      </mesh>

      {/* Flanking Timber Barricades & Grounded War Banners for Realistic Battlefield Framing */}
      {BATTLEFIELD_BARRICADE_PROPS.map((prop, idx) => (
        <group
          key={`barricade_${idx}`}
          position={[prop.x, terrainHeightAt(prop.x, prop.z) + 0.22, prop.z]}
          rotation={[0, prop.rotY, 0]}
          scale={prop.scale}
        >
          <mesh rotation={[0, 0, 0.28]}>
            <boxGeometry args={[0.92, 0.14, 0.14]} />
            <meshStandardMaterial color={atmo.barricadeWood} roughness={0.92} />
          </mesh>
          <mesh position={[-0.28, 0.06, 0]} rotation={[0.35, 0, -0.18]}>
            <cylinderGeometry args={[0.045, 0.06, 0.62, 6]} />
            <meshStandardMaterial color={atmo.barricadeWood} roughness={0.94} />
          </mesh>
          <mesh position={[0.28, 0.06, 0]} rotation={[-0.35, 0, 0.18]}>
            <cylinderGeometry args={[0.045, 0.06, 0.62, 6]} />
            <meshStandardMaterial color={atmo.barricadeWood} roughness={0.94} />
          </mesh>
        </group>
      ))}
      {BATTLEFIELD_BANNER_PROPS.map((b, idx) => (
        <group
          key={`war_banner_${idx}`}
          position={[b.x, terrainHeightAt(b.x, b.z), b.z]}
          rotation={[0, b.rotY, 0]}
          scale={b.scale}
        >
          <mesh position={[0, 0.88, 0]}>
            <cylinderGeometry args={[0.032, 0.042, 1.76, 6]} />
            <meshStandardMaterial color="#4a3728" roughness={0.85} />
          </mesh>
          <mesh position={[0.24, 1.42, 0]}>
            <boxGeometry args={[0.48, 0.34, 0.025]} />
            <meshStandardMaterial
              color={b.side === 'player' ? playerColor : opponentColor}
              roughness={0.75}
            />
          </mesh>
        </group>
      ))}
      {/* Grounded Contact-Shadow Decals under Hero & Boss Slots (0 shadow-map cost) */}
      {contactShadowTex &&
        SLOT_Z_POSITIONS.map((zPos, idx) => (
          <mesh
            key={`hero_shadow_${idx}`}
            position={[LEFT_HERO_X, 0.028, zPos]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <planeGeometry args={[0.85, 0.85]} />
            <meshBasicMaterial
              map={contactShadowTex}
              transparent
              opacity={0.78}
              depthWrite={false}
            />
          </mesh>
        ))}
      {contactShadowTex && (
        <mesh position={[ENEMY_HOME_X, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.65, 1.65]} />
          <meshBasicMaterial
            map={contactShadowTex}
            transparent
            opacity={0.82}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Subtle center battle divider line */}
      <mesh position={[0, 0.021, 0]}>
        <boxGeometry args={[0.04, 0.008, 5.8]} />
        <meshStandardMaterial
          color="#fbbf24"
          emissive="#f59e0b"
          emissiveIntensity={0.24}
          roughness={0.5}
          transparent
          opacity={0.55}
        />
      </mesh>

      {/* Subtle flush hero slot stone pads */}
      {SLOT_Z_POSITIONS.map((zPos, idx) => (
        <mesh key={`hero_pad_${idx}`} position={[LEFT_HERO_X, 0.02, zPos]} receiveShadow>
          <cylinderGeometry args={[0.26, 0.3, 0.014, 18]} />
          <meshStandardMaterial
            color="#15202e"
            emissive={padColor}
            emissiveIntensity={0.18}
            roughness={0.72}
            metalness={0.18}
          />
        </mesh>
      ))}

      {/* Subtle right enemy boss stone dais */}
      <mesh position={[ENEMY_HOME_X, 0.021, 0]} receiveShadow>
        <cylinderGeometry args={[0.52, 0.6, 0.018, 22]} />
        <meshStandardMaterial
          color="#2a121b"
          emissive={enemyPadColor}
          emissiveIntensity={0.24}
          roughness={0.64}
          metalness={0.2}
        />
      </mesh>

      {/* Rear Horizon & Flank Perimeter Boulders (DodecahedronGeometry) */}
      {PERIMETER_BOULDERS.map((b, idx) => {
        const by = terrainHeightAt(b.x, b.z) + b.sy * 0.34 - 0.14;
        return (
          <group
            key={`boulder_${idx}`}
            position={[b.x, by, b.z]}
            rotation={[0.08 * (idx % 3), b.ry, b.rz]}
          >
            <mesh scale={[b.sx, b.sy, b.sz]} castShadow receiveShadow>
              <dodecahedronGeometry args={[0.62, 0]} />
              <meshStandardMaterial
                color={b.tint}
                roughness={0.9}
                metalness={0.1}
                flatShading
              />
            </mesh>
            <mesh
              position={[b.sx * 0.42, -b.sy * 0.16, b.sz * 0.32]}
              rotation={[0.4, b.ry + 0.9, -0.3]}
              scale={[b.sx * 0.56, b.sy * 0.52, b.sz * 0.56]}
              castShadow
              receiveShadow
            >
              <dodecahedronGeometry args={[0.54, 0]} />
              <meshStandardMaterial
                color="#1c202b"
                roughness={0.93}
                metalness={0.08}
                flatShading
              />
            </mesh>
          </group>
        );
      })}

      {/* Rear Horizon Dead Trees framing the arena without blocking the camera */}
      {PERIMETER_DEAD_TREES.map((tree, idx) => (
        <DeadTreeProp key={`dead_tree_${idx}`} spec={tree} />
      ))}

      {/* 2 Rear Corner Rune Monoliths */}
      {[
        [-7.35, -3.75],
        [7.35, -3.75],
      ].map(([cx, cz], i) => {
        const isEnemySide = cx > 0;
        const glow = isEnemySide ? '#fb7185' : '#34d399';
        const baseY = terrainHeightAt(cx, cz);
        return (
          <group key={`pillar_${i}`} position={[cx, baseY, cz]}>
            <mesh position={[0, 0.3, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.16, 0.23, 0.62, 6]} />
              <meshStandardMaterial color="#1f2536" roughness={0.84} metalness={0.18} flatShading />
            </mesh>
            <mesh position={[0, 0.72, 0]}>
              <octahedronGeometry args={[0.11, 0]} />
              <meshStandardMaterial
                color={glow}
                emissive={glow}
                emissiveIntensity={0.95}
                roughness={0.25}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};

interface ArmyClashSimulationProps {
  squad: Hero[];
  playerCount: number;
  enemyCount: number;
  playerArchetype: RaceArchetype;
  enemyArchetype: RaceArchetype;
  playerPrimaryColor: string;
  enemyPrimaryColor: string;
  isBattleActive: boolean;
  isEnemyBossAlive: boolean;
  battleOutcome: 'VICTORY' | 'DEFEAT' | null;
  battleResetKey: number;
  strikeRequest: HeroStrikeRequest | null;
  prefersReducedMotion: boolean;
  bridgeRef: React.MutableRefObject<ArenaSimBridge>;
  onSoldiersStrikeBoss?: (damage: number) => void;
  onEnemySoldiersStrikeHero?: (heroId: string, damage: number) => void;
  onArmyCountsChange?: (alivePlayer: number, aliveEnemy: number) => void;
  daoCombatMultiplier?: number;
  lawVisualProfile?: LawVisualProfile;
  thermalPresetId?: ThermalPresetId;
}

const SOLDIER_STATE_MOVING = 0;
const SOLDIER_STATE_ENGAGED = 1;
const SOLDIER_STATE_DYING = 2;
const SOLDIER_STATE_DEAD = 3;

const ENGAGE_DISTANCE = 0.36;
const SOLDIER_MARCH_SPEED = 0.85;
const SOLDIER_ATTACK_INTERVAL = 1.0;

interface ArmyBuffers {
  count: number;
  x: Float32Array;
  z: Float32Array;
  homeX: Float32Array;
  homeZ: Float32Array;
  phase: Float32Array;
  hp: Float32Array;
  state: Uint8Array;
  targetIdx: Int32Array;
  attackTimer: Float32Array;
  shakeTimer: Float32Array;
  lungeTimer: Float32Array;
  facingYaw: Float32Array;
  deathScale: Float32Array;
}

interface SparkBuffers {
  cursor: number;
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  vz: Float32Array;
  life: Float32Array;
  maxLife: Float32Array;
  scale: Float32Array;
  dirtyColor: boolean;
}

interface ProjectileBuffers {
  active: Uint8Array;
  startX: Float32Array;
  startY: Float32Array;
  startZ: Float32Array;
  endX: Float32Array;
  endY: Float32Array;
  endZ: Float32Array;
  progress: Float32Array;
  duration: Float32Array;
  damage: Float32Array;
  aoeRadius: Float32Array;
  maxTargets: Uint8Array;
  colorHex: string[];
  cursor: number;
}

interface AoeRingBuffers {
  active: Uint8Array;
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  life: Float32Array;
  maxLife: Float32Array;
  maxRadius: Float32Array;
  colorHex: string[];
  cursor: number;
}

const RACE_PROJ_ARROW = 0;
const RACE_PROJ_LASER = 1;
const RACE_PROJ_ORB = 2;

const TARGET_SOLDIER = 0;
const TARGET_BOSS = 1;
const TARGET_HERO = 2;
const TARGET_VISUAL_ONLY = 3;

interface RaceProjectileBuffers {
  active: Uint8Array;
  kind: Uint8Array;
  side: Uint8Array; // 0 = player, 1 = enemy
  targetKind: Uint8Array;
  targetIdx: Int32Array;
  targetHeroId: string[];
  startX: Float32Array;
  startY: Float32Array;
  startZ: Float32Array;
  endX: Float32Array;
  endY: Float32Array;
  endZ: Float32Array;
  progress: Float32Array;
  duration: Float32Array;
  arcHeight: Float32Array;
  damage: Float32Array;
  scale: Float32Array;
  colorHex: string[];
  cursor: number;
}

interface FireConeBuffers {
  active: Uint8Array;
  originX: Float32Array;
  originY: Float32Array;
  originZ: Float32Array;
  dirX: Float32Array;
  dirZ: Float32Array;
  length: Float32Array;
  radius: Float32Array;
  life: Float32Array;
  maxLife: Float32Array;
  colorHex: string[];
  cursor: number;
}

interface FireSmokeBuffers {
  cursor: number;
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  vz: Float32Array;
  life: Float32Array;
  maxLife: Float32Array;
  scale: Float32Array;
  dirtyColor: boolean;
}

function createSparkBuffers(): SparkBuffers {
  return {
    cursor: 0,
    x: new Float32Array(MAX_SOLDIER_SPARKS),
    y: new Float32Array(MAX_SOLDIER_SPARKS),
    z: new Float32Array(MAX_SOLDIER_SPARKS),
    vx: new Float32Array(MAX_SOLDIER_SPARKS),
    vy: new Float32Array(MAX_SOLDIER_SPARKS),
    vz: new Float32Array(MAX_SOLDIER_SPARKS),
    life: new Float32Array(MAX_SOLDIER_SPARKS),
    maxLife: new Float32Array(MAX_SOLDIER_SPARKS),
    scale: new Float32Array(MAX_SOLDIER_SPARKS),
    dirtyColor: false,
  };
}

function createProjectileBuffers(): ProjectileBuffers {
  return {
    active: new Uint8Array(MAX_HERO_PROJECTILES),
    startX: new Float32Array(MAX_HERO_PROJECTILES),
    startY: new Float32Array(MAX_HERO_PROJECTILES),
    startZ: new Float32Array(MAX_HERO_PROJECTILES),
    endX: new Float32Array(MAX_HERO_PROJECTILES),
    endY: new Float32Array(MAX_HERO_PROJECTILES),
    endZ: new Float32Array(MAX_HERO_PROJECTILES),
    progress: new Float32Array(MAX_HERO_PROJECTILES),
    duration: new Float32Array(MAX_HERO_PROJECTILES),
    damage: new Float32Array(MAX_HERO_PROJECTILES),
    aoeRadius: new Float32Array(MAX_HERO_PROJECTILES),
    maxTargets: new Uint8Array(MAX_HERO_PROJECTILES),
    colorHex: new Array<string>(MAX_HERO_PROJECTILES).fill('#fbbf24'),
    cursor: 0,
  };
}

function createAoeRingBuffers(): AoeRingBuffers {
  return {
    active: new Uint8Array(MAX_AOE_RINGS),
    x: new Float32Array(MAX_AOE_RINGS),
    y: new Float32Array(MAX_AOE_RINGS),
    z: new Float32Array(MAX_AOE_RINGS),
    life: new Float32Array(MAX_AOE_RINGS),
    maxLife: new Float32Array(MAX_AOE_RINGS),
    maxRadius: new Float32Array(MAX_AOE_RINGS),
    colorHex: new Array<string>(MAX_AOE_RINGS).fill('#fbbf24'),
    cursor: 0,
  };
}

function createRaceProjectileBuffers(): RaceProjectileBuffers {
  return {
    active: new Uint8Array(MAX_RACE_PROJECTILES),
    kind: new Uint8Array(MAX_RACE_PROJECTILES),
    side: new Uint8Array(MAX_RACE_PROJECTILES),
    targetKind: new Uint8Array(MAX_RACE_PROJECTILES),
    targetIdx: new Int32Array(MAX_RACE_PROJECTILES),
    targetHeroId: new Array<string>(MAX_RACE_PROJECTILES).fill(''),
    startX: new Float32Array(MAX_RACE_PROJECTILES),
    startY: new Float32Array(MAX_RACE_PROJECTILES),
    startZ: new Float32Array(MAX_RACE_PROJECTILES),
    endX: new Float32Array(MAX_RACE_PROJECTILES),
    endY: new Float32Array(MAX_RACE_PROJECTILES),
    endZ: new Float32Array(MAX_RACE_PROJECTILES),
    progress: new Float32Array(MAX_RACE_PROJECTILES),
    duration: new Float32Array(MAX_RACE_PROJECTILES),
    arcHeight: new Float32Array(MAX_RACE_PROJECTILES),
    damage: new Float32Array(MAX_RACE_PROJECTILES),
    scale: new Float32Array(MAX_RACE_PROJECTILES),
    colorHex: new Array<string>(MAX_RACE_PROJECTILES).fill('#fde047'),
    cursor: 0,
  };
}

function createFireConeBuffers(): FireConeBuffers {
  return {
    active: new Uint8Array(MAX_FIRE_CONES),
    originX: new Float32Array(MAX_FIRE_CONES),
    originY: new Float32Array(MAX_FIRE_CONES),
    originZ: new Float32Array(MAX_FIRE_CONES),
    dirX: new Float32Array(MAX_FIRE_CONES),
    dirZ: new Float32Array(MAX_FIRE_CONES),
    length: new Float32Array(MAX_FIRE_CONES),
    radius: new Float32Array(MAX_FIRE_CONES),
    life: new Float32Array(MAX_FIRE_CONES),
    maxLife: new Float32Array(MAX_FIRE_CONES),
    colorHex: new Array<string>(MAX_FIRE_CONES).fill('#f97316'),
    cursor: 0,
  };
}

function createFireSmokeBuffers(): FireSmokeBuffers {
  return {
    cursor: 0,
    x: new Float32Array(MAX_FIRE_SMOKE),
    y: new Float32Array(MAX_FIRE_SMOKE),
    z: new Float32Array(MAX_FIRE_SMOKE),
    vx: new Float32Array(MAX_FIRE_SMOKE),
    vy: new Float32Array(MAX_FIRE_SMOKE),
    vz: new Float32Array(MAX_FIRE_SMOKE),
    life: new Float32Array(MAX_FIRE_SMOKE),
    maxLife: new Float32Array(MAX_FIRE_SMOKE),
    scale: new Float32Array(MAX_FIRE_SMOKE),
    dirtyColor: false,
  };
}

function createArmyBuffers(count: number, side: 'player' | 'enemy'): ArmyBuffers {
  const slots = buildArmyFormationSlots(count, side);
  const n = slots.length;
  const x = new Float32Array(n);
  const z = new Float32Array(n);
  const homeX = new Float32Array(n);
  const homeZ = new Float32Array(n);
  const phase = new Float32Array(n);
  const hp = new Float32Array(n);
  const state = new Uint8Array(n);
  const targetIdx = new Int32Array(n);
  const attackTimer = new Float32Array(n);
  const shakeTimer = new Float32Array(n);
  const lungeTimer = new Float32Array(n);
  const facingYaw = new Float32Array(n);
  const deathScale = new Float32Array(n);

  if (n > 0) {
    const rows = n <= 4 ? n : n <= 9 ? 3 : 4;
    const initYaw = side === 'player' ? Math.PI / 2 : -Math.PI / 2;

    for (let i = 0; i < n; i += 1) {
      const col = Math.floor(i / rows);
      const row = i % rows;
      const sx = slots[i].x;
      const sz = slots[i].z;

      x[i] = sx;
      z[i] = sz;
      homeX[i] = sx;
      homeZ[i] = sz;
      phase[i] = (col * 0.45 + row * 0.35) % (Math.PI * 2);
      hp[i] = 100;
      state[i] = SOLDIER_STATE_MOVING;
      targetIdx[i] = -1;
      attackTimer[i] = 0.25 + ((i * 37) % 10) * 0.06;
      shakeTimer[i] = 0;
      lungeTimer[i] = 0;
      facingYaw[i] = initYaw;
      deathScale[i] = 1;
    }
  }

  return {
    count: n,
    x,
    z,
    homeX,
    homeZ,
    phase,
    hp,
    state,
    targetIdx,
    attackTimer,
    shakeTimer,
    lungeTimer,
    facingYaw,
    deathScale,
  };
}

interface RaceArmyMeshRefs {
  body: THREE.InstancedMesh | null;
  head: THREE.InstancedMesh | null;
  leftArm: THREE.InstancedMesh | null;
  rightArm: THREE.InstancedMesh | null;
  leftLeg: THREE.InstancedMesh | null;
  rightLeg: THREE.InstancedMesh | null;
  weapon: THREE.InstancedMesh | null;
  crest: THREE.InstancedMesh | null;
  extraLeft: THREE.InstancedMesh | null;
  extraRight: THREE.InstancedMesh | null;
}

function writePartInstance(
  mesh: THREE.InstancedMesh | null,
  idx: number,
  sxScale: number,
  syScale: number,
  szScale: number,
  lx: number,
  ly: number,
  lz: number,
  rx: number,
  ry: number,
  rz: number,
  lsx = 1,
  lsy = 1,
  lsz = 1,
): void {
  if (!mesh) return;
  const safeSx = Number.isFinite(sxScale) ? sxScale : 1;
  const safeSy = Number.isFinite(syScale) ? syScale : 1;
  const safeSz = Number.isFinite(szScale) ? szScale : 1;
  const safeLx = Number.isFinite(lx) ? lx : 0;
  const safeLy = Number.isFinite(ly) ? ly : 0;
  const safeLz = Number.isFinite(lz) ? lz : 0;
  _localPos
    .set(safeLx * safeSx, safeLy * safeSy, safeLz * safeSz)
    .applyQuaternion(_rootQuat)
    .add(_rootPos);
  if (!Number.isFinite(_localPos.x) || !Number.isFinite(_localPos.y) || !Number.isFinite(_localPos.z)) {
    return;
  }
  _localEuler.set(
    Number.isFinite(rx) ? rx : 0,
    Number.isFinite(ry) ? ry : 0,
    Number.isFinite(rz) ? rz : 0,
  );
  _localQuat.setFromEuler(_localEuler);
  _worldQuat.multiplyQuaternions(_rootQuat, _localQuat);
  _worldScale.set(
    (Number.isFinite(lsx) ? lsx : 1) * safeSx,
    (Number.isFinite(lsy) ? lsy : 1) * safeSy,
    (Number.isFinite(lsz) ? lsz : 1) * safeSz,
  );
  _partMat.compose(_localPos, _worldQuat, _worldScale);
  mesh.setMatrixAt(idx, _partMat);
}

/**
 * Helper بدون تخصیص حافظه (Zero-GC) برای چرخش طبیعی بازو و پا حول مفصل شانه/ران
 */
function writeSwingingLimbInstance(
  mesh: THREE.InstancedMesh | null,
  idx: number,
  sxScale: number,
  syScale: number,
  szScale: number,
  jointX: number,
  jointY: number,
  jointZ: number,
  halfLen: number,
  swingRx: number,
  ry = 0,
  rz = 0,
  lsx = 1,
  lsy = 1,
  lsz = 1,
): void {
  if (!mesh) return;
  const cx = jointX + Math.sin(rz) * halfLen;
  const cy = jointY - Math.cos(swingRx) * Math.cos(rz) * halfLen;
  const cz = jointZ - Math.sin(swingRx) * halfLen;
  writePartInstance(mesh, idx, sxScale, syScale, szScale, cx, cy, cz, swingRx, ry, rz, lsx, lsy, lsz);
}

function writeRaceArmyInstances(
  meshes: RaceArmyMeshRefs,
  buf: ArmyBuffers,
  archetype: RaceArchetype,
  side: 'player' | 'enemy',
  elapsed: number,
  isBattleActive: boolean,
  isMovingAnim: boolean,
): void {
  const { body, head, leftArm, rightArm, leftLeg, rightLeg, weapon, crest, extraLeft, extraRight } =
    meshes;
  if (!body || !head || !leftArm || !rightArm || !leftLeg || !rightLeg || !weapon || !crest) return;

  body.count = buf.count;
  head.count = buf.count;
  leftArm.count = buf.count;
  rightArm.count = buf.count;
  leftLeg.count = buf.count;
  rightLeg.count = buf.count;
  weapon.count = buf.count;
  crest.count = buf.count;
  if (extraLeft) extraLeft.count = buf.count;
  if (extraRight) extraRight.count = buf.count;

  const isMeleeRace = archetype === 'orc' || archetype === 'human';
  const defaultYaw = side === 'player' ? Math.PI / 2 : -Math.PI / 2;

  for (let i = 0; i < buf.count; i += 1) {
    const st = buf.state[i];
    if (st === SOLDIER_STATE_DEAD) {
      _rootPos.set(buf.x[i], -1, buf.z[i]);
      _rootQuat.identity();
      _partMat.compose(_rootPos, _rootQuat, _zeroScaleVec);
      body.setMatrixAt(i, _partMat);
      head.setMatrixAt(i, _partMat);
      leftArm.setMatrixAt(i, _partMat);
      rightArm.setMatrixAt(i, _partMat);
      leftLeg.setMatrixAt(i, _partMat);
      rightLeg.setMatrixAt(i, _partMat);
      weapon.setMatrixAt(i, _partMat);
      crest.setMatrixAt(i, _partMat);
      if (extraLeft) extraLeft.setMatrixAt(i, _partMat);
      if (extraRight) extraRight.setMatrixAt(i, _partMat);
      continue;
    }

    const isDying = st === SOLDIER_STATE_DYING;
    const deathProgress = isDying ? 1 - buf.deathScale[i] : 0;
    const fallFactor = isDying ? Math.min(1, deathProgress * 1.45) : 0;
    const fadeScale = isDying
      ? deathProgress < 0.35
        ? 1
        : Math.max(0, 1 - (deathProgress - 0.35) / 0.65)
      : 1;
    const s = fadeScale;

    const isShakingNow = buf.shakeTimer[i] > 0 && !isDying;
    const shakeWave = isShakingNow ? Math.sin(elapsed * 72 + buf.phase[i]) : 0;
    const jx = isShakingNow ? shakeWave * 0.055 : 0;
    const jz = isShakingNow ? Math.cos(elapsed * 64 + buf.phase[i]) * 0.04 : 0;

    // انیمیشن گام‌برداری و دویدن دست‌ها و پاها در میدان نبرد
    const runCycle = elapsed * 10.4 + buf.phase[i];
    const isMarching = isBattleActive && st === SOLDIER_STATE_MOVING;
    const isEngaged = isBattleActive && st === SOLDIER_STATE_ENGAGED;
    const yaw = isBattleActive ? buf.facingYaw[i] : defaultYaw;

    let bob = 0;
    let walkPitch = 0;
    let legSwing = 0;
    let leftArmSwing = 0;
    let rightArmSwing = -0.35;
    let wingFlap = 0;
    let lungeOffsetX = 0;
    let lungeOffsetZ = 0;
    let strikeSpinYaw = 0;

    if (isDying) {
      bob = 0.025 * (1 - fallFactor);
      walkPitch = -fallFactor * (Math.PI / 2);
      leftArmSwing = -0.5 * fallFactor;
      rightArmSwing = -0.7 * fallFactor;
    } else if (isMovingAnim) {
      const lungeRem = buf.lungeTimer[i];
      if (lungeRem > 0) {
        const dur = isMeleeRace ? 0.28 : 0.2;
        const lt = Math.min(1, Math.max(0, 1 - lungeRem / dur));
        const lungeSin = Math.sin(lt * Math.PI);
        if (isMeleeRace) {
          // حمله نزدیک: یورش به جلو + ضربه شمشیر/تبر با دست راست
          const thrust = lungeSin * 0.2;
          lungeOffsetX = Math.sin(yaw) * thrust;
          lungeOffsetZ = Math.cos(yaw) * thrust;
          walkPitch = 0.14 + lungeSin * 0.26;
          bob = lungeSin * 0.055;
          legSwing = 0.35;
          leftArmSwing = 0.45 * lungeSin;
          rightArmSwing = -1.65 + lungeSin * 2.15;
          strikeSpinYaw = i % 3 === 0 ? lt * Math.PI * 2 : lungeSin * 0.72;
        } else {
          // حمله دوربرد: نشانه گرفتن سلاح + پس‌زدن شلیک
          const recoil = -lungeSin * 0.055;
          lungeOffsetX = Math.sin(yaw) * recoil;
          lungeOffsetZ = Math.cos(yaw) * recoil;
          walkPitch = -lungeSin * 0.12;
          legSwing = 0.22;
          leftArmSwing = -0.85 - lungeSin * 0.2;
          rightArmSwing = -1.25 - lungeSin * 0.32;
          wingFlap = Math.sin(elapsed * 11 + buf.phase[i]) * 0.36;
        }
      } else if (isMarching) {
        // دویدن پرانرژی به سمت دشمن با حرکت متناوب دست‌ها و پاها
        const runSin = Math.sin(runCycle);
        bob = Math.abs(runSin) * 0.048;
        walkPitch = 0.14 + Math.abs(runSin) * 0.05;
        legSwing = runSin * 0.76;
        leftArmSwing = -legSwing * 0.88;
        rightArmSwing = -0.35 + legSwing * 0.65;
        wingFlap = Math.sin(elapsed * 9.8 + buf.phase[i]) * 0.36;
      } else if (isEngaged) {
        const combatWave = Math.sin(elapsed * 8.5 + buf.phase[i]);
        bob = Math.abs(combatWave) * 0.022;
        walkPitch = isMeleeRace ? 0.12 : 0.04;
        legSwing = 0.25 + combatWave * 0.14;
      if (isMeleeRace) {
        solveTwoBoneIkInPlace(
          0,
          0.295,
          0.006,
          0.08,
          0.24 + combatWave * 0.08,
          0.22 + combatWave * 0.14,
          0.11,
          0.11,
          0.14,
          0.42,
          0.04,
          _armyIkOut,
        );
        leftArmSwing = 0.2 + combatWave * 0.24;
        rightArmSwing = -(0.55 + _armyIkOut.upperAngle * 0.85) + combatWave * 0.38;
      } else {
        leftArmSwing = -0.78;
        rightArmSwing = -1.15 + combatWave * 0.12;
      }
        wingFlap = Math.sin(elapsed * 7.8 + buf.phase[i]) * 0.26;
      } else {
        // حالت آماده نبرد (تنفس آرام)
        const breath = Math.sin(elapsed * 2.5 + buf.phase[i]);
        bob = breath * 0.008;
        leftArmSwing = breath * 0.06;
        rightArmSwing = -0.28 + breath * 0.06;
        wingFlap = Math.sin(elapsed * 4.2 + buf.phase[i]) * 0.18;
      }
    }

    const sxScale = isShakingNow ? s * (1 + shakeWave * 0.22) : s;
    const syScale = isShakingNow ? s * (1 - shakeWave * 0.16) : s;
    const szScale = isShakingNow ? s * (1 + shakeWave * 0.22) : s;

    const safeBx = Number.isFinite(buf.x[i]) ? buf.x[i] : buf.homeX[i];
    const safeBz = Number.isFinite(buf.z[i]) ? buf.z[i] : buf.homeZ[i];
    const safeBob = Number.isFinite(bob) ? bob : 0;
    const safeYaw = Number.isFinite(yaw) ? yaw : defaultYaw;
    _rootPos.set(
      safeBx + (Number.isFinite(jx) ? jx : 0) + (Number.isFinite(lungeOffsetX) ? lungeOffsetX : 0),
      safeBob,
      safeBz + (Number.isFinite(jz) ? jz : 0) + (Number.isFinite(lungeOffsetZ) ? lungeOffsetZ : 0),
    );
    _rootEuler.set(
      Number.isFinite(walkPitch) ? walkPitch : 0,
      safeYaw + (Number.isFinite(strikeSpinYaw) ? strikeSpinYaw : 0),
      isDying ? fallFactor * 0.32 : isShakingNow ? shakeWave * 0.18 : 0,
    );
    _rootQuat.setFromEuler(_rootEuler);

    if (archetype === 'dragon') {
      // اژدهای چهارپا: تنه افقی + ۴ پای چهارپا در حال چهارنعل + بال‌های متحرک + دم و شاخ آتشین
      const hover = isMarching ? 0.035 : 0.015;
      writePartInstance(body, i, sxScale, syScale, szScale, 0, 0.175 + hover, 0, Math.PI / 2, 0, 0);
      writePartInstance(
        head,
        i,
        sxScale,
        syScale,
        szScale,
        0,
        0.235 + hover,
        0.185,
        Math.PI / 2 + 0.18,
        0,
        0,
      );
      // ۴ پا (جلو چپ/راست با leftArm/rightArm و عقب چپ/راست با leftLeg/rightLeg)
      writeSwingingLimbInstance(leftArm, i, sxScale, syScale, szScale, -0.068, 0.15 + hover, 0.085, 0.072, legSwing);
      writeSwingingLimbInstance(rightArm, i, sxScale, syScale, szScale, 0.068, 0.15 + hover, 0.085, 0.072, -legSwing);
      writeSwingingLimbInstance(leftLeg, i, sxScale, syScale, szScale, -0.068, 0.15 + hover, -0.085, 0.072, -legSwing);
      writeSwingingLimbInstance(rightLeg, i, sxScale, syScale, szScale, 0.068, 0.15 + hover, -0.085, 0.072, legSwing);
      // شاخ / تیغه پشتی آتشین (weapon) + دم متحرک (crest) + دو بال (extraLeft/extraRight)
      writePartInstance(weapon, i, sxScale, syScale, szScale, 0, 0.295 + hover, 0.105, -0.65, 0, 0);
      writePartInstance(
        crest,
        i,
        sxScale,
        syScale,
        szScale,
        0,
        0.18 + hover,
        -0.19,
        -Math.PI / 2 - 0.15,
        Math.sin(elapsed * 5.2 + buf.phase[i]) * 0.22,
        0,
      );
      writePartInstance(
        extraLeft,
        i,
        sxScale,
        syScale,
        szScale,
        -0.118,
        0.265 + hover,
        -0.005,
        -0.25,
        0,
        1.12 + wingFlap,
        1,
        1,
        0.22,
      );
      writePartInstance(
        extraRight,
        i,
        sxScale,
        syScale,
        szScale,
        0.118,
        0.265 + hover,
        -0.005,
        -0.25,
        0,
        -1.12 - wingFlap,
        1,
        1,
        0.22,
      );
      continue;
    }

    // چیدمان آناتومی انسان‌نما با سر، تنه، دو دست، دو پا و سلاح اختصاصی نژاد
    const isOrc = archetype === 'orc';
    const isCyborg = archetype === 'cyborg';
    const isAngel = archetype === 'angel';
    const isElf = archetype === 'elf';
    const isAlien = archetype === 'alien';

    const hipY = isOrc ? 0.145 : 0.155;
    const legHalf = hipY * 0.5;
    const hipX = isOrc ? 0.048 : isElf ? 0.032 : 0.038;

    const torsoY = isOrc ? 0.23 : 0.235;
    const shoulderY = isOrc ? 0.285 : 0.295;
    const shoulderX = isOrc ? 0.095 : isCyborg ? 0.082 : isElf ? 0.068 : 0.075;
    const armLen = isOrc ? 0.175 : 0.155;
    const armHalf = armLen * 0.5;
    const headY = isOrc ? 0.355 : 0.375;

    // تنه و سر
    writePartInstance(body, i, sxScale, syScale, szScale, 0, torsoY, 0, isOrc ? 0.14 : 0, 0, 0);
    writePartInstance(
      head,
      i,
      sxScale,
      syScale,
      szScale,
      0,
      headY,
      isOrc ? 0.025 : isAlien ? 0.012 : 0,
      0,
      0,
      0,
      1,
      isAlien ? 1.18 : 1,
      1,
    );

    // دو پا با حرکت متناوب دویدن
    writeSwingingLimbInstance(leftLeg, i, sxScale, syScale, szScale, -hipX, hipY, 0, legHalf, legSwing);
    writeSwingingLimbInstance(rightLeg, i, sxScale, syScale, szScale, hipX, hipY, 0, legHalf, -legSwing);

    // دو بازو با حرکت متناوب شانه (مخالف حرکت پاها)
    writeSwingingLimbInstance(
      leftArm,
      i,
      sxScale,
      syScale,
      szScale,
      -shoulderX,
      shoulderY,
      0.006,
      armHalf,
      leftArmSwing,
      0,
      isOrc ? 0.1 : 0.06,
    );
    writeSwingingLimbInstance(
      rightArm,
      i,
      sxScale,
      syScale,
      szScale,
      shoulderX,
      shoulderY,
      0.006,
      armHalf,
      rightArmSwing,
      0,
      isOrc ? -0.1 : -0.06,
    );

    // سلاح اختصاصی نژاد متصل به دست راست متحرک
    const handX = shoulderX + 0.012;
    const handY = shoulderY - Math.cos(rightArmSwing) * armLen;
    const handZ = 0.006 - Math.sin(rightArmSwing) * armLen;

    if (isElf) {
      // کمان خمیده در دست راست
      writePartInstance(
        weapon,
        i,
        sxScale,
        syScale,
        szScale,
        handX,
        handY + 0.01,
        handZ + 0.06,
        rightArmSwing * 0.45,
        Math.PI / 2,
        -Math.PI / 2,
      );
    } else if (isCyborg) {
      // تفنگ لیزری-پلاسمای مستقیم در دست راست
      writePartInstance(
        weapon,
        i,
        sxScale,
        syScale,
        szScale,
        handX,
        handY + 0.01,
        handZ + 0.095,
        Math.PI / 2 + rightArmSwing * 0.4,
        0,
        0,
      );
    } else if (isAngel) {
      // نیزه نورانی فرشته
      writePartInstance(
        weapon,
        i,
        sxScale,
        syScale,
        szScale,
        handX,
        handY + 0.04,
        handZ + 0.075,
        0.75 + rightArmSwing * 0.65,
        0,
        0,
      );
    } else {
      // شمشیر انسان / گرز و تبر اورک / تیغه انرژی بیگانه
      writePartInstance(
        weapon,
        i,
        sxScale,
        syScale,
        szScale,
        handX,
        handY + 0.025,
        handZ + 0.085,
        1.15 + rightArmSwing * 0.85,
        0,
        0,
      );
    }

    // تاج / هاله / ویزور لیزری / شاخ و اجزای ویژه هر نژاد
    if (isAngel) {
      writePartInstance(
        crest,
        i,
        sxScale,
        syScale,
        szScale,
        0,
        headY + 0.085 + Math.sin(elapsed * 3 + buf.phase[i]) * 0.008,
        0,
        Math.PI / 2,
        0,
        0,
      );
      writePartInstance(
        extraLeft,
        i,
        sxScale,
        syScale,
        szScale,
        -0.11,
        torsoY + 0.06,
        -0.06,
        0,
        0.38 + wingFlap,
        0.2,
      );
      writePartInstance(
        extraRight,
        i,
        sxScale,
        syScale,
        szScale,
        0.11,
        torsoY + 0.06,
        -0.06,
        0,
        -0.38 - wingFlap,
        -0.2,
      );
    } else if (isCyborg) {
      // ویزور لیزری درخشان
      writePartInstance(crest, i, sxScale, syScale, szScale, 0, headY + 0.006, 0.048, 0, 0, 0);
    } else if (isElf) {
      // تاج طلایی + دو گوش کشیده نوک‌تیز الفی
      writePartInstance(crest, i, sxScale, syScale, szScale, 0, headY + 0.052, 0, Math.PI / 2, 0, 0);
      writePartInstance(extraLeft, i, sxScale, syScale, szScale, -0.056, headY + 0.01, -0.01, -0.22, 0, 1.05);
      writePartInstance(extraRight, i, sxScale, syScale, szScale, 0.056, headY + 0.01, -0.01, -0.22, 0, -1.05);
    } else if (isAlien) {
      // هسته پشتی درخشان + دو شاخک متحرک
      writePartInstance(crest, i, sxScale, syScale, szScale, 0, torsoY + 0.03, -0.055, 0, 0, 0);
      writePartInstance(extraLeft, i, sxScale, syScale, szScale, -0.038, headY + 0.095, 0.02, 0.25 + legSwing * 0.2, 0, 0.32);
      writePartInstance(extraRight, i, sxScale, syScale, szScale, 0.038, headY + 0.095, 0.02, 0.25 - legSwing * 0.2, 0, -0.32);
    } else if (isOrc) {
      writePartInstance(crest, i, sxScale, syScale, szScale, 0, headY + 0.072, 0.024, 0.15, 0, 0);
    } else {
      // تاج کلاه‌خود شوالیه انسان
      writePartInstance(crest, i, sxScale, syScale, szScale, 0, headY + 0.062, 0, 0, 0, 0);
    }
  }

  body.instanceMatrix.needsUpdate = true;
  head.instanceMatrix.needsUpdate = true;
  leftArm.instanceMatrix.needsUpdate = true;
  rightArm.instanceMatrix.needsUpdate = true;
  leftLeg.instanceMatrix.needsUpdate = true;
  rightLeg.instanceMatrix.needsUpdate = true;
  weapon.instanceMatrix.needsUpdate = true;
  crest.instanceMatrix.needsUpdate = true;
  if (extraLeft) extraLeft.instanceMatrix.needsUpdate = true;
  if (extraRight) extraRight.instanceMatrix.needsUpdate = true;
}

interface RaceArmyInstancedPartsProps {
  archetype: RaceArchetype;
  palette: RaceArmyPalette;
  team: 'player' | 'enemy';
  bodyRef: React.RefObject<THREE.InstancedMesh | null>;
  headRef: React.RefObject<THREE.InstancedMesh | null>;
  leftArmRef: React.RefObject<THREE.InstancedMesh | null>;
  rightArmRef: React.RefObject<THREE.InstancedMesh | null>;
  leftLegRef: React.RefObject<THREE.InstancedMesh | null>;
  rightLegRef: React.RefObject<THREE.InstancedMesh | null>;
  weaponRef: React.RefObject<THREE.InstancedMesh | null>;
  crestRef: React.RefObject<THREE.InstancedMesh | null>;
  extraLeftRef: React.RefObject<THREE.InstancedMesh | null>;
  extraRightRef: React.RefObject<THREE.InstancedMesh | null>;
}

const RaceArmyInstancedParts: React.FC<RaceArmyInstancedPartsProps> = ({
  archetype,
  palette,
  team,
  bodyRef,
  headRef,
  leftArmRef,
  rightArmRef,
  leftLegRef,
  rightLegRef,
  weaponRef,
  crestRef,
  extraLeftRef,
  extraRightRef,
}) => {
  const hasExtras =
    archetype === 'angel' ||
    archetype === 'dragon' ||
    archetype === 'elf' ||
    archetype === 'alien';

  useEffect(() => {
    const meshes = [
      bodyRef.current,
      headRef.current,
      leftArmRef.current,
      rightArmRef.current,
      leftLegRef.current,
      rightLegRef.current,
      weaponRef.current,
      crestRef.current,
      extraLeftRef.current,
      extraRightRef.current,
    ];
    const rimColorHex = team === 'enemy' ? '#f43f5e' : '#38bdf8';
    const rimIntensity = team === 'enemy' ? 0.56 : 0.48;
    for (const m of meshes) {
      if (m) {
        m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.25, 0), 32);
        const mat = m.material as THREE.MeshStandardMaterial | undefined;
        if (mat && mat.isMeshStandardMaterial) {
          patchFresnelRimIntoMaterial(mat, {
            enabled: true,
            rimColorHex,
            rimPower: 2.5,
            rimIntensity,
          });
        }
      }
    }
  }, [
    archetype,
    team,
    bodyRef,
    headRef,
    leftArmRef,
    rightArmRef,
    leftLegRef,
    rightLegRef,
    weaponRef,
    crestRef,
    extraLeftRef,
    extraRightRef,
  ]);

  const renderBodyGeometry = () => {
    switch (archetype) {
      case 'dragon':
        return <cylinderGeometry args={[0.056, 0.068, 0.25, 8]} />;
      case 'cyborg':
        return <boxGeometry args={[0.112, 0.165, 0.086]} />;
      case 'alien':
        return <coneGeometry args={[0.064, 0.175, 7]} />;
      case 'orc':
        return <boxGeometry args={[0.132, 0.17, 0.098]} />;
      case 'elf':
        return <cylinderGeometry args={[0.042, 0.052, 0.17, 8]} />;
      case 'angel':
        return <cylinderGeometry args={[0.046, 0.058, 0.175, 8]} />;
      default:
        return <boxGeometry args={[0.105, 0.165, 0.076]} />;
    }
  };

  const renderHeadGeometry = () => {
    switch (archetype) {
      case 'dragon':
        return <coneGeometry args={[0.054, 0.145, 8]} />;
      case 'cyborg':
        return <boxGeometry args={[0.088, 0.084, 0.088]} />;
      case 'orc':
        return <boxGeometry args={[0.094, 0.088, 0.094]} />;
      case 'alien':
        return <sphereGeometry args={[0.058, 8, 6]} />;
      default:
        return <sphereGeometry args={[0.048, 8, 6]} />;
    }
  };

  const renderArmGeometry = () => {
    switch (archetype) {
      case 'dragon':
        return <cylinderGeometry args={[0.022, 0.018, 0.145, 6]} />;
      case 'orc':
        return <boxGeometry args={[0.042, 0.175, 0.044]} />;
      case 'cyborg':
        return <boxGeometry args={[0.036, 0.155, 0.04]} />;
      case 'elf':
        return <cylinderGeometry args={[0.017, 0.015, 0.15, 6]} />;
      default:
        return <boxGeometry args={[0.03, 0.15, 0.034]} />;
    }
  };

  const renderLegGeometry = () => {
    switch (archetype) {
      case 'dragon':
        return <cylinderGeometry args={[0.024, 0.019, 0.145, 6]} />;
      case 'orc':
        return <boxGeometry args={[0.046, 0.145, 0.05]} />;
      case 'cyborg':
        return <boxGeometry args={[0.038, 0.155, 0.044]} />;
      case 'elf':
        return <cylinderGeometry args={[0.019, 0.016, 0.155, 6]} />;
      default:
        return <boxGeometry args={[0.034, 0.155, 0.04]} />;
    }
  };

  const renderWeaponGeometry = () => {
    switch (archetype) {
      case 'elf':
        return <torusGeometry args={[0.095, 0.01, 6, 12, Math.PI]} />;
      case 'cyborg':
        return <boxGeometry args={[0.028, 0.19, 0.034]} />;
      case 'angel':
        return <cylinderGeometry args={[0.008, 0.013, 0.3, 6]} />;
      case 'orc':
        return <cylinderGeometry args={[0.034, 0.016, 0.24, 6]} />;
      case 'dragon':
        return <coneGeometry args={[0.022, 0.1, 5]} />;
      case 'alien':
        return <coneGeometry args={[0.018, 0.22, 5]} />;
      default:
        // شمشیر شوالیه انسان
        return <boxGeometry args={[0.02, 0.24, 0.012]} />;
    }
  };

  const renderCrestGeometry = () => {
    switch (archetype) {
      case 'angel':
        return <torusGeometry args={[0.054, 0.011, 6, 14]} />;
      case 'dragon':
        return <coneGeometry args={[0.036, 0.19, 6]} />;
      case 'cyborg':
        return <boxGeometry args={[0.086, 0.024, 0.028]} />;
      case 'alien':
        return <sphereGeometry args={[0.038, 8, 6]} />;
      case 'orc':
        return <coneGeometry args={[0.035, 0.09, 5]} />;
      case 'elf':
        return <torusGeometry args={[0.046, 0.008, 6, 12]} />;
      default:
        return <boxGeometry args={[0.022, 0.058, 0.072]} />;
    }
  };

  const renderExtraGeometry = () => {
    switch (archetype) {
      case 'angel':
        return <boxGeometry args={[0.19, 0.11, 0.02]} />;
      case 'dragon':
        return <coneGeometry args={[0.088, 0.23, 3]} />;
      case 'alien':
        return <cylinderGeometry args={[0.008, 0.014, 0.13, 5]} />;
      default:
        // گوش‌های بلند الفی
        return <coneGeometry args={[0.016, 0.095, 5]} />;
    }
  };

  const weaponColor =
    palette.weapon ??
    (archetype === 'elf'
      ? '#fbbf24'
      : archetype === 'cyborg'
        ? palette.crest
        : archetype === 'angel'
          ? '#fef08a'
          : archetype === 'orc'
            ? '#94a3b8'
            : '#e2e8f0');
  const weaponEmissive =
    palette.weaponEmissive ??
    (archetype === 'cyborg' || archetype === 'angel' || archetype === 'alien'
      ? palette.crestEmissive ?? palette.crest
      : '#000000');
  const weaponEmissiveIntensity =
    palette.weaponEmissiveIntensity ??
    (archetype === 'cyborg' || archetype === 'angel' || archetype === 'alien' ? 1.25 : 0);

  return (
    <group>
      {/* تنه سرباز */}
      <instancedMesh
        ref={bodyRef}
        args={[undefined, undefined, MAX_INSTANCED_SOLDIERS]}
        frustumCulled={false}
        castShadow
      >
        {renderBodyGeometry()}
        <meshStandardMaterial
          color={palette.body}
          emissive={palette.bodyEmissive ?? '#000000'}
          emissiveIntensity={palette.bodyEmissiveIntensity ?? 0}
          metalness={palette.bodyMetalness}
          roughness={palette.bodyRoughness}
        />
      </instancedMesh>

      {/* سر سرباز */}
      <instancedMesh
        ref={headRef}
        args={[undefined, undefined, MAX_INSTANCED_SOLDIERS]}
        frustumCulled={false}
        castShadow
      >
        {renderHeadGeometry()}
        <meshStandardMaterial
          color={palette.head}
          metalness={palette.headMetalness}
          roughness={palette.headRoughness}
        />
      </instancedMesh>

      {/* دست چپ (یا پای جلوی چپ اژدها) */}
      <instancedMesh
        ref={leftArmRef}
        args={[undefined, undefined, MAX_INSTANCED_SOLDIERS]}
        frustumCulled={false}
      >
        {renderArmGeometry()}
        <meshStandardMaterial
          color={palette.limb}
          emissive={palette.limbEmissive ?? '#000000'}
          emissiveIntensity={palette.limbEmissiveIntensity ?? 0}
          metalness={palette.limbMetalness}
          roughness={palette.limbRoughness}
        />
      </instancedMesh>

      {/* دست راست (یا پای جلوی راست اژدها) */}
      <instancedMesh
        ref={rightArmRef}
        args={[undefined, undefined, MAX_INSTANCED_SOLDIERS]}
        frustumCulled={false}
      >
        {renderArmGeometry()}
        <meshStandardMaterial
          color={palette.limb}
          emissive={palette.limbEmissive ?? '#000000'}
          emissiveIntensity={palette.limbEmissiveIntensity ?? 0}
          metalness={palette.limbMetalness}
          roughness={palette.limbRoughness}
        />
      </instancedMesh>

      {/* پای چپ */}
      <instancedMesh
        ref={leftLegRef}
        args={[undefined, undefined, MAX_INSTANCED_SOLDIERS]}
        frustumCulled={false}
      >
        {renderLegGeometry()}
        <meshStandardMaterial
          color={palette.leg ?? palette.body}
          metalness={palette.legMetalness ?? Math.max(0.15, palette.bodyMetalness - 0.1)}
          roughness={palette.legRoughness ?? Math.min(0.85, palette.bodyRoughness + 0.12)}
        />
      </instancedMesh>

      {/* پای راست */}
      <instancedMesh
        ref={rightLegRef}
        args={[undefined, undefined, MAX_INSTANCED_SOLDIERS]}
        frustumCulled={false}
      >
        {renderLegGeometry()}
        <meshStandardMaterial
          color={palette.leg ?? palette.body}
          metalness={palette.legMetalness ?? Math.max(0.15, palette.bodyMetalness - 0.1)}
          roughness={palette.legRoughness ?? Math.min(0.85, palette.bodyRoughness + 0.12)}
        />
      </instancedMesh>

      {/* سلاح اختصاصی نژاد */}
      <instancedMesh
        ref={weaponRef}
        args={[undefined, undefined, MAX_INSTANCED_SOLDIERS]}
        frustumCulled={false}
      >
        {renderWeaponGeometry()}
        <meshStandardMaterial
          color={weaponColor}
          emissive={weaponEmissive}
          emissiveIntensity={weaponEmissiveIntensity}
          metalness={palette.weaponMetalness ?? 0.85}
          roughness={palette.weaponRoughness ?? 0.22}
          toneMapped={weaponEmissiveIntensity === 0}
        />
      </instancedMesh>

      {/* تاج / هاله / ویزور / دم */}
      <instancedMesh
        ref={crestRef}
        args={[undefined, undefined, MAX_INSTANCED_SOLDIERS]}
        frustumCulled={false}
      >
        {renderCrestGeometry()}
        <meshStandardMaterial
          color={palette.crest}
          emissive={palette.crestEmissive ?? '#000000'}
          emissiveIntensity={palette.crestEmissiveIntensity ?? 0}
          metalness={palette.crestMetalness}
          roughness={palette.crestRoughness}
          toneMapped={!palette.crestEmissive}
        />
      </instancedMesh>

      {/* بال‌ها / گوش‌های کشیده / شاخک‌ها (تنها برای نژادهای دارای این اجزا جهت بهینه‌سازی موبایل) */}
      {hasExtras && (
        <>
          <instancedMesh
            ref={extraLeftRef}
            args={[undefined, undefined, MAX_INSTANCED_SOLDIERS]}
            frustumCulled={false}
          >
            {renderExtraGeometry()}
            <meshStandardMaterial
              color={archetype === 'elf' ? palette.head : palette.limb}
              emissive={archetype === 'elf' ? '#000000' : palette.limbEmissive ?? '#000000'}
              emissiveIntensity={archetype === 'elf' ? 0 : palette.limbEmissiveIntensity ?? 0}
              metalness={palette.limbMetalness}
              roughness={palette.limbRoughness}
            />
          </instancedMesh>
          <instancedMesh
            ref={extraRightRef}
            args={[undefined, undefined, MAX_INSTANCED_SOLDIERS]}
            frustumCulled={false}
          >
            {renderExtraGeometry()}
            <meshStandardMaterial
              color={archetype === 'elf' ? palette.head : palette.limb}
              emissive={archetype === 'elf' ? '#000000' : palette.limbEmissive ?? '#000000'}
              emissiveIntensity={archetype === 'elf' ? 0 : palette.limbEmissiveIntensity ?? 0}
              metalness={palette.limbMetalness}
              roughness={palette.limbRoughness}
            />
          </instancedMesh>
        </>
      )}
    </group>
  );
};

const ArmyClashSimulation: React.FC<ArmyClashSimulationProps> = ({
  squad,
  playerCount,
  enemyCount,
  playerArchetype,
  enemyArchetype,
  playerPrimaryColor,
  enemyPrimaryColor,
  isBattleActive,
  isEnemyBossAlive,
  battleOutcome,
  battleResetKey,
  strikeRequest,
  prefersReducedMotion,
  bridgeRef,
  onSoldiersStrikeBoss,
  onEnemySoldiersStrikeHero,
  onArmyCountsChange,
  daoCombatMultiplier = 1,
  lawVisualProfile,
  thermalPresetId,
}) => {
  const vfxThermalPolicy = useMemo(
    () => resolveVfxThermalPoolPolicy(thermalPresetId),
    [thermalPresetId],
  );
  const vfxThermalPolicyRef = useRef(vfxThermalPolicy);
  vfxThermalPolicyRef.current = vfxThermalPolicy;
  const playerBodyRef = useRef<THREE.InstancedMesh>(null);
  const playerHeadRef = useRef<THREE.InstancedMesh>(null);
  const playerLeftArmRef = useRef<THREE.InstancedMesh>(null);
  const playerRightArmRef = useRef<THREE.InstancedMesh>(null);
  const playerLeftLegRef = useRef<THREE.InstancedMesh>(null);
  const playerRightLegRef = useRef<THREE.InstancedMesh>(null);
  const playerWeaponRef = useRef<THREE.InstancedMesh>(null);
  const playerCrestRef = useRef<THREE.InstancedMesh>(null);
  const playerExtraLeftRef = useRef<THREE.InstancedMesh>(null);
  const playerExtraRightRef = useRef<THREE.InstancedMesh>(null);

  const enemyBodyRef = useRef<THREE.InstancedMesh>(null);
  const enemyHeadRef = useRef<THREE.InstancedMesh>(null);
  const enemyLeftArmRef = useRef<THREE.InstancedMesh>(null);
  const enemyRightArmRef = useRef<THREE.InstancedMesh>(null);
  const enemyLeftLegRef = useRef<THREE.InstancedMesh>(null);
  const enemyRightLegRef = useRef<THREE.InstancedMesh>(null);
  const enemyWeaponRef = useRef<THREE.InstancedMesh>(null);
  const enemyCrestRef = useRef<THREE.InstancedMesh>(null);
  const enemyExtraLeftRef = useRef<THREE.InstancedMesh>(null);
  const enemyExtraRightRef = useRef<THREE.InstancedMesh>(null);

  const playerPalette = useMemo(
    () => resolveRaceArmyPalette(playerArchetype, 'player', playerPrimaryColor),
    [playerArchetype, playerPrimaryColor],
  );
  const enemyPalette = useMemo(
    () => resolveRaceArmyPalette(enemyArchetype, 'enemy', enemyPrimaryColor),
    [enemyArchetype, enemyPrimaryColor],
  );

  const sparkMeshRef = useRef<THREE.InstancedMesh>(null);
  const projMeshRef = useRef<THREE.InstancedMesh>(null);
  const projCoreMeshRef = useRef<THREE.InstancedMesh>(null);
  const aoeRingMeshRef = useRef<THREE.InstancedMesh>(null);
  const arrowMeshRef = useRef<THREE.InstancedMesh>(null);
  const laserMeshRef = useRef<THREE.InstancedMesh>(null);
  const magicOrbMeshRef = useRef<THREE.InstancedMesh>(null);
  const fireConeOuterRef = useRef<THREE.InstancedMesh>(null);
  const fireConeInnerRef = useRef<THREE.InstancedMesh>(null);
  const fireSmokeMeshRef = useRef<THREE.InstancedMesh>(null);

  const simRef = useRef<{
    player: ArmyBuffers;
    enemy: ArmyBuffers;
    sparks: SparkBuffers;
    projectiles: ProjectileBuffers;
    aoeRings: AoeRingBuffers;
    raceProjectiles: RaceProjectileBuffers;
    fireCones: FireConeBuffers;
    fireSmoke: FireSmokeBuffers;
    frameCount: number;
    lastReportedPlayer: number;
    lastReportedEnemy: number;
    reportTimer: number;
    lastStrikeId: number;
    bossChipAccum: number;
    bossChipTimer: number;
    heroChipMap: Record<string, number>;
    heroChipTimer: number;
  }>({
    player: createArmyBuffers(playerCount, 'player'),
    enemy: createArmyBuffers(enemyCount, 'enemy'),
    sparks: createSparkBuffers(),
    projectiles: createProjectileBuffers(),
    aoeRings: createAoeRingBuffers(),
    raceProjectiles: createRaceProjectileBuffers(),
    fireCones: createFireConeBuffers(),
    fireSmoke: createFireSmokeBuffers(),
    frameCount: 0,
    lastReportedPlayer: playerCount,
    lastReportedEnemy: enemyCount,
    reportTimer: 0,
    lastStrikeId: -1,
    bossChipAccum: 0,
    bossChipTimer: 0,
    heroChipMap: {},
    heroChipTimer: 0,
  });

  const onCountsRef = useRef(onArmyCountsChange);
  onCountsRef.current = onArmyCountsChange;
  const onSoldiersStrikeBossRef = useRef(onSoldiersStrikeBoss);
  onSoldiersStrikeBossRef.current = onSoldiersStrikeBoss;
  const onEnemySoldiersStrikeHeroRef = useRef(onEnemySoldiersStrikeHero);
  onEnemySoldiersStrikeHeroRef.current = onEnemySoldiersStrikeHero;
  const squadRef = useRef(squad);
  squadRef.current = squad;
  const daoCombatMultiplierRef = useRef(sanitizeFiniteNumber(daoCombatMultiplier, 1, 1, 25));
  daoCombatMultiplierRef.current = sanitizeFiniteNumber(daoCombatMultiplier, 1, 1, 25);
  const lastArmyResetRef = useRef<{
    initialized: boolean;
    resetKey: number;
  }>({ initialized: false, resetKey: battleResetKey });

  const pushImpactSparks = (
    ix: number,
    iy: number,
    iz: number,
    burstCount: number,
    colorHex: string,
    baseScale = 1,
  ) => {
    if (prefersReducedMotion) return;
    const policy = vfxThermalPolicyRef.current;
    const cappedCount = Math.min(Math.max(0, burstCount), policy.maxParticlesPerBurst);
    if (cappedCount <= 0) return;
    const sparks = simRef.current.sparks;
    const sparkMesh = sparkMeshRef.current;
    _sparkColor.set(colorHex);
    for (let k = 0; k < cappedCount; k += 1) {
      const sIdx = sparks.cursor;
      sparks.cursor = (sparks.cursor + 1) % MAX_SOLDIER_SPARKS;
      const angle = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 2.1;
      sparks.x[sIdx] = ix + (Math.random() - 0.5) * 0.1;
      sparks.y[sIdx] = iy + Math.random() * 0.08;
      sparks.z[sIdx] = iz + (Math.random() - 0.5) * 0.1;
      sparks.vx[sIdx] = Math.cos(angle) * spd;
      sparks.vy[sIdx] = 1.4 + Math.random() * 2.2;
      sparks.vz[sIdx] = Math.sin(angle) * spd;
      const life = (0.22 + Math.random() * 0.12) * policy.durationScale;
      sparks.life[sIdx] = life;
      sparks.maxLife[sIdx] = life;
      sparks.scale[sIdx] = baseScale * (0.75 + Math.random() * 0.6);
      if (sparkMesh) {
        sparkMesh.setColorAt(sIdx, k % 3 === 0 ? _particleWhite : _sparkColor);
        sparks.dirtyColor = true;
      }
    }
  };

  const pushRaceProjectile = (
    kind: number,
    sideNum: number,
    targetKind: number,
    targetIdx: number,
    targetHeroId: string,
    sx: number,
    sy: number,
    sz: number,
    ex: number,
    ey: number,
    ez: number,
    duration: number,
    arcHeight: number,
    damage: number,
    scale: number,
    colorHex: string,
  ) => {
    const rp = simRef.current.raceProjectiles;
    const idx = rp.cursor;
    rp.cursor = (rp.cursor + 1) % MAX_RACE_PROJECTILES;
    rp.active[idx] = 1;
    rp.kind[idx] = kind;
    rp.side[idx] = sideNum;
    rp.targetKind[idx] = targetKind;
    rp.targetIdx[idx] = targetIdx;
    rp.targetHeroId[idx] = targetHeroId;
    rp.startX[idx] = sx;
    rp.startY[idx] = sy;
    rp.startZ[idx] = sz;
    rp.endX[idx] = ex;
    rp.endY[idx] = ey;
    rp.endZ[idx] = ez;
    rp.progress[idx] = 0;
    rp.duration[idx] = Math.max(0.08, duration);
    rp.arcHeight[idx] = arcHeight;
    rp.damage[idx] = damage;
    rp.scale[idx] = scale;
    rp.colorHex[idx] = colorHex;
  };

  const pushFireCone = (
    ox: number,
    oy: number,
    oz: number,
    tx: number,
    tz: number,
    length: number,
    radius: number,
    life: number,
    colorHex: string,
  ) => {
    const fc = simRef.current.fireCones;
    const idx = fc.cursor;
    fc.cursor = (fc.cursor + 1) % MAX_FIRE_CONES;
    const dx = tx - ox;
    const dz = tz - oz;
    const len = Math.hypot(dx, dz) || 1;
    fc.active[idx] = 1;
    fc.originX[idx] = ox;
    fc.originY[idx] = oy;
    fc.originZ[idx] = oz;
    fc.dirX[idx] = dx / len;
    fc.dirZ[idx] = dz / len;
    fc.length[idx] = length;
    fc.radius[idx] = radius;
    fc.life[idx] = life;
    fc.maxLife[idx] = life;
    fc.colorHex[idx] = colorHex;
  };

  const pushFireSmoke = (
    sx: number,
    sy: number,
    sz: number,
    puffCount: number,
    flameColorHex: string,
    baseScale = 1,
  ) => {
    if (prefersReducedMotion || !vfxThermalPolicyRef.current.enableSecondarySparks) return;
    const cappedPuffs = Math.min(puffCount, vfxThermalPolicyRef.current.maxParticlesPerBurst);
    const smoke = simRef.current.fireSmoke;
    const smokeMesh = fireSmokeMeshRef.current;
    for (let k = 0; k < cappedPuffs; k += 1) {
      const idx = smoke.cursor;
      smoke.cursor = (smoke.cursor + 1) % MAX_FIRE_SMOKE;
      const angle = Math.random() * Math.PI * 2;
      const spd = 0.25 + Math.random() * 0.75;
      smoke.x[idx] = sx + (Math.random() - 0.5) * 0.28;
      smoke.y[idx] = sy + Math.random() * 0.12;
      smoke.z[idx] = sz + (Math.random() - 0.5) * 0.28;
      smoke.vx[idx] = Math.cos(angle) * spd;
      smoke.vy[idx] = 0.72 + Math.random() * 0.85;
      smoke.vz[idx] = Math.sin(angle) * spd;
      const life = 0.42 + Math.random() * 0.34;
      smoke.life[idx] = life;
      smoke.maxLife[idx] = life;
      smoke.scale[idx] = baseScale * (0.7 + Math.random() * 0.65);
      if (smokeMesh) {
        if (k % 3 === 0) {
          _smokeColor.set(flameColorHex);
        } else if (k % 3 === 1) {
          _smokeColor.set('#f59e0b');
        } else {
          _smokeColor.set('#3f3f46');
        }
        smokeMesh.setColorAt(idx, _smokeColor);
        smoke.dirtyColor = true;
      }
    }
  };

  const applyDragonConeAoeDamage = (
    targetBuf: ArmyBuffers,
    ox: number,
    oz: number,
    dirX: number,
    dirZ: number,
    coneReach: number,
    minConeCos: number,
    dmg: number,
    maxHits: number,
  ) => {
    const reachSq = coneReach * coneReach;
    let hits = 0;
    for (let j = 0; j < targetBuf.count && hits < maxHits; j += 1) {
      const tst = targetBuf.state[j];
      if (tst === SOLDIER_STATE_DYING || tst === SOLDIER_STATE_DEAD) continue;
      const dx = targetBuf.x[j] - ox;
      const dz = targetBuf.z[j] - oz;
      const dSq = dx * dx + dz * dz;
      if (dSq > reachSq) continue;
      const dist = Math.sqrt(dSq) || 0.001;
      const dot = (dx * dirX + dz * dirZ) / dist;
      if (dot >= minConeCos || dist <= 0.55) {
        hits += 1;
        targetBuf.hp[j] = Math.max(0, targetBuf.hp[j] - dmg);
        targetBuf.shakeTimer[j] = 0.28;
        pushImpactSparks(targetBuf.x[j], 0.32, targetBuf.z[j], 2, '#f97316', 1.15);
        pushFireSmoke(targetBuf.x[j], 0.24, targetBuf.z[j], 2, '#fb923c', 0.9);
        if (targetBuf.hp[j] <= 0) {
          targetBuf.state[j] = SOLDIER_STATE_DYING;
          playSoldierDeathSfx();
        }
      }
    }
  };

  const spawnHeroProjectileAt = (
    originX: number,
    originZ: number,
    targetX: number,
    targetZ: number,
    heroPower: number,
    heroClassKey: BattleHeroClassKey,
    aoeRadius: number,
    maxTargets: number,
    damageScale: number,
  ) => {
    const sim = simRef.current;
    const projs = sim.projectiles;
    const idx = projs.cursor;
    projs.cursor = (projs.cursor + 1) % MAX_HERO_PROJECTILES;

    projs.active[idx] = 1;
    projs.startX[idx] = originX;
    projs.startY[idx] = 0.95;
    projs.startZ[idx] = originZ;
    projs.endX[idx] = targetX;
    projs.endY[idx] = 0.28;
    projs.endZ[idx] = targetZ;
    projs.progress[idx] = 0;
    projs.duration[idx] = prefersReducedMotion ? 0.12 : 0.28;
    projs.damage[idx] = Math.max(18, Math.round(heroPower * damageScale));
    projs.aoeRadius[idx] = aoeRadius;
    projs.maxTargets[idx] = maxTargets;
    const baseClassHex =
      heroClassKey === 'warrior'
        ? '#fbbf24'
        : heroClassKey === 'mage'
          ? '#c084fc'
          : heroClassKey === 'guardian'
            ? '#38bdf8'
            : '#34d399';
    projs.colorHex[idx] = lawVisualProfile?.hasActiveLaw
      ? tintColor(baseClassHex, lawVisualProfile.battleBurstHex, 0.55)
      : baseClassHex;
    if (lawVisualProfile?.hasActiveLaw) {
      pushImpactSparks(originX, 0.45, originZ, 5, lawVisualProfile.battleBurstHex, 1.15);
    }
  };

  const spawnHeroProjectile = (
    slotIdx: number,
    heroPower: number,
    heroClassKey: BattleHeroClassKey,
    aoeRadius: number,
    maxTargets: number,
    damageScale: number,
  ) => {
    const eBuf = simRef.current.enemy;
    let targetX = ENEMY_HOME_X;
    let targetZ = 0;
    let foundLiving = false;
    let bestFrontX = Infinity;
    for (let j = 0; j < eBuf.count; j += 1) {
      if (eBuf.state[j] === SOLDIER_STATE_MOVING || eBuf.state[j] === SOLDIER_STATE_ENGAGED) {
        if (eBuf.x[j] < bestFrontX) {
          bestFrontX = eBuf.x[j];
          targetX = eBuf.x[j];
          targetZ = eBuf.z[j];
          foundLiving = true;
        }
      }
    }
    if (!foundLiving) return;
    const slotZ = SLOT_Z_POSITIONS[slotIdx % SLOT_Z_POSITIONS.length] ?? 0;
    spawnHeroProjectileAt(
      LEFT_HERO_X + 0.3,
      slotZ,
      targetX,
      targetZ,
      heroPower,
      heroClassKey,
      aoeRadius,
      maxTargets,
      damageScale,
    );
  };

  // Expose live enemy buffer, raycast meshes, and race-specific attack FX triggers to ArenaRaycasterHandler, HeroUnit3D & EnemySquad3D
  useEffect(() => {
    bridgeRef.current.enemyBuf = simRef.current.enemy;
    bridgeRef.current.enemyHitMeshes = [
      enemyBodyRef.current,
      enemyHeadRef.current,
      enemyLeftArmRef.current,
      enemyRightArmRef.current,
    ];
    bridgeRef.current.triggerHeroStrikeEffect = (
      originX,
      originZ,
      targetX,
      targetZ,
      heroPower,
      heroClassKey,
      aoeRadius,
      maxTargets,
    ) => {
      spawnHeroProjectileAt(
        originX,
        originZ,
        targetX,
        targetZ,
        heroPower,
        heroClassKey,
        aoeRadius,
        maxTargets,
        2.9,
      );
    };
    bridgeRef.current.spawnImpactSparks = (x, y, z, colorHex, count = 6, scale = 1.25) => {
      pushImpactSparks(x, y, z, count, colorHex, scale);
    };
    bridgeRef.current.triggerRaceAttackEffect = (
      archetype,
      side,
      originX,
      originY,
      originZ,
      targetX,
      targetY,
      targetZ,
      power,
      isHeroScale = false,
    ) => {
      const profile = getRaceCombatProfile(archetype);
      const isEnemy = side === 'enemy';
      const targetBuf = isEnemy ? simRef.current.player : simRef.current.enemy;
      const scaleMult = isHeroScale ? 1.65 : 1.1;

      if (profile.mode === 'melee') {
        pushImpactSparks(targetX, targetY, targetZ, isHeroScale ? 8 : 4, '#fbbf24', scaleMult);
        playSwordDrawAndClashSfx(isHeroScale);
        if (isHeroScale) {
          bridgeRef.current.triggerCameraShake?.(0.055, 0.2);
        }
        return;
      }

      if (profile.mode === 'fire_cone') {
        const dx = targetX - originX;
        const dz = targetZ - originZ;
        const dist = Math.hypot(dx, dz) || 1;
        const dirX = dx / dist;
        const dirZ = dz / dist;
        const coneLen = isHeroScale ? 2.65 : 1.7;
        const coneRad = isHeroScale ? 0.92 : 0.52;
        const flameColor = isEnemy ? '#ef4444' : '#f97316';
        pushFireCone(
          originX + dirX * 0.28,
          originY,
          originZ + dirZ * 0.28,
          targetX,
          targetZ,
          coneLen,
          coneRad,
          0.38,
          flameColor,
        );
        pushFireSmoke(
          originX + dirX * Math.min(dist, coneLen * 0.72),
          0.26,
          originZ + dirZ * Math.min(dist, coneLen * 0.72),
          isHeroScale ? 4 : 2,
          flameColor,
          isHeroScale ? 0.95 : 0.7,
        );
        playDragonRoarAndFireSfx(isHeroScale);
        bridgeRef.current.triggerCameraShake?.(isHeroScale ? 0.085 : 0.035, isHeroScale ? 0.26 : 0.16);
        const coneDmg = Math.max(45, Math.round(power * (isHeroScale ? 1.45 : 0.85)));
        applyDragonConeAoeDamage(
          targetBuf,
          originX,
          originZ,
          dirX,
          dirZ,
          coneLen + 0.35,
          0.35,
          coneDmg,
          isHeroScale ? 6 : 4,
        );
        return;
      }

      const kind =
        profile.mode === 'arrow'
          ? RACE_PROJ_ARROW
          : profile.mode === 'laser'
            ? RACE_PROJ_LASER
            : RACE_PROJ_ORB;
      const arc = kind === RACE_PROJ_ARROW ? 0.34 : kind === RACE_PROJ_ORB ? 0.26 : 0;
      const dur = kind === RACE_PROJ_LASER ? 0.16 : kind === RACE_PROJ_ARROW ? 0.24 : 0.28;
      const color =
        kind === RACE_PROJ_ARROW
          ? isEnemy
            ? '#fb7185'
            : '#fde047'
          : kind === RACE_PROJ_LASER
            ? isEnemy
              ? '#38bdf8'
              : '#34d399'
            : isEnemy
              ? '#fb7185'
              : '#a855f7';

      if (kind === RACE_PROJ_ARROW) {
        playArrowReleaseAndHitSfx(false, isHeroScale);
      } else if (kind === RACE_PROJ_LASER) {
        playLaserShotSfx(isHeroScale);
      }

      // Find closest soldier near target point so hero ranged shots visually and mechanically hit enemy soldiers too
      let nearestSoldierIdx = -1;
      let bestSq = 1.65 * 1.65;
      for (let j = 0; j < targetBuf.count; j += 1) {
        const tst = targetBuf.state[j];
        if (tst === SOLDIER_STATE_DYING || tst === SOLDIER_STATE_DEAD) continue;
        const sdx = targetBuf.x[j] - targetX;
        const sdz = targetBuf.z[j] - targetZ;
        const dSq = sdx * sdx + sdz * sdz;
        if (dSq < bestSq) {
          bestSq = dSq;
          nearestSoldierIdx = j;
        }
      }

      const dmg = Math.max(18, Math.round(power * (isHeroScale ? 1.0 : 0.72)));
      pushRaceProjectile(
        kind,
        isEnemy ? 1 : 0,
        nearestSoldierIdx >= 0 ? TARGET_SOLDIER : TARGET_VISUAL_ONLY,
        nearestSoldierIdx,
        '',
        originX,
        originY,
        originZ,
        targetX,
        targetY,
        targetZ,
        prefersReducedMotion ? 0.1 : dur,
        arc,
        dmg,
        scaleMult,
        color,
      );
    };
    bridgeRef.current.damagePlayerSoldiers = (x, z, radius, maxHits, damage) => {
      const pBuf = simRef.current.player;
      const rSq = radius * radius;
      let hits = 0;
      for (let i = 0; i < pBuf.count && hits < maxHits; i += 1) {
        const st = pBuf.state[i];
        if (st !== SOLDIER_STATE_MOVING && st !== SOLDIER_STATE_ENGAGED) continue;
        const dx = pBuf.x[i] - x;
        const dz = pBuf.z[i] - z;
        if (dx * dx + dz * dz <= rSq) {
          hits += 1;
          pBuf.hp[i] = Math.max(0, pBuf.hp[i] - damage);
          pBuf.shakeTimer[i] = 0.28;
          if (pBuf.hp[i] <= 0) {
            pBuf.state[i] = SOLDIER_STATE_DYING;
            playSoldierDeathSfx();
          }
        }
      }
      if (hits === 0) {
        for (let i = 0; i < pBuf.count && hits < maxHits; i += 1) {
          const st = pBuf.state[i];
          if (st !== SOLDIER_STATE_MOVING && st !== SOLDIER_STATE_ENGAGED) continue;
          hits += 1;
          pBuf.hp[i] = Math.max(0, pBuf.hp[i] - damage);
          pBuf.shakeTimer[i] = 0.28;
          if (pBuf.hp[i] <= 0) {
            pBuf.state[i] = SOLDIER_STATE_DYING;
            playSoldierDeathSfx();
          }
        }
      }
    };
  });

  // Reset formations cleanly on mount, battleResetKey change, or pre-battle count/archetype update.
  // Never wipe or resurrect soldiers mid-battle if background economy ticks change army counts.
  useEffect(() => {
    const prevReset = lastArmyResetRef.current;
    const isNewBattleReset = !prevReset.initialized || prevReset.resetKey !== battleResetKey;
    if ((isBattleActive || battleOutcome !== null) && !isNewBattleReset) {
      return;
    }
    lastArmyResetRef.current = { initialized: true, resetKey: battleResetKey };

    const pBuf = createArmyBuffers(playerCount, 'player');
    const eBuf = createArmyBuffers(enemyCount, 'enemy');
    const sparks = createSparkBuffers();
    const projectiles = createProjectileBuffers();
    const aoeRings = createAoeRingBuffers();
    const raceProjectiles = createRaceProjectileBuffers();
    const fireCones = createFireConeBuffers();
    const fireSmoke = createFireSmokeBuffers();

    simRef.current = {
      player: pBuf,
      enemy: eBuf,
      sparks,
      projectiles,
      aoeRings,
      raceProjectiles,
      fireCones,
      fireSmoke,
      frameCount: 0,
      lastReportedPlayer: pBuf.count,
      lastReportedEnemy: eBuf.count,
      reportTimer: 0,
      lastStrikeId: -1,
      bossChipAccum: 0,
      bossChipTimer: 0,
      heroChipMap: {},
      heroChipTimer: 0,
    };
    bridgeRef.current.enemyBuf = eBuf;

    writeRaceArmyInstances(
      {
        body: playerBodyRef.current,
        head: playerHeadRef.current,
        leftArm: playerLeftArmRef.current,
        rightArm: playerRightArmRef.current,
        leftLeg: playerLeftLegRef.current,
        rightLeg: playerRightLegRef.current,
        weapon: playerWeaponRef.current,
        crest: playerCrestRef.current,
        extraLeft: playerExtraLeftRef.current,
        extraRight: playerExtraRightRef.current,
      },
      pBuf,
      playerArchetype,
      'player',
      0,
      false,
      false,
    );
    writeRaceArmyInstances(
      {
        body: enemyBodyRef.current,
        head: enemyHeadRef.current,
        leftArm: enemyLeftArmRef.current,
        rightArm: enemyRightArmRef.current,
        leftLeg: enemyLeftLegRef.current,
        rightLeg: enemyRightLegRef.current,
        weapon: enemyWeaponRef.current,
        crest: enemyCrestRef.current,
        extraLeft: enemyExtraLeftRef.current,
        extraRight: enemyExtraRightRef.current,
      },
      eBuf,
      enemyArchetype,
      'enemy',
      0,
      false,
      false,
    );

    if (sparkMeshRef.current) {
      for (let i = 0; i < MAX_SOLDIER_SPARKS; i += 1) {
        _sparkDummy.scale.setScalar(0);
        _sparkDummy.updateMatrix();
        sparkMeshRef.current.setMatrixAt(i, _sparkDummy.matrix);
        sparkMeshRef.current.setColorAt(i, _sparkColor.set('#fb923c'));
      }
      sparkMeshRef.current.instanceMatrix.needsUpdate = true;
      if (sparkMeshRef.current.instanceColor) sparkMeshRef.current.instanceColor.needsUpdate = true;
    }

    if (projMeshRef.current && projCoreMeshRef.current) {
      for (let i = 0; i < MAX_HERO_PROJECTILES; i += 1) {
        _projDummy.scale.setScalar(0);
        _projDummy.updateMatrix();
        projMeshRef.current.setMatrixAt(i, _projDummy.matrix);
        projCoreMeshRef.current.setMatrixAt(i, _projDummy.matrix);
        projMeshRef.current.setColorAt(i, _sparkColor.set('#fbbf24'));
      }
      projMeshRef.current.instanceMatrix.needsUpdate = true;
      projCoreMeshRef.current.instanceMatrix.needsUpdate = true;
      if (projMeshRef.current.instanceColor) projMeshRef.current.instanceColor.needsUpdate = true;
    }

    if (aoeRingMeshRef.current) {
      for (let i = 0; i < MAX_AOE_RINGS; i += 1) {
        _ringDummy.scale.setScalar(0);
        _ringDummy.updateMatrix();
        aoeRingMeshRef.current.setMatrixAt(i, _ringDummy.matrix);
        aoeRingMeshRef.current.setColorAt(i, _sparkColor.set('#fbbf24'));
      }
      aoeRingMeshRef.current.instanceMatrix.needsUpdate = true;
      if (aoeRingMeshRef.current.instanceColor) aoeRingMeshRef.current.instanceColor.needsUpdate = true;
    }

    const zeroMeshes = [
      arrowMeshRef.current,
      laserMeshRef.current,
      magicOrbMeshRef.current,
    ];
    for (const m of zeroMeshes) {
      if (!m) continue;
      for (let i = 0; i < MAX_RACE_PROJECTILES; i += 1) {
        _projDummy.scale.setScalar(0);
        _projDummy.updateMatrix();
        m.setMatrixAt(i, _projDummy.matrix);
        m.setColorAt(i, _sparkColor.set('#ffffff'));
      }
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }

    if (fireConeOuterRef.current && fireConeInnerRef.current) {
      for (let i = 0; i < MAX_FIRE_CONES; i += 1) {
        _projDummy.scale.setScalar(0);
        _projDummy.updateMatrix();
        fireConeOuterRef.current.setMatrixAt(i, _projDummy.matrix);
        fireConeInnerRef.current.setMatrixAt(i, _projDummy.matrix);
        fireConeOuterRef.current.setColorAt(i, _sparkColor.set('#f97316'));
      }
      fireConeOuterRef.current.instanceMatrix.needsUpdate = true;
      fireConeInnerRef.current.instanceMatrix.needsUpdate = true;
      if (fireConeOuterRef.current.instanceColor) {
        fireConeOuterRef.current.instanceColor.needsUpdate = true;
      }
    }

    if (fireSmokeMeshRef.current) {
      for (let i = 0; i < MAX_FIRE_SMOKE; i += 1) {
        _smokeDummy.scale.setScalar(0);
        _smokeDummy.updateMatrix();
        fireSmokeMeshRef.current.setMatrixAt(i, _smokeDummy.matrix);
        fireSmokeMeshRef.current.setColorAt(i, _smokeColor.set('#52525b'));
      }
      fireSmokeMeshRef.current.instanceMatrix.needsUpdate = true;
      if (fireSmokeMeshRef.current.instanceColor) {
        fireSmokeMeshRef.current.instanceColor.needsUpdate = true;
      }
    }

    onCountsRef.current?.(pBuf.count, eBuf.count);
  }, [playerCount, enemyCount, battleResetKey, playerArchetype, enemyArchetype, isBattleActive, battleOutcome]);

  // Manual / turn hero strike triggers race-appropriate attack (melee races strike in close without projectiles).
  // Uses computeSafeSoldierStrikeDamage so «مهارت» creates dramatic damage + VFX WITHOUT wiping all soldiers at once.
  useEffect(() => {
    if (!strikeRequest) return;
    if (simRef.current.lastStrikeId === strikeRequest.id) return;
    simRef.current.lastStrikeId = strikeRequest.id;

    const isSpecialSkill = Boolean(strikeRequest.isSpecialSkill);
    const activeSquad = squadRef.current.slice(0, 5);
    const hero = activeSquad[strikeRequest.slotIndex] ?? activeSquad[0];
    const safeBasePower = sanitizeFiniteNumber(hero?.power, 85, 10, 100000);
    const heroPower = safeBasePower * daoCombatMultiplierRef.current;
    const playerProfile = getRaceCombatProfile(playerArchetype);
    const strikeSpec = computeSafeSoldierStrikeDamage({
      heroPower,
      soldierMaxHp: 100,
      isSpecialSkill,
      isMelee: playerProfile.isMelee,
    });

    if (isSpecialSkill) {
      // Clear, unmistakable skill burst VFX over enemy frontline while keeping surviving troops visible
      const skillColor =
        strikeRequest.heroClassKey === 'mage'
          ? '#c084fc'
          : strikeRequest.heroClassKey === 'guardian'
            ? '#38bdf8'
            : '#fbbf24';
      pushImpactSparks(ENEMY_HOME_X - 0.25, 0.72, 0, 18, skillColor, 1.65);
      const skillVfxKind: CombatVfxKind =
        strikeRequest.heroClassKey === 'mage' || strikeRequest.heroClassKey === 'researcher'
          ? 'magic_cast'
          : strikeRequest.heroClassKey === 'guardian'
            ? 'shield_block'
            : 'crit_slash';
      bridgeRef.current.spawnCombatVfxBurst?.(
        skillVfxKind,
        ENEMY_HOME_X - 0.15,
        0.95,
        0,
        skillColor,
        1.55,
      );
      bridgeRef.current.triggerCameraShake?.(0.085, 0.22);
    }

    if (strikeRequest.heroClassKey === 'guardian') {
      bridgeRef.current.spawnCombatVfxBurst?.(
        'shield_block',
        LEFT_HERO_X + 0.35,
        0.95,
        0,
        '#38bdf8',
        1.35,
      );
      if (!isSpecialSkill) {
        return;
      }
    }

    if (playerProfile.isMelee) {
      // Melee heroes charge into close range and execute a physical cleave/spin with sparks (zero projectile)
      pushImpactSparks(
        ENEMY_HOME_X - 0.35,
        0.55,
        0,
        isSpecialSkill ? 16 : 10,
        isSpecialSkill ? '#fde047' : '#fbbf24',
        isSpecialSkill ? 1.55 : 1.35,
      );
      playSwordDrawAndClashSfx(true);
      bridgeRef.current.triggerCameraShake?.(isSpecialSkill ? 0.085 : 0.065, 0.22);
      const eBuf = simRef.current.enemy;
      const dmg = strikeSpec.damagePerSoldier;
      let hits = 0;
      for (let j = 0; j < eBuf.count && hits < strikeSpec.maxTargets; j += 1) {
        const est = eBuf.state[j];
        if (est !== SOLDIER_STATE_MOVING && est !== SOLDIER_STATE_ENGAGED) continue;
        if (Math.hypot(eBuf.x[j] - ENEMY_HOME_X, eBuf.z[j]) <= strikeSpec.aoeRadius) {
          hits += 1;
          eBuf.hp[j] = Math.max(0, eBuf.hp[j] - dmg);
          eBuf.shakeTimer[j] = isSpecialSkill ? 0.36 : 0.26;
          if (eBuf.hp[j] <= 0) {
            eBuf.state[j] = SOLDIER_STATE_DYING;
            playSoldierDeathSfx();
          }
        }
      }
      return;
    }

    if (playerProfile.mode === 'fire_cone') {
      const slotZ = SLOT_Z_POSITIONS[strikeRequest.slotIndex % SLOT_Z_POSITIONS.length] ?? 0;
      bridgeRef.current.triggerRaceAttackEffect?.(
        'dragon',
        'player',
        ENEMY_STRIKE_FRONT_X - 0.1,
        0.55,
        slotZ * 0.25,
        ENEMY_HOME_X,
        0.35,
        0,
        strikeSpec.damagePerSoldier,
        true,
      );
      return;
    }

    if (playerProfile.mode === 'arrow' || playerProfile.mode === 'laser') {
      const slotZ = SLOT_Z_POSITIONS[strikeRequest.slotIndex % SLOT_Z_POSITIONS.length] ?? 0;
      bridgeRef.current.triggerRaceAttackEffect?.(
        playerArchetype,
        'player',
        LEFT_HERO_X + 0.35,
        0.72,
        slotZ,
        ENEMY_HOME_X,
        0.4,
        0,
        strikeSpec.damagePerSoldier,
        true,
      );
      return;
    }

    spawnHeroProjectile(
      strikeRequest.slotIndex,
      strikeSpec.damagePerSoldier,
      strikeRequest.heroClassKey,
      strikeSpec.aoeRadius,
      strikeSpec.maxTargets,
      1.0,
    );
  }, [strikeRequest, prefersReducedMotion, playerArchetype]);

  // On battle outcome, finish off defeated side cleanly
  useEffect(() => {
    const sim = simRef.current;
    if (battleOutcome === 'VICTORY') {
      for (let i = 0; i < sim.enemy.count; i += 1) {
        if (
          sim.enemy.state[i] === SOLDIER_STATE_MOVING ||
          sim.enemy.state[i] === SOLDIER_STATE_ENGAGED
        ) {
          sim.enemy.hp[i] = 0;
          sim.enemy.state[i] = SOLDIER_STATE_DYING;
        }
      }
    } else if (battleOutcome === 'DEFEAT') {
      for (let i = 0; i < sim.player.count; i += 1) {
        if (
          sim.player.state[i] === SOLDIER_STATE_MOVING ||
          sim.player.state[i] === SOLDIER_STATE_ENGAGED
        ) {
          sim.player.hp[i] = 0;
          sim.player.state[i] = SOLDIER_STATE_DYING;
        }
      }
    }
  }, [battleOutcome]);

  useFrame((state, delta) => {
    const sim = simRef.current;
    const pBuf = sim.player;
    const eBuf = sim.enemy;
    const sparks = sim.sparks;
    const projs = sim.projectiles;
    const rings = sim.aoeRings;
    const raceProjs = sim.raceProjectiles;
    const fireCones = sim.fireCones;
    const fireSmoke = sim.fireSmoke;
    const sparkMesh = sparkMeshRef.current;
    const projMesh = projMeshRef.current;
    const projCoreMesh = projCoreMeshRef.current;
    const ringMesh = aoeRingMeshRef.current;
    const arrowMesh = arrowMeshRef.current;
    const laserMesh = laserMeshRef.current;
    const orbMesh = magicOrbMeshRef.current;
    const coneOuterMesh = fireConeOuterRef.current;
    const coneInnerMesh = fireConeInnerRef.current;
    const fireSmokeMesh = fireSmokeMeshRef.current;

    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.elapsedTime;
    sim.frameCount += 1;

    const spawnSparks = pushImpactSparks;

    const spawnAoeRing = (
      rx: number,
      ry: number,
      rz: number,
      maxRadius: number,
      colorHex: string,
      duration = 0.42,
    ) => {
      const rIdx = rings.cursor;
      rings.cursor = (rings.cursor + 1) % MAX_AOE_RINGS;
      rings.active[rIdx] = 1;
      rings.x[rIdx] = rx;
      rings.y[rIdx] = ry;
      rings.z[rIdx] = rz;
      rings.life[rIdx] = duration;
      rings.maxLife[rIdx] = duration;
      rings.maxRadius[rIdx] = maxRadius;
      rings.colorHex[rIdx] = colorHex;
      if (ringMesh) {
        ringMesh.setColorAt(rIdx, _sparkColor.set(colorHex));
        if (ringMesh.instanceColor) ringMesh.instanceColor.needsUpdate = true;
      }
    };

    const findNearestLiving = (
      sx: number,
      sz: number,
      targetBuf: ArmyBuffers,
    ): number => {
      let bestIdx = -1;
      let bestDistSq = Infinity;
      for (let j = 0; j < targetBuf.count; j += 1) {
        const tst = targetBuf.state[j];
        if (tst === SOLDIER_STATE_DYING || tst === SOLDIER_STATE_DEAD) continue;
        const dx = targetBuf.x[j] - sx;
        const dz = targetBuf.z[j] - sz;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = j;
        }
      }
      return bestIdx;
    };

    // Advance luminous Hero magic projectiles & detonate AOE damage on arrival
    if (projMesh && projCoreMesh) {
      let colorDirty = false;
      for (let i = 0; i < MAX_HERO_PROJECTILES; i += 1) {
        if (projs.active[i] === 0) {
          _projDummy.scale.setScalar(0);
          _projDummy.updateMatrix();
          projMesh.setMatrixAt(i, _projDummy.matrix);
          projCoreMesh.setMatrixAt(i, _projDummy.matrix);
          continue;
        }

        projs.progress[i] += dt / Math.max(0.08, projs.duration[i]);
        const t = Math.min(1, projs.progress[i]);
        const px = THREE.MathUtils.lerp(projs.startX[i], projs.endX[i], t);
        const pz = THREE.MathUtils.lerp(projs.startZ[i], projs.endZ[i], t);
        const arcY = THREE.MathUtils.lerp(projs.startY[i], projs.endY[i], t) + Math.sin(t * Math.PI) * 1.1;

        _projDummy.position.set(px, arcY, pz);
        _projDummy.rotation.set(elapsed * 8 + i, elapsed * 10, 0);
        _projDummy.scale.setScalar(1.25);
        _projDummy.updateMatrix();
        projMesh.setMatrixAt(i, _projDummy.matrix);

        _projDummy.scale.setScalar(0.72);
        _projDummy.updateMatrix();
        projCoreMesh.setMatrixAt(i, _projDummy.matrix);

        projMesh.setColorAt(i, _sparkColor.set(projs.colorHex[i]));
        colorDirty = true;

        if (t >= 1) {
          projs.active[i] = 0;
          const impactX = projs.endX[i];
          const impactZ = projs.endZ[i];
          const radiusSq = projs.aoeRadius[i] * projs.aoeRadius[i];
          const maxHits = projs.maxTargets[i];
          const aoeDmg = projs.damage[i];
          const pColor = projs.colorHex[i];

          spawnAoeRing(impactX, 0.08, impactZ, projs.aoeRadius[i], pColor, 0.42);
          spawnSparks(impactX, 0.35, impactZ, 12, pColor, 1.55);
          bridgeRef.current.triggerCameraShake?.(0.075, 0.22);

          let hitsApplied = 0;
          for (let j = 0; j < eBuf.count && hitsApplied < maxHits; j += 1) {
            const est = eBuf.state[j];
            if (est !== SOLDIER_STATE_MOVING && est !== SOLDIER_STATE_ENGAGED) continue;
            const dx = eBuf.x[j] - impactX;
            const dz = eBuf.z[j] - impactZ;
            if (dx * dx + dz * dz <= radiusSq) {
              hitsApplied += 1;
              eBuf.hp[j] = Math.max(0, eBuf.hp[j] - aoeDmg);
              eBuf.shakeTimer[j] = 0.28;
              spawnSparks(eBuf.x[j], 0.26, eBuf.z[j], 3, pColor, 1.2);
              if (eBuf.hp[j] <= 0) {
                eBuf.state[j] = SOLDIER_STATE_DYING;
                playSoldierDeathSfx();
              }
            }
          }
        }
      }
      projMesh.instanceMatrix.needsUpdate = true;
      projCoreMesh.instanceMatrix.needsUpdate = true;
      if (colorDirty && projMesh.instanceColor) {
        projMesh.instanceColor.needsUpdate = true;
      }
    }

    // Advance Race Projectiles (Arrows, Straight Lasers, Glowing Magic Orbs)
    if (arrowMesh && laserMesh && orbMesh) {
      let arrowColorDirty = false;
      let laserColorDirty = false;
      let orbColorDirty = false;

      for (let i = 0; i < MAX_RACE_PROJECTILES; i += 1) {
        if (raceProjs.active[i] === 0) {
          _projPosVec.set(0, -5, 0);
          _projQuat.identity();
          _projMat.compose(_projPosVec, _projQuat, _zeroScaleVec);
          arrowMesh.setMatrixAt(i, _projMat);
          laserMesh.setMatrixAt(i, _projMat);
          orbMesh.setMatrixAt(i, _projMat);
          continue;
        }

        const kind = raceProjs.kind[i];
        raceProjs.progress[i] += dt / Math.max(0.06, raceProjs.duration[i]);
        const t = Math.min(1, raceProjs.progress[i]);

        const sx = raceProjs.startX[i];
        const sy = raceProjs.startY[i];
        const sz = raceProjs.startZ[i];
        const ex = raceProjs.endX[i];
        const ey = raceProjs.endY[i];
        const ez = raceProjs.endZ[i];

        const px = THREE.MathUtils.lerp(sx, ex, t);
        const pz = THREE.MathUtils.lerp(sz, ez, t);
        const arc = raceProjs.arcHeight[i];
        const py = THREE.MathUtils.lerp(sy, ey, t) + Math.sin(t * Math.PI) * arc;

        // Tangent direction for crisp arrow / laser orientation
        const dx = ex - sx;
        const dz = ez - sz;
        const dy = ey - sy + Math.cos(t * Math.PI) * Math.PI * arc;
        _projDirVec.set(dx, dy, dz);
        if (_projDirVec.lengthSq() < 0.00001) {
          _projDirVec.set(raceProjs.side[i] === 0 ? 1 : -1, 0, 0);
        } else {
          _projDirVec.normalize();
        }
        _projQuat.setFromUnitVectors(_yAxis, _projDirVec);

        const s = raceProjs.scale[i];
        _projPosVec.set(px, py, pz);

        if (kind === RACE_PROJ_ARROW) {
          _projScaleVec.set(s, s, s);
          _projMat.compose(_projPosVec, _projQuat, _projScaleVec);
          arrowMesh.setMatrixAt(i, _projMat);
          arrowMesh.setColorAt(i, _sparkColor.set(raceProjs.colorHex[i]));
          arrowColorDirty = true;

          _projMat.compose(_projPosVec, _projQuat, _zeroScaleVec);
          laserMesh.setMatrixAt(i, _projMat);
          orbMesh.setMatrixAt(i, _projMat);
        } else if (kind === RACE_PROJ_LASER) {
          _projScaleVec.set(s, s, s);
          _projMat.compose(_projPosVec, _projQuat, _projScaleVec);
          laserMesh.setMatrixAt(i, _projMat);
          laserMesh.setColorAt(i, _sparkColor.set(raceProjs.colorHex[i]));
          laserColorDirty = true;

          _projMat.compose(_projPosVec, _projQuat, _zeroScaleVec);
          arrowMesh.setMatrixAt(i, _projMat);
          orbMesh.setMatrixAt(i, _projMat);
        } else {
          _projScaleVec.set(s, s, s);
          _projMat.compose(_projPosVec, _projQuat, _projScaleVec);
          orbMesh.setMatrixAt(i, _projMat);
          orbMesh.setColorAt(i, _sparkColor.set(raceProjs.colorHex[i]));
          orbColorDirty = true;

          _projMat.compose(_projPosVec, _projQuat, _zeroScaleVec);
          arrowMesh.setMatrixAt(i, _projMat);
          laserMesh.setMatrixAt(i, _projMat);
        }

        if (t >= 1) {
          raceProjs.active[i] = 0;
          const tk = raceProjs.targetKind[i];
          const tIdx = raceProjs.targetIdx[i];
          const dmg = raceProjs.damage[i];
          const targetArmy = raceProjs.side[i] === 0 ? eBuf : pBuf;
          const pColor = raceProjs.colorHex[i];
          const isHighScale = raceProjs.scale[i] > 1.25;

          // Projectile hit VFX: crisp sparks; reserve floor rings for high-scale hero shots to avoid ring spam
          spawnSparks(
            ex,
            Math.max(0.22, ey),
            ez,
            kind === RACE_PROJ_LASER ? 4 : 3,
            pColor,
            isHighScale ? 1.15 : 0.85,
          );
          if (isHighScale) {
            spawnAoeRing(
              ex,
              Math.max(0.08, ey * 0.55),
              ez,
              kind === RACE_PROJ_LASER ? 0.36 : 0.28,
              pColor,
              0.22,
            );
          }
          if (kind === RACE_PROJ_ARROW) {
            playArrowReleaseAndHitSfx(true, isHighScale);
          }

          const safeDmg = sanitizeFiniteNumber(dmg, 1, 0, 100000);
          if (tk === TARGET_SOLDIER && tIdx >= 0 && tIdx < targetArmy.count) {
            const tst = targetArmy.state[tIdx];
            if (tst === SOLDIER_STATE_MOVING || tst === SOLDIER_STATE_ENGAGED) {
              targetArmy.hp[tIdx] = Math.max(0, targetArmy.hp[tIdx] - safeDmg);
              targetArmy.shakeTimer[tIdx] = 0.24;
              if (targetArmy.hp[tIdx] <= 0) {
                targetArmy.state[tIdx] = SOLDIER_STATE_DYING;
                playSoldierDeathSfx();
              }
            }
          } else if (tk === TARGET_BOSS) {
            sim.bossChipAccum += Math.max(0.5, safeDmg);
          } else if (tk === TARGET_HERO) {
            const hid = raceProjs.targetHeroId[i];
            if (hid) {
              sim.heroChipMap[hid] = (sim.heroChipMap[hid] ?? 0) + Math.max(1, Math.round(safeDmg));
            }
          }
        }
      }

      arrowMesh.instanceMatrix.needsUpdate = true;
      laserMesh.instanceMatrix.needsUpdate = true;
      orbMesh.instanceMatrix.needsUpdate = true;
      if (arrowColorDirty && arrowMesh.instanceColor) arrowMesh.instanceColor.needsUpdate = true;
      if (laserColorDirty && laserMesh.instanceColor) laserMesh.instanceColor.needsUpdate = true;
      if (orbColorDirty && orbMesh.instanceColor) orbMesh.instanceColor.needsUpdate = true;
    }

    // Advance Dragon Fire Breath Cones (ConeGeometry expanding outward from Dragon's mouth)
    if (coneOuterMesh && coneInnerMesh) {
      let coneColorDirty = false;
      for (let i = 0; i < MAX_FIRE_CONES; i += 1) {
        if (fireCones.active[i] === 0) {
          _projPosVec.set(0, -5, 0);
          _projQuat.identity();
          _projMat.compose(_projPosVec, _projQuat, _zeroScaleVec);
          coneOuterMesh.setMatrixAt(i, _projMat);
          coneInnerMesh.setMatrixAt(i, _projMat);
          continue;
        }

        fireCones.life[i] -= dt;
        if (fireCones.life[i] <= 0) {
          fireCones.active[i] = 0;
          _projPosVec.set(0, -5, 0);
          _projQuat.identity();
          _projMat.compose(_projPosVec, _projQuat, _zeroScaleVec);
          coneOuterMesh.setMatrixAt(i, _projMat);
          coneInnerMesh.setMatrixAt(i, _projMat);
          continue;
        }

        const progress = 1 - fireCones.life[i] / Math.max(0.01, fireCones.maxLife[i]);
        const growth = progress < 0.3 ? progress / 0.3 : 1;
        const fadeOut = progress > 0.7 ? Math.max(0.05, 1 - (progress - 0.7) / 0.3) : 1;
        const currentLen = fireCones.length[i] * (0.35 + 0.65 * growth);
        const currentRad = fireCones.radius[i] * (0.45 + 0.55 * growth) * fadeOut;

        const dirX = fireCones.dirX[i];
        const dirZ = fireCones.dirZ[i];
        // ConeGeometry tip is +Y and wide mouth is -Y; align -Y with flight dir so tip stays at Dragon snout
        _projDirVec.set(dirX, -0.08, dirZ).normalize();
        _projQuat.setFromUnitVectors(_negYAxis, _projDirVec);

        const cx = fireCones.originX[i] + dirX * (currentLen * 0.5);
        const cy = fireCones.originY[i];
        const cz = fireCones.originZ[i] + dirZ * (currentLen * 0.5);
        _projPosVec.set(cx, cy, cz);

        const radScale = currentRad / 0.46;
        _projScaleVec.set(radScale, currentLen, radScale);
        _projMat.compose(_projPosVec, _projQuat, _projScaleVec);
        coneOuterMesh.setMatrixAt(i, _projMat);
        coneOuterMesh.setColorAt(i, _sparkColor.set(fireCones.colorHex[i]));
        coneColorDirty = true;

        _projScaleVec.set(radScale * 0.85, currentLen * 0.86, radScale * 0.85);
        _projMat.compose(_projPosVec, _projQuat, _projScaleVec);
        coneInnerMesh.setMatrixAt(i, _projMat);
      }
      coneOuterMesh.instanceMatrix.needsUpdate = true;
      coneInnerMesh.instanceMatrix.needsUpdate = true;
      if (coneColorDirty && coneOuterMesh.instanceColor) {
        coneOuterMesh.instanceColor.needsUpdate = true;
      }
    }

    // Update expanding Hero AOE Shockwave Rings
    if (ringMesh) {
      for (let i = 0; i < MAX_AOE_RINGS; i += 1) {
        if (rings.active[i] === 0) {
          _ringDummy.scale.setScalar(0);
          _ringDummy.updateMatrix();
          ringMesh.setMatrixAt(i, _ringDummy.matrix);
          continue;
        }
        rings.life[i] -= dt;
        if (rings.life[i] <= 0) {
          rings.active[i] = 0;
          _ringDummy.scale.setScalar(0);
          _ringDummy.updateMatrix();
          ringMesh.setMatrixAt(i, _ringDummy.matrix);
          continue;
        }
        const t = 1 - rings.life[i] / rings.maxLife[i];
        const radius = Math.max(0.08, t * rings.maxRadius[i]);
        const ringThick = Math.max(0.05, 1 - t);
        _ringDummy.position.set(rings.x[i], rings.y[i], rings.z[i]);
        _ringDummy.rotation.set(-Math.PI / 2, 0, 0);
        _ringDummy.scale.set(radius, radius, ringThick);
        _ringDummy.updateMatrix();
        ringMesh.setMatrixAt(i, _ringDummy.matrix);
      }
      ringMesh.instanceMatrix.needsUpdate = true;
    }

    const stepArmy = (
      selfBuf: ArmyBuffers,
      otherBuf: ArmyBuffers,
      archetype: RaceArchetype,
      forwardDir: 1 | -1,
      minDamage: number,
      maxDamage: number,
      hitSparkColor: string,
    ): number => {
      let aliveCount = 0;
      const profile = getRaceCombatProfile(archetype);
      const engageDist = profile.soldierEngageDist;
      const engageSq = engageDist * engageDist;
      const bridge = bridgeRef.current;
      const sideNum = forwardDir === 1 ? 0 : 1;
      const stepDt = forwardDir === -1 ? dt * clampEnemySlowMultiplier(bridge.enemySlowMultiplier) : dt;

      for (let i = 0; i < selfBuf.count; i += 1) {
        const st = selfBuf.state[i];
        if (st === SOLDIER_STATE_DEAD) continue;

        if (st === SOLDIER_STATE_DYING) {
          selfBuf.deathScale[i] = Math.max(0, selfBuf.deathScale[i] - dt * 1.85);
          if (selfBuf.deathScale[i] <= 0.01) {
            selfBuf.deathScale[i] = 0;
            selfBuf.state[i] = SOLDIER_STATE_DEAD;
          }
          continue;
        }

        aliveCount += 1;

        if (selfBuf.shakeTimer[i] > 0) {
          selfBuf.shakeTimer[i] = Math.max(0, selfBuf.shakeTimer[i] - dt);
        }
        if (selfBuf.lungeTimer[i] > 0) {
          selfBuf.lungeTimer[i] = Math.max(0, selfBuf.lungeTimer[i] - dt);
        }

        if (!isBattleActive) continue;

        let tIdx = selfBuf.targetIdx[i];
        const targetAlive =
          tIdx >= 0 &&
          tIdx < otherBuf.count &&
          otherBuf.state[tIdx] !== SOLDIER_STATE_DYING &&
          otherBuf.state[tIdx] !== SOLDIER_STATE_DEAD;

        if (!targetAlive) {
          selfBuf.state[i] = SOLDIER_STATE_MOVING;
          if (tIdx === -1 || (i + sim.frameCount) % 6 === 0) {
            tIdx = findNearestLiving(selfBuf.x[i], selfBuf.z[i], otherBuf);
            selfBuf.targetIdx[i] = tIdx;
          } else {
            tIdx = -1;
          }
        }

        if (tIdx >= 0) {
          const dx = otherBuf.x[tIdx] - selfBuf.x[i];
          const dz = otherBuf.z[tIdx] - selfBuf.z[i];
          const distSq = dx * dx + dz * dz;
          selfBuf.facingYaw[i] = Math.atan2(dx, dz);

          if (distSq <= engageSq) {
            selfBuf.state[i] = SOLDIER_STATE_ENGAGED;
            selfBuf.attackTimer[i] -= stepDt;
            if (selfBuf.attackTimer[i] <= 0) {
              selfBuf.attackTimer[i] += profile.attackInterval;
              selfBuf.lungeTimer[i] = profile.isMelee ? 0.28 : 0.2;
              const dmg = minDamage + Math.random() * (maxDamage - minDamage);

              if (profile.mode === 'melee') {
                // Orcs & Humans: Pure Close-Range Melee (No Projectiles + Lunge/Spin anim)
                otherBuf.hp[tIdx] = Math.max(0, otherBuf.hp[tIdx] - dmg);
                otherBuf.shakeTimer[tIdx] = 0.24;
                const impactX = (selfBuf.x[i] + otherBuf.x[tIdx]) * 0.5;
                const impactZ = (selfBuf.z[i] + otherBuf.z[tIdx]) * 0.5;
                spawnSparks(impactX, 0.24, impactZ, 2, hitSparkColor, 0.96);
                playSwordDrawAndClashSfx(false);
                if (otherBuf.hp[tIdx] <= 0) {
                  otherBuf.state[tIdx] = SOLDIER_STATE_DYING;
                  playSoldierDeathSfx();
                }
              } else if (profile.mode === 'fire_cone') {
                // Dragons: ConeGeometry Flame Breath from mouth + smoke puffs + AOE damage
                const dist = Math.sqrt(distSq) || 1;
                const dirX = dx / dist;
                const dirZ = dz / dist;
                const flameColor = forwardDir === 1 ? '#f97316' : '#ef4444';
                pushFireCone(
                  selfBuf.x[i] + dirX * 0.18,
                  0.26,
                  selfBuf.z[i] + dirZ * 0.18,
                  otherBuf.x[tIdx],
                  otherBuf.z[tIdx],
                  1.55,
                  0.46,
                  0.32,
                  flameColor,
                );
                pushFireSmoke(
                  otherBuf.x[tIdx],
                  0.24,
                  otherBuf.z[tIdx],
                  1,
                  flameColor,
                  0.72,
                );
                playDragonRoarAndFireSfx(false);
                bridge.triggerCameraShake?.(0.028, 0.15);
                applyDragonConeAoeDamage(
                  otherBuf,
                  selfBuf.x[i],
                  selfBuf.z[i],
                  dirX,
                  dirZ,
                  1.8,
                  0.4,
                  dmg * 0.85,
                  4,
                );
              } else {
                // Elves (Arrows), Cyborgs (Straight Lasers), Angels/Aliens (Magic Orbs)
                const kind =
                  profile.mode === 'arrow'
                    ? RACE_PROJ_ARROW
                    : profile.mode === 'laser'
                      ? RACE_PROJ_LASER
                      : RACE_PROJ_ORB;
                const arc = kind === RACE_PROJ_ARROW ? 0.34 : kind === RACE_PROJ_ORB ? 0.25 : 0;
                const dur = kind === RACE_PROJ_LASER ? 0.15 : kind === RACE_PROJ_ARROW ? 0.22 : 0.28;
                const projColor =
                  kind === RACE_PROJ_ARROW
                    ? forwardDir === 1
                      ? '#fde047'
                      : '#fb7185'
                    : kind === RACE_PROJ_LASER
                      ? forwardDir === 1
                        ? '#34d399'
                        : '#38bdf8'
                      : forwardDir === 1
                        ? '#a855f7'
                        : '#fb7185';
                if (kind === RACE_PROJ_ARROW) {
                  playArrowReleaseAndHitSfx(false, false);
                } else if (kind === RACE_PROJ_LASER) {
                  playLaserShotSfx(false);
                }
                pushRaceProjectile(
                  kind,
                  sideNum,
                  TARGET_SOLDIER,
                  tIdx,
                  '',
                  selfBuf.x[i],
                  0.24,
                  selfBuf.z[i],
                  otherBuf.x[tIdx],
                  0.22,
                  otherBuf.z[tIdx],
                  prefersReducedMotion ? 0.1 : dur,
                  arc,
                  dmg,
                  1.0,
                  projColor,
                );
              }
            }
          } else {
            selfBuf.state[i] = SOLDIER_STATE_MOVING;
            const dist = Math.sqrt(distSq);
            const step = Math.min(dist - engageDist * 0.85, SOLDIER_MARCH_SPEED * stepDt);
            if (step > 0) {
              selfBuf.x[i] += (dx / dist) * step;
              selfBuf.z[i] += (dz / dist) * step;
            }
          }
        } else if (forwardDir === 1 && isEnemyBossAlive) {
          // No enemy soldiers remain -> surviving player soldiers attack the Enemy Boss
          const bx = bridge.bossGroup ? bridge.bossGroup.position.x : ENEMY_HOME_X;
          const bz = bridge.bossGroup ? bridge.bossGroup.position.z : 0;
          const dx = bx - selfBuf.x[i];
          const dz = bz - selfBuf.z[i];
          const dist = Math.hypot(dx, dz);
          const bossStopDist = Math.max(1.15, engageDist * 0.9);
          selfBuf.facingYaw[i] = Math.atan2(dx, dz);

          if (dist <= bossStopDist) {
            selfBuf.state[i] = SOLDIER_STATE_ENGAGED;
            selfBuf.attackTimer[i] -= dt;
            if (selfBuf.attackTimer[i] <= 0) {
              selfBuf.attackTimer[i] += profile.attackInterval;
              selfBuf.lungeTimer[i] = profile.isMelee ? 0.28 : 0.2;

              if (profile.mode === 'melee') {
                sim.bossChipAccum += 3 * daoCombatMultiplierRef.current;
                spawnSparks(bx - 0.35, 0.45, bz + (Math.random() - 0.5) * 0.5, 2, hitSparkColor, 1.0);
                playSwordDrawAndClashSfx(false);
              } else if (profile.mode === 'fire_cone') {
                const dirX = dx / Math.max(0.001, dist);
                const dirZ = dz / Math.max(0.001, dist);
                pushFireCone(
                  selfBuf.x[i] + dirX * 0.18,
                  0.28,
                  selfBuf.z[i] + dirZ * 0.18,
                  bx,
                  bz,
                  1.6,
                  0.48,
                  0.32,
                  '#f97316',
                );
                pushFireSmoke(bx - 0.2, 0.3, bz, 3, '#fb923c', 0.95);
                playDragonRoarAndFireSfx(false);
                bridge.triggerCameraShake?.(0.028, 0.15);
                sim.bossChipAccum += 3 * daoCombatMultiplierRef.current;
              } else {
                const kind =
                  profile.mode === 'arrow'
                    ? RACE_PROJ_ARROW
                    : profile.mode === 'laser'
                      ? RACE_PROJ_LASER
                      : RACE_PROJ_ORB;
                if (kind === RACE_PROJ_ARROW) {
                  playArrowReleaseAndHitSfx(false, false);
                } else if (kind === RACE_PROJ_LASER) {
                  playLaserShotSfx(false);
                }
                pushRaceProjectile(
                  kind,
                  0,
                  TARGET_BOSS,
                  -1,
                  '',
                  selfBuf.x[i],
                  0.26,
                  selfBuf.z[i],
                  bx,
                  0.55,
                  bz,
                  0.2,
                  kind === RACE_PROJ_ARROW ? 0.3 : 0,
                  3 * daoCombatMultiplierRef.current,
                  1.0,
                  kind === RACE_PROJ_ARROW ? '#fde047' : kind === RACE_PROJ_LASER ? '#34d399' : '#a855f7',
                );
              }
            }
          } else {
            selfBuf.state[i] = SOLDIER_STATE_MOVING;
            const step = Math.min(dist - bossStopDist * 0.85, SOLDIER_MARCH_SPEED * dt);
            if (step > 0) {
              selfBuf.x[i] += (dx / Math.max(0.001, dist)) * step;
              selfBuf.z[i] += (dz / Math.max(0.001, dist)) * step;
            }
          }
        } else if (forwardDir === -1) {
          // No player soldiers remain -> surviving enemy soldiers target nearest living player hero
          let nearestHeroId: string | null = null;
          let hx = -1.5;
          let hz = 0;
          let bestDist = Infinity;
          for (const hid in bridge.heroGroups) {
            const hgrp = bridge.heroGroups[hid];
            if (!hgrp || bridge.deadHeroIds.has(hid)) continue;
            const d = Math.hypot(hgrp.position.x - selfBuf.x[i], hgrp.position.z - selfBuf.z[i]);
            if (d < bestDist) {
              bestDist = d;
              nearestHeroId = hid;
              hx = hgrp.position.x;
              hz = hgrp.position.z;
            }
          }
          if (nearestHeroId) {
            const dx = hx - selfBuf.x[i];
            const dz = hz - selfBuf.z[i];
            const heroStopDist = Math.max(0.85, engageDist * 0.9);
            selfBuf.facingYaw[i] = Math.atan2(dx, dz);

            if (bestDist <= heroStopDist) {
              selfBuf.state[i] = SOLDIER_STATE_ENGAGED;
              selfBuf.attackTimer[i] -= stepDt;
              if (selfBuf.attackTimer[i] <= 0) {
                selfBuf.attackTimer[i] += profile.attackInterval;
                selfBuf.lungeTimer[i] = profile.isMelee ? 0.28 : 0.2;

                if (profile.mode === 'melee') {
                  sim.heroChipMap[nearestHeroId] = (sim.heroChipMap[nearestHeroId] ?? 0) + 2;
                  spawnSparks(hx, 0.42, hz, 2, hitSparkColor, 0.95);
                  playSwordDrawAndClashSfx(false);
                } else if (profile.mode === 'fire_cone') {
                  const dirX = dx / Math.max(0.001, bestDist);
                  const dirZ = dz / Math.max(0.001, bestDist);
                  pushFireCone(
                    selfBuf.x[i] + dirX * 0.18,
                    0.28,
                    selfBuf.z[i] + dirZ * 0.18,
                    hx,
                    hz,
                    1.55,
                    0.46,
                    0.32,
                    '#ef4444',
                  );
                  pushFireSmoke(hx, 0.28, hz, 3, '#ef4444', 0.92);
                  playDragonRoarAndFireSfx(false);
                  bridge.triggerCameraShake?.(0.028, 0.15);
                  sim.heroChipMap[nearestHeroId] = (sim.heroChipMap[nearestHeroId] ?? 0) + 2;
                } else {
                  const kind =
                    profile.mode === 'arrow'
                      ? RACE_PROJ_ARROW
                      : profile.mode === 'laser'
                        ? RACE_PROJ_LASER
                        : RACE_PROJ_ORB;
                  if (kind === RACE_PROJ_ARROW) {
                    playArrowReleaseAndHitSfx(false, false);
                  } else if (kind === RACE_PROJ_LASER) {
                    playLaserShotSfx(false);
                  }
                  pushRaceProjectile(
                    kind,
                    1,
                    TARGET_HERO,
                    -1,
                    nearestHeroId,
                    selfBuf.x[i],
                    0.26,
                    selfBuf.z[i],
                    hx,
                    0.5,
                    hz,
                    0.2,
                    kind === RACE_PROJ_ARROW ? 0.3 : 0,
                    2,
                    1.0,
                    kind === RACE_PROJ_ARROW ? '#fb7185' : kind === RACE_PROJ_LASER ? '#38bdf8' : '#fb7185',
                  );
                }
              }
            } else {
              selfBuf.state[i] = SOLDIER_STATE_MOVING;
              const step = Math.min(bestDist - heroStopDist * 0.85, SOLDIER_MARCH_SPEED * dt);
              if (step > 0) {
                selfBuf.x[i] += (dx / Math.max(0.001, bestDist)) * step;
                selfBuf.z[i] += (dz / Math.max(0.001, bestDist)) * step;
              }
            }
          }
        } else {
          const boundaryX = 1.5;
          if (selfBuf.x[i] < boundaryX) {
            selfBuf.x[i] += SOLDIER_MARCH_SPEED * 0.7 * dt;
          }
        }
      }

      // Soft local ally separation so units stay cleanly readable instead of stacking into piles
      if (isBattleActive && aliveCount > 1) {
        const minSep = 0.46;
        const minSepSq = minSep * minSep;
        for (let i = 0; i < selfBuf.count; i += 1) {
          const si = selfBuf.state[i];
          if (si === SOLDIER_STATE_DEAD || si === SOLDIER_STATE_DYING) continue;
          for (let j = i + 1; j < selfBuf.count; j += 1) {
            const sj = selfBuf.state[j];
            if (sj === SOLDIER_STATE_DEAD || sj === SOLDIER_STATE_DYING) continue;
            const sepX = selfBuf.x[j] - selfBuf.x[i];
            const sepZ = selfBuf.z[j] - selfBuf.z[i];
            const dSq = sepX * sepX + sepZ * sepZ;
            if (dSq < minSepSq) {
              const dist = Math.sqrt(dSq) || 0.001;
              const push = (minSep - dist) * 0.32 * Math.min(1, dt * 12);
              const nx = dSq > 0.0001 ? sepX / dist : 0;
              const nz = dSq > 0.0001 ? sepZ / dist : (i % 2 === 0 ? 1 : -1);
              selfBuf.x[i] = THREE.MathUtils.clamp(selfBuf.x[i] - nx * push, -5.6, 5.6);
              selfBuf.z[i] = THREE.MathUtils.clamp(selfBuf.z[i] - nz * push, -2.75, 2.75);
              selfBuf.x[j] = THREE.MathUtils.clamp(selfBuf.x[j] + nx * push, -5.6, 5.6);
              selfBuf.z[j] = THREE.MathUtils.clamp(selfBuf.z[j] + nz * push, -2.75, 2.75);
            }
          }
        }
      }

      return aliveCount;
    };

    const daoMult = daoCombatMultiplierRef.current;
    const alivePlayer = stepArmy(
      pBuf,
      eBuf,
      playerArchetype,
      1,
      22 * daoMult,
      34 * daoMult,
      '#fb923c',
    );
    const aliveEnemy = stepArmy(eBuf, pBuf, enemyArchetype, -1, 18, 29, '#f43f5e');

    if (isBattleActive) {
      if (!Number.isFinite(sim.bossChipAccum)) {
        sim.bossChipAccum = 0;
      }
      if (sim.bossChipAccum > 0) {
        sim.bossChipTimer += dt;
        if (sim.bossChipTimer >= 0.45) {
          const dmg = Math.round(sim.bossChipAccum);
          if (Number.isFinite(dmg) && dmg > 0) {
            sim.bossChipAccum = Math.max(0, sim.bossChipAccum - dmg);
            sim.bossChipTimer = 0;
            onSoldiersStrikeBossRef.current?.(dmg);
          }
        }
      }
      sim.heroChipTimer += dt;
      if (sim.heroChipTimer >= 0.55) {
        sim.heroChipTimer = 0;
        for (const hid in sim.heroChipMap) {
          const dmg = sim.heroChipMap[hid];
          delete sim.heroChipMap[hid];
          if (Number.isFinite(dmg) && dmg > 0) {
            onEnemySoldiersStrikeHeroRef.current?.(hid, Math.round(dmg));
          }
        }
      }
    }

    // Update Soldier Clash Spark Pool
    if (sparkMesh) {
      for (let i = 0; i < MAX_SOLDIER_SPARKS; i += 1) {
        if (sparks.life[i] <= 0) {
          _sparkDummy.scale.setScalar(0);
          _sparkDummy.updateMatrix();
          sparkMesh.setMatrixAt(i, _sparkDummy.matrix);
          continue;
        }
        sparks.life[i] -= dt;
        if (sparks.life[i] <= 0) {
          sparks.life[i] = 0;
          _sparkDummy.scale.setScalar(0);
          _sparkDummy.updateMatrix();
          sparkMesh.setMatrixAt(i, _sparkDummy.matrix);
          continue;
        }
        sparks.vy[i] -= 8.5 * dt;
        sparks.x[i] += sparks.vx[i] * dt;
        sparks.y[i] = Math.max(0.05, sparks.y[i] + sparks.vy[i] * dt);
        sparks.z[i] += sparks.vz[i] * dt;

        const lifeRatio = sparks.life[i] / Math.max(0.01, sparks.maxLife[i]);
        _sparkDummy.position.set(sparks.x[i], sparks.y[i], sparks.z[i]);
        _sparkDummy.rotation.set(elapsed * 12 + i, elapsed * 9, 0);
        _sparkDummy.scale.setScalar(sparks.scale[i] * lifeRatio);
        _sparkDummy.updateMatrix();
        sparkMesh.setMatrixAt(i, _sparkDummy.matrix);
      }
      sparkMesh.instanceMatrix.needsUpdate = true;
      if (sparks.dirtyColor && sparkMesh.instanceColor) {
        sparkMesh.instanceColor.needsUpdate = true;
        sparks.dirtyColor = false;
      }
    }

    // Update Dragon Fire Breath Smoke & Flame Puffs Pool
    if (fireSmokeMesh) {
      for (let i = 0; i < MAX_FIRE_SMOKE; i += 1) {
        if (fireSmoke.life[i] <= 0) {
          _smokeDummy.scale.setScalar(0);
          _smokeDummy.updateMatrix();
          fireSmokeMesh.setMatrixAt(i, _smokeDummy.matrix);
          continue;
        }
        fireSmoke.life[i] -= dt;
        if (fireSmoke.life[i] <= 0) {
          fireSmoke.life[i] = 0;
          _smokeDummy.scale.setScalar(0);
          _smokeDummy.updateMatrix();
          fireSmokeMesh.setMatrixAt(i, _smokeDummy.matrix);
          continue;
        }
        fireSmoke.vx[i] *= 1 - 1.5 * dt;
        fireSmoke.vz[i] *= 1 - 1.5 * dt;
        fireSmoke.x[i] += fireSmoke.vx[i] * dt;
        fireSmoke.y[i] += fireSmoke.vy[i] * dt;
        fireSmoke.z[i] += fireSmoke.vz[i] * dt;

        const progress = 1 - fireSmoke.life[i] / Math.max(0.01, fireSmoke.maxLife[i]);
        const puffScale =
          progress < 0.35
            ? fireSmoke.scale[i] * (0.55 + (progress / 0.35) * 0.95)
            : fireSmoke.scale[i] * Math.max(0.01, 1.5 * (1 - (progress - 0.35) / 0.65));

        _smokeDummy.position.set(fireSmoke.x[i], fireSmoke.y[i], fireSmoke.z[i]);
        _smokeDummy.rotation.set(elapsed * 1.4 + i, elapsed * 1.1 + i * 0.5, 0);
        _smokeDummy.scale.setScalar(puffScale);
        _smokeDummy.updateMatrix();
        fireSmokeMesh.setMatrixAt(i, _smokeDummy.matrix);
      }
      fireSmokeMesh.instanceMatrix.needsUpdate = true;
      if (fireSmoke.dirtyColor && fireSmokeMesh.instanceColor) {
        fireSmokeMesh.instanceColor.needsUpdate = true;
        fireSmoke.dirtyColor = false;
      }
    }

    const isMovingAnim = !prefersReducedMotion;
    writeRaceArmyInstances(
      {
        body: playerBodyRef.current,
        head: playerHeadRef.current,
        leftArm: playerLeftArmRef.current,
        rightArm: playerRightArmRef.current,
        leftLeg: playerLeftLegRef.current,
        rightLeg: playerRightLegRef.current,
        weapon: playerWeaponRef.current,
        crest: playerCrestRef.current,
        extraLeft: playerExtraLeftRef.current,
        extraRight: playerExtraRightRef.current,
      },
      pBuf,
      playerArchetype,
      'player',
      elapsed,
      isBattleActive,
      isMovingAnim,
    );
    writeRaceArmyInstances(
      {
        body: enemyBodyRef.current,
        head: enemyHeadRef.current,
        leftArm: enemyLeftArmRef.current,
        rightArm: enemyRightArmRef.current,
        leftLeg: enemyLeftLegRef.current,
        rightLeg: enemyRightLegRef.current,
        weapon: enemyWeaponRef.current,
        crest: enemyCrestRef.current,
        extraLeft: enemyExtraLeftRef.current,
        extraRight: enemyExtraRightRef.current,
      },
      eBuf,
      enemyArchetype,
      'enemy',
      elapsed,
      isBattleActive,
      isMovingAnim,
    );

    if (isBattleActive) {
      sim.reportTimer += dt;
      const isElimination = alivePlayer === 0 || aliveEnemy === 0;
      if (
        (isElimination || sim.reportTimer >= 0.14) &&
        (alivePlayer !== sim.lastReportedPlayer || aliveEnemy !== sim.lastReportedEnemy)
      ) {
        sim.reportTimer = 0;
        sim.lastReportedPlayer = alivePlayer;
        sim.lastReportedEnemy = aliveEnemy;
        onCountsRef.current?.(alivePlayer, aliveEnemy);
      }
    }
  });

  return (
    <group>
      {/* Player Instanced Race Army (Articulated head/torso/arms/legs/weapon/crest) */}
      <RaceArmyInstancedParts
        key="player_army_knight_base"
        archetype="human"
        palette={playerPalette}
        team="player"
        bodyRef={playerBodyRef}
        headRef={playerHeadRef}
        leftArmRef={playerLeftArmRef}
        rightArmRef={playerRightArmRef}
        leftLegRef={playerLeftLegRef}
        rightLegRef={playerRightLegRef}
        weaponRef={playerWeaponRef}
        crestRef={playerCrestRef}
        extraLeftRef={playerExtraLeftRef}
        extraRightRef={playerExtraRightRef}
      />

      {/* Enemy Instanced Race Army (Articulated head/torso/arms/legs/weapon/crest) */}
      <RaceArmyInstancedParts
        key="enemy_army_knight_base"
        archetype="human"
        palette={enemyPalette}
        team="enemy"
        bodyRef={enemyBodyRef}
        headRef={enemyHeadRef}
        leftArmRef={enemyLeftArmRef}
        rightArmRef={enemyRightArmRef}
        leftLegRef={enemyLeftLegRef}
        rightLegRef={enemyRightLegRef}
        weaponRef={enemyWeaponRef}
        crestRef={enemyCrestRef}
        extraLeftRef={enemyExtraLeftRef}
        extraRightRef={enemyExtraRightRef}
      />

      {/* Soldier Collision Hit Sparks Pool (Orange/Red/Hero flashes) */}
      <instancedMesh
        ref={sparkMeshRef}
        args={[undefined, undefined, MAX_SOLDIER_SPARKS]}
        frustumCulled={false}
      >
        <octahedronGeometry args={[0.075, 0]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#fb923c"
          emissiveIntensity={2.6}
          roughness={0.2}
          toneMapped={false}
        />
      </instancedMesh>

      {/* Race-Specific Projectiles Pool 1: Elf Thin Fast Arrows (CylinderGeometry) */}
      <instancedMesh
        ref={arrowMeshRef}
        args={[undefined, undefined, MAX_RACE_PROJECTILES]}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.014, 0.02, 0.44, 6]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#fde047"
          emissiveIntensity={1.6}
          roughness={0.25}
          toneMapped={false}
        />
      </instancedMesh>

      {/* Race-Specific Projectiles Pool 2: Cyborg Direct Green/Blue Laser Beams */}
      <instancedMesh
        ref={laserMeshRef}
        args={[undefined, undefined, MAX_RACE_PROJECTILES]}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.024, 0.024, 0.72, 6]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#22d3ee"
          emissiveIntensity={3.5}
          roughness={0.1}
          toneMapped={false}
        />
      </instancedMesh>

      {/* Race-Specific Projectiles Pool 3: Angel/Alien Glowing Magic Orbs */}
      <instancedMesh
        ref={magicOrbMeshRef}
        args={[undefined, undefined, MAX_RACE_PROJECTILES]}
        frustumCulled={false}
      >
        <sphereGeometry args={[0.085, 10, 8]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#c084fc"
          emissiveIntensity={2.8}
          roughness={0.15}
          toneMapped={false}
        />
      </instancedMesh>

      {/* Dragon AOE Fire Breath Cones (translucent so flames stay crisp without walling off units) */}
      <instancedMesh
        ref={fireConeOuterRef}
        args={[undefined, undefined, MAX_FIRE_CONES]}
        frustumCulled={false}
      >
        <coneGeometry args={[0.42, 1.0, 12, 1, false]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#ff4500"
          emissiveIntensity={2.0}
          transparent
          opacity={0.42}
          depthWrite={false}
          toneMapped={false}
        />
      </instancedMesh>
      <instancedMesh
        ref={fireConeInnerRef}
        args={[undefined, undefined, MAX_FIRE_CONES]}
        frustumCulled={false}
      >
        <coneGeometry args={[0.22, 0.86, 10, 1, false]} />
        <meshStandardMaterial
          color="#fef08a"
          emissive="#fbbf24"
          emissiveIntensity={2.4}
          transparent
          opacity={0.56}
          depthWrite={false}
          toneMapped={false}
        />
      </instancedMesh>

      {/* Hero Luminous Projectiles (Outer Glowing Aura + White-Hot Core) */}
      <instancedMesh
        ref={projMeshRef}
        args={[undefined, undefined, MAX_HERO_PROJECTILES]}
        frustumCulled={false}
      >
        <sphereGeometry args={[0.14, 12, 10]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#fbbf24"
          emissiveIntensity={2.4}
          transparent
          opacity={0.8}
          depthWrite={false}
          toneMapped={false}
        />
      </instancedMesh>
      <instancedMesh
        ref={projCoreMeshRef}
        args={[undefined, undefined, MAX_HERO_PROJECTILES]}
        frustumCulled={false}
      >
        <octahedronGeometry args={[0.11, 0]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#ffffff"
          emissiveIntensity={3.2}
          toneMapped={false}
        />
      </instancedMesh>

      {/* Hero AOE Impact Shockwave Rings */}
      <instancedMesh
        ref={aoeRingMeshRef}
        args={[undefined, undefined, MAX_AOE_RINGS]}
        frustumCulled={false}
      >
        <ringGeometry args={[0.8, 1.0, 28]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#fbbf24"
          emissiveIntensity={1.6}
          transparent
          opacity={0.48}
          side={THREE.DoubleSide}
          depthWrite={false}
          toneMapped={false}
        />
      </instancedMesh>

      {/* Dragon Fire Breath Impact Smoke & Flame Clouds */}
      <instancedMesh
        ref={fireSmokeMeshRef}
        args={[undefined, undefined, MAX_FIRE_SMOKE]}
        frustumCulled={false}
      >
        <dodecahedronGeometry args={[0.125, 0]} />
        <meshStandardMaterial
          color="#ffffff"
          roughness={0.88}
          metalness={0.05}
          transparent
          opacity={0.4}
          depthWrite={false}
        />
      </instancedMesh>
    </group>
  );
};

interface HeroUnit3DProps {
  hero: Hero;
  playerRace?: string;
  slotIndex: number;
  isActiveAttacker: boolean;
  isControlled: boolean;
  isDead: boolean;
  isBattleActive: boolean;
  isEnemyBossAlive: boolean;
  canClickToAttack: boolean;
  strikeRequest: HeroStrikeRequest | null;
  moveCommand: HeroMoveCommand | null;
  attackCommand: HeroAttackCommand | null;
  battleResetKey: number;
  prefersReducedMotion: boolean;
  bridgeRef: React.MutableRefObject<ArenaSimBridge>;
  onStrikeImpact: (requestId: number) => void;
  onStrikeComplete: (requestId: number) => void;
  onSelectHero?: () => void;
  onControlledHeroAttackHit?: (
    hero: Hero,
    targetType: 'boss' | 'soldier',
    damage: number,
  ) => void;
  daoCombatMultiplier?: number;
  lawVisualProfile?: LawVisualProfile;
}

type HeroAnimPhase = 'IDLE' | 'TO_ENEMY' | 'STRIKE' | 'RETURN';
type HeroManualMode = 'IDLE' | 'MOVE_TO_POINT' | 'CHASE_AND_ATTACK';

const NEARBY_ENEMY_HERO_RADIUS = 4.4;

const HeroUnit3D: React.FC<HeroUnit3DProps> = ({
  hero,
  playerRace,
  slotIndex,
  isActiveAttacker,
  isControlled,
  isDead,
  isBattleActive,
  isEnemyBossAlive,
  canClickToAttack,
  strikeRequest,
  moveCommand,
  attackCommand,
  battleResetKey,
  prefersReducedMotion,
  bridgeRef,
  onStrikeImpact,
  onStrikeComplete,
  onSelectHero,
  onControlledHeroAttackHit,
  daoCombatMultiplier = 1,
  lawVisualProfile,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const selectionRingRef = useRef<THREE.Mesh>(null);
  const lawAuraRingRef = useRef<THREE.Mesh>(null);
  const deathElapsedRef = useRef(0);

  const homeZ = SLOT_Z_POSITIONS[slotIndex] ?? 0;
  const heroSkin = SEED_SKINS[hero.seedId] ?? SEED_SKINS.magic;
    const visualProfile = useMemo(
      () => createHeroVisualProfile(hero),
      [hero.id, hero.race, hero.heroClass, hero.role, hero.rarity],
    );
  const rarityGlow = RARITY_NEON[hero.rarity] ?? '#38bdf8';
  const classKey = resolveClassKey(hero.heroClass);
  const resolvedHeroRace = resolveInheritedUnitRaceId(
    hero.raceId ?? hero.race,
    playerRace,
  );
  const raceArchetype = useMemo(
    () => resolveRaceArchetype(resolvedHeroRace),
    [resolvedHeroRace],
  );
  const isAerialRace = raceArchetype === 'angel' || raceArchetype === 'dragon';

  const posRef = useRef<{ x: number; z: number; yaw: number }>({
    x: LEFT_HERO_X,
    z: homeZ,
    yaw: 0,
  });

  const manualRef = useRef<{
    mode: HeroManualMode;
    lastMoveId: number;
    lastAttackId: number;
    targetX: number;
    targetZ: number;
    targetType: 'boss' | 'soldier';
    soldierIndex: number;
    attackCooldown: number;
    swingElapsed: number;
    swingActive: boolean;
  }>({
    mode: 'IDLE',
    lastMoveId: -1,
    lastAttackId: -1,
    targetX: LEFT_HERO_X,
    targetZ: homeZ,
    targetType: 'boss',
    soldierIndex: -1,
    attackCooldown: 0,
    swingElapsed: 0,
    swingActive: false,
  });

  const animRef = useRef<{
    phase: HeroAnimPhase;
    requestId: number;
    strikeElapsed: number;
    phaseElapsed: number;
    impactSent: boolean;
    heroClassKey: BattleHeroClassKey;
  }>({
    phase: 'IDLE',
    requestId: -1,
    strikeElapsed: 0,
    phaseElapsed: 0,
    impactSent: false,
    heroClassKey: classKey,
  });

  const callbacksRef = useRef({
    onStrikeImpact,
    onStrikeComplete,
    onControlledHeroAttackHit,
    hero,
    daoCombatMultiplier: sanitizeFiniteNumber(daoCombatMultiplier, 1, 1),
  });
  callbacksRef.current = {
    onStrikeImpact,
    onStrikeComplete,
    onControlledHeroAttackHit,
    hero,
    daoCombatMultiplier: sanitizeFiniteNumber(daoCombatMultiplier, 1, 1),
  };

  // Register hero group for 3D raycaster picking & live HUD projection
  useEffect(() => {
    bridgeRef.current.heroGroups[hero.id] = groupRef.current;
    return () => {
      if (bridgeRef.current.heroGroups[hero.id] === groupRef.current) {
        delete bridgeRef.current.heroGroups[hero.id];
      }
    };
  }, [bridgeRef, hero.id]);

  // Reset position and animation/manual state cleanly on new battle
  useEffect(() => {
    posRef.current = { x: LEFT_HERO_X, z: homeZ, yaw: 0 };
    manualRef.current.mode = 'IDLE';
    manualRef.current.lastMoveId = -1;
    manualRef.current.lastAttackId = -1;
    manualRef.current.soldierIndex = -1;
    manualRef.current.attackCooldown = 0;
    manualRef.current.swingElapsed = 0;
    manualRef.current.swingActive = false;
    animRef.current = {
      phase: 'IDLE',
      requestId: -1,
      strikeElapsed: 0,
      phaseElapsed: 0,
      impactSent: false,
      heroClassKey: classKey,
    };
    deathElapsedRef.current = 0;
    if (groupRef.current) {
      groupRef.current.visible = true;
      groupRef.current.position.set(LEFT_HERO_X, 0, homeZ);
      groupRef.current.rotation.set(0, 0, 0);
      groupRef.current.scale.setScalar(1);
    }
    if (bodyRef.current) {
      bodyRef.current.position.y = 0;
    }
  }, [battleResetKey, homeZ, classKey]);

  // Trigger Click-to-Move when moveCommand targets this hero
  useEffect(() => {
    if (isDead || !moveCommand || moveCommand.heroId !== hero.id) return;
    if (manualRef.current.lastMoveId === moveCommand.id) return;
    manualRef.current.lastMoveId = moveCommand.id;
    manualRef.current.mode = 'MOVE_TO_POINT';
    manualRef.current.targetX = THREE.MathUtils.clamp(moveCommand.x, -6.35, 6.35);
    manualRef.current.targetZ = THREE.MathUtils.clamp(moveCommand.z, -3.1, 3.1);
  }, [moveCommand, hero.id, isDead]);

  // Trigger Click-to-Attack when attackCommand targets this hero
  useEffect(() => {
    if (isDead || !attackCommand || attackCommand.heroId !== hero.id) return;
    if (manualRef.current.lastAttackId === attackCommand.id) return;
    manualRef.current.lastAttackId = attackCommand.id;
    manualRef.current.mode = 'CHASE_AND_ATTACK';
    manualRef.current.targetType = attackCommand.targetType;
    manualRef.current.soldierIndex = attackCommand.soldierIndex ?? -1;
    manualRef.current.targetX = attackCommand.x;
    manualRef.current.targetZ = attackCommand.z;
    manualRef.current.attackCooldown = Math.min(manualRef.current.attackCooldown, 0.12);
  }, [attackCommand, hero.id, isDead]);

  // Trigger Lerp animation when a classic button strike request targets this hero
  useEffect(() => {
    if (isDead || !strikeRequest || strikeRequest.heroId !== hero.id) return;
    if (animRef.current.requestId === strikeRequest.id) return;

    if (prefersReducedMotion || strikeRequest.heroClassKey === 'guardian') {
      animRef.current = {
        phase: 'STRIKE',
        requestId: strikeRequest.id,
        strikeElapsed: 0,
        phaseElapsed: 0,
        impactSent: false,
        heroClassKey: strikeRequest.heroClassKey,
      };
      return;
    }

    animRef.current = {
      phase: 'TO_ENEMY',
      requestId: strikeRequest.id,
      strikeElapsed: 0,
      phaseElapsed: 0,
      impactSent: false,
      heroClassKey: strikeRequest.heroClassKey,
    };
  }, [strikeRequest, hero.id, prefersReducedMotion, isDead]);

  useFrame((state, delta) => {
    const grp = groupRef.current;
    const body = bodyRef.current;
    if (!grp || !body) return;

    const dt = Math.min(delta, 0.05);
    const anim = animRef.current;
    const manual = manualRef.current;

    // Hero Death Animation: flush any in-flight strike callbacks first so turn loop never deadlocks
    if (isDead) {
      if (anim.phase !== 'IDLE') {
        const pendingId = anim.requestId;
        const needsImpact = !anim.impactSent;
        anim.phase = 'IDLE';
        anim.impactSent = true;
        anim.phaseElapsed = 0;
        if (needsImpact) {
          callbacksRef.current.onStrikeImpact(pendingId);
        }
        callbacksRef.current.onStrikeComplete(pendingId);
      }
      manual.mode = 'IDLE';
      manual.swingActive = false;

      deathElapsedRef.current = Math.min(0.85, deathElapsedRef.current + dt);
      const t = THREE.MathUtils.clamp(deathElapsedRef.current / 0.85, 0, 1);
      const fallFactor = Math.min(1, t * 1.45);
      const fadeScale = t < 0.35 ? 1 : Math.max(0.001, 1 - (t - 0.35) / 0.65);

      grp.rotation.z = fallFactor * (Math.PI / 2);
      body.position.y = Math.max(-0.15, (1 - fallFactor) * 0.04);
      grp.scale.setScalar(fadeScale);
      if (t >= 1) {
        grp.visible = false;
      }
      return;
    }

    grp.visible = true;
    deathElapsedRef.current = 0;

    // Pulse single sleek floor selection ring when this hero is controlled
    if (selectionRingRef.current) {
      const pulse =
        isControlled && !prefersReducedMotion
          ? 1 + Math.sin(state.clock.elapsedTime * 5.0) * 0.07
          : 1;
      selectionRingRef.current.scale.set(pulse, pulse, 1);
    }

    if (lawAuraRingRef.current) {
      const isSkillActive = anim.phase !== 'IDLE' || manual.swingActive;
      const lawPulse = prefersReducedMotion
        ? isSkillActive
          ? 1.18
          : 1
        : (isSkillActive ? 1.18 : 1) +
          Math.sin(state.clock.elapsedTime * 3.2 + slotIndex * 1.1) * 0.06;
      lawAuraRingRef.current.scale.set(lawPulse, lawPulse, 1);
    }

    // Priority 1: Explicit button strike animation sequence (Guardian shield / special burst)
    if (anim.phase !== 'IDLE') {
      if (anim.phase === 'TO_ENEMY') {
        anim.phaseElapsed += dt;
        _targetVec.set(ENEMY_STRIKE_FRONT_X, 0, 0);
        grp.position.lerp(_targetVec, 1 - Math.exp(-10 * dt));

        const distRemaining = grp.position.distanceTo(_targetVec);
        const totalDist = Math.hypot(
          ENEMY_STRIKE_FRONT_X - posRef.current.x,
          0 - posRef.current.z,
        );
        const progress = THREE.MathUtils.clamp(1 - distRemaining / Math.max(0.1, totalDist), 0, 1);
        const arcPeak = isAerialRace ? 1.32 : 0.62;
        body.position.y = Math.sin(progress * Math.PI) * arcPeak;
        grp.rotation.z = -Math.sin(progress * Math.PI) * (isAerialRace ? 0.28 : 0.16);
        grp.scale.setScalar(THREE.MathUtils.lerp(grp.scale.x, 1.15, 1 - Math.exp(-10 * dt)));

        if (distRemaining < 0.16 || anim.phaseElapsed >= 0.75) {
          anim.phase = 'STRIKE';
          anim.strikeElapsed = 0;
          anim.phaseElapsed = 0;
        }
        return;
      }

      if (anim.phase === 'STRIKE') {
        const strikeDuration = prefersReducedMotion ? 0.12 : 0.32;
        const prevStrikeNorm = THREE.MathUtils.clamp(anim.strikeElapsed / strikeDuration, 0, 1);
        anim.strikeElapsed += dt;
        const t = THREE.MathUtils.clamp(anim.strikeElapsed / strikeDuration, 0, 1);
        const strikeCue = resolveAnimVfxSyncCue(
          'attack',
          anim.heroClassKey === 'mage' || anim.heroClassKey === 'researcher'
            ? 'magic_cast'
            : anim.heroClassKey === 'guardian'
              ? 'shield_block'
              : 'melee_hit',
        );

        if (!anim.impactSent && (shouldFireSyncedVfxCue(prevStrikeNorm, t, strikeCue) || t >= 0.42)) {
          anim.impactSent = true;
          if (strikeCue) {
            bridgeRef.current.spawnCombatVfxBurst?.(
              strikeCue.vfxKind,
              grp.position.x + 0.35,
              0.9,
              grp.position.z,
              strikeCue.defaultColorHex,
              1.35,
            );
          }
          callbacksRef.current.onStrikeImpact(anim.requestId);
        }

        const punch = 1 + Math.sin(t * Math.PI) * 0.44;
        grp.scale.setScalar(punch);
        if (!prefersReducedMotion) {
          grp.rotation.y = t * Math.PI * 2;
          grp.rotation.z = Math.sin(t * Math.PI) * -0.18;
        }
        body.position.y = Math.sin(t * Math.PI) * (isAerialRace ? 0.52 : 0.24);

        if (t >= 1) {
          grp.rotation.y = posRef.current.yaw;
          grp.rotation.z = 0;
          if (prefersReducedMotion || anim.heroClassKey === 'guardian') {
            anim.phase = 'IDLE';
            anim.phaseElapsed = 0;
            grp.scale.setScalar(1);
            body.position.y = 0;
            callbacksRef.current.onStrikeComplete(anim.requestId);
          } else {
            anim.phase = 'RETURN';
            anim.phaseElapsed = 0;
          }
        }
        return;
      }

      if (anim.phase === 'RETURN') {
        anim.phaseElapsed += dt;
        _targetVec.set(posRef.current.x, 0, posRef.current.z);
        grp.position.lerp(_targetVec, 1 - Math.exp(-8.5 * dt));
        grp.scale.setScalar(THREE.MathUtils.lerp(grp.scale.x, 1, 1 - Math.exp(-10 * dt)));
        grp.rotation.z = THREE.MathUtils.lerp(grp.rotation.z, 0, 1 - Math.exp(-10 * dt));
        body.position.y = THREE.MathUtils.lerp(body.position.y, 0, 1 - Math.exp(-10 * dt));

        if (grp.position.distanceTo(_targetVec) < 0.1 || anim.phaseElapsed >= 0.8) {
          grp.position.set(posRef.current.x, 0, posRef.current.z);
          grp.scale.setScalar(1);
          grp.rotation.z = 0;
          body.position.y = 0;
          anim.phase = 'IDLE';
          anim.phaseElapsed = 0;
          callbacksRef.current.onStrikeComplete(anim.requestId);
        }
      }
      return;
    }

    // Priority 2: Manual Click-to-Move / Priority Target AI / Click-to-Attack Control
    if (manual.attackCooldown > 0) {
      manual.attackCooldown = Math.max(0, manual.attackCooldown - dt);
    }

    if (manual.mode === 'MOVE_TO_POINT') {
      const dx = manual.targetX - posRef.current.x;
      const dz = manual.targetZ - posRef.current.z;
      const dist = Math.hypot(dx, dz);
      const moveSpeed = isAerialRace ? 4.35 : 3.65;

      if (dist > 0.08) {
        const step = Math.min(dist, moveSpeed * dt);
        posRef.current.x += (dx / dist) * step;
        posRef.current.z += (dz / dist) * step;

        const targetYaw = Math.atan2(-dz, dx);
        posRef.current.yaw = targetYaw;

        if (!prefersReducedMotion) {
          const hop = Math.abs(Math.sin(state.clock.elapsedTime * 11 + slotIndex)) * (isAerialRace ? 0.22 : 0.12);
          body.position.y = hop;
        }
      } else {
        posRef.current.x = manual.targetX;
        posRef.current.z = manual.targetZ;
        posRef.current.yaw = 0;
        manual.mode = 'IDLE';
        body.position.y = 0;
      }

      grp.position.set(posRef.current.x, 0, posRef.current.z);
      grp.rotation.y = THREE.MathUtils.lerp(grp.rotation.y, posRef.current.yaw, 1 - Math.exp(-12 * dt));
      grp.rotation.z = THREE.MathUtils.lerp(grp.rotation.z, 0, 1 - Math.exp(-10 * dt));
      grp.scale.setScalar(THREE.MathUtils.lerp(grp.scale.x, 1, 1 - Math.exp(-10 * dt)));
      return;
    }

    // Helper to find nearest living enemy soldier
    const eBuf = bridgeRef.current.enemyBuf;
    const findNearestEnemySoldier = (): number => {
      if (!eBuf) return -1;
      let bestIdx = -1;
      let bestDist = Infinity;
      for (let j = 0; j < eBuf.count; j += 1) {
        const s = eBuf.state[j];
        if (s === SOLDIER_STATE_MOVING || s === SOLDIER_STATE_ENGAGED) {
          const d = Math.hypot(eBuf.x[j] - posRef.current.x, eBuf.z[j] - posRef.current.z);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = j;
          }
        }
      }
      return bestIdx;
    };

    const bossGrp = bridgeRef.current.bossGroup;
    const bossX = bossGrp ? bossGrp.position.x : ENEMY_HOME_X;
    const bossZ = bossGrp ? bossGrp.position.z : 0;
    const bossDist = Math.hypot(bossX - posRef.current.x, bossZ - posRef.current.z);

    // Autonomous Hero Targeting Priority when battle is active & hero is idle
    if (isBattleActive && manual.mode === 'IDLE') {
      const nearestSoldierIdx = findNearestEnemySoldier();
      if (isEnemyBossAlive && (bossDist <= NEARBY_ENEMY_HERO_RADIUS || nearestSoldierIdx < 0)) {
        manual.mode = 'CHASE_AND_ATTACK';
        manual.targetType = 'boss';
        manual.targetX = bossX;
        manual.targetZ = bossZ;
      } else if (nearestSoldierIdx >= 0 && eBuf) {
        manual.mode = 'CHASE_AND_ATTACK';
        manual.targetType = 'soldier';
        manual.soldierIndex = nearestSoldierIdx;
        manual.targetX = eBuf.x[nearestSoldierIdx];
        manual.targetZ = eBuf.z[nearestSoldierIdx];
      }
    }

    if (!isBattleActive && manual.mode === 'CHASE_AND_ATTACK') {
      manual.mode = 'IDLE';
      manual.swingActive = false;
    }

    if (manual.mode === 'CHASE_AND_ATTACK') {
      // Priority rule: if an Enemy Hero (Boss) is nearby and alive, prioritize Enemy Hero first;
      // if Enemy Hero is dead, switch to regular enemy soldiers!
      if (
        manual.targetType === 'soldier' &&
        isEnemyBossAlive &&
        bossDist <= NEARBY_ENEMY_HERO_RADIUS
      ) {
        manual.targetType = 'boss';
      } else if (manual.targetType === 'boss' && !isEnemyBossAlive) {
        const nextSoldierIdx = findNearestEnemySoldier();
        if (nextSoldierIdx >= 0 && eBuf) {
          manual.targetType = 'soldier';
          manual.soldierIndex = nextSoldierIdx;
        } else {
          manual.mode = 'IDLE';
        }
      }
    }

    if (manual.mode === 'CHASE_AND_ATTACK') {
      let tx = manual.targetX;
      let tz = manual.targetZ;

      if (manual.targetType === 'soldier') {
        if (eBuf && manual.soldierIndex >= 0 && manual.soldierIndex < eBuf.count) {
          const st = eBuf.state[manual.soldierIndex];
          if (st === SOLDIER_STATE_MOVING || st === SOLDIER_STATE_ENGAGED) {
            tx = eBuf.x[manual.soldierIndex];
            tz = eBuf.z[manual.soldierIndex];
            manual.targetX = tx;
            manual.targetZ = tz;
          } else {
            const bestIdx = findNearestEnemySoldier();
            if (bestIdx >= 0) {
              manual.soldierIndex = bestIdx;
              tx = eBuf.x[bestIdx];
              tz = eBuf.z[bestIdx];
              manual.targetX = tx;
              manual.targetZ = tz;
            } else if (isEnemyBossAlive) {
              manual.targetType = 'boss';
              tx = bossX;
              tz = bossZ;
              manual.targetX = tx;
              manual.targetZ = tz;
            } else {
              manual.mode = 'IDLE';
            }
          }
        } else if (isEnemyBossAlive) {
          manual.targetType = 'boss';
          tx = bossX;
          tz = bossZ;
        } else {
          manual.mode = 'IDLE';
        }
      } else if (isEnemyBossAlive) {
        tx = bossX;
        tz = bossZ;
      } else {
        manual.mode = 'IDLE';
      }

      if (manual.mode === 'CHASE_AND_ATTACK') {
        const dx = tx - posRef.current.x;
        const dz = tz - posRef.current.z;
        const dist = Math.hypot(dx, dz);
        const raceProfile = getRaceCombatProfile(raceArchetype);
        const attackRange = raceProfile.isMelee
          ? manual.targetType === 'boss'
            ? 1.28
            : 0.92
          : raceProfile.heroAttackRange;
        const moveSpeed = isAerialRace ? 4.4 : 3.75;

        const targetYaw = Math.atan2(-dz, dx);
        posRef.current.yaw = targetYaw;

        if (dist > attackRange) {
          const step = Math.min(dist - attackRange * 0.9, moveSpeed * dt);
          posRef.current.x += (dx / Math.max(0.001, dist)) * step;
          posRef.current.z += (dz / Math.max(0.001, dist)) * step;
          if (!prefersReducedMotion) {
            body.position.y =
              Math.abs(Math.sin(state.clock.elapsedTime * 11 + slotIndex)) *
              (isAerialRace ? 0.24 : 0.13);
          }
        } else {
          if (!isBattleActive) {
            manual.mode = 'IDLE';
          } else if (manual.attackCooldown <= 0) {
            manual.attackCooldown = raceProfile.attackInterval;
            manual.swingActive = true;
            manual.swingElapsed = 0;

            const curHero = callbacksRef.current.hero;
            const safeHeroPower = sanitizeFiniteNumber(curHero.power, 10, 1);
            const safeDaoMult = sanitizeFiniteNumber(callbacksRef.current.daoCombatMultiplier, 1, 1);
            const boostedHeroPower = safeHeroPower * safeDaoMult;
            if (raceProfile.isMelee) {
              // Melee races (Orc / Human): close-range sword/club strike with sparks, NO projectiles
              bridgeRef.current.spawnImpactSparks?.(
                tx,
                0.42,
                tz,
                '#fbbf24',
                classKey === 'warrior' ? 9 : 6,
                1.35,
              );
              playSwordDrawAndClashSfx(true);
              bridgeRef.current.triggerCameraShake?.(
                manual.targetType === 'boss' ? 0.06 : 0.04,
                0.2,
              );
              if (manual.targetType === 'soldier' && eBuf && manual.soldierIndex >= 0) {
                const sIdx = manual.soldierIndex;
                if (
                  sIdx < eBuf.count &&
                  (eBuf.state[sIdx] === SOLDIER_STATE_MOVING ||
                    eBuf.state[sIdx] === SOLDIER_STATE_ENGAGED)
                ) {
                  eBuf.hp[sIdx] = Math.max(0, eBuf.hp[sIdx] - Math.max(85, boostedHeroPower * 2.2));
                  eBuf.shakeTimer[sIdx] = 0.28;
                  if (eBuf.hp[sIdx] <= 0) {
                    eBuf.state[sIdx] = SOLDIER_STATE_DYING;
                    playSoldierDeathSfx();
                  }
                }
              }
            } else {
              // Ranged & Fire Breath races: Arrow (Elf), Fire Cone AOE (Dragon), Laser (Cyborg), Magic Orb (Angel/Alien)
              bridgeRef.current.triggerRaceAttackEffect?.(
                raceArchetype,
                'player',
                posRef.current.x,
                raceArchetype === 'dragon' ? 0.24 : 0.28,
                posRef.current.z,
                tx,
                0.24,
                tz,
                boostedHeroPower,
                true,
              );
            }

            const dmgMult =
              classKey === 'warrior' ? 0.72 + Math.random() * 0.2 : 0.58 + Math.random() * 0.18;
            const hitDamage = Math.max(
              8,
              Math.round(sanitizeFiniteNumber(boostedHeroPower * dmgMult, 8, 8)),
            );
            callbacksRef.current.onControlledHeroAttackHit?.(
              curHero,
              manual.targetType,
              hitDamage,
            );
          }
        }

        let lungeX = 0;
        let lungeZ = 0;
        let spinOffsetYaw = 0;

        if (manual.swingActive) {
          manual.swingElapsed += dt;
          const dur = raceProfile.isMelee ? 0.3 : 0.24;
          const st = THREE.MathUtils.clamp(manual.swingElapsed / dur, 0, 1);
          const lungeSin = Math.sin(st * Math.PI);
          const punch = 1 + lungeSin * 0.34;
          grp.scale.setScalar(punch);
          if (!prefersReducedMotion) {
            if (raceProfile.isMelee) {
              // Fast forward-and-back Lunge + 360° Quick Spin Slash for Melee Heroes
              const dirLen = Math.hypot(dx, dz) || 1;
              const thrust = lungeSin * 0.42;
              lungeX = (dx / dirLen) * thrust;
              lungeZ = (dz / dirLen) * thrust;
              spinOffsetYaw = st * Math.PI * 2;
              grp.rotation.z = -lungeSin * 0.3;
              body.position.y = lungeSin * 0.26;
            } else {
              grp.rotation.z = lungeSin * 0.16;
              body.position.y = lungeSin * (isAerialRace ? 0.35 : 0.12);
            }
          }
          if (st >= 1) {
            manual.swingActive = false;
            grp.rotation.z = 0;
          }
        } else {
          grp.scale.setScalar(THREE.MathUtils.lerp(grp.scale.x, 1, 1 - Math.exp(-10 * dt)));
          grp.rotation.z = THREE.MathUtils.lerp(grp.rotation.z, 0, 1 - Math.exp(-10 * dt));
        }

        grp.position.set(posRef.current.x + lungeX, 0, posRef.current.z + lungeZ);
        if (raceProfile.isMelee && manual.swingActive) {
          grp.rotation.y = posRef.current.yaw + spinOffsetYaw;
        } else {
          grp.rotation.y = THREE.MathUtils.lerp(
            grp.rotation.y,
            posRef.current.yaw,
            1 - Math.exp(-12 * dt),
          );
        }
        return;
      }
    }

    // Priority 3: Idle standing in current world position (stays wherever user moved them!)
    _targetVec.set(posRef.current.x, 0, posRef.current.z);
    grp.position.lerp(_targetVec, 1 - Math.exp(-8 * dt));
    grp.rotation.y = THREE.MathUtils.lerp(grp.rotation.y, 0, 1 - Math.exp(-6 * dt));
    grp.rotation.z = THREE.MathUtils.lerp(grp.rotation.z, 0, 1 - Math.exp(-8 * dt));
    grp.scale.setScalar(THREE.MathUtils.lerp(grp.scale.x, 1, 1 - Math.exp(-8 * dt)));

    if (!prefersReducedMotion) {
      const bobSpeed = isControlled || isActiveAttacker ? 3.8 : 2.1;
      const bobAmp = isControlled ? 0.032 : isActiveAttacker ? 0.024 : 0.015;
      body.position.y = Math.max(
        0,
        Math.sin(state.clock.elapsedTime * bobSpeed + slotIndex) * bobAmp,
      );
    } else {
      body.position.y = 0;
    }
  });

  const hasActiveLaw = Boolean(lawVisualProfile?.hasActiveLaw);
  const baseRingColor = isControlled ? '#22d3ee' : isActiveAttacker ? '#fbbf24' : rarityGlow;
  const ringColor = hasActiveLaw && lawVisualProfile
    ? tintColor(baseRingColor, lawVisualProfile.primaryHex, isControlled ? 0.25 : 0.45)
    : baseRingColor;

  return (
    <group
      ref={groupRef}
      position={[LEFT_HERO_X, 0, homeZ]}
      onClick={(e) => {
        if (isDead) return;
        if (!canClickToAttack && !onSelectHero) return;
        e.stopPropagation();
        onSelectHero?.();
      }}
    >
      {/* Single sleek ground selection ring under living hero (zero floating clutter) */}
      {!isDead && (
        <mesh ref={selectionRingRef} position={[0, 0.024, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry
            args={[isControlled ? 0.25 : 0.21, isControlled ? 0.33 : 0.27, 28]}
          />
          <meshStandardMaterial
            color={ringColor}
            emissive={ringColor}
            emissiveIntensity={isControlled ? 1.85 : isActiveAttacker ? 1.2 : 0.65}
            transparent
            opacity={isControlled ? 0.76 : isActiveAttacker ? 0.58 : 0.38}
            side={THREE.DoubleSide}
            depthWrite={false}
            toneMapped={!isControlled}
          />
        </mesh>
      )}

      {/* Thin ground Dao law aura ring beneath player hero when active laws exist */}
      {!isDead && hasActiveLaw && lawVisualProfile && (
        <mesh ref={lawAuraRingRef} position={[0, 0.022, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.34, 0.38, 28]} />
          <meshBasicMaterial
            color={isActiveAttacker ? lawVisualProfile.battleBurstHex : lawVisualProfile.primaryHex}
            transparent
            opacity={Math.min(0.62, 0.22 + lawVisualProfile.auraIntensity * 0.55)}
            side={THREE.DoubleSide}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      )}

      <group ref={bodyRef} rotation={[0, Math.PI / 2, 0]}>
        <RaceAvatar3D
          race={resolvedHeroRace}
          isHero
          scale={HERO_SOLDIER_MATCH_SCALE}
          primaryColor={heroSkin.primaryColor}
          accentColor={heroSkin.accentColor}
          rarityColor={rarityGlow}
          heroClassKey={classKey}
                    visualProfile={visualProfile}
          activityMode={isBattleActive ? 'walk' : 'idle'}
          prefersReducedMotion={prefersReducedMotion}
          phaseOffset={slotIndex * 1.15}
        />
      </group>
    </group>
  );
};

interface HitParticles3DProps {
  hitBurst: HitBurstEffect | null | undefined;
  prefersReducedMotion: boolean;
  lawVisualProfile?: LawVisualProfile;
  thermalPresetId?: ThermalPresetId;
}

const HitParticles3D: React.FC<HitParticles3DProps> = ({
  hitBurst,
  prefersReducedMotion,
  lawVisualProfile,
  thermalPresetId,
}) => {
  const instancedRef = useRef<THREE.InstancedMesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const ringMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const vfxPolicy = useMemo(
    () => resolveVfxThermalPoolPolicy(thermalPresetId),
    [thermalPresetId],
  );
  const activeParticleCountRef = useRef<number>(IMPACT_PARTICLE_COUNT);

  const particleDataRef = useRef<{
    active: boolean;
    elapsed: number;
    duration: number;
    lastBurstId: number;
    px: Float32Array;
    py: Float32Array;
    pz: Float32Array;
    vx: Float32Array;
    vy: Float32Array;
    vz: Float32Array;
    rot: Float32Array;
    scale: Float32Array;
  }>({
    active: false,
    elapsed: 0,
    duration: 0.65,
    lastBurstId: -1,
    px: new Float32Array(IMPACT_PARTICLE_COUNT),
    py: new Float32Array(IMPACT_PARTICLE_COUNT),
    pz: new Float32Array(IMPACT_PARTICLE_COUNT),
    vx: new Float32Array(IMPACT_PARTICLE_COUNT),
    vy: new Float32Array(IMPACT_PARTICLE_COUNT),
    vz: new Float32Array(IMPACT_PARTICLE_COUNT),
    rot: new Float32Array(IMPACT_PARTICLE_COUNT),
    scale: new Float32Array(IMPACT_PARTICLE_COUNT),
  });

  useEffect(() => {
    if (!hitBurst || prefersReducedMotion) return;
    const data = particleDataRef.current;
    if (data.lastBurstId === hitBurst.id) return;

    const particleBudget = vfxPolicy.enableSecondarySparks
      ? Math.min(IMPACT_PARTICLE_COUNT, vfxPolicy.maxParticlesPerBurst * 3)
      : Math.min(IMPACT_PARTICLE_COUNT, vfxPolicy.maxParticlesPerBurst * 2);
    activeParticleCountRef.current = particleBudget;

    data.lastBurstId = hitBurst.id;
    data.active = true;
    data.elapsed = 0;
    data.duration = (hitBurst.isCritical ? 0.72 : 0.58) * vfxPolicy.durationScale;

    const baseColor = _particleColor.set(hitBurst.color || '#fb7185');
    if (lawVisualProfile?.hasActiveLaw) {
      _lawBurstScratchColor.set(lawVisualProfile.battleBurstHex);
      baseColor.lerp(_lawBurstScratchColor, 0.55);
    }
    const mesh = instancedRef.current;

    for (let i = 0; i < IMPACT_PARTICLE_COUNT; i++) {
      if (i >= particleBudget) {
        data.scale[i] = 0;
        continue;
      }
      const angle = (i / Math.max(1, particleBudget)) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const speed = (hitBurst.isCritical ? 3.8 : 2.9) + Math.random() * 2.8;
      data.px[i] = (Math.random() - 0.5) * 0.25;
      data.py[i] = 0.36 + (Math.random() - 0.5) * 0.24;
      data.pz[i] = (Math.random() - 0.5) * 0.25;
      data.vx[i] = Math.cos(angle) * speed * 0.85 + 0.6;
      data.vy[i] = 2.0 + Math.random() * 3.8;
      data.vz[i] = Math.sin(angle) * speed;
      data.rot[i] = Math.random() * Math.PI;
      data.scale[i] = (hitBurst.isCritical ? 1.35 : 1.0) * (0.65 + Math.random() * 0.75);

      if (mesh) {
        const mixColor =
          i % 3 === 0
            ? lawVisualProfile?.hasActiveLaw
              ? _lawBurstScratchColor
              : _particleWhite
            : baseColor;
        mesh.setColorAt(i, mixColor);
      }
    }

    if (mesh && mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }

    if (ringMatRef.current) {
      ringMatRef.current.color.copy(baseColor);
      ringMatRef.current.emissive.copy(baseColor);
    }
  }, [hitBurst, lawVisualProfile, prefersReducedMotion, vfxPolicy]);

  useFrame((_, delta) => {
    const mesh = instancedRef.current;
    const ring = ringRef.current;
    const ringMat = ringMatRef.current;
    const data = particleDataRef.current;
    if (!mesh) return;

    if (!data.active) {
      if (ring) ring.visible = false;
      return;
    }

    const dt = Math.min(delta, 0.05);
    data.elapsed += dt;
    const t = THREE.MathUtils.clamp(data.elapsed / data.duration, 0, 1);

    for (let i = 0; i < IMPACT_PARTICLE_COUNT; i++) {
      data.vy[i] -= 10.5 * dt;
      data.vx[i] *= 1 - 1.6 * dt;
      data.vz[i] *= 1 - 1.6 * dt;

      data.px[i] += data.vx[i] * dt;
      data.py[i] = Math.max(0.05, data.py[i] + data.vy[i] * dt);
      data.pz[i] += data.vz[i] * dt;
      data.rot[i] += 8.0 * dt;

      const s = data.scale[i] * Math.max(0, 1 - t * t);
      _particleDummy.position.set(data.px[i], data.py[i], data.pz[i]);
      _particleDummy.rotation.set(data.rot[i], data.rot[i] * 0.7, 0);
      _particleDummy.scale.setScalar(s);
      _particleDummy.updateMatrix();
      mesh.setMatrixAt(i, _particleDummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;

    if (ring && ringMat) {
      ring.visible = t < 0.8;
      const ringScale = 0.45 + t * 1.35;
      ring.scale.setScalar(ringScale);
      ringMat.opacity = Math.max(0, (1 - t / 0.8) * 0.52);
    }

    if (t >= 1) {
      data.active = false;
      for (let i = 0; i < IMPACT_PARTICLE_COUNT; i++) {
        _particleDummy.scale.setScalar(0);
        _particleDummy.updateMatrix();
        mesh.setMatrixAt(i, _particleDummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (ring) ring.visible = false;
    }
  });

  return (
    <group position={[ENEMY_HOME_X, 0, 0]}>
      <instancedMesh
        ref={instancedRef}
        args={[undefined, undefined, IMPACT_PARTICLE_COUNT]}
        frustumCulled={false}
      >
        <octahedronGeometry args={[0.1, 0]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#fbbf24"
          emissiveIntensity={1.9}
          roughness={0.2}
          toneMapped={false}
        />
      </instancedMesh>

      <mesh ref={ringRef} position={[0, 0.24, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.26, 0.4, 24]} />
        <meshStandardMaterial
          ref={ringMatRef}
          color="#fbbf24"
          emissive="#fbbf24"
          emissiveIntensity={1.6}
          transparent
          opacity={0}
          side={THREE.DoubleSide}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
};

interface EnemySquad3DProps {
  opponentRace?: string;
  opponentColor?: string;
  opponentAccentColor?: string;
  isHellBattle?: boolean;
  isBattleActive?: boolean;
  isShaking: boolean;
  isEnemyBossDead?: boolean;
  battleResetKey: number;
  hitBurst?: HitBurstEffect | null;
  enemyLungeRequest: EnemyLungeRequest | null;
  enemyHudRef: React.RefObject<HTMLDivElement | null>;
  prefersReducedMotion: boolean;
  bridgeRef: React.MutableRefObject<ArenaSimBridge>;
  onEnemyLungeImpact: (requestId: number) => void;
  onEnemyLungeComplete: (requestId: number) => void;
}

type EnemyAnimPhase = 'IDLE' | 'TO_HERO' | 'STRIKE' | 'RETURN';

const EnemySquad3D: React.FC<EnemySquad3DProps> = ({
  opponentRace,
  opponentColor = '#dc2626',
  opponentAccentColor,
  isHellBattle = false,
  isBattleActive = false,
  isShaking,
  isEnemyBossDead = false,
  battleResetKey,
  hitBurst,
  enemyLungeRequest,
  enemyHudRef,
  prefersReducedMotion,
  bridgeRef,
  onEnemyLungeImpact,
  onEnemyLungeComplete,
}) => {
  const bossRef = useRef<THREE.Group>(null);
  const bossVisualRef = useRef<THREE.Group>(null);
  const guard0Ref = useRef<THREE.Group>(null);
  const guard1Ref = useRef<THREE.Group>(null);
  const hudAnchorRef = useRef<THREE.Group>(null);
  const scaleShakeTimerRef = useRef(0);
  const lastBurstIdRef = useRef(-1);
  const deathElapsedRef = useRef(0);

  useEffect(() => {
    bridgeRef.current.bossGroup = bossRef.current;
    return () => {
      if (bridgeRef.current.bossGroup === bossRef.current) {
        bridgeRef.current.bossGroup = null;
      }
    };
  }, [bridgeRef]);

  const animRef = useRef<{
    phase: EnemyAnimPhase;
    requestId: number;
    strikeElapsed: number;
    phaseElapsed: number;
    impactSent: boolean;
  }>({
    phase: 'IDLE',
    requestId: -1,
    strikeElapsed: 0,
    phaseElapsed: 0,
    impactSent: false,
  });

  useEffect(() => {
    deathElapsedRef.current = 0;
    scaleShakeTimerRef.current = 0;
    animRef.current = {
      phase: 'IDLE',
      requestId: -1,
      strikeElapsed: 0,
      phaseElapsed: 0,
      impactSent: false,
    };
    if (bossRef.current) {
      bossRef.current.visible = true;
      bossRef.current.position.set(ENEMY_HOME_X, 0, 0);
      bossRef.current.rotation.set(0, 0, 0);
      bossRef.current.scale.setScalar(1);
    }
    if (bossVisualRef.current) {
      bossVisualRef.current.position.set(0, 0, 0);
      bossVisualRef.current.scale.setScalar(1);
    }
    const g0 = guard0Ref.current;
    if (g0) {
      g0.visible = true;
      g0.rotation.z = 0;
      g0.scale.setScalar(1);
    }
    const g1 = guard1Ref.current;
    if (g1) {
      g1.visible = true;
      g1.rotation.z = 0;
      g1.scale.setScalar(1);
    }
  }, [battleResetKey]);

  const enemyArchetype = useMemo(() => resolveRaceArchetype(opponentRace), [opponentRace]);
  const enemyProfile = useMemo(() => getRaceCombatProfile(enemyArchetype), [enemyArchetype]);
  const callbacksRef = useRef({ onEnemyLungeImpact, onEnemyLungeComplete });
  callbacksRef.current = { onEnemyLungeImpact, onEnemyLungeComplete };

  useEffect(() => {
    if (hitBurst && hitBurst.id !== lastBurstIdRef.current) {
      lastBurstIdRef.current = hitBurst.id;
      scaleShakeTimerRef.current = 0.42;
    }
  }, [hitBurst]);

  useEffect(() => {
    if (isShaking && scaleShakeTimerRef.current <= 0.05) {
      scaleShakeTimerRef.current = 0.36;
    }
  }, [isShaking]);

  useEffect(() => {
    if (isEnemyBossDead || !enemyLungeRequest) return;
    if (animRef.current.requestId === enemyLungeRequest.id) return;

    if (prefersReducedMotion || !enemyProfile.isMelee) {
      animRef.current = {
        phase: enemyProfile.isMelee ? 'STRIKE' : 'TO_HERO',
        requestId: enemyLungeRequest.id,
        strikeElapsed: 0,
        phaseElapsed: 0,
        impactSent: false,
      };
      return;
    }

    animRef.current = {
      phase: 'TO_HERO',
      requestId: enemyLungeRequest.id,
      strikeElapsed: 0,
      phaseElapsed: 0,
      impactSent: false,
    };
  }, [enemyLungeRequest, prefersReducedMotion, isEnemyBossDead, enemyProfile.isMelee]);

  useFrame((state, delta) => {
    const boss = bossRef.current;
    const visual = bossVisualRef.current;
    if (!boss || !visual) return;

    const rawDt = Math.min(delta, 0.05);
    const dt = rawDt * clampEnemySlowMultiplier(bridgeRef.current.enemySlowMultiplier);
    const anim = animRef.current;

    const updateProjectedHud = () => {
      const anchor = hudAnchorRef.current;
      const hudEl = enemyHudRef.current;
      if (!anchor || !hudEl) return;
      if (isEnemyBossDead) {
        hudEl.style.opacity = '0';
        return;
      }
      anchor.getWorldPosition(_hudAnchorWorld);
      _hudProjected.copy(_hudAnchorWorld).project(state.camera);
      if (_hudProjected.z >= -1 && _hudProjected.z <= 1) {
        const rawPx = (_hudProjected.x * 0.5 + 0.5) * state.size.width;
        const rawPy = (-_hudProjected.y * 0.5 + 0.5) * state.size.height;
        const px = THREE.MathUtils.clamp(rawPx, 64, Math.max(64, state.size.width - 64));
        const py = THREE.MathUtils.clamp(rawPy, 54, Math.max(54, state.size.height - 92));
        hudEl.style.opacity = '1';
        hudEl.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -100%)`;
      } else {
        hudEl.style.opacity = '0';
      }
    };

    // Enemy Boss Death Animation: flush any active lunge so turn loop never deadlocks
    if (isEnemyBossDead) {
      if (anim.phase !== 'IDLE') {
        const pendingId = anim.requestId;
        anim.phase = 'IDLE';
        anim.impactSent = true;
        anim.phaseElapsed = 0;
        callbacksRef.current.onEnemyLungeComplete(pendingId);
      }

      deathElapsedRef.current = Math.min(0.85, deathElapsedRef.current + rawDt);
      const t = THREE.MathUtils.clamp(deathElapsedRef.current / 0.85, 0, 1);
      const fallFactor = Math.min(1, t * 1.45);
      const fadeScale = t < 0.35 ? 1 : Math.max(0.001, 1 - (t - 0.35) / 0.65);

      boss.rotation.z = -fallFactor * (Math.PI / 2);
      visual.position.y = Math.max(-0.2, (1 - fallFactor) * 0.04);
      boss.scale.setScalar(fadeScale);
      if (t >= 1) boss.visible = false;

      const g0 = guard0Ref.current;
      if (g0) {
        g0.rotation.z = -fallFactor * (Math.PI / 2);
        g0.scale.setScalar(fadeScale);
        if (t >= 1) g0.visible = false;
      }
      const g1 = guard1Ref.current;
      if (g1) {
        g1.rotation.z = -fallFactor * (Math.PI / 2);
        g1.scale.setScalar(fadeScale);
        if (t >= 1) g1.visible = false;
      }

      updateProjectedHud();
      return;
    }

    boss.visible = true;
    boss.rotation.z = 0;

    // Scale squash-and-stretch shake + positional recoil on hit
    let shakeX = 0;
    let shakeZ = 0;
    let scaleX = 1;
    let scaleY = 1;
    let scaleZ = 1;

    if (scaleShakeTimerRef.current > 0) {
      scaleShakeTimerRef.current = Math.max(0, scaleShakeTimerRef.current - dt);
      const decay = scaleShakeTimerRef.current / 0.42;
      if (!prefersReducedMotion) {
        const wave = Math.sin(state.clock.elapsedTime * 56);
        shakeX = 0.28 * decay + wave * 0.14 * decay;
        shakeZ = Math.cos(state.clock.elapsedTime * 48) * 0.12 * decay;
        scaleX = 1 + wave * 0.24 * decay;
        scaleY = 1 - wave * 0.2 * decay;
        scaleZ = 1 + Math.cos(state.clock.elapsedTime * 52) * 0.22 * decay;
      }
    }

    visual.scale.set(
      THREE.MathUtils.lerp(visual.scale.x, scaleX, 1 - Math.exp(-22 * dt)),
      THREE.MathUtils.lerp(visual.scale.y, scaleY, 1 - Math.exp(-22 * dt)),
      THREE.MathUtils.lerp(visual.scale.z, scaleZ, 1 - Math.exp(-22 * dt)),
    );

    const g0 = guard0Ref.current;
    if (g0) {
      g0.visible = true;
      g0.rotation.z = 0;
      if (scaleShakeTimerRef.current > 0 && !prefersReducedMotion) {
        const decay = scaleShakeTimerRef.current / 0.42;
        const gWave = Math.sin(state.clock.elapsedTime * 48);
        g0.scale.set(1 + gWave * 0.14 * decay, 1 - gWave * 0.12 * decay, 1 + gWave * 0.14 * decay);
      } else {
        g0.scale.setScalar(THREE.MathUtils.lerp(g0.scale.x, 1, 1 - Math.exp(-14 * dt)));
      }
    }
    const g1 = guard1Ref.current;
    if (g1) {
      g1.visible = true;
      g1.rotation.z = 0;
      if (scaleShakeTimerRef.current > 0 && !prefersReducedMotion) {
        const decay = scaleShakeTimerRef.current / 0.42;
        const gWave = Math.sin(state.clock.elapsedTime * 48 + 1.4);
        g1.scale.set(1 + gWave * 0.14 * decay, 1 - gWave * 0.12 * decay, 1 + gWave * 0.14 * decay);
      } else {
        g1.scale.setScalar(THREE.MathUtils.lerp(g1.scale.x, 1, 1 - Math.exp(-14 * dt)));
      }
    }

    if (anim.phase === 'IDLE') {
      _targetVec.set(ENEMY_HOME_X, 0, 0);
      boss.position.lerp(_targetVec, 1 - Math.exp(-8 * dt));
      boss.rotation.y = THREE.MathUtils.lerp(boss.rotation.y, 0, 1 - Math.exp(-10 * dt));
      boss.scale.setScalar(THREE.MathUtils.lerp(boss.scale.x, 1, 1 - Math.exp(-8 * dt)));
      visual.position.set(
        shakeX,
        prefersReducedMotion ? 0 : Math.sin(state.clock.elapsedTime * 2.4) * 0.04,
        shakeZ,
      );
      updateProjectedHud();
      return;
    }

    const attackTargetX = enemyProfile.isMelee
      ? HERO_COUNTER_TARGET_X
      : enemyProfile.mode === 'fire_cone'
        ? 0.45
        : ENEMY_HOME_X - 0.55;

    if (anim.phase === 'TO_HERO') {
      anim.phaseElapsed += rawDt;
      _targetVec.set(attackTargetX, 0, 0);
      boss.position.lerp(_targetVec, 1 - Math.exp(-9 * dt));
      const dist = boss.position.distanceTo(_targetVec);
      const progress = THREE.MathUtils.clamp(
        1 - dist / Math.max(0.1, ENEMY_HOME_X - attackTargetX),
        0,
        1,
      );
      visual.position.set(0, Math.sin(progress * Math.PI) * (enemyProfile.isMelee ? 0.35 : 0.18), 0);

      if (dist < 0.2 || anim.phaseElapsed >= 0.75) {
        anim.phase = 'STRIKE';
        anim.strikeElapsed = 0;
        anim.phaseElapsed = 0;
      }
      updateProjectedHud();
      return;
    }

    if (anim.phase === 'STRIKE') {
      if (!anim.impactSent) {
        anim.impactSent = true;
        callbacksRef.current.onEnemyLungeImpact(anim.requestId);
        // Find nearest living player hero or player side center for Boss visual race attack (zero-allocation)
        let targetX = LEFT_HERO_X;
        let targetZ = 0;
        const bridge = bridgeRef.current;
        for (const hid in bridge.heroGroups) {
          const hgrp = bridge.heroGroups[hid];
          if (hgrp && !bridge.deadHeroIds.has(hid)) {
            targetX = hgrp.position.x;
            targetZ = hgrp.position.z;
            break;
          }
        }
        if (enemyProfile.isMelee) {
          playSwordDrawAndClashSfx(true);
          bridge.triggerCameraShake?.(0.065, 0.22);
        }
        bridge.triggerRaceAttackEffect?.(
          enemyArchetype,
          'enemy',
          boss.position.x - 0.18,
          enemyArchetype === 'dragon' ? 0.24 : 0.28,
          boss.position.z,
          targetX,
          0.24,
          targetZ,
          95,
          true,
        );
      }
      const dur = prefersReducedMotion ? 0.1 : 0.28;
      anim.strikeElapsed += rawDt;
      const t = THREE.MathUtils.clamp(anim.strikeElapsed / dur, 0, 1);
      const strikeArc = Math.sin(t * Math.PI);
      boss.scale.setScalar(1 + strikeArc * 0.34);
      if (enemyProfile.isMelee && !prefersReducedMotion) {
        // Two-Bone Analytical IK strike aim toward the nearest player hero (zero allocations)
        let targetX = LEFT_HERO_X;
        let targetZ = 0;
        const bridgeIk = bridgeRef.current;
        for (const hid in bridgeIk.heroGroups) {
          const hgrp = bridgeIk.heroGroups[hid];
          if (hgrp && !bridgeIk.deadHeroIds.has(hid)) {
            targetX = hgrp.position.x;
            targetZ = hgrp.position.z;
            break;
          }
        }
        solveTwoBoneIkInPlace(
          boss.position.x,
          0.56,
          boss.position.z,
          targetX,
          0.32 + (1 - strikeArc) * 0.35,
          targetZ,
          0.42,
          0.42,
          boss.position.x,
          1.2,
          boss.position.z,
          _bossIkOut,
        );
        visual.rotation.x = Math.min(0.45, _bossIkOut.upperAngle * 0.48 * strikeArc);
        boss.rotation.y = -t * Math.PI * 2;
      }

      if (t >= 1) {
        boss.scale.setScalar(1);
        boss.rotation.y = 0;
        if (prefersReducedMotion) {
          anim.phase = 'IDLE';
          anim.phaseElapsed = 0;
          callbacksRef.current.onEnemyLungeComplete(anim.requestId);
        } else {
          anim.phase = 'RETURN';
          anim.phaseElapsed = 0;
        }
      }
      updateProjectedHud();
      return;
    }

    if (anim.phase === 'RETURN') {
      anim.phaseElapsed += rawDt;
      _targetVec.set(ENEMY_HOME_X, 0, 0);
      boss.position.lerp(_targetVec, 1 - Math.exp(-8 * dt));
      boss.rotation.y = THREE.MathUtils.lerp(boss.rotation.y, 0, 1 - Math.exp(-10 * dt));
      visual.position.set(0, THREE.MathUtils.lerp(visual.position.y, 0, 1 - Math.exp(-8 * dt)), 0);

      if (boss.position.distanceTo(_targetVec) < 0.12 || anim.phaseElapsed >= 0.8) {
        boss.position.set(ENEMY_HOME_X, 0, 0);
        boss.rotation.y = 0;
        visual.position.set(0, 0, 0);
        visual.rotation.x = 0;
        anim.phase = 'IDLE';
        anim.phaseElapsed = 0;
        callbacksRef.current.onEnemyLungeComplete(anim.requestId);
      }
      updateProjectedHud();
    }
  });

  return (
    <group>
      {/* Main Enemy Boss rendered at soldier scale, distinguished by sleek crimson floor ring */}
      <group ref={bossRef} position={[ENEMY_HOME_X, 0, 0]}>
        <group ref={bossVisualRef} rotation={[0, -Math.PI / 2, 0]}>
          <RaceAvatar3D
            race={opponentRace}
            isHero
            isEnemy
            isHellLord={isHellBattle}
            scale={HERO_SOLDIER_MATCH_SCALE}
            primaryColor={opponentColor}
            accentColor={opponentAccentColor ?? '#f43f5e'}
            rarityColor={opponentAccentColor ?? '#f43f5e'}
            activityMode={isBattleActive ? 'walk' : 'idle'}
            isShaking={isShaking}
            prefersReducedMotion={prefersReducedMotion}
            phaseOffset={0.4}
          />
        </group>

        {/* Single sleek crimson floor ring (no oversized cylinder or floating head marker) */}
        {!isEnemyBossDead && (
          <mesh position={[0, 0.024, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.25, 0.33, 28]} />
            <meshStandardMaterial
              color="#f43f5e"
              emissive="#e11d48"
              emissiveIntensity={1.5}
              transparent
              opacity={0.56}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        )}

        {/* Anchor above Enemy Boss head for 2D projected HUD */}
        <group ref={hudAnchorRef} position={[0, 0.96, 0]} />
      </group>

      {/* Two flanking enemy race guards on right side (matched soldier scale) */}
      {[-1.55, 1.55].map((mz, idx) => (
        <group
          key={`enemy_guard_${idx}`}
          ref={idx === 0 ? guard0Ref : guard1Ref}
          position={[ENEMY_HOME_X + 0.4, 0, mz]}
          rotation={[0, -Math.PI / 2, 0]}
        >
          <RaceAvatar3D
            race={opponentRace}
            isHero={false}
            isEnemy
            isHellLord={isHellBattle}
            scale={HERO_SOLDIER_MATCH_SCALE}
            primaryColor={opponentColor}
            accentColor={opponentAccentColor ?? '#fb7185'}
            activityMode={isBattleActive ? 'walk' : 'idle'}
            isShaking={isShaking}
            prefersReducedMotion={prefersReducedMotion}
            phaseOffset={idx * 1.4}
          />
        </group>
      ))}
    </group>
  );
};

const GuardianShieldDome: React.FC<{ visible: boolean }> = ({ visible }) => {
  const domeRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (!domeRef.current || !visible) return;
    const pulse = 1 + Math.sin(state.clock.elapsedTime * 5) * 0.03;
    domeRef.current.scale.set(pulse, pulse, pulse);
  });

  if (!visible) return null;

  return (
    <mesh ref={domeRef} position={[LEFT_HERO_X, 0.38, 0]} renderOrder={4}>
      <sphereGeometry args={[1.25, 22, 16]} />
      <meshStandardMaterial
        color="#fbbf24"
        emissive="#f59e0b"
        emissiveIntensity={0.45}
        transparent
        opacity={0.14}
        roughness={0.2}
        metalness={0.15}
        depthWrite={false}
        side={THREE.FrontSide}
      />
    </mesh>
  );
};

interface ArenaSceneProps extends BattleArena3DProps {
  enemyHudRef: React.RefObject<HTMLDivElement | null>;
  heroHudRef: React.RefObject<HTMLDivElement | null>;
  heroHudRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
}

const CameraShakeRig: React.FC<{
  bridgeRef: React.MutableRefObject<ArenaSimBridge>;
  prefersReducedMotion: boolean;
  cameraShakeTrigger?: CameraShakeTrigger | null;
}> = ({ bridgeRef, prefersReducedMotion, cameraShakeTrigger }) => {
  const { camera } = useThree();
  const prevOffsetRef = useRef(new THREE.Vector3());
  const lastExternalShakeIdRef = useRef<number>(-1);
  const shakeRef = useRef({
    life: 0,
    maxLife: 0.2,
    intensity: 0,
    phase: 0,
    lastSoldierShakeAt: 0,
  });

  useEffect(() => {
    bridgeRef.current.triggerCameraShake = (intensity = 0.07, duration = 0.2) => {
      if (prefersReducedMotion) return;
      const clampedInt = Math.min(0.11, Math.max(0.015, intensity));
      const st = shakeRef.current;
      const nowMs = performance.now();
      // Rate-limit minor soldier shakes so heavy swarms never overwhelm hero/dragon shakes
      if (clampedInt <= 0.04) {
        if (st.life > 0.04 && st.intensity >= 0.05) return;
        if (nowMs - st.lastSoldierShakeAt < 280) return;
        st.lastSoldierShakeAt = nowMs;
      }
      const remRatio = st.life > 0 ? st.life / Math.max(0.01, st.maxLife) : 0;
      st.intensity = Math.max(st.intensity * remRatio, clampedInt);
      st.maxLife = Math.max(0.12, duration);
      st.life = st.maxLife;
      st.phase = Math.random() * Math.PI * 2;
    };
    return () => {
      bridgeRef.current.triggerCameraShake = null;
      if (prevOffsetRef.current.lengthSq() > 0) {
        camera.position.sub(prevOffsetRef.current);
        prevOffsetRef.current.set(0, 0, 0);
      }
    };
  }, [bridgeRef, camera, prefersReducedMotion]);

  useEffect(() => {
    if (!cameraShakeTrigger || prefersReducedMotion) return;
    if (lastExternalShakeIdRef.current === cameraShakeTrigger.id) return;
    lastExternalShakeIdRef.current = cameraShakeTrigger.id;
    const targetDuration = cameraShakeTrigger.duration ?? 0.2;
    const targetIntensity = cameraShakeTrigger.intensity ?? 0.08;
    bridgeRef.current.triggerCameraShake?.(targetIntensity, targetDuration);
  }, [bridgeRef, cameraShakeTrigger, prefersReducedMotion]);

  // Run BEFORE OrbitControls (-1) to strip prior frame's shake so OrbitControls never drifts
  useFrame(() => {
    const prev = prevOffsetRef.current;
    if (
      Number.isFinite(prev.x) &&
      Number.isFinite(prev.y) &&
      Number.isFinite(prev.z) &&
      prev.lengthSq() > 0
    ) {
      camera.position.sub(prev);
      prev.set(0, 0, 0);
    }
  }, -2);

  // Run AFTER OrbitControls (-1) and BEFORE R3F auto-render to apply current subtle shake offset
  useFrame((state, delta) => {
    const st = shakeRef.current;
    if (prefersReducedMotion || st.life <= 0) return;

    const dt = Number.isFinite(delta) && delta > 0 ? Math.min(delta, 0.05) : 0;
    st.life = Math.max(0, st.life - dt);
    const norm = st.life / Math.max(0.01, st.maxLife);
    const amp = Number.isFinite(st.intensity) ? Math.min(0.11, st.intensity * norm * norm) : 0;
    const t = state.clock.elapsedTime * 54 + st.phase;
    const ox = Math.sin(t) * amp;
    const oy = Math.cos(t * 1.37) * amp * 0.72;
    const oz = Math.sin(t * 0.83) * amp * 0.65;
    if (!Number.isFinite(ox) || !Number.isFinite(oy) || !Number.isFinite(oz)) return;

    _shakeOffset.set(ox, oy, oz);
    camera.position.add(_shakeOffset);
    prevOffsetRef.current.copy(_shakeOffset);
  }, 0);

  return null;
};

const HeroHudProjector: React.FC<{
  heroHudRef: React.RefObject<HTMLDivElement | null>;
  heroHudRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
  controlledHeroId?: string;
  bridgeRef: React.MutableRefObject<ArenaSimBridge>;
}> = ({ heroHudRef, heroHudRefs, controlledHeroId, bridgeRef }) => {
  const anchorRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    const anchor = anchorRef.current;
    const hudEl = heroHudRef.current;

    if (anchor && hudEl) {
      const controlledGrp = controlledHeroId
        ? bridgeRef.current.heroGroups[controlledHeroId]
        : undefined;
      if (controlledGrp) {
        controlledGrp.getWorldPosition(_hudAnchorWorld);
        _hudAnchorWorld.y += 0.92;
      } else {
        anchor.getWorldPosition(_hudAnchorWorld);
      }

      _hudProjected.copy(_hudAnchorWorld).project(state.camera);
      if (_hudProjected.z >= -1 && _hudProjected.z <= 1) {
        const rawPx = (_hudProjected.x * 0.5 + 0.5) * state.size.width;
        const rawPy = (-_hudProjected.y * 0.5 + 0.5) * state.size.height;
        const px = THREE.MathUtils.clamp(rawPx, 48, Math.max(48, state.size.width - 48));
        const py = THREE.MathUtils.clamp(rawPy, 46, Math.max(46, state.size.height - 84));
        hudEl.style.opacity = '1';
        hudEl.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -100%)`;
      } else {
        hudEl.style.opacity = '0';
      }
    }

    // Project individual floating damage containers directly above every squad Hero's 3D head (zero-allocation)
    const hudMap = heroHudRefs.current;
    const heroGroups = bridgeRef.current.heroGroups;
    for (const hid in hudMap) {
      const el = hudMap[hid];
      if (!el) continue;
      const hGrp = heroGroups[hid];
      if (!hGrp) {
        el.style.opacity = '0';
        continue;
      }
      hGrp.getWorldPosition(_hudAnchorWorld);
      _hudAnchorWorld.y += 0.92;
      _hudProjected.copy(_hudAnchorWorld).project(state.camera);
      if (_hudProjected.z >= -1 && _hudProjected.z <= 1) {
        const rawPx = (_hudProjected.x * 0.5 + 0.5) * state.size.width;
        const rawPy = (-_hudProjected.y * 0.5 + 0.5) * state.size.height;
        const px = THREE.MathUtils.clamp(rawPx, 44, Math.max(44, state.size.width - 44));
        const py = THREE.MathUtils.clamp(rawPy, 46, Math.max(46, state.size.height - 84));
        el.style.opacity = '1';
        el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -100%)`;
      } else {
        el.style.opacity = '0';
      }
    }
  });

  return <group ref={anchorRef} position={[LEFT_HERO_X, 0.92, 0]} />;
};

const MoveTargetBeacon3D: React.FC<{
  moveCommand?: HeroMoveCommand | null;
  attackCommand?: HeroAttackCommand | null;
  prefersReducedMotion: boolean;
}> = ({ moveCommand, attackCommand, prefersReducedMotion }) => {
  const ringRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.MeshStandardMaterial>(null);
  const stateRef = useRef<{
    active: boolean;
    elapsed: number;
    lastId: number;
    x: number;
    z: number;
    isAttack: boolean;
  }>({
    active: false,
    elapsed: 0,
    lastId: -1,
    x: 0,
    z: 0,
    isAttack: false,
  });

  useEffect(() => {
    if (!moveCommand) return;
    if (stateRef.current.lastId === moveCommand.id * 2) return;
    stateRef.current.lastId = moveCommand.id * 2;
    stateRef.current.active = true;
    stateRef.current.elapsed = 0;
    stateRef.current.x = THREE.MathUtils.clamp(moveCommand.x, -6.35, 6.35);
    stateRef.current.z = THREE.MathUtils.clamp(moveCommand.z, -3.1, 3.1);
    stateRef.current.isAttack = false;
  }, [moveCommand]);

  useEffect(() => {
    if (!attackCommand) return;
    if (stateRef.current.lastId === attackCommand.id * 2 + 1) return;
    stateRef.current.lastId = attackCommand.id * 2 + 1;
    stateRef.current.active = true;
    stateRef.current.elapsed = 0;
    stateRef.current.x = THREE.MathUtils.clamp(attackCommand.x, -6.35, 6.35);
    stateRef.current.z = THREE.MathUtils.clamp(attackCommand.z, -3.1, 3.1);
    stateRef.current.isAttack = true;
  }, [attackCommand]);

  useFrame((_, delta) => {
    const ring = ringRef.current;
    const mat = matRef.current;
    const st = stateRef.current;
    if (!ring || !mat) return;

    if (!st.active) {
      ring.visible = false;
      return;
    }

    st.elapsed += Math.min(delta, 0.05);
    const dur = 0.72;
    const t = THREE.MathUtils.clamp(st.elapsed / dur, 0, 1);

    ring.visible = true;
    ring.position.set(st.x, 0.048, st.z);
    const scale = prefersReducedMotion ? 1 : 0.45 + Math.sin(t * Math.PI * 0.7) * 0.65;
    ring.scale.setScalar(scale);

    const colorHex = st.isAttack ? '#fb7185' : '#22d3ee';
    mat.color.set(colorHex);
    mat.emissive.set(colorHex);
    mat.opacity = Math.max(0, (1 - t) * 0.65);

    if (t >= 1) {
      st.active = false;
      ring.visible = false;
    }
  });

  return (
    <mesh ref={ringRef} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.18, 0.27, 24]} />
      <meshStandardMaterial
        ref={matRef}
        color="#22d3ee"
        emissive="#22d3ee"
        emissiveIntensity={1.8}
        transparent
        opacity={0}
        side={THREE.DoubleSide}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
};

interface ArenaRaycasterHandlerProps {
  bridgeRef: React.MutableRefObject<ArenaSimBridge>;
  onSelectControlledHero?: (heroId: string) => void;
  onGroundClickMove?: (x: number, z: number) => void;
  onEnemyClickAttack?: (
    targetType: 'boss' | 'soldier',
    soldierIndex: number | undefined,
    x: number,
    z: number,
  ) => void;
}

const ArenaRaycasterHandler: React.FC<ArenaRaycasterHandlerProps> = ({
  bridgeRef,
  onSelectControlledHero,
  onGroundClickMove,
  onEnemyClickAttack,
}) => {
  const { gl, camera, raycaster } = useThree();
  const callbacksRef = useRef({
    onSelectControlledHero,
    onGroundClickMove,
    onEnemyClickAttack,
  });
  callbacksRef.current = {
    onSelectControlledHero,
    onGroundClickMove,
    onEnemyClickAttack,
  };

  useEffect(() => {
    const canvas = gl.domElement;
    let downX = 0;
    let downY = 0;
    let downTime = 0;

    const handlePointerDown = (ev: PointerEvent) => {
      downX = ev.clientX;
      downY = ev.clientY;
      downTime = performance.now();
    };

    const handlePointerUp = (ev: PointerEvent) => {
      // Distinguish tap/click from OrbitControls camera rotation drags
      if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 10) return;
      if (performance.now() - downTime > 650) return;

      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      _rayNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      _rayNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(_rayNdc, camera);
      const bridge = bridgeRef.current;

      // 1. Check living friendly heroes first so tapping a hero switches control
      const heroEntries = Object.entries(bridge.heroGroups).filter(
        (entry): entry is [string, THREE.Group] =>
          Boolean(entry[1]) && !bridge.deadHeroIds.has(entry[0]),
      );
      if (heroEntries.length > 0) {
        const heroHits = raycaster.intersectObjects(
          heroEntries.map(([, g]) => g),
          true,
        );
        if (heroHits.length > 0) {
          let obj: THREE.Object3D | null = heroHits[0].object;
          while (obj) {
            const matched = heroEntries.find(([, grp]) => grp === obj);
            if (matched) {
              callbacksRef.current.onSelectControlledHero?.(matched[0]);
              return;
            }
            obj = obj.parent;
          }
        }
      }

      // 2. Check Enemy Boss 3D Group (only if alive)
      if (bridge.bossGroup && bridge.isEnemyBossAlive) {
        const bossHits = raycaster.intersectObject(bridge.bossGroup, true);
        if (bossHits.length > 0) {
          bridge.bossGroup.getWorldPosition(_rayWorldPos);
          callbacksRef.current.onEnemyClickAttack?.(
            'boss',
            undefined,
            _rayWorldPos.x,
            _rayWorldPos.z,
          );
          return;
        }
      }

      // 3. Check InstancedMesh Enemy Soldiers
      const enemyMeshes = bridge.enemyHitMeshes.filter(
        (m): m is THREE.InstancedMesh => Boolean(m),
      );
      const eBuf = bridge.enemyBuf;
      if (enemyMeshes.length > 0 && eBuf) {
        const soldierHits = raycaster.intersectObjects(enemyMeshes, false);
        for (const hit of soldierHits) {
          if (hit.instanceId === undefined) continue;
          const idx = hit.instanceId;
          if (idx < 0 || idx >= eBuf.count) continue;
          const st = eBuf.state[idx];
          if (st === SOLDIER_STATE_MOVING || st === SOLDIER_STATE_ENGAGED) {
            callbacksRef.current.onEnemyClickAttack?.(
              'soldier',
              idx,
              eBuf.x[idx],
              eBuf.z[idx],
            );
            return;
          }
        }
      }

      // 4. Fallback to Arena Floor Mat for Click-to-Move
      if (bridge.groundMesh) {
        const groundHits = raycaster.intersectObject(bridge.groundMesh, false);
        if (groundHits.length > 0) {
          const pt = groundHits[0].point;
          const clampedX = THREE.MathUtils.clamp(pt.x, -6.35, 6.35);
          const clampedZ = THREE.MathUtils.clamp(pt.z, -3.1, 3.1);
          callbacksRef.current.onGroundClickMove?.(clampedX, clampedZ);
        }
      }
    };

    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointerup', handlePointerUp);
    return () => {
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointerup', handlePointerUp);
    };
  }, [gl, camera, raycaster, bridgeRef]);

  return null;
};

const ResponsiveBattleCameraRig: React.FC<{
  controlsRef: React.RefObject<React.ComponentRef<typeof OrbitControls> | null>;
  battleResetKey: number;
}> = ({ controlsRef, battleResetKey }) => {
  const { camera, size } = useThree();
  const lastAppliedRef = useRef<{ aspect: number; resetKey: number } | null>(null);

  useEffect(() => {
    if (size.width <= 0 || size.height <= 0) return;
    const aspect = size.width / size.height;
    const prev = lastAppliedRef.current;
    if (
      prev &&
      prev.resetKey === battleResetKey &&
      Math.abs(prev.aspect - aspect) < 0.03
    ) {
      return;
    }
    lastAppliedRef.current = { aspect, resetKey: battleResetKey };

    const preset = computeBattleCameraPreset(aspect);
    camera.position.set(preset.position[0], preset.position[1], preset.position[2]);
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = preset.fov;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
    const controls = controlsRef.current;
    if (controls) {
      controls.target.set(preset.target[0], preset.target[1], preset.target[2]);
      controls.minDistance = preset.minDistance;
      controls.maxDistance = preset.maxDistance;
      controls.update();
    } else {
      camera.lookAt(preset.target[0], preset.target[1], preset.target[2]);
    }
  }, [battleResetKey, camera, controlsRef, size.height, size.width]);

  return null;
};

const ArenaScene: React.FC<ArenaSceneProps> = ({
  squad,
  controlledHeroId,
  deadHeroIds = [],
  moveCommand = null,
  attackCommand = null,
  playerArmyCount = 30,
  enemyArmyCount = 30,
  isBattleActive = false,
  battleOutcome = null,
  battleResetKey = 0,
  activeAttackerId,
  playerSkin,
  playerRace,
  opponentRace,
  opponentColor,
  opponentAccentColor,
  isHellBattle = false,
  biomeHint,
  opponentHp,
  opponentMaxHp,
  isOpponentShaking,
  isGuardianShieldVisible,
  strikeRequest,
  enemyLungeRequest,
  hitBurst,
  floatingDamages,
  enemyHudRef,
  heroHudRef,
  heroHudRefs,
  prefersReducedMotion,
  onStrikeImpact,
  onStrikeComplete,
  onEnemyLungeImpact,
  onEnemyLungeComplete,
  onSelectControlledHero,
  onGroundClickMove,
  onEnemyClickAttack,
  onControlledHeroAttackHit,
  onSoldiersStrikeBoss,
  onEnemySoldiersStrikeHero,
  onArmyCountsChange,
  canClickHeroToAttack = false,
  cameraShakeTrigger = null,
  daoCombatMultiplier = 1,
  activeCombatDaoLaw = null,
  activeLawIds,
  evolutionStage = 1,
  population = 100,
  graphicsQuality = 'medium',
  thermalPresetId = 'balanced',
}) => {
  const graphicsProfile = useMemo(
    () => getGraphicsProfile(graphicsQuality),
    [graphicsQuality],
  );
  const thermalPresetRef = useRef<ThermalPresetId>(thermalPresetId);
  thermalPresetRef.current = thermalPresetId;
  const particleVfxPoolRef = useRef<CombatVfxPool>(
    createParticleVfxPool({ capacityOverride: MAX_COMBAT_VFX_PARTICLES }),
  );
  const shatterDebrisPoolRef = useRef<ShatterDebrisPool>(
    createShatterDebrisPool({ capacityOverride: MAX_SHATTER_DEBRIS }),
  );
  const prevArenaBossEnragedRef = useRef<boolean>(false);
  const prevEnemyBossAliveRef = useRef<boolean>(opponentHp > 0);
  const prevShieldVisibleRef = useRef<boolean>(isGuardianShieldVisible);
  const seenHealDamageIdsRef = useRef<Set<string>>(new Set());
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
  const resolvedCivilizationRace = useMemo(
    () => resolveInheritedUnitRaceId(undefined, playerRace),
    [playerRace],
  );
  const playerArchetype = useMemo(
    () => resolveRaceArchetype(resolvedCivilizationRace),
    [resolvedCivilizationRace],
  );
  const enemyArchetype = useMemo(() => resolveRaceArchetype(opponentRace), [opponentRace]);
  const isEnemyBossAlive = opponentHp > 0;
  const deadHeroSet = useMemo(() => new Set(deadHeroIds), [deadHeroIds]);

  const lawVisualProfile = useMemo(() => {
    const resolvedIds: string[] = Array.isArray(activeLawIds) ? [...activeLawIds] : [];
    if (activeCombatDaoLaw) {
      resolvedIds.push(
        `${activeCombatDaoLaw.id}_${activeCombatDaoLaw.primaryPillar}_${activeCombatDaoLaw.nameEn}`,
      );
    }
    return getActiveLawVisualProfile(resolvedIds);
  }, [activeLawIds, activeCombatDaoLaw]);

  const combatVfxProfile = useMemo(
    () => computeDaoCombatVfxProfile({ heroAvatarLaw: activeCombatDaoLaw }),
    [activeCombatDaoLaw],
  );
  const daoVfxMountRef = useRef<THREE.Group | null>(null);
  const daoVfxGroupRef = useRef<THREE.Group | null>(null);

  const speciesBodyProfile = useMemo(
    () =>
      computeSpeciesBodyEvolutionProfile({
        evolutionStage,
        population,
        activeDaoLaw: activeCombatDaoLaw,
      }),
    [evolutionStage, population, activeCombatDaoLaw],
  );
  const speciesBodyProfileRef = useRef(speciesBodyProfile);
  speciesBodyProfileRef.current = speciesBodyProfile;
  const evolvedSpeciesHostRef = useRef<THREE.Group | null>(null);
  const evolvedSpeciesGroupRef = useRef<THREE.Group | null>(null);

  const bridgeRef = useRef<ArenaSimBridge>({
    groundMesh: null,
    bossGroup: null,
    isEnemyBossAlive: true,
    enemyBuf: null,
    enemyHitMeshes: [],
    heroGroups: {},
    deadHeroIds: new Set(),
    enemySlowMultiplier: clampEnemySlowMultiplier(combatVfxProfile.enemyTimeScale),
    triggerHeroStrikeEffect: null,
    triggerRaceAttackEffect: null,
    spawnImpactSparks: null,
    spawnCombatVfxBurst: null,
    damagePlayerSoldiers: null,
    triggerCameraShake: null,
  });

  bridgeRef.current.isEnemyBossAlive = isEnemyBossAlive;
  bridgeRef.current.deadHeroIds = deadHeroSet;
  bridgeRef.current.spawnCombatVfxBurst = (
    kind,
    x,
    y,
    z,
    _colorHex,
    intensity = 1,
  ) => {
    const burstKind: CombatVfxBurstKind =
      kind === 'crit_slash' || kind === 'level_up'
        ? 'crit_burst'
        : kind === 'magic_cast'
          ? 'arcane_fire'
          : kind === 'shield_block' || kind === 'heal_pulse'
            ? 'heal_shield'
            : 'hit_spark';
    spawnVfxBurst(particleVfxPoolRef.current, burstKind, x, y, z, {
      intensity,
      reducedMotion: prefersReducedMotion,
    });
  };

  useEffect(() => {
    resetParticleVfxPoolInPlace(particleVfxPoolRef.current);
    resetShatterDebrisPoolInPlace(shatterDebrisPoolRef.current);
    _arenaBossBtScratch.enragedTriggered = false;
    _arenaBossBtScratch.summonAvailable = true;
    _arenaBossBtScratch.isEnraged = false;
    prevArenaBossEnragedRef.current = false;
    prevEnemyBossAliveRef.current = opponentHp > 0;
    seenHealDamageIdsRef.current.clear();
  }, [battleResetKey]);

  useEffect(() => {
    const pool = particleVfxPoolRef.current;
    const debrisPool = shatterDebrisPoolRef.current;
    return () => {
      resetParticleVfxPoolInPlace(pool);
      resetShatterDebrisPoolInPlace(debrisPool);
    };
  }, []);

  useEffect(() => {
    if (!hitBurst) return;
    spawnVfxBurst(
      particleVfxPoolRef.current,
      hitBurst.isCritical ? 'crit_burst' : 'hit_spark',
      ENEMY_HOME_X,
      1.0,
      0,
      {
        intensity: hitBurst.isCritical ? 1.45 : 1.0,
        reducedMotion: prefersReducedMotion,
      },
    );
    if (hitBurst.isCritical) {
      spawnShatterBurst(shatterDebrisPoolRef.current, 'wood_timber', ENEMY_HOME_X, 0.85, 0, {
        intensity: 1.05,
        groundY: 0.04,
        reducedMotion: prefersReducedMotion,
        countOverride: 8,
      });
      spawnShatterBurst(shatterDebrisPoolRef.current, 'stone_masonry', ENEMY_HOME_X, 0.7, 0, {
        intensity: 0.9,
        groundY: 0.04,
        reducedMotion: prefersReducedMotion,
        countOverride: 6,
      });
    }
  }, [hitBurst, prefersReducedMotion]);

  // Wire enemy boss enrage (< 35% HP via takvinTacticalBehaviorTree) & boss defeat burst
  useEffect(() => {
    const safeMax = Math.max(1, sanitizeFiniteNumber(opponentMaxHp, 1, 1));
    const safeHp = Math.max(0, sanitizeFiniteNumber(opponentHp, 0, 0));
    const aliveNow = safeHp > 0;

    if (aliveNow) {
      let livingHeroes = 0;
      for (let i = 0; i < Math.min(5, squad.length); i += 1) {
        const h = squad[i];
        if (h && !deadHeroSet.has(h.id)) livingHeroes += 1;
      }
      _arenaBossBtScratch.hpRatio = safeHp / safeMax;
      _arenaBossBtScratch.frontlineCount = Math.max(1, livingHeroes);
      _arenaBossBtScratch.midlineCount = 0;
      _arenaBossBtScratch.backlineCount = 0;
      _arenaBossBtScratch.frontlineHpRatio = 0.75;
      _arenaBossBtScratch.hasShieldedFrontline = isGuardianShieldVisible;
      evaluateDungeonBossBehaviorInPlace(_arenaBossBtScratch);

      if (_arenaBossBtScratch.isEnraged && !prevArenaBossEnragedRef.current) {
        prevArenaBossEnragedRef.current = true;
        spawnVfxBurst(particleVfxPoolRef.current, 'boss_rage', ENEMY_HOME_X, 0.85, 0, {
          intensity: 1.5,
          reducedMotion: prefersReducedMotion,
        });
        spawnShatterBurst(shatterDebrisPoolRef.current, 'stone_masonry', ENEMY_HOME_X, 0.95, 0, {
          intensity: 1.25,
          groundY: 0.04,
          reducedMotion: prefersReducedMotion,
          countOverride: 12,
        });
        spawnShatterBurst(shatterDebrisPoolRef.current, 'wood_timber', ENEMY_HOME_X, 0.9, 0, {
          intensity: 1.0,
          groundY: 0.04,
          reducedMotion: prefersReducedMotion,
          countOverride: 8,
        });
      }
    } else if (prevEnemyBossAliveRef.current) {
      spawnVfxBurst(particleVfxPoolRef.current, 'crit_burst', ENEMY_HOME_X, 1.05, 0, {
        intensity: 1.75,
        reducedMotion: prefersReducedMotion,
      });
      spawnVfxBurst(particleVfxPoolRef.current, 'boss_rage', ENEMY_HOME_X, 0.65, 0, {
        intensity: 1.25,
        reducedMotion: prefersReducedMotion,
      });
      spawnShatterBurst(shatterDebrisPoolRef.current, 'obsidian_boss', ENEMY_HOME_X, 1.05, 0, {
        intensity: 1.6,
        groundY: 0.04,
        reducedMotion: prefersReducedMotion,
      });
      spawnShatterBurst(shatterDebrisPoolRef.current, 'stone_masonry', ENEMY_HOME_X + 0.4, 0.8, 0, {
        intensity: 1.2,
        groundY: 0.04,
        reducedMotion: prefersReducedMotion,
        countOverride: 12,
      });
      spawnShatterBurst(shatterDebrisPoolRef.current, 'wood_timber', ENEMY_HOME_X - 0.4, 0.9, 0, {
        intensity: 1.15,
        groundY: 0.04,
        reducedMotion: prefersReducedMotion,
        countOverride: 10,
      });
    }

    prevEnemyBossAliveRef.current = aliveNow;
  }, [opponentHp, opponentMaxHp, squad, deadHeroSet, isGuardianShieldVisible, prefersReducedMotion]);

  // Trigger heal_shield VFX on shield activation & crystal_shield shatter when shield breaks/drops
  useEffect(() => {
    if (isGuardianShieldVisible && !prevShieldVisibleRef.current) {
      spawnVfxBurst(particleVfxPoolRef.current, 'heal_shield', LEFT_HERO_X + 0.35, 0.85, 0, {
        intensity: 1.35,
        reducedMotion: prefersReducedMotion,
      });
    } else if (!isGuardianShieldVisible && prevShieldVisibleRef.current) {
      spawnShatterBurst(shatterDebrisPoolRef.current, 'crystal_shield', LEFT_HERO_X + 0.45, 0.95, 0, {
        intensity: 1.3,
        groundY: 0.04,
        reducedMotion: prefersReducedMotion,
      });
    }
    prevShieldVisibleRef.current = isGuardianShieldVisible;
  }, [isGuardianShieldVisible, prefersReducedMotion]);

  // Trigger heal_shield VFX on incoming heal floating numbers
  useEffect(() => {
    if (!floatingDamages || floatingDamages.length === 0) return;
    const seen = seenHealDamageIdsRef.current;
    for (let i = 0; i < floatingDamages.length; i += 1) {
      const item = floatingDamages[i];
      if (!item?.isHeal || seen.has(item.id)) continue;
      seen.add(item.id);
      const slotIdx = item.heroId ? squad.findIndex((h) => h.id === item.heroId) : -1;
      const zPos = slotIdx >= 0 ? (SLOT_Z_POSITIONS[slotIdx % SLOT_Z_POSITIONS.length] ?? 0) : 0;
      spawnVfxBurst(particleVfxPoolRef.current, 'heal_shield', LEFT_HERO_X, 0.75, zPos, {
        intensity: 1.05,
        reducedMotion: prefersReducedMotion,
      });
    }
    if (seen.size > 64) {
      seen.clear();
    }
  }, [floatingDamages, squad, prefersReducedMotion]);

  useEffect(() => {
    if (battleOutcome !== 'VICTORY') return;
    for (let i = 0; i < Math.min(5, squad.length); i += 1) {
      const hero = squad[i];
      if (!hero || deadHeroSet.has(hero.id)) continue;
      const zPos = SLOT_Z_POSITIONS[i % SLOT_Z_POSITIONS.length] ?? 0;
      spawnVfxBurst(particleVfxPoolRef.current, 'heal_shield', LEFT_HERO_X, 0.85, zPos, {
        intensity: 1.25,
        reducedMotion: prefersReducedMotion,
      });
    }
    spawnShatterBurst(shatterDebrisPoolRef.current, 'stone_masonry', ENEMY_HOME_X + 0.7, 0.85, -0.5, {
      intensity: 1.35,
      groundY: 0.04,
      reducedMotion: prefersReducedMotion,
      countOverride: 14,
    });
    spawnShatterBurst(shatterDebrisPoolRef.current, 'wood_timber', ENEMY_HOME_X + 0.5, 1.0, 0.5, {
      intensity: 1.25,
      groundY: 0.04,
      reducedMotion: prefersReducedMotion,
      countOverride: 12,
    });
  }, [battleOutcome, squad, deadHeroSet, prefersReducedMotion]);

  useEffect(() => {
    const mount = daoVfxMountRef.current;
    if (!mount) return;
    if (daoVfxGroupRef.current) {
      disposeDaoCombatVfxGroup(daoVfxGroupRef.current);
      daoVfxGroupRef.current = null;
    }
    const built = buildDaoCombatVfxGroup(combatVfxProfile, 1.85);
    daoVfxGroupRef.current = built;
    mount.add(built);
    bridgeRef.current.enemySlowMultiplier = clampEnemySlowMultiplier(
      combatVfxProfile.enemyTimeScale,
    );
    return () => {
      if (daoVfxGroupRef.current) {
        disposeDaoCombatVfxGroup(daoVfxGroupRef.current);
        daoVfxGroupRef.current = null;
      }
    };
  }, [combatVfxProfile]);

  useEffect(() => {
    const host = evolvedSpeciesHostRef.current;
    if (!host) return;
    if (evolvedSpeciesGroupRef.current) {
      host.remove(evolvedSpeciesGroupRef.current);
      disposeEvolvedSpecies3DGroup(evolvedSpeciesGroupRef.current);
      evolvedSpeciesGroupRef.current = null;
    }
    const builtGroup = buildEvolvedSpecies3DGroup(speciesBodyProfileRef.current, 0.52);
    builtGroup.rotation.y = Math.PI / 2;
    host.add(builtGroup);
    evolvedSpeciesGroupRef.current = builtGroup;
    return () => {
      host.remove(builtGroup);
      if (evolvedSpeciesGroupRef.current === builtGroup) {
        evolvedSpeciesGroupRef.current = null;
      }
      disposeEvolvedSpecies3DGroup(builtGroup);
    };
  }, [
    speciesBodyProfile.formTier,
    speciesBodyProfile.daoAccentHex,
    speciesBodyProfile.hasDaoHaloCrest,
  ]);

  useFrame((state) => {
    // Combat VFX stepping & GPU sync handled by CombatVfxInstancedLayer3D (<= 2 InstancedMeshes, Zero-Allocation)

    if (evolvedSpeciesGroupRef.current) {
      updateEvolvedSpecies3DGroup(
        evolvedSpeciesGroupRef.current,
        speciesBodyProfileRef.current,
        state.clock.getElapsedTime(),
      );
    }
    if (!daoVfxGroupRef.current) return;
    if (prefersReducedMotion) {
      bridgeRef.current.enemySlowMultiplier = clampEnemySlowMultiplier(
        combatVfxProfile.enemyTimeScale,
      );
      return;
    }
    const frameState = updateDaoCombatVfxGroup(
      daoVfxGroupRef.current,
      combatVfxProfile,
      state.clock.elapsedTime,
    );
    bridgeRef.current.enemySlowMultiplier = clampEnemySlowMultiplier(
      frameState.enemySlowMultiplier,
    );
  });

  // When enemy boss strikes while all player heroes are dead, inflict splash losses on player soldiers
  const lastNoHeroLungeIdRef = useRef(-1);
  useEffect(() => {
    if (!enemyLungeRequest || enemyLungeRequest.blockedByShield) return;
    if (lastNoHeroLungeIdRef.current === enemyLungeRequest.id) return;
    const hasLivingHero = squad.some((h) => !deadHeroSet.has(h.id));
    if (!hasLivingHero) {
      lastNoHeroLungeIdRef.current = enemyLungeRequest.id;
      const t = window.setTimeout(() => {
        bridgeRef.current.damagePlayerSoldiers?.(HERO_COUNTER_TARGET_X, 0, 2.2, 4, 120);
      }, 220);
      return () => window.clearTimeout(t);
    }
  }, [enemyLungeRequest, squad, deadHeroSet]);

  useEffect(() => {
    if (!enemyLungeRequest || !enemyLungeRequest.blockedByShield) return;
    spawnVfxBurst(particleVfxPoolRef.current, 'heal_shield', LEFT_HERO_X + 0.55, 1.0, 0, {
      intensity: 1.35,
      reducedMotion: prefersReducedMotion,
    });
  }, [enemyLungeRequest, prefersReducedMotion]);

  const controlsRef = useRef<React.ComponentRef<typeof OrbitControls> | null>(null);
  const battleBiome = useMemo(
    () => resolveBattlefieldBiome({ isHellBattle, biomeHint }),
    [isHellBattle, biomeHint],
  );
  const battleAtmosphere = BATTLEFIELD_ATMOSPHERES[battleBiome];

  const initialCameraPreset = useMemo(() => {
    const initialAspect =
      typeof window !== 'undefined' && window.innerHeight > 0
        ? window.innerWidth / window.innerHeight
        : 16 / 9;
    return computeBattleCameraPreset(initialAspect);
  }, []);

  return (
    <>
      <color attach="background" args={[battleAtmosphere.bgColor]} />
      <fog attach="fog" args={[battleAtmosphere.fogColor, battleAtmosphere.fogNear, battleAtmosphere.fogFar]} />

      {/* Aspect-Responsive Elevated Tactical 3/4 Battle Camera */}
      <PerspectiveCamera
        makeDefault
        position={initialCameraPreset.position}
        fov={initialCameraPreset.fov}
        near={0.2}
        far={120}
      />

      <ResponsiveBattleCameraRig controlsRef={controlsRef} battleResetKey={battleResetKey} />

      <ArenaSkyAndStars prefersReducedMotion={prefersReducedMotion} />

      <ProceduralArenaEnvironment />

      {/* Grounded Natural Biome Lighting (Removed 2 Artificial Neon PointLights for Realism & Laptop FPS) */}
      <hemisphereLight args={[battleAtmosphere.hemiSky, battleAtmosphere.hemiGround, battleAtmosphere.hemiIntensity]} />
      <directionalLight
        position={[5, 14, 7]}
        intensity={battleAtmosphere.sunIntensity}
        color={battleAtmosphere.sunColor}
        castShadow={graphicsProfile.shadows}
        shadow-mapSize-width={graphicsProfile.shadowMapSize}
        shadow-mapSize-height={graphicsProfile.shadowMapSize}
        shadow-camera-near={1}
        shadow-camera-far={35}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />

      <ArenaPlatform
        playerColor={playerSkin.primaryColor}
        opponentColor={opponentColor}
        bridgeRef={bridgeRef}
        battleBiome={battleBiome}
      />

      {/* 3D Dao Manifestation Combat VFX positioned behind center lane so units stay unobstructed */}
      <group ref={daoVfxMountRef} position={[0, 0.03, -2.35]} />

      {/* Evolved Civilization Species Guardian positioned cleanly on back-left flank */}
      <group ref={evolvedSpeciesHostRef} position={[LEFT_HERO_X - 2.35, 0.02, -2.1]} />

      {/* Real-time Multi-Part Race InstancedMesh Army Clash + Sparks + Luminous Hero AOE Projectiles */}
      <ArmyClashSimulation
        squad={squad}
        playerCount={playerArmyCount}
        enemyCount={enemyArmyCount}
        playerArchetype={playerArchetype}
        enemyArchetype={enemyArchetype}
        playerPrimaryColor={playerSkin.primaryColor}
        enemyPrimaryColor={opponentColor || '#ef4444'}
        isBattleActive={isBattleActive}
        isEnemyBossAlive={isEnemyBossAlive}
        battleOutcome={battleOutcome}
        battleResetKey={battleResetKey}
        strikeRequest={strikeRequest}
        prefersReducedMotion={prefersReducedMotion}
        bridgeRef={bridgeRef}
        onSoldiersStrikeBoss={onSoldiersStrikeBoss}
        onEnemySoldiersStrikeHero={onEnemySoldiersStrikeHero}
        onArmyCountsChange={onArmyCountsChange}
        daoCombatMultiplier={daoCombatMultiplier}
        lawVisualProfile={lawVisualProfile}
        thermalPresetId={thermalPresetId}
      />

      <CameraShakeRig
        bridgeRef={bridgeRef}
        prefersReducedMotion={prefersReducedMotion}
        cameraShakeTrigger={cameraShakeTrigger}
      />

      <HeroHudProjector
        heroHudRef={heroHudRef}
        heroHudRefs={heroHudRefs}
        controlledHeroId={controlledHeroId}
        bridgeRef={bridgeRef}
      />

      <MoveTargetBeacon3D
        moveCommand={moveCommand}
        attackCommand={attackCommand}
        prefersReducedMotion={prefersReducedMotion}
      />

      <ArenaRaycasterHandler
        bridgeRef={bridgeRef}
        onSelectControlledHero={onSelectControlledHero}
        onGroundClickMove={onGroundClickMove}
        onEnemyClickAttack={onEnemyClickAttack}
      />

      {/* Left Frontline: Up to 5 Separate Heroes (Priority Targeting AI + Manual Control + Death Anim) */}
      {squad.length > 0 ? (
        squad.slice(0, 5).map((hero, slotIndex) => (
          <HeroUnit3D
            key={hero.id}
            hero={hero}
            playerRace={playerRace}
            slotIndex={slotIndex}
            isActiveAttacker={activeAttackerId === hero.id}
            isControlled={controlledHeroId === hero.id}
            isDead={deadHeroSet.has(hero.id)}
            isBattleActive={isBattleActive}
            isEnemyBossAlive={isEnemyBossAlive}
            canClickToAttack={canClickHeroToAttack}
            strikeRequest={strikeRequest}
            moveCommand={moveCommand}
            attackCommand={attackCommand}
            battleResetKey={battleResetKey}
            prefersReducedMotion={prefersReducedMotion}
            bridgeRef={bridgeRef}
            onStrikeImpact={onStrikeImpact}
            onStrikeComplete={onStrikeComplete}
            onSelectHero={() => {
              onSelectControlledHero?.(hero.id);
            }}
            onControlledHeroAttackHit={onControlledHeroAttackHit}
            daoCombatMultiplier={daoCombatMultiplier}
            lawVisualProfile={lawVisualProfile}
          />
        ))
      ) : (
        <group position={[LEFT_HERO_X, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <RaceAvatar3D
            race={playerRace}
            isHero
            scale={HERO_SOLDIER_MATCH_SCALE}
            primaryColor={playerSkin.primaryColor}
            accentColor={playerSkin.accentColor}
            activityMode={isBattleActive ? 'walk' : 'idle'}
            prefersReducedMotion={prefersReducedMotion}
          />
        </group>
      )}

      <GuardianShieldDome visible={isGuardianShieldVisible} />

      {/* Right Front: Enemy Boss & Guards */}
      <EnemySquad3D
        opponentRace={opponentRace}
        opponentColor={opponentColor}
        opponentAccentColor={opponentAccentColor}
        isHellBattle={isHellBattle}
        isBattleActive={isBattleActive}
        isShaking={isOpponentShaking}
        isEnemyBossDead={!isEnemyBossAlive}
        battleResetKey={battleResetKey}
        hitBurst={hitBurst}
        enemyLungeRequest={enemyLungeRequest}
        enemyHudRef={enemyHudRef}
        prefersReducedMotion={prefersReducedMotion}
        bridgeRef={bridgeRef}
        onEnemyLungeImpact={onEnemyLungeImpact}
        onEnemyLungeComplete={onEnemyLungeComplete}
      />

      {/* 3D Particle Splash & Shockwave on Enemy Impact */}
      <HitParticles3D
        hitBurst={hitBurst}
        prefersReducedMotion={prefersReducedMotion}
        lawVisualProfile={lawVisualProfile}
        thermalPresetId={thermalPresetId}
      />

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
        target={initialCameraPreset.target}
        enablePan={false}
        enableZoom
        rotateSpeed={0.78}
        zoomSpeed={1.05}
        minDistance={initialCameraPreset.minDistance}
        maxDistance={initialCameraPreset.maxDistance}
        minPolarAngle={Math.PI / 6}
        maxPolarAngle={Math.PI / 2.75}
        minAzimuthAngle={-Math.PI / 2.8}
        maxAzimuthAngle={Math.PI / 2.8}
        enableDamping={!prefersReducedMotion}
        dampingFactor={0.08}
      />
    </>
  );
};

class ArenaWebGLErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export const BattleArena3D: React.FC<BattleArena3DProps> = React.memo((props) => {
  const [activeThermalPresetId, setActiveThermalPresetId] = useState<ThermalPresetId>(
    () => resolveInitialThermalProfile(props.thermalPresetId).presetId,
  );
  useEffect(() => {
    if (isThermalPresetId(props.thermalPresetId)) {
      setActiveThermalPresetId(props.thermalPresetId);
    }
  }, [props.thermalPresetId]);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleThermalChange = (event: Event) => {
      const customEvent = event as CustomEvent<ThermalPresetId | undefined>;
      const detail = customEvent?.detail;
      setActiveThermalPresetId(
        isThermalPresetId(detail)
          ? detail
          : resolveInitialThermalProfile(props.thermalPresetId).presetId,
      );
    };
    window.addEventListener(THERMAL_PROFILE_CHANGE_EVENT, handleThermalChange);
    return () => {
      window.removeEventListener(THERMAL_PROFILE_CHANGE_EVENT, handleThermalChange);
    };
  }, [props.thermalPresetId]);

  const graphicsProfile = useMemo(
    () => getGraphicsProfile(props.graphicsQuality ?? 'medium'),
    [props.graphicsQuality],
  );
  const [contextLost, setContextLost] = useState(false);
  const enemyHudRef = useRef<HTMLDivElement | null>(null);
  const heroHudRef = useRef<HTMLDivElement | null>(null);
  const heroHudRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const enemyFloatingDamages = useMemo(
    () => props.floatingDamages.filter((d) => d.target !== 'hero'),
    [props.floatingDamages],
  );
  const genericHeroFloatingDamages = useMemo(
    () => props.floatingDamages.filter((d) => d.target === 'hero' && !d.heroId),
    [props.floatingDamages],
  );
  const keyedHeroFloatingDamages = useMemo(
    () => props.floatingDamages.filter((d) => d.target === 'hero' && Boolean(d.heroId)),
    [props.floatingDamages],
  );

  const canRenderWebGL = useMemo(() => {
    if (typeof document === 'undefined') return false;
    try {
      const testCanvas = document.createElement('canvas');
      const gl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
      if (!gl) return false;
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return true;
    } catch {
      return false;
    }
  }, []);

  const isUsingFallback = !canRenderWebGL || contextLost;

  // Ref-tracked once-per-request dispatchers guarantee callbacks never double-fire or deadlock
  const callbackDispatchRef = useRef({
    lastStrikeImpactId: -1,
    lastStrikeCompleteId: -1,
    lastEnemyImpactId: -1,
    lastEnemyCompleteId: -1,
  });
  const latestCallbacksRef = useRef({
    onStrikeImpact: props.onStrikeImpact,
    onStrikeComplete: props.onStrikeComplete,
    onEnemyLungeImpact: props.onEnemyLungeImpact,
    onEnemyLungeComplete: props.onEnemyLungeComplete,
  });
  latestCallbacksRef.current = {
    onStrikeImpact: props.onStrikeImpact,
    onStrikeComplete: props.onStrikeComplete,
    onEnemyLungeImpact: props.onEnemyLungeImpact,
    onEnemyLungeComplete: props.onEnemyLungeComplete,
  };

  const emitStrikeImpact = useMemo(
    () => (reqId: number) => {
      if (callbackDispatchRef.current.lastStrikeImpactId === reqId) return;
      callbackDispatchRef.current.lastStrikeImpactId = reqId;
      latestCallbacksRef.current.onStrikeImpact(reqId);
    },
    [],
  );
  const emitStrikeComplete = useMemo(
    () => (reqId: number) => {
      if (callbackDispatchRef.current.lastStrikeCompleteId === reqId) return;
      callbackDispatchRef.current.lastStrikeCompleteId = reqId;
      latestCallbacksRef.current.onStrikeComplete(reqId);
    },
    [],
  );
  const emitEnemyLungeImpact = useMemo(
    () => (reqId: number) => {
      if (callbackDispatchRef.current.lastEnemyImpactId === reqId) return;
      callbackDispatchRef.current.lastEnemyImpactId = reqId;
      latestCallbacksRef.current.onEnemyLungeImpact(reqId);
    },
    [],
  );
  const emitEnemyLungeComplete = useMemo(
    () => (reqId: number) => {
      if (callbackDispatchRef.current.lastEnemyCompleteId === reqId) return;
      callbackDispatchRef.current.lastEnemyCompleteId = reqId;
      latestCallbacksRef.current.onEnemyLungeComplete(reqId);
    },
    [],
  );

  // Reset callback deduplication counters whenever a fresh battle starts
  useEffect(() => {
    callbackDispatchRef.current = {
      lastStrikeImpactId: -1,
      lastStrikeCompleteId: -1,
      lastEnemyImpactId: -1,
      lastEnemyCompleteId: -1,
    };
  }, [props.battleResetKey]);

  // Fallback & WebGL safety watchdog for hero strike requests (unblocks dead/missing hero or throttled tabs)
  useEffect(() => {
    const req = props.strikeRequest;
    if (!req) return;
    const reqId = req.id;

    if (isUsingFallback) {
      const t1 = window.setTimeout(() => emitStrikeImpact(reqId), 180);
      const t2 = window.setTimeout(() => emitStrikeComplete(reqId), 420);
      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
    }

    const visibleSquad = props.squad.slice(0, 5);
    const deadSet = new Set(props.deadHeroIds ?? []);
    const hasMountedLivingTarget = visibleSquad.some(
      (h) => h.id === req.heroId && !deadSet.has(h.id),
    );
    const impactDelayMs = hasMountedLivingTarget ? 1650 : 80;
    const completeDelayMs = hasMountedLivingTarget ? 2150 : 160;

    const t1 = window.setTimeout(() => emitStrikeImpact(reqId), impactDelayMs);
    const t2 = window.setTimeout(() => emitStrikeComplete(reqId), completeDelayMs);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [
    isUsingFallback,
    props.strikeRequest,
    props.squad,
    props.deadHeroIds,
    emitStrikeImpact,
    emitStrikeComplete,
  ]);

  // Fallback & WebGL safety watchdog for enemy boss lunge requests
  useEffect(() => {
    const req = props.enemyLungeRequest;
    if (!req) return;
    const reqId = req.id;

    if (isUsingFallback) {
      const t1 = window.setTimeout(() => emitEnemyLungeImpact(reqId), 180);
      const t2 = window.setTimeout(() => emitEnemyLungeComplete(reqId), 420);
      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
    }

    const bossAlive = sanitizeFiniteNumber(props.opponentHp, 0, 0) > 0;
    if (!bossAlive) {
      const tComplete = window.setTimeout(() => emitEnemyLungeComplete(reqId), 100);
      return () => window.clearTimeout(tComplete);
    }

    const t1 = window.setTimeout(() => emitEnemyLungeImpact(reqId), 1650);
    const t2 = window.setTimeout(() => emitEnemyLungeComplete(reqId), 2150);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [
    isUsingFallback,
    props.enemyLungeRequest,
    props.opponentHp,
    emitEnemyLungeImpact,
    emitEnemyLungeComplete,
  ]);

  const safeOpponentMaxHp = Math.max(1, Math.round(sanitizeFiniteNumber(props.opponentMaxHp, 1, 1)));
  const safeOpponentHp = Math.max(
    0,
    Math.min(safeOpponentMaxHp, Math.round(sanitizeFiniteNumber(props.opponentHp, 0, 0))),
  );
  const safeOpponentAttackPower = Math.max(
    0,
    Math.round(sanitizeFiniteNumber(props.opponentAttackPower, 0, 0)),
  );
  const hpPct = Math.max(0, Math.min(100, Math.round((safeOpponentHp / safeOpponentMaxHp) * 100)));

  const fallbackArena = (
    <div className="absolute inset-0 w-full h-full z-0 bg-[#080b16] flex flex-col items-center justify-center gap-4 p-4 text-center">
      <div className="flex items-center justify-between w-full max-w-md px-4">
        <div className="text-xs font-bold text-emerald-300">
          تیم من ({props.squad.length} قهرمان)
        </div>
        <div className="text-xs font-black text-amber-300">VS</div>
        <div className="text-xs font-bold text-rose-300">{props.opponentName}</div>
      </div>
      <div className="w-44 rounded-xl bg-slate-900 border border-rose-500/60 p-2">
        <div className="text-[11px] font-bold text-rose-200 mb-1 tabular-nums">
          {safeOpponentHp} / {safeOpponentMaxHp}
        </div>
        <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
          <div className="h-full bg-rose-500" style={{ width: `${hpPct}%` }} />
        </div>
      </div>
    </div>
  );

  if (!canRenderWebGL || contextLost) {
    return fallbackArena;
  }

  return (
    <ArenaWebGLErrorBoundary fallback={fallbackArena}>
      <div
        className="absolute inset-0 w-full h-full z-0 overflow-hidden bg-[#0d0919] touch-none"
        aria-label="صحنه نبرد سه‌بعدی کلسیوم"
      >
        <Canvas
          shadows={graphicsProfile.shadows}
          dpr={graphicsProfile.dpr}
          gl={{
            antialias: graphicsProfile.antialias,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.08,
          }}
          onCreated={({ gl }) => {
            gl.outputColorSpace = THREE.SRGBColorSpace;
            gl.shadowMap.enabled = graphicsProfile.shadows;
            const canvas = gl.domElement;
            canvas.addEventListener('webglcontextlost', (e) => {
              e.preventDefault();
              setContextLost(true);
            });
            canvas.addEventListener('webglcontextrestored', () => {
              setContextLost(false);
            });
          }}
        >
          <WebGLSceneLifecycleGuard sceneId="battle_arena" />
          <ArenaScene
            {...props}
            thermalPresetId={activeThermalPresetId}
            opponentHp={safeOpponentHp}
            opponentMaxHp={safeOpponentMaxHp}
            opponentAttackPower={safeOpponentAttackPower}
            onStrikeImpact={emitStrikeImpact}
            onStrikeComplete={emitStrikeComplete}
            onEnemyLungeImpact={emitEnemyLungeImpact}
            onEnemyLungeComplete={emitEnemyLungeComplete}
            enemyHudRef={enemyHudRef}
            heroHudRef={heroHudRef}
            heroHudRefs={heroHudRefs}
          />
        </Canvas>

        {/* Controlled / Squad Generic Overhead Floating Damage / Shield / Heal Numbers */}
        <div
          ref={heroHudRef}
          className="pointer-events-none select-none absolute top-0 left-0 z-20 flex flex-col items-center min-w-[110px] transition-opacity duration-150"
          style={{
            opacity: 0,
            transform: 'translate3d(28%, 35%, 0) translate(-50%, -100%)',
          }}
        >
          <div className="relative h-8 w-full overflow-visible">
            {genericHeroFloatingDamages.map((item) => {
              const glowColor = item.isHeal
                ? 'rgba(52,211,153,0.95)'
                : 'rgba(244,63,94,0.98)';
              const textColor = item.isHeal
                ? 'text-base sm:text-lg text-emerald-300'
                : 'text-lg sm:text-xl text-rose-200';
              return (
                <span
                  key={item.id}
                  dir="ltr"
                  className={`animate-battle-damage absolute left-1/2 top-0 whitespace-nowrap font-black tabular-nums ${textColor}`}
                  style={{
                    marginLeft: `${item.offsetX ?? 0}px`,
                    textShadow: `0 0 14px ${glowColor}, 0 2px 5px rgba(0,0,0,0.95)`,
                  }}
                >
                  {item.text}
                </span>
              );
            })}
          </div>
        </div>

        {/* Per-Hero Overhead Floating Damage Numbers (projects directly over each hit hero's 3D head) */}
        {props.squad.slice(0, 5).map((hero) => {
          const heroItems = keyedHeroFloatingDamages.filter((d) => d.heroId === hero.id);
          return (
            <div
              key={`hud_dmg_${hero.id}`}
              ref={(el) => {
                heroHudRefs.current[hero.id] = el;
              }}
              className="pointer-events-none select-none absolute top-0 left-0 z-20 flex flex-col items-center min-w-[100px] transition-opacity duration-150"
              style={{
                opacity: 0,
                transform: 'translate3d(25%, 35%, 0) translate(-50%, -100%)',
              }}
            >
              <div className="relative h-8 w-full overflow-visible">
                {heroItems.map((item) => {
                  const glowColor = item.isHeal
                    ? 'rgba(52,211,153,0.95)'
                    : 'rgba(244,63,94,0.98)';
                  const textColor = item.isHeal
                    ? 'text-base sm:text-lg text-emerald-300'
                    : 'text-lg sm:text-xl text-rose-200';
                  return (
                    <span
                      key={item.id}
                      dir="ltr"
                      className={`animate-battle-damage absolute left-1/2 top-0 whitespace-nowrap font-black tabular-nums ${textColor}`}
                      style={{
                        marginLeft: `${item.offsetX ?? 0}px`,
                        textShadow: `0 0 14px ${glowColor}, 0 2px 5px rgba(0,0,0,0.95)`,
                      }}
                    >
                      {item.text}
                    </span>
                  );
                })}
              </div>
            </div>
          );
        })}

        {/* Compact Enemy Overhead Health Bar + Floating Damage Numbers + CSS Hit Sparks */}
        <div
          ref={enemyHudRef}
          className="pointer-events-none select-none absolute top-0 left-0 z-20 flex flex-col items-center gap-0.5 min-w-[112px] sm:min-w-[144px] transition-opacity duration-150"
          style={{
            opacity: 0,
            transform: 'translate3d(72%, 28%, 0) translate(-50%, -100%)',
          }}
        >
          {props.hitBurst && !props.prefersReducedMotion && (
            <div
              key={`css_burst_${props.hitBurst.id}`}
              className="pointer-events-none absolute left-1/2 top-full mt-4 w-0 h-0 overflow-visible"
            >
              {CSS_SPARK_VECTORS.map((vec, idx) => (
                <span
                  key={idx}
                  className="animate-battle-spark absolute w-2 h-2 rounded-full"
                  style={
                    {
                      backgroundColor: idx % 2 === 0 ? '#ffffff' : props.hitBurst?.color || '#fbbf24',
                      boxShadow: `0 0 10px ${props.hitBurst?.color || '#fbbf24'}`,
                      '--spark-x': vec.x,
                      '--spark-y': vec.y,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}

          <div className="relative h-8 w-full overflow-visible">
            {enemyFloatingDamages.map((item) => {
              const glowColor = item.isHeal
                ? 'rgba(52,211,153,0.95)'
                : item.isCritical
                  ? 'rgba(251,191,36,1)'
                  : 'rgba(244,63,94,0.98)';
              const textColor = item.isHeal
                ? 'text-base sm:text-lg text-emerald-300'
                : item.isCritical
                  ? 'text-xl sm:text-2xl text-amber-200'
                  : 'text-lg sm:text-xl text-rose-200';
              return (
                <span
                  key={item.id}
                  dir="ltr"
                  className={`animate-battle-damage absolute left-1/2 top-0 whitespace-nowrap font-black tabular-nums ${textColor}`}
                  style={{
                    marginLeft: `${item.offsetX ?? 0}px`,
                    textShadow: `0 0 14px ${glowColor}, 0 2px 5px rgba(0,0,0,0.95)`,
                  }}
                >
                  {item.text}
                </span>
              );
            })}
          </div>

          <div
            dir="rtl"
            className="w-[112px] sm:w-[144px] rounded-lg sm:rounded-xl bg-[#0d0614]/92 border border-rose-500/70 px-1.5 py-1 sm:px-2 sm:py-1 shadow-[0_4px_14px_rgba(0,0,0,0.85)]"
          >
            <div className="flex items-center justify-between gap-1 text-[9px] sm:text-[10px] font-extrabold mb-0.5">
              <span className="text-rose-200 truncate">{props.opponentName}</span>
              <span dir="ltr" className="text-rose-300 tabular-nums shrink-0">
                {safeOpponentHp}/{safeOpponentMaxHp}
              </span>
            </div>
            <div className="h-1.5 sm:h-2 w-full rounded-full bg-slate-900 border border-rose-500/40 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-rose-600 via-red-500 to-orange-400 transition-[width] duration-300"
                style={{ width: `${hpPct}%` }}
              />
            </div>
            <div className="hidden sm:block mt-0.5 text-[9px] text-amber-300/90 font-bold text-center tabular-nums">
              ⚔️ قدرت حمله: {safeOpponentAttackPower}
            </div>
          </div>
        </div>

      </div>
    </ArenaWebGLErrorBoundary>
  );
});

BattleArena3D.displayName = 'BattleArena3D';
