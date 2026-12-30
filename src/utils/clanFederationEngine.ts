export type ClanMemberRole = 'founder' | 'commander' | 'ally';

export type SuggestedFederationId =
  | 'astral_pact'
  | 'dawn_vanguard'
  | 'dao_concord';

export interface SuggestedFederationSpec {
  id: SuggestedFederationId;
  nameFa: string;
  nameEn: string;
  tag: string;
  startingStationLevel: number;
  baseMembersCount: number;
}

export interface ClanMemberEntity {
  id: string;
  displayName: string;
  architectTag: string;
  role: ClanMemberRole;
  power: number;
  contributedPoints: number;
}

export interface ClanActivityLog {
  id: string;
  titleFa: string;
  titleEn: string;
  year: number;
}

export interface ClanFederationState {
  inClan: boolean;
  clanId: string;
  clanName: string;
  clanTag: string;
  stationLevel: number;
  stationProgress: number;
  clanPrestige: number;
  cohesionPercent: number;
  militaryAidDispatched: number;
  members: ClanMemberEntity[];
  recentLogs: ClanActivityLog[];
}

export interface ClanFederationSummary {
  rankFa: string;
  rankEn: string;
  memberCount: number;
  maxMembers: number;
  totalFederationPower: number;
  combatSupportBonusPercent: number;
  defenseSupportBonusPercent: number;
  expectedYearlyDividendGold: number;
}

export interface FoundClanInput {
  clanName: string;
  clanTag: string;
  founderName: string;
  founderTag: string;
  founderPower: number;
}

export interface FoundClanResult {
  success: boolean;
  updatedState: ClanFederationState;
  updatedGold: number;
  reasonFa: string;
  reasonEn: string;
}

export interface JoinFederationPlayerInput {
  displayName: string;
  architectTag: string;
  power: number;
}

export interface JoinFederationResult {
  success: boolean;
  updatedState: ClanFederationState;
  reasonFa: string;
  reasonEn: string;
}

export interface LeaveClanResult {
  success: boolean;
  updatedState: ClanFederationState;
  reasonFa: string;
  reasonEn: string;
}

export interface RecruitMemberResult {
  success: boolean;
  updatedState: ClanFederationState;
  recruitedMember: ClanMemberEntity | null;
  reasonFa: string;
  reasonEn: string;
}

export interface ContributeStationResult {
  success: boolean;
  updatedState: ClanFederationState;
  updatedResources: { materials: number; energy: number };
  leveledUp: boolean;
  reasonFa: string;
  reasonEn: string;
}

export interface DispatchAidResult {
  success: boolean;
  updatedState: ClanFederationState;
  updatedResources: { energy: number; gold: number };
  reciprocityGold: number;
  reasonFa: string;
  reasonEn: string;
}

export interface ClanFederationTickResult {
  updatedState: ClanFederationState;
  federationDividendGold: number;
  stationLeveledUp: boolean;
  summary: ClanFederationSummary;
}

export const FOUND_CLAN_GOLD_COST = 100;
export const STATION_CONTRIBUTION_MATERIALS_COST = 60;
export const STATION_CONTRIBUTION_ENERGY_COST = 40;
export const MILITARY_AID_ENERGY_COST = 35;
export const MILITARY_AID_GOLD_COST = 40;
export const MAX_STATION_LEVEL = 10;
export const MAX_ACTIVITY_LOGS = 10;

export const SUGGESTED_FEDERATIONS: SuggestedFederationSpec[] = [
  {
    id: 'astral_pact',
    nameFa: 'پیمان اختر',
    nameEn: 'Astral Pact',
    tag: 'AST',
    startingStationLevel: 2,
    baseMembersCount: 3,
  },
  {
    id: 'dawn_vanguard',
    nameFa: 'گارد سپیده‌دم',
    nameEn: 'Dawn Vanguard',
    tag: 'DWN',
    startingStationLevel: 3,
    baseMembersCount: 4,
  },
  {
    id: 'dao_concord',
    nameFa: 'آکادمی دائو',
    nameEn: 'Dao Concord',
    tag: 'DAO',
    startingStationLevel: 4,
    baseMembersCount: 5,
  },
];

const SEEDED_ALLY_NAMES = [
  'ستاره کاویانی',
  'آرش کیهانی',
  'مهرداد اختر',
  'آتوسا نور',
  'فرهاد سپهر',
  'سروش دائو',
  'نازنین آذر',
  'بهرام مدار',
];

function sanitizeFiniteNumber(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Object.is(value, -0) ? 0 : value;
}

function sanitizeNonNegativeInt(value: unknown, fallback = 0): number {
  const num = sanitizeFiniteNumber(value, fallback);
  if (num < 0) return 0;
  return Math.floor(num);
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function deterministicHash(seed: number, salt = 0): number {
  const safeSeed = Math.floor(sanitizeFiniteNumber(seed, 1));
  const safeSalt = Math.floor(sanitizeFiniteNumber(salt, 0));
  let x = (safeSeed ^ (safeSalt * 0x9e3779b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

function deterministicRange(
  seed: number,
  salt: number,
  min: number,
  max: number,
): number {
  if (max <= min) return min;
  const span = max - min + 1;
  return min + (deterministicHash(seed, salt) % span);
}

function sanitizeString(value: unknown, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function sanitizeMember(raw: ClanMemberEntity): ClanMemberEntity {
  const role: ClanMemberRole =
    raw?.role === 'founder' || raw?.role === 'commander' || raw?.role === 'ally'
      ? raw.role
      : 'ally';
  return {
    id: sanitizeString(raw?.id, 'member_unknown'),
    displayName: sanitizeString(raw?.displayName, 'معمار ناشناس'),
    architectTag: sanitizeString(raw?.architectTag, 'ARC-0000'),
    role,
    power: sanitizeNonNegativeInt(raw?.power, 10),
    contributedPoints: sanitizeNonNegativeInt(raw?.contributedPoints, 0),
  };
}

function sanitizeLogs(logs: unknown): ClanActivityLog[] {
  if (!Array.isArray(logs)) return [];
  return logs.slice(0, MAX_ACTIVITY_LOGS).map((entry, idx) => ({
    id: sanitizeString(entry?.id, `log_${idx}`),
    titleFa: sanitizeString(entry?.titleFa, 'رویداد اتحادیه'),
    titleEn: sanitizeString(entry?.titleEn, 'Federation event'),
    year: sanitizeNonNegativeInt(entry?.year, 1),
  }));
}

function sanitizeState(
  state: ClanFederationState | null | undefined,
): ClanFederationState {
  if (!state || typeof state !== 'object') {
    return createInitialClanFederationState();
  }
  const inClan = Boolean(state.inClan);
  const stationLevel = clamp(
    Math.floor(sanitizeFiniteNumber(state.stationLevel, 1)),
    1,
    MAX_STATION_LEVEL,
  );
  const stationProgress =
    stationLevel >= MAX_STATION_LEVEL
      ? 0
      : clamp(Math.floor(sanitizeFiniteNumber(state.stationProgress, 0)), 0, 100);

  return {
    inClan,
    clanId: inClan ? sanitizeString(state.clanId, 'clan_default') : '',
    clanName: inClan ? sanitizeString(state.clanName, 'اتحادیه کیهانی') : '',
    clanTag: inClan ? sanitizeString(state.clanTag, 'FED') : '',
    stationLevel,
    stationProgress,
    clanPrestige: sanitizeNonNegativeInt(state.clanPrestige, 0),
    cohesionPercent: clamp(
      Math.floor(sanitizeFiniteNumber(state.cohesionPercent, 50)),
      0,
      100,
    ),
    militaryAidDispatched: sanitizeNonNegativeInt(
      state.militaryAidDispatched,
      0,
    ),
    members: Array.isArray(state.members)
      ? state.members.map(sanitizeMember)
      : [],
    recentLogs: sanitizeLogs(state.recentLogs),
  };
}

function prependLog(
  logs: ClanActivityLog[],
  entry: ClanActivityLog,
): ClanActivityLog[] {
  return [entry, ...logs].slice(0, MAX_ACTIVITY_LOGS);
}

function generateArchitectTag(seed: number, salt: number): string {
  const num = deterministicRange(seed, salt, 1000, 9999);
  return `ARC-${num}`;
}

function pickSeededAllyName(seed: number, salt: number): string {
  const idx = deterministicHash(seed, salt) % SEEDED_ALLY_NAMES.length;
  return SEEDED_ALLY_NAMES[idx] ?? 'ستاره کاویانی';
}

export function createInitialClanFederationState(): ClanFederationState {
  return {
    inClan: false,
    clanId: '',
    clanName: '',
    clanTag: '',
    stationLevel: 1,
    stationProgress: 0,
    clanPrestige: 0,
    cohesionPercent: 50,
    militaryAidDispatched: 0,
    members: [],
    recentLogs: [],
  };
}

export function getClanMemberCapacity(stationLevel: number): number {
  const safeLevel = clamp(
    Math.floor(sanitizeFiniteNumber(stationLevel, 1)),
    1,
    MAX_STATION_LEVEL,
  );
  return 4 + safeLevel * 2;
}

export function foundClanFederation(
  state: ClanFederationState,
  input: FoundClanInput,
  resources: { gold: number },
  currentYear: number,
  seed: number,
): FoundClanResult {
  const safeState = sanitizeState(state);
  const safeGold = sanitizeNonNegativeInt(resources?.gold, 0);
  const safeYear = sanitizeNonNegativeInt(currentYear, 1);
  const safeSeed = Math.floor(sanitizeFiniteNumber(seed, 1));

  if (safeState.inClan) {
    return {
      success: false,
      updatedState: safeState,
      updatedGold: safeGold,
      reasonFa: 'شما هم‌اکنون عضو یک فدراسیون هستید.',
      reasonEn: 'You are already a member of a federation.',
    };
  }

  const trimmedName =
    typeof input?.clanName === 'string' ? input.clanName.trim() : '';
  const trimmedTag =
    typeof input?.clanTag === 'string'
      ? input.clanTag.trim().toUpperCase()
      : '';

  if (trimmedName.length < 2 || trimmedName.length > 24) {
    return {
      success: false,
      updatedState: safeState,
      updatedGold: safeGold,
      reasonFa: 'نام اتحادیه باید بین ۲ تا ۲۴ نویسه باشد.',
      reasonEn: 'Federation name must be between 2 and 24 characters.',
    };
  }

  if (trimmedTag.length < 2 || trimmedTag.length > 5) {
    return {
      success: false,
      updatedState: safeState,
      updatedGold: safeGold,
      reasonFa: 'نشان (تگ) اتحادیه باید بین ۲ تا ۵ نویسه باشد.',
      reasonEn: 'Federation tag must be between 2 and 5 characters.',
    };
  }

  if (safeGold < FOUND_CLAN_GOLD_COST) {
    return {
      success: false,
      updatedState: safeState,
      updatedGold: safeGold,
      reasonFa: 'طلای کافی برای تأسیس اتحادیه ندارید (۱۰۰ طلا نیاز است).',
      reasonEn: 'Insufficient gold to found a federation (100 gold required).',
    };
  }

  const founderName = sanitizeString(input?.founderName, 'معمار بنیان‌گذار');
  const founderTag = sanitizeString(
    input?.founderTag,
    generateArchitectTag(safeSeed, 1),
  );
  const founderPower = Math.max(
    1,
    sanitizeNonNegativeInt(input?.founderPower, 50),
  );

  const clanHash = deterministicHash(safeSeed, safeYear + trimmedTag.length);
  const clanId = `clan_${trimmedTag.toLowerCase()}_${clanHash.toString(36)}`;

  const founderMember: ClanMemberEntity = {
    id: 'player_founder',
    displayName: founderName,
    architectTag: founderTag,
    role: 'founder',
    power: founderPower,
    contributedPoints: 0,
  };

  const starterAlly: ClanMemberEntity = {
    id: `ally_starter_${(clanHash % 10000).toString(36)}`,
    displayName: pickSeededAllyName(safeSeed, 11),
    architectTag: generateArchitectTag(safeSeed, 12),
    role: 'ally',
    power: deterministicRange(safeSeed, 13, 35, 75),
    contributedPoints: 0,
  };

  const logEntry: ClanActivityLog = {
    id: `log_found_${safeYear}_${clanHash.toString(36)}`,
    titleFa: `اتحادیه [${trimmedTag}] ${trimmedName} با همراهی نخستین متحد بنیان‌گذاری شد.`,
    titleEn: `Founded federation [${trimmedTag}] ${trimmedName} with starter ally.`,
    year: safeYear,
  };

  const updatedState: ClanFederationState = {
    inClan: true,
    clanId,
    clanName: trimmedName,
    clanTag: trimmedTag,
    stationLevel: 1,
    stationProgress: 0,
    clanPrestige: 25,
    cohesionPercent: 70,
    militaryAidDispatched: 0,
    members: [founderMember, starterAlly],
    recentLogs: prependLog(safeState.recentLogs, logEntry),
  };

  return {
    success: true,
    updatedState,
    updatedGold: safeGold - FOUND_CLAN_GOLD_COST,
    reasonFa: 'اتحادیه جدید با موفقیت تأسیس شد.',
    reasonEn: 'New federation founded successfully.',
  };
}

export function joinSuggestedFederation(
  state: ClanFederationState,
  federationId: SuggestedFederationId,
  player: JoinFederationPlayerInput,
  currentYear: number,
  seed: number,
): JoinFederationResult {
  const safeState = sanitizeState(state);
  const safeYear = sanitizeNonNegativeInt(currentYear, 1);
  const safeSeed = Math.floor(sanitizeFiniteNumber(seed, 1));

  if (safeState.inClan) {
    return {
      success: false,
      updatedState: safeState,
      reasonFa: 'پیش از پیوستن به فدراسیون جدید باید از اتحادیه فعلی خارج شوید.',
      reasonEn: 'Leave your current federation before joining another.',
    };
  }

  const spec = SUGGESTED_FEDERATIONS.find((item) => item.id === federationId);
  if (!spec) {
    return {
      success: false,
      updatedState: safeState,
      reasonFa: 'فدراسیون انتخاب‌شده معتبر نیست.',
      reasonEn: 'Selected federation is not recognized.',
    };
  }

  const capacity = getClanMemberCapacity(spec.startingStationLevel);
  const seededAllyCount = Math.min(
    Math.max(1, spec.baseMembersCount),
    Math.max(1, capacity - 1),
  );

  const members: ClanMemberEntity[] = [];
  for (let i = 0; i < seededAllyCount; i += 1) {
    const salt = (i + 1) * 31 + spec.startingStationLevel * 7;
    members.push({
      id: `fed_${spec.id}_ally_${i + 1}`,
      displayName: pickSeededAllyName(safeSeed, salt),
      architectTag: generateArchitectTag(safeSeed, salt + 1),
      role: i === 0 ? 'founder' : 'ally',
      power: deterministicRange(
        safeSeed,
        salt + 2,
        45 + spec.startingStationLevel * 12,
        95 + spec.startingStationLevel * 18,
      ),
      contributedPoints: deterministicRange(safeSeed, salt + 3, 20, 140),
    });
  }

  const playerMember: ClanMemberEntity = {
    id: 'player_commander',
    displayName: sanitizeString(player?.displayName, 'معمار فرمانده'),
    architectTag: sanitizeString(
      player?.architectTag,
      generateArchitectTag(safeSeed, 99),
    ),
    role: 'commander',
    power: Math.max(1, sanitizeNonNegativeInt(player?.power, 50)),
    contributedPoints: 0,
  };
  members.push(playerMember);

  const joinHash = deterministicHash(safeSeed, safeYear + seededAllyCount);
  const logEntry: ClanActivityLog = {
    id: `log_join_${safeYear}_${joinHash.toString(36)}`,
    titleFa: `به فدراسیون [${spec.tag}] ${spec.nameFa} با رتبه فرمانده پیوستید.`,
    titleEn: `Joined [${spec.tag}] ${spec.nameEn} as Commander.`,
    year: safeYear,
  };

  const updatedState: ClanFederationState = {
    inClan: true,
    clanId: `fed_${spec.id}`,
    clanName: `${spec.nameFa} (${spec.nameEn})`,
    clanTag: spec.tag,
    stationLevel: spec.startingStationLevel,
    stationProgress: 0,
    clanPrestige: spec.startingStationLevel * 35,
    cohesionPercent: 75,
    militaryAidDispatched: 0,
    members,
    recentLogs: prependLog(safeState.recentLogs, logEntry),
  };

  return {
    success: true,
    updatedState,
    reasonFa: `به ${spec.nameFa} پیوستید.`,
    reasonEn: `Joined ${spec.nameEn}.`,
  };
}

export function leaveClanFederation(
  state: ClanFederationState,
  currentYear: number,
): LeaveClanResult {
  const safeState = sanitizeState(state);
  const safeYear = sanitizeNonNegativeInt(currentYear, 1);

  if (!safeState.inClan) {
    return {
      success: false,
      updatedState: safeState,
      reasonFa: 'شما در حال حاضر عضو هیچ اتحادیه‌ای نیستید.',
      reasonEn: 'You are not currently in any federation.',
    };
  }

  const logEntry: ClanActivityLog = {
    id: `log_leave_${safeYear}_${safeState.recentLogs.length + 1}`,
    titleFa: `از اتحادیه [${safeState.clanTag}] ${safeState.clanName} خارج شدید.`,
    titleEn: `Departed from [${safeState.clanTag}] ${safeState.clanName}.`,
    year: safeYear,
  };

  const updatedState: ClanFederationState = {
    ...createInitialClanFederationState(),
    recentLogs: prependLog(safeState.recentLogs, logEntry),
  };

  return {
    success: true,
    updatedState,
    reasonFa: 'با موفقیت از اتحادیه خارج شدید.',
    reasonEn: 'Left the federation cleanly.',
  };
}

export function recruitClanMember(
  state: ClanFederationState,
  friendName: string,
  currentYear: number,
  seed: number,
): RecruitMemberResult {
  const safeState = sanitizeState(state);
  const safeYear = sanitizeNonNegativeInt(currentYear, 1);
  const safeSeed = Math.floor(sanitizeFiniteNumber(seed, 1));

  if (!safeState.inClan) {
    return {
      success: false,
      updatedState: safeState,
      recruitedMember: null,
      reasonFa: 'برای دعوت دوستان ابتدا باید عضو یک اتحادیه باشید.',
      reasonEn: 'Join or found a federation before recruiting friends.',
    };
  }

  const trimmedFriend = typeof friendName === 'string' ? friendName.trim() : '';
  if (trimmedFriend.length < 2 || trimmedFriend.length > 24) {
    return {
      success: false,
      updatedState: safeState,
      recruitedMember: null,
      reasonFa: 'نام دوست باید بین ۲ تا ۲۴ نویسه باشد.',
      reasonEn: 'Friend name must be between 2 and 24 characters.',
    };
  }

  const capacity = getClanMemberCapacity(safeState.stationLevel);
  if (safeState.members.length >= capacity) {
    return {
      success: false,
      updatedState: safeState,
      recruitedMember: null,
      reasonFa: 'ظرفیت اعضای ایستگاه اتحادیه تکمیل است. ایستگاه را ارتقا دهید.',
      reasonEn:
        'Federation member capacity is full. Upgrade the shared station.',
    };
  }

  const salt = safeState.members.length * 41 + trimmedFriend.length * 13;
  const hash = deterministicHash(safeSeed, salt);
  const recruitedMember: ClanMemberEntity = {
    id: `ally_${safeState.members.length + 1}_${(hash % 100000).toString(36)}`,
    displayName: trimmedFriend,
    architectTag: generateArchitectTag(safeSeed, salt + 3),
    role: 'ally',
    power: deterministicRange(
      safeSeed,
      salt + 7,
      40 + safeState.stationLevel * 10,
      90 + safeState.stationLevel * 15,
    ),
    contributedPoints: 0,
  };

  const logEntry: ClanActivityLog = {
    id: `log_recruit_${safeYear}_${hash.toString(36)}`,
    titleFa: `معمار ${trimmedFriend} به عنوان متحد به اتحادیه پیوست.`,
    titleEn: `Architect ${trimmedFriend} joined the federation as an ally.`,
    year: safeYear,
  };

  const updatedState: ClanFederationState = {
    ...safeState,
    cohesionPercent: clamp(safeState.cohesionPercent + 4, 0, 100),
    clanPrestige: safeState.clanPrestige + 10,
    members: [...safeState.members, recruitedMember],
    recentLogs: prependLog(safeState.recentLogs, logEntry),
  };

  return {
    success: true,
    updatedState,
    recruitedMember,
    reasonFa: `${trimmedFriend} به اتحادیه اضافه شد.`,
    reasonEn: `${trimmedFriend} recruited to the federation.`,
  };
}

export function contributeToSharedStation(
  state: ClanFederationState,
  resources: { materials: number; energy: number },
  currentYear: number,
): ContributeStationResult {
  const safeState = sanitizeState(state);
  const safeMaterials = sanitizeNonNegativeInt(resources?.materials, 0);
  const safeEnergy = sanitizeNonNegativeInt(resources?.energy, 0);
  const safeYear = sanitizeNonNegativeInt(currentYear, 1);

  if (!safeState.inClan) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: { materials: safeMaterials, energy: safeEnergy },
      leveledUp: false,
      reasonFa: 'برای ساخت ایستگاه مشترک ابتدا وارد یک اتحادیه شوید.',
      reasonEn: 'Join or found a federation to build a shared station.',
    };
  }

  if (safeState.stationLevel >= MAX_STATION_LEVEL) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: { materials: safeMaterials, energy: safeEnergy },
      leveledUp: false,
      reasonFa: 'ایستگاه فضایی اتحادیه به حداکثر سطح (۱۰) رسیده است.',
      reasonEn: 'The shared space station is already at max level (10).',
    };
  }

  if (
    safeMaterials < STATION_CONTRIBUTION_MATERIALS_COST ||
    safeEnergy < STATION_CONTRIBUTION_ENERGY_COST
  ) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: { materials: safeMaterials, energy: safeEnergy },
      leveledUp: false,
      reasonFa: 'مصالح یا انرژی کافی برای مشارکت در ایستگاه ندارید.',
      reasonEn: 'Insufficient materials or energy to build the station.',
    };
  }

  const nextResources = {
    materials: safeMaterials - STATION_CONTRIBUTION_MATERIALS_COST,
    energy: safeEnergy - STATION_CONTRIBUTION_ENERGY_COST,
  };

  const rawProgress = safeState.stationProgress + 35;
  let leveledUp = false;
  let nextLevel = safeState.stationLevel;
  let nextProgress = rawProgress;

  if (rawProgress >= 100) {
    leveledUp = true;
    nextLevel = Math.min(MAX_STATION_LEVEL, safeState.stationLevel + 1);
    nextProgress = nextLevel >= MAX_STATION_LEVEL ? 0 : rawProgress - 100;
  }

  const prestigeGain = leveledUp ? 35 : 15;
  const updatedMembers = safeState.members.map((member, index) => {
    const isPlayerMember =
      member.id === 'player_founder' ||
      member.id === 'player_commander' ||
      member.role === 'commander' ||
      (member.role === 'founder' && index === 0);
    if (!isPlayerMember) return member;
    return {
      ...member,
      contributedPoints: member.contributedPoints + 35,
    };
  });

  const logEntry: ClanActivityLog = {
    id: `log_station_${safeYear}_${nextLevel}_${nextProgress}`,
    titleFa: leveledUp
      ? `ایستگاه فضایی اتحادیه به سطح ${nextLevel} ارتقا یافت!`
      : `مشارکت در ساخت ایستگاه فضایی مشترک (+۳۵٪ پیشرفت).`,
    titleEn: leveledUp
      ? `Shared space station upgraded to Level ${nextLevel}!`
      : `Contributed to shared space station (+35% progress).`,
    year: safeYear,
  };

  const updatedState: ClanFederationState = {
    ...safeState,
    stationLevel: nextLevel,
    stationProgress: nextProgress,
    clanPrestige: safeState.clanPrestige + prestigeGain,
    cohesionPercent: clamp(safeState.cohesionPercent + 5, 0, 100),
    members: updatedMembers,
    recentLogs: prependLog(safeState.recentLogs, logEntry),
  };

  return {
    success: true,
    updatedState,
    updatedResources: nextResources,
    leveledUp,
    reasonFa: leveledUp
      ? `ایستگاه به سطح ${nextLevel} ارتقا یافت.`
      : 'مشارکت در ایستگاه ثبت شد.',
    reasonEn: leveledUp
      ? `Station upgraded to Level ${nextLevel}.`
      : 'Station contribution recorded.',
  };
}

export function dispatchMilitaryAid(
  state: ClanFederationState,
  targetMemberId: string,
  resources: { energy: number; gold: number },
  currentYear: number,
  seed: number,
): DispatchAidResult {
  const safeState = sanitizeState(state);
  const safeEnergy = sanitizeNonNegativeInt(resources?.energy, 0);
  const safeGold = sanitizeNonNegativeInt(resources?.gold, 0);
  const safeYear = sanitizeNonNegativeInt(currentYear, 1);
  const safeSeed = Math.floor(sanitizeFiniteNumber(seed, 1));

  if (!safeState.inClan) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: { energy: safeEnergy, gold: safeGold },
      reciprocityGold: 0,
      reasonFa: 'برای اعزام کمک نظامی ابتدا عضو یک اتحادیه شوید.',
      reasonEn: 'Join or found a federation before dispatching military aid.',
    };
  }

  const trimmedTargetId =
    typeof targetMemberId === 'string' ? targetMemberId.trim() : '';
  const targetMember = safeState.members.find((m) => m.id === trimmedTargetId);
  if (!targetMember) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: { energy: safeEnergy, gold: safeGold },
      reciprocityGold: 0,
      reasonFa: 'عضو هدف برای دریافت کمک نظامی یافت نشد.',
      reasonEn: 'Target federation member not found.',
    };
  }

  if (
    safeEnergy < MILITARY_AID_ENERGY_COST ||
    safeGold < MILITARY_AID_GOLD_COST
  ) {
    return {
      success: false,
      updatedState: safeState,
      updatedResources: { energy: safeEnergy, gold: safeGold },
      reciprocityGold: 0,
      reasonFa: 'انرژی یا طلای کافی برای اعزام کمک نظامی ندارید.',
      reasonEn: 'Insufficient energy or gold to dispatch military aid.',
    };
  }

  const baseScale = Math.min(25, (safeState.stationLevel - 1) * 3);
  const variance = deterministicRange(
    safeSeed,
    safeState.militaryAidDispatched + safeYear + targetMember.displayName.length,
    0,
    10,
  );
  const reciprocityGold = clamp(20 + baseScale + variance, 20, 55);

  const updatedMembers = safeState.members.map((member) =>
    member.id === trimmedTargetId
      ? { ...member, power: member.power + 15 }
      : member,
  );

  const nextDispatchCount = safeState.militaryAidDispatched + 1;
  const logEntry: ClanActivityLog = {
    id: `log_aid_${safeYear}_${nextDispatchCount}`,
    titleFa: `کمک نظامی برای ${targetMember.displayName} اعزام شد (+${reciprocityGold} طلا پاداش همبستگی).`,
    titleEn: `Dispatched military aid to ${targetMember.displayName} (+${reciprocityGold} reciprocity gold).`,
    year: safeYear,
  };

  const updatedState: ClanFederationState = {
    ...safeState,
    militaryAidDispatched: nextDispatchCount,
    clanPrestige: safeState.clanPrestige + 20,
    cohesionPercent: clamp(safeState.cohesionPercent + 6, 0, 100),
    members: updatedMembers,
    recentLogs: prependLog(safeState.recentLogs, logEntry),
  };

  return {
    success: true,
    updatedState,
    updatedResources: {
      energy: safeEnergy - MILITARY_AID_ENERGY_COST,
      gold: safeGold - MILITARY_AID_GOLD_COST,
    },
    reciprocityGold,
    reasonFa: 'کمک نظامی با موفقیت اعزام شد.',
    reasonEn: 'Military aid dispatched successfully.',
  };
}

export function evaluateClanSummary(
  state: ClanFederationState,
): ClanFederationSummary {
  const safeState = sanitizeState(state);

  if (!safeState.inClan) {
    return {
      rankFa: 'معمار مستقل',
      rankEn: 'Independent Architect',
      memberCount: 0,
      maxMembers: getClanMemberCapacity(1),
      totalFederationPower: 0,
      combatSupportBonusPercent: 0,
      defenseSupportBonusPercent: 0,
      expectedYearlyDividendGold: 0,
    };
  }

  const isGalacticFederation =
    safeState.stationLevel >= 5 || safeState.clanPrestige >= 200;

  const totalFederationPower = safeState.members.reduce(
    (sum, member) => sum + sanitizeNonNegativeInt(member.power, 0),
    0,
  );

  const combatSupportBonusPercent = clamp(
    safeState.stationLevel * 3 + Math.floor(safeState.cohesionPercent / 10),
    0,
    50,
  );

  const defenseSupportBonusPercent = clamp(
    safeState.stationLevel * 2 + Math.floor(safeState.cohesionPercent / 8),
    0,
    50,
  );

  const expectedYearlyDividendGold =
    safeState.stationLevel * 12 +
    safeState.members.length * 4 +
    Math.floor(safeState.cohesionPercent / 10) * 3;

  return {
    rankFa: isGalacticFederation ? 'فدراسیون کهکشانی' : 'اتحادیه فعال',
    rankEn: isGalacticFederation ? 'Galactic Federation' : 'Active Alliance',
    memberCount: safeState.members.length,
    maxMembers: getClanMemberCapacity(safeState.stationLevel),
    totalFederationPower,
    combatSupportBonusPercent,
    defenseSupportBonusPercent,
    expectedYearlyDividendGold,
  };
}

export function advanceClanFederationTick(
  state: ClanFederationState,
  seed: number,
): ClanFederationTickResult {
  const safeState = sanitizeState(state);
  const safeSeed = Math.floor(sanitizeFiniteNumber(seed, 1));

  if (!safeState.inClan) {
    return {
      updatedState: safeState,
      federationDividendGold: 0,
      stationLeveledUp: false,
      summary: evaluateClanSummary(safeState),
    };
  }

  const seededMod = deterministicHash(safeSeed, safeState.stationLevel + 5) % 5;
  const passiveGain = 6 + Math.min(18, safeState.members.length * 2) + seededMod;

  let nextLevel = safeState.stationLevel;
  let nextProgress = safeState.stationProgress;
  let stationLeveledUp = false;

  if (safeState.stationLevel < MAX_STATION_LEVEL) {
    const combined = safeState.stationProgress + passiveGain;
    if (combined >= 100) {
      stationLeveledUp = true;
      nextLevel = Math.min(MAX_STATION_LEVEL, safeState.stationLevel + 1);
      nextProgress = nextLevel >= MAX_STATION_LEVEL ? 0 : combined - 100;
    } else {
      nextProgress = combined;
    }
  } else {
    nextLevel = MAX_STATION_LEVEL;
    nextProgress = 0;
  }

  const updatedState: ClanFederationState = {
    ...safeState,
    stationLevel: nextLevel,
    stationProgress: nextProgress,
    clanPrestige: safeState.clanPrestige + (stationLeveledUp ? 25 : 4),
  };

  const summary = evaluateClanSummary(updatedState);

  return {
    updatedState,
    federationDividendGold: summary.expectedYearlyDividendGold,
    stationLeveledUp,
    summary,
  };
}
