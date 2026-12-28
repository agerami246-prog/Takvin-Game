import {
  DAY_NIGHT_STAGE_ORDER,
  DAY_NIGHT_STAGES,
  type DayNightStageId,
} from './livingDayNightPaletteEngine';

export const TERRAFORMING_MINIMAL_TOOLBAR_SCHEMA_VERSION = 2 as const;

export type SculptToolId = 'raise' | 'dig' | 'spring';
export type MinimalToolbarToolId = SculptToolId | 'day_night' | 'back';

export type DayNightIconVariant = 'sun' | 'sunset' | 'moon' | 'snow';

export interface MinimalToolbarItemSpec {
  id: MinimalToolbarToolId;
  labelFa: string;
  shortBadgeFa: string;
  ariaLabelFa: string;
  iconKind: MinimalToolbarToolId;
  primaryHex: string;
  glowHex: string;
  isSculptTool: boolean;
  dayNightVariant?: DayNightIconVariant;
}

export interface MinimalToolbarLayout {
  containerWidthPx: number;
  buttonSizePx: number;
  gapPx: number;
  bottomOffsetPx: number;
  isCompact: boolean;
}

export interface MinimalToolbarState {
  schemaVersion: typeof TERRAFORMING_MINIMAL_TOOLBAR_SCHEMA_VERSION;
  activeSculptTool: SculptToolId;
  currentDayNightStage: DayNightStageId;
  lastActionTimestampMs: number;
  actionCount: number;
}

export interface MinimalToolbarSerializedSnapshot {
  schemaVersion: typeof TERRAFORMING_MINIMAL_TOOLBAR_SCHEMA_VERSION;
  activeSculptTool: SculptToolId;
  currentDayNightStage: DayNightStageId;
  lastActionTimestampMs: number;
  actionCount: number;
}

export type MinimalToolbarActionType =
  | 'sculpt_tool_changed'
  | 'day_night_advanced'
  | 'back_triggered'
  | 'noop';

export interface MinimalToolbarTransitionResult {
  nextState: MinimalToolbarState;
  actionType: MinimalToolbarActionType;
  nextDayNightStage?: DayNightStageId;
}

const DEFAULT_SCULPT_TOOL: SculptToolId = 'raise';
const DEFAULT_DAY_NIGHT_STAGE: DayNightStageId = 'pink_orange_sunset';

const MIN_BUTTON_TOUCH_TARGET_PX = 44;
const DEFAULT_DESKTOP_BUTTON_SIZE_PX = 48;
const DEFAULT_MOBILE_BUTTON_SIZE_PX = 44;

export const TOOLBAR_TOOL_IDS: readonly MinimalToolbarToolId[] = [
  'raise',
  'dig',
  'spring',
  'day_night',
  'back',
] as const;

export function isSculptToolId(value: unknown): value is SculptToolId {
  return value === 'raise' || value === 'dig' || value === 'spring';
}

export function isMinimalToolbarToolId(value: unknown): value is MinimalToolbarToolId {
  return (
    value === 'raise' ||
    value === 'dig' ||
    value === 'spring' ||
    value === 'day_night' ||
    value === 'back'
  );
}

export function sanitizeSculptToolId(
  value: unknown,
  fallback: SculptToolId = DEFAULT_SCULPT_TOOL,
): SculptToolId {
  return isSculptToolId(value) ? value : fallback;
}

export function resolveDayNightIconVariant(stageId: DayNightStageId): DayNightIconVariant {
  switch (stageId) {
    case 'warm_day':
      return 'sun';
    case 'pink_orange_sunset':
    case 'violet_twilight':
      return 'sunset';
    case 'deep_night':
    default:
      return 'moon';
  }
}

export function resolveDayNightCompactBadgeFa(stageId: DayNightStageId): string {
  switch (stageId) {
    case 'warm_day':
      return 'روز';
    case 'pink_orange_sunset':
      return 'غروب';
    case 'violet_twilight':
      return 'شامگاه';
    case 'deep_night':
      return 'شب';
    default:
      return 'زمان';
  }
}

export function advanceDayNightStageId(currentStage: DayNightStageId): DayNightStageId {
  const currentIndex = DAY_NIGHT_STAGE_ORDER.indexOf(currentStage);
  if (currentIndex === -1) {
    return DAY_NIGHT_STAGE_ORDER[0];
  }
  const nextIndex = (currentIndex + 1) % DAY_NIGHT_STAGE_ORDER.length;
  return DAY_NIGHT_STAGE_ORDER[nextIndex];
}

export function resolveMinimalToolbarItemSpec(
  toolId: MinimalToolbarToolId,
  dayNightStageId: DayNightStageId = DEFAULT_DAY_NIGHT_STAGE,
): MinimalToolbarItemSpec {
  switch (toolId) {
    case 'raise':
      return {
        id: 'raise',
        labelFa: 'بالا بردن زمین',
        shortBadgeFa: 'بلندی',
        ariaLabelFa: 'ابزار بالا بردن خاک و کوهسازی',
        iconKind: 'raise',
        primaryHex: '#FBBF24',
        glowHex: '#F59E0B',
        isSculptTool: true,
      };
    case 'dig':
      return {
        id: 'dig',
        labelFa: 'حفر و دره‌سازی',
        shortBadgeFa: 'حفر',
        ariaLabelFa: 'ابزار حفر کانال و دره‌سازی',
        iconKind: 'dig',
        primaryHex: '#38BDF8',
        glowHex: '#0284C7',
        isSculptTool: true,
      };
    case 'spring':
      return {
        id: 'spring',
        labelFa: 'کاشت چشمه نورانی',
        shortBadgeFa: 'چشمه',
        ariaLabelFa: 'ابزار کاشت سرچشمه آب زنده و آبشار',
        iconKind: 'spring',
        primaryHex: '#34D399',
        glowHex: '#10B981',
        isSculptTool: true,
      };
    case 'day_night': {
      const stageSpec = DAY_NIGHT_STAGES[dayNightStageId] ?? DAY_NIGHT_STAGES.pink_orange_sunset;
      const variant = resolveDayNightIconVariant(dayNightStageId);
      const shortBadge = resolveDayNightCompactBadgeFa(dayNightStageId);
      return {
        id: 'day_night',
        labelFa: `نور و زمان: ${stageSpec.labelFa}`,
        shortBadgeFa: shortBadge,
        ariaLabelFa: `تغییر زمان شب و روز (${stageSpec.labelFa})`,
        iconKind: 'day_night',
        primaryHex: '#C084FC',
        glowHex: '#9333EA',
        isSculptTool: false,
        dayNightVariant: variant,
      };
    }
    case 'back':
      return {
        id: 'back',
        labelFa: 'بازگشت به بازی',
        shortBadgeFa: 'بازگشت',
        ariaLabelFa: 'بازگشت به نمای اصلی بازی و سیاره',
        iconKind: 'back',
        primaryHex: '#7ADFD5',
        glowHex: '#2DD4BF',
        isSculptTool: false,
      };
  }
}

export function getAllToolbarItemSpecs(
  dayNightStageId: DayNightStageId = DEFAULT_DAY_NIGHT_STAGE,
): readonly MinimalToolbarItemSpec[] {
  return TOOLBAR_TOOL_IDS.map((id) => resolveMinimalToolbarItemSpec(id, dayNightStageId));
}

export function calculateFloatingToolbarLayout(options?: {
  viewportWidth?: number;
  viewportHeight?: number;
  isCompactMobile?: boolean;
}): MinimalToolbarLayout {
  const rawWidth = options?.viewportWidth;
  const rawHeight = options?.viewportHeight;

  const validWidth = typeof rawWidth === 'number' && Number.isFinite(rawWidth) && rawWidth > 0
    ? rawWidth
    : 1024;
  const validHeight = typeof rawHeight === 'number' && Number.isFinite(rawHeight) && rawHeight > 0
    ? rawHeight
    : 768;

  const isCompact = options?.isCompactMobile ?? (validWidth < 620);
  const buttonSizePx = isCompact
    ? DEFAULT_MOBILE_BUTTON_SIZE_PX
    : DEFAULT_DESKTOP_BUTTON_SIZE_PX;
  const safeButtonSize = Math.max(MIN_BUTTON_TOUCH_TARGET_PX, buttonSizePx);

  const gapPx = isCompact ? 6 : 10;
  const paddingXPx = isCompact ? 8 : 12;

  const itemCount = TOOLBAR_TOOL_IDS.length;
  const totalContentWidth = itemCount * safeButtonSize + (itemCount - 1) * gapPx + paddingXPx * 2;
  const maxAvailableWidth = Math.max(280, validWidth - 32);
  const containerWidthPx = Math.min(totalContentWidth, maxAvailableWidth);

  const bottomOffsetPx = isCompact ? 14 : 18;

  return {
    containerWidthPx,
    buttonSizePx: safeButtonSize,
    gapPx,
    bottomOffsetPx,
    isCompact,
  };
}

export function createInitialMinimalToolbarState(options?: {
  initialTool?: SculptToolId;
  initialDayNightStage?: DayNightStageId;
}): MinimalToolbarState {
  return {
    schemaVersion: TERRAFORMING_MINIMAL_TOOLBAR_SCHEMA_VERSION,
    activeSculptTool: sanitizeSculptToolId(options?.initialTool),
    currentDayNightStage: options?.initialDayNightStage ?? DEFAULT_DAY_NIGHT_STAGE,
    lastActionTimestampMs: 0,
    actionCount: 0,
  };
}

export function transitionMinimalToolbarState(
  state: MinimalToolbarState,
  actionToolId: MinimalToolbarToolId,
  nowMs: number = 0,
): MinimalToolbarTransitionResult {
  const safeNowMs = typeof nowMs === 'number' && Number.isFinite(nowMs) && nowMs >= 0 ? nowMs : 0;

  if (isSculptToolId(actionToolId)) {
    if (state.activeSculptTool === actionToolId) {
      return {
        nextState: {
          ...state,
          lastActionTimestampMs: safeNowMs,
        },
        actionType: 'noop',
      };
    }
    return {
      nextState: {
        ...state,
        activeSculptTool: actionToolId,
        lastActionTimestampMs: safeNowMs,
        actionCount: state.actionCount + 1,
      },
      actionType: 'sculpt_tool_changed',
    };
  }

  if (actionToolId === 'day_night') {
    const nextStage = advanceDayNightStageId(state.currentDayNightStage);
    return {
      nextState: {
        ...state,
        currentDayNightStage: nextStage,
        lastActionTimestampMs: safeNowMs,
        actionCount: state.actionCount + 1,
      },
      actionType: 'day_night_advanced',
      nextDayNightStage: nextStage,
    };
  }

  if (actionToolId === 'back') {
    return {
      nextState: {
        ...state,
        lastActionTimestampMs: safeNowMs,
        actionCount: state.actionCount + 1,
      },
      actionType: 'back_triggered',
    };
  }

  return {
    nextState: state,
    actionType: 'noop',
  };
}

export function serializeMinimalToolbarState(
  state: MinimalToolbarState,
): MinimalToolbarSerializedSnapshot {
  return {
    schemaVersion: TERRAFORMING_MINIMAL_TOOLBAR_SCHEMA_VERSION,
    activeSculptTool: state.activeSculptTool,
    currentDayNightStage: state.currentDayNightStage,
    lastActionTimestampMs: state.lastActionTimestampMs,
    actionCount: state.actionCount,
  };
}

export function deserializeMinimalToolbarState(
  snapshot: unknown,
  fallback?: MinimalToolbarState,
): MinimalToolbarState {
  const defaultState = fallback ?? createInitialMinimalToolbarState();
  if (!snapshot || typeof snapshot !== 'object') {
    return defaultState;
  }
  const candidate = snapshot as Partial<MinimalToolbarSerializedSnapshot>;
  if (candidate.schemaVersion !== TERRAFORMING_MINIMAL_TOOLBAR_SCHEMA_VERSION) {
    return defaultState;
  }
  const tool = isSculptToolId(candidate.activeSculptTool)
    ? candidate.activeSculptTool
    : defaultState.activeSculptTool;

  const stage =
    typeof candidate.currentDayNightStage === 'string' &&
    DAY_NIGHT_STAGE_ORDER.includes(candidate.currentDayNightStage as DayNightStageId)
      ? (candidate.currentDayNightStage as DayNightStageId)
      : defaultState.currentDayNightStage;

  const timestamp =
    typeof candidate.lastActionTimestampMs === 'number' &&
    Number.isFinite(candidate.lastActionTimestampMs) &&
    candidate.lastActionTimestampMs >= 0
      ? candidate.lastActionTimestampMs
      : 0;

  const count =
    typeof candidate.actionCount === 'number' &&
    Number.isFinite(candidate.actionCount) &&
    candidate.actionCount >= 0
      ? Math.floor(candidate.actionCount)
      : 0;

  return {
    schemaVersion: TERRAFORMING_MINIMAL_TOOLBAR_SCHEMA_VERSION,
    activeSculptTool: tool,
    currentDayNightStage: stage,
    lastActionTimestampMs: timestamp,
    actionCount: count,
  };
}

export interface TerraformingLiveHintInput {
  readonly activeTool: SculptToolId;
  readonly interactionMode: 'brush' | 'camera';
  readonly inputMode: 'desktop' | 'touch';
}

export interface TerraformingToolUnlockNotice {
  readonly toolId: SculptToolId;
  readonly unlockTier: 1 | 2;
  readonly titleFa: string;
  readonly messageFa: string;
  readonly locationFa: string;
}

export const TERRAFORMING_MODE_LABEL_FA = 'شکل‌دهی زمین' as const;

export const TERRAFORMING_TOOL_UNLOCK_NOTICES: readonly TerraformingToolUnlockNotice[] =
  Object.freeze([
    Object.freeze({
      toolId: 'dig',
      unlockTier: 1,
      titleFa: 'ابزار «حفر» در شکل‌دهی زمین فعال است',
      messageFa: 'اکنون می‌توانی دره، دریاچه و بستر رودخانه حفر کنی.',
      locationFa: 'نوار پایین ← «شکل‌دهی زمین» ← دکمه «حفر»',
    }),
    Object.freeze({
      toolId: 'spring',
      unlockTier: 2,
      titleFa: 'ابزار «چشمه» در شکل‌دهی زمین فعال است',
      messageFa: 'اکنون می‌توانی سرچشمه آب زنده و آبشار بسازی.',
      locationFa: 'نوار پایین ← «شکل‌دهی زمین» ← دکمه «چشمه»',
    }),
  ]);

/**
 * Pure, deterministic 1-line live hint for the active terraforming brush
 * tailored to desktop mouse vs mobile touch input.
 */
export function resolveTerraformingLiveHintFa(
  input: TerraformingLiveHintInput,
): string {
  const isTouch = input.inputMode === 'touch';
  if (input.interactionMode === 'camera') {
    return isTouch
      ? 'با یک انگشت دوربین را بچرخان • برای تغییر زمین «قلم‌مو» را بزن'
      : 'با ماوس دوربین را بچرخان • برای تغییر زمین «قلم‌مو» را بزن';
  }

  switch (input.activeTool) {
    case 'dig':
      return isTouch
        ? 'حفر: انگشت را روی زمین بکش تا دره و بستر رود بسازی'
        : 'حفر: کلیک چپ را نگه دار و بکش تا دره و بستر رود بسازی';
    case 'spring':
      return isTouch
        ? 'چشمه: روی زمین ضربه بزن تا چشمه نورانی و آبشار بسازی'
        : 'چشمه: روی زمین کلیک کن تا چشمه نورانی و آبشار بسازی';
    case 'raise':
    default:
      return isTouch
        ? 'بلندی: انگشت را روی زمین بکش تا تپه و کوه بسازی'
        : 'بلندی: کلیک چپ را نگه دار و بکش تا تپه و کوه بسازی';
  }
}

export function getTerraformingToolUnlockNoticeForTier(
  previousTier: number,
  currentTier: number,
): TerraformingToolUnlockNotice | null {
  const safePrev = Number.isFinite(previousTier) ? Math.floor(previousTier) : 0;
  const safeCurr = Number.isFinite(currentTier) ? Math.floor(currentTier) : 0;
  if (safeCurr <= safePrev) return null;

  for (let i = TERRAFORMING_TOOL_UNLOCK_NOTICES.length - 1; i >= 0; i -= 1) {
    const notice = TERRAFORMING_TOOL_UNLOCK_NOTICES[i];
    if (safePrev < notice.unlockTier && safeCurr >= notice.unlockTier) {
      return notice;
    }
  }
  return null;
}

