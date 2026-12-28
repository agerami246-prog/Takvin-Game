import { describe, expect, it } from 'vitest';
import {
  OFFLINE_STATE_SCHEMA_VERSION,
  RESIDENTIAL_HOUSE_MAX_LEVEL,
  commitMasteredLawId,
  isLawOrbMastered,
  loadPersistedMasteredLawIds,
  mergeCosmeticPurchaseSafely,
  normalizeMasteredLawId,
  resolveHouseUpgradeState,
  savePersistedMasteredLawIds,
  selectNextNonRepeatingDecisionId,
} from '../offlineStateIntegrityEngine';

describe('offlineStateIntegrityEngine — Law-Orb Mastery Persistence', () => {
  it('canonicalizes law and sub-law IDs consistently', () => {
    expect(normalizeMasteredLawId('  DAO_42  ')).toBe('dao_42');
    expect(normalizeMasteredLawId('Sub-Law   7')).toBe('sub_law_7');
    expect(normalizeMasteredLawId('__dao--12__')).toBe('dao_12');
    expect(normalizeMasteredLawId('   ')).toBe('');
  });

  it('commits, deduplicates, and checks mastered sub-law IDs without mutating input', () => {
    const initial = ['  DAO_1 ', 'sub-law 2', 'dao_1'];
    const committed = commitMasteredLawId(initial, 'SUB_LAW_2');

    expect(committed).toEqual(['dao_1', 'sub_law_2']);
    expect(initial).toEqual(['  DAO_1 ', 'sub-law 2', 'dao_1']);

    const withNew = commitMasteredLawId(committed, '  Dao-99  ');
    expect(withNew).toEqual(['dao_1', 'sub_law_2', 'dao_99']);

    expect(isLawOrbMastered(withNew, 'DAO_99')).toBe(true);
    expect(isLawOrbMastered(withNew, '  sub-law   2  ')).toBe(true);
    expect(isLawOrbMastered(withNew, 'dao_100')).toBe(false);
    expect(isLawOrbMastered(undefined, 'dao_1')).toBe(false);
    expect(isLawOrbMastered(null, 'dao_1')).toBe(false);
    expect(commitMasteredLawId(null, 'dao_5')).toEqual(['dao_5']);
    expect(commitMasteredLawId(undefined, '   ')).toEqual([]);
  });

  it('handles SSR-safe storage persistence with schemaVersion 2', () => {
    expect(OFFLINE_STATE_SCHEMA_VERSION).toBe(2);
    // In Node/SSR test environment without window.localStorage, helpers must never throw
    expect(() => savePersistedMasteredLawIds('save_ssr_test', ['dao_1', 'DAO-2'])).not.toThrow();
    expect(Array.isArray(loadPersistedMasteredLawIds('save_ssr_test'))).toBe(true);
  });
});

describe('offlineStateIntegrityEngine — Decision Anti-Repeat Queue', () => {
  it('never returns the immediately previous decision when multiple decisions exist', () => {
    const allIds = ['crisis_virus', 'crisis_reactor', 'crisis_uprising', 'crisis_mutiny'];
    let history: ReadonlyArray<string> = [];
    let previousId: string | null = null;

    for (let step = 0; step < 32; step += 1) {
      const selection = selectNextNonRepeatingDecisionId(allIds, history, step * 3 + 1);
      expect(selection.nextId).not.toBeNull();
      if (previousId !== null) {
        expect(selection.nextId).not.toBe(previousId);
      }
      expect(selection.nextHistory.length).toBeLessThanOrEqual(
        Math.min(Math.max(1, allIds.length - 1), 6),
      );
      previousId = selection.nextId;
      history = selection.nextHistory;
    }
  });

  it('cycles cleanly across 2 decisions and larger pools without getting stuck', () => {
    const twoIds = ['dec_a', 'dec_b'];
    let history: ReadonlyArray<string> = [];
    const sequence: string[] = [];

    for (let i = 0; i < 8; i += 1) {
      const res = selectNextNonRepeatingDecisionId(twoIds, history, 0);
      expect(res.nextId).not.toBeNull();
      sequence.push(res.nextId as string);
      history = res.nextHistory;
    }

    expect(sequence).toEqual([
      'dec_a',
      'dec_b',
      'dec_a',
      'dec_b',
      'dec_a',
      'dec_b',
      'dec_a',
      'dec_b',
    ]);
  });

  it('respects cooldown window up to 6 and falls back gracefully if all have been seen', () => {
    const tenIds = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9', 'd10'];
    const recentSix = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'];

    const res = selectNextNonRepeatingDecisionId(tenIds, recentSix, 0);
    expect(res.nextId).toBe('d7');
    expect(res.nextHistory).toEqual(['d2', 'd3', 'd4', 'd5', 'd6', 'd7']);

    // When all decisions are in recentHistoryIds, still avoids repeating the last one
    const smallPool = ['x1', 'x2', 'x3'];
    const allSeen = ['x1', 'x2', 'x3'];
    const fallback = selectNextNonRepeatingDecisionId(smallPool, allSeen, Number.NaN);
    expect(fallback.nextId).not.toBeNull();
    expect(fallback.nextId).not.toBe('x3');
  });

  it('handles empty and single-item pools cleanly', () => {
    expect(selectNextNonRepeatingDecisionId([], ['a'], 0)).toEqual({
      nextId: null,
      nextHistory: [],
    });
    expect(selectNextNonRepeatingDecisionId(['only_one'], ['only_one'], Number.POSITIVE_INFINITY)).toEqual({
      nextId: 'only_one',
      nextHistory: ['only_one'],
    });
  });
});

describe('offlineStateIntegrityEngine — Residential House Max-Level Guard', () => {
  it('locks residential houses at Level 5 with exact Persian max-level label', () => {
    expect(RESIDENTIAL_HOUSE_MAX_LEVEL).toBe(5);

    const lv5 = resolveHouseUpgradeState(5);
    expect(lv5).toEqual({
      isMaxLevel: true,
      safeLevel: 5,
      buttonLabelFa: '★ حداکثر سطح',
      canUpgrade: false,
    });

    const overMax = resolveHouseUpgradeState(12);
    expect(overMax.isMaxLevel).toBe(true);
    expect(overMax.canUpgrade).toBe(false);
    expect(overMax.safeLevel).toBe(5);
    expect(overMax.buttonLabelFa).toBe('★ حداکثر سطح');
  });

  it('allows upgrades below Level 5 and guards non-finite numeric inputs', () => {
    for (let lvl = 1; lvl <= 4; lvl += 1) {
      const state = resolveHouseUpgradeState(lvl);
      expect(state.isMaxLevel).toBe(false);
      expect(state.canUpgrade).toBe(true);
      expect(state.safeLevel).toBe(lvl);
      expect(state.buttonLabelFa).not.toBe('★ حداکثر سطح');
    }

    const nanState = resolveHouseUpgradeState(Number.NaN);
    expect(nanState.safeLevel).toBe(1);
    expect(nanState.canUpgrade).toBe(true);
    expect(nanState.isMaxLevel).toBe(false);

    const negState = resolveHouseUpgradeState(-4, Number.POSITIVE_INFINITY);
    expect(negState.safeLevel).toBe(1);
    expect(negState.isMaxLevel).toBe(false);
  });
});

describe('offlineStateIntegrityEngine — Cosmetic Store Non-Destructive Merge Guard', () => {
  it('preserves existing buildings and visual theme fields even when cosmeticPatch has undefined or empty overwrites', () => {
    const currentCityVisualState = {
      terrainId: 'emerald_valley',
      themeId: 'golden_citadel',
      buildings: [
        { id: 'house_1', kind: 'house', level: 5 },
        { id: 'workshop_1', kind: 'workshop', level: 10 },
      ],
      decorations: ['lantern_arch'],
      equippedByCategory: {
        capital_skin: 'capital_gold_dome',
        dao_vfx: 'dao_celestial_gold',
      },
      ambientGlowIntensity: 0.85,
    };

    const merged = mergeCosmeticPurchaseSafely(currentCityVisualState, {
      terrainId: undefined,
      themeId: '',
      buildings: [],
      decorations: ['royal_fountain'],
      equippedByCategory: {} as unknown as typeof currentCityVisualState.equippedByCategory,
      ambientGlowIntensity: Number.NaN,
    });

    // Existing terrain, theme, buildings, equipped map, and numeric fields strictly preserved
    expect(merged.terrainId).toBe('emerald_valley');
    expect(merged.themeId).toBe('golden_citadel');
    expect(merged.buildings).toEqual([
      { id: 'house_1', kind: 'house', level: 5 },
      { id: 'workshop_1', kind: 'workshop', level: 10 },
    ]);
    expect(merged.decorations).toEqual(['lantern_arch', 'royal_fountain']);
    expect(merged.equippedByCategory).toEqual({
      capital_skin: 'capital_gold_dome',
      dao_vfx: 'dao_celestial_gold',
    });
    expect(merged.ambientGlowIntensity).toBe(0.85);

    // Must be immutable (original state untouched)
    expect(currentCityVisualState.decorations).toEqual(['lantern_arch']);
    expect(merged).not.toBe(currentCityVisualState);
    expect(merged.buildings).not.toBe(currentCityVisualState.buildings);
  });

  it('merges new cosmetic additions and valid theme changes without losing existing city structures', () => {
    const current = {
      themeId: 'default_citadel',
      buildings: [
        { id: 'b_house', kind: 'house', style: 'timber' },
        { id: 'b_market', kind: 'market', style: 'stone' },
      ],
      equippedByCategory: {
        capital_skin: 'default_skin',
        planet_atmosphere: 'clear_sky',
      },
    };

    const next = mergeCosmeticPurchaseSafely(current, {
      themeId: 'aurora_nebula',
      buildings: [{ id: 'deco_statue_1', kind: 'statue', style: 'marble' }],
      equippedByCategory: {
        capital_skin: 'astral_palace',
      } as unknown as typeof current.equippedByCategory,
    });

    expect(next.themeId).toBe('aurora_nebula');
    expect(next.buildings).toHaveLength(3);
    expect(next.buildings.map((b) => b.id)).toEqual(['b_house', 'b_market', 'deco_statue_1']);
    expect(next.equippedByCategory).toEqual({
      capital_skin: 'astral_palace',
      planet_atmosphere: 'clear_sky',
    });
  });
});
