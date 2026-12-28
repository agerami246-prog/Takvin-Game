import * as THREE from 'three';
import {
  evaluateAvatarAnimationFrame,
  type DaoAvatarApotheosisProfile,
} from './daoAvatarApotheosisEngine';
import type { AvatarHaloStyle } from './threeThousandDaosEngine';

export const DAO_AVATAR_APOTHEOSIS_ROOT_NAME = 'dao_avatar_apotheosis_root';
export const AVATAR_HALO_RIG_NAME = 'avatar_halo_rig';
export const AVATAR_WING_LEFT_NAME = 'avatar_wing_left';
export const AVATAR_WING_RIGHT_NAME = 'avatar_wing_right';
export const AVATAR_SECONDARY_RING_NAME = 'avatar_secondary_accent_ring';

interface AvatarRootUserData {
  baseY: number;
  baseScale: number;
  planetRadius: number;
}

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, value));
}

function deterministicUnit(seed: number, salt: number): number {
  let x = (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 19, 0xc2b2ae35)) >>> 0;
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
    wireframe?: boolean;
    side?: THREE.Side;
    additive?: boolean;
  },
): THREE.MeshStandardMaterial {
  const transparent =
    options?.transparent ?? (options?.opacity !== undefined && options.opacity < 1);
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex),
    emissive: new THREE.Color(emissiveHex),
    emissiveIntensity: clampFinite(emissiveIntensity, 0.3, 3.0, 1.5),
    roughness: options?.roughness ?? 0.22,
    metalness: options?.metalness ?? 0.65,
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
    opacity: clampFinite(opacity, 0.08, 1, 0.75),
    wireframe,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
}

function createLineGlowMaterial(colorHex: string, opacity = 0.9): THREE.LineBasicMaterial {
  return new THREE.LineBasicMaterial({
    color: new THREE.Color(colorHex),
    transparent: true,
    opacity: clampFinite(opacity, 0.1, 1, 0.9),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
}

function buildSovereignChampionBody(
  profile: DaoAvatarApotheosisProfile,
  opacityScale = 1,
): THREE.Group {
  const figure = new THREE.Group();
  figure.name = opacityScale < 1 ? 'avatar_afterimage_echo' : 'avatar_sovereign_body';

  const isGhost = opacityScale < 1;
  const coreMat = isGhost
    ? createAdditiveBasicMaterial(profile.primaryHex, 0.32 * opacityScale)
    : createGlowStandardMaterial(
        profile.coreBodyHex,
        profile.primaryHex,
        profile.emissiveIntensity,
        { roughness: 0.16, metalness: 0.78 },
      );

  const accentMat = isGhost
    ? createAdditiveBasicMaterial(profile.secondaryHex, 0.26 * opacityScale)
    : createGlowStandardMaterial(
        profile.secondaryHex,
        profile.secondaryHex,
        profile.emissiveIntensity * 0.9,
        { roughness: 0.2, metalness: 0.82 },
      );

  const cloakMat = createAdditiveBasicMaterial(
    profile.primaryHex,
    (isGhost ? 0.22 : 0.62) * opacityScale,
  );

  // 1. Glowing core octahedron torso
  const torso = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), coreMat);
  torso.scale.set(0.95, 1.35, 0.62);
  torso.position.set(0, 0.18, 0);
  figure.add(torso);

  // 2. Floating head sphere + sovereign crown ring
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), coreMat);
  head.position.set(0, 0.88, 0);
  figure.add(head);

  const crown = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.028, 6, 24), accentMat);
  crown.rotation.x = Math.PI / 2 - 0.18;
  crown.position.set(0, 0.98, 0);
  figure.add(crown);

  // 3. Twin angled shoulder pauldrons
  const pauldronGeo = new THREE.ConeGeometry(0.2, 0.46, 4);
  const leftPauldron = new THREE.Mesh(pauldronGeo, accentMat);
  leftPauldron.position.set(-0.56, 0.46, 0);
  leftPauldron.rotation.z = 0.68;

  const rightPauldron = new THREE.Mesh(pauldronGeo, accentMat);
  rightPauldron.position.set(0.56, 0.46, 0);
  rightPauldron.rotation.z = -0.68;
  figure.add(leftPauldron, rightPauldron);

  // 4. Tapered energy lower cloak
  const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.46, 1.05, 7, 1, true), cloakMat);
  cloak.position.set(0, -0.58, 0);
  cloak.rotation.x = Math.PI;
  figure.add(cloak);

  return figure;
}

function buildChronosGearsHalo(profile: DaoAvatarApotheosisProfile): THREE.Group {
  const group = new THREE.Group();
  group.name = 'halo_chronos_gears';

  const gearMat = createGlowStandardMaterial(
    profile.secondaryHex,
    profile.primaryHex,
    profile.emissiveIntensity,
    { metalness: 0.88, roughness: 0.18 },
  );
  const innerMat = createAdditiveBasicMaterial(profile.primaryHex, 0.72);

  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.055, 8, 36), gearMat);
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.04, 8, 28), innerMat);
  group.add(outerRing, innerRing);

  const teethCount = Math.max(8, profile.symmetryOrder);
  const toothGeo = new THREE.BoxGeometry(0.12, 0.22, 0.07);
  for (let i = 0; i < teethCount; i += 1) {
    const angle = (i / teethCount) * Math.PI * 2;
    const tooth = new THREE.Mesh(toothGeo, gearMat);
    tooth.position.set(Math.cos(angle) * 1.44, Math.sin(angle) * 1.44, 0);
    tooth.rotation.z = angle - Math.PI / 2;
    group.add(tooth);
  }

  return group;
}

function buildPolyhedronRiftHalo(profile: DaoAvatarApotheosisProfile): THREE.Group {
  const group = new THREE.Group();
  group.name = 'halo_polyhedron_rift';

  const wireMat = createAdditiveBasicMaterial(profile.primaryHex, 0.85, true);
  const shardMat = createGlowStandardMaterial(
    profile.secondaryHex,
    profile.primaryHex,
    profile.emissiveIntensity,
  );

  const frameA = new THREE.Mesh(new THREE.OctahedronGeometry(1.38, 0), wireMat);
  const frameB = new THREE.Mesh(new THREE.DodecahedronGeometry(1.18, 0), wireMat);
  frameB.rotation.set(0.5, 0.6, 0.3);
  group.add(frameA, frameB);

  const shardCount = Math.max(4, Math.min(10, profile.symmetryOrder));
  const shardGeo = new THREE.OctahedronGeometry(0.14, 0);
  for (let i = 0; i < shardCount; i += 1) {
    const angle = (i / shardCount) * Math.PI * 2;
    const shard = new THREE.Mesh(shardGeo, shardMat);
    shard.position.set(Math.cos(angle) * 1.5, Math.sin(angle) * 1.5, (i % 2 === 0 ? 1 : -1) * 0.18);
    group.add(shard);
  }

  return group;
}

function buildLivingWingsHalo(profile: DaoAvatarApotheosisProfile): THREE.Group {
  const group = new THREE.Group();
  group.name = 'halo_living_wings';

  const wingMat = createGlowStandardMaterial(
    profile.primaryHex,
    profile.secondaryHex,
    profile.emissiveIntensity,
    { transparent: true, opacity: 0.88, side: THREE.DoubleSide },
  );

  const leftWing = new THREE.Group();
  leftWing.name = AVATAR_WING_LEFT_NAME;
  leftWing.position.set(-0.28, 0.35, -0.15);

  const rightWing = new THREE.Group();
  rightWing.name = AVATAR_WING_RIGHT_NAME;
  rightWing.position.set(0.28, 0.35, -0.15);

  const featherGeo = new THREE.ConeGeometry(0.14, 1.15, 4);
  for (let i = 0; i < 4; i += 1) {
    const spread = 0.35 + i * 0.24;
    const scaleLen = 1.15 - i * 0.16;

    const featherL = new THREE.Mesh(featherGeo, wingMat);
    featherL.scale.set(1, scaleLen, 0.35);
    featherL.position.set(-0.55 - i * 0.22, 0.32 - i * 0.18, 0);
    featherL.rotation.z = spread;
    leftWing.add(featherL);

    const featherR = new THREE.Mesh(featherGeo, wingMat);
    featherR.scale.set(1, scaleLen, 0.35);
    featherR.position.set(0.55 + i * 0.22, 0.32 - i * 0.18, 0);
    featherR.rotation.z = -spread;
    rightWing.add(featherR);
  }

  group.add(leftWing, rightWing);
  return group;
}

function buildReaperShroudHalo(profile: DaoAvatarApotheosisProfile): THREE.Group {
  const group = new THREE.Group();
  group.name = 'halo_reaper_shroud';

  const ringMat = createGlowStandardMaterial(
    profile.primaryHex,
    profile.secondaryHex,
    profile.emissiveIntensity,
    { roughness: 0.35, metalness: 0.7 },
  );
  const bladeMat = createAdditiveBasicMaterial(profile.secondaryHex, 0.68);

  const eclipseRing = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.06, 8, 32), ringMat);
  group.add(eclipseRing);

  const shroudCount = Math.max(5, Math.min(9, profile.symmetryOrder));
  const bladeGeo = new THREE.ConeGeometry(0.13, 0.95, 4);
  for (let i = 0; i < shroudCount; i += 1) {
    const t = i / Math.max(1, shroudCount - 1);
    const angle = Math.PI * 1.15 + (t - 0.5) * Math.PI * 0.85;
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.position.set(Math.cos(angle) * 1.25, Math.sin(angle) * 1.25 - 0.2, -0.1);
    blade.rotation.z = angle + Math.PI / 2;
    group.add(blade);
  }

  return group;
}

function buildSolarHalo(profile: DaoAvatarApotheosisProfile): THREE.Group {
  const group = new THREE.Group();
  group.name = 'halo_solar_halo';

  const sunMat = createGlowStandardMaterial(
    profile.secondaryHex,
    profile.primaryHex,
    profile.emissiveIntensity,
    { additive: true, opacity: 0.92 },
  );

  const disc = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.08, 10, 36), sunMat);
  group.add(disc);

  const flareCount = Math.max(8, profile.symmetryOrder);
  const spikeGeo = new THREE.ConeGeometry(0.11, 0.52, 4);
  for (let i = 0; i < flareCount; i += 1) {
    const angle = (i / flareCount) * Math.PI * 2;
    const spike = new THREE.Mesh(spikeGeo, sunMat);
    spike.position.set(Math.cos(angle) * 1.45, Math.sin(angle) * 1.45, 0);
    spike.rotation.z = angle - Math.PI / 2;
    group.add(spike);
  }

  return group;
}

function buildThunderWreathHalo(profile: DaoAvatarApotheosisProfile): THREE.Group {
  const group = new THREE.Group();
  group.name = 'halo_thunder_wreath';

  const lineMat = createLineGlowMaterial(profile.secondaryHex, 0.95);
  const arcCount = 3;

  for (let a = 0; a < arcCount; a += 1) {
    const points: THREE.Vector3[] = [];
    const segments = 18;
    const baseRadius = 1.18 + a * 0.14;
    for (let s = 0; s <= segments; s += 1) {
      const theta = (s / segments) * Math.PI * 2;
      const jitter = (deterministicUnit(profile.lawId ?? 6, a * 31 + s) - 0.5) * 0.24;
      const r = baseRadius + jitter;
      points.push(
        new THREE.Vector3(
          Math.cos(theta) * r,
          Math.sin(theta) * r,
          (deterministicUnit(profile.lawId ?? 6, s * 13 + a) - 0.5) * 0.22,
        ),
      );
    }
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const arcLine = new THREE.Line(geo, lineMat);
    group.add(arcLine);
  }

  return group;
}

function buildOrbitingStonesHalo(profile: DaoAvatarApotheosisProfile): THREE.Group {
  const group = new THREE.Group();
  group.name = 'halo_orbiting_stones';

  const stoneMat = createGlowStandardMaterial(
    profile.primaryHex,
    profile.secondaryHex,
    profile.emissiveIntensity * 0.9,
    { roughness: 0.38, metalness: 0.55 },
  );
  const beltRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.38, 0.025, 6, 36),
    createAdditiveBasicMaterial(profile.secondaryHex, 0.5),
  );
  beltRing.rotation.x = Math.PI / 2.4;
  group.add(beltRing);

  const stoneCount = Math.max(5, Math.min(10, profile.symmetryOrder));
  const stoneGeo = new THREE.DodecahedronGeometry(0.18, 0);
  for (let i = 0; i < stoneCount; i += 1) {
    const angle = (i / stoneCount) * Math.PI * 2;
    const stone = new THREE.Mesh(stoneGeo, stoneMat);
    stone.position.set(
      Math.cos(angle) * 1.38,
      Math.sin(angle) * 0.55,
      Math.sin(angle) * 1.25,
    );
    group.add(stone);
  }

  return group;
}

function buildBladeFanHalo(profile: DaoAvatarApotheosisProfile): THREE.Group {
  const group = new THREE.Group();
  group.name = 'halo_blade_fan';

  const bladeMat = createGlowStandardMaterial(
    profile.primaryHex,
    profile.secondaryHex,
    profile.emissiveIntensity,
    { metalness: 0.9, roughness: 0.12 },
  );

  const bladeCount = Math.max(6, Math.min(12, profile.symmetryOrder));
  const bladeGeo = new THREE.ConeGeometry(0.08, 1.05, 4);
  for (let i = 0; i < bladeCount; i += 1) {
    const t = i / Math.max(1, bladeCount - 1);
    const angle = (t - 0.5) * Math.PI * 1.15 + Math.PI / 2;
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.position.set(Math.cos(angle) * 1.32, Math.sin(angle) * 1.32, -0.15);
    blade.rotation.z = angle - Math.PI / 2;
    group.add(blade);
  }

  return group;
}

function buildWheelOfFateHalo(profile: DaoAvatarApotheosisProfile): THREE.Group {
  const group = new THREE.Group();
  group.name = 'halo_wheel_of_fate';

  const wheelMat = createGlowStandardMaterial(
    profile.primaryHex,
    profile.secondaryHex,
    profile.emissiveIntensity,
    { metalness: 0.85, roughness: 0.18 },
  );

  const outerRim = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.045, 8, 36), wheelMat);
  const innerHub = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 8, 24), wheelMat);
  group.add(outerRim, innerHub);

  const spokeCount = Math.max(6, Math.min(12, profile.symmetryOrder));
  const spokeGeo = new THREE.CylinderGeometry(0.022, 0.022, 2.68, 6);
  for (let i = 0; i < spokeCount / 2; i += 1) {
    const angle = (i / (spokeCount / 2)) * Math.PI;
    const spoke = new THREE.Mesh(spokeGeo, wheelMat);
    spoke.rotation.z = angle;
    group.add(spoke);
  }

  return group;
}

function buildTwinKarmaOrbsHalo(profile: DaoAvatarApotheosisProfile): THREE.Group {
  const group = new THREE.Group();
  group.name = 'halo_twin_karma_orbs';

  const trackMat = createAdditiveBasicMaterial(profile.primaryHex, 0.55);
  const track = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.025, 6, 36), trackMat);
  group.add(track);

  const yangMat = createGlowStandardMaterial('#f8fafc', '#ffffff', profile.emissiveIntensity);
  const yinMat = createGlowStandardMaterial(
    profile.primaryHex,
    profile.secondaryHex,
    profile.emissiveIntensity,
  );

  const orbGeo = new THREE.SphereGeometry(0.24, 14, 12);
  const yangOrb = new THREE.Mesh(orbGeo, yangMat);
  yangOrb.position.set(1.32, 0, 0);

  const yinOrb = new THREE.Mesh(orbGeo, yinMat);
  yinOrb.position.set(-1.32, 0, 0);

  group.add(yangOrb, yinOrb);
  return group;
}

function buildSpiritLotusHalo(profile: DaoAvatarApotheosisProfile): THREE.Group {
  const group = new THREE.Group();
  group.name = 'halo_spirit_lotus';

  const petalMat = createGlowStandardMaterial(
    profile.primaryHex,
    profile.secondaryHex,
    profile.emissiveIntensity,
    { transparent: true, opacity: 0.82, side: THREE.DoubleSide },
  );

  const petalCount = Math.max(6, Math.min(12, profile.symmetryOrder));
  const petalGeo = new THREE.ConeGeometry(0.26, 0.78, 4);
  for (let i = 0; i < petalCount; i += 1) {
    const angle = (i / petalCount) * Math.PI * 2;
    const petal = new THREE.Mesh(petalGeo, petalMat);
    petal.position.set(Math.cos(angle) * 0.88, -0.95, Math.sin(angle) * 0.88);
    petal.rotation.y = -angle;
    petal.rotation.z = 0.58;
    group.add(petal);
  }

  return group;
}

function buildVoidCoronaHalo(profile: DaoAvatarApotheosisProfile): THREE.Group {
  const group = new THREE.Group();
  group.name = 'halo_void_corona';

  const coreMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#090414'),
    emissive: new THREE.Color(profile.secondaryHex),
    emissiveIntensity: 0.75,
    roughness: 0.1,
    metalness: 0.95,
  });

  const accretionMat = createGlowStandardMaterial(
    profile.primaryHex,
    profile.secondaryHex,
    profile.emissiveIntensity,
    { additive: true, opacity: 0.9 },
  );

  const singularity = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), coreMat);
  singularity.position.set(0, 0.25, -0.35);

  const diskA = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.075, 10, 40), accretionMat);
  diskA.rotation.x = 0.55;
  const diskB = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.045, 8, 36), accretionMat);
  diskB.rotation.y = 0.65;

  group.add(singularity, diskA, diskB);
  return group;
}

function buildHaloByStyle(
  style: AvatarHaloStyle,
  profile: DaoAvatarApotheosisProfile,
): THREE.Group {
  switch (style) {
    case 'chronos_gears':
      return buildChronosGearsHalo(profile);
    case 'polyhedron_rift':
      return buildPolyhedronRiftHalo(profile);
    case 'living_wings':
      return buildLivingWingsHalo(profile);
    case 'reaper_shroud':
      return buildReaperShroudHalo(profile);
    case 'solar_halo':
      return buildSolarHalo(profile);
    case 'thunder_wreath':
      return buildThunderWreathHalo(profile);
    case 'orbiting_stones':
      return buildOrbitingStonesHalo(profile);
    case 'blade_fan':
      return buildBladeFanHalo(profile);
    case 'wheel_of_fate':
      return buildWheelOfFateHalo(profile);
    case 'twin_karma_orbs':
      return buildTwinKarmaOrbsHalo(profile);
    case 'spirit_lotus':
      return buildSpiritLotusHalo(profile);
    case 'void_corona':
      return buildVoidCoronaHalo(profile);
  }
}

function buildProceduralSecondaryRing(profile: DaoAvatarApotheosisProfile): THREE.Group {
  const ringGroup = new THREE.Group();
  ringGroup.name = AVATAR_SECONDARY_RING_NAME;

  const mat = createAdditiveBasicMaterial(profile.secondaryHex, 0.65);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.02, 6, 36), mat);
  ring.rotation.x = Math.PI / 3;
  ringGroup.add(ring);

  const nodeCount = Math.max(3, Math.min(12, profile.symmetryOrder));
  const nodeGeo = new THREE.OctahedronGeometry(0.08, 0);
  for (let i = 0; i < nodeCount; i += 1) {
    const angle = (i / nodeCount) * Math.PI * 2;
    const node = new THREE.Mesh(nodeGeo, mat);
    node.position.set(Math.cos(angle) * 1.62, Math.sin(angle) * 0.8, Math.sin(angle) * 1.38);
    ringGroup.add(node);
  }

  return ringGroup;
}

function buildAvatarAuraParticles(profile: DaoAvatarApotheosisProfile): THREE.Points {
  const count = Math.round(clampFinite(profile.auraParticleCount, 12, 48, 24));
  const positions = new Float32Array(count * 3);
  const seed = profile.lawId ?? 1;

  for (let i = 0; i < count; i += 1) {
    const theta = (i / count) * Math.PI * 2;
    const phi = (deterministicUnit(seed, i * 11 + 3) - 0.5) * Math.PI * 0.85;
    const r = 1.45 + deterministicUnit(seed, i * 17 + 7) * 0.65;
    positions[i * 3] = Math.cos(theta) * Math.cos(phi) * r;
    positions[i * 3 + 1] = Math.sin(phi) * r + 0.2;
    positions[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const material = new THREE.PointsMaterial({
    color: new THREE.Color(profile.secondaryHex),
    size: 0.12,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'avatar_aura_particles';
  return points;
}

export function buildDaoAvatar3DGroup(
  profile: DaoAvatarApotheosisProfile,
  planetRadius: number,
): THREE.Group {
  const root = new THREE.Group();
  root.name = DAO_AVATAR_APOTHEOSIS_ROOT_NAME;

  if (!profile || !profile.isManifested || !profile.haloStyle) {
    return root;
  }

  const safeRadius = clampFinite(planetRadius, 0.5, 10000, 1);
  const safeHaloScale = clampFinite(profile.haloScale, 1.0, 2.2, 1.0);
  const baseY = safeRadius * 1.48;
  const baseScale = safeRadius * 0.22 * safeHaloScale;

  root.position.set(0, baseY, 0);
  root.scale.setScalar(baseScale);
  root.userData = {
    baseY,
    baseScale,
    planetRadius: safeRadius,
  } satisfies AvatarRootUserData;

  // 1. Primary sovereign champion body
  const body = buildSovereignChampionBody(profile, 1);
  root.add(body);

  // 2. Trailing translucent afterimage echoes
  const echoCount = Math.round(clampFinite(profile.afterimageCount, 0, 3, 0));
  for (let e = 1; e <= echoCount; e += 1) {
    const echo = buildSovereignChampionBody(profile, 0.55 / e);
    echo.position.set((e % 2 === 0 ? -1 : 1) * 0.22 * e, -0.08 * e, -0.36 * e);
    echo.scale.setScalar(1 - e * 0.08);
    root.add(echo);
  }

  // 3. Specific 1-of-12 3D AvatarHaloStyle manifestation rig
  const haloRig = new THREE.Group();
  haloRig.name = AVATAR_HALO_RIG_NAME;
  haloRig.position.set(0, 0.35, -0.22);
  haloRig.add(buildHaloByStyle(profile.haloStyle, profile));
  root.add(haloRig);

  // 4. Secondary accent ring for procedural hybrid laws (13..3000)
  if ((profile.lawId ?? 0) > 12) {
    root.add(buildProceduralSecondaryRing(profile));
  }

  // 5. Lightweight mobile-safe aura particle cloud
  root.add(buildAvatarAuraParticles(profile));

  return root;
}

export function updateDaoAvatar3DGroup(
  group: THREE.Group,
  profile: DaoAvatarApotheosisProfile,
  elapsedSeconds: number,
): void {
  if (!group || !profile || !profile.isManifested || group.children.length === 0) {
    return;
  }

  const frame = evaluateAvatarAnimationFrame(profile, elapsedSeconds);
  const meta = group.userData as Partial<AvatarRootUserData> | undefined;
  const planetRadius =
    typeof meta?.planetRadius === 'number' && Number.isFinite(meta.planetRadius)
      ? meta.planetRadius
      : 1;
  const baseY =
    typeof meta?.baseY === 'number' && Number.isFinite(meta.baseY)
      ? meta.baseY
      : planetRadius * 1.48;
  const baseScale =
    typeof meta?.baseScale === 'number' && Number.isFinite(meta.baseScale)
      ? meta.baseScale
      : planetRadius * 0.22 * profile.haloScale;

  group.position.y = baseY + frame.hoverY * planetRadius;
  group.scale.setScalar(baseScale * frame.pulseScale);

  const haloRig = group.getObjectByName(AVATAR_HALO_RIG_NAME);
  if (haloRig) {
    if (profile.haloStyle === 'living_wings') {
      const leftWing = haloRig.getObjectByName(AVATAR_WING_LEFT_NAME);
      const rightWing = haloRig.getObjectByName(AVATAR_WING_RIGHT_NAME);
      if (leftWing) leftWing.rotation.y = frame.wingFlapRad;
      if (rightWing) rightWing.rotation.y = -frame.wingFlapRad;
    } else if (profile.haloStyle === 'spirit_lotus' || profile.haloStyle === 'orbiting_stones') {
      haloRig.rotation.y = frame.haloSpinRad;
    } else {
      haloRig.rotation.z = frame.haloSpinRad;
    }
  }

  const secondaryRing = group.getObjectByName(AVATAR_SECONDARY_RING_NAME);
  if (secondaryRing) {
    secondaryRing.rotation.y = frame.secondarySpinRad;
    secondaryRing.rotation.z = frame.secondarySpinRad * 0.5;
  }
}

export function disposeDaoAvatar3DGroup(group: THREE.Group): void {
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
