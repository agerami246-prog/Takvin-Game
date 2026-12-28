/**
 * @file iranShahrSaveEngine.test.ts
 * @description Unit tests for Iran-Shahr persistence engine (Roadmap 3, Phase 5).
 */

import { describe, it, expect } from 'vitest';
import {
  IRANSHAHR_SAVE_STORAGE_KEY,
  IRANSHAHR_STATE_CHANGE_EVENT,
  getInitialIranShahrSaveData,
  serializeIranShahrSave,
  deserializeIranShahrSave,
  unlockIranShahrMonumentInSave,
  buildIranShahrMonumentInSave,
  solveIranShahrLiteraryInSave,
  updateSevenLaborsInSave,
  addPlunderInSave,
} from '../iranShahrSaveEngine';

describe('IranShahrSaveEngine (Roadmap 3, Phase 5)', () => {
  it('should generate valid initial save data with schemaVersion: 2', () => {
    const initial = getInitialIranShahrSaveData();
    expect(initial.schemaVersion).toBe(2);
    expect(initial.sevenLaborsProgress).toBe(0);
    expect(initial.unlockedMonuments).toBeDefined();
    expect(initial.solvedLiteraryPieces).toBeDefined();
    expect(initial.gatheredPlunder.gold).toBeGreaterThan(0);
    expect(IRANSHAHR_SAVE_STORAGE_KEY).toBe('takvin_iran_shahr_save_v2');
    expect(IRANSHAHR_STATE_CHANGE_EVENT).toBe('takvin:iranshahr-state-change');
  });

  it('should serialize and deserialize save data correctly', () => {
    const initial = getInitialIranShahrSaveData();
    const updated = unlockIranShahrMonumentInSave(initial, 'shushtar_watermills');
    const solved = solveIranShahrLiteraryInSave(updated, 'simorgh_feather');
    const withLabors = updateSevenLaborsInSave(solved, 3);
    const withPlunder = addPlunderInSave(withLabors, { gold: 250, rareRelics: ['kavian_flag_relic'] });

    const json = serializeIranShahrSave(withPlunder);
    const restored = deserializeIranShahrSave(json);

    expect(restored.schemaVersion).toBe(2);
    expect(restored.unlockedMonuments['shushtar_watermills']).toBe(true);
    expect(restored.solvedLiteraryPieces['simorgh_feather']).toBe(true);
    expect(restored.sevenLaborsProgress).toBe(3);
    expect(restored.gatheredPlunder.gold).toBe(initial.gatheredPlunder.gold + 250);
    expect(restored.gatheredPlunder.rareRelics).toContain('kavian_flag_relic');
  });

  it('should handle invalid or malformed deserialize inputs gracefully with defensive fallback', () => {
    const badData = { schemaVersion: 2, sevenLaborsProgress: 99, gatheredPlunder: { gold: -100 } };
    const restored = deserializeIranShahrSave(badData);

    expect(restored.schemaVersion).toBe(2);
    expect(restored.sevenLaborsProgress).toBe(7); // clamped to max 7
    expect(restored.gatheredPlunder.gold).toBe(0); // clamped to min 0
  });

  it('should handle null or non-string JSON string gracefully', () => {
    const restored = deserializeIranShahrSave('invalid_json_string{');
    expect(restored.schemaVersion).toBe(2);
    expect(restored.sevenLaborsProgress).toBe(0);
  });

  it('should reject arrays as objects, floor sevenLaborsProgress, and deduplicate rareRelics', () => {
    const arrayRoot = deserializeIranShahrSave([]);
    expect(arrayRoot.schemaVersion).toBe(2);
    expect(arrayRoot.unlockedMonuments).toEqual({});

    const malformed = deserializeIranShahrSave({
      schemaVersion: 2,
      unlockedMonuments: ['not_an_object'],
      solvedLiteraryPieces: ['also_not_an_object'],
      sevenLaborsProgress: 4.9,
      gatheredPlunder: {
        gold: 100,
        energy: 50,
        stone: 200,
        rareRelics: ['relic_a', 'relic_a', 123, 'relic_b'],
      },
    });
    expect(malformed.unlockedMonuments).toEqual({});
    expect(malformed.solvedLiteraryPieces).toEqual({});
    expect(malformed.sevenLaborsProgress).toBe(4);
    expect(malformed.gatheredPlunder.rareRelics).toEqual(['relic_a', 'relic_b']);
  });

  it('should execute buildIranShahrMonumentInSave atomically', () => {
    const initial = getInitialIranShahrSaveData();
    const res = buildIranShahrMonumentInSave(initial, 'qanat_system', {
      gold: 90,
      energy: 30,
      stone: 150,
    });
    expect(res.ok).toBe(true);
    expect(res.reason).toBe('built');
    expect(res.nextSave.unlockedMonuments['qanat_system']).toBe(true);
    expect(res.nextSave.gatheredPlunder.gold).toBe(initial.gatheredPlunder.gold - 90);
    expect(initial.unlockedMonuments['qanat_system']).toBeUndefined();

    const dup = buildIranShahrMonumentInSave(res.nextSave, 'qanat_system', {
      gold: 90,
      energy: 30,
      stone: 150,
    });
    expect(dup.ok).toBe(false);
    expect(dup.reason).toBe('already_built');

    const badId = buildIranShahrMonumentInSave(initial, '', { gold: 10, energy: 0, stone: 0 });
    expect(badId.ok).toBe(false);
    expect(badId.reason).toBe('invalid_input');
  });
});
