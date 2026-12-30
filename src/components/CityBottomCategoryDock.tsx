import React, { useCallback } from 'react';
import {
  ChevronUp,
  Globe,
  Hammer,
  Layers,
  Mountain,
  MountainSnow,
  Swords,
  Trophy,
} from 'lucide-react';
import type { AdvisorTopicId, SmartCompassMission } from '../utils/cosmicAdvisorGuideEngine';
import { getLanguageDirection, pickLocalizedText, type AppLanguage } from '../utils/i18nEngine';
import { getHudText } from '../utils/hudLocalizationEngine';
import type {
  GuidanceActionTarget,
  LevelGuidanceEvaluation,
} from '../utils/levelGuidanceEngine';

export interface CityBottomCategoryDockDungeon {
  readonly id: string;
  readonly name: string;
  readonly icon: string;
}

export interface CityBottomCategoryDockProps {
  readonly dockContainerRef?: React.RefObject<HTMLDivElement | null>;
  readonly isMobile: boolean;
  readonly appLanguage: AppLanguage;
  readonly maxContainerWidthPx: number;
  readonly showBottomDock: boolean;
  readonly isDockCollapsed: boolean;
  readonly isTutorialActive: boolean;
  readonly ftueStepIndex: number;
  readonly activeModal: string | null;
  readonly hasNewEventCard: boolean;
  readonly isEnergyScarce: boolean;
  readonly showEvolutionTab: boolean;
  readonly showGalaxyTab: boolean;
  readonly showArmyAndBattle: boolean;
  readonly showDaoLaws: boolean;
  readonly showHellTab: boolean;
  readonly showPlanetTab?: boolean;
  readonly showQuestsTab?: boolean;
  readonly showDungeonButton?: boolean;
  readonly isIranShahrPlanet?: boolean;
  readonly onOpenIranShahrGeography?: () => void;
  readonly isHellActive: boolean;
  readonly heroesCount: number;
  readonly primaryTargetDungeon: CityBottomCategoryDockDungeon | null;
  readonly hasClaimableQuest: boolean;
  readonly isGrandMaster: boolean;
  readonly claimedCoupon: boolean;
  readonly showLevelGuidance: boolean;
  readonly levelGuidanceEvaluation: LevelGuidanceEvaluation;
  readonly isLevelGuidanceCollapsed: boolean;
  readonly onToggleLevelGuidanceCollapsed: () => void;
  readonly onCollapseLevelGuidance: () => void;
  readonly onMeasuredLevelGuidanceHeightChange: (heightPx: number) => void;
  readonly onRoadmapExpandedChange: (expanded: boolean) => void;
  readonly onMissionBannerFocusTap?: (event: React.MouseEvent<HTMLDivElement>) => void;
  readonly onTriggerGuidanceAction: (target: GuidanceActionTarget) => void;
  readonly onClaimGuidanceReward: (stepId: string) => void;
  readonly showMobileVillageQuickActions: boolean;
  readonly isBuildPlacementMode: boolean;
  readonly remainingEmptyPlotsCount: number;
  readonly hasBuiltBarracks: boolean;
  readonly canTrainSoldier: boolean;
  readonly villageSoldiers: number;
  readonly onToggleBuildPlacementMode: () => void;
  readonly onTrainSoldier: () => void;
  readonly showMobileNextStepChip: boolean;
  readonly compassMission: SmartCompassMission;
  readonly onNavigateNextStep: (topic: AdvisorTopicId) => void;
  readonly onToggleModal: (modal: 'cards' | 'planet' | 'evolution' | 'map' | 'army' | 'battle' | 'daos' | 'quests') => void;
  readonly onEnterLiveTerraforming?: () => void;
  readonly onEnterDungeon: () => void;
  readonly onEnterHellWorld: () => void;
  readonly onToggleDockCollapsed: (collapsed: boolean) => void;
  readonly onHudDraggingChange: (dragging: boolean) => void;
}

/**
 * Clean, zero-clipping bottom dock showing at most 5 primary readable actions on both
 * mobile (360px+) and desktop. All secondary tabs live inside the top-right ☰ menu drawer.
 * Floating guidance widgets and chip strips above the dock have been removed to keep 70%
 * of the 3D viewport unobstructed.
 */
const CityBottomCategoryDockComponent: React.FC<CityBottomCategoryDockProps> = ({
  dockContainerRef,
  appLanguage,
  showBottomDock,
  isDockCollapsed,
  isTutorialActive,
  ftueStepIndex,
  activeModal,
  hasNewEventCard,
  isEnergyScarce,
  showArmyAndBattle,
  showPlanetTab = true,
  showQuestsTab = true,
  isIranShahrPlanet = false,
  onOpenIranShahrGeography,
  hasClaimableQuest,
  isGrandMaster,
  claimedCoupon,
  isBuildPlacementMode,
  onToggleBuildPlacementMode,
  onToggleModal,
  onEnterLiveTerraforming,
  onToggleDockCollapsed,
  onHudDraggingChange,
}) => {
  const dir = getLanguageDirection(appLanguage);
  const stopEvent = useCallback((event: React.SyntheticEvent) => {
    event.stopPropagation();
  }, []);

  if (!showBottomDock) {
    return null;
  }

  const showIranShahrButton = Boolean(isIranShahrPlanet && onOpenIranShahrGeography);
  // Strictly MAX 5 primary buttons (zero horizontal overflow on 360px viewports)
  const useBattleAsFifth = showIranShahrButton && showArmyAndBattle;
  const showPlanetInDock = !useBattleAsFifth && showPlanetTab;
  const showBattleInDock = useBattleAsFifth || (!showIranShahrButton && showArmyAndBattle);
  const showQuestsFallback = !showIranShahrButton && !showArmyAndBattle && showQuestsTab;

  return (
    <div
      dir={dir}
      className="relative z-40 pointer-events-none w-full max-w-full flex flex-col items-center pb-[max(0.35rem,env(safe-area-inset-bottom,0px))] overflow-x-clip"
    >
      <div
        ref={dockContainerRef}
        className="pointer-events-none w-full max-w-full flex justify-center px-1.5 sm:px-2"
      >
        {isDockCollapsed && !isTutorialActive ? (
          <button
            type="button"
            onClick={() => onToggleDockCollapsed(false)}
            aria-label={pickLocalizedText(
              'نمایش نوار ابزار پایین',
              'Show bottom command bar',
              appLanguage,
            )}
            className={`relative z-40 pointer-events-auto min-w-[44px] min-h-[44px] px-4 py-2 rounded-2xl bg-[#070d1c]/95 hover:bg-slate-900 sm:backdrop-blur-md border text-slate-100 shadow-2xl inline-flex items-center justify-center gap-2 text-xs font-extrabold cursor-pointer transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
              isIranShahrPlanet ? 'iranshahr-hud-frame border-teal-400/40' : 'border-white/15'
            }`}
          >
            <ChevronUp className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">
              {pickLocalizedText('منوی فرماندهی', 'Command Menu', appLanguage)}
            </span>
          </button>
        ) : (
          <div
            className={`relative z-40 pointer-events-auto w-full max-w-[min(calc(100vw-0.75rem),480px)] overflow-hidden rounded-2xl border bg-[#070d1c]/95 sm:backdrop-blur-md shadow-[0_12px_32px_rgba(2,6,23,0.78)] ${
              isIranShahrPlanet ? 'iranshahr-hud-frame border-teal-400/40' : 'border-white/15'
            }`}
          >
            {isIranShahrPlanet && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-10 top-0 h-[1.5px] z-20 iranshahr-ornament-line"
              />
            )}

            <nav
              aria-label={pickLocalizedText(
                'نوار ابزار پایین بازی',
                'Game bottom navigation dock',
                appLanguage,
              )}
              onPointerDown={(e) => {
                onHudDraggingChange(true);
                e.stopPropagation();
              }}
              onPointerUp={() => onHudDraggingChange(false)}
              onPointerCancel={() => onHudDraggingChange(false)}
              onTouchStart={stopEvent}
              onWheel={stopEvent}
              className="flex items-stretch gap-1 w-full p-1.5"
            >
              {/* 1. ساخت بنا */}
              <button
                type="button"
                data-tutorial-id="btn-build"
                onClick={onToggleBuildPlacementMode}
                aria-label={pickLocalizedText(
                  'ساخت بنا در شهر',
                  'Build Village Structures',
                  appLanguage,
                )}
                aria-pressed={isBuildPlacementMode}
                className={`pointer-events-auto relative min-w-0 flex-1 min-h-[48px] px-1 py-1.5 rounded-xl flex flex-col items-center justify-center gap-1 border transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 cursor-pointer ${
                  isBuildPlacementMode
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                    : isTutorialActive && ftueStepIndex === 2
                      ? 'bg-amber-400/25 border-amber-300 text-amber-100 ring-2 ring-amber-400/80'
                      : 'bg-slate-900/80 hover:bg-slate-800 border-white/12 text-emerald-200'
                }`}
              >
                <Hammer className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                <span className="text-[10.5px] font-extrabold leading-none whitespace-nowrap truncate max-w-full">
                  {pickLocalizedText('ساخت بنا', 'Build', appLanguage)}
                </span>
              </button>

              {/* 2. شکل‌دهی */}
              {onEnterLiveTerraforming && (
                <button
                  type="button"
                  data-tutorial-id="btn-terraform"
                  onClick={onEnterLiveTerraforming}
                  aria-label={pickLocalizedText(
                    'شکل‌دهی زمین و اقلیم سیاره',
                    'Planet Terraforming',
                    appLanguage,
                  )}
                  className={`pointer-events-auto relative min-w-0 flex-1 min-h-[48px] px-1 py-1.5 rounded-xl flex flex-col items-center justify-center gap-1 border transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300 cursor-pointer ${
                    isTutorialActive && ftueStepIndex === 1
                      ? 'bg-amber-400/25 border-amber-300 text-amber-100 ring-2 ring-amber-400/80'
                      : 'bg-slate-900/80 hover:bg-slate-800 border-teal-400/30 text-teal-200'
                  }`}
                >
                  <MountainSnow className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                  <span className="text-[10.5px] font-extrabold leading-none whitespace-nowrap truncate max-w-full">
                    {pickLocalizedText('شکل‌دهی', 'Terraform', appLanguage)}
                  </span>
                </button>
              )}

              {/* 3. ایران‌شهر (ONLY when Iran-Shahr planet is active) */}
              {showIranShahrButton && onOpenIranShahrGeography && (
                <button
                  type="button"
                  data-tutorial-id="btn-iranshahr-geo"
                  onClick={onOpenIranShahrGeography}
                  aria-label="جغرافیای ایران‌شهر"
                  className="pointer-events-auto relative min-w-0 flex-1 min-h-[48px] px-1 py-1.5 rounded-xl flex flex-col items-center justify-center gap-1 border bg-teal-950/75 hover:bg-teal-900/80 border-teal-400/45 text-amber-200 transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300 cursor-pointer"
                >
                  <Mountain className="w-[18px] h-[18px] text-teal-200 shrink-0" aria-hidden="true" />
                  <span className="text-[10.5px] font-extrabold leading-none whitespace-nowrap truncate max-w-full">
                    ایران‌شهر
                  </span>
                </button>
              )}

              {/* 4. رویدادها */}
              <button
                type="button"
                data-tutorial-id="btn-cards"
                onClick={() => onToggleModal('cards')}
                aria-label={pickLocalizedText(
                  'رویدادها و کارت‌ها',
                  'Events & Cards',
                  appLanguage,
                )}
                aria-pressed={activeModal === 'cards'}
                className={`pointer-events-auto relative min-w-0 flex-1 min-h-[48px] px-1 py-1.5 rounded-xl flex flex-col items-center justify-center gap-1 border transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 cursor-pointer ${
                  activeModal === 'cards'
                    ? 'bg-violet-500/25 border-violet-400 text-violet-100'
                    : isTutorialActive && ftueStepIndex === 3
                      ? 'bg-amber-400/25 border-amber-300 text-amber-100 ring-2 ring-amber-400/80'
                      : 'bg-slate-900/80 hover:bg-slate-800 border-white/12 text-violet-200'
                }`}
              >
                <Layers className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                <span className="text-[10.5px] font-extrabold leading-none whitespace-nowrap truncate max-w-full">
                  {getHudText('events', appLanguage)}
                </span>
                {hasNewEventCard && activeModal !== 'cards' && (
                  <span
                    aria-label={pickLocalizedText(
                      'کارت رویداد جدید آماده است',
                      'New event card ready',
                      appLanguage,
                    )}
                    className="absolute top-1 end-1.5 w-2.5 h-2.5 rounded-full bg-rose-500 border border-slate-950"
                  />
                )}
              </button>

              {/* 5a. نبرد (when shown as primary combat button) */}
              {showBattleInDock && (
                <button
                  type="button"
                  data-tutorial-id="btn-battle"
                  onClick={() => onToggleModal('battle')}
                  aria-label={pickLocalizedText('نبرد PvP', 'PvP Battle', appLanguage)}
                  aria-pressed={activeModal === 'battle'}
                  className={`pointer-events-auto relative min-w-0 flex-1 min-h-[48px] px-1 py-1.5 rounded-xl flex flex-col items-center justify-center gap-1 border transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 cursor-pointer ${
                    activeModal === 'battle'
                      ? 'bg-amber-400 text-slate-950 border-amber-200'
                      : 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/55 text-amber-200'
                  }`}
                >
                  <Swords className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                  <span className="text-[10.5px] font-extrabold leading-none whitespace-nowrap truncate max-w-full">
                    {getHudText('battle', appLanguage)}
                  </span>
                </button>
              )}

              {/* 5b. مأموریت‌ها fallback when neither Iran-Shahr nor Battle occupies slot */}
              {showQuestsFallback && (
                <button
                  type="button"
                  data-tutorial-id="btn-quests"
                  onClick={() => onToggleModal('quests')}
                  aria-label={pickLocalizedText('چالش‌ها و جوایز', 'Quests & Rewards', appLanguage)}
                  aria-pressed={activeModal === 'quests'}
                  className={`pointer-events-auto relative min-w-0 flex-1 min-h-[48px] px-1 py-1.5 rounded-xl flex flex-col items-center justify-center gap-1 border transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 cursor-pointer ${
                    activeModal === 'quests'
                      ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                      : 'bg-slate-900/80 hover:bg-slate-800 border-white/12 text-amber-200'
                  }`}
                >
                  <Trophy className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                  <span className="text-[10.5px] font-extrabold leading-none whitespace-nowrap truncate max-w-full">
                    {getHudText('quests', appLanguage)}
                  </span>
                  {(hasClaimableQuest || (isGrandMaster && !claimedCoupon)) &&
                    activeModal !== 'quests' && (
                      <span
                        aria-label="جایزه آماده دریافت"
                        className="absolute top-1 end-1.5 w-2.5 h-2.5 rounded-full bg-rose-500 border border-slate-950"
                      />
                    )}
                </button>
              )}

              {/* 5c. سیاره */}
              {showPlanetInDock && (
                <button
                  type="button"
                  data-tutorial-id="btn-planet"
                  onClick={() => onToggleModal('planet')}
                  aria-label={pickLocalizedText(
                    'مدیریت سیاره و شهر',
                    'Planet & City Management',
                    appLanguage,
                  )}
                  aria-pressed={activeModal === 'planet'}
                  className={`pointer-events-auto relative min-w-0 flex-1 min-h-[48px] px-1 py-1.5 rounded-xl flex flex-col items-center justify-center gap-1 border transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 cursor-pointer ${
                    activeModal === 'planet'
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                      : 'bg-slate-900/80 hover:bg-slate-800 border-white/12 text-emerald-200'
                  }`}
                >
                  <Globe className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                  <span className="text-[10.5px] font-extrabold leading-none whitespace-nowrap truncate max-w-full">
                    {getHudText('planet', appLanguage)}
                  </span>
                  {isEnergyScarce && activeModal !== 'planet' && (
                    <span
                      aria-label={pickLocalizedText(
                        'هشدار کمبود انرژی',
                        'Low energy warning',
                        appLanguage,
                      )}
                      className="absolute top-1 end-1.5 w-2.5 h-2.5 rounded-full bg-rose-500 border border-slate-950"
                    />
                  )}
                </button>
              )}
            </nav>
          </div>
        )}
      </div>
    </div>
  );
};

export const CityBottomCategoryDock = React.memo(CityBottomCategoryDockComponent);
CityBottomCategoryDock.displayName = 'CityBottomCategoryDock';

export default CityBottomCategoryDock;
