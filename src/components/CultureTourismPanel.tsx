import React from 'react';
import {
  ArrowUpCircle,
  Award,
  Building2,
  Coins,
  Compass,
  Drama,
  Flame,
  Heart,
  Package,
  Sparkles,
  Sun,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import {
  CultureTourismState,
  CultureVenueType,
  HUNTER_TOURNAMENT_COST_GOLD,
  MAX_CULTURE_VENUE_LEVEL,
  SEASONAL_FESTIVAL_CONFIG,
  SEASONAL_FESTIVAL_COST_GOLD,
  SeasonalFestivalType,
  evaluateTourismSummary,
  getCultureVenueUpgradeCost,
} from '../utils/cultureTourismEngine';
import {
  AppLanguage,
  formatLocalizedNumber,
  getLanguageDirection,
  pickLocalizedText,
} from '../utils/i18nEngine';

export interface CultureTourismPanelProps {
  culture: CultureTourismState;
  resources: { materials: number; gold: number };
  language?: AppLanguage;
  onUpgradeVenue: (venue: CultureVenueType) => void;
  onHostTournament: () => void;
  onLaunchFestival?: (festival: SeasonalFestivalType) => void;
}

const VENUE_METADATA: Array<{
  type: CultureVenueType;
  titleFa: string;
  titleEn: string;
  effectFa: string;
  effectEn: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    type: 'stadium',
    titleFa: 'استادیوم بزرگ',
    titleEn: 'Grand Stadium',
    effectFa: '+۱۰ اعتبار فرهنگی و افزایش درآمد تورنمنت شکارچیان',
    effectEn: '+10 cultural prestige and higher Hunter Tournament revenue',
    icon: Trophy,
  },
  {
    type: 'theater',
    titleFa: 'تئاتر سلطنتی',
    titleEn: 'Royal Theater',
    effectFa: '+۸ اعتبار فرهنگی و +۳٪ بونوس روحیه شهروندان',
    effectEn: '+8 cultural prestige and +3% citizen morale bonus',
    icon: Drama,
  },
  {
    type: 'resort',
    titleFa: 'اقامتگاه مداری',
    titleEn: 'Orbital Resort',
    effectFa: '+۸۰ گردشگر بین‌سیاره‌ای و رشد درآمد سالانه توریسم',
    effectEn: '+80 interplanetary tourists and higher yearly tourism gold',
    icon: Building2,
  },
];

const FESTIVAL_ITEMS: Array<{
  type: SeasonalFestivalType;
  effectFa: string;
  effectEn: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    type: 'spring_arts',
    effectFa: '+۱۴ اعتبار · +۶۰ گردشگر · +۶٪ روحیه',
    effectEn: '+14 Prestige · +60 Tourists · +6% Morale',
    icon: Sparkles,
  },
  {
    type: 'hunter_games',
    effectFa: '+۱۶ اعتبار · +۷۵ گردشگر · +۵٪ روحیه',
    effectEn: '+16 Prestige · +75 Tourists · +5% Morale',
    icon: Swords,
  },
  {
    type: 'harvest_gala',
    effectFa: '+۱۲ اعتبار · +۵۵ گردشگر · +۸٪ روحیه',
    effectEn: '+12 Prestige · +55 Tourists · +8% Morale',
    icon: Sun,
  },
  {
    type: 'starlight_carnival',
    effectFa: '+۱۸ اعتبار · +۹۵ گردشگر · +۷٪ روحیه',
    effectEn: '+18 Prestige · +95 Tourists · +7% Morale',
    icon: Flame,
  },
];

function getStatusTone(statusEn: string): string {
  if (statusEn === 'Galactic Tourism Hub') {
    return 'text-emerald-300';
  }
  if (statusEn === 'Vibrant Cultural Destination') {
    return 'text-amber-300';
  }
  return 'text-sky-300';
}

export const CultureTourismPanel: React.FC<CultureTourismPanelProps> = ({
  culture,
  resources,
  language = 'fa',
  onUpgradeVenue,
  onHostTournament,
  onLaunchFestival,
}) => {
  const dir = getLanguageDirection(language);
  const isRtl = dir === 'rtl';
  const safeMaterials = Number.isFinite(resources.materials)
    ? Math.max(0, Math.floor(resources.materials))
    : 0;
  const safeGold = Number.isFinite(resources.gold)
    ? Math.max(0, Math.floor(resources.gold))
    : 0;

  const summary = evaluateTourismSummary(culture);
  const statusTone = getStatusTone(summary.statusEn);
  const canAffordTournament = safeGold >= HUNTER_TOURNAMENT_COST_GOLD;
  const minTournamentRevenue = 95 + Math.max(0, culture.stadiumLevel - 1) * 28;

  const activeFestivalLabel = culture.activeFestival
    ? pickLocalizedText(
        SEASONAL_FESTIVAL_CONFIG[culture.activeFestival].titleFa,
        SEASONAL_FESTIVAL_CONFIG[culture.activeFestival].titleEn,
        language,
      )
    : pickLocalizedText('بدون جشنواره فعال', 'No active festival', language);

  const getLevelForVenue = (venue: CultureVenueType): number => {
    switch (venue) {
      case 'stadium':
        return culture.stadiumLevel;
      case 'theater':
        return culture.theaterLevel;
      case 'resort':
        return culture.resortLevel;
    }
  };

  return (
    <div
      dir={dir}
      className={`w-full space-y-4 text-slate-100 ${isRtl ? 'text-right' : 'text-left'}`}
    >
      {/* 1. Tourism & Culture Overview */}
      <section className="rounded-xl border border-slate-700/80 bg-slate-900/90 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-950/40 text-amber-300">
              <Compass className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100">
                {pickLocalizedText(
                  'فرهنگ، هنر و توریسم بین‌سیاره‌ای',
                  'Culture, Arts & Interplanetary Tourism',
                  language,
                )}
              </h3>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-400">
                <span className={`font-semibold ${statusTone}`}>
                  {pickLocalizedText(summary.statusFa, summary.statusEn, language)}
                </span>
                <span className="text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span>
                  {pickLocalizedText('قدرت فرهنگی:', 'Culture Power:', language)}{' '}
                  <span className="font-mono font-semibold text-slate-200 tabular-nums">
                    {formatLocalizedNumber(summary.culturePowerScore, language)}
                  </span>
                </span>
                <span className="text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span>{activeFestivalLabel}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 font-mono text-xs text-slate-300 tabular-nums">
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <Package className="h-3.5 w-3.5 text-slate-400" />
              {formatLocalizedNumber(safeMaterials, language)}
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap text-amber-300">
              <Coins className="h-3.5 w-3.5 text-amber-400" />
              {formatLocalizedNumber(safeGold, language)}
            </span>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="border-slate-800 sm:border-e sm:pe-3">
            <div className="text-xs text-slate-400">
              {pickLocalizedText('اعتبار فرهنگی', 'Cultural Prestige', language)}
            </div>
            <div className="mt-0.5 inline-flex items-center gap-1 font-mono text-base font-bold text-amber-300 tabular-nums">
              <Award className="h-3.5 w-3.5 text-amber-400" />
              <span>{formatLocalizedNumber(culture.culturalPrestige, language)}</span>
            </div>
          </div>

          <div className="border-slate-800 sm:border-e sm:pe-3">
            <div className="text-xs text-slate-400">
              {pickLocalizedText('گردشگران کهکشانی', 'Interplanetary Tourists', language)}
            </div>
            <div className="mt-0.5 inline-flex items-center gap-1 font-mono text-base font-bold text-sky-300 tabular-nums">
              <Users className="h-3.5 w-3.5 text-sky-400" />
              <span>{formatLocalizedNumber(culture.interplanetaryTourists, language)}</span>
            </div>
          </div>

          <div className="border-slate-800 sm:border-e sm:pe-3">
            <div className="text-xs text-slate-400">
              {pickLocalizedText('بونوس روحیه', 'Morale Bonus', language)}
            </div>
            <div className="mt-0.5 inline-flex items-center gap-1 font-mono text-base font-bold text-emerald-300 tabular-nums">
              <Heart className="h-3.5 w-3.5 text-emerald-400" />
              <span>+{formatLocalizedNumber(culture.moraleBonusPercent, language)}%</span>
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-400">
              {pickLocalizedText('درآمد سالانه توریسم', 'Yearly Tourism Gold', language)}
            </div>
            <div className="mt-0.5 inline-flex items-center gap-1 font-mono text-base font-bold text-amber-200 tabular-nums">
              <Coins className="h-3.5 w-3.5 text-amber-400" />
              <span>
                +{formatLocalizedNumber(summary.expectedYearlyTourismGold, language)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Cultural Venues */}
      <section className="rounded-xl border border-slate-700/80 bg-slate-900/90 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-slate-100">
            {pickLocalizedText('زیرساخت‌های فرهنگی و گردشگری', 'Cultural & Tourism Venues', language)}
          </h4>
          <span className="text-xs text-slate-400">
            {pickLocalizedText('حداکثر سطح: ۱۰', 'Max Level: 10', language)}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {VENUE_METADATA.map((venue) => {
            const Icon = venue.icon;
            const level = getLevelForVenue(venue.type);
            const isMaxed = level >= MAX_CULTURE_VENUE_LEVEL;
            const cost = getCultureVenueUpgradeCost(culture, venue.type);
            const canAfford =
              !isMaxed && safeMaterials >= cost.materials && safeGold >= cost.gold;

            return (
              <article
                key={venue.type}
                className="flex flex-col justify-between rounded-lg border border-slate-800 bg-slate-950/70 p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-100">
                      <Icon className="h-4 w-4 shrink-0 text-amber-300" />
                      <span>{pickLocalizedText(venue.titleFa, venue.titleEn, language)}</span>
                    </span>
                    <span className="font-mono text-xs font-semibold text-slate-300 tabular-nums whitespace-nowrap">
                      {pickLocalizedText(
                        `سطح ${formatLocalizedNumber(level, language)}/${formatLocalizedNumber(MAX_CULTURE_VENUE_LEVEL, language)}`,
                        `Lv ${formatLocalizedNumber(level, language)}/${formatLocalizedNumber(MAX_CULTURE_VENUE_LEVEL, language)}`,
                        language,
                      )}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                    {pickLocalizedText(venue.effectFa, venue.effectEn, language)}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
                  <div className="font-mono text-[11px] text-slate-300 tabular-nums">
                    {isMaxed ? (
                      <span className="text-emerald-300">
                        {pickLocalizedText('تکمیل‌شده', 'Max Level', language)}
                      </span>
                    ) : (
                      <span>
                        {formatLocalizedNumber(cost.materials, language)}{' '}
                        {pickLocalizedText('مصالح', 'Mat', language)} ·{' '}
                        {formatLocalizedNumber(cost.gold, language)}{' '}
                        {pickLocalizedText('طلا', 'Gold', language)}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onUpgradeVenue(venue.type)}
                    className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                      isMaxed
                        ? 'cursor-default border border-emerald-500/30 bg-emerald-950/40 text-emerald-300'
                        : canAfford
                        ? 'cursor-pointer bg-amber-500 text-slate-950 hover:bg-amber-400'
                        : 'cursor-not-allowed border border-slate-800 bg-slate-900 text-slate-500'
                    }`}
                  >
                    <ArrowUpCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{pickLocalizedText('ارتقا', 'Upgrade', language)}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3. Hunter Tournaments & Seasonal Festivals */}
      <section className="rounded-xl border border-slate-700/80 bg-slate-900/90 p-4 space-y-4">
        {/* Hunter Tournament Action */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
          <div>
            <h4 className="text-sm font-bold text-slate-100">
              {pickLocalizedText('تورنمنت شکارچیان', 'Hunter Tournaments', language)}
            </h4>
            <p className="mt-0.5 text-xs text-slate-400">
              {pickLocalizedText('برگزارشده:', 'Hosted:', language)}{' '}
              <span className="font-mono font-semibold text-slate-200 tabular-nums">
                {formatLocalizedNumber(culture.tournamentsHosted, language)}
              </span>
              <span className="mx-1.5 text-slate-600" aria-hidden="true">
                ·
              </span>
              {pickLocalizedText('حداقل درآمد بلیت:', 'Min Ticket Revenue:', language)}{' '}
              <span className="font-mono font-semibold text-amber-300 tabular-nums">
                {formatLocalizedNumber(minTournamentRevenue, language)}+{' '}
                {pickLocalizedText('طلا', 'Gold', language)}
              </span>
            </p>
          </div>

          <button
            type="button"
            disabled={!canAffordTournament}
            onClick={onHostTournament}
            className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
              canAffordTournament
                ? 'cursor-pointer bg-amber-500 text-slate-950 hover:bg-amber-400'
                : 'cursor-not-allowed border border-slate-800 bg-slate-900 text-slate-500'
            }`}
          >
            <Trophy className="h-4 w-4 shrink-0" />
            <span>
              {pickLocalizedText(
                `برگزاری تورنمنت (${formatLocalizedNumber(HUNTER_TOURNAMENT_COST_GOLD, language)} طلا)`,
                `Host Tournament (${formatLocalizedNumber(HUNTER_TOURNAMENT_COST_GOLD, language)} Gold)`,
                language,
              )}
            </span>
          </button>
        </div>

        {/* Seasonal Festivals */}
        <div>
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-slate-100">
              {pickLocalizedText('جشنواره‌های فصلی', 'Seasonal Festivals', language)}
            </h4>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {pickLocalizedText(
                `هزینه هر جشنواره: ${formatLocalizedNumber(SEASONAL_FESTIVAL_COST_GOLD, language)} طلا`,
                `Cost per festival: ${formatLocalizedNumber(SEASONAL_FESTIVAL_COST_GOLD, language)} Gold`,
                language,
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {FESTIVAL_ITEMS.map((item) => {
              const Icon = item.icon;
              const config = SEASONAL_FESTIVAL_CONFIG[item.type];
              const isActive = culture.activeFestival === item.type;
              const canLaunch =
                Boolean(onLaunchFestival) &&
                !isActive &&
                safeGold >= SEASONAL_FESTIVAL_COST_GOLD;

              return (
                <button
                  key={item.type}
                  type="button"
                  disabled={!canLaunch}
                  aria-pressed={isActive}
                  onClick={() => onLaunchFestival?.(item.type)}
                  className={`flex min-h-[72px] flex-col items-start justify-between rounded-lg border px-3 py-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    isRtl ? 'text-right' : 'text-left'
                  } ${
                    isActive
                      ? 'cursor-default border-emerald-500/50 bg-emerald-950/35 text-emerald-100'
                      : canLaunch
                      ? 'cursor-pointer border-slate-800 bg-slate-950/70 text-slate-200 hover:border-amber-500/50 hover:bg-slate-800/80'
                      : 'cursor-not-allowed border-slate-800/70 bg-slate-950/40 text-slate-500'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold truncate">
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isActive ? 'text-emerald-300' : 'text-amber-300'
                        }`}
                      />
                      <span className="truncate">
                        {pickLocalizedText(config.titleFa, config.titleEn, language)}
                      </span>
                    </span>
                    <span className="font-mono text-[11px] tabular-nums whitespace-nowrap shrink-0">
                      {isActive
                        ? pickLocalizedText('فعال', 'Active', language)
                        : `${formatLocalizedNumber(SEASONAL_FESTIVAL_COST_GOLD, language)}`}
                    </span>
                  </div>
                  <span className="mt-1.5 text-[11px] text-slate-400">
                    {pickLocalizedText(item.effectFa, item.effectEn, language)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. Recent Cultural Events Log */}
      <section className="rounded-xl border border-slate-700/80 bg-slate-900/90 p-4">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-slate-100">
            {pickLocalizedText('رویدادهای فرهنگی اخیر', 'Recent Cultural Events', language)}
          </h4>
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {formatLocalizedNumber(culture.recentEvents.length, language)}/
            {formatLocalizedNumber(10, language)}
          </span>
        </div>

        {culture.recentEvents.length === 0 ? (
          <p className="rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-4 text-xs text-slate-400">
            {pickLocalizedText(
              'هنوز تورنمنت یا جشنواره‌ای برگزار نشده است. با برگزاری نخستین رویداد، گزارش آن اینجا ثبت می‌شود.',
              'No tournaments or festivals hosted yet. Host your first event to record cultural history here.',
              language,
            )}
          </p>
        ) : (
          <ul className="divide-y divide-slate-800/80 rounded-lg border border-slate-800 bg-slate-950/60">
            {culture.recentEvents.map((event) => (
              <li
                key={event.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-medium text-slate-100 truncate">
                    {pickLocalizedText(event.titleFa, event.titleEn, language)}
                  </span>
                  <span className="text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono text-slate-400 tabular-nums whitespace-nowrap">
                    {pickLocalizedText(
                      `سال ${formatLocalizedNumber(event.year, language)}`,
                      `Year ${formatLocalizedNumber(event.year, language)}`,
                      language,
                    )}
                  </span>
                </div>

                <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums whitespace-nowrap">
                  <span className="text-amber-300">
                    +{formatLocalizedNumber(event.prestigeGained, language)}{' '}
                    {pickLocalizedText('اعتبار', 'Prestige', language)}
                  </span>
                  {event.revenueGold > 0 && (
                    <>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-emerald-300">
                        +{formatLocalizedNumber(event.revenueGold, language)}{' '}
                        {pickLocalizedText('طلا', 'Gold', language)}
                      </span>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default CultureTourismPanel;
