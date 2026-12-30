import React, { useCallback, useId, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Lock, ScrollText, X } from 'lucide-react';
import { getHeroLevel, resolveHeroRole } from '../data/heroes';
import { useHardwareBackDismiss } from '../hooks/useHardwareBackDismiss';
import { useViewportMetrics } from '../hooks/useViewportMetrics';
import type { Hero } from '../types/game';
import { resolveHeroDisplayRaceProfile } from '../utils/heroRaceSyncEngine';
import { buildHeroStoryProfile } from '../utils/heroStoryAndTrainingEngine';
import { formatHeroStoryModalViewModel } from '../utils/heroStoryModalViewModel';
import { clampModalZIndex, resolveModalLayoutSpec } from '../utils/modalSheetLayoutEngine';

export interface HeroStoryModalProps {
  isOpen: boolean;
  hero: Hero | null;
  onClose: () => void;
}

export const HeroStoryModal: React.FC<HeroStoryModalProps> = ({
  isOpen,
  hero,
  onClose,
}) => {
  const titleId = useId();
  const viewportMetrics = useViewportMetrics();
  const layout = resolveModalLayoutSpec(viewportMetrics, 'lg');
  const modalZIndex = clampModalZIndex(85);
  const active = isOpen && hero !== null;

  useHardwareBackDismiss(active, onClose, {
    id: 'hero-story-modal',
    priority: 45,
    labelFa: 'داستان قهرمان',
  });

  const stopPropagation = useCallback((event: React.SyntheticEvent) => {
    event.stopPropagation();
  }, []);

  const handleBackdropClick = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (event.target === event.currentTarget) {
        event.stopPropagation();
        onClose();
      }
    },
    [onClose],
  );

  const storyData = useMemo(() => {
    if (!hero) return null;

    const heroLevel = getHeroLevel(hero);
    const raceProfile = resolveHeroDisplayRaceProfile(hero);
    const resolvedRaceInput = raceProfile.isCanonical
      ? raceProfile.raceId
      : hero.raceId?.trim() || hero.race;
    const resolvedRole = resolveHeroRole(hero.heroClass, hero.role);

    const profile = buildHeroStoryProfile({
      id: hero.id,
      name: hero.name,
      raceId: resolvedRaceInput,
      level: heroLevel,
      role: resolvedRole,
    });

    const viewModel = formatHeroStoryModalViewModel(profile, heroLevel);

    return {
      raceProfile,
      viewModel,
    };
  }, [hero]);

  if (!active || !storyData) {
    return null;
  }

  const { raceProfile, viewModel } = storyData;
  const isBottomSheet = layout.presentation === 'bottom_sheet';

  const modalContent = (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-modal-presentation={layout.presentation}
      onClick={handleBackdropClick}
      onPointerDown={stopPropagation}
      onPointerMove={stopPropagation}
      onTouchStart={stopPropagation}
      onTouchMove={stopPropagation}
      onWheel={stopPropagation}
      style={{ zIndex: modalZIndex }}
      className={`fixed inset-0 flex bg-[#04020a]/85 backdrop-blur-md overscroll-contain ${
        isBottomSheet
          ? 'items-end justify-center pt-4 px-0 safe-area-top safe-area-x'
          : 'items-center justify-center p-3 sm:p-5 safe-area-top safe-area-bottom safe-area-x'
      }`}
    >
      <div
        onClick={stopPropagation}
        style={{
          maxHeight: layout.maxHeightStyle,
        }}
        className={`w-full ${layout.maxWidthClass} ${
          isBottomSheet ? 'rounded-b-none border-b-0' : 'rounded-2xl'
        } flex flex-col overflow-hidden border border-amber-300/30 bg-[#0d0718] text-slate-100 text-right shadow-[0_28px_72px_rgba(3,1,10,0.92)]`}
      >
        {isBottomSheet && (
          <div
            className="shrink-0 flex justify-center pt-2 pb-1 bg-[#140a24]"
            aria-hidden="true"
          >
            <span className="h-1 w-10 rounded-full bg-amber-200/25" />
          </div>
        )}

        {/* Header */}
        <header
          className={`${layout.stickyHeaderClass} flex items-start justify-between gap-3 border-b border-amber-300/20 bg-gradient-to-l from-[#1f1136] via-[#150b26] to-[#0f081b] px-4 sm:px-6 py-3.5`}
        >
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-amber-200/85">
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-300/35 bg-amber-400/10 px-2 py-0.5 font-bold text-amber-200 whitespace-nowrap">
                <span aria-hidden="true">{raceProfile.icon}</span>
                <span>{viewModel.raceNameFa}</span>
              </span>
              <span className="inline-flex items-center rounded-md border border-cyan-300/35 bg-cyan-400/10 px-2 py-0.5 font-extrabold text-cyan-200 tabular-nums whitespace-nowrap">
                {viewModel.levelBadgeFa}
              </span>
            </div>

            <h2
              id={titleId}
              className="text-base sm:text-xl font-extrabold text-amber-50 truncate"
            >
              {viewModel.heroName}
            </h2>

            <p className="text-xs sm:text-sm font-semibold text-amber-300/90 leading-relaxed">
              {viewModel.epithetFa}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="بستن داستان قهرمان"
            className="inline-flex min-w-[44px] min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-amber-300/35 bg-[#1b0f30] text-amber-200 transition-colors hover:border-amber-300 hover:bg-amber-400 hover:text-[#080410] active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 motion-reduce:transition-none motion-reduce:transform-none"
          >
            <X className="w-5 h-5" aria-hidden="true" />
            <span className="sr-only">×</span>
          </button>
        </header>

        {/* Scrollable Body */}
        <div
          style={{
            overscrollBehavior: 'contain',
            touchAction: 'pan-y',
          }}
          className={`${layout.bodyScrollClass} hud-scroll-isolated p-4 sm:p-6 space-y-5`}
        >
          {/* Origin Summary Card — stylized parchment/dark-glass panel */}
          <section
            aria-label="خلاصه سرآغاز قهرمان"
            className="rounded-xl border border-amber-300/30 bg-gradient-to-br from-[#231829]/95 via-[#181024]/95 to-[#100a19]/95 p-4 sm:p-5 shadow-[inset_0_1px_0_rgba(253,230,138,0.14)] space-y-2"
          >
            <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-amber-300">
              <ScrollText className="w-4 h-4 shrink-0" aria-hidden="true" />
              <h3>طومار تبار و سرآغاز</h3>
            </div>
            <p className="text-xs sm:text-sm leading-7 text-amber-50/95">
              {viewModel.originSummaryFa}
            </p>
          </section>

          {/* 3 Lore Chapters */}
          <section aria-label="فصل‌های داستان قهرمان" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-amber-200">
                <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                <h3>فصل‌های سرگذشت</h3>
              </div>
              <span className="text-xs font-bold text-slate-300 tabular-nums">
                {viewModel.progressSummaryFa}
              </span>
            </div>

            <div className="space-y-3">
              {viewModel.chapters.map((chapter) =>
                chapter.isUnlocked ? (
                  <article
                    key={chapter.id}
                    className="rounded-xl border border-amber-300/25 bg-[#160e28]/90 p-4 space-y-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-extrabold text-amber-300 shrink-0 tabular-nums">
                          {chapter.chapterNumberLabelFa}
                        </span>
                        <span className="text-slate-500" aria-hidden="true">
                          ·
                        </span>
                        <h4 className="text-xs sm:text-sm font-extrabold text-amber-50 truncate">
                          {chapter.titleFa}
                        </h4>
                      </div>
                      <span className="text-[11px] font-bold text-emerald-300 shrink-0">
                        {chapter.statusLabelFa}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm leading-7 text-slate-200/95">
                      {chapter.bodyFa || 'در حال حاضر محتوای این فصل آماده نگارش است.'}
                    </p>
                  </article>
                ) : (
                  <article
                    key={chapter.id}
                    aria-label={`${chapter.chapterNumberLabelFa} قفل‌شده`}
                    className="rounded-xl border border-slate-700/70 bg-[#0b0814]/90 p-4 flex items-start justify-between gap-3 opacity-85"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-extrabold text-slate-400 tabular-nums">
                          {chapter.chapterNumberLabelFa}
                        </span>
                        <span className="text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <h4 className="font-bold text-slate-300 truncate">
                          {chapter.titleFa}
                        </h4>
                      </div>
                      <p className="text-xs font-semibold text-amber-300/85 tabular-nums">
                        {chapter.lockRequirementFa}
                      </p>
                    </div>
                    <span
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900/90 text-slate-400"
                      aria-hidden="true"
                    >
                      <Lock className="w-4 h-4" />
                    </span>
                  </article>
                ),
              )}
              {viewModel.chapters.length === 0 && (
                <div className="rounded-xl border border-amber-300/25 bg-[#160e28]/90 p-4 text-center text-xs sm:text-sm text-slate-300">
                  طومار سرگذشت این قهرمان در حال تدوین است.
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Sticky Footer with Safe-Area Bottom Padding */}
        <footer
          style={{
            paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))',
          }}
          className={`${layout.stickyFooterClass} flex items-center justify-end border-t border-amber-300/20 bg-[#120922]/95 px-4 sm:px-6 pt-3`}
        >
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[80px] px-5 py-2 rounded-xl border border-amber-300/45 bg-amber-400 hover:bg-amber-300 active:scale-95 text-[#090412] text-xs sm:text-sm font-extrabold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 motion-reduce:transition-none motion-reduce:transform-none"
          >
            بستن
          </button>
        </footer>
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modalContent, document.body);
  }

  return modalContent;
};

export default HeroStoryModal;
