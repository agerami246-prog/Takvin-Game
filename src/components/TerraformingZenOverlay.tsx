import React from 'react';
import { Camera, Check, EyeOff, Pause, Play } from 'lucide-react';

export interface TerraformingZenOverlayProps {
  readonly isOrbitPaused: boolean;
  readonly prefersReducedMotion: boolean;
  readonly screenshotStatus: 'idle' | 'captured' | 'error';
  readonly onExitZen: () => void;
  readonly onToggleOrbitPause: () => void;
  readonly onCaptureScreenshot: () => void;
}

const stopEvent = (event: React.SyntheticEvent | Event) => {
  event.stopPropagation();
};

export const TerraformingZenOverlay: React.FC<TerraformingZenOverlayProps> = ({
  isOrbitPaused,
  prefersReducedMotion,
  screenshotStatus,
  onExitZen,
  onToggleOrbitPause,
  onCaptureScreenshot,
}) => {
  const orbitPausedEffective = prefersReducedMotion || isOrbitPaused;

  return (
    <div
      dir="rtl"
      role="region"
      aria-label="کنترل‌های لطیف حالت تماشا"
      className="pointer-events-none fixed inset-0 z-30"
    >
      {/* Brief visual shutter feedback flash on screenshot capture (skipped in reduced motion) */}
      {screenshotStatus === 'captured' && !prefersReducedMotion && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-white/12 transition-opacity duration-200"
        />
      )}

      {/* Ultra-subtle non-intrusive corner capsule (uses translucent rgba without backdrop-blur stall over WebGL) */}
      <div
        onPointerDown={stopEvent}
        onPointerMove={stopEvent}
        onTouchStart={stopEvent}
        onTouchMove={stopEvent}
        onWheel={stopEvent}
        onClick={stopEvent}
        style={{
          top: 'max(12px, env(safe-area-inset-top))',
          left: 'max(12px, env(safe-area-inset-left))',
        }}
        className={`pointer-events-auto absolute flex max-w-[calc(100vw-24px)] items-center gap-1 rounded-full border border-white/15 bg-[#091214]/45 p-1 text-[#e8f5f1] shadow-lg opacity-75 hover:opacity-100 focus-within:opacity-100 ${
          prefersReducedMotion ? 'transition-none' : 'transition-opacity duration-200'
        }`}
      >
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onExitZen();
          }}
          aria-label="خروج از حالت تماشا و بازگردانی رابط کاربری"
          title="خروج از حالت تماشا (Escape)"
          className={`flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-white/15 bg-[#0d1c1f]/75 px-3 text-xs font-semibold whitespace-nowrap text-[#eef8f5] hover:border-[#7adfd5]/60 hover:bg-[#132b30]/95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
            prefersReducedMotion ? 'transition-none' : 'transition-colors duration-150'
          }`}
        >
          <EyeOff className="h-4 w-4 shrink-0 text-[#7adfd5]" aria-hidden="true" />
          <span>خروج</span>
        </button>

        <button
          type="button"
          disabled={prefersReducedMotion}
          aria-pressed={!orbitPausedEffective}
          onClick={(event) => {
            event.stopPropagation();
            onToggleOrbitPause();
          }}
          aria-label={
            prefersReducedMotion
              ? 'مدار خودکار دوربین در حالت کاهش حرکت متوقف است'
              : orbitPausedEffective
                ? 'ادامه مدار سینمایی دوربین'
                : 'توقف مدار سینمایی دوربین'
          }
          title={
            prefersReducedMotion
              ? 'حالت کاهش حرکت فعال است'
              : orbitPausedEffective
                ? 'ادامه مدار (Space)'
                : 'توقف مدار (Space)'
          }
          className={`flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full border text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] disabled:cursor-not-allowed disabled:opacity-45 ${
            !orbitPausedEffective
              ? 'border-[#7adfd5]/45 bg-[#10292d]/80 text-[#d8fbf6] hover:bg-[#16383e]/95'
              : 'border-white/12 bg-white/5 text-[#cce0da] hover:border-white/30 hover:bg-white/12 hover:text-white'
          } ${prefersReducedMotion ? 'transition-none' : 'transition-colors duration-150'}`}
        >
          {orbitPausedEffective ? (
            <Play className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <Pause className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onCaptureScreenshot();
          }}
          aria-label="ثبت اسکرین‌شات تمیز از صحنه"
          title="ثبت عکس"
          className={`flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-1 rounded-full border px-2.5 text-xs font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
            screenshotStatus === 'captured'
              ? 'border-emerald-300/60 bg-emerald-900/75 text-emerald-100'
              : 'border-white/12 bg-white/5 text-[#d7ebe5] hover:border-[#fbbf24]/55 hover:bg-[#2a2112]/85 hover:text-[#fef3c7]'
          } ${prefersReducedMotion ? 'transition-none' : 'transition-colors duration-150'}`}
        >
          {screenshotStatus === 'captured' ? (
            <>
              <Check className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
              <span className="hidden sm:inline">ثبت شد</span>
            </>
          ) : (
            <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
};

export default TerraformingZenOverlay;
