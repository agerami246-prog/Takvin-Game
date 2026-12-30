/**
 * موتور مختصات و جهت‌یابی سه‌بعدی ستون نور راهنما (فاز ۴ از نقشه‌راه ۷ — فاز ۲۲۴ کل)
 *
 * کاملاً Zero-Allocation در مسیر فریم؛ نقطه دقیق هدف را روی سطح سیاره یا لندمارک محاسبه می‌کند.
 */

import {
  resolveDiegeticLandmarkWorldPosition,
  type DiegeticLandmarkId,
} from '../diegeticWorld/diegeticLandmarkRegistry';
import {
  dispatchDiegeticCameraFlyTo,
  type DiegeticCameraFlyToPayload,
} from '../diegeticWorld/diegeticCameraFlyToEngine';
import type { VisualBeaconTargetKind } from './visualStepGraphEngine';

export interface VisualBeaconSpatialScratch {
  x: number;
  y: number;
  z: number;
  pillarHeight: number;
  ringRadius: number;
  arrowBaseY: number;
}

export function createVisualBeaconSpatialScratch(): VisualBeaconSpatialScratch {
  return {
    x: 0,
    y: 0,
    z: 0,
    pillarHeight: 28,
    ringRadius: 8,
    arrowBaseY: 18,
  };
}

export function computeVisualBeaconTransformInPlace(
  out: VisualBeaconSpatialScratch,
  target: VisualBeaconTargetKind,
  villageOriginX: number,
  villageOriginZ: number,
  getGroundY?: (x: number, z: number) => number,
): VisualBeaconSpatialScratch {
  if (target === 'village_center') {
    const groundY = getGroundY ? getGroundY(villageOriginX, villageOriginZ) : 0;
    out.x = villageOriginX;
    out.y = groundY + 0.35;
    out.z = villageOriginZ;
    out.pillarHeight = 30;
    out.ringRadius = 11.5;
    out.arrowBaseY = groundY + 19;
    return out;
  }

  const pos = resolveDiegeticLandmarkWorldPosition(
    target as DiegeticLandmarkId,
    villageOriginX,
    villageOriginZ,
    getGroundY,
  );
  out.x = pos.x;
  out.y = pos.y + 0.35;
  out.z = pos.z;
  out.pillarHeight = target === 'sky_island_anchor' ? 38 : 28;
  out.ringRadius = 9.5;
  out.arrowBaseY = pos.y + 18;
  return out;
}

/**
 * پرواز یک‌لمسی دوربین به هدف راهنمای بصری (برای مرکز شهر یا هر لندمارک سه‌بعدی).
 */
export function flyCameraToVisualTarget(
  target: VisualBeaconTargetKind,
  villageOriginX: number,
  villageOriginZ: number,
  getGroundY?: (x: number, z: number) => number,
): DiegeticCameraFlyToPayload {
  if (target === 'village_center') {
    const groundY = getGroundY ? getGroundY(villageOriginX, villageOriginZ) : 0;
    const payload: DiegeticCameraFlyToPayload = {
      landmarkId: 'bazaar_pavilion',
      targetX: villageOriginX,
      targetY: groundY + 2,
      targetZ: villageOriginZ,
      cameraX: villageOriginX + 26,
      cameraY: groundY + 24,
      cameraZ: villageOriginZ + 30,
      openActionRingOnArrive: false,
    };
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(
          new CustomEvent<DiegeticCameraFlyToPayload>('takvin:diegetic-camera-fly-to', {
            detail: payload,
          }),
        );
      } catch {
        // ignore
      }
    }
    return payload;
  }

  return dispatchDiegeticCameraFlyTo(
    target as DiegeticLandmarkId,
    villageOriginX,
    villageOriginZ,
    {
      getGroundY,
      openActionRingOnArrive: true,
    },
  );
}
