export type CapitalModelSlotId =
  | 'townhall_t1'
  | 'townhall_t2'
  | 'townhall_t3'
  | 'townhall_t4'
  | 'townhall_t5'
  | 'house'
  | 'farm'
  | 'market'
  | 'smith'
  | 'bakery'
  | 'school'
  | 'barracks'
  | 'capital_tree';

export interface CapitalBlenderAssetSpec {
  slotId: CapitalModelSlotId;
  labelFa: string;
  glbPath: string;
  scale: number;
  yOffset: number;
  rotationY: number;
  ringRadius: number;
  ringHex: string;
}

export interface SpringPopInResult {
  scale: number;
  yLift: number;
  isSettled: boolean;
}

export interface LuminousRingPulseResult {
  scale: number;
  opacity: number;
}

export const CAPITAL_MODEL_SLOT_IDS: readonly CapitalModelSlotId[] = Object.freeze([
  'townhall_t1',
  'townhall_t2',
  'townhall_t3',
  'townhall_t4',
  'townhall_t5',
  'house',
  'farm',
  'market',
  'smith',
  'bakery',
  'school',
  'barracks',
  'capital_tree',
]);

export const CAPITAL_BLENDER_MANIFEST: Readonly<
  Record<CapitalModelSlotId, CapitalBlenderAssetSpec>
> = Object.freeze({
  townhall_t1: Object.freeze({
    slotId: 'townhall_t1',
    labelFa: 'تالار مرکزی سطح ۱',
    glbPath: '/models/capital/townhall_t1.glb',
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
    ringRadius: 1.45,
    ringHex: '#fbbf24',
  }),
  townhall_t2: Object.freeze({
    slotId: 'townhall_t2',
    labelFa: 'تالار مرکزی سطح ۲',
    glbPath: '/models/capital/townhall_t2.glb',
    scale: 1.08,
    yOffset: 0,
    rotationY: 0,
    ringRadius: 1.65,
    ringHex: '#fbbf24',
  }),
  townhall_t3: Object.freeze({
    slotId: 'townhall_t3',
    labelFa: 'تالار مرکزی سطح ۳',
    glbPath: '/models/capital/townhall_t3.glb',
    scale: 1.16,
    yOffset: 0,
    rotationY: 0,
    ringRadius: 1.85,
    ringHex: '#f59e0b',
  }),
  townhall_t4: Object.freeze({
    slotId: 'townhall_t4',
    labelFa: 'تالار مرکزی سطح ۴',
    glbPath: '/models/capital/townhall_t4.glb',
    scale: 1.24,
    yOffset: 0,
    rotationY: 0,
    ringRadius: 2.05,
    ringHex: '#38bdf8',
  }),
  townhall_t5: Object.freeze({
    slotId: 'townhall_t5',
    labelFa: 'ارگ امپراتوری سطح ۵',
    glbPath: '/models/capital/townhall_t5.glb',
    scale: 1.32,
    yOffset: 0,
    rotationY: 0,
    ringRadius: 2.3,
    ringHex: '#fde047',
  }),
  house: Object.freeze({
    slotId: 'house',
    labelFa: 'خانه مسکونی',
    glbPath: '/models/capital/house.glb',
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
    ringRadius: 0.78,
    ringHex: '#fbbf24',
  }),
  farm: Object.freeze({
    slotId: 'farm',
    labelFa: 'مزرعه پایتخت',
    glbPath: '/models/capital/farm.glb',
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
    ringRadius: 0.96,
    ringHex: '#fbbf24',
  }),
  market: Object.freeze({
    slotId: 'market',
    labelFa: 'بازار پایتخت',
    glbPath: '/models/capital/market.glb',
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
    ringRadius: 0.98,
    ringHex: '#fbbf24',
  }),
  smith: Object.freeze({
    slotId: 'smith',
    labelFa: 'آهنگری',
    glbPath: '/models/capital/smith.glb',
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
    ringRadius: 0.9,
    ringHex: '#f59e0b',
  }),
  bakery: Object.freeze({
    slotId: 'bakery',
    labelFa: 'نانوایی',
    glbPath: '/models/capital/bakery.glb',
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
    ringRadius: 0.86,
    ringHex: '#fbbf24',
  }),
  school: Object.freeze({
    slotId: 'school',
    labelFa: 'مدرسه و آکادمی',
    glbPath: '/models/capital/school.glb',
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
    ringRadius: 0.96,
    ringHex: '#38bdf8',
  }),
  barracks: Object.freeze({
    slotId: 'barracks',
    labelFa: 'پادگان',
    glbPath: '/models/capital/barracks.glb',
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
    ringRadius: 1.04,
    ringHex: '#38bdf8',
  }),
  capital_tree: Object.freeze({
    slotId: 'capital_tree',
    labelFa: 'درخت پایتخت',
    glbPath: '/models/capital/capital_tree.glb',
    scale: 1.0,
    yOffset: 0,
    rotationY: 0,
    ringRadius: 0.68,
    ringHex: '#38bdf8',
  }),
});

const TOWNHALL_SLOT_BY_TIER: readonly CapitalModelSlotId[] = [
  'townhall_t1',
  'townhall_t2',
  'townhall_t3',
  'townhall_t4',
  'townhall_t5',
];

const DEFAULT_SPRING_POP_IN_DURATION_SEC = 0.62;
const SPRING_OVERSHOOT_C1 = 1.9;
const SPRING_OVERSHOOT_C3 = SPRING_OVERSHOOT_C1 + 1;

function clampTownHallTier(tier?: number): number {
  if (typeof tier !== 'number' || !Number.isFinite(tier)) {
    return 1;
  }
  const rounded = Math.floor(tier);
  if (rounded <= 1) return 1;
  if (rounded >= 5) return 5;
  return rounded;
}

function normalizeBuildingKey(buildingType?: string): string {
  if (typeof buildingType !== 'string') return '';
  return buildingType.trim().toLowerCase().replace(/[\s-]+/g, '_');
}

function isCapitalModelSlotId(key: string): key is CapitalModelSlotId {
  return Object.prototype.hasOwnProperty.call(CAPITAL_BLENDER_MANIFEST, key);
}

/**
 * Deterministic lookup mapping town hall tiers 1..5 and core capital building types
 * to their calibrated Blender GLB manifest specification.
 */
export function resolveCapitalAssetSpec(
  params?: { buildingType?: string; tier?: number } | null,
): CapitalBlenderAssetSpec {
  const safeParams = params ?? {};
  const normalized = normalizeBuildingKey(safeParams.buildingType);
  const clampedTier = clampTownHallTier(safeParams.tier);

  if (normalized && isCapitalModelSlotId(normalized)) {
    if (normalized.startsWith('townhall_t') && typeof safeParams.tier === 'number' && Number.isFinite(safeParams.tier)) {
      const explicitSlot = TOWNHALL_SLOT_BY_TIER[clampedTier - 1];
      return CAPITAL_BLENDER_MANIFEST[explicitSlot];
    }
    return CAPITAL_BLENDER_MANIFEST[normalized];
  }

  if (!normalized) {
    if (typeof safeParams.tier === 'number' && Number.isFinite(safeParams.tier)) {
      return CAPITAL_BLENDER_MANIFEST[TOWNHALL_SLOT_BY_TIER[clampedTier - 1]];
    }
    return CAPITAL_BLENDER_MANIFEST.house;
  }

  const townHallMatch = normalized.match(
    /^(?:town_?hall|citadel|capitol|keep|palace|hall)(?:_(?:t|lv|tier)?)?(\d+)?$/,
  );
  if (townHallMatch || normalized === 'temple') {
    const suffixTier = townHallMatch?.[1] ? Number(townHallMatch[1]) : undefined;
    const resolvedTier =
      typeof safeParams.tier === 'number' && Number.isFinite(safeParams.tier)
        ? clampedTier
        : clampTownHallTier(suffixTier);
    return CAPITAL_BLENDER_MANIFEST[TOWNHALL_SLOT_BY_TIER[resolvedTier - 1]];
  }

  if (/^(?:house|home|cottage|residential|residence|hut|dwelling|villa)$/.test(normalized)) {
    return CAPITAL_BLENDER_MANIFEST.house;
  }
  if (/^(?:farm|crop|crops|field|granary|orchard|ranch|village_farm)$/.test(normalized)) {
    return CAPITAL_BLENDER_MANIFEST.farm;
  }
  if (/^(?:market|bazaar|shop|trade|trade_post|merchant|warehouse|guildhall)$/.test(normalized)) {
    return CAPITAL_BLENDER_MANIFEST.market;
  }
  if (/^(?:smith|blacksmith|forge|smithy|foundry|workshop|smelter)$/.test(normalized)) {
    return CAPITAL_BLENDER_MANIFEST.smith;
  }
  if (/^(?:bakery|bakehouse|mill|oven|tavern)$/.test(normalized)) {
    return CAPITAL_BLENDER_MANIFEST.bakery;
  }
  if (/^(?:school|academy|university|lab|laboratory|library|observatory|sanctum)$/.test(normalized)) {
    return CAPITAL_BLENDER_MANIFEST.school;
  }
  if (/^(?:barracks|garrison|armory|camp|training_ground|fort|wall_tower)$/.test(normalized)) {
    return CAPITAL_BLENDER_MANIFEST.barracks;
  }
  if (/^(?:capital_tree|tree|sacred_tree|oak|pine|palm|flora|sapling|garden_tree)$/.test(normalized)) {
    return CAPITAL_BLENDER_MANIFEST.capital_tree;
  }

  return CAPITAL_BLENDER_MANIFEST.house;
}

/**
 * Pure, finite-guarded overshoot ease-out-back spring curve (0 -> ~1.12 -> 1.0)
 * for tactile construction and upgrade pop-in animations.
 * Accepts an optional pre-allocated `out` object for zero-allocation useFrame updates.
 */
export function evaluateSpringPopInScale(
  elapsedSec: number,
  durationSec = DEFAULT_SPRING_POP_IN_DURATION_SEC,
  out?: SpringPopInResult,
): SpringPopInResult {
  const target = out ?? { scale: 1, yLift: 0, isSettled: true };

  if (typeof elapsedSec !== 'number' || !Number.isFinite(elapsedSec)) {
    target.scale = 1;
    target.yLift = 0;
    target.isSettled = true;
    return target;
  }

  const safeDuration =
    typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 1e-4
      ? durationSec
      : DEFAULT_SPRING_POP_IN_DURATION_SEC;

  if (elapsedSec <= 0) {
    target.scale = 0;
    target.yLift = 0;
    target.isSettled = false;
    return target;
  }

  if (elapsedSec >= safeDuration) {
    target.scale = 1;
    target.yLift = 0;
    target.isSettled = true;
    return target;
  }

  const t = elapsedSec / safeDuration;
  const u = t - 1;
  const rawScale = 1 + SPRING_OVERSHOOT_C3 * u * u * u + SPRING_OVERSHOOT_C1 * u * u;
  const yLift = Math.sin(t * Math.PI) * (1 - t * 0.35) * 0.22;

  target.scale = Number.isFinite(rawScale) ? Math.max(0, rawScale) : 1;
  target.yLift = Number.isFinite(yLift) ? Math.max(0, yLift) : 0;
  target.isSettled = false;
  return target;
}

/**
 * Pure, finite-guarded gentle luminous pulse curve for golden/cyan ground placement rings.
 * Accepts an optional pre-allocated `out` object for zero-allocation useFrame updates.
 */
export function evaluateLuminousRingPulse(
  elapsedSec: number,
  out?: LuminousRingPulseResult,
): LuminousRingPulseResult {
  const target = out ?? { scale: 1, opacity: 0.5 };
  const safeTime =
    typeof elapsedSec === 'number' && Number.isFinite(elapsedSec) ? elapsedSec : 0;

  const wave = 0.5 + 0.5 * Math.sin(safeTime * 2.6);
  target.scale = 0.96 + wave * 0.1;
  target.opacity = 0.34 + wave * 0.34;
  return target;
}
