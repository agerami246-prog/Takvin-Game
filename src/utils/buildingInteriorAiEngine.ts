/**
 * @file buildingInteriorAiEngine.ts
 * @description Pure, deterministic, offline AI engine that synthesizes 3D room profiles,
 * dynamic resource-reactive props, lighting palettes, 5 bespoke Persian workflow stages,
 * offline advisor reports, live progress stepping, and soldier/citizen patrol math for
 * ALL 7 base city buildings + ALL 11 profession workshops (+ smart fallback for future buildings).
 *
 * Strictly SSR/test-safe: ZERO window/document/WebGL dependencies, ZERO side effects on import,
 * and every numeric input is guarded with `Number.isFinite` and clamped.
 */

export type BuildingInteriorCategory = 'base' | 'workshop' | 'fallback';

export type BuildingInteriorPropKind =
  | 'shelf'
  | 'gold_chest'
  | 'grain_sack'
  | 'stone_pile'
  | 'carpet'
  | 'map_table'
  | 'banner'
  | 'statue'
  | 'weapon_rack'
  | 'training_dummy'
  | 'tactic_table'
  | 'barn_shed'
  | 'wheat_sheaf'
  | 'well_wheel'
  | 'hearth_niche'
  | 'lantern'
  | 'dining_table'
  | 'altar'
  | 'torch'
  | 'scroll_stand'
  | 'alchemy_table'
  | 'glowing_flask'
  | 'astrolabe'
  | 'oven'
  | 'dough_table'
  | 'forge'
  | 'anvil'
  | 'mine_wall'
  | 'mine_rail'
  | 'ore_cart'
  | 'crystal_vein'
  | 'market_stall'
  | 'brass_scale'
  | 'water_pool'
  | 'wooden_dock'
  | 'boat'
  | 'chalkboard'
  | 'desk_bench'
  | 'bookshelf'
  | 'carpenter_bench'
  | 'lathe'
  | 'bow_rack'
  | 'brazier'
  | 'herb_shelf'
  | 'healing_bed'
  | 'mortar'
  | 'easel'
  | 'instrument'
  | 'crate'
  | 'stool';

export type InteriorStationKey =
  | 'raw_storage'
  | 'primary_hearth'
  | 'craft_bench'
  | 'finishing_basin'
  | 'rest_stool';

export interface InteriorStation3D {
  readonly stationKey: InteriorStationKey;
  readonly labelFa: string;
  readonly toolFa: string;
  /** Local diorama room coords (room spans roughly X: [-4.6, 4.6], Z: [-3.4, 3.4]) */
  readonly x: number;
  readonly z: number;
  readonly facingYaw: number;
  readonly accentHex: string;
}

export interface InteriorPropPlacement {
  readonly id: string;
  readonly kind: BuildingInteriorPropKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotY: number;
  readonly scale: number;
  readonly colorHex: string;
  readonly emissiveHex?: string;
}

export interface InteriorLightingPalette {
  readonly skyBgHex: string;
  readonly fogHex: string;
  readonly floorPrimaryHex: string;
  readonly floorSecondaryHex: string;
  readonly wallPrimaryHex: string;
  readonly wallTrimHex: string;
  readonly ambientSkyHex: string;
  readonly ambientGroundHex: string;
  readonly keyLightHex: string;
  readonly keyIntensity: number;
  readonly accentGlowHex: string;
  readonly accentIntensity: number;
  readonly workerTunicHex: string;
  readonly workerCloakHex: string;
}

export interface BuildingInteriorStageSpec {
  readonly index: number;
  readonly key: string;
  readonly labelFa: string;
  readonly stationKey: InteriorStationKey;
  readonly durationSec: number;
}

export interface BuildingInteriorGameContext {
  readonly gold?: number;
  readonly energy?: number;
  readonly wisdom?: number;
  readonly population?: number;
  readonly soldiers?: number;
  readonly moralePct?: number;
  readonly crisisActive?: boolean;
  readonly crisisTitleFa?: string;
  readonly workshopLevel?: number;
}

export interface BuildingInteriorProfile {
  readonly canonicalKey: string;
  readonly requestedKey: string;
  readonly category: BuildingInteriorCategory;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly workerRoleFa: string;
  readonly productLabelFa: string;
  readonly level: number;
  readonly hasWaterSurface: boolean;
  readonly isCaveInterior: boolean;
  readonly roomWidth: number;
  readonly roomDepth: number;
  readonly wallHeight: number;
  readonly palette: InteriorLightingPalette;
  readonly stations: readonly InteriorStation3D[];
  readonly stages: readonly BuildingInteriorStageSpec[];
  readonly props: readonly InteriorPropPlacement[];
  /** Number of visible dynamic storage props (crates/sacks/gold chests/stone piles) */
  readonly dynamicStockCount: number;
  /** Number of visible training soldiers inside barracks diorama */
  readonly activeSoldiersInside: number;
  /** Number of visible level-scaled prestige props (statues/banners) */
  readonly prestigePropCount: number;
  /** Offline AI contextual report generated purely from real city state */
  readonly aiReportFa: string;
  readonly aiMoodBadgeFa: string;
  readonly aiEfficiencyPct: number;
}

export interface InteriorLiveSimState {
  stageIndex: number;
  stageProgress: number; // 0..1
  overallProgress: number; // 0..1
  workerX: number;
  workerZ: number;
  workerYaw: number;
  isMoving: boolean;
  isResting: boolean;
  fatigue: number; // 0..1
  morale: number; // 0..1
  completedItemsCount: number;
  currentStation: InteriorStationKey;
  activeStageLabelFa: string;
  activeToolFa: string;
  elapsedSec: number;
}

const MAX_LEVEL = 5;
const TWO_PI = Math.PI * 2;
const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const;

function safeFinite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function toFaInt(value: number): string {
  const safe = Math.max(0, Math.round(safeFinite(value, 0)));
  return safe
    .toLocaleString('en-US')
    .replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d)
    .replace(/,/g, '٬');
}

function hashKey32(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function sanitizeInteriorLevel(level: unknown): number {
  const n = Math.floor(safeFinite(level, 1));
  return clamp(n, 1, MAX_LEVEL);
}

const KEY_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  // 7 base buildings
  warehouse: 'warehouse',
  storage: 'warehouse',
  granary: 'warehouse',
  town_hall: 'town_hall',
  main_house: 'town_hall',
  hall: 'town_hall',
  palace: 'town_hall',
  barracks: 'barracks',
  garrison: 'barracks',
  farm: 'farm',
  water_mill: 'farm',
  watermill: 'farm',
  house: 'house',
  residential: 'house',
  cottage: 'house',
  temple: 'temple',
  shrine: 'temple',
  lab: 'lab',
  laboratory: 'lab',
  research_nexus: 'lab',

  // 11 profession workshops
  bakery: 'bakery',
  blacksmith: 'blacksmith',
  forge: 'blacksmith',
  smith: 'blacksmith',
  smithy: 'blacksmith',
  mine_shaft: 'mine_shaft',
  mine: 'mine_shaft',
  quarry: 'mine_shaft',
  market: 'market',
  bazaar: 'market',
  fishing_dock: 'fishing_dock',
  dock: 'fishing_dock',
  fisher: 'fishing_dock',
  school: 'school',
  craftsman_workshop: 'craftsman_workshop',
  craftsman: 'craftsman_workshop',
  workshop: 'craftsman_workshop',
  university: 'university',
  academy: 'university',
  hunter_guild: 'hunter_guild',
  hunter: 'hunter_guild',
  healing_house: 'healing_house',
  clinic: 'healing_house',
  alchemy_lab: 'lab',
  arts_pavilion: 'arts_pavilion',
  arts: 'arts_pavilion',
  arcane_loom: 'arts_pavilion',
  dao_atelier: 'university',
});

export const BASE_BUILDING_INTERIOR_KEYS: readonly string[] = Object.freeze([
  'warehouse',
  'town_hall',
  'barracks',
  'farm',
  'house',
  'temple',
  'lab',
]);

export const WORKSHOP_INTERIOR_KEYS: readonly string[] = Object.freeze([
  'bakery',
  'blacksmith',
  'mine_shaft',
  'market',
  'fishing_dock',
  'school',
  'craftsman_workshop',
  'university',
  'hunter_guild',
  'healing_house',
  'arts_pavilion',
]);

export const ALL_CANONICAL_INTERIOR_KEYS: readonly string[] = Object.freeze([
  ...BASE_BUILDING_INTERIOR_KEYS,
  ...WORKSHOP_INTERIOR_KEYS,
]);

export function resolveCanonicalInteriorKey(buildingKind: string | null | undefined): string {
  if (!buildingKind || typeof buildingKind !== 'string') return 'unknown_hall';
  const cleaned = buildingKind.trim().toLowerCase();
  if (!cleaned) return 'unknown_hall';
  return KEY_ALIASES[cleaned] ?? cleaned;
}

interface BuildingBlueprint {
  readonly category: BuildingInteriorCategory;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly workerRoleFa: string;
  readonly productLabelFa: string;
  readonly hasWaterSurface?: boolean;
  readonly isCaveInterior?: boolean;
  readonly palette: InteriorLightingPalette;
  readonly stationLabels: Readonly<Record<InteriorStationKey, { labelFa: string; toolFa: string; accentHex: string }>>;
  readonly stages: readonly [
    { key: string; labelFa: string; stationKey: InteriorStationKey; durationSec: number },
    { key: string; labelFa: string; stationKey: InteriorStationKey; durationSec: number },
    { key: string; labelFa: string; stationKey: InteriorStationKey; durationSec: number },
    { key: string; labelFa: string; stationKey: InteriorStationKey; durationSec: number },
    { key: string; labelFa: string; stationKey: InteriorStationKey; durationSec: number },
  ];
}

const STATION_COORDS: Readonly<Record<InteriorStationKey, { x: number; z: number; yaw: number }>> =
  Object.freeze({
    raw_storage: Object.freeze({ x: -2.85, z: -1.65, yaw: 0.45 }),
    primary_hearth: Object.freeze({ x: 0.0, z: -2.05, yaw: 0.0 }),
    craft_bench: Object.freeze({ x: 0.15, z: 0.85, yaw: Math.PI }),
    finishing_basin: Object.freeze({ x: 2.85, z: -1.15, yaw: -0.65 }),
    rest_stool: Object.freeze({ x: -2.65, z: 1.75, yaw: 1.15 }),
  });

const BLUEPRINTS: Readonly<Record<string, BuildingBlueprint>> = Object.freeze({
  // ======================== 7 BASE CITY BUILDINGS ========================
  warehouse: {
    category: 'base',
    titleFa: 'انبار مرکزی و خزانه منابع',
    subtitleFa: 'چیدمان زنده قفسه‌ها، صندوق‌های طلا و غله بر پایه موجودی واقعی شهر',
    workerRoleFa: 'انباردار ارشد',
    productLabelFa: 'نگهداری ایمن طلا، غله و مصالح',
    palette: {
      skyBgHex: '#18120c',
      fogHex: '#1c150e',
      floorPrimaryHex: '#5c4632',
      floorSecondaryHex: '#433223',
      wallPrimaryHex: '#4f3e2e',
      wallTrimHex: '#92623a',
      ambientSkyHex: '#fde68a',
      ambientGroundHex: '#3b2818',
      keyLightHex: '#ffdfb0',
      keyIntensity: 1.35,
      accentGlowHex: '#fbbf24',
      accentIntensity: 1.1,
      workerTunicHex: '#b45309',
      workerCloakHex: '#fef3c7',
    },
    stationLabels: {
      raw_storage: { labelFa: 'قفسه گونی غله', toolFa: 'دفتر ثبت موجودی', accentHex: '#eab308' },
      primary_hearth: { labelFa: 'خزانه صندوق طلا', toolFa: 'کلید برنجی خزانه', accentHex: '#fbbf24' },
      craft_bench: { labelFa: 'میز توزین بار', toolFa: 'ترازوی انبار', accentHex: '#f59e0b' },
      finishing_basin: { labelFa: 'سکوی سنگ و مصالح', toolFa: 'مهر تحویل کالا', accentHex: '#94a3b8' },
      rest_stool: { labelFa: 'چهارپایه نگهبان', toolFa: 'فانوس بازرسی', accentHex: '#38bdf8' },
    },
    stages: [
      { key: 'wh_receive', labelFa: 'تحویل و شمارش بار کاروان', stationKey: 'raw_storage', durationSec: 3.4 },
      { key: 'wh_sort_gold', labelFa: 'چیدمان صندوق‌های طلا در خزانه', stationKey: 'primary_hearth', durationSec: 3.6 },
      { key: 'wh_weigh', labelFa: 'توزین غله و ثبت در دفتر انبار', stationKey: 'craft_bench', durationSec: 3.2 },
      { key: 'wh_stack_stone', labelFa: 'دسته‌بندی توده‌های سنگ و چوب', stationKey: 'finishing_basin', durationSec: 3.4 },
      { key: 'wh_seal', labelFa: 'بازرسی قفل‌ها و گزارش نهایی', stationKey: 'rest_stool', durationSec: 2.8 },
    ],
  },

  town_hall: {
    category: 'base',
    titleFa: 'خانه اصلی و تالار فرمانروایی',
    subtitleFa: 'فرش ایرانی، میز نقشه سیاره، پرچم‌ها و تندیس‌های شکوه شهر',
    workerRoleFa: 'معمار دیوان',
    productLabelFa: 'مدیریت کلان و سیاست‌های تمدن',
    palette: {
      skyBgHex: '#10182b',
      fogHex: '#141e36',
      floorPrimaryHex: '#5c4b37',
      floorSecondaryHex: '#1f4e5f',
      wallPrimaryHex: '#2f3d58',
      wallTrimHex: '#d97706',
      ambientSkyHex: '#7dd3fc',
      ambientGroundHex: '#2b2419',
      keyLightHex: '#fef0c7',
      keyIntensity: 1.4,
      accentGlowHex: '#2dd4bf',
      accentIntensity: 1.2,
      workerTunicHex: '#0f766e',
      workerCloakHex: '#fbbf24',
    },
    stationLabels: {
      raw_storage: { labelFa: 'بایگانی فرمان‌ها', toolFa: 'طومار سلطنتی', accentHex: '#38bdf8' },
      primary_hearth: { labelFa: 'تختگاه و پرچم‌ها', toolFa: 'نشان فرمانروا', accentHex: '#fbbf24' },
      craft_bench: { labelFa: 'میز نقشه سیاره', toolFa: 'پرگار طلایی', accentHex: '#2dd4bf' },
      finishing_basin: { labelFa: 'تندیس افتخار شهر', toolFa: 'مهر زرین دیوان', accentHex: '#f59e0b' },
      rest_stool: { labelFa: 'صفه مشورت', toolFa: 'قلم خوشنویسی', accentHex: '#a78bfa' },
    },
    stages: [
      { key: 'th_scrolls', labelFa: 'بازبینی فرمان‌ها و آمار جمعیت', stationKey: 'raw_storage', durationSec: 3.5 },
      { key: 'th_banners', labelFa: 'برافراشتن پرچم‌های سطح جدید', stationKey: 'primary_hearth', durationSec: 3.2 },
      { key: 'th_map', labelFa: 'ترسیم نقشه توسعه روی میز سیاره', stationKey: 'craft_bench', durationSec: 3.8 },
      { key: 'th_statue', labelFa: 'مهر تأیید کنار تندیس‌های تالار', stationKey: 'finishing_basin', durationSec: 3.3 },
      { key: 'th_council', labelFa: 'ثبت گزارش دیوان و استراحت کوتاه', stationKey: 'rest_stool', durationSec: 2.8 },
    ],
  },

  barracks: {
    category: 'base',
    titleFa: 'سربازخانه و میدان تمرین سپاه',
    subtitleFa: 'پایه سلاح، آدمک تمرین، میز تاکتیک و حضور زنده سربازان شهر',
    workerRoleFa: 'فرمانده پادگان',
    productLabelFa: 'آموزش و آماده‌باش دفاعی شهر',
    palette: {
      skyBgHex: '#1b1116',
      fogHex: '#21151b',
      floorPrimaryHex: '#4f4641',
      floorSecondaryHex: '#3a2a28',
      wallPrimaryHex: '#3f3535',
      wallTrimHex: '#dc2626',
      ambientSkyHex: '#fca5a5',
      ambientGroundHex: '#231819',
      keyLightHex: '#fed7aa',
      keyIntensity: 1.38,
      accentGlowHex: '#ef4444',
      accentIntensity: 1.15,
      workerTunicHex: '#b91c1c',
      workerCloakHex: '#cbd5e1',
    },
    stationLabels: {
      raw_storage: { labelFa: 'پایه سلاح و سپر', toolFa: 'شمشیر و سپر', accentHex: '#cbd5e1' },
      primary_hearth: { labelFa: 'آدمک تمرین رزم', toolFa: 'نیزه آموزشی', accentHex: '#ef4444' },
      craft_bench: { labelFa: 'میز تاکتیک نبرد', toolFa: 'نشانه‌های سپاه', accentHex: '#f59e0b' },
      finishing_basin: { labelFa: 'بازرسی زره‌ها', toolFa: 'روغن پولیش فولاد', accentHex: '#38bdf8' },
      rest_stool: { labelFa: 'نیمکت استراحت سپاه', toolFa: 'قمقمه آب خنک', accentHex: '#22c55e' },
    },
    stages: [
      { key: 'br_armory', labelFa: 'برداشتن سلاح و سپر از پایه', stationKey: 'raw_storage', durationSec: 3.1 },
      { key: 'br_drill', labelFa: 'تمرین رزم روی آدمک چوبی', stationKey: 'primary_hearth', durationSec: 3.6 },
      { key: 'br_tactics', labelFa: 'چیدمان آرایش روی میز تاکتیک', stationKey: 'craft_bench', durationSec: 3.5 },
      { key: 'br_inspect', labelFa: 'بازبینی سپرها و زره سربازان', stationKey: 'finishing_basin', durationSec: 3.2 },
      { key: 'br_regroup', labelFa: 'تنفس کوتاه و آماده باش گشت', stationKey: 'rest_stool', durationSec: 2.7 },
    ],
  },

  farm: {
    category: 'base',
    titleFa: 'مزرعه گندم و انبارک برداشت',
    subtitleFa: 'انبارک چوبی، دسته‌های گندم طلایی، ابزار کشاورزی و چرخ چاه آب',
    workerRoleFa: 'برزگر سرپرست',
    productLabelFa: 'برداشت غله و تأمین انرژی شهر',
    palette: {
      skyBgHex: '#112217',
      fogHex: '#152b1d',
      floorPrimaryHex: '#5a4d32',
      floorSecondaryHex: '#3d5a35',
      wallPrimaryHex: '#59422b',
      wallTrimHex: '#65a30d',
      ambientSkyHex: '#bbf7d0',
      ambientGroundHex: '#362d1a',
      keyLightHex: '#fef08a',
      keyIntensity: 1.45,
      accentGlowHex: '#84cc16',
      accentIntensity: 0.95,
      workerTunicHex: '#15803d',
      workerCloakHex: '#fde047',
    },
    stationLabels: {
      raw_storage: { labelFa: 'انبارک کاه و بذر', toolFa: 'کیسه بذر طلایی', accentHex: '#eab308' },
      primary_hearth: { labelFa: 'چرخ چاه آبیاری', toolFa: 'سطل چوبی آب', accentHex: '#38bdf8' },
      craft_bench: { labelFa: 'بسته‌بندی گندم', toolFa: 'داس درو', accentHex: '#a3e635' },
      finishing_basin: { labelFa: 'قفسه ابزار زراعت', toolFa: 'چنگک برداشت', accentHex: '#f59e0b' },
      rest_stool: { labelFa: 'سایه‌بان برزگر', toolFa: 'کوزه دوغ خنک', accentHex: '#2dd4bf' },
    },
    stages: [
      { key: 'fm_seed', labelFa: 'گزینش بذر سالم از انبارک', stationKey: 'raw_storage', durationSec: 3.1 },
      { key: 'fm_water', labelFa: 'کشیدن آب از چرخ چاه', stationKey: 'primary_hearth', durationSec: 3.4 },
      { key: 'fm_bundle', labelFa: 'درو و دسته‌بندی گندم طلایی', stationKey: 'craft_bench', durationSec: 3.6 },
      { key: 'fm_tools', labelFa: 'چیدن ابزار و آماده کردن ارسال', stationKey: 'finishing_basin', durationSec: 3.0 },
      { key: 'fm_rest', labelFa: 'استراحت کوتاه در سایه‌بان', stationKey: 'rest_stool', durationSec: 2.6 },
    ],
  },

  house: {
    category: 'base',
    titleFa: 'خانه مسکونی و کاشانه گرم',
    subtitleFa: 'فرش بافتنی، طاقچه سنتی، فانوس طلایی و میز غذای خانوادگی',
    workerRoleFa: 'کدبانوی خانه',
    productLabelFa: 'آرامش خانواده و رشد جمعیت',
    palette: {
      skyBgHex: '#1f1512',
      fogHex: '#261a16',
      floorPrimaryHex: '#6b4f39',
      floorSecondaryHex: '#8b2f2f',
      wallPrimaryHex: '#735a44',
      wallTrimHex: '#d97706',
      ambientSkyHex: '#fde68a',
      ambientGroundHex: '#33221a',
      keyLightHex: '#ffd8a8',
      keyIntensity: 1.4,
      accentGlowHex: '#fb923c',
      accentIntensity: 1.15,
      workerTunicHex: '#c2410c',
      workerCloakHex: '#fef3c7',
    },
    stationLabels: {
      raw_storage: { labelFa: 'طاقچه و صندوقچه', toolFa: 'بقچه پارچه‌ای', accentHex: '#f59e0b' },
      primary_hearth: { labelFa: 'اجاق و فانوس گرم', toolFa: 'شعله‌دان برنجی', accentHex: '#fb923c' },
      craft_bench: { labelFa: 'میز غذای خانواده', toolFa: 'سینی نان و میوه', accentHex: '#fbbf24' },
      finishing_basin: { labelFa: 'قالی و گردگیری', toolFa: 'جاروی حصیری', accentHex: '#e11d48' },
      rest_stool: { labelFa: 'پشتی و کرسی چای', toolFa: 'قوری سفالی', accentHex: '#34d399' },
    },
    stages: [
      { key: 'hs_shelf', labelFa: 'مرتب‌سازی طاقچه و صندوقچه', stationKey: 'raw_storage', durationSec: 3.0 },
      { key: 'hs_lantern', labelFa: 'روشن کردن فانوس و اجاق گرم', stationKey: 'primary_hearth', durationSec: 3.2 },
      { key: 'hs_table', labelFa: 'چیدن میز غذای گرم خانواده', stationKey: 'craft_bench', durationSec: 3.5 },
      { key: 'hs_rug', labelFa: 'آراستن فرش ایرانی اتاق', stationKey: 'finishing_basin', durationSec: 3.1 },
      { key: 'hs_tea', labelFa: 'آرامش و صرف چای عصرگاهی', stationKey: 'rest_stool', durationSec: 2.8 },
    ],
  },

  temple: {
    category: 'base',
    titleFa: 'معبد فیروزه‌ای و محراب نیایش',
    subtitleFa: 'محراب فیروزه‌ای-طلایی، مشعل‌های نورانی و طومارهای آیینی',
    workerRoleFa: 'پاسدار محراب',
    productLabelFa: 'آرامش روح جمعی و برکت شهر',
    palette: {
      skyBgHex: '#0c1f24',
      fogHex: '#10282e',
      floorPrimaryHex: '#2f535b',
      floorSecondaryHex: '#163942',
      wallPrimaryHex: '#23424a',
      wallTrimHex: '#fbbf24',
      ambientSkyHex: '#99f6e4',
      ambientGroundHex: '#182b30',
      keyLightHex: '#fef3c7',
      keyIntensity: 1.38,
      accentGlowHex: '#2dd4bf',
      accentIntensity: 1.35,
      workerTunicHex: '#0d9488',
      workerCloakHex: '#fde047',
    },
    stationLabels: {
      raw_storage: { labelFa: 'گنجینه طومارهای آیینی', toolFa: 'طومار زرکوب', accentHex: '#fbbf24' },
      primary_hearth: { labelFa: 'محراب فیروزه‌ای', toolFa: 'عوددان طلایی', accentHex: '#2dd4bf' },
      craft_bench: { labelFa: 'میز تذهیب دعا', toolFa: 'قلم نی آیینی', accentHex: '#38bdf8' },
      finishing_basin: { labelFa: 'مشعل‌های نورانی', toolFa: 'مشعل برنزی', accentHex: '#f59e0b' },
      rest_stool: { labelFa: 'خلوتگه سکوت', toolFa: 'تسبیح فیروزه‌ای', accentHex: '#6ee7b7' },
    },
    stages: [
      { key: 'tp_scrolls', labelFa: 'گشودن طومارهای کهن آیینی', stationKey: 'raw_storage', durationSec: 3.4 },
      { key: 'tp_altar', labelFa: 'افروختن عود بر محراب فیروزه‌ای', stationKey: 'primary_hearth', durationSec: 3.7 },
      { key: 'tp_write', labelFa: 'نگارش سرود صلح برای مردم', stationKey: 'craft_bench', durationSec: 3.5 },
      { key: 'tp_torch', labelFa: 'نورانی کردن مشعل‌های تالار', stationKey: 'finishing_basin', durationSec: 3.1 },
      { key: 'tp_meditate', labelFa: 'نیایش خاموش و توازن روحیه', stationKey: 'rest_stool', durationSec: 2.9 },
    ],
  },

  lab: {
    category: 'base',
    titleFa: 'آزمایشگاه کیمیاگری و پژوهش',
    subtitleFa: 'میزهای کیمیا، شیشه‌های درخشان عصاره و اسطرلاب کوچک برنجی',
    workerRoleFa: 'کیمیاگر پژوهشگر',
    productLabelFa: 'کشف دانش نو و فرمول‌های پیشرفته',
    palette: {
      skyBgHex: '#0c1628',
      fogHex: '#101d33',
      floorPrimaryHex: '#2a384e',
      floorSecondaryHex: '#1e293b',
      wallPrimaryHex: '#243145',
      wallTrimHex: '#38bdf8',
      ambientSkyHex: '#7dd3fc',
      ambientGroundHex: '#141e2e',
      keyLightHex: '#e0f2fe',
      keyIntensity: 1.32,
      accentGlowHex: '#22d3ee',
      accentIntensity: 1.4,
      workerTunicHex: '#0284c7',
      workerCloakHex: '#a5f3fc',
    },
    stationLabels: {
      raw_storage: { labelFa: 'قفسه عصاره‌ها', toolFa: 'شیشه نمونه آبی', accentHex: '#38bdf8' },
      primary_hearth: { labelFa: 'اسطرلاب کوچک', toolFa: 'ذره بین برنجی', accentHex: '#fbbf24' },
      craft_bench: { labelFa: 'میز کیمیاگری', toolFa: 'لوله تقطیر', accentHex: '#22d3ee' },
      finishing_basin: { labelFa: 'سنجش پایداری محلول', toolFa: 'قطره‌چکان شیشه‌ای', accentHex: '#34d399' },
      rest_stool: { labelFa: 'دفتر ثبت کشفیات', toolFa: 'قلم و مرکب', accentHex: '#a78bfa' },
    },
    stages: [
      { key: 'lb_reagents', labelFa: 'برداشت شیشه‌های درخشان نمونه', stationKey: 'raw_storage', durationSec: 3.2 },
      { key: 'lb_astro', labelFa: 'تنظیم زاویه اسطرلاب کوچک', stationKey: 'primary_hearth', durationSec: 3.5 },
      { key: 'lb_mix', labelFa: 'ترکیب عصاره‌ها روی میز کیمیا', stationKey: 'craft_bench', durationSec: 3.8 },
      { key: 'lb_verify', labelFa: 'سنجش خلوص و درخشش محلول', stationKey: 'finishing_basin', durationSec: 3.3 },
      { key: 'lb_log', labelFa: 'ثبت نتیجه پژوهش در دفتر دانش', stationKey: 'rest_stool', durationSec: 2.8 },
    ],
  },

  // ======================== 11 PROFESSION WORKSHOPS ========================
  bakery: {
    category: 'workshop',
    titleFa: 'نانوایی و تنور هیزمی',
    subtitleFa: 'تنور روشن سفالی، میز چوبی خمیرگیری و سینی نان‌های داغ',
    workerRoleFa: 'نانوای استادکار',
    productLabelFa: 'نان تازه و آذوقه گرم شهر',
    palette: {
      skyBgHex: '#21130b',
      fogHex: '#26170d',
      floorPrimaryHex: '#634129',
      floorSecondaryHex: '#4a2e1b',
      wallPrimaryHex: '#593b25',
      wallTrimHex: '#d97706',
      ambientSkyHex: '#fde68a',
      ambientGroundHex: '#301d11',
      keyLightHex: '#ffcf99',
      keyIntensity: 1.4,
      accentGlowHex: '#f97316',
      accentIntensity: 1.5,
      workerTunicHex: '#d97706',
      workerCloakHex: '#fef3c7',
    },
    stationLabels: {
      raw_storage: { labelFa: 'انبار آرد و گندم', toolFa: 'الک چوبی آرد', accentHex: '#eab308' },
      primary_hearth: { labelFa: 'تنور هیزمی روشن', toolFa: 'پاروی بلند تنور', accentHex: '#f97316' },
      craft_bench: { labelFa: 'میز خمیرگیری', toolFa: 'وردنه و چانه خمیر', accentHex: '#fbbf24' },
      finishing_basin: { labelFa: 'قفسه نان تازه', toolFa: 'دستکش پارچه‌ای', accentHex: '#fde047' },
      rest_stool: { labelFa: 'نیمکت چای نانوا', toolFa: 'استکان چای داغ', accentHex: '#34d399' },
    },
    stages: [
      { key: 'bk_flour', labelFa: 'الک کردن آرد گندم مرغوب', stationKey: 'raw_storage', durationSec: 3.0 },
      { key: 'bk_knead', labelFa: 'ورز دادن خمیر روی میز چوبی', stationKey: 'craft_bench', durationSec: 3.5 },
      { key: 'bk_bake', labelFa: 'پخت نان در تنور هیزمی روشن', stationKey: 'primary_hearth', durationSec: 3.8 },
      { key: 'bk_rack', labelFa: 'چیدن نان‌های برشته روی قفسه', stationKey: 'finishing_basin', durationSec: 2.9 },
      { key: 'bk_tea', labelFa: 'دم کشیدن چای کنار گرمای تنور', stationKey: 'rest_stool', durationSec: 2.6 },
    ],
  },

  blacksmith: {
    category: 'workshop',
    titleFa: 'آهنگری و کوره گداخته',
    subtitleFa: 'کوره پرشعله، سندان سنگین فولادی و انبار شمش‌های آهن',
    workerRoleFa: 'آهنگر چکش‌زن',
    productLabelFa: 'تیغه‌ها، زره‌ها و ابزار فولادی',
    palette: {
      skyBgHex: '#1c0f0e',
      fogHex: '#211211',
      floorPrimaryHex: '#3e3534',
      floorSecondaryHex: '#292221',
      wallPrimaryHex: '#362d2c',
      wallTrimHex: '#ea580c',
      ambientSkyHex: '#fdba74',
      ambientGroundHex: '#1d1413',
      keyLightHex: '#ffcca3',
      keyIntensity: 1.32,
      accentGlowHex: '#ff6b1a',
      accentIntensity: 1.7,
      workerTunicHex: '#7c2d12',
      workerCloakHex: '#f97316',
    },
    stationLabels: {
      raw_storage: { labelFa: 'توده شمش آهن', toolFa: 'انبر بلند کوره', accentHex: '#94a3b8' },
      primary_hearth: { labelFa: 'کوره گداخته ذوب', toolFa: 'دمنده چرمی', accentHex: '#f97316' },
      craft_bench: { labelFa: 'سندان سنگین', toolFa: 'پتک فولادی', accentHex: '#fbbf24' },
      finishing_basin: { labelFa: 'حوض آب‌دهی تیغه', toolFa: 'سنگ تیزکن', accentHex: '#38bdf8' },
      rest_stool: { labelFa: 'گوشه استراحت', toolFa: 'مشک آب خنک', accentHex: '#34d399' },
    },
    stages: [
      { key: 'bs_iron', labelFa: 'گزینش شمش آهن خام از انبار', stationKey: 'raw_storage', durationSec: 3.1 },
      { key: 'bs_heat', labelFa: 'گداختن فلز درون کوره پرشعله', stationKey: 'primary_hearth', durationSec: 3.6 },
      { key: 'bs_anvil', labelFa: 'چکش‌کاری دقیق روی سندان سنگین', stationKey: 'craft_bench', durationSec: 3.8 },
      { key: 'bs_quench', labelFa: 'آب‌دهی و آبدیده کردن فولاد', stationKey: 'finishing_basin', durationSec: 3.1 },
      { key: 'bs_cool', labelFa: 'نوشیدن آب خنک و بازبینی تیغه', stationKey: 'rest_stool', durationSec: 2.6 },
    ],
  },

  mine_shaft: {
    category: 'workshop',
    titleFa: 'معدن و دهلیز کریستال',
    subtitleFa: 'دیواره صخره‌ای غار، ریل آهنی، واگن سنگ و رگه‌های کریستال درخشان',
    workerRoleFa: 'معدن‌کار خبره',
    productLabelFa: 'استخراج سنگ، آهن و کریستال کمیاب',
    isCaveInterior: true,
    palette: {
      skyBgHex: '#0f131b',
      fogHex: '#131823',
      floorPrimaryHex: '#343b48',
      floorSecondaryHex: '#232833',
      wallPrimaryHex: '#2c3340',
      wallTrimHex: '#38bdf8',
      ambientSkyHex: '#7dd3fc',
      ambientGroundHex: '#151921',
      keyLightHex: '#fef08a',
      keyIntensity: 1.25,
      accentGlowHex: '#38bdf8',
      accentIntensity: 1.65,
      workerTunicHex: '#475569',
      workerCloakHex: '#facc15',
    },
    stationLabels: {
      raw_storage: { labelFa: 'رگه کریستال درخشان', toolFa: 'کلنگ فولادی', accentHex: '#38bdf8' },
      primary_hearth: { labelFa: 'دهانه غار و فانوس', toolFa: 'چراغ ایمنی معدن', accentHex: '#fbbf24' },
      craft_bench: { labelFa: 'میز خردایش سنگ', toolFa: 'چکش زمین‌شناسی', accentHex: '#94a3b8' },
      finishing_basin: { labelFa: 'ریل و واگن بارگیری', toolFa: 'بیل بارگیری', accentHex: '#f59e0b' },
      rest_stool: { labelFa: 'طاقچه استراحت', toolFa: 'فانوس کم‌نور', accentHex: '#2dd4bf' },
    },
    stages: [
      { key: 'mn_vein', labelFa: 'شکافتن رگه کریستال در دیواره غار', stationKey: 'raw_storage', durationSec: 3.7 },
      { key: 'mn_lamp', labelFa: 'بررسی ایمنی سقف دهلیز و فانوس', stationKey: 'primary_hearth', durationSec: 3.0 },
      { key: 'mn_crush', labelFa: 'خردایش و جداسازی کانی‌های ناب', stationKey: 'craft_bench', durationSec: 3.5 },
      { key: 'mn_cart', labelFa: 'بارگیری سنگ‌ها در واگن روی ریل', stationKey: 'finishing_basin', durationSec: 3.4 },
      { key: 'mn_rest', labelFa: 'تازه کردن نفس در طاقچه معدن', stationKey: 'rest_stool', durationSec: 2.7 },
    ],
  },

  market: {
    category: 'workshop',
    titleFa: 'بازارچه و حجره تجارت',
    subtitleFa: 'حجره‌های پارچه‌ای رنگین، ترازوی برنجی و صندوق‌های کالای کاروان',
    workerRoleFa: 'حجره‌دار کاروان',
    productLabelFa: 'تجارت پررونق و افزایش طلای شهر',
    palette: {
      skyBgHex: '#0d1f19',
      fogHex: '#10261f',
      floorPrimaryHex: '#594a38',
      floorSecondaryHex: '#1b4739',
      wallPrimaryHex: '#2b473d',
      wallTrimHex: '#10b981',
      ambientSkyHex: '#a7f3d0',
      ambientGroundHex: '#281e14',
      keyLightHex: '#fef3c7',
      keyIntensity: 1.42,
      accentGlowHex: '#34d399',
      accentIntensity: 1.05,
      workerTunicHex: '#047857',
      workerCloakHex: '#fbbf24',
    },
    stationLabels: {
      raw_storage: { labelFa: 'صندوق‌های کالا', toolFa: 'قلاب باربری', accentHex: '#f59e0b' },
      primary_hearth: { labelFa: 'حجره پارچه‌های رنگین', toolFa: 'گز برنجی', accentHex: '#ec4899' },
      craft_bench: { labelFa: 'ترازوی برنجی و سکه', toolFa: 'وزنه‌های دقیق', accentHex: '#fbbf24' },
      finishing_basin: { labelFa: 'پیشخوان معامله', toolFa: 'مهر مومی تجارت', accentHex: '#10b981' },
      rest_stool: { labelFa: 'سکو و سماور', toolFa: 'فنجان چای', accentHex: '#38bdf8' },
    },
    stages: [
      { key: 'mk_unpack', labelFa: 'گشودن صندوق‌های کاروان تجاری', stationKey: 'raw_storage', durationSec: 3.1 },
      { key: 'mk_cloth', labelFa: 'چیدن پارچه‌های ابریشمی در حجره', stationKey: 'primary_hearth', durationSec: 3.3 },
      { key: 'mk_scale', labelFa: 'توزین کالا با ترازوی برنجی', stationKey: 'craft_bench', durationSec: 3.4 },
      { key: 'mk_deal', labelFa: 'مهر زدن معامله و شمارش سکه‌ها', stationKey: 'finishing_basin', durationSec: 3.2 },
      { key: 'mk_tea', labelFa: 'پذیرایی چای از بازرگانان', stationKey: 'rest_stool', durationSec: 2.7 },
    ],
  },

  fishing_dock: {
    category: 'workshop',
    titleFa: 'اسکله و بارانداز صیادان',
    subtitleFa: 'تخته‌های چوبی روی آب متحرک، قایق پارویی و سبدهای صید تازه',
    workerRoleFa: 'ناخدای اسکله',
    productLabelFa: 'صید دریایی و تدارکات آبی',
    hasWaterSurface: true,
    palette: {
      skyBgHex: '#091c28',
      fogHex: '#0c2433',
      floorPrimaryHex: '#63462c',
      floorSecondaryHex: '#087f9e',
      wallPrimaryHex: '#254252',
      wallTrimHex: '#38bdf8',
      ambientSkyHex: '#7dd3fc',
      ambientGroundHex: '#083244',
      keyLightHex: '#fef3c7',
      keyIntensity: 1.4,
      accentGlowHex: '#22d3ee',
      accentIntensity: 1.2,
      workerTunicHex: '#0369a1',
      workerCloakHex: '#bae6fd',
    },
    stationLabels: {
      raw_storage: { labelFa: 'جعبه تور و طناب', toolFa: 'سوزن بافت تور', accentHex: '#eab308' },
      primary_hearth: { labelFa: 'پهلوگیری قایق', toolFa: 'پاروی چوبی', accentHex: '#38bdf8' },
      craft_bench: { labelFa: 'عرشه پاک‌سازی صید', toolFa: 'چاقوی صیادی', accentHex: '#22d3ee' },
      finishing_basin: { labelFa: 'سبد نمک‌سود', toolFa: 'کوزه نمک دریا', accentHex: '#94a3b8' },
      rest_stool: { labelFa: 'فانوس سر اسکله', toolFa: 'فانوس دریایی', accentHex: '#fbbf24' },
    },
    stages: [
      { key: 'fd_net', labelFa: 'بازبینی و بافتن تورهای صیادی', stationKey: 'raw_storage', durationSec: 3.1 },
      { key: 'fd_boat', labelFa: 'بستن طناب قایق به پایه اسکله', stationKey: 'primary_hearth', durationSec: 3.4 },
      { key: 'fd_clean', labelFa: 'تفکیک و پاک‌سازی صید تازه روی عرشه', stationKey: 'craft_bench', durationSec: 3.5 },
      { key: 'fd_salt', labelFa: 'نمک‌سود کردن سبدها برای ذخیره', stationKey: 'finishing_basin', durationSec: 3.1 },
      { key: 'fd_lantern', labelFa: 'روشن کردن فانوس بارانداز', stationKey: 'rest_stool', durationSec: 2.7 },
    ],
  },

  school: {
    category: 'workshop',
    titleFa: 'مکتب‌خانه و دبستان شهر',
    subtitleFa: 'تخته‌سیاه آموزشی، نیمکت‌های چوبی و قفسه کتاب‌های پایه',
    workerRoleFa: 'آموزگار مکتب',
    productLabelFa: 'آموزش نسل جدید و دانش پایه',
    palette: {
      skyBgHex: '#0f1c30',
      fogHex: '#13233b',
      floorPrimaryHex: '#5c4632',
      floorSecondaryHex: '#243c5e',
      wallPrimaryHex: '#2d4466',
      wallTrimHex: '#38bdf8',
      ambientSkyHex: '#bae6fd',
      ambientGroundHex: '#1e2c42',
      keyLightHex: '#fef3c7',
      keyIntensity: 1.4,
      accentGlowHex: '#38bdf8',
      accentIntensity: 0.95,
      workerTunicHex: '#0284c7',
      workerCloakHex: '#fef3c7',
    },
    stationLabels: {
      raw_storage: { labelFa: 'قفسه کتاب‌ها', toolFa: 'کتاب جلدچرم', accentHex: '#f59e0b' },
      primary_hearth: { labelFa: 'تخته‌سیاه آموزش', toolFa: 'گچ سفید', accentHex: '#e2e8f0' },
      craft_bench: { labelFa: 'نیمکت‌های دانش‌پژوهان', toolFa: 'لوح چوبی', accentHex: '#38bdf8' },
      finishing_basin: { labelFa: 'میز تصحیح مشق', toolFa: 'قلم و مهر تشویق', accentHex: '#34d399' },
      rest_stool: { labelFa: 'کرسی مطالعه', toolFa: 'چراغ مطالعه', accentHex: '#fbbf24' },
    },
    stages: [
      { key: 'sc_books', labelFa: 'برداشتن کتاب‌های درس از قفسه', stationKey: 'raw_storage', durationSec: 3.0 },
      { key: 'sc_board', labelFa: 'نوشتن درس تازه روی تخته‌سیاه', stationKey: 'primary_hearth', durationSec: 3.6 },
      { key: 'sc_bench', labelFa: 'راهنمایی کنار نیمکت دانش‌آموزان', stationKey: 'craft_bench', durationSec: 3.4 },
      { key: 'sc_check', labelFa: 'تصحیح لوح‌ها و ثبت پیشرفت', stationKey: 'finishing_basin', durationSec: 3.1 },
      { key: 'sc_read', labelFa: 'مطالعه آرام در کرسی معلم', stationKey: 'rest_stool', durationSec: 2.7 },
    ],
  },

  craftsman_workshop: {
    category: 'workshop',
    titleFa: 'کارگاه صنعتگری و نجاری',
    subtitleFa: 'میز نجاری با گیره، چرخ‌تراش چوب و قفسه ابزار دقیق',
    workerRoleFa: 'صنعتگر ماهر',
    productLabelFa: 'ابزار دقیق و مصنوعات شهری',
    palette: {
      skyBgHex: '#1f180c',
      fogHex: '#241c0f',
      floorPrimaryHex: '#63492a',
      floorSecondaryHex: '#45321c',
      wallPrimaryHex: '#4d3a24',
      wallTrimHex: '#eab308',
      ambientSkyHex: '#fde047',
      ambientGroundHex: '#291f12',
      keyLightHex: '#ffebba',
      keyIntensity: 1.4,
      accentGlowHex: '#eab308',
      accentIntensity: 1.0,
      workerTunicHex: '#a16207',
      workerCloakHex: '#fef08a',
    },
    stationLabels: {
      raw_storage: { labelFa: 'انبار الوار چوب', toolFa: 'گونیا و خط‌کش', accentHex: '#d97706' },
      primary_hearth: { labelFa: 'چرخ‌تراش چوبی', toolFa: 'اسکنه تراش', accentHex: '#eab308' },
      craft_bench: { labelFa: 'میز نجاری و گیره', toolFa: 'رنده و چکش چوبی', accentHex: '#f59e0b' },
      finishing_basin: { labelFa: 'میز روغن و جلا', toolFa: 'برس جلاکاری', accentHex: '#2dd4bf' },
      rest_stool: { labelFa: 'چهارپایه کارگاه', toolFa: 'فنجان دم‌نوش', accentHex: '#34d399' },
    },
    stages: [
      { key: 'cw_wood', labelFa: 'انتخاب و اندازه‌گیری الوار خشک', stationKey: 'raw_storage', durationSec: 3.1 },
      { key: 'cw_lathe', labelFa: 'تراشیدن پایه روی چرخ‌تراش', stationKey: 'primary_hearth', durationSec: 3.6 },
      { key: 'cw_clamp', labelFa: 'اتصال و مهار قطعات با گیره', stationKey: 'craft_bench', durationSec: 3.5 },
      { key: 'cw_varnish', labelFa: 'روغن‌کاری و جلای نهایی چوب', stationKey: 'finishing_basin', durationSec: 3.0 },
      { key: 'cw_rest', labelFa: 'استراحت کوتاه و پاکسازی براده', stationKey: 'rest_stool', durationSec: 2.6 },
    ],
  },

  university: {
    category: 'workshop',
    titleFa: 'دانشگاه و رصدخانه علمی',
    subtitleFa: 'اسطرلاب سه‌بعدی چرخان، کتابخانه مرتفع و میز فرمول‌های نجومی',
    workerRoleFa: 'استاد پژوهشکده',
    productLabelFa: 'حکمت پیشرفته و اکتشاف علمی',
    palette: {
      skyBgHex: '#12122e',
      fogHex: '#171738',
      floorPrimaryHex: '#2e2b59',
      floorSecondaryHex: '#1c1a3d',
      wallPrimaryHex: '#26234d',
      wallTrimHex: '#818cf8',
      ambientSkyHex: '#c7d2fe',
      ambientGroundHex: '#181633',
      keyLightHex: '#fef3c7',
      keyIntensity: 1.38,
      accentGlowHex: '#818cf8',
      accentIntensity: 1.4,
      workerTunicHex: '#4338ca',
      workerCloakHex: '#fde047',
    },
    stationLabels: {
      raw_storage: { labelFa: 'کتابخانه مرتفع', toolFa: 'کتاب نجوم کهن', accentHex: '#818cf8' },
      primary_hearth: { labelFa: 'اسطرلاب سه‌بعدی', toolFa: 'اسطرلاب برنجی', accentHex: '#fbbf24' },
      craft_bench: { labelFa: 'میز فرمول‌ها', toolFa: 'پرگار طلایی', accentHex: '#38bdf8' },
      finishing_basin: { labelFa: 'بایگانی رساله‌ها', toolFa: 'قلم خوشنویسی', accentHex: '#c084fc' },
      rest_stool: { labelFa: 'تالار گفتگو', toolFa: 'فنجان قهوه', accentHex: '#34d399' },
    },
    stages: [
      { key: 'uv_lib', labelFa: 'بررسی متون نجومی در کتابخانه', stationKey: 'raw_storage', durationSec: 3.3 },
      { key: 'uv_astro', labelFa: 'رصد مدارها با اسطرلاب چرخان', stationKey: 'primary_hearth', durationSec: 3.8 },
      { key: 'uv_math', labelFa: 'نگارش محاسبات روی میز فرمول', stationKey: 'craft_bench', durationSec: 3.5 },
      { key: 'uv_archive', labelFa: 'مهر و بایگانی رساله جدید', stationKey: 'finishing_basin', durationSec: 3.1 },
      { key: 'uv_talk', labelFa: 'اندیشیدن و استراحت در تالار', stationKey: 'rest_stool', durationSec: 2.8 },
    ],
  },

  hunter_guild: {
    category: 'workshop',
    titleFa: 'انجمن شکار و ردیابی',
    subtitleFa: 'میز نقشه مناطق، پایه کمان و تیردان و آتشدان گرم اردو',
    workerRoleFa: 'راهنمای انجمن',
    productLabelFa: 'توان رزمی و نشان‌های شکار',
    palette: {
      skyBgHex: '#1f1016',
      fogHex: '#26131b',
      floorPrimaryHex: '#4f3a32',
      floorSecondaryHex: '#362621',
      wallPrimaryHex: '#402c27',
      wallTrimHex: '#f43f5e',
      ambientSkyHex: '#fecdd3',
      ambientGroundHex: '#241517',
      keyLightHex: '#fed7aa',
      keyIntensity: 1.35,
      accentGlowHex: '#fb7185',
      accentIntensity: 1.25,
      workerTunicHex: '#9f1239',
      workerCloakHex: '#fde68a',
    },
    stationLabels: {
      raw_storage: { labelFa: 'پایه کمان و تیر', toolFa: 'کمان و تیردان', accentHex: '#fb7185' },
      primary_hearth: { labelFa: 'آتشدان اردوگاه', toolFa: 'شعله‌افروز', accentHex: '#f97316' },
      craft_bench: { labelFa: 'میز نقشه ردیابی', toolFa: 'قطب‌نمای میدانی', accentHex: '#fbbf24' },
      finishing_basin: { labelFa: 'تابلوی نشان‌ها', toolFa: 'دفتر ثبت شکار', accentHex: '#34d399' },
      rest_stool: { labelFa: 'نشیمن کنار آتش', toolFa: 'کتری صحرایی', accentHex: '#38bdf8' },
    },
    stages: [
      { key: 'hg_bow', labelFa: 'تنظیم زه کمان و بررسی تیرها', stationKey: 'raw_storage', durationSec: 3.1 },
      { key: 'hg_fire', labelFa: 'افروختن آتشدان اردوگاه انجمن', stationKey: 'primary_hearth', durationSec: 3.0 },
      { key: 'hg_map', labelFa: 'علامت‌گذاری ردپا روی میز نقشه', stationKey: 'craft_bench', durationSec: 3.7 },
      { key: 'hg_badge', labelFa: 'نصب نشان شکار جدید روی تابلو', stationKey: 'finishing_basin', durationSec: 3.1 },
      { key: 'hg_tea', labelFa: 'گرم شدن و استراحت کنار آتشدان', stationKey: 'rest_stool', durationSec: 2.7 },
    ],
  },

  healing_house: {
    category: 'workshop',
    titleFa: 'درمانگاه و دارالشفای حکیم',
    subtitleFa: 'قفسه گیاهان و شیشه‌های دارو، تخت آرامش و هاون مرمری',
    workerRoleFa: 'حکیم درمانگاه',
    productLabelFa: 'مرهم گیاهی و تندرستی شهروندان',
    palette: {
      skyBgHex: '#0b1e1d',
      fogHex: '#0f2625',
      floorPrimaryHex: '#2f4d4b',
      floorSecondaryHex: '#1d3635',
      wallPrimaryHex: '#274543',
      wallTrimHex: '#2dd4bf',
      ambientSkyHex: '#99f6e4',
      ambientGroundHex: '#132625',
      keyLightHex: '#ecfeff',
      keyIntensity: 1.4,
      accentGlowHex: '#2dd4bf',
      accentIntensity: 1.15,
      workerTunicHex: '#0f766e',
      workerCloakHex: '#ccfbf1',
    },
    stationLabels: {
      raw_storage: { labelFa: 'قفسه گیاهان دارویی', toolFa: 'ترازوی گیاهی', accentHex: '#34d399' },
      primary_hearth: { labelFa: 'انبیق عصاره‌گیری', toolFa: 'ظرف مسی تقطیر', accentHex: '#38bdf8' },
      craft_bench: { labelFa: 'هاون مرمری دارو', toolFa: 'دسته هاون سنگی', accentHex: '#2dd4bf' },
      finishing_basin: { labelFa: 'قفسه شیشه‌های دارو', toolFa: 'قطره‌چکان شیشه‌ای', accentHex: '#fbbf24' },
      rest_stool: { labelFa: 'تخت آرامش بیمار', toolFa: 'دم‌نوش آرام‌بخش', accentHex: '#a7f3d0' },
    },
    stages: [
      { key: 'hh_herb', labelFa: 'چیدن گیاهان خشک از قفسه دارو', stationKey: 'raw_storage', durationSec: 3.1 },
      { key: 'hh_mortar', labelFa: 'کوبیدن مرهم درون هاون مرمری', stationKey: 'craft_bench', durationSec: 3.6 },
      { key: 'hh_distill', labelFa: 'عصاره‌گیری آرام با حرارت ملایم', stationKey: 'primary_hearth', durationSec: 3.5 },
      { key: 'hh_bottle', labelFa: 'بسته‌بندی در شیشه‌های دارو', stationKey: 'finishing_basin', durationSec: 3.0 },
      { key: 'hh_bed', labelFa: 'آرامش و سرکشی به تخت استراحت', stationKey: 'rest_stool', durationSec: 2.8 },
    ],
  },

  arts_pavilion: {
    category: 'workshop',
    titleFa: 'تالار هنر و نگارگری',
    subtitleFa: 'فرش ایرانی، سه‌پایه نقاشی لاجوردی و سازهای سنتی',
    workerRoleFa: 'هنرمند نگارگر',
    productLabelFa: 'آثار هنری، موسیقی و نشاط مردم',
    palette: {
      skyBgHex: '#1f1026',
      fogHex: '#26142e',
      floorPrimaryHex: '#4f355c',
      floorSecondaryHex: '#7d244f',
      wallPrimaryHex: '#3d2647',
      wallTrimHex: '#e879f9',
      ambientSkyHex: '#f5d0fe',
      ambientGroundHex: '#211329',
      keyLightHex: '#fef3c7',
      keyIntensity: 1.4,
      accentGlowHex: '#e879f9',
      accentIntensity: 1.2,
      workerTunicHex: '#a21caf',
      workerCloakHex: '#fde047',
    },
    stationLabels: {
      raw_storage: { labelFa: 'گنجینه رنگدانه‌ها', toolFa: 'هاون رنگ لاجورد', accentHex: '#38bdf8' },
      primary_hearth: { labelFa: 'سه‌پایه نقاشی', toolFa: 'قلم‌موی ظریف', accentHex: '#e879f9' },
      craft_bench: { labelFa: 'میز نگارگری روی فرش', toolFa: 'بوم و پالت رنگ', accentHex: '#fbbf24' },
      finishing_basin: { labelFa: 'پایه نمایش آثار', toolFa: 'قاب زرکوب', accentHex: '#f43f5e' },
      rest_stool: { labelFa: 'گوشه ساز و نوا', toolFa: 'ساز سنتی', accentHex: '#34d399' },
    },
    stages: [
      { key: 'ap_pigment', labelFa: 'ساییدن رنگدانه فیروزه و لاجورد', stationKey: 'raw_storage', durationSec: 3.1 },
      { key: 'ap_easel', labelFa: 'طرح زدن روی سه‌پایه نقاشی', stationKey: 'primary_hearth', durationSec: 3.6 },
      { key: 'ap_detail', labelFa: 'نگارگری ظریف کنار فرش ایرانی', stationKey: 'craft_bench', durationSec: 3.7 },
      { key: 'ap_frame', labelFa: 'نصب اثر در قاب زرکوب تالار', stationKey: 'finishing_basin', durationSec: 3.0 },
      { key: 'ap_music', labelFa: 'نواختن ساز و تجدید الهام', stationKey: 'rest_stool', durationSec: 2.9 },
    ],
  },
});

function buildFallbackBlueprint(rawKey: string): BuildingBlueprint {
  const hash = hashKey32(rawKey);
  const hueA = (hash % 360);
  const hueB = (hueA + 42) % 360;
  const wallHex = `hsl(${hueA}, 28%, 24%)`;
  const floorHex = `hsl(${hueA}, 24%, 30%)`;
  const accentHex = `hsl(${hueB}, 72%, 58%)`;
  const cleanLabel = rawKey
    .replace(/[_-]+/g, ' ')
    .trim();
  const displayFa = cleanLabel.length > 0 ? `تالار ${cleanLabel}` : 'تالار کارگاهی شهر';

  return {
    category: 'fallback',
    titleFa: displayFa,
    subtitleFa: 'چیدمان خودکار سه‌بعدی با هوش مصنوعی آفلاین برای بناهای تازه',
    workerRoleFa: 'استادکار بنا',
    productLabelFa: 'تولید و خدمات تخصصی شهر',
    palette: {
      skyBgHex: '#121826',
      fogHex: '#161e30',
      floorPrimaryHex: floorHex,
      floorSecondaryHex: '#1e293b',
      wallPrimaryHex: wallHex,
      wallTrimHex: accentHex,
      ambientSkyHex: '#cbd5e1',
      ambientGroundHex: '#111827',
      keyLightHex: '#fef3c7',
      keyIntensity: 1.35,
      accentGlowHex: accentHex,
      accentIntensity: 1.05,
      workerTunicHex: accentHex,
      workerCloakHex: '#f8fafc',
    },
    stationLabels: {
      raw_storage: { labelFa: 'بخش مواد اولیه', toolFa: 'جعبه ابزار', accentHex: '#38bdf8' },
      primary_hearth: { labelFa: 'ایستگاه اصلی', toolFa: 'کلید تنظیم', accentHex },
      craft_bench: { labelFa: 'میز کار مرکزی', toolFa: 'ابزار طراحی', accentHex: '#fbbf24' },
      finishing_basin: { labelFa: 'بخش تکمیل کار', toolFa: 'مهر کنترل', accentHex: '#34d399' },
      rest_stool: { labelFa: 'گوشه استراحت', toolFa: 'فنجان چای', accentHex: '#94a3b8' },
    },
    stages: [
      { key: `${rawKey}_s1`, labelFa: `آماده‌سازی مواد اولیه در ${displayFa}`, stationKey: 'raw_storage', durationSec: 3.1 },
      { key: `${rawKey}_s2`, labelFa: `راه‌اندازی ایستگاه اصلی ${displayFa}`, stationKey: 'primary_hearth', durationSec: 3.4 },
      { key: `${rawKey}_s3`, labelFa: `اجرای فرایند تخصصی در ${displayFa}`, stationKey: 'craft_bench', durationSec: 3.6 },
      { key: `${rawKey}_s4`, labelFa: `بازرسی کیفیت و بسته‌بندی ${displayFa}`, stationKey: 'finishing_basin', durationSec: 3.1 },
      { key: `${rawKey}_s5`, labelFa: `ثبت گزارش تولید و استراحت کوتاه`, stationKey: 'rest_stool', durationSec: 2.8 },
    ],
  };
}

function buildPropsForBuilding(
  key: string,
  level: number,
  ctx: BuildingInteriorGameContext,
): {
  props: InteriorPropPlacement[];
  dynamicStockCount: number;
  activeSoldiersInside: number;
  prestigePropCount: number;
} {
  const props: InteriorPropPlacement[] = [];
  const gold = Math.max(0, safeFinite(ctx.gold, 200));
  const energy = Math.max(0, safeFinite(ctx.energy, 120));
  const wisdom = Math.max(0, safeFinite(ctx.wisdom, 60));
  const population = Math.max(0, safeFinite(ctx.population, 40));
  const soldiers = Math.max(0, Math.floor(safeFinite(ctx.soldiers, 4)));

  let dynamicStockCount = 0;
  let activeSoldiersInside = 0;
  let prestigePropCount = level;

  switch (key) {
    case 'warehouse': {
      // Shelves along back wall
      props.push(
        { id: 'wh_shelf_l', kind: 'shelf', x: -3.2, y: 0, z: -2.65, rotY: 0, scale: 1.15, colorHex: '#6b4226' },
        { id: 'wh_shelf_c', kind: 'shelf', x: 0.0, y: 0, z: -2.75, rotY: 0, scale: 1.2, colorHex: '#6b4226' },
        { id: 'wh_shelf_r', kind: 'shelf', x: 3.2, y: 0, z: -2.65, rotY: 0, scale: 1.15, colorHex: '#6b4226' },
        { id: 'wh_bench', kind: 'crate', x: 0.15, y: 0, z: 0.85, rotY: 0, scale: 1.0, colorHex: '#8b5a2b' },
        { id: 'wh_stool', kind: 'stool', x: -2.65, y: 0, z: 1.75, rotY: 0.3, scale: 1.0, colorHex: '#5c3a21' },
      );

      // Resource-reactive gold chests (1..6 based on real gold)
      const goldChestCount = clamp(Math.floor(gold / 180) + (gold > 0 ? 1 : 0), 0, 6);
      for (let i = 0; i < goldChestCount; i += 1) {
        const col = i % 3;
        const row = Math.floor(i / 3);
        props.push({
          id: `wh_gold_${i}`,
          kind: 'gold_chest',
          x: -0.9 + col * 0.9,
          y: 0,
          z: -1.75 + row * 0.68,
          rotY: (i % 2 === 0 ? 0.06 : -0.08),
          scale: 0.92 + Math.min(0.28, (gold / 2500) * 0.28),
          colorHex: '#b45309',
          emissiveHex: '#f59e0b',
        });
      }

      // Resource-reactive grain sacks (1..6 based on real energy + population)
      const grainSackCount = clamp(Math.floor((energy + population) / 140) + (energy > 0 ? 1 : 0), 0, 6);
      for (let i = 0; i < grainSackCount; i += 1) {
        const col = i % 3;
        const row = Math.floor(i / 3);
        props.push({
          id: `wh_grain_${i}`,
          kind: 'grain_sack',
          x: -3.55 + col * 0.56,
          y: 0,
          z: -1.6 + row * 0.55,
          rotY: i * 0.4,
          scale: 0.88 + Math.min(0.25, (energy / 1000) * 0.25),
          colorHex: '#d6b47c',
        });
      }

      // Resource-reactive stone/supply piles (1..5 based on real wisdom + level)
      const stonePileCount = clamp(Math.floor(wisdom / 120) + Math.min(2, level - 1) + (wisdom > 0 ? 1 : 0), 0, 5);
      for (let i = 0; i < stonePileCount; i += 1) {
        const col = i % 3;
        const row = Math.floor(i / 3);
        props.push({
          id: `wh_stone_${i}`,
          kind: 'stone_pile',
          x: 2.15 + col * 0.62,
          y: 0,
          z: -1.55 + row * 0.62,
          rotY: i * 0.65,
          scale: 0.85 + Math.min(0.3, level * 0.06),
          colorHex: '#94a3b8',
        });
      }

      dynamicStockCount = goldChestCount + grainSackCount + stonePileCount;
      break;
    }

    case 'town_hall': {
      props.push(
        { id: 'th_carpet', kind: 'carpet', x: 0, y: 0.02, z: 0.1, rotY: 0, scale: 1.35, colorHex: '#991b1b', emissiveHex: '#2dd4bf' },
        { id: 'th_map', kind: 'map_table', x: 0.15, y: 0, z: 0.85, rotY: 0, scale: 1.18, colorHex: '#0f766e', emissiveHex: '#38bdf8' },
        { id: 'th_shelf', kind: 'bookshelf', x: -3.1, y: 0, z: -2.4, rotY: 0, scale: 1.05, colorHex: '#5c3a21' },
        { id: 'th_stool', kind: 'stool', x: -2.65, y: 0, z: 1.75, rotY: 0.2, scale: 1.0, colorHex: '#92400e' },
      );
      // Level-reactive banners (1..5)
      const bannerPositions: readonly [number, number][] = [
        [-1.8, -2.85],
        [1.8, -2.85],
        [-3.95, -0.5],
        [3.95, -0.5],
        [0, -2.88],
      ];
      for (let i = 0; i < level; i += 1) {
        const [bx, bz] = bannerPositions[i];
        props.push({
          id: `th_banner_${i}`,
          kind: 'banner',
          x: bx,
          y: 0,
          z: bz,
          rotY: Math.abs(bx) > 3.2 ? (bx < 0 ? Math.PI / 2 : -Math.PI / 2) : 0,
          scale: 0.95 + level * 0.06,
          colorHex: i % 2 === 0 ? '#0d9488' : '#b45309',
          emissiveHex: '#fbbf24',
        });
      }
      // Statues unlocked at Lv.2..Lv.5
      const statueCount = Math.max(0, Math.min(4, level - 1));
      const statuePos: readonly [number, number][] = [
        [-1.1, -2.2],
        [1.1, -2.2],
        [2.95, -1.6],
        [2.95, 1.3],
      ];
      for (let i = 0; i < statueCount; i += 1) {
        props.push({
          id: `th_statue_${i}`,
          kind: 'statue',
          x: statuePos[i][0],
          y: 0,
          z: statuePos[i][1],
          rotY: statuePos[i][0] > 0 ? -0.3 : 0.3,
          scale: 0.85 + level * 0.08,
          colorHex: level >= 4 ? '#fbbf24' : '#cbd5e1',
          emissiveHex: level >= 5 ? '#fde047' : undefined,
        });
      }
      prestigePropCount = level + statueCount;
      break;
    }

    case 'barracks': {
      activeSoldiersInside = clamp(soldiers <= 0 ? 1 : Math.ceil(soldiers / 2), 1, 5);
      props.push(
        { id: 'br_rack_l', kind: 'weapon_rack', x: -3.25, y: 0, z: -2.2, rotY: 0.25, scale: 1.15, colorHex: '#64748b' },
        { id: 'br_rack_r', kind: 'weapon_rack', x: 3.15, y: 0, z: -2.15, rotY: -0.25, scale: 1.12, colorHex: '#64748b' },
        { id: 'br_dummy_1', kind: 'training_dummy', x: -0.65, y: 0, z: -1.75, rotY: 0.2, scale: 1.05, colorHex: '#b45309' },
        { id: 'br_dummy_2', kind: 'training_dummy', x: 0.75, y: 0, z: -1.75, rotY: -0.2, scale: 1.05, colorHex: '#b45309' },
        { id: 'br_tactic', kind: 'tactic_table', x: 0.15, y: 0, z: 0.95, rotY: 0, scale: 1.15, colorHex: '#7f1d1d', emissiveHex: '#f59e0b' },
        { id: 'br_banner', kind: 'banner', x: 0, y: 0, z: -2.85, rotY: 0, scale: 1.1, colorHex: '#b91c1c', emissiveHex: '#fbbf24' },
        { id: 'br_stool', kind: 'stool', x: -2.65, y: 0, z: 1.75, rotY: 0.4, scale: 1.0, colorHex: '#5c3a21' },
      );
      break;
    }

    case 'farm': {
      props.push(
        { id: 'fm_barn', kind: 'barn_shed', x: -2.95, y: 0, z: -2.15, rotY: 0.15, scale: 1.1, colorHex: '#92400e' },
        { id: 'fm_well', kind: 'well_wheel', x: 0.0, y: 0, z: -1.95, rotY: 0, scale: 1.12, colorHex: '#78350f', emissiveHex: '#38bdf8' },
        { id: 'fm_wheat_1', kind: 'wheat_sheaf', x: 2.35, y: 0, z: -1.4, rotY: 0.2, scale: 1.05, colorHex: '#eab308' },
        { id: 'fm_wheat_2', kind: 'wheat_sheaf', x: 3.15, y: 0, z: -1.0, rotY: -0.3, scale: 0.98, colorHex: '#ca8a04' },
        { id: 'fm_wheat_3', kind: 'wheat_sheaf', x: 0.25, y: 0, z: 0.9, rotY: 0.5, scale: 1.0, colorHex: '#eab308' },
        { id: 'fm_sack', kind: 'grain_sack', x: -1.95, y: 0, z: -1.35, rotY: 0.2, scale: 1.0, colorHex: '#d6b47c' },
        { id: 'fm_stool', kind: 'stool', x: -2.65, y: 0, z: 1.75, rotY: 0.1, scale: 1.0, colorHex: '#6b4226' },
      );
      dynamicStockCount = 3;
      break;
    }

    case 'house': {
      props.push(
        { id: 'hs_carpet', kind: 'carpet', x: 0.1, y: 0.02, z: 0.2, rotY: 0, scale: 1.25, colorHex: '#9f1239', emissiveHex: '#f59e0b' },
        { id: 'hs_niche', kind: 'hearth_niche', x: 0, y: 0, z: -2.65, rotY: 0, scale: 1.18, colorHex: '#b45309', emissiveHex: '#fb923c' },
        { id: 'hs_table', kind: 'dining_table', x: 0.2, y: 0, z: 0.85, rotY: 0, scale: 1.1, colorHex: '#6b4226' },
        { id: 'hs_lantern_l', kind: 'lantern', x: -2.85, y: 0, z: -1.75, rotY: 0, scale: 1.05, colorHex: '#78350f', emissiveHex: '#fde047' },
        { id: 'hs_lantern_r', kind: 'lantern', x: 2.85, y: 0, z: -1.55, rotY: 0, scale: 1.05, colorHex: '#78350f', emissiveHex: '#fde047' },
        { id: 'hs_shelf', kind: 'shelf', x: -3.15, y: 0, z: -2.55, rotY: 0, scale: 0.95, colorHex: '#78350f' },
        { id: 'hs_stool', kind: 'stool', x: -2.65, y: 0, z: 1.75, rotY: 0.4, scale: 1.0, colorHex: '#8b4513' },
      );
      break;
    }

    case 'temple': {
      props.push(
        { id: 'tp_carpet', kind: 'carpet', x: 0, y: 0.02, z: 0.2, rotY: 0, scale: 1.22, colorHex: '#0f766e', emissiveHex: '#fbbf24' },
        { id: 'tp_altar', kind: 'altar', x: 0, y: 0, z: -2.0, rotY: 0, scale: 1.22, colorHex: '#0d9488', emissiveHex: '#fbbf24' },
        { id: 'tp_torch_l', kind: 'torch', x: -1.85, y: 0, z: -2.1, rotY: 0, scale: 1.08, colorHex: '#b45309', emissiveHex: '#fb923c' },
        { id: 'tp_torch_r', kind: 'torch', x: 1.85, y: 0, z: -2.1, rotY: 0, scale: 1.08, colorHex: '#b45309', emissiveHex: '#fb923c' },
        { id: 'tp_scroll_l', kind: 'scroll_stand', x: -3.0, y: 0, z: -1.5, rotY: 0.4, scale: 1.05, colorHex: '#cbd5e1', emissiveHex: '#2dd4bf' },
        { id: 'tp_scroll_r', kind: 'scroll_stand', x: 2.95, y: 0, z: -1.15, rotY: -0.45, scale: 1.05, colorHex: '#cbd5e1', emissiveHex: '#fbbf24' },
        { id: 'tp_stool', kind: 'stool', x: -2.65, y: 0, z: 1.75, rotY: 0.2, scale: 1.0, colorHex: '#155e75' },
      );
      break;
    }

    case 'lab': {
      props.push(
        { id: 'lb_table_c', kind: 'alchemy_table', x: 0.15, y: 0, z: 0.85, rotY: 0, scale: 1.15, colorHex: '#334155', emissiveHex: '#22d3ee' },
        { id: 'lb_astro', kind: 'astrolabe', x: 0.0, y: 0, z: -2.05, rotY: 0, scale: 1.12, colorHex: '#eab308', emissiveHex: '#38bdf8' },
        { id: 'lb_flask_1', kind: 'glowing_flask', x: -2.75, y: 0, z: -1.65, rotY: 0.2, scale: 1.08, colorHex: '#0284c7', emissiveHex: '#22d3ee' },
        { id: 'lb_flask_2', kind: 'glowing_flask', x: 2.75, y: 0, z: -1.25, rotY: -0.3, scale: 1.05, colorHex: '#10b981', emissiveHex: '#34d399' },
        { id: 'lb_shelf', kind: 'bookshelf', x: -3.2, y: 0, z: -2.55, rotY: 0, scale: 1.05, colorHex: '#1e293b' },
        { id: 'lb_stool', kind: 'stool', x: -2.65, y: 0, z: 1.75, rotY: 0.2, scale: 1.0, colorHex: '#475569' },
      );
      break;
    }

    case 'bakery': {
      props.push(
        { id: 'bk_oven', kind: 'oven', x: 0.0, y: 0, z: -2.15, rotY: 0, scale: 1.25, colorHex: '#9a3412', emissiveHex: '#f97316' },
        { id: 'bk_dough', kind: 'dough_table', x: 0.15, y: 0, z: 0.85, rotY: 0, scale: 1.15, colorHex: '#92400e' },
        { id: 'bk_sack_1', kind: 'grain_sack', x: -3.05, y: 0, z: -1.65, rotY: 0.25, scale: 1.08, colorHex: '#e6c999' },
        { id: 'bk_sack_2', kind: 'grain_sack', x: -2.35, y: 0, z: -1.85, rotY: -0.2, scale: 0.96, colorHex: '#d6b47c' },
        { id: 'bk_shelf', kind: 'shelf', x: 3.0, y: 0, z: -1.65, rotY: -0.45, scale: 1.08, colorHex: '#78350f' },
        { id: 'bk_stool', kind: 'stool', x: -2.65, y: 0, z: 1.75, rotY: 0.3, scale: 1.0, colorHex: '#5c3a21' },
      );
      dynamicStockCount = 2;
      break;
    }

    case 'blacksmith': {
      props.push(
        { id: 'bs_forge', kind: 'forge', x: 0.0, y: 0, z: -2.15, rotY: 0, scale: 1.24, colorHex: '#44403c', emissiveHex: '#ff6b1a' },
        { id: 'bs_anvil', kind: 'anvil', x: 0.15, y: 0, z: 0.78, rotY: 0.15, scale: 1.2, colorHex: '#475569' },
        { id: 'bs_rack', kind: 'weapon_rack', x: 3.05, y: 0, z: -1.6, rotY: -0.4, scale: 1.12, colorHex: '#64748b' },
        { id: 'bs_ore', kind: 'stone_pile', x: -2.95, y: 0, z: -1.65, rotY: 0.3, scale: 1.1, colorHex: '#64748b' },
        { id: 'bs_torch', kind: 'brazier', x: -1.75, y: 0, z: -2.0, rotY: 0, scale: 0.98, colorHex: '#57534e', emissiveHex: '#fb923c' },
        { id: 'bs_stool', kind: 'stool', x: -2.65, y: 0, z: 1.75, rotY: 0.25, scale: 1.0, colorHex: '#57534e' },
      );
      break;
    }

    case 'mine_shaft': {
      props.push(
        { id: 'mn_wall_l', kind: 'mine_wall', x: -3.5, y: 0, z: -1.9, rotY: 0.35, scale: 1.35, colorHex: '#334155' },
        { id: 'mn_wall_r', kind: 'mine_wall', x: 3.4, y: 0, z: -1.8, rotY: -0.35, scale: 1.32, colorHex: '#334155' },
        { id: 'mn_rail', kind: 'mine_rail', x: 0.2, y: 0.02, z: -0.35, rotY: 0.12, scale: 1.25, colorHex: '#94a3b8' },
        { id: 'mn_cart', kind: 'ore_cart', x: 2.35, y: 0, z: -0.85, rotY: -0.4, scale: 1.12, colorHex: '#475569', emissiveHex: '#fbbf24' },
        { id: 'mn_crys_1', kind: 'crystal_vein', x: -2.75, y: 0, z: -1.65, rotY: 0.4, scale: 1.2, colorHex: '#0ea5e9', emissiveHex: '#38bdf8' },
        { id: 'mn_crys_2', kind: 'crystal_vein', x: 0.0, y: 0, z: -2.55, rotY: -0.2, scale: 1.12, colorHex: '#2dd4bf', emissiveHex: '#38bdf8' },
        { id: 'mn_lantern', kind: 'lantern', x: -2.55, y: 0, z: 1.65, rotY: 0, scale: 1.0, colorHex: '#78350f', emissiveHex: '#fde047' },
      );
      break;
    }

    case 'market': {
      props.push(
        { id: 'mk_stall_l', kind: 'market_stall', x: -2.6, y: 0, z: -1.85, rotY: 0.25, scale: 1.12, colorHex: '#be123c' },
        { id: 'mk_stall_r', kind: 'market_stall', x: 2.6, y: 0, z: -1.65, rotY: -0.3, scale: 1.12, colorHex: '#047857' },
        { id: 'mk_scale', kind: 'brass_scale', x: 0.15, y: 0, z: 0.85, rotY: 0, scale: 1.15, colorHex: '#eab308', emissiveHex: '#fbbf24' },
        { id: 'mk_chest_1', kind: 'gold_chest', x: -0.35, y: 0, z: -2.15, rotY: 0.1, scale: 1.0, colorHex: '#92400e', emissiveHex: '#f59e0b' },
        { id: 'mk_chest_2', kind: 'crate', x: 0.55, y: 0, z: -2.15, rotY: -0.15, scale: 0.98, colorHex: '#b45309' },
        { id: 'mk_carpet', kind: 'carpet', x: 0, y: 0.02, z: 0.15, rotY: 0, scale: 1.15, colorHex: '#991b1b', emissiveHex: '#fbbf24' },
        { id: 'mk_stool', kind: 'stool', x: -2.65, y: 0, z: 1.75, rotY: 0.3, scale: 1.0, colorHex: '#6b4226' },
      );
      break;
    }

    case 'fishing_dock': {
      props.push(
        { id: 'fd_water', kind: 'water_pool', x: 0, y: -0.05, z: 0.1, rotY: 0, scale: 1.4, colorHex: '#0284c7', emissiveHex: '#0e7490' },
        { id: 'fd_dock', kind: 'wooden_dock', x: -0.5, y: 0.06, z: -0.35, rotY: 0, scale: 1.28, colorHex: '#78350f' },
        { id: 'fd_boat', kind: 'boat', x: 2.3, y: 0.06, z: 0.65, rotY: -0.45, scale: 1.18, colorHex: '#92400e' },
        { id: 'fd_crate', kind: 'crate', x: -2.85, y: 0.08, z: -1.65, rotY: 0.25, scale: 1.0, colorHex: '#b45309' },
        { id: 'fd_lantern', kind: 'lantern', x: -2.45, y: 0.08, z: 1.6, rotY: 0, scale: 1.08, colorHex: '#334155', emissiveHex: '#fde047' },
      );
      break;
    }

    case 'school': {
      props.push(
        { id: 'sc_board', kind: 'chalkboard', x: 0.0, y: 0, z: -2.55, rotY: 0, scale: 1.25, colorHex: '#14532d' },
        { id: 'sc_desk_1', kind: 'desk_bench', x: -1.1, y: 0, z: 0.5, rotY: 0, scale: 1.02, colorHex: '#854d0e' },
        { id: 'sc_desk_2', kind: 'desk_bench', x: 1.1, y: 0, z: 0.5, rotY: 0, scale: 1.02, colorHex: '#854d0e' },
        { id: 'sc_desk_3', kind: 'desk_bench', x: 0.0, y: 0, z: 1.8, rotY: 0, scale: 1.02, colorHex: '#854d0e' },
        { id: 'sc_shelf', kind: 'bookshelf', x: -3.15, y: 0, z: -2.25, rotY: 0.2, scale: 1.1, colorHex: '#5c3a21' },
        { id: 'sc_shelf_r', kind: 'bookshelf', x: 3.1, y: 0, z: -2.05, rotY: -0.2, scale: 1.05, colorHex: '#5c3a21' },
      );
      break;
    }

    case 'craftsman_workshop': {
      props.push(
        { id: 'cw_bench', kind: 'carpenter_bench', x: 0.15, y: 0, z: 0.85, rotY: 0, scale: 1.18, colorHex: '#92400e' },
        { id: 'cw_lathe', kind: 'lathe', x: 0.0, y: 0, z: -2.05, rotY: 0, scale: 1.15, colorHex: '#475569' },
        { id: 'cw_crate', kind: 'crate', x: -2.95, y: 0, z: -1.7, rotY: 0.25, scale: 1.05, colorHex: '#b45309' },
        { id: 'cw_shelf', kind: 'shelf', x: 3.0, y: 0, z: -1.55, rotY: -0.35, scale: 1.08, colorHex: '#6b4226' },
        { id: 'cw_stool', kind: 'stool', x: -2.65, y: 0, z: 1.75, rotY: 0.2, scale: 1.0, colorHex: '#5c3a21' },
      );
      break;
    }

    case 'university': {
      props.push(
        { id: 'uv_astro', kind: 'astrolabe', x: 0.0, y: 0, z: -1.85, rotY: 0, scale: 1.38, colorHex: '#fbbf24', emissiveHex: '#818cf8' },
        { id: 'uv_lib_l', kind: 'bookshelf', x: -3.25, y: 0, z: -2.25, rotY: 0.25, scale: 1.22, colorHex: '#4c1d95' },
        { id: 'uv_lib_r', kind: 'bookshelf', x: 3.2, y: 0, z: -2.05, rotY: -0.25, scale: 1.22, colorHex: '#4c1d95' },
        { id: 'uv_table', kind: 'map_table', x: 0.15, y: 0, z: 0.95, rotY: 0, scale: 1.08, colorHex: '#312e81', emissiveHex: '#38bdf8' },
        { id: 'uv_stool', kind: 'stool', x: -2.65, y: 0, z: 1.75, rotY: 0.2, scale: 1.0, colorHex: '#3730a3' },
      );
      break;
    }

    case 'hunter_guild': {
      props.push(
        { id: 'hg_map', kind: 'map_table', x: 0.15, y: 0, z: 0.85, rotY: 0, scale: 1.15, colorHex: '#78350f', emissiveHex: '#fb7185' },
        { id: 'hg_bow', kind: 'bow_rack', x: -3.05, y: 0, z: -1.85, rotY: 0.35, scale: 1.16, colorHex: '#78350f' },
        { id: 'hg_fire', kind: 'brazier', x: 0.0, y: 0, z: -2.05, rotY: 0, scale: 1.18, colorHex: '#44403c', emissiveHex: '#f97316' },
        { id: 'hg_banner', kind: 'banner', x: 2.85, y: 0, z: -1.9, rotY: -0.35, scale: 1.08, colorHex: '#9f1239', emissiveHex: '#fbbf24' },
        { id: 'hg_stool', kind: 'stool', x: -2.65, y: 0, z: 1.75, rotY: 0.3, scale: 1.0, colorHex: '#5c3a21' },
      );
      break;
    }

    case 'healing_house': {
      props.push(
        { id: 'hh_shelf', kind: 'herb_shelf', x: -3.15, y: 0, z: -2.05, rotY: 0.25, scale: 1.16, colorHex: '#0f766e', emissiveHex: '#34d399' },
        { id: 'hh_mortar', kind: 'mortar', x: 0.15, y: 0, z: 0.85, rotY: 0, scale: 1.18, colorHex: '#cbd5e1', emissiveHex: '#2dd4bf' },
        { id: 'hh_bed', kind: 'healing_bed', x: 2.75, y: 0, z: -1.25, rotY: -0.3, scale: 1.12, colorHex: '#e2e8f0' },
        { id: 'hh_flask', kind: 'glowing_flask', x: 0.0, y: 0, z: -2.05, rotY: 0, scale: 1.12, colorHex: '#0d9488', emissiveHex: '#5eead4' },
        { id: 'hh_stool', kind: 'stool', x: -2.65, y: 0, z: 1.75, rotY: 0.2, scale: 1.0, colorHex: '#115e59' },
      );
      break;
    }

    case 'arts_pavilion': {
      props.push(
        { id: 'ap_carpet', kind: 'carpet', x: 0.1, y: 0.02, z: 0.2, rotY: 0, scale: 1.25, colorHex: '#86198f', emissiveHex: '#fbbf24' },
        { id: 'ap_easel', kind: 'easel', x: 0.0, y: 0, z: -2.05, rotY: 0, scale: 1.2, colorHex: '#92400e', emissiveHex: '#e879f9' },
        { id: 'ap_inst_1', kind: 'instrument', x: 2.85, y: 0, z: -1.3, rotY: -0.35, scale: 1.15, colorHex: '#b45309' },
        { id: 'ap_inst_2', kind: 'instrument', x: -2.65, y: 0, z: 1.65, rotY: 0.45, scale: 1.0, colorHex: '#ca8a04' },
        { id: 'ap_shelf', kind: 'shelf', x: -3.05, y: 0, z: -2.1, rotY: 0.2, scale: 1.05, colorHex: '#581c87' },
      );
      break;
    }

    default: {
      props.push(
        { id: 'fb_shelf', kind: 'shelf', x: -2.95, y: 0, z: -2.1, rotY: 0.2, scale: 1.08, colorHex: '#475569' },
        { id: 'fb_table', kind: 'map_table', x: 0.15, y: 0, z: 0.85, rotY: 0, scale: 1.08, colorHex: '#334155', emissiveHex: '#38bdf8' },
        { id: 'fb_crate', kind: 'crate', x: 2.8, y: 0, z: -1.4, rotY: -0.25, scale: 1.02, colorHex: '#64748b' },
        { id: 'fb_lantern', kind: 'lantern', x: 0.0, y: 0, z: -2.1, rotY: 0, scale: 1.05, colorHex: '#334155', emissiveHex: '#fbbf24' },
        { id: 'fb_stool', kind: 'stool', x: -2.65, y: 0, z: 1.75, rotY: 0.2, scale: 1.0, colorHex: '#475569' },
      );
      break;
    }
  }

  return { props, dynamicStockCount, activeSoldiersInside, prestigePropCount };
}

function composeOfflineAiReport(
  canonicalKey: string,
  titleFa: string,
  level: number,
  dynamicStockCount: number,
  activeSoldiersInside: number,
  ctx: BuildingInteriorGameContext,
): { reportFa: string; moodBadgeFa: string; efficiencyPct: number } {
  const gold = Math.max(0, Math.round(safeFinite(ctx.gold, 200)));
  const energy = Math.max(0, Math.round(safeFinite(ctx.energy, 120)));
  const wisdom = Math.max(0, Math.round(safeFinite(ctx.wisdom, 60)));
  const morale = clamp(Math.round(safeFinite(ctx.moralePct, 78)), 0, 100);
  const crisisActive = Boolean(ctx.crisisActive);
  const levelBonus = (level - 1) * 8;
  const moraleDelta = Math.round((morale - 60) * 0.4);
  const crisisPenalty = crisisActive ? 18 : 0;
  const efficiencyPct = clamp(72 + levelBonus + moraleDelta - crisisPenalty, 35, 100);

  if (crisisActive) {
    const crisisName =
      typeof ctx.crisisTitleFa === 'string' && ctx.crisisTitleFa.trim().length > 0
        ? ctx.crisisTitleFa.trim()
        : 'بحران فعال شهر';
    return {
      reportFa: `هشدار هوش آفلاین: به‌دلیل «${crisisName}»، ${titleFa} با بازدهی ${toFaInt(efficiencyPct)}٪ در حالت اولویت اضطراری کار می‌کند.`,
      moodBadgeFa: 'اولویت اضطراری',
      efficiencyPct,
    };
  }

  if (canonicalKey === 'warehouse') {
    const fillWord =
      dynamicStockCount >= 12 ? 'سرشار و آماده توسعه' : dynamicStockCount >= 6 ? 'متعادل' : 'رو به کاهش';
    return {
      reportFa: `گزارش هوش آفلاین انبار: موجودی ${fillWord} است (${toFaInt(gold)} طلا، ${toFaInt(energy)} انرژی، ${toFaInt(wisdom)} دانش).`,
      moodBadgeFa: fillWord,
      efficiencyPct,
    };
  }

  if (canonicalKey === 'barracks') {
    return {
      reportFa: `گزارش هوش آفلاین پادگان: ${toFaInt(activeSoldiersInside)} سرباز درون میدان تمرین آماده‌باش‌اند و بازدهی آموزش ${toFaInt(efficiencyPct)}٪ است.`,
      moodBadgeFa: 'آماده‌باش سپاه',
      efficiencyPct,
    };
  }

  if (morale < 45) {
    return {
      reportFa: `تحلیل هوش آفلاین: روحیه شهر پایین (${toFaInt(morale)}٪) است؛ رسیدگی به رفاه، بازدهی ${titleFa} را به بیش از ۸۵٪ می‌رساند.`,
      moodBadgeFa: 'نیازمند توجه',
      efficiencyPct,
    };
  }

  if (level >= 4) {
    return {
      reportFa: `تحلیل هوش آفلاین: ${titleFa} در سطح ${toFaInt(level)} با هماهنگی کامل استادکاران و بازدهی ${toFaInt(efficiencyPct)}٪ در اوج شکوفایی است.`,
      moodBadgeFa: 'اوج شکوفایی',
      efficiencyPct,
    };
  }

  return {
    reportFa: `تحلیل هوش آفلاین: روند کار در ${titleFa} (سطح ${toFaInt(level)}) پایدار است؛ با روحیه ${toFaInt(morale)}٪، بازدهی تولید ${toFaInt(efficiencyPct)}٪ برآورد می‌شود.`,
    moodBadgeFa: 'کارکرد پایدار',
    efficiencyPct,
  };
}

/**
 * Main offline AI entry point: builds a complete deterministic 3D interior profile
 * for ANY building (7 base + 11 workshops + future fallback).
 */
export function buildBuildingInteriorProfile(
  buildingKind: string | null | undefined,
  levelInput: number = 1,
  ctx: BuildingInteriorGameContext = {},
): BuildingInteriorProfile {
  const requestedKey = typeof buildingKind === 'string' && buildingKind.trim().length > 0
    ? buildingKind.trim().toLowerCase()
    : 'unknown_hall';
  const canonicalKey = resolveCanonicalInteriorKey(requestedKey);
  const level = sanitizeInteriorLevel(levelInput ?? ctx.workshopLevel ?? 1);
  const blueprint = BLUEPRINTS[canonicalKey] ?? buildFallbackBlueprint(canonicalKey);

  const stations: InteriorStation3D[] = (
    ['raw_storage', 'primary_hearth', 'craft_bench', 'finishing_basin', 'rest_stool'] as const
  ).map((stationKey) => {
    const coord = STATION_COORDS[stationKey];
    const info = blueprint.stationLabels[stationKey];
    return Object.freeze({
      stationKey,
      labelFa: info.labelFa,
      toolFa: info.toolFa,
      x: coord.x,
      z: coord.z,
      facingYaw: coord.yaw,
      accentHex: info.accentHex,
    });
  });

  const stages: BuildingInteriorStageSpec[] = blueprint.stages.map((s, idx) =>
    Object.freeze({
      index: idx,
      key: s.key,
      labelFa: s.labelFa,
      stationKey: s.stationKey,
      durationSec: Math.max(1.8, s.durationSec * (1 - (level - 1) * 0.06)),
    }),
  );

  const built = buildPropsForBuilding(canonicalKey, level, ctx);
  const report = composeOfflineAiReport(
    canonicalKey,
    blueprint.titleFa,
    level,
    built.dynamicStockCount,
    built.activeSoldiersInside,
    ctx,
  );

  return {
    canonicalKey,
    requestedKey,
    category: blueprint.category,
    titleFa: blueprint.titleFa,
    subtitleFa: blueprint.subtitleFa,
    workerRoleFa: blueprint.workerRoleFa,
    productLabelFa: blueprint.productLabelFa,
    level,
    hasWaterSurface: Boolean(blueprint.hasWaterSurface),
    isCaveInterior: Boolean(blueprint.isCaveInterior),
    roomWidth: 9.2,
    roomDepth: 6.8,
    wallHeight: 3.8,
    palette: blueprint.palette,
    stations,
    stages,
    props: built.props,
    dynamicStockCount: built.dynamicStockCount,
    activeSoldiersInside: built.activeSoldiersInside,
    prestigePropCount: built.prestigePropCount,
    aiReportFa: report.reportFa,
    aiMoodBadgeFa: report.moodBadgeFa,
    aiEfficiencyPct: report.efficiencyPct,
  };
}

/** Creates initial live simulation state for a building interior (starts already moving!). */
export function createInteriorLiveSimState(
  profile: BuildingInteriorProfile,
  initialMoralePct: number = 82,
): InteriorLiveSimState {
  const firstStage = profile.stages[0];
  const firstStation =
    profile.stations.find((s) => s.stationKey === firstStage.stationKey) ?? profile.stations[0];
  const morale = clamp(safeFinite(initialMoralePct, 82) / 100, 0.25, 1);
  return {
    stageIndex: 0,
    stageProgress: 0.14, // Never starts visually frozen at 0%
    overallProgress: 0.14 / Math.max(1, profile.stages.length),
    workerX: firstStation.x,
    workerZ: firstStation.z + 0.35,
    workerYaw: firstStation.facingYaw,
    isMoving: false,
    isResting: firstStage.stationKey === 'rest_stool',
    fatigue: 0.12,
    morale,
    completedItemsCount: 0,
    currentStation: firstStage.stationKey,
    activeStageLabelFa: firstStage.labelFa,
    activeToolFa: firstStation.toolFa,
    elapsedSec: 0,
  };
}

/**
 * Pure, zero-allocation in-place stepper advancing the master worker between
 * the 5 bespoke stations and driving live stage/overall progress.
 */
export function stepBuildingInteriorProgressInPlace(
  state: InteriorLiveSimState,
  profile: BuildingInteriorProfile,
  dtSec: number,
): InteriorLiveSimState {
  const dt = clamp(safeFinite(dtSec, 0), 0, 0.25);
  if (dt <= 0 || profile.stages.length === 0) return state;

  state.elapsedSec += dt;
  const stageIdx = clamp(Math.floor(safeFinite(state.stageIndex, 0)), 0, profile.stages.length - 1);
  const stage = profile.stages[stageIdx];
  const targetStation =
    profile.stations.find((s) => s.stationKey === stage.stationKey) ?? profile.stations[0];

  const tx = targetStation.x;
  const tz = targetStation.z + 0.48;
  const dx = tx - state.workerX;
  const dz = tz - state.workerZ;
  const dist = Math.hypot(dx, dz);

  if (dist > 0.18) {
    const moveSpeed = 2.1 + (profile.level - 1) * 0.12;
    const step = Math.min(dist, moveSpeed * dt);
    const vx = (dx / dist) * (step / dt);
    const vz = (dz / dist) * (step / dt);
    state.workerX += (dx / dist) * step;
    state.workerZ += (dz / dist) * step;
    state.isMoving = true;
    const speed = Math.hypot(vx, vz);
    if (shouldUpdateAgentFacingYaw(speed)) {
      const targetYaw = Math.atan2(dx, dz);
      state.workerYaw = lerpAgentAngle(state.workerYaw, targetYaw, Math.min(1, dt * 8));
    }
  } else {
    state.isMoving = false;
    state.currentStation = targetStation.stationKey;
    // Gently face station while working (no spinning)
    state.workerYaw = lerpAgentAngle(state.workerYaw, targetStation.facingYaw, Math.min(1, dt * 4));

    const speedFactor = 0.72 + state.morale * 0.45;
    state.stageProgress = clamp(
      state.stageProgress + (dt * speedFactor) / Math.max(1.2, stage.durationSec),
      0,
      1,
    );

    if (stage.stationKey === 'rest_stool') {
      state.isResting = true;
      state.fatigue = clamp(state.fatigue - dt * 0.18, 0.04, 1);
      state.morale = clamp(state.morale + dt * 0.04, 0.25, 1);
    } else {
      state.isResting = false;
      state.fatigue = clamp(state.fatigue + dt * 0.035, 0.04, 0.96);
    }

    if (state.stageProgress >= 1) {
      const nextIdx = (stageIdx + 1) % profile.stages.length;
      if (nextIdx === 0) {
        state.completedItemsCount += 1;
      }
      state.stageIndex = nextIdx;
      state.stageProgress = 0.04;
      const nextStage = profile.stages[nextIdx];
      const nextStation =
        profile.stations.find((s) => s.stationKey === nextStage.stationKey) ?? profile.stations[0];
      state.activeStageLabelFa = nextStage.labelFa;
      state.activeToolFa = nextStation.toolFa;
      state.isResting = nextStage.stationKey === 'rest_stool';
    }
  }

  state.overallProgress = clamp(
    (state.stageIndex + state.stageProgress) / Math.max(1, profile.stages.length),
    0,
    1,
  );
  state.activeStageLabelFa = profile.stages[state.stageIndex]?.labelFa ?? state.activeStageLabelFa;
  return state;
}

// ---------------------------------------------------------------------------
// Soldier Patrol Separation, Yaw Stability & Visible Citizen Helpers
// ---------------------------------------------------------------------------

/** Minimum speed required before updating an agent's facing yaw (prevents spinning in place). */
export const AGENT_YAW_UPDATE_MIN_SPEED = 0.05;

/** Shortest-arc angular interpolation guarding against NaN/Infinity. */
export function lerpAgentAngle(currentYaw: number, targetYaw: number, alpha: number): number {
  const cur = safeFinite(currentYaw, 0);
  const tgt = safeFinite(targetYaw, cur);
  const t = clamp(safeFinite(alpha, 0), 0, 1);
  let diff = ((tgt - cur + Math.PI) % TWO_PI + TWO_PI) % TWO_PI - Math.PI;
  if (diff < -Math.PI) diff += TWO_PI;
  return cur + diff * t;
}

/** Returns true ONLY when real movement speed exceeds threshold (never from idle micro-jitter). */
export function shouldUpdateAgentFacingYaw(
  speed: number,
  threshold: number = AGENT_YAW_UPDATE_MIN_SPEED,
): boolean {
  if (!Number.isFinite(speed) || !Number.isFinite(threshold)) return false;
  return speed > Math.max(0.001, threshold);
}

/**
 * Assigns distinct, well-separated patrol anchors across the city (plaza ring,
 * barracks flank, cardinal roads, and outer gate) so soldiers NEVER stack at one coordinate.
 */
export function resolveDistinctSoldierPatrolAnchor(
  soldierIndex: number,
  totalSoldiers: number,
  barracksPos: readonly [number, number] | null,
  minRadius: number,
  maxRadius: number,
): { x: number; z: number; angle: number } {
  const safeTotal = Math.max(1, Math.floor(safeFinite(totalSoldiers, 1)));
  const safeIdx = ((Math.floor(safeFinite(soldierIndex, 0)) % safeTotal) + safeTotal) % safeTotal;
  const minR = Math.max(1.5, safeFinite(minRadius, 3.15));
  const maxR = Math.max(minR + 0.5, safeFinite(maxRadius, 8.2));

  // Distribute soldiers around the full 360° circle across distinct patrol lanes
  const angle = (safeIdx / safeTotal) * TWO_PI + (safeIdx % 2 === 0 ? 0.18 : -0.14);
  const laneFrac = safeIdx % 3 === 0 ? 0.25 : safeIdx % 3 === 1 ? 0.6 : 0.86;
  let r = minR + (maxR - minR) * laneFrac;

  let x = Math.cos(angle) * r;
  let z = Math.sin(angle) * r;

  // For the first soldier(s), gently flank the barracks without overlapping its wall or each other
  if (barracksPos && Number.isFinite(barracksPos[0]) && Number.isFinite(barracksPos[1])) {
    const distToBarracks = Math.hypot(x - barracksPos[0], z - barracksPos[1]);
    if (distToBarracks < 1.9) {
      const pushAngle = Math.atan2(z - barracksPos[1], x - barracksPos[0]) || angle;
      x = barracksPos[0] + Math.cos(pushAngle) * 2.15;
      z = barracksPos[1] + Math.sin(pushAngle) * 2.15;
      const clampedR = Math.hypot(x, z);
      if (clampedR < minR) {
        const s = minR / Math.max(0.001, clampedR);
        x *= s;
        z *= s;
      } else if (clampedR > maxR) {
        const s = maxR / clampedR;
        x *= s;
        z *= s;
      }
    }
  }

  return { x, z, angle };
}

/**
 * Computes visible village citizen count so towns ALWAYS look alive from Lv.1+
 * (4–6 visible citizens at Lv.1 / low population, scaling smoothly to mobile cap).
 */
export function computeVisibleCitizenCount(
  population: number,
  maxCap: number,
  townHallLevel: number = 1,
): number {
  const safeCap = Math.max(0, Math.floor(safeFinite(maxCap, 12)));
  if (safeCap === 0) return 0;
  const safePop = Math.max(0, safeFinite(population, 0));
  const safeLv = sanitizeInteriorLevel(townHallLevel);

  // Even a brand-new Lv.1 settlement starts alive with 4 visible villagers (up to 6 at higher pop)
  const lvMin = safeLv <= 1 ? 4 : Math.min(8, 4 + (safeLv - 1));
  const popBased = safePop > 0 ? Math.floor(safePop / 60) + 4 : lvMin;
  return clamp(Math.max(lvMin, popBased), Math.min(lvMin, safeCap), safeCap);
}
