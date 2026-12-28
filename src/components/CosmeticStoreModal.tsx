import React, { useEffect, useMemo, useState } from 'react';
import {
  filterCosmeticCatalog,
  type CosmeticCategory,
  type CosmeticItemSpec,
  type CosmeticRarity,
  type EquippedCosmeticsMap,
} from '../utils/cosmeticStoreEngine';

export interface CosmeticStoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  crystals: number;
  ownedIds: readonly string[];
  equipped: EquippedCosmeticsMap;
  onPurchase: (itemId: string) => void;
  onToggleEquip: (itemId: string) => void;
  feedbackMessageFa?: string | null;
  onPlaySfx?: (kind: 'click' | 'purchase' | 'equip') => void;
}

interface CategoryFilterOption {
  id: CosmeticCategory;
  labelFa: string;
}

const CATEGORY_FILTERS: readonly CategoryFilterOption[] = [
  { id: 'all', labelFa: 'همه' },
  { id: 'arch_skin', labelFa: 'معماری' },
  { id: 'race_skin', labelFa: 'نژادها' },
  { id: 'dao_effect', labelFa: 'افکت دائو' },
  { id: 'atmosphere_theme', labelFa: 'اتمسفر' },
];

const RARITY_STYLES: Record<
  CosmeticRarity,
  { labelFa: string; badgeClass: string }
> = {
  common: {
    labelFa: 'معمولی',
    badgeClass: 'border-slate-500/45 bg-slate-500/15 text-slate-200',
  },
  rare: {
    labelFa: 'کمیاب',
    badgeClass: 'border-sky-400/45 bg-sky-500/15 text-sky-200',
  },
  epic: {
    labelFa: 'حماسی',
    badgeClass: 'border-violet-400/45 bg-violet-500/15 text-violet-200',
  },
  mythic: {
    labelFa: 'اسطوره‌ای',
    badgeClass: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
  },
};

const CATEGORY_BADGE_LABELS: Record<CosmeticItemSpec['category'], string> = {
  arch_skin: 'معماری',
  race_skin: 'نژادها',
  dao_effect: 'افکت دائو',
  atmosphere_theme: 'اتمسفر',
};

function safeCrystalInt(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.floor(value);
}

const CosmeticVisualSwatch: React.FC<{ item: CosmeticItemSpec }> = ({ item }) => {
  const gradId = `fair-cosmetic-grad-${item.id}`;
  const glowId = `fair-cosmetic-glow-${item.id}`;

  return (
    <div
      className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-950/90 shadow-inner"
      aria-hidden="true"
    >
      <svg viewBox="0 0 56 56" className="h-12 w-12">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={item.previewHex} />
            <stop offset="100%" stopColor={item.secondaryHex} />
          </linearGradient>
          <radialGradient id={glowId} cx="50%" cy="40%" r="55%">
            <stop offset="0%" stopColor={item.secondaryHex} stopOpacity="0.45" />
            <stop offset="100%" stopColor={item.previewHex} stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="28" cy="28" r="25" fill={`url(#${glowId})`} />

        {item.category === 'arch_skin' && (
          <>
            <path
              d="M12 42h32v4H12zM16 26c0-7.5 5.4-13 12-13s12 5.5 12 13v16H16V26z"
              fill={`url(#${gradId})`}
            />
            <path
              d="M28 9l3 5h-6l3-5zM23 42V31a5 5 0 0 1 10 0v11"
              fill="#0F172A"
              fillOpacity="0.55"
            />
          </>
        )}

        {item.category === 'race_skin' && (
          <>
            <path
              d="M28 9l15 6v12c0 10-6.5 16.5-15 20-8.5-3.5-15-10-15-20V15l15-6z"
              fill={`url(#${gradId})`}
            />
            <path
              d="M28 16l7 4v7c0 5-3 8.5-7 10.5-4-2-7-5.5-7-10.5v-7l7-4z"
              fill="#FFFFFF"
              fillOpacity="0.22"
            />
          </>
        )}

        {item.category === 'dao_effect' && (
          <>
            <circle
              cx="28"
              cy="28"
              r="18"
              fill="none"
              stroke={`url(#${gradId})`}
              strokeWidth="3.5"
              strokeDasharray="6 3"
            />
            <circle cx="28" cy="28" r="10" fill={`url(#${gradId})`} />
            <circle cx="28" cy="28" r="4" fill="#FFFFFF" fillOpacity="0.7" />
          </>
        )}

        {item.category === 'atmosphere_theme' && (
          <>
            <circle cx="28" cy="28" r="19" fill={`url(#${gradId})`} />
            <path
              d="M10 31c6-6 14-6 19-2s12 4 17-2c-2 11-10 19-18 19-9 0-16-6-18-15z"
              fill="#0F172A"
              fillOpacity="0.38"
            />
            <circle cx="21" cy="19" r="3.5" fill="#FFFFFF" fillOpacity="0.55" />
          </>
        )}
      </svg>
    </div>
  );
};

export const CosmeticStoreModal: React.FC<CosmeticStoreModalProps> = ({
  isOpen,
  onClose,
  crystals,
  ownedIds,
  equipped,
  onPurchase,
  onToggleEquip,
  feedbackMessageFa,
  onPlaySfx,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<CosmeticCategory>('all');
  const [onlyOwned, setOnlyOwned] = useState(false);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const safeCrystals = safeCrystalInt(crystals);

  const ownedSet = useMemo(() => new Set<string>(ownedIds ?? []), [ownedIds]);

  const visibleItems = useMemo(
    () =>
      filterCosmeticCatalog({
        category: selectedCategory,
        ownedIds,
        onlyOwned,
      }),
    [selectedCategory, ownedIds, onlyOwned],
  );

  if (!isOpen) {
    return null;
  }

  return (
    <div
      dir="rtl"
      lang="fa"
      role="dialog"
      aria-modal="true"
      aria-label="فروشگاه تزئینی"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 backdrop-blur-sm md:items-center md:p-6"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-slate-700/90 bg-slate-950 text-slate-100 shadow-2xl shadow-black/70 md:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Mobile Sheet Grabber */}
        <div className="flex justify-center pt-2.5 pb-1 md:hidden" aria-hidden="true">
          <div className="h-1.5 w-10 rounded-full bg-slate-700" />
        </div>

        {/* Header: Title, Fair-Play Badge & Crystal Balance */}
        <header className="flex flex-col gap-3 border-b border-slate-800/90 bg-slate-900/75 px-4 py-3.5 md:px-6 md:py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-base font-extrabold tracking-tight text-amber-100 md:text-lg">
                ✨ فروشگاه تزئینی
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-400">
                اسکین معماری، پوسته نژادها، جلوه‌های دائو و تم‌های اتمسفر
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                onPlaySfx?.('click');
                onClose();
              }}
              className="min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border border-slate-700 bg-slate-800/90 px-4 py-2 text-xs font-bold text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800 hover:text-white active:scale-[0.98]"
            >
              بستن
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Fair-Play Trust Badge */}
            <div
              role="note"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200"
            >
              <span aria-hidden="true">🛡️</span>
              <span>کاملاً تزئینی — بدون Pay-to-Win</span>
            </div>

            {/* Crystal Balance */}
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-bold text-cyan-200 tabular-nums">
              <span aria-hidden="true">💎</span>
              <span>موجودی کریستال:</span>
              <span className="text-sm font-black text-cyan-100">
                {safeCrystals.toLocaleString('fa-IR')}
              </span>
            </div>
          </div>

          {feedbackMessageFa && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-100"
            >
              {feedbackMessageFa}
            </div>
          )}
        </header>

        {/* Single-Row Horizontally Scrollable RTL Category Filter Pills */}
        <nav
          aria-label="فیلتر دسته‌بندی فروشگاه تزئینی"
          className="flex flex-nowrap items-center gap-2 overflow-x-auto border-b border-slate-800/80 bg-slate-900/45 px-4 py-2.5 md:px-6"
        >
          {CATEGORY_FILTERS.map((filter) => {
            const isActive = selectedCategory === filter.id;
            return (
              <button
                key={filter.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => {
                  onPlaySfx?.('click');
                  setSelectedCategory(filter.id);
                }}
                className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors active:scale-[0.98] ${
                  isActive
                    ? 'border-amber-400/70 bg-amber-500/20 text-amber-100 shadow-sm'
                    : 'border-slate-800 bg-slate-900/85 text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                {filter.labelFa}
              </button>
            );
          })}

          <button
            type="button"
            aria-pressed={onlyOwned}
            onClick={() => {
              onPlaySfx?.('click');
              setOnlyOwned((prev) => !prev);
            }}
            className={`ms-auto min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors active:scale-[0.98] ${
              onlyOwned
                ? 'border-emerald-400/65 bg-emerald-500/20 text-emerald-100'
                : 'border-slate-800 bg-slate-900/85 text-slate-400 hover:border-slate-700 hover:text-slate-200'
            }`}
          >
            {`دارایی من (${ownedSet.size.toLocaleString('fa-IR')})`}
          </button>
        </nav>

        {/* Cosmetic Catalog Grid */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6">
          {visibleItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/50 px-6 py-10 text-center">
              <p className="text-sm font-bold text-slate-200">
                هنوز آیتمی در این فیلتر ندارید.
              </p>
              <p className="mt-1 text-xs text-slate-400">
                فیلتر «دارایی من» را خاموش کنید تا همه طرح‌های تزئینی نمایش داده شوند.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:gap-4">
              {visibleItems.map((item) => {
                const isOwned = ownedSet.has(item.id);
                const isEquipped = isOwned && equipped[item.category] === item.id;
                const price = safeCrystalInt(item.priceCrystals);
                const canAfford = safeCrystals >= price;
                const deficit = Math.max(0, price - safeCrystals);
                const rarity = RARITY_STYLES[item.rarity];

                return (
                  <article
                    key={item.id}
                    className={`flex flex-col justify-between gap-3.5 rounded-2xl border p-4 transition-colors ${
                      isEquipped
                        ? 'border-emerald-400/60 bg-emerald-950/25 shadow-md shadow-emerald-950/40'
                        : 'border-slate-800 bg-slate-900/75 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <CosmeticVisualSwatch item={item} />

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex shrink-0 items-center rounded-lg border px-2 py-0.5 text-[10.5px] font-bold ${rarity.badgeClass}`}
                          >
                            {rarity.labelFa}
                          </span>
                          <span className="inline-flex shrink-0 items-center rounded-lg border border-slate-700/80 bg-slate-800/70 px-2 py-0.5 text-[10.5px] font-semibold text-slate-300">
                            {CATEGORY_BADGE_LABELS[item.category]}
                          </span>
                        </div>

                        <h3 className="mt-1.5 text-sm font-extrabold leading-snug text-slate-100">
                          {item.titleFa}
                        </h3>

                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-400">
                          {item.descriptionFa}
                        </p>
                      </div>
                    </div>

                    <div className="pt-1">
                      {isEquipped ? (
                        <button
                          type="button"
                          onClick={() => {
                            onPlaySfx?.('equip');
                            onToggleEquip(item.id);
                          }}
                          className="min-h-[44px] w-full rounded-xl border border-emerald-400/60 bg-emerald-500/20 px-4 py-2 text-xs font-extrabold text-emerald-100 transition-colors hover:bg-emerald-500/30 active:scale-[0.98]"
                        >
                          ✓ تجهیز شده · لغو تجهیز
                        </button>
                      ) : isOwned ? (
                        <button
                          type="button"
                          onClick={() => {
                            onPlaySfx?.('equip');
                            onToggleEquip(item.id);
                          }}
                          className="min-h-[44px] w-full rounded-xl border border-amber-400/60 bg-amber-500/20 px-4 py-2 text-xs font-extrabold text-amber-100 transition-colors hover:bg-amber-500/30 active:scale-[0.98]"
                        >
                          تجهیز طرح تزئینی
                        </button>
                      ) : (
                        <div className="flex flex-col gap-1.5">
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => {
                              onPlaySfx?.('purchase');
                              onPurchase(item.id);
                            }}
                            className={`min-h-[44px] w-full rounded-xl border px-4 py-2 text-xs font-extrabold tabular-nums transition-colors ${
                              canAfford
                                ? 'border-cyan-400/55 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30 active:scale-[0.98]'
                                : 'cursor-not-allowed border-slate-800 bg-slate-900/90 text-slate-500'
                            }`}
                          >
                            {`خرید — ${price.toLocaleString('fa-IR')} کریستال`}
                          </button>
                          {!canAfford && (
                            <p className="text-center text-[11px] font-medium text-slate-500 tabular-nums">
                              {`نیاز به ${deficit.toLocaleString('fa-IR')} کریستال بیشتر`}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CosmeticStoreModal;
