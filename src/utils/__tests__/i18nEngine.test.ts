import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_STORAGE_KEY,
  TRANSLATIONS,
  formatLocalizedNumber,
  getLanguageDirection,
  getLocalizationCoverage,
  normalizeLanguage,
  pickLocalizedText,
  t,
  toggleAppLanguage,
  type AppLanguage,
  type TranslationKey,
} from '../i18nEngine';

describe('i18nEngine', () => {
  it('1. normalizeLanguage handles fa, en, en-US, FA-ir, and invalid/null/undefined inputs', () => {
    expect(DEFAULT_LANGUAGE).toBe('fa');
    expect(LANGUAGE_STORAGE_KEY).toBe('takvin_app_language');

    expect(normalizeLanguage('fa')).toBe('fa');
    expect(normalizeLanguage('en')).toBe('en');
    expect(normalizeLanguage('en-US')).toBe('en');
    expect(normalizeLanguage('  EN-gb ')).toBe('en');
    expect(normalizeLanguage('FA-ir')).toBe('fa');

    expect(normalizeLanguage(null)).toBe('fa');
    expect(normalizeLanguage(undefined)).toBe('fa');
    expect(normalizeLanguage('')).toBe('fa');
    expect(normalizeLanguage(42)).toBe('fa');
    expect(normalizeLanguage(Number.NaN)).toBe('fa');
    expect(normalizeLanguage({ lang: 'en' })).toBe('fa');
    expect(normalizeLanguage('fr-FR')).toBe('fa');
  });

  it('2. getLanguageDirection returns rtl for fa and ltr for en', () => {
    expect(getLanguageDirection('fa')).toBe('rtl');
    expect(getLanguageDirection('en')).toBe('ltr');
    expect(getLanguageDirection(undefined as unknown as AppLanguage)).toBe('rtl');
  });

  it('3. toggleAppLanguage alternates cleanly between fa and en', () => {
    expect(toggleAppLanguage('fa')).toBe('en');
    expect(toggleAppLanguage('en')).toBe('fa');
    expect(toggleAppLanguage(toggleAppLanguage('fa'))).toBe('fa');
  });

  it('4. t() returns accurate Persian and English strings for branding, resources, and Galaxy tabs', () => {
    expect(t('app_title', 'fa')).toContain('تکوین');
    expect(t('app_title', 'en')).toContain('Takvin');

    expect(t('res_food', 'fa')).toBe('غذا');
    expect(t('res_food', 'en')).toBe('Food');
    expect(t('res_energy', 'fa')).toBe('انرژی');
    expect(t('res_energy', 'en')).toBe('Energy');

    expect(t('tab_overview', 'fa')).toBe('نمای کلی');
    expect(t('tab_overview', 'en')).toBe('Overview');
    expect(t('tab_terraforming', 'fa')).toBe('زمینی‌سازی و اقلیم');
    expect(t('tab_terraforming', 'en')).toBe('Terraforming & Climate');
    expect(t('tab_language', 'fa')).toBe('زبان و چیدمان');
    expect(t('tab_language', 'en')).toBe('Language & Layout');
  });

  it('5. t() interpolates {year} and {level} parameters cleanly without mutating the dictionary', () => {
    const originalYearFa = TRANSLATIONS.fa.year_label;
    const originalLevelEn = TRANSLATIONS.en.level_label;

    expect(t('year_label', 'fa', { year: 2045 })).toBe('سال 2045');
    expect(t('year_label', 'en', { year: 2045 })).toBe('Year 2045');
    expect(t('level_label', 'fa', { level: 7 })).toBe('سطح 7');
    expect(t('level_label', 'en', { level: 7 })).toBe('Level 7');
    expect(t('language_switched_notice', 'en', { lang: 'English' })).toBe(
      'Game language switched to English',
    );
    expect(t('year_label', 'en', { year: Number.NaN })).toBe('Year 0');

    expect(TRANSLATIONS.fa.year_label).toBe(originalYearFa);
    expect(TRANSLATIONS.en.level_label).toBe(originalLevelEn);
  });

  it('6. pickLocalizedText() selects the right string for both languages', () => {
    expect(pickLocalizedText('سیاره مادر', 'Homeworld', 'fa')).toBe('سیاره مادر');
    expect(pickLocalizedText('سیاره مادر', 'Homeworld', 'en')).toBe('Homeworld');
    expect(
      pickLocalizedText('سیاره مادر', 'Homeworld', null as unknown as AppLanguage),
    ).toBe('سیاره مادر');
  });

  it('7. formatLocalizedNumber() formats valid numbers in fa and en locales', () => {
    expect(formatLocalizedNumber(12345, 'en')).toBe('12,345');
    expect(formatLocalizedNumber(0, 'en')).toBe('0');

    const formattedFa = formatLocalizedNumber(12345, 'fa');
    expect(formattedFa).toBe(new Intl.NumberFormat('fa-IR').format(12345));
    expect(formatLocalizedNumber(0, 'fa')).toBe('۰');
    expect(formatLocalizedNumber(-0, 'en')).toBe('0');
  });

  it('8. formatLocalizedNumber() safely guards NaN, Infinity, and -Infinity', () => {
    expect(formatLocalizedNumber(Number.NaN, 'en')).toBe('0');
    expect(formatLocalizedNumber(Number.POSITIVE_INFINITY, 'en')).toBe('0');
    expect(formatLocalizedNumber(Number.NEGATIVE_INFINITY, 'en')).toBe('0');

    expect(formatLocalizedNumber(Number.NaN, 'fa')).toBe('۰');
    expect(formatLocalizedNumber(Number.POSITIVE_INFINITY, 'fa')).toBe('۰');
    expect(formatLocalizedNumber(Number.NEGATIVE_INFINITY, 'fa')).toBe('۰');
  });

  it('9. full dictionary parity: every key exists in both TRANSLATIONS.fa and TRANSLATIONS.en with non-empty trimmed strings', () => {
    const faKeys = Object.keys(TRANSLATIONS.fa).sort() as TranslationKey[];
    const enKeys = Object.keys(TRANSLATIONS.en).sort() as TranslationKey[];

    expect(faKeys.length).toBeGreaterThanOrEqual(50);
    expect(faKeys).toEqual(enKeys);

    for (const key of faKeys) {
      expect(typeof TRANSLATIONS.fa[key]).toBe('string');
      expect(TRANSLATIONS.fa[key].trim().length).toBeGreaterThan(0);
      expect(typeof TRANSLATIONS.en[key]).toBe('string');
      expect(TRANSLATIONS.en[key].trim().length).toBeGreaterThan(0);
    }
  });

  it('10. getLocalizationCoverage() reports 100% completeness with matching faCount, enCount, and totalKeys', () => {
    const coverage = getLocalizationCoverage();

    expect(coverage.totalKeys).toBeGreaterThanOrEqual(50);
    expect(coverage.faCount).toBe(coverage.totalKeys);
    expect(coverage.enCount).toBe(coverage.totalKeys);
    expect(coverage.completenessPercent).toBe(100);
  });
});
