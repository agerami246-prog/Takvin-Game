import * as THREE from 'three';
import {
  MAX_ACTIVE_PLANET_LAWS,
  type DaoGeometryArchetype,
  type DaoLawDefinition,
} from './threeThousandDaosEngine';

export const DAO_MANIFESTATIONS_ROOT_NAME = 'dao_manifestations_root';
export const MAX_DAO_PARTICLES_PER_LAW = 64;

interface DaoLawAnimationUserData {
  lawId: number;
  primaryGeometry: DaoGeometryArchetype;
  secondaryGeometry: DaoGeometryArchetype;
  orbitSpeed: number;
  timeScaleEffect: number;
  pulseFrequency: number;
  baseScale: number;
  phaseOffset: number;
}

type DaoChildAnimRole =
  | 'counter_ring'
  | 'clock_hour'
  | 'clock_minute'
  | 'particle_cloud'
  | 'secondary_accent'
  | 'orbit_spinner';

interface DaoChildAnimUserData {
  animRole: DaoChildAnimRole;
  spinFactor?: number;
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

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, value));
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
    wireframe?: boolean;
    side?: THREE.Side;
    additive?: boolean;
  },
): THREE.MeshStandardMaterial {
  const transparent = options?.transparent ?? (options?.opacity !== undefined && options.opacity < 1);
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex),
    emissive: new THREE.Color(emissiveHex),
    emissiveIntensity: clampFinite(emissiveIntensity, 0.3, 3.0, 1.4),
    roughness: options?.roughness ?? 0.28,
    metalness: options?.metalness ?? 0.55,
    transparent,
    opacity: options?.opacity ?? 1,
    wireframe: options?.wireframe ?? false,
    side: options?.side ?? THREE.FrontSide,
    blending: options?.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    depthWrite: options?.additive ? false : !transparent,
    fog: false,
  });
}

function createAdditiveBasicMaterial(
  colorHex: string,
  opacity: number,
  wireframe = false,
): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(colorHex),
    transparent: true,
    opacity: clampFinite(opacity, 0.08, 1, 0.72),
    wireframe,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
}

function createLineGlowMaterial(colorHex: string, opacity = 0.85): THREE.LineBasicMaterial {
  return new THREE.LineBasicMaterial({
    color: new THREE.Color(colorHex),
    transparent: true,
    opacity: clampFinite(opacity, 0.1, 1, 0.85),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
}

function buildClockworkRings(
  law: DaoLawDefinition,
  orbitRadius: number,
): THREE.Group {
  const { visualDna: dna } = law;
  const container = new THREE.Group();
  container.name = 'geo_clockwork_rings';

  const ringCount = Math.max(2, Math.min(5, Math.round(dna.ringCount)));
  const primaryMat = createGlowStandardMaterial(
    dna.primaryHex,
    dna.primaryHex,
    dna.emissiveIntensity * 0.85,
    { roughness: 0.2, metalness: 0.85, transparent: true, opacity: 0.92 },
  );
  const secondaryMat = createGlowStandardMaterial(
    dna.secondaryHex,
    dna.secondaryHex,
    dna.emissiveIntensity * 0.9,
    { roughness: 0.18, metalness: 0.88 },
  );
  const haloMat = createAdditiveBasicMaterial(dna.primaryHex, 0.42);

  // Concentric horizontal clockwork rings
  for (let i = 0; i < ringCount; i += 1) {
    const r = orbitRadius * (0.78 + (i / Math.max(1, ringCount - 1)) * 0.3);
    const tube = orbitRadius * (i === ringCount - 1 ? 0.016 : 0.01);
    const torusGeo = new THREE.TorusGeometry(r, tube, 8, 48);
    const ringMesh = new THREE.Mesh(torusGeo, i % 2 === 0 ? primaryMat : secondaryMat);
    ringMesh.rotation.x = Math.PI / 2;

    if (i % 2 === 1) {
      const counterWrap = new THREE.Group();
      counterWrap.userData = {
        animRole: 'counter_ring',
        spinFactor: -0.7 - i * 0.18,
      } satisfies DaoChildAnimUserData;
      counterWrap.add(ringMesh);
      container.add(counterWrap);
    } else {
      container.add(ringMesh);
    }
  }

  // Soft outer chronos halo
  const haloRing = new THREE.Mesh(
    new THREE.TorusGeometry(orbitRadius * 1.09, orbitRadius * 0.007, 6, 48),
    haloMat,
  );
  haloRing.rotation.x = Math.PI / 2;
  container.add(haloRing);

  // Radial clock-tick markers
  const tickCount = Math.max(8, Math.min(12, Math.round(dna.symmetryOrder)));
  const majorTickGeo = new THREE.BoxGeometry(
    orbitRadius * 0.022,
    orbitRadius * 0.014,
    orbitRadius * 0.09,
  );
  const minorTickGeo = new THREE.BoxGeometry(
    orbitRadius * 0.014,
    orbitRadius * 0.01,
    orbitRadius * 0.055,
  );
  for (let i = 0; i < tickCount; i += 1) {
    const angle = (i / tickCount) * Math.PI * 2;
    const isMajor = i % 3 === 0;
    const tick = new THREE.Mesh(isMajor ? majorTickGeo : minorTickGeo, secondaryMat);
    const tickRadius = orbitRadius * 0.97;
    tick.position.set(Math.cos(angle) * tickRadius, 0, Math.sin(angle) * tickRadius);
    tick.rotation.y = -angle + Math.PI / 2;
    container.add(tick);
  }

  // Rotating hour hand
  const hourHandGroup = new THREE.Group();
  hourHandGroup.userData = { animRole: 'clock_hour', spinFactor: 0.45 } satisfies DaoChildAnimUserData;
  const hourBar = new THREE.Mesh(
    new THREE.BoxGeometry(orbitRadius * 0.024, orbitRadius * 0.012, orbitRadius * 0.48),
    secondaryMat,
  );
  hourBar.position.set(0, orbitRadius * 0.015, orbitRadius * 0.56);
  const hourTip = new THREE.Mesh(
    new THREE.ConeGeometry(orbitRadius * 0.028, orbitRadius * 0.08, 4),
    secondaryMat,
  );
  hourTip.rotation.x = Math.PI / 2;
  hourTip.position.set(0, orbitRadius * 0.015, orbitRadius * 0.84);
  hourHandGroup.add(hourBar, hourTip);
  container.add(hourHandGroup);

  // Rotating minute hand
  const minuteHandGroup = new THREE.Group();
  minuteHandGroup.userData = {
    animRole: 'clock_minute',
    spinFactor: 1.4,
  } satisfies DaoChildAnimUserData;
  const minuteBar = new THREE.Mesh(
    new THREE.BoxGeometry(orbitRadius * 0.015, orbitRadius * 0.01, orbitRadius * 0.66),
    primaryMat,
  );
  minuteBar.position.set(0, orbitRadius * 0.026, orbitRadius * 0.64);
  const minuteTip = new THREE.Mesh(
    new THREE.OctahedronGeometry(orbitRadius * 0.026, 0),
    secondaryMat,
  );
  minuteTip.position.set(0, orbitRadius * 0.026, orbitRadius * 0.99);
  minuteHandGroup.add(minuteBar, minuteTip);
  container.add(minuteHandGroup);

  return container;
}

function buildSpatialRifts(
  law: DaoLawDefinition,
  orbitRadius: number,
): THREE.Group {
  const { visualDna: dna } = law;
  const container = new THREE.Group();
  container.name = 'geo_spatial_rifts';

  const count = Math.max(4, Math.min(12, Math.round(dna.symmetryOrder)));
  const wireFrameMat = createAdditiveBasicMaterial(dna.primaryHex, 0.82, true);
  const frameSolidMat = createGlowStandardMaterial(
    dna.primaryHex,
    dna.primaryHex,
    dna.emissiveIntensity * 0.9,
    { roughness: 0.15, metalness: 0.75, transparent: true, opacity: 0.78 },
  );
  const shardMat = createGlowStandardMaterial(
    dna.secondaryHex,
    dna.secondaryHex,
    dna.emissiveIntensity,
    { roughness: 0.12, metalness: 0.65, transparent: true, opacity: 0.9 },
  );

  // Outer polygonal spatial tether
  const tetherRing = new THREE.Mesh(
    new THREE.TorusGeometry(orbitRadius, orbitRadius * 0.008, 4, count * 2),
    wireFrameMat,
  );
  tetherRing.rotation.x = Math.PI / 2;
  container.add(tetherRing);

  const riftFrameGeo = new THREE.TorusGeometry(orbitRadius * 0.11, orbitRadius * 0.012, 4, 4);
  const riftWireGeo = new THREE.OctahedronGeometry(orbitRadius * 0.1, 0);
  const shardGeo = new THREE.OctahedronGeometry(orbitRadius * 0.048, 0);

  const counterGroup = new THREE.Group();
  counterGroup.userData = { animRole: 'counter_ring', spinFactor: -0.65 } satisfies DaoChildAnimUserData;

  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2;
    const yOffset = (deterministicUnit(law.id, i * 5 + 1) - 0.5) * orbitRadius * 0.24;
    const x = Math.cos(angle) * orbitRadius;
    const z = Math.sin(angle) * orbitRadius;

    const frame = new THREE.Mesh(riftFrameGeo, frameSolidMat);
    frame.position.set(x, yOffset, z);
    frame.rotation.set(0.35 + (i % 3) * 0.22, -angle, Math.PI * 0.25);
    container.add(frame);

    const wirePortal = new THREE.Mesh(riftWireGeo, wireFrameMat);
    wirePortal.position.set(x, yOffset, z);
    wirePortal.rotation.set(i * 0.5, angle, 0.4);
    container.add(wirePortal);

    // Suspended octahedral shard slightly inside orbit
    const innerR = orbitRadius * 0.86;
    const shard = new THREE.Mesh(shardGeo, shardMat);
    shard.position.set(
      Math.cos(angle + Math.PI / count) * innerR,
      -yOffset * 0.65,
      Math.sin(angle + Math.PI / count) * innerR,
    );
    shard.scale.set(0.75, 1.5, 0.75);
    shard.rotation.set(0.4, angle, -0.3);
    counterGroup.add(shard);
  }

  container.add(counterGroup);
  return container;
}

function buildCrystalTree(
  law: DaoLawDefinition,
  orbitRadius: number,
): THREE.Group {
  const { visualDna: dna } = law;
  const container = new THREE.Group();
  container.name = 'geo_crystal_tree';

  const count = Math.max(4, Math.min(10, Math.round(dna.symmetryOrder)));
  const spireMat = createGlowStandardMaterial(
    dna.primaryHex,
    dna.primaryHex,
    dna.emissiveIntensity * 0.9,
    { roughness: 0.16, metalness: 0.35, transparent: true, opacity: 0.88 },
  );
  const budMat = createGlowStandardMaterial(
    dna.secondaryHex,
    dna.secondaryHex,
    dna.emissiveIntensity * 1.05,
    { roughness: 0.14, metalness: 0.25, transparent: true, opacity: 0.92 },
  );
  const rootRingMat = createAdditiveBasicMaterial(dna.primaryHex, 0.55);

  const rootRing = new THREE.Mesh(
    new THREE.TorusGeometry(orbitRadius * 0.96, orbitRadius * 0.011, 6, 40),
    rootRingMat,
  );
  rootRing.rotation.x = Math.PI / 2;
  container.add(rootRing);

  const trunkGeo = new THREE.ConeGeometry(orbitRadius * 0.036, orbitRadius * 0.22, 5);
  const branchGeo = new THREE.ConeGeometry(orbitRadius * 0.02, orbitRadius * 0.13, 4);
  const budGeo = new THREE.OctahedronGeometry(orbitRadius * 0.028, 0);

  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2;
    const cluster = new THREE.Group();
    cluster.position.set(
      Math.cos(angle) * orbitRadius,
      Math.sin(i * 1.4) * orbitRadius * 0.04,
      Math.sin(angle) * orbitRadius,
    );
    cluster.rotation.y = -angle;
    // Tilt outward radially
    cluster.rotation.z = -0.35;

    const trunk = new THREE.Mesh(trunkGeo, spireMat);
    trunk.position.y = orbitRadius * 0.09;
    cluster.add(trunk);

    const leftBranch = new THREE.Mesh(branchGeo, spireMat);
    leftBranch.position.set(orbitRadius * 0.035, orbitRadius * 0.11, orbitRadius * 0.028);
    leftBranch.rotation.set(0.5, 0, -0.55);
    cluster.add(leftBranch);

    const rightBranch = new THREE.Mesh(branchGeo, spireMat);
    rightBranch.position.set(orbitRadius * 0.035, orbitRadius * 0.11, -orbitRadius * 0.028);
    rightBranch.rotation.set(-0.5, 0, -0.55);
    cluster.add(rightBranch);

    const canopyBud = new THREE.Mesh(budGeo, budMat);
    canopyBud.position.set(0, orbitRadius * 0.21, 0);
    cluster.add(canopyBud);

    container.add(cluster);
  }

  return container;
}

function buildEclipseMonolith(
  law: DaoLawDefinition,
  orbitRadius: number,
): THREE.Group {
  const { visualDna: dna } = law;
  const container = new THREE.Group();
  container.name = 'geo_eclipse_monolith';

  const count = Math.max(4, Math.min(10, Math.round(dna.symmetryOrder)));
  const obsidianMat = createGlowStandardMaterial(
    '#0f172a',
    dna.primaryHex,
    dna.emissiveIntensity * 0.45,
    { roughness: 0.24, metalness: 0.78 },
  );
  const trimMat = createGlowStandardMaterial(
    dna.secondaryHex,
    dna.secondaryHex,
    dna.emissiveIntensity * 1.05,
    { roughness: 0.18, metalness: 0.4, transparent: true, opacity: 0.92 },
  );
  const eclipseHaloMat = createAdditiveBasicMaterial(dna.secondaryHex, 0.58);

  // Dark-violet eclipse halo rings
  const outerHalo = new THREE.Mesh(
    new THREE.TorusGeometry(orbitRadius * 1.04, orbitRadius * 0.018, 8, 48),
    eclipseHaloMat,
  );
  outerHalo.rotation.x = Math.PI / 2;
  container.add(outerHalo);

  const innerEclipse = new THREE.Group();
  innerEclipse.userData = { animRole: 'counter_ring', spinFactor: -0.5 } satisfies DaoChildAnimUserData;
  const innerHalo = new THREE.Mesh(
    new THREE.TorusGeometry(orbitRadius * 0.88, orbitRadius * 0.012, 6, 40),
    trimMat,
  );
  innerHalo.rotation.x = Math.PI / 2;
  innerEclipse.add(innerHalo);
  container.add(innerEclipse);

  const pillarGeo = new THREE.BoxGeometry(
    orbitRadius * 0.052,
    orbitRadius * 0.24,
    orbitRadius * 0.032,
  );
  const runeBandGeo = new THREE.BoxGeometry(
    orbitRadius * 0.058,
    orbitRadius * 0.022,
    orbitRadius * 0.038,
  );
  const capGeo = new THREE.ConeGeometry(orbitRadius * 0.038, orbitRadius * 0.06, 4);

  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2;
    const monolith = new THREE.Group();
    monolith.position.set(
      Math.cos(angle) * orbitRadius,
      Math.cos(i * 1.7) * orbitRadius * 0.05,
      Math.sin(angle) * orbitRadius,
    );
    monolith.rotation.y = -angle + Math.PI / 2;
    monolith.rotation.x = 0.12;

    const pillar = new THREE.Mesh(pillarGeo, obsidianMat);
    const band = new THREE.Mesh(runeBandGeo, trimMat);
    band.position.y = orbitRadius * 0.03;
    const cap = new THREE.Mesh(capGeo, obsidianMat);
    cap.position.y = orbitRadius * 0.15;
    cap.rotation.y = Math.PI / 4;

    monolith.add(pillar, band, cap);
    container.add(monolith);
  }

  return container;
}

function buildSolarCrown(
  law: DaoLawDefinition,
  orbitRadius: number,
): THREE.Group {
  const { visualDna: dna } = law;
  const container = new THREE.Group();
  container.name = 'geo_solar_crown';

  const flareCount = Math.max(6, Math.min(12, Math.round(dna.symmetryOrder)));
  const coronaMat = createGlowStandardMaterial(
    dna.primaryHex,
    dna.primaryHex,
    dna.emissiveIntensity * 1.05,
    { roughness: 0.2, metalness: 0.5 },
  );
  const flareMat = createGlowStandardMaterial(
    dna.secondaryHex,
    dna.secondaryHex,
    dna.emissiveIntensity * 1.15,
    { roughness: 0.18, metalness: 0.35, transparent: true, opacity: 0.92 },
  );
  const glowAuraMat = createAdditiveBasicMaterial(dna.primaryHex, 0.5);

  const mainCrownRing = new THREE.Mesh(
    new THREE.TorusGeometry(orbitRadius, orbitRadius * 0.02, 8, 48),
    coronaMat,
  );
  mainCrownRing.rotation.x = Math.PI / 2;
  container.add(mainCrownRing);

  const auraRing = new THREE.Mesh(
    new THREE.TorusGeometry(orbitRadius * 1.06, orbitRadius * 0.012, 6, 44),
    glowAuraMat,
  );
  auraRing.rotation.x = Math.PI / 2;
  container.add(auraRing);

  const tallFlareGeo = new THREE.ConeGeometry(orbitRadius * 0.042, orbitRadius * 0.24, 5);
  const shortFlareGeo = new THREE.ConeGeometry(orbitRadius * 0.03, orbitRadius * 0.15, 5);

  for (let i = 0; i < flareCount; i += 1) {
    const angle = (i / flareCount) * Math.PI * 2;
    const isMajor = i % 2 === 0;
    const flare = new THREE.Mesh(
      isMajor ? tallFlareGeo : shortFlareGeo,
      isMajor ? flareMat : coronaMat,
    );
    const radialOffset = orbitRadius * (isMajor ? 1.06 : 1.02);
    flare.position.set(
      Math.cos(angle) * radialOffset,
      orbitRadius * (isMajor ? 0.07 : 0.04),
      Math.sin(angle) * radialOffset,
    );
    flare.rotation.y = -angle;
    flare.rotation.z = -(isMajor ? 0.65 : 0.92);
    container.add(flare);
  }

  return container;
}

function buildLightningArcs(
  law: DaoLawDefinition,
  orbitRadius: number,
): THREE.Group {
  const { visualDna: dna } = law;
  const container = new THREE.Group();
  container.name = 'geo_lightning_arcs';

  const nodeCount = Math.max(5, Math.min(12, Math.round(dna.symmetryOrder)));
  const nodeMat = createGlowStandardMaterial(
    dna.secondaryHex,
    dna.primaryHex,
    dna.emissiveIntensity * 1.15,
    { roughness: 0.15, metalness: 0.6 },
  );
  const boltMat = createLineGlowMaterial(dna.primaryHex, 0.95);
  const secondaryBoltMat = createLineGlowMaterial(dna.secondaryHex, 0.85);

  const nodeGeo = new THREE.OctahedronGeometry(orbitRadius * 0.036, 0);
  const nodePositions: THREE.Vector3[] = [];

  for (let i = 0; i < nodeCount; i += 1) {
    const angle = (i / nodeCount) * Math.PI * 2;
    const y = Math.sin(angle * 2 + law.id) * orbitRadius * 0.16;
    const pos = new THREE.Vector3(Math.cos(angle) * orbitRadius, y, Math.sin(angle) * orbitRadius);
    nodePositions.push(pos);

    const nodeMesh = new THREE.Mesh(nodeGeo, nodeMat);
    nodeMesh.position.copy(pos);
    container.add(nodeMesh);
  }

  // Jagged lightning arcs bridging consecutive orbital nodes
  for (let i = 0; i < nodeCount; i += 1) {
    const start = nodePositions[i];
    const end = nodePositions[(i + 1) % nodeCount];
    const segments = 5;
    const points: THREE.Vector3[] = [];
    for (let s = 0; s <= segments; s += 1) {
      const t = s / segments;
      const pt = new THREE.Vector3().lerpVectors(start, end, t);
      if (s > 0 && s < segments) {
        const jitterR = (deterministicUnit(law.id + i * 13, s * 7 + 1) - 0.5) * orbitRadius * 0.14;
        const jitterY = (deterministicUnit(law.id + i * 13, s * 7 + 2) - 0.5) * orbitRadius * 0.16;
        const horizLen = Math.hypot(pt.x, pt.z) || 1;
        pt.x += (pt.x / horizLen) * jitterR;
        pt.z += (pt.z / horizLen) * jitterR;
        pt.y += jitterY;
      }
      points.push(pt);
    }

    const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
    const bolt = new THREE.Line(lineGeo, i % 2 === 0 ? boltMat : secondaryBoltMat);
    container.add(bolt);
  }

  // Counter-rotating upper voltaic ring
  const upperArcWrap = new THREE.Group();
  upperArcWrap.userData = { animRole: 'counter_ring', spinFactor: -1.1 } satisfies DaoChildAnimUserData;
  const voltaicRing = new THREE.Mesh(
    new THREE.TorusGeometry(orbitRadius * 0.92, orbitRadius * 0.007, 4, 36),
    createAdditiveBasicMaterial(dna.primaryHex, 0.45),
  );
  voltaicRing.rotation.x = Math.PI / 2;
  upperArcWrap.add(voltaicRing);
  container.add(upperArcWrap);

  return container;
}

function buildFloatingMegaliths(
  law: DaoLawDefinition,
  orbitRadius: number,
): THREE.Group {
  const { visualDna: dna } = law;
  const container = new THREE.Group();
  container.name = 'geo_floating_megaliths';

  const count = Math.max(5, Math.min(12, Math.round(dna.symmetryOrder)));
  const rockMat = createGlowStandardMaterial(
    '#334155',
    dna.primaryHex,
    dna.emissiveIntensity * 0.55,
    { roughness: 0.78, metalness: 0.25 },
  );
  const coreShardMat = createGlowStandardMaterial(
    dna.secondaryHex,
    dna.secondaryHex,
    dna.emissiveIntensity * 0.95,
    { roughness: 0.28, metalness: 0.6 },
  );
  const gravityGuideMat = createAdditiveBasicMaterial(dna.primaryHex, 0.36);

  const guideRing = new THREE.Mesh(
    new THREE.TorusGeometry(orbitRadius, orbitRadius * 0.008, 6, 44),
    gravityGuideMat,
  );
  guideRing.rotation.x = Math.PI / 2;
  container.add(guideRing);

  const rockGeo = new THREE.DodecahedronGeometry(orbitRadius * 0.068, 0);
  const satelliteGeo = new THREE.DodecahedronGeometry(orbitRadius * 0.026, 0);

  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2;
    const radialJitter = orbitRadius * (0.94 + deterministicUnit(law.id, i * 3 + 1) * 0.14);
    const yOffset = (deterministicUnit(law.id, i * 3 + 2) - 0.5) * orbitRadius * 0.18;

    const rock = new THREE.Mesh(rockGeo, rockMat);
    rock.position.set(Math.cos(angle) * radialJitter, yOffset, Math.sin(angle) * radialJitter);
    const sx = 0.78 + deterministicUnit(law.id, i * 5 + 3) * 0.55;
    const sy = 0.72 + deterministicUnit(law.id, i * 5 + 4) * 0.6;
    const sz = 0.78 + deterministicUnit(law.id, i * 5 + 5) * 0.5;
    rock.scale.set(sx, sy, sz);
    rock.rotation.set(i * 0.7, angle, i * 0.4);
    container.add(rock);

    const satAngle = angle + Math.PI / count;
    const satellite = new THREE.Mesh(satelliteGeo, coreShardMat);
    satellite.position.set(
      Math.cos(satAngle) * orbitRadius * 0.87,
      -yOffset * 0.7,
      Math.sin(satAngle) * orbitRadius * 0.87,
    );
    satellite.rotation.set(i * 0.5, -satAngle, 0.3);
    container.add(satellite);
  }

  return container;
}

function buildOrbitingBlades(
  law: DaoLawDefinition,
  orbitRadius: number,
): THREE.Group {
  const { visualDna: dna } = law;
  const container = new THREE.Group();
  container.name = 'geo_orbiting_blades';

  const bladeCount = Math.max(4, Math.min(12, Math.round(dna.symmetryOrder)));
  const bladeMat = createGlowStandardMaterial(
    dna.primaryHex,
    dna.secondaryHex,
    dna.emissiveIntensity * 0.95,
    { roughness: 0.14, metalness: 0.9 },
  );
  const hiltMat = createGlowStandardMaterial(
    dna.secondaryHex,
    dna.primaryHex,
    dna.emissiveIntensity * 0.75,
    { roughness: 0.35, metalness: 0.7 },
  );
  const qiRingMat = createAdditiveBasicMaterial(dna.secondaryHex, 0.48);

  const qiRing = new THREE.Mesh(
    new THREE.TorusGeometry(orbitRadius * 0.97, orbitRadius * 0.008, 6, 48),
    qiRingMat,
  );
  qiRing.rotation.x = Math.PI / 2;
  container.add(qiRing);

  const shaftGeo = new THREE.BoxGeometry(
    orbitRadius * 0.018,
    orbitRadius * 0.01,
    orbitRadius * 0.22,
  );
  const tipGeo = new THREE.ConeGeometry(orbitRadius * 0.016, orbitRadius * 0.08, 4);
  const guardGeo = new THREE.BoxGeometry(
    orbitRadius * 0.064,
    orbitRadius * 0.014,
    orbitRadius * 0.016,
  );

  for (let i = 0; i < bladeCount; i += 1) {
    const angle = (i / bladeCount) * Math.PI * 2;
    const bladeAssembly = new THREE.Group();
    bladeAssembly.position.set(
      Math.cos(angle) * orbitRadius,
      Math.sin(i * 1.5) * orbitRadius * 0.035,
      Math.sin(angle) * orbitRadius,
    );
    // Align blades tangentially along the orbital sweep
    bladeAssembly.rotation.y = -angle;
    bladeAssembly.rotation.z = 0.25;

    const shaft = new THREE.Mesh(shaftGeo, bladeMat);
    const tip = new THREE.Mesh(tipGeo, bladeMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = orbitRadius * 0.15;
    const guard = new THREE.Mesh(guardGeo, hiltMat);
    guard.position.z = -orbitRadius * 0.095;

    bladeAssembly.add(shaft, tip, guard);
    container.add(bladeAssembly);
  }

  return container;
}

function buildFateThreads(
  law: DaoLawDefinition,
  orbitRadius: number,
): THREE.Group {
  const { visualDna: dna } = law;
  const container = new THREE.Group();
  container.name = 'geo_fate_threads';

  const anchorCount = Math.max(6, Math.min(12, Math.round(dna.symmetryOrder)));
  const anchorMat = createGlowStandardMaterial(
    dna.primaryHex,
    dna.primaryHex,
    dna.emissiveIntensity * 1.05,
    { roughness: 0.2, metalness: 0.85 },
  );
  const threadGoldMat = createLineGlowMaterial(dna.primaryHex, 0.82);
  const threadSilverMat = createLineGlowMaterial(dna.secondaryHex, 0.72);
  const astrolabeMat = createAdditiveBasicMaterial(dna.primaryHex, 0.42);

  // Subtle astrolabe frame
  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(orbitRadius, orbitRadius * 0.007, 6, 48),
    astrolabeMat,
  );
  outerRing.rotation.x = Math.PI / 2;
  container.add(outerRing);

  const anchors: THREE.Vector3[] = [];
  const anchorGeo = new THREE.OctahedronGeometry(orbitRadius * 0.028, 0);
  for (let i = 0; i < anchorCount; i += 1) {
    const angle = (i / anchorCount) * Math.PI * 2;
    const y = Math.sin(angle * 3) * orbitRadius * 0.12;
    const pos = new THREE.Vector3(Math.cos(angle) * orbitRadius, y, Math.sin(angle) * orbitRadius);
    anchors.push(pos);

    const anchorMesh = new THREE.Mesh(anchorGeo, anchorMat);
    anchorMesh.position.copy(pos);
    container.add(anchorMesh);
  }

  // Intersecting star-chord fate threads
  const chordStep = Math.max(2, Math.floor(anchorCount / 3) + 1);
  const primaryPts: THREE.Vector3[] = [];
  const secondaryPts: THREE.Vector3[] = [];
  for (let i = 0; i < anchorCount; i += 1) {
    const a = anchors[i];
    const b = anchors[(i + chordStep) % anchorCount];
    const c = anchors[(i + chordStep + 1) % anchorCount];
    primaryPts.push(a, b);
    secondaryPts.push(a, c);
  }

  const primaryLines = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(primaryPts),
    threadGoldMat,
  );
  const secondaryLines = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(secondaryPts),
    threadSilverMat,
  );

  const counterWeave = new THREE.Group();
  counterWeave.userData = { animRole: 'counter_ring', spinFactor: -0.55 } satisfies DaoChildAnimUserData;
  counterWeave.add(secondaryLines);

  container.add(primaryLines, counterWeave);
  return container;
}

function buildKarmaYinYang(
  law: DaoLawDefinition,
  orbitRadius: number,
): THREE.Group {
  const { visualDna: dna } = law;
  const container = new THREE.Group();
  container.name = 'geo_karma_yinyang';

  const yangMat = createGlowStandardMaterial(
    dna.secondaryHex,
    dna.secondaryHex,
    dna.emissiveIntensity * 1.05,
    { roughness: 0.16, metalness: 0.4 },
  );
  const yinMat = createGlowStandardMaterial(
    dna.primaryHex,
    dna.primaryHex,
    dna.emissiveIntensity * 0.95,
    { roughness: 0.25, metalness: 0.55 },
  );
  const outerRingMat = createAdditiveBasicMaterial(dna.primaryHex, 0.58);
  const innerRingMat = createAdditiveBasicMaterial(dna.secondaryHex, 0.52);

  // Dual-tone interlocking rings
  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(orbitRadius, orbitRadius * 0.013, 8, 48),
    outerRingMat,
  );
  outerRing.rotation.x = Math.PI / 2;
  container.add(outerRing);

  const innerCounter = new THREE.Group();
  innerCounter.userData = { animRole: 'counter_ring', spinFactor: -0.9 } satisfies DaoChildAnimUserData;
  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(orbitRadius * 0.91, orbitRadius * 0.01, 6, 44),
    innerRingMat,
  );
  innerRing.rotation.x = Math.PI / 2;
  innerRing.rotation.y = 0.22;
  innerCounter.add(innerRing);
  container.add(innerCounter);

  // Twin opposing equilibrium orbs
  const orbGeo = new THREE.SphereGeometry(orbitRadius * 0.075, 14, 12);
  const haloGeo = new THREE.TorusGeometry(orbitRadius * 0.115, orbitRadius * 0.008, 6, 24);

  const yangOrb = new THREE.Mesh(orbGeo, yangMat);
  yangOrb.position.set(orbitRadius, 0, 0);
  const yangHalo = new THREE.Mesh(haloGeo, outerRingMat);
  yangHalo.position.set(orbitRadius, 0, 0);
  yangHalo.rotation.y = Math.PI / 2;

  const yinOrb = new THREE.Mesh(orbGeo, yinMat);
  yinOrb.position.set(-orbitRadius, 0, 0);
  const yinHalo = new THREE.Mesh(haloGeo, innerRingMat);
  yinHalo.position.set(-orbitRadius, 0, 0);
  yinHalo.rotation.y = Math.PI / 2;

  container.add(yangOrb, yangHalo, yinOrb, yinHalo);
  return container;
}

function buildSoulLotus(
  law: DaoLawDefinition,
  orbitRadius: number,
): THREE.Group {
  const { visualDna: dna } = law;
  const container = new THREE.Group();
  container.name = 'geo_soul_lotus';

  const petalCount = Math.max(5, Math.min(12, Math.round(dna.symmetryOrder)));
  const outerPetalMat = createGlowStandardMaterial(
    dna.primaryHex,
    dna.primaryHex,
    dna.emissiveIntensity * 0.85,
    {
      roughness: 0.2,
      metalness: 0.15,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
    },
  );
  const innerPetalMat = createGlowStandardMaterial(
    dna.secondaryHex,
    dna.secondaryHex,
    dna.emissiveIntensity * 1.0,
    {
      roughness: 0.18,
      metalness: 0.2,
      transparent: true,
      opacity: 0.76,
      side: THREE.DoubleSide,
    },
  );
  const auraRingMat = createAdditiveBasicMaterial(dna.primaryHex, 0.5);

  const lotusRing = new THREE.Mesh(
    new THREE.TorusGeometry(orbitRadius * 0.94, orbitRadius * 0.011, 6, 44),
    auraRingMat,
  );
  lotusRing.rotation.x = Math.PI / 2;
  container.add(lotusRing);

  const outerPetalGeo = new THREE.OctahedronGeometry(orbitRadius * 0.11, 0);
  const innerPetalGeo = new THREE.ConeGeometry(orbitRadius * 0.048, orbitRadius * 0.16, 4);

  const innerTier = new THREE.Group();
  innerTier.userData = { animRole: 'counter_ring', spinFactor: -0.4 } satisfies DaoChildAnimUserData;

  for (let i = 0; i < petalCount; i += 1) {
    const angle = (i / petalCount) * Math.PI * 2;
    const outerPetal = new THREE.Mesh(outerPetalGeo, outerPetalMat);
    outerPetal.position.set(
      Math.cos(angle) * orbitRadius,
      orbitRadius * 0.03,
      Math.sin(angle) * orbitRadius,
    );
    outerPetal.scale.set(0.55, 1.35, 0.24);
    outerPetal.rotation.y = -angle;
    outerPetal.rotation.z = -0.82;
    container.add(outerPetal);

    const innerAngle = angle + Math.PI / petalCount;
    const innerPetal = new THREE.Mesh(innerPetalGeo, innerPetalMat);
    innerPetal.position.set(
      Math.cos(innerAngle) * orbitRadius * 0.92,
      orbitRadius * 0.075,
      Math.sin(innerAngle) * orbitRadius * 0.92,
    );
    innerPetal.rotation.y = -innerAngle;
    innerPetal.rotation.z = -0.45;
    innerTier.add(innerPetal);
  }

  container.add(innerTier);
  return container;
}

function buildChaosSingularity(
  law: DaoLawDefinition,
  orbitRadius: number,
): THREE.Group {
  const { visualDna: dna } = law;
  const container = new THREE.Group();
  container.name = 'geo_chaos_singularity';

  const coreMat = createGlowStandardMaterial(
    '#05050a',
    dna.secondaryHex,
    dna.emissiveIntensity * 0.4,
    { roughness: 0.12, metalness: 0.92 },
  );
  const primaryAccretionMat = createAdditiveBasicMaterial(dna.primaryHex, 0.72);
  const secondaryAccretionMat = createAdditiveBasicMaterial(dna.secondaryHex, 0.65);
  const shardMat = createGlowStandardMaterial(
    dna.primaryHex,
    dna.primaryHex,
    dna.emissiveIntensity * 1.1,
    { roughness: 0.16, metalness: 0.75 },
  );

  // Dark singularity core positioned on the orbital zenith rim so it doesn't obscure the planet center
  const singularityAnchor = new THREE.Group();
  singularityAnchor.position.set(orbitRadius * 0.95, orbitRadius * 0.12, 0);
  const coreOrb = new THREE.Mesh(new THREE.SphereGeometry(orbitRadius * 0.095, 16, 14), coreMat);
  const coreHorizon = new THREE.Mesh(
    new THREE.TorusGeometry(orbitRadius * 0.145, orbitRadius * 0.012, 6, 32),
    primaryAccretionMat,
  );
  coreHorizon.rotation.x = Math.PI * 0.35;
  singularityAnchor.add(coreOrb, coreHorizon);
  container.add(singularityAnchor);

  // Intersecting tilted iridescent accretion rings wrapping the planetary orbit
  const ringCount = Math.max(3, Math.min(5, Math.round(dna.ringCount)));
  for (let i = 0; i < ringCount; i += 1) {
    const wrap = new THREE.Group();
    wrap.userData = {
      animRole: i % 2 === 0 ? 'orbit_spinner' : 'counter_ring',
      spinFactor: (i % 2 === 0 ? 1 : -1) * (0.65 + i * 0.2),
    } satisfies DaoChildAnimUserData;

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(
        orbitRadius * (0.86 + i * 0.06),
        orbitRadius * 0.011,
        6,
        44,
      ),
      i % 2 === 0 ? primaryAccretionMat : secondaryAccretionMat,
    );
    ring.rotation.set(Math.PI / 2 + (i - 1) * 0.24, 0, i * 0.32);
    wrap.add(ring);
    container.add(wrap);
  }

  // Orbiting entropy shards
  const shardCount = Math.max(5, Math.min(11, Math.round(dna.symmetryOrder)));
  const shardGeo = new THREE.OctahedronGeometry(orbitRadius * 0.03, 0);
  for (let i = 0; i < shardCount; i += 1) {
    const angle = (i / shardCount) * Math.PI * 2;
    const shard = new THREE.Mesh(shardGeo, shardMat);
    shard.position.set(
      Math.cos(angle) * orbitRadius * 1.04,
      Math.sin(angle * 3) * orbitRadius * 0.14,
      Math.sin(angle) * orbitRadius * 1.04,
    );
    shard.rotation.set(i * 0.6, angle, i * 0.3);
    container.add(shard);
  }

  return container;
}

function buildPrimaryGeometryGroup(
  law: DaoLawDefinition,
  orbitRadius: number,
): THREE.Group {
  switch (law.visualDna.primaryGeometry) {
    case 'clockwork_rings':
      return buildClockworkRings(law, orbitRadius);
    case 'spatial_rifts':
      return buildSpatialRifts(law, orbitRadius);
    case 'crystal_tree':
      return buildCrystalTree(law, orbitRadius);
    case 'eclipse_monolith':
      return buildEclipseMonolith(law, orbitRadius);
    case 'solar_crown':
      return buildSolarCrown(law, orbitRadius);
    case 'lightning_arcs':
      return buildLightningArcs(law, orbitRadius);
    case 'floating_megaliths':
      return buildFloatingMegaliths(law, orbitRadius);
    case 'orbiting_blades':
      return buildOrbitingBlades(law, orbitRadius);
    case 'fate_threads':
      return buildFateThreads(law, orbitRadius);
    case 'karma_yinyang':
      return buildKarmaYinYang(law, orbitRadius);
    case 'soul_lotus':
      return buildSoulLotus(law, orbitRadius);
    case 'chaos_singularity':
      return buildChaosSingularity(law, orbitRadius);
    default:
      return buildClockworkRings(law, orbitRadius);
  }
}

function createSecondaryAccentNodeGeometry(
  archetype: DaoGeometryArchetype,
  unitSize: number,
): THREE.BufferGeometry {
  switch (archetype) {
    case 'clockwork_rings':
    case 'karma_yinyang':
    case 'chaos_singularity':
      return new THREE.TorusGeometry(unitSize * 1.1, unitSize * 0.24, 5, 12);
    case 'crystal_tree':
    case 'solar_crown':
    case 'soul_lotus':
      return new THREE.ConeGeometry(unitSize * 0.72, unitSize * 1.8, 4);
    case 'eclipse_monolith':
    case 'orbiting_blades':
      return new THREE.BoxGeometry(unitSize * 0.7, unitSize * 1.7, unitSize * 0.4);
    case 'floating_megaliths':
      return new THREE.DodecahedronGeometry(unitSize * 0.85, 0);
    case 'spatial_rifts':
    case 'lightning_arcs':
    case 'fate_threads':
    default:
      return new THREE.OctahedronGeometry(unitSize * 0.9, 0);
  }
}

function buildSecondaryAccentGroup(
  law: DaoLawDefinition,
  orbitRadius: number,
): THREE.Group {
  const { visualDna: dna } = law;
  const accentGroup = new THREE.Group();
  accentGroup.name = `secondary_accent_${dna.secondaryGeometry}`;
  accentGroup.userData = {
    animRole: 'secondary_accent',
    spinFactor: -0.75,
  } satisfies DaoChildAnimUserData;

  const accentRadius = orbitRadius * 1.09;
  const ringMat = createAdditiveBasicMaterial(dna.secondaryHex, 0.44);
  const accentRing = new THREE.Mesh(
    new THREE.TorusGeometry(accentRadius, orbitRadius * 0.006, 5, 40),
    ringMat,
  );
  accentRing.rotation.x = Math.PI / 2;
  accentGroup.add(accentRing);

  const nodeCount = Math.max(3, Math.min(12, Math.round(dna.symmetryOrder)));
  const nodeGeo = createSecondaryAccentNodeGeometry(dna.secondaryGeometry, orbitRadius * 0.028);
  const nodeMat = createGlowStandardMaterial(
    dna.secondaryHex,
    dna.secondaryHex,
    dna.emissiveIntensity * 0.85,
    { roughness: 0.22, metalness: 0.55, transparent: true, opacity: 0.88 },
  );

  for (let i = 0; i < nodeCount; i += 1) {
    const angle = (i / nodeCount) * Math.PI * 2;
    const node = new THREE.Mesh(nodeGeo, nodeMat);
    node.position.set(
      Math.cos(angle) * accentRadius,
      Math.sin(angle * 2) * orbitRadius * 0.04,
      Math.sin(angle) * accentRadius,
    );
    node.rotation.y = -angle;
    accentGroup.add(node);
  }

  accentGroup.rotation.z = 0.16;
  return accentGroup;
}

function buildOrbitalParticleCloud(
  law: DaoLawDefinition,
  orbitRadius: number,
): THREE.Points {
  const { visualDna: dna } = law;
  const count = Math.max(
    16,
    Math.min(MAX_DAO_PARTICLES_PER_LAW, Math.round(dna.particleCount || 32)),
  );

  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const primaryCol = new THREE.Color(dna.primaryHex);
  const secondaryCol = new THREE.Color(dna.secondaryHex);
  const mixedCol = new THREE.Color();

  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + deterministicUnit(law.id, i * 11 + 1) * 0.35;
    const radialSpread = orbitRadius * (0.86 + deterministicUnit(law.id, i * 11 + 2) * 0.32);
    const verticalSpread = (deterministicUnit(law.id, i * 11 + 3) - 0.5) * orbitRadius * 0.28;

    positions[i * 3] = Math.cos(angle) * radialSpread;
    positions[i * 3 + 1] = verticalSpread;
    positions[i * 3 + 2] = Math.sin(angle) * radialSpread;

    const blendT = deterministicUnit(law.id, i * 11 + 4);
    mixedCol.copy(primaryCol).lerp(secondaryCol, blendT);
    colors[i * 3] = mixedCol.r;
    colors[i * 3 + 1] = mixedCol.g;
    colors[i * 3 + 2] = mixedCol.b;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    size: Math.max(0.08, orbitRadius * 0.032),
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

  const points = new THREE.Points(geometry, material);
  points.name = `dao_particles_${law.id}`;
  points.userData = {
    animRole: 'particle_cloud',
    spinFactor: 0.42,
  } satisfies DaoChildAnimUserData;
  return points;
}

/**
 * Builds a lightweight, mobile-safe THREE.Group manifesting up to 3 active Dao laws
 * in live 3D around the planet, covering all 12 Supreme geometries + 3,000 procedural hybrids.
 */
export function buildDaoManifestationGroup(
  laws: DaoLawDefinition[],
  planetRadius: number,
): THREE.Group {
  const root = new THREE.Group();
  root.name = DAO_MANIFESTATIONS_ROOT_NAME;

  if (!Array.isArray(laws) || laws.length === 0) {
    return root;
  }

  const safeRadius = clampFinite(planetRadius, 0.5, 10000, 1);
  const activeLaws = laws.slice(0, MAX_ACTIVE_PLANET_LAWS);

  for (let index = 0; index < activeLaws.length; index += 1) {
    const law = activeLaws[index];
    if (!law || !law.visualDna) continue;

    const dna = law.visualDna;
    const orbitRadius = safeRadius * (1.28 + index * 0.16);

    const lawGroup = new THREE.Group();
    lawGroup.name = `dao_law_${law.id}_${dna.primaryGeometry}`;

    const tiltRad = THREE.MathUtils.degToRad(clampFinite(dna.orbitalTiltDeg, -60, 60, 0));
    lawGroup.rotation.x = tiltRad;
    lawGroup.rotation.z = (index - 1) * 0.12;

    const primaryGroup = buildPrimaryGeometryGroup(law, orbitRadius);
    lawGroup.add(primaryGroup);

    if (dna.secondaryGeometry !== dna.primaryGeometry) {
      const secondaryGroup = buildSecondaryAccentGroup(law, orbitRadius);
      lawGroup.add(secondaryGroup);
    }

    const particles = buildOrbitalParticleCloud(law, orbitRadius);
    lawGroup.add(particles);

    const userData: DaoLawAnimationUserData = {
      lawId: law.id,
      primaryGeometry: dna.primaryGeometry,
      secondaryGeometry: dna.secondaryGeometry,
      orbitSpeed: clampFinite(dna.orbitSpeed, 0.2, 3.0, 1.0),
      timeScaleEffect: clampFinite(dna.timeScaleEffect, 0.35, 2.0, 1.0),
      pulseFrequency: clampFinite(dna.pulseFrequency, 0.5, 4.0, 1.2),
      baseScale: 1,
      phaseOffset: index * 1.15,
    };
    lawGroup.userData = userData;

    root.add(lawGroup);
  }

  return root;
}

/**
 * Smoothly animates each manifested Dao law's orbital rotation, counter-rotating rings/hands,
 * scale pulse, and time-domain cadence without any per-frame object allocations.
 */
export function updateDaoManifestationGroup(
  group: THREE.Group,
  elapsedSeconds: number,
  deltaSeconds: number,
): void {
  if (!group || !Array.isArray(group.children) || group.children.length === 0) {
    return;
  }

  const dt = Number.isFinite(deltaSeconds) ? Math.max(0, Math.min(0.1, deltaSeconds)) : 0;
  const elapsed = Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0;

  for (let i = 0; i < group.children.length; i += 1) {
    const lawGroup = group.children[i];
    const meta = lawGroup.userData as Partial<DaoLawAnimationUserData> | undefined;
    const orbitSpeed = typeof meta?.orbitSpeed === 'number' && Number.isFinite(meta.orbitSpeed) ? meta.orbitSpeed : 1;
    const timeScaleEffect =
      typeof meta?.timeScaleEffect === 'number' && Number.isFinite(meta.timeScaleEffect)
        ? meta.timeScaleEffect
        : 1;
    const pulseFrequency =
      typeof meta?.pulseFrequency === 'number' && Number.isFinite(meta.pulseFrequency)
        ? meta.pulseFrequency
        : 1.2;
    const baseScale =
      typeof meta?.baseScale === 'number' && Number.isFinite(meta.baseScale) ? meta.baseScale : 1;
    const phaseOffset =
      typeof meta?.phaseOffset === 'number' && Number.isFinite(meta.phaseOffset)
        ? meta.phaseOffset
        : 0;

    // Effective orbital cadence scaled by timeScaleEffect (Time laws visibly alter tempo)
    const effectiveSpeed = orbitSpeed * timeScaleEffect;
    lawGroup.rotation.y += dt * effectiveSpeed * 0.32;

    const pulseScale = baseScale * (1 + Math.sin(elapsed * pulseFrequency + phaseOffset) * 0.032);
    lawGroup.scale.setScalar(pulseScale);

    // Animate tagged sub-elements (counter rings, clock hands, secondary accents, particle clouds)
    for (let j = 0; j < lawGroup.children.length; j += 1) {
      const layer = lawGroup.children[j];
      const layerMeta = layer.userData as Partial<DaoChildAnimUserData> | undefined;

      if (layerMeta?.animRole === 'secondary_accent') {
        layer.rotation.y += dt * effectiveSpeed * (layerMeta.spinFactor ?? -0.75) * 0.28;
      } else if (layerMeta?.animRole === 'particle_cloud') {
        layer.rotation.y += dt * effectiveSpeed * (layerMeta.spinFactor ?? 0.42) * 0.45;
      } else {
        for (let k = 0; k < layer.children.length; k += 1) {
          const part = layer.children[k];
          const partMeta = part.userData as Partial<DaoChildAnimUserData> | undefined;
          if (!partMeta?.animRole) continue;

          if (partMeta.animRole === 'counter_ring' || partMeta.animRole === 'orbit_spinner') {
            part.rotation.y += dt * effectiveSpeed * (partMeta.spinFactor ?? -0.7) * 0.45;
          } else if (partMeta.animRole === 'clock_hour') {
            part.rotation.y -= dt * effectiveSpeed * (partMeta.spinFactor ?? 0.45) * 0.55;
          } else if (partMeta.animRole === 'clock_minute') {
            part.rotation.y -= dt * effectiveSpeed * (partMeta.spinFactor ?? 1.4) * 0.85;
          }
        }
      }
    }
  }
}

/**
 * Traverses the Dao manifestation hierarchy and disposes every unique BufferGeometry and Material
 * cleanly to guarantee zero WebGL memory leaks when toggling laws or unmounting.
 */
export function disposeDaoManifestationGroup(group: THREE.Group): void {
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
