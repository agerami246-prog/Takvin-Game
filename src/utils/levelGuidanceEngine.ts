export type GuidanceActionTarget =
  | 'build_plot'
  | 'train_army'
  | 'open_battle'
  | 'open_daos'
  | 'open_evolution'
  | 'open_planet'
  | 'open_galaxy'
  | 'open_events';

export interface LevelGuidanceSnapshot {
  rulerLevel?: number;
  buildingCount?: number;
  emptyPlotCount?: number;
  armyCount?: number;
  battlesWon?: number;
  comprehendedDaoCount?: number;
  activePlanetLawCount?: number;
  hasHeroAvatar?: boolean;
  planetStage?: number;
  claimedStepIds?: string[];
}

export interface GuidanceStepDefinition {
  id: string;
  minLevel: number;
  titleFa: string;
  titleEn: string;
  instructionFa: string;
  instructionEn: string;
  actionLabelFa: string;
  actionLabelEn: string;
  actionTarget: GuidanceActionTarget;
  rewardGold: number;
  rewardDiamonds: number;
  progressTarget: number;
}

export interface GuidanceStepState extends GuidanceStepDefinition {
  progressCurrent: number;
  isUnlocked: boolean;
  isCompleted: boolean;
  isClaimed: boolean;
}

export interface LevelGuidanceEvaluation {
  rulerLevel: number;
  activeStep: GuidanceStepState | null;
  allSteps: GuidanceStepState[];
  completedCount: number;
  claimedCount: number;
  totalCount: number;
  hasClaimableReward: boolean;
}

export interface ClaimGuidanceRewardResult {
  nextClaimedStepIds: string[];
  rewardGold: number;
  rewardDiamonds: number;
  claimed: boolean;
}

export const LEVEL_GUIDANCE_STEPS: readonly GuidanceStepDefinition[] = [
  {
    id: 'lvl1_build_city',
    minLevel: 1,
    titleFa: 'بنیان‌گذاری شهر',
    titleEn: 'Found Your City',
    instructionFa: 'روی زمین‌های خالی شهر کلیک کنید و حداقل ۲ سازه بسازید.',
    instructionEn: 'Tap empty city plots and construct at least 2 buildings.',
    actionLabelFa: 'ساخت سازه',
    actionLabelEn: 'Build',
    actionTarget: 'build_plot',
    rewardGold: 500,
    rewardDiamonds: 10,
    progressTarget: 2,
  },
  {
    id: 'lvl1_train_garrison',
    minLevel: 1,
    titleFa: 'تشکیل پادگان نخست',
    titleEn: 'Train First Garrison',
    instructionFa: 'ارتش شهر را گسترش دهید و دست‌کم ۱۰ سرباز آموزش دهید.',
    instructionEn: 'Expand your barracks and train at least 10 soldiers.',
    actionLabelFa: 'آموزش نیرو',
    actionLabelEn: 'Train Army',
    actionTarget: 'train_army',
    rewardGold: 800,
    rewardDiamonds: 15,
    progressTarget: 10,
  },
  {
    id: 'lvl2_first_victory',
    minLevel: 2,
    titleFa: 'نخستین پیروزی میدان',
    titleEn: 'First Battle Victory',
    instructionFa: 'وارد میدان نبرد شوید و اولین درگیری خود را با پیروزی به پایان برسانید.',
    instructionEn: 'Enter the battle arena and win your very first clash.',
    actionLabelFa: 'ورود به نبرد',
    actionLabelEn: 'Battle',
    actionTarget: 'open_battle',
    rewardGold: 1200,
    rewardDiamonds: 20,
    progressTarget: 1,
  },
  {
    id: 'lvl3_comprehend_dao',
    minLevel: 3,
    titleFa: 'درک نخستین قانون دائو',
    titleEn: 'Comprehend First Dao Law',
    instructionFa: 'پنل ۳۰۰۰ دائو را باز کنید و اولین قانون کیهانی خود را درک نمایید.',
    instructionEn: 'Open the 3,000 Daos panel and comprehend your first Dao Law.',
    actionLabelFa: 'پنل دائوها',
    actionLabelEn: 'Open Daos',
    actionTarget: 'open_daos',
    rewardGold: 1800,
    rewardDiamonds: 25,
    progressTarget: 1,
  },
  {
    id: 'lvl4_manifest_planet_law',
    minLevel: 4,
    titleFa: 'تجلی قانون بر سیاره',
    titleEn: 'Manifest Planet Dao Law',
    instructionFa: 'یک قانون دائو را به صورت سه‌بعدی در مدار سیاره خود فعال کنید.',
    instructionEn: 'Activate a comprehended Dao Law in 3D around your planet.',
    actionLabelFa: 'تجلی قانون',
    actionLabelEn: 'Manifest Law',
    actionTarget: 'open_daos',
    rewardGold: 2500,
    rewardDiamonds: 30,
    progressTarget: 1,
  },
  {
    id: 'lvl5_evolve_planet',
    minLevel: 5,
    titleFa: 'جهش تکاملی سیاره',
    titleEn: 'Evolve Planet to Stage 2',
    instructionFa: 'نمای سیاره را باز کنید و جهان خود را به مرحله تکاملی ۲ ارتقا دهید.',
    instructionEn: 'Open the Planet view and advance your world to Stage 2 or higher.',
    actionLabelFa: 'نمای سیاره',
    actionLabelEn: 'Open Planet',
    actionTarget: 'open_planet',
    rewardGold: 3500,
    rewardDiamonds: 40,
    progressTarget: 2,
  },
  {
    id: 'lvl6_build_legion',
    minLevel: 6,
    titleFa: 'تدارک لژیون بزرگ',
    titleEn: 'Assemble a Great Legion',
    instructionFa: 'تعداد نیروهای رزمی خود را به ۳۵ سرباز یا بیشتر برسانید.',
    instructionEn: 'Grow your combat forces to 35 or more trained soldiers.',
    actionLabelFa: 'تقویت ارتش',
    actionLabelEn: 'Train Legion',
    actionTarget: 'train_army',
    rewardGold: 4500,
    rewardDiamonds: 45,
    progressTarget: 35,
  },
  {
    id: 'lvl7_living_avatar',
    minLevel: 7,
    titleFa: 'تبدیل قهرمان به آواتار دائو',
    titleEn: 'Awaken Living Dao Avatar',
    instructionFa: 'در پنل دائوها، قهرمان خود را به یک آواتار زنده سه‌بعدی دائو تبدیل کنید.',
    instructionEn: 'Transform your champion into a Living 3D Dao Avatar in the Daos panel.',
    actionLabelFa: 'بیداری آواتار',
    actionLabelEn: 'Awaken Avatar',
    actionTarget: 'open_daos',
    rewardGold: 6000,
    rewardDiamonds: 60,
    progressTarget: 1,
  },
  {
    id: 'lvl8_dao_fusion',
    minLevel: 8,
    titleFa: 'ادغام قوانین دائو',
    titleEn: 'Trigger 3D Dao Fusion',
    instructionFa: 'هم‌زمان ۲ قانون دائو را روی سیاره فعال کنید تا هم‌افزایی سه‌بعدی شکل بگیرد.',
    instructionEn: 'Manifest 2 Dao Laws simultaneously on your planet to trigger 3D Dao Fusion.',
    actionLabelFa: 'ادغام دائو',
    actionLabelEn: 'Fuse Daos',
    actionTarget: 'open_daos',
    rewardGold: 8000,
    rewardDiamonds: 80,
    progressTarget: 2,
  },
  {
    id: 'lvl10_celestial_ascension',
    minLevel: 10,
    titleFa: 'عروج کیهانی و تسلط کهکشانی',
    titleEn: 'Celestial Ascension',
    instructionFa: 'سیاره را به مرحله ۴ برسانید و نقشه کهکشان را فتح کنید.',
    instructionEn: 'Advance your planet to Stage 4+ and project power across the Galaxy.',
    actionLabelFa: 'نقشه کهکشان',
    actionLabelEn: 'Open Galaxy',
    actionTarget: 'open_galaxy',
    rewardGold: 15000,
    rewardDiamonds: 120,
    progressTarget: 4,
  },
] as const;

function sanitizeCount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.floor(value);
}

function sanitizeLevel(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 1) {
    return 1;
  }
  return Math.floor(value);
}

function sanitizeClaimedIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) {
    return [];
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of ids) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed.length > 0 && !seen.has(trimmed)) {
        seen.add(trimmed);
        result.push(trimmed);
      }
    }
  }
  return result;
}

interface NormalizedSnapshot {
  rulerLevel: number;
  buildingCount: number;
  hasExplicitEmptyPlotZero: boolean;
  armyCount: number;
  battlesWon: number;
  comprehendedDaoCount: number;
  activePlanetLawCount: number;
  hasHeroAvatar: boolean;
  planetStage: number;
  claimedIds: string[];
  claimedSet: Set<string>;
}

function normalizeSnapshot(
  snapshot: LevelGuidanceSnapshot | null | undefined,
): NormalizedSnapshot {
  const safe = snapshot && typeof snapshot === 'object' ? snapshot : {};
  const hasExplicitEmptyPlotZero =
    typeof safe.emptyPlotCount === 'number' &&
    Number.isFinite(safe.emptyPlotCount) &&
    Math.floor(safe.emptyPlotCount) <= 0;

  const claimedIds = sanitizeClaimedIds(safe.claimedStepIds);

  return {
    rulerLevel: sanitizeLevel(safe.rulerLevel),
    buildingCount: sanitizeCount(safe.buildingCount),
    hasExplicitEmptyPlotZero,
    armyCount: sanitizeCount(safe.armyCount),
    battlesWon: sanitizeCount(safe.battlesWon),
    comprehendedDaoCount: sanitizeCount(safe.comprehendedDaoCount),
    activePlanetLawCount: sanitizeCount(safe.activePlanetLawCount),
    hasHeroAvatar: safe.hasHeroAvatar === true,
    planetStage: sanitizeCount(safe.planetStage),
    claimedIds,
    claimedSet: new Set(claimedIds),
  };
}

function computeStepProgress(
  step: GuidanceStepDefinition,
  norm: NormalizedSnapshot,
): { progressCurrent: number; isCompleted: boolean } {
  switch (step.id) {
    case 'lvl1_build_city': {
      const completedByFill =
        norm.hasExplicitEmptyPlotZero && norm.buildingCount >= 1;
      const isCompleted = norm.buildingCount >= 2 || completedByFill;
      const progressCurrent = isCompleted
        ? step.progressTarget
        : Math.min(step.progressTarget, norm.buildingCount);
      return { progressCurrent, isCompleted };
    }
    case 'lvl1_train_garrison': {
      const progressCurrent = Math.min(step.progressTarget, norm.armyCount);
      return {
        progressCurrent,
        isCompleted: norm.armyCount >= step.progressTarget,
      };
    }
    case 'lvl2_first_victory': {
      const progressCurrent = Math.min(step.progressTarget, norm.battlesWon);
      return {
        progressCurrent,
        isCompleted: norm.battlesWon >= step.progressTarget,
      };
    }
    case 'lvl3_comprehend_dao': {
      const progressCurrent = Math.min(
        step.progressTarget,
        norm.comprehendedDaoCount,
      );
      return {
        progressCurrent,
        isCompleted: norm.comprehendedDaoCount >= step.progressTarget,
      };
    }
    case 'lvl4_manifest_planet_law': {
      const progressCurrent = Math.min(
        step.progressTarget,
        norm.activePlanetLawCount,
      );
      return {
        progressCurrent,
        isCompleted: norm.activePlanetLawCount >= step.progressTarget,
      };
    }
    case 'lvl5_evolve_planet': {
      const progressCurrent = Math.min(step.progressTarget, norm.planetStage);
      return {
        progressCurrent,
        isCompleted: norm.planetStage >= step.progressTarget,
      };
    }
    case 'lvl6_build_legion': {
      const progressCurrent = Math.min(step.progressTarget, norm.armyCount);
      return {
        progressCurrent,
        isCompleted: norm.armyCount >= step.progressTarget,
      };
    }
    case 'lvl7_living_avatar': {
      const progressCurrent = norm.hasHeroAvatar ? 1 : 0;
      return {
        progressCurrent,
        isCompleted: norm.hasHeroAvatar,
      };
    }
    case 'lvl8_dao_fusion': {
      const progressCurrent = Math.min(
        step.progressTarget,
        norm.activePlanetLawCount,
      );
      return {
        progressCurrent,
        isCompleted: norm.activePlanetLawCount >= step.progressTarget,
      };
    }
    case 'lvl10_celestial_ascension': {
      const progressCurrent = Math.min(step.progressTarget, norm.planetStage);
      return {
        progressCurrent,
        isCompleted: norm.planetStage >= step.progressTarget,
      };
    }
    default:
      return { progressCurrent: 0, isCompleted: false };
  }
}

export function evaluateLevelGuidance(
  snapshot: LevelGuidanceSnapshot,
): LevelGuidanceEvaluation {
  const norm = normalizeSnapshot(snapshot);

  const allSteps: GuidanceStepState[] = LEVEL_GUIDANCE_STEPS.map((step) => {
    const isUnlocked = norm.rulerLevel >= step.minLevel;
    const { progressCurrent, isCompleted } = computeStepProgress(step, norm);
    const isClaimed = norm.claimedSet.has(step.id);

    return {
      ...step,
      progressCurrent,
      isUnlocked,
      isCompleted,
      isClaimed,
    };
  });

  const claimableStep =
    allSteps.find((s) => s.isUnlocked && s.isCompleted && !s.isClaimed) ?? null;
  const unlockedIncompleteStep =
    allSteps.find((s) => s.isUnlocked && !s.isCompleted && !s.isClaimed) ?? null;
  const upcomingLockedStep =
    allSteps.find((s) => !s.isUnlocked && !s.isClaimed) ?? null;

  const activeStep =
    claimableStep ?? unlockedIncompleteStep ?? upcomingLockedStep ?? null;

  const completedCount = allSteps.filter((s) => s.isCompleted).length;
  const claimedCount = allSteps.filter((s) => s.isClaimed).length;

  return {
    rulerLevel: norm.rulerLevel,
    activeStep,
    allSteps,
    completedCount,
    claimedCount,
    totalCount: allSteps.length,
    hasClaimableReward: claimableStep !== null,
  };
}

export function claimGuidanceStepReward(
  snapshot: LevelGuidanceSnapshot,
  stepId: string,
): ClaimGuidanceRewardResult {
  const norm = normalizeSnapshot(snapshot);
  const evaluation = evaluateLevelGuidance(snapshot);

  if (typeof stepId !== 'string' || stepId.trim().length === 0) {
    return {
      nextClaimedStepIds: norm.claimedIds,
      rewardGold: 0,
      rewardDiamonds: 0,
      claimed: false,
    };
  }

  const targetStep = evaluation.allSteps.find((s) => s.id === stepId);
  if (
    !targetStep ||
    !targetStep.isUnlocked ||
    !targetStep.isCompleted ||
    targetStep.isClaimed
  ) {
    return {
      nextClaimedStepIds: norm.claimedIds,
      rewardGold: 0,
      rewardDiamonds: 0,
      claimed: false,
    };
  }

  const nextClaimedStepIds = Array.from(
    new Set([...norm.claimedIds, targetStep.id]),
  );

  return {
    nextClaimedStepIds,
    rewardGold: targetStep.rewardGold,
    rewardDiamonds: targetStep.rewardDiamonds,
    claimed: true,
  };
}
