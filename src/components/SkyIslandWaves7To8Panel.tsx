/**
 * @file SkyIslandWaves7To8Panel.tsx
 * @description Mobile-first RTL management panel inside `SkyIslandHubModal`
 * for Roadmap 4 — Wave 7 (Green Gardens & Decor, Phases 31–35) and Wave 8 (Seasons & Ambient Life, Phases 36–40).
 */

import React, { useMemo, useState } from 'react';
import { Hammer, Lock, RefreshCw, Sparkles, Trees } from 'lucide-react';
import type { SkyIslandSaveLike } from '../utils/skyIsland/skyIslandCoreEngine';
import {
  computeDistrictSnapshot,
  constructDistrict,
  loadDistrictState,
  maintainDistrict,
  setDistrictMode,
  type SkyIslandDistrictConfig,
} from '../utils/skyIsland/skyIslandDistrictFactory';
import { CITY_FOLIAGE_CONFIG } from '../utils/skyIsland/cityFoliageInstancer';
import { HEDGES_FLOWERBEDS_CONFIG } from '../utils/skyIsland/hedgesAndFlowerbeds';
import { CITY_DECOR_PROPS_CONFIG } from '../utils/skyIsland/cityDecorPropsPack';
import { COSMETIC_GUARD_CONFIG } from '../utils/skyIsland/cosmeticStateGuard';
import { DECOR_SNAP_CONFIG } from '../utils/skyIsland/decorSnapPlacement';
import { CITY_SEASON_PALETTE_CONFIG } from '../utils/skyIsland/citySeasonPaletteEngine';
import { CITY_DUSK_GLOW_CONFIG } from '../utils/skyIsland/cityDuskGlowSystem';
import { CITY_AMBIENT_LIFE_CONFIG } from '../utils/skyIsland/cityAmbientLifeEngine';
import { BUILDING_UPGRADE_VFX_CONFIG } from '../utils/skyIsland/buildingUpgradeVfx';
import {
  CITY_BEAUTY_SYNC_CONFIG,
  computeBeautyVisualSyncProfile,
} from '../utils/skyIsland/cityBeautyVisualSync';

export interface SkyIslandWaves7To8PanelProps {
  saveId?: string | null;
  saveLike: SkyIslandSaveLike;
  priorWavesCompletedCount: number;
}

const WAVE_7_8_CONFIGS: readonly SkyIslandDistrictConfig<string>[] = Object.freeze([
  CITY_FOLIAGE_CONFIG as SkyIslandDistrictConfig<string>,
  HEDGES_FLOWERBEDS_CONFIG as SkyIslandDistrictConfig<string>,
  CITY_DECOR_PROPS_CONFIG as SkyIslandDistrictConfig<string>,
  COSMETIC_GUARD_CONFIG as SkyIslandDistrictConfig<string>,
  DECOR_SNAP_CONFIG as SkyIslandDistrictConfig<string>,
  CITY_SEASON_PALETTE_CONFIG as SkyIslandDistrictConfig<string>,
  CITY_DUSK_GLOW_CONFIG as SkyIslandDistrictConfig<string>,
  CITY_AMBIENT_LIFE_CONFIG as SkyIslandDistrictConfig<string>,
  BUILDING_UPGRADE_VFX_CONFIG as SkyIslandDistrictConfig<string>,
  CITY_BEAUTY_SYNC_CONFIG as SkyIslandDistrictConfig<string>,
]);

function fmtFa(n: number): string {
  return Math.round(n).toLocaleString('fa-IR');
}

export const SkyIslandWaves7To8Panel: React.FC<SkyIslandWaves7To8PanelProps> = ({
  saveId,
  saveLike,
  priorWavesCompletedCount,
}) => {
  const [tick, setTick] = useState(0);
  const [activeWaveTab, setActiveWaveTab] = useState<7 | 8>(7);

  const items = useMemo(() => {
    let runningBuilt = Math.max(0, priorWavesCompletedCount);
    return WAVE_7_8_CONFIGS.map((config, idx) => {
      const state = loadDistrictState(config, saveId);
      const requiredPrereqs = 30 + idx;
      const snapshot = computeDistrictSnapshot(
        config,
        saveLike,
        state,
        runningBuilt,
        requiredPrereqs,
      );
      if (state.isConstructed) runningBuilt += 1;
      return { config, state, snapshot };
    });
  }, [saveId, saveLike, priorWavesCompletedCount, tick]);

  const beautySyncItem = items[items.length - 1];
  const beautyProfile = useMemo(() => {
    const builtDecorCount = items.slice(0, 5).filter((i) => i.state.isConstructed).length;
    return computeBeautyVisualSyncProfile(
      beautySyncItem?.state.integrityPercent ?? 80,
      builtDecorCount,
    );
  }, [items, beautySyncItem]);

  const visibleItems = items.filter((item) => item.config.waveNumber === activeWaveTab);

  return (
    <section
      aria-label="موج ۷ و ۸ شهر جزیره شناور"
      className="space-y-3 rounded-2xl border border-emerald-400/30 bg-slate-900/75 p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trees className="h-4 w-4 text-emerald-300" />
          <h3 className="text-xs font-black text-emerald-100 sm:text-sm">
            باغ‌شهر آسمانی، فصل‌ها و پویایی (موج ۷ و ۸)
          </h3>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveWaveTab(7);
            }}
            className={`min-h-[44px] rounded-xl px-3 text-xs font-extrabold transition ${
              activeWaveTab === 7
                ? 'bg-emerald-500/25 text-emerald-100 ring-1 ring-emerald-400/60'
                : 'bg-slate-800/80 text-slate-300'
            }`}
          >
            موج ۷: فضای سبز
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveWaveTab(8);
            }}
            className={`min-h-[44px] rounded-xl px-3 text-xs font-extrabold transition ${
              activeWaveTab === 8
                ? 'bg-amber-500/25 text-amber-100 ring-1 ring-amber-400/60'
                : 'bg-slate-800/80 text-slate-300'
            }`}
          >
            موج ۸: فصل و پویایی
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/20 bg-emerald-950/30 px-3 py-2 text-[11px] text-emerald-100">
        <span>شاخص زیبایی باغ‌شهر: {fmtFa(beautyProfile.beautyScore)}٪ ({beautyProfile.tierLabelFa})</span>
        <span className="tabular-nums text-emerald-300">
          ضریب سرسبزی ×{beautyProfile.lushnessFactor.toFixed(2)} · زلالی آب {fmtFa(beautyProfile.waterClarityRatio * 100)}٪
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {visibleItems.map(({ config, state, snapshot }) => (
          <div
            key={config.districtId}
            className="flex flex-col justify-between gap-2 rounded-xl border border-slate-700/70 bg-slate-950/65 p-3"
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-slate-100">
                  فاز {fmtFa(config.phaseNumber)} — {config.titleFa}
                </span>
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                    state.isConstructed
                      ? 'bg-emerald-500/20 text-emerald-200'
                      : snapshot.isUnlocked
                        ? 'bg-amber-500/20 text-amber-200'
                        : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {state.isConstructed ? 'فعال' : snapshot.isUnlocked ? 'آماده ساخت' : 'قفل'}
                </span>
              </div>
              <p className="text-[11px] leading-5 text-slate-300">{config.subtitleFa}</p>
              <p className="text-[10px] leading-4 text-slate-400">{config.loreSummaryFa}</p>
            </div>

            <div className="space-y-2 pt-1">
              {!state.isConstructed ? (
                <button
                  type="button"
                  disabled={!snapshot.isUnlocked}
                  onClick={(e) => {
                    e.stopPropagation();
                    constructDistrict(config, saveId);
                    setTick((t) => t + 1);
                  }}
                  className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600/85 px-3 text-xs font-black text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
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
                          onClick={(e) => {
                            e.stopPropagation();
                            setDistrictMode(config, saveId, modeKey);
                            setTick((t) => t + 1);
                          }}
                          className={`min-h-[36px] flex-1 rounded-lg px-2 text-[10px] font-bold transition ${
                            active
                              ? 'bg-emerald-500/30 text-emerald-100 ring-1 ring-emerald-400/60'
                              : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700/80'
                          }`}
                        >
                          {preset.shortLabelFa}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10px] text-slate-300">
                    <span className="flex items-center gap-1">
                      <Sparkles className="h-3 w-3 text-amber-300" />
                      سلامت: {fmtFa(state.integrityPercent)}٪ · بهره‌وری {fmtFa(snapshot.efficiencyFactor * 100)}٪
                    </span>
                    {state.integrityPercent < 100 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          maintainDistrict(config, saveId);
                          setTick((t) => t + 1);
                        }}
                        className="flex min-h-[32px] items-center gap-1 rounded-lg bg-slate-800 px-2 text-[10px] font-bold text-emerald-200 hover:bg-slate-700"
                      >
                        <RefreshCw className="h-3 w-3" />
                        نگهداری
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};

export default SkyIslandWaves7To8Panel;
