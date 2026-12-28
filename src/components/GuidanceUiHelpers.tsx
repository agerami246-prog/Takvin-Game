import React, { useCallback, useEffect, useState } from 'react';
import { HelpCircle, Lightbulb, X } from 'lucide-react';
import {
  GUIDANCE_JIT_TIPS,
  MODAL_QUICK_HELP_SPECS,
  hasSeenGuidanceTip,
  markGuidanceTipSeen,
  type GuidanceTipId,
  type ModalQuickHelpKey,
} from '../utils/playerGuidanceEngine';

export interface GuidanceJitTipBannerProps {
  readonly tipId: GuidanceTipId;
  readonly saveId: string;
  readonly className?: string;
}

/**
 * Lightweight, 1-line Just-in-Time tip shown at most once per `saveId` for
 * key 3D tools (terraforming, cemetery, dungeon). Zero `backdrop-filter`.
 */
export const GuidanceJitTipBanner: React.FC<GuidanceJitTipBannerProps> = React.memo(
  ({ tipId, saveId, className = '' }) => {
    const [dismissed, setDismissed] = useState<boolean>(() =>
      hasSeenGuidanceTip(saveId, tipId),
    );

    useEffect(() => {
      setDismissed(hasSeenGuidanceTip(saveId, tipId));
    }, [saveId, tipId]);

    const handleDismiss = useCallback(
      (event: React.MouseEvent<HTMLButtonElement>) => {
        event.stopPropagation();
        markGuidanceTipSeen(saveId, tipId);
        setDismissed(true);
      },
      [saveId, tipId],
    );

    if (dismissed) return null;

    const spec = GUIDANCE_JIT_TIPS[tipId];
    if (!spec) return null;

    return (
      <div
        dir="rtl"
        role="status"
        aria-live="polite"
        data-testid={`guidance-jit-tip-${tipId}`}
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
        className={`pointer-events-auto flex items-center justify-between gap-2 rounded-2xl border border-amber-400/50 bg-[#0b1224]/95 px-2.5 py-1 text-slate-100 shadow-lg max-w-[calc(100vw-1.5rem)] ${className}`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Lightbulb className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
          <span className="text-[11px] font-bold leading-snug text-amber-50">
            {spec.textFa}
          </span>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-95 text-[11px] font-black text-slate-950 whitespace-nowrap shrink-0 cursor-pointer transition"
        >
          {spec.dismissLabelFa}
        </button>
      </div>
    );
  },
);

GuidanceJitTipBanner.displayName = 'GuidanceJitTipBanner';

export interface ModalQuickHelpButtonProps {
  readonly helpKey: ModalQuickHelpKey;
  readonly popoverAlignClass?: string;
}

/**
 * Small `؟` button with a standard 44x44px touch target that opens a clean,
 * 2-line Persian explanation popover for core modals without cluttering headers.
 */
export const ModalQuickHelpButton: React.FC<ModalQuickHelpButtonProps> = React.memo(
  ({ helpKey, popoverAlignClass = 'end-0 top-12' }) => {
    const [open, setOpen] = useState(false);
    const spec = MODAL_QUICK_HELP_SPECS[helpKey];

    useEffect(() => {
      if (!open || typeof window === 'undefined') return;
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          setOpen(false);
        }
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }, [open]);

    const toggleOpen = useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      setOpen((prev) => !prev);
    }, []);

    const close = useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      setOpen(false);
    }, []);

    if (!spec) return null;

    return (
      <div
        dir="rtl"
        className="relative inline-flex items-center shrink-0"
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={toggleOpen}
          aria-expanded={open}
          aria-label={spec.titleFa}
          title={spec.titleFa}
          data-testid={`modal-quick-help-btn-${helpKey}`}
          className="inline-flex min-w-[44px] min-h-[44px] items-center justify-center rounded-xl text-amber-200 hover:bg-white/10 active:scale-95 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          <span className="inline-flex w-7 h-7 items-center justify-center rounded-full border border-amber-400/50 bg-amber-500/15 text-xs font-black text-amber-200">
            <HelpCircle className="w-4 h-4" aria-hidden="true" />
          </span>
        </button>

        {open && (
          <div
            role="tooltip"
            data-testid={`modal-quick-help-popover-${helpKey}`}
            onClick={(e) => e.stopPropagation()}
            className={`absolute z-[90] w-[min(78vw,280px)] rounded-2xl border border-amber-400/45 bg-[#0a1224] p-3 text-right shadow-2xl ${popoverAlignClass}`}
          >
            <div className="flex items-start justify-between gap-2 mb-1">
              <span className="text-xs font-black text-amber-200">{spec.titleFa}</span>
              <button
                type="button"
                onClick={close}
                aria-label="بستن راهنما"
                className="inline-flex min-w-[28px] min-h-[28px] items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-100">
              {spec.line1Fa}
              <br />
              {spec.line2Fa}
            </p>
          </div>
        )}
      </div>
    );
  },
);

ModalQuickHelpButton.displayName = 'ModalQuickHelpButton';
