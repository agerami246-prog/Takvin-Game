import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Droplets,
  Eye,
  Globe2,
  MapPin,
  Minus,
  Paintbrush,
  Plus,
  SlidersHorizontal,
  Snowflake,
  Sun,
  Trees,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TerraformingMinimalToolbar } from './TerraformingMinimalToolbar';
import { TerraformingZenOverlay } from './TerraformingZenOverlay';
import type { PlanetTerraformingInteractionMode } from './Planet3DTerraformingLayer';
import { useHardwareBackDismiss } from '../hooks/useHardwareBackDismiss';
import type { DayNightStageId } from '../utils/livingDayNightPaletteEngine';
import {
  MAX_PLANET_TERRAFORMING_BRUSH_RADIUS,
  MIN_PLANET_TERRAFORMING_BRUSH_RADIUS,
  PLANET_TERRAFORMING_BRUSH_PRESETS,
  resolveBrushSizePresetId,
  stepPlanetBrushRadius,
  type LiveTerraformingClimateMetrics,
} from '../utils/planetTerraformingProjectionEngine';
import {
  resolveTerraformingLiveHintFa,
  type SculptToolId,
} from '../utils/terraformingMinimalToolbarEngine';
import {
  getBiomeBrushRadiusForSize,
  resolveBiomeSculptHintFa,
  type BiomeBrushSizeId,
  type BiomeSculptToolId,
} from '../utils/terraformingBiomeSculptEngine';
import { resolveTutorialInputMode } from '../utils/tutorialSpotlightEngine';
import { buildZenScreenshotFilename } from '../utils/terraformingZenCameraEngine';

export interface Planet3DTerraformingHudProps {
  isTerraformingActive: boolean;
  activeTool: SculptToolId;
  activeBiomeTool?: BiomeSculptToolId;
  biomeUndoCount?: number;
  activeBiomeLabelFa?: string;
  safeZoneFeedbackFa?: string | null;
  interactionMode: PlanetTerraformingInteractionMode;
  dayNightStage: DayNightStageId;
  isSnowyNight: boolean;
  autoCycleEnabled: boolean;
  brushRadius: number;
  brushStrength: number;
  isZenMode: boolean;
  isZenOrbitPaused: boolean;
  isAudioMuted: boolean;
  worldViewportMode: 'city' | 'planet';
  climateMetrics: LiveTerraformingClimateMetrics;
  prefersReducedMotion: boolean;
  onSelectTool: (tool: SculptToolId) => void;
  onSelectBiomeTool?: (tool: BiomeSculptToolId) => void;
  onUndoBiomeSculpt?: () => void;
  onChangeInteractionMode: (mode: PlanetTerraformingInteractionMode) => void;
  onAdvanceDayNight: () => void;
  onToggleSnowyNight: () => void;
  onToggleAutoCycle: () => void;
  onChangeBrushRadius: (radius: number) => void;
  onChangeBrushStrength: (strength: number) => void;
  onToggleZenMode: () => void;
  onToggleZenOrbitPause: () => void;
  onToggleAudioMuted: () => void;
  onToggleViewportMode: () => void;
  onCaptureScreenshot: () => string | null;
  onExitTerraforming: () => void;
}

const stopEvent = (event: React.SyntheticEvent | Event) => {
  event.stopPropagation();
};

export const Planet3DTerraformingHud: React.FC<Planet3DTerraformingHudProps> = ({
  isTerraformingActive,
  activeTool,
  activeBiomeTool,
  biomeUndoCount = 0,
  activeBiomeLabelFa = 'جنگل معتدل',
  safeZoneFeedbackFa = null,
  interactionMode,
  dayNightStage,
  isSnowyNight,
  autoCycleEnabled,
  brushRadius,
  brushStrength,
  isZenMode,
  isZenOrbitPaused,
  isAudioMuted,
  worldViewportMode,
  climateMetrics,
  prefersReducedMotion,
  onSelectTool,
  onSelectBiomeTool,
  onUndoBiomeSculpt,
  onChangeInteractionMode,
  onAdvanceDayNight,
  onToggleSnowyNight,
  onToggleAutoCycle,
  onChangeBrushRadius,
  onChangeBrushStrength,
  onToggleZenMode,
  onToggleZenOrbitPause,
  onToggleAudioMuted,
  onToggleViewportMode,
  onCaptureScreenshot,
  onExitTerraforming,
}) => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [screenshotStatus, setScreenshotStatus] = useState<'idle' | 'captured' | 'error'>('idle');

  const handleCloseDrawer = useCallback(() => {
    setIsDrawerOpen(false);
  }, []);

  const handleExitZen = useCallback(() => {
    if (isZenMode) {
      onToggleZenMode();
    }
  }, [isZenMode, onToggleZenMode]);

  const handleCapture = useCallback(() => {
    try {
      const dataUrl = onCaptureScreenshot();
      if (!dataUrl || typeof document === 'undefined') {
        setScreenshotStatus('error');
        return;
      }
      const anchor = document.createElement('a');
      anchor.href = dataUrl;
      anchor.download = buildZenScreenshotFilename(dayNightStage);
      anchor.rel = 'noopener';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setScreenshotStatus('captured');
    } catch {
      setScreenshotStatus('error');
    }
  }, [dayNightStage, onCaptureScreenshot]);

  useEffect(() => {
    if (screenshotStatus === 'idle') return;
    const timer = window.setTimeout(() => setScreenshotStatus('idle'), 2000);
    return () => window.clearTimeout(timer);
  }, [screenshotStatus]);

  // Close drawer when entering Zen or exiting terraforming
  useEffect(() => {
    if (!isTerraformingActive || isZenMode) {
      setIsDrawerOpen(false);
    }
  }, [isTerraformingActive, isZenMode]);

  // Staged Android Back / Hardware Back dismissal (1. Drawer -> 2. Zen Mode -> 3. Exit Terraforming)
  useHardwareBackDismiss(isTerraformingActive && !isZenMode && isDrawerOpen, handleCloseDrawer, {
    id: 'planet3d-terraforming-drawer',
  });
  useHardwareBackDismiss(isTerraformingActive && isZenMode, handleExitZen, {
    id: 'planet3d-terraforming-zen',
  });
  useHardwareBackDismiss(
    isTerraformingActive && !isZenMode && !isDrawerOpen,
    onExitTerraforming,
    {
      id: 'planet3d-terraforming-mode',
    },
  );

  // Staged Keyboard Escape & Space shortcut
  useEffect(() => {
    if (!isTerraformingActive) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (isDrawerOpen) {
          setIsDrawerOpen(false);
        } else if (isZenMode) {
          onToggleZenMode();
        } else {
          onExitTerraforming();
        }
      } else if (isZenMode && (event.key === ' ' || event.code === 'Space')) {
        event.preventDefault();
        onToggleZenOrbitPause();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isDrawerOpen,
    isTerraformingActive,
    isZenMode,
    onExitTerraforming,
    onToggleZenMode,
    onToggleZenOrbitPause,
  ]);

  if (!isTerraformingActive) {
    return null;
  }

  if (isZenMode) {
    return (
      <TerraformingZenOverlay
        isOrbitPaused={isZenOrbitPaused}
        prefersReducedMotion={prefersReducedMotion}
        screenshotStatus={screenshotStatus}
        onExitZen={handleExitZen}
        onToggleOrbitPause={onToggleZenOrbitPause}
        onCaptureScreenshot={handleCapture}
      />
    );
  }

  const activeSizePreset = resolveBrushSizePresetId(brushRadius);
  const transitionCls = prefersReducedMotion ? 'transition-none' : 'transition-colors duration-150';
  const inputMode = resolveTutorialInputMode();
  const isBiomeKitActive = Boolean(onSelectBiomeTool && activeBiomeTool);
  const liveHintFa = isBiomeKitActive && activeBiomeTool
    ? resolveBiomeSculptHintFa(activeBiomeTool, interactionMode, inputMode)
    : resolveTerraformingLiveHintFa({
        activeTool,
        interactionMode,
        inputMode,
      });

  return (
    <div
      dir="rtl"
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden"
      aria-label="رابط شکل‌دهی زمین زنده روی سیاره"
    >
      {/* Single-row uncluttered top bar (mobile-safe 360px-430px, zero overlap, zero wrapping) */}
      <div
        onPointerDown={stopEvent}
        onPointerMove={stopEvent}
        onTouchStart={stopEvent}
        onTouchMove={stopEvent}
        onWheel={stopEvent}
        onClick={stopEvent}
        style={{
          top: 'max(10px, env(safe-area-inset-top))',
          left: 'max(8px, env(safe-area-inset-left))',
          right: 'max(8px, env(safe-area-inset-right))',
        }}
        className="pointer-events-none absolute flex flex-nowrap items-center justify-between gap-1.5"
      >
        {/* Compact climate percentage pill */}
        <div
          className="pointer-events-auto flex min-h-[44px] min-w-0 shrink items-center gap-2 rounded-2xl border border-white/15 bg-[#0a131c]/92 px-2.5 py-1.5 text-[11px] font-bold text-slate-100 shadow-lg tabular-nums"
          role="status"
          aria-label="شاخص‌های اقلیم سیاره"
        >
          <span className="inline-flex items-center gap-0.5 text-emerald-300" title="سرسبزی">
            <Trees className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{climateMetrics.greeneryPercent.toLocaleString('fa-IR')}٪</span>
          </span>
          <span className="inline-flex items-center gap-0.5 text-cyan-300" title="پوشش آب">
            <Droplets className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{climateMetrics.waterCoveragePercent.toLocaleString('fa-IR')}٪</span>
          </span>
          <span className="inline-flex items-center gap-0.5 text-sky-200" title="پوشش برف">
            <Snowflake className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{climateMetrics.snowCoveragePercent.toLocaleString('fa-IR')}٪</span>
          </span>
        </div>

        {/* Compact top-left action cluster: Back (when biome kit), Settings drawer, Camera/Brush, View Switch, Mute, Zen */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-1">
          {isBiomeKitActive && (
            <button
              type="button"
              aria-label="بازگشت به بازی"
              title="بازگشت به بازی"
              onClick={(e) => {
                e.stopPropagation();
                onExitTerraforming();
              }}
              className={`flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border border-teal-300/45 bg-[#0d1f24]/92 text-teal-100 shadow-lg hover:bg-[#13323a] ${transitionCls}`}
            >
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          )}

          {isBiomeKitActive && (
            <button
              type="button"
              aria-pressed={interactionMode === 'brush'}
              aria-label={interactionMode === 'brush' ? 'حالت قلم‌مو' : 'حالت دوربین'}
              title={interactionMode === 'brush' ? 'تغییر به دوربین' : 'تغییر به قلم‌مو'}
              onClick={(e) => {
                e.stopPropagation();
                onChangeInteractionMode(interactionMode === 'brush' ? 'camera' : 'brush');
              }}
              className={`flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border shadow-lg ${transitionCls} ${
                interactionMode === 'brush'
                  ? 'border-amber-300/65 bg-amber-500/20 text-amber-100'
                  : 'border-cyan-300/65 bg-cyan-500/20 text-cyan-100'
              }`}
            >
              {interactionMode === 'brush' ? (
                <Paintbrush className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              ) : (
                <Camera className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
              )}
            </button>
          )}

          <button
            type="button"
            aria-expanded={isDrawerOpen}
            aria-label={isDrawerOpen ? 'بستن تنظیمات اقلیم' : 'تنظیمات قلم‌مو و اقلیم'}
            title="تنظیمات قلم‌مو و اقلیم"
            onClick={(e) => {
              e.stopPropagation();
              setIsDrawerOpen((prev) => !prev);
            }}
            className={`flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border shadow-lg ${transitionCls} ${
              isDrawerOpen
                ? 'border-amber-300/70 bg-amber-500/25 text-amber-100'
                : 'border-white/15 bg-[#0a131c]/92 text-slate-100 hover:border-white/35 hover:bg-[#132333]'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleViewportMode();
            }}
            aria-label={worldViewportMode === 'planet' ? 'نمای سطح سیاره' : 'نمای کره سیاره'}
            title={worldViewportMode === 'planet' ? 'نمای سطح سیاره' : 'نمای کره سیاره'}
            className={`flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center gap-1 rounded-full border border-white/15 bg-[#0a131c]/92 text-xs font-bold text-cyan-100 shadow-lg hover:border-cyan-400/50 hover:bg-[#102030] sm:px-3 ${transitionCls}`}
          >
            {worldViewportMode === 'planet' ? (
              <>
                <MapPin className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                <span className="hidden sm:inline">سطح</span>
              </>
            ) : (
              <>
                <Globe2 className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
                <span className="hidden sm:inline">کره</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleAudioMuted();
            }}
            aria-label={isAudioMuted ? 'وصل صدای طبیعت' : 'قطع صدای طبیعت'}
            title={isAudioMuted ? 'وصل صدا' : 'قطع صدا'}
            className={`flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border border-white/15 bg-[#0a131c]/92 text-slate-100 shadow-lg hover:border-white/35 hover:bg-[#132333] ${transitionCls}`}
          >
            {isAudioMuted ? (
              <VolumeX className="h-4 w-4 text-rose-300" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleZenMode();
            }}
            aria-label="حالت تماشا"
            title="حالت تماشا"
            className={`flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center gap-1 rounded-full border border-cyan-400/35 bg-[#0d1f28]/92 text-xs font-bold text-cyan-100 shadow-lg hover:border-cyan-300/70 hover:bg-[#122d3a] sm:px-3 ${transitionCls}`}
          >
            <Eye className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
            <span className="hidden sm:inline">تماشا</span>
          </button>
        </div>
      </div>

      {/* Transient Village Safe-Zone feedback toast */}
      {safeZoneFeedbackFa && (
        <div
          role="status"
          aria-live="polite"
          style={{
            top: 'calc(max(10px, env(safe-area-inset-top)) + 52px)',
            left: 'max(8px, env(safe-area-inset-left))',
            right: 'max(8px, env(safe-area-inset-right))',
          }}
          className="pointer-events-none fixed z-40 flex justify-center"
        >
          <div className="rounded-xl border border-amber-300/75 bg-[#261a08]/95 px-3 py-1.5 text-[11px] font-extrabold text-amber-100 shadow-lg">
            {safeZoneFeedbackFa}
          </div>
        </div>
      )}

      {/* Compact non-blocking alerts: distinct Magma Flow, Flood Hazard, Basalt Cooling, or Healthy Water reward */}
      {(climateMetrics.isVillageFlooded ||
        climateMetrics.floodSeverity === 'warning' ||
        climateMetrics.floodRisk === 'warning' ||
        climateMetrics.floodRisk === 'active' ||
        climateMetrics.isDeepLavaWarning ||
        climateMetrics.magmaRisk === 'warning' ||
        climateMetrics.magmaRisk === 'active' ||
        Boolean(climateMetrics.coolingNoteFa) ||
        climateMetrics.healthyWaterRewardActive) && (
        <div
          style={{
            top: 'calc(max(10px, env(safe-area-inset-top)) + 52px)',
            left: 'max(8px, env(safe-area-inset-left))',
            right: 'max(8px, env(safe-area-inset-right))',
          }}
          className="pointer-events-none fixed z-30 flex flex-col items-center gap-1.5"
        >
          {(climateMetrics.magmaRisk === 'active' ||
            climateMetrics.magmaRisk === 'warning' ||
            climateMetrics.isDeepLavaWarning) &&
            (climateMetrics.magmaWarningFa || climateMetrics.lavaWarningFa) && (
              <div
                role="alert"
                className="max-w-md rounded-xl border border-orange-400/80 bg-[#2b1106]/95 px-3 py-1.5 text-center text-orange-100 shadow-lg"
              >
                <div className="text-[11px] font-extrabold">
                  {climateMetrics.magmaWarningFa ?? climateMetrics.lavaWarningFa}
                </div>
                <div className="mt-0.5 text-[10px] font-semibold text-orange-200/90">
                  {climateMetrics.magmaHintFa ??
                    'آب را به مسیر مذاب هدایت کنید تا به سنگ سرد شود یا زمین را بالا بیاورید.'}
                </div>
              </div>
            )}
          {(climateMetrics.isVillageFlooded ||
            climateMetrics.floodSeverity === 'warning' ||
            climateMetrics.floodRisk === 'active' ||
            climateMetrics.floodRisk === 'warning') &&
            climateMetrics.floodWarningFa && (
              <div
                role={
                  climateMetrics.isVillageFlooded || climateMetrics.floodRisk === 'active'
                    ? 'alert'
                    : 'status'
                }
                className={`max-w-md rounded-xl border px-3 py-1.5 text-center shadow-lg ${
                  climateMetrics.isVillageFlooded || climateMetrics.floodRisk === 'active'
                    ? 'border-rose-400/75 bg-[#290c14]/95 text-rose-100'
                    : 'border-amber-400/65 bg-[#241806]/95 text-amber-100'
                }`}
              >
                <div className="text-[11px] font-extrabold">{climateMetrics.floodWarningFa}</div>
                {climateMetrics.floodHintFa && (
                  <div className="mt-0.5 text-[10px] font-semibold opacity-90">
                    {climateMetrics.floodHintFa}
                  </div>
                )}
              </div>
            )}
          {climateMetrics.coolingNoteFa && (
            <div
              role="status"
              className="max-w-md rounded-xl border border-slate-300/50 bg-[#142029]/92 px-3 py-1 text-center text-[10px] font-bold text-slate-100 shadow-lg"
            >
              {climateMetrics.coolingNoteFa}
              {(climateMetrics.totalBasaltCells ?? 0) > 0 && (
                <span className="mr-1.5 text-cyan-200 tabular-nums">
                  ({(climateMetrics.totalBasaltCells ?? 0).toLocaleString('fa-IR')} صخره)
                </span>
              )}
            </div>
          )}
          {!climateMetrics.isVillageFlooded &&
            climateMetrics.floodRisk !== 'active' &&
            !climateMetrics.isDeepLavaWarning &&
            climateMetrics.magmaRisk !== 'active' &&
            !climateMetrics.coolingNoteFa &&
            climateMetrics.healthyWaterRewardActive &&
            climateMetrics.waterRewardBadgeFa && (
              <div
                role="status"
                className="max-w-md rounded-xl border border-cyan-400/55 bg-[#08242e]/95 px-3 py-1 text-center text-[11px] font-bold text-cyan-100 shadow-lg"
              >
                {climateMetrics.waterRewardBadgeFa}
              </div>
            )}
        </div>
      )}

      {/* Collapsible compact climate & brush settings drawer anchored cleanly above bottom dock */}
      {isDrawerOpen && (
        <div
          onPointerDown={stopEvent}
          onPointerMove={stopEvent}
          onTouchStart={stopEvent}
          onTouchMove={stopEvent}
          onWheel={stopEvent}
          onClick={stopEvent}
          style={{
            bottom: 'calc(max(10px, env(safe-area-inset-bottom)) + 144px)',
            overscrollBehavior: 'contain',
          }}
          className="pointer-events-auto fixed left-1/2 z-40 max-h-[50vh] w-[min(340px,calc(100vw-20px))] -translate-x-1/2 overflow-y-auto rounded-2xl border border-white/15 bg-[#0a131c]/95 p-3.5 text-xs text-slate-100 shadow-2xl"
          role="dialog"
          aria-label="تنظیمات قلم‌مو و چرخه شب و روز"
        >
          <div className="space-y-3">
            <label className="block space-y-1">
              <div className="flex items-center justify-between font-bold text-slate-200 tabular-nums">
                <span>شعاع دقیق قلم‌مو</span>
                <span className="text-amber-300">{brushRadius.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={MIN_PLANET_TERRAFORMING_BRUSH_RADIUS}
                max={MAX_PLANET_TERRAFORMING_BRUSH_RADIUS}
                step={0.1}
                value={brushRadius}
                onChange={(e) => onChangeBrushRadius(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-amber-400"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex items-center justify-between font-bold text-slate-200 tabular-nums">
                <span>قدرت تغییر سطح</span>
                <span className="text-cyan-300">{brushStrength.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={0.8}
                max={3.0}
                step={0.15}
                value={brushStrength}
                onChange={(e) => onChangeBrushStrength(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-cyan-400"
              />
            </label>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                aria-pressed={autoCycleEnabled}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleAutoCycle();
                }}
                className={`flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold ${transitionCls} ${
                  autoCycleEnabled
                    ? 'border-amber-400/60 bg-amber-500/20 text-amber-100'
                    : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                }`}
              >
                <Sun className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>چرخه ۲۴ ساعته</span>
              </button>

              <button
                type="button"
                aria-pressed={isSnowyNight}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSnowyNight();
                }}
                className={`flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold ${transitionCls} ${
                  isSnowyNight
                    ? 'border-sky-300/70 bg-sky-500/25 text-sky-100'
                    : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                }`}
              >
                <Snowflake className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>شب برفی</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Dock anchored safely above system gesture bar: Brush/Camera + Size Controls + 5-Icon Toolbar */}
      <div
        onPointerDown={stopEvent}
        onPointerMove={stopEvent}
        onTouchStart={stopEvent}
        onTouchMove={stopEvent}
        onWheel={stopEvent}
        onClick={stopEvent}
        style={{
          bottom: 'max(10px, env(safe-area-inset-bottom))',
          left: 'max(8px, env(safe-area-inset-left))',
          right: 'max(8px, env(safe-area-inset-right))',
        }}
        className="pointer-events-none absolute flex flex-col items-center gap-1.5"
      >
        {/* Live 1-line device-aware guide for active شکل‌دهی زمین brush */}
        <p
          role="status"
          aria-live="polite"
          data-testid="terraforming-live-hint"
          className="pointer-events-none max-w-[min(390px,calc(100vw-20px))] truncate rounded-full border border-teal-300/35 bg-[#07111a]/92 px-3 py-1 text-center text-[11px] font-bold text-teal-100 shadow-lg"
        >
          {liveHintFa}
        </p>

        {/* Legacy Brush/Camera & Size row only when 11-tool compact kit is inactive */}
        {!isBiomeKitActive && (
        <div
          className="pointer-events-auto flex w-[min(390px,100%)] items-center justify-between gap-1.5 rounded-2xl border border-white/15 bg-[#0a131c]/92 px-2 py-1.5 shadow-xl"
          role="group"
          aria-label="حالت قلم‌مو یا دوربین و اندازه قلم‌مو"
        >
          {/* Quick Toggle: قلم‌مو / دوربین */}
          <button
            type="button"
            aria-pressed={interactionMode === 'brush'}
            aria-label={
              interactionMode === 'brush'
                ? 'حالت فعال: قلم‌مو (برای جابه‌جایی دوربین کلیک کنید)'
                : 'حالت فعال: دوربین (برای بازگشت به قلم‌مو کلیک کنید)'
            }
            onClick={(e) => {
              e.stopPropagation();
              onChangeInteractionMode(interactionMode === 'brush' ? 'camera' : 'brush');
            }}
            className={`flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-bold shadow-sm ${transitionCls} ${
              interactionMode === 'brush'
                ? 'border-amber-300/65 bg-amber-500/20 text-amber-100'
                : 'border-cyan-300/65 bg-cyan-500/20 text-cyan-100'
            }`}
          >
            {interactionMode === 'brush' ? (
              <>
                <Paintbrush className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                <span>قلم‌مو</span>
              </>
            ) : (
              <>
                <Camera className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
                <span>دوربین</span>
              </>
            )}
          </button>

          {/* Direct Brush Size Controls: - | کوچک / متوسط / بزرگ | + */}
          <div className="flex min-w-0 flex-1 items-center justify-end gap-1">
            <button
              type="button"
              aria-label="کوچک کردن اندازه قلم‌مو"
              title="کوچک‌تر"
              disabled={brushRadius <= MIN_PLANET_TERRAFORMING_BRUSH_RADIUS + 0.01}
              onClick={(e) => {
                e.stopPropagation();
                onChangeBrushRadius(stepPlanetBrushRadius(brushRadius, -1));
              }}
              className={`flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-100 hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40 ${transitionCls}`}
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="flex min-w-0 items-center gap-1">
              {PLANET_TERRAFORMING_BRUSH_PRESETS.map((preset) => {
                const isSelected = activeSizePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={`اندازه قلم‌مو ${preset.labelFa}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onChangeBrushRadius(preset.radius);
                    }}
                    className={`flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border px-2 text-[11px] font-bold ${transitionCls} ${
                      isSelected
                        ? 'border-amber-300/70 bg-amber-400/20 text-amber-100'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {preset.labelFa}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              aria-label="بزرگ کردن اندازه قلم‌مو"
              title="بزرگ‌تر"
              disabled={brushRadius >= MAX_PLANET_TERRAFORMING_BRUSH_RADIUS - 0.01}
              onClick={(e) => {
                e.stopPropagation();
                onChangeBrushRadius(stepPlanetBrushRadius(brushRadius, 1));
              }}
              className={`flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-100 hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40 ${transitionCls}`}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
        )}

        {/* Bottom-anchored toolbar: 11-tool Creation Kit (when active) or legacy 5-icon toolbar */}
        <TerraformingMinimalToolbar
          activeSculptTool={activeTool}
          currentDayNightStage={dayNightStage}
          onSelectSculptTool={onSelectTool}
          onAdvanceDayNight={onAdvanceDayNight}
          onBackToGame={onExitTerraforming}
          prefersReducedMotion={prefersReducedMotion}
          biomeKit={
            isBiomeKitActive && activeBiomeTool && onSelectBiomeTool
              ? {
                  activeBiomeTool,
                  activeBrushSize: activeSizePreset as BiomeBrushSizeId,
                  undoCount: biomeUndoCount,
                  currentClimateLabelFa: activeBiomeLabelFa,
                  onSelectBiomeTool,
                  onSelectBrushSize: (size) =>
                    onChangeBrushRadius(getBiomeBrushRadiusForSize(size)),
                  onUndo: () => onUndoBiomeSculpt?.(),
                }
              : undefined
          }
        />
      </div>
    </div>
  );
};
