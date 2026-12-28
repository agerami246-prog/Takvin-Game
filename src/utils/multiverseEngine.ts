export interface ParallelRealmState {
  id: string;
  nameFa: string;
  descriptionFa: string;
  opened: boolean;
  openCost: { energy: number; gold: number };
  essencePerTick: number;
  energyBonusPerTick: number;
}

export interface RivalArchitectState {
  id: string;
  nameFa: string;
  titleFa: string;
  powerRating: number;
  defeated: boolean;
  essenceReward: number;
  goldReward: number;
}

export interface CosmicLawState {
  id: string;
  nameFa: string;
  effectFa: string;
  enacted: boolean;
  essenceCost: number;
  economyBonusPercent: number;
  combatBonusPercent: number;
}

export interface MultiverseState {
  dimensionalEssence: number;
  realms: ParallelRealmState[];
  rivals: RivalArchitectState[];
  laws: CosmicLawState[];
}

export interface MultiverseBonuses {
  essencePerTick: number;
  energyBonusPerTick: number;
  economyBonusPercent: number;
  combatBonusPercent: number;
  openedRealmsCount: number;
  defeatedRivalsCount: number;
  enactedLawsCount: number;
}

function sanitizeNonNegative(value: number, fallback = 0): number {
  if (!Number.isFinite(value) || Number.isNaN(value) || value < 0) {
    return fallback;
  }
  return value;
}

function deterministicRoll(seed: number): number {
  const safeSeed = Number.isFinite(seed) ? Math.floor(Math.abs(seed)) : 1;
  const x = Math.sin(safeSeed + 1013) * 10000;
  return x - Math.floor(x);
}

export function createInitialMultiverseState(): MultiverseState {
  return {
    dimensionalEssence: 10,
    realms: [
      {
        id: 'realm-mirror-light',
        nameFa: 'جهان آینه‌ای نور',
        descriptionFa: 'بُعدی درخشان که فوتون‌های کیهانی را به جوهر بُعدی و انرژی پایدار تبدیل می‌کند.',
        opened: false,
        openCost: { energy: 120, gold: 80 },
        essencePerTick: 4,
        energyBonusPerTick: 15,
      },
      {
        id: 'realm-dark-chaos',
        nameFa: 'بُعد آشوب تاریک',
        descriptionFa: 'دروازه‌ای به گرداب‌های پرانرژی ماده تاریک با بازدهی بالا در استخراج جوهر.',
        opened: false,
        openCost: { energy: 220, gold: 150 },
        essencePerTick: 8,
        energyBonusPerTick: 25,
      },
      {
        id: 'realm-static-time',
        nameFa: 'قلمرو زمان ایستا',
        descriptionFa: 'جهانی منجمد در لحظه آفرینش که سرچشمه بی‌پایان انرژی و دانش ماورایی است.',
        opened: false,
        openCost: { energy: 350, gold: 260 },
        essencePerTick: 14,
        energyBonusPerTick: 45,
      },
    ],
    rivals: [
      {
        id: 'rival-shadow-architect',
        nameFa: 'معمار سایه',
        titleFa: 'فرمانروای کهکشان‌های خاموش',
        powerRating: 120,
        defeated: false,
        essenceReward: 20,
        goldReward: 150,
      },
      {
        id: 'rival-time-lord',
        nameFa: 'ارباب زمان',
        titleFa: 'نگهبان حلقه‌های ابدی',
        powerRating: 260,
        defeated: false,
        essenceReward: 40,
        goldReward: 320,
      },
      {
        id: 'rival-infinite-creator',
        nameFa: 'آفریننده بی‌نهایت',
        titleFa: 'طراح نخستین چندجهانی',
        powerRating: 480,
        defeated: false,
        essenceReward: 80,
        goldReward: 650,
      },
    ],
    laws: [
      {
        id: 'law-absolute-abundance',
        nameFa: 'قانون فراوانی مطلق',
        effectFa: 'افزایش ۱۵٪ بازدهی اقتصادی در سراسر امپراتوری کیهانی.',
        enacted: false,
        essenceCost: 15,
        economyBonusPercent: 15,
        combatBonusPercent: 0,
      },
      {
        id: 'law-light-speed',
        nameFa: 'قانون سرعت نور',
        effectFa: 'افزایش ۱۰٪ اقتصاد و ۱۰٪ توان رزمی ناوگان‌ها با فشرده‌سازی فضا-زمان.',
        enacted: false,
        essenceCost: 25,
        economyBonusPercent: 10,
        combatBonusPercent: 10,
      },
      {
        id: 'law-immortal-shield',
        nameFa: 'قانون جاودانگی سپر',
        effectFa: 'افزایش ۲۵٪ قدرت رزمی و دفاعی در برابر تهدیدات چندجهانی.',
        enacted: false,
        essenceCost: 35,
        economyBonusPercent: 0,
        combatBonusPercent: 25,
      },
      {
        id: 'law-dao-synergy',
        nameFa: 'قانون هم‌افزایی دائو',
        effectFa: 'همگام‌سازی قوانین هستی؛ +۲۰٪ اقتصاد و +۲۰٪ قدرت نبرد.',
        enacted: false,
        essenceCost: 55,
        economyBonusPercent: 20,
        combatBonusPercent: 20,
      },
    ],
  };
}

export function calculateMultiverseBonuses(state: MultiverseState): MultiverseBonuses {
  const realms = Array.isArray(state?.realms) ? state.realms : [];
  const rivals = Array.isArray(state?.rivals) ? state.rivals : [];
  const laws = Array.isArray(state?.laws) ? state.laws : [];

  let essencePerTick = 0;
  let energyBonusPerTick = 0;
  let openedRealmsCount = 0;

  for (const realm of realms) {
    if (realm.opened) {
      openedRealmsCount += 1;
      essencePerTick += sanitizeNonNegative(realm.essencePerTick);
      energyBonusPerTick += sanitizeNonNegative(realm.energyBonusPerTick);
    }
  }

  let defeatedRivalsCount = 0;
  for (const rival of rivals) {
    if (rival.defeated) {
      defeatedRivalsCount += 1;
    }
  }

  let economyBonusPercent = 0;
  let combatBonusPercent = 0;
  let enactedLawsCount = 0;

  for (const law of laws) {
    if (law.enacted) {
      enactedLawsCount += 1;
      economyBonusPercent += sanitizeNonNegative(law.economyBonusPercent);
      combatBonusPercent += sanitizeNonNegative(law.combatBonusPercent);
    }
  }

  return {
    essencePerTick,
    energyBonusPerTick,
    economyBonusPercent,
    combatBonusPercent,
    openedRealmsCount,
    defeatedRivalsCount,
    enactedLawsCount,
  };
}

export function openParallelRealm(
  state: MultiverseState,
  realmId: string,
  resources: { energy: number; gold: number }
): {
  success: boolean;
  updatedState: MultiverseState;
  updatedResources: { energy: number; gold: number };
  reasonFa: string;
} {
  const safeEnergy = sanitizeNonNegative(resources?.energy);
  const safeGold = sanitizeNonNegative(resources?.gold);
  const currentResources = { energy: safeEnergy, gold: safeGold };

  const targetRealm = state.realms.find((r) => r.id === realmId);
  if (!targetRealm) {
    return {
      success: false,
      updatedState: state,
      updatedResources: currentResources,
      reasonFa: 'جهان موازی مورد نظر یافت نشد.',
    };
  }

  if (targetRealm.opened) {
    return {
      success: false,
      updatedState: state,
      updatedResources: currentResources,
      reasonFa: `دروازه «${targetRealm.nameFa}» پیش‌تر گشوده شده است.`,
    };
  }

  const reqEnergy = sanitizeNonNegative(targetRealm.openCost.energy);
  const reqGold = sanitizeNonNegative(targetRealm.openCost.gold);

  if (safeEnergy < reqEnergy || safeGold < reqGold) {
    return {
      success: false,
      updatedState: state,
      updatedResources: currentResources,
      reasonFa: `منابع کافی برای گشودن «${targetRealm.nameFa}» وجود ندارد.`,
    };
  }

  const discoveryEssenceBonus = Math.max(2, Math.floor(sanitizeNonNegative(targetRealm.essencePerTick)));
  const updatedState: MultiverseState = {
    ...state,
    dimensionalEssence: sanitizeNonNegative(state.dimensionalEssence) + discoveryEssenceBonus,
    realms: state.realms.map((r) => (r.id === realmId ? { ...r, opened: true } : r)),
  };

  const updatedResources = {
    energy: safeEnergy - reqEnergy,
    gold: safeGold - reqGold,
  };

  return {
    success: true,
    updatedState,
    updatedResources,
    reasonFa: `دروازه «${targetRealm.nameFa}» با موفقیت گشوده شد و +${discoveryEssenceBonus} جوهر بُعدی دریافت گردید.`,
  };
}

export function challengeRivalArchitect(
  state: MultiverseState,
  rivalId: string,
  playerPower: number,
  seed: number
): {
  success: boolean;
  victory: boolean;
  updatedState: MultiverseState;
  goldEarned: number;
  summaryFa: string;
} {
  const rival = state.rivals.find((r) => r.id === rivalId);
  if (!rival) {
    return {
      success: false,
      victory: false,
      updatedState: state,
      goldEarned: 0,
      summaryFa: 'معمار رقیب مورد نظر در چندجهانی یافت نشد.',
    };
  }

  if (rival.defeated) {
    return {
      success: false,
      victory: false,
      updatedState: state,
      goldEarned: 0,
      summaryFa: `«${rival.nameFa}» پیش‌تر شکست خورده است.`,
    };
  }

  const safePlayerPower = sanitizeNonNegative(playerPower);
  const bonuses = calculateMultiverseBonuses(state);
  const combatMultiplier = 1 + bonuses.combatBonusPercent / 100;
  const roll = deterministicRoll(seed);
  // Deterministic tactical modifier between 0.95 and 1.08
  const tacticalFactor = 0.95 + roll * 0.13;
  const effectivePlayerPower = safePlayerPower * combatMultiplier * tacticalFactor;
  const requiredPower = sanitizeNonNegative(rival.powerRating);

  if (effectivePlayerPower >= requiredPower) {
    const essenceReward = sanitizeNonNegative(rival.essenceReward);
    const goldReward = sanitizeNonNegative(rival.goldReward);
    const updatedState: MultiverseState = {
      ...state,
      dimensionalEssence: sanitizeNonNegative(state.dimensionalEssence) + essenceReward,
      rivals: state.rivals.map((r) => (r.id === rivalId ? { ...r, defeated: true } : r)),
    };

    return {
      success: true,
      victory: true,
      updatedState,
      goldEarned: goldReward,
      summaryFa: `پیروزی کیهانی! «${rival.nameFa}» شکست خورد و +${essenceReward} جوهر بُعدی و +${goldReward} طلا به دست آمد.`,
    };
  }

  return {
    success: true,
    victory: false,
    updatedState: state,
    goldEarned: 0,
    summaryFa: `نبرد با «${rival.nameFa}» ناکام ماند. قدرت مؤثر شما (${Math.floor(effectivePlayerPower)}) کمتر از توان رقیب (${requiredPower}) بود.`,
  };
}

export function enactCosmicLaw(
  state: MultiverseState,
  lawId: string
): {
  success: boolean;
  updatedState: MultiverseState;
  reasonFa: string;
} {
  const law = state.laws.find((l) => l.id === lawId);
  if (!law) {
    return {
      success: false,
      updatedState: state,
      reasonFa: 'قانون کیهانی مورد نظر یافت نشد.',
    };
  }

  if (law.enacted) {
    return {
      success: false,
      updatedState: state,
      reasonFa: `«${law.nameFa}» پیش‌تر تصویب شده است.`,
    };
  }

  const currentEssence = sanitizeNonNegative(state.dimensionalEssence);
  const cost = sanitizeNonNegative(law.essenceCost);

  if (currentEssence < cost) {
    return {
      success: false,
      updatedState: state,
      reasonFa: `جوهر بُعدی کافی برای تصویب «${law.nameFa}» وجود ندارد.`,
    };
  }

  const updatedState: MultiverseState = {
    ...state,
    dimensionalEssence: currentEssence - cost,
    laws: state.laws.map((l) => (l.id === lawId ? { ...l, enacted: true } : l)),
  };

  return {
    success: true,
    updatedState,
    reasonFa: `«${law.nameFa}» در سراسر چندجهانی تصویب و اجرا شد.`,
  };
}

export function advanceMultiverseTick(state: MultiverseState): {
  updatedState: MultiverseState;
  bonuses: MultiverseBonuses;
} {
  const bonuses = calculateMultiverseBonuses(state);
  const currentEssence = sanitizeNonNegative(state?.dimensionalEssence);
  const updatedState: MultiverseState = {
    ...state,
    dimensionalEssence: currentEssence + bonuses.essencePerTick,
  };

  return {
    updatedState,
    bonuses,
  };
}
