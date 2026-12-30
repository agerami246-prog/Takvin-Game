/**
 * گراف ۴ مرحله‌ای راهنمای بصری و کم‌متن مخاطب جدید (فاز ۱ از نقشه‌راه ۷ — فاز ۲۲۱ کل)
 *
 * اصل استودیو بازی‌سازی و استودیو نویسندگان: «نشان بده، توضیح نده»
 * هر گام حداکثر ۷ کلمه دارد و مستقیماً به یک نقطه سه‌بعدی روی سیاره وصل است.
 */

import type { DiegeticLandmarkId } from '../diegeticWorld/diegeticLandmarkRegistry';

export const MAX_VISUAL_CUE_WORDS = 7 as const;

export type VisualOnboardingStepId =
  | 'explore_planet_camera'
  | 'grow_first_resources'
  | 'visit_world_landmark'
  | 'reach_era_milestone';

export type VisualBeaconTargetKind = 'village_center' | DiegeticLandmarkId;

export type VisualCameraHintKind = 'orbit' | 'tap' | 'fly_to';

export interface VisualOnboardingStepSpec {
  readonly id: VisualOnboardingStepId;
  readonly order: 1 | 2 | 3 | 4;
  readonly icon: string;
  readonly shortCueFa: string;
  readonly shortCueEn: string;
  readonly goalBadgeFa: string;
  readonly goalBadgeEn: string;
  readonly target: VisualBeaconTargetKind;
  readonly beaconColorHex: string;
  readonly cameraHint: VisualCameraHintKind;
}

export const VISUAL_ONBOARDING_STEPS: readonly VisualOnboardingStepSpec[] = [
  {
    id: 'explore_planet_camera',
    order: 1,
    icon: '🧭',
    shortCueFa: 'سیاره را بچرخان و سرزمینت را ببین',
    shortCueEn: 'Drag to orbit your living planet',
    goalBadgeFa: 'شناخت سیاره',
    goalBadgeEn: 'Explore',
    target: 'village_center',
    beaconColorHex: '#38bdf8',
    cameraHint: 'orbit',
  },
  {
    id: 'grow_first_resources',
    order: 2,
    icon: '🌱',
    shortCueFa: 'مرکز شهر را بزن و ساخت‌وساز کن',
    shortCueEn: 'Tap town center to build first',
    goalBadgeFa: 'اولین ساخت',
    goalBadgeEn: 'First Build',
    target: 'village_center',
    beaconColorHex: '#34d399',
    cameraHint: 'tap',
  },
  {
    id: 'visit_world_landmark',
    order: 3,
    icon: '🏛️',
    shortCueFa: 'بازار سه‌بعدی سیاره را کشف کن',
    shortCueEn: 'Visit a 3D world landmark',
    goalBadgeFa: 'کشف بناها',
    goalBadgeEn: 'Landmarks',
    target: 'bazaar_pavilion',
    beaconColorHex: '#fbbf24',
    cameraHint: 'fly_to',
  },
  {
    id: 'reach_era_milestone',
    order: 4,
    icon: '👑',
    shortCueFa: 'شهر را به سطح ۲ برسان',
    shortCueEn: 'Upgrade your city to Level 2',
    goalBadgeFa: 'هدف عصر اول',
    goalBadgeEn: 'Era Goal',
    target: 'dao_astrolabe_hub',
    beaconColorHex: '#c084fc',
    cameraHint: 'fly_to',
  },
] as const;

export function countCueWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function isCueWithinWordLimit(text: string): boolean {
  const count = countCueWords(text);
  return count > 0 && count <= MAX_VISUAL_CUE_WORDS;
}

export function getVisualOnboardingStepById(
  id: VisualOnboardingStepId,
): VisualOnboardingStepSpec {
  const found = VISUAL_ONBOARDING_STEPS.find((s) => s.id === id);
  return found ?? VISUAL_ONBOARDING_STEPS[0];
}

export function getNextIncompleteStep(
  completedIds: readonly VisualOnboardingStepId[],
): VisualOnboardingStepSpec | null {
  for (let i = 0; i < VISUAL_ONBOARDING_STEPS.length; i += 1) {
    const step = VISUAL_ONBOARDING_STEPS[i];
    if (!completedIds.includes(step.id)) {
      return step;
    }
  }
  return null;
}
