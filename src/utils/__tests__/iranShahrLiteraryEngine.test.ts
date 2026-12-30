import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  IRANSHAHR_LITERARY_PIECES,
  getIranShahrLiteraryPieceById,
} from '../iranplanetRegistry';
import { getInitialIranShahrSaveData } from '../iranShahrSaveEngine';
import {
  IRANSHAHR_ALL_BASE_STORAGE_KEYS,
  collectIranShahrGameSaveBundle,
  hydrateIranShahrStorageFromGameSave,
  sanitizeIranShahrGameSaveBundle,
} from '../iranShahrBundleEngine';
import {
  ADVISOR_ALIGNMENT_MAX,
  ADVISOR_ALIGNMENT_MIN,
  BANI_ADAM_PIECE_ID,
  CROW_AND_PARTRIDGE_PIECE_ID,
  ELEPHANT_IN_DARK_PIECE_ID,
  FAMINE_WISDOM_PIECE_ID,
  FOX_AND_ROOSTER_PIECE_ID,
  HONEST_MINISTER_PIECE_ID,
  JAM_CUP_PIECE_ID,
  KALILA_BOOK_PIECE_IDS,
  KAVIAN_FLAG_PIECE_ID,
  LADDER_OF_HEAVEN_PIECE_ID,
  LION_AND_OX_PIECE_ID,
  LITERARY_ENCOUNTER_REGISTRY,
  LITERARY_MIN_GOLD_FLOOR,
  LITERARY_MIN_STABILITY_FLOOR,
  LITERARY_OPERATIONAL_STORAGE_KEY,
  LUMINOUS_REEDBED_PIECE_ID,
  MAX_ARMY_MORALE_MODIFIER_RATIO,
  MAX_CLIMATE_STABILITY_BONUS_RATIO,
  MAX_CORRUPTION_SHIELD_RATIO,
  MAX_COUNTER_ESPIONAGE_DEFENSE_BONUS_RATIO,
  MAX_DAO_HALL_GROWTH_BONUS_RATIO,
  MAX_DAO_TABLET_RESEARCH_BONUS_RATIO,
  MAX_DEFENSE_VULNERABILITY_RATIO,
  MAX_DIPLOMACY_REPUTATION_BONUS_RATIO,
  MAX_EARTHQUAKE_SHOCK_RATIO,
  MAX_ENVIRONMENTAL_CORRUPTION_RATIO,
  MAX_FAMINE_PROTECTION_RATIO,
  MAX_GROUP_DEFENSE_BONUS_RATIO,
  MAX_INTERNAL_DISCORD_RATIO,
  MAX_INTERNAL_SECURITY_BONUS_RATIO,
  MAX_MARKET_TRADE_BONUS_RATIO,
  MAX_MINING_EFFICIENCY_BONUS_RATIO,
  MAX_PRODUCTION_SPEED_BONUS_RATIO,
  MAX_REINCARNATION_SPEED_BONUS_RATIO,
  MAX_SHORT_TERM_PRESTIGE_BONUS_RATIO,
  MAX_SOCIAL_UNREST_RATIO,
  MAX_SOUL_ESSENCE_BONUS_RATIO,
  MAX_SPACE_ASCENSION_BONUS_RATIO,
  MAX_SPECIALIZED_POWER_BONUS_RATIO,
  MAX_TACTICAL_ADVANTAGE_BONUS_RATIO,
  MAX_TAX_REVENUE_BONUS_RATIO,
  MERCHANT_PLEA_PIECE_ID,
  MIN_ARMY_MORALE_MODIFIER_RATIO,
  MIN_ARMY_POWER_BONUS_RATIO,
  MIN_DAO_HALL_GROWTH_BONUS_RATIO,
  MIN_DIPLOMACY_REPUTATION_BONUS_RATIO,
  MIN_INTERNAL_SECURITY_BONUS_RATIO,
  MIN_MARKET_TRADE_BONUS_RATIO,
  MIN_MINING_EFFICIENCY_BONUS_RATIO,
  MIN_PRODUCTION_SPEED_BONUS_RATIO,
  MIN_TAX_REVENUE_BONUS_RATIO,
  ALL_LITERARY_COMPLETION_BLESSING_RATIO,
  MAX_NOWRUZ_FOOD_GROWTH_BONUS_RATIO,
  MAX_NOWRUZ_ORIGIN_ENERGY_BONUS_RATIO,
  NOWRUZ_BOOK_PIECE_IDS,
  NOWRUZ_GRAND_MORALE_JUMP_POINTS,
  NOWRUZ_SPRING_FESTIVAL_PIECE_ID,
  OX_HEAD_MACE_RELIC_ID,
  PARROT_AND_MERCHANT_PIECE_ID,
  SECRET_CASKETS_PIECE_ID,
  SEVEN_LABORS_PIECE_ID,
  SIMORGH_FEATHER_PIECE_ID,
  SIMORGH_FEATHER_RELIC_ID,
  SIMORGH_MIN_ENERGY_FLOOR,
  TAMED_PIGEONS_PIECE_ID,
  WHITE_DEMON_CAVE_PIECE_ID,
  WINTER_REFUGE_PIECE_ID,
  adjustAdvisorAlignment,
  applyAdvisorDiplomacyModifier,
  applyAllLiteraryCompletionBlessing,
  applyAllLiteraryCompletionMoraleBlessing,
  applyKalilaArmyMoraleModifier,
  applyKalilaClimateStabilityBonus,
  applyKalilaConspiracyMoraleShield,
  applyKalilaCounterEspionageDefenseBonus,
  applyKalilaDaoResearchAndCorruptionModifier,
  applyKalilaEnvironmentalCorruptionMoralePenalty,
  applyKalilaGroupDefenseBonus,
  applyKalilaInternalDiscordPenalty,
  applyKalilaMiningEfficiencyModifier,
  applyKalilaPrestigeDiplomacyBonus,
  applyKalilaSecurityDefenseModifier,
  applyNowruzFoodGrowthBonus,
  applyNowruzMoraleRestoration,
  applyNowruzOriginEnergyBonus,
  resetNowruzDarknessAndUnrestInOperational,
  applyRumiDaoHallGrowthModifier,
  applyRumiDaoResearchBonus,
  applyRumiDefenseVulnerabilityPenalty,
  applyRumiEarthquakeShockPenalty,
  applyRumiProductionModifier,
  applyRumiReincarnationSpeedBonus,
  applyRumiSoulEssenceBonus,
  applyRumiSpaceAscensionBonus,
  applyRumiSpecializedPowerBonus,
  applyRumiStage6AscensionThreshold,
  applyRumiTacticalAdvantageBonus,
  applySaadiCityUnityTaxModifier,
  applySaadiCorruptionImmunityShield,
  applySaadiDiplomacyReputationBonus,
  applySaadiFamineReliefProtection,
  applySaadiMarketTradeBonus,
  applySaadiSocialUnrestStabilityPenalty,
  applyShahnamehArmyPowerBonus,
  applyShahnamehHeroPowerBonus,
  applyShahnamehResearchSpeedBonus,
  applySimorghCrisisRescueShield,
  applySimorghSpiritMoraleBonus,
  applySimorghWisdomAura,
  computeLiterarySnapshot,
  computeLiterarySnapshotInto,
  consumeSimorghRescueShield,
  createEmptyLiterarySnapshot,
  getAdvisorReactionBarkFa,
  getDefaultLiteraryOperationalState,
  getLiteraryEncounterById,
  getLiteraryEncountersByBook,
  getLiteraryOperationalStorageKey,
  hasNarrativeFlag,
  loadLiteraryOperationalState,
  resolveLiteraryChoice,
  sanitizeLiteraryOperationalState,
  saveLiteraryOperationalState,
  setNarrativeFlag,
} from '../iranShahrLiteraryEngine';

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

describe('iranShahrLiteraryEngine — Phase 27 (Simorgh & Data-Driven Literary Registry)', () => {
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

  it('registers all 20 literary pieces cleanly with governance typing and activates Simorgh', () => {
    expect(LITERARY_ENCOUNTER_REGISTRY).toHaveLength(IRANSHAHR_LITERARY_PIECES.length);
    expect(LITERARY_ENCOUNTER_REGISTRY).toHaveLength(20);

    const simorgh = getLiteraryEncounterById(SIMORGH_FEATHER_PIECE_ID);
    expect(simorgh).toBeDefined();
    expect(simorgh?.isActivePlayable).toBe(true);
    expect(simorgh?.book).toBe('shahnameh');
    expect(simorgh?.portraitId).toBe('simurgh');
    expect(simorgh?.choices).toHaveLength(3);

    expect(getIranShahrLiteraryPieceById('honest_minister')?.rewardCategory).toBe('governance');
    expect(getIranShahrLiteraryPieceById('lion_and_ox')?.rewardCategory).toBe('governance');

    expect(getLiteraryEncountersByBook('shahnameh').length).toBeGreaterThanOrEqual(5);
    expect(getLiteraryEncountersByBook('saadi').length).toBeGreaterThanOrEqual(5);
    expect(getLiteraryEncountersByBook('rumi').length).toBeGreaterThanOrEqual(4);
    expect(getLiteraryEncountersByBook('kalila').length).toBeGreaterThanOrEqual(5);
    expect(getLiteraryEncountersByBook('nowruz')).toHaveLength(1);
  });

  it('reports neutral snapshot before Simorgh is solved', () => {
    const save = getInitialIranShahrSaveData();
    const op = getDefaultLiteraryOperationalState();
    const snap = computeLiterarySnapshot(save, op);

    expect(snap.totalRegistryPieces).toBe(20);
    expect(snap.activePlayableCount).toBe(20);
    expect(snap.solvedCount).toBe(0);
    expect(snap.simorghSolved).toBe(false);
    expect(snap.simorghRescueReady).toBe(false);
    expect(snap.spiritAuraBonusRatio).toBe(0);
    expect(snap.crisisMoraleShieldRatio).toBe(0);
    expect(applySimorghWisdomAura(100, save, op)).toBe(100);
    expect(applySimorghCrisisRescueShield(20, save, op)).toBe(20);
    expect(applySimorghSpiritMoraleBonus(70, save, op)).toBe(70);
  });

  it('resolves ignite_simorgh_feather atomically, activates shield, and prevents duplicate reward', () => {
    const save = getInitialIranShahrSaveData();
    const op = getDefaultLiteraryOperationalState();

    const res = resolveLiteraryChoice(
      save,
      op,
      SIMORGH_FEATHER_PIECE_ID,
      'ignite_simorgh_feather',
      1700000001000,
    );

    expect(res.ok).toBe(true);
    expect(res.reason).toBe('resolved');
    expect(res.rescueShieldActivated).toBe(true);
    expect(res.soulEssenceDelta).toBe(35);
    expect(res.moraleDelta).toBe(12);
    expect(res.grantedRelic).toBe(SIMORGH_FEATHER_RELIC_ID);
    expect(res.nextSave.schemaVersion).toBe(2);
    expect(res.nextSave.solvedLiteraryPieces[SIMORGH_FEATHER_PIECE_ID]).toBe(true);
    expect(res.nextSave.gatheredPlunder.gold).toBe(save.gatheredPlunder.gold - 60);
    expect(res.nextSave.gatheredPlunder.energy).toBe(save.gatheredPlunder.energy - 40);

    const snap = computeLiterarySnapshot(res.nextSave, res.nextOperational);
    expect(snap.simorghSolved).toBe(true);
    expect(snap.simorghRescueShieldCharges).toBe(1);
    expect(snap.simorghRescueReady).toBe(true);
    expect(snap.solvedCount).toBe(1);
    expect(snap.spiritAuraBonusRatio).toBeCloseTo(0.08, 4);
    expect(snap.crisisMoraleShieldRatio).toBeCloseTo(0.2, 4);

    // Active effects
    expect(applySimorghCrisisRescueShield(25, res.nextSave, res.nextOperational)).toBeCloseTo(20, 4);
    expect(applySimorghSpiritMoraleBonus(70, res.nextSave, res.nextOperational)).toBe(82);
    expect(applySimorghWisdomAura(100, res.nextSave, res.nextOperational)).toBeCloseTo(108, 4);

    // Consume rescue shield charge
    const consumed = consumeSimorghRescueShield(res.nextOperational);
    expect(consumed.consumed).toBe(true);
    expect(consumed.nextOperational.activeRescueShieldCharges).toBe(0);
    expect(consumeSimorghRescueShield(consumed.nextOperational).consumed).toBe(false);

    // Duplicate prevention
    const duplicate = resolveLiteraryChoice(
      res.nextSave,
      res.nextOperational,
      SIMORGH_FEATHER_PIECE_ID,
      'preserve_sacred_feather',
    );
    expect(duplicate.ok).toBe(false);
    expect(duplicate.reason).toBe('already_solved');
    expect(duplicate.nextSave.gatheredPlunder.gold).toBe(res.nextSave.gatheredPlunder.gold);
  });

  it('rejects ignite_simorgh_feather when resources are insufficient', () => {
    const save = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 10, energy: 10, stone: 100, rareRelics: [] },
    };
    const res = resolveLiteraryChoice(
      save,
      getDefaultLiteraryOperationalState(),
      SIMORGH_FEATHER_PIECE_ID,
      'ignite_simorgh_feather',
    );
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('insufficient_resources');
    expect(res.nextSave.solvedLiteraryPieces[SIMORGH_FEATHER_PIECE_ID]).toBeUndefined();
  });

  it('resolves preserve_sacred_feather at zero cost with lasting wisdom & calm aura', () => {
    const save = getInitialIranShahrSaveData();
    const res = resolveLiteraryChoice(
      save,
      getDefaultLiteraryOperationalState(),
      SIMORGH_FEATHER_PIECE_ID,
      'preserve_sacred_feather',
      1700000002000,
    );

    expect(res.ok).toBe(true);
    expect(res.reason).toBe('resolved');
    expect(res.rescueShieldActivated).toBe(false);
    expect(res.nextSave.gatheredPlunder.gold).toBe(save.gatheredPlunder.gold);
    expect(res.nextSave.gatheredPlunder.energy).toBe(save.gatheredPlunder.energy);
    expect(res.nextSave.solvedLiteraryPieces[SIMORGH_FEATHER_PIECE_ID]).toBe(true);
    expect(res.nextSave.gatheredPlunder.rareRelics).toContain(SIMORGH_FEATHER_RELIC_ID);

    const snap = computeLiterarySnapshot(res.nextSave, res.nextOperational);
    expect(snap.spiritAuraBonusRatio).toBeCloseTo(0.12, 4);
    expect(snap.crisisMoraleShieldRatio).toBeCloseTo(0.12, 4);
    expect(snap.spiritMoraleBonusPoints).toBe(6);
    expect(applySimorghWisdomAura(200, res.nextSave, res.nextOperational)).toBeCloseTo(224, 4);
    expect(applySimorghCrisisRescueShield(50, res.nextSave, res.nextOperational)).toBeCloseTo(44, 4);
  });

  it('applies real reckless penalties with anti-soft-lock floor and allows retrying wisely', () => {
    const save = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 100, energy: 30, stone: 100, rareRelics: [] },
    };
    const res = resolveLiteraryChoice(
      save,
      getDefaultLiteraryOperationalState(),
      SIMORGH_FEATHER_PIECE_ID,
      'reckless_flame_test',
      1700000003000,
    );

    expect(res.ok).toBe(true);
    expect(res.reason).toBe('penalty_applied');
    expect(res.nextSave.solvedLiteraryPieces[SIMORGH_FEATHER_PIECE_ID]).toBeUndefined();
    expect(res.nextSave.gatheredPlunder.gold).toBe(80);
    // Energy starts at 30, penalty -35 -> clamped at anti-soft-lock floor 20
    expect(res.nextSave.gatheredPlunder.energy).toBe(SIMORGH_MIN_ENERGY_FLOOR);
    expect(res.nextOperational.spiritMoraleBonusPoints).toBe(-6);
    expect(res.nextOperational.totalAttempts).toBe(1);
    expect(applySimorghSpiritMoraleBonus(70, res.nextSave, res.nextOperational)).toBe(64);

    // Retry wisely with preserve_sacred_feather
    const retry = resolveLiteraryChoice(
      res.nextSave,
      res.nextOperational,
      SIMORGH_FEATHER_PIECE_ID,
      'preserve_sacred_feather',
      1700000004000,
    );
    expect(retry.ok).toBe(true);
    expect(retry.reason).toBe('resolved');
    expect(retry.nextSave.solvedLiteraryPieces[SIMORGH_FEATHER_PIECE_ID]).toBe(true);
    expect(retry.nextOperational.spiritMoraleBonusPoints).toBe(6);
    expect(retry.nextOperational.totalAttempts).toBe(2);
  });

  it('rejects invalid piece ids and invalid choice ids cleanly', () => {
    const save = getInitialIranShahrSaveData();
    const op = getDefaultLiteraryOperationalState();

    expect(resolveLiteraryChoice(save, op, 'unknown_piece', 'x').reason).toBe('invalid_piece');
    expect(resolveLiteraryChoice(save, op, NOWRUZ_SPRING_FESTIVAL_PIECE_ID, 'x').reason).toBe(
      'invalid_choice',
    );
    expect(
      resolveLiteraryChoice(save, op, SIMORGH_FEATHER_PIECE_ID, 'nonexistent_choice').reason,
    ).toBe('invalid_choice');
  });

  it('isolates saveId persistence and integrates with iranShahrBundleEngine', () => {
    expect(IRANSHAHR_ALL_BASE_STORAGE_KEYS).toContain(LITERARY_OPERATIONAL_STORAGE_KEY);
    expect(getLiteraryOperationalStorageKey('save_a')).not.toBe(
      getLiteraryOperationalStorageKey('save_b'),
    );

    const saveA = getInitialIranShahrSaveData();
    const resA = resolveLiteraryChoice(
      saveA,
      getDefaultLiteraryOperationalState(),
      SIMORGH_FEATHER_PIECE_ID,
      'ignite_simorgh_feather',
    );
    saveLiteraryOperationalState(resA.nextOperational, 'save_a');

    expect(loadLiteraryOperationalState('save_a').activeRescueShieldCharges).toBe(1);
    expect(loadLiteraryOperationalState('save_b').activeRescueShieldCharges).toBe(0);

    const bundle = collectIranShahrGameSaveBundle('save_a');
    expect(bundle?.literary?.activeRescueShieldCharges).toBe(1);

    const sanitized = sanitizeIranShahrGameSaveBundle(bundle);
    expect(sanitized?.literary?.records[SIMORGH_FEATHER_PIECE_ID]?.solved).toBe(true);

    const hydrated = hydrateIranShahrStorageFromGameSave('save_c', bundle, { overwrite: true });
    expect(hydrated).toBe(true);
    expect(loadLiteraryOperationalState('save_c').activeRescueShieldCharges).toBe(1);
  });

  it('sanitizes NaN, Infinity, negative values, and malformed records safely', () => {
    const clean = sanitizeLiteraryOperationalState({
      activeRescueShieldCharges: Number.NaN,
      spiritAuraBonusRatio: Number.POSITIVE_INFINITY,
      crisisMoraleShieldRatio: -5,
      spiritMoraleBonusPoints: 9999,
      totalAttempts: -10,
      records: {
        not_in_registry: { solved: true },
        [SIMORGH_FEATHER_PIECE_ID]: {
          solved: true,
          attempts: Number.NaN,
          spiritAuraBonusRatio: 50,
          crisisMoraleShieldRatio: Number.NaN,
          rescueShieldCharges: -2,
        },
      },
    });

    expect(clean.activeRescueShieldCharges).toBe(0);
    expect(clean.spiritAuraBonusRatio).toBe(0);
    expect(clean.crisisMoraleShieldRatio).toBe(0);
    expect(clean.spiritMoraleBonusPoints).toBe(18);
    expect(clean.totalAttempts).toBe(0);
    expect(clean.records['not_in_registry']).toBeUndefined();
    expect(clean.records[SIMORGH_FEATHER_PIECE_ID]?.attempts).toBe(0);
    expect(clean.records[SIMORGH_FEATHER_PIECE_ID]?.spiritAuraBonusRatio).toBe(0.25);

    expect(applySimorghWisdomAura(Number.NaN, null, null)).toBe(0);
    expect(applySimorghCrisisRescueShield(Number.NaN, null, null)).toBe(0);
    expect(applySimorghSpiritMoraleBonus(Number.NaN, null, null)).toBe(0);
  });

  it('computes snapshots with Zero-Allocation via computeLiterarySnapshotInto', () => {
    const out = createEmptyLiterarySnapshot();
    const save = getInitialIranShahrSaveData();
    const res = resolveLiteraryChoice(
      save,
      getDefaultLiteraryOperationalState(),
      SIMORGH_FEATHER_PIECE_ID,
      'ignite_simorgh_feather',
    );

    const ref1 = computeLiterarySnapshotInto(out, save, getDefaultLiteraryOperationalState());
    expect(ref1).toBe(out);
    expect(out.simorghSolved).toBe(false);
    expect(out.solvedCount).toBe(0);

    const ref2 = computeLiterarySnapshotInto(out, res.nextSave, res.nextOperational);
    expect(ref2).toBe(out);
    expect(out.simorghSolved).toBe(true);
    expect(out.solvedCount).toBe(1);
    expect(out.simorghRescueShieldCharges).toBe(1);
    expect(out.spiritAuraBonusPercent).toBe(8);
    expect(out.crisisMoraleShieldPercent).toBe(20);
  });

  it('sets SIMORGH_FEATHER flag automatically on ignite and preserve choices and hydrates legacy saves', () => {
    const save = getInitialIranShahrSaveData();
    const ignited = resolveLiteraryChoice(
      save,
      getDefaultLiteraryOperationalState(),
      SIMORGH_FEATHER_PIECE_ID,
      'ignite_simorgh_feather',
    );
    expect(hasNarrativeFlag(ignited.nextOperational, 'SIMORGH_FEATHER')).toBe(true);
    expect(ignited.triggeredFlags).toContain('SIMORGH_FEATHER');

    const preserved = resolveLiteraryChoice(
      save,
      getDefaultLiteraryOperationalState(),
      SIMORGH_FEATHER_PIECE_ID,
      'preserve_sacred_feather',
    );
    expect(hasNarrativeFlag(preserved.nextOperational, 'SIMORGH_FEATHER')).toBe(true);

    // Legacy Phase 27 save missing narrativeFlags object
    const legacy = sanitizeLiteraryOperationalState({
      version: 1,
      records: {
        [SIMORGH_FEATHER_PIECE_ID]: {
          solved: true,
          chosenChoiceId: 'preserve_sacred_feather',
          attempts: 1,
        },
      },
    });
    expect(legacy.narrativeFlags.SIMORGH_FEATHER).toBe(true);
    expect(legacy.narrativeFlags.CORRUPT_VIZIER).toBe(false);
    expect(legacy.advisorAlignment).toEqual({ cyrus: 0, rostam: 0, khajeh_nasir: 0 });
  });

  it('Phase 28 (seven_labors IR-13): progresses sevenLaborsProgress to 7 and harvests SARDAR_TRUSTED / SARDAR_PURGED / rostam -3', () => {
    const meta = getLiteraryEncounterById(SEVEN_LABORS_PIECE_ID);
    expect(meta?.narrativeCode).toBe('IR-13');
    expect(meta?.act).toBe(2);
    expect(meta?.triggerMonumentId).toBe('chogha_zanbil');
    expect(meta?.isActivePlayable).toBe(true);

    const save = getInitialIranShahrSaveData();

    // SARDAR_TRUSTED reduces first-labor damage by 50% (28 -> 14 energy loss)
    const trustedOp = setNarrativeFlag(getDefaultLiteraryOperationalState(), 'SARDAR_TRUSTED', true);
    const step1 = resolveLiteraryChoice(save, trustedOp, SEVEN_LABORS_PIECE_ID, 'heroic_swift_march');
    expect(step1.ok).toBe(true);
    expect(step1.reason).toBe('progress_advanced');
    expect(step1.nextSave.sevenLaborsProgress).toBe(3);
    expect(step1.nextSave.gatheredPlunder.energy).toBe(save.gatheredPlunder.energy - 14);
    expect(step1.nextOperational.advisorAlignment.rostam).toBe(1);

    // SARDAR_PURGED + rostam -3 increases first-labor damage risk
    let purgedOp = setNarrativeFlag(getDefaultLiteraryOperationalState(), 'SARDAR_PURGED', true);
    purgedOp = adjustAdvisorAlignment(purgedOp, 'rostam', -3);
    const purgedStep = resolveLiteraryChoice(save, purgedOp, SEVEN_LABORS_PIECE_ID, 'heroic_swift_march');
    expect(purgedStep.ok).toBe(true);
    // 28 * 1.15 * 1.1 = 35.42 -> 35
    expect(purgedStep.nextSave.gatheredPlunder.energy).toBe(save.gatheredPlunder.energy - 35);
    expect(purgedStep.reactiveBarkFa).toBe(getAdvisorReactionBarkFa('rostam', -3));

    // Complete remaining labors to reach 7/7 using cautious_engineering_clear (+2 each)
    const step2 = resolveLiteraryChoice(
      step1.nextSave,
      step1.nextOperational,
      SEVEN_LABORS_PIECE_ID,
      'cautious_engineering_clear',
    );
    expect(step2.nextSave.sevenLaborsProgress).toBe(5);
    expect(step2.reason).toBe('progress_advanced');
    expect(step2.nextOperational.advisorAlignment.khajeh_nasir).toBe(1);

    const step3 = resolveLiteraryChoice(
      step2.nextSave,
      step2.nextOperational,
      SEVEN_LABORS_PIECE_ID,
      'cautious_engineering_clear',
    );
    expect(step3.reason).toBe('resolved');
    expect(step3.nextSave.sevenLaborsProgress).toBe(7);
    expect(step3.nextSave.solvedLiteraryPieces[SEVEN_LABORS_PIECE_ID]).toBe(true);
    expect(step3.nextSave.schemaVersion).toBe(2);
  });

  it('Phase 29 (white_demon_cave IR-15): unlocks Simorgh feather choice, handles CORRUPT_VIZIER irony, grants ox_head_mace, and retries oblivion', () => {
    const meta = getLiteraryEncounterById(WHITE_DEMON_CAVE_PIECE_ID);
    expect(meta?.narrativeCode).toBe('IR-15');
    expect(meta?.triggerMonumentId).toBe('alamut_castle');

    const save = getInitialIranShahrSaveData();
    const baseOp = getDefaultLiteraryOperationalState();

    // Locked without SIMORGH_FEATHER
    const locked = resolveLiteraryChoice(
      save,
      baseOp,
      WHITE_DEMON_CAVE_PIECE_ID,
      'burn_feather_break_blindness',
    );
    expect(locked.ok).toBe(false);
    expect(locked.reason).toBe('flag_required');

    // Oblivion option applies penalty without marking solved
    const oblivion = resolveLiteraryChoice(
      save,
      baseOp,
      WHITE_DEMON_CAVE_PIECE_ID,
      'yield_to_oblivion',
    );
    expect(oblivion.ok).toBe(true);
    expect(oblivion.reason).toBe('penalty_applied');
    expect(oblivion.nextSave.solvedLiteraryPieces[WHITE_DEMON_CAVE_PIECE_ID]).toBeUndefined();

    // With SIMORGH_FEATHER + CORRUPT_VIZIER
    let opWithFlags = setNarrativeFlag(oblivion.nextOperational, 'SIMORGH_FEATHER', true);
    opWithFlags = setNarrativeFlag(opWithFlags, 'CORRUPT_VIZIER', true);
    const won = resolveLiteraryChoice(
      oblivion.nextSave,
      opWithFlags,
      WHITE_DEMON_CAVE_PIECE_ID,
      'burn_feather_break_blindness',
    );
    expect(won.ok).toBe(true);
    expect(won.reason).toBe('resolved');
    expect(won.grantedRelic).toBe(OX_HEAD_MACE_RELIC_ID);
    expect(won.nextSave.gatheredPlunder.rareRelics).toContain(OX_HEAD_MACE_RELIC_ID);
    expect(won.messageFa).toContain('کنایه حافظ');
    expect(computeLiterarySnapshot(won.nextSave, won.nextOperational).hasOxHeadMace).toBe(true);
  });

  it('Phase 30 (kavian_flag IR-12): enforces -15% gold floor on peoples flag vs mercenary unity penalty', () => {
    const meta = getLiteraryEncounterById(KAVIAN_FLAG_PIECE_ID);
    expect(meta?.narrativeCode).toBe('IR-12');
    expect(meta?.triggerMonumentId).toBe('persepolis');

    const save = getInitialIranShahrSaveData();
    const flagRes = resolveLiteraryChoice(
      save,
      getDefaultLiteraryOperationalState(),
      KAVIAN_FLAG_PIECE_ID,
      'raise_peoples_kavian_flag',
    );
    expect(flagRes.ok).toBe(true);
    expect(flagRes.nextSave.gatheredPlunder.gold).toBe(Math.round(save.gatheredPlunder.gold * 0.85));
    expect(flagRes.nextOperational.cityUnityBonusRatio).toBeCloseTo(0.3, 4);
    expect(flagRes.nextOperational.armyPowerBonusRatio).toBeCloseTo(0.15, 4);
    expect(flagRes.nextOperational.advisorAlignment.cyrus).toBe(1);
    expect(flagRes.nextOperational.advisorAlignment.rostam).toBe(1);
    expect(applyShahnamehArmyPowerBonus(100, flagRes.nextSave, flagRes.nextOperational)).toBeCloseTo(115, 4);

    // Anti-soft-lock gold floor when treasury is low
    const poorSave = {
      ...save,
      gatheredPlunder: { gold: 16, energy: 100, stone: 100, rareRelics: [] },
    };
    const poorFlag = resolveLiteraryChoice(
      poorSave,
      getDefaultLiteraryOperationalState(),
      KAVIAN_FLAG_PIECE_ID,
      'raise_peoples_kavian_flag',
    );
    expect(poorFlag.nextSave.gatheredPlunder.gold).toBeGreaterThanOrEqual(
      Math.min(16, LITERARY_MIN_GOLD_FLOOR),
    );

    // Mercenary dilemma drops unity and Cyrus alignment
    const mercRes = resolveLiteraryChoice(
      save,
      getDefaultLiteraryOperationalState(),
      KAVIAN_FLAG_PIECE_ID,
      'hire_treasury_mercenaries',
    );
    expect(mercRes.ok).toBe(true);
    expect(mercRes.nextOperational.cityUnityBonusRatio).toBeCloseTo(-0.1, 4);
    expect(mercRes.nextOperational.armyPowerBonusRatio).toBeCloseTo(0.18, 4);
    expect(mercRes.nextOperational.advisorAlignment.cyrus).toBe(-1);
  });

  it('Phase 31 (jam_cup IR-18): reveals 3 beacons on deep scan (-25% energy floor) vs 1 beacon on near scan', () => {
    const meta = getLiteraryEncounterById(JAM_CUP_PIECE_ID);
    expect(meta?.narrativeCode).toBe('IR-18');
    expect(meta?.act).toBe(3);
    expect(meta?.triggerMonumentId).toBe('adur_gushnasp');

    const save = getInitialIranShahrSaveData();
    const deep = resolveLiteraryChoice(
      save,
      getDefaultLiteraryOperationalState(),
      JAM_CUP_PIECE_ID,
      'deep_galaxy_observation',
    );
    expect(deep.ok).toBe(true);
    expect(deep.revealedBeaconsDelta).toBe(3);
    expect(deep.nextSave.gatheredPlunder.energy).toBe(Math.round(save.gatheredPlunder.energy * 0.75));
    expect(deep.nextOperational.revealedBeaconsCount).toBe(3);
    expect(deep.nextOperational.advisorAlignment.khajeh_nasir).toBe(1);
    expect(applyShahnamehResearchSpeedBonus(100, deep.nextSave, deep.nextOperational)).toBeCloseTo(118, 4);

    const near = resolveLiteraryChoice(
      save,
      getDefaultLiteraryOperationalState(),
      JAM_CUP_PIECE_ID,
      'near_orbit_scan',
    );
    expect(near.ok).toBe(true);
    expect(near.revealedBeaconsDelta).toBe(1);
    expect(near.nextSave.gatheredPlunder.energy).toBe(save.gatheredPlunder.energy);
    expect(near.nextOperational.researchSpeedBonusRatio).toBeCloseTo(0.08, 4);
  });

  it('clamps advisorAlignment to [-3, +3], applies buffs/debuffs, lifts Khajeh Nasir penalty with science monument, and completes 5/5 Shahnameh', () => {
    const save = getInitialIranShahrSaveData();
    let op = getDefaultLiteraryOperationalState();

    // Clamp checks
    op = adjustAdvisorAlignment(op, 'cyrus', 10);
    op = adjustAdvisorAlignment(op, 'rostam', 10);
    op = adjustAdvisorAlignment(op, 'khajeh_nasir', -10);
    expect(op.advisorAlignment.cyrus).toBe(ADVISOR_ALIGNMENT_MAX);
    expect(op.advisorAlignment.rostam).toBe(ADVISOR_ALIGNMENT_MAX);
    expect(op.advisorAlignment.khajeh_nasir).toBe(ADVISOR_ALIGNMENT_MIN);

    expect(applyAdvisorDiplomacyModifier(100, save, op)).toBeCloseTo(115, 4);
    expect(applyShahnamehHeroPowerBonus(100, save, op)).toBeCloseTo(115, 4);
    expect(applyShahnamehResearchSpeedBonus(100, save, op)).toBeCloseTo(90, 4);

    // Building Maragheh observatory lifts Khajeh Nasir -3 penalty
    const scienceSave = {
      ...save,
      unlockedMonuments: { ...save.unlockedMonuments, maragheh_observatory: true },
    };
    expect(applyShahnamehResearchSpeedBonus(100, scienceSave, op)).toBeCloseTo(100, 4);

    // Cyrus -3 penalty
    const badCyrusOp = adjustAdvisorAlignment(getDefaultLiteraryOperationalState(), 'cyrus', -5);
    expect(applyAdvisorDiplomacyModifier(100, save, badCyrusOp)).toBeCloseTo(90, 4);

    // Full 5/5 Shahnameh completion & NaN safety
    const fullSave = {
      ...save,
      solvedLiteraryPieces: {
        [SIMORGH_FEATHER_PIECE_ID]: true,
        [SEVEN_LABORS_PIECE_ID]: true,
        [WHITE_DEMON_CAVE_PIECE_ID]: true,
        [KAVIAN_FLAG_PIECE_ID]: true,
        [JAM_CUP_PIECE_ID]: true,
      },
    };
    const out = createEmptyLiterarySnapshot();
    const ref = computeLiterarySnapshotInto(out, fullSave, op);
    expect(ref).toBe(out);
    expect(out.shahnamehSolvedCount).toBe(5);
    expect(out.shahnamehCompleted).toBe(true);
    expect(out.solvedCount).toBe(5);

    expect(applyShahnamehArmyPowerBonus(Number.NaN, fullSave, op)).toBe(0);
    expect(applyShahnamehHeroPowerBonus(Number.NaN, fullSave, op)).toBe(0);
    expect(applyAdvisorDiplomacyModifier(Number.NaN, fullSave, op)).toBe(0);
    expect(applyShahnamehResearchSpeedBonus(Number.NaN, fullSave, op)).toBe(0);
    expect(applySaadiMarketTradeBonus(Number.NaN, fullSave, op)).toBe(0);
    expect(applySaadiDiplomacyReputationBonus(Number.NaN, fullSave, op)).toBe(0);
  });

  it('Phase 32 (merchant_plea IR-08): resolves condemn_commander_justice vs overlook_for_security with safe floors and advisor alignment', () => {
    const meta = getLiteraryEncounterById(MERCHANT_PLEA_PIECE_ID);
    expect(meta).toBeDefined();
    expect(meta?.narrativeCode).toBe('IR-08');
    expect(meta?.book).toBe('saadi');
    expect(meta?.act).toBe(2);
    expect(meta?.triggerMonumentId).toBe('grand_bazaar');
    expect(meta?.portraitId).toBe('saadi');
    expect(meta?.secondaryPortraitId).toBe('cyrus');
    expect(meta?.isActivePlayable).toBe(true);
    expect(meta?.choices).toHaveLength(2);

    const save = getInitialIranShahrSaveData();
    const baseOp = getDefaultLiteraryOperationalState();

    // Option A: condemn_commander_justice
    const justice = resolveLiteraryChoice(
      save,
      baseOp,
      MERCHANT_PLEA_PIECE_ID,
      'condemn_commander_justice',
      1700000010000,
    );
    expect(justice.ok).toBe(true);
    expect(justice.reason).toBe('resolved');
    expect(justice.nextSave.schemaVersion).toBe(2);
    expect(justice.nextSave.solvedLiteraryPieces[MERCHANT_PLEA_PIECE_ID]).toBe(true);
    expect(justice.nextOperational.marketTradeBonusRatio).toBeCloseTo(0.25, 4);
    expect(justice.nextOperational.armyPowerBonusRatio).toBeCloseTo(-0.1, 4);
    expect(justice.nextOperational.spiritMoraleBonusPoints).toBe(-4);
    expect(justice.nextOperational.advisorAlignment.cyrus).toBe(1);
    expect(justice.nextOperational.advisorAlignment.rostam).toBe(-1);

    expect(applySaadiMarketTradeBonus(100, justice.nextSave, justice.nextOperational)).toBeCloseTo(125, 4);
    expect(applyShahnamehArmyPowerBonus(100, justice.nextSave, justice.nextOperational)).toBeCloseTo(90, 4);

    // Prevent duplicate resolution
    const dup = resolveLiteraryChoice(
      justice.nextSave,
      justice.nextOperational,
      MERCHANT_PLEA_PIECE_ID,
      'overlook_for_security',
    );
    expect(dup.ok).toBe(false);
    expect(dup.reason).toBe('already_solved');

    // Option B: overlook_for_security
    const security = resolveLiteraryChoice(
      save,
      baseOp,
      MERCHANT_PLEA_PIECE_ID,
      'overlook_for_security',
      1700000011000,
    );
    expect(security.ok).toBe(true);
    expect(security.reason).toBe('resolved');
    expect(security.nextOperational.armyPowerBonusRatio).toBeCloseTo(0.15, 4);
    expect(security.nextOperational.marketTradeBonusRatio).toBeCloseTo(-0.2, 4);
    expect(security.nextOperational.advisorAlignment.rostam).toBe(1);
    expect(security.nextOperational.advisorAlignment.cyrus).toBe(-1);

    expect(applyShahnamehArmyPowerBonus(100, security.nextSave, security.nextOperational)).toBeCloseTo(115, 4);
    expect(applySaadiMarketTradeBonus(100, security.nextSave, security.nextOperational)).toBeCloseTo(80, 4);
  });

  it('Phase 33 (winter_refuge IR-03): resolves shelter_winter_caravan (-15% floors, +25% diplomacy) vs close_winter_gates (-20% diplomacy)', () => {
    const meta = getLiteraryEncounterById(WINTER_REFUGE_PIECE_ID);
    expect(meta).toBeDefined();
    expect(meta?.narrativeCode).toBe('IR-03');
    expect(meta?.book).toBe('saadi');
    expect(meta?.act).toBe(1);
    expect(meta?.triggerMonumentId).toBe('traditional_icehouse');
    expect(meta?.portraitId).toBe('saadi');
    expect(meta?.isActivePlayable).toBe(true);
    expect(meta?.choices).toHaveLength(2);

    const save = getInitialIranShahrSaveData();
    const baseOp = getDefaultLiteraryOperationalState();

    // Option A: shelter_winter_caravan
    const shelter = resolveLiteraryChoice(
      save,
      baseOp,
      WINTER_REFUGE_PIECE_ID,
      'shelter_winter_caravan',
      1700000012000,
    );
    expect(shelter.ok).toBe(true);
    expect(shelter.reason).toBe('resolved');
    expect(shelter.nextSave.schemaVersion).toBe(2);
    expect(shelter.nextSave.solvedLiteraryPieces[WINTER_REFUGE_PIECE_ID]).toBe(true);
    expect(shelter.nextSave.gatheredPlunder.gold).toBe(Math.round(save.gatheredPlunder.gold * 0.85));
    expect(shelter.nextSave.gatheredPlunder.energy).toBe(Math.round(save.gatheredPlunder.energy * 0.85));
    expect(shelter.nextOperational.diplomacyReputationBonusRatio).toBeCloseTo(0.25, 4);
    expect(shelter.nextOperational.spiritMoraleBonusPoints).toBe(8);
    expect(shelter.nextOperational.advisorAlignment.cyrus).toBe(1);
    expect(applySaadiDiplomacyReputationBonus(100, shelter.nextSave, shelter.nextOperational)).toBeCloseTo(125, 4);
    // Negative base scores are not magnified into worse hostility
    expect(applySaadiDiplomacyReputationBonus(-20, shelter.nextSave, shelter.nextOperational)).toBe(-20);

    // Anti-soft-lock floors on low treasury/energy
    const lowSave = {
      ...save,
      gatheredPlunder: { gold: 16, energy: 22, stone: 100, rareRelics: [] },
    };
    const lowShelter = resolveLiteraryChoice(
      lowSave,
      baseOp,
      WINTER_REFUGE_PIECE_ID,
      'shelter_winter_caravan',
    );
    expect(lowShelter.nextSave.gatheredPlunder.gold).toBeGreaterThanOrEqual(
      Math.min(16, LITERARY_MIN_GOLD_FLOOR),
    );
    expect(lowShelter.nextSave.gatheredPlunder.energy).toBeGreaterThanOrEqual(
      Math.min(22, SIMORGH_MIN_ENERGY_FLOOR),
    );

    // Option B: close_winter_gates preserves resources cleanly
    const closed = resolveLiteraryChoice(
      save,
      baseOp,
      WINTER_REFUGE_PIECE_ID,
      'close_winter_gates',
      1700000013000,
    );
    expect(closed.ok).toBe(true);
    expect(closed.reason).toBe('resolved');
    expect(closed.nextSave.gatheredPlunder.gold).toBe(save.gatheredPlunder.gold);
    expect(closed.nextSave.gatheredPlunder.energy).toBe(save.gatheredPlunder.energy);
    expect(closed.nextOperational.diplomacyReputationBonusRatio).toBeCloseTo(-0.2, 4);
    expect(closed.nextOperational.spiritMoraleBonusPoints).toBe(-4);
    expect(closed.nextOperational.advisorAlignment.cyrus).toBe(-1);
    expect(applySaadiDiplomacyReputationBonus(100, closed.nextSave, closed.nextOperational)).toBeCloseTo(80, 4);
  });

  it('tracks Saadi 2/5 progress with Zero-Allocation, enforces NaN/ratio clamping, and isolates saveId persistence', () => {
    const save = getInitialIranShahrSaveData();
    const res1 = resolveLiteraryChoice(
      save,
      getDefaultLiteraryOperationalState(),
      MERCHANT_PLEA_PIECE_ID,
      'condemn_commander_justice',
    );
    const res2 = resolveLiteraryChoice(
      res1.nextSave,
      res1.nextOperational,
      WINTER_REFUGE_PIECE_ID,
      'shelter_winter_caravan',
    );

    const out = createEmptyLiterarySnapshot();
    const ref = computeLiterarySnapshotInto(out, res2.nextSave, res2.nextOperational);
    expect(ref).toBe(out);
    expect(out.saadiTotalCount).toBe(5);
    expect(out.saadiSolvedCount).toBe(2);
    expect(out.saadiCompleted).toBe(false);
    expect(out.solvedCount).toBe(2);
    expect(out.marketTradeBonusPercent).toBe(25);
    expect(out.diplomacyReputationBonusPercent).toBe(25);
    expect(out.armyPowerBonusPercent).toBe(-10);
    expect(out.advisorCyrus).toBe(2);
    expect(out.advisorRostam).toBe(-1);

    // SaveId isolation & bundle hydration
    saveLiteraryOperationalState(res2.nextOperational, 'saadi_slot_1');
    expect(loadLiteraryOperationalState('saadi_slot_1').marketTradeBonusRatio).toBeCloseTo(0.25, 4);
    expect(loadLiteraryOperationalState('saadi_slot_1').diplomacyReputationBonusRatio).toBeCloseTo(0.25, 4);
    expect(loadLiteraryOperationalState('saadi_slot_2').marketTradeBonusRatio).toBe(0);
    expect(loadLiteraryOperationalState('saadi_slot_2').diplomacyReputationBonusRatio).toBe(0);

    const bundle = collectIranShahrGameSaveBundle('saadi_slot_1');
    expect(bundle?.literary?.records[MERCHANT_PLEA_PIECE_ID]?.solved).toBe(true);
    expect(bundle?.literary?.records[WINTER_REFUGE_PIECE_ID]?.solved).toBe(true);
    hydrateIranShahrStorageFromGameSave('saadi_slot_3', bundle, { overwrite: true });
    expect(loadLiteraryOperationalState('saadi_slot_3').diplomacyReputationBonusRatio).toBeCloseTo(0.25, 4);

    // NaN & bounds clamping
    const bad = sanitizeLiteraryOperationalState({
      armyPowerBonusRatio: -99,
      marketTradeBonusRatio: 99,
      diplomacyReputationBonusRatio: Number.NaN,
      records: {
        [MERCHANT_PLEA_PIECE_ID]: {
          solved: true,
          marketTradeBonusRatio: -99,
          diplomacyReputationBonusRatio: 99,
          armyPowerBonusRatio: Number.POSITIVE_INFINITY,
        },
      },
    });
    expect(bad.armyPowerBonusRatio).toBe(MIN_ARMY_POWER_BONUS_RATIO);
    expect(bad.marketTradeBonusRatio).toBe(MAX_MARKET_TRADE_BONUS_RATIO);
    expect(bad.diplomacyReputationBonusRatio).toBe(0);
    expect(bad.records[MERCHANT_PLEA_PIECE_ID]?.marketTradeBonusRatio).toBe(MIN_MARKET_TRADE_BONUS_RATIO);
    expect(bad.records[MERCHANT_PLEA_PIECE_ID]?.diplomacyReputationBonusRatio).toBe(
      MAX_DIPLOMACY_REPUTATION_BONUS_RATIO,
    );
    expect(bad.records[MERCHANT_PLEA_PIECE_ID]?.armyPowerBonusRatio).toBe(0);

    // Minimum floor protection on negative modifiers
    expect(
      applySaadiMarketTradeBonus(100, res2.nextSave, {
        ...res2.nextOperational,
        marketTradeBonusRatio: MIN_MARKET_TRADE_BONUS_RATIO,
      }),
    ).toBeCloseTo(75, 4);
    expect(
      applySaadiDiplomacyReputationBonus(100, res2.nextSave, {
        ...res2.nextOperational,
        diplomacyReputationBonusRatio: MIN_DIPLOMACY_REPUTATION_BONUS_RATIO,
      }),
    ).toBeCloseTo(75, 4);
    expect(
      applyShahnamehArmyPowerBonus(100, res2.nextSave, {
        ...res2.nextOperational,
        armyPowerBonusRatio: MIN_ARMY_POWER_BONUS_RATIO,
      }),
    ).toBeCloseTo(85, 4);
  });

  it('Phase 34 (bani_adam IR-09): resolves mandatory solidarity vs free market with tax/unrest floors and Cyrus alignment', () => {
    const meta = getLiteraryEncounterById(BANI_ADAM_PIECE_ID);
    expect(meta).toBeDefined();
    expect(meta?.narrativeCode).toBe('IR-09');
    expect(meta?.book).toBe('saadi');
    expect(meta?.act).toBe(2);
    expect(meta?.triggerMonumentId).toBe('khaju_bridge');
    expect(meta?.portraitId).toBe('saadi');
    expect(meta?.secondaryPortraitId).toBe('cyrus');
    expect(meta?.isActivePlayable).toBe(true);
    expect(meta?.choices).toHaveLength(2);

    const save = getInitialIranShahrSaveData();
    const baseOp = getDefaultLiteraryOperationalState();

    // Option A: decree_mandatory_solidarity
    const solidarity = resolveLiteraryChoice(
      save,
      baseOp,
      BANI_ADAM_PIECE_ID,
      'decree_mandatory_solidarity',
      1700000020000,
    );
    expect(solidarity.ok).toBe(true);
    expect(solidarity.reason).toBe('resolved');
    expect(solidarity.nextSave.schemaVersion).toBe(2);
    expect(solidarity.nextSave.solvedLiteraryPieces[BANI_ADAM_PIECE_ID]).toBe(true);
    expect(solidarity.nextOperational.cityUnityBonusRatio).toBeCloseTo(0.25, 4);
    expect(solidarity.nextOperational.taxRevenueBonusRatio).toBeCloseTo(-0.15, 4);
    expect(solidarity.nextOperational.spiritMoraleBonusPoints).toBe(8);
    expect(solidarity.nextOperational.advisorAlignment.cyrus).toBe(1);
    expect(applySaadiCityUnityTaxModifier(100, solidarity.nextSave, solidarity.nextOperational)).toBeCloseTo(85, 4);
    expect(applyAdvisorDiplomacyModifier(100, solidarity.nextSave, solidarity.nextOperational)).toBeCloseTo(125, 4);

    // Duplicate prevention
    expect(
      resolveLiteraryChoice(
        solidarity.nextSave,
        solidarity.nextOperational,
        BANI_ADAM_PIECE_ID,
        'leave_to_free_market',
      ).reason,
    ).toBe('already_solved');

    // Option B: leave_to_free_market
    const market = resolveLiteraryChoice(
      save,
      baseOp,
      BANI_ADAM_PIECE_ID,
      'leave_to_free_market',
      1700000021000,
    );
    expect(market.ok).toBe(true);
    expect(market.reason).toBe('resolved');
    expect(market.nextOperational.socialUnrestRatio).toBeCloseTo(0.25, 4);
    expect(market.nextOperational.cityUnityBonusRatio).toBeCloseTo(-0.15, 4);
    expect(market.nextOperational.spiritMoraleBonusPoints).toBe(-8);
    expect(market.nextOperational.advisorAlignment.cyrus).toBe(-1);
    expect(applySaadiSocialUnrestStabilityPenalty(80, market.nextSave, market.nextOperational)).toBe(73);
    // Anti-soft-lock stability floor at 20
    expect(applySaadiSocialUnrestStabilityPenalty(22, market.nextSave, market.nextOperational)).toBe(
      LITERARY_MIN_STABILITY_FLOOR,
    );
  });

  it('Phase 35 (honest_minister IR-10): grants corruption immunity vs planting CORRUPT_VIZIER and harvesting it in white_demon_cave IR-15', () => {
    const meta = getLiteraryEncounterById(HONEST_MINISTER_PIECE_ID);
    expect(meta).toBeDefined();
    expect(meta?.narrativeCode).toBe('IR-10');
    expect(meta?.book).toBe('saadi');
    expect(meta?.act).toBe(2);
    expect(meta?.triggerMonumentId).toBe('ctesiphon_arch');
    expect(meta?.portraitId).toBe('saadi');
    expect(meta?.secondaryPortraitId).toBe('cyrus');
    expect(meta?.isActivePlayable).toBe(true);
    expect(meta?.choices).toHaveLength(2);

    const save = getInitialIranShahrSaveData();
    const baseOp = getDefaultLiteraryOperationalState();

    // Option A: appoint_honest_minister
    const honest = resolveLiteraryChoice(
      save,
      baseOp,
      HONEST_MINISTER_PIECE_ID,
      'appoint_honest_minister',
      1700000022000,
    );
    expect(honest.ok).toBe(true);
    expect(honest.reason).toBe('resolved');
    expect(honest.nextOperational.corruptionImmunityActive).toBe(true);
    expect(honest.nextOperational.corruptionShieldRatio).toBeCloseTo(0.6, 4);
    expect(honest.nextOperational.taxRevenueBonusRatio).toBeCloseTo(-0.1, 4);
    expect(honest.nextOperational.advisorAlignment.cyrus).toBe(1);
    expect(hasNarrativeFlag(honest.nextOperational, 'CORRUPT_VIZIER')).toBe(false);
    expect(applySaadiCorruptionImmunityShield(100, honest.nextSave, honest.nextOperational)).toBe(40);
    expect(applySaadiCityUnityTaxModifier(100, honest.nextSave, honest.nextOperational)).toBeCloseTo(90, 4);

    // Option B: appoint_corrupt_vizier -> plants CORRUPT_VIZIER -> harvested in white_demon_cave (IR-15)
    const corrupt = resolveLiteraryChoice(
      save,
      baseOp,
      HONEST_MINISTER_PIECE_ID,
      'appoint_corrupt_vizier',
      1700000023000,
    );
    expect(corrupt.ok).toBe(true);
    expect(corrupt.reason).toBe('resolved');
    expect(corrupt.nextSave.gatheredPlunder.gold).toBe(Math.round(save.gatheredPlunder.gold * 1.35));
    expect(corrupt.nextOperational.narrativeFlags.CORRUPT_VIZIER).toBe(true);
    expect(corrupt.triggeredFlags).toContain('CORRUPT_VIZIER');
    expect(corrupt.nextOperational.advisorAlignment.cyrus).toBe(-1);

    // Harvest CORRUPT_VIZIER directly in white_demon_cave (direct assault: -25 gold/-35 energy -> *1.25 = -31/-44 + Hafez irony)
    const caveBattle = resolveLiteraryChoice(
      corrupt.nextSave,
      corrupt.nextOperational,
      WHITE_DEMON_CAVE_PIECE_ID,
      'direct_cave_assault',
      1700000024000,
    );
    expect(caveBattle.ok).toBe(true);
    expect(caveBattle.reason).toBe('resolved');
    expect(caveBattle.messageFa).toContain('کنایه حافظ');
    expect(caveBattle.messageFa).toContain('۲۵٪');
    expect(caveBattle.nextSave.gatheredPlunder.gold).toBe(corrupt.nextSave.gatheredPlunder.gold - 31);
    expect(caveBattle.nextSave.gatheredPlunder.energy).toBe(corrupt.nextSave.gatheredPlunder.energy - 44);
  });

  it('Phase 36 (famine_wisdom IR-02): resolves open_royal_granaries (full famine relief + floor) vs tax_grain_hoarders (+20% gold, guild tension)', () => {
    const meta = getLiteraryEncounterById(FAMINE_WISDOM_PIECE_ID);
    expect(meta).toBeDefined();
    expect(meta?.narrativeCode).toBe('IR-02');
    expect(meta?.book).toBe('saadi');
    expect(meta?.act).toBe(1);
    expect(meta?.triggerMonumentId).toBe('shushtar_watermills');
    expect(meta?.portraitId).toBe('saadi');
    expect(meta?.secondaryPortraitId).toBe('master_architect');
    expect(meta?.isActivePlayable).toBe(true);
    expect(meta?.choices).toHaveLength(2);

    const save = getInitialIranShahrSaveData();
    const baseOp = getDefaultLiteraryOperationalState();

    // Option A: open_royal_granaries
    const granary = resolveLiteraryChoice(
      save,
      baseOp,
      FAMINE_WISDOM_PIECE_ID,
      'open_royal_granaries',
      1700000025000,
    );
    expect(granary.ok).toBe(true);
    expect(granary.reason).toBe('resolved');
    expect(granary.nextSave.gatheredPlunder.gold).toBe(Math.round(save.gatheredPlunder.gold * 0.7));
    expect(granary.nextOperational.famineReliefActive).toBe(true);
    expect(granary.nextOperational.famineProtectionRatio).toBe(1);
    expect(granary.nextOperational.spiritMoraleBonusPoints).toBe(10);
    expect(granary.nextOperational.advisorAlignment.cyrus).toBe(1);
    expect(applySaadiFamineReliefProtection(25, granary.nextSave, granary.nextOperational)).toBe(0);

    // Anti-soft-lock gold floor when treasury is low
    const poorSave = {
      ...save,
      gatheredPlunder: { gold: 18, energy: 100, stone: 100, rareRelics: [] },
    };
    const poorGranary = resolveLiteraryChoice(
      poorSave,
      baseOp,
      FAMINE_WISDOM_PIECE_ID,
      'open_royal_granaries',
    );
    expect(poorGranary.nextSave.gatheredPlunder.gold).toBeGreaterThanOrEqual(
      Math.min(18, LITERARY_MIN_GOLD_FLOOR),
    );

    // Option B: tax_grain_hoarders
    const taxHoarders = resolveLiteraryChoice(
      save,
      baseOp,
      FAMINE_WISDOM_PIECE_ID,
      'tax_grain_hoarders',
      1700000026000,
    );
    expect(taxHoarders.ok).toBe(true);
    expect(taxHoarders.reason).toBe('resolved');
    expect(taxHoarders.nextSave.gatheredPlunder.gold).toBe(Math.round(save.gatheredPlunder.gold * 1.2));
    expect(taxHoarders.nextOperational.marketTradeBonusRatio).toBeCloseTo(-0.15, 4);
    expect(taxHoarders.nextOperational.socialUnrestRatio).toBeCloseTo(0.15, 4);
    expect(taxHoarders.nextOperational.advisorAlignment.cyrus).toBe(-1);
    expect(applySaadiMarketTradeBonus(100, taxHoarders.nextSave, taxHoarders.nextOperational)).toBeCloseTo(85, 4);
    expect(applySaadiFamineReliefProtection(25, taxHoarders.nextSave, taxHoarders.nextOperational)).toBe(25);
  });

  it('completes full Saadi book (5/5) with Zero-Allocation snapshot, NaN/bounds sanitization, and saveId isolation', () => {
    let curSave = getInitialIranShahrSaveData();
    let curOp = getDefaultLiteraryOperationalState();

    const step1 = resolveLiteraryChoice(curSave, curOp, MERCHANT_PLEA_PIECE_ID, 'condemn_commander_justice');
    const step2 = resolveLiteraryChoice(step1.nextSave, step1.nextOperational, WINTER_REFUGE_PIECE_ID, 'shelter_winter_caravan');
    const step3 = resolveLiteraryChoice(step2.nextSave, step2.nextOperational, BANI_ADAM_PIECE_ID, 'decree_mandatory_solidarity');
    const step4 = resolveLiteraryChoice(step3.nextSave, step3.nextOperational, HONEST_MINISTER_PIECE_ID, 'appoint_honest_minister');
    const step5 = resolveLiteraryChoice(step4.nextSave, step4.nextOperational, FAMINE_WISDOM_PIECE_ID, 'open_royal_granaries');

    curSave = step5.nextSave;
    curOp = step5.nextOperational;

    const out = createEmptyLiterarySnapshot();
    const ref = computeLiterarySnapshotInto(out, curSave, curOp);
    expect(ref).toBe(out);
    expect(out.saadiTotalCount).toBe(5);
    expect(out.saadiSolvedCount).toBe(5);
    expect(out.saadiCompleted).toBe(true);
    expect(out.saadiBookCompleted).toBe(true);
    expect(out.solvedCount).toBe(5);
    expect(out.corruptionImmunityActive).toBe(true);
    expect(out.corruptionShieldPercent).toBe(60);
    expect(out.famineReliefActive).toBe(true);
    expect(out.famineProtectionPercent).toBe(100);
    expect(out.cityUnityBonusPercent).toBe(35);
    expect(out.taxRevenueBonusPercent).toBe(-25);
    expect(applySaadiCityUnityTaxModifier(100, curSave, curOp)).toBeCloseTo(75, 4);
    expect(out.advisorCyrus).toBe(3);

    // SaveId isolation & bundle hydration
    saveLiteraryOperationalState(curOp, 'saadi_full_a');
    expect(loadLiteraryOperationalState('saadi_full_a').corruptionImmunityActive).toBe(true);
    expect(loadLiteraryOperationalState('saadi_full_a').famineReliefActive).toBe(true);
    expect(loadLiteraryOperationalState('saadi_full_b').corruptionImmunityActive).toBe(false);
    expect(loadLiteraryOperationalState('saadi_full_b').famineReliefActive).toBe(false);

    const bundle = collectIranShahrGameSaveBundle('saadi_full_a');
    hydrateIranShahrStorageFromGameSave('saadi_full_c', bundle, { overwrite: true });
    expect(loadLiteraryOperationalState('saadi_full_c').famineProtectionRatio).toBe(1);
    expect(loadLiteraryOperationalState('saadi_full_c').taxRevenueBonusRatio).toBeCloseTo(-0.25, 4);

    // NaN / Infinity / bounds safety on all new fields & helpers
    const bad = sanitizeLiteraryOperationalState({
      taxRevenueBonusRatio: -99,
      socialUnrestRatio: 99,
      corruptionShieldRatio: Number.POSITIVE_INFINITY,
      famineProtectionRatio: 50,
      records: {
        [BANI_ADAM_PIECE_ID]: {
          solved: true,
          taxRevenueBonusRatio: 99,
          socialUnrestRatio: Number.NaN,
          corruptionShieldRatio: -5,
          famineProtectionRatio: Number.NaN,
        },
      },
    });
    expect(bad.taxRevenueBonusRatio).toBe(MIN_TAX_REVENUE_BONUS_RATIO);
    expect(bad.socialUnrestRatio).toBe(MAX_SOCIAL_UNREST_RATIO);
    expect(bad.corruptionShieldRatio).toBe(0);
    expect(bad.famineProtectionRatio).toBe(MAX_FAMINE_PROTECTION_RATIO);
    expect(bad.records[BANI_ADAM_PIECE_ID]?.taxRevenueBonusRatio).toBe(MAX_TAX_REVENUE_BONUS_RATIO);
    expect(bad.records[BANI_ADAM_PIECE_ID]?.socialUnrestRatio).toBe(0);
    expect(bad.records[BANI_ADAM_PIECE_ID]?.corruptionShieldRatio).toBe(0);
    expect(bad.records[BANI_ADAM_PIECE_ID]?.famineProtectionRatio).toBe(0);

    expect(applySaadiCityUnityTaxModifier(Number.NaN, curSave, curOp)).toBe(0);
    expect(applySaadiSocialUnrestStabilityPenalty(Number.NaN, curSave, curOp)).toBe(0);
    expect(applySaadiCorruptionImmunityShield(Number.NaN, curSave, curOp)).toBe(0);
    expect(applySaadiFamineReliefProtection(Number.NaN, curSave, curOp)).toBe(0);
    expect(MAX_CORRUPTION_SHIELD_RATIO).toBe(0.6);
  });

  it('Phase 37 (elephant_in_dark IR-16): resolves unify_schools_in_hall vs favor_single_school with safe floors and Khajeh Nasir alignment', () => {
    const meta = getLiteraryEncounterById(ELEPHANT_IN_DARK_PIECE_ID);
    expect(meta).toBeDefined();
    expect(meta?.narrativeCode).toBe('IR-16');
    expect(meta?.book).toBe('rumi');
    expect(meta?.act).toBe(3);
    expect(meta?.triggerMonumentId).toBe('gundishapur_academy');
    expect(meta?.portraitId).toBe('rumi');
    expect(meta?.secondaryPortraitId).toBe('khajeh_nasir');
    expect(meta?.isActivePlayable).toBe(true);
    expect(meta?.choices).toHaveLength(2);

    const save = getInitialIranShahrSaveData();
    const baseOp = getDefaultLiteraryOperationalState();

    // Option A: unify_schools_in_hall
    const unify = resolveLiteraryChoice(
      save,
      baseOp,
      ELEPHANT_IN_DARK_PIECE_ID,
      'unify_schools_in_hall',
      1700000030000,
    );
    expect(unify.ok).toBe(true);
    expect(unify.reason).toBe('resolved');
    expect(unify.nextSave.schemaVersion).toBe(2);
    expect(unify.nextSave.solvedLiteraryPieces[ELEPHANT_IN_DARK_PIECE_ID]).toBe(true);
    expect(unify.nextOperational.researchSpeedBonusRatio).toBeCloseTo(0.2, 4);
    expect(unify.nextOperational.productionSpeedBonusRatio).toBeCloseTo(-0.1, 4);
    expect(unify.nextOperational.advisorAlignment.khajeh_nasir).toBe(1);
    expect(applyShahnamehResearchSpeedBonus(100, unify.nextSave, unify.nextOperational)).toBeCloseTo(120, 4);
    expect(applyRumiDaoResearchBonus(100, unify.nextSave, unify.nextOperational)).toBeCloseTo(120, 4);
    expect(applyRumiProductionModifier(100, unify.nextSave, unify.nextOperational)).toBeCloseTo(90, 4);

    // Duplicate prevention
    expect(
      resolveLiteraryChoice(
        unify.nextSave,
        unify.nextOperational,
        ELEPHANT_IN_DARK_PIECE_ID,
        'favor_single_school',
      ).reason,
    ).toBe('already_solved');

    // Option B: favor_single_school
    const favor = resolveLiteraryChoice(
      save,
      baseOp,
      ELEPHANT_IN_DARK_PIECE_ID,
      'favor_single_school',
      1700000031000,
    );
    expect(favor.ok).toBe(true);
    expect(favor.reason).toBe('resolved');
    expect(favor.nextOperational.specializedPowerBonusRatio).toBeCloseTo(0.25, 4);
    expect(favor.nextOperational.defenseVulnerabilityRatio).toBeCloseTo(0.1, 4);
    expect(favor.nextOperational.advisorAlignment.khajeh_nasir).toBe(-1);
    expect(applyRumiSpecializedPowerBonus(100, favor.nextSave, favor.nextOperational)).toBeCloseTo(125, 4);
    expect(applyRumiDaoResearchBonus(100, favor.nextSave, favor.nextOperational)).toBeCloseTo(125, 4);
    expect(applyRumiDefenseVulnerabilityPenalty(100, favor.nextSave, favor.nextOperational)).toBeCloseTo(90, 4);
  });

  it('Phase 38 (luminous_reedbed IR-07): resolves hold_reincarnation_rite (anti-soft-lock floors) vs focus_on_living_labor', () => {
    const meta = getLiteraryEncounterById(LUMINOUS_REEDBED_PIECE_ID);
    expect(meta).toBeDefined();
    expect(meta?.narrativeCode).toBe('IR-07');
    expect(meta?.book).toBe('rumi');
    expect(meta?.act).toBe(1);
    expect(meta?.triggerMonumentId).toBe('ancestral_mausoleum');
    expect(meta?.portraitId).toBe('rumi');
    expect(meta?.isActivePlayable).toBe(true);
    expect(meta?.choices).toHaveLength(2);

    const save = getInitialIranShahrSaveData();
    const baseOp = getDefaultLiteraryOperationalState();

    // Option A: hold_reincarnation_rite
    const rite = resolveLiteraryChoice(
      save,
      baseOp,
      LUMINOUS_REEDBED_PIECE_ID,
      'hold_reincarnation_rite',
      1700000032000,
    );
    expect(rite.ok).toBe(true);
    expect(rite.reason).toBe('resolved');
    expect(rite.nextSave.schemaVersion).toBe(2);
    expect(rite.nextSave.solvedLiteraryPieces[LUMINOUS_REEDBED_PIECE_ID]).toBe(true);
    expect(rite.nextSave.gatheredPlunder.energy).toBe(Math.round(save.gatheredPlunder.energy * 0.92));
    expect(rite.nextSave.gatheredPlunder.gold).toBe(Math.round(save.gatheredPlunder.gold * 0.95));
    expect(rite.nextOperational.reincarnationSpeedBonusRatio).toBeCloseTo(0.2, 4);
    expect(rite.nextOperational.soulEssenceBonusRatio).toBeCloseTo(0.1, 4);
    expect(rite.nextOperational.daoHallGrowthBonusRatio).toBeCloseTo(0.1, 4);
    expect(rite.nextOperational.spiritMoraleBonusPoints).toBe(6);
    expect(applyRumiReincarnationSpeedBonus(100, rite.nextSave, rite.nextOperational)).toBeCloseTo(120, 4);
    expect(applyRumiSoulEssenceBonus(100, rite.nextSave, rite.nextOperational)).toBeCloseTo(110, 4);
    expect(applyRumiDaoHallGrowthModifier(100, rite.nextSave, rite.nextOperational)).toBeCloseTo(110, 4);

    // Anti-soft-lock floors on low treasury/energy
    const lowSave = {
      ...save,
      gatheredPlunder: { gold: 16, energy: 21, stone: 100, rareRelics: [] },
    };
    const lowRite = resolveLiteraryChoice(
      lowSave,
      baseOp,
      LUMINOUS_REEDBED_PIECE_ID,
      'hold_reincarnation_rite',
    );
    expect(lowRite.nextSave.gatheredPlunder.gold).toBeGreaterThanOrEqual(
      Math.min(16, LITERARY_MIN_GOLD_FLOOR),
    );
    expect(lowRite.nextSave.gatheredPlunder.energy).toBeGreaterThanOrEqual(
      Math.min(21, SIMORGH_MIN_ENERGY_FLOOR),
    );

    // Option B: focus_on_living_labor
    const labor = resolveLiteraryChoice(
      save,
      baseOp,
      LUMINOUS_REEDBED_PIECE_ID,
      'focus_on_living_labor',
      1700000033000,
    );
    expect(labor.ok).toBe(true);
    expect(labor.reason).toBe('resolved');
    expect(labor.nextSave.gatheredPlunder.gold).toBe(save.gatheredPlunder.gold);
    expect(labor.nextSave.gatheredPlunder.energy).toBe(save.gatheredPlunder.energy);
    expect(labor.nextOperational.productionSpeedBonusRatio).toBeCloseTo(0.15, 4);
    expect(labor.nextOperational.daoHallGrowthBonusRatio).toBeCloseTo(-0.1, 4);
    expect(labor.nextOperational.spiritMoraleBonusPoints).toBe(-2);
    expect(applyRumiProductionModifier(100, labor.nextSave, labor.nextOperational)).toBeCloseTo(115, 4);
    expect(applyRumiDaoHallGrowthModifier(100, labor.nextSave, labor.nextOperational)).toBeCloseTo(90, 4);
  });

  it('tracks Rumi 2/4 progress with Zero-Allocation, saveId isolation, NaN guards, and anti-soft-lock floors', () => {
    const step1 = resolveLiteraryChoice(
      getInitialIranShahrSaveData(),
      getDefaultLiteraryOperationalState(),
      ELEPHANT_IN_DARK_PIECE_ID,
      'unify_schools_in_hall',
    );
    const step2 = resolveLiteraryChoice(
      step1.nextSave,
      step1.nextOperational,
      LUMINOUS_REEDBED_PIECE_ID,
      'hold_reincarnation_rite',
    );

    const out = createEmptyLiterarySnapshot();
    const ref = computeLiterarySnapshotInto(out, step2.nextSave, step2.nextOperational);
    expect(ref).toBe(out);
    expect(out.rumiTotalCount).toBe(4);
    expect(out.rumiSolvedCount).toBe(2);
    expect(out.rumiCompleted).toBe(false);
    expect(out.solvedCount).toBe(2);
    expect(out.researchSpeedBonusPercent).toBe(20);
    expect(out.productionSpeedBonusPercent).toBe(-10);
    expect(out.reincarnationSpeedBonusPercent).toBe(20);
    expect(out.soulEssenceBonusPercent).toBe(10);
    expect(out.daoHallGrowthBonusPercent).toBe(10);
    expect(out.advisorKhajehNasir).toBe(1);

    // SaveId isolation & bundle hydration
    saveLiteraryOperationalState(step2.nextOperational, 'rumi_slot_a');
    expect(loadLiteraryOperationalState('rumi_slot_a').reincarnationSpeedBonusRatio).toBeCloseTo(0.2, 4);
    expect(loadLiteraryOperationalState('rumi_slot_b').reincarnationSpeedBonusRatio).toBe(0);

    const bundle = collectIranShahrGameSaveBundle('rumi_slot_a');
    hydrateIranShahrStorageFromGameSave('rumi_slot_c', bundle, { overwrite: true });
    expect(loadLiteraryOperationalState('rumi_slot_c').soulEssenceBonusRatio).toBeCloseTo(0.1, 4);
    expect(loadLiteraryOperationalState('rumi_slot_c').researchSpeedBonusRatio).toBeCloseTo(0.2, 4);

    // NaN / Infinity / bounds safety
    const bad = sanitizeLiteraryOperationalState({
      productionSpeedBonusRatio: -99,
      specializedPowerBonusRatio: 99,
      defenseVulnerabilityRatio: Number.POSITIVE_INFINITY,
      reincarnationSpeedBonusRatio: 50,
      soulEssenceBonusRatio: Number.NaN,
      daoHallGrowthBonusRatio: -99,
      records: {
        [ELEPHANT_IN_DARK_PIECE_ID]: {
          solved: true,
          productionSpeedBonusRatio: 99,
          specializedPowerBonusRatio: -5,
          defenseVulnerabilityRatio: 99,
          reincarnationSpeedBonusRatio: Number.NaN,
          soulEssenceBonusRatio: 99,
          daoHallGrowthBonusRatio: 99,
        },
      },
    });
    expect(bad.productionSpeedBonusRatio).toBe(MIN_PRODUCTION_SPEED_BONUS_RATIO);
    expect(bad.specializedPowerBonusRatio).toBe(MAX_SPECIALIZED_POWER_BONUS_RATIO);
    expect(bad.defenseVulnerabilityRatio).toBe(0);
    expect(bad.reincarnationSpeedBonusRatio).toBe(MAX_REINCARNATION_SPEED_BONUS_RATIO);
    expect(bad.soulEssenceBonusRatio).toBe(0);
    expect(bad.daoHallGrowthBonusRatio).toBe(MIN_DAO_HALL_GROWTH_BONUS_RATIO);
    expect(bad.records[ELEPHANT_IN_DARK_PIECE_ID]?.productionSpeedBonusRatio).toBe(
      MAX_PRODUCTION_SPEED_BONUS_RATIO,
    );
    expect(bad.records[ELEPHANT_IN_DARK_PIECE_ID]?.specializedPowerBonusRatio).toBe(0);
    expect(bad.records[ELEPHANT_IN_DARK_PIECE_ID]?.defenseVulnerabilityRatio).toBe(
      MAX_DEFENSE_VULNERABILITY_RATIO,
    );
    expect(bad.records[ELEPHANT_IN_DARK_PIECE_ID]?.reincarnationSpeedBonusRatio).toBe(0);
    expect(bad.records[ELEPHANT_IN_DARK_PIECE_ID]?.soulEssenceBonusRatio).toBe(
      MAX_SOUL_ESSENCE_BONUS_RATIO,
    );
    expect(bad.records[ELEPHANT_IN_DARK_PIECE_ID]?.daoHallGrowthBonusRatio).toBe(
      MAX_DAO_HALL_GROWTH_BONUS_RATIO,
    );

    // Minimum floor protection on extreme negative modifiers & NaN inputs
    expect(
      applyRumiProductionModifier(100, step2.nextSave, {
        ...step2.nextOperational,
        productionSpeedBonusRatio: MIN_PRODUCTION_SPEED_BONUS_RATIO,
      }),
    ).toBeCloseTo(80, 4);
    expect(
      applyRumiDefenseVulnerabilityPenalty(100, step2.nextSave, {
        ...step2.nextOperational,
        defenseVulnerabilityRatio: MAX_DEFENSE_VULNERABILITY_RATIO,
      }),
    ).toBeCloseTo(75, 4);
    expect(
      applyRumiDaoHallGrowthModifier(100, step2.nextSave, {
        ...step2.nextOperational,
        daoHallGrowthBonusRatio: MIN_DAO_HALL_GROWTH_BONUS_RATIO,
      }),
    ).toBeCloseTo(80, 4);

    expect(applyRumiProductionModifier(Number.NaN, step2.nextSave, step2.nextOperational)).toBe(0);
    expect(applyRumiSpecializedPowerBonus(Number.NaN, step2.nextSave, step2.nextOperational)).toBe(0);
    expect(applyRumiDefenseVulnerabilityPenalty(Number.NaN, step2.nextSave, step2.nextOperational)).toBe(0);
    expect(applyRumiReincarnationSpeedBonus(Number.NaN, step2.nextSave, step2.nextOperational)).toBe(0);
    expect(applyRumiSoulEssenceBonus(Number.NaN, step2.nextSave, step2.nextOperational)).toBe(0);
    expect(applyRumiDaoHallGrowthModifier(Number.NaN, step2.nextSave, step2.nextOperational)).toBe(0);
    expect(applyRumiDaoResearchBonus(Number.NaN, step2.nextSave, step2.nextOperational)).toBe(0);
  });

  it('Phase 39 (parrot_and_merchant IR-17): resolves feign_silence_ploy vs display_full_splendor with safe floors and advisor alignment', () => {
    const meta = getLiteraryEncounterById(PARROT_AND_MERCHANT_PIECE_ID);
    expect(meta).toBeDefined();
    expect(meta?.narrativeCode).toBe('IR-17');
    expect(meta?.book).toBe('rumi');
    expect(meta?.act).toBe(3);
    expect(meta?.triggerMonumentId).toBe('historic_watchtowers');
    expect(meta?.portraitId).toBe('rumi');
    expect(meta?.secondaryPortraitId).toBe('khajeh_nasir');
    expect(meta?.isActivePlayable).toBe(true);
    expect(meta?.choices).toHaveLength(2);

    const save = getInitialIranShahrSaveData();
    const baseOp = getDefaultLiteraryOperationalState();

    // Option A: feign_silence_ploy
    const ploy = resolveLiteraryChoice(
      save,
      baseOp,
      PARROT_AND_MERCHANT_PIECE_ID,
      'feign_silence_ploy',
      1700000034000,
    );
    expect(ploy.ok).toBe(true);
    expect(ploy.reason).toBe('resolved');
    expect(ploy.nextSave.schemaVersion).toBe(2);
    expect(ploy.nextSave.solvedLiteraryPieces[PARROT_AND_MERCHANT_PIECE_ID]).toBe(true);
    expect(ploy.nextSave.gatheredPlunder.gold).toBe(Math.round(save.gatheredPlunder.gold * 0.95));
    expect(ploy.nextSave.gatheredPlunder.energy).toBe(Math.round(save.gatheredPlunder.energy * 0.94));
    expect(ploy.nextOperational.researchSpeedBonusRatio).toBeCloseTo(0.2, 4);
    expect(ploy.nextOperational.tacticalAdvantageBonusRatio).toBeCloseTo(0.12, 4);
    expect(ploy.nextOperational.advisorAlignment.khajeh_nasir).toBe(1);
    expect(applyRumiTacticalAdvantageBonus(100, ploy.nextSave, ploy.nextOperational)).toBeCloseTo(112, 4);
    expect(applyShahnamehResearchSpeedBonus(100, ploy.nextSave, ploy.nextOperational)).toBeCloseTo(120, 4);

    // Anti-soft-lock floor check on low treasury/energy
    const lowSave = {
      ...save,
      gatheredPlunder: { gold: 15, energy: 20, stone: 100, rareRelics: [] },
    };
    const lowPloy = resolveLiteraryChoice(
      lowSave,
      baseOp,
      PARROT_AND_MERCHANT_PIECE_ID,
      'feign_silence_ploy',
    );
    expect(lowPloy.nextSave.gatheredPlunder.gold).toBeGreaterThanOrEqual(LITERARY_MIN_GOLD_FLOOR);
    expect(lowPloy.nextSave.gatheredPlunder.energy).toBeGreaterThanOrEqual(SIMORGH_MIN_ENERGY_FLOOR);

    // Duplicate prevention
    expect(
      resolveLiteraryChoice(
        ploy.nextSave,
        ploy.nextOperational,
        PARROT_AND_MERCHANT_PIECE_ID,
        'display_full_splendor',
      ).reason,
    ).toBe('already_solved');

    // Option B: display_full_splendor
    const splendor = resolveLiteraryChoice(
      save,
      baseOp,
      PARROT_AND_MERCHANT_PIECE_ID,
      'display_full_splendor',
      1700000035000,
    );
    expect(splendor.ok).toBe(true);
    expect(splendor.reason).toBe('resolved');
    expect(splendor.nextOperational.diplomacyReputationBonusRatio).toBeCloseTo(0.2, 4);
    expect(splendor.nextOperational.defenseVulnerabilityRatio).toBeCloseTo(0.15, 4);
    expect(splendor.nextOperational.advisorAlignment.cyrus).toBe(1);
    expect(splendor.nextOperational.advisorAlignment.rostam).toBe(-1);
    expect(
      applySaadiDiplomacyReputationBonus(100, splendor.nextSave, splendor.nextOperational),
    ).toBeCloseTo(120, 4);
    expect(
      applyRumiDefenseVulnerabilityPenalty(100, splendor.nextSave, splendor.nextOperational),
    ).toBeCloseTo(85, 4);
  });

  it('Phase 40 (ladder_of_heaven IR-19): fixes registry couplet and resolves gradual_balanced_ascent vs immediate_fleet_launch', () => {
    const registryEntry = getIranShahrLiteraryPieceById(LADDER_OF_HEAVEN_PIECE_ID);
    expect(registryEntry?.snippet).toBe('نردبان این جهان ما و منی است / عاقبت این نردبان افتادنی است');
    expect(registryEntry?.snippet).not.toContain('این تن ادرک شد به نور آسمان');

    const meta = getLiteraryEncounterById(LADDER_OF_HEAVEN_PIECE_ID);
    expect(meta).toBeDefined();
    expect(meta?.narrativeCode).toBe('IR-19');
    expect(meta?.book).toBe('rumi');
    expect(meta?.act).toBe(3);
    expect(meta?.triggerMonumentId).toBe('maragheh_observatory');
    expect(meta?.portraitId).toBe('rumi');
    expect(meta?.secondaryPortraitId).toBe('khajeh_nasir');
    expect(meta?.isActivePlayable).toBe(true);
    expect(meta?.choices).toHaveLength(2);

    const save = getInitialIranShahrSaveData();
    const baseOp = getDefaultLiteraryOperationalState();

    // Option A: gradual_balanced_ascent
    const gradual = resolveLiteraryChoice(
      save,
      baseOp,
      LADDER_OF_HEAVEN_PIECE_ID,
      'gradual_balanced_ascent',
      1700000036000,
    );
    expect(gradual.ok).toBe(true);
    expect(gradual.reason).toBe('resolved');
    expect(gradual.nextSave.schemaVersion).toBe(2);
    expect(gradual.nextSave.solvedLiteraryPieces[LADDER_OF_HEAVEN_PIECE_ID]).toBe(true);
    expect(gradual.nextSave.gatheredPlunder.energy).toBe(Math.round(save.gatheredPlunder.energy * 0.92));
    expect(gradual.nextSave.gatheredPlunder.gold).toBe(Math.round(save.gatheredPlunder.gold * 0.94));
    expect(gradual.nextOperational.spaceAscensionBonusRatio).toBeCloseTo(0.18, 4);
    expect(gradual.nextOperational.earthquakeShockRatio).toBe(0);
    expect(gradual.nextOperational.spiritMoraleBonusPoints).toBe(4);
    expect(gradual.nextOperational.advisorAlignment.khajeh_nasir).toBe(1);
    expect(applyRumiSpaceAscensionBonus(100, gradual.nextSave, gradual.nextOperational)).toBeCloseTo(118, 4);
    expect(applyRumiStage6AscensionThreshold(1000, gradual.nextSave, gradual.nextOperational)).toBe(910);

    // Option B: immediate_fleet_launch
    const launch = resolveLiteraryChoice(
      save,
      baseOp,
      LADDER_OF_HEAVEN_PIECE_ID,
      'immediate_fleet_launch',
      1700000037000,
    );
    expect(launch.ok).toBe(true);
    expect(launch.reason).toBe('resolved');
    expect(launch.nextOperational.spaceAscensionBonusRatio).toBeCloseTo(0.3, 4);
    expect(launch.nextOperational.earthquakeShockRatio).toBeCloseTo(0.15, 4);
    expect(launch.nextOperational.spiritMoraleBonusPoints).toBe(-6);
    expect(launch.nextOperational.advisorAlignment.khajeh_nasir).toBe(-1);
    expect(applyRumiSpaceAscensionBonus(100, launch.nextSave, launch.nextOperational)).toBeCloseTo(130, 4);
    expect(applyRumiStage6AscensionThreshold(1000, launch.nextSave, launch.nextOperational)).toBe(850);
    expect(applyRumiEarthquakeShockPenalty(80, launch.nextSave, launch.nextOperational)).toBe(74);
    // Anti-soft-lock stability floor on low morale
    expect(applyRumiEarthquakeShockPenalty(21, launch.nextSave, launch.nextOperational)).toBe(
      LITERARY_MIN_STABILITY_FLOOR,
    );
  });

  it('completes the full Rumi 4/4 book with Zero-Allocation, saveId isolation, NaN safety, and anti-soft-lock floors', () => {
    const s1 = resolveLiteraryChoice(
      getInitialIranShahrSaveData(),
      getDefaultLiteraryOperationalState(),
      ELEPHANT_IN_DARK_PIECE_ID,
      'unify_schools_in_hall',
    );
    const s2 = resolveLiteraryChoice(
      s1.nextSave,
      s1.nextOperational,
      LUMINOUS_REEDBED_PIECE_ID,
      'hold_reincarnation_rite',
    );
    const s3 = resolveLiteraryChoice(
      s2.nextSave,
      s2.nextOperational,
      PARROT_AND_MERCHANT_PIECE_ID,
      'feign_silence_ploy',
    );
    const s4 = resolveLiteraryChoice(
      s3.nextSave,
      s3.nextOperational,
      LADDER_OF_HEAVEN_PIECE_ID,
      'gradual_balanced_ascent',
    );

    const out = createEmptyLiterarySnapshot();
    const ref = computeLiterarySnapshotInto(out, s4.nextSave, s4.nextOperational);
    expect(ref).toBe(out);
    expect(out.rumiTotalCount).toBe(4);
    expect(out.rumiSolvedCount).toBe(4);
    expect(out.rumiCompleted).toBe(true);
    expect(out.rumiBookCompleted).toBe(true);
    expect(out.solvedCount).toBe(4);
    expect(out.activePlayableCount).toBe(20);
    expect(out.researchSpeedBonusPercent).toBe(40);
    expect(out.tacticalAdvantageBonusPercent).toBe(12);
    expect(out.spaceAscensionBonusPercent).toBe(18);
    expect(out.advisorKhajehNasir).toBe(3);

    // SaveId isolation & bundle hydration
    saveLiteraryOperationalState(s4.nextOperational, 'rumi_full_slot_a');
    expect(loadLiteraryOperationalState('rumi_full_slot_a').spaceAscensionBonusRatio).toBeCloseTo(0.18, 4);
    expect(loadLiteraryOperationalState('rumi_full_slot_b').spaceAscensionBonusRatio).toBe(0);

    const bundle = collectIranShahrGameSaveBundle('rumi_full_slot_a');
    hydrateIranShahrStorageFromGameSave('rumi_full_slot_c', bundle, { overwrite: true });
    expect(loadLiteraryOperationalState('rumi_full_slot_c').tacticalAdvantageBonusRatio).toBeCloseTo(0.12, 4);
    expect(loadLiteraryOperationalState('rumi_full_slot_c').spaceAscensionBonusRatio).toBeCloseTo(0.18, 4);

    // NaN / Infinity / upper bound sanitization
    const bad = sanitizeLiteraryOperationalState({
      tacticalAdvantageBonusRatio: 99,
      spaceAscensionBonusRatio: Number.POSITIVE_INFINITY,
      earthquakeShockRatio: 99,
      records: {
        [LADDER_OF_HEAVEN_PIECE_ID]: {
          solved: true,
          tacticalAdvantageBonusRatio: -1,
          spaceAscensionBonusRatio: 99,
          earthquakeShockRatio: Number.NaN,
        },
      },
    });
    expect(bad.tacticalAdvantageBonusRatio).toBe(MAX_TACTICAL_ADVANTAGE_BONUS_RATIO);
    expect(bad.spaceAscensionBonusRatio).toBe(0);
    expect(bad.earthquakeShockRatio).toBe(MAX_EARTHQUAKE_SHOCK_RATIO);
    expect(bad.records[LADDER_OF_HEAVEN_PIECE_ID]?.tacticalAdvantageBonusRatio).toBe(0);
    expect(bad.records[LADDER_OF_HEAVEN_PIECE_ID]?.spaceAscensionBonusRatio).toBe(
      MAX_SPACE_ASCENSION_BONUS_RATIO,
    );
    expect(bad.records[LADDER_OF_HEAVEN_PIECE_ID]?.earthquakeShockRatio).toBe(0);

    expect(applyRumiTacticalAdvantageBonus(Number.NaN, s4.nextSave, s4.nextOperational)).toBe(0);
    expect(applyRumiSpaceAscensionBonus(Number.NaN, s4.nextSave, s4.nextOperational)).toBe(0);
    expect(applyRumiStage6AscensionThreshold(Number.NaN, s4.nextSave, s4.nextOperational)).toBe(0);
    expect(applyRumiEarthquakeShockPenalty(Number.NaN, s4.nextSave, s4.nextOperational)).toBe(0);
    // Floor protection on extreme stage-6 threshold reduction
    expect(
      applyRumiStage6AscensionThreshold(1000, s4.nextSave, {
        ...s4.nextOperational,
        spaceAscensionBonusRatio: MAX_SPACE_ASCENSION_BONUS_RATIO,
      }),
    ).toBeGreaterThanOrEqual(650);
  });

  it('Phase 41 (tamed_pigeons IR-05): registers Kalila book opener with both choices, anti-soft-lock floors, and alignments', () => {
    const encounter = getLiteraryEncounterById(TAMED_PIGEONS_PIECE_ID);
    expect(encounter).toBeDefined();
    expect(encounter?.narrativeCode).toBe('IR-05');
    expect(encounter?.book).toBe('kalila');
    expect(encounter?.act).toBe(1);
    expect(encounter?.triggerMonumentId).toBe('pasargadae_garden');
    expect(encounter?.portraitId).toBe('rostam');
    expect(encounter?.secondaryPortraitId).toBe('cyrus');
    expect(encounter?.isActivePlayable).toBe(true);
    expect(encounter?.choices).toHaveLength(2);
    expect(KALILA_BOOK_PIECE_IDS).toHaveLength(5);

    // Choice A: united_flight_pact (+22% group defense, +15% city unity, +1 Cyrus & Rostam)
    const saveA = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 200, energy: 100, stone: 100, rareRelics: [] },
    };
    const pact = resolveLiteraryChoice(
      saveA,
      getDefaultLiteraryOperationalState(),
      TAMED_PIGEONS_PIECE_ID,
      'united_flight_pact',
    );
    expect(pact.ok).toBe(true);
    expect(pact.reason).toBe('resolved');
    expect(pact.nextSave.schemaVersion).toBe(2);
    expect(pact.nextSave.solvedLiteraryPieces[TAMED_PIGEONS_PIECE_ID]).toBe(true);
    expect(pact.nextSave.gatheredPlunder.gold).toBe(176); // 200 - 12%
    expect(pact.nextOperational.groupDefenseBonusRatio).toBeCloseTo(0.22, 4);
    expect(pact.nextOperational.cityUnityBonusRatio).toBeCloseTo(0.15, 4);
    expect(pact.nextOperational.internalDiscordRatio).toBe(0);
    expect(pact.nextOperational.advisorAlignment.cyrus).toBe(1);
    expect(pact.nextOperational.advisorAlignment.rostam).toBe(1);
    expect(applyKalilaGroupDefenseBonus(100, pact.nextSave, pact.nextOperational)).toBeCloseTo(122, 4);
    expect(applyAdvisorDiplomacyModifier(100, pact.nextSave, pact.nextOperational)).toBeCloseTo(115, 4);

    // Duplicate prevention
    expect(
      resolveLiteraryChoice(
        pact.nextSave,
        pact.nextOperational,
        TAMED_PIGEONS_PIECE_ID,
        'ransom_single_village',
      ).reason,
    ).toBe('already_solved');

    // Choice B: ransom_single_village (cheaper cost, -12% unity & discord morale penalty, -1 Cyrus)
    const ransom = resolveLiteraryChoice(
      saveA,
      getDefaultLiteraryOperationalState(),
      TAMED_PIGEONS_PIECE_ID,
      'ransom_single_village',
    );
    expect(ransom.ok).toBe(true);
    expect(ransom.nextSave.gatheredPlunder.gold).toBe(190); // 200 - 5%
    expect(ransom.nextOperational.cityUnityBonusRatio).toBeCloseTo(-0.12, 4);
    expect(ransom.nextOperational.internalDiscordRatio).toBeCloseTo(0.12, 4);
    expect(ransom.nextOperational.groupDefenseBonusRatio).toBe(0);
    expect(ransom.nextOperational.advisorAlignment.cyrus).toBe(-1);
    expect(applyKalilaInternalDiscordPenalty(100, ransom.nextSave, ransom.nextOperational)).toBe(88);
    expect(applyKalilaInternalDiscordPenalty(22, ransom.nextSave, ransom.nextOperational)).toBe(
      LITERARY_MIN_STABILITY_FLOOR,
    );
    expect(applyKalilaInternalDiscordPenalty(14, ransom.nextSave, ransom.nextOperational)).toBe(14);

    // Gold anti-soft-lock floor when treasury is low
    const poorSave = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 16, energy: 40, stone: 20, rareRelics: [] },
    };
    const poorPact = resolveLiteraryChoice(
      poorSave,
      getDefaultLiteraryOperationalState(),
      TAMED_PIGEONS_PIECE_ID,
      'united_flight_pact',
    );
    expect(poorPact.ok).toBe(true);
    expect(poorPact.nextSave.gatheredPlunder.gold).toBeGreaterThanOrEqual(LITERARY_MIN_GOLD_FLOOR);
  });

  it('Phase 42 (lion_and_ox IR-11): plants SARDAR_TRUSTED / SARDAR_PURGED and harvests them in seven_labors (IR-13)', () => {
    const encounter = getLiteraryEncounterById(LION_AND_OX_PIECE_ID);
    expect(encounter).toBeDefined();
    expect(encounter?.narrativeCode).toBe('IR-11');
    expect(encounter?.book).toBe('kalila');
    expect(encounter?.act).toBe(2);
    expect(encounter?.triggerMonumentId).toBe('bistoon_inscription');
    expect(encounter?.portraitId).toBe('cyrus');
    expect(encounter?.secondaryPortraitId).toBe('rostam');
    expect(encounter?.isActivePlayable).toBe(true);
    expect(encounter?.choices).toHaveLength(2);

    const baseSave = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 200, energy: 100, stone: 100, rareRelics: [] },
    };

    // Branch A: public_inquiry_patience -> plants SARDAR_TRUSTED (-5% security, +1 Cyrus)
    // Then harvest in seven_labors (IR-13): -50% first-labor damage (28 -> 14 energy loss)
    const trusted = resolveLiteraryChoice(
      baseSave,
      getDefaultLiteraryOperationalState(),
      LION_AND_OX_PIECE_ID,
      'public_inquiry_patience',
    );
    expect(trusted.ok).toBe(true);
    expect(trusted.nextOperational.narrativeFlags.SARDAR_TRUSTED).toBe(true);
    expect(trusted.nextOperational.narrativeFlags.SARDAR_PURGED).toBe(false);
    expect(trusted.triggeredFlags).toContain('SARDAR_TRUSTED');
    expect(trusted.nextOperational.internalSecurityBonusRatio).toBeCloseTo(-0.05, 4);
    expect(trusted.nextOperational.advisorAlignment.cyrus).toBe(1);
    expect(applyKalilaSecurityDefenseModifier(100, trusted.nextSave, trusted.nextOperational)).toBeCloseTo(
      95,
      4,
    );

    const laborAfterTrust = resolveLiteraryChoice(
      trusted.nextSave,
      trusted.nextOperational,
      SEVEN_LABORS_PIECE_ID,
      'heroic_swift_march',
    );
    expect(laborAfterTrust.ok).toBe(true);
    expect(laborAfterTrust.nextSave.gatheredPlunder.energy).toBe(86); // 100 - 14 (50% of 28)
    expect(laborAfterTrust.nextSave.gatheredPlunder.gold).toBe(192); // 200 - 8 (round(15 * 0.5))

    // Branch B: preemptive_sardar_purge -> plants SARDAR_PURGED (+10% conspiracy cleared, -20% army morale, -1 Rostam)
    // Then harvest in seven_labors (IR-13): +15% casualties (28 -> 32 energy loss)
    const purged = resolveLiteraryChoice(
      baseSave,
      getDefaultLiteraryOperationalState(),
      LION_AND_OX_PIECE_ID,
      'preemptive_sardar_purge',
    );
    expect(purged.ok).toBe(true);
    expect(purged.nextOperational.narrativeFlags.SARDAR_PURGED).toBe(true);
    expect(purged.nextOperational.narrativeFlags.SARDAR_TRUSTED).toBe(false);
    expect(purged.triggeredFlags).toContain('SARDAR_PURGED');
    expect(purged.nextOperational.internalSecurityBonusRatio).toBeCloseTo(0.1, 4);
    expect(purged.nextOperational.armyMoraleModifierRatio).toBeCloseTo(-0.2, 4);
    expect(purged.nextOperational.advisorAlignment.rostam).toBe(-1);
    expect(applyKalilaArmyMoraleModifier(100, purged.nextSave, purged.nextOperational)).toBeCloseTo(80, 4);
    expect(applyKalilaConspiracyMoraleShield(20, purged.nextSave, purged.nextOperational)).toBeCloseTo(18, 4);

    const laborAfterPurge = resolveLiteraryChoice(
      purged.nextSave,
      purged.nextOperational,
      SEVEN_LABORS_PIECE_ID,
      'heroic_swift_march',
    );
    expect(laborAfterPurge.ok).toBe(true);
    expect(laborAfterPurge.nextSave.gatheredPlunder.energy).toBe(68); // 100 - round(28 * 1.15) = 68
    expect(laborAfterPurge.nextSave.gatheredPlunder.gold).toBe(183); // 200 - round(15 * 1.15) = 183
  });

  it('Phases 41–42 Kalila wa Dimna (2/5): Zero-Allocation snapshot, saveId isolation, bundle hydration, and NaN guards', () => {
    const baseSave = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 300, energy: 150, stone: 100, rareRelics: [] },
    };
    const k1 = resolveLiteraryChoice(
      baseSave,
      getDefaultLiteraryOperationalState(),
      TAMED_PIGEONS_PIECE_ID,
      'united_flight_pact',
    );
    const k2 = resolveLiteraryChoice(
      k1.nextSave,
      k1.nextOperational,
      LION_AND_OX_PIECE_ID,
      'public_inquiry_patience',
    );

    const out = createEmptyLiterarySnapshot();
    const ref = computeLiterarySnapshotInto(out, k2.nextSave, k2.nextOperational);
    expect(ref).toBe(out);
    expect(out.kalilaTotalCount).toBe(5);
    expect(out.kalilaSolvedCount).toBe(2);
    expect(out.kalilaCompleted).toBe(false);
    expect(out.kalilaBookCompleted).toBe(false);
    expect(out.activePlayableCount).toBe(20);
    expect(out.groupDefenseBonusPercent).toBe(22);
    expect(out.internalSecurityBonusPercent).toBe(-5);
    expect(out.flagSardarTrusted).toBe(true);
    expect(out.flagSardarPurged).toBe(false);
    expect(out.advisorCyrus).toBe(2);
    expect(out.advisorRostam).toBe(1);

    // SaveId isolation & bundle hydration
    saveLiteraryOperationalState(k2.nextOperational, 'kalila_slot_a');
    expect(loadLiteraryOperationalState('kalila_slot_a').groupDefenseBonusRatio).toBeCloseTo(0.22, 4);
    expect(loadLiteraryOperationalState('kalila_slot_a').narrativeFlags.SARDAR_TRUSTED).toBe(true);
    expect(loadLiteraryOperationalState('kalila_slot_b').groupDefenseBonusRatio).toBe(0);
    expect(loadLiteraryOperationalState('kalila_slot_b').narrativeFlags.SARDAR_TRUSTED).toBe(false);

    const bundle = collectIranShahrGameSaveBundle('kalila_slot_a');
    hydrateIranShahrStorageFromGameSave('kalila_slot_c', bundle, { overwrite: true });
    expect(loadLiteraryOperationalState('kalila_slot_c').groupDefenseBonusRatio).toBeCloseTo(0.22, 4);
    expect(loadLiteraryOperationalState('kalila_slot_c').internalSecurityBonusRatio).toBeCloseTo(-0.05, 4);
    expect(loadLiteraryOperationalState('kalila_slot_c').narrativeFlags.SARDAR_TRUSTED).toBe(true);

    // NaN / Infinity / bounds sanitization
    const bad = sanitizeLiteraryOperationalState({
      groupDefenseBonusRatio: 99,
      internalDiscordRatio: Number.POSITIVE_INFINITY,
      internalSecurityBonusRatio: -99,
      armyMoraleModifierRatio: -99,
      records: {
        [TAMED_PIGEONS_PIECE_ID]: {
          solved: true,
          groupDefenseBonusRatio: -5,
          internalDiscordRatio: 99,
          internalSecurityBonusRatio: Number.NaN,
          armyMoraleModifierRatio: 99,
        },
      },
    });
    expect(bad.groupDefenseBonusRatio).toBe(MAX_GROUP_DEFENSE_BONUS_RATIO);
    expect(bad.internalDiscordRatio).toBe(0);
    expect(bad.internalSecurityBonusRatio).toBe(MIN_INTERNAL_SECURITY_BONUS_RATIO);
    expect(bad.armyMoraleModifierRatio).toBe(MIN_ARMY_MORALE_MODIFIER_RATIO);
    expect(bad.records[TAMED_PIGEONS_PIECE_ID]?.groupDefenseBonusRatio).toBe(0);
    expect(bad.records[TAMED_PIGEONS_PIECE_ID]?.internalDiscordRatio).toBe(MAX_INTERNAL_DISCORD_RATIO);
    expect(bad.records[TAMED_PIGEONS_PIECE_ID]?.internalSecurityBonusRatio).toBe(0);
    expect(bad.records[TAMED_PIGEONS_PIECE_ID]?.armyMoraleModifierRatio).toBe(MAX_ARMY_MORALE_MODIFIER_RATIO);

    expect(applyKalilaGroupDefenseBonus(Number.NaN, k2.nextSave, k2.nextOperational)).toBe(0);
    expect(applyKalilaInternalDiscordPenalty(Number.NaN, k2.nextSave, k2.nextOperational)).toBe(0);
    expect(applyKalilaSecurityDefenseModifier(Number.NaN, k2.nextSave, k2.nextOperational)).toBe(0);
    expect(applyKalilaArmyMoraleModifier(Number.NaN, k2.nextSave, k2.nextOperational)).toBe(0);
    expect(applyKalilaConspiracyMoraleShield(Number.NaN, k2.nextSave, k2.nextOperational)).toBe(0);
    expect(applyKalilaSecurityDefenseModifier(100, k2.nextSave, { ...k2.nextOperational, internalSecurityBonusRatio: -1 })).toBeGreaterThanOrEqual(75);
    expect(applyKalilaArmyMoraleModifier(100, k2.nextSave, { ...k2.nextOperational, armyMoraleModifierRatio: -1 })).toBeGreaterThanOrEqual(75);
    expect(applyKalilaConspiracyMoraleShield(100, k2.nextSave, { ...k2.nextOperational, internalSecurityBonusRatio: 99 })).toBeGreaterThanOrEqual(
      100 * (1 - MAX_INTERNAL_SECURITY_BONUS_RATIO),
    );
    expect(applyKalilaSecurityDefenseModifier(100, k2.nextSave, { ...k2.nextOperational, internalSecurityBonusRatio: 99 })).toBeLessThanOrEqual(
      100 * (1 + MAX_INTERNAL_SECURITY_BONUS_RATIO),
    );
  });

  it('Phase 43 (crow_and_partridge IR-04): resolves native windcatchers vs foreign imitation with floors and Khajeh Nasir alignment', () => {
    const meta = getLiteraryEncounterById(CROW_AND_PARTRIDGE_PIECE_ID);
    expect(meta).toBeDefined();
    expect(meta?.narrativeCode).toBe('IR-04');
    expect(meta?.book).toBe('kalila');
    expect(meta?.act).toBe(1);
    expect(meta?.triggerMonumentId).toBe('yazd_windcatchers');
    expect(meta?.portraitId).toBe('master_architect');
    expect(meta?.isActivePlayable).toBe(true);
    expect(meta?.choices).toHaveLength(2);

    const baseSave = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 200, energy: 100, stone: 100, rareRelics: [] },
    };

    // Option A: return_to_native_windcatchers (+15% climate & mining, -10% gold floor, +1 Khajeh Nasir)
    const nativeRes = resolveLiteraryChoice(
      baseSave,
      getDefaultLiteraryOperationalState(),
      CROW_AND_PARTRIDGE_PIECE_ID,
      'return_to_native_windcatchers',
      1700000043000,
    );
    expect(nativeRes.ok).toBe(true);
    expect(nativeRes.reason).toBe('resolved');
    expect(nativeRes.nextSave.schemaVersion).toBe(2);
    expect(nativeRes.nextSave.solvedLiteraryPieces[CROW_AND_PARTRIDGE_PIECE_ID]).toBe(true);
    expect(nativeRes.nextSave.gatheredPlunder.gold).toBe(180); // 200 - 10%
    expect(nativeRes.nextOperational.climateStabilityBonusRatio).toBeCloseTo(0.15, 4);
    expect(nativeRes.nextOperational.miningEfficiencyBonusRatio).toBeCloseTo(0.15, 4);
    expect(nativeRes.nextOperational.advisorAlignment.khajeh_nasir).toBe(1);
    expect(
      applyKalilaMiningEfficiencyModifier(100, nativeRes.nextSave, nativeRes.nextOperational),
    ).toBeCloseTo(115, 4);
    expect(
      applyKalilaClimateStabilityBonus(80, nativeRes.nextSave, nativeRes.nextOperational),
    ).toBe(83);

    // Duplicate prevention
    expect(
      resolveLiteraryChoice(
        nativeRes.nextSave,
        nativeRes.nextOperational,
        CROW_AND_PARTRIDGE_PIECE_ID,
        'continue_foreign_imitation',
      ).reason,
    ).toBe('already_solved');

    // Anti-soft-lock gold floor when treasury is low
    const poorSave = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 16, energy: 50, stone: 50, rareRelics: [] },
    };
    const poorNative = resolveLiteraryChoice(
      poorSave,
      getDefaultLiteraryOperationalState(),
      CROW_AND_PARTRIDGE_PIECE_ID,
      'return_to_native_windcatchers',
    );
    expect(poorNative.nextSave.gatheredPlunder.gold).toBeGreaterThanOrEqual(
      LITERARY_MIN_GOLD_FLOOR,
    );

    // Option B: continue_foreign_imitation (+10% prestige, -20% mining/heat efficiency, -1 Khajeh Nasir)
    const imitateRes = resolveLiteraryChoice(
      baseSave,
      getDefaultLiteraryOperationalState(),
      CROW_AND_PARTRIDGE_PIECE_ID,
      'continue_foreign_imitation',
      1700000043100,
    );
    expect(imitateRes.ok).toBe(true);
    expect(imitateRes.nextOperational.shortTermPrestigeBonusRatio).toBeCloseTo(0.1, 4);
    expect(imitateRes.nextOperational.miningEfficiencyBonusRatio).toBeCloseTo(-0.2, 4);
    expect(imitateRes.nextOperational.advisorAlignment.khajeh_nasir).toBe(-1);
    expect(
      applyKalilaMiningEfficiencyModifier(100, imitateRes.nextSave, imitateRes.nextOperational),
    ).toBeCloseTo(80, 4);
    expect(
      applyKalilaPrestigeDiplomacyBonus(100, imitateRes.nextSave, imitateRes.nextOperational),
    ).toBeCloseTo(110, 4);
    expect(
      applyKalilaPrestigeDiplomacyBonus(-20, imitateRes.nextSave, imitateRes.nextOperational),
    ).toBe(-20);
  });

  it('Phase 44 (fox_and_rooster IR-06): resolves counter ambush vs polite fortify with safe floors and Rostam/Cyrus alignment', () => {
    const meta = getLiteraryEncounterById(FOX_AND_ROOSTER_PIECE_ID);
    expect(meta).toBeDefined();
    expect(meta?.narrativeCode).toBe('IR-06');
    expect(meta?.book).toBe('kalila');
    expect(meta?.act).toBe(1);
    expect(meta?.triggerMonumentId).toBe('shah_abbasi_caravanserai');
    expect(meta?.portraitId).toBe('rostam');
    expect(meta?.secondaryPortraitId).toBe('cyrus');
    expect(meta?.isActivePlayable).toBe(true);
    expect(meta?.choices).toHaveLength(2);

    const baseSave = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 200, energy: 100, stone: 100, rareRelics: [] },
    };

    // Option A: spring_counter_ambush (+20% defense/counter-espionage, -10% diplomacy, +1 Rostam)
    const ambush = resolveLiteraryChoice(
      baseSave,
      getDefaultLiteraryOperationalState(),
      FOX_AND_ROOSTER_PIECE_ID,
      'spring_counter_ambush',
      1700000044000,
    );
    expect(ambush.ok).toBe(true);
    expect(ambush.reason).toBe('resolved');
    expect(ambush.nextSave.solvedLiteraryPieces[FOX_AND_ROOSTER_PIECE_ID]).toBe(true);
    expect(ambush.nextOperational.counterEspionageDefenseBonusRatio).toBeCloseTo(0.2, 4);
    expect(ambush.nextOperational.diplomacyReputationBonusRatio).toBeCloseTo(-0.1, 4);
    expect(ambush.nextOperational.advisorAlignment.rostam).toBe(1);
    expect(
      applyKalilaCounterEspionageDefenseBonus(100, ambush.nextSave, ambush.nextOperational),
    ).toBeCloseTo(120, 4);
    expect(
      applySaadiDiplomacyReputationBonus(100, ambush.nextSave, ambush.nextOperational),
    ).toBeCloseTo(90, 4);

    // Option B: polite_refusal_fortify (-12% gold floor, preserves diplomacy, +12% border defense, +1 Cyrus)
    const fortify = resolveLiteraryChoice(
      baseSave,
      getDefaultLiteraryOperationalState(),
      FOX_AND_ROOSTER_PIECE_ID,
      'polite_refusal_fortify',
      1700000044100,
    );
    expect(fortify.ok).toBe(true);
    expect(fortify.nextSave.gatheredPlunder.gold).toBe(176); // 200 - 12%
    expect(fortify.nextOperational.counterEspionageDefenseBonusRatio).toBeCloseTo(0.12, 4);
    expect(fortify.nextOperational.diplomacyReputationBonusRatio).toBe(0);
    expect(fortify.nextOperational.advisorAlignment.cyrus).toBe(1);
    expect(
      applyKalilaCounterEspionageDefenseBonus(100, fortify.nextSave, fortify.nextOperational),
    ).toBeCloseTo(112, 4);

    // Anti-soft-lock gold floor when treasury is low
    const poorSave = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 16, energy: 50, stone: 50, rareRelics: [] },
    };
    const poorFortify = resolveLiteraryChoice(
      poorSave,
      getDefaultLiteraryOperationalState(),
      FOX_AND_ROOSTER_PIECE_ID,
      'polite_refusal_fortify',
    );
    expect(poorFortify.nextSave.gatheredPlunder.gold).toBeGreaterThanOrEqual(
      LITERARY_MIN_GOLD_FLOOR,
    );
  });

  it('Phase 45 (secret_caskets IR-14): resolves Dao tablet casket vs oblivion gold casket (+500 gold, corruption floor) with Hafez portrait', () => {
    const meta = getLiteraryEncounterById(SECRET_CASKETS_PIECE_ID);
    expect(meta).toBeDefined();
    expect(meta?.narrativeCode).toBe('IR-14');
    expect(meta?.book).toBe('kalila');
    expect(meta?.act).toBe(2);
    expect(meta?.triggerMonumentId).toBe('bam_citadel');
    expect(meta?.portraitId).toBe('hafez');
    expect(meta?.secondaryPortraitId).toBe('khajeh_nasir');
    expect(meta?.isActivePlayable).toBe(true);
    expect(meta?.choices).toHaveLength(2);

    const baseSave = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 200, energy: 100, stone: 100, rareRelics: [] },
    };

    // Option A: open_dao_tablet_casket (+20% Dao research, +8% temporary defense vulnerability, +1 Khajeh Nasir)
    const tablet = resolveLiteraryChoice(
      baseSave,
      getDefaultLiteraryOperationalState(),
      SECRET_CASKETS_PIECE_ID,
      'open_dao_tablet_casket',
      1700000045000,
    );
    expect(tablet.ok).toBe(true);
    expect(tablet.reason).toBe('resolved');
    expect(tablet.nextSave.solvedLiteraryPieces[SECRET_CASKETS_PIECE_ID]).toBe(true);
    expect(tablet.nextOperational.daoTabletResearchBonusRatio).toBeCloseTo(0.2, 4);
    expect(tablet.nextOperational.defenseVulnerabilityRatio).toBeCloseTo(0.08, 4);
    expect(tablet.soulEssenceDelta).toBe(20);
    expect(tablet.nextOperational.advisorAlignment.khajeh_nasir).toBe(1);
    expect(
      applyKalilaDaoResearchAndCorruptionModifier(100, tablet.nextSave, tablet.nextOperational),
    ).toBeCloseTo(120, 4);
    expect(
      applyRumiDefenseVulnerabilityPenalty(100, tablet.nextSave, tablet.nextOperational),
    ).toBeCloseTo(92, 4);

    // Option B: claim_oblivion_gold_casket (+500 instant gold, +10% environmental corruption, -1 Cyrus)
    const goldCasket = resolveLiteraryChoice(
      baseSave,
      getDefaultLiteraryOperationalState(),
      SECRET_CASKETS_PIECE_ID,
      'claim_oblivion_gold_casket',
      1700000045100,
    );
    expect(goldCasket.ok).toBe(true);
    expect(goldCasket.nextSave.gatheredPlunder.gold).toBe(700); // 200 + 500
    expect(goldCasket.nextOperational.environmentalCorruptionRatio).toBeCloseTo(0.1, 4);
    expect(goldCasket.nextOperational.advisorAlignment.cyrus).toBe(-1);
    expect(
      applyKalilaDaoResearchAndCorruptionModifier(
        100,
        goldCasket.nextSave,
        goldCasket.nextOperational,
      ),
    ).toBeCloseTo(95, 4);
    expect(
      applyKalilaEnvironmentalCorruptionMoralePenalty(
        80,
        goldCasket.nextSave,
        goldCasket.nextOperational,
      ),
    ).toBe(76);
    // Anti-soft-lock stability floor at 20
    expect(
      applyKalilaEnvironmentalCorruptionMoralePenalty(
        21,
        goldCasket.nextSave,
        goldCasket.nextOperational,
      ),
    ).toBe(LITERARY_MIN_STABILITY_FLOOR);
  });

  it('completes the full Kalila wa Dimna 5/5 book with Zero-Allocation snapshot, saveId isolation, bundle hydration, and NaN safety', () => {
    const baseSave = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 400, energy: 200, stone: 100, rareRelics: [] },
    };
    const k1 = resolveLiteraryChoice(
      baseSave,
      getDefaultLiteraryOperationalState(),
      TAMED_PIGEONS_PIECE_ID,
      'united_flight_pact',
    );
    const k2 = resolveLiteraryChoice(
      k1.nextSave,
      k1.nextOperational,
      LION_AND_OX_PIECE_ID,
      'public_inquiry_patience',
    );
    const k3 = resolveLiteraryChoice(
      k2.nextSave,
      k2.nextOperational,
      CROW_AND_PARTRIDGE_PIECE_ID,
      'return_to_native_windcatchers',
    );
    const k4 = resolveLiteraryChoice(
      k3.nextSave,
      k3.nextOperational,
      FOX_AND_ROOSTER_PIECE_ID,
      'spring_counter_ambush',
    );
    const k5 = resolveLiteraryChoice(
      k4.nextSave,
      k4.nextOperational,
      SECRET_CASKETS_PIECE_ID,
      'open_dao_tablet_casket',
    );

    const out = createEmptyLiterarySnapshot();
    const ref = computeLiterarySnapshotInto(out, k5.nextSave, k5.nextOperational);
    expect(ref).toBe(out);
    expect(out.kalilaTotalCount).toBe(5);
    expect(out.kalilaSolvedCount).toBe(5);
    expect(out.kalilaCompleted).toBe(true);
    expect(out.kalilaBookCompleted).toBe(true);
    expect(out.solvedCount).toBe(5);
    expect(out.activePlayableCount).toBe(20);
    expect(out.climateStabilityBonusPercent).toBe(15);
    expect(out.miningEfficiencyBonusPercent).toBe(15);
    expect(out.counterEspionageDefenseBonusPercent).toBe(20);
    expect(out.daoTabletResearchBonusPercent).toBe(20);
    expect(out.advisorCyrus).toBe(2);
    expect(out.advisorRostam).toBe(2);
    expect(out.advisorKhajehNasir).toBe(2);

    // SaveId isolation & bundle hydration
    saveLiteraryOperationalState(k5.nextOperational, 'kalila_full_slot_a');
    expect(loadLiteraryOperationalState('kalila_full_slot_a').miningEfficiencyBonusRatio).toBeCloseTo(
      0.15,
      4,
    );
    expect(
      loadLiteraryOperationalState('kalila_full_slot_a').counterEspionageDefenseBonusRatio,
    ).toBeCloseTo(0.2, 4);
    expect(loadLiteraryOperationalState('kalila_full_slot_a').daoTabletResearchBonusRatio).toBeCloseTo(
      0.2,
      4,
    );
    expect(loadLiteraryOperationalState('kalila_full_slot_b').miningEfficiencyBonusRatio).toBe(0);
    expect(loadLiteraryOperationalState('kalila_full_slot_b').daoTabletResearchBonusRatio).toBe(0);

    const bundle = collectIranShahrGameSaveBundle('kalila_full_slot_a');
    hydrateIranShahrStorageFromGameSave('kalila_full_slot_c', bundle, { overwrite: true });
    expect(loadLiteraryOperationalState('kalila_full_slot_c').climateStabilityBonusRatio).toBeCloseTo(
      0.15,
      4,
    );
    expect(
      loadLiteraryOperationalState('kalila_full_slot_c').counterEspionageDefenseBonusRatio,
    ).toBeCloseTo(0.2, 4);
    expect(loadLiteraryOperationalState('kalila_full_slot_c').daoTabletResearchBonusRatio).toBeCloseTo(
      0.2,
      4,
    );

    // NaN / Infinity / bounds sanitization
    const bad = sanitizeLiteraryOperationalState({
      miningEfficiencyBonusRatio: -99,
      climateStabilityBonusRatio: 99,
      shortTermPrestigeBonusRatio: Number.POSITIVE_INFINITY,
      counterEspionageDefenseBonusRatio: 99,
      daoTabletResearchBonusRatio: Number.NaN,
      environmentalCorruptionRatio: 99,
      records: {
        [CROW_AND_PARTRIDGE_PIECE_ID]: {
          solved: true,
          miningEfficiencyBonusRatio: 99,
          climateStabilityBonusRatio: -5,
          shortTermPrestigeBonusRatio: 99,
          counterEspionageDefenseBonusRatio: Number.NaN,
          daoTabletResearchBonusRatio: 99,
          environmentalCorruptionRatio: -1,
        },
      },
    });
    expect(bad.miningEfficiencyBonusRatio).toBe(MIN_MINING_EFFICIENCY_BONUS_RATIO);
    expect(bad.climateStabilityBonusRatio).toBe(MAX_CLIMATE_STABILITY_BONUS_RATIO);
    expect(bad.shortTermPrestigeBonusRatio).toBe(0);
    expect(bad.counterEspionageDefenseBonusRatio).toBe(MAX_COUNTER_ESPIONAGE_DEFENSE_BONUS_RATIO);
    expect(bad.daoTabletResearchBonusRatio).toBe(0);
    expect(bad.environmentalCorruptionRatio).toBe(MAX_ENVIRONMENTAL_CORRUPTION_RATIO);
    expect(bad.records[CROW_AND_PARTRIDGE_PIECE_ID]?.miningEfficiencyBonusRatio).toBe(
      MAX_MINING_EFFICIENCY_BONUS_RATIO,
    );
    expect(bad.records[CROW_AND_PARTRIDGE_PIECE_ID]?.climateStabilityBonusRatio).toBe(0);
    expect(bad.records[CROW_AND_PARTRIDGE_PIECE_ID]?.shortTermPrestigeBonusRatio).toBe(
      MAX_SHORT_TERM_PRESTIGE_BONUS_RATIO,
    );
    expect(bad.records[CROW_AND_PARTRIDGE_PIECE_ID]?.counterEspionageDefenseBonusRatio).toBe(0);
    expect(bad.records[CROW_AND_PARTRIDGE_PIECE_ID]?.daoTabletResearchBonusRatio).toBe(
      MAX_DAO_TABLET_RESEARCH_BONUS_RATIO,
    );
    expect(bad.records[CROW_AND_PARTRIDGE_PIECE_ID]?.environmentalCorruptionRatio).toBe(0);

    // NaN helper safety
    expect(applyKalilaMiningEfficiencyModifier(Number.NaN, k5.nextSave, k5.nextOperational)).toBe(0);
    expect(applyKalilaClimateStabilityBonus(Number.NaN, k5.nextSave, k5.nextOperational)).toBe(0);
    expect(applyKalilaPrestigeDiplomacyBonus(Number.NaN, k5.nextSave, k5.nextOperational)).toBe(0);
    expect(
      applyKalilaCounterEspionageDefenseBonus(Number.NaN, k5.nextSave, k5.nextOperational),
    ).toBe(0);
    expect(
      applyKalilaDaoResearchAndCorruptionModifier(Number.NaN, k5.nextSave, k5.nextOperational),
    ).toBe(0);
    expect(
      applyKalilaEnvironmentalCorruptionMoralePenalty(Number.NaN, k5.nextSave, k5.nextOperational),
    ).toBe(0);
  });

  it('Phase 46 (nowruz_spring_festival IR-20): resolves grand Nowruz & equinox rite, resets darkness/unrest, unlocks multiverse gate, and aligns advisors', () => {
    const meta = getLiteraryEncounterById(NOWRUZ_SPRING_FESTIVAL_PIECE_ID);
    expect(meta).toBeDefined();
    expect(meta?.narrativeCode).toBe('IR-20');
    expect(meta?.book).toBe('nowruz');
    expect(meta?.act).toBe(3);
    expect(meta?.triggerMonumentId).toBe('soltaniyeh_dome');
    expect(meta?.portraitId).toBe('simurgh');
    expect(meta?.secondaryPortraitId).toBe('cyrus');
    expect(meta?.isActivePlayable).toBe(true);
    expect(meta?.choices).toHaveLength(2);
    expect(NOWRUZ_BOOK_PIECE_IDS).toEqual([NOWRUZ_SPRING_FESTIVAL_PIECE_ID]);

    const registryPiece = getIranShahrLiteraryPieceById(NOWRUZ_SPRING_FESTIVAL_PIECE_ID);
    expect(registryPiece).toBeDefined();
    expect(meta?.titleFa).toBe(registryPiece?.title);
    expect(meta?.coupletLines[0]).toBe('نو شد گیتی و بردمید گیاه');

    const baseSave = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 400, energy: 250, stone: 100, rareRelics: [] },
    };

    // Seed active darkness, unrest, corruption, discord, shock, vulnerability & negative morale
    const taintedOp = {
      ...getDefaultLiteraryOperationalState(),
      socialUnrestRatio: 0.25,
      environmentalCorruptionRatio: 0.1,
      internalDiscordRatio: 0.12,
      earthquakeShockRatio: 0.15,
      defenseVulnerabilityRatio: 0.1,
      spiritMoraleBonusPoints: -6,
    };

    // Option A: celebrate_grand_nowruz
    const grandRes = resolveLiteraryChoice(
      baseSave,
      taintedOp,
      NOWRUZ_SPRING_FESTIVAL_PIECE_ID,
      'celebrate_grand_nowruz',
      1700000046000,
    );
    expect(grandRes.ok).toBe(true);
    expect(grandRes.reason).toBe('resolved');
    expect(grandRes.nextSave.schemaVersion).toBe(2);
    expect(grandRes.nextSave.solvedLiteraryPieces[NOWRUZ_SPRING_FESTIVAL_PIECE_ID]).toBe(true);
    expect(grandRes.moraleDelta).toBe(NOWRUZ_GRAND_MORALE_JUMP_POINTS);
    expect(grandRes.darknessAndUnrestReset).toBe(true);
    expect(grandRes.multiverseGateUnlocked).toBe(true);
    expect(grandRes.nextOperational.socialUnrestRatio).toBe(0);
    expect(grandRes.nextOperational.environmentalCorruptionRatio).toBe(0);
    expect(grandRes.nextOperational.internalDiscordRatio).toBe(0);
    expect(grandRes.nextOperational.earthquakeShockRatio).toBe(0);
    expect(grandRes.nextOperational.defenseVulnerabilityRatio).toBe(0);
    expect(grandRes.nextOperational.spiritMoraleBonusPoints).toBeGreaterThan(0);
    expect(grandRes.nextOperational.nowruzFoodGrowthBonusRatio).toBeCloseTo(0.25, 4);
    expect(grandRes.nextOperational.nowruzOriginEnergyBonusRatio).toBe(0);
    expect(grandRes.nextOperational.multiverseGateUnlocked).toBe(true);
    expect(grandRes.nextOperational.advisorAlignment.cyrus).toBe(1);
    expect(grandRes.nextOperational.advisorAlignment.rostam).toBe(1);
    expect(grandRes.nextOperational.advisorAlignment.khajeh_nasir).toBe(1);
    expect(
      grandRes.nextOperational.records[NOWRUZ_SPRING_FESTIVAL_PIECE_ID]?.moraleDeltaApplied,
    ).toBe(100);
    expect(
      applyNowruzFoodGrowthBonus(100, grandRes.nextSave, grandRes.nextOperational),
    ).toBeCloseTo(125, 4);
    expect(
      applyNowruzMoraleRestoration(32, grandRes.nextSave, grandRes.nextOperational),
    ).toBe(100);

    // Duplicate prevention
    expect(
      resolveLiteraryChoice(
        grandRes.nextSave,
        grandRes.nextOperational,
        NOWRUZ_SPRING_FESTIVAL_PIECE_ID,
        'cosmic_vernal_equinox_rite',
      ).reason,
    ).toBe('already_solved');

    // Option B: cosmic_vernal_equinox_rite
    const equinoxRes = resolveLiteraryChoice(
      baseSave,
      taintedOp,
      NOWRUZ_SPRING_FESTIVAL_PIECE_ID,
      'cosmic_vernal_equinox_rite',
      1700000046100,
    );
    expect(equinoxRes.ok).toBe(true);
    expect(equinoxRes.darknessAndUnrestReset).toBe(true);
    expect(equinoxRes.multiverseGateUnlocked).toBe(true);
    expect(equinoxRes.nextOperational.socialUnrestRatio).toBe(0);
    expect(equinoxRes.nextOperational.environmentalCorruptionRatio).toBe(0);
    expect(equinoxRes.nextOperational.nowruzOriginEnergyBonusRatio).toBeCloseTo(0.25, 4);
    expect(equinoxRes.nextOperational.nowruzFoodGrowthBonusRatio).toBeCloseTo(0.15, 4);
    expect(equinoxRes.nextOperational.researchSpeedBonusRatio).toBeCloseTo(0.25, 4);
    expect(equinoxRes.nextOperational.spaceAscensionBonusRatio).toBeCloseTo(0.15, 4);
    expect(equinoxRes.nextOperational.advisorAlignment.khajeh_nasir).toBe(1);
    expect(equinoxRes.nextOperational.advisorAlignment.cyrus).toBe(1);
    expect(equinoxRes.nextOperational.advisorAlignment.rostam).toBe(0);
    expect(
      applyNowruzOriginEnergyBonus(200, equinoxRes.nextSave, equinoxRes.nextOperational),
    ).toBeCloseTo(250, 4);
    expect(
      applyNowruzFoodGrowthBonus(100, equinoxRes.nextSave, equinoxRes.nextOperational),
    ).toBeCloseTo(115, 4);
    expect(
      applyNowruzMoraleRestoration(50, equinoxRes.nextSave, equinoxRes.nextOperational),
    ).toBe(68);
  });

  it('completes all 20/20 literary pieces with Zero-Allocation snapshot, grand 20/20 blessing, saveId isolation, and NaN guards', () => {
    const baseSave = {
      ...getInitialIranShahrSaveData(),
      gatheredPlunder: { gold: 1500, energy: 1000, stone: 500, rareRelics: [] },
    };

    const solvedSave = {
      ...baseSave,
      schemaVersion: 2 as const,
      solvedLiteraryPieces: Object.fromEntries(
        IRANSHAHR_LITERARY_PIECES.filter((p) => p.id !== NOWRUZ_SPRING_FESTIVAL_PIECE_ID).map(
          (p) => [p.id, true],
        ),
      ),
    };

    // 19/20 must NOT trigger the 20/20 blessing yet
    const preSnap = computeLiterarySnapshot(solvedSave, getDefaultLiteraryOperationalState());
    expect(preSnap.totalSolvedCount).toBe(19);
    expect(preSnap.allLiteraryPiecesCompleted).toBe(false);
    expect(preSnap.allLiteraryBlessingRatio).toBe(0);
    expect(preSnap.nowruzCompleted).toBe(false);
    expect(preSnap.multiverseGateUnlocked).toBe(false);
    expect(
      applyAllLiteraryCompletionBlessing(100, solvedSave, getDefaultLiteraryOperationalState()),
    ).toBe(100);

    // Solve the 20th and final piece: Nowruz Spring Festival
    const finalRes = resolveLiteraryChoice(
      solvedSave,
      {
        ...getDefaultLiteraryOperationalState(),
        environmentalCorruptionRatio: 0.1,
        socialUnrestRatio: 0.2,
      },
      NOWRUZ_SPRING_FESTIVAL_PIECE_ID,
      'celebrate_grand_nowruz',
      1700000046200,
    );
    expect(finalRes.ok).toBe(true);
    expect(finalRes.allLiteraryPiecesCompleted).toBe(true);
    expect(finalRes.multiverseGateUnlocked).toBe(true);
    expect(finalRes.nextSave.schemaVersion).toBe(2);

    // Zero-Allocation snapshot verification
    const out = createEmptyLiterarySnapshot();
    const ref = computeLiterarySnapshotInto(out, finalRes.nextSave, finalRes.nextOperational);
    expect(ref).toBe(out);
    expect(out.totalRegistryPieces).toBe(20);
    expect(out.activePlayableCount).toBe(20);
    expect(out.totalSolvedCount).toBe(20);
    expect(out.solvedCount).toBe(20);
    expect(out.nowruzTotalCount).toBe(1);
    expect(out.nowruzSolvedCount).toBe(1);
    expect(out.nowruzCompleted).toBe(true);
    expect(out.nowruzBookCompleted).toBe(true);
    expect(out.allLiteraryPiecesCompleted).toBe(true);
    expect(out.allLiteraryBlessingRatio).toBeCloseTo(ALL_LITERARY_COMPLETION_BLESSING_RATIO, 4);
    expect(out.allLiteraryBlessingPercent).toBe(10);
    expect(out.multiverseGateUnlocked).toBe(true);

    // Grand 20/20 blessing helpers
    expect(
      applyAllLiteraryCompletionBlessing(200, finalRes.nextSave, finalRes.nextOperational),
    ).toBeCloseTo(220, 4);
    expect(
      applyAllLiteraryCompletionMoraleBlessing(80, finalRes.nextSave, finalRes.nextOperational),
    ).toBe(88);
    expect(
      applyAllLiteraryCompletionMoraleBlessing(95, finalRes.nextSave, finalRes.nextOperational),
    ).toBe(100);

    // Pure reset helper
    const cleaned = resetNowruzDarknessAndUnrestInOperational({
      ...getDefaultLiteraryOperationalState(),
      socialUnrestRatio: 0.3,
      environmentalCorruptionRatio: 0.2,
      internalDiscordRatio: 0.15,
      earthquakeShockRatio: 0.1,
      defenseVulnerabilityRatio: 0.1,
      spiritMoraleBonusPoints: -5,
    });
    expect(cleaned.socialUnrestRatio).toBe(0);
    expect(cleaned.environmentalCorruptionRatio).toBe(0);
    expect(cleaned.internalDiscordRatio).toBe(0);
    expect(cleaned.earthquakeShockRatio).toBe(0);
    expect(cleaned.defenseVulnerabilityRatio).toBe(0);
    expect(cleaned.spiritMoraleBonusPoints).toBe(0);

    // SaveId isolation & bundle hydration
    saveLiteraryOperationalState(finalRes.nextOperational, 'nowruz_slot_a');
    expect(loadLiteraryOperationalState('nowruz_slot_a').multiverseGateUnlocked).toBe(true);
    expect(loadLiteraryOperationalState('nowruz_slot_a').nowruzFoodGrowthBonusRatio).toBeCloseTo(
      0.25,
      4,
    );
    expect(loadLiteraryOperationalState('nowruz_slot_b').multiverseGateUnlocked).toBe(false);
    expect(loadLiteraryOperationalState('nowruz_slot_b').nowruzFoodGrowthBonusRatio).toBe(0);

    const bundle = collectIranShahrGameSaveBundle('nowruz_slot_a');
    hydrateIranShahrStorageFromGameSave('nowruz_slot_c', bundle, { overwrite: true });
    expect(loadLiteraryOperationalState('nowruz_slot_c').multiverseGateUnlocked).toBe(true);
    expect(loadLiteraryOperationalState('nowruz_slot_c').nowruzFoodGrowthBonusRatio).toBeCloseTo(
      0.25,
      4,
    );

    // NaN / Infinity / bounds sanitization
    const bad = sanitizeLiteraryOperationalState({
      nowruzFoodGrowthBonusRatio: 99,
      nowruzOriginEnergyBonusRatio: Number.POSITIVE_INFINITY,
      records: {
        [NOWRUZ_SPRING_FESTIVAL_PIECE_ID]: {
          solved: true,
          nowruzFoodGrowthBonusRatio: -5,
          nowruzOriginEnergyBonusRatio: 99,
          moraleDeltaApplied: 999,
        },
      },
    });
    expect(bad.nowruzFoodGrowthBonusRatio).toBe(MAX_NOWRUZ_FOOD_GROWTH_BONUS_RATIO);
    expect(bad.nowruzOriginEnergyBonusRatio).toBe(0);
    expect(bad.multiverseGateUnlocked).toBe(true);
    expect(bad.records[NOWRUZ_SPRING_FESTIVAL_PIECE_ID]?.nowruzFoodGrowthBonusRatio).toBe(0);
    expect(bad.records[NOWRUZ_SPRING_FESTIVAL_PIECE_ID]?.nowruzOriginEnergyBonusRatio).toBe(
      MAX_NOWRUZ_ORIGIN_ENERGY_BONUS_RATIO,
    );
    expect(bad.records[NOWRUZ_SPRING_FESTIVAL_PIECE_ID]?.moraleDeltaApplied).toBe(100);

    // NaN helper safety
    expect(
      applyNowruzFoodGrowthBonus(Number.NaN, finalRes.nextSave, finalRes.nextOperational),
    ).toBe(0);
    expect(
      applyNowruzOriginEnergyBonus(Number.NaN, finalRes.nextSave, finalRes.nextOperational),
    ).toBe(0);
    expect(
      applyNowruzMoraleRestoration(Number.NaN, finalRes.nextSave, finalRes.nextOperational),
    ).toBe(0);
    expect(
      applyAllLiteraryCompletionBlessing(Number.NaN, finalRes.nextSave, finalRes.nextOperational),
    ).toBe(0);
    expect(
      applyAllLiteraryCompletionMoraleBlessing(
        Number.NaN,
        finalRes.nextSave,
        finalRes.nextOperational,
      ),
    ).toBe(0);
  });
});
