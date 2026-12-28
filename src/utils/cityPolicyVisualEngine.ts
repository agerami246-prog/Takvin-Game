export type CityPolicyDecreeId =
  | 'balanced_tax'
  | 'light_tax'
  | 'heavy_tax'
  | 'martial_law'
  | 'free_trade'
  | 'science_subsidy';

export interface CityPolicyDecreeSpec {
  id: CityPolicyDecreeId;
  titleFa: string;
  shortEffectFa: string;
  bannerPrimaryHex: string;
  bannerTrimHex: string;
  hallLightHex: string;
  goldMultiplier: number;
  wisdomMultiplier: number;
  moraleDelta: number;
  securityDelta: number;
}

export interface CityPolicyVisualProfile {
  activeDecreeId: CityPolicyDecreeId;
  titleFa: string;
  bannerPrimaryHex: string;
  bannerTrimHex: string;
  hallLightHex: string;
  flagSwaySpeed: number;
  isStrictMode: boolean;
  isFestiveMode: boolean;
}

export interface CityPolicyState {
  activeDecreeId: CityPolicyDecreeId;
  lastChangedGameDay: number;
  enactedCount: number;
}

const DEFAULT_DECREE_ID: CityPolicyDecreeId = 'balanced_tax';

const CITY_POLICY_DECREES: readonly CityPolicyDecreeSpec[] = Object.freeze([
  Object.freeze({
    id: 'balanced_tax',
    titleFa: 'مالیات متعادل',
    shortEffectFa: 'تعادل پایدار میان درآمد خزانه، رضایت مردم و امنیت شهر',
    bannerPrimaryHex: '#1e4b8f',
    bannerTrimHex: '#d9a441',
    hallLightHex: '#ffd98a',
    goldMultiplier: 1.0,
    wisdomMultiplier: 1.0,
    moraleDelta: 0,
    securityDelta: 0,
  }),
  Object.freeze({
    id: 'light_tax',
    titleFa: 'مالیات سبک و رفاه',
    shortEffectFa: 'افزایش رضایت و حال‌وهوای جشن در شهر با درآمد مالیاتی کمتر',
    bannerPrimaryHex: '#15803d',
    bannerTrimHex: '#eab308',
    hallLightHex: '#fde68a',
    goldMultiplier: 0.85,
    wisdomMultiplier: 1.05,
    moraleDelta: 12,
    securityDelta: 2,
  }),
  Object.freeze({
    id: 'heavy_tax',
    titleFa: 'مالیات سنگین خزانه',
    shortEffectFa: 'افزایش چشمگیر طلای خزانه به بهای کاهش رضایت شهروندان',
    bannerPrimaryHex: '#881337',
    bannerTrimHex: '#b45309',
    hallLightHex: '#fca5a5',
    goldMultiplier: 1.35,
    wisdomMultiplier: 0.95,
    moraleDelta: -14,
    securityDelta: -4,
  }),
  Object.freeze({
    id: 'martial_law',
    titleFa: 'حکومت نظامی و امنیت',
    shortEffectFa: 'تقویت شدید امنیت و نظم شهری با مقررات سخت‌گیرانه',
    bannerPrimaryHex: '#334155',
    bannerTrimHex: '#dc2626',
    hallLightHex: '#f87171',
    goldMultiplier: 0.9,
    wisdomMultiplier: 0.9,
    moraleDelta: -8,
    securityDelta: 18,
  }),
  Object.freeze({
    id: 'free_trade',
    titleFa: 'آزادی تجارت و بازار',
    shortEffectFa: 'رونق بازار، افزایش مبادلات تجاری و رشد درآمد طلا',
    bannerPrimaryHex: '#d97706',
    bannerTrimHex: '#0d9488',
    hallLightHex: '#fcd34d',
    goldMultiplier: 1.25,
    wisdomMultiplier: 1.05,
    moraleDelta: 5,
    securityDelta: -2,
  }),
  Object.freeze({
    id: 'science_subsidy',
    titleFa: 'یارانه علم و پژوهش',
    shortEffectFa: 'جهش تولید دانش و شکوفایی مراکز علمی و پژوهشی شهر',
    bannerPrimaryHex: '#312e81',
    bannerTrimHex: '#06b6d4',
    hallLightHex: '#67e8f9',
    goldMultiplier: 0.9,
    wisdomMultiplier: 1.35,
    moraleDelta: 4,
    securityDelta: 2,
  }),
]);

const CITY_POLICY_DECREE_MAP: Readonly<Record<CityPolicyDecreeId, CityPolicyDecreeSpec>> =
  Object.freeze({
    balanced_tax: CITY_POLICY_DECREES[0],
    light_tax: CITY_POLICY_DECREES[1],
    heavy_tax: CITY_POLICY_DECREES[2],
    martial_law: CITY_POLICY_DECREES[3],
    free_trade: CITY_POLICY_DECREES[4],
    science_subsidy: CITY_POLICY_DECREES[5],
  });

const FLAG_SWAY_SPEED_BY_DECREE: Readonly<Record<CityPolicyDecreeId, number>> = Object.freeze({
  balanced_tax: 1.0,
  light_tax: 1.25,
  heavy_tax: 0.75,
  martial_law: 0.65,
  free_trade: 1.35,
  science_subsidy: 1.05,
});

function sanitizeNonNegativeInt(value: number, fallback: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : fallback;
}

export function createDefaultCityPolicyState(): CityPolicyState {
  return {
    activeDecreeId: DEFAULT_DECREE_ID,
    lastChangedGameDay: 0,
    enactedCount: 0,
  };
}

export function getCityPolicyDecrees(): readonly CityPolicyDecreeSpec[] {
  return CITY_POLICY_DECREES;
}

export function getCityPolicySpec(decreeId: CityPolicyDecreeId): CityPolicyDecreeSpec {
  return CITY_POLICY_DECREE_MAP[decreeId] ?? CITY_POLICY_DECREE_MAP[DEFAULT_DECREE_ID];
}

export function getCityPolicyVisualProfile(
  decreeId: CityPolicyDecreeId
): CityPolicyVisualProfile {
  const spec = getCityPolicySpec(decreeId);
  return {
    activeDecreeId: spec.id,
    titleFa: spec.titleFa,
    bannerPrimaryHex: spec.bannerPrimaryHex,
    bannerTrimHex: spec.bannerTrimHex,
    hallLightHex: spec.hallLightHex,
    flagSwaySpeed: FLAG_SWAY_SPEED_BY_DECREE[spec.id],
    isStrictMode: spec.id === 'martial_law',
    isFestiveMode: spec.id === 'light_tax',
  };
}

export function enactCityPolicyDecree(
  state: CityPolicyState,
  decreeId: CityPolicyDecreeId,
  currentGameDay: number
): { nextState: CityPolicyState; spec: CityPolicyDecreeSpec; messageFa: string } {
  const spec = getCityPolicySpec(decreeId);
  const safeLastChangedDay = sanitizeNonNegativeInt(state.lastChangedGameDay, 0);
  const safeCurrentGameDay = sanitizeNonNegativeInt(currentGameDay, safeLastChangedDay);
  const safeEnactedCount = sanitizeNonNegativeInt(state.enactedCount, 0);

  if (state.activeDecreeId === spec.id) {
    return {
      nextState: {
        activeDecreeId: spec.id,
        lastChangedGameDay: safeLastChangedDay,
        enactedCount: safeEnactedCount,
      },
      spec,
      messageFa: `فرمان «${spec.titleFa}» هم‌اکنون در شهر فعال است.`,
    };
  }

  return {
    nextState: {
      activeDecreeId: spec.id,
      lastChangedGameDay: safeCurrentGameDay,
      enactedCount: safeEnactedCount + 1,
    },
    spec,
    messageFa: `فرمان «${spec.titleFa}» در شهر به اجرا درآمد.`,
  };
}
