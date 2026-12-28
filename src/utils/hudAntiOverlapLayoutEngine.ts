/**
 * Pure, deterministic, SSR/test-safe HUD anti-overlap layout & resource-summary engine.
 *
 * Wave 3 — Phase 12: Computes responsive top-bar density budgets, partitions
 * resources into a slim primary strip + full expandable drawer list, and
 * formats compact values and per-cycle production rates safely.
 *
 * Zero side effects on import: safe to evaluate in Node, Vitest, and SSR environments.
 */

import {
  DEFAULT_VIEWPORT_HEIGHT,
  DEFAULT_VIEWPORT_WIDTH,
  resolveViewportMetrics,
  type ViewportMetrics,
  type ViewportTier,
} from './touchViewportGuardEngine';

export type HudResourceCategory = 'primary' | 'strategic' | 'special';

export type HudResourceSummaryItem = {
  readonly id: string;
  readonly labelFa: string;
  readonly icon?: string;
  readonly amount: number;
  readonly ratePerCycle?: number;
  readonly capacity?: number;
  readonly category: HudResourceCategory;
};

export type TopBarLayoutPlan = {
  readonly maxPrimaryResourcesVisible: number;
  readonly stackSecondaryControls: boolean;
  readonly showCompactStatusChips: boolean;
  readonly topBarGapClass: string;
  readonly drawerMaxColumns: 1 | 2 | 3;
};

export type PartitionedHudResources = {
  readonly primaryStrip: ReadonlyArray<HudResourceSummaryItem>;
  readonly allItems: ReadonlyArray<HudResourceSummaryItem>;
  readonly hiddenCount: number;
};

const COMPACT_MOBILE_LAYOUT_PLAN: TopBarLayoutPlan = Object.freeze({
  maxPrimaryResourcesVisible: 3,
  stackSecondaryControls: true,
  showCompactStatusChips: true,
  topBarGapClass: 'gap-1.5',
  drawerMaxColumns: 1,
});

const TABLET_LAYOUT_PLAN: TopBarLayoutPlan = Object.freeze({
  maxPrimaryResourcesVisible: 4,
  stackSecondaryControls: false,
  showCompactStatusChips: true,
  topBarGapClass: 'gap-2',
  drawerMaxColumns: 2,
});

const DESKTOP_LAYOUT_PLAN: TopBarLayoutPlan = Object.freeze({
  maxPrimaryResourcesVisible: 5,
  stackSecondaryControls: false,
  showCompactStatusChips: false,
  topBarGapClass: 'gap-2.5',
  drawerMaxColumns: 3,
});

const CATEGORY_PRIORITY: Record<HudResourceCategory, number> = {
  primary: 0,
  strategic: 1,
  special: 2,
};

function isValidViewportTier(value: unknown): value is ViewportTier {
  return value === 'compact_mobile' || value === 'tablet' || value === 'desktop';
}

function resolveSafeTier(metrics: ViewportMetrics | null | undefined): ViewportTier {
  if (metrics && typeof metrics === 'object') {
    if (isValidViewportTier(metrics.tier)) {
      return metrics.tier;
    }
    return resolveViewportMetrics(metrics.width, metrics.height).tier;
  }
  return resolveViewportMetrics(DEFAULT_VIEWPORT_WIDTH, DEFAULT_VIEWPORT_HEIGHT).tier;
}

function formatTrimmedDecimals(scaled: number, maxDecimals: number): string {
  const fixed = scaled.toFixed(maxDecimals);
  return fixed.replace(/\.0+$/, '').replace(/(\.\d*?[1-9])0+$/, '$1');
}

/**
 * Resolves a deterministic anti-overlap top-bar layout plan based on viewport tier.
 */
export function resolveTopBarLayoutPlan(metrics: ViewportMetrics): TopBarLayoutPlan {
  const tier = resolveSafeTier(metrics);

  if (tier === 'compact_mobile') {
    return { ...COMPACT_MOBILE_LAYOUT_PLAN };
  }
  if (tier === 'tablet') {
    return { ...TABLET_LAYOUT_PLAN };
  }
  return { ...DESKTOP_LAYOUT_PLAN };
}

/**
 * Safely formats finite numbers into compact readable strings:
 * - Guards `NaN`, `Infinity`, `-Infinity`, and non-number inputs as `'0'`.
 * - Keeps integers strictly under `10,000` exact (e.g., `0`, `42`, `9999`, `-450`).
 * - Formats `>= 10,000` into compact `K`, `M`, `B`, `T` notation (e.g., `12.4K`, `1.18M`).
 */
export function formatCompactResourceValue(value: number): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '0';
  }

  if (value === 0) {
    return '0';
  }

  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);

  if (abs < 10_000) {
    const normalized = Number.isInteger(abs) ? abs : Math.round(abs);
    if (normalized === 0) {
      return '0';
    }
    if (normalized < 10_000) {
      return `${sign}${normalized}`;
    }
    // Fractional value like 9999.7 rounded to 10_000
    return `${sign}10K`;
  }

  if (abs < 1_000_000) {
    const scaled = abs / 1_000;
    const rounded = Number(scaled.toFixed(1));
    if (rounded >= 1_000) {
      return `${sign}1M`;
    }
    return `${sign}${formatTrimmedDecimals(rounded, 1)}K`;
  }

  if (abs < 1_000_000_000) {
    const scaled = abs / 1_000_000;
    const rounded = Number(scaled.toFixed(2));
    if (rounded >= 1_000) {
      return `${sign}1B`;
    }
    return `${sign}${formatTrimmedDecimals(rounded, 2)}M`;
  }

  if (abs < 1_000_000_000_000) {
    const scaled = abs / 1_000_000_000;
    const rounded = Number(scaled.toFixed(2));
    if (rounded >= 1_000) {
      return `${sign}1T`;
    }
    return `${sign}${formatTrimmedDecimals(rounded, 2)}B`;
  }

  const scaled = abs / 1_000_000_000_000;
  return `${sign}${formatTrimmedDecimals(Number(scaled.toFixed(2)), 2)}T`;
}

/**
 * Formats per-cycle resource rate in Persian notation (e.g. `'+12/سال'`, `'-5/سال'`, `'0/سال'`).
 * Guards `undefined`, `NaN`, and non-finite inputs safely as `'0/سال'`.
 */
export function formatResourceRateFa(ratePerCycle?: number): string {
  if (typeof ratePerCycle !== 'number' || !Number.isFinite(ratePerCycle)) {
    return '0/سال';
  }

  const rounded = Math.round(ratePerCycle);
  if (!Number.isFinite(rounded) || rounded === 0) {
    return '0/سال';
  }

  const magnitude = formatCompactResourceValue(Math.abs(rounded));
  if (magnitude === '0') {
    return '0/سال';
  }

  return `${rounded > 0 ? '+' : '-'}${magnitude}/سال`;
}

/**
 * Deterministically partitions resources into a slim top-bar `primaryStrip`
 * (capped to `maxPrimary`, prioritizing `category: 'primary'`) while keeping
 * the complete list intact in `allItems` and accurately reporting `hiddenCount`.
 */
export function partitionHudResources(
  items: ReadonlyArray<HudResourceSummaryItem>,
  maxPrimary: number,
): PartitionedHudResources {
  const safeAllItems: ReadonlyArray<HudResourceSummaryItem> = Array.isArray(items)
    ? [...items]
    : [];

  const safeMaxPrimary =
    typeof maxPrimary === 'number' && Number.isFinite(maxPrimary) && maxPrimary > 0
      ? Math.floor(maxPrimary)
      : 0;

  if (safeAllItems.length === 0 || safeMaxPrimary === 0) {
    return {
      primaryStrip: [],
      allItems: safeAllItems,
      hiddenCount: safeAllItems.length,
    };
  }

  const ranked = safeAllItems
    .map((item, index) => ({
      item,
      index,
      rank: CATEGORY_PRIORITY[item.category] ?? 3,
    }))
    .sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.index - b.index));

  const primaryStrip = ranked.slice(0, safeMaxPrimary).map((entry) => entry.item);
  const hiddenCount = Math.max(0, safeAllItems.length - primaryStrip.length);

  return {
    primaryStrip,
    allItems: safeAllItems,
    hiddenCount,
  };
}
