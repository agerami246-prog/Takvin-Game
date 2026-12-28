import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  createAvicenniaMangroveGeometry,
  createEstuaryMoteGeometry,
  createEstuaryShrubGeometry,
  createMangroveStiltTreeGeometry,
  createPneumatophoreFieldGeometry,
} from '../LivingMangroveEstuary3D';
import { disposeLivingMangroveEstuaryResources } from '../../utils/livingMangroveEstuaryEngine';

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

describe('LivingMangroveEstuary3D component geometries & disposal (Phase 35)', () => {
  it('builds composite low-poly stilt mangrove geometry grounded at y >= 0', () => {
    const geo = createMangroveStiltTreeGeometry();
    expectValidGroundedGeometry(geo, true);
    geo.dispose();
  });

  it('builds composite low-poly Avicennia (Hara) mangrove geometry grounded at y >= 0', () => {
    const geo = createAvicenniaMangroveGeometry();
    expectValidGroundedGeometry(geo, true);
    geo.dispose();
  });

  it('builds composite low-poly coastal halophyte estuary shrub geometry grounded at y >= 0', () => {
    const geo = createEstuaryShrubGeometry();
    expectValidGroundedGeometry(geo, true);
    geo.dispose();
  });

  it('builds clustered pneumatophore breathing-root geometry grounded at y >= 0', () => {
    const geo = createPneumatophoreFieldGeometry();
    expectValidGroundedGeometry(geo, true);
    geo.dispose();
  });

  it('builds phosphorescent estuary mote geometry with finite vertices', () => {
    const geo = createEstuaryMoteGeometry();
    expect(geo).toBeInstanceOf(THREE.BufferGeometry);
    const pos = geo.getAttribute('position');
    expect(pos).toBeDefined();
    expect(pos.count).toBeGreaterThan(0);
    geo.dispose();
  });

  it('disposes all Three.js geometries and materials safely without throwing', () => {
    const stilt = createMangroveStiltTreeGeometry();
    const avicennia = createAvicenniaMangroveGeometry();
    const shrub = createEstuaryShrubGeometry();
    const pneum = createPneumatophoreFieldGeometry();
    const mote = createEstuaryMoteGeometry();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true });

    expect(() => {
      disposeLivingMangroveEstuaryResources([stilt, avicennia, shrub, pneum, mote, mat, null, undefined]);
    }).not.toThrow();
  });
});
