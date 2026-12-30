import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type { ActionHintItem, ActionHintTone } from '../utils/mobileFeedbackTooltipEngine';

export interface MobileActionHintPillProps {
  readonly hint: ActionHintItem | null;
  readonly className?: string;
}

interface ToneVisualClasses {
  readonly containerClass: string;
  readonly iconClass: string;
  readonly dotClass: string;
}

const TONE_VISUAL_CLASSES: Readonly<Record<ActionHintTone, ToneVisualClasses>> = {
  info: {
    containerClass:
      'bg-[#070d1c]/92 border-sky-400/50 text-sky-50 shadow-[0_12px_32px_rgba(2,6,23,0.72)]',
    iconClass: 'text-sky-300',
    dotClass: 'bg-sky-400',
  },
  success: {
    containerClass:
      'bg-[#071513]/92 border-emerald-400/55 text-emerald-50 shadow-[0_12px_32px_rgba(2,6,23,0.72)]',
    iconClass: 'text-emerald-300',
    dotClass: 'bg-emerald-400',
  },
  warning: {
    containerClass:
      'bg-[#171105]/92 border-amber-400/55 text-amber-50 shadow-[0_12px_32px_rgba(2,6,23,0.72)]',
    iconClass: 'text-amber-300',
    dotClass: 'bg-amber-400',
  },
  error: {
    containerClass:
      'bg-[#19080c]/92 border-rose-400/60 text-rose-50 shadow-[0_12px_32px_rgba(2,6,23,0.72)]',
    iconClass: 'text-rose-300',
    dotClass: 'bg-rose-400',
  },
};

function renderToneIcon(tone: ActionHintTone, className: string) {
  switch (tone) {
    case 'success':
      return <CheckCircle2 className={className} aria-hidden="true" />;
    case 'warning':
      return <AlertTriangle className={className} aria-hidden="true" />;
    case 'error':
      return <AlertCircle className={className} aria-hidden="true" />;
    case 'info':
    default:
      return <Info className={className} aria-hidden="true" />;
  }
}

/**
 * Sleek, compact, strictly non-blocking (`pointer-events-none`) RTL glass pill
 * positioned safely above the bottom dock so brief tactile feedback never blocks
 * 3D canvas gestures or HUD buttons.
 */
const MobileActionHintPillComponent: React.FC<MobileActionHintPillProps> = ({
  hint,
  className = '',
}) => {
  if (!hint) {
    return null;
  }

  const visual = TONE_VISUAL_CLASSES[hint.tone] ?? TONE_VISUAL_CLASSES.info;

  return (
    <div
      dir="rtl"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-action-hint-tone={hint.tone}
      className={`pointer-events-none select-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+84px)] z-[55] flex justify-center px-3 safe-area-x ${className}`}
    >
      <div
        key={hint.id}
        className={`pointer-events-none animate-fade-in inline-flex items-center gap-2 max-w-[min(92vw,380px)] px-3.5 py-2 rounded-full border backdrop-blur-md text-xs font-extrabold leading-snug ${visual.containerClass}`}
      >
        <span className="inline-flex items-center justify-center shrink-0">
          {renderToneIcon(hint.tone, `w-3.5 h-3.5 shrink-0 ${visual.iconClass}`)}
        </span>
        <span className="truncate">{hint.messageFa}</span>
        <span
          aria-hidden="true"
          className={`w-1.5 h-1.5 rounded-full shrink-0 opacity-85 ${visual.dotClass}`}
        />
      </div>
    </div>
  );
};

export const MobileActionHintPill = React.memo(MobileActionHintPillComponent);
MobileActionHintPill.displayName = 'MobileActionHintPill';

export default MobileActionHintPill;
