/**
 * موتور انیمیشن رویه‌ای اندام‌ها با ساختار SoA و Zero-Allocation (فاز ۱۴ از نقشه‌راه ۷ — فاز ۲۳۴ کل)
 *
 * حرکت ریتمیک گام‌برداشتن، تاب بدن، رژه و کار کردن را روی آرایه‌های از پیش تخصیص‌یافته
 * در useFrame محاسبه می‌کند و هیچ آبجکت جدیدی در حلقه فریم نمی‌سازد.
 */

export type HumanoidMotionMode = 'walk' | 'march' | 'work' | 'idle';

export interface HumanoidMotionPoolSoA {
  readonly count: number;
  readonly phases: Float32Array;
  readonly speeds: Float32Array;
  readonly bobY: Float32Array;
  readonly leanPitch: Float32Array;
  readonly swayRoll: Float32Array;
}

export function createHumanoidMotionPoolSoA(
  count: number,
  mode: HumanoidMotionMode = 'walk',
): HumanoidMotionPoolSoA {
  const safeCount = Math.max(0, Math.floor(count));
  const phases = new Float32Array(safeCount);
  const speeds = new Float32Array(safeCount);
  const bobY = new Float32Array(safeCount);
  const leanPitch = new Float32Array(safeCount);
  const swayRoll = new Float32Array(safeCount);

  const baseSpeed =
    mode === 'march' ? 5.6 : mode === 'work' ? 4.2 : mode === 'idle' ? 1.8 : 4.8;

  for (let i = 0; i < safeCount; i += 1) {
    phases[i] = (i * 1.6180339) % (Math.PI * 2);
    speeds[i] = baseSpeed * (0.9 + ((i % 5) * 0.05));
  }

  return { count: safeCount, phases, speeds, bobY, leanPitch, swayRoll };
}

export function stepHumanoidMotionPoolInPlace(
  pool: HumanoidMotionPoolSoA,
  deltaSeconds: number,
  mode: HumanoidMotionMode,
  prefersReducedMotion = false,
): void {
  const dt = Math.min(Math.max(deltaSeconds, 0), 0.05);
  const motionScale = prefersReducedMotion ? 0.2 : 1.0;

  const bobAmp =
    (mode === 'march' ? 0.28 : mode === 'walk' ? 0.22 : mode === 'work' ? 0.14 : 0.05) *
    motionScale;
  const swayAmp =
    (mode === 'march' ? 0.09 : mode === 'walk' ? 0.08 : mode === 'work' ? 0.04 : 0.015) *
    motionScale;
  const pitchAmp =
    (mode === 'work' ? 0.16 : mode === 'march' ? 0.07 : mode === 'walk' ? 0.05 : 0.02) *
    motionScale;

  const TWO_PI = Math.PI * 2;
  for (let i = 0; i < pool.count; i += 1) {
    const nextPhase = (pool.phases[i] + dt * pool.speeds[i] * motionScale) % TWO_PI;
    pool.phases[i] = nextPhase;
    // گام دوضربی (دو بار بالا رفتن بدن در هر چرخه کامل پاها)
    pool.bobY[i] = Math.abs(Math.sin(nextPhase)) * bobAmp;
    pool.swayRoll[i] = Math.sin(nextPhase) * swayAmp;
    pool.leanPitch[i] =
      mode === 'work'
        ? Math.max(0, Math.sin(nextPhase)) * pitchAmp
        : Math.cos(nextPhase * 2) * pitchAmp;
  }
}
