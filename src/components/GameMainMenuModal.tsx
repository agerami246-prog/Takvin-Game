import React, { useEffect, useState } from 'react';
import { Compass, Globe, PlusCircle, RotateCcw, ShieldCheck } from 'lucide-react';
import { type AppLanguage, getLanguageDirection } from '../utils/i18nEngine';
import { getHudText } from '../utils/hudLocalizationEngine';
import type { AudioVfxSettings } from '../utils/audioVfxEngine';
import type { ThermalPresetId } from '../utils/thermalPerformanceEngine';
import type { WorldQuickAccessSummary } from '../utils/progressiveUnlockEngine';
import { playGameSfx, triggerMicroHaptic } from '../utils/gameAudioAndFeelEngine';
import { dispatchDiegeticCameraFlyTo } from '../utils/diegeticWorld/diegeticCameraFlyToEngine';
import { getDiegeticLandmarksForBatch } from '../utils/diegeticWorld/diegeticLandmarkRegistry';
import { ResponsiveModalShell } from './ResponsiveModalShell';
import { PrivacyPolicyContent } from './PrivacyPolicyContent';
import { UnifiedSettingsControls } from './UnifiedSettingsControls';

export type GameMenuUnifiedSection = 'settings' | 'about' | 'credits' | 'privacy';

export interface GameMainMenuModalProps {
  isOpen: boolean;
  language: AppLanguage;
  isMuted: boolean;
  cloudSyncLabel?: string;
  unreadNotificationsCount?: number;
  initialSection?: GameMenuUnifiedSection;
  audioVfxSettings?: AudioVfxSettings;
  onUpdateAudioVfxSettings?: (next: AudioVfxSettings) => void;
  graphicsQuality?: 'high' | 'medium' | 'low';
  onToggleGraphicsQuality?: () => void;
  activeThermalPresetId?: ThermalPresetId;
  onToggleThermalMode?: () => void;
  showPerformanceDiagnostics?: boolean;
  onTogglePerformanceDiagnostics?: () => void;
  reducedMotion?: boolean;
  onToggleReducedMotion?: () => void;
  onClearTempCache?: () => string | void;
  onResetWorldConfirmed?: () => Promise<void> | void;
  hasSecurityAlert?: boolean;
  saveIntegrityChecksumLabel?: string;
  onOpenSaveSecurity?: () => void;
  onOpenApkDiagnostics?: () => void;
  onOpenMobileReleaseDiagnostics?: () => void;
  onClose: () => void;
  onChangeLanguage: (lang: AppLanguage) => void;
  onToggleMute: () => void;
  onOpenProfile: () => void;
  onOpenGuide: () => void;
  onReplayStartGuide?: () => void;
  onOpenCloudSave: () => void;
  onOpenWorldMap?: () => void;
  onOpenShop?: () => void;
  onOpenNotifications?: () => void;
  onOpenTerraformingPreview?: () => void;
  worldQuickSummary?: WorldQuickAccessSummary | null;
  onStartNewPlanet?: () => void;
  onSelectActivePlanet?: (planetId: string) => void;
  showSkyIslandEntry?: boolean;
  isSkyIslandConstructed?: boolean;
  onOpenSkyIsland?: () => void;
  onOpenTacticalSiege?: () => void;
}

export const GameMainMenuModal: React.FC<GameMainMenuModalProps> = ({
  isOpen,
  language,
  isMuted,
  cloudSyncLabel,
  unreadNotificationsCount = 0,
  initialSection = 'settings',
  audioVfxSettings,
  onUpdateAudioVfxSettings,
  graphicsQuality = 'high',
  onToggleGraphicsQuality,
  activeThermalPresetId = 'balanced',
  onToggleThermalMode,
  showPerformanceDiagnostics = false,
  onTogglePerformanceDiagnostics,
  reducedMotion = false,
  onToggleReducedMotion,
  onClearTempCache,
  onResetWorldConfirmed,
  hasSecurityAlert = false,
  saveIntegrityChecksumLabel,
  onOpenSaveSecurity,
  onOpenApkDiagnostics,
  onOpenMobileReleaseDiagnostics,
  onClose,
  onChangeLanguage,
  onToggleMute,
  onOpenProfile,
  onOpenGuide,
  onReplayStartGuide,
  onOpenCloudSave,
  onOpenWorldMap,
  onOpenShop,
  onOpenNotifications,
  onOpenTerraformingPreview,
  worldQuickSummary,
  onStartNewPlanet,
  onSelectActivePlanet,
  showSkyIslandEntry = false,
  isSkyIslandConstructed = false,
  onOpenSkyIsland,
  onOpenTacticalSiege,
}) => {
  // پراپ‌های گیم‌پلی قدیمی برای سازگاری عقب‌رو حفظ شده اما دیگر دکمه منو رندر نمی‌کنند (منتقل به سیاره سه‌بعدی)
  void onOpenWorldMap;
  void onOpenShop;
  void onOpenTerraformingPreview;
  void showSkyIslandEntry;
  void isSkyIslandConstructed;
  void onOpenSkyIsland;
  void onOpenTacticalSiege;
  const [activeSection, setActiveSection] = useState<GameMenuUnifiedSection>(initialSection);

  useEffect(() => {
    if (isOpen) {
      setActiveSection(initialSection);
    }
  }, [isOpen, initialSection]);

  const dir = getLanguageDirection(language);
  const activeLang: AppLanguage = language === 'en' ? 'en' : 'fa';

  const triggerTactileFeedback = () => {
    try {
      if (!isMuted) {
        playGameSfx('ui_tap');
        triggerMicroHaptic('light');
      }
    } catch {
      // Safe fallback if audio context is unavailable
    }
  };

  const handleActionAndClose = (handler?: () => void) => {
    triggerTactileFeedback();
    if (handler) {
      handler();
    }
    onClose();
  };

  const handleSelectSection = (section: GameMenuUnifiedSection) => {
    triggerTactileFeedback();
    setActiveSection(section);
  };

  const handleDismiss = () => {
    triggerTactileFeedback();
    onClose();
  };

  return (
    <ResponsiveModalShell
      isOpen={isOpen}
      onClose={handleDismiss}
      dir={dir}
      size="md"
      zIndex={55}
      backStackId="game-main-menu-modal"
      titleFa={getHudText('settingsAndMenu', activeLang)}
      subtitleFa={
        activeLang === 'en'
          ? 'Unified Game Settings, About & Credits'
          : 'منوی سه خط · تنظیمات داخلی، معرفی بازی و تیتراژ پایانی'
      }
      closeLabelFa={getHudText('close', activeLang)}
      className="border-amber-500/40 bg-gradient-to-b from-slate-900 via-slate-950 to-black text-amber-50 shadow-[0_0_40px_rgba(245,158,11,0.2)]"
      headerClassName="border-amber-500/25 bg-amber-950/35"
      bodyClassName="space-y-4 p-4 sm:p-5"
      footerClassName="border-amber-500/20 bg-slate-950/90"
      headerIcon={
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
          <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <line x1="4" y1="6" x2="20" y2="6" />
            <line x1="4" y1="12" x2="20" y2="12" />
            <line x1="4" y1="18" x2="20" y2="18" />
          </svg>
        </span>
      }
      footer={
        <button
          type="button"
          onClick={handleDismiss}
          className="min-h-[44px] w-full rounded-xl border border-amber-500/35 bg-amber-500/15 py-2.5 text-sm font-bold text-amber-200 transition hover:bg-amber-500/25 hover:text-amber-50 cursor-pointer"
        >
          {getHudText('close', activeLang)}
        </button>
      }
    >
      {/* بخش فوری مدیریت دنیاها، وضعیت سیو فعلی و ساخت سیاره جدید (بالای منو بدون نیاز به اسکرول) */}
      {(worldQuickSummary || onStartNewPlanet) && (
        <section
          aria-label={activeLang === 'en' ? 'World Manager & Current Save' : 'مدیریت دنیاها و وضعیت سیو فعلی'}
          className="rounded-2xl border border-cyan-400/40 bg-gradient-to-l from-cyan-950/55 via-slate-900/90 to-slate-950/90 p-3.5 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-center gap-1.5 text-xs sm:text-sm font-black text-cyan-200 truncate">
                <Globe className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {worldQuickSummary?.planetName ?? (activeLang === 'en' ? 'Active World' : 'دنیای فعال')}
                </span>
              </div>
                <div className="text-[11px] text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                {worldQuickSummary && (
                  <>
                    <span>{worldQuickSummary.seedTitleFa}</span>
                    <span>·</span>
                    <span>
                      سطح {worldQuickSummary.playerLevel.toLocaleString('fa-IR')} · عصر{' '}
                      {worldQuickSummary.era.toLocaleString('fa-IR')}
                    </span>
                    <span>·</span>
                  </>
                )}
                <span className="text-emerald-300 font-bold">
                  {cloudSyncLabel ?? worldQuickSummary?.syncLabel ?? 'ذخیره خودکار فعال'}
                </span>
              </div>
              {worldQuickSummary && (
                <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-bold text-slate-200 tabular-nums">
                  {typeof worldQuickSummary.mainHouseLevel === 'number' && (
                    <span>
                      🏛️ خانه اصلی: سطح {worldQuickSummary.mainHouseLevel.toLocaleString('fa-IR')}
                    </span>
                  )}
                  {typeof worldQuickSummary.population === 'number' && (
                    <span>
                      👥 جمعیت: {worldQuickSummary.population.toLocaleString('fa-IR')}
                    </span>
                  )}
                  {typeof worldQuickSummary.buildingsCount === 'number' && (
                    <span>
                      🏗️ بناها: {worldQuickSummary.buildingsCount.toLocaleString('fa-IR')}
                    </span>
                  )}
                </div>
              )}
            </div>

            {onStartNewPlanet && (
              <button
                type="button"
                data-testid="main-menu-create-new-planet"
                onClick={() => handleActionAndClose(onStartNewPlanet)}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black shadow-md transition active:scale-95 shrink-0 cursor-pointer"
              >
                <PlusCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>ساخت سیاره جدید</span>
              </button>
            )}
          </div>

          {worldQuickSummary && worldQuickSummary.ownedPlanets.length > 1 && onSelectActivePlanet && (
            <div className="flex items-center gap-1.5 overflow-x-auto pt-1 border-t border-white/10 no-scrollbar">
              {worldQuickSummary.ownedPlanets.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleActionAndClose(() => onSelectActivePlanet(item.id))}
                  className={`min-h-[38px] px-2.5 py-1 rounded-xl border text-[11px] font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition ${
                    item.isActive
                      ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                      : 'bg-slate-900/80 hover:bg-slate-800 border-white/15 text-slate-200'
                  }`}
                >
                  <span aria-hidden="true">{item.icon}</span>
                  <span>{item.name}</span>
                </button>
              ))}
            </div>
          )}

          {/* دسترسی سریع پرواز دوربین به مکان‌های زنده سه‌بعدی سیاره (به‌جای منوی متنی) */}
          <div className="pt-2 border-t border-white/10 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
              <Compass className="w-3.5 h-3.5 text-cyan-300 shrink-0" aria-hidden="true" />
              <span>
                {activeLang === 'en'
                  ? 'Fly Camera to 3D Planet Landmarks'
                  : 'پرواز دوربین به مکان‌های زنده روی سیاره سه‌بعدی'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {getDiegeticLandmarksForBatch(2).map((landmark) => (
                <button
                  key={landmark.id}
                  type="button"
                  data-testid={`menu-flyto-${landmark.id}`}
                  onClick={() =>
                    handleActionAndClose(() => {
                      dispatchDiegeticCameraFlyTo(landmark.id, 0, 0, {
                        openActionRingOnArrive: true,
                      });
                    })
                  }
                  className="min-h-[38px] px-2.5 py-1 rounded-xl border border-cyan-400/35 bg-slate-900/90 hover:bg-cyan-950/60 hover:border-cyan-300 text-[11px] font-extrabold text-cyan-100 inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <span aria-hidden="true">{landmark.icon}</span>
                  <span>{activeLang === 'en' ? landmark.titleEn : landmark.titleFa}</span>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

          {/* ردیف‌های اصلی منوی سه خط (Mobile-Friendly RTL Rows با حداقل ارتفاع 44px) */}
          <nav
            aria-label={
              activeLang === 'en' ? 'Internal game menu sections' : 'بخش‌های منوی سه خط بازی'
            }
            className="flex flex-col gap-2"
          >
            <button
              type="button"
              onClick={() => handleSelectSection('settings')}
              aria-pressed={activeSection === 'settings'}
              className={`min-h-[44px] w-full flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-start transition cursor-pointer ${
                activeSection === 'settings'
                  ? 'border-amber-400 bg-gradient-to-l from-amber-500/25 to-amber-500/10 text-amber-100 shadow-[0_0_15px_rgba(245,158,11,0.2)]'
                  : 'border-slate-800 bg-slate-900/75 text-slate-200 hover:border-amber-500/40 hover:bg-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span
                  aria-hidden="true"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 border border-amber-400/30 text-base"
                >
                  ⚙️
                </span>
                <span className="min-w-0">
                  <span className="block text-xs sm:text-sm font-extrabold truncate">
                    {activeLang === 'en'
                      ? 'Internal Game Settings (تنظیمات داخلی بازی)'
                      : 'تنظیمات داخلی بازی (Settings)'}
                  </span>
                  <span className="block text-[11px] text-slate-300/80 truncate">
                    {activeLang === 'en'
                      ? 'Sound & music, language switcher, graphics & save security'
                      : 'صدا و موسیقی، زبان بازی، گرافیک، امنیت ذخیره و تشخیص APK'}
                  </span>
                </span>
              </span>
              <span className="shrink-0 rounded-lg bg-amber-400/20 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                {activeSection === 'settings'
                  ? activeLang === 'en'
                    ? 'Active'
                    : 'فعال'
                  : activeLang === 'en'
                    ? 'Open'
                    : 'مشاهده'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectSection('about')}
              aria-pressed={activeSection === 'about'}
              className={`min-h-[44px] w-full flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-start transition cursor-pointer ${
                activeSection === 'about'
                  ? 'border-cyan-400 bg-gradient-to-l from-cyan-500/25 to-cyan-500/10 text-cyan-100 shadow-[0_0_15px_rgba(34,211,238,0.2)]'
                  : 'border-slate-800 bg-slate-900/75 text-slate-200 hover:border-cyan-500/40 hover:bg-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span
                  aria-hidden="true"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-base"
                >
                  🪐
                </span>
                <span className="min-w-0">
                  <span className="block text-xs sm:text-sm font-extrabold truncate">
                    {activeLang === 'en'
                      ? 'About the Game (معرفی بازی)'
                      : 'معرفی بازی (About / Intro)'}
                  </span>
                  <span className="block text-[11px] text-slate-300/80 truncate">
                    {activeLang === 'en'
                      ? 'Takvin: Architect of Planets — Vision & Core Gameplay'
                      : 'آشنایی با «تکوین: معمار سیارات» و چشم‌انداز کیهانی آن'}
                  </span>
                </span>
              </span>
              <span className="shrink-0 rounded-lg bg-cyan-400/20 px-2 py-0.5 text-[11px] font-bold text-cyan-200">
                {activeSection === 'about'
                  ? activeLang === 'en'
                    ? 'Active'
                    : 'فعال'
                  : activeLang === 'en'
                    ? 'Read'
                    : 'مشاهده'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectSection('credits')}
              aria-pressed={activeSection === 'credits'}
              className={`min-h-[44px] w-full flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-start transition cursor-pointer ${
                activeSection === 'credits'
                  ? 'border-emerald-400 bg-gradient-to-l from-emerald-500/25 to-emerald-500/10 text-emerald-100 shadow-[0_0_15px_rgba(16,185,129,0.2)]'
                  : 'border-slate-800 bg-slate-900/75 text-slate-200 hover:border-emerald-500/40 hover:bg-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span
                  aria-hidden="true"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-base"
                >
                  🎬
                </span>
                <span className="min-w-0">
                  <span className="block text-xs sm:text-sm font-extrabold truncate">
                    {activeLang === 'en'
                      ? 'End Credits (تیتراژ پایانی)'
                      : 'تیتراژ پایانی (Credits)'}
                  </span>
                  <span className="block text-[11px] text-slate-300/80 truncate">
                    {activeLang === 'en'
                      ? 'Created by Ali Gerami (علی گرامی) & Acknowledgments'
                      : 'سازنده و طراح ارشد: علی گرامی · سپاس‌گزاری پروژه'}
                  </span>
                </span>
              </span>
              <span className="shrink-0 rounded-lg bg-emerald-400/20 px-2 py-0.5 text-[11px] font-bold text-emerald-200">
                {activeSection === 'credits'
                  ? activeLang === 'en'
                    ? 'Active'
                    : 'فعال'
                  : activeLang === 'en'
                    ? 'View'
                    : 'مشاهده'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectSection('privacy')}
              aria-pressed={activeSection === 'privacy'}
              className={`min-h-[44px] w-full flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-start transition cursor-pointer ${
                activeSection === 'privacy'
                  ? 'border-emerald-400 bg-gradient-to-l from-emerald-500/25 to-emerald-500/10 text-emerald-100'
                  : 'border-slate-800 bg-slate-900/75 text-slate-200 hover:border-emerald-500/40 hover:bg-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span
                  aria-hidden="true"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-300"
                >
                  <ShieldCheck className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs sm:text-sm font-extrabold truncate">
                    {activeLang === 'en'
                      ? 'Privacy Policy (سیاست حریم خصوصی)'
                      : 'سیاست حریم خصوصی (Privacy Policy)'}
                  </span>
                  <span className="block text-[11px] text-slate-300/80 truncate">
                    {activeLang === 'en'
                      ? 'Offline-first storage, optional sync & support'
                      : 'ذخیره آفلاین، همگام‌سازی اختیاری و راه ارتباطی پشتیبانی'}
                  </span>
                </span>
              </span>
              <span className="shrink-0 rounded-lg bg-emerald-400/20 px-2 py-0.5 text-[11px] font-bold text-emerald-200">
                {activeSection === 'privacy'
                  ? activeLang === 'en'
                    ? 'Active'
                    : 'فعال'
                  : activeLang === 'en'
                    ? 'Read'
                    : 'مشاهده'}
              </span>
            </button>
          </nav>

          {/* بخش ۱: تنظیمات داخلی بازی (یکپارچه با تب تنظیمات سیاره) */}
          {activeSection === 'settings' && (
            <div className="space-y-4 pt-1">
              <UnifiedSettingsControls
                language={activeLang}
                isMuted={isMuted}
                onToggleMute={onToggleMute}
                audioVfxSettings={audioVfxSettings}
                onUpdateAudioVfxSettings={onUpdateAudioVfxSettings}
                graphicsQuality={graphicsQuality}
                onToggleGraphicsQuality={onToggleGraphicsQuality}
                activeThermalPresetId={activeThermalPresetId}
                onToggleThermalMode={onToggleThermalMode}
                showPerformanceDiagnostics={showPerformanceDiagnostics}
                onTogglePerformanceDiagnostics={onTogglePerformanceDiagnostics}
                reducedMotion={reducedMotion}
                onToggleReducedMotion={onToggleReducedMotion}
                onChangeLanguage={onChangeLanguage}
                onClearTempCache={onClearTempCache}
                onResetWorldConfirmed={onResetWorldConfirmed}
                onOpenPrivacyPolicy={() => handleSelectSection('privacy')}
                onTactileFeedback={triggerTactileFeedback}
              />

              {/* همگام‌سازی ابری، امنیت ذخیره و تشخیص APK */}
              <section
                aria-label={
                  activeLang === 'en'
                    ? 'Cloud Sync, Save Security and APK Diagnostics'
                    : 'ذخیره ابری، امنیت ذخیره و تشخیص APK'
                }
                className="space-y-2"
              >

                <button
                  type="button"
                  onClick={() => handleActionAndClose(onOpenCloudSave)}
                  className="min-h-[44px] w-full flex items-center justify-between gap-2.5 rounded-xl border border-amber-500/25 bg-slate-900/85 px-3.5 py-2.5 text-start text-xs sm:text-sm font-semibold text-amber-100 transition hover:border-amber-400/60 hover:bg-amber-500/10 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <span aria-hidden="true">☁️</span>
                    <span className="truncate">{getHudText('cloudSave', activeLang)}</span>
                  </span>
                  {cloudSyncLabel ? (
                    <span className="shrink-0 rounded-md border border-amber-400/30 bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-200">
                      {cloudSyncLabel}
                    </span>
                  ) : null}
                </button>

                {onOpenSaveSecurity && (
                  <button
                    type="button"
                    onClick={() => handleActionAndClose(onOpenSaveSecurity)}
                    className="min-h-[44px] w-full flex items-center justify-between gap-2.5 rounded-xl border border-emerald-500/30 bg-slate-900/85 px-3.5 py-2.5 text-start text-xs sm:text-sm font-semibold text-emerald-100 transition hover:border-emerald-400/60 hover:bg-emerald-500/10 cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <span aria-hidden="true">🛡️</span>
                      <span className="truncate">
                        {activeLang === 'en'
                          ? 'Save Security & Integrity Audit'
                          : 'امنیت ذخیره و بررسی سلامت داده‌ها'}
                      </span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {hasSecurityAlert && (
                        <span className="h-2.5 w-2.5 rounded-full bg-amber-400 animate-pulse" />
                      )}
                      {saveIntegrityChecksumLabel && (
                        <span className="rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-200">
                          {saveIntegrityChecksumLabel}
                        </span>
                      )}
                    </span>
                  </button>
                )}

                {(onOpenApkDiagnostics || onOpenMobileReleaseDiagnostics) && (
                  <button
                    type="button"
                    onClick={() =>
                      handleActionAndClose(
                        onOpenApkDiagnostics ?? onOpenMobileReleaseDiagnostics,
                      )
                    }
                    className="min-h-[44px] w-full flex items-center justify-between gap-2.5 rounded-xl border border-cyan-500/30 bg-slate-900/85 px-3.5 py-2.5 text-start text-xs sm:text-sm font-semibold text-cyan-100 transition hover:border-cyan-400/60 hover:bg-cyan-500/10 cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <span aria-hidden="true">📱</span>
                      <span className="truncate">
                        {activeLang === 'en'
                          ? 'APK Release & Field Test Diagnostics'
                          : 'آماده‌سازی APK و تست میدانی موبایل'}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-md border border-cyan-400/35 bg-cyan-500/15 px-2 py-0.5 text-[11px] font-bold text-cyan-200">
                      APK
                    </span>
                  </button>
                )}


              </section>

              {/* دسترسی سریع فرماندهی (پروفایل، راهنما، اعلان‌ها، نقشه، فروشگاه) */}
              <section className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {onOpenNotifications ? (
                  <button
                    type="button"
                    onClick={() => handleActionAndClose(onOpenNotifications)}
                    className="sm:col-span-2 min-h-[44px] flex items-center justify-between gap-2.5 rounded-xl border border-amber-500/35 bg-slate-900/90 px-3.5 py-2.5 text-start text-xs sm:text-sm font-semibold text-amber-100 transition hover:border-amber-400/70 hover:bg-amber-500/15 cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <span aria-hidden="true">🔔</span>
                      <span className="truncate">
                        {activeLang === 'en'
                          ? 'Notifications Inbox (Alerts)'
                          : 'صندوق اعلان‌ها (اعلان‌های جهان)'}
                      </span>
                    </span>
                    {unreadNotificationsCount > 0 ? (
                      <span className="shrink-0 rounded-full bg-rose-500 px-2 py-0.5 text-xs font-black text-white tabular-nums">
                        {unreadNotificationsCount > 99
                          ? '99+'
                          : activeLang === 'en'
                            ? String(unreadNotificationsCount)
                            : unreadNotificationsCount.toLocaleString('fa-IR')}
                      </span>
                    ) : null}
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() => handleActionAndClose(onOpenProfile)}
                  className="min-h-[44px] flex items-center gap-2.5 rounded-xl border border-amber-500/25 bg-slate-900/80 px-3.5 py-2.5 text-start text-xs sm:text-sm font-semibold text-amber-100 transition hover:border-amber-400/60 hover:bg-amber-500/10 cursor-pointer"
                >
                  <span aria-hidden="true">👤</span>
                  <span className="truncate">{getHudText('profile', activeLang)}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleActionAndClose(onOpenGuide)}
                  className="min-h-[44px] flex items-center gap-2.5 rounded-xl border border-amber-500/25 bg-slate-900/80 px-3.5 py-2.5 text-start text-xs sm:text-sm font-semibold text-amber-100 transition hover:border-amber-400/60 hover:bg-amber-500/10 cursor-pointer"
                >
                  <span aria-hidden="true">📖</span>
                  <span className="truncate">{getHudText('guide', activeLang)}</span>
                </button>

                {onReplayStartGuide && (
                  <button
                    type="button"
                    onClick={() => handleActionAndClose(onReplayStartGuide)}
                    className="sm:col-span-2 min-h-[44px] flex items-center justify-between gap-2.5 rounded-xl border border-amber-400/45 bg-amber-500/15 px-3.5 py-2.5 text-start text-xs sm:text-sm font-extrabold text-amber-100 transition hover:border-amber-300/75 hover:bg-amber-500/25 cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <RotateCcw className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                      <span className="truncate">
                        {activeLang === 'en'
                          ? 'Replay Start Guide'
                          : 'مشاهده مجدد راهنمای شروع'}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-md border border-amber-400/35 bg-amber-400/15 px-2 py-0.5 text-[10.5px] font-bold text-amber-200">
                      {activeLang === 'en' ? '4 Steps' : '۴ گام'}
                    </span>
                  </button>
                )}

              </section>
            </div>
          )}

          {/* بخش ۲: معرفی بازی (About / Intro) */}
          {activeSection === 'about' && (
            <section
              aria-label={activeLang === 'en' ? 'About the Game' : 'معرفی بازی'}
              className="rounded-2xl border border-cyan-400/40 bg-slate-900/85 p-4 space-y-3 text-slate-100"
            >
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <span aria-hidden="true" className="text-xl">
                    🪐
                  </span>
                  <h3 className="text-sm sm:text-base font-extrabold text-cyan-200">
                    «تکوین: معمار سیارات»
                  </h3>
                </div>
                <span className="rounded-lg bg-cyan-500/20 border border-cyan-400/40 px-2.5 py-0.5 text-[11px] font-extrabold text-cyan-200">
                  Takvin: Architect of Planets
                </span>
              </div>

              <p className="text-xs sm:text-sm leading-relaxed text-slate-200">
                «تکوین: معمار سیارات» یک شبیه‌ساز استراتژیک سه‌بعدی خلق جهان، تکامل تمدن و کیهان‌نگاری
                است که در آن شما در نقش معمار کیهانی، بذر نخستین یک سیاره زنده را می‌کارید و سرنوشت
                اقلیم، تمدن و قوانین بنیادین آن را رقم می‌زنید.
              </p>

              <div className="grid grid-cols-1 gap-2 text-xs">
                <div className="rounded-xl bg-slate-950/75 border border-white/10 p-3 space-y-1">
                  <div className="font-extrabold text-amber-300">
                    🌍 ۱. ترافورمینگ و سیاره زنده سه‌بعدی
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    شکل‌دهی مستقیم به کوهستان‌ها، اقیانوس‌ها، جنگل‌ها و زیست‌بوم‌های پویا با چرخه
                    واقعی شب و روز، آب‌وهوا و حیات‌وحش بومی.
                  </p>
                </div>

                <div className="rounded-xl bg-slate-950/75 border border-white/10 p-3 space-y-1">
                  <div className="font-extrabold text-emerald-300">
                    🏛️ ۲. تکامل تمدن و دیپلماسی
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    هدایت شهرها از نخستین دهکده‌های مرزی تا کلان‌شهرهای پیشرفته، مدیریت اقتصاد،
                    رفاه، سیاست، ناوگان فضایی و استعمار منظومه‌ها.
                  </p>
                </div>

                <div className="rounded-xl bg-slate-950/75 border border-white/10 p-3 space-y-1">
                  <div className="font-extrabold text-fuchsia-300">
                    ✨ ۳. درک ۳,۰۰۰ قانون دائو و نبرد قهرمانان
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    پرورش قهرمانان، کاوش در سیاهچال‌های سه‌بعدی و تالار قوانین دائو در محیطی کاملاً
                    بومی‌سازی‌شده و منصفانه (بدون Pay-to-Win).
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* بخش ۳: تیتراژ پایانی (Credits) */}
          {activeSection === 'credits' && (
            <section
              aria-label={activeLang === 'en' ? 'End Credits' : 'تیتراژ پایانی'}
              className="rounded-2xl border border-emerald-400/40 bg-slate-900/85 p-4 space-y-3.5 text-slate-100"
            >
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <span aria-hidden="true" className="text-xl">
                    🎬
                  </span>
                  <h3 className="text-sm sm:text-base font-extrabold text-emerald-200">
                    تیتراژ پایانی و سازندگان (Credits)
                  </h3>
                </div>
                <span className="rounded-lg bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-200">
                  تکوین: معمار سیارات
                </span>
              </div>

              <div className="rounded-2xl border border-amber-400/50 bg-gradient-to-br from-amber-500/20 via-slate-950 to-slate-900 p-4 text-center space-y-1.5 shadow-lg">
                <div className="text-[11px] font-bold text-amber-300/90">
                  خالق، کارگردان، طراح بازی و معمار ارشد نرم‌افزار
                </div>
                <div className="text-lg sm:text-xl font-black text-amber-200 tracking-wide">
                  علی گرامی (Ali Gerami)
                </div>
                <p className="text-xs text-slate-300 leading-relaxed pt-1">
                  طراحی مفهومی جهان «تکوین: معمار سیارات»، برنامه‌نویسی موتور سه‌بعدی سیاره، سیستم
                  ۳,۰۰۰ قانون دائو، هوش مصنوعی تمدن‌ها و معماری یکپارچه رابط کاربری.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-slate-950/75 border border-white/10 p-3 space-y-1">
                  <div className="font-extrabold text-cyan-300">🎨 گرافیک ۳بعدی و شیدرها</div>
                  <div className="text-slate-200 font-bold">علی گرامی</div>
                  <div className="text-[11px] text-slate-400">
                    معماری WebGL / Three.js، زیست‌بوم‌های زنده و نورپردازی پویا
                  </div>
                </div>

                <div className="rounded-xl bg-slate-950/75 border border-white/10 p-3 space-y-1">
                  <div className="font-extrabold text-amber-300">🎵 موسیقی و صداگذاری رویه‌ای</div>
                  <div className="text-slate-200 font-bold">علی گرامی</div>
                  <div className="text-[11px] text-slate-400">
                    سنتز صوتی Web Audio API منطبق بر گام‌های موسیقایی هر بذر کیهانی
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-slate-950/80 border border-emerald-500/25 p-3.5 space-y-1 text-xs">
                <div className="font-extrabold text-emerald-300">🙏 سپاس‌گزاری ویژه</div>
                <p className="text-slate-300 leading-relaxed">
                  با سپاس فراوان از تمامی بازیکنان، آزمایش‌کنندگان میدانی و علاقه‌مندان بازی‌های
                  استراتژی و جهان‌سازی فارسی که با بازخوردهای ارزشمند خود در تکامل مستمر «تکوین:
                  معمار سیارات» همراه ما بودند.
                </p>
              </div>
            </section>
          )}
          {/* بخش ۴: سیاست حریم خصوصی (Privacy Policy) */}
          {activeSection === 'privacy' && (
            <PrivacyPolicyContent language={activeLang} />
          )}
    </ResponsiveModalShell>
  );
};

export default GameMainMenuModal;
