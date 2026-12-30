/**
 * Phase 62: World Map Diplomacy Borders, Caravans & Philosophical School Temples
 * Pure, deterministic, zero-side-effect visual directive & zero-allocation arc math helpers.
 */

export type DiplomaticRelationState = 'allied' | 'trade_pact' | 'neutral' | 'rivalry' | 'war';

export type CitySchoolTempleKind =
  | 'dao_academy'
  | 'martial_sect'
  | 'merchant_guild'
  | 'astral_order';

export interface DiplomaticBorderDirective {
  relation: DiplomaticRelationState;
  titleFa: string;
  borderColorHex: string;
  caravanColorHex: string;
  caravanSpeed: number;
  borderPulseSpeed: number;
  summaryFa: string;
}

export interface SchoolTempleMarker {
  cityIndex: number;
  kind: CitySchoolTempleKind;
  titleFa: string;
  roofColorHex: string;
  glowColorHex: string;
}

const BORDER_DIRECTIVES: Readonly<Record<DiplomaticRelationState, DiplomaticBorderDirective>> =
  Object.freeze({
    allied: Object.freeze({
      relation: 'allied',
      titleFa: 'پیمان اتحاد راهبردی',
      borderColorHex: '#10b981',
      caravanColorHex: '#f59e0b',
      caravanSpeed: 0.42,
      borderPulseSpeed: 0.85,
      summaryFa: 'مرز سبز و کاروان‌های طلایی اتحاد میان شهرها برقرار است.',
    }),
    trade_pact: Object.freeze({
      relation: 'trade_pact',
      titleFa: 'پیمان بازرگانی و کاروان‌ها',
      borderColorHex: '#38bdf8',
      caravanColorHex: '#fbbf24',
      caravanSpeed: 0.56,
      borderPulseSpeed: 1.05,
      summaryFa: 'مسیر آسمان‌فام تجارت با عبور منظم کاروان‌های بازرگانی فعال است.',
    }),
    neutral: Object.freeze({
      relation: 'neutral',
      titleFa: 'همزیستی و بی‌طرفی مرزی',
      borderColorHex: '#64748b',
      caravanColorHex: '#94a3b8',
      caravanSpeed: 0.28,
      borderPulseSpeed: 0.45,
      summaryFa: 'مرز آرام و بی‌طرف با رفت‌وآمد محدود فرستادگان محلی.',
    }),
    rivalry: Object.freeze({
      relation: 'rivalry',
      titleFa: 'تنش و رقابت مرزی',
      borderColorHex: '#f97316',
      caravanColorHex: '#fb923c',
      caravanSpeed: 0.64,
      borderPulseSpeed: 1.65,
      summaryFa: 'مرز نارنجی‌رنگ در وضعیت رقابت و گشت‌زنی احتیاطی قرار دارد.',
    }),
    war: Object.freeze({
      relation: 'war',
      titleFa: 'نبرد آشکار و یورش مرزی',
      borderColorHex: '#ef4444',
      caravanColorHex: '#f43f5e',
      caravanSpeed: 0.96,
      borderPulseSpeed: 2.8,
      summaryFa: 'مرز سرخ‌رنگ با تپش هشدار و حرکت سریع قاصدان و دسته‌های یورش.',
    }),
  });

interface TempleStyleSpec {
  readonly kind: CitySchoolTempleKind;
  readonly titleFa: string;
  readonly roofColorHex: string;
  readonly glowColorHex: string;
}

const TEMPLE_SPECS: readonly TempleStyleSpec[] = Object.freeze([
  Object.freeze({
    kind: 'dao_academy',
    titleFa: 'معبد حکمت دائو',
    roofColorHex: '#0d9488',
    glowColorHex: '#2dd4bf',
  }),
  Object.freeze({
    kind: 'martial_sect',
    titleFa: 'تالار مکتب رزم',
    roofColorHex: '#b91c1c',
    glowColorHex: '#f97316',
  }),
  Object.freeze({
    kind: 'merchant_guild',
    titleFa: 'کاروانسرای مکتب تجارت',
    roofColorHex: '#b45309',
    glowColorHex: '#fbbf24',
  }),
  Object.freeze({
    kind: 'astral_order',
    titleFa: 'رصدخانه اخترشناسان',
    roofColorHex: '#4338ca',
    glowColorHex: '#a78bfa',
  }),
]);

function safeFinite(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function resolveTempleKindFromHint(hint?: string): CitySchoolTempleKind | null {
  if (typeof hint !== 'string') return null;
  const normalized = hint.trim().toLowerCase();
  if (!normalized) return null;

  if (
    normalized.includes('martial') ||
    normalized.includes('sword') ||
    normalized.includes('war') ||
    normalized.includes('blade') ||
    normalized.includes('رزم') ||
    normalized.includes('شمشیر') ||
    normalized.includes('جنگ')
  ) {
    return 'martial_sect';
  }
  if (
    normalized.includes('merchant') ||
    normalized.includes('trade') ||
    normalized.includes('gold') ||
    normalized.includes('commerce') ||
    normalized.includes('تجارت') ||
    normalized.includes('بازرگان') ||
    normalized.includes('طلا')
  ) {
    return 'merchant_guild';
  }
  if (
    normalized.includes('astral') ||
    normalized.includes('star') ||
    normalized.includes('cosmos') ||
    normalized.includes('celestial') ||
    normalized.includes('void') ||
    normalized.includes('اختر') ||
    normalized.includes('ستاره') ||
    normalized.includes('کیهان')
  ) {
    return 'astral_order';
  }
  if (
    normalized.includes('dao') ||
    normalized.includes('wisdom') ||
    normalized.includes('academy') ||
    normalized.includes('spirit') ||
    normalized.includes('دائو') ||
    normalized.includes('حکمت') ||
    normalized.includes('روح')
  ) {
    return 'dao_academy';
  }
  return null;
}

export function resolveDiplomaticBorderDirective(
  relation: DiplomaticRelationState = 'neutral'
): DiplomaticBorderDirective {
  if (relation in BORDER_DIRECTIVES) {
    return BORDER_DIRECTIVES[relation];
  }
  return BORDER_DIRECTIVES.neutral;
}

export function resolveCitySchoolTemple(
  cityIndex: number,
  dominantDaoHint?: string
): SchoolTempleMarker {
  const safeCityIndex = Number.isFinite(cityIndex) ? Math.max(0, Math.floor(cityIndex)) : 0;
  const hintedKind = resolveTempleKindFromHint(dominantDaoHint);
  const spec =
    (hintedKind ? TEMPLE_SPECS.find((item) => item.kind === hintedKind) : undefined) ??
    TEMPLE_SPECS[safeCityIndex % TEMPLE_SPECS.length];

  return {
    cityIndex: safeCityIndex,
    kind: spec.kind,
    titleFa: spec.titleFa,
    roofColorHex: spec.roofColorHex,
    glowColorHex: spec.glowColorHex,
  };
}

export function computeCaravanArcPosition(
  start: readonly [number, number, number],
  end: readonly [number, number, number],
  progress01: number,
  arcHeight: number,
  out: [number, number, number]
): [number, number, number] {
  const rawT = safeFinite(progress01, 0);
  const t = rawT < 0 ? 0 : rawT > 1 ? 1 : rawT;
  const safeHeight = safeFinite(arcHeight, 0);

  const sx = safeFinite(start[0], 0);
  const sy = safeFinite(start[1], 0);
  const sz = safeFinite(start[2], 0);

  const ex = safeFinite(end[0], 0);
  const ey = safeFinite(end[1], 0);
  const ez = safeFinite(end[2], 0);

  const arcOffset = 4 * t * (1 - t) * safeHeight;

  out[0] = sx + (ex - sx) * t;
  out[1] = sy + (ey - sy) * t + arcOffset;
  out[2] = sz + (ez - sz) * t;

  return out;
}
