import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  createObeliskCrystalGeometry,
  createObeliskMoteGeometry,
  createObeliskPedestalGeometry,
  createObeliskPyramidionGeometry,
  createObeliskShaftGeometry,
  createSpringFireflyGeometry,
} from '../LivingLuminousFireflies3D';
import { disposeLivingLuminousFirefliesResources } from '../../utils/livingLuminousFirefliesEngine';

function expectValidGeometry(geo: THREE.BufferGeometry, requireColors = true): void {
  expect(geo).toBeInstanceOf(THREE.BufferGeometry);
  const pos = geo.getAttribute('position');
  expect(pos).toBeDefined();
  expect(pos.count).toBeGreaterThan(0);

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    expect(Number.isFinite(x)).toBe(true);
    expect(Number.isFinite(y)).toBe(true);
    expect(Number.isFinite(z)).toBe(true);
  }

  if (requireColors) {
    const col = geo.getAttribute('color');
    expect(col).toBeDefined();
    expect(col.count).toBe(pos.count);
  }
}

describe('LivingLuminousFireflies3D geometries & disposal (Phase 39)', () => {
  it('builds valid grounded obelisk pedestal geometry with finite coordinates and vertex colors', () => {
    const geo = createObeliskPedestalGeometry();
    expectValidGeometry(geo, true);
    geo.dispose();
  });

  it('builds valid tapered obelisk shaft geometry with vertex colors', () => {
    const geo = createObeliskShaftGeometry(3.2);
    expectValidGeometry(geo, true);
    geo.dispose();
  });

  it('builds golden pyramidion apex capstone geometry with finite coordinates', () => {
    const geo = createObeliskPyramidionGeometry(3.68, 0.48, 0.20);
    expectValidGeometry(geo, true);
    geo.dispose();
  });

  it('builds hovering crystal prism geometry with finite vertices', () => {
    const geo = createObeliskCrystalGeometry();
    expectValidGeometry(geo, false);
    geo.dispose();
  });

  it('builds faceted golden mote geometry for InstancedMesh with finite vertices', () => {
    const geo = createObeliskMoteGeometry();
    expectValidGeometry(geo, false);
    geo.dispose();
  });

  it('builds bio-luminescent spring firefly orb geometry for InstancedMesh with finite vertices', () => {
    const geo = createSpringFireflyGeometry();
    expectValidGeometry(geo, false);
    geo.dispose();
  });

  it('disposes all Three.js geometries and materials cleanly without throwing', () => {
    const pedestal = createObeliskPedestalGeometry();
    const shaft = createObeliskShaftGeometry();
    const cap = createObeliskPyramidionGeometry();
    const crystal = createObeliskCrystalGeometry();
    const mote = createObeliskMoteGeometry();
    const firefly = createSpringFireflyGeometry();
    const mat = new THREE.MeshBasicMaterial();

    expect(() => {
      disposeLivingLuminousFirefliesResources([
        pedestal,
        shaft,
        cap,
        crystal,
        mote,
        firefly,
        mat,
        null,
        undefined,
      ]);
    }).not.toThrow();
  });
});
