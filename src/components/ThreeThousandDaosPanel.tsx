import React, { useMemo, useState } from 'react';
import {
  formatLocalizedNumber,
  getLanguageDirection,
  pickLocalizedText,
  type AppLanguage,
} from '../utils/i18nEngine';
import {
  MAX_ACTIVE_PLANET_LAWS,
  SUPREME_DAO_PILLARS,
  evaluateThreeThousandDaosSummary,
  getDaoLawById,
  queryDaoLawsPage,
  type DaoGeometryArchetype,
  type DaoTier,
  type SupremeDaoPillarId,
  type ThreeThousandDaosState,
} from '../utils/threeThousandDaosEngine';

export interface ThreeThousandDaosPanelProps {
  daosState: ThreeThousandDaosState;
  language?: AppLanguage;
  onComprehendLaw: (lawId: number, insightCost: number) => void;
  onTogglePlanetLaw: (lawId: number) => void;
  onEquipAvatarLaw: (lawId: number | null) => void;
}

const DEFAULT_COMPREHEND_COST = 30;
const PAGE_SIZE = 12;

const GEOMETRY_LABELS: Record<DaoGeometryArchetype, { fa: string; en: string }> = {
  clockwork_rings: { fa: 'حلقه‌های ساعتی', en: 'Clockwork Rings' },
  spatial_rifts: { fa: 'شکاف‌های فضایی', en: 'Spatial Rifts' },
  crystal_tree: { fa: 'درخت بلورین', en: 'Crystal Tree' },
  eclipse_monolith: { fa: 'تک‌سنگ کسوف', en: 'Eclipse Monolith' },
  solar_crown: { fa: 'تاج خورشیدی', en: 'Solar Crown' },
  lightning_arcs: { fa: 'قوس‌های صاعقه', en: 'Lightning Arcs' },
  floating_megaliths: { fa: 'خرسنگ معلق', en: 'Floating Megaliths' },
  orbiting_blades: { fa: 'تیغه‌های مداری', en: 'Orbiting Blades' },
  fate_threads: { fa: 'رشته‌های تقدیر', en: 'Fate Threads' },
  karma_yinyang: { fa: 'مدار یین‌یانگ', en: 'Karma Yin-Yang' },
  soul_lotus: { fa: 'نیلوفر روحانی', en: 'Soul Lotus' },
  chaos_singularity: { fa: 'تکینگی آشوب', en: 'Chaos Singularity' },
};

const TIER_OPTIONS: ReadonlyArray<{
  value: DaoTier | 'all';
  labelFa: string;
  labelEn: string;
}> = [
  { value: 'all', labelFa: 'همه', labelEn: 'All' },
  { value: 'supreme', labelFa: '۱۲ برتر', labelEn: '12 Supreme' },
  { value: 'great', labelFa: 'بزرگ', labelEn: 'Great' },
  { value: 'lesser', labelFa: 'فرعی', labelEn: 'Lesser' },
];

export const ThreeThousandDaosPanel: React.FC<ThreeThousandDaosPanelProps> = ({
  daosState,
  language = 'fa',
  onComprehendLaw,
  onTogglePlanetLaw,
  onEquipAvatarLaw,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTier, setSelectedTier] = useState<DaoTier | 'all'>('all');
  const [selectedPillar, setSelectedPillar] = useState<SupremeDaoPillarId | 'all'>('all');
  const [currentPage, setCurrentPage] = useState(1);

  const dir = getLanguageDirection(language);
  const summary = useMemo(() => evaluateThreeThousandDaosSummary(daosState), [daosState]);

  const activeHeroLaw = useMemo(
    () => (daosState.heroAvatarLawId !== null ? getDaoLawById(daosState.heroAvatarLawId) : null),
    [daosState.heroAvatarLawId],
  );

  const pageResult = useMemo(
    () =>
      queryDaoLawsPage({
        page: currentPage,
        pageSize: PAGE_SIZE,
        pillar: selectedPillar,
        tier: selectedTier,
        search: searchQuery,
      }),
    [currentPage, selectedPillar, selectedTier, searchQuery],
  );

  const activePlanetSet = useMemo(
    () => new Set(daosState.activePlanetLawIds),
    [daosState.activePlanetLawIds],
  );

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setCurrentPage(1);
  };

  const handleTierSelect = (tier: DaoTier | 'all') => {
    setSelectedTier(tier);
    setCurrentPage(1);
  };

  const handlePillarSelect = (pillar: SupremeDaoPillarId | 'all') => {
    setSelectedPillar(pillar);
    setCurrentPage(1);
  };

  const safeInsight = Number.isFinite(daosState.daoInsightPoints)
    ? Math.max(0, Math.floor(daosState.daoInsightPoints))
    : 0;

  return (
    <section
      dir={dir}
      className="w-full rounded-2xl border border-indigo-500/30 bg-slate-950/90 text-slate-100 shadow-2xl backdrop-blur-md"
    >
      {/* Header: 3,000 Great Daos Summary & Active Hero Living Manifestation */}
      <div className="border-b border-slate-800/80 bg-gradient-to-br from-indigo-950/70 via-slate-950 to-slate-900/90 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold tracking-tight text-amber-300 sm:text-xl">
                {pickLocalizedText('سه هزار دائوی بزرگ', 'The 3,000 Great Daos', language)}
              </h2>
              <span className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-200">
                {pickLocalizedText(summary.realmTitleFa, summary.realmTitleEn, language)}
              </span>
            </div>
            <p className="text-xs text-slate-300/90 sm:text-sm">
              {pickLocalizedText(
                '۱۲ ستون برتر و ۳۰۰۰ طرح هندسی سه‌بعدی برای تجلی روی سیاره و بیداری مظهر قهرمان',
                '12 Supreme Pillars & 3,000 procedural 3D blueprints for planetary manifestation and Hero Avatars',
                language,
              )}
            </p>
          </div>

          {/* Active Hero Living Manifestation Badge */}
          <div className="flex items-center gap-2.5 rounded-xl border border-violet-500/40 bg-violet-950/50 px-3 py-2">
            <span
              className="h-4 w-4 shrink-0 rounded-full border border-white/30 shadow-sm"
              style={{
                background: activeHeroLaw
                  ? `linear-gradient(135deg, ${activeHeroLaw.visualDna.primaryHex}, ${activeHeroLaw.visualDna.secondaryHex})`
                  : '#334155',
              }}
            />
            <div className="min-w-0">
              <div className="text-[10px] font-medium uppercase tracking-wider text-violet-300">
                {pickLocalizedText('مظهر فعال قهرمان', 'Active Hero Manifestation', language)}
              </div>
              <div className="truncate text-xs font-semibold text-white">
                {pickLocalizedText(
                  summary.heroAvatarLawNameFa,
                  summary.heroAvatarLawNameEn,
                  language,
                )}
              </div>
            </div>
            {activeHeroLaw && (
              <button
                type="button"
                onClick={() => onEquipAvatarLaw(null)}
                className="rounded-lg border border-slate-600/70 bg-slate-900/80 px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:border-rose-400/60 hover:text-rose-200"
              >
                {pickLocalizedText('برداشتن', 'Unequip', language)}
              </button>
            )}
          </div>
        </div>

        {/* Stat Cards */}
        <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
          <div className="rounded-xl border border-cyan-500/25 bg-slate-900/75 px-3 py-2">
            <div className="text-[11px] text-slate-400">
              {pickLocalizedText('بینش دائو', 'Dao Insight', language)}
            </div>
            <div className="mt-0.5 text-base font-bold text-cyan-300 sm:text-lg">
              {formatLocalizedNumber(safeInsight, language)}
            </div>
          </div>

          <div className="rounded-xl border border-emerald-500/25 bg-slate-900/75 px-3 py-2">
            <div className="text-[11px] text-slate-400">
              {pickLocalizedText('کشف‌شده', 'Discovered', language)}
            </div>
            <div className="mt-0.5 text-base font-bold text-emerald-300 sm:text-lg">
              {formatLocalizedNumber(summary.discoveredCount, language)} /{' '}
              {formatLocalizedNumber(summary.totalCatalogCount, language)}
            </div>
          </div>

          <div className="rounded-xl border border-amber-500/25 bg-slate-900/75 px-3 py-2">
            <div className="text-[11px] text-slate-400">
              {pickLocalizedText('تجلی ۳D سیاره', 'Active 3D Planet Laws', language)}
            </div>
            <div className="mt-0.5 text-base font-bold text-amber-300 sm:text-lg">
              {formatLocalizedNumber(summary.activePlanetLawsCount, language)} /{' '}
              {formatLocalizedNumber(MAX_ACTIVE_PLANET_LAWS, language)}
            </div>
          </div>
        </div>
      </div>

      {/* 12-Pillar Filter & Search Bar */}
      <div className="space-y-3 border-b border-slate-800/80 bg-slate-900/50 p-4">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder={pickLocalizedText(
                'جستجو با نام قانون یا شماره ۱ تا ۳۰۰۰...',
                'Search by law name or #1–3000...',
                language,
              )}
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/90 px-3.5 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none transition focus:border-indigo-400 sm:text-sm"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => handleSearchChange('')}
                className="absolute top-1/2 -translate-y-1/2 rounded px-1.5 py-0.5 text-xs text-slate-400 hover:text-white ltr:right-2 rtl:left-2"
                aria-label={pickLocalizedText('پاک کردن جستجو', 'Clear search', language)}
              >
                ×
              </button>
            )}
          </div>

          {/* Tier Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {TIER_OPTIONS.map((tierOpt) => {
              const active = selectedTier === tierOpt.value;
              return (
                <button
                  key={tierOpt.value}
                  type="button"
                  onClick={() => handleTierSelect(tierOpt.value)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                      : 'border-slate-700/70 bg-slate-900/70 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {pickLocalizedText(tierOpt.labelFa, tierOpt.labelEn, language)}
                </button>
              );
            })}
          </div>
        </div>

        {/* All 12 Supreme Dao Pillars Filter Row */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => handlePillarSelect('all')}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
              selectedPillar === 'all'
                ? 'border-indigo-400 bg-indigo-500/25 text-indigo-100'
                : 'border-slate-700/70 bg-slate-950/60 text-slate-400 hover:border-slate-600 hover:text-slate-200'
            }`}
          >
            {pickLocalizedText('همه ۱۲ ستون', 'All 12 Pillars', language)}
          </button>

          {SUPREME_DAO_PILLARS.map((pillar) => {
            const active = selectedPillar === pillar.id;
            return (
              <button
                key={pillar.id}
                type="button"
                onClick={() => handlePillarSelect(pillar.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                  active
                    ? 'border-white/50 bg-slate-800 text-white shadow-sm'
                    : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-600'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: pillar.primaryHex }}
                />
                <span>{pickLocalizedText(pillar.nameFa, pillar.nameEn, language)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Paginated 3,000-Law 3D DNA Grid */}
      <div className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>
            {pickLocalizedText(
              `نمایش ${formatLocalizedNumber(pageResult.items.length, language)} از ${formatLocalizedNumber(pageResult.totalMatched, language)} قانون منطبق`,
              `Showing ${formatLocalizedNumber(pageResult.items.length, language)} of ${formatLocalizedNumber(pageResult.totalMatched, language)} matching laws`,
              language,
            )}
          </span>
          <span>
            {pickLocalizedText(
              `صفحه ${formatLocalizedNumber(pageResult.page, language)} از ${formatLocalizedNumber(pageResult.totalPages, language)}`,
              `Page ${formatLocalizedNumber(pageResult.page, language)} of ${formatLocalizedNumber(pageResult.totalPages, language)}`,
              language,
            )}
          </span>
        </div>

        {pageResult.items.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 py-10 text-center text-sm text-slate-400">
            {pickLocalizedText(
              'هیچ قانونی با فیلتر انتخاب‌شده یافت نشد.',
              'No Dao laws match your current filters.',
              language,
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {pageResult.items.map((law) => {
              const record = daosState.comprehensionRecords[law.id];
              const isDiscovered = Boolean(record);
              const comprehension = record ? record.comprehensionPercent : 0;
              const isAvatarManifested = Boolean(record?.isAvatarManifested);
              const isActiveOnPlanet = activePlanetSet.has(law.id);
              const isEquippedHeroAvatar = daosState.heroAvatarLawId === law.id;
              const canComprehend =
                !isAvatarManifested && safeInsight >= DEFAULT_COMPREHEND_COST;
              const planetCapReached =
                !isActiveOnPlanet &&
                daosState.activePlanetLawIds.length >= MAX_ACTIVE_PLANET_LAWS;

              const geometryLabel = GEOMETRY_LABELS[law.visualDna.primaryGeometry];
              const tierBadgeLabel =
                law.tier === 'supreme'
                  ? pickLocalizedText('برتر', 'Supreme', language)
                  : law.tier === 'great'
                    ? pickLocalizedText('بزرگ', 'Great', language)
                    : pickLocalizedText('فرعی', 'Lesser', language);

              const tierBadgeStyle =
                law.tier === 'supreme'
                  ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                  : law.tier === 'great'
                    ? 'border-violet-400/40 bg-violet-500/15 text-violet-200'
                    : 'border-slate-600/60 bg-slate-800/70 text-slate-300';

              return (
                <article
                  key={law.id}
                  className={`flex flex-col justify-between rounded-xl border p-3.5 transition ${
                    isActiveOnPlanet
                      ? 'border-cyan-400/60 bg-slate-900/95 shadow-lg shadow-cyan-950/40'
                      : 'border-slate-800/90 bg-slate-900/70 hover:border-slate-700'
                  }`}
                >
                  <div>
                    {/* Top Row: Swatch + Title + Tier */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div
                          className="h-9 w-9 shrink-0 rounded-lg border border-white/20 shadow-inner"
                          style={{
                            background: `linear-gradient(135deg, ${law.visualDna.primaryHex} 0%, ${law.visualDna.secondaryHex} 100%)`,
                          }}
                          title={`${law.visualDna.primaryHex} / ${law.visualDna.secondaryHex}`}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] font-semibold text-slate-400">
                              #{formatLocalizedNumber(law.id, language)}
                            </span>
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${tierBadgeStyle}`}
                            >
                              {tierBadgeLabel}
                            </span>
                          </div>
                          <h3 className="truncate text-sm font-bold text-slate-100">
                            {pickLocalizedText(law.nameFa, law.nameEn, language)}
                          </h3>
                        </div>
                      </div>
                    </div>

                    {/* Manifestation Description */}
                    <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-slate-400">
                      {pickLocalizedText(
                        law.manifestationDescFa,
                        law.manifestationDescEn,
                        language,
                      )}
                    </p>

                    {/* 3D DNA Geometry & Symmetry Badges */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span className="rounded-md border border-indigo-500/30 bg-indigo-950/60 px-2 py-0.5 font-medium text-indigo-200">
                        3D: {pickLocalizedText(geometryLabel.fa, geometryLabel.en, language)}
                      </span>
                      <span className="rounded-md border border-slate-700 bg-slate-950/70 px-2 py-0.5 text-slate-300">
                        {pickLocalizedText(
                          `تقارن ${formatLocalizedNumber(law.visualDna.symmetryOrder, language)}`,
                          `Sym ×${formatLocalizedNumber(law.visualDna.symmetryOrder, language)}`,
                          language,
                        )}
                      </span>
                      <span className="rounded-md border border-slate-700 bg-slate-950/70 px-2 py-0.5 text-slate-300">
                        {pickLocalizedText(
                          `${formatLocalizedNumber(law.visualDna.ringCount, language)} حلقه`,
                          `${formatLocalizedNumber(law.visualDna.ringCount, language)} Rings`,
                          language,
                        )}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950/70 px-1.5 py-0.5 font-mono text-slate-400">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: law.visualDna.primaryHex }}
                        />
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: law.visualDna.secondaryHex }}
                        />
                      </span>
                    </div>

                    {/* Comprehension Progress Bar */}
                    <div className="mt-3">
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">
                          {pickLocalizedText('درک قانون', 'Comprehension', language)}
                        </span>
                        <span
                          className={`font-semibold ${
                            isAvatarManifested ? 'text-amber-300' : 'text-cyan-300'
                          }`}
                        >
                          {formatLocalizedNumber(comprehension, language)}%
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.max(0, Math.min(100, comprehension))}%`,
                            background: isAvatarManifested
                              ? 'linear-gradient(90deg, #f59e0b, #fde047)'
                              : `linear-gradient(90deg, ${law.visualDna.primaryHex}, ${law.visualDna.secondaryHex})`,
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="mt-3 flex flex-col gap-1.5">
                    {!isAvatarManifested && (
                      <button
                        type="button"
                        disabled={!canComprehend}
                        onClick={() => onComprehendLaw(law.id, DEFAULT_COMPREHEND_COST)}
                        className={`w-full rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                          canComprehend
                            ? 'bg-indigo-600 text-white hover:bg-indigo-500'
                            : 'cursor-not-allowed bg-slate-800 text-slate-500'
                        }`}
                      >
                        {pickLocalizedText(
                          'درک قانون (۳۰ بینش)',
                          'Comprehend (30 Insight)',
                          language,
                        )}
                      </button>
                    )}

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!isDiscovered || planetCapReached}
                        onClick={() => onTogglePlanetLaw(law.id)}
                        className={`flex-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                          isActiveOnPlanet
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30'
                            : isDiscovered && !planetCapReached
                              ? 'border-slate-700 bg-slate-800/80 text-slate-200 hover:border-cyan-400/60 hover:text-cyan-200'
                              : 'cursor-not-allowed border-slate-800 bg-slate-900/60 text-slate-600'
                        }`}
                      >
                        {isActiveOnPlanet
                          ? pickLocalizedText('فعال روی سیاره ✓', 'Active on Planet ✓', language)
                          : pickLocalizedText('تجلی ۳D روی سیاره', '3D Manifest on Planet', language)}
                      </button>

                      {isAvatarManifested && (
                        <button
                          type="button"
                          onClick={() =>
                            onEquipAvatarLaw(isEquippedHeroAvatar ? null : law.id)
                          }
                          className={`flex-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                            isEquippedHeroAvatar
                              ? 'border-amber-400 bg-amber-500/25 text-amber-200 hover:bg-amber-500/35'
                              : 'border-violet-500/50 bg-violet-600/25 text-violet-100 hover:bg-violet-500/35'
                          }`}
                        >
                          {isEquippedHeroAvatar
                            ? pickLocalizedText('مظهر فعال ✓', 'Active Avatar ✓', language)
                            : pickLocalizedText('تبدیل به مظهر', 'Become Avatar', language)}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Pagination Controls */}
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
          <button
            type="button"
            disabled={pageResult.page <= 1}
            onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {pickLocalizedText('صفحه قبل', 'Previous', language)}
          </button>

          <div className="flex items-center gap-1.5 text-xs text-slate-300">
            <span>{formatLocalizedNumber(pageResult.page, language)}</span>
            <span className="text-slate-500">/</span>
            <span>{formatLocalizedNumber(pageResult.totalPages, language)}</span>
          </div>

          <button
            type="button"
            disabled={pageResult.page >= pageResult.totalPages}
            onClick={() => setCurrentPage((prev) => Math.min(pageResult.totalPages, prev + 1))}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {pickLocalizedText('صفحه بعد', 'Next', language)}
          </button>
        </div>
      </div>
    </section>
  );
};

export default ThreeThousandDaosPanel;
