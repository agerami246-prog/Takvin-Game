export type QuestCompassTargetKey =
  | 'capital'
  | 'market'
  | 'hall_of_laws'
  | 'council'
  | 'hunter_guild'
  | 'hotel'
  | 'dungeon'
  | 'evolution';

export interface GuidedQuestNode {
  id: string;
  order: number;
  titleFa: string;
  objectiveFa: string;
  targetKey: QuestCompassTargetKey;
  targetPos: readonly [number, number, number];
  rewardHintFa: string;
  isCompleted: boolean;
}

export interface ResolveGuidedQuestChainParams {
  buildingCount?: number;
  population?: number;
  activeLawsCount?: number;
  day?: number;
  evolutionStage?: number;
  hasMarket?: boolean;
  hasDungeonCleared?: boolean;
}

export interface GuidedQuestChainResult {
  quests: readonly GuidedQuestNode[];
  activeQuest: GuidedQuestNode | null;
  completedCount: number;
  totalCount: number;
  progressPct: number;
}

export interface CompassBearingResult {
  angleDeg: number;
  distance: number;
  directionLabelFa: string;
}

export interface QuestCameraFocusRequest {
  targetKey: QuestCompassTargetKey;
  targetPos: readonly [number, number, number];
  zoomDistance: number;
  focusToastFa: string;
}

interface NormalizedQuestStats {
  buildingCount: number;
  population: number;
  activeLawsCount: number;
  day: number;
  evolutionStage: number;
  hasMarket: boolean;
  hasDungeonCleared: boolean;
}

interface GuidedQuestTemplate {
  id: string;
  order: number;
  titleFa: string;
  objectiveFa: string;
  targetKey: QuestCompassTargetKey;
  targetPos: readonly [number, number, number];
  rewardHintFa: string;
  evaluateCompleted: (stats: NormalizedQuestStats) => boolean;
}

const DEFAULT_TARGET_POS: readonly [number, number, number] = [0, 6, 600];

const TARGET_ZOOM_DISTANCES: Readonly<Record<QuestCompassTargetKey, number>> = {
  capital: 185,
  market: 165,
  hall_of_laws: 175,
  council: 170,
  hunter_guild: 175,
  hotel: 165,
  dungeon: 220,
  evolution: 340,
};

const GUIDED_QUEST_TEMPLATES: readonly GuidedQuestTemplate[] = [
  {
    id: 'quest_capital_foundation',
    order: 1,
    titleFa: 'بنیان‌گذاری پایتخت',
    objectiveFa: 'نخستین سازه شهر را در پایتخت بنا کنید',
    targetKey: 'capital',
    targetPos: [0, 6, 600] as const,
    rewardHintFa: 'آغاز رشد تمدن و افزایش سقف جمعیت',
    evaluateCompleted: (s) => s.buildingCount >= 1,
  },
  {
    id: 'quest_market_trade',
    order: 2,
    titleFa: 'گشایش بازار بازرگانی',
    objectiveFa: 'بازار شهر را فعال کنید یا دومین سازه را بسازید',
    targetKey: 'market',
    targetPos: [42, 6, 578] as const,
    rewardHintFa: 'جریان پایدار طلا و دسترسی به اقلام کمیاب',
    evaluateCompleted: (s) => s.hasMarket || s.buildingCount >= 2,
  },
  {
    id: 'quest_hall_of_laws',
    order: 3,
    titleFa: 'بیداری نخستین قانون دائو',
    objectiveFa: 'در تالار قوانین اولین قانون کیهانی را فعال کنید',
    targetKey: 'hall_of_laws',
    targetPos: [-48, 8, 565] as const,
    rewardHintFa: 'پاداش دائمی برای کل سیاره و نژاد شما',
    evaluateCompleted: (s) => s.activeLawsCount >= 1,
  },
  {
    id: 'quest_council_governance',
    order: 4,
    titleFa: 'تدبیر در تالار شورا',
    objectiveFa: 'جمعیت را به ۲۰ نفر برسانید و شورا را هدایت کنید',
    targetKey: 'council',
    targetPos: [18, 7, 552] as const,
    rewardHintFa: 'جهش روحیه شهروندان و بهره‌وری تولید',
    evaluateCompleted: (s) => s.population >= 20 && s.buildingCount >= 2,
  },
  {
    id: 'quest_hunter_guild',
    order: 5,
    titleFa: 'آماده‌باش انجمن شکارچیان',
    objectiveFa: 'با ۳ سازه و گذر از روز دوم، شکارچیان را بسیج کنید',
    targetKey: 'hunter_guild',
    targetPos: [-62, 6, 628] as const,
    rewardHintFa: 'قراردادهای شکار، طلا و تجربه نبرد',
    evaluateCompleted: (s) => s.buildingCount >= 3 && s.day >= 2,
  },
  {
    id: 'quest_city_hotel',
    order: 6,
    titleFa: 'رونق مسافرخانه و شایعات',
    objectiveFa: 'جمعیت را به ۳۵ نفر برسانید تا مسافران ویژه وارد شوند',
    targetKey: 'hotel',
    targetPos: [64, 6, 624] as const,
    rewardHintFa: 'استراحت قهرمانان و کشف شایعات سیاهچال',
    evaluateCompleted: (s) => s.population >= 35 && s.day >= 3,
  },
  {
    id: 'quest_dungeon_expedition',
    order: 7,
    titleFa: 'فتح نخستین سیاهچال',
    objectiveFa: 'قهرمانان را به سیاهچال بفرستید و نخستین پیروزی را ثبت کنید',
    targetKey: 'dungeon',
    targetPos: [-160, 8, 410] as const,
    rewardHintFa: 'الماس، عتیقه‌های نایاب و جوهره روح',
    evaluateCompleted: (s) => s.hasDungeonCleared,
  },
  {
    id: 'quest_planet_evolution',
    order: 8,
    titleFa: 'جهش تکامل سیاره',
    objectiveFa: 'سیاره را به مرحله تکامل ۲ یا بالاتر ارتقا دهید',
    targetKey: 'evolution',
    targetPos: [0, 14, 520] as const,
    rewardHintFa: 'گشایش عصر جدید و ارتقای سقف کل منابع',
    evaluateCompleted: (s) => s.evolutionStage >= 2,
  },
] as const;

function finiteNonNegative(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return value < 0 ? 0 : value;
}

function sanitizeVec3(
  pos: readonly [number, number, number] | undefined,
  fallback: readonly [number, number, number] = DEFAULT_TARGET_POS,
): readonly [number, number, number] {
  if (!Array.isArray(pos) || pos.length < 3) {
    return [fallback[0], fallback[1], fallback[2]] as const;
  }
  const x = typeof pos[0] === 'number' && Number.isFinite(pos[0]) ? pos[0] : fallback[0];
  const y = typeof pos[1] === 'number' && Number.isFinite(pos[1]) ? pos[1] : fallback[1];
  const z = typeof pos[2] === 'number' && Number.isFinite(pos[2]) ? pos[2] : fallback[2];
  return [x, y, z] as const;
}

function resolveDirectionLabelFa(angleDeg: number): string {
  const normalized = ((angleDeg % 360) + 360) % 360;
  if (normalized >= 337.5 || normalized < 22.5) return 'شمال';
  if (normalized < 67.5) return 'شمال‌شرق';
  if (normalized < 112.5) return 'شرق';
  if (normalized < 157.5) return 'جنوب‌شرق';
  if (normalized < 202.5) return 'جنوب';
  if (normalized < 247.5) return 'جنوب‌غرب';
  if (normalized < 292.5) return 'غرب';
  return 'شمال‌غرب';
}

export function resolveGuidedQuestChain(
  params?: ResolveGuidedQuestChainParams,
): GuidedQuestChainResult {
  const stats: NormalizedQuestStats = {
    buildingCount: Math.floor(finiteNonNegative(params?.buildingCount, 0)),
    population: finiteNonNegative(params?.population, 0),
    activeLawsCount: Math.floor(finiteNonNegative(params?.activeLawsCount, 0)),
    day: Math.max(1, Math.floor(finiteNonNegative(params?.day, 1))),
    evolutionStage: Math.max(1, Math.floor(finiteNonNegative(params?.evolutionStage, 1))),
    hasMarket: Boolean(params?.hasMarket),
    hasDungeonCleared: Boolean(params?.hasDungeonCleared),
  };

  const quests: GuidedQuestNode[] = [];
  let activeQuest: GuidedQuestNode | null = null;
  let completedCount = 0;

  for (let i = 0; i < GUIDED_QUEST_TEMPLATES.length; i += 1) {
    const tpl = GUIDED_QUEST_TEMPLATES[i];
    const isCompleted = tpl.evaluateCompleted(stats);
    const node: GuidedQuestNode = {
      id: tpl.id,
      order: tpl.order,
      titleFa: tpl.titleFa,
      objectiveFa: tpl.objectiveFa,
      targetKey: tpl.targetKey,
      targetPos: [tpl.targetPos[0], tpl.targetPos[1], tpl.targetPos[2]] as const,
      rewardHintFa: tpl.rewardHintFa,
      isCompleted,
    };
    quests.push(node);

    if (isCompleted) {
      completedCount += 1;
    } else if (activeQuest === null) {
      activeQuest = node;
    }
  }

  const totalCount = quests.length;
  const rawPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const progressPct = Number.isFinite(rawPct) ? Math.min(100, Math.max(0, rawPct)) : 0;

  return {
    quests,
    activeQuest,
    completedCount,
    totalCount,
    progressPct,
  };
}

export function computeCompassBearing(
  fromPos: readonly [number, number, number],
  targetPos: readonly [number, number, number],
): CompassBearingResult {
  const from = sanitizeVec3(fromPos, [0, 0, 0]);
  const target = sanitizeVec3(targetPos, [0, 0, 0]);

  const dx = target[0] - from[0];
  const dy = target[1] - from[1];
  const dz = target[2] - from[2];

  const rawDist = Math.hypot(dx, dy, dz);
  const distance = Number.isFinite(rawDist) ? Number(rawDist.toFixed(2)) : 0;

  const horizDist = Math.hypot(dx, dz);
  if (!Number.isFinite(horizDist) || horizDist < 1e-6) {
    return {
      angleDeg: 0,
      distance,
      directionLabelFa: 'در همین نقطه',
    };
  }

  // Right-handed Three.js world XZ plane: -Z = North (0°), +X = East (90°), +Z = South (180°), -X = West (270°)
  const rawDeg = (Math.atan2(dx, -dz) * 180) / Math.PI;
  const normalizedDeg = Number.isFinite(rawDeg) ? ((rawDeg % 360) + 360) % 360 : 0;
  const angleDeg = Number(normalizedDeg.toFixed(1));
  const safeAngleDeg = angleDeg >= 360 ? 0 : angleDeg;

  return {
    angleDeg: safeAngleDeg,
    distance,
    directionLabelFa: resolveDirectionLabelFa(safeAngleDeg),
  };
}

export function buildQuestCameraFocusRequest(quest: GuidedQuestNode): QuestCameraFocusRequest {
  const validKey: QuestCompassTargetKey = Object.prototype.hasOwnProperty.call(
    TARGET_ZOOM_DISTANCES,
    quest?.targetKey,
  )
    ? quest.targetKey
    : 'capital';

  const targetPos = sanitizeVec3(quest?.targetPos, DEFAULT_TARGET_POS);
  const rawZoom = TARGET_ZOOM_DISTANCES[validKey];
  const zoomDistance = Number.isFinite(rawZoom) && rawZoom > 0 ? rawZoom : 185;
  const titleFa =
    typeof quest?.titleFa === 'string' && quest.titleFa.trim().length > 0
      ? quest.titleFa.trim()
      : 'مقصد مأموریت';
  const objectiveFa =
    typeof quest?.objectiveFa === 'string' && quest.objectiveFa.trim().length > 0
      ? quest.objectiveFa.trim()
      : 'مسیر پیشرفت تمدن را دنبال کنید';

  return {
    targetKey: validKey,
    targetPos,
    zoomDistance,
    focusToastFa: `🧭 دوربین روی «${titleFa}» متمرکز شد — ${objectiveFa}`,
  };
}
