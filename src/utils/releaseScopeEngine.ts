/**
 * Phase 17: Version 1.0 Scope Lock & Late-Stage Feature Gating.
 * Pure, deterministic, SSR/test-safe helpers with strict Number.isFinite guards.
 */

export type ReleaseTrack = 'v1_0_core' | 'v1_0_festival' | 'v2_0_post_release';

export type GatedFeatureId =
  | 'multi_planet_fleet'
  | 'custom_scenario_editor'
  | 'world_bosses'
  | 'online_marketplace'
  | 'terraforming_grid';

export interface ReleaseScopeConfig {
  track: ReleaseTrack;
  allowExperimentalSystems: boolean;
  maxCityCount?: number;
  maxBuildingTier?: number;
}

export interface ReleaseReadinessParams {
  completedPhasesCount?: number;
  totalPhasesCount?: number;
  passingTestsCount?: number;
  schemaVersion?: number;
}

export interface ReleaseReadinessSummary {
  completionPct: number;
  isSchemaValid: boolean;
  statusBadgeFa: string;
}

export const EXPECTED_SCHEMA_VERSION = 2;

export const POST_RELEASE_FEATURE_NOTICE_FA =
  'این بخش برای آپدیت‌های پس از نسخه ۱.۰ در نظر گرفته شده است';

export const DEFAULT_V1_SCOPE: ReleaseScopeConfig = Object.freeze({
  track: 'v1_0_core',
  allowExperimentalSystems: false,
  maxCityCount: 50,
  maxBuildingTier: 5,
});

const VALID_RELEASE_TRACKS: ReadonlySet<ReleaseTrack> = new Set<ReleaseTrack>([
  'v1_0_core',
  'v1_0_festival',
  'v2_0_post_release',
]);

const VALID_GATED_FEATURES: ReadonlySet<GatedFeatureId> = new Set<GatedFeatureId>([
  'multi_planet_fleet',
  'custom_scenario_editor',
  'world_bosses',
  'online_marketplace',
  'terraforming_grid',
]);

/**
 * Festival-tier systems that may activate on the v1.0 festival track while
 * remaining cleanly gated on the core v1.0 lock.
 */
const V1_FESTIVAL_ENABLED_FEATURES: ReadonlySet<GatedFeatureId> = new Set<GatedFeatureId>([
  'world_bosses',
]);

const MAP_TAB_TO_GATED_FEATURE: Readonly<Record<string, GatedFeatureId>> = Object.freeze({
  fleets: 'multi_planet_fleet',
  scenario_editor: 'custom_scenario_editor',
  world_boss: 'world_bosses',
  black_market: 'online_marketplace',
  terraforming_climate: 'terraforming_grid',
});

function sanitizeFiniteInt(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const floored = Math.floor(value);
  if (floored < min) return min;
  if (floored > max) return max;
  return floored;
}

/**
 * Normalizes a partial scope override against DEFAULT_V1_SCOPE safely.
 */
export function normalizeReleaseScopeConfig(
  scope?: Partial<ReleaseScopeConfig>,
): ReleaseScopeConfig {
  const safeTrack: ReleaseTrack =
    scope?.track && VALID_RELEASE_TRACKS.has(scope.track)
      ? scope.track
      : DEFAULT_V1_SCOPE.track;

  const allowExperimentalSystems =
    typeof scope?.allowExperimentalSystems === 'boolean'
      ? scope.allowExperimentalSystems
      : DEFAULT_V1_SCOPE.allowExperimentalSystems;

  const maxCityCount = sanitizeFiniteInt(
    scope?.maxCityCount,
    1,
    1000,
    DEFAULT_V1_SCOPE.maxCityCount ?? 50,
  );

  const maxBuildingTier = sanitizeFiniteInt(
    scope?.maxBuildingTier,
    1,
    20,
    DEFAULT_V1_SCOPE.maxBuildingTier ?? 5,
  );

  return {
    track: safeTrack,
    allowExperimentalSystems,
    maxCityCount,
    maxBuildingTier,
  };
}

/**
 * Pure deterministic feature gate for v1.0 release scope lock.
 * - Core/festival v1.0 tracks safely gate late-stage post-release modules.
 * - Festival track enables festival-only systems (`world_bosses`).
 * - Post-release modules unlock only when `allowExperimentalSystems === true`
 *   or `track === 'v2_0_post_release'`.
 */
export function isFeatureEnabledInScope(
  featureId: GatedFeatureId,
  scope?: Partial<ReleaseScopeConfig>,
): boolean {
  if (typeof featureId !== 'string' || !VALID_GATED_FEATURES.has(featureId)) {
    return false;
  }

  const normalized = normalizeReleaseScopeConfig(scope);

  if (normalized.allowExperimentalSystems || normalized.track === 'v2_0_post_release') {
    return true;
  }

  if (normalized.track === 'v1_0_festival') {
    return V1_FESTIVAL_ENABLED_FEATURES.has(featureId);
  }

  return false;
}

/**
 * Maps a Galaxy modal tab id to its late-stage gated feature id, if applicable.
 */
export function getGatedFeatureForMapTab(tabId: string): GatedFeatureId | null {
  if (typeof tabId !== 'string' || tabId.length === 0) {
    return null;
  }
  return MAP_TAB_TO_GATED_FEATURE[tabId] ?? null;
}

/**
 * Pure finite-guarded release readiness summary for v1.0 scope lock checks.
 */
export function summarizeReleaseReadiness(
  params?: ReleaseReadinessParams,
): ReleaseReadinessSummary {
  const safeParams = params ?? {};
  const completedPhases = sanitizeFiniteInt(
    safeParams.completedPhasesCount,
    0,
    10_000,
    0,
  );
  const totalPhases = sanitizeFiniteInt(
    safeParams.totalPhasesCount,
    0,
    10_000,
    0,
  );
  const passingTests = sanitizeFiniteInt(
    safeParams.passingTestsCount,
    0,
    1_000_000,
    0,
  );

  const isSchemaValid =
    typeof safeParams.schemaVersion === 'number' &&
    Number.isFinite(safeParams.schemaVersion) &&
    Math.floor(safeParams.schemaVersion) === EXPECTED_SCHEMA_VERSION;

  const rawPct =
    totalPhases > 0 ? Math.round((completedPhases / totalPhases) * 100) : 0;
  const completionPct = Number.isFinite(rawPct)
    ? Math.min(100, Math.max(0, rawPct))
    : 0;

  let statusBadgeFa: string;
  if (!isSchemaValid) {
    statusBadgeFa = 'نیاز به بررسی نسخه ذخیره';
  } else if (completionPct >= 100 && passingTests > 0) {
    statusBadgeFa = 'آماده انتشار نسخه ۱.۰';
  } else if (completionPct >= 100) {
    statusBadgeFa = 'تکمیل‌شده — در انتظار تایید تست';
  } else if (completionPct >= 75) {
    statusBadgeFa = 'در آستانه انتشار ۱.۰';
  } else {
    statusBadgeFa = 'در حال توسعه نسخه ۱.۰';
  }

  return {
    completionPct,
    isSchemaValid,
    statusBadgeFa,
  };
}
