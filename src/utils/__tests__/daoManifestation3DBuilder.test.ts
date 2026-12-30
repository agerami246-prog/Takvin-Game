import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  DAO_MANIFESTATIONS_ROOT_NAME,
  MAX_DAO_PARTICLES_PER_LAW,
  buildDaoManifestationGroup,
  disposeDaoManifestationGroup,
  updateDaoManifestationGroup,
} from '../daoManifestation3DBuilder';
import { getDaoLawById } from '../threeThousandDaosEngine';

describe('daoManifestation3DBuilder', () => {
  it('1. builds all 12 Supreme Law primary geometries cleanly with bounded particle clouds and animation metadata', () => {
    for (let id = 1; id <= 12; id += 1) {
      const law = getDaoLawById(id);
      const root = buildDaoManifestationGroup([law], 10);

      expect(root.name).toBe(DAO_MANIFESTATIONS_ROOT_NAME);
      expect(root.children).toHaveLength(1);

      const lawGroup = root.children[0];
      expect(lawGroup.name).toBe(`dao_law_${law.id}_${law.visualDna.primaryGeometry}`);
      expect(lawGroup.rotation.x).toBeCloseTo(
        THREE.MathUtils.degToRad(law.visualDna.orbitalTiltDeg),
        5,
      );
      expect(lawGroup.userData.orbitSpeed).toBe(law.visualDna.orbitSpeed);
      expect(lawGroup.userData.timeScaleEffect).toBe(law.visualDna.timeScaleEffect);
      expect(lawGroup.userData.pulseFrequency).toBe(law.visualDna.pulseFrequency);
      expect(lawGroup.userData.baseScale).toBe(1);

      let meshOrLineCount = 0;
      let pointsCount = 0;
      lawGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
          meshOrLineCount += 1;
        }
        if (obj instanceof THREE.Points) {
          pointsCount += 1;
          const posAttr = obj.geometry.getAttribute('position');
          expect(posAttr.count).toBeGreaterThanOrEqual(16);
          expect(posAttr.count).toBeLessThanOrEqual(MAX_DAO_PARTICLES_PER_LAW);
        }
      });

      expect(meshOrLineCount).toBeGreaterThanOrEqual(3);
      expect(pointsCount).toBe(1);

      disposeDaoManifestationGroup(root);
    }
  });

  it('2. attaches secondary orbital accents for procedural laws (13..3000) and caps active laws at 3', () => {
    const laws = [
      getDaoLawById(13),
      getDaoLawById(300),
      getDaoLawById(1777),
      getDaoLawById(3000),
    ];
    const root = buildDaoManifestationGroup(laws, 420);

    // Enforces MAX_ACTIVE_PLANET_LAWS = 3
    expect(root.children).toHaveLength(3);

    for (let i = 0; i < 3; i += 1) {
      const law = laws[i];
      const lawGroup = root.children[i];
      const hasSecondaryAccent = lawGroup.children.some(
        (child) => child.name === `secondary_accent_${law.visualDna.secondaryGeometry}`,
      );
      expect(hasSecondaryAccent).toBe(true);
    }

    disposeDaoManifestationGroup(root);
  });

  it('3. animates orbital cadence scaled by timeScaleEffect, clock hands, and scale pulsing', () => {
    const timeLaw = getDaoLawById(1); // Time: timeScaleEffect 0.45, orbitSpeed 0.75
    const chaosLaw = getDaoLawById(12); // Chaos: timeScaleEffect 1.75, orbitSpeed 2.4
    const root = buildDaoManifestationGroup([timeLaw, chaosLaw], 10);

    const timeGroup = root.children[0];
    const chaosGroup = root.children[1];

    updateDaoManifestationGroup(root, 1.5, 0.05);

    expect(timeGroup.rotation.y).toBeGreaterThan(0);
    expect(chaosGroup.rotation.y).toBeGreaterThan(timeGroup.rotation.y);
    expect(Number.isFinite(timeGroup.scale.x)).toBe(true);
    expect(timeGroup.scale.x).toBeGreaterThan(0.95);
    expect(timeGroup.scale.x).toBeLessThan(1.05);

    // Verify clockwork hands rotated inside Law #1
    const primaryGeoGroup = timeGroup.children[0];
    const hourHand = primaryGeoGroup.children.find((c) => c.userData.animRole === 'clock_hour');
    const minuteHand = primaryGeoGroup.children.find((c) => c.userData.animRole === 'clock_minute');
    expect(hourHand).toBeDefined();
    expect(minuteHand).toBeDefined();
    expect(hourHand!.rotation.y).not.toBe(0);
    expect(Math.abs(minuteHand!.rotation.y)).toBeGreaterThan(Math.abs(hourHand!.rotation.y));

    disposeDaoManifestationGroup(root);
  });

  it('4. cleanly disposes all unique geometries and materials with zero leaks', () => {
    const root = buildDaoManifestationGroup([getDaoLawById(1), getDaoLawById(6), getDaoLawById(1777)], 20);
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();

    root.traverse((obj) => {
      const renderable = obj as THREE.Object3D & {
        geometry?: THREE.BufferGeometry;
        material?: THREE.Material | THREE.Material[];
      };
      if (renderable.geometry) geometries.add(renderable.geometry);
      if (renderable.material) {
        if (Array.isArray(renderable.material)) {
          renderable.material.forEach((m) => materials.add(m));
        } else {
          materials.add(renderable.material);
        }
      }
    });

    const geoSpies = Array.from(geometries).map((g) => vi.spyOn(g, 'dispose'));
    const matSpies = Array.from(materials).map((m) => vi.spyOn(m, 'dispose'));

    expect(geoSpies.length).toBeGreaterThan(10);
    expect(matSpies.length).toBeGreaterThan(5);

    disposeDaoManifestationGroup(root);

    geoSpies.forEach((spy) => expect(spy).toHaveBeenCalledTimes(1));
    matSpies.forEach((spy) => expect(spy).toHaveBeenCalledTimes(1));
  });
});
