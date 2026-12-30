/**
 * لایه ذخیره‌سازی پایدار راهنمای بصری (فاز ۹ از نقشه‌راه ۷ — فاز ۲۲۹ کل)
 *
 * دارای schemaVersion: 2، جداسازی کامل saveId، و fallback امن در حافظه برای محیط تست/SSR.
 */

import type { VisualOnboardingStepId } from './visualStepGraphEngine';

export const VISUAL_ONBOARDING_STORAGE_PREFIX = 'takvin_visual_onboarding_v2_' as const;
export const VISUAL_ONBOARDING_SCHEMA_VERSION = 2 as const;

export interface VisualOnboardingRecord {
  readonly schemaVersion: typeof VISUAL_ONBOARDING_SCHEMA_VERSION;
  readonly saveId: string;
  readonly completedStepIds: VisualOnboardingStepId[];
  readonly dismissedPermanently: boolean;
  readonly aiNudgeMuted: boolean;
  readonly visitedLandmarksCount: number;
  readonly updatedAtIso: string;
}

const memoryFallbackStore = new Map<string, string>();

function getStorageKey(saveId: string): string {
  const safeId = (saveId || 'default').trim() || 'default';
  return `${VISUAL_ONBOARDING_STORAGE_PREFIX}${safeId}`;
}

function safeReadItem(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
  } catch {
    // fallback
  }
  return memoryFallbackStore.get(key) ?? null;
}

function safeWriteItem(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
      return;
    }
  } catch {
    // fallback
  }
  memoryFallbackStore.set(key, value);
}

export function createDefaultVisualOnboardingRecord(
  saveId: string,
): VisualOnboardingRecord {
  return {
    schemaVersion: VISUAL_ONBOARDING_SCHEMA_VERSION,
    saveId: (saveId || 'default').trim() || 'default',
    completedStepIds: [],
    dismissedPermanently: false,
    aiNudgeMuted: false,
    visitedLandmarksCount: 0,
    updatedAtIso: new Date().toISOString(),
  };
}

export function loadVisualOnboardingRecord(
  saveId: string,
): VisualOnboardingRecord {
  const key = getStorageKey(saveId);
  const raw = safeReadItem(key);
  if (!raw) {
    return createDefaultVisualOnboardingRecord(saveId);
  }
  try {
    const parsed = JSON.parse(raw) as Partial<VisualOnboardingRecord>;
    if (
      parsed &&
      parsed.schemaVersion === VISUAL_ONBOARDING_SCHEMA_VERSION &&
      Array.isArray(parsed.completedStepIds)
    ) {
      return {
        schemaVersion: VISUAL_ONBOARDING_SCHEMA_VERSION,
        saveId: (saveId || 'default').trim() || 'default',
        completedStepIds: parsed.completedStepIds.filter(
          (id): id is VisualOnboardingStepId => typeof id === 'string',
        ),
        dismissedPermanently: Boolean(parsed.dismissedPermanently),
        aiNudgeMuted: Boolean(parsed.aiNudgeMuted),
        visitedLandmarksCount:
          typeof parsed.visitedLandmarksCount === 'number' &&
          Number.isFinite(parsed.visitedLandmarksCount)
            ? Math.max(0, Math.floor(parsed.visitedLandmarksCount))
            : 0,
        updatedAtIso:
          typeof parsed.updatedAtIso === 'string'
            ? parsed.updatedAtIso
            : new Date().toISOString(),
      };
    }
  } catch {
    // corrupted record -> reset safely
  }
  return createDefaultVisualOnboardingRecord(saveId);
}

export function saveVisualOnboardingRecord(
  record: VisualOnboardingRecord,
): VisualOnboardingRecord {
  const normalized: VisualOnboardingRecord = {
    ...record,
    schemaVersion: VISUAL_ONBOARDING_SCHEMA_VERSION,
    updatedAtIso: new Date().toISOString(),
  };
  safeWriteItem(getStorageKey(normalized.saveId), JSON.stringify(normalized));
  return normalized;
}

export function resetVisualOnboardingMemoryStoreForTests(): void {
  memoryFallbackStore.clear();
}
