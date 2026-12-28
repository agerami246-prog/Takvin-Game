/**
 * رجیستری واحد مکان‌های زنده سه‌بعدی سیاره (فاز ۱ از نقشه‌راه ۶ — فاز ۲۰۱ کل)
 *
 * تمام سیستم‌های گیم‌پلی که پیش‌تر در منوی سه‌خطی پراکنده بودند، به مکان‌های فیزیکی
 * قابل مشاهده و قابل کلیک روی سطح یا در آسمان سیاره نگاشت می‌شوند.
 * ذخیره‌سازی وضعیت بازدید با schemaVersion: 2 و ایزوله‌سازی saveId انجام می‌شود.
 */

export type DiegeticLandmarkId =
  | 'sky_island_anchor'
  | 'tactical_siege_camp'
  | 'terraforming_monolith'
  | 'bazaar_pavilion'
  | 'orbital_shipyard_ring'
  | 'dao_astrolabe_hub'
  | 'council_guild_precinct'
  | 'ancestral_cemetery_shrine';

export type DiegeticLandmarkZone = 'surface' | 'sky' | 'orbit';

export type DiegeticLandmarkActionId =
  | 'open_sky_island'
  | 'open_tactical_siege'
  | 'open_terraforming'
  | 'open_shop'
  | 'open_orbital_fleet'
  | 'open_dao_research'
  | 'open_council_diplomacy'
  | 'open_cemetery_reincarnation';

export interface DiegeticLandmarkSpec {
  readonly id: DiegeticLandmarkId;
  readonly batchPhase: 1 | 2;
  readonly zone: DiegeticLandmarkZone;
  readonly titleFa: string;
  readonly titleEn: string;
  /** حداکثر ۲ خط کوتاه برای تولتیپ موبایل طبق قانون استودیو نویسندگان */
  readonly subtitleFa: string;
  readonly subtitleEn: string;
  readonly primaryCtaFa: string;
  readonly primaryCtaEn: string;
  readonly actionId: DiegeticLandmarkActionId;
  readonly icon: string;
  readonly accentHex: string;
  /** آفست نسبی به مرکز روستای بازیکن روی سیاره */
  readonly offsetX: number;
  readonly offsetY: number;
  readonly offsetZ: number;
  /** آفست دوربین هنگام پرواز سینمایی به این مکان */
  readonly cameraOffsetX: number;
  readonly cameraOffsetY: number;
  readonly cameraOffsetZ: number;
  readonly minUnlockLevel: number;
  readonly drawCallBudget: number;
}

export const DIEGETIC_WORLD_STORAGE_PREFIX = 'takvin_diegetic_world_v1_' as const;
export const DIEGETIC_WORLD_SCHEMA_VERSION = 2 as const;

export const DIEGETIC_LANDMARK_REGISTRY: readonly DiegeticLandmarkSpec[] = [
  {
    id: 'sky_island_anchor',
    batchPhase: 1,
    zone: 'sky',
    titleFa: 'لنگرگاه اتر جزیره شناور',
    titleEn: 'Sky Island Aether Anchor',
    subtitleFa: 'سکوی صعود و سیتادل معلق بر فراز ابرهای سیاره',
    subtitleEn: 'Floating citadel & aether ascent plinth above the clouds',
    primaryCtaFa: 'ورود به جزیره شناور',
    primaryCtaEn: 'Enter Sky Island',
    actionId: 'open_sky_island',
    icon: '☁️',
    accentHex: '#22d3ee',
    offsetX: 110,
    offsetY: 22,
    offsetZ: -95,
    cameraOffsetX: 48,
    cameraOffsetY: 42,
    cameraOffsetZ: 58,
    minUnlockLevel: 1,
    drawCallBudget: 3,
  },
  {
    id: 'tactical_siege_camp',
    batchPhase: 1,
    zone: 'surface',
    titleFa: 'لشکرگاه محاصره و دژ مرزی',
    titleEn: 'Tactical Siege War Camp',
    subtitleFa: 'خیمه فرماندهی، منجنیق و سپاه ۵۰۰ یگانی آماده نبرد',
    subtitleEn: 'Command camp, siege engines & 500-unit frontier army',
    primaryCtaFa: 'آرایش سپاه و محاصره',
    primaryCtaEn: 'Command 500-Unit Siege',
    actionId: 'open_tactical_siege',
    icon: '⚔️',
    accentHex: '#f59e0b',
    offsetX: -145,
    offsetY: 0,
    offsetZ: -125,
    cameraOffsetX: -42,
    cameraOffsetY: 36,
    cameraOffsetZ: 64,
    minUnlockLevel: 1,
    drawCallBudget: 4,
  },
  {
    id: 'terraforming_monolith',
    batchPhase: 2,
    zone: 'surface',
    titleFa: 'محراب شکل‌دهی اقلیم',
    titleEn: 'Terraforming Monolith',
    subtitleFa: 'سنگ‌افراشت زنده برای تغییر کوه، اقیانوس و آب‌وهوا',
    subtitleEn: 'Living monolith for sculpting mountains, oceans & climate',
    primaryCtaFa: 'شکل‌دهی زنده زمین',
    primaryCtaEn: 'Sculpt Terrain',
    actionId: 'open_terraforming',
    icon: '🏔️',
    accentHex: '#2dd4bf',
    offsetX: 155,
    offsetY: 0,
    offsetZ: 95,
    cameraOffsetX: 40,
    cameraOffsetY: 34,
    cameraOffsetZ: 52,
    minUnlockLevel: 1,
    drawCallBudget: 2,
  },
  {
    id: 'bazaar_pavilion',
    batchPhase: 2,
    zone: 'surface',
    titleFa: 'بازارچه و کاروانسرای زنده',
    titleEn: 'Living Bazaar & Trade Pavilion',
    subtitleFa: 'تجارت منابع، ارتقاهای کیهانی و کاروان‌های بازرگانی',
    subtitleEn: 'Resource trade, cosmic goods & merchant caravans',
    primaryCtaFa: 'ورود به بازارچه',
    primaryCtaEn: 'Open Bazaar',
    actionId: 'open_shop',
    icon: '🏪',
    accentHex: '#fbbf24',
    offsetX: -115,
    offsetY: 0,
    offsetZ: 110,
    cameraOffsetX: -36,
    cameraOffsetY: 30,
    cameraOffsetZ: 48,
    minUnlockLevel: 1,
    drawCallBudget: 3,
  },
  {
    id: 'orbital_shipyard_ring',
    batchPhase: 2,
    zone: 'orbit',
    titleFa: 'بندرگاه مداری ناوگان',
    titleEn: 'Orbital Shipyard & Fleet Ring',
    subtitleFa: 'اسکله فضایی ناوگان، ابرسازه‌ها و اعزام به منظومه‌ها',
    subtitleEn: 'Orbital shipyard, megastructures & starfleet dispatch',
    primaryCtaFa: 'مدیریت ناوگان مداری',
    primaryCtaEn: 'Open Orbital Fleet',
    actionId: 'open_orbital_fleet',
    icon: '🛸',
    accentHex: '#818cf8',
    offsetX: 0,
    offsetY: 148,
    offsetZ: -175,
    cameraOffsetX: 56,
    cameraOffsetY: 44,
    cameraOffsetZ: 72,
    minUnlockLevel: 2,
    drawCallBudget: 3,
  },
  {
    id: 'dao_astrolabe_hub',
    batchPhase: 2,
    zone: 'surface',
    titleFa: 'اسطرلاب دائو و آزمایشگاه',
    titleEn: 'Dao Astrolabe & Research Lab',
    subtitleFa: 'پژوهش ۳۰۰۰ قانون دائو، کیمیاگری و مهندسی ژنتیک',
    subtitleEn: '3,000 Daos, alchemy & genetics unified research hub',
    primaryCtaFa: 'ورود به تالار پژوهش',
    primaryCtaEn: 'Open Research Hub',
    actionId: 'open_dao_research',
    icon: '✨',
    accentHex: '#e879f9',
    offsetX: 85,
    offsetY: 0,
    offsetZ: -180,
    cameraOffsetX: 34,
    cameraOffsetY: 32,
    cameraOffsetZ: 50,
    minUnlockLevel: 1,
    drawCallBudget: 3,
  },
  {
    id: 'council_guild_precinct',
    batchPhase: 2,
    zone: 'surface',
    titleFa: 'تالار شورا و انجمن شکارچیان',
    titleEn: 'Council Hall & Hunter Guild',
    subtitleFa: 'دیپلماسی ۵۰ شهر، پیمان‌های تجاری و قراردادهای شکار',
    subtitleEn: '50-city diplomacy, trade pacts & hunter bounties',
    primaryCtaFa: 'ورود به تالار شورا',
    primaryCtaEn: 'Open Council & Guild',
    actionId: 'open_council_diplomacy',
    icon: '🏛️',
    accentHex: '#34d399',
    offsetX: -175,
    offsetY: 0,
    offsetZ: 35,
    cameraOffsetX: -42,
    cameraOffsetY: 32,
    cameraOffsetZ: 52,
    minUnlockLevel: 1,
    drawCallBudget: 3,
  },
  {
    id: 'ancestral_cemetery_shrine',
    batchPhase: 2,
    zone: 'surface',
    titleFa: 'باغ آرامستان و محراب تناسخ',
    titleEn: 'Ancestral Cemetery & Reincarnation',
    subtitleFa: 'یادبود قهرمانان جاویدان و چرخه تناسخ نسل‌ها',
    subtitleEn: 'Memorial of heroes & ancestral reincarnation shrine',
    primaryCtaFa: 'زیارت محراب تناسخ',
    primaryCtaEn: 'Open Reincarnation Shrine',
    actionId: 'open_cemetery_reincarnation',
    icon: '🕯️',
    accentHex: '#c084fc',
    offsetX: 165,
    offsetY: 0,
    offsetZ: -30,
    cameraOffsetX: 38,
    cameraOffsetY: 28,
    cameraOffsetZ: 46,
    minUnlockLevel: 1,
    drawCallBudget: 2,
  },
] as const;

const LANDMARK_BY_ID: Readonly<Record<DiegeticLandmarkId, DiegeticLandmarkSpec>> =
  DIEGETIC_LANDMARK_REGISTRY.reduce(
    (acc, spec) => {
      acc[spec.id] = spec;
      return acc;
    },
    {} as Record<DiegeticLandmarkId, DiegeticLandmarkSpec>,
  );

export function getDiegeticLandmarkById(id: DiegeticLandmarkId): DiegeticLandmarkSpec {
  return LANDMARK_BY_ID[id];
}

export function getDiegeticLandmarksForBatch(maxBatchPhase: 1 | 2): readonly DiegeticLandmarkSpec[] {
  return DIEGETIC_LANDMARK_REGISTRY.filter((item) => item.batchPhase <= maxBatchPhase);
}

export interface DiegeticLandmarkWorldPosition {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export function resolveDiegeticLandmarkWorldPosition(
  id: DiegeticLandmarkId,
  villageOriginX: number,
  villageOriginZ: number,
  getGroundY?: (x: number, z: number) => number,
): DiegeticLandmarkWorldPosition {
  const spec = getDiegeticLandmarkById(id);
  const wx = villageOriginX + spec.offsetX;
  const wz = villageOriginZ + spec.offsetZ;
  const groundY = getGroundY ? getGroundY(wx, wz) : 0;
  return {
    x: wx,
    y: groundY + spec.offsetY,
    z: wz,
  };
}

export interface DiegeticWorldPersistedState {
  schemaVersion: typeof DIEGETIC_WORLD_SCHEMA_VERSION;
  saveId: string;
  visitedLandmarks: DiegeticLandmarkId[];
  lastFocusedLandmarkId: DiegeticLandmarkId | null;
  updatedAt: number;
}

function buildStorageKey(saveId: string): string {
  const safeId = saveId && saveId.trim().length > 0 ? saveId.trim() : 'default';
  return `${DIEGETIC_WORLD_STORAGE_PREFIX}${safeId}`;
}

export function createDefaultDiegeticWorldState(saveId: string): DiegeticWorldPersistedState {
  return {
    schemaVersion: DIEGETIC_WORLD_SCHEMA_VERSION,
    saveId: saveId || 'default',
    visitedLandmarks: [],
    lastFocusedLandmarkId: null,
    updatedAt: 0,
  };
}

const memoryFallbackStore = new Map<string, string>();

export function clearDiegeticWorldMemoryFallback(): void {
  memoryFallbackStore.clear();
}

export function loadDiegeticWorldState(saveId: string): DiegeticWorldPersistedState {
  const fallback = createDefaultDiegeticWorldState(saveId);
  const key = buildStorageKey(saveId);
  const hasLocalStorage = typeof window !== 'undefined' && Boolean(window.localStorage);
  try {
    const raw = hasLocalStorage
      ? window.localStorage.getItem(key)
      : (memoryFallbackStore.get(key) ?? null);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<DiegeticWorldPersistedState>;
    if (parsed.schemaVersion !== DIEGETIC_WORLD_SCHEMA_VERSION) {
      return fallback;
    }
    const validVisited = Array.isArray(parsed.visitedLandmarks)
      ? parsed.visitedLandmarks.filter((id): id is DiegeticLandmarkId => id in LANDMARK_BY_ID)
      : [];
    const lastId =
      parsed.lastFocusedLandmarkId && parsed.lastFocusedLandmarkId in LANDMARK_BY_ID
        ? parsed.lastFocusedLandmarkId
        : null;
    return {
      schemaVersion: DIEGETIC_WORLD_SCHEMA_VERSION,
      saveId: saveId || 'default',
      visitedLandmarks: Array.from(new Set(validVisited)),
      lastFocusedLandmarkId: lastId,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
    };
  } catch {
    return fallback;
  }
}

export function markDiegeticLandmarkVisited(
  saveId: string,
  landmarkId: DiegeticLandmarkId,
  nowMs = Date.now(),
): DiegeticWorldPersistedState {
  const current = loadDiegeticWorldState(saveId);
  const visitedSet = new Set<DiegeticLandmarkId>(current.visitedLandmarks);
  visitedSet.add(landmarkId);
  const next: DiegeticWorldPersistedState = {
    schemaVersion: DIEGETIC_WORLD_SCHEMA_VERSION,
    saveId: saveId || 'default',
    visitedLandmarks: Array.from(visitedSet),
    lastFocusedLandmarkId: landmarkId,
    updatedAt: nowMs,
  };
  const key = buildStorageKey(saveId);
  const serialized = JSON.stringify(next);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(key, serialized);
    } catch {
      memoryFallbackStore.set(key, serialized);
    }
  } else {
    memoryFallbackStore.set(key, serialized);
  }
  return next;
}

export function computeTotalDiegeticDrawCallBudget(maxBatchPhase: 1 | 2): number {
  let total = 0;
  for (let i = 0; i < DIEGETIC_LANDMARK_REGISTRY.length; i += 1) {
    const item = DIEGETIC_LANDMARK_REGISTRY[i];
    if (item.batchPhase <= maxBatchPhase) {
      total += item.drawCallBudget;
    }
  }
  return total;
}
