export interface UnifiedSynergyInput {
  currentSeason: 'spring' | 'summer' | 'autumn' | 'winter' | string;
  cityMoralePct: number;
  citySecurityPct: number;
  activeDecreeCount: number;
  manaStonesCount: number;
  tamedBeastsCount: number;
}

export interface UnifiedSynergyReport {
  economyMultiplier: number;
  combatPowerBonusPct: number;
  alchemyYieldMultiplier: number;
  cityStabilityLabelFa: string;
  activeSynergyTagsFa: string[];
}

function safeClamp(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, num));
}

function roundToTwoDecimals(val: number): number {
  return Math.round(val * 100) / 100;
}

export function computeUnifiedSystemSynergy(input: UnifiedSynergyInput): UnifiedSynergyReport {
  const season = typeof input?.currentSeason === 'string' ? input.currentSeason.toLowerCase().trim() : 'spring';
  const morale = safeClamp(input?.cityMoralePct, 0, 100, 50);
  const security = safeClamp(input?.citySecurityPct, 0, 100, 50);
  const decrees = Math.floor(safeClamp(input?.activeDecreeCount, 0, 50, 0));
  const manaStones = Math.floor(safeClamp(input?.manaStonesCount, 0, 9999, 0));
  const tamedBeasts = Math.floor(safeClamp(input?.tamedBeastsCount, 0, 999, 0));

  let economyMod = 0;
  let alchemyMod = 0;
  let combatBonusPct = 0;
  const tags: string[] = [];

  // 1. Climate & Economy/Alchemy Link
  if (season === 'spring' || season.includes('بهار')) {
    economyMod += 0.10;
    alchemyMod += 0.15;
    tags.push('شکوفایی بهاری: +۱۰٪ اقتصاد و +۱۵٪ کیمیاگری');
  } else if (season === 'summer' || season.includes('تابستان')) {
    economyMod += 0.15;
    tags.push('رونق تابستانی: +۱۵٪ بازده تجاری');
  } else if (season === 'autumn' || season === 'fall' || season.includes('پاییز')) {
    alchemyMod += 0.10;
    tags.push('برداشت پاییزی: +۱۰٪ عصاره‌گیری کیمیا');
  } else if (season === 'winter' || season.includes('زمستان')) {
    combatBonusPct += 10;
    economyMod -= 0.05;
    tags.push('استقامت زمستانی: +۱۰٪ دفاع رزمی (-۵٪ تجارت)');
  }

  // 2. Politics & Security Link
  let cityStabilityLabelFa = 'ثبات عادی شهر';
  const decreeBonus = Math.min(0.06, decrees * 0.02);
  economyMod += decreeBonus;

  if (morale >= 75 && security >= 75) {
    cityStabilityLabelFa = 'عصر طلایی و امنیت پایدار';
    economyMod += 0.12;
    tags.push('عصر طلایی شورا: +۱۲٪ شکوفایی اقتصادی');
  } else if (morale < 40 || security < 40) {
    cityStabilityLabelFa = 'تنش شهری — نیاز به تدبیر شورا';
    economyMod -= 0.10;
    tags.push('تنش شهری: -۱۰٪ افت بهره‌وری بازار');
  } else if (decrees > 0) {
    tags.push(`فرمان‌های فعال شورا (${decrees}): +${Math.round(decreeBonus * 100)}٪ نظم اقتصادی`);
  }

  // 3. Market, Alchemy & Tamed Beasts Combat Link
  const manaBonusPct = Math.min(15, manaStones * 3);
  const beastBonusPct = Math.min(15, tamedBeasts * 5);
  combatBonusPct += manaBonusPct + beastBonusPct;

  if (manaBonusPct > 0 || beastBonusPct > 0) {
    tags.push(`هم‌افزایی گوهر مانا و جانوران رام‌شده: +${manaBonusPct + beastBonusPct}٪ قدرت رزمی`);
  }

  if (tags.length === 0) {
    tags.push('تعادل پایه سامانه‌های قلمرو');
  }

  const economyMultiplier = roundToTwoDecimals(safeClamp(1 + economyMod, 0.5, 2.5, 1));
  const alchemyYieldMultiplier = roundToTwoDecimals(safeClamp(1 + alchemyMod, 0.5, 2.5, 1));
  const finalCombatBonusPct = Math.round(safeClamp(combatBonusPct, 0, 60, 0));

  return {
    economyMultiplier,
    combatPowerBonusPct: finalCombatBonusPct,
    alchemyYieldMultiplier,
    cityStabilityLabelFa,
    activeSynergyTagsFa: tags.slice(0, 4),
  };
}
