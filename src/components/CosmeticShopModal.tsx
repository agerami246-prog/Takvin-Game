import React, { useMemo, useState } from 'react';
import {
  getCosmeticCatalog,
  type CosmeticCategoryId,
  type LegacyCosmeticItemSpec as CosmeticItemSpec,
  type PlayerCosmeticsState,
} from '../utils/cosmeticStoreEngine';

export interface CosmeticShopModalProps {
  cosmeticsState: PlayerCosmeticsState;
  onPurchaseItem: (itemId: string) => void;
  onEquipItem: (itemId: string) => void;
  onClose: () => void;
}

interface CategoryTabSpec {
  id: CosmeticCategoryId;
  labelFa: string;
}

const CATEGORY_TABS: readonly CategoryTabSpec[] = [
  { id: 'capital_skin', labelFa: 'معماری پایتخت' },
  { id: 'race_hero_skin', labelFa: 'پوسته نژاد و قهرمان' },
  { id: 'dao_vfx', labelFa: 'افکت قوانین دائو' },
  { id: 'planet_atmosphere', labelFa: 'اتمسفر سیاره' },
];

const RARITY_META: Record<
  CosmeticItemSpec['rarity'],
  { labelFa: string; pillClass: string }
> = {
  rare: {
    labelFa: 'کمیاب',
    pillClass: 'border-sky-400/35 bg-sky-500/15 text-sky-200',
  },
  epic: {
    labelFa: 'حماسی',
    pillClass: 'border-violet-400/35 bg-violet-500/15 text-violet-200',
  },
  mythic: {
    labelFa: 'اسطوره‌ای',
    pillClass: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
  },
};

function formatSafeInt(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.floor(value);
}

const DualToneSwatch: React.FC<{ item: CosmeticItemSpec }> = ({ item }) => {
  const gradId = `cosmetic-swatch-${item.id}`;
  const haloColor = item.atmosphereHex ?? item.accentHex;

  return (
    <div
      className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-950/90"
      aria-hidden="true"
    >
      <svg viewBox="0 0 48 48" className="h-10 w-10">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={item.primaryHex} />
            <stop offset="55%" stopColor={item.primaryHex} />
            <stop offset="55%" stopColor={item.accentHex} />
            <stop offset="100%" stopColor={item.accentHex} />
          </linearGradient>
        </defs>
        <circle
          cx="24"
          cy="24"
          r="21"
          fill="none"
          stroke={haloColor}
          strokeOpacity="0.4"
          strokeWidth="1.5"
        />
        <circle cx="24" cy="24" r="16" fill={`url(#${gradId})`} />
        <circle
          cx="18"
          cy="17"
          r="4.5"
          fill="#FFFFFF"
          fillOpacity="0.22"
        />
      </svg>
    </div>
  );
};

export const CosmeticShopModal: React.FC<CosmeticShopModalProps> = ({
  cosmeticsState,
  onPurchaseItem,
  onEquipItem,
  onClose,
}) => {
  const [activeCategory, setActiveCategory] =
    useState<CosmeticCategoryId>('capital_skin');

  const catalog = useMemo(() => getCosmeticCatalog(), []);
  const ownedSet = useMemo(
    () => new Set<string>(cosmeticsState.ownedIds ?? []),
    [cosmeticsState.ownedIds],
  );

  const filteredItems = useMemo(
    () => catalog.filter((item) => item.category === activeCategory),
    [catalog, activeCategory],
  );

  const safeShards = formatSafeInt(cosmeticsState.cosmicShards);
  const equippedIdForCategory =
    cosmeticsState.equippedByCategory?.[activeCategory];

  return (
    <div
      dir="rtl"
      lang="fa"
      role="dialog"
      aria-modal="true"
      aria-label="فروشگاه تزئینی معمار"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 backdrop-blur-sm md:items-center md:p-6"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-slate-800 bg-slate-950 text-slate-100 shadow-2xl shadow-black/60 md:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Sheet Handle */}
        <div className="flex justify-center pt-2.5 pb-1 md:hidden" aria-hidden="true">
          <div className="h-1.5 w-10 rounded-full bg-slate-700" />
        </div>

        {/* Header */}
        <header className="flex flex-col gap-2.5 border-b border-slate-800/90 bg-slate-900/70 px-4 py-3.5 md:px-6 md:py-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="truncate text-base font-bold tracking-tight text-amber-100 md:text-lg">
              ✨ فروشگاه تزئینی معمار
            </h2>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] shrink-0 whitespace-nowrap rounded-xl border border-slate-700 bg-slate-800/90 px-3.5 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            >
              بستن
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-cyan-200 tabular-nums">
              <span>کریستال کیهانی:</span>
              <span className="font-bold text-cyan-100">{safeShards}</span>
            </div>

            <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-200/90">
              بدون تأثیر روی قدرت نبرد — ۱۰۰٪ تزئینی
            </span>
          </div>
        </header>

        {/* Horizontal Category Tabs */}
        <nav
          aria-label="دسته‌بندی ظاهرهای تزئینی"
          className="flex gap-2 overflow-x-auto border-b border-slate-800/80 bg-slate-900/40 px-4 py-2.5 md:px-6"
        >
          {CATEGORY_TABS.map((tab) => {
            const isSelected = tab.id === activeCategory;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveCategory(tab.id)}
                aria-pressed={isSelected}
                className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
                  isSelected
                    ? 'border-amber-400/65 bg-amber-500/20 text-amber-100'
                    : 'border-slate-800 bg-slate-900/80 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                {tab.labelFa}
              </button>
            );
          })}
        </nav>

        {/* Scrollable 2-Column Card Grid */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:gap-4">
            {filteredItems.map((item) => {
              const isEquipped = equippedIdForCategory === item.id;
              const isOwned = Boolean(item.isDefaultFree) || ownedSet.has(item.id);
              const price = formatSafeInt(item.priceShards);
              const insufficientShards = !isOwned && safeShards < price;
              const deficit = Math.max(0, price - safeShards);
              const rarity = RARITY_META[item.rarity];

              return (
                <article
                  key={item.id}
                  className={`flex flex-col justify-between gap-3.5 rounded-2xl border p-4 transition-colors ${
                    isEquipped
                      ? 'border-emerald-500/45 bg-emerald-950/20'
                      : 'border-slate-800 bg-slate-900/75 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <DualToneSwatch item={item} />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="truncate text-sm font-bold text-slate-100">
                          {item.nameFa}
                        </h3>
                        <span
                          className={`shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${rarity.pillClass}`}
                        >
                          {rarity.labelFa}
                        </span>
                      </div>

                      <p
                        title={item.descriptionFa}
                        className="mt-1 line-clamp-1 text-xs text-slate-400"
                      >
                        {item.descriptionFa}
                      </p>
                    </div>
                  </div>

                  <div>
                    {isEquipped ? (
                      <div
                        role="status"
                        className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-200"
                      >
                        ✓ فعال روی سیاره
                      </div>
                    ) : isOwned ? (
                      <button
                        type="button"
                        onClick={() => onEquipItem(item.id)}
                        className="min-h-[44px] w-full whitespace-nowrap rounded-xl border border-amber-400/55 bg-amber-500/20 px-4 py-2 text-xs font-bold text-amber-100 transition-colors hover:bg-amber-500/30 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
                      >
                        تجهیز ظاهر
                      </button>
                    ) : (
                      <div className="flex flex-col gap-1.5">
                        <button
                          type="button"
                          disabled={insufficientShards}
                          onClick={() => onPurchaseItem(item.id)}
                          className={`min-h-[44px] w-full whitespace-nowrap rounded-xl px-4 py-2 text-xs font-bold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
                            insufficientShards
                              ? 'cursor-not-allowed border border-slate-800 bg-slate-900 text-slate-500'
                              : 'border border-cyan-400/50 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30 active:scale-[0.99]'
                          }`}
                        >
                          {`باز کردن (${price} کریستال)`}
                        </button>
                        {insufficientShards && (
                          <p className="text-center text-[11px] text-slate-500 tabular-nums">
                            {`نیاز به ${deficit} کریستال بیشتر`}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CosmeticShopModal;
