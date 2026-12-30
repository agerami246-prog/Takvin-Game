/**
 * Pure, deterministic, SSR/test-safe Player Guidance & Just-in-Time Tips Engine
 * for «تکوین: معمار سیارات» (Main House Lv.1 -> Lv.4).
 *
 * Guarantees:
 * - Zero side effects on import; zero mandatory `window`/`document`/`WebGL` deps.
 * - Preserves `schemaVersion: 2` (all persistence is optional, saveId-scoped).
 * - All numeric inputs guarded with `Number.isFinite` and clamped safely.
 * - Short, non-truncating Persian labels designed for 360px-430px RTL screens.
 */

export const GUIDANCE_TIPS_STORAGE_PREFIX = 'takvin_guidance_tips_v1_';

export const GAME_MACRO_GOAL_FA =
  'مسیر معمار: از نخستین کلبه خاکی تا شکوفایی ۶ چرخه تمدن و صعود به عصر ستارگان.';

export type GuidanceTipId = 'terraforming' | 'cemetery' | 'dungeon';

export const VALID_GUIDANCE_TIP_IDS: readonly GuidanceTipId[] = Object.freeze([
  'terraforming',
  'cemetery',
  'dungeon',
]);

export interface GuidanceJitTipSpec {
  readonly id: GuidanceTipId;
  readonly textFa: string;
  readonly dismissLabelFa: string;
}

export const GUIDANCE_JIT_TIPS: Readonly<Record<GuidanceTipId, GuidanceJitTipSpec>> = Object.freeze({
  terraforming: Object.freeze({
    id: 'terraforming',
    textFa: 'با قلم‌مو زمین را شکل دهید و سپس ذخیره را بزنید.',
    dismissLabelFa: 'متوجه شدم',
  }),
  cemetery: Object.freeze({
    id: 'cemetery',
    textFa: 'سنگ‌مزارها را لمس کنید یا آیین تدفین و تناسخ را اجرا کنید.',
    dismissLabelFa: 'متوجه شدم',
  }),
  dungeon: Object.freeze({
    id: 'dungeon',
    textFa: 'اتاق‌ها را پاکسازی کنید تا طلا و سنگ مانا بگیرید.',
    dismissLabelFa: 'متوجه شدم',
  }),
});

export type ModalQuickHelpKey = 'town_hall' | 'build' | 'cemetery';

export interface ModalQuickHelpSpec {
  readonly key: ModalQuickHelpKey;
  readonly titleFa: string;
  readonly line1Fa: string;
  readonly line2Fa: string;
}

export const MODAL_QUICK_HELP_SPECS: Readonly<Record<ModalQuickHelpKey, ModalQuickHelpSpec>> =
  Object.freeze({
    town_hall: Object.freeze({
      key: 'town_hall',
      titleFa: 'کاربرد خانه اصلی',
      line1Fa: 'مرکز فرماندهی شهر که سطح تمدن، مشاغل و ۶ چرخه را باز می‌کند.',
      line2Fa: 'پیش‌نیازها را تکمیل کنید تا ساختمان‌ها و تالارهای بعدی فعال شوند.',
    }),
    build: Object.freeze({
      key: 'build',
      titleFa: 'کاربرد ساخت‌وساز',
      line1Fa: 'در «پلات‌های پایه» مزرعه، خانه و آزمایشگاه روی زمین می‌سازید.',
      line2Fa: 'در «کارگاه‌های اصناف» نانوایی، آهنگری، بازارچه و دانشگاه بسازید.',
    }),
    cemetery: Object.freeze({
      key: 'cemetery',
      titleFa: 'کاربرد آرامستان سه‌بعدی',
      line1Fa: 'با اجرای تدفین، آرامش شهر بیشتر می‌شود و جوهر روح می‌گیرید.',
      line2Fa: 'جوهر روح برای آیین تناسخ و تقویت چرخه دین و روحیه کاربرد دارد.',
    }),
  });

export type PlayerGuidanceStepId =
  | 'lv1_build_farm'
  | 'lv1_build_bakery'
  | 'lv1_upgrade_lv2'
  | 'lv2_forge_or_market'
  | 'lv2_livestock_upgrade_lv3'
  | 'lv3_mana_stone'
  | 'lv3_crisis_or_lv4'
  | 'lv4_cemetery_ritual'
  | 'lv4_university_or_council';

export type PlayerGuidanceTargetAction =
  | 'open_build_plots'
  | 'open_build_workplaces'
  | 'open_town_hall'
  | 'open_mana_source'
  | 'open_crisis'
  | 'open_cemetery'
  | 'open_council_hall';

export interface PlayerGuidanceInput {
  readonly mainHouseLevel?: number | null;
  readonly farmCount?: number | null;
  readonly bakeryCount?: number | null;
  readonly blacksmithCount?: number | null;
  readonly marketCount?: number | null;
  readonly domesticLivestockCount?: number | null;
  readonly manaStones?: number | null;
  readonly hasActiveCrisis?: boolean | null;
  readonly resolvedCrisesCount?: number | null;
  readonly cemeteryCeremonyCount?: number | null;
  readonly universityCount?: number | null;
  readonly hasCouncilActivity?: boolean | null;
  readonly builtWorkplaces?: readonly string[] | null;
  readonly dismissed?: boolean | null;
}

export interface PlayerGuidanceState {
  readonly visible: boolean;
  readonly completedAll: boolean;
  readonly phaseLevel: 1 | 2 | 3 | 4 | 5;
  readonly currentStepNumber: number;
  readonly totalSteps: number;
  readonly stepId: PlayerGuidanceStepId;
  readonly titleFa: string;
  readonly ctaLabelFa: string;
  readonly targetAction: PlayerGuidanceTargetAction;
}

function safeNonNegCount(value: number | null | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.floor(value);
}

function safeTownHallLevel(value: number | null | undefined): 1 | 2 | 3 | 4 | 5 {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 1) {
    return 1;
  }
  const floored = Math.floor(value);
  if (floored <= 1) return 1;
  if (floored === 2) return 2;
  if (floored === 3) return 3;
  if (floored === 4) return 4;
  return 5;
}

function hasWorkplaceKey(list: readonly string[] | null | undefined, target: string): boolean {
  if (!Array.isArray(list)) return false;
  for (let i = 0; i < list.length; i += 1) {
    const raw = list[i];
    if (typeof raw === 'string' && raw.trim().toLowerCase() === target) {
      return true;
    }
  }
  return false;
}

/**
 * Computes the active compact player guidance mission across Main House Lv.1 -> Lv.4.
 * Automatically hides once Lv.4 tasks are completed or the player reaches Lv.5.
 * Never-Stuck Invariant:
 * - Any step whose condition is already fulfilled (from counts OR `builtWorkplaces`)
 *   or whose level has been surpassed (`Lv.2+` skips all Lv.1 steps, etc.) is
 *   immediately marked passed and advances cleanly.
 * Every `titleFa` and `ctaLabelFa` is intentionally ultra-short so 360px screens
 * never clip them with ellipses (`...`).
 */
export function computePlayerGuidanceState(
  input: PlayerGuidanceInput | null | undefined,
): PlayerGuidanceState {
  const level = safeTownHallLevel(input?.mainHouseLevel);
  const builtWorkplaces = input?.builtWorkplaces;
  const farmCount = Math.max(
    safeNonNegCount(input?.farmCount),
    hasWorkplaceKey(builtWorkplaces, 'farm') ? 1 : 0,
  );
  const bakeryCount = Math.max(
    safeNonNegCount(input?.bakeryCount),
    hasWorkplaceKey(builtWorkplaces, 'bakery') ? 1 : 0,
  );
  const blacksmithCount = Math.max(
    safeNonNegCount(input?.blacksmithCount),
    hasWorkplaceKey(builtWorkplaces, 'blacksmith') ? 1 : 0,
  );
  const marketCount = Math.max(
    safeNonNegCount(input?.marketCount),
    hasWorkplaceKey(builtWorkplaces, 'market') ? 1 : 0,
  );
  const livestockCount = safeNonNegCount(input?.domesticLivestockCount);
  const manaStones = safeNonNegCount(input?.manaStones);
  const hasActiveCrisis = Boolean(input?.hasActiveCrisis);
  const resolvedCrisesCount = safeNonNegCount(input?.resolvedCrisesCount);
  const cemeteryCeremonyCount = safeNonNegCount(input?.cemeteryCeremonyCount);
  const universityCount = Math.max(
    safeNonNegCount(input?.universityCount),
    hasWorkplaceKey(builtWorkplaces, 'university') ? 1 : 0,
  );
  const hasCouncilActivity = Boolean(input?.hasCouncilActivity);
  const dismissed = Boolean(input?.dismissed);

  // Lv.5 or above -> guidance complete & auto-hidden
  if (level >= 5) {
    return {
      visible: false,
      completedAll: true,
      phaseLevel: 5,
      currentStepNumber: 2,
      totalSteps: 2,
      stepId: 'lv4_university_or_council',
      titleFa: 'دانشگاه یا شورا',
      ctaLabelFa: 'کارگاه‌ها',
      targetAction: 'open_build_workplaces',
    };
  }

  // Lv.1 (3 steps): farm -> bakery -> upgrade Lv.2
  if (level === 1) {
    if (farmCount < 1) {
      return {
        visible: !dismissed,
        completedAll: false,
        phaseLevel: 1,
        currentStepNumber: 1,
        totalSteps: 3,
        stepId: 'lv1_build_farm',
        titleFa: 'ساخت مزرعه',
        ctaLabelFa: 'ساخت بنا',
        targetAction: 'open_build_plots',
      };
    }
    if (bakeryCount < 1) {
      return {
        visible: !dismissed,
        completedAll: false,
        phaseLevel: 1,
        currentStepNumber: 2,
        totalSteps: 3,
        stepId: 'lv1_build_bakery',
        titleFa: 'ساخت نانوایی',
        ctaLabelFa: 'کارگاه‌ها',
        targetAction: 'open_build_workplaces',
      };
    }
    return {
      visible: !dismissed,
      completedAll: false,
      phaseLevel: 1,
      currentStepNumber: 3,
      totalSteps: 3,
      stepId: 'lv1_upgrade_lv2',
      titleFa: 'ارتقا به سطح ۲',
      ctaLabelFa: 'خانه اصلی',
      targetAction: 'open_town_hall',
    };
  }

  // Lv.2 (2 steps): blacksmith or market -> livestock & upgrade Lv.3
  if (level === 2) {
    if (blacksmithCount < 1 && marketCount < 1) {
      return {
        visible: !dismissed,
        completedAll: false,
        phaseLevel: 2,
        currentStepNumber: 1,
        totalSteps: 2,
        stepId: 'lv2_forge_or_market',
        titleFa: 'آهنگری یا بازارچه',
        ctaLabelFa: 'کارگاه‌ها',
        targetAction: 'open_build_workplaces',
      };
    }
    return {
      visible: !dismissed,
      completedAll: false,
      phaseLevel: 2,
      currentStepNumber: 2,
      totalSteps: 2,
      stepId: 'lv2_livestock_upgrade_lv3',
      titleFa: livestockCount < 1 ? 'دامداری و سطح ۳' : 'ارتقا به سطح ۳',
      ctaLabelFa: 'خانه اصلی',
      targetAction: 'open_town_hall',
    };
  }

  // Lv.3 (2 steps): mana stone -> resolve first crisis or upgrade Lv.4
  if (level === 3) {
    if (manaStones < 1) {
      return {
        visible: !dismissed,
        completedAll: false,
        phaseLevel: 3,
        currentStepNumber: 1,
        totalSteps: 2,
        stepId: 'lv3_mana_stone',
        titleFa: 'تهیه سنگ مانا',
        ctaLabelFa: 'دانجن/بازار',
        targetAction: 'open_mana_source',
      };
    }
    if (hasActiveCrisis && resolvedCrisesCount < 1) {
      return {
        visible: !dismissed,
        completedAll: false,
        phaseLevel: 3,
        currentStepNumber: 2,
        totalSteps: 2,
        stepId: 'lv3_crisis_or_lv4',
        titleFa: 'مهار بحران یا ۴',
        ctaLabelFa: 'مهار بحران',
        targetAction: 'open_crisis',
      };
    }
    return {
      visible: !dismissed,
      completedAll: false,
      phaseLevel: 3,
      currentStepNumber: 2,
      totalSteps: 2,
      stepId: 'lv3_crisis_or_lv4',
      titleFa: resolvedCrisesCount >= 1 ? 'ارتقا به سطح ۴' : 'مهار بحران یا ۴',
      ctaLabelFa: 'خانه اصلی',
      targetAction: 'open_town_hall',
    };
  }

  // Lv.4 (2 steps): first cemetery burial ritual -> university or council hall
  if (cemeteryCeremonyCount < 1) {
    return {
      visible: !dismissed,
      completedAll: false,
      phaseLevel: 4,
      currentStepNumber: 1,
      totalSteps: 2,
      stepId: 'lv4_cemetery_ritual',
      titleFa: 'آیین تدفین آرامستان',
      ctaLabelFa: 'آرامستان',
      targetAction: 'open_cemetery',
    };
  }

  if (universityCount < 1 && !hasCouncilActivity) {
    return {
      visible: !dismissed,
      completedAll: false,
      phaseLevel: 4,
      currentStepNumber: 2,
      totalSteps: 2,
      stepId: 'lv4_university_or_council',
      titleFa: 'دانشگاه یا شورا',
      ctaLabelFa: 'کارگاه‌ها',
      targetAction: 'open_build_workplaces',
    };
  }

  // Both Lv.4 guidance steps complete -> auto-hide!
  return {
    visible: false,
    completedAll: true,
    phaseLevel: 4,
    currentStepNumber: 2,
    totalSteps: 2,
    stepId: 'lv4_university_or_council',
    titleFa: 'دانشگاه یا شورا',
    ctaLabelFa: 'کارگاه‌ها',
    targetAction: 'open_build_workplaces',
  };
}

// ---------------------------------------------------------------------------
// saveId-scoped one-time Just-in-Time tip persistence (`takvin_guidance_tips_v1_<saveId>`)
// ---------------------------------------------------------------------------

const VALID_TIP_ID_SET: ReadonlySet<string> = new Set(VALID_GUIDANCE_TIP_IDS);

function sanitizeSaveId(saveId: string | null | undefined): string {
  if (typeof saveId !== 'string') return 'default';
  const cleaned = saveId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100);
  return cleaned.length > 0 ? cleaned : 'default';
}

export function getGuidanceTipsStorageKey(saveId: string | null | undefined): string {
  return `${GUIDANCE_TIPS_STORAGE_PREFIX}${sanitizeSaveId(saveId)}`;
}

export function sanitizeSeenGuidanceTips(raw: unknown): GuidanceTipId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<GuidanceTipId>();
  const out: GuidanceTipId[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (typeof item === 'string' && VALID_TIP_ID_SET.has(item)) {
      const tipId = item as GuidanceTipId;
      if (!seen.has(tipId)) {
        seen.add(tipId);
        out.push(tipId);
      }
    }
  }
  return out;
}

export function loadSeenGuidanceTips(saveId: string | null | undefined): GuidanceTipId[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(getGuidanceTipsStorageKey(saveId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return sanitizeSeenGuidanceTips(parsed);
  } catch {
    return [];
  }
}

export function hasSeenGuidanceTip(
  saveId: string | null | undefined,
  tipId: GuidanceTipId,
): boolean {
  if (!VALID_TIP_ID_SET.has(tipId)) return true;
  return loadSeenGuidanceTips(saveId).includes(tipId);
}

export function markGuidanceTipSeen(
  saveId: string | null | undefined,
  tipId: GuidanceTipId,
): GuidanceTipId[] {
  const current = loadSeenGuidanceTips(saveId);
  if (!VALID_TIP_ID_SET.has(tipId) || current.includes(tipId)) {
    return current;
  }
  const next = [...current, tipId];
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        getGuidanceTipsStorageKey(saveId),
        JSON.stringify(next),
      );
    }
  } catch {
    // Ignore storage quota or restricted-mode errors
  }
  return next;
}

export function clearGuidanceTipsStorage(saveId: string | null | undefined): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(getGuidanceTipsStorageKey(saveId));
  } catch {
    // Ignore cleanup errors
  }
}
