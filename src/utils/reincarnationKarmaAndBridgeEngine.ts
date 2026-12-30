export type KarmaAlignment = 'radiant_virtue' | 'balanced_cycle' | 'shadow_debt';

export type BridgeMemoryChoice = 'full_forgetfulness' | 'retain_memory';

export type RebirthTargetRaceId =
  | 'humanoid'
  | 'elven_sage'
  | 'titan_born'
  | 'elemental_spirit'
  | 'insectoid_hive';

export interface SoulKarmaVerdict {
  karmaScore: number;
  alignment: KarmaAlignment;
  verdictLabelFa: string;
  deedSummaryFa: string;
  needsArchitectIntervention: boolean;
  interventionEnergyCost: number;
}

export interface BridgeCrossingOutcome {
  choice: BridgeMemoryChoice;
  targetRace: RebirthTargetRaceId;
  targetRaceLabelFa: string;
  titleFa: string;
  statBonusLabelFa: string;
  retainedSkillBonusPct: number;
  crossRaceSynergyFa: string;
}

export interface CrossRaceRebirthOption {
  id: RebirthTargetRaceId;
  labelFa: string;
  bonusFa: string;
}

const CROSS_RACE_REBIRTH_OPTIONS: readonly CrossRaceRebirthOption[] = [
  {
    id: 'humanoid',
    labelFa: 'انسان',
    bonusFa: '+۱۵٪ سازگاری تمدنی و یادگیری متوازن',
  },
  {
    id: 'elven_sage',
    labelFa: 'الف حکیم',
    bonusFa: '+۲۰٪ پیوند مانا و طول عمر عرفانی',
  },
  {
    id: 'titan_born',
    labelFa: 'تایتان',
    bonusFa: '+۲۵٪ استقامت بدنی و قدرت ساخت‌وساز',
  },
  {
    id: 'elemental_spirit',
    labelFa: 'روح عنصری',
    bonusFa: '+۲۰٪ هم‌نوایی با عناصر طبیعت و اقلیم',
  },
  {
    id: 'insectoid_hive',
    labelFa: 'کندوی حشره‌ای',
    bonusFa: '+۲۵٪ هماهنگی جمعی و بهره‌وری تولید',
  },
] as const;

function sanitizeFiniteNumber(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function getCrossRaceRebirthOptions(): readonly CrossRaceRebirthOption[] {
  return CROSS_RACE_REBIRTH_OPTIONS;
}

export function evaluateSoulKarma(params: {
  braveryDeeds: number;
  civicServiceDeeds: number;
  betrayalCount: number;
  ageAtDeath: number;
}): SoulKarmaVerdict {
  const braveryDeeds = Math.max(0, Math.floor(sanitizeFiniteNumber(params.braveryDeeds, 0)));
  const civicServiceDeeds = Math.max(0, Math.floor(sanitizeFiniteNumber(params.civicServiceDeeds, 0)));
  const betrayalCount = Math.max(0, Math.floor(sanitizeFiniteNumber(params.betrayalCount, 0)));
  const ageAtDeath = Math.max(0, Math.floor(sanitizeFiniteNumber(params.ageAtDeath, 0)));

  const positiveScore = braveryDeeds * 14 + civicServiceDeeds * 10 + Math.min(20, Math.floor(ageAtDeath / 10) * 2);
  const negativeScore = betrayalCount * 28;
  const rawScore = positiveScore - negativeScore;
  const karmaScore = clamp(rawScore, -100, 100);

  const deedSummaryFa = `شجاعت: ${braveryDeeds} | خدمت مدنی: ${civicServiceDeeds} | عهدشکنی: ${betrayalCount} | سن هنگام مرگ: ${ageAtDeath}`;

  if (karmaScore >= 35) {
    return {
      karmaScore,
      alignment: 'radiant_virtue',
      verdictLabelFa: 'روح درخشان و نیکوکار',
      deedSummaryFa,
      needsArchitectIntervention: false,
      interventionEnergyCost: 0,
    };
  }

  if (karmaScore <= -20) {
    return {
      karmaScore,
      alignment: 'shadow_debt',
      verdictLabelFa: 'روح گرفتار بدهی کارما — در آستانه سقوط به جهنم',
      deedSummaryFa,
      needsArchitectIntervention: true,
      interventionEnergyCost: 25,
    };
  }

  return {
    karmaScore,
    alignment: 'balanced_cycle',
    verdictLabelFa: 'روح متعادل در چرخه',
    deedSummaryFa,
    needsArchitectIntervention: false,
    interventionEnergyCost: 0,
  };
}

export function resolveBridgeOfForgetfulnessCrossing(params: {
  verdict: SoulKarmaVerdict;
  choice: BridgeMemoryChoice;
  targetRace: RebirthTargetRaceId;
  architectIntervened: boolean;
}): BridgeCrossingOutcome {
  const raceOption =
    CROSS_RACE_REBIRTH_OPTIONS.find((item) => item.id === params.targetRace) ??
    CROSS_RACE_REBIRTH_OPTIONS[0];

  const isRedeemedShadowSoul =
    params.verdict.alignment === 'shadow_debt' && Boolean(params.architectIntervened);

  if (params.choice === 'retain_memory') {
    const baseTitle = 'حافظ خاطرات زندگی پیشین';
    const titleFa = isRedeemedShadowSoul
      ? `${baseTitle} (نجات‌یافته با اراده معمار)`
      : baseTitle;

    return {
      choice: 'retain_memory',
      targetRace: raceOption.id,
      targetRaceLabelFa: raceOption.labelFa,
      titleFa,
      statBonusLabelFa: 'حفظ ۳۵٪ مهارت‌های پیشین + انتقال تجربه به کالبد جدید',
      retainedSkillBonusPct: 35,
      crossRaceSynergyFa: isRedeemedShadowSoul
        ? `بخشش بدهی کارما با مداخله معمار و پیوند خاطرات با کالبد ${raceOption.labelFa} (${raceOption.bonusFa})`
        : `پیوند خاطرات پیشین با غریزه کالبد ${raceOption.labelFa} (${raceOption.bonusFa})`,
    };
  }

  const titleFa = isRedeemedShadowSoul
    ? 'روح تطهیرشده (نجات‌یافته با اراده معمار)'
    : 'روح تطهیرشده در آب‌های فراموشی';

  return {
    choice: 'full_forgetfulness',
    targetRace: raceOption.id,
    targetRaceLabelFa: raceOption.labelFa,
    titleFa,
    statBonusLabelFa: '+۲۰٪ رشد پایه و تطهیر کامل بار کارما',
    retainedSkillBonusPct: 0,
    crossRaceSynergyFa: isRedeemedShadowSoul
      ? `رهایی از سقوط با مداخله معمار و تولد دوباره در کالبد ${raceOption.labelFa} (${raceOption.bonusFa})`
      : `تولد پاک و بی‌الایده در کالبد ${raceOption.labelFa} (${raceOption.bonusFa})`,
  };
}
