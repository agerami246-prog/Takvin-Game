import {
  type DeviceThermalHints,
  getThermalProfile,
  isThermalPresetId,
  recommendDefaultThermalPreset,
  resolveEffectiveDpr,
  THERMAL_PRESETS,
  type ThermalPresetId,
  type ThermalProfileConfig,
} from './thermalPerformanceEngine';
import {
  getTerraformingGpuBudgetThresholds,
  TERRAFORMING_GPU_BUDGET_THRESHOLDS,
  type TerraformingGpuBudgetStatus,
  type TerraformingGpuBudgetThresholds,
} from './terraformingGpuBudgetEngine';

export const ADAPTIVE_MOBILE_QUALITY_SCHEMA_VERSION = 2 as const;
export const ADAPTIVE_MOBILE_QUALITY_STORAGE_KEY = 'takvin_adaptive_mobile_quality_v2' as const;

export type AdaptiveQualityMode = 'auto' | 'manual';
export type AdaptiveQualityLodTier = 'low' | 'medium' | 'high';

export type TierChangeReason =
  | 'initial'
  | 'downgrade_frame_drop'
  | 'emergency_budget'
  | 'upgrade_headroom'
  | 'manual_switch'
  | 'reduced_motion_clamp';

export interface AdaptiveQualityTierProfile {
  readonly tier: ThermalPresetId;
  readonly labelFa: string;
  readonly targetFps: number;
  readonly targetFrameTimeMs: number;
  readonly minDpr: number;
  readonly maxDpr: number;
  readonly enableShadows: boolean;
  readonly shadowMapSize: number;
  readonly enableAntialias: boolean;
  readonly particleMultiplier: number;
  readonly snowParticleMultiplier: number;
  readonly fireflyMultiplier: number;
  readonly lodTier: AdaptiveQualityLodTier;
  readonly lodLabelFa: string;
  readonly downscaleThresholdMs: number;
  readonly upscaleThresholdMs: number;
}

export const ADAPTIVE_QUALITY_TIER_PROFILES: Readonly<
  Record<ThermalPresetId, AdaptiveQualityTierProfile>
> = Object.freeze({
  ultra_cool: Object.freeze({
    tier: 'ultra_cool',
    labelFa: 'فوق‌خنک',
    targetFps: 30,
    targetFrameTimeMs: 33.33,
    minDpr: 0.75,
    maxDpr: 1.0,
    enableShadows: false,
    shadowMapSize: 512,
    enableAntialias: false,
    particleMultiplier: 0.35,
    snowParticleMultiplier: 0.4,
    fireflyMultiplier: 0.4,
    lodTier: 'low',
    lodLabelFa: 'ساده (کم‌مصرف)',
    downscaleThresholdMs: 34.0,
    upscaleThresholdMs: 22.0,
  }),
  balanced: Object.freeze({
    tier: 'balanced',
    labelFa: 'متعادل',
    targetFps: 45,
    targetFrameTimeMs: 22.22,
    minDpr: 0.85,
    maxDpr: 1.25,
    enableShadows: true,
    shadowMapSize: 1024,
    enableAntialias: false,
    particleMultiplier: 0.65,
    snowParticleMultiplier: 0.7,
    fireflyMultiplier: 0.75,
    lodTier: 'medium',
    lodLabelFa: 'استاندارد',
    downscaleThresholdMs: 23.5,
    upscaleThresholdMs: 16.5,
  }),
  high_quality: Object.freeze({
    tier: 'high_quality',
    labelFa: 'کیفیت بالا',
    targetFps: 60,
    targetFrameTimeMs: 16.67,
    minDpr: 1.0,
    maxDpr: 1.5,
    enableShadows: true,
    shadowMapSize: 2048,
    enableAntialias: true,
    particleMultiplier: 1.0,
    snowParticleMultiplier: 1.0,
    fireflyMultiplier: 1.0,
    lodTier: 'high',
    lodLabelFa: 'حداکثر جزئیات',
    downscaleThresholdMs: 17.5,
    upscaleThresholdMs: 14.0,
  }),
});

// Hysteresis timing thresholds (frame counts) to eliminate oscillation between tiers
export const UPGRADE_CONFIRMATION_FRAMES = 90 as const; // ~2.0s sustained headroom at 45/60 FPS
export const DOWNGRADE_CONFIRMATION_FRAMES = 18 as const; // ~0.4s sustained frame drop
export const EMERGENCY_DOWNGRADE_FRAMES = 6 as const; // Instant relief on critical GPU over-budget spikes
export const TIER_SWITCH_COOLDOWN_FRAMES = 120 as const; // Lockout to prevent flapping after any tier shift

export interface AdaptiveMobileQualityState {
  readonly schemaVersion: typeof ADAPTIVE_MOBILE_QUALITY_SCHEMA_VERSION;
  mode: AdaptiveQualityMode;
  currentTier: ThermalPresetId;
  manualPresetId: ThermalPresetId;
  effectiveDpr: number;
  enableShadows: boolean;
  shadowMapSize: number;
  enableAntialias: boolean;
  particleMultiplier: number;
  snowParticleMultiplier: number;
  fireflyMultiplier: number;
  lodTier: AdaptiveQualityLodTier;
  // Hysteresis counters
  consecutiveUnderBudgetFrames: number;
  consecutiveOverBudgetFrames: number;
  framesSinceLastTierChange: number;
  // Performance metrics (EMA / rolling)
  rollingFrameTimeMs: number;
  smoothedFps: number;
  sampleCount: number;
  totalTierChanges: number;
  lastTierChangeReason: TierChangeReason;
  prefersReducedMotion: boolean;
  disposed: boolean;
}

export interface AdaptiveMobileQualitySummary {
  readonly schemaVersion: typeof ADAPTIVE_MOBILE_QUALITY_SCHEMA_VERSION;
  readonly mode: AdaptiveQualityMode;
  readonly modeFa: string;
  readonly currentTier: ThermalPresetId;
  readonly currentTierFa: string;
  readonly manualPresetId: ThermalPresetId;
  readonly manualPresetFa: string;
  readonly effectiveDpr: number;
  readonly effectiveDprText: string;
  readonly enableShadows: boolean;
  readonly shadowMapSize: number;
  readonly particleMultiplier: number;
  readonly snowParticleMultiplier: number;
  readonly fireflyMultiplier: number;
  readonly lodTier: AdaptiveQualityLodTier;
  readonly lodLabelFa: string;
  readonly targetFps: number;
  readonly smoothedFps: number;
  readonly rollingFrameTimeMs: number;
  readonly totalTierChanges: number;
  readonly lastTierChangeReason: TierChangeReason;
  readonly lastTierChangeReasonFa: string;
  readonly prefersReducedMotion: boolean;
}

export interface AdaptiveMobileQualityPersistedPrefsV2 {
  readonly schemaVersion: typeof ADAPTIVE_MOBILE_QUALITY_SCHEMA_VERSION;
  readonly mode: AdaptiveQualityMode;
  readonly manualPresetId: ThermalPresetId;
  readonly lastAdaptedTier?: ThermalPresetId;
  readonly lastEffectiveDpr?: number;
}

export interface CreateAdaptiveQualityOptions {
  readonly mode?: AdaptiveQualityMode;
  readonly initialTier?: ThermalPresetId;
  readonly hints?: Partial<DeviceThermalHints>;
  readonly prefersReducedMotion?: boolean;
}

function sanitizeFinite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function sanitizePositiveFinite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

function sanitizeNonNegativeFinite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

/**
 * SSR- and test-safe detection of device hardware thermal capabilities.
 */
export function detectMobileDeviceSpecs(hints?: Partial<DeviceThermalHints>): DeviceThermalHints {
  if (typeof window === 'undefined') {
    return {
      isMobileViewport: Boolean(hints?.isMobileViewport),
      isCapacitorNative: Boolean(hints?.isCapacitorNative),
      devicePixelRatio: sanitizePositiveFinite(hints?.devicePixelRatio, 1),
      hardwareConcurrency: sanitizePositiveFinite(hints?.hardwareConcurrency, 4),
      deviceMemoryGb: hints?.deviceMemoryGb ?? null,
    };
  }

  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const navMemory =
    nav && 'deviceMemory' in nav
      ? (nav as Navigator & { deviceMemory?: number }).deviceMemory
      : null;

  const isCapacitor = Boolean(
    (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor
      ?.isNativePlatform?.(),
  );

  return {
    isMobileViewport:
      hints?.isMobileViewport ?? (window.innerWidth <= 768 || window.screen.width <= 768),
    isCapacitorNative: hints?.isCapacitorNative ?? isCapacitor,
    devicePixelRatio: sanitizePositiveFinite(
      hints?.devicePixelRatio ?? window.devicePixelRatio,
      1,
    ),
    hardwareConcurrency: sanitizePositiveFinite(
      hints?.hardwareConcurrency ?? nav?.hardwareConcurrency,
      4,
    ),
    deviceMemoryGb:
      hints?.deviceMemoryGb !== undefined
        ? hints.deviceMemoryGb
        : typeof navMemory === 'number' && Number.isFinite(navMemory)
          ? navMemory
          : null,
  };
}

/**
 * Returns tier profile specifications defensively.
 */
export function getAdaptiveQualityTierProfile(
  tier?: string | null,
): AdaptiveQualityTierProfile {
  if (isThermalPresetId(tier)) {
    return ADAPTIVE_QUALITY_TIER_PROFILES[tier];
  }
  return ADAPTIVE_QUALITY_TIER_PROFILES.balanced;
}

/**
 * Computes the recommended tier based on mobile device specifications.
 */
export function resolveInitialAdaptiveQualityTier(
  hints?: Partial<DeviceThermalHints>,
): ThermalPresetId {
  const specs = detectMobileDeviceSpecs(hints);
  return recommendDefaultThermalPreset(specs);
}

/**
 * Creates a pre-allocated mutable AdaptiveMobileQualityState struct.
 */
export function createAdaptiveMobileQualityState(
  options?: CreateAdaptiveQualityOptions,
): AdaptiveMobileQualityState {
  const specs = detectMobileDeviceSpecs(options?.hints);
  const detectedInitialTier = resolveInitialAdaptiveQualityTier(specs);
  const initialTier: ThermalPresetId = isThermalPresetId(options?.initialTier)
    ? options.initialTier
    : detectedInitialTier;

  const mode: AdaptiveQualityMode = options?.mode === 'manual' ? 'manual' : 'auto';
  const profile = getAdaptiveQualityTierProfile(initialTier);
  const reducedMotion = options?.prefersReducedMotion === true;

  const rawDpr = specs.devicePixelRatio;
  const effectiveDpr = Math.min(profile.maxDpr, Math.max(profile.minDpr, rawDpr));

  return {
    schemaVersion: ADAPTIVE_MOBILE_QUALITY_SCHEMA_VERSION,
    mode,
    currentTier: initialTier,
    manualPresetId: initialTier,
    effectiveDpr,
    enableShadows: reducedMotion ? false : profile.enableShadows,
    shadowMapSize: profile.shadowMapSize,
    enableAntialias: profile.enableAntialias,
    particleMultiplier: reducedMotion ? 0.35 : profile.particleMultiplier,
    snowParticleMultiplier: reducedMotion ? 0.35 : profile.snowParticleMultiplier,
    fireflyMultiplier: reducedMotion ? 0.35 : profile.fireflyMultiplier,
    lodTier: profile.lodTier,
    consecutiveUnderBudgetFrames: 0,
    consecutiveOverBudgetFrames: 0,
    framesSinceLastTierChange: 0,
    rollingFrameTimeMs: profile.targetFrameTimeMs,
    smoothedFps: profile.targetFps,
    sampleCount: 0,
    totalTierChanges: 0,
    lastTierChangeReason: 'initial',
    prefersReducedMotion: reducedMotion,
    disposed: false,
  };
}

/**
 * Switches mode cleanly between 'auto' and 'manual' in-place.
 */
export function setAdaptiveQualityModeInPlace(
  state: AdaptiveMobileQualityState,
  mode: AdaptiveQualityMode,
  rawDevicePixelRatio?: number,
): void {
  if (!state || state.disposed) return;
  const safeMode: AdaptiveQualityMode = mode === 'manual' ? 'manual' : 'auto';
  if (state.mode === safeMode) return;

  state.mode = safeMode;
  state.consecutiveUnderBudgetFrames = 0;
  state.consecutiveOverBudgetFrames = 0;
  state.framesSinceLastTierChange = 0;

  if (safeMode === 'manual') {
    applyTierToStateInPlace(
      state,
      state.manualPresetId,
      'manual_switch',
      rawDevicePixelRatio,
    );
  }
}

/**
 * Manually locks the thermal preset and reflects it immediately in-place.
 */
export function setManualThermalPresetInPlace(
  state: AdaptiveMobileQualityState,
  presetId: ThermalPresetId,
  rawDevicePixelRatio?: number,
): void {
  if (!state || state.disposed || !isThermalPresetId(presetId)) return;
  state.manualPresetId = presetId;
  if (state.mode === 'manual' || state.currentTier !== presetId) {
    applyTierToStateInPlace(state, presetId, 'manual_switch', rawDevicePixelRatio);
  }
}

function applyTierToStateInPlace(
  state: AdaptiveMobileQualityState,
  nextTier: ThermalPresetId,
  reason: TierChangeReason,
  rawDevicePixelRatio?: number,
): void {
  const profile = getAdaptiveQualityTierProfile(nextTier);
  const rawDpr = sanitizePositiveFinite(
    rawDevicePixelRatio,
    typeof window !== 'undefined' ? window.devicePixelRatio : 1,
  );

  const reduced = state.prefersReducedMotion;
  state.currentTier = nextTier;
  state.effectiveDpr = Math.min(profile.maxDpr, Math.max(profile.minDpr, rawDpr));
  state.enableShadows = reduced ? false : profile.enableShadows;
  state.shadowMapSize = profile.shadowMapSize;
  state.enableAntialias = profile.enableAntialias;
  state.particleMultiplier = reduced ? 0.35 : profile.particleMultiplier;
  state.snowParticleMultiplier = reduced ? 0.35 : profile.snowParticleMultiplier;
  state.fireflyMultiplier = reduced ? 0.35 : profile.fireflyMultiplier;
  state.lodTier = profile.lodTier;
  state.lastTierChangeReason = reason;
  state.totalTierChanges += 1;
  state.framesSinceLastTierChange = 0;
  state.consecutiveOverBudgetFrames = 0;
  state.consecutiveUnderBudgetFrames = 0;
}

/**
 * 100% Zero-Allocation hot-loop frame stepper.
 * Mutates `state` in-place using live frame delta and GPU budget telemetry.
 * Returns `true` if a tier or DPR property changed this frame.
 */
export function stepAdaptiveMobileQualityInPlace(
  state: AdaptiveMobileQualityState,
  frameDeltaSec: number,
  budgetStatus?: TerraformingGpuBudgetStatus,
  rawDevicePixelRatio?: number,
): boolean {
  if (!state || state.disposed) {
    return false;
  }

  const safeDeltaSec = Math.min(0.25, Math.max(0.001, sanitizePositiveFinite(frameDeltaSec, 1 / 45)));
  const instantFrameTimeMs = safeDeltaSec * 1000;
  const instantFps = 1 / safeDeltaSec;

  state.sampleCount += 1;
  state.framesSinceLastTierChange += 1;

  if (state.sampleCount === 1) {
    state.rollingFrameTimeMs = instantFrameTimeMs;
    state.smoothedFps = instantFps;
  } else {
    state.rollingFrameTimeMs = state.rollingFrameTimeMs * 0.9 + instantFrameTimeMs * 0.1;
    state.smoothedFps = state.smoothedFps * 0.88 + instantFps * 0.12;
  }

  // If locked to manual, maintain manual preset parameters and return
  if (state.mode === 'manual') {
    if (state.currentTier !== state.manualPresetId) {
      applyTierToStateInPlace(
        state,
        state.manualPresetId,
        'manual_switch',
        rawDevicePixelRatio,
      );
      return true;
    }
    return false;
  }

  // --- Adaptive Mode with Hysteresis ---
  const currentTier = state.currentTier;
  const profile = getAdaptiveQualityTierProfile(currentTier);
  const isEmergencyOverBudget = budgetStatus === 'over_budget';
  const isFrameDropped =
    instantFrameTimeMs > profile.downscaleThresholdMs ||
    state.rollingFrameTimeMs > profile.downscaleThresholdMs;

  let tierChanged = false;

  if (isEmergencyOverBudget || isFrameDropped) {
    state.consecutiveOverBudgetFrames += 1;
    state.consecutiveUnderBudgetFrames = 0;

    const thresholdNeeded = isEmergencyOverBudget
      ? EMERGENCY_DOWNGRADE_FRAMES
      : DOWNGRADE_CONFIRMATION_FRAMES;

    if (state.consecutiveOverBudgetFrames >= thresholdNeeded) {
      // Step down one tier
      if (currentTier === 'high_quality') {
        applyTierToStateInPlace(
          state,
          'balanced',
          isEmergencyOverBudget ? 'emergency_budget' : 'downgrade_frame_drop',
          rawDevicePixelRatio,
        );
        tierChanged = true;
      } else if (currentTier === 'balanced') {
        applyTierToStateInPlace(
          state,
          'ultra_cool',
          isEmergencyOverBudget ? 'emergency_budget' : 'downgrade_frame_drop',
          rawDevicePixelRatio,
        );
        tierChanged = true;
      } else {
        // Already at ultra_cool: emergency fine-grained DPR reduction down to 0.75
        const rawDpr = sanitizePositiveFinite(
          rawDevicePixelRatio,
          typeof window !== 'undefined' ? window.devicePixelRatio : 1,
        );
        if (state.effectiveDpr > 0.75) {
          const nextDpr = Math.max(0.75, Number((state.effectiveDpr - 0.1).toFixed(2)));
          if (nextDpr !== state.effectiveDpr) {
            state.effectiveDpr = nextDpr;
            tierChanged = true;
          }
        }
        state.consecutiveOverBudgetFrames = 0;
      }
    }
  } else {
    // Under budget or optimal
    const isUnderBudget =
      budgetStatus === 'optimal' &&
      state.rollingFrameTimeMs < profile.upscaleThresholdMs &&
      instantFrameTimeMs < profile.upscaleThresholdMs;

    if (isUnderBudget) {
      state.consecutiveUnderBudgetFrames += 1;
      state.consecutiveOverBudgetFrames = 0;

      // Hysteresis: only upgrade after sustained headroom AND cooldown passed
      if (
        state.consecutiveUnderBudgetFrames >= UPGRADE_CONFIRMATION_FRAMES &&
        state.framesSinceLastTierChange >= TIER_SWITCH_COOLDOWN_FRAMES
      ) {
        if (currentTier === 'ultra_cool') {
          applyTierToStateInPlace(
            state,
            'balanced',
            'upgrade_headroom',
            rawDevicePixelRatio,
          );
          tierChanged = true;
        } else if (currentTier === 'balanced') {
          applyTierToStateInPlace(
            state,
            'high_quality',
            'upgrade_headroom',
            rawDevicePixelRatio,
          );
          tierChanged = true;
        } else {
          // Already at top tier: ensure effective DPR is restored to max
          const rawDpr = sanitizePositiveFinite(
            rawDevicePixelRatio,
            typeof window !== 'undefined' ? window.devicePixelRatio : 1,
          );
          const maxDpr = Math.min(profile.maxDpr, rawDpr);
          if (state.effectiveDpr < maxDpr) {
            state.effectiveDpr = maxDpr;
            tierChanged = true;
          }
          state.consecutiveUnderBudgetFrames = 0;
        }
      }
    } else {
      // Middle steady-state: gently decay hysteresis counters
      if (state.consecutiveOverBudgetFrames > 0) {
        state.consecutiveOverBudgetFrames -= 1;
      }
      if (state.consecutiveUnderBudgetFrames > 0) {
        state.consecutiveUnderBudgetFrames -= 1;
      }
    }
  }

  return tierChanged;
}

/**
 * Samples a UI-ready immutable summary snapshot (call on UI polling, never in useFrame).
 */
export function sampleAdaptiveMobileQualitySummary(
  state: AdaptiveMobileQualityState,
): AdaptiveMobileQualitySummary {
  if (!state) {
    const fallbackProfile = ADAPTIVE_QUALITY_TIER_PROFILES.balanced;
    return {
      schemaVersion: ADAPTIVE_MOBILE_QUALITY_SCHEMA_VERSION,
      mode: 'auto',
      modeFa: 'خودکار',
      currentTier: 'balanced',
      currentTierFa: fallbackProfile.labelFa,
      manualPresetId: 'balanced',
      manualPresetFa: fallbackProfile.labelFa,
      effectiveDpr: fallbackProfile.maxDpr,
      effectiveDprText: fallbackProfile.maxDpr.toLocaleString('fa-IR'),
      enableShadows: fallbackProfile.enableShadows,
      shadowMapSize: fallbackProfile.shadowMapSize,
      particleMultiplier: fallbackProfile.particleMultiplier,
      snowParticleMultiplier: fallbackProfile.snowParticleMultiplier,
      fireflyMultiplier: fallbackProfile.fireflyMultiplier,
      lodTier: fallbackProfile.lodTier,
      lodLabelFa: fallbackProfile.lodLabelFa,
      targetFps: fallbackProfile.targetFps,
      smoothedFps: fallbackProfile.targetFps,
      rollingFrameTimeMs: fallbackProfile.targetFrameTimeMs,
      totalTierChanges: 0,
      lastTierChangeReason: 'initial',
      lastTierChangeReasonFa: 'آغاز اولیه',
      prefersReducedMotion: false,
    };
  }

  const currentProfile = getAdaptiveQualityTierProfile(state.currentTier);
  const manualProfile = getAdaptiveQualityTierProfile(state.manualPresetId);

  const reasonMap: Record<TierChangeReason, string> = {
    initial: 'آغاز اولیه',
    downgrade_frame_drop: 'کاهش به‌دلیل افت فریم',
    emergency_budget: 'کاهش اضطراری بودجه GPU',
    upgrade_headroom: 'افزایش کیفیت به‌دلیل روانی پردازش',
    manual_switch: 'تنظیم دستی کاربر',
    reduced_motion_clamp: 'محدودیت کاهش حرکت',
  };

  return {
    schemaVersion: ADAPTIVE_MOBILE_QUALITY_SCHEMA_VERSION,
    mode: state.mode,
    modeFa: state.mode === 'auto' ? 'خودکار' : 'دستی',
    currentTier: state.currentTier,
    currentTierFa: currentProfile.labelFa,
    manualPresetId: state.manualPresetId,
    manualPresetFa: manualProfile.labelFa,
    effectiveDpr: state.effectiveDpr,
    effectiveDprText: state.effectiveDpr.toLocaleString('fa-IR', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 2,
    }),
    enableShadows: state.enableShadows,
    shadowMapSize: state.shadowMapSize,
    particleMultiplier: state.particleMultiplier,
    snowParticleMultiplier: state.snowParticleMultiplier,
    fireflyMultiplier: state.fireflyMultiplier,
    lodTier: state.lodTier,
    lodLabelFa: currentProfile.lodLabelFa,
    targetFps: currentProfile.targetFps,
    smoothedFps: Math.min(120, Math.max(1, Math.round(state.smoothedFps))),
    rollingFrameTimeMs: Number(state.rollingFrameTimeMs.toFixed(1)),
    totalTierChanges: state.totalTierChanges,
    lastTierChangeReason: state.lastTierChangeReason,
    lastTierChangeReasonFa: reasonMap[state.lastTierChangeReason] ?? 'ثابت',
    prefersReducedMotion: state.prefersReducedMotion,
  };
}

/**
 * Serializes preferences into a backward-compatible schemaVersion: 2 structure.
 */
export function serializeAdaptiveMobileQualityPreferences(
  state: AdaptiveMobileQualityState,
): AdaptiveMobileQualityPersistedPrefsV2 {
  return {
    schemaVersion: ADAPTIVE_MOBILE_QUALITY_SCHEMA_VERSION,
    mode: state?.mode === 'manual' ? 'manual' : 'auto',
    manualPresetId: isThermalPresetId(state?.manualPresetId)
      ? state.manualPresetId
      : 'balanced',
    lastAdaptedTier: isThermalPresetId(state?.currentTier)
      ? state.currentTier
      : undefined,
    lastEffectiveDpr: sanitizePositiveFinite(state?.effectiveDpr, 1.0),
  };
}

/**
 * Safely hydrates preferences with defensive fallbacks and device detection.
 */
export function deserializeAdaptiveMobileQualityPreferences(
  raw: unknown,
  hints?: Partial<DeviceThermalHints>,
): AdaptiveMobileQualityPersistedPrefsV2 {
  const fallbackTier = resolveInitialAdaptiveQualityTier(hints);

  if (!raw || typeof raw !== 'object') {
    return {
      schemaVersion: ADAPTIVE_MOBILE_QUALITY_SCHEMA_VERSION,
      mode: 'auto',
      manualPresetId: fallbackTier,
    };
  }

  const record = raw as Record<string, unknown>;
  const mode: AdaptiveQualityMode = record.mode === 'manual' ? 'manual' : 'auto';
  const manualPresetId: ThermalPresetId = isThermalPresetId(record.manualPresetId)
    ? record.manualPresetId
    : fallbackTier;
  const lastAdaptedTier: ThermalPresetId | undefined = isThermalPresetId(
    record.lastAdaptedTier,
  )
    ? record.lastAdaptedTier
    : undefined;
  const lastEffectiveDpr =
    typeof record.lastEffectiveDpr === 'number' && Number.isFinite(record.lastEffectiveDpr)
      ? record.lastEffectiveDpr
      : undefined;

  return {
    schemaVersion: ADAPTIVE_MOBILE_QUALITY_SCHEMA_VERSION,
    mode,
    manualPresetId,
    lastAdaptedTier,
    lastEffectiveDpr,
  };
}

/**
 * Loads persisted quality preferences from localStorage with SSR/privacy safety.
 */
export function loadSavedAdaptiveQualityPreferences(): AdaptiveMobileQualityPersistedPrefsV2 | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    const raw = window.localStorage.getItem(ADAPTIVE_MOBILE_QUALITY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return deserializeAdaptiveMobileQualityPreferences(parsed);
  } catch {
    return null;
  }
}

/**
 * Saves quality preferences to localStorage with SSR/privacy safety.
 */
export function saveAdaptiveQualityPreferences(
  prefs: AdaptiveMobileQualityPersistedPrefsV2,
): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }
    window.localStorage.setItem(
      ADAPTIVE_MOBILE_QUALITY_STORAGE_KEY,
      JSON.stringify(prefs),
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Deterministically disposes and marks state as inactive.
 */
export function disposeAdaptiveMobileQualityState(
  state: AdaptiveMobileQualityState | null | undefined,
): void {
  if (!state) return;
  state.consecutiveUnderBudgetFrames = 0;
  state.consecutiveOverBudgetFrames = 0;
  state.framesSinceLastTierChange = 0;
  state.disposed = true;
}
