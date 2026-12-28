import type { DeceasedSoulRecord } from './creatureLifecycleEngine';

export interface MemorialRitualResult {
  soulEssenceGained: number;
  moraleBoostPct: number;
  wisdomGained: number;
  purifiedSoulCount: number;
  messageFa: string;
}

export interface SoulEssenceSnapshot {
  totalSoulEssence: number;
  purifiedSoulIds: string[];
  lastRitualGameDay: number;
}

function safeFinite(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  const v = safeFinite(value, min);
  return Math.min(max, Math.max(min, v));
}

/**
 * Computes a balanced Soul Essence value (5 to 25) for a deceased record
 * based on ageYears and inheritedSkillPct.
 */
export function computeSoulEssenceForRecord(record: DeceasedSoulRecord): number {
  const ageYears = Math.max(0, safeFinite(record?.ageYears, 0));
  const skillPct = Math.max(0, safeFinite(record?.inheritedSkillPct, 0));

  const ageComponent = Math.min(10, Math.floor(ageYears / 18));
  const skillComponent = Math.min(10, Math.round(skillPct * 0.45));
  const rawEssence = 5 + ageComponent + skillComponent;

  return Math.round(clamp(rawEssence, 5, 25));
}

/**
 * Returns true when at least 1 unpurified soul exists OR at least 15 game days
 * have passed since lastRitualGameDay.
 */
export function canHoldMemorialRitual(
  currentGameDay: number,
  lastRitualGameDay: number,
  unpurifiedCount: number,
): boolean {
  const safeUnpurified = Math.max(0, Math.floor(safeFinite(unpurifiedCount, 0)));
  if (safeUnpurified >= 1) {
    return true;
  }

  const safeCurrentDay = Math.max(0, safeFinite(currentGameDay, 0));
  const safeLastDay = Math.max(0, safeFinite(lastRitualGameDay, 0));
  return safeCurrentDay - safeLastDay >= 15;
}

/**
 * Purifies unpurified deceased records, awards total soulEssenceGained,
 * a temporary city moraleBoostPct (+4% to +12%), and modest wisdomGained,
 * returning a crisp Persian summary.
 */
export function executeMemorialRitual(
  records: readonly DeceasedSoulRecord[],
  alreadyPurifiedIds: readonly string[],
  currentGameDay: number,
): MemorialRitualResult {
  const purifiedSet = new Set(alreadyPurifiedIds ?? []);
  const safeRecords = Array.isArray(records) ? records : [];
  const unpurified = safeRecords.filter((rec) => rec && rec.id && !purifiedSet.has(rec.id));

  const purifiedSoulCount = unpurified.length;
  const safeDay = Math.max(1, Math.floor(safeFinite(currentGameDay, 1)));

  if (purifiedSoulCount === 0) {
    const idleEssence = 3 + (safeDay % 3); // 3..5
    const idleWisdom = 2;
    const moraleBoostPct = 4;
    return {
      soulEssenceGained: idleEssence,
      moraleBoostPct,
      wisdomGained: idleWisdom,
      purifiedSoulCount: 0,
      messageFa: `آیین یادبود نیاکان در روز ${safeDay} برگزار شد: +${idleEssence} جوهره روح، +${idleWisdom} خرد و +${moraleBoostPct}٪ روحیه شهر.`,
    };
  }

  let soulEssenceGained = 0;
  for (const rec of unpurified) {
    soulEssenceGained += computeSoulEssenceForRecord(rec);
  }

  const moraleBoostPct = Math.round(clamp(4 + purifiedSoulCount * 2, 4, 12));
  const wisdomGained = Math.max(2, Math.round(purifiedSoulCount * 3 + soulEssenceGained * 0.15));

  return {
    soulEssenceGained,
    moraleBoostPct,
    wisdomGained,
    purifiedSoulCount,
    messageFa: `آیین تطهیر و یادبود برای ${purifiedSoulCount} روح درگذشته برگزار شد: +${soulEssenceGained} جوهره روح، +${wisdomGained} خرد و +${moraleBoostPct}٪ روحیه شهر.`,
  };
}
