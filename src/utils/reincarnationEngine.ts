import type { DeceasedSoulRecord } from './creatureLifecycleEngine';

export type ReincarnationPathId = 'mortal_prodigy' | 'heroic_vessel' | 'dao_sage';

export interface ReincarnationPathSpec {
  id: ReincarnationPathId;
  titleFa: string;
  shortDescFa: string;
  essenceCost: number;
  accentHex: string;
}

export interface RebornSoulRecord {
  id: string;
  originalSoulId: string;
  rebornNameFa: string;
  pathId: ReincarnationPathId;
  pathTitleFa: string;
  inheritedBonusPct: number;
  gameDay: number;
}

export interface ReincarnationOutcome {
  essenceSpent: number;
  rebornRecord: RebornSoulRecord;
  populationBonus: number;
  heroPowerBonus: number;
  wisdomBonus: number;
  messageFa: string;
}

const REINCARNATION_PATHS: readonly ReincarnationPathSpec[] = [
  {
    id: 'mortal_prodigy',
    titleFa: 'تولد نابغه شهری',
    shortDescFa: 'تقویت رشد جمعیت، بهره‌وری کارگاه‌ها و شکوفایی مدنی شهر',
    essenceCost: 15,
    accentHex: '#34d399',
  },
  {
    id: 'heroic_vessel',
    titleFa: 'باززایی در کالبد قهرمان',
    shortDescFa: 'دمیدن روح جنگاور در کالبد قهرمانان و افزایش توان رزمی سپاه',
    essenceCost: 30,
    accentHex: '#f59e0b',
  },
  {
    id: 'dao_sage',
    titleFa: 'تناسخ حکیم دائو',
    shortDescFa: 'بلوغ معنوی، افزایش خرد جمعی و هم‌نوایی با قوانین آسمانی دائو',
    essenceCost: 45,
    accentHex: '#a78bfa',
  },
] as const;

const PATH_HONORIFICS_FA: Record<ReincarnationPathId, readonly string[]> = {
  mortal_prodigy: ['نابغه نوظهور', 'معمار جوان', 'استادکار باززاده', 'پژوهشگر شهر'],
  heroic_vessel: ['تیغ جاودان', 'سپهدار باززاده', 'نگهبان دژ', 'رزم‌آور روحانی'],
  dao_sage: ['حکیم دائو', 'پیر روشن‌ضمیر', 'سالک آسمانی', 'مرشد جاودان'],
};

function safeFinite(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getReincarnationPaths(): readonly ReincarnationPathSpec[] {
  return REINCARNATION_PATHS;
}

export function canReincarnateSoul(soulEssence: number, pathId: ReincarnationPathId): boolean {
  const safeEssence = safeFinite(soulEssence, 0);
  const spec = REINCARNATION_PATHS.find((p) => p.id === pathId);
  if (!spec) return false;
  return safeEssence >= spec.essenceCost;
}

export function executeSoulReincarnation(
  record: DeceasedSoulRecord,
  pathId: ReincarnationPathId,
  currentGameDay: number,
): ReincarnationOutcome {
  const spec =
    REINCARNATION_PATHS.find((p) => p.id === pathId) ?? REINCARNATION_PATHS[0];
  const safeDay = Math.max(0, Math.floor(safeFinite(currentGameDay, 0)));
  const rawSkillPct = safeFinite(record?.inheritedSkillPct, 5);
  const clampedSkillPct = Math.min(50, Math.max(1, rawSkillPct));
  const skillScale = 1 + clampedSkillPct / 20;

  const baseName = (record?.nameFa || 'روح باستانی').trim();
  const originalId = (record?.id || `soul-${safeDay}`).trim();
  const honorificList = PATH_HONORIFICS_FA[spec.id];
  const seed = hashSeed(`${originalId}:${spec.id}:${safeDay}`);
  const honorific = honorificList[seed % honorificList.length];
  const rebornNameFa = `${baseName} (${honorific})`;

  let populationBonus = 0;
  let heroPowerBonus = 0;
  let wisdomBonus = 0;
  let inheritedBonusPct = Number((clampedSkillPct * 1.1).toFixed(1));

  if (spec.id === 'mortal_prodigy') {
    populationBonus = Math.max(1, Math.round(2 * skillScale));
    wisdomBonus = Number((0.02 * skillScale).toFixed(3));
    inheritedBonusPct = Number((clampedSkillPct * 1.25).toFixed(1));
  } else if (spec.id === 'heroic_vessel') {
    heroPowerBonus = Math.max(4, Math.round(8 * skillScale));
    populationBonus = 1;
    inheritedBonusPct = Number((clampedSkillPct * 1.5).toFixed(1));
  } else {
    wisdomBonus = Number((0.06 * skillScale).toFixed(3));
    heroPowerBonus = Math.max(2, Math.round(4 * skillScale));
    inheritedBonusPct = Number((clampedSkillPct * 1.8).toFixed(1));
  }

  const rebornRecord: RebornSoulRecord = {
    id: `reborn-${originalId}-${spec.id}-${safeDay}`,
    originalSoulId: originalId,
    rebornNameFa,
    pathId: spec.id,
    pathTitleFa: spec.titleFa,
    inheritedBonusPct,
    gameDay: safeDay,
  };

  const bonusSummaryFa =
    spec.id === 'mortal_prodigy'
      ? `+${populationBonus} جمعیت نخبه و +${inheritedBonusPct}٪ بهره‌وری`
      : spec.id === 'heroic_vessel'
        ? `+${heroPowerBonus} قدرت رزمی قهرمان و +${inheritedBonusPct}٪ میراث جنگی`
        : `+${Math.round(wisdomBonus * 100)}٪ خرد دائو و +${heroPowerBonus} نیروی معنوی`;

  const messageFa = `روح «${baseName}» در مسیر «${spec.titleFa}» به نام «${rebornNameFa}» تناسخ یافت (${bonusSummaryFa}).`;

  return {
    essenceSpent: spec.essenceCost,
    rebornRecord,
    populationBonus,
    heroPowerBonus,
    wisdomBonus,
    messageFa,
  };
}
