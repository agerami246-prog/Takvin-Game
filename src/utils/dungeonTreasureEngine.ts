import type { DungeonSpec } from '../data/planetLore';

export type DungeonChestRarity = 'common' | 'rare' | 'legendary';

export interface DungeonChestItemReward {
  id: string;
  name: string;
  icon: string;
  powerBonus: number;
  description: string;
  rarity: DungeonChestRarity;
}

export interface DungeonChestOutcome {
  rarity: DungeonChestRarity;
  rarityLabel: string;
  gold: number;
  diamonds: number;
  wisdom: number;
  items: DungeonChestItemReward[];
  totalHeroPowerBonus: number;
}

export interface DungeonFloorClearOutcome {
  ok: boolean;
  xpAwarded: number;
  goldGain: number;
  wisdomGain: number;
  error?: string;
}

interface ChestItemTemplate {
  id: string;
  name: string;
  icon: string;
  powerBonus: number;
  description: string;
}

const CHEST_RARITY_LABELS: Readonly<Record<DungeonChestRarity, string>> = {
  common: 'صندوقچه معمولی (خاکستری)',
  rare: 'صندوقچه کمیاب (آبی)',
  legendary: 'صندوقچه افسانه‌ای (طلایی)',
};

const RANDOM_CHEST_ITEMS_BY_RARITY: Record<DungeonChestRarity, readonly ChestItemTemplate[]> = {
  common: [
    {
      id: 'loot_iron_signet',
      name: 'نگین آهنی نگهبان',
      icon: '💍',
      powerBonus: 5,
      description: 'انگشتری جنگی که انسجام و قدرت ضربه قهرمانان را +۵ واحد افزایش می‌دهد.',
    },
    {
      id: 'loot_scout_scroll',
      name: 'طومار تاکتیک دشت',
      icon: '📜',
      powerBonus: 6,
      description: 'دست‌نوشته نبرد باستانی با +۶ قدرت دائمی برای تیم قهرمانان.',
    },
    {
      id: 'loot_ember_vial',
      name: 'شیشه اخگر نبرد',
      icon: '⚗️',
      powerBonus: 7,
      description: 'اکسیر فشرده شجاعت که قدرت قهرمانان را +۷ واحد بالا می‌برد.',
    },
  ],
  rare: [
    {
      id: 'loot_sapphire_blade',
      name: 'خنجر یاقوت کبود',
      icon: '🗡️',
      powerBonus: 12,
      description: 'تیغه درخشان کمیاب که قدرت تهاجمی تیم را +۱۲ واحد ارتقا می‌دهد.',
    },
    {
      id: 'loot_arcane_codex',
      name: 'کتابچه اسرار آرکین',
      icon: '📘',
      powerBonus: 14,
      description: 'متن جادویی کمیاب با +۱۴ قدرت دائمی و تقویت مهارت قهرمانان.',
    },
    {
      id: 'loot_aegis_crest',
      name: 'نشان سپر نقره‌ای',
      icon: '🛡️',
      powerBonus: 13,
      description: 'نشان کمیاب دژ که استحکام و قدرت قهرمانان را +۱۳ واحد افزایش می‌دهد.',
    },
  ],
  legendary: [
    {
      id: 'loot_solar_relic',
      name: 'تندیس خورشید زرین',
      icon: '🌟',
      powerBonus: 24,
      description: 'یادگار افسانه‌ای بسیار نایاب که +۲۴ قدرت دائمی به قهرمانان می‌بخشد.',
    },
    {
      id: 'loot_astral_crown',
      name: 'تاج ستارگان کهن',
      icon: '👑',
      powerBonus: 28,
      description: 'تاج شاهانه افسانه‌ای با +۲۸ قدرت رزمی برای کل تیم اعزامی.',
    },
    {
      id: 'loot_void_heart',
      name: 'قلب بلورین شکاف',
      icon: '💎',
      powerBonus: 26,
      description: 'گوهر افسانه‌ای شکاف کیهانی با +۲۶ قدرت دائمی برای قهرمانان.',
    },
  ],
};

/**
 * محاسبه درصد احتمال دریافت هر نوع صندوقچه بر اساس سطح پیشنهادی دانجن
 */
export function getDungeonChestRarityOdds(recommendedLevel: number): {
  common: number;
  rare: number;
  legendary: number;
} {
  const safeLevel = Number.isFinite(recommendedLevel) ? recommendedLevel : 1;
  const lv = Math.max(1, Math.min(10, Math.round(safeLevel)));
  const legendary = Math.min(48, Math.max(8, (lv - 1) * 7 + 5));
  const rare = Math.min(48, 28 + lv * 3);
  const common = Math.max(10, 100 - legendary - rare);
  const sum = common + rare + legendary;
  return {
    common: Math.round((common / sum) * 100),
    rare: Math.round((rare / sum) * 100),
    legendary: Math.max(
      1,
      100 - Math.round((common / sum) * 100) - Math.round((rare / sum) * 100),
    ),
  };
}

/**
 * قرعه‌کشی صندوقچه گنج و تولید تصادفی منابع (طلا، الماس، دانش) و آیتم‌ها بر اساس سطح دانجن
 */
export function rollDungeonTreasureChest(
  dungeon: DungeonSpec,
  isCleared = false,
): DungeonChestOutcome {
  const odds = getDungeonChestRarityOdds(dungeon.recommendedLevel);
  const roll = Math.random() * 100;
  const rarity: DungeonChestRarity =
    roll < odds.legendary
      ? 'legendary'
      : roll < odds.legendary + odds.rare
        ? 'rare'
        : 'common';

  const goldMultiplier =
    rarity === 'legendary'
      ? 1.85 + Math.random() * 0.45
      : rarity === 'rare'
        ? 1.3 + Math.random() * 0.3
        : 0.92 + Math.random() * 0.22;
  const diamondMultiplier =
    rarity === 'legendary'
      ? 1.8 + Math.random() * 0.55
      : rarity === 'rare'
        ? 1.32 + Math.random() * 0.32
        : 0.9 + Math.random() * 0.2;

  const repeatFactor = isCleared ? 0.85 : 1;
  const gold = Math.max(80, Math.round(dungeon.rewards.gold * goldMultiplier * repeatFactor));
  const diamonds = Math.max(
    6,
    Math.round(dungeon.rewards.diamonds * diamondMultiplier * repeatFactor),
  );

  const baseWisdom =
    rarity === 'legendary'
      ? 55 + dungeon.recommendedLevel * 20
      : rarity === 'rare'
        ? 32 + dungeon.recommendedLevel * 13
        : 18 + dungeon.recommendedLevel * 8;
  const wisdom = Math.round(baseWisdom + Math.random() * (dungeon.recommendedLevel * 5 + 10));

  const pool = RANDOM_CHEST_ITEMS_BY_RARITY[rarity];
  const randomTemplate = pool[Math.floor(Math.random() * pool.length)];
  const randomItem: DungeonChestItemReward = {
    id: `${randomTemplate.id}_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    name: randomTemplate.name,
    icon: randomTemplate.icon,
    powerBonus: randomTemplate.powerBonus + Math.floor(dungeon.recommendedLevel * 0.8),
    description: randomTemplate.description,
    rarity,
  };

  const items: DungeonChestItemReward[] = [];
  if (!isCleared) {
    items.push({
      id: dungeon.rewards.heroItem.id,
      name: dungeon.rewards.heroItem.name,
      icon: dungeon.rewards.heroItem.icon,
      powerBonus: dungeon.rewards.heroItem.powerBonus,
      description: dungeon.rewards.heroItem.description,
      rarity: rarity === 'common' ? 'rare' : rarity,
    });
  }
  if (rarity !== 'common' || isCleared) {
    items.push(randomItem);
  } else if (items.length === 0) {
    items.push(randomItem);
  }

  const totalHeroPowerBonus = items.reduce((sum, item) => sum + item.powerBonus, 0);

  return {
    rarity,
    rarityLabel: CHEST_RARITY_LABELS[rarity],
    gold,
    diamonds,
    wisdom,
    items,
    totalHeroPowerBonus,
  };
}
