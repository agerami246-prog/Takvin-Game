/**
 * سازنده کالبد انسانی چندبخشی و خوش‌تناسب (فاز ۱۱ از نقشه‌راه ۷ — فاز ۲۳۱ کل)
 *
 * جایگزین کامل مخروط/مکعب/کره ساده برای آدم‌ها:
 * سر، گردن، تنه، لگن، شانه‌ها، بازو و ساعد، ران و ساق، چکمه، کمربند، سرپوش، شنل، سپر و ابزار دست
 * همه با رنگ‌بندی vertexColors در یک BufferGeometry یکپارچه برای رندر با InstancedMesh (یک Draw Call).
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  getHumanoidRoleAttire,
  type HumanoidRoleKind,
} from './humanoidAttireAndRoleEngine';
import {
  deriveHumanoidMorphologyFromAi,
  type TakvinPlanetArtGenes,
} from './takvinAiMorphologyAdapter';
import {
  resolveProceduralArtLod,
  type ProceduralLodProfile,
} from './proceduralArtLodPolicy';

export interface ArticulatedHumanoidBuildOptions {
  readonly role: HumanoidRoleKind;
  readonly genes?: TakvinPlanetArtGenes;
  readonly lod?: ProceduralLodProfile;
  readonly targetHeight?: number; // ارتفاع نهایی به واحد صحنه (پیش‌فرض 5.4 هم‌اندازه مقیاس فعلی سیاره)
}

const DEFAULT_GENES: TakvinPlanetArtGenes = {
  gravityG: 1.0,
  avgTempC: 22,
  moisture: 0.48,
  eraLevel: 2,
  raceSeed: 7,
};

function paintAndPreparePart(
  rawGeo: THREE.BufferGeometry,
  colorHex: string,
): THREE.BufferGeometry {
  const geo = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo;
  if (geo !== rawGeo) {
    rawGeo.dispose();
  }
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  // حذف UV در صورت نبود همگونی تا mergeGeometries خطا ندهد
  if (geo.getAttribute('uv')) {
    geo.deleteAttribute('uv');
  }

  const pos = geo.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color(colorHex);
  for (let i = 0; i < pos.count; i += 1) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

export function buildArticulatedHumanoidGeometry(
  options: ArticulatedHumanoidBuildOptions,
): THREE.BufferGeometry {
  const genes = options.genes ?? DEFAULT_GENES;
  const morph = deriveHumanoidMorphologyFromAi(genes);
  const attire = getHumanoidRoleAttire(options.role);
  const lod = options.lod ?? resolveProceduralArtLod('high', undefined);
  const seg = lod.radialSegments;

  const tunicHex = attire.tunicOverrideHex ?? morph.tunicHex;
  const cloakHex = attire.cloakOverrideHex ?? morph.cloakHex;
  const bootsHex = '#1c1917';
  const beltHex = '#451a03';

  const parts: THREE.BufferGeometry[] = [];
  const addPart = (
    geo: THREE.BufferGeometry,
    colorHex: string,
    tx = 0,
    ty = 0,
    tz = 0,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => {
    if (rx !== 0) geo.rotateX(rx);
    if (ry !== 0) geo.rotateY(ry);
    if (rz !== 0) geo.rotateZ(rz);
    if (tx !== 0 || ty !== 0 || tz !== 0) geo.translate(tx, ty, tz);
    parts.push(paintAndPreparePart(geo, colorHex));
  };

  const w = morph.shoulderWidthScale;
  const b = morph.torsoBulkScale;

  // ۱. چکمه‌ها و پاهای مجزا (ران + ساق + چکمه چپ و راست)
  for (const side of [-1, 1] as const) {
    const legX = side * 0.22 * w;
    // چکمه
    addPart(new THREE.BoxGeometry(0.24, 0.22, 0.36), bootsHex, legX, 0.11, 0.05);
    // ساق پا
    addPart(new THREE.CylinderGeometry(0.11, 0.1, 0.72, seg), morph.trousersHex, legX, 0.56, 0);
    // ران پا
    addPart(new THREE.CylinderGeometry(0.145 * b, 0.115, 0.74, seg), morph.trousersHex, legX, 1.24, 0);
  }

  // ۲. لگن و کمربند
  addPart(new THREE.CylinderGeometry(0.32 * w, 0.28 * w, 0.34, seg), morph.trousersHex, 0, 1.66, 0);
  if (lod.includeBeltAndPauldrons) {
    addPart(new THREE.CylinderGeometry(0.35 * w, 0.35 * w, 0.14, seg), beltHex, 0, 1.82, 0);
    // سگک فلزی کمربند
    addPart(new THREE.BoxGeometry(0.14, 0.13, 0.08), morph.metalAccentHex, 0, 1.82, 0.32 * w);
  }

  // ۳. تنه و قفسه سینه خوش‌تناسب (تنه پهن‌تر در شانه، باریک‌تر در کمر)
  addPart(new THREE.CylinderGeometry(0.42 * w, 0.31 * w, 1.06, seg), tunicHex, 0, 2.38, 0);
  // دامن تونیک کوتاه روی ران
  addPart(new THREE.CylinderGeometry(0.33 * w, 0.42 * w, 0.42, seg), tunicHex, 0, 1.56, 0);

  // ۴. شانه‌ها، بازوها، ساعدها و دست‌ها
  for (const side of [-1, 1] as const) {
    const shX = side * 0.47 * w;
    // مفصل شانه یا زره شانه
    if (attire.hasPauldrons && lod.includeBeltAndPauldrons) {
      addPart(
        new THREE.SphereGeometry(0.21, lod.sphereWidthSegments, lod.sphereHeightSegments),
        morph.metalAccentHex,
        shX,
        2.82,
        0,
      );
    } else {
      addPart(
        new THREE.SphereGeometry(0.15, lod.sphereWidthSegments, lod.sphereHeightSegments),
        tunicHex,
        shX,
        2.8,
        0,
      );
    }
    // بازو
    addPart(
      new THREE.CylinderGeometry(0.12, 0.1, 0.56, seg),
      tunicHex,
      shX + side * 0.05,
      2.46,
      0.03,
      0.06,
      0,
      side * -0.1,
    );
    // ساعد
    addPart(
      new THREE.CylinderGeometry(0.095, 0.08, 0.52, seg),
      morph.skinHex,
      shX + side * 0.09,
      1.98,
      0.11,
      -0.25,
      0,
      side * -0.05,
    );
    // دست
    addPart(
      new THREE.SphereGeometry(0.09, 6, 6),
      morph.skinHex,
      shX + side * 0.1,
      1.72,
      0.18,
    );
  }

  // ۵. گردن و سر
  addPart(new THREE.CylinderGeometry(0.11, 0.13, 0.22, seg), morph.skinHex, 0, 2.98, 0);
  addPart(
    new THREE.SphereGeometry(0.29, lod.sphereWidthSegments, lod.sphereHeightSegments),
    morph.skinHex,
    0,
    3.3,
    0.02,
  );

  // ۶. سرپوش متمایز نقش و فرهنگ
  switch (attire.headgear) {
    case 'straw_hat':
      addPart(new THREE.CylinderGeometry(0.56, 0.62, 0.07, seg), '#eab308', 0, 3.5, 0);
      addPart(new THREE.CylinderGeometry(0.26, 0.34, 0.22, seg), '#ca8a04', 0, 3.63, 0);
      break;
    case 'turban':
      addPart(new THREE.TorusGeometry(0.28, 0.13, 6, seg), cloakHex, 0, 3.52, 0, Math.PI / 2, 0, 0);
      addPart(new THREE.SphereGeometry(0.24, 8, 6), morph.metalAccentHex, 0, 3.6, 0.22);
      break;
    case 'crested_helm':
      addPart(
        new THREE.SphereGeometry(0.32, lod.sphereWidthSegments, lod.sphereHeightSegments, 0, Math.PI * 2, 0, Math.PI * 0.62),
        morph.metalAccentHex,
        0,
        3.34,
        0.01,
      );
      addPart(new THREE.BoxGeometry(0.09, 0.28, 0.44), cloakHex, 0, 3.68, -0.02);
      break;
    case 'plumed_helm':
      addPart(
        new THREE.SphereGeometry(0.34, lod.sphereWidthSegments, lod.sphereHeightSegments, 0, Math.PI * 2, 0, Math.PI * 0.65),
        '#f59e0b',
        0,
        3.35,
        0.01,
      );
      addPart(new THREE.BoxGeometry(0.11, 0.38, 0.56), '#ef4444', 0, 3.74, -0.05);
      break;
    case 'scholar_hat':
      addPart(new THREE.CylinderGeometry(0.34, 0.28, 0.36, seg), cloakHex, 0, 3.62, 0);
      addPart(new THREE.TorusGeometry(0.3, 0.06, 6, seg), morph.metalAccentHex, 0, 3.46, 0, Math.PI / 2, 0, 0);
      break;
    case 'hood':
    default:
      addPart(
        new THREE.SphereGeometry(0.34, lod.sphereWidthSegments, lod.sphereHeightSegments, 0, Math.PI * 2, 0, Math.PI * 0.72),
        cloakHex,
        0,
        3.34,
        -0.04,
      );
      break;
  }

  // ۷. شنل (در صورت فعال بودن نقش یا اقلیم سرد و LOD مناسب)
  if ((attire.hasCape || morph.heavyCloakForCold) && lod.includeCapeDetail) {
    addPart(new THREE.BoxGeometry(0.76 * w, 1.55, 0.12), cloakHex, 0, 2.02, -0.34, 0.14, 0, 0);
  }

  // ۸. سپر و ابزار دست
  if (attire.hasShield) {
    addPart(new THREE.BoxGeometry(0.1, 0.86, 0.54), morph.metalAccentHex, -0.62 * w, 2.02, 0.22, 0, 0.35, 0);
  }

  const rightHandX = 0.58 * w;
  switch (attire.toolKind) {
    case 'spear':
    case 'banner_blade':
      addPart(new THREE.CylinderGeometry(0.04, 0.04, 3.4, 6), '#78350f', rightHandX, 2.3, 0.24, 0.12, 0, 0);
      addPart(new THREE.OctahedronGeometry(0.16, 0), attire.toolHex, rightHandX, 4.02, 0.42);
      break;
    case 'hammer':
      addPart(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 6), '#78350f', rightHandX, 1.9, 0.32, 0.45, 0, 0);
      addPart(new THREE.BoxGeometry(0.28, 0.22, 0.42), attire.toolHex, rightHandX, 2.38, 0.52);
      break;
    case 'bow':
      addPart(new THREE.TorusGeometry(0.55, 0.045, 6, 10, Math.PI), attire.toolHex, rightHandX + 0.05, 2.1, 0.28, 0, Math.PI / 2, 0);
      break;
    case 'pack':
      addPart(new THREE.BoxGeometry(0.54, 0.68, 0.34), attire.toolHex, 0, 2.3, -0.36);
      break;
    case 'scroll':
      addPart(new THREE.CylinderGeometry(0.06, 0.06, 0.48, 6), attire.toolHex, rightHandX, 1.85, 0.3, 0, 0, Math.PI / 3);
      break;
    case 'staff':
    default:
      addPart(new THREE.CylinderGeometry(0.045, 0.04, 2.6, 6), attire.toolHex, rightHandX, 1.95, 0.22, 0.08, 0, 0);
      break;
  }

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i += 1) {
    parts[i].dispose();
  }

  if (!merged) {
    throw new Error('Failed to merge articulated humanoid geometry');
  }

  // نرمال‌سازی قد نهایی نسبت به targetHeight و جاذبه سیاره
  const baseHeight = 3.7;
  const targetH = (options.targetHeight ?? 5.4) * morph.heightScale;
  const uniformScale = targetH / baseHeight;
  merged.scale(uniformScale, uniformScale, uniformScale);
  merged.computeBoundingSphere();
  return merged;
}
