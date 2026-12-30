import React, { useMemo, useState } from 'react';
import {
  Bell,
  CheckCheck,
  Trash2,
  Swords,
  Globe,
  Sparkles,
  Shield,
  Coins,
  Info,
} from 'lucide-react';
import {
  type AppLanguage,
  formatLocalizedNumber,
  getLanguageDirection,
  pickLocalizedText,
} from '../utils/i18nEngine';
import { ResponsiveModalShell } from './ResponsiveModalShell';

export type GameNotificationCategory =
  | 'battle'
  | 'world'
  | 'event'
  | 'hero'
  | 'economy'
  | 'system';

export type GameNotificationTone = 'victory' | 'danger' | 'warning' | 'info';

export interface GameNotificationItem {
  id: string;
  title: string;
  message: string;
  category: GameNotificationCategory;
  tone?: GameNotificationTone;
  year?: number;
  createdAt: string;
  read: boolean;
}

export interface NotificationInboxModalProps {
  isOpen: boolean;
  language: AppLanguage;
  notifications: GameNotificationItem[];
  onClose: () => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
}

const CATEGORY_FILTER_OPTIONS: Array<{
  id: 'all' | GameNotificationCategory;
  labelFa: string;
  labelEn: string;
}> = [
  { id: 'all', labelFa: 'همه', labelEn: 'All' },
  { id: 'battle', labelFa: 'نبردها', labelEn: 'Battles' },
  { id: 'world', labelFa: 'جهان و شهرها', labelEn: 'World' },
  { id: 'event', labelFa: 'رویداد و بحران', labelEn: 'Events' },
  { id: 'hero', labelFa: 'قهرمانان', labelEn: 'Heroes' },
  { id: 'economy', labelFa: 'اقتصاد و ناوگان', labelEn: 'Economy' },
];

function getCategoryMeta(
  category: GameNotificationCategory,
  tone: GameNotificationTone | undefined,
  language: AppLanguage,
): {
  label: string;
  badgeClass: string;
  iconBgClass: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  if (tone === 'danger') {
    return {
      label: pickLocalizedText('هشدار نبرد', 'Alert', language),
      badgeClass: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
      iconBgClass: 'bg-rose-500/20 border-rose-400/50 text-rose-300',
      Icon: Swords,
    };
  }

  switch (category) {
    case 'battle':
      return {
        label: pickLocalizedText('نبرد و لشکرکشی', 'Battle', language),
        badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
        iconBgClass: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300',
        Icon: Swords,
      };
    case 'world':
      return {
        label: pickLocalizedText('رویداد جهان', 'World', language),
        badgeClass: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
        iconBgClass: 'bg-sky-500/20 border-sky-400/50 text-sky-300',
        Icon: Globe,
      };
    case 'event':
      return {
        label: pickLocalizedText('کارت و بحران', 'Event', language),
        badgeClass: 'bg-violet-500/20 text-violet-200 border-violet-400/40',
        iconBgClass: 'bg-violet-500/20 border-violet-400/50 text-violet-300',
        Icon: Sparkles,
      };
    case 'hero':
      return {
        label: pickLocalizedText('قهرمانان', 'Hero', language),
        badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
        iconBgClass: 'bg-amber-500/20 border-amber-400/50 text-amber-300',
        Icon: Shield,
      };
    case 'economy':
      return {
        label: pickLocalizedText('اقتصاد و سوخت', 'Economy', language),
        badgeClass: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40',
        iconBgClass: 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300',
        Icon: Coins,
      };
    default:
      return {
        label: pickLocalizedText('سیستم', 'System', language),
        badgeClass: 'bg-slate-500/20 text-slate-200 border-slate-400/40',
        iconBgClass: 'bg-slate-500/20 border-slate-400/50 text-slate-300',
        Icon: Info,
      };
  }
}

function formatNotificationTime(isoString: string, language: AppLanguage): string {
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleTimeString(language === 'en' ? 'en-US' : 'fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const NotificationInboxModal: React.FC<NotificationInboxModalProps> = ({
  isOpen,
  language,
  notifications,
  onClose,
  onMarkAllRead,
  onClearAll,
}) => {
  const [selectedFilter, setSelectedFilter] = useState<'all' | GameNotificationCategory>('all');

  const filteredNotifications = useMemo(() => {
    if (selectedFilter === 'all') return notifications;
    return notifications.filter((item) => item.category === selectedFilter);
  }, [notifications, selectedFilter]);

  const dir = getLanguageDirection(language);

  return (
    <ResponsiveModalShell
      isOpen={isOpen}
      onClose={onClose}
      dir={dir}
      size="md"
      zIndex={56}
      backStackId="notification-inbox-modal"
      titleFa={pickLocalizedText('صندوق اعلان‌ها و گزارش جهان', 'Notifications Inbox', language)}
      subtitleFa={
        language === 'en'
          ? `${formatLocalizedNumber(notifications.length, language)} recent events`
          : `${formatLocalizedNumber(notifications.length, language)} اعلان اخیر ثبت شده`
      }
      closeLabelFa={pickLocalizedText('بستن اعلان‌ها', 'Close notifications', language)}
      disableBodyScroll={true}
      className="border-amber-400/45 bg-gradient-to-b from-[#0b1329] via-[#090d1c] to-[#05070f] text-slate-100 shadow-[0_20px_60px_rgba(0,0,0,0.85)]"
      headerClassName="bg-slate-900/80 border-white/10"
      footerClassName="border-white/10 bg-slate-950/90"
      headerIcon={
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-400/45 bg-amber-500/15 text-amber-300">
          <Bell className="h-4 w-4" aria-hidden="true" />
        </span>
      }
      footer={
        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[44px] rounded-xl border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-100 text-xs sm:text-sm font-extrabold transition cursor-pointer"
        >
          {pickLocalizedText('بستن پنجره اعلان‌ها', 'Close Inbox', language)}
        </button>
      }
    >
      {/* Filter & Action Toolbar */}
      <div className="flex flex-col gap-2.5 border-b border-white/10 bg-slate-950/60 px-4 py-2.5 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {CATEGORY_FILTER_OPTIONS.map((option) => {
              const isActive = selectedFilter === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setSelectedFilter(option.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold whitespace-nowrap border transition cursor-pointer ${
                    isActive
                      ? 'bg-amber-400/20 border-amber-400 text-amber-100'
                      : 'bg-slate-900/80 border-white/10 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {language === 'en' ? option.labelEn : option.labelFa}
                </button>
              );
            })}
          </div>

          {notifications.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold transition cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {pickLocalizedText(
                    'علامت‌گذاری همه به‌عنوان خوانده‌شده',
                    'Mark all as read',
                    language,
                  )}
                </span>
              </button>

              <button
                type="button"
                onClick={onClearAll}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-rose-200 text-[11px] font-bold transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{pickLocalizedText('پاک کردن همه', 'Clear all', language)}</span>
              </button>
            </div>
          )}
        </div>

      {/* Scrollable Notification List */}
      <div
        style={{ overscrollBehavior: 'contain', touchAction: 'pan-y' }}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain hud-scroll-isolated p-3.5 space-y-2.5"
      >
          {filteredNotifications.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-2">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 border border-white/10 text-slate-500">
                <Bell className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="text-sm font-bold text-slate-300">
                {pickLocalizedText(
                  'هیچ اعلانی در این بخش وجود ندارد',
                  'No notifications in this category',
                  language,
                )}
              </div>
              <p className="text-xs text-slate-400 max-w-xs mx-auto leading-relaxed">
                {pickLocalizedText(
                  'گزارش لشکرکشی شهرها، نبردها، رویدادهای سیاره و دستاوردهای امپراتوری بدون شلوغ کردن صفحه بازی در اینجا ذخیره می‌شوند.',
                  'World events, city victories, battles, and empire alerts are stored here without cluttering the 3D viewport.',
                  language,
                )}
              </p>
            </div>
          ) : (
            filteredNotifications.map((item) => {
              const meta = getCategoryMeta(item.category, item.tone, language);
              const IconComp = meta.Icon;
              const timeStr = formatNotificationTime(item.createdAt, language);

              return (
                <div
                  key={item.id}
                  className={`rounded-xl border p-3 transition-colors ${
                    !item.read
                      ? 'bg-[#111c38]/95 border-amber-400/50 shadow-md'
                      : 'bg-slate-900/75 border-white/10'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <div
                      className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${meta.iconBgClass}`}
                    >
                      <IconComp className="w-4 h-4" />
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {!item.read && (
                            <span
                              aria-label={pickLocalizedText('جدید', 'Unread', language)}
                              className="w-2 h-2 rounded-full bg-rose-400 shrink-0"
                            />
                          )}
                          <span className="text-xs sm:text-sm font-extrabold text-white truncate">
                            {item.title}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                          {typeof item.year === 'number' && Number.isFinite(item.year) && (
                            <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                              {language === 'en'
                                ? `Yr ${formatLocalizedNumber(item.year, language)}`
                                : `سال ${formatLocalizedNumber(item.year, language)}`}
                            </span>
                          )}
                          {timeStr && (
                            <span className="text-[10px] text-slate-400 tabular-nums">
                              {timeStr}
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-slate-200 leading-relaxed break-words">
                        {item.message}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })
          )}
      </div>
    </ResponsiveModalShell>
  );
};

export default NotificationInboxModal;
