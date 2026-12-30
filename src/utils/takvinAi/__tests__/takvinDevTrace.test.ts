import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DevTraceRingBuffer, MAX_DEV_TRACE_EVENTS } from '../devTraceRingBuffer';
import { signDirective } from '../prngAndSecurity';
import { TakvinGenesisAI } from '../takvinAiCoreEngine';
import {
  DEV_META_DIM_LABELS_FA,
  DEV_TRACE_EVENT_KEYS,
  DEV_TRACE_REASON_KEYS,
  translateAiActionFa,
  translateDevTraceCategoryFa,
  translateDevTraceEventFa,
  translateDevTraceMetaLabelFa,
  translateDevTraceReasonFa,
  translateThermalTierFa,
} from '../takvinAiNarrativeDictionary';
import { TakvinAiWorkerClient } from '../takvinAiWorkerClient';
import type { AiWorkerRequest, AiWorkerResponse } from '../takvinAiWorkerProtocol';
import type { AiDirective, DevTraceEvent, PlanetTelemetrySnapshot } from '../types';

function makeSnapshot(overrides?: Partial<PlanetTelemetrySnapshot>): PlanetTelemetrySnapshot {
  return {
    nowMs: 1_700_000_000_000,
    saveId: 'trace_test_save',
    realmId: 'iran_shahr',
    unlockLayer: 2,
    economyHealth: 0.78,
    population: 3000,
    happiness: 0.76,
    security: 0.72,
    warCount: 0,
    alliedCount: 2,
    tradeCount: 3,
    cityCount: 8,
    dominantPlayerSchool: 0,
    thermalTier: 'cool',
    isPaused: false,
    ...overrides,
  };
}

class MockDevTraceWorker {
  public onmessage: ((event: MessageEvent<AiWorkerResponse>) => void) | null = null;
  public onerror: ((event: Event) => void) | null = null;
  public terminated = false;
  public postedRequests: AiWorkerRequest[] = [];
  private traceEnabled = false;

  public postMessage(req: AiWorkerRequest): void {
    this.postedRequests.push(req);
    queueMicrotask(() => {
      if (this.terminated || !this.onmessage) return;
      if (req.type === 'INIT') {
        this.emit({
          type: 'INIT_RESULT',
          requestId: req.requestId,
          sessionEpoch: req.sessionEpoch,
          ok: true,
          recoveredFromCorruption: false,
          lastTickAtMs: 0,
          nesyanSchool: 0,
        });
      } else if (req.type === 'SET_DEV_TRACE_ENABLED') {
        this.traceEnabled = Boolean(req.payload.enabled);
        this.emit({
          type: 'SET_DEV_TRACE_ENABLED_RESULT',
          requestId: req.requestId,
          sessionEpoch: req.sessionEpoch,
          ok: true,
          enabled: this.traceEnabled,
        });
      } else if (req.type === 'CLEAR_DEV_TRACE') {
        this.emit({
          type: 'CLEAR_DEV_TRACE_RESULT',
          requestId: req.requestId,
          sessionEpoch: req.sessionEpoch,
          ok: true,
        });
      } else if (req.type === 'TICK') {
        const result = {
          proposal: {
            action: 'NO_OP' as const,
            timestampMs: req.payload.nowMs,
            messageFa: '',
          },
          totalTicks: 1,
          lastTickAtMs: req.payload.nowMs,
          nesyanSchool: 0 as const,
          killSwitchActive: false,
          ...(this.traceEnabled
            ? {
                devTraceEvents: [
                  {
                    seq: 1,
                    category: 'core_crisis' as const,
                    eventKey: 'crisis_suppressed',
                    reasonKey: 'anti_soft_lock',
                    tickIndex: 1,
                    timestampMs: req.payload.nowMs,
                  },
                ],
                devTraceDurationMs: 0.25,
              }
            : {}),
        };
        this.emit({
          type: 'TICK_RESULT',
          requestId: req.requestId,
          sessionEpoch: req.sessionEpoch,
          ok: true,
          result,
        });
      } else if (req.type === 'INSPECT') {
        this.emit({
          type: 'INSPECT_RESULT',
          requestId: req.requestId,
          sessionEpoch: req.sessionEpoch,
          ok: true,
          snapshot: {
            version: 1,
            saveId: 'trace_test_save',
            realmId: 'iran_shahr',
            totalTicks: 1,
            activePlayMs: 1000,
            generation: 0,
            diversityScore: 0.5,
            bestFitness: 0.6,
            activeAgentLod: 64,
            nesyanSchool: 0,
            nesyanSchoolLabelFa: 'علم',
            nesyanAdaptationScore: 0,
            evolutionRate: 1,
            evolutionPaused: false,
            killSwitchActive: false,
            thermalTier: 'cool',
            thermalDegradationFactor: 1,
            crisesInLast24h: 0,
            metaProfile: new Array<number>(16).fill(0.5),
            biasVector: [0, 0, 0, 0],
            processedDirectivesCount: 0,
            hasRollbackSnapshot: false,
            lastAction: 'NO_OP',
            ...(this.traceEnabled ? { devTraceEnabled: true, devTraceEvents: [] } : {}),
          },
        });
      }
    });
  }

  public emit(response: AiWorkerResponse): void {
    if (this.terminated || !this.onmessage) return;
    this.onmessage({ data: response } as MessageEvent<AiWorkerResponse>);
  }

  public terminate(): void {
    this.terminated = true;
  }
}

describe('TakvinGenesisAI Dev-Only Live Observability & DevTraceRingBuffer', () => {
  it('1. enforces exact 40-event ring buffer cap after 100 pushes in newest-to-oldest order and guards non-finite numbers', () => {
    const buffer = new DevTraceRingBuffer();
    expect(buffer.capacity).toBe(MAX_DEV_TRACE_EVENTS);
    expect(MAX_DEV_TRACE_EVENTS).toBe(40);
    expect(buffer.size).toBe(0);

    for (let i = 1; i <= 100; i += 1) {
      buffer.push({
        category: i % 2 === 0 ? 'diplomacy' : 'core_crisis',
        eventKey: i === 100 ? 'crisis_suppressed' : 'generation_evolved',
        reasonKey: i === 100 ? 'stability_dampener' : 'vm_evolution_cycle',
        tickIndex: i === 99 ? Number.NaN : i,
        timestampMs: 1_700_000_000_000 + i * 1000,
        numericMeta: {
          pressure: i === 100 ? Number.POSITIVE_INFINITY : i * 0.01,
          economy: i === 99 ? Number.NaN : 0.5,
        },
      });
    }

    expect(buffer.size).toBe(40);
    const ordered = buffer.getOrderedSnapshot();
    expect(ordered).toHaveLength(40);
    // Newest event first (seq 100 down to seq 61)
    expect(ordered[0].seq).toBe(100);
    expect(ordered[0].tickIndex).toBe(100);
    expect(ordered[0].eventKey).toBe('crisis_suppressed');
    expect(ordered[0].reasonKey).toBe('stability_dampener');
    expect(Number.isFinite(ordered[0].numericMeta?.pressure ?? 0)).toBe(true);
    expect(ordered[1].tickIndex).toBe(0); // NaN sanitized to 0
    expect(ordered[1].numericMeta?.economy).toBe(0); // NaN sanitized to 0
    expect(ordered[39].seq).toBe(61);
    expect(ordered[39].tickIndex).toBe(61);

    buffer.clear();
    expect(buffer.size).toBe(0);
    expect(buffer.getOrderedSnapshot()).toEqual([]);
  });

  it('2. has zero trace overhead and produces no devTraceEvents when devTraceEnabled is false (default)', () => {
    const brain = new TakvinGenesisAI({
      saveId: 'trace_off',
      realmId: 'iran_shahr',
      seed: 1337,
      createdAtMs: 1_700_000_000_000,
    });

    expect(brain.isDevTraceEnabled()).toBe(false);
    expect(brain.getDevTraceSnapshot()).toBeUndefined();

    for (let i = 1; i <= 25; i += 1) {
      brain.tick(
        makeSnapshot({
          nowMs: 1_700_000_000_000 + i * 2000,
          economyHealth: 0.15,
          mainStoryBeatActive: i === 5,
        }),
      );
    }

    const snap = brain.getDevInspectorSnapshot();
    expect(snap.devTraceEnabled).toBeUndefined();
    expect(snap.devTraceEvents).toBeUndefined();
    expect(brain.getDevTraceSnapshot()).toBeUndefined();
  });

  it('3. accurately records crisis suppression, Story Yield, diplomacy/chronicle, and workshop events when enabled', () => {
    const brain = new TakvinGenesisAI({
      saveId: 'trace_on',
      realmId: 'iran_shahr',
      seed: 2026,
      createdAtMs: 1_700_000_000_000,
    });
    brain.setDevTraceEnabled(true);
    expect(brain.isDevTraceEnabled()).toBe(true);

    // Trigger anti_soft_lock suppression
    brain.tick(
      makeSnapshot({
        nowMs: 1_700_000_001_000,
        economyHealth: 0.12,
        warCount: 5,
        security: 0.2,
      }),
    );

    // Trigger Story Yield start
    brain.tick(
      makeSnapshot({
        nowMs: 1_700_000_002_000,
        economyHealth: 0.75,
        mainStoryBeatActive: true,
      }),
    );

    // Trigger Story Yield release
    brain.tick(
      makeSnapshot({
        nowMs: 1_700_000_003_000,
        economyHealth: 0.75,
        mainStoryBeatActive: false,
      }),
    );

    // Trigger thermal hot guard
    brain.tick(
      makeSnapshot({
        nowMs: 1_700_000_004_000,
        thermalTier: 'hot',
      }),
    );

    // Trigger workshop enter & exit
    brain.enterWorkshop('ws_1', 'smithy', 2);
    brain.exitWorkshop();

    // Trigger evolution cycle (at tick 20 under cool tier)
    for (let t = 5; t <= 22; t += 1) {
      brain.tick(
        makeSnapshot({
          nowMs: 1_700_000_000_000 + t * 1000,
          economyHealth: 0.8,
          warCount: 0,
        }),
      );
    }

    // Trigger signed directive record
    const nowMs = 1_700_000_030_000;
    const unsigned: Omit<AiDirective, 'signature'> = {
      directiveId: 'dev_trace_dir_1',
      type: 'SHIFT_EVOLUTION_RATE',
      issuedAtMs: nowMs - 100,
      expiresAtMs: nowMs + 60_000,
      payload: { evolutionRate: 1.5 },
      issuer: 'local_gm',
      source: 'local_gm',
    };
    brain.applyDirective({ ...unsigned, signature: signDirective(unsigned) }, nowMs);

    const events = brain.getDevTraceSnapshot() ?? [];
    expect(events.length).toBeGreaterThanOrEqual(6);
    expect(events.length).toBeLessThanOrEqual(MAX_DEV_TRACE_EVENTS);

    const eventKeys = new Set(events.map((e) => e.eventKey));
    const reasonKeys = new Set(events.map((e) => e.reasonKey));
    expect(eventKeys.has('crisis_suppressed')).toBe(true);
    expect(reasonKeys.has('anti_soft_lock')).toBe(true);
    expect(reasonKeys.has('thermal_hot_guard')).toBe(true);
    expect(eventKeys.has('chronicle_story_yield_started')).toBe(true);
    expect(eventKeys.has('chronicle_story_yield_ended')).toBe(true);
    expect(eventKeys.has('workshop_entered')).toBe(true);
    expect(eventKeys.has('workshop_exited')).toBe(true);
    expect(eventKeys.has('generation_evolved')).toBe(true);
    expect(eventKeys.has('directive_applied')).toBe(true);

    // Rich DevInspectorSnapshot populated when enabled
    const richSnap = brain.getDevInspectorSnapshot();
    expect(richSnap.devTraceEnabled).toBe(true);
    expect(richSnap.factions?.length).toBe(6);
    expect(richSnap.culturalMemory).toBeDefined();
    expect(richSnap.faunaSummary).toBeDefined();
    expect(richSnap.weaponDoctrineSummary).toBeDefined();

    // Disabling immediately clears and stops recording
    brain.setDevTraceEnabled(false);
    expect(brain.isDevTraceEnabled()).toBe(false);
    expect(brain.getDevTraceSnapshot()).toBeUndefined();
    expect(brain.getDevInspectorSnapshot().devTraceEvents).toBeUndefined();
  });

  it('4. preserves exact PRNG sequence and stores zero trace fields in serialize() (schemaVersion: 2)', () => {
    const brainUntraced = new TakvinGenesisAI({
      saveId: 'determinism_s',
      realmId: 'iran_shahr',
      seed: 424242,
      createdAtMs: 1_700_000_000_000,
    });
    const brainTraced = new TakvinGenesisAI({
      saveId: 'determinism_s',
      realmId: 'iran_shahr',
      seed: 424242,
      createdAtMs: 1_700_000_000_000,
    });
    brainTraced.setDevTraceEnabled(true);

    for (let i = 1; i <= 45; i += 1) {
      const snap = makeSnapshot({
        nowMs: 1_700_000_000_000 + i * 1000,
        economyHealth: i % 5 === 0 ? 0.15 : 0.72,
        warCount: i % 4 === 0 ? 2 : 0,
        mainStoryBeatActive: i === 10 || i === 11,
      });
      brainUntraced.tick(snap);
      brainTraced.tick(snap);
    }

    const serUntraced = brainUntraced.serialize();
    const serTraced = brainTraced.serialize();

    expect(serTraced.schemaVersion).toBe(2);
    expect(serTraced.prngState).toBe(serUntraced.prngState);
    expect(serTraced.checksum).toBe(serUntraced.checksum);
    expect('devTraceEvents' in (serTraced as unknown as Record<string, unknown>)).toBe(false);
    expect('devTraceEnabled' in (serTraced as unknown as Record<string, unknown>)).toBe(false);
    expect('devTraceBuffer' in (serTraced as unknown as Record<string, unknown>)).toBe(false);
  });

  it('5. propagates SET_DEV_TRACE_ENABLED(true/false) and CLEAR_DEV_TRACE cleanly in TakvinAiWorkerClient', async () => {
    let workerInstance: MockDevTraceWorker | null = null;
    const client = new TakvinAiWorkerClient({
      workerFactory: () => {
        workerInstance = new MockDevTraceWorker();
        return workerInstance as unknown as Worker;
      },
    });

    await client.init({ saveId: 'w_save', realmId: 'iran_shahr' });
    expect(client.getMode()).toBe('worker');
    expect(client.isDevTraceEnabled()).toBe(false);

    // Tick while disabled -> no devTraceEvents returned
    const disabledTick = await client.tick(makeSnapshot(), 1_700_000_001_000, 1);
    expect(disabledTick?.devTraceEvents).toBeUndefined();

    const received: (readonly DevTraceEvent[] | undefined)[] = [];
    const unsubscribe = client.subscribeDevTrace((snap) => {
      received.push(snap?.devTraceEvents);
    });

    const enabled = await client.setDevTraceEnabled(true);
    expect(enabled).toBe(true);
    expect(client.isDevTraceEnabled()).toBe(true);

    const enabledTick = await client.tick(makeSnapshot(), 1_700_000_002_000, 1);
    expect(enabledTick?.devTraceEvents).toHaveLength(1);
    expect(enabledTick?.devTraceDurationMs).toBe(0.25);

    await client.clearDevTrace();
    const disabledAgain = await client.setDevTraceEnabled(false);
    expect(disabledAgain).toBe(false);
    expect(client.isDevTraceEnabled()).toBe(false);

    const postDisableTick = await client.tick(makeSnapshot(), 1_700_000_003_000, 1);
    expect(postDisableTick?.devTraceEvents).toBeUndefined();

    expect(
      workerInstance!.postedRequests.some(
        (r) => r.type === 'SET_DEV_TRACE_ENABLED' && r.payload.enabled === true,
      ),
    ).toBe(true);
    expect(
      workerInstance!.postedRequests.some(
        (r) => r.type === 'SET_DEV_TRACE_ENABLED' && r.payload.enabled === false,
      ),
    ).toBe(true);
    expect(workerInstance!.postedRequests.some((r) => r.type === 'CLEAR_DEV_TRACE')).toBe(true);
    expect(received.length).toBeGreaterThanOrEqual(1);

    unsubscribe();
    client.dispose();
  });

  it('6. ensures 100% pure Persian dictionary strings (zero Latin characters) for all dev trace keys and reasons', () => {
    const latinRegex = /[A-Za-z]/;
    const categories = [
      'core_crisis',
      'climate',
      'diplomacy',
      'chronicle',
      'fauna_weapons',
      'workshop',
    ] as const;

    for (const cat of categories) {
      const label = translateDevTraceCategoryFa(cat);
      expect(label.trim().length).toBeGreaterThan(0);
      expect(latinRegex.test(label)).toBe(false);
    }

    for (const eventKey of DEV_TRACE_EVENT_KEYS) {
      const label = translateDevTraceEventFa(eventKey);
      expect(label.trim().length).toBeGreaterThan(0);
      expect(latinRegex.test(label)).toBe(false);
    }

    for (const reasonKey of DEV_TRACE_REASON_KEYS) {
      const label = translateDevTraceReasonFa(reasonKey);
      expect(label.trim().length).toBeGreaterThan(0);
      expect(latinRegex.test(label)).toBe(false);
    }

    const metaKeys = [
      'pressure',
      'rawPressure',
      'severity',
      'economy',
      'biasAvg',
      'cooldownHours',
      'generation',
      'diversity',
      'schoolId',
      'fromClimateId',
      'toClimateId',
      'activeArcCount',
      'count',
      'awakenedCount',
      'mythicCount',
      'evolutionVersion',
      'completedItems',
      'workshopLevel',
    ];
    for (const mk of metaKeys) {
      const label = translateDevTraceMetaLabelFa(mk);
      expect(label.trim().length).toBeGreaterThan(0);
      expect(latinRegex.test(label)).toBe(false);
    }

    for (const tier of ['cool', 'warm', 'hot'] as const) {
      expect(latinRegex.test(translateThermalTierFa(tier))).toBe(false);
    }

    for (const action of [
      'NO_OP',
      'SHIFT_NESYAN_SCHOOL',
      'ISSUE_CRISIS_FOREWARNING',
      'PROPOSE_CITY_PACT',
      'PROPOSE_EMERGENT_BUILDING',
      'PROPOSE_REACTIVE_JOB',
      'TRIGGER_ADVISOR_REPORT',
    ] as const) {
      expect(latinRegex.test(translateAiActionFa(action))).toBe(false);
    }

    expect(DEV_META_DIM_LABELS_FA).toHaveLength(16);
    for (const dimLabel of DEV_META_DIM_LABELS_FA) {
      expect(latinRegex.test(dimLabel)).toBe(false);
    }
  });

  it('7. statically verifies GamePage.tsx has ZERO static import of DevBrainInspectorModal and enforces DEV-only lazy loading + shortcuts', () => {
    const gamePagePath = resolve(process.cwd(), 'src/components/GamePage.tsx');
    const source = readFileSync(gamePagePath, 'utf8');

    // Must NOT contain any static import from DevBrainInspectorModal
    expect(/import\s+[\s\S]*?from\s+['"][^'"]*DevBrainInspectorModal['"]/.test(source)).toBe(false);

    // Must gate React.lazy behind import.meta.env.DEV
    expect(source).toMatch(
      /const\s+DevBrainInspectorModal\s*=\s*import\.meta\.env\.DEV\s*\?\s*React\.lazy\(/,
    );

    // Must gate JSX render behind import.meta.env.DEV
    expect(source).toContain(
      '{import.meta.env.DEV && DevBrainInspectorModal && isDevBrainInspectorOpen && (',
    );

    // Must register alternative shortcuts Ctrl+Shift+D and F9 alongside Ctrl+Shift+I
    expect(source).toContain("keyLower === 'i' || keyLower === 'd'");
    expect(source).toContain("event.key === 'F9'");
  });
});
