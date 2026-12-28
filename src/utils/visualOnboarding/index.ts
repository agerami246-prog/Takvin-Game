/**
 * نقطه ورود یکپارچه زیرسیستم راهنمای بصری کم‌متن (نقشه‌راه ۷ — فازهای ۲۲۱ تا ۲۳۰ کل)
 */

export {
  MAX_VISUAL_CUE_WORDS,
  VISUAL_ONBOARDING_STEPS,
  countCueWords,
  isCueWithinWordLimit,
  getVisualOnboardingStepById,
  getNextIncompleteStep,
  type VisualOnboardingStepId,
  type VisualBeaconTargetKind,
  type VisualCameraHintKind,
  type VisualOnboardingStepSpec,
} from './visualStepGraphEngine';

export {
  IDLE_NUDGE_THRESHOLD_SECONDS,
  computeOfflineAiVisualNudge,
  type OfflineAiNudgeReason,
  type OfflineAiGuidanceInput,
  type VisualAiNudge,
} from './offlineAiGuidanceAdapter';

export {
  VISUAL_ONBOARDING_UPDATE_EVENT,
  evaluateAutoCompletedSteps,
  isVisualOnboardingComplete,
  dispatchVisualBeaconUpdate,
  type VisualOnboardingLiveSignals,
  type VisualBeaconActivePayload,
} from './visualProgressSyncEngine';

export {
  createVisualBeaconSpatialScratch,
  computeVisualBeaconTransformInPlace,
  flyCameraToVisualTarget,
  type VisualBeaconSpatialScratch,
} from './visualBeaconSpatialEngine';

export {
  GESTURE_COACH_MAX_DURATION_MS,
  createInitialGestureCoachState,
  stepGestureCoachState,
  type GestureCoachState,
} from './gestureCoachEngine';

export {
  VISUAL_ONBOARDING_STORAGE_PREFIX,
  VISUAL_ONBOARDING_SCHEMA_VERSION,
  createDefaultVisualOnboardingRecord,
  loadVisualOnboardingRecord,
  saveVisualOnboardingRecord,
  resetVisualOnboardingMemoryStoreForTests,
  type VisualOnboardingRecord,
} from './visualOnboardingPersistence';
