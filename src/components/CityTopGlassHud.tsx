import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  Compass,
  Eye,
  Flame,
  Gift,
  Globe,
  HelpCircle,
  Map as MapIcon,
  Menu,
  Moon,
  Mountain,
  MountainSnow,
  Package,
  PlusCircle,
  Settings,
  Shield,
  ShoppingBag,
  Sparkles,
  Sun,
  Swords,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useHardwareBackDismiss } from '../hooks/useHardwareBackDismiss';
import type { CosmicTimeSpeedMultiplier } from '../utils/cosmicTimePacingEngine';
import {
  formatLocalizedNumber,
  pickLocalizedText,
  t,
  type AppLanguage,
} from '../utils/i18nEngine';
import { formatArmyNavLabel, getHudText } from '../utils/hudLocalizationEngine';
import type {
  HudResourceSummaryItem,
  TopBarLayoutPlan,
} from '../utils/hudAntiOverlapLayoutEngine';
import type { SaveHealthStatus } from '../utils/localSaveResilienceEngine';
import type {
  ProgressivePanelId,
  WorldQuickAccessSummary,
} from '../utils/progressiveUnlockEngine';
import { BATTLE_ENERGY_CONFIG } from '../utils/rpgProgression';
import type { ThermalPresetId } from '../utils/thermalPerformanceEngine';
import { AllResourcesDrawer } from './AllResourcesDrawer';
import { BackgroundMusic } from './BackgroundMusic';
import type { HeroClassKey, HeroGender } from './HeroAvatar';
import {
  HudTopResourceCapsule,
  type HudTopResourceTelemetry,
} from './HudTopResourceCapsule';
import { SaveStatusIndicator } from './SaveStatusIndicator';
import { ThermalModeQuickSwitcher } from './ThermalModeQuickSwitcher';
import type { CivilizationCyclesSnapshot } from '../utils/civilizationCyclesEngine';
import { CivilizationCyclesPulseWidget } from './CivilizationCyclesPulseWidget';

export interface CityTopGlassHudSynergySummary {
  readonly cityStabilityLabelFa: string;
  readonly economyMultiplier: number;
  readonly combatPowerBonusPct: number;
  readonly activeSynergyTagsFa: ReadonlyArray<string>;
}

export interface CityTopGlassHudSeasonalEvent {
  readonly titleFa: string;
  readonly shortEffectFa: string;
  readonly bonusMultiplier: number;
}

export interface CityTopGlassHudActiveGang {
  readonly nameFa: string;
  readonly goldBounty: number;
}

export interface CityTopGlassHudDungeonSummary {
  readonly id: string;
  readonly name: string;
  readonly icon: string;
}

export interface CityTopGlassHudProps {
  readonly stackRef?: React.RefObject<HTMLDivElement | null>;
  readonly isMobile: boolean;
  readonly topBarLayoutPlan: TopBarLayoutPlan;
  readonly topSafeOffsetPx: number;
  readonly appLanguage: AppLanguage;
  readonly planetName: string;
  readonly settlementTitleLabel?: string;
  readonly planetSeedId: string;
  readonly constructedPlotsCount: number;
  readonly maxCityBuildingPlots: number;
  readonly worldViewportMode: 'city' | 'planet';
  readonly showPlanetViewToggle: boolean;
  readonly telemetry: HudTopResourceTelemetry;
  readonly primaryStrip: ReadonlyArray<HudResourceSummaryItem>;
  readonly allResources: ReadonlyArray<HudResourceSummaryItem>;
  readonly hiddenResourcesCount: number;
  readonly isAllResourcesDrawerOpen: boolean;
  readonly onToggleAllResourcesDrawer: () => void;
  readonly onCloseAllResourcesDrawer: () => void;
  readonly effectiveIsDaytime: boolean;
  readonly speedMultiplier: CosmicTimeSpeedMultiplier;
  readonly heroGender: HeroGender;
  readonly heroClass: HeroClassKey;
  readonly seedPrimaryColor: string;
  readonly seedAccentColor: string;
  readonly raceVisualLabelFa: string;
  readonly raceVisualPrimaryHex: string;
  readonly cosmeticHudAccentStyle?: React.CSSProperties;
  readonly localSaveHealthStatus: SaveHealthStatus;
  readonly hasSaveIntegrityWarning: boolean;
  readonly battleEnergy: number;
  readonly diamonds: number;
  readonly activeThermalPresetId: ThermalPresetId;
  readonly isAudioMuted: boolean;
  readonly isConquestRoadmapOpen: boolean;
  readonly isEncyclopediaOpen: boolean;
  readonly contextualEncyclopediaTopicId: string | null;
  readonly isNotificationsModalOpen: boolean;
  readonly isBellPulsing: boolean;
  readonly unreadNotificationsCount: number;
  readonly isMainMenuOpen: boolean;
  readonly claimablePassRewardsCount: number;
  readonly claimableSeasonFreeCount: number;
  readonly unifiedSynergy: CityTopGlassHudSynergySummary;
  readonly activeGangs: ReadonlyArray<CityTopGlassHudActiveGang>;
  readonly activeSeasonalEvent: CityTopGlassHudSeasonalEvent | null;
  readonly feedbackError?: string | null;
  readonly feedbackToast?: string | null;
  readonly onSecondaryMenuOpenChange?: (isOpen: boolean) => void;
  readonly onToggleWorldViewportMode: () => void;
  readonly onOpenCityTitleTarget: () => void;
  readonly onOpenStoreHub: () => void;
  readonly onOpenCityServices: () => void;
  readonly onOpenCemetery?: () => void;
  readonly onOpenFairCosmeticStore: () => void;
  readonly onOpenSeasonPassSub: () => void;
  readonly onOpenOptionalRewardedAds: () => void;
  readonly onOpenIapStore: () => void;
  readonly onOpenReferralGrowth: () => void;
  readonly onSweepOutskirtCrime: () => void;
  readonly onToggleDayNight: () => void;
  readonly onCycleTimeSpeed: () => void;
  readonly onOpenPlanetModal: () => void;
  readonly onRefillBattleEnergy: () => void;
  readonly onSelectThermalPreset: (presetId: ThermalPresetId) => void;
  readonly onOpenConquestRoadmap: () => void;
  readonly onOpenEncyclopediaTopic: (topicId: string | null) => void;
  readonly onOpenNotificationsInbox: () => void;
  readonly onOpenMainMenu: (section?: 'settings' | 'overview') => void;
  readonly onEnterZenMode?: () => void;
  readonly onEnterLiveTerraforming?: () => void;
  readonly hasSavedTerraforming?: boolean;
  readonly onOpenIranShahrGeography?: () => void;
  readonly isIranShahrPlanet?: boolean;
  readonly worldQuickSummary?: WorldQuickAccessSummary | null;
  readonly onStartNewPlanet?: () => void;
  readonly onSelectActivePlanet?: (planetId: string) => void;
  readonly progressivePanels?: Partial<Record<ProgressivePanelId, boolean>>;
  readonly nextStepQuestPillNode?: React.ReactNode;
  readonly onOpenPanelTour?: () => void;
  readonly onOpenOracleGuide?: () => void;
  // Unified minimal HUD additions (all optional for backward compatibility)
  readonly onOpenWorldMapModal?: () => void;
  readonly onOpenCitiesDiplomacy?: () => void;
  readonly citiesCount?: number;
  readonly onOpenDaoLaws?: () => void;
  readonly unlockedLawsCount?: number;
  readonly showDaoLaws?: boolean;
  readonly showPlanetTab?: boolean;
  readonly showArmyAndBattle?: boolean;
  readonly showEvolutionTab?: boolean;
  readonly showGalaxyTab?: boolean;
  readonly showQuestsTab?: boolean;
  readonly showHellTab?: boolean;
  readonly isHellActive?: boolean;
  readonly heroesCount?: number;
  readonly hasClaimableQuest?: boolean;
  readonly primaryTargetDungeon?: CityTopGlassHudDungeonSummary | null;
  readonly onOpenPlanetTab?: () => void;
  readonly onOpenArmyTab?: () => void;
  readonly onOpenBattleTab?: () => void;
  readonly onOpenEvolutionTab?: () => void;
  readonly onOpenGalaxyTab?: () => void;
  readonly onOpenQuestsTab?: () => void;
  readonly onEnterDungeon?: () => void;
  readonly onEnterHellWorld?: () => void;
  readonly activeQuestTitleFa?: string | null;
  readonly activeQuestSummaryFa?: string | null;
  readonly onOpenActiveQuest?: () => void;
  readonly activeAdvisorTitleFa?: string | null;
  readonly onOpenActiveAdvisor?: () => void;
  readonly nextStepOneLinerFa?: string | null;
  readonly nextStepCtaLabelFa?: string | null;
  readonly onOpenNextStep?: () => void;
  readonly showPerformanceDiagnostics?: boolean;
  readonly onTogglePerformanceDiagnostics?: () => void;
  readonly civilizationCyclesSnapshot?: CivilizationCyclesSnapshot | null;
  readonly lv1StarterQuestStripNode?: React.ReactNode;
}

const CityTopGlassHudComponent: React.FC<CityTopGlassHudProps> = ({
  stackRef,
  isMobile,
  topBarLayoutPlan,
  topSafeOffsetPx,
  appLanguage,
  planetName,
  settlementTitleLabel,
  planetSeedId,
  constructedPlotsCount,
  maxCityBuildingPlots,
  worldViewportMode,
  showPlanetViewToggle,
  telemetry,
  primaryStrip,
  allResources,
  hiddenResourcesCount,
  isAllResourcesDrawerOpen,
  onToggleAllResourcesDrawer,
  onCloseAllResourcesDrawer,
  effectiveIsDaytime,
  speedMultiplier,
  heroGender,
  heroClass,
  seedPrimaryColor,
  seedAccentColor,
  raceVisualLabelFa,
  raceVisualPrimaryHex,
  cosmeticHudAccentStyle,
  localSaveHealthStatus,
  hasSaveIntegrityWarning,
  battleEnergy,
  diamonds,
  activeThermalPresetId,
  isAudioMuted,
  isConquestRoadmapOpen,
  isEncyclopediaOpen,
  contextualEncyclopediaTopicId,
  isNotificationsModalOpen,
  isBellPulsing,
  unreadNotificationsCount,
  isMainMenuOpen,
  claimablePassRewardsCount,
  claimableSeasonFreeCount,
  unifiedSynergy,
  activeGangs,
  activeSeasonalEvent,
  feedbackError,
  feedbackToast,
  onSecondaryMenuOpenChange,
  onToggleWorldViewportMode,
  onOpenCityTitleTarget,
  onOpenStoreHub,
  onOpenCityServices,
  onOpenCemetery,
  onOpenFairCosmeticStore,
  onOpenSeasonPassSub,
  onOpenOptionalRewardedAds,
  onOpenIapStore,
  onOpenReferralGrowth,
  onSweepOutskirtCrime,
  onToggleDayNight,
  onCycleTimeSpeed,
  onOpenPlanetModal,
  onRefillBattleEnergy,
  onSelectThermalPreset,
  onOpenConquestRoadmap,
  onOpenEncyclopediaTopic,
  onOpenNotificationsInbox,
  onOpenMainMenu,
  onEnterZenMode,
  onEnterLiveTerraforming,
  hasSavedTerraforming = false,
  onOpenIranShahrGeography,
  isIranShahrPlanet = false,
  worldQuickSummary,
  onStartNewPlanet,
  onSelectActivePlanet,
  progressivePanels,
  onOpenPanelTour,
  onOpenOracleGuide,
  onOpenWorldMapModal,
  onOpenCitiesDiplomacy,
  citiesCount = 50,
  onOpenDaoLaws,
  showDaoLaws = true,
  showPlanetTab = true,
  showArmyAndBattle = true,
  showEvolutionTab = false,
  showGalaxyTab = false,
  showQuestsTab = true,
  showHellTab = false,
  isHellActive = false,
  heroesCount = 0,
  hasClaimableQuest = false,
  primaryTargetDungeon = null,
  onOpenPlanetTab,
  onOpenArmyTab,
  onOpenBattleTab,
  onOpenEvolutionTab,
  onOpenGalaxyTab,
  onOpenQuestsTab,
  onEnterDungeon,
  onEnterHellWorld,
  activeQuestTitleFa,
  activeQuestSummaryFa,
  onOpenActiveQuest,
  activeAdvisorTitleFa,
  onOpenActiveAdvisor,
  nextStepOneLinerFa,
  nextStepCtaLabelFa,
  onOpenNextStep,
  showPerformanceDiagnostics = false,
  onTogglePerformanceDiagnostics,
  civilizationCyclesSnapshot = null,
  lv1StarterQuestStripNode = null,
}) => {
  const isPanelVisible = (panelId: ProgressivePanelId): boolean =>
    progressivePanels ? progressivePanels[panelId] !== false : true;
  const showCityServicesBtn =
    isPanelVisible('market') ||
    isPanelVisible('hunter_guild') ||
    isPanelVisible('hotel') ||
    isPanelVisible('council_hall') ||
    isPanelVisible('diplomacy');
  const showStoreHubActions = isPanelVisible('store_hub');
  const showConquestRoadmapBtn = isPanelVisible('conquest_roadmap');
  const [isSecondaryMenuOpen, setIsSecondaryMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const closeSecondaryMenu = useCallback(() => {
    setIsSecondaryMenuOpen(false);
  }, []);

  useEffect(() => {
    onSecondaryMenuOpenChange?.(isSecondaryMenuOpen);
  }, [isSecondaryMenuOpen, onSecondaryMenuOpenChange]);

  useHardwareBackDismiss(isSecondaryMenuOpen, closeSecondaryMenu, {
    id: 'city-top-glass-hud-secondary-menu',
    priority: 34,
    labelFa: 'منوی اصلی بازی',
  });

  useEffect(() => {
    if (!isSecondaryMenuOpen || typeof document === 'undefined') {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setIsSecondaryMenuOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSecondaryMenuOpen]);

  const stopCanvasPropagation = useCallback((event: React.SyntheticEvent) => {
    event.stopPropagation();
  }, []);

  const runSecondaryAction = useCallback((action: () => void) => {
    setIsSecondaryMenuOpen(false);
    action();
  }, []);

  const safeUnreadCount = Number.isFinite(unreadNotificationsCount)
    ? Math.max(0, Math.floor(unreadNotificationsCount))
    : 0;
  const safeClaimableTotal =
    (Number.isFinite(claimablePassRewardsCount) ? Math.max(0, Math.floor(claimablePassRewardsCount)) : 0) +
    (Number.isFinite(claimableSeasonFreeCount) ? Math.max(0, Math.floor(claimableSeasonFreeCount)) : 0);
  const totalBadgeCount = safeUnreadCount + safeClaimableTotal + (hasClaimableQuest ? 1 : 0);
  const hasCriticalCycleAlert = Boolean(civilizationCyclesSnapshot?.hasHeaderAlert);
  const hasUrgentMenuBadge =
    totalBadgeCount > 0 ||
    activeGangs.length > 0 ||
    hasCriticalCycleAlert ||
    localSaveHealthStatus === 'save_error' ||
    hasSaveIntegrityWarning;

  const canRefillEnergy = battleEnergy < BATTLE_ENERGY_CONFIG.maxEnergy;
  const hasDiamondsForRefill = diamonds >= BATTLE_ENERGY_CONFIG.refillDiamondCost;
  const economyDeltaPct = Math.round(
    ((Number.isFinite(unifiedSynergy.economyMultiplier) ? unifiedSynergy.economyMultiplier : 1) -
      1) *
      100,
  );
  const combatBonusPct = Number.isFinite(unifiedSynergy.combatPowerBonusPct)
    ? Math.round(unifiedSynergy.combatPowerBonusPct)
    : 0;

  const speedLabelFa =
    appLanguage === 'en'
      ? `${speedMultiplier}x`
      : speedMultiplier === 5
        ? '۵x'
        : speedMultiplier === 2
          ? '۲x'
          : '۱x';

  const handleWorldMapPress = useCallback(() => {
    if (onOpenWorldMapModal) {
      onOpenWorldMapModal();
    } else if (onOpenCitiesDiplomacy) {
      onOpenCitiesDiplomacy();
    } else {
      onOpenPlanetModal();
    }
  }, [onOpenCitiesDiplomacy, onOpenPlanetModal, onOpenWorldMapModal]);

  return (
    <div
      className="pointer-events-none relative z-30 flex flex-col items-center w-full gap-1.5"
      onPointerDown={stopCanvasPropagation}
      onTouchStart={stopCanvasPropagation}
      onWheel={stopCanvasPropagation}
    >
      {/* Keep ambient audio controller mounted unconditionally */}
      <BackgroundMusic
        seedId={planetSeedId}
        accentColor={seedPrimaryColor}
        headless
        externalMuted={isAudioMuted}
      />

      <div
        ref={stackRef}
        className="pointer-events-none flex flex-col items-center w-full max-w-[1440px] gap-1"
      >
        {/* Ultra-clean 3-zone single-row header (Mobile 360px & Desktop) */}
        <header
          dir="rtl"
          aria-label={t('app_title', appLanguage)}
          className={`pointer-events-auto relative z-30 w-full rounded-2xl border bg-[#070d1c]/95 sm:backdrop-blur-md shadow-[0_8px_24px_rgba(2,6,23,0.68)] px-1.5 py-1 sm:px-2.5 sm:py-1.5 ${
            isIranShahrPlanet ? 'iranshahr-hud-frame border-teal-400/40' : 'border-white/14'
          }`}
        >
          {isIranShahrPlanet && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-8 top-0 h-[1.5px] iranshahr-ornament-line"
            />
          )}

          <div className="flex flex-nowrap items-center justify-between gap-1.5 sm:gap-2 min-w-0">
            {/* Zone 1 (Top-Right in RTL): Primary Hamburger Menu Button with numeric notification badge */}
            <div ref={menuContainerRef} className="relative inline-flex items-center shrink-0">
              <button
                type="button"
                data-testid="top-hud-hamburger-btn"
                onClick={() => setIsSecondaryMenuOpen((prev) => !prev)}
                aria-expanded={isSecondaryMenuOpen}
                aria-haspopup="dialog"
                aria-label={pickLocalizedText(
                  'منوی بازی، منابع، امور شهر و تنظیمات',
                  'Game Menu, Resources, City Affairs & Settings',
                  appLanguage,
                )}
                className={`relative min-w-[44px] min-h-[44px] px-2.5 rounded-xl border inline-flex items-center justify-center gap-1.5 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 shrink-0 cursor-pointer ${
                  isSecondaryMenuOpen
                    ? 'bg-amber-400 text-slate-950 border-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.35)]'
                    : isBellPulsing
                      ? 'bg-amber-500/25 border-amber-300 text-amber-100 ring-2 ring-amber-400/60'
                      : 'bg-white/[0.08] hover:bg-amber-500/20 border-amber-400/40 text-amber-100'
                }`}
              >
                <Menu className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline text-xs font-extrabold leading-none whitespace-nowrap">
                  {pickLocalizedText('منو', 'Menu', appLanguage)}
                </span>
                {totalBadgeCount > 0 ? (
                  <span
                    aria-label={`${formatLocalizedNumber(totalBadgeCount, appLanguage)} اعلان و پاداش`}
                    className="absolute -top-1.5 -start-1.5 min-w-[20px] h-[20px] px-1 rounded-full bg-rose-500 border border-slate-950 text-white text-[10px] font-black leading-none flex items-center justify-center tabular-nums shadow-md"
                  >
                    {totalBadgeCount > 99
                      ? '99+'
                      : formatLocalizedNumber(totalBadgeCount, appLanguage)}
                  </span>
                ) : hasUrgentMenuBadge ? (
                  <span
                    aria-label={hasCriticalCycleAlert ? 'چرخه تمدن نیازمند توجه است' : 'نیازمند توجه'}
                    data-testid={hasCriticalCycleAlert ? 'top-hud-cycle-alert-dot' : undefined}
                    className={`absolute -top-1 -start-1 w-2.5 h-2.5 rounded-full border border-slate-950 ${
                      hasCriticalCycleAlert ? 'bg-rose-500' : 'bg-amber-400'
                    }`}
                  />
                ) : null}
              </button>
            </div>

            {/* Zone 2 (Top-Center): Slim single-row Vital Bar (Gold · Energy · Lv) */}
            <div className="flex-1 min-w-0 flex justify-center overflow-hidden">
              <HudTopResourceCapsule
                minimalVitalMode
                telemetry={telemetry}
                primaryStrip={primaryStrip}
                showCompactStatusChips={true}
                effectiveIsDaytime={effectiveIsDaytime}
                speedMultiplier={speedMultiplier}
                appLanguage={appLanguage}
                planetName={planetName}
                heroGender={heroGender}
                heroClass={heroClass}
                seedPrimaryColor={seedPrimaryColor}
                seedAccentColor={seedAccentColor}
                raceVisualLabelFa={raceVisualLabelFa}
                raceVisualPrimaryHex={raceVisualPrimaryHex}
                cosmeticHudAccentStyle={cosmeticHudAccentStyle}
                onOpenStoreHub={onOpenStoreHub}
                onToggleDayNight={onToggleDayNight}
                onCycleTimeSpeed={onCycleTimeSpeed}
                onOpenPlanetModal={onOpenPlanetModal}
              />
            </div>

            {/* Zone 3 (Top-Left in RTL): Compact «نقشه جهان» Button */}
            <button
              type="button"
              data-testid="top-hud-world-map-btn"
              onClick={handleWorldMapPress}
              aria-label={pickLocalizedText('نقشه جهان', 'World Map', appLanguage)}
              title={pickLocalizedText('نقشه جهان', 'World Map', appLanguage)}
              className="min-w-[44px] min-h-[44px] px-2 sm:px-3 rounded-xl border border-sky-400/45 bg-sky-500/15 hover:bg-sky-500/25 text-sky-100 inline-flex items-center justify-center gap-1.5 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 shrink-0 cursor-pointer"
            >
              <MapIcon className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
              <span className="text-[11px] sm:text-xs font-extrabold leading-none whitespace-nowrap">
                {pickLocalizedText('نقشه جهان', 'Map', appLanguage)}
              </span>
            </button>
          </div>
        </header>
        {lv1StarterQuestStripNode}
      </div>

      {/* Portal-mounted All Resources Drawer (triggered cleanly from the ☰ menu) */}
      <AllResourcesDrawer
        hideTrigger
        resources={allResources}
        isOpen={isAllResourcesDrawerOpen}
        onToggle={onToggleAllResourcesDrawer}
        onClose={onCloseAllResourcesDrawer}
        hiddenCount={hiddenResourcesCount}
        columns={topBarLayoutPlan.drawerMaxColumns}
        mobileTopOffsetPx={topSafeOffsetPx}
      />

      {/* Categorized ☰ Drawer via Portal (RTL, Escape + Back dismiss, no heavy mobile blur) */}
      {isSecondaryMenuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              aria-hidden="true"
              onClick={closeSecondaryMenu}
              onPointerDown={stopCanvasPropagation}
              onTouchStart={stopCanvasPropagation}
              onWheel={stopCanvasPropagation}
              className="pointer-events-auto fixed inset-0 z-[9998] bg-slate-950/65 sm:backdrop-blur-[2px]"
            />

            <div
              role="dialog"
              aria-modal="true"
              aria-label={pickLocalizedText(
                'منوی جامع بازی، منابع و امور شهر',
                'Game Menu, Resources & City Affairs',
                appLanguage,
              )}
              dir="rtl"
              onPointerDown={stopCanvasPropagation}
              onPointerMove={stopCanvasPropagation}
              onTouchStart={stopCanvasPropagation}
              onTouchMove={stopCanvasPropagation}
              onWheel={stopCanvasPropagation}
              style={{
                top: isMobile ? `max(0.5rem, env(safe-area-inset-top, 0px))` : undefined,
              }}
              className="pointer-events-auto fixed inset-y-2 start-2 sm:start-4 sm:top-16 sm:bottom-auto z-[9999] w-[min(92vw,396px)] max-h-[calc(100dvh-1rem)] sm:max-h-[82dvh] flex flex-col rounded-2xl bg-[#070d1c]/98 border border-white/20 shadow-[0_25px_60px_rgba(2,6,23,0.95)] sm:backdrop-blur-md text-slate-100 overflow-hidden"
            >
              {/* Drawer Header */}
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-white/10 bg-white/[0.03] shrink-0">
                <div className="min-w-0">
                  <h3 className="text-sm font-black text-amber-200 truncate">
                    {settlementTitleLabel ?? planetName}
                  </h3>
                  <p className="text-[11px] text-slate-400 truncate">
                    {unifiedSynergy.cityStabilityLabelFa} · اقتصاد{' '}
                    {economyDeltaPct >= 0 ? '+' : ''}
                    {formatLocalizedNumber(economyDeltaPct, appLanguage)}٪ · رزم +
                    {formatLocalizedNumber(combatBonusPct, appLanguage)}٪
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeSecondaryMenu}
                  aria-label="بستن منو"
                  className="min-w-[44px] min-h-[44px] w-11 h-11 inline-flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              {/* Scrollable Categorized Body */}
              <div className="flex-1 overflow-y-auto overscroll-contain hud-scroll-isolated p-3 space-y-3.5">
                {civilizationCyclesSnapshot && (
                  <CivilizationCyclesPulseWidget snapshot={civilizationCyclesSnapshot} compact />
                )}

                {/* Section 1: همه منابع، سرعت زمان و وضعیت روز/شب */}
                <section className="space-y-2">
                  <div className="text-[11px] font-bold text-slate-400 px-0.5">
                    همه منابع و زمان کیهانی
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => runSecondaryAction(onToggleAllResourcesDrawer)}
                      className="col-span-2 min-h-[44px] px-3 py-2 rounded-xl border border-amber-400/45 bg-amber-500/15 hover:bg-amber-500/25 text-amber-100 text-xs font-extrabold flex items-center justify-between gap-2 cursor-pointer transition-colors"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Package className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                        <span>همه منابع ({formatLocalizedNumber(allResources.length, appLanguage)} مورد)</span>
                      </span>
                      <span className="text-[11px] text-amber-200/85 tabular-nums">
                        {formatLocalizedNumber(constructedPlotsCount, appLanguage)}/
                        {formatLocalizedNumber(maxCityBuildingPlots, appLanguage)} زمین
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={onCycleTimeSpeed}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-extrabold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        speedMultiplier === 5
                          ? 'bg-amber-500/25 border-amber-400/65 text-amber-100'
                          : speedMultiplier === 2
                            ? 'bg-cyan-500/25 border-cyan-400/65 text-cyan-100'
                            : 'bg-slate-900/85 hover:bg-slate-800 border-white/15 text-slate-100'
                      }`}
                    >
                      <span>سرعت زمان</span>
                      <span className="font-black tabular-nums">{speedLabelFa}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onToggleDayNight}
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-white/15 bg-slate-900/85 hover:bg-slate-800 text-slate-100 text-xs font-extrabold flex items-center justify-between gap-2 cursor-pointer transition-colors"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        {effectiveIsDaytime ? (
                          <Sun className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                        ) : (
                          <Moon className="w-4 h-4 text-indigo-300 shrink-0" aria-hidden="true" />
                        )}
                        <span>{effectiveIsDaytime ? 'روز' : 'شب'}</span>
                      </span>
                      <span className="text-[10.5px] text-slate-300 truncate">
                        {telemetry.seasonNameFa}
                      </span>
                    </button>
                  </div>

                  {/* Quick City Title / Town Hall jump */}
                  <button
                    type="button"
                    onClick={() => runSecondaryAction(onOpenCityTitleTarget)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-xs font-bold text-slate-200 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span aria-hidden="true">{worldViewportMode === 'city' ? '🏰' : '🪐'}</span>
                      <span className="truncate">
                        {worldViewportMode === 'city'
                          ? `تالار مرکزی ${settlementTitleLabel ?? planetName}`
                          : `مدیریت سیاره ${planetName}`}
                      </span>
                    </span>
                    <span className="text-[10.5px] text-amber-200 shrink-0">
                      {formatLocalizedNumber(telemetry.dayOfSeason, appLanguage)} · سال{' '}
                      {formatLocalizedNumber(telemetry.planetYear, appLanguage)}
                    </span>
                  </button>
                </section>

                {/* Active Alerts: Outskirt Gang & Seasonal Event */}
                {(activeGangs.length > 0 || activeSeasonalEvent) && (
                  <section className="space-y-2">
                    {activeGangs.length > 0 && (
                      <button
                        type="button"
                        onClick={() => runSecondaryAction(onSweepOutskirtCrime)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/55 text-rose-100 text-xs font-extrabold flex items-center justify-between gap-2 cursor-pointer transition-colors"
                      >
                        <span className="inline-flex items-center gap-2 truncate">
                          <Swords className="w-4 h-4 text-rose-300 shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            پاکسازی راهزنان حاشیه ({activeGangs[0].nameFa})
                          </span>
                        </span>
                        <span className="text-[11px] text-amber-200 tabular-nums whitespace-nowrap shrink-0">
                          +{formatLocalizedNumber(activeGangs[0].goldBounty, appLanguage)} طلا
                        </span>
                      </button>
                    )}

                    {activeSeasonalEvent && (
                      <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/35 px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                        <div className="min-w-0">
                          <div className="font-extrabold text-emerald-200 truncate">
                            {activeSeasonalEvent.titleFa}
                          </div>
                          <div className="text-[10.5px] text-slate-300 truncate">
                            {activeSeasonalEvent.shortEffectFa}
                          </div>
                        </div>
                        <span className="text-xs font-black text-amber-300 tabular-nums whitespace-nowrap shrink-0">
                          +
                          {formatLocalizedNumber(
                            Math.round((activeSeasonalEvent.bonusMultiplier - 1) * 100),
                            appLanguage,
                          )}
                          ٪
                        </span>
                      </div>
                    )}
                  </section>
                )}

                {/* Section 2: مدیریت شهرها (۵۰ شهر)، امور شهر و فروشگاه */}
                <section className="space-y-2">
                  <div className="text-[11px] font-bold text-slate-400 px-0.5">
                    مدیریت شهرها (۵۰ شهر) و امور شهر
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {onOpenCitiesDiplomacy && (
                      <button
                        type="button"
                        onClick={() => runSecondaryAction(onOpenCitiesDiplomacy)}
                        className="col-span-2 min-h-[44px] px-3 py-2 rounded-xl border border-emerald-400/45 bg-emerald-950/45 hover:bg-emerald-900/60 text-emerald-100 text-xs font-extrabold flex items-center justify-between gap-2 cursor-pointer transition-colors"
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <Globe className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            مدیریت شهرها ({formatLocalizedNumber(citiesCount, appLanguage)} شهر)
                          </span>
                        </span>
                        <span className="text-[10.5px] text-emerald-200/85 whitespace-nowrap">
                          پیمان و روابط
                        </span>
                      </button>
                    )}

                    {showCityServicesBtn && (
                      <button
                        type="button"
                        onClick={() => runSecondaryAction(onOpenCityServices)}
                        className="min-h-[44px] px-3 py-2 rounded-xl border border-white/12 bg-slate-900/80 hover:bg-slate-800/90 text-right flex items-center gap-2 text-xs font-extrabold text-slate-100 transition-colors cursor-pointer"
                      >
                        <Building2 className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                        <span className="truncate">امور شهر</span>
                      </button>
                    )}

                    {onOpenCemetery && (
                      <button
                        type="button"
                        onClick={() => runSecondaryAction(onOpenCemetery)}
                        className="col-span-2 min-h-[44px] px-3 py-2 rounded-xl border border-cyan-400/45 bg-cyan-950/45 hover:bg-cyan-900/60 text-right flex items-center justify-between gap-2 text-xs font-extrabold text-cyan-100 transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <Flame className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                          <span className="truncate">آرامستان و آیین تدفین</span>
                        </span>
                        <span className="text-[10.5px] text-cyan-200/85 whitespace-nowrap">
                          ۳بعدی
                        </span>
                      </button>
                    )}

                    {showPlanetViewToggle && (
                      <button
                        type="button"
                        onClick={() => runSecondaryAction(onToggleWorldViewportMode)}
                        className="min-h-[44px] px-3 py-2 rounded-xl border border-sky-400/40 bg-sky-950/45 hover:bg-sky-900/60 text-right flex items-center gap-2 text-xs font-extrabold text-sky-100 transition-colors cursor-pointer"
                      >
                        {worldViewportMode === 'city' ? (
                          <Globe className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                        ) : (
                          <Building2 className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                        )}
                        <span className="truncate">
                          {worldViewportMode === 'city' ? 'نمای سیاره ۳بعدی' : 'نمای شهر ۳بعدی'}
                        </span>
                      </button>
                    )}

                    {isIranShahrPlanet && onOpenIranShahrGeography && (
                      <button
                        type="button"
                        onClick={() => runSecondaryAction(onOpenIranShahrGeography)}
                        className="col-span-2 min-h-[44px] px-3 py-2 rounded-xl border border-amber-400/50 bg-amber-950/55 hover:bg-amber-900/75 text-right flex items-center justify-between gap-2 text-xs font-extrabold text-amber-100 transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <Mountain className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                          <span className="truncate">جغرافیای چشمی ایران‌شهر</span>
                        </span>
                        <span className="text-[10.5px] text-amber-200 whitespace-nowrap">
                          نقشه ۳بعدی
                        </span>
                      </button>
                    )}

                    {onEnterLiveTerraforming && (
                      <button
                        type="button"
                        onClick={() => runSecondaryAction(onEnterLiveTerraforming)}
                        className="col-span-2 min-h-[44px] px-3 py-2 rounded-xl border border-teal-400/45 bg-teal-950/50 hover:bg-teal-900/65 text-right flex items-center justify-between gap-2 text-xs font-extrabold text-teal-100 transition-colors cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <MountainSnow className="w-4 h-4 text-teal-300 shrink-0" aria-hidden="true" />
                          <span className="truncate">شکل‌دهی زمین سیاره</span>
                        </span>
                        <span className="text-[10.5px] text-teal-200 whitespace-nowrap">
                          {hasSavedTerraforming ? 'ذخیره‌شده' : '۳بعدی'}
                        </span>
                      </button>
                    )}

                    {showStoreHubActions && (
                      <>
                        <button
                          type="button"
                          onClick={() => runSecondaryAction(onOpenStoreHub)}
                          style={cosmeticHudAccentStyle}
                          className="relative min-h-[44px] px-3 py-2 rounded-xl border border-white/15 bg-slate-900/80 hover:bg-slate-800/90 text-right flex items-center justify-between gap-1.5 text-xs font-extrabold text-white transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <ShoppingBag className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                            <span className="truncate">فروشگاه</span>
                          </span>
                          {claimablePassRewardsCount > 0 && (
                            <span className="inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-black text-slate-950 tabular-nums shrink-0">
                              {formatLocalizedNumber(claimablePassRewardsCount, appLanguage)}
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => runSecondaryAction(onOpenFairCosmeticStore)}
                          className="min-h-[44px] px-3 py-2 rounded-xl border border-emerald-400/35 bg-emerald-950/40 hover:bg-emerald-900/55 text-right flex items-center gap-2 text-xs font-extrabold text-emerald-100 transition-colors cursor-pointer"
                        >
                          <Sparkles className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                          <span className="truncate">فروشگاه تزئینی</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => runSecondaryAction(onOpenSeasonPassSub)}
                          className="relative min-h-[44px] px-3 py-2 rounded-xl border border-amber-400/40 bg-amber-950/40 hover:bg-amber-900/55 text-right flex items-center justify-between gap-1.5 text-xs font-extrabold text-amber-100 transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <Trophy className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                            <span className="truncate">بتل‌پس و اشتراک</span>
                          </span>
                          {claimableSeasonFreeCount > 0 && (
                            <span className="inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-black text-slate-950 tabular-nums shrink-0">
                              {formatLocalizedNumber(claimableSeasonFreeCount, appLanguage)}
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => runSecondaryAction(onOpenOptionalRewardedAds)}
                          className="min-h-[44px] px-3 py-2 rounded-xl border border-cyan-400/35 bg-cyan-950/40 hover:bg-cyan-900/55 text-right flex items-center gap-2 text-xs font-extrabold text-cyan-100 transition-colors cursor-pointer"
                        >
                          <Gift className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
                          <span className="truncate">پاداش‌های اختیاری</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => runSecondaryAction(onOpenIapStore)}
                          className="min-h-[44px] px-3 py-2 rounded-xl border border-violet-400/35 bg-violet-950/40 hover:bg-violet-900/55 text-right flex items-center gap-2 text-xs font-extrabold text-violet-100 transition-colors cursor-pointer"
                        >
                          <Package className="w-4 h-4 text-violet-300 shrink-0" aria-hidden="true" />
                          <span className="truncate">بسته‌ها و خرید</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => runSecondaryAction(onOpenReferralGrowth)}
                          className="min-h-[44px] px-3 py-2 rounded-xl border border-amber-400/35 bg-amber-950/35 hover:bg-amber-900/50 text-right flex items-center gap-2 text-xs font-extrabold text-amber-100 transition-colors cursor-pointer"
                        >
                          <Users className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                          <span className="truncate">دعوت دوستان</span>
                        </button>
                      </>
                    )}
                  </div>

                  {/* World Switcher / Create New Planet */}
                  {(worldQuickSummary || onStartNewPlanet) && (
                    <div className="rounded-xl border border-cyan-400/35 bg-cyan-950/30 p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-black text-cyan-200 truncate">
                            {worldQuickSummary?.planetName ?? planetName}
                          </div>
                          <div className="text-[10.5px] text-slate-300 truncate">
                            {worldQuickSummary
                              ? `${worldQuickSummary.seedTitleFa} · سطح ${formatLocalizedNumber(worldQuickSummary.playerLevel, appLanguage)}`
                              : settlementTitleLabel ?? planetName}
                          </div>
                        </div>
                        {onStartNewPlanet && (
                          <button
                            type="button"
                            data-testid="hub-create-new-planet"
                            onClick={() => runSecondaryAction(onStartNewPlanet)}
                            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black shrink-0 cursor-pointer active:scale-95 transition"
                          >
                            <PlusCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>سیاره جدید</span>
                          </button>
                        )}
                      </div>

                      {worldQuickSummary &&
                        worldQuickSummary.ownedPlanets.length > 1 &&
                        onSelectActivePlanet && (
                          <div className="flex items-center gap-1.5 overflow-x-auto pt-1 border-t border-white/10 no-scrollbar">
                            {worldQuickSummary.ownedPlanets.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() =>
                                  runSecondaryAction(() => onSelectActivePlanet(item.id))
                                }
                                className={`min-h-[44px] px-2.5 py-1 rounded-lg border text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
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
                    </div>
                  )}
                </section>

                {/* Section 3: مأموریت‌ها و قوانین دائو */}
                <section className="space-y-2">
                  <div className="text-[11px] font-bold text-slate-400 px-0.5">
                    مأموریت‌ها و قوانین دائو
                  </div>
                  <div className="space-y-2">
                    {showDaoLaws && onOpenDaoLaws && (
                      <button
                        type="button"
                        onClick={() => runSecondaryAction(onOpenDaoLaws)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-amber-400/45 bg-amber-950/45 hover:bg-amber-900/60 text-amber-100 text-xs font-extrabold flex items-center justify-between gap-2 cursor-pointer transition-colors"
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <Sparkles className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            {activeQuestTitleFa ? `بیداری نخستین قانون · ${activeQuestTitleFa}` : 'بیداری نخستین قانون و تالار دائو'}
                          </span>
                        </span>
                        <span className="text-[10.5px] text-amber-200 shrink-0">گشایش</span>
                      </button>
                    )}

                    {activeAdvisorTitleFa && onOpenActiveAdvisor && (
                      <button
                        type="button"
                        onClick={() => runSecondaryAction(onOpenActiveAdvisor)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-violet-400/40 bg-violet-950/40 hover:bg-violet-900/55 text-violet-100 text-xs font-extrabold flex items-center justify-between gap-2 cursor-pointer transition-colors"
                      >
                        <span className="truncate">{activeAdvisorTitleFa}</span>
                        <span className="text-[10.5px] text-violet-200 shrink-0">گشایش قوانین</span>
                      </button>
                    )}

                    {onOpenNextStep && (nextStepOneLinerFa || nextStepCtaLabelFa) && (
                      <button
                        type="button"
                        onClick={() => runSecondaryAction(onOpenNextStep)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-sky-400/35 bg-sky-950/35 hover:bg-sky-900/50 text-sky-100 text-right flex items-center justify-between gap-2 cursor-pointer transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold truncate">
                            راهنمای قدم بعدی
                          </div>
                          {nextStepOneLinerFa && (
                            <div className="text-[10.5px] text-slate-300 truncate">
                              {nextStepOneLinerFa}
                            </div>
                          )}
                        </div>
                        <Compass className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                      </button>
                    )}

                    {activeQuestSummaryFa && onOpenActiveQuest && (
                      <button
                        type="button"
                        onClick={() => runSecondaryAction(onOpenActiveQuest)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-white/12 bg-slate-900/80 hover:bg-slate-800 text-slate-100 text-right flex items-center justify-between gap-2 cursor-pointer transition-colors"
                      >
                        <span className="text-xs font-bold truncate">{activeQuestSummaryFa}</span>
                        <Trophy className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                      </button>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      {showConquestRoadmapBtn && (
                        <button
                          type="button"
                          onClick={() => runSecondaryAction(onOpenConquestRoadmap)}
                          className={`min-h-[44px] px-3 py-2 rounded-xl border text-right flex items-center gap-2 text-xs font-extrabold transition-colors cursor-pointer ${
                            isConquestRoadmapOpen
                              ? 'bg-amber-400 text-slate-950 border-amber-200'
                              : 'border-white/12 bg-slate-900/80 hover:bg-slate-800/90 text-amber-100'
                          }`}
                        >
                          <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span className="truncate">مسیر فتح</span>
                        </button>
                      )}

                      {onOpenPanelTour && (
                        <button
                          type="button"
                          data-testid="hub-panel-tour-btn"
                          onClick={() => runSecondaryAction(onOpenPanelTour)}
                          className="min-h-[44px] px-3 py-2 rounded-xl border border-amber-400/40 bg-amber-950/40 hover:bg-amber-900/60 text-right flex items-center gap-2 text-xs font-extrabold text-amber-100 transition-colors cursor-pointer"
                        >
                          <HelpCircle className="w-4 h-4 shrink-0 text-amber-300" aria-hidden="true" />
                          <span className="truncate">؟ معرفی پنل‌ها</span>
                        </button>
                      )}

                      {onOpenOracleGuide && (
                        <button
                          type="button"
                          data-testid="hub-ai-oracle-guide-btn"
                          onClick={() => runSecondaryAction(onOpenOracleGuide)}
                          className="col-span-2 min-h-[44px] px-3 py-2 rounded-xl border border-teal-400/55 bg-gradient-to-l from-teal-500/20 to-amber-500/15 hover:from-teal-500/30 hover:to-amber-500/25 text-right flex items-center justify-between gap-2 text-xs font-extrabold text-teal-100 transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <Sparkles className="w-4 h-4 shrink-0 text-amber-300" aria-hidden="true" />
                            <span className="truncate">دستیار هوشمند معمار</span>
                          </span>
                          <span className="text-[10.5px] text-amber-200 whitespace-nowrap shrink-0">
                            پیشنهاد و دانشنامه
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          runSecondaryAction(() =>
                            onOpenEncyclopediaTopic(contextualEncyclopediaTopicId),
                          )
                        }
                        className={`col-span-2 min-h-[44px] px-3 py-2 rounded-xl border text-right flex items-center gap-2 text-xs font-extrabold transition-colors cursor-pointer ${
                          isEncyclopediaOpen
                            ? 'bg-sky-400 text-slate-950 border-sky-200'
                            : 'border-white/12 bg-slate-900/80 hover:bg-slate-800/90 text-sky-100'
                        }`}
                      >
                        <HelpCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">راهنما و دانشنامه</span>
                      </button>
                    </div>
                  </div>
                </section>

                {/* Section 4: بخش‌های اصلی بازی (دسترسی ۱۰۰٪ به موارد منتقل‌شده از نوار پایین) */}
                <section className="space-y-2">
                  <div className="text-[11px] font-bold text-slate-400 px-0.5">
                    بخش‌های بازی
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {showPlanetTab && onOpenPlanetTab && (
                      <button
                        type="button"
                        onClick={() => runSecondaryAction(onOpenPlanetTab)}
                        className="min-h-[44px] px-3 py-2 rounded-xl border border-white/12 bg-slate-900/80 hover:bg-slate-800 text-emerald-100 text-xs font-extrabold flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <Globe className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                        <span className="truncate">{getHudText('planet', appLanguage)}</span>
                      </button>
                    )}

                    {showArmyAndBattle && onOpenArmyTab && (
                      <button
                        type="button"
                        onClick={() => runSecondaryAction(onOpenArmyTab)}
                        className="min-h-[44px] px-3 py-2 rounded-xl border border-white/12 bg-slate-900/80 hover:bg-slate-800 text-sky-100 text-xs font-extrabold flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <Shield className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                        <span className="truncate">{formatArmyNavLabel(heroesCount, appLanguage)}</span>
                      </button>
                    )}

                    {showArmyAndBattle && onOpenBattleTab && (
                      <button
                        type="button"
                        onClick={() => runSecondaryAction(onOpenBattleTab)}
                        className="min-h-[44px] px-3 py-2 rounded-xl border border-amber-400/40 bg-amber-950/40 hover:bg-amber-900/55 text-amber-100 text-xs font-extrabold flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <Swords className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                        <span className="truncate">{getHudText('battle', appLanguage)}</span>
                      </button>
                    )}

                    {showQuestsTab && onOpenQuestsTab && (
                      <button
                        type="button"
                        onClick={() => runSecondaryAction(onOpenQuestsTab)}
                        className="relative min-h-[44px] px-3 py-2 rounded-xl border border-white/12 bg-slate-900/80 hover:bg-slate-800 text-amber-100 text-xs font-extrabold flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <Trophy className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                        <span className="truncate">{getHudText('quests', appLanguage)}</span>
                        {hasClaimableQuest && (
                          <span className="w-2.5 h-2.5 rounded-full bg-rose-500 ms-auto shrink-0" />
                        )}
                      </button>
                    )}

                    {showEvolutionTab && onOpenEvolutionTab && (
                      <button
                        type="button"
                        onClick={() => runSecondaryAction(onOpenEvolutionTab)}
                        className="min-h-[44px] px-3 py-2 rounded-xl border border-white/12 bg-slate-900/80 hover:bg-slate-800 text-cyan-100 text-xs font-extrabold flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <BarChart3 className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
                        <span className="truncate">{getHudText('evolution', appLanguage)}</span>
                      </button>
                    )}

                    {showGalaxyTab && onOpenGalaxyTab && (
                      <button
                        type="button"
                        onClick={() => runSecondaryAction(onOpenGalaxyTab)}
                        className="min-h-[44px] px-3 py-2 rounded-xl border border-white/12 bg-slate-900/80 hover:bg-slate-800 text-cyan-100 text-xs font-extrabold flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <Compass className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
                        <span className="truncate">{getHudText('galaxy', appLanguage)}</span>
                      </button>
                    )}

                    {primaryTargetDungeon && onEnterDungeon && (
                      <button
                        type="button"
                        onClick={() => runSecondaryAction(onEnterDungeon)}
                        className="min-h-[44px] px-3 py-2 rounded-xl border border-purple-400/40 bg-purple-950/40 hover:bg-purple-900/55 text-purple-100 text-xs font-extrabold flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <span aria-hidden="true">{primaryTargetDungeon.icon}</span>
                        <span className="truncate">سیاهچال</span>
                      </button>
                    )}

                    {(showHellTab || isHellActive) && onEnterHellWorld && (
                      <button
                        type="button"
                        onClick={() => runSecondaryAction(onEnterHellWorld)}
                        className="min-h-[44px] px-3 py-2 rounded-xl border border-rose-500/40 bg-rose-950/40 hover:bg-rose-900/55 text-rose-100 text-xs font-extrabold flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <Flame className="w-4 h-4 text-rose-300 shrink-0" aria-hidden="true" />
                        <span className="truncate">جهنم</span>
                      </button>
                    )}
                  </div>
                </section>

                {/* Section 5: تنظیمات، اعلان‌ها و نمایش */}
                <section className="space-y-2 pb-1">
                  <div className="text-[11px] font-bold text-slate-400 px-0.5">
                    تنظیمات و نمایش
                  </div>
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => runSecondaryAction(() => onOpenMainMenu('settings'))}
                        className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-extrabold flex items-center gap-2 cursor-pointer transition-colors ${
                          isMainMenuOpen
                            ? 'bg-amber-400 text-slate-950 border-amber-200'
                            : 'border-white/15 bg-slate-900/85 hover:bg-slate-800 text-amber-100'
                        }`}
                      >
                        <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">تنظیمات</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => runSecondaryAction(onOpenNotificationsInbox)}
                        className={`relative min-h-[44px] px-3 py-2 rounded-xl border text-xs font-extrabold flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${
                          isNotificationsModalOpen
                            ? 'bg-amber-400 text-slate-950 border-amber-200'
                            : 'border-white/15 bg-slate-900/85 hover:bg-slate-800 text-slate-100'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <Bell className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                          <span className="truncate">اعلان‌ها</span>
                        </span>
                        {safeUnreadCount > 0 && (
                          <span className="inline-flex min-w-[20px] h-[20px] px-1 items-center justify-center rounded-full bg-rose-500 text-white text-[10px] font-black tabular-nums shrink-0">
                            {safeUnreadCount > 99
                              ? '99+'
                              : formatLocalizedNumber(safeUnreadCount, appLanguage)}
                          </span>
                        )}
                      </button>
                    </div>

                    {onEnterZenMode && (
                      <button
                        type="button"
                        onClick={() => runSecondaryAction(onEnterZenMode)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-sky-400/35 bg-sky-950/35 hover:bg-sky-900/50 text-sky-100 text-xs font-extrabold flex items-center justify-between gap-2 cursor-pointer transition-colors"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Eye className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                          <span>مخفی‌سازی رابط کاربری (حالت تماشا)</span>
                        </span>
                      </button>
                    )}

                    {onTogglePerformanceDiagnostics && (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={showPerformanceDiagnostics}
                        onClick={onTogglePerformanceDiagnostics}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-white/12 bg-slate-900/85 hover:bg-slate-800 text-slate-100 text-xs font-extrabold flex items-center justify-between gap-2 cursor-pointer transition-colors"
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <Activity className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                          <span className="truncate">نمایش آمار عملکرد گرافیکی</span>
                        </span>
                        <span
                          aria-hidden="true"
                          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                            showPerformanceDiagnostics ? 'bg-emerald-500' : 'bg-slate-700'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              showPerformanceDiagnostics ? '-translate-x-6' : '-translate-x-1'
                            }`}
                          />
                        </span>
                      </button>
                    )}

                    {canRefillEnergy && (
                      <button
                        type="button"
                        disabled={!hasDiamondsForRefill}
                        onClick={() => runSecondaryAction(onRefillBattleEnergy)}
                        className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-right flex items-center justify-between gap-2 text-xs font-extrabold transition-colors ${
                          hasDiamondsForRefill
                            ? 'bg-cyan-500/20 hover:bg-cyan-500/30 border-cyan-400/55 text-cyan-100 cursor-pointer'
                            : 'bg-slate-900/60 border-white/10 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <Zap className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>شارژ کامل انرژی نبرد</span>
                        </span>
                        <span className="tabular-nums text-[11px]">
                          {formatLocalizedNumber(
                            BATTLE_ENERGY_CONFIG.refillDiamondCost,
                            appLanguage,
                          )}{' '}
                          الماس
                        </span>
                      </button>
                    )}

                    <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/75 px-3 py-1.5">
                      <span className="text-[11px] font-bold text-slate-300">
                        حالت گرافیک و دما
                      </span>
                      <ThermalModeQuickSwitcher
                        activePresetId={activeThermalPresetId}
                        onSelectPreset={onSelectThermalPreset}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/75 px-3 py-2">
                      <span className="text-[11px] font-bold text-slate-300 whitespace-nowrap">
                        وضعیت ذخیره
                      </span>
                      <SaveStatusIndicator
                        language={appLanguage}
                        localSaveStatus={localSaveHealthStatus}
                      />
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </>,
          document.body,
        )}

      {/* Ultra-compact 1-line direct user-action feedback toast (strictly pointer-events-none) */}
      {(feedbackError || feedbackToast) && (
        <div
          style={{ pointerEvents: 'none' }}
          className="pointer-events-none select-none flex justify-center w-full"
        >
          <div
            role={feedbackError ? 'alert' : 'status'}
            style={{ pointerEvents: 'none' }}
            className={`pointer-events-none max-w-[min(92vw,360px)] px-3 py-1 rounded-full border text-[11px] font-extrabold shadow-lg flex items-center gap-2 sm:backdrop-blur-md ${
              feedbackError
                ? 'bg-rose-950/92 border-rose-400/70 text-rose-100'
                : 'bg-emerald-950/92 border-emerald-400/70 text-emerald-100'
            }`}
          >
            <span className="truncate whitespace-nowrap">
              {feedbackError ?? feedbackToast}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

export const CityTopGlassHud = React.memo(CityTopGlassHudComponent);
CityTopGlassHud.displayName = 'CityTopGlassHud';

export default CityTopGlassHud;
