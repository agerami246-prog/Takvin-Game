import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { ComponentRef } from 'react';
import * as THREE from 'three';
import {
  createTerraformingZenCameraState,
  createTerraformingZenCameraStepOutput,
  DEFAULT_TERRAFORMING_ZEN_CAMERA_CONFIG,
  disposeTerraformingZenCameraState,
  enterTerraformingZenMode,
  exitTerraformingZenMode,
  notifyZenCameraUserInteractionEnd,
  notifyZenCameraUserInteractionStart,
  stepTerraformingZenCameraInPlace,
  syncZenCameraFromCurrentPoseInPlace,
  updateZenCameraViewportProfile,
} from '../utils/terraformingZenCameraEngine';

export type OrbitControlsInstance = ComponentRef<typeof OrbitControls>;

export interface TerraformingZenCamera3DProps {
  readonly isZenMode: boolean;
  readonly isOrbitPaused: boolean;
  readonly prefersReducedMotion: boolean;
  readonly onUserPausedOrbit?: () => void;
  readonly captureScreenshotRef?: React.MutableRefObject<(() => string | null) | null>;
}

const COMPACT_CAMERA_TARGET: [number, number, number] = [
  DEFAULT_TERRAFORMING_ZEN_CAMERA_CONFIG.compactTarget[0],
  DEFAULT_TERRAFORMING_ZEN_CAMERA_CONFIG.compactTarget[1],
  DEFAULT_TERRAFORMING_ZEN_CAMERA_CONFIG.compactTarget[2],
];

const DESKTOP_CAMERA_TARGET: [number, number, number] = [
  DEFAULT_TERRAFORMING_ZEN_CAMERA_CONFIG.desktopTarget[0],
  DEFAULT_TERRAFORMING_ZEN_CAMERA_CONFIG.desktopTarget[1],
  DEFAULT_TERRAFORMING_ZEN_CAMERA_CONFIG.desktopTarget[2],
];

export const TerraformingZenCamera3D: React.FC<TerraformingZenCamera3DProps> = ({
  isZenMode,
  isOrbitPaused,
  prefersReducedMotion,
  onUserPausedOrbit,
  captureScreenshotRef,
}) => {
  const { camera, gl, scene, size } = useThree();
  const controlsRef = useRef<OrbitControlsInstance | null>(null);
  const isCompact = size.width < 620;

  const zenStateRef = useRef(
    createTerraformingZenCameraState({ isCompactViewport: isCompact }),
  );
  const stepOutRef = useRef(createTerraformingZenCameraStepOutput());
  const prevCompactRef = useRef<boolean | null>(null);
  const prevZenModeRef = useRef<boolean>(false);
  const onUserPausedOrbitRef = useRef(onUserPausedOrbit);
  onUserPausedOrbitRef.current = onUserPausedOrbit;
  const prefersReducedMotionRef = useRef(prefersReducedMotion);
  prefersReducedMotionRef.current = prefersReducedMotion;

  // Apply responsive base camera pose on initial mount and compact/desktop breakpoint crossings
  useEffect(() => {
    updateZenCameraViewportProfile(zenStateRef.current, isCompact);

    const breakpointChanged = prevCompactRef.current !== isCompact;
    prevCompactRef.current = isCompact;
    if (!breakpointChanged) return;

    if (camera instanceof THREE.PerspectiveCamera) {
      if (!zenStateRef.current.isZenActive) {
        camera.position.set(
          isCompact ? 21 : 19,
          isCompact ? 16 : 15.5,
          isCompact ? 15 : 13,
        );
        camera.fov = isCompact
          ? DEFAULT_TERRAFORMING_ZEN_CAMERA_CONFIG.compactBaseFov
          : DEFAULT_TERRAFORMING_ZEN_CAMERA_CONFIG.desktopBaseFov;
        camera.updateProjectionMatrix();
      } else {
        camera.fov = prefersReducedMotionRef.current
          ? zenStateRef.current.baseFov
          : zenStateRef.current.zenFov;
        camera.updateProjectionMatrix();
      }
    }

    const controls = controlsRef.current;
    if (controls && !zenStateRef.current.isZenActive) {
      const targetTuple = isCompact ? COMPACT_CAMERA_TARGET : DESKTOP_CAMERA_TARGET;
      controls.target.set(targetTuple[0], targetTuple[1], targetTuple[2]);
      controls.update();
    }
  }, [camera, isCompact]);

  // Transition into/out of Zen Mode cleanly from the camera's live coordinates (zero jump)
  useEffect(() => {
    const state = zenStateRef.current;
    const controls = controlsRef.current;

    if (isZenMode && !prevZenModeRef.current) {
      const tx = controls ? controls.target.x : state.baseTargetX;
      const ty = controls ? controls.target.y : state.baseTargetY;
      const tz = controls ? controls.target.z : state.baseTargetZ;
      const currentFov =
        camera instanceof THREE.PerspectiveCamera ? camera.fov : state.baseFov;

      enterTerraformingZenMode(state, {
        prefersReducedMotion,
        cameraX: camera.position.x,
        cameraY: camera.position.y,
        cameraZ: camera.position.z,
        targetX: tx,
        targetY: ty,
        targetZ: tz,
        currentFov,
      });
    } else if (!isZenMode && prevZenModeRef.current) {
      exitTerraformingZenMode(state, prefersReducedMotion);
      if (prefersReducedMotion && camera instanceof THREE.PerspectiveCamera) {
        camera.fov = state.baseFov;
        camera.updateProjectionMatrix();
      }
    }

    prevZenModeRef.current = isZenMode;
  }, [camera, isZenMode, prefersReducedMotion]);

  // Synchronize explicit user Play/Pause button toggles without fighting manual drags
  useEffect(() => {
    const state = zenStateRef.current;
    if (!state.isZenActive) return;

    if (prefersReducedMotion) {
      state.isUserPaused = true;
      state.orbitStatus = 'reduced_motion_static';
      return;
    }

    if (isOrbitPaused) {
      state.isUserPaused = true;
      state.orbitStatus = 'user_paused';
    } else {
      const controls = controlsRef.current;
      syncZenCameraFromCurrentPoseInPlace(
        state,
        camera.position.x,
        camera.position.y,
        camera.position.z,
        controls ? controls.target.x : state.baseTargetX,
        controls ? controls.target.y : state.baseTargetY,
        controls ? controls.target.z : state.baseTargetZ,
      );
      state.isUserPaused = false;
      state.isPointerInteracting = false;
      state.orbitStatus = 'orbiting';
    }
  }, [camera, isOrbitPaused, prefersReducedMotion]);

  // Listen to OrbitControls user start/end gestures so touch/drag immediately takes over
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return undefined;

    const handleControlStart = () => {
      const pausedActiveOrbit = notifyZenCameraUserInteractionStart(zenStateRef.current);
      if (pausedActiveOrbit) {
        onUserPausedOrbitRef.current?.();
      }
    };

    const handleControlEnd = () => {
      notifyZenCameraUserInteractionEnd(
        zenStateRef.current,
        camera.position.x,
        camera.position.y,
        camera.position.z,
        controls.target.x,
        controls.target.y,
        controls.target.z,
      );
    };

    controls.addEventListener('start', handleControlStart);
    controls.addEventListener('end', handleControlEnd);

    return () => {
      controls.removeEventListener('start', handleControlStart);
      controls.removeEventListener('end', handleControlEnd);
    };
  }, [camera]);

  // Register clean zero-overhead WebGL screenshot capture callback (forces one render before toDataURL)
  useEffect(() => {
    if (!captureScreenshotRef) return undefined;

    captureScreenshotRef.current = () => {
      try {
        gl.render(scene, camera);
        return gl.domElement.toDataURL('image/png');
      } catch {
        return null;
      }
    };

    return () => {
      captureScreenshotRef.current = null;
    };
  }, [camera, captureScreenshotRef, gl, scene]);

  // Deterministic cleanup on unmount
  useEffect(() => {
    const state = zenStateRef.current;
    return () => {
      disposeTerraformingZenCameraState(state);
    };
  }, []);

  // 100% Zero-Allocation cinematic camera frame loop
  useFrame((_, delta) => {
    const out = stepTerraformingZenCameraInPlace(
      zenStateRef.current,
      delta,
      prefersReducedMotionRef.current,
      stepOutRef.current,
    );

    if (out.shouldApplyCameraPose) {
      camera.position.set(out.cameraX, out.cameraY, out.cameraZ);
      const controls = controlsRef.current;
      if (controls) {
        controls.target.set(out.targetX, out.targetY, out.targetZ);
        controls.update();
      } else {
        camera.lookAt(out.targetX, out.targetY, out.targetZ);
      }
    }

    if (out.shouldApplyFov && camera instanceof THREE.PerspectiveCamera) {
      camera.fov = out.fov;
      camera.updateProjectionMatrix();
    }
  });

  return (
    <group name="terraforming_zen_camera_rig">
      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping={!prefersReducedMotion}
        dampingFactor={0.07}
        minDistance={DEFAULT_TERRAFORMING_ZEN_CAMERA_CONFIG.minDistance}
        maxDistance={DEFAULT_TERRAFORMING_ZEN_CAMERA_CONFIG.maxDistance}
        minPolarAngle={DEFAULT_TERRAFORMING_ZEN_CAMERA_CONFIG.minPolarRad}
        maxPolarAngle={Math.PI * 0.49}
        target={isCompact ? COMPACT_CAMERA_TARGET : DESKTOP_CAMERA_TARGET}
      />
    </group>
  );
};

export default TerraformingZenCamera3D;
