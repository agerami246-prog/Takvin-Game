export type ShopItemCategory = 'elixir' | 'weapon' | 'mana_stone';

export type ShopItemRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface MarketShopItem {
  id: string;
  nameFa: string;
  category: ShopItemCategory;
  rarity: ShopItemRarity;
  shortEffectFa: string;
  goldCost: number;
  manaStoneCost?: number;
  attackBonus?: number;
  defenseBonus?: number;
  hpRestorePct?: number;
  energyRestore?: number;
  speedBonusPct?: number;
}

export interface ActiveElixirBuff {
  itemId: string;
  nameFa: string;
  attackBonus: number;
  speedBonusPct: number;
  expiresGameDay: number;
}

export interface PlayerShopInventory {
  ownedItemCounts: Record<string, number>;
  equippedWeaponId: string | null;
  manaStones: number;
  activeElixirBuffs: Array<ActiveElixirBuff>;
}

const BASE_MARKET_CATALOG: readonly MarketShopItem[] = [
  // Elixirs
  {
    id: 'elixir_life_revival',
    nameFa: 'اکسیر احیای جان',
    category: 'elixir',
    rarity: 'common',
    shortEffectFa: 'بازیابی ۳۵٪ سلامت و ۲۰ انرژی',
    goldCost: 45,
    hpRestorePct: 35,
    energyRestore: 20,
  },
  {
    id: 'elixir_battle_fury',
    nameFa: 'اکسیر خشم نبرد',
    category: 'elixir',
    rarity: 'rare',
    shortEffectFa: '+۱۸ قدرت حمله برای ۳ روز',
    goldCost: 90,
    attackBonus: 18,
    energyRestore: 10,
  },
  {
    id: 'elixir_wind_speed',
    nameFa: 'اکسیر سرعت باد',
    category: 'elixir',
    rarity: 'rare',
    shortEffectFa: '+۲۰٪ سرعت حرکت و نبرد برای ۳ روز',
    goldCost: 85,
    speedBonusPct: 20,
    energyRestore: 15,
  },
  {
    id: 'elixir_mana_focus',
    nameFa: 'اکسیر تمرکز مانا',
    category: 'elixir',
    rarity: 'epic',
    shortEffectFa: 'بازیابی ۶۰ انرژی و +۱۲ حمله برای ۳ روز',
    goldCost: 140,
    manaStoneCost: 1,
    attackBonus: 12,
    energyRestore: 60,
    speedBonusPct: 10,
  },

  // Weapons
  {
    id: 'weapon_steel_sword',
    nameFa: 'شمشیر فولادی',
    category: 'weapon',
    rarity: 'common',
    shortEffectFa: '+۱۵ قدرت حمله و +۵ دفاع',
    goldCost: 120,
    attackBonus: 15,
    defenseBonus: 5,
  },
  {
    id: 'weapon_lightning_spear',
    nameFa: 'نیزه آذرخش',
    category: 'weapon',
    rarity: 'rare',
    shortEffectFa: '+۲۸ قدرت حمله و +۱۲٪ سرعت',
    goldCost: 260,
    manaStoneCost: 1,
    attackBonus: 28,
    defenseBonus: 8,
    speedBonusPct: 12,
  },
  {
    id: 'weapon_obsidian_blade',
    nameFa: 'تیغه ابسیدین',
    category: 'weapon',
    rarity: 'epic',
    shortEffectFa: '+۴۵ قدرت حمله و +۱۵ دفاع',
    goldCost: 520,
    manaStoneCost: 3,
    attackBonus: 45,
    defenseBonus: 15,
    speedBonusPct: 8,
  },
  {
    id: 'weapon_cosmic_dao_sword',
    nameFa: 'شمشیر دائوی کیهانی',
    category: 'weapon',
    rarity: 'legendary',
    shortEffectFa: '+۸۰ قدرت حمله، +۳۰ دفاع و +۲۰٪ سرعت',
    goldCost: 1100,
    manaStoneCost: 6,
    attackBonus: 80,
    defenseBonus: 30,
    speedBonusPct: 20,
  },

  // Mana Stones
  {
    id: 'mana_stone_raw',
    nameFa: 'سنگ مانا خام',
    category: 'mana_stone',
    rarity: 'common',
    shortEffectFa: '+۱ سنگ مانا برای ارتقا و خرید سلاح‌های نادر',
    goldCost: 75,
    energyRestore: 10,
  },
  {
    id: 'mana_crystal_pure',
    nameFa: 'کریستال مانا خالص',
    category: 'mana_stone',
    rarity: 'epic',
    shortEffectFa: '+۳ سنگ مانا خالص و بازیابی ۲۵ انرژی',
    goldCost: 210,
    energyRestore: 25,
  },
];

function safeInt(value: unknown, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? Math.floor(num) : fallback;
}

function hashCitySeed(cityId: string): number {
  const clean = typeof cityId === 'string' && cityId.length > 0 ? cityId : 'city_0';
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash >>> 0);
}

/**
 * 1. Guarantees EVERY city across the 50-city world has `hasMarket: true`
 * and `marketLevel >= 1` without mutating existing city objects.
 */
export function ensureMarketInAllCities<
  T extends { id: string; hasMarket?: boolean; marketLevel?: number }
>(cities: readonly T[]): T[] {
  if (!Array.isArray(cities)) return [];
  return cities.map((city, idx) => {
    const rawLevel = safeInt(city?.marketLevel, 0);
    const derivedLevel = rawLevel >= 1 ? rawLevel : ( hashCitySeed(city?.id || `c_${idx}`) % 4 ) + 1;
    return {
      ...city,
      hasMarket: true,
      marketLevel: Math.max(1, derivedLevel),
    };
  });
}

/**
 * 2. Returns a rich, balanced Persian catalog of Elixirs, Weapons, and Mana Stones,
 * deterministically scaling regional discounts and availability by `cityId` and `cityLevel`.
 */
export function getCityMarketCatalog(
  cityId: string,
  cityLevel: number
): readonly MarketShopItem[] {
  const safeLevel = Math.max(1, Math.min(10, safeInt(cityLevel, 1)));
  const seed = hashCitySeed(cityId);

  // Regional discount multiplier between 0.85 and 1.12 based on city seed & level
  const regionalOffset = ((seed % 19) - 9) * 0.01; // -0.09 .. +0.09
  const levelDiscount = Math.min(0.12, (safeLevel - 1) * 0.025);
  const priceMultiplier = Math.max(0.78, Math.min(1.15, 1 + regionalOffset - levelDiscount));

  return BASE_MARKET_CATALOG.filter((item) => {
    if (item.rarity === 'common' || item.rarity === 'rare') return true;
    if (item.rarity === 'epic') return safeLevel >= 2 || seed % 2 === 0;
    if (item.rarity === 'legendary') return safeLevel >= 3 || seed % 3 === 0;
    return true;
  }).map((item, idx) => {
    const itemVariance = (((seed >> (idx % 8)) & 7) - 3) * 0.01;
    const rawGold = Math.round(item.goldCost * (priceMultiplier + itemVariance));
    const finalGold = Math.max(10, safeInt(rawGold, item.goldCost));
    return {
      ...item,
      goldCost: finalGold,
    };
  });
}

/**
 * 3. Creates a fresh default player shop inventory.
 */
export function createDefaultShopInventory(): PlayerShopInventory {
  return {
    ownedItemCounts: {
      elixir_life_revival: 1,
    },
    equippedWeaponId: null,
    manaStones: 2,
    activeElixirBuffs: [],
  };
}

/**
 * 4. Pure purchase helper: validates gold and mana stone costs, deducts currency,
 * and increments owned item count (or grants mana stones directly for mana_stone category).
 */
export function purchaseShopItem(
  inventory: PlayerShopInventory,
  item: MarketShopItem,
  currentGold: number
): {
  ok: boolean;
  nextInventory: PlayerShopInventory;
  nextGold: number;
  messageFa: string;
} {
  const safeInventory = inventory ?? createDefaultShopInventory();
  const safeGold = Math.max(0, safeInt(currentGold, 0));
  const goldCost = Math.max(0, safeInt(item?.goldCost, 0));
  const manaCost = Math.max(0, safeInt(item?.manaStoneCost, 0));
  const currentManaStones = Math.max(0, safeInt(safeInventory.manaStones, 0));

  if (!item || !item.id) {
    return {
      ok: false,
      nextInventory: safeInventory,
      nextGold: safeGold,
      messageFa: 'کالای انتخاب‌شده معتبر نیست.',
    };
  }

  if (safeGold < goldCost) {
    return {
      ok: false,
      nextInventory: safeInventory,
      nextGold: safeGold,
      messageFa: `سکه طلای کافی ندارید (نیاز: ${goldCost} طلا).`,
    };
  }

  if (currentManaStones < manaCost) {
    return {
      ok: false,
      nextInventory: safeInventory,
      nextGold: safeGold,
      messageFa: `سنگ مانا کافی ندارید (نیاز: ${manaCost} سنگ مانا).`,
    };
  }

  const nextGold = safeGold - goldCost;
  const prevCount = Math.max(0, safeInt(safeInventory.ownedItemCounts?.[item.id], 0));

  if (item.category === 'mana_stone') {
    const manaGain = item.id === 'mana_crystal_pure' ? 3 : 1;
    const nextMana = currentManaStones - manaCost + manaGain;
    return {
      ok: true,
      nextGold,
      nextInventory: {
        ...safeInventory,
        manaStones: nextMana,
        ownedItemCounts: {
          ...safeInventory.ownedItemCounts,
          [item.id]: prevCount + 1,
        },
      },
      messageFa: `«${item.nameFa}» خریداری شد (+${manaGain} سنگ مانا).`,
    };
  }

  const nextOwnedCounts = {
    ...safeInventory.ownedItemCounts,
    [item.id]: prevCount + 1,
  };

  const autoEquipWeapon =
    item.category === 'weapon' && !safeInventory.equippedWeaponId
      ? item.id
      : safeInventory.equippedWeaponId;

  return {
    ok: true,
    nextGold,
    nextInventory: {
      ...safeInventory,
      manaStones: currentManaStones - manaCost,
      ownedItemCounts: nextOwnedCounts,
      equippedWeaponId: autoEquipWeapon,
    },
    messageFa: `«${item.nameFa}» با موفقیت خریداری شد.`,
  };
}

/**
 * 5. Pure use/equip helper: consumes 1 elixir (adding active buff & returning energyGain)
 * or equips an owned weapon.
 */
export function useElixirOrEquipWeapon(
  inventory: PlayerShopInventory,
  item: MarketShopItem,
  currentGameDay: number
): {
  ok: boolean;
  nextInventory: PlayerShopInventory;
  energyGain: number;
  messageFa: string;
} {
  const safeInventory = inventory ?? createDefaultShopInventory();
  const safeDay = Math.max(1, safeInt(currentGameDay, 1));

  if (!item || !item.id) {
    return {
      ok: false,
      nextInventory: safeInventory,
      energyGain: 0,
      messageFa: 'آیتم نامعتبر است.',
    };
  }

  const currentCount = Math.max(0, safeInt(safeInventory.ownedItemCounts?.[item.id], 0));
  if (currentCount <= 0) {
    return {
      ok: false,
      nextInventory: safeInventory,
      energyGain: 0,
      messageFa: `شما «${item.nameFa}» را در کوله‌پشتی ندارید.`,
    };
  }

  if (item.category === 'weapon') {
    const isAlreadyEquipped = safeInventory.equippedWeaponId === item.id;
    return {
      ok: true,
      nextInventory: {
        ...safeInventory,
        equippedWeaponId: isAlreadyEquipped ? null : item.id,
      },
      energyGain: 0,
      messageFa: isAlreadyEquipped
        ? `سلاح «${item.nameFa}» از دست خارج شد.`
        : `سلاح «${item.nameFa}» تجهیز شد.`,
    };
  }

  // Consume 1 elixir or mana stone item
  const nextCounts = { ...safeInventory.ownedItemCounts };
  if (currentCount <= 1) {
    delete nextCounts[item.id];
  } else {
    nextCounts[item.id] = currentCount - 1;
  }

  const energyGain = Math.max(0, safeInt(item.energyRestore, 0));
  const atkBonus = Math.max(0, safeInt(item.attackBonus, 0));
  const spdBonus = Math.max(0, safeInt(item.speedBonusPct, 0));

  const activeBuffs = (safeInventory.activeElixirBuffs ?? []).filter(
    (b) => safeInt(b.expiresGameDay, 0) >= safeDay && b.itemId !== item.id
  );

  if (atkBonus > 0 || spdBonus > 0) {
    activeBuffs.push({
      itemId: item.id,
      nameFa: item.nameFa,
      attackBonus: atkBonus,
      speedBonusPct: spdBonus,
      expiresGameDay: safeDay + 3,
    });
  }

  return {
    ok: true,
    nextInventory: {
      ...safeInventory,
      ownedItemCounts: nextCounts,
      activeElixirBuffs: activeBuffs,
    },
    energyGain,
    messageFa: `«${item.nameFa}» مصرف شد${energyGain > 0 ? ` (+${energyGain} انرژی)` : ''}.`,
  };
}

// ---------------------------------------------------------------------------
// Anti-Soft-Lock Safe Mana Stone Exchange (Dungeon remains ~3x faster & better)
// ---------------------------------------------------------------------------

export interface ManaStoneSafeExchangeState {
  lastExchangeAtMs: number;
  exchangesToday: number;
  dayStamp: string;
}

export const MANA_STONE_SAFE_EXCHANGE_CONFIG = Object.freeze({
  goldCostPerStone: 95,
  stonesGranted: 1,
  cooldownMs: 20 * 60 * 1000, // 20 minutes per safe market exchange
  dailyCap: 3, // Max 3 safe stones per day from market/hunter guild
  dungeonSpeedMultiplierAdvantage: 3, // Dungeon yields ~3x faster/cheaper mana stones
});

export interface ManaStoneSafeExchangeEvaluation {
  readonly canExchange: boolean;
  readonly goldCost: number;
  readonly stonesGranted: number;
  readonly remainingDailyCap: number;
  readonly cooldownRemainingMs: number;
  readonly reasonFa: string;
}

export function createDefaultManaStoneExchangeState(dayStamp = 'day_1'): ManaStoneSafeExchangeState {
  return {
    lastExchangeAtMs: 0,
    exchangesToday: 0,
    dayStamp: typeof dayStamp === 'string' && dayStamp.trim().length > 0 ? dayStamp.trim() : 'day_1',
  };
}

export function formatManaStoneExchangeDayStamp(nowMs: number): string {
  const safeNow = Number.isFinite(nowMs) && nowMs > 0 ? nowMs : 0;
  const d = new Date(safeNow);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function evaluateManaStoneSafeExchange(
  currentGold: number,
  state: ManaStoneSafeExchangeState | null | undefined,
  nowMs: number,
  dayStampOverride?: string,
): ManaStoneSafeExchangeEvaluation {
  const safeGold = Math.max(0, safeInt(currentGold, 0));
  const safeNow = Number.isFinite(nowMs) && nowMs >= 0 ? nowMs : 0;
  const activeDay =
    typeof dayStampOverride === 'string' && dayStampOverride.trim().length > 0
      ? dayStampOverride.trim()
      : formatManaStoneExchangeDayStamp(safeNow);

  const prevLastAt =
    state && typeof state.lastExchangeAtMs === 'number' && Number.isFinite(state.lastExchangeAtMs)
      ? Math.max(0, state.lastExchangeAtMs)
      : 0;
  const sameDay = Boolean(state && state.dayStamp === activeDay);
  const usedToday = sameDay ? Math.max(0, safeInt(state?.exchangesToday, 0)) : 0;
  const remainingDailyCap = Math.max(0, MANA_STONE_SAFE_EXCHANGE_CONFIG.dailyCap - usedToday);
  const elapsedMs = prevLastAt > 0 && safeNow >= prevLastAt ? safeNow - prevLastAt : MANA_STONE_SAFE_EXCHANGE_CONFIG.cooldownMs;
  const cooldownRemainingMs =
    prevLastAt > 0 && safeNow >= prevLastAt
      ? Math.max(0, MANA_STONE_SAFE_EXCHANGE_CONFIG.cooldownMs - elapsedMs)
      : 0;

  if (remainingDailyCap <= 0) {
    return {
      canExchange: false,
      goldCost: MANA_STONE_SAFE_EXCHANGE_CONFIG.goldCostPerStone,
      stonesGranted: MANA_STONE_SAFE_EXCHANGE_CONFIG.stonesGranted,
      remainingDailyCap: 0,
      cooldownRemainingMs,
      reasonFa: 'سقف روزانه مبادله امن تکمیل شده است؛ سریع‌ترین راه همچنان شکست هیولاهای دانجن است.',
    };
  }

  if (cooldownRemainingMs > 0) {
    const minsLeft = Math.max(1, Math.ceil(cooldownRemainingMs / 60000));
    return {
      canExchange: false,
      goldCost: MANA_STONE_SAFE_EXCHANGE_CONFIG.goldCostPerStone,
      stonesGranted: MANA_STONE_SAFE_EXCHANGE_CONFIG.stonesGranted,
      remainingDailyCap,
      cooldownRemainingMs,
      reasonFa: `زمان انتظار باقی‌مانده: ${minsLeft} دقیقه · راه سریع‌تر: دانجن`,
    };
  }

  if (safeGold < MANA_STONE_SAFE_EXCHANGE_CONFIG.goldCostPerStone) {
    return {
      canExchange: false,
      goldCost: MANA_STONE_SAFE_EXCHANGE_CONFIG.goldCostPerStone,
      stonesGranted: MANA_STONE_SAFE_EXCHANGE_CONFIG.stonesGranted,
      remainingDailyCap,
      cooldownRemainingMs: 0,
      reasonFa: `به ${MANA_STONE_SAFE_EXCHANGE_CONFIG.goldCostPerStone} طلا نیاز دارید (دانجن ۳ برابر به‌صرفه‌تر است).`,
    };
  }

  return {
    canExchange: true,
    goldCost: MANA_STONE_SAFE_EXCHANGE_CONFIG.goldCostPerStone,
    stonesGranted: MANA_STONE_SAFE_EXCHANGE_CONFIG.stonesGranted,
    remainingDailyCap,
    cooldownRemainingMs: 0,
    reasonFa: 'مبادله امن آماده است (دانجن ۳ برابر سریع‌تر و پرسودتر می‌ماند).',
  };
}

export function executeManaStoneSafeExchange(
  inventory: PlayerShopInventory,
  currentGold: number,
  state: ManaStoneSafeExchangeState | null | undefined,
  nowMs: number,
  dayStampOverride?: string,
): {
  ok: boolean;
  nextInventory: PlayerShopInventory;
  nextGold: number;
  nextState: ManaStoneSafeExchangeState;
  messageFa: string;
} {
  const safeInventory = inventory ?? createDefaultShopInventory();
  const safeGold = Math.max(0, safeInt(currentGold, 0));
  const safeNow = Number.isFinite(nowMs) && nowMs >= 0 ? nowMs : 0;
  const activeDay =
    typeof dayStampOverride === 'string' && dayStampOverride.trim().length > 0
      ? dayStampOverride.trim()
      : formatManaStoneExchangeDayStamp(safeNow);
  const evaluation = evaluateManaStoneSafeExchange(safeGold, state, safeNow, activeDay);
  const prevState =
    state && state.dayStamp === activeDay
      ? {
          lastExchangeAtMs: Math.max(0, safeInt(state.lastExchangeAtMs, 0)),
          exchangesToday: Math.max(0, safeInt(state.exchangesToday, 0)),
          dayStamp: activeDay,
        }
      : createDefaultManaStoneExchangeState(activeDay);

  if (!evaluation.canExchange) {
    return {
      ok: false,
      nextInventory: safeInventory,
      nextGold: safeGold,
      nextState: prevState,
      messageFa: evaluation.reasonFa,
    };
  }

  const nextManaStones =
    Math.max(0, safeInt(safeInventory.manaStones, 0)) + evaluation.stonesGranted;

  return {
    ok: true,
    nextGold: safeGold - evaluation.goldCost,
    nextInventory: {
      ...safeInventory,
      manaStones: nextManaStones,
    },
    nextState: {
      lastExchangeAtMs: safeNow,
      exchangesToday: prevState.exchangesToday + 1,
      dayStamp: activeDay,
    },
    messageFa: `مبادله امن انجام شد (+${evaluation.stonesGranted} سنگ مانا). راه سریع‌تر همچنان دانجن است.`,
  };
}

export function getManaStoneExchangeStorageKey(saveId: string): string {
  const clean = typeof saveId === 'string' && saveId.trim().length > 0 ? saveId.trim() : 'default';
  return `takvin_mana_safe_exchange_${clean}`;
}

export function loadManaStoneExchangeState(saveId: string, nowMs = Date.now()): ManaStoneSafeExchangeState {
  const today = formatManaStoneExchangeDayStamp(nowMs);
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultManaStoneExchangeState(today);
    }
    const raw = window.localStorage.getItem(getManaStoneExchangeStorageKey(saveId));
    if (!raw) return createDefaultManaStoneExchangeState(today);
    const parsed = JSON.parse(raw) as Partial<ManaStoneSafeExchangeState>;
    if (!parsed || typeof parsed !== 'object') {
      return createDefaultManaStoneExchangeState(today);
    }
    if (parsed.dayStamp !== today) {
      return {
        lastExchangeAtMs:
          typeof parsed.lastExchangeAtMs === 'number' && Number.isFinite(parsed.lastExchangeAtMs)
            ? Math.max(0, parsed.lastExchangeAtMs)
            : 0,
        exchangesToday: 0,
        dayStamp: today,
      };
    }
    return {
      lastExchangeAtMs:
        typeof parsed.lastExchangeAtMs === 'number' && Number.isFinite(parsed.lastExchangeAtMs)
          ? Math.max(0, parsed.lastExchangeAtMs)
          : 0,
      exchangesToday:
        typeof parsed.exchangesToday === 'number' && Number.isFinite(parsed.exchangesToday)
          ? Math.max(0, Math.floor(parsed.exchangesToday))
          : 0,
      dayStamp: today,
    };
  } catch {
    return createDefaultManaStoneExchangeState(today);
  }
}

export function saveManaStoneExchangeState(saveId: string, state: ManaStoneSafeExchangeState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(getManaStoneExchangeStorageKey(saveId), JSON.stringify(state));
  } catch {
    // Ignore storage quota/access errors
  }
}
