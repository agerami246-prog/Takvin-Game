import React, { useState } from 'react';
import {
  AppLanguage,
  formatLocalizedNumber,
  getLanguageDirection,
  pickLocalizedText,
} from '../utils/i18nEngine';
import {
  BATTLE_PASS_TIERS,
  BattlePassTrack,
  COSMETIC_CATALOG,
  CosmeticBattlePassState,
  CosmeticCategory,
  CosmeticRarity,
  PREMIUM_COSMETIC_PASS_COST,
  XP_PER_BATTLE_PASS_TIER,
  evaluateCosmeticBattlePassSummary,
} from '../utils/cosmeticBattlePassEngine';

export interface CosmeticBattlePassPanelProps {
  cosmeticState: CosmeticBattlePassState;
  language?: AppLanguage;
  onPurchaseCosmetic: (itemId: string) => void;
  onEquipCosmetic: (itemId: string | null, category: CosmeticCategory) => void;
  onUnlockPremiumPass: () => void;
  onClaimTierReward: (tier: number, track: BattlePassTrack) => void;
}

type CategoryFilter = 'all' | CosmeticCategory;

const RARITY_STYLES: Record<CosmeticRarity, string> = {
  rare: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  epic: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
  legendary: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
};

function getRarityLabel(rarity: CosmeticRarity, language: AppLanguage): string {
  switch (rarity) {
    case 'legendary':
      return pickLocalizedText('افسانه‌ای', 'Legendary', language);
    case 'epic':
      return pickLocalizedText('حماسی', 'Epic', language);
    case 'rare':
    default:
      return pickLocalizedText('کمیاب', 'Rare', language);
  }
}

function getCategoryLabel(category: CosmeticCategory, language: AppLanguage): string {
  switch (category) {
    case 'architecture_skin':
      return pickLocalizedText('معماری', 'Architecture', language);
    case 'dao_vfx':
      return pickLocalizedText('افکت دائو', 'Dao VFX', language);
    case 'planet_emblem':
      return pickLocalizedText('نشان سیاره', 'Emblems', language);
  }
}

export const CosmeticBattlePassPanel: React.FC<CosmeticBattlePassPanelProps> = ({
  cosmeticState,
  language = 'fa',
  onPurchaseCosmetic,
  onEquipCosmetic,
  onUnlockPremiumPass,
  onClaimTierReward,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');

  const direction = getLanguageDirection(language);
  const summary = evaluateCosmeticBattlePassSummary(cosmeticState);
  const ownedSet = new Set(cosmeticState.ownedCosmeticIds);
  const claimedFreeSet = new Set(cosmeticState.claimedFreeTiers);
  const claimedPremiumSet = new Set(cosmeticState.claimedPremiumTiers);

  const canAffordPremium = cosmeticState.stardustBalance >= PREMIUM_COSMETIC_PASS_COST;
  const xpPercent = Math.max(
    0,
    Math.min(100, Math.round((summary.xpIntoCurrentTier / XP_PER_BATTLE_PASS_TIER) * 100)),
  );

  const filteredCatalog =
    selectedCategory === 'all'
      ? COSMETIC_CATALOG
      : COSMETIC_CATALOG.filter((item) => item.category === selectedCategory);

  const filterTabs: { id: CategoryFilter; labelFa: string; labelEn: string }[] = [
    { id: 'all', labelFa: 'همه', labelEn: 'All' },
    { id: 'architecture_skin', labelFa: 'معماری', labelEn: 'Architecture' },
    { id: 'dao_vfx', labelFa: 'افکت دائو', labelEn: 'Dao VFX' },
    { id: 'planet_emblem', labelFa: 'نشان سیاره', labelEn: 'Emblems' },
  ];

  return (
    <div
      dir={direction}
      className={`w-full max-w-3xl mx-auto bg-slate-900/95 border border-slate-700/80 rounded-2xl p-4 text-slate-100 shadow-xl space-y-4 font-sans ${
        direction === 'rtl' ? 'text-right' : 'text-left'
      }`}
    >
      {/* 1. Fair-Play Season Header */}
      <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-amber-400">
                {pickLocalizedText(
                  `فصل ${formatLocalizedNumber(cosmeticState.seasonNumber, language)}: ${cosmeticState.seasonNameFa}`,
                  `Season ${formatLocalizedNumber(cosmeticState.seasonNumber, language)}: ${cosmeticState.seasonNameEn}`,
                  language,
                )}
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                {pickLocalizedText(summary.fairPlayBadgeFa, summary.fairPlayBadgeEn, language)}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {pickLocalizedText(
                `قدرت رزمی اضافی: ${formatLocalizedNumber(summary.payToWinPowerDelta, language)} • کلکسیون تزئینی: ${formatLocalizedNumber(summary.ownedCount, language)} / ${formatLocalizedNumber(summary.totalCatalogCount, language)}`,
                `Extra Combat Power: ${formatLocalizedNumber(summary.payToWinPowerDelta, language)} • Cosmetics Owned: ${formatLocalizedNumber(summary.ownedCount, language)} / ${formatLocalizedNumber(summary.totalCatalogCount, language)}`,
                language,
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="px-3 py-1.5 rounded-xl bg-slate-900/90 border border-amber-500/40 text-xs">
              <span className="text-slate-400">
                {pickLocalizedText('غبار ستاره‌ای:', 'Stardust:', language)}{' '}
              </span>
              <span className="font-bold text-amber-300">
                {formatLocalizedNumber(cosmeticState.stardustBalance, language)}
              </span>
            </div>

            {!cosmeticState.premiumPassUnlocked ? (
              <button
                type="button"
                disabled={!canAffordPremium}
                onClick={onUnlockPremiumPass}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition border ${
                  canAffordPremium
                    ? 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/70 text-amber-200 cursor-pointer'
                    : 'bg-slate-900/60 border-slate-700 text-slate-500 cursor-not-allowed'
                }`}
              >
                {pickLocalizedText(
                  `باز کردن مسیر ویژه تزئینی (${formatLocalizedNumber(PREMIUM_COSMETIC_PASS_COST, language)} غبار)`,
                  `Unlock Cosmetic Pass (${formatLocalizedNumber(PREMIUM_COSMETIC_PASS_COST, language)} Stardust)`,
                  language,
                )}
              </button>
            ) : (
              <span className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/40">
                {pickLocalizedText('مسیر ویژه تزئینی فعال', 'Cosmetic Pass Active', language)}
              </span>
            )}
          </div>
        </div>

        {/* Tier & XP Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span className="font-semibold">
              {pickLocalizedText(
                `سطح بتل‌پس: ${formatLocalizedNumber(summary.currentTier, language)} / ${formatLocalizedNumber(summary.maxTier, language)}`,
                `Battle Pass Tier: ${formatLocalizedNumber(summary.currentTier, language)} / ${formatLocalizedNumber(summary.maxTier, language)}`,
                language,
              )}
            </span>
            <span className="text-slate-400">
              {formatLocalizedNumber(summary.xpIntoCurrentTier, language)} /{' '}
              {formatLocalizedNumber(XP_PER_BATTLE_PASS_TIER, language)} XP
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-950 rounded-full overflow-hidden border border-slate-700/60">
            <div
              className="h-full bg-gradient-to-r from-amber-500 via-yellow-400 to-emerald-400 transition-all duration-300"
              style={{ width: `${xpPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* 2. Seasonal Battle Pass Track (Tiers 1-10) */}
      <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-sky-400">
            {pickLocalizedText(
              'مسیر فصلی بتل‌پس (سطح ۱ تا ۱۰)',
              'Seasonal Battle Pass Track (Tiers 1–10)',
              language,
            )}
          </h3>
          <span className="text-xs text-slate-400">
            {pickLocalizedText(
              `قابل دریافت: ${formatLocalizedNumber(summary.claimableFreeCount + summary.claimablePremiumCount, language)}`,
              `Claimable: ${formatLocalizedNumber(summary.claimableFreeCount + summary.claimablePremiumCount, language)}`,
              language,
            )}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
          {BATTLE_PASS_TIERS.map((tierSpec) => {
            const unlocked = summary.currentTier >= tierSpec.tier;
            const freeClaimed = claimedFreeSet.has(tierSpec.tier);
            const premiumClaimed = claimedPremiumSet.has(tierSpec.tier);
            const canClaimFree = unlocked && !freeClaimed;
            const canClaimPremium =
              unlocked && cosmeticState.premiumPassUnlocked && !premiumClaimed;

            return (
              <div
                key={tierSpec.tier}
                className={`rounded-xl border p-2.5 space-y-2 text-xs ${
                  unlocked
                    ? 'bg-slate-900/85 border-slate-600/80'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-300">
                    {pickLocalizedText(
                      `سطح ${formatLocalizedNumber(tierSpec.tier, language)}`,
                      `Tier ${formatLocalizedNumber(tierSpec.tier, language)}`,
                      language,
                    )}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {formatLocalizedNumber(tierSpec.requiredXp, language)} XP
                  </span>
                </div>

                {/* Free Track Row */}
                <div className="flex items-center justify-between gap-2 bg-slate-800/70 rounded-lg px-2 py-1.5 border border-slate-700/60">
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-wide text-emerald-400 font-semibold">
                      {pickLocalizedText('مسیر رایگان', 'Free Track', language)}
                    </div>
                    <div className="text-slate-200 truncate">
                      {pickLocalizedText(
                        tierSpec.freeRewardTitleFa,
                        tierSpec.freeRewardTitleEn,
                        language,
                      )}
                    </div>
                  </div>
                  {freeClaimed ? (
                    <span className="shrink-0 px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-semibold">
                      {pickLocalizedText('دریافت شد', 'Claimed', language)}
                    </span>
                  ) : canClaimFree ? (
                    <button
                      type="button"
                      onClick={() => onClaimTierReward(tierSpec.tier, 'free')}
                      className="shrink-0 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold transition cursor-pointer"
                    >
                      {pickLocalizedText('دریافت', 'Claim', language)}
                    </button>
                  ) : (
                    <span className="shrink-0 px-2 py-0.5 rounded bg-slate-800 text-slate-500 border border-slate-700 text-[10px]">
                      {pickLocalizedText('قفل', 'Locked', language)}
                    </span>
                  )}
                </div>

                {/* Premium Cosmetic Track Row */}
                <div className="flex items-center justify-between gap-2 bg-slate-800/70 rounded-lg px-2 py-1.5 border border-amber-500/25">
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-wide text-amber-400 font-semibold">
                      {pickLocalizedText('مسیر ویژه تزئینی', 'Premium Cosmetic', language)}
                    </div>
                    <div className="text-slate-200 truncate">
                      {pickLocalizedText(
                        tierSpec.premiumRewardTitleFa,
                        tierSpec.premiumRewardTitleEn,
                        language,
                      )}
                    </div>
                  </div>
                  {premiumClaimed ? (
                    <span className="shrink-0 px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-semibold">
                      {pickLocalizedText('دریافت شد', 'Claimed', language)}
                    </span>
                  ) : canClaimPremium ? (
                    <button
                      type="button"
                      onClick={() => onClaimTierReward(tierSpec.tier, 'premium')}
                      className="shrink-0 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold transition cursor-pointer"
                    >
                      {pickLocalizedText('دریافت', 'Claim', language)}
                    </button>
                  ) : (
                    <span className="shrink-0 px-2 py-0.5 rounded bg-slate-800 text-slate-500 border border-slate-700 text-[10px]">
                      {pickLocalizedText('قفل', 'Locked', language)}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Cosmetic Store & Wardrobe */}
      <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-indigo-300">
            {pickLocalizedText(
              'فروشگاه و کمد تزئینی (بدون تاثیر بر قدرت)',
              'Cosmetic Store & Wardrobe (Zero Power Bonus)',
              language,
            )}
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {filterTabs.map((tab) => {
              const active = selectedCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSelectedCategory(tab.id)}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                    active
                      ? 'bg-indigo-500/25 border-indigo-400 text-indigo-200'
                      : 'bg-slate-900/70 border-slate-700 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {pickLocalizedText(tab.labelFa, tab.labelEn, language)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {filteredCatalog.map((item) => {
            const isOwned = ownedSet.has(item.id);
            const isEquipped = cosmeticState.equippedByCategory[item.category] === item.id;
            const canAfford = cosmeticState.stardustBalance >= item.stardustCost;

            return (
              <div
                key={item.id}
                className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 transition ${
                  isEquipped
                    ? 'bg-amber-500/10 border-amber-400/70'
                    : 'bg-slate-900/80 border-slate-700/70'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-8 h-8 rounded-lg shrink-0 border border-white/20 shadow-inner"
                      style={{ backgroundColor: item.accentHex }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-100 truncate">
                        {pickLocalizedText(item.nameFa, item.nameEn, language)}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {getCategoryLabel(item.category, language)}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${RARITY_STYLES[item.rarity]}`}
                  >
                    {getRarityLabel(item.rarity, language)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-700/60 text-xs">
                  <span className="text-amber-300 font-semibold">
                    {formatLocalizedNumber(item.stardustCost, language)}{' '}
                    {pickLocalizedText('غبار', 'Stardust', language)}
                  </span>

                  {isOwned ? (
                    <button
                      type="button"
                      onClick={() =>
                        onEquipCosmetic(isEquipped ? null : item.id, item.category)
                      }
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        isEquipped
                          ? 'bg-slate-700 hover:bg-slate-600 text-slate-100'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      }`}
                    >
                      {isEquipped
                        ? pickLocalizedText('برداشتن', 'Unequip', language)
                        : pickLocalizedText('تجهیز', 'Equip', language)}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onPurchaseCosmetic(item.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                        canAfford
                          ? 'bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer'
                          : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                      }`}
                    >
                      {pickLocalizedText('خرید', 'Buy', language)}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Recent Cosmetic & Pass Log */}
      <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5 space-y-2">
        <h3 className="text-sm font-bold text-slate-200">
          {pickLocalizedText(
            'گزارش اخیر فروشگاه و بتل‌پس',
            'Recent Cosmetic & Pass Log',
            language,
          )}
        </h3>
        {cosmeticState.recentLogs.length === 0 ? (
          <p className="text-xs text-slate-400">
            {pickLocalizedText(
              'هنوز رویداد تزئینی ثبت نشده است.',
              'No cosmetic or battle pass events recorded yet.',
              language,
            )}
          </p>
        ) : (
          <ul className="space-y-1.5 text-xs">
            {cosmeticState.recentLogs.map((entry) => (
              <li
                key={entry.id}
                className="flex items-center justify-between gap-2 bg-slate-900/70 border border-slate-700/60 rounded-lg px-2.5 py-1.5"
              >
                <span className="text-slate-200">
                  {pickLocalizedText(entry.titleFa, entry.titleEn, language)}
                </span>
                <span className="shrink-0 text-[11px] text-slate-400">
                  {pickLocalizedText(
                    `سال ${formatLocalizedNumber(entry.year, language)}`,
                    `Year ${formatLocalizedNumber(entry.year, language)}`,
                    language,
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default CosmeticBattlePassPanel;
