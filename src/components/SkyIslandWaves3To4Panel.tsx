/**
 * @file SkyIslandWaves3To4Panel.tsx
 * @description Mobile-first RTL management panel inside `SkyIslandHubModal`
 * for Roadmap 4 — Wave 3 (Streets & Layout, Phases 11–15) and Wave 4 (Residential & Golden, Phases 16–20).
 */

import React, { useMemo, useState } from 'react';
import { Building2, Crown, Hammer, Home, Lock, RefreshCw, Sparkles, Users } from 'lucide-react';
import type { SkyIslandSaveLike } from '../utils/skyIsland/skyIslandCoreEngine';
import {
  computeDistrictSnapshot,
  constructDistrict,
  loadDistrictState,
  maintainDistrict,
  setDistrictMode,
  upgradeDistrictLevel,
  type SkyIslandDistrictConfig,
} from '../utils/skyIsland/skyIslandDistrictFactory';
import { RADIAL_ROAD_CONFIG } from '../utils/skyIsland/radialRoadNetwork';
import { CENTRAL_PLAZA_CONFIG } from '../utils/skyIsland/centralPlazaTerrace';
import { ROAD_CURBS_CONFIG } from '../utils/skyIsland/roadCurbDetails';
import { SMART_PLOTS_CONFIG } from '../utils/skyIsland/smartPlotAlignmentGrid';
import { CITY_CITIZENS_CONFIG } from '../utils/skyIsland/instancedCityCitizens';
import { GRAND_TOWN_HALL_CONFIG } from '../utils/skyIsland/grandTownHallMesh';
import { RESIDENTIAL_PACK_CONFIG } from '../utils/skyIsland/residentialHousePack';
import { HOUSE_VISUALS_CONFIG, resolveHouseLevelVisualSpec } from '../utils/skyIsland/houseLevelVisuals';
import { GOLDEN_DOMES_CONFIG } from '../utils/skyIsland/goldenDomeMonuments';
import { NEIGHBORHOOD_PROPS_CONFIG } from '../utils/skyIsland/neighborhoodPropsInstancer';

export interface SkyIslandWaves3To4PanelProps {
  saveId?: string | null;
  saveLike: SkyIslandSaveLike;
  wave2CompletedCount: number;
}

const WAVE_3_4_CONFIGS: readonly SkyIslandDistrictConfig<string>[] = Object.freeze([
  RADIAL_ROAD_CONFIG as SkyIslandDistrictConfig<string>,
  CENTRAL_PLAZA_CONFIG as SkyIslandDistrictConfig<string>,
  ROAD_CURBS_CONFIG as SkyIslandDistrictConfig<string>,
  SMART_PLOTS_CONFIG as SkyIslandDistrictConfig<string>,
  CITY_CITIZENS_CONFIG as SkyIslandDistrictConfig<string>,
  GRAND_TOWN_HALL_CONFIG as SkyIslandDistrictConfig<string>,
  RESIDENTIAL_PACK_CONFIG as SkyIslandDistrictConfig<string>,
  HOUSE_VISUALS_CONFIG as SkyIslandDistrictConfig<string>,
  GOLDEN_DOMES_CONFIG as SkyIslandDistrictConfig<string>,
  NEIGHBORHOOD_PROPS_CONFIG as SkyIslandDistrictConfig<string>,
]);

function fmtFa(n: number): string {
  return Math.round(n).toLocaleString('fa-IR');
}

export const SkyIslandWaves3To4Panel: React.FC<SkyIslandWaves3To4PanelProps> = ({
  saveId,
  saveLike,
  wave2CompletedCount,
}) => {
  const [tick, setTick] = useState(0);
  const [activeWaveTab, setActiveWaveTab] = useState<3 | 4>(3);

  const items = useMemo(() => {
    let runningBuilt = Math.max(0, wave2CompletedCount);
    return WAVE_3_4_CONFIGS.map((config, idx) => {
      const state = loadDistrictState(config, saveId);
      const requiredPrereqs = 10 + idx;
      const snapshot = computeDistrictSnapshot(config, saveLike, state, runningBuilt, requiredPrereqs);
      if (state.isConstructed) runningBuilt += 1;
      return { config, state, snapshot };
    });
  }, [saveId, saveLike, wave2CompletedCount, tick]);

  const visibleItems = items.filter((item) => item.config.waveNumber === activeWaveTab);

  return (
    <section
      aria-label="موج ۳ و ۴ شهر جزیره شناور"
      className="space-y-3 rounded-2xl border border-amber-400/30 bg-slate-900/75 p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Crown className="h-4 w-4 text-amber-300" />
          <h3 className="text-xs font-black text-amber-100 sm:text-sm">
            توسعه شهری جزیره شناور (موج ۳ و ۴)
          </h3>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveWaveTab(3);
            }}
            className={`min-h-[44px] rounded-xl px-3 text-xs font-extrabold transition ${
              activeWaveTab === 3
                ? 'bg-cyan-500/25 text-cyan-100 ring-1 ring-cyan-400/60'
                : 'bg-slate-800/80 text-slate-300'
            }`}
          >
            موج ۳: خیابان و چیدمان
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveWaveTab(4);
            }}
            className={`min-h-[44px] rounded-xl px-3 text-xs font-extrabold transition ${
              activeWaveTab === 4
                ? 'bg-amber-500/25 text-amber-100 ring-1 ring-amber-400/60'
                : 'bg-slate-800/80 text-slate-300'
            }`}
          >
            موج ۴: مسکونی و طلایی
          </button>
        </div>
      </div>

      <div className="space-y-2.5">
        {visibleItems.map(({ config, state, snapshot }) => {
          const activePreset = config.presets[state.mode];
          const isHouseEvolution = config.districtId === HOUSE_VISUALS_CONFIG.districtId;
          const houseTier = isHouseEvolution ? resolveHouseLevelVisualSpec(state.level) : null;

          return (
            <div
              key={config.districtId}
              className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/65 p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-black text-slate-100">
                    {config.waveNumber === 3 ? (
                      <Users className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
                    ) : isHouseEvolution ? (
                      <Home className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    ) : (
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    )}
                    <span className="truncate">{config.titleFa}</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-5 text-slate-300">{config.loreSummaryFa}</p>
                </div>
                <span className="shrink-0 rounded-lg bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                  فاز {fmtFa(config.phaseNumber)}
                </span>
              </div>

              {!state.isConstructed ? (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="text-[11px] text-slate-400">
                    هزینه: {fmtFa(config.buildCost.gold)} سکه · {fmtFa(config.buildCost.energy)} انرژی ·{' '}
                    {fmtFa(config.buildCost.manaStones)} سنگ مانا
                  </div>
                  <button
                    type="button"
                    disabled={!snapshot.isUnlocked}
                    onClick={(e) => {
                      e.stopPropagation();
                      constructDistrict(config, saveId);
                      setTick((v) => v + 1);
                    }}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-black transition ${
                      snapshot.isUnlocked
                        ? 'bg-emerald-500/25 text-emerald-100 ring-1 ring-emerald-400/60 hover:bg-emerald-500/35'
                        : 'cursor-not-allowed bg-slate-800/70 text-slate-500'
                    }`}
                  >
                    {snapshot.isUnlocked ? (
                      <>
                        <Hammer className="h-3.5 w-3.5" />
                        احداث فاز {fmtFa(config.phaseNumber)}
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5" />
                        نیازمند تکمیل فاز قبلی
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="space-y-2 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-cyan-200">
                    <span>سلامت: {fmtFa(state.integrityPercent)}٪</span>
                    <span>·</span>
                    <span>هم‌افزایی: ×{snapshot.synergyMultiplier.toFixed(2)}</span>
                    {houseTier && (
                      <>
                        <span>·</span>
                        <span className="text-amber-200">{houseTier.titleFa}</span>
                      </>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {config.modeOrder.map((modeId) => {
                      const preset = config.presets[modeId];
                      const selected = state.mode === modeId;
                      return (
                        <button
                          key={modeId}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDistrictMode(config, saveId, modeId);
                            setTick((v) => v + 1);
                          }}
                          className={`min-h-[44px] rounded-xl px-2 text-[11px] font-bold transition ${
                            selected
                              ? 'bg-amber-500/25 text-amber-100 ring-1 ring-amber-400/60'
                              : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {preset.shortLabelFa}
                        </button>
                      );
                    })}
                  </div>

                  <p className="text-[11px] leading-5 text-slate-400">{activePreset.loreNoteFa}</p>

                  <div className="flex flex-wrap items-center gap-2">
                    {isHouseEvolution && state.level < (config.maxLevel ?? 1) && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          upgradeDistrictLevel(config, saveId);
                          setTick((v) => v + 1);
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-500/25 px-3 text-xs font-black text-amber-100 ring-1 ring-amber-400/50"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        ارتقای نما به سطح {fmtFa(state.level + 1)}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        maintainDistrict(config, saveId);
                        setTick((v) => v + 1);
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-slate-800 px-3 text-xs font-bold text-slate-200 hover:bg-slate-700"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      مرمت و نگهداری
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
