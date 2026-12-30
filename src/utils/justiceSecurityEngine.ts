export type SecurityFacilityType = 'guards' | 'court' | 'prison';

export type CourtVerdictType = 'fine' | 'imprison' | 'rehabilitate';

export interface SmugglingSyndicateState {
  id: string;
  nameFa: string;
  threatLevel: number;
  yearlySmugglingLossGold: number;
  bountyGold: number;
  active: boolean;
}

export interface JusticeSecurityState {
  crimeRatePercent: number;
  justiceScore: number;
  guardLevel: number;
  courtLevel: number;
  prisonLevel: number;
  inmatesCount: number;
  prisonCapacity: number;
  pendingCasesCount: number;
  syndicates: SmugglingSyndicateState[];
}

export interface SecuritySummaryReport {
  statusFa: string;
  activeSyndicatesCount: number;
  totalYearlySmugglingLossGold: number;
  prisonOccupancyPercent: number;
}

const clampNumber = (value: number, min: number, max: number, fallback: number): number => {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
};

const safeNonNegative = (value: number, fallback = 0): number => {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(0, Math.round(value));
};

const sanitizeSyndicate = (syndicate: SmugglingSyndicateState): SmugglingSyndicateState => ({
  id: String(syndicate.id || 'syndicate-unknown'),
  nameFa: String(syndicate.nameFa || 'باند ناشناس'),
  threatLevel: clampNumber(syndicate.threatLevel, 10, 100, 30),
  yearlySmugglingLossGold: safeNonNegative(syndicate.yearlySmugglingLossGold, 20),
  bountyGold: safeNonNegative(syndicate.bountyGold, 50),
  active: Boolean(syndicate.active),
});

export const sanitizeJusticeSecurityState = (state: JusticeSecurityState): JusticeSecurityState => {
  const prisonLevel = clampNumber(state?.prisonLevel, 1, 10, 1);
  const prisonCapacity = Math.max(10, safeNonNegative(state?.prisonCapacity, 20));
  const inmatesCount = clampNumber(state?.inmatesCount, 0, prisonCapacity, 0);

  return {
    crimeRatePercent: clampNumber(state?.crimeRatePercent, 0, 100, 18),
    justiceScore: clampNumber(state?.justiceScore, 0, 100, 74),
    guardLevel: clampNumber(state?.guardLevel, 1, 10, 1),
    courtLevel: clampNumber(state?.courtLevel, 1, 10, 1),
    prisonLevel,
    inmatesCount,
    prisonCapacity,
    pendingCasesCount: safeNonNegative(state?.pendingCasesCount, 0),
    syndicates: Array.isArray(state?.syndicates)
      ? state.syndicates.map(sanitizeSyndicate)
      : createInitialJusticeSecurityState().syndicates,
  };
};

export const createInitialJusticeSecurityState = (): JusticeSecurityState => ({
  crimeRatePercent: 18,
  justiceScore: 74,
  guardLevel: 1,
  courtLevel: 1,
  prisonLevel: 1,
  inmatesCount: 2,
  prisonCapacity: 20,
  pendingCasesCount: 2,
  syndicates: [
    {
      id: 'harbor-shadows',
      nameFa: 'باند سایه‌های بندر',
      threatLevel: 35,
      yearlySmugglingLossGold: 28,
      bountyGold: 95,
      active: true,
    },
    {
      id: 'energy-smugglers',
      nameFa: 'شبکه قاچاق انرژی',
      threatLevel: 50,
      yearlySmugglingLossGold: 42,
      bountyGold: 140,
      active: true,
    },
    {
      id: 'black-market-syndicate',
      nameFa: 'سندیکای بازار سیاه',
      threatLevel: 70,
      yearlySmugglingLossGold: 65,
      bountyGold: 210,
      active: false,
    },
  ],
});

export const getFacilityUpgradeCost = (
  state: JusticeSecurityState,
  facility: SecurityFacilityType
): { materials: number; gold: number } => {
  const clean = sanitizeJusticeSecurityState(state);
  const levelMap: Record<SecurityFacilityType, number> = {
    guards: clean.guardLevel,
    court: clean.courtLevel,
    prison: clean.prisonLevel,
  };
  const baseMap: Record<SecurityFacilityType, { materials: number; gold: number }> = {
    guards: { materials: 35, gold: 50 },
    court: { materials: 40, gold: 65 },
    prison: { materials: 55, gold: 55 },
  };

  const level = levelMap[facility] ?? 1;
  const base = baseMap[facility] ?? { materials: 40, gold: 50 };

  return {
    materials: base.materials + (level - 1) * 25,
    gold: base.gold + (level - 1) * 35,
  };
};

export const upgradeSecurityFacility = (
  state: JusticeSecurityState,
  facility: SecurityFacilityType,
  resources: { materials: number; gold: number }
): {
  success: boolean;
  updatedState: JusticeSecurityState;
  updatedResources: { materials: number; gold: number };
  reasonFa: string;
} => {
  const clean = sanitizeJusticeSecurityState(state);
  const safeResources = {
    materials: safeNonNegative(resources?.materials, 0),
    gold: safeNonNegative(resources?.gold, 0),
  };

  const currentLevel =
    facility === 'guards'
      ? clean.guardLevel
      : facility === 'court'
      ? clean.courtLevel
      : clean.prisonLevel;

  if (currentLevel >= 10) {
    return {
      success: false,
      updatedState: clean,
      updatedResources: safeResources,
      reasonFa: 'این بخش به حداکثر سطح ارتقا (سطح ۱۰) رسیده است.',
    };
  }

  const cost = getFacilityUpgradeCost(clean, facility);
  if (safeResources.materials < cost.materials || safeResources.gold < cost.gold) {
    return {
      success: false,
      updatedState: clean,
      updatedResources: safeResources,
      reasonFa: 'منابع یا طلای کافی برای ارتقای زیرساخت قضایی و امنیتی وجود ندارد.',
    };
  }

  const updatedResources = {
    materials: safeResources.materials - cost.materials,
    gold: safeResources.gold - cost.gold,
  };

  if (facility === 'guards') {
    const updatedState: JusticeSecurityState = {
      ...clean,
      guardLevel: clampNumber(clean.guardLevel + 1, 1, 10, clean.guardLevel),
      crimeRatePercent: clampNumber(clean.crimeRatePercent - 5, 0, 100, clean.crimeRatePercent),
      justiceScore: clampNumber(clean.justiceScore + 2, 0, 100, clean.justiceScore),
    };
    return {
      success: true,
      updatedState,
      updatedResources,
      reasonFa: 'پادگان نگهبانان شهر ارتقا یافت و نرخ جرم کاهش پیدا کرد.',
    };
  }

  if (facility === 'court') {
    const updatedState: JusticeSecurityState = {
      ...clean,
      courtLevel: clampNumber(clean.courtLevel + 1, 1, 10, clean.courtLevel),
      justiceScore: clampNumber(clean.justiceScore + 7, 0, 100, clean.justiceScore),
    };
    return {
      success: true,
      updatedState,
      updatedResources,
      reasonFa: 'دادگاه عالی ارتقا یافت و شاخص عدالت شهری افزایش پیدا کرد.',
    };
  }

  const updatedState: JusticeSecurityState = {
    ...clean,
    prisonLevel: clampNumber(clean.prisonLevel + 1, 1, 10, clean.prisonLevel),
    prisonCapacity: clean.prisonCapacity + 15,
  };
  return {
    success: true,
    updatedState,
    updatedResources,
    reasonFa: 'زندان مرکزی توسعه یافت و ظرفیت نگهداری زندانیان ۱۵ واحد افزایش یافت.',
  };
};

export const launchPursuitMission = (
  state: JusticeSecurityState,
  syndicateId: string,
  seed: number
): {
  success: boolean;
  captured: boolean;
  updatedState: JusticeSecurityState;
  goldRecovered: number;
  summaryFa: string;
} => {
  const clean = sanitizeJusticeSecurityState(state);
  const target = clean.syndicates.find((s) => s.id === syndicateId);

  if (!target) {
    return {
      success: false,
      captured: false,
      updatedState: clean,
      goldRecovered: 0,
      summaryFa: 'باند قاچاق موردنظر در گزارش‌های اطلاعاتی یافت نشد.',
    };
  }

  if (!target.active) {
    return {
      success: false,
      captured: false,
      updatedState: clean,
      goldRecovered: 0,
      summaryFa: `باند «${target.nameFa}» قبلاً متلاشی شده است.`,
    };
  }

  const normalizedSeed = Math.abs(Math.round(Number.isFinite(seed) ? seed : 1));
  const roll = (normalizedSeed * 37 + clean.guardLevel * 13) % 100;
  const successThreshold = clampNumber(
    50 + clean.guardLevel * 8 - Math.round(target.threatLevel * 0.45),
    20,
    95,
    55
  );
  const captured = roll < successThreshold;

  if (captured) {
    const updatedSyndicates = clean.syndicates.map((s) =>
      s.id === syndicateId ? { ...s, active: false } : s
    );
    const updatedState: JusticeSecurityState = {
      ...clean,
      syndicates: updatedSyndicates,
      crimeRatePercent: clampNumber(clean.crimeRatePercent - 7, 0, 100, clean.crimeRatePercent),
      justiceScore: clampNumber(clean.justiceScore + 4, 0, 100, clean.justiceScore),
      pendingCasesCount: clean.pendingCasesCount + 1,
    };

    return {
      success: true,
      captured: true,
      updatedState,
      goldRecovered: target.bountyGold,
      summaryFa: `مأموریت تعقیب پیروز شد! سرکردگان «${target.nameFa}» دستگیر شدند و ${target.bountyGold} طلا مصادره گردید.`,
    };
  }

  const updatedState: JusticeSecurityState = {
    ...clean,
    crimeRatePercent: clampNumber(clean.crimeRatePercent + 3, 0, 100, clean.crimeRatePercent),
  };

  return {
    success: true,
    captured: false,
    updatedState,
    goldRecovered: 0,
    summaryFa: `عملیات تعقیب «${target.nameFa}» ناکام ماند و عوامل قاچاق از محاصره گریختند.`,
  };
};

export const holdCourtTrial = (
  state: JusticeSecurityState,
  verdict: CourtVerdictType
): {
  success: boolean;
  updatedState: JusticeSecurityState;
  fineGoldEarned: number;
  reasonFa: string;
} => {
  const clean = sanitizeJusticeSecurityState(state);

  if (clean.pendingCasesCount <= 0) {
    return {
      success: false,
      updatedState: clean,
      fineGoldEarned: 0,
      reasonFa: 'هیچ پرونده بازی در نوبت رسیدگی دادگاه وجود ندارد.',
    };
  }

  if (verdict === 'imprison' && clean.inmatesCount >= clean.prisonCapacity) {
    return {
      success: false,
      updatedState: clean,
      fineGoldEarned: 0,
      reasonFa: 'ظرفیت زندان مرکزی تکمیل است؛ ابتدا زندان را ارتقا دهید یا حکم دیگری صادر کنید.',
    };
  }

  if (verdict === 'fine') {
    const fineGoldEarned = 40 + clean.courtLevel * 15;
    const updatedState: JusticeSecurityState = {
      ...clean,
      pendingCasesCount: clean.pendingCasesCount - 1,
      crimeRatePercent: clampNumber(clean.crimeRatePercent - 2, 0, 100, clean.crimeRatePercent),
      justiceScore: clampNumber(clean.justiceScore + 2, 0, 100, clean.justiceScore),
    };
    return {
      success: true,
      updatedState,
      fineGoldEarned,
      reasonFa: `حکم جریمه نقدی صادر شد و ${fineGoldEarned} طلا به خزانه شهر واریز گردید.`,
    };
  }

  if (verdict === 'imprison') {
    const updatedState: JusticeSecurityState = {
      ...clean,
      pendingCasesCount: clean.pendingCasesCount - 1,
      inmatesCount: clampNumber(
        clean.inmatesCount + 1,
        0,
        clean.prisonCapacity,
        clean.inmatesCount
      ),
      crimeRatePercent: clampNumber(clean.crimeRatePercent - 4, 0, 100, clean.crimeRatePercent),
      justiceScore: clampNumber(clean.justiceScore + 4, 0, 100, clean.justiceScore),
    };
    return {
      success: true,
      updatedState,
      fineGoldEarned: 0,
      reasonFa: 'حکم حبس صادر شد؛ مجرم به زندان مرکزی منتقل گردید و امنیت شهر بهبود یافت.',
    };
  }

  const updatedState: JusticeSecurityState = {
    ...clean,
    pendingCasesCount: clean.pendingCasesCount - 1,
    crimeRatePercent: clampNumber(clean.crimeRatePercent - 3, 0, 100, clean.crimeRatePercent),
    justiceScore: clampNumber(clean.justiceScore + 6, 0, 100, clean.justiceScore),
  };

  return {
    success: true,
    updatedState,
    fineGoldEarned: 0,
    reasonFa: 'حکم بازپروری و اصلاح اجتماعی صادر شد و شاخص عدالت ۶ واحد افزایش یافت.',
  };
};

export const evaluateSecuritySummary = (state: JusticeSecurityState): SecuritySummaryReport => {
  const clean = sanitizeJusticeSecurityState(state);
  const activeSyndicates = clean.syndicates.filter((s) => s.active);
  const activeSyndicatesCount = activeSyndicates.length;
  const totalYearlySmugglingLossGold = activeSyndicates.reduce(
    (sum, s) => sum + s.yearlySmugglingLossGold,
    0
  );
  const prisonOccupancyPercent = clampNumber(
    (clean.inmatesCount / Math.max(1, clean.prisonCapacity)) * 100,
    0,
    100,
    0
  );

  let statusFa = 'امن و باثبات';
  if (clean.crimeRatePercent >= 45 || clean.justiceScore < 40) {
    statusFa = 'بحران جرم و قاچاق';
  } else if (clean.crimeRatePercent >= 25 || activeSyndicatesCount >= 2) {
    statusFa = 'نیازمند گشت بیشتر';
  }

  return {
    statusFa,
    activeSyndicatesCount,
    totalYearlySmugglingLossGold,
    prisonOccupancyPercent,
  };
};

export const advanceSecurityTick = (
  state: JusticeSecurityState,
  seed: number
): {
  updatedState: JusticeSecurityState;
  smugglingLossGold: number;
  summary: SecuritySummaryReport;
} => {
  const clean = sanitizeJusticeSecurityState(state);
  const normalizedSeed = Math.abs(Math.round(Number.isFinite(seed) ? seed : 1));

  const activeSyndicates = clean.syndicates.filter((s) => s.active);
  const smugglingLossGold = activeSyndicates.reduce(
    (sum, s) => sum + s.yearlySmugglingLossGold,
    0
  );

  const nextInmatesCount = Math.max(0, clean.inmatesCount - 1);
  const crimeDelta = activeSyndicates.length * 3 - clean.guardLevel * 2;
  const nextCrimeRate = clampNumber(
    clean.crimeRatePercent + crimeDelta,
    0,
    100,
    clean.crimeRatePercent
  );

  let nextPendingCases = clean.pendingCasesCount;
  let nextSyndicates = clean.syndicates.map((s) => ({ ...s }));

  if (nextCrimeRate >= 35) {
    if (normalizedSeed % 2 === 0) {
      nextPendingCases += 1;
    } else {
      const dormantIndex = nextSyndicates.findIndex((s) => !s.active);
      if (dormantIndex >= 0) {
        nextSyndicates[dormantIndex] = {
          ...nextSyndicates[dormantIndex],
          active: true,
        };
      } else {
        nextPendingCases += 1;
      }
    }
  }

  const updatedState: JusticeSecurityState = {
    ...clean,
    inmatesCount: nextInmatesCount,
    crimeRatePercent: nextCrimeRate,
    pendingCasesCount: nextPendingCases,
    syndicates: nextSyndicates,
  };

  return {
    updatedState,
    smugglingLossGold,
    summary: evaluateSecuritySummary(updatedState),
  };
};
