import React, { Suspense, useEffect, useRef, useState } from 'react';
import {
  playGameSfx,
  setAmbientAudioScene,
  type GameAmbientSceneId,
} from '../utils/gameAudioAndFeelEngine';
import type { DeceasedSoulRecord } from '../utils/creatureLifecycleEngine';
import type {
  HuntContractSpec,
  HunterGuildProgress,
  HunterSkillTrainingSpec,
} from '../utils/hunterGuildEngine';
import type {
  EndlessHunterMission,
  HunterTacticalApproach,
} from '../utils/heroHunterDungeonBalanceEngine';
import {
  getHotelDungeonRumors,
  getHotelRareTravelers,
  getHotelRestPackages,
  type CityHotelState,
  type DungeonRumorSpec,
  type HotelRestPackage,
  type RareTravelerSpec,
} from '../utils/cityHotelEngine';
import { isBrowserOffline } from '../utils/offlineStateIntegrityEngine';
import type {
  CityPolicyDecreeId,
  CityPolicyState,
} from '../utils/cityPolicyVisualEngine';
import type { ReincarnationPathId } from '../utils/reincarnationEngine';
import type { DungeonLootReward } from '../utils/dungeonLootAndBossEngine';
import type { DungeonInterior3DProps } from './DungeonInterior3D';
import type { HallOfLaws3DProps } from './HallOfLaws3D';
import type { HellWorld3DStandaloneProps } from './HellWorld3D';

const DEFAULT_OFFLINE_HOTEL_STATE: CityHotelState = {
  discoveredRumorIds: [],
  greetedTravelerIds: [],
  lastRestGameDay: 0,
};

interface HotelFeedbackState {
  readonly ok: boolean;
  readonly messageFa: string;
}

interface OfflineHotelFallbackProps {
  cityName?: string;
  cityLevel: number;
  currentGameDay: number;
  gold: number;
  hotelState: CityHotelState;
  hotelFeedback?: HotelFeedbackState | null;
  battleEnergy?: number;
  maxBattleEnergy?: number;
  planetEnergy?: number;
  planetEnergyCap?: number;
  moralePct?: number;
  onRest: (pkg: HotelRestPackage) => void;
  onInteractTraveler: (traveler: RareTravelerSpec) => void;
  onUnlockRumor: (rumor: DungeonRumorSpec) => void;
  onClose: () => void;
}

const OfflineCityHotelFallbackPanel: React.FC<OfflineHotelFallbackProps> = ({
  cityName,
  cityLevel,
  currentGameDay,
  gold,
  hotelState,
  hotelFeedback = null,
  battleEnergy,
  maxBattleEnergy,
  planetEnergy,
  planetEnergyCap,
  moralePct,
  onRest,
  onInteractTraveler,
  onUnlockRumor,
  onClose,
}) => {
  const packages = getHotelRestPackages(cityLevel);
  const travelers = getHotelRareTravelers(cityLevel, currentGameDay);
  const rumors = getHotelDungeonRumors(cityLevel, currentGameDay);
  const greetedSet = new Set(hotelState.greetedTravelerIds ?? []);
  const rumorSet = new Set(hotelState.discoveredRumorIds ?? []);

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="هتل و مهمان‌خانه شهر"
      className="fixed inset-0 z-50 flex flex-col bg-[#080d1e] text-slate-100 overflow-y-auto"
    >
      <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-amber-400/25 bg-[#0c1329]/95 px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-base font-black text-amber-200 truncate">
            هتل و مهمان‌خانه {cityName || 'شهر'}
          </h2>
          <p className="text-xs text-slate-300">
            حالت محلی و آفلاین فعال است · سکه طلا: {Math.max(0, Math.floor(gold)).toLocaleString('fa-IR')}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[40px] rounded-xl border border-white/15 bg-white/10 hover:bg-white/20 px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
        >
          بازگشت
        </button>
      </header>

      <div className="mx-auto w-full max-w-3xl p-4 space-y-5">
        {hotelFeedback && (
          <div
            role={hotelFeedback.ok ? 'status' : 'alert'}
            data-testid="hotel-feedback-banner"
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-extrabold leading-relaxed ${
              hotelFeedback.ok
                ? 'border-emerald-400/50 bg-emerald-950/75 text-emerald-100'
                : 'border-amber-400/55 bg-amber-950/75 text-amber-100'
            }`}
          >
            {hotelFeedback.messageFa}
          </div>
        )}

        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-amber-300">اتاق‌ها و بسته‌های استراحت</h3>
            {(Number.isFinite(battleEnergy) && Number.isFinite(maxBattleEnergy)) ||
            (Number.isFinite(planetEnergy) && Number.isFinite(planetEnergyCap)) ||
            Number.isFinite(moralePct) ? (
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-300 tabular-nums">
                {Number.isFinite(battleEnergy) && Number.isFinite(maxBattleEnergy) && (
                  <span>
                    انرژی نبرد: {Math.max(0, Math.floor(battleEnergy!)).toLocaleString('fa-IR')}/
                    {Math.max(0, Math.floor(maxBattleEnergy!)).toLocaleString('fa-IR')}
                  </span>
                )}
                {Number.isFinite(planetEnergy) && Number.isFinite(planetEnergyCap) && (
                  <span>
                    انرژی شهر: {Math.max(0, Math.floor(planetEnergy!)).toLocaleString('fa-IR')}/
                    {Math.max(0, Math.floor(planetEnergyCap!)).toLocaleString('fa-IR')}
                  </span>
                )}
                {Number.isFinite(moralePct) && (
                  <span>روحیه: {Math.max(0, Math.min(100, Math.round(moralePct!))).toLocaleString('fa-IR')}٪</span>
                )}
              </div>
            ) : null}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {packages.map((pkg) => {
              const canAfford = gold >= pkg.goldCost;
              return (
                <div
                  key={pkg.id}
                  className="rounded-xl border border-amber-400/25 bg-[#101936] p-3 flex flex-col justify-between gap-2.5"
                >
                  <div>
                    <div className="text-sm font-bold text-white">{pkg.titleFa}</div>
                    <p className="text-xs text-slate-300 mt-1">{pkg.shortEffectFa}</p>
                  </div>
                  <button
                    type="button"
                    aria-disabled={!canAfford}
                    onClick={() => onRest(pkg)}
                    className={`min-h-[44px] w-full rounded-lg px-3 py-2 text-xs font-extrabold transition-colors cursor-pointer ${
                      canAfford
                        ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 active:scale-[0.98]'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600/70'
                    }`}
                  >
                    اقامت ({pkg.goldCost.toLocaleString('fa-IR')} طلا)
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <section className="space-y-2.5">
          <h3 className="text-sm font-extrabold text-cyan-300">مسافران نادر مهمان‌خانه</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {travelers.map((traveler) => {
              const greeted = greetedSet.has(traveler.id);
              return (
                <div
                  key={traveler.id}
                  className="rounded-xl border border-cyan-400/25 bg-[#101936] p-3 flex flex-col justify-between gap-2.5"
                >
                  <div>
                    <div className="text-sm font-bold text-white">{traveler.nameFa}</div>
                    <div className="text-[11px] text-cyan-200/90">{traveler.titleFa}</div>
                    <p className="text-xs text-slate-300 mt-1">{traveler.giftDescFa}</p>
                  </div>
                  <button
                    type="button"
                    disabled={greeted || gold < traveler.goldCost}
                    onClick={() => onInteractTraveler(traveler)}
                    className={`min-h-[40px] w-full rounded-lg px-3 py-2 text-xs font-extrabold transition-colors ${
                      greeted
                        ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 cursor-not-allowed'
                        : gold >= traveler.goldCost
                          ? 'bg-cyan-400 hover:bg-cyan-300 text-slate-950 cursor-pointer'
                          : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    {greeted
                      ? 'ملاقات انجام شد ✓'
                      : `گفت‌وگو (${traveler.goldCost.toLocaleString('fa-IR')} طلا)`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <section className="space-y-2.5">
          <h3 className="text-sm font-extrabold text-purple-300">شایعات سیاه‌چال و گنجینه‌ها</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {rumors.map((rumor) => {
              const unlocked = rumorSet.has(rumor.id);
              return (
                <div
                  key={rumor.id}
                  className="rounded-xl border border-purple-400/25 bg-[#101936] p-3 flex flex-col justify-between gap-2.5"
                >
                  <div>
                    <div className="text-sm font-bold text-white">{rumor.titleFa}</div>
                    <p className="text-xs text-slate-300 mt-1">{rumor.hintFa}</p>
                    <p className="text-[11px] text-amber-300 mt-1">
                      پاداش غنیمت: +{rumor.bonusLootPct.toLocaleString('fa-IR')}٪
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={unlocked || gold < rumor.goldCost}
                    onClick={() => onUnlockRumor(rumor)}
                    className={`min-h-[40px] w-full rounded-lg px-3 py-2 text-xs font-extrabold transition-colors ${
                      unlocked
                        ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 cursor-not-allowed'
                        : gold >= rumor.goldCost
                          ? 'bg-purple-400 hover:bg-purple-300 text-slate-950 cursor-pointer'
                          : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    {unlocked
                      ? 'ثبت‌شده ✓'
                      : `خرید سرنخ (${rumor.goldCost.toLocaleString('fa-IR')} طلا)`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};

class OfflinePanelErrorBoundary extends React.Component<
  {
    fallback: React.ReactNode;
    resetKey: string;
    children: React.ReactNode;
  },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; resetKey: string; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: { resetKey: string }): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

const DungeonInterior3D = React.lazy(() =>
  import('./DungeonInterior3D').then((m) => ({ default: m.DungeonInterior3D })),
);
const HallOfLaws3D = React.lazy(() =>
  import('./HallOfLaws3D').then((m) => ({ default: m.HallOfLaws3D })),
);
const HellWorld3D = React.lazy(() =>
  import('./HellWorld3D').then((m) => ({ default: m.HellWorld3D })),
);
const CityCemetery3D = React.lazy(() =>
  import('./CityCemetery3D').then((m) => ({ default: m.CityCemetery3D })),
);
const ReincarnationWorld3D = React.lazy(() =>
  import('./ReincarnationWorld3D').then((m) => ({ default: m.ReincarnationWorld3D })),
);
const HunterGuild3D = React.lazy(() =>
  import('./HunterGuild3D').then((m) => ({ default: m.HunterGuild3D })),
);
const CityHotel3D = React.lazy(() =>
  import('./CityHotel3D').then((m) => ({ default: m.CityHotel3D })),
);
const CouncilHall3D = React.lazy(() =>
  import('./CouncilHall3D').then((m) => ({ default: m.CouncilHall3D })),
);

export interface World3DModalHostProps {
  /** Active full-screen 3D dungeon interior session (or null when inactive) */
  dungeonInteriorProps: DungeonInterior3DProps | null;
  hasHotelRumor?: boolean;
  onRoomReward?: (reward: { gold?: number; energy?: number; messageFa: string }) => void;
  onClaimDungeonLoot?: (loot: DungeonLootReward) => void;
  onDungeonInteriorClickCapture?: React.MouseEventHandler<HTMLDivElement>;
  /** Active full-screen 3D Hell Realm session (or null when inactive) */
  hellWorldProps: HellWorld3DStandaloneProps | null;
  /** Active full-screen 3D Hall of Laws sanctuary (or null when inactive) */
  hallOfLawsProps: HallOfLaws3DProps | null;
  onOpenDaoLawsDetailsModal?: () => void;
  /** Active full-screen 3D City Cemetery sanctuary */
  showCemetery?: boolean;
  deceasedRecords?: readonly DeceasedSoulRecord[];
  cityName?: string;
  saveId?: string;
  isIranShahrActive?: boolean;
  prefersReducedMotion?: boolean;
  muted?: boolean;
  onBlessSoul?: (recordId: string) => void;
  soulEssence?: number;
  purifiedSoulIds?: readonly string[];
  canHoldRitual?: boolean;
  onHoldMemorialRitual?: () => void;
  onCeremonyExecuted?: (payload: {
    ritualId: 'peaceful_lantern' | 'grand_heroic' | 'soul_reincarnation';
    goldSpent: number;
    essenceGained: number;
    essenceSpent: number;
    moraleBoostPct: number;
    populationBonus: number;
    heroPowerBonus: number;
    honoredSoulNameFa: string;
    messageFa: string;
  }) => void;
  /** Active full-screen 3D Reincarnation sanctuary */
  showReincarnation?: boolean;
  purifiedSouls?: readonly DeceasedSoulRecord[];
  rebornCount?: number;
  onReincarnateSoul?: (recordId: string, pathId: ReincarnationPathId) => void;
  /** Active full-screen 3D Hunter's Guild sanctuary */
  showHunterGuild?: boolean;
  cityLevel?: number;
  currentGameDay?: number;
  playerPower?: number;
  gold?: number;
  progress?: HunterGuildProgress;
  onAcceptAndRunContract?: (contract: HuntContractSpec) => void;
  onStartEndlessDispatch?: (
    mission: EndlessHunterMission,
    approach: HunterTacticalApproach,
  ) => void;
  onClaimEndlessDispatch?: () => void;
  onTrainSkill?: (skill: HunterSkillTrainingSpec) => void;
  /** Active full-screen 3D City Hotel & Inn sanctuary */
  showCityHotel?: boolean;
  hotelState?: CityHotelState;
  hotelFeedback?: HotelFeedbackState | null;
  battleEnergy?: number;
  maxBattleEnergy?: number;
  planetEnergy?: number;
  planetEnergyCap?: number;
  onRest?: (pkg: HotelRestPackage) => void;
  onInteractTraveler?: (traveler: RareTravelerSpec) => void;
  onUnlockRumor?: (rumor: DungeonRumorSpec) => void;
  /** Active full-screen 3D Council Hall & Policy Chamber */
  showCouncilHall?: boolean;
  policyState?: CityPolicyState;
  moralePct?: number;
  onEnactPolicy?: (decreeId: CityPolicyDecreeId) => void;
  onClose?: () => void;
}

export const World3DModalHost: React.FC<World3DModalHostProps> = ({
  dungeonInteriorProps,
  hasHotelRumor,
  onRoomReward,
  onClaimDungeonLoot,
  onDungeonInteriorClickCapture,
  hellWorldProps,
  hallOfLawsProps,
  onOpenDaoLawsDetailsModal,
  showCemetery = false,
  deceasedRecords = [],
  cityName,
  saveId,
  isIranShahrActive = false,
  prefersReducedMotion = false,
  muted = false,
  onBlessSoul,
  soulEssence = 0,
  purifiedSoulIds,
  canHoldRitual,
  onHoldMemorialRitual,
  onCeremonyExecuted,
  showReincarnation = false,
  purifiedSouls = [],
  rebornCount = 0,
  onReincarnateSoul,
  showHunterGuild = false,
  cityLevel = 1,
  currentGameDay = 1,
  playerPower,
  gold = 0,
  progress,
  onAcceptAndRunContract,
  onStartEndlessDispatch,
  onClaimEndlessDispatch,
  onTrainSkill,
  showCityHotel = false,
  hotelState,
  hotelFeedback = null,
  battleEnergy,
  maxBattleEnergy,
  planetEnergy,
  planetEnergyCap,
  onRest,
  onInteractTraveler,
  onUnlockRumor,
  showCouncilHall = false,
  policyState,
  moralePct,
  onEnactPolicy,
  onClose,
}) => {
  const showLawsHall = Boolean(hallOfLawsProps);
  const showDungeon = Boolean(dungeonInteriorProps);
  const showHell = Boolean(hellWorldProps);
  const hasActive3DRealm =
    showLawsHall ||
    showDungeon ||
    showHell ||
    showCemetery ||
    showReincarnation ||
    showHunterGuild ||
    showCityHotel ||
    showCouncilHall;

  const prevRealmKeyRef = useRef<string>('none');
  const [isRealmVisible, setIsRealmVisible] = useState(false);

  useEffect(() => {
    const activeRealmKey = showDungeon
      ? 'dungeon'
      : showHell
        ? 'hell'
        : showReincarnation
          ? 'reincarnation'
          : showCemetery
            ? 'cemetery'
            : showLawsHall
              ? 'laws'
              : showCouncilHall
                ? 'council'
                : showHunterGuild
                  ? 'hunter_guild'
                  : showCityHotel
                    ? 'city_hotel'
                    : 'none';

    const targetAmbient: GameAmbientSceneId = showDungeon
      ? 'dungeon_deep'
      : showHell
        ? 'hell_forge'
        : showReincarnation || showCemetery
          ? 'reincarnation_astral'
          : showLawsHall || showCouncilHall
            ? 'laws_temple'
            : 'planet_peaceful';

    setAmbientAudioScene(targetAmbient);

    if (activeRealmKey !== 'none' && prevRealmKeyRef.current !== activeRealmKey) {
      playGameSfx('panel_open');
    }
    prevRealmKeyRef.current = activeRealmKey;

    if (activeRealmKey === 'none') {
      setIsRealmVisible(false);
      return;
    }

    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      setIsRealmVisible(false);
      const rafId = window.requestAnimationFrame(() => {
        setIsRealmVisible(true);
      });
      return () => {
        window.cancelAnimationFrame(rafId);
      };
    }

    setIsRealmVisible(true);
    return undefined;
  }, [
    showLawsHall,
    showDungeon,
    showHell,
    showCemetery,
    showReincarnation,
    showHunterGuild,
    showCityHotel,
    showCouncilHall,
  ]);

  if (!hasActive3DRealm) {
    return null;
  }

  const loadingMessage = dungeonInteriorProps
    ? 'در حال بارگذاری فضای سه‌بعدی سیاه‌چال...'
    : hellWorldProps
      ? 'در حال گشودن قلمرو سه‌بعدی جهنم...'
      : showCemetery
        ? 'در حال گشودن آرامستان سه‌بعدی شهر...'
        : showReincarnation
          ? 'در حال گشودن دنیای تناسخ و چرخ سامسارا...'
          : showHunterGuild
            ? 'در حال گشودن تالار سه‌بعدی انجمن شکارچیان...'
            : showCityHotel
              ? 'در حال گشودن لابی سه‌بعدی هتل و مهمان‌خانه...'
              : showCouncilHall
                ? 'در حال گشودن تالار سه‌بعدی شورا و سیاست...'
                : 'در حال گشودن تالار قوانین کیهانی...';

  const offlineNow = isBrowserOffline();
  const safeHotelState: CityHotelState = hotelState ?? DEFAULT_OFFLINE_HOTEL_STATE;
  const offlineHotelFallback = (
    <OfflineCityHotelFallbackPanel
      cityName={cityName}
      cityLevel={cityLevel}
      currentGameDay={currentGameDay}
      gold={gold}
      hotelState={safeHotelState}
      hotelFeedback={hotelFeedback}
      battleEnergy={battleEnergy}
      maxBattleEnergy={maxBattleEnergy}
      planetEnergy={planetEnergy}
      planetEnergyCap={planetEnergyCap}
      moralePct={moralePct}
      onRest={onRest ?? (() => {})}
      onInteractTraveler={onInteractTraveler ?? (() => {})}
      onUnlockRumor={onUnlockRumor ?? (() => {})}
      onClose={onClose ?? (() => {})}
    />
  );

  const boundaryFallback = showCityHotel ? (
    offlineHotelFallback
  ) : (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-[#060914] p-6 text-center text-amber-100"
    >
      <p className="text-sm font-bold text-slate-200">
        بارگذاری نمای سه‌بعدی در حالت آفلاین در دسترس نیست.
      </p>
      <button
        type="button"
        onClick={onClose}
        className="min-h-[44px] rounded-xl bg-amber-400 hover:bg-amber-300 px-5 py-2.5 text-xs font-black text-slate-950 cursor-pointer"
      >
        بازگشت به شهر
      </button>
    </div>
  );

  const realmResetKey = `${showDungeon}-${showHell}-${showLawsHall}-${showCemetery}-${showReincarnation}-${showHunterGuild}-${showCityHotel}-${showCouncilHall}`;

  return (
    <div
      className={`fixed inset-0 z-50 transition-opacity duration-200 ${
        isRealmVisible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <OfflinePanelErrorBoundary fallback={boundaryFallback} resetKey={realmResetKey}>
        {showCityHotel && offlineNow ? (
          offlineHotelFallback
        ) : (
          <Suspense
            fallback={
              showCityHotel ? (
                offlineHotelFallback
              ) : (
                <div
                  dir="rtl"
                  className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#060914] text-amber-100"
                >
                  <div className="h-9 w-9 animate-spin rounded-full border-2 border-amber-400/30 border-t-amber-400" />
                  <p className="mt-3 text-sm font-bold text-slate-200">{loadingMessage}</p>
                </div>
              )
            }
          >
            {(() => {
              if (dungeonInteriorProps) {
                return (
                  <div className="contents" onClickCapture={onDungeonInteriorClickCapture}>
                    <DungeonInterior3D
                      {...dungeonInteriorProps}
                      hasHotelRumor={hasHotelRumor ?? dungeonInteriorProps.hasHotelRumor}
                      playerPower={playerPower ?? dungeonInteriorProps.playerPower}
                      onRoomReward={onRoomReward ?? dungeonInteriorProps.onRoomReward}
                      onClaimDungeonLoot={onClaimDungeonLoot ?? dungeonInteriorProps.onClaimDungeonLoot}
                    />
                  </div>
                );
              }
              if (hellWorldProps) {
                return <HellWorld3D {...hellWorldProps} />;
              }
              if (hallOfLawsProps) {
                return (
                  <>
                    <HallOfLaws3D {...hallOfLawsProps} />
                    {onOpenDaoLawsDetailsModal && (
                      <button
                        type="button"
                        onClick={onOpenDaoLawsDetailsModal}
                        className="fixed top-[max(4.5rem,calc(env(safe-area-inset-top)+3.75rem))] left-3 sm:left-5 z-[55] min-h-[40px] rounded-xl bg-[#0c1226]/92 hover:bg-[#162040] border border-amber-400/35 px-3.5 py-2 text-xs font-extrabold text-amber-200 shadow-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        فهرست کامل و جزئیات
                      </button>
                    )}
                  </>
                );
              }
              if (showCemetery) {
                return (
                  <div className="fixed inset-0 z-50">
                    <CityCemetery3D
                      deceasedRecords={deceasedRecords}
                      cityName={cityName}
                      saveId={saveId}
                      gold={gold}
                      currentGameDay={currentGameDay}
                      isIranShahrActive={isIranShahrActive}
                      prefersReducedMotion={prefersReducedMotion}
                      muted={muted}
                      onBlessSoul={onBlessSoul}
                      soulEssence={soulEssence}
                      purifiedSoulIds={purifiedSoulIds}
                      canHoldRitual={canHoldRitual}
                      onHoldMemorialRitual={onHoldMemorialRitual}
                      onCeremonyExecuted={onCeremonyExecuted}
                      onClose={onClose ?? (() => {})}
                    />
                  </div>
                );
              }
              if (showReincarnation) {
                return (
                  <div className="fixed inset-0 z-50">
                    <ReincarnationWorld3D
                      purifiedSouls={purifiedSouls}
                      rebornCount={rebornCount}
                      soulEssence={soulEssence}
                      onReincarnateSoul={onReincarnateSoul ?? (() => {})}
                      onClose={onClose ?? (() => {})}
                    />
                  </div>
                );
              }
              if (showHunterGuild && progress) {
                return (
                  <div className="fixed inset-0 z-50">
                    <HunterGuild3D
                      cityName={cityName}
                      cityLevel={cityLevel}
                      currentGameDay={currentGameDay}
                      playerPower={playerPower ?? 0}
                      gold={gold}
                      progress={progress}
                      onAcceptAndRunContract={onAcceptAndRunContract ?? (() => {})}
                      onStartEndlessDispatch={onStartEndlessDispatch}
                      onClaimEndlessDispatch={onClaimEndlessDispatch}
                      onTrainSkill={onTrainSkill ?? (() => {})}
                      onClose={onClose ?? (() => {})}
                    />
                  </div>
                );
              }
              if (showCityHotel) {
                return (
                  <div className="fixed inset-0 z-50">
                    <CityHotel3D
                      cityName={cityName}
                      cityLevel={cityLevel}
                      currentGameDay={currentGameDay}
                      gold={gold}
                      hotelState={safeHotelState}
                      feedback={hotelFeedback}
                      battleEnergy={battleEnergy}
                      maxBattleEnergy={maxBattleEnergy}
                      planetEnergy={planetEnergy}
                      planetEnergyCap={planetEnergyCap}
                      moralePct={moralePct}
                      onRest={onRest ?? (() => {})}
                      onInteractTraveler={onInteractTraveler ?? (() => {})}
                      onUnlockRumor={onUnlockRumor ?? (() => {})}
                      onClose={onClose ?? (() => {})}
                    />
                  </div>
                );
              }
              if (showCouncilHall && policyState) {
                return (
                  <div className="fixed inset-0 z-50">
                    <CouncilHall3D
                      cityName={cityName}
                      policyState={policyState}
                      moralePct={moralePct}
                      onEnactPolicy={onEnactPolicy ?? (() => {})}
                      onClose={onClose ?? (() => {})}
                    />
                  </div>
                );
              }
              return null;
            })()}
          </Suspense>
        )}
      </OfflinePanelErrorBoundary>
    </div>
  );
};

export default World3DModalHost;

