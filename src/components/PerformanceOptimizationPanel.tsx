import React from 'react';
import {
  evaluatePerformanceHealth,
  calculateSafeAgentCap,
  type DevicePerformanceTier,
  type OptimizationSettings,
  type RuntimeTelemetrySnapshot,
} from '../utils/mobileOptimizationEngine';

export interface PerformanceOptimizationPanelProps {
  settings: OptimizationSettings;
  telemetry: RuntimeTelemetrySnapshot;
  onApplyPreset: (tier: DevicePerformanceTier) => void;
  onUpdateSettings: (next: OptimizationSettings) => void;
  onAutoOptimize: () => void;
}

const TIER_OPTIONS: Array<{
  tier: DevicePerformanceTier;
  titleFa: string;
  subtitleFa: string;
  fpsLabel: string;
}> = [
  {
    tier: 'budget_mobile',
    titleFa: 'گوشی اقتصادی',
    subtitleFa: 'حداکثر پایداری و مصرف کم رم',
    fpsLabel: '۳۰ FPS',
  },
  {
    tier: 'midrange_mobile',
    titleFa: 'گوشی میان‌رده',
    subtitleFa: 'تعادل کیفیت بصری و سرعت',
    fpsLabel: '۴۵ FPS',
  },
  {
    tier: 'flagship_desktop',
    titleFa: 'پرچمدار و دسکتاپ',
    subtitleFa: 'حداکثر جزئیات و انیمیشن کامل',
    fpsLabel: '۶۰ FPS',
  },
];

export const PerformanceOptimizationPanel: React.FC<PerformanceOptimizationPanelProps> = ({
  settings,
  telemetry,
  onApplyPreset,
  onUpdateSettings,
  onAutoOptimize,
}) => {
  const report = evaluatePerformanceHealth(telemetry, settings);
  const safeAgentCap = calculateSafeAgentCap(settings, report.memoryPressure);

  const pressureLabelFa =
    report.memoryPressure === 'high'
      ? 'فشار رم بالا'
      : report.memoryPressure === 'moderate'
      ? 'فشار رم متوسط'
      : 'مصرف رم بهینه';

  const pressureBadgeClass =
    report.memoryPressure === 'high'
      ? 'bg-red-500/20 text-red-300 border-red-500/40'
      : report.memoryPressure === 'moderate'
      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
      : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';

  const handleToggle = (key: 'lazyLoadPanels' | 'reduceShadows' | 'autoTrimLogs') => {
    onUpdateSettings({
      ...settings,
      [key]: !settings[key],
    });
  };

  const handleAgentsChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Math.min(200, Math.max(10, Number(e.target.value) || 10));
    onUpdateSettings({
      ...settings,
      maxAnimatedAgents: val,
    });
  };

  return (
    <div
      dir="rtl"
      className="w-full max-w-xl mx-auto bg-slate-900/95 border border-slate-700/80 rounded-2xl p-4 text-slate-100 shadow-xl space-y-4 text-right"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div>
          <h2 className="text-base font-bold text-cyan-300">
            مهندسی پایداری، مدیریت رم و بهینه‌سازی موبایل
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            پایش زنده نرخ فریم، بودجه حافظه و سبک‌سازی هوشمند معماری
          </p>
        </div>
        <button
          type="button"
          onClick={onAutoOptimize}
          className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-bold text-xs transition-colors cursor-pointer shrink-0"
        >
          تنظیم خودکار هوشمند
        </button>
      </div>

      {/* Section 1: کارت سلامت عملکرد و رم */}
      <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-300">
            کارت سلامت عملکرد و رم
          </span>
          <span className={`text-xs px-2.5 py-0.5 rounded-md border ${pressureBadgeClass}`}>
            {pressureLabelFa}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-2">
            <div className="text-[11px] text-slate-400">امتیاز سلامت</div>
            <div className="text-sm font-bold text-cyan-300 mt-0.5">
              {report.score}/100
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">{report.statusFa}</div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-2">
            <div className="text-[11px] text-slate-400">نرخ فریم (FPS)</div>
            <div
              className={`text-sm font-bold mt-0.5 ${
                report.fpsStable ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {Math.round(telemetry.currentFps)} / {settings.targetFps}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              {report.fpsStable ? 'پایدار' : 'نوسان فریم'}
            </div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-2">
            <div className="text-[11px] text-slate-400">مصرف تخمینی رم</div>
            <div className="text-sm font-bold text-indigo-300 mt-0.5">
              {Math.round(telemetry.estimatedRamMb)} MB
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              پنل فعال: {telemetry.mountedPanelCount}
            </div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-2">
            <div className="text-[11px] text-slate-400">سقف ایمن موجودیت</div>
            <div className="text-sm font-bold text-amber-300 mt-0.5">
              {safeAgentCap}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              فعال فعلی: {telemetry.activeEntityCount}
            </div>
          </div>
        </div>

        {/* Recommendations */}
        <div className="bg-slate-900/60 border border-slate-800/80 rounded-lg p-2.5">
          <div className="text-[11px] font-semibold text-slate-300 mb-1">
            توصیه‌های موتور پایداری:
          </div>
          <ul className="space-y-1 text-xs text-slate-300 list-disc list-inside">
            {report.recommendationsFa.map((rec, index) => (
              <li key={index}>{rec}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Section 2: پروفایل سخت‌افزاری */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-slate-300">
          پروفایل سخت‌افزاری (Device Tier Presets)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {TIER_OPTIONS.map((item) => {
            const isSelected = settings.tier === item.tier;
            return (
              <button
                key={item.tier}
                type="button"
                onClick={() => onApplyPreset(item.tier)}
                className={`p-2.5 rounded-xl border text-right transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-cyan-950/60 border-cyan-400 text-cyan-200 shadow-sm'
                    : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">{item.titleFa}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300">
                    {item.fpsLabel}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">{item.subtitleFa}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section 3: تنظیمات سبک‌سازی معماری */}
      <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-3">
        <div className="text-xs font-semibold text-slate-300">
          تنظیمات سبک‌سازی معماری
        </div>

        <div className="space-y-2">
          <label className="flex items-center justify-between text-xs bg-slate-900/80 border border-slate-800/80 rounded-lg px-3 py-2 cursor-pointer">
            <span>بارگذاری تنبل پنل‌ها (Lazy Load)</span>
            <input
              type="checkbox"
              checked={settings.lazyLoadPanels}
              onChange={() => handleToggle('lazyLoadPanels')}
              className="accent-cyan-500 h-4 w-4 cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between text-xs bg-slate-900/80 border border-slate-800/80 rounded-lg px-3 py-2 cursor-pointer">
            <span>کاهش سایه‌های سنگین</span>
            <input
              type="checkbox"
              checked={settings.reduceShadows}
              onChange={() => handleToggle('reduceShadows')}
              className="accent-cyan-500 h-4 w-4 cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between text-xs bg-slate-900/80 border border-slate-800/80 rounded-lg px-3 py-2 cursor-pointer">
            <span>پاکسازی خودکار لاگ‌ها و حافظه</span>
            <input
              type="checkbox"
              checked={settings.autoTrimLogs}
              onChange={() => handleToggle('autoTrimLogs')}
              className="accent-cyan-500 h-4 w-4 cursor-pointer"
            />
          </label>
        </div>

        <div className="pt-1 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300">سقف موجودیت‌های متحرک همزمان</span>
            <span className="font-bold text-cyan-300">
              {settings.maxAnimatedAgents} موجودیت (سقف ایمن فعلی: {safeAgentCap})
            </span>
          </div>
          <input
            type="range"
            min={10}
            max={200}
            step={5}
            value={settings.maxAnimatedAgents}
            onChange={handleAgentsChange}
            className="w-full accent-cyan-500 cursor-pointer"
          />
        </div>
      </div>
    </div>
  );
};

export default PerformanceOptimizationPanel;
