import { describe, expect, it } from 'vitest';
import { SafeBehaviorVm } from '../behaviorVm';
import {
  DeterministicPrng,
  buildAiBrainStorageKey,
  clampFinite,
  fnv1a32,
  signDirective,
  verifyDirectiveSignature,
} from '../prngAndSecurity';
import {
  ADVISOR_REPORT_COOLDOWN_MS,
  MIN_CRISIS_INTERVAL_MS,
  START_CALM_WINDOW_MS,
  TakvinGenesisAI,
  clearAiBrainStorageForSave,
  loadAiBrainFromStorage,
  migrateAiBrainState,
  saveAiBrainToStorage,
} from '../takvinAiCoreEngine';
import {
  AI_BRAIN_VERSION,
  MAX_AGENTS_LOD,
  META_PROFILE_DIM,
  SPATIAL_BUFFER_LEN,
  doesSchoolBeat,
  getCounterSchool,
  type AiDirective,
  type PlanetTelemetrySnapshot,
} from '../types';

function makeSnapshot(overrides?: Partial<PlanetTelemetrySnapshot>): PlanetTelemetrySnapshot {
  return {
    nowMs: 1_700_000_000_000,
    saveId: 'save_alpha',
    realmId: 'home',
    unlockLayer: 2,
    economyHealth: 0.72,
    population: 1200,
    happiness: 0.7,
    security: 0.65,
    warCount: 1,
    alliedCount: 2,
    tradeCount: 3,
    cityCount: 12,
    dominantPlayerSchool: 0,
    thermalTier: 'cool',
    isPaused: false,
    ...overrides,
  };
}

function makeSignedDirective(
  base: Omit<AiDirective, 'signature'>,
  key?: string,
): AiDirective {
  return {
    ...base,
    signature: signDirective(base, key),
  };
}

describe('TakvinGenesisAI Core (v1 MVP)', () => {
  it('1. guarantees deterministic Mulberry32 PRNG and clamps non-finite inputs safely', () => {
    const a = new DeterministicPrng(424242);
    const b = new DeterministicPrng(424242);
    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());
    expect(seqA).toEqual(seqB);

    const savedState = a.getState();
    const expectedNext = a.next();
    a.setState(savedState);
    expect(a.next()).toBe(expectedNext);

    expect(clampFinite(Number.NaN, 0, 1, 0.4)).toBe(0.4);
    expect(clampFinite(Number.POSITIVE_INFINITY, 0, 10, 5)).toBe(5);
    expect(clampFinite(Number.NEGATIVE_INFINITY, 0, 10, 2)).toBe(2);
    expect(clampFinite(-5, 0, 1, 0.5)).toBe(0);
    expect(clampFinite(99, 0, 1, 0.5)).toBe(1);
    expect(fnv1a32('takvin')).toHaveLength(8);
    expect(fnv1a32('takvin')).toBe(fnv1a32('takvin'));
  });

  it('2. evolves Nesyan counter-school cycle, enforces VM diversity lock, and proposes 50-city pact at unlockLayer >= 3', () => {
    // Cycle check: 0 > 1 > 2 > 3 > 0
    expect(doesSchoolBeat(0, 1)).toBe(true);
    expect(doesSchoolBeat(1, 2)).toBe(true);
    expect(doesSchoolBeat(2, 3)).toBe(true);
    expect(doesSchoolBeat(3, 0)).toBe(true);
    expect(getCounterSchool(0)).toBe(3);
    expect(getCounterSchool(1)).toBe(0);
    expect(getCounterSchool(2)).toBe(1);
    expect(getCounterSchool(3)).toBe(2);

    // Diversity lock check on collapsed genome
    const prng = new DeterministicPrng(99);
    const vm = new SafeBehaviorVm(prng);
    vm.defaultAction.fill(0);
    vm.rule0Sensor.fill(0);
    vm.rule0Action.fill(0);
    vm.rule1Action.fill(0);
    vm.schoolBias.fill(0.1);
    for (let i = 0; i < MAX_AGENTS_LOD; i += 1) {
      vm.schoolBias[i * 4] = 0.9;
    }
    expect(vm.computeDiversityScore(MAX_AGENTS_LOD)).toBeLessThan(0.35);
    vm.evolveGeneration(prng, { minDiversityTarget: 0.35 });
    expect(vm.getDiversityScore()).toBeGreaterThanOrEqual(0.35);

    // Nesyan adaptation when unlockLayer >= 2
    const t0 = 1_700_000_000_000;
    const ai = new TakvinGenesisAI({ saveId: 's1', realmId: 'r1', seed: 7, createdAtMs: t0 });
    const playerDominant = 1 as const; // اسطوره -> countered by 0 (علم)
    const counter = getCounterSchool(playerDominant);
    let shifted = false;
    for (let i = 1; i <= 30; i += 1) {
      const res = ai.tick(
        makeSnapshot({
          nowMs: t0 + i * 1000,
          unlockLayer: 2,
          dominantPlayerSchool: playerDominant,
          economyHealth: 0.1, // keep crisis blocked to observe school shift cleanly
        }),
      );
      if (res.action === 'SHIFT_NESYAN_SCHOOL' && res.nesyanSchool === counter) {
        shifted = true;
        break;
      }
    }
    // If initial random nesyan happened to equal counter, test shifting against another dominant school
    if (!shifted) {
      const otherPlayer = 2 as const;
      const otherCounter = getCounterSchool(otherPlayer);
      for (let i = 31; i <= 60; i += 1) {
        const res = ai.tick(
          makeSnapshot({
            nowMs: t0 + i * 1000,
            unlockLayer: 2,
            dominantPlayerSchool: otherPlayer,
            economyHealth: 0.1,
          }),
        );
        if (res.action === 'SHIFT_NESYAN_SCHOOL' && res.nesyanSchool === otherCounter) {
          shifted = true;
          break;
        }
      }
    }
    expect(shifted).toBe(true);

    // 50-city pact proposal at unlockLayer >= 3
    const pactAi = new TakvinGenesisAI({ saveId: 's2', realmId: 'r2', seed: 11, createdAtMs: t0 });
    let sawPact = false;
    for (let i = 1; i <= 5; i += 1) {
      const res = pactAi.tick(
        makeSnapshot({
          nowMs: t0 + i * 1000,
          unlockLayer: 3,
          cityCount: 50,
          economyHealth: 0.15, // block crisis
          dominantPlayerSchool: pactAi.getNesyanSchool() === 0 ? 1 : ((pactAi.getNesyanSchool() + 1) % 4) as 0 | 1 | 2 | 3,
        }),
      );
      if (res.action === 'PROPOSE_CITY_PACT') {
        expect(res.targetCityQuota).toBe(50);
        sawPact = true;
        break;
      }
    }
    expect(sawPact).toBe(true);
  });

  it('3. enforces anti-soft-lock, 15m start calm window, 4/24h crisis cap with 4h spacing, and 3m advisor cooldown', () => {
    const t0 = 1_700_000_000_000;
    const ai = new TakvinGenesisAI({ saveId: 'guard', realmId: 'home', seed: 5, createdAtMs: t0 });

    // Start calm window (first 15 minutes): no crisis even if economy is healthy
    for (let i = 1; i <= 5; i += 1) {
      const res = ai.tick(makeSnapshot({ nowMs: t0 + i * 1000, unlockLayer: 1, economyHealth: 0.9 }));
      expect(res.action).not.toBe('ISSUE_CRISIS_FOREWARNING');
    }

    // Advisor report respects 3-minute cooldown
    const firstAdvisorRes = ai.tick(
      makeSnapshot({ nowMs: t0 + 10_000, unlockLayer: 1, economyHealth: 0.9 }),
    );
    expect(firstAdvisorRes.action).toBe('NO_OP');
    const afterCooldown = ai.tick(
      makeSnapshot({
        nowMs: t0 + ADVISOR_REPORT_COOLDOWN_MS + 10_000,
        unlockLayer: 1,
        economyHealth: 0.9,
      }),
    );
    expect(afterCooldown.action).toBe('TRIGGER_ADVISOR_REPORT');

    // Advance activePlayMs past 15 minutes via 1s ticks (each capped at 10s stepDeltaMs)
    let cursor = t0 + ADVISOR_REPORT_COOLDOWN_MS + 20_000;
    for (let i = 0; i < Math.ceil(START_CALM_WINDOW_MS / 10_000) + 2; i += 1) {
      cursor += 10_000;
      ai.tick(makeSnapshot({ nowMs: cursor, unlockLayer: 1, economyHealth: 0.1 })); // soft-lock protects
    }
    expect(ai.getDevInspectorSnapshot().activePlayMs).toBeGreaterThanOrEqual(START_CALM_WINDOW_MS);

    // Anti-soft-lock: economyHealth < 0.25 MUST block crisis even after calm window
    const softLocked = ai.tick(
      makeSnapshot({ nowMs: cursor + 10_000, unlockLayer: 1, economyHealth: 0.24, warCount: 5 }),
    );
    expect(softLocked.action).not.toBe('ISSUE_CRISIS_FOREWARNING');

    // Healthy economy: allow up to 4 crises in 24h separated by >= 4h
    const crisisTimes: number[] = [];
    let crisisCursor = cursor + 60_000;
    const c1 = ai.tick(makeSnapshot({ nowMs: crisisCursor, unlockLayer: 1, economyHealth: 0.85 }));
    expect(c1.action).toBe('ISSUE_CRISIS_FOREWARNING');
    crisisTimes.push(crisisCursor);

    // Too soon (< 4h) -> blocked
    const tooSoon = ai.tick(
      makeSnapshot({
        nowMs: crisisCursor + MIN_CRISIS_INTERVAL_MS - 60_000,
        unlockLayer: 1,
        economyHealth: 0.85,
      }),
    );
    expect(tooSoon.action).not.toBe('ISSUE_CRISIS_FOREWARNING');

    for (let k = 0; k < 3; k += 1) {
      crisisCursor += MIN_CRISIS_INTERVAL_MS + 1000;
      const ck = ai.tick(makeSnapshot({ nowMs: crisisCursor, unlockLayer: 1, economyHealth: 0.85 }));
      expect(ck.action).toBe('ISSUE_CRISIS_FOREWARNING');
      crisisTimes.push(crisisCursor);
    }

    // 5th crisis within 24h window MUST be blocked
    const fifth = ai.tick(
      makeSnapshot({
        nowMs: crisisCursor + MIN_CRISIS_INTERVAL_MS + 1000,
        unlockLayer: 1,
        economyHealth: 0.85,
      }),
    );
    expect(fifth.action).not.toBe('ISSUE_CRISIS_FOREWARNING');
    expect(crisisTimes).toHaveLength(4);
  });

  it('4. executes fastForwardOffline strictly under 50ms even for 30-day absence', () => {
    const t0 = 1_700_000_000_000;
    const ai = new TakvinGenesisAI({ saveId: 'ff', realmId: 'home', seed: 123, createdAtMs: t0 });
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

    const result = ai.fastForwardOffline(
      thirtyDaysMs,
      makeSnapshot({ nowMs: t0 + thirtyDaysMs, unlockLayer: 3 }),
    );

    expect(result.durationMs).toBeLessThan(50);
    expect(result.simulatedSteps).toBeGreaterThan(0);
    expect(ai.getDevInspectorSnapshot().crisesInLast24h).toBe(0);
    expect(ai.getLastTickAtMs()).toBe(t0 + thirtyDaysMs);
  });

  it('5. secures directive gateway against bad signature, replay, expiry, kill-switch, and supports rollback', () => {
    const now = 1_700_000_500_000;
    const ai = new TakvinGenesisAI({ saveId: 'dir', realmId: 'home', seed: 77, createdAtMs: now });

    // Valid SET_BIAS directive
    const biasDir = makeSignedDirective({
      directiveId: 'dir-001',
      type: 'SET_BIAS',
      issuedAtMs: now - 1000,
      expiresAtMs: now + 60_000,
      payload: { biasVector: [0.5, -0.4, 0.2, 0.9] },
    });
    expect(verifyDirectiveSignature(biasDir)).toBe(true);
    expect(ai.applyDirective(biasDir, now).ok).toBe(true);
    expect(ai.getDevInspectorSnapshot().biasVector).toEqual([0.5, -0.4, 0.2, 0.9]);

    // Replay rejected
    const replayRes = ai.applyDirective(biasDir, now + 100);
    expect(replayRes.ok).toBe(false);
    expect(replayRes.reason).toBe('DUPLICATE');

    // Invalid signature rejected
    const badSig: AiDirective = {
      ...makeSignedDirective({
        directiveId: 'dir-002',
        type: 'SHIFT_EVOLUTION_RATE',
        issuedAtMs: now,
        expiresAtMs: now + 60_000,
        payload: { evolutionRate: 2.5 },
      }),
      signature: 'deadbeefdeadbeef',
    };
    const badSigRes = ai.applyDirective(badSig, now);
    expect(badSigRes.ok).toBe(false);
    expect(badSigRes.reason).toBe('INVALID_SIGNATURE');

    // Expired rejected
    const expiredDir = makeSignedDirective({
      directiveId: 'dir-003',
      type: 'PAUSE_EVOLUTION',
      issuedAtMs: now - 120_000,
      expiresAtMs: now - 1000,
      payload: { paused: true },
    });
    const expRes = ai.applyDirective(expiredDir, now);
    expect(expRes.ok).toBe(false);
    expect(expRes.reason).toBe('EXPIRED');

    // Rollback restores previous biasVector
    expect(ai.rollbackLastDirective()).toBe(true);
    expect(ai.getDevInspectorSnapshot().biasVector).toEqual([0, 0, 0, 0]);
    expect(ai.rollbackLastDirective()).toBe(false);

    // KILL_SWITCH halts tick and returns NO_OP immediately
    const killDir = makeSignedDirective({
      directiveId: 'dir-kill',
      type: 'KILL_SWITCH',
      issuedAtMs: now,
      expiresAtMs: now + 60_000,
      payload: { active: true },
    });
    expect(ai.applyDirective(killDir, now).ok).toBe(true);
    expect(ai.isKillSwitchActive()).toBe(true);
    const haltedTick = ai.tick(makeSnapshot({ nowMs: now + 5000 }));
    expect(haltedTick.action).toBe('NO_OP');
    expect(haltedTick.messageFa).toBe('');

    // Rollback disables kill-switch
    expect(ai.rollbackLastDirective()).toBe(true);
    expect(ai.isKillSwitchActive()).toBe(false);
  });

  it('6. detects tampered serialized save payloads and scope mismatches via FNV-1a checksum', () => {
    const ai = new TakvinGenesisAI({ saveId: 'chk_save', realmId: 'realm_1', seed: 303 });
    ai.tick(makeSnapshot({ saveId: 'chk_save', realmId: 'realm_1' }));
    const serialized = ai.serialize();
    expect(serialized.version).toBe(AI_BRAIN_VERSION);
    expect(serialized.metaProfile).toHaveLength(META_PROFILE_DIM);
    expect(serialized.spatialMap).toHaveLength(SPATIAL_BUFFER_LEN);

    // Valid round-trip
    const valid = TakvinGenesisAI.deserialize(serialized, {
      saveId: 'chk_save',
      realmId: 'realm_1',
    });
    expect(valid.ok).toBe(true);
    expect(valid.brain).not.toBeNull();

    // Tampered field MUST fail checksum
    const tampered = { ...serialized, totalTicks: serialized.totalTicks + 999 };
    const tamperedRes = TakvinGenesisAI.deserialize(tampered, {
      saveId: 'chk_save',
      realmId: 'realm_1',
    });
    expect(tamperedRes.ok).toBe(false);
    expect(tamperedRes.error).toBe('CHECKSUM_MISMATCH');

    // Wrong realmId MUST fail scope check
    const wrongScope = TakvinGenesisAI.deserialize(serialized, {
      saveId: 'chk_save',
      realmId: 'other_realm',
    });
    expect(wrongScope.ok).toBe(false);
    expect(wrongScope.error).toBe('SCOPE_MISMATCH');
  });

  it('7. degrades gracefully under hot thermal tier and migrates legacy v0 brain state safely', () => {
    const t0 = 1_700_000_000_000;
    const ai = new TakvinGenesisAI({ saveId: 'therm', realmId: 'home', seed: 88, createdAtMs: t0 });

    ai.tick(makeSnapshot({ nowMs: t0 + 1000, thermalTier: 'cool' }));
    const coolSnap = ai.getDevInspectorSnapshot();
    expect(coolSnap.activeAgentLod).toBe(64);
    expect(coolSnap.thermalDegradationFactor).toBe(1);

    const hotAction = ai.tick(makeSnapshot({ nowMs: t0 + 2000, thermalTier: 'hot' }));
    const hotSnap = ai.getDevInspectorSnapshot();
    expect(hotSnap.activeAgentLod).toBe(16);
    expect(hotSnap.thermalDegradationFactor).toBe(0.25);
    expect(hotAction.action).not.toBe('ISSUE_CRISIS_FOREWARNING');

    // Legacy v0 migration with NaN & Infinity poisoning
    const legacyRaw = {
      version: 0,
      saveId: 'legacy_s',
      realmId: 'iran_shahr',
      totalTicks: Number.NaN,
      metaProfile: [Number.POSITIVE_INFINITY, 0.8, -5],
      spatialMap: [Number.NaN, 0.5],
      evolutionRate: 99,
      nesyanSchool: 7,
    };
    const migrated = migrateAiBrainState(legacyRaw);
    expect(migrated.migrated).toBe(true);
    expect(migrated.fromVersion).toBe(0);
    expect(migrated.toVersion).toBe(AI_BRAIN_VERSION);
    expect(migrated.brain.totalTicks).toBe(0);
    expect(migrated.brain.metaProfile[0]).toBe(0.5);
    expect(migrated.brain.metaProfile[1]).toBe(0.8);
    expect(migrated.brain.metaProfile[2]).toBe(0);
    expect(migrated.brain.evolutionRate).toBe(3);

    // Migrated brain must pass strict deserialize + checksum
    const loaded = TakvinGenesisAI.deserialize(migrated.brain, {
      saveId: 'legacy_s',
      realmId: 'iran_shahr',
    });
    expect(loaded.ok).toBe(true);
    expect(loaded.brain?.getDevInspectorSnapshot().saveId).toBe('legacy_s');
  });

  it('8. scopes localStorage persistence to saveId+realmId and cleans up cleanly', () => {
    const store = new Map<string, string>();
    const fakeLocalStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() {
        return store.size;
      },
    };
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = { localStorage: fakeLocalStorage };

    try {
      const brainA = new TakvinGenesisAI({ saveId: 'saveA', realmId: 'home', seed: 1 });
      const brainB = new TakvinGenesisAI({ saveId: 'saveB', realmId: 'home', seed: 2 });
      expect(brainA.getStorageKey()).toBe(buildAiBrainStorageKey('saveA', 'home'));
      expect(brainA.getStorageKey()).toBe('takvin_ai_brain_v1_saveA_home');

      brainA.tick(makeSnapshot({ saveId: 'saveA', realmId: 'home' }));
      saveAiBrainToStorage(brainA);
      saveAiBrainToStorage(brainB);

      const loadedA = loadAiBrainFromStorage('saveA', 'home');
      expect(loadedA.recoveredFromCorruption).toBe(false);
      expect(loadedA.brain.getDevInspectorSnapshot().totalTicks).toBe(1);

      const removed = clearAiBrainStorageForSave('saveA');
      expect(removed).toBe(1);
      expect(store.has('takvin_ai_brain_v1_saveA_home')).toBe(false);
      expect(store.has('takvin_ai_brain_v1_saveB_home')).toBe(true);
    } finally {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  });

  it('9. differentiates 24h crisis counts on identical seed: peaceful_merchant <= 1 and extreme_militarist in [3, 4]', () => {
    const t0 = 1_700_000_000_000;
    const stepMs = 180_000; // 3 minutes per tick
    const totalTicks = 667; // ~33.35h (> 24h rolling window after 15m calm window)
    const sharedSeed = 23_2025;

    const peacefulAi = new TakvinGenesisAI({
      saveId: 'diff_peaceful',
      realmId: 'seed_23',
      seed: sharedSeed,
      createdAtMs: t0,
    });
    const militaristAi = new TakvinGenesisAI({
      saveId: 'diff_militarist',
      realmId: 'seed_23',
      seed: sharedSeed,
      createdAtMs: t0,
    });

    const peacefulCrises: number[] = [];
    const militaristCrises: number[] = [];
    let peacefulMax24h = 0;
    let militaristMax24h = 0;

    for (let t = 0; t < totalTicks; t += 1) {
      const nowMs = t0 + (t + 1) * stepMs;
      const pRes = peacefulAi.tick(
        makeSnapshot({
          nowMs,
          saveId: 'diff_peaceful',
          realmId: 'seed_23',
          unlockLayer: 3,
          economyHealth: 0.85,
          happiness: 0.84,
          security: 0.86,
          warCount: 0,
          alliedCount: 7,
          tradeCount: 14,
          cityCount: 15,
          dominantPlayerSchool: 0,
          schoolScores: [0.9, 0.2, 0.55, 0.15],
        }),
      );
      if (pRes.action === 'ISSUE_CRISIS_FOREWARNING') peacefulCrises.push(nowMs);
      while (peacefulCrises.length > 0 && peacefulCrises[0] < nowMs - 24 * 60 * 60 * 1000) {
        peacefulCrises.shift();
      }
      peacefulMax24h = Math.max(peacefulMax24h, peacefulCrises.length);

      const mRes = militaristAi.tick(
        makeSnapshot({
          nowMs,
          saveId: 'diff_militarist',
          realmId: 'seed_23',
          unlockLayer: 3,
          economyHealth: 0.34,
          happiness: 0.22,
          security: 0.38,
          warCount: 3 + (t % 5),
          alliedCount: 0,
          tradeCount: 1,
          cityCount: 8,
          dominantPlayerSchool: 1,
          schoolScores: [0.2, 0.95, 0.15, 0.45],
        }),
      );
      if (mRes.action === 'ISSUE_CRISIS_FOREWARNING') militaristCrises.push(nowMs);
      while (militaristCrises.length > 0 && militaristCrises[0] < nowMs - 24 * 60 * 60 * 1000) {
        militaristCrises.shift();
      }
      militaristMax24h = Math.max(militaristMax24h, militaristCrises.length);
    }

    expect(peacefulMax24h).toBeLessThanOrEqual(1);
    expect(militaristMax24h).toBeGreaterThanOrEqual(3);
    expect(militaristMax24h).toBeLessThanOrEqual(4);
    expect(peacefulAi.getLastCrisisPressure()).toBeLessThan(militaristAi.getLastCrisisPressure());
    expect(peacefulAi.serialize().schemaVersion).toBe(2);
    expect(militaristAi.serialize().schemaVersion).toBe(2);
  });

  it('10. transitions crisis pressure gradually when shifting from peaceful_merchant to extreme_militarist without exceeding 4/24h cap', () => {
    const t0 = 1_700_000_000_000;
    const stepMs = 180_000;
    const ai = new TakvinGenesisAI({
      saveId: 'transition_test',
      realmId: 'seed_23',
      seed: 909,
      createdAtMs: t0,
    });

    // Phase 1: Establish peaceful_merchant baseline (~6 hours, past 15m calm window)
    for (let t = 0; t < 120; t += 1) {
      ai.tick(
        makeSnapshot({
          nowMs: t0 + (t + 1) * stepMs,
          saveId: 'transition_test',
          realmId: 'seed_23',
          unlockLayer: 3,
          economyHealth: 0.86,
          happiness: 0.86,
          security: 0.88,
          warCount: 0,
          alliedCount: 8,
          tradeCount: 15,
          cityCount: 15,
          dominantPlayerSchool: 0,
          schoolScores: [0.9, 0.2, 0.5, 0.15],
        }),
      );
    }
    const peacefulBaselinePressure = ai.getLastCrisisPressure();
    expect(peacefulBaselinePressure).toBeLessThan(0.15);

    // Phase 2: Shift abruptly to extreme_militarist telemetry and trace pressure ramp + 24h cap
    const pressures: number[] = [];
    const crisisTimestamps: number[] = [];
    let maxIn24h = 0;

    for (let t = 120; t < 620; t += 1) {
      const nowMs = t0 + (t + 1) * stepMs;
      const res = ai.tick(
        makeSnapshot({
          nowMs,
          saveId: 'transition_test',
          realmId: 'seed_23',
          unlockLayer: 3,
          economyHealth: 0.34,
          happiness: 0.2,
          security: 0.35,
          warCount: 5,
          alliedCount: 0,
          tradeCount: 1,
          cityCount: 8,
          dominantPlayerSchool: 1,
          schoolScores: [0.2, 0.95, 0.15, 0.45],
        }),
      );
      pressures.push(ai.getLastCrisisPressure());
      if (res.action === 'ISSUE_CRISIS_FOREWARNING') {
        crisisTimestamps.push(nowMs);
      }
      while (crisisTimestamps.length > 0 && crisisTimestamps[0] < nowMs - 24 * 60 * 60 * 1000) {
        crisisTimestamps.shift();
      }
      maxIn24h = Math.max(maxIn24h, crisisTimestamps.length);
    }

    // Immediate post-transition tick must be strictly below steady-state peak (gradual EMA ramp)
    expect(pressures[0]).toBeGreaterThan(peacefulBaselinePressure);
    expect(pressures[0]).toBeLessThan(pressures[25]);
    expect(pressures[25]).toBeLessThan(pressures[pressures.length - 1]);
    expect(pressures[pressures.length - 1]).toBeGreaterThan(0.8);
    expect(maxIn24h).toBeGreaterThanOrEqual(3);
    expect(maxIn24h).toBeLessThanOrEqual(4);
  });

  it('11. preserves LiveOps SET_BIAS authority on peaceful_merchant after the Stability Dampener', () => {
    const t0 = 1_700_000_000_000;
    const stepMs = 180_000;

    const unbiasedAi = new TakvinGenesisAI({
      saveId: 'bias_control',
      realmId: 'seed_23',
      seed: 404,
      createdAtMs: t0,
    });
    const biasedAi = new TakvinGenesisAI({
      saveId: 'bias_active',
      realmId: 'seed_23',
      seed: 404,
      createdAtMs: t0,
    });

    const peacefulSnap = (nowMs: number, saveId: string): Partial<PlanetTelemetrySnapshot> => ({
      nowMs,
      saveId,
      realmId: 'seed_23',
      unlockLayer: 3,
      economyHealth: 0.86,
      happiness: 0.85,
      security: 0.88,
      warCount: 0,
      alliedCount: 8,
      tradeCount: 14,
      cityCount: 15,
      dominantPlayerSchool: 0,
      schoolScores: [0.9, 0.2, 0.55, 0.15],
    });

    // Warm up both identical peaceful merchants past the 15m start calm window
    for (let t = 0; t < 110; t += 1) {
      const nowMs = t0 + (t + 1) * stepMs;
      unbiasedAi.tick(makeSnapshot(peacefulSnap(nowMs, 'bias_control')));
      biasedAi.tick(makeSnapshot(peacefulSnap(nowMs, 'bias_active')));
    }

    const applyAt = t0 + 111 * stepMs;
    const biasDir = makeSignedDirective({
      directiveId: 'liveops-crisis-push-1',
      type: 'SET_BIAS',
      issuedAtMs: applyAt - 1000,
      expiresAtMs: applyAt + 24 * 60 * 60 * 1000,
      payload: { biasVector: [0.85, 0.85, 0.85, 0.85] },
    });
    expect(biasedAi.applyDirective(biasDir, applyAt).ok).toBe(true);

    const unbiasedRes = unbiasedAi.tick(makeSnapshot(peacefulSnap(applyAt, 'bias_control')));
    const biasedRes = biasedAi.tick(makeSnapshot(peacefulSnap(applyAt, 'bias_active')));

    // Stability dampener MUST NOT neutralize SET_BIAS: pressure delta should match ~0.85 * 0.60 = 0.51
    expect(unbiasedAi.getLastCrisisPressure()).toBeLessThan(0.1);
    expect(biasedAi.getLastCrisisPressure()).toBeGreaterThan(
      unbiasedAi.getLastCrisisPressure() + 0.45,
    );
    expect(unbiasedRes.action).not.toBe('ISSUE_CRISIS_FOREWARNING');
    expect(biasedRes.action).toBe('ISSUE_CRISIS_FOREWARNING');
  });
});
