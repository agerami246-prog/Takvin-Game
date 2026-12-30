import {
  evaluateHunterDispatchProgress,
  type EndlessHunterMission,
  type HunterTacticalApproach,
} from './heroHunterDungeonBalanceEngine';

export type HunterRankTier = 'F' | 'E' | 'D' | 'C' | 'B' | 'A' | 'S';

export interface HuntContractSpec {
  id: string;
  titleFa: string;
  targetCreatureFa: string;
  requiredRank: HunterRankTier;
  difficultyPower: number;
  goldReward: number;
  manaStoneReward: number;
  hunterXpReward: number;
  energyCost: number;
}

export interface HunterSkillTrainingSpec {
  id: string;
  titleFa: string;
  shortEffectFa: string;
  goldCost: number;
  attackBonus: number;
  defenseBonus: number;
}

export interface ActiveHunterDispatchRecord {
  mission: EndlessHunterMission;
  startedAtMs: number;
  approach: HunterTacticalApproach;
  squadPower: number;
}

export interface HunterGuildProgress {
  hunterXp: number;
  completedContractIds: string[];
  trainedSkillIds: string[];
  activeContractId: string | null;
  activeDispatch?: ActiveHunterDispatchRecord | null;
  completedEndlessCount?: number;
}

interface RankThresholdSpec {
  rank: HunterRankTier;
  titleFa: string;
  minXp: number;
  nextRankXp: number | null;
}

const RANK_THRESHOLDS: readonly RankThresholdSpec[] = [
  { rank: 'F', titleFa: 'شکارچی تازه‌کار (رتبه F)', minXp: 0, nextRankXp: 100 },
  { rank: 'E', titleFa: 'ردیاب دشت‌ها (رتبه E)', minXp: 100, nextRankXp: 280 },
  { rank: 'D', titleFa: 'نگهبان مرزها (رتبه D)', minXp: 280, nextRankXp: 550 },
  { rank: 'C', titleFa: 'شکارچی نقره‌ای (رتبه C)', minXp: 550, nextRankXp: 950 },
  { rank: 'B', titleFa: 'سلحشور سیاهچال (رتبه B)', minXp: 950, nextRankXp: 1500 },
  { rank: 'A', titleFa: 'استاد شکارچیان (رتبه A)', minXp: 1500, nextRankXp: 2300 },
  { rank: 'S', titleFa: 'اسطوره انجمن (رتبه S)', minXp: 2300, nextRankXp: null },
];

const RANK_INDEX_MAP: Record<HunterRankTier, number> = {
  F: 0,
  E: 1,
  D: 2,
  C: 3,
  B: 4,
  A: 5,
  S: 6,
};

const SKILL_TRAININGS: readonly HunterSkillTrainingSpec[] = [
  {
    id: 'skill_vital_strike',
    titleFa: 'ضربه به نقاط حیاتی',
    shortEffectFa: '+۱۲ قدرت حمله دائمی در شکار و نبرد',
    goldCost: 180,
    attackBonus: 12,
    defenseBonus: 2,
  },
  {
    id: 'skill_iron_stance',
    titleFa: 'گارد پولادین شکارچی',
    shortEffectFa: '+۱۴ مقاومت دفاعی در برابر هیولاها',
    goldCost: 240,
    attackBonus: 3,
    defenseBonus: 14,
  },
  {
    id: 'skill_mana_sense',
    titleFa: 'حس ردگیری مانا',
    shortEffectFa: '+۱۸ حمله و +۱۰ دفاع با تشخیص aura هیولا',
    goldCost: 420,
    attackBonus: 18,
    defenseBonus: 10,
  },
  {
    id: 'skill_sovereign_slayer',
    titleFa: 'فن شکارچی ارشد (S-Rank)',
    shortEffectFa: '+۲۸ حمله و +۲۲ دفاع در برابر باس‌های سیاهچال',
    goldCost: 750,
    attackBonus: 28,
    defenseBonus: 22,
  },
];

function safeNonNegativeInt(val: number, fallback = 0): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(0, Math.floor(val));
}

export function createDefaultHunterGuildProgress(): HunterGuildProgress {
  return {
    hunterXp: 0,
    completedContractIds: [],
    trainedSkillIds: [],
    activeContractId: null,
    activeDispatch: null,
    completedEndlessCount: 0,
  };
}

export function getHunterRankFromXp(hunterXp: number): {
  rank: HunterRankTier;
  titleFa: string;
  nextRankXp: number | null;
  progressPct: number;
} {
  const safeXp = safeNonNegativeInt(hunterXp, 0);
  let matched = RANK_THRESHOLDS[0];

  for (let i = 0; i < RANK_THRESHOLDS.length; i++) {
    if (safeXp >= RANK_THRESHOLDS[i].minXp) {
      matched = RANK_THRESHOLDS[i];
    } else {
      break;
    }
  }

  if (matched.nextRankXp === null) {
    return {
      rank: matched.rank,
      titleFa: matched.titleFa,
      nextRankXp: null,
      progressPct: 100,
    };
  }

  const span = Math.max(1, matched.nextRankXp - matched.minXp);
  const currentInTier = Math.max(0, safeXp - matched.minXp);
  const progressPct = Math.min(100, Math.max(0, Math.round((currentInTier / span) * 100)));

  return {
    rank: matched.rank,
    titleFa: matched.titleFa,
    nextRankXp: matched.nextRankXp,
    progressPct,
  };
}

export function getHunterGuildContracts(
  cityLevel: number,
  currentGameDay: number
): readonly HuntContractSpec[] {
  const safeCityLevel = Math.max(1, safeNonNegativeInt(cityLevel, 1));
  const safeDay = Math.max(1, safeNonNegativeInt(currentGameDay, 1));
  const levelScale = 1 + (safeCityLevel - 1) * 0.12;
  const dayBonus = (safeDay % 5) * 10;

  return [
    {
      id: `hunt_f_wolves_d${safeDay}`,
      titleFa: 'پاکسازی گرگ‌های خاکستری حاشیه مزرعه',
      targetCreatureFa: 'گرگ خاکستری دشت',
      requiredRank: 'F',
      difficultyPower: Math.round(35 * levelScale),
      goldReward: Math.round(95 * levelScale) + dayBonus,
      manaStoneReward: 2,
      hunterXpReward: 45,
      energyCost: 12,
    },
    {
      id: `hunt_e_boar_d${safeDay}`,
      titleFa: 'ردگیری گراز دندان‌آهنین جنگل غربی',
      targetCreatureFa: 'گراز دندان‌آهنین',
      requiredRank: 'E',
      difficultyPower: Math.round(75 * levelScale),
      goldReward: Math.round(165 * levelScale) + dayBonus,
      manaStoneReward: 4,
      hunterXpReward: 75,
      energyCost: 16,
    },
    {
      id: `hunt_d_scorpion_d${safeDay}`,
      titleFa: 'شکار عقرب کریستالی معدن متروکه',
      targetCreatureFa: 'عقرب زرهپوش کریستالی',
      requiredRank: 'D',
      difficultyPower: Math.round(135 * levelScale),
      goldReward: Math.round(280 * levelScale) + dayBonus,
      manaStoneReward: 7,
      hunterXpReward: 120,
      energyCost: 20,
    },
    {
      id: `hunt_c_gargoyle_d${safeDay}`,
      titleFa: 'نابودی گارگویل سنگی برج قدیمی',
      targetCreatureFa: 'گارگویل بال‌سنگی',
      requiredRank: 'C',
      difficultyPower: Math.round(220 * levelScale),
      goldReward: Math.round(430 * levelScale) + dayBonus,
      manaStoneReward: 11,
      hunterXpReward: 185,
      energyCost: 24,
    },
    {
      id: `hunt_b_wyvern_d${safeDay}`,
      titleFa: 'کمین برای وایورن صخره‌های سرخ',
      targetCreatureFa: 'وایورن آذرخش',
      requiredRank: 'B',
      difficultyPower: Math.round(340 * levelScale),
      goldReward: Math.round(670 * levelScale) + dayBonus,
      manaStoneReward: 17,
      hunterXpReward: 270,
      energyCost: 28,
    },
    {
      id: `hunt_a_s_behemoth_d${safeDay}`,
      titleFa: 'فرمان ویژه انجمن: شکار بهیموث دروازه تاریک',
      targetCreatureFa: 'بهیموث باستانی مانا',
      requiredRank: safeCityLevel >= 5 ? 'S' : 'A',
      difficultyPower: Math.round(510 * levelScale),
      goldReward: Math.round(1050 * levelScale) + dayBonus,
      manaStoneReward: 28,
      hunterXpReward: 420,
      energyCost: 35,
    },
  ];
}

export function getHunterSkillTrainings(): readonly HunterSkillTrainingSpec[] {
  return SKILL_TRAININGS;
}

export function completeHuntContract(
  progress: HunterGuildProgress,
  contract: HuntContractSpec,
  playerPower: number
): {
  ok: boolean;
  nextProgress: HunterGuildProgress;
  goldGained: number;
  manaStonesGained: number;
  messageFa: string;
} {
  const safeXp = safeNonNegativeInt(progress?.hunterXp, 0);
  const safeCompleted = Array.isArray(progress?.completedContractIds)
    ? progress.completedContractIds.filter((id): id is string => typeof id === 'string')
    : [];
  const safeTrained = Array.isArray(progress?.trainedSkillIds)
    ? progress.trainedSkillIds.filter((id): id is string => typeof id === 'string')
    : [];

  const cleanProgress: HunterGuildProgress = {
    hunterXp: safeXp,
    completedContractIds: [...safeCompleted],
    trainedSkillIds: [...safeTrained],
    activeContractId: progress?.activeContractId ?? null,
  };

  if (!contract || typeof contract.id !== 'string') {
    return {
      ok: false,
      nextProgress: cleanProgress,
      goldGained: 0,
      manaStonesGained: 0,
      messageFa: 'قرارداد شکار نامعتبر است.',
    };
  }

  const currentRankInfo = getHunterRankFromXp(safeXp);
  const currentRankIdx = RANK_INDEX_MAP[currentRankInfo.rank] ?? 0;
  const requiredRankIdx = RANK_INDEX_MAP[contract.requiredRank] ?? 0;

  if (currentRankIdx < requiredRankIdx) {
    return {
      ok: false,
      nextProgress: cleanProgress,
      goldGained: 0,
      manaStonesGained: 0,
      messageFa: `این قرارداد نیازمند رتبه شکارچی ${contract.requiredRank} است (رتبه فعلی شما: ${currentRankInfo.rank}).`,
    };
  }

  const safePlayerPower = safeNonNegativeInt(playerPower, 0);
  const requiredPower = safeNonNegativeInt(contract.difficultyPower, 1);

  if (safePlayerPower < requiredPower) {
    return {
      ok: false,
      nextProgress: cleanProgress,
      goldGained: 0,
      manaStonesGained: 0,
      messageFa: `قدرت رزمی شما (${safePlayerPower}) برای شکار «${contract.targetCreatureFa}» (نیاز: ${requiredPower}) کافی نیست!`,
    };
  }

  const goldGained = safeNonNegativeInt(contract.goldReward, 0);
  const manaStonesGained = safeNonNegativeInt(contract.manaStoneReward, 0);
  const xpGained = safeNonNegativeInt(contract.hunterXpReward, 0);

  const nextCompleted = cleanProgress.completedContractIds.includes(contract.id)
    ? cleanProgress.completedContractIds
    : [...cleanProgress.completedContractIds, contract.id];

  const nextProgress: HunterGuildProgress = {
    hunterXp: safeXp + xpGained,
    completedContractIds: nextCompleted,
    trainedSkillIds: cleanProgress.trainedSkillIds,
    activeContractId:
      cleanProgress.activeContractId === contract.id ? null : cleanProgress.activeContractId,
  };

  const nextRankInfo = getHunterRankFromXp(nextProgress.hunterXp);
  const rankUpNote =
    nextRankInfo.rank !== currentRankInfo.rank
      ? ` ارتقای رتبه انجمن به ${nextRankInfo.rank}!`
      : '';

  return {
    ok: true,
    nextProgress,
    goldGained,
    manaStonesGained,
    messageFa: `شکار «${contract.targetCreatureFa}» با موفقیت انجام شد! +${goldGained} سکه طلا، +${manaStonesGained} سنگ مانا و +${xpGained} تجربه شکارچی.${rankUpNote}`,
  };
}

function sanitizeHunterProgress(progress: HunterGuildProgress | null | undefined): HunterGuildProgress {
  return {
    hunterXp: safeNonNegativeInt(progress?.hunterXp ?? 0, 0),
    completedContractIds: Array.isArray(progress?.completedContractIds)
      ? progress.completedContractIds.filter((id): id is string => typeof id === 'string')
      : [],
    trainedSkillIds: Array.isArray(progress?.trainedSkillIds)
      ? progress.trainedSkillIds.filter((id): id is string => typeof id === 'string')
      : [],
    activeContractId: progress?.activeContractId ?? null,
    activeDispatch: progress?.activeDispatch ?? null,
    completedEndlessCount: safeNonNegativeInt(progress?.completedEndlessCount ?? 0, 0),
  };
}

export function startEndlessHunterDispatch(
  progress: HunterGuildProgress,
  mission: EndlessHunterMission,
  approach: HunterTacticalApproach,
  squadPower: number,
  startedAtMs: number,
): {
  ok: boolean;
  nextProgress: HunterGuildProgress;
  messageFa: string;
} {
  const cleanProgress = sanitizeHunterProgress(progress);
  if (cleanProgress.activeDispatch) {
    return {
      ok: false,
      nextProgress: cleanProgress,
      messageFa: 'یک مأموریت اعزام شکارچی هم‌اکنون در حال اجرا است.',
    };
  }
  if (!mission || typeof mission.missionId !== 'string') {
    return {
      ok: false,
      nextProgress: cleanProgress,
      messageFa: 'مأموریت شکار نامعتبر است.',
    };
  }

  const safeStarted = Number.isFinite(startedAtMs) ? Math.max(0, startedAtMs) : Date.now();
  const safePower = safeNonNegativeInt(squadPower, 1);

  const nextProgress: HunterGuildProgress = {
    ...cleanProgress,
    activeContractId: mission.missionId,
    activeDispatch: {
      mission,
      startedAtMs: safeStarted,
      approach,
      squadPower: safePower,
    },
  };

  const evalInit = evaluateHunterDispatchProgress(
    mission,
    safeStarted,
    safeStarted,
    approach,
    safePower,
  );

  return {
    ok: true,
    nextProgress,
    messageFa: `تیم شکارچیان برای «${mission.titleFa}» اعزام شد (${evalInit.durationSec.toLocaleString('fa-IR')} ثانیه).`,
  };
}

export function claimEndlessHunterDispatch(
  progress: HunterGuildProgress,
  nowMs: number,
  rollValue?: number,
): {
  ok: boolean;
  succeeded: boolean;
  nextProgress: HunterGuildProgress;
  goldGained: number;
  manaStonesGained: number;
  xpGained: number;
  messageFa: string;
} {
  const cleanProgress = sanitizeHunterProgress(progress);
  const dispatch = cleanProgress.activeDispatch;
  if (!dispatch) {
    return {
      ok: false,
      succeeded: false,
      nextProgress: cleanProgress,
      goldGained: 0,
      manaStonesGained: 0,
      xpGained: 0,
      messageFa: 'هیچ اعزام فعالی برای دریافت غنایم وجود ندارد.',
    };
  }

  const safeNow = Number.isFinite(nowMs) ? Math.max(dispatch.startedAtMs, nowMs) : Date.now();
  const evalResult = evaluateHunterDispatchProgress(
    dispatch.mission,
    dispatch.startedAtMs,
    safeNow,
    dispatch.approach,
    dispatch.squadPower,
  );

  if (!evalResult.isReadyToClaim) {
    return {
      ok: false,
      succeeded: false,
      nextProgress: cleanProgress,
      goldGained: 0,
      manaStonesGained: 0,
      xpGained: 0,
      messageFa: `مأموریت هنوز تکمیل نشده است (${evalResult.remainingSec.toLocaleString('fa-IR')} ثانیه باقی‌مانده).`,
    };
  }

  const roll =
    typeof rollValue === 'number' && Number.isFinite(rollValue) ? rollValue : Math.random();
  const succeeded = roll <= evalResult.successChance;
  const rankBonusIndex = RANK_INDEX_MAP[dispatch.mission.rank] ?? 0;

  const approachGoldMult =
    dispatch.approach === 'all_out_blitz'
      ? 1.2
      : dispatch.approach === 'stealth_recon'
        ? 0.95
        : 1.0;

  const goldGained = succeeded
    ? Math.max(20, Math.round(dispatch.mission.rewardGold * approachGoldMult))
    : Math.max(10, Math.round(dispatch.mission.rewardGold * 0.25));
  const xpGained = succeeded
    ? Math.max(15, Math.round(dispatch.mission.rewardXp))
    : Math.max(8, Math.round(dispatch.mission.rewardXp * 0.35));
  const manaStonesGained = succeeded ? Math.max(2, 2 + rankBonusIndex * 3) : 1;

  const prevRankInfo = getHunterRankFromXp(cleanProgress.hunterXp);
  const nextXp = cleanProgress.hunterXp + xpGained;
  const nextRankInfo = getHunterRankFromXp(nextXp);
  const nextCompletedCount = (cleanProgress.completedEndlessCount ?? 0) + 1;
  const nextCompletedIds = cleanProgress.completedContractIds.includes(dispatch.mission.missionId)
    ? cleanProgress.completedContractIds
    : [...cleanProgress.completedContractIds, dispatch.mission.missionId];

  const nextProgress: HunterGuildProgress = {
    hunterXp: nextXp,
    completedContractIds: nextCompletedIds.slice(-100),
    trainedSkillIds: cleanProgress.trainedSkillIds,
    activeContractId: null,
    activeDispatch: null,
    completedEndlessCount: nextCompletedCount,
  };

  const rankUpNote =
    nextRankInfo.rank !== prevRankInfo.rank
      ? ` ارتقای رتبه به ${nextRankInfo.rank}!`
      : '';

  return {
    ok: true,
    succeeded,
    nextProgress,
    goldGained,
    manaStonesGained,
    xpGained,
    messageFa: succeeded
      ? `اعزام «${dispatch.mission.titleFa}» پیروزمندانه تمام شد! +${goldGained.toLocaleString('fa-IR')} طلا، +${manaStonesGained.toLocaleString('fa-IR')} سنگ مانا و +${xpGained.toLocaleString('fa-IR')} XP.${rankUpNote}`
      : `تیم در «${dispatch.mission.titleFa}» با مقاومت سنگین روبه‌رو شد و عقب‌نشینی کرد (+${goldGained.toLocaleString('fa-IR')} طلا غنیمت جزئی).`,
  };
}
