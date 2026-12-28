/**
 * موتور پرواز نرم دوربین سه‌بعدی به لندمارک‌های زنده (فاز ۳ از نقشه‌راه ۶ — فاز ۲۰۳ کل)
 *
 * کاملاً Zero-Allocation در مسیر فریم و سازگار با prefersReducedMotion.
 * به‌جای باز کردن منوهای متنی، دوربین را نرم روی بنای سه‌بعدی روی سیاره می‌برد.
 */

import {
  getDiegeticLandmarkById,
  resolveDiegeticLandmarkWorldPosition,
  type DiegeticLandmarkId,
} from './diegeticLandmarkRegistry';

export const DIEGETIC_CAMERA_FLY_TO_EVENT = 'takvin:diegetic-camera-fly-to' as const;

export interface DiegeticCameraFlyToPayload {
  readonly landmarkId: DiegeticLandmarkId;
  readonly targetX: number;
  readonly targetY: number;
  readonly targetZ: number;
  readonly cameraX: number;
  readonly cameraY: number;
  readonly cameraZ: number;
  readonly openActionRingOnArrive: boolean;
}

export interface FlyToBufferScratch {
  targetX: number;
  targetY: number;
  targetZ: number;
  cameraX: number;
  cameraY: number;
  cameraZ: number;
}

export function createFlyToBufferScratch(): FlyToBufferScratch {
  return {
    targetX: 0,
    targetY: 0,
    targetZ: 0,
    cameraX: 0,
    cameraY: 0,
    cameraZ: 0,
  };
}

/**
 * محاسبه Zero-Allocation مختصات هدف و چشم دوربین روی یک بافر قابل استفاده مجدد.
 */
export function computeDiegeticCameraFlyToInPlace(
  out: FlyToBufferScratch,
  landmarkId: DiegeticLandmarkId,
  villageOriginX: number,
  villageOriginZ: number,
  options?: {
    getGroundY?: (x: number, z: number) => number;
    oceanLevel?: number;
  },
): FlyToBufferScratch {
  const spec = getDiegeticLandmarkById(landmarkId);
  const pos = resolveDiegeticLandmarkWorldPosition(
    landmarkId,
    villageOriginX,
    villageOriginZ,
    options?.getGroundY,
  );
  const minSafeY = (options?.oceanLevel ?? -2) + 4;
  const clampedTargetY = pos.y < minSafeY ? minSafeY : pos.y;
  const rawCameraY = clampedTargetY + spec.cameraOffsetY;
  const clampedCameraY = rawCameraY < minSafeY + 12 ? minSafeY + 12 : rawCameraY;

  out.targetX = pos.x;
  out.targetY = clampedTargetY;
  out.targetZ = pos.z;
  out.cameraX = pos.x + spec.cameraOffsetX;
  out.cameraY = clampedCameraY;
  out.cameraZ = pos.z + spec.cameraOffsetZ;
  return out;
}

const SHARED_FLY_TO_SCRATCH = createFlyToBufferScratch();

export function dispatchDiegeticCameraFlyTo(
  landmarkId: DiegeticLandmarkId,
  villageOriginX = 0,
  villageOriginZ = 0,
  options?: {
    getGroundY?: (x: number, z: number) => number;
    oceanLevel?: number;
    openActionRingOnArrive?: boolean;
  },
): DiegeticCameraFlyToPayload {
  computeDiegeticCameraFlyToInPlace(
    SHARED_FLY_TO_SCRATCH,
    landmarkId,
    villageOriginX,
    villageOriginZ,
    options,
  );
  const payload: DiegeticCameraFlyToPayload = {
    landmarkId,
    targetX: SHARED_FLY_TO_SCRATCH.targetX,
    targetY: SHARED_FLY_TO_SCRATCH.targetY,
    targetZ: SHARED_FLY_TO_SCRATCH.targetZ,
    cameraX: SHARED_FLY_TO_SCRATCH.cameraX,
    cameraY: SHARED_FLY_TO_SCRATCH.cameraY,
    cameraZ: SHARED_FLY_TO_SCRATCH.cameraZ,
    openActionRingOnArrive: options?.openActionRingOnArrive ?? true,
  };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<DiegeticCameraFlyToPayload>(DIEGETIC_CAMERA_FLY_TO_EVENT, {
        detail: payload,
      }),
    );
  }
  return payload;
}
