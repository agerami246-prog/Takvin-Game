import { describe, expect, it } from 'vitest';
import {
  createInitialAudioVfxSettings,
  getVfxPerformanceProfile,
  playProceduralSfxCue,
  resolveEffectiveChannelVolume,
  selectEraMusicTheme,
  triggerSfxCueState,
  updateAudioVolumes,
} from '../audioVfxEngine';

describe('audioVfxEngine', () => {
  it('creates initial settings with expected defaults', () => {
    const settings = createInitialAudioVfxSettings();
    expect(settings).toEqual({
      muted: false,
      masterVolume: 75,
      musicVolume: 60,
      sfxVolume: 80,
      ambientVolume: 50,
      vfxIntensity: 'medium',
      activeEraTheme: 'genesis',
      lastPlayedCue: null,
      cuePlayCount: 0,
    });
  });

  it('clamps volume updates between 0 and 100 and guards NaN/Infinity/negative', () => {
    const initial = createInitialAudioVfxSettings();
    const updated = updateAudioVolumes(initial, {
      masterVolume: 150,
      musicVolume: -30,
      sfxVolume: Number.NaN,
      ambientVolume: Number.POSITIVE_INFINITY,
    });

    expect(updated.masterVolume).toBe(100);
    expect(updated.musicVolume).toBe(0);
    expect(updated.sfxVolume).toBe(80);
    expect(updated.ambientVolume).toBe(50);
  });

  it('returns 0 effective volume for all channels when muted', () => {
    const muted = updateAudioVolumes(createInitialAudioVfxSettings(), { muted: true });
    expect(resolveEffectiveChannelVolume(muted, 'music')).toBe(0);
    expect(resolveEffectiveChannelVolume(muted, 'sfx')).toBe(0);
    expect(resolveEffectiveChannelVolume(muted, 'ambient')).toBe(0);
  });

  it('calculates normalized effective channel volumes accurately', () => {
    const settings = updateAudioVolumes(createInitialAudioVfxSettings(), {
      masterVolume: 80,
      musicVolume: 50,
      sfxVolume: 75,
      ambientVolume: 25,
    });

    expect(resolveEffectiveChannelVolume(settings, 'music')).toBeCloseTo(0.4, 4);
    expect(resolveEffectiveChannelVolume(settings, 'sfx')).toBeCloseTo(0.6, 4);
    expect(resolveEffectiveChannelVolume(settings, 'ambient')).toBeCloseTo(0.2, 4);
  });

  it('returns distinct Persian music profiles for all 5 eras', () => {
    const genesis = selectEraMusicTheme('genesis');
    const medieval = selectEraMusicTheme('medieval');
    const industrial = selectEraMusicTheme('industrial');
    const galactic = selectEraMusicTheme('galactic');
    const ascended = selectEraMusicTheme('ascended');

    expect(genesis.titleFa).toBe('عصر آفرینش');
    expect(medieval.titleFa).toBe('عصر کهن');
    expect(industrial.titleFa).toBe('عصر صنعت');
    expect(galactic.titleFa).toBe('عصر کهکشانی');
    expect(ascended.titleFa).toBe('عصر صعود');
    expect(ascended.baseFrequencyHz).toBeGreaterThan(genesis.baseFrequencyHz);
  });

  it('triggers SFX cue and increments cuePlayCount with SFX channel volume', () => {
    const initial = createInitialAudioVfxSettings();
    const result = triggerSfxCueState(initial, 'dao_resonance');

    expect(result.shouldPlay).toBe(true);
    expect(result.effectiveVolume).toBeCloseTo(0.6, 4);
    expect(result.labelFa).toBe('طنین دائو');
    expect(result.updatedSettings.lastPlayedCue).toBe('dao_resonance');
    expect(result.updatedSettings.cuePlayCount).toBe(1);
  });

  it('uses ambient channel volume when triggering city_ambient cue', () => {
    const settings = updateAudioVolumes(createInitialAudioVfxSettings(), {
      masterVolume: 100,
      ambientVolume: 35,
      sfxVolume: 90,
    });
    const result = triggerSfxCueState(settings, 'city_ambient');

    expect(result.effectiveVolume).toBeCloseTo(0.35, 4);
    expect(result.shouldPlay).toBe(true);
    expect(result.labelFa).toBe('محیط شهر');
  });

  it('marks shouldPlay as false when muted or channel volume is 0', () => {
    const muted = updateAudioVolumes(createInitialAudioVfxSettings(), { muted: true });
    const resMuted = triggerSfxCueState(muted, 'war_horn');
    expect(resMuted.shouldPlay).toBe(false);
    expect(resMuted.effectiveVolume).toBe(0);
    expect(resMuted.updatedSettings.cuePlayCount).toBe(1);

    const zeroSfx = updateAudioVolumes(createInitialAudioVfxSettings(), { sfxVolume: 0 });
    const resZero = triggerSfxCueState(zeroSfx, 'forge_hammer');
    expect(resZero.shouldPlay).toBe(false);
    expect(resZero.effectiveVolume).toBe(0);
  });

  it('returns deterministic VFX performance profiles for off, low, medium, and high', () => {
    expect(getVfxPerformanceProfile('off')).toEqual({
      intensity: 'off',
      maxParticles: 0,
      bloomEnabled: false,
      daoAuraEnabled: false,
    });
    expect(getVfxPerformanceProfile('low')).toEqual({
      intensity: 'low',
      maxParticles: 40,
      bloomEnabled: false,
      daoAuraEnabled: true,
    });
    expect(getVfxPerformanceProfile('medium')).toEqual({
      intensity: 'medium',
      maxParticles: 120,
      bloomEnabled: true,
      daoAuraEnabled: true,
    });
    expect(getVfxPerformanceProfile('high')).toEqual({
      intensity: 'high',
      maxParticles: 250,
      bloomEnabled: true,
      daoAuraEnabled: true,
    });
  });

  it('safely returns false without throwing for playProceduralSfxCue in test/Node environment', () => {
    expect(playProceduralSfxCue('dao_resonance', 0)).toBe(false);
    expect(playProceduralSfxCue('dao_resonance', -0.5)).toBe(false);
    expect(playProceduralSfxCue('dao_resonance', Number.NaN)).toBe(false);
    expect(playProceduralSfxCue('ui_click', 0.5)).toBe(false);
    expect(playProceduralSfxCue('terra_touch', 0.5)).toBe(false);
    expect(playProceduralSfxCue('spring_plant', 0.5)).toBe(false);
    expect(playProceduralSfxCue('day_scrub', 0.5)).toBe(false);
    expect(playProceduralSfxCue('biome_burst', 0.5)).toBe(false);
    expect(playProceduralSfxCue('upgrade_spark', 0.5)).toBe(false);
  });

  it('triggers new game feel cues with valid labels and state tracking', () => {
    const initial = createInitialAudioVfxSettings();
    const touch = triggerSfxCueState(initial, 'terra_touch');
    expect(touch.labelFa).toBe('لمس خاک و آب');
    expect(touch.shouldPlay).toBe(true);

    const spring = triggerSfxCueState(initial, 'spring_plant');
    expect(spring.labelFa).toBe('کاشت چشمه');

    const scrub = triggerSfxCueState(initial, 'day_scrub');
    expect(scrub.labelFa).toBe('گردش شبانه‌روز');

    const burst = triggerSfxCueState(initial, 'biome_burst');
    expect(burst.labelFa).toBe('رویداد اقلیمی');

    const spark = triggerSfxCueState(initial, 'upgrade_spark');
    expect(spark.labelFa).toBe('ارتقای جهان');
  });
});
