import type { TamedCompanionRecord } from '../utils/heroCompanionTamingEngine';
import type { LivingTerraformingSaveData } from '../utils/livingTerraformingSaveEngine';
import type { IranShahrGameSaveBundle } from '../utils/iranShahrBundleEngine';
export type { TamedCompanionRecord, LivingTerraformingSaveData };

export type LegacySeedId =
  | 'magic'
  | 'science'
  | 'mystic'
  | 'mythic'
  | 'steampunk'
  | 'cyberpunk'
  | 'norse'
  | 'egyptian'
  | 'cthulhu'
  | 'atlantis'
  | 'apocalyptic'
  | 'dreams'
  | 'celestial'
  | 'shadow';

export type ConcreteSeedId = LegacySeedId | (string & {});

export type SeedId = ConcreteSeedId | 'random';

export type GraphicsQualityMode = 'high' | 'medium';

export type ResourceKey = 'energy' | 'population' | 'power' | 'wisdom';

export interface VariableSkin {
  key: ResourceKey;
  name: string;
  color: string;
}

export interface SeedSkin {
  id: SeedId;
  title: string;
  subtitle: string;
  category?: string;
  icon?: string;
  description: string;
  primaryColor: string;
  accentColor: string;
  isRandom: boolean;
  variables: Record<ResourceKey, VariableSkin>;
}

export interface PlanetResources {
  energy: number;
  population: number;
  power: number;
  wisdom: number;
}

export type PlanetStage =
  | 'nebula'
  | 'molten'
  | 'primordial'
  | 'living'
  | 'civilized'
  | 'ascended';

export interface PlanetState {
  id: string;
  name: string;
  race: string;
  seedId: ConcreteSeedId;
  selectedSeedId: SeedId;
  stage: PlanetStage;
  level: number;
  knowledgeLevel: number;
  era: number;
  year: number;
  stability: number;
  resources: PlanetResources;
  resourceCaps: PlanetResources;
  generationRates: PlanetResources;
}

export type HeroRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

export type HeroRole = 'researcher' | 'warrior' | 'mage' | 'guardian';

export interface Hero {
  id: string;
  name: string;
  title: string;
  race: string;
  raceId?: string;
  heroClass: string;
  role?: HeroRole;
  level?: number;
  maxLevel?: number;
  xp?: number;
  upgradeStartedAt?: number;
  upgradeEndsAt?: number;
  power: number;
  age: number;
  ability: string;
  rarity: HeroRarity;
  seedId: ConcreteSeedId;
  knowledgeLevelAtCreation: number;
  eraAtCreation?: number;
  backstory?: string;
  unlockedSkills?: string[];
  trainingSkillRanks?: Record<string, number>;
  createdAt: string;
}

export type DailyQuestId =
  | 'swipe_cards'
  | 'play_battle'
  | 'grow_population'
  | 'reach_energy'
  | 'reach_power'
  | 'reach_wisdom'
  | 'build_structure';

export interface DailyQuestItem {
  id: DailyQuestId;
  title: string;
  description: string;
  current: number;
  target: number;
  rewardDiamonds: number;
  rewardGold?: number;
  rewardXp?: number;
  rewardPoints?: number;
  rewardResourceKey: ResourceKey;
  rewardResourceAmount: number;
  claimed: boolean;
}

export interface DailyQuestsState {
  dateKey: string;
  quests: DailyQuestItem[];
}

export interface DailyQuestCounters {
  builds: number;
  battles: number;
  cardSwipes: number;
}

export interface PersistedDailyQuestsProgress {
  dateKey: string; // استاندارد UTC (YYYY-MM-DD)
  claimedIds: string[];
  baselineClearedDungeons: number;
  dailyCounters?: DailyQuestCounters;
  updatedAt: string;
}

export interface SaveMigrationResult {
  save: GameSave;
  fromVersion: number;
  toVersion: number;
  migrated: boolean;
  appliedSteps: string[];
}

export type ColonyBodyId = 'moon' | 'mars' | 'venus';

export type PlanetUpgradeLocationId = 'home' | ColonyBodyId;

export type PlanetUpgradesState = Record<PlanetUpgradeLocationId, Record<string, number>>;

export interface Colony {
  id: ColonyBodyId;
  name: string;
  energyRateBonus: number;
  populationRateBonus: number;
  colonizedAt: string;
}

export type HistoryCategory =
  | 'hero_birth'
  | 'hero_death'
  | 'colonization'
  | 'crisis'
  | 'famine';

export interface HistoryEntry {
  id: string;
  year: number;
  category: HistoryCategory;
  title: string;
  message: string;
  isMajor: boolean;
  createdAt: string;
}

export type VillageBuildingKind = 'house' | 'barracks' | 'lab' | 'farm' | 'water_mill';

export interface VillagePlotState {
  plotId: string;
  kind: VillageBuildingKind;
  builtAt: string;
}

export type NativeCityRelationStatus = 'allied' | 'conquered';

export type ActivityLogKind =
  | 'card'
  | 'resource'
  | 'build'
  | 'battle'
  | 'quest'
  | 'level_up';

export interface ActivityLogEntry {
  id: string;
  kind: ActivityLogKind;
  title: string;
  detail?: string;
  year: number;
  xpDelta?: number;
  goldDelta?: number;
  diamondDelta?: number;
  resourceDeltas?: Partial<PlanetResources>;
  createdAt: string;
}

export interface OwnedPlanetState {
  id: string;
  ownerId: string;
  saveId: string;
  name: string;
  race: string;
  seedId: ConcreteSeedId;
  isHome?: boolean;
  level: number;
  knowledgeLevel: number;
  era: number;
  year: number;
  stability: number;
  resources: PlanetResources;
  resourceCaps: PlanetResources;
  generationRates: PlanetResources;
  villageSoldiers: number;
  houseUpgradeLevel: number;
  villagePlots: VillagePlotState[];
  builtProfessionWorkplaces?: string[];
  citiesStatus: Record<string, NativeCityRelationStatus>;
  nativeRaceSoldiers: Record<string, number>;
  colonizedAt?: string;
  updatedAt?: string;
}

export interface HeroRelicItem {
  id: string;
  name: string;
  icon: string;
  powerBonus: number;
  description: string;
  dungeonId: string;
  acquiredAt: string;
}

export interface TamedBeastItem {
  id: string;
  beastKey: string;
  planetId: string;
  kind: string;
  name: string;
  emoji: string;
  powerBonus: number;
  heroId: string;
  heroName: string;
  tamedAt: string;
}

export type DungeonDeploymentMode = 'solo_hero' | 'hero_army' | 'mercenaries';

export type DungeonFormationRow = 'frontline' | 'midline' | 'backline';

export interface DungeonFormationCounts {
  frontline: number;
  midline: number;
  backline: number;
}

export interface DungeonDeploymentConfig {
  mode: DungeonDeploymentMode;
  heroIds: string[];
  armySoldiersSent: number;
  mercenaryCount: number;
  mercenaryGoldCost: number;
  xpMultiplier: number;
  bonusPower: number;
  targetFloor: number;
  formationCounts?: DungeonFormationCounts;
  heroFormationRows?: Record<string, DungeonFormationRow>;
  dispatchBattleEnergyCost?: number;
  dispatchStoredEnergyCost?: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  title: string;
  clanId?: string | null;
  planetName?: string;
  totalPower?: number;
  createdAt?: string;
  updatedAt: string;
}

export interface PublicPlanetProfile {
  uid: string;
  saveId: string;
  ownerName: string;
  planetName: string;
  race: string;
  seedId: ConcreteSeedId;
  era: number;
  resources: PlanetResources;
  heroesPower: number;
  heroesCount: number;
  diamonds: number;
  updatedAt: string;
}

export interface ClanInfo {
  id: string;
  inviteCode: string;
  name: string;
  tag: string;
  leaderId: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClanMember {
  uid: string;
  clanId: string;
  displayName: string;
  title: string;
  planetName: string;
  power: number;
  role: 'leader' | 'member';
  joinedAt: string;
  updatedAt: string;
}

export interface ClanMessage {
  id: string;
  clanId: string;
  senderId: string;
  senderName: string;
  senderTitle: string;
  text: string;
  createdAt: string;
  createdAtMs: number;
}

export interface GameSave {
  id: string;
  ownerId: string;
  schemaVersion?: number;
  saveRevision?: number;
  displayName?: string;
  title?: string;
  clanId?: string | null;
  activePlanetId?: string;
  playerLevel?: number;
  playerXp?: number;
  questPoints?: number;
  gold?: number;
  diamonds?: number;
  battleEnergy?: number;
  battleEnergyUpdatedAt?: number;
  /** @deprecated ساختار قدیمی مأموریت‌های روزانه (v0/v1)؛ تا گام ۱.۳-ب برای سازگاری عقب‌رو حفظ می‌شود. */
  dailyQuests?: DailyQuestsState;
  dailyQuestsProgress?: PersistedDailyQuestsProgress | Record<string, unknown>;
  planetUpgrades?: PlanetUpgradesState;
  hasSpaceship?: boolean;
  conqueredPlanets?: string[];
  clearedDungeons?: string[];
  /** پیشرفت فتح طبقات نگهبان هر دانجن (dungeonId -> آخرین طبقه نگهبان پاکسازی‌شده) */
  dungeonProgress?: Record<string, number>;
  heroRelics?: HeroRelicItem[];
  tamedBeasts?: TamedBeastItem[];
  tamedCompanions?: TamedCompanionRecord[];
  unlockedHellLayer?: number;
  currentHellLayer?: number;
  clearedHellLayers?: number[];
  tutorialCompleted?: boolean;
  /** سطح افشای تدریجی پنل‌های HUD برای سیوهای جدید (اختیاری؛ حفظ سازگاری schemaVersion: 2) */
  progressiveUnlockTier?: number;
  villageSoldiers?: number;
  houseUpgradeLevel?: number;
  villagePlots?: VillagePlotState[];
  builtProfessionWorkplaces?: string[];
  /** @deprecated نام‌گذاری قدیمی (v0/v1) که در نسخه v2 در citiesStatus یکپارچه شده است. */
  nativeCityStatuses?: Record<string, NativeCityRelationStatus>;
  citiesStatus?: Record<string, NativeCityRelationStatus>;
  nativeRaceSoldiers?: Record<string, number>;
  ownedPlanets?: Record<string, OwnedPlanetState>;
  comprehendedDaos?: Record<string, number>;
  terraforming?: LivingTerraformingSaveData;
  iranShahr?: IranShahrGameSaveBundle;
  extendedLocalModules?: import('../utils/extendedLocalModulesBundleEngine').ExtendedLocalModulesBundle;
  subsystemLocalState?: Record<string, string>;
  planet: PlanetState;
  heroes: Hero[];
  colonies: Colony[];
  history: HistoryEntry[];
  activityLogs?: ActivityLogEntry[];
  totalActions: number;
  createdAt: string;
  updatedAt: string;
}

export interface EventChoice {
  label: string;
  effects: Partial<PlanetResources>;
  stabilityDelta?: number;
  moraleDelta?: number;
  riskLevel?: 'safe' | 'tradeoff' | 'reckless' | 'blunder';
  isReckless?: boolean;
  consequenceNoteFa?: string;
}

export interface EventCard {
  id: string;
  seedId: ConcreteSeedId;
  title: string;
  text: string;
  leftChoice: EventChoice;
  rightChoice: EventChoice;
}

export type PlanetCardTheme = 'nature' | 'war' | 'magic' | 'technology';

export interface RecentCardChoice {
  id: string;
  theme: PlanetCardTheme;
  title?: string;
  choiceLabel?: string;
  direction?: 'left' | 'right';
  energyDelta?: number;
  selectedAt: number;
}

export interface StoreCoupon {
  id?: string;
  code: string;
  ownerId: string;
  saveId: string;
  discountPercent: number;
  rankTitle: string;
  isUsed: boolean;
  createdAt: string;
}

export type SaveSyncState =
  | 'idle'
  | 'pending'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'quota_exceeded'
  | 'error';

export interface SaveSyncStatus {
  state: SaveSyncState;
  pendingCount: number;
  hasUnsyncedChanges: boolean;
  lastSyncedAt: string | null;
  lastError: string | null;
  lastRevision: number;
}
