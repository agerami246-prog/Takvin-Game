import React from 'react';
import { Check, Coins, Flame, Globe, Languages, Package, Users, Wheat } from 'lucide-react';
import {
  formatLocalizedNumber,
  getLanguageDirection,
  getLocalizationCoverage,
  normalizeLanguage,
  pickLocalizedText,
  t,
  type AppLanguage,
} from '../utils/i18nEngine';

export interface LanguageSwitcherProps {
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  variant?: 'compact' | 'panel';
}

interface PreviewResourceItem {
  key: 'res_food' | 'res_materials' | 'res_energy' | 'res_gold' | 'res_population';
  sampleAmount: number;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  accentClass: string;
}

const PREVIEW_RESOURCES: PreviewResourceItem[] = [
  {
    key: 'res_food',
    sampleAmount: 2450,
    icon: Wheat,
    accentClass: 'text-emerald-300 border-emerald-400/30 bg-emerald-950/35',
  },
  {
    key: 'res_materials',
    sampleAmount: 1840,
    icon: Package,
    accentClass: 'text-sky-300 border-sky-400/30 bg-sky-950/35',
  },
  {
    key: 'res_energy',
    sampleAmount: 960,
    icon: Flame,
    accentClass: 'text-violet-300 border-violet-400/30 bg-violet-950/35',
  },
  {
    key: 'res_gold',
    sampleAmount: 5320,
    icon: Coins,
    accentClass: 'text-amber-300 border-amber-400/30 bg-amber-950/35',
  },
  {
    key: 'res_population',
    sampleAmount: 14800,
    icon: Users,
    accentClass: 'text-cyan-200 border-cyan-400/30 bg-cyan-950/35',
  },
];

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  language,
  onChangeLanguage,
  variant = 'compact',
}) => {
  const activeLanguage = normalizeLanguage(language);
  const direction = getLanguageDirection(activeLanguage);

  const handleSelect = (nextLang: AppLanguage) => {
    if (nextLang !== activeLanguage) {
      onChangeLanguage(nextLang);
    }
  };

  if (variant === 'compact') {
    return (
      <div
        dir={direction}
        role="group"
        aria-label={t('hud_language', activeLanguage)}
        className="pointer-events-auto inline-flex items-center p-0.5 rounded-full bg-[#070d1c]/90 border border-amber-400/35 shadow-md backdrop-blur-sm"
      >
        <button
          type="button"
          onClick={() => handleSelect('fa')}
          aria-pressed={activeLanguage === 'fa'}
          className={`px-2.5 py-1 min-h-[28px] sm:min-h-[30px] rounded-full text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
            activeLanguage === 'fa'
              ? 'bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 shadow-sm'
              : 'text-slate-300 hover:text-white hover:bg-white/10'
          }`}
        >
          فارسی
        </button>
        <button
          type="button"
          onClick={() => handleSelect('en')}
          aria-pressed={activeLanguage === 'en'}
          className={`px-2.5 py-1 min-h-[28px] sm:min-h-[30px] rounded-full text-[11px] font-bold tracking-wide transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
            activeLanguage === 'en'
              ? 'bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 shadow-sm'
              : 'text-slate-300 hover:text-white hover:bg-white/10'
          }`}
        >
          EN
        </button>
      </div>
    );
  }

  const coverage = getLocalizationCoverage();
  const directionBadgeText = direction === 'rtl' ? 'RTL' : 'LTR';
  const directionLabel =
    direction === 'rtl'
      ? t('lang_direction_rtl', activeLanguage)
      : t('lang_direction_ltr', activeLanguage);

  return (
    <section
      dir={direction}
      aria-label={t('lang_panel_title', activeLanguage)}
      className="w-full rounded-2xl bg-[#070d1c]/95 border border-amber-400/30 p-4 sm:p-5 text-slate-100 shadow-2xl backdrop-blur-md space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3.5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0">
            <Languages className="w-5 h-5 text-amber-300" aria-hidden={true} />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-amber-100 leading-tight">
              {t('lang_panel_title', activeLanguage)}
            </h2>
            <p className="text-xs text-slate-300/90 mt-0.5">
              {t('lang_panel_subtitle', activeLanguage)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-400/40 text-[11px] font-extrabold text-sky-200">
            <Globe className="w-3.5 h-3.5 text-sky-300" aria-hidden={true} />
            <span>{directionBadgeText}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-[11px] font-extrabold text-emerald-200">
            <span>{t('lang_coverage_label', activeLanguage)}:</span>
            <span>
              {formatLocalizedNumber(coverage.completenessPercent, activeLanguage)}%
            </span>
          </span>
        </div>
      </div>

      {/* Active Language & Coverage Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
          <div className="text-[11px] text-slate-400 font-semibold">
            {t('lang_active_label', activeLanguage)}
          </div>
          <div className="mt-1 text-sm font-extrabold text-amber-200">
            {activeLanguage === 'fa'
              ? t('lang_name_fa', activeLanguage)
              : t('lang_name_en', activeLanguage)}
          </div>
        </div>

        <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
          <div className="text-[11px] text-slate-400 font-semibold">
            {t('lang_direction_label', activeLanguage)}
          </div>
          <div className="mt-1 text-sm font-extrabold text-sky-200">
            {directionLabel}
          </div>
        </div>

        <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
          <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
            <span>{t('lang_coverage_label', activeLanguage)}</span>
            <span className="text-emerald-300 font-bold">
              {formatLocalizedNumber(coverage.faCount, activeLanguage)} /{' '}
              {formatLocalizedNumber(coverage.totalKeys, activeLanguage)}
            </span>
          </div>
          <div className="mt-2 h-2 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-300 transition-all ${
                coverage.completenessPercent >= 100
                  ? 'w-full'
                  : coverage.completenessPercent >= 75
                    ? 'w-3/4'
                    : coverage.completenessPercent >= 50
                      ? 'w-1/2'
                      : coverage.completenessPercent > 0
                        ? 'w-1/4'
                        : 'w-0'
              }`}
            />
          </div>
        </div>
      </div>

      {/* Language Selection Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          dir="rtl"
          onClick={() => handleSelect('fa')}
          aria-pressed={activeLanguage === 'fa'}
          className={`group relative flex flex-col justify-between text-right rounded-xl p-4 border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
            activeLanguage === 'fa'
              ? 'bg-amber-500/15 border-amber-400/75 shadow-lg shadow-amber-950/30'
              : 'bg-white/[0.03] border-white/15 hover:bg-white/[0.07] hover:border-amber-400/40'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm sm:text-base font-extrabold text-white">
              فارسی — راست‌به‌چپ
            </span>
            {activeLanguage === 'fa' ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold">
                <Check className="w-3 h-3" aria-hidden={true} />
                <span>{t('lang_selected_badge', 'fa')}</span>
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full bg-white/10 text-slate-300 text-[10px] font-bold">
                RTL
              </span>
            )}
          </div>
          <p className="mt-2 text-xs text-slate-300/90 leading-relaxed">
            نمایش کامل منوها، منابع و اعداد با چیدمان استاندارد راست‌به‌چپ فارسی.
          </p>
        </button>

        <button
          type="button"
          dir="ltr"
          onClick={() => handleSelect('en')}
          aria-pressed={activeLanguage === 'en'}
          className={`group relative flex flex-col justify-between text-left rounded-xl p-4 border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
            activeLanguage === 'en'
              ? 'bg-amber-500/15 border-amber-400/75 shadow-lg shadow-amber-950/30'
              : 'bg-white/[0.03] border-white/15 hover:bg-white/[0.07] hover:border-amber-400/40'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm sm:text-base font-extrabold text-white">
              English — Left-to-Right
            </span>
            {activeLanguage === 'en' ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold">
                <Check className="w-3 h-3" aria-hidden={true} />
                <span>{t('lang_selected_badge', 'en')}</span>
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full bg-white/10 text-slate-300 text-[10px] font-bold">
                LTR
              </span>
            )}
          </div>
          <p className="mt-2 text-xs text-slate-300/90 leading-relaxed">
            Full English menus, resource labels, and number formatting with LTR layout.
          </p>
        </button>
      </div>

      {/* Live Preview of Translated Resource Labels */}
      <div className="rounded-xl bg-black/30 border border-white/10 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-slate-200">
            {t('lang_preview_title', activeLanguage)}
          </span>
          <span className="text-[11px] font-semibold text-amber-300/90">
            {t('year_label', activeLanguage, {
              year: formatLocalizedNumber(1250, activeLanguage),
            })}{' '}
            •{' '}
            {t('level_label', activeLanguage, {
              level: formatLocalizedNumber(8, activeLanguage),
            })}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {PREVIEW_RESOURCES.map(({ key, sampleAmount, icon: Icon, accentClass }) => (
            <div
              key={key}
              className={`rounded-xl border px-2.5 py-2 flex flex-col gap-1 ${accentClass}`}
            >
              <div className="flex items-center gap-1.5 text-[11px] font-bold">
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                <span className="truncate">{t(key, activeLanguage)}</span>
              </div>
              <div className="text-xs font-extrabold text-white">
                {formatLocalizedNumber(sampleAmount, activeLanguage)}
              </div>
            </div>
          ))}
        </div>

        <div className="text-[11px] text-slate-400">
          {pickLocalizedText(
            `${t('app_title', 'fa')} — ${t('app_subtitle', 'fa')}`,
            `${t('app_title', 'en')} — ${t('app_subtitle', 'en')}`,
            activeLanguage,
          )}
        </div>
      </div>
    </section>
  );
};

export default LanguageSwitcher;
