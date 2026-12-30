/**
 * Phase 50: Pure, deterministic integration bridge between the main Takvin planet view
 * (`Planet3D` / `GamePage`) and the Live Terraforming 3D mode (`TerraformingPreview`).
 *
 * Responsibilities:
 * - Guarantees mutually exclusive WebGL ownership (`'planet3d'` vs `'terraforming'`) so two
 *   heavy 3D canvases never compete for GPU memory or overheat mobile devices.
 * - Preserves `schemaVersion: 2` backward compatibility when merging terraforming saves into `GameSave`.
 * - Reconciles in-save and offline `localStorage` terraforming snapshots by revision & timestamp.
 * - Zero side effects on import, zero `window`/`document`/`WebGL` dependency, full `Number.isFinite` guards.
 */

import type { GameSave } from '../types/game';
import {
  LIVING_TERRAFORMING_SAVE_SCHEMA_VERSION,
  sanitizeLivingTerraformingSaveData,
  type LivingTerraformingSaveData,
} from './livingTerraformingSaveEngine';

export type TerraformingSessionMode = 'game_world' | 'live_terraforming';
export type TerraformingWebGlOwner = 'planet3d' | 'terraforming' | 'none';
export type GameWorldViewportMode = 'city' | 'planet';

export interface TerraformingGameBridgeState {
  readonly mode: TerraformingSessionMode;
  readonly activeWebGlOwner: TerraformingWebGlOwner;
  readonly returnViewportMode: GameWorldViewportMode;
  readonly activePlanetId: string;
  readonly activeSeedId: string;
  readonly enterCount: number;
  readonly exitCount: number;
  readonly disposedCycles: number;
  readonly lastSavedRevision: number;
}

export interface EnterLiveTerraformingParams {
  readonly planetId?: string;
  readonly seedId?: string;
  readonly returnViewportMode?: GameWorldViewportMode;
}

export interface ExitLiveTerraformingParams {
  readonly savedData?: LivingTerraformingSaveData | null;
  readonly disposedResources?: boolean;
}

export interface TerraformingHudStatusSummary {
  readonly hasSavedTerrain: boolean;
  readonly springCount: number;
  readonly peakHeight: number;
  readonly avgHeight: number;
  readonly revision: number;
  readonly badgeLabelFa: string;
}

function sanitizeIdentifier(value: unknown, fallback: string, maxLen = 64): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed.slice(0, maxLen) : fallback;
}

function safeNonNegInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const truncated = Math.trunc(value);
  return truncated >= 0 ? truncated : fallback;
}

function parseIsoMs(iso: unknown): number {
  if (typeof iso !== 'string' || iso.length === 0) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

export function createTerraformingGameBridgeState(
  initialViewportMode: GameWorldViewportMode = 'city',
  planetId = 'home_planet',
  seedId = 'magic',
): TerraformingGameBridgeState {
  return {
    mode: 'game_world',
    activeWebGlOwner: 'planet3d',
    returnViewportMode: initialViewportMode === 'planet' ? 'planet' : 'city',
    activePlanetId: sanitizeIdentifier(planetId, 'home_planet'),
    activeSeedId: sanitizeIdentifier(seedId, 'magic', 32),
    enterCount: 0,
    exitCount: 0,
    disposedCycles: 0,
    lastSavedRevision: 0,
  };
}

/**
 * Transitions cleanly from main game world (`Planet3D`) to Live Terraforming.
 * Guarantees `activeWebGlOwner` becomes `'terraforming'` so `Planet3D` unmounts and disposes.
 */
export function enterLiveTerraformingMode(
  state: TerraformingGameBridgeState,
  params: EnterLiveTerraformingParams = {},
): TerraformingGameBridgeState {
  if (state.mode === 'live_terraforming') {
    return {
      ...state,
      activePlanetId: sanitizeIdentifier(params.planetId, state.activePlanetId),
      activeSeedId: sanitizeIdentifier(params.seedId, state.activeSeedId, 32),
    };
  }

  return {
    ...state,
    mode: 'live_terraforming',
    activeWebGlOwner: 'terraforming',
    returnViewportMode:
      params.returnViewportMode === 'planet' || params.returnViewportMode === 'city'
        ? params.returnViewportMode
        : state.returnViewportMode,
    activePlanetId: sanitizeIdentifier(params.planetId, state.activePlanetId),
    activeSeedId: sanitizeIdentifier(params.seedId, state.activeSeedId, 32),
    enterCount: safeNonNegInt(state.enterCount) + 1,
  };
}

/**
 * Transitions cleanly from Live Terraforming back to the main game world (`Planet3D`).
 * Records disposal completion and latest saved revision so memory leaks are deterministically prevented.
 */
export function exitLiveTerraformingMode(
  state: TerraformingGameBridgeState,
  params: ExitLiveTerraformingParams = {},
): TerraformingGameBridgeState {
  if (state.mode === 'game_world') {
    return state;
  }

  const nextRevision =
    params.savedData && Number.isFinite(params.savedData.revision)
      ? Math.max(safeNonNegInt(state.lastSavedRevision), safeNonNegInt(params.savedData.revision))
      : safeNonNegInt(state.lastSavedRevision);

  return {
    ...state,
    mode: 'game_world',
    activeWebGlOwner: 'planet3d',
    exitCount: safeNonNegInt(state.exitCount) + 1,
    disposedCycles:
      safeNonNegInt(state.disposedCycles) + (params.disposedResources === false ? 0 : 1),
    lastSavedRevision: nextRevision,
  };
}

/**
 * Reconciles terraforming save state from `GameSave.terraforming` and offline `localStorage`,
 * returning the freshest valid `schemaVersion: 2` snapshot for `planetId`, or `null` if none applies.
 */
export function reconcilePlanetTerraformingSave(
  gameSaveTerraforming: LivingTerraformingSaveData | null | undefined,
  localTerraforming: LivingTerraformingSaveData | null | undefined,
  planetId: string,
): LivingTerraformingSaveData | null {
  const targetPlanetId = sanitizeIdentifier(planetId, 'home_planet');

  const safeGame = sanitizeLivingTerraformingSaveData(gameSaveTerraforming);
  const safeLocal = sanitizeLivingTerraformingSaveData(localTerraforming);

  const gameMatches = safeGame && safeGame.planetId === targetPlanetId ? safeGame : null;
  const localMatches = safeLocal && safeLocal.planetId === targetPlanetId ? safeLocal : null;

  if (gameMatches && !localMatches) return gameMatches;
  if (!gameMatches && localMatches) return localMatches;
  if (!gameMatches && !localMatches) return null;

  // Both match targetPlanetId — pick highest revision, breaking ties by updatedAt timestamp
  const gameRev = safeNonNegInt(gameMatches!.revision, 0);
  const localRev = safeNonNegInt(localMatches!.revision, 0);
  if (localRev > gameRev) return localMatches;
  if (gameRev > localRev) return gameMatches;

  return parseIsoMs(localMatches!.updatedAt) > parseIsoMs(gameMatches!.updatedAt)
    ? localMatches
    : gameMatches;
}

/**
 * Non-destructively merges a sanitized `LivingTerraformingSaveData` snapshot into a `GameSave`.
 * Strictly maintains `schemaVersion: 2` and leaves every other game field untouched.
 */
export function mergeTerraformingIntoGameSave(
  gameSave: GameSave,
  terraformingData: LivingTerraformingSaveData,
): GameSave {
  const sanitized = sanitizeLivingTerraformingSaveData(terraformingData);
  if (!sanitized) {
    return gameSave;
  }

  const prevSaveRev = safeNonNegInt(gameSave.saveRevision, 0);
  const prevTerraRev = safeNonNegInt(gameSave.terraforming?.revision, 0);
  const nextTerraRev = Math.max(prevTerraRev + 1, safeNonNegInt(sanitized.revision, 1));
  const nowIso = new Date().toISOString();

  const mergedTerraforming: LivingTerraformingSaveData = {
    ...sanitized,
    schemaVersion: LIVING_TERRAFORMING_SAVE_SCHEMA_VERSION,
    revision: nextTerraRev,
    updatedAt: sanitized.updatedAt || nowIso,
  };

  return {
    ...gameSave,
    schemaVersion:
      typeof gameSave.schemaVersion === 'number' &&
      Number.isFinite(gameSave.schemaVersion) &&
      gameSave.schemaVersion >= 2
        ? gameSave.schemaVersion
        : 2,
    saveRevision: prevSaveRev + 1,
    terraforming: mergedTerraforming,
    updatedAt: nowIso,
  };
}

/**
 * Computes compact, finite HUD display metrics for a planet's terraforming save state.
 */
export function summarizeTerraformingSaveForHud(
  saveData: LivingTerraformingSaveData | null | undefined,
): TerraformingHudStatusSummary {
  const safe = sanitizeLivingTerraformingSaveData(saveData);
  if (!safe || safe.heights.length === 0) {
    return {
      hasSavedTerrain: false,
      springCount: 0,
      peakHeight: 0,
      avgHeight: 0,
      revision: 0,
      badgeLabelFa: 'شکل‌دهی زنده',
    };
  }

  let peak = 0;
  let sum = 0;
  for (let i = 0; i < safe.heights.length; i += 1) {
    const h = safe.heights[i];
    if (Number.isFinite(h)) {
      if (h > peak) peak = h;
      sum += h;
    }
  }
  const avg = safe.heights.length > 0 ? sum / safe.heights.length : 0;

  return {
    hasSavedTerrain: true,
    springCount: safe.springs.length,
    peakHeight: Math.round(peak * 10) / 10,
    avgHeight: Math.round(avg * 10) / 10,
    revision: safe.revision,
    badgeLabelFa: 'اقلیم ذخیره‌شده',
  };
}
