import type { ConcreteSeedId, LegacySeedId } from '../types/game';

export const PLANET_RACES = [
  'انسان',
  'لیزاردمن',
  'اژدها',
  'فرشته',
  'سایبورگ',
  'روح',
  'تایتان',
] as const;

export type PlanetRace = (typeof PLANET_RACES)[number];

export type CreationGoalOption =
  | 'conquer_galaxy'
  | 'absolute_knowledge'
  | 'heaven_and_hell'
  | 'peace_and_balance';

export type EnemyResponseOption =
  | 'ruthless_attack'
  | 'destroy_with_magic'
  | 'defend_and_negotiate'
  | 'flee_and_scheme';

export type PowerSourceOption =
  | 'technology'
  | 'magic'
  | 'faith_and_light'
  | 'spirit_pact';

export interface DestinyAnswers {
  goal: CreationGoalOption;
  enemyResponse: EnemyResponseOption;
  powerSource: PowerSourceOption;
}

export interface QuizChoice<T extends string> {
  value: T;
  label: string;
  hint: string;
}

export interface DestinyQuestion<T extends string> {
  id: keyof DestinyAnswers;
  stepTitle: string;
  question: string;
  choices: readonly QuizChoice<T>[];
}

export const CREATION_GOAL_QUESTION: DestinyQuestion<CreationGoalOption> = {
  id: 'goal',
  stepTitle: 'پرسش نخست از سه پرسش',
  question: 'هدفت از خلقت چیست؟',
  choices: [
    {
      value: 'conquer_galaxy',
      label: 'تسخیر کهکشان',
      hint: 'گسترش مرزها، سلطه مطلق و برافراشتن پرچم بر فراز ستارگان.',
    },
    {
      value: 'absolute_knowledge',
      label: 'رسیدن به دانش مطلق',
      hint: 'کشف رمزهای پنهان هستی، علوم ممنوعه و قوانین بنیادین گیتی.',
    },
    {
      value: 'heaven_and_hell',
      label: 'ساختن بهشت و جهنم',
      hint: 'آفرینش نظم ازلی پاداش و کیفر، و داوری بر سرنوشت مخلوقات.',
    },
    {
      value: 'peace_and_balance',
      label: 'زندگی در صلح و تعادل',
      hint: 'هماهنگی با طبیعت کیهان، آرامش درون و شکوفایی بی‌دغدغه.',
    },
  ],
};

export const ENEMY_RESPONSE_QUESTION: DestinyQuestion<EnemyResponseOption> = {
  id: 'enemyResponse',
  stepTitle: 'پرسش دوم از سه پرسش',
  question: 'در برابر دشمن چه می‌کنی؟',
  choices: [
    {
      value: 'ruthless_attack',
      label: 'حمله بی‌رحمانه',
      hint: 'پیش‌دستی با تمام قوا تا هیچ تهدیدی مجال نفس کشیدن نیابد.',
    },
    {
      value: 'destroy_with_magic',
      label: 'نابودی با جادو',
      hint: 'فراخوانی نیروهای ماورایی و طلسم‌های ویرانگر بر سر سپاه دشمن.',
    },
    {
      value: 'defend_and_negotiate',
      label: 'دفاع و مذاکره',
      hint: 'ساختن حصارهای استوار و گشودن راه پیمان پیش از خونریزی.',
    },
    {
      value: 'flee_and_scheme',
      label: 'فرار و نقشه کشیدن',
      hint: 'عقب‌نشینی هوشمندانه به سایه‌ها و چیدن تله‌ای مرگبار در زمان مناسب.',
    },
  ],
};

export const POWER_SOURCE_QUESTION: DestinyQuestion<PowerSourceOption> = {
  id: 'powerSource',
  stepTitle: 'پرسش سوم از سه پرسش',
  question: 'منبع قدرت تو کجاست؟',
  choices: [
    {
      value: 'technology',
      label: 'تکنولوژی',
      hint: 'ماشین‌های غول‌پیکر، شبکه‌های سایبری، رآکتورها و مهندسی برتر.',
    },
    {
      value: 'magic',
      label: 'جادو',
      hint: 'جریان‌های مانا، کتب کیمیاگری و رام کردن عناصر ناپیدا.',
    },
    {
      value: 'faith_and_light',
      label: 'ایمان و نور',
      hint: 'تقدس خورشید، پیمان‌های آسمانی و اراده شکست‌ناپذیر روشنایی.',
    },
    {
      value: 'spirit_pact',
      label: 'پیمان با ارواح',
      hint: 'معامله با موجودات ژرفا، سایه‌های باستانی و نیروهای ماورای مرگ.',
    },
  ],
};

const SEED_POWER_WEIGHTS: Record<
  PowerSourceOption,
  Partial<Record<LegacySeedId, number>>
> = {
  technology: {
    science: 6,
    cyberpunk: 6,
    steampunk: 5,
    apocalyptic: 4,
  },
  magic: {
    magic: 6,
    mythic: 4,
    atlantis: 5,
    dreams: 4,
    norse: 3,
  },
  faith_and_light: {
    celestial: 6,
    egyptian: 5,
    mystic: 5,
    mythic: 4,
    norse: 4,
  },
  spirit_pact: {
    shadow: 6,
    cthulhu: 6,
    dreams: 4,
    apocalyptic: 3,
    norse: 3,
  },
};

const SEED_GOAL_WEIGHTS: Record<
  CreationGoalOption,
  Partial<Record<LegacySeedId, number>>
> = {
  conquer_galaxy: {
    cyberpunk: 4,
    apocalyptic: 4,
    norse: 4,
    egyptian: 3,
    shadow: 3,
    mythic: 2,
  },
  absolute_knowledge: {
    science: 5,
    magic: 5,
    cthulhu: 4,
    atlantis: 3,
    steampunk: 3,
    egyptian: 2,
  },
  heaven_and_hell: {
    celestial: 5,
    mythic: 4,
    shadow: 3,
    cthulhu: 3,
    apocalyptic: 3,
    cyberpunk: 2,
  },
  peace_and_balance: {
    mystic: 5,
    dreams: 5,
    atlantis: 4,
    steampunk: 3,
    celestial: 2,
    science: 2,
  },
};

const SEED_ENEMY_WEIGHTS: Record<
  EnemyResponseOption,
  Partial<Record<LegacySeedId, number>>
> = {
  ruthless_attack: {
    apocalyptic: 5,
    norse: 5,
    mythic: 4,
    cyberpunk: 3,
    egyptian: 2,
  },
  destroy_with_magic: {
    magic: 5,
    cthulhu: 4,
    mythic: 3,
    egyptian: 3,
    dreams: 2,
  },
  defend_and_negotiate: {
    celestial: 4,
    mystic: 4,
    atlantis: 4,
    steampunk: 4,
    science: 3,
  },
  flee_and_scheme: {
    shadow: 5,
    dreams: 4,
    cyberpunk: 4,
    science: 3,
    cthulhu: 3,
    steampunk: 2,
  },
};

const ALL_SEEDS_PRIORITY: readonly LegacySeedId[] = [
  'shadow',
  'celestial',
  'cyberpunk',
  'science',
  'magic',
  'cthulhu',
  'norse',
  'egyptian',
  'atlantis',
  'steampunk',
  'apocalyptic',
  'mystic',
  'mythic',
  'dreams',
];

const ARCHETYPE_TO_NEW_SEED: Record<LegacySeedId, ConcreteSeedId> = {
  science: 'seed_1',
  magic: 'seed_12',
  mythic: 'seed_13',
  norse: 'seed_21',
  egyptian: 'seed_24',
  atlantis: 'seed_27',
  cthulhu: 'seed_32',
  celestial: 'seed_41',
  dreams: 'seed_42',
  mystic: 'seed_58',
  cyberpunk: 'seed_61',
  steampunk: 'seed_62',
  apocalyptic: 'seed_91',
  shadow: 'seed_93',
};

const EXACT_DESTINY_OVERRIDES: Partial<Record<string, LegacySeedId>> = {
  'conquer_galaxy|ruthless_attack|technology': 'apocalyptic',
  'conquer_galaxy|flee_and_scheme|technology': 'cyberpunk',
  'conquer_galaxy|defend_and_negotiate|technology': 'cyberpunk',
  'conquer_galaxy|destroy_with_magic|technology': 'cyberpunk',
  'absolute_knowledge|defend_and_negotiate|technology': 'science',
  'absolute_knowledge|flee_and_scheme|technology': 'science',
  'peace_and_balance|defend_and_negotiate|technology': 'steampunk',
  'peace_and_balance|flee_and_scheme|technology': 'steampunk',
  'heaven_and_hell|ruthless_attack|technology': 'apocalyptic',
  'heaven_and_hell|defend_and_negotiate|faith_and_light': 'celestial',
  'conquer_galaxy|defend_and_negotiate|faith_and_light': 'egyptian',
  'absolute_knowledge|destroy_with_magic|faith_and_light': 'egyptian',
  'conquer_galaxy|ruthless_attack|faith_and_light': 'norse',
  'heaven_and_hell|ruthless_attack|faith_and_light': 'mythic',
  'peace_and_balance|defend_and_negotiate|faith_and_light': 'mystic',
  'absolute_knowledge|destroy_with_magic|magic': 'magic',
  'peace_and_balance|defend_and_negotiate|magic': 'atlantis',
  'peace_and_balance|flee_and_scheme|magic': 'dreams',
  'heaven_and_hell|ruthless_attack|magic': 'mythic',
  'conquer_galaxy|ruthless_attack|magic': 'norse',
  'absolute_knowledge|flee_and_scheme|spirit_pact': 'cthulhu',
  'absolute_knowledge|destroy_with_magic|spirit_pact': 'cthulhu',
  'conquer_galaxy|flee_and_scheme|spirit_pact': 'shadow',
  'heaven_and_hell|flee_and_scheme|spirit_pact': 'shadow',
  'peace_and_balance|flee_and_scheme|spirit_pact': 'dreams',
  'conquer_galaxy|ruthless_attack|spirit_pact': 'apocalyptic',
};

export function determineSeedByDestiny(
  answers: DestinyAnswers,
  race?: PlanetRace,
): ConcreteSeedId {
  const comboKey = `${answers.goal}|${answers.enemyResponse}|${answers.powerSource}`;
  const override = EXACT_DESTINY_OVERRIDES[comboKey];
  if (override) {
    return ARCHETYPE_TO_NEW_SEED[override];
  }

  const scores: Record<LegacySeedId, number> = {
    magic: 0,
    science: 0,
    mystic: 0,
    mythic: 0,
    steampunk: 0,
    cyberpunk: 0,
    norse: 0,
    egyptian: 0,
    cthulhu: 0,
    atlantis: 0,
    apocalyptic: 0,
    dreams: 0,
    celestial: 0,
    shadow: 0,
  };

  for (const seed of ALL_SEEDS_PRIORITY) {
    scores[seed] += SEED_POWER_WEIGHTS[answers.powerSource][seed] ?? 0;
    scores[seed] += SEED_GOAL_WEIGHTS[answers.goal][seed] ?? 0;
    scores[seed] += SEED_ENEMY_WEIGHTS[answers.enemyResponse][seed] ?? 0;
  }

  if (race === 'سایبورگ') scores.cyberpunk += 1;
  if (race === 'فرشته') scores.celestial += 1;
  if (race === 'روح') scores.shadow += 1;
  if (race === 'اژدها') scores.mythic += 1;
  if (race === 'لیزاردمن') scores.atlantis += 1;
  if (race === 'تایتان') scores.norse += 1;

  let bestSeed: LegacySeedId = 'magic';
  let bestScore = -1;
  for (const seed of ALL_SEEDS_PRIORITY) {
    if (scores[seed] > bestScore) {
      bestScore = scores[seed];
      bestSeed = seed;
    }
  }

  return ARCHETYPE_TO_NEW_SEED[bestSeed];
}

export function buildDestinySummary(
  answers: DestinyAnswers,
  race: PlanetRace,
  seedTitle: string,
): string {
  const goalLabel =
    CREATION_GOAL_QUESTION.choices.find((c) => c.value === answers.goal)?.label ?? '';
  const enemyLabel =
    ENEMY_RESPONSE_QUESTION.choices.find((c) => c.value === answers.enemyResponse)?.label ?? '';
  const powerLabel =
    POWER_SOURCE_QUESTION.choices.find((c) => c.value === answers.powerSource)?.label ?? '';

  return `تبار «${race}» با آرمان «${goalLabel}»، در نبردها با «${enemyLabel}» و با اتکا به نیروی «${powerLabel}»، قانون کیهانی «${seedTitle}» را برای این جهان برگزید.`;
}
