import * as THREE from 'three';
import type {
  SettlementAnchor3D,
  VisualEvolution3DProfile,
} from './visualEvolution3DEngine';

export const VISUAL_EVOLUTION_ROOT_NAME = 'visual_evolution_settlements_root';

const UP_VECTOR = new THREE.Vector3(0, 1, 0);

type EvolutionAnimRole = 'beacon_core' | 'floating_citadel' | 'sky_halo';

interface EvolutionAnimUserData {
  animRole: EvolutionAnimRole;
  baseY?: number;
  bobAmplitude?: number;
  phaseOffset?: number;
  spinSpeed?: number;
  baseScale?: number;
}

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, value));
}

function sphericalNormalFromLatLon(latDeg: number, lonDeg: number): THREE.Vector3 {
  const latRad = THREE.MathUtils.degToRad(clampFinite(latDeg, -89, 89, 0));
  const lonRad = THREE.MathUtils.degToRad(clampFinite(lonDeg, -180, 180, 0));
  const cosLat = Math.cos(latRad);
  return new THREE.Vector3(
    cosLat * Math.cos(lonRad),
    Math.sin(latRad),
    cosLat * Math.sin(lonRad),
  ).normalize();
}

function createStructureMaterial(
  colorHex: string,
  emissiveHex: string,
  emissiveIntensity: number,
  options?: {
    roughness?: number;
    metalness?: number;
    transparent?: boolean;
    opacity?: number;
  },
): THREE.MeshStandardMaterial {
  const transparent =
    options?.transparent ?? (options?.opacity !== undefined && options.opacity < 1);
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex),
    emissive: new THREE.Color(emissiveHex),
    emissiveIntensity: clampFinite(emissiveIntensity, 0.05, 2.5, 0.4),
    roughness: options?.roughness ?? 0.55,
    metalness: options?.metalness ?? 0.35,
    transparent,
    opacity: options?.opacity ?? 1,
    fog: false,
  });
}

function createBeaconMaterial(
  glowHex: string,
  intensity: number,
  opacity = 0.9,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(glowHex),
    emissive: new THREE.Color(glowHex),
    emissiveIntensity: clampFinite(intensity, 0.4, 2.6, 1.2),
    roughness: 0.18,
    metalness: 0.3,
    transparent: opacity < 1,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
}

function buildPrimordialSettlement(
  anchor: SettlementAnchor3D,
  profile: VisualEvolution3DProfile,
  unitSize: number,
  structureMat: THREE.MeshStandardMaterial,
  beaconMat: THREE.MeshStandardMaterial,
  phaseOffset: number,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `primordial_${anchor.id}`;

  const hutHeight = unitSize * 0.72 * profile.spireHeightScale;
  const hutRadius = unitSize * 0.38;
  const hutGeo = new THREE.ConeGeometry(hutRadius, hutHeight, 5);

  const offsets: ReadonlyArray<[number, number]> = [
    [-unitSize * 0.48, -unitSize * 0.32],
    [unitSize * 0.48, -unitSize * 0.28],
    [0, unitSize * 0.52],
  ];

  for (let i = 0; i < offsets.length; i += 1) {
    const [ox, oz] = offsets[i];
    const hut = new THREE.Mesh(hutGeo, structureMat);
    hut.position.set(ox, hutHeight * 0.5, oz);
    hut.rotation.y = i * 1.1;
    group.add(hut);
  }

  // Warm glowing campfire core at center
  const fireGeo = new THREE.OctahedronGeometry(unitSize * 0.26, 0);
  const fireCore = new THREE.Mesh(fireGeo, beaconMat);
  fireCore.name = 'beacon_campfire';
  fireCore.position.set(0, unitSize * 0.28, 0);
  fireCore.userData = {
    animRole: 'beacon_core',
    baseScale: 1,
    phaseOffset,
  } satisfies EvolutionAnimUserData;
  group.add(fireCore);

  return group;
}

function buildStoneCitadelSettlement(
  anchor: SettlementAnchor3D,
  profile: VisualEvolution3DProfile,
  unitSize: number,
  structureMat: THREE.MeshStandardMaterial,
  beaconMat: THREE.MeshStandardMaterial,
  phaseOffset: number,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `stone_citadel_${anchor.id}`;

  const hScale = profile.spireHeightScale;
  const baseTierH = unitSize * 0.42 * hScale;
  const midTierH = unitSize * 0.36 * hScale;
  const topTierH = unitSize * 0.32 * hScale;

  const baseBlock = new THREE.Mesh(
    new THREE.BoxGeometry(unitSize * 1.15, baseTierH, unitSize * 1.15),
    structureMat,
  );
  baseBlock.position.y = baseTierH * 0.5;

  const midBlock = new THREE.Mesh(
    new THREE.BoxGeometry(unitSize * 0.78, midTierH, unitSize * 0.78),
    structureMat,
  );
  midBlock.position.y = baseTierH + midTierH * 0.5;

  const topBlock = new THREE.Mesh(
    new THREE.BoxGeometry(unitSize * 0.46, topTierH, unitSize * 0.46),
    structureMat,
  );
  topBlock.position.y = baseTierH + midTierH + topTierH * 0.5;

  const torchY = baseTierH + midTierH + topTierH + unitSize * 0.22;
  const templeTorch = new THREE.Mesh(
    new THREE.OctahedronGeometry(unitSize * 0.24, 0),
    beaconMat,
  );
  templeTorch.name = 'beacon_temple_torch';
  templeTorch.position.y = torchY;
  templeTorch.userData = {
    animRole: 'beacon_core',
    baseScale: 1,
    phaseOffset,
  } satisfies EvolutionAnimUserData;

  group.add(baseBlock, midBlock, topBlock, templeTorch);
  return group;
}

function buildIndustrialNexusSettlement(
  anchor: SettlementAnchor3D,
  profile: VisualEvolution3DProfile,
  unitSize: number,
  structureMat: THREE.MeshStandardMaterial,
  beaconMat: THREE.MeshStandardMaterial,
  phaseOffset: number,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `industrial_nexus_${anchor.id}`;

  const hScale = profile.spireHeightScale;
  const domeRadius = unitSize * 0.48;
  const domeCore = new THREE.Mesh(
    new THREE.SphereGeometry(domeRadius, 10, 8),
    beaconMat,
  );
  domeCore.name = 'beacon_energy_dome';
  domeCore.position.y = domeRadius * 0.55;
  domeCore.userData = {
    animRole: 'beacon_core',
    baseScale: 1,
    phaseOffset,
  } satisfies EvolutionAnimUserData;
  group.add(domeCore);

  const towerH = unitSize * 0.95 * hScale;
  const towerGeo = new THREE.CylinderGeometry(
    unitSize * 0.14,
    unitSize * 0.2,
    towerH,
    6,
  );
  const towerAngles = [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3];
  for (let i = 0; i < towerAngles.length; i += 1) {
    const ang = towerAngles[i];
    const dist = unitSize * 0.62;
    const tower = new THREE.Mesh(towerGeo, structureMat);
    tower.position.set(Math.cos(ang) * dist, towerH * 0.5, Math.sin(ang) * dist);
    group.add(tower);
  }

  return group;
}

function buildCrystalAscensionSettlement(
  anchor: SettlementAnchor3D,
  profile: VisualEvolution3DProfile,
  unitSize: number,
  structureMat: THREE.MeshStandardMaterial,
  beaconMat: THREE.MeshStandardMaterial,
  phaseOffset: number,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `crystal_ascension_${anchor.id}`;

  const mainSpireH = unitSize * 1.45 * profile.spireHeightScale;
  const mainSpire = new THREE.Mesh(
    new THREE.ConeGeometry(unitSize * 0.32, mainSpireH, 6),
    beaconMat,
  );
  mainSpire.name = 'beacon_crystal_spire';
  mainSpire.position.y = mainSpireH * 0.5;
  mainSpire.userData = {
    animRole: 'beacon_core',
    baseScale: 1,
    phaseOffset,
  } satisfies EvolutionAnimUserData;
  group.add(mainSpire);

  const subSpireH = mainSpireH * 0.58;
  const subSpireGeo = new THREE.ConeGeometry(unitSize * 0.18, subSpireH, 5);
  for (let i = 0; i < 4; i += 1) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const subSpire = new THREE.Mesh(subSpireGeo, structureMat);
    subSpire.position.set(
      Math.cos(ang) * unitSize * 0.46,
      subSpireH * 0.45,
      Math.sin(ang) * unitSize * 0.46,
    );
    subSpire.rotation.z = (i % 2 === 0 ? -1 : 1) * 0.15;
    group.add(subSpire);
  }

  return group;
}

function buildCelestialSkyCitySettlement(
  anchor: SettlementAnchor3D,
  profile: VisualEvolution3DProfile,
  planetRadius: number,
  unitSize: number,
  structureMat: THREE.MeshStandardMaterial,
  beaconMat: THREE.MeshStandardMaterial,
  phaseOffset: number,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `celestial_skycity_${anchor.id}`;

  // Grounded crystal anchor base on the planet surface
  const basePedestalH = unitSize * 0.55;
  const basePedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(unitSize * 0.36, unitSize * 0.52, basePedestalH, 6),
    structureMat,
  );
  basePedestal.position.y = basePedestalH * 0.5;
  group.add(basePedestal);

  const hoverAltitude =
    planetRadius * Math.max(0.14, anchor.floatingAltitude || 0.18);

  // Vertical glowing energy tether pillar connecting ground pedestal to floating sky-citadel
  const beamPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(unitSize * 0.08, unitSize * 0.12, hoverAltitude, 6),
    beaconMat,
  );
  beamPillar.name = 'beacon_sky_beam';
  beamPillar.position.y = hoverAltitude * 0.5;
  group.add(beamPillar);

  // Floating Sky-Citadel hovering at planetRadius * (1 + anchor.floatingAltitude)
  const floatingCitadel = new THREE.Group();
  floatingCitadel.name = `floating_citadel_${anchor.id}`;
  floatingCitadel.position.y = hoverAltitude;
  floatingCitadel.userData = {
    animRole: 'floating_citadel',
    baseY: hoverAltitude,
    bobAmplitude: unitSize * 0.22,
    phaseOffset,
  } satisfies EvolutionAnimUserData;

  // Inverted pyramid lower hull
  const hullH = unitSize * 0.75;
  const invertedHull = new THREE.Mesh(
    new THREE.ConeGeometry(unitSize * 0.72, hullH, 6),
    structureMat,
  );
  invertedHull.rotation.x = Math.PI;
  invertedHull.position.y = -hullH * 0.35;
  floatingCitadel.add(invertedHull);

  // Upper celestial spire
  const upperSpireH = unitSize * 1.15 * profile.spireHeightScale;
  const upperSpire = new THREE.Mesh(
    new THREE.ConeGeometry(unitSize * 0.38, upperSpireH, 6),
    beaconMat,
  );
  upperSpire.name = 'beacon_celestial_spire';
  upperSpire.position.y = upperSpireH * 0.45;
  upperSpire.userData = {
    animRole: 'beacon_core',
    baseScale: 1,
    phaseOffset,
  } satisfies EvolutionAnimUserData;
  floatingCitadel.add(upperSpire);

  // Orbiting halo ring around the floating sky-city
  const haloRing = new THREE.Mesh(
    new THREE.TorusGeometry(unitSize * 0.96, unitSize * 0.06, 6, 24),
    beaconMat,
  );
  haloRing.name = 'sky_halo_ring';
  haloRing.rotation.x = Math.PI / 2;
  haloRing.userData = {
    animRole: 'sky_halo',
    spinSpeed: 0.85,
  } satisfies EvolutionAnimUserData;
  floatingCitadel.add(haloRing);

  group.add(floatingCitadel);
  return group;
}

function buildEnergyConduitArcs(
  anchors: ReadonlyArray<SettlementAnchor3D>,
  planetRadius: number,
  beaconGlowHex: string,
): THREE.Group {
  const conduitGroup = new THREE.Group();
  conduitGroup.name = 'dao_leyline_conduits';

  if (anchors.length < 2) {
    return conduitGroup;
  }

  const lineMat = new THREE.LineBasicMaterial({
    color: new THREE.Color(beaconGlowHex),
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

  const capitalNormal = sphericalNormalFromLatLon(anchors[0].latDeg, anchors[0].lonDeg);
  const maxLinks = Math.min(anchors.length - 1, 5);

  for (let i = 1; i <= maxLinks; i += 1) {
    const targetNormal = sphericalNormalFromLatLon(anchors[i].latDeg, anchors[i].lonDeg);
    const segments = 16;
    const points: THREE.Vector3[] = [];

    for (let s = 0; s <= segments; s += 1) {
      const t = s / segments;
      const interp = new THREE.Vector3()
        .lerpVectors(capitalNormal, targetNormal, t)
        .normalize();
      const arcLift = Math.sin(t * Math.PI) * 0.085;
      interp.multiplyScalar(planetRadius * (1.015 + arcLift));
      points.push(interp);
    }

    const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
    const arcLine = new THREE.Line(lineGeo, lineMat);
    arcLine.name = `leyline_arc_0_${i}`;
    conduitGroup.add(arcLine);
  }

  return conduitGroup;
}

/**
 * Builds the 3D procedural civilization settlement architecture group on the planet sphere,
 * visibly evolving across all 5 tiers and tinting beacons/conduits with the active Dao law.
 */
export function buildVisualEvolutionGroup(
  profile: VisualEvolution3DProfile,
  planetRadius: number,
): THREE.Group {
  const root = new THREE.Group();
  root.name = VISUAL_EVOLUTION_ROOT_NAME;

  if (!profile || !Array.isArray(profile.anchors) || profile.anchors.length === 0) {
    return root;
  }

  const safeRadius = clampFinite(planetRadius, 0.5, 10000, 10);
  const structureMat = createStructureMaterial(
    profile.primaryStructureHex || '#94a3b8',
    profile.beaconGlowHex || '#38bdf8',
    profile.tier === 'crystal_ascension' || profile.tier === 'celestial_skycity' ? 0.55 : 0.2,
    {
      roughness:
        profile.tier === 'primordial'
          ? 0.85
          : profile.tier === 'stone_citadel'
            ? 0.72
            : 0.28,
      metalness:
        profile.tier === 'industrial_nexus' || profile.tier === 'celestial_skycity'
          ? 0.75
          : 0.25,
      transparent: profile.tier === 'crystal_ascension',
      opacity: profile.tier === 'crystal_ascension' ? 0.88 : 1,
    },
  );

  const beaconMat = createBeaconMaterial(
    profile.beaconGlowHex || '#38bdf8',
    profile.beaconIntensity || 1.1,
    0.92,
  );

  for (let i = 0; i < profile.anchors.length; i += 1) {
    const anchor = profile.anchors[i];
    const normal = sphericalNormalFromLatLon(anchor.latDeg, anchor.lonDeg);
    const surfacePos = normal.clone().multiplyScalar(safeRadius);

    const anchorRoot = new THREE.Group();
    anchorRoot.name = `settlement_anchor_${anchor.id}`;
    anchorRoot.position.copy(surfacePos);
    anchorRoot.quaternion.setFromUnitVectors(UP_VECTOR, normal);
    anchorRoot.userData = {
      anchorId: anchor.id,
      isCapital: anchor.isCapital,
      tier: profile.tier,
      floatingAltitude: anchor.floatingAltitude,
    };

    const unitSize = safeRadius * 0.042 * clampFinite(anchor.scale, 0.6, 1.8, 1);
    const phaseOffset = i * 0.95;

    let meshGroup: THREE.Group;
    switch (profile.tier) {
      case 'primordial':
        meshGroup = buildPrimordialSettlement(
          anchor,
          profile,
          unitSize,
          structureMat,
          beaconMat,
          phaseOffset,
        );
        break;
      case 'stone_citadel':
        meshGroup = buildStoneCitadelSettlement(
          anchor,
          profile,
          unitSize,
          structureMat,
          beaconMat,
          phaseOffset,
        );
        break;
      case 'industrial_nexus':
        meshGroup = buildIndustrialNexusSettlement(
          anchor,
          profile,
          unitSize,
          structureMat,
          beaconMat,
          phaseOffset,
        );
        break;
      case 'crystal_ascension':
        meshGroup = buildCrystalAscensionSettlement(
          anchor,
          profile,
          unitSize,
          structureMat,
          beaconMat,
          phaseOffset,
        );
        break;
      case 'celestial_skycity':
        meshGroup = buildCelestialSkyCitySettlement(
          anchor,
          profile,
          safeRadius,
          unitSize,
          structureMat,
          beaconMat,
          phaseOffset,
        );
        break;
      default:
        meshGroup = buildPrimordialSettlement(
          anchor,
          profile,
          unitSize,
          structureMat,
          beaconMat,
          phaseOffset,
        );
        break;
    }

    anchorRoot.add(meshGroup);
    root.add(anchorRoot);
  }

  if (profile.hasEnergyConduits && profile.anchors.length >= 2) {
    const conduits = buildEnergyConduitArcs(
      profile.anchors,
      safeRadius,
      profile.beaconGlowHex || '#38bdf8',
    );
    root.add(conduits);
  }

  return root;
}

/**
 * Smoothly animates floating sky-city hover bobbing, slow halo rotation, and subtle beacon pulsing
 * with zero per-frame allocations.
 */
export function updateVisualEvolutionGroup(
  group: THREE.Group,
  elapsedSeconds: number,
): void {
  if (!group || !Array.isArray(group.children) || group.children.length === 0) {
    return;
  }

  const elapsed = Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0;

  group.traverse((obj) => {
    const meta = obj.userData as Partial<EvolutionAnimUserData> | undefined;
    if (!meta || !meta.animRole) return;

    if (meta.animRole === 'floating_citadel') {
      const baseY = typeof meta.baseY === 'number' ? meta.baseY : obj.position.y;
      const amp = typeof meta.bobAmplitude === 'number' ? meta.bobAmplitude : 0.2;
      const phase = typeof meta.phaseOffset === 'number' ? meta.phaseOffset : 0;
      obj.position.y = baseY + Math.sin(elapsed * 1.4 + phase) * amp;
    } else if (meta.animRole === 'sky_halo') {
      const speed = typeof meta.spinSpeed === 'number' ? meta.spinSpeed : 0.85;
      obj.rotation.z = elapsed * speed;
    } else if (meta.animRole === 'beacon_core') {
      const baseScale = typeof meta.baseScale === 'number' ? meta.baseScale : 1;
      const phase = typeof meta.phaseOffset === 'number' ? meta.phaseOffset : 0;
      const pulse = baseScale * (1 + Math.sin(elapsed * 2.2 + phase) * 0.08);
      obj.scale.setScalar(pulse);
    }
  });
}

/**
 * Cleanly traverses and disposes all unique geometries and materials inside the visual evolution group.
 */
export function disposeVisualEvolutionGroup(group: THREE.Group): void {
  if (!group) return;

  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  group.traverse((obj) => {
    const renderable = obj as THREE.Object3D & {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };
    if (renderable.geometry) {
      geometries.add(renderable.geometry);
    }
    if (renderable.material) {
      if (Array.isArray(renderable.material)) {
        for (const mat of renderable.material) {
          if (mat) materials.add(mat);
        }
      } else {
        materials.add(renderable.material);
      }
    }
  });

  geometries.forEach((geo) => geo.dispose());
  materials.forEach((mat) => mat.dispose());
  group.clear();
}
