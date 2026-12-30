import { initializeApp, setLogLevel as setAppLogLevel } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  indexedDBLocalPersistence,
  initializeAuth,
  type Auth,
} from 'firebase/auth';
import {
  getFirestore as getRealtimeFirestore,
  initializeFirestore as initializeRealtimeFirestore,
  setLogLevel as setRealtimeFirestoreLogLevel,
  type Firestore as RealtimeFirestore,
} from 'firebase/firestore';
import {
  getFirestore,
  setLogLevel as setFirestoreLogLevel,
  type Firestore,
} from 'firebase/firestore/lite';
import firebaseConfig from './firebase-applet-config.json';

// جلوگیری از چاپ خطاهای داخلی شبکه (RPC_ERROR HTTP error has no status) در کنسول مرورگر هنگام اختلال موقت اینترنت
setAppLogLevel('silent');
setFirestoreLogLevel('silent');
setRealtimeFirestoreLogLevel('silent');

const app = initializeApp(firebaseConfig);

/**
 * استفاده از کلاینت سبک REST-محور Firestore (firebase/firestore/lite)
 * تا بدون نیاز به کانال‌های طولانی WebChannel و خطای تایم‌اوت ۱۰ ثانیه‌ای،
 * تمامی خواندن‌ها و نوشتن‌ها مستقیماً از طریق HTTPS پایدار انجام شوند.
 */
export const db: Firestore = getFirestore(app, firebaseConfig.firestoreDatabaseId);

/**
 * مقداردهی احراز هویت بدون پیش‌بارگذاری خودکار iframe پاپ‌آپ در هنگام شروع برنامه
 * تا در مرورگرهای موبایل/سافاری یا هنگام اختلال شبکه، خطای auth/network-request-failed
 * در زمان بارگذاری صفحه رخ ندهد. resolver تنها هنگام کلیک کاربر روی ورود با گوگل ارسال می‌شود.
 */
function createAuth(): Auth {
  try {
    return initializeAuth(app, {
      persistence: [
        indexedDBLocalPersistence,
        browserLocalPersistence,
        browserSessionPersistence,
      ],
      popupRedirectResolver: undefined,
    });
  } catch {
    return getAuth(app);
  }
}

export const auth: Auth = createAuth();

if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason as { code?: unknown; name?: unknown } | null | undefined;
    if (
      reason &&
      reason.name === 'FirebaseError' &&
      reason.code === 'auth/network-request-failed'
    ) {
      event.preventDefault();
    }
  });
}

function createRealtimeDb(): RealtimeFirestore {
  try {
    return initializeRealtimeFirestore(
      app,
      { experimentalAutoDetectLongPolling: true },
      firebaseConfig.firestoreDatabaseId,
    );
  } catch {
    return getRealtimeFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const realtimeDb: RealtimeFirestore = createRealtimeDb();

const NETWORK_COOLDOWN_MS = 60 * 1000;
const QUOTA_COOLDOWN_MS = 30 * 60 * 1000;
const QUOTA_COOLDOWN_STORAGE_KEY = 'takvin_firestore_quota_until_ms';

let unreachableUntilMs = 0;
let quotaExceededUntilMs = readStoredQuotaCooldown();

function readStoredQuotaCooldown(): number {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(QUOTA_COOLDOWN_STORAGE_KEY);
      if (raw) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed > Date.now()) {
          return parsed;
        }
        window.localStorage.removeItem(QUOTA_COOLDOWN_STORAGE_KEY);
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return 0;
}

function persistQuotaCooldown(untilMs: number): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (untilMs > Date.now()) {
        window.localStorage.setItem(QUOTA_COOLDOWN_STORAGE_KEY, String(untilMs));
      } else {
        window.localStorage.removeItem(QUOTA_COOLDOWN_STORAGE_KEY);
      }
    }
  } catch {
    // Ignore storage access errors
  }
}

export function isFirestoreNetworkAvailable(): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  return Date.now() >= unreachableUntilMs;
}

export function isFirestoreQuotaAvailable(): boolean {
  if (quotaExceededUntilMs > 0 && Date.now() >= quotaExceededUntilMs) {
    quotaExceededUntilMs = 0;
    persistQuotaCooldown(0);
  }
  return Date.now() >= quotaExceededUntilMs;
}

export type FirestoreAvailabilityState =
  | 'available'
  | 'offline'
  | 'network_cooldown'
  | 'quota_exceeded';

export function isFirestoreWriteAvailable(): boolean {
  return isFirestoreNetworkAvailable() && isFirestoreQuotaAvailable();
}

export function getFirestoreAvailabilityState(): FirestoreAvailabilityState {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'offline';
  }
  if (!isFirestoreQuotaAvailable()) {
    return 'quota_exceeded';
  }
  if (Date.now() < unreachableUntilMs) {
    return 'network_cooldown';
  }
  return 'available';
}

export function clearFirestoreNetworkCooldown(): void {
  unreachableUntilMs = 0;
}

export function markFirestoreNetworkFailure(): void {
  unreachableUntilMs = Date.now() + NETWORK_COOLDOWN_MS;
}

export function markFirestoreNetworkSuccess(): void {
  unreachableUntilMs = 0;
}

export function markFirestoreQuotaExceeded(): void {
  quotaExceededUntilMs = Date.now() + QUOTA_COOLDOWN_MS;
  persistQuotaCooldown(quotaExceededUntilMs);
}

export function markFirestoreQuotaRecovered(): void {
  if (quotaExceededUntilMs !== 0) {
    quotaExceededUntilMs = 0;
    persistQuotaCooldown(0);
  }
}

export async function testFirestoreConnection(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    markFirestoreNetworkFailure();
    return false;
  }

  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId,
  )}/databases/${encodeURIComponent(
    firebaseConfig.firestoreDatabaseId,
  )}/documents/test/connection?key=${encodeURIComponent(firebaseConfig.apiKey)}`;

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6000);
    const response = await fetch(endpoint, {
      method: 'GET',
      signal: controller.signal,
    });
    window.clearTimeout(timer);

    // HTTP 403/404 برای مسیر محافظت‌شده تست، یعنی ارتباط با سرور فایراستور برقرار است
    if (response.status === 404) {
      const bodyText = await response.text().catch(() => '');
      if (bodyText.includes('database') && bodyText.includes('does not exist')) {
        markFirestoreNetworkFailure();
        return false;
      }
    }
    markFirestoreNetworkSuccess();
    return true;
  } catch {
    markFirestoreNetworkFailure();
    return false;
  }
}

// جلوگیری از اثر Thundering Herd در مقیاس ۱٬۰۰۰+ کاربر: تست اتصال فقط به‌صورت تنبل هنگام عملیات ابری انجام می‌شود.

export default app;
