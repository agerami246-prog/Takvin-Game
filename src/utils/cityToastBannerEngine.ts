/**
 * Pure, deterministic, SSR/test-safe presentation planner for Takvin's
 * frosted-glass notification & crisis toast banner (`CityToastBanner.tsx` — Phase 42).
 *
 * Guarantees:
 * - Normal informational toasts (`info`, `success`, `warning`, `error`) are strictly
 *   non-blocking (`pointerEvents: 'none'`) so 3D touch/drag/zoom never gets interrupted.
 * - Crisis/deadlock alerts (e.g. «بحران کم‌آبی مستعمره») collapse to an ultra-compact
 *   top frosted-glass banner on mobile (< 768px) instead of blocking the 3D scene center.
 * - All numeric inputs are guarded with `Number.isFinite` and clamped cleanly.
 *
 * Zero side effects on import: zero `window`/`document`/`WebGL` dependencies.
 */

import type { DeadlockActionKey, DeadlockAlert } from './deadlockPreventionEngine';

export type CityInfoToastTone = 'info' | 'success' | 'warning' | 'error';

export interface CityInfoToastItem {
  readonly id?: string;
  readonly message: string;
  readonly tone: CityInfoToastTone;
}

export const CITY_CRISIS_BANNER_Z_INDEX = 48;
export const CITY_INFO_TOAST_Z_INDEX = 47;

export interface CityToastBannerLayoutInput {
  readonly isMobile: boolean;
  readonly topOffsetPx?: number;
  readonly infoTopOffsetPx?: number;
  readonly hasCrisisAlert: boolean;
  readonly crisisBannerHeightPx?: number;
  readonly totalDetectedCrises?: number;
}

export interface CityToastBannerLayoutSpec {
  readonly crisisTopPx: number;
  readonly infoTopPx: number;
  readonly crisisZIndex: number;
  readonly infoZIndex: number;
  readonly crisisPointerEvents: 'auto';
  readonly infoPointerEvents: 'none';
  readonly compactSingleRow: boolean;
  readonly extraCrisisCount: number;
  readonly estimatedCrisisHeightPx: number;
}

const DEFAULT_TOP_OFFSET_PX = 68;
const MAX_TOP_OFFSET_PX = 420;
const MOBILE_CRISIS_BANNER_HEIGHT_PX = 48;
const DESKTOP_CRISIS_BANNER_HEIGHT_PX = 54;
const TOAST_LANE_GAP_PX = 8;

function clampFinite(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

/**
 * Resolves compact, non-overlapping top coordinates, guaranteed above-widgets z-indices,
 * and pointer-event policies for both the actionable crisis lane and the non-blocking info toast lane.
 */
export function resolveCityToastBannerLayout(
  input: CityToastBannerLayoutInput,
): CityToastBannerLayoutSpec {
  const isMobile = Boolean(input?.isMobile);
  const crisisTopPx = Math.ceil(
    clampFinite(input?.topOffsetPx, DEFAULT_TOP_OFFSET_PX, 8, MAX_TOP_OFFSET_PX),
  );

  const defaultCrisisHeight = isMobile
    ? MOBILE_CRISIS_BANNER_HEIGHT_PX
    : DESKTOP_CRISIS_BANNER_HEIGHT_PX;
  const estimatedCrisisHeightPx = input?.hasCrisisAlert
    ? Math.ceil(clampFinite(input?.crisisBannerHeightPx, defaultCrisisHeight, 36, 120))
    : 0;

  const computedInfoTopPx = input?.hasCrisisAlert
    ? crisisTopPx + estimatedCrisisHeightPx + TOAST_LANE_GAP_PX
    : typeof input?.infoTopOffsetPx === 'number' && Number.isFinite(input.infoTopOffsetPx)
      ? Math.ceil(clampFinite(input.infoTopOffsetPx, crisisTopPx, 8, MAX_TOP_OFFSET_PX))
      : crisisTopPx;

  const rawDetected = clampFinite(input?.totalDetectedCrises, 0, 0, 99);
  const extraCrisisCount = rawDetected > 1 ? Math.floor(rawDetected - 1) : 0;

  return {
    crisisTopPx,
    infoTopPx: computedInfoTopPx,
    crisisZIndex: CITY_CRISIS_BANNER_Z_INDEX,
    infoZIndex: CITY_INFO_TOAST_Z_INDEX,
    crisisPointerEvents: 'auto',
    infoPointerEvents: 'none',
    compactSingleRow: isMobile,
    extraCrisisCount,
    estimatedCrisisHeightPx,
  };
}

/**
 * Produces a concise mobile action CTA label while preserving full clarity.
 */
export function resolveCompactCrisisActionLabel(
  alert: Pick<DeadlockAlert, 'actionKey' | 'actionLabelFa'>,
  isMobile: boolean,
): string {
  const raw = typeof alert?.actionLabelFa === 'string' ? alert.actionLabelFa.trim() : '';
  if (!isMobile) {
    return raw || 'رسیدگی';
  }
  if (raw.length > 0 && raw.length <= 16) {
    return raw;
  }
  const compactByAction: Record<DeadlockActionKey, string> = {
    build: 'ساخت‌وساز',
    market: 'بازار شهر',
    council: 'تالار شورا',
    hunter_guild: 'انجمن شکار',
    hall_of_laws: 'تالار دائو',
    evolution: 'تکامل شهر',
  };
  return compactByAction[alert.actionKey] ?? (raw || 'رسیدگی');
}

/**
 * Formats non-negative counts cleanly in Persian digits without throwing in restricted locales.
 */
export function formatToastPersianCount(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  try {
    return safe.toLocaleString('fa-IR');
  } catch {
    return String(safe);
  }
}
