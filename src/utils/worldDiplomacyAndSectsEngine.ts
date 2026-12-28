import type { CityPolicyDecreeId } from './cityPolicyVisualEngine';

export type DiplomacyStance = 'allied' | 'trade_pact' | 'neutral' | 'war';

export type CitySectId =
  | 'dao_celestial'
  | 'forge_order'
  | 'astral_scholars'
  | 'nature_wardens';

export interface CitySectSpec {
  id: CitySectId;
  nameFa: string;
  bonusFa: string;
  primaryHex: string;
  trimHex: string;
}

export interface CityDiplomacyEntry {
  cityId: string;
  cityNameFa: string;
  stance: DiplomacyStance;
  stanceLabelFa: string;
  borderHex: string;
  sectId: CitySectId;
  x: number;
  y: number;
  z: number;
}

export interface DiplomaticCaravanArc {
  id: string;
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toY: number;
  toZ: number;
  colorHex: string;
  speed: number;
  phase: number;
}

export interface WorldDiplomacySnapshot {
  entries: CityDiplomacyEntry[];
  caravans: DiplomaticCaravanArc[];
  alliedCount: number;
  tradeCount: number;
  warCount: number;
  dominantSect: CitySectSpec;
}

export type DiplomaticActionType = 'send_envoy' | 'sign_alliance' | 'declare_war';

const MAX_CARAVAN_ARCS = 16;

const SECT_ORDER: readonly CitySectId[] = Object.freeze([
  'dao_celestial',
  'forge_order',
  'astral_scholars',
  'nature_wardens',
]);

const CITY_SECT_SPECS: Readonly<Record<CitySectId, CitySectSpec>> = Object.freeze({
  dao_celestial: Object.freeze({
    id: 'dao_celestial',
    nameFa: 'مکتب دائوی آسمانی',
    bonusFa: '+۱۲٪ هماهنگی روحی و پایداری دیپلماتیک',
    primaryHex: '#0ea5e9',
    trimHex: '#fde047',
  }),
  forge_order: Object.freeze({
    id: 'forge_order',
    nameFa: 'محفل استادان کوره',
    bonusFa: '+۱۵٪ سرعت ساخت‌وساز و بازده کارگاه‌ها',
    primaryHex: '#ea580c',
    trimHex: '#fbbf24',
  }),
  astral_scholars: Object.freeze({
    id: 'astral_scholars',
    nameFa: 'اخترشناسان کیهانی',
    bonusFa: '+۱۸٪ تولید دانش و پژوهش‌های ستاره‌ای',
    primaryHex: '#4f46e5',
    trimHex: '#22d3ee',
  }),
  nature_wardens: Object.freeze({
    id: 'nature_wardens',
    nameFa: 'نگهبانان طبیعت',
    bonusFa: '+۱۵٪ محصول کشاورزی و آرامش شهروندان',
    primaryHex: '#15803d',
    trimHex: '#a3e635',
  }),
});

const STANCE_META: Readonly<
  Record<DiplomacyStance, { labelFa: string; borderHex: string }>
> = Object.freeze({
  allied: Object.freeze({ labelFa: 'متحد', borderHex: '#10b981' }),
  trade_pact: Object.freeze({ labelFa: 'پیمان تجاری', borderHex: '#f59e0b' }),
  neutral: Object.freeze({ labelFa: 'بی‌طرف', borderHex: '#94a3b8' }),
  war: Object.freeze({ labelFa: 'در حال جنگ', borderHex: '#ef4444' }),
});

export const WORLD_DIPLOMATIC_ACTION_COSTS: Readonly<Record<DiplomaticActionType, number>> = Object.freeze({
  send_envoy: 120,
  sign_alliance: 350,
  declare_war: 0,
});

function finiteOr(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function isValidStance(value: unknown): value is DiplomacyStance {
  return (
    value === 'allied' ||
    value === 'trade_pact' ||
    value === 'neutral' ||
    value === 'war'
  );
}

function getDecreeWarmthShift(decreeId: CityPolicyDecreeId): number {
  if (decreeId === 'free_trade') return 18;
  if (decreeId === 'science_subsidy') return 12;
  if (decreeId === 'light_tax') return 6;
  if (decreeId === 'martial_law') return -10;
  if (decreeId === 'heavy_tax') return -6;
  return 0;
}

function resolveDefaultStance(
  cityId: string,
  isCapital: boolean,
  activeDecreeId: CityPolicyDecreeId,
  dayPhase: number,
  adjustRelationScore?: (baseScore: number) => number,
): DiplomacyStance {
  if (isCapital) return 'allied';
  const baseRoll = hashString(`stance:${cityId}`) % 100;
  const cyclicDrift = ((hashString(`drift:${cityId}`) + dayPhase) % 7) - 3;
  const rawScore = baseRoll + getDecreeWarmthShift(activeDecreeId) + cyclicDrift;
  const score = adjustRelationScore ? adjustRelationScore(rawScore) : rawScore;

  if (score >= 76) return 'allied';
  if (score >= 46) return 'trade_pact';
  if (score >= 16) return 'neutral';
  return 'war';
}

export function getCitySectSpec(sectId: CitySectId): CitySectSpec {
  return CITY_SECT_SPECS[sectId] ?? CITY_SECT_SPECS.dao_celestial;
}

export function computeWorldDiplomacySnapshot(params: {
  cities: ReadonlyArray<{
    id: string;
    name?: string;
    x?: number;
    y?: number;
    z?: number;
    isCapital?: boolean;
  }>;
  activeDecreeId: CityPolicyDecreeId;
  stanceOverrides?: Record<string, DiplomacyStance>;
  currentGameDay: number;
  adjustRelationScore?: (baseScore: number) => number;
}): WorldDiplomacySnapshot {
  const safeDay = Math.max(0, Math.floor(finiteOr(params.currentGameDay, 0)));
  const dayPhase = Math.floor(safeDay / 15);
  const overrides = params.stanceOverrides;

  const entries: CityDiplomacyEntry[] = [];
  const sectCounts: Record<CitySectId, number> = {
    dao_celestial: 0,
    forge_order: 0,
    astral_scholars: 0,
    nature_wardens: 0,
  };

  let alliedCount = 0;
  let tradeCount = 0;
  let warCount = 0;
  let capitalEntry: CityDiplomacyEntry | null = null;

  for (let i = 0; i < params.cities.length; i += 1) {
    const city = params.cities[i];
    const cityId = city.id || `city-${i + 1}`;
    const cityNameFa = city.name?.trim() || `شهر ${i + 1}`;
    const override = overrides ? overrides[cityId] : undefined;
    const stance: DiplomacyStance = isValidStance(override)
      ? override
      : resolveDefaultStance(
          cityId,
          Boolean(city.isCapital),
          params.activeDecreeId,
          dayPhase,
          params.adjustRelationScore,
        );

    const sectId = SECT_ORDER[hashString(`sect:${cityId}`) % SECT_ORDER.length];
    sectCounts[sectId] += 1;

    if (stance === 'allied') alliedCount += 1;
    else if (stance === 'trade_pact') tradeCount += 1;
    else if (stance === 'war') warCount += 1;

    const meta = STANCE_META[stance];
    const entry: CityDiplomacyEntry = {
      cityId,
      cityNameFa,
      stance,
      stanceLabelFa: meta.labelFa,
      borderHex: meta.borderHex,
      sectId,
      x: finiteOr(city.x, 0),
      y: finiteOr(city.y, 0),
      z: finiteOr(city.z, 0),
    };
    entries.push(entry);

    if (city.isCapital && !capitalEntry) {
      capitalEntry = entry;
    }
  }

  const origin = capitalEntry ?? entries[0] ?? null;
  const caravans: DiplomaticCaravanArc[] = [];

  if (origin) {
    const tradeBoost = params.activeDecreeId === 'free_trade' ? 1.25 : 1.0;
    const candidates = entries
      .filter(
        (entry) =>
          entry.cityId !== origin.cityId &&
          (entry.stance === 'allied' || entry.stance === 'trade_pact')
      )
      .sort((a, b) => {
        if (a.stance !== b.stance) return a.stance === 'allied' ? -1 : 1;
        return hashString(a.cityId) - hashString(b.cityId);
      })
      .slice(0, MAX_CARAVAN_ARCS);

    for (let i = 0; i < candidates.length; i += 1) {
      const target = candidates[i];
      const h = hashString(`caravan:${origin.cityId}:${target.cityId}`);
      const baseSpeed = target.stance === 'allied' ? 0.24 : 0.19;
      const speedJitter = (h % 7) * 0.012;
      const phase = ((h % 1000) / 1000 + (safeDay % 20) * 0.05) % 1;

      caravans.push({
        id: `caravan:${origin.cityId}->${target.cityId}`,
        fromX: origin.x,
        fromY: origin.y,
        fromZ: origin.z,
        toX: target.x,
        toY: target.y,
        toZ: target.z,
        colorHex: target.borderHex,
        speed: Number(((baseSpeed + speedJitter) * tradeBoost).toFixed(4)),
        phase: Number(phase.toFixed(4)),
      });
    }
  }

  let dominantSectId: CitySectId = 'dao_celestial';
  let maxSectCount = -1;
  for (let i = 0; i < SECT_ORDER.length; i += 1) {
    const id = SECT_ORDER[i];
    if (sectCounts[id] > maxSectCount) {
      maxSectCount = sectCounts[id];
      dominantSectId = id;
    }
  }

  return {
    entries,
    caravans,
    alliedCount,
    tradeCount,
    warCount,
    dominantSect: getCitySectSpec(dominantSectId),
  };
}

export function executeDiplomaticAction(params: {
  cityId: string;
  cityNameFa: string;
  action: DiplomaticActionType;
  currentGold: number;
  currentOverrides: Record<string, DiplomacyStance>;
  effectiveCost?: number;
}): {
  ok: boolean;
  nextGold: number;
  nextOverrides: Record<string, DiplomacyStance>;
  messageFa: string;
} {
  const safeGold = Math.max(0, Math.floor(finiteOr(params.currentGold, 0)));
  const safeOverrides: Record<string, DiplomacyStance> = { ...params.currentOverrides };
  const cityLabel = params.cityNameFa?.trim() || 'شهر مقصد';
  const currentStance = safeOverrides[params.cityId];
  const baseCost = WORLD_DIPLOMATIC_ACTION_COSTS[params.action];
  const cost =
    typeof params.effectiveCost === 'number' && Number.isFinite(params.effectiveCost)
      ? Math.max(0, Math.round(params.effectiveCost))
      : baseCost;

  if (!params.cityId) {
    return {
      ok: false,
      nextGold: safeGold,
      nextOverrides: safeOverrides,
      messageFa: 'شناسه شهر برای اقدام دیپلماتیک معتبر نیست.',
    };
  }

  if (!Number.isFinite(cost) || safeGold < cost) {
    return {
      ok: false,
      nextGold: safeGold,
      nextOverrides: safeOverrides,
      messageFa: `طلای خزانه برای این اقدام دیپلماتیک در برابر «${cityLabel}» کافی نیست (نیاز: ${cost} طلا).`,
    };
  }

  if (params.action === 'send_envoy') {
    if (currentStance === 'allied' || currentStance === 'trade_pact') {
      return {
        ok: false,
        nextGold: safeGold,
        nextOverrides: safeOverrides,
        messageFa: `هم‌اکنون روابط تجاری یا اتحاد با «${cityLabel}» برقرار است.`,
      };
    }
    const nextGold = Math.max(0, safeGold - cost);
    safeOverrides[params.cityId] = 'trade_pact';
    return {
      ok: true,
      nextGold,
      nextOverrides: safeOverrides,
      messageFa: `سفیر شما به «${cityLabel}» اعزام شد و پیمان تجاری امضا گردید.`,
    };
  }

  if (params.action === 'sign_alliance') {
    if (currentStance === 'allied') {
      return {
        ok: false,
        nextGold: safeGold,
        nextOverrides: safeOverrides,
        messageFa: `شهر «${cityLabel}» پیش‌تر با شما هم‌پیمان شده است.`,
      };
    }
    const nextGold = Math.max(0, safeGold - cost);
    safeOverrides[params.cityId] = 'allied';
    return {
      ok: true,
      nextGold,
      nextOverrides: safeOverrides,
      messageFa: `پیمان اتحاد رسمی با شهر «${cityLabel}» منعقد شد.`,
    };
  }

  if (currentStance === 'war') {
    return {
      ok: false,
      nextGold: safeGold,
      nextOverrides: safeOverrides,
      messageFa: `وضعیت جنگ با شهر «${cityLabel}» هم‌اکنون فعال است.`,
    };
  }

  safeOverrides[params.cityId] = 'war';
  return {
    ok: true,
    nextGold: safeGold,
    nextOverrides: safeOverrides,
    messageFa: `اعلان جنگ علیه شهر «${cityLabel}» صادر شد.`,
  };
}
