import {
  getCityPolicySpec,
  type CityPolicyDecreeId,
} from './cityPolicyVisualEngine';

export type CitySecurityLevel = 'fortified' | 'secure' | 'strained' | 'crime_wave';

export interface OutskirtGangThreat {
  id: string;
  nameFa: string;
  power: number;
  goldBounty: number;
  securityGain: number;
}

export interface CitySecurityVisualProfile {
  securityScore: number;
  level: CitySecurityLevel;
  levelLabelFa: string;
  badgeAccentHex: string;
  guardPatrolCount: number;
  watchtowerCount: number;
  activeGangs: OutskirtGangThreat[];
  canSweepCrime: boolean;
}

interface OutskirtGangTemplate {
  readonly slug: string;
  readonly nameFa: string;
  readonly basePower: number;
  readonly baseBounty: number;
  readonly securityGain: number;
}

const OUTSKIRT_GANG_TEMPLATES: readonly OutskirtGangTemplate[] = Object.freeze([
  Object.freeze({
    slug: 'shadow_bandits',
    nameFa: 'راهزنان سایه',
    basePower: 28,
    baseBounty: 140,
    securityGain: 8,
  }),
  Object.freeze({
    slug: 'outskirt_smugglers',
    nameFa: 'باند قاچاقچیان حاشیه',
    basePower: 38,
    baseBounty: 195,
    securityGain: 10,
  }),
  Object.freeze({
    slug: 'night_raiders',
    nameFa: 'غارتگران شب‌رو',
    basePower: 32,
    baseBounty: 165,
    securityGain: 9,
  }),
  Object.freeze({
    slug: 'gate_extortionists',
    nameFa: 'باج‌گیران دروازه',
    basePower: 42,
    baseBounty: 220,
    securityGain: 11,
  }),
]);

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function sanitizeFinite(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function buildGangThreat(
  template: OutskirtGangTemplate,
  gameDay: number,
  cityLevel: number,
  isCrimeWave: boolean
): OutskirtGangThreat {
  const levelStep = cityLevel - 1;
  return {
    id: `gang-day-${gameDay}-${template.slug}`,
    nameFa: template.nameFa,
    power: Math.round(template.basePower + levelStep * 10 + (isCrimeWave ? 6 : 0)),
    goldBounty: Math.round(template.baseBounty + levelStep * 45 + (isCrimeWave ? 30 : 0)),
    securityGain: template.securityGain,
  };
}

export function computeCitySecurityProfile(params: {
  activeDecreeId: CityPolicyDecreeId;
  moralePct: number;
  cityLevel: number;
  clearedGangIds?: readonly string[];
  currentGameDay: number;
}): CitySecurityVisualProfile {
  const spec = getCityPolicySpec(params.activeDecreeId);
  const safeMorale = clamp(sanitizeFinite(params.moralePct, 50), 0, 100);
  const safeCityLevel = Math.max(1, Math.floor(sanitizeFinite(params.cityLevel, 1)));
  const safeGameDay = Math.max(0, Math.floor(sanitizeFinite(params.currentGameDay, 0)));
  const safeDecreeDelta = sanitizeFinite(spec.securityDelta, 0);

  const moraleInfluence = (safeMorale - 50) * 0.55;
  const cityLevelBonus = Math.min(10, (safeCityLevel - 1) * 1.5);
  const rawScore = 65 + safeDecreeDelta + moraleInfluence + cityLevelBonus;
  const securityScore = Math.round(clamp(sanitizeFinite(rawScore, 65), 0, 100));

  const isMartialLaw = spec.id === 'martial_law';
  const clearedSet = new Set(params.clearedGangIds ?? []);

  if (securityScore >= 82) {
    const guardPatrolCount = clamp(
      10 + (securityScore >= 92 || safeCityLevel >= 5 ? 1 : 0) + (isMartialLaw ? 1 : 0),
      10,
      12
    );
    return {
      securityScore,
      level: 'fortified',
      levelLabelFa: 'امنیت آهنین و گشت کامل',
      badgeAccentHex: '#10b981',
      guardPatrolCount,
      watchtowerCount: 4,
      activeGangs: [],
      canSweepCrime: false,
    };
  }

  if (securityScore >= 60) {
    const guardPatrolCount = clamp(
      6 + (securityScore >= 72 ? 1 : 0) + (isMartialLaw || safeCityLevel >= 4 ? 1 : 0),
      6,
      8
    );
    const watchtowerCount = securityScore >= 72 || safeCityLevel >= 4 ? 3 : 2;
    return {
      securityScore,
      level: 'secure',
      levelLabelFa: 'امنیت پایدار شهری',
      badgeAccentHex: '#38bdf8',
      guardPatrolCount,
      watchtowerCount,
      activeGangs: [],
      canSweepCrime: false,
    };
  }

  const primaryIdx = safeGameDay % OUTSKIRT_GANG_TEMPLATES.length;

  if (securityScore >= 40) {
    const guardPatrolCount = isMartialLaw || securityScore >= 50 ? 5 : 4;
    const candidate = buildGangThreat(
      OUTSKIRT_GANG_TEMPLATES[primaryIdx],
      safeGameDay,
      safeCityLevel,
      false
    );
    const activeGangs = clearedSet.has(candidate.id) ? [] : [candidate];
    return {
      securityScore,
      level: 'strained',
      levelLabelFa: 'تنش امنیتی حاشیه شهر',
      badgeAccentHex: '#f59e0b',
      guardPatrolCount,
      watchtowerCount: 2,
      activeGangs,
      canSweepCrime: activeGangs.length > 0,
    };
  }

  const secondaryIdx = (safeGameDay + 1) % OUTSKIRT_GANG_TEMPLATES.length;
  const candidates = [
    buildGangThreat(OUTSKIRT_GANG_TEMPLATES[primaryIdx], safeGameDay, safeCityLevel, true),
    buildGangThreat(OUTSKIRT_GANG_TEMPLATES[secondaryIdx], safeGameDay, safeCityLevel, true),
  ];
  const activeGangs = candidates.filter((gang) => !clearedSet.has(gang.id));

  return {
    securityScore,
    level: 'crime_wave',
    levelLabelFa: 'هشدار باندهای زیرزمینی',
    badgeAccentHex: '#ef4444',
    guardPatrolCount: 3,
    watchtowerCount: 1,
    activeGangs,
    canSweepCrime: activeGangs.length > 0,
  };
}

export function resolveCrimeSweep(params: {
  profile: CitySecurityVisualProfile;
  playerPower: number;
}): { ok: boolean; clearedGangId: string | null; goldBounty: number; messageFa: string } {
  const safePlayerPower = Math.max(0, sanitizeFinite(params.playerPower, 0));
  const targetGang = params.profile.activeGangs[0];

  if (!targetGang) {
    return {
      ok: false,
      clearedGangId: null,
      goldBounty: 0,
      messageFa: 'هیچ باند فعالی در حاشیه شهر برای پاکسازی وجود ندارد.',
    };
  }

  const requiredPower = Math.max(0, Math.round(sanitizeFinite(targetGang.power, 0)));
  const safeBounty = Math.max(0, Math.round(sanitizeFinite(targetGang.goldBounty, 0)));

  if (safePlayerPower >= requiredPower) {
    return {
      ok: true,
      clearedGangId: targetGang.id,
      goldBounty: safeBounty,
      messageFa: `باند «${targetGang.nameFa}» پاکسازی شد و ${safeBounty} طلا جایزه به خزانه افزوده شد.`,
    };
  }

  return {
    ok: false,
    clearedGangId: null,
    goldBounty: 0,
    messageFa: `قدرت فعلی (${Math.floor(safePlayerPower)}) برای مقابله با «${targetGang.nameFa}» کافی نیست؛ حداقل قدرت ${requiredPower} لازم است.`,
  };
}

/**
 * Phase 61: Visual City Security, Guard Patrols & Underground Gangs
 * Pure, deterministic, zero-side-effect visual directive & zero-allocation patrol helpers.
 */

export type SecurityVisualTier = 'fortified' | 'patrolled' | 'strained' | 'crime_wave';

export interface CitySecurityVisualDirective {
  tier: SecurityVisualTier;
  titleFa: string;
  guardPatrolCount: number;
  watchtowerCount: number;
  gangClusterCount: number;
  torchFlameHex: string;
  shieldColorHex: string;
  gangShadowHex: string;
  patrolSpeed: number;
  badgeTone: 'emerald' | 'sky' | 'amber' | 'rose';
  summaryFa: string;
}

export interface ResolveCitySecurityVisualsParams {
  securityLevel?: number;
  martialLawActive?: boolean;
  cityLevel?: number;
  isNight?: boolean;
}

const DEFAULT_VISUAL_SECURITY_LEVEL = 62;
const DEFAULT_VISUAL_CITY_LEVEL = 1;
const TWO_PI = Math.PI * 2;

export function resolveCitySecurityVisuals(
  params: ResolveCitySecurityVisualsParams = {}
): CitySecurityVisualDirective {
  const rawSecurity = params?.securityLevel;
  const securityLevel = clamp(
    typeof rawSecurity === 'number' && Number.isFinite(rawSecurity)
      ? rawSecurity
      : DEFAULT_VISUAL_SECURITY_LEVEL,
    0,
    100
  );

  const rawCityLevel = params?.cityLevel;
  const cityLevel = clamp(
    typeof rawCityLevel === 'number' && Number.isFinite(rawCityLevel)
      ? Math.floor(rawCityLevel)
      : DEFAULT_VISUAL_CITY_LEVEL,
    1,
    50
  );

  const martialLawActive = Boolean(params?.martialLawActive);
  const isNight = Boolean(params?.isNight);
  const cityTierBonus = Math.min(4, Math.floor((cityLevel - 1) / 8));

  if (securityLevel >= 75 || martialLawActive) {
    const guardPatrolCount = clamp(
      9 + cityTierBonus + (martialLawActive ? 2 : 0) + (isNight ? 1 : 0),
      9,
      16
    );
    const watchtowerCount = clamp(4 + Math.floor(cityTierBonus / 2), 4, 6);
    const patrolSpeed = Number(
      ((martialLawActive ? 1.24 : 1.06) + (isNight ? 0.08 : 0)).toFixed(2)
    );

    return {
      tier: 'fortified',
      titleFa: martialLawActive ? 'حکومت نظامی و برجک‌های فعال' : 'امنیت آهنین و گشت کامل',
      guardPatrolCount,
      watchtowerCount,
      gangClusterCount: 0,
      torchFlameHex: martialLawActive ? '#fb7185' : isNight ? '#ff9f1c' : '#fbbf24',
      shieldColorHex: '#10b981',
      gangShadowHex: '#1e293b',
      patrolSpeed,
      badgeTone: 'emerald',
      summaryFa: '🛡️ امنیت پایدار: گشت نگهبانان و برجک‌های دیده‌بانی فعال',
    };
  }

  if (securityLevel <= 35) {
    const guardPatrolCount = clamp(2 + (cityLevel >= 15 ? 1 : 0), 2, 3);
    const gangClusterCount = clamp(
      3 + Math.min(2, Math.floor(cityTierBonus / 2)) + (isNight ? 1 : 0) + (securityLevel <= 15 ? 1 : 0),
      3,
      7
    );

    return {
      tier: 'crime_wave',
      titleFa: 'افت امنیت و موج جرم',
      guardPatrolCount,
      watchtowerCount: 1,
      gangClusterCount,
      torchFlameHex: isNight ? '#f97316' : '#ea580c',
      shieldColorHex: '#64748b',
      gangShadowHex: isNight ? '#090d16' : '#1e1b4b',
      patrolSpeed: 0.68,
      badgeTone: 'rose',
      summaryFa: '🕶️ افت امنیت: ظهور باندهای مخفی در کوچه‌های شهر',
    };
  }

  if (securityLevel >= 55) {
    const guardPatrolCount = clamp(
      6 + Math.min(2, Math.floor(cityTierBonus / 2)) + (isNight ? 1 : 0),
      6,
      9
    );
    const watchtowerCount = clamp(2 + Math.min(2, Math.floor(cityTierBonus / 2)), 2, 4);

    return {
      tier: 'patrolled',
      titleFa: 'گشت‌زنی منظم شهری',
      guardPatrolCount,
      watchtowerCount,
      gangClusterCount: 0,
      torchFlameHex: isNight ? '#fbbf24' : '#f59e0b',
      shieldColorHex: '#38bdf8',
      gangShadowHex: '#334155',
      patrolSpeed: isNight ? 0.98 : 0.92,
      badgeTone: 'sky',
      summaryFa: '🔦 امنیت متعادل: گشت‌های منظم نگهبانان در خیابان‌های اصلی فعال‌اند',
    };
  }

  const guardPatrolCount = clamp(4 + Math.min(1, Math.floor(cityTierBonus / 2)), 4, 5);
  const gangClusterCount = isNight ? 2 : 1;

  return {
    tier: 'strained',
    titleFa: 'تنش امنیتی در حاشیه شهر',
    guardPatrolCount,
    watchtowerCount: 2,
    gangClusterCount,
    torchFlameHex: isNight ? '#f59e0b' : '#d97706',
    shieldColorHex: '#f59e0b',
    gangShadowHex: isNight ? '#111827' : '#1f2937',
    patrolSpeed: 0.8,
    badgeTone: 'amber',
    summaryFa: '⚠️ امنیت شکننده: گشت‌ها تحت فشارند و تحرکات مشکوک در حاشیه شهر دیده می‌شود',
  };
}

export function computeGuardPatrolTransform(
  index: number,
  totalGuards: number,
  timeSec: number,
  patrolRadius: number,
  patrolSpeed: number,
  outPos: [number, number, number]
): number {
  const safeTotal =
    Number.isFinite(totalGuards) && totalGuards >= 1 ? Math.floor(totalGuards) : 1;
  const safeIndex = Number.isFinite(index) ? Math.floor(index) : 0;
  const normalizedIndex = ((safeIndex % safeTotal) + safeTotal) % safeTotal;
  const safeTime = Number.isFinite(timeSec) ? timeSec : 0;
  const safeRadius = Number.isFinite(patrolRadius) ? Math.max(0, patrolRadius) : 6;
  const safeSpeed = Number.isFinite(patrolSpeed) ? clamp(patrolSpeed, -5, 5) : 0.9;

  const baseAngle = (normalizedIndex / safeTotal) * TWO_PI;
  const angle = baseAngle + safeTime * safeSpeed * 0.28;
  const absSpeed = Math.abs(safeSpeed);

  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);

  outPos[0] = cosA * safeRadius;
  outPos[1] =
    absSpeed > 0.001
      ? Math.abs(Math.sin(safeTime * absSpeed * 4.5 + baseAngle * 2)) * 0.08
      : 0;
  outPos[2] = sinA * safeRadius;

  const dir = safeSpeed < 0 ? -1 : 1;
  return Math.atan2(-sinA * dir, cosA * dir);
}

