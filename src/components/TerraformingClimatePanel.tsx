import React from 'react';
import {
  ArrowUpCircle,
  Check,
  CloudRain,
  Droplets,
  Globe,
  Mountain,
  Package,
  Snowflake,
  Sprout,
  Sun,
  Thermometer,
  Trees,
  Waves,
  Wind,
  Zap,
} from 'lucide-react';
import {
  BiomeStateType,
  BiomeZoneId,
  MAX_CLIMATE_ENGINE_LEVEL,
  TerraformingClimateState,
  TerraformingProjectType,
  WeatherControlMode,
  evaluateClimateHabitability,
  getClimateEngineUpgradeCost,
  getTerraformingProjectCost,
} from '../utils/terraformingClimateEngine';

export interface TerraformingClimatePanelProps {
  climate: TerraformingClimateState;
  resources: { energy: number; materials: number };
  onUpgradeClimateEngine: () => void;
  onExecuteProject: (
    zoneId: BiomeZoneId,
    project: TerraformingProjectType
  ) => void;
  onSetWeatherMode: (mode: WeatherControlMode) => void;
}

const BIOME_LABEL_FA: Record<BiomeStateType, string> = {
  desert: 'بیابان خشک',
  forest: 'جنگل زنده',
  ocean: 'اقیانوس',
  tundra: 'توندرای یخزده',
  lush_plains: 'دشت سرسبز',
};

const BIOME_TEXT_CLASS: Record<BiomeStateType, string> = {
  desert: 'text-amber-300',
  forest: 'text-emerald-300',
  ocean: 'text-cyan-300',
  tundra: 'text-sky-300',
  lush_plains: 'text-lime-300',
};

const WEATHER_OPTIONS: Array<{
  mode: WeatherControlMode;
  labelFa: string;
  effectFa: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    mode: 'natural',
    labelFa: 'طبیعی',
    effectFa: 'بدون مصرف انرژی',
    icon: Wind,
  },
  {
    mode: 'gentle_rain',
    labelFa: 'باران ملایم',
    effectFa: '+آب · کاهش ملایم دما',
    icon: CloudRain,
  },
  {
    mode: 'solar_bloom',
    labelFa: 'تابش زیستزا',
    effectFa: '+اکسیژن · گرمایش ملایم',
    icon: Sun,
  },
  {
    mode: 'cryo_stabilize',
    labelFa: 'تثبیت دمایی',
    effectFa: 'تنظیم دما به ۲۲°C',
    icon: Snowflake,
  },
];

const ZONE_PROJECT_MAP: Record<
  BiomeZoneId,
  {
    project: TerraformingProjectType;
    labelFa: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  arid_desert: {
    project: 'desert_to_forest',
    labelFa: 'تبدیل به جنگل',
    icon: Trees,
  },
  coastal_basin: {
    project: 'create_artificial_ocean',
    labelFa: 'ساخت اقیانوس مصنوعی',
    icon: Waves,
  },
  frozen_tundra: {
    project: 'thaw_tundra',
    labelFa: 'ذوب توندرا',
    icon: Sprout,
  },
  barren_crater: {
    project: 'green_crater',
    labelFa: 'سبزسازی دهانه',
    icon: Mountain,
  },
};

function getHabitabilityTone(score: number): {
  textClass: string;
  barClass: string;
  symbol: string;
} {
  if (score >= 80) {
    return {
      textClass: 'text-emerald-300',
      barClass: 'bg-emerald-500',
      symbol: '●',
    };
  }
  if (score >= 50) {
    return {
      textClass: 'text-cyan-300',
      barClass: 'bg-cyan-500',
      symbol: '▲',
    };
  }
  return {
    textClass: 'text-amber-300',
    barClass: 'bg-amber-500',
    symbol: '◆',
  };
}

export const TerraformingClimatePanel: React.FC<
  TerraformingClimatePanelProps
> = ({
  climate,
  resources,
  onUpgradeClimateEngine,
  onExecuteProject,
  onSetWeatherMode,
}) => {
  const safeEnergy = Number.isFinite(resources.energy)
    ? Math.max(0, resources.energy)
    : 0;
  const safeMaterials = Number.isFinite(resources.materials)
    ? Math.max(0, resources.materials)
    : 0;

  const report = evaluateClimateHabitability(climate);
  const tone = getHabitabilityTone(report.habitabilityScore);

  const upgradeCost = getClimateEngineUpgradeCost(climate.climateEngineLevel);
  const isEngineMaxed = climate.climateEngineLevel >= MAX_CLIMATE_ENGINE_LEVEL;
  const canAffordUpgrade =
    !isEngineMaxed &&
    safeEnergy >= upgradeCost.energy &&
    safeMaterials >= upgradeCost.materials;

  return (
    <div dir="rtl" className="space-y-4 text-right text-slate-100">
      {/* ۱. شاخص اقلیم و زیستپذیری (Climate Overview Bar) */}
      <section className="rounded-xl border border-slate-700/80 bg-slate-900/90 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-950/50 text-cyan-300">
              <Globe className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100">
                شاخص اقلیم و زیستپذیری
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                <span className={`font-semibold ${tone.textClass}`}>
                  {tone.symbol} {report.statusFa}
                </span>
                <span className="mx-1.5 text-slate-600" aria-hidden="true">
                  ·
                </span>
                سطح دستگاه:{' '}
                <span className="font-mono font-semibold text-cyan-300 tabular-nums">
                  {climate.climateEngineLevel}/{MAX_CLIMATE_ENGINE_LEVEL}
                </span>
                <span className="mx-1.5 text-slate-600" aria-hidden="true">
                  ·
                </span>
                پروژه‌ها:{' '}
                <span className="font-mono text-slate-200 tabular-nums">
                  {climate.completedProjectsCount}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={!canAffordUpgrade}
            onClick={onUpgradeClimateEngine}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
              isEngineMaxed
                ? 'cursor-default border border-emerald-500/30 bg-emerald-950/40 text-emerald-300'
                : canAffordUpgrade
                ? 'cursor-pointer bg-cyan-600 text-slate-950 hover:bg-cyan-500'
                : 'cursor-not-allowed border border-slate-700/70 bg-slate-800/70 text-slate-400'
            }`}
          >
            <ArrowUpCircle className="h-4 w-4 shrink-0" />
            {isEngineMaxed ? (
              <span>حداکثر سطح دستگاه</span>
            ) : (
              <span>
                ارتقای اقلیم ({upgradeCost.energy} انرژی · {upgradeCost.materials} مصالح)
              </span>
            )}
          </button>
        </div>

        {/* Habitability Bar */}
        <div className="mt-3">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="text-slate-400">امتیاز زیستپذیری سیاره</span>
            <span
              className={`font-mono font-bold tabular-nums ${tone.textClass}`}
            >
              {report.habitabilityScore}/100
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-950">
            <div
              className={`h-full transition-all duration-200 ${tone.barClass}`}
              style={{
                width: `${Math.min(100, Math.max(0, report.habitabilityScore))}%`,
              }}
            />
          </div>
        </div>

        {/* Core Climate Metrics */}
        <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-800 pt-3 sm:grid-cols-5">
          <div className="border-slate-800 sm:border-l sm:pl-3">
            <div className="text-xs text-slate-400">امتیاز زیستپذیری</div>
            <div
              className={`mt-0.5 font-mono text-base font-bold tabular-nums ${tone.textClass}`}
            >
              {report.habitabilityScore}
            </div>
          </div>

          <div className="border-slate-800 sm:border-l sm:pl-3">
            <div className="text-xs text-slate-400">دمای سیاره (°C)</div>
            <div className="mt-0.5 inline-flex items-center gap-1 font-mono text-base font-bold text-slate-100 tabular-nums">
              <Thermometer className="h-3.5 w-3.5 text-amber-400" />
              <span dir="ltr">{climate.globalTemperatureC}°C</span>
            </div>
          </div>

          <div className="border-slate-800 sm:border-l sm:pl-3">
            <div className="text-xs text-slate-400">اکسیژن (%)</div>
            <div className="mt-0.5 font-mono text-base font-bold text-emerald-300 tabular-nums">
              {climate.atmosphereOxygenPercent}٪
            </div>
          </div>

          <div className="border-slate-800 sm:border-l sm:pl-3">
            <div className="text-xs text-slate-400">پوشش آب (%)</div>
            <div className="mt-0.5 inline-flex items-center gap-1 font-mono text-base font-bold text-cyan-300 tabular-nums">
              <Droplets className="h-3.5 w-3.5 text-cyan-400" />
              <span>{climate.waterCoveragePercent}٪</span>
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1">
            <div className="text-xs text-slate-400">بونوس غذا</div>
            <div className="mt-0.5 font-mono text-base font-bold text-lime-300 tabular-nums">
              +{report.foodOutputBonusPercent}٪
            </div>
          </div>
        </div>
      </section>

      {/* ۲. کنترل آبوهوای سیاره (Weather Control) */}
      <section className="rounded-xl border border-slate-700/80 bg-slate-900/90 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-slate-100">
              کنترل آبوهوای سیاره
            </h4>
            <p className="mt-0.5 text-xs text-slate-400">
              نگهداری:{' '}
              <span className="font-mono font-semibold text-cyan-300 tabular-nums">
                {report.energyUpkeepPerYear}
              </span>{' '}
              انرژی/سال
            </p>
          </div>
          <div className="flex items-center gap-3 font-mono text-xs text-slate-400 tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Zap className="h-3.5 w-3.5 text-cyan-400" />
              {Math.floor(safeEnergy)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Package className="h-3.5 w-3.5 text-amber-400" />
              {Math.floor(safeMaterials)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {WEATHER_OPTIONS.map((option) => {
            const Icon = option.icon;
            const isActive = climate.activeWeatherMode === option.mode;
            const modeUpkeep = evaluateClimateHabitability({
              ...climate,
              activeWeatherMode: option.mode,
            }).energyUpkeepPerYear;

            return (
              <button
                key={option.mode}
                type="button"
                aria-pressed={isActive}
                onClick={() => onSetWeatherMode(option.mode)}
                className={`flex min-h-[68px] cursor-pointer flex-col items-start justify-between rounded-lg border px-3 py-2 text-right transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                  isActive
                    ? 'border-cyan-400 bg-cyan-950/50 text-cyan-100'
                    : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-600 hover:bg-slate-800/70'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap">
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isActive ? 'text-cyan-300' : 'text-slate-400'
                      }`}
                    />
                    <span>{option.labelFa}</span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                    {modeUpkeep === 0 ? '۰' : `-${modeUpkeep}`}/سال
                  </span>
                </div>
                <span className="mt-1 text-[11px] text-slate-400">
                  {option.effectFa}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* ۳. مناطق و پروژه‌های شکل‌دهی زمین (Biome Zones) */}
      <section className="rounded-xl border border-slate-700/80 bg-slate-900/90 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-slate-100">
            مناطق و پروژه‌های شکل‌دهی زمین
          </h4>
          <span className="text-xs text-slate-400 font-mono tabular-nums">
            {climate.zones.filter((z) => z.terraformed).length}/
            {climate.zones.length} منطقه احیاشده
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {climate.zones.map((zone) => {
            const projectConfig = ZONE_PROJECT_MAP[zone.id];
            const ProjectIcon = projectConfig.icon;
            const projectCost = getTerraformingProjectCost(
              projectConfig.project
            );
            const canAffordProject =
              safeEnergy >= projectCost.energy &&
              safeMaterials >= projectCost.materials;
            const disabled = zone.terraformed || !canAffordProject;

            return (
              <article
                key={zone.id}
                className="flex flex-col justify-between rounded-lg border border-slate-800 bg-slate-950/70 p-3.5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h5 className="text-sm font-bold text-slate-100">
                      {zone.nameFa}
                    </h5>
                    <span
                      className={`text-xs font-medium whitespace-nowrap ${
                        BIOME_TEXT_CLASS[zone.currentBiome]
                      }`}
                    >
                      {BIOME_LABEL_FA[zone.currentBiome]}
                    </span>
                  </div>

                  <div className="mt-1 flex items-center gap-1.5 text-[11px]">
                    <span
                      className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${
                        zone.terraformed ? 'bg-emerald-400' : 'bg-slate-500'
                      }`}
                      aria-hidden="true"
                    />
                    <span
                      className={
                        zone.terraformed
                          ? 'text-emerald-300 font-medium'
                          : 'text-slate-400'
                      }
                    >
                      {zone.terraformed ? 'احیاشده' : 'قابل احیا'}
                    </span>
                  </div>

                  {/* Fertility & Water Metrics */}
                  <div className="mt-3 space-y-2 border-y border-slate-800/80 py-2.5">
                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">حاصلخیزی خاک</span>
                        <span className="font-mono font-semibold text-emerald-300 tabular-nums">
                          {zone.fertilityPercent}٪
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full bg-emerald-500 transition-all duration-200"
                          style={{
                            width: `${Math.min(100, Math.max(0, zone.fertilityPercent))}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">پوشش آب منطقه</span>
                        <span className="font-mono font-semibold text-cyan-300 tabular-nums">
                          {zone.waterCoveragePercent}٪
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full bg-cyan-500 transition-all duration-200"
                          style={{
                            width: `${Math.min(100, Math.max(0, zone.waterCoveragePercent))}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Targeted Project Action */}
                <div className="mt-3">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      onExecuteProject(zone.id, projectConfig.project)
                    }
                    className={`inline-flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                      zone.terraformed
                        ? 'cursor-default border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                        : canAffordProject
                        ? 'cursor-pointer border-cyan-500/50 bg-cyan-600 text-slate-950 hover:bg-cyan-500'
                        : 'cursor-not-allowed border-slate-800 bg-slate-900 text-slate-500'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      {zone.terraformed ? (
                        <Check className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <ProjectIcon className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>
                        {zone.terraformed
                          ? `${projectConfig.labelFa} (انجام شد)`
                          : projectConfig.labelFa}
                      </span>
                    </span>
                    {!zone.terraformed && (
                      <span className="font-mono text-[11px] tabular-nums whitespace-nowrap">
                        {projectCost.energy} انرژی · {projectCost.materials}{' '}
                        مصالح
                      </span>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default TerraformingClimatePanel;
