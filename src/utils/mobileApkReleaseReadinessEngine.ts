export type MobileThermalTier = 'cool' | 'warm' | 'throttled';

export type PerformanceTelemetrySnapshot = {
  avgFps: number;
  minFps: number;
  frameTimeMs: number;
  drawCallsEstimate: number;
  memoryMbEstimate: number;
  thermalTier: MobileThermalTier;
  recommendedQualityScale: number;
  statusLabelFa: string;
};

export type PlaytestChecklistCategory =
  | 'apk_build'
  | 'performance'
  | 'ux_mobile'
  | 'monetization_safety';

export type PlaytestChecklistItem = {
  id: string;
  category: PlaytestChecklistCategory;
  titleFa: string;
  verifyHintFa: string;
  isMandatory: boolean;
};

export const ANDROID_APK_RELEASE_CONFIG = {
  appId: 'ir.takvin.planetarchitect',
  appNameFa: 'تکوین: معمار سیارات',
  versionName: '1.0.0',
  versionCode: 1,
  minSdkVersion: 24,
  targetSdkVersion: 35,
  webDir: 'dist',
  schemaVersion: 2,
} as const;

export const FIELD_PLAYTEST_CHECKLIST: readonly PlaytestChecklistItem[] = [
  {
    id: 'apk_cold_start_install',
    category: 'apk_build',
    titleFa: 'نصب و اجرای سرد (Cold Start) روی گوشی میان‌رده اندروید',
    verifyHintFa:
      'نصب فایل APK نسخه 1.0.0 و ورود به منوی خلقت در کمتر از ۴ ثانیه بدون صفحه سفید.',
    isMandatory: true,
  },
  {
    id: 'save_schema_v2_integrity',
    category: 'apk_build',
    titleFa: 'صحت ساختار ذخیره schemaVersion: 2 و مهر امنیتی ضد دستکاری',
    verifyHintFa:
      'بستن کامل برنامه و بازگشایی مجدد؛ اطمینان از بازیابی کامل سیاره و وضعیت «تأیید شده».',
    isMandatory: true,
  },
  {
    id: 'offline_resilience_check',
    category: 'apk_build',
    titleFa: 'پایداری کامل در حالت آفلاین (بدون اینترنت)',
    verifyHintFa:
      'خاموش کردن Wi-Fi/دیتا و اجرای کامل گیم‌پلی، ساخت‌وساز و ذخیره محلی بدون خطا.',
    isMandatory: true,
  },
  {
    id: 'fps_30_plus_thermal_budget',
    category: 'performance',
    titleFa: 'تثبیت نرخ ۳۰+ فریم بر ثانیه و کنترل دمای گوشی در نبرد و زوم شهر',
    verifyHintFa:
      '۱۰ دقیقه بازی مداوم در نمای سه‌بعدی سیاره و شهر بدون افت ناگهانی فریم یا داغ شدن.',
    isMandatory: true,
  },
  {
    id: 'rtl_44px_touch_ergonomics',
    category: 'ux_mobile',
    titleFa: 'ارگونومی لمس ۴۴ پیکسل و چیدمان راست‌به‌چپ در نمایشگر زیر ۷۶۸px',
    verifyHintFa:
      'بررسی راحت بودن لمس دکمه‌های نوار پایین، کشوهای شهر و عدم بیرون‌زدگی متن فارسی.',
    isMandatory: true,
  },
  {
    id: 'five_tester_onboarding_flow',
    category: 'ux_mobile',
    titleFa: 'تست تجربه ۵ دقیقه اول (Onboarding) توسط ۵ بازیکن جدید بدون راهنمایی بیرونی',
    verifyHintFa:
      'هر ۵ تستر باید بدون پرسیدن سؤال، سیاره را بسازند، اولین بنا را احداث کنند و مأموریت اول را ببندند.',
    isMandatory: true,
  },
  {
    id: 'fair_opt_in_monetization',
    category: 'monetization_safety',
    titleFa: 'صحت تبلیغات جایزه‌دار اختیاری (Opt-in) و شفافیت فروشگاه ظاهری',
    verifyHintFa:
      'عدم نمایش هیچ تبلیغ اجباری وسط بازی و اعمال صحیح پاداش پس از تایید کاربر.',
    isMandatory: true,
  },
] as const;

function sanitizeFiniteNumber(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

export function evaluateMobilePerformanceBudget(params: {
  fpsSamples?: readonly number[];
  drawCalls?: number;
  memoryMb?: number;
}): PerformanceTelemetrySnapshot {
  const rawSamples = Array.isArray(params?.fpsSamples) ? params.fpsSamples : [];
  const validFps: number[] = [];

  for (let i = 0; i < rawSamples.length; i += 1) {
    const sample = rawSamples[i];
    if (typeof sample === 'number' && Number.isFinite(sample) && sample > 0) {
      validFps.push(Math.min(120, Math.max(1, sample)));
    }
  }

  let avgFps = 58;
  let minFps = 54;

  if (validFps.length > 0) {
    let sum = 0;
    let lowest = validFps[0];
    for (let i = 0; i < validFps.length; i += 1) {
      const val = validFps[i];
      sum += val;
      if (val < lowest) {
        lowest = val;
      }
    }
    avgFps = Math.round(sum / validFps.length);
    minFps = Math.round(lowest);
  }

  const frameTimeMs = Number((1000 / Math.max(1, avgFps)).toFixed(1));
  const drawCallsEstimate = Math.round(
    sanitizeFiniteNumber(params?.drawCalls, 84, 1, 2000),
  );
  const memoryMbEstimate = Math.round(
    sanitizeFiniteNumber(params?.memoryMb, 145, 16, 4096),
  );

  let thermalTier: MobileThermalTier = 'cool';
  let recommendedQualityScale = 1.0;
  let statusLabelFa = 'پایدار و خنک (مناسب میان‌رده اندروید)';

  if (
    avgFps < 28 ||
    minFps < 22 ||
    drawCallsEstimate > 180 ||
    memoryMbEstimate > 380
  ) {
    thermalTier = 'throttled';
    recommendedQualityScale = 0.75;
    statusLabelFa = 'فشار حرارتی — کاهش خودکار به مقیاس ۰.۷۵';
  } else if (
    avgFps < 45 ||
    minFps < 32 ||
    drawCallsEstimate > 120 ||
    memoryMbEstimate > 260
  ) {
    thermalTier = 'warm';
    recommendedQualityScale = 0.85;
    statusLabelFa = 'گرم — مقیاس کیفیت خودکار ۰.۸۵ پیشنهادی';
  }

  return {
    avgFps,
    minFps,
    frameTimeMs,
    drawCallsEstimate,
    memoryMbEstimate,
    thermalTier,
    recommendedQualityScale,
    statusLabelFa,
  };
}

export function evaluatePlaytestReadiness(params: {
  completedIds?: readonly string[];
  testersCompletedCount?: number;
  targetTestersCount?: number;
}): {
  passedMandatoryCount: number;
  totalMandatoryCount: number;
  completionPct: number;
  testersProgressFa: string;
  isReleaseReady: boolean;
} {
  const targetTesters = Math.round(
    sanitizeFiniteNumber(params?.targetTestersCount, 5, 1, 50),
  );
  const testersCompleted = Math.round(
    sanitizeFiniteNumber(params?.testersCompletedCount, 0, 0, targetTesters),
  );

  const completedSet = new Set<string>(
    Array.isArray(params?.completedIds)
      ? params.completedIds.filter((id): id is string => typeof id === 'string')
      : [],
  );

  let totalMandatoryCount = 0;
  let passedMandatoryCount = 0;

  for (let i = 0; i < FIELD_PLAYTEST_CHECKLIST.length; i += 1) {
    const item = FIELD_PLAYTEST_CHECKLIST[i];
    if (item.isMandatory) {
      totalMandatoryCount += 1;
      if (completedSet.has(item.id)) {
        passedMandatoryCount += 1;
      }
    }
  }

  const mandatoryRatio =
    totalMandatoryCount > 0 ? passedMandatoryCount / totalMandatoryCount : 1;
  const testersRatio = targetTesters > 0 ? testersCompleted / targetTesters : 1;
  const completionPct = Math.min(
    100,
    Math.max(0, Math.round((mandatoryRatio * 0.7 + testersRatio * 0.3) * 100)),
  );

  const isReleaseReady =
    passedMandatoryCount >= totalMandatoryCount &&
    testersCompleted >= targetTesters;

  return {
    passedMandatoryCount,
    totalMandatoryCount,
    completionPct,
    testersProgressFa: `${testersCompleted} / ${targetTesters} تستر میدانی`,
    isReleaseReady,
  };
}
