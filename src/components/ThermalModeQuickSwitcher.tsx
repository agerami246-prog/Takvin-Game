import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Gauge, Snowflake, Sparkles } from 'lucide-react';
import type { ThermalPresetId } from '../utils/thermalPerformanceEngine';
import {
  THERMAL_PRESET_OPTIONS,
  getThermalPresetOption,
  type ThermalPresetOption,
} from '../utils/thermalPresetSwitcherHelper';

export interface ThermalModeQuickSwitcherProps {
  activePresetId: ThermalPresetId;
  onSelectPreset: (presetId: ThermalPresetId) => void;
  className?: string;
}

interface PresetVisualStyle {
  readonly triggerBorderClass: string;
  readonly triggerTextClass: string;
  readonly indicatorDotClass: string;
  readonly optionActiveClass: string;
  readonly badgeClass: string;
}

const PRESET_VISUAL_STYLES: Record<ThermalPresetId, PresetVisualStyle> = {
  ultra_cool: {
    triggerBorderClass:
      'bg-[#070d1c]/92 hover:bg-cyan-500/20 border-cyan-400/50 text-cyan-100',
    triggerTextClass: 'text-cyan-200',
    indicatorDotClass: 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.85)]',
    optionActiveClass: 'bg-cyan-500/18 border-cyan-400/65 text-cyan-50',
    badgeClass: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40',
  },
  balanced: {
    triggerBorderClass:
      'bg-[#070d1c]/92 hover:bg-emerald-500/20 border-emerald-400/50 text-emerald-100',
    triggerTextClass: 'text-emerald-200',
    indicatorDotClass: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]',
    optionActiveClass: 'bg-emerald-500/18 border-emerald-400/65 text-emerald-50',
    badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
  },
  high_quality: {
    triggerBorderClass:
      'bg-[#070d1c]/92 hover:bg-amber-500/20 border-amber-400/55 text-amber-100',
    triggerTextClass: 'text-amber-200',
    indicatorDotClass: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.85)]',
    optionActiveClass: 'bg-amber-500/18 border-amber-400/65 text-amber-50',
    badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
  },
};

function renderPresetIcon(presetId: ThermalPresetId, className: string) {
  if (presetId === 'ultra_cool') {
    return <Snowflake className={className} aria-hidden="true" />;
  }
  if (presetId === 'high_quality') {
    return <Sparkles className={className} aria-hidden="true" />;
  }
  return <Gauge className={className} aria-hidden="true" />;
}

const ThermalModeQuickSwitcherComponent: React.FC<ThermalModeQuickSwitcherProps> = ({
  activePresetId,
  onSelectPreset,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const activeOption = getThermalPresetOption(activePresetId);
  const activeVisual = PRESET_VISUAL_STYLES[activeOption.id];

  useEffect(() => {
    if (!isOpen) return;
    if (typeof document === 'undefined') return;

    const handlePointerDown = (event: PointerEvent | MouseEvent) => {
      const target = event.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleSelectOption = useCallback(
    (option: ThermalPresetOption) => {
      onSelectPreset(option.id);
      setIsOpen(false);
    },
    [onSelectPreset],
  );

  return (
    <div
      ref={containerRef}
      dir="rtl"
      className={`pointer-events-none relative inline-flex items-center shrink-0 ${className}`}
    >
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label={`تغییر سریع حالت گرافیک و حرارت (فعال: ${activeOption.shortLabelFa})`}
        title={`${activeOption.labelFa} — ${activeOption.specsSummaryFa}`}
        className={`pointer-events-auto relative min-w-[44px] min-h-[44px] px-2 sm:px-2.5 py-1 rounded-xl border flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 shrink-0 cursor-pointer shadow-md backdrop-blur-sm ${activeVisual.triggerBorderClass}`}
      >
        <span className="relative inline-flex items-center justify-center">
          {renderPresetIcon(activeOption.id, `w-4 h-4 shrink-0 ${activeVisual.triggerTextClass}`)}
          <span
            aria-hidden="true"
            className={`absolute -top-1 -end-1 w-2 h-2 rounded-full ring-1 ring-slate-950 ${activeVisual.indicatorDotClass}`}
          />
        </span>
        <span className="text-[10px] sm:text-[11px] font-extrabold leading-none whitespace-nowrap">
          {activeOption.shortLabelFa}
        </span>
      </button>

      {isOpen && (
        <div
          role="menu"
          dir="rtl"
          aria-label="انتخاب حالت گرافیک و مدیریت دما"
          className="pointer-events-auto absolute top-full end-0 mt-1.5 z-50 w-72 max-w-[calc(100vw-1.5rem)] p-2 rounded-2xl bg-[#070d1c]/96 border border-white/15 shadow-2xl backdrop-blur-md flex flex-col gap-1.5"
        >
          <div className="flex items-center justify-between px-2 pt-1 pb-1.5 border-b border-white/10">
            <span className="text-[11px] font-extrabold text-slate-100">
              حالت گرافیک و مدیریت دما
            </span>
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[9.5px] font-bold ${activeVisual.badgeClass}`}
            >
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full ${activeVisual.indicatorDotClass}`}
              />
              <span>{activeOption.shortLabelFa}</span>
            </span>
          </div>

          <div className="flex flex-col gap-1">
            {THERMAL_PRESET_OPTIONS.map((option) => {
              const isSelected = option.id === activeOption.id;
              const optionVisual = PRESET_VISUAL_STYLES[option.id];

              return (
                <button
                  key={option.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isSelected}
                  onClick={() => handleSelectOption(option)}
                  className={`pointer-events-auto w-full min-h-[44px] px-2.5 py-2 rounded-xl border text-right flex items-start justify-between gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
                    isSelected
                      ? optionVisual.optionActiveClass
                      : 'bg-slate-900/65 hover:bg-slate-800/85 border-white/10 text-slate-200'
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0 flex-1">
                    <span className="mt-0.5 shrink-0">
                      {renderPresetIcon(option.id, `w-4 h-4 ${optionVisual.triggerTextClass}`)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11.5px] font-extrabold leading-tight">
                          {option.labelFa}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10px] text-slate-300/90 leading-snug">
                        {option.descriptionFa}
                      </p>
                      <div className="mt-1 inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-950/75 border border-white/10 text-[9.5px] font-bold text-slate-300 tabular-nums">
                        {option.specsSummaryFa}
                      </div>
                    </div>
                  </div>

                  <span
                    aria-hidden="true"
                    className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                      isSelected
                        ? `${optionVisual.badgeClass}`
                        : 'border-white/15 bg-slate-950/60 text-transparent'
                    }`}
                  >
                    <Check className="w-3 h-3" />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export const ThermalModeQuickSwitcher = React.memo(ThermalModeQuickSwitcherComponent);
ThermalModeQuickSwitcher.displayName = 'ThermalModeQuickSwitcher';

export default ThermalModeQuickSwitcher;
