/**
 * مولد بافت رویه‌ای PBR آفلاین (فاز ۲۱ از نقشه‌راه ۷ — فاز ۲۴۱ کل)
 *
 * تولید هم‌زمان نقشه‌های Albedo، Bump و Roughness برای سنگ، چوب، پارچه، برنز/طلا، ماسه‌سنگ و بلور
 * به‌صورت کاملاً آفلاین (بدون نیاز به اینترنت یا دانلود فایل خارجی) با رزولوشن متناسب با ultra_cool.
 */

import * as THREE from 'three';

export type ProceduralPbrMaterialFamily =
  | 'carved_stone'
  | 'aged_timber'
  | 'woven_fabric'
  | 'forged_bronze'
  | 'desert_sandstone'
  | 'aether_crystal';

export interface ProceduralPbrMapSet {
  readonly family: ProceduralPbrMaterialFamily;
  readonly resolution: number;
  readonly albedoMap: THREE.DataTexture;
  readonly bumpMap: THREE.DataTexture;
  readonly roughnessMap: THREE.DataTexture;
  readonly recommendedRoughness: number;
  readonly recommendedMetalness: number;
  readonly recommendedBumpScale: number;
  dispose: () => void;
}

export function resolvePbrResolutionForPreset(
  graphicsQuality?: string,
  thermalPresetId?: string,
): number {
  if (thermalPresetId === 'ultra_cool' || graphicsQuality === 'low') {
    return 64;
  }
  if (graphicsQuality === 'medium') {
    return 128;
  }
  return 128; // بهینه و شارپ برای موبایل بدون فشار VRAM
}

function hash2D(x: number, y: number, seed: number): number {
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

export function synthesizeProceduralPbrMaps(
  family: ProceduralPbrMaterialFamily,
  resolution = 64,
  climateTintHex = '#ffffff',
): ProceduralPbrMapSet {
  const size = Math.max(16, Math.min(256, Math.floor(resolution)));
  const totalPixels = size * size;
  const albedoData = new Uint8Array(totalPixels * 4);
  const bumpData = new Uint8Array(totalPixels * 4);
  const roughData = new Uint8Array(totalPixels * 4);

  const tint = new THREE.Color(climateTintHex);
  const seedMap: Record<ProceduralPbrMaterialFamily, number> = {
    carved_stone: 11,
    aged_timber: 23,
    woven_fabric: 37,
    forged_bronze: 53,
    desert_sandstone: 71,
    aether_crystal: 89,
  };
  const seed = seedMap[family];

  let baseR = 215;
  let baseG = 210;
  let baseB = 200;
  let recommendedRoughness = 0.72;
  let recommendedMetalness = 0.14;
  let recommendedBumpScale = 0.18;

  switch (family) {
    case 'carved_stone':
      baseR = 205;
      baseG = 202;
      baseB = 196;
      recommendedRoughness = 0.78;
      recommendedMetalness = 0.1;
      recommendedBumpScale = 0.24;
      break;
    case 'aged_timber':
      baseR = 162;
      baseG = 114;
      baseB = 76;
      recommendedRoughness = 0.82;
      recommendedMetalness = 0.06;
      recommendedBumpScale = 0.22;
      break;
    case 'woven_fabric':
      baseR = 225;
      baseG = 220;
      baseB = 215;
      recommendedRoughness = 0.88;
      recommendedMetalness = 0.04;
      recommendedBumpScale = 0.14;
      break;
    case 'forged_bronze':
      baseR = 208;
      baseG = 164;
      baseB = 96;
      recommendedRoughness = 0.34;
      recommendedMetalness = 0.76;
      recommendedBumpScale = 0.12;
      break;
    case 'desert_sandstone':
      baseR = 218;
      baseG = 186;
      baseB = 138;
      recommendedRoughness = 0.84;
      recommendedMetalness = 0.06;
      recommendedBumpScale = 0.26;
      break;
    case 'aether_crystal':
      baseR = 132;
      baseG = 225;
      baseB = 248;
      recommendedRoughness = 0.18;
      recommendedMetalness = 0.45;
      recommendedBumpScale = 0.16;
      break;
  }

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      const n = hash2D(x, y, seed);
      let heightVal = 0.5;
      let roughVal = recommendedRoughness;

      if (family === 'carved_stone' || family === 'desert_sandstone') {
        const brickRow = Math.floor(y / 12);
        const offsetX = (brickRow % 2) * 8;
        const seamY = y % 12 === 0;
        const seamX = (x + offsetX) % 16 === 0;
        heightVal = seamY || seamX ? 0.18 : 0.62 + (n - 0.5) * 0.28;
        roughVal = seamY || seamX ? 0.94 : recommendedRoughness + (n - 0.5) * 0.14;
      } else if (family === 'aged_timber') {
        const grain = Math.sin((x * 0.45) + n * 1.4) * 0.5 + 0.5;
        heightVal = 0.35 + grain * 0.5;
        roughVal = 0.72 + (1 - grain) * 0.22;
      } else if (family === 'woven_fabric') {
        const warp = (x % 4 < 2) ? 0.65 : 0.35;
        const weft = (y % 4 < 2) ? 0.65 : 0.35;
        heightVal = ((warp + weft) * 0.5) + (n - 0.5) * 0.12;
        roughVal = 0.84 + (n - 0.5) * 0.1;
      } else if (family === 'forged_bronze') {
        const hammer = hash2D(Math.floor(x / 4), Math.floor(y / 4), seed);
        heightVal = 0.5 + (hammer - 0.5) * 0.3;
        roughVal = 0.26 + n * 0.18;
      } else {
        // aether_crystal
        const facet = ((x ^ y) % 16) / 16;
        heightVal = 0.35 + facet * 0.6;
        roughVal = 0.12 + (1 - facet) * 0.16;
      }

      const shade = 0.82 + heightVal * 0.3;
      albedoData[idx] = clampByte(baseR * shade * tint.r);
      albedoData[idx + 1] = clampByte(baseG * shade * tint.g);
      albedoData[idx + 2] = clampByte(baseB * shade * tint.b);
      albedoData[idx + 3] = 255;

      const bByte = clampByte(heightVal * 255);
      bumpData[idx] = bByte;
      bumpData[idx + 1] = bByte;
      bumpData[idx + 2] = bByte;
      bumpData[idx + 3] = 255;

      const rByte = clampByte(roughVal * 255);
      roughData[idx] = rByte;
      roughData[idx + 1] = rByte;
      roughData[idx + 2] = rByte;
      roughData[idx + 3] = 255;
    }
  }

  const configureTex = (data: Uint8Array, isSrgb: boolean): THREE.DataTexture => {
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    if (isSrgb) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.needsUpdate = true;
    return tex;
  };

  const albedoMap = configureTex(albedoData, true);
  const bumpMap = configureTex(bumpData, false);
  const roughnessMap = configureTex(roughData, false);

  let disposed = false;
  return {
    family,
    resolution: size,
    albedoMap,
    bumpMap,
    roughnessMap,
    recommendedRoughness,
    recommendedMetalness,
    recommendedBumpScale,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      albedoMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}
