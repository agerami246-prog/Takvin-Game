/**
 * سازنده معماری چندلایه و مجسمه‌سازی‌شده برای هر ۸ لندمارک محیطی (فاز ۱۷ و ۱۸ از نقشه‌راه ۷ — فازهای ۲۳۷ و ۲۳۸ کل)
 *
 * تمام مخروط‌ها، مکعب‌ها و کره‌های تکی لندمارک‌ها را به معماری چندلایه (سکو، پله، ستون، طاق،
 * گنبد/سقف، کنگره، فانوس و جزئیات اقلیمی متصل به TakvinGenesisAI) با vertexColors و یک Draw Call ارتقا می‌دهد.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { DiegeticLandmarkId } from '../diegeticWorld/diegeticLandmarkRegistry';
import {
  deriveArchitecturePaletteFromAi,
  type TakvinPlanetArtGenes,
} from './takvinAiMorphologyAdapter';
import {
  resolveProceduralArtLod,
  type ProceduralLodProfile,
} from './proceduralArtLodPolicy';

const DEFAULT_ARCH_GENES: TakvinPlanetArtGenes = {
  gravityG: 1.0,
  avgTempC: 22,
  moisture: 0.48,
  eraLevel: 2,
  raceSeed: 7,
};

function prepareArchPart(
  rawGeo: THREE.BufferGeometry,
  colorHex: string,
): THREE.BufferGeometry {
  const geo = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo;
  if (geo !== rawGeo) rawGeo.dispose();
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  if (geo.getAttribute('uv')) geo.deleteAttribute('uv');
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

export function buildSculptedLandmarkGeometry(
  landmarkId: DiegeticLandmarkId,
  genes: TakvinPlanetArtGenes = DEFAULT_ARCH_GENES,
  lod: ProceduralLodProfile = resolveProceduralArtLod('high', undefined),
): THREE.BufferGeometry {
  const pal = deriveArchitecturePaletteFromAi(genes);
  const seg = lod.radialSegments;
  const parts: THREE.BufferGeometry[] = [];

  const add = (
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
    parts.push(prepareArchPart(geo, colorHex));
  };

  switch (landmarkId) {
    case 'sky_island_anchor': {
      // سکوی پلکانی هشت‌ضلعی + ۴ ستون قوسی + حلقه برنزی شناور + هسته بلورین
      add(new THREE.CylinderGeometry(11.5, 13.4, 1.6, 8), pal.stoneTrimHex, 0, 0.8, 0);
      add(new THREE.CylinderGeometry(9.2, 10.6, 1.2, 8), pal.stonePrimaryHex, 0, 2.2, 0);
      for (let i = 0; i < 4; i += 1) {
        const ang = (i * Math.PI) / 2 + Math.PI / 4;
        const px = Math.cos(ang) * 7.4;
        const pz = Math.sin(ang) * 7.4;
        add(new THREE.CylinderGeometry(0.68, 1.05, 8.2, seg), pal.stonePrimaryHex, px, 6.2, pz);
        add(new THREE.CylinderGeometry(1.15, 0.78, 0.9, seg), pal.stoneTrimHex, px, 10.5, pz);
        add(new THREE.OctahedronGeometry(0.95, 0), pal.glowHex, px, 11.7, pz);
      }
      add(new THREE.TorusGeometry(6.8, 0.45, 6, seg * 2), '#eab308', 0, 8.8, 0, Math.PI / 2, 0, 0);
      add(new THREE.OctahedronGeometry(2.6, 0), pal.glowHex, 0, 9.6, 0);
      break;
    }

    case 'tactical_siege_camp': {
      // دژ دیده‌بانی کنگره‌دار + خیمه فرماندهی چندلایه + قاب منجنیق چوبی
      add(new THREE.CylinderGeometry(12.2, 13.8, 1.1, 10), pal.stoneTrimHex, 0, 0.55, 0);
      // برج دیده‌بانی سنگی با کنگره
      add(new THREE.CylinderGeometry(2.3, 2.8, 8.4, 8), pal.stonePrimaryHex, -6.5, 5.2, -5.2);
      add(new THREE.CylinderGeometry(2.9, 2.5, 1.2, 8), pal.stoneTrimHex, -6.5, 9.8, -5.2);
      for (let c = 0; c < 4; c += 1) {
        const ang = (c * Math.PI) / 2;
        add(
          new THREE.BoxGeometry(0.9, 1.1, 0.9),
          pal.stonePrimaryHex,
          -6.5 + Math.cos(ang) * 2.3,
          10.8,
          -5.2 + Math.sin(ang) * 2.3,
        );
      }
      // خیمه فرماندهی چندلایه (دیواره + سقف شیب‌دار + میله پرچم)
      add(new THREE.CylinderGeometry(3.8, 4.2, 2.4, 8), pal.stonePrimaryHex, 3.8, 2.2, -1.6);
      add(new THREE.ConeGeometry(4.5, 3.4, 8), pal.bannerHex, 3.8, 5.0, -1.6);
      add(new THREE.CylinderGeometry(0.14, 0.14, 2.4, 6), '#eab308', 3.8, 7.2, -1.6);
      // سازه چوبی منجنیق
      add(new THREE.BoxGeometry(4.6, 0.7, 3.2), pal.timberHex, -1.5, 1.5, 5.2);
      add(new THREE.BoxGeometry(0.55, 4.2, 0.55), pal.timberHex, -3.1, 3.6, 5.2, 0, 0, -0.2);
      add(new THREE.BoxGeometry(0.55, 4.2, 0.55), pal.timberHex, 0.1, 3.6, 5.2, 0, 0, 0.2);
      add(new THREE.BoxGeometry(0.45, 5.6, 0.45), '#92400e', -1.5, 5.0, 5.2, 0.62, 0, 0);
      break;
    }

    case 'terraforming_monolith': {
      // سکوی زیگوراتی ۳ طبقه + ستون حکاکی‌شده + ۳ حلقه برنزی + تاج بلورین
      add(new THREE.BoxGeometry(11.5, 1.4, 11.5), pal.stoneTrimHex, 0, 0.7, 0);
      add(new THREE.BoxGeometry(8.6, 1.4, 8.6), pal.stonePrimaryHex, 0, 2.1, 0);
      add(new THREE.CylinderGeometry(1.9, 3.1, 13.5, 6), pal.stoneTrimHex, 0, 9.4, 0);
      add(new THREE.TorusGeometry(3.4, 0.36, 6, seg * 2), '#eab308', 0, 7.2, 0, Math.PI / 2, 0, 0);
      add(new THREE.TorusGeometry(2.7, 0.3, 6, seg * 2), '#eab308', 0, 11.6, 0, Math.PI / 2, 0, 0);
      add(new THREE.OctahedronGeometry(2.1, 0), pal.glowHex, 0, 17.5, 0);
      break;
    }

    case 'bazaar_pavilion': {
      // سکوی کاروانسرا + ۶ ستون پیرامونی + گنبد ایرانی + سایه‌بان‌های رنگین بازار
      add(new THREE.CylinderGeometry(10.4, 11.6, 1.3, 12), pal.stoneTrimHex, 0, 0.65, 0);
      for (let i = 0; i < 6; i += 1) {
        const ang = (i * Math.PI) / 3;
        const px = Math.cos(ang) * 7.6;
        const pz = Math.sin(ang) * 7.6;
        add(new THREE.CylinderGeometry(0.55, 0.68, 5.8, seg), pal.stonePrimaryHex, px, 4.1, pz);
      }
      add(new THREE.CylinderGeometry(7.9, 8.2, 1.1, 12), pal.stonePrimaryHex, 0, 7.2, 0);
      add(
        new THREE.SphereGeometry(6.8, lod.sphereWidthSegments, lod.sphereHeightSegments, 0, Math.PI * 2, 0, Math.PI * 0.54),
        pal.roofHex,
        0,
        7.5,
        0,
      );
      add(new THREE.CylinderGeometry(0.22, 0.45, 2.6, 6), '#eab308', 0, 15.1, 0);
      if (lod.includeArchitecturalTrim) {
        for (let s = 0; s < 3; s += 1) {
          const ang = (s * Math.PI * 2) / 3;
          add(
            new THREE.BoxGeometry(3.8, 0.25, 2.6),
            s % 2 === 0 ? pal.bannerHex : '#f59e0b',
            Math.cos(ang) * 9.5,
            4.2,
            Math.sin(ang) * 9.5,
            0.22,
            -ang,
            0,
          );
        }
      }
      break;
    }

    case 'orbital_shipyard_ring': {
      // حلقه داک مداری با دنده سازه‌ای + ۴ برجک لنگرگاه + هسته هدایت
      add(new THREE.TorusGeometry(13.5, 1.15, 8, seg * 3), pal.stoneTrimHex, 0, 12.0, 0, Math.PI / 2, 0, 0);
      add(new THREE.TorusGeometry(10.8, 0.45, 6, seg * 2), pal.glowHex, 0, 12.0, 0, Math.PI / 2, 0, 0);
      for (let i = 0; i < 4; i += 1) {
        const ang = (i * Math.PI) / 2;
        add(
          new THREE.BoxGeometry(2.2, 4.8, 2.8),
          pal.stonePrimaryHex,
          Math.cos(ang) * 13.5,
          12.0,
          Math.sin(ang) * 13.5,
          0,
          -ang,
          0,
        );
      }
      add(new THREE.CylinderGeometry(2.6, 4.4, 6.2, 8), pal.stoneTrimHex, 0, 3.1, 0);
      break;
    }

    case 'dao_astrolabe_hub': {
      // سکوی رصدخانه + ۳ حلقه اسطرلاب متقاطع برنزی + گوی مرکزی
      add(new THREE.CylinderGeometry(8.6, 10.2, 1.8, 10), pal.stoneTrimHex, 0, 0.9, 0);
      add(new THREE.CylinderGeometry(5.2, 6.4, 3.2, 10), pal.stonePrimaryHex, 0, 3.4, 0);
      add(new THREE.TorusGeometry(7.2, 0.45, 6, seg * 3), '#eab308', 0, 10.8, 0, 0.35, 0.2, 0);
      add(new THREE.TorusGeometry(5.6, 0.38, 6, seg * 2), '#f59e0b', 0, 10.8, 0, 1.15, -0.5, 0.4);
      add(new THREE.TorusGeometry(4.1, 0.3, 6, seg * 2), pal.glowHex, 0, 10.8, 0, Math.PI / 2, 0, 0);
      add(new THREE.OctahedronGeometry(1.85, 1), pal.glowHex, 0, 10.8, 0);
      break;
    }

    case 'council_guild_precinct': {
      // تالار شورا: پله ورودی + ایوان ستون‌دار + بدنه اصلی + گنبد فیروزه‌ای/سقفی
      add(new THREE.BoxGeometry(14.0, 1.4, 12.0), pal.stoneTrimHex, 0, 0.7, 0);
      add(new THREE.BoxGeometry(10.8, 5.2, 8.6), pal.stonePrimaryHex, 0, 4.0, -0.6);
      for (let i = -2; i <= 2; i += 1) {
        add(new THREE.CylinderGeometry(0.45, 0.55, 5.2, seg), pal.stonePrimaryHex, i * 2.2, 4.0, 4.4);
      }
      add(new THREE.BoxGeometry(11.6, 1.0, 10.2), pal.stoneTrimHex, 0, 7.1, 0.2);
      add(
        new THREE.SphereGeometry(4.8, lod.sphereWidthSegments, lod.sphereHeightSegments, 0, Math.PI * 2, 0, Math.PI * 0.55),
        pal.roofHex,
        0,
        7.4,
        -0.5,
      );
      break;
    }

    case 'ancestral_cemetery_shrine':
    default: {
      // آرامگاه باشکوه: سکوی دوطبقه + ۴ ایوان + گنبد مخروطی/پیازی + منارک
      add(new THREE.BoxGeometry(12.0, 1.4, 12.0), pal.stoneTrimHex, 0, 0.7, 0);
      add(new THREE.BoxGeometry(8.4, 5.4, 8.4), pal.stonePrimaryHex, 0, 4.1, 0);
      add(new THREE.CylinderGeometry(3.8, 4.4, 2.2, 8), pal.stoneTrimHex, 0, 7.9, 0);
      add(new THREE.ConeGeometry(4.4, 6.2, 8), pal.roofHex, 0, 12.0, 0);
      add(new THREE.OctahedronGeometry(0.9, 0), '#eab308', 0, 15.6, 0);
      if (lod.includeArchitecturalTrim) {
        for (const sx of [-4.8, 4.8]) {
          for (const sz of [-4.8, 4.8]) {
            add(new THREE.CylinderGeometry(0.45, 0.58, 7.4, seg), pal.stonePrimaryHex, sx, 4.8, sz);
            add(new THREE.ConeGeometry(0.68, 1.6, seg), pal.roofHex, sx, 9.2, sz);
          }
        }
      }
      break;
    }
  }

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i += 1) {
    parts[i].dispose();
  }
  if (!merged) {
    throw new Error(`Failed to build sculpted landmark geometry for ${landmarkId}`);
  }
  merged.computeBoundingSphere();
  return merged;
}
