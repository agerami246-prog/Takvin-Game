/**
 * @file tacticalSelectionInputEngine.ts
 * @description Roadmap 5 — Wave 2, Phase 7 (Global Phase 187/200):
 * Unified Mobile (single-tap squad select + touch-drag path waypoints, >= 44px touch radius)
 * and Desktop (Box Select AABB + Right-Click smart context order) input engine using a
 * Zero-Allocation Uint8Array selection mask for up to 500 units.
 */

import {
  MAX_TACTICAL_CROWD_UNITS,
  type TacticalFlowFieldContext,
} from './tacticalFlowFieldEngine';
import type { CommanderOrderType } from './commanderOrderEngine';

export const TACTICAL_SIEGE_INPUT_STORAGE_PREFIX = 'takvin_tactical_siege_input_v1_' as const;
export const MOBILE_MIN_TOUCH_TARGET_PX = 44 as const;
export const MAX_DRAG_WAYPOINTS = 12 as const;

export type TacticalInputDeviceMode = 'mobile_touch' | 'desktop_mouse';

export interface TacticalSelectionState {
  deviceMode: TacticalInputDeviceMode;
  /** Zero-Allocation selection bitmask (1 = selected, 0 = unselected) */
  readonly selectedMask: Uint8Array;
  selectedCount: number;
  /** Flat pre-allocated waypoint buffer [x0, z0, x1, z1, ...] */
  readonly dragWaypointCoords: Float32Array;
  dragWaypointCount: number;
}

export function createTacticalSelectionState(
  deviceMode: TacticalInputDeviceMode = 'mobile_touch',
): TacticalSelectionState {
  return {
    deviceMode,
    selectedMask: new Uint8Array(MAX_TACTICAL_CROWD_UNITS),
    selectedCount: 0,
    dragWaypointCoords: new Float32Array(MAX_DRAG_WAYPOINTS * 2),
    dragWaypointCount: 0,
  };
}

export function clearTacticalSelection(state: TacticalSelectionState): void {
  state.selectedMask.fill(0);
  state.selectedCount = 0;
  state.dragWaypointCount = 0;
}

/**
 * Desktop Box Select: selects all alive player units (team === 0) inside world AABB.
 */
export function applyDesktopBoxSelect(
  state: TacticalSelectionState,
  crowd: TacticalFlowFieldContext,
  startX: number,
  startZ: number,
  endX: number,
  endZ: number,
  additive = false,
): number {
  const minX = Math.min(startX, endX);
  const maxX = Math.max(startX, endX);
  const minZ = Math.min(startZ, endZ);
  const maxZ = Math.max(startZ, endZ);

  if (!additive) {
    state.selectedMask.fill(0);
    state.selectedCount = 0;
  }

  for (let i = 0; i < crowd.unitCount; i++) {
    if (crowd.alive[i] === 0 || crowd.team[i] !== 0) continue;
    const x = crowd.posX[i];
    const z = crowd.posZ[i];
    if (x >= minX && x <= maxX && z >= minZ && z <= maxZ) {
      if (state.selectedMask[i] === 0) {
        state.selectedMask[i] = 1;
        state.selectedCount += 1;
      }
    }
  }
  return state.selectedCount;
}

/**
 * Mobile single-tap squad select: selects player units within tapRadiusMeters (or matching classCode).
 */
export function applyMobileTapSelect(
  state: TacticalSelectionState,
  crowd: TacticalFlowFieldContext,
  tapWorldX: number,
  tapWorldZ: number,
  tapRadiusMeters = 4.5,
  filterClassCode?: number,
): number {
  const rSq = tapRadiusMeters * tapRadiusMeters;
  state.selectedMask.fill(0);
  state.selectedCount = 0;

  for (let i = 0; i < crowd.unitCount; i++) {
    if (crowd.alive[i] === 0 || crowd.team[i] !== 0) continue;
    if (filterClassCode !== undefined && crowd.classCode[i] !== filterClassCode) continue;
    const dx = crowd.posX[i] - tapWorldX;
    const dz = crowd.posZ[i] - tapWorldZ;
    if (dx * dx + dz * dz <= rSq) {
      state.selectedMask[i] = 1;
      state.selectedCount += 1;
    }
  }
  return state.selectedCount;
}

/**
 * Mobile touch-drag path recorder with minimum spacing filter (Zero-Allocation).
 */
export function appendMobileDragWaypoint(
  state: TacticalSelectionState,
  worldX: number,
  worldZ: number,
  minStepMeters = 2.0,
): boolean {
  if (!Number.isFinite(worldX) || !Number.isFinite(worldZ)) return false;
  if (state.dragWaypointCount >= MAX_DRAG_WAYPOINTS) return false;

  if (state.dragWaypointCount > 0) {
    const prevIdx = (state.dragWaypointCount - 1) * 2;
    const dx = worldX - state.dragWaypointCoords[prevIdx];
    const dz = worldZ - state.dragWaypointCoords[prevIdx + 1];
    if (dx * dx + dz * dz < minStepMeters * minStepMeters) {
      return false;
    }
  }

  const base = state.dragWaypointCount * 2;
  state.dragWaypointCoords[base] = worldX;
  state.dragWaypointCoords[base + 1] = worldZ;
  state.dragWaypointCount += 1;
  return true;
}

/**
 * Desktop Right-Click smart context order resolver.
 */
export function resolveRightClickContextOrder(input: {
  readonly clickedEnemyId?: string | null;
  readonly clickedGateId?: string | null;
  readonly targetX: number;
  readonly targetZ: number;
}): {
  readonly orderType: CommanderOrderType;
  readonly targetEntityId?: string;
  readonly targetX: number;
  readonly targetZ: number;
} {
  if (input.clickedEnemyId) {
    return {
      orderType: 'focus_target',
      targetEntityId: input.clickedEnemyId,
      targetX: input.targetX,
      targetZ: input.targetZ,
    };
  }
  if (input.clickedGateId) {
    return {
      orderType: 'focus_target',
      targetEntityId: input.clickedGateId,
      targetX: input.targetX,
      targetZ: input.targetZ,
    };
  }
  return {
    orderType: 'advance',
    targetX: input.targetX,
    targetZ: input.targetZ,
  };
}

export function buildTacticalInputStorageKey(saveId: string): string {
  const safeId = (saveId || 'default').trim() || 'default';
  return `${TACTICAL_SIEGE_INPUT_STORAGE_PREFIX}${safeId}`;
}
