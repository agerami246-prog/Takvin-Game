import React, { useState } from 'react';
import { AppLanguage, pickLocalizedText } from '../utils/i18nEngine';
import {
  GLOBAL_DICTIONARY_KEYS,
  GlobalDictionaryKey,
  GlobalLocaleId,
  GlobalLocalizationState,
  INTERNATIONAL_LOCALES,
  evaluateLocalizationCoverage,
  formatCosmicEraLabel,
  formatGlobalCurrency,
  formatGlobalNumber,
  getLocaleDirection,
  translateGlobalKey,
} from '../utils/globalLocalizationEngine';

export interface GlobalLocalizationPanelProps {
  localizationState: GlobalLocalizationState;
  sampleMetrics: {
    year: number;
    food: number;
    materials: number;
    energy: number;
    gold: number;
  };
  language?: AppLanguage;
  onSelectLocale: (localeId: GlobalLocaleId) => void;
  onToggleOption: (
    option: 'useNativeDigits' | 'compactNumbersEnabled' | 'autoDetectRegion',
  ) => void;
  onSaveOverride: (
    localeId: GlobalLocaleId,
    key: GlobalDictionaryKey,
    customText: string,
  ) => void;
  onResetOverrides: (localeId?: GlobalLocaleId) => void;
}

export const GlobalLocalizationPanel: React.FC<GlobalLocalizationPanelProps> = ({
  localizationState,
  sampleMetrics,
  language = 'fa',
  onSelectLocale,
  onToggleOption,
  onSaveOverride,
  onResetOverrides,
}) => {
  const [selectedKey, setSelectedKey] = useState<GlobalDictionaryKey>('game_title');
  const [overrideInput, setOverrideInput] = useState<string>('');

  const direction = getLocaleDirection(localizationState.activeLocaleId);
  const coverage = evaluateLocalizationCoverage(localizationState);
  const activeLocale = coverage.activeLocale;
  const activeOverridesCount = localizationState.customOverrides.filter(
    (entry) => entry.localeId === localizationState.activeLocaleId,
  ).length;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = overrideInput.trim();
    if (!trimmed) {
      return;
    }
    onSaveOverride(localizationState.activeLocaleId, selectedKey, trimmed);
    setOverrideInput('');
  };

  return (
    <div
      dir={direction}
      className={`w-full max-w-2xl mx-auto bg-slate-900/95 border border-slate-700/80 rounded-2xl p-4 text-slate-100 shadow-xl space-y-4 font-sans ${
        direction === 'rtl' ? 'text-right' : 'text-left'
      }`}
    >
      {/* 1. Global Launch Readiness Header */}
      <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-amber-400">
              {pickLocalizedText(
                'بومی‌سازی جهانی و پشتیبانی ۷ زبان',
                'Global Localization & 7-Language Market Pack',
                language,
              )}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {pickLocalizedText(
                `${coverage.supportedLanguagesCount} زبان فعال (${coverage.rtlLanguagesCount} راست‌به‌چپ / ${coverage.ltrLanguagesCount} چپ‌به‌راست)`,
                `${coverage.supportedLanguagesCount} Languages (${coverage.rtlLanguagesCount} RTL / ${coverage.ltrLanguagesCount} LTR)`,
                language,
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
              {pickLocalizedText(coverage.readinessTierFa, coverage.readinessTierEn, language)}
            </span>
            <span className="px-2 py-1 rounded-full text-xs font-mono bg-indigo-500/20 text-indigo-300 border border-indigo-500/40">
              {activeLocale.regionCode} • {activeLocale.currencyCode} ({activeLocale.currencySymbol})
            </span>
          </div>
        </div>

        {/* Dictionary Coverage Bar */}
        <div className="space-y-1">
          <div className="flex justify-between text-xs text-slate-300">
            <span>
              {pickLocalizedText(
                'پوشش واژه‌نامه جهانی',
                'Global Dictionary Coverage',
                language,
              )}
            </span>
            <span className="font-bold text-emerald-300">
              {coverage.overallCoveragePercent}% ({coverage.totalDictionaryKeys}{' '}
              {pickLocalizedText('کلید', 'keys', language)})
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-950 rounded-full overflow-hidden border border-slate-700/60">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${coverage.overallCoveragePercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* 2. 7-Language Selector Grid */}
      <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <h3 className="text-sm font-bold text-sky-400">
            {pickLocalizedText('انتخاب زبان بازار هدف', 'Target Market Language', language)}
          </h3>
          <span className="text-slate-400">
            {pickLocalizedText('تغییرات زبان:', 'Switches:', language)}{' '}
            {localizationState.switchCount}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {INTERNATIONAL_LOCALES.map((locale) => {
            const isActive = locale.id === localizationState.activeLocaleId;
            return (
              <button
                key={locale.id}
                type="button"
                onClick={() => onSelectLocale(locale.id)}
                className={`flex items-center justify-between p-2.5 rounded-xl border text-xs transition cursor-pointer ${
                  isActive
                    ? 'bg-amber-500/15 border-amber-400/70 text-amber-200 shadow-sm'
                    : 'bg-slate-900/70 border-slate-700/60 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <div className={direction === 'rtl' ? 'text-right' : 'text-left'}>
                  <div className="font-bold text-sm">{locale.nativeName}</div>
                  <div className="text-[11px] text-slate-400">
                    {locale.englishName} ({locale.regionCode})
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                    locale.direction === 'rtl'
                      ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                      : 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                  }`}
                >
                  {locale.direction}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Live Localized HUD & Formatting Preview */}
      <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-emerald-400">
            {translateGlobalKey(localizationState, 'game_title')}
          </h3>
          <span className="px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-700 text-xs font-semibold text-amber-300">
            {formatCosmicEraLabel(sampleMetrics.year, localizationState)}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div className="bg-slate-900/80 border border-slate-700/60 rounded-lg p-2">
            <div className="text-slate-400">
              {translateGlobalKey(localizationState, 'res_food')}
            </div>
            <div className="font-bold text-emerald-300 mt-0.5">
              {formatGlobalNumber(sampleMetrics.food, localizationState)}
            </div>
          </div>
          <div className="bg-slate-900/80 border border-slate-700/60 rounded-lg p-2">
            <div className="text-slate-400">
              {translateGlobalKey(localizationState, 'res_materials')}
            </div>
            <div className="font-bold text-sky-300 mt-0.5">
              {formatGlobalNumber(sampleMetrics.materials, localizationState)}
            </div>
          </div>
          <div className="bg-slate-900/80 border border-slate-700/60 rounded-lg p-2">
            <div className="text-slate-400">
              {translateGlobalKey(localizationState, 'res_energy')}
            </div>
            <div className="font-bold text-amber-300 mt-0.5">
              {formatGlobalNumber(sampleMetrics.energy, localizationState)}
            </div>
          </div>
          <div className="bg-slate-900/80 border border-slate-700/60 rounded-lg p-2">
            <div className="text-slate-400">
              {translateGlobalKey(localizationState, 'res_gold')}
            </div>
            <div className="font-bold text-yellow-300 mt-0.5">
              {formatGlobalNumber(sampleMetrics.gold, localizationState)}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-700/60 text-xs">
          <div className="flex items-center gap-2">
            <span className="px-2 py-1 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
              {translateGlobalKey(localizationState, 'nav_galaxy')}
            </span>
            <span className="px-2 py-1 rounded bg-emerald-600/80 text-white font-semibold">
              {translateGlobalKey(localizationState, 'btn_play')}
            </span>
            <span className="px-2 py-1 rounded bg-slate-700 text-slate-200">
              {translateGlobalKey(localizationState, 'btn_save')}
            </span>
          </div>

          <div className="text-slate-300 font-semibold">
            {translateGlobalKey(localizationState, 'market_ready')}:{' '}
            <span className="text-amber-300">
              {formatGlobalCurrency(sampleMetrics.gold, localizationState)}
            </span>
          </div>
        </div>
      </div>

      {/* 4. Regional Formatting Controls & Community Glossary Override */}
      <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-indigo-300">
            {pickLocalizedText(
              'تنظیمات قالب منطقه‌ای و واژه‌نامه سفارشی',
              'Regional Formatting & Custom Glossary',
              language,
            )}
          </h3>
          <span className="text-[11px] text-slate-400">
            {pickLocalizedText('بازنویسی فعال:', 'Active overrides:', language)}{' '}
            {activeOverridesCount} / {coverage.overrideCount}
          </span>
        </div>

        {/* Toggle Pills */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onToggleOption('useNativeDigits')}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
              localizationState.useNativeDigits
                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                : 'bg-slate-900/70 border-slate-700 text-slate-400'
            }`}
          >
            {pickLocalizedText('ارقام بومی', 'Native Digits', language)}:{' '}
            {localizationState.useNativeDigits
              ? pickLocalizedText('روشن', 'ON', language)
              : pickLocalizedText('خاموش', 'OFF', language)}
          </button>

          <button
            type="button"
            onClick={() => onToggleOption('compactNumbersEnabled')}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
              localizationState.compactNumbersEnabled
                ? 'bg-sky-500/20 border-sky-500/50 text-sky-300'
                : 'bg-slate-900/70 border-slate-700 text-slate-400'
            }`}
          >
            {pickLocalizedText('اعداد فشرده (K/M)', 'Compact Numbers', language)}:{' '}
            {localizationState.compactNumbersEnabled
              ? pickLocalizedText('روشن', 'ON', language)
              : pickLocalizedText('خاموش', 'OFF', language)}
          </button>

          <button
            type="button"
            onClick={() => onToggleOption('autoDetectRegion')}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
              localizationState.autoDetectRegion
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                : 'bg-slate-900/70 border-slate-700 text-slate-400'
            }`}
          >
            {pickLocalizedText('تشخیص خودکار منطقه', 'Region Auto-Format', language)}:{' '}
            {localizationState.autoDetectRegion
              ? pickLocalizedText('روشن', 'ON', language)
              : pickLocalizedText('خاموش', 'OFF', language)}
          </button>
        </div>

        {/* Community Glossary Override Form */}
        <form onSubmit={handleSave} className="flex flex-col sm:flex-row gap-2">
          <select
            value={selectedKey}
            onChange={(e) => setSelectedKey(e.target.value as GlobalDictionaryKey)}
            className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
          >
            {GLOBAL_DICTIONARY_KEYS.map((dictKey) => (
              <option key={dictKey} value={dictKey}>
                {dictKey}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={overrideInput}
            maxLength={60}
            onChange={(e) => setOverrideInput(e.target.value)}
            placeholder={translateGlobalKey(localizationState, selectedKey)}
            className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-400"
          />

          <div className="flex items-center gap-1.5">
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition cursor-pointer"
            >
              {pickLocalizedText('ذخیره', 'Save', language)}
            </button>
            <button
              type="button"
              onClick={() => onResetOverrides(localizationState.activeLocaleId)}
              className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-medium transition cursor-pointer"
            >
              {pickLocalizedText('بازنشانی', 'Reset', language)}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default GlobalLocalizationPanel;
