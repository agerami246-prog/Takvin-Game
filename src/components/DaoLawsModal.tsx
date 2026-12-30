import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crown,
  Dna,
  Globe2,
  Search,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import {
  ALL_DAO_LAWS,
  DAO_BUFF_LABELS,
  DAO_CATEGORY_LABELS,
  DAO_TIER_LABELS,
  TOTAL_DAO_LAWS,
  getLawsByPlanetSeed,
  paginateDaoLaws,
  type DaoAffinityRaceCategory,
  type DaoLaw,
  type DaoLawTier,
} from '../data/daoLaws';
import { ALL_RACES, RACE_CATEGORIES, type RaceCategory } from '../data/raceData';
import { ALL_SEEDS } from '../data/seedData';

export interface DaoLawsModalProps {
  isOpen: boolean;
  onClose: () => void;
  activePlanetName?: string;
  activeSeedIndex?: number;
  playerRaceName?: string;
  playerRaceCategory?: string;
  alliedRaces?: string[];
  comprehendedDaos: Record<string, number>;
  currentWisdom: number;
  onComprehendDao: (daoId: string, cost: number, isBoosted: boolean) => void;
}

type ModalTab = 'planet' | 'race' | 'all';
type TierFilter = DaoLawTier | 'all';

const PAGE_SIZE = 20;
const BASE_COMPREHENSION_STEP = 10;
const BOOSTED_COMPREHENSION_STEP = 20;

const TIER_FILTERS: readonly { id: TierFilter; label: string }[] = [
  { id: 'all', label: 'همه سطوح' },
  { id: 'supreme', label: 'اعظم' },
  { id: 'major', label: 'بزرگ' },
  { id: 'minor', label: 'فرعی' },
];

const KEYWORD_CATEGORY_RULES: readonly {
  category: RaceCategory;
  keywords: readonly string[];
}[] = [
  {
    category: 'علمی-تخیلی',
    keywords: [
      'پلاسما',
      'اندروید',
      'آندروئید',
      'سایبر',
      'سایبورگ',
      'ای ای',
      'آی‌ای',
      'نانو',
      'کوانتوم',
      'تکینگی',
      'بخار',
      'کوکی',
      'مخترع',
      'مهندس',
      'ترابشر',
      'مکانیک',
      'ربات',
      'زیرزمینی',
      'فولاد',
    ],
  },
  {
    category: 'کیهانی',
    keywords: [
      'ستاره',
      'اختری',
      'کهکشان',
      'سحابی',
      'خورشید',
      'افق',
      'خلاء',
      'خلا',
      'اشراق',
      'مدار',
      'گرگومیش',
      'کسوف',
      'اثیر',
    ],
  },
  {
    category: 'اساطیری',
    keywords: [
      'سیکلوپ',
      'سانتور',
      'قنطورس',
      'المپ',
      'تایتان',
      'آسیر',
      'رونی',
      'نیل',
      'مدجای',
      'شغال',
      'کاهن',
      'فرشته',
      'ققنوس',
      'تریتون',
      'اوریکالکوم',
      'راهب',
      'پرانا',
      'خدا',
      'ایزد',
      'والکیری',
      'سیرن',
      'سایرن',
    ],
  },
  {
    category: 'جهش‌یافته',
    keywords: [
      'جهش',
      'گرگ',
      'شببال',
      'ژرفا',
      'دریا',
      'سوسمار',
      'قارچ',
      'گدازه',
      'دیو',
      'خون',
      'حشره',
      'رادیو',
      'دوزیست',
    ],
  },
  {
    category: 'فانتزی',
    keywords: [
      'الف',
      'کوتوله',
      'دورف',
      'پری',
      'جادو',
      'آرکین',
      'کیمیا',
      'گولم',
      'شوالیه',
      'غول',
      'اژدها',
      'انسان',
      'اورک',
      'گابلین',
      'ترول',
      'هابیت',
      'مرجان',
    ],
  },
];

function toAsciiDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

function normalizeText(value: string): string {
  return toAsciiDigits(value)
    .trim()
    .replace(/\u200c/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function normalizeSearchQuery(raw: string): string {
  const converted = toAsciiDigits(raw).trim().toLowerCase();
  if (/^#\d+$/.test(converted)) {
    return converted.slice(1);
  }
  return converted;
}

function clampSeedIndex(index: number): number {
  if (!Number.isFinite(index)) return 0;
  return Math.min(99, Math.max(0, Math.floor(index)));
}

function resolveRaceCategory(input?: string): DaoAffinityRaceCategory | null {
  if (!input) return null;
  const normalized = normalizeText(input);
  if (!normalized) return null;

  for (const cat of RACE_CATEGORIES) {
    if (normalizeText(cat) === normalized) {
      return cat;
    }
  }

  const exactRace = ALL_RACES.find(
    (race) =>
      normalizeText(race.id) === normalized ||
      normalizeText(race.name) === normalized,
  );
  if (exactRace) return exactRace.category;

  const partialRace = ALL_RACES.find((race) => {
    const raceNorm = normalizeText(race.name);
    return raceNorm.includes(normalized) || normalized.includes(raceNorm);
  });
  if (partialRace) return partialRace.category;

  for (const rule of KEYWORD_CATEGORY_RULES) {
    if (rule.keywords.some((kw) => normalized.includes(normalizeText(kw)))) {
      return rule.category;
    }
  }

  return null;
}

function matchesSearchAndTier(
  law: DaoLaw,
  normalizedQuery: string,
  tier: TierFilter,
  originPlanetName: string,
): boolean {
  if (tier !== 'all' && law.tier !== tier) return false;
  if (!normalizedQuery) return true;

  return (
    law.name.toLowerCase().includes(normalizedQuery) ||
    law.description.toLowerCase().includes(normalizedQuery) ||
    law.id.toLowerCase().includes(normalizedQuery) ||
    String(law.number) === normalizedQuery ||
    law.affinityRaceCategory.toLowerCase().includes(normalizedQuery) ||
    originPlanetName.toLowerCase().includes(normalizedQuery)
  );
}

function getTierAccentClass(tier: DaoLawTier): string {
  switch (tier) {
    case 'supreme':
      return 'text-amber-300';
    case 'major':
      return 'text-orange-300';
    case 'minor':
      return 'text-emerald-300';
  }
}

function getCardSurfaceClass(
  tier: DaoLawTier,
  isMastered: boolean,
  isNativeBoosted: boolean,
): string {
  if (isMastered) {
    return 'bg-[#17130b] border-amber-400/45 shadow-[0_0_24px_rgba(251,191,36,0.08)]';
  }
  if (isNativeBoosted) {
    return 'bg-[#0d1921] border-emerald-400/35 hover:border-emerald-400/55';
  }
  if (tier === 'supreme') {
    return 'bg-[#121625] border-amber-400/25 hover:border-amber-400/45';
  }
  if (tier === 'major') {
    return 'bg-[#101421] border-orange-400/20 hover:border-orange-400/35';
  }
  return 'bg-[#0e1320] border-white/10 hover:border-white/20';
}

export const DaoLawsModal: React.FC<DaoLawsModalProps> = ({
  isOpen,
  onClose,
  activePlanetName,
  activeSeedIndex = 0,
  playerRaceName = 'انسان',
  playerRaceCategory = 'فانتزی',
  alliedRaces = [],
  comprehendedDaos,
  currentWisdom,
  onComprehendDao,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>('planet');
  const [searchInput, setSearchInput] = useState('');
  const [selectedTier, setSelectedTier] = useState<TierFilter>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const listContainerRef = useRef<HTMLDivElement | null>(null);

  const safeSeedIndex = clampSeedIndex(activeSeedIndex);
  const resolvedActivePlanetName = useMemo(() => {
    const trimmed = activePlanetName?.trim();
    if (trimmed) return trimmed;
    return ALL_SEEDS[safeSeedIndex]?.name ?? 'سیاره فعلی';
  }, [activePlanetName, safeSeedIndex]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    setCurrentPage(1);
  }, [safeSeedIndex]);

  const planetNameBySeedIndex = useMemo(() => {
    return ALL_SEEDS.map((seed, idx) =>
      idx === safeSeedIndex ? resolvedActivePlanetName : seed.name,
    );
  }, [safeSeedIndex, resolvedActivePlanetName]);

  const raceAffinityInfo = useMemo(() => {
    const playerCategory =
      resolveRaceCategory(playerRaceCategory) ??
      resolveRaceCategory(playerRaceName) ??
      'فانتزی';

    const categoryToRaces = new Map<DaoAffinityRaceCategory, string[]>();
    const addRaceToMap = (cat: DaoAffinityRaceCategory, label: string) => {
      const trimmed = label.trim();
      if (!trimmed) return;
      const existing = categoryToRaces.get(cat) ?? [];
      if (!existing.includes(trimmed)) {
        existing.push(trimmed);
        categoryToRaces.set(cat, existing);
      }
    };

    addRaceToMap(playerCategory, playerRaceName || playerCategory);

    const uniqueAllied = Array.from(
      new Set(alliedRaces.map((r) => r.trim()).filter(Boolean)),
    );

    for (const allied of uniqueAllied) {
      const cat = resolveRaceCategory(allied);
      if (cat) {
        addRaceToMap(cat, allied);
      }
    }

    return {
      playerCategory,
      uniqueAllied,
      activeCategories: new Set<DaoAffinityRaceCategory>(categoryToRaces.keys()),
      categoryToRaces,
    };
  }, [playerRaceCategory, playerRaceName, alliedRaces]);

  const nativePlanetLaws = useMemo(
    () => getLawsByPlanetSeed(safeSeedIndex),
    [safeSeedIndex],
  );

  const raceAlignedLaws = useMemo(
    () =>
      ALL_DAO_LAWS.filter((law) =>
        raceAffinityInfo.activeCategories.has(law.affinityRaceCategory),
      ),
    [raceAffinityInfo],
  );

  const normalizedQuery = useMemo(
    () => normalizeSearchQuery(searchInput),
    [searchInput],
  );

  const filteredLaws = useMemo(() => {
    const sourceLaws =
      activeTab === 'planet'
        ? nativePlanetLaws
        : activeTab === 'race'
          ? raceAlignedLaws
          : ALL_DAO_LAWS;

    if (!normalizedQuery && selectedTier === 'all') {
      return sourceLaws;
    }

    return sourceLaws.filter((law) => {
      const planetLabel =
        planetNameBySeedIndex[law.originSeedIndex] ?? 'سیاره ناشناخته';
      return matchesSearchAndTier(law, normalizedQuery, selectedTier, planetLabel);
    });
  }, [
    activeTab,
    nativePlanetLaws,
    raceAlignedLaws,
    normalizedQuery,
    selectedTier,
    planetNameBySeedIndex,
  ]);

  const paginatedResult = useMemo(() => {
    if (activeTab === 'planet') {
      return {
        items: filteredLaws,
        total: filteredLaws.length,
        page: 1,
        pageSize: Math.max(1, filteredLaws.length),
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
      };
    }
    return paginateDaoLaws(filteredLaws, currentPage, PAGE_SIZE);
  }, [activeTab, filteredLaws, currentPage]);

  const { masteredCount, inProgressCount } = useMemo(() => {
    let mastered = 0;
    let inProgress = 0;
    for (const value of Object.values(comprehendedDaos)) {
      if (typeof value !== 'number' || !Number.isFinite(value)) continue;
      if (value >= 100) {
        mastered += 1;
      } else if (value > 0) {
        inProgress += 1;
      }
    }
    return { masteredCount: mastered, inProgressCount: inProgress };
  }, [comprehendedDaos]);

  const safeWisdom = Math.max(0, Math.floor(currentWisdom));

  const handleTabChange = (tab: ModalTab) => {
    setActiveTab(tab);
    setCurrentPage(1);
    listContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    setCurrentPage(1);
  };

  const handleTierChange = (tier: TierFilter) => {
    setSelectedTier(tier);
    setCurrentPage(1);
    listContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.min(
      Math.max(1, nextPage),
      paginatedResult.totalPages,
    );
    setCurrentPage(clamped);
    listContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setSelectedTier('all');
    setCurrentPage(1);
  };

  if (!isOpen) return null;

  const mainTabs: readonly {
    id: ModalTab;
    label: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'planet',
      label: 'قوانین بومی این سیاره 🌍 (۳۰ قانون)',
      icon: <Globe2 className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'race',
      label: 'قوانین نژاد ما و متحدان 🧬',
      icon: <Dna className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'all',
      label: 'کل ۳,۰۰۰ قانون هستی 🌌',
      icon: <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />,
    },
  ];

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dao-laws-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl h-[94dvh] sm:h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#090d17] border-t sm:border border-white/12 shadow-[0_28px_80px_rgba(0,0,0,0.9)] overflow-hidden text-right text-slate-100"
      >
        <header className="shrink-0 px-4 sm:px-6 pt-3.5 pb-3 border-b border-white/10 bg-[#0d1220]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2
                id="dao-laws-modal-title"
                className="text-base sm:text-xl font-black text-amber-100 tracking-tight [text-wrap:balance]"
              >
                تالار ۳,۰۰۰ قانون دائو
              </h2>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-[13px] text-slate-300 tabular-nums">
                <span className="font-bold text-cyan-200">
                  درک‌شده: {masteredCount.toLocaleString('fa-IR')} /{' '}
                  {TOTAL_DAO_LAWS.toLocaleString('fa-IR')} قانون
                </span>
                {inProgressCount > 0 && (
                  <>
                    <span className="text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-slate-400">
                      در حال پژوهش: {inProgressCount.toLocaleString('fa-IR')}
                    </span>
                  </>
                )}
                <span className="text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                  <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>خرد فعلی: {safeWisdom.toLocaleString('fa-IR')}</span>
                </span>
                <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
                  ·
                </span>
                <span className="text-emerald-300 font-semibold hidden sm:inline">
                  سیاره فعال: {resolvedActivePlanetName}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="بستن تالار قوانین دائو"
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl bg-white/5 hover:bg-white/12 border border-white/10 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <nav
            role="tablist"
            aria-label="دسته‌بندی تالار قوانین دائو"
            className="mt-3 flex items-center gap-1.5 p-1 rounded-xl bg-[#070a12] border border-white/10 overflow-x-auto no-scrollbar"
          >
            {mainTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleTabChange(tab.id)}
                  className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                    active
                      ? 'bg-amber-400 text-slate-950 shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-2.5 flex flex-col lg:flex-row lg:items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder={
                  activeTab === 'all'
                    ? 'جستجوی زنده بر اساس نام یا شماره قانون (۱ تا ۳۰۰۰)...'
                    : 'جستجو بر اساس نام یا شماره قانون در این بخش...'
                }
                aria-label="جستجوی قانون دائو بر اساس نام یا شماره"
                className="w-full min-h-[44px] pr-10 pl-10 py-2 rounded-xl bg-[#070a12] border border-white/12 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-300/60 focus:ring-1 focus:ring-amber-300/40 transition-colors"
              />
              {searchInput.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleSearchChange('')}
                  aria-label="پاک کردن عبارت جستجو"
                  className="absolute left-1 top-1/2 -translate-y-1/2 w-10 h-10 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <div
              role="group"
              aria-label="فیلتر سطح قوانین"
              className="flex items-center gap-1 p-1 rounded-xl bg-[#070a12] border border-white/10 overflow-x-auto no-scrollbar shrink-0"
            >
              {TIER_FILTERS.map((tierOpt) => {
                const active = selectedTier === tierOpt.id;
                return (
                  <button
                    key={tierOpt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleTierChange(tierOpt.id)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                      active
                        ? 'bg-slate-100 text-slate-950'
                        : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    {tierOpt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </header>

        <div
          ref={listContainerRef}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 sm:p-5 space-y-3.5"
        >
          {activeTab === 'planet' && (
            <div className="rounded-xl bg-[#0e1922] border border-emerald-400/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-200">
                <span className="font-bold text-emerald-300">
                  هسته {resolvedActivePlanetName}
                </span>
                <span className="text-slate-500" aria-hidden="true">
                  ·
                </span>
                <span>
                  {nativePlanetLaws.length.toLocaleString('fa-IR')} قانون اختصاصی سیاره
                </span>
              </div>
              <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
                <Zap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>درک ۲ برابر سریع‌تر (+۲۰٪ در هر بار)</span>
              </span>
            </div>
          )}

          {activeTab === 'race' && (
            <div className="rounded-xl bg-[#121426] border border-violet-400/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-200">
                <span className="font-bold text-amber-300">
                  نژاد اصلی: {playerRaceName} ({raceAffinityInfo.playerCategory})
                </span>
                {raceAffinityInfo.uniqueAllied.length > 0 && (
                  <>
                    <span className="text-slate-500" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-violet-200">
                      متحدان: {raceAffinityInfo.uniqueAllied.join('، ')}
                    </span>
                  </>
                )}
              </div>
              <span className="font-bold text-amber-200">
                استعداد ذاتی نژاد ✨ ({raceAlignedLaws.length.toLocaleString('fa-IR')} قانون)
              </span>
            </div>
          )}

          {paginatedResult.items.length === 0 ? (
            <div className="min-h-[240px] flex flex-col items-center justify-center text-center px-4 py-10">
              <p className="text-sm sm:text-base font-bold text-slate-200">
                قانونی مطابق با جستجوی شما یافت نشد.
              </p>
              <p className="mt-1.5 text-xs text-slate-400 max-w-md leading-relaxed">
                شماره‌ای بین ۱ تا ۳۰۰۰ یا بخشی از نام قانون را وارد کنید و در صورت نیاز فیلتر سطح را روی «همه سطوح» بگذارید.
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-4 min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-400 text-slate-950 text-xs sm:text-sm font-bold hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer"
              >
                پاک‌سازی جستجو و فیلتر
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-3.5">
              {paginatedResult.items.map((law) => {
                const originPlanetName =
                  planetNameBySeedIndex[law.originSeedIndex] ?? 'سیاره ناشناخته';
                const isNativeToActivePlanet =
                  law.originSeedIndex === safeSeedIndex;
                const matchedRaces =
                  raceAffinityInfo.categoryToRaces.get(law.affinityRaceCategory) ??
                  [];
                const hasInnateAffinity = matchedRaces.length > 0;

                return (
                  <DaoLawCard
                    key={law.id}
                    law={law}
                    originPlanetName={originPlanetName}
                    isNativeToActivePlanet={isNativeToActivePlanet}
                    hasInnateAffinity={hasInnateAffinity}
                    matchedRaceLabels={matchedRaces}
                    comprehensionPct={comprehendedDaos[law.id] ?? 0}
                    currentWisdom={safeWisdom}
                    onComprehendDao={onComprehendDao}
                  />
                );
              })}
            </div>
          )}
        </div>

        <footer className="shrink-0 px-4 sm:px-6 py-2.5 sm:py-3 border-t border-white/10 bg-[#0d1220] flex items-center justify-between gap-2">
          {activeTab === 'planet' ? (
            <div className="w-full flex items-center justify-between gap-2 text-xs sm:text-sm tabular-nums">
              <span className="font-bold text-slate-200 truncate">
                قوانین بومی {resolvedActivePlanetName}
              </span>
              <span className="text-slate-400 whitespace-nowrap shrink-0">
                نمایش {paginatedResult.total.toLocaleString('fa-IR')} از{' '}
                {nativePlanetLaws.length.toLocaleString('fa-IR')} قانون
              </span>
            </div>
          ) : (
            <>
              <button
                type="button"
                disabled={!paginatedResult.hasPrevPage}
                onClick={() => handlePageChange(paginatedResult.page - 1)}
                className={`min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                  paginatedResult.hasPrevPage
                    ? 'bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-slate-100 cursor-pointer active:scale-[0.98]'
                    : 'bg-white/[0.02] border-white/8 text-slate-600 cursor-not-allowed'
                }`}
              >
                <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>صفحه قبل</span>
              </button>

              <div className="text-center tabular-nums min-w-0">
                <div className="text-xs sm:text-sm font-bold text-slate-200 truncate">
                  صفحه {paginatedResult.page.toLocaleString('fa-IR')} از{' '}
                  {paginatedResult.totalPages.toLocaleString('fa-IR')}
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {paginatedResult.total.toLocaleString('fa-IR')} قانون منطبق (۲۰ مورد در صفحه)
                </div>
              </div>

              <button
                type="button"
                disabled={!paginatedResult.hasNextPage}
                onClick={() => handlePageChange(paginatedResult.page + 1)}
                className={`min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                  paginatedResult.hasNextPage
                    ? 'bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-slate-100 cursor-pointer active:scale-[0.98]'
                    : 'bg-white/[0.02] border-white/8 text-slate-600 cursor-not-allowed'
                }`}
              >
                <span>صفحه بعد</span>
                <ChevronLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
};

interface DaoLawCardProps {
  law: DaoLaw;
  originPlanetName: string;
  isNativeToActivePlanet: boolean;
  hasInnateAffinity: boolean;
  matchedRaceLabels: readonly string[];
  comprehensionPct: number;
  currentWisdom: number;
  onComprehendDao: (daoId: string, cost: number, isBoosted: boolean) => void;
}

const DaoLawCard: React.FC<DaoLawCardProps> = React.memo(
  ({
    law,
    originPlanetName,
    isNativeToActivePlanet,
    hasInnateAffinity,
    matchedRaceLabels,
    comprehensionPct,
    currentWisdom,
    onComprehendDao,
  }) => {
    const clampedPct = Math.min(
      100,
      Math.max(
        0,
        Math.floor(Number.isFinite(comprehensionPct) ? comprehensionPct : 0),
      ),
    );
    const isMastered = clampedPct >= 100;
    const cost = law.wisdomCostPerLevel;
    const canAfford = currentWisdom >= cost;
    const step = isNativeToActivePlanet
      ? BOOSTED_COMPREHENSION_STEP
      : BASE_COMPREHENSION_STEP;

    const buffLabel = DAO_BUFF_LABELS[law.buffType];
    const tierLabel = DAO_TIER_LABELS[law.tier];
    const categoryLabel = DAO_CATEGORY_LABELS[law.category];

    return (
      <article
        className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-colors ${getCardSurfaceClass(
          law.tier,
          isMastered,
          isNativeToActivePlanet,
        )}`}
      >
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 min-w-0 truncate">
              <span
                className={`font-bold whitespace-nowrap ${getTierAccentClass(law.tier)}`}
              >
                {tierLabel}
              </span>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-400 truncate">{categoryLabel}</span>
            </div>

            <span
              dir="ltr"
              className="font-mono text-xs font-bold text-slate-300 tabular-nums shrink-0"
            >
              #{law.number}
            </span>
          </div>

          <h3 className="text-sm sm:text-base font-extrabold text-white leading-snug">
            {law.name}
          </h3>

          <p className="text-xs text-slate-300/90 leading-relaxed line-clamp-2">
            {law.description}
          </p>

          <div className="pt-2 border-t border-white/6 space-y-1 text-[11px] sm:text-xs">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-slate-300">
              <span className="text-slate-400">سیاره:</span>
              <span
                className={
                  isNativeToActivePlanet
                    ? 'font-bold text-emerald-300'
                    : 'font-semibold text-slate-200'
                }
              >
                {originPlanetName}
              </span>
              {isNativeToActivePlanet && (
                <>
                  <span className="text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-bold text-emerald-300">
                    بومی (۲× سرعت)
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-slate-300">
              <span className="text-slate-400">همسو با نژاد:</span>
              <span className="font-semibold text-slate-200">
                {law.affinityRaceCategory}
              </span>
              {hasInnateAffinity && (
                <>
                  <span className="text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-bold text-amber-300">
                    استعداد ذاتی نژاد ✨
                    {matchedRaceLabels.length > 0 &&
                      ` (${matchedRaceLabels.slice(0, 2).join('، ')})`}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
            <span className="text-slate-300 font-medium">
              پاداش:{' '}
              <strong className="text-emerald-300">
                +{law.buffValue.toLocaleString('fa-IR')}٪ {buffLabel}
              </strong>
            </span>
            <span
              className={`font-bold ${
                isMastered
                  ? 'text-amber-300'
                  : isNativeToActivePlanet
                    ? 'text-emerald-300'
                    : 'text-cyan-200'
              }`}
            >
              {clampedPct.toLocaleString('fa-IR')}٪
            </span>
          </div>

          <div
            role="progressbar"
            aria-label={`درصد درک ${law.name}`}
            aria-valuenow={clampedPct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2.5 w-full rounded-full bg-[#060911] border border-white/10 overflow-hidden"
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isMastered
                  ? 'bg-gradient-to-l from-amber-300 via-amber-400 to-yellow-500'
                  : isNativeToActivePlanet
                    ? 'bg-gradient-to-l from-emerald-300 via-emerald-400 to-teal-400'
                    : 'bg-gradient-to-l from-cyan-400 to-sky-400'
              }`}
              style={{ width: `${clampedPct}%` }}
            />
          </div>
        </div>

        <div className="pt-2.5 border-t border-white/8 flex items-center justify-between gap-2">
          {isMastered ? (
            <div className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-amber-400/15 border border-amber-400/45 text-amber-200 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2">
              <Crown className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
              <span>حک‌شده در هسته تمدن 👑</span>
            </div>
          ) : (
            <button
              type="button"
              disabled={!canAfford}
              onClick={() => onComprehendDao(law.id, cost, isNativeToActivePlanet)}
              className={`w-full min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-between gap-2 transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                canAfford
                  ? isNativeToActivePlanet
                    ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950 shadow-md shadow-emerald-500/15 active:scale-[0.98] cursor-pointer'
                    : 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-md shadow-amber-500/15 active:scale-[0.98] cursor-pointer'
                  : 'bg-white/[0.04] border border-white/10 text-slate-400 cursor-not-allowed'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                {isNativeToActivePlanet ? (
                  <Zap className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>
                  درک قانون (+{step.toLocaleString('fa-IR')}٪
                  {isNativeToActivePlanet ? ' · ۲×' : ''})
                </span>
              </span>

              <span
                className={`text-xs font-bold tabular-nums ${
                  canAfford ? 'text-slate-900' : 'text-rose-300/90'
                }`}
              >
                {cost.toLocaleString('fa-IR')} خرد
              </span>
            </button>
          )}
        </div>
      </article>
    );
  },
);

DaoLawCard.displayName = 'DaoLawCard';

export default DaoLawsModal;
