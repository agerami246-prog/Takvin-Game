export type CosmicTimeSpeedMultiplier = 1 | 2 | 5;

export interface TimePacingPreferences {
  speedMultiplier: CosmicTimeSpeedMultiplier;
  onlineMinutesPerGameDay: number;
  offlineHoursPerGameDay: number;
  maxOfflineHoursCap: number;
}

export interface OfflineCatchupResult {
  elapsedRealHours: number;
  simulatedGameDays: number;
  offlineGoldBonus: number;
  offlineEnergyRecovered: number;
  summaryFa: string;
}

export const TIME_PACING_STORAGE_KEY = 'takvin_time_pacing_v1';

export const DEFAULT_TIME_PACING: Readonly<TimePacingPreferences> = Object.freeze({
  speedMultiplier: 1,
  onlineMinutesPerGameDay: 6,
  offlineHoursPerGameDay: 1,
  maxOfflineHoursCap: 12,
});

function sanitizeSpeedMultiplier(val: unknown): CosmicTimeSpeedMultiplier {
  if (val === 1 || val === 2 || val === 5) {
    return val;
  }
  return DEFAULT_TIME_PACING.speedMultiplier;
}

function sanitizePositiveNumber(val: unknown, fallback: number, min = 0.1, max = 1000): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < min || num > max) {
    return fallback;
  }
  return num;
}

export function loadTimePacingPreferences(): TimePacingPreferences {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return { ...DEFAULT_TIME_PACING };
  }
  try {
    const raw = window.localStorage.getItem(TIME_PACING_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_TIME_PACING };
    }
    const parsed = JSON.parse(raw) as Partial<TimePacingPreferences> | null;
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_TIME_PACING };
    }
    return {
      speedMultiplier: sanitizeSpeedMultiplier(parsed.speedMultiplier),
      onlineMinutesPerGameDay: sanitizePositiveNumber(
        parsed.onlineMinutesPerGameDay,
        DEFAULT_TIME_PACING.onlineMinutesPerGameDay,
        0.5,
        120
      ),
      offlineHoursPerGameDay: sanitizePositiveNumber(
        parsed.offlineHoursPerGameDay,
        DEFAULT_TIME_PACING.offlineHoursPerGameDay,
        0.25,
        48
      ),
      maxOfflineHoursCap: sanitizePositiveNumber(
        parsed.maxOfflineHoursCap,
        DEFAULT_TIME_PACING.maxOfflineHoursCap,
        1,
        72
      ),
    };
  } catch {
    return { ...DEFAULT_TIME_PACING };
  }
}

export function saveTimePacingPreferences(prefs: TimePacingPreferences): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return;
  }
  try {
    const safePrefs: TimePacingPreferences = {
      speedMultiplier: sanitizeSpeedMultiplier(prefs.speedMultiplier),
      onlineMinutesPerGameDay: sanitizePositiveNumber(
        prefs.onlineMinutesPerGameDay,
        DEFAULT_TIME_PACING.onlineMinutesPerGameDay,
        0.5,
        120
      ),
      offlineHoursPerGameDay: sanitizePositiveNumber(
        prefs.offlineHoursPerGameDay,
        DEFAULT_TIME_PACING.offlineHoursPerGameDay,
        0.25,
        48
      ),
      maxOfflineHoursCap: sanitizePositiveNumber(
        prefs.maxOfflineHoursCap,
        DEFAULT_TIME_PACING.maxOfflineHoursCap,
        1,
        72
      ),
    };
    window.localStorage.setItem(TIME_PACING_STORAGE_KEY, JSON.stringify(safePrefs));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function computeOnlineGameDayDelta(
  elapsedRealSeconds: number,
  prefs: TimePacingPreferences = DEFAULT_TIME_PACING
): number {
  const safeSeconds = Number.isFinite(elapsedRealSeconds) && elapsedRealSeconds > 0 ? elapsedRealSeconds : 0;
  if (safeSeconds === 0) return 0;

  const minutesPerDay = sanitizePositiveNumber(
    prefs.onlineMinutesPerGameDay,
    DEFAULT_TIME_PACING.onlineMinutesPerGameDay,
    0.5,
    120
  );
  const multiplier = sanitizeSpeedMultiplier(prefs.speedMultiplier);
  const secondsPerGameDay = minutesPerDay * 60;
  const delta = (safeSeconds / secondsPerGameDay) * multiplier;

  return Number.isFinite(delta) && delta > 0 ? delta : 0;
}

export function computeSafeOfflineCatchup(params: {
  elapsedRealMs: number;
  baseHourlyGoldIncome: number;
  currentEnergy: number;
  maxEnergy: number;
  prefs?: TimePacingPreferences;
}): OfflineCatchupResult {
  const prefs = params.prefs ?? DEFAULT_TIME_PACING;
  const rawMs = Number.isFinite(params.elapsedRealMs) && params.elapsedRealMs > 0 ? params.elapsedRealMs : 0;
  const maxCapHours = sanitizePositiveNumber(
    prefs.maxOfflineHoursCap,
    DEFAULT_TIME_PACING.maxOfflineHoursCap,
    1,
    72
  );
  const offlineHoursPerDay = sanitizePositiveNumber(
    prefs.offlineHoursPerGameDay,
    DEFAULT_TIME_PACING.offlineHoursPerGameDay,
    0.25,
    48
  );

  const rawHours = rawMs / (1000 * 60 * 60);
  const elapsedRealHours = Math.min(maxCapHours, Math.max(0, Number.isFinite(rawHours) ? rawHours : 0));

  if (elapsedRealHours < 0.05) {
    return {
      elapsedRealHours: 0,
      simulatedGameDays: 0,
      offlineGoldBonus: 0,
      offlineEnergyRecovered: 0,
      summaryFa: 'خوش برگشتید! زمان دوری بسیار کوتاه بود و شهر بدون تغییر به کار خود ادامه می‌دهد.',
    };
  }

  const simulatedGameDays = Math.max(
    1,
    Math.floor(elapsedRealHours / offlineHoursPerDay)
  );

  const safeHourlyGold =
    Number.isFinite(params.baseHourlyGoldIncome) && params.baseHourlyGoldIncome > 0
      ? params.baseHourlyGoldIncome
      : 50;
  const offlineGoldBonus = Math.max(0, Math.round(elapsedRealHours * safeHourlyGold));

  const safeCurrentEnergy =
    Number.isFinite(params.currentEnergy) && params.currentEnergy >= 0 ? params.currentEnergy : 0;
  const safeMaxEnergy =
    Number.isFinite(params.maxEnergy) && params.maxEnergy > 0 ? params.maxEnergy : 100;
  const energyDeficit = Math.max(0, safeMaxEnergy - safeCurrentEnergy);
  const recoveredRaw = Math.round(elapsedRealHours * 15);
  const offlineEnergyRecovered = Math.min(energyDeficit, Math.max(0, recoveredRaw));

  const hoursRounded = Math.round(elapsedRealHours * 10) / 10;
  const summaryFa = `در ${hoursRounded.toLocaleString('fa-IR')} ساعت غیبت شما، ${simulatedGameDays.toLocaleString('fa-IR')} روز در تقویم شهر گذشت و ${offlineGoldBonus.toLocaleString('fa-IR')} سکه طلا به خزانه افزوده شد.`;

  return {
    elapsedRealHours: hoursRounded,
    simulatedGameDays,
    offlineGoldBonus,
    offlineEnergyRecovered,
    summaryFa,
  };
}

export function getNextSpeedMultiplier(
  current: CosmicTimeSpeedMultiplier
): CosmicTimeSpeedMultiplier {
  if (current === 1) return 2;
  if (current === 2) return 5;
  return 1;
}
