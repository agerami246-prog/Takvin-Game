/**
 * @file tacticalCameraRigEngine.ts
 * @description Roadmap 5 — Wave 3, Phase 15 (Global Phase 195/200):
 * Free tactical camera rig with bounded pan, smart zoom, and smooth transition
 * between close battlefield view and strategic Top-Down overview.
 */

export const TACTICAL_SIEGE_CAMERA_STORAGE_PREFIX = 'takvin_tactical_siege_camera_v1_' as const;

export type TacticalCameraPresetId = 'battle_close' | 'tactical_mid' | 'strategic_top_down';

export interface TacticalCameraPresetSpec {
  readonly id: TacticalCameraPresetId;
  readonly labelFa: string;
  readonly distance: number;
  readonly pitchRad: number;
}

export const TACTICAL_CAMERA_PRESETS: Readonly<
  Record<TacticalCameraPresetId, TacticalCameraPresetSpec>
> = Object.freeze({
  battle_close: Object.freeze({
    id: 'battle_close',
    labelFa: 'نمای نزدیک میدان',
    distance: 22,
    pitchRad: 0.58,
  }),
  tactical_mid: Object.freeze({
    id: 'tactical_mid',
    labelFa: 'نمای میانی فرماندهی',
    distance: 38,
    pitchRad: 0.88,
  }),
  strategic_top_down: Object.freeze({
    id: 'strategic_top_down',
    labelFa: 'نمای استراتژیک بالا (Top-Down)',
    distance: 58,
    pitchRad: 1.38,
  }),
});

export interface TacticalCameraRigState {
  preset: TacticalCameraPresetId;
  focusX: number;
  focusZ: number;
  targetFocusX: number;
  targetFocusZ: number;
  distance: number;
  targetDistance: number;
  pitchRad: number;
  targetPitchRad: number;
  yawRad: number;
  readonly minWorldX: number;
  readonly maxWorldX: number;
  readonly minWorldZ: number;
  readonly maxWorldZ: number;
}

export function createTacticalCameraRigState(
  worldSize = 64,
  initialPreset: TacticalCameraPresetId = 'tactical_mid',
): TacticalCameraRigState {
  const spec = TACTICAL_CAMERA_PRESETS[initialPreset];
  const mid = worldSize * 0.5;
  return {
    preset: initialPreset,
    focusX: mid,
    focusZ: mid * 1.1,
    targetFocusX: mid,
    targetFocusZ: mid * 1.1,
    distance: spec.distance,
    targetDistance: spec.distance,
    pitchRad: spec.pitchRad,
    targetPitchRad: spec.pitchRad,
    yawRad: 0,
    minWorldX: 6,
    maxWorldX: Math.max(12, worldSize - 6),
    minWorldZ: 6,
    maxWorldZ: Math.max(12, worldSize - 6),
  };
}

export function setTacticalCameraPreset(
  rig: TacticalCameraRigState,
  preset: TacticalCameraPresetId,
): void {
  const spec = TACTICAL_CAMERA_PRESETS[preset];
  rig.preset = preset;
  rig.targetDistance = spec.distance;
  rig.targetPitchRad = spec.pitchRad;
}

export function panTacticalCamera(
  rig: TacticalCameraRigState,
  deltaX: number,
  deltaZ: number,
): void {
  if (!Number.isFinite(deltaX) || !Number.isFinite(deltaZ)) return;
  rig.targetFocusX = Math.max(rig.minWorldX, Math.min(rig.maxWorldX, rig.targetFocusX + deltaX));
  rig.targetFocusZ = Math.max(rig.minWorldZ, Math.min(rig.maxWorldZ, rig.targetFocusZ + deltaZ));
}

export function zoomTacticalCamera(rig: TacticalCameraRigState, deltaDistance: number): void {
  if (!Number.isFinite(deltaDistance)) return;
  rig.targetDistance = Math.max(16, Math.min(68, rig.targetDistance + deltaDistance));
  if (rig.targetDistance <= 26) rig.preset = 'battle_close';
  else if (rig.targetDistance >= 50) rig.preset = 'strategic_top_down';
  else rig.preset = 'tactical_mid';
}

/**
 * Zero-Allocation camera position update writing directly into `outCamPos` [x, y, z].
 */
export function stepTacticalCameraRigZeroAlloc(
  rig: TacticalCameraRigState,
  dtSec: number,
  prefersReducedMotion: boolean,
  outCamPos: Float32Array,
): void {
  const alpha = prefersReducedMotion ? 1.0 : Math.min(1.0, Math.max(0.05, dtSec * 8.0));
  rig.focusX += (rig.targetFocusX - rig.focusX) * alpha;
  rig.focusZ += (rig.targetFocusZ - rig.focusZ) * alpha;
  rig.distance += (rig.targetDistance - rig.distance) * alpha;
  rig.pitchRad += (rig.targetPitchRad - rig.pitchRad) * alpha;

  const horizDist = Math.cos(rig.pitchRad) * rig.distance;
  const heightY = Math.sin(rig.pitchRad) * rig.distance;

  outCamPos[0] = rig.focusX + Math.sin(rig.yawRad) * horizDist;
  outCamPos[1] = Math.max(4, heightY);
  outCamPos[2] = rig.focusZ + Math.cos(rig.yawRad) * horizDist;
}

export function buildTacticalCameraStorageKey(saveId: string): string {
  const safeId = (saveId || 'default').trim() || 'default';
  return `${TACTICAL_SIEGE_CAMERA_STORAGE_PREFIX}${safeId}`;
}
