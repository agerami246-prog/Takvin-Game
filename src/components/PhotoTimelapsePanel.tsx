import React from 'react';
import {
  Aperture,
  Camera,
  Eye,
  EyeOff,
  Film,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sliders,
  Video,
} from 'lucide-react';
import {
  formatLocalizedNumber,
  getLanguageDirection,
  pickLocalizedText,
  type AppLanguage,
} from '../utils/i18nEngine';
import {
  CAMERA_PRESETS,
  PHOTO_FILTERS,
  evaluatePhotoTimelapseSummary,
  type CameraPresetId,
  type PhotoFilterId,
  type PhotoTimelapseState,
  type TimelapseSpeedMs,
} from '../utils/photoTimelapseEngine';

export interface PhotoTimelapsePanelProps {
  photoState: PhotoTimelapseState;
  language?: AppLanguage;
  onTogglePhotoMode: () => void;
  onSelectFilter: (filterId: PhotoFilterId) => void;
  onSelectCameraPreset: (presetId: CameraPresetId) => void;
  onAdjustLighting: (adj: {
    exposurePercent?: number;
    bloomIntensity?: number;
  }) => void;
  onCaptureSnapshot: () => void;
  onToggleAutoRecord: () => void;
  onTogglePlayback: () => void;
  onStepPlayback: (dir: 'next' | 'prev' | 'reset') => void;
  onChangeSpeed: (speedMs: TimelapseSpeedMs) => void;
}

const SPEED_OPTIONS: { ms: TimelapseSpeedMs; label: string }[] = [
  { ms: 250, label: '4x' },
  { ms: 500, label: '2x' },
  { ms: 1000, label: '1x' },
];

export const PhotoTimelapsePanel: React.FC<PhotoTimelapsePanelProps> = ({
  photoState,
  language = 'fa',
  onTogglePhotoMode,
  onSelectFilter,
  onSelectCameraPreset,
  onAdjustLighting,
  onCaptureSnapshot,
  onToggleAutoRecord,
  onTogglePlayback,
  onStepPlayback,
  onChangeSpeed,
}) => {
  const dir = getLanguageDirection(language);
  const summary = evaluatePhotoTimelapseSummary(photoState);
  const frames = photoState.frames;
  const safeIndex =
    frames.length > 0
      ? Math.max(0, Math.min(frames.length - 1, photoState.playbackIndex))
      : 0;
  const activeFrame = frames.length > 0 ? frames[safeIndex] : null;

  const activeFilterLabel = pickLocalizedText(
    summary.activeFilterNameFa,
    summary.activeFilterNameEn,
    language,
  );

  const activeFrameFilter = activeFrame
    ? PHOTO_FILTERS.find((item) => item.id === activeFrame.filterId) ??
      PHOTO_FILTERS[0]
    : null;

  const progressPercent =
    frames.length > 1
      ? Math.round((safeIndex / (frames.length - 1)) * 100)
      : frames.length === 1
        ? 100
        : 0;

  return (
    <section
      dir={dir}
      className="w-full rounded-xl border border-slate-800 bg-slate-950 p-4 sm:p-5 text-slate-100 space-y-5"
    >
      {/* 1. Studio Photo Mode Header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-800">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-amber-400 shrink-0" />
            <h2 className="text-base sm:text-lg font-semibold text-slate-50 truncate">
              {pickLocalizedText(
                'استودیو عکاسی و تایم‌لپس تمدن',
                'Photo Studio & Civilization Timelapse',
                language,
              )}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
            <span>
              {formatLocalizedNumber(summary.totalFrames, language)}{' '}
              {pickLocalizedText('فریم', 'frames', language)}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {summary.totalFrames > 0
                ? pickLocalizedText(
                    `سال ${formatLocalizedNumber(summary.earliestYear, language)} تا ${formatLocalizedNumber(summary.latestYear, language)} (${formatLocalizedNumber(summary.spanYears, language)} سال)`,
                    `Years ${formatLocalizedNumber(summary.earliestYear, language)}–${formatLocalizedNumber(summary.latestYear, language)} (${formatLocalizedNumber(summary.spanYears, language)} yrs)`,
                    language,
                  )
                : pickLocalizedText(
                    'بدون بازه ثبت‌شده',
                    'No span recorded',
                    language,
                  )}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-300">{activeFilterLabel}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onTogglePhotoMode}
          aria-pressed={photoState.photoModeActive}
          className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
            photoState.photoModeActive
              ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
              : 'bg-slate-900 text-slate-100 border border-slate-700 hover:bg-slate-800'
          }`}
        >
          {photoState.photoModeActive ? (
            <EyeOff className="w-4 h-4 shrink-0" />
          ) : (
            <Eye className="w-4 h-4 shrink-0" />
          )}
          <span>
            {pickLocalizedText(
              'حالت عکاسی بدون رابط کاربری',
              'HUD-Free Photo Mode',
              language,
            )}
          </span>
          <span className="text-[11px] opacity-80">
            (
            {photoState.photoModeActive
              ? pickLocalizedText('فعال', 'Active', language)
              : pickLocalizedText('خاموش', 'Off', language)}
            )
          </span>
        </button>
      </header>

      {/* 2. Optical Filters, Camera Presets & Lighting */}
      <div className="space-y-4 pb-4 border-b border-slate-800">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
            <Aperture className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>
              {pickLocalizedText('فیلترهای نوری', 'Optical Filters', language)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {PHOTO_FILTERS.map((filter) => {
              const isSelected = photoState.activeFilterId === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => onSelectFilter(filter.id)}
                  aria-pressed={isSelected}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-start transition-colors min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    isSelected
                      ? 'border-amber-400 bg-slate-900 text-amber-200'
                      : 'border-slate-800 bg-slate-900/50 text-slate-300 hover:bg-slate-900 hover:border-slate-700'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="w-7 h-7 rounded-md shrink-0 border border-slate-700 relative overflow-hidden"
                    style={{
                      background:
                        'linear-gradient(135deg, #1d4ed8 0%, #0f766e 50%, #d97706 100%)',
                      filter: filter.cssFilter,
                    }}
                  >
                    <span
                      className="absolute inset-0 bg-black"
                      style={{ opacity: filter.vignetteOpacity * 0.65 }}
                    />
                  </span>
                  <span className="text-xs font-medium truncate">
                    {pickLocalizedText(filter.nameFa, filter.nameEn, language)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
            <Video className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>
              {pickLocalizedText('زوایای دوربین', 'Camera Presets', language)}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {CAMERA_PRESETS.map((preset) => {
              const isSelected = photoState.activeCameraPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectCameraPreset(preset.id)}
                  aria-pressed={isSelected}
                  className={`flex flex-col items-start justify-center px-3 py-2 rounded-lg border text-start transition-colors min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    isSelected
                      ? 'border-cyan-400 bg-slate-900 text-cyan-200'
                      : 'border-slate-800 bg-slate-900/50 text-slate-300 hover:bg-slate-900 hover:border-slate-700'
                  }`}
                >
                  <span className="text-xs font-medium truncate w-full">
                    {pickLocalizedText(preset.nameFa, preset.nameEn, language)}
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                    FOV {preset.fov}° · {preset.distanceMultiplier.toFixed(2)}x
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <Sliders className="w-3.5 h-3.5 text-amber-400" />
                {pickLocalizedText('نوردهی', 'Exposure', language)}
              </span>
              <span className="font-mono tabular-nums text-slate-200">
                {formatLocalizedNumber(photoState.exposurePercent, language)}%
              </span>
            </div>
            <input
              type="range"
              min={50}
              max={150}
              step={1}
              value={photoState.exposurePercent}
              onChange={(e) =>
                onAdjustLighting({
                  exposurePercent: Number(e.target.value),
                })
              }
              aria-label={pickLocalizedText('نوردهی', 'Exposure', language)}
              className="w-full accent-amber-400 cursor-pointer"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <Sliders className="w-3.5 h-3.5 text-cyan-400" />
                {pickLocalizedText('شدت درخشش', 'Bloom Intensity', language)}
              </span>
              <span className="font-mono tabular-nums text-slate-200">
                {formatLocalizedNumber(photoState.bloomIntensity, language)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={photoState.bloomIntensity}
              onChange={(e) =>
                onAdjustLighting({
                  bloomIntensity: Number(e.target.value),
                })
              }
              aria-label={pickLocalizedText(
                'شدت درخشش',
                'Bloom Intensity',
                language,
              )}
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </label>
        </div>
      </div>

      {/* 3. Cinematic Civilization Timelapse Reel */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
            <Film className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              {pickLocalizedText(
                'حلقه تایم‌لپس رشد تمدن',
                'Civilization Growth Timelapse Reel',
                language,
              )}
            </span>
          </div>

          <span className="text-xs font-mono tabular-nums text-slate-400">
            {frames.length > 0
              ? `${formatLocalizedNumber(safeIndex + 1, language)} / ${formatLocalizedNumber(frames.length, language)}`
              : '0 / 0'}
          </span>
        </div>

        {/* Active Frame Card */}
        {activeFrame ? (
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold text-slate-100">
                {pickLocalizedText(
                  activeFrame.labelFa,
                  activeFrame.labelEn,
                  language,
                )}
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>
                  {activeFilterFilterName(activeFrameFilter, language)}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    activeFrame.capturedManual
                      ? 'text-amber-300'
                      : 'text-cyan-300'
                  }
                >
                  {activeFrame.capturedManual
                    ? pickLocalizedText('ثبت دستی', 'Manual', language)
                    : pickLocalizedText('ثبت خودکار', 'Auto', language)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-800/80">
              <div>
                <div className="text-[11px] text-slate-400">
                  {pickLocalizedText('سال', 'Year', language)}
                </div>
                <div className="text-sm font-mono tabular-nums font-semibold text-slate-100">
                  {formatLocalizedNumber(activeFrame.year, language)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">
                  {pickLocalizedText('جمعیت', 'Population', language)}
                </div>
                <div className="text-sm font-mono tabular-nums font-semibold text-slate-100">
                  {formatLocalizedNumber(activeFrame.population, language)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">
                  {pickLocalizedText('قدرت امپراتوری', 'Empire Power', language)}
                </div>
                <div className="text-sm font-mono tabular-nums font-semibold text-amber-300">
                  {formatLocalizedNumber(activeFrame.empirePower, language)}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-slate-800 bg-slate-900/30 p-4 text-center text-xs text-slate-400">
            {pickLocalizedText(
              'هنوز فریمی ثبت نشده است. برای شروع تایم‌لپس یک فریم ثبت کنید.',
              'No frames captured yet. Capture a snapshot to start the timelapse reel.',
              language,
            )}
          </div>
        )}

        {/* Scrubber Progress Bar */}
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={Math.max(1, frames.length)}
          aria-valuenow={frames.length > 0 ? safeIndex + 1 : 0}
          className="w-full h-2 rounded-full bg-slate-900 border border-slate-800 overflow-hidden"
        >
          <div
            className="h-full bg-amber-400 transition-transform duration-150 origin-left"
            style={{
              width: '100%',
              transform: `scaleX(${progressPercent / 100})`,
            }}
          />
        </div>

        {/* Playback Controls & Speed */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onStepPlayback('reset')}
              disabled={frames.length === 0}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-800 bg-slate-900 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{pickLocalizedText('ابتدا', 'Reset', language)}</span>
            </button>

            <button
              type="button"
              onClick={() => onStepPlayback('prev')}
              disabled={frames.length === 0}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-800 bg-slate-900 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <SkipBack className="w-3.5 h-3.5" />
              <span>{pickLocalizedText('قبلی', 'Prev', language)}</span>
            </button>

            <button
              type="button"
              onClick={onTogglePlayback}
              disabled={!summary.canPlayTimelapse}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 min-h-[40px]"
            >
              {photoState.playbackActive ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span>
                {photoState.playbackActive
                  ? pickLocalizedText('توقف', 'Pause', language)
                  : pickLocalizedText('پخش', 'Play', language)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onStepPlayback('next')}
              disabled={frames.length === 0}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-800 bg-slate-900 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <span>{pickLocalizedText('بعدی', 'Next', language)}</span>
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          </div>

          <div
            role="group"
            aria-label={pickLocalizedText(
              'سرعت پخش',
              'Playback Speed',
              language,
            )}
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800"
          >
            {SPEED_OPTIONS.map((opt) => {
              const active = photoState.playbackSpeedMs === opt.ms;
              return (
                <button
                  key={opt.ms}
                  type="button"
                  onClick={() => onChangeSpeed(opt.ms)}
                  aria-pressed={active}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-mono tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-700 text-amber-300 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Snapshot & Auto-Record Actions */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={onCaptureSnapshot}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-cyan-500 text-slate-950 text-xs sm:text-sm font-semibold hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>
              {pickLocalizedText(
                'ثبت فریم اکنون',
                'Capture Snapshot Now',
                language,
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleAutoRecord}
            aria-pressed={photoState.autoRecordEnabled}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[44px] ${
              photoState.autoRecordEnabled
                ? 'border-emerald-500/60 bg-slate-900 text-emerald-300 hover:bg-slate-800'
                : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:bg-slate-900'
            }`}
          >
            <span>
              {photoState.autoRecordEnabled
                ? pickLocalizedText(
                    `ثبت خودکار: فعال (هر ${formatLocalizedNumber(photoState.autoRecordIntervalYears, language)} سال)`,
                    `Auto-Record: On (Every ${formatLocalizedNumber(photoState.autoRecordIntervalYears, language)} yrs)`,
                    language,
                  )
                : pickLocalizedText(
                    'ثبت خودکار: خاموش',
                    'Auto-Record: Off',
                    language,
                  )}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
};

function activeFilterFilterName(
  filter: (typeof PHOTO_FILTERS)[number] | null,
  language: AppLanguage,
): string {
  if (!filter) {
    return pickLocalizedText('طبیعی', 'Natural', language);
  }
  return pickLocalizedText(filter.nameFa, filter.nameEn, language);
}

export default PhotoTimelapsePanel;
