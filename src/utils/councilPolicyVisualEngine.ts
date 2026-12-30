export type PolicyDecreeKind =
  | 'balanced'
  | 'high_tax'
  | 'martial_law'
  | 'free_trade'
  | 'festival_decree';

export interface CouncilVisualProfile {
  decree: PolicyDecreeKind;
  titleFa: string;
  bannerPrimaryHex: string;
  bannerAccentHex: string;
  hallTrimHex: string;
  torchFlameHex: string;
  flagWaveSpeed: number;
  emblemGlyph: string;
  citizenMoodDelta: number;
  economyMultiplier: number;
  summaryFa: string;
}

export interface CouncilVisualResolveParams {
  taxRate?: number;
  martialLawActive?: boolean;
  freeTradeActive?: boolean;
  festivalActive?: boolean;
  activeDecree?: PolicyDecreeKind;
}

const DEFAULT_DECREE: PolicyDecreeKind = 'balanced';
const HIGH_TAX_THRESHOLD_RATIO = 0.25;
const DEFAULT_WAVE_SPEED = 1.15;
const MAX_SAFE_WAVE_SPEED = 4;

const COUNCIL_VISUAL_PROFILES: Readonly<Record<PolicyDecreeKind, Readonly<CouncilVisualProfile>>> =
  Object.freeze({
    balanced: Object.freeze({
      decree: 'balanced',
      titleFa: 'حکمرانی متعادل',
      bannerPrimaryHex: '#1e3a5f',
      bannerAccentHex: '#cbd5e1',
      hallTrimHex: '#94a3b8',
      torchFlameHex: '#ffcf70',
      flagWaveSpeed: 1.15,
      emblemGlyph: '⚜',
      citizenMoodDelta: 2,
      economyMultiplier: 1.0,
      summaryFa: 'پرچم‌های سرمه‌ای و نقره‌ای نمایانگر تعادل پایدار میان خزانه، امنیت و رفاه هستند.',
    }),
    high_tax: Object.freeze({
      decree: 'high_tax',
      titleFa: 'فرمان مالیات سنگین',
      bannerPrimaryHex: '#1c1917',
      bannerAccentHex: '#d97706',
      hallTrimHex: '#b45309',
      torchFlameHex: '#f97316',
      flagWaveSpeed: 0.9,
      emblemGlyph: '◈',
      citizenMoodDelta: -12,
      economyMultiplier: 1.35,
      summaryFa: 'پرچم‌های کهربایی و ابسیدین درآمد خزانه را افزایش و رضایت مردم را کاهش می‌دهند.',
    }),
    martial_law: Object.freeze({
      decree: 'martial_law',
      titleFa: 'فرمان حکومت نظامی',
      bannerPrimaryHex: '#8b1e24',
      bannerAccentHex: '#475569',
      hallTrimHex: '#64748b',
      torchFlameHex: '#ef4444',
      flagWaveSpeed: 2.1,
      emblemGlyph: '⚔',
      citizenMoodDelta: -10,
      economyMultiplier: 0.85,
      summaryFa: 'پرچم‌های سرخ و آهنین برای نظم فوری و امنیت سخت‌گیرانه شهر برافراشته‌اند.',
    }),
    free_trade: Object.freeze({
      decree: 'free_trade',
      titleFa: 'فرمان تجارت آزاد',
      bannerPrimaryHex: '#047857',
      bannerAccentHex: '#f59e0b',
      hallTrimHex: '#d97706',
      torchFlameHex: '#fbbf24',
      flagWaveSpeed: 1.55,
      emblemGlyph: '⚖',
      citizenMoodDelta: 6,
      economyMultiplier: 1.25,
      summaryFa: 'پرچم‌های زمردی و طلایی نشانه رونق بازار، کاروان‌ها و رشد درآمد شهرند.',
    }),
    festival_decree: Object.freeze({
      decree: 'festival_decree',
      titleFa: 'فرمان جشن سراسری',
      bannerPrimaryHex: '#6d28d9',
      bannerAccentHex: '#facc15',
      hallTrimHex: '#eab308',
      torchFlameHex: '#fde047',
      flagWaveSpeed: 1.9,
      emblemGlyph: '✦',
      citizenMoodDelta: 15,
      economyMultiplier: 0.92,
      summaryFa: 'پرچم‌های بنفش شاهانه و طلایی شور، نشاط و همبستگی شهروندان را به اوج می‌رسانند.',
    }),
  });

function isKnownDecree(value: unknown): value is PolicyDecreeKind {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(COUNCIL_VISUAL_PROFILES, value)
  );
}

function isHighTaxRate(taxRate: number | undefined): boolean {
  if (typeof taxRate !== 'number' || !Number.isFinite(taxRate) || taxRate <= 0) {
    return false;
  }
  const normalizedRatio = taxRate > 1 ? taxRate / 100 : taxRate;
  return normalizedRatio >= HIGH_TAX_THRESHOLD_RATIO;
}

export function resolveCouncilVisualProfile(
  params: CouncilVisualResolveParams = {}
): CouncilVisualProfile {
  let resolvedDecree: PolicyDecreeKind = DEFAULT_DECREE;

  if (isKnownDecree(params.activeDecree)) {
    resolvedDecree = params.activeDecree;
  } else if (params.martialLawActive === true) {
    resolvedDecree = 'martial_law';
  } else if (params.festivalActive === true) {
    resolvedDecree = 'festival_decree';
  } else if (params.freeTradeActive === true) {
    resolvedDecree = 'free_trade';
  } else if (isHighTaxRate(params.taxRate)) {
    resolvedDecree = 'high_tax';
  }

  return { ...COUNCIL_VISUAL_PROFILES[resolvedDecree] };
}

export function computeBannerWaveAngle(
  timeSec: number,
  waveSpeed: number,
  phaseOffset = 0
): number {
  if (!Number.isFinite(timeSec)) {
    return 0;
  }

  const safeSpeed = Number.isFinite(waveSpeed)
    ? Math.min(MAX_SAFE_WAVE_SPEED, Math.max(0, waveSpeed))
    : DEFAULT_WAVE_SPEED;
  const safePhase = Number.isFinite(phaseOffset) ? phaseOffset : 0;

  const phase = timeSec * safeSpeed * 2.1 + safePhase;
  return Math.sin(phase) * 0.22 + Math.sin(phase * 1.7 + 0.6) * 0.06;
}
