import type { DungeonRoomNode } from './multiRoomDungeonGenerator';
import {
  getCityMarketCatalog,
  type PlayerShopInventory,
  type ShopItemCategory,
  type ShopItemRarity,
} from './cityMarketAndShopEngine';

export interface DungeonLootDropItem {
  itemId: string;
  nameFa: string;
  category: ShopItemCategory;
  rarity: ShopItemRarity;
  quantity: number;
}

export interface DungeonLootReward {
  gold: number;
  manaStones: number;
  droppedItems: DungeonLootDropItem[];
  isBossLoot: boolean;
  isSecretBossLoot: boolean;
  summaryFa: string;
}

export interface DungeonRoomCombatOutcome {
  victory: boolean;
  effectivePlayerPower: number;
  enemyTotalPower: number;
  tacticalScanBonusApplied: boolean;
  loot: DungeonLootReward | null;
  messageFa: string;
}

type CatalogEntry = ReturnType<typeof getCityMarketCatalog>[number];

function safeFinite(value: unknown, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function safeInt(value: unknown, fallback: number, min = 0): number {
  const floored = Math.floor(safeFinite(value, fallback));
  return Math.max(min, floored);
}

function hashSeed(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function createSeededRng(seedText: string): () => number {
  let state = hashSeed(seedText) || 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const out = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return Number.isFinite(out) ? out : 0.5;
  };
}

function pickFrom<T>(items: readonly T[], rng: () => number): T | null {
  if (items.length === 0) return null;
  const idx = Math.min(items.length - 1, Math.max(0, Math.floor(rng() * items.length)));
  return items[idx] ?? null;
}

function toDropItem(item: CatalogEntry, quantity = 1): DungeonLootDropItem {
  return {
    itemId: item.id,
    nameFa: item.nameFa,
    category: item.category,
    rarity: item.rarity,
    quantity: Math.max(1, safeInt(quantity, 1, 1)),
  };
}

function mergeDroppedItems(items: readonly DungeonLootDropItem[]): DungeonLootDropItem[] {
  const map = new Map<string, DungeonLootDropItem>();
  for (const item of items) {
    const existing = map.get(item.itemId);
    if (existing) {
      map.set(item.itemId, { ...existing, quantity: existing.quantity + item.quantity });
    } else {
      map.set(item.itemId, { ...item });
    }
  }
  return Array.from(map.values());
}

function pickCatalogItem(
  primaryCatalog: readonly CatalogEntry[],
  highTierCatalog: readonly CatalogEntry[],
  category: ShopItemCategory,
  preferredRarities: readonly ShopItemRarity[],
  rng: () => number
): CatalogEntry | null {
  const fromPrimary = primaryCatalog.filter(
    (entry) => entry.category === category && preferredRarities.includes(entry.rarity)
  );
  if (fromPrimary.length > 0) return pickFrom(fromPrimary, rng);

  const fromHighTier = highTierCatalog.filter(
    (entry) => entry.category === category && preferredRarities.includes(entry.rarity)
  );
  if (fromHighTier.length > 0) return pickFrom(fromHighTier, rng);

  const anyCategory = primaryCatalog.filter((entry) => entry.category === category);
  return pickFrom(anyCategory, rng);
}

/**
 * 1. Pure deterministic loot generator for a dungeon room.
 * Pulls real item IDs and Persian names from `getCityMarketCatalog('dungeon_drop', dungeonLevel)`.
 */
export function rollDungeonLootForRoom(params: {
  room: DungeonRoomNode;
  dungeonLevel: number;
  hasHotelRumor?: boolean;
  seedKey: string;
}): DungeonLootReward {
  const safeLevel = Math.min(999, safeInt(params.dungeonLevel, 1, 1));
  const roomType = params.room?.type ?? 'combat';
  const roomId = params.room?.id ?? 'room-0';
  const seedBase = `${params.seedKey || 'dungeon'}:${roomId}:${roomType}:lv${safeLevel}`;
  const rng = createSeededRng(seedBase);

  const primaryCatalog = getCityMarketCatalog('dungeon_drop', safeLevel);
  const highTierCatalog =
    safeLevel >= 3 ? primaryCatalog : getCityMarketCatalog('dungeon_drop', 3);

  const isBossLoot = roomType === 'boss' || roomType === 'secret_boss';
  const isSecretBossLoot = roomType === 'secret_boss';
  const rumorBoostActive = isSecretBossLoot && Boolean(params.hasHotelRumor);

  let gold = 0;
  let manaStones = 0;
  const rawDrops: DungeonLootDropItem[] = [];

  const levelScale = 1 + (safeLevel - 1) * 0.28;
  const variance = 0.9 + rng() * 0.25;

  if (roomType === 'secret_boss') {
    gold = Math.round((260 + safeLevel * 75) * variance);
    manaStones = Math.max(4, Math.round((4 + safeLevel * 0.75) * (0.95 + rng() * 0.2)));

    if (rumorBoostActive) {
      gold = Math.round(gold * 1.25);
      manaStones = Math.max(manaStones + 1, Math.round(manaStones * 1.25));
    }

    const topWeapon = pickCatalogItem(
      primaryCatalog,
      highTierCatalog,
      'weapon',
      safeLevel >= 3 || rumorBoostActive ? ['legendary', 'epic'] : ['epic', 'legendary'],
      rng
    );
    const rareElixir = pickCatalogItem(
      primaryCatalog,
      highTierCatalog,
      'elixir',
      ['epic', 'rare'],
      rng
    );

    if (topWeapon) rawDrops.push(toDropItem(topWeapon, 1));
    if (rareElixir) rawDrops.push(toDropItem(rareElixir, rumorBoostActive ? 2 : 1));
  } else if (roomType === 'boss') {
    gold = Math.round((160 + safeLevel * 50) * variance);
    manaStones = Math.max(3, Math.round((3 + safeLevel * 0.5) * (0.9 + rng() * 0.25)));

    const bossWeapon = pickCatalogItem(
      primaryCatalog,
      highTierCatalog,
      'weapon',
      ['rare', 'epic'],
      rng
    );
    const bossElixir = pickCatalogItem(
      primaryCatalog,
      highTierCatalog,
      'elixir',
      ['rare', 'epic', 'common'],
      rng
    );

    if (bossWeapon) rawDrops.push(toDropItem(bossWeapon, 1));
    if (bossElixir) rawDrops.push(toDropItem(bossElixir, 1));
  } else if (roomType === 'treasure') {
    gold = Math.round((85 + safeLevel * 32) * variance);
    manaStones = Math.max(1, Math.round((1 + safeLevel * 0.3) * (0.85 + rng() * 0.35)));

    const dropWeapon = rng() < 0.52;
    const primaryPick = dropWeapon
      ? pickCatalogItem(primaryCatalog, highTierCatalog, 'weapon', ['common', 'rare', 'epic'], rng)
      : pickCatalogItem(primaryCatalog, highTierCatalog, 'elixir', ['rare', 'epic', 'common'], rng);

    if (primaryPick) rawDrops.push(toDropItem(primaryPick, 1));

    if (rng() < 0.35) {
      const bonusElixir = pickCatalogItem(
        primaryCatalog,
        highTierCatalog,
        'elixir',
        ['common', 'rare'],
        rng
      );
      if (bonusElixir) rawDrops.push(toDropItem(bonusElixir, 1));
    }
  } else if (roomType === 'combat') {
    gold = Math.round((40 + safeLevel * 18) * variance);
    manaStones = Math.max(1, Math.round(levelScale * 0.6 + (rng() < 0.45 ? 1 : 0)));

    if (rng() < 0.5) {
      const combatElixir = pickCatalogItem(
        primaryCatalog,
        highTierCatalog,
        'elixir',
        ['common', 'rare'],
        rng
      );
      if (combatElixir) rawDrops.push(toDropItem(combatElixir, 1));
    }
  } else {
    gold = Math.round((15 + safeLevel * 6) * variance);
    manaStones = rng() < 0.3 ? 1 : 0;
  }

  const finalGold = safeInt(gold, 0, 0);
  const finalManaStones = safeInt(manaStones, 0, 0);
  const droppedItems = mergeDroppedItems(rawDrops);

  const parts: string[] = [];
  if (finalGold > 0) parts.push(`${finalGold} طلا`);
  if (finalManaStones > 0) parts.push(`${finalManaStones} سنگ مانا`);
  for (const drop of droppedItems) {
    parts.push(drop.quantity > 1 ? `${drop.quantity}× ${drop.nameFa}` : drop.nameFa);
  }

  const prefix = isSecretBossLoot
    ? rumorBoostActive
      ? 'غنیمت باس مخفی (+۲۵٪ پاداش شایعه مسافرخانه)'
      : 'غنیمت باس مخفی'
    : isBossLoot
      ? 'غنیمت فرمانروای سیاه‌چال'
      : roomType === 'treasure'
        ? 'گنجینه اتاق'
        : 'غنیمت نبرد';

  const summaryFa =
    parts.length > 0 ? `${prefix}: ${parts.join('، ')}` : `${prefix}: بدون آیتم اضافی`;

  return {
    gold: finalGold,
    manaStones: finalManaStones,
    droppedItems,
    isBossLoot,
    isSecretBossLoot,
    summaryFa,
  };
}

/**
 * 2. Pure deterministic combat resolver for a dungeon room.
 * Grants a +10% tactical power bonus if any room creature was scanned beforehand.
 */
export function resolveDungeonRoomCombat(params: {
  room: DungeonRoomNode;
  playerPower: number;
  scannedCreatureIds: readonly string[];
  dungeonLevel: number;
  hasHotelRumor?: boolean;
  seedKey: string;
}): DungeonRoomCombatOutcome {
  const safePlayerPower = Math.max(1, safeFinite(params.playerPower, 10));
  const safeLevel = Math.min(999, safeInt(params.dungeonLevel, 1, 1));
  const creatures = Array.isArray(params.room?.creatures) ? params.room.creatures : [];
  const scannedSet = new Set(
    Array.isArray(params.scannedCreatureIds) ? params.scannedCreatureIds : []
  );

  const enemyTotalPower = creatures.reduce(
    (sum, creature) => sum + Math.max(1, Math.round(safeFinite(creature?.power, 10))),
    0
  );

  const tacticalScanBonusApplied = creatures.some((creature) => scannedSet.has(creature.id));
  const effectivePlayerPower = Math.max(
    1,
    Math.round(safePlayerPower * (tacticalScanBonusApplied ? 1.1 : 1))
  );

  const victory = enemyTotalPower <= 0 || effectivePlayerPower >= enemyTotalPower;

  if (victory) {
    const loot = rollDungeonLootForRoom({
      room: params.room,
      dungeonLevel: safeLevel,
      hasHotelRumor: params.hasHotelRumor,
      seedKey: params.seedKey,
    });

    const bonusNote = tacticalScanBonusApplied ? ' (با +۱۰٪ برتری اسکن تاکتیکی)' : '';
    const headline =
      params.room?.type === 'secret_boss'
        ? 'باس مخفی سیاه‌چال شکست خورد!'
        : params.room?.type === 'boss'
          ? 'فرمانروای سیاه‌چال مغلوب شد!'
          : 'پیروزی در نبرد اتاق!';

    return {
      victory: true,
      effectivePlayerPower,
      enemyTotalPower,
      tacticalScanBonusApplied,
      loot,
      messageFa: `${headline}${bonusNote} ${loot.summaryFa}.`,
    };
  }

  const powerGap = Math.max(1, enemyTotalPower - effectivePlayerPower);
  const leadEnemy = creatures[0];
  const weaknessHint = leadEnemy?.weaknessFa
    ? ` نقطه ضعف «${leadEnemy.nameFa}»: ${leadEnemy.weaknessFa}.`
    : '';

  const messageFa = tacticalScanBonusApplied
    ? `عقب‌نشینی تاکتیکی: قدرت شما (${effectivePlayerPower}) هنوز ${powerGap} واحد کمتر از دشمن (${enemyTotalPower}) است. سلاح قوی‌تر تجهیز کنید یا از بازار شهر اکسیر نبرد تهیه نمایید.${weaknessHint}`
    : `عقب‌نشینی تاکتیکی: قدرت دشمن (${enemyTotalPower}) از شما (${effectivePlayerPower}) بیشتر است. پیش از حمله، موجود اتاق را اسکن کنید تا +۱۰٪ قدرت تاکتیکی بگیرید یا اکسیر و سلاح بهتر از بازار شهر تهیه کنید.${weaknessHint}`;

  return {
    victory: false,
    effectivePlayerPower,
    enemyTotalPower,
    tacticalScanBonusApplied,
    loot: null,
    messageFa,
  };
}

/**
 * 3. Pure inventory updater: adds mana stones and increments ownedItemCounts
 * for every non-mana-stone dropped item without mutating the input inventory.
 */
export function applyDungeonLootToInventory(
  inventory: PlayerShopInventory,
  loot: DungeonLootReward
): PlayerShopInventory {
  const prevManaStones = safeInt(inventory?.manaStones, 0, 0);
  const addedManaStones = safeInt(loot?.manaStones, 0, 0);
  const nextOwnedItemCounts: Record<string, number> = {
    ...(inventory?.ownedItemCounts ?? {}),
  };

  const droppedItems = Array.isArray(loot?.droppedItems) ? loot.droppedItems : [];
  for (const drop of droppedItems) {
    if (!drop || !drop.itemId || drop.category === 'mana_stone') continue;
    const qty = safeInt(drop.quantity, 0, 0);
    if (qty <= 0) continue;
    const prevCount = safeInt(nextOwnedItemCounts[drop.itemId], 0, 0);
    nextOwnedItemCounts[drop.itemId] = prevCount + qty;
  }

  return {
    ownedItemCounts: nextOwnedItemCounts,
    equippedWeaponId: inventory?.equippedWeaponId ?? null,
    manaStones: prevManaStones + addedManaStones,
    activeElixirBuffs: Array.isArray(inventory?.activeElixirBuffs)
      ? inventory.activeElixirBuffs.map((buff) => ({ ...buff }))
      : [],
  };
}

export const BOSS_CHEST_LOCKED_MESSAGE_FA =
  'صندوق قفل است؛ ابتدا فرمانروای اتاق را شکست بده';

export interface DungeonBossChestLockInput {
  roomType: string | null | undefined;
  roomCleared: boolean;
  bossAlive?: boolean | null;
  outcome?: string | null;
}

export interface DungeonBossChestLockState {
  locked: boolean;
  isBossRoom: boolean;
  messageFa: string | null;
}

/**
 * Pure deterministic boss chest lock evaluator:
 * In `boss` or `secret_boss` rooms the chest stays strictly locked while the boss is alive,
 * returning the exact required Persian message until the boss dies / room is cleared / victory occurs.
 */
export function evaluateDungeonBossChestLock(
  input: DungeonBossChestLockInput
): DungeonBossChestLockState {
  const isBossRoom = input?.roomType === 'boss' || input?.roomType === 'secret_boss';
  if (!isBossRoom) {
    return { locked: false, isBossRoom: false, messageFa: null };
  }

  const isVictory = input.outcome === 'VICTORY';
  const isCleared = Boolean(input.roomCleared);
  const bossExplicitlyDead = input.bossAlive === false;

  if (isVictory || isCleared || bossExplicitlyDead) {
    return { locked: false, isBossRoom: true, messageFa: null };
  }

  return {
    locked: true,
    isBossRoom: true,
    messageFa: BOSS_CHEST_LOCKED_MESSAGE_FA,
  };
}

