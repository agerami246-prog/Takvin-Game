import {
  buildProceduralRacePartsPlan,
  type ProceduralPartSpec,
  type ProceduralRaceAssemblyPlan,
} from './proceduralRacePartsEngine';
import {
  UNIT_ANIM_STATES,
  createProceduralPoseOutput,
  evaluateProceduralPoseInPlace,
  resolveAnimThermalProfile,
  type ProceduralPoseOutput,
  type UnitAnimState,
} from './raceAnimationControllerEngine';
import {
  MAX_RACE_GLB_SIZE_KB,
  resolveHybridRaceRenderPlan,
  resolveRaceVisualProfile,
  type RaceVisualProfile,
} from './raceVisualRegistryEngine';
import {
  DEFAULT_SHARED_ASSET_CACHE_MAX_ENTRIES,
  createSharedRaceAssetCache,
  resolveGlbBudgetPolicy,
  type DisposableResource,
} from './sharedRaceAssetCacheEngine';
import { isThermalPresetId, type ThermalPresetId } from './thermalPerformanceEngine';

export type RaceAuditIssueCode =
  | 'INVALID_COLOR'
  | 'NON_FINITE_SCALE'
  | 'EXCESSIVE_TRIANGLES'
  | 'GLB_OVER_BUDGET'
  | 'MISSING_PARTS_KEY'
  | 'ANIM_NAN_POSE';

export interface RaceAuditIssue {
  readonly raceId: string;
  readonly code: RaceAuditIssueCode;
  readonly messageFa: string;
}

export interface RaceRegistryAuditReport {
  readonly totalRacesAudited: number;
  readonly passedCount: number;
  readonly failedCount: number;
  readonly uniqueArchetypesCount: number;
  readonly maxEstimatedTriangles: number;
  readonly averageEstimatedTriangles: number;
  readonly sharedGeometryCacheCount: number;
  readonly sharedMaterialCacheCount: number;
  readonly disposedResourcesCount: number;
  readonly leakFree: boolean;
  readonly issues: ReadonlyArray<RaceAuditIssue>;
  readonly summaryFa: string;
}

export interface SingleRaceAuditResult {
  readonly ok: boolean;
  readonly estimatedTriangles: number;
  readonly issues: ReadonlyArray<RaceAuditIssue>;
}

/**
 * Optional synthetic overrides for deterministic negative-path testing
 * of `auditSingleRaceVisualPipeline` without mutating global registries.
 */
export interface RaceAuditPipelineOverrides {
  readonly profile?: Partial<Omit<RaceVisualProfile, 'traits'>> & {
    readonly traits?: Partial<RaceVisualProfile['traits']>;
  };
  readonly partsPlan?: Partial<ProceduralRaceAssemblyPlan>;
  readonly pose?: Partial<ProceduralPoseOutput>;
  readonly sampleTimeSec?: number;
  readonly phaseOffset?: number;
}

export interface RunFullRaceRegistryAuditOptions {
  readonly presetId?: ThermalPresetId;
}

const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;
const DEFAULT_AUDIT_SAMPLE_TIME_SEC = 0.42;
const DEFAULT_AUDIT_PHASE_OFFSET = 0.15;

const PERSIAN_DIGITS: ReadonlyArray<string> = Object.freeze([
  '۰',
  '۱',
  '۲',
  '۳',
  '۴',
  '۵',
  '۶',
  '۷',
  '۸',
  '۹',
]);

const POSE_FIELD_KEYS: ReadonlyArray<keyof ProceduralPoseOutput> = Object.freeze([
  'bodyBobY',
  'bodyTiltX',
  'leftLimbRotX',
  'rightLimbRotX',
  'wingFlapZ',
  'capeSwayX',
  'weaponSwingX',
]);

function toPersianDigits(value: number): string {
  const safe = typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  return String(safe).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR_PATTERN.test(value.trim());
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function sanitizeFiniteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

interface InternalSingleRaceAuditDetail {
  readonly result: SingleRaceAuditResult;
  readonly profile: RaceVisualProfile;
  readonly partsPlan: ProceduralRaceAssemblyPlan;
}

function evaluateSingleRacePipelineInternal(
  raceId: string,
  presetId?: ThermalPresetId,
  overrides?: RaceAuditPipelineOverrides,
): InternalSingleRaceAuditDetail {
  const safePresetId: ThermalPresetId = isThermalPresetId(presetId) ? presetId : 'balanced';
  const safeRaceIdInput = typeof raceId === 'string' ? raceId : '';

  // Phase 16: Resolve visual profile and hybrid render plan
  const baseProfile = resolveRaceVisualProfile(safeRaceIdInput);
  const renderPlan = resolveHybridRaceRenderPlan(safeRaceIdInput, {
    thermalPresetId: safePresetId,
  });

  const resolvedProfile: RaceVisualProfile = renderPlan?.profile ?? baseProfile;
  const profileOverride = overrides?.profile;
  const effectiveProfile: RaceVisualProfile = profileOverride
    ? {
        ...resolvedProfile,
        ...profileOverride,
        traits: {
          ...resolvedProfile.traits,
          ...(profileOverride.traits ?? {}),
        },
      }
    : resolvedProfile;

  const displayRaceId = isNonEmptyString(effectiveProfile.raceId)
    ? effectiveProfile.raceId
    : isNonEmptyString(safeRaceIdInput)
      ? safeRaceIdInput.trim()
      : 'unknown_race';

  const issues: RaceAuditIssue[] = [];

  // 1. Verify valid canonical 6-digit hex colors
  const colorChecks: ReadonlyArray<readonly [string, unknown]> = [
    ['رنگ اصلی', effectiveProfile.primaryColorHex],
    ['رنگ ثانویه', effectiveProfile.secondaryColorHex],
    ['رنگ تاکیدی', effectiveProfile.accentColorHex],
  ];
  for (let i = 0; i < colorChecks.length; i += 1) {
    const [labelFa, colorValue] = colorChecks[i];
    if (!isValidHexColor(colorValue)) {
      issues.push(
        Object.freeze({
          raceId: displayRaceId,
          code: 'INVALID_COLOR',
          messageFa: `${labelFa} برای نژاد ${displayRaceId} قالب معتبر هگزادسیمال ندارد.`,
        }),
      );
    }
  }

  // 2. Verify finite positive scaleMultiplier
  const scaleMultiplier = effectiveProfile.traits?.scaleMultiplier;
  if (
    typeof scaleMultiplier !== 'number' ||
    !Number.isFinite(scaleMultiplier) ||
    scaleMultiplier <= 0
  ) {
    issues.push(
      Object.freeze({
        raceId: displayRaceId,
        code: 'NON_FINITE_SCALE',
        messageFa: `ضریب مقیاس (scaleMultiplier) برای نژاد ${displayRaceId} عددی متناهی و مثبت نیست.`,
      }),
    );
  }

  // 3. Verify maxGlbSizeKb <= 500 KB hard ceiling
  const maxGlbSizeKb = effectiveProfile.maxGlbSizeKb;
  if (
    typeof maxGlbSizeKb !== 'number' ||
    !Number.isFinite(maxGlbSizeKb) ||
    maxGlbSizeKb <= 0 ||
    maxGlbSizeKb > MAX_RACE_GLB_SIZE_KB
  ) {
    issues.push(
      Object.freeze({
        raceId: displayRaceId,
        code: 'GLB_OVER_BUDGET',
        messageFa: `سقف حجم فایل سه‌بعدی (.glb) برای نژاد ${displayRaceId} از محدوده مجاز ۵۰۰ کیلوبایت خارج است.`,
      }),
    );
  }

  // Phase 18: Build procedural body parts plan for the active thermal preset
  const basePartsPlan = buildProceduralRacePartsPlan(effectiveProfile, {
    presetId: safePresetId,
  });
  const effectivePartsPlan: ProceduralRaceAssemblyPlan = overrides?.partsPlan
    ? {
        ...basePartsPlan,
        ...overrides.partsPlan,
      }
    : basePartsPlan;

  // 4. Verify estimatedTriangles against Phase 17 thermal GLB triangle budget
  const budgetPolicy = resolveGlbBudgetPolicy(safePresetId);
  const rawEstimatedTriangles = effectivePartsPlan.estimatedTriangles;
  const isTrianglesFinite =
    typeof rawEstimatedTriangles === 'number' &&
    Number.isFinite(rawEstimatedTriangles) &&
    rawEstimatedTriangles >= 0;

  if (!isTrianglesFinite || rawEstimatedTriangles > budgetPolicy.maxTriangles) {
    issues.push(
      Object.freeze({
        raceId: displayRaceId,
        code: 'EXCESSIVE_TRIANGLES',
        messageFa: `تعداد مثلث‌های برآوردشده برای نژاد ${displayRaceId} از سقف مجاز بودجه حرارتی (${budgetPolicy.maxTriangles}) فراتر یا نامعتبر است.`,
      }),
    );
  }

  // 5. Verify non-empty geometry & material cache keys on every procedural part
  const parts: ReadonlyArray<ProceduralPartSpec> = Array.isArray(effectivePartsPlan.parts)
    ? effectivePartsPlan.parts
    : [];
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    const hasGeoKey = isNonEmptyString(part?.geometryCacheKey);
    const hasMatKey = isNonEmptyString(part?.materialCacheKey);
    if (!hasGeoKey || !hasMatKey) {
      const partLabel = isNonEmptyString(part?.id) ? part.id : `#${i}`;
      issues.push(
        Object.freeze({
          raceId: displayRaceId,
          code: 'MISSING_PARTS_KEY',
          messageFa: `کلید کش هندسه یا متریال برای قطعه ${partLabel} در نژاد ${displayRaceId} خالی یا نامعتبر است.`,
        }),
      );
    }
  }

  // Phase 19: Evaluate procedural animation poses across all 4 states with zero NaN outputs
  const animProfile = resolveAnimThermalProfile(safePresetId);
  const poseBuffer = createProceduralPoseOutput();
  const sampleTimeSec = sanitizeFiniteNumber(overrides?.sampleTimeSec, DEFAULT_AUDIT_SAMPLE_TIME_SEC);
  const phaseOffset = sanitizeFiniteNumber(overrides?.phaseOffset, DEFAULT_AUDIT_PHASE_OFFSET);

  for (let i = 0; i < UNIT_ANIM_STATES.length; i += 1) {
    const state: UnitAnimState = UNIT_ANIM_STATES[i];
    evaluateProceduralPoseInPlace(poseBuffer, state, sampleTimeSec, {
      phaseOffset,
      archetype: effectiveProfile.archetype,
      enableSecondaryMotion: animProfile.enableSecondaryMotion,
    });

    if (overrides?.pose) {
      for (let k = 0; k < POSE_FIELD_KEYS.length; k += 1) {
        const field = POSE_FIELD_KEYS[k];
        if (field in overrides.pose) {
          poseBuffer[field] = overrides.pose[field] as number;
        }
      }
    }

    let hasNonFinitePoseField = false;
    for (let k = 0; k < POSE_FIELD_KEYS.length; k += 1) {
      const field = POSE_FIELD_KEYS[k];
      const val = poseBuffer[field];
      if (typeof val !== 'number' || !Number.isFinite(val)) {
        hasNonFinitePoseField = true;
        break;
      }
    }

    if (hasNonFinitePoseField) {
      issues.push(
        Object.freeze({
          raceId: displayRaceId,
          code: 'ANIM_NAN_POSE',
          messageFa: `خروجی پوز انیمیشن حالت «${state}» برای نژاد ${displayRaceId} شامل مقدار نامتناهی یا NaN است.`,
        }),
      );
    }
  }

  const safeEstimatedTriangles = isTrianglesFinite ? rawEstimatedTriangles : 0;

  return {
    result: Object.freeze({
      ok: issues.length === 0,
      estimatedTriangles: safeEstimatedTriangles,
      issues: Object.freeze(issues),
    }),
    profile: effectiveProfile,
    partsPlan: effectivePartsPlan,
  };
}

/**
 * Runs the full Phase 16 -> 18 -> 19 visual, geometry-budget, cache-key, and animation-pose
 * verification pipeline for a single `raceId` under the requested thermal preset.
 */
export function auditSingleRaceVisualPipeline(
  raceId: string,
  presetId?: ThermalPresetId,
  overrides?: RaceAuditPipelineOverrides,
): SingleRaceAuditResult {
  return evaluateSingleRacePipelineInternal(raceId, presetId, overrides).result;
}

function buildAuditSummaryFa(
  totalRacesAudited: number,
  passedCount: number,
  failedCount: number,
  leakFree: boolean,
): string {
  const totalFa = toPersianDigits(totalRacesAudited);
  if (failedCount === 0 && leakFree) {
    return `راستی‌آزمایی ${totalFa} نژاد با موفقیت انجام شد — بدون نشت حافظه ✓`;
  }
  if (failedCount > 0 && leakFree) {
    return `راستی‌آزمایی ${totalFa} نژاد کامل شد: ${toPersianDigits(passedCount)} موفق و ${toPersianDigits(failedCount)} خطا — بدون نشت حافظه`;
  }
  if (failedCount === 0 && !leakFree) {
    return `راستی‌آزمایی ${totalFa} نژاد انجام شد اما نشت حافظه در کش منابع گرافیکی شناسایی شد`;
  }
  return `راستی‌آزمایی ${totalFa} نژاد با ${toPersianDigits(failedCount)} خطا و نشت حافظه به پایان رسید`;
}

/**
 * Audits an entire roster of `raceIds` end-to-end across Phases 16–19, simulates populating
 * a fresh `SharedRaceAssetCache` with all resolved procedural geometry & material keys,
 * and verifies zero-leak WebGL resource disposal via `cache.disposeAll()`.
 */
export function runFullRaceRegistryAudit(
  raceIds: ReadonlyArray<string>,
  options?: RunFullRaceRegistryAuditOptions,
): RaceRegistryAuditReport {
  const safeRaceIds: ReadonlyArray<string> = Array.isArray(raceIds) ? raceIds : [];
  const safePresetId: ThermalPresetId = isThermalPresetId(options?.presetId)
    ? options.presetId
    : 'balanced';

  // Size cache headroom generously so the audit captures the complete unique GPU resource
  // footprint across the roster prior to verifying full teardown via `disposeAll()`.
  const auditCacheCapacity = Math.max(
    DEFAULT_SHARED_ASSET_CACHE_MAX_ENTRIES,
    safeRaceIds.length * 16,
  );
  const assetCache = createSharedRaceAssetCache<DisposableResource, DisposableResource>(
    auditCacheCapacity,
  );

  let allocatedResources = 0;
  let liveResources = 0;

  const createTrackedDisposable = (): DisposableResource => {
    allocatedResources += 1;
    liveResources += 1;
    let alreadyDisposed = false;
    return {
      dispose() {
        if (!alreadyDisposed) {
          alreadyDisposed = true;
          liveResources -= 1;
        }
      },
    };
  };

  let passedCount = 0;
  let failedCount = 0;
  let maxEstimatedTriangles = 0;
  let totalEstimatedTriangles = 0;
  const uniqueArchetypes = new Set<string>();
  const allIssues: RaceAuditIssue[] = [];

  for (let i = 0; i < safeRaceIds.length; i += 1) {
    const raceId = safeRaceIds[i];
    const detail = evaluateSingleRacePipelineInternal(raceId, safePresetId);
    const { result, profile, partsPlan } = detail;

    if (result.ok) {
      passedCount += 1;
    } else {
      failedCount += 1;
      for (let j = 0; j < result.issues.length; j += 1) {
        allIssues.push(result.issues[j]);
      }
    }

    if (isNonEmptyString(profile.archetype)) {
      uniqueArchetypes.add(profile.archetype);
    }

    const tri = sanitizeFiniteNumber(result.estimatedTriangles, 0);
    if (tri > maxEstimatedTriangles) {
      maxEstimatedTriangles = tri;
    }
    totalEstimatedTriangles += tri;

    const parts = Array.isArray(partsPlan.parts) ? partsPlan.parts : [];
    for (let p = 0; p < parts.length; p += 1) {
      const part = parts[p];
      if (isNonEmptyString(part?.geometryCacheKey)) {
        assetCache.getOrCreateGeometry(part.geometryCacheKey, createTrackedDisposable);
      }
      if (isNonEmptyString(part?.materialCacheKey)) {
        assetCache.getOrCreateMaterial(part.materialCacheKey, createTrackedDisposable);
      }
    }
  }

  const statsBeforeDispose = assetCache.getStats();
  const sharedGeometryCacheCount = statsBeforeDispose.geometryCount;
  const sharedMaterialCacheCount = statsBeforeDispose.materialCount;

  const disposedNow = assetCache.disposeAll();
  const statsAfterDispose = assetCache.getStats();
  const disposedResourcesCount = Number.isFinite(statsAfterDispose.disposedCount)
    ? statsAfterDispose.disposedCount
    : disposedNow;

  const leakFree =
    statsAfterDispose.geometryCount === 0 &&
    statsAfterDispose.materialCount === 0 &&
    liveResources === 0 &&
    (allocatedResources === 0
      ? disposedResourcesCount === 0
      : disposedResourcesCount > 0 && disposedResourcesCount === allocatedResources);

  const totalRacesAudited = safeRaceIds.length;
  const rawAverage =
    totalRacesAudited > 0 ? totalEstimatedTriangles / totalRacesAudited : 0;
  const averageEstimatedTriangles = Number.isFinite(rawAverage)
    ? Math.round(rawAverage * 100) / 100
    : 0;

  const summaryFa = buildAuditSummaryFa(
    totalRacesAudited,
    passedCount,
    failedCount,
    leakFree,
  );

  return Object.freeze({
    totalRacesAudited,
    passedCount,
    failedCount,
    uniqueArchetypesCount: uniqueArchetypes.size,
    maxEstimatedTriangles,
    averageEstimatedTriangles,
    sharedGeometryCacheCount,
    sharedMaterialCacheCount,
    disposedResourcesCount,
    leakFree,
    issues: Object.freeze(allIssues),
    summaryFa,
  });
}
