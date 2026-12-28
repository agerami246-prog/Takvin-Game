import { afterEach, describe, expect, it } from 'vitest';
import {
  isCapacitorNativeApp,
  mapFirebaseAuthErrorToFa,
  validateEmailPasswordInput,
} from '../apkAuthModeHelper';

describe('apkAuthModeHelper', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      Object.defineProperty(globalThis, 'window', {
        value: originalWindow,
        configurable: true,
        writable: true,
      });
    }
  });

  describe('isCapacitorNativeApp', () => {
    it('returns false in headless/SSR environments when window is undefined', () => {
      delete (globalThis as { window?: unknown }).window;
      expect(isCapacitorNativeApp()).toBe(false);
    });

    it('returns false in standard web browsers without Capacitor native bridge', () => {
      Object.defineProperty(globalThis, 'window', {
        value: {},
        configurable: true,
        writable: true,
      });
      expect(isCapacitorNativeApp()).toBe(false);

      Object.defineProperty(globalThis, 'window', {
        value: {
          Capacitor: {
            isNativePlatform: () => false,
          },
        },
        configurable: true,
        writable: true,
      });
      expect(isCapacitorNativeApp()).toBe(false);
    });

    it('returns true when window.Capacitor.isNativePlatform() returns true', () => {
      Object.defineProperty(globalThis, 'window', {
        value: {
          Capacitor: {
            isNativePlatform: () => true,
          },
        },
        configurable: true,
        writable: true,
      });
      expect(isCapacitorNativeApp()).toBe(true);
    });

    it('fails safely and returns false if Capacitor.isNativePlatform throws', () => {
      Object.defineProperty(globalThis, 'window', {
        value: {
          Capacitor: {
            isNativePlatform: () => {
              throw new Error('bridge unavailable');
            },
          },
        },
        configurable: true,
        writable: true,
      });
      expect(isCapacitorNativeApp()).toBe(false);
    });
  });

  describe('validateEmailPasswordInput', () => {
    it('accepts valid trimmed email and 6+ char password in login and register modes', () => {
      expect(validateEmailPasswordInput('  player@takvin.ir  ', 'secret123', 'login')).toEqual({
        ok: true,
        errorFa: null,
      });
      expect(validateEmailPasswordInput('user.name+1@gmail.com', '123456', 'register')).toEqual({
        ok: true,
        errorFa: null,
      });
    });

    it('rejects empty or malformed email addresses with clear Persian messages', () => {
      const emptyResult = validateEmailPasswordInput('   ', '123456', 'login');
      expect(emptyResult.ok).toBe(false);
      expect(emptyResult.errorFa).toBeTruthy();

      const badFormat1 = validateEmailPasswordInput('not-an-email', '123456', 'register');
      expect(badFormat1.ok).toBe(false);
      expect(badFormat1.errorFa).toBeTruthy();

      const badFormat2 = validateEmailPasswordInput('user@domain', '123456', 'login');
      expect(badFormat2.ok).toBe(false);
      expect(badFormat2.errorFa).toBeTruthy();
    });

    it('rejects empty, short (< 6 chars), or whitespace-only register passwords', () => {
      const emptyPwd = validateEmailPasswordInput('player@takvin.ir', '', 'login');
      expect(emptyPwd.ok).toBe(false);
      expect(emptyPwd.errorFa).toBeTruthy();

      const shortLogin = validateEmailPasswordInput('player@takvin.ir', '12345', 'login');
      expect(shortLogin.ok).toBe(false);
      expect(shortLogin.errorFa).toContain('۶');

      const shortRegister = validateEmailPasswordInput('player@takvin.ir', 'abc', 'register');
      expect(shortRegister.ok).toBe(false);
      expect(shortRegister.errorFa).toContain('۶');

      const spacesRegister = validateEmailPasswordInput('player@takvin.ir', '      ', 'register');
      expect(spacesRegister.ok).toBe(false);
      expect(spacesRegister.errorFa).toBeTruthy();
    });
  });

  describe('mapFirebaseAuthErrorToFa', () => {
    it('maps all common Firebase Auth error codes to concise Persian messages', () => {
      const codes = [
        'auth/invalid-email',
        'auth/user-not-found',
        'auth/wrong-password',
        'auth/invalid-credential',
        'auth/email-already-in-use',
        'auth/weak-password',
        'auth/too-many-requests',
        'auth/network-request-failed',
        'auth/operation-not-allowed',
      ];

      const mappedMessages = codes.map((code) => mapFirebaseAuthErrorToFa(code));
      for (const msg of mappedMessages) {
        expect(typeof msg).toBe('string');
        expect(msg.trim().length).toBeGreaterThan(5);
        expect(/[\u0600-\u06FF]/.test(msg)).toBe(true);
      }

      expect(new Set(mappedMessages).size).toBe(codes.length);
    });

    it('handles unknown, null, undefined, and empty error codes safely', () => {
      const fallbackNull = mapFirebaseAuthErrorToFa(null);
      const fallbackUndef = mapFirebaseAuthErrorToFa(undefined);
      const fallbackEmpty = mapFirebaseAuthErrorToFa('   ');
      const fallbackUnknown = mapFirebaseAuthErrorToFa('auth/some-unknown-code');

      for (const msg of [fallbackNull, fallbackUndef, fallbackEmpty, fallbackUnknown]) {
        expect(typeof msg).toBe('string');
        expect(msg.trim().length).toBeGreaterThan(5);
        expect(/[\u0600-\u06FF]/.test(msg)).toBe(true);
      }
    });
  });
});
