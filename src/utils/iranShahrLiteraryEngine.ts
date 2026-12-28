/**
 * @file iranShahrLiteraryEngine.ts
 * @description Data-driven, pure deterministic engine for all 20 literary/mythological encounters
 * of Iran-Shahr Planet (Roadmap 3, Waves 5–7: Shahnameh, Saadi, Rumi, Kalila wa Dimna, Nowruz).
 * Phases 27–31 complete the full 5-piece Shahnameh book («سیمرغ و پر نورین», «هفت‌خوان رستم»,
 * Phases 32–36 complete the 5-piece Saadi book. Phases 37–40 complete the full 4-piece Rumi book
 * («فیل در تاریکی»، «نیستان نورانی و باززایی»، «طوطی و بازرگان» & «نردبان آسمان») and Phases 41–45
 * complete the full 5-piece Kalila wa Dimna book («کبوتران مطوقه»، «شیر و گاو — آزمون سیاست»،
 * «زاغ و کبک»، «روباه و خروس» & «بازرگان و صندوقچه‌های راز», 5/5) and Phase 46 completes the Act 3
 * climax «جشن نوروز (آغاز بهار)» (`nowruz_spring_festival` · IR-20, 20/20 literary pieces) together
 * with Narrative v1.1 plant/harvest flags (`narrativeFlags`), 3-advisor alignment memory
 * (`advisorAlignment`), and the 20/20 grand completion blessing.
 *
 * Engineering guarantees:
 * - Zero side effects on import, SSR/Vitest safe (no mandatory window/document/WebGL).
 * - Strict schemaVersion: 2 compatibility via `solvedLiteraryPieces` & `sevenLaborsProgress`.
 * - SaveId-scoped persistence wired to `iranShahrBundleEngine` and `clearSaveLocalCaches`.
 * - NaN/Infinity-safe numeric guards and anti-soft-lock floors on penalties.
 * - Zero-allocation `computeLiterarySnapshotInto` hot path.
 */

import {
  IRANSHAHR_LITERARY_PIECES,
  getIranShahrLiteraryPieceById,
} from './iranplanetRegistry';
import {
  IRANSHAHR_STATE_CHANGE_EVENT,
  getInitialIranShahrSaveData,
  resolveIranShahrScopedStorageKey,
  solveIranShahrLiteraryInSave,
  updateSevenLaborsInSave,
  type IranShahrSaveData,
} from './iranShahrSaveEngine';

export const LITERARY_OPERATIONAL_STORAGE_KEY = 'takvin_iranshahr_literary_op_v1' as const;

// Phase 27–31 Shahnameh piece & relic IDs
export const SIMORGH_FEATHER_PIECE_ID = 'simorgh_feather' as const;
export const SEVEN_LABORS_PIECE_ID = 'seven_labors' as const;
export const WHITE_DEMON_CAVE_PIECE_ID = 'white_demon_cave' as const;
export const KAVIAN_FLAG_PIECE_ID = 'kavian_flag' as const;
export const JAM_CUP_PIECE_ID = 'jam_cup' as const;

export const SIMORGH_FEATHER_RELIC_ID = 'simorgh_feather_token' as const;
export const OX_HEAD_MACE_RELIC_ID = 'ox_head_mace' as const;

// Phase 32–36 Saadi piece IDs (Complete 5/5 book)
export const MERCHANT_PLEA_PIECE_ID = 'merchant_plea' as const;
export const WINTER_REFUGE_PIECE_ID = 'winter_refuge' as const;
export const BANI_ADAM_PIECE_ID = 'bani_adam' as const;
export const HONEST_MINISTER_PIECE_ID = 'honest_minister' as const;
export const FAMINE_WISDOM_PIECE_ID = 'famine_wisdom' as const;

// Phase 37–40 Rumi piece IDs (Complete 4/4 book)
export const ELEPHANT_IN_DARK_PIECE_ID = 'elephant_in_dark' as const;
export const LUMINOUS_REEDBED_PIECE_ID = 'luminous_reedbed' as const;
export const PARROT_AND_MERCHANT_PIECE_ID = 'parrot_and_merchant' as const;
export const LADDER_OF_HEAVEN_PIECE_ID = 'ladder_of_heaven' as const;

// Phase 41–45 Kalila wa Dimna piece IDs (Complete 5/5 book)
export const TAMED_PIGEONS_PIECE_ID = 'tamed_pigeons' as const;
export const LION_AND_OX_PIECE_ID = 'lion_and_ox' as const;
export const CROW_AND_PARTRIDGE_PIECE_ID = 'crow_and_partridge' as const;
export const FOX_AND_ROOSTER_PIECE_ID = 'fox_and_rooster' as const;
export const SECRET_CASKETS_PIECE_ID = 'secret_caskets' as const;

// Phase 46 Nowruz climax piece ID (Completes 20/20 literary pieces — Act 3)
export const NOWRUZ_SPRING_FESTIVAL_PIECE_ID = 'nowruz_spring_festival' as const;

export const SHAHNAMEH_BOOK_PIECE_IDS: readonly string[] = [
  SIMORGH_FEATHER_PIECE_ID,
  SEVEN_LABORS_PIECE_ID,
  WHITE_DEMON_CAVE_PIECE_ID,
  KAVIAN_FLAG_PIECE_ID,
  JAM_CUP_PIECE_ID,
];

export const SAADI_BOOK_PIECE_IDS: readonly string[] = [
  MERCHANT_PLEA_PIECE_ID,
  WINTER_REFUGE_PIECE_ID,
  BANI_ADAM_PIECE_ID,
  HONEST_MINISTER_PIECE_ID,
  FAMINE_WISDOM_PIECE_ID,
];

export const RUMI_BOOK_PIECE_IDS: readonly string[] = [
  ELEPHANT_IN_DARK_PIECE_ID,
  LUMINOUS_REEDBED_PIECE_ID,
  PARROT_AND_MERCHANT_PIECE_ID,
  LADDER_OF_HEAVEN_PIECE_ID,
];

export const KALILA_BOOK_PIECE_IDS: readonly string[] = [
  TAMED_PIGEONS_PIECE_ID,
  LION_AND_OX_PIECE_ID,
  CROW_AND_PARTRIDGE_PIECE_ID,
  FOX_AND_ROOSTER_PIECE_ID,
  SECRET_CASKETS_PIECE_ID,
];

export const NOWRUZ_BOOK_PIECE_IDS: readonly string[] = [NOWRUZ_SPRING_FESTIVAL_PIECE_ID];

// Safety floors & ratio caps
export const SIMORGH_MIN_ENERGY_FLOOR = 20;
export const LITERARY_MIN_GOLD_FLOOR = 15;
export const SIMORGH_MAX_SPIRIT_AURA_RATIO = 0.25;
export const SIMORGH_MAX_CRISIS_SHIELD_RATIO = 0.35;
export const SIMORGH_MAX_MORALE_BONUS_POINTS = 18;
export const SIMORGH_MAX_MORALE_SCORE = 100;
export const LITERARY_MIN_STABILITY_FLOOR = 20;

export const MIN_ARMY_POWER_BONUS_RATIO = -0.15;
export const MAX_ARMY_POWER_BONUS_RATIO = 0.5;
export const MAX_HERO_POWER_BONUS_RATIO = 0.5;
export const MIN_CITY_UNITY_BONUS_RATIO = -0.25;
export const MAX_CITY_UNITY_BONUS_RATIO = 0.65;
export const MAX_RESEARCH_SPEED_BONUS_RATIO = 0.65;
export const MIN_MARKET_TRADE_BONUS_RATIO = -0.25;
export const MAX_MARKET_TRADE_BONUS_RATIO = 0.45;
export const MIN_DIPLOMACY_REPUTATION_BONUS_RATIO = -0.25;
export const MAX_DIPLOMACY_REPUTATION_BONUS_RATIO = 0.45;
export const MIN_TAX_REVENUE_BONUS_RATIO = -0.25;
export const MAX_TAX_REVENUE_BONUS_RATIO = 0.25;
export const MAX_SOCIAL_UNREST_RATIO = 0.4;
export const MAX_CORRUPTION_SHIELD_RATIO = 0.6;
export const MAX_FAMINE_PROTECTION_RATIO = 1;
export const MIN_PRODUCTION_SPEED_BONUS_RATIO = -0.2;
export const MAX_PRODUCTION_SPEED_BONUS_RATIO = 0.35;
export const MAX_SPECIALIZED_POWER_BONUS_RATIO = 0.4;
export const MAX_DEFENSE_VULNERABILITY_RATIO = 0.25;
export const MAX_REINCARNATION_SPEED_BONUS_RATIO = 0.4;
export const MAX_SOUL_ESSENCE_BONUS_RATIO = 0.4;
export const MIN_DAO_HALL_GROWTH_BONUS_RATIO = -0.2;
export const MAX_DAO_HALL_GROWTH_BONUS_RATIO = 0.35;
export const MAX_TACTICAL_ADVANTAGE_BONUS_RATIO = 0.3;
export const MAX_SPACE_ASCENSION_BONUS_RATIO = 0.45;
export const MAX_EARTHQUAKE_SHOCK_RATIO = 0.3;
export const MAX_GROUP_DEFENSE_BONUS_RATIO = 0.45;
export const MAX_INTERNAL_DISCORD_RATIO = 0.35;
export const MIN_INTERNAL_SECURITY_BONUS_RATIO = -0.2;
export const MAX_INTERNAL_SECURITY_BONUS_RATIO = 0.25;
export const MIN_ARMY_MORALE_MODIFIER_RATIO = -0.25;
export const MAX_ARMY_MORALE_MODIFIER_RATIO = 0.25;
export const MIN_MINING_EFFICIENCY_BONUS_RATIO = -0.2;
export const MAX_MINING_EFFICIENCY_BONUS_RATIO = 0.35;
export const MAX_CLIMATE_STABILITY_BONUS_RATIO = 0.3;
export const MAX_SHORT_TERM_PRESTIGE_BONUS_RATIO = 0.25;
export const MAX_COUNTER_ESPIONAGE_DEFENSE_BONUS_RATIO = 0.35;
export const MAX_DAO_TABLET_RESEARCH_BONUS_RATIO = 0.35;
export const MAX_ENVIRONMENTAL_CORRUPTION_RATIO = 0.25;
export const MAX_NOWRUZ_FOOD_GROWTH_BONUS_RATIO = 0.4;
export const MAX_NOWRUZ_ORIGIN_ENERGY_BONUS_RATIO = 0.4;
export const ALL_LITERARY_COMPLETION_BLESSING_RATIO = 0.1;
export const NOWRUZ_GRAND_MORALE_JUMP_POINTS = 100;
export const MAX_REVEALED_BEACONS = 12;

export const ADVISOR_ALIGNMENT_MIN = -3;
export const ADVISOR_ALIGNMENT_MAX = 3;

export type NarrativeCode =
  | 'IR-01'
  | 'IR-02'
  | 'IR-03'
  | 'IR-04'
  | 'IR-05'
  | 'IR-06'
  | 'IR-07'
  | 'IR-08'
  | 'IR-09'
  | 'IR-10'
  | 'IR-11'
  | 'IR-12'
  | 'IR-13'
  | 'IR-14'
  | 'IR-15'
  | 'IR-16'
  | 'IR-17'
  | 'IR-18'
  | 'IR-19'
  | 'IR-20';

export type NarrativeAct = 1 | 2 | 3;

export type NarrativeFlagId =
  | 'SIMORGH_FEATHER'
  | 'CORRUPT_VIZIER'
  | 'SARDAR_TRUSTED'
  | 'SARDAR_PURGED';

export const ALL_NARRATIVE_FLAG_IDS: readonly NarrativeFlagId[] = [
  'SIMORGH_FEATHER',
  'CORRUPT_VIZIER',
  'SARDAR_TRUSTED',
  'SARDAR_PURGED',
];

export type AdvisorId = 'cyrus' | 'rostam' | 'khajeh_nasir';

export const ALL_ADVISOR_IDS: readonly AdvisorId[] = ['cyrus', 'rostam', 'khajeh_nasir'];

export type NarrativeFlagsMap = Record<NarrativeFlagId, boolean>;
export type AdvisorAlignmentMap = Record<AdvisorId, number>;

export type LiteraryBookId = 'shahnameh' | 'saadi' | 'rumi' | 'kalila' | 'nowruz';

export type LiteraryPortraitId =
  | 'simurgh'
  | 'rostam'
  | 'cyrus'
  | 'ferdowsi'
  | 'saadi'
  | 'rumi'
  | 'hafez'
  | 'khajeh_nasir'
  | 'master_architect';

export type LiteraryChoiceRiskTier = 'sacred' | 'measured' | 'reckless';

export type SimorghChoiceId =
  | 'ignite_simorgh_feather'
  | 'preserve_sacred_feather'
  | 'reckless_flame_test';

export interface AdvisorMetaDefinition {
  readonly id: AdvisorId;
  readonly nameFa: string;
  readonly roleFa: string;
  readonly portraitId: LiteraryPortraitId;
  readonly positiveBonusLabelFa: string;
  readonly negativePenaltyLabelFa: string;
  readonly positiveBarkFa: string;
  readonly negativeBarkFa: string;
  readonly neutralHintFa: string;
}

export const ADVISOR_META: Readonly<Record<AdvisorId, AdvisorMetaDefinition>> = {
  cyrus: {
    id: 'cyrus',
    nameFa: 'کوروش بزرگ',
    roleFa: 'اتحاد و دیپلماسی شهرها',
    portraitId: 'cyrus',
    positiveBonusLabelFa: '+۱۵٪ سرعت اتحاد و دیپلماسی',
    negativePenaltyLabelFa: '-۱۰٪ کارایی رویدادهای دیپلماتیک',
    positiveBarkFa: 'پیمان با مردمان ایران‌شهر استوار است؛ دروازه شهرها به مهربانی گشوده می‌شود.',
    negativeBarkFa: 'خزانه و شمشیر بی‌مهر، دل شهرها را نمی‌رباید؛ به آیین همدلی بازگرد.',
    neutralHintFa: 'هم‌سویی برای اتحاد پایدار شهرها.',
  },
  rostam: {
    id: 'rostam',
    nameFa: 'رستم دستان',
    roleFa: 'پهلوانی و خط مقدم نبرد',
    portraitId: 'rostam',
    positiveBonusLabelFa: '+۱۵٪ قدرت قهرمانان در نبرد',
    negativePenaltyLabelFa: '+۱۰٪ ریسک آسیب ضربه اول هفت‌خوان',
    positiveBarkFa: 'رخش زین است و گرز آماده؛ در هفت‌خوان هیچ تاریکی تاب ما را ندارد.',
    negativeBarkFa: 'چون از رزم‌دیدگان روی گردانی، ضربه نخست دشمن سنگین‌تر فرود می‌آید.',
    neutralHintFa: 'هم‌سویی برای صلابت قهرمانان و دروازه هشت‌طبقه.',
  },
  khajeh_nasir: {
    id: 'khajeh_nasir',
    nameFa: 'خواجه نصیرالدین طوسی',
    roleFa: 'پژوهش، نجوم و قوانین دائو',
    portraitId: 'khajeh_nasir',
    positiveBonusLabelFa: '+۱۵٪ سرعت کشف و پژوهش',
    negativePenaltyLabelFa: '-۱۰٪ سرعت پژوهش تا ساخت بنای علمی',
    positiveBarkFa: 'مدار اختران روشن شد؛ رمز هم‌افزایی قوانین در دسترس حکیمان است.',
    negativeBarkFa: 'بی‌رصد و تدبیر مهندسی، شتاب دانش می‌کاهد؛ بنای علمی برپا ساز.',
    neutralHintFa: 'هم‌سویی برای کشف قوانین و شتاب دانش.',
  },
};

export const NARRATIVE_FLAG_LABELS_FA: Readonly<Record<NarrativeFlagId, string>> = {
  SIMORGH_FEATHER: 'پر سیمرغ',
  CORRUPT_VIZIER: 'وزیر فاسد',
  SARDAR_TRUSTED: 'سردار مورد اعتماد',
  SARDAR_PURGED: 'برکناری سردار',
};

export const HAFEZ_CORRUPT_VIZIER_IRONY_FA =
  'کنایه حافظ: «حافظا می‌خور و رندی کن و خوش باش ولی / دام تزویر مکن چون دگران قرآن را!»';

export interface LiteraryChoiceCost {
  readonly gold?: number;
  readonly energy?: number;
  readonly stone?: number;
}

export interface LiteraryChoiceOutcome {
  readonly goldDelta?: number;
  readonly energyDelta?: number;
  readonly stoneDelta?: number;
  /** Dynamic percentage deduction/gain against current treasury gold (e.g. -0.15 = -15%). */
  readonly goldPercentDelta?: number;
  /** Dynamic percentage deduction/gain against current origin energy (e.g. -0.25 = -25%). */
  readonly energyPercentDelta?: number;
  readonly moraleDelta?: number;
  readonly soulEssenceDelta?: number;
  readonly spiritAuraBonusRatio?: number;
  readonly crisisMoraleShieldRatio?: number;
  readonly rescueShieldCharges?: number;
  readonly armyPowerBonusRatio?: number;
  readonly heroPowerBonusRatio?: number;
  readonly cityUnityBonusRatio?: number;
  readonly researchSpeedBonusRatio?: number;
  readonly marketTradeBonusRatio?: number;
  readonly diplomacyReputationBonusRatio?: number;
  readonly taxRevenueBonusRatio?: number;
  readonly socialUnrestRatio?: number;
  readonly corruptionImmunityGranted?: boolean;
  readonly corruptionShieldRatio?: number;
  readonly famineReliefGranted?: boolean;
  readonly famineProtectionRatio?: number;
  readonly productionSpeedBonusRatio?: number;
  readonly specializedPowerBonusRatio?: number;
  readonly defenseVulnerabilityRatio?: number;
  readonly reincarnationSpeedBonusRatio?: number;
  readonly soulEssenceBonusRatio?: number;
  readonly daoHallGrowthBonusRatio?: number;
  readonly tacticalAdvantageBonusRatio?: number;
  readonly spaceAscensionBonusRatio?: number;
  readonly earthquakeShockRatio?: number;
  readonly groupDefenseBonusRatio?: number;
  readonly internalDiscordRatio?: number;
  readonly internalSecurityBonusRatio?: number;
  readonly armyMoraleModifierRatio?: number;
  readonly miningEfficiencyBonusRatio?: number;
  readonly climateStabilityBonusRatio?: number;
  readonly shortTermPrestigeBonusRatio?: number;
  readonly counterEspionageDefenseBonusRatio?: number;
  readonly daoTabletResearchBonusRatio?: number;
  readonly environmentalCorruptionRatio?: number;
  readonly nowruzFoodGrowthBonusRatio?: number;
  readonly nowruzOriginEnergyBonusRatio?: number;
  readonly resetsDarknessAndUnrest?: boolean;
  readonly unlocksMultiverseGate?: boolean;
  readonly revealedBeaconsDelta?: number;
  readonly sevenLaborsAdvance?: number;
  readonly setsFlags?: readonly NarrativeFlagId[];
  readonly advisorDeltas?: Partial<Record<AdvisorId, number>>;
  readonly relicGranted?: string;
  readonly marksSolved: boolean;
  readonly narrativeResultFa: string;
  readonly sealTrigger?: 'major_decision' | 'haft_khan' | 'victory' | 'discovery';
}

export interface LiteraryChoiceDefinition {
  readonly id: string;
  readonly labelFa: string;
  readonly summaryFa: string;
  readonly riskTier: LiteraryChoiceRiskTier;
  readonly cost?: LiteraryChoiceCost;
  /** If set, choice requires this narrative flag to be active. */
  readonly requiredFlag?: NarrativeFlagId;
  readonly lockedHintFa?: string;
  readonly outcome: LiteraryChoiceOutcome;
}

export interface LiteraryEncounterDefinition {
  readonly id: string;
  readonly narrativeCode?: NarrativeCode;
  readonly act?: NarrativeAct;
  readonly triggerMonumentId?: string;
  readonly titleFa: string;
  readonly authorOrSourceFa: string;
  readonly book: LiteraryBookId;
  readonly bookLabelFa: string;
  readonly portraitId: LiteraryPortraitId;
  readonly secondaryPortraitId?: LiteraryPortraitId;
  readonly isActivePlayable: boolean;
  readonly coupletLines: readonly [string, string];
  readonly introFa: string;
  readonly choices: readonly LiteraryChoiceDefinition[];
}

export interface LiteraryPieceRecord {
  solved: boolean;
  chosenChoiceId: string;
  attempts: number;
  lastOutcomeFa: string;
  rescueShieldCharges: number;
  spiritAuraBonusRatio: number;
  crisisMoraleShieldRatio: number;
  armyPowerBonusRatio: number;
  heroPowerBonusRatio: number;
  cityUnityBonusRatio: number;
  researchSpeedBonusRatio: number;
  marketTradeBonusRatio: number;
  diplomacyReputationBonusRatio: number;
  taxRevenueBonusRatio: number;
  socialUnrestRatio: number;
  corruptionImmunityActive: boolean;
  corruptionShieldRatio: number;
  famineReliefActive: boolean;
  famineProtectionRatio: number;
  productionSpeedBonusRatio: number;
  specializedPowerBonusRatio: number;
  defenseVulnerabilityRatio: number;
  reincarnationSpeedBonusRatio: number;
  soulEssenceBonusRatio: number;
  daoHallGrowthBonusRatio: number;
  tacticalAdvantageBonusRatio: number;
  spaceAscensionBonusRatio: number;
  earthquakeShockRatio: number;
  groupDefenseBonusRatio: number;
  internalDiscordRatio: number;
  internalSecurityBonusRatio: number;
  armyMoraleModifierRatio: number;
  miningEfficiencyBonusRatio: number;
  climateStabilityBonusRatio: number;
  shortTermPrestigeBonusRatio: number;
  counterEspionageDefenseBonusRatio: number;
  daoTabletResearchBonusRatio: number;
  environmentalCorruptionRatio: number;
  nowruzFoodGrowthBonusRatio: number;
  nowruzOriginEnergyBonusRatio: number;
  multiverseGateUnlocked: boolean;
  revealedBeaconsCount: number;
  soulEssenceBonusGranted: number;
  moraleDeltaApplied: number;
  updatedAt: number;
}

export interface LiteraryOperationalState {
  version: 1;
  activeRescueShieldCharges: number;
  spiritAuraBonusRatio: number;
  crisisMoraleShieldRatio: number;
  spiritMoraleBonusPoints: number;
  armyPowerBonusRatio: number;
  heroPowerBonusRatio: number;
  cityUnityBonusRatio: number;
  researchSpeedBonusRatio: number;
  marketTradeBonusRatio: number;
  diplomacyReputationBonusRatio: number;
  taxRevenueBonusRatio: number;
  socialUnrestRatio: number;
  corruptionImmunityActive: boolean;
  corruptionShieldRatio: number;
  famineReliefActive: boolean;
  famineProtectionRatio: number;
  productionSpeedBonusRatio: number;
  specializedPowerBonusRatio: number;
  defenseVulnerabilityRatio: number;
  reincarnationSpeedBonusRatio: number;
  soulEssenceBonusRatio: number;
  daoHallGrowthBonusRatio: number;
  tacticalAdvantageBonusRatio: number;
  spaceAscensionBonusRatio: number;
  earthquakeShockRatio: number;
  groupDefenseBonusRatio: number;
  internalDiscordRatio: number;
  internalSecurityBonusRatio: number;
  armyMoraleModifierRatio: number;
  miningEfficiencyBonusRatio: number;
  climateStabilityBonusRatio: number;
  shortTermPrestigeBonusRatio: number;
  counterEspionageDefenseBonusRatio: number;
  daoTabletResearchBonusRatio: number;
  environmentalCorruptionRatio: number;
  nowruzFoodGrowthBonusRatio: number;
  nowruzOriginEnergyBonusRatio: number;
  multiverseGateUnlocked: boolean;
  revealedBeaconsCount: number;
  totalAttempts: number;
  narrativeFlags: NarrativeFlagsMap;
  advisorAlignment: AdvisorAlignmentMap;
  records: Record<string, LiteraryPieceRecord>;
}

export interface LiterarySnapshot {
  totalRegistryPieces: number;
  activePlayableCount: number;
  solvedCount: number;
  shahnamehTotalCount: number;
  shahnamehSolvedCount: number;
  shahnamehCompleted: boolean;
  saadiTotalCount: number;
  saadiSolvedCount: number;
  saadiCompleted: boolean;
  saadiBookCompleted: boolean;
  rumiTotalCount: number;
  rumiSolvedCount: number;
  rumiCompleted: boolean;
  rumiBookCompleted: boolean;
  kalilaTotalCount: number;
  kalilaSolvedCount: number;
  kalilaCompleted: boolean;
  kalilaBookCompleted: boolean;
  nowruzTotalCount: number;
  nowruzSolvedCount: number;
  nowruzCompleted: boolean;
  nowruzBookCompleted: boolean;
  totalSolvedCount: number;
  allLiteraryPiecesCompleted: boolean;
  allLiteraryBlessingRatio: number;
  allLiteraryBlessingPercent: number;
  multiverseGateUnlocked: boolean;
  sevenLaborsProgress: number;
  hasOxHeadMace: boolean;
  simorghSolved: boolean;
  simorghChoiceId: string;
  simorghRescueShieldCharges: number;
  simorghRescueReady: boolean;
  spiritAuraBonusRatio: number;
  spiritAuraBonusPercent: number;
  crisisMoraleShieldRatio: number;
  crisisMoraleShieldPercent: number;
  spiritMoraleBonusPoints: number;
  armyPowerBonusRatio: number;
  armyPowerBonusPercent: number;
  heroPowerBonusRatio: number;
  heroPowerBonusPercent: number;
  cityUnityBonusRatio: number;
  cityUnityBonusPercent: number;
  researchSpeedBonusRatio: number;
  researchSpeedBonusPercent: number;
  marketTradeBonusRatio: number;
  marketTradeBonusPercent: number;
  diplomacyReputationBonusRatio: number;
  diplomacyReputationBonusPercent: number;
  taxRevenueBonusRatio: number;
  taxRevenueBonusPercent: number;
  socialUnrestRatio: number;
  socialUnrestPercent: number;
  corruptionImmunityActive: boolean;
  corruptionShieldRatio: number;
  corruptionShieldPercent: number;
  famineReliefActive: boolean;
  famineProtectionRatio: number;
  famineProtectionPercent: number;
  productionSpeedBonusRatio: number;
  productionSpeedBonusPercent: number;
  specializedPowerBonusRatio: number;
  specializedPowerBonusPercent: number;
  defenseVulnerabilityRatio: number;
  defenseVulnerabilityPercent: number;
  reincarnationSpeedBonusRatio: number;
  reincarnationSpeedBonusPercent: number;
  soulEssenceBonusRatio: number;
  soulEssenceBonusPercent: number;
  daoHallGrowthBonusRatio: number;
  daoHallGrowthBonusPercent: number;
  tacticalAdvantageBonusRatio: number;
  tacticalAdvantageBonusPercent: number;
  spaceAscensionBonusRatio: number;
  spaceAscensionBonusPercent: number;
  earthquakeShockRatio: number;
  earthquakeShockPercent: number;
  groupDefenseBonusRatio: number;
  groupDefenseBonusPercent: number;
  internalDiscordRatio: number;
  internalDiscordPercent: number;
  internalSecurityBonusRatio: number;
  internalSecurityBonusPercent: number;
  armyMoraleModifierRatio: number;
  armyMoraleModifierPercent: number;
  miningEfficiencyBonusRatio: number;
  miningEfficiencyBonusPercent: number;
  climateStabilityBonusRatio: number;
  climateStabilityBonusPercent: number;
  shortTermPrestigeBonusRatio: number;
  shortTermPrestigeBonusPercent: number;
  counterEspionageDefenseBonusRatio: number;
  counterEspionageDefenseBonusPercent: number;
  daoTabletResearchBonusRatio: number;
  daoTabletResearchBonusPercent: number;
  environmentalCorruptionRatio: number;
  environmentalCorruptionPercent: number;
  nowruzFoodGrowthBonusRatio: number;
  nowruzFoodGrowthBonusPercent: number;
  nowruzOriginEnergyBonusRatio: number;
  nowruzOriginEnergyBonusPercent: number;
  revealedBeaconsCount: number;
  flagSimorghFeather: boolean;
  flagCorruptVizier: boolean;
  flagSardarTrusted: boolean;
  flagSardarPurged: boolean;
  advisorCyrus: number;
  advisorRostam: number;
  advisorKhajehNasir: number;
  diplomacySpeedModifierRatio: number;
  heroPowerAdvisorModifierRatio: number;
  firstStrikeRiskModifierRatio: number;
  researchSpeedAdvisorModifierRatio: number;
  totalAttempts: number;
}

export interface LiteraryChoiceResolution {
  readonly ok: boolean;
  readonly reason:
    | 'resolved'
    | 'progress_advanced'
    | 'penalty_applied'
    | 'already_solved'
    | 'insufficient_resources'
    | 'flag_required'
    | 'invalid_piece'
    | 'invalid_choice'
    | 'not_yet_playable';
  readonly messageFa: string;
  readonly nextSave: IranShahrSaveData;
  readonly nextOperational: LiteraryOperationalState;
  readonly grantedRelic?: string;
  readonly soulEssenceDelta: number;
  readonly moraleDelta: number;
  readonly rescueShieldActivated: boolean;
  readonly revealedBeaconsDelta: number;
  readonly sevenLaborsProgressAfter: number;
  readonly reactiveBarkFa?: string;
  readonly triggeredFlags?: readonly NarrativeFlagId[];
  readonly multiverseGateUnlocked?: boolean;
  readonly darknessAndUnrestReset?: boolean;
  readonly allLiteraryPiecesCompleted?: boolean;
  readonly sealTrigger?: 'major_decision' | 'haft_khan' | 'victory' | 'discovery';
}

export const LITERARY_BOOK_META: Readonly<
  Record<LiteraryBookId, { readonly labelFa: string; readonly defaultPortrait: LiteraryPortraitId }>
> = {
  shahnameh: { labelFa: 'شاهنامه', defaultPortrait: 'ferdowsi' },
  saadi: { labelFa: 'سعدی', defaultPortrait: 'saadi' },
  rumi: { labelFa: 'مولانا', defaultPortrait: 'rumi' },
  kalila: { labelFa: 'کلیله و دمنه', defaultPortrait: 'cyrus' },
  nowruz: { labelFa: 'آیین نوروز', defaultPortrait: 'hafez' },
};

const PIECE_NARRATIVE_META: Readonly<
  Record<string, { readonly code: NarrativeCode; readonly act: NarrativeAct; readonly monumentId: string }>
> = {
  simorgh_feather: { code: 'IR-01', act: 1, monumentId: 'qanat_system' },
  merchant_plea: { code: 'IR-08', act: 2, monumentId: 'grand_bazaar' },
  winter_refuge: { code: 'IR-03', act: 1, monumentId: 'traditional_icehouse' },
  bani_adam: { code: 'IR-09', act: 2, monumentId: 'khaju_bridge' },
  honest_minister: { code: 'IR-10', act: 2, monumentId: 'ctesiphon_arch' },
  famine_wisdom: { code: 'IR-02', act: 1, monumentId: 'shushtar_watermills' },
  crow_and_partridge: { code: 'IR-04', act: 1, monumentId: 'yazd_windcatchers' },
  fox_and_rooster: { code: 'IR-06', act: 1, monumentId: 'shah_abbasi_caravanserai' },
  lion_and_ox: { code: 'IR-11', act: 2, monumentId: 'bistoon_inscription' },
  tamed_pigeons: { code: 'IR-05', act: 1, monumentId: 'pasargadae_garden' },
  elephant_in_dark: { code: 'IR-16', act: 3, monumentId: 'gundishapur_academy' },
  kavian_flag: { code: 'IR-12', act: 2, monumentId: 'persepolis' },
  seven_labors: { code: 'IR-13', act: 2, monumentId: 'chogha_zanbil' },
  parrot_and_merchant: { code: 'IR-17', act: 3, monumentId: 'historic_watchtowers' },
  white_demon_cave: { code: 'IR-15', act: 2, monumentId: 'alamut_castle' },
  luminous_reedbed: { code: 'IR-07', act: 1, monumentId: 'ancestral_mausoleum' },
  secret_caskets: { code: 'IR-14', act: 2, monumentId: 'bam_citadel' },
  jam_cup: { code: 'IR-18', act: 3, monumentId: 'adur_gushnasp' },
  ladder_of_heaven: { code: 'IR-19', act: 3, monumentId: 'maragheh_observatory' },
  nowruz_spring_festival: { code: 'IR-20', act: 3, monumentId: 'soltaniyeh_dome' },
};

function splitSnippet(snippet: string): readonly [string, string] {
  const parts = snippet.split('/').map((s) => s.trim());
  return [parts[0] ?? snippet, parts[1] ?? ''];
}

function inferBookFromSource(id: string, authorOrSource: string): LiteraryBookId {
  if (id === 'nowruz_spring_festival') return 'nowruz';
  if (authorOrSource.includes('شاهنامه') || authorOrSource.includes('فردوسی')) return 'shahnameh';
  if (authorOrSource.includes('سعدی')) return 'saadi';
  if (authorOrSource.includes('مولانا')) return 'rumi';
  if (authorOrSource.includes('کلیله')) return 'kalila';
  return 'nowruz';
}

function inferPortraitFromPiece(id: string, book: LiteraryBookId): LiteraryPortraitId {
  if (id === SIMORGH_FEATHER_PIECE_ID) return 'simurgh';
  if (id === SEVEN_LABORS_PIECE_ID || id === WHITE_DEMON_CAVE_PIECE_ID) return 'rostam';
  if (id === KAVIAN_FLAG_PIECE_ID) return 'ferdowsi';
  if (id === JAM_CUP_PIECE_ID) return 'khajeh_nasir';
  if (id === 'nowruz_spring_festival') return 'simurgh';
  return LITERARY_BOOK_META[book].defaultPortrait;
}

const SIMORGH_ENCOUNTER: LiteraryEncounterDefinition = {
  id: SIMORGH_FEATHER_PIECE_ID,
  narrativeCode: 'IR-01',
  act: 1,
  triggerMonumentId: 'qanat_system',
  titleFa: 'سیمرغ و پر نورین',
  authorOrSourceFa: 'فردوسی (شاهنامه)',
  book: 'shahnameh',
  bookLabelFa: LITERARY_BOOK_META.shahnameh.labelFa,
  portraitId: 'simurgh',
  isActivePlayable: true,
  coupletLines: [
    'بسوز این پر آتشین را به دود',
    'که آید ز سیمرغت اندر درود',
  ],
  introFa:
    'بر فراز قله برفی البرز، پر زرین سیمرغ در دستان نگهبانان ایران‌شهر می‌درخشد. آیین بیدار کردن این گوهر میان فداکاری، خردمندی و شتاب‌زدگی مرز می‌کشد.',
  choices: [
    {
      id: 'ignite_simorgh_feather',
      labelFa: 'افروختن پر سیمرغ در آیین نجات',
      summaryFa:
        'صرف طلا و انرژی مبدأ برای فعال‌سازی سپر نجات سیمرغ، مهار یک بحران مرگبار، جهش روحیه و دریافت جوهر روح.',
      riskTier: 'sacred',
      cost: { gold: 60, energy: 40 },
      outcome: {
        moraleDelta: 12,
        soulEssenceDelta: 35,
        spiritAuraBonusRatio: 0.08,
        crisisMoraleShieldRatio: 0.2,
        rescueShieldCharges: 1,
        setsFlags: ['SIMORGH_FEATHER'],
        relicGranted: SIMORGH_FEATHER_RELIC_ID,
        marksSolved: true,
        narrativeResultFa:
          'بال‌های نورانی سیمرغ بر فراز البرز گشوده شد! سپر نجات اضطراری فعال گردید، روحیه مردم اوج گرفت و نشان پر سیمرغ در حافظه ایران‌شهر ثبت شد.',
        sealTrigger: 'victory',
      },
    },
    {
      id: 'preserve_sacred_feather',
      labelFa: 'نگهداری پر در خزانه خرد',
      summaryFa:
        'بی‌هزینه فوری؛ حفظ نشان پر سیمرغ برای برکت پایدار خرد، آرامش و کاهش ملایم افت روحیه در بحران‌ها.',
      riskTier: 'measured',
      outcome: {
        moraleDelta: 6,
        spiritAuraBonusRatio: 0.12,
        crisisMoraleShieldRatio: 0.12,
        rescueShieldCharges: 0,
        setsFlags: ['SIMORGH_FEATHER'],
        relicGranted: SIMORGH_FEATHER_RELIC_ID,
        marksSolved: true,
        narrativeResultFa:
          'پر زرین در خزانه خرد آرمید؛ بی‌آنکه خزانه تهی شود، نسیم آرامش، تاب‌آوری ملایم و نشان پر سیمرغ برای نبردهای پیش‌رو حفظ گردید.',
        sealTrigger: 'major_decision',
      },
    },
    {
      id: 'reckless_flame_test',
      labelFa: 'آزمودن عجولانه شعله بدون آیین',
      summaryFa:
        'خطر واقعی! شتاب‌زدگی بدون آماده کردن آیین سبب سوختن بخشی از انرژی و طلا و افت موقت روحیه می‌شود.',
      riskTier: 'reckless',
      outcome: {
        goldDelta: -20,
        energyDelta: -35,
        moraleDelta: -6,
        marksSolved: false,
        narrativeResultFa:
          'شعله سرکش پیش از تکمیل آیین زبانه کشید! بخشی از انرژی و طلا هدر رفت و بیم در شهر افتاد، اما پر هنوز سالم است؛ با تدبیر دوباره بکوش.',
      },
    },
  ],
};

const SEVEN_LABORS_ENCOUNTER: LiteraryEncounterDefinition = {
  id: SEVEN_LABORS_PIECE_ID,
  narrativeCode: 'IR-13',
  act: 2,
  triggerMonumentId: 'chogha_zanbil',
  titleFa: 'هفت‌خوان رستم',
  authorOrSourceFa: 'فردوسی (شاهنامه)',
  book: 'shahnameh',
  bookLabelFa: LITERARY_BOOK_META.shahnameh.labelFa,
  portraitId: 'rostam',
  isActivePlayable: true,
  coupletLines: [
    'بشد رستم از بند گیتی رها',
    'ز پاداش یزدان و لطف خدا',
  ],
  introFa:
    'دروازه هفت‌خوان در پای چغازنبیل گشوده شد. هر تصمیم پهلوان را گام‌به‌گام به خوان هفتم نزدیک می‌کند؛ شتاب یا تدبیر، سرنوشت تلفات و نظر مشاوران را می‌سازد.',
  choices: [
    {
      id: 'heroic_swift_march',
      labelFa: 'پیشروی سریع پهلوانی',
      summaryFa:
        'فتح سریع‌تر خوان‌ها (+۳ خوان)، +۱ هم‌سویی رستم و تقویت قهرمانان؛ هزینه انرژی و طلای بالاتر با حفظ کف امن.',
      riskTier: 'sacred',
      outcome: {
        goldDelta: -15,
        energyDelta: -28,
        sevenLaborsAdvance: 3,
        heroPowerBonusRatio: 0.04,
        advisorDeltas: { rostam: 1 },
        moraleDelta: 2,
        marksSolved: true,
        narrativeResultFa:
          'رخش از میان بیشه و آتش گذشت و خوان‌های پیاپی گشوده شد؛ پهلوانی در سپاه ایران‌شهر بالید.',
        sealTrigger: 'haft_khan',
      },
    },
    {
      id: 'cautious_engineering_clear',
      labelFa: 'پاک‌سازی مهندسی و محتاطانه',
      summaryFa:
        'پیشروی سنجیده (+۲ خوان)، آسیب بسیار کمتر، +۱ هم‌سویی خواجه نصیر و بونوس پایدار پژوهش و دفاع.',
      riskTier: 'measured',
      outcome: {
        goldDelta: -10,
        energyDelta: -14,
        sevenLaborsAdvance: 2,
        heroPowerBonusRatio: 0.02,
        researchSpeedBonusRatio: 0.02,
        advisorDeltas: { khajeh_nasir: 1 },
        marksSolved: true,
        narrativeResultFa:
          'با نقشه‌خوانی و تدبیر مهندسی، کمینگاه‌های هفت‌خوان بی‌خسارت سنگین پاک‌سازی شد.',
        sealTrigger: 'haft_khan',
      },
    },
  ],
};

const WHITE_DEMON_CAVE_ENCOUNTER: LiteraryEncounterDefinition = {
  id: WHITE_DEMON_CAVE_PIECE_ID,
  narrativeCode: 'IR-15',
  act: 2,
  triggerMonumentId: 'alamut_castle',
  titleFa: 'دژ و دیو سپید',
  authorOrSourceFa: 'فردوسی (شاهنامه)',
  book: 'shahnameh',
  bookLabelFa: LITERARY_BOOK_META.shahnameh.labelFa,
  portraitId: 'rostam',
  secondaryPortraitId: 'simurgh',
  isActivePlayable: true,
  coupletLines: [
    'چو تاریکی شب فراوان شود',
    'تن دیو از خون لاله باران شود',
  ],
  introFa:
    'ژرفای تاریک دژ الموت و غار دیو سپید آزمونی در برابر نسیان است. پر سیمرغ طلسم کوری را در دم می‌شکند، اما راه نبرد مستقیم هم همیشه باز است.',
  choices: [
    {
      id: 'burn_feather_break_blindness',
      labelFa: 'سوزاندن پر سیمرغ و شکستن طلسم کوری',
      summaryFa:
        'نیازمند نشان «پر سیمرغ»؛ پیروزی با حداقل خسارت، دریافت گرز گاوسر و تقویت چشمگیر قهرمانان و دفاع.',
      riskTier: 'sacred',
      requiredFlag: 'SIMORGH_FEATHER',
      lockedHintFa: 'برای گشودن این گزینه ابتدا آیین «سیمرغ و پر نورین» را به انجام برسان.',
      outcome: {
        energyDelta: -10,
        moraleDelta: 8,
        soulEssenceDelta: 30,
        heroPowerBonusRatio: 0.12,
        armyPowerBonusRatio: 0.08,
        advisorDeltas: { rostam: 1 },
        relicGranted: OX_HEAD_MACE_RELIC_ID,
        marksSolved: true,
        narrativeResultFa:
          'پرتو پر سیمرغ تاریکی غار را درید! دیو سپید از پای درآمد و گرز گاوسر به خزانه قهرمانان ایران‌شهر پیوست.',
        sealTrigger: 'victory',
      },
    },
    {
      id: 'direct_cave_assault',
      labelFa: 'نبرد مستقیم در تاریکی غار',
      summaryFa:
        'بی‌نیاز به پر سیمرغ اما پرهزینه‌تر؛ پیروزی سخت با افت انرژی و طلا، دریافت گرز گاوسر و بونوس پایدار رزم.',
      riskTier: 'measured',
      outcome: {
        goldDelta: -25,
        energyDelta: -35,
        moraleDelta: 4,
        soulEssenceDelta: 20,
        heroPowerBonusRatio: 0.08,
        armyPowerBonusRatio: 0.05,
        relicGranted: OX_HEAD_MACE_RELIC_ID,
        marksSolved: true,
        narrativeResultFa:
          'پهلوانان بی‌نور پر، با دلیری بر دیو سپید چیره شدند و گرز گاوسر را با رنج فراوان از غار برآوردند.',
        sealTrigger: 'victory',
      },
    },
    {
      id: 'yield_to_oblivion',
      labelFa: 'تسلیم به وسوسه آرامش نسیان',
      summaryFa:
        'گزینه پرخطر! پذیرش خاموشی، روحیه و منابع را می‌کاهد؛ نبرد حل نمی‌شود و باید دوباره بازگردی.',
      riskTier: 'reckless',
      outcome: {
        goldDelta: -15,
        energyDelta: -25,
        moraleDelta: -8,
        marksSolved: false,
        narrativeResultFa:
          'مه نسیان بر سپاه سایه افکند و بخشی از توان و روحیه از دست رفت؛ ایستادگی کن و دوباره به غار دیو بتاز.',
      },
    },
  ],
};

const KAVIAN_FLAG_ENCOUNTER: LiteraryEncounterDefinition = {
  id: KAVIAN_FLAG_PIECE_ID,
  narrativeCode: 'IR-12',
  act: 2,
  triggerMonumentId: 'persepolis',
  titleFa: 'دفتر درفش کاویانی',
  authorOrSourceFa: 'فردوسی (شاهنامه)',
  book: 'shahnameh',
  bookLabelFa: LITERARY_BOOK_META.shahnameh.labelFa,
  portraitId: 'ferdowsi',
  secondaryPortraitId: 'cyrus',
  isActivePlayable: true,
  coupletLines: [
    'چو کاوه برآورد چرم سپاه',
    'درخشید بر تارک تخت شاه',
  ],
  introFa:
    'بر پلکان تخت جمشید، پیمان مردم در چرم کاویانی یا زر مزدوران در ترازوست؛ این دوراهی چهره اتحاد و سپاه ایران‌شهر را دگرگون می‌کند.',
  choices: [
    {
      id: 'raise_peoples_kavian_flag',
      labelFa: 'برافراشتن درفش چرمی مردمی',
      summaryFa:
        'کسر ۱۵٪ طلای خزانه (با کف امن)؛ +۳۰٪ اتحاد شهرها، تقویت پایدار دفاع و ارتش، و +۱ هم‌سویی کوروش و رستم.',
      riskTier: 'sacred',
      outcome: {
        goldPercentDelta: -0.15,
        cityUnityBonusRatio: 0.3,
        armyPowerBonusRatio: 0.15,
        moraleDelta: 10,
        advisorDeltas: { cyrus: 1, rostam: 1 },
        marksSolved: true,
        narrativeResultFa:
          'درفش کاویانی در میان هلهله مردمان برافراشته شد؛ همبستگی ۵۰ شهر فزونی گرفت و سپاه دلگرم به نبرد ایستاد.',
        sealTrigger: 'victory',
      },
    },
    {
      id: 'hire_treasury_mercenaries',
      labelFa: 'استخدام مزدور با خزانه',
      summaryFa:
        'جهش فوری قدرت سپاه (+۱۸٪) بی‌کسر درصدی خزانه، اما افت پایدار اتحاد (-۱۰٪)، کاهش روحیه و -۱ هم‌سویی کوروش.',
      riskTier: 'reckless',
      outcome: {
        cityUnityBonusRatio: -0.1,
        armyPowerBonusRatio: 0.18,
        moraleDelta: -6,
        advisorDeltas: { cyrus: -1 },
        marksSolved: true,
        narrativeResultFa:
          'سپاه مزدوران صف آراست، اما نجوای بی‌اعتمادی در شهرها پیچید و پیوند مردم با دیوان سست شد.',
        sealTrigger: 'major_decision',
      },
    },
  ],
};

const JAM_CUP_ENCOUNTER: LiteraryEncounterDefinition = {
  id: JAM_CUP_PIECE_ID,
  narrativeCode: 'IR-18',
  act: 3,
  triggerMonumentId: 'adur_gushnasp',
  titleFa: 'جام جم — آیین کیخسرو',
  authorOrSourceFa: 'فردوسی (شاهنامه)',
  book: 'shahnameh',
  bookLabelFa: LITERARY_BOOK_META.shahnameh.labelFa,
  portraitId: 'khajeh_nasir',
  isActivePlayable: true,
  coupletLines: [
    'ببینید در جام گیتی‌نمای',
    'همه راز هفت اختران را به جای',
  ],
  introFa:
    'در کنار شعله آذرگشسب، جام گیتی‌نمای آماده زدودن مه تاریکی است. رصد ژرف انرژی مبدأ می‌برد، اما رازهای آسمان را آشکارتر می‌نماید.',
  choices: [
    {
      id: 'deep_galaxy_observation',
      labelFa: 'رصد عمیق نقشه کهکشان و زدودن مه',
      summaryFa:
        'کسر ۲۵٪ انرژی مبدأ (با کف امن)؛ آشکارسازی ۳ نشانه تازه، جهش ۱۸٪ پژوهش، جوهر روح و +۱ هم‌سویی خواجه نصیر.',
      riskTier: 'sacred',
      outcome: {
        energyPercentDelta: -0.25,
        revealedBeaconsDelta: 3,
        researchSpeedBonusRatio: 0.18,
        soulEssenceDelta: 25,
        advisorDeltas: { khajeh_nasir: 1 },
        marksSolved: true,
        narrativeResultFa:
          'پرده تاریکی از فراز سه نشانه کهکشانی کنار رفت و اخترشماران ایران‌شهر به جهشی بزرگ در دانش دست یافتند.',
        sealTrigger: 'discovery',
      },
    },
    {
      id: 'near_orbit_scan',
      labelFa: 'رصد محدود مدار نزدیک',
      summaryFa:
        'حفظ کامل انرژی مبدأ؛ آشکارسازی ۱ نشانه نزدیک و بونوس علمی متعادل (+۸٪ پژوهش).',
      riskTier: 'measured',
      outcome: {
        revealedBeaconsDelta: 1,
        researchSpeedBonusRatio: 0.08,
        marksSolved: true,
        narrativeResultFa:
          'بی‌آنکه انرژی مبدأ کاسته شود، یک نشانه نزدیک در مدار شهر آشکار گشت و دانش به آرامی بالید.',
        sealTrigger: 'discovery',
      },
    },
  ],
};

const MERCHANT_PLEA_ENCOUNTER: LiteraryEncounterDefinition = {
  id: MERCHANT_PLEA_PIECE_ID,
  narrativeCode: 'IR-08',
  act: 2,
  triggerMonumentId: 'grand_bazaar',
  titleFa: 'دادخواهی بازرگان',
  authorOrSourceFa: 'سعدی شیرازی (گلستان)',
  book: 'saadi',
  bookLabelFa: LITERARY_BOOK_META.saadi.labelFa,
  portraitId: 'saadi',
  secondaryPortraitId: 'cyrus',
  isActivePlayable: true,
  coupletLines: [
    'مکن تکیه بر ملک دنیا و مال',
    'که گیتی نماند بر یک حال',
  ],
  introFa:
    'سردار پیروز جبهه مرز، بار یک بازرگان خرده‌پا را به نام «مالیات جنگ» مصادره کرده؛ بازار در سکوتی سنگین منتظر حکم توست.',
  choices: [
    {
      id: 'condemn_commander_justice',
      labelFa: 'محکوم کردن سردار',
      summaryFa:
        '+۲۵٪ رونق تجارت و درآمد بازار، −۱۰٪ روحیه و قدرت سپاه (با کف امن)، +۱ هم‌سویی کوروش و −۱ هم‌سویی رستم.',
      riskTier: 'sacred',
      outcome: {
        marketTradeBonusRatio: 0.25,
        armyPowerBonusRatio: -0.1,
        moraleDelta: -4,
        advisorDeltas: { cyrus: 1, rostam: -1 },
        marksSolved: true,
        narrativeResultFa:
          'حکم عدل صادر شد؛ فانوس‌های بازار به نشانه اعتماد روشن گردید و تجارت جان تازه گرفت، اما دلخوری سرداران مرز روحیه سپاه را اندکی کاست.',
        sealTrigger: 'major_decision',
      },
    },
    {
      id: 'overlook_for_security',
      labelFa: 'چشم‌پوشی به نام امنیت',
      summaryFa:
        '+۱۵٪ قدرت نظامی سپاه، −۲۰٪ درآمد بازار (با کف امن)، +۱ هم‌سویی رستم و −۱ هم‌سویی کوروش.',
      riskTier: 'reckless',
      outcome: {
        armyPowerBonusRatio: 0.15,
        marketTradeBonusRatio: -0.2,
        advisorDeltas: { rostam: 1, cyrus: -1 },
        marksSolved: true,
        narrativeResultFa:
          'سکوت دیوان دل سپاه را استوارتر کرد، اما سایه بی‌اعتمادی بر حجره‌ها افتاد و رونق بازار برای مدتی فرو نشست.',
        sealTrigger: 'major_decision',
      },
    },
  ],
};

const WINTER_REFUGE_ENCOUNTER: LiteraryEncounterDefinition = {
  id: WINTER_REFUGE_PIECE_ID,
  narrativeCode: 'IR-03',
  act: 1,
  triggerMonumentId: 'traditional_icehouse',
  titleFa: 'پناه مسافر در شب زمستان',
  authorOrSourceFa: 'سعدی شیرازی (بوستان)',
  book: 'saadi',
  bookLabelFa: LITERARY_BOOK_META.saadi.labelFa,
  portraitId: 'saadi',
  isActivePlayable: true,
  coupletLines: [
    'توانگر خود آن است در روز سخت',
    'که دست کسان گیرد از نیکبخت',
  ],
  introFa:
    'سرمای ناگهانی البرز کاروان شهر همسایه را پشت دروازه زمین‌گیر کرده؛ گشودن دروازه ذخیره هیزم و یخچال را کم می‌کند.',
  choices: [
    {
      id: 'shelter_winter_caravan',
      labelFa: 'پناه دادن به کاروان',
      summaryFa:
        '−۱۵٪ منابع غذایی و خزانه (با کف امن)؛ +۲۵٪ دیپلماسی و اعتبار با ۵۰ شهر، تقویت روحیه و +۱ هم‌سویی کوروش.',
      riskTier: 'sacred',
      outcome: {
        goldPercentDelta: -0.15,
        energyPercentDelta: -0.15,
        diplomacyReputationBonusRatio: 0.25,
        moraleDelta: 8,
        advisorDeltas: { cyrus: 1 },
        marksSolved: true,
        narrativeResultFa:
          'آتش گرم یخچال و مهمان‌سرا جان کاروان را نجات داد؛ آوازه جوانمردی ایران‌شهر در میان ۵۰ شهر پیچید و پیوندها استوارتر شد.',
        sealTrigger: 'major_decision',
      },
    },
    {
      id: 'close_winter_gates',
      labelFa: 'بستن دروازه',
      summaryFa:
        'حفظ کامل منابع ذخیره شهر، اما −۲۰٪ اعتبار دیپلماتیک میان شهرها (با کف امن) و −۱ هم‌سویی کوروش.',
      riskTier: 'reckless',
      outcome: {
        diplomacyReputationBonusRatio: -0.2,
        moraleDelta: -4,
        advisorDeltas: { cyrus: -1 },
        marksSolved: true,
        narrativeResultFa:
          'ذخایر شهر دست‌نخورده ماند، اما بستن دروازه در شب بوران نام ایران‌شهر را نزد همسایگان کم‌رنگ کرد و دل‌ها را آزرد.',
        sealTrigger: 'major_decision',
      },
    },
  ],
};

const BANI_ADAM_ENCOUNTER: LiteraryEncounterDefinition = {
  id: BANI_ADAM_PIECE_ID,
  narrativeCode: 'IR-09',
  act: 2,
  triggerMonumentId: 'khaju_bridge',
  titleFa: 'آیین بنی‌آدم — وحدت شهرها',
  authorOrSourceFa: 'سعدی شیرازی (گلستان)',
  book: 'saadi',
  bookLabelFa: LITERARY_BOOK_META.saadi.labelFa,
  portraitId: 'saadi',
  secondaryPortraitId: 'cyrus',
  isActivePlayable: true,
  coupletLines: [
    'بنی آدم اعضای یک پیکرند',
    'که در آفرینش ز یک گوهرند',
  ],
  introFa:
    'سیلاب رودخانه حیات محله‌های شرقی را ویران کرده؛ ثروتمندان غرب پل حاضر به تقسیم سنگ و آجر نیستند.',
  choices: [
    {
      id: 'decree_mandatory_solidarity',
      labelFa: 'فرمان همبستگی اجباری',
      summaryFa:
        'بازسازی سریع پل و شرق (+۲۵٪ وحدت ۵۰ شهر و تقویت روحیه عمومی)، −۱۵٪ رضایت اشراف و درآمد مالیاتی کوتاه‌مدت (با کف امن) و +۱ هم‌سویی کوروش.',
      riskTier: 'sacred',
      outcome: {
        cityUnityBonusRatio: 0.25,
        taxRevenueBonusRatio: -0.15,
        moraleDelta: 8,
        advisorDeltas: { cyrus: 1 },
        marksSolved: true,
        narrativeResultFa:
          'سنگ و آجر از دو سوی پل گرد آمد و شرق شهر جان دوباره گرفت؛ پیمان همبستگی در ۵۰ شهر استوار شد و مردم با دلگرمی به فردا می‌نگرند.',
        sealTrigger: 'major_decision',
      },
    },
    {
      id: 'leave_to_free_market',
      labelFa: 'واگذاری به بازار آزاد',
      summaryFa:
        'حفظ رضایت اشراف و خزانه، اما +۲۵٪ تنش و احتمال شورش اجتماعی (کاهش پایداری روحیه با کف امن) و −۱ هم‌سویی کوروش.',
      riskTier: 'reckless',
      outcome: {
        cityUnityBonusRatio: -0.15,
        socialUnrestRatio: 0.25,
        moraleDelta: -8,
        advisorDeltas: { cyrus: -1 },
        marksSolved: true,
        narrativeResultFa:
          'خزانه اشراف دست‌نخورده ماند، اما خشم از نابرابری در کوچه‌های شرقی زبانه کشید و تنش اجتماعی بر آرامش شهر سایه انداخت.',
        sealTrigger: 'major_decision',
      },
    },
  ],
};

const HONEST_MINISTER_ENCOUNTER: LiteraryEncounterDefinition = {
  id: HONEST_MINISTER_PIECE_ID,
  narrativeCode: 'IR-10',
  act: 2,
  triggerMonumentId: 'ctesiphon_arch',
  titleFa: 'انتخاب وزیر پاکدست',
  authorOrSourceFa: 'سعدی شیرازی (گلستان)',
  book: 'saadi',
  bookLabelFa: LITERARY_BOOK_META.saadi.labelFa,
  portraitId: 'saadi',
  secondaryPortraitId: 'cyrus',
  isActivePlayable: true,
  coupletLines: [
    'به دست آر دل را که مرغ رمیده',
    'نبندد کس اندر قفس پر کشیده',
  ],
  introFa:
    'خزانه برای نبردهای پیش رو خالی است. دو گزینه روی میز است: وزیری سخت‌گیر و پاکدست، یا سوداگری که وعده طلای سریع می‌دهد.',
  choices: [
    {
      id: 'appoint_honest_minister',
      labelFa: 'انتصاب وزیر پاکدست',
      summaryFa:
        '−۱۰٪ درآمد کوتاه‌مدت (با کف امن)، مصونیت در برابر فساد (−۶۰٪ هدررفت خزانه و تقویت حکمرانی) و +۱ هم‌سویی کوروش.',
      riskTier: 'sacred',
      outcome: {
        taxRevenueBonusRatio: -0.1,
        corruptionImmunityGranted: true,
        corruptionShieldRatio: 0.6,
        moraleDelta: 4,
        advisorDeltas: { cyrus: 1 },
        marksSolved: true,
        narrativeResultFa:
          'مهر دیوان به دست کارگزاری پاکدست سپرده شد؛ دست سوداگران از خزانه کوتاه گردید و اعتماد به تالار شورا ریشه دواند.',
        sealTrigger: 'major_decision',
      },
    },
    {
      id: 'appoint_corrupt_vizier',
      labelFa: 'انتصاب وزیر سوداگر',
      summaryFa:
        '+۳۵٪ طلای فوری در خزانه، اما سایه خیانت در دربار (کاهش دفاع در نبرد دژ دیو سپید) و −۱ هم‌سویی کوروش.',
      riskTier: 'reckless',
      outcome: {
        goldPercentDelta: 0.35,
        setsFlags: ['CORRUPT_VIZIER'],
        advisorDeltas: { cyrus: -1 },
        marksSolved: true,
        narrativeResultFa:
          'طلای فوری خزانه را پر کرد، اما نجوای دسیسه در راهروهای طاق کسری پیچید؛ این تصمیم در نبرد تاریک پیش رو گران تمام خواهد شد.',
        sealTrigger: 'major_decision',
      },
    },
  ],
};

const FAMINE_WISDOM_ENCOUNTER: LiteraryEncounterDefinition = {
  id: FAMINE_WISDOM_PIECE_ID,
  narrativeCode: 'IR-02',
  act: 1,
  triggerMonumentId: 'shushtar_watermills',
  titleFa: 'تدبیر در سال قحطی',
  authorOrSourceFa: 'سعدی شیرازی (بوستان)',
  book: 'saadi',
  bookLabelFa: LITERARY_BOOK_META.saadi.labelFa,
  portraitId: 'saadi',
  secondaryPortraitId: 'master_architect',
  isActivePlayable: true,
  coupletLines: [
    'چو خواهی که نامت بود جاوید',
    'به بخشش میازار دل ناامید',
  ],
  introFa:
    'آب رودخانه کدر شده و انبارهای جنوب خالی است. بازرگانان قیمت گندم را سه برابر کرده‌اند و شهر در آستانه شورش است.',
  choices: [
    {
      id: 'open_royal_granaries',
      labelFa: 'گشودن انبار حکومتی',
      summaryFa:
        '−۳۰٪ طلای خزانه (با کف امن)، مهار کامل قحطی، جهش وفاداری و روحیه شهروندان (+۱۰٪ همبستگی) و +۱ هم‌سویی کوروش.',
      riskTier: 'sacred',
      outcome: {
        goldPercentDelta: -0.3,
        famineReliefGranted: true,
        famineProtectionRatio: 1,
        cityUnityBonusRatio: 0.1,
        moraleDelta: 10,
        advisorDeltas: { cyrus: 1 },
        marksSolved: true,
        narrativeResultFa:
          'دروازه انبارهای شاهی گشوده شد و نان گرم بر سفره خانواده‌ها نشست؛ قحطی در دم مهار شد و وفاداری مردمان به اوج رسید.',
        sealTrigger: 'major_decision',
      },
    },
    {
      id: 'tax_grain_hoarders',
      labelFa: 'مالیات سنگین بر محتکران',
      summaryFa:
        '+۲۰٪ طلای خزانه، اما +۱۵٪ تنش در اصناف (کاهش موقت بازدهی بازار و تجارت با کف امن) و −۱ هم‌سویی کوروش.',
      riskTier: 'reckless',
      outcome: {
        goldPercentDelta: 0.2,
        marketTradeBonusRatio: -0.15,
        socialUnrestRatio: 0.15,
        advisorDeltas: { cyrus: -1 },
        marksSolved: true,
        narrativeResultFa:
          'جریمه محتکران خزانه را تقویت کرد، اما حجره‌داران و اصناف دلسرد شدند و گردونه تجارت در بازار کندتر چرخید.',
        sealTrigger: 'major_decision',
      },
    },
  ],
};

const ELEPHANT_IN_DARK_ENCOUNTER: LiteraryEncounterDefinition = {
  id: ELEPHANT_IN_DARK_PIECE_ID,
  narrativeCode: 'IR-16',
  act: 3,
  triggerMonumentId: 'gundishapur_academy',
  titleFa: 'فیل در تاریکی',
  authorOrSourceFa: 'مولانا (مثنوی معنوی)',
  book: 'rumi',
  bookLabelFa: LITERARY_BOOK_META.rumi.labelFa,
  portraitId: 'rumi',
  secondaryPortraitId: 'khajeh_nasir',
  isActivePlayable: true,
  coupletLines: [
    'ای بسا هندو و ترک هم‌زبان',
    'ای بسا دو ترک چون بیگانگان',
  ],
  introFa:
    'دانشمندان، پهلوانان و عارفان بر سر ماهیت «انرژی مبدأ» به جان هم افتاده‌اند؛ هر گروه بخشی از چرخه ۴ مکتب را حقیقت مطلق می‌داند.',
  choices: [
    {
      id: 'unify_schools_in_hall',
      labelFa: 'ادغام سه مکتب در تالار واحد',
      summaryFa:
        '+۲۰٪ سرعت پژوهش و کشف قوانین دائو، −۱۰٪ سرعت تولید کوتاه‌مدت (با کف امن) و +۱ هم‌سویی خواجه نصیر.',
      riskTier: 'sacred',
      outcome: {
        researchSpeedBonusRatio: 0.2,
        productionSpeedBonusRatio: -0.1,
        advisorDeltas: { khajeh_nasir: 1 },
        marksSolved: true,
        narrativeResultFa:
          'فانوس‌های سه مکتب در تالار واحد کنار هم نهاده شد؛ پرتو کامل حقیقت بر قوانین دائو تابید، هرچند گردونه تولید اندکی کندتر چرخید.',
        sealTrigger: 'discovery',
      },
    },
    {
      id: 'favor_single_school',
      labelFa: 'برتری دادن به یک مکتب',
      summaryFa:
        '+۲۵٪ قدرت تخصصی (تقویت متمرکز پژوهش و توان رزمی)، آسیب‌پذیری در برابر مکتب رقیب (−۱۰٪ پایداری دفاعی با کف امن) و −۱ هم‌سویی خواجه نصیر.',
      riskTier: 'reckless',
      outcome: {
        specializedPowerBonusRatio: 0.25,
        defenseVulnerabilityRatio: 0.1,
        advisorDeltas: { khajeh_nasir: -1 },
        marksSolved: true,
        narrativeResultFa:
          'یک مکتب پرچم برتری افراشت و شتابی متمرکز پدید آورد، اما دلخوری مکاتب رقیب شکافی ملایم در صف دفاعی شهر گشود.',
        sealTrigger: 'major_decision',
      },
    },
  ],
};

const LUMINOUS_REEDBED_ENCOUNTER: LiteraryEncounterDefinition = {
  id: LUMINOUS_REEDBED_PIECE_ID,
  narrativeCode: 'IR-07',
  act: 1,
  triggerMonumentId: 'ancestral_mausoleum',
  titleFa: 'نیستان نورانی و باززایی',
  authorOrSourceFa: 'مولانا (مثنوی معنوی)',
  book: 'rumi',
  bookLabelFa: LITERARY_BOOK_META.rumi.labelFa,
  portraitId: 'rumi',
  isActivePlayable: true,
  coupletLines: [
    'بشنو از نی چون حکایت می‌کند',
    'از جدایی‌ها شکایت می‌کند',
  ],
  introFa:
    'نخستین نسل ساکنان سیاره چشم از جهان فروبسته‌اند؛ اندوه مرگ کارگاه‌ها را نیمه‌تعطیل کرده و سایه نسیان در قبرستان می‌خزد.',
  choices: [
    {
      id: 'hold_reincarnation_rite',
      labelFa: 'برپایی آیین باززایی ارواح',
      summaryFa:
        'هزینه جزئی انرژی و خزانه (با کف امن)؛ +۲۰٪ سرعت احیای روح، +۱۰٪ تولید جوهر روح، عرفان و آرامش شهر.',
      riskTier: 'sacred',
      outcome: {
        energyPercentDelta: -0.08,
        goldPercentDelta: -0.05,
        reincarnationSpeedBonusRatio: 0.2,
        soulEssenceBonusRatio: 0.1,
        daoHallGrowthBonusRatio: 0.1,
        moraleDelta: 6,
        marksSolved: true,
        narrativeResultFa:
          'نوای نی بر آرامگاه نیاکان پیچید؛ نیستان نورانی گشوده شد، جوهر روح فزونی یافت و آرامش به دل شهروندان بازگشت.',
        sealTrigger: 'major_decision',
      },
    },
    {
      id: 'focus_on_living_labor',
      labelFa: 'تمرکز بر کار زنده',
      summaryFa:
        '+۱۵٪ بهره‌وری تولید کارگاه‌ها، اما −۱۰٪ رشد کندتر تالار قوانین و عرفان (با کف امن).',
      riskTier: 'measured',
      outcome: {
        productionSpeedBonusRatio: 0.15,
        daoHallGrowthBonusRatio: -0.1,
        moraleDelta: -2,
        marksSolved: true,
        narrativeResultFa:
          'چرخ کارگاه‌ها با شتاب بیشتر به گردش درآمد و تولید جان گرفت، اما شعله تأمل در تالار قوانین و عرفان آرام‌تر می‌سوزد.',
        sealTrigger: 'major_decision',
      },
    },
  ],
};

const PARROT_AND_MERCHANT_ENCOUNTER: LiteraryEncounterDefinition = {
  id: PARROT_AND_MERCHANT_PIECE_ID,
  narrativeCode: 'IR-17',
  act: 3,
  triggerMonumentId: 'historic_watchtowers',
  titleFa: 'طوطی و بازرگان',
  authorOrSourceFa: 'مولانا (مثنوی معنوی)',
  book: 'rumi',
  bookLabelFa: LITERARY_BOOK_META.rumi.labelFa,
  portraitId: 'rumi',
  secondaryPortraitId: 'khajeh_nasir',
  isActivePlayable: true,
  coupletLines: [
    'ای طوطی قفسی باز رها شو',
    'ز زندان تن خاکی جدا شو',
  ],
  introFa:
    'سیگنال یک سیاره علمی رقیب در مدار ایران‌شهر رصد شده؛ برای رهایی از قفس محاصره، باید تظاهر به سقوط کرد یا تمام کارت‌ها را رو کرد؟',
  choices: [
    {
      id: 'feign_silence_ploy',
      labelFa: 'تظاهر به خاموشی / فریب طوطی',
      summaryFa:
        'فریب ناوگان رقیب و کشف فناوری کمیاب (+۲۰٪ شتاب اکتشاف و فناوری، +۱۲٪ برتری تاکتیکی، هزینه جزئی استتار با کف امن و +۱ هم‌سویی خواجه نصیر).',
      riskTier: 'sacred',
      outcome: {
        goldPercentDelta: -0.05,
        energyPercentDelta: -0.06,
        researchSpeedBonusRatio: 0.2,
        tacticalAdvantageBonusRatio: 0.12,
        advisorDeltas: { khajeh_nasir: 1 },
        marksSolved: true,
        narrativeResultFa:
          'برج‌های دیده‌بانی فروغ خود را فرو نشاندند و ناوگان رقیب فریب خورد؛ در لحظه غافلگیری، فناوری کمیاب به دست آمد و برتری تاکتیکی تثبیت شد.',
        sealTrigger: 'discovery',
      },
    },
    {
      id: 'display_full_splendor',
      labelFa: 'نمایش تمام شکوه سیاره',
      summaryFa:
        'بازدارندگی دیپلماتیک (+۲۰٪ اعتبار دیپلماتیک و +۱ هم‌سویی کوروش)، اما لو رفتن نقاط ضعف دفاعی (−۱۵٪ پایداری دفاعی موقت با کف امن و −۱ هم‌سویی رستم).',
      riskTier: 'reckless',
      outcome: {
        diplomacyReputationBonusRatio: 0.2,
        defenseVulnerabilityRatio: 0.15,
        advisorDeltas: { cyrus: 1, rostam: -1 },
        marksSolved: true,
        narrativeResultFa:
          'شکوه فانوس‌ها و سازه‌های ایران‌شهر در مدار درخشید و آوازه آن همسایگان را خیره کرد، اما بخشی از آرایش دفاعی در نگاه رقیبان آشکار گشت.',
        sealTrigger: 'major_decision',
      },
    },
  ],
};

const LADDER_OF_HEAVEN_ENCOUNTER: LiteraryEncounterDefinition = {
  id: LADDER_OF_HEAVEN_PIECE_ID,
  narrativeCode: 'IR-19',
  act: 3,
  triggerMonumentId: 'maragheh_observatory',
  titleFa: 'نردبان آسمان',
  authorOrSourceFa: 'مولانا (مثنوی معنوی)',
  book: 'rumi',
  bookLabelFa: LITERARY_BOOK_META.rumi.labelFa,
  portraitId: 'rumi',
  secondaryPortraitId: 'khajeh_nasir',
  isActivePlayable: true,
  coupletLines: [
    'نردبان این جهان ما و منی است',
    'عاقبت این نردبان افتادنی است',
  ],
  introFa:
    'محاسبات خواجه نصیر کامل شده؛ نخستین ابرسازه معلق و لنگرگاه سفینه‌ها آماده صعود است، اما گرانش سیاره در آستانه ناپایداری است.',
  choices: [
    {
      id: 'gradual_balanced_ascent',
      labelFa: 'صعود تدریجی با تعادل اقلیمی',
      summaryFa:
        'ساخت امن شهر معلق و تقویت پایدار شتاب تکامل مرحله ۶ / پژوهش فضایی (+۱۸٪، با مصرف متعادل انرژی و خزانه با کف امن، +۴ روحیه و +۱ هم‌سویی خواجه نصیر).',
      riskTier: 'sacred',
      outcome: {
        energyPercentDelta: -0.08,
        goldPercentDelta: -0.06,
        spaceAscensionBonusRatio: 0.18,
        moraleDelta: 4,
        advisorDeltas: { khajeh_nasir: 1 },
        marksSolved: true,
        narrativeResultFa:
          'لنگرگاه ستارگان با تراز اقلیمی گام‌به‌گام به مدار پیوست؛ تعادل گرانش پایدار ماند و راه عصر ستارگان هموار گردید.',
        sealTrigger: 'victory',
      },
    },
    {
      id: 'immediate_fleet_launch',
      labelFa: 'پرتاب فوری ناوگان',
      summaryFa:
        'ورود سریع‌تر به عصر ستارگان (+۳۰٪ شتاب صعود و فناوری فضایی)، اما بحران کوتاه زمین‌لرزه (افت موقت روحیه و انرژی با کف امن و −۱ هم‌سویی خواجه نصیر).',
      riskTier: 'reckless',
      outcome: {
        energyPercentDelta: -0.1,
        spaceAscensionBonusRatio: 0.3,
        earthquakeShockRatio: 0.15,
        moraleDelta: -6,
        advisorDeltas: { khajeh_nasir: -1 },
        marksSolved: true,
        narrativeResultFa:
          'ناوگان با شتابی حیرت‌انگیز به آسمان برخاست و دروازه ستارگان زودتر گشوده شد، اما لرزه‌ای کوتاه آرامش و منابع شهر را تکان داد.',
        sealTrigger: 'major_decision',
      },
    },
  ],
};

const TAMED_PIGEONS_ENCOUNTER: LiteraryEncounterDefinition = {
  id: TAMED_PIGEONS_PIECE_ID,
  narrativeCode: 'IR-05',
  act: 1,
  triggerMonumentId: 'pasargadae_garden',
  titleFa: 'کبوتران مطوقه',
  authorOrSourceFa: 'کلیله و دمنه',
  book: 'kalila',
  bookLabelFa: LITERARY_BOOK_META.kalila.labelFa,
  portraitId: 'rostam',
  secondaryPortraitId: 'cyrus',
  isActivePlayable: true,
  coupletLines: [
    'چو اتحاد بود کارها راست شود',
    'هر چه دشوار بود آسان شود',
  ],
  introFa:
    'سه روستای حاشیه در دام راهزنان افتاده‌اند؛ هر روستا می‌خواهد دیگری هزینه باج را بدهد و هیچ‌کس همراه نمی‌شود.',
  choices: [
    {
      id: 'united_flight_pact',
      labelFa: 'پیمان پرواز هم‌زمان',
      summaryFa:
        'پرداخت هزینه هماهنگی از خزانه (با کف امن)؛ تولد نخستین پیمان ۵۰ شهر (+۲۲٪ قدرت دفاع گروهی/هماهنگی یگان‌ها و شتاب اتحاد شهرها) و +۱ هم‌سویی کوروش و رستم.',
      riskTier: 'sacred',
      outcome: {
        goldPercentDelta: -0.12,
        groupDefenseBonusRatio: 0.22,
        cityUnityBonusRatio: 0.15,
        moraleDelta: 6,
        advisorDeltas: { cyrus: 1, rostam: 1 },
        marksSolved: true,
        narrativeResultFa:
          'هر سه روستا هم‌زمان برخاستند و دام راهزنان گسسته شد؛ نخستین پیمان ۵۰ شهر شکل گرفت و هماهنگی یگان‌های دفاعی جهش چشمگیری یافت.',
        sealTrigger: 'major_decision',
      },
    },
    {
      id: 'ransom_single_village',
      labelFa: 'خریدن آزادی یک روستا',
      summaryFa:
        'نجات سریع با هزینه کمتر از خزانه (با کف امن)، اما افزایش اختلاف داخلی (−۱۲٪ پایداری اتحاد و روحیه) و −۱ هم‌سویی کوروش.',
      riskTier: 'reckless',
      outcome: {
        goldPercentDelta: -0.05,
        cityUnityBonusRatio: -0.12,
        internalDiscordRatio: 0.12,
        moraleDelta: -5,
        advisorDeltas: { cyrus: -1 },
        marksSolved: true,
        narrativeResultFa:
          'یک روستا با بهای اندک آزاد شد، اما دو روستای دیگر دلسرد شدند و اختلاف داخلی بر اتحاد و روحیه شهرها سایه انداخت.',
        sealTrigger: 'major_decision',
      },
    },
  ],
};

const LION_AND_OX_ENCOUNTER: LiteraryEncounterDefinition = {
  id: LION_AND_OX_PIECE_ID,
  narrativeCode: 'IR-11',
  act: 2,
  triggerMonumentId: 'bistoon_inscription',
  titleFa: 'شیر و گاو — آزمون سیاست',
  authorOrSourceFa: 'کلیله و دمنه',
  book: 'kalila',
  bookLabelFa: LITERARY_BOOK_META.kalila.labelFa,
  portraitId: 'cyrus',
  secondaryPortraitId: 'rostam',
  isActivePlayable: true,
  coupletLines: [
    'مکن اعتماد بر سخن‌چین دور',
    'که آتش زند در سراسر حضور',
  ],
  introFa:
    'زمزمه شورش نزدیک‌ترین سردار در دربار پیچیده و مدرکی نیست. ناگهان در آسمان شب بیستون، کاوشگر نقره‌ای یک سیاره علمی رقیب بی‌صدا عبور می‌کند و محو می‌شود.',
  choices: [
    {
      id: 'public_inquiry_patience',
      labelFa: 'بازجویی علنی و صبر',
      summaryFa:
        'حفظ اعتماد سردار (کاهش ۵۰٪ آسیب خوان اول در هفت‌خوان رستم)، ریسک موقت −۵٪ امنیت و دفاع (با کف امن) و +۱ هم‌سویی کوروش.',
      riskTier: 'sacred',
      outcome: {
        internalSecurityBonusRatio: -0.05,
        moraleDelta: 2,
        setsFlags: ['SARDAR_TRUSTED'],
        advisorDeltas: { cyrus: 1 },
        marksSolved: true,
        narrativeResultFa:
          'دربار به صبر و داوری علنی ایستاد؛ بی‌گناهی سردار آشکار شد و پیمان وفاداری او سپری برای خوان اول خواهد بود، هرچند مراقبت امنیتی موقتاً کاهش یافت.',
        sealTrigger: 'major_decision',
      },
    },
    {
      id: 'preemptive_sardar_purge',
      labelFa: 'برکناری پیشگیرانه',
      summaryFa:
        'رفع فوری خطر توطئه دربار، اما −۲۰٪ روحیه و توان سپاه (با کف امن)، افزایش ریسک تلفات در هفت‌خوان رستم و −۱ هم‌سویی رستم.',
      riskTier: 'reckless',
      outcome: {
        internalSecurityBonusRatio: 0.1,
        armyMoraleModifierRatio: -0.2,
        moraleDelta: -6,
        setsFlags: ['SARDAR_PURGED'],
        advisorDeltas: { rostam: -1 },
        marksSolved: true,
        narrativeResultFa:
          'خطر توطئه در دم خنثی شد، اما برکناری سردار دل سپاه را لرزاند و فقدان فرمانده کارآزموده در هفت‌خوان گران تمام خواهد شد.',
        sealTrigger: 'major_decision',
      },
    },
  ],
};

const CROW_AND_PARTRIDGE_ENCOUNTER: LiteraryEncounterDefinition = {
  id: CROW_AND_PARTRIDGE_PIECE_ID,
  narrativeCode: 'IR-04',
  act: 1,
  triggerMonumentId: 'yazd_windcatchers',
  titleFa: 'زاغ و کبک',
  authorOrSourceFa: 'کلیله و دمنه',
  book: 'kalila',
  bookLabelFa: LITERARY_BOOK_META.kalila.labelFa,
  portraitId: 'master_architect',
  isActivePlayable: true,
  coupletLines: [
    'هر که خواهد رود راه دیگران',
    'گم کند راه خویش در میان',
  ],
  introFa:
    'معماران تازه‌به‌دوران‌رسیده می‌خواهند به‌جای بادگیر بومی، برج‌های تجملی شهرهای بیگانه را تقلید کنند؛ باد کویر سقفشان را برده!',
  choices: [
    {
      id: 'return_to_native_windcatchers',
      labelFa: 'بازگشت به بادگیر بومی',
      summaryFa:
        '+۱۵٪ پایداری اقلیم و بهره‌وری معادن و کارگران، −۱۰٪ طلا از خزانه (با کف امن) و +۱ هم‌سویی خواجه نصیر.',
      riskTier: 'sacred',
      outcome: {
        goldPercentDelta: -0.1,
        climateStabilityBonusRatio: 0.15,
        miningEfficiencyBonusRatio: 0.15,
        moraleDelta: 4,
        advisorDeltas: { khajeh_nasir: 1 },
        marksSolved: true,
        narrativeResultFa:
          'بادگیرهای خشتی بر بام شهرها دوباره افراشته شد؛ نسیم خنک کویر به معادن و کارگاه‌ها جان داد و همت کارگران فزونی گرفت.',
        sealTrigger: 'major_decision',
      },
    },
    {
      id: 'continue_foreign_imitation',
      labelFa: 'ادامه تقلید برای پرستیژ',
      summaryFa:
        '+۱۰٪ شکوه ظاهری و اعتبار کوتاه‌مدت، اما −۲۰٪ کارایی در گرما و بهره‌وری تولید (با کف امن) و −۱ هم‌سویی خواجه نصیر.',
      riskTier: 'reckless',
      outcome: {
        shortTermPrestigeBonusRatio: 0.1,
        miningEfficiencyBonusRatio: -0.2,
        moraleDelta: -2,
        advisorDeltas: { khajeh_nasir: -1 },
        marksSolved: true,
        narrativeResultFa:
          'برج‌های پرزرق‌وبرق چشم رهگذران را خیره کرد، اما در گرمای سوزان کویر تاب نیاوردند و بهره‌وری کارگران و معادن افت کرد.',
        sealTrigger: 'major_decision',
      },
    },
  ],
};

const FOX_AND_ROOSTER_ENCOUNTER: LiteraryEncounterDefinition = {
  id: FOX_AND_ROOSTER_PIECE_ID,
  narrativeCode: 'IR-06',
  act: 1,
  triggerMonumentId: 'shah_abbasi_caravanserai',
  titleFa: 'روباه و خروس',
  authorOrSourceFa: 'کلیله و دمنه',
  book: 'kalila',
  bookLabelFa: LITERARY_BOOK_META.kalila.labelFa,
  portraitId: 'rostam',
  secondaryPortraitId: 'cyrus',
  isActivePlayable: true,
  coupletLines: [
    'فریبنده را مده گوش نیاز',
    'که آخر پشیمانی آید به باز',
  ],
  introFa:
    'فرستاده‌ی چرب‌زبان شهر همسایه با هدایای رنگین آمده و از «صلح ابدی» می‌گوید، اما جاسوسان از لشکر پنهانش در تنگه خبر می‌دهند.',
  choices: [
    {
      id: 'spring_counter_ambush',
      labelFa: 'بازی در زمین خودش (تله متقابل)',
      summaryFa:
        'شکست غافلگیرانه دشمن و پاک‌سازی جاسوسان بازار سیاه (+۲۰٪ دفاع و ضدجاسوسی)، −۱۰٪ دیپلماسی (با کف امن) و +۱ هم‌سویی رستم.',
      riskTier: 'measured',
      outcome: {
        counterEspionageDefenseBonusRatio: 0.2,
        diplomacyReputationBonusRatio: -0.1,
        moraleDelta: 4,
        advisorDeltas: { rostam: 1 },
        marksSolved: true,
        narrativeResultFa:
          'سپاه پنهان در تنگه غافلگیر شد و جاسوسان بازار سیاه از شهر رانده شدند؛ توان دفاعی و ضدجاسوسی بالا رفت، هرچند گفت‌وگوی دیپلماتیک اندکی سرد گردید.',
        sealTrigger: 'major_decision',
      },
    },
    {
      id: 'polite_refusal_fortify',
      labelFa: 'رد مؤدبانه و تقویت مرز',
      summaryFa:
        'پرداخت هزینه دفاعی از خزانه (−۱۲٪ طلا با کف امن)، حفظ کامل اعتبار دیپلماتیک، تقویت پایدار دفاع مرزی (+۱۲٪) و +۱ هم‌سویی کوروش.',
      riskTier: 'sacred',
      outcome: {
        goldPercentDelta: -0.12,
        counterEspionageDefenseBonusRatio: 0.12,
        moraleDelta: 2,
        advisorDeltas: { cyrus: 1 },
        marksSolved: true,
        narrativeResultFa:
          'فرستاده با احترام روانه شد و باروهای مرز در سکوت استوار گردید؛ اعتبار ایران‌شهر نزد همسایگان دست‌نخورده ماند و امنیت پایدار شد.',
        sealTrigger: 'major_decision',
      },
    },
  ],
};

const SECRET_CASKETS_ENCOUNTER: LiteraryEncounterDefinition = {
  id: SECRET_CASKETS_PIECE_ID,
  narrativeCode: 'IR-14',
  act: 2,
  triggerMonumentId: 'bam_citadel',
  titleFa: 'بازرگان و صندوقچه‌های راز',
  authorOrSourceFa: 'کلیله و دمنه',
  book: 'kalila',
  bookLabelFa: LITERARY_BOOK_META.kalila.labelFa,
  portraitId: 'hafez',
  secondaryPortraitId: 'khajeh_nasir',
  isActivePlayable: true,
  coupletLines: [
    'گنج دانش به از سیم و زر است',
    'که گوهر خرد تاج سر است',
  ],
  introFa:
    'از طبقه چهارم جهنم دو صندوقچه بیرون کشیده‌اند؛ یکی طلای برق‌زن نسیان، دیگری لوح دائو. حافظ لبخند می‌زند: «معمار! طمع زر حتی روباه قصه‌ها را هم در تله انداخته؛ ببین کدامش به کارت می‌آید.»',
  choices: [
    {
      id: 'open_dao_tablet_casket',
      labelFa: 'گشودن لوح دائو',
      summaryFa:
        'کشف فناوری کهن و +۲۰٪ شتاب پژوهش و هم‌افزایی دائو، تحریک موج کوتاه تنش دشمن (−۸٪ دفاع موقت با کف امن) و +۱ هم‌سویی خواجه نصیر.',
      riskTier: 'sacred',
      outcome: {
        daoTabletResearchBonusRatio: 0.2,
        defenseVulnerabilityRatio: 0.08,
        soulEssenceDelta: 20,
        moraleDelta: 4,
        advisorDeltas: { khajeh_nasir: 1 },
        marksSolved: true,
        narrativeResultFa:
          'قفل لوح دائو شکسته شد و پرتو فناوری کهن در تالار خرد درخشید؛ پژوهش شتاب گرفت، هرچند موجی کوتاه از تنش بر مرزهای ارگ سایه انداخت.',
        sealTrigger: 'discovery',
      },
    },
    {
      id: 'claim_oblivion_gold_casket',
      labelFa: 'تصاحب طلای نسیان',
      summaryFa:
        '+۵۰۰ طلای فوری در خزانه، اما کدر شدن نور ارگ و +۱۰٪ فساد محیطی (افت ملایم روحیه و پژوهش با کف امن) و −۱ هم‌سویی کوروش.',
      riskTier: 'reckless',
      outcome: {
        goldDelta: 500,
        environmentalCorruptionRatio: 0.1,
        moraleDelta: -4,
        advisorDeltas: { cyrus: -1 },
        marksSolved: true,
        narrativeResultFa:
          'پانصد سکه زرین از صندوقچه نسیان به خزانه ریخت، اما غباری تیره بر نور ارگ نشست و سایه فساد محیطی اندکی آرامش و دانش شهر را کاست.',
        sealTrigger: 'major_decision',
      },
    },
  ],
};

const NOWRUZ_SPRING_FESTIVAL_ENCOUNTER: LiteraryEncounterDefinition = {
  id: NOWRUZ_SPRING_FESTIVAL_PIECE_ID,
  narrativeCode: 'IR-20',
  act: 3,
  triggerMonumentId: 'soltaniyeh_dome',
  titleFa: 'جشن نوروز (آغاز بهار)',
  authorOrSourceFa: 'آیین کهن ایران‌شهر',
  book: 'nowruz',
  bookLabelFa: LITERARY_BOOK_META.nowruz.labelFa,
  portraitId: 'simurgh',
  secondaryPortraitId: 'cyrus',
  isActivePlayable: true,
  coupletLines: [
    'نو شد گیتی و بردمید گیاه',
    'خسرو اندر فکند فر و سپاه',
  ],
  introFa:
    'زمستان نسیان شکسته است؛ زیر گنبد فیروزه‌ای، ۵۰ شهر در آیین نوروز یکی می‌شوند؛ انرژی مبدأ به اوج می‌رسد و دریچه چندجهانی به سوی ستارگان گشوده می‌شود.',
  choices: [
    {
      id: 'celebrate_grand_nowruz',
      labelFa: 'برپایی جشن همگانی هفت‌سین و پاک‌سازی نسیان',
      summaryFa:
        'پاک‌سازی کامل بقایای تاریکی و بازنشانی نارضایتی‌ها و فساد محیطی، جهش +۱۰۰ روحیه (تا سقف مجاز)، +۲۵٪ رشد پایدار غذا و آبادانی، گشودن دریچه چندجهانی ستارگان و +۱ هم‌سویی هر ۳ مشاور.',
      riskTier: 'sacred',
      outcome: {
        resetsDarknessAndUnrest: true,
        unlocksMultiverseGate: true,
        moraleDelta: NOWRUZ_GRAND_MORALE_JUMP_POINTS,
        nowruzFoodGrowthBonusRatio: 0.25,
        advisorDeltas: { cyrus: 1, rostam: 1, khajeh_nasir: 1 },
        marksSolved: true,
        narrativeResultFa:
          'سفره هفت‌سین زیر گنبد فیروزه‌ای گسترده شد! بقایای نسیان و فساد از سراسر ۵۰ شهر پاک گشت، روحیه مردمان به اوج رسید و دریچه چندجهانی به سوی ستارگان گشوده شد.',
        sealTrigger: 'victory',
      },
    },
    {
      id: 'cosmic_vernal_equinox_rite',
      labelFa: 'آیین کیهانی تحویل سال و هم‌گرایی انرژی مبدأ',
      summaryFa:
        'بازنشانی نارضایتی‌ها و فساد محیطی، جهش +۲۵٪ انرژی مبدأ و شتاب پژوهش و عصر ستارگان همراه با +۱۵٪ رشد غذا، گشودن دریچه چندجهانی ستارگان و +۱ هم‌سویی خواجه نصیر و کوروش.',
      riskTier: 'measured',
      outcome: {
        resetsDarknessAndUnrest: true,
        unlocksMultiverseGate: true,
        moraleDelta: SIMORGH_MAX_MORALE_BONUS_POINTS,
        nowruzOriginEnergyBonusRatio: 0.25,
        nowruzFoodGrowthBonusRatio: 0.15,
        researchSpeedBonusRatio: 0.25,
        spaceAscensionBonusRatio: 0.15,
        advisorDeltas: { khajeh_nasir: 1, cyrus: 1 },
        marksSolved: true,
        narrativeResultFa:
          'هم‌گرایی لحظه تحویل سال، گنبد فیروزه‌ای را به کانون نور کیهانی بدل کرد؛ انرژی مبدأ و شتاب پژوهش اوج گرفت، نارضایتی‌ها فروکش کرد و دریچه چندجهانی ستارگان گشوده شد.',
        sealTrigger: 'discovery',
      },
    },
  ],
};

const ACTIVE_ENCOUNTERS_BY_ID: Readonly<Record<string, LiteraryEncounterDefinition>> = {
  [SIMORGH_FEATHER_PIECE_ID]: SIMORGH_ENCOUNTER,
  [SEVEN_LABORS_PIECE_ID]: SEVEN_LABORS_ENCOUNTER,
  [WHITE_DEMON_CAVE_PIECE_ID]: WHITE_DEMON_CAVE_ENCOUNTER,
  [KAVIAN_FLAG_PIECE_ID]: KAVIAN_FLAG_ENCOUNTER,
  [JAM_CUP_PIECE_ID]: JAM_CUP_ENCOUNTER,
  [MERCHANT_PLEA_PIECE_ID]: MERCHANT_PLEA_ENCOUNTER,
  [WINTER_REFUGE_PIECE_ID]: WINTER_REFUGE_ENCOUNTER,
  [BANI_ADAM_PIECE_ID]: BANI_ADAM_ENCOUNTER,
  [HONEST_MINISTER_PIECE_ID]: HONEST_MINISTER_ENCOUNTER,
  [FAMINE_WISDOM_PIECE_ID]: FAMINE_WISDOM_ENCOUNTER,
  [ELEPHANT_IN_DARK_PIECE_ID]: ELEPHANT_IN_DARK_ENCOUNTER,
  [LUMINOUS_REEDBED_PIECE_ID]: LUMINOUS_REEDBED_ENCOUNTER,
  [PARROT_AND_MERCHANT_PIECE_ID]: PARROT_AND_MERCHANT_ENCOUNTER,
  [LADDER_OF_HEAVEN_PIECE_ID]: LADDER_OF_HEAVEN_ENCOUNTER,
  [TAMED_PIGEONS_PIECE_ID]: TAMED_PIGEONS_ENCOUNTER,
  [LION_AND_OX_PIECE_ID]: LION_AND_OX_ENCOUNTER,
  [CROW_AND_PARTRIDGE_PIECE_ID]: CROW_AND_PARTRIDGE_ENCOUNTER,
  [FOX_AND_ROOSTER_PIECE_ID]: FOX_AND_ROOSTER_ENCOUNTER,
  [SECRET_CASKETS_PIECE_ID]: SECRET_CASKETS_ENCOUNTER,
  [NOWRUZ_SPRING_FESTIVAL_PIECE_ID]: NOWRUZ_SPRING_FESTIVAL_ENCOUNTER,
};

function buildLiteraryEncounterRegistry(): readonly LiteraryEncounterDefinition[] {
  const result: LiteraryEncounterDefinition[] = [];
  for (let i = 0; i < IRANSHAHR_LITERARY_PIECES.length; i += 1) {
    const piece = IRANSHAHR_LITERARY_PIECES[i];
    const active = ACTIVE_ENCOUNTERS_BY_ID[piece.id];
    if (active) {
      result.push(active);
      continue;
    }
    const book = inferBookFromSource(piece.id, piece.authorOrSource);
    const meta = PIECE_NARRATIVE_META[piece.id];
    result.push({
      id: piece.id,
      narrativeCode: meta?.code,
      act: meta?.act,
      triggerMonumentId: meta?.monumentId,
      titleFa: piece.title,
      authorOrSourceFa: piece.authorOrSource,
      book,
      bookLabelFa: LITERARY_BOOK_META[book].labelFa,
      portraitId: inferPortraitFromPiece(piece.id, book),
      isActivePlayable: false,
      coupletLines: splitSnippet(piece.snippet),
      introFa: piece.gameplayChoice,
      choices: [],
    });
  }
  return result;
}

export const LITERARY_ENCOUNTER_REGISTRY: readonly LiteraryEncounterDefinition[] =
  buildLiteraryEncounterRegistry();

const ENCOUNTER_BY_ID: Readonly<Record<string, LiteraryEncounterDefinition>> = (() => {
  const map: Record<string, LiteraryEncounterDefinition> = {};
  for (let i = 0; i < LITERARY_ENCOUNTER_REGISTRY.length; i += 1) {
    const entry = LITERARY_ENCOUNTER_REGISTRY[i];
    map[entry.id] = entry;
  }
  return map;
})();

const ACTIVE_PLAYABLE_COUNT = (() => {
  let count = 0;
  for (let i = 0; i < LITERARY_ENCOUNTER_REGISTRY.length; i += 1) {
    if (LITERARY_ENCOUNTER_REGISTRY[i].isActivePlayable) count += 1;
  }
  return count;
})();

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  if (num < min) return min;
  if (num > max) return max;
  return num;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function createDefaultNarrativeFlags(): NarrativeFlagsMap {
  return {
    SIMORGH_FEATHER: false,
    CORRUPT_VIZIER: false,
    SARDAR_TRUSTED: false,
    SARDAR_PURGED: false,
  };
}

export function createDefaultAdvisorAlignment(): AdvisorAlignmentMap {
  return {
    cyrus: 0,
    rostam: 0,
    khajeh_nasir: 0,
  };
}

function sanitizeNarrativeFlags(raw: unknown): NarrativeFlagsMap {
  const flags = createDefaultNarrativeFlags();
  if (!isPlainObject(raw)) return flags;
  for (let i = 0; i < ALL_NARRATIVE_FLAG_IDS.length; i += 1) {
    const flagId = ALL_NARRATIVE_FLAG_IDS[i];
    flags[flagId] = Boolean(raw[flagId]);
  }
  return flags;
}

function sanitizeAdvisorAlignment(raw: unknown): AdvisorAlignmentMap {
  const alignment = createDefaultAdvisorAlignment();
  if (!isPlainObject(raw)) return alignment;
  for (let i = 0; i < ALL_ADVISOR_IDS.length; i += 1) {
    const advisorId = ALL_ADVISOR_IDS[i];
    alignment[advisorId] = Math.trunc(
      clampFinite(raw[advisorId], ADVISOR_ALIGNMENT_MIN, ADVISOR_ALIGNMENT_MAX, 0),
    );
  }
  return alignment;
}

export function getLiteraryOperationalStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(LITERARY_OPERATIONAL_STORAGE_KEY, saveId);
}

export function getDefaultLiteraryOperationalState(): LiteraryOperationalState {
  return {
    version: 1,
    activeRescueShieldCharges: 0,
    spiritAuraBonusRatio: 0,
    crisisMoraleShieldRatio: 0,
    spiritMoraleBonusPoints: 0,
    armyPowerBonusRatio: 0,
    heroPowerBonusRatio: 0,
    cityUnityBonusRatio: 0,
    researchSpeedBonusRatio: 0,
    marketTradeBonusRatio: 0,
    diplomacyReputationBonusRatio: 0,
    taxRevenueBonusRatio: 0,
    socialUnrestRatio: 0,
    corruptionImmunityActive: false,
    corruptionShieldRatio: 0,
    famineReliefActive: false,
    famineProtectionRatio: 0,
    productionSpeedBonusRatio: 0,
    specializedPowerBonusRatio: 0,
    defenseVulnerabilityRatio: 0,
    reincarnationSpeedBonusRatio: 0,
    soulEssenceBonusRatio: 0,
    daoHallGrowthBonusRatio: 0,
    tacticalAdvantageBonusRatio: 0,
    spaceAscensionBonusRatio: 0,
    earthquakeShockRatio: 0,
    groupDefenseBonusRatio: 0,
    internalDiscordRatio: 0,
    internalSecurityBonusRatio: 0,
    armyMoraleModifierRatio: 0,
    miningEfficiencyBonusRatio: 0,
    climateStabilityBonusRatio: 0,
    shortTermPrestigeBonusRatio: 0,
    counterEspionageDefenseBonusRatio: 0,
    daoTabletResearchBonusRatio: 0,
    environmentalCorruptionRatio: 0,
    nowruzFoodGrowthBonusRatio: 0,
    nowruzOriginEnergyBonusRatio: 0,
    multiverseGateUnlocked: false,
    revealedBeaconsCount: 0,
    totalAttempts: 0,
    narrativeFlags: createDefaultNarrativeFlags(),
    advisorAlignment: createDefaultAdvisorAlignment(),
    records: {},
  };
}

function sanitizePieceRecord(raw: unknown): LiteraryPieceRecord | null {
  if (!isPlainObject(raw)) return null;
  return {
    solved: Boolean(raw.solved),
    chosenChoiceId: typeof raw.chosenChoiceId === 'string' ? raw.chosenChoiceId.slice(0, 80) : '',
    attempts: Math.floor(clampFinite(raw.attempts, 0, 10000, 0)),
    lastOutcomeFa: typeof raw.lastOutcomeFa === 'string' ? raw.lastOutcomeFa.slice(0, 500) : '',
    rescueShieldCharges: Math.floor(clampFinite(raw.rescueShieldCharges, 0, 10, 0)),
    spiritAuraBonusRatio: roundTo(
      clampFinite(raw.spiritAuraBonusRatio, 0, SIMORGH_MAX_SPIRIT_AURA_RATIO, 0),
      4,
    ),
    crisisMoraleShieldRatio: roundTo(
      clampFinite(raw.crisisMoraleShieldRatio, 0, SIMORGH_MAX_CRISIS_SHIELD_RATIO, 0),
      4,
    ),
    armyPowerBonusRatio: roundTo(
      clampFinite(raw.armyPowerBonusRatio, MIN_ARMY_POWER_BONUS_RATIO, MAX_ARMY_POWER_BONUS_RATIO, 0),
      4,
    ),
    heroPowerBonusRatio: roundTo(
      clampFinite(raw.heroPowerBonusRatio, 0, MAX_HERO_POWER_BONUS_RATIO, 0),
      4,
    ),
    cityUnityBonusRatio: roundTo(
      clampFinite(raw.cityUnityBonusRatio, MIN_CITY_UNITY_BONUS_RATIO, MAX_CITY_UNITY_BONUS_RATIO, 0),
      4,
    ),
    researchSpeedBonusRatio: roundTo(
      clampFinite(raw.researchSpeedBonusRatio, 0, MAX_RESEARCH_SPEED_BONUS_RATIO, 0),
      4,
    ),
    marketTradeBonusRatio: roundTo(
      clampFinite(raw.marketTradeBonusRatio, MIN_MARKET_TRADE_BONUS_RATIO, MAX_MARKET_TRADE_BONUS_RATIO, 0),
      4,
    ),
    diplomacyReputationBonusRatio: roundTo(
      clampFinite(
        raw.diplomacyReputationBonusRatio,
        MIN_DIPLOMACY_REPUTATION_BONUS_RATIO,
        MAX_DIPLOMACY_REPUTATION_BONUS_RATIO,
        0,
      ),
      4,
    ),
    taxRevenueBonusRatio: roundTo(
      clampFinite(raw.taxRevenueBonusRatio, MIN_TAX_REVENUE_BONUS_RATIO, MAX_TAX_REVENUE_BONUS_RATIO, 0),
      4,
    ),
    socialUnrestRatio: roundTo(
      clampFinite(raw.socialUnrestRatio, 0, MAX_SOCIAL_UNREST_RATIO, 0),
      4,
    ),
    corruptionImmunityActive: Boolean(raw.corruptionImmunityActive),
    corruptionShieldRatio: roundTo(
      clampFinite(raw.corruptionShieldRatio, 0, MAX_CORRUPTION_SHIELD_RATIO, 0),
      4,
    ),
    famineReliefActive: Boolean(raw.famineReliefActive),
    famineProtectionRatio: roundTo(
      clampFinite(raw.famineProtectionRatio, 0, MAX_FAMINE_PROTECTION_RATIO, 0),
      4,
    ),
    productionSpeedBonusRatio: roundTo(
      clampFinite(
        raw.productionSpeedBonusRatio,
        MIN_PRODUCTION_SPEED_BONUS_RATIO,
        MAX_PRODUCTION_SPEED_BONUS_RATIO,
        0,
      ),
      4,
    ),
    specializedPowerBonusRatio: roundTo(
      clampFinite(raw.specializedPowerBonusRatio, 0, MAX_SPECIALIZED_POWER_BONUS_RATIO, 0),
      4,
    ),
    defenseVulnerabilityRatio: roundTo(
      clampFinite(raw.defenseVulnerabilityRatio, 0, MAX_DEFENSE_VULNERABILITY_RATIO, 0),
      4,
    ),
    reincarnationSpeedBonusRatio: roundTo(
      clampFinite(raw.reincarnationSpeedBonusRatio, 0, MAX_REINCARNATION_SPEED_BONUS_RATIO, 0),
      4,
    ),
    soulEssenceBonusRatio: roundTo(
      clampFinite(raw.soulEssenceBonusRatio, 0, MAX_SOUL_ESSENCE_BONUS_RATIO, 0),
      4,
    ),
    daoHallGrowthBonusRatio: roundTo(
      clampFinite(
        raw.daoHallGrowthBonusRatio,
        MIN_DAO_HALL_GROWTH_BONUS_RATIO,
        MAX_DAO_HALL_GROWTH_BONUS_RATIO,
        0,
      ),
      4,
    ),
    tacticalAdvantageBonusRatio: roundTo(
      clampFinite(raw.tacticalAdvantageBonusRatio, 0, MAX_TACTICAL_ADVANTAGE_BONUS_RATIO, 0),
      4,
    ),
    spaceAscensionBonusRatio: roundTo(
      clampFinite(raw.spaceAscensionBonusRatio, 0, MAX_SPACE_ASCENSION_BONUS_RATIO, 0),
      4,
    ),
    earthquakeShockRatio: roundTo(
      clampFinite(raw.earthquakeShockRatio, 0, MAX_EARTHQUAKE_SHOCK_RATIO, 0),
      4,
    ),
    groupDefenseBonusRatio: roundTo(
      clampFinite(raw.groupDefenseBonusRatio, 0, MAX_GROUP_DEFENSE_BONUS_RATIO, 0),
      4,
    ),
    internalDiscordRatio: roundTo(
      clampFinite(raw.internalDiscordRatio, 0, MAX_INTERNAL_DISCORD_RATIO, 0),
      4,
    ),
    internalSecurityBonusRatio: roundTo(
      clampFinite(
        raw.internalSecurityBonusRatio,
        MIN_INTERNAL_SECURITY_BONUS_RATIO,
        MAX_INTERNAL_SECURITY_BONUS_RATIO,
        0,
      ),
      4,
    ),
    armyMoraleModifierRatio: roundTo(
      clampFinite(
        raw.armyMoraleModifierRatio,
        MIN_ARMY_MORALE_MODIFIER_RATIO,
        MAX_ARMY_MORALE_MODIFIER_RATIO,
        0,
      ),
      4,
    ),
    miningEfficiencyBonusRatio: roundTo(
      clampFinite(
        raw.miningEfficiencyBonusRatio,
        MIN_MINING_EFFICIENCY_BONUS_RATIO,
        MAX_MINING_EFFICIENCY_BONUS_RATIO,
        0,
      ),
      4,
    ),
    climateStabilityBonusRatio: roundTo(
      clampFinite(raw.climateStabilityBonusRatio, 0, MAX_CLIMATE_STABILITY_BONUS_RATIO, 0),
      4,
    ),
    shortTermPrestigeBonusRatio: roundTo(
      clampFinite(raw.shortTermPrestigeBonusRatio, 0, MAX_SHORT_TERM_PRESTIGE_BONUS_RATIO, 0),
      4,
    ),
    counterEspionageDefenseBonusRatio: roundTo(
      clampFinite(
        raw.counterEspionageDefenseBonusRatio,
        0,
        MAX_COUNTER_ESPIONAGE_DEFENSE_BONUS_RATIO,
        0,
      ),
      4,
    ),
    daoTabletResearchBonusRatio: roundTo(
      clampFinite(raw.daoTabletResearchBonusRatio, 0, MAX_DAO_TABLET_RESEARCH_BONUS_RATIO, 0),
      4,
    ),
    environmentalCorruptionRatio: roundTo(
      clampFinite(raw.environmentalCorruptionRatio, 0, MAX_ENVIRONMENTAL_CORRUPTION_RATIO, 0),
      4,
    ),
    nowruzFoodGrowthBonusRatio: roundTo(
      clampFinite(raw.nowruzFoodGrowthBonusRatio, 0, MAX_NOWRUZ_FOOD_GROWTH_BONUS_RATIO, 0),
      4,
    ),
    nowruzOriginEnergyBonusRatio: roundTo(
      clampFinite(raw.nowruzOriginEnergyBonusRatio, 0, MAX_NOWRUZ_ORIGIN_ENERGY_BONUS_RATIO, 0),
      4,
    ),
    multiverseGateUnlocked: Boolean(raw.multiverseGateUnlocked),
    revealedBeaconsCount: Math.floor(clampFinite(raw.revealedBeaconsCount, 0, MAX_REVEALED_BEACONS, 0)),
    soulEssenceBonusGranted: Math.floor(clampFinite(raw.soulEssenceBonusGranted, 0, 10000, 0)),
    moraleDeltaApplied: Math.floor(
      clampFinite(raw.moraleDeltaApplied, -SIMORGH_MAX_MORALE_BONUS_POINTS, SIMORGH_MAX_MORALE_SCORE, 0),
    ),
    updatedAt: Math.floor(clampFinite(raw.updatedAt, 0, Number.MAX_SAFE_INTEGER, 0)),
  };
}

export function sanitizeLiteraryOperationalState(raw: unknown): LiteraryOperationalState {
  if (!isPlainObject(raw)) {
    return getDefaultLiteraryOperationalState();
  }
  const records: Record<string, LiteraryPieceRecord> = {};
  if (isPlainObject(raw.records)) {
    const entries = Object.entries(raw.records);
    for (let i = 0; i < entries.length; i += 1) {
      const [key, val] = entries[i];
      if (!key || typeof key !== 'string' || !getIranShahrLiteraryPieceById(key)) continue;
      const cleanRecord = sanitizePieceRecord(val);
      if (cleanRecord) {
        records[key] = cleanRecord;
      }
    }
  }
  const flags = sanitizeNarrativeFlags(raw.narrativeFlags);
  // Safe hydration for legacy Phase 27 saves where Simorgh was solved before v1.1 flags existed
  const simorghRec = records[SIMORGH_FEATHER_PIECE_ID];
  if (
    simorghRec?.solved &&
    (simorghRec.chosenChoiceId === 'ignite_simorgh_feather' ||
      simorghRec.chosenChoiceId === 'preserve_sacred_feather')
  ) {
    flags.SIMORGH_FEATHER = true;
  }

  return {
    version: 1,
    activeRescueShieldCharges: Math.floor(
      clampFinite(raw.activeRescueShieldCharges, 0, 10, 0),
    ),
    spiritAuraBonusRatio: roundTo(
      clampFinite(raw.spiritAuraBonusRatio, 0, SIMORGH_MAX_SPIRIT_AURA_RATIO, 0),
      4,
    ),
    crisisMoraleShieldRatio: roundTo(
      clampFinite(raw.crisisMoraleShieldRatio, 0, SIMORGH_MAX_CRISIS_SHIELD_RATIO, 0),
      4,
    ),
    spiritMoraleBonusPoints: Math.floor(
      clampFinite(
        raw.spiritMoraleBonusPoints,
        -SIMORGH_MAX_MORALE_BONUS_POINTS,
        SIMORGH_MAX_MORALE_BONUS_POINTS,
        0,
      ),
    ),
    armyPowerBonusRatio: roundTo(
      clampFinite(raw.armyPowerBonusRatio, MIN_ARMY_POWER_BONUS_RATIO, MAX_ARMY_POWER_BONUS_RATIO, 0),
      4,
    ),
    heroPowerBonusRatio: roundTo(
      clampFinite(raw.heroPowerBonusRatio, 0, MAX_HERO_POWER_BONUS_RATIO, 0),
      4,
    ),
    cityUnityBonusRatio: roundTo(
      clampFinite(raw.cityUnityBonusRatio, MIN_CITY_UNITY_BONUS_RATIO, MAX_CITY_UNITY_BONUS_RATIO, 0),
      4,
    ),
    researchSpeedBonusRatio: roundTo(
      clampFinite(raw.researchSpeedBonusRatio, 0, MAX_RESEARCH_SPEED_BONUS_RATIO, 0),
      4,
    ),
    marketTradeBonusRatio: roundTo(
      clampFinite(raw.marketTradeBonusRatio, MIN_MARKET_TRADE_BONUS_RATIO, MAX_MARKET_TRADE_BONUS_RATIO, 0),
      4,
    ),
    diplomacyReputationBonusRatio: roundTo(
      clampFinite(
        raw.diplomacyReputationBonusRatio,
        MIN_DIPLOMACY_REPUTATION_BONUS_RATIO,
        MAX_DIPLOMACY_REPUTATION_BONUS_RATIO,
        0,
      ),
      4,
    ),
    taxRevenueBonusRatio: roundTo(
      clampFinite(raw.taxRevenueBonusRatio, MIN_TAX_REVENUE_BONUS_RATIO, MAX_TAX_REVENUE_BONUS_RATIO, 0),
      4,
    ),
    socialUnrestRatio: roundTo(
      clampFinite(raw.socialUnrestRatio, 0, MAX_SOCIAL_UNREST_RATIO, 0),
      4,
    ),
    corruptionImmunityActive: Boolean(raw.corruptionImmunityActive),
    corruptionShieldRatio: roundTo(
      clampFinite(raw.corruptionShieldRatio, 0, MAX_CORRUPTION_SHIELD_RATIO, 0),
      4,
    ),
    famineReliefActive: Boolean(raw.famineReliefActive),
    famineProtectionRatio: roundTo(
      clampFinite(raw.famineProtectionRatio, 0, MAX_FAMINE_PROTECTION_RATIO, 0),
      4,
    ),
    productionSpeedBonusRatio: roundTo(
      clampFinite(
        raw.productionSpeedBonusRatio,
        MIN_PRODUCTION_SPEED_BONUS_RATIO,
        MAX_PRODUCTION_SPEED_BONUS_RATIO,
        0,
      ),
      4,
    ),
    specializedPowerBonusRatio: roundTo(
      clampFinite(raw.specializedPowerBonusRatio, 0, MAX_SPECIALIZED_POWER_BONUS_RATIO, 0),
      4,
    ),
    defenseVulnerabilityRatio: roundTo(
      clampFinite(raw.defenseVulnerabilityRatio, 0, MAX_DEFENSE_VULNERABILITY_RATIO, 0),
      4,
    ),
    reincarnationSpeedBonusRatio: roundTo(
      clampFinite(raw.reincarnationSpeedBonusRatio, 0, MAX_REINCARNATION_SPEED_BONUS_RATIO, 0),
      4,
    ),
    soulEssenceBonusRatio: roundTo(
      clampFinite(raw.soulEssenceBonusRatio, 0, MAX_SOUL_ESSENCE_BONUS_RATIO, 0),
      4,
    ),
    daoHallGrowthBonusRatio: roundTo(
      clampFinite(
        raw.daoHallGrowthBonusRatio,
        MIN_DAO_HALL_GROWTH_BONUS_RATIO,
        MAX_DAO_HALL_GROWTH_BONUS_RATIO,
        0,
      ),
      4,
    ),
    tacticalAdvantageBonusRatio: roundTo(
      clampFinite(raw.tacticalAdvantageBonusRatio, 0, MAX_TACTICAL_ADVANTAGE_BONUS_RATIO, 0),
      4,
    ),
    spaceAscensionBonusRatio: roundTo(
      clampFinite(raw.spaceAscensionBonusRatio, 0, MAX_SPACE_ASCENSION_BONUS_RATIO, 0),
      4,
    ),
    earthquakeShockRatio: roundTo(
      clampFinite(raw.earthquakeShockRatio, 0, MAX_EARTHQUAKE_SHOCK_RATIO, 0),
      4,
    ),
    groupDefenseBonusRatio: roundTo(
      clampFinite(raw.groupDefenseBonusRatio, 0, MAX_GROUP_DEFENSE_BONUS_RATIO, 0),
      4,
    ),
    internalDiscordRatio: roundTo(
      clampFinite(raw.internalDiscordRatio, 0, MAX_INTERNAL_DISCORD_RATIO, 0),
      4,
    ),
    internalSecurityBonusRatio: roundTo(
      clampFinite(
        raw.internalSecurityBonusRatio,
        MIN_INTERNAL_SECURITY_BONUS_RATIO,
        MAX_INTERNAL_SECURITY_BONUS_RATIO,
        0,
      ),
      4,
    ),
    armyMoraleModifierRatio: roundTo(
      clampFinite(
        raw.armyMoraleModifierRatio,
        MIN_ARMY_MORALE_MODIFIER_RATIO,
        MAX_ARMY_MORALE_MODIFIER_RATIO,
        0,
      ),
      4,
    ),
    miningEfficiencyBonusRatio: roundTo(
      clampFinite(
        raw.miningEfficiencyBonusRatio,
        MIN_MINING_EFFICIENCY_BONUS_RATIO,
        MAX_MINING_EFFICIENCY_BONUS_RATIO,
        0,
      ),
      4,
    ),
    climateStabilityBonusRatio: roundTo(
      clampFinite(raw.climateStabilityBonusRatio, 0, MAX_CLIMATE_STABILITY_BONUS_RATIO, 0),
      4,
    ),
    shortTermPrestigeBonusRatio: roundTo(
      clampFinite(raw.shortTermPrestigeBonusRatio, 0, MAX_SHORT_TERM_PRESTIGE_BONUS_RATIO, 0),
      4,
    ),
    counterEspionageDefenseBonusRatio: roundTo(
      clampFinite(
        raw.counterEspionageDefenseBonusRatio,
        0,
        MAX_COUNTER_ESPIONAGE_DEFENSE_BONUS_RATIO,
        0,
      ),
      4,
    ),
    daoTabletResearchBonusRatio: roundTo(
      clampFinite(raw.daoTabletResearchBonusRatio, 0, MAX_DAO_TABLET_RESEARCH_BONUS_RATIO, 0),
      4,
    ),
    environmentalCorruptionRatio: roundTo(
      clampFinite(raw.environmentalCorruptionRatio, 0, MAX_ENVIRONMENTAL_CORRUPTION_RATIO, 0),
      4,
    ),
    nowruzFoodGrowthBonusRatio: roundTo(
      clampFinite(raw.nowruzFoodGrowthBonusRatio, 0, MAX_NOWRUZ_FOOD_GROWTH_BONUS_RATIO, 0),
      4,
    ),
    nowruzOriginEnergyBonusRatio: roundTo(
      clampFinite(raw.nowruzOriginEnergyBonusRatio, 0, MAX_NOWRUZ_ORIGIN_ENERGY_BONUS_RATIO, 0),
      4,
    ),
    multiverseGateUnlocked: Boolean(
      raw.multiverseGateUnlocked || records[NOWRUZ_SPRING_FESTIVAL_PIECE_ID]?.solved,
    ),
    revealedBeaconsCount: Math.floor(clampFinite(raw.revealedBeaconsCount, 0, MAX_REVEALED_BEACONS, 0)),
    totalAttempts: Math.floor(clampFinite(raw.totalAttempts, 0, 100000, 0)),
    narrativeFlags: flags,
    advisorAlignment: sanitizeAdvisorAlignment(raw.advisorAlignment),
    records,
  };
}

export function loadLiteraryOperationalState(saveId?: string | null): LiteraryOperationalState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(getLiteraryOperationalStorageKey(saveId));
      if (raw) {
        return sanitizeLiteraryOperationalState(JSON.parse(raw));
      }
    }
  } catch {
    // Fallback to safe defaults
  }
  return getDefaultLiteraryOperationalState();
}

export function saveLiteraryOperationalState(
  state: LiteraryOperationalState,
  saveId?: string | null,
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const clean = sanitizeLiteraryOperationalState(state);
      window.localStorage.setItem(
        getLiteraryOperationalStorageKey(saveId),
        JSON.stringify(clean),
      );
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT, { detail: clean }));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function setNarrativeFlag(
  operational: LiteraryOperationalState | null | undefined,
  flagId: NarrativeFlagId,
  value = true,
): LiteraryOperationalState {
  const safeOp = sanitizeLiteraryOperationalState(operational);
  return {
    ...safeOp,
    narrativeFlags: {
      ...safeOp.narrativeFlags,
      [flagId]: Boolean(value),
    },
  };
}

export function hasNarrativeFlag(
  operational: Partial<LiteraryOperationalState> | null | undefined,
  flagId: NarrativeFlagId,
): boolean {
  return Boolean(operational?.narrativeFlags?.[flagId]);
}

export function adjustAdvisorAlignment(
  operational: LiteraryOperationalState | null | undefined,
  advisorId: AdvisorId,
  delta: number,
): LiteraryOperationalState {
  const safeOp = sanitizeLiteraryOperationalState(operational);
  const safeDelta = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  const current = safeOp.advisorAlignment[advisorId] ?? 0;
  const next = Math.max(ADVISOR_ALIGNMENT_MIN, Math.min(ADVISOR_ALIGNMENT_MAX, current + safeDelta));
  return {
    ...safeOp,
    advisorAlignment: {
      ...safeOp.advisorAlignment,
      [advisorId]: next,
    },
  };
}

export function getAdvisorReactionBarkFa(advisorId: AdvisorId, score: number): string {
  const meta = ADVISOR_META[advisorId];
  const safeScore = Number.isFinite(score) ? Math.trunc(score) : 0;
  if (safeScore >= ADVISOR_ALIGNMENT_MAX) return meta.positiveBarkFa;
  if (safeScore <= ADVISOR_ALIGNMENT_MIN) return meta.negativeBarkFa;
  return meta.neutralHintFa;
}

export function hasScienceMonumentInSave(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): boolean {
  const unlocked = save?.unlockedMonuments;
  if (!unlocked) return false;
  return Boolean(unlocked.maragheh_observatory || unlocked.gundishapur_academy);
}

export function getAllLiteraryEncounters(): readonly LiteraryEncounterDefinition[] {
  return LITERARY_ENCOUNTER_REGISTRY;
}

export function getLiteraryEncounterById(
  pieceId: string | null | undefined,
): LiteraryEncounterDefinition | undefined {
  if (!pieceId || typeof pieceId !== 'string') return undefined;
  return ENCOUNTER_BY_ID[pieceId];
}

export function getLiteraryEncountersByBook(
  book: LiteraryBookId | 'all',
): readonly LiteraryEncounterDefinition[] {
  if (book === 'all') return LITERARY_ENCOUNTER_REGISTRY;
  return LITERARY_ENCOUNTER_REGISTRY.filter((entry) => entry.book === book);
}

export function createEmptyLiterarySnapshot(): LiterarySnapshot {
  return {
    totalRegistryPieces: IRANSHAHR_LITERARY_PIECES.length,
    activePlayableCount: ACTIVE_PLAYABLE_COUNT,
    solvedCount: 0,
    shahnamehTotalCount: SHAHNAMEH_BOOK_PIECE_IDS.length,
    shahnamehSolvedCount: 0,
    shahnamehCompleted: false,
    saadiTotalCount: SAADI_BOOK_PIECE_IDS.length,
    saadiSolvedCount: 0,
    saadiCompleted: false,
    saadiBookCompleted: false,
    rumiTotalCount: RUMI_BOOK_PIECE_IDS.length,
    rumiSolvedCount: 0,
    rumiCompleted: false,
    rumiBookCompleted: false,
    kalilaTotalCount: KALILA_BOOK_PIECE_IDS.length,
    kalilaSolvedCount: 0,
    kalilaCompleted: false,
    kalilaBookCompleted: false,
    nowruzTotalCount: NOWRUZ_BOOK_PIECE_IDS.length,
    nowruzSolvedCount: 0,
    nowruzCompleted: false,
    nowruzBookCompleted: false,
    totalSolvedCount: 0,
    allLiteraryPiecesCompleted: false,
    allLiteraryBlessingRatio: 0,
    allLiteraryBlessingPercent: 0,
    multiverseGateUnlocked: false,
    sevenLaborsProgress: 0,
    hasOxHeadMace: false,
    simorghSolved: false,
    simorghChoiceId: '',
    simorghRescueShieldCharges: 0,
    simorghRescueReady: false,
    spiritAuraBonusRatio: 0,
    spiritAuraBonusPercent: 0,
    crisisMoraleShieldRatio: 0,
    crisisMoraleShieldPercent: 0,
    spiritMoraleBonusPoints: 0,
    armyPowerBonusRatio: 0,
    armyPowerBonusPercent: 0,
    heroPowerBonusRatio: 0,
    heroPowerBonusPercent: 0,
    cityUnityBonusRatio: 0,
    cityUnityBonusPercent: 0,
    researchSpeedBonusRatio: 0,
    researchSpeedBonusPercent: 0,
    marketTradeBonusRatio: 0,
    marketTradeBonusPercent: 0,
    diplomacyReputationBonusRatio: 0,
    diplomacyReputationBonusPercent: 0,
    taxRevenueBonusRatio: 0,
    taxRevenueBonusPercent: 0,
    socialUnrestRatio: 0,
    socialUnrestPercent: 0,
    corruptionImmunityActive: false,
    corruptionShieldRatio: 0,
    corruptionShieldPercent: 0,
    famineReliefActive: false,
    famineProtectionRatio: 0,
    famineProtectionPercent: 0,
    productionSpeedBonusRatio: 0,
    productionSpeedBonusPercent: 0,
    specializedPowerBonusRatio: 0,
    specializedPowerBonusPercent: 0,
    defenseVulnerabilityRatio: 0,
    defenseVulnerabilityPercent: 0,
    reincarnationSpeedBonusRatio: 0,
    reincarnationSpeedBonusPercent: 0,
    soulEssenceBonusRatio: 0,
    soulEssenceBonusPercent: 0,
    daoHallGrowthBonusRatio: 0,
    daoHallGrowthBonusPercent: 0,
    tacticalAdvantageBonusRatio: 0,
    tacticalAdvantageBonusPercent: 0,
    spaceAscensionBonusRatio: 0,
    spaceAscensionBonusPercent: 0,
    earthquakeShockRatio: 0,
    earthquakeShockPercent: 0,
    groupDefenseBonusRatio: 0,
    groupDefenseBonusPercent: 0,
    internalDiscordRatio: 0,
    internalDiscordPercent: 0,
    internalSecurityBonusRatio: 0,
    internalSecurityBonusPercent: 0,
    armyMoraleModifierRatio: 0,
    armyMoraleModifierPercent: 0,
    miningEfficiencyBonusRatio: 0,
    miningEfficiencyBonusPercent: 0,
    climateStabilityBonusRatio: 0,
    climateStabilityBonusPercent: 0,
    shortTermPrestigeBonusRatio: 0,
    shortTermPrestigeBonusPercent: 0,
    counterEspionageDefenseBonusRatio: 0,
    counterEspionageDefenseBonusPercent: 0,
    daoTabletResearchBonusRatio: 0,
    daoTabletResearchBonusPercent: 0,
    environmentalCorruptionRatio: 0,
    environmentalCorruptionPercent: 0,
    nowruzFoodGrowthBonusRatio: 0,
    nowruzFoodGrowthBonusPercent: 0,
    nowruzOriginEnergyBonusRatio: 0,
    nowruzOriginEnergyBonusPercent: 0,
    revealedBeaconsCount: 0,
    flagSimorghFeather: false,
    flagCorruptVizier: false,
    flagSardarTrusted: false,
    flagSardarPurged: false,
    advisorCyrus: 0,
    advisorRostam: 0,
    advisorKhajehNasir: 0,
    diplomacySpeedModifierRatio: 0,
    heroPowerAdvisorModifierRatio: 0,
    firstStrikeRiskModifierRatio: 0,
    researchSpeedAdvisorModifierRatio: 0,
    totalAttempts: 0,
  };
}

/**
 * Zero-Allocation snapshot computation: mutates `out` in place with zero object/array allocations.
 */
export function computeLiterarySnapshotInto(
  out: LiterarySnapshot,
  save?: Partial<
    Pick<
      IranShahrSaveData,
      'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'
    >
  > | null,
  operational?: Partial<LiteraryOperationalState> | null,
): LiterarySnapshot {
  const solvedMap = save?.solvedLiteraryPieces;
  const records = operational?.records;
  let solvedCount = 0;
  let totalSolvedCount = 0;
  for (let i = 0; i < IRANSHAHR_LITERARY_PIECES.length; i += 1) {
    const id = IRANSHAHR_LITERARY_PIECES[i].id;
    const isSolvedInSave = Boolean(solvedMap?.[id]);
    if (isSolvedInSave) {
      solvedCount += 1;
    }
    if (isSolvedInSave || records?.[id]?.solved) {
      totalSolvedCount += 1;
    }
  }

  let shahnamehSolvedCount = 0;
  for (let i = 0; i < SHAHNAMEH_BOOK_PIECE_IDS.length; i += 1) {
    const id = SHAHNAMEH_BOOK_PIECE_IDS[i];
    if (solvedMap?.[id] || records?.[id]?.solved) {
      shahnamehSolvedCount += 1;
    }
  }

  let saadiSolvedCount = 0;
  for (let i = 0; i < SAADI_BOOK_PIECE_IDS.length; i += 1) {
    const id = SAADI_BOOK_PIECE_IDS[i];
    if (solvedMap?.[id] || records?.[id]?.solved) {
      saadiSolvedCount += 1;
    }
  }

  let rumiSolvedCount = 0;
  for (let i = 0; i < RUMI_BOOK_PIECE_IDS.length; i += 1) {
    const id = RUMI_BOOK_PIECE_IDS[i];
    if (solvedMap?.[id] || records?.[id]?.solved) {
      rumiSolvedCount += 1;
    }
  }

  let kalilaSolvedCount = 0;
  for (let i = 0; i < KALILA_BOOK_PIECE_IDS.length; i += 1) {
    const id = KALILA_BOOK_PIECE_IDS[i];
    if (solvedMap?.[id] || records?.[id]?.solved) {
      kalilaSolvedCount += 1;
    }
  }

  let nowruzSolvedCount = 0;
  for (let i = 0; i < NOWRUZ_BOOK_PIECE_IDS.length; i += 1) {
    const id = NOWRUZ_BOOK_PIECE_IDS[i];
    if (solvedMap?.[id] || records?.[id]?.solved) {
      nowruzSolvedCount += 1;
    }
  }

  const sevenLaborsProgress = Math.floor(
    clampFinite(save?.sevenLaborsProgress, 0, 7, 0),
  );

  let hasOxHeadMace = false;
  const relics = save?.gatheredPlunder?.rareRelics;
  if (relics) {
    for (let i = 0; i < relics.length; i += 1) {
      if (relics[i] === OX_HEAD_MACE_RELIC_ID) {
        hasOxHeadMace = true;
        break;
      }
    }
  }

  const simorghRecord = records?.[SIMORGH_FEATHER_PIECE_ID];
  const simorghSolved = Boolean(
    solvedMap?.[SIMORGH_FEATHER_PIECE_ID] || simorghRecord?.solved,
  );
  const rescueCharges = Math.floor(
    clampFinite(operational?.activeRescueShieldCharges, 0, 10, 0),
  );
  const spiritAura = simorghSolved
    ? roundTo(
        clampFinite(
          operational?.spiritAuraBonusRatio,
          0,
          SIMORGH_MAX_SPIRIT_AURA_RATIO,
          0,
        ),
        4,
      )
    : 0;
  const crisisShield = simorghSolved
    ? roundTo(
        clampFinite(
          operational?.crisisMoraleShieldRatio,
          0,
          SIMORGH_MAX_CRISIS_SHIELD_RATIO,
          0,
        ),
        4,
      )
    : 0;
  const rawMoralePoints = clampFinite(
    operational?.spiritMoraleBonusPoints,
    -SIMORGH_MAX_MORALE_BONUS_POINTS,
    SIMORGH_MAX_MORALE_BONUS_POINTS,
    0,
  );
  const armyPowerBonus = roundTo(
    clampFinite(
      operational?.armyPowerBonusRatio,
      MIN_ARMY_POWER_BONUS_RATIO,
      MAX_ARMY_POWER_BONUS_RATIO,
      0,
    ),
    4,
  );
  const heroPowerBonus = roundTo(
    clampFinite(operational?.heroPowerBonusRatio, 0, MAX_HERO_POWER_BONUS_RATIO, 0),
    4,
  );
  const cityUnityBonus = roundTo(
    clampFinite(
      operational?.cityUnityBonusRatio,
      MIN_CITY_UNITY_BONUS_RATIO,
      MAX_CITY_UNITY_BONUS_RATIO,
      0,
    ),
    4,
  );
  const researchSpeedBonus = roundTo(
    clampFinite(operational?.researchSpeedBonusRatio, 0, MAX_RESEARCH_SPEED_BONUS_RATIO, 0),
    4,
  );
  const marketTradeBonus = roundTo(
    clampFinite(
      operational?.marketTradeBonusRatio,
      MIN_MARKET_TRADE_BONUS_RATIO,
      MAX_MARKET_TRADE_BONUS_RATIO,
      0,
    ),
    4,
  );
  const diplomacyReputationBonus = roundTo(
    clampFinite(
      operational?.diplomacyReputationBonusRatio,
      MIN_DIPLOMACY_REPUTATION_BONUS_RATIO,
      MAX_DIPLOMACY_REPUTATION_BONUS_RATIO,
      0,
    ),
    4,
  );
  const taxRevenueBonus = roundTo(
    clampFinite(
      operational?.taxRevenueBonusRatio,
      MIN_TAX_REVENUE_BONUS_RATIO,
      MAX_TAX_REVENUE_BONUS_RATIO,
      0,
    ),
    4,
  );
  const socialUnrest = roundTo(
    clampFinite(operational?.socialUnrestRatio, 0, MAX_SOCIAL_UNREST_RATIO, 0),
    4,
  );
  const corruptionImmunityActive = Boolean(operational?.corruptionImmunityActive);
  const corruptionShield = roundTo(
    clampFinite(operational?.corruptionShieldRatio, 0, MAX_CORRUPTION_SHIELD_RATIO, 0),
    4,
  );
  const famineReliefActive = Boolean(operational?.famineReliefActive);
  const famineProtection = roundTo(
    clampFinite(operational?.famineProtectionRatio, 0, MAX_FAMINE_PROTECTION_RATIO, 0),
    4,
  );
  const productionSpeedBonus = roundTo(
    clampFinite(
      operational?.productionSpeedBonusRatio,
      MIN_PRODUCTION_SPEED_BONUS_RATIO,
      MAX_PRODUCTION_SPEED_BONUS_RATIO,
      0,
    ),
    4,
  );
  const specializedPowerBonus = roundTo(
    clampFinite(operational?.specializedPowerBonusRatio, 0, MAX_SPECIALIZED_POWER_BONUS_RATIO, 0),
    4,
  );
  const defenseVulnerability = roundTo(
    clampFinite(operational?.defenseVulnerabilityRatio, 0, MAX_DEFENSE_VULNERABILITY_RATIO, 0),
    4,
  );
  const reincarnationSpeedBonus = roundTo(
    clampFinite(operational?.reincarnationSpeedBonusRatio, 0, MAX_REINCARNATION_SPEED_BONUS_RATIO, 0),
    4,
  );
  const soulEssenceBonus = roundTo(
    clampFinite(operational?.soulEssenceBonusRatio, 0, MAX_SOUL_ESSENCE_BONUS_RATIO, 0),
    4,
  );
  const daoHallGrowthBonus = roundTo(
    clampFinite(
      operational?.daoHallGrowthBonusRatio,
      MIN_DAO_HALL_GROWTH_BONUS_RATIO,
      MAX_DAO_HALL_GROWTH_BONUS_RATIO,
      0,
    ),
    4,
  );
  const tacticalAdvantageBonus = roundTo(
    clampFinite(operational?.tacticalAdvantageBonusRatio, 0, MAX_TACTICAL_ADVANTAGE_BONUS_RATIO, 0),
    4,
  );
  const spaceAscensionBonus = roundTo(
    clampFinite(operational?.spaceAscensionBonusRatio, 0, MAX_SPACE_ASCENSION_BONUS_RATIO, 0),
    4,
  );
  const earthquakeShock = roundTo(
    clampFinite(operational?.earthquakeShockRatio, 0, MAX_EARTHQUAKE_SHOCK_RATIO, 0),
    4,
  );
  const groupDefenseBonus = roundTo(
    clampFinite(operational?.groupDefenseBonusRatio, 0, MAX_GROUP_DEFENSE_BONUS_RATIO, 0),
    4,
  );
  const internalDiscord = roundTo(
    clampFinite(operational?.internalDiscordRatio, 0, MAX_INTERNAL_DISCORD_RATIO, 0),
    4,
  );
  const internalSecurityBonus = roundTo(
    clampFinite(
      operational?.internalSecurityBonusRatio,
      MIN_INTERNAL_SECURITY_BONUS_RATIO,
      MAX_INTERNAL_SECURITY_BONUS_RATIO,
      0,
    ),
    4,
  );
  const armyMoraleModifier = roundTo(
    clampFinite(
      operational?.armyMoraleModifierRatio,
      MIN_ARMY_MORALE_MODIFIER_RATIO,
      MAX_ARMY_MORALE_MODIFIER_RATIO,
      0,
    ),
    4,
  );
  const miningEfficiencyBonus = roundTo(
    clampFinite(
      operational?.miningEfficiencyBonusRatio,
      MIN_MINING_EFFICIENCY_BONUS_RATIO,
      MAX_MINING_EFFICIENCY_BONUS_RATIO,
      0,
    ),
    4,
  );
  const climateStabilityBonus = roundTo(
    clampFinite(operational?.climateStabilityBonusRatio, 0, MAX_CLIMATE_STABILITY_BONUS_RATIO, 0),
    4,
  );
  const shortTermPrestigeBonus = roundTo(
    clampFinite(operational?.shortTermPrestigeBonusRatio, 0, MAX_SHORT_TERM_PRESTIGE_BONUS_RATIO, 0),
    4,
  );
  const counterEspionageDefenseBonus = roundTo(
    clampFinite(
      operational?.counterEspionageDefenseBonusRatio,
      0,
      MAX_COUNTER_ESPIONAGE_DEFENSE_BONUS_RATIO,
      0,
    ),
    4,
  );
  const daoTabletResearchBonus = roundTo(
    clampFinite(operational?.daoTabletResearchBonusRatio, 0, MAX_DAO_TABLET_RESEARCH_BONUS_RATIO, 0),
    4,
  );
  const environmentalCorruption = roundTo(
    clampFinite(operational?.environmentalCorruptionRatio, 0, MAX_ENVIRONMENTAL_CORRUPTION_RATIO, 0),
    4,
  );
  const nowruzFoodGrowthBonus = roundTo(
    clampFinite(operational?.nowruzFoodGrowthBonusRatio, 0, MAX_NOWRUZ_FOOD_GROWTH_BONUS_RATIO, 0),
    4,
  );
  const nowruzOriginEnergyBonus = roundTo(
    clampFinite(operational?.nowruzOriginEnergyBonusRatio, 0, MAX_NOWRUZ_ORIGIN_ENERGY_BONUS_RATIO, 0),
    4,
  );
  const revealedBeacons = Math.floor(
    clampFinite(operational?.revealedBeaconsCount, 0, MAX_REVEALED_BEACONS, 0),
  );

  const flags = operational?.narrativeFlags;
  const flagSimorghFeather = Boolean(
    flags?.SIMORGH_FEATHER ||
      (simorghRecord?.solved &&
        (simorghRecord.chosenChoiceId === 'ignite_simorgh_feather' ||
          simorghRecord.chosenChoiceId === 'preserve_sacred_feather')),
  );
  const flagCorruptVizier = Boolean(flags?.CORRUPT_VIZIER);
  const flagSardarTrusted = Boolean(flags?.SARDAR_TRUSTED);
  const flagSardarPurged = Boolean(flags?.SARDAR_PURGED);

  const align = operational?.advisorAlignment;
  const advisorCyrus = Math.trunc(
    clampFinite(align?.cyrus, ADVISOR_ALIGNMENT_MIN, ADVISOR_ALIGNMENT_MAX, 0),
  );
  const advisorRostam = Math.trunc(
    clampFinite(align?.rostam, ADVISOR_ALIGNMENT_MIN, ADVISOR_ALIGNMENT_MAX, 0),
  );
  const advisorKhajehNasir = Math.trunc(
    clampFinite(align?.khajeh_nasir, ADVISOR_ALIGNMENT_MIN, ADVISOR_ALIGNMENT_MAX, 0),
  );

  const hasScience = Boolean(
    save?.unlockedMonuments?.maragheh_observatory || save?.unlockedMonuments?.gundishapur_academy,
  );

  const diplomacyMod =
    advisorCyrus >= ADVISOR_ALIGNMENT_MAX
      ? 0.15
      : advisorCyrus <= ADVISOR_ALIGNMENT_MIN
        ? -0.1
        : 0;
  const heroAdvisorMod = advisorRostam >= ADVISOR_ALIGNMENT_MAX ? 0.15 : 0;
  const firstStrikeRiskMod = advisorRostam <= ADVISOR_ALIGNMENT_MIN ? 0.1 : 0;
  const researchAdvisorMod =
    advisorKhajehNasir >= ADVISOR_ALIGNMENT_MAX
      ? 0.15
      : advisorKhajehNasir <= ADVISOR_ALIGNMENT_MIN && !hasScience
        ? -0.1
        : 0;

  const totalAttempts = Math.floor(clampFinite(operational?.totalAttempts, 0, 100000, 0));
  const saadiCompleted = saadiSolvedCount >= SAADI_BOOK_PIECE_IDS.length;
  const rumiCompleted = rumiSolvedCount >= RUMI_BOOK_PIECE_IDS.length;
  const kalilaCompleted = kalilaSolvedCount >= KALILA_BOOK_PIECE_IDS.length;
  const nowruzCompleted = nowruzSolvedCount >= NOWRUZ_BOOK_PIECE_IDS.length;
  const allLiteraryPiecesCompleted = totalSolvedCount >= IRANSHAHR_LITERARY_PIECES.length;
  const allLiteraryBlessingRatio = allLiteraryPiecesCompleted
    ? ALL_LITERARY_COMPLETION_BLESSING_RATIO
    : 0;
  const multiverseGateUnlocked = Boolean(
    operational?.multiverseGateUnlocked || nowruzCompleted,
  );

  out.totalRegistryPieces = IRANSHAHR_LITERARY_PIECES.length;
  out.activePlayableCount = ACTIVE_PLAYABLE_COUNT;
  out.solvedCount = solvedCount;
  out.totalSolvedCount = totalSolvedCount;
  out.shahnamehTotalCount = SHAHNAMEH_BOOK_PIECE_IDS.length;
  out.shahnamehSolvedCount = shahnamehSolvedCount;
  out.shahnamehCompleted = shahnamehSolvedCount >= SHAHNAMEH_BOOK_PIECE_IDS.length;
  out.saadiTotalCount = SAADI_BOOK_PIECE_IDS.length;
  out.saadiSolvedCount = saadiSolvedCount;
  out.saadiCompleted = saadiCompleted;
  out.saadiBookCompleted = saadiCompleted;
  out.rumiTotalCount = RUMI_BOOK_PIECE_IDS.length;
  out.rumiSolvedCount = rumiSolvedCount;
  out.rumiCompleted = rumiCompleted;
  out.rumiBookCompleted = rumiCompleted;
  out.kalilaTotalCount = KALILA_BOOK_PIECE_IDS.length;
  out.kalilaSolvedCount = kalilaSolvedCount;
  out.kalilaCompleted = kalilaCompleted;
  out.kalilaBookCompleted = kalilaCompleted;
  out.nowruzTotalCount = NOWRUZ_BOOK_PIECE_IDS.length;
  out.nowruzSolvedCount = nowruzSolvedCount;
  out.nowruzCompleted = nowruzCompleted;
  out.nowruzBookCompleted = nowruzCompleted;
  out.allLiteraryPiecesCompleted = allLiteraryPiecesCompleted;
  out.allLiteraryBlessingRatio = allLiteraryBlessingRatio;
  out.allLiteraryBlessingPercent = Math.round(allLiteraryBlessingRatio * 100);
  out.multiverseGateUnlocked = multiverseGateUnlocked;
  out.sevenLaborsProgress = sevenLaborsProgress;
  out.hasOxHeadMace = hasOxHeadMace;
  out.simorghSolved = simorghSolved;
  out.simorghChoiceId = simorghRecord?.chosenChoiceId ?? '';
  out.simorghRescueShieldCharges = simorghSolved ? rescueCharges : 0;
  out.simorghRescueReady = simorghSolved && rescueCharges > 0;
  out.spiritAuraBonusRatio = spiritAura;
  out.spiritAuraBonusPercent = Math.round(spiritAura * 100);
  out.crisisMoraleShieldRatio = crisisShield;
  out.crisisMoraleShieldPercent = Math.round(crisisShield * 100);
  out.spiritMoraleBonusPoints = Math.floor(rawMoralePoints);
  out.armyPowerBonusRatio = armyPowerBonus;
  out.armyPowerBonusPercent = Math.round(armyPowerBonus * 100);
  out.heroPowerBonusRatio = heroPowerBonus;
  out.heroPowerBonusPercent = Math.round(heroPowerBonus * 100);
  out.cityUnityBonusRatio = cityUnityBonus;
  out.cityUnityBonusPercent = Math.round(cityUnityBonus * 100);
  out.researchSpeedBonusRatio = researchSpeedBonus;
  out.researchSpeedBonusPercent = Math.round(researchSpeedBonus * 100);
  out.marketTradeBonusRatio = marketTradeBonus;
  out.marketTradeBonusPercent = Math.round(marketTradeBonus * 100);
  out.diplomacyReputationBonusRatio = diplomacyReputationBonus;
  out.diplomacyReputationBonusPercent = Math.round(diplomacyReputationBonus * 100);
  out.taxRevenueBonusRatio = taxRevenueBonus;
  out.taxRevenueBonusPercent = Math.round(taxRevenueBonus * 100);
  out.socialUnrestRatio = socialUnrest;
  out.socialUnrestPercent = Math.round(socialUnrest * 100);
  out.corruptionImmunityActive = corruptionImmunityActive;
  out.corruptionShieldRatio = corruptionShield;
  out.corruptionShieldPercent = Math.round(corruptionShield * 100);
  out.famineReliefActive = famineReliefActive;
  out.famineProtectionRatio = famineProtection;
  out.famineProtectionPercent = Math.round(famineProtection * 100);
  out.productionSpeedBonusRatio = productionSpeedBonus;
  out.productionSpeedBonusPercent = Math.round(productionSpeedBonus * 100);
  out.specializedPowerBonusRatio = specializedPowerBonus;
  out.specializedPowerBonusPercent = Math.round(specializedPowerBonus * 100);
  out.defenseVulnerabilityRatio = defenseVulnerability;
  out.defenseVulnerabilityPercent = Math.round(defenseVulnerability * 100);
  out.reincarnationSpeedBonusRatio = reincarnationSpeedBonus;
  out.reincarnationSpeedBonusPercent = Math.round(reincarnationSpeedBonus * 100);
  out.soulEssenceBonusRatio = soulEssenceBonus;
  out.soulEssenceBonusPercent = Math.round(soulEssenceBonus * 100);
  out.daoHallGrowthBonusRatio = daoHallGrowthBonus;
  out.daoHallGrowthBonusPercent = Math.round(daoHallGrowthBonus * 100);
  out.tacticalAdvantageBonusRatio = tacticalAdvantageBonus;
  out.tacticalAdvantageBonusPercent = Math.round(tacticalAdvantageBonus * 100);
  out.spaceAscensionBonusRatio = spaceAscensionBonus;
  out.spaceAscensionBonusPercent = Math.round(spaceAscensionBonus * 100);
  out.earthquakeShockRatio = earthquakeShock;
  out.earthquakeShockPercent = Math.round(earthquakeShock * 100);
  out.groupDefenseBonusRatio = groupDefenseBonus;
  out.groupDefenseBonusPercent = Math.round(groupDefenseBonus * 100);
  out.internalDiscordRatio = internalDiscord;
  out.internalDiscordPercent = Math.round(internalDiscord * 100);
  out.internalSecurityBonusRatio = internalSecurityBonus;
  out.internalSecurityBonusPercent = Math.round(internalSecurityBonus * 100);
  out.armyMoraleModifierRatio = armyMoraleModifier;
  out.armyMoraleModifierPercent = Math.round(armyMoraleModifier * 100);
  out.miningEfficiencyBonusRatio = miningEfficiencyBonus;
  out.miningEfficiencyBonusPercent = Math.round(miningEfficiencyBonus * 100);
  out.climateStabilityBonusRatio = climateStabilityBonus;
  out.climateStabilityBonusPercent = Math.round(climateStabilityBonus * 100);
  out.shortTermPrestigeBonusRatio = shortTermPrestigeBonus;
  out.shortTermPrestigeBonusPercent = Math.round(shortTermPrestigeBonus * 100);
  out.counterEspionageDefenseBonusRatio = counterEspionageDefenseBonus;
  out.counterEspionageDefenseBonusPercent = Math.round(counterEspionageDefenseBonus * 100);
  out.daoTabletResearchBonusRatio = daoTabletResearchBonus;
  out.daoTabletResearchBonusPercent = Math.round(daoTabletResearchBonus * 100);
  out.environmentalCorruptionRatio = environmentalCorruption;
  out.environmentalCorruptionPercent = Math.round(environmentalCorruption * 100);
  out.nowruzFoodGrowthBonusRatio = nowruzFoodGrowthBonus;
  out.nowruzFoodGrowthBonusPercent = Math.round(nowruzFoodGrowthBonus * 100);
  out.nowruzOriginEnergyBonusRatio = nowruzOriginEnergyBonus;
  out.nowruzOriginEnergyBonusPercent = Math.round(nowruzOriginEnergyBonus * 100);
  out.revealedBeaconsCount = revealedBeacons;
  out.flagSimorghFeather = flagSimorghFeather;
  out.flagCorruptVizier = flagCorruptVizier;
  out.flagSardarTrusted = flagSardarTrusted;
  out.flagSardarPurged = flagSardarPurged;
  out.advisorCyrus = advisorCyrus;
  out.advisorRostam = advisorRostam;
  out.advisorKhajehNasir = advisorKhajehNasir;
  out.diplomacySpeedModifierRatio = diplomacyMod;
  out.heroPowerAdvisorModifierRatio = heroAdvisorMod;
  out.firstStrikeRiskModifierRatio = firstStrikeRiskMod;
  out.researchSpeedAdvisorModifierRatio = researchAdvisorMod;
  out.totalAttempts = totalAttempts;

  return out;
}

export function computeLiterarySnapshot(
  save?: Partial<
    Pick<
      IranShahrSaveData,
      'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'
    >
  > | null,
  operational?: Partial<LiteraryOperationalState> | null,
): LiterarySnapshot {
  return computeLiterarySnapshotInto(createEmptyLiterarySnapshot(), save, operational);
}

/**
 * Atomic resolution of a literary choice:
 * - Prevents duplicate reward once solved.
 * - Enforces required narrative flags cleanly (`SIMORGH_FEATHER` on White Demon Cave).
 * - Applies plant/harvest flag modifiers (`SARDAR_TRUSTED`, `SARDAR_PURGED`, `CORRUPT_VIZIER`, `rostam <= -3`).
 * - Advances `sevenLaborsProgress` toward 7 using `updateSevenLaborsInSave`.
 * - Applies real negative consequences with anti-soft-lock floors.
 * - Preserves `schemaVersion: 2`.
 */
export function resolveLiteraryChoice(
  save: IranShahrSaveData | null | undefined,
  operational: LiteraryOperationalState | null | undefined,
  pieceId: string,
  choiceId: string,
  nowTimestamp = Date.now(),
): LiteraryChoiceResolution {
  const safeSave = save && isPlainObject(save) ? save : getInitialIranShahrSaveData();
  const safeOp = sanitizeLiteraryOperationalState(operational);
  const safeNow = Number.isFinite(nowTimestamp) && nowTimestamp >= 0 ? Math.floor(nowTimestamp) : Date.now();
  const curLabors = Math.floor(clampFinite(safeSave.sevenLaborsProgress, 0, 7, 0));

  const encounter = getLiteraryEncounterById(pieceId);
  if (!encounter) {
    return {
      ok: false,
      reason: 'invalid_piece',
      messageFa: 'قطعه ادبی مورد نظر یافت نشد.',
      nextSave: safeSave,
      nextOperational: safeOp,
      soulEssenceDelta: 0,
      moraleDelta: 0,
      rescueShieldActivated: false,
      revealedBeaconsDelta: 0,
      sevenLaborsProgressAfter: curLabors,
    };
  }

  if (!encounter.isActivePlayable) {
    return {
      ok: false,
      reason: 'not_yet_playable',
      messageFa: 'این برگ از دفتر حکمت به‌زودی گشوده می‌شود.',
      nextSave: safeSave,
      nextOperational: safeOp,
      soulEssenceDelta: 0,
      moraleDelta: 0,
      rescueShieldActivated: false,
      revealedBeaconsDelta: 0,
      sevenLaborsProgressAfter: curLabors,
    };
  }

  const alreadySolved = Boolean(
    safeSave.solvedLiteraryPieces?.[pieceId] || safeOp.records[pieceId]?.solved,
  );
  if (alreadySolved) {
    return {
      ok: false,
      reason: 'already_solved',
      messageFa: 'این آیین پیش‌تر انجام شده و برکت آن در ایران‌شهر ثبت شده است.',
      nextSave: safeSave,
      nextOperational: safeOp,
      soulEssenceDelta: 0,
      moraleDelta: 0,
      rescueShieldActivated: false,
      revealedBeaconsDelta: 0,
      sevenLaborsProgressAfter: curLabors,
    };
  }

  const choice = encounter.choices.find((c) => c.id === choiceId);
  if (!choice) {
    return {
      ok: false,
      reason: 'invalid_choice',
      messageFa: 'گزینه انتخاب‌شده نامعتبر است.',
      nextSave: safeSave,
      nextOperational: safeOp,
      soulEssenceDelta: 0,
      moraleDelta: 0,
      rescueShieldActivated: false,
      revealedBeaconsDelta: 0,
      sevenLaborsProgressAfter: curLabors,
    };
  }

  if (choice.requiredFlag && !safeOp.narrativeFlags[choice.requiredFlag]) {
    return {
      ok: false,
      reason: 'flag_required',
      messageFa:
        choice.lockedHintFa ??
        `برای اجرای این گزینه به نشان «${NARRATIVE_FLAG_LABELS_FA[choice.requiredFlag]}» نیاز دارید.`,
      nextSave: safeSave,
      nextOperational: safeOp,
      soulEssenceDelta: 0,
      moraleDelta: 0,
      rescueShieldActivated: false,
      revealedBeaconsDelta: 0,
      sevenLaborsProgressAfter: curLabors,
    };
  }

  const curGold = clampFinite(safeSave.gatheredPlunder?.gold, 0, Number.MAX_SAFE_INTEGER, 0);
  const curEnergy = clampFinite(safeSave.gatheredPlunder?.energy, 0, Number.MAX_SAFE_INTEGER, 0);
  const curStone = clampFinite(safeSave.gatheredPlunder?.stone, 0, Number.MAX_SAFE_INTEGER, 0);
  const curRelics = Array.isArray(safeSave.gatheredPlunder?.rareRelics)
    ? [...safeSave.gatheredPlunder.rareRelics]
    : [];

  const costGold = Math.floor(clampFinite(choice.cost?.gold, 0, Number.MAX_SAFE_INTEGER, 0));
  const costEnergy = Math.floor(clampFinite(choice.cost?.energy, 0, Number.MAX_SAFE_INTEGER, 0));
  const costStone = Math.floor(clampFinite(choice.cost?.stone, 0, Number.MAX_SAFE_INTEGER, 0));

  if (curGold < costGold || curEnergy < costEnergy || curStone < costStone) {
    return {
      ok: false,
      reason: 'insufficient_resources',
      messageFa: 'طلا، انرژی یا سنگ خزانه برای اجرای این آیین کافی نیست.',
      nextSave: safeSave,
      nextOperational: safeOp,
      soulEssenceDelta: 0,
      moraleDelta: 0,
      rescueShieldActivated: false,
      revealedBeaconsDelta: 0,
      sevenLaborsProgressAfter: curLabors,
    };
  }

  const outcome = choice.outcome;
  let goldDelta = Math.trunc(clampFinite(outcome.goldDelta, -100000, 100000, 0));
  let energyDelta = Math.trunc(clampFinite(outcome.energyDelta, -100000, 100000, 0));
  const stoneDelta = Math.trunc(clampFinite(outcome.stoneDelta, -100000, 100000, 0));

  // Percentage deltas (e.g. Kavian Flag -15% gold, Jam Cup -25% origin energy)
  const goldPercentDelta = clampFinite(outcome.goldPercentDelta, -0.9, 1, 0);
  const energyPercentDelta = clampFinite(outcome.energyPercentDelta, -0.9, 1, 0);
  if (goldPercentDelta !== 0) {
    goldDelta += Math.round(Math.max(0, curGold - costGold) * goldPercentDelta);
  }
  if (energyPercentDelta !== 0) {
    energyDelta += Math.round(Math.max(0, curEnergy - costEnergy) * energyPercentDelta);
  }

  const extraNotes: string[] = [];
  let reactiveBarkFa: string | undefined;

  // Harvest conditional flags for Seven Labors (IR-13)
  let nextLabors = curLabors;
  let effectiveMarksSolved = outcome.marksSolved;
  if (pieceId === SEVEN_LABORS_PIECE_ID && outcome.sevenLaborsAdvance) {
    const advance = Math.floor(clampFinite(outcome.sevenLaborsAdvance, 1, 7, 1));
    const isFirstLabor = curLabors === 0;
    let damageMult = 1;

    if (isFirstLabor && safeOp.narrativeFlags.SARDAR_TRUSTED) {
      damageMult *= 0.5;
      extraNotes.push('حمایت سردار مورد اعتماد، آسیب خوان اول را ۵۰٪ کاست.');
    }
    if (safeOp.narrativeFlags.SARDAR_PURGED) {
      damageMult *= 1.15;
      extraNotes.push('پیامد برکناری سردار، تلفات را ۱۵٪ افزایش داد.');
    }
    if (isFirstLabor && safeOp.advisorAlignment.rostam <= ADVISOR_ALIGNMENT_MIN) {
      damageMult *= 1.1;
      reactiveBarkFa = getAdvisorReactionBarkFa('rostam', safeOp.advisorAlignment.rostam);
      extraNotes.push(`ریسک ضربه اول +۱۰٪ — ${reactiveBarkFa}`);
    }

    if (energyDelta < 0) {
      energyDelta = -Math.max(1, Math.round(Math.abs(energyDelta) * damageMult));
    }
    if (goldDelta < 0) {
      goldDelta = -Math.max(1, Math.round(Math.abs(goldDelta) * damageMult));
    }

    nextLabors = Math.min(7, curLabors + advance);
    effectiveMarksSolved = nextLabors >= 7;
  }

  // Harvest conditional flag for White Demon Cave (IR-15): CORRUPT_VIZIER (-25% defense -> +25% loss)
  if (pieceId === WHITE_DEMON_CAVE_PIECE_ID && safeOp.narrativeFlags.CORRUPT_VIZIER) {
    if (energyDelta < 0) {
      energyDelta = Math.round(energyDelta * 1.25);
    }
    if (goldDelta < 0) {
      goldDelta = Math.round(goldDelta * 1.25);
    }
    extraNotes.push(`خیانت وزیر فاسد دفاع را ۲۵٪ کاست! ${HAFEZ_CORRUPT_VIZIER_IRONY_FA}`);
  }

  const resetsDarknessAndUnrest = Boolean(outcome.resetsDarknessAndUnrest);
  const unlocksMultiverseGate = Boolean(outcome.unlocksMultiverseGate);
  const moraleDelta = Math.trunc(
    clampFinite(
      outcome.moraleDelta,
      -SIMORGH_MAX_MORALE_BONUS_POINTS,
      resetsDarknessAndUnrest ? SIMORGH_MAX_MORALE_SCORE : SIMORGH_MAX_MORALE_BONUS_POINTS,
      0,
    ),
  );
  const soulEssenceDelta = Math.floor(clampFinite(outcome.soulEssenceDelta, 0, 1000, 0));
  const rescueShieldDelta = Math.floor(clampFinite(outcome.rescueShieldCharges, 0, 5, 0));
  const spiritAuraAdd = clampFinite(outcome.spiritAuraBonusRatio, 0, SIMORGH_MAX_SPIRIT_AURA_RATIO, 0);
  const crisisShieldAdd = clampFinite(outcome.crisisMoraleShieldRatio, 0, SIMORGH_MAX_CRISIS_SHIELD_RATIO, 0);
  const armyPowerAdd = clampFinite(
    outcome.armyPowerBonusRatio,
    MIN_ARMY_POWER_BONUS_RATIO,
    MAX_ARMY_POWER_BONUS_RATIO,
    0,
  );
  const heroPowerAdd = clampFinite(outcome.heroPowerBonusRatio, 0, MAX_HERO_POWER_BONUS_RATIO, 0);
  const cityUnityAdd = clampFinite(
    outcome.cityUnityBonusRatio,
    MIN_CITY_UNITY_BONUS_RATIO,
    MAX_CITY_UNITY_BONUS_RATIO,
    0,
  );
  const researchSpeedAdd = clampFinite(outcome.researchSpeedBonusRatio, 0, MAX_RESEARCH_SPEED_BONUS_RATIO, 0);
  const marketTradeAdd = clampFinite(
    outcome.marketTradeBonusRatio,
    MIN_MARKET_TRADE_BONUS_RATIO,
    MAX_MARKET_TRADE_BONUS_RATIO,
    0,
  );
  const diplomacyReputationAdd = clampFinite(
    outcome.diplomacyReputationBonusRatio,
    MIN_DIPLOMACY_REPUTATION_BONUS_RATIO,
    MAX_DIPLOMACY_REPUTATION_BONUS_RATIO,
    0,
  );
  const taxRevenueAdd = clampFinite(
    outcome.taxRevenueBonusRatio,
    MIN_TAX_REVENUE_BONUS_RATIO,
    MAX_TAX_REVENUE_BONUS_RATIO,
    0,
  );
  const socialUnrestAdd = clampFinite(outcome.socialUnrestRatio, 0, MAX_SOCIAL_UNREST_RATIO, 0);
  const corruptionImmunityAdd = Boolean(outcome.corruptionImmunityGranted);
  const corruptionShieldAdd = clampFinite(
    outcome.corruptionShieldRatio,
    0,
    MAX_CORRUPTION_SHIELD_RATIO,
    0,
  );
  const famineReliefAdd = Boolean(outcome.famineReliefGranted);
  const famineProtectionAdd = clampFinite(
    outcome.famineProtectionRatio,
    0,
    MAX_FAMINE_PROTECTION_RATIO,
    0,
  );
  const productionSpeedAdd = clampFinite(
    outcome.productionSpeedBonusRatio,
    MIN_PRODUCTION_SPEED_BONUS_RATIO,
    MAX_PRODUCTION_SPEED_BONUS_RATIO,
    0,
  );
  const specializedPowerAdd = clampFinite(
    outcome.specializedPowerBonusRatio,
    0,
    MAX_SPECIALIZED_POWER_BONUS_RATIO,
    0,
  );
  const defenseVulnerabilityAdd = clampFinite(
    outcome.defenseVulnerabilityRatio,
    0,
    MAX_DEFENSE_VULNERABILITY_RATIO,
    0,
  );
  const reincarnationSpeedAdd = clampFinite(
    outcome.reincarnationSpeedBonusRatio,
    0,
    MAX_REINCARNATION_SPEED_BONUS_RATIO,
    0,
  );
  const soulEssenceRatioAdd = clampFinite(
    outcome.soulEssenceBonusRatio,
    0,
    MAX_SOUL_ESSENCE_BONUS_RATIO,
    0,
  );
  const daoHallGrowthAdd = clampFinite(
    outcome.daoHallGrowthBonusRatio,
    MIN_DAO_HALL_GROWTH_BONUS_RATIO,
    MAX_DAO_HALL_GROWTH_BONUS_RATIO,
    0,
  );
  const tacticalAdvantageAdd = clampFinite(
    outcome.tacticalAdvantageBonusRatio,
    0,
    MAX_TACTICAL_ADVANTAGE_BONUS_RATIO,
    0,
  );
  const spaceAscensionAdd = clampFinite(
    outcome.spaceAscensionBonusRatio,
    0,
    MAX_SPACE_ASCENSION_BONUS_RATIO,
    0,
  );
  const earthquakeShockAdd = clampFinite(
    outcome.earthquakeShockRatio,
    0,
    MAX_EARTHQUAKE_SHOCK_RATIO,
    0,
  );
  const groupDefenseAdd = clampFinite(
    outcome.groupDefenseBonusRatio,
    0,
    MAX_GROUP_DEFENSE_BONUS_RATIO,
    0,
  );
  const internalDiscordAdd = clampFinite(
    outcome.internalDiscordRatio,
    0,
    MAX_INTERNAL_DISCORD_RATIO,
    0,
  );
  const internalSecurityAdd = clampFinite(
    outcome.internalSecurityBonusRatio,
    MIN_INTERNAL_SECURITY_BONUS_RATIO,
    MAX_INTERNAL_SECURITY_BONUS_RATIO,
    0,
  );
  const armyMoraleModAdd = clampFinite(
    outcome.armyMoraleModifierRatio,
    MIN_ARMY_MORALE_MODIFIER_RATIO,
    MAX_ARMY_MORALE_MODIFIER_RATIO,
    0,
  );
  const miningEfficiencyAdd = clampFinite(
    outcome.miningEfficiencyBonusRatio,
    MIN_MINING_EFFICIENCY_BONUS_RATIO,
    MAX_MINING_EFFICIENCY_BONUS_RATIO,
    0,
  );
  const climateStabilityAdd = clampFinite(
    outcome.climateStabilityBonusRatio,
    0,
    MAX_CLIMATE_STABILITY_BONUS_RATIO,
    0,
  );
  const shortTermPrestigeAdd = clampFinite(
    outcome.shortTermPrestigeBonusRatio,
    0,
    MAX_SHORT_TERM_PRESTIGE_BONUS_RATIO,
    0,
  );
  const counterEspionageDefenseAdd = clampFinite(
    outcome.counterEspionageDefenseBonusRatio,
    0,
    MAX_COUNTER_ESPIONAGE_DEFENSE_BONUS_RATIO,
    0,
  );
  const daoTabletResearchAdd = clampFinite(
    outcome.daoTabletResearchBonusRatio,
    0,
    MAX_DAO_TABLET_RESEARCH_BONUS_RATIO,
    0,
  );
  const environmentalCorruptionAdd = clampFinite(
    outcome.environmentalCorruptionRatio,
    0,
    MAX_ENVIRONMENTAL_CORRUPTION_RATIO,
    0,
  );
  const nowruzFoodGrowthAdd = clampFinite(
    outcome.nowruzFoodGrowthBonusRatio,
    0,
    MAX_NOWRUZ_FOOD_GROWTH_BONUS_RATIO,
    0,
  );
  const nowruzOriginEnergyAdd = clampFinite(
    outcome.nowruzOriginEnergyBonusRatio,
    0,
    MAX_NOWRUZ_ORIGIN_ENERGY_BONUS_RATIO,
    0,
  );
  const revealedBeaconsDelta = Math.floor(clampFinite(outcome.revealedBeaconsDelta, 0, MAX_REVEALED_BEACONS, 0));

  // Apply resource changes with anti-soft-lock floors on negative penalties
  const goldAfterCost = Math.max(0, curGold - costGold);
  let nextGold: number;
  if (goldDelta < 0) {
    const goldFloor =
      pieceId === SIMORGH_FEATHER_PIECE_ID ? 0 : Math.min(goldAfterCost, LITERARY_MIN_GOLD_FLOOR);
    nextGold = Math.max(goldFloor, goldAfterCost + goldDelta);
  } else {
    nextGold = Math.max(0, goldAfterCost + goldDelta);
  }

  const energyAfterCost = Math.max(0, curEnergy - costEnergy);
  let nextEnergy: number;
  if (energyDelta < 0) {
    const energyFloor = Math.min(energyAfterCost, SIMORGH_MIN_ENERGY_FLOOR);
    nextEnergy = Math.max(energyFloor, energyAfterCost + energyDelta);
  } else {
    nextEnergy = Math.max(0, energyAfterCost + energyDelta);
  }

  const nextStone = Math.floor(Math.max(0, curStone - costStone + stoneDelta));
  nextGold = Math.floor(nextGold);
  nextEnergy = Math.floor(nextEnergy);

  const relicsSet = new Set<string>(curRelics);
  let grantedRelic: string | undefined;
  if (outcome.relicGranted && typeof outcome.relicGranted === 'string') {
    relicsSet.add(outcome.relicGranted);
    grantedRelic = outcome.relicGranted;
  }

  let baseNextSave: IranShahrSaveData = {
    ...safeSave,
    schemaVersion: 2,
    unlockedMonuments: isPlainObject(safeSave.unlockedMonuments)
      ? { ...safeSave.unlockedMonuments }
      : {},
    solvedLiteraryPieces: isPlainObject(safeSave.solvedLiteraryPieces)
      ? { ...safeSave.solvedLiteraryPieces }
      : {},
    gatheredPlunder: {
      gold: nextGold,
      energy: nextEnergy,
      stone: nextStone,
      rareRelics: Array.from(relicsSet),
    },
    lastUpdatedTimestamp: safeNow,
  };

  if (nextLabors !== curLabors) {
    baseNextSave = {
      ...updateSevenLaborsInSave(baseNextSave, nextLabors),
      lastUpdatedTimestamp: safeNow,
    };
  }

  const nextSave = effectiveMarksSolved
    ? {
        ...solveIranShahrLiteraryInSave(baseNextSave, pieceId),
        lastUpdatedTimestamp: safeNow,
      }
    : baseNextSave;

  // Apply flags & advisor alignment updates
  const nextFlags: NarrativeFlagsMap = { ...safeOp.narrativeFlags };
  const triggeredFlags: NarrativeFlagId[] = [];
  if (outcome.setsFlags && outcome.setsFlags.length > 0) {
    for (let i = 0; i < outcome.setsFlags.length; i += 1) {
      const f = outcome.setsFlags[i];
      if (!nextFlags[f]) {
        triggeredFlags.push(f);
      }
      nextFlags[f] = true;
    }
  }

  const nextAlignment: AdvisorAlignmentMap = { ...safeOp.advisorAlignment };
  if (outcome.advisorDeltas) {
    for (let i = 0; i < ALL_ADVISOR_IDS.length; i += 1) {
      const advId = ALL_ADVISOR_IDS[i];
      const delta = outcome.advisorDeltas[advId];
      if (typeof delta === 'number' && Number.isFinite(delta) && delta !== 0) {
        const updated = Math.max(
          ADVISOR_ALIGNMENT_MIN,
          Math.min(ADVISOR_ALIGNMENT_MAX, nextAlignment[advId] + Math.trunc(delta)),
        );
        nextAlignment[advId] = updated;
        if (!reactiveBarkFa && (updated === ADVISOR_ALIGNMENT_MAX || updated === ADVISOR_ALIGNMENT_MIN)) {
          reactiveBarkFa = getAdvisorReactionBarkFa(advId, updated);
        }
      }
    }
  }

  const isProgressiveStep = pieceId === SEVEN_LABORS_PIECE_ID && !effectiveMarksSolved && outcome.sevenLaborsAdvance;
  const grantStepRewards = effectiveMarksSolved || Boolean(isProgressiveStep);

  const composedOutcomeFa =
    extraNotes.length > 0
      ? `${outcome.narrativeResultFa} ${extraNotes.join(' ')}`
      : isProgressiveStep
        ? `${outcome.narrativeResultFa} (پیشرفت: خوان ${nextLabors.toLocaleString('fa-IR')} از ۷)`
        : outcome.narrativeResultFa;

  const prevRecord = safeOp.records[pieceId];
  const nextRecord: LiteraryPieceRecord = {
    solved: effectiveMarksSolved,
    chosenChoiceId: choice.id,
    attempts: (prevRecord?.attempts ?? 0) + 1,
    lastOutcomeFa: composedOutcomeFa,
    rescueShieldCharges: effectiveMarksSolved
      ? Math.min(10, (prevRecord?.rescueShieldCharges ?? 0) + rescueShieldDelta)
      : prevRecord?.rescueShieldCharges ?? 0,
    spiritAuraBonusRatio: effectiveMarksSolved
      ? roundTo(
          Math.min(
            SIMORGH_MAX_SPIRIT_AURA_RATIO,
            (prevRecord?.spiritAuraBonusRatio ?? 0) + spiritAuraAdd,
          ),
          4,
        )
      : prevRecord?.spiritAuraBonusRatio ?? 0,
    crisisMoraleShieldRatio: effectiveMarksSolved
      ? roundTo(
          Math.min(
            SIMORGH_MAX_CRISIS_SHIELD_RATIO,
            (prevRecord?.crisisMoraleShieldRatio ?? 0) + crisisShieldAdd,
          ),
          4,
        )
      : prevRecord?.crisisMoraleShieldRatio ?? 0,
    armyPowerBonusRatio: grantStepRewards
      ? roundTo(
          clampFinite(
            (prevRecord?.armyPowerBonusRatio ?? 0) + armyPowerAdd,
            MIN_ARMY_POWER_BONUS_RATIO,
            MAX_ARMY_POWER_BONUS_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.armyPowerBonusRatio ?? 0,
    heroPowerBonusRatio: grantStepRewards
      ? roundTo(
          Math.min(
            MAX_HERO_POWER_BONUS_RATIO,
            (prevRecord?.heroPowerBonusRatio ?? 0) + heroPowerAdd,
          ),
          4,
        )
      : prevRecord?.heroPowerBonusRatio ?? 0,
    cityUnityBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.cityUnityBonusRatio ?? 0) + cityUnityAdd,
            MIN_CITY_UNITY_BONUS_RATIO,
            MAX_CITY_UNITY_BONUS_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.cityUnityBonusRatio ?? 0,
    researchSpeedBonusRatio: grantStepRewards
      ? roundTo(
          Math.min(
            MAX_RESEARCH_SPEED_BONUS_RATIO,
            (prevRecord?.researchSpeedBonusRatio ?? 0) + researchSpeedAdd,
          ),
          4,
        )
      : prevRecord?.researchSpeedBonusRatio ?? 0,
    marketTradeBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.marketTradeBonusRatio ?? 0) + marketTradeAdd,
            MIN_MARKET_TRADE_BONUS_RATIO,
            MAX_MARKET_TRADE_BONUS_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.marketTradeBonusRatio ?? 0,
    diplomacyReputationBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.diplomacyReputationBonusRatio ?? 0) + diplomacyReputationAdd,
            MIN_DIPLOMACY_REPUTATION_BONUS_RATIO,
            MAX_DIPLOMACY_REPUTATION_BONUS_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.diplomacyReputationBonusRatio ?? 0,
    taxRevenueBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.taxRevenueBonusRatio ?? 0) + taxRevenueAdd,
            MIN_TAX_REVENUE_BONUS_RATIO,
            MAX_TAX_REVENUE_BONUS_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.taxRevenueBonusRatio ?? 0,
    socialUnrestRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.socialUnrestRatio ?? 0) + socialUnrestAdd,
            0,
            MAX_SOCIAL_UNREST_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.socialUnrestRatio ?? 0,
    corruptionImmunityActive: effectiveMarksSolved
      ? Boolean(prevRecord?.corruptionImmunityActive || corruptionImmunityAdd)
      : Boolean(prevRecord?.corruptionImmunityActive),
    corruptionShieldRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.corruptionShieldRatio ?? 0) + corruptionShieldAdd,
            0,
            MAX_CORRUPTION_SHIELD_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.corruptionShieldRatio ?? 0,
    famineReliefActive: effectiveMarksSolved
      ? Boolean(prevRecord?.famineReliefActive || famineReliefAdd)
      : Boolean(prevRecord?.famineReliefActive),
    famineProtectionRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.famineProtectionRatio ?? 0) + famineProtectionAdd,
            0,
            MAX_FAMINE_PROTECTION_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.famineProtectionRatio ?? 0,
    productionSpeedBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.productionSpeedBonusRatio ?? 0) + productionSpeedAdd,
            MIN_PRODUCTION_SPEED_BONUS_RATIO,
            MAX_PRODUCTION_SPEED_BONUS_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.productionSpeedBonusRatio ?? 0,
    specializedPowerBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.specializedPowerBonusRatio ?? 0) + specializedPowerAdd,
            0,
            MAX_SPECIALIZED_POWER_BONUS_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.specializedPowerBonusRatio ?? 0,
    defenseVulnerabilityRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.defenseVulnerabilityRatio ?? 0) + defenseVulnerabilityAdd,
            0,
            MAX_DEFENSE_VULNERABILITY_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.defenseVulnerabilityRatio ?? 0,
    reincarnationSpeedBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.reincarnationSpeedBonusRatio ?? 0) + reincarnationSpeedAdd,
            0,
            MAX_REINCARNATION_SPEED_BONUS_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.reincarnationSpeedBonusRatio ?? 0,
    soulEssenceBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.soulEssenceBonusRatio ?? 0) + soulEssenceRatioAdd,
            0,
            MAX_SOUL_ESSENCE_BONUS_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.soulEssenceBonusRatio ?? 0,
    daoHallGrowthBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.daoHallGrowthBonusRatio ?? 0) + daoHallGrowthAdd,
            MIN_DAO_HALL_GROWTH_BONUS_RATIO,
            MAX_DAO_HALL_GROWTH_BONUS_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.daoHallGrowthBonusRatio ?? 0,
    tacticalAdvantageBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.tacticalAdvantageBonusRatio ?? 0) + tacticalAdvantageAdd,
            0,
            MAX_TACTICAL_ADVANTAGE_BONUS_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.tacticalAdvantageBonusRatio ?? 0,
    spaceAscensionBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.spaceAscensionBonusRatio ?? 0) + spaceAscensionAdd,
            0,
            MAX_SPACE_ASCENSION_BONUS_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.spaceAscensionBonusRatio ?? 0,
    earthquakeShockRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.earthquakeShockRatio ?? 0) + earthquakeShockAdd,
            0,
            MAX_EARTHQUAKE_SHOCK_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.earthquakeShockRatio ?? 0,
    groupDefenseBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.groupDefenseBonusRatio ?? 0) + groupDefenseAdd,
            0,
            MAX_GROUP_DEFENSE_BONUS_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.groupDefenseBonusRatio ?? 0,
    internalDiscordRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.internalDiscordRatio ?? 0) + internalDiscordAdd,
            0,
            MAX_INTERNAL_DISCORD_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.internalDiscordRatio ?? 0,
    internalSecurityBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.internalSecurityBonusRatio ?? 0) + internalSecurityAdd,
            MIN_INTERNAL_SECURITY_BONUS_RATIO,
            MAX_INTERNAL_SECURITY_BONUS_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.internalSecurityBonusRatio ?? 0,
    armyMoraleModifierRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.armyMoraleModifierRatio ?? 0) + armyMoraleModAdd,
            MIN_ARMY_MORALE_MODIFIER_RATIO,
            MAX_ARMY_MORALE_MODIFIER_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.armyMoraleModifierRatio ?? 0,
    miningEfficiencyBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.miningEfficiencyBonusRatio ?? 0) + miningEfficiencyAdd,
            MIN_MINING_EFFICIENCY_BONUS_RATIO,
            MAX_MINING_EFFICIENCY_BONUS_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.miningEfficiencyBonusRatio ?? 0,
    climateStabilityBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.climateStabilityBonusRatio ?? 0) + climateStabilityAdd,
            0,
            MAX_CLIMATE_STABILITY_BONUS_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.climateStabilityBonusRatio ?? 0,
    shortTermPrestigeBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.shortTermPrestigeBonusRatio ?? 0) + shortTermPrestigeAdd,
            0,
            MAX_SHORT_TERM_PRESTIGE_BONUS_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.shortTermPrestigeBonusRatio ?? 0,
    counterEspionageDefenseBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.counterEspionageDefenseBonusRatio ?? 0) + counterEspionageDefenseAdd,
            0,
            MAX_COUNTER_ESPIONAGE_DEFENSE_BONUS_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.counterEspionageDefenseBonusRatio ?? 0,
    daoTabletResearchBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.daoTabletResearchBonusRatio ?? 0) + daoTabletResearchAdd,
            0,
            MAX_DAO_TABLET_RESEARCH_BONUS_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.daoTabletResearchBonusRatio ?? 0,
    environmentalCorruptionRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.environmentalCorruptionRatio ?? 0) + environmentalCorruptionAdd,
            0,
            MAX_ENVIRONMENTAL_CORRUPTION_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.environmentalCorruptionRatio ?? 0,
    nowruzFoodGrowthBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.nowruzFoodGrowthBonusRatio ?? 0) + nowruzFoodGrowthAdd,
            0,
            MAX_NOWRUZ_FOOD_GROWTH_BONUS_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.nowruzFoodGrowthBonusRatio ?? 0,
    nowruzOriginEnergyBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            (prevRecord?.nowruzOriginEnergyBonusRatio ?? 0) + nowruzOriginEnergyAdd,
            0,
            MAX_NOWRUZ_ORIGIN_ENERGY_BONUS_RATIO,
            0,
          ),
          4,
        )
      : prevRecord?.nowruzOriginEnergyBonusRatio ?? 0,
    multiverseGateUnlocked: effectiveMarksSolved
      ? Boolean(prevRecord?.multiverseGateUnlocked || unlocksMultiverseGate)
      : Boolean(prevRecord?.multiverseGateUnlocked),
    revealedBeaconsCount: effectiveMarksSolved
      ? Math.min(MAX_REVEALED_BEACONS, (prevRecord?.revealedBeaconsCount ?? 0) + revealedBeaconsDelta)
      : prevRecord?.revealedBeaconsCount ?? 0,
    soulEssenceBonusGranted: effectiveMarksSolved
      ? (prevRecord?.soulEssenceBonusGranted ?? 0) + soulEssenceDelta
      : prevRecord?.soulEssenceBonusGranted ?? 0,
    moraleDeltaApplied: moraleDelta,
    updatedAt: safeNow,
  };

  // Preserve Simorgh Phase 27 morale behavior strictly while allowing Kavian/White Demon/Nowruz shifts
  const nextMoralePoints =
    pieceId === SIMORGH_FEATHER_PIECE_ID && effectiveMarksSolved
      ? Math.floor(
          clampFinite(
            Math.max(0, safeOp.spiritMoraleBonusPoints) + Math.max(0, moraleDelta),
            0,
            SIMORGH_MAX_MORALE_BONUS_POINTS,
            0,
          ),
        )
      : resetsDarknessAndUnrest && effectiveMarksSolved
        ? Math.floor(
            clampFinite(
              Math.max(0, safeOp.spiritMoraleBonusPoints) + Math.max(0, moraleDelta),
              0,
              SIMORGH_MAX_MORALE_BONUS_POINTS,
              0,
            ),
          )
        : Math.floor(
            clampFinite(
              safeOp.spiritMoraleBonusPoints + moraleDelta,
              -SIMORGH_MAX_MORALE_BONUS_POINTS,
              SIMORGH_MAX_MORALE_BONUS_POINTS,
              0,
            ),
          );

  const nextOperational: LiteraryOperationalState = {
    version: 1,
    activeRescueShieldCharges: effectiveMarksSolved
      ? Math.min(10, safeOp.activeRescueShieldCharges + rescueShieldDelta)
      : safeOp.activeRescueShieldCharges,
    spiritAuraBonusRatio: effectiveMarksSolved
      ? roundTo(
          Math.min(
            SIMORGH_MAX_SPIRIT_AURA_RATIO,
            safeOp.spiritAuraBonusRatio + spiritAuraAdd,
          ),
          4,
        )
      : safeOp.spiritAuraBonusRatio,
    crisisMoraleShieldRatio: effectiveMarksSolved
      ? roundTo(
          Math.min(
            SIMORGH_MAX_CRISIS_SHIELD_RATIO,
            safeOp.crisisMoraleShieldRatio + crisisShieldAdd,
          ),
          4,
        )
      : safeOp.crisisMoraleShieldRatio,
    spiritMoraleBonusPoints: nextMoralePoints,
    armyPowerBonusRatio: grantStepRewards
      ? roundTo(
          clampFinite(
            safeOp.armyPowerBonusRatio + armyPowerAdd,
            MIN_ARMY_POWER_BONUS_RATIO,
            MAX_ARMY_POWER_BONUS_RATIO,
            0,
          ),
          4,
        )
      : safeOp.armyPowerBonusRatio,
    heroPowerBonusRatio: grantStepRewards
      ? roundTo(
          Math.min(
            MAX_HERO_POWER_BONUS_RATIO,
            safeOp.heroPowerBonusRatio + heroPowerAdd,
          ),
          4,
        )
      : safeOp.heroPowerBonusRatio,
    cityUnityBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            safeOp.cityUnityBonusRatio + cityUnityAdd,
            MIN_CITY_UNITY_BONUS_RATIO,
            MAX_CITY_UNITY_BONUS_RATIO,
            0,
          ),
          4,
        )
      : safeOp.cityUnityBonusRatio,
    researchSpeedBonusRatio: grantStepRewards
      ? roundTo(
          Math.min(
            MAX_RESEARCH_SPEED_BONUS_RATIO,
            safeOp.researchSpeedBonusRatio + researchSpeedAdd,
          ),
          4,
        )
      : safeOp.researchSpeedBonusRatio,
    marketTradeBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            safeOp.marketTradeBonusRatio + marketTradeAdd,
            MIN_MARKET_TRADE_BONUS_RATIO,
            MAX_MARKET_TRADE_BONUS_RATIO,
            0,
          ),
          4,
        )
      : safeOp.marketTradeBonusRatio,
    diplomacyReputationBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            safeOp.diplomacyReputationBonusRatio + diplomacyReputationAdd,
            MIN_DIPLOMACY_REPUTATION_BONUS_RATIO,
            MAX_DIPLOMACY_REPUTATION_BONUS_RATIO,
            0,
          ),
          4,
        )
      : safeOp.diplomacyReputationBonusRatio,
    taxRevenueBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            safeOp.taxRevenueBonusRatio + taxRevenueAdd,
            MIN_TAX_REVENUE_BONUS_RATIO,
            MAX_TAX_REVENUE_BONUS_RATIO,
            0,
          ),
          4,
        )
      : safeOp.taxRevenueBonusRatio,
    socialUnrestRatio:
      effectiveMarksSolved && resetsDarknessAndUnrest
        ? 0
        : effectiveMarksSolved
          ? roundTo(
              clampFinite(
                safeOp.socialUnrestRatio + socialUnrestAdd,
                0,
                MAX_SOCIAL_UNREST_RATIO,
                0,
              ),
              4,
            )
          : safeOp.socialUnrestRatio,
    corruptionImmunityActive: effectiveMarksSolved
      ? Boolean(safeOp.corruptionImmunityActive || corruptionImmunityAdd)
      : safeOp.corruptionImmunityActive,
    corruptionShieldRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            safeOp.corruptionShieldRatio + corruptionShieldAdd,
            0,
            MAX_CORRUPTION_SHIELD_RATIO,
            0,
          ),
          4,
        )
      : safeOp.corruptionShieldRatio,
    famineReliefActive: effectiveMarksSolved
      ? Boolean(safeOp.famineReliefActive || famineReliefAdd)
      : safeOp.famineReliefActive,
    famineProtectionRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            safeOp.famineProtectionRatio + famineProtectionAdd,
            0,
            MAX_FAMINE_PROTECTION_RATIO,
            0,
          ),
          4,
        )
      : safeOp.famineProtectionRatio,
    productionSpeedBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            safeOp.productionSpeedBonusRatio + productionSpeedAdd,
            MIN_PRODUCTION_SPEED_BONUS_RATIO,
            MAX_PRODUCTION_SPEED_BONUS_RATIO,
            0,
          ),
          4,
        )
      : safeOp.productionSpeedBonusRatio,
    specializedPowerBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            safeOp.specializedPowerBonusRatio + specializedPowerAdd,
            0,
            MAX_SPECIALIZED_POWER_BONUS_RATIO,
            0,
          ),
          4,
        )
      : safeOp.specializedPowerBonusRatio,
    defenseVulnerabilityRatio:
      effectiveMarksSolved && resetsDarknessAndUnrest
        ? 0
        : effectiveMarksSolved
          ? roundTo(
              clampFinite(
                safeOp.defenseVulnerabilityRatio + defenseVulnerabilityAdd,
                0,
                MAX_DEFENSE_VULNERABILITY_RATIO,
                0,
              ),
              4,
            )
          : safeOp.defenseVulnerabilityRatio,
    reincarnationSpeedBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            safeOp.reincarnationSpeedBonusRatio + reincarnationSpeedAdd,
            0,
            MAX_REINCARNATION_SPEED_BONUS_RATIO,
            0,
          ),
          4,
        )
      : safeOp.reincarnationSpeedBonusRatio,
    soulEssenceBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            safeOp.soulEssenceBonusRatio + soulEssenceRatioAdd,
            0,
            MAX_SOUL_ESSENCE_BONUS_RATIO,
            0,
          ),
          4,
        )
      : safeOp.soulEssenceBonusRatio,
    daoHallGrowthBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            safeOp.daoHallGrowthBonusRatio + daoHallGrowthAdd,
            MIN_DAO_HALL_GROWTH_BONUS_RATIO,
            MAX_DAO_HALL_GROWTH_BONUS_RATIO,
            0,
          ),
          4,
        )
      : safeOp.daoHallGrowthBonusRatio,
    tacticalAdvantageBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            safeOp.tacticalAdvantageBonusRatio + tacticalAdvantageAdd,
            0,
            MAX_TACTICAL_ADVANTAGE_BONUS_RATIO,
            0,
          ),
          4,
        )
      : safeOp.tacticalAdvantageBonusRatio,
    spaceAscensionBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            safeOp.spaceAscensionBonusRatio + spaceAscensionAdd,
            0,
            MAX_SPACE_ASCENSION_BONUS_RATIO,
            0,
          ),
          4,
        )
      : safeOp.spaceAscensionBonusRatio,
    earthquakeShockRatio:
      effectiveMarksSolved && resetsDarknessAndUnrest
        ? 0
        : effectiveMarksSolved
          ? roundTo(
              clampFinite(
                safeOp.earthquakeShockRatio + earthquakeShockAdd,
                0,
                MAX_EARTHQUAKE_SHOCK_RATIO,
                0,
              ),
              4,
            )
          : safeOp.earthquakeShockRatio,
    groupDefenseBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            safeOp.groupDefenseBonusRatio + groupDefenseAdd,
            0,
            MAX_GROUP_DEFENSE_BONUS_RATIO,
            0,
          ),
          4,
        )
      : safeOp.groupDefenseBonusRatio,
    internalDiscordRatio:
      effectiveMarksSolved && resetsDarknessAndUnrest
        ? 0
        : effectiveMarksSolved
          ? roundTo(
              clampFinite(
                safeOp.internalDiscordRatio + internalDiscordAdd,
                0,
                MAX_INTERNAL_DISCORD_RATIO,
                0,
              ),
              4,
            )
          : safeOp.internalDiscordRatio,
    internalSecurityBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            safeOp.internalSecurityBonusRatio + internalSecurityAdd,
            MIN_INTERNAL_SECURITY_BONUS_RATIO,
            MAX_INTERNAL_SECURITY_BONUS_RATIO,
            0,
          ),
          4,
        )
      : safeOp.internalSecurityBonusRatio,
    armyMoraleModifierRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            safeOp.armyMoraleModifierRatio + armyMoraleModAdd,
            MIN_ARMY_MORALE_MODIFIER_RATIO,
            MAX_ARMY_MORALE_MODIFIER_RATIO,
            0,
          ),
          4,
        )
      : safeOp.armyMoraleModifierRatio,
    miningEfficiencyBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            safeOp.miningEfficiencyBonusRatio + miningEfficiencyAdd,
            MIN_MINING_EFFICIENCY_BONUS_RATIO,
            MAX_MINING_EFFICIENCY_BONUS_RATIO,
            0,
          ),
          4,
        )
      : safeOp.miningEfficiencyBonusRatio,
    climateStabilityBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            safeOp.climateStabilityBonusRatio + climateStabilityAdd,
            0,
            MAX_CLIMATE_STABILITY_BONUS_RATIO,
            0,
          ),
          4,
        )
      : safeOp.climateStabilityBonusRatio,
    shortTermPrestigeBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            safeOp.shortTermPrestigeBonusRatio + shortTermPrestigeAdd,
            0,
            MAX_SHORT_TERM_PRESTIGE_BONUS_RATIO,
            0,
          ),
          4,
        )
      : safeOp.shortTermPrestigeBonusRatio,
    counterEspionageDefenseBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            safeOp.counterEspionageDefenseBonusRatio + counterEspionageDefenseAdd,
            0,
            MAX_COUNTER_ESPIONAGE_DEFENSE_BONUS_RATIO,
            0,
          ),
          4,
        )
      : safeOp.counterEspionageDefenseBonusRatio,
    daoTabletResearchBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            safeOp.daoTabletResearchBonusRatio + daoTabletResearchAdd,
            0,
            MAX_DAO_TABLET_RESEARCH_BONUS_RATIO,
            0,
          ),
          4,
        )
      : safeOp.daoTabletResearchBonusRatio,
    environmentalCorruptionRatio:
      effectiveMarksSolved && resetsDarknessAndUnrest
        ? 0
        : effectiveMarksSolved
          ? roundTo(
              clampFinite(
                safeOp.environmentalCorruptionRatio + environmentalCorruptionAdd,
                0,
                MAX_ENVIRONMENTAL_CORRUPTION_RATIO,
                0,
              ),
              4,
            )
          : safeOp.environmentalCorruptionRatio,
    nowruzFoodGrowthBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            safeOp.nowruzFoodGrowthBonusRatio + nowruzFoodGrowthAdd,
            0,
            MAX_NOWRUZ_FOOD_GROWTH_BONUS_RATIO,
            0,
          ),
          4,
        )
      : safeOp.nowruzFoodGrowthBonusRatio,
    nowruzOriginEnergyBonusRatio: effectiveMarksSolved
      ? roundTo(
          clampFinite(
            safeOp.nowruzOriginEnergyBonusRatio + nowruzOriginEnergyAdd,
            0,
            MAX_NOWRUZ_ORIGIN_ENERGY_BONUS_RATIO,
            0,
          ),
          4,
        )
      : safeOp.nowruzOriginEnergyBonusRatio,
    multiverseGateUnlocked: effectiveMarksSolved
      ? Boolean(safeOp.multiverseGateUnlocked || unlocksMultiverseGate)
      : safeOp.multiverseGateUnlocked,
    revealedBeaconsCount: effectiveMarksSolved
      ? Math.min(MAX_REVEALED_BEACONS, safeOp.revealedBeaconsCount + revealedBeaconsDelta)
      : safeOp.revealedBeaconsCount,
    totalAttempts: safeOp.totalAttempts + 1,
    narrativeFlags: nextFlags,
    advisorAlignment: nextAlignment,
    records: {
      ...safeOp.records,
      [pieceId]: nextRecord,
    },
  };

  const postSnapshot = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, nextSave, nextOperational);

  return {
    ok: true,
    reason: effectiveMarksSolved
      ? 'resolved'
      : isProgressiveStep
        ? 'progress_advanced'
        : 'penalty_applied',
    messageFa: composedOutcomeFa,
    nextSave,
    nextOperational,
    grantedRelic,
    soulEssenceDelta: effectiveMarksSolved ? soulEssenceDelta : 0,
    moraleDelta,
    rescueShieldActivated: effectiveMarksSolved && rescueShieldDelta > 0,
    revealedBeaconsDelta: effectiveMarksSolved ? revealedBeaconsDelta : 0,
    sevenLaborsProgressAfter: nextLabors,
    reactiveBarkFa,
    triggeredFlags: triggeredFlags.length > 0 ? triggeredFlags : undefined,
    multiverseGateUnlocked: postSnapshot.multiverseGateUnlocked,
    darknessAndUnrestReset: effectiveMarksSolved && resetsDarknessAndUnrest,
    allLiteraryPiecesCompleted: postSnapshot.allLiteraryPiecesCompleted,
    sealTrigger: outcome.sealTrigger,
  };
}

/**
 * Consumes 1 Simorgh Rescue Shield charge when deflecting a lethal crisis or reviving a fallen hero.
 */
export function consumeSimorghRescueShield(
  operational: LiteraryOperationalState | null | undefined,
): { readonly consumed: boolean; readonly nextOperational: LiteraryOperationalState } {
  const safeOp = sanitizeLiteraryOperationalState(operational);
  if (safeOp.activeRescueShieldCharges <= 0) {
    return { consumed: false, nextOperational: safeOp };
  }
  const prevSimorgh = safeOp.records[SIMORGH_FEATHER_PIECE_ID];
  return {
    consumed: true,
    nextOperational: {
      ...safeOp,
      activeRescueShieldCharges: safeOp.activeRescueShieldCharges - 1,
      records: prevSimorgh
        ? {
            ...safeOp.records,
            [SIMORGH_FEATHER_PIECE_ID]: {
              ...prevSimorgh,
              rescueShieldCharges: Math.max(0, prevSimorgh.rescueShieldCharges - 1),
            },
          }
        : safeOp.records,
    },
  };
}

const SCRATCH_SNAPSHOT: LiterarySnapshot = createEmptyLiterarySnapshot();

/**
 * Reduces crisis morale penalty using Simorgh's active rescue shield / feather aura.
 * Zero-Allocation internal lookup.
 */
export function applySimorghCrisisRescueShield(
  crisisMoralePenalty: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safePenalty = Number.isFinite(crisisMoralePenalty) ? Math.max(0, crisisMoralePenalty) : 0;
  if (safePenalty <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (!snap.simorghSolved || snap.crisisMoraleShieldRatio <= 0) {
    return safePenalty;
  }
  return Math.max(0, safePenalty * (1 - snap.crisisMoraleShieldRatio));
}

/**
 * Applies Simorgh's morale blessing (or temporary reckless penalty) clamped to [0, 100].
 * Zero-Allocation internal lookup.
 */
export function applySimorghSpiritMoraleBonus(
  baseMorale: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeMorale = Number.isFinite(baseMorale)
    ? Math.max(0, Math.min(SIMORGH_MAX_MORALE_SCORE, baseMorale))
    : 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.spiritMoraleBonusPoints === 0) {
    return safeMorale;
  }
  return Math.max(0, Math.min(SIMORGH_MAX_MORALE_SCORE, safeMorale + snap.spiritMoraleBonusPoints));
}

/**
 * Applies Simorgh's wisdom aura bonus ratio cleanly.
 * Zero-Allocation internal lookup.
 */
export function applySimorghWisdomAura(
  baseWisdom: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeWisdom = Number.isFinite(baseWisdom) ? Math.max(0, baseWisdom) : 0;
  if (safeWisdom <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (!snap.simorghSolved || snap.spiritAuraBonusRatio <= 0) {
    return safeWisdom;
  }
  return safeWisdom * (1 + snap.spiritAuraBonusRatio);
}

/**
 * Applies Kavian Flag + White Demon Cave army power bonus safely.
 * Zero-Allocation internal lookup.
 */
export function applyShahnamehArmyPowerBonus(
  basePower: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safePower = Number.isFinite(basePower) ? Math.max(0, basePower) : 0;
  if (safePower <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.armyPowerBonusRatio === 0) return safePower;
  const multiplier = Math.max(0.5, 1 + snap.armyPowerBonusRatio);
  return Math.max(0, safePower * multiplier);
}

/**
 * Applies Seven Labors + White Demon Cave hero power bonus and Rostam +3 alignment (+15%).
 * Zero-Allocation internal lookup.
 */
export function applyShahnamehHeroPowerBonus(
  basePower: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safePower = Number.isFinite(basePower) ? Math.max(0, basePower) : 0;
  if (safePower <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  const totalRatio = Math.max(0, Math.min(0.65, snap.heroPowerBonusRatio + snap.heroPowerAdvisorModifierRatio));
  if (totalRatio <= 0) return safePower;
  return safePower * (1 + totalRatio);
}

/**
 * Applies Cyrus alignment (+15% at +3 / -10% at -3) and Kavian Flag city unity modifier to diplomacy.
 * Zero-Allocation internal lookup.
 */
export function applyAdvisorDiplomacyModifier(
  baseScore: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeScore = Number.isFinite(baseScore) ? baseScore : 0;
  if (safeScore === 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  const combinedRatio = Math.max(-0.35, Math.min(0.6, snap.cityUnityBonusRatio + snap.diplomacySpeedModifierRatio));
  if (combinedRatio === 0) return safeScore;
  if (safeScore > 0) {
    return safeScore * (1 + combinedRatio);
  }
  return safeScore;
}

/**
 * Applies Jam Cup research speed bonus + Khajeh Nasir alignment (+15% at +3, -10% at -3 until science monument built).
 * Zero-Allocation internal lookup.
 */
export function applyShahnamehResearchSpeedBonus(
  baseWisdomRate: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeRate = Number.isFinite(baseWisdomRate) ? Math.max(0, baseWisdomRate) : 0;
  if (safeRate <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  const totalRatio = Math.max(-0.2, Math.min(0.65, snap.researchSpeedBonusRatio + snap.researchSpeedAdvisorModifierRatio));
  if (totalRatio === 0) return safeRate;
  return safeRate * (1 + totalRatio);
}

/**
 * Applies Saadi Merchant Plea market/trade income modifier (+25% / -20%) with anti-soft-lock floor.
 * Zero-Allocation internal lookup.
 */
export function applySaadiMarketTradeBonus(
  baseIncome: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeIncome = Number.isFinite(baseIncome) ? Math.max(0, baseIncome) : 0;
  if (safeIncome <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.marketTradeBonusRatio === 0) return safeIncome;
  const multiplier = Math.max(0.75, 1 + snap.marketTradeBonusRatio);
  return Math.max(0, safeIncome * multiplier);
}

/**
 * Applies Saadi Winter Refuge diplomacy reputation modifier (+25% / -20%) with safe floor.
 * Zero-Allocation internal lookup.
 */
export function applySaadiDiplomacyReputationBonus(
  baseScore: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeScore = Number.isFinite(baseScore) ? baseScore : 0;
  if (safeScore === 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.diplomacyReputationBonusRatio === 0) return safeScore;
  if (safeScore > 0) {
    const multiplier = Math.max(0.75, 1 + snap.diplomacyReputationBonusRatio);
    return safeScore * multiplier;
  }
  return safeScore;
}

/**
 * Applies Saadi Bani Adam & Honest Minister short-term tax/aristocrat revenue modifier
 * (-15% / -10%, capped in [-25%, +25%]) with anti-soft-lock floor >= 0.75x.
 * Zero-Allocation internal lookup.
 */
export function applySaadiCityUnityTaxModifier(
  baseIncome: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeIncome = Number.isFinite(baseIncome) ? Math.max(0, baseIncome) : 0;
  if (safeIncome <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.taxRevenueBonusRatio === 0) return safeIncome;
  const multiplier = Math.max(0.75, Math.min(1.25, 1 + snap.taxRevenueBonusRatio));
  return Math.max(0, safeIncome * multiplier);
}

/**
 * Applies Saadi social unrest stability/morale penalty (+25% free market / +15% guild tension)
 * with safe anti-soft-lock stability floor (20 when base >= 20).
 * Zero-Allocation internal lookup.
 */
export function applySaadiSocialUnrestStabilityPenalty(
  baseMorale: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeMorale = Number.isFinite(baseMorale)
    ? Math.max(0, Math.min(SIMORGH_MAX_MORALE_SCORE, baseMorale))
    : 0;
  if (safeMorale <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.socialUnrestRatio <= 0) return safeMorale;
  const penaltyPoints = Math.round(
    safeMorale * Math.min(MAX_SOCIAL_UNREST_RATIO, snap.socialUnrestRatio) * 0.35,
  );
  const floor = Math.min(safeMorale, LITERARY_MIN_STABILITY_FLOOR);
  return Math.max(floor, Math.min(SIMORGH_MAX_MORALE_SCORE, safeMorale - penaltyPoints));
}

/**
 * Applies Honest Minister corruption immunity shield (reduces treasury smuggling/waste drain safely).
 * Zero-Allocation internal lookup.
 */
export function applySaadiCorruptionImmunityShield(
  baseDrain: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeDrain = Number.isFinite(baseDrain) ? Math.max(0, baseDrain) : 0;
  if (safeDrain <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  const effectiveShield = snap.corruptionImmunityActive
    ? Math.max(0.6, snap.corruptionShieldRatio)
    : snap.corruptionShieldRatio;
  if (effectiveShield <= 0) return safeDrain;
  return Math.max(0, Math.floor(safeDrain * (1 - Math.min(MAX_CORRUPTION_SHIELD_RATIO, effectiveShield))));
}

/**
 * Applies Famine Wisdom royal granary relief (full famine mitigation when opened).
 * Zero-Allocation internal lookup.
 */
export function applySaadiFamineReliefProtection(
  rawFamineLoss: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeLoss = Number.isFinite(rawFamineLoss) ? Math.max(0, rawFamineLoss) : 0;
  if (safeLoss <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.famineReliefActive || snap.famineProtectionRatio >= 1) return 0;
  if (snap.famineProtectionRatio <= 0) return safeLoss;
  return Math.max(0, Math.round(safeLoss * (1 - Math.min(MAX_FAMINE_PROTECTION_RATIO, snap.famineProtectionRatio))));
}

/**
 * Applies Rumi Elephant in Dark / Luminous Reedbed production speed modifier
 * (-10% unify / +15% living labor, clamped in [-20%, +35%]) with safe floor >= 0.8x.
 * Zero-Allocation internal lookup.
 */
export function applyRumiProductionModifier(
  baseProduction: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeProd = Number.isFinite(baseProduction) ? Math.max(0, baseProduction) : 0;
  if (safeProd <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.productionSpeedBonusRatio === 0) return safeProd;
  const multiplier = Math.max(
    1 + MIN_PRODUCTION_SPEED_BONUS_RATIO,
    Math.min(1 + MAX_PRODUCTION_SPEED_BONUS_RATIO, 1 + snap.productionSpeedBonusRatio),
  );
  return Math.max(0, safeProd * multiplier);
}

/**
 * Applies Rumi Elephant in Dark specialized school power bonus (+25%, capped at +40%).
 * Zero-Allocation internal lookup.
 */
export function applyRumiSpecializedPowerBonus(
  basePower: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safePower = Number.isFinite(basePower) ? Math.max(0, basePower) : 0;
  if (safePower <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.specializedPowerBonusRatio <= 0) return safePower;
  const ratio = Math.min(MAX_SPECIALIZED_POWER_BONUS_RATIO, snap.specializedPowerBonusRatio);
  return Math.max(0, safePower * (1 + ratio));
}

/**
 * Applies Rumi Elephant in Dark rival-school defense vulnerability (-10% stability/defense, floor >= 0.75x).
 * Zero-Allocation internal lookup.
 */
export function applyRumiDefenseVulnerabilityPenalty(
  baseDefense: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeDefense = Number.isFinite(baseDefense) ? Math.max(0, baseDefense) : 0;
  if (safeDefense <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.defenseVulnerabilityRatio <= 0) return safeDefense;
  const vulnerability = Math.min(MAX_DEFENSE_VULNERABILITY_RATIO, snap.defenseVulnerabilityRatio);
  const multiplier = Math.max(1 - MAX_DEFENSE_VULNERABILITY_RATIO, 1 - vulnerability);
  return Math.max(0, safeDefense * multiplier);
}

/**
 * Applies Rumi Luminous Reedbed soul reincarnation speed bonus (+20%, capped at +40%).
 * Zero-Allocation internal lookup.
 */
export function applyRumiReincarnationSpeedBonus(
  baseSpeed: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeSpeed = Number.isFinite(baseSpeed) ? Math.max(0, baseSpeed) : 0;
  if (safeSpeed <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.reincarnationSpeedBonusRatio <= 0) return safeSpeed;
  const ratio = Math.min(MAX_REINCARNATION_SPEED_BONUS_RATIO, snap.reincarnationSpeedBonusRatio);
  return Math.max(0, safeSpeed * (1 + ratio));
}

/**
 * Applies Rumi Luminous Reedbed soul essence harvest bonus (+10%, capped at +40%).
 * Zero-Allocation internal lookup.
 */
export function applyRumiSoulEssenceBonus(
  baseEssence: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeEssence = Number.isFinite(baseEssence) ? Math.max(0, baseEssence) : 0;
  if (safeEssence <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.soulEssenceBonusRatio <= 0) return safeEssence;
  const ratio = Math.min(MAX_SOUL_ESSENCE_BONUS_RATIO, snap.soulEssenceBonusRatio);
  return Math.max(0, safeEssence * (1 + ratio));
}

/**
 * Applies Rumi Luminous Reedbed Dao Hall / mysticism growth modifier (+10% rite / -10% labor, floor >= 0.8x).
 * Zero-Allocation internal lookup.
 */
export function applyRumiDaoHallGrowthModifier(
  baseRate: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeRate = Number.isFinite(baseRate) ? Math.max(0, baseRate) : 0;
  if (safeRate <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.daoHallGrowthBonusRatio === 0) return safeRate;
  const multiplier = Math.max(
    1 + MIN_DAO_HALL_GROWTH_BONUS_RATIO,
    Math.min(1 + MAX_DAO_HALL_GROWTH_BONUS_RATIO, 1 + snap.daoHallGrowthBonusRatio),
  );
  return Math.max(0, safeRate * multiplier);
}

/**
 * Combined Rumi Dao research speed helper (unify researchSpeed + specializedPower + daoHallGrowth + Khajeh Nasir alignment).
 * Safe anti-soft-lock floor >= 0.75x and cap <= 1.65x. Zero-Allocation internal lookup.
 */
export function applyRumiDaoResearchBonus(
  baseWisdomRate: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeRate = Number.isFinite(baseWisdomRate) ? Math.max(0, baseWisdomRate) : 0;
  if (safeRate <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  const combined =
    snap.researchSpeedBonusRatio +
    snap.specializedPowerBonusRatio +
    snap.daoHallGrowthBonusRatio +
    snap.researchSpeedAdvisorModifierRatio;
  if (combined === 0) return safeRate;
  const totalRatio = Math.max(-0.25, Math.min(0.65, combined));
  return Math.max(0, safeRate * (1 + totalRatio));
}

/**
 * Applies Rumi Parrot & Merchant tactical advantage bonus (+12%, capped at +30%) to army/defense power.
 * Zero-Allocation internal lookup.
 */
export function applyRumiTacticalAdvantageBonus(
  basePower: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safePower = Number.isFinite(basePower) ? Math.max(0, basePower) : 0;
  if (safePower <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.tacticalAdvantageBonusRatio <= 0) return safePower;
  const ratio = Math.min(MAX_TACTICAL_ADVANTAGE_BONUS_RATIO, snap.tacticalAdvantageBonusRatio);
  return Math.max(0, safePower * (1 + ratio));
}

/**
 * Applies Rumi Ladder of Heaven space research / stage-6 ascension bonus (+18% / +30%, capped at +45%).
 * Zero-Allocation internal lookup.
 */
export function applyRumiSpaceAscensionBonus(
  baseRate: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeRate = Number.isFinite(baseRate) ? Math.max(0, baseRate) : 0;
  if (safeRate <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.spaceAscensionBonusRatio <= 0) return safeRate;
  const ratio = Math.min(MAX_SPACE_ASCENSION_BONUS_RATIO, snap.spaceAscensionBonusRatio);
  return Math.max(0, safeRate * (1 + ratio));
}

/**
 * Reduces the stage-6 spaceship wisdom threshold safely based on Ladder of Heaven ascension bonus.
 * Floor >= 0.65x so progression never collapses or soft-locks. Zero-Allocation internal lookup.
 */
export function applyRumiStage6AscensionThreshold(
  baseThreshold: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeThreshold = Number.isFinite(baseThreshold) ? Math.max(0, baseThreshold) : 0;
  if (safeThreshold <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.spaceAscensionBonusRatio <= 0) return safeThreshold;
  const bonus = Math.min(MAX_SPACE_ASCENSION_BONUS_RATIO, snap.spaceAscensionBonusRatio);
  const multiplier = Math.max(0.65, 1 - bonus * 0.5);
  return Math.max(1, Math.round(safeThreshold * multiplier));
}

/**
 * Applies temporary earthquake morale shock from immediate fleet launch (capped at 30%)
 * with anti-soft-lock stability floor (`LITERARY_MIN_STABILITY_FLOOR`). Zero-Allocation internal lookup.
 */
export function applyRumiEarthquakeShockPenalty(
  baseMorale: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeMorale = Number.isFinite(baseMorale)
    ? Math.max(0, Math.min(SIMORGH_MAX_MORALE_SCORE, baseMorale))
    : 0;
  if (safeMorale <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.earthquakeShockRatio <= 0) return safeMorale;
  const shock = Math.min(MAX_EARTHQUAKE_SHOCK_RATIO, snap.earthquakeShockRatio);
  const penaltyPoints = Math.round(safeMorale * shock * 0.5);
  const floor = Math.min(safeMorale, LITERARY_MIN_STABILITY_FLOOR);
  return Math.max(floor, Math.min(SIMORGH_MAX_MORALE_SCORE, safeMorale - penaltyPoints));
}

/**
 * Applies Kalila Tamed Pigeons united flight pact group defense / unit coordination bonus
 * (+22%, capped at +45%). NaN-safe, Zero-Allocation internal lookup.
 */
export function applyKalilaGroupDefenseBonus(
  basePower: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safePower = Number.isFinite(basePower) ? Math.max(0, basePower) : 0;
  if (safePower <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.groupDefenseBonusRatio <= 0) return safePower;
  const ratio = Math.min(MAX_GROUP_DEFENSE_BONUS_RATIO, snap.groupDefenseBonusRatio);
  return Math.max(0, safePower * (1 + ratio));
}

/**
 * Applies Kalila Tamed Pigeons single-village ransom internal discord penalty (-12% stability/morale)
 * with anti-soft-lock floor (`LITERARY_MIN_STABILITY_FLOOR`). NaN-safe, Zero-Allocation internal lookup.
 */
export function applyKalilaInternalDiscordPenalty(
  baseMorale: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeMorale = Number.isFinite(baseMorale)
    ? Math.max(0, Math.min(SIMORGH_MAX_MORALE_SCORE, baseMorale))
    : 0;
  if (safeMorale <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.internalDiscordRatio <= 0) return safeMorale;
  const discord = Math.min(MAX_INTERNAL_DISCORD_RATIO, snap.internalDiscordRatio);
  const penaltyPoints = Math.round(safeMorale * discord);
  const floor = Math.min(safeMorale, LITERARY_MIN_STABILITY_FLOOR);
  return Math.max(floor, Math.min(SIMORGH_MAX_MORALE_SCORE, safeMorale - penaltyPoints));
}

/**
 * Applies Kalila Lion and Ox internal security / defense modifier
 * (-5% temporary risk on public inquiry, +10% conspiracy cleared on purge).
 * Anti-soft-lock floor >= 0.75x and cap <= 1.25x. NaN-safe, Zero-Allocation internal lookup.
 */
export function applyKalilaSecurityDefenseModifier(
  baseDefense: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeDefense = Number.isFinite(baseDefense) ? Math.max(0, baseDefense) : 0;
  if (safeDefense <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.internalSecurityBonusRatio === 0) return safeDefense;
  const multiplier = Math.max(
    0.75,
    Math.min(1.25, 1 + snap.internalSecurityBonusRatio),
  );
  return Math.max(0, safeDefense * multiplier);
}

/**
 * Applies Kalila Lion and Ox preemptive purge army morale / power modifier (-20%)
 * with anti-soft-lock floor >= 0.75x. NaN-safe, Zero-Allocation internal lookup.
 */
export function applyKalilaArmyMoraleModifier(
  basePower: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safePower = Number.isFinite(basePower) ? Math.max(0, basePower) : 0;
  if (safePower <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.armyMoraleModifierRatio === 0) return safePower;
  const multiplier = Math.max(
    0.75,
    Math.min(1.25, 1 + snap.armyMoraleModifierRatio),
  );
  return Math.max(0, safePower * multiplier);
}

/**
 * Reduces crisis/conspiracy morale penalty when Lion and Ox cleared immediate court plot.
 * NaN-safe, Zero-Allocation internal lookup.
 */
export function applyKalilaConspiracyMoraleShield(
  crisisMoralePenalty: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safePenalty = Number.isFinite(crisisMoralePenalty) ? Math.max(0, crisisMoralePenalty) : 0;
  if (safePenalty <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.internalSecurityBonusRatio <= 0) return safePenalty;
  const shield = Math.min(MAX_INTERNAL_SECURITY_BONUS_RATIO, snap.internalSecurityBonusRatio);
  return Math.max(0, safePenalty * (1 - shield));
}

/**
 * Applies Kalila Crow and Partridge mining / worker production efficiency modifier
 * (+15% native windcatchers / -20% foreign imitation heat penalty) with anti-soft-lock floor >= 0.8x.
 * NaN-safe, Zero-Allocation internal lookup.
 */
export function applyKalilaMiningEfficiencyModifier(
  baseProduction: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeProd = Number.isFinite(baseProduction) ? Math.max(0, baseProduction) : 0;
  if (safeProd <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.miningEfficiencyBonusRatio === 0) return safeProd;
  const multiplier = Math.max(
    1 + MIN_MINING_EFFICIENCY_BONUS_RATIO,
    Math.min(1 + MAX_MINING_EFFICIENCY_BONUS_RATIO, 1 + snap.miningEfficiencyBonusRatio),
  );
  return Math.max(0, safeProd * multiplier);
}

/**
 * Applies Kalila Crow and Partridge climate stability bonus (+15%, capped at +30%)
 * clamped strictly to [0, 100]. NaN-safe, Zero-Allocation internal lookup.
 */
export function applyKalilaClimateStabilityBonus(
  baseMorale: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeMorale = Number.isFinite(baseMorale)
    ? Math.max(0, Math.min(SIMORGH_MAX_MORALE_SCORE, baseMorale))
    : 0;
  if (safeMorale <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.climateStabilityBonusRatio <= 0) return safeMorale;
  const bonus = Math.min(MAX_CLIMATE_STABILITY_BONUS_RATIO, snap.climateStabilityBonusRatio);
  const points = Math.round(safeMorale * bonus * 0.25);
  return Math.max(0, Math.min(SIMORGH_MAX_MORALE_SCORE, safeMorale + points));
}

/**
 * Applies Kalila Crow and Partridge short-term prestige bonus (+10%, capped at +25%)
 * to positive diplomacy scores without worsening negative hostility.
 * NaN-safe, Zero-Allocation internal lookup.
 */
export function applyKalilaPrestigeDiplomacyBonus(
  baseScore: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeScore = Number.isFinite(baseScore) ? baseScore : 0;
  if (safeScore <= 0) return safeScore;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.shortTermPrestigeBonusRatio <= 0) return safeScore;
  const bonus = Math.min(MAX_SHORT_TERM_PRESTIGE_BONUS_RATIO, snap.shortTermPrestigeBonusRatio);
  return safeScore * (1 + bonus);
}

/**
 * Applies Kalila Fox and Rooster border / counter-espionage defense bonus
 * (+20% ambush / +12% polite fortify, capped at +35%). NaN-safe, Zero-Allocation internal lookup.
 */
export function applyKalilaCounterEspionageDefenseBonus(
  basePower: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safePower = Number.isFinite(basePower) ? Math.max(0, basePower) : 0;
  if (safePower <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.counterEspionageDefenseBonusRatio <= 0) return safePower;
  const bonus = Math.min(
    MAX_COUNTER_ESPIONAGE_DEFENSE_BONUS_RATIO,
    snap.counterEspionageDefenseBonusRatio,
  );
  return Math.max(0, safePower * (1 + bonus));
}

/**
 * Applies Kalila Secret Caskets Dao tablet research boost (+20%) minus mild environmental
 * corruption research drag (-10% scaled at 0.5x = -5% net), floored at >= 0.8x and capped <= 1.35x.
 * NaN-safe, Zero-Allocation internal lookup.
 */
export function applyKalilaDaoResearchAndCorruptionModifier(
  baseWisdomRate: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeRate = Number.isFinite(baseWisdomRate) ? Math.max(0, baseWisdomRate) : 0;
  if (safeRate <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  const netRatio =
    snap.daoTabletResearchBonusRatio - snap.environmentalCorruptionRatio * 0.5;
  if (netRatio === 0) return safeRate;
  const multiplier = Math.max(
    0.8,
    Math.min(1 + MAX_DAO_TABLET_RESEARCH_BONUS_RATIO, 1 + netRatio),
  );
  return Math.max(0, safeRate * multiplier);
}

/**
 * Applies Kalila Secret Caskets environmental corruption morale/stability penalty (+10% corruption)
 * with anti-soft-lock stability floor (`LITERARY_MIN_STABILITY_FLOOR`).
 * NaN-safe, Zero-Allocation internal lookup.
 */
export function applyKalilaEnvironmentalCorruptionMoralePenalty(
  baseMorale: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeMorale = Number.isFinite(baseMorale)
    ? Math.max(0, Math.min(SIMORGH_MAX_MORALE_SCORE, baseMorale))
    : 0;
  if (safeMorale <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.environmentalCorruptionRatio <= 0) return safeMorale;
  const corruption = Math.min(MAX_ENVIRONMENTAL_CORRUPTION_RATIO, snap.environmentalCorruptionRatio);
  const penaltyPoints = Math.round(safeMorale * corruption * 0.5);
  const floor = Math.min(safeMorale, LITERARY_MIN_STABILITY_FLOOR);
  return Math.max(floor, Math.min(SIMORGH_MAX_MORALE_SCORE, safeMorale - penaltyPoints));
}

/**
 * Pure helper resetting active darkness/unrest/corruption penalties in operational state.
 * Preserves positive bonuses and historical records safely.
 */
export function resetNowruzDarknessAndUnrestInOperational(
  operational: LiteraryOperationalState | null | undefined,
): LiteraryOperationalState {
  const safeOp = sanitizeLiteraryOperationalState(operational);
  return {
    ...safeOp,
    socialUnrestRatio: 0,
    environmentalCorruptionRatio: 0,
    internalDiscordRatio: 0,
    earthquakeShockRatio: 0,
    defenseVulnerabilityRatio: 0,
    spiritMoraleBonusPoints: Math.max(0, safeOp.spiritMoraleBonusPoints),
  };
}

/**
 * Applies Nowruz Spring Festival sustainable food / nourishment growth bonus
 * (+25% Grand Nowruz / +15% Equinox Rite, capped at +40%). NaN-safe, Zero-Allocation lookup.
 */
export function applyNowruzFoodGrowthBonus(
  baseFoodOrEnergy: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeVal = Number.isFinite(baseFoodOrEnergy) ? Math.max(0, baseFoodOrEnergy) : 0;
  if (safeVal <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.nowruzFoodGrowthBonusRatio <= 0) return safeVal;
  const ratio = Math.min(MAX_NOWRUZ_FOOD_GROWTH_BONUS_RATIO, snap.nowruzFoodGrowthBonusRatio);
  return Math.max(0, safeVal * (1 + ratio));
}

/**
 * Applies Nowruz Cosmic Vernal Equinox origin energy convergence bonus
 * (+25%, capped at +40%). NaN-safe, Zero-Allocation lookup.
 */
export function applyNowruzOriginEnergyBonus(
  baseOriginEnergy: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeEnergy = Number.isFinite(baseOriginEnergy) ? Math.max(0, baseOriginEnergy) : 0;
  if (safeEnergy <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (snap.nowruzOriginEnergyBonusRatio <= 0) return safeEnergy;
  const ratio = Math.min(MAX_NOWRUZ_ORIGIN_ENERGY_BONUS_RATIO, snap.nowruzOriginEnergyBonusRatio);
  return Math.max(0, safeEnergy * (1 + ratio));
}

/**
 * Applies Nowruz Spring Festival morale surge / restoration clamped safely to [0, 100].
 * Grand Nowruz boosts morale by +100 up to cap (100); Equinox Rite boosts by +18 up to cap.
 * NaN-safe, Zero-Allocation lookup.
 */
export function applyNowruzMoraleRestoration(
  baseMorale: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeMorale = Number.isFinite(baseMorale)
    ? Math.max(0, Math.min(SIMORGH_MAX_MORALE_SCORE, baseMorale))
    : 0;
  if (!Number.isFinite(baseMorale)) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (!snap.nowruzCompleted) return safeMorale;
  const nowruzChoiceId = operational?.records?.[NOWRUZ_SPRING_FESTIVAL_PIECE_ID]?.chosenChoiceId;
  const jump =
    nowruzChoiceId === 'cosmic_vernal_equinox_rite'
      ? SIMORGH_MAX_MORALE_BONUS_POINTS
      : NOWRUZ_GRAND_MORALE_JUMP_POINTS;
  return Math.max(0, Math.min(SIMORGH_MAX_MORALE_SCORE, safeMorale + jump));
}

/**
 * Applies grand balanced completion blessing (+10%) once ALL 20/20 literary pieces are solved.
 * Safe for wisdom, production, and energy growth rates. NaN-safe, Zero-Allocation lookup.
 */
export function applyAllLiteraryCompletionBlessing(
  baseValue: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeVal = Number.isFinite(baseValue) ? Math.max(0, baseValue) : 0;
  if (safeVal <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (!snap.allLiteraryPiecesCompleted || snap.allLiteraryBlessingRatio <= 0) return safeVal;
  return Math.max(0, safeVal * (1 + snap.allLiteraryBlessingRatio));
}

/**
 * Applies grand balanced completion morale blessing (+10% clamped to [0, 100])
 * once ALL 20/20 literary pieces are solved. NaN-safe, Zero-Allocation lookup.
 */
export function applyAllLiteraryCompletionMoraleBlessing(
  baseMorale: number,
  save?: Pick<IranShahrSaveData, 'solvedLiteraryPieces' | 'sevenLaborsProgress' | 'gatheredPlunder' | 'unlockedMonuments'> | null,
  operational?: Partial<LiteraryOperationalState> | null,
): number {
  const safeMorale = Number.isFinite(baseMorale)
    ? Math.max(0, Math.min(SIMORGH_MAX_MORALE_SCORE, baseMorale))
    : 0;
  if (safeMorale <= 0) return 0;
  const snap = computeLiterarySnapshotInto(SCRATCH_SNAPSHOT, save, operational);
  if (!snap.allLiteraryPiecesCompleted || snap.allLiteraryBlessingRatio <= 0) return safeMorale;
  const bonusPoints = Math.round(safeMorale * snap.allLiteraryBlessingRatio);
  return Math.max(0, Math.min(SIMORGH_MAX_MORALE_SCORE, safeMorale + bonusPoints));
}
