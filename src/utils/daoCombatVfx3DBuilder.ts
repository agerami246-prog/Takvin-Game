import * as THREE from 'three';
import {
  evaluateCombatVfxFrame,
  type CombatVfxFrameState,
  type DaoCombatVfxArchetype,
  type DaoCombatVfxProfile,
} from './daoCombatVfxEngine';
import { createDungeonArenaAuraVisualDescriptor } from './dungeonArenaAuraVisual';

export const DAO_COMBAT_VFX_ROOT_NAME = 'dao_combat_vfx_root';
export const COMBAT_VFX_SHOCKWAVE_NAME = 'combat_vfx_shockwave';
export const COMBAT_VFX_SWEEP_RIG_NAME = 'combat_vfx_sweep_rig';
export const COMBAT_VFX_SPIN_RIG_NAME = 'combat_vfx_spin_rig';
export const COMBAT_VFX_SECONDARY_RING_NAME = 'combat_vfx_secondary_ring';
export const COMBAT_VFX_GROUND_AURA_NAME = 'combat_vfx_ground_aura';

interface CombatVfxRootUserData {
  effectiveRadius: number;
  baseY: number;
}

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, value));
}

function deterministicUnit(seed: number, salt: number): number {
  let x = (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 17, 0xc2b2ae35)) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b) >>> 0;
  x ^= x >>> 16;
  return (x >>> 0) / 0xffffffff;
}

function createGlowStandardMaterial(
  colorHex: string,
  emissiveHex: string,
  emissiveIntensity: number,
  options?: {
    opacity?: number;
    transparent?: boolean;
    roughness?: number;
    metalness?: number;
    side?: THREE.Side;
    additive?: boolean;
  },
): THREE.MeshStandardMaterial {
  const transparent =
    options?.transparent ?? (options?.opacity !== undefined && options.opacity < 1);
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex),
    emissive: new THREE.Color(emissiveHex),
    emissiveIntensity: clampFinite(emissiveIntensity, 0.4, 3.0, 1.5),
    roughness: options?.roughness ?? 0.25,
    metalness: options?.metalness ?? 0.7,
    transparent,
    opacity: options?.opacity ?? 1,
    wireframe: false,
    side: options?.side ?? THREE.DoubleSide,
    blending: options?.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    depthWrite: options?.additive ? false : !transparent,
    fog: false,
  });
}

function createAdditiveBasicMaterial(
  colorHex: string,
  opacity: number,
): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(colorHex),
    transparent: true,
    opacity: clampFinite(opacity, 0.08, 1, 0.7),
    wireframe: false,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
}

function createFlatGroundAuraRing(
  arenaRadius: number,
  colorHex: string,
  options?: {
    opacity?: number;
    heightY?: number;
    innerRadiusRatio?: number;
    outerRadiusRatio?: number;
    name?: string;
    offsetX?: number;
  },
): THREE.Mesh {
  const descriptor = createDungeonArenaAuraVisualDescriptor({
    arenaRadius,
    colorHex,
    opacity: options?.opacity ?? 0.22,
    heightY: options?.heightY ?? 0.04,
    innerRadiusRatio: options?.innerRadiusRatio,
    outerRadiusRatio: options?.outerRadiusRatio,
  });

  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(descriptor.colorHex),
    transparent: descriptor.transparent,
    opacity: descriptor.opacity,
    wireframe: descriptor.wireframe,
    blending: THREE.AdditiveBlending,
    depthWrite: descriptor.depthWrite,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    fog: false,
  });

  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(descriptor.innerRadius, descriptor.outerRadius, descriptor.segments),
    mat,
  );
  mesh.name = options?.name ?? COMBAT_VFX_GROUND_AURA_NAME;
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(options?.offsetX ?? 0, descriptor.heightY, 0);
  return mesh;
}

function createLineGlowMaterial(colorHex: string, opacity = 0.9): THREE.LineBasicMaterial {
  return new THREE.LineBasicMaterial({
    color: new THREE.Color(colorHex),
    transparent: true,
    opacity: clampFinite(opacity, 0.1, 1, 0.88),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
}

function buildTimeStasisCage(profile: DaoCombatVfxProfile, r: number): THREE.Group {
  const group = new THREE.Group();
  const spinRig = new THREE.Group();
  spinRig.name = COMBAT_VFX_SPIN_RIG_NAME;

  const ringMat = createGlowStandardMaterial(
    profile.secondaryHex,
    profile.primaryHex,
    profile.intensity * 0.95,
    { metalness: 0.78, roughness: 0.24, opacity: 0.26, transparent: true, additive: true },
  );

  // Clean, subtle flat ground-level translucent aura ring (no vertical wireframe cage walls)
  const groundAuraRing = createFlatGroundAuraRing(r, profile.secondaryHex, {
    opacity: 0.22,
    heightY: 0.04,
    innerRadiusRatio: 0.54,
    outerRadiusRatio: 0.68,
    name: COMBAT_VFX_GROUND_AURA_NAME,
    offsetX: r * 0.12,
  });
  spinRig.add(groundAuraRing);

  // Subtle low-profile ground clockwork bezel ring
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(r * 0.7, r * 0.012, 8, 36), ringMat);
  outerRing.rotation.x = Math.PI / 2;
  outerRing.position.set(r * 0.12, 0.045, 0);
  spinRig.add(outerRing);

  const spokeCount = Math.max(4, Math.min(12, profile.elementCount));
  const spokeGeo = new THREE.BoxGeometry(r * 0.022, 0.01, r * 0.18);
  for (let i = 0; i < spokeCount; i += 1) {
    const angle = (i / spokeCount) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeo, ringMat);
    spoke.position.set(
      r * 0.12 + Math.cos(angle) * r * 0.61,
      0.048,
      Math.sin(angle) * r * 0.61,
    );
    spoke.rotation.y = -angle;
    spinRig.add(spoke);
  }

  const shockwave = createFlatGroundAuraRing(r, profile.primaryHex, {
    opacity: 0.24,
    heightY: 0.032,
    innerRadiusRatio: 0.34,
    outerRadiusRatio: 0.43,
    name: COMBAT_VFX_SHOCKWAVE_NAME,
    offsetX: r * 0.12,
  });

  group.add(spinRig, shockwave);
  return group;
}

function buildSpaceRiftSlash(profile: DaoCombatVfxProfile, r: number): THREE.Group {
  const group = new THREE.Group();
  const sweepRig = new THREE.Group();
  sweepRig.name = COMBAT_VFX_SWEEP_RIG_NAME;

  const bladeMat = createAdditiveBasicMaterial(profile.primaryHex, 0.52);

  const count = Math.max(3, Math.min(8, profile.elementCount));
  const bladeGeo = new THREE.ConeGeometry(r * 0.05, r * 0.92, 4);
  for (let i = 0; i < count; i += 1) {
    const t = i / Math.max(1, count - 1) - 0.5;
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.position.set(t * r * 0.65, r * 0.24 + Math.abs(t) * 0.16, t * r * 0.5);
    blade.rotation.set(0.45, t * 0.8, Math.PI / 3);
    sweepRig.add(blade);
  }

  const spinRig = new THREE.Group();
  spinRig.name = COMBAT_VFX_SPIN_RIG_NAME;
  const riftGroundRing = createFlatGroundAuraRing(r, profile.secondaryHex, {
    opacity: 0.24,
    heightY: 0.04,
    innerRadiusRatio: 0.44,
    outerRadiusRatio: 0.58,
    name: COMBAT_VFX_GROUND_AURA_NAME,
    offsetX: r * 0.14,
  });
  spinRig.add(riftGroundRing);

  group.add(sweepRig, spinRig);
  return group;
}

function buildLifeBloomSanctuary(profile: DaoCombatVfxProfile, r: number): THREE.Group {
  const group = new THREE.Group();
  const spinRig = new THREE.Group();
  spinRig.name = COMBAT_VFX_SPIN_RIG_NAME;

  const petalMat = createGlowStandardMaterial(
    profile.primaryHex,
    profile.secondaryHex,
    profile.intensity,
    { transparent: true, opacity: 0.72 },
  );

  // Subtle flat ground sanctuary aura ring (replaces obstructing wireframe dome)
  const sanctuaryGroundRing = createFlatGroundAuraRing(r, profile.primaryHex, {
    opacity: 0.24,
    heightY: 0.04,
    innerRadiusRatio: 0.56,
    outerRadiusRatio: 0.72,
    name: COMBAT_VFX_SHOCKWAVE_NAME,
  });

  const petalCount = Math.max(4, Math.min(12, profile.elementCount));
  const petalGeo = new THREE.OctahedronGeometry(r * 0.08, 0);
  for (let i = 0; i < petalCount; i += 1) {
    const angle = (i / petalCount) * Math.PI * 2;
    const petal = new THREE.Mesh(petalGeo, petalMat);
    petal.scale.set(0.7, 1.4, 0.7);
    petal.position.set(Math.cos(angle) * r * 0.72, r * 0.18, Math.sin(angle) * r * 0.72);
    spinRig.add(petal);
  }

  group.add(sanctuaryGroundRing, spinRig);
  return group;
}

function buildDeathEclipseScythe(profile: DaoCombatVfxProfile, r: number): THREE.Group {
  const group = new THREE.Group();
  const sweepRig = new THREE.Group();
  sweepRig.name = COMBAT_VFX_SWEEP_RIG_NAME;

  const scytheMat = createGlowStandardMaterial(
    profile.primaryHex,
    profile.secondaryHex,
    profile.intensity * 1.1,
    { transparent: true, opacity: 0.85 },
  );

  // Sweeping dark-violet crescent scythe arc
  const crescentArc = new THREE.Mesh(
    new THREE.TorusGeometry(r * 0.65, r * 0.045, 8, 28, Math.PI * 1.15),
    scytheMat,
  );
  crescentArc.rotation.x = Math.PI / 2.3;
  crescentArc.position.set(r * 0.15, r * 0.32, 0);
  sweepRig.add(crescentArc);

  // Eclipse shadow ground ring
  const shadowRing = new THREE.Mesh(
    new THREE.RingGeometry(r * 0.48, r * 0.68, 32),
    createAdditiveBasicMaterial(profile.secondaryHex, 0.58),
  );
  shadowRing.name = COMBAT_VFX_SHOCKWAVE_NAME;
  shadowRing.rotation.x = -Math.PI / 2;
  shadowRing.position.set(r * 0.18, 0.04, 0);

  group.add(sweepRig, shadowRing);
  return group;
}

function buildFlameMeteorPillar(profile: DaoCombatVfxProfile, r: number): THREE.Group {
  const group = new THREE.Group();

  const pillarMat = createAdditiveBasicMaterial(profile.primaryHex, 0.68);
  const coreMat = createAdditiveBasicMaterial(profile.secondaryHex, 0.82);

  // Descending molten pillar cone
  const pillar = new THREE.Mesh(
    new THREE.ConeGeometry(r * 0.36, r * 1.35, 14, 1, true),
    pillarMat,
  );
  pillar.name = COMBAT_VFX_SPIN_RIG_NAME;
  pillar.position.set(r * 0.24, r * 0.68, 0);
  group.add(pillar);

  // Ground impact magma shockwave ring
  const magmaRing = new THREE.Mesh(
    new THREE.RingGeometry(r * 0.25, r * 0.52, 28),
    coreMat,
  );
  magmaRing.name = COMBAT_VFX_SHOCKWAVE_NAME;
  magmaRing.rotation.x = -Math.PI / 2;
  magmaRing.position.set(r * 0.24, 0.045, 0);
  group.add(magmaRing);

  return group;
}

function buildLightningChainBolt(profile: DaoCombatVfxProfile, r: number): THREE.Group {
  const group = new THREE.Group();
  const spinRig = new THREE.Group();
  spinRig.name = COMBAT_VFX_SPIN_RIG_NAME;

  const lineMat = createLineGlowMaterial(profile.secondaryHex, 0.95);
  const boltCount = Math.max(3, Math.min(8, profile.elementCount));
  const seed = profile.lawId ?? 6;

  for (let b = 0; b < boltCount; b += 1) {
    const angle = (b / boltCount) * Math.PI * 2;
    const targetX = r * 0.2 + Math.cos(angle) * r * 0.55;
    const targetZ = Math.sin(angle) * r * 0.55;
    const points: THREE.Vector3[] = [];
    const steps = 6;
    for (let s = 0; s <= steps; s += 1) {
      const frac = s / steps;
      const jitterX =
        s === 0 || s === steps
          ? 0
          : (deterministicUnit(seed, b * 19 + s * 7) - 0.5) * r * 0.24;
      const jitterZ =
        s === 0 || s === steps
          ? 0
          : (deterministicUnit(seed, b * 31 + s * 11) - 0.5) * r * 0.24;
      points.push(
        new THREE.Vector3(
          targetX * frac + jitterX,
          r * 1.25 * (1 - frac) + 0.05,
          targetZ * frac + jitterZ,
        ),
      );
    }
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    spinRig.add(new THREE.Line(geo, lineMat));
  }

  const shockRing = new THREE.Mesh(
    new THREE.RingGeometry(r * 0.3, r * 0.42, 24),
    createAdditiveBasicMaterial(profile.primaryHex, 0.65),
  );
  shockRing.name = COMBAT_VFX_SHOCKWAVE_NAME;
  shockRing.rotation.x = -Math.PI / 2;
  shockRing.position.set(r * 0.2, 0.04, 0);

  group.add(spinRig, shockRing);
  return group;
}

function buildGravityWellPull(profile: DaoCombatVfxProfile, r: number): THREE.Group {
  const group = new THREE.Group();
  const spinRig = new THREE.Group();
  spinRig.name = COMBAT_VFX_SPIN_RIG_NAME;

  const ringMat = createAdditiveBasicMaterial(profile.primaryHex, 0.72);
  const shardMat = createGlowStandardMaterial(
    profile.secondaryHex,
    profile.primaryHex,
    profile.intensity,
    { roughness: 0.4, metalness: 0.6 },
  );

  for (let i = 0; i < 3; i += 1) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(r * (0.32 + i * 0.22), r * 0.018, 8, 32),
      ringMat,
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(r * 0.22, 0.06 + i * 0.08, 0);
    if (i === 0) ring.name = COMBAT_VFX_SHOCKWAVE_NAME;
    spinRig.add(ring);
  }

  const shardCount = Math.max(4, Math.min(10, profile.elementCount));
  const shardGeo = new THREE.DodecahedronGeometry(r * 0.075, 0);
  for (let i = 0; i < shardCount; i += 1) {
    const angle = (i / shardCount) * Math.PI * 2;
    const shard = new THREE.Mesh(shardGeo, shardMat);
    shard.position.set(
      r * 0.22 + Math.cos(angle) * r * 0.58,
      r * 0.24 + (i % 3) * 0.14,
      Math.sin(angle) * r * 0.58,
    );
    spinRig.add(shard);
  }

  group.add(spinRig);
  return group;
}

function buildSwordQiBarrage(profile: DaoCombatVfxProfile, r: number): THREE.Group {
  const group = new THREE.Group();
  const sweepRig = new THREE.Group();
  sweepRig.name = COMBAT_VFX_SWEEP_RIG_NAME;

  const bladeMat = createGlowStandardMaterial(
    profile.primaryHex,
    profile.secondaryHex,
    profile.intensity * 1.2,
    { metalness: 0.92, roughness: 0.12, transparent: true, opacity: 0.9 },
  );

  const count = Math.max(3, Math.min(12, profile.elementCount));
  const swordGeo = new THREE.ConeGeometry(r * 0.045, r * 0.92, 4);
  for (let i = 0; i < count; i += 1) {
    const t = i / Math.max(1, count - 1) - 0.5;
    const beam = new THREE.Mesh(swordGeo, bladeMat);
    beam.position.set(0, r * 0.35 + Math.abs(t) * 0.25, t * r * 0.95);
    beam.rotation.z = -Math.PI / 2.35;
    sweepRig.add(beam);
  }

  group.add(sweepRig);
  return group;
}

function buildFateSealChains(profile: DaoCombatVfxProfile, r: number): THREE.Group {
  const group = new THREE.Group();
  const spinRig = new THREE.Group();
  spinRig.name = COMBAT_VFX_SPIN_RIG_NAME;

  const lineMat = createLineGlowMaterial(profile.primaryHex, 0.92);
  const chainCount = Math.max(3, Math.min(8, profile.elementCount));

  for (let i = 0; i < chainCount; i += 1) {
    const angle = (i / chainCount) * Math.PI;
    const p1 = new THREE.Vector3(
      Math.cos(angle) * r * 0.85,
      r * 0.45,
      Math.sin(angle) * r * 0.85,
    );
    const p2 = new THREE.Vector3(0, 0.08, 0);
    const p3 = new THREE.Vector3(
      -Math.cos(angle) * r * 0.85,
      r * 0.45,
      -Math.sin(angle) * r * 0.85,
    );
    const geo = new THREE.BufferGeometry().setFromPoints([p1, p2, p3]);
    spinRig.add(new THREE.Line(geo, lineMat));
  }

  const sealWheel = new THREE.Mesh(
    new THREE.RingGeometry(r * 0.42, r * 0.52, 32),
    createAdditiveBasicMaterial(profile.secondaryHex, 0.68),
  );
  sealWheel.name = COMBAT_VFX_SHOCKWAVE_NAME;
  sealWheel.rotation.x = -Math.PI / 2;
  sealWheel.position.set(0, 0.04, 0);

  group.add(spinRig, sealWheel);
  return group;
}

function buildKarmaBalanceWave(profile: DaoCombatVfxProfile, r: number): THREE.Group {
  const group = new THREE.Group();
  const spinRig = new THREE.Group();
  spinRig.name = COMBAT_VFX_SPIN_RIG_NAME;

  const yinRing = new THREE.Mesh(
    new THREE.TorusGeometry(r * 0.62, r * 0.028, 8, 36, Math.PI),
    createAdditiveBasicMaterial(profile.primaryHex, 0.82),
  );
  yinRing.rotation.x = Math.PI / 2;
  yinRing.position.set(0, 0.08, 0);

  const yangRing = new THREE.Mesh(
    new THREE.TorusGeometry(r * 0.62, r * 0.028, 8, 36, Math.PI),
    createAdditiveBasicMaterial(profile.secondaryHex, 0.82),
  );
  yangRing.rotation.x = Math.PI / 2;
  yangRing.rotation.z = Math.PI;
  yangRing.position.set(0, 0.08, 0);

  spinRig.add(yinRing, yangRing);

  const waveRing = new THREE.Mesh(
    new THREE.RingGeometry(r * 0.32, r * 0.45, 32),
    createAdditiveBasicMaterial(profile.primaryHex, 0.55),
  );
  waveRing.name = COMBAT_VFX_SHOCKWAVE_NAME;
  waveRing.rotation.x = -Math.PI / 2;
  waveRing.position.set(0, 0.04, 0);

  group.add(spinRig, waveRing);
  return group;
}

function buildSoulLotusNova(profile: DaoCombatVfxProfile, r: number): THREE.Group {
  const group = new THREE.Group();
  const spinRig = new THREE.Group();
  spinRig.name = COMBAT_VFX_SPIN_RIG_NAME;

  const petalMat = createGlowStandardMaterial(
    profile.primaryHex,
    profile.secondaryHex,
    profile.intensity,
    { transparent: true, opacity: 0.78, side: THREE.DoubleSide },
  );

  const count = Math.max(4, Math.min(12, profile.elementCount));
  const petalGeo = new THREE.ConeGeometry(r * 0.14, r * 0.52, 4);
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2;
    const petal = new THREE.Mesh(petalGeo, petalMat);
    petal.position.set(Math.cos(angle) * r * 0.48, 0.16, Math.sin(angle) * r * 0.48);
    petal.rotation.y = -angle;
    petal.rotation.z = 0.65;
    spinRig.add(petal);
  }

  const novaRing = new THREE.Mesh(
    new THREE.RingGeometry(r * 0.35, r * 0.48, 32),
    createAdditiveBasicMaterial(profile.secondaryHex, 0.6),
  );
  novaRing.name = COMBAT_VFX_SHOCKWAVE_NAME;
  novaRing.rotation.x = -Math.PI / 2;
  novaRing.position.set(0, 0.04, 0);

  group.add(spinRig, novaRing);
  return group;
}

function buildChaosVoidCollapse(profile: DaoCombatVfxProfile, r: number): THREE.Group {
  const group = new THREE.Group();
  const spinRig = new THREE.Group();
  spinRig.name = COMBAT_VFX_SPIN_RIG_NAME;

  const coreMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#090314'),
    emissive: new THREE.Color(profile.secondaryHex),
    emissiveIntensity: 0.9,
    roughness: 0.12,
    metalness: 0.95,
  });

  const singularity = new THREE.Mesh(new THREE.SphereGeometry(r * 0.24, 16, 12), coreMat);
  singularity.position.set(r * 0.2, r * 0.42, 0);
  spinRig.add(singularity);

  const ringA = new THREE.Mesh(
    new THREE.TorusGeometry(r * 0.52, r * 0.03, 8, 36),
    createAdditiveBasicMaterial(profile.primaryHex, 0.85),
  );
  ringA.position.set(r * 0.2, r * 0.42, 0);
  ringA.rotation.x = 0.65;

  const ringB = new THREE.Mesh(
    new THREE.TorusGeometry(r * 0.42, r * 0.022, 8, 32),
    createAdditiveBasicMaterial(profile.secondaryHex, 0.78),
  );
  ringB.name = COMBAT_VFX_SHOCKWAVE_NAME;
  ringB.position.set(r * 0.2, r * 0.42, 0);
  ringB.rotation.y = 0.75;

  spinRig.add(ringA, ringB);
  group.add(spinRig);
  return group;
}

function buildArchetypeVfx(
  archetype: DaoCombatVfxArchetype,
  profile: DaoCombatVfxProfile,
  effectiveRadius: number,
): THREE.Group {
  switch (archetype) {
    case 'time_stasis_cage':
      return buildTimeStasisCage(profile, effectiveRadius);
    case 'space_rift_slash':
      return buildSpaceRiftSlash(profile, effectiveRadius);
    case 'life_bloom_sanctuary':
      return buildLifeBloomSanctuary(profile, effectiveRadius);
    case 'death_eclipse_scythe':
      return buildDeathEclipseScythe(profile, effectiveRadius);
    case 'flame_meteor_pillar':
      return buildFlameMeteorPillar(profile, effectiveRadius);
    case 'lightning_chain_bolt':
      return buildLightningChainBolt(profile, effectiveRadius);
    case 'gravity_well_pull':
      return buildGravityWellPull(profile, effectiveRadius);
    case 'sword_qi_barrage':
      return buildSwordQiBarrage(profile, effectiveRadius);
    case 'fate_seal_chains':
      return buildFateSealChains(profile, effectiveRadius);
    case 'karma_balance_wave':
      return buildKarmaBalanceWave(profile, effectiveRadius);
    case 'soul_lotus_nova':
      return buildSoulLotusNova(profile, effectiveRadius);
    case 'chaos_void_collapse':
      return buildChaosVoidCollapse(profile, effectiveRadius);
  }
}

/**
 * Builds the 3D Dao Combat VFX group (`dao_combat_vfx_root`) for the battle arena.
 */
export function buildDaoCombatVfxGroup(
  profile: DaoCombatVfxProfile | null | undefined,
  arenaRadius = 3.2,
): THREE.Group {
  const root = new THREE.Group();
  root.name = DAO_COMBAT_VFX_ROOT_NAME;

  if (!profile || !profile.active || !profile.vfxArchetype) {
    return root;
  }

  const safeArenaRadius = clampFinite(arenaRadius, 0.8, 50, 3.2);
  const safeScale = clampFinite(profile.arenaRadiusScale, 0.8, 1.6, 1.0);
  const effectiveRadius = safeArenaRadius * safeScale;

  root.userData = {
    effectiveRadius,
    baseY: 0,
  } satisfies CombatVfxRootUserData;

  const primaryVfx = buildArchetypeVfx(profile.vfxArchetype, profile, effectiveRadius);
  root.add(primaryVfx);

  // Subtle secondary resonance ground ring for procedural hybrid laws (13..3000)
  if (
    (profile.lawId ?? 0) > 12 &&
    profile.secondaryPillar &&
    profile.secondaryPillar !== profile.primaryPillar
  ) {
    const secondaryRing = createFlatGroundAuraRing(effectiveRadius, profile.secondaryHex, {
      opacity: 0.24,
      heightY: 0.03,
      innerRadiusRatio: 0.76,
      outerRadiusRatio: 0.84,
      name: COMBAT_VFX_SECONDARY_RING_NAME,
    });
    root.add(secondaryRing);
  }

  return root;
}

/**
 * Updates the 3D Dao Combat VFX group in-place and returns the evaluated CombatVfxFrameState
 * so the 3D battle loop can directly apply `enemySlowMultiplier` to enemy cadence.
 */
export function updateDaoCombatVfxGroup(
  group: THREE.Group | null | undefined,
  profile: DaoCombatVfxProfile | null | undefined,
  elapsedSeconds: number,
): CombatVfxFrameState {
  const frame = evaluateCombatVfxFrame(profile, elapsedSeconds);
  if (!group || !profile || !profile.active || group.children.length === 0) {
    return frame;
  }

  const meta = group.userData as Partial<CombatVfxRootUserData> | undefined;
  const effectiveRadius =
    typeof meta?.effectiveRadius === 'number' && Number.isFinite(meta.effectiveRadius)
      ? meta.effectiveRadius
      : 3.2;

  const spinRig = group.getObjectByName(COMBAT_VFX_SPIN_RIG_NAME);
  if (spinRig) {
    spinRig.rotation.y = frame.spinRad;
  }

  const sweepRig = group.getObjectByName(COMBAT_VFX_SWEEP_RIG_NAME);
  if (sweepRig) {
    sweepRig.position.x = frame.slashTravelOffset * effectiveRadius * 0.45;
  }

  const shockwave = group.getObjectByName(COMBAT_VFX_SHOCKWAVE_NAME);
  if (shockwave) {
    const isContracting =
      profile.vfxArchetype === 'gravity_well_pull' ||
      profile.vfxArchetype === 'chaos_void_collapse';
    const scale = isContracting ? 2.0 - frame.shockwaveScale : frame.shockwaveScale;
    shockwave.scale.setScalar(Math.max(0.15, scale));
  }

  const secondaryRing = group.getObjectByName(COMBAT_VFX_SECONDARY_RING_NAME);
  if (secondaryRing) {
    secondaryRing.rotation.z = -frame.spinRad * 0.65;
  }

  return frame;
}

/**
 * Cleanly disposes all geometries and materials inside a Dao Combat VFX group.
 */
export function disposeDaoCombatVfxGroup(group: THREE.Group | null | undefined): void {
  if (!group) return;

  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  group.traverse((obj) => {
    const renderable = obj as THREE.Object3D & {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };

    if (renderable.geometry && typeof renderable.geometry.dispose === 'function') {
      geometries.add(renderable.geometry);
    }

    if (renderable.material) {
      if (Array.isArray(renderable.material)) {
        for (let i = 0; i < renderable.material.length; i += 1) {
          const mat = renderable.material[i];
          if (mat && typeof mat.dispose === 'function') {
            materials.add(mat);
          }
        }
      } else if (typeof renderable.material.dispose === 'function') {
        materials.add(renderable.material);
      }
    }
  });

  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
}
