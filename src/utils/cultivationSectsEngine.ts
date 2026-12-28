export type SectFocusType = 'martial' | 'harmony' | 'scholarly' | 'mercantile';

export interface CultivationSectState {
  id: string;
  nameFa: string;
  doctrineFa: string;
  focus: SectFocusType;
  templeLevel: number;
  followers: number;
  influencePercent: number;
  isStateDoctrine: boolean;
}

export interface SectResourceBag {
  materials: number;
  energy: number;
  gold: number;
}

export interface SectEmpireBonuses {
  goldPerTick: number;
  foodPerTick: number;
  combatPowerBonusPercent: number;
  researchBonusPercent: number;
  ideologicalTension: number;
}

export interface UpgradeSectTempleResult {
  success: boolean;
  updatedSects: CultivationSectState[];
  updatedResources: SectResourceBag;
  costPaid: SectResourceBag;
  reasonFa: string;
}

export interface SetStateDoctrineResult {
  success: boolean;
  updatedSects: CultivationSectState[];
  reasonFa: string;
}

export interface AdvanceSectsTickResult {
  updatedSects: CultivationSectState[];
  bonuses: SectEmpireBonuses;
}

export const MAX_TEMPLE_LEVEL = 5;

function safeInt(value: unknown, fallback = 0): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.floor(num));
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function normalizeSectInfluences(sects: CultivationSectState[]): CultivationSectState[] {
  if (!Array.isArray(sects) || sects.length === 0) return [];

  const sanitized = sects.map((s) => ({
    ...s,
    templeLevel: clamp(safeInt(s.templeLevel, 0), 0, MAX_TEMPLE_LEVEL),
    followers: safeInt(s.followers, 0),
    isStateDoctrine: Boolean(s.isStateDoctrine),
  }));

  const totalFollowers = sanitized.reduce((sum, s) => sum + s.followers, 0);

  if (totalFollowers <= 0) {
    const base = Math.floor(100 / sanitized.length);
    let remainder = 100 - base * sanitized.length;
    return sanitized.map((s) => {
      const extra = remainder > 0 ? 1 : 0;
      remainder -= extra;
      return {
        ...s,
        influencePercent: base + extra,
      };
    });
  }

  const rawPercentages = sanitized.map((s) => (s.followers * 100) / totalFollowers);
  const floored = rawPercentages.map((p) => Math.floor(p));
  let remainder = 100 - floored.reduce((a, b) => a + b, 0);

  const fractionalIndices = rawPercentages
    .map((p, idx) => ({ idx, frac: p - floored[idx] }))
    .sort((a, b) => b.frac - a.frac || a.idx - b.idx);

  for (let i = 0; i < remainder; i++) {
    const target = fractionalIndices[i % fractionalIndices.length];
    if (target) {
      floored[target.idx] += 1;
    }
  }

  return sanitized.map((s, idx) => ({
    ...s,
    influencePercent: clamp(floored[idx], 0, 100),
  }));
}

export function createInitialSects(): CultivationSectState[] {
  return [
    {
      id: 'sect_martial_dao',
      nameFa: 'مکتب شمشیر دائو',
      doctrineFa: 'تزکیه روح از طریق هنرهای رزمی و تسلط بر تیغ کیهانی',
      focus: 'martial',
      templeLevel: 0,
      followers: 25,
      influencePercent: 25,
      isStateDoctrine: false,
    },
    {
      id: 'sect_vital_harmony',
      nameFa: 'محفل کیمیای حیات',
      doctrineFa: 'هم‌آوایی با طبیعت، اکسیرهای جاودانگی و برکت زمین',
      focus: 'harmony',
      templeLevel: 0,
      followers: 25,
      influencePercent: 25,
      isStateDoctrine: false,
    },
    {
      id: 'sect_cosmic_wisdom',
      nameFa: 'آکادمی خرد کیهانی',
      doctrineFa: 'رمزگشایی قوانین ستارگان و دانش باستانی کهکشان',
      focus: 'scholarly',
      templeLevel: 0,
      followers: 25,
      influencePercent: 25,
      isStateDoctrine: false,
    },
    {
      id: 'sect_golden_commerce',
      nameFa: 'طریقت زرین تجارت',
      doctrineFa: 'گردش ثروت، پیوند کاروان‌های ستاره‌ای و شکوفایی اقتصادی',
      focus: 'mercantile',
      templeLevel: 0,
      followers: 25,
      influencePercent: 25,
      isStateDoctrine: false,
    },
  ];
}

export function getTempleUpgradeCost(sect: CultivationSectState): SectResourceBag {
  const level = clamp(safeInt(sect?.templeLevel, 0), 0, MAX_TEMPLE_LEVEL);
  if (level >= MAX_TEMPLE_LEVEL) {
    return { materials: 0, energy: 0, gold: 0 };
  }
  const tier = level + 1;
  return {
    materials: 40 * tier,
    energy: 25 * tier,
    gold: 35 * tier,
  };
}

export function upgradeSectTemple(
  sects: CultivationSectState[],
  sectId: string,
  resources: SectResourceBag
): UpgradeSectTempleResult {
  const safeResources: SectResourceBag = {
    materials: safeInt(resources?.materials, 0),
    energy: safeInt(resources?.energy, 0),
    gold: safeInt(resources?.gold, 0),
  };
  const zeroCost: SectResourceBag = { materials: 0, energy: 0, gold: 0 };
  const normalizedCurrent = normalizeSectInfluences(sects);

  const targetIndex = normalizedCurrent.findIndex((s) => s.id === sectId);
  if (targetIndex === -1) {
    return {
      success: false,
      updatedSects: normalizedCurrent,
      updatedResources: safeResources,
      costPaid: zeroCost,
      reasonFa: 'مکتب مورد نظر یافت نشد.',
    };
  }

  const targetSect = normalizedCurrent[targetIndex];
  if (targetSect.templeLevel >= MAX_TEMPLE_LEVEL) {
    return {
      success: false,
      updatedSects: normalizedCurrent,
      updatedResources: safeResources,
      costPaid: zeroCost,
      reasonFa: 'معبد این مکتب به حداکثر سطح (۵) رسیده است.',
    };
  }

  const cost = getTempleUpgradeCost(targetSect);
  if (
    safeResources.materials < cost.materials ||
    safeResources.energy < cost.energy ||
    safeResources.gold < cost.gold
  ) {
    return {
      success: false,
      updatedSects: normalizedCurrent,
      updatedResources: safeResources,
      costPaid: zeroCost,
      reasonFa: 'منابع کافی برای ساخت یا ارتقای معبد وجود ندارد.',
    };
  }

  const newLevel = targetSect.templeLevel + 1;
  const followerBoost = 20 + newLevel * 15;

  const updatedRaw = normalizedCurrent.map((sect, idx) =>
    idx === targetIndex
      ? {
          ...sect,
          templeLevel: newLevel,
          followers: sect.followers + followerBoost,
        }
      : sect
  );

  const updatedSects = normalizeSectInfluences(updatedRaw);
  const updatedResources: SectResourceBag = {
    materials: safeResources.materials - cost.materials,
    energy: safeResources.energy - cost.energy,
    gold: safeResources.gold - cost.gold,
  };

  return {
    success: true,
    updatedSects,
    updatedResources,
    costPaid: cost,
    reasonFa: `${targetSect.nameFa} به سطح معبد ${newLevel} ارتقا یافت.`,
  };
}

export function setStateDoctrine(
  sects: CultivationSectState[],
  sectId: string
): SetStateDoctrineResult {
  const normalizedCurrent = normalizeSectInfluences(sects);
  const target = normalizedCurrent.find((s) => s.id === sectId);

  if (!target) {
    return {
      success: false,
      updatedSects: normalizedCurrent,
      reasonFa: 'مکتب مورد نظر یافت نشد.',
    };
  }

  if (target.templeLevel < 1) {
    return {
      success: false,
      updatedSects: normalizedCurrent,
      reasonFa: 'برای انتخاب مکتب رسمی، معبد آن باید حداقل در سطح ۱ باشد.',
    };
  }

  const updatedRaw = normalizedCurrent.map((s) => ({
    ...s,
    isStateDoctrine: s.id === sectId,
    followers: s.id === sectId ? s.followers + 15 : s.followers,
  }));

  return {
    success: true,
    updatedSects: normalizeSectInfluences(updatedRaw),
    reasonFa: `${target.nameFa} به عنوان مکتب رسمی تمدن برگزیده شد.`,
  };
}

export function calculateSectBonuses(sects: CultivationSectState[]): SectEmpireBonuses {
  const normalized = normalizeSectInfluences(sects);
  if (normalized.length === 0) {
    return {
      goldPerTick: 0,
      foodPerTick: 0,
      combatPowerBonusPercent: 0,
      researchBonusPercent: 0,
      ideologicalTension: 0,
    };
  }

  let goldPerTick = 0;
  let foodPerTick = 0;
  let combatPowerBonusPercent = 0;
  let researchBonusPercent = 0;
  let totalTempleLevels = 0;
  let rivalTempleLevels = 0;
  let harmonyLevel = 0;
  let hasStateDoctrine = false;

  for (const sect of normalized) {
    const level = sect.templeLevel;
    totalTempleLevels += level;

    const multiplier = sect.isStateDoctrine ? 1.5 : 1.0;
    if (sect.isStateDoctrine) {
      hasStateDoctrine = true;
    } else if (level > 0) {
      rivalTempleLevels += level;
    }

    if (sect.focus === 'mercantile') {
      goldPerTick += Math.round(level * 6 * multiplier);
    } else if (sect.focus === 'harmony') {
      foodPerTick += Math.round(level * 6 * multiplier);
      harmonyLevel += level;
    } else if (sect.focus === 'martial') {
      combatPowerBonusPercent += Math.round(level * 5 * multiplier);
    } else if (sect.focus === 'scholarly') {
      researchBonusPercent += Math.round(level * 5 * multiplier);
    }
  }

  const activeSectsCount = normalized.filter((s) => s.templeLevel > 0).length;
  let rawTension = 0;

  if (activeSectsCount > 1) {
    rawTension += rivalTempleLevels * 6 + (activeSectsCount - 1) * 5;
  } else if (totalTempleLevels > 0 && !hasStateDoctrine) {
    rawTension += totalTempleLevels * 3;
  }

  if (hasStateDoctrine) {
    rawTension -= 12;
  }
  rawTension -= harmonyLevel * 4;

  return {
    goldPerTick: Math.max(0, goldPerTick),
    foodPerTick: Math.max(0, foodPerTick),
    combatPowerBonusPercent: Math.max(0, combatPowerBonusPercent),
    researchBonusPercent: Math.max(0, researchBonusPercent),
    ideologicalTension: clamp(Math.round(rawTension), 0, 100),
  };
}

export function advanceSectsTick(sects: CultivationSectState[]): AdvanceSectsTickResult {
  const normalized = normalizeSectInfluences(sects);

  const grown = normalized.map((sect) => {
    const levelGrowth = sect.templeLevel * 5;
    const doctrineGrowth = sect.isStateDoctrine ? 8 : 0;
    const baseDrift = 1;
    return {
      ...sect,
      followers: sect.followers + baseDrift + levelGrowth + doctrineGrowth,
    };
  });

  const updatedSects = normalizeSectInfluences(grown);
  const bonuses = calculateSectBonuses(updatedSects);

  return {
    updatedSects,
    bonuses,
  };
}
