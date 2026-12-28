/**
 * Procedural Web Audio SFX Engine
 * Generates crisp, lightweight, zero-latency sound effects for UI & combat actions,
 * governed by Phase 28 thermal concurrency limits, automatic ducking, and unified haptics.
 */
import {
  getSharedAudioHapticController,
  type AudioChannelKind,
} from '../utils/audioHapticConcurrencyEngine';
import type { HapticPatternId } from '../utils/mobileFeedbackTooltipEngine';

let sharedSfxCtx: AudioContext | null = null;
let cachedNoiseBuffer: AudioBuffer | null = null;

function nowTimestampMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function requestSfxGain(
  soundId: string,
  channel: AudioChannelKind,
  durationMs: number,
  priority: number,
  hapticPattern?: HapticPatternId,
): number {
  const decision = getSharedAudioHapticController().requestPlayback({
    soundId,
    channel,
    durationMs,
    nowMs: nowTimestampMs(),
    priority,
    hapticPattern,
  });
  if (!decision.allowed || !Number.isFinite(decision.effectiveGain) || decision.effectiveGain <= 0.0005) {
    return 0;
  }
  return decision.effectiveGain;
}

function getSfxContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedSfxCtx || sharedSfxCtx.state === 'closed') {
    sharedSfxCtx = new AudioCtx();
    cachedNoiseBuffer = null;
  }

  if (sharedSfxCtx.state === 'suspended') {
    void sharedSfxCtx.resume().catch(() => {});
  }

  return sharedSfxCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedNoiseBuffer && cachedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return cachedNoiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.5);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  cachedNoiseBuffer = buffer;
  return buffer;
}

/**
 * صدای ملایم سوایپ / کشیدن یا کلیک روی کارت رویداد
 */
export function playCardSwipeSfx(direction: 'left' | 'right' = 'right'): void {
  const gainScale = requestSfxGain('card_swipe', 'ui', 160, 2, 'tap');
  if (gainScale <= 0) return;

  const ctx = getSfxContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    // 1) Soft air-whoosh swoosh
    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.6, now);
    const startFreq = direction === 'right' ? 420 : 1250;
    const endFreq = direction === 'right' ? 1350 : 480;
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(endFreq, now + 0.13);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.linearRampToValueAtTime(Math.max(0.0002, 0.085 * gainScale), now + 0.025);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.16);

    // 2) Subtle soft wooden/glass tap resonance
    const tapOsc = ctx.createOscillator();
    const tapGain = ctx.createGain();
    tapOsc.type = 'sine';
    tapOsc.frequency.setValueAtTime(direction === 'right' ? 390 : 330, now);
    tapOsc.frequency.exponentialRampToValueAtTime(190, now + 0.08);

    tapGain.gain.setValueAtTime(0.0001, now);
    tapGain.gain.linearRampToValueAtTime(Math.max(0.0002, 0.05 * gainScale), now + 0.008);
    tapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    tapOsc.connect(tapGain);
    tapGain.connect(ctx.destination);
    tapOsc.start(now);
    tapOsc.stop(now + 0.1);
  } catch {
    // Ignore audio context edge failures
  }
}

/**
 * صدای درخشش و شادی هنگام ارتقای سطح قهرمان (Level Up)
 */
export function playLevelUpSfx(): void {
  const gainScale = requestSfxGain('level_up', 'sfx', 850, 8, 'confirm');
  if (gainScale <= 0) return;

  const ctx = getSfxContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51]; // C5 - E5 - G5 - C6 - E6

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.068;
      const duration = idx === notes.length - 1 ? 0.55 : 0.24;

      const osc = ctx.createOscillator();
      const shimmerOsc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      shimmerOsc.type = 'sine';
      shimmerOsc.frequency.setValueAtTime(freq * 2, start);

      const shimmerGain = ctx.createGain();
      shimmerGain.gain.setValueAtTime(0.28, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(
        Math.max(0.0002, (idx === notes.length - 1 ? 0.13 : 0.095) * gainScale),
        start + 0.015,
      );
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      osc.connect(gain);
      shimmerOsc.connect(shimmerGain);
      shimmerGain.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      shimmerOsc.start(start);
      osc.stop(start + duration + 0.03);
      shimmerOsc.stop(start + duration + 0.03);
    });
  } catch {
    // Ignore audio context edge failures
  }
}

/**
 * صدای برخورد شمشیر یا انفجار جادویی هنگام ضربه در نبرد
 */
export function playBattleHitSfx(
  heroClassKey?: 'warrior' | 'mage' | 'researcher' | 'guardian',
  isEnemyCounter = false,
  isBlocked = false,
): void {
  const soundId = isBlocked
    ? 'battle_block'
    : isEnemyCounter
      ? 'battle_counter'
      : `battle_hit_${heroClassKey ?? 'warrior'}`;
  const gainScale = requestSfxGain(
    soundId,
    'combat',
    380,
    isEnemyCounter ? 5 : 6,
    isEnemyCounter ? undefined : isBlocked ? 'tap' : 'confirm',
  );
  if (gainScale <= 0) return;

  const ctx = getSfxContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    if (isBlocked) {
      // Metallic shield parry ring
      [680, 1020].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.92, now + 0.25);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(Math.max(0.0002, 0.11 * gainScale), now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.3);
      });
      return;
    }

    if (heroClassKey === 'guardian' && !isEnemyCounter) {
      // Warm guardian shield blessing chord
      [440, 554.37, 659.25].forEach((freq, idx) => {
        const t = now + idx * 0.035;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(Math.max(0.0002, 0.085 * gainScale), t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.38);
      });
      return;
    }

    if ((heroClassKey === 'mage' || heroClassKey === 'researcher') && !isEnemyCounter) {
      // Arcane / plasma explosion burst
      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(2.2, now);
      filter.frequency.setValueAtTime(1900, now);
      filter.frequency.exponentialRampToValueAtTime(260, now + 0.28);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(Math.max(0.0002, 0.16 * gainScale), now + 0.015);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.32);

      // Shimmering arcane sub-boom + harmonic flash
      const boomOsc = ctx.createOscillator();
      const boomGain = ctx.createGain();
      boomOsc.type = 'sine';
      boomOsc.frequency.setValueAtTime(185, now);
      boomOsc.frequency.exponentialRampToValueAtTime(48, now + 0.25);
      boomGain.gain.setValueAtTime(Math.max(0.0002, 0.18 * gainScale), now);
      boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.27);
      boomOsc.connect(boomGain);
      boomGain.connect(ctx.destination);
      boomOsc.start(now);
      boomOsc.stop(now + 0.28);

      [740, 1110].forEach((freq) => {
        const spark = ctx.createOscillator();
        const sGain = ctx.createGain();
        spark.type = 'triangle';
        spark.frequency.setValueAtTime(freq, now);
        spark.frequency.exponentialRampToValueAtTime(freq * 1.35, now + 0.16);
        sGain.gain.setValueAtTime(Math.max(0.0002, 0.06 * gainScale), now);
        sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
        spark.connect(sGain);
        sGain.connect(ctx.destination);
        spark.start(now);
        spark.stop(now + 0.2);
      });
      return;
    }

    // Sword clash / heavy physical impact (Warrior or Enemy Counter)
    const slashNoise = ctx.createBufferSource();
    slashNoise.buffer = getNoiseBuffer(ctx);
    const hpFilter = ctx.createBiquadFilter();
    hpFilter.type = 'highpass';
    hpFilter.frequency.setValueAtTime(isEnemyCounter ? 950 : 1800, now);

    const slashGain = ctx.createGain();
    slashGain.gain.setValueAtTime(0.0001, now);
    slashGain.gain.linearRampToValueAtTime(Math.max(0.0002, 0.15 * gainScale), now + 0.008);
    slashGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    slashNoise.connect(hpFilter);
    hpFilter.connect(slashGain);
    slashGain.connect(ctx.destination);
    slashNoise.start(now);
    slashNoise.stop(now + 0.16);

    // Metallic blade partials (clash ring)
    if (!isEnemyCounter) {
      [980, 1490, 2120].forEach((freq, idx) => {
        const ringOsc = ctx.createOscillator();
        const ringGain = ctx.createGain();
        ringOsc.type = idx === 0 ? 'sawtooth' : 'triangle';
        ringOsc.frequency.setValueAtTime(freq, now);
        ringOsc.frequency.exponentialRampToValueAtTime(freq * 0.86, now + 0.19);
        ringGain.gain.setValueAtTime(0.0001, now);
        ringGain.gain.linearRampToValueAtTime(
          Math.max(0.0002, (0.055 / (idx + 1)) * gainScale),
          now + 0.005,
        );
        ringGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);
        ringOsc.connect(ringGain);
        ringGain.connect(ctx.destination);
        ringOsc.start(now);
        ringOsc.stop(now + 0.22);
      });
    }

    // Punchy low impact thud
    const thudOsc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thudOsc.type = 'sine';
    thudOsc.frequency.setValueAtTime(isEnemyCounter ? 130 : 160, now);
    thudOsc.frequency.exponentialRampToValueAtTime(42, now + 0.18);
    thudGain.gain.setValueAtTime(Math.max(0.0002, 0.18 * gainScale), now);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    thudOsc.connect(thudGain);
    thudGain.connect(ctx.destination);
    thudOsc.start(now);
    thudOsc.stop(now + 0.22);
  } catch {
    // Ignore audio context edge failures
  }
}

let lastSwordSfxAt = 0;
let lastArrowReleaseAt = 0;
let lastArrowHitAt = 0;
let lastLaserSfxAt = 0;
let lastDragonSfxAt = 0;
let nextDeathGroanAt = 0;

/**
 * صدای کشیده شدن شمشیر و برخورد فلز (برای نبرد نزدیک اورک و انسان)
 */
export function playSwordDrawAndClashSfx(isHero = false): void {
  const nowMs = nowTimestampMs();
  if (!isHero && nowMs - lastSwordSfxAt < 175) return;

  const gainScale = requestSfxGain(
    isHero ? 'sword_clash_hero' : 'sword_clash',
    'combat',
    220,
    isHero ? 6 : 3,
    isHero ? 'tap' : undefined,
  );
  if (gainScale <= 0) return;

  const ctx = getSfxContext();
  if (!ctx) return;

  lastSwordSfxAt = nowMs;

  try {
    const now = ctx.currentTime;
    const vol = (isHero ? 1.0 : 0.45) * gainScale;

    // 1) Blade draw metallic "shing" sweep
    const drawNoise = ctx.createBufferSource();
    drawNoise.buffer = getNoiseBuffer(ctx);
    const drawFilter = ctx.createBiquadFilter();
    drawFilter.type = 'bandpass';
    drawFilter.Q.setValueAtTime(5.2, now);
    drawFilter.frequency.setValueAtTime(1600, now);
    drawFilter.frequency.exponentialRampToValueAtTime(4300, now + 0.085);

    const drawGain = ctx.createGain();
    drawGain.gain.setValueAtTime(0.0001, now);
    drawGain.gain.linearRampToValueAtTime(Math.max(0.0002, 0.095 * vol), now + 0.015);
    drawGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);

    drawNoise.connect(drawFilter);
    drawFilter.connect(drawGain);
    drawGain.connect(ctx.destination);
    drawNoise.start(now);
    drawNoise.stop(now + 0.11);

    // 2) Bright steel clash harmonic partials
    const impactStart = now + 0.03;
    const freqs = isHero ? [1180, 1790, 2680] : [1050, 1620];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'sawtooth' : 'triangle';
      const pitchVar = 0.94 + Math.random() * 0.12;
      osc.frequency.setValueAtTime(freq * pitchVar, impactStart);
      osc.frequency.exponentialRampToValueAtTime(freq * pitchVar * 0.85, impactStart + 0.16);

      gain.gain.setValueAtTime(0.0001, impactStart);
      gain.gain.linearRampToValueAtTime(
        Math.max(0.0002, (0.055 * vol) / (idx + 1)),
        impactStart + 0.006,
      );
      gain.gain.exponentialRampToValueAtTime(0.0001, impactStart + 0.18);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(impactStart);
      osc.stop(impactStart + 0.19);
    });
  } catch {
    // Ignore audio context edge failures
  }
}

/**
 * صدای رها شدن تیر از کمان و برخورد آن (برای نژاد الف)
 */
export function playArrowReleaseAndHitSfx(isImpact = false, isHero = false): void {
  const nowMs = nowTimestampMs();
  if (isImpact) {
    if (!isHero && nowMs - lastArrowHitAt < 165) return;
  } else if (!isHero && nowMs - lastArrowReleaseAt < 155) {
    return;
  }

  const gainScale = requestSfxGain(
    isImpact ? (isHero ? 'arrow_hit_hero' : 'arrow_hit') : (isHero ? 'arrow_release_hero' : 'arrow_release'),
    'combat',
    130,
    isHero ? 5 : 2,
  );
  if (gainScale <= 0) return;

  const ctx = getSfxContext();
  if (!ctx) return;

  if (isImpact) {
    lastArrowHitAt = nowMs;
  } else {
    lastArrowReleaseAt = nowMs;
  }

  try {
    const now = ctx.currentTime;
    const vol = (isHero ? 1.0 : 0.42) * gainScale;

    if (!isImpact) {
      // Bowstring twang
      const twang = ctx.createOscillator();
      const twangGain = ctx.createGain();
      twang.type = 'triangle';
      twang.frequency.setValueAtTime(240 + Math.random() * 35, now);
      twang.frequency.exponentialRampToValueAtTime(118, now + 0.095);

      twangGain.gain.setValueAtTime(0.0001, now);
      twangGain.gain.linearRampToValueAtTime(Math.max(0.0002, 0.08 * vol), now + 0.005);
      twangGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

      twang.connect(twangGain);
      twangGain.connect(ctx.destination);
      twang.start(now);
      twang.stop(now + 0.12);

      // High-velocity arrow air zip
      const zip = ctx.createBufferSource();
      zip.buffer = getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.setValueAtTime(3.0, now);
      bp.frequency.setValueAtTime(2800, now);
      bp.frequency.exponentialRampToValueAtTime(1150, now + 0.11);

      const zGain = ctx.createGain();
      zGain.gain.setValueAtTime(0.0001, now);
      zGain.gain.linearRampToValueAtTime(Math.max(0.0002, 0.065 * vol), now + 0.01);
      zGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

      zip.connect(bp);
      bp.connect(zGain);
      zGain.connect(ctx.destination);
      zip.start(now);
      zip.stop(now + 0.13);
    } else {
      // Crisp arrow impact thunk
      const thunk = ctx.createOscillator();
      const tGain = ctx.createGain();
      thunk.type = 'sine';
      thunk.frequency.setValueAtTime(195, now);
      thunk.frequency.exponentialRampToValueAtTime(68, now + 0.075);

      tGain.gain.setValueAtTime(0.0001, now);
      tGain.gain.linearRampToValueAtTime(Math.max(0.0002, 0.09 * vol), now + 0.004);
      tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

      thunk.connect(tGain);
      tGain.connect(ctx.destination);
      thunk.start(now);
      thunk.stop(now + 0.09);
    }
  } catch {
    // Ignore audio context edge failures
  }
}

/**
 * صدای شلیک لیزر سایبورگ
 */
export function playLaserShotSfx(isHero = false): void {
  const nowMs = nowTimestampMs();
  if (!isHero && nowMs - lastLaserSfxAt < 185) return;

  const gainScale = requestSfxGain(
    isHero ? 'laser_shot_hero' : 'laser_shot',
    'combat',
    130,
    isHero ? 5 : 2,
  );
  if (gainScale <= 0) return;

  const ctx = getSfxContext();
  if (!ctx) return;

  lastLaserSfxAt = nowMs;

  try {
    const now = ctx.currentTime;
    const vol = (isHero ? 0.9 : 0.36) * gainScale;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1280 + Math.random() * 140, now);
    osc.frequency.exponentialRampToValueAtTime(250, now + 0.11);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.max(0.0002, 0.06 * vol), now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  } catch {
    // Ignore audio context edge failures
  }
}

/**
 * صدای غرش اژدها و شعله‌ور شدن آتش (برای اژدهایان)
 */
export function playDragonRoarAndFireSfx(isHero = false): void {
  const nowMs = nowTimestampMs();
  if (!isHero && nowMs - lastDragonSfxAt < 420) return;

  const gainScale = requestSfxGain(
    isHero ? 'dragon_roar_hero' : 'dragon_roar',
    'combat',
    450,
    isHero ? 7 : 4,
    isHero ? 'warning' : undefined,
  );
  if (gainScale <= 0) return;

  const ctx = getSfxContext();
  if (!ctx) return;

  lastDragonSfxAt = nowMs;

  try {
    const now = ctx.currentTime;
    const vol = (isHero ? 1.0 : 0.56) * gainScale;

    // 1) Guttural deep dragon roar growl
    const roarOsc = ctx.createOscillator();
    const roarFilter = ctx.createBiquadFilter();
    const roarGain = ctx.createGain();

    roarOsc.type = 'sawtooth';
    const basePitch = (isHero ? 105 : 122) * (0.94 + Math.random() * 0.12);
    roarOsc.frequency.setValueAtTime(basePitch, now);
    roarOsc.frequency.exponentialRampToValueAtTime(basePitch * 0.52, now + 0.38);

    roarFilter.type = 'lowpass';
    roarFilter.frequency.setValueAtTime(480, now);
    roarFilter.frequency.exponentialRampToValueAtTime(160, now + 0.38);

    roarGain.gain.setValueAtTime(0.0001, now);
    roarGain.gain.linearRampToValueAtTime(Math.max(0.0002, 0.11 * vol), now + 0.045);
    roarGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);

    roarOsc.connect(roarFilter);
    roarFilter.connect(roarGain);
    roarGain.connect(ctx.destination);
    roarOsc.start(now);
    roarOsc.stop(now + 0.42);

    // 2) Whooshing & crackling fire cone ignition
    const flameNoise = ctx.createBufferSource();
    flameNoise.buffer = getNoiseBuffer(ctx);
    const flameFilter = ctx.createBiquadFilter();
    flameFilter.type = 'bandpass';
    flameFilter.Q.setValueAtTime(1.1, now);
    flameFilter.frequency.setValueAtTime(340, now);
    flameFilter.frequency.exponentialRampToValueAtTime(1050, now + 0.12);
    flameFilter.frequency.exponentialRampToValueAtTime(260, now + 0.42);

    const flameGain = ctx.createGain();
    flameGain.gain.setValueAtTime(0.0001, now);
    flameGain.gain.linearRampToValueAtTime(Math.max(0.0002, 0.16 * vol), now + 0.05);
    flameGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);

    flameNoise.connect(flameFilter);
    flameFilter.connect(flameGain);
    flameGain.connect(ctx.destination);
    flameNoise.start(now);
    flameNoise.stop(now + 0.45);
  } catch {
    // Ignore audio context edge failures
  }
}

/**
 * صدای ناله یا مرگ سربازان با فاصله زمانی تصادفی (برای جلوگیری از پخش همزمان)
 */
export function playSoldierDeathSfx(): void {
  const nowMs = nowTimestampMs();
  if (nowMs < nextDeathGroanAt) return;

  const gainScale = requestSfxGain('soldier_death', 'combat', 380, 1);
  if (gainScale <= 0) return;

  const ctx = getSfxContext();
  if (!ctx) return;

  // Randomized cooldown interval (540ms - 1280ms) so multiple dying soldiers never overlap
  nextDeathGroanAt = nowMs + 540 + Math.random() * 740;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    const startPitch = 150 + Math.random() * 70;
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(startPitch, now);
    osc.frequency.exponentialRampToValueAtTime(startPitch * 0.46, now + 0.34);

    filter.type = 'bandpass';
    filter.Q.setValueAtTime(2.6, now);
    filter.frequency.setValueAtTime(480, now);
    filter.frequency.exponentialRampToValueAtTime(185, now + 0.34);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.max(0.0002, 0.068 * gainScale), now + 0.045);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);
  } catch {
    // Ignore audio context edge failures
  }
}

