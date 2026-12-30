/**
 * Pure Bilingual Asynchronous PvP Tournaments & Global Leaderboard Engine (Phase 34 · Part 1/2).
 *
 * Pure, deterministic, side-effect-free simulation module for seasonal asynchronous
 * PvP planet sieges, fleet clashes, defense formation snapshots, matchmaking refresh,
 * global rankings, and seasonal reward distribution.
 */

export type PvpBattleMode = 'planet_siege' | 'fleet_clash';

export type PvpLeagueTier = 'bronze' | 'silver' | 'gold' | 'astral_master';

export interface PvpRivalSnapshot {
  id: string;
  architectNameFa: string;
  architectNameEn: string;
  architectTag: string;
  planetNameFa: string;
  planetNameEn: string;
  planetDefensePower: number;
  fleetPower: number;
  rating: number;
  defeatedThisSeason: boolean;
}

export interface PvpLeaderboardEntry {
  id: string;
  displayNameFa: string;
  displayNameEn: string;
  architectTag: string;
  rating: number;
  wins: number;
  losses: number;
  isPlayer: boolean;
}

export interface PvpMatchLog {
  id: string;
  opponentNameFa: string;
  opponentNameEn: string;
  mode: PvpBattleMode;
  victory: boolean;
  ratingDelta: number;
  rewardGold: number;
  seasonNumber: number;
  year: number;
}

export interface AsyncPvpTournamentState {
  seasonNumber: number;
  playerRating: number;
  seasonWins: number;
  seasonLosses: number;
  winStreak: number;
  dailyTickets: number;
  maxDailyTickets: number;
  defenseFormationBonusPercent: number;
  rivals: PvpRivalSnapshot[];
  leaderboard: PvpLeaderboardEntry[];
  seasonRewardClaimedFor: number;
  recentMatches: PvpMatchLog[];
}

export interface PvpSeasonSummary {
  tier: PvpLeagueTier;
  tierNameFa: string;
  tierNameEn: string;
  playerGlobalRank: number;
  winRatePercent: number;
  seasonRewardGold: number;
  seasonRewardEnergy: number;
  canClaimSeasonReward: boolean;
}

export interface PvpLeagueTierInfo {
  tier: PvpLeagueTier;
  tierNameFa: string;
  tierNameEn: string;
  seasonRewardGold: number;
  seasonRewardEnergy: number;
}

export interface FortifyDefenseResult {
  success: boolean;
  updatedState: AsyncPvpTournamentState;
  updatedResources: { materials: number; energy: number };
  reasonFa: string;
  reasonEn: string;
}

export interface RefreshRivalsResult {
  success: boolean;
  updatedState: AsyncPvpTournamentState;
  updatedGold: number;
  reasonFa: string;
  reasonEn: string;
}

export interface ChallengeRivalResult {
  success: boolean;
  victory: boolean;
  updatedState: AsyncPvpTournamentState;
  ratingDelta: number;
  rewardGold: number;
  rewardEnergy: number;
  summaryFa: string;
  summaryEn: string;
}

export interface ClaimSeasonRewardResult {
  success: boolean;
  updatedState: AsyncPvpTournamentState;
  rewardGold: number;
  rewardEnergy: number;
  reasonFa: string;
  reasonEn: string;
}

export interface AdvanceSeasonTickResult {
  updatedState: AsyncPvpTournamentState;
  newSeasonStarted: boolean;
  summary: PvpSeasonSummary;
}

export const ASYNC_PVP_CONFIG = {
  initialRating: 1000,
  maxDailyTickets: 5,
  ticketRefillPerYear: 2,
  seasonDurationYears: 6,
  maxDefenseBonusPercent: 40,
  defenseFortifyStepPercent: 8,
  fortifyCostMaterials: 50,
  fortifyCostEnergy: 40,
  refreshRivalsCostGold: 20,
  rivalsCount: 4,
  leaderboardCap: 10,
  recentMatchesCap: 10,
} as const;

interface ArchitectTemplate {
  architectNameFa: string;
  architectNameEn: string;
  architectTag: string;
  planetNameFa: string;
  planetNameEn: string;
}

const RIVAL_TEMPLATES: readonly ArchitectTemplate[] = [
  {
    architectNameFa: 'کیانوش ستاره‌ساز',
    architectNameEn: 'Kianoush Starwright',
    architectTag: 'KIA',
    planetNameFa: 'دژ کیوان',
    planetNameEn: 'Keivan Bastion',
  },
  {
    architectNameFa: 'آریانا اختربان',
    architectNameEn: 'Ariana Astralguard',
    architectTag: 'ARI',
    planetNameFa: 'سپهر نوین',
    planetNameEn: 'Nova Sepehr',
  },
  {
    architectNameFa: 'سهراب رصدگر',
    architectNameEn: 'Sohrab Stargazer',
    architectTag: 'SOH',
    planetNameFa: 'تخت جمشید مدار',
    planetNameEn: 'Orbital Persepolis',
  },
  {
    architectNameFa: 'مهسا شهاب‌پرور',
    architectNameEn: 'Mahsa Meteorforge',
    architectTag: 'MAH',
    planetNameFa: 'نگین کهکشان',
    planetNameEn: 'Galaxy Gem',
  },
  {
    architectNameFa: 'دارا فرمانروا',
    architectNameEn: 'Dara Sovereign',
    architectTag: 'DAR',
    planetNameFa: 'آتشکده آلفا',
    planetNameEn: 'Alpha Pyre',
  },
  {
    architectNameFa: 'نیلوفر ابرنواختر',
    architectNameEn: 'Niloofar Supernova',
    architectTag: 'NIL',
    planetNameFa: 'بهشت زحل',
    planetNameEn: 'Saturn Eden',
  },
  {
    architectNameFa: 'رستم کهکشان‌نورد',
    architectNameEn: 'Rostam Voidrunner',
    architectTag: 'ROS',
    planetNameFa: 'البرز فضایی',
    planetNameEn: 'Cosmic Alborz',
  },
  {
    architectNameFa: 'تارا کیهان‌یار',
    architectNameEn: 'Tara Cosmovoice',
    architectTag: 'TAR',
    planetNameFa: 'واحه وگا',
    planetNameEn: 'Vega Oasis',
  },
];

const GLOBAL_LEADERBOARD_TEMPLATES: ReadonlyArray<{
  id: string;
  displayNameFa: string;
  displayNameEn: string;
  architectTag: string;
  baseRating: number;
  baseWins: number;
  baseLosses: number;
}> = [
  {
    id: 'npc_grand_cyrus',
    displayNameFa: 'کوروش اعظم مداری',
    displayNameEn: 'Cyrus Orbitus',
    architectTag: 'CYR',
    baseRating: 1560,
    baseWins: 18,
    baseLosses: 3,
  },
  {
    id: 'npc_parisa_zenith',
    displayNameFa: 'پریسا اوج‌اختر',
    displayNameEn: 'Parisa Zenith',
    architectTag: 'PAR',
    baseRating: 1380,
    baseWins: 14,
    baseLosses: 5,
  },
  {
    id: 'npc_bardia_aegis',
    displayNameFa: 'بردیا سپردار',
    displayNameEn: 'Bardia Aegis',
    architectTag: 'BAR',
    baseRating: 1210,
    baseWins: 10,
    baseLosses: 6,
  },
  {
    id: 'npc_shirin_nebula',
    displayNameFa: 'شیرین سحابی',
    displayNameEn: 'Shirin Nebula',
    architectTag: 'SHI',
    baseRating: 1085,
    baseWins: 7,
    baseLosses: 5,
  },
  {
    id: 'npc_kavosh_horizon',
    displayNameFa: 'کاوش افق‌پرداز',
    displayNameEn: 'Kavosh Horizon',
    architectTag: 'KAV',
    baseRating: 940,
    baseWins: 4,
    baseLosses: 7,
  },
];

function sanitizeNonNegativeFinite(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, value);
}

function sanitizeNonNegativeInt(value: unknown, fallback = 0): number {
  return Math.floor(sanitizeNonNegativeFinite(value, fallback));
}

function sanitizePositiveInt(value: unknown, fallback = 1): number {
  const num = Math.floor(sanitizeNonNegativeFinite(value, fallback));
  return Math.max(1, num);
}

function sanitizeText(value: unknown, fallback: string): string {
  if (typeof value !== 'string') {
    return fallback;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function createSeededRng(seed: number): () => number {
  let state = (Math.floor(sanitizeNonNegativeFinite(seed, 34)) >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sortAndCapLeaderboard(
  entries: ReadonlyArray<PvpLeaderboardEntry>,
): PvpLeaderboardEntry[] {
  return [...entries]
    .sort((a, b) => {
      if (b.rating !== a.rating) {
        return b.rating - a.rating;
      }
      if (b.wins !== a.wins) {
        return b.wins - a.wins;
      }
      if (a.isPlayer !== b.isPlayer) {
        return a.isPlayer ? -1 : 1;
      }
      return a.id.localeCompare(b.id);
    })
    .slice(0, ASYNC_PVP_CONFIG.leaderboardCap);
}

function generateSeededRivals(
  playerRating: number,
  seasonNumber: number,
  seed: number,
): PvpRivalSnapshot[] {
  const safeRating = sanitizeNonNegativeInt(
    playerRating,
    ASYNC_PVP_CONFIG.initialRating,
  );
  const safeSeason = sanitizePositiveInt(seasonNumber, 1);
  const rng = createSeededRng(seed + safeSeason * 97 + safeRating * 13);

  const offsets = [-110, -25, 65, 160];
  const startIdx = Math.floor(rng() * RIVAL_TEMPLATES.length);

  return offsets.map((ratingOffset, idx) => {
    const template =
      RIVAL_TEMPLATES[(startIdx + idx * 2) % RIVAL_TEMPLATES.length];
    const jitter = Math.round((rng() - 0.5) * 40);
    const rivalRating = Math.max(600, safeRating + ratingOffset + jitter);
    const scaleFactor = rivalRating / 1000;
    const baseDefense = Math.round((110 + idx * 35 + rng() * 35) * scaleFactor);
    const baseFleet = Math.round((105 + idx * 38 + rng() * 35) * scaleFactor);

    return {
      id: `rival_s${safeSeason}_${idx + 1}_${Math.floor(rng() * 9000 + 1000)}`,
      architectNameFa: template.architectNameFa,
      architectNameEn: template.architectNameEn,
      architectTag: template.architectTag,
      planetNameFa: template.planetNameFa,
      planetNameEn: template.planetNameEn,
      planetDefensePower: Math.max(40, baseDefense),
      fleetPower: Math.max(40, baseFleet),
      rating: rivalRating,
      defeatedThisSeason: false,
    };
  });
}

function sanitizeRival(raw: PvpRivalSnapshot, idx: number): PvpRivalSnapshot {
  const template = RIVAL_TEMPLATES[idx % RIVAL_TEMPLATES.length];
  return {
    id: sanitizeText(raw?.id, `rival_fallback_${idx + 1}`),
    architectNameFa: sanitizeText(
      raw?.architectNameFa,
      template.architectNameFa,
    ),
    architectNameEn: sanitizeText(
      raw?.architectNameEn,
      template.architectNameEn,
    ),
    architectTag: sanitizeText(raw?.architectTag, template.architectTag),
    planetNameFa: sanitizeText(raw?.planetNameFa, template.planetNameFa),
    planetNameEn: sanitizeText(raw?.planetNameEn, template.planetNameEn),
    planetDefensePower: Math.max(
      1,
      sanitizeNonNegativeInt(raw?.planetDefensePower, 100),
    ),
    fleetPower: Math.max(1, sanitizeNonNegativeInt(raw?.fleetPower, 100)),
    rating: sanitizeNonNegativeInt(raw?.rating, ASYNC_PVP_CONFIG.initialRating),
    defeatedThisSeason: Boolean(raw?.defeatedThisSeason),
  };
}

function sanitizeLeaderboardEntry(
  raw: PvpLeaderboardEntry,
  idx: number,
): PvpLeaderboardEntry {
  return {
    id: sanitizeText(raw?.id, `lb_entry_${idx + 1}`),
    displayNameFa: sanitizeText(raw?.displayNameFa, 'معمار ناشناس'),
    displayNameEn: sanitizeText(raw?.displayNameEn, 'Unknown Architect'),
    architectTag: sanitizeText(raw?.architectTag, 'ARC'),
    rating: sanitizeNonNegativeInt(raw?.rating, ASYNC_PVP_CONFIG.initialRating),
    wins: sanitizeNonNegativeInt(raw?.wins, 0),
    losses: sanitizeNonNegativeInt(raw?.losses, 0),
    isPlayer: Boolean(raw?.isPlayer),
  };
}

function sanitizeMatchLog(raw: PvpMatchLog, idx: number): PvpMatchLog {
  const mode: PvpBattleMode =
    raw?.mode === 'fleet_clash' ? 'fleet_clash' : 'planet_siege';
  const rawDelta =
    typeof raw?.ratingDelta === 'number' && Number.isFinite(raw.ratingDelta)
      ? Math.round(raw.ratingDelta)
      : 0;
  return {
    id: sanitizeText(raw?.id, `pvp_log_${idx + 1}`),
    opponentNameFa: sanitizeText(raw?.opponentNameFa, 'حریف ناشناس'),
    opponentNameEn: sanitizeText(raw?.opponentNameEn, 'Unknown Rival'),
    mode,
    victory: Boolean(raw?.victory),
    ratingDelta: rawDelta,
    rewardGold: sanitizeNonNegativeInt(raw?.rewardGold, 0),
    seasonNumber: sanitizePositiveInt(raw?.seasonNumber, 1),
    year: sanitizePositiveInt(raw?.year, 1),
  };
}

function sanitizeState(
  state: AsyncPvpTournamentState,
): AsyncPvpTournamentState {
  const maxDailyTickets = ASYNC_PVP_CONFIG.maxDailyTickets;
  const seasonNumber = sanitizePositiveInt(state?.seasonNumber, 1);
  const playerRating = sanitizeNonNegativeInt(
    state?.playerRating,
    ASYNC_PVP_CONFIG.initialRating,
  );
  const seasonWins = sanitizeNonNegativeInt(state?.seasonWins, 0);
  const seasonLosses = sanitizeNonNegativeInt(state?.seasonLosses, 0);
  const winStreak = sanitizeNonNegativeInt(state?.winStreak, 0);
  const dailyTickets = clamp(
    sanitizeNonNegativeInt(state?.dailyTickets, maxDailyTickets),
    0,
    maxDailyTickets,
  );
  const defenseFormationBonusPercent = clamp(
    sanitizeNonNegativeInt(state?.defenseFormationBonusPercent, 0),
    0,
    ASYNC_PVP_CONFIG.maxDefenseBonusPercent,
  );
  const seasonRewardClaimedFor = clamp(
    sanitizeNonNegativeInt(state?.seasonRewardClaimedFor, 0),
    0,
    seasonNumber,
  );

  const rawRivals = Array.isArray(state?.rivals) ? state.rivals : [];
  const rivals =
    rawRivals.length > 0
      ? rawRivals
          .slice(0, ASYNC_PVP_CONFIG.rivalsCount)
          .map((r, i) => sanitizeRival(r, i))
      : generateSeededRivals(playerRating, seasonNumber, 34);

  const rawLeaderboard = Array.isArray(state?.leaderboard)
    ? state.leaderboard
    : [];
  const leaderboard = sortAndCapLeaderboard(
    rawLeaderboard.map((entry, i) => sanitizeLeaderboardEntry(entry, i)),
  );

  const rawMatches = Array.isArray(state?.recentMatches)
    ? state.recentMatches
    : [];
  const recentMatches = rawMatches
    .slice(0, ASYNC_PVP_CONFIG.recentMatchesCap)
    .map((m, i) => sanitizeMatchLog(m, i));

  return {
    seasonNumber,
    playerRating,
    seasonWins,
    seasonLosses,
    winStreak,
    dailyTickets,
    maxDailyTickets,
    defenseFormationBonusPercent,
    rivals,
    leaderboard,
    seasonRewardClaimedFor,
    recentMatches,
  };
}

function upsertPlayerLeaderboardEntry(
  leaderboard: ReadonlyArray<PvpLeaderboardEntry>,
  player: {
    displayNameFa: string;
    displayNameEn: string;
    architectTag: string;
    rating: number;
    wins: number;
    losses: number;
  },
): PvpLeaderboardEntry[] {
  const withoutPlayer = leaderboard.filter(
    (entry) => !entry.isPlayer && entry.id !== 'player',
  );
  const playerEntry: PvpLeaderboardEntry = {
    id: 'player',
    displayNameFa: sanitizeText(player.displayNameFa, 'معمار کیهانی'),
    displayNameEn: sanitizeText(player.displayNameEn, 'Cosmic Architect'),
    architectTag: sanitizeText(player.architectTag, 'YOU'),
    rating: sanitizeNonNegativeInt(
      player.rating,
      ASYNC_PVP_CONFIG.initialRating,
    ),
    wins: sanitizeNonNegativeInt(player.wins, 0),
    losses: sanitizeNonNegativeInt(player.losses, 0),
    isPlayer: true,
  };
  return sortAndCapLeaderboard([...withoutPlayer, playerEntry]);
}

/**
 * Classifies player rating into one of the four seasonal PvP leagues
 * and returns bilingual league metadata and seasonal reward tiers.
 */
export function getPvpLeagueTier(rating: number): PvpLeagueTierInfo {
  const safeRating = sanitizeNonNegativeFinite(rating, 0);

  if (safeRating >= 1500) {
    return {
      tier: 'astral_master',
      tierNameFa: 'استاد اختر',
      tierNameEn: 'Astral Master',
      seasonRewardGold: 420,
      seasonRewardEnergy: 180,
    };
  }

  if (safeRating >= 1250) {
    return {
      tier: 'gold',
      tierNameFa: 'لیگ طلا',
      tierNameEn: 'Gold League',
      seasonRewardGold: 280,
      seasonRewardEnergy: 120,
    };
  }

  if (safeRating >= 1050) {
    return {
      tier: 'silver',
      tierNameFa: 'لیگ نقره',
      tierNameEn: 'Silver League',
      seasonRewardGold: 180,
      seasonRewardEnergy: 80,
    };
  }

  return {
    tier: 'bronze',
    tierNameFa: 'لیگ برنز',
    tierNameEn: 'Bronze League',
    seasonRewardGold: 110,
    seasonRewardEnergy: 45,
  };
}

/**
 * Creates a fresh deterministic initial state for Season 1 Asynchronous PvP.
 */
export function createInitialAsyncPvpState(
  seed = 34,
): AsyncPvpTournamentState {
  const safeSeed = sanitizeNonNegativeInt(seed, 34);
  const rng = createSeededRng(safeSeed);

  const rivals = generateSeededRivals(
    ASYNC_PVP_CONFIG.initialRating,
    1,
    safeSeed,
  );

  const seededGlobalArchitects: PvpLeaderboardEntry[] =
    GLOBAL_LEADERBOARD_TEMPLATES.map((tpl) => {
      const ratingJitter = Math.round((rng() - 0.5) * 30);
      return {
        id: tpl.id,
        displayNameFa: tpl.displayNameFa,
        displayNameEn: tpl.displayNameEn,
        architectTag: tpl.architectTag,
        rating: Math.max(500, tpl.baseRating + ratingJitter),
        wins: tpl.baseWins,
        losses: tpl.baseLosses,
        isPlayer: false,
      };
    });

  const playerEntry: PvpLeaderboardEntry = {
    id: 'player',
    displayNameFa: 'معمار کیهانی',
    displayNameEn: 'Cosmic Architect',
    architectTag: 'YOU',
    rating: ASYNC_PVP_CONFIG.initialRating,
    wins: 0,
    losses: 0,
    isPlayer: true,
  };

  return {
    seasonNumber: 1,
    playerRating: ASYNC_PVP_CONFIG.initialRating,
    seasonWins: 0,
    seasonLosses: 0,
    winStreak: 0,
    dailyTickets: ASYNC_PVP_CONFIG.maxDailyTickets,
    maxDailyTickets: ASYNC_PVP_CONFIG.maxDailyTickets,
    defenseFormationBonusPercent: 0,
    rivals,
    leaderboard: sortAndCapLeaderboard([
      ...seededGlobalArchitects,
      playerEntry,
    ]),
    seasonRewardClaimedFor: 0,
    recentMatches: [],
  };
}

/**
 * Fortifies the player's asynchronous defense formation snapshot (+8%, capped at 40%)
 * in exchange for 50 materials and 40 energy.
 */
export function fortifyDefenseSnapshot(
  state: AsyncPvpTournamentState,
  resources: { materials: number; energy: number },
): FortifyDefenseResult {
  const safeState = sanitizeState(state);
  const safeMaterials = sanitizeNonNegativeFinite(resources?.materials, 0);
  const safeEnergy = sanitizeNonNegativeFinite(resources?.energy, 0);

  if (
    safeState.defenseFormationBonusPercent >=
    ASYNC_PVP_CONFIG.maxDefenseBonusPercent
  ) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: { materials: safeMaterials, energy: safeEnergy },
      reasonFa: 'آرایش دفاعی هم‌اکنون در حداکثر ظرفیت (۴۰٪) قرار دارد.',
      reasonEn: 'Defense formation bonus is already at maximum capacity (40%).',
    };
  }

  if (
    safeMaterials < ASYNC_PVP_CONFIG.fortifyCostMaterials ||
    safeEnergy < ASYNC_PVP_CONFIG.fortifyCostEnergy
  ) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: { materials: safeMaterials, energy: safeEnergy },
      reasonFa: 'مصالح یا انرژی کافی برای تقویت آرایش دفاعی وجود ندارد.',
      reasonEn:
        'Insufficient materials or energy to fortify defense formation.',
    };
  }

  const nextBonus = clamp(
    safeState.defenseFormationBonusPercent +
      ASYNC_PVP_CONFIG.defenseFortifyStepPercent,
    0,
    ASYNC_PVP_CONFIG.maxDefenseBonusPercent,
  );

  const updatedState: AsyncPvpTournamentState = {
    ...safeState,
    defenseFormationBonusPercent: nextBonus,
  };

  return {
    success: true,
    updatedState,
    updatedResources: {
      materials: safeMaterials - ASYNC_PVP_CONFIG.fortifyCostMaterials,
      energy: safeEnergy - ASYNC_PVP_CONFIG.fortifyCostEnergy,
    },
    reasonFa: `آرایش دفاعی ناهمزمان به +${nextBonus}٪ ارتقا یافت.`,
    reasonEn: `Async defense formation fortified to +${nextBonus}%.`,
  };
}

/**
 * Spends 20 gold to deterministically scout 4 fresh rivals scaled around player rating.
 */
export function refreshPvpRivals(
  state: AsyncPvpTournamentState,
  resources: { gold: number },
  seed: number,
): RefreshRivalsResult {
  const safeState = sanitizeState(state);
  const safeGold = sanitizeNonNegativeFinite(resources?.gold, 0);
  const safeSeed = sanitizeNonNegativeInt(seed, 34);

  if (safeGold < ASYNC_PVP_CONFIG.refreshRivalsCostGold) {
    return {
      success: false,
      updatedState: safeState,
      updatedGold: safeGold,
      reasonFa: 'طلای کافی (۲۰ طلا) برای جستجوی حریفان جدید وجود ندارد.',
      reasonEn: 'Insufficient gold (20 gold required) to scout fresh rivals.',
    };
  }

  const freshRivals = generateSeededRivals(
    safeState.playerRating,
    safeState.seasonNumber,
    safeSeed,
  );

  return {
    success: true,
    updatedState: {
      ...safeState,
      rivals: freshRivals,
    },
    updatedGold: safeGold - ASYNC_PVP_CONFIG.refreshRivalsCostGold,
    reasonFa: 'فهرست ۴ حریف جدید در مدار تورنمنت به‌روزرسانی شد.',
    reasonEn: 'Scouted 4 fresh tournament rivals matched to your rating.',
  };
}

/**
 * Executes a deterministic asynchronous PvP challenge (planet siege or fleet clash)
 * against one of the active rivals, updating rating, streak, tickets, leaderboard, and logs.
 */
export function challengeAsyncPvpRival(
  state: AsyncPvpTournamentState,
  rivalId: string,
  mode: PvpBattleMode,
  player: {
    displayNameFa: string;
    displayNameEn: string;
    architectTag: string;
    attackPower: number;
    fleetPower: number;
  },
  currentYear: number,
  seed: number,
): ChallengeRivalResult {
  const safeState = sanitizeState(state);
  const safeYear = sanitizePositiveInt(currentYear, 1);
  const safeSeed = sanitizeNonNegativeInt(seed, 34);
  const safeMode: PvpBattleMode =
    mode === 'fleet_clash' ? 'fleet_clash' : 'planet_siege';

  if (safeState.dailyTickets <= 0) {
    return {
      success: false,
      victory: false,
      updatedState: safeState,
      ratingDelta: 0,
      rewardGold: 0,
      rewardEnergy: 0,
      summaryFa: 'بلیط نبرد روزانه به پایان رسیده است.',
      summaryEn: 'No daily PvP tickets remaining.',
    };
  }

  const normalizedRivalId = typeof rivalId === 'string' ? rivalId.trim() : '';
  const targetRival = safeState.rivals.find((r) => r.id === normalizedRivalId);

  if (!targetRival) {
    return {
      success: false,
      victory: false,
      updatedState: safeState,
      ratingDelta: 0,
      rewardGold: 0,
      rewardEnergy: 0,
      summaryFa: 'حریف انتخاب‌شده در جدول نبرد یافت نشد.',
      summaryEn: 'Selected rival snapshot was not found.',
    };
  }

  if (targetRival.defeatedThisSeason) {
    return {
      success: false,
      victory: false,
      updatedState: safeState,
      ratingDelta: 0,
      rewardGold: 0,
      rewardEnergy: 0,
      summaryFa: 'این حریف پیش‌تر در این فصل شکست خورده است.',
      summaryEn: 'This rival has already been defeated this season.',
    };
  }

  const safeAttackPower = Math.max(
    1,
    sanitizeNonNegativeFinite(player?.attackPower, 1),
  );
  const safeFleetPower = Math.max(
    1,
    sanitizeNonNegativeFinite(player?.fleetPower, 1),
  );
  const displayNameFa = sanitizeText(player?.displayNameFa, 'معمار کیهانی');
  const displayNameEn = sanitizeText(
    player?.displayNameEn,
    'Cosmic Architect',
  );
  const architectTag = sanitizeText(player?.architectTag, 'YOU');

  const rng = createSeededRng(
    safeSeed + safeYear * 31 + safeState.seasonWins * 17 + safeState.seasonLosses * 11,
  );
  const seededFactor = 0.9 + rng() * 0.2;

  const playerEffectivePower =
    safeMode === 'planet_siege'
      ? safeAttackPower * seededFactor
      : safeFleetPower * seededFactor;
  const rivalDefenseOrFleet =
    safeMode === 'planet_siege'
      ? targetRival.planetDefensePower
      : targetRival.fleetPower;

  const victory = playerEffectivePower >= rivalDefenseOrFleet;

  let ratingDelta: number;
  let rewardGold: number;
  let rewardEnergy: number;
  let nextWins = safeState.seasonWins;
  let nextLosses = safeState.seasonLosses;
  let nextStreak = safeState.winStreak;

  if (victory) {
    const ratingGapBonus = Math.round(
      Math.max(0, (targetRival.rating - safeState.playerRating) / 25),
    );
    const streakBonus = Math.min(8, safeState.winStreak * 2);
    const seededGain = Math.floor(rng() * 6);
    ratingDelta = clamp(25 + ratingGapBonus + streakBonus + seededGain, 25, 45);
    rewardGold = clamp(
      45 + ratingGapBonus * 4 + streakBonus * 3 + Math.floor(rng() * 16),
      45,
      95,
    );
    rewardEnergy = clamp(
      15 + ratingGapBonus * 2 + Math.floor(rng() * 11),
      15,
      35,
    );
    nextWins += 1;
    nextStreak += 1;
  } else {
    ratingDelta = -15;
    rewardGold = 10;
    rewardEnergy = 0;
    nextLosses += 1;
    nextStreak = 0;
  }

  const nextRating = Math.max(0, safeState.playerRating + ratingDelta);
  const nextRivals = safeState.rivals.map((r) =>
    r.id === targetRival.id && victory
      ? { ...r, defeatedThisSeason: true }
      : r,
  );

  const nextLeaderboard = upsertPlayerLeaderboardEntry(safeState.leaderboard, {
    displayNameFa,
    displayNameEn,
    architectTag,
    rating: nextRating,
    wins: nextWins,
    losses: nextLosses,
  });

  const matchLog: PvpMatchLog = {
    id: `pvp_s${safeState.seasonNumber}_y${safeYear}_${nextWins + nextLosses}_${Math.floor(rng() * 9000 + 1000)}`,
    opponentNameFa: targetRival.architectNameFa,
    opponentNameEn: targetRival.architectNameEn,
    mode: safeMode,
    victory,
    ratingDelta,
    rewardGold,
    seasonNumber: safeState.seasonNumber,
    year: safeYear,
  };

  const recentMatches = [matchLog, ...safeState.recentMatches].slice(
    0,
    ASYNC_PVP_CONFIG.recentMatchesCap,
  );

  const updatedState: AsyncPvpTournamentState = {
    ...safeState,
    playerRating: nextRating,
    seasonWins: nextWins,
    seasonLosses: nextLosses,
    winStreak: nextStreak,
    dailyTickets: Math.max(0, safeState.dailyTickets - 1),
    rivals: nextRivals,
    leaderboard: nextLeaderboard,
    recentMatches,
  };

  const modeLabelFa =
    safeMode === 'planet_siege' ? 'محاصره سیاره' : 'نبرد ناوگان';
  const modeLabelEn =
    safeMode === 'planet_siege' ? 'Planet Siege' : 'Fleet Clash';

  const summaryFa = victory
    ? `پیروزی در ${modeLabelFa} برابر ${targetRival.architectNameFa}! (+${ratingDelta} امتیاز، +${rewardGold} طلا)`
    : `شکست در ${modeLabelFa} برابر ${targetRival.architectNameFa}. (${ratingDelta} امتیاز، +${rewardGold} طلا جبرانی)`;

  const summaryEn = victory
    ? `Victory in ${modeLabelEn} against ${targetRival.architectNameEn}! (+${ratingDelta} rating, +${rewardGold} gold)`
    : `Defeat in ${modeLabelEn} against ${targetRival.architectNameEn}. (${ratingDelta} rating, +${rewardGold} consolation gold)`;

  return {
    success: true,
    victory,
    updatedState,
    ratingDelta,
    rewardGold,
    rewardEnergy,
    summaryFa,
    summaryEn,
  };
}

/**
 * Claims the seasonal tournament reward once per season after achieving at least 1 win.
 */
export function claimSeasonalTournamentReward(
  state: AsyncPvpTournamentState,
  currentYear: number,
): ClaimSeasonRewardResult {
  const safeState = sanitizeState(state);
  const safeYear = sanitizePositiveInt(currentYear, 1);

  if (safeState.seasonWins < 1) {
    return {
      success: false,
      updatedState: safeState,
      rewardGold: 0,
      rewardEnergy: 0,
      reasonFa: 'برای دریافت پاداش فصل حداقل ۱ پیروزی لازم است.',
      reasonEn: 'At least 1 season win is required to claim seasonal rewards.',
    };
  }

  if (safeState.seasonRewardClaimedFor >= safeState.seasonNumber) {
    return {
      success: false,
      updatedState: safeState,
      rewardGold: 0,
      rewardEnergy: 0,
      reasonFa: 'پاداش این فصل پیش‌تر دریافت شده است.',
      reasonEn: 'Reward for the current season has already been claimed.',
    };
  }

  const tierInfo = getPvpLeagueTier(safeState.playerRating);

  return {
    success: true,
    updatedState: {
      ...safeState,
      seasonRewardClaimedFor: safeState.seasonNumber,
    },
    rewardGold: tierInfo.seasonRewardGold,
    rewardEnergy: tierInfo.seasonRewardEnergy,
    reasonFa: `پاداش ${tierInfo.tierNameFa} (فصل ${safeState.seasonNumber} · سال ${safeYear}) دریافت شد.`,
    reasonEn: `Claimed ${tierInfo.tierNameEn} rewards (Season ${safeState.seasonNumber} · Year ${safeYear}).`,
  };
}

/**
 * Evaluates current seasonal league tier, player global rank, win rate, and claim eligibility.
 */
export function evaluatePvpSeasonSummary(
  state: AsyncPvpTournamentState,
): PvpSeasonSummary {
  const safeState = sanitizeState(state);
  const tierInfo = getPvpLeagueTier(safeState.playerRating);

  const sorted = sortAndCapLeaderboard(safeState.leaderboard);
  const playerIdx = sorted.findIndex((e) => e.isPlayer || e.id === 'player');
  const playerGlobalRank =
    playerIdx >= 0
      ? playerIdx + 1
      : sorted.filter((e) => e.rating > safeState.playerRating).length + 1;

  const totalMatches = safeState.seasonWins + safeState.seasonLosses;
  const winRatePercent =
    totalMatches === 0
      ? 0
      : clamp(Math.round((safeState.seasonWins / totalMatches) * 100), 0, 100);

  const canClaimSeasonReward =
    safeState.seasonWins >= 1 &&
    safeState.seasonRewardClaimedFor < safeState.seasonNumber;

  return {
    tier: tierInfo.tier,
    tierNameFa: tierInfo.tierNameFa,
    tierNameEn: tierInfo.tierNameEn,
    playerGlobalRank,
    winRatePercent,
    seasonRewardGold: tierInfo.seasonRewardGold,
    seasonRewardEnergy: tierInfo.seasonRewardEnergy,
    canClaimSeasonReward,
  };
}

/**
 * Advances yearly asynchronous PvP state: refills +2 daily tickets and executes
 * a seasonal rollover every 6 years (soft rating reset, fresh rivals, full tickets).
 */
export function advancePvpSeasonTick(
  state: AsyncPvpTournamentState,
  currentYear: number,
  seed: number,
): AdvanceSeasonTickResult {
  const safeState = sanitizeState(state);
  const safeYear = sanitizeNonNegativeInt(currentYear, 1);
  const safeSeed = sanitizeNonNegativeInt(seed, 34);

  const isRollover =
    safeYear > 0 && safeYear % ASYNC_PVP_CONFIG.seasonDurationYears === 0;

  if (!isRollover) {
    const refilledTickets = clamp(
      safeState.dailyTickets + ASYNC_PVP_CONFIG.ticketRefillPerYear,
      0,
      safeState.maxDailyTickets,
    );
    const updatedState: AsyncPvpTournamentState = {
      ...safeState,
      dailyTickets: refilledTickets,
    };
    return {
      updatedState,
      newSeasonStarted: false,
      summary: evaluatePvpSeasonSummary(updatedState),
    };
  }

  const nextSeasonNumber = safeState.seasonNumber + 1;
  const softResetRating = Math.max(
    0,
    Math.round(
      ASYNC_PVP_CONFIG.initialRating +
        (safeState.playerRating - ASYNC_PVP_CONFIG.initialRating) * 0.5,
    ),
  );

  const freshRivals = generateSeededRivals(
    softResetRating,
    nextSeasonNumber,
    safeSeed + safeYear * 19,
  );

  const existingPlayer = safeState.leaderboard.find(
    (e) => e.isPlayer || e.id === 'player',
  );
  const nextLeaderboard = upsertPlayerLeaderboardEntry(safeState.leaderboard, {
    displayNameFa: existingPlayer?.displayNameFa ?? 'معمار کیهانی',
    displayNameEn: existingPlayer?.displayNameEn ?? 'Cosmic Architect',
    architectTag: existingPlayer?.architectTag ?? 'YOU',
    rating: softResetRating,
    wins: 0,
    losses: 0,
  });

  const updatedState: AsyncPvpTournamentState = {
    ...safeState,
    seasonNumber: nextSeasonNumber,
    playerRating: softResetRating,
    seasonWins: 0,
    seasonLosses: 0,
    winStreak: 0,
    dailyTickets: safeState.maxDailyTickets,
    rivals: freshRivals,
    leaderboard: nextLeaderboard,
  };

  return {
    updatedState,
    newSeasonStarted: true,
    summary: evaluatePvpSeasonSummary(updatedState),
  };
}
