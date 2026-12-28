import type { DeceasedSoulRecord } from './creatureLifecycleEngine';

export interface CemeteryEpitaphRecord {
  soulId: string;
  nameFa: string;
  occupationFa: string;
  battlesFought: number;
  notableDeedFa: string;
  relicNameFa: string;
  relicBonusFa: string;
  battleMemoryXpBonusPct: number;
}

export interface BattleMemoryUnlockResult {
  unlocked: boolean;
  soulId: string;
  battleMemoryXpBonusPct: number;
  confirmationFa: string;
  nextUnlockedSoulIds: string[];
}

export interface NightRestlessSpiritEvent {
  isActive: boolean;
  restlessCount: number;
  titleFa: string;
  descriptionFa: string;
  calmButtonLabelFa: string;
  calmedFeedbackFa: string;
  soulEssenceBonus: number;
}

const OCCUPATIONS_BY_CAUSE_FA: Readonly<Record<string, readonly string[]>> = {
  combat: [
    'فرمانده گارد مرزی',
    'سردار سپرهای طلایی',
    'نگهبان دروازه ستارگان',
    'شوالیه پیشگام نبرد',
  ],
  old_age: [
    'حکیم تالار نیاکان',
    'استاد سنگ‌تراش معبد',
    'ستاره‌شناس رصدخانه کهن',
    'معمار برج‌های سپیده‌دم',
  ],
  seasonal_illness: [
    'شفاگر گیاهان دارویی',
    'نگهبان فانوس‌های شبانه',
    'کاتب سالنامه‌های شهر',
  ],
  starvation: [
    'کشاورز دشت‌های باران',
    'دیده‌بان انبارهای غله',
    'پیشاهنگ کاروان‌های آذوقه',
  ],
};

const NOTABLE_DEEDS_FA: readonly string[] = [
  'دفاع بی‌امان از حصار شهر در برابر یورش سایه‌ها و حفظ جان شهروندان',
  'آموزش فنون رزمی و حکمت کهن به سه نسل از جوانان و نگهبانان شهر',
  'بنای ستون‌های سنگی نیاکان و ثبت قوانین نخستین در تالار شهر',
  'فرماندهی خط مقدم در نبردهای سرنوشت‌ساز و بازگرداندن پرچم پیروزی',
  'نگهبانی از فانوس‌های روح در شب‌های طوفانی و هدایت کاروان‌های گمشده',
  'کشف رگه‌های بلورین مانا و تقویت سپر دفاعی قلمرو در دوران بحران',
];

const HERO_RELICS: readonly { nameFa: string; bonusFa: string }[] = [
  {
    nameFa: 'تیغه شکسته سپیده‌دم',
    bonusFa: '+۱۲٪ قدرت حمله قهرمانان نسل بعد',
  },
  {
    nameFa: 'منشور خرد نیاکان',
    bonusFa: '+۱۵٪ سرعت کسب تجربه و دانش رزمی',
  },
  {
    nameFa: 'سپر بلورین نگهبان',
    bonusFa: '+۱۰٪ استقامت و دفاع خط مقدم',
  },
  {
    nameFa: 'فانوس ابدی ارواح',
    bonusFa: '+۸٪ روحیه شهر و پایداری روحی در نبرد',
  },
  {
    nameFa: 'حرز ستاره‌شناس کهن',
    bonusFa: '+۱۴٪ هم‌افزایی مانا و مهارت‌های ویژه',
  },
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function safeFinite(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  const v = safeFinite(value, min);
  return Math.min(max, Math.max(min, v));
}

/**
 * Builds a deterministic, rich Persian epitaph & hero relic summary for any deceased soul record.
 */
export function buildCemeteryEpitaphRecord(
  record: DeceasedSoulRecord,
): CemeteryEpitaphRecord {
  const safeId = (record?.id || 'ancient-soul').trim() || 'ancient-soul';
  const safeName = (record?.nameFa || 'روح نیاکان').trim() || 'روح نیاکان';
  const cause = record?.cause || 'old_age';
  const ageYears = Math.max(18, Math.floor(safeFinite(record?.ageYears, 75)));
  const skillPct = clamp(record?.inheritedSkillPct ?? 10, 2, 35);

  const h = hashString(`${safeId}:${safeName}:${cause}:${ageYears}`);
  const occupationPool =
    OCCUPATIONS_BY_CAUSE_FA[cause] ?? OCCUPATIONS_BY_CAUSE_FA.old_age;
  const occupationFa = occupationPool[h % occupationPool.length];

  const baseBattles =
    cause === 'combat'
      ? 14 + (h % 29)
      : Math.max(2, Math.floor(ageYears / 14) + (h % 9));
  const battlesFought = clamp(baseBattles, 1, 99);

  const notableDeedFa = NOTABLE_DEEDS_FA[(h >>> 4) % NOTABLE_DEEDS_FA.length];
  const relic = HERO_RELICS[(h >>> 8) % HERO_RELICS.length];

  const battleMemoryXpBonusPct = Math.round(
    clamp(8 + skillPct * 0.85 + (cause === 'combat' ? 6 : 2), 10, 35),
  );

  return {
    soulId: safeId,
    nameFa: safeName,
    occupationFa,
    battlesFought,
    notableDeedFa,
    relicNameFa: relic.nameFa,
    relicBonusFa: relic.bonusFa,
    battleMemoryXpBonusPct,
  };
}

/**
 * Unlocks a deceased hero's battle memory XP bonus for training the next generation.
 */
export function unlockBattleMemoryForNextGen(
  recordOrEpitaph: DeceasedSoulRecord | CemeteryEpitaphRecord,
  alreadyUnlockedIds: readonly string[] = [],
): BattleMemoryUnlockResult {
  const epitaph =
    'relicNameFa' in recordOrEpitaph
      ? recordOrEpitaph
      : buildCemeteryEpitaphRecord(recordOrEpitaph);

  const unlockedSet = new Set(
    Array.isArray(alreadyUnlockedIds) ? alreadyUnlockedIds.filter(Boolean) : [],
  );
  const alreadyUnlocked = unlockedSet.has(epitaph.soulId);
  unlockedSet.add(epitaph.soulId);

  const bonusPct = Math.round(clamp(epitaph.battleMemoryXpBonusPct, 5, 50));

  return {
    unlocked: !alreadyUnlocked,
    soulId: epitaph.soulId,
    battleMemoryXpBonusPct: bonusPct,
    confirmationFa: `✓ خاطره نبرد به نسل جدید منتقل شد (+${bonusPct.toLocaleString('fa-IR')}% XP)`,
    nextUnlockedSoulIds: Array.from(unlockedSet),
  };
}

/**
 * Evaluates whether the nocturnal restless spirits event is active in the cemetery courtyard.
 */
export function evaluateNightRestlessSpiritEvent(params: {
  deceasedRecords?: readonly DeceasedSoulRecord[];
  purifiedSoulIds?: readonly string[];
  isCalmed?: boolean;
  isNight?: boolean;
}): NightRestlessSpiritEvent {
  const isCalmed = Boolean(params?.isCalmed);
  const isNight = params?.isNight ?? true;
  const records = Array.isArray(params?.deceasedRecords) ? params.deceasedRecords : [];
  const purifiedSet = new Set(
    Array.isArray(params?.purifiedSoulIds) ? params.purifiedSoulIds : [],
  );

  const unpurifiedCount = records.filter(
    (rec) => rec && rec.id && !purifiedSet.has(rec.id),
  ).length;

  const restlessCount = Math.max(1, unpurifiedCount || Math.min(3, Math.max(1, records.length || 2)));
  const soulEssenceBonus = Math.min(25, 5 + restlessCount * 3);
  const isActive = Boolean(isNight) && !isCalmed;

  return {
    isActive,
    restlessCount,
    titleFa: '🌙 ارواح ناآرام شبانه',
    descriptionFa:
      unpurifiedCount > 0
        ? `${unpurifiedCount.toLocaleString('fa-IR')} روح تطهیرنشده در مهتاب آرامستان بی‌قرارند؛ با نیایش شبانه آرامش را بازگردانید.`
        : 'زمزمه ارواح نگهبان در مهتاب شبانه شنیده می‌شود؛ نیایش آرام‌سازی، برکت نیاکان را بیدار می‌کند.',
    calmButtonLabelFa: '🕯️ آرام‌سازی ارواح',
    calmedFeedbackFa: `✓ ارواح شبانه آرام گرفتند و برکت مهتاب بر آرامستان تابید (+${soulEssenceBonus.toLocaleString('fa-IR')} جوهر روح)`,
    soulEssenceBonus,
  };
}
