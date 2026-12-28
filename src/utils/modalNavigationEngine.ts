export type NavCategoryId =
  | 'galaxy_fleet'
  | 'empire_economy'
  | 'combat_secrets'
  | 'evolution_climate'
  | 'cosmos_crisis'
  | 'online_studio'
  | 'system_settings';

export interface NavCategorySpec {
  id: NavCategoryId;
  labelFa: string;
  labelEn: string;
  accentClass: string;
}

export interface ModalNavTabItem {
  id: string;
  category: NavCategoryId;
  labelFa: string;
  labelEn: string;
  badge?: number | string;
  alert?: boolean;
}

export interface GroupedNavCategory {
  category: NavCategorySpec;
  tabs: ModalNavTabItem[];
}

export const NAV_CATEGORIES: NavCategorySpec[] = [
  {
    id: 'galaxy_fleet',
    labelFa: 'کهکشان و ناوگان',
    labelEn: 'Galaxy & Fleet',
    accentClass: 'from-sky-500/30 to-cyan-500/20 border-sky-400/70 text-sky-100 shadow-sky-500/25',
  },
  {
    id: 'empire_economy',
    labelFa: 'اقتصاد و امپراتوری',
    labelEn: 'Empire & Economy',
    accentClass: 'from-amber-500/30 to-yellow-500/20 border-amber-400/70 text-amber-100 shadow-amber-500/25',
  },
  {
    id: 'combat_secrets',
    labelFa: 'نبرد و اسرار',
    labelEn: 'Combat & Secrets',
    accentClass: 'from-rose-500/30 to-red-500/20 border-rose-400/70 text-rose-100 shadow-rose-500/25',
  },
  {
    id: 'evolution_climate',
    labelFa: 'آزمایشگاه و تکامل',
    labelEn: 'Lab & Evolution',
    accentClass: 'from-emerald-500/30 to-teal-500/20 border-emerald-400/70 text-emerald-100 shadow-emerald-500/25',
  },
  {
    id: 'cosmos_crisis',
    labelFa: 'کیهان و بحران',
    labelEn: 'Cosmos & Crisis',
    accentClass: 'from-violet-500/30 to-fuchsia-500/20 border-violet-400/70 text-violet-100 shadow-violet-500/25',
  },
  {
    id: 'online_studio',
    labelFa: 'آنلاین و استودیو',
    labelEn: 'Online & Studio',
    accentClass: 'from-indigo-500/30 to-blue-500/20 border-indigo-400/70 text-indigo-100 shadow-indigo-500/25',
  },
  {
    id: 'system_settings',
    labelFa: 'سیستم و تنظیمات',
    labelEn: 'System & Settings',
    accentClass: 'from-slate-400/30 to-zinc-500/20 border-slate-300/60 text-slate-100 shadow-slate-400/20',
  },
];

const VALID_CATEGORY_IDS = new Set<NavCategoryId>(
  NAV_CATEGORIES.map((category) => category.id),
);

function isValidTab(tab: unknown): tab is ModalNavTabItem {
  if (!tab || typeof tab !== 'object') {
    return false;
  }
  const candidate = tab as Partial<ModalNavTabItem>;
  return (
    typeof candidate.id === 'string' &&
    candidate.id.length > 0 &&
    typeof candidate.category === 'string' &&
    VALID_CATEGORY_IDS.has(candidate.category as NavCategoryId)
  );
}

function sanitizeTabs(tabs: ModalNavTabItem[] | null | undefined): ModalNavTabItem[] {
  if (!Array.isArray(tabs) || tabs.length === 0) {
    return [];
  }
  return tabs.filter(isValidTab);
}

/**
 * Returns only categories from NAV_CATEGORIES that have at least 1 tab,
 * preserving canonical priority order.
 */
export function getAvailableCategories(tabs: ModalNavTabItem[]): NavCategorySpec[] {
  const safeTabs = sanitizeTabs(tabs);
  if (safeTabs.length === 0) {
    return [];
  }

  const presentCategories = new Set<NavCategoryId>();
  for (const tab of safeTabs) {
    presentCategories.add(tab.category);
  }

  return NAV_CATEGORIES.filter((category) => presentCategories.has(category.id));
}

/**
 * Returns tabs belonging to the specified category.
 */
export function getTabsByCategory(
  tabs: ModalNavTabItem[],
  category: NavCategoryId,
): ModalNavTabItem[] {
  if (typeof category !== 'string' || !VALID_CATEGORY_IDS.has(category)) {
    return [];
  }
  const safeTabs = sanitizeTabs(tabs);
  return safeTabs.filter((tab) => tab.category === category);
}

/**
 * Finds the category of activeTabId, safely falling back to the first tab's category
 * or 'galaxy_fleet' if no valid tabs exist.
 */
export function resolveCategoryForTab(
  tabs: ModalNavTabItem[],
  activeTabId: string,
): NavCategoryId {
  const safeTabs = sanitizeTabs(tabs);
  if (safeTabs.length === 0) {
    return 'galaxy_fleet';
  }

  if (typeof activeTabId === 'string' && activeTabId.length > 0) {
    const matched = safeTabs.find((tab) => tab.id === activeTabId);
    if (matched) {
      return matched.category;
    }
  }

  return safeTabs[0].category;
}

/**
 * Keeps currentTabId if it already belongs to category; otherwise returns the
 * first tab ID inside category (or null if the category has no tabs).
 */
export function getNextTabForCategory(
  tabs: ModalNavTabItem[],
  category: NavCategoryId,
  currentTabId: string,
): string | null {
  const categoryTabs = getTabsByCategory(tabs, category);
  if (categoryTabs.length === 0) {
    return null;
  }

  if (
    typeof currentTabId === 'string' &&
    currentTabId.length > 0 &&
    categoryTabs.some((tab) => tab.id === currentTabId)
  ) {
    return currentTabId;
  }

  return categoryTabs[0].id;
}

/**
 * Trims and lowercases query; returns all valid tabs when empty, otherwise matches
 * against labelFa, labelEn, or id (case-insensitive).
 */
export function filterNavTabs(
  tabs: ModalNavTabItem[],
  query: string,
): ModalNavTabItem[] {
  const safeTabs = sanitizeTabs(tabs);
  if (safeTabs.length === 0) {
    return [];
  }

  const normalizedQuery =
    typeof query === 'string' ? query.trim().toLowerCase() : '';
  if (!normalizedQuery) {
    return safeTabs;
  }

  return safeTabs.filter((tab) => {
    const fa = typeof tab.labelFa === 'string' ? tab.labelFa.toLowerCase() : '';
    const en = typeof tab.labelEn === 'string' ? tab.labelEn.toLowerCase() : '';
    const id = tab.id.toLowerCase();
    return (
      fa.includes(normalizedQuery) ||
      en.includes(normalizedQuery) ||
      id.includes(normalizedQuery)
    );
  });
}

/**
 * Sums finite positive numeric badge values across tabs in the given category,
 * safely ignoring NaN, Infinity, non-positive numbers, and string badges.
 */
export function getCategoryBadgeTotal(
  tabs: ModalNavTabItem[],
  category: NavCategoryId,
): number {
  const categoryTabs = getTabsByCategory(tabs, category);
  if (categoryTabs.length === 0) {
    return 0;
  }

  let total = 0;
  for (const tab of categoryTabs) {
    if (
      typeof tab.badge === 'number' &&
      Number.isFinite(tab.badge) &&
      tab.badge > 0
    ) {
      total += tab.badge;
    }
  }
  return total;
}

/**
 * Groups tabs cleanly under their available categories in canonical order.
 */
export function groupTabsByCategory(
  tabs: ModalNavTabItem[],
): GroupedNavCategory[] {
  const safeTabs = sanitizeTabs(tabs);
  if (safeTabs.length === 0) {
    return [];
  }

  const available = getAvailableCategories(safeTabs);
  return available
    .map((category) => ({
      category,
      tabs: getTabsByCategory(safeTabs, category.id),
    }))
    .filter((group) => group.tabs.length > 0);
}
