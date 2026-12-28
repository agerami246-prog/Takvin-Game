export type PlacementRejectionCode =
  | 'NONE'
  | 'OVERLAP'
  | 'WATER_OR_HAZARD'
  | 'STEEP_SLOPE'
  | 'OUT_OF_BOUNDS'
  | 'INSUFFICIENT_RESOURCES'
  | 'MAX_CAPACITY';

export interface PlacementPoint2D {
  readonly x: number;
  readonly z: number;
}

export interface ExistingBuildingFootprint {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly radius?: number;
}

export interface PlacementCandidateSlot {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly isOccupied: boolean;
  readonly distanceToCursor?: number;
}

export interface PlacementEvaluationResult {
  readonly isValid: boolean;
  readonly snappedPoint: PlacementPoint2D;
  readonly matchedSlotId: string | null;
  readonly reasonCode: PlacementRejectionCode;
  readonly reasonFa: string;
}

export interface GenerateBuildableSlotsOptions {
  readonly centerRadiusMin?: number;
  readonly centerRadiusMax?: number;
  readonly ringCount?: number;
  readonly slotsPerRing?: number;
  readonly existingBuildings: ReadonlyArray<ExistingBuildingFootprint>;
  readonly minClearance?: number;
  readonly cursor?: PlacementPoint2D;
}

export interface EvaluateBuildingPlacementOptions {
  readonly existingBuildings: ReadonlyArray<ExistingBuildingFootprint>;
  readonly slots?: ReadonlyArray<PlacementCandidateSlot>;
  readonly snapRadius?: number;
  readonly minClearance?: number;
  readonly maxRadius?: number;
  readonly isWaterOrHazard?: boolean;
  readonly slopeAngleDeg?: number;
  readonly maxSlopeDeg?: number;
  readonly hasEnoughResources?: boolean;
  readonly maxCapacity?: number;
}

export const DEFAULT_CENTER_RADIUS_MIN = 4.6;
export const DEFAULT_CENTER_RADIUS_MAX = 13.6;
export const DEFAULT_RING_COUNT = 3;
export const DEFAULT_SLOTS_PER_RING = 10;
export const DEFAULT_MIN_CLEARANCE = 1.4;
export const DEFAULT_SNAP_RADIUS = 2.4;
export const DEFAULT_MAX_RADIUS = 16;
export const DEFAULT_MAX_SLOPE_DEG = 28;

const MAX_SAFE_RING_COUNT = 24;
const MAX_SAFE_SLOTS_PER_RING = 64;

const REJECTION_MESSAGES_FA: Readonly<Record<PlacementRejectionCode, string>> = {
  NONE: 'آماده ساخت در این نقطه',
  OVERLAP: 'این نقطه با ساختمان دیگری تداخل دارد',
  WATER_OR_HAZARD: 'روی آب یا منطقه ناامن نمی‌توان ساخت',
  STEEP_SLOPE: 'شیب زمین برای ساخت‌وساز زیاد است',
  OUT_OF_BOUNDS: 'این نقطه خارج از محدوده قابل ساخت شهر است',
  INSUFFICIENT_RESOURCES: 'منابع کافی برای ساخت این بنا ندارید',
  MAX_CAPACITY: 'ظرفیت ساخت‌وساز فعلی شهر تکمیل شده است',
};

function normalizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

function roundCoord(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return normalizeZero(Math.round(value * 1000) / 1000);
}

function resolveFinitePositive(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

function resolveFiniteNonNegative(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function sanitizeExistingBuildings(
  existingBuildings: ReadonlyArray<ExistingBuildingFootprint> | undefined,
): ReadonlyArray<{ readonly id: string; readonly x: number; readonly z: number; readonly radius: number }> {
  if (!Array.isArray(existingBuildings) || existingBuildings.length === 0) {
    return [];
  }
  const clean: Array<{ readonly id: string; readonly x: number; readonly z: number; readonly radius: number }> = [];
  for (let i = 0; i < existingBuildings.length; i += 1) {
    const item = existingBuildings[i];
    if (!item || !Number.isFinite(item.x) || !Number.isFinite(item.z)) {
      continue;
    }
    const radius =
      typeof item.radius === 'number' && Number.isFinite(item.radius) && item.radius > 0
        ? item.radius
        : 0;
    clean.push({
      id: typeof item.id === 'string' && item.id.trim().length > 0 ? item.id : `building_${i}`,
      x: normalizeZero(item.x),
      z: normalizeZero(item.z),
      radius,
    });
  }
  return clean;
}

function isPointOverlappingBuildings(
  point: PlacementPoint2D,
  buildings: ReadonlyArray<{ readonly x: number; readonly z: number; readonly radius: number }>,
  minClearance: number,
): boolean {
  for (let i = 0; i < buildings.length; i += 1) {
    const b = buildings[i];
    const effectiveClearance = b.radius > 0 ? Math.max(minClearance, b.radius) : minClearance;
    const dist = Math.hypot(point.x - b.x, point.z - b.z);
    if (dist < effectiveClearance) {
      return true;
    }
  }
  return false;
}

/**
 * Returns a concise Persian user-facing message for a building placement evaluation code.
 */
export function getPlacementRejectionMessageFa(code: PlacementRejectionCode): string {
  return REJECTION_MESSAGES_FA[code] ?? REJECTION_MESSAGES_FA.OUT_OF_BOUNDS;
}

/**
 * Generates deterministic concentric/radial buildable slots around a settlement center
 * (defaulting to 30 open slots across 3 rings, never capped at 4) and marks occupancy
 * accurately against existing building footprints.
 */
export function generateBuildableSlots(
  options: GenerateBuildableSlotsOptions,
): ReadonlyArray<PlacementCandidateSlot> {
  const safeMinRadius = resolveFinitePositive(options?.centerRadiusMin, DEFAULT_CENTER_RADIUS_MIN);
  const rawMaxRadius = resolveFinitePositive(options?.centerRadiusMax, DEFAULT_CENTER_RADIUS_MAX);
  const safeMaxRadius = Math.max(safeMinRadius, rawMaxRadius);

  const rawRingCount =
    typeof options?.ringCount === 'number' && Number.isFinite(options.ringCount)
      ? Math.floor(options.ringCount)
      : DEFAULT_RING_COUNT;
  const safeRingCount = Math.min(MAX_SAFE_RING_COUNT, Math.max(1, rawRingCount));

  const rawSlotsPerRing =
    typeof options?.slotsPerRing === 'number' && Number.isFinite(options.slotsPerRing)
      ? Math.floor(options.slotsPerRing)
      : DEFAULT_SLOTS_PER_RING;
  const safeSlotsPerRing = Math.min(MAX_SAFE_SLOTS_PER_RING, Math.max(1, rawSlotsPerRing));

  const safeMinClearance = resolveFinitePositive(options?.minClearance, DEFAULT_MIN_CLEARANCE);
  const cleanBuildings = sanitizeExistingBuildings(options?.existingBuildings);

  const hasValidCursor =
    options?.cursor != null &&
    Number.isFinite(options.cursor.x) &&
    Number.isFinite(options.cursor.z);

  const slots: PlacementCandidateSlot[] = [];

  for (let ringIdx = 0; ringIdx < safeRingCount; ringIdx += 1) {
    const t = safeRingCount === 1 ? 0 : ringIdx / (safeRingCount - 1);
    const ringRadius = safeMinRadius + (safeMaxRadius - safeMinRadius) * t;
    const angleStep = (Math.PI * 2) / safeSlotsPerRing;
    const ringAngleOffset = ringIdx % 2 === 1 ? angleStep * 0.5 : 0;

    for (let slotIdx = 0; slotIdx < safeSlotsPerRing; slotIdx += 1) {
      const angle = slotIdx * angleStep + ringAngleOffset;
      const x = roundCoord(Math.cos(angle) * ringRadius);
      const z = roundCoord(Math.sin(angle) * ringRadius);
      const isOccupied = isPointOverlappingBuildings({ x, z }, cleanBuildings, safeMinClearance);
      const id = `build_slot_r${ringIdx + 1}_s${slotIdx + 1}`;

      if (hasValidCursor && options.cursor) {
        const distanceToCursor = roundCoord(Math.hypot(x - options.cursor.x, z - options.cursor.z));
        slots.push({ id, x, z, isOccupied, distanceToCursor });
      } else {
        slots.push({ id, x, z, isOccupied });
      }
    }
  }

  return slots;
}

/**
 * Evaluates a candidate building placement cursor against available snap slots,
 * existing building footprints, terrain hazards/slopes, bounds, and resources.
 *
 * Deterministic priority order:
 * INSUFFICIENT_RESOURCES -> (MAX_CAPACITY if explicitly set) -> OUT_OF_BOUNDS ->
 * WATER_OR_HAZARD -> STEEP_SLOPE -> OVERLAP -> NONE.
 */
export function evaluateBuildingPlacement(
  cursor: PlacementPoint2D,
  options: EvaluateBuildingPlacementOptions,
): PlacementEvaluationResult {
  const hasValidCursor =
    cursor != null && Number.isFinite(cursor.x) && Number.isFinite(cursor.z);
  const safeCursor: PlacementPoint2D = {
    x: hasValidCursor ? roundCoord(cursor.x) : 0,
    z: hasValidCursor ? roundCoord(cursor.z) : 0,
  };

  const safeSnapRadius = resolveFiniteNonNegative(options?.snapRadius, DEFAULT_SNAP_RADIUS);
  const safeMinClearance = resolveFinitePositive(options?.minClearance, DEFAULT_MIN_CLEARANCE);
  const safeMaxRadius = resolveFinitePositive(options?.maxRadius, DEFAULT_MAX_RADIUS);
  const safeMaxSlopeDeg = resolveFiniteNonNegative(options?.maxSlopeDeg, DEFAULT_MAX_SLOPE_DEG);
  const safeSlopeDeg =
    typeof options?.slopeAngleDeg === 'number' && Number.isFinite(options.slopeAngleDeg)
      ? Math.abs(options.slopeAngleDeg)
      : 0;
  const hasEnoughResources = options?.hasEnoughResources ?? true;
  const isWaterOrHazard = Boolean(options?.isWaterOrHazard);
  const cleanBuildings = sanitizeExistingBuildings(options?.existingBuildings);

  const cursorRadius = Math.hypot(safeCursor.x, safeCursor.z);
  const isCursorWithinBounds = hasValidCursor && cursorRadius <= safeMaxRadius;

  let snappedPoint: PlacementPoint2D = safeCursor;
  let matchedSlotId: string | null = null;

  if (isCursorWithinBounds && Array.isArray(options?.slots) && safeSnapRadius > 0) {
    let bestDist = Infinity;
    let bestSlot: PlacementCandidateSlot | null = null;

    for (let i = 0; i < options.slots.length; i += 1) {
      const slot = options.slots[i];
      if (!slot || slot.isOccupied || !Number.isFinite(slot.x) || !Number.isFinite(slot.z)) {
        continue;
      }
      const slotRadius = Math.hypot(slot.x, slot.z);
      if (slotRadius > safeMaxRadius) {
        continue;
      }
      if (isPointOverlappingBuildings({ x: slot.x, z: slot.z }, cleanBuildings, safeMinClearance)) {
        continue;
      }
      const dist = Math.hypot(slot.x - safeCursor.x, slot.z - safeCursor.z);
      if (dist <= safeSnapRadius) {
        if (
          dist < bestDist - 1e-9 ||
          (Math.abs(dist - bestDist) <= 1e-9 && bestSlot !== null && slot.id < bestSlot.id)
        ) {
          bestDist = dist;
          bestSlot = slot;
        }
      }
    }

    if (bestSlot) {
      snappedPoint = {
        x: roundCoord(bestSlot.x),
        z: roundCoord(bestSlot.z),
      };
      matchedSlotId = bestSlot.id;
    }
  }

  const makeResult = (reasonCode: PlacementRejectionCode): PlacementEvaluationResult => ({
    isValid: reasonCode === 'NONE',
    snappedPoint,
    matchedSlotId,
    reasonCode,
    reasonFa: getPlacementRejectionMessageFa(reasonCode),
  });

  if (!hasEnoughResources) {
    return makeResult('INSUFFICIENT_RESOURCES');
  }

  if (
    typeof options?.maxCapacity === 'number' &&
    Number.isFinite(options.maxCapacity) &&
    cleanBuildings.length >= Math.max(0, Math.floor(options.maxCapacity))
  ) {
    return makeResult('MAX_CAPACITY');
  }

  if (!hasValidCursor || Math.hypot(snappedPoint.x, snappedPoint.z) > safeMaxRadius) {
    return makeResult('OUT_OF_BOUNDS');
  }

  if (isWaterOrHazard) {
    return makeResult('WATER_OR_HAZARD');
  }

  if (safeSlopeDeg > safeMaxSlopeDeg) {
    return makeResult('STEEP_SLOPE');
  }

  if (isPointOverlappingBuildings(snappedPoint, cleanBuildings, safeMinClearance)) {
    return makeResult('OVERLAP');
  }

  return makeResult('NONE');
}
