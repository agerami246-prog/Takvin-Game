export type AscensionPathId =
  | 'cosmic_architect'
  | 'tech_singularity'
  | 'galactic_hegemony'
  | 'galactic_federation';

export interface EmpireMetricsSnapshot {
  colonyCount: number;
  shipCount: number;
  totalFleetPower: number;
  battleVictories: number;
  completedMegastructures: number;
  totalMegastructureStages: number;
  researchedTechLevels: number;
  rareTechCount: number;
  alliedFactionsCount: number;
  activeTradeRoutesCount: number;
}

export interface AscensionPathProgress {
  id: AscensionPathId;
  nameFa: string;
  descriptionFa: string;
  progressPercent: number;
  ready: boolean;
  requirementSummaryFa: string;
}

export interface AscensionState {
  ascended: boolean;
  chosenPathId: AscensionPathId | null;
  ascendedYear: number | null;
  ascensionCount: number;
}

function safeNonNegative(val: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) {
    return 0;
  }
  return val;
}

function clampPercent(val: number): number {
  if (!Number.isFinite(val) || val <= 0) return 0;
  if (val >= 100) return 100;
  return Math.round(val);
}

export function sanitizeEmpireMetrics(metrics: EmpireMetricsSnapshot): EmpireMetricsSnapshot {
  return {
    colonyCount: Math.floor(safeNonNegative(metrics?.colonyCount)),
    shipCount: Math.floor(safeNonNegative(metrics?.shipCount)),
    totalFleetPower: safeNonNegative(metrics?.totalFleetPower),
    battleVictories: Math.floor(safeNonNegative(metrics?.battleVictories)),
    completedMegastructures: Math.floor(safeNonNegative(metrics?.completedMegastructures)),
    totalMegastructureStages: Math.floor(safeNonNegative(metrics?.totalMegastructureStages)),
    researchedTechLevels: Math.floor(safeNonNegative(metrics?.researchedTechLevels)),
    rareTechCount: Math.floor(safeNonNegative(metrics?.rareTechCount)),
    alliedFactionsCount: Math.floor(safeNonNegative(metrics?.alliedFactionsCount)),
    activeTradeRoutesCount: Math.floor(safeNonNegative(metrics?.activeTradeRoutesCount)),
  };
}

export function createInitialAscensionState(): AscensionState {
  return {
    ascended: false,
    chosenPathId: null,
    ascendedYear: null,
    ascensionCount: 0,
  };
}

export function evaluateAscensionPaths(metrics: EmpireMetricsSnapshot): AscensionPathProgress[] {
  const m = sanitizeEmpireMetrics(metrics);

  // 1. Cosmic Architect: completedMegastructures (target 2, weight 50%) + totalMegastructureStages (target 10, weight 50%)
  const archCompletedRatio = Math.min(1, m.completedMegastructures / 2);
  const archStagesRatio = Math.min(1, m.totalMegastructureStages / 10);
  const archProgress = clampPercent((archCompletedRatio * 0.5 + archStagesRatio * 0.5) * 100);

  // 2. Tech Singularity: rareTechCount (target 2, weight 50%) + researchedTechLevels (target 12, weight 50%)
  const techRareRatio = Math.min(1, m.rareTechCount / 2);
  const techLevelsRatio = Math.min(1, m.researchedTechLevels / 12);
  const techProgress = clampPercent((techRareRatio * 0.5 + techLevelsRatio * 0.5) * 100);

  // 3. Galactic Hegemony: colonyCount (target 4, 1/3) + battleVictories (target 3, 1/3) + totalFleetPower (target 500, 1/3)
  const hegColonyRatio = Math.min(1, m.colonyCount / 4);
  const hegVictoryRatio = Math.min(1, m.battleVictories / 3);
  const hegPowerRatio = Math.min(1, m.totalFleetPower / 500);
  const hegProgress = clampPercent(((hegColonyRatio + hegVictoryRatio + hegPowerRatio) / 3) * 100);

  // 4. Galactic Federation: alliedFactionsCount (target 2, weight 50%) + activeTradeRoutesCount (target 3, weight 50%)
  const fedAlliesRatio = Math.min(1, m.alliedFactionsCount / 2);
  const fedTradeRatio = Math.min(1, m.activeTradeRoutesCount / 3);
  const fedProgress = clampPercent((fedAlliesRatio * 0.5 + fedTradeRatio * 0.5) * 100);

  return [
    {
      id: 'cosmic_architect',
      nameFa: 'معمار کیهانی',
      descriptionFa: 'مهار انرژی ستارگان و ساخت ابرسازه‌های جاودانه در سراسر منظومه.',
      progressPercent: archProgress,
      ready: archProgress >= 100,
      requirementSummaryFa: `ابرسازه کامل: ${m.completedMegastructures}/2 | مجموع مراحل ابرسازه: ${m.totalMegastructureStages}/10`,
    },
    {
      id: 'tech_singularity',
      nameFa: 'تکینگی فناوری',
      descriptionFa: 'عبور از مرزهای فیزیک کلاسیک و ادغام آگاهی تمدن با شبکه کوانتومی کیهان.',
      progressPercent: techProgress,
      ready: techProgress >= 100,
      requirementSummaryFa: `فناوری کمیاب: ${m.rareTechCount}/2 | سطوح پژوهش: ${m.researchedTechLevels}/12`,
    },
    {
      id: 'galactic_hegemony',
      nameFa: 'هژمونی کهکشانی',
      descriptionFa: 'گسترش قلمرو استعماری و تثبیت برتری مطلق ناوگان فضایی در نبردهای میان‌ستاره‌ای.',
      progressPercent: hegProgress,
      ready: hegProgress >= 100,
      requirementSummaryFa: `مستعمرات: ${m.colonyCount}/4 | پیروزی فضایی: ${m.battleVictories}/3 | قدرت ناوگان: ${Math.floor(m.totalFleetPower)}/500`,
    },
    {
      id: 'galactic_federation',
      nameFa: 'فدراسیون کهکشانی',
      descriptionFa: 'اتحاد دیپلماتیک تمدن‌های بیگانه و ایجاد شبکه بازرگانی صلح‌آمیز میان‌ستاره‌ای.',
      progressPercent: fedProgress,
      ready: fedProgress >= 100,
      requirementSummaryFa: `متحدان کهکشانی: ${m.alliedFactionsCount}/2 | خطوط تجاری فعال: ${m.activeTradeRoutesCount}/3`,
    },
  ];
}

export function calculateEmpireGloryScore(metrics: EmpireMetricsSnapshot): {
  score: number;
  rankTitleFa: string;
} {
  const m = sanitizeEmpireMetrics(metrics);

  const score = Math.round(
    m.colonyCount * 120 +
      m.shipCount * 25 +
      m.totalFleetPower * 0.8 +
      m.battleVictories * 150 +
      m.completedMegastructures * 500 +
      m.totalMegastructureStages * 90 +
      m.researchedTechLevels * 60 +
      m.rareTechCount * 250 +
      m.alliedFactionsCount * 300 +
      m.activeTradeRoutesCount * 180
  );

  let rankTitleFa = 'تمدن نوپا';
  if (score >= 4500) {
    rankTitleFa = 'معمار کیهان';
  } else if (score >= 2800) {
    rankTitleFa = 'سلطان کهکشان';
  } else if (score >= 1400) {
    rankTitleFa = 'امپراتوری ستاره‌ای';
  } else if (score >= 500) {
    rankTitleFa = 'قدرت منطقه‌ای';
  }

  return { score, rankTitleFa };
}

export function triggerCosmicAscension(
  state: AscensionState,
  pathId: AscensionPathId,
  metrics: EmpireMetricsSnapshot,
  currentYear: number
): {
  success: boolean;
  updatedState: AscensionState;
  reasonFa: string;
} {
  const safeState: AscensionState = {
    ascended: Boolean(state?.ascended),
    chosenPathId: state?.chosenPathId ?? null,
    ascendedYear:
      typeof state?.ascendedYear === 'number' && Number.isFinite(state.ascendedYear)
        ? Math.floor(state.ascendedYear)
        : null,
    ascensionCount: Math.floor(safeNonNegative(state?.ascensionCount ?? 0)),
  };

  const paths = evaluateAscensionPaths(metrics);
  const targetPath = paths.find((p) => p.id === pathId);

  if (!targetPath) {
    return {
      success: false,
      updatedState: safeState,
      reasonFa: 'مسیر صعود انتخاب‌شده معتبر نیست.',
    };
  }

  if (!targetPath.ready || targetPath.progressPercent < 100) {
    return {
      success: false,
      updatedState: safeState,
      reasonFa: `پیش‌نیازهای مسیر «${targetPath.nameFa}» هنوز کامل نشده است (${targetPath.progressPercent}٪).`,
    };
  }

  const safeYear = Math.max(1, Math.floor(safeNonNegative(currentYear) || 1));

  const updatedState: AscensionState = {
    ascended: true,
    chosenPathId: pathId,
    ascendedYear: safeYear,
    ascensionCount: safeState.ascensionCount + 1,
  };

  return {
    success: true,
    updatedState,
    reasonFa: `صعود کیهانی از مسیر «${targetPath.nameFa}» در سال ${safeYear} با موفقیت رقم خورد!`,
  };
}
