/**
 * Pure, SSR/test-safe helpers for Capacitor Android APK authentication mode,
 * email/password validation, and Persian Firebase Auth error mapping.
 * Zero side effects on import; no hard dependency on @capacitor/core.
 */

export type EmailPasswordAuthMode = 'login' | 'register';

export interface EmailPasswordValidationResult {
  ok: boolean;
  errorFa: string | null;
}

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MIN_PASSWORD_LENGTH = 6;
const MAX_EMAIL_LENGTH = 254;

const FIREBASE_AUTH_ERROR_MESSAGES_FA: Readonly<Record<string, string>> = {
  'auth/invalid-email': 'آدرس ایمیل واردشده معتبر نیست.',
  'auth/user-not-found': 'حساب کاربری با این ایمیل پیدا نشد.',
  'auth/wrong-password': 'رمز عبور واردشده نادرست است.',
  'auth/invalid-credential': 'ایمیل یا رمز عبور اشتباه است.',
  'auth/email-already-in-use': 'این ایمیل قبلاً ثبت شده است. از بخش ورود استفاده کنید.',
  'auth/weak-password': 'رمز عبور ضعیف است؛ لطفاً حداقل ۶ کاراکتر انتخاب کنید.',
  'auth/too-many-requests':
    'تعداد تلاش‌های ناموفق بیش از حد مجاز بوده است. لطفاً کمی بعد دوباره تلاش کنید.',
  'auth/network-request-failed':
    'ارتباط با سرور احراز هویت برقرار نشد. اینترنت خود را بررسی کنید یا وارد حالت مهمان شوید.',
  'auth/operation-not-allowed':
    'این روش ورود در سرور فعال نیست. می‌توانید از ورود سریع مهمان (آفلاین) استفاده کنید.',
  'auth/user-disabled': 'این حساب کاربری غیرفعال شده است.',
  'auth/popup-blocked':
    'مرورگر پنجره ورود گوگل را مسدود کرده است. لطفاً نمایش پنجره‌های بازشو را فعال کنید.',
  'auth/popup-closed-by-user': 'پنجره ورود گوگل بسته شد. برای ادامه دوباره تلاش کنید.',
  'auth/cancelled-popup-request': 'درخواست ورود لغو شد. لطفاً دوباره تلاش کنید.',
};

const DEFAULT_AUTH_ERROR_FA = 'خطایی در احراز هویت رخ داد. لطفاً دوباره تلاش کنید.';

/**
 * Safely detects Capacitor native WebView at runtime without requiring
 * `@capacitor/core` as a hard import.
 */
export function isCapacitorNativeApp(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return Boolean(
      (
        window as {
          Capacitor?: {
            isNativePlatform?: () => boolean;
          };
        }
      ).Capacitor?.isNativePlatform?.(),
    );
  } catch {
    return false;
  }
}

/**
 * Validates trimmed email format and password length (>= 6 chars) with clear
 * Persian validation messages for both login and register flows.
 */
export function validateEmailPasswordInput(
  email: string,
  password: string,
  mode: EmailPasswordAuthMode,
): EmailPasswordValidationResult {
  const trimmedEmail = typeof email === 'string' ? email.trim() : '';
  const rawPassword = typeof password === 'string' ? password : '';

  if (!trimmedEmail) {
    return {
      ok: false,
      errorFa: 'لطفاً آدرس ایمیل خود را وارد کنید.',
    };
  }

  if (trimmedEmail.length > MAX_EMAIL_LENGTH || !EMAIL_FORMAT_REGEX.test(trimmedEmail)) {
    return {
      ok: false,
      errorFa: 'فرمت ایمیل واردشده معتبر نیست.',
    };
  }

  if (!rawPassword) {
    return {
      ok: false,
      errorFa: 'لطفاً رمز عبور خود را وارد کنید.',
    };
  }

  if (rawPassword.length < MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      errorFa:
        mode === 'register'
          ? 'رمز عبور برای ساخت حساب باید حداقل ۶ کاراکتر باشد.'
          : 'رمز عبور باید حداقل ۶ کاراکتر باشد.',
    };
  }

  if (mode === 'register' && rawPassword.trim().length === 0) {
    return {
      ok: false,
      errorFa: 'رمز عبور نمی‌تواند فقط شامل فاصله باشد.',
    };
  }

  return {
    ok: true,
    errorFa: null,
  };
}

/**
 * Maps common Firebase Auth error codes to concise, user-friendly Persian strings.
 */
export function mapFirebaseAuthErrorToFa(errorCode?: string | null): string {
  if (typeof errorCode !== 'string') {
    return DEFAULT_AUTH_ERROR_FA;
  }
  const normalizedCode = errorCode.trim();
  if (!normalizedCode) {
    return DEFAULT_AUTH_ERROR_FA;
  }
  return FIREBASE_AUTH_ERROR_MESSAGES_FA[normalizedCode] ?? DEFAULT_AUTH_ERROR_FA;
}
