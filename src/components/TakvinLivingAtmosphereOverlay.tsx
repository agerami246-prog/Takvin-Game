import React, { useMemo } from 'react';
import {
  computePersianAtmosphericFraming,
  type ArchitectMomentumState,
} from '../utils/takvinLivingAppealEngine';

export interface TakvinLivingAtmosphereOverlayProps {
  readonly dayProgress01: number;
  readonly nightIntensity: number;
  readonly isIranShahrActive?: boolean;
  readonly prefersReducedMotion?: boolean;
  readonly momentum: ArchitectMomentumState;
  readonly showMomentumBadge: boolean;
  readonly lang?: 'fa' | 'en';
}

/**
 * Zero-WebGL, zero-Draw-Call, zero-backdrop-blur atmospheric framing & Architect Momentum pulse.
 * Pure GPU-composited CSS gradients so laptops and Nokia 6 get cinematic Persian visual polish
 * with virtually 0ms frame cost.
 */
export const TakvinLivingAtmosphereOverlay: React.FC<TakvinLivingAtmosphereOverlayProps> = React.memo(
  ({
    dayProgress01,
    nightIntensity,
    isIranShahrActive = false,
    prefersReducedMotion = false,
    momentum,
    showMomentumBadge,
    lang = 'fa',
  }) => {
    const framing = useMemo(
      () =>
        computePersianAtmosphericFraming({
          dayProgress01,
          nightIntensity,
          isIranShahrActive,
          prefersReducedMotion,
        }),
      [dayProgress01, nightIntensity, isIranShahrActive, prefersReducedMotion],
    );

    const activeLabel = lang === 'en' ? momentum.badgeEn : momentum.badgeFa;

    return (
      <>
        {/* لایه اتمسفر نگارگری ایرانی (صفر Draw Call، صفر backdrop-blur) */}
        <div
          aria-hidden="true"
          data-takvin-atmosphere={framing.phase}
          className="pointer-events-none fixed inset-0 z-[5] transition-opacity duration-700"
          style={{
            opacity: framing.opacity,
            backgroundImage: `${framing.topRimGradient}, ${framing.radialOverlayGradient}`,
          }}
        />

        {/* نشانگر کوتاه نبض سازندگی (حداکثر ۲ تا ۳ کلمه، بدون مسدود کردن مرکز صحنه) */}
        {showMomentumBadge && activeLabel && (
          <div
            key={momentum.pulseId}
            role="status"
            aria-live="polite"
            className={`pointer-events-none fixed top-[calc(env(safe-area-inset-top,0px)+4.35rem)] left-1/2 -translate-x-1/2 z-[45] px-3.5 py-1 rounded-full border text-xs font-extrabold tracking-tight shadow-[0_8px_22px_rgba(2,6,23,0.72)] flex items-center gap-1.5 ${
              prefersReducedMotion ? '' : 'animate-bounce'
            }`}
            style={{
              backgroundColor: 'rgba(7, 13, 28, 0.92)',
              borderColor: momentum.accentHex,
              color: '#FEF3C7',
              boxShadow: `0 0 18px ${momentum.accentHex}44, 0 6px 18px rgba(2,6,23,0.75)`,
            }}
          >
            <span
              aria-hidden="true"
              className="inline-block w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: momentum.accentHex }}
            />
            <span>{activeLabel}</span>
          </div>
        )}
      </>
    );
  },
);

TakvinLivingAtmosphereOverlay.displayName = 'TakvinLivingAtmosphereOverlay';
export default TakvinLivingAtmosphereOverlay;
