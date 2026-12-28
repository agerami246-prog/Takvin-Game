import React from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  BookOpen,
  CheckCircle2,
  Coins,
  Compass,
  Hammer,
  Pickaxe,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Swords,
  TrendingUp,
  Zap,
} from 'lucide-react';
import {
  MAX_ARCHAEOLOGY_INSTITUTE_LEVEL,
  PURIFY_RELIC_ENERGY_COST,
  PURIFY_RELIC_GOLD_COST,
  evaluateArchaeologySummary,
  getInstituteUpgradeCost,
  type ArchaeologyState,
  type RelicBonusDomain,
  type RelicRarity,
  type RuinSiteId,
} from '../utils/archaeologyRelicsEngine';
import {
  formatLocalizedNumber,
  getLanguageDirection,
  pickLocalizedText,
  type AppLanguage,
} from '../utils/i18nEngine';

export interface ArchaeologyRelicsPanelProps {
  archaeology: ArchaeologyState;
  resources: { materials: number; energy: number; gold: number };
  language?: AppLanguage;
  onUpgradeInstitute: () => void;
  onExcavateSite: (siteId: RuinSiteId) => void;
  onPurifyRelic: (relicId: string) => void;
}

function getRarityMeta(rarity: RelicRarity, language: AppLanguage): {
  label: string;
  badgeClass: string;
} {
  switch (rarity) {
    case 'forbidden':
      return {
        label: pickLocalizedText('ممنوعه', 'Forbidden', language),
        badgeClass: 'border-rose-500/40 bg-rose-500/15 text-rose-200',
      };
    case 'mythic':
      return {
        label: pickLocalizedText('افسانهای', 'Mythic', language),
        badgeClass: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
      };
    case 'rare':
    default:
      return {
        label: pickLocalizedText('کمیاب', 'Rare', language),
        badgeClass: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
      };
  }
}

function getDomainLabel(domain: RelicBonusDomain, language: AppLanguage): string {
  switch (domain) {
    case 'research':
      return pickLocalizedText('پژوهش', 'Research', language);
    case 'combat':
      return pickLocalizedText('نبرد', 'Combat', language);
    case 'economy':
      return pickLocalizedText('اقتصاد', 'Economy', language);
    case 'dao':
    default:
      return pickLocalizedText('دائو', 'Dao', language);
  }
}

export const ArchaeologyRelicsPanel: React.FC<ArchaeologyRelicsPanelProps> = ({
  archaeology,
  resources,
  language = 'fa',
  onUpgradeInstitute,
  onExcavateSite,
  onPurifyRelic,
}) => {
  const dir = getLanguageDirection(language);
  const summary = evaluateArchaeologySummary(archaeology);
  const isMaxLevel = archaeology.instituteLevel >= MAX_ARCHAEOLOGY_INSTITUTE_LEVEL;
  const upgradeCost = getInstituteUpgradeCost(archaeology.instituteLevel);
  const canUpgrade =
    !isMaxLevel &&
    resources.materials >= upgradeCost.materials &&
    resources.gold >= upgradeCost.gold;

  const canPurifyWithCurrentResources =
    resources.energy >= PURIFY_RELIC_ENERGY_COST &&
    resources.gold >= PURIFY_RELIC_GOLD_COST;

  return (
    <div dir={dir} className="space-y-4 text-slate-100">
      {/* Archaeology Institute Header */}
      <section className="rounded-2xl border border-amber-500/25 bg-slate-900/80 p-3.5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-500/15 text-amber-300">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                {pickLocalizedText(
                  'انستیتو باستانشناسی و عتیقههای ممنوعه',
                  'Archaeology Institute & Forbidden Relics',
                  language,
                )}
              </h3>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <span className="rounded-md border border-amber-400/30 bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-200">
                  {pickLocalizedText(summary.rankFa, summary.rankEn, language)}
                </span>
                <span className="text-slate-400">
                  {pickLocalizedText('سطح انستیتو', 'Institute Level', language)}{' '}
                  <strong className="text-amber-300">
                    {formatLocalizedNumber(archaeology.instituteLevel, language)} /{' '}
                    {formatLocalizedNumber(MAX_ARCHAEOLOGY_INSTITUTE_LEVEL, language)}
                  </strong>
                </span>
                <span className="text-slate-400">
                  {pickLocalizedText('دانش باستانی:', 'Ancient Knowledge:', language)}{' '}
                  <strong className="text-sky-300">
                    {formatLocalizedNumber(archaeology.ancientKnowledgePoints, language)}
                  </strong>
                </span>
                <span className="text-slate-400">
                  {pickLocalizedText('خرابههای تکمیلشده:', 'Sites Completed:', language)}{' '}
                  <strong className="text-emerald-300">
                    {formatLocalizedNumber(summary.completedSites, language)} /{' '}
                    {formatLocalizedNumber(summary.totalSites, language)}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onUpgradeInstitute}
            disabled={!canUpgrade}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              canUpgrade
                ? 'border-amber-400/50 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30 cursor-pointer'
                : 'border-slate-700 bg-slate-800/70 text-slate-500 cursor-not-allowed'
            }`}
          >
            <ArrowUpCircle className="h-4 w-4" />
            {isMaxLevel ? (
              <span>{pickLocalizedText('حداکثر سطح', 'Max Level', language)}</span>
            ) : (
              <span className="flex items-center gap-2">
                <span>{pickLocalizedText('ارتقای انستیتو', 'Upgrade Institute', language)}</span>
                <span className="inline-flex items-center gap-0.5 text-[11px] opacity-90">
                  <Hammer className="h-3 w-3" />
                  {formatLocalizedNumber(upgradeCost.materials, language)}
                </span>
                <span className="inline-flex items-center gap-0.5 text-[11px] opacity-90">
                  <Coins className="h-3 w-3" />
                  {formatLocalizedNumber(upgradeCost.gold, language)}
                </span>
              </span>
            )}
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-2.5 py-2">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <BookOpen className="h-3.5 w-3.5 text-sky-400" />
              <span>{pickLocalizedText('پژوهش', 'Research', language)}</span>
            </div>
            <div className="mt-0.5 text-sm font-bold text-sky-300">
              +{formatLocalizedNumber(summary.researchBonusPercent, language)}%
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-2.5 py-2">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Swords className="h-3.5 w-3.5 text-rose-400" />
              <span>{pickLocalizedText('نبرد', 'Combat', language)}</span>
            </div>
            <div className="mt-0.5 text-sm font-bold text-rose-300">
              +{formatLocalizedNumber(summary.combatBonusPercent, language)}%
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-2.5 py-2">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <TrendingUp className="h-3.5 w-3.5 text-amber-400" />
              <span>{pickLocalizedText('اقتصاد', 'Economy', language)}</span>
            </div>
            <div className="mt-0.5 text-sm font-bold text-amber-300">
              +{formatLocalizedNumber(summary.economyBonusPercent, language)}%
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-2.5 py-2">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Sparkles className="h-3.5 w-3.5 text-violet-400" />
              <span>{pickLocalizedText('دائو', 'Dao', language)}</span>
            </div>
            <div className="mt-0.5 text-sm font-bold text-violet-300">
              +{formatLocalizedNumber(summary.daoBonusPercent, language)}%
            </div>
          </div>
        </div>
      </section>

      {/* Extinct Civilization Ruin Sites */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-3.5">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Pickaxe className="h-4 w-4 text-amber-400" />
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-200">
              {pickLocalizedText(
                'خرابههای تمدنهای منقرضشده',
                'Extinct Civilization Ruin Sites',
                language,
              )}
            </h4>
          </div>
          <span className="text-xs text-slate-400">
            {pickLocalizedText('حفاریهای انجامشده:', 'Excavations:', language)}{' '}
            <strong className="text-amber-300">
              {formatLocalizedNumber(archaeology.excavationsPerformed, language)}
            </strong>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {archaeology.sites.map((site) => {
            const progressPercent =
              site.maxDepthMeters > 0
                ? Math.min(100, Math.round((site.depthMeters / site.maxDepthMeters) * 100))
                : 0;
            const affordable =
              resources.energy >= site.excavationCostEnergy &&
              resources.gold >= site.excavationCostGold;
            const canExcavate = !site.completed && affordable;

            return (
              <div
                key={site.id}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/65 p-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-bold text-white">
                      {pickLocalizedText(site.nameFa, site.nameEn, language)}
                    </div>
                    {site.completed ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-200">
                        <CheckCircle2 className="h-3 w-3" />
                        {pickLocalizedText('تکمیلشده', 'Completed', language)}
                      </span>
                    ) : (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 text-[11px] text-rose-200">
                        <AlertTriangle className="h-3 w-3" />
                        {pickLocalizedText('ریسک نفرین', 'Curse Risk', language)}{' '}
                        {formatLocalizedNumber(site.curseRiskPercent, language)}%
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5">
                    <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
                      <span>{pickLocalizedText('عمق حفاری', 'Excavation Depth', language)}</span>
                      <span className="text-slate-200">
                        {formatLocalizedNumber(site.depthMeters, language)} /{' '}
                        {formatLocalizedNumber(site.maxDepthMeters, language)}{' '}
                        {pickLocalizedText('متر', 'm', language)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all ${
                          site.completed ? 'bg-emerald-400' : 'bg-amber-400'
                        }`}
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Zap className="h-3 w-3 text-sky-400" />
                      <span
                        className={
                          resources.energy >= site.excavationCostEnergy
                            ? 'text-sky-300'
                            : 'text-rose-400'
                        }
                      >
                        {formatLocalizedNumber(site.excavationCostEnergy, language)}
                      </span>
                      <span>{pickLocalizedText('انرژی', 'Energy', language)}</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Coins className="h-3 w-3 text-amber-400" />
                      <span
                        className={
                          resources.gold >= site.excavationCostGold
                            ? 'text-amber-300'
                            : 'text-rose-400'
                        }
                      >
                        {formatLocalizedNumber(site.excavationCostGold, language)}
                      </span>
                      <span>{pickLocalizedText('طلا', 'Gold', language)}</span>
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onExcavateSite(site.id)}
                  disabled={!canExcavate}
                  className={`mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    canExcavate
                      ? 'border-amber-400/50 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30 cursor-pointer'
                      : 'border-slate-800 bg-slate-900 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <Pickaxe className="h-3.5 w-3.5" />
                  <span>
                    {site.completed
                      ? pickLocalizedText('کاوش تکمیل شد', 'Completed', language)
                      : pickLocalizedText('حفاری', 'Excavate', language)}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Forbidden Relics Vault */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-3.5">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-rose-400" />
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-200">
              {pickLocalizedText('خزانه عتیقههای ممنوعه', 'Forbidden Relics Vault', language)}
            </h4>
          </div>
          <span className="text-xs text-slate-400">
            {pickLocalizedText('کشفشده:', 'Discovered:', language)}{' '}
            <strong className="text-rose-300">
              {formatLocalizedNumber(summary.relicsDiscovered, language)}
            </strong>
          </span>
        </div>

        {archaeology.relics.length === 0 ? (
          <p className="rounded-xl border border-slate-800/70 bg-slate-950/50 px-3 py-2.5 text-xs text-slate-500">
            {pickLocalizedText(
              'هنوز عتیقهای از خرابههای باستانی کشف نشده است.',
              'No ancient relics have been unearthed yet.',
              language,
            )}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {archaeology.relics.map((relic) => {
              const rarityMeta = getRarityMeta(relic.rarity, language);
              const isUnpurifiedCursed = relic.cursed && !relic.purified;

              return (
                <div
                  key={relic.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/65 p-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs font-bold text-white">
                        {pickLocalizedText(relic.nameFa, relic.nameEn, language)}
                      </div>
                      <span
                        className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${rarityMeta.badgeClass}`}
                      >
                        {rarityMeta.label}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-200">
                        {getDomainLabel(relic.domain, language)} +
                        {formatLocalizedNumber(relic.bonusPercent, language)}%
                      </span>

                      {isUnpurifiedCursed ? (
                        <span className="inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 text-rose-200">
                          <AlertTriangle className="h-3 w-3" />
                          {pickLocalizedText('نفرینشده (نصف پاداش)', 'Cursed (50% Effect)', language)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-emerald-200">
                          <ShieldCheck className="h-3 w-3" />
                          {pickLocalizedText('تطهیرشده', 'Purified', language)}
                        </span>
                      )}
                    </div>
                  </div>

                  {isUnpurifiedCursed && (
                    <button
                      type="button"
                      onClick={() => onPurifyRelic(relic.id)}
                      disabled={!canPurifyWithCurrentResources}
                      className={`mt-3 w-full rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        canPurifyWithCurrentResources
                          ? 'border-rose-400/50 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30 cursor-pointer'
                          : 'border-slate-800 bg-slate-900 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {pickLocalizedText(
                        'تطهیر (۵۰ انرژی، ۷۰ طلا)',
                        'Purify (50 Energy, 70 Gold)',
                        language,
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Excavations Log */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-3.5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-slate-400" />
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-200">
              {pickLocalizedText('گزارش حفاریهای اخیر', 'Recent Excavations Log', language)}
            </h4>
          </div>
        </div>

        {archaeology.recentLogs.length === 0 ? (
          <p className="rounded-xl border border-slate-800/70 bg-slate-950/50 px-3 py-2.5 text-xs text-slate-500">
            {pickLocalizedText(
              'هنوز حفاری یا تطهیری ثبت نشده است.',
              'No excavations or purifications recorded yet.',
              language,
            )}
          </p>
        ) : (
          <ul className="space-y-1.5">
            {archaeology.recentLogs.map((entry) => (
              <li
                key={entry.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/70 bg-slate-950/55 px-3 py-1.5 text-xs"
              >
                <span className="text-slate-200">
                  {pickLocalizedText(entry.titleFa, entry.titleEn, language)}
                </span>
                <span className="shrink-0 text-[11px] text-slate-400">
                  {pickLocalizedText('سال', 'Year', language)}{' '}
                  {formatLocalizedNumber(entry.year, language)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default ArchaeologyRelicsPanel;
