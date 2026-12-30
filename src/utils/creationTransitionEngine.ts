/**
 * Phase 25 — Cinematic Action Footer & Direct Zoom Transition Engine
 *
 * Pure, deterministic, 100% SSR/test-safe helpers for:
 * 1. Evaluating the 3D preview camera zoom, gentle planet scale-up, and UI
 *    overlay fade along a cubic ease-in-out launch curve (supports optional
 *    scratch target `out` for zero-allocation execution inside R3F `useFrame`).
 * 2. Resolving Persian RTL copy and button states for the sticky cinematic
 *    creation wizard action footer.
 */

export type CreationLaunchPhase = 'idle' | 'launching' | 'entered';

export interface CreationZoomFrame {
  cameraZ: number;
  planetScale: number;
  overlayOpacity: number;
  isDone: boolean;
}

export interface LaunchFooterStateParams {
  activeStep: 'race' | 'seed' | 'naming';
  canProceed: boolean;
  isLaunching: boolean;
  isSignedIn?: boolean;
  isNativeApk?: boolean;
}

export interface LaunchFooterState {
  primaryCtaFa: string;
  secondaryHintFa: string;
  showGoogleAuthCta: boolean;
  primaryDisabled: boolean;
}

export const CREATION_LAUNCH_DURATION_MS = 550;
export const DEFAULT_CREATION_CAMERA_Z = 5.4;

const MIN_BASE_CAMERA_Z = 1.6;
const MAX_BASE_CAMERA_Z = 30;
const MIN_ZOOMED_CAMERA_Z = 1.15;
const TARGET_CAMERA_Z_RATIO = 0.315;
const MIN_ZOOM_TRAVEL_Z = 0.35;
const PLANET_SCALE_START = 1;
const PLANET_SCALE_END = 1.18;

function safeFinite(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp01(value: number): number {
  const finite = safeFinite(value, 0);
  if (finite <= 0) return 0;
  if (finite >= 1) return 1;
  return finite;
}

function easeInOutCubic(t: number): number {
  const clamped = clamp01(t);
  return clamped < 0.5
    ? 4 * clamped * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

/**
 * Pure deterministic cubic ease-in-out evaluator for the planet creation
 * launch zoom transition.
 *
 * Pass an optional pre-allocated `out` object inside Three.js `useFrame` loops
 * to guarantee 100% zero per-frame allocations.
 */
export function evaluateCreationZoomFrame(
  progress01: number,
  baseCameraZ: number = DEFAULT_CREATION_CAMERA_Z,
  out?: CreationZoomFrame
): CreationZoomFrame {
  const clampedProgress = clamp01(progress01);
  const eased = easeInOutCubic(clampedProgress);

  const rawBaseZ = safeFinite(baseCameraZ, DEFAULT_CREATION_CAMERA_Z);
  const safeBaseZ = Math.max(MIN_BASE_CAMERA_Z, Math.min(MAX_BASE_CAMERA_Z, rawBaseZ));
  const targetCameraZ = Math.max(
    MIN_ZOOMED_CAMERA_Z,
    Math.min(safeBaseZ - MIN_ZOOM_TRAVEL_Z, safeBaseZ * TARGET_CAMERA_Z_RATIO)
  );

  const cameraZ = safeFinite(safeBaseZ + (targetCameraZ - safeBaseZ) * eased, safeBaseZ);
  const planetScale = safeFinite(
    PLANET_SCALE_START + (PLANET_SCALE_END - PLANET_SCALE_START) * eased,
    PLANET_SCALE_START
  );
  const overlayOpacity = clamp01(1 - eased);
  const isDone = clampedProgress >= 1;

  if (out) {
    out.cameraZ = cameraZ;
    out.planetScale = planetScale;
    out.overlayOpacity = overlayOpacity;
    out.isDone = isDone;
    return out;
  }

  return {
    cameraZ,
    planetScale,
    overlayOpacity,
    isDone,
  };
}

/**
 * Pure RTL copy and interactive state resolver for the sticky cinematic
 * creation wizard action footer.
 */
export function resolveLaunchFooterState(params: LaunchFooterStateParams): LaunchFooterState {
  const safeParams: Partial<LaunchFooterStateParams> =
    params && typeof params === 'object' ? params : {};

  const activeStep =
    safeParams.activeStep === 'race' ||
    safeParams.activeStep === 'seed' ||
    safeParams.activeStep === 'naming'
      ? safeParams.activeStep
      : 'race';

  const canProceed = Boolean(safeParams.canProceed);
  const isLaunching = Boolean(safeParams.isLaunching);
  const isSignedIn = Boolean(safeParams.isSignedIn);
  const isNativeApk = Boolean(safeParams.isNativeApk);

  const showGoogleAuthCta = !isSignedIn;
  const primaryDisabled = isLaunching || !canProceed;

  if (isLaunching) {
    return {
      primaryCtaFa: 'در حال ورود به مدار سیاره...',
      secondaryHintFa: 'انتقال مستقیم به مدار سیاره تازه...',
      showGoogleAuthCta,
      primaryDisabled: true,
    };
  }

  if (activeStep === 'naming') {
    return {
      primaryCtaFa: 'آغاز آفرینش',
      secondaryHintFa: !canProceed
        ? 'نام سیاره را وارد کنید (حداقل ۲ کاراکتر)'
        : !isSignedIn
          ? isNativeApk
            ? 'برای ذخیره سیاره، با ایمیل یا حالت مهمان وارد شوید'
            : 'برای ذخیره دائمی سیاره، ابتدا وارد حساب خود شوید'
          : 'همه چیز آماده است · با یک لمس وارد دنیای خود شوید',
      showGoogleAuthCta,
      primaryDisabled,
    };
  }

  if (activeStep === 'seed') {
    return {
      primaryCtaFa: 'مرحله بعد',
      secondaryHintFa: canProceed
        ? 'گام ۲ از ۳ · بذر قانون فعال روی پیش‌نمایش سه‌بعدی اعمال شد'
        : 'برای ادامه، یک بذر قانون کیهانی انتخاب کنید',
      showGoogleAuthCta,
      primaryDisabled,
    };
  }

  return {
    primaryCtaFa: 'مرحله بعد',
    secondaryHintFa: canProceed
      ? 'گام ۱ از ۳ · نژاد برگزیده آماده انتقال به انتخاب بذر است'
      : 'برای ادامه، یک نژاد کیهانی را انتخاب کنید',
    showGoogleAuthCta,
    primaryDisabled,
  };
}
