import { useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  disposeThreeObjectGraph,
  getActiveWebGLCanvasCount,
  getActiveWebGLCanvasIds,
  registerActiveWebGLCanvas,
} from '../utils/mobilePerformanceLockEngine';
import {
  recordGpuFrameSampleInPlace,
  syncActiveCanvasCountInPlace,
} from '../utils/devGpuBudgetMonitor';

export interface WebGLSceneLifecycleGuardProps {
  /** Short identifier used in Dev-Only GPU monitor and single-canvas assertion logs. */
  sceneId: string;
}

/**
 * Lightweight R3F lifecycle guard mounted inside each WebGL `<Canvas>`:
 * 1. Registers the active `<Canvas>` count and warns in dev if > 1 context mounts at once.
 * 2. In dev mode only, writes draw calls, triangles, and frame time into a pre-allocated
 *    mutable struct inside `useFrame` (ZERO allocations, ZERO React `setState`).
 * 3. On unmount, deterministically disposes every unique BufferGeometry, Material, and Texture
 *    in the scene graph and clears `gl.renderLists`.
 */
export function WebGLSceneLifecycleGuard({ sceneId }: WebGLSceneLifecycleGuardProps) {
  const { gl, scene } = useThree();

  useEffect(() => {
    const unregister = registerActiveWebGLCanvas(sceneId);
    const activeCount = getActiveWebGLCanvasCount();
    syncActiveCanvasCountInPlace(activeCount, sceneId);

    if (import.meta.env.DEV && activeCount > 1) {
      console.warn(
        `[WebGLSingleCanvasLock] Multiple active WebGL <Canvas> detected (${activeCount}):`,
        getActiveWebGLCanvasIds().join(', '),
      );
    }

    return () => {
      disposeThreeObjectGraph(scene, {
        includeSceneEnvironment: true,
        includeSceneBackground: true,
      });
      try {
        gl.renderLists?.dispose?.();
      } catch {
        // Ignore renderer teardown races when R3F unmounts the context simultaneously
      }
      unregister();
      const remainingIds = getActiveWebGLCanvasIds();
      syncActiveCanvasCountInPlace(
        remainingIds.length,
        remainingIds.length > 0 ? remainingIds[remainingIds.length - 1] : 'none',
      );
    };
  }, [gl, scene, sceneId]);

  useFrame((_, delta) => {
    if (!import.meta.env.DEV) return;
    recordGpuFrameSampleInPlace(
      gl.info.render.calls,
      gl.info.render.triangles,
      delta * 1000,
      undefined,
      sceneId,
      performance.now(),
    );
  });

  return null;
}

export default WebGLSceneLifecycleGuard;
