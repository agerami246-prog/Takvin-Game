/**
 * Phase 21 — 3-Step Planet Creation Wizard Engine
 *
 * Pure, deterministic, SSR/test-safe constants and helpers for the
 * 3-step RTL planet creation wizard flow:
 * 1. Race selection ('race')
 * 2. Law & climate seed selection ('seed')
 * 3. Naming & genesis confirmation ('naming')
 */

export type CreationWizardStepId = 'race' | 'seed' | 'naming';

export interface CreationWizardStepMeta {
  id: CreationWizardStepId;
  index: 0 | 1 | 2;
  titleFa: string;
  subtitleFa: string;
  badgeIcon: string;
}

export interface CreationWizardValidation {
  canProceed: boolean;
  reasonFa: string | null;
  progressPct: number;
}

export interface CreationWizardStateInput {
  selectedRaceId?: string | null;
  selectedSeedId?: string | null;
  planetName?: string | null;
}

export const CREATION_WIZARD_STEPS: readonly CreationWizardStepMeta[] = Object.freeze([
  Object.freeze({
    id: 'race' as const,
    index: 0 as const,
    titleFa: '۱. انتخاب نژاد',
    subtitleFa: 'گونه بنیان‌گذار تمدن و ویژگی‌های زیستی سیاره را انتخاب کنید.',
    badgeIcon: '🧬',
  }),
  Object.freeze({
    id: 'seed' as const,
    index: 1 as const,
    titleFa: '۲. بذر قانون و اقلیم',
    subtitleFa: 'قانون بنیادین، اقلیم آغازین و مسیر تکامل جهان را تعیین کنید.',
    badgeIcon: '🌱',
  }),
  Object.freeze({
    id: 'naming' as const,
    index: 2 as const,
    titleFa: '۳. نام‌گذاری و آفرینش',
    subtitleFa: 'نام سیاره را ثبت کرده و آفرینش جهان تازه را آغاز کنید.',
    badgeIcon: '🪐',
  }),
]);

const STEP_PROGRESS_PCT: Readonly<Record<CreationWizardStepId, number>> = Object.freeze({
  race: 33,
  seed: 66,
  naming: 100,
});

const MIN_PLANET_NAME_LENGTH = 2;

function clampFiniteInt(value: number, min: number, max: number, fallback: number): number {
  const safeMin = Number.isFinite(min) ? Math.trunc(min) : 0;
  const safeMax = Number.isFinite(max) ? Math.trunc(max) : safeMin;
  const safeFallback = Number.isFinite(fallback) ? Math.trunc(fallback) : safeMin;
  if (!Number.isFinite(value)) {
    return Math.max(safeMin, Math.min(safeMax, safeFallback));
  }
  return Math.max(safeMin, Math.min(safeMax, Math.trunc(value)));
}

function getNormalizedText(value?: string | null): string {
  return typeof value === 'string' ? value.trim() : '';
}

function resolveStepIndex(step: CreationWizardStepId): number {
  const idx = CREATION_WIZARD_STEPS.findIndex((item) => item.id === step);
  return clampFiniteInt(idx, 0, CREATION_WIZARD_STEPS.length - 1, 0);
}

function resolveProgressPct(step: CreationWizardStepId): number {
  const raw = STEP_PROGRESS_PCT[step];
  return clampFiniteInt(raw, 0, 100, 33);
}

/**
 * Validates the active step of the 3-step planet creation wizard.
 * Returns whether the user can proceed, a concise 1-line Persian reason when
 * blocked, and the deterministic wizard progress percentage (33 / 66 / 100).
 */
export function validateCreationWizardStep(
  step: CreationWizardStepId,
  state: CreationWizardStateInput,
): CreationWizardValidation {
  const safeState: CreationWizardStateInput =
    state && typeof state === 'object' ? state : {};

  if (step === 'race') {
    const raceId = getNormalizedText(safeState.selectedRaceId);
    const canProceed = raceId.length > 0;
    return {
      canProceed,
      reasonFa: canProceed ? null : 'لطفاً ابتدا نژاد بنیان‌گذار سیاره را انتخاب کنید.',
      progressPct: resolveProgressPct('race'),
    };
  }

  if (step === 'seed') {
    const seedId = getNormalizedText(safeState.selectedSeedId);
    const canProceed = seedId.length > 0;
    return {
      canProceed,
      reasonFa: canProceed ? null : 'لطفاً ابتدا بذر قانون و اقلیم سیاره را انتخاب کنید.',
      progressPct: resolveProgressPct('seed'),
    };
  }

  if (step === 'naming') {
    const planetName = getNormalizedText(safeState.planetName);
    const minLen = clampFiniteInt(MIN_PLANET_NAME_LENGTH, 1, 64, 2);
    const canProceed = planetName.length >= minLen;
    return {
      canProceed,
      reasonFa: canProceed ? null : 'نام سیاره باید دست‌کم ۲ کاراکتر باشد.',
      progressPct: resolveProgressPct('naming'),
    };
  }

  return {
    canProceed: false,
    reasonFa: 'مرحله ساخت سیاره نامعتبر است.',
    progressPct: resolveProgressPct('race'),
  };
}

/**
 * Pure bounded transition helper between wizard steps.
 * Clamps safely at 'race' (start) and 'naming' (end).
 */
export function stepCreationWizard(
  current: CreationWizardStepId,
  direction: 'next' | 'prev',
): CreationWizardStepId {
  const currentIndex = resolveStepIndex(current);
  const delta = direction === 'next' ? 1 : direction === 'prev' ? -1 : 0;
  const nextIndex = clampFiniteInt(
    currentIndex + delta,
    0,
    CREATION_WIZARD_STEPS.length - 1,
    currentIndex,
  );
  return CREATION_WIZARD_STEPS[nextIndex].id;
}
