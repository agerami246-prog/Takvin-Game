import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_AUDIO_VOLUME_SETTINGS,
  computeEffectiveChannelGain,
  createAudioHapticConcurrencyController,
  resolveAudioThermalPolicy,
  sanitizeAudioVolumeSettings,
} from '../audioHapticConcurrencyEngine';

describe('audioHapticConcurrencyEngine', () => {
  const originalNavigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalNavigatorDescriptor) {
      Object.defineProperty(globalThis, 'navigator', originalNavigatorDescriptor);
    } else {
      Reflect.deleteProperty(globalThis, 'navigator');
    }
  });

  describe('resolveAudioThermalPolicy', () => {
    it('scales concurrency and cooldowns strictly across thermal presets and disables ambient on ultra_cool', () => {
      const ultraCool = resolveAudioThermalPolicy('ultra_cool');
      const balanced = resolveAudioThermalPolicy('balanced');
      const highQuality = resolveAudioThermalPolicy('high_quality');

      expect(ultraCool).toEqual({
        maxConcurrentVoices: 4,
        maxSameSoundVoices: 1,
        perSoundCooldownMs: 95,
        allowAmbientLayer: false,
        allowHaptics: true,
      });
      expect(balanced).toEqual({
        maxConcurrentVoices: 8,
        maxSameSoundVoices: 2,
        perSoundCooldownMs: 65,
        allowAmbientLayer: true,
        allowHaptics: true,
      });
      expect(highQuality).toEqual({
        maxConcurrentVoices: 14,
        maxSameSoundVoices: 3,
        perSoundCooldownMs: 45,
        allowAmbientLayer: true,
        allowHaptics: true,
      });

      expect(ultraCool.maxConcurrentVoices).toBeLessThan(balanced.maxConcurrentVoices);
      expect(balanced.maxConcurrentVoices).toBeLessThan(highQuality.maxConcurrentVoices);
      expect(ultraCool.maxSameSoundVoices).toBeLessThan(balanced.maxSameSoundVoices);
      expect(balanced.maxSameSoundVoices).toBeLessThan(highQuality.maxSameSoundVoices);
      expect(ultraCool.perSoundCooldownMs).toBeGreaterThan(balanced.perSoundCooldownMs);
      expect(balanced.perSoundCooldownMs).toBeGreaterThan(highQuality.perSoundCooldownMs);
      expect(ultraCool.allowAmbientLayer).toBe(false);
      expect(balanced.allowAmbientLayer).toBe(true);
      expect(highQuality.allowAmbientLayer).toBe(true);

      // Falls back safely to balanced for undefined or unknown presets
      expect(resolveAudioThermalPolicy(undefined)).toEqual(balanced);
      expect(resolveAudioThermalPolicy('invalid' as never)).toEqual(balanced);
    });
  });

  describe('sanitizeAudioVolumeSettings and computeEffectiveChannelGain', () => {
    it('clamps non-finite, negative, and >1 slider values safely with finite defaults', () => {
      expect(sanitizeAudioVolumeSettings()).toEqual(DEFAULT_AUDIO_VOLUME_SETTINGS);
      expect(sanitizeAudioVolumeSettings(null)).toEqual(DEFAULT_AUDIO_VOLUME_SETTINGS);

      const sanitized = sanitizeAudioVolumeSettings({
        master: 1.8,
        sfx: -0.4,
        ui: Number.NaN,
        combat: Number.POSITIVE_INFINITY,
        ambient: Number.NEGATIVE_INFINITY,
        muted: true,
        hapticsEnabled: false,
      });

      expect(sanitized).toEqual({
        master: 1,
        sfx: 0,
        ui: DEFAULT_AUDIO_VOLUME_SETTINGS.ui,
        combat: DEFAULT_AUDIO_VOLUME_SETTINGS.combat,
        ambient: DEFAULT_AUDIO_VOLUME_SETTINGS.ambient,
        muted: true,
        hapticsEnabled: false,
      });
    });

    it('returns 0 when muted and applies gentle sqrt ducking as activeVoiceCount grows', () => {
      const mutedSettings = sanitizeAudioVolumeSettings({
        master: 1,
        combat: 1,
        muted: true,
      });
      expect(computeEffectiveChannelGain(mutedSettings, 'combat', 1)).toBe(0);
      expect(computeEffectiveChannelGain(mutedSettings, 'ui', 0)).toBe(0);

      const activeSettings = sanitizeAudioVolumeSettings({
        master: 0.8,
        sfx: 0.85,
        ui: 0.75,
        combat: 0.85,
        ambient: 0.45,
        muted: false,
      });

      const gain1 = computeEffectiveChannelGain(activeSettings, 'combat', 1);
      const gain2 = computeEffectiveChannelGain(activeSettings, 'combat', 2);
      const gain4 = computeEffectiveChannelGain(activeSettings, 'combat', 4);
      const gain8 = computeEffectiveChannelGain(activeSettings, 'combat', 8);

      expect(gain1).toBeCloseTo(0.8 * 0.85, 6);
      expect(gain2).toBeCloseTo(0.8 * 0.85, 6);
      expect(gain4).toBeCloseTo(0.8 * 0.85 * (1 / Math.sqrt(2)), 6);
      expect(gain8).toBeCloseTo(0.8 * 0.85 * 0.5, 6);
      expect(gain4).toBeLessThan(gain2);
      expect(gain8).toBeLessThan(gain4);
      expect(gain8).toBeGreaterThan(0);

      // Non-finite activeVoiceCount degrades safely without NaN
      const nanCountGain = computeEffectiveChannelGain(activeSettings, 'ui', Number.NaN);
      expect(Number.isFinite(nanCountGain)).toBe(true);
      expect(nanCountGain).toBeCloseTo(0.8 * 0.75, 6);
    });
  });

  describe('createAudioHapticConcurrencyController', () => {
    it('rejects blank soundIds, muted state, and ambient channel under ultra_cool', () => {
      const controller = createAudioHapticConcurrencyController({ presetId: 'ultra_cool' });

      const blank = controller.requestPlayback({
        soundId: '   ',
        channel: 'ui',
        durationMs: 80,
        nowMs: 100,
      });
      expect(blank).toEqual({
        allowed: false,
        effectiveGain: 0,
        evictedVoiceId: null,
        hapticTriggered: false,
        reasonCode: 'INVALID_SOUND_ID',
      });

      const ambientBlocked = controller.requestPlayback({
        soundId: 'wind_loop',
        channel: 'ambient',
        durationMs: 1000,
        nowMs: 120,
      });
      expect(ambientBlocked.allowed).toBe(false);
      expect(ambientBlocked.reasonCode).toBe('AMBIENT_DISABLED_THERMAL');

      controller.updateSettings({ muted: true });
      const mutedDecision = controller.requestPlayback({
        soundId: 'ui_tap',
        channel: 'ui',
        durationMs: 60,
        nowMs: 200,
      });
      expect(mutedDecision.allowed).toBe(false);
      expect(mutedDecision.effectiveGain).toBe(0);
      expect(mutedDecision.reasonCode).toBe('MUTED');
    });

    it('enforces perSoundCooldownMs and maxSameSoundVoices against rapid-tap/multi-hit spam', () => {
      const controller = createAudioHapticConcurrencyController({ presetId: 'ultra_cool' });

      const first = controller.requestPlayback({
        soundId: 'sword_clash',
        channel: 'combat',
        durationMs: 300,
        nowMs: 1000,
      });
      expect(first.allowed).toBe(true);
      expect(first.reasonCode).toBe('OK');

      // Within 95ms ultra_cool cooldown -> throttled
      const withinCooldown = controller.requestPlayback({
        soundId: 'sword_clash',
        channel: 'combat',
        durationMs: 300,
        nowMs: 1094,
      });
      expect(withinCooldown.allowed).toBe(false);
      expect(withinCooldown.reasonCode).toBe('COOLDOWN_THROTTLED');

      // After 95ms cooldown, but same sound is still active (maxSameSoundVoices = 1 on ultra_cool) -> throttled
      const whileStillActive = controller.requestPlayback({
        soundId: 'sword_clash',
        channel: 'combat',
        durationMs: 300,
        nowMs: 1120,
      });
      expect(whileStillActive.allowed).toBe(false);
      expect(whileStillActive.reasonCode).toBe('COOLDOWN_THROTTLED');

      // Once original 300ms voice ends at 1300ms, same sound is allowed again
      const afterExpired = controller.requestPlayback({
        soundId: 'sword_clash',
        channel: 'combat',
        durationMs: 200,
        nowMs: 1300,
      });
      expect(afterExpired.allowed).toBe(true);
      expect(afterExpired.reasonCode).toBe('OK');
    });

    it('caps maxConcurrentVoices, steals lowest-priority oldest voice only on strictly higher priority, and expires finished voices', () => {
      const controller = createAudioHapticConcurrencyController({ presetId: 'ultra_cool' });

      // Fill all 4 slots on ultra_cool
      expect(
        controller.requestPlayback({
          soundId: 's1',
          channel: 'combat',
          durationMs: 500,
          nowMs: 100,
          priority: 2,
        }).allowed,
      ).toBe(true);
      expect(
        controller.requestPlayback({
          soundId: 's2',
          channel: 'combat',
          durationMs: 500,
          nowMs: 110,
          priority: 1, // lowest priority oldest
        }).allowed,
      ).toBe(true);
      expect(
        controller.requestPlayback({
          soundId: 's3',
          channel: 'combat',
          durationMs: 500,
          nowMs: 120,
          priority: 5,
        }).allowed,
      ).toBe(true);
      expect(
        controller.requestPlayback({
          soundId: 's4',
          channel: 'combat',
          durationMs: 200, // expires at 330ms
          nowMs: 130,
          priority: 1, // same low priority, newer than s2
        }).allowed,
      ).toBe(true);

      expect(controller.getStats().activeVoices).toBe(4);

      // Equal or lower priority (1) cannot steal when full
      const rejected = controller.requestPlayback({
        soundId: 's5',
        channel: 'combat',
        durationMs: 300,
        nowMs: 140,
        priority: 1,
      });
      expect(rejected.allowed).toBe(false);
      expect(rejected.reasonCode).toBe('CONCURRENCY_FULL');
      expect(rejected.evictedVoiceId).toBeNull();

      // Strictly higher priority (3) steals s2 (voice id 2, lowest priority 1 & oldest)
      const stolen = controller.requestPlayback({
        soundId: 's6',
        channel: 'sfx',
        durationMs: 400,
        nowMs: 150,
        priority: 3,
      });
      expect(stolen.allowed).toBe(true);
      expect(stolen.reasonCode).toBe('OK');
      expect(stolen.evictedVoiceId).toBe(2);
      expect(controller.getStats().evictedCount).toBe(1);
      expect(controller.getStats().activeVoices).toBe(4);

      // At 330ms, s4 (endsAtMs = 330) expires automatically
      expect(controller.getStats(330).activeVoices).toBe(3);

      // Now a low-priority sound fits cleanly without stealing
      const postExpiry = controller.requestPlayback({
        soundId: 's7',
        channel: 'ui',
        durationMs: 100,
        nowMs: 330,
        priority: 0,
      });
      expect(postExpiry.allowed).toBe(true);
      expect(postExpiry.evictedVoiceId).toBeNull();

      // Reset clears active slots, counters, and cooldown history
      controller.reset();
      expect(controller.getStats()).toEqual({
        activeVoices: 0,
        allowedCount: 0,
        throttledCount: 0,
        evictedCount: 0,
      });
    });

    it('coordinates haptics safely in SSR/headless mode and respects cooldown, hapticsEnabled, and reducedMotion', () => {
      // Headless / SSR mode: navigator is undefined -> never throws, hapticTriggered is false
      Object.defineProperty(globalThis, 'navigator', {
        value: undefined,
        configurable: true,
        writable: true,
      });

      const ssrController = createAudioHapticConcurrencyController({ presetId: 'balanced' });
      const ssrDecision = ssrController.requestPlayback({
        soundId: 'ui_tap',
        channel: 'ui',
        durationMs: 60,
        nowMs: 1000,
        hapticPattern: 'tap',
      });
      expect(ssrDecision.allowed).toBe(true);
      expect(ssrDecision.hapticTriggered).toBe(false);

      // Browser mode with navigator.vibrate mock
      const vibrateMock = vi.fn(() => true);
      Object.defineProperty(globalThis, 'navigator', {
        value: { vibrate: vibrateMock },
        configurable: true,
        writable: true,
      });

      const mobileController = createAudioHapticConcurrencyController({ presetId: 'balanced' });

      // Reduced motion suppresses haptics even when playback succeeds
      const reducedMotionDecision = mobileController.requestPlayback({
        soundId: 'btn_1',
        channel: 'ui',
        durationMs: 50,
        nowMs: 100,
        hapticPattern: 'confirm',
        reducedMotion: true,
      });
      expect(reducedMotionDecision.allowed).toBe(true);
      expect(reducedMotionDecision.hapticTriggered).toBe(false);
      expect(vibrateMock).not.toHaveBeenCalled();

      // First normal haptic fires
      const firstHaptic = mobileController.requestPlayback({
        soundId: 'btn_2',
        channel: 'ui',
        durationMs: 50,
        nowMs: 200,
        hapticPattern: 'confirm',
      });
      expect(firstHaptic.allowed).toBe(true);
      expect(firstHaptic.hapticTriggered).toBe(true);
      expect(vibrateMock).toHaveBeenCalledTimes(1);

      // Different sound within 65ms haptic cooldown still plays audio, but suppresses duplicate vibration
      const secondHapticThrottled = mobileController.requestPlayback({
        soundId: 'btn_3',
        channel: 'ui',
        durationMs: 50,
        nowMs: 240,
        hapticPattern: 'tap',
      });
      expect(secondHapticThrottled.allowed).toBe(true);
      expect(secondHapticThrottled.hapticTriggered).toBe(false);
      expect(vibrateMock).toHaveBeenCalledTimes(1);

      // Disabling haptics in settings suppresses haptics while keeping audio
      mobileController.updateSettings({ hapticsEnabled: false });
      const disabledHaptic = mobileController.requestPlayback({
        soundId: 'btn_4',
        channel: 'ui',
        durationMs: 50,
        nowMs: 500,
        hapticPattern: 'warning',
      });
      expect(disabledHaptic.allowed).toBe(true);
      expect(disabledHaptic.hapticTriggered).toBe(false);
      expect(vibrateMock).toHaveBeenCalledTimes(1);
    });

    it('trims active and ambient voices when switching thermal preset down to ultra_cool and guards non-finite inputs', () => {
      const controller = createAudioHapticConcurrencyController({
        presetId: 'balanced',
        maxPoolSlots: Number.NaN,
      });

      expect(
        controller.requestPlayback({
          soundId: 'amb_1',
          channel: 'ambient',
          durationMs: 5000,
          nowMs: 100,
          priority: 1,
        }).allowed,
      ).toBe(true);

      for (let i = 0; i < 5; i += 1) {
        expect(
          controller.requestPlayback({
            soundId: `fx_${i}`,
            channel: 'combat',
            durationMs: 1000,
            nowMs: 200 + i * 10,
            priority: i,
          }).allowed,
        ).toBe(true);
      }

      expect(controller.getStats().activeVoices).toBe(6);

      // Switching to ultra_cool drops ambient and trims excess lowest-priority voices to max 4
      const nextPolicy = controller.setThermalPreset('ultra_cool');
      expect(nextPolicy.maxConcurrentVoices).toBe(4);
      expect(controller.getStats().activeVoices).toBe(4);
      expect(controller.getStats().evictedCount).toBe(2);

      // Non-finite playback parameters remain safe even when pool is full
      const fullWeirdDecision = controller.requestPlayback({
        soundId: 'safe_fallback_full',
        channel: 'sfx',
        durationMs: Number.NaN,
        nowMs: Number.POSITIVE_INFINITY,
        priority: Number.NEGATIVE_INFINITY,
      });
      expect(fullWeirdDecision.allowed).toBe(false);
      expect(fullWeirdDecision.reasonCode).toBe('CONCURRENCY_FULL');
      expect(Number.isFinite(fullWeirdDecision.effectiveGain)).toBe(true);

      // And succeed safely when a slot is available (after expiration or on fresh pool)
      const expiredWeirdDecision = controller.requestPlayback({
        soundId: 'safe_fallback_open',
        channel: 'sfx',
        durationMs: Number.NaN,
        nowMs: 2000,
        priority: Number.NEGATIVE_INFINITY,
      });
      expect(expiredWeirdDecision.allowed).toBe(true);
      expect(expiredWeirdDecision.reasonCode).toBe('OK');
      expect(Number.isFinite(expiredWeirdDecision.effectiveGain)).toBe(true);

      controller.reset();
      const nonFiniteNowDecision = controller.requestPlayback({
        soundId: 'safe_fallback_nan_now',
        channel: 'sfx',
        durationMs: -10,
        nowMs: Number.NaN,
        priority: Number.NaN,
      });
      expect(nonFiniteNowDecision.allowed).toBe(true);
      expect(Number.isFinite(nonFiniteNowDecision.effectiveGain)).toBe(true);
    });
  });
});
