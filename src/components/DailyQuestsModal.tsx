import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  Coins,
  Gem,
  Gift,
  History,
  Loader2,
  Sparkles,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import { auth } from '../../firebase';
import {
  evaluateActiveDailyQuests,
  getTodayUtcDateKey,
  mergeDailyQuestCounters,
  readPersistedDailyQuestsProgress,
  VALID_ACTIVE_DAILY_QUEST_KEYS,
  type ActiveDailyQuestKey,
  type EvaluatedActiveDailyQuest,
} from '../data/dailyQuests';
import {
  claimDailyQuestReward,
  getDailyQuestSummary,
} from '../utils/dailyQuestEngine';
import {
  loadDailyQuestsProgressFromSave,
  saveDailyQuestsProgressToSave,
} from '../services/gameService';
import { playLevelUpSfx } from '../services/soundEffects';
import type {
  DailyQuestCounters,
  GameSave,
  OwnedPlanetState,
  PersistedDailyQuestsProgress,
} from '../types/game';

export interface DailyQuestsSyncPatch {
  dailyQuestsProgress: PersistedDailyQuestsProgress;
  gold?: number;
  diamonds?: number;
  saveRevision?: number;
  updatedAt?: string;
}

interface DailyQuestsModalProps {
  isOpen: boolean;
  onClose: () => void;
  gameSave: GameSave;
  activePlanet?: OwnedPlanetState;
  onRewardsClaimed: (
    nextGold: number,
    nextDiamonds: number,
    questTitle: string,
    syncPatch?: DailyQuestsSyncPatch,
  ) => void;
  onDailyQuestsSynced?: (patch: DailyQuestsSyncPatch) => void;
  onOpenHistory?: () => void;
  historyCount?: number;
}

function filterValidClaimedIds(ids: readonly string[] | undefined): ActiveDailyQuestKey[] {
  if (!Array.isArray(ids)) return [];
  return Array.from(
    new Set(
      ids.filter((id): id is ActiveDailyQuestKey =>
        VALID_ACTIVE_DAILY_QUEST_KEYS.has(id as ActiveDailyQuestKey),
      ),
    ),
  );
}

function formatPersianTodayLabel(): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date());
  } catch {
    return getTodayUtcDateKey();
  }
}

function getLocalStorageKey(saveId: string, dateKey: string): string {
  return `takvin_daily_quests_v2_${saveId}_${dateKey}`;
}

function readLocalDailyRecord(
  saveId: string,
  dateKey: string,
  fallbackBaselineClearedDungeons = 0,
): PersistedDailyQuestsProgress | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(getLocalStorageKey(saveId, dateKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    const normalized = readPersistedDailyQuestsProgress(
      parsed,
      dateKey,
      fallbackBaselineClearedDungeons,
    );
    if (!normalized) return null;
    return {
      ...normalized,
      claimedIds: filterValidClaimedIds(normalized.claimedIds),
    };
  } catch {
    return null;
  }
}

function writeLocalDailyRecord(
  saveId: string,
  record: PersistedDailyQuestsProgress,
): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      getLocalStorageKey(saveId, record.dateKey),
      JSON.stringify(record),
    );
  } catch {
    // Ignore storage quota errors
  }
}

function formatDailyQuestError(error: unknown, fallback: string): string {
  if (error instanceof Error) {
    const raw = error.message.trim();
    if (raw.startsWith('{')) {
      try {
        const parsed = JSON.parse(raw) as { error?: unknown };
        if (typeof parsed.error === 'string' && parsed.error.trim().length > 0) {
          const lower = parsed.error.toLowerCase();
          if (lower.includes('permission') || lower.includes('insufficient')) {
            return 'دسترسی نوشتن در پایگاه داده تأیید نشد. تغییرات روی دستگاه شما حفظ شده است.';
          }
          return `${fallback} (${parsed.error.trim()})`;
        }
      } catch {
        // Fallback below
      }
    } else if (raw.length > 0) {
      return raw;
    }
  }
  return fallback;
}

export const DailyQuestsModal: React.FC<DailyQuestsModalProps> = ({
  isOpen,
  onClose,
  gameSave,
  activePlanet,
  onRewardsClaimed,
  onDailyQuestsSynced,
  onOpenHistory,
  historyCount = 0,
}) => {
  const onDailyQuestsSyncedRef = useRef(onDailyQuestsSynced);
  onDailyQuestsSyncedRef.current = onDailyQuestsSynced;
  const latestGameSaveRef = useRef(gameSave);
  latestGameSaveRef.current = gameSave;
  const todayKey = useMemo(() => getTodayUtcDateKey(), [isOpen]);
  const saveId = useMemo(() => {
    const uid = auth.currentUser?.uid;
    return uid ? `save_${uid}` : gameSave.id;
  }, [gameSave.id]);

  const [claimedIds, setClaimedIds] = useState<ActiveDailyQuestKey[]>(() => {
    const fromSave = readPersistedDailyQuestsProgress(
      gameSave.dailyQuestsProgress,
      todayKey,
      gameSave.clearedDungeons?.length ?? 0,
    );
    return filterValidClaimedIds(fromSave?.claimedIds);
  });
  const [baselineClearedDungeons, setBaselineClearedDungeons] = useState<number>(() => {
    const clearedCount = gameSave.clearedDungeons?.length ?? 0;
    const fromSave = readPersistedDailyQuestsProgress(
      gameSave.dailyQuestsProgress,
      todayKey,
      clearedCount,
    );
    return fromSave?.baselineClearedDungeons ?? clearedCount;
  });
  const [syncedCounters, setSyncedCounters] = useState<DailyQuestCounters | undefined>(() => {
    const fromSave = readPersistedDailyQuestsProgress(
      gameSave.dailyQuestsProgress,
      todayKey,
      gameSave.clearedDungeons?.length ?? 0,
    );
    return fromSave?.dailyCounters;
  });
  const [isLoadingFirestore, setIsLoadingFirestore] = useState(false);
  const [claimingQuestId, setClaimingQuestId] = useState<ActiveDailyQuestKey | null>(null);
  const claimingLockRef = useRef(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // همگام‌سازی اولیه وضعیت مأموریت‌های امروز با Firestore (کالکشن gameSaves -> سند save_${uid})
  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    setFeedbackBanner(null);

    const currentSave = latestGameSaveRef.current;
    const clearedCount = currentSave.clearedDungeons?.length ?? 0;
    const saveProgress = readPersistedDailyQuestsProgress(
      currentSave.dailyQuestsProgress,
      todayKey,
      clearedCount,
    );
    const localRecord = readLocalDailyRecord(saveId, todayKey, clearedCount);

    const initialClaimed = filterValidClaimedIds([
      ...(saveProgress?.claimedIds ?? []),
      ...(localRecord?.claimedIds ?? []),
    ]);
    const initialBaseline =
      saveProgress?.baselineClearedDungeons ??
      localRecord?.baselineClearedDungeons ??
      clearedCount;
    const initialCounters = mergeDailyQuestCounters(
      saveProgress?.dailyCounters,
      localRecord?.dailyCounters,
    );

    setClaimedIds(initialClaimed);
    setBaselineClearedDungeons(initialBaseline);
    setSyncedCounters(initialCounters);

    const syncFromFirestore = async () => {
      if (!auth.currentUser) return;

      setIsLoadingFirestore(true);

      try {
        const remote = await loadDailyQuestsProgressFromSave(saveId);
        if (cancelled) return;

        const latestSave = latestGameSaveRef.current;
        const latestClearedCount = latestSave.clearedDungeons?.length ?? 0;
        const latestSaveProgress = readPersistedDailyQuestsProgress(
          latestSave.dailyQuestsProgress,
          todayKey,
          latestClearedCount,
        );

        if (remote && remote.dateKey === todayKey) {
          const remoteClaimed = filterValidClaimedIds(remote.claimedIds);
          const mergedClaimed = filterValidClaimedIds([
            ...remoteClaimed,
            ...(latestSaveProgress?.claimedIds ?? []),
            ...(localRecord?.claimedIds ?? []),
          ]);
          const resolvedBaseline =
            typeof remote.baselineClearedDungeons === 'number' &&
            Number.isFinite(remote.baselineClearedDungeons)
              ? Math.max(0, Math.floor(remote.baselineClearedDungeons))
              : (latestSaveProgress?.baselineClearedDungeons ??
                localRecord?.baselineClearedDungeons ??
                latestClearedCount);
          const mergedCounters = mergeDailyQuestCounters(
            remote.dailyCounters,
            latestSaveProgress?.dailyCounters,
            localRecord?.dailyCounters,
          );

          setClaimedIds(mergedClaimed);
          setBaselineClearedDungeons(resolvedBaseline);
          setSyncedCounters(mergedCounters);

          const mergedRecord: PersistedDailyQuestsProgress = {
            dateKey: todayKey,
            claimedIds: mergedClaimed,
            baselineClearedDungeons: resolvedBaseline,
            ...(mergedCounters ? { dailyCounters: mergedCounters } : {}),
            updatedAt: new Date().toISOString(),
          };
          writeLocalDailyRecord(saveId, mergedRecord);

          const countersNeedPush = Boolean(
            mergedCounters &&
              (!remote.dailyCounters ||
                mergedCounters.builds > remote.dailyCounters.builds ||
                mergedCounters.battles > remote.dailyCounters.battles ||
                mergedCounters.cardSwipes > remote.dailyCounters.cardSwipes),
          );

          // اگر موردی در کش محلی/حافظه دریافت شده یا شمارنده‌ها جلوتر بودند، همگام‌سازی کن
          if (mergedClaimed.length > remoteClaimed.length || countersNeedPush) {
            const syncResult = await saveDailyQuestsProgressToSave({
              saveId,
              progress: mergedRecord,
            });
            if (!cancelled) {
              const finalProgress = syncResult.progress ?? mergedRecord;
              writeLocalDailyRecord(saveId, finalProgress);
              setSyncedCounters(finalProgress.dailyCounters);
              onDailyQuestsSyncedRef.current?.({
                dailyQuestsProgress: finalProgress,
                saveRevision: syncResult.saveRevision,
                updatedAt: syncResult.updatedAt ?? finalProgress.updatedAt,
              });
              if (!syncResult.syncedToCloud && syncResult.errorMessage) {
                setFeedbackBanner({
                  type: 'error',
                  message: syncResult.errorMessage,
                });
              }
            }
          } else {
            onDailyQuestsSyncedRef.current?.({
              dailyQuestsProgress: mergedRecord,
              updatedAt: mergedRecord.updatedAt,
            });
          }
        } else {
          // روز جدید یا اولین ورود امروز: ایجاد رکورد مأموریت‌های امروز در سند بازیکن با حفظ شمارنده‌های امروز
          const freshBaseline =
            latestSaveProgress?.baselineClearedDungeons ??
            localRecord?.baselineClearedDungeons ??
            latestClearedCount;
          const freshClaimed = filterValidClaimedIds([
            ...(latestSaveProgress?.claimedIds ?? []),
            ...(localRecord?.claimedIds ?? []),
          ]);
          const freshCounters = mergeDailyQuestCounters(
            latestSaveProgress?.dailyCounters,
            localRecord?.dailyCounters,
          );
          const freshRecord: PersistedDailyQuestsProgress = {
            dateKey: todayKey,
            claimedIds: freshClaimed,
            baselineClearedDungeons: freshBaseline,
            ...(freshCounters ? { dailyCounters: freshCounters } : {}),
            updatedAt: new Date().toISOString(),
          };
          setClaimedIds(freshClaimed);
          setBaselineClearedDungeons(freshBaseline);
          setSyncedCounters(freshCounters);
          writeLocalDailyRecord(saveId, freshRecord);

          const syncResult = await saveDailyQuestsProgressToSave({
            saveId,
            progress: freshRecord,
          });
          if (!cancelled) {
            const finalProgress = syncResult.progress ?? freshRecord;
            writeLocalDailyRecord(saveId, finalProgress);
            setSyncedCounters(finalProgress.dailyCounters);
            onDailyQuestsSyncedRef.current?.({
              dailyQuestsProgress: finalProgress,
              saveRevision: syncResult.saveRevision,
              updatedAt: syncResult.updatedAt ?? finalProgress.updatedAt,
            });
            if (!syncResult.syncedToCloud && syncResult.errorMessage) {
              setFeedbackBanner({
                type: 'error',
                message: syncResult.errorMessage,
              });
            }
          }
        }
      } catch (error) {
        console.warn('[DailyQuestsModal] Cloud sync failed:', {
          saveId,
          todayKey,
          error: error instanceof Error ? error.message : String(error),
        });
        if (!cancelled) {
          setFeedbackBanner({
            type: 'error',
            message: formatDailyQuestError(
              error,
              'همگام‌سازی مأموریت‌های روزانه با سرور ناموفق بود. وضعیت محلی شما حفظ شده است.',
            ),
          });
        }
      } finally {
        if (!cancelled) {
          setIsLoadingFirestore(false);
        }
      }
    };

    void syncFromFirestore();

    return () => {
      cancelled = true;
    };
  }, [isOpen, saveId, todayKey]);

  // ارزیابی قطعی ۳ مأموریت روزانه از منبع حقیقت مشترک (UTC + dailyQuestsProgress)
  const quests = useMemo<EvaluatedActiveDailyQuest[]>(
    () =>
      evaluateActiveDailyQuests(gameSave, {
        activePlanet,
        dateKey: todayKey,
        claimedIdsOverride: claimedIds,
        baselineClearedDungeonsOverride: baselineClearedDungeons,
        dailyCountersOverride: syncedCounters,
      }),
    [activePlanet, baselineClearedDungeons, claimedIds, gameSave, syncedCounters, todayKey],
  );

  const questSummary = useMemo(
    () =>
      getDailyQuestSummary(gameSave, {
        nowDate: new Date(`${todayKey}T12:00:00.000Z`),
        activePlanet,
        claimedIdsOverride: claimedIds,
        baselineClearedDungeonsOverride: baselineClearedDungeons,
        dailyCountersOverride: syncedCounters,
      }),
    [activePlanet, baselineClearedDungeons, claimedIds, gameSave, syncedCounters, todayKey],
  );
  const { claimedCount, totalCount } = questSummary;

  const handleClaimQuest = useCallback(
    async (quest: EvaluatedActiveDailyQuest) => {
      if (!quest.completed || quest.claimed || claimingQuestId || claimingLockRef.current) return;
      claimingLockRef.current = true;
      setClaimingQuestId(quest.id);
      setFeedbackBanner(null);

      try {
        const claimNow = new Date();
        const liveDateKey = getTodayUtcDateKey(claimNow);
        const currentSave = latestGameSaveRef.current;
        const clearedCount = currentSave.clearedDungeons?.length ?? 0;

        // If UTC midnight rolled over while the modal stayed open, reset local UI state cleanly
        if (liveDateKey !== todayKey) {
          setClaimedIds([]);
          setBaselineClearedDungeons(clearedCount);
          setSyncedCounters(undefined);
          setFeedbackBanner({
            type: 'error',
            message: 'روز جدید (UTC) آغاز شده و مأموریت‌های روزانه بازنشانی شده‌اند.',
          });
          return;
        }

        const localRecord = readLocalDailyRecord(saveId, liveDateKey, clearedCount);
        const claimResult = claimDailyQuestReward(currentSave, quest.id, {
          nowDate: claimNow,
          activePlanet,
          extraClaimedIds: [...claimedIds, ...(localRecord?.claimedIds ?? [])],
          baselineClearedDungeonsOverride: baselineClearedDungeons,
          dailyCountersOverride: mergeDailyQuestCounters(
            localRecord?.dailyCounters,
            syncedCounters,
          ),
        });

        if (!claimResult.claimed || !claimResult.reward) {
          const refreshedClaimed = filterValidClaimedIds([
            ...claimedIds,
            ...(localRecord?.claimedIds ?? []),
            ...(readPersistedDailyQuestsProgress(
              currentSave.dailyQuestsProgress,
              liveDateKey,
              clearedCount,
            )?.claimedIds ?? []),
          ]);
          setClaimedIds(refreshedClaimed);
          return;
        }

        const nextGold = claimResult.nextState.gold ?? Math.max(0, Math.floor(currentSave.gold ?? 0));
        const nextDiamonds =
          claimResult.nextState.diamonds ?? Math.max(0, Math.floor(currentSave.diamonds ?? 0));
        const nextRecord = claimResult.nextState.dailyQuestsProgress as PersistedDailyQuestsProgress;
        const nextClaimedIds = filterValidClaimedIds(nextRecord.claimedIds);

        // ذخیره در حافظه محلی برای تضمین پایداری حتی در زمان قطع موقت اینترنت
        writeLocalDailyRecord(saveId, nextRecord);

        let syncedToCloud = false;
        let syncRevision: number | undefined;
        let syncUpdatedAt: string = nextRecord.updatedAt;
        let finalProgress: PersistedDailyQuestsProgress = nextRecord;
        let syncErrorMessage: string | null = null;

        if (auth.currentUser) {
          try {
            const syncResult = await saveDailyQuestsProgressToSave({
              saveId,
              progress: nextRecord,
              gold: nextGold,
              diamonds: nextDiamonds,
            });
            syncedToCloud = syncResult.syncedToCloud;
            syncRevision = syncResult.saveRevision;
            syncUpdatedAt = syncResult.updatedAt ?? nextRecord.updatedAt;
            if (syncResult.progress) {
              finalProgress = syncResult.progress;
              writeLocalDailyRecord(saveId, finalProgress);
            }
            if (!syncedToCloud && syncResult.errorMessage) {
              syncErrorMessage = syncResult.errorMessage;
            }
          } catch (error) {
            syncedToCloud = false;
            console.warn('[DailyQuestsModal] Claim reward cloud sync failed:', {
              saveId,
              questId: quest.id,
              error: error instanceof Error ? error.message : String(error),
            });
            syncErrorMessage = formatDailyQuestError(
              error,
              'ثبت ابری جایزه با خطا مواجه شد، اما جایزه به‌صورت محلی به موجودی شما اضافه شد.',
            );
          }
        }

        const syncPatch: DailyQuestsSyncPatch = {
          dailyQuestsProgress: finalProgress,
          gold: nextGold,
          diamonds: nextDiamonds,
          saveRevision: syncRevision,
          updatedAt: syncUpdatedAt,
        };

        setClaimedIds(nextClaimedIds);
        setSyncedCounters(finalProgress.dailyCounters);
        onRewardsClaimed(nextGold, nextDiamonds, claimResult.questTitle ?? quest.title, syncPatch);
        playLevelUpSfx();

        const rewardGold = claimResult.reward.gold;
        const rewardDiamonds = claimResult.reward.diamonds;

        if (syncErrorMessage) {
          setFeedbackBanner({
            type: 'error',
            message: `جایزه «${quest.title}» (+${rewardGold.toLocaleString('fa-IR')} طلا و +${rewardDiamonds.toLocaleString('fa-IR')} الماس) به موجودی محلی اضافه شد، اما همگام‌سازی ابری ناموفق بود: ${syncErrorMessage}`,
          });
        } else {
          setFeedbackBanner({
            type: 'success',
            message: syncedToCloud
              ? `جایزه «${quest.title}» دریافت و در حساب ابری ذخیره شد: +${rewardGold.toLocaleString('fa-IR')} طلا و +${rewardDiamonds.toLocaleString('fa-IR')} الماس`
              : `جایزه «${quest.title}» به موجودی سیاره اضافه شد: +${rewardGold.toLocaleString('fa-IR')} طلا و +${rewardDiamonds.toLocaleString('fa-IR')} الماس`,
          });
        }
      } finally {
        claimingLockRef.current = false;
        setClaimingQuestId(null);
      }
    },
    [
      activePlanet,
      baselineClearedDungeons,
      claimedIds,
      claimingQuestId,
      onRewardsClaimed,
      saveId,
      syncedCounters,
      todayKey,
    ],
  );

  const currentGoldDisplay = Math.max(0, Math.floor(gameSave.gold ?? 0));
  const currentDiamondsDisplay = Math.max(0, Math.floor(gameSave.diamonds ?? 0));

  const renderQuestIcon = (icon: EvaluatedActiveDailyQuest['icon'], isDone: boolean) => {
    const baseClass = 'w-5 h-5';
    if (icon === 'gold') {
      return (
        <Coins
          className={`${baseClass} ${isDone ? 'text-amber-300' : 'text-amber-400/90'}`}
          aria-hidden="true"
        />
      );
    }
    if (icon === 'civilization') {
      return (
        <Building2
          className={`${baseClass} ${isDone ? 'text-emerald-300' : 'text-cyan-300'}`}
          aria-hidden="true"
        />
      );
    }
    return (
      <Swords
        className={`${baseClass} ${isDone ? 'text-rose-300' : 'text-purple-300'}`}
        aria-hidden="true"
      />
    );
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="daily-quests-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          dir="rtl"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="daily-quests-modal-title"
          onClick={onClose}
        >
          <motion.div
            key="daily-quests-panel"
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-xl max-h-[86dvh] flex flex-col overflow-hidden rounded-3xl border border-amber-400/35 bg-slate-950/80 backdrop-blur-md shadow-[0_24px_70px_rgba(0,0,0,0.75)] text-right text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
        {/* هدر پنجره */}
        <div className="shrink-0 px-4 sm:px-6 py-4 bg-gradient-to-l from-amber-500/15 via-purple-900/30 to-slate-900/70 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center shrink-0 shadow-inner">
              <Trophy className="w-5 h-5 text-amber-300" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-amber-200/85">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                  <span>{formatPersianTodayLabel()}</span>
                </span>
                <span
                  dir="ltr"
                  className="px-1.5 py-0.5 rounded-md bg-white/10 text-[10px] font-mono text-slate-300"
                >
                  {todayKey}
                </span>
              </div>
              <h2
                id="daily-quests-modal-title"
                className="text-base sm:text-lg font-extrabold text-white truncate mt-0.5"
              >
                کوئست‌های روزانه (Daily Quests)
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره کوئست‌های روزانه"
            className="relative z-50 w-10 h-10 min-h-9 min-w-9 inline-flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/15 border border-white/15 text-amber-200 transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* نوار وضعیت خلاصه و موجودی فعلی */}
        <div className="shrink-0 px-4 sm:px-6 py-2.5 bg-slate-900/55 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-300">
            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
            <span>
              پیشرفت امروز:{' '}
              <strong className="text-amber-300 tabular-nums">
                {claimedCount.toLocaleString('fa-IR')} از {totalCount.toLocaleString('fa-IR')}
              </strong>{' '}
              دریافت‌شده
              {questSummary.hasUnclaimedRewards && (
                <span className="text-emerald-300 font-bold mr-1.5">
                  ({questSummary.unclaimedCount.toLocaleString('fa-IR')} آماده دریافت!)
                </span>
              )}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 font-bold text-amber-200 tabular-nums">
              <Coins className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
              {currentGoldDisplay.toLocaleString('fa-IR')}
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1 font-bold text-cyan-200 tabular-nums">
              <Gem className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
              {currentDiamondsDisplay.toLocaleString('fa-IR')}
            </span>
          </div>
        </div>

        {/* بدنه لیست ۳ مأموریت روزانه */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-3.5">
          {feedbackBanner && (
            <div
              role={feedbackBanner.type === 'error' ? 'alert' : 'status'}
              className={`rounded-2xl border px-3.5 py-2.5 text-xs font-bold flex items-center gap-2 ${
                feedbackBanner.type === 'success'
                  ? 'border-emerald-400/45 bg-emerald-950/60 text-emerald-200'
                  : 'border-rose-400/45 bg-rose-950/60 text-rose-200'
              }`}
            >
              {feedbackBanner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" aria-hidden="true" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-300" aria-hidden="true" />
              )}
              <span className="leading-relaxed">{feedbackBanner.message}</span>
            </div>
          )}

          {isLoadingFirestore && (
            <div className="flex items-center justify-center gap-2 py-1 text-[11px] text-slate-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-300" aria-hidden="true" />
              <span>در حال همگام‌سازی وضعیت مأموریت‌ها با پایگاه داده...</span>
            </div>
          )}

          <div className="space-y-3">
            {quests.map((quest, idx) => {
              const progressPct = quest.claimed
                ? 100
                : Math.min(
                    100,
                    Math.max(0, Math.round((quest.current / Math.max(1, quest.target)) * 100)),
                  );
              const isClaimingThis = claimingQuestId === quest.id;
              const canClaim = quest.completed && !quest.claimed && !claimingQuestId;

              return (
                <div
                  key={quest.id}
                  className={`rounded-2xl border p-4 backdrop-blur-md transition-all ${
                    quest.claimed
                      ? 'border-emerald-500/45 bg-emerald-950/25'
                      : quest.completed
                        ? 'border-amber-400/70 bg-amber-950/25 shadow-[0_0_24px_rgba(251,191,36,0.12)]'
                        : 'border-white/12 bg-slate-900/65 hover:border-purple-400/35'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${
                          quest.claimed
                            ? 'bg-emerald-500/15 border-emerald-400/40'
                            : quest.completed
                              ? 'bg-amber-400/15 border-amber-400/50'
                              : 'bg-white/5 border-white/10'
                        }`}
                      >
                        {renderQuestIcon(quest.icon, quest.completed || quest.claimed)}
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white/10 text-slate-300">
                            مأموریت {(idx + 1).toLocaleString('fa-IR')}
                          </span>
                          <h3 className="text-sm sm:text-base font-extrabold text-white">
                            {quest.title}
                          </h3>
                        </div>
                        <p className="text-xs text-slate-300/90 leading-relaxed">
                          {quest.description}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 text-[11px] font-extrabold tabular-nums px-2 py-1 rounded-lg border ${
                        quest.claimed
                          ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                          : quest.completed
                            ? 'bg-amber-400/15 border-amber-400/40 text-amber-200'
                            : 'bg-slate-950/70 border-white/10 text-slate-300'
                      }`}
                    >
                      {progressPct.toLocaleString('fa-IR')}٪
                    </span>
                  </div>

                  {/* نوار پیشرفت (Progress Bar) */}
                  <div className="mt-3 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">پیشرفت مأموریت</span>
                      <span className="font-bold text-slate-200 tabular-nums">
                        {quest.progressLabel}
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label={`پیشرفت مأموریت ${quest.title}`}
                      aria-valuenow={quest.current}
                      aria-valuemin={0}
                      aria-valuemax={quest.target}
                      className="h-2.5 w-full rounded-full bg-slate-950/90 border border-white/10 overflow-hidden"
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          quest.claimed
                            ? 'bg-gradient-to-l from-emerald-400 to-teal-500'
                            : quest.completed
                              ? 'bg-gradient-to-l from-amber-300 via-amber-400 to-emerald-400'
                              : 'bg-gradient-to-l from-purple-500 via-indigo-400 to-amber-400'
                        }`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>

                  {/* بخش جایزه و دکمه دریافت */}
                  <div className="mt-3.5 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-slate-400 font-medium">جایزه:</span>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 border border-amber-400/30 px-2 py-0.5 font-extrabold text-amber-200 tabular-nums">
                        🪙 +{quest.rewardGold.toLocaleString('fa-IR')} طلا
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/15 border border-cyan-400/30 px-2 py-0.5 font-extrabold text-cyan-200 tabular-nums">
                        💎 +{quest.rewardDiamonds.toLocaleString('fa-IR')} الماس
                      </span>
                    </div>

                    {quest.claimed ? (
                      <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-3.5 py-2 text-xs font-extrabold text-emerald-300">
                        دریافت شده ✅
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!canClaim}
                        onClick={() => void handleClaimQuest(quest)}
                        className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition-all whitespace-nowrap ${
                          canClaim
                            ? 'bg-gradient-to-l from-amber-400 via-amber-500 to-orange-500 text-slate-950 shadow-lg shadow-amber-500/25 hover:brightness-110 active:scale-95 cursor-pointer'
                            : 'bg-white/5 border border-white/10 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        {isClaimingThis ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            <span>در حال ثبت...</span>
                          </>
                        ) : quest.completed ? (
                          <>
                            <Gift className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>دریافت جایزه 🎁</span>
                          </>
                        ) : (
                          <span>دریافت جایزه 🎁</span>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* فوتر */}
        <div className="shrink-0 px-4 sm:px-6 py-3 bg-slate-900/70 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-400">
            مأموریت‌های جدید هر روز ساعت ۰۰:۰۰ (UTC) به‌روزرسانی می‌شوند.
          </span>

          {onOpenHistory && (
            <button
              type="button"
              onClick={onOpenHistory}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 px-3 py-1.5 text-xs font-bold text-amber-200 transition-colors cursor-pointer"
            >
              <History className="w-3.5 h-3.5" aria-hidden="true" />
              <span>تاریخچه تمدن ({historyCount.toLocaleString('fa-IR')})</span>
            </button>
          )}
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default DailyQuestsModal;
