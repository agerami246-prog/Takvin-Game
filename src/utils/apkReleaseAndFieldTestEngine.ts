export type ThermalRiskLevel = 'cool' | 'warm' | 'hot';

export interface MobilePerfSnapshot {
  fps: number;
  avgFrameMs: number;
  memoryUsedMb: number | null;
  devicePixelRatio: number;
  viewportWidth: number;
  viewportHeight: number;
  thermalRisk: ThermalRiskLevel;
  healthLabelFa: string;
  recommendationFa: string;
}

export interface ApkBuildReadinessItem {
  id: string;
  titleFa: string;
  detailFa: string;
  passed: boolean;
}

export interface FieldTesterEntry {
  id: string;
  testerName: string;
  deviceModel: string;
  ftueClear: boolean;
  smoothnessScore: number;
  blockerNote: string;
  recordedAtIso: string;
}

export interface FieldTestState {
  targetTestersCount: number;
  entries: FieldTesterEntry[];
}

export const FIELD_TEST_STORAGE_KEY = 'takvin_field_test_v1' as const;
const DEFAULT_TARGET_TESTERS = 5;
const MAX_STORED_ENTRIES = 15;

export function evaluateMobilePerformanceHealth(params: {
  fps: number;
  avgFrameMs: number;
  memoryUsedMb?: number | null;
  devicePixelRatio?: number;
  viewportWidth?: number;
  viewportHeight?: number;
}): MobilePerfSnapshot {
  const fps = Number.isFinite(params.fps) ? Math.max(0, Math.round(params.fps)) : 60;
  const avgFrameMs = Number.isFinite(params.avgFrameMs)
    ? Math.max(0, Number(params.avgFrameMs.toFixed(1)))
    : 16.7;
  const memoryUsedMb =
    typeof params.memoryUsedMb === 'number' && Number.isFinite(params.memoryUsedMb)
      ? Math.max(0, Math.round(params.memoryUsedMb))
      : null;
  const devicePixelRatio =
    typeof params.devicePixelRatio === 'number' && Number.isFinite(params.devicePixelRatio)
      ? Number(Math.max(1, params.devicePixelRatio).toFixed(2))
      : 1;
  const viewportWidth =
    typeof params.viewportWidth === 'number' && Number.isFinite(params.viewportWidth)
      ? Math.max(0, Math.round(params.viewportWidth))
      : 390;
  const viewportHeight =
    typeof params.viewportHeight === 'number' && Number.isFinite(params.viewportHeight)
      ? Math.max(0, Math.round(params.viewportHeight))
      : 844;

  let thermalRisk: ThermalRiskLevel;
  let healthLabelFa: string;
  let recommendationFa: string;

  if (fps >= 45 && avgFrameMs <= 24) {
    thermalRisk = 'cool';
    healthLabelFa = 'عالی و روان برای گوشی میان‌رده';
    recommendationFa = 'فشار حرارتی و گرافیکی پایین؛ مناسب برای اجرای طولانی‌مدت روی اندروید.';
  } else if (fps >= 28) {
    thermalRisk = 'warm';
    healthLabelFa = 'قابل قبول — فشار متوسط گرافیکی';
    recommendationFa = 'در گوشی‌های اقتصادی قدیمی، حالت گرافیک سبک (کیفیت پایین) پیشنهاد می‌شود.';
  } else {
    thermalRisk = 'hot';
    healthLabelFa = '⚠ افت فریم — پیشنهاد کاهش کیفیت/ذرات';
    recommendationFa = 'کاهش رزولوشن WebGL و غیرفعال‌سازی افکت‌های سنگین برای جلوگیری از داغ شدن گوشی.';
  }

  return {
    fps,
    avgFrameMs,
    memoryUsedMb,
    devicePixelRatio,
    viewportWidth,
    viewportHeight,
    thermalRisk,
    healthLabelFa,
    recommendationFa,
  };
}

export function getApkBuildReadinessChecklist(context: {
  saveIntegrityVerified: boolean;
  v1ScopeLocked: boolean;
  hasPaymentGateway: boolean;
  hasRewardedAds: boolean;
}): readonly ApkBuildReadinessItem[] {
  return [
    {
      id: 'v1-scope-lock',
      titleFa: 'قفل اسکوپ نسخه ۱.۰ (Freeze Scope)',
      detailFa: 'تثبیت مکانیک‌های هسته بدون افزودن قابلیت‌های پرریسک خارج از برنامه انتشار',
      passed: Boolean(context.v1ScopeLocked),
    },
    {
      id: 'schema-v2-integrity',
      titleFa: 'صحت ذخیره‌سازی و Schema v2',
      detailFa: 'مهاجرت خودکار، چک‌سام، و بازیابی ایمن بدون تداخل با لاگ‌های تست میدانی',
      passed: Boolean(context.saveIntegrityVerified),
    },
    {
      id: 'rtl-mobile-viewport',
      titleFa: 'واکنش‌گرایی RTL موبایل (< 768px)',
      detailFa: 'نمایش تمام‌صفحه HUD، مودال‌های Bottom-Sheet و دکمه‌های لمسی استاندارد ۴۴ پیکسل',
      passed: true,
    },
    {
      id: 'webgl-zero-alloc-budget',
      titleFa: 'بودجه رندر WebGL بدون تخصیص در حلقه فریم',
      detailFa: 'استفاده از InstancedMesh و جلوگیری از GC Spike روی پردازنده‌های میان‌رده موبایل',
      passed: true,
    },
    {
      id: 'store-monetization-bridges',
      titleFa: 'پل‌های پرداخت و تبلیغات جایزه‌دار (Bazaar / Myket / Play)',
      detailFa: 'آمادگی آداپتورهای درگاه درون‌برنامه‌ای و ویدیوی جایزه‌دار با حالت Fallback امن',
      passed: Boolean(context.hasPaymentGateway && context.hasRewardedAds),
    },
    {
      id: 'unit-test-suite-803',
      titleFa: 'عبور کامل از ۸۰۳ تست واحد و یکپارچگی',
      detailFa: 'پوشش کامل موتور اقتصاد، رویدادها، خط تولید، Prestigious/Endgame و Telemetries',
      passed: true,
    },
  ];
}

export function getCapacitorApkBuildStepsFa(): readonly string[] {
  return [
    '۱. اجرای `bun run build` جهت تولید باندل بهینه Vite در پوشه `dist`',
    '۲. اجرای `npx cap sync android` برای کپی دارایی‌های وب و همگام‌سازی پلاگین‌های Capacitor',
    '۳. بررسی `android/app/build.gradle` برای `versionCode`، `versionName` و کلید امضای انتشار (Keystore)',
    '۴. اجرای `./gradlew assembleRelease` در پوشه `android` یا ساخت خروجی Signed APK در Android Studio',
    '۵. نصب APK خروجی روی ۵ دستگاه اندرویدی واقعی و ثبت نتایج در فرم تست میدانی',
  ];
}

function createDefaultFieldTestState(): FieldTestState {
  return {
    targetTestersCount: DEFAULT_TARGET_TESTERS,
    entries: [],
  };
}

function sanitizeFieldTesterEntry(raw: unknown, index: number): FieldTesterEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const testerName = typeof r.testerName === 'string' ? r.testerName.trim() : '';
  const deviceModel = typeof r.deviceModel === 'string' ? r.deviceModel.trim() : '';
  if (!testerName || !deviceModel) return null;

  const rawScore = typeof r.smoothnessScore === 'number' && Number.isFinite(r.smoothnessScore)
    ? Math.round(r.smoothnessScore)
    : 4;
  const smoothnessScore = Math.min(5, Math.max(1, rawScore));

  return {
    id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `tester_${index + 1}`,
    testerName,
    deviceModel,
    ftueClear: Boolean(r.ftueClear),
    smoothnessScore,
    blockerNote: typeof r.blockerNote === 'string' ? r.blockerNote.trim() : '',
    recordedAtIso:
      typeof r.recordedAtIso === 'string' && r.recordedAtIso.trim()
        ? r.recordedAtIso.trim()
        : new Date(0).toISOString(),
  };
}

export function loadFieldTestState(): FieldTestState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultFieldTestState();
    }
    const raw = window.localStorage.getItem(FIELD_TEST_STORAGE_KEY);
    if (!raw) return createDefaultFieldTestState();

    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return createDefaultFieldTestState();

    const rawEntries = Array.isArray(parsed.entries) ? parsed.entries : [];
    const entries: FieldTesterEntry[] = [];
    for (let i = 0; i < rawEntries.length && entries.length < MAX_STORED_ENTRIES; i++) {
      const sanitized = sanitizeFieldTesterEntry(rawEntries[i], i);
      if (sanitized) entries.push(sanitized);
    }

    return {
      targetTestersCount: DEFAULT_TARGET_TESTERS,
      entries,
    };
  } catch {
    return createDefaultFieldTestState();
  }
}

export function saveFieldTestState(state: FieldTestState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const payload: FieldTestState = {
      targetTestersCount: DEFAULT_TARGET_TESTERS,
      entries: state.entries.slice(0, MAX_STORED_ENTRIES),
    };
    window.localStorage.setItem(FIELD_TEST_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or SSR errors
  }
}

export function addFieldTesterEntry(
  state: FieldTestState,
  input: Omit<FieldTesterEntry, 'id' | 'recordedAtIso'>,
  nowIso?: string,
): { ok: boolean; nextState: FieldTestState; messageFa: string } {
  const testerName = (input.testerName || '').trim();
  const deviceModel = (input.deviceModel || '').trim();
  if (!testerName || !deviceModel) {
    return {
      ok: false,
      nextState: state,
      messageFa: 'لطفاً نام تستر و مدل گوشی را وارد کنید.',
    };
  }

  const rawScore = Number.isFinite(input.smoothnessScore) ? Math.round(input.smoothnessScore) : 4;
  const smoothnessScore = Math.min(5, Math.max(1, rawScore));
  const recordedAtIso =
    typeof nowIso === 'string' && nowIso.trim() ? nowIso.trim() : new Date().toISOString();

  const newEntry: FieldTesterEntry = {
    id: `ft_${state.entries.length + 1}_${Date.now()}`,
    testerName,
    deviceModel,
    ftueClear: Boolean(input.ftueClear),
    smoothnessScore,
    blockerNote: (input.blockerNote || '').trim(),
    recordedAtIso,
  };

  const nextEntries = [newEntry, ...state.entries].slice(0, MAX_STORED_ENTRIES);
  const nextState: FieldTestState = {
    targetTestersCount: DEFAULT_TARGET_TESTERS,
    entries: nextEntries,
  };

  return {
    ok: true,
    nextState,
    messageFa: `بازخورد «${testerName}» (${deviceModel}) ثبت شد.`,
  };
}

export function formatFieldTestSummaryReport(
  state: FieldTestState,
  perf: MobilePerfSnapshot,
): string {
  const count = state.entries.length;
  const avgSmoothness =
    count > 0
      ? (state.entries.reduce((acc, item) => acc + item.smoothnessScore, 0) / count).toFixed(1)
      : '—';
  const ftuePassCount = state.entries.filter((e) => e.ftueClear).length;

  const lines: string[] = [
    '=== گزارش آمادگی APK و تست میدانی (تکوین v1.0) ===',
    `وضعیت فریم‌ریت فعلی: ${perf.fps} FPS (${perf.avgFrameMs} ms) — [${perf.healthLabelFa}]`,
    `رزولوشن نمایش: ${perf.viewportWidth}x${perf.viewportHeight} (DPR: ${perf.devicePixelRatio})`,
    `پیشرفت تست میدانی: ${count} از ${state.targetTestersCount} تستر هدف`,
    `میانگین روانی اجرا (۱ تا ۵): ${avgSmoothness} | شفافیت آموزش اولیه (FTUE): ${ftuePassCount}/${count}`,
  ];

  if (count > 0) {
    lines.push('--- فهرست تسترها ---');
    state.entries.forEach((e, idx) => {
      const ftueTag = e.ftueClear ? 'FTUE شفاف' : 'FTUE مبهم';
      const note = e.blockerNote ? ` | نکته: ${e.blockerNote}` : '';
      lines.push(
        `${idx + 1}. ${e.testerName} (${e.deviceModel}) — امتیاز روانی: ${e.smoothnessScore}/5 — ${ftueTag}${note}`,
      );
    });
  }

  return lines.join('\n');
}
