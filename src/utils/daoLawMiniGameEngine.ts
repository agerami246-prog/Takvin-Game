export type DaoMiniGameKind =
  | 'elemental_sequence'
  | 'dao_balance_scale'
  | 'rune_resonance';

export interface DaoTrialChallenge {
  trialId: string;
  kind: DaoMiniGameKind;
  titleFa: string;
  instructionFa: string;
  optionsFa: readonly string[];
  correctIndex: number;
  masteryBonusPct: number;
  energyCost: number;
}

export interface DaoTrialOutcome {
  trialId: string;
  kind: DaoMiniGameKind;
  succeeded: boolean;
  masteryXpGained: number;
  bonusEssence: number;
  feedbackFa: string;
}

interface TrialTemplate {
  instructionFa: string;
  correctOptionFa: string;
  distractorsFa: readonly [string, string];
}

const MINI_GAME_KINDS: readonly DaoMiniGameKind[] = [
  'elemental_sequence',
  'dao_balance_scale',
  'rune_resonance',
];

const KIND_TITLES_FA: Readonly<Record<DaoMiniGameKind, string>> = {
  elemental_sequence: 'چیدمان پنج عنصر',
  dao_balance_scale: 'ترازوی یین و یانگ',
  rune_resonance: 'هم‌نوایی رون‌های دائو',
};

const TRIAL_TEMPLATES: Readonly<Record<DaoMiniGameKind, readonly TrialTemplate[]>> = {
  elemental_sequence: [
    {
      instructionFa: 'چرخه زایش پنج عنصر را کامل کنید: چوب ← آتش ← خاک ← ؟',
      correctOptionFa: 'فلز ← آب',
      distractorsFa: ['آب ← چوب', 'آتش ← فلز'],
    },
    {
      instructionFa: 'کدام توالی بیانگر چرخه مهار پنج عنصر است؟',
      correctOptionFa: 'آب ← آتش ← فلز',
      distractorsFa: ['چوب ← آتش ← آب', 'خاک ← چوب ← فلز'],
    },
    {
      instructionFa: 'برای تغذیه عنصر چوب در تالار قوانین، کدام عنصر مقدم است؟',
      correctOptionFa: 'آب (زاینده چوب)',
      distractorsFa: ['فلز (برنده چوب)', 'آتش (فرساینده چوب)'],
    },
  ],
  dao_balance_scale: [
    {
      instructionFa: 'کفه یانگ با ۳ واحد شعله سنگین شده است؛ برای تعادل مطلق چه می‌افزایید؟',
      correctOptionFa: '۳ واحد شبنم یین سرد',
      distractorsFa: ['۱ واحد باد یانگ تند', '۵ واحد یخ سنگین یین'],
    },
    {
      instructionFa: 'جریان چی در مرکز ترازو نوسان دارد؛ نقطه تعادل دائو کجاست؟',
      correctOptionFa: 'هم‌ترازی برابر یین و یانگ',
      distractorsFa: ['غلبه کامل یانگ سوزان', 'توقف کامل جریان یین'],
    },
    {
      instructionFa: 'کفه یین ۲ واحد سنگین‌تر از کفه یانگ است؛ اصلاح دقیق کدام است؟',
      correctOptionFa: 'افزودن ۲ واحد نور یانگ خالص',
      distractorsFa: ['افزودن ۲ واحد سایه یین', 'حذف ۴ واحد نور یانگ'],
    },
  ],
  rune_resonance: [
    {
      instructionFa: 'رون آسمانی با فرکانس ۳-۶-۹ می‌تپد؛ رون هم‌نوا را برگزینید:',
      correctOptionFa: 'رون اوج (۹ ← ۶ ← ۳)',
      distractorsFa: ['رون گسسته (۲ ← ۵ ← ۸)', 'رون خاموش (۱ ← ۱ ← ۴)'],
    },
    {
      instructionFa: 'برای گشودن مهر قانون، کدام جفت رون هم‌فاز است؟',
      correctOptionFa: 'تندر آسمانی + رعد زمینی',
      distractorsFa: ['آتش سرکش + غبار راکد', 'مه پراکنده + سنگ خاموش'],
    },
    {
      instructionFa: 'پژواک رون مرکزی آرام و پیوسته است؛ پاسخ هم‌نوا کدام است؟',
      correctOptionFa: 'موج آرام و هم‌ضرب با مرکز',
      distractorsFa: ['ضربه ناگهانی و نامنظم', 'سکوت مطلق بدون پژواک'],
    },
  ],
};

const DEFAULT_ENERGY_COST = 5;
const SUCCESS_BASE_XP = 25;
const SUCCESS_BONUS_ESSENCE = 8;
const FAILURE_BASE_XP = 5;
const MIN_MASTERY_BONUS_PCT = 15;
const MASTERY_BONUS_RANGE = 21; // 15..35 inclusive

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function sanitizeSeed(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  return Math.trunc(value);
}

export function generateDaoTrialChallenge(params: {
  lawId: string;
  lawCategory?: string;
  attemptSeed?: number;
}): DaoTrialChallenge {
  const safeLawId =
    typeof params.lawId === 'string' && params.lawId.trim().length > 0
      ? params.lawId.trim()
      : 'unknown_law';
  const safeCategory =
    typeof params.lawCategory === 'string' ? params.lawCategory.trim() : '';
  const safeSeed = sanitizeSeed(params.attemptSeed);

  const kindHash = hashString(`kind|${safeLawId}|${safeSeed}`);
  const kind = MINI_GAME_KINDS[kindHash % MINI_GAME_KINDS.length];

  const templates = TRIAL_TEMPLATES[kind];
  const variantHash = hashString(`variant|${safeLawId}|${safeCategory}|${safeSeed}`);
  const template = templates[variantHash % templates.length];

  const slotHash = hashString(`slot|${safeLawId}|${safeSeed}`);
  const correctIndex = slotHash % 3;
  const swapDistractors = (slotHash >>> 2) % 2 === 1;
  const distractorA = swapDistractors ? template.distractorsFa[1] : template.distractorsFa[0];
  const distractorB = swapDistractors ? template.distractorsFa[0] : template.distractorsFa[1];

  const options: string[] = ['', '', ''];
  options[correctIndex] = template.correctOptionFa;
  options[(correctIndex + 1) % 3] = distractorA;
  options[(correctIndex + 2) % 3] = distractorB;

  const bonusHash = hashString(`bonus|${safeLawId}|${safeSeed}`);
  const masteryBonusPct = MIN_MASTERY_BONUS_PCT + (bonusHash % MASTERY_BONUS_RANGE);

  const normalizedLawSlug = safeLawId.replace(/\s+/g, '_');

  return {
    trialId: `dao_trial_${normalizedLawSlug}_${safeSeed}_${kind}`,
    kind,
    titleFa: KIND_TITLES_FA[kind],
    instructionFa: template.instructionFa,
    optionsFa: options,
    correctIndex,
    masteryBonusPct,
    energyCost: DEFAULT_ENERGY_COST,
  };
}

export function evaluateDaoTrialAnswer(
  challenge: DaoTrialChallenge,
  selectedIndex: number,
): DaoTrialOutcome {
  const safeSelectedIndex =
    typeof selectedIndex === 'number' && Number.isFinite(selectedIndex)
      ? selectedIndex
      : -1;
  const safeCorrectIndex =
    typeof challenge.correctIndex === 'number' && Number.isFinite(challenge.correctIndex)
      ? challenge.correctIndex
      : -1;
  const safeMasteryBonusPct =
    typeof challenge.masteryBonusPct === 'number' && Number.isFinite(challenge.masteryBonusPct)
      ? Math.max(0, Math.round(challenge.masteryBonusPct))
      : 0;

  const succeeded =
    safeSelectedIndex >= 0 &&
    safeSelectedIndex < challenge.optionsFa.length &&
    safeSelectedIndex === safeCorrectIndex;

  if (succeeded) {
    return {
      trialId: challenge.trialId,
      kind: challenge.kind,
      succeeded: true,
      masteryXpGained: SUCCESS_BASE_XP + safeMasteryBonusPct,
      bonusEssence: SUCCESS_BONUS_ESSENCE,
      feedbackFa: `✨ هم‌نوایی دائو کامل شد! (+${safeMasteryBonusPct}% تسلط قانون)`,
    };
  }

  return {
    trialId: challenge.trialId,
    kind: challenge.kind,
    succeeded: false,
    masteryXpGained: FAILURE_BASE_XP,
    bonusEssence: 0,
    feedbackFa: 'توازن برهم خورد؛ +۵ تجربه پایه کسب شد — دوباره تلاش کنید',
  };
}
