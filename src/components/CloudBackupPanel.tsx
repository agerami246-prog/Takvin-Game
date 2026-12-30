import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { auth } from '../../firebase';
import {
  backupGameSaveToCloud,
  getCloudBackupSummary,
  restoreGameSaveFromCloud,
  type CloudBackupSummary,
} from '../services/gameService';
import type { GameSave } from '../types/game';

interface CloudBackupPanelProps {
  gameSave: GameSave;
  onBackupCompleted?: (savedGame: GameSave) => void;
  onRestoreCompleted: (restoredSave: GameSave) => void;
  onOpenOfflineBackup?: () => void;
}

type BusyAction = 'idle' | 'loading' | 'backing_up' | 'restoring_backup' | 'restoring_live';
type ConfirmMode = null | 'backup' | 'live';

function formatBackupTimestampFa(isoString: string): string {
  try {
    const parsed = new Date(isoString);
    if (Number.isNaN(parsed.getTime())) return isoString;
    return parsed.toLocaleString('fa-IR', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoString;
  }
}

function formatFriendlyError(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) return fallback;
  const raw = error.message || '';
  const lower = raw.toLowerCase();
  if (
    lower.includes('quota') ||
    lower.includes('resource-exhausted') ||
    lower.includes('resource_exhausted')
  ) {
    return 'سهمیه رایگان روزانه پایگاه داده Cloud Firestore به پایان رسیده است. پیشرفت بازی شما روی دستگاه ذخیره می‌شود و همگام‌سازی ابری پس از بازنشانی سهمیه روزانه از سر گرفته خواهد شد.';
  }
  if (raw.startsWith('{') && raw.includes('"operationType"')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error?.toLowerCase().includes('permission')) {
        return 'دسترسی به Cloud Firestore رد شد. لطفاً با حساب کاربری خود مجدداً وارد شوید.';
      }
      if (parsed.error?.toLowerCase().includes('quota')) {
        return 'سهمیه رایگان روزانه پایگاه داده Cloud Firestore به پایان رسیده است. لطفاً پس از بازنشانی سهمیه روزانه دوباره تلاش کنید.';
      }
      return parsed.error || fallback;
    } catch {
      return fallback;
    }
  }
  return raw || fallback;
}

export const CloudBackupPanel: React.FC<CloudBackupPanelProps> = ({
  gameSave,
  onBackupCompleted,
  onRestoreCompleted,
  onOpenOfflineBackup,
}) => {
  const [summary, setSummary] = useState<CloudBackupSummary | null>(null);
  const [busy, setBusy] = useState<BusyAction>('loading');
  const [confirmMode, setConfirmMode] = useState<ConfirmMode>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const isFirebaseAuthenticated = Boolean(auth.currentUser);

  const fetchSummary = useCallback(async () => {
    if (!auth.currentUser) {
      setSummary(null);
      setBusy('idle');
      return;
    }
    setBusy('loading');
    try {
      const result = await getCloudBackupSummary(gameSave.id);
      setSummary(result);
    } catch (error) {
      setFeedback({
        type: 'error',
        text: formatFriendlyError(
          error,
          'خواندن وضعیت پشتیبان ابری از Cloud Firestore ناموفق بود.',
        ),
      });
    } finally {
      setBusy('idle');
    }
  }, [gameSave.id]);

  useEffect(() => {
    void fetchSummary();
  }, [fetchSummary]);

  const handleManualBackup = async () => {
    setConfirmMode(null);
    setFeedback(null);
    setBusy('backing_up');
    try {
      const { summary: nextSummary, savedGame } = await backupGameSaveToCloud(gameSave);
      setSummary(nextSummary);
      onBackupCompleted?.(savedGame);
      setFeedback({
        type: 'success',
        text: `پشتیبان‌گیری دستی با موفقیت در Cloud Firestore ثبت شد (${formatBackupTimestampFa(
          nextSummary.backedUpAt,
        )}).`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        text: formatFriendlyError(
          error,
          'پشتیبان‌گیری دستی در Cloud Firestore با خطا مواجه شد.',
        ),
      });
    } finally {
      setBusy('idle');
    }
  };

  const handleConfirmRestore = async () => {
    if (!confirmMode) return;
    const mode = confirmMode;
    setConfirmMode(null);
    setFeedback(null);
    setBusy(mode === 'backup' ? 'restoring_backup' : 'restoring_live');

    try {
      const { restoredSave, restoredFromAt } = await restoreGameSaveFromCloud(
        gameSave.id,
        mode,
      );
      onRestoreCompleted(restoredSave);
      setFeedback({
        type: 'success',
        text:
          mode === 'backup'
            ? `فایل ذخیره با موفقیت از نسخه پشتیبان ابری (${formatBackupTimestampFa(
                restoredFromAt,
              )}) بازیابی شد.`
            : `آخرین فایل ذخیره سرور با موفقیت از Cloud Firestore بازیابی شد.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        text: formatFriendlyError(
          error,
          'بازیابی فایل ذخیره از Cloud Firestore ناموفق بود.',
        ),
      });
    } finally {
      setBusy('idle');
    }
  };

  const isWorking = busy !== 'idle';

  return (
    <div className="rounded-xl border border-cyan-400/25 bg-slate-950/70 p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Cloud className="w-4 h-4 text-cyan-300 shrink-0" />
          <span className="text-sm font-black text-white">
            پشتیبان‌گیری و بازیابی ابری
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            setFeedback(null);
            setConfirmMode(null);
            void fetchSummary();
          }}
          disabled={isWorking}
          title="بروزرسانی وضعیت پشتیبان ابری"
          aria-label="بروزرسانی وضعیت پشتیبان ابری"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${busy === 'loading' ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* وضعیت آخرین نسخه پشتیبان */}
      <div className="rounded-lg border border-white/10 bg-slate-900/80 p-3 text-xs space-y-2.5">
        {busy === 'loading' ? (
          <div className="flex items-center gap-2 text-slate-300">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-300" />
            <span>در حال بررسی نسخه پشتیبان در Cloud Firestore...</span>
          </div>
        ) : !isFirebaseAuthenticated ? (
          <div className="space-y-2.5">
            <p className="text-amber-100 leading-relaxed font-medium">
              شما در حالت مهمان آفلاین هستید؛ ذخیره ابری واقعی به ورود با حساب Cloud نیاز دارد.
              پیشرفت شما فعلاً به‌صورت کامل روی همین دستگاه ذخیره می‌شود (نسخه طرح‌واره ۲) و هیچ
              سرور شبیه‌سازی‌شده‌ای فعال نیست.
            </p>
            {onOpenOfflineBackup && (
              <button
                type="button"
                onClick={onOpenOfflineBackup}
                className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-black text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>🛡️ بکاپ آفلاین (فایل / کد امضاشده)</span>
              </button>
            )}
          </div>
        ) : summary ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">آخرین پشتیبان دستی:</span>
              <span className="font-bold text-cyan-200">
                {formatBackupTimestampFa(summary.backedUpAt)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-white/10 text-[11px]">
              <div className="flex items-center justify-between bg-slate-950/70 rounded-md px-2 py-1">
                <span className="text-slate-400">سیاره:</span>
                <span className="font-bold text-slate-100 truncate max-w-[100px]">
                  {summary.planetName}
                </span>
              </div>
              <div className="flex items-center justify-between bg-slate-950/70 rounded-md px-2 py-1">
                <span className="text-slate-400">سال / عصر:</span>
                <span className="font-bold text-slate-100">
                  {summary.year.toLocaleString('fa-IR')} / {summary.era.toLocaleString('fa-IR')}
                </span>
              </div>
              <div className="flex items-center justify-between bg-slate-950/70 rounded-md px-2 py-1">
                <span className="text-slate-400">قهرمانان:</span>
                <span className="font-bold text-emerald-300">
                  {summary.heroesCount.toLocaleString('fa-IR')}
                </span>
              </div>
              <div className="flex items-center justify-between bg-slate-950/70 rounded-md px-2 py-1">
                <span className="text-slate-400">طلا / الماس:</span>
                <span className="font-bold text-amber-300">
                  {summary.gold.toLocaleString('fa-IR')} / {summary.diamonds.toLocaleString('fa-IR')}
                </span>
              </div>
              {typeof summary.subsystemKeysCount === 'number' && summary.subsystemKeysCount > 0 && (
                <div className="col-span-2 flex items-center justify-between bg-slate-950/70 rounded-md px-2 py-1">
                  <span className="text-slate-400">زیرسیستم‌های محلی:</span>
                  <span className="font-bold text-cyan-300">
                    {summary.subsystemKeysCount.toLocaleString('fa-IR')} کلید
                  </span>
                </div>
              )}
            </div>
          </>
        ) : (
          <p className="text-slate-400 leading-relaxed">
            هنوز نسخه پشتیبان دستی در Cloud Firestore ثبت نشده است. با دکمه زیر می‌توانید از وضعیت
            فعلی ذخیره بازی نسخه پشتیبان بگیرید.
          </p>
        )}
      </div>

      {/* پیام وضعیت موفقیت یا خطا */}
      {feedback && (
        <div
          role="status"
          className={`rounded-lg border px-3 py-2 text-xs leading-relaxed flex items-start gap-2 ${
            feedback.type === 'success'
              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100'
              : 'border-rose-400/40 bg-rose-500/15 text-rose-100'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* تأییدیه درون‌صفحه‌ای قبل از بازنویسی ذخیره فعلی */}
      {confirmMode && (
        <div className="rounded-lg border border-amber-400/45 bg-amber-500/10 p-3 space-y-2.5 text-xs">
          <div className="flex items-start gap-2 text-amber-100 leading-relaxed">
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <span>
              {confirmMode === 'backup' && summary
                ? `آیا مطمئن هستید؟ پیشرفت فعلی بازی با نسخه پشتیبان ابری سیاره «${summary.planetName}» (سال ${summary.year.toLocaleString(
                    'fa-IR',
                  )}) جایگزین خواهد شد.`
                : 'آیا مطمئن هستید؟ وضعیت فعلی با آخرین فایل ذخیره موجود در سرور Cloud Firestore جایگزین خواهد شد.'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleConfirmRestore()}
              disabled={isWorking}
              className="flex-1 min-h-[44px] py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition-colors disabled:opacity-50 cursor-pointer"
            >
              تأیید و بازیابی
            </button>
            <button
              type="button"
              onClick={() => setConfirmMode(null)}
              disabled={isWorking}
              className="min-h-[44px] py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition-colors disabled:opacity-50 cursor-pointer"
            >
              انصراف
            </button>
          </div>
        </div>
      )}

      {/* دکمه‌های پشتیبان‌گیری و بازیابی */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => void handleManualBackup()}
          disabled={isWorking || !isFirebaseAuthenticated}
          className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-100 font-black text-xs transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
        >
          {busy === 'backing_up' ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <CloudUpload className="w-4 h-4 text-cyan-300" />
          )}
          <span>{busy === 'backing_up' ? 'در حال پشتیبان‌گیری...' : 'پشتیبان‌گیری دستی'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setFeedback(null);
            setConfirmMode('backup');
          }}
          disabled={isWorking || !summary || !isFirebaseAuthenticated}
          className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/50 text-indigo-100 font-black text-xs transition-all flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
        >
          {busy === 'restoring_backup' ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <CloudDownload className="w-4 h-4 text-indigo-300" />
          )}
          <span>
            {busy === 'restoring_backup' ? 'در حال بازیابی...' : 'بازیابی از پشتیبان'}
          </span>
        </button>
      </div>

      <button
        type="button"
        onClick={() => {
          setFeedback(null);
          setConfirmMode('live');
        }}
        disabled={isWorking || !isFirebaseAuthenticated}
        className="w-full min-h-[44px] py-2 px-3 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 border border-white/10 text-slate-300 hover:text-white text-[11px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer"
      >
        {busy === 'restoring_live' ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
        )}
        <span>
          {busy === 'restoring_live'
            ? 'در حال دریافت از سرور...'
            : 'بارگذاری آخرین ذخیره زنده از Cloud Firestore'}
        </span>
      </button>

      {isFirebaseAuthenticated && onOpenOfflineBackup && (
        <button
          type="button"
          onClick={onOpenOfflineBackup}
          disabled={isWorking}
          className="w-full min-h-[44px] py-2 px-3 rounded-lg bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-500/35 text-emerald-200 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer"
        >
          <span>🛡️ بکاپ آفلاین (فایل / کد امضاشده)</span>
        </button>
      )}
    </div>
  );
};
