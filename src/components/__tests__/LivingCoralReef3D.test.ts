import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  createKelpFrondGeometry,
  createPlanktonMoteGeometry,
  createSeaAnemoneClusterGeometry,
  createStaghornCoralGeometry,
} from '../LivingCoralReef3D';
import { disposeLivingCoralReefResources } from '../../utils/livingCoralReefEngine';

describe('LivingCoralReef3D component geometries & disposal', () => {
  it('creates staghorn coral procedural geometry with positions and vertex colors', () => {
    const geo = createStaghornCoralGeometry();
    expect(geo).toBeInstanceOf(THREE.BufferGeometry);

    const pos = geo.getAttribute('position');
    const col = geo.getAttribute('color');
    expect(pos).toBeDefined();
    expect(col).toBeDefined();
    expect(pos.count).toBeGreaterThan(0);
    expect(col.count).toBe(pos.count);

    geo.dispose();
  });

  it('creates sea anemone cluster procedural geometry with glowing tentacles', () => {
    const geo = createSeaAnemoneClusterGeometry();
    expect(geo).toBeInstanceOf(THREE.BufferGeometry);

    const pos = geo.getAttribute('position');
    const col = geo.getAttribute('color');
    expect(pos).toBeDefined();
    expect(col).toBeDefined();
    expect(pos.count).toBeGreaterThan(0);

    geo.dispose();
  });

  it('creates kelp frond wavy blade procedural geometry', () => {
    const geo = createKelpFrondGeometry();
    expect(geo).toBeInstanceOf(THREE.BufferGeometry);

    const pos = geo.getAttribute('position');
    const col = geo.getAttribute('color');
    expect(pos).toBeDefined();
    expect(col).toBeDefined();
    expect(pos.count).toBeGreaterThan(0);

    geo.dispose();
  });

  it('creates plankton mote geometry with finite vertices', () => {
    const geo = createPlanktonMoteGeometry();
    expect(geo).toBeInstanceOf(THREE.BufferGeometry);

    const pos = geo.getAttribute('position');
    expect(pos).toBeDefined();
    expect(pos.count).toBeGreaterThan(0);

    geo.dispose();
  });

  it('disposes resources completely without throwing on null/undefined', () => {
    const geo1 = createStaghornCoralGeometry();
    const geo2 = createKelpFrondGeometry();
    const mat = new THREE.MeshStandardMaterial();

    expect(() => {
      disposeLivingCoralReefResources([geo1, geo2, mat, null, undefined]);
    }).not.toThrow();
  });
});
