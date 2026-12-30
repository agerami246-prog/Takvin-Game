import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { X } from 'lucide-react';
import type { GraphicsQualityMode, SeedSkin } from '../types/game';
import {
  WILDLIFE_SPECIES,
  type WildlifeBiome,
  type WildlifeBodyType,
  type WildlifeDiet,
  type WildlifeHabitat,
  type WildlifeSpecies,
} from '../data/wildlifeSpecies';
import {
  buildBeastKey,
  COW_ENERGY_PER_TICK,
  FARM_LIVESTOCK_SYNERGY_PER_FARM,
  getTameableBeastStats,
  type TameableBeastKind,
  type TameableBeastTarget,
} from '../data/wildlifeEconomy';
import { WorldHtml } from './WorldHtml';
import {
  computeObstacleAvoidanceSteer,
  resolveCircleCollisions,
  type CollisionCircle,
} from '../utils/worldPhysics3D';
import {
  LivingWorldLayers3D,
  type LivingWorldCityAnchor,
  type MercenarySquadInfo,
  type UnderwaterHubPlacement,
} from './LivingWorldLayers3D';
import { SafeGLTFModel, preloadSafeGLTF } from './SafeGLTFModel';
import type { GraphicsQuality } from '../utils/graphicsProfile';
import {
  createWildlifeRoutineState,
  dampAngle,
  getLivingWorldAgentCaps,
  stepWildlifeRoutineInPlace,
  type RoutineVec3,
  type WildlifeRoutineAgentState,
} from '../utils/livingWorldRoutines';
import {
  resolveAnimalVisualProfile,
  type AnimalBiomeAffinity,
} from '../utils/animalVisualRegistryEngine';
import {
  classifyActivePlanetBiomes,
  resolveWildlifeThermalBudget,
  type PlanetEnvironmentSnapshot,
} from '../utils/planetWildlifeEcosystemEngine';
import {
  resolveInitialThermalProfile,
  THERMAL_PROFILE_CHANGE_EVENT,
} from '../utils/planetThermalRuntimeBridge';
import { isThermalPresetId, type ThermalPresetId } from '../utils/thermalPerformanceEngine';
import {
  classifyCrowdEntityLod,
  resolveCrowdThermalBatchPolicy,
} from '../utils/crowdInstancedLodEngine';
import { resolveLivingWorldLayerBudget } from '../utils/deviceTierEngine';

export type { LivingWorldCityAnchor, MercenarySquadInfo, UnderwaterHubPlacement };

// Reusable scratch math objects for PlanetWildlife3D (zero per-frame GC in useFrame)
const _wildlifeVelVec = new THREE.Vector3();
const _wildlifeTargetQuat = new THREE.Quaternion();
const _wildlifeEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _wildlifePreyScratch: RoutineVec3 = { x: 0, y: 0, z: 0 };
const _wildlifeThreatScratch: RoutineVec3 = { x: 0, y: 0, z: 0 };

// =============================================================================
// Base Wildlife GLB Models & Preloading (6 Archetype Models -> 100 Species)
// =============================================================================
const WILDLIFE_MODEL_URLS = {
  quadruped: '/models/animal_quadruped.glb',
  herbivore: '/models/animal_herbivore.glb',
  bird: '/models/animal_bird.glb',
  aquatic: '/models/animal_aquatic.glb',
  insect: '/models/insect_creature.glb',
  turtle: '/models/animal_turtle.glb',
} as const;

type WildlifeGLBKind = keyof typeof WILDLIFE_MODEL_URLS;

preloadSafeGLTF(WILDLIFE_MODEL_URLS.quadruped);
preloadSafeGLTF(WILDLIFE_MODEL_URLS.herbivore);
preloadSafeGLTF(WILDLIFE_MODEL_URLS.bird);
preloadSafeGLTF(WILDLIFE_MODEL_URLS.aquatic);
preloadSafeGLTF(WILDLIFE_MODEL_URLS.insect);
preloadSafeGLTF(WILDLIFE_MODEL_URLS.turtle);

export type WildlifeBiomeTheme = 'arctic' | 'volcanic' | 'desert' | 'oceanic' | 'balanced';

export interface BiomeWeightSample {
  arctic: number;
  desert: number;
  volcanic: number;
  forest: number;
}

export type AnimalBehaviorState =
  | 'grazing'
  | 'sleeping'
  | 'hunting'
  | 'fleeing'
  | 'swimming'
  | 'flying';

export interface SelectedCreatureInfo {
  id: string;
  speciesId: string;
  name: string;
  speciesName: string;
  emoji: string;
  habitat: WildlifeHabitat;
  habitatLabel: string;
  biome: WildlifeBiome;
  biomeLabel: string;
  diet: WildlifeDiet;
  dietLabel: string;
  isDomestic: boolean;
  isTamed: boolean;
  isBaby: boolean;
  isHerdOutcast: boolean;
  socialStatusLabel: string;
  state: AnimalBehaviorState;
  stateLabel: string;
  age: number;
  maxAge: number;
  ageYears: number;
  maxAgeYears: number;
  agePercent: number;
  hunger: number;
  satietyPercent: number;
  worldScale: number;
  position: [number, number, number];
  tameTarget?: TameableBeastTarget;
}

export interface PlanetWildlife3DProps {
  planetId?: string;
  seedSkin: SeedSkin;
  biomeTheme: WildlifeBiomeTheme;
  oceanLevel: number;
  builtFarmsCount?: number;
  tamedBeastKeys?: ReadonlySet<string>;
  onOpenTameModal?: (target: TameableBeastTarget) => void;
  selectedCreatureId?: string | null;
  onSelectCreature?: (creature: SelectedCreatureInfo | null) => void;
  selectedCreaturePosRef?: React.MutableRefObject<THREE.Vector3 | null>;
  getGroundY: (x: number, z: number) => number;
  getBiomeWeights: (x: number, z: number) => BiomeWeightSample;
  villageOrigin?: [number, number];
  villageGroundY?: number;
  prefersReducedMotion: boolean;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  timeOfDayRef?: React.MutableRefObject<number>;
  timeOfDay?: number;
  graphicsQuality?: GraphicsQualityMode | GraphicsQuality;
  thermalPresetId?: ThermalPresetId;
  obstacles?: ReadonlyArray<CollisionCircle>;
  race?: string;
  cityPlacements?: ReadonlyArray<LivingWorldCityAnchor>;
  hiredMercenaryIds?: ReadonlySet<string>;
  onSelectMercenary?: (squad: MercenarySquadInfo) => void;
  onUnderwaterHubsReady?: (hubs: ReadonlyArray<UnderwaterHubPlacement>) => void;
}

type ProceduralArchetype =
  | 'quadruped'
  | 'bird_air'
  | 'penguin'
  | 'fish'
  | 'ray'
  | 'cephalopod'
  | 'jellyfish'
  | 'shark'
  | 'whale'
  | 'reptile'
  | 'turtle'
  | 'dragon_air'
  | 'serpent'
  | 'insect_land'
  | 'insect_air'
  | 'crab';

interface SpeciesVisualTraits {
  archetype: ProceduralArchetype;
  emoji: string;
  worldScale: number;
  labelHeight: number;
  isGlowing: boolean;
  glowColor: string;
  // Quadruped & subtype accents
  hasTrunkAndTusks: boolean;
  hasHump: boolean;
  hasAntlers: boolean;
  hasHorns: boolean;
  hasMane: boolean;
  isFluffy: boolean;
  isPinniped: boolean;
  hasWalrusTusks: boolean;
  isLongNeck: boolean;
  isSpottedOrStriped: boolean;
  isBigEars: boolean;
  isBear: boolean;
  isPig: boolean;
  isCow: boolean;
  // Aquatic accents
  isHammerhead: boolean;
  isNarwhal: boolean;
  isSwordfish: boolean;
  isAnglerfish: boolean;
  isPufferfish: boolean;
  isOrca: boolean;
  isDolphin: boolean;
  isSpikyFish: boolean;
  // Bird / Air accents
  isBat: boolean;
  isOwl: boolean;
  isPeacock: boolean;
  isGriffin: boolean;
  isButterfly: boolean;
  isDragonfly: boolean;
  // Serpent / Insect / Reptile accents
  isCobra: boolean;
  isScorpion: boolean;
  isBeetle: boolean;
  isMantis: boolean;
  isCrocodile: boolean;
}

interface CreatureSimAgent {
  id: string;
  species: WildlifeSpecies;
  traits: SpeciesVisualTraits;
  herdId: string;
  label: string;
  subtitle: string;
  isBaby: boolean;

  // Spatial kinematics
  homeX: number;
  homeZ: number;
  roamRadius: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  baseSpeed: number;
  phase: number;
  wanderAngle: number;
  wanderTimer: number;

  // Air flight curve parameters
  flightCenterX: number;
  flightCenterZ: number;
  flightRadiusX: number;
  flightRadiusZ: number;
  flightBaseAlt: number;
  flightClearance: number;
  flightAngularSpeed: number;
  flightFigureEight: boolean;

  // Water depth preference
  preferredDepthOffset: number;

  // Amphibious & coastal shoreline transition state
  isAmphibious: boolean;
  shoreX: number;
  shoreZ: number;
  waterX: number;
  waterZ: number;
  amphibiousSwimMode: boolean;
  amphibiousTimer: number;
  swimBlend: number;

  // Ecosystem life cycle
  state: AnimalBehaviorState;
  age: number;
  maxAge: number;
  hunger: number;
  targetPreyId: string | null;
  fleeFromId: string | null;
  sleepBlend: number;
  reactionStartSec: number;
  alive: boolean;
  /** Pure routine state machine driving roaming/foraging/hunting/fleeing/resting cycles */
  routine: WildlifeRoutineAgentState;
}

interface HerdAnchor {
  id: string;
  species: WildlifeSpecies;
  traits: SpeciesVisualTraits;
  homeX: number;
  homeZ: number;
  anchorX: number;
  anchorZ: number;
  shoreX?: number;
  shoreZ?: number;
  waterX?: number;
  waterZ?: number;
  isAmphibious?: boolean;
  driftAngle: number;
  roamRadius: number;
  maxMembers: number;
  reproTimer: number;
}

interface WildlifeGLBArticulatedRig {
  kind: WildlifeGLBKind;
  head: THREE.Group | null;
  tail: THREE.Group | null;
  wings: THREE.Group | null;
  legFL: THREE.Group | null;
  legFR: THREE.Group | null;
  legBL: THREE.Group | null;
  legBR: THREE.Group | null;
}

interface CreatureRigHandle {
  root: THREE.Group | null;
  body: THREE.Group | null;
  glbRig: WildlifeGLBArticulatedRig | null;
  head: THREE.Group | null;
  tail: THREE.Group | null;
  leftWing: THREE.Group | null;
  rightWing: THREE.Group | null;
  legFL: THREE.Object3D | null;
  legFR: THREE.Object3D | null;
  legBL: THREE.Object3D | null;
  legBR: THREE.Object3D | null;
  seg0: THREE.Object3D | null;
  seg1: THREE.Object3D | null;
  seg2: THREE.Object3D | null;
  seg3: THREE.Object3D | null;
}

interface SampleSpot {
  x: number;
  z: number;
  groundY: number;
  biome: WildlifeBiome;
  shoreX?: number;
  shoreZ?: number;
  waterX?: number;
  waterZ?: number;
}

const DEFAULT_VILLAGE_X = 0;
const DEFAULT_VILLAGE_Z = 600;
const VILLAGE_PLATEAU_RADIUS = 62;
const DEFAULT_WATER_LEVEL = -8.5;
const WORLD_LIMIT = 840;
const MAX_TOTAL_CREATURES = 120;

const CULL_DIST_LAND_HIGH_SQ = 520 * 520;
const CULL_DIST_LAND_MED_SQ = 370 * 370;
const CULL_DIST_WATER_HIGH_SQ = 560 * 560;
const CULL_DIST_WATER_MED_SQ = 400 * 400;
const CULL_DIST_AIR_HIGH_SQ = 680 * 680;
const CULL_DIST_AIR_MED_SQ = 480 * 480;

const BIOME_LABELS_FA: Record<WildlifeBiome, string> = {
  forest: 'جنگل',
  desert: 'بیابان',
  snow: 'قطب برفی',
  ocean: 'اقیانوس',
  volcano: 'آتشفشان',
  grassland: 'دشت و مرتع',
};

const HABITAT_LABELS_FA: Record<WildlifeHabitat, string> = {
  land: 'زمینی',
  water: 'آبی',
  air: 'هوایی',
};

const DIET_LABELS_FA: Record<WildlifeDiet, string> = {
  herbivore: 'گیاه‌خوار',
  carnivore: 'گوشت‌خوار',
  omnivore: 'همه‌چیزخوار',
};

const STATE_LABELS_FA: Record<AnimalBehaviorState, string> = {
  grazing: 'در حال حرکت با گله 🐾',
  sleeping: 'در حال استراحت و خواب 💤',
  hunting: 'در حال تعقیب طعمه 🥩',
  fleeing: 'در حال فرار از شکارچی 💨',
  swimming: 'در حال شنا در دریا 🌊',
  flying: 'در حال پرواز بر فراز سیاره 🪶',
};

function buildSelectedCreatureSnapshot(
  agent: CreatureSimAgent,
  allAgents: CreatureSimAgent[],
  isTamed: boolean,
  planetId: string,
  seedId: string,
): SelectedCreatureInfo {
  const sp = agent.species;
  const tr = agent.traits;

  let nearbyHerdmates = 0;
  let totalHerdmates = 0;
  for (let i = 0; i < allAgents.length; i += 1) {
    const other = allAgents[i];
    if (!other.alive || other.id === agent.id || other.herdId !== agent.herdId) continue;
    totalHerdmates += 1;
    const dSq = (other.x - agent.x) ** 2 + (other.z - agent.z) ** 2;
    if (dSq <= 115 * 115) {
      nearbyHerdmates += 1;
    }
  }

  const isHerdOutcast =
    !sp.isDomestic &&
    !isTamed &&
    sp.habitat !== 'air' &&
    (totalHerdmates === 0 || nearbyHerdmates === 0);

  let socialStatusLabel = 'وحشی';
  if (sp.isDomestic) {
    socialStatusLabel = 'اهلی';
  } else if (isTamed) {
    socialStatusLabel = 'رام‌شده 🏅';
  } else if (isHerdOutcast) {
    socialStatusLabel = 'طردشده از گله';
  }

  const horizSpd = Math.hypot(agent.vx, agent.vz);
  let stateLabel = STATE_LABELS_FA[agent.state];
  if (agent.state === 'hunting') {
    stateLabel = 'در حال تعقیب طعمه 🥩';
  } else if (agent.state === 'sleeping') {
    stateLabel = 'در حال استراحت و خواب 💤';
  } else if (agent.state === 'swimming') {
    stateLabel =
      nearbyHerdmates > 0 ? 'در حال شنا با دسته در دریا 🌊' : 'در حال شنا در دریا 🌊';
  } else if (agent.state === 'flying') {
    stateLabel =
      sp.diet === 'carnivore'
        ? 'در حال گشت‌زنی در آسمان 🦅'
        : 'در حال پرواز بر فراز سیاره 🪶';
  } else if (agent.state === 'fleeing') {
    stateLabel = 'در حال فرار از شکارچی 💨';
  } else if (agent.state === 'grazing') {
    if (nearbyHerdmates > 0 && horizSpd > 1.0) {
      stateLabel = 'در حال حرکت با گله 🐾';
    } else if (sp.diet === 'herbivore') {
      stateLabel = 'در حال چرا در مرتع 🌿';
    } else if (isHerdOutcast) {
      stateLabel = 'در حال پرسه زدن تنها در قلمرو 🐾';
    } else {
      stateLabel = 'در حال گشت‌زنی با گله 🐾';
    }
  }

  const maxAgeSafe = Math.max(1, agent.maxAge);
  const agePercent = Math.round(Math.min(100, Math.max(3, (agent.age / maxAgeSafe) * 100)));
  const satietyPercent = Math.round(Math.min(100, Math.max(5, 100 - agent.hunger)));
  const growthScale = tr.worldScale * getGrowthScaleFactor(agent.age, agent.maxAge);

  let tameTarget: TameableBeastTarget | undefined;
  if (!sp.isDomestic) {
    const tameKind = resolveTameableKind(sp);
    const stats = getTameableBeastStats(tameKind, seedId);
    tameTarget = {
      beastKey: buildBeastKey(planetId, agent.id),
      localId: agent.id,
      planetId,
      kind: tameKind,
      name: agent.label,
      subtitle: agent.subtitle,
      emoji: tr.emoji,
      ...stats,
    };
  }

  return {
    id: agent.id,
    speciesId: sp.id,
    name: agent.label,
    speciesName: sp.name,
    emoji: tr.emoji,
    habitat: sp.habitat,
    habitatLabel: sp.isAmphibious ? 'دوزیست (ساحل و آب)' : HABITAT_LABELS_FA[sp.habitat],
    biome: sp.biome,
    biomeLabel: BIOME_LABELS_FA[sp.biome],
    diet: sp.diet,
    dietLabel: DIET_LABELS_FA[sp.diet],
    isDomestic: sp.isDomestic,
    isTamed,
    isBaby: agent.isBaby || agent.age < maxAgeSafe * 0.2,
    isHerdOutcast,
    socialStatusLabel,
    state: agent.state,
    stateLabel,
    age: agent.age,
    maxAge: agent.maxAge,
    ageYears: Number((agent.age / 12).toFixed(1)),
    maxAgeYears: Math.max(1, Math.round(agent.maxAge / 12)),
    agePercent,
    hunger: agent.hunger,
    satietyPercent,
    worldScale: growthScale,
    position: [agent.x, agent.y, agent.z],
    tameTarget,
  };
}

// =============================================================================
// Shared Low-Poly Primitive Geometries (Mobile WebGL Optimized — Zero Clones)
// =============================================================================
const GEO_BOX = new THREE.BoxGeometry(1, 1, 1);
const GEO_SPHERE = new THREE.SphereGeometry(0.5, 8, 6);
const GEO_CONE = new THREE.ConeGeometry(0.5, 1, 6);
const GEO_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 6);
const GEO_SELECT_RING = new THREE.RingGeometry(0.55, 0.72, 20);
const GEO_TAMED_RING = new THREE.RingGeometry(0.58, 0.76, 16);
const GEO_HITBOX = new THREE.BoxGeometry(1.35, 1.25, 1.6);

// Articulated shoulder-pivoted wing primitives (box slab pivoted cleanly at x=0)
const GEO_WING_LEFT = (() => {
  const g = new THREE.BoxGeometry(1, 0.06, 0.5);
  g.translate(0.5, 0, 0);
  return g;
})();

const GEO_WING_RIGHT = (() => {
  const g = new THREE.BoxGeometry(1, 0.06, 0.5);
  g.translate(-0.5, 0, 0);
  return g;
})();

// Articulated fin/tail cone pivoted at base (z=0 pointing along -Z)
const GEO_TAIL_CONE = (() => {
  const g = new THREE.ConeGeometry(0.45, 1, 4);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, -0.5);
  return g;
})();

// Horizontal whale fluke pivoted at peduncle
const GEO_WHALE_FLUKE = (() => {
  const g = new THREE.BoxGeometry(1.2, 0.08, 0.52);
  g.translate(0, 0, -0.32);
  return g;
})();

// Domed turtle carapace hemisphere (flat base at y=0, dome rising to +0.5)
const GEO_TURTLE_DOME = new THREE.SphereGeometry(0.5, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.54);

// Armored shell rim collar lying flat on XZ
const GEO_SHELL_RIM = (() => {
  const g = new THREE.TorusGeometry(0.49, 0.065, 6, 12);
  g.rotateX(Math.PI / 2);
  return g;
})();

// Shoulder-pivoted turtle flippers (pivoted at x=0 so Z/Y rotation produces clean paddling)
const GEO_FLIPPER_LEFT = (() => {
  const g = new THREE.BoxGeometry(0.46, 0.07, 0.19);
  g.translate(-0.22, 0, 0);
  return g;
})();

const GEO_FLIPPER_RIGHT = (() => {
  const g = new THREE.BoxGeometry(0.46, 0.07, 0.19);
  g.translate(0.22, 0, 0);
  return g;
})();

// =============================================================================
// Shared Cached PBR Materials (Prevents per-creature material/shader bloat)
// =============================================================================
const MATERIAL_CACHE = new Map<string, THREE.MeshStandardMaterial>();

function getCachedMaterial(
  color: string,
  roughness = 0.78,
  metalness = 0.06,
  emissive = '',
  emissiveIntensity = 0,
): THREE.MeshStandardMaterial {
  const key = `${color}|${roughness}|${metalness}|${emissive}|${emissiveIntensity}`;
  const existing = MATERIAL_CACHE.get(key);
  if (existing) return existing;

  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    ...(emissive ? { emissive, emissiveIntensity } : {}),
  });
  MATERIAL_CACHE.set(key, mat);
  return mat;
}

const MAT_EYE_DARK = getCachedMaterial('#0f172a', 0.2, 0.15);
const MAT_IVORY = getCachedMaterial('#f8f4e6', 0.45, 0.08);
const MAT_PINK_SNOUT = getCachedMaterial('#fda4af', 0.7, 0.02);
const MAT_BEAK_GOLD = getCachedMaterial('#f59e0b', 0.5, 0.1);
const MAT_HITBOX = new THREE.MeshBasicMaterial({
  transparent: true,
  opacity: 0,
  depthWrite: false,
});
const MAT_SELECT_RING = new THREE.MeshBasicMaterial({
  color: '#38bdf8',
  transparent: true,
  opacity: 0.85,
  depthWrite: false,
  side: THREE.DoubleSide,
});
const MAT_TAMED_RING = new THREE.MeshBasicMaterial({
  color: '#fbbf24',
  transparent: true,
  opacity: 0.85,
  depthWrite: false,
  side: THREE.DoubleSide,
});

// =============================================================================
// Procedural Web Audio API Click SFX (Zero External Audio Files)
// =============================================================================
let wildlifeAudioCtx: AudioContext | null = null;

function getWildlifeAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!wildlifeAudioCtx) {
    wildlifeAudioCtx = new AudioCtx();
  }
  if (wildlifeAudioCtx.state === 'suspended') {
    wildlifeAudioCtx.resume().catch(() => {});
  }
  return wildlifeAudioCtx;
}

function playSpeciesSfx(species: WildlifeSpecies): void {
  try {
    const ctx = getWildlifeAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (species.habitat === 'water') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const isWhale = species.bodyType === 'whale';
      const baseFreq = isWhale ? 190 : species.bodyType === 'shark' ? 140 : 480;
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(isWhale ? 310 : baseFreq * 1.45, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.75, now + (isWhale ? 0.45 : 0.22));
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.08, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (isWhale ? 0.48 : 0.24));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + (isWhale ? 0.5 : 0.26));
      return;
    }

    if (species.habitat === 'air') {
      if (species.bodyType === 'reptile') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(210, now);
        osc.frequency.exponentialRampToValueAtTime(115, now + 0.36);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.07, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.4);
        return;
      }
      const base = species.bodyType === 'insect' ? 880 : species.scale > 0.8 ? 1180 : 1920;
      [0, 0.1].forEach((offset, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = species.bodyType === 'insect' ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(base + idx * 240, now + offset);
        osc.frequency.exponentialRampToValueAtTime(base * 1.35 + idx * 240, now + offset + 0.06);
        gain.gain.setValueAtTime(0.001, now + offset);
        gain.gain.linearRampToValueAtTime(0.065, now + offset + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.08);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.09);
      });
      return;
    }

    // Land creatures
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const isSmall = species.scale < 0.6;
    const isPredator = species.diet === 'carnivore';
    osc.type = isPredator ? 'sawtooth' : 'triangle';
    const startF = isSmall ? 520 : isPredator ? 220 : 165;
    const endF = isSmall ? 340 : isPredator ? 125 : 130;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(endF, now + 0.28);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isSmall ? 1400 : 540, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.34);
  } catch {
    // Ignore Web Audio restrictions cleanly
  }
}

// =============================================================================
// Deterministic Seeded PRNG & Spatial Helpers
// =============================================================================
function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 100000;
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function getSurfaceY(
  x: number,
  z: number,
  getGroundY: (x: number, z: number) => number,
  isDomestic: boolean,
  villageX: number,
  villageZ: number,
  villageGroundY: number,
): number {
  const distVillage = Math.hypot(x - villageX, z - villageZ);
  if (isDomestic && distVillage <= VILLAGE_PLATEAU_RADIUS) {
    return villageGroundY + 0.1;
  }
  const terrainY = getGroundY(x, z);
  if (isDomestic && distVillage < VILLAGE_PLATEAU_RADIUS + 14) {
    const t = Math.max(0, Math.min(1, (distVillage - VILLAGE_PLATEAU_RADIUS) / 14));
    return (1 - t) * (villageGroundY + 0.1) + t * terrainY;
  }
  return terrainY;
}

function isSafeWildDryLocation(
  x: number,
  z: number,
  waterLevel: number,
  getGroundY: (x: number, z: number) => number,
  villageX: number,
  villageZ: number,
): boolean {
  if (Math.abs(x) > WORLD_LIMIT || Math.abs(z) > WORLD_LIMIT) return false;
  if (Math.hypot(x - villageX, z - villageZ) < 120) return false;
  if (Math.hypot(x, z) < 150) return false;
  if (Math.hypot(x, z + 700) < 150) return false;
  if (Math.hypot(x - 580, z + 80) < 145) return false;
  if (Math.abs(x) < 46 && z >= 20 && z <= 640) return false;
  return getGroundY(x, z) >= waterLevel + 1.4;
}

function getGrowthScaleFactor(age: number, maxAge: number): number {
  const maturityAge = maxAge * 0.2;
  if (age >= maturityAge) return 1;
  const t = Math.max(0, Math.min(1, age / maturityAge));
  return 0.56 + 0.44 * t;
}

function resolveTameableKind(species: WildlifeSpecies): TameableBeastKind {
  if (
    species.id === 'phoenix' ||
    species.id === 'magma_drake' ||
    species.id === 'ash_wyvern' ||
    species.id === 'mini_dragon'
  ) {
    return 'phoenix';
  }
  if (
    species.id === 'abyssal_leviathan' ||
    species.id === 'frost_mammoth' ||
    species.id === 'glacier_bear' ||
    species.id === 'griffin' ||
    species.id === 'blue_whale'
  ) {
    return 'seed_beast';
  }
  if (species.diet === 'carnivore' && species.scale >= 0.85) {
    return 'wolf';
  }
  if (species.biome === 'desert' || species.id.includes('fox')) {
    return 'desert_fox';
  }
  return 'deer';
}

// =============================================================================
// Visual Trait Resolver for ALL 100 Species in WILDLIFE_SPECIES
// =============================================================================
const TRAITS_CACHE = new Map<string, SpeciesVisualTraits>();

function resolveSpeciesTraits(species: WildlifeSpecies): SpeciesVisualTraits {
  const cached = TRAITS_CACHE.get(species.id);
  if (cached) return cached;

  const id = species.id;
  const bt: WildlifeBodyType = species.bodyType;
  const hab: WildlifeHabitat = species.habitat;

  let archetype: ProceduralArchetype = 'quadruped';
  if (bt === 'turtle' || id.includes('turtle') || id.includes('tortoise')) {
    archetype = 'turtle';
  } else if (bt === 'crab' || id.includes('crab')) {
    archetype = 'crab';
  } else if (bt === 'bird') {
    archetype = hab === 'air' ? 'bird_air' : 'penguin';
  } else if (bt === 'shark') {
    archetype = 'shark';
  } else if (bt === 'whale') {
    archetype = 'whale';
  } else if (bt === 'fish') {
    if (id.includes('ray')) archetype = 'ray';
    else if (id.includes('octopus') || id.includes('squid')) archetype = 'cephalopod';
    else if (id.includes('jellyfish')) archetype = 'jellyfish';
    else archetype = 'fish';
  } else if (bt === 'serpent') {
    archetype = 'serpent';
  } else if (bt === 'insect') {
    if (hab === 'air') archetype = 'insect_air';
    else if (hab === 'water') archetype = 'crab';
    else archetype = 'insect_land';
  } else if (bt === 'reptile') {
    if (hab === 'air') archetype = 'dragon_air';
    else archetype = 'reptile';
  } else {
    archetype = 'quadruped';
  }

  // Balanced world scale (humans ~3.5u tall, heroes ~5.6u tall, map 2400x2400)
  let worldScale = 1.4 + species.scale * 2.15;
  if (archetype === 'whale') {
    worldScale = 2.8 + species.scale * 3.1;
  } else if (archetype === 'shark' || archetype === 'ray') {
    worldScale = 2.0 + species.scale * 2.5;
  } else if (archetype === 'dragon_air') {
    worldScale = 2.2 + species.scale * 2.4;
  } else if (archetype === 'bird_air') {
    worldScale = 1.65 + species.scale * 2.0;
  } else if (archetype === 'turtle') {
    worldScale = 1.75 + species.scale * 2.25;
  } else if (archetype === 'reptile' || archetype === 'serpent') {
    worldScale = 1.65 + species.scale * 2.2;
  } else if (archetype === 'insect_air' || archetype === 'insect_land') {
    worldScale = 1.35 + species.scale * 1.9;
  }

  const isGlowing =
    id === 'phoenix' ||
    id === 'magma_salamander' ||
    id === 'lava_hound' ||
    id === 'magma_drake' ||
    id === 'ash_wyvern' ||
    id === 'mini_dragon' ||
    id === 'bioluminescent_jellyfish' ||
    id === 'deep_anglerfish' ||
    id === 'abyssal_leviathan' ||
    id === 'electric_eel' ||
    id === 'electric_stingray' ||
    id === 'radiant_dragonfly' ||
    id === 'ember_wasp' ||
    id === 'thermal_sea_serpent' ||
    id === 'basalt_tortoise' ||
    id === 'cinder_scorpion' ||
    id === 'obsidian_beetle' ||
    id === 'reef_squid';

  let emoji = '🐾';
  if (archetype === 'whale') emoji = id.includes('dolphin') ? '🐬' : '🐋';
  else if (archetype === 'shark') emoji = '🦈';
  else if (archetype === 'fish') emoji = '🐠';
  else if (archetype === 'ray') emoji = '🐟';
  else if (archetype === 'cephalopod') emoji = id.includes('octopus') ? '🐙' : '🦑';
  else if (archetype === 'jellyfish') emoji = '🪼';
  else if (archetype === 'crab') emoji = '🦀';
  else if (archetype === 'penguin') emoji = '🐧';
  else if (archetype === 'dragon_air') emoji = '🐉';
  else if (archetype === 'bird_air') {
    if (id === 'phoenix') emoji = '🔥';
    else if (id.includes('owl')) emoji = '🦉';
    else if (id.includes('bat')) emoji = '🦇';
    else if (id.includes('parrot')) emoji = '🦜';
    else if (id.includes('peacock')) emoji = '🦚';
    else if (id.includes('pigeon') || id.includes('stork') || id.includes('gull')) emoji = '🕊️';
    else emoji = '🦅';
  } else if (archetype === 'serpent') emoji = '🐍';
  else if (archetype === 'turtle') emoji = '🐢';
  else if (archetype === 'reptile') emoji = id.includes('crocodile') ? '🐊' : '🦎';
  else if (archetype === 'insect_air') {
    emoji = id.includes('butterfly') ? '🦋' : id.includes('wasp') ? '🐝' : '🪰';
  } else if (archetype === 'insect_land') {
    emoji = id.includes('scorpion') ? '🦂' : '🪲';
  } else {
    if (id === 'dairy_cow') emoji = '🐄';
    else if (id.includes('dog')) emoji = '🐕';
    else if (id.includes('cat')) emoji = '🐈';
    else if (id.includes('horse') || id.includes('donkey')) emoji = '🐎';
    else if (id.includes('sheep')) emoji = '🐑';
    else if (id.includes('goat')) emoji = '🐐';
    else if (id.includes('camel')) emoji = '🐪';
    else if (id.includes('pig')) emoji = '🐖';
    else if (id.includes('elephant') || id.includes('mammoth')) emoji = '🐘';
    else if (id.includes('bear')) emoji = '🐻';
    else if (id.includes('lion')) emoji = '🦁';
    else if (id.includes('tiger')) emoji = '🐯';
    else if (id.includes('fox')) emoji = '🦊';
    else if (id.includes('wolf') || id.includes('hound')) emoji = '🐺';
    else if (id.includes('stag')) emoji = '🦌';
    else if (id.includes('bison') || id.includes('yak')) emoji = '🦬';
    else if (id.includes('seal') || id.includes('walrus')) emoji = '🦭';
    else emoji = '🐆';
  }

  const traits: SpeciesVisualTraits = {
    archetype,
    emoji,
    worldScale,
    labelHeight:
      archetype === 'bird_air' || archetype === 'dragon_air'
        ? 1.45
        : archetype === 'whale' || archetype === 'shark'
          ? 1.35
          : id === 'maned_stag' || id === 'desert_camel' || id === 'arabian_horse'
            ? 1.65
            : 1.3,
    isGlowing,
    glowColor: species.secondaryColor,
    hasTrunkAndTusks: id === 'savanna_elephant' || id === 'frost_mammoth',
    hasHump: id === 'desert_camel',
    hasAntlers: id === 'maned_stag',
    hasHorns:
      id === 'dairy_cow' ||
      id === 'domestic_goat' ||
      id === 'snow_yak' ||
      id === 'wild_bison',
    hasMane: id === 'savanna_lion' || id === 'arabian_horse' || id === 'wild_bison' || id === 'snow_yak',
    isFluffy: id === 'wool_sheep',
    isPinniped: id === 'arctic_seal' || id === 'arctic_walrus',
    hasWalrusTusks: id === 'arctic_walrus',
    isLongNeck: id === 'arabian_horse' || id === 'desert_camel' || id === 'maned_stag' || id === 'village_donkey',
    isSpottedOrStriped:
      id === 'dairy_cow' ||
      id === 'bengal_tiger' ||
      id === 'snow_leopard' ||
      id === 'persian_cheetah',
    isBigEars: id.includes('fox') || id === 'village_donkey' || id === 'savanna_elephant' || id === 'frost_mammoth',
    isBear: id.includes('bear'),
    isPig: id === 'farm_pig',
    isCow: id === 'dairy_cow',
    isHammerhead: id === 'hammerhead_shark',
    isNarwhal: id === 'narwhal',
    isSwordfish: id === 'swordfish',
    isAnglerfish: id === 'deep_anglerfish',
    isPufferfish: id === 'pufferfish',
    isOrca: id === 'orca_whale',
    isDolphin: id.includes('dolphin'),
    isSpikyFish: id === 'lionfish' || id === 'coral_angelfish' || id === 'pufferfish',
    isBat: id === 'cave_bat',
    isOwl: id.includes('owl'),
    isPeacock: id === 'royal_peacock',
    isGriffin: id === 'griffin',
    isButterfly: id === 'monarch_butterfly',
    isDragonfly: id === 'radiant_dragonfly',
    isCobra: id === 'king_cobra',
    isScorpion: id.includes('scorpion'),
    isBeetle: id.includes('beetle'),
    isMantis: id.includes('mantis'),
    isCrocodile: id === 'river_crocodile',
  };

  TRAITS_CACHE.set(species.id, traits);
  return traits;
}

// =============================================================================
// 100-Species GLB Model Resolver, Cached Coat Materials & Articulated Pivots
// =============================================================================
interface WildlifeGLBProfile {
  kind: WildlifeGLBKind;
  url: string;
  rotationY: number;
  targetHorizontalSpan?: number;
  targetHeight?: number;
  alignBottomToZero: boolean;
  centerXZ: boolean;
  proportionScale: [number, number, number];
  hiddenNodeNames?: ReadonlyArray<string>;
  /** برای مارها و خزندگان درازکشیده که هرگز نباید به مدل گرگ/ماهی وصل شوند */
  useProceduralOnly?: boolean;
}

const HIDDEN_INSECT_GROUND: ReadonlyArray<string> = ['Ground_Plane'];
const HIDDEN_STAG_ANTLERS: ReadonlyArray<string> = ['Stag_Antlers'];
const HIDDEN_BIRD_CREST: ReadonlyArray<string> = [
  'Phoenix_Head_Crest',
  'Phoenix_Head_Crest.001',
  'Phoenix_Head_Crest.002',
];
const HIDDEN_TURTLE_MAGMA_FISSURES: ReadonlyArray<string> = [
  'Glowing_Magma_Fissure',
  'Glowing_Magma_Fissure.001',
  'Glowing_Magma_Fissure.002',
  'Glowing_Magma_Fissure.003',
  'Glowing_Magma_Fissure.004',
  'Glowing_Magma_Fissure.005',
  'Glowing_Magma_Fissure.006',
  'Glowing_Magma_Fissure.007',
  'Glowing_Magma_Fissure.008',
  'Glowing_Magma_Fissure.009',
  'Glowing_Magma_Fissure.010',
  'Glowing_Magma_Fissure.011',
];
const HIDDEN_TURTLE_MAGMA_AND_RIM: ReadonlyArray<string> = [
  ...HIDDEN_TURTLE_MAGMA_FISSURES,
  'Continuous_Bronze_Shell_Rim',
];

const WILDLIFE_GLB_PROFILE_CACHE = new Map<string, WildlifeGLBProfile>();

function resolveWildlifeModelProfile(
  species: WildlifeSpecies,
  traits: SpeciesVisualTraits,
): WildlifeGLBProfile {
  const cached = WILDLIFE_GLB_PROFILE_CACHE.get(species.id);
  if (cached) return cached;

  const id = species.id;
  let profile: WildlifeGLBProfile;

  // 1) Turtles, armored reptiles & crabs -> ALWAYS dedicated /models/animal_turtle.glb (NEVER wolf!)
  if (
    traits.archetype === 'turtle' ||
    traits.archetype === 'crab' ||
    species.bodyType === 'turtle' ||
    species.bodyType === 'crab' ||
    species.modelUrl === WILDLIFE_MODEL_URLS.turtle ||
    id.includes('turtle') ||
    id.includes('tortoise') ||
    id.includes('crab')
  ) {
    const isVolcanicArmored = id === 'basalt_tortoise' || species.biome === 'volcano';
    const isCrab = traits.archetype === 'crab' || species.bodyType === 'crab';
    const isSeaTurtle = id === 'sea_turtle';

    let proportionScale: [number, number, number] = [1.14, 1.04, 1.08];
    if (isCrab) {
      proportionScale = [1.38, 0.66, 0.9];
    } else if (isSeaTurtle) {
      proportionScale = [1.26, 0.78, 1.1];
    }

    profile = {
      kind: 'turtle',
      url: WILDLIFE_MODEL_URLS.turtle,
      rotationY: 0,
      targetHorizontalSpan: isCrab ? 1.18 : 1.32,
      alignBottomToZero: true,
      centerXZ: true,
      proportionScale,
      hiddenNodeNames: isVolcanicArmored
        ? undefined
        : isSeaTurtle
          ? HIDDEN_TURTLE_MAGMA_AND_RIM
          : HIDDEN_TURTLE_MAGMA_FISSURES,
    };
  } else if (species.bodyType === 'serpent' || traits.archetype === 'serpent') {
    // 2) Serpents (land & sea snakes / eels) -> ALWAYS elongated procedural slithering body (NEVER wolf!)
    profile = {
      kind: 'aquatic',
      url: WILDLIFE_MODEL_URLS.aquatic,
      rotationY: 0,
      alignBottomToZero: species.habitat === 'land',
      centerXZ: true,
      proportionScale: traits.isCobra ? [1.06, 1.08, 1.24] : [1.0, 0.96, 1.32],
      useProceduralOnly: true,
    };
  } else if (species.bodyType === 'reptile' && species.habitat !== 'air') {
    // 3) Elongated sprawling reptiles (Komodo monitor, magma salamander, river crocodile) ->
    //    ALWAYS elongated low-slung procedural reptile (NEVER wolf or fish!)
    profile = {
      kind: 'turtle',
      url: WILDLIFE_MODEL_URLS.turtle,
      rotationY: 0,
      alignBottomToZero: true,
      centerXZ: true,
      proportionScale: traits.isCrocodile
        ? [1.08, 0.92, 1.28]
        : id === 'magma_salamander'
          ? [1.02, 0.95, 1.18]
          : [1.06, 0.96, 1.22],
      useProceduralOnly: true,
    };
  } else if (species.bodyType === 'insect') {
    // 4) Giant insects & arthropods (scorpions, beetles, mantis, butterflies, dragonflies, wasps)
    let proportionScale: [number, number, number] = [1, 1, 1];
    if (traits.isScorpion) {
      proportionScale = [0.94, 0.72, 1.24];
    } else if (traits.isMantis) {
      proportionScale = [0.78, 1.18, 1.22];
    } else if (traits.isBeetle) {
      proportionScale = [1.06, 0.86, 1.06];
    } else if (species.habitat === 'air') {
      proportionScale = traits.isButterfly
        ? [1.28, 0.52, 0.96]
        : traits.isDragonfly
          ? [1.14, 0.48, 1.38]
          : [1.04, 0.68, 1.15];
    }

    profile = {
      kind: 'insect',
      url: WILDLIFE_MODEL_URLS.insect,
      rotationY: 0,
      targetHorizontalSpan: species.habitat === 'air' ? 0.95 : 1.05,
      alignBottomToZero: species.habitat !== 'air',
      centerXZ: true,
      proportionScale,
      hiddenNodeNames: HIDDEN_INSECT_GROUND,
    };
  } else if (species.habitat === 'water') {
    // 5) Aquatic swimmers (sharks, whales, dolphins, fish, rays, octopus, squid, jellyfish)
    let proportionScale: [number, number, number] = [1, 1, 1];
    if (traits.archetype === 'whale') {
      proportionScale = traits.isDolphin ? [0.92, 0.96, 1.12] : [1.16, 1.24, 1.34];
    } else if (traits.archetype === 'shark') {
      proportionScale = traits.isHammerhead ? [1.14, 1.02, 1.16] : [1.0, 1.0, 1.15];
    } else if (traits.archetype === 'ray') {
      proportionScale = [1.68, 0.42, 0.94];
    } else if (traits.isSwordfish) {
      proportionScale = [0.68, 0.65, 1.52];
    } else if (traits.isPufferfish || traits.isSpikyFish) {
      proportionScale = [1.18, 1.32, 0.84];
    } else if (traits.archetype === 'cephalopod' || traits.archetype === 'jellyfish') {
      proportionScale = [1.24, 1.16, 0.92];
    }

    profile = {
      kind: 'aquatic',
      url: WILDLIFE_MODEL_URLS.aquatic,
      rotationY: -Math.PI / 2,
      targetHorizontalSpan: 1.35,
      alignBottomToZero: false,
      centerXZ: true,
      proportionScale,
    };
  } else if (species.habitat === 'air' || species.bodyType === 'bird') {
    // 6) Birds & winged aerial creatures (eagles, phoenix, owls, vultures, penguin, drakes/wyverns)
    const isPenguin = traits.archetype === 'penguin';
    const keepCrest =
      id === 'phoenix' ||
      id === 'griffin' ||
      id === 'royal_peacock' ||
      id === 'horned_owl' ||
      traits.archetype === 'dragon_air';

    let proportionScale: [number, number, number] = [1, 1, 1];
    if (isPenguin) {
      proportionScale = [0.66, 1.24, 0.68];
    } else if (traits.archetype === 'dragon_air') {
      proportionScale = [1.32, 1.18, 1.24];
    } else if (id === 'phoenix' || traits.isGriffin) {
      proportionScale = [1.22, 1.1, 1.16];
    } else if (traits.isOwl) {
      proportionScale = [0.94, 1.22, 0.9];
    } else if (
      id.includes('vulture') ||
      id.includes('condor') ||
      id.includes('albatross') ||
      id === 'golden_eagle'
    ) {
      proportionScale = [1.26, 0.98, 1.04];
    } else if (traits.isPeacock) {
      proportionScale = [1.05, 1.05, 1.24];
    } else if (traits.isBat) {
      proportionScale = [1.15, 0.82, 0.88];
    }

    profile = {
      kind: 'bird',
      url: WILDLIFE_MODEL_URLS.bird,
      rotationY: 0,
      targetHorizontalSpan: isPenguin ? undefined : 1.45,
      targetHeight: isPenguin ? 0.95 : undefined,
      alignBottomToZero: isPenguin,
      centerXZ: true,
      proportionScale,
      hiddenNodeNames: keepCrest ? undefined : HIDDEN_BIRD_CREST,
    };
  } else if (
    species.bodyType === 'quadruped' &&
    (species.diet === 'herbivore' || id === 'farm_pig')
  ) {
    // 7) Herbivorous & horned quadrupeds (stag, cow, horse, sheep, goat, camel, donkey, yak, bison, elephant, mammoth, pig)
    const keepAntlers =
      traits.hasAntlers || traits.hasHorns || traits.hasTrunkAndTusks;

    let proportionScale: [number, number, number] = [1, 1, 1];
    if (traits.hasTrunkAndTusks) {
      proportionScale = [1.48, 1.18, 1.12];
    } else if (id === 'wild_bison' || id === 'snow_yak' || traits.isCow) {
      proportionScale = [1.26, 0.96, 1.04];
    } else if (id === 'arabian_horse' || traits.hasHump) {
      proportionScale = [0.98, 1.12, 1.1];
    } else if (traits.isFluffy || traits.isPig) {
      proportionScale = [1.26, 0.82, 0.92];
    } else if (id === 'domestic_goat' || id === 'village_donkey') {
      proportionScale = [0.96, 0.92, 0.96];
    } else if (id === 'maned_stag') {
      proportionScale = [1.0, 1.08, 1.05];
    }

    profile = {
      kind: 'herbivore',
      url: WILDLIFE_MODEL_URLS.herbivore,
      rotationY: 0,
      targetHorizontalSpan: 1.22,
      alignBottomToZero: true,
      centerXZ: true,
      proportionScale,
      hiddenNodeNames: keepAntlers ? undefined : HIDDEN_STAG_ANTLERS,
    };
  } else {
    // 8) True predatory mammals & pinnipeds ONLY (wolf, lion, tiger, fox, bear, leopard, cheetah, hound, cat, dog, seal, walrus)
    let proportionScale: [number, number, number] = [1, 1, 1];
    if (traits.isBear) {
      proportionScale = [1.38, 1.12, 1.05];
    } else if (id === 'savanna_lion' || id === 'bengal_tiger') {
      proportionScale = [1.14, 1.04, 1.1];
    } else if (id === 'persian_cheetah' || id === 'snow_leopard') {
      proportionScale = [0.88, 0.96, 1.18];
    } else if (id.includes('fox') || id === 'domestic_cat') {
      proportionScale = [0.88, 0.88, 1.08];
    } else if (traits.isPinniped) {
      proportionScale = [1.18, 0.62, 1.15];
    }

    profile = {
      kind: 'quadruped',
      url: WILDLIFE_MODEL_URLS.quadruped,
      rotationY: Math.PI / 2,
      targetHorizontalSpan: 1.15,
      alignBottomToZero: true,
      centerXZ: true,
      proportionScale,
    };
  }

  WILDLIFE_GLB_PROFILE_CACHE.set(species.id, profile);
  return profile;
}

// Shared per-species PBR material pool (reused across all herd members -> tiny GPU memory & draw overhead)
const SPECIES_GLB_MAT_CACHE = new Map<string, THREE.MeshStandardMaterial>();
const _tmpWhiteColor = new THREE.Color('#ffffff');
const _tmpDarkColor = new THREE.Color('#141210');
const _tmpIvoryColor = new THREE.Color('#f1e6d2');
const _tmpBeakGoldColor = new THREE.Color('#eab308');
const _tmpInnerEarPink = new THREE.Color('#d99b9b');
const _tmpEyeAmber = new THREE.Color('#fbbf24');
const _tmpBronzeColor = new THREE.Color('#b07d44');

function getSpeciesGLBMaterial(
  species: WildlifeSpecies,
  traits: SpeciesVisualTraits,
  kind: WildlifeGLBKind,
  origMatName: string,
  meshName: string,
): THREE.MeshStandardMaterial {
  const matLabel = `${origMatName || ''} ${meshName || ''}`.toLowerCase();

  let slot = 'primary';
  if (kind === 'turtle') {
    if (/pupil/.test(matLabel)) slot = 'dark_detail';
    else if (/eye/.test(matLabel)) slot = 'eye';
    else if (/magma|fissure/.test(matLabel)) slot = 'ember';
    else if (/bronze|rim/.test(matLabel)) slot = 'bronze_rim';
    else if (/skin|slate/.test(matLabel)) slot = 'secondary';
    else if (/carapace|hex/.test(matLabel)) slot = 'primary_dark';
    else if (/cyan|mineral/.test(matLabel)) slot = 'primary_accent';
    else slot = 'primary';
  } else if (kind === 'quadruped') {
    if (/eye|pupil/.test(matLabel)) slot = 'eye';
    else if (/nose|claw/.test(matLabel)) slot = 'dark_detail';
    else if (/inner/.test(matLabel)) slot = 'inner_ear';
    else if (/cream/.test(matLabel)) slot = 'secondary';
    else if (/highlight/.test(matLabel)) slot = 'primary_light';
    else if (/deep/.test(matLabel)) slot = 'primary_dark';
    else slot = 'primary';
  } else if (kind === 'herbivore') {
    if (/eye|pupil/.test(matLabel)) slot = 'eye';
    else if (/hoof/.test(matLabel)) slot = 'dark_detail';
    else if (/antler|bone/.test(matLabel)) slot = 'bone';
    else if (/cream/.test(matLabel)) slot = 'secondary';
    else if (/dark/.test(matLabel)) slot = 'primary_dark';
    else slot = 'primary';
  } else if (kind === 'bird') {
    if (/eye|pupil/.test(matLabel)) slot = 'eye';
    else if (/beak|talon/.test(matLabel)) slot = 'beak';
    else if (/ember|glow/.test(matLabel)) slot = 'ember';
    else if (/golden/.test(matLabel)) slot = 'secondary';
    else if (/wing tips/.test(matLabel)) slot = 'secondary_dark';
    else if (/flame/.test(matLabel)) slot = 'primary_accent';
    else slot = 'primary';
  } else if (kind === 'aquatic') {
    if (/eye/.test(matLabel)) slot = 'eye';
    else if (/gill/.test(matLabel)) slot = 'primary_dark';
    else if (/belly|silver/.test(matLabel)) slot = 'secondary';
    else if (/fin/.test(matLabel)) slot = 'primary_accent';
    else slot = 'primary';
  } else {
    if (/eye/.test(matLabel)) slot = 'eye';
    else if (/biolum|cyan/.test(matLabel)) slot = 'ember';
    else if (/mandible/.test(matLabel)) slot = 'secondary';
    else if (/joint/.test(matLabel)) slot = 'secondary_dark';
    else if (/armor|bronze/.test(matLabel)) slot = 'primary_accent';
    else slot = 'primary';
  }

  const cacheKey = `${species.id}|${kind}|${slot}`;
  const existing = SPECIES_GLB_MAT_CACHE.get(cacheKey);
  if (existing) return existing;

  const primaryCol = new THREE.Color(species.primaryColor);
  const secondaryCol = new THREE.Color(species.secondaryColor);
  const finalColor = primaryCol.clone();

  let roughness =
    kind === 'turtle'
      ? 0.42
      : kind === 'aquatic'
        ? 0.34
        : kind === 'insect'
          ? 0.32
          : kind === 'bird'
            ? 0.66
            : 0.84;
  let metalness =
    kind === 'turtle'
      ? 0.22
      : kind === 'aquatic'
        ? 0.14
        : kind === 'insect'
          ? 0.24
          : kind === 'bird'
            ? 0.08
            : 0.04;
  let emissiveColor: THREE.Color | null = null;
  let emissiveIntensity = 0;

  switch (slot) {
    case 'primary':
      finalColor.copy(primaryCol);
      break;
    case 'primary_light':
      finalColor.copy(primaryCol).lerp(_tmpWhiteColor, 0.14);
      roughness = Math.max(0.25, roughness - 0.04);
      break;
    case 'primary_dark':
      finalColor.copy(primaryCol).lerp(secondaryCol, 0.34).lerp(_tmpDarkColor, 0.16);
      roughness = Math.min(0.94, roughness + 0.04);
      if (traits.isGlowing) {
        emissiveColor = secondaryCol.clone();
        emissiveIntensity = 0.28;
      }
      break;
    case 'primary_accent':
      finalColor.copy(primaryCol).lerp(secondaryCol, 0.44);
      if (traits.isGlowing) {
        emissiveColor = secondaryCol.clone();
        emissiveIntensity = 0.55;
      }
      break;
    case 'secondary':
      finalColor.copy(secondaryCol);
      roughness = kind === 'aquatic' ? 0.36 : 0.72;
      if (traits.isGlowing) {
        emissiveColor = secondaryCol.clone();
        emissiveIntensity = 0.75;
      }
      break;
    case 'secondary_dark':
      finalColor.copy(secondaryCol).lerp(primaryCol, 0.28);
      if (traits.isGlowing) {
        emissiveColor = secondaryCol.clone();
        emissiveIntensity = 0.55;
      }
      break;
    case 'ember':
      finalColor.copy(secondaryCol);
      roughness = traits.isGlowing ? 0.24 : 0.56;
      metalness = traits.isGlowing ? 0.18 : 0.08;
      if (traits.isGlowing) {
        emissiveColor = secondaryCol.clone();
        emissiveIntensity = 1.45;
      } else if (kind === 'insect') {
        emissiveColor = secondaryCol.clone();
        emissiveIntensity = 0.2;
      }
      break;
    case 'bronze_rim':
      finalColor.copy(_tmpBronzeColor).lerp(secondaryCol, 0.26);
      roughness = 0.28;
      metalness = 0.72;
      break;
    case 'bone':
      finalColor.copy(_tmpIvoryColor).lerp(secondaryCol, 0.24);
      roughness = 0.48;
      metalness = 0.08;
      break;
    case 'beak':
      finalColor.copy(_tmpBeakGoldColor).lerp(secondaryCol, 0.24);
      roughness = 0.42;
      metalness = 0.12;
      break;
    case 'inner_ear':
      finalColor.copy(_tmpInnerEarPink).lerp(secondaryCol, 0.35);
      roughness = 0.78;
      metalness = 0.02;
      break;
    case 'dark_detail':
      finalColor.copy(_tmpDarkColor).lerp(primaryCol, 0.18);
      roughness = 0.38;
      metalness = 0.12;
      break;
    case 'eye':
      roughness = 0.1;
      metalness = 0.18;
      if (traits.isGlowing) {
        finalColor.copy(secondaryCol);
        emissiveColor = secondaryCol.clone();
        emissiveIntensity = 1.4;
      } else if (kind === 'quadruped' || traits.isOwl) {
        finalColor.copy(_tmpEyeAmber);
        emissiveColor = _tmpEyeAmber.clone();
        emissiveIntensity = 0.25;
      } else if (kind === 'insect') {
        finalColor.copy(secondaryCol);
        emissiveColor = secondaryCol.clone();
        emissiveIntensity = 0.45;
      } else {
        finalColor.set('#0f172a');
      }
      break;
    default:
      break;
  }

  const mat = new THREE.MeshStandardMaterial({
    color: finalColor,
    roughness,
    metalness,
    ...(emissiveColor ? { emissive: emissiveColor, emissiveIntensity } : {}),
  });

  SPECIES_GLB_MAT_CACHE.set(cacheKey, mat);
  return mat;
}

function applyWildlifeSpeciesMaterials(
  clonedScene: THREE.Object3D,
  species: WildlifeSpecies,
  traits: SpeciesVisualTraits,
  kind: WildlifeGLBKind,
): void {
  clonedScene.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    if (!mesh.material) return;
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map((m) =>
        getSpeciesGLBMaterial(species, traits, kind, m.name, mesh.name),
      );
    } else {
      mesh.material = getSpeciesGLBMaterial(species, traits, kind, mesh.material.name, mesh.name);
    }
  });
}

const _glbTmpCenter = new THREE.Vector3();

function getLocalMeshGeometryCenter(mesh: THREE.Mesh, out: THREE.Vector3): THREE.Vector3 {
  const geom = mesh.geometry;
  if (!geom.boundingBox) {
    geom.computeBoundingBox();
  }
  if (geom.boundingBox) {
    geom.boundingBox.getCenter(out);
    out.add(mesh.position);
  } else {
    out.copy(mesh.position);
  }
  return out;
}

function wrapWildlifeMeshesIntoPivot(
  parent: THREE.Object3D,
  meshes: THREE.Object3D[],
  pivotX: number,
  pivotY: number,
  pivotZ: number,
  name: string,
): THREE.Group | null {
  if (meshes.length === 0) return null;
  const pivot = new THREE.Group();
  pivot.name = name;
  pivot.position.set(pivotX, pivotY, pivotZ);
  parent.add(pivot);
  for (let i = 0; i < meshes.length; i += 1) {
    const child = meshes[i];
    if (!child.parent) continue;
    child.parent.remove(child);
    child.position.x -= pivotX;
    child.position.y -= pivotY;
    child.position.z -= pivotZ;
    pivot.add(child);
  }
  return pivot;
}

function setupWildlifeGLBPivots(
  clonedScene: THREE.Object3D,
  kind: WildlifeGLBKind,
): WildlifeGLBArticulatedRig {
  const existing = clonedScene.userData.__takvinWildlifeRig as
    | WildlifeGLBArticulatedRig
    | undefined;
  if (existing) return existing;

  const rig: WildlifeGLBArticulatedRig = {
    kind,
    head: null,
    tail: null,
    wings: null,
    legFL: null,
    legFR: null,
    legBL: null,
    legBR: null,
  };

  if (kind === 'quadruped') {
    const legFL: THREE.Object3D[] = [];
    const legFR: THREE.Object3D[] = [];
    const legBL: THREE.Object3D[] = [];
    const legBR: THREE.Object3D[] = [];
    const tailMeshes: THREE.Object3D[] = [];
    const headMeshes: THREE.Object3D[] = [];
    let parent: THREE.Object3D | null = null;

    clonedScene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      if (!parent && obj.parent) parent = obj.parent;
      const n = obj.name;
      if (n.startsWith('Front_')) {
        getLocalMeshGeometryCenter(mesh, _glbTmpCenter);
        if (_glbTmpCenter.z >= 0) legFR.push(obj);
        else legFL.push(obj);
      } else if (n.startsWith('Rear_')) {
        getLocalMeshGeometryCenter(mesh, _glbTmpCenter);
        if (_glbTmpCenter.z >= 0) legBR.push(obj);
        else legBL.push(obj);
      } else if (n.startsWith('Tail_')) {
        tailMeshes.push(obj);
      } else if (
        /^(Head_|Elongated_Snout|Lower_Jaw|Nose|Eye_|Cheek_|Ear_|Inner_Ear_|Pointed_Ear_|Facial_Fur_)/.test(
          n,
        )
      ) {
        headMeshes.push(obj);
      }
    });

    if (parent) {
      rig.legFL = wrapWildlifeMeshesIntoPivot(parent, legFL, -0.33, 0.85, -0.16, 'WL_Quad_FL');
      rig.legFR = wrapWildlifeMeshesIntoPivot(parent, legFR, -0.33, 0.85, 0.16, 'WL_Quad_FR');
      rig.legBL = wrapWildlifeMeshesIntoPivot(parent, legBL, 0.5, 0.88, -0.16, 'WL_Quad_BL');
      rig.legBR = wrapWildlifeMeshesIntoPivot(parent, legBR, 0.5, 0.88, 0.16, 'WL_Quad_BR');
      rig.tail = wrapWildlifeMeshesIntoPivot(parent, tailMeshes, 0.62, 1.02, 0, 'WL_Quad_Tail');
      rig.head = wrapWildlifeMeshesIntoPivot(parent, headMeshes, -0.6, 1.24, 0, 'WL_Quad_Head');
    }
  } else if (kind === 'herbivore') {
    const legFL: THREE.Object3D[] = [];
    const legFR: THREE.Object3D[] = [];
    const legBL: THREE.Object3D[] = [];
    const legBR: THREE.Object3D[] = [];
    const tailMeshes: THREE.Object3D[] = [];
    const headMeshes: THREE.Object3D[] = [];
    let parent: THREE.Object3D | null = null;

    clonedScene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      if (!parent && obj.parent) parent = obj.parent;
      const n = obj.name;
      if (/Stag_(Leg_|Knee|Fetlock|Hoof)/.test(n)) {
        getLocalMeshGeometryCenter(mesh, _glbTmpCenter);
        if (_glbTmpCenter.z >= 0) {
          if (_glbTmpCenter.x < 0) legFL.push(obj);
          else legFR.push(obj);
        } else {
          if (_glbTmpCenter.x < 0) legBL.push(obj);
          else legBR.push(obj);
        }
      } else if (n.startsWith('Stag_Tail')) {
        tailMeshes.push(obj);
      } else if (/^Stag_(Head|Antlers|Ear|Eye|Muzzle|Nose)/.test(n)) {
        headMeshes.push(obj);
      }
    });

    if (parent) {
      rig.legFL = wrapWildlifeMeshesIntoPivot(parent, legFL, -0.22, 0.96, 0.53, 'WL_Herb_FL');
      rig.legFR = wrapWildlifeMeshesIntoPivot(parent, legFR, 0.22, 0.96, 0.53, 'WL_Herb_FR');
      rig.legBL = wrapWildlifeMeshesIntoPivot(parent, legBL, -0.22, 0.96, -0.49, 'WL_Herb_BL');
      rig.legBR = wrapWildlifeMeshesIntoPivot(parent, legBR, 0.22, 0.96, -0.49, 'WL_Herb_BR');
      rig.tail = wrapWildlifeMeshesIntoPivot(parent, tailMeshes, 0, 1.12, -0.82, 'WL_Herb_Tail');
      rig.head = wrapWildlifeMeshesIntoPivot(parent, headMeshes, 0, 1.48, 0.92, 'WL_Herb_Head');
    }
  } else if (kind === 'bird') {
    const wingMeshes: THREE.Object3D[] = [];
    const tailMeshes: THREE.Object3D[] = [];
    const headMeshes: THREE.Object3D[] = [];
    let parent: THREE.Object3D | null = null;

    clonedScene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      if (!parent && obj.parent) parent = obj.parent;
      const n = obj.name;
      if (/Wing/.test(n)) {
        wingMeshes.push(obj);
      } else if (/Tail/.test(n)) {
        tailMeshes.push(obj);
      } else if (/^(Bird_Head|Eagle_|Phoenix_Head_Crest)/.test(n)) {
        headMeshes.push(obj);
      }
    });

    if (parent) {
      rig.wings = wrapWildlifeMeshesIntoPivot(parent, wingMeshes, 0, 0.04, 0, 'WL_Bird_Wings');
      rig.tail = wrapWildlifeMeshesIntoPivot(parent, tailMeshes, 0, 0, -0.35, 'WL_Bird_Tail');
      rig.head = wrapWildlifeMeshesIntoPivot(parent, headMeshes, 0, 0.1, 0.45, 'WL_Bird_Head');
    }
  } else if (kind === 'aquatic') {
    const tailMeshes: THREE.Object3D[] = [];
    const finMeshes: THREE.Object3D[] = [];
    let parent: THREE.Object3D | null = null;

    clonedScene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      if (!parent && obj.parent) parent = obj.parent;
      const n = obj.name;
      if (/Tail/.test(n)) {
        tailMeshes.push(obj);
      } else if (n === 'Aquatic_PectoralFin') {
        finMeshes.push(obj);
      }
    });

    if (parent) {
      rig.tail = wrapWildlifeMeshesIntoPivot(parent, tailMeshes, -0.72, 0, 0, 'WL_Aqua_Tail');
      rig.wings = wrapWildlifeMeshesIntoPivot(parent, finMeshes, 0, -0.15, 0, 'WL_Aqua_Fins');
    }
  } else if (kind === 'turtle') {
    // Capture the reptilian skin/flipper primitive sub-mesh for rhythmic paddling & crawl sway
    const limbMeshes: THREE.Object3D[] = [];
    let limbParent: THREE.Object3D | null = null;

    clonedScene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      const matName = Array.isArray(mesh.material)
        ? mesh.material.map((m) => m.name).join(' ')
        : mesh.material?.name || '';
      const combined = `${mesh.name} ${matName}`.toLowerCase();
      if (/skin|slate/.test(combined)) {
        if (!limbParent && obj.parent) limbParent = obj.parent;
        if (obj.parent === limbParent) {
          limbMeshes.push(obj);
        }
      }
    });

    if (limbParent && limbMeshes.length > 0) {
      rig.wings = wrapWildlifeMeshesIntoPivot(
        limbParent,
        limbMeshes,
        0,
        0.24,
        0.12,
        'WL_Turtle_Limbs',
      );
    }
  }

  clonedScene.userData.__takvinWildlifeRig = rig;
  return rig;
}

// =============================================================================
// Wildlife Creature Mesh (SafeGLTFModel + Species Scale/Colors + Procedural Fallback)
// =============================================================================
interface ProceduralCreatureMeshProps {
  agent: CreatureSimAgent;
  isSelected: boolean;
  isTamed: boolean;
  showInlineCard: boolean;
  builtFarmsCount: number;
  castShadow: boolean;
  registerRig: (id: string, rig: CreatureRigHandle | null) => void;
  onSelect: (id: string) => void;
  onRequestTame?: (agent: CreatureSimAgent) => void;
  onDismiss: () => void;
}

interface SelectedTelemetry {
  state: AnimalBehaviorState;
  ageYears: number;
  maxAgeYears: number;
  isJuvenile: boolean;
}

const ProceduralCreatureMesh: React.FC<ProceduralCreatureMeshProps> = memo(
  ({
    agent,
    isSelected,
    isTamed,
    showInlineCard,
    builtFarmsCount,
    castShadow,
    registerRig,
    onSelect,
    onRequestTame,
    onDismiss,
  }) => {
    const rootRef = useRef<THREE.Group | null>(null);
    const bodyRef = useRef<THREE.Group | null>(null);
    const glbRigRef = useRef<WildlifeGLBArticulatedRig | null>(null);
    const headRef = useRef<THREE.Group | null>(null);
    const tailRef = useRef<THREE.Group | null>(null);
    const leftWingRef = useRef<THREE.Group | null>(null);
    const rightWingRef = useRef<THREE.Group | null>(null);
    const legFLRef = useRef<THREE.Object3D | null>(null);
    const legFRRef = useRef<THREE.Object3D | null>(null);
    const legBLRef = useRef<THREE.Object3D | null>(null);
    const legBRRef = useRef<THREE.Object3D | null>(null);
    const seg0Ref = useRef<THREE.Object3D | null>(null);
    const seg1Ref = useRef<THREE.Object3D | null>(null);
    const seg2Ref = useRef<THREE.Object3D | null>(null);
    const seg3Ref = useRef<THREE.Object3D | null>(null);

    const [telemetry, setTelemetry] = useState<SelectedTelemetry>(() => ({
      state: agent.state,
      ageYears: Number((agent.age / 12).toFixed(1)),
      maxAgeYears: Math.max(1, Math.round(agent.maxAge / 12)),
      isJuvenile: agent.age < agent.maxAge * 0.2,
    }));

    const modelProfile = useMemo(
      () => resolveWildlifeModelProfile(agent.species, agent.traits),
      [agent.species, agent.traits],
    );

    const handleGLBSceneReady = useCallback(
      (clonedScene: THREE.Object3D) => {
        applyWildlifeSpeciesMaterials(clonedScene, agent.species, agent.traits, modelProfile.kind);
        glbRigRef.current = setupWildlifeGLBPivots(clonedScene, modelProfile.kind);
      },
      [agent.species, agent.traits, modelProfile.kind],
    );

    // Register articulated rig handle into centralized animation loop (zero per-creature useFrame)
    useEffect(() => {
      registerRig(agent.id, {
        get root() {
          return rootRef.current;
        },
        get body() {
          return bodyRef.current;
        },
        get glbRig() {
          return glbRigRef.current;
        },
        get head() {
          return headRef.current;
        },
        get tail() {
          return tailRef.current;
        },
        get leftWing() {
          return leftWingRef.current;
        },
        get rightWing() {
          return rightWingRef.current;
        },
        get legFL() {
          return legFLRef.current;
        },
        get legFR() {
          return legFRRef.current;
        },
        get legBL() {
          return legBLRef.current;
        },
        get legBR() {
          return legBRRef.current;
        },
        get seg0() {
          return seg0Ref.current;
        },
        get seg1() {
          return seg1Ref.current;
        },
        get seg2() {
          return seg2Ref.current;
        },
        get seg3() {
          return seg3Ref.current;
        },
      });
      return () => {
        glbRigRef.current = null;
        registerRig(agent.id, null);
      };
    }, [agent.id, registerRig]);

    useEffect(() => {
      if (!isSelected || !showInlineCard) return;
      const sync = () => {
        setTelemetry({
          state: agent.state,
          ageYears: Number((agent.age / 12).toFixed(1)),
          maxAgeYears: Math.max(1, Math.round(agent.maxAge / 12)),
          isJuvenile: agent.age < agent.maxAge * 0.2,
        });
      };
      sync();
      const timer = window.setInterval(sync, 450);
      return () => window.clearInterval(timer);
    }, [isSelected, showInlineCard, agent]);

    const handleClick = useCallback(
      (e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        agent.reactionStartSec = -999; // Signal centralized loop to trigger click hop/react
        playSpeciesSfx(agent.species);
        onSelect(agent.id);
      },
      [agent, onSelect],
    );

    const handlePointerOver = useCallback((e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      document.body.style.cursor = 'pointer';
    }, []);

    const handlePointerOut = useCallback(() => {
      document.body.style.cursor = 'auto';
    }, []);

    const { species, traits } = agent;
    const primaryMat = useMemo(
      () => getCachedMaterial(species.primaryColor, 0.78, 0.08),
      [species.primaryColor],
    );
    const secondaryMat = useMemo(
      () =>
        getCachedMaterial(
          species.secondaryColor,
          traits.isGlowing ? 0.35 : 0.68,
          traits.isGlowing ? 0.2 : 0.08,
          traits.isGlowing ? traits.glowColor : '',
          traits.isGlowing ? 1.15 : 0,
        ),
      [species.secondaryColor, traits.isGlowing, traits.glowColor],
    );

    const renderBody = () => {
      switch (traits.archetype) {
        // =====================================================================
        // 1) AERIAL BIRDS (Elongated fuselage + head/beak + tail + 2 flapping wings)
        // =====================================================================
        case 'bird_air': {
          const wingLen = traits.isGriffin ? 0.92 : species.scale > 0.8 ? 0.85 : 0.68;
          const wingChord = traits.isBat ? 0.62 : 0.42;
          return (
            <>
              <mesh
                geometry={GEO_SPHERE}
                material={primaryMat}
                position={[0, 0, 0]}
                scale={[0.3, 0.24, 0.78]}
                castShadow={castShadow}
              />
              {/* Breast / underbelly accent */}
              <mesh
                geometry={GEO_SPHERE}
                material={secondaryMat}
                position={[0, -0.05, 0.08]}
                scale={[0.24, 0.18, 0.52]}
              />
              {/* Head + beak (or bat ears / owl tufts) */}
              <group ref={headRef} position={[0, 0.08, 0.38]}>
                <mesh geometry={GEO_SPHERE} material={primaryMat} scale={[0.2, 0.19, 0.22]} />
                {!traits.isBat ? (
                  <mesh
                    geometry={GEO_CONE}
                    material={traits.isGlowing ? secondaryMat : MAT_BEAK_GOLD}
                    position={[0, -0.02, 0.16]}
                    rotation={[Math.PI / 2, 0, 0]}
                    scale={[0.08, 0.18, 0.08]}
                  />
                ) : (
                  <>
                    <mesh geometry={GEO_CONE} material={primaryMat} position={[-0.07, 0.12, 0]} scale={[0.06, 0.14, 0.06]} />
                    <mesh geometry={GEO_CONE} material={primaryMat} position={[0.07, 0.12, 0]} scale={[0.06, 0.14, 0.06]} />
                  </>
                )}
                {traits.isOwl && (
                  <>
                    <mesh geometry={GEO_CONE} material={secondaryMat} position={[-0.07, 0.12, 0.03]} scale={[0.05, 0.11, 0.05]} />
                    <mesh geometry={GEO_CONE} material={secondaryMat} position={[0.07, 0.12, 0.03]} scale={[0.05, 0.11, 0.05]} />
                  </>
                )}
              </group>
              {/* Tail feathers (extra wide for peacock / glowing plume for phoenix) */}
              <group ref={tailRef} position={[0, 0.02, -0.36]}>
                <mesh
                  geometry={GEO_TAIL_CONE}
                  material={secondaryMat}
                  scale={traits.isPeacock ? [0.72, 0.08, 0.78] : [0.3, 0.08, 0.48]}
                />
              </group>
              {/* Left articulated flapping wing */}
              <group ref={leftWingRef} position={[0.1, 0.05, 0.04]}>
                <mesh
                  geometry={GEO_WING_LEFT}
                  material={primaryMat}
                  scale={[wingLen, 0.85, wingChord]}
                  castShadow={castShadow}
                />
                <mesh
                  geometry={GEO_WING_LEFT}
                  material={secondaryMat}
                  position={[wingLen * 0.45, 0.01, -0.06]}
                  scale={[wingLen * 0.52, 0.65, wingChord * 0.72]}
                />
              </group>
              {/* Right articulated flapping wing */}
              <group ref={rightWingRef} position={[-0.1, 0.05, 0.04]}>
                <mesh
                  geometry={GEO_WING_RIGHT}
                  material={primaryMat}
                  scale={[wingLen, 0.85, wingChord]}
                  castShadow={castShadow}
                />
                <mesh
                  geometry={GEO_WING_RIGHT}
                  material={secondaryMat}
                  position={[-wingLen * 0.45, 0.01, -0.06]}
                  scale={[wingLen * 0.52, 0.65, wingChord * 0.72]}
                />
              </group>
            </>
          );
        }

        // =====================================================================
        // 2) FLIGHTLESS LAND BIRD (Emperor Penguin — upright waddling posture)
        // =====================================================================
        case 'penguin': {
          return (
            <>
              <mesh
                geometry={GEO_CYL}
                material={primaryMat}
                position={[0, 0.42, 0]}
                scale={[0.32, 0.58, 0.28]}
                castShadow={castShadow}
              />
              <mesh
                geometry={GEO_SPHERE}
                material={secondaryMat}
                position={[0, 0.4, 0.09]}
                scale={[0.25, 0.46, 0.2]}
              />
              <group ref={headRef} position={[0, 0.74, 0.02]}>
                <mesh geometry={GEO_SPHERE} material={primaryMat} scale={[0.24, 0.23, 0.24]} />
                <mesh
                  geometry={GEO_CONE}
                  material={MAT_BEAK_GOLD}
                  position={[0, -0.02, 0.16]}
                  rotation={[Math.PI / 2, 0, 0]}
                  scale={[0.07, 0.16, 0.07]}
                />
              </group>
              <group ref={leftWingRef} position={[0.17, 0.52, 0]}>
                <mesh geometry={GEO_BOX} material={primaryMat} position={[0.05, -0.14, 0]} scale={[0.06, 0.32, 0.14]} />
              </group>
              <group ref={rightWingRef} position={[-0.17, 0.52, 0]}>
                <mesh geometry={GEO_BOX} material={primaryMat} position={[-0.05, -0.14, 0]} scale={[0.06, 0.32, 0.14]} />
              </group>
              <mesh ref={legFLRef as React.RefObject<THREE.Mesh>} geometry={GEO_BOX} material={MAT_BEAK_GOLD} position={[-0.09, 0.06, 0.04]} scale={[0.09, 0.08, 0.16]} />
              <mesh ref={legFRRef as React.RefObject<THREE.Mesh>} geometry={GEO_BOX} material={MAT_BEAK_GOLD} position={[0.09, 0.06, 0.04]} scale={[0.09, 0.08, 0.16]} />
            </>
          );
        }

        // =====================================================================
        // 3) FLYING DRAGONS & WYVERNS (Horned draconic torso + big flapping wings + tail)
        // =====================================================================
        case 'dragon_air': {
          return (
            <>
              <mesh
                geometry={GEO_BOX}
                material={primaryMat}
                position={[0, 0, 0]}
                scale={[0.34, 0.28, 0.82]}
                castShadow={castShadow}
              />
              {/* Glowing dorsal spine ridge */}
              <mesh geometry={GEO_CONE} material={secondaryMat} position={[0, 0.2, 0.06]} scale={[0.12, 0.22, 0.36]} />
              {/* Long neck & horned dragon head */}
              <mesh geometry={GEO_CYL} material={primaryMat} position={[0, 0.12, 0.44]} rotation={[0.55, 0, 0]} scale={[0.16, 0.34, 0.16]} />
              <group ref={headRef} position={[0, 0.24, 0.58]}>
                <mesh geometry={GEO_BOX} material={primaryMat} position={[0, 0, 0.1]} scale={[0.22, 0.18, 0.32]} />
                <mesh geometry={GEO_CONE} material={secondaryMat} position={[-0.09, 0.14, -0.02]} rotation={[-0.35, 0, 0.2]} scale={[0.06, 0.2, 0.06]} />
                <mesh geometry={GEO_CONE} material={secondaryMat} position={[0.09, 0.14, -0.02]} rotation={[-0.35, 0, -0.2]} scale={[0.06, 0.2, 0.06]} />
              </group>
              {/* Long barbed dragon tail */}
              <group ref={tailRef} position={[0, 0.02, -0.4]}>
                <mesh geometry={GEO_TAIL_CONE} material={primaryMat} scale={[0.26, 0.2, 0.92]} />
                <mesh geometry={GEO_CONE} material={secondaryMat} position={[0, 0.04, -0.82]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.14, 0.22, 0.14]} />
              </group>
              {/* Huge sweeping dragon wings */}
              <group ref={leftWingRef} position={[0.15, 0.1, 0.08]}>
                <mesh geometry={GEO_WING_LEFT} material={primaryMat} scale={[1.08, 0.95, 0.72]} castShadow={castShadow} />
                <mesh geometry={GEO_WING_LEFT} material={secondaryMat} position={[0.35, -0.01, -0.1]} scale={[0.68, 0.65, 0.54]} />
              </group>
              <group ref={rightWingRef} position={[-0.15, 0.1, 0.08]}>
                <mesh geometry={GEO_WING_RIGHT} material={primaryMat} scale={[1.08, 0.95, 0.72]} castShadow={castShadow} />
                <mesh geometry={GEO_WING_RIGHT} material={secondaryMat} position={[-0.35, -0.01, -0.1]} scale={[0.68, 0.65, 0.54]} />
              </group>
            </>
          );
        }

        // =====================================================================
        // 4) FLYING INSECTS (Butterfly, Dragonfly, Wasps — slender body + fast wings)
        // =====================================================================
        case 'insect_air': {
          const wingLen = traits.isButterfly ? 0.78 : traits.isDragonfly ? 0.72 : 0.52;
          const wingChord = traits.isButterfly ? 0.85 : 0.28;
          return (
            <>
              <mesh geometry={GEO_SPHERE} material={primaryMat} position={[0, 0, 0.1]} scale={[0.16, 0.15, 0.28]} />
              <mesh
                geometry={GEO_CYL}
                material={secondaryMat}
                position={[0, -0.02, -0.22]}
                rotation={[Math.PI / 2, 0, 0]}
                scale={[0.1, traits.isDragonfly ? 0.68 : 0.36, 0.1]}
              />
              <group ref={headRef} position={[0, 0.03, 0.26]}>
                <mesh geometry={GEO_SPHERE} material={secondaryMat} scale={[0.14, 0.13, 0.14]} />
              </group>
              <group ref={leftWingRef} position={[0.07, 0.06, 0.08]}>
                <mesh
                  geometry={GEO_WING_LEFT}
                  material={traits.isButterfly ? primaryMat : secondaryMat}
                  scale={[wingLen, 0.55, wingChord]}
                />
              </group>
              <group ref={rightWingRef} position={[-0.07, 0.06, 0.08]}>
                <mesh
                  geometry={GEO_WING_RIGHT}
                  material={traits.isButterfly ? primaryMat : secondaryMat}
                  scale={[wingLen, 0.55, wingChord]}
                />
              </group>
            </>
          );
        }

        // =====================================================================
        // 5) FISH (Fusiform spindle body + dorsal fin + pectoral fins + swishing tail)
        // =====================================================================
        case 'fish': {
          const bodyW = traits.isPufferfish ? 0.52 : 0.26;
          const bodyH = traits.isPufferfish ? 0.5 : traits.isSpikyFish ? 0.42 : 0.32;
          const bodyL = traits.isPufferfish ? 0.62 : 0.92;
          return (
            <>
              {/* Fusiform spindle torso */}
              <mesh
                geometry={GEO_SPHERE}
                material={primaryMat}
                scale={[bodyW, bodyH, bodyL]}
                castShadow={castShadow}
              />
              {/* Accent band / stripe / belly */}
              <mesh
                geometry={GEO_SPHERE}
                material={secondaryMat}
                position={[0, traits.isPufferfish ? 0 : -0.04, 0.04]}
                scale={[bodyW * 1.04, bodyH * 0.72, bodyL * 0.38]}
              />
              {/* Dorsal fin */}
              <mesh
                geometry={GEO_CONE}
                material={secondaryMat}
                position={[0, bodyH * 0.58, -0.04]}
                rotation={[-0.35, 0, 0]}
                scale={[0.07, traits.isSpikyFish ? 0.36 : 0.24, 0.34]}
              />
              {/* Pectoral side fins */}
              <mesh geometry={GEO_BOX} material={secondaryMat} position={[bodyW * 0.52, -0.04, 0.08]} rotation={[0, 0.3, -0.35]} scale={[0.24, 0.04, 0.16]} />
              <mesh geometry={GEO_BOX} material={secondaryMat} position={[-bodyW * 0.52, -0.04, 0.08]} rotation={[0, -0.3, 0.35]} scale={[0.24, 0.04, 0.16]} />
              {/* Eyes */}
              <mesh geometry={GEO_SPHERE} material={MAT_EYE_DARK} position={[bodyW * 0.44, 0.05, bodyL * 0.28]} scale={0.07} />
              <mesh geometry={GEO_SPHERE} material={MAT_EYE_DARK} position={[-bodyW * 0.44, 0.05, bodyL * 0.28]} scale={0.07} />
              {/* Swordfish spear bill */}
              {traits.isSwordfish && (
                <mesh
                  geometry={GEO_CONE}
                  material={secondaryMat}
                  position={[0, 0.02, 0.72]}
                  rotation={[Math.PI / 2, 0, 0]}
                  scale={[0.06, 0.62, 0.06]}
                />
              )}
              {/* Anglerfish glowing lure */}
              {traits.isAnglerfish && (
                <mesh
                  geometry={GEO_SPHERE}
                  material={secondaryMat}
                  position={[0, 0.28, 0.46]}
                  scale={0.14}
                />
              )}
              {/* Articulated swishing tail fin */}
              <group ref={tailRef} position={[0, 0, -bodyL * 0.45]}>
                <mesh geometry={GEO_TAIL_CONE} material={secondaryMat} scale={[0.14, 0.46, 0.44]} />
              </group>
            </>
          );
        }

        // =====================================================================
        // 6) RAYS (Manta Ray & Electric Stingray — flat diamond body + undulating wings)
        // =====================================================================
        case 'ray': {
          return (
            <>
              <mesh geometry={GEO_SPHERE} material={primaryMat} scale={[0.55, 0.12, 0.72]} />
              <mesh geometry={GEO_SPHERE} material={secondaryMat} position={[0, -0.04, 0]} scale={[0.42, 0.08, 0.55]} />
              <group ref={leftWingRef} position={[0.18, 0, 0.04]}>
                <mesh geometry={GEO_WING_LEFT} material={primaryMat} scale={[0.78, 0.75, 0.92]} />
              </group>
              <group ref={rightWingRef} position={[-0.18, 0, 0.04]}>
                <mesh geometry={GEO_WING_RIGHT} material={primaryMat} scale={[0.78, 0.75, 0.92]} />
              </group>
              <group ref={tailRef} position={[0, 0, -0.34]}>
                <mesh geometry={GEO_TAIL_CONE} material={secondaryMat} scale={[0.07, 0.07, 0.85]} />
              </group>
            </>
          );
        }

        // =====================================================================
        // 7) CEPHALOPODS & JELLYFISH (Bulbous mantle/bell + trailing undulating tentacles)
        // =====================================================================
        case 'cephalopod':
        case 'jellyfish': {
          const isJelly = traits.archetype === 'jellyfish';
          return (
            <>
              <mesh
                geometry={GEO_SPHERE}
                material={primaryMat}
                position={[0, isJelly ? 0.18 : 0.06, isJelly ? 0 : 0.2]}
                scale={isJelly ? [0.56, 0.36, 0.56] : [0.38, 0.34, 0.56]}
              />
              <mesh
                geometry={GEO_SPHERE}
                material={secondaryMat}
                position={[0, isJelly ? 0.14 : 0.04, isJelly ? 0 : 0.16]}
                scale={isJelly ? [0.34, 0.22, 0.34] : [0.26, 0.24, 0.42]}
              />
              {/* 4 articulated undulating tentacles */}
              <mesh
                ref={seg0Ref as React.RefObject<THREE.Mesh>}
                geometry={GEO_CYL}
                material={secondaryMat}
                position={[-0.14, isJelly ? -0.18 : 0, isJelly ? 0.08 : -0.32]}
                rotation={[isJelly ? 0 : Math.PI / 2, 0, 0]}
                scale={[0.07, 0.58, 0.07]}
              />
              <mesh
                ref={seg1Ref as React.RefObject<THREE.Mesh>}
                geometry={GEO_CYL}
                material={secondaryMat}
                position={[0.14, isJelly ? -0.18 : 0, isJelly ? 0.08 : -0.32]}
                rotation={[isJelly ? 0 : Math.PI / 2, 0, 0]}
                scale={[0.07, 0.58, 0.07]}
              />
              <mesh
                ref={seg2Ref as React.RefObject<THREE.Mesh>}
                geometry={GEO_CYL}
                material={primaryMat}
                position={[-0.08, isJelly ? -0.22 : -0.08, isJelly ? -0.1 : -0.36]}
                rotation={[isJelly ? 0 : Math.PI / 2, 0, 0]}
                scale={[0.065, 0.62, 0.065]}
              />
              <mesh
                ref={seg3Ref as React.RefObject<THREE.Mesh>}
                geometry={GEO_CYL}
                material={primaryMat}
                position={[0.08, isJelly ? -0.22 : 0.08, isJelly ? -0.1 : -0.36]}
                rotation={[isJelly ? 0 : Math.PI / 2, 0, 0]}
                scale={[0.065, 0.62, 0.065]}
              />
            </>
          );
        }

        // =====================================================================
        // 8) SHARKS (Predatory torpedo + tall dorsal fin + hammerhead option + tail)
        // =====================================================================
        case 'shark': {
          return (
            <>
              {/* Sleek spindle body */}
              <mesh
                geometry={GEO_SPHERE}
                material={primaryMat}
                scale={[0.36, 0.34, 1.28]}
                castShadow={castShadow}
              />
              {/* Pale shark belly */}
              <mesh
                geometry={GEO_SPHERE}
                material={secondaryMat}
                position={[0, -0.07, 0.04]}
                scale={[0.3, 0.22, 1.05]}
              />
              {/* Iconic tall curved dorsal fin */}
              <mesh
                geometry={GEO_CONE}
                material={primaryMat}
                position={[0, 0.3, -0.02]}
                rotation={[-0.38, 0, 0]}
                scale={[0.08, 0.42, 0.34]}
              />
              {/* Swept pectoral fins */}
              <mesh geometry={GEO_BOX} material={primaryMat} position={[0.28, -0.08, 0.16]} rotation={[0, -0.35, -0.28]} scale={[0.42, 0.05, 0.22]} />
              <mesh geometry={GEO_BOX} material={primaryMat} position={[-0.28, -0.08, 0.16]} rotation={[0, 0.35, 0.28]} scale={[0.42, 0.05, 0.22]} />
              {/* Hammerhead T-bar head OR pointed shark snout */}
              {traits.isHammerhead ? (
                <mesh geometry={GEO_BOX} material={primaryMat} position={[0, 0.02, 0.62]} scale={[0.56, 0.11, 0.16]} />
              ) : (
                <mesh
                  geometry={GEO_CONE}
                  material={primaryMat}
                  position={[0, 0.01, 0.68]}
                  rotation={[Math.PI / 2, 0, 0]}
                  scale={[0.24, 0.34, 0.2]}
                />
              )}
              {/* Articulated asymmetric crescent tail fin */}
              <group ref={tailRef} position={[0, 0, -0.6]}>
                <mesh geometry={GEO_TAIL_CONE} material={primaryMat} scale={[0.12, 0.62, 0.56]} />
              </group>
            </>
          );
        }

        // =====================================================================
        // 9) WHALES & DOLPHINS (Massive spindle + dorsal fin + pectoral flippers + fluke)
        // =====================================================================
        case 'whale': {
          const isSleek = traits.isDolphin || traits.isNarwhal;
          return (
            <>
              <mesh
                geometry={GEO_SPHERE}
                material={primaryMat}
                scale={isSleek ? [0.36, 0.36, 1.25] : [0.52, 0.46, 1.48]}
                castShadow={castShadow}
              />
              <mesh
                geometry={GEO_SPHERE}
                material={secondaryMat}
                position={[0, -0.1, 0.06]}
                scale={isSleek ? [0.28, 0.22, 0.96] : [0.44, 0.28, 1.18]}
              />
              {/* Dorsal fin (extra tall on orca / glowing spines on abyssal leviathan) */}
              <mesh
                geometry={GEO_CONE}
                material={traits.isGlowing ? secondaryMat : primaryMat}
                position={[0, isSleek ? 0.26 : 0.34, -0.06]}
                rotation={[-0.32, 0, 0]}
                scale={[0.09, traits.isOrca ? 0.54 : 0.32, 0.32]}
              />
              {/* Pectoral flippers */}
              <mesh geometry={GEO_BOX} material={primaryMat} position={[0.36, -0.1, 0.18]} rotation={[0, -0.35, -0.35]} scale={[0.46, 0.06, 0.24]} />
              <mesh geometry={GEO_BOX} material={primaryMat} position={[-0.36, -0.1, 0.18]} rotation={[0, 0.35, 0.35]} scale={[0.46, 0.06, 0.24]} />
              {/* Narwhal horn tusk OR dolphin rostrum */}
              {traits.isNarwhal && (
                <mesh
                  geometry={GEO_CONE}
                  material={MAT_IVORY}
                  position={[0, 0.04, 0.95]}
                  rotation={[Math.PI / 2, 0, 0]}
                  scale={[0.06, 0.78, 0.06]}
                />
              )}
              {traits.isDolphin && (
                <mesh
                  geometry={GEO_CONE}
                  material={primaryMat}
                  position={[0, -0.02, 0.72]}
                  rotation={[Math.PI / 2, 0, 0]}
                  scale={[0.14, 0.3, 0.12]}
                />
              )}
              {/* Horizontal cetacean tail fluke */}
              <group ref={tailRef} position={[0, 0, isSleek ? -0.6 : -0.72]}>
                <mesh geometry={GEO_WHALE_FLUKE} material={primaryMat} scale={[0.8, 1, 0.9]} />
              </group>
            </>
          );
        }

        // =====================================================================
        // 10) SERPENTS (Land & Sea Snakes — long low-slung sinusoidal slithering body, NEVER wolf!)
        // =====================================================================
        case 'serpent': {
          return (
            <>
              {/* Wedge-shaped viper/python head + glowing/dark eyes + optional flared cobra hood */}
              <group ref={headRef} position={[0, 0.11, 0.56]}>
                <mesh
                  geometry={GEO_SPHERE}
                  material={primaryMat}
                  position={[0, 0, 0.04]}
                  scale={[0.2, 0.11, 0.28]}
                  castShadow={castShadow}
                />
                <mesh
                  geometry={GEO_CONE}
                  material={primaryMat}
                  position={[0, -0.01, 0.2]}
                  rotation={[Math.PI / 2, 0, 0]}
                  scale={[0.13, 0.16, 0.09]}
                />
                <mesh geometry={GEO_SPHERE} material={MAT_EYE_DARK} position={[0.075, 0.035, 0.08]} scale={0.042} />
                <mesh geometry={GEO_SPHERE} material={MAT_EYE_DARK} position={[-0.075, 0.035, 0.08]} scale={0.042} />
                {traits.isCobra && (
                  <mesh
                    geometry={GEO_SPHERE}
                    material={secondaryMat}
                    position={[0, 0.03, -0.1]}
                    scale={[0.42, 0.24, 0.09]}
                  />
                )}
              </group>
              {/* 4 overlapping tapered sinusoidal body segments + slender whip tail */}
              <group ref={seg0Ref as React.RefObject<THREE.Group>} position={[0, 0.095, 0.28]}>
                <mesh geometry={GEO_SPHERE} material={primaryMat} scale={[0.18, 0.12, 0.38]} castShadow={castShadow} />
                <mesh geometry={GEO_SPHERE} material={secondaryMat} position={[0, 0.035, 0]} scale={[0.13, 0.07, 0.18]} />
              </group>
              <group ref={seg1Ref as React.RefObject<THREE.Group>} position={[0, 0.09, -0.04]}>
                <mesh geometry={GEO_SPHERE} material={secondaryMat} scale={[0.17, 0.115, 0.4]} castShadow={castShadow} />
                <mesh geometry={GEO_SPHERE} material={primaryMat} position={[0, 0.03, 0]} scale={[0.12, 0.07, 0.2]} />
              </group>
              <group ref={seg2Ref as React.RefObject<THREE.Group>} position={[0, 0.082, -0.36]}>
                <mesh geometry={GEO_SPHERE} material={primaryMat} scale={[0.14, 0.1, 0.38]} castShadow={castShadow} />
              </group>
              <group ref={seg3Ref as React.RefObject<THREE.Group>} position={[0, 0.072, -0.62]}>
                <mesh geometry={GEO_TAIL_CONE} material={secondaryMat} scale={[0.15, 0.11, 0.54]} />
              </group>
            </>
          );
        }

        // =====================================================================
        // 11) TURTLES & TORTOISES (Procedural Fallback: Domed Shell + Rim + 4 Flippers + Head)
        //     Ensures turtles NEVER render like a wolf while animal_turtle.glb loads!
        // =====================================================================
        case 'turtle': {
          const isSea = species.id === 'sea_turtle';
          const shellMat = getCachedMaterial(species.primaryColor, 0.52, 0.16);
          const rimMat = getCachedMaterial(
            traits.isGlowing ? '#9a6b3a' : species.secondaryColor,
            0.34,
            traits.isGlowing ? 0.58 : 0.14,
          );
          const skinMat = getCachedMaterial(
            isSea ? species.secondaryColor : '#4b5563',
            0.76,
            0.05,
          );
          const frontFlipperScale: [number, number, number] = isSea
            ? [1.18, 0.85, 1.05]
            : [0.92, 1.25, 0.96];
          const backFlipperScale: [number, number, number] = isSea
            ? [0.78, 0.78, 0.88]
            : [0.76, 1.18, 0.84];

          return (
            <>
              {/* Flat plastron belly underplate grounded cleanly near bottom */}
              <mesh
                geometry={GEO_CYL}
                material={skinMat}
                position={[0, 0.11, 0]}
                scale={[0.62, 0.08, 0.76]}
              />
              {/* Domed armored carapace (لاک گنبدی) */}
              <mesh
                geometry={GEO_TURTLE_DOME}
                material={shellMat}
                position={[0, 0.13, 0]}
                scale={[0.76, isSea ? 0.44 : 0.62, 0.9]}
                castShadow={castShadow}
              />
              {/* Armored shell rim collar */}
              <mesh
                geometry={GEO_SHELL_RIM}
                material={rimMat}
                position={[0, 0.14, 0]}
                scale={[0.78, 0.75, 0.92]}
              />
              {/* Dorsal carapace hexagonal crest scutes / glowing volcanic magma fissures */}
              <mesh
                geometry={GEO_SPHERE}
                material={secondaryMat}
                position={[0, isSea ? 0.34 : 0.41, 0.12]}
                scale={[0.26, 0.1, 0.24]}
              />
              <mesh
                geometry={GEO_SPHERE}
                material={secondaryMat}
                position={[0, isSea ? 0.35 : 0.43, -0.1]}
                scale={[0.28, 0.1, 0.26]}
              />
              {traits.isGlowing && (
                <>
                  <mesh
                    geometry={GEO_BOX}
                    material={secondaryMat}
                    position={[-0.18, 0.31, 0.02]}
                    rotation={[0.15, 0.3, 0.48]}
                    scale={[0.04, 0.03, 0.44]}
                  />
                  <mesh
                    geometry={GEO_BOX}
                    material={secondaryMat}
                    position={[0.18, 0.31, 0.02]}
                    rotation={[0.15, -0.3, -0.48]}
                    scale={[0.04, 0.03, 0.44]}
                  />
                </>
              )}
              {/* Sculpted Reptilian Neck + Head + Eyes (سر لاک‌پشت) */}
              <group ref={headRef} position={[0, 0.19, 0.44]}>
                <mesh
                  geometry={GEO_CYL}
                  material={skinMat}
                  position={[0, -0.01, -0.02]}
                  rotation={[Math.PI / 2 - 0.15, 0, 0]}
                  scale={[0.13, 0.22, 0.13]}
                />
                <mesh
                  geometry={GEO_SPHERE}
                  material={skinMat}
                  position={[0, 0.02, 0.12]}
                  scale={[0.21, 0.17, 0.25]}
                  castShadow={castShadow}
                />
                <mesh
                  geometry={GEO_SPHERE}
                  material={traits.isGlowing ? secondaryMat : MAT_EYE_DARK}
                  position={[-0.085, 0.055, 0.19]}
                  scale={0.046}
                />
                <mesh
                  geometry={GEO_SPHERE}
                  material={traits.isGlowing ? secondaryMat : MAT_EYE_DARK}
                  position={[0.085, 0.055, 0.19]}
                  scale={0.046}
                />
              </group>
              {/* Short tapered turtle tail */}
              <group ref={tailRef} position={[0, 0.13, -0.44]}>
                <mesh geometry={GEO_TAIL_CONE} material={skinMat} scale={[0.11, 0.09, 0.2]} />
              </group>
              {/* 4 Articulated Swimming Flippers / Crawling Limbs (۴ باله متحرک) */}
              <group ref={legFLRef as React.RefObject<THREE.Group>} position={[-0.34, 0.13, 0.22]}>
                <mesh
                  geometry={GEO_FLIPPER_LEFT}
                  material={skinMat}
                  rotation={[0, -0.24, 0.14]}
                  scale={frontFlipperScale}
                  castShadow={castShadow}
                />
              </group>
              <group ref={legFRRef as React.RefObject<THREE.Group>} position={[0.34, 0.13, 0.22]}>
                <mesh
                  geometry={GEO_FLIPPER_RIGHT}
                  material={skinMat}
                  rotation={[0, 0.24, -0.14]}
                  scale={frontFlipperScale}
                  castShadow={castShadow}
                />
              </group>
              <group ref={legBLRef as React.RefObject<THREE.Group>} position={[-0.28, 0.12, -0.25]}>
                <mesh
                  geometry={GEO_FLIPPER_LEFT}
                  material={skinMat}
                  rotation={[0, 0.42, 0.12]}
                  scale={backFlipperScale}
                  castShadow={castShadow}
                />
              </group>
              <group ref={legBRRef as React.RefObject<THREE.Group>} position={[0.28, 0.12, -0.25]}>
                <mesh
                  geometry={GEO_FLIPPER_RIGHT}
                  material={skinMat}
                  rotation={[0, -0.42, -0.12]}
                  scale={backFlipperScale}
                  castShadow={castShadow}
                />
              </group>
            </>
          );
        }

        // =====================================================================
        // 12) ELONGATED SPRAWLING REPTILES (Komodo, Magma Salamander, River Crocodile)
        //     Low-slung stretched silhouette + osteoderm ridge + long tail + 4 splayed legs
        // =====================================================================
        case 'reptile': {
          const isCroc = traits.isCrocodile;
          const torsoLen = isCroc ? 1.06 : 0.88;
          const tailLen = isCroc ? 1.04 : 0.88;
          const snoutLen = isCroc ? 0.5 : 0.3;
          return (
            <>
              {/* Low, stretched horizontal scaly torso */}
              <mesh
                geometry={GEO_BOX}
                material={primaryMat}
                position={[0, 0.15, 0]}
                scale={[0.32, 0.16, torsoLen]}
                castShadow={castShadow}
              />
              {/* Lighter ventral belly plate */}
              <mesh
                geometry={GEO_BOX}
                material={secondaryMat}
                position={[0, 0.08, 0]}
                scale={[0.26, 0.06, torsoLen * 0.84]}
              />
              {/* Dorsal osteoderm scute ridge (glows on magma_salamander) */}
              <mesh
                geometry={GEO_BOX}
                material={secondaryMat}
                position={[0, 0.245, 0.18]}
                scale={[0.11, 0.055, 0.22]}
              />
              <mesh
                geometry={GEO_BOX}
                material={secondaryMat}
                position={[0, 0.245, -0.06]}
                scale={[0.11, 0.055, 0.22]}
              />
              <mesh
                geometry={GEO_BOX}
                material={secondaryMat}
                position={[0, 0.235, -0.28]}
                scale={[0.09, 0.05, 0.18]}
              />
              {/* Low elongated reptilian head & jaws */}
              <group ref={headRef} position={[0, 0.16, torsoLen * 0.5]}>
                <mesh
                  geometry={GEO_BOX}
                  material={primaryMat}
                  position={[0, 0, snoutLen * 0.48]}
                  scale={[isCroc ? 0.21 : 0.23, 0.12, snoutLen]}
                  castShadow={castShadow}
                />
                <mesh
                  geometry={GEO_BOX}
                  material={secondaryMat}
                  position={[0, -0.045, snoutLen * 0.44]}
                  scale={[isCroc ? 0.18 : 0.19, 0.045, snoutLen * 0.88]}
                />
                <mesh
                  geometry={GEO_SPHERE}
                  material={traits.isGlowing ? secondaryMat : MAT_EYE_DARK}
                  position={[0.095, 0.055, 0.09]}
                  scale={0.046}
                />
                <mesh
                  geometry={GEO_SPHERE}
                  material={traits.isGlowing ? secondaryMat : MAT_EYE_DARK}
                  position={[-0.095, 0.055, 0.09]}
                  scale={0.046}
                />
              </group>
              {/* Long sweeping muscular reptile tail */}
              <group ref={tailRef} position={[0, 0.14, -torsoLen * 0.48]}>
                <mesh
                  geometry={GEO_TAIL_CONE}
                  material={primaryMat}
                  scale={[0.25, 0.14, tailLen]}
                  castShadow={castShadow}
                />
                <mesh
                  geometry={GEO_BOX}
                  material={secondaryMat}
                  position={[0, 0.06, -tailLen * 0.34]}
                  scale={[0.05, 0.045, tailLen * 0.56]}
                />
              </group>
              {/* 4 wide-splayed sprawling reptile legs (angled horizontally outward) */}
              <group ref={legFLRef as React.RefObject<THREE.Group>} position={[-0.17, 0.11, torsoLen * 0.3]}>
                <mesh
                  geometry={GEO_BOX}
                  material={primaryMat}
                  position={[-0.1, -0.02, 0.03]}
                  rotation={[0, -0.2, 0.58]}
                  scale={[0.22, 0.075, 0.1]}
                />
              </group>
              <group ref={legFRRef as React.RefObject<THREE.Group>} position={[0.17, 0.11, torsoLen * 0.3]}>
                <mesh
                  geometry={GEO_BOX}
                  material={primaryMat}
                  position={[0.1, -0.02, 0.03]}
                  rotation={[0, 0.2, -0.58]}
                  scale={[0.22, 0.075, 0.1]}
                />
              </group>
              <group ref={legBLRef as React.RefObject<THREE.Group>} position={[-0.17, 0.11, -torsoLen * 0.3]}>
                <mesh
                  geometry={GEO_BOX}
                  material={primaryMat}
                  position={[-0.11, -0.02, -0.03]}
                  rotation={[0, 0.25, 0.58]}
                  scale={[0.24, 0.075, 0.11]}
                />
              </group>
              <group ref={legBRRef as React.RefObject<THREE.Group>} position={[0.17, 0.11, -torsoLen * 0.3]}>
                <mesh
                  geometry={GEO_BOX}
                  material={primaryMat}
                  position={[0.11, -0.02, -0.03]}
                  rotation={[0, -0.25, -0.58]}
                  scale={[0.24, 0.075, 0.11]}
                />
              </group>
            </>
          );
        }

        // =====================================================================
        // 13) LAND INSECTS & CRAB (Scorpion, Beetle, Mantis, King Crab Fallback)
        // =====================================================================
        case 'insect_land':
        case 'crab': {
          const isCrab = traits.archetype === 'crab';
          return (
            <>
              {/* Armored carapace / thorax */}
              <mesh
                geometry={isCrab ? GEO_TURTLE_DOME : GEO_SPHERE}
                material={primaryMat}
                position={[0, isCrab ? 0.14 : 0.22, 0]}
                scale={
                  isCrab
                    ? [0.74, 0.36, 0.56]
                    : traits.isMantis
                      ? [0.18, 0.22, 0.56]
                      : [0.36, 0.22, 0.54]
                }
                castShadow={castShadow}
              />
              <mesh
                geometry={GEO_SPHERE}
                material={secondaryMat}
                position={[0, isCrab ? 0.25 : 0.28, -0.04]}
                scale={isCrab ? [0.46, 0.14, 0.34] : [0.24, 0.14, 0.36]}
              />
              {/* Head + pincers or beetle horn */}
              <group ref={headRef} position={[0, isCrab ? 0.2 : 0.24, isCrab ? 0.26 : 0.3]}>
                <mesh geometry={GEO_SPHERE} material={primaryMat} scale={[0.18, 0.15, 0.18]} />
                {isCrab && (
                  <>
                    <mesh geometry={GEO_SPHERE} material={MAT_EYE_DARK} position={[-0.1, 0.1, 0.08]} scale={0.05} />
                    <mesh geometry={GEO_SPHERE} material={MAT_EYE_DARK} position={[0.1, 0.1, 0.08]} scale={0.05} />
                  </>
                )}
                {(traits.isScorpion || isCrab || traits.isMantis) && (
                  <>
                    <mesh geometry={GEO_BOX} material={secondaryMat} position={[-0.24, 0, 0.2]} rotation={[0, 0.42, 0]} scale={[0.13, 0.09, 0.32]} />
                    <mesh geometry={GEO_BOX} material={secondaryMat} position={[0.24, 0, 0.2]} rotation={[0, -0.42, 0]} scale={[0.13, 0.09, 0.32]} />
                  </>
                )}
                {traits.isBeetle && (
                  <mesh
                    geometry={GEO_CONE}
                    material={secondaryMat}
                    position={[0, 0.1, 0.2]}
                    rotation={[1.1, 0, 0]}
                    scale={[0.07, 0.34, 0.07]}
                  />
                )}
              </group>
              {/* Overarching scorpion stinger tail */}
              {traits.isScorpion && (
                <group ref={tailRef} position={[0, 0.24, -0.26]}>
                  <mesh geometry={GEO_CYL} material={primaryMat} position={[0, 0.16, -0.06]} rotation={[-0.45, 0, 0]} scale={[0.08, 0.36, 0.08]} />
                  <mesh geometry={GEO_CONE} material={secondaryMat} position={[0, 0.36, 0.06]} rotation={[1.35, 0, 0]} scale={[0.08, 0.2, 0.08]} />
                </group>
              )}
              {/* 4 articulated scuttling leg clusters */}
              <mesh ref={legFLRef as React.RefObject<THREE.Mesh>} geometry={GEO_BOX} material={primaryMat} position={[-0.32, 0.12, 0.14]} rotation={[0, 0, 0.72]} scale={[0.07, 0.32, 0.07]} />
              <mesh ref={legFRRef as React.RefObject<THREE.Mesh>} geometry={GEO_BOX} material={primaryMat} position={[0.32, 0.12, 0.14]} rotation={[0, 0, -0.72]} scale={[0.07, 0.32, 0.07]} />
              <mesh ref={legBLRef as React.RefObject<THREE.Mesh>} geometry={GEO_BOX} material={primaryMat} position={[-0.32, 0.12, -0.14]} rotation={[0, 0, 0.72]} scale={[0.07, 0.32, 0.07]} />
              <mesh ref={legBRRef as React.RefObject<THREE.Mesh>} geometry={GEO_BOX} material={primaryMat} position={[0.32, 0.12, -0.14]} rotation={[0, 0, -0.72]} scale={[0.07, 0.32, 0.07]} />
            </>
          );
        }

        // =====================================================================
        // 14) QUADRUPEDS (27 Land Mammals — horizontal body, head, 4 animated legs & tail)
        // =====================================================================
        case 'quadruped':
        default: {
          const isTall = traits.isLongNeck || traits.hasTrunkAndTusks;
          const bodyY = traits.isPinniped ? 0.18 : isTall ? 0.46 : traits.isBear ? 0.38 : 0.34;
          const bodyW = traits.hasTrunkAndTusks || traits.isBear || traits.isFluffy ? 0.44 : traits.isCow ? 0.38 : 0.28;
          const bodyH = traits.hasTrunkAndTusks || traits.isBear ? 0.4 : traits.isCow ? 0.34 : 0.26;
          const bodyL = traits.hasTrunkAndTusks ? 0.78 : traits.isPinniped ? 0.72 : 0.62;
          const legH = traits.isPinniped ? 0.14 : isTall ? 0.38 : 0.26;
          const legThick = traits.hasTrunkAndTusks ? 0.12 : traits.isBear || traits.isCow ? 0.085 : 0.065;

          return (
            <>
              {/* Main horizontal torso */}
              <mesh
                geometry={traits.isFluffy || traits.isPinniped ? GEO_SPHERE : GEO_BOX}
                material={primaryMat}
                position={[0, bodyY, 0]}
                scale={[bodyW, bodyH, bodyL]}
                castShadow={castShadow}
              />

              {/* Spots / Stripes / Saddle accent */}
              {traits.isSpottedOrStriped && (
                <>
                  <mesh geometry={GEO_BOX} material={secondaryMat} position={[bodyW * 0.46, bodyY + 0.03, 0.08]} scale={[0.06, bodyH * 0.62, 0.18]} />
                  <mesh geometry={GEO_BOX} material={secondaryMat} position={[-bodyW * 0.46, bodyY - 0.02, -0.12]} scale={[0.06, bodyH * 0.65, 0.2]} />
                </>
              )}

              {/* Camel hump */}
              {traits.hasHump && (
                <mesh geometry={GEO_SPHERE} material={secondaryMat} position={[0, bodyY + 0.22, -0.02]} scale={[0.28, 0.26, 0.34]} />
              )}

              {/* Lion / Bison / Yak / Horse mane or shoulder crest */}
              {traits.hasMane && (
                <mesh geometry={GEO_SPHERE} material={secondaryMat} position={[0, bodyY + 0.1, 0.26]} scale={[bodyW * 1.15, bodyH * 1.1, 0.26]} />
              )}

              {/* Glowing dorsal crest for volcanic lava_hound */}
              {traits.isGlowing && (
                <mesh geometry={GEO_CONE} material={secondaryMat} position={[0, bodyY + 0.22, 0.02]} scale={[0.1, 0.22, 0.32]} />
              )}

              {/* Neck for tall ungulates (horse, stag, camel, donkey) */}
              {traits.isLongNeck && (
                <mesh
                  geometry={GEO_BOX}
                  material={primaryMat}
                  position={[0, bodyY + 0.2, 0.28]}
                  rotation={[0.42, 0, 0]}
                  scale={[0.16, 0.3, 0.16]}
                />
              )}

              {/* Articulated Head */}
              <group
                ref={headRef}
                position={[
                  0,
                  traits.isLongNeck ? bodyY + 0.34 : bodyY + 0.1,
                  traits.isLongNeck ? 0.38 : bodyL * 0.52,
                ]}
              >
                <mesh
                  geometry={traits.hasTrunkAndTusks || traits.isBear ? GEO_SPHERE : GEO_BOX}
                  material={primaryMat}
                  position={[0, 0, 0.1]}
                  scale={traits.hasTrunkAndTusks ? [0.34, 0.32, 0.32] : [0.24, 0.22, 0.26]}
                  castShadow={castShadow}
                />
                {/* Snout / muzzle */}
                <mesh
                  geometry={GEO_BOX}
                  material={traits.isPig || traits.isCow ? MAT_PINK_SNOUT : secondaryMat}
                  position={[0, -0.04, 0.24]}
                  scale={[0.14, 0.11, 0.12]}
                />
                {/* Ears */}
                {!traits.isPinniped && (
                  <>
                    <mesh
                      geometry={traits.isBear ? GEO_SPHERE : GEO_CONE}
                      material={primaryMat}
                      position={[-0.1, 0.14, 0.05]}
                      scale={traits.hasTrunkAndTusks ? [0.18, 0.24, 0.06] : traits.isBigEars ? [0.09, 0.18, 0.08] : [0.07, 0.12, 0.07]}
                    />
                    <mesh
                      geometry={traits.isBear ? GEO_SPHERE : GEO_CONE}
                      material={primaryMat}
                      position={[0.1, 0.14, 0.05]}
                      scale={traits.hasTrunkAndTusks ? [0.18, 0.24, 0.06] : traits.isBigEars ? [0.09, 0.18, 0.08] : [0.07, 0.12, 0.07]}
                    />
                  </>
                )}
                {/* Elephant / Mammoth trunk + twin ivory tusks */}
                {traits.hasTrunkAndTusks && (
                  <>
                    <mesh geometry={GEO_CYL} material={primaryMat} position={[0, -0.18, 0.26]} rotation={[0.22, 0, 0]} scale={[0.1, 0.42, 0.1]} />
                    <mesh geometry={GEO_CONE} material={MAT_IVORY} position={[-0.11, -0.1, 0.26]} rotation={[1.25, 0, 0.15]} scale={[0.055, 0.34, 0.055]} />
                    <mesh geometry={GEO_CONE} material={MAT_IVORY} position={[0.11, -0.1, 0.26]} rotation={[1.25, 0, -0.15]} scale={[0.055, 0.34, 0.055]} />
                  </>
                )}
                {/* Walrus tusks */}
                {traits.hasWalrusTusks && (
                  <>
                    <mesh geometry={GEO_CONE} material={MAT_IVORY} position={[-0.06, -0.14, 0.2]} rotation={[Math.PI, 0, 0]} scale={[0.04, 0.2, 0.04]} />
                    <mesh geometry={GEO_CONE} material={MAT_IVORY} position={[0.06, -0.14, 0.2]} rotation={[Math.PI, 0, 0]} scale={[0.04, 0.2, 0.04]} />
                  </>
                )}
                {/* Horns (cow, goat, yak, bison) */}
                {traits.hasHorns && (
                  <>
                    <mesh geometry={GEO_CONE} material={MAT_IVORY} position={[-0.12, 0.16, 0.08]} rotation={[0, 0, 0.35]} scale={[0.055, 0.16, 0.055]} />
                    <mesh geometry={GEO_CONE} material={MAT_IVORY} position={[0.12, 0.16, 0.08]} rotation={[0, 0, -0.35]} scale={[0.055, 0.16, 0.055]} />
                  </>
                )}
                {/* Branching antlers (maned stag) */}
                {traits.hasAntlers && (
                  <>
                    <mesh geometry={GEO_CYL} material={MAT_IVORY} position={[-0.1, 0.24, 0.06]} rotation={[0, 0, 0.38]} scale={[0.03, 0.3, 0.03]} />
                    <mesh geometry={GEO_CYL} material={MAT_IVORY} position={[0.1, 0.24, 0.06]} rotation={[0, 0, -0.38]} scale={[0.03, 0.3, 0.03]} />
                  </>
                )}
              </group>

              {/* Articulated Tail */}
              <group ref={tailRef} position={[0, bodyY + 0.04, -bodyL * 0.5]}>
                <mesh
                  geometry={GEO_BOX}
                  material={secondaryMat}
                  position={[0, -0.06, -0.1]}
                  rotation={[0.6, 0, 0]}
                  scale={[0.06, 0.26, 0.06]}
                />
              </group>

              {/* 4 Articulated Legs (or flippers for seal/walrus) */}
              <mesh
                ref={legFLRef as React.RefObject<THREE.Mesh>}
                geometry={traits.hasTrunkAndTusks ? GEO_CYL : GEO_BOX}
                material={primaryMat}
                position={[-bodyW * 0.34, legH * 0.5, bodyL * 0.32]}
                scale={traits.isPinniped ? [0.18, 0.06, 0.16] : [legThick, legH, legThick]}
                castShadow={castShadow}
              />
              <mesh
                ref={legFRRef as React.RefObject<THREE.Mesh>}
                geometry={traits.hasTrunkAndTusks ? GEO_CYL : GEO_BOX}
                material={traits.isCow ? secondaryMat : primaryMat}
                position={[bodyW * 0.34, legH * 0.5, bodyL * 0.32]}
                scale={traits.isPinniped ? [0.18, 0.06, 0.16] : [legThick, legH, legThick]}
                castShadow={castShadow}
              />
              <mesh
                ref={legBLRef as React.RefObject<THREE.Mesh>}
                geometry={traits.hasTrunkAndTusks ? GEO_CYL : GEO_BOX}
                material={traits.isCow ? secondaryMat : primaryMat}
                position={[-bodyW * 0.34, legH * 0.5, -bodyL * 0.32]}
                scale={traits.isPinniped ? [0.14, 0.06, 0.2] : [legThick, legH, legThick]}
                castShadow={castShadow}
              />
              <mesh
                ref={legBRRef as React.RefObject<THREE.Mesh>}
                geometry={traits.hasTrunkAndTusks ? GEO_CYL : GEO_BOX}
                material={primaryMat}
                position={[bodyW * 0.34, legH * 0.5, -bodyL * 0.32]}
                scale={traits.isPinniped ? [0.14, 0.06, 0.2] : [legThick, legH, legThick]}
                castShadow={castShadow}
              />
            </>
          );
        }
      }
    };

    const initialScale = traits.worldScale * getGrowthScaleFactor(agent.age, agent.maxAge);

    return (
      <group
        ref={rootRef}
        position={[agent.x, agent.y, agent.z]}
        scale={initialScale}
      >
        {/* Selection highlight ring */}
        {isSelected && (
          <mesh
            geometry={GEO_SELECT_RING}
            material={MAT_SELECT_RING}
            position={[0, species.habitat === 'land' ? 0.06 : -0.22, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          />
        )}

        {/* Golden halo for tamed wild companions */}
        {isTamed && !species.isDomestic && (
          <mesh
            geometry={GEO_TAMED_RING}
            material={MAT_TAMED_RING}
            position={[0, species.habitat === 'land' ? 0.04 : -0.24, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          />
        )}

        {/* Generous invisible hitbox for mobile touch & desktop click */}
        <mesh
          geometry={GEO_HITBOX}
          material={MAT_HITBOX}
          position={[0, species.habitat === 'land' ? 0.36 : 0.05, 0]}
          onClick={handleClick}
          onPointerOver={handlePointerOver}
          onPointerOut={handlePointerOut}
        />

        {/* Animated GLB wildlife model (or dedicated procedural body for serpents/sprawling reptiles) */}
        <group
          ref={bodyRef}
          onClick={handleClick}
          onPointerOver={handlePointerOver}
          onPointerOut={handlePointerOut}
        >
          <group scale={modelProfile.proportionScale}>
            {modelProfile.useProceduralOnly ? (
              <group>{renderBody()}</group>
            ) : (
              <SafeGLTFModel
                url={modelProfile.url}
                rotation={[0, modelProfile.rotationY, 0]}
                targetHorizontalSpan={modelProfile.targetHorizontalSpan}
                targetHeight={modelProfile.targetHeight}
                alignBottomToZero={modelProfile.alignBottomToZero}
                centerXZ={modelProfile.centerXZ}
                hiddenNodeNames={modelProfile.hiddenNodeNames}
                castShadow={castShadow}
                receiveShadow={castShadow}
                cloneMaterials={false}
                onSceneReady={handleGLBSceneReady}
                loadingFallback={<group>{renderBody()}</group>}
                fallback={<group>{renderBody()}</group>}
              />
            )}
          </group>
        </group>

        {/* Floating Persian telemetry & tame card when selected (only if no external HUD is attached) */}
        {isSelected && showInlineCard && (
          <WorldHtml
            position={[0, traits.labelHeight, 0]}
            center
            distanceFactor={240}
            style={{ pointerEvents: 'auto' }}
          >
            <div
              dir="rtl"
              onClick={(e) => e.stopPropagation()}
              className="flex flex-col gap-1.5 rounded-xl border border-sky-400/55 bg-slate-950/95 px-3 py-2 text-xs font-bold text-white shadow-xl whitespace-nowrap"
            >
              <div className="flex items-center gap-2">
                <span className="text-sm">{traits.emoji}</span>
                <div className="flex flex-col leading-tight">
                  <span className="text-sky-100 flex items-center gap-1.5">
                    <span>{agent.label}</span>
                    {isTamed && (
                      <span className="rounded bg-amber-400/20 border border-amber-400/60 px-1 py-0.5 text-[9px] font-black text-amber-300">
                        🏅 رام‌شده
                      </span>
                    )}
                    {telemetry.isJuvenile && (
                      <span className="rounded bg-emerald-500/20 border border-emerald-400/50 px-1 py-0.5 text-[9px] font-black text-emerald-200">
                        نوزاد
                      </span>
                    )}
                  </span>
                  <span className="text-[10px] font-normal text-slate-300">{agent.subtitle}</span>
                  <div className="mt-0.5 flex items-center gap-2 text-[10px] font-semibold text-sky-200">
                    <span>{STATE_LABELS_FA[telemetry.state]}</span>
                    <span className="text-slate-400">
                      · {species.isAmphibious ? 'دوزیست (ساحل و آب)' : HABITAT_LABELS_FA[species.habitat]} ({DIET_LABELS_FA[species.diet]})
                    </span>
                  </div>
                  <span className="text-[10px] font-normal text-slate-400 tabular-nums">
                    زیست‌بوم: {BIOME_LABELS_FA[species.biome]} · سن:{' '}
                    {telemetry.ageYears.toLocaleString('fa-IR')} از{' '}
                    {telemetry.maxAgeYears.toLocaleString('fa-IR')} سال
                  </span>
                  {species.id === 'dairy_cow' && (
                    <span className="text-[10px] font-extrabold text-emerald-300 mt-0.5 tabular-nums">
                      +{COW_ENERGY_PER_TICK.toLocaleString('fa-IR')}⚡ غذا/سال
                      {builtFarmsCount > 0
                        ? ` (+${(builtFarmsCount * FARM_LIVESTOCK_SYNERGY_PER_FARM).toLocaleString('fa-IR')}⚡ هم‌افزایی مزارع)`
                        : ''}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onDismiss}
                  aria-label="بستن برچسب"
                  className="relative z-50 mr-1 self-start w-9 h-9 min-w-9 min-h-9 inline-flex items-center justify-center rounded-full text-slate-400 hover:bg-slate-800 hover:text-white shrink-0 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {!species.isDomestic && onRequestTame && (
                <button
                  type="button"
                  onClick={() => onRequestTame(agent)}
                  className={`w-full rounded-lg px-2.5 py-1 text-[10px] font-black border transition-colors cursor-pointer ${
                    isTamed
                      ? 'bg-emerald-950/90 hover:bg-emerald-900 border-emerald-400/60 text-emerald-200'
                      : 'bg-gradient-to-r from-amber-400 to-emerald-400 hover:from-amber-300 hover:to-emerald-300 text-slate-950 border-slate-950'
                  }`}
                >
                  {isTamed
                    ? '✅ نمایش وضعیت همراه قهرمان'
                    : '🐾 رام کردن به عنوان همراه قهرمان'}
                </button>
              )}
            </div>
          </WorldHtml>
        )}
      </group>
    );
  },
);
ProceduralCreatureMesh.displayName = 'ProceduralCreatureMesh';

// =============================================================================
// Smart Planet Biodiversity Selector (20-25 Species, 3-6 Per Herd => 80-120 Total)
// =============================================================================
function shuffleDeterministic<T>(items: T[], seedBase: number): T[] {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(seededRand(seedBase + i * 37.3) * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function getAllowedBiomes(species: WildlifeSpecies): WildlifeBiome[] {
  if (species.allowedBiomes && species.allowedBiomes.length > 0) {
    return species.allowedBiomes;
  }
  return [species.biome];
}

function doesWeightsMatchBiome(
  w: BiomeWeightSample,
  biome: WildlifeBiome,
  isCoastal = false,
): boolean {
  switch (biome) {
    case 'volcano':
      return isCoastal ? w.volcanic >= 0.16 && w.forest < 0.34 : w.volcanic >= 0.28;
    case 'snow':
      return isCoastal ? w.arctic >= 0.24 : w.arctic >= 0.32;
    case 'desert':
      return isCoastal ? w.desert >= 0.24 : w.desert >= 0.32;
    case 'forest':
      return w.forest >= 0.26 && w.volcanic < 0.28 && w.arctic < 0.32 && w.desert < 0.32;
    case 'grassland':
      return w.volcanic < 0.26 && w.arctic < 0.3 && w.desert < 0.3;
    case 'ocean':
      return true;
    default:
      return true;
  }
}

function doesPointMatchSpeciesBiome(
  w: BiomeWeightSample,
  species: WildlifeSpecies,
  isCoastal = false,
): boolean {
  const allowed = getAllowedBiomes(species);
  for (let i = 0; i < allowed.length; i += 1) {
    if (doesWeightsMatchBiome(w, allowed[i], isCoastal)) return true;
  }
  return false;
}

function deriveEnvironmentSnapshotForWildlife(
  biomeTheme: WildlifeBiomeTheme,
  waterLevel: number,
  seedSkin: SeedSkin,
): PlanetEnvironmentSnapshot {
  const safeWaterLevel = Number.isFinite(waterLevel) ? waterLevel : DEFAULT_WATER_LEVEL;
  const baseOceanPct = Math.max(0, Math.min(100, 42 + (safeWaterLevel - DEFAULT_WATER_LEVEL) * 5.5));
  const oceanCoveragePercent =
    biomeTheme === 'oceanic' ? Math.max(72, baseOceanPct) : baseOceanPct;

  const skinText = `${seedSkin?.id ?? ''} ${seedSkin?.category ?? ''}`.toLowerCase();
  const volcanicActivityPercent =
    biomeTheme === 'volcanic'
      ? 78
      : skinText.includes('volcan') || skinText.includes('lava') || skinText.includes('inferno')
        ? 56
        : 8;

  const temperatureCelsius =
    biomeTheme === 'arctic'
      ? -12
      : biomeTheme === 'volcanic'
        ? 46
        : biomeTheme === 'desert'
          ? 38
          : biomeTheme === 'oceanic'
            ? 17
            : 19;

  const forestCoveragePercent =
    biomeTheme === 'balanced' ? 38 : biomeTheme === 'oceanic' ? 22 : 8;

  const mysticEnergyLevel =
    skinText.includes('magic') || skinText.includes('mythic') || skinText.includes('celestial')
      ? 55
      : 15;

  return {
    temperatureCelsius,
    oceanCoveragePercent,
    volcanicActivityPercent,
    forestCoveragePercent,
    mysticEnergyLevel,
    planetRadius: WORLD_LIMIT,
  };
}

function buildSmartPlanetEcosystem(params: {
  planetId: string;
  seedSkin: SeedSkin;
  biomeTheme: WildlifeBiomeTheme;
  waterLevel: number;
  getGroundY: (x: number, z: number) => number;
  getBiomeWeights: (x: number, z: number) => BiomeWeightSample;
  villageX: number;
  villageZ: number;
  villageGroundY: number;
  maxCreatures?: number;
  maxHerds?: number;
  activeEcosystemBiomes?: ReadonlyArray<AnimalBiomeAffinity>;
}): { agents: CreatureSimAgent[]; herds: HerdAnchor[] } {
  const {
    planetId,
    seedSkin,
    biomeTheme,
    waterLevel,
    getGroundY,
    getBiomeWeights,
    villageX,
    villageZ,
    villageGroundY,
    maxCreatures = MAX_TOTAL_CREATURES,
    maxHerds = 24,
    activeEcosystemBiomes,
  } = params;
  const effectiveMaxCreatures = Math.max(12, Math.min(MAX_TOTAL_CREATURES, maxCreatures));
  const effectiveMaxHerds = Math.max(6, maxHerds);
  const activeBiomeSet =
    activeEcosystemBiomes && activeEcosystemBiomes.length > 0
      ? new Set<AnimalBiomeAffinity>(activeEcosystemBiomes)
      : null;
  const densityScale = effectiveMaxCreatures / MAX_TOTAL_CREATURES;

  const planetSeed = hashString(`${planetId}_${seedSkin.id}_${biomeTheme}`);

  // 1) Scan terrain across a 19x19 grid for land & deep water biomes
  const landSpotsByBiome: Record<WildlifeBiome, SampleSpot[]> = {
    forest: [],
    grassland: [],
    desert: [],
    snow: [],
    volcano: [],
    ocean: [],
  };
  const waterSpotsByBiome: Record<WildlifeBiome, SampleSpot[]> = {
    forest: [],
    grassland: [],
    desert: [],
    snow: [],
    volcano: [],
    ocean: [],
  };
  const coastalSpotsByBiome: Record<WildlifeBiome, SampleSpot[]> = {
    forest: [],
    grassland: [],
    desert: [],
    snow: [],
    volcano: [],
    ocean: [],
  };
  const allDryLandSpots: SampleSpot[] = [];
  const allDeepWaterSpots: SampleSpot[] = [];
  const allCoastalSpots: SampleSpot[] = [];

  for (let gx = -800; gx <= 800; gx += 88) {
    for (let gz = -800; gz <= 800; gz += 88) {
      const jitterX = (seededRand(planetSeed + gx * 0.13 + gz * 0.29) - 0.5) * 34;
      const jitterZ = (seededRand(planetSeed + gx * 0.31 - gz * 0.17) - 0.5) * 34;
      const x = Math.max(-820, Math.min(820, gx + jitterX));
      const z = Math.max(-820, Math.min(820, gz + jitterZ));
      const groundY = getGroundY(x, z);
      const w = getBiomeWeights(x, z);

      if (groundY < waterLevel - 1.6) {
        let wBiome: WildlifeBiome = 'ocean';
        if (w.arctic >= 0.42) wBiome = 'snow';
        else if (w.volcanic >= 0.32) wBiome = 'volcano';
        else if (w.forest >= 0.48 && Math.abs(x) < 560 && Math.abs(z) < 560) wBiome = 'forest';
        else if (w.forest >= 0.24 && Math.abs(x) < 440 && Math.abs(z) < 440) wBiome = 'grassland';

        const spot: SampleSpot = { x, z, groundY, biome: wBiome };
        waterSpotsByBiome[wBiome].push(spot);
        allDeepWaterSpots.push(spot);
      } else if (isSafeWildDryLocation(x, z, waterLevel, getGroundY, villageX, villageZ)) {
        let lBiome: WildlifeBiome = 'grassland';
        if (w.volcanic >= 0.32 && w.volcanic >= w.arctic && w.volcanic >= w.desert) {
          lBiome = 'volcano';
        } else if (w.arctic >= 0.34 && w.arctic >= w.desert) {
          lBiome = 'snow';
        } else if (w.desert >= 0.34) {
          lBiome = 'desert';
        } else if (w.forest >= 0.36) {
          lBiome = seededRand(planetSeed + x * 0.7 + z * 0.3) > 0.45 ? 'forest' : 'grassland';
        }
        const spot: SampleSpot = { x, z, groundY, biome: lBiome };
        landSpotsByBiome[lBiome].push(spot);
        allDryLandSpots.push(spot);
      }
    }
  }

  // 1b) Dedicated coastal/shoreline scan right along WATER_LEVEL for amphibious & coastal species
  //     Finds shoreline spots that have BOTH dry rocky/beach bank AND adjacent swimmable water!
  const probeRadii = [34, 58];
  for (let gx = -800; gx <= 800; gx += 64) {
    for (let gz = -800; gz <= 800; gz += 64) {
      if (Math.hypot(gx - villageX, gz - villageZ) < 118) continue;
      if (Math.hypot(gx, gz) < 145) continue;
      if (Math.hypot(gx, gz + 700) < 145) continue;
      if (Math.hypot(gx - 580, gz + 80) < 142) continue;
      if (Math.abs(gx) < 46 && gz >= 20 && gz <= 640) continue;

      const groundY = getGroundY(gx, gz);
      if (groundY < waterLevel - 2.6 || groundY > waterLevel + 6.5) continue;

      let bestShoreX = gx;
      let bestShoreZ = gz;
      let bestShoreScore = -Infinity;
      let hasShore = false;

      let bestWaterX = gx;
      let bestWaterZ = gz;
      let bestWaterDepth = 0;
      let hasWaterNeighbor = false;

      if (groundY >= waterLevel + 0.55 && groundY <= waterLevel + 5.5) {
        hasShore = true;
        bestShoreScore = 5.5 - Math.abs(groundY - (waterLevel + 1.8));
      }
      if (groundY <= waterLevel - 1.65) {
        hasWaterNeighbor = true;
        bestWaterDepth = waterLevel - groundY;
      }

      for (let rIdx = 0; rIdx < probeRadii.length; rIdx += 1) {
        const rad = probeRadii[rIdx];
        for (let d = 0; d < 8; d += 1) {
          const ang = (d / 8) * Math.PI * 2;
          const px = gx + Math.cos(ang) * rad;
          const pz = gz + Math.sin(ang) * rad;
          if (Math.abs(px) > WORLD_LIMIT - 20 || Math.abs(pz) > WORLD_LIMIT - 20) continue;
          const py = getGroundY(px, pz);

          if (py >= waterLevel + 0.6 && py <= waterLevel + 8.5) {
            const score = 8.5 - Math.abs(py - (waterLevel + 1.9)) - rIdx * 1.5;
            if (!hasShore || score > bestShoreScore) {
              hasShore = true;
              bestShoreScore = score;
              bestShoreX = px;
              bestShoreZ = pz;
            }
          } else if (py <= waterLevel - 1.7) {
            const depth = waterLevel - py;
            if (!hasWaterNeighbor || depth > bestWaterDepth) {
              hasWaterNeighbor = true;
              bestWaterDepth = depth;
              bestWaterX = px;
              bestWaterZ = pz;
            }
          }
        }
      }

      if (!hasShore || !hasWaterNeighbor) continue;

      const w = getBiomeWeights(bestShoreX, bestShoreZ);
      let cBiome: WildlifeBiome = 'ocean';
      if (w.volcanic >= 0.16 && w.forest < 0.34) {
        cBiome = 'volcano';
      } else if (w.arctic >= 0.26) {
        cBiome = 'snow';
      } else if (w.desert >= 0.28) {
        cBiome = 'desert';
      } else if (w.forest >= 0.36 && Math.abs(bestShoreX) < 560 && Math.abs(bestShoreZ) < 560) {
        cBiome = 'forest';
      } else if (w.forest >= 0.2 && Math.abs(bestShoreX) < 460 && Math.abs(bestShoreZ) < 460) {
        cBiome = 'grassland';
      }

      const coastSpot: SampleSpot = {
        x: bestShoreX,
        z: bestShoreZ,
        groundY: getGroundY(bestShoreX, bestShoreZ),
        biome: cBiome,
        shoreX: bestShoreX,
        shoreZ: bestShoreZ,
        waterX: bestWaterX,
        waterZ: bestWaterZ,
      };
      coastalSpotsByBiome[cBiome].push(coastSpot);
      // Ocean coastal species (e.g. sea_turtle) can inhabit any non-volcanic/non-arctic open coast too
      if (cBiome !== 'ocean' && cBiome !== 'volcano') {
        coastalSpotsByBiome.ocean.push(coastSpot);
      }
      allCoastalSpots.push(coastSpot);
    }
  }

  // Fallback sweep for shallow water (< WATER_LEVEL - 0.7) if planet has minimal deep ocean
  if (allDeepWaterSpots.length < 8) {
    for (let gx = -810; gx <= 810; gx += 75) {
      for (let gz = -810; gz <= 810; gz += 75) {
        const groundY = getGroundY(gx, gz);
        if (groundY < waterLevel - 0.75) {
          const spot: SampleSpot = { x: gx, z: gz, groundY, biome: 'ocean' };
          waterSpotsByBiome.ocean.push(spot);
          allDeepWaterSpots.push(spot);
        }
      }
    }
  }

  // Determine truly present biomes on this planet (strictly based on scanned terrain!)
  const presentLandBiomes = new Set<WildlifeBiome>();
  (['forest', 'grassland', 'desert', 'snow', 'volcano'] as WildlifeBiome[]).forEach((b) => {
    if (landSpotsByBiome[b].length > 0 || coastalSpotsByBiome[b].length > 0) {
      presentLandBiomes.add(b);
    }
  });
  if (presentLandBiomes.size === 0) presentLandBiomes.add('grassland');

  const hasWater = allDeepWaterSpots.length >= 3 || allCoastalSpots.length >= 2;
  const preferredBiomes = new Set<WildlifeBiome>(presentLandBiomes);
  if (hasWater) preferredBiomes.add('ocean');

  const hasValidHabitatSpots = (s: WildlifeSpecies): boolean => {
    if (s.isDomestic) return true;
    const allowed = getAllowedBiomes(s);

    if (s.habitat === 'air') {
      return allowed.some((b) => (b === 'ocean' ? hasWater : presentLandBiomes.has(b)));
    }

    if (s.isAmphibious) {
      const hasCoast = allowed.some((b) => coastalSpotsByBiome[b].length > 0);
      if (hasCoast) return true;
      if (s.habitat === 'water') {
        return hasWater && allowed.some((b) => waterSpotsByBiome[b].length > 0);
      }
      return allowed.some((b) => landSpotsByBiome[b].length > 0);
    }

    if (s.habitat === 'water') {
      if (!hasWater) return false;
      return allowed.some(
        (b) => waterSpotsByBiome[b].length > 0 || (b === 'ocean' && allDeepWaterSpots.length > 0),
      );
    }

    // Strict land biome check: volcanic/arctic/desert species ONLY spawn if their biome exists!
    return allowed.some((b) => landSpotsByBiome[b].length > 0);
  };

  // 2) Select 21-24 distinct species strictly matching the planet's real biomes
  const selectedSpecies: WildlifeSpecies[] = [];
  const selectedIds = new Set<string>();

  const tryPick = (pool: WildlifeSpecies[], count: number, seedOffset: number) => {
    const eligible = pool.filter((s) => !selectedIds.has(s.id) && hasValidHabitatSpots(s));
    const prioritized = activeBiomeSet
      ? [
          ...shuffleDeterministic(
            eligible.filter((s) => activeBiomeSet.has(resolveAnimalVisualProfile(s.id).biome)),
            planetSeed + seedOffset,
          ),
          ...shuffleDeterministic(
            eligible.filter((s) => !activeBiomeSet.has(resolveAnimalVisualProfile(s.id).biome)),
            planetSeed + seedOffset + 17,
          ),
        ]
      : shuffleDeterministic(eligible, planetSeed + seedOffset);
    for (let i = 0; i < prioritized.length && count > 0; i += 1) {
      selectedSpecies.push(prioritized[i]);
      selectedIds.add(prioritized[i].id);
      count -= 1;
    }
  };

  // A) Domestic village animals (3 species — always include dairy_cow for village food economy)
  const dairyCow = WILDLIFE_SPECIES.find((s) => s.id === 'dairy_cow');
  if (dairyCow) {
    selectedSpecies.push(dairyCow);
    selectedIds.add(dairyCow.id);
  }
  const matchingDomestics = WILDLIFE_SPECIES.filter(
    (s) => s.habitat === 'land' && s.isDomestic && preferredBiomes.has(s.biome),
  );
  tryPick(
    matchingDomestics.length >= 2
      ? matchingDomestics
      : WILDLIFE_SPECIES.filter((s) => s.habitat === 'land' && s.isDomestic),
    2,
    101,
  );

  // B) Wild Land & Coastal-Land Animals (STRICTLY biome-matched — zero alien-biome dumps!)
  const activeLandPool = WILDLIFE_SPECIES.filter(
    (s) => s.habitat === 'land' && !s.isDomestic && hasValidHabitatSpots(s),
  );

  // If volcanic / volcanic coastal terrain exists, guarantee basalt_tortoise in its true habitat
  if (coastalSpotsByBiome.volcano.length > 0 || landSpotsByBiome.volcano.length > 0) {
    const basaltTortoise = activeLandPool.find((s) => s.id === 'basalt_tortoise');
    if (basaltTortoise && !selectedIds.has(basaltTortoise.id)) {
      selectedSpecies.push(basaltTortoise);
      selectedIds.add(basaltTortoise.id);
    }
  }

  // Pick land herbivores + land carnivores + diverse reptiles/serpents/insects/turtles/penguins
  tryPick(activeLandPool.filter((s) => s.diet === 'herbivore'), 3, 211);
  tryPick(activeLandPool.filter((s) => s.diet === 'carnivore'), 3, 317);
  tryPick(
    activeLandPool.filter(
      (s) =>
        s.bodyType === 'turtle' ||
        s.bodyType === 'reptile' ||
        s.bodyType === 'serpent' ||
        s.bodyType === 'insect' ||
        s.bodyType === 'bird',
    ),
    2,
    421,
  );

  // C) Aquatic & Amphibious Water Animals (strictly matched to water & coastal biomes)
  if (hasWater) {
    const activeWaterPool = WILDLIFE_SPECIES.filter(
      (s) => s.habitat === 'water' && hasValidHabitatSpots(s),
    );

    // Prioritize coastal amphibious turtle/crab/crocodile when coastlines exist
    if (allCoastalSpots.length > 0) {
      tryPick(
        activeWaterPool.filter((s) => s.bodyType === 'turtle' || s.bodyType === 'crab'),
        1,
        509,
      );
    }
    tryPick(activeWaterPool.filter((s) => s.bodyType === 'fish'), 3, 523);
    tryPick(activeWaterPool.filter((s) => s.bodyType === 'shark'), 1, 619);
    tryPick(activeWaterPool.filter((s) => s.bodyType === 'whale'), 2, 733);
    tryPick(
      activeWaterPool.filter(
        (s) =>
          s.bodyType === 'turtle' ||
          s.bodyType === 'crab' ||
          s.bodyType === 'reptile' ||
          s.bodyType === 'serpent' ||
          s.bodyType === 'insect',
      ),
      1,
      829,
    );
  } else {
    tryPick(activeLandPool, 5, 887);
  }

  // D) Aerial Animals (strictly matched to planet's present biomes)
  const activeAirPool = WILDLIFE_SPECIES.filter(
    (s) => s.habitat === 'air' && hasValidHabitatSpots(s),
  );
  tryPick(activeAirPool.filter((s) => s.bodyType === 'bird'), 4, 941);
  tryPick(activeAirPool.filter((s) => s.bodyType === 'insect'), 1, 1031);
  if (presentLandBiomes.has('volcano')) {
    tryPick(activeAirPool.filter((s) => s.bodyType === 'reptile'), 1, 1123);
  } else {
    tryPick(activeAirPool, 1, 1151);
  }

  // Fill remaining slots up to 22 species ONLY with biome-valid species
  if (selectedSpecies.length < 21) {
    const fillPool = WILDLIFE_SPECIES.filter(
      (s) => !selectedIds.has(s.id) && hasValidHabitatSpots(s),
    );
    tryPick(fillPool, 22 - selectedSpecies.length, 1297);
  }

  // 3) Spawn a herd / flock / school of 3 to 6 creatures per selected species (~85-115 total)
  const agents: CreatureSimAgent[] = [];
  const herds: HerdAnchor[] = [];

  const shuffledLandByBiome: Record<WildlifeBiome, SampleSpot[]> = {
    forest: shuffleDeterministic(landSpotsByBiome.forest, planetSeed + 2001),
    grassland: shuffleDeterministic(landSpotsByBiome.grassland, planetSeed + 2002),
    desert: shuffleDeterministic(landSpotsByBiome.desert, planetSeed + 2003),
    snow: shuffleDeterministic(landSpotsByBiome.snow, planetSeed + 2004),
    volcano: shuffleDeterministic(landSpotsByBiome.volcano, planetSeed + 2005),
    ocean: [],
  };
  const shuffledCoastalByBiome: Record<WildlifeBiome, SampleSpot[]> = {
    forest: shuffleDeterministic(coastalSpotsByBiome.forest, planetSeed + 2501),
    grassland: shuffleDeterministic(coastalSpotsByBiome.grassland, planetSeed + 2502),
    desert: shuffleDeterministic(coastalSpotsByBiome.desert, planetSeed + 2503),
    snow: shuffleDeterministic(coastalSpotsByBiome.snow, planetSeed + 2504),
    volcano: shuffleDeterministic(coastalSpotsByBiome.volcano, planetSeed + 2505),
    ocean: shuffleDeterministic(coastalSpotsByBiome.ocean, planetSeed + 2506),
  };
  const shuffledWaterByBiome: Record<WildlifeBiome, SampleSpot[]> = {
    forest: shuffleDeterministic(waterSpotsByBiome.forest, planetSeed + 3001),
    grassland: shuffleDeterministic(waterSpotsByBiome.grassland, planetSeed + 3002),
    desert: [],
    snow: shuffleDeterministic(waterSpotsByBiome.snow, planetSeed + 3004),
    volcano: shuffleDeterministic(waterSpotsByBiome.volcano, planetSeed + 3005),
    ocean: shuffleDeterministic(waterSpotsByBiome.ocean, planetSeed + 3006),
  };
  const shuffledAllWater = shuffleDeterministic(allDeepWaterSpots, planetSeed + 3009);
  const shuffledAllLand = shuffleDeterministic(allDryLandSpots, planetSeed + 2009);

  const biomeCursor: Record<string, number> = {};

  const takeCoastalSpot = (species: WildlifeSpecies): SampleSpot | null => {
    const allowed = getAllowedBiomes(species);
    for (let i = 0; i < allowed.length; i += 1) {
      const b = allowed[i];
      const bucket = shuffledCoastalByBiome[b];
      if (bucket && bucket.length > 0) {
        const key = `c_${b}`;
        const idx = (biomeCursor[key] ?? 0) % bucket.length;
        biomeCursor[key] = idx + 1;
        return bucket[idx];
      }
    }
    return null;
  };

  const takeLandSpot = (species: WildlifeSpecies): SampleSpot | null => {
    const allowed = getAllowedBiomes(species);
    for (let i = 0; i < allowed.length; i += 1) {
      const b = allowed[i];
      const bucket = shuffledLandByBiome[b];
      if (bucket && bucket.length > 0) {
        const key = `l_${b}`;
        const idx = (biomeCursor[key] ?? 0) % bucket.length;
        biomeCursor[key] = idx + 1;
        return bucket[idx];
      }
    }
    // Only grassland/forest generalist species may fall back to general temperate land;
    // volcanic, snow, and desert species NEVER dump into green grassland!
    if (
      (species.biome === 'grassland' || species.biome === 'forest') &&
      shuffledAllLand.length > 0
    ) {
      const idx = (biomeCursor.l_all ?? 0) % shuffledAllLand.length;
      biomeCursor.l_all = idx + 1;
      return shuffledAllLand[idx];
    }
    return null;
  };

  const takeWaterSpot = (species: WildlifeSpecies): SampleSpot | null => {
    const allowed = getAllowedBiomes(species);
    for (let i = 0; i < allowed.length; i += 1) {
      const b = allowed[i];
      const bucket = shuffledWaterByBiome[b];
      if (bucket && bucket.length > 0) {
        const key = `w_${b}`;
        const idx = (biomeCursor[key] ?? 0) % bucket.length;
        biomeCursor[key] = idx + 1;
        return bucket[idx];
      }
    }
    if (allowed.includes('ocean') && shuffledAllWater.length > 0) {
      const idx = (biomeCursor.w_all ?? 0) % shuffledAllWater.length;
      biomeCursor.w_all = idx + 1;
      return shuffledAllWater[idx];
    }
    return null;
  };

  // Track herbivore territory centers so carnivores spawn nearby in the SAME biome!
  const herbivoreTerritories: Array<{ x: number; z: number; biome: WildlifeBiome }> = [];

  // Process herbivores before carnivores so predators can pick nearby same-biome zones
  const orderedSpecies = selectedSpecies.slice().sort((a, b) => {
    const rank = (s: WildlifeSpecies) =>
      s.isDomestic
        ? 0
        : s.habitat === 'land' && s.diet === 'herbivore'
          ? 1
          : s.habitat === 'land'
            ? 2
            : s.habitat === 'water'
              ? 3
              : 4;
    return rank(a) - rank(b);
  });

  orderedSpecies.forEach((species, sIdx) => {
    const traits = resolveSpeciesTraits(species);
    const rCount = seededRand(planetSeed + sIdx * 97 + 13);

    let groupSize: number;
    if (species.id === 'dairy_cow') {
      groupSize = 4;
    } else if (species.scale >= 1.35 || species.bodyType === 'whale' || species.bodyType === 'shark') {
      groupSize = 3 + Math.floor(rCount * 2); // 3..4
    } else if (species.bodyType === 'fish' || species.habitat === 'air' || species.diet === 'herbivore') {
      groupSize = 4 + Math.floor(rCount * 3); // 4..6
    } else {
      groupSize = 3 + Math.floor(rCount * 3); // 3..5
    }

    const remainingBudget = effectiveMaxCreatures - agents.length;
    if (remainingBudget <= 0 || herds.length >= effectiveMaxHerds) return;
    groupSize = Math.min(groupSize, remainingBudget);

    const herdId = `herd_${species.id}_${sIdx}`;
    let anchorX = 0;
    let anchorZ = 0;
    let roamRadius = 155;
    let shoreX: number | undefined;
    let shoreZ: number | undefined;
    let waterX: number | undefined;
    let waterZ: number | undefined;
    let isAmphibiousHerd = false;

    if (species.isAmphibious) {
      const coastSpot = takeCoastalSpot(species);
      if (coastSpot && coastSpot.shoreX !== undefined && coastSpot.waterX !== undefined) {
        anchorX = coastSpot.shoreX;
        anchorZ = coastSpot.shoreZ!;
        shoreX = coastSpot.shoreX;
        shoreZ = coastSpot.shoreZ;
        waterX = coastSpot.waterX;
        waterZ = coastSpot.waterZ;
        roamRadius = 125;
        isAmphibiousHerd = true;
      } else if (species.habitat === 'water') {
        const wSpot = takeWaterSpot(species);
        if (!wSpot) return;
        anchorX = wSpot.x;
        anchorZ = wSpot.z;
        roamRadius = 165;
      } else {
        const lSpot = takeLandSpot(species);
        if (!lSpot) return;
        anchorX = lSpot.x;
        anchorZ = lSpot.z;
        roamRadius = 140;
      }
    } else if (species.habitat === 'water') {
      const waterSpot = takeWaterSpot(species);
      if (!waterSpot) return;
      anchorX = waterSpot.x;
      anchorZ = waterSpot.z;
      roamRadius = species.bodyType === 'whale' ? 240 : 180;
    } else if (species.habitat === 'air') {
      const airSpot =
        species.biome === 'ocean'
          ? takeWaterSpot(species) ?? takeCoastalSpot(species) ?? takeLandSpot(species)
          : takeLandSpot(species) ?? takeCoastalSpot(species);
      if (!airSpot) return;
      anchorX = airSpot.x;
      anchorZ = airSpot.z;
      roamRadius = 210;
    } else if (species.isDomestic) {
      const domAngle = sIdx * 2.15 + 0.5;
      const domDist = species.id === 'dairy_cow' ? 48 : 26 + (sIdx % 3) * 14;
      anchorX = villageX + Math.cos(domAngle) * domDist;
      anchorZ = villageZ + Math.sin(domAngle) * domDist;
      roamRadius = species.id === 'dairy_cow' ? 68 : 42;
    } else {
      // Wild land creature — STRICTLY within its real biome (and coastal if coastalPreferred)
      const preferredCoast = species.coastalPreferred ? takeCoastalSpot(species) : null;
      if (preferredCoast) {
        anchorX = preferredCoast.x;
        anchorZ = preferredCoast.z;
        roamRadius = 135;
      } else if (species.diet === 'carnivore' && herbivoreTerritories.length > 0 && sIdx % 2 === 0) {
        // ONLY pair predator near a herbivore of the SAME biome!
        const allowed = getAllowedBiomes(species);
        const sameBiomeTerr = herbivoreTerritories.find((t) => allowed.includes(t.biome));
        let foundNear = false;
        if (sameBiomeTerr) {
          for (let attempt = 0; attempt < 12; attempt += 1) {
            const ang = seededRand(planetSeed + sIdx * 53 + attempt * 19) * Math.PI * 2;
            const tx = sameBiomeTerr.x + Math.cos(ang) * 115;
            const tz = sameBiomeTerr.z + Math.sin(ang) * 115;
            if (
              isSafeWildDryLocation(tx, tz, waterLevel, getGroundY, villageX, villageZ) &&
              doesPointMatchSpeciesBiome(getBiomeWeights(tx, tz), species, false)
            ) {
              anchorX = tx;
              anchorZ = tz;
              foundNear = true;
              break;
            }
          }
        }
        if (!foundNear) {
          const spot = takeLandSpot(species);
          if (!spot) return;
          anchorX = spot.x;
          anchorZ = spot.z;
        }
        roamRadius = 175;
      } else {
        const spot = takeLandSpot(species);
        if (!spot) return;
        anchorX = spot.x;
        anchorZ = spot.z;
        roamRadius = 155;
        if (species.diet === 'herbivore') {
          herbivoreTerritories.push({ x: anchorX, z: anchorZ, biome: species.biome });
        }
      }
    }

    herds.push({
      id: herdId,
      species,
      traits,
      homeX: anchorX,
      homeZ: anchorZ,
      anchorX,
      anchorZ,
      shoreX,
      shoreZ,
      waterX,
      waterZ,
      isAmphibious: isAmphibiousHerd,
      driftAngle: seededRand(planetSeed + sIdx * 29) * Math.PI * 2,
      roamRadius,
      maxMembers: Math.min(6, groupSize + 1),
      reproTimer: 36 + seededRand(planetSeed + sIdx * 17) * 26,
    });

    const subtitle = species.isDomestic
      ? `گونه اهلی دهکده · زیست‌بوم ${BIOME_LABELS_FA[species.biome]}`
      : isAmphibiousHerd
        ? `دوزیست ساحلی ${BIOME_LABELS_FA[species.biome]} · ${DIET_LABELS_FA[species.diet]}`
        : `حیات‌وحش ${BIOME_LABELS_FA[species.biome]} · ${DIET_LABELS_FA[species.diet]}`;

    const cappedGroupSize = Math.max(
      1,
      Math.min(groupSize, Math.round(groupSize * densityScale)),
    );
    for (let m = 0; m < cappedGroupSize; m += 1) {
      if (agents.length >= effectiveMaxCreatures) break;
      const mSeed = planetSeed + sIdx * 131 + m * 23;
      const r1 = seededRand(mSeed + 5);
      const r2 = seededRand(mSeed + 19);
      const r3 = seededRand(mSeed + 41);

      const offsetAngle = (m / groupSize) * Math.PI * 2 + r1 * 0.6;
      const spreadDist =
        species.habitat === 'air'
          ? 18 + m * 9
          : isAmphibiousHerd
            ? 5 + m * 3.2
            : species.habitat === 'water'
              ? 10 + m * 5.5
              : 6 + m * 3.5;

      const startInWater = isAmphibiousHerd && (species.habitat === 'water' ? m % 3 !== 0 : m % 2 === 1);
      const baseAnchorX = startInWater && waterX !== undefined ? waterX : anchorX;
      const baseAnchorZ = startInWater && waterZ !== undefined ? waterZ : anchorZ;

      let sx = baseAnchorX + Math.cos(offsetAngle) * spreadDist;
      let sz = baseAnchorZ + Math.sin(offsetAngle) * spreadDist;

      let sy = 0;
      let preferredDepthOffset = 2.6;
      let flightBaseAlt = 80;
      let flightClearance = 34;
      let initialState: AnimalBehaviorState =
        species.habitat === 'water' ? 'swimming' : species.habitat === 'air' ? 'flying' : 'grazing';
      let initialSwimBlend = species.habitat === 'water' ? 1 : 0;

      if (isAmphibiousHerd) {
        let gY = getGroundY(sx, sz);
        if (startInWater) {
          if (gY >= waterLevel - 0.6) {
            sx = waterX!;
            sz = waterZ!;
            gY = getGroundY(sx, sz);
          }
          preferredDepthOffset =
            traits.archetype === 'crab'
              ? Math.max(0.8, waterLevel - gY - 0.3)
              : species.id === 'sea_turtle'
                ? 0.9 + r2 * 1.4
                : 0.35 + r2 * 0.65;
          sy = Math.max(gY + 0.3, Math.min(waterLevel - 0.15, waterLevel - preferredDepthOffset));
          initialState = 'swimming';
          initialSwimBlend = 1;
        } else {
          if (gY < waterLevel + 0.2) {
            sx = shoreX!;
            sz = shoreZ!;
            gY = getGroundY(sx, sz);
          }
          preferredDepthOffset = species.id === 'sea_turtle' ? 1.1 + r2 * 1.2 : 0.4 + r2 * 0.6;
          sy = Math.max(waterLevel, gY);
          initialState = 'grazing';
          initialSwimBlend = 0;
        }
      } else if (species.habitat === 'water') {
        let gY = getGroundY(sx, sz);
        if (gY >= waterLevel - 0.8) {
          sx = anchorX;
          sz = anchorZ;
          gY = getGroundY(sx, sz);
        }
        const maxSwimY = waterLevel - Math.max(0.9, traits.worldScale * 0.28);
        const minSwimY = Math.min(maxSwimY - 0.25, gY + Math.max(0.6, traits.worldScale * 0.24));
        preferredDepthOffset =
          traits.archetype === 'crab'
            ? Math.max(0.9, waterLevel - minSwimY - 0.25)
            : 1.4 + r2 * Math.min(5.5, Math.max(1.2, maxSwimY - minSwimY));
        sy = Math.max(minSwimY, Math.min(maxSwimY, waterLevel - preferredDepthOffset));
      } else if (species.habitat === 'air') {
        const gY = getGroundY(sx, sz);
        const isSmallInsect = traits.archetype === 'insect_air';
        flightClearance = isSmallInsect ? 14 + r2 * 12 : 34 + r2 * 30;
        flightBaseAlt = Math.max(
          waterLevel + (isSmallInsect ? 22 : 68) + r3 * 36,
          gY + flightClearance,
        );
        sy = flightBaseAlt;
      } else {
        let gY = getSurfaceY(sx, sz, getGroundY, species.isDomestic, villageX, villageZ, villageGroundY);
        if (gY < waterLevel + 0.2) {
          sx = anchorX;
          sz = anchorZ;
          gY = getSurfaceY(sx, sz, getGroundY, species.isDomestic, villageX, villageZ, villageGroundY);
        }
        sy = Math.max(waterLevel, gY);
      }

      const maxAge = (175 + r1 * 80) * (species.scale > 1.2 ? 1.2 : 1.0);
      const startAge = maxAge * (0.24 + r2 * 0.36);
      const worldSpeed = species.speed * (species.habitat === 'water' ? 2.15 : 2.05) * (0.9 + r2 * 0.2);

      const agentId = `${species.id}_${sIdx}_${m}`;
      const routine = createWildlifeRoutineState({
        id: agentId,
        diet: species.diet,
        home: { x: anchorX, y: sy, z: anchorZ },
        position: { x: sx, y: sy, z: sz },
        roamRadius,
        baseSpeed: worldSpeed,
        hunger: 18 + r1 * 34,
        phase: r3 * Math.PI * 2,
        worldLimit: WORLD_LIMIT,
      });

      agents.push({
        id: agentId,
        species,
        traits,
        herdId,
        label: species.name,
        subtitle,
        isBaby: false,
        homeX: anchorX,
        homeZ: anchorZ,
        roamRadius,
        x: sx,
        y: sy,
        z: sz,
        vx: Math.cos(offsetAngle) * worldSpeed * 0.4,
        vy: 0,
        vz: Math.sin(offsetAngle) * worldSpeed * 0.4,
        yaw: offsetAngle,
        pitch: 0,
        roll: 0,
        baseSpeed: worldSpeed,
        phase: r3 * Math.PI * 2,
        wanderAngle: offsetAngle,
        wanderTimer: 2 + r1 * 4,
        flightCenterX: anchorX + (r1 - 0.5) * 40,
        flightCenterZ: anchorZ + (r2 - 0.5) * 40,
        flightRadiusX: (traits.archetype === 'insect_air' ? 55 : 145) + r1 * 90,
        flightRadiusZ: (traits.archetype === 'insect_air' ? 48 : 125) + r2 * 85,
        flightBaseAlt,
        flightClearance,
        flightAngularSpeed:
          (traits.archetype === 'insect_air'
            ? 0.18 + species.speed * 0.032
            : 0.12 + species.speed * 0.018) *
          (0.88 + r3 * 0.24),
        flightFigureEight: (sIdx + m) % 3 === 0,
        preferredDepthOffset,
        isAmphibious: isAmphibiousHerd,
        shoreX: shoreX ?? anchorX,
        shoreZ: shoreZ ?? anchorZ,
        waterX: waterX ?? anchorX,
        waterZ: waterZ ?? anchorZ,
        amphibiousSwimMode: startInWater,
        amphibiousTimer: 10 + r2 * 18,
        swimBlend: initialSwimBlend,
        state: initialState,
        age: startAge,
        maxAge,
        hunger: 18 + r1 * 34,
        targetPreyId: null,
        fleeFromId: null,
        sleepBlend: 0,
        reactionStartSec: -10,
        alive: true,
        routine,
      });
    }
  });

  return { agents, herds };
}

// =============================================================================
// Main PlanetWildlife3D Component
// =============================================================================
export const PlanetWildlife3D: React.FC<PlanetWildlife3DProps> = ({
  planetId = 'home_planet',
  seedSkin,
  biomeTheme,
  oceanLevel,
  builtFarmsCount = 0,
  tamedBeastKeys,
  onOpenTameModal,
  selectedCreatureId,
  onSelectCreature,
  selectedCreaturePosRef,
  getGroundY,
  getBiomeWeights,
  villageOrigin = [DEFAULT_VILLAGE_X, DEFAULT_VILLAGE_Z],
  villageGroundY = 0,
  prefersReducedMotion,
  focusTargetRef,
  timeOfDayRef,
  timeOfDay,
  graphicsQuality = 'high',
  thermalPresetId,
  obstacles,
  race,
  cityPlacements,
  hiredMercenaryIds,
  onSelectMercenary,
  onUnderwaterHubsReady,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeThermalPresetId, setActiveThermalPresetId] = useState<ThermalPresetId>(
    () => resolveInitialThermalProfile(thermalPresetId).presetId,
  );
  const [villageX, villageZ] = villageOrigin;
  const effectiveWaterLevel = Number.isFinite(oceanLevel) ? oceanLevel : DEFAULT_WATER_LEVEL;

  // Centralized mutable ecosystem & rig registry (zero React re-renders per frame)
  const agentsRef = useRef<CreatureSimAgent[]>([]);
  const herdsRef = useRef<HerdAnchor[]>([]);
  const rigsRef = useRef<Map<string, CreatureRigHandle>>(new Map());
  const nextSpawnSeqRef = useRef(1);
  const lifecycleAccumRef = useRef(0);
  const hudSyncAccumRef = useRef(0);
  const selectedIdRef = useRef<string | null>(null);
  const onSelectCreatureRef = useRef(onSelectCreature);
  onSelectCreatureRef.current = onSelectCreature;
  const tamedBeastKeysRef = useRef(tamedBeastKeys);
  tamedBeastKeysRef.current = tamedBeastKeys;
  const obstaclesRef = useRef<ReadonlyArray<CollisionCircle> | undefined>(obstacles);
  obstaclesRef.current = obstacles;
  const [rosterVersion, setRosterVersion] = useState(0);

  // Sync external controlled selection (e.g. when user clicks "بازگشت به نمای کلی سیاره")
  useEffect(() => {
    if (selectedCreatureId === undefined) return;
    setSelectedId(selectedCreatureId);
    selectedIdRef.current = selectedCreatureId;
    if (!selectedCreatureId && selectedCreaturePosRef) {
      selectedCreaturePosRef.current = null;
    }
  }, [selectedCreatureId, selectedCreaturePosRef]);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    setSelectedId(null);
    selectedIdRef.current = null;
    if (selectedCreaturePosRef) {
      selectedCreaturePosRef.current = null;
    }
    onSelectCreatureRef.current?.(null);
  }, [seedSkin.id, planetId, selectedCreaturePosRef]);

  const registerRig = useCallback((id: string, rig: CreatureRigHandle | null) => {
    if (rig) {
      rigsRef.current.set(id, rig);
    } else {
      rigsRef.current.delete(id);
    }
  }, []);

  useEffect(() => {
    setActiveThermalPresetId(resolveInitialThermalProfile(thermalPresetId).presetId);
  }, [thermalPresetId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleThermalChange = (event: Event) => {
      const customEvent = event as CustomEvent<ThermalPresetId | undefined>;
      const detail = customEvent?.detail;
      setActiveThermalPresetId(
        isThermalPresetId(detail) ? detail : resolveInitialThermalProfile(thermalPresetId).presetId,
      );
    };
    window.addEventListener(THERMAL_PROFILE_CHANGE_EVENT, handleThermalChange);
    return () => {
      window.removeEventListener(THERMAL_PROFILE_CHANGE_EVENT, handleThermalChange);
    };
  }, [thermalPresetId]);

  const agentCaps = useMemo(
    () => getLivingWorldAgentCaps(graphicsQuality),
    [graphicsQuality],
  );

  const wildlifeThermalBudget = useMemo(
    () => resolveWildlifeThermalBudget(activeThermalPresetId),
    [activeThermalPresetId],
  );

  const crowdBatchPolicy = useMemo(
    () => resolveCrowdThermalBatchPolicy(activeThermalPresetId),
    [activeThermalPresetId],
  );

  const planetEnvSnapshot = useMemo(
    () => deriveEnvironmentSnapshotForWildlife(biomeTheme, effectiveWaterLevel, seedSkin),
    [biomeTheme, effectiveWaterLevel, seedSkin],
  );

  const activeEcosystemBiomes = useMemo(
    () => classifyActivePlanetBiomes(planetEnvSnapshot),
    [planetEnvSnapshot],
  );

  const layerBudget = useMemo(
    () => resolveLivingWorldLayerBudget(graphicsQuality, activeThermalPresetId),
    [graphicsQuality, activeThermalPresetId],
  );

  const effectiveWildlifeCap = Math.min(
    agentCaps.maxWildlife,
    wildlifeThermalBudget.maxActiveWildlife,
    crowdBatchPolicy.maxWildlife,
    layerBudget.maxWildlifeCreatures,
  );
  const effectiveHerdCap = Math.min(
    wildlifeThermalBudget.maxHerds,
    layerBudget.maxWildlifeHerds,
  );

  // Build planet-tailored biodiversity respecting thermal & graphicsQuality agent caps
  const initialEcosystem = useMemo(
    () =>
      buildSmartPlanetEcosystem({
        planetId,
        seedSkin,
        biomeTheme,
        waterLevel: effectiveWaterLevel,
        getGroundY,
        getBiomeWeights,
        villageX,
        villageZ,
        villageGroundY,
        maxCreatures: effectiveWildlifeCap,
        maxHerds: effectiveHerdCap,
        activeEcosystemBiomes,
      }),
    [
      planetId,
      seedSkin,
      biomeTheme,
      effectiveWaterLevel,
      getGroundY,
      getBiomeWeights,
      villageX,
      villageZ,
      villageGroundY,
      effectiveWildlifeCap,
      effectiveHerdCap,
      activeEcosystemBiomes,
    ],
  );

  useEffect(() => {
    agentsRef.current = initialEcosystem.agents;
    herdsRef.current = initialEcosystem.herds;
    nextSpawnSeqRef.current = 1;
    lifecycleAccumRef.current = 0;
    setRosterVersion((v) => v + 1);
  }, [initialEcosystem]);

  // ===========================================================================
  // SINGLE Centralized useFrame: Ecosystem AI + Habitat Rules + Rig Animation
  // ===========================================================================
  useFrame(({ clock, camera }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = prefersReducedMotion ? 0 : clock.getElapsedTime();

    const currentHour =
      timeOfDayRef !== undefined
        ? timeOfDayRef.current
        : timeOfDay !== undefined
          ? timeOfDay
          : (9.5 + t * (24 / 120)) % 24;
    const isNight = currentHour > 20 || currentHour < 5;

    const agents = agentsRef.current;
    const herds = herdsRef.current;
    const rigs = rigsRef.current;
    const activeSelectedId = selectedIdRef.current;
    const isMedium = graphicsQuality !== 'high';
    const activeObstacles = obstaclesRef.current;

    const fx = focusTargetRef ? focusTargetRef.current.x : camera.position.x;
    const fz = focusTargetRef ? focusTargetRef.current.z : camera.position.z;

    let rosterChanged = false;

    if (!prefersReducedMotion && agents.length > 0) {
      // 1) Slowly drift herd/school anchors within their valid habitat & biome
      for (let h = 0; h < herds.length; h += 1) {
        const herd = herds[h];
        const hab = herd.species.habitat;
        if (hab === 'air') continue;

        // Amphibious herds gently oscillate between their coastal shore bank and adjacent water
        if (
          herd.isAmphibious &&
          herd.shoreX !== undefined &&
          herd.shoreZ !== undefined &&
          herd.waterX !== undefined &&
          herd.waterZ !== undefined
        ) {
          herd.driftAngle += dt * (0.045 + (h % 3) * 0.012);
          const blend = 0.5 + 0.5 * Math.sin(herd.driftAngle);
          const midX = herd.shoreX + (herd.waterX - herd.shoreX) * blend;
          const midZ = herd.shoreZ + (herd.waterZ - herd.shoreZ) * blend;
          herd.anchorX = THREE.MathUtils.lerp(herd.anchorX, midX, Math.min(1, dt * 0.25));
          herd.anchorZ = THREE.MathUtils.lerp(herd.anchorZ, midZ, Math.min(1, dt * 0.25));
          continue;
        }

        if (hab === 'land' && isNight && (herd.species.isDomestic || herd.species.diet !== 'carnivore')) {
          continue;
        }

        herd.driftAngle += dt * (0.065 + (h % 4) * 0.018);
        const orbitR = herd.species.isDomestic ? 38 : herd.roamRadius * 0.5;
        const targetAX = herd.homeX + Math.cos(herd.driftAngle) * orbitR;
        const targetAZ = herd.homeZ + Math.sin(herd.driftAngle * 0.85) * orbitR;

        if (hab === 'water') {
          const gY = getGroundY(targetAX, targetAZ);
          if (gY < effectiveWaterLevel - 1.5) {
            herd.anchorX = THREE.MathUtils.lerp(herd.anchorX, targetAX, Math.min(1, dt * 0.3));
            herd.anchorZ = THREE.MathUtils.lerp(herd.anchorZ, targetAZ, Math.min(1, dt * 0.3));
          }
        } else {
          const gY = getSurfaceY(
            targetAX,
            targetAZ,
            getGroundY,
            herd.species.isDomestic,
            villageX,
            villageZ,
            villageGroundY,
          );
          const biomeOk =
            herd.species.isDomestic ||
            doesPointMatchSpeciesBiome(getBiomeWeights(targetAX, targetAZ), herd.species, false);
          if (gY >= effectiveWaterLevel + 1.0 && biomeOk) {
            herd.anchorX = THREE.MathUtils.lerp(herd.anchorX, targetAX, Math.min(1, dt * 0.35));
            herd.anchorZ = THREE.MathUtils.lerp(herd.anchorZ, targetAZ, Math.min(1, dt * 0.35));
          }
        }
      }

      // 2) Simulate every creature according to its habitat (air / water / land)
      for (let i = 0; i < agents.length; i += 1) {
        const a = agents[i];
        if (!a.alive) continue;

        const sp = a.species;
        const tr = a.traits;

        // Aging & juvenile maturation
        a.age += dt * 0.9;
        if (a.isBaby && a.age >= a.maxAge * 0.2) {
          a.isBaby = false;
          a.label = sp.name;
        }

        // Natural lifespan renewal (preserves tamed companions and species biodiversity)
        const isProtectedTamed =
          !sp.isDomestic && Boolean(tamedBeastKeys?.has(buildBeastKey(planetId, a.id)));
        if (a.age >= a.maxAge && !isProtectedTamed) {
          let sameSpeciesAlive = 0;
          for (let k = 0; k < agents.length; k += 1) {
            if (agents[k].alive && agents[k].species.id === sp.id) sameSpeciesAlive += 1;
          }
          if (sameSpeciesAlive > 3) {
            a.alive = false;
            rosterChanged = true;
            continue;
          } else {
            a.age = a.maxAge * 0.25;
          }
        }

        // =====================================================================
        // HABITAT A: AIR (Curved 3D flight paths high over mountains & forests)
        // =====================================================================
        if (sp.habitat === 'air') {
          a.state = 'flying';
          a.hunger = 14 + (Math.sin(t * 0.16 + a.phase) * 0.5 + 0.5) * 34;
          const nightFactor = isNight && !tr.isOwl && !tr.isBat ? 0.55 : 1.0;
          const angSpd = a.flightAngularSpeed * nightFactor;
          const theta = t * angSpd + a.phase;
          const sway = theta * 2 + a.phase * 0.7;
          const drift = t * (angSpd * 0.25) + a.phase;

          const nextX = Math.max(
            -WORLD_LIMIT,
            Math.min(
              WORLD_LIMIT,
              a.flightCenterX +
                Math.cos(theta) * a.flightRadiusX +
                Math.sin(sway) * (a.flightRadiusX * 0.2) +
                Math.cos(drift) * 26,
            ),
          );
          const nextZ = Math.max(
            -WORLD_LIMIT,
            Math.min(
              WORLD_LIMIT,
              a.flightFigureEight
                ? a.flightCenterZ +
                    Math.sin(theta * 2) * (a.flightRadiusZ * 0.65) +
                    Math.cos(theta) * (a.flightRadiusZ * 0.22)
                : a.flightCenterZ +
                    Math.sin(theta) * a.flightRadiusZ +
                    Math.cos(sway) * (a.flightRadiusZ * 0.2),
            ),
          );

          const dx = nextX - a.x;
          const dz = nextZ - a.z;
          const invDt = dt > 0.001 ? 1 / dt : 60;
          a.vx = dx * invDt;
          a.vz = dz * invDt;
          a.x = nextX;
          a.z = nextZ;

          // Keep high above mountains & forests with smooth undulating soaring altitude
          const terrainY = getGroundY(a.x, a.z);
          const waveY =
            Math.sin(theta * 2 + a.phase) * 6.5 + Math.cos(theta * 3 - a.phase) * 2.5;
          const minSafeY = Math.max(effectiveWaterLevel + 20, terrainY + a.flightClearance);
          const targetY = Math.max(a.flightBaseAlt + waveY, minSafeY);
          const prevY = a.y;
          a.y = THREE.MathUtils.damp(a.y, targetY, 2.8, dt);
          a.vy = (a.y - prevY) * invDt;

          const horizSpd = Math.hypot(a.vx, a.vz) + 0.001;
          const desiredYaw = Math.atan2(a.vx, a.vz);
          const dYaw = Math.atan2(Math.sin(desiredYaw - a.yaw), Math.cos(desiredYaw - a.yaw));
          a.yaw += dYaw * Math.min(1, dt * 6.0);
          a.pitch = THREE.MathUtils.damp(
            a.pitch,
            Math.max(-0.45, Math.min(0.45, -Math.atan2(a.vy, horizSpd) * 0.65)),
            4.5,
            dt,
          );
          a.roll = THREE.MathUtils.damp(
            a.roll,
            Math.max(-0.5, Math.min(0.5, -dYaw * 1.6)),
            4.0,
            dt,
          );
          continue;
        }

        // =====================================================================
        // HABITAT AB: AMPHIBIOUS & COASTAL (Walks shore <-> enters & swims water)
        // =====================================================================
        if (a.isAmphibious) {
          a.hunger = 14 + (Math.sin(t * 0.14 + a.phase * 1.1) * 0.5 + 0.5) * 34;

          const isOceanPrimary = sp.habitat === 'water';
          // Cycle between basking/roaming on coastal rocks and swimming out into water
          a.amphibiousTimer -= dt;
          if (a.amphibiousTimer <= 0) {
            if (isNight && !isOceanPrimary && a.amphibiousSwimMode) {
              // Land-anchored coastal species rest on shore at night
              a.amphibiousSwimMode = false;
              a.amphibiousTimer = 18 + seededRand(t * 1.7 + a.phase * 11 + i) * 14;
            } else {
              a.amphibiousSwimMode = !a.amphibiousSwimMode;
              const baseDuration = a.amphibiousSwimMode
                ? isOceanPrimary
                  ? 22
                  : 16
                : isOceanPrimary
                  ? 12
                  : 15;
              a.amphibiousTimer = baseDuration + seededRand(t * 2.3 + a.phase * 19 + i) * 14;
            }
          }

          const curTerrainY = getGroundY(a.x, a.z);
          const curWaterDepth = effectiveWaterLevel - curTerrainY;
          const currentlyInWater = curWaterDepth > 0.28;
          const shouldSleepOnShore =
            isNight && !isOceanPrimary && !a.amphibiousSwimMode && !currentlyInWater;

          let steerX = 0;
          let steerZ = 0;

          if (shouldSleepOnShore) {
            a.vx = THREE.MathUtils.damp(a.vx, 0, 4.2, dt);
            a.vz = THREE.MathUtils.damp(a.vz, 0, 4.2, dt);
          } else {
            // Separation from nearby creatures + gentle school/herd cohesion
            let sepX = 0;
            let sepZ = 0;
            let cohX = 0;
            let cohZ = 0;
            let groupCount = 0;
            const minSep = tr.worldScale * 1.95;
            const minSepSq = minSep * minSep;

            for (let j = 0; j < agents.length; j += 1) {
              if (i === j) continue;
              const other = agents[j];
              if (!other.alive || other.species.habitat === 'air') continue;
              const dx = a.x - other.x;
              const dz = a.z - other.z;
              const dSq = dx * dx + dz * dz;
              if (dSq > 0.001 && dSq < minSepSq) {
                const d = Math.sqrt(dSq);
                const push = (minSep - d) / minSep;
                sepX += (dx / d) * push * 18;
                sepZ += (dz / d) * push * 18;
              }
              if (other.herdId === a.herdId && dSq < 110 * 110) {
                cohX += other.x;
                cohZ += other.z;
                groupCount += 1;
              }
            }

            steerX += sepX;
            steerZ += sepZ;

            if (groupCount > 0) {
              const avgX = cohX / groupCount;
              const avgZ = cohZ / groupCount;
              const toC = Math.hypot(avgX - a.x, avgZ - a.z);
              if (toC > 10) {
                steerX += ((avgX - a.x) / toC) * Math.min(7.5, toC * 0.22);
                steerZ += ((avgZ - a.z) / toC) * Math.min(7.5, toC * 0.22);
              }
            }

            // Target either the coastal water zone or the rocky shore bank
            const goalX = a.amphibiousSwimMode ? a.waterX : a.shoreX;
            const goalZ = a.amphibiousSwimMode ? a.waterZ : a.shoreZ;
            const gdx = goalX - a.x;
            const gdz = goalZ - a.z;
            const gdist = Math.hypot(gdx, gdz);
            if (gdist > 9) {
              const pull = Math.min(16, 4.5 + (gdist - 9) * 0.26);
              steerX += (gdx / gdist) * pull;
              steerZ += (gdz / gdist) * pull;
            }

            // Smooth organic wander along the shoreline / coastal waters
            a.wanderTimer -= dt;
            if (a.wanderTimer <= 0) {
              a.wanderTimer = 2.4 + seededRand(t * 2.7 + a.phase * 15 + i) * 3.6;
              a.wanderAngle += (seededRand(t * 6.3 + i * 21) - 0.5) * 1.75;
            }
            const wanderForce = a.amphibiousSwimMode ? 6.8 : 4.8;
            steerX += Math.cos(a.wanderAngle) * wanderForce;
            steerZ += Math.sin(a.wanderAngle) * wanderForce;

            // Keep within coastal territory radius around the shoreline anchor
            const homeDx = a.homeX - a.x;
            const homeDz = a.homeZ - a.z;
            const homeDist = Math.hypot(homeDx, homeDz);
            const maxCoastalRange = Math.max(85, a.roamRadius * 1.15);
            if (homeDist > maxCoastalRange && homeDist > 0.01) {
              const pull = Math.min(24, (homeDist - maxCoastalRange) * 0.5);
              steerX += (homeDx / homeDist) * pull;
              steerZ += (homeDz / homeDist) * pull;
            }

            // Avoid player village core & central volcano magma crater
            const vdx = a.x - villageX;
            const vdz = a.z - villageZ;
            const vDist = Math.hypot(vdx, vdz);
            if (vDist < 96 && vDist > 0.01) {
              steerX += (vdx / vDist) * 24;
              steerZ += (vdz / vDist) * 24;
            }
            const voldx = a.x - 580;
            const voldz = a.z + 80;
            const volDist = Math.hypot(voldx, voldz);
            if (volDist < 136 && volDist > 0.01) {
              steerX += (voldx / volDist) * 24;
              steerZ += (voldz / volDist) * 24;
            }

            // World edge steering
            if (a.x > WORLD_LIMIT - 16) steerX -= 24;
            else if (a.x < -WORLD_LIMIT + 16) steerX += 24;
            if (a.z > WORLD_LIMIT - 16) steerZ -= 24;
            else if (a.z < -WORLD_LIMIT + 16) steerZ += 24;

            // Lookahead check: keep strictly inside native biome & near coastline elevation
            const curSpeed = Math.hypot(a.vx, a.vz);
            const dirX = curSpeed > 0.2 ? a.vx / curSpeed : Math.sin(a.yaw);
            const dirZ = curSpeed > 0.2 ? a.vz / curSpeed : Math.cos(a.yaw);

            if (!currentlyInWater && activeObstacles && activeObstacles.length > 0) {
              const avoid = computeObstacleAvoidanceSteer(
                a.x,
                a.z,
                dirX,
                dirZ,
                tr.worldScale * 0.65,
                activeObstacles,
                14,
                26,
                i % 2 === 0 ? 1 : -1,
              );
              steerX += avoid.steerX;
              steerZ += avoid.steerZ;
            }

            const probeX = a.x + dirX * 16;
            const probeZ = a.z + dirZ * 16;
            const probeGroundY = getGroundY(probeX, probeZ);
            const probeBiomeOk =
              sp.biome === 'ocean' ||
              doesPointMatchSpeciesBiome(getBiomeWeights(probeX, probeZ), sp, true);
            const tooHighInland = probeGroundY > effectiveWaterLevel + 13.5;

            if (!probeBiomeOk || tooHighInland) {
              const backX = a.amphibiousSwimMode ? a.waterX : a.shoreX;
              const backZ = a.amphibiousSwimMode ? a.waterZ : a.shoreZ;
              const bd = Math.hypot(backX - a.x, backZ - a.z) || 1;
              steerX += ((backX - a.x) / bd) * 32;
              steerZ += ((backZ - a.z) / bd) * 32;
            }

            // Swimming is smoother & faster for turtles/seals/penguins than crawling on shore
            const modeSpeedMult = currentlyInWater
              ? tr.archetype === 'turtle' || tr.archetype === 'penguin' || tr.isPinniped
                ? 1.28
                : 1.05
              : tr.archetype === 'turtle'
                ? 0.62
                : 0.85;
            const maxSpd = a.baseSpeed * modeSpeedMult * (a.isBaby ? 0.86 : 1.0);

            a.vx += steerX * dt * 1.35;
            a.vz += steerZ * dt * 1.35;
            const nextSpd = Math.hypot(a.vx, a.vz);
            if (nextSpd > maxSpd) {
              a.vx = (a.vx / nextSpd) * maxSpd;
              a.vz = (a.vz / nextSpd) * maxSpd;
            } else if (currentlyInWater && nextSpd < maxSpd * 0.35) {
              a.vx += dirX * maxSpd * 0.28 * dt;
              a.vz += dirZ * maxSpd * 0.28 * dt;
            }
            const drag = currentlyInWater ? 0.25 : 0.55;
            a.vx *= Math.max(0, 1 - dt * drag);
            a.vz *= Math.max(0, 1 - dt * drag);
          }

          let nextX = a.x + a.vx * dt;
          let nextZ = a.z + a.vz * dt;
          const nextGroundRaw = getGroundY(nextX, nextZ);

          // Resolve 3D rock/tree obstacles when walking on dry shoreline
          if (nextGroundRaw >= effectiveWaterLevel - 0.35 && activeObstacles && activeObstacles.length > 0) {
            const resolved = resolveCircleCollisions(
              nextX,
              nextZ,
              tr.worldScale * 0.55,
              activeObstacles,
              2,
            );
            if (resolved.collided) {
              nextX = resolved.x;
              nextZ = resolved.z;
            }
          }

          // Hard guard: never cross into alien biome (e.g. basalt_tortoise never leaves volcanic coast)
          const nextBiomeOk =
            sp.biome === 'ocean' ||
            doesPointMatchSpeciesBiome(getBiomeWeights(nextX, nextZ), sp, true);
          const nextGroundY = getGroundY(nextX, nextZ);

          if (nextBiomeOk && nextGroundY <= effectiveWaterLevel + 16) {
            a.x = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, nextX));
            a.z = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, nextZ));
          } else {
            const safeX = a.amphibiousSwimMode ? a.waterX : a.shoreX;
            const safeZ = a.amphibiousSwimMode ? a.waterZ : a.shoreZ;
            const sd = Math.hypot(safeX - a.x, safeZ - a.z) || 1;
            a.vx = ((safeX - a.x) / sd) * a.baseSpeed * 0.6;
            a.vz = ((safeZ - a.z) / sd) * a.baseSpeed * 0.6;
            a.wanderAngle = Math.atan2(a.vz, a.vx);
          }

          // Seamless shore <-> water surface/submerged height & buoyancy blending
          const finalGroundY = getGroundY(a.x, a.z);
          const waterDepth = effectiveWaterLevel - finalGroundY;
          const inWaterNow = waterDepth > 0.28;

          if (inWaterNow) {
            a.state = 'swimming';
            a.swimBlend = THREE.MathUtils.damp(a.swimBlend, 1, 3.8, dt);

            let targetSwimY: number;
            if (sp.id === 'sea_turtle') {
              // Sea turtles glide gracefully on and beneath the water surface
              const diveOffset = Math.min(
                2.8,
                Math.max(0.28, Math.min(a.preferredDepthOffset, waterDepth * 0.52)),
              );
              const waveBob = Math.sin(t * 1.15 + a.phase) * 0.42;
              targetSwimY = Math.max(
                finalGroundY + Math.max(0.42, tr.worldScale * 0.2),
                Math.min(effectiveWaterLevel - 0.16, effectiveWaterLevel - diveOffset + waveBob),
              );
            } else if (tr.archetype === 'crab') {
              // Crabs wade across shallow coastal beds and shoreline surf
              targetSwimY = Math.max(
                finalGroundY + 0.1,
                Math.min(effectiveWaterLevel - 0.25, effectiveWaterLevel - waterDepth * 0.85),
              );
            } else {
              // Basalt tortoise, crocodile, salamander, penguin, seal & walrus:
              // swim buoyant right on & slightly under WATER_LEVEL
              const submergeOffset = Math.min(1.05, Math.max(0.08, waterDepth * 0.26));
              const waveBob = Math.sin(t * 1.45 + a.phase) * 0.16;
              targetSwimY = Math.max(
                finalGroundY + 0.16,
                Math.min(effectiveWaterLevel - 0.04, effectiveWaterLevel - submergeOffset + waveBob),
              );
            }

            const prevY = a.y;
            a.y = THREE.MathUtils.damp(a.y, targetSwimY, 4.6, dt);
            a.vy = dt > 0.001 ? (a.y - prevY) / dt : 0;

            const hSpd = Math.hypot(a.vx, a.vz);
            if (hSpd > 0.2) {
              const desiredYaw = Math.atan2(a.vx, a.vz);
              const dYaw = Math.atan2(Math.sin(desiredYaw - a.yaw), Math.cos(desiredYaw - a.yaw));
              a.yaw += dYaw * Math.min(1, dt * 4.8);
              a.pitch = THREE.MathUtils.damp(
                a.pitch,
                Math.max(-0.28, Math.min(0.28, -Math.atan2(a.vy, hSpd) * 0.55)),
                4.2,
                dt,
              );
              a.roll = THREE.MathUtils.damp(
                a.roll,
                Math.max(-0.24, Math.min(0.24, -dYaw * 0.55)),
                3.6,
                dt,
              );
            }
          } else {
            a.state = shouldSleepOnShore ? 'sleeping' : 'grazing';
            a.swimBlend = THREE.MathUtils.damp(a.swimBlend, 0, 4.2, dt);
            a.y = THREE.MathUtils.damp(a.y, finalGroundY, 10, dt);
            a.vy = 0;

            const hSpd = Math.hypot(a.vx, a.vz);
            if (hSpd > 0.2) {
              const desiredYaw = Math.atan2(a.vx, a.vz);
              const dYaw = Math.atan2(Math.sin(desiredYaw - a.yaw), Math.cos(desiredYaw - a.yaw));
              a.yaw += dYaw * Math.min(1, dt * 5.2);
            }
            a.pitch = THREE.MathUtils.damp(a.pitch, 0, 5.0, dt);
            a.roll = THREE.MathUtils.damp(a.roll, 0, 5.0, dt);
          }
          continue;
        }

        // =====================================================================
        // HABITAT B: WATER (Strictly y < WATER_LEVEL - 0.5, swimming submerged)
        // =====================================================================
        if (sp.habitat === 'water') {
          a.state = 'swimming';
          a.hunger = 12 + (Math.sin(t * 0.14 + a.phase * 1.3) * 0.5 + 0.5) * 36;

          let sepX = 0;
          let sepZ = 0;
          let cohX = 0;
          let cohZ = 0;
          let aliX = 0;
          let aliZ = 0;
          let schoolCount = 0;

          const minSep = tr.worldScale * 1.85;
          const minSepSq = minSep * minSep;

          for (let j = 0; j < agents.length; j += 1) {
            if (i === j) continue;
            const other = agents[j];
            if (!other.alive || other.species.habitat !== 'water') continue;

            const dx = a.x - other.x;
            const dz = a.z - other.z;
            const dSq = dx * dx + dz * dz;
            if (dSq > 0.001 && dSq < minSepSq) {
              const d = Math.sqrt(dSq);
              const push = (minSep - d) / minSep;
              sepX += (dx / d) * push * 20;
              sepZ += (dz / d) * push * 20;
            }
            if (other.herdId === a.herdId && dSq < 140 * 140) {
              cohX += other.x;
              cohZ += other.z;
              aliX += other.vx;
              aliZ += other.vz;
              schoolCount += 1;
            }
          }

          let steerX = sepX;
          let steerZ = sepZ;

          if (schoolCount > 0) {
            const avgX = cohX / schoolCount;
            const avgZ = cohZ / schoolCount;
            const toC = Math.hypot(avgX - a.x, avgZ - a.z);
            if (toC > 7) {
              steerX += ((avgX - a.x) / toC) * Math.min(12, toC * 0.35);
              steerZ += ((avgZ - a.z) / toC) * Math.min(12, toC * 0.35);
            }
            steerX += (aliX / schoolCount) * 0.4;
            steerZ += (aliZ / schoolCount) * 0.4;
          }

          // Pull gently toward school's underwater anchor
          let anchorX = a.homeX;
          let anchorZ = a.homeZ;
          for (let h = 0; h < herds.length; h += 1) {
            if (herds[h].id === a.herdId) {
              anchorX = herds[h].anchorX;
              anchorZ = herds[h].anchorZ;
              break;
            }
          }
          const adx = anchorX - a.x;
          const adz = anchorZ - a.z;
          const adist = Math.hypot(adx, adz);
          if (adist > 24) {
            steerX += (adx / adist) * Math.min(14, (adist - 24) * 0.25);
            steerZ += (adz / adist) * Math.min(14, (adist - 24) * 0.25);
          }

          // Smooth organic underwater wander
          a.wanderTimer -= dt;
          if (a.wanderTimer <= 0) {
            a.wanderTimer = 2.0 + seededRand(t * 2.9 + a.phase * 13 + i) * 3.5;
            a.wanderAngle += (seededRand(t * 6.7 + i * 23) - 0.5) * 1.7;
          }
          steerX += Math.cos(a.wanderAngle) * 7.5;
          steerZ += Math.sin(a.wanderAngle) * 7.5;

          // World edge steering
          if (a.x > WORLD_LIMIT - 20) steerX -= 26;
          else if (a.x < -WORLD_LIMIT + 20) steerX += 26;
          if (a.z > WORLD_LIMIT - 20) steerZ -= 26;
          else if (a.z < -WORLD_LIMIT + 20) steerZ += 26;

          // Proactive shoreline avoidance (look ahead to stay in water y < WATER_LEVEL - 0.5)
          const curSpeed = Math.hypot(a.vx, a.vz);
          const dirX = curSpeed > 0.2 ? a.vx / curSpeed : Math.sin(a.yaw);
          const dirZ = curSpeed > 0.2 ? a.vz / curSpeed : Math.cos(a.yaw);
          const probeDist = Math.max(14, tr.worldScale * 3.5);
          const probeGroundY = getGroundY(a.x + dirX * probeDist, a.z + dirZ * probeDist);
          if (probeGroundY >= effectiveWaterLevel - 1.2) {
            const toHomeDist = Math.hypot(a.homeX - a.x, a.homeZ - a.z) || 1;
            steerX += ((a.homeX - a.x) / toHomeDist) * 34;
            steerZ += ((a.homeZ - a.z) / toHomeDist) * 34;
          }

          a.vx += steerX * dt * 1.4;
          a.vz += steerZ * dt * 1.4;
          const maxSwimSpd = a.baseSpeed * (a.isBaby ? 0.85 : 1.0);
          const nextSpd = Math.hypot(a.vx, a.vz);
          if (nextSpd > maxSwimSpd) {
            a.vx = (a.vx / nextSpd) * maxSwimSpd;
            a.vz = (a.vz / nextSpd) * maxSwimSpd;
          } else if (nextSpd < maxSwimSpd * 0.35) {
            // Keep aquatic creatures gracefully gliding forward
            a.vx += dirX * maxSwimSpd * 0.3 * dt;
            a.vz += dirZ * maxSwimSpd * 0.3 * dt;
          }

          const propX = a.x + a.vx * dt;
          const propZ = a.z + a.vz * dt;
          const propGroundY = getGroundY(propX, propZ);

          // Hard aquatic boundary enforcement: NEVER move where groundY >= WATER_LEVEL - 0.5
          if (propGroundY < effectiveWaterLevel - 0.5) {
            a.x = propX;
            a.z = propZ;
          } else {
            // Smooth bounce back toward guaranteed deep water home
            const toHomeD = Math.hypot(a.homeX - a.x, a.homeZ - a.z) || 1;
            a.vx = ((a.homeX - a.x) / toHomeD) * maxSwimSpd * 0.65;
            a.vz = ((a.homeZ - a.z) / toHomeD) * maxSwimSpd * 0.65;
            a.wanderAngle = Math.atan2(a.vz, a.vx);
          }

          const curGroundY = getGroundY(a.x, a.z);
          const maxSwimY = effectiveWaterLevel - Math.max(0.85, tr.worldScale * 0.26);
          const minSwimY = Math.min(maxSwimY - 0.2, curGroundY + Math.max(0.55, tr.worldScale * 0.22));
          const depthWave =
            tr.archetype === 'crab' ? 0.1 : Math.sin(t * 0.9 + a.phase) * 0.85;
          const targetSwimY =
            tr.archetype === 'crab'
              ? minSwimY + 0.15
              : Math.max(
                  minSwimY,
                  Math.min(maxSwimY, effectiveWaterLevel - a.preferredDepthOffset + depthWave),
                );

          const prevY = a.y;
          a.y = THREE.MathUtils.damp(a.y, targetSwimY, 4.0, dt);
          a.vy = dt > 0.001 ? (a.y - prevY) / dt : 0;

          const hSpd = Math.hypot(a.vx, a.vz);
          if (hSpd > 0.25) {
            const desiredYaw = Math.atan2(a.vx, a.vz);
            const dYaw = Math.atan2(Math.sin(desiredYaw - a.yaw), Math.cos(desiredYaw - a.yaw));
            a.yaw += dYaw * Math.min(1, dt * 5.2);
            a.pitch = THREE.MathUtils.damp(
              a.pitch,
              Math.max(-0.35, Math.min(0.35, -Math.atan2(a.vy, hSpd) * 0.65)),
              4.0,
              dt,
            );
            a.roll = THREE.MathUtils.damp(a.roll, Math.max(-0.3, Math.min(0.3, -dYaw * 0.7)), 3.5, dt);
          }
          continue;
        }

        // =====================================================================
        // HABITAT C: LAND (Driven by livingWorldRoutines ecosystem state machine)
        // =====================================================================
        // Locate nearest prey (for carnivores/omnivores) or predator threat (for herbivores/omnivores)
        let nearestPreyAgent: CreatureSimAgent | null = null;
        let nearestThreatAgent: CreatureSimAgent | null = null;

        if (!sp.isDomestic && (sp.diet === 'carnivore' || sp.diet === 'omnivore')) {
          let bestDistSq = 250 * 250;
          for (let j = 0; j < agents.length; j += 1) {
            const cand = agents[j];
            if (
              !cand.alive ||
              cand.species.habitat !== 'land' ||
              cand.species.isDomestic ||
              cand.species.diet !== 'herbivore'
            ) {
              continue;
            }
            const dSq = (cand.x - a.x) ** 2 + (cand.z - a.z) ** 2;
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              nearestPreyAgent = cand;
            }
          }
        }

        if (!sp.isDomestic && (sp.diet === 'herbivore' || sp.diet === 'omnivore')) {
          let threatDistSq = 108 * 108;
          for (let j = 0; j < agents.length; j += 1) {
            const pred = agents[j];
            if (
              !pred.alive ||
              pred.id === a.id ||
              pred.species.habitat !== 'land' ||
              pred.species.diet !== 'carnivore' ||
              pred.species.isDomestic
            ) {
              continue;
            }
            if (pred.state !== 'hunting' && pred.hunger < 50) continue;
            const dSq = (pred.x - a.x) ** 2 + (pred.z - a.z) ** 2;
            if (dSq < threatDistSq) {
              threatDistSq = dSq;
              nearestThreatAgent = pred;
            }
          }
        }

        // Sync current terrain coordinates into routine state & step zero-allocation ecosystem FSM
        const routine = a.routine;
        routine.position.x = a.x;
        routine.position.y = a.y;
        routine.position.z = a.z;
        routine.velocity.x = a.vx;
        routine.velocity.y = 0;
        routine.velocity.z = a.vz;
        routine.facingYaw = a.yaw;
        routine.hunger = a.hunger;

        let preyPosArg: RoutineVec3 | null = null;
        if (nearestPreyAgent) {
          _wildlifePreyScratch.x = nearestPreyAgent.x;
          _wildlifePreyScratch.y = nearestPreyAgent.y;
          _wildlifePreyScratch.z = nearestPreyAgent.z;
          preyPosArg = _wildlifePreyScratch;
        }
        let threatPosArg: RoutineVec3 | null = null;
        if (nearestThreatAgent) {
          _wildlifeThreatScratch.x = nearestThreatAgent.x;
          _wildlifeThreatScratch.y = nearestThreatAgent.y;
          _wildlifeThreatScratch.z = nearestThreatAgent.z;
          threatPosArg = _wildlifeThreatScratch;
        }

        stepWildlifeRoutineInPlace(routine, {
          dt,
          elapsed: t,
          isNight,
          nearestPreyPos: preyPosArg,
          nearestThreatPos: threatPosArg,
          preyDetectRadius: 250,
          threatDetectRadius: 108,
          worldLimit: WORLD_LIMIT,
        });

        a.hunger = routine.hunger;

        // Map routine state ('roaming' | 'foraging' | 'hunting' | 'fleeing' | 'resting') to simulation behavior
        if (routine.state === 'fleeing' && nearestThreatAgent) {
          a.state = 'fleeing';
          a.fleeFromId = nearestThreatAgent.id;
          a.targetPreyId = null;
        } else if (routine.state === 'hunting' && nearestPreyAgent && !sp.isDomestic) {
          a.state = 'hunting';
          a.targetPreyId = nearestPreyAgent.id;
          a.fleeFromId = null;
        } else if (routine.state === 'resting') {
          a.state = 'sleeping';
          a.targetPreyId = null;
          a.fleeFromId = null;
        } else {
          a.state = 'grazing';
          a.targetPreyId = null;
          a.fleeFromId = null;
        }

        // Steering forces for land creatures
        let steerX = 0;
        let steerZ = 0;

        if (a.state === 'sleeping') {
          a.vx = THREE.MathUtils.damp(a.vx, 0, 4.5, dt);
          a.vz = THREE.MathUtils.damp(a.vz, 0, 4.5, dt);
        } else {
          let sepX = 0;
          let sepZ = 0;
          let cohX = 0;
          let cohZ = 0;
          let aliX = 0;
          let aliZ = 0;
          let herdCount = 0;

          const minSep = tr.worldScale * 1.85;
          const minSepSq = minSep * minSep;

          for (let j = 0; j < agents.length; j += 1) {
            if (i === j) continue;
            const other = agents[j];
            if (!other.alive || other.species.habitat !== 'land') continue;

            const dx = a.x - other.x;
            const dz = a.z - other.z;
            const dSq = dx * dx + dz * dz;
            if (dSq > 0.001 && dSq < minSepSq) {
              const d = Math.sqrt(dSq);
              const push = (minSep - d) / minSep;
              sepX += (dx / d) * push * 18;
              sepZ += (dz / d) * push * 18;
            }
            if (other.herdId === a.herdId && dSq < 145 * 145) {
              cohX += other.x;
              cohZ += other.z;
              aliX += other.vx;
              aliZ += other.vz;
              herdCount += 1;
            }
          }

          steerX += sepX;
          steerZ += sepZ;

          if (a.state === 'hunting' && a.targetPreyId) {
            let prey: CreatureSimAgent | null = null;
            for (let p = 0; p < agents.length; p += 1) {
              if (agents[p].alive && agents[p].id === a.targetPreyId) {
                prey = agents[p];
                break;
              }
            }
            if (prey) {
              const tx = prey.x - a.x;
              const tz = prey.z - a.z;
              const dist = Math.hypot(tx, tz);
              const catchDist = Math.max(5.0, (tr.worldScale + prey.traits.worldScale) * 0.78);
              if (dist < catchDist) {
                a.hunger = 0;
                a.state = 'grazing';
                a.targetPreyId = null;
                // Share meal with nearby packmates
                for (let p = 0; p < agents.length; p += 1) {
                  const mate = agents[p];
                  if (
                    mate.alive &&
                    mate.id !== a.id &&
                    mate.herdId === a.herdId &&
                    Math.hypot(mate.x - a.x, mate.z - a.z) < 55
                  ) {
                    mate.hunger = Math.max(0, mate.hunger - 45);
                  }
                }
                const preyTamed = Boolean(tamedBeastKeys?.has(buildBeastKey(planetId, prey.id)));
                let preySpeciesAlive = 0;
                for (let p = 0; p < agents.length; p += 1) {
                  if (agents[p].alive && agents[p].species.id === prey.species.id) {
                    preySpeciesAlive += 1;
                  }
                }
                if (!preyTamed && preySpeciesAlive > 2) {
                  prey.alive = false;
                  rosterChanged = true;
                }
              } else if (dist > 0.01) {
                steerX += (tx / dist) * 28;
                steerZ += (tz / dist) * 28;
              }
            } else {
              a.state = 'grazing';
              a.targetPreyId = null;
            }
          } else if (a.state === 'fleeing' && a.fleeFromId) {
            let threat: CreatureSimAgent | null = null;
            for (let p = 0; p < agents.length; p += 1) {
              if (agents[p].alive && agents[p].id === a.fleeFromId) {
                threat = agents[p];
                break;
              }
            }
            if (threat) {
              const fxDir = a.x - threat.x;
              const fzDir = a.z - threat.z;
              const dist = Math.hypot(fxDir, fzDir) || 1;
              steerX += (fxDir / dist) * 32;
              steerZ += (fzDir / dist) * 32;
            }
          } else {
            if (herdCount > 0) {
              const avgX = cohX / herdCount;
              const avgZ = cohZ / herdCount;
              const toCenter = Math.hypot(avgX - a.x, avgZ - a.z);
              if (toCenter > 6.5) {
                steerX += ((avgX - a.x) / toCenter) * Math.min(13, toCenter * 0.42);
                steerZ += ((avgZ - a.z) / toCenter) * Math.min(13, toCenter * 0.42);
              }
              steerX += (aliX / herdCount) * 0.42;
              steerZ += (aliZ / herdCount) * 0.42;
            }

            let anchorX = a.homeX;
            let anchorZ = a.homeZ;
            for (let h = 0; h < herds.length; h += 1) {
              if (herds[h].id === a.herdId) {
                anchorX = herds[h].anchorX;
                anchorZ = herds[h].anchorZ;
                break;
              }
            }
            const adx = anchorX - a.x;
            const adz = anchorZ - a.z;
            const adist = Math.hypot(adx, adz);
            if (adist > 18) {
              steerX += (adx / adist) * Math.min(11, (adist - 18) * 0.22);
              steerZ += (adz / adist) * Math.min(11, (adist - 18) * 0.22);
            }

            // Autonomous routine waypoint steering (replaces random circling/spinning)
            const wpDx = routine.waypoint.x - a.x;
            const wpDz = routine.waypoint.z - a.z;
            const wpDist = Math.hypot(wpDx, wpDz);
            const isForagingPause = routine.state === 'foraging';
            if (wpDist > 2.5) {
              const wpPull = isForagingPause ? 2.4 : herdCount > 0 ? 7.5 : 10.5;
              steerX += (wpDx / wpDist) * wpPull;
              steerZ += (wpDz / wpDist) * wpPull;
            }

            if (isForagingPause) {
              // Calm grazing/foraging pause: gentle slow drift while feeding
              steerX *= 0.24;
              steerZ *= 0.24;
              a.hunger = Math.max(8, a.hunger - dt * 5.0);
              routine.hunger = a.hunger;
            }
          }

          // Keep within territory radius
          const homeDx = a.homeX - a.x;
          const homeDz = a.homeZ - a.z;
          const homeDist = Math.hypot(homeDx, homeDz);
          if (homeDist > a.roamRadius && homeDist > 0.01) {
            const pull = Math.min(22, (homeDist - a.roamRadius) * 0.45);
            steerX += (homeDx / homeDist) * pull;
            steerZ += (homeDz / homeDist) * pull;
          }

          // Wild animals avoid player village core & volcano lava crater
          if (!sp.isDomestic) {
            const vdx = a.x - villageX;
            const vdz = a.z - villageZ;
            const vDist = Math.hypot(vdx, vdz);
            if (vDist < 102 && vDist > 0.01) {
              steerX += (vdx / vDist) * 24;
              steerZ += (vdz / vDist) * 24;
            }
            const voldx = a.x - 580;
            const voldz = a.z + 80;
            const volDist = Math.hypot(voldx, voldz);
            if (volDist < 138 && volDist > 0.01) {
              steerX += (voldx / volDist) * 24;
              steerZ += (voldz / volDist) * 24;
            }
          }

          // World edge steering
          if (a.x > WORLD_LIMIT) steerX -= 22;
          else if (a.x < -WORLD_LIMIT) steerX += 22;
          if (a.z > WORLD_LIMIT) steerZ -= 22;
          else if (a.z < -WORLD_LIMIT) steerZ += 22;

          // Proactive shoreline & 3D obstacle avoidance for land creatures
          const curSpeed = Math.hypot(a.vx, a.vz);
          const dirX = curSpeed > 0.2 ? a.vx / curSpeed : Math.sin(a.yaw);
          const dirZ = curSpeed > 0.2 ? a.vz / curSpeed : Math.cos(a.yaw);

          if (activeObstacles && activeObstacles.length > 0) {
            const avoid = computeObstacleAvoidanceSteer(
              a.x,
              a.z,
              dirX,
              dirZ,
              tr.worldScale * 0.65,
              activeObstacles,
              16,
              30,
              i % 2 === 0 ? 1 : -1,
            );
            steerX += avoid.steerX;
            steerZ += avoid.steerZ;
          }

          const probeGroundY = getSurfaceY(
            a.x + dirX * 14,
            a.z + dirZ * 14,
            getGroundY,
            sp.isDomestic,
            villageX,
            villageZ,
            villageGroundY,
          );
          if (probeGroundY < effectiveWaterLevel + 0.6) {
            const toHomeD = Math.hypot(a.homeX - a.x, a.homeZ - a.z) || 1;
            steerX += ((a.homeX - a.x) / toHomeD) * 32;
            steerZ += ((a.homeZ - a.z) / toHomeD) * 32;
          }

          // Strict biome boundary steering for specialist wild land species (volcano/snow/desert)
          if (
            !sp.isDomestic &&
            (sp.biome === 'volcano' || sp.biome === 'snow' || sp.biome === 'desert')
          ) {
            const probeBiomeWeights = getBiomeWeights(a.x + dirX * 18, a.z + dirZ * 18);
            if (!doesPointMatchSpeciesBiome(probeBiomeWeights, sp, false)) {
              const toHomeD = Math.hypot(a.homeX - a.x, a.homeZ - a.z) || 1;
              steerX += ((a.homeX - a.x) / toHomeD) * 30;
              steerZ += ((a.homeZ - a.z) / toHomeD) * 30;
            }
          }

          let speedMult = 1.0;
          if (a.state === 'hunting') speedMult = 1.55;
          else if (a.state === 'fleeing') speedMult = 1.65;
          if (a.isBaby) speedMult *= 0.88;
          const maxLandSpd = a.baseSpeed * speedMult;

          a.vx += steerX * dt * 1.45;
          a.vz += steerZ * dt * 1.45;
          const nextSpd = Math.hypot(a.vx, a.vz);
          if (nextSpd > maxLandSpd) {
            a.vx = (a.vx / nextSpd) * maxLandSpd;
            a.vz = (a.vz / nextSpd) * maxLandSpd;
          }
          a.vx *= Math.max(0, 1 - dt * 0.45);
          a.vz *= Math.max(0, 1 - dt * 0.45);
        }

        const propX = a.x + a.vx * dt;
        const propZ = a.z + a.vz * dt;
        let nextX = propX;
        let nextZ = propZ;
        if (activeObstacles && activeObstacles.length > 0) {
          const resolved = resolveCircleCollisions(
            nextX,
            nextZ,
            tr.worldScale * 0.55,
            activeObstacles,
            2,
          );
          if (resolved.collided) {
            const pushDx = resolved.x - nextX;
            const pushDz = resolved.z - nextZ;
            const pushLen = Math.hypot(pushDx, pushDz);
            if (pushLen > 0.001) {
              const nx = pushDx / pushLen;
              const nz = pushDz / pushLen;
              const vn = a.vx * nx + a.vz * nz;
              if (vn < 0) {
                a.vx -= vn * nx * 1.15;
                a.vz -= vn * nz * 1.15;
              }
            }
            nextX = resolved.x;
            nextZ = resolved.z;
          }
        }

        const propGroundY = getSurfaceY(
          nextX,
          nextZ,
          getGroundY,
          sp.isDomestic,
          villageX,
          villageZ,
          villageGroundY,
        );

        // Hard dry-land enforcement: NEVER enter coordinates below WATER_LEVEL
        if (propGroundY >= effectiveWaterLevel) {
          a.x = nextX;
          a.z = nextZ;
          a.y = THREE.MathUtils.damp(a.y, propGroundY, 12, dt);
        } else {
          // Deflect back toward guaranteed dry home
          const toHomeD = Math.hypot(a.homeX - a.x, a.homeZ - a.z) || 1;
          a.vx = ((a.homeX - a.x) / toHomeD) * a.baseSpeed * 0.55;
          a.vz = ((a.homeZ - a.z) / toHomeD) * a.baseSpeed * 0.55;
          a.wanderAngle = Math.atan2(a.vz, a.vx);
          const safeCurY = Math.max(
            effectiveWaterLevel,
            getSurfaceY(a.x, a.z, getGroundY, sp.isDomestic, villageX, villageZ, villageGroundY),
          );
          a.y = THREE.MathUtils.damp(a.y, safeCurY, 12, dt);
        }

        _wildlifeVelVec.set(a.vx, 0, a.vz);
        if (_wildlifeVelVec.lengthSq() > 0.0625) {
          const desiredYaw = Math.atan2(_wildlifeVelVec.x, _wildlifeVelVec.z);
          a.yaw = dampAngle(a.yaw, desiredYaw, 6.5, dt);
        }
        a.pitch = 0;
        a.roll = 0;
      }

      // 3) Throttled Herd Reproduction (keeps ecosystem alive after hunts, respecting graphicsQuality cap)
      lifecycleAccumRef.current += dt;
      if (lifecycleAccumRef.current >= 2.0) {
        const stepSec = lifecycleAccumRef.current;
        lifecycleAccumRef.current = 0;

        let aliveCount = 0;
        for (let i = 0; i < agents.length; i += 1) {
          if (agents[i].alive) aliveCount += 1;
        }

        const maxWildlifeCap = effectiveWildlifeCap;
        if (aliveCount < maxWildlifeCap && !isNight) {
          for (let h = 0; h < herds.length; h += 1) {
            const herd = herds[h];
            if (herd.species.habitat === 'air') continue;
            herd.reproTimer -= stepSec;
            if (herd.reproTimer > 0) continue;

            let countInHerd = 0;
            let parent: CreatureSimAgent | null = null;
            for (let i = 0; i < agents.length; i += 1) {
              const ag = agents[i];
              if (!ag.alive || ag.herdId !== herd.id) continue;
              countInHerd += 1;
              if (!parent && !ag.isBaby && ag.state !== 'fleeing') {
                parent = ag;
              }
            }

            if (parent && countInHerd >= 2 && countInHerd < herd.maxMembers && aliveCount < maxWildlifeCap) {
              const seq = nextSpawnSeqRef.current;
              nextSpawnSeqRef.current += 1;
              const ang = seededRand(seq * 19 + t) * Math.PI * 2;
              let bx = parent.x + Math.cos(ang) * 5.0;
              let bz = parent.z + Math.sin(ang) * 5.0;
              let by = parent.y;

              if (parent.isAmphibious) {
                const gY = getGroundY(bx, bz);
                const wDepth = effectiveWaterLevel - gY;
                by =
                  wDepth > 0.28
                    ? Math.max(gY + 0.2, effectiveWaterLevel - Math.min(1.0, wDepth * 0.35))
                    : gY;
              } else if (herd.species.habitat === 'water') {
                const gY = getGroundY(bx, bz);
                if (gY >= effectiveWaterLevel - 0.8) {
                  bx = parent.x;
                  bz = parent.z;
                }
              } else {
                const gY = getSurfaceY(
                  bx,
                  bz,
                  getGroundY,
                  herd.species.isDomestic,
                  villageX,
                  villageZ,
                  villageGroundY,
                );
                if (gY < effectiveWaterLevel + 0.2) {
                  bx = parent.x;
                  bz = parent.z;
                  by = parent.y;
                } else {
                  by = gY;
                }
              }

              const babyId = `${herd.species.id}_baby_${seq}`;
              agents.push({
                ...parent,
                id: babyId,
                label: `نوزاد ${herd.species.name}`,
                isBaby: true,
                x: bx,
                y: by,
                z: bz,
                vx: parent.vx * 0.5,
                vz: parent.vz * 0.5,
                phase: seededRand(seq * 31) * Math.PI * 2,
                age: 0,
                hunger: 10,
                targetPreyId: null,
                fleeFromId: null,
                sleepBlend: 0,
                reactionStartSec: -10,
                alive: true,
                routine: createWildlifeRoutineState({
                  id: babyId,
                  diet: herd.species.diet,
                  home: { x: parent.homeX, y: by, z: parent.homeZ },
                  position: { x: bx, y: by, z: bz },
                  roamRadius: parent.roamRadius,
                  baseSpeed: parent.baseSpeed * 0.88,
                  hunger: 10,
                  worldLimit: WORLD_LIMIT,
                }),
              });
              aliveCount += 1;
              herd.reproTimer = 46 + seededRand(seq * 13) * 24;
              rosterChanged = true;
            } else {
              herd.reproTimer = 18;
            }
          }
        }
      }

      if (rosterChanged) {
        const living = agents.filter((a) => a.alive);
        agentsRef.current = living;
        if (activeSelectedId && !living.some((a) => a.id === activeSelectedId)) {
          setSelectedId(null);
          selectedIdRef.current = null;
          if (selectedCreaturePosRef) {
            selectedCreaturePosRef.current = null;
          }
          onSelectCreatureRef.current?.(null);
        }
        setRosterVersion((v) => v + 1);
      }
    }

    // 3.5) Real-time camera target ref + throttled Live Wildlife Cam HUD sync
    if (activeSelectedId) {
      const currentList = agentsRef.current;
      let tracked: CreatureSimAgent | null = null;
      for (let i = 0; i < currentList.length; i += 1) {
        if (currentList[i].id === activeSelectedId && currentList[i].alive) {
          tracked = currentList[i];
          break;
        }
      }

      if (tracked) {
        const trackedScale =
          tracked.traits.worldScale * getGrowthScaleFactor(tracked.age, tracked.maxAge);
        const lookYOffset =
          tracked.species.habitat === 'land' ? Math.max(0.65, trackedScale * 0.38) : 0;
        if (selectedCreaturePosRef) {
          if (!selectedCreaturePosRef.current) {
            selectedCreaturePosRef.current = new THREE.Vector3(
              tracked.x,
              tracked.y + lookYOffset,
              tracked.z,
            );
          } else {
            selectedCreaturePosRef.current.set(
              tracked.x,
              tracked.y + lookYOffset,
              tracked.z,
            );
          }
        }

        hudSyncAccumRef.current += dt;
        if (hudSyncAccumRef.current >= 0.35) {
          hudSyncAccumRef.current = 0;
          if (onSelectCreatureRef.current) {
            const isTamed =
              !tracked.species.isDomestic &&
              Boolean(tamedBeastKeysRef.current?.has(buildBeastKey(planetId, tracked.id)));
            onSelectCreatureRef.current(
              buildSelectedCreatureSnapshot(
                tracked,
                currentList,
                isTamed,
                planetId,
                seedSkin.id,
              ),
            );
          }
        }
      } else {
        if (selectedCreaturePosRef) {
          selectedCreaturePosRef.current = null;
        }
        setSelectedId(null);
        selectedIdRef.current = null;
        onSelectCreatureRef.current?.(null);
      }
    } else if (selectedCreaturePosRef && selectedCreaturePosRef.current !== null) {
      selectedCreaturePosRef.current = null;
    }

    // =========================================================================
    // 4) Single-Pass Visual Culling & Procedural BodyType Rig Animation
    // =========================================================================
    const currentAgents = agentsRef.current;
    for (let i = 0; i < currentAgents.length; i += 1) {
      const a = currentAgents[i];
      const rig = rigs.get(a.id);
      if (!rig || !rig.root) continue;

      if (!a.alive) {
        if (rig.root.visible) rig.root.visible = false;
        continue;
      }

      const hab = a.species.habitat;
      const distSq = (a.x - fx) ** 2 + (a.z - fz) ** 2;
      const maxDistSq =
        hab === 'air'
          ? isMedium
            ? CULL_DIST_AIR_MED_SQ
            : CULL_DIST_AIR_HIGH_SQ
          : hab === 'water'
            ? isMedium
              ? CULL_DIST_WATER_MED_SQ
              : CULL_DIST_WATER_HIGH_SQ
            : isMedium
              ? CULL_DIST_LAND_MED_SQ
              : CULL_DIST_LAND_HIGH_SQ;

      const crowdLod = classifyCrowdEntityLod(
        a.x / 6,
        a.z / 6,
        fx / 6,
        fz / 6,
        crowdBatchPolicy,
      );

      if (a.id !== activeSelectedId && (distSq > maxDistSq || crowdLod === 'culled')) {
        if (rig.root.visible) rig.root.visible = false;
        continue;
      }
      if (!rig.root.visible) rig.root.visible = true;

      // Handle click reaction trigger
      if (a.reactionStartSec === -999) {
        a.reactionStartSec = t;
      }
      const reactAge = !prefersReducedMotion && a.reactionStartSec >= 0 ? t - a.reactionStartSec : 99;
      const isReacting = reactAge >= 0 && reactAge < 1.2;
      const hopY =
        isReacting && reactAge < 0.52 ? Math.sin((reactAge / 0.52) * Math.PI) * 0.42 : 0;

      // Apply root world transform with smooth quaternion slerp turning
      const growthScale = a.traits.worldScale * getGrowthScaleFactor(a.age, a.maxAge);
      rig.root.scale.setScalar(growthScale);
      rig.root.position.set(a.x, a.y, a.z);
      _wildlifeEuler.set(a.pitch, a.yaw, a.roll, 'YXZ');
      _wildlifeTargetQuat.setFromEuler(_wildlifeEuler);
      rig.root.quaternion.slerp(_wildlifeTargetQuat, prefersReducedMotion ? 1 : 1 - Math.exp(-10 * dt));

      // Skip heavy limb/wing bone animation on distant billboard-tier wildlife unless selected
      if (crowdLod === 'far_billboard' && a.id !== activeSelectedId) {
        continue;
      }

      const arch = a.traits.archetype;
      const spd = Math.hypot(a.vx, a.vz);
      const spdNorm = Math.min(1.6, spd / Math.max(1, a.baseSpeed));
      const speciesSpeedFactor = THREE.MathUtils.clamp(a.species.speed / 4.5, 0.45, 1.9);
      const glbRig = rig.glbRig;

      // =======================================================================
      // GLB Articulated Rig Animation (Driven by Species Speed, Habitat & State)
      // =======================================================================
      if (glbRig) {
        if (glbRig.kind === 'turtle') {
          const swimB = a.state === 'swimming' ? Math.max(0.75, a.swimBlend) : a.swimBlend;
          const targetSleep = a.state === 'sleeping' && swimB < 0.2 ? 1 : 0;
          a.sleepBlend = THREE.MathUtils.damp(a.sleepBlend, targetSleep, 3.6, dt);
          const sleepB = a.sleepBlend;
          const isMoving = spd > 0.18 && sleepB < 0.6;

          const paddleFreq = (3.8 + speciesSpeedFactor * 1.9) * (0.75 + spdNorm * 0.45);
          const paddleWave = prefersReducedMotion ? 0 : Math.sin(t * paddleFreq + a.phase);
          const paddleCos = prefersReducedMotion ? 0 : Math.cos(t * paddleFreq + a.phase);

          const crawlFreq = (3.4 + speciesSpeedFactor * 1.6) * (0.8 + spdNorm * 0.4);
          const crawlWave =
            prefersReducedMotion || !isMoving
              ? 0
              : Math.sin(t * crawlFreq + a.phase) * Math.min(1.2, spdNorm + 0.25);

          // Animate extracted Slate Reptilian Skin limbs/flippers pivot (glbRig.wings)
          if (glbRig.wings) {
            const flipperPitch =
              swimB * (paddleWave * 0.3) + (1 - swimB) * (crawlWave * 0.12) * (1 - sleepB);
            const flipperRoll =
              swimB * (paddleCos * 0.16) + (1 - swimB) * (crawlWave * 0.09) * (1 - sleepB);
            const flipperYaw = swimB * (paddleWave * 0.12);
            glbRig.wings.rotation.set(flipperPitch, flipperYaw, flipperRoll);
            glbRig.wings.position.y =
              0.24 + swimB * (paddleCos * 0.032) - sleepB * 0.06;
          }

          if (rig.body) {
            const landBob =
              Math.abs(crawlWave) * 0.022 * (1 - swimB) * (1 - sleepB);
            const swimBob = paddleCos * 0.045 * swimB;
            rig.body.position.y = landBob + swimBob - sleepB * 0.08 + hopY;
            rig.body.rotation.set(
              swimB * (paddleWave * 0.085) + (1 - swimB) * (crawlWave * 0.02),
              swimB * (-paddleWave * 0.075),
              swimB * (paddleCos * 0.09) + (1 - swimB) * (crawlWave * 0.075) * (1 - sleepB),
            );
            const breath = !prefersReducedMotion
              ? 1 + Math.sin(t * 1.9 + a.phase) * (sleepB > 0.1 ? 0.035 : 0.015)
              : 1;
            rig.body.scale.set(1, breath * (1 - sleepB * 0.1), 1);
          }
          continue;
        }

        if (glbRig.kind === 'bird') {
          if (arch === 'penguin') {
            const swimB = a.state === 'swimming' ? Math.max(0.75, a.swimBlend) : a.swimBlend;
            const targetSleep = a.state === 'sleeping' && swimB < 0.2 ? 1 : 0;
            a.sleepBlend = THREE.MathUtils.damp(a.sleepBlend, targetSleep, 3.5, dt);
            const waddle =
              prefersReducedMotion || spd < 0.25 || a.sleepBlend > 0.5
                ? 0
                : Math.sin(t * (5.8 + speciesSpeedFactor * 2.2) + a.phase);
            const swimStroke = prefersReducedMotion
              ? 0
              : Math.sin(t * (5.2 + speciesSpeedFactor * 2.0) + a.phase);
            if (rig.body) {
              rig.body.rotation.set(
                swimB * 1.05 + swimB * swimStroke * 0.08,
                0,
                (1 - swimB) * waddle * 0.16 + swimB * swimStroke * 0.08,
              );
              rig.body.position.y =
                (1 - swimB) * Math.abs(waddle) * 0.03 +
                swimB * swimStroke * 0.035 +
                hopY -
                a.sleepBlend * 0.08;
              rig.body.scale.set(1, 1, 1);
            }
            if (glbRig.wings) {
              glbRig.wings.rotation.x =
                (1 - swimB) * (0.22 + Math.abs(waddle) * 0.12) + swimB * (swimStroke * 0.45);
              glbRig.wings.scale.set(0.62 + swimB * 0.18, 1, 0.85);
            }
          } else {
            const flapFreq =
              (arch === 'dragon_air' ? 4.2 : 5.6 + (1.4 - Math.min(1.2, a.species.scale)) * 2.8) *
              (0.75 + speciesSpeedFactor * 0.3);
            const glideMask = 0.45 + 0.55 * Math.max(0, Math.sin(t * 0.65 + a.phase));
            const flapWave = prefersReducedMotion
              ? 0
              : Math.sin(t * flapFreq + a.phase) * glideMask;

            if (glbRig.wings) {
              glbRig.wings.rotation.x = -0.06 + flapWave * 0.26;
              glbRig.wings.scale.set(1 + flapWave * 0.06, 1 + flapWave * 0.42, 1);
            }
            if (glbRig.tail) {
              glbRig.tail.rotation.x = prefersReducedMotion
                ? 0
                : Math.sin(t * 2.4 + a.phase) * 0.14;
            }
            if (glbRig.head) {
              glbRig.head.rotation.y = prefersReducedMotion
                ? 0
                : Math.sin(t * 1.8 + a.phase) * 0.08;
            }
            if (rig.body) {
              rig.body.position.y = prefersReducedMotion ? 0 : -flapWave * 0.055 + hopY;
              rig.body.rotation.set(prefersReducedMotion ? 0 : flapWave * 0.06, 0, 0);
              rig.body.scale.set(1, 1, 1);
            }
          }
          continue;
        }

        if (glbRig.kind === 'aquatic') {
          const swimBase =
            arch === 'whale'
              ? 3.0
              : arch === 'shark'
                ? 4.8
                : arch === 'ray'
                  ? 3.4
                  : arch === 'jellyfish'
                    ? 2.4
                    : 6.2;
          const activeFreq = swimBase * (0.55 + speciesSpeedFactor * 0.45) * (0.65 + spdNorm * 0.55);
          const swimWave = prefersReducedMotion ? 0 : Math.sin(t * activeFreq + a.phase);

          if (arch === 'whale') {
            // Cetaceans pump tail vertically (local Z around +X forward axis)
            if (glbRig.tail) {
              glbRig.tail.rotation.z = swimWave * 0.36;
              glbRig.tail.rotation.y = swimWave * 0.1;
            }
            if (glbRig.wings) {
              glbRig.wings.rotation.x = swimWave * 0.14;
            }
            if (rig.body) {
              rig.body.position.y = hopY;
              rig.body.rotation.set(Math.cos(t * activeFreq + a.phase) * 0.05, 0, 0);
              rig.body.scale.set(1, 1, 1);
            }
          } else if (arch === 'ray' || arch === 'turtle') {
            // Manta rays & sea turtles undulate wide pectoral fins
            if (glbRig.wings) {
              glbRig.wings.scale.set(1, 1 + swimWave * 0.5, 1 + swimWave * 0.06);
              glbRig.wings.rotation.z = swimWave * 0.14;
            }
            if (glbRig.tail) {
              glbRig.tail.rotation.y = swimWave * 0.28;
            }
            if (rig.body) {
              rig.body.position.y = hopY + swimWave * 0.03;
              rig.body.rotation.set(0, -swimWave * 0.05, swimWave * 0.04);
              rig.body.scale.set(1, 1, 1);
            }
          } else {
            // Fish, sharks, serpents & cephalopods swish tail side-to-side (local Y)
            if (glbRig.tail) {
              glbRig.tail.rotation.y = swimWave * (arch === 'shark' ? 0.42 : 0.54);
              glbRig.tail.rotation.z = 0;
            }
            if (glbRig.wings) {
              glbRig.wings.rotation.y = -swimWave * 0.12;
            }
            if (rig.body) {
              rig.body.position.y = hopY;
              rig.body.rotation.set(0, -swimWave * 0.1, 0);
              const pulse =
                arch === 'cephalopod' || arch === 'jellyfish' ? 1 + swimWave * 0.08 : 1;
              rig.body.scale.set(pulse, 1 / Math.sqrt(pulse), pulse);
            }
          }
          continue;
        }

        if (glbRig.kind === 'insect') {
          if (a.species.habitat === 'air') {
            const hoverFreq = (a.traits.isButterfly ? 10.5 : 18.0) * (0.75 + speciesSpeedFactor * 0.3);
            const hoverWave = prefersReducedMotion ? 0 : Math.sin(t * hoverFreq + a.phase);
            if (rig.body) {
              rig.body.position.y = hoverWave * 0.065 + hopY;
              rig.body.rotation.set(
                0.08 + hoverWave * 0.08,
                Math.sin(t * 4.0 + a.phase) * 0.12,
                Math.cos(t * hoverFreq * 0.5 + a.phase) * 0.12,
              );
              rig.body.scale.set(1 + hoverWave * 0.08, 1 - hoverWave * 0.05, 1);
            }
          } else {
            const targetSleep = a.state === 'sleeping' ? 1 : 0;
            a.sleepBlend = THREE.MathUtils.damp(a.sleepBlend, targetSleep, 3.5, dt);
            const sleepB = a.sleepBlend;
            const isMoving = spd > 0.25 && sleepB < 0.6;
            const skitterFreq = (9.5 + speciesSpeedFactor * 4.5) * (a.state === 'hunting' ? 1.3 : 1.0);
            const skitter =
              prefersReducedMotion || !isMoving
                ? 0
                : Math.sin(t * skitterFreq + a.phase) * Math.min(1.25, spdNorm + 0.25);
            if (rig.body) {
              rig.body.position.y = Math.abs(skitter) * 0.035 * (1 - sleepB) + hopY - sleepB * 0.08;
              rig.body.rotation.set(
                sleepB * 0.08,
                skitter * 0.09,
                skitter * 0.08,
              );
              const breath = !prefersReducedMotion ? 1 + Math.sin(t * 2.4 + a.phase) * 0.025 : 1;
              rig.body.scale.set(1, breath * (1 - sleepB * 0.18), 1);
            }
          }
          continue;
        }

        // Quadrupeds (predators/pinnipeds) & Herbivores (stag/cow/horse/mammoth)
        const swimB = a.state === 'swimming' ? Math.max(0.75, a.swimBlend) : a.swimBlend;
        const targetSleep = a.state === 'sleeping' && swimB < 0.2 ? 1 : 0;
        a.sleepBlend = THREE.MathUtils.damp(a.sleepBlend, targetSleep, 3.6, dt);
        const sleepB = a.sleepBlend;
        const isMoving = spd > 0.3 && sleepB < 0.6;

        const strideFreq =
          (4.6 + speciesSpeedFactor * 3.8) *
          (a.species.scale > 1.3 ? 0.78 : 1.0) *
          (a.state === 'hunting' ? 1.36 : a.state === 'fleeing' ? 1.46 : 1.0);
        const strideAmp = a.state === 'hunting' || a.state === 'fleeing' ? 0.44 : 0.3;
        const activeStride =
          prefersReducedMotion || !isMoving
            ? 0
            : Math.sin(t * strideFreq + a.phase) * strideAmp * Math.min(1.25, spdNorm + 0.2);

        const frontFold = sleepB * 0.95;
        const backFold = -sleepB * 0.95;

        if (glbRig.kind === 'quadruped') {
          // Local forward is -X, so leg stride & head pitch rotate around local Z
          const swimKick = prefersReducedMotion ? 0 : Math.sin(t * 4.8 + a.phase) * 0.48;
          if (glbRig.legFL) {
            glbRig.legFL.rotation.z =
              (1 - swimB) * (activeStride * (1 - sleepB) + frontFold) + swimB * (0.45 + swimKick * 0.5);
          }
          if (glbRig.legFR) {
            glbRig.legFR.rotation.z =
              (1 - swimB) * (-activeStride * (1 - sleepB) + frontFold) + swimB * (0.45 + swimKick * 0.5);
          }
          if (glbRig.legBL) {
            glbRig.legBL.rotation.z =
              (1 - swimB) * (-activeStride * (1 - sleepB) + backFold) + swimB * (-0.65 - swimKick * 0.6);
          }
          if (glbRig.legBR) {
            glbRig.legBR.rotation.z =
              (1 - swimB) * (activeStride * (1 - sleepB) + backFold) + swimB * (-0.65 + swimKick * 0.6);
          }
          if (glbRig.head) {
            const headPitch =
              sleepB > 0.05
                ? 0.35 * sleepB
                : a.state === 'hunting'
                  ? 0.15
                  : a.state === 'fleeing'
                    ? -0.12
                    : prefersReducedMotion
                      ? 0
                      : Math.sin(t * 2.1 + a.phase) * 0.06;
            glbRig.head.rotation.z = headPitch;
          }
        } else {
          // Herbivore local forward is +Z, so leg stride & head pitch rotate around local X
          if (glbRig.legFL) glbRig.legFL.rotation.x = activeStride * (1 - sleepB) + frontFold;
          if (glbRig.legFR) glbRig.legFR.rotation.x = -activeStride * (1 - sleepB) + frontFold;
          if (glbRig.legBL) glbRig.legBL.rotation.x = -activeStride * (1 - sleepB) + backFold;
          if (glbRig.legBR) glbRig.legBR.rotation.x = activeStride * (1 - sleepB) + backFold;
          if (glbRig.head) {
            let headPitch = 0;
            if (sleepB > 0.05) {
              headPitch = 0.38 * sleepB;
            } else if (a.state === 'fleeing') {
              headPitch = -0.15;
            } else if (
              a.state === 'grazing' &&
              !prefersReducedMotion &&
              (a.routine.state === 'foraging' || (spdNorm < 0.65 && Math.sin(t * 0.36 + a.phase) > 0.45))
            ) {
              headPitch = 0.44 + Math.sin(t * 4.8) * 0.06;
            } else if (!prefersReducedMotion) {
              headPitch = Math.sin(t * 2.1 + a.phase) * 0.05;
            }
            glbRig.head.rotation.x = headPitch;
          }
        }

        if (glbRig.tail) {
          const wagDamp = 1 - sleepB * 0.9;
          glbRig.tail.rotation.y = prefersReducedMotion
            ? 0
            : Math.sin(t * (a.state === 'hunting' ? 8.2 : 4.2) + a.phase) * 0.28 * wagDamp;
        }

        if (rig.body) {
          const bounceAmp = a.state === 'fleeing' ? 0.048 : a.state === 'hunting' ? 0.038 : 0.022;
          const walkBounce =
            prefersReducedMotion || !isMoving
              ? 0
              : Math.abs(Math.sin(t * strideFreq + a.phase)) * bounceAmp * (1 - sleepB) * (1 - swimB);
          const swimUndulate =
            swimB > 0.02 && !prefersReducedMotion
              ? Math.sin(t * 4.8 + a.phase) * 0.08 * swimB
              : 0;
          rig.body.position.y = walkBounce + swimUndulate * 0.4 - 0.16 * sleepB + hopY;
          rig.body.rotation.set(
            (prefersReducedMotion || !isMoving ? 0 : Math.cos(t * strideFreq + a.phase) * 0.025 * (1 - swimB)) +
              swimUndulate,
            swimB * Math.sin(t * 4.8 + a.phase) * 0.07,
            prefersReducedMotion || !isMoving ? 0 : activeStride * 0.06 * (1 - swimB),
          );
          const breathY =
            !prefersReducedMotion
              ? 1 + Math.sin(t * 1.8 + a.phase) * (sleepB > 0.1 ? 0.045 : 0.015)
              : 1;
          rig.body.scale.set(1, breathY * (1 - sleepB * 0.15), 1);
        }
        continue;
      }

      // =======================================================================
      // Procedural Fallback Rig Animation (While GLB Loads or on Fallback)
      // =======================================================================
      // --- A) Winged Aerial Creatures (bird_air, dragon_air, insect_air) ---
      if (arch === 'bird_air' || arch === 'dragon_air' || arch === 'insect_air') {
        const flapFreq =
          arch === 'insect_air'
            ? a.traits.isButterfly
              ? 12.5
              : 24.0
            : arch === 'dragon_air'
              ? 4.6
              : 6.4 + (1.4 - Math.min(1.2, a.species.scale)) * 3.8;
        // Large birds & dragons interleave soaring glide moments with steady wingbeats
        const glideMask =
          arch === 'insect_air'
            ? 1
            : 0.45 + 0.55 * Math.max(0, Math.sin(t * 0.65 + a.phase));
        const flapAngle = prefersReducedMotion
          ? 0.25
          : 0.16 + Math.sin(t * flapFreq + a.phase) * (arch === 'insect_air' ? 0.72 : 0.62) * glideMask;

        if (rig.leftWing) rig.leftWing.rotation.z = flapAngle;
        if (rig.rightWing) rig.rightWing.rotation.z = -flapAngle;
        if (rig.body) {
          rig.body.position.y = prefersReducedMotion
            ? 0
            : -Math.sin(t * flapFreq + a.phase) * 0.04 * glideMask + hopY;
        }
        if (rig.tail) {
          rig.tail.rotation.x = prefersReducedMotion ? 0 : Math.sin(t * 2.4 + a.phase) * 0.12;
        }
        continue;
      }

      // --- B) Swimming Aquatic Creatures (fish, shark, whale, ray, cephalopod, jellyfish) ---
      if (
        arch === 'fish' ||
        arch === 'shark' ||
        arch === 'whale' ||
        arch === 'ray' ||
        arch === 'cephalopod' ||
        arch === 'jellyfish'
      ) {
        const swimFreq =
          arch === 'whale'
            ? 3.4
            : arch === 'shark'
              ? 5.6
              : arch === 'ray'
                ? 3.8
                : arch === 'jellyfish'
                  ? 2.6
                  : 7.4;
        const activeFreq = swimFreq * (0.65 + spdNorm * 0.55);

        if (arch === 'ray') {
          const wave = prefersReducedMotion ? 0 : Math.sin(t * activeFreq + a.phase) * 0.44;
          if (rig.leftWing) rig.leftWing.rotation.z = wave;
          if (rig.rightWing) rig.rightWing.rotation.z = -wave;
          if (rig.tail) rig.tail.rotation.y = prefersReducedMotion ? 0 : Math.sin(t * activeFreq - 0.8) * 0.35;
        } else if (arch === 'whale') {
          // Horizontal cetacean fluke pumps up & down + slight lateral sway
          if (rig.tail) {
            rig.tail.rotation.x = prefersReducedMotion ? 0 : Math.sin(t * activeFreq + a.phase) * 0.42;
            rig.tail.rotation.y = prefersReducedMotion ? 0 : Math.sin(t * activeFreq * 0.6 + a.phase) * 0.16;
          }
          if (rig.body) {
            rig.body.position.y = hopY;
            rig.body.rotation.x = prefersReducedMotion ? 0 : Math.cos(t * activeFreq + a.phase) * 0.05;
          }
        } else if (arch === 'cephalopod' || arch === 'jellyfish') {
          const pulse = prefersReducedMotion ? 0 : Math.sin(t * activeFreq + a.phase);
          if (rig.body) {
            rig.body.scale.set(1 + pulse * 0.08, 1 - pulse * 0.07, 1 + pulse * 0.08);
            rig.body.position.y = hopY;
          }
          if (rig.seg0) rig.seg0.rotation.z = pulse * 0.28;
          if (rig.seg1) rig.seg1.rotation.z = -pulse * 0.28;
          if (rig.seg2) rig.seg2.rotation.x = (arch === 'jellyfish' ? 0 : Math.PI / 2) + pulse * 0.24;
          if (rig.seg3) rig.seg3.rotation.x = (arch === 'jellyfish' ? 0 : Math.PI / 2) - pulse * 0.24;
        } else {
          // Fish & Shark: vigorous left-to-right swishing tail + subtle counter-yaw body swim
          const swish = prefersReducedMotion ? 0 : Math.sin(t * activeFreq + a.phase);
          if (rig.tail) rig.tail.rotation.y = swish * (arch === 'shark' ? 0.46 : 0.56);
          if (rig.body) {
            rig.body.rotation.y = -swish * 0.08;
            rig.body.position.y = hopY;
          }
        }
        continue;
      }

      // --- C) Serpents (Land & Sea Snakes — elongated low-slung sinusoidal S-wave) ---
      if (arch === 'serpent') {
        const targetSleep = a.state === 'sleeping' ? 1 : 0;
        a.sleepBlend = THREE.MathUtils.damp(a.sleepBlend, targetSleep, 3.5, dt);
        const amp = prefersReducedMotion ? 0 : 0.14 * (1 - a.sleepBlend * 0.88) * (0.45 + spdNorm * 0.72);
        const freq = 6.8 * (0.72 + spdNorm * 0.5);
        const w0 = Math.sin(t * freq + a.phase);
        const w1 = Math.sin(t * freq + a.phase - 1.05);
        const w2 = Math.sin(t * freq + a.phase - 2.1);
        const w3 = Math.sin(t * freq + a.phase - 3.15);
        if (rig.seg0) {
          rig.seg0.position.x = w0 * amp;
          rig.seg0.rotation.y = Math.cos(t * freq + a.phase) * amp * 1.6;
        }
        if (rig.seg1) {
          rig.seg1.position.x = w1 * amp * 1.28;
          rig.seg1.rotation.y = Math.cos(t * freq + a.phase - 1.05) * amp * 1.9;
        }
        if (rig.seg2) {
          rig.seg2.position.x = w2 * amp * 1.52;
          rig.seg2.rotation.y = Math.cos(t * freq + a.phase - 2.1) * amp * 2.1;
        }
        if (rig.seg3) {
          rig.seg3.position.x = w3 * amp * 1.78;
          rig.seg3.rotation.y = Math.cos(t * freq + a.phase - 3.15) * amp * 2.3;
        }
        if (rig.head) {
          rig.head.rotation.y = Math.sin(t * freq + a.phase + 0.65) * amp * 1.35;
          rig.head.rotation.x = a.sleepBlend * 0.18;
        }
        if (rig.body) {
          rig.body.position.y = hopY;
          rig.body.rotation.y = -w0 * amp * 0.35;
        }
        continue;
      }

      // --- C2) Procedural Turtle (Domed Shell + 4-Flipper Breaststroke Paddling / Crawl) ---
      if (arch === 'turtle') {
        const swimB = a.state === 'swimming' ? Math.max(0.75, a.swimBlend) : a.swimBlend;
        const targetSleep = a.state === 'sleeping' && swimB < 0.2 ? 1 : 0;
        a.sleepBlend = THREE.MathUtils.damp(a.sleepBlend, targetSleep, 3.6, dt);
        const sleepB = a.sleepBlend;
        const isMoving = spd > 0.18 && sleepB < 0.6;

        const paddleFreq = (3.9 + speciesSpeedFactor * 1.9) * (0.75 + spdNorm * 0.45);
        const strokeSin = prefersReducedMotion ? 0 : Math.sin(t * paddleFreq + a.phase);
        const strokeCos = prefersReducedMotion ? 0 : Math.cos(t * paddleFreq + a.phase);

        const crawlFreq = (3.8 + speciesSpeedFactor * 1.6) * (0.75 + spdNorm * 0.45);
        const crawl =
          prefersReducedMotion || !isMoving
            ? 0
            : Math.sin(t * crawlFreq + a.phase) * 0.36 * Math.min(1.2, spdNorm + 0.25);

        // Front flippers: powerful synchronized breaststroke sweep (Y row + Z hydrofoil lift) in water,
        // smoothly blending to alternating tortoise crawl on shore
        if (rig.legFL) {
          rig.legFL.rotation.set(
            (1 - swimB) * (crawl * 0.45 * (1 - sleepB)),
            swimB * (strokeSin * 0.68) + (1 - swimB) * (crawl * 0.65 * (1 - sleepB)),
            swimB * (0.12 + strokeCos * 0.42),
          );
        }
        if (rig.legFR) {
          rig.legFR.rotation.set(
            (1 - swimB) * (-crawl * 0.45 * (1 - sleepB)),
            swimB * (-strokeSin * 0.68) + (1 - swimB) * (crawl * 0.65 * (1 - sleepB)),
            swimB * (-0.12 - strokeCos * 0.42),
          );
        }
        // Rear flippers: counter-phase rudder kick in water, alternating push on shore
        if (rig.legBL) {
          rig.legBL.rotation.set(
            swimB * (strokeCos * 0.24) + (1 - swimB) * (-crawl * 0.4 * (1 - sleepB)),
            swimB * (-strokeSin * 0.42) + (1 - swimB) * (-crawl * 0.55 * (1 - sleepB)),
            swimB * (strokeSin * 0.18),
          );
        }
        if (rig.legBR) {
          rig.legBR.rotation.set(
            swimB * (-strokeCos * 0.24) + (1 - swimB) * (crawl * 0.4 * (1 - sleepB)),
            swimB * (strokeSin * 0.42) + (1 - swimB) * (-crawl * 0.55 * (1 - sleepB)),
            swimB * (-strokeSin * 0.18),
          );
        }
        if (rig.head) {
          rig.head.rotation.x =
            sleepB * 0.25 - swimB * 0.14 + (prefersReducedMotion ? 0 : Math.sin(t * 2.1 + a.phase) * 0.05);
          rig.head.rotation.y = prefersReducedMotion ? 0 : Math.sin(t * 1.4 + a.phase) * 0.09 * (1 - sleepB);
        }
        if (rig.tail) {
          rig.tail.rotation.y = prefersReducedMotion ? 0 : strokeSin * 0.28 * (1 - sleepB);
        }
        if (rig.body) {
          rig.body.position.y =
            swimB * (strokeCos * 0.045) +
            (1 - swimB) * (Math.abs(crawl) * 0.025 * (1 - sleepB)) -
            sleepB * 0.08 +
            hopY;
          rig.body.rotation.set(
            swimB * (strokeSin * 0.08),
            swimB * (-strokeSin * 0.06),
            swimB * (strokeCos * 0.07) + (1 - swimB) * (crawl * 0.12 * (1 - sleepB)),
          );
          rig.body.scale.set(1, 1 - sleepB * 0.08, 1);
        }
        continue;
      }

      // --- C3) Elongated Sprawling Reptiles (Crocodile, Komodo, Magma Salamander) ---
      if (arch === 'reptile') {
        const swimB = a.state === 'swimming' ? Math.max(0.75, a.swimBlend) : a.swimBlend;
        const targetSleep = a.state === 'sleeping' && swimB < 0.2 ? 1 : 0;
        a.sleepBlend = THREE.MathUtils.damp(a.sleepBlend, targetSleep, 3.6, dt);
        const sleepB = a.sleepBlend;
        const isMoving = spd > 0.2 && sleepB < 0.6;

        const crawlFreq = (4.8 + speciesSpeedFactor * 2.2) * (a.state === 'hunting' ? 1.32 : 1.0);
        const crawl =
          prefersReducedMotion || !isMoving
            ? 0
            : Math.sin(t * crawlFreq + a.phase) * 0.42 * Math.min(1.25, spdNorm + 0.2);
        const swimTail = prefersReducedMotion
          ? 0
          : Math.sin(t * (5.2 + speciesSpeedFactor * 2.0) + a.phase);

        // On land: sprawling horizontal leg swing; in water: tuck legs back along body
        if (rig.legFL) {
          rig.legFL.rotation.set(0, (1 - swimB) * (crawl * (1 - sleepB)) - swimB * 0.85, 0);
        }
        if (rig.legFR) {
          rig.legFR.rotation.set(0, (1 - swimB) * (crawl * (1 - sleepB)) + swimB * 0.85, 0);
        }
        if (rig.legBL) {
          rig.legBL.rotation.set(0, (1 - swimB) * (-crawl * (1 - sleepB)) - swimB * 0.92, 0);
        }
        if (rig.legBR) {
          rig.legBR.rotation.set(0, (1 - swimB) * (-crawl * (1 - sleepB)) + swimB * 0.92, 0);
        }
        if (rig.tail) {
          rig.tail.rotation.y =
            (1 - swimB) * (prefersReducedMotion ? 0 : Math.sin(t * (isMoving ? 5.6 : 2.2) + a.phase) * 0.42 * (1 - sleepB)) +
            swimB * (swimTail * 0.62);
        }
        if (rig.head) {
          rig.head.rotation.x = sleepB * 0.16 - swimB * 0.08;
          rig.head.rotation.y =
            (1 - swimB) * (-crawl * 0.22) + swimB * (-swimTail * 0.14);
        }
        if (rig.body) {
          rig.body.position.y = -sleepB * 0.06 + swimB * (Math.cos(t * 4.5 + a.phase) * 0.03) + hopY;
          rig.body.rotation.set(
            0,
            (1 - swimB) * (crawl * 0.14) + swimB * (-swimTail * 0.14),
            (1 - swimB) * (crawl * 0.06),
          );
          rig.body.scale.set(1, 1 - sleepB * 0.1, 1);
        }
        continue;
      }

      // --- D) Penguin (Upright waddling gait on ice/shore <-> streamlined swimming in water) ---
      if (arch === 'penguin') {
        const swimB = a.state === 'swimming' ? Math.max(0.75, a.swimBlend) : a.swimBlend;
        const targetSleep = a.state === 'sleeping' && swimB < 0.2 ? 1 : 0;
        a.sleepBlend = THREE.MathUtils.damp(a.sleepBlend, targetSleep, 3.5, dt);
        const waddle =
          prefersReducedMotion || spd < 0.25 || a.sleepBlend > 0.5
            ? 0
            : Math.sin(t * 7.5 + a.phase);
        const paddle = prefersReducedMotion ? 0 : Math.sin(t * 5.8 + a.phase);
        if (rig.body) {
          rig.body.rotation.set(swimB * 1.05, 0, (1 - swimB) * waddle * 0.14);
          rig.body.position.y =
            (1 - swimB) * Math.abs(waddle) * 0.03 + swimB * paddle * 0.03 + hopY - a.sleepBlend * 0.08;
        }
        if (rig.leftWing) {
          rig.leftWing.rotation.z =
            (1 - swimB) * (0.12 + Math.abs(waddle) * 0.25) + swimB * (0.45 + paddle * 0.45);
        }
        if (rig.rightWing) {
          rig.rightWing.rotation.z =
            (1 - swimB) * (-0.12 - Math.abs(waddle) * 0.25) + swimB * (-0.45 - paddle * 0.45);
        }
        if (rig.legFL) rig.legFL.rotation.x = (1 - swimB) * waddle * 0.35 + swimB * (-0.75 + paddle * 0.2);
        if (rig.legFR) rig.legFR.rotation.x = (1 - swimB) * -waddle * 0.35 + swimB * (-0.75 - paddle * 0.2);
        continue;
      }

      // --- E) Quadrupeds, Land Insects & Crab ---
      const targetSleep = a.state === 'sleeping' ? 1 : 0;
      a.sleepBlend = THREE.MathUtils.damp(a.sleepBlend, targetSleep, 3.6, dt);
      const sleepB = a.sleepBlend;
      const isMoving = spd > 0.3 && sleepB < 0.6;

      const strideFreq =
        (arch === 'insect_land' || arch === 'crab'
          ? 12.0
          : a.species.scale > 1.2
            ? 5.2
            : 8.6) *
        (a.state === 'hunting' ? 1.38 : a.state === 'fleeing' ? 1.48 : 1.0);
      const strideAmp =
        a.state === 'hunting' || a.state === 'fleeing' ? 0.54 : 0.38;

      const activeStride =
        prefersReducedMotion || !isMoving
          ? 0
          : Math.sin(t * strideFreq + a.phase) * strideAmp * Math.min(1.25, spdNorm + 0.2);

      const frontFold = sleepB * 1.15;
      const backFold = -sleepB * 1.15;

      if (rig.legFL) rig.legFL.rotation.x = activeStride * (1 - sleepB) + frontFold;
      if (rig.legFR) rig.legFR.rotation.x = -activeStride * (1 - sleepB) + frontFold;
      if (rig.legBL) rig.legBL.rotation.x = -activeStride * (1 - sleepB) + backFold;
      if (rig.legBR) rig.legBR.rotation.x = activeStride * (1 - sleepB) + backFold;

      if (rig.body) {
        const bounceAmp = a.state === 'fleeing' ? 0.05 : a.state === 'hunting' ? 0.04 : 0.022;
        const walkBounce =
          prefersReducedMotion || !isMoving
            ? 0
            : Math.abs(Math.sin(t * strideFreq + a.phase)) * bounceAmp * (1 - sleepB);
        rig.body.position.y = walkBounce - 0.14 * sleepB + hopY;
        const breathY =
          !prefersReducedMotion && sleepB > 0.1
            ? 1 + Math.sin(t * 1.7 + a.phase) * 0.045 * sleepB
            : 1;
        rig.body.scale.set(1, breathY, 1);
      }

      if (rig.head) {
        let headPitch = 0;
        if (sleepB > 0.05) {
          headPitch = 0.4 * sleepB;
        } else if (a.state === 'hunting') {
          headPitch = 0.16;
        } else if (a.state === 'fleeing') {
          headPitch = -0.16;
        } else if (
          a.species.diet !== 'carnivore' &&
          a.state === 'grazing' &&
          !prefersReducedMotion &&
          (a.routine.state === 'foraging' || (spdNorm < 0.65 && Math.sin(t * 0.36 + a.phase) > 0.45))
        ) {
          headPitch = 0.52 + Math.sin(t * 5.0) * 0.07;
        } else if (!prefersReducedMotion) {
          headPitch = Math.sin(t * 2.2 + a.phase) * 0.06;
        }
        rig.head.rotation.x = headPitch;
        rig.head.rotation.z = sleepB * 0.16;
      }

      if (rig.tail) {
        const wagDamp = 1 - sleepB * 0.9;
        rig.tail.rotation.y = prefersReducedMotion
          ? 0
          : Math.sin(t * (a.state === 'hunting' ? 8.5 : 4.2) + a.phase) * 0.28 * wagDamp;
      }
    }
  });

  const handleSelectCreature = useCallback(
    (id: string) => {
      const agents = agentsRef.current;
      const found = agents.find((a) => a.id === id && a.alive) ?? null;

      if (onSelectCreatureRef.current) {
        if (!found) {
          setSelectedId(null);
          selectedIdRef.current = null;
          if (selectedCreaturePosRef) {
            selectedCreaturePosRef.current = null;
          }
          onSelectCreatureRef.current(null);
          return;
        }

        setSelectedId(found.id);
        selectedIdRef.current = found.id;
        hudSyncAccumRef.current = 0;

        const growthScale =
          found.traits.worldScale * getGrowthScaleFactor(found.age, found.maxAge);
        const lookYOffset =
          found.species.habitat === 'land' ? Math.max(0.65, growthScale * 0.38) : 0;
        if (selectedCreaturePosRef) {
          if (!selectedCreaturePosRef.current) {
            selectedCreaturePosRef.current = new THREE.Vector3(
              found.x,
              found.y + lookYOffset,
              found.z,
            );
          } else {
            selectedCreaturePosRef.current.set(
              found.x,
              found.y + lookYOffset,
              found.z,
            );
          }
        }

        const isTamed =
          !found.species.isDomestic &&
          Boolean(tamedBeastKeysRef.current?.has(buildBeastKey(planetId, found.id)));
        onSelectCreatureRef.current(
          buildSelectedCreatureSnapshot(found, agents, isTamed, planetId, seedSkin.id),
        );
        return;
      }

      setSelectedId((prev) => (prev === id ? null : id));
    },
    [planetId, seedSkin.id, selectedCreaturePosRef],
  );

  const handleDismiss = useCallback(() => {
    setSelectedId(null);
    selectedIdRef.current = null;
    if (selectedCreaturePosRef) {
      selectedCreaturePosRef.current = null;
    }
    onSelectCreatureRef.current?.(null);
  }, [selectedCreaturePosRef]);

  const handleRequestTameCreature = useCallback(
    (agent: CreatureSimAgent) => {
      if (agent.species.isDomestic || !onOpenTameModal) return;
      const tameKind = resolveTameableKind(agent.species);
      const stats = getTameableBeastStats(tameKind, seedSkin.id);
      setSelectedId(null);
      selectedIdRef.current = null;
      if (selectedCreaturePosRef) {
        selectedCreaturePosRef.current = null;
      }
      onSelectCreatureRef.current?.(null);
      onOpenTameModal({
        beastKey: buildBeastKey(planetId, agent.id),
        localId: agent.id,
        planetId,
        kind: tameKind,
        name: agent.label,
        subtitle: agent.subtitle,
        emoji: agent.traits.emoji,
        ...stats,
      });
    },
    [onOpenTameModal, planetId, seedSkin.id, selectedCreaturePosRef],
  );

  const visibleCreatures = useMemo(() => {
    void rosterVersion;
    return agentsRef.current.filter((a) => a.alive);
  }, [rosterVersion]);

  const enableShadows = graphicsQuality === 'high' && layerBudget.enableShadows;
  const showInlineCard = !onSelectCreature;

  return (
    <group name="planet_wildlife_3d">
      {visibleCreatures.map((creature) => {
        const beastKey = buildBeastKey(planetId, creature.id);
        const isTamed = !creature.species.isDomestic && Boolean(tamedBeastKeys?.has(beastKey));
        return (
          <ProceduralCreatureMesh
            key={creature.id}
            agent={creature}
            isSelected={selectedId === creature.id}
            isTamed={isTamed}
            showInlineCard={showInlineCard}
            builtFarmsCount={builtFarmsCount}
            castShadow={enableShadows && creature.species.habitat !== 'water'}
            registerRig={registerRig}
            onSelect={handleSelectCreature}
            onRequestTame={onOpenTameModal ? handleRequestTameCreature : undefined}
            onDismiss={handleDismiss}
          />
        );
      })}
      <LivingWorldLayers3D
        planetId={planetId}
        seedSkin={seedSkin}
        race={race}
        oceanLevel={effectiveWaterLevel}
        cityPlacements={cityPlacements}
        villageOrigin={villageOrigin}
        villageGroundY={villageGroundY}
        getGroundY={getGroundY}
        prefersReducedMotion={prefersReducedMotion}
        focusTargetRef={focusTargetRef}
        timeOfDayRef={timeOfDayRef}
        timeOfDay={timeOfDay}
        graphicsQuality={graphicsQuality}
        thermalPresetId={activeThermalPresetId}
        obstacles={obstacles}
        hiredMercenaryIds={hiredMercenaryIds}
        selectedCreatureId={selectedCreatureId ?? selectedId}
        selectedCreaturePosRef={selectedCreaturePosRef}
        onSelectCreature={onSelectCreature}
        onSelectMercenary={onSelectMercenary}
        onUnderwaterHubsReady={onUnderwaterHubsReady}
      />
    </group>
  );
};
