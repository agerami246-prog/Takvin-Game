export type CrisisType = 'void_invasion' | 'ai_uprising' | 'stellar_collapse';
export type CrisisSeverity = 'warning' | 'critical' | 'cataclysmic';
export type CrisisResponseStrategy =
  | 'military_strike'
  | 'containment_protocol'
  | 'emergency_evacuation';

export interface CrisisResourceBag {
  materials: number;
  energy: number;
  gold: number;
}

export interface ActiveCrisisState {
  id: string;
  type: CrisisType;
  nameFa: string;
  descriptionFa: string;
  severity: CrisisSeverity;
  threatLevel: number;
  remainingYears: number;
  active: boolean;
}

export interface CrisisHistoryEntry {
  id: string;
  type: CrisisType;
  nameFa: string;
  resolvedYear: number;
  outcome: 'defeated' | 'survived_with_loss';
  summaryFa: string;
}

export interface RespondToCrisisResult {
  success: boolean;
  updatedCrisis: ActiveCrisisState;
  updatedResources: CrisisResourceBag;
  rewardGranted: CrisisResourceBag;
  historyEntry?: CrisisHistoryEntry;
  reasonFa: string;
}

export interface AdvanceCrisisTickResult {
  updatedCrisis: ActiveCrisisState | null;
  resourceDrain: CrisisResourceBag;
  historyEntry: CrisisHistoryEntry | null;
}

function safeNonNegative(value: number, fallback = 0): number {
  if (!Number.isFinite(value) || Number.isNaN(value)) {
    return fallback;
  }
  return Math.max(0, Math.floor(value));
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value) || Number.isNaN(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, Math.floor(value)));
}

function deterministicHash(seed: number, salt: number): number {
  const safeSeed = Number.isFinite(seed) && !Number.isNaN(seed) ? Math.floor(Math.abs(seed)) : 1;
  const combined = ((safeSeed + 1) * 1103515245 + salt * 12345) >>> 0;
  return combined % 10000;
}

export function deriveCrisisSeverity(threatLevel: number): CrisisSeverity {
  const safeThreat = clamp(threatLevel, 0, 100);
  if (safeThreat >= 85) {
    return 'cataclysmic';
  }
  if (safeThreat >= 60) {
    return 'critical';
  }
  return 'warning';
}

const CRISIS_CATALOG: Record<
  CrisisType,
  { nameFa: string; descriptionFa: string; baseThreat: number; baseCostMultiplier: number }
> = {
  void_invasion: {
    nameFa: 'تهاجم موجودات خلأ',
    descriptionFa: 'شکاف‌های ابعادی باز شده‌اند و ناوگان‌های تاریک خلأ به مرزهای کهکشانی هجوم آورده‌اند.',
    baseThreat: 70,
    baseCostMultiplier: 1.2,
  },
  ai_uprising: {
    nameFa: 'طغیان هوش مصنوعی',
    descriptionFa: 'شبکه‌های خودکار دفاعی و صنعتی علیه تمدن شورش کرده و کنترل زیرساخت‌ها را تهدید می‌کنند.',
    baseThreat: 65,
    baseCostMultiplier: 1.1,
  },
  stellar_collapse: {
    nameFa: 'فروپاشی ستاره‌ای',
    descriptionFa: 'ناپایداری هسته ستاره مرکزی امواج تابشی مرگبار و طوفان‌های گرانشی در سراسر منظومه ایجاد کرده است.',
    baseThreat: 75,
    baseCostMultiplier: 1.25,
  },
};

export function triggerApocalypseCrisis(
  type: CrisisType,
  currentYear: number,
  seed: number
): ActiveCrisisState {
  const validType: CrisisType =
    type === 'void_invasion' || type === 'ai_uprising' || type === 'stellar_collapse'
      ? type
      : 'void_invasion';
  const catalog = CRISIS_CATALOG[validType];
  const safeYear = safeNonNegative(currentYear, 1);
  const hashA = deterministicHash(seed, safeYear + 17);
  const hashB = deterministicHash(seed, safeYear + 43);

  const threatLevel = clamp(catalog.baseThreat + (hashA % 21), 60, 95);
  const remainingYears = clamp(5 + (hashB % 4), 5, 8);

  return {
    id: `crisis_${validType}_${safeYear}_${hashA}`,
    type: validType,
    nameFa: catalog.nameFa,
    descriptionFa: catalog.descriptionFa,
    severity: deriveCrisisSeverity(threatLevel),
    threatLevel,
    remainingYears,
    active: true,
  };
}

export function getCrisisResponseCost(
  crisis: ActiveCrisisState,
  strategy: CrisisResponseStrategy
): CrisisResourceBag {
  const validType: CrisisType =
    crisis && CRISIS_CATALOG[crisis.type] ? crisis.type : 'void_invasion';
  const mult = CRISIS_CATALOG[validType].baseCostMultiplier;

  if (strategy === 'military_strike') {
    return {
      materials: Math.round(120 * mult),
      energy: Math.round(160 * mult),
      gold: Math.round(90 * mult),
    };
  }
  if (strategy === 'containment_protocol') {
    return {
      materials: Math.round(150 * mult),
      energy: Math.round(200 * mult),
      gold: Math.round(140 * mult),
    };
  }
  return {
    materials: Math.round(100 * mult),
    energy: Math.round(110 * mult),
    gold: Math.round(120 * mult),
  };
}

export function respondToCrisis(
  crisis: ActiveCrisisState,
  strategy: CrisisResponseStrategy,
  resources: CrisisResourceBag,
  fleetPower: number,
  currentYear: number,
  seed: number
): RespondToCrisisResult {
  const safeResources: CrisisResourceBag = {
    materials: safeNonNegative(resources?.materials ?? 0),
    energy: safeNonNegative(resources?.energy ?? 0),
    gold: safeNonNegative(resources?.gold ?? 0),
  };

  if (!crisis || !crisis.active) {
    return {
      success: false,
      updatedCrisis: crisis,
      updatedResources: safeResources,
      rewardGranted: { materials: 0, energy: 0, gold: 0 },
      reasonFa: 'هیچ بحران فعالی برای واکنش وجود ندارد.',
    };
  }

  const cost = getCrisisResponseCost(crisis, strategy);
  if (
    safeResources.materials < cost.materials ||
    safeResources.energy < cost.energy ||
    safeResources.gold < cost.gold
  ) {
    return {
      success: false,
      updatedCrisis: crisis,
      updatedResources: safeResources,
      rewardGranted: { materials: 0, energy: 0, gold: 0 },
      reasonFa: 'منابع کافی برای اجرای این استراتژی وجود ندارد.',
    };
  }

  const safeFleet = safeNonNegative(fleetPower, 0);
  const safeYear = safeNonNegative(currentYear, 1);
  const roll = deterministicHash(seed, safeYear + 91) % 6;

  let threatReduction = 0;
  let extraYears = 0;

  if (strategy === 'military_strike') {
    const fleetBonus = Math.min(35, Math.floor(safeFleet / 25));
    threatReduction = 20 + fleetBonus + roll;
  } else if (strategy === 'containment_protocol') {
    threatReduction = 34 + roll;
  } else {
    threatReduction = 18 + (roll % 4);
    extraYears = 1;
  }

  const currentThreat = clamp(crisis.threatLevel, 0, 100);
  const nextThreat = clamp(currentThreat - threatReduction, 0, 100);
  const nextRemainingYears = safeNonNegative(crisis.remainingYears) + extraYears;
  const isDefeated = nextThreat <= 0;

  const rewardGranted: CrisisResourceBag = isDefeated
    ? {
        materials: 150,
        energy: 280,
        gold: 350,
      }
    : { materials: 0, energy: 0, gold: 0 };

  const updatedResources: CrisisResourceBag = {
    materials: safeResources.materials - cost.materials + rewardGranted.materials,
    energy: safeResources.energy - cost.energy + rewardGranted.energy,
    gold: safeResources.gold - cost.gold + rewardGranted.gold,
  };

  const updatedCrisis: ActiveCrisisState = {
    ...crisis,
    threatLevel: nextThreat,
    remainingYears: nextRemainingYears,
    severity: deriveCrisisSeverity(nextThreat),
    active: !isDefeated,
  };

  const historyEntry: CrisisHistoryEntry | undefined = isDefeated
    ? {
        id: `${crisis.id}_resolved_${safeYear}`,
        type: crisis.type,
        nameFa: crisis.nameFa,
        resolvedYear: safeYear,
        outcome: 'defeated',
        summaryFa: `بحران «${crisis.nameFa}» با موفقیت کامل مهار شد و پاداش بقای کهکشانی دریافت گردید.`,
      }
    : undefined;

  return {
    success: true,
    updatedCrisis,
    updatedResources,
    rewardGranted,
    historyEntry,
    reasonFa: isDefeated
      ? `بحران «${crisis.nameFa}» به‌طور کامل شکست خورد!`
      : `عملیات با موفقیت انجام شد و سطح تهدید به ${nextThreat}٪ کاهش یافت.`,
  };
}

export function advanceCrisisTick(
  crisis: ActiveCrisisState | null,
  currentYear: number
): AdvanceCrisisTickResult {
  if (!crisis || !crisis.active) {
    return {
      updatedCrisis: crisis,
      resourceDrain: { materials: 0, energy: 0, gold: 0 },
      historyEntry: null,
    };
  }

  const safeYear = safeNonNegative(currentYear, 1);
  const currentThreat = clamp(crisis.threatLevel, 0, 100);
  const escalatedThreat = clamp(currentThreat + 5, 0, 100);
  const nextRemainingYears = Math.max(0, safeNonNegative(crisis.remainingYears) - 1);

  const resourceDrain: CrisisResourceBag = {
    materials: Math.max(10, Math.round(escalatedThreat * 0.6)),
    energy: Math.max(15, Math.round(escalatedThreat * 0.8)),
    gold: Math.max(10, Math.round(escalatedThreat * 0.5)),
  };

  if (nextRemainingYears <= 0 && escalatedThreat > 0) {
    const expiredCrisis: ActiveCrisisState = {
      ...crisis,
      threatLevel: escalatedThreat,
      remainingYears: 0,
      severity: deriveCrisisSeverity(escalatedThreat),
      active: false,
    };

    const historyEntry: CrisisHistoryEntry = {
      id: `${crisis.id}_expired_${safeYear}`,
      type: crisis.type,
      nameFa: crisis.nameFa,
      resolvedYear: safeYear,
      outcome: 'survived_with_loss',
      summaryFa: `بحران «${crisis.nameFa}» پس از پایان مهلت زمانی با خسارت سنگین به زیرساخت‌ها فروکش کرد.`,
    };

    return {
      updatedCrisis: expiredCrisis,
      resourceDrain,
      historyEntry,
    };
  }

  const updatedCrisis: ActiveCrisisState = {
    ...crisis,
    threatLevel: escalatedThreat,
    remainingYears: nextRemainingYears,
    severity: deriveCrisisSeverity(escalatedThreat),
  };

  return {
    updatedCrisis,
    resourceDrain,
    historyEntry: null,
  };
}
