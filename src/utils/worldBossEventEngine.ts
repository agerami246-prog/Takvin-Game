export const WORLD_BOSS_MAX_TURNS = 8;
export const WORLD_BOSS_MAX_CHARGES = 4;
export const WORLD_BOSS_CHARGE_REFILL_PER_TICK = 2;
export const WORLD_BOSS_MAX_RALLY_PERCENT = 50;
export const WORLD_BOSS_RALLY_STEP_PERCENT = 10;
export const WORLD_BOSS_OVERDRIVE_RALLY_BONUS = 5;
export const WORLD_BOSS_CONTRIBUTORS_LIMIT = 10;
export const WORLD_BOSS_LOGS_LIMIT = 10;

export const STANDARD_BARRAGE_CHARGE_COST = 1;
export const STANDARD_BARRAGE_ENERGY_COST = 30;

export const OVERDRIVE_NOVA_CHARGE_COST = 2;
export const OVERDRIVE_NOVA_ENERGY_COST = 75;
export const OVERDRIVE_NOVA_GOLD_COST = 40;

export const SERVER_RALLY_ENERGY_COST = 30;
export const SERVER_RALLY_GOLD_COST = 50;

export type WorldBossId =
  | 'eclipse_devourer'
  | 'entropy_leviathan'
  | 'chrono_archon'
  | 'void_sovereign';

export type WorldBossStrikeMode = 'standard_barrage' | 'overdrive_nova';

export interface WorldBossSpec {
  id: WorldBossId;
  nameFa: string;
  nameEn: string;
  titleFa: string;
  titleEn: string;
  baseMaxHp: number;
  baseRewardGold: number;
  baseRewardEnergy: number;
  baseRewardMaterials: number;
}

export interface ScaledWorldBossSpec extends WorldBossSpec {
  scaledMaxHp: number;
  scaledGold: number;
  scaledEnergy: number;
  scaledMaterials: number;
}

export interface WorldBossContributor {
  id: string;
  displayNameFa: string;
  displayNameEn: string;
  architectTag: string;
  damageDealt: number;
  isPlayer: boolean;
}

export interface WorldBossLogEntry {
  id: string;
  titleFa: string;
  titleEn: string;
  damage: number;
  year: number;
}

export interface WorldBossEventState {
  eventNumber: number;
  activeBossId: WorldBossId;
  bossNameFa: string;
  bossNameEn: string;
  bossTitleFa: string;
  bossTitleEn: string;
  maxHp: number;
  currentHp: number;
  turnsRemaining: number;
  attackCharges: number;
  maxAttackCharges: number;
  rallyBonusPercent: number;
  playerDamageDealt: number;
  bossDefeated: boolean;
  bountyClaimed: boolean;
  bossesDefeatedTotal: number;
  contributors: WorldBossContributor[];
  recentLogs: WorldBossLogEntry[];
}

export interface WorldBossSummaryReport {
  hpRemainingPercent: number;
  playerContributionPercent: number;
  playerRank: number;
  tierNameFa: string;
  tierNameEn: string;
  estimatedBountyGold: number;
  estimatedBountyEnergy: number;
  estimatedBountyMaterials: number;
  canClaimBounty: boolean;
}

export interface WorldBossPlayerInput {
  displayNameFa: string;
  displayNameEn: string;
  architectTag: string;
  attackPower: number;
  fleetPower: number;
}

export interface WorldBossResourcePool {
  energy: number;
  gold: number;
}

export interface WorldBossStrikeResult {
  success: boolean;
  updatedState: WorldBossEventState;
  updatedResources: WorldBossResourcePool;
  damageDealt: number;
  bossSlain: boolean;
  reasonFa: string;
  reasonEn: string;
}

export interface ServerRallyResult {
  success: boolean;
  updatedState: WorldBossEventState;
  updatedResources: WorldBossResourcePool;
  reasonFa: string;
  reasonEn: string;
}

export interface ClaimWorldBossBountyResult {
  success: boolean;
  updatedState: WorldBossEventState;
  rewardGold: number;
  rewardEnergy: number;
  rewardMaterials: number;
  reasonFa: string;
  reasonEn: string;
}

export interface AdvanceWorldBossTickResult {
  updatedState: WorldBossEventState;
  serverAlliesDamage: number;
  newEventSpawned: boolean;
  summary: WorldBossSummaryReport;
}

export const WORLD_BOSS_CATALOG: WorldBossSpec[] = [
  {
    id: 'eclipse_devourer',
    nameFa: 'بلعنده کسوف',
    nameEn: 'Eclipse Devourer',
    titleFa: 'خوارنده خورشیدهای کهن',
    titleEn: 'Devourer of Ancient Suns',
    baseMaxHp: 12000,
    baseRewardGold: 900,
    baseRewardEnergy: 450,
    baseRewardMaterials: 320,
  },
  {
    id: 'entropy_leviathan',
    nameFa: 'لویاتان آنتروپی',
    nameEn: 'Entropy Leviathan',
    titleFa: 'هیولای زوال کیهانی',
    titleEn: 'Leviathan of Cosmic Decay',
    baseMaxHp: 16000,
    baseRewardGold: 1200,
    baseRewardEnergy: 600,
    baseRewardMaterials: 420,
  },
  {
    id: 'chrono_archon',
    nameFa: 'آرکون زمان',
    nameEn: 'Chrono Archon',
    titleFa: 'داور شکاف‌های زمانی',
    titleEn: 'Arbiter of Temporal Rifts',
    baseMaxHp: 20000,
    baseRewardGold: 1500,
    baseRewardEnergy: 750,
    baseRewardMaterials: 520,
  },
  {
    id: 'void_sovereign',
    nameFa: 'فرمانروای خلأ',
    nameEn: 'Void Sovereign',
    titleFa: 'شهریار سکوت ابدی',
    titleEn: 'Monarch of Eternal Silence',
    baseMaxHp: 25000,
    baseRewardGold: 1900,
    baseRewardEnergy: 950,
    baseRewardMaterials: 650,
  },
];

interface AlliedArchitectTemplate {
  id: string;
  displayNameFa: string;
  displayNameEn: string;
  architectTag: string;
  powerFactor: number;
}

const ALLIED_SERVER_ARCHITECTS: readonly AlliedArchitectTemplate[] = [
  {
    id: 'ally_sora',
    displayNameFa: 'سورا ستاره‌بان',
    displayNameEn: 'Sora Starwarden',
    architectTag: 'VGD-01',
    powerFactor: 1.15,
  },
  {
    id: 'ally_dariush',
    displayNameFa: 'داریوش کیهان‌ساز',
    displayNameEn: 'Dariush Cosmoforge',
    architectTag: 'IRN-07',
    powerFactor: 1.0,
  },
  {
    id: 'ally_lyra',
    displayNameFa: 'لایرا اخترشکن',
    displayNameEn: 'Lyra Astralbreaker',
    architectTag: 'SOL-14',
    powerFactor: 0.9,
  },
  {
    id: 'ally_kaveh',
    displayNameFa: 'کاوه سپهرپیما',
    displayNameEn: 'Kaveh Voidrunner',
    architectTag: 'TAB-99',
    powerFactor: 0.8,
  },
];

function sanitizeFinite(value: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function sanitizeNonNegInt(value: number, fallback = 0): number {
  const finite = sanitizeFinite(value, fallback);
  return Math.max(0, Math.floor(finite));
}

function sanitizePositiveInt(value: number, fallback = 1): number {
  const finite = sanitizeFinite(value, fallback);
  return Math.max(1, Math.floor(finite));
}

function sanitizeText(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function deterministicUnit(seed: number, salt: number): number {
  const s = Math.floor(sanitizeFinite(seed, 0)) | 0;
  const k = Math.floor(sanitizeFinite(salt, 0)) | 0;
  let h = (Math.imul(s ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(k + 0x7f4a7c15, 0xc2b2ae35)) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) / 0x100000000;
}

function sortAndCapContributors(
  contributors: readonly WorldBossContributor[],
): WorldBossContributor[] {
  const safeList = Array.isArray(contributors) ? contributors : [];
  const sanitized = safeList.map((entry, idx) => ({
    id: sanitizeText(entry?.id, `contributor_${idx}`),
    displayNameFa: sanitizeText(entry?.displayNameFa, 'معمار ناشناس'),
    displayNameEn: sanitizeText(entry?.displayNameEn, 'Unknown Architect'),
    architectTag: sanitizeText(entry?.architectTag, 'ARC-00'),
    damageDealt: Math.max(0, Math.round(sanitizeFinite(entry?.damageDealt, 0))),
    isPlayer: Boolean(entry?.isPlayer),
  }));

  sanitized.sort((a, b) => {
    if (b.damageDealt !== a.damageDealt) return b.damageDealt - a.damageDealt;
    if (a.isPlayer !== b.isPlayer) return a.isPlayer ? -1 : 1;
    return a.id.localeCompare(b.id);
  });

  return sanitized.slice(0, WORLD_BOSS_CONTRIBUTORS_LIMIT);
}

function prependLog(
  logs: readonly WorldBossLogEntry[],
  entry: WorldBossLogEntry,
): WorldBossLogEntry[] {
  const safeLogs = Array.isArray(logs) ? logs : [];
  return [entry, ...safeLogs].slice(0, WORLD_BOSS_LOGS_LIMIT);
}

function sanitizeResources(resources: WorldBossResourcePool): WorldBossResourcePool {
  return {
    energy: Math.max(0, Math.floor(sanitizeFinite(resources?.energy, 0))),
    gold: Math.max(0, Math.floor(sanitizeFinite(resources?.gold, 0))),
  };
}

function sanitizeState(state: WorldBossEventState): WorldBossEventState {
  const eventNumber = Math.min(10000, sanitizePositiveInt(state?.eventNumber, 1));
  const bossSpec = getWorldBossForEvent(eventNumber);
  const maxHp = Math.max(1, Math.round(sanitizeFinite(state?.maxHp, bossSpec.scaledMaxHp)));
  const currentHp = clamp(
    Math.round(sanitizeFinite(state?.currentHp, maxHp)),
    0,
    maxHp,
  );
  const maxAttackCharges = Math.max(
    1,
    Math.round(sanitizeFinite(state?.maxAttackCharges, WORLD_BOSS_MAX_CHARGES)),
  );
  const attackCharges = clamp(
    Math.floor(sanitizeFinite(state?.attackCharges, maxAttackCharges)),
    0,
    maxAttackCharges,
  );
  const turnsRemaining = clamp(
    Math.floor(sanitizeFinite(state?.turnsRemaining, WORLD_BOSS_MAX_TURNS)),
    0,
    WORLD_BOSS_MAX_TURNS,
  );
  const rallyBonusPercent = clamp(
    Math.round(sanitizeFinite(state?.rallyBonusPercent, 0)),
    0,
    WORLD_BOSS_MAX_RALLY_PERCENT,
  );
  const playerDamageDealt = Math.max(0, Math.round(sanitizeFinite(state?.playerDamageDealt, 0)));
  const bossDefeated = Boolean(state?.bossDefeated) || currentHp === 0;
  const bountyClaimed = bossDefeated ? Boolean(state?.bountyClaimed) : false;
  const bossesDefeatedTotal = sanitizeNonNegInt(state?.bossesDefeatedTotal, 0);

  return {
    eventNumber,
    activeBossId: bossSpec.id,
    bossNameFa: sanitizeText(state?.bossNameFa, bossSpec.nameFa),
    bossNameEn: sanitizeText(state?.bossNameEn, bossSpec.nameEn),
    bossTitleFa: sanitizeText(state?.bossTitleFa, bossSpec.titleFa),
    bossTitleEn: sanitizeText(state?.bossTitleEn, bossSpec.titleEn),
    maxHp,
    currentHp,
    turnsRemaining,
    attackCharges,
    maxAttackCharges,
    rallyBonusPercent,
    playerDamageDealt,
    bossDefeated,
    bountyClaimed,
    bossesDefeatedTotal,
    contributors: sortAndCapContributors(state?.contributors ?? []),
    recentLogs: (Array.isArray(state?.recentLogs) ? state.recentLogs : []).slice(
      0,
      WORLD_BOSS_LOGS_LIMIT,
    ),
  };
}

function buildSeededAllies(
  eventNumber: number,
  maxHp: number,
  seed: number,
): { allies: WorldBossContributor[]; totalInitialDamage: number } {
  const safeSeed = Math.floor(sanitizeFinite(seed, 35));
  let totalInitialDamage = 0;

  const rawAllies: WorldBossContributor[] = ALLIED_SERVER_ARCHITECTS.map((ally, idx) => {
    const roll = deterministicUnit(safeSeed, eventNumber * 101 + idx * 37 + 19);
    const damage = Math.max(
      80,
      Math.round((140 + roll * 180) * ally.powerFactor * (1 + Math.min(20, eventNumber - 1) * 0.1)),
    );
    totalInitialDamage += damage;
    return {
      id: ally.id,
      displayNameFa: ally.displayNameFa,
      displayNameEn: ally.displayNameEn,
      architectTag: ally.architectTag,
      damageDealt: damage,
      isPlayer: false,
    };
  });

  // Ensure initial allied damage never defeats the boss on spawn (cap at <= 15% of maxHp)
  const capTotal = Math.max(0, Math.floor(maxHp * 0.15));
  if (totalInitialDamage > capTotal && totalInitialDamage > 0) {
    const scale = capTotal / totalInitialDamage;
    totalInitialDamage = 0;
    for (const ally of rawAllies) {
      ally.damageDealt = Math.max(10, Math.floor(ally.damageDealt * scale));
      totalInitialDamage += ally.damageDealt;
    }
  }

  return {
    allies: sortAndCapContributors(rawAllies),
    totalInitialDamage,
  };
}

function computeContributionMetrics(state: WorldBossEventState): {
  playerContributionPercent: number;
  playerRank: number;
} {
  const contributors = sortAndCapContributors(state.contributors);
  const playerIdx = contributors.findIndex((c) => c.isPlayer);
  const playerRank = playerIdx >= 0 ? playerIdx + 1 : 0;

  const contributorSum = contributors.reduce((sum, c) => sum + c.damageDealt, 0);
  const hpDamage = Math.max(0, state.maxHp - state.currentHp);
  const totalDamage = Math.max(state.playerDamageDealt, hpDamage, contributorSum);

  const playerContributionPercent =
    totalDamage > 0 && state.playerDamageDealt > 0
      ? clamp(Math.round((state.playerDamageDealt / totalDamage) * 100), 0, 100)
      : 0;

  return { playerContributionPercent, playerRank };
}

function computeScaledBounty(
  eventNumber: number,
  playerDamageDealt: number,
  playerContributionPercent: number,
  playerRank: number,
): { gold: number; energy: number; materials: number } {
  if (playerDamageDealt <= 0) {
    return { gold: 0, energy: 0, materials: 0 };
  }
  const boss = getWorldBossForEvent(eventNumber);
  let multiplier = 1;
  if (playerRank === 1 || playerContributionPercent >= 20) {
    multiplier = 1.4;
  } else if ((playerRank > 0 && playerRank <= 3) || playerContributionPercent >= 15) {
    multiplier = 1.2;
  }

  return {
    gold: Math.max(1, Math.round(boss.scaledGold * multiplier)),
    energy: Math.max(1, Math.round(boss.scaledEnergy * multiplier)),
    materials: Math.max(1, Math.round(boss.scaledMaterials * multiplier)),
  };
}

/**
 * Resolves the rotating World Boss specification for any event >= 1,
 * scaling HP and bounty rewards deterministically by cycle and event number.
 */
export function getWorldBossForEvent(eventNumber: number): ScaledWorldBossSpec {
  const safeEvent = Math.min(10000, sanitizePositiveInt(eventNumber, 1));
  const index = (safeEvent - 1) % WORLD_BOSS_CATALOG.length;
  const spec = WORLD_BOSS_CATALOG[index] ?? WORLD_BOSS_CATALOG[0];

  const cycle = Math.floor((safeEvent - 1) / WORLD_BOSS_CATALOG.length);
  const step = safeEvent - 1;

  const hpScale = 1 + Math.min(250, cycle) * 0.35 + Math.min(500, step) * 0.05;
  const rewardScale = 1 + Math.min(250, cycle) * 0.25 + Math.min(500, step) * 0.04;

  return {
    ...spec,
    scaledMaxHp: Math.max(1000, Math.round(spec.baseMaxHp * hpScale)),
    scaledGold: Math.max(100, Math.round(spec.baseRewardGold * rewardScale)),
    scaledEnergy: Math.max(50, Math.round(spec.baseRewardEnergy * rewardScale)),
    scaledMaterials: Math.max(40, Math.round(spec.baseRewardMaterials * rewardScale)),
  };
}

function buildEventState(
  eventNumber: number,
  bossesDefeatedTotal: number,
  recentLogs: WorldBossLogEntry[],
  seed: number,
): WorldBossEventState {
  const safeEvent = Math.min(10000, sanitizePositiveInt(eventNumber, 1));
  const boss = getWorldBossForEvent(safeEvent);
  const { allies, totalInitialDamage } = buildSeededAllies(safeEvent, boss.scaledMaxHp, seed);

  return {
    eventNumber: safeEvent,
    activeBossId: boss.id,
    bossNameFa: boss.nameFa,
    bossNameEn: boss.nameEn,
    bossTitleFa: boss.titleFa,
    bossTitleEn: boss.titleEn,
    maxHp: boss.scaledMaxHp,
    currentHp: Math.max(1, boss.scaledMaxHp - totalInitialDamage),
    turnsRemaining: WORLD_BOSS_MAX_TURNS,
    attackCharges: WORLD_BOSS_MAX_CHARGES,
    maxAttackCharges: WORLD_BOSS_MAX_CHARGES,
    rallyBonusPercent: 0,
    playerDamageDealt: 0,
    bossDefeated: false,
    bountyClaimed: false,
    bossesDefeatedTotal: sanitizeNonNegInt(bossesDefeatedTotal, 0),
    contributors: allies,
    recentLogs: recentLogs.slice(0, WORLD_BOSS_LOGS_LIMIT),
  };
}

/**
 * Initializes Event #1 with the first World Boss and 4 seeded allied server architects.
 */
export function createInitialWorldBossState(seed = 35): WorldBossEventState {
  return buildEventState(1, 0, [], seed);
}

/**
 * Executes a deterministic cooperative player strike against the active World Boss.
 */
export function strikeWorldBoss(
  state: WorldBossEventState,
  mode: WorldBossStrikeMode,
  player: WorldBossPlayerInput,
  resources: WorldBossResourcePool,
  currentYear: number,
  seed: number,
): WorldBossStrikeResult {
  const safeState = sanitizeState(state);
  const safeResources = sanitizeResources(resources);
  const safeYear = sanitizeNonNegInt(currentYear, 0);
  const safeSeed = Math.floor(sanitizeFinite(seed, 35));
  const safeMode: WorldBossStrikeMode =
    mode === 'overdrive_nova' ? 'overdrive_nova' : 'standard_barrage';

  if (safeState.bossDefeated || safeState.currentHp <= 0) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      damageDealt: 0,
      bossSlain: false,
      reasonFa: 'باس جهانی این رویداد پیش‌تر شکست خورده است.',
      reasonEn: 'This event World Boss has already been defeated.',
    };
  }

  if (safeState.turnsRemaining <= 0) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      damageDealt: 0,
      bossSlain: false,
      reasonFa: 'مهلت نبرد با باس جهانی به پایان رسیده است.',
      reasonEn: 'The World Boss encounter timer has expired.',
    };
  }

  const chargeCost =
    safeMode === 'overdrive_nova' ? OVERDRIVE_NOVA_CHARGE_COST : STANDARD_BARRAGE_CHARGE_COST;
  const energyCost =
    safeMode === 'overdrive_nova' ? OVERDRIVE_NOVA_ENERGY_COST : STANDARD_BARRAGE_ENERGY_COST;
  const goldCost = safeMode === 'overdrive_nova' ? OVERDRIVE_NOVA_GOLD_COST : 0;

  if (safeState.attackCharges < chargeCost) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      damageDealt: 0,
      bossSlain: false,
      reasonFa: 'شارژ حمله کافی نیست. منتظر شارژ مجدد در سال بعد بمانید.',
      reasonEn: 'Insufficient attack charges. Wait for the next yearly refill.',
    };
  }

  if (safeResources.energy < energyCost || safeResources.gold < goldCost) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      damageDealt: 0,
      bossSlain: false,
      reasonFa: 'انرژی یا طلای کافی برای اجرای این حمله وجود ندارد.',
      reasonEn: 'Insufficient energy or gold to launch this strike.',
    };
  }

  const safeAttack = Math.max(1, sanitizeFinite(player?.attackPower, 1));
  const safeFleet = Math.max(1, sanitizeFinite(player?.fleetPower, 1));
  const displayNameFa = sanitizeText(player?.displayNameFa, 'معمار بازیکن');
  const displayNameEn = sanitizeText(player?.displayNameEn, 'Player Architect');
  const architectTag = sanitizeText(player?.architectTag, 'YOU-01');

  const combinedPower = safeAttack * 1.2 + safeFleet * 0.8;
  const baseDamage = Math.max(120, combinedPower * 0.45 + 180);
  const varianceRoll = deterministicUnit(
    safeSeed,
    safeState.eventNumber * 131 +
      safeState.turnsRemaining * 41 +
      safeState.attackCharges * 17 +
      safeState.playerDamageDealt,
  );
  const varianceMultiplier = 0.92 + varianceRoll * 0.16;
  const rallyMultiplier = 1 + safeState.rallyBonusPercent / 100;
  const modeMultiplier = safeMode === 'overdrive_nova' ? 2.3 : 1;

  const rawDamage = Math.max(
    1,
    Math.round(baseDamage * varianceMultiplier * rallyMultiplier * modeMultiplier),
  );
  const actualDamage = Math.min(safeState.currentHp, rawDamage);
  const nextHp = Math.max(0, safeState.currentHp - actualDamage);
  const bossSlain = nextHp === 0;
  const nextCharges = safeState.attackCharges - chargeCost;
  const nextRally =
    safeMode === 'overdrive_nova'
      ? Math.min(
          WORLD_BOSS_MAX_RALLY_PERCENT,
          safeState.rallyBonusPercent + WORLD_BOSS_OVERDRIVE_RALLY_BONUS,
        )
      : safeState.rallyBonusPercent;
  const nextPlayerDamage = safeState.playerDamageDealt + actualDamage;

  const nextContributorsList = [...safeState.contributors];
  const playerIdx = nextContributorsList.findIndex((c) => c.isPlayer);
  if (playerIdx >= 0) {
    const existing = nextContributorsList[playerIdx];
    nextContributorsList[playerIdx] = {
      ...existing,
      displayNameFa,
      displayNameEn,
      architectTag,
      damageDealt: existing.damageDealt + actualDamage,
      isPlayer: true,
    };
  } else {
    nextContributorsList.push({
      id: 'player_architect',
      displayNameFa,
      displayNameEn,
      architectTag,
      damageDealt: nextPlayerDamage,
      isPlayer: true,
    });
  }

  const modeTitleFa =
    safeMode === 'overdrive_nova' ? 'ضربه ابرنواختر بازیکن' : 'حمله هماهنگ بازیکن';
  const modeTitleEn =
    safeMode === 'overdrive_nova' ? 'Player Overdrive Nova' : 'Player Standard Barrage';

  const logEntry: WorldBossLogEntry = {
    id: `strike_e${safeState.eventNumber}_t${safeState.turnsRemaining}_c${nextCharges}_y${safeYear}_${safeState.recentLogs.length}`,
    titleFa: bossSlain ? `${modeTitleFa} (ضربه نهایی)` : modeTitleFa,
    titleEn: bossSlain ? `${modeTitleEn} (Finisher)` : modeTitleEn,
    damage: actualDamage,
    year: safeYear,
  };

  const updatedState: WorldBossEventState = {
    ...safeState,
    currentHp: nextHp,
    attackCharges: nextCharges,
    rallyBonusPercent: nextRally,
    playerDamageDealt: nextPlayerDamage,
    bossDefeated: bossSlain,
    bossesDefeatedTotal: bossSlain
      ? safeState.bossesDefeatedTotal + 1
      : safeState.bossesDefeatedTotal,
    contributors: sortAndCapContributors(nextContributorsList),
    recentLogs: prependLog(safeState.recentLogs, logEntry),
  };

  const updatedResources: WorldBossResourcePool = {
    energy: safeResources.energy - energyCost,
    gold: safeResources.gold - goldCost,
  };

  return {
    success: true,
    updatedState,
    updatedResources,
    damageDealt: actualDamage,
    bossSlain,
    reasonFa: bossSlain
      ? `ضربه سرنوشت‌ساز! باس جهانی «${safeState.bossNameFa}» سرنگون شد.`
      : `حمله موفقیت‌آمیز به باس جهانی با ${actualDamage} آسیب.`,
    reasonEn: bossSlain
      ? `Decisive blow! World Boss "${safeState.bossNameEn}" has been slain.`
      : `Strike landed on World Boss for ${actualDamage} damage.`,
  };
}

/**
 * Activates a cooperative server rally (+10% damage bonus, capped at 50%).
 */
export function activateServerRally(
  state: WorldBossEventState,
  resources: WorldBossResourcePool,
  currentYear: number,
): ServerRallyResult {
  const safeState = sanitizeState(state);
  const safeResources = sanitizeResources(resources);
  const safeYear = sanitizeNonNegInt(currentYear, 0);

  if (safeState.bossDefeated || safeState.currentHp <= 0) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      reasonFa: 'پس از شکست باس، بسیج سرور امکان‌پذیر نیست.',
      reasonEn: 'Cannot activate Server Rally after the World Boss is defeated.',
    };
  }

  if (safeState.rallyBonusPercent >= WORLD_BOSS_MAX_RALLY_PERCENT) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      reasonFa: 'پاداش بسیج سرور به حداکثر (۵۰٪) رسیده است.',
      reasonEn: 'Server Rally bonus has already reached the 50% maximum.',
    };
  }

  if (
    safeResources.energy < SERVER_RALLY_ENERGY_COST ||
    safeResources.gold < SERVER_RALLY_GOLD_COST
  ) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: safeResources,
      reasonFa: 'انرژی یا طلای کافی برای بسیج سرور وجود ندارد.',
      reasonEn: 'Insufficient energy or gold to activate Server Rally.',
    };
  }

  const nextRally = Math.min(
    WORLD_BOSS_MAX_RALLY_PERCENT,
    safeState.rallyBonusPercent + WORLD_BOSS_RALLY_STEP_PERCENT,
  );

  const logEntry: WorldBossLogEntry = {
    id: `rally_e${safeState.eventNumber}_r${nextRally}_y${safeYear}_${safeState.recentLogs.length}`,
    titleFa: `بسیج همگانی سرور (+${WORLD_BOSS_RALLY_STEP_PERCENT}٪ تا ${nextRally}٪)`,
    titleEn: `Server Rally Activated (+${WORLD_BOSS_RALLY_STEP_PERCENT}% to ${nextRally}%)`,
    damage: 0,
    year: safeYear,
  };

  return {
    success: true,
    updatedState: {
      ...safeState,
      rallyBonusPercent: nextRally,
      recentLogs: prependLog(safeState.recentLogs, logEntry),
    },
    updatedResources: {
      energy: safeResources.energy - SERVER_RALLY_ENERGY_COST,
      gold: safeResources.gold - SERVER_RALLY_GOLD_COST,
    },
    reasonFa: `بسیج سرور فعال شد و ضریب آسیب جمعی به ${nextRally}٪ رسید.`,
    reasonEn: `Server Rally activated! Cooperative damage bonus is now ${nextRally}%.`,
  };
}

/**
 * Claims the global bounty after defeating the active World Boss.
 */
export function claimWorldBossBounty(
  state: WorldBossEventState,
  currentYear: number,
): ClaimWorldBossBountyResult {
  const safeState = sanitizeState(state);
  const safeYear = sanitizeNonNegInt(currentYear, 0);

  if (!safeState.bossDefeated) {
    return {
      success: false,
      updatedState: safeState,
      rewardGold: 0,
      rewardEnergy: 0,
      rewardMaterials: 0,
      reasonFa: 'ابتدا باید باس جهانی شکست بخورد.',
      reasonEn: 'The World Boss must be defeated before claiming the bounty.',
    };
  }

  if (safeState.bountyClaimed) {
    return {
      success: false,
      updatedState: safeState,
      rewardGold: 0,
      rewardEnergy: 0,
      rewardMaterials: 0,
      reasonFa: 'غنیمت این رویداد پیش‌تر دریافت شده است.',
      reasonEn: 'The bounty for this World Boss event has already been claimed.',
    };
  }

  if (safeState.playerDamageDealt <= 0) {
    return {
      success: false,
      updatedState: safeState,
      rewardGold: 0,
      rewardEnergy: 0,
      rewardMaterials: 0,
      reasonFa: 'برای دریافت غنیمت باید حداقل یک‌بار به باس آسیب رسانده باشید.',
      reasonEn: 'You must deal damage to the World Boss to claim the global bounty.',
    };
  }

  const { playerContributionPercent, playerRank } = computeContributionMetrics(safeState);
  const bounty = computeScaledBounty(
    safeState.eventNumber,
    safeState.playerDamageDealt,
    playerContributionPercent,
    playerRank,
  );

  const logEntry: WorldBossLogEntry = {
    id: `bounty_e${safeState.eventNumber}_y${safeYear}_${safeState.recentLogs.length}`,
    titleFa: `دریافت غنیمت جهانی (+${bounty.gold} طلا، +${bounty.energy} انرژی، +${bounty.materials} مصالح)`,
    titleEn: `Global Bounty Claimed (+${bounty.gold} Gold, +${bounty.energy} Energy, +${bounty.materials} Materials)`,
    damage: 0,
    year: safeYear,
  };

  return {
    success: true,
    updatedState: {
      ...safeState,
      bountyClaimed: true,
      recentLogs: prependLog(safeState.recentLogs, logEntry),
    },
    rewardGold: bounty.gold,
    rewardEnergy: bounty.energy,
    rewardMaterials: bounty.materials,
    reasonFa: 'غنیمت جهانی باس با موفقیت به خزانه تمدن افزوده شد.',
    reasonEn: 'Global World Boss bounty claimed successfully.',
  };
}

/**
 * Evaluates current HP%, player contribution%, leaderboard rank, bilingual tier, and bounty eligibility.
 */
export function evaluateWorldBossSummary(state: WorldBossEventState): WorldBossSummaryReport {
  const safeState = sanitizeState(state);
  const hpRemainingPercent =
    safeState.maxHp > 0
      ? clamp(Math.round((safeState.currentHp / safeState.maxHp) * 100), 0, 100)
      : 0;

  const { playerContributionPercent, playerRank } = computeContributionMetrics(safeState);
  const bounty = computeScaledBounty(
    safeState.eventNumber,
    safeState.playerDamageDealt,
    playerContributionPercent,
    playerRank,
  );

  let tierNameFa = 'مدافع سرور';
  let tierNameEn = 'Server Defender';
  if (
    safeState.playerDamageDealt > 0 &&
    (playerContributionPercent >= 20 || playerRank === 1)
  ) {
    tierNameFa = 'نگهبان کیهان';
    tierNameEn = 'Cosmic Savior';
  } else if (safeState.playerDamageDealt > 0) {
    tierNameFa = 'پیشگام حمله';
    tierNameEn = 'Raid Vanguard';
  }

  return {
    hpRemainingPercent,
    playerContributionPercent,
    playerRank,
    tierNameFa,
    tierNameEn,
    estimatedBountyGold: bounty.gold,
    estimatedBountyEnergy: bounty.energy,
    estimatedBountyMaterials: bounty.materials,
    canClaimBounty:
      safeState.bossDefeated && !safeState.bountyClaimed && safeState.playerDamageDealt > 0,
  };
}

/**
 * Advances the World Boss event by one yearly tick:
 * - Refills attack charges (+2 up to maxAttackCharges)
 * - Allied server contributors deal cooperative damage if boss is active
 * - Rotates into the next World Boss event after bounty claim or timer expiration
 */
export function advanceWorldBossTick(
  state: WorldBossEventState,
  currentYear: number,
  seed: number,
): AdvanceWorldBossTickResult {
  const safeState = sanitizeState(state);
  const safeYear = sanitizeNonNegInt(currentYear, 0);
  const safeSeed = Math.floor(sanitizeFinite(seed, 35));

  // Rotate to next World Boss event if completed & claimed, or if timer already expired
  if (
    (safeState.bossDefeated && safeState.bountyClaimed) ||
    (!safeState.bossDefeated && safeState.turnsRemaining <= 0)
  ) {
    const nextEventNumber = safeState.eventNumber + 1;
    const nextBoss = getWorldBossForEvent(nextEventNumber);
    const rotationLog: WorldBossLogEntry = {
      id: `spawn_e${nextEventNumber}_y${safeYear}_${safeState.recentLogs.length}`,
      titleFa: `ظهور تهدید جهانی جدید: ${nextBoss.nameFa}`,
      titleEn: `New Global Threat Emerged: ${nextBoss.nameEn}`,
      damage: 0,
      year: safeYear,
    };

    const nextState = buildEventState(
      nextEventNumber,
      safeState.bossesDefeatedTotal,
      prependLog(safeState.recentLogs, rotationLog),
      safeSeed,
    );

    return {
      updatedState: nextState,
      serverAlliesDamage: 0,
      newEventSpawned: true,
      summary: evaluateWorldBossSummary(nextState),
    };
  }

  const refilledCharges = Math.min(
    safeState.maxAttackCharges,
    safeState.attackCharges + WORLD_BOSS_CHARGE_REFILL_PER_TICK,
  );

  // If boss is defeated and awaiting bounty claim, only refill charges
  if (safeState.bossDefeated || safeState.currentHp <= 0) {
    const waitingState: WorldBossEventState = {
      ...safeState,
      attackCharges: refilledCharges,
    };
    return {
      updatedState: waitingState,
      serverAlliesDamage: 0,
      newEventSpawned: false,
      summary: evaluateWorldBossSummary(waitingState),
    };
  }

  // Allied server cooperative strike
  const rallyMultiplier = 1 + safeState.rallyBonusPercent / 100;
  let remainingHp = safeState.currentHp;
  let totalAlliesDamage = 0;

  const updatedContributors = safeState.contributors.map((contributor, idx) => {
    if (contributor.isPlayer || remainingHp <= 0) {
      return contributor;
    }

    const roll = deterministicUnit(
      safeSeed,
      safeState.eventNumber * 173 + safeState.turnsRemaining * 59 + idx * 23 + safeYear,
    );
    const baseAllyHit = Math.round(
      (220 + roll * 180) *
        (1 + Math.min(20, safeState.eventNumber - 1) * 0.08) *
        rallyMultiplier,
    );
    const actualHit = Math.min(remainingHp, Math.max(1, baseAllyHit));
    remainingHp -= actualHit;
    totalAlliesDamage += actualHit;

    return {
      ...contributor,
      damageDealt: contributor.damageDealt + actualHit,
    };
  });

  const bossSlainByAllies = remainingHp === 0;
  const nextTurns = Math.max(0, safeState.turnsRemaining - 1);

  const allyLog: WorldBossLogEntry = {
    id: `allies_e${safeState.eventNumber}_t${nextTurns}_y${safeYear}_${safeState.recentLogs.length}`,
    titleFa: bossSlainByAllies
      ? 'حمله هم‌پیمانان سرور (سقوط باس جهانی)'
      : 'حمله هم‌پیمانان سرور',
    titleEn: bossSlainByAllies
      ? 'Allied Server Strike (World Boss Slain)'
      : 'Allied Server Cooperative Strike',
    damage: totalAlliesDamage,
    year: safeYear,
  };

  const nextState: WorldBossEventState = {
    ...safeState,
    currentHp: remainingHp,
    turnsRemaining: nextTurns,
    attackCharges: refilledCharges,
    bossDefeated: bossSlainByAllies,
    bossesDefeatedTotal: bossSlainByAllies
      ? safeState.bossesDefeatedTotal + 1
      : safeState.bossesDefeatedTotal,
    contributors: sortAndCapContributors(updatedContributors),
    recentLogs: prependLog(safeState.recentLogs, allyLog),
  };

  return {
    updatedState: nextState,
    serverAlliesDamage: totalAlliesDamage,
    newEventSpawned: false,
    summary: evaluateWorldBossSummary(nextState),
  };
}
