import { describe, expect, it } from 'vitest';
import {
  GLOBAL_DICTIONARY_KEYS,
  GLOBAL_UI_DICTIONARY,
  GlobalDictionaryKey,
  GlobalLocaleId,
  INTERNATIONAL_LOCALES,
  applyCommunityTranslationOverride,
  createInitialGlobalLocalizationState,
  evaluateLocalizationCoverage,
  formatCosmicEraLabel,
  formatGlobalCurrency,
  formatGlobalNumber,
  getLocaleDirection,
  getLocaleSpec,
  resetLocaleOverrides,
  resolveBridgeAppLanguage,
  selectGlobalLocale,
  toggleLocalizationOption,
  translateGlobalKey,
} from '../globalLocalizationEngine';

describe('globalLocalizationEngine', () => {
  it('defines all 7 international locales with 100% non-empty dictionary key completeness', () => {
    expect(INTERNATIONAL_LOCALES).toHaveLength(7);
    const expectedIds: GlobalLocaleId[] = ['fa', 'en', 'ar', 'tr', 'zh', 'es', 'ru'];
    expect(INTERNATIONAL_LOCALES.map((item) => item.id)).toEqual(expectedIds);
    expect(GLOBAL_DICTIONARY_KEYS).toHaveLength(14);

    for (const locale of INTERNATIONAL_LOCALES) {
      const dict = GLOBAL_UI_DICTIONARY[locale.id];
      expect(dict).toBeDefined();
      for (const key of GLOBAL_DICTIONARY_KEYS) {
        expect(typeof dict[key]).toBe('string');
        expect(dict[key].trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('resolves RTL/LTR directions and AppLanguage bridge cleanly for all 7 locales', () => {
    expect(getLocaleDirection('fa')).toBe('rtl');
    expect(getLocaleDirection('ar')).toBe('rtl');
    expect(getLocaleDirection('en')).toBe('ltr');
    expect(getLocaleDirection('tr')).toBe('ltr');
    expect(getLocaleDirection('zh')).toBe('ltr');
    expect(getLocaleDirection('es')).toBe('ltr');
    expect(getLocaleDirection('ru')).toBe('ltr');

    expect(resolveBridgeAppLanguage('fa')).toBe('fa');
    expect(resolveBridgeAppLanguage('ar')).toBe('en');
    expect(resolveBridgeAppLanguage('en')).toBe('en');
    expect(resolveBridgeAppLanguage('zh')).toBe('en');
    expect(getLocaleSpec('unknown' as GlobalLocaleId).id).toBe('fa');
  });

  it('selects global locales, increments switchCount, caps recentLogs at 10, and rejects unknown locales', () => {
    let state = createInitialGlobalLocalizationState('fa');
    expect(state.activeLocaleId).toBe('fa');
    expect(state.switchCount).toBe(0);

    const invalid = selectGlobalLocale(state, 'jp' as GlobalLocaleId, 120);
    expect(invalid.success).toBe(false);
    expect(invalid.updatedState.activeLocaleId).toBe('fa');
    expect(invalid.updatedState.switchCount).toBe(0);

    const cycle: GlobalLocaleId[] = ['en', 'ar', 'tr', 'zh', 'es', 'ru', 'fa', 'en', 'ar', 'tr', 'zh', 'es'];
    for (let i = 0; i < cycle.length; i += 1) {
      const res = selectGlobalLocale(state, cycle[i], 100 + i);
      expect(res.success).toBe(true);
      state = res.updatedState;
    }

    expect(state.activeLocaleId).toBe('es');
    expect(state.switchCount).toBe(12);
    expect(state.recentLogs).toHaveLength(10);
    expect(state.recentLogs[0].year).toBe(111);
  });

  it('toggles all 3 regional formatting boolean flags immutably', () => {
    const initial = createInitialGlobalLocalizationState('fa');
    expect(initial.useNativeDigits).toBe(true);
    expect(initial.compactNumbersEnabled).toBe(true);
    expect(initial.autoDetectRegion).toBe(false);

    const t1 = toggleLocalizationOption(initial, 'useNativeDigits').updatedState;
    const t2 = toggleLocalizationOption(t1, 'compactNumbersEnabled').updatedState;
    const t3 = toggleLocalizationOption(t2, 'autoDetectRegion').updatedState;

    expect(t3.useNativeDigits).toBe(false);
    expect(t3.compactNumbersEnabled).toBe(false);
    expect(t3.autoDetectRegion).toBe(true);
    expect(initial.useNativeDigits).toBe(true);
  });

  it('applies community translation overrides with priority, rejects invalid inputs, and enforces 25-override cap', () => {
    let state = createInitialGlobalLocalizationState('en');

    const emptyErr = applyCommunityTranslationOverride(state, 'en', 'btn_play', '   ', 10);
    expect(emptyErr.success).toBe(false);

    const longErr = applyCommunityTranslationOverride(
      state,
      'en',
      'btn_play',
      'A'.repeat(61),
      10,
    );
    expect(longErr.success).toBe(false);

    const valid = applyCommunityTranslationOverride(state, 'en', 'btn_play', 'Launch Now', 15);
    expect(valid.success).toBe(true);
    state = valid.updatedState;
    expect(translateGlobalKey(state, 'btn_play')).toBe('Launch Now');

    // Upsert same (localeId, key) replaces instead of duplicating
    const upserted = applyCommunityTranslationOverride(state, 'en', 'btn_play', 'Start Odyssey', 16);
    expect(upserted.success).toBe(true);
    state = upserted.updatedState;
    expect(state.customOverrides).toHaveLength(1);
    expect(translateGlobalKey(state, 'btn_play')).toBe('Start Odyssey');

    // Fill beyond 25 unique (localeId, key) pairs
    const locales: GlobalLocaleId[] = ['fa', 'ar', 'tr', 'zh', 'es', 'ru'];
    const keys: GlobalDictionaryKey[] = ['nav_galaxy', 'nav_empire', 'nav_combat', 'nav_online', 'nav_settings'];
    let year = 20;
    for (const loc of locales) {
      for (const k of keys) {
        const res = applyCommunityTranslationOverride(state, loc, k, `${loc}_${k}`, year++);
        expect(res.success).toBe(true);
        state = res.updatedState;
      }
    }
    expect(state.customOverrides).toHaveLength(25);
  });

  it('resets overrides either for a single locale or across all locales', () => {
    let state = createInitialGlobalLocalizationState('fa');
    state = applyCommunityTranslationOverride(state, 'fa', 'btn_play', 'شروع فوری', 5).updatedState;
    state = applyCommunityTranslationOverride(state, 'en', 'btn_play', 'Embark', 6).updatedState;
    state = applyCommunityTranslationOverride(state, 'ar', 'btn_save', 'حفظ الآن', 7).updatedState;

    const singleReset = resetLocaleOverrides(state, 'en');
    expect(singleReset.removedCount).toBe(1);
    expect(singleReset.updatedState.customOverrides).toHaveLength(2);
    expect(translateGlobalKey(singleReset.updatedState, 'btn_play', 'en')).toBe('Play');

    const fullReset = resetLocaleOverrides(singleReset.updatedState);
    expect(fullReset.removedCount).toBe(2);
    expect(fullReset.updatedState.customOverrides).toHaveLength(0);
  });

  it('formats numbers deterministically with Persian, Arabic-Indic, and Latin digits plus compact K/M/B suffixes', () => {
    expect(
      formatGlobalNumber(12500, {
        activeLocaleId: 'fa',
        useNativeDigits: true,
        compactNumbersEnabled: true,
      }),
    ).toBe('۱۲.۵K');

    expect(
      formatGlobalNumber(12500, {
        activeLocaleId: 'ar',
        useNativeDigits: true,
        compactNumbersEnabled: false,
      }),
    ).toBe('١٢,٥٠٠');

    expect(
      formatGlobalNumber(2500000, {
        activeLocaleId: 'en',
        useNativeDigits: true,
        compactNumbersEnabled: true,
      }),
    ).toBe('2.5M');

    expect(
      formatGlobalNumber(3400, {
        activeLocaleId: 'fa',
        useNativeDigits: false,
        compactNumbersEnabled: true,
      }),
    ).toBe('3,400');
  });

  it('formats localized currency and cosmic era labels cleanly', () => {
    const faState = createInitialGlobalLocalizationState('fa');
    const enState = createInitialGlobalLocalizationState('en');
    const arState = createInitialGlobalLocalizationState('ar');

    expect(formatGlobalCurrency(45000, faState)).toBe('۴۵K تومان');
    expect(formatGlobalCurrency(129, enState)).toBe('$129');
    expect(formatGlobalCurrency(350, arState)).toBe('٣٥٠ ر.س');

    expect(formatCosmicEraLabel(2045, faState)).toBe('عصر کیهانی ۲,۰۴۵');
    expect(formatCosmicEraLabel(2045, enState)).toBe('Cosmic Era 2,045');
  });

  it('audits 100% localization coverage and assigns Global Launch Ready tier', () => {
    const state = createInitialGlobalLocalizationState('zh');
    const report = evaluateLocalizationCoverage(state);

    expect(report.activeLocale.id).toBe('zh');
    expect(report.supportedLanguagesCount).toBe(7);
    expect(report.rtlLanguagesCount).toBe(2);
    expect(report.ltrLanguagesCount).toBe(5);
    expect(report.totalDictionaryKeys).toBe(14);
    expect(report.overallCoveragePercent).toBe(100);
    expect(report.readinessTierFa).toBe('آماده انتشار جهانی');
    expect(report.readinessTierEn).toBe('Global Launch Ready');
  });

  it('guards against NaN, Infinity, negative years/currency, and unknown initial locales', () => {
    const fallbackState = createInitialGlobalLocalizationState('invalid' as GlobalLocaleId);
    expect(fallbackState.activeLocaleId).toBe('fa');

    expect(formatGlobalNumber(Number.NaN, fallbackState)).toBe('0');
    expect(formatGlobalNumber(Number.POSITIVE_INFINITY, fallbackState)).toBe('0');
    expect(formatGlobalNumber(Number.NEGATIVE_INFINITY, fallbackState)).toBe('0');

    expect(formatGlobalCurrency(-999, fallbackState)).toBe('۰ تومان');
    expect(formatGlobalCurrency(Number.NaN, fallbackState)).toBe('۰ تومان');
    expect(formatCosmicEraLabel(-42, fallbackState)).toBe('عصر کیهانی ۰');
    expect(formatCosmicEraLabel(Number.NaN, fallbackState)).toBe('عصر کیهانی ۰');
  });
});
