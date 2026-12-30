import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ALL_RACES } from '../../data/raceData';
import { ALL_SEEDS } from '../../data/seedData';
import { CURRENT_GAME_SAVE_SCHEMA_VERSION } from '../../services/gameService';
import { isIranShahrPlanetActive } from '../iranShahrLiterarySealEngine';
import {
  applyOnboardingPathPreset,
  buildOnboardingGameSave,
  createDefaultOnboardingState,
  IRAN_SHAHR_DEFAULT_BIOME_ID,
  IRAN_SHAHR_DEFAULT_CORE_ID,
  IRAN_SHAHR_DEFAULT_RACE_ID,
  IRAN_SHAHR_DEFAULT_SEED_ID,
  ONBOARDING_ADVANCED_TITLE_FA,
  ONBOARDING_BIOMES,
  ONBOARDING_CORES,
  ONBOARDING_HEADLINE_FA,
  ONBOARDING_PATH_CARDS,
  ONBOARDING_PRIMARY_CTA_FA,
  ONBOARDING_SUBTITLE_FA,
  PERSIAN_PLANET_NAME_POOL,
  pickRandomPersianPlanetName,
  QUICK_START_DEFAULT_BIOME_ID,
  QUICK_START_DEFAULT_CORE_ID,
  QUICK_START_DEFAULT_RACE_ID,
  QUICK_START_DEFAULT_SEED_ID,
  validateOnboardingConfig,
} from '../onboardingQuickStartEngine';
import { OnboardingView } from '../../components/OnboardingView';

describe('onboardingQuickStartEngine & OnboardingView', () => {
  it('populates valid defaults (Persian name, core, biome, race, seed) on initial state', () => {
    const state = createDefaultOnboardingState(() => 0.25);

    expect(state.pathId).toBe('quick_start');
    expect(PERSIAN_PLANET_NAME_POOL).toContain(state.planetName);
    expect(state.planetName.trim().length).toBeGreaterThanOrEqual(2);
    expect(state.coreId).toBe(QUICK_START_DEFAULT_CORE_ID);
    expect(state.biomeId).toBe(QUICK_START_DEFAULT_BIOME_ID);
    expect(state.raceId).toBe(QUICK_START_DEFAULT_RACE_ID);
    expect(state.seedId).toBe(QUICK_START_DEFAULT_SEED_ID);
    expect(ONBOARDING_CORES.some((c) => c.id === state.coreId)).toBe(true);
    expect(ONBOARDING_BIOMES.some((b) => b.id === state.biomeId)).toBe(true);
    expect(ALL_RACES.some((r) => r.id === state.raceId)).toBe(true);
    expect(ALL_SEEDS.some((s) => s.id === state.seedId)).toBe(true);

    const validation = validateOnboardingConfig(state);
    expect(validation.isValid).toBe(true);
    expect(validation.reasonFa).toBeNull();
  });

  it('keeps guide subtitle within 8 words and exposes exactly 2 main path cards', () => {
    const wordCount = ONBOARDING_SUBTITLE_FA.trim().split(/\s+/).length;
    expect(wordCount).toBeLessThanOrEqual(8);
    expect(ONBOARDING_PATH_CARDS).toHaveLength(2);
    expect(ONBOARDING_PATH_CARDS[0]?.id).toBe('quick_start');
    expect(ONBOARDING_PATH_CARDS[0]?.titleFa).toContain('شروع سریع');
    expect(ONBOARDING_PATH_CARDS[1]?.id).toBe('iran_shahr');
    expect(ONBOARDING_PATH_CARDS[1]?.titleFa).toContain('ایران‌شهر');
  });

  it('renders OnboardingView with enabled start CTA, 2 cards, RTL layout, and collapsed advanced accordion', () => {
    const markup = renderToStaticMarkup(
      React.createElement(OnboardingView, {
        user: null,
        localGuestUid: null,
        authLoading: false,
        authError: null,
        onSignIn: vi.fn(async () => {}),
        onSignOut: vi.fn(async () => {}),
        onComplete: vi.fn(async () => {}),
        suspendWebGL: true,
      }),
    );

    expect(markup).toContain('dir="rtl"');
    expect(markup).toContain(ONBOARDING_HEADLINE_FA);
    expect(markup).toContain(ONBOARDING_SUBTITLE_FA);

    // Exactly 2 main option cards with default quick_start selected
    expect(markup).toContain('شروع سریع (آفرینش سیاره)');
    expect(markup).toContain('سیاره ایران‌شهر (تختگاه اهورایی)');
    expect(markup).toContain('data-path-id="quick_start"');
    expect(markup).toContain('data-path-id="iran_shahr"');
    expect(markup).toMatch(/aria-checked="true"[^>]*data-path-id="quick_start"/);
    expect(markup).toMatch(/aria-checked="false"[^>]*data-path-id="iran_shahr"/);

    // Advanced customization accordion is closed by default
    expect(markup).toContain(ONBOARDING_ADVANCED_TITLE_FA);
    expect(markup).toMatch(/aria-expanded="false"[^>]*aria-controls="advanced-planet-customization"/);
    expect(markup).not.toContain('id="advanced-planet-customization"');
    expect(markup).not.toContain('id="planet-name-input"');

    // Primary sticky CTA is enabled without requiring any extra field input
    expect(markup).toContain('env(safe-area-inset-bottom)');
    expect(markup).toContain('min-h-[48px]');
    expect(markup).toContain(ONBOARDING_PRIMARY_CTA_FA);
    const footerMatch = markup.match(/<footer[^>]*aria-label="دکمه شروع آفرینش"[^>]*>.*?<\/footer>/);
    expect(footerMatch).not.toBeNull();
    expect(footerMatch![0]).toContain('آغاز آفرینش');
    expect(footerMatch![0]).not.toMatch(/<button[^>]*\sdisabled(?:=""|=|\s|>)/);
  });

  it('builds valid schemaVersion 2 planet saves for both Quick Start and Iran-Shahr paths', () => {
    const quickState = createDefaultOnboardingState(() => 0.4);
    const quickSave = buildOnboardingGameSave({
      config: quickState,
      ownerId: 'guest_onboarding_test_1',
      nowIso: '2026-12-18T12:00:00.000Z',
    });

    expect(quickSave.schemaVersion).toBe(CURRENT_GAME_SAVE_SCHEMA_VERSION);
    expect(quickSave.schemaVersion).toBe(2);
    expect(quickSave.id).toBe('save_guest_onboarding_test_1');
    expect(quickSave.ownerId).toBe('guest_onboarding_test_1');
    expect(quickSave.planet.name).toBe(quickState.planetName);
    expect(quickSave.planet.seedId).toBe(QUICK_START_DEFAULT_SEED_ID);
    expect(quickSave.planet.race).toBe('انسان');
    expect(isIranShahrPlanetActive(quickSave.planet)).toBe(false);

    const iranState = applyOnboardingPathPreset(quickState, 'iran_shahr');
    expect(iranState.pathId).toBe('iran_shahr');
    expect(iranState.coreId).toBe(IRAN_SHAHR_DEFAULT_CORE_ID);
    expect(iranState.biomeId).toBe(IRAN_SHAHR_DEFAULT_BIOME_ID);
    expect(iranState.raceId).toBe(IRAN_SHAHR_DEFAULT_RACE_ID);
    expect(iranState.seedId).toBe(IRAN_SHAHR_DEFAULT_SEED_ID);
    expect(validateOnboardingConfig(iranState).isValid).toBe(true);

    const iranSave = buildOnboardingGameSave({
      config: iranState,
      ownerId: 'guest_onboarding_test_2',
      nowIso: '2026-12-18T12:05:00.000Z',
    });

    expect(iranSave.schemaVersion).toBe(2);
    expect(iranSave.planet.seedId).toBe('seed_23');
    expect(iranSave.planet.race).toBe('سیمرغ‌زادگان البرز');
    expect(iranSave.planet.name).toBe('ایران‌شهر');
    expect(isIranShahrPlanetActive(iranSave.planet)).toBe(true);
  });

  it('guards against non-finite RNG values and invalid customization inputs', () => {
    expect(pickRandomPersianPlanetName(() => Number.NaN)).toBe(PERSIAN_PLANET_NAME_POOL[0]);
    expect(pickRandomPersianPlanetName(() => Number.POSITIVE_INFINITY)).toBe(
      PERSIAN_PLANET_NAME_POOL[0],
    );
    expect(
      pickRandomPersianPlanetName(() => 0, PERSIAN_PLANET_NAME_POOL[0]),
    ).not.toBe(PERSIAN_PLANET_NAME_POOL[0]);

    const base = createDefaultOnboardingState(() => 0.1);
    expect(validateOnboardingConfig({ ...base, planetName: 'ا' }).isValid).toBe(false);
    expect(validateOnboardingConfig({ ...base, raceId: 'invalid_race' }).isValid).toBe(false);
    expect(validateOnboardingConfig({ ...base, seedId: 'invalid_seed' }).isValid).toBe(false);
    expect(validateOnboardingConfig({ ...base, coreId: 'invalid_core' }).isValid).toBe(false);
    expect(validateOnboardingConfig({ ...base, biomeId: 'invalid_biome' }).isValid).toBe(false);

    const sanitizedSave = buildOnboardingGameSave({
      config: { ...base, planetName: '   ' },
      ownerId: 'invalid uid with spaces!',
    });
    expect(sanitizedSave.schemaVersion).toBe(2);
    expect(sanitizedSave.ownerId).toBe('local_guest_offline');
    expect(sanitizedSave.planet.name.trim().length).toBeGreaterThanOrEqual(2);
  });
});
