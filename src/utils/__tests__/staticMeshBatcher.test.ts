import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  buildStaticBatchFromGroup,
  disposeStaticBatchResult,
  isMeshBatchEligible,
} from '../staticMeshBatcher';

describe('staticMeshBatcher', () => {
  it('merges multiple matte, metal, and emissive meshes into at most 3 draw calls', () => {
    const root = new THREE.Group();

    const m1 = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: '#c2a878', roughness: 0.85, metalness: 0.05 }),
    );
    m1.position.set(0, 0.5, 0);
    m1.castShadow = true;
    m1.receiveShadow = true;

    const m2 = new THREE.Mesh(
      new THREE.ConeGeometry(0.8, 0.6, 4),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6, metalness: 0.1 }),
    );
    m2.position.set(0, 1.3, 0);
    m2.castShadow = true;

    const metal1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 1, 6),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.3, metalness: 0.8 }),
    );
    metal1.castShadow = true;
    const metal2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.2, 0.2),
      new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.25, metalness: 0.75 }),
    );

    const win1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.2, 0.05),
      new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#f59e0b',
        emissiveIntensity: 1.5,
      }),
    );
    const win2 = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.08, 0),
      new THREE.MeshBasicMaterial({ color: '#fbbf24' }),
    );

    root.add(m1, m2, metal1, metal2, win1, win2);

    const result = buildStaticBatchFromGroup(root, {
      castShadow: true,
      receiveShadow: true,
    });

    expect(result.drawCallCount).toBe(3);
    expect(result.mergedMeshCount).toBe(6);
    expect(result.hiddenSourceMeshes).toHaveLength(6);

    const matteEntry = result.entries.find((e) => e.id === 'matte');
    const metalEntry = result.entries.find((e) => e.id === 'metal');
    const emissiveEntry = result.entries.find((e) => e.id === 'emissive');

    expect(matteEntry).toBeDefined();
    expect(matteEntry?.castShadow).toBe(true);
    expect(matteEntry?.geometry.getAttribute('color')).toBeDefined();
    expect(matteEntry?.geometry.getAttribute('normal')).toBeDefined();

    expect(metalEntry).toBeDefined();
    expect(metalEntry?.castShadow).toBe(true);

    expect(emissiveEntry).toBeDefined();
    expect(emissiveEntry?.castShadow).toBe(false);
    expect(emissiveEntry?.receiveShadow).toBe(false);

    disposeStaticBatchResult(result, true);
    expect(m1.visible).toBe(true);
  });

  it('disables shadow casting and receiving when mobile shadow options are false', () => {
    const root = new THREE.Group();
    for (let i = 0; i < 3; i += 1) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.8 }),
      );
      mesh.position.x = i * 2;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
    }

    const result = buildStaticBatchFromGroup(root, {
      castShadow: false,
      receiveShadow: false,
    });

    expect(result.drawCallCount).toBe(1);
    expect(result.entries[0].castShadow).toBe(false);
    expect(result.entries[0].receiveShadow).toBe(false);
    disposeStaticBatchResult(result);
  });

  it('skips transparent, textured, noBatch, InstancedMesh, and hidden-ancestor meshes', () => {
    const root = new THREE.Group();

    const transparentMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.5 }),
    );
    const noBatchMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: '#fff' }),
    );
    noBatchMesh.userData.noBatch = true;

    const inst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: '#fff' }),
      4,
    );

    const texturedMat = new THREE.MeshStandardMaterial({ color: '#fff' });
    texturedMat.map = new THREE.Texture();
    const texturedMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), texturedMat);

    const hiddenGroup = new THREE.Group();
    hiddenGroup.visible = false;
    const childInHidden = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: '#fff' }),
    );
    hiddenGroup.add(childInHidden);

    expect(isMeshBatchEligible(transparentMesh)).toBe(false);
    expect(isMeshBatchEligible(noBatchMesh)).toBe(false);
    expect(isMeshBatchEligible(inst)).toBe(false);
    expect(isMeshBatchEligible(texturedMesh)).toBe(false);

    root.add(transparentMesh, noBatchMesh, inst, texturedMesh, hiddenGroup);
    const result = buildStaticBatchFromGroup(root);
    expect(result.entries).toHaveLength(0);
    expect(result.hiddenSourceMeshes).toHaveLength(0);
  });

  it('safely skips meshes with non-finite transforms without corrupting geometry', () => {
    const root = new THREE.Group();
    const good1 = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: '#aaa' }),
    );
    const good2 = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: '#bbb' }),
    );
    const bad = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: '#ccc' }),
    );
    bad.position.set(Number.NaN, 0, Number.POSITIVE_INFINITY);

    root.add(good1, good2, bad);
    const result = buildStaticBatchFromGroup(root);
    expect(result.drawCallCount).toBe(1);
    expect(result.mergedMeshCount).toBe(2);
    expect(result.hiddenSourceMeshes).not.toContain(bad);
    disposeStaticBatchResult(result);
  });

  it('deterministically disposes merged geometries and created materials', () => {
    const root = new THREE.Group();
    const a = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: '#112233' }),
    );
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: '#445566' }),
    );
    root.add(a, b);

    const result = buildStaticBatchFromGroup(root);
    const geoDisposeSpy = vi.spyOn(result.entries[0].geometry, 'dispose');
    const matDisposeSpy = vi.spyOn(result.entries[0].material, 'dispose');

    disposeStaticBatchResult(result, true);
    expect(geoDisposeSpy).toHaveBeenCalledTimes(1);
    expect(matDisposeSpy).toHaveBeenCalledTimes(1);
  });
});
