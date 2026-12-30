export type CosmicAdvisorMood = 'welcome' | 'guide' | 'celebrate' | 'alert';

export type CosmicAdvisorTargetKey =
  | 'build'
  | 'hall_of_laws'
  | 'council'
  | 'market'
  | 'dungeon'
  | 'evolution';

export interface CosmicAdvisorCue {
  id: string;
  titleFa: string;
  messageFa: string;
  targetKey: CosmicAdvisorTargetKey;
  targetLabelFa: string;
  mood: CosmicAdvisorMood;
  priority: number;
}

export interface ResolveCosmicAdvisorCueParams {
  day?: number;
  population?: number;
  buildingCount?: number;
  activeLawsCount?: number;
  dismissedIds?: readonly string[];
  isAdvisorMuted?: boolean;
}

export interface AdvisorHighlightPulse {
  scale: number;
  offsetY: number;
  glowOpacity: number;
}

export interface CosmicAdvisorCuePrefs {
  dismissedIds: string[];
  isAdvisorMuted: boolean;
}

export const COSMIC_ADVISOR_PREFS_STORAGE_KEY = 'takvin_cosmic_advisor_overlay_v1';

interface AdvisorCueRule extends CosmicAdvisorCue {
  matches: (metrics: {
    day: number;
    population: number;
    buildingCount: number;
    activeLawsCount: number;
  }) => boolean;
}

function finiteNonNegative(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, value);
}

const ADVISOR_CUE_RULES: readonly AdvisorCueRule[] = [
  {
    id: 'advisor_welcome_first_build',
    titleFa: 'مشاور کیهانی · گام نخست',
    messageFa: 'نخستین سازه شهر را بنا کنید تا تپش تمدن روی سیاره آغاز شود.',
    targetKey: 'build',
    targetLabelFa: 'ساخت اولین سازه',
    mood: 'welcome',
    priority: 100,
    matches: ({ buildingCount }) => buildingCount <= 0,
  },
  {
    id: 'advisor_alert_population_stagnation',
    titleFa: 'هشدار رشد جمعیت',
    messageFa: 'جمعیت سیاره پایین است؛ با توسعه مسکن و زیرساخت از توقف رشد جلوگیری کنید.',
    targetKey: 'build',
    targetLabelFa: 'توسعه مسکن شهر',
    mood: 'alert',
    priority: 95,
    matches: ({ day, population, buildingCount }) =>
      buildingCount >= 1 && day >= 3 && population < 15,
  },
  {
    id: 'advisor_guide_first_cosmic_law',
    titleFa: 'گشایش نخستین قانون کیهانی',
    messageFa: 'تالار قوانین آماده است؛ اولین قانون دائو را برای جهش دائمی تمدن فعال کنید.',
    targetKey: 'hall_of_laws',
    targetLabelFa: 'ورود به تالار قوانین',
    mood: 'guide',
    priority: 88,
    matches: ({ buildingCount, activeLawsCount }) =>
      buildingCount >= 1 && activeLawsCount === 0,
  },
  {
    id: 'advisor_guide_market_liquidity',
    titleFa: 'رونق بازار و خزانه',
    messageFa: 'چرخ تولید به حرکت افتاده؛ در بازار منابع مازاد را به طلای پایدار تبدیل کنید.',
    targetKey: 'market',
    targetLabelFa: 'گشودن بازار شهر',
    mood: 'guide',
    priority: 80,
    matches: ({ buildingCount, population }) =>
      buildingCount >= 2 && population >= 12,
  },
  {
    id: 'advisor_guide_council_decree',
    titleFa: 'تدبیر در تالار شورا',
    messageFa: 'با تصویب یک فرمان هوشمندانه در شورا، روحیه و بهره‌وری شهروندان را اوج دهید.',
    targetKey: 'council',
    targetLabelFa: 'رفتن به تالار شورا',
    mood: 'guide',
    priority: 74,
    matches: ({ day, population }) => day >= 2 && population >= 20,
  },
  {
    id: 'advisor_guide_dungeon_expedition',
    titleFa: 'اکتشاف اعماق دانجن',
    messageFa: 'قوانین و زیرساخت شما آماده است؛ برای غنایم کمیاب و جوهره روح به دانجن بروید.',
    targetKey: 'dungeon',
    targetLabelFa: 'اعزام به دانجن',
    mood: 'guide',
    priority: 68,
    matches: ({ buildingCount, activeLawsCount }) =>
      buildingCount >= 3 && activeLawsCount >= 1,
  },
  {
    id: 'advisor_celebrate_planet_evolution',
    titleFa: 'شکوفایی تکامل سیاره',
    messageFa: 'تمدن شما به مرحله‌ای درخشان رسیده؛ روند تکامل و دستاوردهای سیاره را ببینید.',
    targetKey: 'evolution',
    targetLabelFa: 'مشاهده نمای تکامل',
    mood: 'celebrate',
    priority: 62,
    matches: ({ day, population, buildingCount, activeLawsCount }) =>
      buildingCount >= 4 && (population >= 35 || activeLawsCount >= 2 || day >= 5),
  },
  {
    id: 'advisor_guide_expand_settlement',
    titleFa: 'گسترش پیوسته شهر',
    messageFa: 'ساخت‌وساز سازه‌های جدید ظرفیت جمعیت، انرژی و سطح سیاره شما را افزایش می‌دهد.',
    targetKey: 'build',
    targetLabelFa: 'گسترش سازه‌ها',
    mood: 'guide',
    priority: 40,
    matches: ({ buildingCount }) => buildingCount > 0 && buildingCount < 6,
  },
  {
    id: 'advisor_guide_evolution_review',
    titleFa: 'رصد مسیر تکامل',
    messageFa: 'نمودار تکامل سیاره نشان می‌دهد کدام شاخه تمدن آماده جهش بعدی است.',
    targetKey: 'evolution',
    targetLabelFa: 'بررسی روند تکامل',
    mood: 'guide',
    priority: 25,
    matches: () => true,
  },
] as const;

export function resolveCosmicAdvisorCue(
  params?: ResolveCosmicAdvisorCueParams,
): CosmicAdvisorCue | null {
  if (params?.isAdvisorMuted === true) {
    return null;
  }

  const day = Math.max(1, Math.floor(finiteNonNegative(params?.day, 1)));
  const population = finiteNonNegative(params?.population, 0);
  const buildingCount = Math.floor(finiteNonNegative(params?.buildingCount, 0));
  const activeLawsCount = Math.floor(finiteNonNegative(params?.activeLawsCount, 0));

  const dismissedSet = new Set<string>();
  if (Array.isArray(params?.dismissedIds)) {
    for (const id of params.dismissedIds) {
      if (typeof id === 'string' && id.trim().length > 0) {
        dismissedSet.add(id);
      }
    }
  }

  let bestRule: AdvisorCueRule | null = null;
  for (const rule of ADVISOR_CUE_RULES) {
    if (dismissedSet.has(rule.id)) {
      continue;
    }
    if (!rule.matches({ day, population, buildingCount, activeLawsCount })) {
      continue;
    }
    if (bestRule === null || rule.priority > bestRule.priority) {
      bestRule = rule;
    }
  }

  if (!bestRule) {
    return null;
  }

  return {
    id: bestRule.id,
    titleFa: bestRule.titleFa,
    messageFa: bestRule.messageFa,
    targetKey: bestRule.targetKey,
    targetLabelFa: bestRule.targetLabelFa,
    mood: bestRule.mood,
    priority: bestRule.priority,
  };
}

export function computeAdvisorHighlightPulse(elapsedSec: number): AdvisorHighlightPulse {
  const safeTime = Number.isFinite(elapsedSec) ? elapsedSec : 0;
  // Smooth periodic wave in [0, 1] at ~0.7Hz for calm, luminous breathing motion
  const wave = (Math.sin(safeTime * Math.PI * 1.4) + 1) * 0.5;
  const clampedWave = Number.isFinite(wave) ? Math.min(1, Math.max(0, wave)) : 0;

  const scale = Number((1 + clampedWave * 0.06).toFixed(4));
  const offsetY = Number((-clampedWave * 4.5).toFixed(4));
  const glowOpacity = Number((0.42 + clampedWave * 0.48).toFixed(4));

  return {
    scale: Number.isFinite(scale) ? scale : 1,
    offsetY: Number.isFinite(offsetY) ? offsetY : 0,
    glowOpacity: Number.isFinite(glowOpacity) ? glowOpacity : 0.42,
  };
}

export function loadCosmicAdvisorPrefs(): CosmicAdvisorCuePrefs {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
      return { dismissedIds: [], isAdvisorMuted: false };
    }
    const raw = window.localStorage.getItem(COSMIC_ADVISOR_PREFS_STORAGE_KEY);
    if (!raw) {
      return { dismissedIds: [], isAdvisorMuted: false };
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const dismissedIds = Array.isArray(parsed?.dismissedIds)
      ? Array.from(
          new Set(
            parsed.dismissedIds.filter(
              (item): item is string => typeof item === 'string' && item.trim().length > 0,
            ),
          ),
        )
      : [];
    return {
      dismissedIds,
      isAdvisorMuted: parsed?.isAdvisorMuted === true,
    };
  } catch {
    return { dismissedIds: [], isAdvisorMuted: false };
  }
}

export function saveCosmicAdvisorPrefs(prefs: CosmicAdvisorCuePrefs): void {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
      return;
    }
    window.localStorage.setItem(
      COSMIC_ADVISOR_PREFS_STORAGE_KEY,
      JSON.stringify({
        dismissedIds: Array.isArray(prefs.dismissedIds) ? prefs.dismissedIds : [],
        isAdvisorMuted: Boolean(prefs.isAdvisorMuted),
      }),
    );
  } catch {
    // Ignore storage errors in SSR, tests, or restricted privacy contexts
  }
}
