/**
 * TakvinGenesisAI — Fixed-Capacity Dev-Only Trace Ring Buffer
 *
 * - Strictly pure TypeScript, SSR-safe, zero eval, zero DOM/WebGL dependencies.
 * - Pre-allocated fixed ring of 40 structural event slots (NO Persian strings inside core).
 * - Every numeric field is guarded with `clampFinite` so NaN/Infinity never enter trace state.
 * - Only instantiated when `devTraceEnabled === true` (zero allocation when disabled / in production).
 */

import { clampFinite, sanitizeNonNegativeInt } from './prngAndSecurity';

export const MAX_DEV_TRACE_EVENTS = 40 as const;

export type DevTraceCategory =
  | 'core_crisis'
  | 'climate'
  | 'diplomacy'
  | 'chronicle'
  | 'fauna_weapons'
  | 'workshop';

export const DEV_TRACE_CATEGORIES: readonly DevTraceCategory[] = Object.freeze([
  'core_crisis',
  'climate',
  'diplomacy',
  'chronicle',
  'fauna_weapons',
  'workshop',
]);

export interface DevTraceEventInput {
  readonly category: DevTraceCategory;
  readonly eventKey: string;
  readonly reasonKey: string;
  readonly tickIndex: number;
  readonly timestampMs: number;
  readonly numericMeta?: Readonly<Record<string, number>>;
}

export interface DevTraceEvent {
  readonly seq: number;
  readonly category: DevTraceCategory;
  readonly eventKey: string;
  readonly reasonKey: string;
  readonly tickIndex: number;
  readonly timestampMs: number;
  readonly numericMeta?: Readonly<Record<string, number>>;
}

interface InternalTraceSlot {
  seq: number;
  category: DevTraceCategory;
  eventKey: string;
  reasonKey: string;
  tickIndex: number;
  timestampMs: number;
  metaKeys: string[];
  metaValues: number[];
  metaCount: number;
}

const VALID_CATEGORIES: ReadonlySet<string> = new Set<DevTraceCategory>(DEV_TRACE_CATEGORIES);
const MAX_META_KEYS_PER_EVENT = 6 as const;
const MAX_META_ABS_VALUE = 1_000_000_000 as const;

function sanitizeCategory(value: unknown): DevTraceCategory {
  if (typeof value === 'string' && VALID_CATEGORIES.has(value)) {
    return value as DevTraceCategory;
  }
  return 'core_crisis';
}

function sanitizeKey(value: unknown, fallback: string): string {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.length > 0 && trimmed.length <= 64) {
      return trimmed;
    }
  }
  return fallback;
}

function createEmptySlot(): InternalTraceSlot {
  return {
    seq: 0,
    category: 'core_crisis',
    eventKey: 'unknown_event',
    reasonKey: 'none',
    tickIndex: 0,
    timestampMs: 0,
    metaKeys: new Array<string>(MAX_META_KEYS_PER_EVENT).fill(''),
    metaValues: new Array<number>(MAX_META_KEYS_PER_EVENT).fill(0),
    metaCount: 0,
  };
}

/**
 * Deterministic fixed-capacity ring buffer for structural AI decision tracing.
 * Retains strictly the newest `MAX_DEV_TRACE_EVENTS` (40) events.
 */
export class DevTraceRingBuffer {
  public readonly capacity: number;
  private readonly slots: InternalTraceSlot[];
  private writeIndex = 0;
  private count = 0;
  private nextSeq = 1;

  constructor(capacity: number = MAX_DEV_TRACE_EVENTS) {
    const safeCap = Math.floor(clampFinite(capacity, 1, MAX_DEV_TRACE_EVENTS, MAX_DEV_TRACE_EVENTS));
    this.capacity = safeCap;
    this.slots = new Array<InternalTraceSlot>(safeCap);
    for (let i = 0; i < safeCap; i += 1) {
      this.slots[i] = createEmptySlot();
    }
  }

  public get size(): number {
    return this.count;
  }

  public push(event: DevTraceEventInput): void {
    const slot = this.slots[this.writeIndex];
    slot.seq = this.nextSeq;
    this.nextSeq += 1;
    slot.category = sanitizeCategory(event?.category);
    slot.eventKey = sanitizeKey(event?.eventKey, 'unknown_event');
    slot.reasonKey = sanitizeKey(event?.reasonKey, 'none');
    slot.tickIndex = sanitizeNonNegativeInt(event?.tickIndex, Number.MAX_SAFE_INTEGER, 0);
    slot.timestampMs = sanitizeNonNegativeInt(event?.timestampMs, Number.MAX_SAFE_INTEGER, 0);

    let metaCount = 0;
    const rawMeta = event?.numericMeta;
    if (rawMeta && typeof rawMeta === 'object') {
      const keys = Object.keys(rawMeta);
      for (let i = 0; i < keys.length && metaCount < MAX_META_KEYS_PER_EVENT; i += 1) {
        const k = keys[i];
        if (!k || k.length > 48) continue;
        const clamped = clampFinite(rawMeta[k], -MAX_META_ABS_VALUE, MAX_META_ABS_VALUE, 0);
        const rounded = Math.round(clamped * 1000) / 1000;
        slot.metaKeys[metaCount] = k;
        slot.metaValues[metaCount] = rounded;
        metaCount += 1;
      }
    }
    slot.metaCount = metaCount;

    this.writeIndex = (this.writeIndex + 1) % this.capacity;
    if (this.count < this.capacity) {
      this.count += 1;
    }
  }

  /**
   * Returns a defensive immutable snapshot ordered strictly from newest to oldest.
   */
  public getOrderedSnapshot(): DevTraceEvent[] {
    if (this.count === 0) return [];
    const out = new Array<DevTraceEvent>(this.count);
    for (let i = 0; i < this.count; i += 1) {
      const idx = (this.writeIndex - 1 - i + this.capacity) % this.capacity;
      const slot = this.slots[idx];
      let numericMeta: Record<string, number> | undefined;
      if (slot.metaCount > 0) {
        numericMeta = {};
        for (let m = 0; m < slot.metaCount; m += 1) {
          numericMeta[slot.metaKeys[m]] = slot.metaValues[m];
        }
      }
      out[i] = numericMeta
        ? {
            seq: slot.seq,
            category: slot.category,
            eventKey: slot.eventKey,
            reasonKey: slot.reasonKey,
            tickIndex: slot.tickIndex,
            timestampMs: slot.timestampMs,
            numericMeta,
          }
        : {
            seq: slot.seq,
            category: slot.category,
            eventKey: slot.eventKey,
            reasonKey: slot.reasonKey,
            tickIndex: slot.tickIndex,
            timestampMs: slot.timestampMs,
          };
    }
    return out;
  }

  public clear(): void {
    this.writeIndex = 0;
    this.count = 0;
    for (let i = 0; i < this.capacity; i += 1) {
      const slot = this.slots[i];
      slot.seq = 0;
      slot.metaCount = 0;
    }
  }
}
