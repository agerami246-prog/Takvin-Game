/**
 * آداپتور ژنوم ظاهری و معماری متصل به TakvinGenesisAI (فاز ۱۳ از نقشه‌راه ۷ — فاز ۲۳۳ کل)
 *
 * فیزیک سیاره (جاذبه)، اقلیم کوپن (دما و رطوبت) و فرهنگ نژاد را از موتور آفلاین می‌خواند
 * و تناسب قد/شانه، پالت پوشاک و سبک سقف/طاق معماری را به‌صورت قطعی تولید می‌کند.
 */

export type ArchitecturalRoofStyle =
  | 'persian_dome'
  | 'stepped_ziggurat'
  | 'pagoda_eaves'
  | 'crystalline_spire';

export interface TakvinPlanetArtGenes {
  readonly gravityG: number; // ~0.4 .. 2.6 (Earth = 1.0)
  readonly avgTempC: number; // -85 .. +105
  readonly moisture: number; // 0 .. 1
  readonly eraLevel: number; // 1 .. 10
  readonly raceSeed: number;
}

export interface HumanoidMorphologyProfile {
  readonly heightScale: number;
  readonly shoulderWidthScale: number;
  readonly torsoBulkScale: number;
  readonly skinHex: string;
  readonly tunicHex: string;
  readonly trousersHex: string;
  readonly cloakHex: string;
  readonly metalAccentHex: string;
  readonly headgearStyle: 'turban' | 'hood' | 'helm' | 'crown_band' | 'straw_hat';
  readonly heavyCloakForCold: boolean;
}

export interface ArchitectureCulturePalette {
  readonly roofStyle: ArchitecturalRoofStyle;
  readonly stonePrimaryHex: string;
  readonly stoneTrimHex: string;
  readonly roofHex: string;
  readonly bannerHex: string;
  readonly timberHex: string;
  readonly glowHex: string;
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

export function deriveHumanoidMorphologyFromAi(
  genes: TakvinPlanetArtGenes,
): HumanoidMorphologyProfile {
  const g = clamp(genes.gravityG, 0.35, 2.8);
  const temp = clamp(genes.avgTempC, -90, 110);
  const moisture = clamp(genes.moisture, 0, 1);

  // جاذبه بالا -> قد کوتاه‌تر و شانه‌های پهن‌تر؛ جاذبه پایین -> قد کشیده‌تر
  const heightScale = clamp(1.08 - (g - 1.0) * 0.14, 0.82, 1.24);
  const shoulderWidthScale = clamp(1.0 + (g - 1.0) * 0.18, 0.86, 1.28);
  const torsoBulkScale = clamp(1.0 + (g - 1.0) * 0.15, 0.88, 1.25);

  const isCold = temp < 6;
  const isHotArid = temp > 27 && moisture < 0.45;
  const isVolcanic = temp > 55;

  const skinPalettes = ['#e8be9e', '#d6a47c', '#c68b59', '#f1c9a5', '#b57b52'];
  const skinHex = skinPalettes[Math.abs(Math.floor(genes.raceSeed)) % skinPalettes.length];

  if (isVolcanic) {
    return {
      heightScale,
      shoulderWidthScale,
      torsoBulkScale,
      skinHex: '#c9936b',
      tunicHex: '#3f2e2b',
      trousersHex: '#1f1b24',
      cloakHex: '#b45309',
      metalAccentHex: '#f59e0b',
      headgearStyle: 'helm',
      heavyCloakForCold: false,
    };
  }

  if (isCold) {
    return {
      heightScale,
      shoulderWidthScale,
      torsoBulkScale,
      skinHex: '#f1d0b5',
      tunicHex: '#1e3a5f',
      trousersHex: '#1e293b',
      cloakHex: '#cbd5e1',
      metalAccentHex: '#94a3b8',
      headgearStyle: 'hood',
      heavyCloakForCold: true,
    };
  }

  if (isHotArid) {
    return {
      heightScale,
      shoulderWidthScale,
      torsoBulkScale,
      skinHex,
      tunicHex: '#d97706',
      trousersHex: '#78350f',
      cloakHex: '#0284c7',
      metalAccentHex: '#fbbf24',
      headgearStyle: 'turban',
      heavyCloakForCold: false,
    };
  }

  // اقلیم معتدل / ایران‌شهر
  return {
    heightScale,
    shoulderWidthScale,
    torsoBulkScale,
    skinHex,
    tunicHex: moisture > 0.6 ? '#0f766e' : '#1d4ed8',
    trousersHex: '#334155',
    cloakHex: '#9f1239',
    metalAccentHex: '#eab308',
    headgearStyle: genes.eraLevel >= 4 ? 'crown_band' : 'turban',
    heavyCloakForCold: false,
  };
}

export function deriveArchitecturePaletteFromAi(
  genes: TakvinPlanetArtGenes,
): ArchitectureCulturePalette {
  const temp = clamp(genes.avgTempC, -90, 110);
  const moisture = clamp(genes.moisture, 0, 1);
  const seedMod = Math.abs(Math.floor(genes.raceSeed)) % 4;

  const roofStyles: readonly ArchitecturalRoofStyle[] = [
    'persian_dome',
    'stepped_ziggurat',
    'pagoda_eaves',
    'crystalline_spire',
  ];
  const roofStyle: ArchitecturalRoofStyle =
    genes.eraLevel >= 6
      ? 'crystalline_spire'
      : temp > 28 && moisture < 0.45
        ? 'persian_dome'
        : roofStyles[seedMod];

  if (temp < 6) {
    return {
      roofStyle,
      stonePrimaryHex: '#cbd5e1',
      stoneTrimHex: '#475569',
      roofHex: '#1e3a8a',
      bannerHex: '#38bdf8',
      timberHex: '#475569',
      glowHex: '#7dd3fc',
    };
  }

  if (temp > 55) {
    return {
      roofStyle: 'stepped_ziggurat',
      stonePrimaryHex: '#44403c',
      stoneTrimHex: '#78716c',
      roofHex: '#9a3412',
      bannerHex: '#f97316',
      timberHex: '#292524',
      glowHex: '#fb923c',
    };
  }

  if (temp > 27 && moisture < 0.45) {
    return {
      roofStyle: 'persian_dome',
      stonePrimaryHex: '#d6b483',
      stoneTrimHex: '#a16207',
      roofHex: '#0284c7',
      bannerHex: '#d97706',
      timberHex: '#78350f',
      glowHex: '#fde047',
    };
  }

  return {
    roofStyle,
    stonePrimaryHex: '#d6ccc2',
    stoneTrimHex: '#64748b',
    roofHex: '#0f766e',
    bannerHex: '#b91c1c',
    timberHex: '#6b4423',
    glowHex: '#38bdf8',
  };
}
