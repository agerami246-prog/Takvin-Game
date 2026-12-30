import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Lightbulb,
  Repeat2,
  Target,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  getQuickHelpCard,
  getQuickHelpCatalog,
  type AdvisorTopicId,
  type DeadlockAlert,
  type JustInTimeGuideTip,
  type SmartCompassMission,
} from '../utils/cosmicAdvisorGuideEngine';
import {
  playTactileSfxSafe,
  resolveAmbientAudioProfile,
  type AmbientSceneMood,
  type TactileSfxKind,
} from '../utils/dynamicAudioFeelEngine';

export interface CosmicAdvisorHudOverlayProps {
  compassMission: SmartCompassMission;
  deadlockAlert: DeadlockAlert | null;
  activeJitTip: JustInTimeGuideTip | null;
  isHelpOpen: boolean;
  initialHelpTopic?: AdvisorTopicId;
  guideMuted?: boolean;
  showNextStepPill?: boolean;
  bottomOffsetPx?: number;
  ambientScene?: AmbientSceneMood;
  isNight?: boolean;
  inCombat?: boolean;
  happiness?: number;
  onNavigateToTopic: (topic: AdvisorTopicId) => void;
  onDismissJit: () => void;
  onToggleHelp: (topic?: AdvisorTopicId) => void;
  onToggleMuteGuide: () => void;
}

const DEFAULT_JIT_DURATION_SEC = 15;
const AUDIO_MUTE_STORAGE_KEY = 'takvin_dynamic_audio_muted';

function readPersistedAudioMuted(): boolean {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
      return false;
    }
    return window.localStorage.getItem(AUDIO_MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writePersistedAudioMuted(muted: boolean): void {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
      return;
    }
    window.localStorage.setItem(AUDIO_MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage failures in SSR / test / restricted browsing contexts
  }
}

function mapTopicToAmbientScene(topic: AdvisorTopicId): AmbientSceneMood {
  switch (topic) {
    case 'dungeon':
      return 'dungeon_tension';
    case 'hell':
      return 'hell_inferno';
    case 'reincarnation':
    case 'cemetery':
      return 'reincarnation_ethereal';
    case 'hunter_guild':
      return 'combat_clash';
    case 'city_build':
    case 'market_shop':
    case 'hotel':
    case 'council_hall':
      return 'city_bustle';
    case 'laws_hall':
    case 'diplomacy':
    default:
      return 'planet_peace';
  }
}

function resolveTopicSfxKind(topic: AdvisorTopicId): TactileSfxKind {
  switch (topic) {
    case 'city_build':
      return 'build_place';
    case 'council_hall':
    case 'hotel':
      return 'upgrade_chime';
    case 'laws_hall':
      return 'dao_unlock';
    case 'market_shop':
      return 'coin_gain';
    case 'hunter_guild':
    case 'dungeon':
    case 'hell':
      return 'combat_hit';
    default:
      return 'ui_tap';
  }
}

function toPersianDigits(num: number): string {
  const safe = Number.isFinite(num) ? Math.max(0, Math.round(num)) : 0;
  return safe.toLocaleString('fa-IR');
}

const CosmicEmblem: React.FC<{ accentHex?: string }> = ({ accentHex = '#F59E0B' }) => (
  <span
    aria-hidden="true"
    className="relative inline-flex items-center justify-center w-8 h-8 shrink-0 rounded-full bg-slate-900/95 border border-amber-400/45 shadow-[0_0_16px_rgba(245,158,11,0.22)]"
  >
    <svg
      viewBox="0 0 32 32"
      className="w-5 h-5 motion-safe:animate-[spin_18s_linear_infinite]"
      fill="none"
    >
      <circle
        cx="16"
        cy="16"
        r="11"
        stroke={accentHex}
        strokeOpacity="0.45"
        strokeWidth="1.25"
        strokeDasharray="3 3"
      />
      <path
        d="M16 4.5L18.6 13.4L27.5 16L18.6 18.6L16 27.5L13.4 18.6L4.5 16L13.4 13.4L16 4.5Z"
        fill={accentHex}
        fillOpacity="0.92"
      />
      <circle cx="16" cy="16" r="2.2" fill="#0F172A" />
    </svg>
  </span>
);

export const CosmicAdvisorHudOverlay: React.FC<CosmicAdvisorHudOverlayProps> = ({
  compassMission,
  deadlockAlert,
  activeJitTip,
  isHelpOpen,
  initialHelpTopic,
  guideMuted = false,
  showNextStepPill = true,
  bottomOffsetPx,
  ambientScene,
  isNight = false,
  inCombat = false,
  happiness,
  onNavigateToTopic,
  onDismissJit,
  onToggleHelp,
  onToggleMuteGuide,
}) => {
  const [isBarCollapsed, setIsBarCollapsed] = useState(true);
  const [isAudioMuted, setIsAudioMuted] = useState<boolean>(() => readPersistedAudioMuted());
  const [showAmbientLabel, setShowAmbientLabel] = useState(false);
  const [selectedTopic, setSelectedTopic] = useState<AdvisorTopicId>(
    initialHelpTopic ?? compassMission.targetTopic,
  );
  const [jitElapsedMs, setJitElapsedMs] = useState(0);

  const dismissJitRef = useRef(onDismissJit);
  dismissJitRef.current = onDismissJit;
  const ambientLabelTimerRef = useRef<number | null>(null);
  const lastAlertIdRef = useRef<string | null>(null);

  const catalog = useMemo(() => getQuickHelpCatalog(), []);
  const activeHelpCard = useMemo(
    () => getQuickHelpCard(selectedTopic),
    [selectedTopic],
  );
  const compassCard = useMemo(
    () => getQuickHelpCard(compassMission.targetTopic),
    [compassMission.targetTopic],
  );

  const resolvedAmbientScene = useMemo<AmbientSceneMood>(
    () => ambientScene ?? mapTopicToAmbientScene(compassMission.targetTopic),
    [ambientScene, compassMission.targetTopic],
  );

  const ambientProfile = useMemo(
    () =>
      resolveAmbientAudioProfile({
        scene: resolvedAmbientScene,
        isNight,
        inCombat,
        happiness,
      }),
    [resolvedAmbientScene, isNight, inCombat, happiness],
  );

  const triggerTactileSfx = useCallback(
    (kind: TactileSfxKind) => {
      try {
        playTactileSfxSafe(kind, { muted: isAudioMuted });
      } catch {
        // Safe no-op in SSR / restricted test environments
      }
    },
    [isAudioMuted],
  );

  const handleToggleAudioMute = useCallback(() => {
    const nextMuted = !isAudioMuted;
    setIsAudioMuted(nextMuted);
    writePersistedAudioMuted(nextMuted);
    setShowAmbientLabel(true);

    if (typeof window !== 'undefined') {
      if (ambientLabelTimerRef.current !== null) {
        window.clearTimeout(ambientLabelTimerRef.current);
      }
      ambientLabelTimerRef.current = window.setTimeout(() => {
        setShowAmbientLabel(false);
        ambientLabelTimerRef.current = null;
      }, 3500);
    }

    if (!nextMuted) {
      try {
        playTactileSfxSafe('ui_tap', { muted: false });
      } catch {
        // Safe no-op in SSR / restricted test environments
      }
    }
  }, [isAudioMuted]);

  const handleNavigateWithSfx = useCallback(
    (topic: AdvisorTopicId, overrideKind?: TactileSfxKind) => {
      triggerTactileSfx(overrideKind ?? resolveTopicSfxKind(topic));
      onNavigateToTopic(topic);
    },
    [onNavigateToTopic, triggerTactileSfx],
  );

  useEffect(() => {
    const alertId = deadlockAlert?.id ?? null;
    if (alertId && alertId !== lastAlertIdRef.current) {
      triggerTactileSfx('alert_warn');
    }
    lastAlertIdRef.current = alertId;
  }, [deadlockAlert?.id, triggerTactileSfx]);

  useEffect(() => {
    return () => {
      if (ambientLabelTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(ambientLabelTimerRef.current);
        ambientLabelTimerRef.current = null;
      }
    };
  }, []);

  // Sync selected drawer topic whenever the encyclopedia opens or initialHelpTopic changes
  useEffect(() => {
    if (isHelpOpen) {
      setSelectedTopic(initialHelpTopic ?? compassMission.targetTopic);
    }
  }, [isHelpOpen, initialHelpTopic, compassMission.targetTopic]);

  // Close encyclopedia drawer on Escape key
  useEffect(() => {
    if (!isHelpOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onToggleHelp();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isHelpOpen, onToggleHelp]);

  const showJitToast = activeJitTip !== null && !guideMuted;
  const jitDurationMs = useMemo(() => {
    const rawSec = activeJitTip?.durationSec ?? DEFAULT_JIT_DURATION_SEC;
    const validSec = Number.isFinite(rawSec) && rawSec > 0 ? rawSec : DEFAULT_JIT_DURATION_SEC;
    return Math.round(validSec * 1000);
  }, [activeJitTip]);

  // Auto-dismiss JIT tip after its 15-second timer with smooth progress updates
  useEffect(() => {
    if (!showJitToast || !activeJitTip) {
      setJitElapsedMs(0);
      return;
    }

    const startedAt = Date.now();
    setJitElapsedMs(0);

    const tickId = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      setJitElapsedMs(Math.min(elapsed, jitDurationMs));
    }, 100);

    const timeoutId = window.setTimeout(() => {
      dismissJitRef.current();
    }, jitDurationMs);

    return () => {
      window.clearInterval(tickId);
      window.clearTimeout(timeoutId);
    };
  }, [showJitToast, activeJitTip?.topicId, jitDurationMs]);

  const jitRemainingRatio = Math.max(
    0,
    Math.min(1, 1 - jitElapsedMs / Math.max(1, jitDurationMs)),
  );
  const jitRemainingSec = Math.ceil(
    Math.max(0, jitDurationMs - jitElapsedMs) / 1000,
  );

  const isCriticalDeadlock = deadlockAlert?.severity === 'critical';
  const shouldShowAmbientTitle = !isBarCollapsed || showAmbientLabel;

  const audioTogglePill = (
    <button
      type="button"
      dir="rtl"
      onClick={handleToggleAudioMute}
      aria-pressed={!isAudioMuted}
      aria-label={
        isAudioMuted
          ? `فعال‌سازی صدای محیطی (${ambientProfile.titleFa})`
          : `قطع صدای محیطی (${ambientProfile.titleFa})`
      }
      title={isAudioMuted ? `بی‌صدا • ${ambientProfile.titleFa}` : ambientProfile.titleFa}
      className={`pointer-events-auto inline-flex items-center gap-1.5 min-h-[34px] max-w-[min(64vw,240px)] sm:max-w-[260px] rounded-full border px-2.5 py-1 text-[11px] font-bold shadow-[0_6px_18px_rgba(2,6,23,0.65)] backdrop-blur-md active:scale-95 transition cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
        isAudioMuted
          ? 'border-slate-700/80 bg-slate-950/90 text-slate-400 hover:text-slate-200 hover:border-slate-500'
          : 'border-amber-400/45 bg-slate-950/92 text-amber-200 hover:bg-slate-900/95'
      }`}
    >
      <span aria-hidden="true" className="text-xs leading-none shrink-0">
        {isAudioMuted ? '🔇' : '🔊'}
      </span>
      {shouldShowAmbientTitle && (
        <span className="truncate text-[10px] sm:text-[11px] leading-none">
          {isAudioMuted ? `بی‌صدا · ${ambientProfile.titleFa}` : ambientProfile.titleFa}
        </span>
      )}
    </button>
  );

  return (
    <>
      {/* Just-in-Time 15-Second Floating Toast Card (Phase 27) */}
      {showJitToast && activeJitTip && (
        <div
          dir="rtl"
          role="status"
          aria-live="polite"
          className="fixed inset-x-0 top-[calc(var(--safe-top,0px)+0.75rem)] z-50 flex justify-center px-3 pointer-events-none"
        >
          <div className="pointer-events-auto w-full max-w-[min(94vw,430px)] rounded-2xl border border-sky-400/35 bg-slate-950/92 text-slate-100 shadow-[0_14px_36px_rgba(2,6,23,0.72)] backdrop-blur-md overflow-hidden">
            <div className="px-3.5 pt-3 pb-2.5 flex items-start gap-2.5">
              <div className="min-w-0 flex-1 text-right">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-sky-200 truncate">
                    {activeJitTip.titleFa}
                  </span>
                  <span className="text-[11px] font-medium text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                    {toPersianDigits(jitRemainingSec)} ثانیه
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-200 line-clamp-2">
                  {activeJitTip.oneLinerFa}
                </p>
                <p className="mt-1 text-[11px] text-sky-300/90 truncate">
                  {activeJitTip.actionHintFa}
                </p>
              </div>
            </div>

            <div className="px-3.5 pb-2.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerTactileSfx('ui_tap');
                  onToggleHelp(activeJitTip.topicId);
                }}
                className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg text-[11px] font-medium text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>کارت ۳ ثانیه‌ای</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerTactileSfx('ui_tap');
                  onDismissJit();
                }}
                className="inline-flex items-center justify-center min-h-[36px] px-3.5 rounded-xl bg-sky-400 hover:bg-sky-300 active:scale-[0.98] text-slate-950 text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
              >
                متوجه شدم
              </button>
            </div>

            {/* Subtle 15-second compositor-animated countdown bar */}
            <div className="h-1 w-full bg-slate-800/90 overflow-hidden">
              <div
                className="h-full w-full origin-right bg-gradient-to-l from-sky-400 to-amber-300 transition-transform duration-100 ease-linear"
                style={{ transform: `scaleX(${jitRemainingRatio})` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Bottom Non-Blocking HUD Stack: Deadlock Recovery Chip + Compact Smart Compass Pill (strictly above Bottom Dock, Guidance Bar & Village Strip) */}
      {showNextStepPill && (
      <div
        dir="rtl"
        style={
          typeof bottomOffsetPx === 'number' && Number.isFinite(bottomOffsetPx) && bottomOffsetPx >= 0
            ? { bottom: `${Math.ceil(bottomOffsetPx)}px` }
            : undefined
        }
        className={`fixed inset-x-0 ${
          typeof bottomOffsetPx === 'number' && Number.isFinite(bottomOffsetPx) && bottomOffsetPx >= 0
            ? ''
            : 'bottom-[168px] md:bottom-[calc(var(--safe-bottom,0px)+11rem)]'
        } z-30 flex flex-col items-end md:items-center gap-1.5 px-2.5 md:px-4 pointer-events-none`}
      >
        {/* Smart Deadlock Recovery Chip (Phase 30) */}
        {deadlockAlert !== null && (
          <div
            role="alert"
            aria-live="assertive"
            className={`pointer-events-auto w-full max-w-[min(96vw,520px)] rounded-2xl border px-2.5 py-1.5 md:px-3 md:py-2 shadow-[0_10px_28px_rgba(2,6,23,0.65)] backdrop-blur-md flex items-center gap-2 ${
              isCriticalDeadlock
                ? 'border-rose-500/60 bg-rose-950/92 text-rose-50'
                : 'border-amber-400/55 bg-amber-950/90 text-amber-50'
            }`}
          >
            <div
              className={`shrink-0 flex items-center justify-center w-7 h-7 md:w-8 md:h-8 rounded-xl border ${
                isCriticalDeadlock
                  ? 'bg-rose-500/20 border-rose-400/40 text-rose-300'
                  : 'bg-amber-400/20 border-amber-300/40 text-amber-300'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 md:w-4 md:h-4" aria-hidden="true" />
            </div>

            <div className="min-w-0 flex-1 text-right">
              <div className="text-[10px] font-bold opacity-85 leading-none">
                {isCriticalDeadlock ? 'هشدار بحرانی بن‌بست' : 'توصیه پیشگیری از توقف'}
              </div>
              <p
                title={deadlockAlert.messageFa}
                className="mt-0.5 text-[11px] md:text-xs font-medium leading-snug truncate"
              >
                {deadlockAlert.messageFa}
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleNavigateWithSfx(deadlockAlert.targetTopic, 'alert_warn')}
              className={`shrink-0 inline-flex items-center justify-center min-h-[32px] md:min-h-[38px] px-2.5 py-1 md:px-3 md:py-1.5 rounded-xl text-[11px] font-bold transition active:scale-[0.98] whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${
                isCriticalDeadlock
                  ? 'bg-rose-500 hover:bg-rose-400 text-white focus-visible:ring-rose-300 shadow-[0_0_16px_rgba(244,63,94,0.35)]'
                  : 'bg-amber-400 hover:bg-amber-300 text-slate-950 focus-visible:ring-amber-200 shadow-[0_0_14px_rgba(245,158,11,0.3)]'
              }`}
            >
              {deadlockAlert.recoveryCtaFa}
            </button>
          </div>
        )}

        {/* Compact Collapsible Smart Compass & Advisor Bar + RTL Audio Toggle Pill */}
        {isBarCollapsed ? (
          <div className="flex flex-wrap items-center justify-end md:justify-center gap-1.5 max-w-full">
            {audioTogglePill}
            <button
              type="button"
              onClick={() => {
                triggerTactileSfx('ui_tap');
                setIsBarCollapsed(false);
              }}
              aria-expanded={false}
              aria-label="باز کردن نوار راهنمای هوشمند"
              className="pointer-events-auto max-w-fit inline-flex items-center gap-1.5 min-h-[34px] rounded-full border border-amber-400/45 bg-slate-950/92 text-[11px] px-2.5 py-1 font-bold text-amber-200 shadow-[0_6px_18px_rgba(2,6,23,0.65)] backdrop-blur-md hover:bg-slate-900/95 active:scale-95 transition cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: compassCard.accentHex }}
              />
              <span>قدم بعدی</span>
              <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-end md:justify-center max-w-full">
              {audioTogglePill}
            </div>
            <div className="pointer-events-auto w-full max-w-[min(96vw,540px)] rounded-full border border-amber-400/35 bg-slate-950/92 px-2 py-1.5 md:px-2.5 md:py-2 text-slate-100 shadow-[0_12px_32px_rgba(2,6,23,0.7)] backdrop-blur-md flex items-center gap-2">
              {/* Animated Cosmic Emblem + Collapse Trigger */}
              <button
                type="button"
                onClick={() => {
                  triggerTactileSfx('ui_tap');
                  setIsBarCollapsed(true);
                }}
                aria-expanded={true}
                aria-label="جمع کردن نوار راهنمای هوشمند"
                title="جمع کردن نوار راهنما"
                className="shrink-0 inline-flex items-center gap-1 rounded-full p-0.5 hover:bg-slate-800/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                <CosmicEmblem accentHex={compassCard.accentHex} />
                <ChevronDown
                  className="w-3.5 h-3.5 text-slate-400 hidden sm:block"
                  aria-hidden="true"
                />
              </button>

              {/* 1-Line Mission Text */}
              <div className="min-w-0 flex-1 text-right">
                <p
                  title={compassMission.oneLinerFa}
                  className="text-[11px] md:text-xs font-medium text-slate-100 truncate leading-snug"
                >
                  {compassMission.oneLinerFa}
                </p>
              </div>

              {/* Glowing Smart Compass CTA */}
              <button
                type="button"
                onClick={() => handleNavigateWithSfx(compassMission.targetTopic)}
                className="shrink-0 inline-flex items-center justify-center gap-1 min-h-[38px] px-3 md:px-3.5 py-1.5 rounded-full bg-gradient-to-l from-amber-400 via-amber-300 to-yellow-300 hover:brightness-105 active:scale-[0.98] text-slate-950 text-[11px] md:text-xs font-extrabold shadow-[0_0_20px_rgba(251,191,36,0.38)] transition whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
              >
                <span aria-hidden="true">🧭</span>
                <span className="max-w-[132px] sm:max-w-none truncate">
                  {compassMission.ctaLabelFa}
                </span>
              </button>

              {/* Tiny Quick-Help '?' Button */}
              <button
                type="button"
                onClick={() => {
                  triggerTactileSfx('ui_tap');
                  onToggleHelp(compassMission.targetTopic);
                }}
                aria-label="راهنمای سریع بخش‌ها"
                aria-expanded={isHelpOpen}
                className="shrink-0 inline-flex items-center justify-center w-9 h-9 rounded-full border border-slate-700/80 bg-slate-900/90 hover:bg-slate-800 hover:border-amber-400/50 active:scale-95 text-amber-200 text-sm font-black transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                ؟
              </button>
            </div>
          </>
        )}
      </div>
      )}

      {/* 3-Second Visual Encyclopedia Drawer '?' (Phase 29) */}
      {isHelpOpen && (
        <div
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label="راهنمای سریع سیستم‌های بازی"
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center"
        >
          {/* Backdrop */}
          <button
            type="button"
            aria-label="بستن راهنما"
            onClick={() => {
              triggerTactileSfx('ui_tap');
              onToggleHelp();
            }}
            className="absolute inset-0 bg-slate-950/70 backdrop-blur-xs cursor-default"
          />

          {/* Lightweight RTL Sheet */}
          <div className="relative z-10 w-full max-w-lg rounded-t-3xl md:rounded-3xl border border-slate-700/75 bg-slate-950/96 text-slate-100 shadow-[0_24px_60px_rgba(2,6,23,0.85)] overflow-hidden max-h-[86dvh] flex flex-col">
            {/* Mobile Grab Handle */}
            <div className="flex justify-center pt-2.5 pb-1 md:hidden" aria-hidden="true">
              <span className="w-10 h-1.5 rounded-full bg-slate-700/80" />
            </div>

            {/* Header */}
            <div className="px-4 pt-2.5 pb-3 border-b border-slate-800/90 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm md:text-base font-extrabold text-slate-50 truncate">
                  راهنمای ۳ ثانیه‌ای سیستم‌ها
                </h2>
                <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                  کاربرد، ورودی/خروجی و نکته طلایی هر بخش در یک نگاه
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {/* Mute Guide Toggle */}
                <button
                  type="button"
                  onClick={() => {
                    triggerTactileSfx('ui_tap');
                    onToggleMuteGuide();
                  }}
                  aria-pressed={guideMuted}
                  className={`inline-flex items-center gap-1.5 min-h-[38px] px-2.5 rounded-xl border text-[11px] font-bold transition whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                    guideMuted
                      ? 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                      : 'border-amber-400/40 bg-amber-400/12 text-amber-200 hover:bg-amber-400/20'
                  }`}
                >
                  {guideMuted ? (
                    <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{guideMuted ? 'نکات خاموش' : 'نکات روشن'}</span>
                </button>

                {/* Close Drawer */}
                <button
                  type="button"
                  onClick={() => {
                    triggerTactileSfx('ui_tap');
                    onToggleHelp();
                  }}
                  aria-label="بستن راهنمای سریع"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-800 bg-slate-900/90 hover:bg-slate-800 text-slate-300 hover:text-white transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Horizontal Topic Chips */}
            <div
              role="tablist"
              aria-label="انتخاب بخش بازی"
              className="px-4 py-2.5 border-b border-slate-800/80 flex items-center gap-1.5 overflow-x-auto no-scrollbar"
            >
              {catalog.map((item) => {
                const isSelected = item.topicId === activeHelpCard.topicId;
                return (
                  <button
                    key={item.topicId}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => {
                      triggerTactileSfx('ui_tap');
                      setSelectedTopic(item.topicId);
                    }}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                      isSelected
                        ? 'bg-slate-100 text-slate-950 shadow-sm'
                        : 'bg-slate-900/90 text-slate-300 border border-slate-800 hover:border-slate-600 hover:text-white'
                    }`}
                  >
                    {item.titleFa}
                  </button>
                );
              })}
            </div>

            {/* 3-Block Visual Card */}
            <div className="p-4 overflow-y-auto flex-1">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
                <h3
                  className="text-base font-extrabold truncate"
                  style={{ color: activeHelpCard.accentHex }}
                >
                  {activeHelpCard.titleFa}
                </h3>
                {activeHelpCard.topicId === compassMission.targetTopic && (
                  <span className="text-[11px] font-bold text-amber-300 whitespace-nowrap shrink-0">
                    پیشنهاد فعلی قطب‌نما
                  </span>
                )}
              </div>

              <div className="mt-3 divide-y divide-slate-800/85">
                {/* Block 1: کاربرد */}
                <div className="py-3 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0 text-sky-300">
                    <Target className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1 text-right">
                    <div className="text-[11px] font-bold text-slate-400">کاربرد</div>
                    <p className="mt-1 text-xs md:text-sm leading-relaxed text-slate-100">
                      {activeHelpCard.purposeFa}
                    </p>
                  </div>
                </div>

                {/* Block 2: ورودی / خروجی */}
                <div className="py-3 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0 text-emerald-300">
                    <Repeat2 className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1 text-right">
                    <div className="text-[11px] font-bold text-slate-400">
                      ورودی / خروجی
                    </div>
                    <p className="mt-1 text-xs md:text-sm leading-relaxed text-slate-100">
                      {activeHelpCard.inputOutputFa}
                    </p>
                  </div>
                </div>

                {/* Block 3: نکته طلایی */}
                <div className="py-3 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-amber-400/12 border border-amber-400/35 flex items-center justify-center shrink-0 text-amber-300">
                    <Lightbulb className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1 text-right">
                    <div className="text-[11px] font-bold text-amber-300">نکته طلایی</div>
                    <p className="mt-1 text-xs md:text-sm leading-relaxed text-amber-50/95">
                      {activeHelpCard.goldenTipFa}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Primary Shortcut */}
            <div className="px-4 py-3 pb-[calc(var(--safe-bottom,0px)+0.75rem)] border-t border-slate-800/90 bg-slate-950 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleNavigateWithSfx(activeHelpCard.topicId)}
                className="flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 text-xs md:text-sm font-extrabold shadow-[0_8px_24px_rgba(245,158,11,0.28)] transition whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
              >
                <span>رفتن به این بخش</span>
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default CosmicAdvisorHudOverlay;
