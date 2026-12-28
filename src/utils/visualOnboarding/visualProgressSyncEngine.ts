/**
 * موتور همگام‌سازی خودکار پیشرفت و رویدادهای راهنمای بصری (فاز ۳ از نقشه‌راه ۷ — فاز ۲۲۳ کل)
 *
 * پیشرفت بازیکن را به‌صورت طبیعی از وضعیت واقعی بازی تشخیص می‌دهد؛
 * هرگز صفحه را قفل نمی‌کند و هیچ پاپ‌آپ متنی اجباری باز نمی‌کند.
 */

import {
  VISUAL_ONBOARDING_STEPS,
  getNextIncompleteStep,
  type VisualBeaconTargetKind,
  type VisualOnboardingStepId,
} from './visualStepGraphEngine';
import type { VisualOnboardingRecord } from './visualOnboardingPersistence';

export const VISUAL_ONBOARDING_UPDATE_EVENT = 'takvin:visual-onboarding-update' as const;

export interface VisualOnboardingLiveSignals {
  readonly hasMovedCamera: boolean;
  readonly energy: number;
  readonly power: number;
  readonly wisdom: number;
  readonly population: number;
  readonly townHallLevel: number;
  readonly visitedLandmarksCount: number;
}

export interface VisualBeaconActivePayload {
  readonly visible: boolean;
  readonly target: VisualBeaconTargetKind;
  readonly colorHex: string;
  readonly icon: string;
  readonly urgency: 'normal' | 'gentle' | 'alert';
}

export function evaluateAutoCompletedSteps(
  record: VisualOnboardingRecord,
  signals: VisualOnboardingLiveSignals,
): VisualOnboardingStepId[] {
  const nextCompleted = new Set<VisualOnboardingStepId>(record.completedStepIds);

  if (signals.hasMovedCamera || signals.townHallLevel >= 2 || signals.visitedLandmarksCount > 0) {
    nextCompleted.add('explore_planet_camera');
  }

  // اولین ساخت یا رشد منابع نسبت به حالت شروع
  const resourceSum = signals.energy + signals.power + signals.wisdom;
  if (
    signals.townHallLevel >= 2 ||
    signals.population >= 15 ||
    resourceSum >= 120 ||
    signals.visitedLandmarksCount > 0
  ) {
    nextCompleted.add('grow_first_resources');
  }

  if (signals.visitedLandmarksCount >= 1 || signals.townHallLevel >= 3) {
    nextCompleted.add('visit_world_landmark');
  }

  if (signals.townHallLevel >= 2) {
    nextCompleted.add('reach_era_milestone');
  }

  return VISUAL_ONBOARDING_STEPS.map((s) => s.id).filter((id) =>
    nextCompleted.has(id),
  );
}

export function isVisualOnboardingComplete(
  completedIds: readonly VisualOnboardingStepId[],
): boolean {
  return getNextIncompleteStep(completedIds) === null;
}

export function dispatchVisualBeaconUpdate(
  payload: VisualBeaconActivePayload,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent<VisualBeaconActivePayload>(VISUAL_ONBOARDING_UPDATE_EVENT, {
        detail: payload,
      }),
    );
  } catch {
    // محیط بدون DOM کامل
  }
}
