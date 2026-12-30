import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LayoutGrid, Search, X } from 'lucide-react';
import {
  formatLocalizedNumber,
  getLanguageDirection,
  pickLocalizedText,
  type AppLanguage,
} from '../utils/i18nEngine';
import {
  filterNavTabs,
  getAvailableCategories,
  getCategoryBadgeTotal,
  getNextTabForCategory,
  getTabsByCategory,
  groupTabsByCategory,
  resolveCategoryForTab,
  type ModalNavTabItem,
  type NavCategoryId,
} from '../utils/modalNavigationEngine';
import { useHardwareBackDismiss } from '../hooks/useHardwareBackDismiss';

export interface GalaxyModalHeaderNavProps {
  title: string;
  subtitle?: string;
  tabs: ModalNavTabItem[];
  activeTabId: string;
  language?: AppLanguage;
  onSelectTab: (tabId: string) => void;
  onClose: () => void;
}

export const GalaxyModalHeaderNav: React.FC<GalaxyModalHeaderNavProps> = ({
  title,
  subtitle,
  tabs,
  activeTabId,
  language = 'fa',
  onSelectTab,
  onClose,
}) => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const categoryRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const subTabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const dir = getLanguageDirection(language);

  const availableCategories = useMemo(
    () => getAvailableCategories(tabs),
    [tabs],
  );

  const activeCategory = useMemo(
    () => resolveCategoryForTab(tabs, activeTabId),
    [tabs, activeTabId],
  );

  const activeSubTabs = useMemo(
    () => getTabsByCategory(tabs, activeCategory),
    [tabs, activeCategory],
  );

  const filteredGroups = useMemo(
    () => groupTabsByCategory(filterNavTabs(tabs, searchQuery)),
    [tabs, searchQuery],
  );

  useEffect(() => {
    const activeCatEl = categoryRefs.current[activeCategory];
    if (activeCatEl && typeof activeCatEl.scrollIntoView === 'function') {
      activeCatEl.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'center',
      });
    }
  }, [activeCategory]);

  useEffect(() => {
    const activeTabEl = subTabRefs.current[activeTabId];
    if (activeTabEl && typeof activeTabEl.scrollIntoView === 'function') {
      activeTabEl.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'center',
      });
    }
  }, [activeTabId, activeCategory]);

  useHardwareBackDismiss(
    isDrawerOpen,
    () => setIsDrawerOpen(false),
    { id: 'galaxy-modal-search-drawer', priority: 45 },
  );

  useEffect(() => {
    if (!isDrawerOpen) {
      return;
    }
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 40);
    return () => {
      window.clearTimeout(timer);
    };
  }, [isDrawerOpen]);

  const handleCategoryClick = (categoryId: NavCategoryId) => {
    const nextTabId = getNextTabForCategory(tabs, categoryId, activeTabId);
    if (nextTabId) {
      onSelectTab(nextTabId);
    }
  };

  const handleQuickSelect = (tabId: string) => {
    onSelectTab(tabId);
    setIsDrawerOpen(false);
    setSearchQuery('');
  };

  const formatBadge = (badge: number | string | undefined): string | null => {
    if (typeof badge === 'number') {
      if (!Number.isFinite(badge) || badge <= 0) {
        return null;
      }
      return formatLocalizedNumber(badge, language);
    }
    if (typeof badge === 'string' && badge.trim().length > 0) {
      return badge.trim();
    }
    return null;
  };

  return (
    <div
      dir={dir}
      className="sticky top-0 z-30 w-full select-none bg-slate-950/90 backdrop-blur-xl border-b border-white/10 shadow-[0_8px_24px_rgba(2,6,23,0.6)]"
    >
      {/* Compact Sticky Header Row (~52px with 44px touch targets) */}
      <div className="min-h-[52px] py-1 px-3 sm:px-4 flex items-center justify-between gap-2 border-b border-white/10">
        <div className="min-w-0 flex-1 flex flex-col justify-center">
          <h2 className="text-sm sm:text-base font-bold text-slate-50 truncate leading-tight">
            {title}
          </h2>
          {subtitle ? (
            <p className="text-[11px] text-slate-400 truncate leading-tight mt-0.5">
              {subtitle}
            </p>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsDrawerOpen((prev) => !prev)}
            aria-expanded={isDrawerOpen}
            aria-label={pickLocalizedText(
              'همه بخش‌ها و جست‌وجو',
              'All modules & quick search',
              language,
            )}
            title={pickLocalizedText('همه', 'All', language)}
            className={`min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl border flex items-center justify-center transition-all duration-150 cursor-pointer ${
              isDrawerOpen
                ? 'bg-sky-500/25 border-sky-400/70 text-sky-100 shadow-[0_0_12px_rgba(56,189,248,0.3)]'
                : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10 hover:border-white/25'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label={pickLocalizedText('بستن پنجره', 'Close modal', language)}
            title={pickLocalizedText('بستن', 'Close', language)}
            className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-rose-500/25 hover:border-rose-400/60 hover:text-rose-100 flex items-center justify-center transition-all duration-150 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Tier 1: Category Rail (Single Horizontal Row) */}
      <div
        role="tablist"
        aria-label={pickLocalizedText('دسته‌بندی‌ها', 'Categories', language)}
        className="px-3 sm:px-4 py-1.5 flex items-center gap-1.5 overflow-x-auto whitespace-nowrap border-b border-white/5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {availableCategories.map((category) => {
          const isActive = category.id === activeCategory;
          const categoryBadge = getCategoryBadgeTotal(tabs, category.id);
          const categoryHasAlert = getTabsByCategory(tabs, category.id).some(
            (tab) => Boolean(tab.alert),
          );

          return (
            <button
              key={category.id}
              ref={(el) => {
                categoryRefs.current[category.id] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleCategoryClick(category.id)}
              className={`h-8 px-3 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer ${
                isActive
                  ? `bg-gradient-to-r ${category.accentClass} shadow-sm`
                  : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span>
                {pickLocalizedText(category.labelFa, category.labelEn, language)}
              </span>

              {categoryBadge > 0 ? (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {formatLocalizedNumber(categoryBadge, language)}
                </span>
              ) : null}

              {categoryHasAlert ? (
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.9)]"
                />
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Tier 2: Active Category Sub-Tabs (Single Horizontal Row) */}
      <div
        role="tablist"
        aria-label={pickLocalizedText('زیربخش‌ها', 'Sub-tabs', language)}
        className="px-3 sm:px-4 py-1.5 flex items-center gap-1.5 overflow-x-auto whitespace-nowrap bg-slate-900/50 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {activeSubTabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const badgeText = formatBadge(tab.badge);

          return (
            <button
              key={tab.id}
              ref={(el) => {
                subTabRefs.current[tab.id] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectTab(tab.id)}
              className={`h-8 px-3 rounded-full border text-xs font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer ${
                isActive
                  ? 'bg-rose-600/90 border-rose-400/80 text-white shadow-[0_0_12px_rgba(225,29,72,0.4)]'
                  : 'bg-slate-950/60 border-white/10 text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span>
                {pickLocalizedText(tab.labelFa, tab.labelEn, language)}
              </span>

              {badgeText ? (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none ${
                    isActive
                      ? 'bg-black/25 text-white'
                      : 'bg-white/10 text-slate-200'
                  }`}
                >
                  {badgeText}
                </span>
              ) : null}

              {tab.alert ? (
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full ${
                    isActive ? 'bg-amber-200' : 'bg-amber-400'
                  }`}
                />
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Instant Quick-Switcher & Search Overlay */}
      {isDrawerOpen ? (
        <div className="absolute top-full inset-x-0 z-40 max-h-[70vh] overflow-y-auto bg-slate-950/95 backdrop-blur-2xl border-b border-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.85)] p-3 sm:p-4">
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1">
              <Search
                className={`w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                  dir === 'rtl' ? 'right-3' : 'left-3'
                }`}
              />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={pickLocalizedText(
                  'جستوجوی سریع بخشها...',
                  'Quick search modules...',
                  language,
                )}
                className={`w-full h-9 rounded-xl bg-white/5 border border-white/15 text-xs sm:text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400/70 focus:bg-white/[0.08] transition-colors ${
                  dir === 'rtl' ? 'pr-9 pl-8' : 'pl-9 pr-8'
                }`}
              />
              {searchQuery.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={pickLocalizedText(
                    'پاک کردن جست‌وجو',
                    'Clear search',
                    language,
                  )}
                  className={`w-6 h-6 rounded-full text-slate-400 hover:text-white hover:bg-white/10 flex items-center justify-center absolute top-1/2 -translate-y-1/2 cursor-pointer ${
                    dir === 'rtl' ? 'left-1.5' : 'right-1.5'
                  }`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => setIsDrawerOpen(false)}
              className="h-9 px-3 rounded-xl border border-white/15 bg-white/5 text-xs font-medium text-slate-200 hover:bg-white/10 shrink-0 cursor-pointer"
            >
              {pickLocalizedText('بستن', 'Close', language)}
            </button>
          </div>

          {filteredGroups.length === 0 ? (
            <div className="py-8 text-center text-xs sm:text-sm text-slate-400">
              {pickLocalizedText(
                'بخشی با این عبارت یافت نشد.',
                'No matching modules found.',
                language,
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredGroups.map(({ category, tabs: groupTabs }) => (
                <div key={category.id}>
                  <div className="flex items-center justify-between mb-1.5 px-1">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      {pickLocalizedText(
                        category.labelFa,
                        category.labelEn,
                        language,
                      )}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {formatLocalizedNumber(groupTabs.length, language)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {groupTabs.map((tab) => {
                      const isActive = tab.id === activeTabId;
                      const badgeText = formatBadge(tab.badge);
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => handleQuickSelect(tab.id)}
                          className={`px-2.5 py-2 rounded-xl border text-xs font-medium flex items-center justify-between gap-1.5 transition-all cursor-pointer ${
                            dir === 'rtl' ? 'text-right' : 'text-left'
                          } ${
                            isActive
                              ? 'bg-rose-600/85 border-rose-400/80 text-white shadow-sm'
                              : 'bg-white/[0.04] border-white/10 text-slate-200 hover:bg-white/10 hover:border-white/25'
                          }`}
                        >
                          <span className="truncate">
                            {pickLocalizedText(
                              tab.labelFa,
                              tab.labelEn,
                              language,
                            )}
                          </span>

                          <span className="flex items-center gap-1 shrink-0">
                            {badgeText ? (
                              <span className="px-1.5 py-0.5 rounded-full bg-black/30 text-[10px] font-bold leading-none">
                                {badgeText}
                              </span>
                            ) : null}
                            {tab.alert ? (
                              <span
                                aria-hidden="true"
                                className="w-1.5 h-1.5 rounded-full bg-amber-400"
                              />
                            ) : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
};

export default GalaxyModalHeaderNav;
