export type MissionTargetKind =
  | 'empty_plot'
  | 'barracks'
  | 'town_hall'
  | 'market'
  | 'dungeon_portal'
  | 'cemetery'
  | 'reincarnation_gate'
  | 'planet_core';

export interface MissionFocusDirective {
  targetKind: MissionTargetKind;
  labelFa: string;
  hintFa: string;
  worldOffset: readonly [number, number, number];
  highlightColorHex: string;
  pulseSpeed: number;
}

export interface MissionFocusParams {
  missionTitleFa?: string;
  hasBarracks?: boolean;
  emptyPlotsCount?: number;
  planetLevel?: number;
}

const DIRECTIVES: Record<MissionTargetKind, MissionFocusDirective> = {
  empty_plot: {
    targetKind: 'empty_plot',
    labelFa: 'قطعه زمین خالی',
    hintFa: 'روی زمین خالی ضربه بزنید و اولین بنا را بسازید',
    worldOffset: [2.4, 0.25, 1.8] as const,
    highlightColorHex: '#38bdf8',
    pulseSpeed: 2.6,
  },
  barracks: {
    targetKind: 'barracks',
    labelFa: 'سربازخانه',
    hintFa: 'سربازخانه را بسازید یا انتخاب کنید تا آموزش سرباز باز شود',
    worldOffset: [-2.6, 0.4, 1.6] as const,
    highlightColorHex: '#f59e0b',
    pulseSpeed: 3.0,
  },
  town_hall: {
    targetKind: 'town_hall',
    labelFa: 'تالار شهر',
    hintFa: 'تالار شهر را ارتقا دهید تا ظرفیت فرماندهی افزایش یابد',
    worldOffset: [0.0, 0.85, 0.0] as const,
    highlightColorHex: '#fbbf24',
    pulseSpeed: 2.2,
  },
  market: {
    targetKind: 'market',
    labelFa: 'بازار بازرگانی',
    hintFa: 'بازار را بررسی کنید تا منابع و مبادلات شهر را مدیریت کنید',
    worldOffset: [2.8, 0.35, -1.9] as const,
    highlightColorHex: '#34d399',
    pulseSpeed: 2.4,
  },
  dungeon_portal: {
    targetKind: 'dungeon_portal',
    labelFa: 'دروازه سیاهچال',
    hintFa: 'قهرمانان را آماده کنید و وارد نبرد سیاهچال شوید',
    worldOffset: [-3.2, 0.6, -2.5] as const,
    highlightColorHex: '#a855f7',
    pulseSpeed: 3.4,
  },
  cemetery: {
    targetKind: 'cemetery',
    labelFa: 'آرامستان قهرمانان',
    hintFa: 'ارواح قهرمانان سقوط‌کرده را در آرامستان بررسی کنید',
    worldOffset: [3.1, 0.3, -2.8] as const,
    highlightColorHex: '#94a3b8',
    pulseSpeed: 1.8,
  },
  reincarnation_gate: {
    targetKind: 'reincarnation_gate',
    labelFa: 'دروازه تناسخ',
    hintFa: 'دروازه تناسخ را فعال کنید تا قهرمانان با قدرت بیشتر بازگردند',
    worldOffset: [0.0, 1.1, -3.4] as const,
    highlightColorHex: '#ec4899',
    pulseSpeed: 2.9,
  },
  planet_core: {
    targetKind: 'planet_core',
    labelFa: 'هسته سیاره',
    hintFa: 'انرژی هسته سیاره را تقویت کنید تا تکامل قلمرو آغاز شود',
    worldOffset: [0.0, 0.0, 0.0] as const,
    highlightColorHex: '#22d3ee',
    pulseSpeed: 2.0,
  },
};

export function resolveMissionFocusDirective(params: MissionFocusParams): MissionFocusDirective {
  const title = (params.missionTitleFa ?? '').trim();
  const hasBarracks = Boolean(params.hasBarracks);
  const emptyPlotsCount = Number.isFinite(params.emptyPlotsCount) ? (params.emptyPlotsCount as number) : 0;
  const planetLevel = Number.isFinite(params.planetLevel) ? (params.planetLevel as number) : 1;

  if (title.includes('تناسخ')) {
    return DIRECTIVES.reincarnation_gate;
  }
  if (title.includes('آرامستان') || title.includes('قبرستان')) {
    return DIRECTIVES.cemetery;
  }
  if (title.includes('سیاهچال') || title.includes('نبرد') || title.includes('حمله')) {
    return DIRECTIVES.dungeon_portal;
  }
  if (title.includes('بازار') || title.includes('تجارت') || title.includes('سکه')) {
    return DIRECTIVES.market;
  }
  if (title.includes('سرباز') || title.includes('ارتش') || title.includes('پادگان')) {
    return hasBarracks ? DIRECTIVES.barracks : (emptyPlotsCount > 0 ? DIRECTIVES.empty_plot : DIRECTIVES.barracks);
  }
  if (title.includes('تالار') || title.includes('مرکز')) {
    return DIRECTIVES.town_hall;
  }
  if (title.includes('سیاره') || title.includes('هسته')) {
    return DIRECTIVES.planet_core;
  }
  if (title.includes('ساخت') || title.includes('بنا') || title.includes('زمین')) {
    return emptyPlotsCount > 0 ? DIRECTIVES.empty_plot : DIRECTIVES.town_hall;
  }

  if (!hasBarracks && emptyPlotsCount > 0) {
    return DIRECTIVES.empty_plot;
  }
  if (!hasBarracks) {
    return DIRECTIVES.barracks;
  }
  if (planetLevel >= 3) {
    return DIRECTIVES.dungeon_portal;
  }
  return DIRECTIVES.town_hall;
}

export function computeSmoothCameraApproach(
  current: readonly [number, number, number],
  target: readonly [number, number, number],
  dt: number,
  out: [number, number, number]
): [number, number, number] {
  const safeDt = Number.isFinite(dt) && dt > 0 ? (dt > 0.25 ? 0.25 : dt) : 0;
  const alpha = 1 - Math.exp(-5.5 * safeDt);

  const cx = Number.isFinite(current[0]) ? current[0] : 0;
  const cy = Number.isFinite(current[1]) ? current[1] : 0;
  const cz = Number.isFinite(current[2]) ? current[2] : 0;

  const tx = Number.isFinite(target[0]) ? target[0] : cx;
  const ty = Number.isFinite(target[1]) ? target[1] : cy;
  const tz = Number.isFinite(target[2]) ? target[2] : cz;

  out[0] = cx + (tx - cx) * alpha;
  out[1] = cy + (ty - cy) * alpha;
  out[2] = cz + (tz - cz) * alpha;

  return out;
}
