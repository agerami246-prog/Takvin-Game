import React, { useCallback, useId } from 'react';
import { useHardwareBackDismiss } from '../hooks/useHardwareBackDismiss';
import { useViewportMetrics } from '../hooks/useViewportMetrics';
import {
  clampModalZIndex,
  resolveModalLayoutSpec,
  type ModalSizeVariant,
} from '../utils/modalSheetLayoutEngine';

export interface ResponsiveModalShellProps {
  isOpen: boolean;
  onClose: () => void;
  titleFa?: string;
  subtitleFa?: string;
  size?: ModalSizeVariant;
  headerExtra?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  backStackId?: string;
  /** Optional overrides with RTL/mobile-safe defaults */
  dir?: 'rtl' | 'ltr';
  zIndex?: number;
  ariaLabel?: string;
  closeLabelFa?: string;
  headerIcon?: React.ReactNode;
  headerClassName?: string;
  bodyClassName?: string;
  footerClassName?: string;
  panelStyle?: React.CSSProperties;
  closeOnBackdropClick?: boolean;
  disableBodyScroll?: boolean;
}

/**
 * Reusable, RTL-first, accessible modal & bottom-sheet shell that adapts
 * automatically between mobile bottom sheets and tablet/desktop centered dialogs,
 * integrates with the shared hardware back-stack, and isolates pointer/touch/wheel
 * events from the underlying 3D canvas.
 */
export const ResponsiveModalShell: React.FC<ResponsiveModalShellProps> = ({
  isOpen,
  onClose,
  titleFa,
  subtitleFa,
  size = 'md',
  headerExtra,
  footer,
  children,
  className = '',
  backStackId,
  dir = 'rtl',
  zIndex = 60,
  ariaLabel,
  closeLabelFa = 'بستن پنجره',
  headerIcon,
  headerClassName = '',
  bodyClassName = '',
  footerClassName = '',
  panelStyle,
  closeOnBackdropClick = true,
  disableBodyScroll = false,
}) => {
  const titleId = useId();
  const viewportMetrics = useViewportMetrics();
  const layout = resolveModalLayoutSpec(viewportMetrics, size);
  const safeZIndex = clampModalZIndex(zIndex);

  useHardwareBackDismiss(isOpen, onClose, {
    id: backStackId,
    ...(titleFa ? { labelFa: titleFa } : {}),
  });

  const stopBackdropPropagation = useCallback((event: React.SyntheticEvent) => {
    event.stopPropagation();
  }, []);

  const handleBackdropClick = useCallback(() => {
    if (closeOnBackdropClick) {
      onClose();
    }
  }, [closeOnBackdropClick, onClose]);

  if (!isOpen) {
    return null;
  }

  const isBottomSheet = layout.presentation === 'bottom_sheet';
  const hasHeaderContent = Boolean(titleFa || subtitleFa || headerExtra || headerIcon);

  return (
    <div
      dir={dir}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleFa ? titleId : undefined}
      aria-label={!titleFa ? ariaLabel ?? closeLabelFa : undefined}
      data-modal-presentation={layout.presentation}
      onClick={handleBackdropClick}
      onPointerDown={stopBackdropPropagation}
      onPointerMove={stopBackdropPropagation}
      onTouchStart={stopBackdropPropagation}
      onTouchMove={stopBackdropPropagation}
      onWheel={stopBackdropPropagation}
      style={{ zIndex: safeZIndex }}
      className={`fixed inset-0 flex bg-slate-950/80 backdrop-blur-sm overscroll-contain ${
        isBottomSheet
          ? 'items-end justify-center pt-4 px-0 safe-area-top safe-area-x'
          : 'items-center justify-center p-2.5 sm:p-4 safe-area-top safe-area-bottom safe-area-x'
      }`}
    >
      <div
        onClick={stopBackdropPropagation}
        style={{
          maxHeight: layout.maxHeightStyle,
          ...panelStyle,
        }}
        className={`w-full ${layout.maxWidthClass} ${
          isBottomSheet ? 'rounded-b-none border-b-0' : 'rounded-2xl'
        } flex flex-col overflow-hidden border border-white/15 bg-[#0b1120] text-slate-100 shadow-[0_24px_64px_rgba(2,6,23,0.88)] ${
          dir === 'rtl' ? 'text-right' : 'text-left'
        } ${className}`}
      >
        {isBottomSheet && (
          <div className="shrink-0 flex justify-center pt-2 pb-1 bg-slate-900/95" aria-hidden="true">
            <span className="h-1 w-10 rounded-full bg-white/25" />
          </div>
        )}

        {/* Sticky RTL Header with >= 44x44px Close Button */}
        <div
          className={`${layout.stickyHeaderClass} flex items-center justify-between gap-2.5 border-b border-white/12 bg-slate-900/95 px-3.5 sm:px-5 py-3 ${headerClassName}`}
        >
          <div className="min-w-0 flex-1 flex items-center gap-2.5">
            {headerIcon ? <div className="shrink-0">{headerIcon}</div> : null}
            {hasHeaderContent ? (
              <div className="min-w-0 flex-1">
                {subtitleFa ? (
                  <p className="text-[11px] font-semibold text-slate-400 truncate">
                    {subtitleFa}
                  </p>
                ) : null}
                {titleFa ? (
                  <h2
                    id={titleId}
                    className="text-sm sm:text-base font-extrabold tracking-wide text-slate-50 truncate"
                  >
                    {titleFa}
                  </h2>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {headerExtra ? <div className="shrink-0">{headerExtra}</div> : null}
            <button
              type="button"
              onClick={onClose}
              aria-label={closeLabelFa}
              className="inline-flex min-w-[44px] min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-white/15 bg-slate-800/90 text-xl font-black leading-none text-slate-200 transition hover:border-rose-400/60 hover:bg-rose-500/20 hover:text-white active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              ×
            </button>
          </div>
        </div>

        {/* Scrollable Body with Touch & Overscroll Isolation */}
        <div
          style={
            disableBodyScroll
              ? undefined
              : {
                  overscrollBehavior: 'contain',
                  touchAction: 'pan-y',
                }
          }
          className={
            disableBodyScroll
              ? `flex-1 min-h-0 flex flex-col overflow-hidden ${bodyClassName}`
              : `${layout.bodyScrollClass} hud-scroll-isolated ${bodyClassName}`
          }
        >
          {children}
        </div>

        {/* Optional Sticky Footer with Bottom Safe-Area Padding */}
        {footer ? (
          <div
            style={{
              paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))',
            }}
            className={`${layout.stickyFooterClass} border-t border-white/12 bg-slate-950/90 px-3.5 sm:px-5 pt-3 ${footerClassName}`}
          >
            {footer}
          </div>
        ) : isBottomSheet ? (
          <div className="shrink-0 safe-area-bottom" aria-hidden="true" />
        ) : null}
      </div>
    </div>
  );
};

export default ResponsiveModalShell;
