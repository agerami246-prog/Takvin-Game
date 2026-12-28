import React, { useMemo, useState } from 'react';
import { BookOpen, ChevronRight, Search, Sparkles, X } from 'lucide-react';
import {
  ENCYCLOPEDIA_CATEGORIES,
  ENCYCLOPEDIA_ENTRIES,
  filterEncyclopediaEntries,
  getEncyclopediaCategoryLabelFa,
  getEncyclopediaEntry,
  type EncyclopediaCategory,
  type EncyclopediaEntry,
  type EncyclopediaIconKey,
} from '../utils/inGameEncyclopediaEngine';
import { playTactileSfxSafe } from '../utils/dynamicAudioFeelEngine';
import { ResponsiveModalShell } from './ResponsiveModalShell';

import {
  QuickHelpButton,
  type QuickHelpButtonProps,
} from './QuickHelpButton';

export { QuickHelpButton, type QuickHelpButtonProps };

export interface InGameEncyclopediaModalProps {
  isOpen: boolean;
  activeTopicId: string | null;
  isMuted?: boolean;
  onSelectTopic: (topicId: string | null) => void;
  onClose: () => void;
}

function triggerTapSfx(muted: boolean): void {
  try {
    playTactileSfxSafe('ui_tap', { muted });
  } catch {
    // Safe no-op in SSR or headless test environments
  }
}

interface GeometricEmblemProps {
  iconKey: EncyclopediaIconKey;
  accentHex: string;
  sizeClass?: string;
}

const GeometricEncyclopediaEmblem: React.FC<GeometricEmblemProps> = ({
  iconKey,
  accentHex,
  sizeClass = 'w-14 h-14',
}) => {
  const color = accentHex || '#38BDF8';

  return (
    <div
      className={`shrink-0 rounded-2xl border flex items-center justify-center ${sizeClass}`}
      style={{
        borderColor: `${color}55`,
        backgroundColor: `${color}16`,
        boxShadow: `inset 0 0 18px ${color}1F`,
      }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-[74%] h-[74%]"
      >
        {/* Subtle outer geometric frame */}
        <polygon
          points="32,4 56,18 56,46 32,60 8,46 8,18"
          stroke={color}
          strokeOpacity="0.28"
          strokeWidth="1.5"
          fill={color}
          fillOpacity="0.06"
        />

        {iconKey === 'capital' && (
          <>
            <polygon points="32,12 46,24 18,24" fill={color} fillOpacity="0.3" stroke={color} strokeWidth="2.2" strokeLinejoin="round" />
            <rect x="20" y="24" width="24" height="22" rx="2" stroke={color} strokeWidth="2.2" fill={color} fillOpacity="0.14" />
            <line x1="27" y1="24" x2="27" y2="46" stroke={color} strokeWidth="1.8" />
            <line x1="37" y1="24" x2="37" y2="46" stroke={color} strokeWidth="1.8" />
            <rect x="14" y="46" width="36" height="5" rx="1.5" fill={color} fillOpacity="0.65" />
            <circle cx="32" cy="18" r="2.2" fill={color} />
          </>
        )}

        {iconKey === 'market' && (
          <>
            <path d="M15 25 L20 15 H44 L49 25 Z" fill={color} fillOpacity="0.28" stroke={color} strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M16 25 C16 30 24 30 24 25 C24 30 32 30 32 25 C32 30 40 30 40 25 C40 30 48 30 48 25" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
            <rect x="19" y="29" width="26" height="19" rx="2" stroke={color} strokeWidth="2.2" fill={color} fillOpacity="0.12" />
            <circle cx="32" cy="38.5" r="5" stroke={color} strokeWidth="2" fill={color} fillOpacity="0.32" />
          </>
        )}

        {iconKey === 'hall_of_laws' && (
          <>
            <circle cx="32" cy="32" r="17" stroke={color} strokeWidth="2.2" fill={color} fillOpacity="0.12" />
            <polygon points="32,15 47,41 17,41" stroke={color} strokeWidth="2" fill={color} fillOpacity="0.18" strokeLinejoin="round" />
            <polygon points="32,49 47,23 17,23" stroke={color} strokeWidth="1.6" strokeOpacity="0.7" fill="none" strokeLinejoin="round" />
            <circle cx="32" cy="32" r="4" fill={color} />
          </>
        )}

        {iconKey === 'council' && (
          <>
            <line x1="32" y1="14" x2="32" y2="48" stroke={color} strokeWidth="2.4" strokeLinecap="round" />
            <line x1="17" y1="22" x2="47" y2="22" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
            <path d="M17 22 L12 34 H22 Z" fill={color} fillOpacity="0.26" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
            <path d="M47 22 L42 34 H52 Z" fill={color} fillOpacity="0.26" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
            <rect x="22" y="47" width="20" height="4.5" rx="2" fill={color} fillOpacity="0.75" />
            <circle cx="32" cy="14" r="3" fill={color} />
          </>
        )}

        {iconKey === 'hunter_guild' && (
          <>
            <path d="M19 45 L45 19" stroke={color} strokeWidth="2.6" strokeLinecap="round" />
            <path d="M45 45 L19 19" stroke={color} strokeWidth="2.6" strokeLinecap="round" />
            <polygon points="32,14 43,23 40,42 32,49 24,42 21,23" fill={color} fillOpacity="0.18" stroke={color} strokeWidth="2" strokeLinejoin="round" />
            <circle cx="32" cy="31" r="4.5" fill={color} />
          </>
        )}

        {iconKey === 'hotel' && (
          <>
            <rect x="17" y="20" width="30" height="28" rx="3" stroke={color} strokeWidth="2.2" fill={color} fillOpacity="0.14" />
            <path d="M23 20 V15 H41 V20" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="23" y="26" width="6" height="6" rx="1" fill={color} fillOpacity="0.65" />
            <rect x="35" y="26" width="6" height="6" rx="1" fill={color} fillOpacity="0.65" />
            <path d="M28 48 V39 C28 36.8 36 36.8 36 39 V48" stroke={color} strokeWidth="2" fill={color} fillOpacity="0.3" />
          </>
        )}

        {iconKey === 'dungeon' && (
          <>
            <path d="M17 48 V29 C17 19.5 47 19.5 47 29 V48 Z" fill={color} fillOpacity="0.18" stroke={color} strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M24 48 V32 C24 26.5 40 26.5 40 32 V48" stroke={color} strokeWidth="2" fill={color} fillOpacity="0.24" />
            <polygon points="32,33 36,38 32,43 28,38" fill={color} />
            <line x1="14" y1="48" x2="50" y2="48" stroke={color} strokeWidth="2.4" strokeLinecap="round" />
          </>
        )}

        {iconKey === 'reincarnation' && (
          <>
            <circle cx="32" cy="32" r="15" stroke={color} strokeWidth="2.2" strokeDasharray="5 3" />
            <path d="M23 32 C23 24 32 24 32 32 C32 40 41 40 41 32 C41 24 32 24 32 32 C32 40 23 40 23 32 Z" stroke={color} strokeWidth="2.2" fill={color} fillOpacity="0.2" />
            <circle cx="32" cy="17" r="3" fill={color} />
            <circle cx="32" cy="47" r="3" fill={color} fillOpacity="0.7" />
          </>
        )}

        {iconKey === 'evolution' && (
          <>
            <circle cx="32" cy="32" r="11" fill={color} fillOpacity="0.28" stroke={color} strokeWidth="2.2" />
            <ellipse cx="32" cy="32" rx="22" ry="8.5" transform="rotate(-24 32 32)" stroke={color} strokeWidth="2" fill="none" />
            <circle cx="48" cy="21" r="3" fill={color} />
            <circle cx="17" cy="42" r="2.4" fill={color} fillOpacity="0.75" />
          </>
        )}
      </svg>
    </div>
  );
};

export const InGameEncyclopediaModal: React.FC<InGameEncyclopediaModalProps> = ({
  isOpen,
  activeTopicId,
  isMuted = false,
  onSelectTopic,
  onClose,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<EncyclopediaCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const activeEntry = useMemo<EncyclopediaEntry | null>(
    () => getEncyclopediaEntry(activeTopicId),
    [activeTopicId],
  );

  const filteredEntries = useMemo(
    () =>
      filterEncyclopediaEntries({
        category: selectedCategory,
        query: searchQuery,
      }),
    [selectedCategory, searchQuery],
  );

  const relatedEntries = useMemo<EncyclopediaEntry[]>(() => {
    if (!activeEntry) {
      return [];
    }
    const items: EncyclopediaEntry[] = [];
    for (const relId of activeEntry.relatedIds) {
      const found = getEncyclopediaEntry(relId);
      if (found) {
        items.push(found);
      }
    }
    return items;
  }, [activeEntry]);

  const handleClose = () => {
    triggerTapSfx(isMuted);
    onClose();
  };

  const handlePickTopic = (topicId: string | null) => {
    triggerTapSfx(isMuted);
    onSelectTopic(topicId);
  };

  const handleSelectCategory = (category: EncyclopediaCategory) => {
    triggerTapSfx(isMuted);
    setSelectedCategory(category);
  };

  return (
    <ResponsiveModalShell
      isOpen={isOpen}
      onClose={handleClose}
      dir="rtl"
      size={activeEntry ? 'md' : 'lg'}
      zIndex={90}
      backStackId="in-game-encyclopedia-modal"
      titleFa={activeEntry ? activeEntry.titleFa : 'دایره‌المعارف و راهنمای سریع بازی'}
      subtitleFa={
        activeEntry
          ? `راهنمای سریع · ${getEncyclopediaCategoryLabelFa(activeEntry.category)}`
          : `دایره‌المعارف تصویری · ${ENCYCLOPEDIA_ENTRIES.length.toLocaleString('fa-IR')} سامانه کلیدی`
      }
      closeLabelFa="بستن دایره‌المعارف"
      disableBodyScroll={!activeEntry}
      bodyClassName={activeEntry ? 'p-4 space-y-4' : ''}
      className="bg-[#091020] border-white/15 shadow-[0_24px_64px_rgba(2,6,23,0.9)]"
      panelStyle={
        activeEntry
          ? {
              borderColor: `${activeEntry.accentHex}66`,
              boxShadow: `0 24px 64px rgba(2, 6, 23, 0.92), 0 0 28px ${activeEntry.accentHex}24`,
            }
          : undefined
      }
      headerIcon={
        <span
          className="shrink-0 inline-flex items-center justify-center w-9 h-9 rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300"
          aria-hidden="true"
        >
          <BookOpen className="w-4 h-4" />
        </span>
      }
    >
      {/* Body */}
      {activeEntry ? (
        <>
          {/* Emblem + Title + Subtitle */}
            <div className="flex items-start gap-3.5">
              <GeometricEncyclopediaEmblem
                iconKey={activeEntry.iconKey}
                accentHex={activeEntry.accentHex}
                sizeClass="w-16 h-16"
              />
              <div className="min-w-0 flex-1 space-y-1.5">
                <span
                  className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border"
                  style={{
                    color: activeEntry.accentHex,
                    borderColor: `${activeEntry.accentHex}55`,
                    backgroundColor: `${activeEntry.accentHex}1A`,
                  }}
                >
                  {getEncyclopediaCategoryLabelFa(activeEntry.category)}
                </span>
                <h3 className="text-base sm:text-lg font-black text-white leading-snug">
                  {activeEntry.titleFa}
                </h3>
                <p className="text-xs font-semibold text-slate-300 leading-relaxed">
                  {activeEntry.subtitleFa}
                </p>
              </div>
            </div>

            {/* Concise Usage Description */}
            <div className="rounded-xl bg-slate-900/80 border border-white/10 p-3.5 space-y-1.5">
              <div className="text-[11px] font-extrabold text-slate-400">
                کارکرد اصلی
              </div>
              <p className="text-xs sm:text-sm font-medium text-slate-100 leading-relaxed">
                {activeEntry.usageFa}
              </p>
            </div>

            {/* Golden Tip Callout */}
            <div
              className="rounded-xl border p-3.5 space-y-1.5"
              style={{
                borderColor: `${activeEntry.accentHex}66`,
                background: `linear-gradient(135deg, ${activeEntry.accentHex}1E 0%, rgba(15, 23, 42, 0.92) 100%)`,
              }}
            >
              <div
                className="inline-flex items-center gap-1.5 text-xs font-black"
                style={{ color: activeEntry.accentHex }}
              >
                <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>نکته طلایی</span>
              </div>
              <p className="text-xs sm:text-sm font-bold text-amber-50 leading-relaxed">
                {activeEntry.goldenTipFa}
              </p>
            </div>

            {/* Clickable Related Topics */}
            {relatedEntries.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-extrabold text-slate-400">
                  بخش‌های مرتبط
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {relatedEntries.map((related) => (
                    <button
                      key={related.id}
                      type="button"
                      onClick={() => handlePickTopic(related.id)}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-1.5 rounded-full text-xs font-extrabold border bg-slate-900/90 hover:bg-slate-800 text-slate-100 active:scale-95 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                      style={{ borderColor: `${related.accentHex}55` }}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: related.accentHex }}
                        aria-hidden="true"
                      />
                      <span>{related.titleFa}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Footer Switch to Full Browse Mode */}
            <div className="pt-2 border-t border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <button
                type="button"
                onClick={() => handlePickTopic(null)}
                className="flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold bg-slate-800/95 hover:bg-slate-700 text-amber-200 border border-amber-400/35 active:scale-[0.99] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>مرور کل دایره‌المعارف</span>
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="sm:w-32 inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold text-slate-950 active:scale-[0.99] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                style={{ backgroundColor: activeEntry.accentHex }}
              >
                متوجه شدم
              </button>
            </div>
          </>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Filter Controls: Single-row RTL Category Pills + Compact Search */}
            <div className="shrink-0 p-3 sm:p-4 space-y-2.5 border-b border-white/10 bg-slate-950/60">
              <div
                role="tablist"
                aria-label="دسته‌بندی دایره‌المعارف"
                className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
              >
                {ENCYCLOPEDIA_CATEGORIES.map((cat) => {
                  const isSelected = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => handleSelectCategory(cat.id)}
                      className={`shrink-0 inline-flex items-center justify-center min-h-[44px] px-3.5 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap border transition active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                        isSelected
                          ? 'bg-amber-400 text-slate-950 border-amber-200 shadow-sm'
                          : 'bg-slate-900/90 hover:bg-slate-800 text-slate-200 border-white/12'
                      }`}
                    >
                      {cat.labelFa}
                    </button>
                  );
                })}
              </div>

              <div className="relative flex items-center">
                <Search
                  className="w-4 h-4 text-slate-400 absolute start-3 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="جستجو در بناها، قوانین، دانجن، تناسخ..."
                  aria-label="جستجو در دایره‌المعارف"
                  className="w-full min-h-[44px] ps-9 pe-10 py-2 rounded-xl bg-slate-900/95 border border-white/12 text-xs sm:text-sm text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-amber-400/70"
                />
                {searchQuery.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="پاک کردن جستجو"
                    className="absolute end-1 inline-flex items-center justify-center min-w-[36px] min-h-[36px] rounded-lg text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Scannable Cards Grid */}
            <div
              style={{ overscrollBehavior: 'contain', touchAction: 'pan-y' }}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain hud-scroll-isolated p-3 sm:p-4"
            >
              {filteredEntries.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <p className="text-sm font-bold text-slate-300">
                    موردی با این فیلتر یا عبارت پیدا نشد.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      triggerTapSfx(isMuted);
                      setSelectedCategory('all');
                      setSearchQuery('');
                    }}
                    className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer"
                  >
                    نمایش همه بخش‌ها
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {filteredEntries.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => handlePickTopic(entry.id)}
                      className="group text-right p-3 rounded-2xl bg-slate-900/85 hover:bg-slate-800/95 border border-white/10 hover:border-white/25 transition-all active:scale-[0.99] flex items-start gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                    >
                      <GeometricEncyclopediaEmblem
                        iconKey={entry.iconKey}
                        accentHex={entry.accentHex}
                        sizeClass="w-12 h-12"
                      />

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-xs sm:text-sm font-extrabold text-white truncate">
                            {entry.titleFa}
                          </h3>
                          <ChevronRight
                            className="w-4 h-4 text-slate-500 group-hover:text-amber-300 shrink-0 rotate-180 transition-colors"
                            aria-hidden="true"
                          />
                        </div>

                        <p className="text-[11px] font-medium text-slate-300 line-clamp-2 leading-relaxed">
                          {entry.subtitleFa}
                        </p>

                        <div
                          className="inline-flex items-center gap-1 text-[10px] font-bold pt-0.5 truncate max-w-full"
                          style={{ color: entry.accentHex }}
                        >
                          <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{entry.goldenTipFa}</span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
    </ResponsiveModalShell>
  );
};

export default InGameEncyclopediaModal;
