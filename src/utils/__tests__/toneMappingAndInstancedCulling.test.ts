import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  computeCinematicExposure,
  resolveRendererToneMappingMode,
  shouldEnablePostProcessing,
} from '../stylizedWaterShader';
import {
  applyGroupInstancedShadowLodInPlace,
  createInstancedCullingLayer,
  evaluateDistanceShadowLod,
} from '../instancedCullingAndLodEngine';

function createTestCamera(
  pos: [number, number, number],
  lookAt: [number, number, number],
  fov = 50,
  aspect = 16 / 9,
  near = 0.5,
  far = 1000,
): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(fov, aspect, near, far);
  cam.position.set(pos[0], pos[1], pos[2]);
  cam.lookAt(lookAt[0], lookAt[1], lookAt[2]);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
  return cam;
}

function populateInstance(
  mesh: THREE.InstancedMesh,
  index: number,
  x: number,
  y: number,
  z: number,
  scale = 1,
  colorHex?: string,
): void {
  const obj = new THREE.Object3D();
  obj.position.set(x, y, z);
  obj.scale.set(scale, scale, scale);
  obj.updateMatrix();
  mesh.setMatrixAt(index, obj.matrix);
  if (colorHex) {
    mesh.setColorAt(index, new THREE.Color(colorHex));
  }
}

describe('resolveRendererToneMappingMode (No Double Tone Mapping)', () => {
  it('returns THREE.NoToneMapping when PlanetPostProcessing is active', () => {
    expect(resolveRendererToneMappingMode(true)).toBe(THREE.NoToneMapping);
  });

  it('returns THREE.ACESFilmicToneMapping when PlanetPostProcessing is inactive', () => {
    expect(resolveRendererToneMappingMode(false)).toBe(THREE.ACESFilmicToneMapping);
  });

  it('pairs cleanly with every shouldEnablePostProcessing gate condition', () => {
    const base = {
      graphicsQuality: 'high' as const,
      isAutoLite: false,
      isLowSafeMode: false,
      thermalPresetId: 'high_quality' as const,
      reducedMotion: false,
      isModalOverlayOpen: false,
      isSoftwareWebGL: false,
      isContextLost: false,
    };

    expect(resolveRendererToneMappingMode(shouldEnablePostProcessing(base))).toBe(
      THREE.NoToneMapping,
    );
    expect(
      resolveRendererToneMappingMode(
        shouldEnablePostProcessing({ ...base, graphicsQuality: 'medium' }),
      ),
    ).toBe(THREE.ACESFilmicToneMapping);
    expect(
      resolveRendererToneMappingMode(
        shouldEnablePostProcessing({ ...base, graphicsQuality: 'low' }),
      ),
    ).toBe(THREE.ACESFilmicToneMapping);
    expect(
      resolveRendererToneMappingMode(shouldEnablePostProcessing({ ...base, isAutoLite: true })),
    ).toBe(THREE.ACESFilmicToneMapping);
    expect(
      resolveRendererToneMappingMode(
        shouldEnablePostProcessing({ ...base, thermalPresetId: 'ultra_cool' }),
      ),
    ).toBe(THREE.ACESFilmicToneMapping);
    expect(
      resolveRendererToneMappingMode(shouldEnablePostProcessing({ ...base, reducedMotion: true })),
    ).toBe(THREE.ACESFilmicToneMapping);
    expect(
      resolveRendererToneMappingMode(
        shouldEnablePostProcessing({ ...base, isModalOverlayOpen: true }),
      ),
    ).toBe(THREE.ACESFilmicToneMapping);
    expect(
      resolveRendererToneMappingMode(shouldEnablePostProcessing({ ...base, isContextLost: true })),
    ).toBe(THREE.ACESFilmicToneMapping);
  });

  it('restores bounded finite cinematic exposure values', () => {
    const dayExp = computeCinematicExposure({ rawNight: 0, twilightPeak: 0 });
    const sunsetExp = computeCinematicExposure({ rawNight: 0.1, twilightPeak: 0.9 });
    const hellExp = computeCinematicExposure({ isHellMode: true });
    for (const val of [dayExp, sunsetExp, hellExp]) {
      expect(Number.isFinite(val)).toBe(true);
      expect(val).toBeGreaterThanOrEqual(0.9);
      expect(val).toBeLessThanOrEqual(1.32);
    }
  });
});

describe('instancedCullingAndLodEngine — Per-Instance Frustum Culling', () => {
  it('retains in-frustum instances, culls behind-camera & far-side instances, and preserves colors', () => {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial();
    const mesh = new THREE.InstancedMesh(geo, mat, 4);

    // 0: straight ahead (visible)
    populateInstance(mesh, 0, 0, 0, -50, 1, '#ff0000');
    // 1: behind camera (culled)
    populateInstance(mesh, 1, 0, 0, 120, 1, '#00ff00');
    // 2: straight ahead slightly right (visible)
    populateInstance(mesh, 2, 10, 0, -60, 1, '#0000ff');
    // 3: far outside left frustum plane (culled)
    populateInstance(mesh, 3, -400, 0, -40, 1, '#ffff00');
    mesh.count = 4;

    const culler = createInstancedCullingLayer(4, {
      defaultLocalRadius: 1.0,
      defaultFrustumPadding: 2,
    });
    culler.captureFromMesh(mesh, null, 1.0);

    const cam = createTestCamera([0, 0, 0], [0, 0, -100]);
    const stats = culler.update(cam, mesh, null, { frustumPadding: 2, force: true });

    expect(stats.totalCount).toBe(4);
    expect(stats.visibleCount).toBe(2);
    expect(stats.culledCount).toBe(2);
    expect(stats.updatedGpuBuffers).toBe(true);
    expect(mesh.count).toBe(2);

    // Slot 0 must remain instance 0 (red), slot 1 must be instance 2 (blue)
    const c0 = new THREE.Color();
    const c1 = new THREE.Color();
    mesh.getColorAt(0, c0);
    mesh.getColorAt(1, c1);
    expect(c0.getHex()).toBe(new THREE.Color('#ff0000').getHex());
    expect(c1.getHex()).toBe(new THREE.Color('#0000ff').getHex());

    // Restore brings back all 4 instances in original order and colors
    culler.restoreAll(mesh);
    expect(mesh.count).toBe(4);
    const c3 = new THREE.Color();
    mesh.getColorAt(3, c3);
    expect(c3.getHex()).toBe(new THREE.Color('#ffff00').getHex());

    culler.dispose();
    geo.dispose();
    mat.dispose();
  });

  it('synchronizes paired trunk + canopy meshes and canopy instanceColor in a single frustum pass', () => {
    const trunkGeo = new THREE.CylinderGeometry(0.2, 0.3, 2, 5);
    const canopyGeo = new THREE.ConeGeometry(1, 2, 5);
    const trunkMat = new THREE.MeshStandardMaterial();
    const canopyMat = new THREE.MeshStandardMaterial();
    const trunk = new THREE.InstancedMesh(trunkGeo, trunkMat, 3);
    const canopy = new THREE.InstancedMesh(canopyGeo, canopyMat, 3);

    populateInstance(trunk, 0, 0, 0, 200, 2); // behind
    populateInstance(canopy, 0, 0, 0, 200, 2, '#111111');
    populateInstance(trunk, 1, 0, 0, -40, 2); // visible
    populateInstance(canopy, 1, 0, 0, -40, 2, '#22cc44');
    populateInstance(trunk, 2, 300, 0, -40, 2); // far right
    populateInstance(canopy, 2, 300, 0, -40, 2, '#aa2233');
    trunk.count = 3;
    canopy.count = 3;

    const culler = createInstancedCullingLayer(3, { defaultLocalRadius: 2.0 });
    culler.captureFromMesh(trunk, canopy, 2.0);

    const cam = createTestCamera([0, 2, 0], [0, 0, -100]);
    const stats = culler.update(cam, trunk, canopy, { frustumPadding: 4, force: true });

    expect(stats.visibleCount).toBe(1);
    expect(trunk.count).toBe(1);
    expect(canopy.count).toBe(1);

    const mat4 = new THREE.Matrix4();
    trunk.getMatrixAt(0, mat4);
    expect(mat4.elements[14]).toBeCloseTo(-40, 4);
    canopy.getMatrixAt(0, mat4);
    expect(mat4.elements[14]).toBeCloseTo(-40, 4);

    const col = new THREE.Color();
    canopy.getColorAt(0, col);
    expect(col.getHex()).toBe(new THREE.Color('#22cc44').getHex());

    culler.dispose();
    trunkGeo.dispose();
    canopyGeo.dispose();
    trunkMat.dispose();
    canopyMat.dispose();
  });

  it('transforms local instance centers using parent matrixWorld for scaled Lv.4-5 city districts', () => {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial();
    const mesh = new THREE.InstancedMesh(geo, mat, 2);
    // Placed in local city space, parent scaled 10x and translated to (0, 0, -100)
    populateInstance(mesh, 0, 0, 0, 0, 1); // world: (0, 0, -100) -> visible
    populateInstance(mesh, 1, 0, 0, 30, 1); // world: (0, 0, +200) -> behind camera
    mesh.count = 2;

    const parent = new THREE.Group();
    parent.position.set(0, 0, -100);
    parent.scale.set(10, 10, 10);
    parent.add(mesh);
    parent.updateWorldMatrix(true, true);

    const culler = createInstancedCullingLayer(2, {
      defaultLocalRadius: 1.0,
      useParentWorldMatrix: true,
    });
    culler.captureFromMesh(mesh, null, 1.0);

    const cam = createTestCamera([0, 2, 0], [0, 0, -150]);
    const stats = culler.update(cam, mesh, null, { frustumPadding: 5, force: true });

    expect(stats.visibleCount).toBe(1);
    expect(mesh.count).toBe(1);

    culler.dispose();
    geo.dispose();
    mat.dispose();
  });

  it('handles NaN, Infinity, sentinel hidden Y, and zero-scale entries safely with zero buffer reallocation', () => {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial();
    const mesh = new THREE.InstancedMesh(geo, mat, 4);

    // 0: valid visible
    populateInstance(mesh, 0, 0, 0, -50, 1);
    // 1: hidden sentinel y = -400
    populateInstance(mesh, 1, 0, -400, -50, 1);
    // 2: NaN position
    const nanMat = new THREE.Matrix4().makeTranslation(Number.NaN, 0, -50);
    mesh.setMatrixAt(2, nanMat);
    // 3: Infinity scale
    const infMat = new THREE.Matrix4().makeScale(Number.POSITIVE_INFINITY, 1, 1);
    mesh.setMatrixAt(3, infMat);
    mesh.count = 4;

    const culler = createInstancedCullingLayer(4, { defaultLocalRadius: 1.0 });
    culler.captureFromMesh(mesh, null, 1.0);

    const cam = createTestCamera([0, 0, 0], [0, 0, -100]);
    const initialArrayRef = mesh.instanceMatrix.array;
    const stats1 = culler.update(cam, mesh, null, {
      frustumPadding: 2,
      hiddenSentinelY: -350,
      updateIntervalFrames: 2,
      force: true,
    });
    expect(stats1.visibleCount).toBe(1);
    expect(stats1.culledCount).toBe(3);

    // Throttled stationary frame returns same stats reference without GPU re-upload
    const stats2 = culler.update(cam, mesh, null, {
      frustumPadding: 2,
      updateIntervalFrames: 2,
    });
    expect(stats2).toBe(stats1);
    expect(stats2.updatedGpuBuffers).toBe(false);
    expect(mesh.instanceMatrix.array).toBe(initialArrayRef);

    // Deterministic idempotent dispose
    culler.dispose();
    culler.dispose();
    expect(culler.isDisposed()).toBe(true);
    const statsAfterDispose = culler.update(cam, mesh, null, { force: true });
    expect(statsAfterDispose.updatedGpuBuffers).toBe(false);
    culler.restoreAll(mesh);

    geo.dispose();
    mat.dispose();
  });
});

describe('instancedCullingAndLodEngine — Distance Shadow LOD', () => {
  it('toggles castShadow cleanly with hysteresis and respects baseCastShadow=false', () => {
    // Near target casts shadow
    expect(
      evaluateDistanceShadowLod({
        baseCastShadow: true,
        currentlyCasting: true,
        cameraX: 0,
        cameraY: 0,
        cameraZ: 0,
        targetX: 0,
        targetY: 0,
        targetZ: -200,
        boundingRadius: 20,
        maxShadowDistance: 400,
        hysteresis: 40,
      }).castShadow,
    ).toBe(true);

    // Inside hysteresis band keeps current state (prevents flicker)
    expect(
      evaluateDistanceShadowLod({
        baseCastShadow: true,
        currentlyCasting: true,
        cameraX: 0,
        cameraY: 0,
        cameraZ: 420,
        targetX: 0,
        targetY: 0,
        targetZ: 0,
        boundingRadius: 0,
        maxShadowDistance: 400,
        hysteresis: 40,
      }).castShadow,
    ).toBe(true);
    expect(
      evaluateDistanceShadowLod({
        baseCastShadow: true,
        currentlyCasting: false,
        cameraX: 0,
        cameraY: 0,
        cameraZ: 380,
        targetX: 0,
        targetY: 0,
        targetZ: 0,
        boundingRadius: 0,
        maxShadowDistance: 400,
        hysteresis: 40,
      }).castShadow,
    ).toBe(false);

    // Beyond maxShadowDistance + hysteresis disables shadow
    expect(
      evaluateDistanceShadowLod({
        baseCastShadow: true,
        currentlyCasting: true,
        cameraX: 0,
        cameraY: 0,
        cameraZ: 500,
        targetX: 0,
        targetY: 0,
        targetZ: 0,
        boundingRadius: 0,
        maxShadowDistance: 400,
        hysteresis: 40,
      }).castShadow,
    ).toBe(false);

    // Close again (<= maxShadowDistance - hysteresis) re-enables shadow
    expect(
      evaluateDistanceShadowLod({
        baseCastShadow: true,
        currentlyCasting: false,
        cameraX: 0,
        cameraY: 0,
        cameraZ: 350,
        targetX: 0,
        targetY: 0,
        targetZ: 0,
        boundingRadius: 0,
        maxShadowDistance: 400,
        hysteresis: 40,
      }).castShadow,
    ).toBe(true);

    // baseCastShadow=false always disables shadows even at distance 0
    expect(
      evaluateDistanceShadowLod({
        baseCastShadow: false,
        currentlyCasting: true,
        cameraX: 0,
        cameraY: 0,
        cameraZ: 0,
        targetX: 0,
        targetY: 0,
        targetZ: 0,
        maxShadowDistance: 400,
      }).castShadow,
    ).toBe(false);

    // NaN camera coordinates safely disable shadow
    expect(
      evaluateDistanceShadowLod({
        baseCastShadow: true,
        currentlyCasting: true,
        cameraX: Number.NaN,
        cameraY: 0,
        cameraZ: 0,
        targetX: 0,
        targetY: 0,
        targetZ: 0,
        maxShadowDistance: 400,
      }).castShadow,
    ).toBe(false);
  });

  it('updates InstancedMesh children inside a city district group without mutating non-instanced meshes', () => {
    const geo = new THREE.BoxGeometry(2, 2, 2);
    const mat = new THREE.MeshStandardMaterial();
    const nearInstanced = new THREE.InstancedMesh(geo, mat, 1);
    const farInstanced = new THREE.InstancedMesh(geo, mat, 1);
    const regularMesh = new THREE.Mesh(geo, mat);
    regularMesh.castShadow = true;

    populateInstance(nearInstanced, 0, 0, 0, -50, 1);
    populateInstance(farInstanced, 0, 0, 0, -950, 1);
    nearInstanced.computeBoundingSphere();
    farInstanced.computeBoundingSphere();
    nearInstanced.castShadow = true;
    farInstanced.castShadow = true;

    const group = new THREE.Group();
    group.add(nearInstanced, farInstanced, regularMesh);
    group.updateWorldMatrix(true, true);

    const changed = applyGroupInstancedShadowLodInPlace(group, 0, 0, 0, {
      baseCastShadow: true,
      maxShadowDistance: 400,
      hysteresis: 40,
    });
    expect(changed).toBe(1);
    expect(nearInstanced.castShadow).toBe(true);
    expect(farInstanced.castShadow).toBe(false);
    expect(regularMesh.castShadow).toBe(true);

    geo.dispose();
    mat.dispose();
  });
});
