export type LootRarity = 'common' | 'rare' | 'epic' | 'legendary';

export type DungeonRoomLootType = 'combat' | 'boss' | 'secret_boss';

export interface DungeonLootItem {
  itemId: string;
  kind: 'weapon' | 'elixir' | 'mana_stone';
  nameFa: string;
  rarity: LootRarity;
  quantity: number;
  powerOrValue: number;
}

export interface SecretBossDropResult {
  bossId: string;
  bossNameFa: string;
  roomType: DungeonRoomLootType;
  rumorBonusApplied: boolean;
  goldGained: number;
  manaStonesGained: number;
  items: readonly DungeonLootItem[];
  summaryFa: string;
}

interface LootTemplate {
  itemId: string;
  kind: 'weapon' | 'elixir' | 'mana_stone';
  nameFa: string;
  rarity: LootRarity;
  basePowerOrValue: number;
}

interface BossIdentity {
  bossId: string;
  bossNameFa: string;
}

const SECRET_BOSSES: readonly BossIdentity[] = [
  { bossId: 'secret_coral_golem', bossNameFa: 'گولم مرجانی اعماق' },
  { bossId: 'secret_ash_phoenix', bossNameFa: 'ققنوس خاکسترپوش' },
  { bossId: 'secret_nameless_knight', bossNameFa: 'شوالیه بی‌نام سایه' },
  { bossId: 'secret_obsidian_warden', bossNameFa: 'نگهبان شکاف ابسیدین' },
  { bossId: 'secret_frost_dragon', bossNameFa: 'اژدهای بلورین یخبندان' },
  { bossId: 'secret_cosmic_oracle', bossNameFa: 'طالع‌بین تاریکی کیهانی' },
];

const REGULAR_BOSSES: readonly BossIdentity[] = [
  { bossId: 'boss_iron_sentinel', bossNameFa: 'نگهبان آهنین دالان' },
  { bossId: 'boss_crypt_warlord', bossNameFa: 'جنگ‌سالار سرداب' },
  { bossId: 'boss_flame_warden', bossNameFa: 'سردار شعله کهن' },
  { bossId: 'boss_abyss_stalker', bossNameFa: 'شکارچی مغاک' },
];

const COMBAT_ENCOUNTERS: readonly BossIdentity[] = [
  { bossId: 'combat_patrol_guard', bossNameFa: 'گشت‌زن سیاه‌چال' },
  { bossId: 'combat_shadow_raider', bossNameFa: 'مهاجم سایه' },
  { bossId: 'combat_stone_sentinel', bossNameFa: 'سرباز سنگی' },
];

const COMMON_LOOT_POOL: readonly LootTemplate[] = [
  { itemId: 'elixir_life_revival', kind: 'elixir', nameFa: 'اکسیر احیای جان', rarity: 'common', basePowerOrValue: 35 },
  { itemId: 'weapon_steel_sword', kind: 'weapon', nameFa: 'شمشیر فولادی', rarity: 'common', basePowerOrValue: 15 },
  { itemId: 'mana_stone_raw', kind: 'mana_stone', nameFa: 'سنگ مانا خام', rarity: 'common', basePowerOrValue: 1 },
];

const RARE_LOOT_POOL: readonly LootTemplate[] = [
  { itemId: 'weapon_lightning_spear', kind: 'weapon', nameFa: 'نیزه آذرخش', rarity: 'rare', basePowerOrValue: 28 },
  { itemId: 'elixir_battle_fury', kind: 'elixir', nameFa: 'اکسیر خشم نبرد', rarity: 'rare', basePowerOrValue: 18 },
  { itemId: 'elixir_wind_speed', kind: 'elixir', nameFa: 'اکسیر سرعت باد', rarity: 'rare', basePowerOrValue: 20 },
];

const EPIC_GEAR_POOL: readonly LootTemplate[] = [
  { itemId: 'weapon_obsidian_blade', kind: 'weapon', nameFa: 'تیغه ابسیدین', rarity: 'epic', basePowerOrValue: 45 },
  { itemId: 'elixir_mana_focus', kind: 'elixir', nameFa: 'اکسیر تمرکز مانا', rarity: 'epic', basePowerOrValue: 60 },
];

const LEGENDARY_GEAR_POOL: readonly LootTemplate[] = [
  { itemId: 'weapon_cosmic_dao_sword', kind: 'weapon', nameFa: 'شمشیر دائوی کیهانی', rarity: 'legendary', basePowerOrValue: 80 },
  { itemId: 'elixir_immortal_dao', kind: 'elixir', nameFa: 'اکسیر دائوی جاویدان', rarity: 'legendary', basePowerOrValue: 95 },
];

const PURE_MANA_CRYSTAL: LootTemplate = {
  itemId: 'mana_crystal_pure',
  kind: 'mana_stone',
  nameFa: 'کریستال مانا خالص',
  rarity: 'epic',
  basePowerOrValue: 3,
};

function safeInt(value: unknown, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? Math.floor(num) : fallback;
}

function nextDeterministicUnit(seed: number, step: number): number {
  const s = (safeInt(seed, 1) + step * 1013904223) >>> 0;
  let h = (s ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

function pickFrom<T>(pool: readonly T[], seed: number, step: number): T {
  const index = Math.floor(nextDeterministicUnit(seed, step) * pool.length) % pool.length;
  return pool[index];
}

function instantiateLoot(
  tpl: LootTemplate,
  dungeonLevel: number,
  quantity: number
): DungeonLootItem {
  const levelBonus = tpl.kind === 'mana_stone' ? 0 : Math.floor((dungeonLevel - 1) * 2);
  return {
    itemId: tpl.itemId,
    kind: tpl.kind,
    nameFa: tpl.nameFa,
    rarity: tpl.rarity,
    quantity: Math.max(1, safeInt(quantity, 1)),
    powerOrValue: Math.max(1, tpl.basePowerOrValue + levelBonus),
  };
}

/**
 * Deterministically rolls dungeon room loot scaled by dungeonLevel, roomType,
 * optional City Hotel rumor bonus (+25% gold & mana stones), and target scan bonus.
 */
export function rollDungeonRoomLoot(params: {
  dungeonLevel: number;
  roomType: DungeonRoomLootType;
  seed: number;
  rumorRevealed?: boolean;
  scannedTarget?: boolean;
}): SecretBossDropResult {
  const level = Math.max(1, Math.min(100, safeInt(params?.dungeonLevel, 1)));
  const seed = safeInt(params?.seed, 1);
  const roomType: DungeonRoomLootType =
    params?.roomType === 'secret_boss' || params?.roomType === 'boss' || params?.roomType === 'combat'
      ? params.roomType
      : 'combat';
  const rumorBonusApplied = Boolean(params?.rumorRevealed);
  const scannedTarget = Boolean(params?.scannedTarget);

  const varianceGold = Math.floor(nextDeterministicUnit(seed, 1) * (12 + level * 3));
  const scanGoldFactor = scannedTarget ? 1.15 : 1;

  let baseGold: number;
  let baseMana: number;
  let boss: BossIdentity;
  const rawDrops: DungeonLootItem[] = [];

  if (roomType === 'secret_boss') {
    boss = pickFrom(SECRET_BOSSES, seed, 2);
    baseGold = Math.round((180 + level * 48 + varianceGold) * scanGoldFactor);
    baseMana = 6 + Math.floor(level * 1.2) + (scannedTarget ? 1 : 0);

    // Guarantee at least 1 epic or legendary weapon/elixir drop
    const legendaryChance = Math.min(0.85, 0.25 + level * 0.06 + (scannedTarget ? 0.12 : 0));
    const guaranteedTpl =
      nextDeterministicUnit(seed, 3) < legendaryChance
        ? pickFrom(LEGENDARY_GEAR_POOL, seed, 4)
        : pickFrom(EPIC_GEAR_POOL, seed, 4);
    rawDrops.push(instantiateLoot(guaranteedTpl, level, 1));

    // Bonus mana stone drop
    const crystalQty = 1 + (level >= 4 ? 1 : 0) + (rumorBonusApplied ? 1 : 0);
    rawDrops.push(instantiateLoot(PURE_MANA_CRYSTAL, level, crystalQty));

    // Secondary rare/epic support drop
    const secondaryTpl =
      nextDeterministicUnit(seed, 5) < 0.45
        ? pickFrom(EPIC_GEAR_POOL, seed, 6)
        : pickFrom(RARE_LOOT_POOL, seed, 6);
    rawDrops.push(instantiateLoot(secondaryTpl, level, 1));
  } else if (roomType === 'boss') {
    boss = pickFrom(REGULAR_BOSSES, seed, 2);
    baseGold = Math.round((95 + level * 28 + varianceGold) * scanGoldFactor);
    baseMana = 3 + Math.floor(level * 0.7) + (scannedTarget ? 1 : 0);

    const epicChance = Math.min(0.6, 0.15 + level * 0.04 + (scannedTarget ? 0.1 : 0));
    const mainTpl =
      nextDeterministicUnit(seed, 3) < epicChance
        ? pickFrom(EPIC_GEAR_POOL, seed, 4)
        : pickFrom(RARE_LOOT_POOL, seed, 4);
    rawDrops.push(instantiateLoot(mainTpl, level, 1));

    const manaTpl = level >= 3 ? PURE_MANA_CRYSTAL : COMMON_LOOT_POOL[2];
    rawDrops.push(instantiateLoot(manaTpl, level, 1));
  } else {
    boss = pickFrom(COMBAT_ENCOUNTERS, seed, 2);
    baseGold = Math.round((32 + level * 12 + Math.floor(varianceGold * 0.5)) * scanGoldFactor);
    baseMana = 1 + Math.floor(level * 0.35);

    const rareChance = Math.min(0.45, 0.12 + level * 0.03 + (scannedTarget ? 0.1 : 0));
    const dropTpl =
      nextDeterministicUnit(seed, 3) < rareChance
        ? pickFrom(RARE_LOOT_POOL, seed, 4)
        : pickFrom(COMMON_LOOT_POOL, seed, 4);
    rawDrops.push(instantiateLoot(dropTpl, level, 1));

    if (scannedTarget && nextDeterministicUnit(seed, 5) < 0.5) {
      rawDrops.push(instantiateLoot(COMMON_LOOT_POOL[0], level, 1));
    }
  }

  const goldGained = rumorBonusApplied
    ? Math.max(baseGold + 1, Math.round(baseGold * 1.25))
    : baseGold;
  const manaStonesGained = rumorBonusApplied
    ? Math.max(baseMana + 1, Math.round(baseMana * 1.25))
    : baseMana;

  // Stack any duplicate itemIds cleanly inside the returned drop array
  const stackedItems: DungeonLootItem[] = [];
  const indexById = new Map<string, number>();
  for (const drop of rawDrops) {
    const existingIdx = indexById.get(drop.itemId);
    if (existingIdx !== undefined) {
      const prev = stackedItems[existingIdx];
      stackedItems[existingIdx] = { ...prev, quantity: prev.quantity + drop.quantity };
    } else {
      indexById.set(drop.itemId, stackedItems.length);
      stackedItems.push(drop);
    }
  }

  const totalItemCount = stackedItems.reduce((sum, item) => sum + item.quantity, 0);
  const summaryFa =
    roomType === 'secret_boss'
      ? `🏆 غنیمت باس مخفی: +${goldGained} طلا، +${manaStonesGained} سنگ مانا و ${totalItemCount} آیتم نادر به کوله‌پشتی اضافه شد`
      : roomType === 'boss'
        ? `⚔️ غنیمت باس سیاه‌چال: +${goldGained} طلا، +${manaStonesGained} سنگ مانا و ${totalItemCount} آیتم به کوله‌پشتی اضافه شد`
        : `🎒 غنیمت نبرد: +${goldGained} طلا، +${manaStonesGained} سنگ مانا و ${totalItemCount} آیتم به کوله‌پشتی اضافه شد`;

  return {
    bossId: boss.bossId,
    bossNameFa: boss.bossNameFa,
    roomType,
    rumorBonusApplied,
    goldGained,
    manaStonesGained,
    items: stackedItems,
    summaryFa,
  };
}

/**
 * Pure immutable merge that stacks identical `itemId` quantities without mutating `existingBag`.
 */
export function mergeLootIntoBag<T extends { itemId: string; quantity: number }>(
  existingBag: readonly T[],
  drops: readonly DungeonLootItem[]
): Array<{
  itemId: string;
  nameFa?: string;
  kind?: string;
  rarity?: LootRarity;
  quantity: number;
}> {
  const result: Array<{
    itemId: string;
    nameFa?: string;
    kind?: string;
    rarity?: LootRarity;
    quantity: number;
  }> = [];
  const indexById = new Map<string, number>();

  if (Array.isArray(existingBag)) {
    for (const rawItem of existingBag) {
      if (!rawItem || typeof rawItem.itemId !== 'string' || rawItem.itemId.length === 0) {
        continue;
      }
      const qty = Math.max(0, safeInt(rawItem.quantity, 0));
      const maybeMeta = rawItem as T & {
        nameFa?: string;
        kind?: string;
        rarity?: LootRarity;
      };
      const existingIdx = indexById.get(rawItem.itemId);
      if (existingIdx !== undefined) {
        result[existingIdx] = {
          ...result[existingIdx],
          quantity: result[existingIdx].quantity + qty,
        };
      } else {
        indexById.set(rawItem.itemId, result.length);
        result.push({
          itemId: rawItem.itemId,
          ...(maybeMeta.nameFa !== undefined ? { nameFa: maybeMeta.nameFa } : {}),
          ...(maybeMeta.kind !== undefined ? { kind: maybeMeta.kind } : {}),
          ...(maybeMeta.rarity !== undefined ? { rarity: maybeMeta.rarity } : {}),
          quantity: qty,
        });
      }
    }
  }

  if (Array.isArray(drops)) {
    for (const drop of drops) {
      if (!drop || typeof drop.itemId !== 'string' || drop.itemId.length === 0) {
        continue;
      }
      const addQty = Math.max(0, safeInt(drop.quantity, 0));
      if (addQty <= 0) continue;

      const existingIdx = indexById.get(drop.itemId);
      if (existingIdx !== undefined) {
        const prev = result[existingIdx];
        result[existingIdx] = {
          itemId: prev.itemId,
          nameFa: prev.nameFa ?? drop.nameFa,
          kind: prev.kind ?? drop.kind,
          rarity: prev.rarity ?? drop.rarity,
          quantity: prev.quantity + addQty,
        };
      } else {
        indexById.set(drop.itemId, result.length);
        result.push({
          itemId: drop.itemId,
          nameFa: drop.nameFa,
          kind: drop.kind,
          rarity: drop.rarity,
          quantity: addQty,
        });
      }
    }
  }

  return result;
}
