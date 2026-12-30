import * as THREE from 'three';
import {
  evaluateSpeciesBodyAnimation,
  type SpeciesBodyAnimationState,
  type SpeciesBodyEvolutionProfile,
} from './speciesBodyEvolution3DEngine';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const DEFAULT_BODY_HEX = '#785a46';
const DEFAULT_ARMOR_HEX = '#94a3b8';
const DEFAULT_ACCENT_HEX = '#38bdf8';
const DEFAULT_SECONDARY_HEX = '#7dd3fc';

/**
 * Reusable animation state buffer to guarantee zero per-frame allocations in `updateEvolvedSpecies3DGroup`.
 */
const _animState: SpeciesBodyAnimationState = {
  bobY: 0,
  breathScale: 1,
  wingFlapRad: 0,
  weaponOrbitRad: 0,
  crestSpinRad: 0,
};

interface CachedSpeciesRigRefs {
  torsoRig: THREE.Object3D | null;
  wingLeft: THREE.Object3D | null;
  wingRight: THREE.Object3D | null;
  floatingWeapon: THREE.Object3D | null;
  daoCrest: THREE.Object3D | null;
  baseScaleX: number;
  baseScaleY: number;
  baseScaleZ: number;
  baseWeaponY: number;
  weaponOrbitRadius: number;
}

function sanitizePositive(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return value;
}

function sanitizeNonNegative(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return value;
}

function sanitizeFinite(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return value;
}

function sanitizeHex(hex: unknown, fallback: string): string {
  if (typeof hex !== 'string') {
    return fallback;
  }
  const trimmed = hex.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : fallback;
}

function createBodyMaterial(hex: string, flatShading = true): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex),
    roughness: 0.78,
    metalness: 0.08,
    flatShading,
  });
}

function createArmorMaterial(
  hex: string,
  metalness = 0.82,
  roughness = 0.28,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex),
    roughness,
    metalness,
    flatShading: true,
  });
}

function createEmissiveMaterial(
  hex: string,
  emissiveIntensity: number,
  opacity = 1,
): THREE.MeshStandardMaterial {
  const transparent = opacity < 1;
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex),
    emissive: new THREE.Color(hex),
    emissiveIntensity,
    roughness: 0.22,
    metalness: 0.15,
    flatShading: true,
    transparent,
    opacity,
    depthWrite: !transparent,
  });
}

function addLimbs(
  torsoRig: THREE.Group,
  limbMat: THREE.Material,
  jointMat: THREE.Material,
  options: {
    legHeight: number;
    legRadius: number;
    armLength: number;
    armRadius: number;
    shoulderY: number;
    shoulderX: number;
    armPitchZ: number;
    armPitchX?: number;
  },
): void {
  const {
    legHeight,
    legRadius,
    armLength,
    armRadius,
    shoulderY,
    shoulderX,
    armPitchZ,
    armPitchX = 0,
  } = options;

  const legGeo = new THREE.CylinderGeometry(legRadius, legRadius * 0.82, legHeight, 6);
  const footGeo = new THREE.BoxGeometry(legRadius * 2.1, legRadius * 0.9, legRadius * 2.7);
  const armGeo = new THREE.CylinderGeometry(armRadius, armRadius * 0.78, armLength, 6);
  const jointGeo = new THREE.IcosahedronGeometry(armRadius * 1.15, 0);

  for (const side of [-1, 1] as const) {
    const legMesh = new THREE.Mesh(legGeo.clone(), limbMat);
    legMesh.position.set(side * (shoulderX * 0.45), legHeight * 0.5, 0);
    legMesh.castShadow = true;
    torsoRig.add(legMesh);

    const footMesh = new THREE.Mesh(footGeo.clone(), jointMat);
    footMesh.position.set(side * (shoulderX * 0.45), legRadius * 0.45, legRadius * 0.35);
    footMesh.castShadow = true;
    torsoRig.add(footMesh);

    const shoulderJoint = new THREE.Mesh(jointGeo.clone(), jointMat);
    shoulderJoint.position.set(side * shoulderX, shoulderY, 0);
    torsoRig.add(shoulderJoint);

    const armMesh = new THREE.Mesh(armGeo.clone(), limbMat);
    armMesh.position.set(
      side * (shoulderX + Math.sin(armPitchZ) * armLength * 0.45),
      shoulderY - Math.cos(armPitchZ) * armLength * 0.45,
      Math.sin(armPitchX) * armLength * 0.3,
    );
    armMesh.rotation.z = side * armPitchZ;
    armMesh.rotation.x = armPitchX;
    armMesh.castShadow = true;
    torsoRig.add(armMesh);
  }

  legGeo.dispose();
  footGeo.dispose();
  armGeo.dispose();
  jointGeo.dispose();
}

function buildPrimordialBeastRig(
  torsoRig: THREE.Group,
  bodyHex: string,
  armorHex: string,
  accentHex: string,
  emissiveIntensity: number,
): void {
  const skinMat = createBodyMaterial(bodyHex, true);
  const stoneMat = createArmorMaterial(armorHex, 0.1, 0.88);
  const woodMat = createBodyMaterial('#5c3d28', true);
  const eyeMat = createEmissiveMaterial(accentHex, Math.max(0.25, emissiveIntensity));

  // Hunched organic chest & back spine
  const torsoMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.27, 0), skinMat);
  torsoMesh.scale.set(1.05, 1.25, 0.92);
  torsoMesh.position.set(0, 0.68, 0.02);
  torsoMesh.castShadow = true;
  torsoRig.add(torsoMesh);

  const spineRidge = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 5), stoneMat);
  spineRidge.rotation.x = -Math.PI * 0.38;
  spineRidge.position.set(0, 0.85, -0.18);
  torsoRig.add(spineRidge);

  // Beast head + heavy brow/snout
  const headMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 0), skinMat);
  headMesh.position.set(0, 1.03, 0.12);
  headMesh.castShadow = true;
  torsoRig.add(headMesh);

  const snoutMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.14), stoneMat);
  snoutMesh.position.set(0, 0.98, 0.25);
  torsoRig.add(snoutMesh);

  const eyeGeo = new THREE.BoxGeometry(0.04, 0.03, 0.03);
  for (const side of [-1, 1] as const) {
    const eye = new THREE.Mesh(eyeGeo.clone(), eyeMat);
    eye.position.set(side * 0.06, 1.05, 0.26);
    torsoRig.add(eye);
  }
  eyeGeo.dispose();

  addLimbs(torsoRig, skinMat, stoneMat, {
    legHeight: 0.44,
    legRadius: 0.075,
    armLength: 0.46,
    armRadius: 0.065,
    shoulderY: 0.82,
    shoulderX: 0.27,
    armPitchZ: 0.26,
    armPitchX: 0.22,
  });

  // Crude stone club held in right hand
  const clubGroup = new THREE.Group();
  clubGroup.name = 'species_club_prop';
  clubGroup.position.set(0.36, 0.44, 0.22);
  clubGroup.rotation.set(0.75, 0, -0.22);

  const clubHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.42, 6), woodMat);
  clubHandle.position.y = 0.12;
  clubGroup.add(clubHandle);

  const clubHead = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), stoneMat);
  clubHead.scale.set(1, 1.3, 1);
  clubHead.position.y = 0.36;
  clubGroup.add(clubHead);

  torsoRig.add(clubGroup);
}

function buildTribalWarriorRig(
  torsoRig: THREE.Group,
  bodyHex: string,
  armorHex: string,
  accentHex: string,
  emissiveIntensity: number,
): void {
  const skinMat = createBodyMaterial(bodyHex, true);
  const bronzeMat = createArmorMaterial(armorHex, 0.72, 0.36);
  const accentMat = createEmissiveMaterial(accentHex, Math.max(0.35, emissiveIntensity));
  const shaftMat = createBodyMaterial('#6b4423', true);

  // Upright muscular torso + tribal belt
  const torsoMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.5, 7), skinMat);
  torsoMesh.position.set(0, 0.78, 0);
  torsoMesh.castShadow = true;
  torsoRig.add(torsoMesh);

  const beltMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.18, 0.1, 7), bronzeMat);
  beltMesh.position.set(0, 0.56, 0);
  torsoRig.add(beltMesh);

  // Head + tribal feather/horn crest
  const headMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), skinMat);
  headMesh.position.set(0, 1.18, 0);
  headMesh.castShadow = true;
  torsoRig.add(headMesh);

  const warCrest = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 5), accentMat);
  warCrest.position.set(0, 1.38, -0.02);
  warCrest.rotation.x = -0.2;
  torsoRig.add(warCrest);

  // Bronze shoulder pauldrons
  const pauldronGeo = new THREE.ConeGeometry(0.13, 0.16, 6);
  for (const side of [-1, 1] as const) {
    const pauldron = new THREE.Mesh(pauldronGeo.clone(), bronzeMat);
    pauldron.position.set(side * 0.26, 0.99, 0);
    pauldron.rotation.z = -side * 0.55;
    pauldron.castShadow = true;
    torsoRig.add(pauldron);
  }
  pauldronGeo.dispose();

  addLimbs(torsoRig, skinMat, bronzeMat, {
    legHeight: 0.52,
    legRadius: 0.068,
    armLength: 0.44,
    armRadius: 0.055,
    shoulderY: 0.94,
    shoulderX: 0.25,
    armPitchZ: 0.18,
  });

  // Primitive spear held upright at right side
  const spearGroup = new THREE.Group();
  spearGroup.name = 'species_spear_prop';
  spearGroup.position.set(0.34, 0.68, 0.12);
  spearGroup.rotation.set(0.12, 0, -0.08);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.35, 6), shaftMat);
  spearGroup.add(shaft);

  const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 4), bronzeMat);
  spearTip.position.y = 0.78;
  spearGroup.add(spearTip);

  torsoRig.add(spearGroup);
}

function buildArmoredVanguardRig(
  torsoRig: THREE.Group,
  bodyHex: string,
  armorHex: string,
  accentHex: string,
  emissiveIntensity: number,
): void {
  const underSuitMat = createBodyMaterial(bodyHex, true);
  const plateMat = createArmorMaterial(armorHex, 0.88, 0.24);
  const visorMat = createEmissiveMaterial(accentHex, Math.max(0.65, emissiveIntensity));

  // Armored chest & core plate
  const chestMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.26), plateMat);
  chestMesh.position.set(0, 0.84, 0);
  chestMesh.castShadow = true;
  torsoRig.add(chestMesh);

  const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), visorMat);
  chestCore.position.set(0, 0.88, 0.14);
  torsoRig.add(chestCore);

  const waistMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.18, 6), underSuitMat);
  waistMesh.position.set(0, 0.56, 0);
  torsoRig.add(waistMesh);

  // Armored helmet + glowing visor
  const helmetMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), plateMat);
  helmetMesh.scale.set(0.95, 1.15, 1.05);
  helmetMesh.position.set(0, 1.24, 0);
  helmetMesh.castShadow = true;
  torsoRig.add(helmetMesh);

  const visorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.055, 0.12), visorMat);
  visorMesh.position.set(0, 1.24, 0.11);
  torsoRig.add(visorMesh);

  // Heavy angular shoulder pauldrons
  const pauldronGeo = new THREE.BoxGeometry(0.2, 0.16, 0.24);
  for (const side of [-1, 1] as const) {
    const pauldron = new THREE.Mesh(pauldronGeo.clone(), plateMat);
    pauldron.position.set(side * 0.28, 1.04, 0);
    pauldron.rotation.z = -side * 0.25;
    pauldron.castShadow = true;
    torsoRig.add(pauldron);
  }
  pauldronGeo.dispose();

  addLimbs(torsoRig, underSuitMat, plateMat, {
    legHeight: 0.54,
    legRadius: 0.072,
    armLength: 0.46,
    armRadius: 0.06,
    shoulderY: 0.98,
    shoulderX: 0.28,
    armPitchZ: 0.18,
  });

  // Energy blade mounted to right forearm
  const bladeGroup = new THREE.Group();
  bladeGroup.name = 'species_energy_blade_prop';
  bladeGroup.position.set(0.37, 0.62, 0.24);
  bladeGroup.rotation.set(Math.PI * 0.36, 0, -0.1);

  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.2, 6), plateMat);
  bladeGroup.add(hilt);

  const energyEdge = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.68, 0.09), visorMat);
  energyEdge.position.y = 0.42;
  bladeGroup.add(energyEdge);

  torsoRig.add(bladeGroup);
}

function buildCrystallineAscendantRig(
  torsoRig: THREE.Group,
  bodyHex: string,
  armorHex: string,
  accentHex: string,
  secondaryHex: string,
  emissiveIntensity: number,
): void {
  const crystalBodyMat = createArmorMaterial(bodyHex, 0.35, 0.22);
  const crystalShardMat = createEmissiveMaterial(armorHex, Math.max(0.75, emissiveIntensity * 0.8), 0.92);
  const coreGlowMat = createEmissiveMaterial(accentHex, Math.max(0.9, emissiveIntensity));
  const secondaryMat = createEmissiveMaterial(secondaryHex, Math.max(0.7, emissiveIntensity * 0.85));

  // Faceted crystal torso
  const torsoMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), crystalBodyMat);
  torsoMesh.scale.set(0.95, 1.38, 0.82);
  torsoMesh.position.set(0, 0.84, 0);
  torsoMesh.castShadow = true;
  torsoRig.add(torsoMesh);

  const innerCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), coreGlowMat);
  innerCrystal.position.set(0, 0.88, 0.12);
  torsoRig.add(innerCrystal);

  // Faceted head + crown spire
  const headMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), crystalShardMat);
  headMesh.scale.set(0.88, 1.25, 0.9);
  headMesh.position.set(0, 1.34, 0);
  torsoRig.add(headMesh);

  const crownSpire = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 4), secondaryMat);
  crownSpire.position.set(0, 1.56, 0);
  torsoRig.add(crownSpire);

  // Shoulder crystal spires
  const spireGeo = new THREE.ConeGeometry(0.08, 0.32, 4);
  for (const side of [-1, 1] as const) {
    const spire = new THREE.Mesh(spireGeo.clone(), crystalShardMat);
    spire.position.set(side * 0.28, 1.08, 0);
    spire.rotation.z = -side * 0.45;
    torsoRig.add(spire);
  }
  spireGeo.dispose();

  addLimbs(torsoRig, crystalBodyMat, crystalShardMat, {
    legHeight: 0.56,
    legRadius: 0.062,
    armLength: 0.48,
    armRadius: 0.052,
    shoulderY: 1.0,
    shoulderX: 0.27,
    armPitchZ: 0.22,
  });
}

function buildCelestialSovereignRig(
  torsoRig: THREE.Group,
  bodyHex: string,
  armorHex: string,
  accentHex: string,
  secondaryHex: string,
  emissiveIntensity: number,
): void {
  const mantleMat = createArmorMaterial(bodyHex, 0.55, 0.35);
  const goldMat = createArmorMaterial(armorHex, 0.92, 0.18);
  const radiantMat = createEmissiveMaterial(accentHex, Math.max(1.0, emissiveIntensity));
  const etherMat = createEmissiveMaterial(secondaryHex, Math.max(0.85, emissiveIntensity * 0.85), 0.88);

  // Transcendent sovereign chest & glowing core
  const torsoMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.14, 0.58, 6), mantleMat);
  torsoMesh.position.set(0, 0.86, 0);
  torsoMesh.castShadow = true;
  torsoRig.add(torsoMesh);

  const sovereignCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), radiantMat);
  sovereignCore.position.set(0, 0.92, 0.14);
  torsoRig.add(sovereignCore);

  // Sovereign collar / shoulder mantle
  const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.038, 6, 8), goldMat);
  collarRing.rotation.x = Math.PI * 0.48;
  collarRing.position.set(0, 1.12, 0);
  torsoRig.add(collarRing);

  // Sovereign head + celestial crown
  const headMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), goldMat);
  headMesh.position.set(0, 1.34, 0);
  torsoRig.add(headMesh);

  const crownArc = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), radiantMat);
  crownArc.scale.set(1.4, 0.8, 0.7);
  crownArc.position.set(0, 1.54, 0.03);
  torsoRig.add(crownArc);

  addLimbs(torsoRig, mantleMat, goldMat, {
    legHeight: 0.58,
    legRadius: 0.06,
    armLength: 0.5,
    armRadius: 0.05,
    shoulderY: 1.04,
    shoulderX: 0.28,
    armPitchZ: 0.24,
  });

  // Twin articulated energy wing panels
  const primaryFeatherGeo = new THREE.BoxGeometry(0.54, 0.14, 0.03);
  const secondaryFeatherGeo = new THREE.BoxGeometry(0.42, 0.1, 0.025);

  for (const side of [-1, 1] as const) {
    const wingGroup = new THREE.Group();
    wingGroup.name = side < 0 ? 'species_wing_left' : 'species_wing_right';
    wingGroup.position.set(side * 0.22, 1.06, -0.14);

    const upperPanel = new THREE.Mesh(primaryFeatherGeo.clone(), radiantMat);
    upperPanel.position.set(side * 0.28, 0.18, -0.04);
    upperPanel.rotation.z = side * 0.34;
    wingGroup.add(upperPanel);

    const midPanel = new THREE.Mesh(secondaryFeatherGeo.clone(), etherMat);
    midPanel.position.set(side * 0.25, 0.02, -0.06);
    midPanel.rotation.z = side * 0.12;
    wingGroup.add(midPanel);

    const lowerPanel = new THREE.Mesh(secondaryFeatherGeo.clone(), goldMat);
    lowerPanel.position.set(side * 0.2, -0.14, -0.05);
    lowerPanel.rotation.z = -side * 0.14;
    wingGroup.add(lowerPanel);

    torsoRig.add(wingGroup);
  }

  primaryFeatherGeo.dispose();
  secondaryFeatherGeo.dispose();
}

function buildFloatingWeaponGroup(
  armorHex: string,
  accentHex: string,
  secondaryHex: string,
  emissiveIntensity: number,
  orbitRadius: number,
  baseWeaponY: number,
): THREE.Group {
  const weaponGroup = new THREE.Group();
  weaponGroup.name = 'species_floating_weapon';
  weaponGroup.position.set(orbitRadius, baseWeaponY, 0);

  const hiltMat = createArmorMaterial(armorHex, 0.9, 0.2);
  const bladeMat = createEmissiveMaterial(accentHex, Math.max(0.95, emissiveIntensity));
  const runeMat = createEmissiveMaterial(secondaryHex, Math.max(0.8, emissiveIntensity * 0.85));

  const blade = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), bladeMat);
  blade.scale.set(0.55, 3.6, 0.22);
  blade.position.y = 0.22;
  weaponGroup.add(blade);

  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.06), hiltMat);
  guard.position.y = -0.04;
  weaponGroup.add(guard);

  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), runeMat);
  pommel.position.y = -0.18;
  weaponGroup.add(pommel);

  return weaponGroup;
}

function buildDaoHaloCrestGroup(
  accentHex: string,
  secondaryHex: string,
  emissiveIntensity: number,
): THREE.Group {
  const crestGroup = new THREE.Group();
  crestGroup.name = 'species_dao_crest';
  crestGroup.position.set(0, 1.16, -0.26);

  const outerMat = createEmissiveMaterial(accentHex, Math.max(0.75, emissiveIntensity));
  const innerMat = createEmissiveMaterial(secondaryHex, Math.max(0.65, emissiveIntensity * 0.85));

  // Geometric octagonal Dao halo ring
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.026, 6, 12), outerMat);
  crestGroup.add(outerRing);

  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.018, 5, 8), innerMat);
  crestGroup.add(innerRing);

  // 4 cardinal Dao nodes on the outer halo
  const nodeGeo = new THREE.OctahedronGeometry(0.045, 0);
  const nodeOffsets: readonly [number, number][] = [
    [0, 0.42],
    [0.42, 0],
    [0, -0.42],
    [-0.42, 0],
  ];
  for (const [nx, ny] of nodeOffsets) {
    const node = new THREE.Mesh(nodeGeo.clone(), innerMat);
    node.position.set(nx, ny, 0);
    crestGroup.add(node);
  }
  nodeGeo.dispose();

  return crestGroup;
}

/**
 * Builds a low-poly, mobile-safe Three.js Group representing an evolved species body
 * tailored to the computed `SpeciesBodyEvolutionProfile`.
 */
export function buildEvolvedSpecies3DGroup(
  profile: SpeciesBodyEvolutionProfile,
  unitScale = 1,
): THREE.Group {
  const safeUnitScale = sanitizePositive(unitScale, 1);
  const safeHoverHeight = sanitizeNonNegative(profile?.hoverHeight, 0);
  const safePitchRad = sanitizeFinite(profile?.posturePitchRad, 0);
  const safeHeightScale = sanitizePositive(profile?.heightScale, 1);
  const safeShoulderScale = sanitizePositive(profile?.shoulderWidthScale, 1);
  const safeEmissive = sanitizeNonNegative(profile?.emissiveIntensity, 0.5);

  const bodyHex = sanitizeHex(profile?.bodyBaseHex, DEFAULT_BODY_HEX);
  const armorHex = sanitizeHex(profile?.armorHex, DEFAULT_ARMOR_HEX);
  const accentHex = sanitizeHex(profile?.daoAccentHex, DEFAULT_ACCENT_HEX);
  const secondaryHex = sanitizeHex(profile?.daoSecondaryHex, DEFAULT_SECONDARY_HEX);

  const root = new THREE.Group();
  root.name = 'evolved_species_body_root';
  root.scale.setScalar(safeUnitScale);
  root.position.y = safeHoverHeight;
  root.userData.baseHoverY = safeHoverHeight;
  root.userData.formTier = profile?.formTier ?? 'primordial_beast';

  const torsoRig = new THREE.Group();
  torsoRig.name = 'species_torso_rig';
  torsoRig.rotation.x = safePitchRad;
  torsoRig.scale.set(safeShoulderScale, safeHeightScale, safeShoulderScale);
  torsoRig.userData.baseScaleX = safeShoulderScale;
  torsoRig.userData.baseScaleY = safeHeightScale;
  torsoRig.userData.baseScaleZ = safeShoulderScale;
  root.add(torsoRig);

  let wingLeft: THREE.Object3D | null = null;
  let wingRight: THREE.Object3D | null = null;
  let floatingWeapon: THREE.Object3D | null = null;
  let daoCrest: THREE.Object3D | null = null;

  switch (profile?.formTier) {
    case 'tribal_warrior':
      buildTribalWarriorRig(torsoRig, bodyHex, armorHex, accentHex, safeEmissive);
      break;
    case 'armored_vanguard':
      buildArmoredVanguardRig(torsoRig, bodyHex, armorHex, accentHex, safeEmissive);
      break;
    case 'crystalline_ascendant':
      buildCrystallineAscendantRig(
        torsoRig,
        bodyHex,
        armorHex,
        accentHex,
        secondaryHex,
        safeEmissive,
      );
      break;
    case 'celestial_sovereign':
      buildCelestialSovereignRig(
        torsoRig,
        bodyHex,
        armorHex,
        accentHex,
        secondaryHex,
        safeEmissive,
      );
      wingLeft = torsoRig.getObjectByName('species_wing_left') ?? null;
      wingRight = torsoRig.getObjectByName('species_wing_right') ?? null;
      break;
    case 'primordial_beast':
    default:
      buildPrimordialBeastRig(torsoRig, bodyHex, armorHex, accentHex, safeEmissive);
      break;
  }

  // Ensure wings exist if explicitly requested on a custom profile outside celestial_sovereign
  if (profile?.hasEnergyWings && (!wingLeft || !wingRight)) {
    const wingMat = createEmissiveMaterial(accentHex, Math.max(0.85, safeEmissive), 0.88);
    const wingGeo = new THREE.BoxGeometry(0.46, 0.14, 0.03);
    for (const side of [-1, 1] as const) {
      const wingName = side < 0 ? 'species_wing_left' : 'species_wing_right';
      if (!torsoRig.getObjectByName(wingName)) {
        const wingGroup = new THREE.Group();
        wingGroup.name = wingName;
        wingGroup.position.set(side * 0.22, 1.04, -0.14);
        const panel = new THREE.Mesh(wingGeo.clone(), wingMat);
        panel.position.set(side * 0.24, 0.08, -0.04);
        panel.rotation.z = side * 0.22;
        wingGroup.add(panel);
        torsoRig.add(wingGroup);
      }
    }
    wingGeo.dispose();
    wingLeft = torsoRig.getObjectByName('species_wing_left') ?? null;
    wingRight = torsoRig.getObjectByName('species_wing_right') ?? null;
  }

  const weaponOrbitRadius = 0.68;
  const baseWeaponY = 1.02;
  const shouldMountFloatingWeapon =
    profile?.formTier === 'crystalline_ascendant' ||
    profile?.formTier === 'celestial_sovereign' ||
    Boolean(profile?.hasFloatingWeapon);

  if (shouldMountFloatingWeapon) {
    floatingWeapon = buildFloatingWeaponGroup(
      armorHex,
      accentHex,
      secondaryHex,
      safeEmissive,
      weaponOrbitRadius,
      baseWeaponY,
    );
    root.add(floatingWeapon);
  }

  if (profile?.hasDaoHaloCrest) {
    daoCrest = buildDaoHaloCrestGroup(accentHex, secondaryHex, safeEmissive);
    torsoRig.add(daoCrest);
  }

  const rigRefs: CachedSpeciesRigRefs = {
    torsoRig,
    wingLeft,
    wingRight,
    floatingWeapon,
    daoCrest,
    baseScaleX: safeShoulderScale,
    baseScaleY: safeHeightScale,
    baseScaleZ: safeShoulderScale,
    baseWeaponY,
    weaponOrbitRadius,
  };
  root.userData.rigRefs = rigRefs;

  return root;
}

/**
 * Updates the evolved species 3D group per frame using `evaluateSpeciesBodyAnimation`
 * with zero per-frame object allocations.
 */
export function updateEvolvedSpecies3DGroup(
  group: THREE.Group,
  profile: SpeciesBodyEvolutionProfile,
  elapsedSeconds: number,
): void {
  if (!group) {
    return;
  }

  const t = sanitizeFinite(elapsedSeconds, 0);
  const anim = evaluateSpeciesBodyAnimation(profile, t, _animState);

  group.position.y = anim.bobY;

  const refs = group.userData.rigRefs as CachedSpeciesRigRefs | undefined;
  const torsoRig = refs ? refs.torsoRig : (group.getObjectByName('species_torso_rig') ?? null);

  if (torsoRig) {
    const baseScaleX = refs
      ? refs.baseScaleX
      : sanitizePositive(torsoRig.userData.baseScaleX ?? profile?.shoulderWidthScale, 1);
    const baseScaleY = refs
      ? refs.baseScaleY
      : sanitizePositive(torsoRig.userData.baseScaleY ?? profile?.heightScale, 1);
    const baseScaleZ = refs
      ? refs.baseScaleZ
      : sanitizePositive(torsoRig.userData.baseScaleZ ?? profile?.shoulderWidthScale, 1);

    torsoRig.scale.set(
      baseScaleX * anim.breathScale,
      baseScaleY * (1 + (anim.breathScale - 1) * 0.5),
      baseScaleZ * anim.breathScale,
    );
  }

  const wingLeft = refs ? refs.wingLeft : (group.getObjectByName('species_wing_left') ?? null);
  const wingRight = refs ? refs.wingRight : (group.getObjectByName('species_wing_right') ?? null);
  if (wingLeft) {
    wingLeft.rotation.y = 0.2 + anim.wingFlapRad;
    wingLeft.rotation.z = 0.08 + anim.wingFlapRad * 0.35;
  }
  if (wingRight) {
    wingRight.rotation.y = -0.2 - anim.wingFlapRad;
    wingRight.rotation.z = -0.08 - anim.wingFlapRad * 0.35;
  }

  const floatingWeapon = refs
    ? refs.floatingWeapon
    : (group.getObjectByName('species_floating_weapon') ?? null);
  if (floatingWeapon) {
    const orbitRadius = refs ? refs.weaponOrbitRadius : 0.68;
    const baseWeaponY = refs ? refs.baseWeaponY : 1.02;
    floatingWeapon.position.x = Math.cos(anim.weaponOrbitRad) * orbitRadius;
    floatingWeapon.position.z = Math.sin(anim.weaponOrbitRad) * orbitRadius;
    floatingWeapon.position.y = baseWeaponY + Math.sin(t * 2.2) * 0.06;
    floatingWeapon.rotation.y = -anim.weaponOrbitRad + Math.PI * 0.5;
  }

  const daoCrest = refs ? refs.daoCrest : (group.getObjectByName('species_dao_crest') ?? null);
  if (daoCrest) {
    daoCrest.rotation.z = anim.crestSpinRad;
  }
}

/**
 * Traverses the group and cleanly disposes every Mesh/Line/Points geometry and material
 * (handling both single materials and material arrays) to prevent WebGL resource leaks.
 */
export function disposeEvolvedSpecies3DGroup(group: THREE.Group): void {
  if (!group) {
    return;
  }

  const disposedGeometries = new Set<THREE.BufferGeometry>();
  const disposedMaterials = new Set<THREE.Material>();

  group.traverse((object) => {
    if (
      object instanceof THREE.Mesh ||
      object instanceof THREE.Line ||
      object instanceof THREE.Points
    ) {
      const geometry = object.geometry;
      if (geometry && !disposedGeometries.has(geometry)) {
        disposedGeometries.add(geometry);
        geometry.dispose();
      }

      const material = object.material;
      if (Array.isArray(material)) {
        for (let i = 0; i < material.length; i += 1) {
          const mat = material[i];
          if (mat && !disposedMaterials.has(mat)) {
            disposedMaterials.add(mat);
            mat.dispose();
          }
        }
      } else if (material && !disposedMaterials.has(material)) {
        disposedMaterials.add(material);
        material.dispose();
      }
    }
  });
}
