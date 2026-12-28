import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  TAKVIN_REDUCED_MOTION_KEY,
  REDUCED_MOTION_CHANGE_EVENT,
  resolveEffectiveReducedMotion,
  resolveStoredReducedMotionOverride,
  persistReducedMotionPreference,
  readEffectiveReducedMotion,
  clearTemporaryAppCaches,
} from '../reducedMotionAndCacheUtils';
import { buildWorldQuickAccessSummary } from '../progressiveUnlockEngine';
import {
  PRIVACY_POLICY_SECTIONS,
  PRIVACY_POLICY_SUPPORT_EMAIL,
} from '../../components/PrivacyPolicyContent';
import type { OwnedPlanetState } from '../../types/game';

interface MockStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
  key: (index: number) => string | null;
  clear: () => void;
  readonly length: number;
  _dump: () => Record<string, string>;
}

function createMockStorage(): MockStorage {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    key: (index: number) => {
      const keys = Array.from(store.keys());
      return keys[index] ?? null;
    },
    clear: () => {
      store.clear();
    },
    get length() {
      return store.size;
    },
    _dump: () => Object.fromEntries(store.entries()),
  };
}

describe('settingsPreferencesAndPrivacy', () => {
  const originalWindow = (globalThis as { window?: unknown }).window;
  const originalDocument = (globalThis as { document?: unknown }).document;
  let mockLocalStorage: MockStorage;
  let mockSessionStorage: MockStorage;
  let systemPrefersReducedMotion = false;
  let dispatchedEvents: Array<{ type: string; detail: unknown }> = [];
  let attrs = new Map<string, string>();

  beforeEach(() => {
    mockLocalStorage = createMockStorage();
    mockSessionStorage = createMockStorage();
    systemPrefersReducedMotion = false;
    dispatchedEvents = [];
    attrs = new Map<string, string>();

    const mockWindow = {
      localStorage: mockLocalStorage,
      sessionStorage: mockSessionStorage,
      matchMedia: (query: string) => ({
        matches:
          query.includes('prefers-reduced-motion: reduce') && systemPrefersReducedMotion,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
      }),
      dispatchEvent: (event: Event) => {
        const custom = event as CustomEvent;
        dispatchedEvents.push({ type: custom.type, detail: custom.detail });
        return true;
      },
    };

    const mockDocument = {
      documentElement: {
        setAttribute: (name: string, value: string) => {
          attrs.set(name, value);
        },
        removeAttribute: (name: string) => {
          attrs.delete(name);
        },
        getAttribute: (name: string) => attrs.get(name) ?? null,
      },
    };

    Object.defineProperty(globalThis, 'window', {
      value: mockWindow,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'document', {
      value: mockDocument,
      configurable: true,
      writable: true,
    });
  });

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
    if (originalDocument === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      Object.defineProperty(globalThis, 'document', {
        value: originalDocument,
        configurable: true,
        writable: true,
      });
    }
  });

  describe('reducedMotion priority & persistence', () => {
    it('gives manual override priority over system prefers-reduced-motion', () => {
      expect(resolveEffectiveReducedMotion(true, false)).toBe(true);
      expect(resolveEffectiveReducedMotion(false, true)).toBe(false);
      expect(resolveEffectiveReducedMotion(null, true)).toBe(true);
      expect(resolveEffectiveReducedMotion(null, false)).toBe(false);
      expect(resolveEffectiveReducedMotion(undefined, true)).toBe(true);
      expect(resolveEffectiveReducedMotion(undefined, false)).toBe(false);
    });

    it('persists manual preference, updates DOM flag, and dispatches change event', () => {
      systemPrefersReducedMotion = false;
      expect(readEffectiveReducedMotion()).toBe(false);

      const enabledEffective = persistReducedMotionPreference(true);
      expect(enabledEffective).toBe(true);
      expect(mockLocalStorage.getItem(TAKVIN_REDUCED_MOTION_KEY)).toBe('1');
      expect(resolveStoredReducedMotionOverride()).toBe(true);
      expect(readEffectiveReducedMotion()).toBe(true);
      expect(attrs.get('data-reduced-motion')).toBe('on');
      expect(dispatchedEvents.at(-1)?.type).toBe(REDUCED_MOTION_CHANGE_EVENT);

      // Even when system switches to reduce, manual "false" wins
      systemPrefersReducedMotion = true;
      const disabledEffective = persistReducedMotionPreference(false);
      expect(disabledEffective).toBe(false);
      expect(mockLocalStorage.getItem(TAKVIN_REDUCED_MOTION_KEY)).toBe('0');
      expect(resolveStoredReducedMotionOverride()).toBe(false);
      expect(readEffectiveReducedMotion()).toBe(false);
      expect(attrs.has('data-reduced-motion')).toBe(false);

      // Clearing manual override falls back to system preference
      const resetEffective = persistReducedMotionPreference(null);
      expect(resetEffective).toBe(true);
      expect(mockLocalStorage.getItem(TAKVIN_REDUCED_MOTION_KEY)).toBeNull();
      expect(resolveStoredReducedMotionOverride()).toBeNull();
      expect(readEffectiveReducedMotion()).toBe(true);
      expect(attrs.get('data-reduced-motion')).toBe('on');
    });

    it('ignores malformed stored values and reads valid boolean strings', () => {
      mockLocalStorage.setItem(TAKVIN_REDUCED_MOTION_KEY, 'invalid_value');
      expect(resolveStoredReducedMotionOverride()).toBeNull();

      mockLocalStorage.setItem(TAKVIN_REDUCED_MOTION_KEY, 'true');
      expect(resolveStoredReducedMotionOverride()).toBe(true);

      mockLocalStorage.setItem(TAKVIN_REDUCED_MOTION_KEY, 'false');
      expect(resolveStoredReducedMotionOverride()).toBe(false);
    });
  });

  describe('clearTemporaryAppCaches', () => {
    it('removes temporary caches without touching primary saves or preferences', () => {
      const protectedEntries: Record<string, string> = {
        takvin_save_cache_save1: '{"schemaVersion":2}',
        takvin_save_cache_backup_save1: '{"schemaVersion":2}',
        takvin_planets_cache_u1: '[]',
        takvin_local_guest_id: 'local_guest_abc',
        takvin_spotlight_tutorial_save1: '{"step":2}',
        takvin_tutorial_done_save1: '1',
        takvin_graphics_quality: 'balanced',
        takvin_reduced_motion: '1',
        takvin_app_language: 'fa',
        takvin_audio_settings: '{"muted":false}',
        takvin_shop_owned: '["skin_1"]',
      };

      const temporaryEntries: Record<string, string> = {
        takvin_tmp_render_list: 'x',
        takvin_temp_portrait: 'y',
        takvin_perf_snapshot: 'z',
        takvin_preview_thumb: 'w',
        takvin_ui_cache_panel: 'u',
        takvin_http_cache_catalog: 'h',
        takvin_diag_tmp_log: 'd',
        custom_panel_temp_cache: 'c',
        scene_shader_tmp: 's',
        toast_queue_transient: 't',
      };

      for (const [k, v] of Object.entries({ ...protectedEntries, ...temporaryEntries })) {
        mockLocalStorage.setItem(k, v);
      }

      mockSessionStorage.setItem('takvin_transient_banner', '1');
      mockSessionStorage.setItem('takvin_save_cache_session_guard', 'keep');
      mockSessionStorage.setItem('unrelated_session_key', 'keep');

      const result = clearTemporaryAppCaches();

      expect(Number.isFinite(result.removedKeys)).toBe(true);
      expect(Number.isFinite(result.removedCacheEntries)).toBe(true);
      expect(result.removedKeys).toBe(Object.keys(temporaryEntries).length);
      expect(result.removedCacheEntries).toBe(1);
      expect(result.messageFa).toContain('پاک‌سازی شد');

      for (const [k, v] of Object.entries(protectedEntries)) {
        expect(mockLocalStorage.getItem(k)).toBe(v);
      }
      for (const k of Object.keys(temporaryEntries)) {
        expect(mockLocalStorage.getItem(k)).toBeNull();
      }

      expect(mockSessionStorage.getItem('takvin_transient_banner')).toBeNull();
      expect(mockSessionStorage.getItem('takvin_save_cache_session_guard')).toBe('keep');
      expect(mockSessionStorage.getItem('unrelated_session_key')).toBe('keep');

      // Second run reports clean state deterministically
      const second = clearTemporaryAppCaches();
      expect(second.removedKeys).toBe(0);
      expect(second.removedCacheEntries).toBe(0);
      expect(second.messageFa).toContain('تمیز است');
    });
  });

  describe('buildWorldQuickAccessSummary', () => {
    it('returns valid summary fields including mainHouseLevel, population, and buildingsCount', () => {
      const homePlanet = {
        id: 'home_planet',
        name: 'ایران‌شهر',
        seedId: 'seed_iran',
        isHome: true,
        era: 3,
      } as OwnedPlanetState;

      const summary = buildWorldQuickAccessSummary(
        {
          id: 'save_123',
          playerLevel: 5,
          activePlanetId: 'home_planet',
          ownedPlanets: { home_planet: homePlanet },
          houseUpgradeLevel: 4,
          villagePlots: [{}, {}, {}],
          planet: {
            name: 'ایران‌شهر',
            seedId: 'seed_iran',
            era: 3,
            resources: { population: 1240 },
          } as never,
        },
        {
          syncLabel: 'همگام‌سازی‌شده',
          resolveSeedTitle: (id) => (id === 'seed_iran' ? 'دانه ایران‌شهر' : id),
        },
      );

      expect(summary.saveId).toBe('save_123');
      expect(summary.planetName).toBe('ایران‌شهر');
      expect(summary.seedTitleFa).toBe('دانه ایران‌شهر');
      expect(summary.playerLevel).toBe(5);
      expect(summary.era).toBe(3);
      expect(summary.mainHouseLevel).toBe(4);
      expect(summary.population).toBe(1240);
      expect(summary.buildingsCount).toBe(3);
      expect(summary.totalWorldsCount).toBe(1);
      expect(summary.syncLabel).toBe('همگام‌سازی‌شده');
    });

    it('guards against NaN, Infinity, negative numbers, and missing fields', () => {
      const summary = buildWorldQuickAccessSummary(
        {
          id: '   ',
          playerLevel: Number.NaN,
          activePlanetId: '',
          ownedPlanets: {},
          houseUpgradeLevel: Number.POSITIVE_INFINITY,
          planet: {
            name: '',
            seedId: '',
            era: -5,
            resources: { population: -999 },
          } as never,
        },
        {
          mainHouseLevel: Number.NaN,
          population: Number.POSITIVE_INFINITY,
          buildingsCount: -7,
        },
      );

      expect(summary.saveId).toBe('default');
      expect(summary.playerLevel).toBe(1);
      expect(summary.era).toBe(1);
      expect(summary.mainHouseLevel).toBe(1);
      expect(summary.population).toBe(0);
      expect(summary.buildingsCount).toBe(0);
      expect(Number.isFinite(summary.playerLevel)).toBe(true);
      expect(Number.isFinite(summary.era)).toBe(true);
      expect(Number.isFinite(summary.mainHouseLevel ?? NaN)).toBe(true);
      expect(Number.isFinite(summary.population ?? NaN)).toBe(true);
      expect(Number.isFinite(summary.buildingsCount ?? NaN)).toBe(true);
      expect(summary.ownedPlanets.length).toBe(1);
    });
  });

  describe('PRIVACY_POLICY_SECTIONS', () => {
    it('contains all 5 required CafeBazaar compliance sections and support email', () => {
      const ids = PRIVACY_POLICY_SECTIONS.map((s) => s.id);
      expect(ids).toEqual([
        'local_offline',
        'optional_cloud',
        'no_data_sale',
        'user_control',
        'support',
      ]);
      expect(PRIVACY_POLICY_SUPPORT_EMAIL).toContain('@');
      for (const section of PRIVACY_POLICY_SECTIONS) {
        expect(section.titleFa.trim().length).toBeGreaterThan(0);
        expect(section.bodyFa.trim().length).toBeGreaterThan(10);
        expect(section.titleEn.trim().length).toBeGreaterThan(0);
        expect(section.bodyEn.trim().length).toBeGreaterThan(10);
      }
      const supportSection = PRIVACY_POLICY_SECTIONS.find((s) => s.id === 'support');
      expect(supportSection?.bodyFa).toContain(PRIVACY_POLICY_SUPPORT_EMAIL);
    });
  });
});
