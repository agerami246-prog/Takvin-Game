/**
 * Phase 15 — Conquest Progression Roadmap, Next-Unlock Guidance & 10x World Scope Counter
 *
 * Pure, deterministic, SSR/test-safe engine with zero side effects on import.
 * All numeric inputs are defensively guarded with `Number.isFinite` and clamped
 * cleanly so invalid or missing save fields never throw or emit `NaN`.
 */

export type MilestoneStatus = 'completed' | 'in_progress' | 'locked';

export type ConquestMilestoneId =
  | 'city_foundation'
  | 'law_orb_mastery'
  | 'dungeon_depths'
  | 'hell_realm'
  | 'city_conquest'
  | 'planet_colonization'
  | 'phoenix_taming';

export interface ConquestMilestoneItem {
  readonly id: ConquestMilestoneId;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly requirementFa: string;
  readonly status: MilestoneStatus;
  readonly progressPercent: number;
  readonly order: number;
}

export interface WorldScopeCounter {
  readonly dungeonsCleared: number;
  readonly dungeonTargetScale: number;
  readonly citiesConquered: number;
  readonly cityTargetScale: number;
  readonly planetsUnlocked: number;
  readonly planetTargetScale: number;
  readonly overallScopePercent: number;
  readonly summaryFa: string;
}

export interface ProgressionSnapshotInput {
  readonly playerLevel?: number;
  readonly buildingCount?: number;
  readonly masteredLawCount?: number;
  readonly dungeonsCleared?: number;
  readonly hellUnlocked?: boolean;
  readonly citiesConquered?: number;
  readonly planetsUnlocked?: number;
  readonly phoenixTamed?: boolean;
}

export interface ConquestRoadmapEvaluation {
  readonly milestones: ReadonlyArray<ConquestMilestoneItem>;
  readonly nextUnlock: ConquestMilestoneItem | null;
  readonly completedCount: number;
  readonly totalCount: number;
  readonly overallPercent: number;
}

export const WORLD_SCOPE_TARGETS = {
  dungeonTargetScale: 10,
  cityTargetScale: 10,
  planetTargetScale: 4,
} as const;

const MILESTONE_TARGETS = {
  cityFoundationBuildings: 3,
  lawOrbMasteryCount: 3,
  dungeonDepthsCleared: 3,
  hellRealmPlayerLevelHint: 5,
  cityConquestCount: 3,
  planetColonizationCount: 2,
} as const;

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const;

function sanitizeNonNegativeInt(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.floor(value);
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }
  if (value >= 100) {
    return 100;
  }
  return Math.round(value);
}

function toPersianDigits(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  return String(safe).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

interface SanitizedSnapshot {
  readonly playerLevel: number;
  readonly buildingCount: number;
  readonly masteredLawCount: number;
  readonly dungeonsCleared: number;
  readonly hellUnlocked: boolean;
  readonly citiesConquered: number;
  readonly planetsUnlocked: number;
  readonly phoenixTamed: boolean;
}

function sanitizeProgressionInput(
  input: ProgressionSnapshotInput | null | undefined,
): SanitizedSnapshot {
  return {
    playerLevel: sanitizeNonNegativeInt(input?.playerLevel),
    buildingCount: sanitizeNonNegativeInt(input?.buildingCount),
    masteredLawCount: sanitizeNonNegativeInt(input?.masteredLawCount),
    dungeonsCleared: sanitizeNonNegativeInt(input?.dungeonsCleared),
    hellUnlocked: Boolean(input?.hellUnlocked),
    citiesConquered: sanitizeNonNegativeInt(input?.citiesConquered),
    planetsUnlocked: sanitizeNonNegativeInt(input?.planetsUnlocked),
    phoenixTamed: Boolean(input?.phoenixTamed),
  };
}

interface RawMilestoneDraft {
  readonly id: ConquestMilestoneId;
  readonly order: number;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly requirementFa: string;
  readonly isCompleted: boolean;
  readonly progressPercent: number;
}

/**
 * Evaluates the 7-stage Conquest Progression Roadmap deterministically from live
 * or snapshot game state, computing milestone statuses, percentage progress,
 * Persian unlock requirements, and the player's highlighted `nextUnlock` goal.
 */
export function evaluateConquestRoadmap(
  input: ProgressionSnapshotInput,
): ConquestRoadmapEvaluation {
  const s = sanitizeProgressionInput(input);

  const cityFoundationCompleted =
    s.buildingCount >= MILESTONE_TARGETS.cityFoundationBuildings;
  const cityFoundationProgress = cityFoundationCompleted
    ? 100
    : clampPercent(
        (s.buildingCount / MILESTONE_TARGETS.cityFoundationBuildings) * 100,
      );

  const lawMasteryCompleted =
    s.masteredLawCount >= MILESTONE_TARGETS.lawOrbMasteryCount;
  const lawMasteryProgress = lawMasteryCompleted
    ? 100
    : clampPercent(
        (s.masteredLawCount / MILESTONE_TARGETS.lawOrbMasteryCount) * 100,
      );

  const dungeonDepthsCompleted =
    s.dungeonsCleared >= MILESTONE_TARGETS.dungeonDepthsCleared;
  const dungeonDepthsProgress = dungeonDepthsCompleted
    ? 100
    : clampPercent(
        (s.dungeonsCleared / MILESTONE_TARGETS.dungeonDepthsCleared) * 100,
      );

  const hellRealmCompleted = s.hellUnlocked;
  const hellRealmProgress = hellRealmCompleted
    ? 100
    : dungeonDepthsCompleted && s.playerLevel > 0
      ? Math.min(
          95,
          clampPercent(
            (s.playerLevel / MILESTONE_TARGETS.hellRealmPlayerLevelHint) * 95,
          ),
        )
      : 0;

  const cityConquestCompleted =
    s.citiesConquered >= MILESTONE_TARGETS.cityConquestCount;
  const cityConquestProgress = cityConquestCompleted
    ? 100
    : clampPercent(
        (s.citiesConquered / MILESTONE_TARGETS.cityConquestCount) * 100,
      );

  const planetColonizationCompleted =
    s.planetsUnlocked >= MILESTONE_TARGETS.planetColonizationCount;
  const planetColonizationProgress = planetColonizationCompleted
    ? 100
    : clampPercent(
        (s.planetsUnlocked / MILESTONE_TARGETS.planetColonizationCount) * 100,
      );

  const phoenixTamingCompleted = s.phoenixTamed;
  const phoenixTamingProgress = phoenixTamingCompleted ? 100 : 0;

  const drafts: ReadonlyArray<RawMilestoneDraft> = [
    {
      id: 'city_foundation',
      order: 1,
      titleFa: 'بنیان‌گذاری پایتخت',
      subtitleFa: 'ساخت نخستین سازه‌های شهری و تثبیت شالوده تمدن',
      requirementFa: cityFoundationCompleted
        ? 'پایتخت با موفقیت بنیان‌گذاری شد'
        : `ساخت حداقل ${toPersianDigits(MILESTONE_TARGETS.cityFoundationBuildings)} بنا در شهر (${toPersianDigits(Math.min(s.buildingCount, MILESTONE_TARGETS.cityFoundationBuildings))} از ${toPersianDigits(MILESTONE_TARGETS.cityFoundationBuildings)})`,
      isCompleted: cityFoundationCompleted,
      progressPercent: cityFoundationProgress,
    },
    {
      id: 'law_orb_mastery',
      order: 2,
      titleFa: 'تسلط بر گوی قوانین',
      subtitleFa: 'ادراک قوانین دائو و فعال‌سازی چرخه قدرت کیهانی',
      requirementFa: lawMasteryCompleted
        ? 'تسلط اولیه بر تالار قوانین تکمیل شد'
        : `تسلط بر ${toPersianDigits(MILESTONE_TARGETS.lawOrbMasteryCount)} قانون در گوی قوانین (${toPersianDigits(Math.min(s.masteredLawCount, MILESTONE_TARGETS.lawOrbMasteryCount))} از ${toPersianDigits(MILESTONE_TARGETS.lawOrbMasteryCount)})`,
      isCompleted: lawMasteryCompleted,
      progressPercent: lawMasteryProgress,
    },
    {
      id: 'dungeon_depths',
      order: 3,
      titleFa: 'اعماق سیاه‌چال‌ها',
      subtitleFa: 'پاکسازی طبقات نگهبان و کسب غنایم باستانی',
      requirementFa: dungeonDepthsCompleted
        ? 'فتح اولیه سیاه‌چال‌های سیاره تکمیل شد'
        : `پاکسازی حداقل ${toPersianDigits(MILESTONE_TARGETS.dungeonDepthsCleared)} سیاه‌چال (${toPersianDigits(Math.min(s.dungeonsCleared, MILESTONE_TARGETS.dungeonDepthsCleared))} از ${toPersianDigits(MILESTONE_TARGETS.dungeonDepthsCleared)})`,
      isCompleted: dungeonDepthsCompleted,
      progressPercent: dungeonDepthsProgress,
    },
    {
      id: 'hell_realm',
      order: 4,
      titleFa: 'گشودن قلمرو دوزخ',
      subtitleFa: 'ورود به طبقات آتشین دوزخ و آزمون اراده فرمانروا',
      requirementFa: hellRealmCompleted
        ? 'دروازه قلمرو دوزخ گشوده شده است'
        : `ارتقا به سطح ${toPersianDigits(MILESTONE_TARGETS.hellRealmPlayerLevelHint)} و گشودن دروازه قلمرو دوزخ`,
      isCompleted: hellRealmCompleted,
      progressPercent: hellRealmProgress,
    },
    {
      id: 'city_conquest',
      order: 5,
      titleFa: 'فتح شهرهای رقیب',
      subtitleFa: 'گسترش نفوذ در سراسر سیاره با فتح یا هم‌پیمانی شهرها',
      requirementFa: cityConquestCompleted
        ? 'سلطه بر شهرهای کلیدی سیاره تثبیت شد'
        : `فتح حداقل ${toPersianDigits(MILESTONE_TARGETS.cityConquestCount)} شهر در نقشه جهان (${toPersianDigits(Math.min(s.citiesConquered, MILESTONE_TARGETS.cityConquestCount))} از ${toPersianDigits(MILESTONE_TARGETS.cityConquestCount)})`,
      isCompleted: cityConquestCompleted,
      progressPercent: cityConquestProgress,
    },
    {
      id: 'planet_colonization',
      order: 6,
      titleFa: 'استعمار سیارات کهکشان',
      subtitleFa: 'سفر میان‌ستاره‌ای و برپایی کلونی در جهان‌های تازه',
      requirementFa: planetColonizationCompleted
        ? 'امپراتوری چندسیاره‌ای با موفقیت پایه‌گذاری شد'
        : `گشودن و استعمار حداقل ${toPersianDigits(MILESTONE_TARGETS.planetColonizationCount)} سیاره (${toPersianDigits(Math.min(s.planetsUnlocked, MILESTONE_TARGETS.planetColonizationCount))} از ${toPersianDigits(MILESTONE_TARGETS.planetColonizationCount)})`,
      isCompleted: planetColonizationCompleted,
      progressPercent: planetColonizationProgress,
    },
    {
      id: 'phoenix_taming',
      order: 7,
      titleFa: 'رام کردن ققنوس افسانه‌ای',
      subtitleFa: 'تسخیر نگهبان شعله ابدی و اوج‌گیری به قله اسطوره‌ای',
      requirementFa: phoenixTamingCompleted
        ? 'ققنوس افسانه‌ای در خدمت فرمانروا رام شده است'
        : 'رام کردن ققنوس آتشین در آتشفشان یا پناهگاه هیولاها',
      isCompleted: phoenixTamingCompleted,
      progressPercent: phoenixTamingProgress,
    },
  ];

  const firstIncompleteIdx = drafts.findIndex((draft) => !draft.isCompleted);

  const milestones: ConquestMilestoneItem[] = drafts.map((draft, index) => {
    let status: MilestoneStatus;
    if (draft.isCompleted) {
      status = 'completed';
    } else if (index === firstIncompleteIdx || draft.progressPercent > 0) {
      status = 'in_progress';
    } else {
      status = 'locked';
    }

    return {
      id: draft.id,
      titleFa: draft.titleFa,
      subtitleFa: draft.subtitleFa,
      requirementFa: draft.requirementFa,
      status,
      progressPercent: draft.progressPercent,
      order: draft.order,
    };
  });

  const completedCount = milestones.filter((m) => m.status === 'completed').length;
  const totalCount = milestones.length;
  const nextUnlock =
    firstIncompleteIdx >= 0 ? (milestones[firstIncompleteIdx] ?? null) : null;

  const progressSum = milestones.reduce((acc, m) => acc + m.progressPercent, 0);
  const overallPercent =
    totalCount > 0 ? clampPercent(progressSum / totalCount) : 0;

  return {
    milestones,
    nextUnlock,
    completedCount,
    totalCount,
    overallPercent,
  };
}

/**
 * Computes transparent conquest progress against the 10x world-scale targets
 * (dungeons, conquered cities, and unlocked planets) with clamped `[0, 100]`
 * percentage and a concise Persian summary label.
 */
export function computeWorldScopeCounter(
  input: ProgressionSnapshotInput,
): WorldScopeCounter {
  const s = sanitizeProgressionInput(input);
  const { dungeonTargetScale, cityTargetScale, planetTargetScale } =
    WORLD_SCOPE_TARGETS;

  const dungeonRatio = Math.min(1, s.dungeonsCleared / dungeonTargetScale);
  const cityRatio = Math.min(1, s.citiesConquered / cityTargetScale);
  const planetRatio = Math.min(1, s.planetsUnlocked / planetTargetScale);

  const overallScopePercent = clampPercent(
    ((dungeonRatio + cityRatio + planetRatio) / 3) * 100,
  );

  return {
    dungeonsCleared: s.dungeonsCleared,
    dungeonTargetScale,
    citiesConquered: s.citiesConquered,
    cityTargetScale,
    planetsUnlocked: s.planetsUnlocked,
    planetTargetScale,
    overallScopePercent,
    summaryFa: `وسعت فتح‌شده جهان: ${toPersianDigits(overallScopePercent)}٪`,
  };
}
