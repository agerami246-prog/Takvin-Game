import { describe, expect, it } from 'vitest';
import {
  DEFAULT_POST_PINCH_COOLDOWN_MS,
  TERRAFORMING_TOUCH_GESTURE_SCHEMA_VERSION,
  createTouchGestureState,
  handleTouchPointerDown,
  handleTouchPointerMove,
  handleTouchPointerUpOrCancel,
  resolveTouchInteractionPolicy,
} from '../terraformingTouchGestureEngine';

describe('terraformingTouchGestureEngine — Phase 12 Mobile Touch Gesture Lock', () => {
  it('preserves schemaVersion 2 and creates clean idle initial state', () => {
    expect(TERRAFORMING_TOUCH_GESTURE_SCHEMA_VERSION).toBe(2);
    expect(DEFAULT_POST_PINCH_COOLDOWN_MS).toBe(180);

    const initial = createTouchGestureState();
    expect(initial).toEqual({
      mode: 'idle',
      pointers: [],
      orbitControlsEnabled: true,
      shouldSuppressTerraform: false,
      abortedActiveStroke: false,
      strokeSessionId: 0,
      lastPinchDistance: null,
      lastMidpointX: null,
      lastMidpointY: null,
      cameraCooldownUntilMs: 0,
    });

    expect(resolveTouchInteractionPolicy(initial, 0)).toEqual({
      mode: 'idle',
      canTerraform: false,
      canOrbitCamera: true,
      canZoomCamera: true,
      activePointerCount: 0,
    });
  });

  it('locks camera and increments strokeSessionId during 1-finger sculpt, then resets cleanly on release', () => {
    let state = createTouchGestureState();

    state = handleTouchPointerDown(state, { id: 1, x: 100, y: 200 }, 1000);
    expect(state.mode).toBe('terraform_sculpt');
    expect(state.orbitControlsEnabled).toBe(false);
    expect(state.shouldSuppressTerraform).toBe(false);
    expect(state.abortedActiveStroke).toBe(false);
    expect(state.strokeSessionId).toBe(1);
    expect(state.pointers).toEqual([{ id: 1, x: 100, y: 200 }]);

    expect(resolveTouchInteractionPolicy(state, 1000)).toEqual({
      mode: 'terraform_sculpt',
      canTerraform: true,
      canOrbitCamera: false,
      canZoomCamera: false,
      activePointerCount: 1,
    });

    const move1 = handleTouchPointerMove(state, { id: 1, x: 124, y: 212 }, 1016);
    state = move1.state;
    expect(move1.canApplyBrush).toBe(true);
    expect(move1.pointerDx).toBe(24);
    expect(move1.pointerDy).toBe(12);
    expect(move1.pinchScaleRatio).toBe(1);
    expect(move1.panMidpointDx).toBe(0);
    expect(move1.panMidpointDy).toBe(0);

    state = handleTouchPointerUpOrCancel(state, 1, 1050);
    expect(state.mode).toBe('idle');
    expect(state.orbitControlsEnabled).toBe(true);
    expect(state.shouldSuppressTerraform).toBe(false);
    expect(state.abortedActiveStroke).toBe(false);
    expect(state.strokeSessionId).toBe(1);
    expect(state.pointers).toEqual([]);

    // Next single-finger touch increments strokeSessionId to 2
    state = handleTouchPointerDown(state, { id: 2, x: 50, y: 60 }, 1100);
    expect(state.mode).toBe('terraform_sculpt');
    expect(state.strokeSessionId).toBe(2);
  });

  it('immediately aborts active sculpting and unlocks camera when a 2nd finger touches down mid-stroke', () => {
    let state = createTouchGestureState();
    state = handleTouchPointerDown(state, { id: 1, x: 100, y: 100 }, 500);
    expect(state.mode).toBe('terraform_sculpt');
    expect(state.strokeSessionId).toBe(1);

    // 2nd finger lands mid-stroke
    state = handleTouchPointerDown(state, { id: 2, x: 200, y: 100 }, 520);
    expect(state.mode).toBe('camera_orbit_zoom');
    expect(state.orbitControlsEnabled).toBe(true);
    expect(state.shouldSuppressTerraform).toBe(true);
    expect(state.abortedActiveStroke).toBe(true);
    expect(state.strokeSessionId).toBe(1);
    expect(state.lastPinchDistance).toBeCloseTo(100, 6);
    expect(state.lastMidpointX).toBeCloseTo(150, 6);
    expect(state.lastMidpointY).toBeCloseTo(100, 6);

    expect(resolveTouchInteractionPolicy(state, 520)).toEqual({
      mode: 'camera_orbit_zoom',
      canTerraform: false,
      canOrbitCamera: true,
      canZoomCamera: true,
      activePointerCount: 2,
    });
  });

  it('stays in camera_orbit_zoom and suppresses terraforming when terraforming tool is inactive', () => {
    let state = createTouchGestureState();
    state = handleTouchPointerDown(
      state,
      { id: 10, x: 80, y: 90 },
      100,
      { isTerraformingToolActive: false },
    );

    expect(state.mode).toBe('camera_orbit_zoom');
    expect(state.orbitControlsEnabled).toBe(true);
    expect(state.shouldSuppressTerraform).toBe(true);
    expect(state.strokeSessionId).toBe(0);

    const move = handleTouchPointerMove(state, { id: 10, x: 95, y: 110 }, 116);
    expect(move.canApplyBrush).toBe(false);
    expect(move.pointerDx).toBe(15);
    expect(move.pointerDy).toBe(20);

    expect(resolveTouchInteractionPolicy(move.state, 116)).toEqual({
      mode: 'camera_orbit_zoom',
      canTerraform: false,
      canOrbitCamera: true,
      canZoomCamera: true,
      activePointerCount: 1,
    });
  });

  it('enforces postPinchCooldownMs when lifting 1 of 2 fingers until cooldown expires and all fingers reset', () => {
    let state = createTouchGestureState();
    state = handleTouchPointerDown(state, { id: 1, x: 100, y: 100 }, 1000);
    state = handleTouchPointerDown(state, { id: 2, x: 200, y: 100 }, 1020);

    // Lift finger 2 at t = 1100 -> remaining finger 1 must stay suppressed & trigger cooldown until 1280
    state = handleTouchPointerUpOrCancel(state, 2, 1100);
    expect(state.mode).toBe('camera_orbit_zoom');
    expect(state.orbitControlsEnabled).toBe(true);
    expect(state.shouldSuppressTerraform).toBe(true);
    expect(state.cameraCooldownUntilMs).toBe(1100 + DEFAULT_POST_PINCH_COOLDOWN_MS);
    expect(state.lastPinchDistance).toBeNull();
    expect(state.lastMidpointX).toBeNull();
    expect(state.lastMidpointY).toBeNull();

    // Dragging the remaining finger even past cooldown timestamp must NEVER sculpt
    const lingerMoveEarly = handleTouchPointerMove(state, { id: 1, x: 110, y: 105 }, 1150);
    expect(lingerMoveEarly.canApplyBrush).toBe(false);
    expect(lingerMoveEarly.state.mode).toBe('camera_orbit_zoom');

    const lingerMoveLate = handleTouchPointerMove(
      lingerMoveEarly.state,
      { id: 1, x: 130, y: 120 },
      1400,
    );
    expect(lingerMoveLate.canApplyBrush).toBe(false);
    expect(lingerMoveLate.state.mode).toBe('camera_orbit_zoom');

    // Lift finger 1 at t = 1150 -> resets to idle while preserving cameraCooldownUntilMs (1280)
    state = handleTouchPointerUpOrCancel(state, 1, 1150);
    expect(state.mode).toBe('idle');
    expect(state.orbitControlsEnabled).toBe(true);
    expect(state.abortedActiveStroke).toBe(false);
    expect(state.cameraCooldownUntilMs).toBe(1280);

    // New tap at t = 1200 (inside cooldown) must remain suppressed in camera_orbit_zoom
    let blockedTap = handleTouchPointerDown(state, { id: 3, x: 150, y: 150 }, 1200);
    expect(blockedTap.mode).toBe('camera_orbit_zoom');
    expect(blockedTap.shouldSuppressTerraform).toBe(true);
    expect(blockedTap.orbitControlsEnabled).toBe(true);
    expect(blockedTap.strokeSessionId).toBe(1);

    // Release blocked tap, wait until cooldown expires at t = 1280, then tap again
    blockedTap = handleTouchPointerUpOrCancel(blockedTap, 3, 1250);
    const allowedTap = handleTouchPointerDown(blockedTap, { id: 4, x: 150, y: 150 }, 1280);
    expect(allowedTap.mode).toBe('terraform_sculpt');
    expect(allowedTap.orbitControlsEnabled).toBe(false);
    expect(allowedTap.shouldSuppressTerraform).toBe(false);
    expect(allowedTap.strokeSessionId).toBe(2);

    // Also verifies custom postPinchCooldownMs option
    let customState = createTouchGestureState();
    customState = handleTouchPointerDown(customState, { id: 1, x: 0, y: 0 }, 2000);
    customState = handleTouchPointerDown(customState, { id: 2, x: 40, y: 0 }, 2010);
    customState = handleTouchPointerUpOrCancel(customState, 2, 2050, {
      postPinchCooldownMs: 300,
    });
    expect(customState.cameraCooldownUntilMs).toBe(2350);
  });

  it('computes accurate pinchScaleRatio and midpoint pan deltas without division-by-zero', () => {
    let state = createTouchGestureState();
    // Fingers at (100, 100) and (200, 100): distance = 100, midpoint = (150, 100)
    state = handleTouchPointerDown(state, { id: 1, x: 100, y: 100 }, 100);
    state = handleTouchPointerDown(state, { id: 2, x: 200, y: 100 }, 105);

    // Move finger 2 to (300, 100): new distance = 200 (ratio = 2), new midpoint = (200, 100) (dx = +50, dy = 0)
    const expandMove = handleTouchPointerMove(state, { id: 2, x: 300, y: 100 }, 120);
    expect(expandMove.canApplyBrush).toBe(false);
    expect(expandMove.pinchScaleRatio).toBeCloseTo(2, 6);
    expect(expandMove.panMidpointDx).toBeCloseTo(50, 6);
    expect(expandMove.panMidpointDy).toBeCloseTo(0, 6);

    // Move finger 1 to (100, 140) and finger 2 to (300, 140): net distance returns to 200 (cumulative ratio = 1), midpoint shifted +40 in Y
    const pan1 = handleTouchPointerMove(expandMove.state, { id: 1, x: 100, y: 140 }, 135);
    const pan2 = handleTouchPointerMove(pan1.state, { id: 2, x: 300, y: 140 }, 140);
    expect(pan1.panMidpointDy + pan2.panMidpointDy).toBeCloseTo(40, 6);
    expect(pan1.pinchScaleRatio * pan2.pinchScaleRatio).toBeCloseTo(1, 6);

    // Zero-distance pinch guard (overlapping fingers must not produce NaN or Infinity)
    let zeroState = createTouchGestureState();
    zeroState = handleTouchPointerDown(zeroState, { id: 1, x: 50, y: 50 }, 200);
    zeroState = handleTouchPointerDown(zeroState, { id: 2, x: 50, y: 50 }, 205);
    expect(zeroState.lastPinchDistance).toBe(0);

    const zeroMove = handleTouchPointerMove(zeroState, { id: 2, x: 80, y: 50 }, 220);
    expect(Number.isFinite(zeroMove.pinchScaleRatio)).toBe(true);
    expect(zeroMove.pinchScaleRatio).toBe(1);
    expect(zeroMove.state.lastPinchDistance).toBeCloseTo(30, 6);
  });

  it('safely guards NaN/Infinity, duplicate pointer IDs, and unknown pointer releases', () => {
    let state = createTouchGestureState();

    // Non-finite pointerDown is ignored safely
    state = handleTouchPointerDown(state, { id: Number.NaN, x: 10, y: 20 }, 100);
    state = handleTouchPointerDown(state, { id: 1, x: Number.POSITIVE_INFINITY, y: 20 }, 100);
    state = handleTouchPointerDown(state, { id: 1, x: 10, y: Number.NEGATIVE_INFINITY }, 100);
    expect(state.mode).toBe('idle');
    expect(state.pointers).toEqual([]);

    // Valid pointerDown with non-finite nowMs
    state = handleTouchPointerDown(state, { id: 1, x: 10, y: 20 }, Number.NaN);
    expect(state.mode).toBe('terraform_sculpt');
    expect(state.strokeSessionId).toBe(1);

    // Duplicate pointer ID upserts coordinates cleanly without creating a 2-finger pinch
    state = handleTouchPointerDown(state, { id: 1, x: 18, y: 28 }, 50);
    expect(state.mode).toBe('terraform_sculpt');
    expect(state.pointers).toEqual([{ id: 1, x: 18, y: 28 }]);
    expect(state.strokeSessionId).toBe(1);

    // Non-finite pointerMove or unknown pointer ID returns safe zero deltas
    const badMove = handleTouchPointerMove(state, { id: 1, x: Number.NaN, y: 40 }, 60);
    expect(badMove.canApplyBrush).toBe(false);
    expect(badMove.pointerDx).toBe(0);
    expect(badMove.pointerDy).toBe(0);
    expect(badMove.pinchScaleRatio).toBe(1);

    const unknownMove = handleTouchPointerMove(state, { id: 999, x: 30, y: 40 }, 60);
    expect(unknownMove.canApplyBrush).toBe(false);
    expect(unknownMove.pointerDx).toBe(0);
    expect(unknownMove.pointerDy).toBe(0);

    // Unknown or non-finite pointerUpOrCancel is a safe no-op
    const unchangedAfterUnknown = handleTouchPointerUpOrCancel(state, 999, 70);
    expect(unchangedAfterUnknown).toEqual(state);

    const unchangedAfterNaN = handleTouchPointerUpOrCancel(state, Number.NaN, 70);
    expect(unchangedAfterNaN).toEqual(state);
  });
});
