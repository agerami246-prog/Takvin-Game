/**
 * Phase 60: Visual Citizen Reaction to Happiness & Taxes
 * Pure, deterministic, zero-side-effect visual directive & particle motion helpers.
 */

export type CityMoodVisualState =
  | 'celebration'
  | 'content'
  | 'uneasy'
  | 'protest_unrest';

export interface CitizenMoodVisualDirective {
  state: CityMoodVisualState;
  titleFa: string;
  lanternCount: number;
  lanternColorHex: string;
  smokePuffCount: number;
  smokeColorHex: string;
  protestClusterRadius: number;
  crowdMotionSpeed: number;
  badgeTone: 'emerald' | 'sky' | 'amber' | 'rose';
  summaryFa: string;
}

export interface ResolveCitizenMoodVisualsParams {
  happiness?: number;
  taxRate?: number;
  martialLawActive?: boolean;
  festivalActive?: boolean;
}

const DEFAULT_HAPPINESS = 60;
const DEFAULT_TAX_RATE = 20;
const GOLDEN_ANGLE_RAD = 2.399963229728653;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function sanitizePercent(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return clamp(value, 0, 100);
}

function positiveFract(value: number): number {
  const mod = value % 1;
  return mod < 0 ? mod + 1 : mod;
}

export function resolveCitizenMoodVisuals(
  params: ResolveCitizenMoodVisualsParams
): CitizenMoodVisualDirective {
  const happiness = sanitizePercent(params?.happiness, DEFAULT_HAPPINESS);
  const taxRate = sanitizePercent(params?.taxRate, DEFAULT_TAX_RATE);
  const martialLawActive = Boolean(params?.martialLawActive);
  const festivalActive = Boolean(params?.festivalActive);

  if (happiness <= 35 || taxRate >= 70) {
    const happinessStress01 = clamp((35 - happiness) / 35, 0, 1);
    const taxStress01 = clamp((taxRate - 70) / 30, 0, 1);
    const severity01 = Math.max(happinessStress01, taxStress01);

    const smokePuffCount = clamp(
      10 + Math.round(severity01 * 8) + (martialLawActive ? 2 : 0),
      10,
      20
    );
    const protestClusterRadius = Number(
      clamp(
        (martialLawActive ? 4.4 : 5.6) + severity01 * 2.4,
        4.0,
        8.0
      ).toFixed(2)
    );

    return {
      state: 'protest_unrest',
      titleFa: 'اعتراض و ناآرامی شهری',
      lanternCount: 0,
      lanternColorHex: '#f59e0b',
      smokePuffCount,
      smokeColorHex: '#334155',
      protestClusterRadius,
      crowdMotionSpeed: martialLawActive ? 1.05 : 1.45,
      badgeTone: 'rose',
      summaryFa: '🔥 تجمع معترضان و دود در میدان مرکزی به دلیل فشار مالیات',
    };
  }

  if (festivalActive || happiness >= 75) {
    const joy01 = clamp((happiness - 75) / 25, 0, 1);
    const lanternCount = festivalActive
      ? 20
      : clamp(14 + Math.round(joy01 * 6), 14, 20);

    return {
      state: 'celebration',
      titleFa: 'جشن و نشاط شهروندان',
      lanternCount,
      lanternColorHex: '#fbbf24',
      smokePuffCount: 0,
      smokeColorHex: '#475569',
      protestClusterRadius: 0,
      crowdMotionSpeed: festivalActive ? 1.32 : 1.22,
      badgeTone: 'emerald',
      summaryFa: '🎉 جشن و فانوس‌های شادی در میدان شهر',
    };
  }

  if (happiness < 55 || taxRate >= 45 || martialLawActive) {
    return {
      state: 'uneasy',
      titleFa: 'نگرانی و نارضایتی خفیف',
      lanternCount: martialLawActive ? 0 : 2,
      lanternColorHex: '#f59e0b',
      smokePuffCount: martialLawActive ? 4 : 2,
      smokeColorHex: '#64748b',
      protestClusterRadius: martialLawActive ? 3.2 : 2.2,
      crowdMotionSpeed: martialLawActive ? 0.72 : 0.85,
      badgeTone: 'amber',
      summaryFa: martialLawActive
        ? '⚠️ فضای محتاط شهر و گشت‌زنی تحت حکومت نظامی در میدان مرکزی'
        : '⚠️ گلایه پراکنده شهروندان از مالیات و کاهش نشاط خیابان‌ها',
    };
  }

  return {
    state: 'content',
    titleFa: 'آرامش و رضایت شهری',
    lanternCount: 6,
    lanternColorHex: '#fde68a',
    smokePuffCount: 0,
    smokeColorHex: '#64748b',
    protestClusterRadius: 0,
    crowdMotionSpeed: 1.0,
    badgeTone: 'sky',
    summaryFa: '✨ آرامش روزمره و جریان متعادل زندگی در میدان مرکزی شهر',
  };
}

export function computeMoodParticleOffset(
  index: number,
  timeSec: number,
  state: CityMoodVisualState,
  out: [number, number, number]
): [number, number, number] {
  const safeIndex =
    Number.isFinite(index) && index >= 0 ? Math.floor(index) : 0;
  const safeTime = Number.isFinite(timeSec) ? timeSec : 0;

  const baseAngle = safeIndex * GOLDEN_ANGLE_RAD;
  const phaseSeed = positiveFract(safeIndex * 0.38196601125);

  if (state === 'celebration') {
    const cycle = positiveFract(safeTime * 0.22 + phaseSeed);
    const angle = baseAngle + safeTime * 0.16;
    const radius =
      3.4 + (safeIndex % 5) * 1.1 + Math.sin(safeTime * 0.9 + baseAngle) * 0.45;
    out[0] = Math.cos(angle) * radius;
    out[1] = 1.4 + cycle * 9.6;
    out[2] = Math.sin(angle) * radius;
    return out;
  }

  if (state === 'protest_unrest') {
    const cycle = positiveFract(safeTime * 0.34 + phaseSeed);
    const angle = baseAngle + safeTime * 0.24;
    const spread = (0.75 + (safeIndex % 4) * 0.55) * (0.65 + cycle * 1.15);
    out[0] = Math.cos(angle) * spread + Math.sin(safeTime * 1.4 + baseAngle) * 0.28;
    out[1] = 0.6 + cycle * 7.8;
    out[2] = Math.sin(angle) * spread;
    return out;
  }

  if (state === 'uneasy') {
    const cycle = positiveFract(safeTime * 0.18 + phaseSeed);
    const angle = baseAngle + safeTime * 0.12;
    const radius = (1.6 + (safeIndex % 4) * 0.6) * (0.8 + cycle * 0.45);
    out[0] = Math.cos(angle) * radius;
    out[1] = 0.9 + cycle * 4.4;
    out[2] = Math.sin(angle) * radius;
    return out;
  }

  const angle = baseAngle + safeTime * 0.08;
  const radius = 4.0 + (safeIndex % 4) * 0.9;
  out[0] = Math.cos(angle) * radius;
  out[1] = 2.4 + (safeIndex % 3) * 0.85 + Math.sin(safeTime * 0.8 + baseAngle) * 0.4;
  out[2] = Math.sin(angle) * radius;
  return out;
}
