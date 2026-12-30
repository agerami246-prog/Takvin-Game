import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CloudOff,
  HardDrive,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import {
  getLocalSaveHealthStatus,
  subscribeLocalSaveHealthStatus,
} from '../services/gameService';
import {
  getSaveSyncStatus,
  subscribeSaveSyncStatus,
  triggerManualSync,
} from '../services/saveQueue';
import {
  formatLocalizedNumber,
  getLanguageDirection,
  pickLocalizedText,
  type AppLanguage,
} from '../utils/i18nEngine';
import { getHudText } from '../utils/hudLocalizationEngine';
import {
  getSaveStatusLabelFa,
  type SaveHealthStatus,
} from '../utils/localSaveResilienceEngine';
import { isBrowserOffline } from '../utils/offlineStateIntegrityEngine';
import type { SaveSyncState, SaveSyncStatus } from '../types/game';

interface SaveStatusIndicatorProps {
  className?: string;
  language?: AppLanguage;
  localSaveStatus?: SaveHealthStatus;
}

interface StateVisualConfig {
  labelFa: string;
  labelEn: string;
  containerClass: string;
  iconClass: string;
}

const LOCAL_TONE_VISUALS: Record<
  'neutral' | 'success' | 'warning' | 'error',
  { containerClass: string; iconClass: string }
> = {
  neutral: {
    containerClass: 'bg-[#070d1c]/88 border-sky-400/40 text-sky-100',
    iconClass: 'text-sky-300',
  },
  success: {
    containerClass: 'bg-[#070d1c]/88 border-emerald-400/40 text-emerald-200',
    iconClass: 'text-emerald-300',
  },
  warning: {
    containerClass: 'bg-amber-950/90 border-amber-400/55 text-amber-200',
    iconClass: 'text-amber-300',
  },
  error: {
    containerClass: 'bg-rose-950/92 border-rose-400/65 text-rose-100',
    iconClass: 'text-rose-300',
  },
};

const STATE_VISUALS: Record<SaveSyncState, StateVisualConfig> = {
  idle: {
    labelFa: getHudText('cloudSaved', 'fa'),
    labelEn: getHudText('cloudSaved', 'en'),
    containerClass:
      'bg-[#070d1c]/88 border-emerald-400/35 text-emerald-200/95',
    iconClass: 'text-emerald-300',
  },
  synced: {
    labelFa: getHudText('cloudSaved', 'fa'),
    labelEn: getHudText('cloudSaved', 'en'),
    containerClass:
      'bg-[#070d1c]/88 border-emerald-400/40 text-emerald-200',
    iconClass: 'text-emerald-300',
  },
  pending: {
    labelFa: 'در حال همگام‌سازی...',
    labelEn: 'Syncing...',
    containerClass:
      'bg-[#070d1c]/92 border-sky-400/45 text-sky-200',
    iconClass: 'text-sky-300',
  },
  syncing: {
    labelFa: 'در حال همگام‌سازی...',
    labelEn: 'Syncing...',
    containerClass:
      'bg-[#070d1c]/92 border-sky-400/55 text-sky-100',
    iconClass: 'text-sky-300',
  },
  offline: {
    labelFa: 'آفلاین (ذخیره محلی)',
    labelEn: 'Offline (Local Save)',
    containerClass:
      'bg-amber-950/90 border-amber-400/55 text-amber-200',
    iconClass: 'text-amber-300',
  },
  quota_exceeded: {
    labelFa: 'محدودیت سهمیه (محلی)',
    labelEn: 'Quota Limit (Local)',
    containerClass:
      'bg-orange-950/90 border-orange-400/60 text-orange-200',
    iconClass: 'text-orange-300',
  },
  error: {
    labelFa: 'خطای همگام‌سازی',
    labelEn: 'Sync Error',
    containerClass:
      'bg-rose-950/92 border-rose-400/65 text-rose-100',
    iconClass: 'text-rose-300',
  },
};

function formatSyncTime(iso: string | null, language: AppLanguage): string | null {
  if (!iso) return null;
  try {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return null;
    return new Intl.DateTimeFormat(language === 'en' ? 'en-US' : 'fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(date);
  } catch {
    return null;
  }
}

function getReadableError(rawError: string | null, language: AppLanguage): string | null {
  if (!rawError) return null;
  const trimmed = rawError.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: unknown };
      if (typeof parsed.error === 'string' && parsed.error.trim().length > 0) {
        return parsed.error.trim();
      }
    } catch {
      // Fallback below
    }
    return pickLocalizedText(
      'خطا در ارتباط با سرور Cloud Firestore',
      'Error connecting to Cloud Firestore',
      language,
    );
  }
  return trimmed;
}

const SaveStatusIndicatorComponent: React.FC<SaveStatusIndicatorProps> = ({
  className = '',
  language = 'fa',
  localSaveStatus: propLocalSaveStatus,
}) => {
  const [status, setStatus] = useState<SaveSyncStatus>(() => getSaveSyncStatus());
  const [subscribedLocalStatus, setSubscribedLocalStatus] = useState<SaveHealthStatus>(
    () => getLocalSaveHealthStatus(),
  );
  const [browserOffline, setBrowserOffline] = useState<boolean>(() => isBrowserOffline());
  const [isTriggeringSync, setIsTriggeringSync] = useState(false);
  const [isTooltipOpen, setIsTooltipOpen] = useState(false);

  const activeLang: AppLanguage = language === 'en' ? 'en' : 'fa';
  const dir = getLanguageDirection(activeLang);

  useEffect(() => {
    setStatus(getSaveSyncStatus());
    const unsubscribeSync = subscribeSaveSyncStatus((nextStatus) => {
      setStatus(nextStatus);
      if (nextStatus.state === 'synced' || nextStatus.state === 'idle') {
        setIsTooltipOpen(false);
      }
    });
    setSubscribedLocalStatus(getLocalSaveHealthStatus());
    const unsubscribeLocal = subscribeLocalSaveHealthStatus((nextLocal) => {
      setSubscribedLocalStatus(nextLocal);
    });

    const handleOnline = () => setBrowserOffline(false);
    const handleOffline = () => setBrowserOffline(true);
    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
    }

    return () => {
      unsubscribeSync();
      unsubscribeLocal();
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      }
    };
  }, []);

  const isSyncingNow = status.state === 'syncing' || isTriggeringSync;
  const canRetry =
    !isSyncingNow &&
    (status.state === 'error' ||
      status.state === 'offline' ||
      status.hasUnsyncedChanges);

  const handleRetry = useCallback(async () => {
    if (isSyncingNow) return;
    setIsTriggeringSync(true);
    try {
      const next = await triggerManualSync();
      setStatus(next);
    } catch (error) {
      console.warn('[SaveStatusIndicator] Manual sync failed:', {
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setIsTriggeringSync(false);
    }
  }, [isSyncingNow]);

  const rawLocalStatus: SaveHealthStatus = propLocalSaveStatus ?? subscribedLocalStatus;
  const effectiveLocalStatus: SaveHealthStatus =
    (browserOffline || status.state === 'offline') &&
    (rawLocalStatus === 'idle' || rawLocalStatus === 'saved_local')
      ? 'offline_local_only'
      : rawLocalStatus;
  const localBadge = getSaveStatusLabelFa(effectiveLocalStatus);

  const shouldPrioritizeLocalPill =
    effectiveLocalStatus === 'quota_warning' ||
    effectiveLocalStatus === 'save_error' ||
    effectiveLocalStatus === 'backup_restored' ||
    effectiveLocalStatus === 'offline_local_only' ||
    effectiveLocalStatus === 'saving' ||
    (effectiveLocalStatus === 'saved_local' &&
      (status.state === 'idle' || status.state === 'synced'));

  const visual = STATE_VISUALS[status.state] ?? STATE_VISUALS.idle;
  const localToneVisual = LOCAL_TONE_VISUALS[localBadge.tone] ?? LOCAL_TONE_VISUALS.neutral;

  const activeContainerClass = shouldPrioritizeLocalPill
    ? localToneVisual.containerClass
    : visual.containerClass;
  const activeIconClass = shouldPrioritizeLocalPill
    ? localToneVisual.iconClass
    : visual.iconClass;

  const statusLabel = shouldPrioritizeLocalPill
    ? localBadge.labelFa
    : pickLocalizedText(visual.labelFa, visual.labelEn, activeLang);
  const readableError = getReadableError(status.lastError, activeLang);
  const formattedLastSync = formatSyncTime(status.lastSyncedAt, activeLang);

  const tooltipLines: string[] = [statusLabel];
  if (!shouldPrioritizeLocalPill) {
    tooltipLines.push(localBadge.labelFa);
  }
  if (formattedLastSync) {
    tooltipLines.push(
      pickLocalizedText(
        `آخرین همگام‌سازی: ${formattedLastSync}`,
        `Last sync: ${formattedLastSync}`,
        activeLang,
      ),
    );
  }
  if (status.pendingCount > 0) {
    tooltipLines.push(
      pickLocalizedText(
        `تغییرات در صف: ${formatLocalizedNumber(status.pendingCount, activeLang)}`,
        `Queued changes: ${formatLocalizedNumber(status.pendingCount, activeLang)}`,
        activeLang,
      ),
    );
  }
  if (readableError) {
    tooltipLines.push(readableError);
  }
  const tooltipText = tooltipLines.join(' — ');

  const renderIcon = () => {
    if (
      status.state === 'syncing' ||
      status.state === 'pending' ||
      isTriggeringSync ||
      effectiveLocalStatus === 'saving'
    ) {
      return (
        <Loader2
          className={`w-3.5 h-3.5 shrink-0 animate-spin ${activeIconClass}`}
          aria-hidden="true"
        />
      );
    }
    if (
      effectiveLocalStatus === 'quota_warning' ||
      effectiveLocalStatus === 'save_error' ||
      status.state === 'error' ||
      status.state === 'quota_exceeded'
    ) {
      return (
        <AlertTriangle
          className={`w-3.5 h-3.5 shrink-0 ${activeIconClass}`}
          aria-hidden="true"
        />
      );
    }
    if (effectiveLocalStatus === 'offline_local_only' || status.state === 'offline') {
      return (
        <CloudOff
          className={`w-3.5 h-3.5 shrink-0 ${activeIconClass}`}
          aria-hidden="true"
        />
      );
    }
    if (effectiveLocalStatus === 'backup_restored') {
      return (
        <HardDrive
          className={`w-3.5 h-3.5 shrink-0 ${activeIconClass}`}
          aria-hidden="true"
        />
      );
    }
    return (
      <Check
        className={`w-3.5 h-3.5 shrink-0 ${activeIconClass}`}
        aria-hidden="true"
      />
    );
  };

  return (
    <div
      dir={dir}
      className={`pointer-events-auto relative inline-flex items-center ${className}`}
      onMouseLeave={() => setIsTooltipOpen(false)}
    >
      <div
        role="status"
        aria-live="polite"
        title={tooltipText}
        data-save-health={effectiveLocalStatus}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[28px] sm:min-h-[32px] rounded-full border text-[10px] sm:text-[11px] font-bold shadow-md backdrop-blur-sm transition-colors ${activeContainerClass}`}
      >
        <button
          type="button"
          onClick={() => {
            if (readableError) {
              setIsTooltipOpen((prev) => !prev);
            } else if (canRetry) {
              void handleRetry();
            }
          }}
          aria-label={tooltipText}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded-md ${
            readableError || canRetry ? 'cursor-pointer' : 'cursor-default'
          }`}
        >
          {renderIcon()}
          <span className="leading-none">{statusLabel}</span>
        </button>

        {canRetry && (
          <button
            type="button"
            onClick={() => void handleRetry()}
            disabled={isSyncingNow}
            aria-label={pickLocalizedText(
              'تلاش مجدد برای همگام‌سازی ابری',
              'Retry cloud sync',
              activeLang,
            )}
            title={pickLocalizedText(
              'همگام‌سازی مجدد با سرور',
              'Sync with server again',
              activeLang,
            )}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-white/12 hover:bg-white/22 active:scale-95 border border-white/20 text-[10px] font-extrabold text-white transition-all whitespace-nowrap cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <RefreshCw className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{pickLocalizedText('تلاش مجدد', 'Retry', activeLang)}</span>
          </button>
        )}
      </div>

      {readableError && isTooltipOpen && (
        <div
          role="tooltip"
          className="absolute top-full end-0 mt-1.5 z-50 w-64 max-w-[82vw] p-2.5 rounded-xl bg-[#070d1c]/98 border border-rose-400/50 text-[11px] text-slate-100 leading-relaxed shadow-xl"
        >
          <div className="font-extrabold text-rose-200 mb-1">{statusLabel}</div>
          <p className="text-slate-200/95 break-words">{readableError}</p>
          {formattedLastSync && (
            <div className="mt-1.5 pt-1 border-t border-white/10 text-[10px] text-slate-400">
              {pickLocalizedText(
                `آخرین ذخیره ابری: ${formattedLastSync}`,
                `Last cloud save: ${formattedLastSync}`,
                activeLang,
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const SaveStatusIndicator = React.memo(SaveStatusIndicatorComponent);
SaveStatusIndicator.displayName = 'SaveStatusIndicator';

export default SaveStatusIndicator;
