/**
 * Offline-AI Cosmic Black Hole Engine (Takvin)
 * Deterministic, zero-allocation gravitational & Hawking lifecycle simulation.
 */

import { scheduleNonBlockingStorageSet } from './nonBlockingStorageBatcher';

export type BlackHolePhase =
  | 'dormant'
  | 'feeding'
  | 'flaring'
  | 'containment'
  | 'critical';

export interface BlackHoleAiInputs {
  planetSeedId: string;
  gameYear: number;
  playerLevel: number;
  singularityTechLevel?: number;
  containmentBoost?: number; // 0..1 from player containment pulses
  timeSec: number;
}

export interface BlackHoleAiSnapshot {
  phase: BlackHolePhase;
  phaseLabelFa: string;
  phaseSummaryFa: string;
  accentHex: string;
  massSolar: number;
  instability: number; // 0..1
  accretionDensity: number; // 0..1
  hawkingCharge: number; // 0..1
  tidalPullFactor: number; // 0..1
  containmentStrength: number; // 0..1
  diskSpeedMul: number; // 0.65..2.2
  flareIntensity: number; // 0..1
  yieldMultiplier: number; // 0.85..1.65
}

export interface CosmicMissionEvaluation {
  successChance: number; // 0.35..0.98
  succeeded: boolean;
  yieldMultiplier: number;
  statusNoteFa: string;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function hashSeed(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h % 10000) / 10000;
}

export function createBlackHoleAiSnapshot(): BlackHoleAiSnapshot {
  return {
    phase: 'feeding',
    phaseLabelFa: 'برافزایش پایدار',
    phaseSummaryFa: 'دیسک پلاسما در حال جذب ذرات کیهانی است؛ شرایط برای کاوش و برداشت متعادل است.',
    accentHex: '#a855f7',
    massSolar: 4.2,
    instability: 0.28,
    accretionDensity: 0.55,
    hawkingCharge: 0.42,
    tidalPullFactor: 0.34,
    containmentStrength: 0.35,
    diskSpeedMul: 1.0,
    flareIntensity: 0.25,
    yieldMultiplier: 1.0,
  };
}

/**
 * Zero-allocation in-place update safe for 60fps useFrame loops.
 */
export function evaluateBlackHoleAiSnapshotInPlace(
  inputs: BlackHoleAiInputs,
  out: BlackHoleAiSnapshot,
): BlackHoleAiSnapshot {
  const seedOffset = hashSeed(inputs.planetSeedId || 'takvin_default');
  const year = Number.isFinite(inputs.gameYear) ? Math.max(1, inputs.gameYear) : 1;
  const level = Number.isFinite(inputs.playerLevel) ? Math.max(1, inputs.playerLevel) : 1;
  const techLvl = Math.max(0, Math.min(10, Math.floor(inputs.singularityTechLevel ?? 0)));
  const containmentBoost = clamp01(inputs.containmentBoost ?? 0);
  const t = Number.isFinite(inputs.timeSec) ? inputs.timeSec : 0;

  // Deterministic cyclic wave combining cosmic year + real-time orbital oscillation
  const slowCycle = Math.sin(year * 0.27 + seedOffset * Math.PI * 2 + t * 0.045);
  const fastRipple = Math.sin(t * 0.32 + seedOffset * 13.7) * 0.14;

  const baseContainment = clamp01(0.18 + techLvl * 0.075 + Math.min(0.25, level * 0.018) + containmentBoost * 0.45);
  const rawInstability = clamp01(0.42 + slowCycle * 0.36 + fastRipple - baseContainment * 0.38);
  const accretionDensity = clamp01(0.48 + Math.cos(year * 0.19 + seedOffset * 9.3 + t * 0.03) * 0.32 + rawInstability * 0.2);
  const hawkingCharge = clamp01(0.3 + accretionDensity * 0.45 + Math.max(0, slowCycle) * 0.25);
  const tidalPullFactor = clamp01(0.22 + rawInstability * 0.58 + accretionDensity * 0.2);
  const massSolar = Number((3.4 + seedOffset * 4.8 + Math.min(12, year * 0.045)).toFixed(2));

  let phase: BlackHolePhase = 'feeding';
  let phaseLabelFa = 'برافزایش پایدار';
  let phaseSummaryFa = 'جریان ماده در دیسک برافزایشی منظم است؛ زمان مناسبی برای مأموریت‌های اکتشافی.';
  let accentHex = '#a855f7';
  let flareIntensity = 0.25;
  let yieldMultiplier = 1.05;

  if (containmentBoost >= 0.42 && rawInstability < 0.45) {
    phase = 'containment';
    phaseLabelFa = 'مهار گرانشی فعال';
    phaseSummaryFa = 'سپرهای مهار تکینگی فعال‌اند؛ ریسک مأموریت‌ها کاهش یافته و برداشت هاوکینگ پایدار است.';
    accentHex = '#22d3ee';
    flareIntensity = 0.18;
    yieldMultiplier = 1.15;
  } else if (rawInstability >= 0.74) {
    phase = 'critical';
    phaseLabelFa = 'تلاطم افق رویداد';
    phaseSummaryFa = 'کشش جزرومدی در اوج است! پیش از اعزام ناوگان، «مهار گرانشی» را فعال کنید یا پاداش پرریسک بگیرید.';
    accentHex = '#f43f5e';
    flareIntensity = 0.92;
    yieldMultiplier = 1.45;
  } else if (hawkingCharge >= 0.72) {
    phase = 'flaring';
    phaseLabelFa = 'فوران تابش هاوکینگ';
    phaseSummaryFa = 'پنجره طلایی برداشت انرژی! مأموریت‌ها در این فاز تا ۳۵٪ پاداش حکمت و طلای بیشتری می‌دهند.';
    accentHex = '#f59e0b';
    flareIntensity = 0.72;
    yieldMultiplier = 1.35;
  } else if (accretionDensity < 0.38) {
    phase = 'dormant';
    phaseLabelFa = 'آرامش کیهانی';
    phaseSummaryFa = 'سیاه‌چاله در فاز کم‌نوسان است؛ مأموریت‌ها ایمن‌ترند اما تابش هاوکینگ کمتر است.';
    accentHex = '#6366f1';
    flareIntensity = 0.1;
    yieldMultiplier = 0.95;
  }

  out.phase = phase;
  out.phaseLabelFa = phaseLabelFa;
  out.phaseSummaryFa = phaseSummaryFa;
  out.accentHex = accentHex;
  out.massSolar = massSolar;
  out.instability = rawInstability;
  out.accretionDensity = accretionDensity;
  out.hawkingCharge = hawkingCharge;
  out.tidalPullFactor = tidalPullFactor;
  out.containmentStrength = baseContainment;
  out.diskSpeedMul = Number((0.72 + rawInstability * 1.15 + flareIntensity * 0.35).toFixed(3));
  out.flareIntensity = flareIntensity;
  out.yieldMultiplier = yieldMultiplier;
  return out;
}

export function computeCosmicMissionSuccessChance(params: {
  riskLabel: string;
  armyPower: number;
  minPower: number;
  heroCount: number;
  snapshot: BlackHoleAiSnapshot;
}): number {
  const baseByRisk =
    params.riskLabel.includes('کم')
      ? 0.94
      : params.riskLabel.includes('متوسط')
        ? 0.84
        : params.riskLabel.includes('پرخطر')
          ? 0.72
          : 0.62;
  const powerRatio = params.minPower > 0 ? params.armyPower / params.minPower : 1.5;
  const powerBonus = Math.min(0.14, Math.max(-0.12, (powerRatio - 1) * 0.12));
  const heroBonus = Math.min(0.1, params.heroCount * 0.025);
  const containmentBonus = params.snapshot.containmentStrength * 0.14;
  const instabilityPenalty = params.snapshot.instability * 0.18;
  return Math.max(0.38, Math.min(0.98, baseByRisk + powerBonus + heroBonus + containmentBonus - instabilityPenalty));
}

export function evaluateCosmicMissionOutcome(params: {
  missionId: string;
  riskLabel: string;
  armyPower: number;
  minPower: number;
  heroCount: number;
  snapshot: BlackHoleAiSnapshot;
  rollSeed: number;
}): CosmicMissionEvaluation {
  const successChance = computeCosmicMissionSuccessChance(params);
  // Deterministic pseudo-random roll in [0, 1)
  const raw = Math.sin(params.rollSeed * 12.9898 + hashSeed(params.missionId) * 78.233) * 43758.5453;
  const roll = raw - Math.floor(raw);
  const succeeded = roll <= successChance;

  if (succeeded) {
    return {
      successChance,
      succeeded: true,
      yieldMultiplier: params.snapshot.yieldMultiplier,
      statusNoteFa:
        params.snapshot.phase === 'flaring'
          ? 'برداشت طلایی در اوج فوران هاوکینگ!'
          : params.snapshot.phase === 'containment'
            ? 'عملیات تحت پوشش سپر مهار گرانشی با موفقیت کامل انجام شد.'
            : 'ناوگان با داده‌های کامل از افق رویداد بازگشت.',
    };
  }

  // Anti-soft-lock: partial salvage even on turbulent setback
  return {
    successChance,
    succeeded: false,
    yieldMultiplier: 0.45,
    statusNoteFa:
      'تلاطم جزرومدی ناوگان را وادار به عقب‌نشینی کرد؛ ۴۵٪ غنیمت و داده‌های اضطراری بازیابی شد.',
  };
}

const COOLDOWN_STORAGE_PREFIX = 'takvin_bh_cooldowns_v1_';

export function loadPersistedBlackHoleCooldowns(saveId: string): Record<string, number> {
  if (typeof window === 'undefined' || !saveId) return {};
  try {
    const raw = window.localStorage.getItem(`${COOLDOWN_STORAGE_PREFIX}${saveId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const now = Date.now();
    const cleaned: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > now) {
        cleaned[k] = v;
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

export function persistBlackHoleCooldowns(saveId: string, cooldowns: Record<string, number>): void {
  if (typeof window === 'undefined' || !saveId) return;
  scheduleNonBlockingStorageSet(`${COOLDOWN_STORAGE_PREFIX}${saveId}`, JSON.stringify(cooldowns));
}
