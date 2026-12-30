import { describe, expect, it } from 'vitest';
import {
  formatCompactResourceValue,
  formatResourceRateFa,
  partitionHudResources,
  resolveTopBarLayoutPlan,
  type HudResourceSummaryItem,
} from '../hudAntiOverlapLayoutEngine';
import { resolveViewportMetrics } from '../touchViewportGuardEngine';

describe('hudAntiOverlapLayoutEngine', () => {
  describe('resolveTopBarLayoutPlan', () => {
    it('returns distinct, safe layout plans for compact_mobile, tablet, and desktop', () => {
      const mobileMetrics = resolveViewportMetrics(390, 844);
      const tabletMetrics = resolveViewportMetrics(900, 1024);
      const desktopMetrics = resolveViewportMetrics(1440, 900);

      const mobilePlan = resolveTopBarLayoutPlan(mobileMetrics);
      const tabletPlan = resolveTopBarLayoutPlan(tabletMetrics);
      const desktopPlan = resolveTopBarLayoutPlan(desktopMetrics);

      expect(mobilePlan).toEqual({
        maxPrimaryResourcesVisible: 3,
        stackSecondaryControls: true,
        showCompactStatusChips: true,
        topBarGapClass: 'gap-1.5',
        drawerMaxColumns: 1,
      });

      expect(tabletPlan).toEqual({
        maxPrimaryResourcesVisible: 4,
        stackSecondaryControls: false,
        showCompactStatusChips: true,
        topBarGapClass: 'gap-2',
        drawerMaxColumns: 2,
      });

      expect(desktopPlan).toEqual({
        maxPrimaryResourcesVisible: 5,
        stackSecondaryControls: false,
        showCompactStatusChips: false,
        topBarGapClass: 'gap-2.5',
        drawerMaxColumns: 3,
      });

      // Distinct across all three tiers
      expect(mobilePlan).not.toEqual(tabletPlan);
      expect(tabletPlan).not.toEqual(desktopPlan);
      expect(mobilePlan).not.toEqual(desktopPlan);
    });

    it('falls back safely when given invalid or sanitized viewport metrics', () => {
      const fallbackMetrics = resolveViewportMetrics(Number.NaN, -50);
      expect(resolveTopBarLayoutPlan(fallbackMetrics)).toEqual({
        maxPrimaryResourcesVisible: 3,
        stackSecondaryControls: true,
        showCompactStatusChips: true,
        topBarGapClass: 'gap-1.5',
        drawerMaxColumns: 1,
      });
    });
  });

  describe('formatCompactResourceValue', () => {
    it('handles NaN, Infinity, -Infinity, and zero safely', () => {
      expect(formatCompactResourceValue(Number.NaN)).toBe('0');
      expect(formatCompactResourceValue(Number.POSITIVE_INFINITY)).toBe('0');
      expect(formatCompactResourceValue(Number.NEGATIVE_INFINITY)).toBe('0');
      expect(formatCompactResourceValue(0)).toBe('0');
      expect(formatCompactResourceValue(-0)).toBe('0');
    });

    it('keeps integers under 10,000 exact including negatives', () => {
      expect(formatCompactResourceValue(1)).toBe('1');
      expect(formatCompactResourceValue(420)).toBe('420');
      expect(formatCompactResourceValue(1250)).toBe('1250');
      expect(formatCompactResourceValue(9999)).toBe('9999');
      expect(formatCompactResourceValue(-450)).toBe('-450');
      expect(formatCompactResourceValue(-9999)).toBe('-9999');
    });

    it('formats thousands, millions, and billions cleanly with compact suffixes', () => {
      expect(formatCompactResourceValue(10_000)).toBe('10K');
      expect(formatCompactResourceValue(12_400)).toBe('12.4K');
      expect(formatCompactResourceValue(125_000)).toBe('125K');
      expect(formatCompactResourceValue(999_990)).toBe('1M');
      expect(formatCompactResourceValue(1_000_000)).toBe('1M');
      expect(formatCompactResourceValue(1_180_000)).toBe('1.18M');
      expect(formatCompactResourceValue(1_200_000)).toBe('1.2M');
      expect(formatCompactResourceValue(-15_400)).toBe('-15.4K');
      expect(formatCompactResourceValue(-1_180_000)).toBe('-1.18M');
      expect(formatCompactResourceValue(2_500_000_000)).toBe('2.5B');
    });
  });

  describe('formatResourceRateFa', () => {
    it('formats positive, negative, zero, and large rates in Persian cycle notation', () => {
      expect(formatResourceRateFa(12)).toBe('+12/سال');
      expect(formatResourceRateFa(-5)).toBe('-5/سال');
      expect(formatResourceRateFa(0)).toBe('0/سال');
      expect(formatResourceRateFa(-0)).toBe('0/سال');
      expect(formatResourceRateFa(15_400)).toBe('+15.4K/سال');
      expect(formatResourceRateFa(-1_180_000)).toBe('-1.18M/سال');
    });

    it('guards undefined, NaN, and Infinity safely as 0/سال', () => {
      expect(formatResourceRateFa(undefined)).toBe('0/سال');
      expect(formatResourceRateFa(Number.NaN)).toBe('0/سال');
      expect(formatResourceRateFa(Number.POSITIVE_INFINITY)).toBe('0/سال');
      expect(formatResourceRateFa(Number.NEGATIVE_INFINITY)).toBe('0/سال');
    });
  });

  describe('partitionHudResources', () => {
    const sampleItems: ReadonlyArray<HudResourceSummaryItem> = [
      { id: 'power', labelFa: 'قدرت نظامی', amount: 500, category: 'strategic' },
      { id: 'gold', labelFa: 'سکه طلا', amount: 1200, ratePerCycle: 45, category: 'primary' },
      { id: 'soul', labelFa: 'جوهر روح', amount: 30, category: 'special' },
      { id: 'diamonds', labelFa: 'الماس', amount: 75, category: 'primary' },
      { id: 'energy', labelFa: 'انرژی سیاره', amount: 800, capacity: 1000, ratePerCycle: 18, category: 'primary' },
      { id: 'wisdom', labelFa: 'خرد', amount: 210, ratePerCycle: 6, category: 'strategic' },
      { id: 'population', labelFa: 'جمعیت', amount: 1500, capacity: 2000, ratePerCycle: 12, category: 'primary' },
    ];

    it('caps primaryStrip to maxPrimary, prioritizes primary category, and computes hiddenCount accurately', () => {
      const result = partitionHudResources(sampleItems, 3);

      expect(result.primaryStrip.map((i) => i.id)).toEqual(['gold', 'diamonds', 'energy']);
      expect(result.hiddenCount).toBe(4);
      expect(result.allItems).toHaveLength(sampleItems.length);
      expect(result.allItems.map((i) => i.id)).toEqual(sampleItems.map((i) => i.id));
    });

    it('fills remaining slots with strategic then special items when maxPrimary exceeds primary count', () => {
      const result = partitionHudResources(sampleItems, 5);

      expect(result.primaryStrip.map((i) => i.id)).toEqual([
        'gold',
        'diamonds',
        'energy',
        'population',
        'power',
      ]);
      expect(result.hiddenCount).toBe(2);
      expect(result.allItems).toHaveLength(7);
    });

    it('handles maxPrimary >= items.length, zero, negative, and non-finite limits safely', () => {
      const full = partitionHudResources(sampleItems, 20);
      expect(full.primaryStrip).toHaveLength(sampleItems.length);
      expect(full.hiddenCount).toBe(0);

      const zero = partitionHudResources(sampleItems, 0);
      expect(zero.primaryStrip).toEqual([]);
      expect(zero.hiddenCount).toBe(sampleItems.length);
      expect(zero.allItems).toHaveLength(sampleItems.length);

      const nanLimit = partitionHudResources(sampleItems, Number.NaN);
      expect(nanLimit.primaryStrip).toEqual([]);
      expect(nanLimit.hiddenCount).toBe(sampleItems.length);

      const negativeLimit = partitionHudResources(sampleItems, -3);
      expect(negativeLimit.primaryStrip).toEqual([]);
      expect(negativeLimit.hiddenCount).toBe(sampleItems.length);

      const empty = partitionHudResources([], 3);
      expect(empty.primaryStrip).toEqual([]);
      expect(empty.allItems).toEqual([]);
      expect(empty.hiddenCount).toBe(0);
    });
  });
});
