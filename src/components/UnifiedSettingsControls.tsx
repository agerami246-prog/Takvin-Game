import React, { useState } from 'react';
import {
  AlertTriangle,
  Gauge,
  Globe,
  RotateCcw,
  ShieldCheck,
  Snowflake,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { type AppLanguage } from '../utils/i18nEngine';
import { getHudText } from '../utils/hudLocalizationEngine';
import type { AudioVfxSettings } from '../utils/audioVfxEngine';
import type { ThermalPresetId } from '../utils/thermalPerformanceEngine';
import { clearTemporaryAppCaches } from '../utils/reducedMotionAndCacheUtils';

export interface UnifiedSettingsControlsProps {
  language: AppLanguage;
  isMuted: boolean;
  onToggleMute: () => void;
  audioVfxSettings?: AudioVfxSettings;
  onUpdateAudioVfxSettings?: (next: AudioVfxSettings) => void;
  graphicsQuality: 'high' | 'medium' | 'low';
  onToggleGraphicsQuality?: () => void;
  activeThermalPresetId?: ThermalPresetId;
  onToggleThermalMode?: () => void;
  showPerformanceDiagnostics?: boolean;
  onTogglePerformanceDiagnostics?: () => void;
  reducedMotion?: boolean;
  onToggleReducedMotion?: () => void;
  onChangeLanguage: (lang: AppLanguage) => void;
  onClearTempCache?: () => string | void;
  onResetWorldConfirmed?: () => Promise<void> | void;
  onOpenPrivacyPolicy?: () => void;
  onTactileFeedback?: () => void;
}

export const UnifiedSettingsControls: React.FC<UnifiedSettingsControlsProps> = ({
  language,
  isMuted,
  onToggleMute,
  audioVfxSettings,
  onUpdateAudioVfxSettings,
  graphicsQuality,
  onToggleGraphicsQuality,
  activeThermalPresetId = 'balanced',
  onToggleThermalMode,
  showPerformanceDiagnostics = false,
  onTogglePerformanceDiagnostics,
  reducedMotion = false,
  onToggleReducedMotion,
  onChangeLanguage,
  onClearTempCache,
  onResetWorldConfirmed,
  onOpenPrivacyPolicy,
  onTactileFeedback,
}) => {
  const activeLang: AppLanguage = language === 'en' ? 'en' : 'fa';
  const [cacheNotice, setCacheNotice] = useState<string | null>(null);
  const [resetStep, setResetStep] = useState<'idle' | 'confirm'>('idle');
  const [resetAck, setResetAck] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const masterPct = Math.round((audioVfxSettings?.masterVolume ?? 0.85) * 100);
  const musicPct = Math.round((audioVfxSettings?.musicVolume ?? 0.7) * 100);
  const sfxPct = Math.round((audioVfxSettings?.sfxVolume ?? 0.8) * 100);
  const ambientPct = Math.round((audioVfxSettings?.ambientVolume ?? 0.65) * 100);

  const handleVolumeChange = (
    key: 'masterVolume' | 'musicVolume' | 'sfxVolume' | 'ambientVolume',
    percentValue: number,
  ) => {
    if (!audioVfxSettings || !onUpdateAudioVfxSettings) return;
    const safePct = Number.isFinite(percentValue) ? Math.max(0, Math.min(100, Math.round(percentValue))) : 0;
    onUpdateAudioVfxSettings({
      ...audioVfxSettings,
      [key]: safePct / 100,
    });
  };

  const handleClearCacheClick = () => {
    onTactileFeedback?.();
    if (onClearTempCache) {
      const msg = onClearTempCache();
      setCacheNotice(
        typeof msg === 'string' && msg.trim().length > 0
          ? msg
          : 'کش موقت با موفقیت پاک‌سازی شد. پیشرفت سیاره شما محفوظ است.',
      );
      return;
    }
    const result = clearTemporaryAppCaches();
    setCacheNotice(result.messageFa);
  };

  const handleExecuteReset = async () => {
    if (!resetAck || isResetting || !onResetWorldConfirmed) return;
    onTactileFeedback?.();
    setIsResetting(true);
    setResetError(null);
    try {
      await onResetWorldConfirmed();
      setResetStep('idle');
      setResetAck(false);
    } catch (err) {
      setResetError(
        err instanceof Error && err.message.trim().length > 0 && !err.message.startsWith('{')
          ? err.message
          : 'بازنشانی سیو با خطا مواجه شد. لطفاً دوباره تلاش کنید.',
      );
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* صدا و موسیقی (Mute + 4 Sliders) */}
      <section
        aria-label={activeLang === 'en' ? 'Sound and Music' : 'صدا و موسیقی'}
        className="rounded-xl border border-amber-500/25 bg-slate-900/80 p-3.5 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-amber-300">
            {isMuted ? (
              <VolumeX className="h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
            )}
            <span>{activeLang === 'en' ? 'Sound & Music' : 'صدا و موسیقی'}</span>
          </div>
          <span
            className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
              isMuted
                ? 'bg-rose-500/20 text-rose-300'
                : 'bg-emerald-500/20 text-emerald-300'
            }`}
          >
            {isMuted
              ? activeLang === 'en' ? 'MUTED' : 'بی‌صدا'
              : activeLang === 'en' ? 'ACTIVE' : 'فعال'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            onTactileFeedback?.();
            onToggleMute();
          }}
          aria-pressed={!isMuted}
          className={`min-h-[44px] flex w-full items-center justify-between rounded-xl border px-4 py-2.5 text-sm font-semibold transition cursor-pointer ${
            isMuted
              ? 'border-rose-500/40 bg-rose-950/35 text-rose-200 hover:border-rose-400/60'
              : 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200 hover:border-emerald-400/60'
          }`}
        >
          <span>
            {isMuted
              ? getHudText('muted', activeLang)
              : getHudText('soundOn', activeLang)}
          </span>
          <span className="rounded-md bg-black/30 px-2.5 py-0.5 text-xs font-extrabold">
            {isMuted ? 'OFF' : 'ON'}
          </span>
        </button>

        {audioVfxSettings && onUpdateAudioVfxSettings && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
            <label className="rounded-lg bg-slate-950/75 border border-white/10 px-3 py-2 space-y-1 block">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-200">
                <span>{activeLang === 'en' ? 'Master Volume' : 'صدای کل'}</span>
                <span className="text-amber-300 tabular-nums">{masterPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={masterPct}
                onChange={(e) => handleVolumeChange('masterVolume', Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </label>

            <label className="rounded-lg bg-slate-950/75 border border-white/10 px-3 py-2 space-y-1 block">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-200">
                <span>{activeLang === 'en' ? 'Music Volume' : 'موسیقی متن'}</span>
                <span className="text-amber-300 tabular-nums">{musicPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={musicPct}
                onChange={(e) => handleVolumeChange('musicVolume', Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </label>

            <label className="rounded-lg bg-slate-950/75 border border-white/10 px-3 py-2 space-y-1 block">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-200">
                <span>{activeLang === 'en' ? 'SFX Volume' : 'افکت‌های صوتی'}</span>
                <span className="text-amber-300 tabular-nums">{sfxPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={sfxPct}
                onChange={(e) => handleVolumeChange('sfxVolume', Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </label>

            <label className="rounded-lg bg-slate-950/75 border border-white/10 px-3 py-2 space-y-1 block">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-200">
                <span>{activeLang === 'en' ? 'Ambient Sound' : 'صدای محیطی شب و روز'}</span>
                <span className="text-amber-300 tabular-nums">{ambientPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={ambientPct}
                onChange={(e) => handleVolumeChange('ambientVolume', Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </label>
          </div>
        )}
      </section>

      {/* زبان بازی */}
      <section
        aria-label={getHudText('language', activeLang)}
        className="rounded-xl border border-amber-500/25 bg-slate-900/80 p-3.5 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-amber-300">
            <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{getHudText('language', activeLang)}</span>
          </span>
          <span className="text-[11px] font-bold text-slate-400">
            {activeLang === 'fa' ? 'چیدمان RTL' : 'LTR Layout'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              onTactileFeedback?.();
              onChangeLanguage('fa');
            }}
            aria-pressed={activeLang === 'fa'}
            className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
              activeLang === 'fa'
                ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                : 'border-slate-700/80 bg-slate-950/70 text-slate-300 hover:border-amber-500/40'
            }`}
          >
            فارسی (FA)
          </button>
          <button
            type="button"
            onClick={() => {
              onTactileFeedback?.();
              onChangeLanguage('en');
            }}
            aria-pressed={activeLang === 'en'}
            className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
              activeLang === 'en'
                ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                : 'border-slate-700/80 bg-slate-950/70 text-slate-300 hover:border-amber-500/40'
            }`}
          >
            English (EN)
          </button>
        </div>
      </section>

      {/* گرافیک، مصرف باتری، Reduced Motion و آمار عملکرد GPU */}
      <section
        aria-label={activeLang === 'en' ? 'Graphics and Accessibility' : 'گرافیک، باتری و دسترسی‌پذیری'}
        className="space-y-2"
      >
        {onToggleThermalMode && (
          <button
            type="button"
            role="switch"
            aria-checked={activeThermalPresetId === 'ultra_cool'}
            onClick={() => {
              onTactileFeedback?.();
              onToggleThermalMode();
            }}
            className={`min-h-[44px] w-full flex items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-start text-xs sm:text-sm font-semibold transition cursor-pointer ${
              activeThermalPresetId === 'ultra_cool'
                ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-100'
                : 'border-slate-700/80 bg-slate-900/85 text-slate-200 hover:border-cyan-500/40'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <Snowflake className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {activeLang === 'en'
                  ? 'Thermal / Auto-Lite Low-Power Mode'
                  : 'حالت کم‌مصرف / Auto-Lite'}
              </span>
            </span>
            <span className="shrink-0 rounded-md border border-current/25 px-2 py-0.5 text-[11px] font-extrabold">
              {activeThermalPresetId === 'ultra_cool'
                ? activeLang === 'en' ? 'ON · 30 FPS' : 'فعال · ۳۰ FPS'
                : activeLang === 'en' ? 'OFF' : 'خاموش'}
            </span>
          </button>
        )}

        {onToggleGraphicsQuality && (
          <button
            type="button"
            onClick={() => {
              onTactileFeedback?.();
              onToggleGraphicsQuality();
            }}
            className="min-h-[44px] w-full flex items-center justify-between gap-2.5 rounded-xl border border-sky-500/35 bg-slate-900/85 px-3.5 py-2.5 text-start text-xs sm:text-sm font-semibold text-sky-100 transition hover:border-sky-400/60 cursor-pointer"
          >
            <span className="truncate">
              {activeLang === 'en' ? '3D Render Quality' : 'کیفیت رندر دنیای سه‌بعدی'}
            </span>
            <span className="shrink-0 rounded-md border border-sky-400/40 bg-sky-500/15 px-2.5 py-0.5 text-xs font-extrabold text-sky-200">
              {graphicsQuality === 'high'
                ? activeLang === 'en' ? 'High' : 'بالا'
                : graphicsQuality === 'medium'
                  ? activeLang === 'en' ? 'Medium' : 'متوسط'
                  : activeLang === 'en' ? 'Low (Mobile)' : 'پایین (موبایل)'}
            </span>
          </button>
        )}

        {onToggleReducedMotion && (
          <button
            type="button"
            role="switch"
            data-testid="settings-reduced-motion-toggle"
            aria-checked={reducedMotion}
            onClick={() => {
              onTactileFeedback?.();
              onToggleReducedMotion();
            }}
            className={`min-h-[44px] w-full flex items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-start text-xs sm:text-sm font-semibold transition cursor-pointer ${
              reducedMotion
                ? 'border-amber-400/60 bg-amber-500/15 text-amber-100'
                : 'border-slate-700/80 bg-slate-900/85 text-slate-200 hover:border-amber-400/45'
            }`}
          >
            <span className="truncate">
              {activeLang === 'en'
                ? 'Reduce Motion & Animations'
                : 'کاهش حرکت و انیمیشن (Reduced Motion)'}
            </span>
            <span className="shrink-0 rounded-md border border-current/25 px-2 py-0.5 text-[11px] font-extrabold">
              {reducedMotion
                ? activeLang === 'en' ? 'ON' : 'فعال'
                : activeLang === 'en' ? 'OFF' : 'خاموش'}
            </span>
          </button>
        )}

        {onTogglePerformanceDiagnostics && (
          <button
            type="button"
            role="switch"
            aria-checked={showPerformanceDiagnostics}
            onClick={() => {
              onTactileFeedback?.();
              onTogglePerformanceDiagnostics();
            }}
            className={`min-h-[44px] w-full flex items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-start text-xs sm:text-sm font-semibold transition cursor-pointer ${
              showPerformanceDiagnostics
                ? 'border-cyan-400/60 bg-cyan-950/35 text-cyan-100'
                : 'border-slate-700/80 bg-slate-900/85 text-slate-200 hover:border-cyan-500/45'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <Gauge className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {activeLang === 'en'
                  ? 'GPU Performance Stats (FPS / DC)'
                  : 'نمایش آمار عملکرد GPU (FPS / DC)'}
              </span>
            </span>
            <span className="shrink-0 rounded-md border border-current/25 px-2 py-0.5 text-[11px] font-extrabold">
              {showPerformanceDiagnostics
                ? activeLang === 'en' ? 'ON' : 'فعال'
                : activeLang === 'en' ? 'OFF' : 'خاموش'}
            </span>
          </button>
        )}
      </section>

      {/* پاک‌سازی کش موقت، بازنشانی کامل سیو (دومرحله‌ای) و سیاست حریم خصوصی */}
      <section
        aria-label={activeLang === 'en' ? 'Storage & Privacy' : 'حافظه، بازنشانی سیو و حریم خصوصی'}
        className="rounded-xl border border-slate-700/80 bg-slate-900/75 p-3 space-y-2.5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="settings-clear-temp-cache-btn"
            onClick={handleClearCacheClick}
            className="min-h-[44px] w-full flex items-center justify-center gap-2 rounded-xl border border-cyan-500/35 bg-cyan-950/35 hover:bg-cyan-950/55 px-3 py-2 text-xs font-extrabold text-cyan-100 transition cursor-pointer"
          >
            <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{activeLang === 'en' ? 'Clear Temp Cache' : 'پاک‌سازی کش موقت'}</span>
          </button>

          {onOpenPrivacyPolicy && (
            <button
              type="button"
              data-testid="settings-privacy-policy-btn"
              onClick={() => {
                onTactileFeedback?.();
                onOpenPrivacyPolicy();
              }}
              className="min-h-[44px] w-full flex items-center justify-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-950/35 hover:bg-emerald-950/55 px-3 py-2 text-xs font-extrabold text-emerald-100 transition cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{activeLang === 'en' ? 'Privacy Policy' : 'سیاست حریم خصوصی'}</span>
            </button>
          )}
        </div>

        {cacheNotice && (
          <div
            role="status"
            className="rounded-xl border border-emerald-400/40 bg-emerald-950/40 px-3 py-2 text-[11.5px] leading-relaxed text-emerald-100"
          >
            {cacheNotice}
          </div>
        )}

        {onResetWorldConfirmed && (
          <div className="pt-1 border-t border-white/10">
            {resetStep === 'idle' ? (
              <button
                type="button"
                data-testid="settings-reset-save-trigger"
                onClick={() => {
                  onTactileFeedback?.();
                  setResetAck(false);
                  setResetError(null);
                  setResetStep('confirm');
                }}
                className="min-h-[44px] w-full flex items-center justify-center gap-2 rounded-xl border border-rose-500/45 bg-rose-950/35 hover:bg-rose-950/55 px-3 py-2 text-xs font-extrabold text-rose-200 transition cursor-pointer"
              >
                <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {activeLang === 'en'
                    ? 'Reset Save (Start Fresh)'
                    : 'بازنشانی کامل سیو (شروع از صفر)'}
                </span>
              </button>
            ) : (
              <div className="rounded-xl border border-rose-500/55 bg-rose-950/45 p-3 space-y-2.5">
                <div className="flex items-start gap-2 text-xs font-bold text-rose-100">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300 mt-0.5" aria-hidden="true" />
                  <p className="leading-relaxed">
                    {activeLang === 'en'
                      ? 'Confirming will permanently reset your active planet save on this device (and cloud if online). Are you sure?'
                      : 'با تأیید نهایی، سیو فعلی این سیاره به‌طور کامل پاک شده و به صفحه ساخت سیاره جدید بازمی‌گردید.'}
                  </p>
                </div>

                <label className="flex items-center gap-2 text-xs text-rose-100 cursor-pointer min-h-[44px]">
                  <input
                    type="checkbox"
                    checked={resetAck}
                    onChange={(e) => setResetAck(e.target.checked)}
                    className="h-4 w-4 accent-rose-500 shrink-0"
                  />
                  <span>
                    {activeLang === 'en'
                      ? 'I understand and want to start from scratch.'
                      : 'مطمئن هستم و می‌خواهم از صفر شروع کنم.'}
                  </span>
                </label>

                {resetError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-amber-400/50 bg-amber-950/50 px-2.5 py-2 text-[11px] text-amber-100 leading-relaxed"
                  >
                    {resetError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isResetting}
                    onClick={() => {
                      setResetStep('idle');
                      setResetAck(false);
                      setResetError(null);
                    }}
                    className="min-h-[44px] rounded-xl border border-white/15 bg-slate-900/90 px-3 py-2 text-xs font-bold text-slate-200 cursor-pointer disabled:opacity-50"
                  >
                    {activeLang === 'en' ? 'Cancel' : 'انصراف'}
                  </button>
                  <button
                    type="button"
                    data-testid="settings-reset-save-confirm"
                    disabled={!resetAck || isResetting}
                    onClick={() => {
                      void handleExecuteReset();
                    }}
                    className="min-h-[44px] rounded-xl border border-rose-300/60 bg-rose-600 hover:bg-rose-500 px-3 py-2 text-xs font-black text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    {isResetting
                      ? activeLang === 'en' ? 'Resetting…' : 'در حال پاک‌سازی…'
                      : activeLang === 'en' ? 'Confirm Reset' : 'تأیید بازنشانی'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};

export default UnifiedSettingsControls;
