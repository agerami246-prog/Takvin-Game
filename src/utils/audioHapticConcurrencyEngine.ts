/**
 * Phase 28 — Audio Concurrency Limiting, Volume/Ducking Control & Unified
 * Mobile Haptic Optimization (Wave 6).
 *
 * Pure, deterministic, SSR/test-safe audio concurrency & unified haptic
 * coordinator with zero side effects on import and zero mandatory
 * `AudioContext` / `window` / `navigator` dependencies.
 */
import {
  DEFAULT_HAPTIC_MIN_GAP_MS,
  createHapticCooldownState,
  shouldTriggerHapticInPlace,
  triggerSafeHaptic,
  type HapticCooldownState,
  type HapticPatternId,
} from './mobileFeedbackTooltipEngine';
import {
  THERMAL_PROFILE_CHANGE_EVENT,
  resolveInitialThermalProfile,
} from './planetThermalRuntimeBridge';
import {
  isThermalPresetId,
  type ThermalPresetId,
} from './thermalPerformanceEngine';

export type AudioChannelKind = 'sfx' | 'ui' | 'combat' | 'ambient';

export interface AudioThermalPolicy {
  readonly maxConcurrentVoices: number;
  readonly maxSameSoundVoices: number;
  readonly perSoundCooldownMs: number;
  readonly allowAmbientLayer: boolean;
  readonly allowHaptics: boolean;
}

export interface AudioVolumeSettings {
  readonly master: number;
  readonly sfx: number;
  readonly ui: number;
  readonly combat: number;
  readonly ambient: number;
  readonly muted: boolean;
  readonly hapticsEnabled: boolean;
}

export interface ActiveAudioVoiceSlot {
  active: boolean;
  id: number;
  soundId: string;
  channel: AudioChannelKind;
  startedAtMs: number;
  endsAtMs: number;
  priority: number;
  gain: number;
}

export type AudioPlaybackReasonCode =
  | 'OK'
  | 'MUTED'
  | 'COOLDOWN_THROTTLED'
  | 'CONCURRENCY_FULL'
  | 'AMBIENT_DISABLED_THERMAL'
  | 'INVALID_SOUND_ID';

export interface AudioPlaybackDecision {
  readonly allowed: boolean;
  readonly effectiveGain: number;
  readonly evictedVoiceId: number | null;
  readonly hapticTriggered: boolean;
  readonly reasonCode: AudioPlaybackReasonCode;
}

export interface AudioPlaybackRequest {
  readonly soundId: string;
  readonly channel: AudioChannelKind;
  readonly durationMs: number;
  readonly nowMs: number;
  readonly priority?: number;
  readonly hapticPattern?: HapticPatternId;
  readonly reducedMotion?: boolean;
}

export interface AudioConcurrencyStats {
  readonly activeVoices: number;
  readonly allowedCount: number;
  readonly throttledCount: number;
  readonly evictedCount: number;
}

export interface AudioHapticConcurrencyControllerOptions {
  readonly presetId?: ThermalPresetId;
  readonly settings?: Partial<AudioVolumeSettings>;
  readonly maxPoolSlots?: number;
}

export interface AudioHapticConcurrencyController {
  requestPlayback(options: AudioPlaybackRequest): AudioPlaybackDecision;
  setThermalPreset(presetId?: ThermalPresetId): AudioThermalPolicy;
  getThermalPolicy(): AudioThermalPolicy;
  getThermalPresetId(): ThermalPresetId;
  updateSettings(patch?: Partial<AudioVolumeSettings> | null): AudioVolumeSettings;
  getSettings(): AudioVolumeSettings;
  getStats(nowMs?: number): AudioConcurrencyStats;
  reset(): void;
}

const DEFAULT_POOL_SLOTS = 16;
const MIN_POOL_SLOTS = 1;
const MAX_POOL_SLOTS = 64;
const DEFAULT_VOICE_DURATION_MS = 120;
const MAX_VOICE_DURATION_MS = 60000;
const MAX_COOLDOWN_HISTORY_ENTRIES = 256;

export const DEFAULT_AUDIO_VOLUME_SETTINGS: AudioVolumeSettings = Object.freeze({
  master: 0.8,
  sfx: 0.85,
  ui: 0.75,
  combat: 0.85,
  ambient: 0.45,
  muted: false,
  hapticsEnabled: true,
});

const AUDIO_THERMAL_POLICIES: Readonly<Record<ThermalPresetId, AudioThermalPolicy>> = Object.freeze({
  ultra_cool: Object.freeze({
    maxConcurrentVoices: 4,
    maxSameSoundVoices: 1,
    perSoundCooldownMs: 95,
    allowAmbientLayer: false,
    allowHaptics: true,
  }),
  balanced: Object.freeze({
    maxConcurrentVoices: 8,
    maxSameSoundVoices: 2,
    perSoundCooldownMs: 65,
    allowAmbientLayer: true,
    allowHaptics: true,
  }),
  high_quality: Object.freeze({
    maxConcurrentVoices: 14,
    maxSameSoundVoices: 3,
    perSoundCooldownMs: 45,
    allowAmbientLayer: true,
    allowHaptics: true,
  }),
});

function isAudioChannelKind(value: unknown): value is AudioChannelKind {
  return value === 'sfx' || value === 'ui' || value === 'combat' || value === 'ambient';
}

function clampUnitFinite(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const clamped = Math.min(1, Math.max(0, value));
  return Object.is(clamped, -0) ? 0 : clamped;
}

function sanitizeTimestampMs(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const nonNegative = Math.max(0, value);
  return Object.is(nonNegative, -0) ? 0 : nonNegative;
}

/**
 * Resolves the thermal audio & haptic concurrency policy for a given preset,
 * defaulting safely to `'balanced'`.
 */
export function resolveAudioThermalPolicy(presetId?: ThermalPresetId): AudioThermalPolicy {
  if (isThermalPresetId(presetId)) {
    return AUDIO_THERMAL_POLICIES[presetId];
  }
  return AUDIO_THERMAL_POLICIES.balanced;
}

/**
 * Sanitizes audio volume sliders and flags, clamping all channel sliders into `[0, 1]`
 * with finite defaults when missing or non-finite.
 */
export function sanitizeAudioVolumeSettings(
  input?: Partial<AudioVolumeSettings> | null,
): AudioVolumeSettings {
  const source = input ?? {};
  return {
    master: clampUnitFinite(source.master, DEFAULT_AUDIO_VOLUME_SETTINGS.master),
    sfx: clampUnitFinite(source.sfx, DEFAULT_AUDIO_VOLUME_SETTINGS.sfx),
    ui: clampUnitFinite(source.ui, DEFAULT_AUDIO_VOLUME_SETTINGS.ui),
    combat: clampUnitFinite(source.combat, DEFAULT_AUDIO_VOLUME_SETTINGS.combat),
    ambient: clampUnitFinite(source.ambient, DEFAULT_AUDIO_VOLUME_SETTINGS.ambient),
    muted: typeof source.muted === 'boolean' ? source.muted : DEFAULT_AUDIO_VOLUME_SETTINGS.muted,
    hapticsEnabled:
      typeof source.hapticsEnabled === 'boolean'
        ? source.hapticsEnabled
        : DEFAULT_AUDIO_VOLUME_SETTINGS.hapticsEnabled,
  };
}

/**
 * Computes effective channel gain in `[0, 1]` with gentle sqrt-based automatic
 * voice ducking so overlapping combat/UI triggers never clip mobile speakers.
 */
export function computeEffectiveChannelGain(
  settings: AudioVolumeSettings,
  channel: AudioChannelKind,
  activeVoiceCount: number,
): number {
  const safeSettings = sanitizeAudioVolumeSettings(settings);
  if (safeSettings.muted) {
    return 0;
  }

  let channelVolume = safeSettings.sfx;
  if (channel === 'ui') {
    channelVolume = safeSettings.ui;
  } else if (channel === 'combat') {
    channelVolume = safeSettings.combat;
  } else if (channel === 'ambient') {
    channelVolume = safeSettings.ambient;
  }

  const safeActiveCount =
    typeof activeVoiceCount === 'number' && Number.isFinite(activeVoiceCount)
      ? Math.max(0, activeVoiceCount)
      : 0;

  const rawDucking = 1 / Math.sqrt(Math.max(1, safeActiveCount * 0.5));
  const duckFactor = Number.isFinite(rawDucking) ? Math.min(1, Math.max(0, rawDucking)) : 1;
  const effectiveGain = safeSettings.master * channelVolume * duckFactor;

  if (!Number.isFinite(effectiveGain) || effectiveGain <= 0) {
    return 0;
  }
  const clamped = Math.min(1, Math.max(0, effectiveGain));
  return Object.is(clamped, -0) ? 0 : clamped;
}

/**
 * Creates a deterministic, zero-allocation-per-call audio concurrency and
 * unified mobile haptic controller backed by a pre-allocated voice slot pool.
 */
export function createAudioHapticConcurrencyController(
  options?: AudioHapticConcurrencyControllerOptions,
): AudioHapticConcurrencyController {
  let currentPresetId: ThermalPresetId = isThermalPresetId(options?.presetId)
    ? options.presetId
    : 'balanced';
  let currentPolicy: AudioThermalPolicy = resolveAudioThermalPolicy(currentPresetId);
  let currentSettings: AudioVolumeSettings = sanitizeAudioVolumeSettings(options?.settings);

  const rawMaxPool = options?.maxPoolSlots;
  const poolCapacity =
    typeof rawMaxPool === 'number' && Number.isFinite(rawMaxPool)
      ? Math.min(MAX_POOL_SLOTS, Math.max(MIN_POOL_SLOTS, Math.floor(rawMaxPool)))
      : DEFAULT_POOL_SLOTS;

  const pool: ActiveAudioVoiceSlot[] = new Array<ActiveAudioVoiceSlot>(poolCapacity);
  for (let i = 0; i < poolCapacity; i += 1) {
    pool[i] = {
      active: false,
      id: 0,
      soundId: '',
      channel: 'sfx',
      startedAtMs: 0,
      endsAtMs: 0,
      priority: 0,
      gain: 0,
    };
  }

  const hapticCooldownState: HapticCooldownState = createHapticCooldownState();
  const lastPlayedBySound = new Map<string, number>();

  let nextVoiceId = 1;
  let allowedCount = 0;
  let throttledCount = 0;
  let evictedCount = 0;

  function expireVoicesInPlace(safeNowMs: number): void {
    for (let i = 0; i < pool.length; i += 1) {
      const slot = pool[i];
      if (slot.active && slot.endsAtMs <= safeNowMs) {
        slot.active = false;
      }
    }
  }

  function findLowestPriorityOldestActiveSlotIndex(): number {
    let victimIdx = -1;
    for (let i = 0; i < pool.length; i += 1) {
      const slot = pool[i];
      if (!slot.active) continue;
      if (victimIdx === -1) {
        victimIdx = i;
        continue;
      }
      const best = pool[victimIdx];
      if (
        slot.priority < best.priority ||
        (slot.priority === best.priority &&
          (slot.startedAtMs < best.startedAtMs ||
            (slot.startedAtMs === best.startedAtMs && slot.id < best.id)))
      ) {
        victimIdx = i;
      }
    }
    return victimIdx;
  }

  function recordSoundTimestamp(soundId: string, safeNowMs: number): void {
    if (!lastPlayedBySound.has(soundId) && lastPlayedBySound.size >= MAX_COOLDOWN_HISTORY_ENTRIES) {
      const oldestKey = lastPlayedBySound.keys().next().value;
      if (oldestKey !== undefined) {
        lastPlayedBySound.delete(oldestKey);
      }
    }
    lastPlayedBySound.set(soundId, safeNowMs);
  }

  function requestPlayback(request: AudioPlaybackRequest): AudioPlaybackDecision {
    const safeNowMs = sanitizeTimestampMs(request?.nowMs, 0);
    expireVoicesInPlace(safeNowMs);

    const normalizedSoundId =
      typeof request?.soundId === 'string' ? request.soundId.trim() : '';
    if (normalizedSoundId.length === 0) {
      throttledCount += 1;
      return {
        allowed: false,
        effectiveGain: 0,
        evictedVoiceId: null,
        hapticTriggered: false,
        reasonCode: 'INVALID_SOUND_ID',
      };
    }

    if (currentSettings.muted) {
      throttledCount += 1;
      return {
        allowed: false,
        effectiveGain: 0,
        evictedVoiceId: null,
        hapticTriggered: false,
        reasonCode: 'MUTED',
      };
    }

    const safeChannel: AudioChannelKind = isAudioChannelKind(request?.channel)
      ? request.channel
      : 'sfx';

    if (safeChannel === 'ambient' && !currentPolicy.allowAmbientLayer) {
      throttledCount += 1;
      return {
        allowed: false,
        effectiveGain: 0,
        evictedVoiceId: null,
        hapticTriggered: false,
        reasonCode: 'AMBIENT_DISABLED_THERMAL',
      };
    }

    const prevPlayedAt = lastPlayedBySound.get(normalizedSoundId);
    if (
      prevPlayedAt !== undefined &&
      safeNowMs >= prevPlayedAt &&
      safeNowMs - prevPlayedAt < currentPolicy.perSoundCooldownMs
    ) {
      throttledCount += 1;
      return {
        allowed: false,
        effectiveGain: 0,
        evictedVoiceId: null,
        hapticTriggered: false,
        reasonCode: 'COOLDOWN_THROTTLED',
      };
    }

    let activeCount = 0;
    let sameSoundCount = 0;
    let freeSlotIdx = -1;
    let victimIdx = -1;

    for (let i = 0; i < pool.length; i += 1) {
      const slot = pool[i];
      if (!slot.active) {
        if (freeSlotIdx === -1) {
          freeSlotIdx = i;
        }
        continue;
      }

      activeCount += 1;
      if (slot.soundId === normalizedSoundId) {
        sameSoundCount += 1;
      }

      if (victimIdx === -1) {
        victimIdx = i;
      } else {
        const best = pool[victimIdx];
        if (
          slot.priority < best.priority ||
          (slot.priority === best.priority &&
            (slot.startedAtMs < best.startedAtMs ||
              (slot.startedAtMs === best.startedAtMs && slot.id < best.id)))
        ) {
          victimIdx = i;
        }
      }
    }

    if (sameSoundCount >= currentPolicy.maxSameSoundVoices) {
      throttledCount += 1;
      return {
        allowed: false,
        effectiveGain: 0,
        evictedVoiceId: null,
        hapticTriggered: false,
        reasonCode: 'COOLDOWN_THROTTLED',
      };
    }

    const safePriority =
      typeof request?.priority === 'number' && Number.isFinite(request.priority)
        ? request.priority
        : 0;

    const effectiveCap = Math.min(currentPolicy.maxConcurrentVoices, pool.length);
    let targetSlotIdx = freeSlotIdx;
    let evictedVoiceId: number | null = null;
    let projectedActiveCount = activeCount + 1;

    if (activeCount >= effectiveCap || targetSlotIdx === -1) {
      if (victimIdx !== -1 && safePriority > pool[victimIdx].priority) {
        evictedVoiceId = pool[victimIdx].id;
        targetSlotIdx = victimIdx;
        evictedCount += 1;
        projectedActiveCount = activeCount;
      } else {
        throttledCount += 1;
        return {
          allowed: false,
          effectiveGain: 0,
          evictedVoiceId: null,
          hapticTriggered: false,
          reasonCode: 'CONCURRENCY_FULL',
        };
      }
    }

    const rawDuration = request?.durationMs;
    const safeDurationMs =
      typeof rawDuration === 'number' && Number.isFinite(rawDuration) && rawDuration > 0
        ? Math.min(MAX_VOICE_DURATION_MS, Math.max(1, rawDuration))
        : DEFAULT_VOICE_DURATION_MS;

    const effectiveGain = computeEffectiveChannelGain(
      currentSettings,
      safeChannel,
      projectedActiveCount,
    );

    const slot = pool[targetSlotIdx];
    slot.active = true;
    slot.id = nextVoiceId;
    nextVoiceId += 1;
    slot.soundId = normalizedSoundId;
    slot.channel = safeChannel;
    slot.startedAtMs = safeNowMs;
    slot.endsAtMs = safeNowMs + safeDurationMs;
    slot.priority = safePriority;
    slot.gain = effectiveGain;

    recordSoundTimestamp(normalizedSoundId, safeNowMs);
    allowedCount += 1;

    let hapticTriggered = false;
    if (
      request.hapticPattern !== undefined &&
      currentPolicy.allowHaptics &&
      currentSettings.hapticsEnabled &&
      request.reducedMotion !== true
    ) {
      const hapticGapMs = Math.max(
        DEFAULT_HAPTIC_MIN_GAP_MS,
        currentPolicy.perSoundCooldownMs,
      );
      const canFireHaptic = shouldTriggerHapticInPlace(
        hapticCooldownState,
        safeNowMs,
        hapticGapMs,
        true,
      );
      if (canFireHaptic) {
        hapticTriggered = triggerSafeHaptic(request.hapticPattern, {
          enabled: true,
          reducedMotion: false,
        });
      }
    }

    return {
      allowed: true,
      effectiveGain,
      evictedVoiceId,
      hapticTriggered,
      reasonCode: 'OK',
    };
  }

  function setThermalPreset(presetId?: ThermalPresetId): AudioThermalPolicy {
    currentPresetId = isThermalPresetId(presetId) ? presetId : 'balanced';
    currentPolicy = resolveAudioThermalPolicy(currentPresetId);

    if (!currentPolicy.allowAmbientLayer) {
      for (let i = 0; i < pool.length; i += 1) {
        const slot = pool[i];
        if (slot.active && slot.channel === 'ambient') {
          slot.active = false;
          evictedCount += 1;
        }
      }
    }

    const effectiveCap = Math.min(currentPolicy.maxConcurrentVoices, pool.length);
    let activeCount = 0;
    for (let i = 0; i < pool.length; i += 1) {
      if (pool[i].active) activeCount += 1;
    }

    while (activeCount > effectiveCap) {
      const victimIdx = findLowestPriorityOldestActiveSlotIndex();
      if (victimIdx === -1) break;
      pool[victimIdx].active = false;
      activeCount -= 1;
      evictedCount += 1;
    }

    return currentPolicy;
  }

  function updateSettings(patch?: Partial<AudioVolumeSettings> | null): AudioVolumeSettings {
    if (!patch) {
      return { ...currentSettings };
    }
    currentSettings = sanitizeAudioVolumeSettings({
      ...currentSettings,
      ...patch,
    });
    return { ...currentSettings };
  }

  function getStats(nowMs?: number): AudioConcurrencyStats {
    if (typeof nowMs === 'number' && Number.isFinite(nowMs)) {
      expireVoicesInPlace(sanitizeTimestampMs(nowMs, 0));
    }

    let activeVoices = 0;
    for (let i = 0; i < pool.length; i += 1) {
      if (pool[i].active) {
        activeVoices += 1;
      }
    }

    return {
      activeVoices,
      allowedCount,
      throttledCount,
      evictedCount,
    };
  }

  function reset(): void {
    for (let i = 0; i < pool.length; i += 1) {
      const slot = pool[i];
      slot.active = false;
      slot.id = 0;
      slot.soundId = '';
      slot.channel = 'sfx';
      slot.startedAtMs = 0;
      slot.endsAtMs = 0;
      slot.priority = 0;
      slot.gain = 0;
    }
    lastPlayedBySound.clear();
    hapticCooldownState.lastTriggeredAtMs = 0;
    hapticCooldownState.triggeredCount = 0;
    hapticCooldownState.suppressedCount = 0;
    nextVoiceId = 1;
    allowedCount = 0;
    throttledCount = 0;
    evictedCount = 0;
  }

  return {
    requestPlayback,
    setThermalPreset,
    getThermalPolicy: () => currentPolicy,
    getThermalPresetId: () => currentPresetId,
    updateSettings,
    getSettings: () => ({ ...currentSettings }),
    getStats,
    reset,
  };
}

let sharedAudioHapticController: AudioHapticConcurrencyController | null = null;
let sharedThermalListenerAttached = false;

/**
 * Lazily returns the shared singleton coordinator for Web Audio SFX & mobile
 * haptics, syncing the active thermal preset only when invoked in runtime
 * (zero side effects on module import).
 */
export function getSharedAudioHapticController(): AudioHapticConcurrencyController {
  if (!sharedAudioHapticController) {
    const initialPresetId = resolveInitialThermalProfile().presetId;
    sharedAudioHapticController = createAudioHapticConcurrencyController({
      presetId: initialPresetId,
    });
  }

  if (
    !sharedThermalListenerAttached &&
    typeof window !== 'undefined' &&
    typeof window.addEventListener === 'function'
  ) {
    sharedThermalListenerAttached = true;
    try {
      window.addEventListener(THERMAL_PROFILE_CHANGE_EVENT, (event: Event) => {
        const detail = (event as CustomEvent<ThermalPresetId>).detail;
        sharedAudioHapticController?.setThermalPreset(detail);
      });
    } catch {
      sharedThermalListenerAttached = false;
    }
  }

  return sharedAudioHapticController;
}
