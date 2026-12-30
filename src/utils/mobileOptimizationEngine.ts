export type DevicePerformanceTier = 'budget_mobile' | 'midrange_mobile' | 'flagship_desktop';

export type MemoryPressureLevel = 'low' | 'moderate' | 'high';

export interface OptimizationSettings {
  tier: DevicePerformanceTier;
  targetFps: 30 | 45 | 60;
  maxAnimatedAgents: number;
  lazyLoadPanels: boolean;
  reduceShadows: boolean;
  autoTrimLogs: boolean;
}

export interface RuntimeTelemetrySnapshot {
  currentFps: number;
  estimatedRamMb: number;
  activeEntityCount: number;
  mountedPanelCount: number;
}

export interface PerformanceHealthReport {
  score: number;
  memoryPressure: MemoryPressureLevel;
  fpsStable: boolean;
  statusFa: string;
  recommendationsFa: string[];
}

function sanitizeNonNegative(value: number, fallback: number = 0): number {
  if (!Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return value;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

export function createOptimizationPreset(tier: DevicePerformanceTier): OptimizationSettings {
  switch (tier) {
    case 'budget_mobile':
      return {
        tier: 'budget_mobile',
        targetFps: 30,
        maxAnimatedAgents: 30,
        lazyLoadPanels: true,
        reduceShadows: true,
        autoTrimLogs: true,
      };
    case 'midrange_mobile':
      return {
        tier: 'midrange_mobile',
        targetFps: 45,
        maxAnimatedAgents: 75,
        lazyLoadPanels: true,
        reduceShadows: false,
        autoTrimLogs: true,
      };
    case 'flagship_desktop':
    default:
      return {
        tier: 'flagship_desktop',
        targetFps: 60,
        maxAnimatedAgents: 160,
        lazyLoadPanels: false,
        reduceShadows: false,
        autoTrimLogs: false,
      };
  }
}

export function evaluatePerformanceHealth(
  telemetry: RuntimeTelemetrySnapshot,
  settings: OptimizationSettings
): PerformanceHealthReport {
  const currentFps = sanitizeNonNegative(telemetry?.currentFps, 0);
  const estimatedRamMb = sanitizeNonNegative(telemetry?.estimatedRamMb, 0);
  const activeEntityCount = Math.floor(sanitizeNonNegative(telemetry?.activeEntityCount, 0));
  const mountedPanelCount = Math.floor(sanitizeNonNegative(telemetry?.mountedPanelCount, 0));

  const targetFps: 30 | 45 | 60 =
    settings?.targetFps === 30 || settings?.targetFps === 45 || settings?.targetFps === 60
      ? settings.targetFps
      : 60;
  const maxAnimatedAgents = Math.round(clamp(settings?.maxAnimatedAgents ?? 60, 10, 200));

  let memoryPressure: MemoryPressureLevel = 'low';
  if (estimatedRamMb >= 450) {
    memoryPressure = 'high';
  } else if (estimatedRamMb >= 280) {
    memoryPressure = 'moderate';
  }

  const fpsStable = currentFps >= targetFps * 0.85;

  // Score calculation (0 - 100)
  const fpsRatio = targetFps > 0 ? clamp(currentFps / targetFps, 0, 1.15) : 0;
  const fpsScore = Math.min(50, Math.round(fpsRatio * 50));

  let memoryScore = 30;
  if (memoryPressure === 'high') {
    memoryScore = Math.max(0, 10 - Math.floor((estimatedRamMb - 450) / 30));
  } else if (memoryPressure === 'moderate') {
    memoryScore = 20;
  }

  let architectureScore = 20;
  if (activeEntityCount > maxAnimatedAgents) {
    architectureScore -= Math.min(12, Math.ceil((activeEntityCount - maxAnimatedAgents) / 10) * 3);
  }
  if (mountedPanelCount > 3 && !settings?.lazyLoadPanels) {
    architectureScore -= 8;
  }
  architectureScore = clamp(architectureScore, 0, 20);

  const score = clamp(fpsScore + memoryScore + architectureScore, 0, 100);

  const recommendationsFa: string[] = [];

  if (!fpsStable) {
    recommendationsFa.push('نرخ فریم پایین‌تر از هدف است؛ پروفایل سبک‌تر یا کاهش سایه‌ها پیشنهاد می‌شود.');
  }
  if (memoryPressure === 'high') {
    recommendationsFa.push('مصرف رم بالاست؛ پاکسازی خودکار لاگ‌ها و محدودسازی موجودیت‌ها را فعال کنید.');
  } else if (memoryPressure === 'moderate' && !settings?.autoTrimLogs) {
    recommendationsFa.push('فعال‌سازی پاکسازی خودکار لاگ‌ها برای جلوگیری از افزایش مصرف رم توصیه می‌شود.');
  }
  if (activeEntityCount > maxAnimatedAgents) {
    recommendationsFa.push('تعداد موجودیت‌های فعال بیشتر از سقف مجاز است؛ سقف موجودیت متحرک را کاهش دهید.');
  }
  if (mountedPanelCount > 2 && !settings?.lazyLoadPanels) {
    recommendationsFa.push('برای سبک‌سازی حافظه، بارگذاری تنبل پنل‌ها (Lazy Load) را روشن کنید.');
  }
  if (!fpsStable && !settings?.reduceShadows) {
    recommendationsFa.push('کاهش سایه‌های سنگین می‌تواند به پایداری نرخ فریم کمک کند.');
  }

  if (recommendationsFa.length === 0) {
    recommendationsFa.push('عملکرد سیستم در وضعیت بهینه و پایدار قرار دارد.');
  }

  let statusFa = 'پایدار و روان';
  if (score < 50 || memoryPressure === 'high') {
    statusFa = 'فشار بالا';
  } else if (score < 78 || !fpsStable || memoryPressure === 'moderate') {
    statusFa = 'نیاز به بهینه‌سازی';
  }

  return {
    score,
    memoryPressure,
    fpsStable,
    statusFa,
    recommendationsFa,
  };
}

export function recommendTierForTelemetry(
  telemetry: RuntimeTelemetrySnapshot
): DevicePerformanceTier {
  const currentFps = sanitizeNonNegative(telemetry?.currentFps, 0);
  const estimatedRamMb = sanitizeNonNegative(telemetry?.estimatedRamMb, 0);

  if (currentFps < 32 || estimatedRamMb >= 450) {
    return 'budget_mobile';
  }
  if (currentFps < 52 || estimatedRamMb >= 280) {
    return 'midrange_mobile';
  }
  return 'flagship_desktop';
}

export function calculateSafeAgentCap(
  settings: OptimizationSettings,
  memoryPressure: MemoryPressureLevel
): number {
  const baseCap = clamp(Math.floor(sanitizeNonNegative(settings?.maxAnimatedAgents, 30)), 10, 200);

  let multiplier = 1;
  if (memoryPressure === 'moderate') {
    multiplier = 0.75;
  } else if (memoryPressure === 'high') {
    multiplier = 0.5;
  }

  return clamp(Math.floor(baseCap * multiplier), 10, 200);
}

export function trimCachedRecords<T>(items: T[], maxItems: number): T[] {
  if (!Array.isArray(items)) {
    return [];
  }
  const safeMax = Number.isFinite(maxItems) ? Math.max(0, Math.floor(maxItems)) : 0;
  if (safeMax === 0) {
    return [];
  }
  if (items.length <= safeMax) {
    return [...items];
  }
  return items.slice(items.length - safeMax);
}
