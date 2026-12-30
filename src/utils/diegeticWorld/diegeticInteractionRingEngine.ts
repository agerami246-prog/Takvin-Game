/**
 * موتور حلقه اکشن بافتی لندمارک‌های سه‌بعدی (فاز ۶ از نقشه‌راه ۶ — فاز ۲۰۶ کل)
 *
 * هنگام کلیک روی هر بنا/لندمارک روی سیاره، بدون باز کردن منوهای تودرتو،
 * یک نوار اکشن سبک و راست‌به‌چپ با دکمه‌های لمسی >= 44px و حداکثر ۲ خط متن نمایش می‌دهد.
 * وضعیت انتخاب در یک Store بیرونی سبک نگه‌داری می‌شود تا رندر مجدد Planet3D رخ ندهد.
 */

import {
  getDiegeticLandmarkById,
  type DiegeticLandmarkActionId,
  type DiegeticLandmarkId,
  type DiegeticLandmarkSpec,
} from './diegeticLandmarkRegistry';

export const DIEGETIC_LANDMARK_SELECT_EVENT = 'takvin:diegetic-landmark-select' as const;
export const DIEGETIC_LANDMARK_ACTION_EVENT = 'takvin:diegetic-landmark-action' as const;

export interface DiegeticInteractionRingSnapshot {
  readonly selectedLandmarkId: DiegeticLandmarkId | null;
  readonly spec: DiegeticLandmarkSpec | null;
  readonly isOpen: boolean;
  readonly minTouchTargetPx: 44;
  readonly maxSubtitleLines: 2;
}

export interface DiegeticLandmarkActionPayload {
  readonly landmarkId: DiegeticLandmarkId;
  readonly actionId: DiegeticLandmarkActionId;
}

type RingListener = (snapshot: DiegeticInteractionRingSnapshot) => void;

let currentSelectedLandmarkId: DiegeticLandmarkId | null = null;
const listeners = new Set<RingListener>();

function buildSnapshot(): DiegeticInteractionRingSnapshot {
  const spec = currentSelectedLandmarkId
    ? getDiegeticLandmarkById(currentSelectedLandmarkId)
    : null;
  return {
    selectedLandmarkId: currentSelectedLandmarkId,
    spec,
    isOpen: spec !== null,
    minTouchTargetPx: 44,
    maxSubtitleLines: 2,
  };
}

function notifyListeners(): void {
  const snap = buildSnapshot();
  listeners.forEach((listener) => {
    try {
      listener(snap);
    } catch {
      // Keep subscribers isolated
    }
  });
}

export function getDiegeticInteractionRingSnapshot(): DiegeticInteractionRingSnapshot {
  return buildSnapshot();
}

export function subscribeDiegeticInteractionRing(listener: RingListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function selectDiegeticLandmark(landmarkId: DiegeticLandmarkId): DiegeticInteractionRingSnapshot {
  currentSelectedLandmarkId = landmarkId;
  const snap = buildSnapshot();
  notifyListeners();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<{ landmarkId: DiegeticLandmarkId }>(DIEGETIC_LANDMARK_SELECT_EVENT, {
        detail: { landmarkId },
      }),
    );
  }
  return snap;
}

export function clearDiegeticLandmarkSelection(): DiegeticInteractionRingSnapshot {
  if (currentSelectedLandmarkId === null) {
    return buildSnapshot();
  }
  currentSelectedLandmarkId = null;
  const snap = buildSnapshot();
  notifyListeners();
  return snap;
}

export function triggerDiegeticLandmarkPrimaryAction(
  landmarkId: DiegeticLandmarkId,
): DiegeticLandmarkActionPayload {
  const spec = getDiegeticLandmarkById(landmarkId);
  const payload: DiegeticLandmarkActionPayload = {
    landmarkId,
    actionId: spec.actionId,
  };
  currentSelectedLandmarkId = null;
  notifyListeners();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<DiegeticLandmarkActionPayload>(DIEGETIC_LANDMARK_ACTION_EVENT, {
        detail: payload,
      }),
    );
  }
  return payload;
}
