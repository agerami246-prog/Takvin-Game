/**
 * @file SkyIslandWaves5To6Panel.tsx
 * @description Mobile-first RTL management panel inside `SkyIslandHubModal`
 * for Roadmap 4 — Wave 5 (Science & Defense, Phases 21–25) and Wave 6 (Bio-Dome & Spaceport, Phases 26–30).
 */

import React, { useMemo, useState } from 'react';
import { Hammer, Lock, RefreshCw, Rocket, Shield, Sparkles } from 'lucide-react';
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
import { OBSERVATORY_CONFIG } from '../utils/skyIsland/observatoryBuildingMesh';
import { QUANTUM_REACTOR_CONFIG } from '../utils/skyIsland/quantumReactorMesh';
import { PLANETARY_DEFENSE_CONFIG } from '../utils/skyIsland/planetaryDefenseMesh';
import { SOLAR_ISLETS_CONFIG } from '../utils/skyIsland/solarIsletStructures';
import {
  WORKSHOP_VISUALS_CONFIG,
  resolveWorkshopLevelVisualSpec,
} from '../utils/skyIsland/workshopLevelVisuals';
import { BIO_DOME_SHELL_CONFIG } from '../utils/skyIsland/bioDomeShellMesh';
import { BIO_DOME_INTERIOR_CONFIG } from '../utils/skyIsland/bioDomeInteriorWorld';
import { SPACEPORT_PAD_CONFIG } from '../utils/skyIsland/spaceportPadMesh';
import { GALACTIC_ROCKET_CONFIG } from '../utils/skyIsland/galacticRocketMesh';
import { ROCKET_LAUNCH_CONFIG } from '../utils/skyIsland/rocketLaunchSequence';

export interface SkyIslandWaves5To6PanelProps {
  saveId?: string | null;
  saveLike: SkyIslandSaveLike;
  priorWavesCompletedCount: number;
}

const WAVE_5_6_CONFIGS: readonly SkyIslandDistrictConfig<string>[] = Object.freeze([
  OBSERVATORY_CONFIG as SkyIslandDistrictConfig<string>,
  QUANTUM_REACTOR_CONFIG as SkyIslandDistrictConfig<string>,
  PLANETARY_DEFENSE_CONFIG as SkyIslandDistrictConfig<string>,
  SOLAR_ISLETS_CONFIG as SkyIslandDistrictConfig<string>,
  WORKSHOP_VISUALS_CONFIG as SkyIslandDistrictConfig<string>,
  BIO_DOME_SHELL_CONFIG as SkyIslandDistrictConfig<string>,
  BIO_DOME_INTERIOR_CONFIG as SkyIslandDistrictConfig<string>,
  SPACEPORT_PAD_CONFIG as SkyIslandDistrictConfig<string>,
  GALACTIC_ROCKET_CONFIG as SkyIslandDistrictConfig<string>,
  ROCKET_LAUNCH_CONFIG as SkyIslandDistrictConfig<string>,
]);

function fmtFa(n: number): string {
  return Math.round(n).toLocaleString('fa-IR');
}

export const SkyIslandWaves5To6Panel: React.FC<SkyIslandWaves5To6PanelProps> = ({
  saveId,
  saveLike,
  priorWavesCompletedCount,
}) => {
  const [tick, setTick] = useState(0);
  const [activeWaveTab, setActiveWaveTab] = useState<5 | 6>(5);

  const items = useMemo(() => {
    let runningBuilt = Math.max(0, priorWavesCompletedCount);
    return WAVE_5_6_CONFIGS.map((config, idx) => {
      const state = loadDistrictState(config, saveId);
      const requiredPrereqs = 20 + idx;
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

  const visibleItems = items.filter((item) => item.config.waveNumber === activeWaveTab);

  return (
    <section
      aria-label="موج ۵ و ۶ شهر جزیره شناور"
      className="space-y-3 rounded-2xl border border-sky-400/30 bg-slate-900/75 p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Rocket className="h-4 w-4 text-sky-300" />
          <h3 className="text-xs font-black text-sky-100 sm:text-sm">
            گسترش علمی، دفاعی و فضایی (موج ۵ و ۶)
          </h3>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveWaveTab(5);
            }}
            className={`min-h-[44px] rounded-xl px-3 text-xs font-extrabold transition ${
              activeWaveTab === 5
                ? 'bg-sky-500/25 text-sky-100 ring-1 ring-sky-400/60'
                : 'bg-slate-800/80 text-slate-300'
            }`}
          >
            موج ۵: علمی و دفاعی
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveWaveTab(6);
            }}
            className={`min-h-[44px] rounded-xl px-3 text-xs font-extrabold transition ${
              activeWaveTab === 6
                ? 'bg-emerald-500/25 text-emerald-100 ring-1 ring-emerald-400/60'
                : 'bg-slate-800/80 text-slate-300'
            }`}
          >
            موج ۶: زیستگاه و فضا
          </button>
        </div>
      </div>

      <div className="space-y-2.5">
        {visibleItems.map(({ config, state, snapshot }) => {
          const activePreset = config.presets[state.mode];
          const isWorkshopVisuals = config.districtId === 'workshop_level_visuals';
          const workshopSpec = isWorkshopVisuals ? resolveWorkshopLevelVisualSpec(state.level) : null;

          return (
            <div
              key={config.districtId}
              className="rounded-xl border border-slate-700/70 bg-slate-950/65 p-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    {config.waveNumber === 5 ? (
                      <Shield className="h-3.5 w-3.5 text-sky-300" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
                    )}
                    <span className="text-xs font-black text-white">
                      فاز {fmtFa(config.phaseNumber)} · {config.titleFa}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-300">
                    {config.loreSummaryFa}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    state.isConstructed
                      ? 'bg-emerald-500/20 text-emerald-200'
                      : snapshot.isUnlocked
                        ? 'bg-sky-500/20 text-sky-200'
                        : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {state.isConstructed
                    ? `ساخته‌شده · هم‌افزایی ×${snapshot.synergyMultiplier.toFixed(2)}`
                    : snapshot.isUnlocked
                      ? 'آماده ساخت'
                      : 'قفل (پیش‌نیاز + عمارت سطح ۵)'}
                </span>
              </div>

              {workshopSpec && state.isConstructed && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-sky-500/10 px-2.5 py-1.5 text-[11px] text-sky-100">
                  <span>{workshopSpec.badgeFa}</span>
                  {state.level < (config.maxLevel ?? 10) && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        upgradeDistrictLevel(config, saveId, Date.now());
                        setTick((t) => t + 1);
                      }}
                      className="min-h-[36px] rounded-lg bg-sky-500/25 px-2.5 text-[11px] font-bold text-sky-100 hover:bg-sky-500/35"
                    >
                      ارتقا به سطح {fmtFa(state.level + 1)}
                    </button>
                  )}
                </div>
              )}

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                {!state.isConstructed ? (
                  <button
                    type="button"
                    disabled={!snapshot.isUnlocked}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!snapshot.isUnlocked) return;
                      constructDistrict(config, saveId, Date.now());
                      setTick((t) => t + 1);
                    }}
                    className={`flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold transition ${
                      snapshot.isUnlocked
                        ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                        : 'cursor-not-allowed bg-slate-800 text-slate-500'
                    }`}
                  >
                    {snapshot.isUnlocked ? <Hammer className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                    <span>
                      ساخت ({fmtFa(config.buildCost.gold)} طلا · {fmtFa(config.buildCost.energy)} انرژی)
                    </span>
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {config.modeOrder.map((modeId) => {
                      const preset = config.presets[modeId];
                      const active = state.mode === modeId;
                      return (
                        <button
                          key={modeId}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDistrictMode(config, saveId, modeId, Date.now());
                            setTick((t) => t + 1);
                          }}
                          className={`min-h-[40px] rounded-lg px-2.5 text-[11px] font-bold transition ${
                            active
                              ? 'bg-sky-500/25 text-sky-100 ring-1 ring-sky-400/60'
                              : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {preset.shortLabelFa}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        maintainDistrict(config, saveId, Date.now());
                        setTick((t) => t + 1);
                      }}
                      className="flex min-h-[40px] items-center gap-1 rounded-lg bg-slate-800 px-2.5 text-[11px] font-bold text-slate-200 hover:bg-slate-700"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>پایداری {fmtFa(state.integrityPercent)}٪</span>
                    </button>
                  </div>
                )}

                {activePreset && state.isConstructed && (
                  <span className="text-[10px] text-slate-400">{activePreset.loreNoteFa}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

export default SkyIslandWaves5To6Panel;
