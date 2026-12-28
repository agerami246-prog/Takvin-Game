/**
 * Pure, deterministic, SSR/test-safe view-model formatter for HeroStoryModal.
 *
 * Delegates all lore generation, epithets, race names, and chapter unlock
 * thresholds to Phase 10's `buildHeroStoryProfile` so offline UI rendering and
 * unit tests share one canonical source of truth.
 */

import {
  buildHeroStoryProfile,
  type BuildHeroStoryInput,
  type HeroStoryChapter,
  type HeroStoryProfile,
} from './heroStoryAndTrainingEngine';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const;

export interface HeroStoryChapterViewModel {
  readonly id: string;
  readonly chapterIndex: number;
  readonly chapterNumberLabelFa: string;
  readonly titleFa: string;
  readonly bodyFa: string | null;
  readonly unlockedAtLevel: number;
  readonly isUnlocked: boolean;
  readonly statusLabelFa: string;
  readonly lockRequirementFa: string | null;
}

export interface HeroStoryModalViewModel {
  readonly heroId: string;
  readonly heroName: string;
  readonly epithetFa: string;
  readonly raceId: string;
  readonly raceNameFa: string;
  readonly level: number;
  readonly levelBadgeFa: string;
  readonly originSummaryFa: string;
  readonly unlockedChaptersCount: number;
  readonly totalChaptersCount: number;
  readonly progressSummaryFa: string;
  readonly chapters: ReadonlyArray<HeroStoryChapterViewModel>;
}

export function formatStoryPersianDigits(value: number): string {
  const safe = Number.isFinite(value) ? Math.trunc(value) : 0;
  return String(safe).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

function sanitizeHeroLevel(level: number | undefined): number {
  if (typeof level !== 'number' || !Number.isFinite(level)) {
    return 1;
  }
  const truncated = Math.trunc(level);
  return truncated >= 1 ? truncated : 1;
}

export function formatHeroLevelBadgeFa(level: number | undefined): string {
  const safeLevel = sanitizeHeroLevel(level);
  return `سطح ${formatStoryPersianDigits(safeLevel)}`;
}

export function formatHeroStoryChapterCard(
  chapter: HeroStoryChapter,
): HeroStoryChapterViewModel {
  const safeIndex =
    typeof chapter.chapterIndex === 'number' && Number.isFinite(chapter.chapterIndex)
      ? Math.max(1, Math.trunc(chapter.chapterIndex))
      : 1;
  const safeUnlockLevel = sanitizeHeroLevel(chapter.unlockedAtLevel);
  const isUnlocked = Boolean(chapter.isUnlocked);

  return Object.freeze({
    id: chapter.id,
    chapterIndex: safeIndex,
    chapterNumberLabelFa: `فصل ${formatStoryPersianDigits(safeIndex)}`,
    titleFa: chapter.titleFa,
    bodyFa: isUnlocked ? chapter.bodyFa : null,
    unlockedAtLevel: safeUnlockLevel,
    isUnlocked,
    statusLabelFa: isUnlocked ? 'بازشده' : 'قفل‌شده',
    lockRequirementFa: isUnlocked
      ? null
      : `قفل‌شده — در سطح ${formatStoryPersianDigits(safeUnlockLevel)} باز می‌شود`,
  });
}

export function formatHeroStoryModalViewModel(
  profile: HeroStoryProfile,
  heroLevel?: number,
): HeroStoryModalViewModel {
  const safeLevel = sanitizeHeroLevel(heroLevel);
  const chapters = profile.chapters.map(formatHeroStoryChapterCard);
  const unlockedChaptersCount = chapters.filter((chapter) => chapter.isUnlocked).length;
  const totalChaptersCount = chapters.length;

  return Object.freeze({
    heroId: profile.heroId,
    heroName: profile.heroName,
    epithetFa: profile.epithetFa,
    raceId: profile.raceId,
    raceNameFa: profile.raceNameFa,
    level: safeLevel,
    levelBadgeFa: formatHeroLevelBadgeFa(safeLevel),
    originSummaryFa: profile.originSummaryFa,
    unlockedChaptersCount,
    totalChaptersCount,
    progressSummaryFa: `${formatStoryPersianDigits(unlockedChaptersCount)} از ${formatStoryPersianDigits(totalChaptersCount)} فصل بازشده`,
    chapters: Object.freeze(chapters),
  });
}

export function buildHeroStoryModalViewModel(
  hero: BuildHeroStoryInput,
): HeroStoryModalViewModel {
  const profile = buildHeroStoryProfile(hero);
  return formatHeroStoryModalViewModel(profile, hero?.level);
}
