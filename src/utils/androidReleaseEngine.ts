export type ReleaseChecklistItemId =
  | 'web_build'
  | 'tests_schema'
  | 'mobile_perf'
  | 'apk_size'
  | 'digital_signing'
  | 'real_device_qa';

export interface ReleaseChecklistItem {
  id: ReleaseChecklistItemId;
  titleFa: string;
  required: boolean;
  completed: boolean;
}

export interface ApkSizeBreakdownMb {
  webBundleMb: number;
  assetsMb: number;
  capacitorNativeMb: number;
  maxBudgetMb: number;
}

export interface AndroidBuildMetadata {
  appNameFa: string;
  packageId: string;
  versionName: string;
  versionCode: number;
  minSdk: number;
  targetSdk: number;
  signedRelease: boolean;
}

export interface AndroidReleaseState {
  metadata: AndroidBuildMetadata;
  sizeBreakdown: ApkSizeBreakdownMb;
  checklist: ReleaseChecklistItem[];
}

export interface ApkSizeReport {
  totalMb: number;
  maxBudgetMb: number;
  withinBudget: boolean;
  usagePercent: number;
}

export interface ReleaseReadinessReport {
  readinessPercent: number;
  completedRequired: number;
  totalRequired: number;
  readyForV1Launch: boolean;
  statusFa: string;
  blockersFa: string[];
}

function sanitizeNonNegative(value: number, fallback = 0): number {
  if (!Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return value;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function createInitialAndroidReleaseState(): AndroidReleaseState {
  return {
    metadata: {
      appNameFa: 'تکوین: معمار سیارات',
      packageId: 'ir.takvin.planetarchitect',
      versionName: '1.0.0',
      versionCode: 1,
      minSdk: 24,
      targetSdk: 35,
      signedRelease: false,
    },
    sizeBreakdown: {
      webBundleMb: 4.5,
      assetsMb: 8.5,
      capacitorNativeMb: 12.0,
      maxBudgetMb: 50,
    },
    checklist: [
      {
        id: 'web_build',
        titleFa: 'بیلد نهایی وب بدون خطا',
        required: true,
        completed: true,
      },
      {
        id: 'tests_schema',
        titleFa: 'پاس شدن تستها و امنیت ذخیره v2',
        required: true,
        completed: true,
      },
      {
        id: 'mobile_perf',
        titleFa: 'بهینهسازی موبایل و فریمریت',
        required: true,
        completed: true,
      },
      {
        id: 'apk_size',
        titleFa: 'بهینهسازی حجم APK زیر سقف',
        required: true,
        completed: false,
      },
      {
        id: 'digital_signing',
        titleFa: 'امضای دیجیتال Keystore',
        required: true,
        completed: false,
      },
      {
        id: 'real_device_qa',
        titleFa: 'تست روی دستگاه واقعی اندروید',
        required: true,
        completed: false,
      },
    ],
  };
}

export function toggleReleaseChecklistItem(
  state: AndroidReleaseState,
  itemId: ReleaseChecklistItemId
): AndroidReleaseState {
  const updatedChecklist = state.checklist.map((item) =>
    item.id === itemId ? { ...item, completed: !item.completed } : { ...item }
  );

  const digitalSigningItem = updatedChecklist.find(
    (item) => item.id === 'digital_signing'
  );
  const signedRelease = digitalSigningItem
    ? digitalSigningItem.completed
    : state.metadata.signedRelease;

  return {
    ...state,
    metadata: {
      ...state.metadata,
      signedRelease,
    },
    sizeBreakdown: { ...state.sizeBreakdown },
    checklist: updatedChecklist,
  };
}

export function bumpAndroidVersionCode(
  state: AndroidReleaseState
): AndroidReleaseState {
  const currentCode = Number.isFinite(state.metadata.versionCode)
    ? Math.max(1, Math.floor(state.metadata.versionCode))
    : 1;

  return {
    ...state,
    metadata: {
      ...state.metadata,
      versionCode: currentCode + 1,
    },
    sizeBreakdown: { ...state.sizeBreakdown },
    checklist: state.checklist.map((item) => ({ ...item })),
  };
}

export function evaluateApkSizeBudget(
  breakdown: ApkSizeBreakdownMb
): ApkSizeReport {
  const webMb = sanitizeNonNegative(breakdown.webBundleMb, 0);
  const assetsMb = sanitizeNonNegative(breakdown.assetsMb, 0);
  const nativeMb = sanitizeNonNegative(breakdown.capacitorNativeMb, 0);
  const maxBudgetMb = Math.max(1, sanitizeNonNegative(breakdown.maxBudgetMb, 50));

  const totalMb = Number((webMb + assetsMb + nativeMb).toFixed(2));
  const withinBudget = totalMb <= maxBudgetMb;
  const rawPercent = (totalMb / maxBudgetMb) * 100;
  const usagePercent = Math.round(clamp(rawPercent, 0, 100));

  return {
    totalMb,
    maxBudgetMb,
    withinBudget,
    usagePercent,
  };
}

export function evaluateReleaseReadiness(
  state: AndroidReleaseState
): ReleaseReadinessReport {
  const requiredItems = state.checklist.filter((item) => item.required);
  const totalRequired = requiredItems.length;
  const completedRequired = requiredItems.filter((item) => item.completed).length;

  const sizeReport = evaluateApkSizeBudget(state.sizeBreakdown);
  const rawPercent =
    totalRequired > 0 ? (completedRequired / totalRequired) * 100 : 100;
  const readinessPercent = Math.round(clamp(rawPercent, 0, 100));

  const blockersFa: string[] = requiredItems
    .filter((item) => !item.completed)
    .map((item) => item.titleFa);

  if (!sizeReport.withinBudget) {
    blockersFa.push(
      `حجم APK (${sizeReport.totalMb} مگابایت) بیشتر از سقف مجاز (${sizeReport.maxBudgetMb} مگابایت) است`
    );
  }

  const allRequiredCompleted =
    totalRequired > 0 && completedRequired === totalRequired;
  const readyForV1Launch = allRequiredCompleted && sizeReport.withinBudget;
  const statusFa = readyForV1Launch
    ? 'آماده انتشار رسمی ۱.۰'
    : 'در حال آمادهسازی انتشار';

  return {
    readinessPercent,
    completedRequired,
    totalRequired,
    readyForV1Launch,
    statusFa,
    blockersFa,
  };
}
