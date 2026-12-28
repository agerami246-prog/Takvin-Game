import * as THREE from 'three';
import {
  evaluateDomainFusionFrame,
  type AvatarDomainProfile,
  type DaoFusionProfile,
} from './daoDomainFusionEngine';

export const DAO_DOMAIN_FUSION_ROOT_NAME = 'dao_domain_fusion_root';
export const AVATAR_DOMAIN_DOME_NAME = 'avatar_domain_dome';
export const DAO_FUSION_PHENOMENON_NAME = 'dao_fusion_phenomenon';

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, value));
}

function deterministicUnit(seed: number, salt: number): number {
  let x = (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 23, 0xc2b2ae35)) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b) >>> 0;
  x ^= x >>> 16;
  return (x >>> 0) / 0xffffffff;
}

function createAdditiveBasicMaterial(
  colorHex: string,
  opacity: number,
  wireframe = false,
): THREE.MeshBasicMaterial {
  const clampedOpacity = clampFinite(opacity, 0.04, 1, 0.25);
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(colorHex),
    transparent: true,
    opacity: clampedOpacity,
    wireframe,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  mat.userData = { baseOpacity: clampedOpacity };
  return mat;
}

function createLineGlowMaterial(colorHex: string, opacity = 0.85): THREE.LineBasicMaterial {
  const clampedOpacity = clampFinite(opacity, 0.08, 1, 0.85);
  const mat = new THREE.LineBasicMaterial({
    color: new THREE.Color(colorHex),
    transparent: true,
    opacity: clampedOpacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  mat.userData = { baseOpacity: clampedOpacity };
  return mat;
}

function buildAvatarDomainDomeSubGroup(
  domain: AvatarDomainProfile,
  planetRadius: number,
): THREE.Group {
  const domeGroup = new THREE.Group();
  domeGroup.name = AVATAR_DOMAIN_DOME_NAME;
  domeGroup.position.set(0, planetRadius * 1.48, 0);

  const domeRadius = planetRadius * clampFinite(domain.domeRadiusScale, 0.38, 0.72, 0.48);
  const detail = domain.wireframeDetail === 2 ? 2 : 1;
  const baseOpacity = clampFinite(domain.domeOpacity, 0.12, 0.28, 0.18);

  // 1. Translucent geodesic wireframe outer shell
  const wireMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(domeRadius, detail),
    createAdditiveBasicMaterial(domain.primaryHex, baseOpacity, true),
  );
  wireMesh.name = 'domain_geodesic_wireframe';
  domeGroup.add(wireMesh);

  // 2. Faint translucent inner energy core shell
  const innerShell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(domeRadius * 0.94, 1),
    createAdditiveBasicMaterial(domain.secondaryHex, baseOpacity * 0.42, false),
  );
  innerShell.name = 'domain_inner_shell';
  domeGroup.add(innerShell);

  // 3. Counter-rotating tilted rune torus rings
  const ringCount = Math.round(clampFinite(domain.runeRingCount, 1, 3, 2));
  for (let i = 0; i < ringCount; i += 1) {
    const ringHex = i % 2 === 0 ? domain.primaryHex : domain.secondaryHex;
    const ringRadius = domeRadius * (0.86 + i * 0.09);
    const tubeRadius = Math.max(0.6, domeRadius * 0.014);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(ringRadius, tubeRadius, 8, 40),
      createAdditiveBasicMaterial(ringHex, Math.min(0.65, baseOpacity * 2.2)),
    );
    ring.name = `domain_rune_ring_${i}`;
    ring.rotation.x = Math.PI / 3 + i * 0.52;
    ring.rotation.y = i * 0.74;
    ring.userData = { ringIndex: i, direction: i % 2 === 0 ? 1 : -1 };
    domeGroup.add(ring);
  }

  return domeGroup;
}

function buildSpacetimeWormhole(fusion: DaoFusionProfile, beltRadius: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'fusion_spacetime_wormhole';

  const ringCount = 4;
  for (let i = 0; i < ringCount; i += 1) {
    const t = i / (ringCount - 1);
    const r = beltRadius * (1.0 - t * 0.24);
    const hex = i % 2 === 0 ? fusion.primaryHex : fusion.secondaryHex;
    const funnelRing = new THREE.Mesh(
      new THREE.TorusGeometry(r, Math.max(1.2, beltRadius * 0.014), 8, 48),
      createAdditiveBasicMaterial(hex, 0.58 - t * 0.16),
    );
    funnelRing.rotation.x = Math.PI / 2.3 + i * 0.08;
    funnelRing.position.y = (t - 0.5) * beltRadius * 0.28;
    group.add(funnelRing);
  }

  // Twin luminous vortex rings at opposite poles of the funnel
  const vortexGeo = new THREE.TorusGeometry(beltRadius * 0.34, Math.max(1.0, beltRadius * 0.012), 8, 32);
  const vortexA = new THREE.Mesh(vortexGeo, createAdditiveBasicMaterial(fusion.primaryHex, 0.72));
  vortexA.position.set(beltRadius * 0.88, 0, 0);
  vortexA.rotation.y = Math.PI / 2;

  const vortexB = new THREE.Mesh(vortexGeo, createAdditiveBasicMaterial(fusion.secondaryHex, 0.72));
  vortexB.position.set(-beltRadius * 0.88, 0, 0);
  vortexB.rotation.y = Math.PI / 2;

  group.add(vortexA, vortexB);
  return group;
}

function buildSamsaraYinYang(fusion: DaoFusionProfile, beltRadius: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'fusion_samsara_yinyang';

  const arcA = new THREE.Mesh(
    new THREE.TorusGeometry(beltRadius, Math.max(1.4, beltRadius * 0.016), 8, 36, Math.PI * 1.15),
    createAdditiveBasicMaterial(fusion.primaryHex, 0.68),
  );
  arcA.rotation.x = Math.PI / 2.2;

  const arcB = new THREE.Mesh(
    new THREE.TorusGeometry(beltRadius, Math.max(1.4, beltRadius * 0.016), 8, 36, Math.PI * 1.15),
    createAdditiveBasicMaterial(fusion.secondaryHex, 0.68),
  );
  arcB.rotation.x = Math.PI / 2.2;
  arcB.rotation.z = Math.PI;

  const orbRadius = Math.max(4, beltRadius * 0.065);
  const orbGeo = new THREE.SphereGeometry(orbRadius, 12, 10);
  const orbLife = new THREE.Mesh(orbGeo, createAdditiveBasicMaterial(fusion.primaryHex, 0.85));
  orbLife.position.set(beltRadius, 0, 0);

  const orbDeath = new THREE.Mesh(orbGeo, createAdditiveBasicMaterial(fusion.secondaryHex, 0.85));
  orbDeath.position.set(-beltRadius, 0, 0);

  group.add(arcA, arcB, orbLife, orbDeath);
  return group;
}

function buildPlasmaTempest(fusion: DaoFusionProfile, beltRadius: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'fusion_plasma_tempest';

  const coronaRing = new THREE.Mesh(
    new THREE.TorusGeometry(beltRadius * 0.96, Math.max(1.6, beltRadius * 0.018), 8, 48),
    createAdditiveBasicMaterial(fusion.primaryHex, 0.56),
  );
  coronaRing.rotation.x = Math.PI / 2.1;
  group.add(coronaRing);

  const arcCount = Math.round(clampFinite(fusion.arcCount, 4, 12, 6));
  const seed = fusion.pairLawIds ? fusion.pairLawIds[0] * 31 + fusion.pairLawIds[1] : 56;

  for (let a = 0; a < arcCount; a += 1) {
    const pts: THREE.Vector3[] = [];
    const segments = 16;
    const startAngle = (a / arcCount) * Math.PI * 2;
    for (let s = 0; s <= segments; s += 1) {
      const t = s / segments;
      const theta = startAngle + t * (Math.PI * 0.75);
      const jitterR = (deterministicUnit(seed, a * 29 + s) - 0.5) * beltRadius * 0.14;
      const jitterY = (deterministicUnit(seed, s * 17 + a) - 0.5) * beltRadius * 0.22;
      const r = beltRadius + jitterR;
      pts.push(new THREE.Vector3(Math.cos(theta) * r, jitterY, Math.sin(theta) * r));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const hex = a % 2 === 0 ? fusion.secondaryHex : fusion.primaryHex;
    const line = new THREE.Line(geo, createLineGlowMaterial(hex, 0.88));
    group.add(line);
  }

  return group;
}

function buildDestinyLoom(fusion: DaoFusionProfile, beltRadius: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'fusion_destiny_loom';

  const count = Math.round(clampFinite(fusion.arcCount, 4, 12, 8));
  for (let i = 0; i < count; i += 1) {
    const pts: THREE.Vector3[] = [];
    const steps = 28;
    const tilt = ((i / count) - 0.5) * Math.PI * 0.72;
    const yaw = (i / count) * Math.PI;
    for (let s = 0; s <= steps; s += 1) {
      const theta = (s / steps) * Math.PI * 2;
      const x = Math.cos(theta) * beltRadius;
      const z = Math.sin(theta) * beltRadius;
      const v = new THREE.Vector3(x, 0, z);
      v.applyAxisAngle(new THREE.Vector3(1, 0, 0), tilt);
      v.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      pts.push(v);
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const hex = i % 2 === 0 ? fusion.primaryHex : fusion.secondaryHex;
    group.add(new THREE.Line(geo, createLineGlowMaterial(hex, 0.65)));
  }

  return group;
}

function buildGravitonSwordStorm(fusion: DaoFusionProfile, beltRadius: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'fusion_graviton_sword_storm';

  const gravRing = new THREE.Mesh(
    new THREE.TorusGeometry(beltRadius, Math.max(1.2, beltRadius * 0.012), 8, 48),
    createAdditiveBasicMaterial(fusion.secondaryHex, 0.52),
  );
  gravRing.rotation.x = Math.PI / 2.25;
  group.add(gravRing);

  const bladeCount = Math.round(clampFinite(fusion.arcCount, 4, 12, 8));
  const bladeRadius = Math.max(3.5, beltRadius * 0.025);
  const bladeLength = Math.max(18, beltRadius * 0.16);
  const bladeGeo = new THREE.ConeGeometry(bladeRadius, bladeLength, 4);
  const bladeMat = createAdditiveBasicMaterial(fusion.primaryHex, 0.78);

  for (let i = 0; i < bladeCount; i += 1) {
    const angle = (i / bladeCount) * Math.PI * 2;
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.position.set(
      Math.cos(angle) * beltRadius,
      Math.sin(angle * 2) * beltRadius * 0.12,
      Math.sin(angle) * beltRadius,
    );
    blade.rotation.z = -angle - Math.PI / 2;
    group.add(blade);
  }

  return group;
}

function buildAstralVoidNebula(fusion: DaoFusionProfile, beltRadius: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'fusion_astral_void_nebula';

  const ringA = new THREE.Mesh(
    new THREE.TorusGeometry(beltRadius, Math.max(2.2, beltRadius * 0.026), 10, 48),
    createAdditiveBasicMaterial(fusion.primaryHex, 0.36),
  );
  ringA.rotation.x = Math.PI / 2.35;

  const ringB = new THREE.Mesh(
    new THREE.TorusGeometry(beltRadius * 0.92, Math.max(1.8, beltRadius * 0.02), 10, 44),
    createAdditiveBasicMaterial(fusion.secondaryHex, 0.42),
  );
  ringB.rotation.x = -Math.PI / 2.5;
  group.add(ringA, ringB);

  const pointCount = 36;
  const positions = new Float32Array(pointCount * 3);
  const seed = fusion.pairLawIds ? fusion.pairLawIds[0] + fusion.pairLawIds[1] * 17 : 123;
  for (let i = 0; i < pointCount; i += 1) {
    const angle = (i / pointCount) * Math.PI * 2;
    const r = beltRadius * (0.85 + deterministicUnit(seed, i * 11) * 0.3);
    const y = (deterministicUnit(seed, i * 19 + 5) - 0.5) * beltRadius * 0.26;
    positions[i * 3] = Math.cos(angle) * r;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = Math.sin(angle) * r;
  }
  const pointsGeo = new THREE.BufferGeometry();
  pointsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const pointsMat = new THREE.PointsMaterial({
    color: new THREE.Color(fusion.primaryHex),
    size: Math.max(3, beltRadius * 0.022),
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  pointsMat.userData = { baseOpacity: 0.85 };
  group.add(new THREE.Points(pointsGeo, pointsMat));

  return group;
}

function buildHarmonicResonance(fusion: DaoFusionProfile, beltRadius: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'fusion_harmonic_resonance';

  const bridgeCount = Math.round(clampFinite(fusion.arcCount, 4, 12, 6));
  const nodeGeo = new THREE.OctahedronGeometry(Math.max(3.5, beltRadius * 0.032), 0);
  const primaryMat = createAdditiveBasicMaterial(fusion.primaryHex, 0.78);
  const secondaryMat = createAdditiveBasicMaterial(fusion.secondaryHex, 0.78);

  for (let i = 0; i < bridgeCount; i += 1) {
    const angleA = (i / bridgeCount) * Math.PI * 2;
    const angleB = angleA + Math.PI / bridgeCount;

    const posA = new THREE.Vector3(
      Math.cos(angleA) * beltRadius,
      Math.sin(angleA * 2) * beltRadius * 0.1,
      Math.sin(angleA) * beltRadius,
    );
    const posB = new THREE.Vector3(
      Math.cos(angleB) * beltRadius,
      -Math.sin(angleB * 2) * beltRadius * 0.1,
      Math.sin(angleB) * beltRadius,
    );

    const node = new THREE.Mesh(nodeGeo, i % 2 === 0 ? primaryMat : secondaryMat);
    node.position.copy(posA);
    group.add(node);

    // Curved resonance bridge linking nodeA and nodeB
    const mid = posA.clone().add(posB).multiplyScalar(0.5);
    mid.y += (i % 2 === 0 ? 1 : -1) * beltRadius * 0.16;
    const curve = new THREE.QuadraticBezierCurve3(posA, mid, posB);
    const pts = curve.getPoints(16);
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const lineHex = i % 2 === 0 ? fusion.primaryHex : fusion.secondaryHex;
    group.add(new THREE.Line(lineGeo, createLineGlowMaterial(lineHex, 0.75)));
  }

  return group;
}

function buildDaoFusionSubGroup(fusion: DaoFusionProfile, planetRadius: number): THREE.Group {
  const fusionGroup = new THREE.Group();
  fusionGroup.name = DAO_FUSION_PHENOMENON_NAME;
  const beltRadius = planetRadius * 1.42;

  switch (fusion.phenomenonId) {
    case 'spacetime_wormhole':
      fusionGroup.add(buildSpacetimeWormhole(fusion, beltRadius));
      break;
    case 'samsara_yinyang':
      fusionGroup.add(buildSamsaraYinYang(fusion, beltRadius));
      break;
    case 'plasma_tempest':
      fusionGroup.add(buildPlasmaTempest(fusion, beltRadius));
      break;
    case 'destiny_loom':
      fusionGroup.add(buildDestinyLoom(fusion, beltRadius));
      break;
    case 'graviton_sword_storm':
      fusionGroup.add(buildGravitonSwordStorm(fusion, beltRadius));
      break;
    case 'astral_void_nebula':
      fusionGroup.add(buildAstralVoidNebula(fusion, beltRadius));
      break;
    case 'harmonic_resonance':
    default:
      fusionGroup.add(buildHarmonicResonance(fusion, beltRadius));
      break;
  }

  return fusionGroup;
}

export function buildDomainAndFusion3DGroup(
  domain: AvatarDomainProfile,
  fusion: DaoFusionProfile,
  planetRadius: number,
): THREE.Group {
  const root = new THREE.Group();
  root.name = DAO_DOMAIN_FUSION_ROOT_NAME;

  const safeRadius = clampFinite(planetRadius, 0.5, 10000, 1);

  if (domain && domain.active) {
    root.add(buildAvatarDomainDomeSubGroup(domain, safeRadius));
  }

  if (fusion && fusion.active && fusion.phenomenonId) {
    root.add(buildDaoFusionSubGroup(fusion, safeRadius));
  }

  return root;
}

export function updateDomainAndFusion3DGroup(
  group: THREE.Group,
  domain: AvatarDomainProfile,
  fusion: DaoFusionProfile,
  elapsedSeconds: number,
): void {
  if (!group || group.children.length === 0) return;

  const frame = evaluateDomainFusionFrame(domain, fusion, elapsedSeconds);

  const domeGroup = group.getObjectByName(AVATAR_DOMAIN_DOME_NAME);
  if (domeGroup && domain && domain.active) {
    domeGroup.rotation.y = frame.domainSpinRad;
    domeGroup.scale.setScalar(frame.domainPulseScale);

    for (let i = 0; i < domeGroup.children.length; i += 1) {
      const child = domeGroup.children[i];
      if (child.name.startsWith('domain_rune_ring_')) {
        const dir = child.userData?.direction === -1 ? -1 : 1;
        child.rotation.z = frame.domainSpinRad * 1.35 * dir;
      }
    }
  }

  const fusionGroup = group.getObjectByName(DAO_FUSION_PHENOMENON_NAME);
  if (fusionGroup && fusion && fusion.active) {
    fusionGroup.rotation.y = frame.fusionSpinRad;
    fusionGroup.rotation.z = Math.sin(frame.fusionSpinRad) * 0.08;

    fusionGroup.traverse((obj) => {
      const renderable = obj as THREE.Object3D & {
        material?: THREE.Material & { opacity?: number };
      };
      const mat = renderable.material;
      if (mat && typeof mat.opacity === 'number') {
        const baseOpacity =
          typeof mat.userData?.baseOpacity === 'number' ? mat.userData.baseOpacity : 0.7;
        mat.opacity = clampFinite(baseOpacity * frame.fusionPulseOpacity, 0.05, 1, baseOpacity);
      }
    });
  }
}

export function disposeDomainAndFusion3DGroup(group: THREE.Group): void {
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

  geometries.forEach((geo) => geo.dispose());
  materials.forEach((mat) => mat.dispose());
}
