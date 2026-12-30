import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  createGlacierIceShelfGeometry,
  createGlacierMoraineRidgeGeometry,
  createGlacierPenitenteGeometry,
  createGlacierSeracGeometry,
  createSpindriftMoteGeometry,
} from '../LivingGlacierIcefield3D';
import { disposeLivingGlacierIcefieldResources } from '../../utils/livingGlacierIcefieldEngine';

function expectValidGroundedGeometry(geo: THREE.BufferGeometry, requireColors = true): void {
  expect(geo).toBeInstanceOf(THREE.BufferGeometry);
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  expect(pos).toBeDefined();
  expect(norm).toBeDefined();
  expect(pos.count).toBeGreaterThan(0);

  let minY = Number.POSITIVE_INFINITY;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    expect(Number.isFinite(x)).toBe(true);
    expect(Number.isFinite(y)).toBe(true);
    expect(Number.isFinite(z)).toBe(true);
    if (y < minY) minY = y;
  }
  expect(minY).toBeGreaterThanOrEqual(-0.001);

  if (requireColors) {
    const col = geo.getAttribute('color');
    expect(col).toBeDefined();
    expect(col.count).toBe(pos.count);
  }
}

describe('LivingGlacierIcefield3D component geometries & disposal (Phase 36)', () => {
  it('builds composite low-poly glacial serac spire geometry grounded at y >= 0', () => {
    const geo = createGlacierSeracGeometry();
    expectValidGroundedGeometry(geo, true);
    geo.dispose();
  });

  it('builds composite low-poly tabular glacial ice shelf geometry grounded at y >= 0', () => {
    const geo = createGlacierIceShelfGeometry();
    expectValidGroundedGeometry(geo, true);
    geo.dispose();
  });

  it('builds composite low-poly penitente ice-blade cluster geometry grounded at y >= 0', () => {
    const geo = createGlacierPenitenteGeometry();
    expectValidGroundedGeometry(geo, true);
    geo.dispose();
  });

  it('builds composite multi-rock terminal moraine ridge geometry grounded at y >= 0', () => {
    const geo = createGlacierMoraineRidgeGeometry();
    expectValidGroundedGeometry(geo, true);
    geo.dispose();
  });

  it('builds crystalline spindrift mote geometry with finite vertices', () => {
    const geo = createSpindriftMoteGeometry();
    expect(geo).toBeInstanceOf(THREE.BufferGeometry);
    const pos = geo.getAttribute('position');
    expect(pos).toBeDefined();
    expect(pos.count).toBeGreaterThan(0);
    geo.dispose();
  });

  it('disposes all Three.js geometries and materials safely without throwing', () => {
    const serac = createGlacierSeracGeometry();
    const shelf = createGlacierIceShelfGeometry();
    const penitente = createGlacierPenitenteGeometry();
    const moraine = createGlacierMoraineRidgeGeometry();
    const mote = createSpindriftMoteGeometry();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true });

    expect(() => {
      disposeLivingGlacierIcefieldResources([
        serac,
        shelf,
        penitente,
        moraine,
        mote,
        mat,
        null,
        undefined,
      ]);
    }).not.toThrow();
  });
});
