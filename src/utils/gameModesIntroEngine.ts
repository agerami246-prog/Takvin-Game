export const INTRO_DURATION_SEC = 10;
export const INTRO_SKIP_UNLOCK_SEC = 1;

export type IntroSceneId = 'creation' | 'evolution' | 'destruction' | 'rebirth';

export interface IntroSceneFrame {
  id: IntroSceneId;
  titleFa: string;
  subtitleFa: string;
  startSec: number;
  endSec: number;
  progressPercent: number;
  canSkip: boolean;
  finished: boolean;
}

export type GameModeId = 'campaign' | 'sandbox' | 'hardcore';

export interface GameModeConfig {
  id: GameModeId;
  nameFa: string;
  descriptionFa: string;
  resourceMultiplier: number;
  crisisThreatMultiplier: number;
  freeBuildEnabled: boolean;
}

export interface TutorialStepState {
  id: string;
  titleFa: string;
  hintFa: string;
  completed: boolean;
}

export interface HallOfFameEntry {
  id: string;
  empireNameFa: string;
  mode: GameModeId;
  yearReached: number;
  score: number;
  recordedAtYear: number;
}

export interface GameModesHubState {
  activeMode: GameModeId;
  introSeen: boolean;
  tutorialSteps: TutorialStepState[];
  hallOfFame: HallOfFameEntry[];
}

function clampFinite(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function sanitizeNonNegativeInt(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}

export function getIntroSceneAtTime(elapsedSec: number): IntroSceneFrame {
  const t = clampFinite(elapsedSec, 0, INTRO_DURATION_SEC);
  const progressPercent = Math.round((t / INTRO_DURATION_SEC) * 100);
  const canSkip = t >= INTRO_SKIP_UNLOCK_SEC;
  const finished = t >= INTRO_DURATION_SEC;

  if (t < 3) {
    return {
      id: 'creation',
      titleFa: 'آفرینش هسته و بذر قانون',
      subtitleFa: 'تراکم غبار کیهانی و تپش نخستین هسته سیاره در تاریکی ازلی',
      startSec: 0,
      endSec: 3,
      progressPercent,
      canSkip,
      finished,
    };
  }

  if (t < 7) {
    return {
      id: 'evolution',
      titleFa: 'تکامل تمدن و فتح فضا',
      subtitleFa: 'خیزش شهرها، شکوفایی مکاتب و پرواز ناوگان‌های میان‌ستاره‌ای',
      startSec: 3,
      endSec: 7,
      progressPercent,
      canSkip,
      finished,
    };
  }

  if (t < 9) {
    return {
      id: 'destruction',
      titleFa: 'شکاف خلأ و فروپاشی',
      subtitleFa: 'طوفان آخرالزمانی، فروپاشی مدارها و آزمایش نهایی بقا',
      startSec: 7,
      endSec: 9,
      progressPercent,
      canSkip,
      finished,
    };
  }

  return {
    id: 'rebirth',
    titleFa: 'تولد دوباره: تکوین معمار سیارات',
    subtitleFa: 'صعود از خاکستر کیهانی و آغاز عصر جاودانگی معمار بزرگ',
    startSec: 9,
    endSec: 10,
    progressPercent,
    canSkip,
    finished,
  };
}

const GAME_MODE_CONFIGS: Record<GameModeId, GameModeConfig> = {
  campaign: {
    id: 'campaign',
    nameFa: 'داستانی (استاندارد)',
    descriptionFa: 'تجربه متعادل تکوین سیاره با چالش‌های طبیعی و پیشرفت مرحله‌ای.',
    resourceMultiplier: 1.0,
    crisisThreatMultiplier: 1.0,
    freeBuildEnabled: false,
  },
  sandbox: {
    id: 'sandbox',
    nameFa: 'سندباکس (آفرینش آزاد)',
    descriptionFa: 'منابع ۵ برابر، تهدید بحران ناچیز و ساخت‌وساز آزاد برای آزمایش بی‌مرز.',
    resourceMultiplier: 5.0,
    crisisThreatMultiplier: 0.25,
    freeBuildEnabled: true,
  },
  hardcore: {
    id: 'hardcore',
    nameFa: 'بقای سخت (کابوس کیهانی)',
    descriptionFa: 'منابع محدود و بحران‌های بی‌رحمانه برای معماران کهنه‌کار.',
    resourceMultiplier: 0.75,
    crisisThreatMultiplier: 1.5,
    freeBuildEnabled: false,
  },
};

export function getGameModeConfig(mode: GameModeId): GameModeConfig {
  const config = GAME_MODE_CONFIGS[mode] ?? GAME_MODE_CONFIGS.campaign;
  return { ...config };
}

export function createInitialGameModesHubState(): GameModesHubState {
  return {
    activeMode: 'campaign',
    introSeen: false,
    tutorialSteps: [
      {
        id: 'step_planet_genesis',
        titleFa: 'آفرینش سیاره',
        hintFa: 'بذر قانون و نژاد آغازین سیاره خود را انتخاب کنید.',
        completed: false,
      },
      {
        id: 'step_economy_balance',
        titleFa: 'تعادل اقتصاد',
        hintFa: 'تولید انرژی، معدن و زیست‌توده را در مدار پایدار نگه دارید.',
        completed: false,
      },
      {
        id: 'step_fleet_launch',
        titleFa: 'تشکیل ناوگان',
        hintFa: 'نخستین سفینه کاوشگر یا رزمی خود را در کارخانه کشتی‌سازی بسازید.',
        completed: false,
      },
      {
        id: 'step_sects_laws',
        titleFa: 'مکاتب و قوانین',
        hintFa: 'یک قانون دائو یا مکتب تزکیه را برای تقویت تمدن فعال کنید.',
        completed: false,
      },
      {
        id: 'step_cosmic_crisis',
        titleFa: 'مهار بحران کیهانی',
        hintFa: 'در برابر نخستین تهدید کیهانی یا شکاف خلأ ایستادگی کنید.',
        completed: false,
      },
    ],
    hallOfFame: [],
  };
}

export function selectGameMode(
  state: GameModesHubState,
  mode: GameModeId
): GameModesHubState {
  const validMode: GameModeId = GAME_MODE_CONFIGS[mode] ? mode : 'campaign';
  return {
    ...state,
    activeMode: validMode,
  };
}

export function completeTutorialStep(
  state: GameModesHubState,
  stepId: string
): GameModesHubState {
  return {
    ...state,
    tutorialSteps: state.tutorialSteps.map((step) =>
      step.id === stepId ? { ...step, completed: true } : { ...step }
    ),
  };
}

export function getTutorialProgressPercent(steps: TutorialStepState[]): number {
  if (!Array.isArray(steps) || steps.length === 0) return 0;
  const completedCount = steps.filter((s) => Boolean(s?.completed)).length;
  return Math.round((completedCount / steps.length) * 100);
}

export function recordHallOfFameEntry(
  state: GameModesHubState,
  entry: Omit<HallOfFameEntry, 'id'>
): GameModesHubState {
  const cleanName = (entry.empireNameFa || '').trim() || 'امپراتوری بی‌نام';
  const validMode: GameModeId = GAME_MODE_CONFIGS[entry.mode] ? entry.mode : state.activeMode;
  const yearReached = sanitizeNonNegativeInt(entry.yearReached);
  const score = sanitizeNonNegativeInt(entry.score);
  const recordedAtYear = sanitizeNonNegativeInt(entry.recordedAtYear);

  const nextIndex = state.hallOfFame.length + 1;
  const newEntry: HallOfFameEntry = {
    id: `hof_${recordedAtYear}_${score}_${nextIndex}`,
    empireNameFa: cleanName,
    mode: validMode,
    yearReached,
    score,
    recordedAtYear,
  };

  const merged = [...state.hallOfFame.map((e) => ({ ...e })), newEntry];
  merged.sort((a, b) => b.score - a.score || b.yearReached - a.yearReached);

  return {
    ...state,
    hallOfFame: merged.slice(0, 20),
  };
}
