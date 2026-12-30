import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildIsoCitySceneLayout,
  clampIsoCamera,
  ISO_MAX_ZOOM,
  ISO_MIN_ZOOM,
  isoGridToScreen,
  pickIsoEntityAtScreenPoint,
  resolveIsoSpritePath,
  TILE_HEIGHT,
  TILE_WIDTH,
  type IsoBuildingKind,
  type IsoCameraState,
  type IsoCitySceneLayout,
  type IsoCityWorker,
  type IsoRenderableEntity,
} from '../utils/isometricCityEngine';

export interface IsometricCityViewportProps {
  cityLevel: number;
  population: number;
  buildings: Array<{ id: string; type: string; level: number; slotIndex?: number }>;
  emptyPlotCount: number;
  language: 'fa' | 'en';
  guidanceTargetKind?: IsoBuildingKind | null;
  onSelectBuilding?: (buildingId: string, slotIndex?: number) => void;
  onSelectEmptyPlot?: (slotIndex: number) => void;
}

type SpriteCacheEntry = HTMLImageElement | 'loading' | 'missing';

const DEFAULT_CAMERA: IsoCameraState = {
  panX: 0,
  panY: 32,
  zoom: 0.92,
};

const TAP_MOVE_THRESHOLD_PX = 8;

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number
): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - halfH);
  ctx.lineTo(cx + halfW, cy);
  ctx.lineTo(cx, cy + halfH);
  ctx.lineTo(cx - halfW, cy);
  ctx.closePath();
}

function drawIsoBox(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  height: number,
  topColor: string,
  leftColor: string,
  rightColor: string,
  strokeColor?: string
): void {
  // Left wall
  ctx.beginPath();
  ctx.moveTo(cx - halfW, cy);
  ctx.lineTo(cx, cy + halfH);
  ctx.lineTo(cx, cy + halfH - height);
  ctx.lineTo(cx - halfW, cy - height);
  ctx.closePath();
  ctx.fillStyle = leftColor;
  ctx.fill();
  if (strokeColor) {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Right wall
  ctx.beginPath();
  ctx.moveTo(cx, cy + halfH);
  ctx.lineTo(cx + halfW, cy);
  ctx.lineTo(cx + halfW, cy - height);
  ctx.lineTo(cx, cy + halfH - height);
  ctx.closePath();
  ctx.fillStyle = rightColor;
  ctx.fill();
  if (strokeColor) {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Top face
  drawDiamond(ctx, cx, cy - height, halfW, halfH);
  ctx.fillStyle = topColor;
  ctx.fill();
  if (strokeColor) {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function drawPitchedRoof(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  halfW: number,
  halfH: number,
  ridgeHeight: number,
  leftSlopeColor: string,
  rightSlopeColor: string,
  trimColor: string
): void {
  // Back-left slope (subtle overhang)
  ctx.beginPath();
  ctx.moveTo(cx - halfW * 1.06, baseY);
  ctx.lineTo(cx, baseY - halfH * 1.06);
  ctx.lineTo(cx - halfW * 0.35, baseY - ridgeHeight);
  ctx.closePath();
  ctx.fillStyle = leftSlopeColor;
  ctx.fill();

  // Front-left roof slope
  ctx.beginPath();
  ctx.moveTo(cx - halfW * 1.06, baseY);
  ctx.lineTo(cx, baseY + halfH * 1.06);
  ctx.lineTo(cx + halfW * 0.28, baseY - ridgeHeight + halfH * 0.25);
  ctx.lineTo(cx - halfW * 0.35, baseY - ridgeHeight);
  ctx.closePath();
  ctx.fillStyle = leftSlopeColor;
  ctx.fill();
  ctx.strokeStyle = trimColor;
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Front-right roof slope
  ctx.beginPath();
  ctx.moveTo(cx, baseY + halfH * 1.06);
  ctx.lineTo(cx + halfW * 1.06, baseY);
  ctx.lineTo(cx + halfW * 0.28, baseY - ridgeHeight + halfH * 0.25);
  ctx.closePath();
  ctx.fillStyle = rightSlopeColor;
  ctx.fill();
  ctx.strokeStyle = trimColor;
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Ridge cap
  ctx.beginPath();
  ctx.moveTo(cx - halfW * 0.35, baseY - ridgeHeight);
  ctx.lineTo(cx + halfW * 0.28, baseY - ridgeHeight + halfH * 0.25);
  ctx.strokeStyle = trimColor;
  ctx.lineWidth = 2.2;
  ctx.stroke();
}

function drawGoldenHourBackdrop(
  ctx: CanvasRenderingContext2D,
  vw: number,
  vh: number,
  camera: IsoCameraState,
  tSec: number
): void {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, vh * 0.65);
  skyGrad.addColorStop(0, '#1c3554');
  skyGrad.addColorStop(0.38, '#537a9e');
  skyGrad.addColorStop(0.76, '#d99e63');
  skyGrad.addColorStop(1, '#f5d292');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, vw, vh);

  // Soft painted horizon planet/moon
  const moonX = vw * 0.78 + camera.panX * 0.04;
  const moonY = vh * 0.16 + camera.panY * 0.02;
  const moonR = Math.min(vw, vh) * 0.055;
  const halo = ctx.createRadialGradient(moonX, moonY, moonR * 0.4, moonX, moonY, moonR * 3.2);
  halo.addColorStop(0, 'rgba(255, 244, 210, 0.55)');
  halo.addColorStop(0.5, 'rgba(255, 216, 150, 0.18)');
  halo.addColorStop(1, 'rgba(255, 216, 150, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR * 3.2, 0, Math.PI * 2);
  ctx.fill();

  const orbGrad = ctx.createLinearGradient(moonX - moonR, moonY - moonR, moonX + moonR, moonY + moonR);
  orbGrad.addColorStop(0, 'rgba(255, 250, 232, 0.92)');
  orbGrad.addColorStop(1, 'rgba(241, 198, 134, 0.62)');
  ctx.fillStyle = orbGrad;
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
  ctx.fill();

  // Gentle drifting high clouds
  ctx.fillStyle = 'rgba(255, 240, 212, 0.16)';
  for (let i = 0; i < 4; i++) {
    const drift = ((tSec * (6 + i * 2) + i * 280) % (vw + 320)) - 160;
    const cy = vh * (0.12 + i * 0.055);
    ctx.beginPath();
    ctx.ellipse(drift, cy, 78 + i * 16, 14 + i * 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Far snow-capped mountain range with subtle parallax
  const farShift = camera.panX * 0.08;
  const horizonY = vh * 0.36 + camera.panY * 0.05;
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 80);
  const farPeaks = [
    [-0.1, 0.04],
    [0.08, -0.07],
    [0.21, -0.01],
    [0.35, -0.11],
    [0.5, -0.03],
    [0.64, -0.13],
    [0.79, -0.04],
    [0.92, -0.09],
    [1.1, 0.03],
  ];
  for (const [px, py] of farPeaks) {
    ctx.lineTo(vw * px + farShift, horizonY + vh * py);
  }
  ctx.lineTo(vw, vh);
  ctx.lineTo(0, vh);
  ctx.closePath();
  const farMtnGrad = ctx.createLinearGradient(0, horizonY - 90, 0, horizonY + 90);
  farMtnGrad.addColorStop(0, '#6e7e98');
  farMtnGrad.addColorStop(0.55, '#596b7c');
  farMtnGrad.addColorStop(1, '#718e67');
  ctx.fillStyle = farMtnGrad;
  ctx.fill();

  // Snow caps on tall far peaks
  ctx.fillStyle = 'rgba(255, 249, 238, 0.58)';
  for (const [px, py] of [farPeaks[3], farPeaks[5], farPeaks[7]]) {
    const peakX = vw * px + farShift;
    const peakY = horizonY + vh * py;
    ctx.beginPath();
    ctx.moveTo(peakX, peakY);
    ctx.lineTo(peakX - 28, peakY + 22);
    ctx.lineTo(peakX - 8, peakY + 16);
    ctx.lineTo(peakX + 6, peakY + 23);
    ctx.lineTo(peakX + 26, peakY + 20);
    ctx.closePath();
    ctx.fill();
  }

  // Seamless rolling sunlit meadow filling the lower canvas (zero harsh island borders)
  const meadowTop = horizonY + 22;
  const meadowGrad = ctx.createLinearGradient(0, meadowTop, 0, vh);
  meadowGrad.addColorStop(0, '#789e52');
  meadowGrad.addColorStop(0.28, '#5f8b42');
  meadowGrad.addColorStop(0.72, '#4d7735');
  meadowGrad.addColorStop(1, '#3d6129');
  ctx.fillStyle = meadowGrad;
  ctx.fillRect(0, meadowTop, vw, vh - meadowTop);

  // Soft sunlit grass dapple patches around the valley center
  const center = isoGridToScreen(14, 14, camera, vw, vh);
  const valleyGlow = ctx.createRadialGradient(
    center.sx,
    center.sy,
    30 * camera.zoom,
    center.sx,
    center.sy,
    880 * camera.zoom
  );
  valleyGlow.addColorStop(0, 'rgba(176, 206, 98, 0.34)');
  valleyGlow.addColorStop(0.55, 'rgba(124, 166, 76, 0.16)');
  valleyGlow.addColorStop(1, 'rgba(61, 97, 41, 0)');
  ctx.fillStyle = valleyGlow;
  ctx.fillRect(0, meadowTop, vw, vh - meadowTop);
}

function drawRiverAndRoads(
  ctx: CanvasRenderingContext2D,
  layout: IsoCitySceneLayout,
  camera: IsoCameraState,
  vw: number,
  vh: number,
  tSec: number
): void {
  const hw = (TILE_WIDTH * 0.5) * camera.zoom;
  const hh = (TILE_HEIGHT * 0.5) * camera.zoom;

  // Riverbeds + animated shimmering water
  for (let i = 0; i < layout.riverTiles.length; i++) {
    const tile = layout.riverTiles[i];
    const p = isoGridToScreen(tile.gx + 0.5, tile.gy + 0.5, camera, vw, vh);
    if (p.sx < -hw * 2 || p.sx > vw + hw * 2 || p.sy < -hh * 2 || p.sy > vh + hh * 2) continue;

    // Sandy/mossy riverbank rim
    drawDiamond(ctx, p.sx, p.sy, hw * 1.12, hh * 1.12);
    ctx.fillStyle = '#9b8d6b';
    ctx.fill();

    // Water surface
    drawDiamond(ctx, p.sx, p.sy + 1.5 * camera.zoom, hw * 0.98, hh * 0.98);
    ctx.fillStyle = '#2d7d96';
    ctx.fill();

    // Animated water ripple highlight
    const wave = Math.sin(tSec * 2.1 + tile.gx * 0.7 + tile.gy * 0.4);
    if (wave > 0.1) {
      ctx.strokeStyle = `rgba(186, 238, 252, ${0.22 + wave * 0.25})`;
      ctx.lineWidth = Math.max(1, 1.5 * camera.zoom);
      ctx.beginPath();
      ctx.moveTo(p.sx - hw * 0.36, p.sy + wave * 2 * camera.zoom);
      ctx.lineTo(p.sx + hw * 0.28, p.sy - hh * 0.12 + wave * 2 * camera.zoom);
      ctx.stroke();
    }
  }

  // Warm cobblestone avenues & central plaza
  for (let i = 0; i < layout.roadTiles.length; i++) {
    const tile = layout.roadTiles[i];
    const p = isoGridToScreen(tile.gx + 0.5, tile.gy + 0.5, camera, vw, vh);
    if (p.sx < -hw * 2 || p.sx > vw + hw * 2 || p.sy < -hh * 2 || p.sy > vh + hh * 2) continue;

    drawDiamond(ctx, p.sx, p.sy, hw * 1.02, hh * 1.02);
    ctx.fillStyle = (tile.gx + tile.gy) % 2 === 0 ? '#c3b091' : '#b8a483';
    ctx.fill();
    ctx.strokeStyle = 'rgba(116, 98, 72, 0.35)';
    ctx.lineWidth = Math.max(0.6, 0.8 * camera.zoom);
    ctx.stroke();

    // Subtle center cobble accent
    drawDiamond(ctx, p.sx, p.sy, hw * 0.34, hh * 0.34);
    ctx.fillStyle = 'rgba(232, 218, 192, 0.22)';
    ctx.fill();
  }
}

function drawProceduralEntity(
  ctx: CanvasRenderingContext2D,
  entity: IsoRenderableEntity,
  cx: number,
  cy: number,
  zoom: number,
  tSec: number,
  isHovered: boolean
): void {
  const fw = entity.footprintW;
  const fh = entity.footprintH;
  const hw = (TILE_WIDTH * 0.5) * fw * zoom * 0.86;
  const hh = (TILE_HEIGHT * 0.5) * fh * zoom * 0.86;
  const lv = entity.level;

  // Soft ground shadow (skip on flat empty plots)
  if (entity.kind !== 'empty_plot') {
    ctx.fillStyle = 'rgba(18, 28, 14, 0.24)';
    ctx.beginPath();
    ctx.ellipse(
      cx + 6 * zoom,
      cy + 4 * zoom,
      hw * 0.96,
      hh * 0.92,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  if (isHovered && entity.interactive) {
    drawDiamond(ctx, cx, cy, hw * 1.15, hh * 1.15);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
    ctx.lineWidth = 2 * zoom;
    ctx.stroke();
  }

  switch (entity.kind) {
    case 'empty_plot': {
      drawDiamond(ctx, cx, cy, hw * 0.94, hh * 0.94);
      ctx.fillStyle = 'rgba(182, 152, 102, 0.65)';
      ctx.fill();
      ctx.save();
      ctx.setLineDash([5 * zoom, 4 * zoom]);
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.88)';
      ctx.lineWidth = Math.max(1.2, 1.8 * zoom);
      ctx.stroke();
      ctx.restore();

      // Corner stakes + subtle hammer/plus mark
      const stakeOffsets = [
        [0, -hh * 0.82],
        [hw * 0.82, 0],
        [0, hh * 0.82],
        [-hw * 0.82, 0],
      ];
      ctx.fillStyle = '#78350f';
      for (const [ox, oy] of stakeOffsets) {
        ctx.fillRect(cx + ox - 2 * zoom, cy + oy - 8 * zoom, 4 * zoom, 9 * zoom);
      }

      ctx.strokeStyle = 'rgba(255, 251, 235, 0.88)';
      ctx.lineWidth = Math.max(1.5, 2.2 * zoom);
      ctx.beginPath();
      ctx.moveTo(cx - 8 * zoom, cy);
      ctx.lineTo(cx + 8 * zoom, cy);
      ctx.moveTo(cx, cy - 5 * zoom);
      ctx.lineTo(cx, cy + 5 * zoom);
      ctx.stroke();
      return;
    }

    case 'bridge': {
      drawIsoBox(ctx, cx, cy, hw * 0.95, hh * 0.95, 7 * zoom, '#cbbba0', '#9f8f75', '#877860', '#6d5e48');
      // Bridge parapets
      ctx.fillStyle = '#b4a388';
      ctx.fillRect(cx - hw * 0.65, cy - 14 * zoom, 5 * zoom, 10 * zoom);
      ctx.fillRect(cx + hw * 0.55, cy - 14 * zoom, 5 * zoom, 10 * zoom);
      return;
    }

    case 'tree': {
      const sway = Math.sin(tSec * 1.4 + entity.gx * 0.8 + entity.gy * 0.5) * 1.8 * zoom;
      const trunkH = (12 + lv * 2) * zoom;
      ctx.fillStyle = '#6b4423';
      ctx.fillRect(cx - 3 * zoom, cy - trunkH, 6 * zoom, trunkH);

      const canopyR = (13 + lv * 2.5) * zoom;
      const shade = entity.id.charCodeAt(entity.id.length - 1) % 2 === 0 ? '#3f7d32' : '#4d8b3b';
      ctx.fillStyle = '#2d5e24';
      ctx.beginPath();
      ctx.arc(cx + sway, cy - trunkH - canopyR * 0.35, canopyR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.arc(cx - canopyR * 0.22 + sway, cy - trunkH - canopyR * 0.65, canopyR * 0.82, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#80b955';
      ctx.beginPath();
      ctx.arc(cx + canopyR * 0.15 + sway, cy - trunkH - canopyR * 0.9, canopyR * 0.55, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    case 'town_hall': {
      const wallH = (26 + lv * 5) * zoom;
      // Stone plinth
      drawIsoBox(ctx, cx, cy, hw * 0.98, hh * 0.98, 7 * zoom, '#cfc4ae', '#a69882', '#8e806b');
      // Main grand hall walls
      drawIsoBox(
        ctx,
        cx,
        cy - 7 * zoom,
        hw * 0.82,
        hh * 0.82,
        wallH,
        '#f1e6cf',
        '#e3d4b8',
        '#c7b596',
        '#786043'
      );
      // Warm arched windows
      ctx.fillStyle = '#fbbf24';
      for (let w = -1; w <= 1; w++) {
        ctx.fillRect(cx + w * 13 * zoom - 3 * zoom, cy - wallH * 0.58, 5 * zoom, 9 * zoom);
      }
      // Roof
      const roofLeft = lv >= 4 ? '#1e40af' : '#b45309';
      const roofRight = lv >= 4 ? '#1e3a8a' : '#92400e';
      drawPitchedRoof(ctx, cx, cy - 7 * zoom - wallH, hw * 0.86, hh * 0.86, 22 * zoom, roofLeft, roofRight, '#f59e0b');

      // Golden central dome/spire at Lv.4+
      if (lv >= 3) {
        const spireBaseY = cy - 7 * zoom - wallH - 18 * zoom;
        ctx.fillStyle = lv >= 4 ? '#f59e0b' : '#cbd5e1';
        ctx.beginPath();
        ctx.arc(cx, spireBaseY, 10 * zoom, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(cx - 1.4 * zoom, spireBaseY - 18 * zoom, 2.8 * zoom, 10 * zoom);
      }
      return;
    }

    case 'blacksmith': {
      const wallH = (18 + lv * 2.5) * zoom;
      drawIsoBox(ctx, cx, cy, hw * 0.9, hh * 0.9, wallH, '#a8a29e', '#78716c', '#57534e', '#44403c');
      drawPitchedRoof(ctx, cx, cy - wallH, hw * 0.92, hh * 0.92, 16 * zoom, '#475569', '#334155', '#1e293b');

      // Glowing open forge hearth
      const glowPulse = 0.72 + Math.sin(tSec * 7.5) * 0.25;
      ctx.fillStyle = `rgba(249, 115, 22, ${glowPulse})`;
      ctx.beginPath();
      ctx.arc(cx - hw * 0.32, cy - 6 * zoom, 7 * zoom, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(cx - hw * 0.32, cy - 5 * zoom, 3.6 * zoom, Math.PI, 0);
      ctx.fill();

      // Chimney & animated rising smoke puffs
      const chimX = cx + hw * 0.24;
      const chimY = cy - wallH - 17 * zoom;
      ctx.fillStyle = '#44403c';
      ctx.fillRect(chimX - 4 * zoom, chimY, 8 * zoom, 14 * zoom);
      for (let s = 0; s < 3; s++) {
        const cycle = (tSec * 0.55 + s * 0.33) % 1;
        const puffX = chimX + Math.sin(cycle * 5 + s) * 5 * zoom + cycle * 8 * zoom;
        const puffY = chimY - cycle * 26 * zoom;
        const puffR = (4 + cycle * 6) * zoom;
        ctx.fillStyle = `rgba(226, 232, 240, ${(1 - cycle) * 0.45})`;
        ctx.beginPath();
        ctx.arc(puffX, puffY, puffR, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    case 'market': {
      drawIsoBox(ctx, cx, cy, hw * 0.92, hh * 0.92, 4 * zoom, '#d6c3a5', '#b09a7a', '#968062');
      // Two striped market stalls
      const stallOffsets = [
        [-hw * 0.24, -4 * zoom, '#dc2626', '#fef3c7'],
        [hw * 0.24, 2 * zoom, '#0284c7', '#fef3c7'],
      ] as const;
      for (const [ox, oy, c1, c2] of stallOffsets) {
        drawIsoBox(ctx, cx + ox, cy + oy, hw * 0.36, hh * 0.36, 12 * zoom, c1, '#92400e', '#78350f');
        drawPitchedRoof(ctx, cx + ox, cy + oy - 12 * zoom, hw * 0.4, hh * 0.4, 8 * zoom, c1, c2, '#78350f');
      }
      return;
    }

    case 'farm': {
      drawDiamond(ctx, cx, cy, hw * 0.98, hh * 0.98);
      ctx.fillStyle = '#9a6b3b';
      ctx.fill();

      // Golden swaying wheat stalks
      const breeze = Math.sin(tSec * 2.3 + entity.gx) * 2.5 * zoom;
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = Math.max(1.1, 1.6 * zoom);
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          const sx = cx + (r - c) * hw * 0.14;
          const sy = cy + (r + c) * hh * 0.14;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + breeze, sy - 7 * zoom);
          ctx.stroke();
        }
      }

      // Cozy small granary barn on back corner
      drawIsoBox(ctx, cx, cy - hh * 0.42, hw * 0.34, hh * 0.34, 13 * zoom, '#f3e8d2', '#b91c1c', '#991b1b');
      drawPitchedRoof(ctx, cx, cy - hh * 0.42 - 13 * zoom, hw * 0.38, hh * 0.38, 9 * zoom, '#78350f', '#451a03', '#f59e0b');
      return;
    }

    case 'watermill': {
      const wallH = (18 + lv * 2) * zoom;
      drawIsoBox(ctx, cx, cy, hw * 0.85, hh * 0.85, wallH, '#eadbc0', '#d6c5a7', '#b5a283', '#6b553b');
      drawPitchedRoof(ctx, cx, cy - wallH, hw * 0.9, hh * 0.9, 15 * zoom, '#b45309', '#92400e', '#451a03');

      // Spinning waterwheel on the front-left side
      const wheelX = cx - hw * 0.56;
      const wheelY = cy - 4 * zoom;
      const wheelR = 13 * zoom;
      ctx.strokeStyle = '#5c3a1e';
      ctx.lineWidth = Math.max(1.5, 2.5 * zoom);
      ctx.beginPath();
      ctx.arc(wheelX, wheelY, wheelR, 0, Math.PI * 2);
      ctx.stroke();

      for (let sp = 0; sp < 6; sp++) {
        const ang = tSec * 1.8 + (sp * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(wheelX - Math.cos(ang) * wheelR, wheelY - Math.sin(ang) * wheelR);
        ctx.lineTo(wheelX + Math.cos(ang) * wheelR, wheelY + Math.sin(ang) * wheelR);
        ctx.stroke();
      }
      return;
    }

    case 'barracks': {
      const wallH = (20 + lv * 2.5) * zoom;
      drawIsoBox(ctx, cx, cy, hw * 0.88, hh * 0.88, wallH, '#cbd5e1', '#94a3b8', '#64748b', '#334155');
      drawPitchedRoof(ctx, cx, cy - wallH, hw * 0.9, hh * 0.9, 13 * zoom, '#991b1b', '#7f1d1d', '#fbbf24');
      // Crimson banner
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(cx - 2 * zoom, cy - wallH - 22 * zoom, 8 * zoom, 10 * zoom);
      return;
    }

    case 'academy': {
      const wallH = (28 + lv * 3.5) * zoom;
      drawIsoBox(ctx, cx, cy, hw * 0.82, hh * 0.82, wallH, '#e2e8f0', '#cbd5e1', '#94a3b8', '#475569');
      drawPitchedRoof(ctx, cx, cy - wallH, hw * 0.88, hh * 0.88, 22 * zoom, '#2563eb', '#1d4ed8', '#93c5fd');
      return;
    }

    case 'wall_tower': {
      const wallH = (24 + lv * 2) * zoom;
      drawIsoBox(ctx, cx, cy, hw * 0.84, hh * 0.84, wallH, '#cbd5e1', '#94a3b8', '#64748b', '#334155');
      // Crenellations
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(cx - hw * 0.45, cy - wallH - 5 * zoom, 5 * zoom, 5 * zoom);
      ctx.fillRect(cx + hw * 0.2, cy - wallH - 5 * zoom, 5 * zoom, 5 * zoom);
      return;
    }

    case 'house':
    default: {
      const wallH = (11 + lv * 1.6) * zoom;
      drawIsoBox(ctx, cx, cy, hw * 0.82, hh * 0.82, wallH, '#f5ead6', '#e6d6bc', '#cbb798', '#856b4d');
      // Warm glowing window
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(cx - 5 * zoom, cy - wallH * 0.6, 4 * zoom, 4 * zoom);
      const roofA = lv >= 3 ? '#c2410c' : '#b45309';
      const roofB = lv >= 3 ? '#9a3412' : '#78350f';
      drawPitchedRoof(ctx, cx, cy - wallH, hw * 0.9, hh * 0.9, 10 * zoom, roofA, roofB, '#5c3a1e');
      return;
    }
  }
}

function drawGuidancePointer(
  ctx: CanvasRenderingContext2D,
  entity: IsoRenderableEntity,
  cx: number,
  cy: number,
  zoom: number,
  tSec: number
): void {
  const hw = (TILE_WIDTH * 0.5) * entity.footprintW * zoom;
  const hh = (TILE_HEIGHT * 0.5) * entity.footprintH * zoom;
  const pulse = 0.5 + 0.5 * Math.sin(tSec * 4.5);

  // Pulsing ground ring
  drawDiamond(ctx, cx, cy, hw * (0.95 + pulse * 0.14), hh * (0.95 + pulse * 0.14));
  ctx.strokeStyle = `rgba(250, 204, 21, ${0.55 + pulse * 0.4})`;
  ctx.lineWidth = Math.max(2, 3 * zoom);
  ctx.stroke();

  // Bouncing golden arrow above structure
  const bounce = Math.sin(tSec * 5.5) * 7 * zoom;
  const baseOffset = entity.kind === 'empty_plot' ? 32 : 76 + entity.level * 5;
  const tipY = cy - baseOffset * zoom + bounce;

  ctx.save();
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#713f12';
  ctx.lineWidth = Math.max(1.5, 2 * zoom);

  ctx.beginPath();
  ctx.moveTo(cx, tipY + 14 * zoom);
  ctx.lineTo(cx - 12 * zoom, tipY - 2 * zoom);
  ctx.lineTo(cx - 5 * zoom, tipY - 2 * zoom);
  ctx.lineTo(cx - 5 * zoom, tipY - 16 * zoom);
  ctx.lineTo(cx + 5 * zoom, tipY - 16 * zoom);
  ctx.lineTo(cx + 5 * zoom, tipY - 2 * zoom);
  ctx.lineTo(cx + 12 * zoom, tipY - 2 * zoom);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawWorkers(
  ctx: CanvasRenderingContext2D,
  workers: readonly IsoCityWorker[],
  camera: IsoCameraState,
  vw: number,
  vh: number,
  tSec: number
): void {
  const zoom = camera.zoom;
  for (let i = 0; i < workers.length; i++) {
    const w = workers[i];
    const phase = (tSec * w.speed * 0.25 + i * 0.17) % 2;
    const pingPong = phase <= 1 ? phase : 2 - phase;
    const gx = w.homeGx + (w.targetGx - w.homeGx) * pingPong;
    const gy = w.homeGy + (w.targetGy - w.homeGy) * pingPong;

    const p = isoGridToScreen(gx, gy, camera, vw, vh);
    if (p.sx < -40 || p.sx > vw + 40 || p.sy < -40 || p.sy > vh + 40) continue;

    const bob = Math.abs(Math.sin(tSec * 9 * w.speed + i)) * 2.2 * zoom;

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.beginPath();
    ctx.ellipse(p.sx, p.sy + 1 * zoom, 4 * zoom, 2 * zoom, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cloak body
    ctx.fillStyle = w.cloakHex;
    ctx.beginPath();
    ctx.moveTo(p.sx, p.sy - 11 * zoom - bob);
    ctx.lineTo(p.sx - 4 * zoom, p.sy - bob);
    ctx.lineTo(p.sx + 4 * zoom, p.sy - bob);
    ctx.closePath();
    ctx.fill();

    // Head
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(p.sx, p.sy - 13 * zoom - bob, 2.7 * zoom, 0, Math.PI * 2);
    ctx.fill();

    // High-tier hunter subtle golden crest
    if (w.role === 'hunter' && w.tier >= 5) {
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
      ctx.lineWidth = Math.max(1, 1.3 * zoom);
      ctx.beginPath();
      ctx.arc(p.sx, p.sy - 13 * zoom - bob, 4.4 * zoom, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

export const IsometricCityViewport: React.FC<IsometricCityViewportProps> = ({
  cityLevel,
  population,
  buildings,
  emptyPlotCount,
  language,
  guidanceTargetKind = null,
  onSelectBuilding,
  onSelectEmptyPlot,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraRef = useRef<IsoCameraState>({ ...DEFAULT_CAMERA });
  const spriteCacheRef = useRef<Map<string, SpriteCacheEntry>>(new Map());
  const hoveredEntityRef = useRef<IsoRenderableEntity | null>(null);
  const [hoveredLabel, setHoveredLabel] = useState<{ text: string; sx: number; sy: number } | null>(null);
  const [zoomPercent, setZoomPercent] = useState<number>(Math.round(DEFAULT_CAMERA.zoom * 100));

  const layout = useMemo(
    () =>
      buildIsoCitySceneLayout({
        cityLevel,
        population,
        buildings,
        emptyPlotCount,
        guidanceTargetKind,
        seed: 4201,
      }),
    [cityLevel, population, buildings, emptyPlotCount, guidanceTargetKind]
  );

  const layoutRef = useRef<IsoCitySceneLayout>(layout);
  layoutRef.current = layout;

  const getOrLoadSprite = useCallback((entity: IsoRenderableEntity): HTMLImageElement | null => {
    const path = resolveIsoSpritePath(entity.kind, entity.level);
    const cache = spriteCacheRef.current;
    const existing = cache.get(path);
    if (existing === 'loading' || existing === 'missing') return null;
    if (existing) {
      return existing.complete && existing.naturalWidth > 0 ? existing : null;
    }

    cache.set(path, 'loading');
    const img = new Image();
    img.onload = () => {
      cache.set(path, img);
    };
    img.onerror = () => {
      cache.set(path, 'missing');
    };
    img.src = path;
    return null;
  }, []);

  // Main HiDPI render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let viewportW = container.clientWidth || 800;
    let viewportH = container.clientHeight || 600;

    const syncCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      viewportW = Math.max(1, rect.width);
      viewportH = Math.max(1, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(viewportW * dpr);
      const targetH = Math.round(viewportH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncCanvasSize();
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            syncCanvasSize();
          })
        : null;
    resizeObserver?.observe(container);
    window.addEventListener('resize', syncCanvasSize);

    const renderFrame = (timestamp: number) => {
      const tSec = timestamp * 0.001;
      const cam = cameraRef.current;
      const activeLayout = layoutRef.current;
      const hoveredId = hoveredEntityRef.current?.id ?? null;

      ctx.clearRect(0, 0, viewportW, viewportH);
      drawGoldenHourBackdrop(ctx, viewportW, viewportH, cam, tSec);
      drawRiverAndRoads(ctx, activeLayout, cam, viewportW, viewportH, tSec);

      // Depth-sorted entities (painter's algorithm)
      const entities = activeLayout.entities;
      let guidanceTarget: { entity: IsoRenderableEntity; sx: number; sy: number } | null = null;

      for (let i = 0; i < entities.length; i++) {
        const entity = entities[i];
        const centerGx = entity.gx + entity.footprintW * 0.5;
        const centerGy = entity.gy + entity.footprintH * 0.5;
        const screen = isoGridToScreen(centerGx, centerGy, cam, viewportW, viewportH);

        // Frustum cull with generous margin
        const margin = 180 * cam.zoom;
        if (
          screen.sx < -margin ||
          screen.sx > viewportW + margin ||
          screen.sy < -margin ||
          screen.sy > viewportH + margin * 1.4
        ) {
          continue;
        }

        const spriteImg = getOrLoadSprite(entity);
        if (spriteImg) {
          const targetW = TILE_WIDTH * entity.footprintW * cam.zoom * 1.15;
          const aspect = spriteImg.naturalHeight / Math.max(1, spriteImg.naturalWidth);
          const targetH = targetW * aspect;

          ctx.fillStyle = 'rgba(18, 28, 14, 0.22)';
          ctx.beginPath();
          ctx.ellipse(
            screen.sx,
            screen.sy + 4 * cam.zoom,
            targetW * 0.36,
            TILE_HEIGHT * entity.footprintH * cam.zoom * 0.35,
            0,
            0,
            Math.PI * 2
          );
          ctx.fill();

          ctx.drawImage(
            spriteImg,
            screen.sx - targetW * 0.5,
            screen.sy + TILE_HEIGHT * entity.footprintH * cam.zoom * 0.32 - targetH,
            targetW,
            targetH
          );
        } else {
          drawProceduralEntity(
            ctx,
            entity,
            screen.sx,
            screen.sy,
            cam.zoom,
            tSec,
            entity.id === hoveredId
          );
        }

        if (entity.isGuidanceTarget) {
          guidanceTarget = { entity, sx: screen.sx, sy: screen.sy };
        }
      }

      drawWorkers(ctx, activeLayout.workers, cam, viewportW, viewportH, tSec);

      if (guidanceTarget) {
        drawGuidancePointer(
          ctx,
          guidanceTarget.entity,
          guidanceTarget.sx,
          guidanceTarget.sy,
          cam.zoom,
          tSec
        );
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', syncCanvasSize);
    };
  }, [getOrLoadSprite]);

  // Pointer, Touch Pinch, and Wheel interactions
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let isDragging = false;
    let dragMoved = false;
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastY = 0;

    let pinchActive = false;
    let pinchStartDist = 0;
    let pinchStartZoom = DEFAULT_CAMERA.zoom;

    const getLocalCoords = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      return {
        sx: clientX - rect.left,
        sy: clientY - rect.top,
        vw: Math.max(1, rect.width),
        vh: Math.max(1, rect.height),
      };
    };

    const handleTapPick = (clientX: number, clientY: number) => {
      const { sx, sy, vw, vh } = getLocalCoords(clientX, clientY);
      const picked = pickIsoEntityAtScreenPoint(sx, sy, layoutRef.current, cameraRef.current, vw, vh);
      if (!picked) return;
      if (picked.kind === 'empty_plot') {
        onSelectEmptyPlot?.(picked.slotIndex ?? 0);
      } else {
        onSelectBuilding?.(picked.id, picked.slotIndex);
      }
    };

    const updateHover = (clientX: number, clientY: number) => {
      const { sx, sy, vw, vh } = getLocalCoords(clientX, clientY);
      const picked = pickIsoEntityAtScreenPoint(sx, sy, layoutRef.current, cameraRef.current, vw, vh);
      hoveredEntityRef.current = picked;
      if (picked) {
        const label = language === 'fa' ? picked.labelFa || picked.labelEn : picked.labelEn || picked.labelFa;
        canvas.style.cursor = 'pointer';
        if (label) {
          setHoveredLabel({ text: label, sx, sy });
          return;
        }
      } else {
        canvas.style.cursor = isDragging ? 'grabbing' : 'grab';
      }
      setHoveredLabel(null);
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      isDragging = true;
      dragMoved = false;
      startX = e.clientX;
      startY = e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.style.cursor = 'grabbing';
    };

    const onMouseMove = (e: MouseEvent) => {
      if (isDragging) {
        const totalDist = Math.hypot(e.clientX - startX, e.clientY - startY);
        if (totalDist > TAP_MOVE_THRESHOLD_PX) {
          dragMoved = true;
        }
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        cameraRef.current = clampIsoCamera({
          ...cameraRef.current,
          panX: cameraRef.current.panX + dx,
          panY: cameraRef.current.panY + dy,
        });
        setHoveredLabel(null);
        return;
      }
      updateHover(e.clientX, e.clientY);
    };

    const onMouseUp = (e: MouseEvent) => {
      if (!isDragging) return;
      isDragging = false;
      canvas.style.cursor = 'grab';
      if (!dragMoved) {
        handleTapPick(e.clientX, e.clientY);
      }
    };

    const onMouseLeave = () => {
      isDragging = false;
      hoveredEntityRef.current = null;
      setHoveredLabel(null);
      canvas.style.cursor = 'grab';
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { sx, sy, vw, vh } = getLocalCoords(e.clientX, e.clientY);
      const prevCam = cameraRef.current;
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      const nextZoom = Math.min(ISO_MAX_ZOOM, Math.max(ISO_MIN_ZOOM, prevCam.zoom * factor));
      if (nextZoom === prevCam.zoom) return;

      // Zoom toward pointer position
      const ratio = nextZoom / prevCam.zoom;
      const offsetX = sx - vw * 0.5 - prevCam.panX;
      const offsetY = sy - vh * 0.5 - prevCam.panY;
      const nextPanX = sx - vw * 0.5 - offsetX * ratio;
      const nextPanY = sy - vh * 0.5 - offsetY * ratio;

      cameraRef.current = clampIsoCamera({
        panX: nextPanX,
        panY: nextPanY,
        zoom: nextZoom,
      });
      setZoomPercent(Math.round(cameraRef.current.zoom * 100));
    };

    const getTouchDist = (t1: Touch, t2: Touch) =>
      Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        pinchActive = true;
        isDragging = false;
        pinchStartDist = Math.max(1, getTouchDist(e.touches[0], e.touches[1]));
        pinchStartZoom = cameraRef.current.zoom;
        return;
      }
      if (e.touches.length === 1) {
        const touch = e.touches[0];
        isDragging = true;
        dragMoved = false;
        pinchActive = false;
        startX = touch.clientX;
        startY = touch.clientY;
        lastX = touch.clientX;
        lastY = touch.clientY;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (pinchActive && e.touches.length === 2) {
        e.preventDefault();
        const dist = getTouchDist(e.touches[0], e.touches[1]);
        const nextZoom = pinchStartZoom * (dist / pinchStartDist);
        cameraRef.current = clampIsoCamera({
          ...cameraRef.current,
          zoom: nextZoom,
        });
        setZoomPercent(Math.round(cameraRef.current.zoom * 100));
        return;
      }
      if (isDragging && e.touches.length === 1) {
        e.preventDefault();
        const touch = e.touches[0];
        const totalDist = Math.hypot(touch.clientX - startX, touch.clientY - startY);
        if (totalDist > TAP_MOVE_THRESHOLD_PX) {
          dragMoved = true;
        }
        const dx = touch.clientX - lastX;
        const dy = touch.clientY - lastY;
        lastX = touch.clientX;
        lastY = touch.clientY;
        cameraRef.current = clampIsoCamera({
          ...cameraRef.current,
          panX: cameraRef.current.panX + dx,
          panY: cameraRef.current.panY + dy,
        });
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (pinchActive && e.touches.length < 2) {
        pinchActive = false;
      }
      if (isDragging && e.touches.length === 0) {
        isDragging = false;
        if (!dragMoved && e.changedTouches.length > 0) {
          const touch = e.changedTouches[0];
          handleTapPick(touch.clientX, touch.clientY);
        }
      }
    };

    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    canvas.addEventListener('mouseleave', onMouseLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('touchstart', onTouchStart, { passive: true });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd, { passive: true });
    canvas.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      canvas.removeEventListener('mouseleave', onMouseLeave);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
      canvas.removeEventListener('touchend', onTouchEnd);
      canvas.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [language, onSelectBuilding, onSelectEmptyPlot]);

  const adjustZoom = (delta: number) => {
    cameraRef.current = clampIsoCamera({
      ...cameraRef.current,
      zoom: cameraRef.current.zoom + delta,
    });
    setZoomPercent(Math.round(cameraRef.current.zoom * 100));
  };

  const resetCamera = () => {
    cameraRef.current = { ...DEFAULT_CAMERA };
    setZoomPercent(Math.round(DEFAULT_CAMERA.zoom * 100));
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden select-none bg-slate-950"
    >
      <canvas
        ref={canvasRef}
        className="block w-full h-full touch-none cursor-grab"
        aria-label={language === 'fa' ? 'نمای شهر ایزومتریک' : 'Isometric City Viewport'}
      />

      {hoveredLabel && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md bg-slate-900/90 px-2.5 py-1 text-xs font-medium text-amber-100 shadow-lg border border-amber-400/40 whitespace-nowrap"
          style={{ left: hoveredLabel.sx, top: Math.max(28, hoveredLabel.sy - 14) }}
        >
          {hoveredLabel.text}
        </div>
      )}

      <div
        className={`absolute bottom-4 ${language === 'fa' ? 'left-4' : 'right-4'} z-10 flex items-center gap-1.5 rounded-lg bg-slate-900/80 p-1.5 backdrop-blur-sm border border-amber-200/20 shadow-lg`}
      >
        <button
          type="button"
          onClick={() => adjustZoom(0.2)}
          className="flex h-10 w-10 items-center justify-center rounded-md text-amber-100 hover:bg-amber-500/20 active:scale-95 transition-colors font-semibold text-base"
          aria-label={language === 'fa' ? 'بزرگنمایی' : 'Zoom in'}
        >
          +
        </button>
        <span className="min-w-[3.2rem] text-center text-xs font-medium tabular-nums text-amber-100/90">
          {zoomPercent}%
        </span>
        <button
          type="button"
          onClick={() => adjustZoom(-0.2)}
          className="flex h-10 w-10 items-center justify-center rounded-md text-amber-100 hover:bg-amber-500/20 active:scale-95 transition-colors font-semibold text-base"
          aria-label={language === 'fa' ? 'کوچکنمایی' : 'Zoom out'}
        >
          −
        </button>
        <button
          type="button"
          onClick={resetCamera}
          className="flex h-10 px-2.5 items-center justify-center rounded-md text-xs font-medium text-amber-200 hover:bg-amber-500/20 active:scale-95 transition-colors whitespace-nowrap"
          aria-label={language === 'fa' ? 'بازنشانی دوربین' : 'Reset camera'}
        >
          {language === 'fa' ? 'مرکز' : 'Center'}
        </button>
      </div>
    </div>
  );
};

export default IsometricCityViewport;
