/**
 * TakvinGenesisAI — Deterministic PRNG (Mulberry32), Anti-Poisoning Guards,
 * FNV-1a Checksums, and Offline Directive Signing/Verification.
 * Pure TypeScript, zero eval, zero async/Node/WebCrypto dependencies.
 */

import {
  AI_BRAIN_STORAGE_PREFIX,
  type AiDirective,
  type SerializedAiBrain,
} from './types';

/**
 * Local offline integrity key used only for deterministic checksum/signature
 * validation of future signed AI directives (not a cloud or API credential).
 */
const DEFAULT_LOCAL_INTEGRITY_KEY = 'takvin_local_genesis_directive_integrity_v1';

/**
 * Anti-poisoning shield: guarantees finite number clamped to [min, max].
 * Rejects NaN, Infinity, -Infinity, and non-numeric inputs safely.
 */
export function clampFinite(
  value: unknown,
  min: number,
  max: number,
  fallback?: number,
): number {
  const safeMin = Number.isFinite(min) ? min : 0;
  const safeMax = Number.isFinite(max) && max >= safeMin ? max : safeMin;
  const safeFallback =
    fallback !== undefined && Number.isFinite(fallback)
      ? Math.min(safeMax, Math.max(safeMin, fallback))
      : safeMin;

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return safeFallback;
  }
  if (value < safeMin) return safeMin;
  if (value > safeMax) return safeMax;
  return value;
}

export function sanitizeNonNegativeInt(
  value: unknown,
  max = 0x7fffffff,
  fallback = 0,
): number {
  const clamped = clampFinite(value, 0, max, fallback);
  return Math.floor(clamped);
}

/**
 * Deterministic PRNG based on Mulberry32.
 * Same seed always produces the exact same sequence across platforms.
 */
export class DeterministicPrng {
  private state: number;

  constructor(seed: number) {
    this.state = (Number.isFinite(seed) ? Math.floor(seed) : 1337) >>> 0;
  }

  /**
   * Advances state and returns an unsigned 32-bit integer.
   */
  public nextUint32(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  }

  /**
   * Returns a deterministic float in [0, 1).
   */
  public next(): number {
    return this.nextUint32() / 4294967296;
  }

  /**
   * Returns a deterministic float in [min, max).
   */
  public nextRange(min: number, max: number): number {
    const safeMin = Number.isFinite(min) ? min : 0;
    const safeMax = Number.isFinite(max) && max >= safeMin ? max : safeMin;
    if (safeMax === safeMin) return safeMin;
    return safeMin + (safeMax - safeMin) * this.next();
  }

  /**
   * Returns a deterministic integer in [minInclusive, maxExclusive).
   */
  public nextInt(minInclusive: number, maxExclusive: number): number {
    const safeMin = Math.floor(Number.isFinite(minInclusive) ? minInclusive : 0);
    const safeMax = Math.floor(
      Number.isFinite(maxExclusive) && maxExclusive > safeMin ? maxExclusive : safeMin + 1,
    );
    return safeMin + (this.nextUint32() % (safeMax - safeMin));
  }

  public getState(): number {
    return this.state >>> 0;
  }

  public setState(state: number): void {
    this.state = (Number.isFinite(state) ? Math.floor(state) : 0) >>> 0;
  }

  public clone(): DeterministicPrng {
    const copy = new DeterministicPrng(0);
    copy.setState(this.state);
    return copy;
  }
}

/**
 * 32-bit FNV-1a hash returning unsigned uint32.
 */
export function fnv1a32Uint(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * 32-bit FNV-1a hash formatted as fixed 8-char lowercase hexadecimal.
 */
export function fnv1a32(input: string): string {
  return fnv1a32Uint(input).toString(16).padStart(8, '0');
}

/**
 * Stronger dual-lane FNV-1a 64-bit digest (16 hex chars) for checksums/signatures.
 */
export function fnv1a64(input: string): string {
  const high = fnv1a32Uint(input);
  let low = 0x050c5d1f;
  for (let i = input.length - 1; i >= 0; i -= 1) {
    low ^= input.charCodeAt(i);
    low = Math.imul(low, 0x01000193);
  }
  return `${high.toString(16).padStart(8, '0')}${(low >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Deterministic JSON canonicalizer (sorts object keys recursively).
 */
export function canonicalStringify(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '0';
    return Object.is(value, -0) ? '0' : String(value);
  }
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) {
    const parts = new Array<string>(value.length);
    for (let i = 0; i < value.length; i += 1) {
      parts[i] = canonicalStringify(value[i]);
    }
    return `[${parts.join(',')}]`;
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record)
      .filter((k) => record[k] !== undefined)
      .sort();
    const parts: string[] = [];
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i];
      parts.push(`${JSON.stringify(k)}:${canonicalStringify(record[k])}`);
    }
    return `{${parts.join(',')}}`;
  }
  return 'null';
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Computes deterministic FNV-1a checksum over a serialized brain payload
 * (excluding the `checksum` property itself).
 */
export function computeBrainChecksum(
  brainWithoutChecksum: Omit<SerializedAiBrain, 'checksum'>,
): string {
  const canonical = canonicalStringify(brainWithoutChecksum);
  return fnv1a64(`takvin_brain_chk:${canonical}`);
}

/**
 * Computes a deterministic offline integrity signature for an AiDirective.
 */
export function signDirective(
  directiveWithoutSignature: Omit<AiDirective, 'signature'>,
  integrityKey: string = DEFAULT_LOCAL_INTEGRITY_KEY,
): string {
  const canonical = canonicalStringify({
    directiveId: directiveWithoutSignature.directiveId,
    type: directiveWithoutSignature.type,
    issuedAtMs: directiveWithoutSignature.issuedAtMs,
    expiresAtMs: directiveWithoutSignature.expiresAtMs,
    payload: directiveWithoutSignature.payload,
    issuer: directiveWithoutSignature.issuer ?? 'genesis_core',
  });
  const inner = fnv1a64(`${integrityKey}|inner|${canonical}`);
  return fnv1a64(`${integrityKey}|outer|${inner}|${canonical.length}`);
}

/**
 * Verifies an AiDirective's integrity signature using constant-time comparison.
 */
export function verifyDirectiveSignature(
  directive: AiDirective,
  integrityKey: string = DEFAULT_LOCAL_INTEGRITY_KEY,
): boolean {
  if (!directive || typeof directive.signature !== 'string' || directive.signature.length === 0) {
    return false;
  }
  const expected = signDirective(
    {
      directiveId: directive.directiveId,
      type: directive.type,
      issuedAtMs: directive.issuedAtMs,
      expiresAtMs: directive.expiresAtMs,
      payload: directive.payload,
      issuer: directive.issuer,
    },
    integrityKey,
  );
  return timingSafeEqualHex(directive.signature.toLowerCase(), expected.toLowerCase());
}

/**
 * Builds a deterministic saveId + realmId scoped localStorage key.
 */
export function buildAiBrainStorageKey(saveId: string, realmId: string): string {
  const safeSave = typeof saveId === 'string' && saveId.trim().length > 0 ? saveId.trim() : 'default';
  const safeRealm =
    typeof realmId === 'string' && realmId.trim().length > 0 ? realmId.trim() : 'home';
  return `${AI_BRAIN_STORAGE_PREFIX}${safeSave}_${safeRealm}`;
}

/**
 * Derives a deterministic 32-bit seed from saveId + realmId strings.
 */
export function deriveBrainSeed(saveId: string, realmId: string): number {
  const cleanSave = typeof saveId === 'string' ? saveId.trim() : 'default';
  const cleanRealm = typeof realmId === 'string' ? realmId.trim() : 'home';
  return fnv1a32Uint(`takvin_ai_seed_v1:${cleanSave}:${cleanRealm}`);
}
