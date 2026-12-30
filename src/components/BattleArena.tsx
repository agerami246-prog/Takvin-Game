import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, RotateCw, Swords, X } from 'lucide-react';
import { CONCRETE_SEED_IDS, SEED_SKINS } from '../config/seedSkins';
import {
  BATTLE_WIN_DIAMOND_REWARD,
  BATTLE_WIN_GOLD_REWARD_BASE,
  INITIAL_DIAMONDS,
  INITIAL_GOLD,
} from '../data/dailyQuests';
import {
  formatCountdownClock,
  getHeroEffectiveCombatStats,
  getHeroLevel,
  HERO_BATTLE_XP_GAIN,
  isHeroUpgrading,
} from '../data/heroes';
import {
  BATTLE_ENERGY_CONFIG,
  canStartBattleWithEnergy,
  consumeBattleEnergy,
  HERO_XP_CONFIG,
  resolveBattleEnergyState,
  type BattleEnergyMode,
} from '../utils/rpgProgression';
import {
  ALL_DAO_LAWS,
  DAO_ACTIVE_DOMAIN_THRESHOLD,
  evaluateBattleDaoEffects,
  getBattleDaoDomainSummary,
} from '../data/daoLaws';
import { PLAYER_XP_REWARDS } from '../data/playerLevel';
import {
  loadOtherPlayersPlanets,
  saveGameState,
} from '../services/gameService';
import { playBattleHitSfx, playLevelUpSfx } from '../services/soundEffects';
import { HOME_PLANET_ID, type GalaxyPlanetNode } from '../data/galaxyConquest';
import {
  getNativeCityIncome,
  getPlanetEcosystem,
  type DungeonSpec,
  type NativeCitySpec,
} from '../data/planetLore';
import type { HellLayerSpec } from '../data/hellLayers';
import type {
  DungeonDeploymentConfig,
  GameSave,
  Hero,
  PlanetResources,
  PublicPlanetProfile,
  SeedSkin,
} from '../types/game';
import type {
  ArenaFloatingDamage,
  BattleHeroClassKey,
  CameraShakeTrigger,
  EnemyLungeRequest,
  HeroAttackCommand,
  HeroMoveCommand,
  HeroStrikeRequest,
  HitBurstEffect,
} from './BattleArena3D';

const BattleArena3D = React.lazy(() =>
  import('./BattleArena3D').then((m) => ({ default: m.BattleArena3D })),
);
import { HeroAvatar, inferHeroGender, resolveHeroClassKey } from './HeroAvatar';
import { BattleHUD, type BattleLogItem } from './BattleHUD';
import { BattleGuide, TAKVIN_BATTLE_GUIDE_STORAGE_KEY } from './BattleGuide';
import { ALL_RACES } from '../data/raceData';
import { DungeonModal } from './DungeonModal';
import {
  rollDungeonTreasureChest,
  type DungeonChestOutcome,
} from '../utils/dungeonTreasureEngine';
import type { DaoLawDefinition } from '../utils/threeThousandDaosEngine';
import {
  computeBalancedEnemyStats,
  resolveInheritedUnitRaceId,
  type CombatDifficultyTier,
} from '../utils/heroHunterDungeonBalanceEngine';
import {
  applyDefendMitigation,
  buildTacticalRetreatSummary,
  computeFairEnemyBalance,
  computePowerDeficitMultiplier,
  consumeDefendStance,
  createInitialBattleTacticalState,
  evaluateSkillAvailability,
  resolveBattleAction,
  type BattleTacticalState,
} from '../utils/battleTacticsEngine';
import { resolveHeroDisplayRaceProfile } from '../utils/heroRaceSyncEngine';
import type { ThermalPresetId } from '../utils/thermalPerformanceEngine';

interface BattleArenaProps {
  gameSave: GameSave;
  initialMode?: 'arena' | 'pvp_lords';
  conquestTarget?: GalaxyPlanetNode | null;
  nativeCityTarget?: NativeCitySpec | null;
  dungeonTarget?: DungeonSpec | null;
  dungeonDeployment?: DungeonDeploymentConfig | null;
  hellLayerTarget?: HellLayerSpec | null;
  isModal?: boolean;
  onGameSaveChange?: (updated: GameSave) => void;
  onVictoryLoot: (
    loot: PlanetResources,
    squadHeroIds?: string[],
    diamondLoot?: number,
  ) => Promise<void>;
  onConquestVictory?: (
    targetPlanet: GalaxyPlanetNode,
    squadHeroIds: string[],
  ) => Promise<void>;
  onNativeCityVictory?: (
    targetCity: NativeCitySpec,
    squadHeroIds: string[],
  ) => Promise<void>;
  onDungeonVictory?: (
    targetDungeon: DungeonSpec,
    squadHeroIds: string[],
    chestOutcome?: DungeonChestOutcome,
    deployment?: DungeonDeploymentConfig | null,
  ) => Promise<void>;
  onHellLayerVictory?: (
    targetLayer: HellLayerSpec,
    squadHeroIds: string[],
  ) => Promise<void>;
  onBattleXp?: (squadHeroIds: string[], xpGain: number) => void;
  activeCombatDaoLaw?: DaoLawDefinition | null;
  activeLawIds?: string[];
  mythicCombatPowerBonusPerHero?: number;
  evolutionStage?: number;
  population?: number;
  thermalPresetId?: ThermalPresetId;
  onExit: () => void;
}

interface OpponentPlanet {
  id?: string;
  name: string;
  race?: string;
  seedSkin: SeedSkin;
  resources: PlanetResources;
  maxHp: number;
  attackPower: number;
  diamondLoot: number;
  armySize: number;
  isRealPlayer?: boolean;
}

export type BattlePhase = 'PREPARING' | 'PLAYER_TURN' | 'OPPONENT_TURN' | 'VICTORY' | 'DEFEAT';

export interface BattleCompletionState {
  phase: BattlePhase;
  enemyHp: number;
  playerHp: number;
  livingHeroesCount: number;
  isTransitioningFloor: boolean;
  isAlreadyResolved: boolean;
}

export function evaluateBattleOutcome(
  state: BattleCompletionState,
): 'VICTORY' | 'DEFEAT' | null {
  if (state.phase !== 'PLAYER_TURN' && state.phase !== 'OPPONENT_TURN') {
    return null;
  }
  if (state.isAlreadyResolved || state.isTransitioningFloor) {
    return null;
  }
  if (state.enemyHp <= 0) {
    return 'VICTORY';
  }
  if (state.playerHp <= 0 || state.livingHeroesCount <= 0) {
    return 'DEFEAT';
  }
  return null;
}

const MAX_SQUAD_HEROES = 5;
const MAX_ARMY_SOLDIERS = 500;

const OPPONENT_NAMES = [
  'تاراکوس-۷',
  'نِبیولا-۹',
  'آرکانیا',
  'سولاریس قدیم',
  'وُرتکس-۴',
  'اُبسیدیا',
  'کائوس-۱۲',
  'ایلیون',
];

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

const OPPONENT_RACES: readonly string[] =
  ALL_RACES.length > 0
    ? ALL_RACES.map((r) => r.name)
    : [
        'فرشته',
        'اژدها',
        'تایتان',
        'اهریمن',
        'سایبورگ',
        'اورک جنگجو',
        'انسان',
        'الف والا',
        'گولم سنگین',
      ];

function computeSquadBaseline(heroes: Hero[]): { squadPower: number; squadHp: number } {
  const activeSquad = heroes
    .slice()
    .sort((a, b) => b.power - a.power)
    .slice(0, MAX_SQUAD_HEROES);
  if (activeSquad.length === 0) {
    return { squadPower: 80, squadHp: 220 };
  }
  let squadPower = 0;
  let squadHp = 0;
  for (const h of activeSquad) {
    const stats = getHeroEffectiveCombatStats(h);
    squadPower += stats.effectivePower;
    squadHp += Math.max(45, Math.round(stats.maxHp));
  }
  return {
    squadPower: Math.max(40, Math.round(squadPower)),
    squadHp: Math.max(120, Math.round(squadHp)),
  };
}

function rebalanceOpponentStats(
  heroes: Hero[],
  stageLevel: number,
  difficultyTier: CombatDifficultyTier,
  rawMaxHp: number,
  rawAttackPower: number,
): { maxHp: number; attackPower: number } {
  const { squadPower, squadHp } = computeSquadBaseline(heroes);
  const fair = computeFairEnemyBalance({
    squadPower,
    squadHp,
    stageLevel,
    difficultyTier,
    rawMaxHp,
    rawAttackPower,
  });
  return { maxHp: fair.maxHp, attackPower: fair.attackPower };
}

function generateOpponent(heroes: Hero[], knowledgeLevel: number): OpponentPlanet {
  const seedId = CONCRETE_SEED_IDS[Math.floor(Math.random() * CONCRETE_SEED_IDS.length)];
  const seedSkin = SEED_SKINS[seedId];
  const name = OPPONENT_NAMES[Math.floor(Math.random() * OPPONENT_NAMES.length)];
  const race = OPPONENT_RACES[Math.floor(Math.random() * OPPONENT_RACES.length)];

  const squadReference = Math.max(
    60,
    heroes
      .slice()
      .sort((a, b) => b.power - a.power)
      .slice(0, MAX_SQUAD_HEROES)
      .reduce((sum, h) => sum + h.power, 0),
  );

  const scale = Math.max(1, knowledgeLevel);
  const resources: PlanetResources = {
    energy: randomInt(80, 180) + scale * 15,
    population: randomInt(60, 160) + scale * 12,
    power: randomInt(50, 140) + scale * 10,
    wisdom: randomInt(55, 150) + scale * 10,
  };

  const rawMaxHp = Math.max(90, Math.round(squadReference * (0.95 + Math.random() * 0.45)));
  const rawAttackPower = Math.max(16, Math.round(rawMaxHp * (0.16 + Math.random() * 0.08)));
  const { maxHp, attackPower } = rebalanceOpponentStats(
    heroes,
    scale,
    'normal',
    rawMaxHp,
    rawAttackPower,
  );

  return {
    name,
    race,
    seedSkin,
    resources,
    maxHp,
    attackPower,
    diamondLoot: 0,
    armySize: Math.min(MAX_ARMY_SOLDIERS, Math.max(16, Math.round(resources.power * 0.45))),
    isRealPlayer: false,
  };
}

function buildOpponentFromRealSave(
  targetPlanet: PublicPlanetProfile,
  playerSquadRef: number,
  heroes: Hero[] = [],
): OpponentPlanet {
  const seedSkin = SEED_SKINS[targetPlanet.seedId] ?? SEED_SKINS.magic;
  const heroSum = Math.max(0, targetPlanet.heroesPower ?? 0);
  const planetPowerFactor = Math.round(targetPlanet.resources.power * 0.45);
  const baseStrength = Math.max(85, heroSum + planetPowerFactor, Math.round(playerSquadRef * 0.9));
  const rawMaxHp = Math.max(110, Math.round(baseStrength * 1.25));
  const rawAttackPower = Math.max(18, Math.round(rawMaxHp * 0.17));
  const { maxHp, attackPower } = rebalanceOpponentStats(
    heroes,
    Math.max(1, targetPlanet.era ?? 1),
    'elite',
    rawMaxHp,
    rawAttackPower,
  );
  const rawDiamonds = targetPlanet.diamonds ?? 60;
  const diamondLoot = Math.max(12, Math.min(50, Math.round(rawDiamonds * 0.22)));

  return {
    id: targetPlanet.uid,
    name: targetPlanet.planetName,
    race: targetPlanet.race || seedSkin.title,
    seedSkin,
    resources: { ...targetPlanet.resources },
    maxHp,
    attackPower,
    diamondLoot,
    armySize: Math.min(
      MAX_ARMY_SOLDIERS,
      Math.max(20, Math.round(targetPlanet.resources.power * 0.45)),
    ),
    isRealPlayer: true,
  };
}

function buildConquestOpponent(
  target: GalaxyPlanetNode,
  heroes: Hero[],
): OpponentPlanet {
  const seedSkin = SEED_SKINS[target.enemy.seedId] ?? SEED_SKINS.magic;
  const squadRef = Math.max(
    60,
    heroes
      .slice()
      .sort((a, b) => b.power - a.power)
      .slice(0, MAX_SQUAD_HEROES)
      .reduce((sum, h) => sum + h.power, 0),
  );
  const rawMaxHp = Math.max(target.enemy.baseHp, Math.round(squadRef * 0.92));
  const rawAttackPower = Math.max(
    target.enemy.attackPower,
    Math.round(rawMaxHp * 0.14),
  );
  const { maxHp, attackPower } = rebalanceOpponentStats(
    heroes,
    Math.max(1, Math.round(target.requiredPower / 40)),
    'elite',
    rawMaxHp,
    rawAttackPower,
  );
  const conquestPowerRef = Math.max(target.requiredPower, target.enemy.baseHp);

  return {
    id: target.id,
    name: `${target.name} (${target.enemy.guardianName})`,
    race: target.enemy.race,
    seedSkin,
    resources: {
      energy: target.rewards.energy,
      population: target.rewards.population,
      power: Math.round(target.requiredPower * 0.1),
      wisdom: Math.round(target.requiredWisdom * 0.1),
    },
    maxHp,
    attackPower,
    diamondLoot: target.rewards.diamonds,
    armySize: Math.min(
      MAX_ARMY_SOLDIERS,
      Math.max(12, Math.round(conquestPowerRef / 6)),
    ),
    isRealPlayer: false,
  };
}

function buildNativeCityOpponent(
  target: NativeCitySpec,
  planetSkin: SeedSkin,
  heroes: Hero[] = [],
): OpponentPlanet {
  const income = getNativeCityIncome(target, 'conquered');
  const rawMaxHp = Math.max(95, Math.round(target.militaryPower * 1.15));
  const rawAttackPower = Math.max(15, Math.round(target.militaryPower * 0.16));
  const { maxHp, attackPower } = rebalanceOpponentStats(
    heroes,
    Math.max(1, target.unlockLevel),
    'elite',
    rawMaxHp,
    rawAttackPower,
  );
  const diamondLoot = Math.max(6, target.unlockLevel * 3);

  return {
    id: target.id,
    name: target.name,
    race: target.raceName,
    seedSkin: {
      ...planetSkin,
      primaryColor: target.accentColor || planetSkin.primaryColor,
    },
    resources: {
      energy: income.energyPerYear * 4,
      population: target.unlockLevel * 12,
      power: Math.round(target.militaryPower * 0.15),
      wisdom: income.wisdomPerYear * 3,
    },
    maxHp,
    attackPower,
    diamondLoot,
    armySize: Math.min(
      MAX_ARMY_SOLDIERS,
      Math.max(14, Math.round(target.militaryPower / 5)),
    ),
    isRealPlayer: false,
  };
}

function buildDungeonFloorOpponent(
  target: DungeonSpec,
  floor: number,
  planetSkin: SeedSkin,
  heroes: Hero[] = [],
): OpponentPlanet {
  const safeFloor = Math.max(1, Math.min(target.floors, floor));
  const isFinalFloor = safeFloor >= target.floors;
  const wave =
    target.floorWaves[Math.min(safeFloor - 1, Math.max(0, target.floorWaves.length - 1))] ?? {
      name: target.bossName,
      race: target.bossRace,
      hpMultiplier: 1.2,
      armyCount: 20,
    };

  const rawMaxHp = Math.max(
    75,
    Math.round(target.baseEnemyPower * (isFinalFloor ? 1.45 : wave.hpMultiplier)),
  );
  const rawAttackPower = Math.max(12, Math.round(rawMaxHp * (isFinalFloor ? 0.16 : 0.13)));
  const { maxHp, attackPower } = rebalanceOpponentStats(
    heroes,
    Math.max(1, target.recommendedLevel + safeFloor - 1),
    isFinalFloor ? 'boss' : safeFloor === Math.ceil(target.floors * 0.5) ? 'mini_boss' : 'normal',
    rawMaxHp,
    rawAttackPower,
  );
  const accent = target.portalTheme === 'fiery' ? '#fde047' : '#e879f9';

  return {
    id: `${target.id}_f${safeFloor}`,
    name: `${isFinalFloor ? target.bossName : wave.name} (طبقه ${safeFloor.toLocaleString('fa-IR')}/${target.floors.toLocaleString('fa-IR')})`,
    race: isFinalFloor ? target.bossRace : wave.race,
    seedSkin: {
      ...planetSkin,
      primaryColor: target.accentColor,
      accentColor: accent,
    },
    resources: {
      energy: 0,
      population: 0,
      power: 0,
      wisdom: 0,
    },
    maxHp,
    attackPower,
    diamondLoot: target.rewards.diamonds,
    armySize: Math.min(MAX_ARMY_SOLDIERS, Math.max(10, wave.armyCount)),
    isRealPlayer: false,
  };
}

function buildHellLayerOpponent(
  layer: HellLayerSpec,
  planetSkin: SeedSkin,
  heroes: Hero[] = [],
): OpponentPlanet {
  const rawMaxHp = Math.max(100, Math.round(layer.bossPower * 1.35));
  const rawAttackPower = Math.max(14, Math.round(rawMaxHp * 0.16));
  const { maxHp, attackPower } = rebalanceOpponentStats(
    heroes,
    Math.max(1, layer.layerNumber * 2),
    'boss',
    rawMaxHp,
    rawAttackPower,
  );

  return {
    id: `hell_layer_${layer.layerNumber}`,
    name: `${layer.bossName} (طبقه ${layer.layerNumber.toLocaleString('fa-IR')}/۸ جهنم)`,
    race: layer.bossRace,
    seedSkin: {
      ...planetSkin,
      primaryColor: layer.lavaColor,
      accentColor: layer.fireColor,
    },
    resources: {
      energy: layer.reward.energy,
      population: 0,
      power: layer.reward.power,
      wisdom: 0,
    },
    maxHp,
    attackPower,
    diamondLoot: layer.reward.diamonds,
    armySize: Math.min(MAX_ARMY_SOLDIERS, Math.max(14, layer.minionCount)),
    isRealPlayer: false,
  };
}

const FALLBACK_REAL_SAVES: PublicPlanetProfile[] = [
  {
    uid: 'sim_lord_valkyria',
    saveId: 'save_sim_lord_valkyria',
    ownerName: 'فرمانروا والکیریا',
    planetName: 'آستاریا-پرایم',
    race: 'سایبرن',
    seedId: 'technology',
    era: 6,
    resources: { energy: 640, population: 520, power: 480, wisdom: 710 },
    heroesPower: 0,
    heroesCount: 0,
    diamonds: 140,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    uid: 'sim_lord_eldoria',
    saveId: 'save_sim_lord_eldoria',
    ownerName: 'ارباب الدوریا',
    planetName: 'اِلدوریا کهن',
    race: 'تایتان',
    seedId: 'magic',
    era: 8,
    resources: { energy: 820, population: 690, power: 610, wisdom: 940 },
    heroesPower: 0,
    heroesCount: 0,
    diamonds: 195,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    uid: 'sim_lord_chronos',
    saveId: 'save_sim_lord_chronos',
    ownerName: 'ارباب کرونوس',
    planetName: 'کرونوس-X',
    race: 'نئومورف',
    seedId: 'time',
    era: 9,
    resources: { energy: 980, population: 780, power: 750, wisdom: 1250 },
    heroesPower: 0,
    heroesCount: 0,
    diamonds: 240,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

export const BattleArena: React.FC<BattleArenaProps> = ({
  gameSave,
  initialMode = 'arena',
  conquestTarget = null,
  nativeCityTarget = null,
  dungeonTarget = null,
  dungeonDeployment = null,
  hellLayerTarget = null,
  isModal = false,
  onGameSaveChange,
  onVictoryLoot,
  onConquestVictory,
  onNativeCityVictory,
  onDungeonVictory,
  onHellLayerVictory,
  onBattleXp,
  activeCombatDaoLaw = null,
  activeLawIds,
  mythicCombatPowerBonusPerHero = 0,
  evolutionStage,
  population,
  thermalPresetId,
  onExit,
}) => {
  const isConquestMode = Boolean(conquestTarget);
  const isNativeCityMode = Boolean(nativeCityTarget);
  const isDungeonMode = Boolean(dungeonTarget);
  const isHellLayerMode = Boolean(hellLayerTarget);

  useEffect(() => {
    void import('./RaceAvatar3D').then((m) => m.preloadRaceCharacterModels()).catch(() => {});
  }, []);
  const isTargetedBattle = isConquestMode || isNativeCityMode || isDungeonMode || isHellLayerMode;
  const isDungeonAlreadyCleared = Boolean(
    dungeonTarget && (gameSave.clearedDungeons ?? []).includes(dungeonTarget.id),
  );
  const initialDungeonFloor = dungeonTarget
    ? Math.max(1, Math.min(dungeonTarget.floors, dungeonDeployment?.targetFloor ?? 1))
    : 1;
  const isSoloHeroDungeon = Boolean(
    dungeonTarget && dungeonDeployment?.mode === 'solo_hero',
  );
  const dungeonHeroHpMultiplier =
    isDungeonMode && dungeonDeployment
      ? dungeonDeployment.mode === 'solo_hero'
        ? 1.25
        : dungeonDeployment.mode === 'mercenaries'
          ? 1.16
          : 1
      : 1;
  const dungeonHeroDamageMultiplier =
    isDungeonMode && dungeonDeployment
      ? dungeonDeployment.mode === 'solo_hero'
        ? 1.24
        : dungeonDeployment.mode === 'mercenaries'
          ? 1.18
          : 1
      : 1;
  const homeOwnedPlanet = gameSave.ownedPlanets?.[HOME_PLANET_ID];
  const activeOwnedPlanet =
    (gameSave.activePlanetId && gameSave.ownedPlanets
      ? gameSave.ownedPlanets[gameSave.activePlanetId]
      : undefined) ?? homeOwnedPlanet;
  const planet = useMemo(
    () =>
      activeOwnedPlanet
        ? {
            ...gameSave.planet,
            id:
              activeOwnedPlanet.id === HOME_PLANET_ID || activeOwnedPlanet.isHome
                ? gameSave.planet.id
                : activeOwnedPlanet.id,
            name: activeOwnedPlanet.name,
            race: activeOwnedPlanet.race,
            seedId: activeOwnedPlanet.seedId,
            level: activeOwnedPlanet.level,
            knowledgeLevel: activeOwnedPlanet.knowledgeLevel,
            era: activeOwnedPlanet.era,
            year: activeOwnedPlanet.year,
            stability: activeOwnedPlanet.stability,
            resources: activeOwnedPlanet.resources,
            resourceCaps: activeOwnedPlanet.resourceCaps,
            generationRates: activeOwnedPlanet.generationRates,
          }
        : gameSave.planet,
    [activeOwnedPlanet, gameSave.planet],
  );
  const activeNativeRaceSoldiers = useMemo(
    () =>
      activeOwnedPlanet?.nativeRaceSoldiers ??
      homeOwnedPlanet?.nativeRaceSoldiers ??
      gameSave.nativeRaceSoldiers ??
      {},
    [
      activeOwnedPlanet?.nativeRaceSoldiers,
      homeOwnedPlanet?.nativeRaceSoldiers,
      gameSave.nativeRaceSoldiers,
    ],
  );
  const activeVillageSoldiers =
    activeOwnedPlanet?.villageSoldiers ??
    homeOwnedPlanet?.villageSoldiers ??
    gameSave.villageSoldiers ??
    0;
  const heroes = useMemo(() => {
    const safeBonus =
      Number.isFinite(mythicCombatPowerBonusPerHero) && mythicCombatPowerBonusPerHero > 0
        ? Math.round(mythicCombatPowerBonusPerHero)
        : 0;
    if (safeBonus <= 0) {
      return gameSave.heroes;
    }
    return gameSave.heroes.map((hero) => ({
      ...hero,
      power: Math.max(1, Math.round((Number.isFinite(hero.power) ? hero.power : 0) + safeBonus)),
    }));
  }, [gameSave.heroes, mythicCombatPowerBonusPerHero]);
  const battleDaoSummary = useMemo(
    () => getBattleDaoDomainSummary(gameSave.comprehendedDaos),
    [gameSave.comprehendedDaos],
  );
  const hasSpaceship = Boolean(gameSave.hasSpaceship);
  const playerSkin = SEED_SKINS[planet.seedId];
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [battleMode, setBattleMode] = useState<'arena' | 'pvp_lords'>(initialMode);
  const [realPlanetSaves, setRealPlanetSaves] = useState<PublicPlanetProfile[]>(FALLBACK_REAL_SAVES);
  const [isLoadingRealPlanets, setIsLoadingRealPlanets] = useState<boolean>(false);
  const [selectedRealPlanetId, setSelectedRealPlanetId] = useState<string>(
    FALLBACK_REAL_SAVES[0].uid,
  );
  const [diamondLootAwarded, setDiamondLootAwarded] = useState<number>(0);
  const [dungeonFloor, setDungeonFloor] = useState<number>(initialDungeonFloor);
  const [isDungeonChestOpened, setIsDungeonChestOpened] = useState<boolean>(false);
  const [isDungeonChestClaimed, setIsDungeonChestClaimed] = useState<boolean>(false);
  const dungeonChestClaimedRef = useRef<boolean>(false);
  const [isDungeonChestModalOpen, setIsDungeonChestModalOpen] = useState<boolean>(false);
  const [claimedChestOutcome, setClaimedChestOutcome] = useState<DungeonChestOutcome | null>(null);
  const [isTransitioningFloor, setIsTransitioningFloor] = useState<boolean>(false);

  const gold = gameSave.gold ?? INITIAL_GOLD;
  const diamonds = gameSave.diamonds ?? INITIAL_DIAMONDS;
  const { battleEnergy, battleEnergyUpdatedAt, msUntilNextRecharge } = useMemo(
    () =>
      resolveBattleEnergyState(
        gameSave.battleEnergy,
        gameSave.battleEnergyUpdatedAt,
        nowMs,
      ),
    [gameSave.battleEnergy, gameSave.battleEnergyUpdatedAt, nowMs],
  );
  const canAffordEnergyRefill = diamonds >= BATTLE_ENERGY_CONFIG.refillDiamondCost;

  useEffect(() => {
    const timer = window.setInterval(() => {
      const tickNow = Date.now();
      setNowMs(tickNow);

      const resolved = resolveBattleEnergyState(
        gameSave.battleEnergy,
        gameSave.battleEnergyUpdatedAt,
        tickNow,
      );
      const savedEnergy = gameSave.battleEnergy ?? BATTLE_ENERGY_CONFIG.maxEnergy;
      const savedUpdatedAt = gameSave.battleEnergyUpdatedAt ?? tickNow;

      if (
        resolved.battleEnergy !== savedEnergy ||
        (resolved.battleEnergy < BATTLE_ENERGY_CONFIG.maxEnergy &&
          resolved.battleEnergyUpdatedAt !== savedUpdatedAt)
      ) {
        const nextSave: GameSave = {
          ...gameSave,
          battleEnergy: resolved.battleEnergy,
          battleEnergyUpdatedAt: resolved.battleEnergyUpdatedAt,
        };
        if (onGameSaveChange) {
          onGameSaveChange(nextSave);
        }
        void saveGameState(nextSave).catch(() => {
          // Keep local state if offline
        });
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [gameSave, onGameSaveChange]);

  const [opponent, setOpponent] = useState<OpponentPlanet>(() =>
    conquestTarget
      ? buildConquestOpponent(conquestTarget, heroes)
      : nativeCityTarget
        ? buildNativeCityOpponent(nativeCityTarget, playerSkin, heroes)
        : dungeonTarget
          ? buildDungeonFloorOpponent(dungeonTarget, initialDungeonFloor, playerSkin, heroes)
          : hellLayerTarget
            ? buildHellLayerOpponent(hellLayerTarget, playerSkin, heroes)
            : generateOpponent(heroes, planet.knowledgeLevel),
  );
  const [selectedHeroIds, setSelectedHeroIds] = useState<string[]>(() => {
    if (dungeonTarget && dungeonDeployment && dungeonDeployment.heroIds.length > 0) {
      const validIds = dungeonDeployment.heroIds.filter((id) =>
        heroes.some((hero) => hero.id === id),
      );
      if (validIds.length > 0) {
        return dungeonDeployment.mode === 'solo_hero'
          ? validIds.slice(0, 1)
          : validIds.slice(0, MAX_SQUAD_HEROES);
      }
    }
    return dungeonTarget || hellLayerTarget
      ? heroes
          .slice()
          .sort((a, b) => b.power - a.power)
          .slice(0, MAX_SQUAD_HEROES)
          .map((h) => h.id)
      : heroes.slice(0, MAX_SQUAD_HEROES).map((h) => h.id);
  });
  const [phase, setPhase] = useState<BattlePhase>('PREPARING');
  const [turn, setTurn] = useState(1);
  const [activeSquadIndex, setActiveSquadIndex] = useState(0);
  const [playerHp, setPlayerHp] = useState(100);
  const [playerMaxHp, setPlayerMaxHp] = useState(100);
  const [opponentHp, setOpponentHp] = useState(opponent.maxHp);
  const [lootAwarded, setLootAwarded] = useState<PlanetResources | null>(null);
  const [isSavingLoot, setIsSavingLoot] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );
  const [isStriking, setIsStriking] = useState(false);
  const [isOpponentShaking, setIsOpponentShaking] = useState(false);
  const [isGuardianShieldVisible, setIsGuardianShieldVisible] = useState(false);
  const [floatingDamages, setFloatingDamages] = useState<ArenaFloatingDamage[]>([]);
  const [strikeRequest, setStrikeRequest] = useState<HeroStrikeRequest | null>(null);
  const [enemyLungeRequest, setEnemyLungeRequest] = useState<EnemyLungeRequest | null>(null);
  const [hitBurst, setHitBurst] = useState<HitBurstEffect | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [lastHitTimestamp, setLastHitTimestamp] = useState<number>(0);
  const [cameraShakeTrigger, setCameraShakeTrigger] = useState<CameraShakeTrigger | null>(null);
  const [battleLogs, setBattleLogs] = useState<BattleLogItem[]>([]);
  const [battleResetKey, setBattleResetKey] = useState(0);
  const [liveArmyCounts, setLiveArmyCounts] = useState<{ player: number; enemy: number } | null>(
    null,
  );
  const [controlledHeroId, setControlledHeroId] = useState<string | undefined>(
    () =>
      (dungeonTarget && dungeonDeployment?.heroIds[0]) || heroes[0]?.id,
  );
  const [heroMoveCommand, setHeroMoveCommand] = useState<HeroMoveCommand | null>(null);
  const [heroAttackCommand, setHeroAttackCommand] = useState<HeroAttackCommand | null>(null);
  const [heroHpMap, setHeroHpMap] = useState<Record<string, { hp: number; maxHp: number }>>(() => {
    const initial: Record<string, { hp: number; maxHp: number }> = {};
    for (const h of heroes) {
      const m = Math.max(
        45,
        Math.round(getHeroEffectiveCombatStats(h).maxHp * dungeonHeroHpMultiplier),
      );
      initial[h.id] = { hp: m, maxHp: m };
    }
    return initial;
  });
  const [isGuideOpen, setIsGuideOpen] = useState<boolean>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return !window.localStorage.getItem(TAKVIN_BATTLE_GUIDE_STORAGE_KEY);
      }
    } catch {
      // Ignore storage access errors
    }
    return false;
  });

  const timersRef = useRef<number[]>([]);
  const playerHpRef = useRef<number>(100);
  const opponentHpRef = useRef<number>(opponent.maxHp);
  const heroHpMapRef = useRef<Record<string, { hp: number; maxHp: number }>>(heroHpMap);
  const requestCounterRef = useRef(0);
  const manualCommandCounterRef = useRef(0);
  const cameraShakeCounterRef = useRef(0);
  const battleLogCounterRef = useRef(0);
  const lastCounterTimeRef = useRef(0);
  const lastSoldierDmgPopRef = useRef(0);
  const lastEnemyHeroDmgPopRef = useRef<Record<string, number>>({});
  const lastSoldierBossShakeRef = useRef(0);
  const battleResolvedRef = useRef(false);
  const [tacticalState, setTacticalState] = useState<BattleTacticalState>(() =>
    createInitialBattleTacticalState(),
  );
  const tacticalStateRef = useRef<BattleTacticalState>(tacticalState);
  tacticalStateRef.current = tacticalState;
  const pendingStrikeRef = useRef<{
    requestId: number;
    heroName: string;
    heroClassKey: BattleHeroClassKey;
    damage: number;
    nextOpponentHp: number;
    isGuardian: boolean;
    isSpecialSkill: boolean;
    shieldHeal: number;
  } | null>(null);
  const pendingCounterRef = useRef<{
    requestId: number;
    shieldProtected: boolean;
    counterDamage: number;
  } | null>(null);

  const scheduleTimer = useCallback((fn: () => void, delayMs: number): number => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, delayMs);
    timersRef.current.push(id);
    return id;
  }, []);

  const triggerHudHitShake = useCallback(() => {
    setLastHitTimestamp(Date.now());
  }, []);

  const triggerHeavyCameraShake = useCallback((intensity = 0.08, duration = 0.2) => {
    cameraShakeCounterRef.current += 1;
    setCameraShakeTrigger({
      id: cameraShakeCounterRef.current,
      intensity,
      duration,
    });
  }, []);

  const pushBattleLog = useCallback(
    (message: string, tone: BattleLogItem['tone'] = 'info') => {
      battleLogCounterRef.current += 1;
      const entryId = `blog_${Date.now()}_${battleLogCounterRef.current}`;
      const entry: BattleLogItem = {
        id: entryId,
        message,
        tone,
        createdAt: Date.now(),
      };
      setBattleLogs((prev) => [...prev.slice(-4), entry]);
      scheduleTimer(() => {
        setBattleLogs((prev) => prev.filter((item) => item.id !== entryId));
      }, 7000);
    },
    [scheduleTimer],
  );

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(media.matches);
    const listener = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const compactMedia = window.matchMedia('(max-width: 639px)');
    setIsCompactViewport(compactMedia.matches);
    const onCompactChange = (e: MediaQueryListEvent) => setIsCompactViewport(e.matches);
    compactMedia.addEventListener('change', onCompactChange);
    return () => compactMedia.removeEventListener('change', onCompactChange);
  }, []);

  useEffect(() => {
    return () => {
      clearAllTimers();
    };
  }, [clearAllTimers]);

  const selectedSquad = useMemo(
    () => heroes.filter((hero) => selectedHeroIds.includes(hero.id)),
    [heroes, selectedHeroIds],
  );

  const activeSoldierRaces = useMemo(() => {
    const races: string[] = [];
    const ecosystem = getPlanetEcosystem(planet.seedId);
    for (const city of ecosystem.nativeCities) {
      if ((activeNativeRaceSoldiers[city.id] ?? 0) > 0 && city.raceName?.trim()) {
        races.push(city.raceName.trim());
      }
    }
    return races;
  }, [activeNativeRaceSoldiers, planet.seedId]);

  const comprehendedLaws50Plus = useMemo(
    () =>
      ALL_DAO_LAWS.filter(
        (law) => (gameSave.comprehendedDaos?.[law.id] ?? 0) >= DAO_ACTIVE_DOMAIN_THRESHOLD,
      ),
    [gameSave.comprehendedDaos],
  );

  const battleDaoEvaluation = useMemo(() => {
    const activeSquadForEval = selectedSquad.length > 0 ? selectedSquad : heroes;
    return evaluateBattleDaoEffects({
      comprehendedDaos:
        comprehendedLaws50Plus.length > 0 ? gameSave.comprehendedDaos : undefined,
      planetSeedId: planet.seedId,
      planetName: planet.name,
      planetRace: planet.race || gameSave.heroes[0]?.race || playerSkin.title,
      heroes: activeSquadForEval.map((h) => {
        const profile = resolveHeroDisplayRaceProfile(h);
        return {
          id: h.id,
          race: profile.isCanonical ? profile.raceId : profile.persianName,
          seedId: h.seedId,
        };
      }),
      activeSoldierRaces,
    });
  }, [
    activeSoldierRaces,
    comprehendedLaws50Plus.length,
    gameSave.comprehendedDaos,
    gameSave.heroes,
    heroes,
    planet.name,
    planet.race,
    planet.seedId,
    playerSkin.title,
    selectedSquad,
  ]);

  const effectiveDaoCombatMultiplier = useMemo(
    () => battleDaoSummary.combatDamageMultiplier * battleDaoEvaluation.soldierMultiplier,
    [battleDaoEvaluation.soldierMultiplier, battleDaoSummary.combatDamageMultiplier],
  );

  const battleArena3DSquad = useMemo(
    () =>
      selectedSquad.map((hero) => {
        const heroRaceMult = battleDaoEvaluation.heroMultipliers[hero.id] ?? 1;
        const soldierMult = Math.max(1, battleDaoEvaluation.soldierMultiplier);
        const attackPower = getHeroEffectiveCombatStats(hero).attackPower;
        const scaledPower = Math.max(
          1,
          Number((attackPower * (heroRaceMult / soldierMult)).toFixed(2)),
        );
        if (scaledPower === hero.power) return hero;
        return {
          ...hero,
          power: scaledPower,
        };
      }),
    [battleDaoEvaluation.heroMultipliers, battleDaoEvaluation.soldierMultiplier, selectedSquad],
  );

  const deadHeroIds = useMemo(
    () =>
      phase === 'PREPARING'
        ? []
        : selectedSquad
            .filter((hero) => (heroHpMap[hero.id]?.hp ?? 1) <= 0)
            .map((hero) => hero.id),
    [heroHpMap, phase, selectedSquad],
  );

  const livingSquad = useMemo(() => {
    if (phase === 'PREPARING') return selectedSquad;
    return selectedSquad.filter((hero) => (heroHpMap[hero.id]?.hp ?? 1) > 0);
  }, [heroHpMap, phase, selectedSquad]);

  const livingHeroesCount = livingSquad.length;

  const activeControlledHero = useMemo(
    () => livingSquad.find((h) => h.id === controlledHeroId) ?? livingSquad[0],
    [controlledHeroId, livingSquad],
  );

  useEffect(() => {
    if (livingSquad.length > 0 && !livingSquad.some((h) => h.id === controlledHeroId)) {
      setControlledHeroId(livingSquad[0].id);
    }
  }, [controlledHeroId, livingSquad]);

  useEffect(() => {
    setHeroHpMap((prev) => {
      const next: Record<string, { hp: number; maxHp: number }> = {};
      for (const h of heroes) {
        const computedMax = Math.max(
          45,
          Math.round(getHeroEffectiveCombatStats(h).maxHp * dungeonHeroHpMultiplier),
        );
        const existing = prev[h.id];
        if (existing) {
          next[h.id] = {
            hp: Math.min(computedMax, existing.hp),
            maxHp: computedMax,
          };
        } else {
          next[h.id] = { hp: computedMax, maxHp: computedMax };
        }
      }
      heroHpMapRef.current = next;
      return next;
    });
  }, [dungeonHeroHpMultiplier, heroes]);

  const totalSquadPower = useMemo(
    () => selectedSquad.reduce((sum, hero) => sum + getHeroEffectiveCombatStats(hero).effectivePower, 0),
    [selectedSquad],
  );

  const computedInitialPlayerHp = useMemo(() => {
    if (selectedSquad.length === 0) return 80;
    return selectedSquad.reduce(
      (sum, h) =>
        sum +
        Math.max(45, Math.round(getHeroEffectiveCombatStats(h).maxHp * dungeonHeroHpMultiplier)),
      0,
    );
  }, [dungeonHeroHpMultiplier, selectedSquad]);

  const displayedPlayerMaxHp = phase === 'PREPARING' ? computedInitialPlayerHp : playerMaxHp;
  const displayedPlayerHp = phase === 'PREPARING' ? computedInitialPlayerHp : playerHp;

  const previewLoot = useMemo<PlanetResources>(
    () => ({
      energy: Math.max(1, Math.round(opponent.resources.energy * 0.2)),
      population: Math.max(1, Math.round(opponent.resources.population * 0.2)),
      power: Math.max(1, Math.round(opponent.resources.power * 0.2)),
      wisdom: Math.max(1, Math.round(opponent.resources.wisdom * 0.2)),
    }),
    [opponent.resources],
  );

  // بارگذاری لیست سیارات واقعی سایر بازیکنان از دیتابیس Firestore
  useEffect(() => {
    let active = true;
    setIsLoadingRealPlanets(true);
    loadOtherPlayersPlanets(gameSave.ownerId)
      .then((dbPlanets) => {
        if (!active) return;
        const combined = [...dbPlanets];
        for (const fallback of FALLBACK_REAL_SAVES) {
          if (!combined.some((item) => item.uid === fallback.uid)) {
            combined.push(fallback);
          }
        }
        setRealPlanetSaves(combined);
        if (combined.length > 0) {
          setSelectedRealPlanetId((prev) =>
            combined.some((s) => s.uid === prev) ? prev : combined[0].uid,
          );
        }
      })
      .catch(() => {
        // Fallback list already populated
      })
      .finally(() => {
        if (active) {
          setIsLoadingRealPlanets(false);
        }
      });
    return () => {
      active = false;
    };
  }, [gameSave.ownerId]);

  // همگام‌سازی حریف هنگام تغییر حالت بین کلسیوم تمرینی، نبرد اربابان سیارات یا فتح کهکشانی
  useEffect(() => {
    if (
      phase === 'PLAYER_TURN' ||
      phase === 'OPPONENT_TURN' ||
      phase === 'VICTORY' ||
      phase === 'DEFEAT'
    ) {
      return;
    }
    if (conquestTarget) {
      const nextOpp = buildConquestOpponent(conquestTarget, heroes);
      battleResolvedRef.current = false;
      setOpponent(nextOpp);
      setOpponentHp(nextOpp.maxHp);
      opponentHpRef.current = nextOpp.maxHp;
      setPhase('PREPARING');
      setLootAwarded(null);
      setDiamondLootAwarded(0);
      return;
    }
    if (nativeCityTarget) {
      const nextOpp = buildNativeCityOpponent(nativeCityTarget, playerSkin, heroes);
      battleResolvedRef.current = false;
      setOpponent(nextOpp);
      setOpponentHp(nextOpp.maxHp);
      opponentHpRef.current = nextOpp.maxHp;
      setPhase('PREPARING');
      setLootAwarded(null);
      setDiamondLootAwarded(0);
      return;
    }
    if (dungeonTarget) {
      const targetStartFloor = Math.max(
        1,
        Math.min(dungeonTarget.floors, dungeonDeployment?.targetFloor ?? 1),
      );
      const nextOpp = buildDungeonFloorOpponent(
        dungeonTarget,
        targetStartFloor,
        playerSkin,
        heroes,
      );
      battleResolvedRef.current = false;
      setDungeonFloor(targetStartFloor);
      if (dungeonDeployment && dungeonDeployment.heroIds.length > 0) {
        const validIds = dungeonDeployment.heroIds.filter((id) =>
          heroes.some((hero) => hero.id === id),
        );
        if (validIds.length > 0) {
          const nextIds =
            dungeonDeployment.mode === 'solo_hero'
              ? validIds.slice(0, 1)
              : validIds.slice(0, MAX_SQUAD_HEROES);
          setSelectedHeroIds(nextIds);
          setControlledHeroId(nextIds[0]);
        }
      }
      setIsDungeonChestOpened(false);
      setIsDungeonChestClaimed(false);
      setIsTransitioningFloor(false);
      setOpponent(nextOpp);
      setOpponentHp(nextOpp.maxHp);
      opponentHpRef.current = nextOpp.maxHp;
      setPhase('PREPARING');
      setLootAwarded(null);
      setDiamondLootAwarded(0);
      return;
    }
    if (hellLayerTarget) {
      const nextOpp = buildHellLayerOpponent(hellLayerTarget, playerSkin, heroes);
      battleResolvedRef.current = false;
      setOpponent(nextOpp);
      setOpponentHp(nextOpp.maxHp);
      opponentHpRef.current = nextOpp.maxHp;
      setPhase('PREPARING');
      setLootAwarded(null);
      setDiamondLootAwarded(0);
      return;
    }
    if (battleMode === 'pvp_lords') {
      const targetPlanet =
        realPlanetSaves.find((s) => s.uid === selectedRealPlanetId) ?? realPlanetSaves[0];
      if (targetPlanet) {
        const nextOpp = buildOpponentFromRealSave(
          targetPlanet,
          Math.max(60, totalSquadPower),
          heroes,
        );
        battleResolvedRef.current = false;
        setOpponent(nextOpp);
        setOpponentHp(nextOpp.maxHp);
        opponentHpRef.current = nextOpp.maxHp;
        setPhase('PREPARING');
        setLootAwarded(null);
        setDiamondLootAwarded(0);
      }
    } else if (opponent.isRealPlayer) {
      const nextOpp = generateOpponent(heroes, planet.knowledgeLevel);
      battleResolvedRef.current = false;
      setOpponent(nextOpp);
      setOpponentHp(nextOpp.maxHp);
      opponentHpRef.current = nextOpp.maxHp;
      setPhase('PREPARING');
      setLootAwarded(null);
      setDiamondLootAwarded(0);
    }
  }, [battleMode, conquestTarget, dungeonDeployment, dungeonTarget, hellLayerTarget, nativeCityTarget, playerSkin, selectedRealPlanetId, realPlanetSaves]);

  const handleToggleHero = (heroId: string) => {
    if (phase !== 'PREPARING') return;
    if (isSoloHeroDungeon) {
      setSelectedHeroIds([heroId]);
      setControlledHeroId(heroId);
      return;
    }
    setSelectedHeroIds((prev) => {
      if (prev.includes(heroId)) {
        return prev.filter((id) => id !== heroId);
      }
      if (prev.length >= MAX_SQUAD_HEROES) {
        return [...prev.slice(1), heroId];
      }
      return [...prev, heroId];
    });
  };

  const handleAutoSelectBestTeam = useCallback(() => {
    if (heroes.length === 0) return;

    const sortByPowerAndLevel = (list: Hero[]) =>
      list.slice().sort((a, b) => {
        const powerDiff = (b.power ?? 0) - (a.power ?? 0);
        if (powerDiff !== 0) return powerDiff;
        return getHeroLevel(b) - getHeroLevel(a);
      });

    if (phase === 'PREPARING') {
      const maxSlots = isSoloHeroDungeon ? 1 : MAX_SQUAD_HEROES;
      const bestHeroes = sortByPowerAndLevel(heroes).slice(0, maxSlots);
      const bestIds = bestHeroes.map((h) => h.id);
      setSelectedHeroIds(bestIds);
      if (bestHeroes[0]) {
        setControlledHeroId(bestHeroes[0].id);
      }
      const totalPower = bestHeroes.reduce((sum, h) => sum + h.power, 0);
      setStatusNotice(
        isSoloHeroDungeon
          ? `⚡ قوی‌ترین قهرمان تکی (${bestHeroes[0]?.name ?? 'قهرمان'}) برای نبرد با ۳× XP آماده شد`
          : `⚡ بهترین تیم (${bestHeroes.length.toLocaleString('fa-IR')} قهرمان · قدرت ${totalPower.toLocaleString('fa-IR')}) آماده شد`,
      );
      scheduleTimer(() => setStatusNotice(null), 2400);
      pushBattleLog(
        isSoloHeroDungeon
          ? `⚡ اعزام تک‌نفره: ${bestHeroes[0]?.name ?? 'قهرمان'} آماده دوئل تالار باس است`
          : `⚡ چینش خودکار: ${bestHeroes.length.toLocaleString('fa-IR')} قهرمان برتر برای نبرد آماده شدند`,
        'skill',
      );
      return;
    }

    if (phase === 'PLAYER_TURN' || phase === 'OPPONENT_TURN') {
      const bestLiving = sortByPowerAndLevel(livingSquad)[0];
      if (bestLiving) {
        setControlledHeroId(bestLiving.id);
        pushBattleLog(`⚡ قوی‌ترین قهرمان زنده (${bestLiving.name}) برای حمله انتخاب شد`, 'skill');
      }
    }
  }, [heroes, isSoloHeroDungeon, livingSquad, phase, pushBattleLog, scheduleTimer]);

  const resetVisualEffects = useCallback(() => {
    setIsStriking(false);
    setIsOpponentShaking(false);
    setIsGuardianShieldVisible(false);
    setStrikeRequest(null);
    setEnemyLungeRequest(null);
    setHitBurst(null);
    setHeroMoveCommand(null);
    setHeroAttackCommand(null);
    pendingStrikeRef.current = null;
    pendingCounterRef.current = null;
  }, []);

  const handleRerollOpponent = () => {
    if (phase === 'PLAYER_TURN' || phase === 'OPPONENT_TURN' || isStriking) return;
    clearAllTimers();
    battleResolvedRef.current = false;
    const nextOpponent = generateOpponent(heroes, planet.knowledgeLevel);
    setOpponent(nextOpponent);
    setOpponentHp(nextOpponent.maxHp);
    opponentHpRef.current = nextOpponent.maxHp;
    setPhase('PREPARING');
    setTurn(1);
    setActiveSquadIndex(0);
    setLootAwarded(null);
    setDiamondLootAwarded(0);
    setStatusNotice(null);
    resetVisualEffects();
    setFloatingDamages([]);
    setBattleLogs([]);
    setLiveArmyCounts(null);
    setHeroHpMap(() => {
      const resetMap: Record<string, { hp: number; maxHp: number }> = {};
      for (const h of heroes) {
        const m = Math.max(
          45,
          Math.round(getHeroEffectiveCombatStats(h).maxHp * dungeonHeroHpMultiplier),
        );
        resetMap[h.id] = { hp: m, maxHp: m };
      }
      heroHpMapRef.current = resetMap;
      return resetMap;
    });
    setBattleResetKey((k) => k + 1);
  };

  const handleRefillBattleEnergy = () => {
    if (battleEnergy >= BATTLE_ENERGY_CONFIG.maxEnergy || !canAffordEnergyRefill) return;
    const updatedNow = Date.now();
    const nextSave: GameSave = {
      ...gameSave,
      diamonds: Math.max(0, diamonds - BATTLE_ENERGY_CONFIG.refillDiamondCost),
      battleEnergy: BATTLE_ENERGY_CONFIG.maxEnergy,
      battleEnergyUpdatedAt: updatedNow,
    };
    if (onGameSaveChange) {
      onGameSaveChange(nextSave);
    }
    void saveGameState(nextSave).catch(() => {
      // Keep local update if offline
    });
    setStatusNotice(null);
  };

  const triggerVictory = useCallback(() => {
    if (battleResolvedRef.current) return;
    battleResolvedRef.current = true;
    clearAllTimers();
    resetVisualEffects();
    opponentHpRef.current = 0;
    setOpponentHp(0);
    setPhase('VICTORY');
    pushBattleLog(`🏆 پیروزی! ${opponent.name} شکست خورد`, 'skill');

    if (conquestTarget && onConquestVictory) {
      const conquestLoot: PlanetResources = {
        energy: conquestTarget.rewards.energy,
        population: conquestTarget.rewards.population,
        power: 0,
        wisdom: 0,
      };
      setLootAwarded(conquestLoot);
      setDiamondLootAwarded(conquestTarget.rewards.diamonds);
      setIsSavingLoot(true);
      void onConquestVictory(conquestTarget, selectedHeroIds).finally(() => {
        setIsSavingLoot(false);
      });
      return;
    }

    if (nativeCityTarget && onNativeCityVictory) {
      const cityIncome = getNativeCityIncome(nativeCityTarget, 'conquered');
      const cityLoot: PlanetResources = {
        energy: cityIncome.energyPerYear * 4,
        population: 0,
        power: 0,
        wisdom: cityIncome.wisdomPerYear * 3,
      };
      const cityDiamonds = Math.max(6, nativeCityTarget.unlockLevel * 3);
      setLootAwarded(cityLoot);
      setDiamondLootAwarded(cityDiamonds);
      setIsSavingLoot(true);
      void onNativeCityVictory(nativeCityTarget, selectedHeroIds).finally(() => {
        setIsSavingLoot(false);
      });
      return;
    }

    if (dungeonTarget) {
      setLootAwarded({ energy: 0, population: 0, power: 0, wisdom: 0 });
      setDiamondLootAwarded(dungeonTarget.rewards.diamonds);
      setIsDungeonChestOpened(false);
      setIsDungeonChestClaimed(false);
      dungeonChestClaimedRef.current = false;
      setIsDungeonChestModalOpen(false);
      setClaimedChestOutcome(null);
      playLevelUpSfx();
      return;
    }

    if (hellLayerTarget && onHellLayerVictory) {
      const hellLoot: PlanetResources = {
        energy: hellLayerTarget.reward.energy,
        population: 0,
        power: hellLayerTarget.reward.power,
        wisdom: 0,
      };
      setLootAwarded(hellLoot);
      setDiamondLootAwarded(hellLayerTarget.reward.diamonds);
      setIsSavingLoot(true);
      playLevelUpSfx();
      void onHellLayerVictory(hellLayerTarget, selectedHeroIds).finally(() => {
        setIsSavingLoot(false);
      });
      return;
    }

    const earnedDiamonds = opponent.isRealPlayer
      ? opponent.diamondLoot
      : Math.max(BATTLE_WIN_DIAMOND_REWARD, opponent.diamondLoot);
    setLootAwarded(previewLoot);
    setDiamondLootAwarded(earnedDiamonds);
    setIsSavingLoot(true);

    void onVictoryLoot(previewLoot, selectedHeroIds, earnedDiamonds).finally(() => {
      setIsSavingLoot(false);
    });
  }, [
    clearAllTimers,
    conquestTarget,
    dungeonTarget,
    hellLayerTarget,
    nativeCityTarget,
    onConquestVictory,
    onHellLayerVictory,
    onNativeCityVictory,
    onVictoryLoot,
    opponent.diamondLoot,
    opponent.isRealPlayer,
    opponent.name,
    previewLoot,
    pushBattleLog,
    resetVisualEffects,
    selectedHeroIds,
  ]);

  const handleOpenDungeonChest = useCallback(() => {
    if (!dungeonTarget || isDungeonChestOpened) return;
    setIsDungeonChestModalOpen(true);
  }, [dungeonTarget, isDungeonChestOpened]);

  const handleClaimDungeonChest = useCallback(
    (outcome: DungeonChestOutcome) => {
      if (!dungeonTarget) return;
      setClaimedChestOutcome(outcome);
      setIsDungeonChestOpened(true);
      setDiamondLootAwarded(outcome.diamonds);
      setLootAwarded({ energy: 0, population: 0, power: 0, wisdom: outcome.wisdom });
      if (!dungeonChestClaimedRef.current && !isDungeonChestClaimed && onDungeonVictory) {
        dungeonChestClaimedRef.current = true;
        setIsDungeonChestClaimed(true);
        setIsSavingLoot(true);
        void onDungeonVictory(
          dungeonTarget,
          selectedHeroIds,
          outcome,
          dungeonDeployment,
        ).finally(() => {
          setIsSavingLoot(false);
        });
      }
    },
    [dungeonDeployment, dungeonTarget, isDungeonChestClaimed, onDungeonVictory, selectedHeroIds],
  );

  const handleSafeExit = useCallback(() => {
    if (
      phase === 'VICTORY' &&
      isDungeonMode &&
      dungeonTarget &&
      !dungeonChestClaimedRef.current &&
      !isDungeonChestClaimed &&
      onDungeonVictory
    ) {
      dungeonChestClaimedRef.current = true;
      setIsDungeonChestClaimed(true);
      const fallbackOutcome =
        claimedChestOutcome ?? rollDungeonTreasureChest(dungeonTarget, isDungeonAlreadyCleared);
      void onDungeonVictory(
        dungeonTarget,
        selectedHeroIds,
        fallbackOutcome,
        dungeonDeployment,
      );
    }
    onExit();
  }, [
    claimedChestOutcome,
    dungeonDeployment,
    dungeonTarget,
    isDungeonAlreadyCleared,
    isDungeonChestClaimed,
    isDungeonMode,
    onDungeonVictory,
    onExit,
    phase,
    selectedHeroIds,
  ]);

  const triggerDefeat = useCallback(() => {
    if (battleResolvedRef.current) return;
    battleResolvedRef.current = true;
    clearAllTimers();
    resetVisualEffects();
    playerHpRef.current = 0;
    setPlayerHp(0);
    setPhase('DEFEAT');
    pushBattleLog('💀 تیم شما در میدان نبرد شکست خورد', 'enemy');

    const xpEarned = Math.round(HERO_BATTLE_XP_GAIN * HERO_XP_CONFIG.defeatXpMultiplier);
    if (onBattleXp) {
      onBattleXp(selectedHeroIds, xpEarned);
    }

    scheduleTimer(() => {
      onExit();
    }, 2400);
  }, [
    clearAllTimers,
    onBattleXp,
    onExit,
    pushBattleLog,
    resetVisualEffects,
    scheduleTimer,
    selectedHeroIds,
  ]);

  const activeBattleEnergyMode: BattleEnergyMode = dungeonTarget
    ? 'dungeon'
    : hellLayerTarget
      ? 'hell_layer'
      : conquestTarget
        ? 'conquest'
        : nativeCityTarget
          ? 'native_city'
          : battleMode;

  const handleStartBattle = () => {
    if (selectedSquad.length === 0) return;
    if (battleMode === 'pvp_lords' && !hasSpaceship) {
      setStatusNotice('🔒 نیاز به ساخت سفینه کهکشانی');
      return;
    }
    const energyCheck = canStartBattleWithEnergy(battleEnergy, activeBattleEnergyMode);
    if (!energyCheck.allowed) {
      setStatusNotice(
        `⚡ انرژی نبرد کافی نیست (نیاز به ${energyCheck.cost.toLocaleString('fa-IR')} انرژی)`,
      );
      return;
    }

    clearAllTimers();
    battleResolvedRef.current = false;
    setStatusNotice(null);

    const updatedNow = Date.now();
    const nextEnergy = consumeBattleEnergy(battleEnergy, activeBattleEnergyMode);
    const nextUpdatedAt =
      battleEnergy >= BATTLE_ENERGY_CONFIG.maxEnergy ? updatedNow : battleEnergyUpdatedAt;
    const nextSave: GameSave = {
      ...gameSave,
      battleEnergy: nextEnergy,
      battleEnergyUpdatedAt: nextUpdatedAt,
    };
    if (onGameSaveChange) {
      onGameSaveChange(nextSave);
    }
    void saveGameState(nextSave).catch(() => {
      // Keep local update if offline
    });

    const startOpponent = dungeonTarget
      ? buildDungeonFloorOpponent(dungeonTarget, initialDungeonFloor, playerSkin, heroes)
      : opponent;
    if (dungeonTarget) {
      setDungeonFloor(initialDungeonFloor);
      setIsDungeonChestOpened(false);
      setIsDungeonChestClaimed(false);
      setIsTransitioningFloor(false);
      setOpponent(startOpponent);
    }

    const initialPlayerHp = computedInitialPlayerHp;
    setPlayerMaxHp(initialPlayerHp);
    playerHpRef.current = initialPlayerHp;
    setPlayerHp(initialPlayerHp);
    setOpponentHp(startOpponent.maxHp);
    opponentHpRef.current = startOpponent.maxHp;
    lastCounterTimeRef.current = Date.now();
    setTurn(1);
    setActiveSquadIndex(0);
    setLootAwarded(null);
    setDiamondLootAwarded(0);
    resetVisualEffects();
    setFloatingDamages([]);
    setLiveArmyCounts(null);
    setHeroHpMap(() => {
      const resetMap: Record<string, { hp: number; maxHp: number }> = {};
      for (const h of heroes) {
        const m = Math.max(
          45,
          Math.round(getHeroEffectiveCombatStats(h).maxHp * dungeonHeroHpMultiplier),
        );
        resetMap[h.id] = { hp: m, maxHp: m };
      }
      heroHpMapRef.current = resetMap;
      return resetMap;
    });
    if (selectedSquad.length > 0 && !selectedSquad.some((h) => h.id === controlledHeroId)) {
      setControlledHeroId(selectedSquad[0].id);
    }
    setBattleResetKey((k) => k + 1);
    const freshTactics = createInitialBattleTacticalState();
    tacticalStateRef.current = freshTactics;
    setTacticalState(freshTactics);
    setBattleLogs([]);
    setPhase('PLAYER_TURN');
    pushBattleLog(`⚔️ نبرد با ${startOpponent.name} آغاز شد!`, 'info');
    if (battleDaoEvaluation.strongestActiveLaw) {
      const lawLabel =
        battleDaoEvaluation.activeDaoBannerText ??
        battleDaoEvaluation.strongestActiveLaw.law.name;
      const race2xText =
        battleDaoEvaluation.hasAny2xBoost && battleDaoEvaluation.boostedRaceLabels.length > 0
          ? ` · ضریب ۲× قدرت برای ${battleDaoEvaluation.boostedRaceLabels.slice(0, 2).join('، ')}`
          : battleDaoEvaluation.hasAny2xBoost
            ? ' · ضریب ۲× قدرت نژادی'
            : '';
      const combatText =
        battleDaoSummary.combatAndElementalBonusPercent > 0
          ? ` (+${battleDaoSummary.combatAndElementalBonusPercent.toLocaleString('fa-IR')}٪ قدرت رزمی)`
          : '';
      pushBattleLog(`☯️ قانون فعال: ${lawLabel}${race2xText}${combatText}`, 'skill');
    }
  };

  const triggerOpponentCounterTurn = useCallback(
    (shieldProtected: boolean) => {
      if (battleResolvedRef.current || opponentHpRef.current <= 0) return;
      setPhase('OPPONENT_TURN');
      setActiveSquadIndex((prev) => (prev + 1) % Math.max(1, selectedSquad.length));

      const squadPowerSum = selectedSquad.reduce(
        (sum, h) => sum + Math.max(15, getHeroEffectiveCombatStats(h).effectivePower),
        0,
      );
      const estEnemyRecPower = Math.max(
        45,
        Math.round(opponent.maxHp * 0.32 + opponent.attackPower * 6.2),
      );
      const deficitMult = computePowerDeficitMultiplier(squadPowerSum, estEnemyRecPower);
      const rawCounter = Math.max(
        10,
        Math.round(opponent.attackPower * deficitMult * (0.9 + Math.random() * 0.3)),
      );
      const tState = tacticalStateRef.current;
      const defendActive = shieldProtected || tState.defendActive;
      const counterDamage = defendActive
        ? applyDefendMitigation(rawCounter, true, tState.defendDamageReduction)
        : rawCounter;

      requestCounterRef.current += 1;
      const reqId = requestCounterRef.current;
      pendingCounterRef.current = {
        requestId: reqId,
        shieldProtected: defendActive,
        counterDamage,
      };
      setEnemyLungeRequest({ id: reqId, blockedByShield: defendActive });
    },
    [opponent.attackPower, opponent.maxHp, selectedSquad],
  );

  const applyDamageToLivingHero = useCallback(
    (preferredHeroId: string | undefined, rawDamage: number) => {
      const currentMap = heroHpMapRef.current;
      const livingIds = selectedSquad
        .filter((h) => (currentMap[h.id]?.hp ?? 0) > 0)
        .map((h) => h.id);

      if (livingIds.length === 0) {
        playerHpRef.current = 0;
        setPlayerHp(0);
        return { appliedDamage: 0, targetFell: false, targetId: undefined as string | undefined };
      }

      const targetId =
        preferredHeroId && livingIds.includes(preferredHeroId) ? preferredHeroId : livingIds[0];
      const nextMap = { ...currentMap };
      const targetEntry = nextMap[targetId];
      if (!targetEntry) {
        return { appliedDamage: 0, targetFell: false, targetId: undefined as string | undefined };
      }

      const targetHero = selectedSquad.find((h) => h.id === targetId);
      const defenseMultiplier = targetHero
        ? getHeroEffectiveCombatStats(targetHero).bonuses.defenseMultiplier
        : 1;
      const mitigatedDamage =
        rawDamage > 0 ? Math.max(1, Math.round(rawDamage / Math.max(1, defenseMultiplier))) : 0;

      const nextHeroHp = Math.max(0, targetEntry.hp - mitigatedDamage);
      const targetFell = targetEntry.hp > 0 && nextHeroHp <= 0;
      nextMap[targetId] = { ...targetEntry, hp: nextHeroHp };

      let totalLivingHp = 0;
      for (const h of selectedSquad) {
        totalLivingHp += Math.max(0, nextMap[h.id]?.hp ?? 0);
      }

      heroHpMapRef.current = nextMap;
      setHeroHpMap(nextMap);
      playerHpRef.current = totalLivingHp;
      setPlayerHp(totalLivingHp);

      if (targetFell && controlledHeroId === targetId) {
        const nextLivingId = livingIds.find((id) => id !== targetId);
        if (nextLivingId) {
          setControlledHeroId(nextLivingId);
        }
      }

      return { appliedDamage: mitigatedDamage, targetFell, targetId };
    },
    [controlledHeroId, selectedSquad],
  );

  const handleEnemyLungeImpact = useCallback(
    (requestId: number) => {
      const pending = pendingCounterRef.current;
      if (!pending || pending.requestId !== requestId) return;

      if (pending.shieldProtected) {
        playBattleHitSfx(undefined, true, true);
        const reducedRes = applyDamageToLivingHero(controlledHeroId, pending.counterDamage);
        const consumed = consumeDefendStance(tacticalStateRef.current);
        tacticalStateRef.current = consumed;
        setTacticalState(consumed);
        pushBattleLog(
          reducedRes.appliedDamage > 0
            ? `🛡️ سپر دفاعی ۶۵٪ آسیب ${opponent.name} را مهار کرد (-${reducedRes.appliedDamage.toLocaleString('fa-IR')})`
            : `🛡️ حمله ${opponent.name} با سپر دفع شد`,
          'defense',
        );
        const shieldId = `shield_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        setFloatingDamages((prev) => [
          ...prev,
          {
            id: shieldId,
            text:
              reducedRes.appliedDamage > 0
                ? `🛡️ -${reducedRes.appliedDamage} (مهار ۶۵٪)`
                : '🛡️ دفع شد!',
            target: 'hero',
            heroId: reducedRes.targetId ?? controlledHeroId,
            isHeal: reducedRes.appliedDamage === 0,
            offsetX: 0,
          },
        ]);
        scheduleTimer(() => {
          setFloatingDamages((prev) => prev.filter((item) => item.id !== shieldId));
        }, 950);
        return;
      }

      playBattleHitSfx(undefined, true, false);
      const { appliedDamage, targetId } = applyDamageToLivingHero(
        controlledHeroId,
        pending.counterDamage,
      );

      if (appliedDamage > 0) {
        triggerHudHitShake();
        if (appliedDamage >= 24) {
          triggerHeavyCameraShake(0.065, 0.2);
        }
        const hitHeroName =
          selectedSquad.find((h) => h.id === targetId)?.name ?? 'قهرمان شما';
        pushBattleLog(
          `💥 ${opponent.name} به ${hitHeroName} ضربه زد (-${appliedDamage.toLocaleString('fa-IR')})`,
          'enemy',
        );
        const dmgId = `hdmg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        setFloatingDamages((prev) => [
          ...prev,
          {
            id: dmgId,
            text: `-${appliedDamage}`,
            target: 'hero',
            heroId: targetId,
            offsetX: Math.round((Math.random() - 0.5) * 20),
          },
        ]);
        scheduleTimer(() => {
          setFloatingDamages((prev) => prev.filter((item) => item.id !== dmgId));
        }, 950);
      }
    },
    [
      applyDamageToLivingHero,
      controlledHeroId,
      opponent.name,
      pushBattleLog,
      scheduleTimer,
      selectedSquad,
      triggerHeavyCameraShake,
      triggerHudHitShake,
    ],
  );

  const handleEnemyLungeComplete = useCallback((requestId: number) => {
    const pending = pendingCounterRef.current;
    if (!pending || pending.requestId !== requestId) return;
    pendingCounterRef.current = null;
    setEnemyLungeRequest(null);
    setIsGuardianShieldVisible(false);

    if (battleResolvedRef.current) return;

    setTurn((t) => t + 1);
    setPhase('PLAYER_TURN');
  }, []);

  const executeHeroStrike = useCallback(
    (hero: Hero, slotIndex = 0, isSpecialSkill = false) => {
      if (phase !== 'PLAYER_TURN' || isStriking) return;

      const rawClassKey = resolveHeroClassKey(hero.heroClass);
      const heroClassKey: BattleHeroClassKey =
        rawClassKey === 'warrior' ||
        rawClassKey === 'mage' ||
        rawClassKey === 'researcher' ||
        rawClassKey === 'guardian'
          ? rawClassKey
          : 'researcher';

      const heroRaceDaoMultiplier = battleDaoEvaluation.heroMultipliers[hero.id] ?? 1;
      const canonicalHero = selectedSquad.find((h) => h.id === hero.id) ?? hero;
      const heroCombatStats = getHeroEffectiveCombatStats(canonicalHero);
      const livingMaxHp = selectedSquad.reduce(
        (sum, h) => sum + (heroHpMapRef.current[h.id]?.maxHp ?? 0),
        0,
      );
      const extDamageMult =
        dungeonHeroDamageMultiplier *
        battleDaoSummary.combatDamageMultiplier *
        heroRaceDaoMultiplier;
      const critApplied = Math.random() < heroCombatStats.critChance;

      const resolution = resolveBattleAction({
        action: isSpecialSkill ? 'skill' : 'attack',
        state: tacticalStateRef.current,
        heroName: hero.name,
        heroAttackPower: heroCombatStats.attackPower,
        heroDefensePower: heroCombatStats.defensePower,
        heroClassKey,
        livingTeamMaxHp: Math.max(80, livingMaxHp || computedInitialPlayerHp),
        damageMultiplier: extDamageMult,
        critApplied,
        randomRoll: Math.random(),
      });

      if (!resolution.allowed) {
        const msg = resolution.blockedReasonFa ?? 'مهارت فعلاً آماده نیست.';
        setStatusNotice(msg);
        pushBattleLog(`⏳ ${msg}`, 'info');
        return;
      }

      tacticalStateRef.current = resolution.nextState;
      setTacticalState(resolution.nextState);
      setStatusNotice(null);

      requestCounterRef.current += 1;
      const reqId = requestCounterRef.current;

      setIsStriking(true);
      setIsGuardianShieldVisible(heroClassKey === 'guardian' || resolution.nextState.defendActive);

      if (isSpecialSkill) {
        triggerHeavyCameraShake(0.085, 0.22);
      }

      const nextOpponentHp = Math.max(0, opponentHpRef.current - resolution.damageDealt);
      pendingStrikeRef.current = {
        requestId: reqId,
        heroName: hero.name,
        heroClassKey,
        damage: resolution.damageDealt,
        nextOpponentHp,
        isGuardian: heroClassKey === 'guardian',
        isSpecialSkill,
        shieldHeal: resolution.healAmount,
      };

      setStrikeRequest({
        id: reqId,
        heroId: hero.id,
        heroClassKey,
        slotIndex,
        isSpecialSkill,
      });
    },
    [
      battleDaoEvaluation.heroMultipliers,
      battleDaoSummary.combatDamageMultiplier,
      computedInitialPlayerHp,
      dungeonHeroDamageMultiplier,
      isStriking,
      phase,
      pushBattleLog,
      selectedSquad,
      triggerHeavyCameraShake,
    ],
  );

  const handleStrikeImpact = useCallback(
    (requestId: number) => {
      const pending = pendingStrikeRef.current;
      if (!pending || pending.requestId !== requestId) return;

      if (pending.isGuardian) {
        if (pending.shieldHeal > 0) {
          playBattleHitSfx('guardian', false, false);
          pushBattleLog(
            `🛡️ قهرمان ${pending.heroName} سپر دفاعی فعال کرد (+${pending.shieldHeal.toLocaleString('fa-IR')})`,
            'defense',
          );
          const currentMap = heroHpMapRef.current;
          const livingHeroes = selectedSquad.filter((h) => (currentMap[h.id]?.hp ?? 0) > 0);
          if (livingHeroes.length > 0) {
            const perHeroHeal = Math.max(3, Math.round(pending.shieldHeal / livingHeroes.length));
            const nextMap = { ...currentMap };
            let totalLivingHp = 0;
            for (const h of selectedSquad) {
              const entry = nextMap[h.id];
              if (entry && entry.hp > 0) {
                const healed = Math.min(entry.maxHp, entry.hp + perHeroHeal);
                nextMap[h.id] = { ...entry, hp: healed };
                totalLivingHp += healed;
              }
            }
            heroHpMapRef.current = nextMap;
            setHeroHpMap(nextMap);
            playerHpRef.current = totalLivingHp;
            setPlayerHp(totalLivingHp);
          }
          const healId = `heal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          setFloatingDamages((prev) => [
            ...prev,
            { id: healId, text: `🛡️ +${pending.shieldHeal}`, target: 'hero', isHeal: true, offsetX: 0 },
          ]);
          scheduleTimer(() => {
            setFloatingDamages((prev) => prev.filter((item) => item.id !== healId));
          }, 1020);
        }
        if (pending.damage <= 0) {
          return;
        }
      }

      playBattleHitSfx(pending.heroClassKey, false, false);
      triggerHudHitShake();

      const isHeavyAttack =
        pending.isSpecialSkill || pending.heroClassKey === 'warrior' || pending.damage >= 55;
      if (isHeavyAttack) {
        triggerHeavyCameraShake(pending.isSpecialSkill ? 0.09 : 0.07, 0.2);
      }

      const nextOppHp = Math.max(0, opponentHpRef.current - pending.damage);
      opponentHpRef.current = nextOppHp;
      setOpponentHp(nextOppHp);
      pending.nextOpponentHp = nextOppHp;
      setIsOpponentShaking(true);

      pushBattleLog(
        pending.isSpecialSkill
          ? `✨ مهارت ویژه ${pending.heroName} به دشمن اصابت کرد (-${pending.damage.toLocaleString('fa-IR')})`
          : `⚔️ قهرمان ${pending.heroName} به دشمن حمله کرد (-${pending.damage.toLocaleString('fa-IR')})`,
        pending.isSpecialSkill ? 'skill' : 'attack',
      );

      const burstColor =
        pending.isSpecialSkill || pending.heroClassKey === 'warrior'
          ? '#fbbf24'
          : pending.heroClassKey === 'mage'
            ? '#a855f7'
            : '#4ade80';
      setHitBurst({
        id: requestId,
        color: burstColor,
        isCritical: pending.isSpecialSkill || pending.heroClassKey === 'warrior',
      });

      const damageId = `dmg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setFloatingDamages((prev) => [
        ...prev,
        {
          id: damageId,
          text:
            pending.isSpecialSkill || pending.heroClassKey === 'warrior'
              ? `⚡ -${pending.damage} · AOE`
              : `-${pending.damage} · AOE`,
          target: 'enemy',
          isCritical: pending.isSpecialSkill || pending.heroClassKey === 'warrior',
          offsetX: Math.round((Math.random() - 0.5) * 28),
        },
      ]);

      scheduleTimer(() => {
        setIsOpponentShaking(false);
      }, 380);

      scheduleTimer(() => {
        setFloatingDamages((prev) => prev.filter((item) => item.id !== damageId));
      }, 1050);
    },
    [
      pushBattleLog,
      scheduleTimer,
      selectedSquad,
      triggerHeavyCameraShake,
      triggerHudHitShake,
    ],
  );

  const handleStrikeComplete = useCallback(
    (requestId: number) => {
      const pending = pendingStrikeRef.current;
      if (!pending || pending.requestId !== requestId) return;
      pendingStrikeRef.current = null;
      setStrikeRequest(null);
      setIsStriking(false);

      if (battleResolvedRef.current) return;

      if (pending.isGuardian) {
        if (opponentHpRef.current > 0) {
          triggerOpponentCounterTurn(true);
        }
        return;
      }

      if (opponentHpRef.current > 0) {
        triggerOpponentCounterTurn(false);
      }
    },
    [triggerOpponentCounterTurn],
  );

  const handleSelectControlledHero = useCallback(
    (heroId: string) => {
      if (phase !== 'PREPARING' && (heroHpMapRef.current[heroId]?.hp ?? 0) <= 0) {
        return;
      }
      if (phase === 'PREPARING') {
        if (isSoloHeroDungeon) {
          setSelectedHeroIds([heroId]);
        } else if (!selectedHeroIds.includes(heroId)) {
          setSelectedHeroIds((prev) => {
            if (prev.includes(heroId)) return prev;
            if (prev.length >= MAX_SQUAD_HEROES) {
              return [...prev.slice(1), heroId];
            }
            return [...prev, heroId];
          });
        }
      }
      setControlledHeroId(heroId);
      setStatusNotice(null);
      const picked = heroes.find((h) => h.id === heroId);
      if (picked) {
        pushBattleLog(`🎯 قهرمان ${picked.name} برای حمله انتخاب شد`, 'info');
      }
    },
    [heroes, isSoloHeroDungeon, phase, pushBattleLog, selectedHeroIds],
  );

  const handleGroundClickMove = useCallback(
    (x: number, z: number) => {
      if (phase === 'VICTORY' || phase === 'DEFEAT') return;
      const targetHero = activeControlledHero;
      if (!targetHero) return;

      manualCommandCounterRef.current += 1;
      setHeroMoveCommand({
        id: manualCommandCounterRef.current,
        heroId: targetHero.id,
        x,
        z,
      });
      setStatusNotice(null);
    },
    [activeControlledHero, phase],
  );

  const handleEnemyClickAttack = useCallback(
    (
      targetType: 'boss' | 'soldier',
      soldierIndex: number | undefined,
      x: number,
      z: number,
    ) => {
      if (phase === 'VICTORY' || phase === 'DEFEAT') return;
      if (phase === 'PREPARING') {
        setStatusNotice('⚔️ ابتدا دکمه «شروع حمله» را بزنید تا نبرد آغاز شود');
        return;
      }
      const targetHero = activeControlledHero;
      if (!targetHero) return;

      manualCommandCounterRef.current += 1;
      setHeroAttackCommand({
        id: manualCommandCounterRef.current,
        heroId: targetHero.id,
        targetType,
        soldierIndex,
        x,
        z,
      });
      setStatusNotice(null);
    },
    [activeControlledHero, phase],
  );

  const handleControlledHeroAttackHit = useCallback(
    (hero: Hero, targetType: 'boss' | 'soldier', damage: number) => {
      if (battleResolvedRef.current) return;
      if (phase !== 'PLAYER_TURN' && phase !== 'OPPONENT_TURN') return;

      const rawClass = resolveHeroClassKey(hero.heroClass);
      const classKey: BattleHeroClassKey =
        rawClass === 'warrior' ||
        rawClass === 'mage' ||
        rawClass === 'researcher' ||
        rawClass === 'guardian'
          ? rawClass
          : 'researcher';

      playBattleHitSfx(classKey, false, false);

      const bossDamage =
        targetType === 'boss' ? damage : Math.max(4, Math.round(damage * 0.35));
      const nextOppHp = Math.max(0, opponentHpRef.current - bossDamage);
      opponentHpRef.current = nextOppHp;
      setOpponentHp(nextOppHp);

      if (targetType === 'boss') {
        triggerHudHitShake();
        if (classKey === 'warrior' || bossDamage >= 50) {
          triggerHeavyCameraShake(0.068, 0.2);
        }
        pushBattleLog(
          `⚔️ قهرمان ${hero.name} به دشمن حمله کرد (-${bossDamage.toLocaleString('fa-IR')})`,
          'attack',
        );
        setIsOpponentShaking(true);
        requestCounterRef.current += 1;
        const burstId = requestCounterRef.current;
        const burstColor =
          classKey === 'warrior'
            ? '#fbbf24'
            : classKey === 'mage'
              ? '#a855f7'
              : '#34d399';
        setHitBurst({
          id: burstId,
          color: burstColor,
          isCritical: classKey === 'warrior',
        });
        scheduleTimer(() => {
          setIsOpponentShaking(false);
        }, 320);
      }

      const damageId = `mdmg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setFloatingDamages((prev) => [
        ...prev,
        {
          id: damageId,
          text:
            targetType === 'boss'
              ? classKey === 'warrior'
                ? `⚡ -${bossDamage}`
                : `-${bossDamage}`
              : `-${bossDamage} · AOE`,
          target: 'enemy',
          isCritical: classKey === 'warrior' && targetType === 'boss',
          offsetX: Math.round((Math.random() - 0.5) * 28),
        },
      ]);
      scheduleTimer(() => {
        setFloatingDamages((prev) => prev.filter((item) => item.id !== damageId));
      }, 950);

      if (nextOppHp > 0) {
        const now = Date.now();
        if (
          !pendingCounterRef.current &&
          !isStriking &&
          now - lastCounterTimeRef.current >= 2800
        ) {
          lastCounterTimeRef.current = now;
          triggerOpponentCounterTurn(false);
        }
      }
    },
    [
      isStriking,
      phase,
      pushBattleLog,
      scheduleTimer,
      triggerHeavyCameraShake,
      triggerHudHitShake,
      triggerOpponentCounterTurn,
    ],
  );

  const handleSoldiersStrikeBoss = useCallback(
    (damage: number) => {
      if (battleResolvedRef.current || opponentHpRef.current <= 0) return;
      if (phase !== 'PLAYER_TURN' && phase !== 'OPPONENT_TURN') return;

      const nextOppHp = Math.max(0, opponentHpRef.current - damage);
      opponentHpRef.current = nextOppHp;
      setOpponentHp(nextOppHp);

      const now = Date.now();
      if (now - lastSoldierBossShakeRef.current >= 420) {
        lastSoldierBossShakeRef.current = now;
        setIsOpponentShaking(true);
        scheduleTimer(() => {
          setIsOpponentShaking(false);
        }, 260);
      }

      if (now - lastSoldierDmgPopRef.current >= 500) {
        lastSoldierDmgPopRef.current = now;
        const dmgId = `sdmg_${now}_${Math.random().toString(36).slice(2, 5)}`;
        setFloatingDamages((prev) => [
          ...prev,
          {
            id: dmgId,
            text: `-${damage}`,
            target: 'enemy',
            offsetX: Math.round((Math.random() - 0.5) * 24),
          },
        ]);
        scheduleTimer(() => {
          setFloatingDamages((prev) => prev.filter((item) => item.id !== dmgId));
        }, 850);
      }
    },
    [phase, scheduleTimer],
  );

  const handleEnemySoldiersStrikeHero = useCallback(
    (heroId: string, damage: number) => {
      if (battleResolvedRef.current) return;
      if (phase !== 'PLAYER_TURN' && phase !== 'OPPONENT_TURN') return;

      const { appliedDamage, targetId } = applyDamageToLivingHero(heroId, damage);
      const resolvedId = targetId ?? heroId;
      const now = Date.now();
      const lastPop = lastEnemyHeroDmgPopRef.current[resolvedId] ?? 0;
      if (appliedDamage > 0 && now - lastPop >= 420) {
        lastEnemyHeroDmgPopRef.current[resolvedId] = now;
        const dmgId = `ehdmg_${now}_${Math.random().toString(36).slice(2, 5)}`;
        setFloatingDamages((prev) => [
          ...prev,
          {
            id: dmgId,
            text: `-${appliedDamage}`,
            target: 'hero',
            heroId: resolvedId,
            offsetX: Math.round((Math.random() - 0.5) * 20),
          },
        ]);
        scheduleTimer(() => {
          setFloatingDamages((prev) => prev.filter((item) => item.id !== dmgId));
        }, 850);
      }
    },
    [applyDamageToLivingHero, phase, scheduleTimer],
  );

  const activeAttacker = useMemo(() => {
    if (livingSquad.length === 0) return undefined;
    return livingSquad[activeSquadIndex % livingSquad.length] ?? activeControlledHero;
  }, [activeControlledHero, activeSquadIndex, livingSquad]);

  const totalNativeSoldiers = useMemo(
    () =>
      Object.values(activeNativeRaceSoldiers).reduce(
        (sum, count) => sum + Math.max(0, count || 0),
        0,
      ),
    [activeNativeRaceSoldiers],
  );

  const playerArmyCount = useMemo(() => {
    if (isDungeonMode && dungeonDeployment) {
      if (dungeonDeployment.mode === 'solo_hero') {
        return 0;
      }
      const baseArmy = Math.max(
        1,
        Math.floor(planet.resources.population / 10) +
          activeVillageSoldiers +
          totalNativeSoldiers,
      );
      if (dungeonDeployment.mode === 'hero_army') {
        return Math.min(
          MAX_ARMY_SOLDIERS,
          baseArmy + Math.round(dungeonDeployment.armySoldiersSent * 0.35),
        );
      }
      if (dungeonDeployment.mode === 'mercenaries') {
        return Math.min(
          MAX_ARMY_SOLDIERS,
          baseArmy + Math.max(12, dungeonDeployment.mercenaryCount),
        );
      }
    }
    return Math.min(
      MAX_ARMY_SOLDIERS,
      Math.max(
        1,
        Math.floor(planet.resources.population / 10) +
          activeVillageSoldiers +
          totalNativeSoldiers,
      ),
    );
  }, [
    activeVillageSoldiers,
    dungeonDeployment,
    isDungeonMode,
    planet.resources.population,
    totalNativeSoldiers,
  ]);
  const enemyArmyCount = opponent.armySize;
  const displayedPlayerArmy =
    phase === 'PREPARING' ? playerArmyCount : (liveArmyCounts?.player ?? playerArmyCount);
  const displayedEnemyArmy =
    phase === 'PREPARING' ? enemyArmyCount : (liveArmyCounts?.enemy ?? enemyArmyCount);
  const isBattleActive = phase === 'PLAYER_TURN' || phase === 'OPPONENT_TURN';
  const battleOutcome =
    phase === 'VICTORY' ? 'VICTORY' : phase === 'DEFEAT' ? 'DEFEAT' : null;

  const victoryRewardSummary = useMemo(() => {
    if (phase !== 'VICTORY') return null;
    if (isConquestMode && conquestTarget) {
      return {
        gold: conquestTarget.rewards.gold,
        diamonds: conquestTarget.rewards.diamonds,
      };
    }
    if (isNativeCityMode && nativeCityTarget) {
      const cityIncome = getNativeCityIncome(nativeCityTarget, 'conquered');
      return {
        gold: cityIncome.goldPerYear * 3,
        diamonds: Math.max(6, nativeCityTarget.unlockLevel * 3),
      };
    }
    if (isDungeonMode && dungeonTarget) {
      return {
        gold: claimedChestOutcome?.gold ?? dungeonTarget.rewards.gold,
        diamonds: claimedChestOutcome?.diamonds ?? dungeonTarget.rewards.diamonds,
      };
    }
    return {
      gold: BATTLE_WIN_GOLD_REWARD_BASE,
      diamonds: diamondLootAwarded,
    };
  }, [claimedChestOutcome, conquestTarget, diamondLootAwarded, dungeonTarget, isConquestMode, isDungeonMode, isNativeCityMode, nativeCityTarget, phase]);

  const battleStatusLabel =
    phase === 'PREPARING'
      ? 'آماده‌باش'
      : isTransitioningFloor
        ? `ورود به طبقه ${(dungeonFloor + 1).toLocaleString('fa-IR')}`
        : isBattleActive
          ? isDungeonMode && dungeonTarget
            ? `طبقه ${dungeonFloor.toLocaleString('fa-IR')} از ${dungeonTarget.floors.toLocaleString('fa-IR')}`
            : 'در حال نبرد'
          : phase === 'VICTORY'
            ? 'پیروزی!'
            : 'شکست!';
  const handleArmyCountsChange = useCallback((alivePlayer: number, aliveEnemy: number) => {
    setLiveArmyCounts({ player: alivePlayer, enemy: aliveEnemy });
  }, []);

  // حمله خودکار دوره‌ای باس حریف هنگام نبرد فعال (در صورت زنده بودن باس)
  useEffect(() => {
    if (!isBattleActive || isTransitioningFloor || opponentHp <= 0) return;
    const timer = window.setInterval(() => {
      if (
        battleResolvedRef.current ||
        opponentHpRef.current <= 0 ||
        isStriking ||
        pendingCounterRef.current
      ) {
        return;
      }
      const now = Date.now();
      if (now - lastCounterTimeRef.current >= 2400) {
        lastCounterTimeRef.current = now;
        triggerOpponentCounterTurn(false);
      }
    }, 650);
    return () => window.clearInterval(timer);
  }, [isBattleActive, isStriking, isTransitioningFloor, opponentHp, triggerOpponentCounterTurn]);

  // شرط قطعی و بدون قفل پایان نبرد: به محض رسیدن سلامت دشمن یا تیم بازیکن به صفر،
  // نبرد فوراً (و فقط یک بار با گارد battleResolvedRef) به پیروزی یا شکست ختم می‌شود.
  // در حالت دانجن، پس از شکست باس هر طبقه به صورت خودکار به طبقه بعدی می‌رویم تا طبقه نهایی.
  useEffect(() => {
    const outcome = evaluateBattleOutcome({
      phase,
      enemyHp: opponentHp,
      playerHp,
      livingHeroesCount,
      isTransitioningFloor,
      isAlreadyResolved: battleResolvedRef.current,
    });
    if (!outcome) return;

    if (outcome === 'DEFEAT') {
      triggerDefeat();
      return;
    }

    if (isDungeonMode && dungeonTarget && dungeonFloor < dungeonTarget.floors) {
      const nextFloor = dungeonFloor + 1;
      setIsTransitioningFloor(true);
      resetVisualEffects();
      playLevelUpSfx();
      setStatusNotice(
        `✨ طبقه ${dungeonFloor.toLocaleString('fa-IR')} پاکسازی شد! ورود به طبقه ${nextFloor.toLocaleString('fa-IR')} از ${dungeonTarget.floors.toLocaleString('fa-IR')}...`,
      );
      scheduleTimer(() => {
        const nextOpp = buildDungeonFloorOpponent(dungeonTarget, nextFloor, playerSkin, heroes);
        // التیام ۲۵٪ سلامت قهرمانان زنده پیش از ورود به طبقه بعدی
        const curMap = heroHpMapRef.current;
        const nextMap = { ...curMap };
        let totalLivingHp = 0;
        for (const h of selectedSquad) {
          const entry = nextMap[h.id];
          if (entry && entry.hp > 0) {
            const healed = Math.min(entry.maxHp, entry.hp + Math.round(entry.maxHp * 0.25));
            nextMap[h.id] = { ...entry, hp: healed };
            totalLivingHp += healed;
          }
        }
        heroHpMapRef.current = nextMap;
        setHeroHpMap(nextMap);
        playerHpRef.current = totalLivingHp;
        setPlayerHp(totalLivingHp);

        setDungeonFloor(nextFloor);
        setOpponent(nextOpp);
        setOpponentHp(nextOpp.maxHp);
        opponentHpRef.current = nextOpp.maxHp;
        setLiveArmyCounts(null);
        setBattleResetKey((k) => k + 1);
        setPhase('PLAYER_TURN');
        setIsTransitioningFloor(false);
        setStatusNotice(
          nextFloor >= dungeonTarget.floors
            ? `💀 باس نهایی دانجن (${dungeonTarget.bossName}) ظاهر شد!`
            : `⚔️ نبرد در طبقه ${nextFloor.toLocaleString('fa-IR')} آغاز شد!`,
        );
      }, 900);
      return;
    }

    triggerVictory();
  }, [
    dungeonFloor,
    dungeonTarget,
    isDungeonMode,
    isTransitioningFloor,
    livingHeroesCount,
    opponentHp,
    phase,
    playerHp,
    playerSkin,
    resetVisualEffects,
    scheduleTimer,
    selectedSquad,
    triggerDefeat,
    triggerVictory,
  ]);

  const opponentHpPercent = Math.round((opponentHp / Math.max(1, opponent.maxHp)) * 100);
  const playerHpPercent = Math.round(
    (displayedPlayerHp / Math.max(1, displayedPlayerMaxHp)) * 100,
  );

  return (
    <div
      dir="rtl"
      className="fixed inset-0 w-full h-[100dvh] z-0 overflow-hidden bg-[#070b16] text-slate-100"
    >
      <div className="fixed inset-0 w-full h-[100dvh] z-0">
        <Suspense
          fallback={
            <div className="flex h-full w-full flex-col items-center justify-center bg-[#070b16] text-slate-200">
              <div className="h-9 w-9 animate-spin rounded-full border-2 border-amber-400/30 border-t-amber-400" />
              <p className="mt-3 text-sm font-bold text-slate-300">
                در حال آماده‌سازی میدان نبرد سه‌بعدی...
              </p>
            </div>
          }
        >
          <BattleArena3D
            squad={battleArena3DSquad}
            controlledHeroId={activeControlledHero?.id}
            deadHeroIds={deadHeroIds}
            moveCommand={heroMoveCommand}
            attackCommand={heroAttackCommand}
            playerArmyCount={playerArmyCount}
            enemyArmyCount={enemyArmyCount}
            isBattleActive={isBattleActive}
            battleOutcome={battleOutcome}
            victoryRewardSummary={victoryRewardSummary}
            battleResetKey={battleResetKey}
            activeAttackerId={phase === 'PLAYER_TURN' ? activeAttacker?.id : undefined}
            playerSkin={playerSkin}
            playerRace={resolveInheritedUnitRaceId(planet.race || gameSave.heroes[0]?.race, planet.race || playerSkin.title)}
            opponentName={opponent.name}
            opponentRace={opponent.race}
            opponentColor={opponent.seedSkin.primaryColor}
            opponentAccentColor={opponent.seedSkin.accentColor}
            isHellBattle={isHellLayerMode}
            biomeHint={isHellLayerMode ? 'hell_volcanic' : playerSkin.title}
            opponentHp={opponentHp}
            opponentMaxHp={opponent.maxHp}
            opponentAttackPower={opponent.attackPower}
            isOpponentShaking={isOpponentShaking}
            isGuardianShieldVisible={isGuardianShieldVisible}
            strikeRequest={strikeRequest}
            enemyLungeRequest={enemyLungeRequest}
            hitBurst={hitBurst}
            floatingDamages={floatingDamages}
            prefersReducedMotion={prefersReducedMotion}
            onStrikeImpact={handleStrikeImpact}
            onStrikeComplete={handleStrikeComplete}
            onEnemyLungeImpact={handleEnemyLungeImpact}
            onEnemyLungeComplete={handleEnemyLungeComplete}
            onSelectHeroStrike={executeHeroStrike}
            onSelectControlledHero={handleSelectControlledHero}
            onGroundClickMove={handleGroundClickMove}
            onEnemyClickAttack={handleEnemyClickAttack}
            onControlledHeroAttackHit={handleControlledHeroAttackHit}
            onSoldiersStrikeBoss={handleSoldiersStrikeBoss}
            onEnemySoldiersStrikeHero={handleEnemySoldiersStrikeHero}
            onArmyCountsChange={handleArmyCountsChange}
            canClickHeroToAttack={phase === 'PLAYER_TURN' && !isStriking && livingHeroesCount > 0}
            cameraShakeTrigger={cameraShakeTrigger}
            daoCombatMultiplier={effectiveDaoCombatMultiplier}
            activeCombatDaoLaw={activeCombatDaoLaw}
            activeLawIds={
              activeLawIds ??
              comprehendedLaws50Plus.map((law) => `${law.id}_${law.category}`)
            }
            evolutionStage={evolutionStage}
            population={population}
            thermalPresetId={thermalPresetId}
          />
        </Suspense>
      </div>

      {isDungeonMode && dungeonDeployment && (
        <div className="pointer-events-none fixed top-[60px] sm:top-[78px] left-1/2 -translate-x-1/2 z-20 max-w-[92vw] rounded-xl bg-slate-950/82 border border-white/15 px-3 py-0.5 sm:px-3.5 sm:py-1 text-center text-[10px] sm:text-[11px] font-bold text-slate-200 shadow-lg">
          {dungeonDeployment.mode === 'solo_hero' ? (
            <span className="text-rose-200">
              اعزام قهرمان تکی · بدون لشکر · پاداش {dungeonDeployment.xpMultiplier}× XP
            </span>
          ) : dungeonDeployment.mode === 'mercenaries' ? (
            <span className="text-amber-200">
              قهرمانان + {dungeonDeployment.mercenaryCount.toLocaleString('fa-IR')} مزدور اجیرشده · پاداش ۱٫۲۵× XP
            </span>
          ) : (
            <span className="text-cyan-200">
              قهرمانان + لشکر سربازان ({playerArmyCount.toLocaleString('fa-IR')} جنگجو)
            </span>
          )}
        </div>
      )}

      {statusNotice && (
        <div
          role="status"
          className="pointer-events-none fixed top-[88px] sm:top-[112px] left-1/2 -translate-x-1/2 z-30 max-w-[90vw] rounded-full bg-slate-950/80 border border-amber-400/50 px-3 py-1 sm:px-3.5 sm:py-1.5 text-center text-[11px] sm:text-xs font-bold text-amber-100 shadow-lg"
        >
          {statusNotice}
        </div>
      )}

      {(phase === 'VICTORY' || phase === 'DEFEAT') && (
        <div
          dir="rtl"
          role="dialog"
          aria-modal="false"
          aria-label={phase === 'VICTORY' ? 'نتیجه نبرد: پیروزی' : 'نتیجه نبرد: شکست'}
          className="pointer-events-none fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/45 px-3 pb-[200px] sm:pb-[240px]"
        >
          <div
            className={`w-full max-w-[min(92vw,360px)] px-5 py-3.5 sm:px-6 sm:py-4 rounded-2xl border-2 text-center shadow-2xl space-y-2 ${
              phase === 'VICTORY'
                ? 'bg-emerald-950/95 border-emerald-400 text-emerald-100 shadow-emerald-500/30'
                : 'bg-rose-950/95 border-rose-400 text-rose-100 shadow-rose-500/30'
            }`}
          >
            <div className="text-xl sm:text-2xl font-black">
              {phase === 'VICTORY' ? '🏆 پیروزی!' : '💀 شکست!'}
            </div>
            {phase === 'VICTORY' && victoryRewardSummary && (
              <div className="flex items-center justify-center gap-3 text-xs sm:text-sm font-extrabold tabular-nums">
                {victoryRewardSummary.gold > 0 && (
                  <span className="text-yellow-300">
                    +{victoryRewardSummary.gold.toLocaleString('fa-IR')} 🪙 طلا
                  </span>
                )}
                {victoryRewardSummary.diamonds > 0 && (
                  <span className="text-cyan-300">
                    +{victoryRewardSummary.diamonds.toLocaleString('fa-IR')} 💎 الماس
                  </span>
                )}
              </div>
            )}
          </div>

          {phase === 'VICTORY' && isDungeonMode && dungeonTarget && !isDungeonChestOpened ? (
            <button
              type="button"
              onClick={handleOpenDungeonChest}
              className="pointer-events-auto min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-black text-xs sm:text-sm shadow-2xl border border-amber-200/70 cursor-pointer transition-transform active:scale-95"
            >
              <span>🧰</span>
              <span>باز کردن صندوقچه گنج</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSafeExit}
              className={`pointer-events-auto min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full font-black text-xs sm:text-sm shadow-2xl border cursor-pointer transition-transform active:scale-95 ${
                phase === 'VICTORY'
                  ? 'bg-emerald-400 hover:bg-emerald-300 border-emerald-200/80 text-slate-950'
                  : 'bg-rose-500 hover:bg-rose-400 border-rose-200/80 text-white'
              }`}
            >
              <span>{isConquestMode ? '🌌 نقشه کهکشان' : 'بازگشت به نقشه سیاره'}</span>
            </button>
          )}
        </div>
      )}

      <div className="[&>div]:max-sm:p-2 [&>div]:max-sm:pb-2.5 [&>div>div:nth-child(1)]:max-sm:gap-1 [&>div>div:nth-child(1)>div:first-child>div:first-child]:max-sm:px-2 [&>div>div:nth-child(1)>div:first-child>div:first-child]:max-sm:py-1.5 [&>div>div:nth-child(1)>div:first-child>button]:max-sm:w-8 [&>div>div:nth-child(1)>div:first-child>button]:max-sm:h-8 [&>div>div:nth-child(1)>div:first-child>button]:max-sm:text-sm [&>div>div:nth-child(2)]:max-sm:py-0.5 [&>div>div:nth-child(2)>div]:max-sm:w-44 [&>div>div:nth-child(2)>div]:max-sm:max-h-14 [&>div>div:nth-child(2)>div]:max-sm:px-2 [&>div>div:nth-child(2)>div]:max-sm:py-1 [&>div>div:nth-child(3)]:max-sm:gap-1 [&>div>div:nth-child(3)>button]:max-sm:py-0.5 [&>div>div:nth-child(3)>button]:max-sm:px-2.5 [&>div>div:nth-child(3)>button]:max-sm:text-[10px] [&>div>div:nth-child(3)>div.rounded-2xl]:max-sm:px-1.5 [&>div>div:nth-child(3)>div.rounded-2xl]:max-sm:py-1 [&>div>div:nth-child(3)>div.rounded-2xl_div.w-10]:max-sm:w-8 [&>div>div:nth-child(3)>div.rounded-2xl_div.h-10]:max-sm:h-8 [&>div>div:nth-child(3)>div.rounded-full]:max-sm:px-2 [&>div>div:nth-child(3)>div.rounded-full]:max-sm:py-1 [&>div>div:nth-child(3)>div.rounded-full]:max-sm:gap-1.5 [&>div>div:nth-child(3)>div.rounded-full_span.w-11]:max-sm:w-9 [&>div>div:nth-child(3)>div.rounded-full_span.h-11]:max-sm:h-9 [&>div>div:nth-child(3)>div.rounded-full_span.w-11]:max-sm:text-base">
      <BattleHUD
        playerHp={displayedPlayerHp}
        playerMaxHp={displayedPlayerMaxHp}
        enemyHp={opponentHp}
        enemyMaxHp={opponent.maxHp}
        heroes={phase === 'PREPARING' ? heroes : selectedSquad}
        selectedHeroId={activeControlledHero?.id ?? controlledHeroId ?? null}
        selectedSquadIds={selectedHeroIds}
        isPreparing={phase === 'PREPARING'}
        onSelectHero={handleSelectControlledHero}
        onAutoSelectBestTeam={handleAutoSelectBestTeam}
        onAttack={() => {
          if (phase === 'PREPARING') {
            handleStartBattle();
            return;
          }
          const attacker = activeControlledHero ?? activeAttacker;
          if (!attacker) return;
          const slotIdx = Math.max(
            0,
            selectedSquad.findIndex((h) => h.id === attacker.id),
          );
          executeHeroStrike(attacker, slotIdx, false);
        }}
        onSpecialSkill={() => {
          if (phase === 'PREPARING') {
            handleStartBattle();
            return;
          }
          const caster = activeControlledHero ?? activeAttacker;
          if (!caster) return;
          const slotIdx = Math.max(
            0,
            selectedSquad.findIndex((h) => h.id === caster.id),
          );
          executeHeroStrike(caster, slotIdx, true);
        }}
        onDefend={() => {
          if (phase === 'PREPARING') {
            handleStartBattle();
            return;
          }
          if (phase !== 'PLAYER_TURN' || isStriking) return;
          const defender = activeControlledHero ?? activeAttacker;
          const defenderStats = defender
            ? getHeroEffectiveCombatStats(defender)
            : { attackPower: 20, defensePower: 24 };
          const livingMaxHp = selectedSquad.reduce(
            (sum, h) => sum + (heroHpMapRef.current[h.id]?.maxHp ?? 0),
            0,
          );
          const defendRes = resolveBattleAction({
            action: 'defend',
            state: tacticalStateRef.current,
            heroName: defender?.name ?? 'تیم شما',
            heroAttackPower: defenderStats.attackPower,
            heroDefensePower: defenderStats.defensePower,
            heroClassKey: defender ? (resolveHeroClassKey(defender.heroClass) === 'guardian' ? 'guardian' : 'warrior') : 'guardian',
            livingTeamMaxHp: Math.max(80, livingMaxHp || computedInitialPlayerHp),
          });
          tacticalStateRef.current = defendRes.nextState;
          setTacticalState(defendRes.nextState);
          setIsGuardianShieldVisible(true);

          // Apply partial heal to living squad
          if (defendRes.healAmount > 0) {
            const currentMap = heroHpMapRef.current;
            const livingHeroes = selectedSquad.filter((h) => (currentMap[h.id]?.hp ?? 0) > 0);
            if (livingHeroes.length > 0) {
              const perHeroHeal = Math.max(3, Math.round(defendRes.healAmount / livingHeroes.length));
              const nextMap = { ...currentMap };
              let totalLivingHp = 0;
              for (const h of selectedSquad) {
                const entry = nextMap[h.id];
                if (entry && entry.hp > 0) {
                  const healed = Math.min(entry.maxHp, entry.hp + perHeroHeal);
                  nextMap[h.id] = { ...entry, hp: healed };
                  totalLivingHp += healed;
                }
              }
              heroHpMapRef.current = nextMap;
              setHeroHpMap(nextMap);
              playerHpRef.current = totalLivingHp;
              setPlayerHp(totalLivingHp);
            }
          }

          playBattleHitSfx('guardian', false, true);
          pushBattleLog(defendRes.logMessageFa, 'defense');
          setStatusNotice(`🛡️ دفاع فعال: کاهش ۶۵٪ آسیب این نوبت و بازیابی +${defendRes.healAmount.toLocaleString('fa-IR')}`);
          const healId = `defheal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          setFloatingDamages((prev) => [
            ...prev,
            {
              id: healId,
              text: `🛡️ +${defendRes.healAmount}`,
              target: 'hero',
              heroId: defender?.id,
              isHeal: true,
              offsetX: 0,
            },
          ]);
          scheduleTimer(() => {
            setFloatingDamages((prev) => prev.filter((item) => item.id !== healId));
          }, 980);

          if (opponentHpRef.current > 0) {
            triggerOpponentCounterTurn(true);
          } else {
            scheduleTimer(() => {
              setIsGuardianShieldVisible(false);
            }, 900);
          }
        }}
        onRetreat={() => {
          if (phase === 'PLAYER_TURN' || phase === 'OPPONENT_TURN') {
            const summary = buildTacticalRetreatSummary({
              livingHeroesCount,
              totalHeroesCount: selectedSquad.length,
              livingSoldiersCount: displayedPlayerArmy,
              totalSoldiersCount: playerArmyCount,
            });
            battleResolvedRef.current = true;
            clearAllTimers();
            resetVisualEffects();
            pushBattleLog(summary.summaryFa, 'info');
            setStatusNotice(summary.summaryFa);
            scheduleTimer(() => {
              handleSafeExit();
            }, 320);
            return;
          }
          handleSafeExit();
        }}
        onOpenGuide={() => setIsGuideOpen(true)}
        playerLabel={planet.name}
        enemyLabel={opponent.name}
        disabledActions={
          phase === 'OPPONENT_TURN' ||
          phase === 'VICTORY' ||
          phase === 'DEFEAT' ||
          isStriking
        }
        battleEnergy={tacticalState.energy}
        battleMaxEnergy={tacticalState.maxEnergy}
        skillCooldownTurns={tacticalState.skillCooldownTurns}
        skillEnergyCost={tacticalState.skillEnergyCost}
        isDefendActive={tacticalState.defendActive}
        heroHpMap={heroHpMap}
        lastHitTimestamp={lastHitTimestamp}
        battleLogs={isCompactViewport ? battleLogs.slice(-2) : battleLogs}
        activeDaoLawName={
          battleDaoEvaluation.activeDaoBannerText ??
          battleDaoSummary.strongestLaw?.law.name ??
          null
        }
        daoCombatBonusPercent={Number(
          battleDaoSummary.combatAndElementalBonusPercent.toFixed(1),
        )}
        daoRaceMultiplier={battleDaoEvaluation.hasAny2xBoost ? 2 : 1}
        heroMultipliers={battleDaoEvaluation.heroMultipliers}
      />
      </div>

      <BattleGuide
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
      />

      {isDungeonMode && dungeonTarget && isDungeonChestModalOpen && (
        <DungeonModal
          mode="victory_chest"
          dungeon={dungeonTarget}
          playerLevel={gameSave.playerLevel ?? 1}
          heroes={heroes}
          knowledgeLevel={planet.knowledgeLevel}
          wisdom={planet.resources.wisdom}
          seedId={planet.seedId}
          isCleared={isDungeonAlreadyCleared}
          onClaimChestReward={handleClaimDungeonChest}
          onClose={() => {
            setIsDungeonChestModalOpen(false);
          }}
        />
      )}
    </div>
  );
};
