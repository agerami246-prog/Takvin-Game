import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  DUNGEON_ARENA_AURA_LIMITS,
  createDungeonArenaAuraVisualDescriptor,
} from '../dungeonArenaAuraVisual';
import { computeDaoCombatVfxProfile } from '../daoCombatVfxEngine';
import {
  COMBAT_VFX_GROUND_AURA_NAME,
  buildDaoCombatVfxGroup,
  disposeDaoCombatVfxGroup,
  updateDaoCombatVfxGroup,
} from '../daoCombatVfx3DBuilder';
import { getDaoLawById } from '../threeThousandDaosEngine';

describe('dungeonArenaAuraVisual (Hotfix Phase 1 - Remove White Wireframe Cage & Enforce Flat Ground Aura)', () => {
  it('1. enforces wireframe: false, hasVerticalCage: false, depthWrite: false, and ground-level heightY <= 0.1 by default', () => {
    const desc = createDungeonArenaAuraVisualDescriptor();

    expect(desc.wireframe).toBe(false);
    expect(desc.hasVerticalCage).toBe(false);
    expect(desc.depthWrite).toBe(false);
    expect(desc.transparent).toBe(true);
    expect(desc.heightY).toBeGreaterThanOrEqual(DUNGEON_ARENA_AURA_LIMITS.MIN_HEIGHT_Y);
    expect(desc.heightY).toBeLessThanOrEqual(DUNGEON_ARENA_AURA_LIMITS.MAX_HEIGHT_Y);
    expect(desc.heightY).toBeLessThanOrEqual(0.1);
    expect(desc.opacity).toBeGreaterThanOrEqual(DUNGEON_ARENA_AURA_LIMITS.MIN_OPACITY);
    expect(desc.opacity).toBeLessThanOrEqual(DUNGEON_ARENA_AURA_LIMITS.MAX_OPACITY);
    expect(desc.outerRadius).toBeGreaterThan(desc.innerRadius);
    expect(desc.innerRadius).toBeGreaterThan(0);
  });

  it('2. strictly clamps extreme, NaN, Infinity, and invalid color inputs to safe flat ground-level bounds', () => {
    const clamped = createDungeonArenaAuraVisualDescriptor({
      arenaRadius: 999,
      heightY: 4.2,
      opacity: 0.95,
      colorHex: 'not-a-hex',
      segments: 500,
    });

    expect(clamped.wireframe).toBe(false);
    expect(clamped.hasVerticalCage).toBe(false);
    expect(clamped.depthWrite).toBe(false);
    expect(clamped.heightY).toBeLessThanOrEqual(0.06);
    expect(clamped.heightY).toBeLessThanOrEqual(0.1);
    expect(clamped.opacity).toBeLessThanOrEqual(0.28);
    expect(clamped.colorHex).toBe(DUNGEON_ARENA_AURA_LIMITS.DEFAULT_COLOR_HEX);
    expect(clamped.segments).toBeLessThanOrEqual(DUNGEON_ARENA_AURA_LIMITS.MAX_SEGMENTS);

    const nanGuarded = createDungeonArenaAuraVisualDescriptor({
      arenaRadius: Number.NaN,
      heightY: Number.POSITIVE_INFINITY,
      opacity: Number.NaN,
      segments: Number.NEGATIVE_INFINITY,
    });

    expect(nanGuarded.wireframe).toBe(false);
    expect(nanGuarded.hasVerticalCage).toBe(false);
    expect(Number.isFinite(nanGuarded.heightY)).toBe(true);
    expect(nanGuarded.heightY).toBeLessThanOrEqual(0.1);
    expect(Number.isFinite(nanGuarded.opacity)).toBe(true);
    expect(nanGuarded.opacity).toBeLessThanOrEqual(0.28);
  });

  it('3. builds zero wireframe meshes, zero LineSegments cage overlays, and zero vertical CylinderGeometry cages across all 12 Supreme Dao laws', () => {
    for (let lawId = 1; lawId <= 12; lawId += 1) {
      const law = getDaoLawById(lawId);
      const profile = computeDaoCombatVfxProfile({ heroAvatarLaw: law });
      const group = buildDaoCombatVfxGroup(profile, 4.5);

      let wireframeMaterialCount = 0;
      let lineSegmentsCount = 0;
      let cylinderCageCount = 0;

      group.traverse((obj) => {
        if (obj instanceof THREE.LineSegments) {
          lineSegmentsCount += 1;
        }
        if (obj instanceof THREE.Mesh) {
          if (obj.geometry.type === 'CylinderGeometry') {
            cylinderCageCount += 1;
          }
          const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of materials) {
            if (mat && 'wireframe' in mat && (mat as THREE.MeshBasicMaterial).wireframe === true) {
              wireframeMaterialCount += 1;
            }
          }
        }
      });

      expect(wireframeMaterialCount).toBe(0);
      expect(lineSegmentsCount).toBe(0);
      expect(cylinderCageCount).toBe(0);

      // Verify animation update and clean GPU disposal work without throwing
      const frame = updateDaoCombatVfxGroup(group, profile, 1.25);
      expect(Number.isFinite(frame.spinRad)).toBe(true);
      expect(() => disposeDaoCombatVfxGroup(group)).not.toThrow();
    }
  });

  it('4. replaces Time Stasis vertical wireframe cylinder with a clean, flat ground-level translucent aura ring', () => {
    const timeLaw = getDaoLawById(1);
    const profile = computeDaoCombatVfxProfile({ heroAvatarLaw: timeLaw });
    const group = buildDaoCombatVfxGroup(profile, 4.5);

    const groundAura = group.getObjectByName(COMBAT_VFX_GROUND_AURA_NAME);
    expect(groundAura).toBeInstanceOf(THREE.Mesh);

    const mesh = groundAura as THREE.Mesh;
    expect(mesh.geometry).toBeInstanceOf(THREE.RingGeometry);
    expect(mesh.position.y).toBeLessThanOrEqual(0.06);
    expect(mesh.position.y).toBeLessThanOrEqual(0.1);
    expect(Math.abs(mesh.rotation.x + Math.PI / 2)).toBeLessThan(0.001);

    const mat = mesh.material as THREE.MeshBasicMaterial;
    expect(mat.wireframe).toBe(false);
    expect(mat.depthWrite).toBe(false);
    expect(mat.transparent).toBe(true);
    expect(mat.opacity).toBeLessThanOrEqual(0.28);

    disposeDaoCombatVfxGroup(group);
  });
});
