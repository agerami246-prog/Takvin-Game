export const TERRAFORMING_TOOL_THEME_SCHEMA_VERSION = 2 as const;

export type TerraformingToolId = 'raise' | 'dig' | 'spring' | 'flatten';

export interface TerraformingToolThemeSpec {
  id: TerraformingToolId;
  labelFa: string;
  shortHintFa: string;
  primaryHex: string;
  haloHex: string;
  primaryRgb: readonly [number, number, number];
  haloRgb: readonly [number, number, number];
  defaultRadius: number;
  pulseSpeed: number;
}

export interface StepBrushColorTransitionParams {
  currentRgb: [number, number, number];
  targetRgb: readonly [number, number, number];
  deltaSec: number;
  blendSpeed?: number;
}

export const DEFAULT_TOOL_COLOR_BLEND_SPEED = 14;

function clampUnitChannel(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export const TERRAFORMING_TOOL_THEMES: Readonly<
  Record<TerraformingToolId, TerraformingToolThemeSpec>
> = {
  raise: {
    id: 'raise',
    labelFa: 'بالا بردن و کوهسازی',
    shortHintFa: 'کشیدن روی زمین برای بالا آوردن تپه و کوه طلایی',
    primaryHex: '#FBBF24',
    haloHex: '#F59E0B',
    primaryRgb: [251 / 255, 191 / 255, 36 / 255] as const,
    haloRgb: [245 / 255, 158 / 255, 11 / 255] as const,
    defaultRadius: 2.5,
    pulseSpeed: 2.6,
  },
  dig: {
    id: 'dig',
    labelFa: 'حفر کانال و دره‌سازی',
    shortHintFa: 'حفر بستر رودخانه، دریاچه و کانال‌های آبی',
    primaryHex: '#38BDF8',
    haloHex: '#0284C7',
    primaryRgb: [56 / 255, 189 / 255, 248 / 255] as const,
    haloRgb: [2 / 255, 132 / 255, 199 / 255] as const,
    defaultRadius: 2.2,
    pulseSpeed: 3.0,
  },
  spring: {
    id: 'spring',
    labelFa: 'کاشت چشمه نورانی',
    shortHintFa: 'ایجاد سرچشمه آب زنده و تغذیه سبزینگی پیرامون',
    primaryHex: '#34D399',
    haloHex: '#10B981',
    primaryRgb: [52 / 255, 211 / 255, 153 / 255] as const,
    haloRgb: [16 / 255, 185 / 255, 129 / 255] as const,
    defaultRadius: 1.8,
    pulseSpeed: 3.4,
  },
  flatten: {
    id: 'flatten',
    labelFa: 'هموارسازی و فلات‌سازی',
    shortHintFa: 'تراز کردن سطح زمین برای ساخت مسیر و تراس',
    primaryHex: '#F8FAFC',
    haloHex: '#CBD5E1',
    primaryRgb: [248 / 255, 250 / 255, 252 / 255] as const,
    haloRgb: [203 / 255, 213 / 255, 225 / 255] as const,
    defaultRadius: 2.8,
    pulseSpeed: 2.2,
  },
};

export function isTerraformingToolId(value: unknown): value is TerraformingToolId {
  return (
    value === 'raise' ||
    value === 'dig' ||
    value === 'spring' ||
    value === 'flatten'
  );
}

/**
 * Deterministic tool theme lookup falling back safely to 'raise'
 * on unknown, null, undefined, or malformed input.
 */
export function resolveTerraformingToolTheme(
  toolId?: string | null,
): TerraformingToolThemeSpec {
  if (typeof toolId === 'string') {
    const normalized = toolId.trim().toLowerCase();
    if (isTerraformingToolId(normalized)) {
      return TERRAFORMING_TOOL_THEMES[normalized];
    }
  }
  return TERRAFORMING_TOOL_THEMES.raise;
}

/**
 * 100% zero-allocation in-place exponential damping for RGB tuples in [0, 1].
 * Safely guards non-finite deltaSec, blendSpeed, and RGB channel inputs.
 */
export function stepBrushColorTransition(
  params: StepBrushColorTransitionParams,
): void {
  if (!params || !Array.isArray(params.currentRgb) || !Array.isArray(params.targetRgb)) {
    return;
  }

  const { currentRgb, targetRgb, deltaSec, blendSpeed } = params;

  const targetR = clampUnitChannel(targetRgb[0], 0);
  const targetG = clampUnitChannel(targetRgb[1], 0);
  const targetB = clampUnitChannel(targetRgb[2], 0);

  const curR = clampUnitChannel(currentRgb[0], targetR);
  const curG = clampUnitChannel(currentRgb[1], targetG);
  const curB = clampUnitChannel(currentRgb[2], targetB);

  const safeDelta =
    typeof deltaSec === 'number' && Number.isFinite(deltaSec) && deltaSec > 0
      ? Math.min(deltaSec, 1)
      : 0;

  const safeSpeed =
    typeof blendSpeed === 'number' && Number.isFinite(blendSpeed) && blendSpeed > 0
      ? blendSpeed
      : DEFAULT_TOOL_COLOR_BLEND_SPEED;

  if (safeDelta <= 0) {
    currentRgb[0] = curR;
    currentRgb[1] = curG;
    currentRgb[2] = curB;
    return;
  }

  const alpha = clampUnitChannel(1 - Math.exp(-safeSpeed * safeDelta), 1);

  const nextR = curR + (targetR - curR) * alpha;
  const nextG = curG + (targetG - curG) * alpha;
  const nextB = curB + (targetB - curB) * alpha;

  currentRgb[0] = Math.abs(targetR - nextR) < 1e-4 ? targetR : clampUnitChannel(nextR, targetR);
  currentRgb[1] = Math.abs(targetG - nextG) < 1e-4 ? targetG : clampUnitChannel(nextG, targetG);
  currentRgb[2] = Math.abs(targetB - nextB) < 1e-4 ? targetB : clampUnitChannel(nextB, targetB);
}
