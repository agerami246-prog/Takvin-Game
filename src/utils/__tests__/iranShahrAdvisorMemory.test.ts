import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ADVISOR_ALIGNMENT_MAX,
  ADVISOR_ALIGNMENT_MIN,
  ADVISOR_META,
  ALL_ADVISOR_IDS,
  JAM_CUP_PIECE_ID,
  KAVIAN_FLAG_PIECE_ID,
  SEVEN_LABORS_PIECE_ID,
  SIMORGH_FEATHER_PIECE_ID,
  WHITE_DEMON_CAVE_PIECE_ID,
  adjustAdvisorAlignment,
  applyAdvisorDiplomacyModifier,
  applyShahnamehArmyPowerBonus,
  applyShahnamehHeroPowerBonus,
  applyShahnamehResearchSpeedBonus,
  computeLiterarySnapshotInto,
  createEmptyLiterarySnapshot,
  getAdvisorReactionBarkFa,
  getDefaultLiteraryOperationalState,
  getLiteraryOperationalStorageKey,
  hasScienceMonumentInSave,
  loadLiteraryOperationalState,
  resolveLiteraryChoice,
  saveLiteraryOperationalState,
  setNarrativeFlag,
} from '../iranShahrLiteraryEngine';
import {
  collectIranShahrGameSaveBundle,
  hydrateIranShahrStorageFromGameSave,
  clearIranShahrStorageForSaveId,
} from '../iranShahrBundleEngine';
import { getInitialIranShahrSaveData } from '../iranShahrSaveEngine';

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
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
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

describe('iranShahrAdvisorMemory & Narrative v1.1 integration', () => {
  beforeEach(() => {
    const localStorage = createMemoryStorage();
    vi.stubGlobal('window', {
      localStorage,
      dispatchEvent: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('provides Persian reaction barks and metadata for all 3 key advisors across -3..+3', () => {
    expect(ALL_ADVISOR_IDS).toEqual(['cyrus', 'rostam', 'khajeh_nasir']);
    for (const id of ALL_ADVISOR_IDS) {
      const meta = ADVISOR_META[id];
      expect(meta.nameFa.length).toBeGreaterThan(2);
      expect(getAdvisorReactionBarkFa(id, ADVISOR_ALIGNMENT_MAX)).toBe(meta.positiveBarkFa);
      expect(getAdvisorReactionBarkFa(id, ADVISOR_ALIGNMENT_MIN)).toBe(meta.negativeBarkFa);
      expect(getAdvisorReactionBarkFa(id, 0)).toBe(meta.neutralHintFa);
      expect(getAdvisorReactionBarkFa(id, Number.NaN)).toBe(meta.neutralHintFa);
    }
  });

  it('persists narrativeFlags and advisorAlignment per saveId, hydrates bundles, and clears via clearIranShahrStorageForSaveId', () => {
    let op = getDefaultLiteraryOperationalState();
    op = setNarrativeFlag(op, 'SARDAR_TRUSTED', true);
    op = setNarrativeFlag(op, 'SIMORGH_FEATHER', true);
    op = adjustAdvisorAlignment(op, 'cyrus', 3);
    op = adjustAdvisorAlignment(op, 'rostam', -2);
    op = adjustAdvisorAlignment(op, 'khajeh_nasir', 1);

    saveLiteraryOperationalState(op, 'save_alpha');
    expect(window.localStorage.getItem(getLiteraryOperationalStorageKey('save_alpha'))).not.toBeNull();
    expect(loadLiteraryOperationalState('save_beta').narrativeFlags.SARDAR_TRUSTED).toBe(false);

    const bundle = collectIranShahrGameSaveBundle('save_alpha');
    expect(bundle?.literary?.narrativeFlags.SARDAR_TRUSTED).toBe(true);
    expect(bundle?.literary?.advisorAlignment.cyrus).toBe(3);
    expect(bundle?.literary?.advisorAlignment.rostam).toBe(-2);

    const hydrated = hydrateIranShahrStorageFromGameSave('save_gamma', bundle, { overwrite: true });
    expect(hydrated).toBe(true);
    const loadedGamma = loadLiteraryOperationalState('save_gamma');
    expect(loadedGamma.narrativeFlags.SIMORGH_FEATHER).toBe(true);
    expect(loadedGamma.advisorAlignment.khajeh_nasir).toBe(1);

    clearIranShahrStorageForSaveId('save_alpha');
    expect(window.localStorage.getItem(getLiteraryOperationalStorageKey('save_alpha'))).toBeNull();
    expect(loadLiteraryOperationalState('save_gamma').advisorAlignment.cyrus).toBe(3);
  });

  it('completes all 5 Shahnameh pieces end-to-end while keeping schemaVersion: 2 and Zero-Allocation snapshot', () => {
    let save = getInitialIranShahrSaveData();
    let op = getDefaultLiteraryOperationalState();

    // 1. Simorgh
    const r1 = resolveLiteraryChoice(save, op, SIMORGH_FEATHER_PIECE_ID, 'preserve_sacred_feather');
    expect(r1.ok).toBe(true);
    save = r1.nextSave;
    op = r1.nextOperational;

    // 2. Seven Labors (3 + 2 + 2 = 7)
    const r2a = resolveLiteraryChoice(save, op, SEVEN_LABORS_PIECE_ID, 'heroic_swift_march');
    const r2b = resolveLiteraryChoice(r2a.nextSave, r2a.nextOperational, SEVEN_LABORS_PIECE_ID, 'cautious_engineering_clear');
    const r2c = resolveLiteraryChoice(r2b.nextSave, r2b.nextOperational, SEVEN_LABORS_PIECE_ID, 'cautious_engineering_clear');
    expect(r2c.reason).toBe('resolved');
    save = r2c.nextSave;
    op = r2c.nextOperational;

    // 3. White Demon Cave using unlocked SIMORGH_FEATHER
    const r3 = resolveLiteraryChoice(save, op, WHITE_DEMON_CAVE_PIECE_ID, 'burn_feather_break_blindness');
    expect(r3.ok).toBe(true);
    save = r3.nextSave;
    op = r3.nextOperational;

    // 4. Kavian Flag
    const r4 = resolveLiteraryChoice(save, op, KAVIAN_FLAG_PIECE_ID, 'raise_peoples_kavian_flag');
    expect(r4.ok).toBe(true);
    save = r4.nextSave;
    op = r4.nextOperational;

    // 5. Jam Cup
    const r5 = resolveLiteraryChoice(save, op, JAM_CUP_PIECE_ID, 'deep_galaxy_observation');
    expect(r5.ok).toBe(true);
    save = r5.nextSave;
    op = r5.nextOperational;

    expect(save.schemaVersion).toBe(2);
    expect(save.sevenLaborsProgress).toBe(7);

    const snap = createEmptyLiterarySnapshot();
    const returned = computeLiterarySnapshotInto(snap, save, op);
    expect(returned).toBe(snap);
    expect(snap.shahnamehSolvedCount).toBe(5);
    expect(snap.shahnamehCompleted).toBe(true);
    expect(snap.hasOxHeadMace).toBe(true);
    expect(snap.revealedBeaconsCount).toBe(3);

    expect(snap.advisorRostam).toBe(3);
    expect(snap.advisorKhajehNasir).toBe(3);

    expect(applyShahnamehArmyPowerBonus(100, save, op)).toBeCloseTo(123, 4);
    expect(applyShahnamehHeroPowerBonus(100, save, op)).toBeCloseTo(135, 4);
    expect(applyAdvisorDiplomacyModifier(100, save, op)).toBeCloseTo(130, 4);
    expect(applyShahnamehResearchSpeedBonus(100, save, op)).toBeCloseTo(137, 4);
    expect(hasScienceMonumentInSave(save)).toBe(false);
  });
});
