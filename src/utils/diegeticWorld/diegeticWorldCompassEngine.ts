/**
 * موتور قطب‌نمای سریع پرواز دوربین به مکان‌های سیاره (فاز ۱۷ از نقشه‌راه ۶ — فاز ۲۱۷ کل)
 *
 * به‌جای باز کردن منوهای متنی شلوغ، بازیکن می‌تواند با یک لمس روی قطب‌نمای جمع‌وجور،
 * دوربین سه‌بعدی را مستقیماً به هرکدام از ۸ مکان زنده روی زمین یا آسمان سیاره ببرد.
 */

import {
  DIEGETIC_LANDMARK_REGISTRY,
  loadDiegeticWorldState,
  type DiegeticLandmarkId,
  type DiegeticLandmarkSpec,
  type DiegeticLandmarkZone,
} from './diegeticLandmarkRegistry';
import {
  dispatchDiegeticCameraFlyTo,
  type DiegeticCameraFlyToPayload,
} from './diegeticCameraFlyToEngine';

export type CompassZoneFilter = 'all' | DiegeticLandmarkZone;

export interface DiegeticCompassEntry {
  readonly spec: DiegeticLandmarkSpec;
  readonly isVisited: boolean;
  readonly isUnlocked: boolean;
}

export function buildDiegeticCompassEntries(
  saveId: string,
  playerLevel: number,
  zoneFilter: CompassZoneFilter = 'all',
): DiegeticCompassEntry[] {
  const persisted = loadDiegeticWorldState(saveId);
  const visitedSet = new Set<DiegeticLandmarkId>(persisted.visitedLandmarks);
  const entries: DiegeticCompassEntry[] = [];

  for (let i = 0; i < DIEGETIC_LANDMARK_REGISTRY.length; i += 1) {
    const spec = DIEGETIC_LANDMARK_REGISTRY[i];
    if (zoneFilter !== 'all' && spec.zone !== zoneFilter) continue;
    entries.push({
      spec,
      isVisited: visitedSet.has(spec.id),
      isUnlocked: playerLevel >= spec.minUnlockLevel,
    });
  }
  return entries;
}

export function flyCameraToCompassLandmark(
  landmarkId: DiegeticLandmarkId,
  villageOriginX = 0,
  villageOriginZ = 0,
): DiegeticCameraFlyToPayload {
  return dispatchDiegeticCameraFlyTo(landmarkId, villageOriginX, villageOriginZ, {
    openActionRingOnArrive: true,
  });
}
