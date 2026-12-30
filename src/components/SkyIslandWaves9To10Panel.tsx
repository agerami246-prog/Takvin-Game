/**
 * @file SkyIslandWaves9To10Panel.tsx
 * @description Mobile-first RTL management panel inside `SkyIslandHubModal`
 * for Roadmap 4 — Wave 9 (Glass HUD & Responsive Layout, Phases 41–45)
 * and Wave 10 (Final Optimization, Hybrid GLB & Stress Seal, Phases 46–50).
 */

import React, { useMemo, useState } from 'react';
import { Award, Hammer, Layers, Lock, RefreshCw, Sparkles } from 'lucide-react';
import type { SkyIslandSaveLike } from '../utils/skyIsland/skyIslandCoreEngine';
import {
  computeDistrictSnapshot,
  constructDistrict,
  loadDistrictState,
  maintainDistrict,
  setDistrictMode,
  type SkyIslandDistrictConfig,
} from '../utils/skyIsland/skyIslandDistrictFactory';
import { CITY_TOP_GLASS_HUD_CONFIG } from '../utils/skyIsland/cityTopGlassHudEngine';
import { CITY_TOAST_BANNER_CONFIG } from '../utils/skyIsland/cityToastBannerEngine';
import { CITY_BOTTOM_DOCK_CONFIG } from '../utils/skyIsland/cityBottomDockEngine';
import { CITY_SIDE_WIDGETS_CONFIG } from '../utils/skyIsland/citySideWidgetsEngine';
import { CITY_HUD_RESPONSIVE_CONFIG } from '../utils/skyIsland/cityHudResponsiveLayout';
import {
  CITY_DRAW_CALL_BATCHER_CONFIG,
  computeCityDrawCallReport,
} from '../utils/skyIsland/cityDrawCallBatcher';
import { CITY_THERMAL_LOD_CONFIG } from '../utils/skyIsland/cityThermalLodBridge';
import { HYBRID_GLB_LOADER_CONFIG } from '../utils/skyIsland/hybridGlbBuildingLoader';
import { CITY_PERSISTENCE_AUDIT_CONFIG } from '../utils/skyIsland/cityVisualPersistenceTest';
import {
  CITY_FINAL_STRESS_CONFIG,
  runCityFinalStressCertification,
} from '../utils/skyIsland/cityFinalStressCertification';

export interface SkyIslandWaves9To10PanelProps {
  saveId?: string | null;
  saveLike: SkyIslandSaveLike;
  priorWavesCompletedCount: number;
}

const WAVE_9_10_CONFIGS: readonly SkyIslandDistrictConfig<string>[] = Object.freeze([
  CITY_TOP_GLASS_HUD_CONFIG as SkyIslandDistrictConfig<string>,
  CITY_TOAST_BANNER_CONFIG as SkyIslandDistrictConfig<string>,
  CITY_BOTTOM_DOCK_CONFIG as SkyIslandDistrictConfig<string>,
  CITY_SIDE_WIDGETS_CONFIG as SkyIslandDistrictConfig<string>,
  CITY_HUD_RESPONSIVE_CONFIG as SkyIslandDistrictConfig<string>,
  CITY_DRAW_CALL_BATCHER_CONFIG as SkyIslandDistrictConfig<string>,
  CITY_THERMAL_LOD_CONFIG as SkyIslandDistrictConfig<string>,
  HYBRID_GLB_LOADER_CONFIG as SkyIslandDistrictConfig<string>,
  CITY_PERSISTENCE_AUDIT_CONFIG as SkyIslandDistrictConfig<string>,
  CITY_FINAL_STRESS_CONFIG as SkyIslandDistrictConfig<string>,
]);

function fmtFa(n: number): string {
  return Math.round(n).toLocaleString('fa-IR');
}

export const SkyIslandWaves9To10Panel: React.FC<SkyIslandWaves9To10PanelProps> = ({
  saveId,
  saveLike,
  priorWavesCompletedCount,
}) => {
  const [tick, setTick] = useState(0);
  const [activeWaveTab, setActiveWaveTab] = useState<9 | 10>(9);

  const items = useMemo(() => {
    void tick;
    return WAVE_9_10_CONFIGS.map((config) => {
      const state = loadDistrictState(config, saveId);
      const snapshot = computeDistrictSnapshot(config, saveLike, state, priorWavesCompletedCount, 40);
      return { config, state, snapshot };
    });
  }, [saveId, saveLike, priorWavesCompletedCount, tick]);

  const builtCount = items.filter((i) => i.state.isConstructed).length;
  const dcReport = useMemo(() => computeCityDrawCallReport(10, 'aggressive_instancing'), []);
  const finalCert = useMemo(() => runCityFinalStressCertification('gold_master_seal'), []);
  const visibleItems = items.filter((i) => i.config.waveNumber === activeWaveTab);

  return (
    <section
      aria-label="مدیریت موج نهم و دهم جزیره شناور"
      className="space-y-3 rounded-2xl border border-amber-400/35 bg-slate-900/80 p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Award className="h-4 w-4 text-amber-300" aria-hidden="true" />
          <h3 className="text-xs font-black text-amber-100 sm:text-sm">
            آینه آسمان و مُهر تکامل شهر (موج ۹ و ۱۰)
          </h3>
        </div>
        <span className="rounded-lg bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold tabular-nums text-amber-200">
          {fmtFa(builtCount)} از ۱۰ فعال
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-950/25 px-3 py-2 text-[11px]">
        <span className="font-bold text-amber-200">
          {finalCert.sealTitleFa}
        </span>
        <span className="font-black text-emerald-200">
          بار رندر شهر کامل: {fmtFa(dcReport.totalDrawCalls)} (زیر سقف ۱۰۰)
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setActiveWaveTab(9)}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-black transition ${
            activeWaveTab === 9
              ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
              : 'border-slate-700 bg-slate-950/60 text-slate-300 hover:border-cyan-500/40'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          موج ۹: نوار شیشه‌ای
        </button>
        <button
          type="button"
          onClick={() => setActiveWaveTab(10)}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-black transition ${
            activeWaveTab === 10
              ? 'border-amber-400 bg-amber-500/20 text-amber-100'
              : 'border-slate-700 bg-slate-950/60 text-slate-300 hover:border-amber-500/40'
          }`}
        >
          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
          موج ۱۰: تکامل نهایی
        </button>
      </div>

      <div className="space-y-2.5">
        {visibleItems.map(({ config, state, snapshot }) => (
          <div
            key={config.districtId}
            className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/75 p-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-black text-slate-100">
                  فاز {fmtFa(config.phaseNumber)} — {config.titleFa}
                </div>
                <p className="mt-0.5 text-[11px] leading-5 text-slate-400">
                  {config.subtitleFa}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                  state.isConstructed
                    ? 'bg-emerald-500/20 text-emerald-200'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {state.isConstructed ? `پایداری ${fmtFa(state.integrityPercent)}٪` : 'آماده ساخت'}
              </span>
            </div>

            {!state.isConstructed ? (
              <button
                type="button"
                disabled={!snapshot.isUnlocked}
                onClick={() => {
                  constructDistrict(config, saveId);
                  setTick((t) => t + 1);
                }}
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-amber-600/85 px-3 text-xs font-black text-white transition hover:bg-amber-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
              >
                {snapshot.isUnlocked ? <Hammer className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                {snapshot.isUnlocked
                  ? `ساخت (${fmtFa(config.buildCost.gold)} طلا)`
                  : `نیازمند عمارت سطح ${fmtFa(config.minMainHouseLevel ?? 5)}`}
              </button>
            ) : (
              <div className="space-y-1.5">
                <div className="flex flex-wrap gap-1">
                  {config.modeOrder.map((modeKey) => {
                    const preset = config.presets[modeKey];
                    const active = state.mode === modeKey;
                    return (
                      <button
                        key={modeKey}
                        type="button"
                        onClick={() => {
                          setDistrictMode(config, saveId, modeKey);
                          setTick((t) => t + 1);
                        }}
                        className={`min-h-[36px] flex-1 rounded-lg border px-2 text-[10px] font-bold transition ${
                          active
                            ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                            : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {preset.titleFa}
                      </button>
                    );
                  })}
                </div>
                {state.integrityPercent < 100 && (
                  <button
                    type="button"
                    onClick={() => {
                      maintainDistrict(config, saveId);
                      setTick((t) => t + 1);
                    }}
                    className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-950/40 px-3 text-[11px] font-bold text-amber-200 hover:bg-amber-900/50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    تنظیم و بازآفرینی پایداری (۱۰۰٪)
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
};
