/**
 * کارگردان نورپردازی سینمایی سه‌نقطه‌ای، Rim Light و اتمسفر متصل به TakvinGenesisAI (فاز ۲۴ تا ۲۷ از نقشه‌راه ۷ — فازهای ۲۴۴ تا ۲۴۷ کل)
 *
 * نور کلیدی خورشید، نور پرکننده آسمان/زمین (Hemisphere)، نور لبه‌ای (Rim Light)،
 * درخشش مشعل‌های شبانه، مه اتمسفریک و ACESFilmic Exposure را بر اساس چرخه شبانه‌روز و sensorySignal تنظیم می‌کند.
 */

export type TakvinSensoryMood =
  | 'golden_age'
  | 'tranquil'
  | 'storm'
  | 'war_siege'
  | 'drought'
  | 'frost';

export interface CinematicLightingInput {
  readonly nightIntensity: number; // 0 (روز کامل) .. 1 (شب کامل)
  readonly mood?: TakvinSensoryMood;
  readonly thermalPresetId?: string;
  readonly graphicsQuality?: string;
}

export interface CinematicLightingDirective {
  readonly hemiSkyHex: string;
  readonly hemiGroundHex: string;
  readonly hemiIntensity: number;
  readonly rimLightHex: string;
  readonly rimLightIntensity: number;
  readonly rimLightEnabled: boolean;
  readonly rimLightPosition: readonly [number, number, number];
  readonly warmNightAccentHex: string;
  readonly warmNightAccentIntensity: number;
  readonly toneMappingExposure: number;
  readonly isUltraCool: boolean;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

export function computeCinematicLightingDirective(
  input: CinematicLightingInput,
): CinematicLightingDirective {
  const night = clamp01(input.nightIntensity);
  const mood: TakvinSensoryMood = input.mood ?? 'tranquil';
  const isUltraCool =
    input.thermalPresetId === 'ultra_cool' || input.graphicsQuality === 'low';

  // پالت آسمان/زمین و Rim Light بر اساس حس‌وحال sensorySignal از TakvinGenesisAI
  let hemiSkyHex = night > 0.55 ? '#1e3a8a' : '#bae6fd';
  let hemiGroundHex = night > 0.55 ? '#0f172a' : '#78716c';
  let rimLightHex = night > 0.55 ? '#38bdf8' : '#fef08a';
  let hemiBase = 0.62;
  let rimBase = 0.55;
  let exposure = 1.08;

  switch (mood) {
    case 'golden_age':
      hemiSkyHex = night > 0.55 ? '#312e81' : '#fde68a';
      hemiGroundHex = '#92400e';
      rimLightHex = '#fbbf24';
      hemiBase = 0.72;
      rimBase = 0.68;
      exposure = 1.14;
      break;
    case 'war_siege':
      hemiSkyHex = '#7f1d1d';
      hemiGroundHex = '#292524';
      rimLightHex = '#fb923c';
      hemiBase = 0.52;
      rimBase = 0.72;
      exposure = 1.04;
      break;
    case 'storm':
      hemiSkyHex = '#334155';
      hemiGroundHex = '#1e293b';
      rimLightHex = '#67e8f9';
      hemiBase = 0.48;
      rimBase = 0.62;
      exposure = 0.98;
      break;
    case 'drought':
      hemiSkyHex = '#fed7aa';
      hemiGroundHex = '#9a3412';
      rimLightHex = '#f59e0b';
      hemiBase = 0.68;
      rimBase = 0.58;
      exposure = 1.12;
      break;
    case 'frost':
      hemiSkyHex = '#e0f2fe';
      hemiGroundHex = '#64748b';
      rimLightHex = '#7dd3fc';
      hemiBase = 0.66;
      rimBase = 0.64;
      exposure = 1.1;
      break;
    case 'tranquil':
    default:
      break;
  }

  const hemiIntensity = Number(
    (hemiBase * (1 - night * 0.42) * (isUltraCool ? 0.92 : 1)).toFixed(3),
  );
  const rimLightIntensity = isUltraCool
    ? 0
    : Number((rimBase * (0.75 + night * 0.45)).toFixed(3));
  const warmNightAccentIntensity = Number((night * (isUltraCool ? 0.35 : 0.85)).toFixed(3));

  return {
    hemiSkyHex,
    hemiGroundHex,
    hemiIntensity,
    rimLightHex,
    rimLightIntensity,
    rimLightEnabled: !isUltraCool,
    rimLightPosition: [-68, 52, -74],
    warmNightAccentHex: '#fb923c',
    warmNightAccentIntensity,
    toneMappingExposure: Number(
      (exposure - night * 0.08).toFixed(3),
    ),
    isUltraCool,
  };
}
