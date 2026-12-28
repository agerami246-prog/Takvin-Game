import React from 'react';
import {
  ArrowUpCircle,
  Brain,
  Coins,
  Flame,
  FlaskConical,
  Hammer,
  HeartPulse,
  Leaf,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  TrendingUp,
  Zap,
} from 'lucide-react';
import {
  BIOME_HERBS,
  ELIXIR_RECIPES,
  MAGIC_STONES,
  MAX_ALCHEMY_LAB_LEVEL,
  evaluateAlchemySummary,
  getAlchemyLabUpgradeCost,
  type AlchemyBiomeId,
  type AlchemyRunesState,
  type ElixirRecipeId,
  type MagicStoneId,
} from '../utils/alchemyRunesEngine';
import {
  formatLocalizedNumber,
  getLanguageDirection,
  pickLocalizedText,
  type AppLanguage,
} from '../utils/i18nEngine';

export interface AlchemyRunesPanelProps {
  alchemy: AlchemyRunesState;
  resources: { materials: number; energy: number; gold: number };
  language?: AppLanguage;
  onUpgradeLab: () => void;
  onHarvestHerb: (biomeId: AlchemyBiomeId) => void;
  onBrewElixir: (recipeId: ElixirRecipeId) => void;
  onInscribeStone: (stoneId: MagicStoneId) => void;
}

function getBiomeHerbLabel(biomeId: AlchemyBiomeId, language: AppLanguage): string {
  const spec = BIOME_HERBS.find((entry) => entry.biomeId === biomeId);
  if (!spec) {
    return biomeId;
  }
  return pickLocalizedText(spec.herbNameFa, spec.herbNameEn, language);
}

function hasEnoughHerbs(
  stored: Record<AlchemyBiomeId, number>,
  required: Partial<Record<AlchemyBiomeId, number>>,
): boolean {
  return (Object.entries(required) as [AlchemyBiomeId, number | undefined][]).every(
    ([biomeId, qty]) => {
      const needed = typeof qty === 'number' && Number.isFinite(qty) ? qty : 0;
      return (stored[biomeId] ?? 0) >= needed;
    },
  );
}

export const AlchemyRunesPanel: React.FC<AlchemyRunesPanelProps> = ({
  alchemy,
  resources,
  language = 'fa',
  onUpgradeLab,
  onHarvestHerb,
  onBrewElixir,
  onInscribeStone,
}) => {
  const dir = getLanguageDirection(language);
  const summary = evaluateAlchemySummary(alchemy);
  const isMaxLabLevel = alchemy.labLevel >= MAX_ALCHEMY_LAB_LEVEL;
  const upgradeCost = getAlchemyLabUpgradeCost(alchemy.labLevel);
  const canUpgradeLab =
    !isMaxLabLevel &&
    resources.materials >= upgradeCost.materials &&
    resources.gold >= upgradeCost.gold;

  return (
    <div dir={dir} className="space-y-4 text-slate-100">
      {/* Alchemy & Runes Summary Bar */}
      <section className="rounded-2xl border border-emerald-500/25 bg-slate-900/80 p-3.5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/15 text-emerald-300">
              <FlaskConical className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                {pickLocalizedText('کیمیاگری و حکاکی طلسم', 'Alchemy & Runes Sanctum', language)}
              </h3>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <span className="rounded-md border border-amber-400/30 bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-200">
                  {pickLocalizedText(summary.rankFa, summary.rankEn, language)}
                </span>
                <span className="text-slate-400">
                  {pickLocalizedText('آزمایشگاه سطح', 'Lab Level', language)}{' '}
                  <strong className="text-emerald-300">
                    {formatLocalizedNumber(alchemy.labLevel, language)} /{' '}
                    {formatLocalizedNumber(MAX_ALCHEMY_LAB_LEVEL, language)}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onUpgradeLab}
            disabled={!canUpgradeLab}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              canUpgradeLab
                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30 cursor-pointer'
                : 'border-slate-700 bg-slate-800/70 text-slate-500 cursor-not-allowed'
            }`}
          >
            <ArrowUpCircle className="h-4 w-4" />
            {isMaxLabLevel ? (
              <span>{pickLocalizedText('حداکثر سطح', 'Max Level', language)}</span>
            ) : (
              <span className="flex items-center gap-2">
                <span>{pickLocalizedText('ارتقا آزمایشگاه', 'Upgrade Lab', language)}</span>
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
              <HeartPulse className="h-3.5 w-3.5 text-emerald-400" />
              <span>{pickLocalizedText('طول عمر', 'Lifespan', language)}</span>
            </div>
            <div className="mt-0.5 text-sm font-bold text-emerald-300">
              +{formatLocalizedNumber(summary.lifespanBonusYears, language)}{' '}
              <span className="text-[11px] font-normal text-slate-400">
                {pickLocalizedText('سال', 'yrs', language)}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-2.5 py-2">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Swords className="h-3.5 w-3.5 text-rose-400" />
              <span>{pickLocalizedText('پاداش نبرد', 'Combat', language)}</span>
            </div>
            <div className="mt-0.5 text-sm font-bold text-rose-300">
              +{formatLocalizedNumber(summary.combatBonusPercent, language)}%
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-2.5 py-2">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Brain className="h-3.5 w-3.5 text-sky-400" />
              <span>{pickLocalizedText('پاداش پژوهش', 'Research', language)}</span>
            </div>
            <div className="mt-0.5 text-sm font-bold text-sky-300">
              +{formatLocalizedNumber(summary.researchBonusPercent, language)}%
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-2.5 py-2">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <TrendingUp className="h-3.5 w-3.5 text-amber-400" />
              <span>{pickLocalizedText('پاداش اقتصاد', 'Economy', language)}</span>
            </div>
            <div className="mt-0.5 text-sm font-bold text-amber-300">
              +{formatLocalizedNumber(summary.economyBonusPercent, language)}%
            </div>
          </div>
        </div>
      </section>

      {/* 8-Biome Rare Herb Garden */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-3.5">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Leaf className="h-4 w-4 text-emerald-400" />
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-200">
              {pickLocalizedText('باغ گیاهان کمیاب ۸ زیست‌بوم', '8-Biome Rare Herb Garden', language)}
            </h4>
          </div>
          <span className="text-xs text-slate-400">
            {pickLocalizedText('ذخیره کل:', 'Total Stored:', language)}{' '}
            <strong className="text-emerald-300">
              {formatLocalizedNumber(summary.totalHerbsStored, language)}
            </strong>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {BIOME_HERBS.map((spec) => {
            const qty = alchemy.herbs[spec.biomeId] ?? 0;
            const canHarvest = resources.energy >= spec.harvestEnergyCost;
            return (
              <div
                key={spec.biomeId}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/90 bg-slate-950/60 px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-white">
                    {pickLocalizedText(spec.herbNameFa, spec.herbNameEn, language)}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                    <span>{pickLocalizedText(spec.biomeNameFa, spec.biomeNameEn, language)}</span>
                    <span className="text-slate-600">•</span>
                    <span>
                      {pickLocalizedText('موجودی:', 'Stock:', language)}{' '}
                      <strong className="text-emerald-300">
                        {formatLocalizedNumber(qty, language)}
                      </strong>
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onHarvestHerb(spec.biomeId)}
                  disabled={!canHarvest}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                    canHarvest
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 cursor-pointer'
                      : 'border-slate-800 bg-slate-900 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <span>{pickLocalizedText('برداشت', 'Harvest', language)}</span>
                  <span className="inline-flex items-center gap-0.5 text-[11px] text-amber-300/90">
                    <Zap className="h-3 w-3" />
                    {formatLocalizedNumber(spec.harvestEnergyCost, language)}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Elixir Cauldron (Longevity & Dao Potions) */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-3.5">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-amber-400" />
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-200">
              {pickLocalizedText(
                'دیگ اکسیرسازی (طول عمر و دائو)',
                'Elixir Cauldron (Longevity & Dao)',
                language,
              )}
            </h4>
          </div>
          <span className="text-xs text-slate-400">
            {pickLocalizedText('ساخته‌شده:', 'Brewed:', language)}{' '}
            <strong className="text-amber-300">
              {formatLocalizedNumber(summary.totalElixirsBrewed, language)}
            </strong>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
          {ELIXIR_RECIPES.map((recipe) => {
            const ownedCount = alchemy.elixirsBrewed[recipe.id] ?? 0;
            const enoughHerbs = hasEnoughHerbs(alchemy.herbs, recipe.requiredHerbs);
            const enoughGold = resources.gold >= recipe.goldCost;
            const canBrew = enoughHerbs && enoughGold;

            return (
              <div
                key={recipe.id}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/65 p-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-bold text-white">
                      {pickLocalizedText(recipe.nameFa, recipe.nameEn, language)}
                    </div>
                    <span className="shrink-0 rounded-md bg-slate-800 px-1.5 py-0.5 text-[11px] font-semibold text-amber-300">
                      ×{formatLocalizedNumber(ownedCount, language)}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-slate-300">
                    {recipe.lifespanBonusYears > 0 && (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-300">
                        +{formatLocalizedNumber(recipe.lifespanBonusYears, language)}{' '}
                        {pickLocalizedText('سال عمر', 'yrs', language)}
                      </span>
                    )}
                    {recipe.combatBonusPercent > 0 && (
                      <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-300">
                        +{formatLocalizedNumber(recipe.combatBonusPercent, language)}%{' '}
                        {pickLocalizedText('نبرد', 'Combat', language)}
                      </span>
                    )}
                    {recipe.researchBonusPercent > 0 && (
                      <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-sky-300">
                        +{formatLocalizedNumber(recipe.researchBonusPercent, language)}%{' '}
                        {pickLocalizedText('پژوهش', 'Research', language)}
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 space-y-1 border-t border-slate-800/80 pt-2 text-[11px]">
                    {(
                      Object.entries(recipe.requiredHerbs) as [AlchemyBiomeId, number | undefined][]
                    ).map(([biomeId, needed]) => {
                      const req = needed ?? 0;
                      const have = alchemy.herbs[biomeId] ?? 0;
                      const met = have >= req;
                      return (
                        <div key={biomeId} className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">
                            {getBiomeHerbLabel(biomeId, language)}
                          </span>
                          <span className={met ? 'text-emerald-300' : 'text-rose-400'}>
                            {formatLocalizedNumber(have, language)} /{' '}
                            {formatLocalizedNumber(req, language)}
                          </span>
                        </div>
                      );
                    })}
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-slate-400">
                        <Coins className="h-3 w-3 text-amber-400" />
                        {pickLocalizedText('طلا', 'Gold', language)}
                      </span>
                      <span className={enoughGold ? 'text-amber-300' : 'text-rose-400'}>
                        {formatLocalizedNumber(recipe.goldCost, language)}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onBrewElixir(recipe.id)}
                  disabled={!canBrew}
                  className={`mt-3 w-full rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    canBrew
                      ? 'border-amber-400/50 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30 cursor-pointer'
                      : 'border-slate-800 bg-slate-900 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {pickLocalizedText('ساخت اکسیر', 'Brew Elixir', language)}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Magic Stone & Talisman Inscription */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-3.5">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-violet-400" />
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-200">
              {pickLocalizedText(
                'حکاکی سنگ جادویی و طلسم',
                'Magic Stone & Talisman Inscription',
                language,
              )}
            </h4>
          </div>
          <span className="text-xs text-slate-400">
            {pickLocalizedText('حکاکی‌شده:', 'Inscribed:', language)}{' '}
            <strong className="text-violet-300">
              {formatLocalizedNumber(summary.totalStonesInscribed, language)}
            </strong>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
          {MAGIC_STONES.map((stone) => {
            const ownedCount = alchemy.stonesInscribed[stone.id] ?? 0;
            const enoughHerbs = hasEnoughHerbs(alchemy.herbs, stone.requiredHerbs);
            const enoughEnergy = resources.energy >= stone.energyCost;
            const canInscribe = enoughHerbs && enoughEnergy;

            return (
              <div
                key={stone.id}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/65 p-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                      <Shield className="h-3.5 w-3.5 text-violet-400" />
                      <span>{pickLocalizedText(stone.nameFa, stone.nameEn, language)}</span>
                    </div>
                    <span className="shrink-0 rounded-md bg-slate-800 px-1.5 py-0.5 text-[11px] font-semibold text-violet-300">
                      ×{formatLocalizedNumber(ownedCount, language)}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                    {stone.defenseBonusPercent > 0 && (
                      <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-violet-300">
                        +{formatLocalizedNumber(stone.defenseBonusPercent, language)}%{' '}
                        {pickLocalizedText('دفاع', 'Defense', language)}
                      </span>
                    )}
                    {stone.combatBonusPercent > 0 && (
                      <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-300">
                        +{formatLocalizedNumber(stone.combatBonusPercent, language)}%{' '}
                        {pickLocalizedText('نبرد', 'Combat', language)}
                      </span>
                    )}
                    {stone.economyBonusPercent > 0 && (
                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-300">
                        +{formatLocalizedNumber(stone.economyBonusPercent, language)}%{' '}
                        {pickLocalizedText('اقتصاد', 'Economy', language)}
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 space-y-1 border-t border-slate-800/80 pt-2 text-[11px]">
                    {(
                      Object.entries(stone.requiredHerbs) as [AlchemyBiomeId, number | undefined][]
                    ).map(([biomeId, needed]) => {
                      const req = needed ?? 0;
                      const have = alchemy.herbs[biomeId] ?? 0;
                      const met = have >= req;
                      return (
                        <div key={biomeId} className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">
                            {getBiomeHerbLabel(biomeId, language)}
                          </span>
                          <span className={met ? 'text-emerald-300' : 'text-rose-400'}>
                            {formatLocalizedNumber(have, language)} /{' '}
                            {formatLocalizedNumber(req, language)}
                          </span>
                        </div>
                      );
                    })}
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-slate-400">
                        <Zap className="h-3 w-3 text-sky-400" />
                        {pickLocalizedText('انرژی', 'Energy', language)}
                      </span>
                      <span className={enoughEnergy ? 'text-sky-300' : 'text-rose-400'}>
                        {formatLocalizedNumber(stone.energyCost, language)}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onInscribeStone(stone.id)}
                  disabled={!canInscribe}
                  className={`mt-3 w-full rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    canInscribe
                      ? 'border-violet-400/50 bg-violet-500/20 text-violet-100 hover:bg-violet-500/30 cursor-pointer'
                      : 'border-slate-800 bg-slate-900 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {pickLocalizedText('حک طلسم', 'Inscribe Stone', language)}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recent Alchemy Log */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-3.5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-slate-400" />
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-200">
              {pickLocalizedText('گزارش اخیر کیمیاگری', 'Recent Alchemy Log', language)}
            </h4>
          </div>
          <span className="text-[11px] text-slate-400">
            {pickLocalizedText('کل آثار:', 'Total Crafts:', language)}{' '}
            <strong className="text-slate-200">
              {formatLocalizedNumber(alchemy.totalCrafts, language)}
            </strong>
          </span>
        </div>

        {alchemy.recentLogs.length === 0 ? (
          <p className="rounded-xl border border-slate-800/70 bg-slate-950/50 px-3 py-2.5 text-xs text-slate-500">
            {pickLocalizedText(
              'هنوز اکسیری ساخته یا طلسمی حکاکی نشده است.',
              'No elixirs brewed or magic stones inscribed yet.',
              language,
            )}
          </p>
        ) : (
          <ul className="space-y-1.5">
            {alchemy.recentLogs.map((entry) => (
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

export default AlchemyRunesPanel;
