/**
 * نوار شناور مینیمال راهنمای بصری و مربی لمسی بدون متن (فاز ۶، ۷ و ۸ از نقشه‌راه ۷ — فازهای ۲۲۶ تا ۲۲۸ کل)
 *
 * فقط یک آیکون، یک خط کوتاه (حداکثر ۷ کلمه)، ۴ نقطه پیشرفت، دکمه پرش یک‌لمسی دوربین و دکمه بستن.
 * هیچ پنجره متنی یا پاراگراف بلند باز نمی‌کند و پس از اتمام آموزش، فقط در مکث/بحران توسط هوش مصنوعی آفلاین فعال می‌شود.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  VISUAL_ONBOARDING_STEPS,
  computeOfflineAiVisualNudge,
  createInitialGestureCoachState,
  dispatchVisualBeaconUpdate,
  evaluateAutoCompletedSteps,
  flyCameraToVisualTarget,
  getNextIncompleteStep,
  isVisualOnboardingComplete,
  loadVisualOnboardingRecord,
  saveVisualOnboardingRecord,
  stepGestureCoachState,
  type GestureCoachState,
  type VisualBeaconTargetKind,
  type VisualOnboardingRecord,
} from '../utils/visualOnboarding';
import { DIEGETIC_LANDMARK_ACTION_EVENT } from '../utils/diegeticWorld';

export interface VisualOnboardingMiniBarProps {
  readonly language?: string;
  readonly saveId: string;
  readonly townHallLevel: number;
  readonly energy: number;
  readonly power: number;
  readonly wisdom: number;
  readonly population: number;
  readonly villageOriginX?: number;
  readonly villageOriginZ?: number;
  readonly prefersReducedMotion?: boolean;
}

export const VisualOnboardingMiniBar: React.FC<VisualOnboardingMiniBarProps> = ({
  language = 'fa',
  saveId,
  townHallLevel,
  energy,
  power,
  wisdom,
  population,
  villageOriginX = 0,
  villageOriginZ = 0,
  prefersReducedMotion = false,
}) => {
  const isFa = language !== 'en';
  const [record, setRecord] = useState<VisualOnboardingRecord>(() =>
    loadVisualOnboardingRecord(saveId),
  );
  const [hasMovedCamera, setHasMovedCamera] = useState<boolean>(() =>
    record.completedStepIds.includes('explore_planet_camera'),
  );
  const [idleSeconds, setIdleSeconds] = useState(0);
  const [dismissedNudgeReason, setDismissedNudgeReason] = useState<string | null>(null);
  const [gestureCoach, setGestureCoach] = useState<GestureCoachState>(() =>
    createInitialGestureCoachState(
      record.completedStepIds.includes('explore_planet_camera'),
    ),
  );

  const lastInteractionRef = useRef<number>(Date.now());

  // همگام‌سازی هنگام تغییر saveId
  useEffect(() => {
    const loaded = loadVisualOnboardingRecord(saveId);
    setRecord(loaded);
    const cameraDone = loaded.completedStepIds.includes('explore_planet_camera');
    setHasMovedCamera(cameraDone);
    setGestureCoach(createInitialGestureCoachState(cameraDone));
    setDismissedNudgeReason(null);
  }, [saveId]);

  // تشخیص طبیعی حرکت دوربین و تعامل کاربر (بدون قفل صفحه)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const markActive = () => {
      lastInteractionRef.current = Date.now();
      setIdleSeconds(0);
    };

    const onCameraGesture = () => {
      markActive();
      setHasMovedCamera(true);
      setGestureCoach((prev) => stepGestureCoachState(prev, 0, true));
    };

    const onLandmarkVisited = () => {
      markActive();
      setRecord((prev) => {
        const next = saveVisualOnboardingRecord({
          ...prev,
          visitedLandmarksCount: prev.visitedLandmarksCount + 1,
        });
        return next;
      });
    };

    window.addEventListener('pointermove', onCameraGesture, { passive: true });
    window.addEventListener('wheel', onCameraGesture, { passive: true });
    window.addEventListener('touchmove', onCameraGesture, { passive: true });
    window.addEventListener('pointerdown', markActive, { passive: true });
    window.addEventListener(DIEGETIC_LANDMARK_ACTION_EVENT, onLandmarkVisited);

    return () => {
      window.removeEventListener('pointermove', onCameraGesture);
      window.removeEventListener('wheel', onCameraGesture);
      window.removeEventListener('touchmove', onCameraGesture);
      window.removeEventListener('pointerdown', markActive);
      window.removeEventListener(DIEGETIC_LANDMARK_ACTION_EVENT, onLandmarkVisited);
    };
  }, []);

  // تایمر سبک ۱ ثانیه‌ای برای مربی لمسی ۱۰ ثانیه‌ای و تشخیص مکث بازیکن
  useEffect(() => {
    const timer = window.setInterval(() => {
      const elapsedIdle = Math.floor((Date.now() - lastInteractionRef.current) / 1000);
      setIdleSeconds(elapsedIdle);
      setGestureCoach((prev) =>
        prev.visible ? stepGestureCoachState(prev, 1000, false) : prev,
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // همگام‌سازی خودکار پیشرفت مراحل
  useEffect(() => {
    const evaluated = evaluateAutoCompletedSteps(record, {
      hasMovedCamera,
      energy,
      power,
      wisdom,
      population,
      townHallLevel,
      visitedLandmarksCount: record.visitedLandmarksCount,
    });
    if (evaluated.length !== record.completedStepIds.length) {
      const updated = saveVisualOnboardingRecord({
        ...record,
        completedStepIds: evaluated,
      });
      setRecord(updated);
    }
  }, [
    record,
    hasMovedCamera,
    energy,
    power,
    wisdom,
    population,
    townHallLevel,
  ]);

  const activeStep = useMemo(
    () => getNextIncompleteStep(record.completedStepIds),
    [record.completedStepIds],
  );

  const onboardingCompleted = useMemo(
    () => isVisualOnboardingComplete(record.completedStepIds),
    [record.completedStepIds],
  );

  const activeNudge = useMemo(() => {
    if (record.aiNudgeMuted || !onboardingCompleted) return null;
    const nudge = computeOfflineAiVisualNudge({
      energy,
      power,
      wisdom,
      population,
      townHallLevel,
      idleSeconds,
      isOnboardingCompleted: onboardingCompleted,
    });
    if (nudge && nudge.reason === dismissedNudgeReason) {
      return null;
    }
    return nudge;
  }, [
    record.aiNudgeMuted,
    onboardingCompleted,
    energy,
    power,
    wisdom,
    population,
    townHallLevel,
    idleSeconds,
    dismissedNudgeReason,
  ]);

  const activeVisualCue = useMemo(() => {
    if (record.dismissedPermanently) return null;
    if (activeStep) {
      return {
        kind: 'step' as const,
        icon: activeStep.icon,
        text: isFa ? activeStep.shortCueFa : activeStep.shortCueEn,
        target: activeStep.target as VisualBeaconTargetKind,
        colorHex: activeStep.beaconColorHex,
        urgency: 'normal' as const,
      };
    }
    if (activeNudge) {
      return {
        kind: 'nudge' as const,
        icon: activeNudge.icon,
        text: isFa ? activeNudge.shortCueFa : activeNudge.shortCueEn,
        target: activeNudge.target,
        colorHex: activeNudge.beaconColorHex,
        urgency: activeNudge.urgency,
      };
    }
    return null;
  }, [record.dismissedPermanently, activeStep, activeNudge, isFa]);

  // ارسال رویداد زنده به ستون نور سه‌بعدی روی سیاره
  useEffect(() => {
    if (!activeVisualCue) {
      dispatchVisualBeaconUpdate({
        visible: false,
        target: 'village_center',
        colorHex: '#38bdf8',
        icon: '🧭',
        urgency: 'normal',
      });
      return;
    }
    dispatchVisualBeaconUpdate({
      visible: true,
      target: activeVisualCue.target,
      colorHex: activeVisualCue.colorHex,
      icon: activeVisualCue.icon,
      urgency: activeVisualCue.urgency,
    });
  }, [activeVisualCue]);

  const handleFocusTarget = useCallback(() => {
    if (!activeVisualCue) return;
    flyCameraToVisualTarget(
      activeVisualCue.target,
      villageOriginX,
      villageOriginZ,
    );
    lastInteractionRef.current = Date.now();
    setIdleSeconds(0);
    if (activeVisualCue.kind === 'step' && activeStep?.id === 'visit_world_landmark') {
      setRecord((prev) =>
        saveVisualOnboardingRecord({
          ...prev,
          visitedLandmarksCount: prev.visitedLandmarksCount + 1,
        }),
      );
    }
  }, [activeVisualCue, activeStep, villageOriginX, villageOriginZ]);

  const handleDismiss = useCallback(() => {
    if (activeVisualCue?.kind === 'nudge' && activeNudge) {
      setDismissedNudgeReason(activeNudge.reason);
      return;
    }
    setRecord((prev) =>
      saveVisualOnboardingRecord({
        ...prev,
        dismissedPermanently: true,
      }),
    );
  }, [activeVisualCue, activeNudge]);

  if (!activeVisualCue && !gestureCoach.visible) {
    return null;
  }

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-20 z-30 flex flex-col items-center gap-2 px-3"
      dir={isFa ? 'rtl' : 'ltr'}
    >
      {/* مربی لمسی بدون متن (فقط ۱۰ ثانیه اول و محو با اولین حرکت) */}
      {gestureCoach.visible && (
        <div
          className={`pointer-events-none flex items-center gap-2 rounded-full border border-sky-400/40 bg-slate-950/75 px-3 py-1 text-xs text-sky-200 backdrop-blur-md ${
            prefersReducedMotion ? '' : 'animate-pulse'
          }`}
          aria-hidden="true"
        >
          <span className="text-base">
            {gestureCoach.activeGesture === 'orbit' ? '👆↔️' : '🤏🔍'}
          </span>
          <span>
            {gestureCoach.activeGesture === 'orbit'
              ? isFa
                ? 'بکش و بچرخان'
                : 'Drag to orbit'
              : isFa
                ? 'بزرگ‌نمایی کن'
                : 'Pinch to zoom'}
          </span>
        </div>
      )}

      {/* کپسول راهنمای بصری تک‌خطی */}
      {activeVisualCue && (
        <div
          className="pointer-events-auto flex max-w-md items-center gap-2.5 rounded-full border border-white/15 bg-slate-950/85 px-3.5 py-2 text-xs text-slate-100 shadow-lg backdrop-blur-md"
          style={{ borderColor: `${activeVisualCue.colorHex}66` }}
          role="status"
          aria-live="polite"
        >
          <span className="text-base leading-none" aria-hidden="true">
            {activeVisualCue.icon}
          </span>

          <span className="font-medium tracking-tight">{activeVisualCue.text}</span>

          {activeVisualCue.kind === 'step' && (
            <div className="flex items-center gap-1" aria-hidden="true">
              {VISUAL_ONBOARDING_STEPS.map((s) => {
                const done = record.completedStepIds.includes(s.id);
                const current = activeStep?.id === s.id;
                return (
                  <span
                    key={s.id}
                    className={`h-1.5 w-1.5 rounded-full transition-colors ${
                      done
                        ? 'bg-emerald-400'
                        : current
                          ? 'bg-sky-400'
                          : 'bg-slate-600'
                    }`}
                  />
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={handleFocusTarget}
            className="rounded-full bg-sky-500/25 px-2.5 py-1 text-[11px] font-semibold text-sky-200 transition hover:bg-sky-500/40"
          >
            {isFa ? 'نشان بده' : 'Show'}
          </button>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label={isFa ? 'بستن راهنما' : 'Dismiss guide'}
            className="rounded-full px-1.5 py-0.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
};

export default VisualOnboardingMiniBar;
