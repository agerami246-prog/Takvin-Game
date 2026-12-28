import React, { useCallback, useEffect, useId, useRef, useState } from 'react';

export interface ContextTooltipProps {
  title: string;
  costText?: string;
  benefitText: string;
  detailText?: string;
  badgeText?: string;
  placement?: 'top' | 'bottom';
  align?: 'center' | 'start' | 'end';
  wrapperClassName?: string;
  children: React.ReactNode;
}

const HOLD_DELAY_MS = 320;
const HOVER_DELAY_MS = 110;

export const ContextTooltip: React.FC<ContextTooltipProps> = ({
  title,
  costText,
  benefitText,
  detailText,
  badgeText,
  placement = 'top',
  align = 'center',
  wrapperClassName = 'inline-flex',
  children,
}) => {
  const tooltipId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hoverTimerRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const suppressNextClickRef = useRef(false);

  const clearTimers = useCallback(() => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  useEffect(() => {
    if (!isOpen) return;

    const handleOutsidePointer = (event: PointerEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setIsOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    window.addEventListener('pointerdown', handleOutsidePointer, true);
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('pointerdown', handleOutsidePointer, true);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  const handleMouseEnter = () => {
    clearTimers();
    hoverTimerRef.current = window.setTimeout(() => {
      setIsOpen(true);
    }, HOVER_DELAY_MS);
  };

  const handleMouseLeave = () => {
    clearTimers();
    setIsOpen(false);
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse') return;
    clearTimers();
    suppressNextClickRef.current = false;
    holdTimerRef.current = window.setTimeout(() => {
      suppressNextClickRef.current = true;
      setIsOpen(true);
    }, HOLD_DELAY_MS);
  };

  const handlePointerUpOrCancel = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const handleClickCapture = (event: React.MouseEvent<HTMLDivElement>) => {
    if (suppressNextClickRef.current) {
      event.preventDefault();
      event.stopPropagation();
      suppressNextClickRef.current = false;
    }
  };

  const placementClasses =
    placement === 'bottom' ? 'top-full mt-2' : 'bottom-full mb-2';

  const alignClasses =
    align === 'start'
      ? 'right-0'
      : align === 'end'
        ? 'left-0'
        : 'left-1/2 -translate-x-1/2';

  return (
    <div
      ref={containerRef}
      aria-describedby={isOpen ? tooltipId : undefined}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocus={() => setIsOpen(true)}
      onBlur={() => setIsOpen(false)}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      onClickCapture={handleClickCapture}
      onContextMenu={(e) => {
        if (isOpen) {
          e.preventDefault();
        }
      }}
      className={`relative select-none ${wrapperClassName}`}
    >
      {children}

      {isOpen && (
        <div
          id={tooltipId}
          role="tooltip"
          dir="rtl"
          className={`pointer-events-none absolute z-[90] w-[225px] sm:w-[255px] rounded-xl bg-[#0c1224] border-2 border-amber-400/85 p-2.5 text-right shadow-[0_14px_32px_rgba(0,0,0,0.92)] ${placementClasses} ${alignClasses}`}
        >
          <div className="flex items-center justify-between gap-1.5 border-b border-white/10 pb-1.5 mb-1.5">
            <span className="text-[11px] sm:text-xs font-extrabold text-amber-300 truncate">
              {title}
            </span>
            {badgeText && (
              <span className="px-1.5 py-0.5 rounded bg-amber-400/20 border border-amber-400/50 text-[10px] font-black text-amber-200 tabular-nums shrink-0">
                {badgeText}
              </span>
            )}
          </div>

          {costText && (
            <div className="mb-1 flex items-center justify-between gap-1 text-[10.5px] font-extrabold text-cyan-300 tabular-nums">
              <span className="text-slate-400">هزینه / وضعیت:</span>
              <span>{costText}</span>
            </div>
          )}

          <p className="text-[11px] font-bold text-slate-100 leading-snug">
            {benefitText}
          </p>

          {detailText && (
            <p className="mt-1 pt-1 border-t border-white/10 text-[10px] font-semibold text-emerald-300/95 leading-snug tabular-nums">
              {detailText}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
