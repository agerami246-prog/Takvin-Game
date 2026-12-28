/**
 * @file iranShahrFullIntegration.test.ts
 * @description Comprehensive End-to-End logical integration audit suite for
 * Iran-Shahr Planet (Roadmap 3 — Phases 49 & 50, 50/50 completion lock).
 *
 * Covers:
 * 1. Exact 1:1 parity across all 20 historical monuments, 20 literary pieces, and 23 storage keys.
 * 2. Full iranShahrBundleEngine backup -> sanitize -> hydrate -> saveId isolation -> clearSaveLocalCaches
 *    cycle preserving schemaVersion: 2 and guarding against NaN/Infinity/corrupted payloads.
 * 3. Full Narrative v1.1 plant-and-harvest chain from Act 1 through Act 3 climax:
 *    - SIMORGH_FEATHER -> white_demon_cave (ox_head_mace)
 *    - CORRUPT_VIZIER -> white_demon_cave (-25% defense penalty + Hafez irony)
 *    - SARDAR_TRUSTED / SARDAR_PURGED -> seven_labors (modifiers + advisor alignment)
 *    - Complete 20/20 culminating in nowruz_spring_festival (multiverse gate + grand blessing)
 * 4. Zero-Allocation computeLiterarySnapshotInto determinism & idempotency.
 * 5. iranShahrPrologueEngine auto-open gating, verse navigation, corruption resilience & clear.
 * 6. Audio engine safety & idempotent disposal in headless/jsdom test environments.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  IRANSHAHR_LITERARY_PIECES,
  IRANSHAHR_MONUMENTS,
  getIranShahrLiteraryPieces,
  getIranShahrMonuments,
} from '../iranplanetRegistry';
import {
  IRANSHAHR_ALL_BASE_STORAGE_KEYS,
  collectIranShahrGameSaveBundle,
  hydrateIranShahrStorageFromGameSave,
  sanitizeIranShahrGameSaveBundle,
  shouldRenderIranShahrMonument3D,
} from '../iranShahrBundleEngine';
import {
  IRANSHAHR_SAVE_STORAGE_KEY,
  buildIranShahrMonumentInSave,
  getInitialIranShahrSaveData,
  loadIranShahrSaveFromStorage,
  persistIranShahrSaveToStorage,
  setActiveIranShahrSaveId,
  type IranShahrSaveData,
} from '../iranShahrSaveEngine';
import { SHUSHTAR_MONUMENT_ID, SHUSHTAR_SLUICE_STORAGE_KEY } from '../iranShahrShushtarEngine';
import { QANAT_MONUMENT_ID, QANAT_STORAGE_KEY } from '../iranShahrQanatEngine';
import { PASARGADAE_MONUMENT_ID, PASARGADAE_STORAGE_KEY } from '../iranShahrPasargadaeEngine';
import { WINDCATCHERS_MONUMENT_ID, WINDCATCHERS_STORAGE_KEY } from '../iranShahrWindcatchersEngine';
import { ICEHOUSE_MONUMENT_ID, ICEHOUSE_STORAGE_KEY } from '../iranShahrIcehouseEngine';
import { MARAGHEH_MONUMENT_ID, MARAGHEH_STORAGE_KEY } from '../iranShahrMaraghehEngine';
import { GUNDISHAPUR_MONUMENT_ID, GUNDISHAPUR_STORAGE_KEY } from '../iranShahrGundishapurEngine';
import { PERSEPOLIS_MONUMENT_ID, PERSEPOLIS_STORAGE_KEY } from '../iranShahrPersepolisEngine';
import { CHOGHA_ZANBIL_MONUMENT_ID, CHOGHA_ZANBIL_STORAGE_KEY } from '../iranShahrChoghaZanbilEngine';
import {
  ARG_BAM_MONUMENT_ID,
  ARG_BAM_STORAGE_KEY,
  advanceArgBamErosionTick,
  applyArgBamCaravanGoldBonus,
  applyArgBamFortificationBonus,
  applyArgBamRaidDamageReduction,
  computeArgBamSnapshot,
  computeArgBamSnapshotInto,
  loadArgBamOperationalState,
  repairArgBamKahgel,
  saveArgBamOperationalState,
} from '../iranShahrArgBamEngine';
import {
  ALAMUT_MONUMENT_ID,
  ALAMUT_STORAGE_KEY,
  advanceAlamutSupplyTick,
  applyAlamutCombatDefenseBonus,
  applyAlamutHeroTrainingBonus,
  applyAlamutHunterGuildBonus,
  applyAlamutIntelMitigationBoost,
  applyAlamutWisdomBonus,
  computeAlamutSnapshot,
  computeAlamutSnapshotInto,
  loadAlamutOperationalState,
  resupplyAlamutConvoy,
  saveAlamutOperationalState,
} from '../iranShahrAlamutEngine';
import { BAZAAR_TIMCHEH_MONUMENT_ID, BAZAAR_TIMCHEH_STORAGE_KEY } from '../iranShahrBazaarTimchehEngine';
import { CARAVANSERAI_MONUMENT_ID, CARAVANSERAI_STORAGE_KEY } from '../iranShahrCaravanseraiEngine';
import { KHAJU_BRIDGE_MONUMENT_ID, KHAJU_BRIDGE_STORAGE_KEY } from '../iranShahrKhajuBridgeEngine';
import { ADUR_GUSHNASP_MONUMENT_ID, ADUR_GUSHNASP_STORAGE_KEY } from '../iranShahrAdurGushnaspEngine';
import { CTESIPHON_ARCH_MONUMENT_ID, CTESIPHON_ARCH_STORAGE_KEY } from '../iranShahrCtesiphonEngine';
import { BISTOON_MONUMENT_ID, BISTOON_STORAGE_KEY } from '../iranShahrBistoonEngine';
import { SOLTANIYEH_DOME_MONUMENT_ID, SOLTANIYEH_DOME_STORAGE_KEY } from '../iranShahrSoltaniyehEngine';
import {
  HISTORIC_WATCHTOWERS_MONUMENT_ID,
  HISTORIC_WATCHTOWERS_STORAGE_KEY,
} from '../iranShahrHistoricWatchtowersEngine';
import {
  ANCESTRAL_MAUSOLEUM_MONUMENT_ID,
  ANCESTRAL_MAUSOLEUM_STORAGE_KEY,
} from '../iranShahrAncestralMausoleumEngine';
import {
  HAFEZ_CORRUPT_VIZIER_IRONY_FA,
  HONEST_MINISTER_PIECE_ID,
  LION_AND_OX_PIECE_ID,
  LITERARY_ENCOUNTER_REGISTRY,
  LITERARY_OPERATIONAL_STORAGE_KEY,
  NOWRUZ_SPRING_FESTIVAL_PIECE_ID,
  OX_HEAD_MACE_RELIC_ID,
  SEVEN_LABORS_PIECE_ID,
  SIMORGH_FEATHER_PIECE_ID,
  WHITE_DEMON_CAVE_PIECE_ID,
  computeLiterarySnapshot,
  computeLiterarySnapshotInto,
  createEmptyLiterarySnapshot,
  getDefaultLiteraryOperationalState,
  resolveLiteraryChoice,
  saveLiteraryOperationalState,
} from '../iranShahrLiteraryEngine';
import { MYTHIC_HEROES_STORAGE_KEY } from '../iranShahrMythicHeroesEngine';
import {
  IRANSHAHR_PROLOGUE_STORAGE_KEY,
  IRANSHAHR_PROLOGUE_VERSES,
  IRANSHAHR_PROLOGUE_VERSE_COUNT,
  clearIranShahrPrologueState,
  computePrologueVerseProgressRatio,
  getIranShahrPrologueVerseByIndex,
  hasSeenIranShahrPrologue,
  loadIranShahrPrologueState,
  markIranShahrPrologueSeen,
  shouldAutoOpenIranShahrPrologue,
  stepPrologueVerseIndex,
} from '../iranShahrPrologueEngine';
import { isIranShahrPlanetActive } from '../iranShahrLiterarySealEngine';
import { clearSaveLocalCaches } from '../../services/gameService';
import { disposeGameAudioResources, playIranShahrSfx } from '../gameAudioAndFeelEngine';

const ALL_EXPECTED_MONUMENT_IDS: readonly string[] = [
  SHUSHTAR_MONUMENT_ID,
  QANAT_MONUMENT_ID,
  PASARGADAE_MONUMENT_ID,
  WINDCATCHERS_MONUMENT_ID,
  ICEHOUSE_MONUMENT_ID,
  MARAGHEH_MONUMENT_ID,
  GUNDISHAPUR_MONUMENT_ID,
  PERSEPOLIS_MONUMENT_ID,
  CHOGHA_ZANBIL_MONUMENT_ID,
  ARG_BAM_MONUMENT_ID,
  ALAMUT_MONUMENT_ID,
  BAZAAR_TIMCHEH_MONUMENT_ID,
  CARAVANSERAI_MONUMENT_ID,
  KHAJU_BRIDGE_MONUMENT_ID,
  ADUR_GUSHNASP_MONUMENT_ID,
  CTESIPHON_ARCH_MONUMENT_ID,
  BISTOON_MONUMENT_ID,
  SOLTANIYEH_DOME_MONUMENT_ID,
  HISTORIC_WATCHTOWERS_MONUMENT_ID,
  ANCESTRAL_MAUSOLEUM_MONUMENT_ID,
];

const ALL_EXPECTED_BASE_KEYS: readonly string[] = [
  IRANSHAHR_SAVE_STORAGE_KEY,
  SHUSHTAR_SLUICE_STORAGE_KEY,
  QANAT_STORAGE_KEY,
  PASARGADAE_STORAGE_KEY,
  WINDCATCHERS_STORAGE_KEY,
  ICEHOUSE_STORAGE_KEY,
  MARAGHEH_STORAGE_KEY,
  GUNDISHAPUR_STORAGE_KEY,
  PERSEPOLIS_STORAGE_KEY,
  CHOGHA_ZANBIL_STORAGE_KEY,
  ARG_BAM_STORAGE_KEY,
  ALAMUT_STORAGE_KEY,
  BAZAAR_TIMCHEH_STORAGE_KEY,
  CARAVANSERAI_STORAGE_KEY,
  KHAJU_BRIDGE_STORAGE_KEY,
  ADUR_GUSHNASP_STORAGE_KEY,
  CTESIPHON_ARCH_STORAGE_KEY,
  BISTOON_STORAGE_KEY,
  SOLTANIYEH_DOME_STORAGE_KEY,
  HISTORIC_WATCHTOWERS_STORAGE_KEY,
  ANCESTRAL_MAUSOLEUM_STORAGE_KEY,
  LITERARY_OPERATIONAL_STORAGE_KEY,
  IRANSHAHR_PROLOGUE_STORAGE_KEY,
  MYTHIC_HEROES_STORAGE_KEY,
];

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      if (index < 0 || index >= store.size) return null;
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

class MockCustomEvent {
  type: string;
  detail: unknown;
  constructor(type: string, init?: { detail?: unknown }) {
    this.type = type;
    this.detail = init?.detail;
  }
}

describe('Iran-Shahr Full End-to-End Integration Audit (Roadmap 3 — Phases 49 & 50)', () => {
  let memoryStorage: Storage;

  beforeEach(() => {
    memoryStorage = createMemoryStorage();
    setActiveIranShahrSaveId(null);
    vi.stubGlobal('CustomEvent', MockCustomEvent);
    vi.stubGlobal('window', {
      localStorage: memoryStorage,
      dispatchEvent: vi.fn(),
    });
  });

  afterEach(() => {
    memoryStorage.clear();
    setActiveIranShahrSaveId(null);
    disposeGameAudioResources();
    vi.unstubAllGlobals();
  });

  describe('1. Registry & Storage Key Parity (20 Monuments + 20 Literary Pieces + 23 Storage Keys)', () => {
    it('matches all 20 unique registry monuments 1:1 with the 20 monument engines', () => {
      const monuments = getIranShahrMonuments();
      expect(monuments).toHaveLength(20);
      expect(IRANSHAHR_MONUMENTS).toHaveLength(20);

      const registryIds = monuments.map((m) => m.id);
      expect(new Set(registryIds).size).toBe(20);
      expect(new Set(ALL_EXPECTED_MONUMENT_IDS).size).toBe(20);
      expect([...registryIds].sort()).toEqual([...ALL_EXPECTED_MONUMENT_IDS].sort());

      for (const monument of monuments) {
        expect(monument.name.trim().length).toBeGreaterThan(0);
        expect(monument.description.trim().length).toBeGreaterThan(0);
        expect(monument.mechanicalEffect.trim().length).toBeGreaterThan(0);
        expect(monument.mechanicalEffect).not.toContain('Tech Tree');
        expect(monument.baseCost.gold).toBeGreaterThanOrEqual(0);
        expect(monument.baseCost.energy).toBeGreaterThanOrEqual(0);
        expect(monument.baseCost.stone).toBeGreaterThanOrEqual(0);
      }
    });

    it('matches all 20 unique registry literary pieces 1:1 with playable encounters', () => {
      const pieces = getIranShahrLiteraryPieces();
      expect(pieces).toHaveLength(20);
      expect(IRANSHAHR_LITERARY_PIECES).toHaveLength(20);
      expect(LITERARY_ENCOUNTER_REGISTRY).toHaveLength(20);

      const pieceIds = pieces.map((p) => p.id);
      const encounterIds = LITERARY_ENCOUNTER_REGISTRY.map((e) => e.id);
      expect(new Set(pieceIds).size).toBe(20);
      expect(new Set(encounterIds).size).toBe(20);
      expect([...pieceIds].sort()).toEqual([...encounterIds].sort());

      for (const encounter of LITERARY_ENCOUNTER_REGISTRY) {
        expect(encounter.isActivePlayable).toBe(true);
        expect(encounter.choices.length).toBeGreaterThanOrEqual(2);
        expect(encounter.coupletLines.length).toBeGreaterThanOrEqual(1);
        expect(encounter.titleFa.trim().length).toBeGreaterThan(0);
      }

      for (const piece of pieces) {
        expect(piece.gameplayChoice).not.toContain('Fog of War');
        expect(piece.title).not.toContain('مینی‌گیم');
      }
    });

    it('registers all 24 unique Iran-Shahr localStorage base keys in iranShahrBundleEngine', () => {
      expect(IRANSHAHR_ALL_BASE_STORAGE_KEYS).toHaveLength(24);
      expect(new Set(IRANSHAHR_ALL_BASE_STORAGE_KEYS).size).toBe(24);
      expect([...IRANSHAHR_ALL_BASE_STORAGE_KEYS].sort()).toEqual(
        [...ALL_EXPECTED_BASE_KEYS].sort(),
      );
    });

    it('enforces strict non-Iran-Shahr planet isolation guards', () => {
      expect(isIranShahrPlanetActive({ seedId: 'seed_23', id: 'home', name: 'تختگاه اهورایی' })).toBe(
        true,
      );
      expect(isIranShahrPlanetActive({ seedId: 'magic', id: 'home', name: 'زمین نور' })).toBe(false);
      expect(shouldRenderIranShahrMonument3D(false, true)).toBe(false);
      expect(shouldRenderIranShahrMonument3D(true, false)).toBe(false);
      expect(shouldRenderIranShahrMonument3D(true, true)).toBe(true);
    });
  });

  describe('2. Full Backup / Hydrate / SaveId Isolation / Reset Cleanup Cycle', () => {
    it('round-trips all 23 keys across bundle collect/sanitize/hydrate and isolates saveIds on reset', () => {
      const saveIdA = 'save_1';
      const saveIdB = 'save_10';
      const saveIdRestored = 'integration_world_restored';

      // Seed World A (save_1) with full main save + literary + prologue + all 20 monument operational keys
      let saveA = getInitialIranShahrSaveData();
      saveA = {
        ...saveA,
        unlockedMonuments: {
          shushtar_watermills: true,
          bam_citadel: true,
          alamut_castle: true,
          soltaniyeh_dome: true,
        },
        solvedLiteraryPieces: { simorgh_feather: true },
        sevenLaborsProgress: 4,
        gatheredPlunder: {
          gold: 1234,
          energy: 567,
          stone: 890,
          rareRelics: ['simorgh_feather_token', OX_HEAD_MACE_RELIC_ID],
        },
      };
      persistIranShahrSaveToStorage(saveA, saveIdA);

      for (const baseKey of IRANSHAHR_ALL_BASE_STORAGE_KEYS) {
        if (
          baseKey === IRANSHAHR_SAVE_STORAGE_KEY ||
          baseKey === ARG_BAM_STORAGE_KEY ||
          baseKey === ALAMUT_STORAGE_KEY ||
          baseKey === LITERARY_OPERATIONAL_STORAGE_KEY ||
          baseKey === IRANSHAHR_PROLOGUE_STORAGE_KEY
        ) {
          continue;
        }
        window.localStorage.setItem(`${baseKey}_${saveIdA}`, JSON.stringify({ schemaVersion: 2 }));
      }
      saveArgBamOperationalState(
        { citadelMode: 'garrison_bastion', kahgelErosionPercent: 25 },
        saveIdA,
      );
      saveAlamutOperationalState(
        { castleMode: 'mountain_intelligence', supplyDepletionPercent: 30 },
        saveIdA,
      );
      const litOpA = getDefaultLiteraryOperationalState();
      litOpA.narrativeFlags.SIMORGH_FEATHER = true;
      litOpA.advisorAlignment.cyrus = 2;
      saveLiteraryOperationalState(litOpA, saveIdA);
      markIranShahrPrologueSeen(saveIdA, 1_700_000_000_000);

      // Seed World B independently to verify strict isolation
      const saveB = {
        ...getInitialIranShahrSaveData(),
        unlockedMonuments: { qanat_system: true },
        sevenLaborsProgress: 1,
      };
      persistIranShahrSaveToStorage(saveB, saveIdB);
      markIranShahrPrologueSeen(saveIdB, 1_700_000_100_000);

      // Collect bundle for World A and verify schemaVersion: 2 + real operational states
      const collected = collectIranShahrGameSaveBundle(saveIdA);
      expect(collected).toBeDefined();
      expect(collected?.save.schemaVersion).toBe(2);
      expect(collected?.save.sevenLaborsProgress).toBe(4);
      expect(collected?.argBam?.citadelMode).toBe('garrison_bastion');
      expect(collected?.argBam?.kahgelErosionPercent).toBe(25);
      expect(collected?.alamut?.castleMode).toBe('mountain_intelligence');
      expect(collected?.alamut?.supplyDepletionPercent).toBe(30);
      expect(collected?.literary?.narrativeFlags.SIMORGH_FEATHER).toBe(true);
      expect(collected?.literary?.advisorAlignment.cyrus).toBe(2);
      expect(collected?.prologue?.hasSeen).toBe(true);

      // Sanitize untrusted payload with NaN / Infinity / negative values
      const corrupted = {
        ...collected,
        save: {
          ...collected!.save,
          sevenLaborsProgress: Number.NaN,
          gatheredPlunder: {
            gold: Number.POSITIVE_INFINITY,
            energy: -500,
            stone: Number.NaN,
            rareRelics: ['valid_relic', 123],
          },
        },
      };
      const sanitized = sanitizeIranShahrGameSaveBundle(corrupted);
      expect(sanitized).toBeDefined();
      expect(sanitized?.save.schemaVersion).toBe(2);
      expect(sanitized?.save.sevenLaborsProgress).toBe(0);
      expect(sanitized?.save.gatheredPlunder.gold).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(sanitized?.save.gatheredPlunder.gold)).toBe(true);
      expect(sanitized?.save.gatheredPlunder.energy).toBe(0);
      expect(sanitized?.save.gatheredPlunder.rareRelics).toEqual(['valid_relic']);

      // Hydrate clean bundle into a fresh saveId
      expect(hydrateIranShahrStorageFromGameSave(saveIdRestored, collected, { overwrite: true })).toBe(
        true,
      );
      const restoredSave = loadIranShahrSaveFromStorage(saveIdRestored);
      expect(restoredSave.schemaVersion).toBe(2);
      expect(restoredSave.sevenLaborsProgress).toBe(4);
      expect(restoredSave.unlockedMonuments.soltaniyeh_dome).toBe(true);
      expect(loadArgBamOperationalState(saveIdRestored).citadelMode).toBe('garrison_bastion');
      expect(loadAlamutOperationalState(saveIdRestored).castleMode).toBe('mountain_intelligence');
      expect(hasSeenIranShahrPrologue(saveIdRestored)).toBe(true);

      // Clear save_1 via clearSaveLocalCaches -> all 23 save_1 keys vanish without touching save_10
      clearSaveLocalCaches(saveIdA);
      for (const baseKey of IRANSHAHR_ALL_BASE_STORAGE_KEYS) {
        expect(window.localStorage.getItem(`${baseKey}_${saveIdA}`)).toBeNull();
      }

      // World B (save_10) & Restored World must stay 100% intact (no prefix bleed)
      expect(loadIranShahrSaveFromStorage(saveIdB).unlockedMonuments.qanat_system).toBe(true);
      expect(loadIranShahrSaveFromStorage(saveIdB).sevenLaborsProgress).toBe(1);
      expect(hasSeenIranShahrPrologue(saveIdB)).toBe(true);
      expect(loadIranShahrSaveFromStorage(saveIdRestored).sevenLaborsProgress).toBe(4);
    });

    it('supports atomic monument construction without duplicating or corrupting schemaVersion', () => {
      const base = {
        ...getInitialIranShahrSaveData(),
        gatheredPlunder: { gold: 500, energy: 300, stone: 900, rareRelics: [] },
      };
      const built = buildIranShahrMonumentInSave(base, SHUSHTAR_MONUMENT_ID, {
        gold: 120,
        energy: 50,
        stone: 200,
      });
      expect(built.ok).toBe(true);
      expect(built.nextSave.schemaVersion).toBe(2);
      expect(built.nextSave.unlockedMonuments[SHUSHTAR_MONUMENT_ID]).toBe(true);
      expect(built.nextSave.gatheredPlunder.gold).toBe(380);

      const duplicate = buildIranShahrMonumentInSave(built.nextSave, SHUSHTAR_MONUMENT_ID, {
        gold: 120,
        energy: 50,
        stone: 200,
      });
      expect(duplicate.ok).toBe(false);
      expect(duplicate.reason).toBe('already_built');
      expect(duplicate.nextSave.gatheredPlunder.gold).toBe(380);
    });
  });

  describe('3. Full Narrative v1.1 Plant & Harvest Chain (Act 1 -> Act 3 Climax + 20/20)', () => {
    it('executes SIMORGH_FEATHER + CORRUPT_VIZIER -> white_demon_cave and SARDAR_TRUSTED -> seven_labors', () => {
      let save: IranShahrSaveData = {
        ...getInitialIranShahrSaveData(),
        gatheredPlunder: { gold: 5000, energy: 5000, stone: 5000, rareRelics: [] },
      };
      let op = getDefaultLiteraryOperationalState();

      // Act 1: plant SIMORGH_FEATHER
      const simorgh = resolveLiteraryChoice(save, op, SIMORGH_FEATHER_PIECE_ID, 'ignite_simorgh_feather');
      expect(simorgh.ok).toBe(true);
      save = simorgh.nextSave;
      op = simorgh.nextOperational;
      expect(op.narrativeFlags.SIMORGH_FEATHER).toBe(true);

      // Act 2: plant CORRUPT_VIZIER in honest_minister
      const vizier = resolveLiteraryChoice(save, op, HONEST_MINISTER_PIECE_ID, 'appoint_corrupt_vizier');
      expect(vizier.ok).toBe(true);
      save = vizier.nextSave;
      op = vizier.nextOperational;
      expect(op.narrativeFlags.CORRUPT_VIZIER).toBe(true);
      expect(op.advisorAlignment.cyrus).toBe(-1);

      // Act 2 Harvest: white_demon_cave burns SIMORGH_FEATHER, grants ox_head_mace, applies CORRUPT_VIZIER penalty
      const cave = resolveLiteraryChoice(
        save,
        op,
        WHITE_DEMON_CAVE_PIECE_ID,
        'burn_feather_break_blindness',
      );
      expect(cave.ok).toBe(true);
      save = cave.nextSave;
      op = cave.nextOperational;
      expect(save.gatheredPlunder.rareRelics).toContain(OX_HEAD_MACE_RELIC_ID);
      expect(cave.messageFa).toContain(HAFEZ_CORRUPT_VIZIER_IRONY_FA);

      // Act 2: plant SARDAR_TRUSTED in lion_and_ox
      const lionTrusted = resolveLiteraryChoice(save, op, LION_AND_OX_PIECE_ID, 'public_inquiry_patience');
      expect(lionTrusted.ok).toBe(true);
      save = lionTrusted.nextSave;
      op = lionTrusted.nextOperational;
      expect(op.narrativeFlags.SARDAR_TRUSTED).toBe(true);
      expect(op.advisorAlignment.cyrus).toBe(0);

      // Harvest SARDAR_TRUSTED in seven_labors
      const labors = resolveLiteraryChoice(save, op, SEVEN_LABORS_PIECE_ID, 'heroic_swift_march');
      expect(labors.ok).toBe(true);
      save = labors.nextSave;
      op = labors.nextOperational;
      expect(save.sevenLaborsProgress).toBeGreaterThanOrEqual(3);
      expect(op.advisorAlignment.rostam).toBeGreaterThanOrEqual(2);
    });

    it('handles SARDAR_PURGED branch in lion_and_ox -> seven_labors with Rostam alignment drop', () => {
      let save: IranShahrSaveData = {
        ...getInitialIranShahrSaveData(),
        gatheredPlunder: { gold: 3000, energy: 3000, stone: 3000, rareRelics: [] },
      };
      let op = getDefaultLiteraryOperationalState();

      const lionPurged = resolveLiteraryChoice(save, op, LION_AND_OX_PIECE_ID, 'preemptive_sardar_purge');
      expect(lionPurged.ok).toBe(true);
      save = lionPurged.nextSave;
      op = lionPurged.nextOperational;
      expect(op.narrativeFlags.SARDAR_PURGED).toBe(true);
      expect(op.advisorAlignment.rostam).toBe(-1);

      const labors = resolveLiteraryChoice(save, op, SEVEN_LABORS_PIECE_ID, 'cautious_engineering_clear');
      expect(labors.ok).toBe(true);
      const snap = computeLiterarySnapshot(labors.nextSave, labors.nextOperational);
      expect(snap.flagSardarPurged).toBe(true);
      expect(snap.advisorKhajehNasir).toBe(1);
    });

    it('completes all 20/20 literary pieces ending with nowruz_spring_festival and confirms zero-alloc snapshot parity', () => {
      let save: IranShahrSaveData = {
        ...getInitialIranShahrSaveData(),
        gatheredPlunder: { gold: 10000, energy: 10000, stone: 10000, rareRelics: [] },
      };
      let op = getDefaultLiteraryOperationalState();

      // Resolve simorgh first so white_demon_cave sacred option is unlocked
      const simorgh = resolveLiteraryChoice(save, op, SIMORGH_FEATHER_PIECE_ID, 'ignite_simorgh_feather');
      expect(simorgh.ok).toBe(true);
      save = simorgh.nextSave;
      op = simorgh.nextOperational;

      for (const encounter of LITERARY_ENCOUNTER_REGISTRY) {
        if (
          encounter.id === SIMORGH_FEATHER_PIECE_ID ||
          encounter.id === NOWRUZ_SPRING_FESTIVAL_PIECE_ID
        ) {
          continue;
        }
        const choice = encounter.choices.find((c) => !c.requiredFlag || op.narrativeFlags[c.requiredFlag]);
        expect(choice).toBeDefined();
        if (encounter.id === SEVEN_LABORS_PIECE_ID) {
          let steps = 0;
          while (!save.solvedLiteraryPieces[SEVEN_LABORS_PIECE_ID] && steps < 7) {
            const res = resolveLiteraryChoice(save, op, encounter.id, choice!.id);
            expect(res.ok).toBe(true);
            save = res.nextSave;
            op = res.nextOperational;
            steps += 1;
          }
          expect(save.sevenLaborsProgress).toBe(7);
          expect(save.solvedLiteraryPieces[SEVEN_LABORS_PIECE_ID]).toBe(true);
          continue;
        }
        const res = resolveLiteraryChoice(save, op, encounter.id, choice!.id);
        expect(res.ok).toBe(true);
        save = res.nextSave;
        op = res.nextOperational;
      }

      // Climax: nowruz_spring_festival
      const nowruz = resolveLiteraryChoice(
        save,
        op,
        NOWRUZ_SPRING_FESTIVAL_PIECE_ID,
        'celebrate_grand_nowruz',
      );
      expect(nowruz.ok).toBe(true);
      expect(nowruz.darknessAndUnrestReset).toBe(true);

      const snapshot = computeLiterarySnapshot(nowruz.nextSave, nowruz.nextOperational);
      expect(snapshot.totalSolvedCount).toBe(20);
      expect(snapshot.allLiteraryPiecesCompleted).toBe(true);
      expect(snapshot.allLiteraryBlessingPercent).toBeGreaterThan(0);
      expect(snapshot.nowruzCompleted).toBe(true);
      expect(snapshot.multiverseGateUnlocked).toBe(true);
      expect(nowruz.nextSave.schemaVersion).toBe(2);

      // Zero-allocation reuse check: writing into the same target object produces identical values
      const scratch = createEmptyLiterarySnapshot();
      const firstRef = computeLiterarySnapshotInto(scratch, nowruz.nextSave, nowruz.nextOperational);
      const secondRef = computeLiterarySnapshotInto(scratch, nowruz.nextSave, nowruz.nextOperational);
      expect(firstRef).toBe(scratch);
      expect(secondRef).toBe(scratch);
      expect(secondRef).toEqual(snapshot);
    });
  });

  describe('4. Prologue Engine & Audio Headless Safety', () => {
    it('gates auto-open strictly by isIranShahrActive and saveId and handles corrupted storage', () => {
      expect(IRANSHAHR_PROLOGUE_VERSES).toHaveLength(4);
      expect(IRANSHAHR_PROLOGUE_VERSE_COUNT).toBe(4);
      for (const verse of IRANSHAHR_PROLOGUE_VERSES) {
        expect(Number.isFinite(verse.durationMs)).toBe(true);
        expect(verse.durationMs).toBeGreaterThan(0);
      }

      const saveId = 'prologue_audit_save';
      expect(shouldAutoOpenIranShahrPrologue({ isIranShahrActive: false, saveId })).toBe(false);
      expect(
        shouldAutoOpenIranShahrPrologue({
          isIranShahrActive: true,
          isGenesisPlaying: true,
          saveId,
        }),
      ).toBe(false);
      expect(shouldAutoOpenIranShahrPrologue({ isIranShahrActive: true, saveId })).toBe(true);

      expect(stepPrologueVerseIndex(0, 1)).toEqual({ nextIndex: 1, completed: false });
      expect(stepPrologueVerseIndex(0, -1)).toEqual({ nextIndex: 0, completed: false });
      expect(stepPrologueVerseIndex(3, 1)).toEqual({ nextIndex: 3, completed: true });
      expect(getIranShahrPrologueVerseByIndex(Number.NaN).index).toBe(0);
      expect(computePrologueVerseProgressRatio(2500, 5000)).toBe(0.5);
      expect(computePrologueVerseProgressRatio(Number.NaN, 5000)).toBe(0);

      markIranShahrPrologueSeen(saveId, 123456);
      expect(hasSeenIranShahrPrologue(saveId)).toBe(true);
      expect(shouldAutoOpenIranShahrPrologue({ isIranShahrActive: true, saveId })).toBe(false);

      // Corrupt storage must fall back cleanly to initial state
      window.localStorage.setItem(`${IRANSHAHR_PROLOGUE_STORAGE_KEY}_${saveId}`, '{broken-json');
      expect(loadIranShahrPrologueState(saveId).schemaVersion).toBe(2);
      expect(loadIranShahrPrologueState(saveId).hasSeen).toBe(false);

      clearIranShahrPrologueState(saveId);
      expect(hasSeenIranShahrPrologue(saveId)).toBe(false);
    });

    it('keeps Iran-Shahr WebAudio cues guarded and safe in headless test environments', () => {
      expect(playIranShahrSfx('iran_prologue_ney', false)).toBe(false);
      expect(playIranShahrSfx('iran_monument_built', false)).toBe(false);
      expect(playIranShahrSfx('iran_literary_solved', false)).toBe(false);
      expect(playIranShahrSfx('iran_nowruz_festival', false)).toBe(false);

      // Must never throw when active in jsdom (no WebAudio hardware)
      expect(() => playIranShahrSfx('iran_prologue_ney', true)).not.toThrow();
      expect(() => playIranShahrSfx('iran_monument_built', true)).not.toThrow();
      expect(() => playIranShahrSfx('iran_literary_solved', true)).not.toThrow();
      expect(() => playIranShahrSfx('iran_nowruz_festival', true)).not.toThrow();

      // Idempotent cleanup
      expect(() => disposeGameAudioResources()).not.toThrow();
      expect(() => disposeGameAudioResources()).not.toThrow();
    });
  });

  describe('5. Arg-e Bam & Alamut Mechanics, Synergies & Zero-Alloc Snapshots', () => {
    it('computes Arg-e Bam & Alamut bonuses, twin citadel synergy, repair/resupply & zero-alloc snapshots', () => {
      const save: IranShahrSaveData = {
        ...getInitialIranShahrSaveData(),
        unlockedMonuments: {
          [QANAT_MONUMENT_ID]: true,
          [CHOGHA_ZANBIL_MONUMENT_ID]: true,
          [ARG_BAM_MONUMENT_ID]: true,
          [ALAMUT_MONUMENT_ID]: true,
          [MARAGHEH_MONUMENT_ID]: true,
        },
      };

      const bamOp = { citadelMode: 'garrison_bastion' as const, kahgelErosionPercent: 0 };
      const bamCaravanOp = { citadelMode: 'caravan_citadel' as const, kahgelErosionPercent: 0 };
      const alamutOp = { castleMode: 'mountain_intelligence' as const, supplyDepletionPercent: 0 };

      const bamSnap = computeArgBamSnapshot(save, bamOp);
      expect(bamSnap.isConstructed).toBe(true);
      expect(bamSnap.hasOasisFortressSynergy).toBe(true);
      expect(bamSnap.hasTwinFortressSynergy).toBe(true);
      expect(bamSnap.raidDamageReductionPercent).toBeGreaterThanOrEqual(30);

      const alamutSnap = computeAlamutSnapshot(save, alamutOp);
      expect(alamutSnap.isConstructed).toBe(true);
      expect(alamutSnap.hasTwinCitadelsSynergy).toBe(true);
      expect(alamutSnap.hasMountainScholarsSynergy).toBe(true);
      expect(alamutSnap.intelWisdomBonusPercent).toBeGreaterThan(0);

      expect(applyArgBamFortificationBonus(1000, save, bamOp)).toBeGreaterThan(1000);
      expect(applyArgBamCaravanGoldBonus(1000, save, bamCaravanOp)).toBeGreaterThan(1000);
      expect(applyArgBamRaidDamageReduction(100, save, bamOp)).toBeLessThan(100);
      expect(applyAlamutCombatDefenseBonus(1000, save, alamutOp)).toBeGreaterThan(1000);
      expect(applyAlamutHunterGuildBonus(100, save, alamutOp)).toBeGreaterThan(100);
      expect(applyAlamutHeroTrainingBonus(100, save, alamutOp)).toBeGreaterThan(100);
      expect(applyAlamutIntelMitigationBoost(25, save, alamutOp)).toBeGreaterThan(25);
      expect(applyAlamutWisdomBonus(100, save, alamutOp)).toBeGreaterThan(100);

      // Tick progression & repair/resupply without NaN
      const nextBam = advanceArgBamErosionTick(bamOp, save);
      expect(nextBam.kahgelErosionPercent).toBeGreaterThan(0);
      expect(repairArgBamKahgel(nextBam).kahgelErosionPercent).toBe(0);

      const alamutWatchOp = { castleMode: 'eagle_nest_watch' as const, supplyDepletionPercent: 0 };
      const nextAlamut = advanceAlamutSupplyTick(alamutWatchOp, save);
      expect(nextAlamut.supplyDepletionPercent).toBeGreaterThan(0);
      expect(resupplyAlamutConvoy(nextAlamut).supplyDepletionPercent).toBe(0);

      // Zero-allocation snapshot mutators match compute* outputs
      const bamTarget = computeArgBamSnapshot(null);
      expect(computeArgBamSnapshotInto(bamTarget, save, bamOp)).toBe(bamTarget);
      expect(bamTarget).toEqual(bamSnap);

      const alamutTarget = computeAlamutSnapshot(null);
      expect(computeAlamutSnapshotInto(alamutTarget, save, alamutOp)).toBe(alamutTarget);
      expect(alamutTarget).toEqual(alamutSnap);

      // Non-finite input clamping safety
      expect(applyArgBamFortificationBonus(Number.NaN, save, bamOp)).toBe(0);
      expect(applyAlamutWisdomBonus(Number.NEGATIVE_INFINITY, save, alamutOp)).toBe(0);
    });
  });
});
