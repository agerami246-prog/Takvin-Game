import React from 'react';
import { playTactileSfxSafe } from '../utils/dynamicAudioFeelEngine';

export interface QuickHelpButtonProps {
  topicId?: string | null;
  onOpenTopic: (topicId: string | null) => void;
  ariaLabel?: string;
  title?: string;
  isActive?: boolean;
  isMuted?: boolean;
  className?: string;
}

function triggerTapSfx(muted: boolean): void {
  try {
    playTactileSfxSafe('ui_tap', { muted });
  } catch {
    // Safe no-op in SSR or headless test environments
  }
}

export const QuickHelpButton: React.FC<QuickHelpButtonProps> = ({
  topicId = null,
  onOpenTopic,
  ariaLabel = 'راهنمای سریع و دایره‌المعارف تصویری',
  title = 'راهنمای سریع (؟)',
  isActive = false,
  isMuted = false,
  className = '',
}) => {
  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    triggerTapSfx(isMuted);
    onOpenTopic(topicId ?? null);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={ariaLabel}
      aria-expanded={isActive}
      title={title}
      className={`pointer-events-auto inline-flex items-center justify-center min-w-[44px] min-h-[44px] px-2.5 rounded-full border text-sm font-black leading-none transition-all active:scale-95 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
        isActive
          ? 'bg-amber-400 text-slate-950 border-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.45)]'
          : 'bg-[#070d1c]/92 hover:bg-amber-500/20 border-amber-400/50 text-amber-200 shadow-md'
      } ${className}`}
    >
      <span aria-hidden="true">؟</span>
    </button>
  );
};
