import { describe, it, expect } from 'vitest';
import {
  HUD_TEXT,
  type HudTextKey,
  normalizeHudLanguage,
  getHudText,
  formatCityBannerTitle,
  formatEmptyPlotPrompt,
  formatTrainSoldierLabel,
  formatArmyNavLabel,
} from '../hudLocalizationEngine';

describe('hudLocalizationEngine', () => {
  it('1. ensures every key in HUD_TEXT has non-empty, distinct fa and en values', () => {
    const keys = Object.keys(HUD_TEXT) as HudTextKey[];
    expect(keys.length).toBeGreaterThanOrEqual(28);

    for (const key of keys) {
      const entry = HUD_TEXT[key];
      expect(typeof entry.fa).toBe('string');
      expect(typeof entry.en).toBe('string');
      expect(entry.fa.trim().length).toBeGreaterThan(0);
      expect(entry.en.trim().length).toBeGreaterThan(0);
      expect(entry.fa.trim()).not.toBe(entry.en.trim());
    }
  });

  it('2. ensures no en value in HUD_TEXT contains Persian/Arabic Unicode characters', () => {
    const persianArabicRegex = /[\u0600-\u06FF]/;
    const keys = Object.keys(HUD_TEXT) as HudTextKey[];

    for (const key of keys) {
      expect(persianArabicRegex.test(HUD_TEXT[key].en)).toBe(false);
    }
  });

  it('3. normalizes fa, en, undefined, and unknown language inputs cleanly', () => {
    expect(normalizeHudLanguage('fa')).toBe('fa');
    expect(normalizeHudLanguage('en')).toBe('en');
    expect(normalizeHudLanguage(undefined)).toBe('fa');
    expect(normalizeHudLanguage(null)).toBe('fa');
    expect(normalizeHudLanguage('fr')).toBe('fa');
    expect(normalizeHudLanguage('EN')).toBe('fa');
    expect(normalizeHudLanguage(123)).toBe('fa');
  });

  it('4. returns exact Persian and English strings for key navigation & menu items', () => {
    expect(getHudText('menu', 'fa')).toBe('منو');
    expect(getHudText('menu', 'en')).toBe('Menu');
    expect(getHudText('settingsAndMenu', 'fa')).toBe('منوی بازی و تنظیمات');
    expect(getHudText('settingsAndMenu', 'en')).toBe('Game Menu & Settings');
    expect(getHudText('galaxy', 'fa')).toBe('کهکشان');
    expect(getHudText('galaxy', 'en')).toBe('Galaxy');
    expect(getHudText('quests', 'fa')).toBe('مأموریتها');
    expect(getHudText('quests', 'en')).toBe('Quests');
    expect(getHudText('cloudSaved', 'fa')).toBe('ذخیره ابری فعال');
    expect(getHudText('cloudSaved', 'en')).toBe('Cloud Synced');
  });

  it('5. formats city banner title in both languages and guards NaN/negative levels and empty names', () => {
    expect(formatCityBannerTitle('تخت جمشید', 5, 'fa')).toBe('تخت جمشید - سطح ۵');
    expect(formatCityBannerTitle('Persepolis', 5, 'en')).toBe('Persepolis - Lv. 5');
    expect(formatCityBannerTitle('', NaN, 'fa')).toBe('شهرک - سطح ۱');
    expect(formatCityBannerTitle('   ', -4, 'en')).toBe('Settlement - Lv. 1');
    expect(formatCityBannerTitle('آریا', Infinity, 'fa')).toBe('آریا - سطح ۱');
  });

  it('6. formats empty plot prompt cleanly in both languages with sanitization', () => {
    expect(formatEmptyPlotPrompt(3, 'fa')).toBe('زمین خالی (کلیک برای ساخت) (۳)');
    expect(formatEmptyPlotPrompt(3, 'en')).toBe('Empty Plot (Tap to Build) (3)');
    expect(formatEmptyPlotPrompt(-2, 'fa')).toBe('زمین خالی (کلیک برای ساخت) (۰)');
    expect(formatEmptyPlotPrompt(NaN, 'en')).toBe('Empty Plot (Tap to Build) (0)');
  });

  it('7. formats train soldier and army nav labels cleanly in both languages and guards invalid numbers', () => {
    expect(formatTrainSoldierLabel(15, 23, 'fa')).toBe('ساخت سرباز (۱۵ انرژی • ۲۳)');
    expect(formatTrainSoldierLabel(15, 23, 'en')).toBe('Train Soldier (15 Energy • 23)');
    expect(formatTrainSoldierLabel(NaN, -5, 'fa')).toBe('ساخت سرباز (۰ انرژی • ۰)');
    expect(formatTrainSoldierLabel(-10, Infinity, 'en')).toBe('Train Soldier (0 Energy • 0)');

    expect(formatArmyNavLabel(23, 'fa')).toBe('ارتش (۲۳)');
    expect(formatArmyNavLabel(23, 'en')).toBe('Army (23)');
    expect(formatArmyNavLabel(-3, 'fa')).toBe('ارتش (۰)');
    expect(formatArmyNavLabel(NaN, 'en')).toBe('Army (0)');
  });

  it('8. guarantees deterministic repeatability across repeated calls', () => {
    const first = {
      bannerFa: formatCityBannerTitle('پارس', 12, 'fa'),
      bannerEn: formatCityBannerTitle('Pars', 12, 'en'),
      plotFa: formatEmptyPlotPrompt(4, 'fa'),
      trainEn: formatTrainSoldierLabel(20, 7, 'en'),
      armyFa: formatArmyNavLabel(42, 'fa'),
    };
    const second = {
      bannerFa: formatCityBannerTitle('پارس', 12, 'fa'),
      bannerEn: formatCityBannerTitle('Pars', 12, 'en'),
      plotFa: formatEmptyPlotPrompt(4, 'fa'),
      trainEn: formatTrainSoldierLabel(20, 7, 'en'),
      armyFa: formatArmyNavLabel(42, 'fa'),
    };

    expect(first).toEqual(second);
  });
});
