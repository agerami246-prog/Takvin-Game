/**
 * مربی لمسی و دوربین بدون متن (فاز ۷ از نقشه‌راه ۷ — فاز ۲۲۷ کل)
 *
 * فقط در ۱۰ ثانیه اول ورود بازیکن جدید یک آیکون انیمیشنی چرخش/زوم نشان می‌دهد
 * و به‌محض اولین حرکت دوربین یا پایان زمان خودکار محو می‌شود.
 */

export const GESTURE_COACH_MAX_DURATION_MS = 10_000 as const;

export interface GestureCoachState {
  readonly visible: boolean;
  readonly activeGesture: 'orbit' | 'zoom';
  readonly elapsedMs: number;
  readonly dismissedByInteraction: boolean;
}

export function createInitialGestureCoachState(
  alreadyCompletedCameraStep: boolean,
): GestureCoachState {
  return {
    visible: !alreadyCompletedCameraStep,
    activeGesture: 'orbit',
    elapsedMs: 0,
    dismissedByInteraction: alreadyCompletedCameraStep,
  };
}

export function stepGestureCoachState(
  state: GestureCoachState,
  deltaMs: number,
  userInteracted: boolean,
): GestureCoachState {
  if (!state.visible || state.dismissedByInteraction) {
    return state;
  }
  if (userInteracted) {
    return {
      ...state,
      visible: false,
      dismissedByInteraction: true,
    };
  }
  const nextElapsed = state.elapsedMs + Math.max(0, deltaMs);
  if (nextElapsed >= GESTURE_COACH_MAX_DURATION_MS) {
    return {
      ...state,
      visible: false,
      elapsedMs: GESTURE_COACH_MAX_DURATION_MS,
    };
  }
  return {
    ...state,
    elapsedMs: nextElapsed,
    activeGesture: nextElapsed < 5500 ? 'orbit' : 'zoom',
  };
}
