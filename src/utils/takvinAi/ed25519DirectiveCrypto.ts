/**
 * TakvinGenesisAI — Asymmetric Ed25519 Directive Signing & Verification
 *
 * Uses pure native Web Crypto (`globalThis.crypto.subtle`) with zero external dependencies.
 * - Client code ONLY verifies with a configurable `publicKeyBase64`.
 * - Private keys (`pkcs8`) are NEVER embedded in client bundles; key generation & signing
 *   exist exclusively for automated tests and studio/server-side administration tooling.
 * - Graceful degradation: invalid keys, malformed Base64, or older Android WebViews
 *   lacking Ed25519 WebCrypto support return `false` safely without throwing.
 */

import { canonicalStringify } from './prngAndSecurity';

export interface SignableDirectiveInput {
  readonly directiveId: string;
  readonly type: string;
  readonly issuedAtMs?: number;
  readonly expiresAtMs: number;
  readonly payload?: unknown;
  readonly value?: unknown;
  readonly targetRealmId?: string;
  readonly source?: string;
  readonly issuer?: string;
}

export interface Ed25519KeyPairBase64 {
  readonly publicKeyBase64: string;
  readonly privateKeyBase64: string;
}

const ED25519_ALGORITHM = 'Ed25519' as const;
const ED25519_SIGNATURE_BYTE_LENGTH = 64;
const BASE64_STANDARD_REGEX = /^[A-Za-z0-9+/]+={0,2}$/;

const utf8Encoder = new TextEncoder();

function getSubtleCrypto(): SubtleCrypto | null {
  try {
    const cryptoObj = globalThis.crypto;
    if (!cryptoObj || !cryptoObj.subtle) return null;
    return cryptoObj.subtle;
  } catch {
    return null;
  }
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(bytes.length, i + chunkSize));
    binary += String.fromCharCode(...chunk);
  }
  if (typeof globalThis.btoa === 'function') {
    return globalThis.btoa(binary);
  }
  const nodeBuffer = (globalThis as { Buffer?: { from: (b: Uint8Array) => { toString: (enc: string) => string } } }).Buffer;
  if (nodeBuffer) {
    return nodeBuffer.from(bytes).toString('base64');
  }
  throw new Error('Base64 encoding unavailable in this runtime.');
}

function base64ToUint8Strict(rawBase64: unknown): Uint8Array<ArrayBuffer> | null {
  if (typeof rawBase64 !== 'string') return null;
  const cleaned = rawBase64.trim();
  if (cleaned.length === 0 || cleaned.length % 4 !== 0) return null;
  if (!BASE64_STANDARD_REGEX.test(cleaned)) return null;

  try {
    if (typeof globalThis.atob === 'function') {
      const binary = globalThis.atob(cleaned);
      const out = new Uint8Array(new ArrayBuffer(binary.length));
      for (let i = 0; i < binary.length; i += 1) {
        out[i] = binary.charCodeAt(i);
      }
      return out;
    }
    const nodeBuffer = (globalThis as { Buffer?: { from: (s: string, enc: string) => Uint8Array } }).Buffer;
    if (nodeBuffer) {
      const decoded = nodeBuffer.from(cleaned, 'base64');
      const out = new Uint8Array(new ArrayBuffer(decoded.byteLength));
      out.set(decoded);
      return out;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Produces a deterministic, JSON-key-order-independent canonical representation:
 * `directiveId|type|targetRealmId|value|expiresAtMs|source`
 */
export function canonicalizeDirectiveForSigning(
  directive: SignableDirectiveInput,
): string {
  if (!directive || typeof directive !== 'object') {
    return '|||null|0|remote_signed';
  }

  const directiveId =
    typeof directive.directiveId === 'string' ? directive.directiveId.trim() : '';
  const type = typeof directive.type === 'string' ? directive.type.trim() : '';
  const targetRealmId =
    typeof directive.targetRealmId === 'string' ? directive.targetRealmId.trim() : '';

  const valuePart =
    directive.value !== undefined && directive.payload !== undefined
      ? canonicalStringify({ payload: directive.payload, value: directive.value })
      : directive.value !== undefined
        ? canonicalStringify(directive.value)
        : canonicalStringify(directive.payload ?? null);

  const expiresAtMs =
    typeof directive.expiresAtMs === 'number' && Number.isFinite(directive.expiresAtMs)
      ? String(directive.expiresAtMs)
      : '0';

  const source =
    typeof directive.source === 'string' && directive.source.trim().length > 0
      ? directive.source.trim()
      : typeof directive.issuer === 'string' && directive.issuer.trim().length > 0
        ? directive.issuer.trim()
        : 'remote_signed';

  return `${directiveId}|${type}|${targetRealmId}|${valuePart}|${expiresAtMs}|${source}`;
}

export function canonicalizeDirectiveBytes(
  directive: SignableDirectiveInput,
): Uint8Array<ArrayBuffer> {
  const canonical = canonicalizeDirectiveForSigning(directive);
  const encoded = utf8Encoder.encode(canonical);
  const copy = new Uint8Array(new ArrayBuffer(encoded.byteLength));
  copy.set(encoded);
  return copy;
}

/**
 * Studio/Server & Test helper ONLY: generates an asymmetric Ed25519 key pair
 * encoded as standard Base64 (`spki` public key, `pkcs8` private key).
 */
export async function generateEd25519KeyPair(): Promise<Ed25519KeyPairBase64> {
  const subtle = getSubtleCrypto();
  if (!subtle || typeof subtle.generateKey !== 'function') {
    throw new Error('WebCrypto subtle.generateKey(Ed25519) is not available.');
  }

  const keyPair = (await subtle.generateKey(ED25519_ALGORITHM, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;

  const spkiBuffer = await subtle.exportKey('spki', keyPair.publicKey);
  const pkcs8Buffer = await subtle.exportKey('pkcs8', keyPair.privateKey);

  return {
    publicKeyBase64: uint8ToBase64(new Uint8Array(spkiBuffer)),
    privateKeyBase64: uint8ToBase64(new Uint8Array(pkcs8Buffer)),
  };
}

/**
 * Studio/Server & Test helper ONLY: signs a canonicalized directive with a PKCS#8 Ed25519 private key.
 */
export async function signDirectiveEd25519(
  directiveWithoutSig: SignableDirectiveInput,
  privateKeyBase64: string,
): Promise<string> {
  const subtle = getSubtleCrypto();
  if (!subtle || typeof subtle.importKey !== 'function' || typeof subtle.sign !== 'function') {
    throw new Error('WebCrypto subtle.sign(Ed25519) is not available.');
  }

  const privBytes = base64ToUint8Strict(privateKeyBase64);
  if (!privBytes || privBytes.byteLength === 0) {
    throw new Error('Invalid Ed25519 privateKeyBase64.');
  }

  const privateKey = await subtle.importKey(
    'pkcs8',
    privBytes,
    ED25519_ALGORITHM,
    false,
    ['sign'],
  );

  const msgBytes = canonicalizeDirectiveBytes(directiveWithoutSig);
  const signatureBuffer = await subtle.sign(ED25519_ALGORITHM, privateKey, msgBytes);
  return uint8ToBase64(new Uint8Array(signatureBuffer));
}

/**
 * Client-safe asymmetric Ed25519 directive signature verifier.
 * Never throws: returns `false` on malformed Base64, invalid/empty keys, tampered fields,
 * or WebView runtimes lacking Ed25519 WebCrypto support (Graceful Degradation).
 */
export async function verifyDirectiveEd25519(
  directive: SignableDirectiveInput & { readonly signature?: unknown },
  publicKeyBase64: string,
): Promise<boolean> {
  try {
    if (!directive || typeof directive !== 'object') return false;
    if (typeof directive.signature !== 'string' || directive.signature.trim().length === 0) {
      return false;
    }

    const subtle = getSubtleCrypto();
    if (!subtle || typeof subtle.importKey !== 'function' || typeof subtle.verify !== 'function') {
      return false;
    }

    const pubBytes = base64ToUint8Strict(publicKeyBase64);
    if (!pubBytes || pubBytes.byteLength === 0) {
      return false;
    }

    const sigBytes = base64ToUint8Strict(directive.signature);
    if (!sigBytes || sigBytes.byteLength !== ED25519_SIGNATURE_BYTE_LENGTH) {
      return false;
    }

    const publicKey = await subtle.importKey(
      'spki',
      pubBytes,
      ED25519_ALGORITHM,
      false,
      ['verify'],
    );

    const msgBytes = canonicalizeDirectiveBytes(directive);
    const verified = await subtle.verify(ED25519_ALGORITHM, publicKey, sigBytes, msgBytes);
    return verified === true;
  } catch {
    return false;
  }
}
