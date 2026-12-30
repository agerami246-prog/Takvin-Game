import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { WebGLSceneLifecycleGuard } from './WebGLSceneLifecycleGuard';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { ArrowRight, Check, ChevronDown, Lock, RotateCcw, Sparkles, X } from 'lucide-react';
import { LawComprehensionTrial } from './LawComprehensionTrial';
import {
  evaluateDaoTrialAnswer,
  generateDaoTrialChallenge,
  type DaoTrialOutcome,
} from '../utils/daoLawMiniGameEngine';
import {
  commitMasteredLawId,
  isLawOrbMastered,
  normalizeMasteredLawId,
} from '../utils/offlineStateIntegrityEngine';
import { resolveSafeHallOfLawsOrbRadius } from '../utils/lawComprehensionSafetyEngine';

export interface HallOfLawsItem {
  id: string;
  name: string;
  description?: string;
  category?: string;
  unlocked: boolean;
  active?: boolean;
}

export interface HallOfLaws3DProps {
  laws: Array<{
    id: string;
    name: string;
    description?: string;
    category?: string;
    unlocked: boolean;
    active?: boolean;
  }>;
  masteredLawIds?: ReadonlyArray<string>;
  onMasterLaw?: (lawId: string) => void;
  onSelectLaw: (lawId: string) => void;
  onClose: () => void;
}

interface PlacedLawNode {
  law: HallOfLawsItem;
  index: number;
  x: number;
  z: number;
  angle: number;
  baseY: number;
  tone: 'gold' | 'cyan';
}

// Module-level scratch vectors to guarantee strictly zero allocations inside useFrame
const _camTargetGoal = new THREE.Vector3(0, 1.35, 0);
const _defaultTarget = new THREE.Vector3(0, 1.35, 0);

const PILLAR_COUNT = 8;
const PILLAR_RADIUS = 10.6;
const TABLET_COUNT = 8;
const TABLET_RADIUS = 8.95;

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererStr = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return false;
  }
}

function createTempleFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size * 0.5;
    const cy = size * 0.5;

    // Deep basalt cosmic stone base
    const baseGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.5);
    baseGrad.addColorStop(0, '#22283d');
    baseGrad.addColorStop(0.45, '#191f32');
    baseGrad.addColorStop(0.85, '#141828');
    baseGrad.addColorStop(1, '#0e1220');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, size, size);

    // Concentric carved flagstone rings
    const rings = [110, 180, 260, 340, 420, 488];
    for (let rIdx = 0; rIdx < rings.length; rIdx += 1) {
      const rOuter = rings[rIdx];
      const rInner = rIdx === 0 ? 48 : rings[rIdx - 1];
      const segments = 16 + rIdx * 8;
      for (let s = 0; s < segments; s += 1) {
        const a0 = (s / segments) * Math.PI * 2;
        const a1 = ((s + 1) / segments) * Math.PI * 2;
        const shade = 24 + ((s * 17 + rIdx * 29) % 16);
        ctx.fillStyle = `rgba(${shade + 12}, ${shade + 18}, ${shade + 34}, 0.55)`;
        ctx.beginPath();
        ctx.arc(cx, cy, rOuter - 2, a0 + 0.008, a1 - 0.008);
        ctx.arc(cx, cy, rInner + 2, a1 - 0.008, a0 + 0.008, true);
        ctx.closePath();
        ctx.fill();

        // Chiseled mortar seam
        ctx.strokeStyle = 'rgba(6, 9, 18, 0.85)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }

    // Subtle inlaid bronze/gold celestial meridians
    ctx.strokeStyle = 'rgba(245, 193, 92, 0.34)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 112, cy + Math.sin(a) * 112);
      ctx.lineTo(cx + Math.cos(a) * 484, cy + Math.sin(a) * 484);
      ctx.stroke();
    }

    // Inlaid gold & astral cyan rings
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.42)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 260, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 420, 0, Math.PI * 2);
    ctx.stroke();

    // Stone mineral grain speckles
    for (let i = 0; i < 900; i += 1) {
      const s1 = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1);
      const s2 = Math.abs((Math.sin(i * 78.233) * 43758.5453) % 1);
      const px = s1 * size;
      const py = s2 * size;
      const isLight = i % 5 === 0;
      ctx.fillStyle = isLight ? 'rgba(186, 204, 240, 0.08)' : 'rgba(5, 7, 14, 0.2)';
      ctx.fillRect(px, py, isLight ? 2.5 : 3, isLight ? 2.5 : 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createSanctumMandalaTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const cx = size * 0.5;
    const cy = size * 0.5;

    const glow = ctx.createRadialGradient(cx, cy, 12, cx, cy, 248);
    glow.addColorStop(0, 'rgba(251, 191, 36, 0.36)');
    glow.addColorStop(0.45, 'rgba(56, 189, 248, 0.22)');
    glow.addColorStop(0.82, 'rgba(245, 158, 11, 0.1)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, 248, 0, Math.PI * 2);
    ctx.fill();

    // Concentric astrolabe circles
    const circles: Array<{ r: number; color: string; width: number }> = [
      { r: 236, color: '#fbbf24', width: 4 },
      { r: 214, color: '#38bdf8', width: 2.5 },
      { r: 162, color: '#fbbf24', width: 3 },
      { r: 108, color: '#38bdf8', width: 2.5 },
      { r: 58, color: '#fde68a', width: 2.5 },
    ];
    for (let i = 0; i < circles.length; i += 1) {
      const c = circles[i];
      ctx.strokeStyle = c.color;
      ctx.shadowColor = c.color;
      ctx.shadowBlur = 10;
      ctx.lineWidth = c.width;
      ctx.beginPath();
      ctx.arc(cx, cy, c.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Interlocking octagram sacred geometry
    const drawStar = (sides: number, radius: number, offset: number, color: string) => {
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i <= sides; i += 1) {
        const a = (i / sides) * Math.PI * 2 + offset;
        const px = cx + Math.cos(a) * radius;
        const py = cy + Math.sin(a) * radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };

    drawStar(4, 212, 0, '#fbbf24');
    drawStar(4, 212, Math.PI / 4, '#38bdf8');
    drawStar(8, 160, Math.PI / 8, '#fde68a');

    // Runic compass notches
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 32; i += 1) {
      const a = (i / 32) * Math.PI * 2;
      const r0 = i % 4 === 0 ? 214 : 222;
      const r1 = 234;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createPillarStoneTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1b2236';
    ctx.fillRect(0, 0, 256, 512);

    // Fluted vertical stone grooves
    for (let x = 0; x < 256; x += 32) {
      const grad = ctx.createLinearGradient(x, 0, x + 32, 0);
      grad.addColorStop(0, '#101524');
      grad.addColorStop(0.35, '#26304a');
      grad.addColorStop(0.65, '#2d3958');
      grad.addColorStop(1, '#101524');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, 32, 512);
    }

    // Horizontal stone block seams
    ctx.strokeStyle = 'rgba(7, 10, 18, 0.72)';
    ctx.lineWidth = 3;
    for (let y = 64; y < 512; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }

    // Carved gold celestial frieze band
    ctx.fillStyle = 'rgba(245, 193, 92, 0.22)';
    ctx.fillRect(0, 224, 256, 64);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.6)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 224, 256, 64);
    for (let x = 16; x < 256; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 236);
      ctx.lineTo(x + 12, 256);
      ctx.lineTo(x, 276);
      ctx.lineTo(x - 12, 256);
      ctx.closePath();
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createRuneTabletTexture(variant: number, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const isGold = variant % 2 === 0;
    const glowColor = isGold ? '#fbbf24' : '#38bdf8';
    const subGlow = isGold ? 'rgba(251, 191, 36, 0.16)' : 'rgba(56, 189, 248, 0.16)';

    // Carved dark obsidian tablet stone
    ctx.fillStyle = '#121728';
    ctx.fillRect(0, 0, 256, 384);

    const vignette = ctx.createRadialGradient(128, 192, 20, 128, 192, 210);
    vignette.addColorStop(0, subGlow);
    vignette.addColorStop(1, 'rgba(8, 10, 18, 0.85)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, 256, 384);

    // Engraved outer border
    ctx.strokeStyle = glowColor;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 12;
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, 220, 348);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(28, 28, 200, 328);

    // Ancient geometric Dao sigils (distinct per variant)
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const drawCircle = (x: number, y: number, r: number) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
    };

    const drawLine = (x1: number, y1: number, x2: number, y2: number) => {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };

    if (variant === 0) {
      // Celestial Axis & Twin Orbits
      drawCircle(128, 130, 52);
      drawCircle(128, 130, 22);
      drawLine(128, 56, 128, 324);
      drawLine(68, 224, 188, 224);
      drawLine(86, 268, 170, 268);
      drawLine(128, 224, 96, 308);
      drawLine(128, 224, 160, 308);
    } else if (variant === 1) {
      // Astral Prism & Star Gate
      drawLine(128, 62, 194, 172);
      drawLine(194, 172, 62, 172);
      drawLine(62, 172, 128, 62);
      drawLine(128, 232, 194, 122);
      drawLine(194, 122, 62, 122);
      drawLine(62, 122, 128, 232);
      drawCircle(128, 148, 24);
      drawLine(76, 282, 180, 282);
      drawLine(100, 310, 156, 310);
    } else if (variant === 2) {
      // Spiral Dao Pillars
      drawCircle(128, 192, 66);
      drawLine(80, 88, 176, 88);
      drawLine(80, 296, 176, 296);
      drawLine(128, 88, 128, 296);
      drawLine(72, 192, 184, 192);
      drawCircle(128, 192, 20);
    } else {
      // Twin Crescent Law Rune
      drawCircle(128, 118, 42);
      drawCircle(128, 256, 42);
      drawLine(128, 160, 128, 214);
      drawLine(74, 188, 182, 188);
      drawLine(86, 118, 170, 118);
      drawLine(86, 256, 170, 256);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createCosmicMoteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255, 250, 232, 1)');
    grad.addColorStop(0.35, 'rgba(186, 230, 253, 0.72)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function computeLawRingLayout(laws: HallOfLawsItem[]): PlacedLawNode[] {
  const total = laws.length;
  if (total === 0) return [];

  const nodes: PlacedLawNode[] = [];
  if (total <= 12) {
    const radius = resolveSafeHallOfLawsOrbRadius(total <= 4 ? 5.2 : 6.15);
    for (let i = 0; i < total; i += 1) {
      const angle = (i / total) * Math.PI * 2 - Math.PI / 2;
      const law = laws[i];
      nodes.push({
        law,
        index: i,
        x: Math.cos(angle) * radius,
        z: Math.sin(angle) * radius,
        angle,
        baseY: 0,
        tone: law.active || i % 2 === 0 ? 'gold' : 'cyan',
      });
    }
    return nodes;
  }

  // Two balanced concentric rings for larger sets of Dao Laws
  const innerCount = Math.min(12, Math.ceil(total * 0.48));
  const outerCount = total - innerCount;
  for (let i = 0; i < total; i += 1) {
    const isInner = i < innerCount;
    const localIdx = isInner ? i : i - innerCount;
    const ringCount = isInner ? innerCount : outerCount;
    const radius = resolveSafeHallOfLawsOrbRadius(isInner ? 5.15 : 8.15);
    const phase = isInner ? -Math.PI / 2 : -Math.PI / 2 + Math.PI / ringCount;
    const angle = (localIdx / ringCount) * Math.PI * 2 + phase;
    const law = laws[i];
    nodes.push({
      law,
      index: i,
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius,
      angle,
      baseY: isInner ? 0 : 0.14,
      tone: law.active || i % 2 === 0 ? 'gold' : 'cyan',
    });
  }
  return nodes;
}

const CosmicEnvironmentRig: React.FC = () => {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);

    const prevEnv = scene.environment;
    const prevBg = scene.background;
    const prevFog = scene.fog;

    scene.environment = envTarget.texture;
    scene.background = new THREE.Color('#060814');
    scene.fog = new THREE.FogExp2('#060814', 0.017);

    return () => {
      scene.environment = prevEnv;
      scene.background = prevBg;
      scene.fog = prevFog;
      envTarget.dispose();
      roomEnv.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);

  return null;
};

interface CosmicTempleSceneProps {
  nodes: PlacedLawNode[];
  selectedLawId: string | null;
  isSoftwareGl: boolean;
  prefersReducedMotion: boolean;
  onSelectOrb: (lawId: string) => void;
  onClearSelection: () => void;
}

const CosmicTempleScene: React.FC<CosmicTempleSceneProps> = ({
  nodes,
  selectedLawId,
  isSoftwareGl,
  prefersReducedMotion,
  onSelectOrb,
  onClearSelection,
}) => {
  const { gl } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const isUserOrbitingRef = useRef(false);
  const focusActiveRef = useRef(false);

  // Refs for strictly zero-allocation useFrame animations
  const mandalaRef = useRef<THREE.Mesh>(null);
  const astrolabeOuterRef = useRef<THREE.Mesh>(null);
  const astrolabeInnerRef = useRef<THREE.Mesh>(null);
  const astrolabeCoreRef = useRef<THREE.Mesh>(null);
  const starFieldRef = useRef<THREE.Points>(null);
  const dustPointsRef = useRef<THREE.Points>(null);
  const pillarCrystalRefs = useRef<Array<THREE.Mesh | null>>([]);
  const tabletGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const orbHolderRefs = useRef<Array<THREE.Group | null>>([]);
  const orbRingARefs = useRef<Array<THREE.Mesh | null>>([]);
  const orbRingBRefs = useRef<Array<THREE.Mesh | null>>([]);
  const orbSelectRingRefs = useRef<Array<THREE.Mesh | null>>([]);

  // Keep latest reactive values in refs for zero-allocation frame loop
  const nodesRef = useRef<PlacedLawNode[]>(nodes);
  nodesRef.current = nodes;
  const selectedIdRef = useRef<string | null>(selectedLawId);
  selectedIdRef.current = selectedLawId;
  const reducedMotionRef = useRef(prefersReducedMotion);
  reducedMotionRef.current = prefersReducedMotion;

  // Trigger gentle camera target focus when a Law Orb is tapped
  useEffect(() => {
    if (!selectedLawId) {
      _camTargetGoal.copy(_defaultTarget);
      focusActiveRef.current = true;
      return;
    }
    const found = nodes.find((n) => n.law.id === selectedLawId);
    if (found) {
      _camTargetGoal.set(found.x * 0.36, 1.48 + found.baseY, found.z * 0.36);
      focusActiveRef.current = true;
    }
  }, [selectedLawId, nodes]);

  // Procedural textures (created once, disposed cleanly)
  const textures = useMemo(() => {
    const maxAniso = gl.capabilities.getMaxAnisotropy();
    return {
      floor: createTempleFloorTexture(maxAniso),
      mandala: createSanctumMandalaTexture(maxAniso),
      pillar: createPillarStoneTexture(maxAniso),
      tablets: [
        createRuneTabletTexture(0, maxAniso),
        createRuneTabletTexture(1, maxAniso),
        createRuneTabletTexture(2, maxAniso),
        createRuneTabletTexture(3, maxAniso),
      ],
      mote: createCosmicMoteTexture(),
    };
  }, [gl]);

  useEffect(() => {
    return () => {
      textures.floor.dispose();
      textures.mandala.dispose();
      textures.pillar.dispose();
      for (let i = 0; i < textures.tablets.length; i += 1) {
        textures.tablets[i].dispose();
      }
      textures.mote.dispose();
    };
  }, [textures]);

  // Shared reusable geometries (disposed on unmount)
  const sharedGeos = useMemo(() => {
    const starCount = isSoftwareGl ? 220 : 480;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      const u = Math.abs((Math.sin(i * 12.9898 + 1.2) * 43758.5453) % 1);
      const v = Math.abs((Math.sin(i * 78.233 + 3.4) * 43758.5453) % 1);
      const w = Math.abs((Math.sin(i * 45.164 + 7.1) * 43758.5453) % 1);
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const radius = 32 + w * 28;
      starPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = Math.abs(radius * Math.cos(phi)) * 0.85 - 4;
      starPositions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    const stars = new THREE.BufferGeometry();
    stars.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));

    const moteCount = isSoftwareGl ? 75 : 150;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i += 1) {
      const a = Math.abs((Math.sin(i * 19.19) * 43758.5453) % 1) * Math.PI * 2;
      const r = 1.8 + Math.abs((Math.sin(i * 53.71) * 43758.5453) % 1) * 10.6;
      const y = 0.4 + Math.abs((Math.sin(i * 91.37) * 43758.5453) % 1) * 7.6;
      motePositions[i * 3] = Math.cos(a) * r;
      motePositions[i * 3 + 1] = y;
      motePositions[i * 3 + 2] = Math.sin(a) * r;
    }
    const motes = new THREE.BufferGeometry();
    motes.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));

    return {
      stars,
      motes,
      pedestalBase: new THREE.CylinderGeometry(0.68, 0.84, 0.28, 8),
      pedestalShaft: new THREE.CylinderGeometry(0.36, 0.5, 0.92, 8),
      pedestalCap: new THREE.CylinderGeometry(0.56, 0.44, 0.16, 8),
      pedestalTrim: new THREE.TorusGeometry(0.54, 0.036, 8, 24),
      orbUnlocked: new THREE.SphereGeometry(0.42, 20, 20),
      orbCoreCrystal: new THREE.OctahedronGeometry(0.24, 0),
      orbAura: new THREE.SphereGeometry(0.58, 16, 16),
      orbLockedCrystal: new THREE.OctahedronGeometry(0.36, 0),
      orbRingA: new THREE.TorusGeometry(0.62, 0.024, 8, 28),
      orbRingB: new THREE.TorusGeometry(0.74, 0.02, 8, 28),
      selectRing: new THREE.RingGeometry(0.86, 1.06, 28),
      hitProxy: new THREE.SphereGeometry(0.95, 10, 10),
    };
  }, [isSoftwareGl]);

  useEffect(() => {
    return () => {
      sharedGeos.stars.dispose();
      sharedGeos.motes.dispose();
      sharedGeos.pedestalBase.dispose();
      sharedGeos.pedestalShaft.dispose();
      sharedGeos.pedestalCap.dispose();
      sharedGeos.pedestalTrim.dispose();
      sharedGeos.orbUnlocked.dispose();
      sharedGeos.orbCoreCrystal.dispose();
      sharedGeos.orbAura.dispose();
      sharedGeos.orbLockedCrystal.dispose();
      sharedGeos.orbRingA.dispose();
      sharedGeos.orbRingB.dispose();
      sharedGeos.selectRing.dispose();
      sharedGeos.hitProxy.dispose();
    };
  }, [sharedGeos]);

  // Static coordinates for 8 cosmic pillars & 8 floating ancient rune tablets
  const pillars = useMemo(() => {
    const arr: Array<{ x: number; z: number; angle: number; isGold: boolean }> = [];
    for (let i = 0; i < PILLAR_COUNT; i += 1) {
      const angle = (i / PILLAR_COUNT) * Math.PI * 2 + Math.PI / 8;
      arr.push({
        x: Math.cos(angle) * PILLAR_RADIUS,
        z: Math.sin(angle) * PILLAR_RADIUS,
        angle,
        isGold: i % 2 === 0,
      });
    }
    return arr;
  }, []);

  const tablets = useMemo(() => {
    const arr: Array<{ x: number; y: number; z: number; rotY: number; variant: number; phase: number }> = [];
    for (let i = 0; i < TABLET_COUNT; i += 1) {
      const angle = (i / TABLET_COUNT) * Math.PI * 2;
      arr.push({
        x: Math.cos(angle) * TABLET_RADIUS,
        y: 3.9 + (i % 2) * 0.72,
        z: Math.sin(angle) * TABLET_RADIUS,
        rotY: Math.atan2(-Math.cos(angle), -Math.sin(angle)),
        variant: i % 4,
        phase: i * 0.85,
      });
    }
    return arr;
  }, []);

  // Strictly zero-allocation per-frame animation loop
  useFrame((state, rawDelta) => {
    const dt = rawDelta < 0.05 ? rawDelta : 0.05;
    const t = state.clock.elapsedTime;
    const reduced = reducedMotionRef.current;

    // 1. Smoothly glide OrbitControls target toward tapped Law Orb without fighting manual drag
    const controls = controlsRef.current;
    if (controls && focusActiveRef.current && !isUserOrbitingRef.current) {
      controls.target.x = THREE.MathUtils.damp(controls.target.x, _camTargetGoal.x, 5.2, dt);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, _camTargetGoal.y, 5.2, dt);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, _camTargetGoal.z, 5.2, dt);
      const dx = controls.target.x - _camTargetGoal.x;
      const dy = controls.target.y - _camTargetGoal.y;
      const dz = controls.target.z - _camTargetGoal.z;
      if (dx * dx + dy * dy + dz * dz < 0.0004) {
        controls.target.copy(_camTargetGoal);
        focusActiveRef.current = false;
      }
      controls.update();
    }

    if (reduced) return;

    // 2. Central mandala & celestial astrolabe
    if (mandalaRef.current) {
      mandalaRef.current.rotation.z = t * 0.09;
    }
    if (astrolabeOuterRef.current) {
      astrolabeOuterRef.current.rotation.y = t * 0.28;
      astrolabeOuterRef.current.rotation.x = 0.42 + Math.sin(t * 0.45) * 0.14;
    }
    if (astrolabeInnerRef.current) {
      astrolabeInnerRef.current.rotation.y = -t * 0.42;
      astrolabeInnerRef.current.rotation.z = 0.65 + Math.cos(t * 0.55) * 0.18;
    }
    if (astrolabeCoreRef.current) {
      const safeCoreY = Math.max(1.85, 2.15 + Math.sin(t * 1.4) * 0.12);
      astrolabeCoreRef.current.position.y = safeCoreY;
      astrolabeCoreRef.current.rotation.y = t * 0.75;
    }

    // 3. Slow cosmic starfield & drifting motes
    if (starFieldRef.current) {
      starFieldRef.current.rotation.y = t * 0.012;
    }
    if (dustPointsRef.current) {
      dustPointsRef.current.rotation.y = -t * 0.025;
      const posAttr = dustPointsRef.current.geometry.getAttribute('position') as THREE.BufferAttribute;
      const count = posAttr.count;
      for (let i = 0; i < count; i += 1) {
        let py = posAttr.getY(i) + dt * (0.14 + (i % 4) * 0.03);
        if (py > 8.2) py = 0.35;
        posAttr.setY(i, py);
      }
      posAttr.needsUpdate = true;
    }

    // 4. Pillar finial crystals
    for (let i = 0; i < PILLAR_COUNT; i += 1) {
      const crystal = pillarCrystalRefs.current[i];
      if (!crystal) continue;
      const phase = i * 0.78;
      crystal.position.y = 7.95 + Math.sin(t * 1.35 + phase) * 0.14;
      crystal.rotation.y = t * 0.55 + phase;
    }

    // 5. Floating ancient rune tablets
    for (let i = 0; i < TABLET_COUNT; i += 1) {
      const tablet = tabletGroupRefs.current[i];
      if (!tablet) continue;
      const base = tablets[i];
      tablet.position.y = base.y + Math.sin(t * 0.9 + base.phase) * 0.22;
      tablet.rotation.z = Math.sin(t * 0.65 + base.phase) * 0.04;
    }

    // 6. Interactive Law Orbs (bobbing for unlocked, subtle stillness for locked)
    const currentNodes = nodesRef.current;
    const currentSelId = selectedIdRef.current;
    for (let i = 0; i < currentNodes.length; i += 1) {
      const node = currentNodes[i];
      const holder = orbHolderRefs.current[i];
      const isSelected = node.law.id === currentSelId;
      const phase = i * 0.92;

      if (holder) {
        const targetLift = isSelected ? 0.24 : 0;
        const baseFloat = node.law.unlocked
          ? 2.08 + Math.sin(t * 1.65 + phase) * 0.13 + targetLift
          : 1.72 + Math.sin(t * 0.6 + phase) * 0.025 + targetLift * 0.6;
        holder.position.y = THREE.MathUtils.damp(holder.position.y, baseFloat, 7.5, dt);
        holder.rotation.y += dt * (node.law.unlocked ? (node.law.active ? 0.85 : 0.48) : 0.12);
        const targetScale = isSelected ? 1.16 : 1.0;
        const nextScale = THREE.MathUtils.damp(holder.scale.x, targetScale, 8, dt);
        holder.scale.set(nextScale, nextScale, nextScale);
      }

      const ringA = orbRingARefs.current[i];
      if (ringA) {
        ringA.rotation.z = t * (node.law.active ? 1.15 : 0.65) + phase;
        ringA.rotation.x = 1.1 + Math.sin(t * 0.7 + phase) * 0.2;
      }

      const ringB = orbRingBRefs.current[i];
      if (ringB) {
        ringB.rotation.z = -t * 0.9 + phase;
        ringB.rotation.y = t * 0.55;
      }

      const selRing = orbSelectRingRefs.current[i];
      if (selRing) {
        const desiredScale = isSelected ? 1.08 + Math.sin(t * 3.0) * 0.05 : 0.001;
        const nextS = THREE.MathUtils.damp(selRing.scale.x, desiredScale, 9, dt);
        selRing.scale.set(nextS, nextS, 1);
        selRing.rotation.z = t * 0.6;
      }
    }
  });

  const handleOrbPointerDown = useCallback((e: ThreeEvent<PointerEvent>) => {
    pointerDownPosRef.current.x = e.clientX;
    pointerDownPosRef.current.y = e.clientY;
  }, []);

  const handleOrbClick = useCallback(
    (lawId: string, e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      const dx = e.clientX - pointerDownPosRef.current.x;
      const dy = e.clientY - pointerDownPosRef.current.y;
      // Ignore drags that ended on an orb
      if (dx * dx + dy * dy > 100) return;
      onSelectOrb(lawId);
    },
    [onSelectOrb],
  );

  const handleFloorPointerDown = useCallback((e: ThreeEvent<PointerEvent>) => {
    pointerDownPosRef.current.x = e.clientX;
    pointerDownPosRef.current.y = e.clientY;
  }, []);

  const handleFloorClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      const dx = e.clientX - pointerDownPosRef.current.x;
      const dy = e.clientY - pointerDownPosRef.current.y;
      if (dx * dx + dy * dy > 100) return;
      onClearSelection();
    },
    [onClearSelection],
  );

  return (
    <>
      <CosmicEnvironmentRig />

      {/* Smooth Drag-to-Orbit Camera Controls (Mobile-friendly, damped, polar-limited) */}
      <OrbitControls
        ref={controlsRef}
        makeDefault
        target={[0, 1.35, 0]}
        enableDamping={!isSoftwareGl}
        dampingFactor={0.06}
        enablePan={false}
        enableZoom
        rotateSpeed={0.72}
        minDistance={6.2}
        maxDistance={21.5}
        minPolarAngle={0.32}
        maxPolarAngle={Math.PI * 0.468}
        onStart={() => {
          isUserOrbitingRef.current = true;
          focusActiveRef.current = false;
        }}
        onEnd={() => {
          isUserOrbitingRef.current = false;
        }}
      />

      {/* Warm/Cool Balanced Temple Lighting Rig */}
      <hemisphereLight args={['#8fb8ff', '#120e24', 0.72]} />
      <directionalLight
        position={[9, 17, 11]}
        intensity={1.15}
        color="#ffe4b5"
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[-10, 8, -11]} intensity={0.48} color="#38bdf8" />
      <pointLight position={[0, 4.4, 0]} color="#fbbf24" intensity={18} distance={24} decay={1.8} />

      {/* Cosmic Starfield Dome & Ascending Astral Dust */}
      <points ref={starFieldRef} geometry={sharedGeos.stars} frustumCulled={false}>
        <pointsMaterial
          color="#dbeafe"
          size={0.28}
          sizeAttenuation
          transparent
          opacity={0.82}
          depthWrite={false}
        />
      </points>

      <points ref={dustPointsRef} geometry={sharedGeos.motes} frustumCulled={false}>
        <pointsMaterial
          map={textures.mote}
          color="#fde68a"
          size={0.24}
          sizeAttenuation
          transparent
          opacity={0.62}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </points>

      {/* Circular Carved Stone Platform */}
      <group>
        {/* Outer stepped bedrock plinth */}
        <mesh position={[0, -0.52, 0]} receiveShadow={!isSoftwareGl}>
          <cylinderGeometry args={[12.55, 13.45, 0.72, 32]} />
          <meshStandardMaterial color="#101424" roughness={0.92} metalness={0.12} />
        </mesh>

        {/* Main carved circular stone floor */}
        <mesh
          position={[0, -0.08, 0]}
          receiveShadow={!isSoftwareGl}
          onPointerDown={handleFloorPointerDown}
          onClick={handleFloorClick}
        >
          <cylinderGeometry args={[11.85, 12.15, 0.16, 48]} />
          <meshStandardMaterial map={textures.floor} roughness={0.84} metalness={0.16} />
        </mesh>

        {/* Outer inlaid brushed gold curb ring */}
        <mesh position={[0, 0.03, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[11.75, 0.12, 10, 64]} />
          <meshStandardMaterial color="#d4a03a" metalness={0.86} roughness={0.24} />
        </mesh>

        {/* Secondary stone curb rim */}
        <mesh position={[0, 0.06, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[12.05, 0.16, 8, 48]} />
          <meshStandardMaterial color="#202840" roughness={0.86} metalness={0.18} />
        </mesh>

        {/* Glowing rotating floor mandala decal */}
        <mesh ref={mandalaRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.028, 0]}>
          <planeGeometry args={[10.4, 10.4]} />
          <meshBasicMaterial
            map={textures.mandala}
            transparent
            opacity={0.72}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-2}
            polygonOffsetUnits={-2}
          />
        </mesh>

        {/* Central Raised Inner Sanctum Dais + Celestial Dao Astrolabe */}
        <group position={[0, 0, 0]}>
          <mesh position={[0, 0.18, 0]} receiveShadow={!isSoftwareGl} castShadow={!isSoftwareGl}>
            <cylinderGeometry args={[2.1, 2.55, 0.36, 16]} />
            <meshStandardMaterial color="#1a2136" roughness={0.82} metalness={0.22} />
          </mesh>
          <mesh position={[0, 0.38, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[2.08, 0.065, 8, 36]} />
            <meshStandardMaterial
              color="#f59e0b"
              emissive="#d97706"
              emissiveIntensity={0.75}
              metalness={0.85}
              roughness={0.22}
            />
          </mesh>
          {/* Floating celestial armillary rings */}
          <mesh ref={astrolabeOuterRef} position={[0, 2.15, 0]}>
            <torusGeometry args={[1.38, 0.032, 8, 40]} />
            <meshStandardMaterial
              color="#fbbf24"
              emissive="#f59e0b"
              emissiveIntensity={0.65}
              metalness={0.88}
              roughness={0.18}
            />
          </mesh>
          <mesh ref={astrolabeInnerRef} position={[0, 2.15, 0]}>
            <torusGeometry args={[0.98, 0.026, 8, 32]} />
            <meshStandardMaterial
              color="#38bdf8"
              emissive="#0ea5e9"
              emissiveIntensity={0.85}
              metalness={0.78}
              roughness={0.22}
            />
          </mesh>
          <mesh ref={astrolabeCoreRef} position={[0, 2.15, 0]}>
            <octahedronGeometry args={[0.38, 0]} />
            <meshStandardMaterial
              color="#fef08a"
              emissive="#fbbf24"
              emissiveIntensity={1.65}
              roughness={0.15}
              metalness={0.35}
            />
          </mesh>
        </group>
      </group>

      {/* 8 Glowing Cosmic Pillars Around the Perimeter */}
      <group>
        {pillars.map((pillar, idx) => {
          const glowHex = pillar.isGold ? '#fbbf24' : '#38bdf8';
          const emissiveHex = pillar.isGold ? '#f59e0b' : '#0ea5e9';
          return (
            <group
              key={`cosmic_pillar_${idx}`}
              position={[pillar.x, 0, pillar.z]}
              rotation={[0, -pillar.angle, 0]}
            >
              {/* Stepped octagonal stone plinth */}
              <mesh position={[0, 0.34, 0]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
                <cylinderGeometry args={[0.88, 1.06, 0.68, 8]} />
                <meshStandardMaterial color="#182034" roughness={0.88} metalness={0.16} />
              </mesh>
              {/* Brushed bronze base collar */}
              <mesh position={[0, 0.78, 0]}>
                <cylinderGeometry args={[0.74, 0.82, 0.22, 8]} />
                <meshStandardMaterial color="#b58932" metalness={0.84} roughness={0.28} />
              </mesh>
              {/* Fluted carved stone column shaft */}
              <mesh position={[0, 3.85, 0]} castShadow={!isSoftwareGl} receiveShadow={!isSoftwareGl}>
                <cylinderGeometry args={[0.56, 0.66, 5.95, 10]} />
                <meshStandardMaterial
                  map={textures.pillar}
                  color="#7f8eb3"
                  roughness={0.82}
                  metalness={0.18}
                />
              </mesh>
              {/* Glowing engraved cosmic rune bands */}
              <mesh position={[0, 2.75, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.63, 0.048, 8, 20]} />
                <meshStandardMaterial
                  color={glowHex}
                  emissive={emissiveHex}
                  emissiveIntensity={1.4}
                  roughness={0.25}
                  metalness={0.5}
                />
              </mesh>
              <mesh position={[0, 5.05, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.59, 0.048, 8, 20]} />
                <meshStandardMaterial
                  color={glowHex}
                  emissive={emissiveHex}
                  emissiveIntensity={1.4}
                  roughness={0.25}
                  metalness={0.5}
                />
              </mesh>
              {/* Carved capital crown */}
              <mesh position={[0, 7.05, 0]}>
                <cylinderGeometry args={[0.96, 0.62, 0.52, 8]} />
                <meshStandardMaterial color="#1e2740" roughness={0.78} metalness={0.24} />
              </mesh>
              <mesh position={[0, 7.36, 0]}>
                <cylinderGeometry args={[0.98, 0.98, 0.1, 8]} />
                <meshStandardMaterial color="#d4a03a" metalness={0.88} roughness={0.22} />
              </mesh>
              {/* Floating glowing crystal spire above each pillar */}
              <mesh
                ref={(el) => {
                  pillarCrystalRefs.current[idx] = el;
                }}
                position={[0, 7.95, 0]}
              >
                <octahedronGeometry args={[0.3, 0]} />
                <meshStandardMaterial
                  color={glowHex}
                  emissive={emissiveHex}
                  emissiveIntensity={1.7}
                  roughness={0.18}
                  metalness={0.35}
                />
              </mesh>
            </group>
          );
        })}

        {/* Upper Celestial Halo Ring linking the 8 cosmic pillars */}
        <mesh position={[0, 7.38, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[PILLAR_RADIUS, 0.09, 10, 64]} />
          <meshStandardMaterial
            color="#c89635"
            emissive="#92400e"
            emissiveIntensity={0.45}
            metalness={0.86}
            roughness={0.26}
          />
        </mesh>
      </group>

      {/* Floating Ancient Rune Tablets */}
      <group>
        {tablets.map((tab, idx) => {
          const tex = textures.tablets[tab.variant];
          const trimColor = tab.variant % 2 === 0 ? '#d9a441' : '#38bdf8';
          return (
            <group
              key={`rune_tablet_${idx}`}
              ref={(el) => {
                tabletGroupRefs.current[idx] = el;
              }}
              position={[tab.x, tab.y, tab.z]}
              rotation={[0, tab.rotY, 0]}
            >
              {/* Carved obsidian monolith slab */}
              <mesh castShadow={!isSoftwareGl}>
                <boxGeometry args={[1.28, 1.92, 0.16]} />
                <meshStandardMaterial color="#121728" roughness={0.82} metalness={0.24} />
              </mesh>
              {/* Engraved luminous rune face (front & back) */}
              <mesh position={[0, 0, 0.086]}>
                <planeGeometry args={[1.14, 1.76]} />
                <meshStandardMaterial
                  map={tex}
                  emissiveMap={tex}
                  emissive="#ffffff"
                  emissiveIntensity={0.85}
                  roughness={0.45}
                />
              </mesh>
              <mesh position={[0, 0, -0.086]} rotation={[0, Math.PI, 0]}>
                <planeGeometry args={[1.14, 1.76]} />
                <meshStandardMaterial
                  map={tex}
                  emissiveMap={tex}
                  emissive="#ffffff"
                  emissiveIntensity={0.6}
                  roughness={0.45}
                />
              </mesh>
              {/* Metallic top & bottom tablet clasps */}
              <mesh position={[0, 0.99, 0]}>
                <boxGeometry args={[1.36, 0.08, 0.22]} />
                <meshStandardMaterial color={trimColor} metalness={0.82} roughness={0.26} />
              </mesh>
              <mesh position={[0, -0.99, 0]}>
                <boxGeometry args={[1.36, 0.08, 0.22]} />
                <meshStandardMaterial color={trimColor} metalness={0.82} roughness={0.26} />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* Interactive Ring of Law Orbs & Pedestals */}
      <group>
        {nodes.map((node, idx) => {
          const { law } = node;
          const isUnlocked = law.unlocked;
          const isActive = Boolean(law.active && isUnlocked);
          const isSelected = law.id === selectedLawId;
          const isGoldTone = isActive || node.tone === 'gold';

          const orbColor = isUnlocked ? (isGoldTone ? '#fcd34d' : '#67e8f9') : '#3730a3';
          const orbEmissive = isUnlocked ? (isGoldTone ? '#f59e0b' : '#06b6d4') : '#1e1b4b';
          const trimColor = isUnlocked ? (isGoldTone ? '#eab308' : '#22d3ee') : '#334155';
          const emissivePower = isActive ? 1.95 : isUnlocked ? 1.35 : 0.28;

          return (
            <group key={law.id} position={[node.x, node.baseY, node.z]}>
              {/* Composite Carved Pedestal Base */}
              <mesh
                geometry={sharedGeos.pedestalBase}
                position={[0, 0.14, 0]}
                castShadow={!isSoftwareGl}
                receiveShadow={!isSoftwareGl}
              >
                <meshStandardMaterial color="#181f33" roughness={0.88} metalness={0.14} />
              </mesh>
              <mesh
                geometry={sharedGeos.pedestalShaft}
                position={[0, 0.72, 0]}
                castShadow={!isSoftwareGl}
                receiveShadow={!isSoftwareGl}
              >
                <meshStandardMaterial color="#232c46" roughness={0.8} metalness={0.2} />
              </mesh>
              <mesh
                geometry={sharedGeos.pedestalCap}
                position={[0, 1.24, 0]}
                castShadow={!isSoftwareGl}
              >
                <meshStandardMaterial color="#1a2238" roughness={0.72} metalness={0.32} />
              </mesh>
              <mesh
                geometry={sharedGeos.pedestalTrim}
                position={[0, 1.31, 0]}
                rotation={[Math.PI / 2, 0, 0]}
              >
                <meshStandardMaterial
                  color={trimColor}
                  emissive={isUnlocked ? orbEmissive : '#0f172a'}
                  emissiveIntensity={isUnlocked ? (isActive ? 1.25 : 0.75) : 0.15}
                  metalness={0.84}
                  roughness={0.24}
                />
              </mesh>

              {/* Animated Selection Halo Ring on Floor */}
              <mesh
                ref={(el) => {
                  orbSelectRingRefs.current[idx] = el;
                }}
                geometry={sharedGeos.selectRing}
                position={[0, 0.04, 0]}
                rotation={[-Math.PI / 2, 0, 0]}
                scale={isSelected ? [1.08, 1.08, 1] : [0.001, 0.001, 1]}
              >
                <meshBasicMaterial
                  color={isUnlocked ? orbColor : '#818cf8'}
                  transparent
                  opacity={0.9}
                  side={THREE.DoubleSide}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                />
              </mesh>

              {/* Hovering Law Orb / Undiscovered Crystal */}
              <group
                ref={(el) => {
                  orbHolderRefs.current[idx] = el;
                }}
                position={[0, isUnlocked ? 2.08 : 1.72, 0]}
              >
                {isUnlocked ? (
                  <>
                    {/* Inner faceted Dao crystal heart */}
                    <mesh geometry={sharedGeos.orbCoreCrystal}>
                      <meshStandardMaterial
                        color="#fffbeb"
                        emissive={orbColor}
                        emissiveIntensity={emissivePower + 0.35}
                        roughness={0.14}
                        metalness={0.3}
                      />
                    </mesh>
                    {/* Glowing celestial orb body */}
                    <mesh geometry={sharedGeos.orbUnlocked}>
                      <meshStandardMaterial
                        color={orbColor}
                        emissive={orbEmissive}
                        emissiveIntensity={emissivePower}
                        roughness={0.18}
                        metalness={0.25}
                        transparent
                        opacity={0.86}
                      />
                    </mesh>
                    {/* Soft outer radiant aura */}
                    <mesh geometry={sharedGeos.orbAura}>
                      <meshBasicMaterial
                        color={orbColor}
                        transparent
                        opacity={isActive ? 0.28 : 0.17}
                        blending={THREE.AdditiveBlending}
                        depthWrite={false}
                      />
                    </mesh>
                    {/* Orbital energy ring */}
                    <mesh
                      ref={(el) => {
                        orbRingARefs.current[idx] = el;
                      }}
                      geometry={sharedGeos.orbRingA}
                    >
                      <meshStandardMaterial
                        color={orbColor}
                        emissive={orbEmissive}
                        emissiveIntensity={isActive ? 1.5 : 0.95}
                        metalness={0.78}
                        roughness={0.22}
                      />
                    </mesh>
                    {/* Second golden crown ring for active law */}
                    {isActive && (
                      <mesh
                        ref={(el) => {
                          orbRingBRefs.current[idx] = el;
                        }}
                        geometry={sharedGeos.orbRingB}
                      >
                        <meshStandardMaterial
                          color="#fef08a"
                          emissive="#fbbf24"
                          emissiveIntensity={1.45}
                          metalness={0.85}
                          roughness={0.18}
                        />
                      </mesh>
                    )}
                  </>
                ) : (
                  /* Undiscovered / Locked Law: dim stone/indigo crystal */
                  <mesh geometry={sharedGeos.orbLockedCrystal} castShadow={!isSoftwareGl}>
                    <meshStandardMaterial
                      color="#312e81"
                      emissive="#1e1b4b"
                      emissiveIntensity={0.32}
                      roughness={0.74}
                      metalness={0.28}
                      flatShading
                    />
                  </mesh>
                )}
              </group>

              {/* Touch-Friendly Invisible Hit Proxy for Effortless Mobile Tapping */}
              <mesh
                geometry={sharedGeos.hitProxy}
                position={[0, 1.85, 0]}
                onPointerDown={handleOrbPointerDown}
                onClick={(e) => handleOrbClick(law.id, e)}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  document.body.style.cursor = 'pointer';
                }}
                onPointerOut={() => {
                  document.body.style.cursor = 'auto';
                }}
              >
                <meshBasicMaterial transparent opacity={0} depthWrite={false} />
              </mesh>
            </group>
          );
        })}
      </group>
    </>
  );
};

export const HallOfLaws3D: React.FC<HallOfLaws3DProps> = ({
  laws,
  masteredLawIds,
  onMasterLaw,
  onSelectLaw,
  onClose,
}) => {
  const [selectedLawId, setSelectedLawId] = useState<string | null>(null);
  const [trialLaw, setTrialLaw] = useState<HallOfLawsItem | null>(null);
  const [wisdomReviewOpen, setWisdomReviewOpen] = useState(false);
  const [localMasteredIds, setLocalMasteredIds] = useState<ReadonlyArray<string>>(() =>
    Array.isArray(masteredLawIds) ? masteredLawIds : [],
  );
  const [contextLost, setContextLost] = useState(false);
  const [trialPanelOpen, setTrialPanelOpen] = useState(false);
  const [trialAttemptSeed, setTrialAttemptSeed] = useState(0);
  const [trialSelectedIdx, setTrialSelectedIdx] = useState<number | null>(null);
  const [trialOutcome, setTrialOutcome] = useState<DaoTrialOutcome | null>(null);

  const effectiveMasteredLawIds = useMemo<ReadonlyArray<string>>(() => {
    let merged: ReadonlyArray<string> = localMasteredIds;
    if (Array.isArray(masteredLawIds)) {
      for (let i = 0; i < masteredLawIds.length; i += 1) {
        merged = commitMasteredLawId(merged, masteredLawIds[i]);
      }
    }
    for (let i = 0; i < laws.length; i += 1) {
      if (laws[i].active && laws[i].unlocked) {
        merged = commitMasteredLawId(merged, laws[i].id);
      }
    }
    return merged;
  }, [laws, localMasteredIds, masteredLawIds]);

  const commitOrbMastery = useCallback(
    (lawId: string) => {
      const canonical = normalizeMasteredLawId(lawId);
      if (!canonical) return;
      setLocalMasteredIds((prev) => commitMasteredLawId(prev, canonical));
      onMasterLaw?.(canonical);
    },
    [onMasterLaw],
  );

  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const nodes = useMemo(() => computeLawRingLayout(laws), [laws]);

  const selectedLaw = useMemo(
    () => laws.find((item) => item.id === selectedLawId) ?? null,
    [laws, selectedLawId],
  );

  const selectedLawIsMastered = useMemo(
    () => (selectedLaw ? isLawOrbMastered(effectiveMasteredLawIds, selectedLaw.id) : false),
    [effectiveMasteredLawIds, selectedLaw],
  );

  // Clear selection if selected law disappears from prop list
  useEffect(() => {
    if (selectedLawId && !laws.some((item) => item.id === selectedLawId)) {
      setSelectedLawId(null);
    }
  }, [laws, selectedLawId]);

  // Reset compact Dao mastery trial state whenever selected law changes
  useEffect(() => {
    setTrialPanelOpen(false);
    setTrialAttemptSeed(0);
    setTrialSelectedIdx(null);
    setTrialOutcome(null);
    setWisdomReviewOpen(false);
  }, [selectedLawId]);

  const daoTrialChallenge = useMemo(() => {
    if (!selectedLaw) return null;
    return generateDaoTrialChallenge({
      lawId: selectedLaw.id,
      lawCategory: selectedLaw.category,
      attemptSeed: trialAttemptSeed,
    });
  }, [selectedLaw, trialAttemptSeed]);

  // Keyboard Escape closes trial first, then detail card, then sanctuary view
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (trialLaw) {
        setTrialLaw(null);
      } else if (selectedLawId) {
        setSelectedLawId(null);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.cursor = 'auto';
    };
  }, [trialLaw, selectedLawId, onClose]);

  const handleSelectOrb = useCallback((lawId: string) => {
    setSelectedLawId(lawId);
  }, []);

  const handleClearSelection = useCallback(() => {
    setSelectedLawId(null);
  }, []);

  const handleSelectTrialOption = useCallback(
    (optionIndex: number) => {
      if (!daoTrialChallenge) return;
      setTrialSelectedIdx(optionIndex);
      const outcome = evaluateDaoTrialAnswer(daoTrialChallenge, optionIndex);
      setTrialOutcome(outcome);
      if (outcome.succeeded && selectedLaw) {
        commitOrbMastery(selectedLaw.id);
      }
    },
    [commitOrbMastery, daoTrialChallenge, selectedLaw],
  );

  const handleRetryTrial = useCallback(() => {
    setTrialAttemptSeed((prev) => prev + 1);
    setTrialSelectedIdx(null);
    setTrialOutcome(null);
  }, []);

  const unlockedCount = useMemo(
    () =>
      laws.reduce(
        (acc, item) =>
          acc + (item.unlocked || isLawOrbMastered(effectiveMasteredLawIds, item.id) ? 1 : 0),
        0,
      ),
    [effectiveMasteredLawIds, laws],
  );

  const effectiveDpr: [number, number] = isSoftwareGl ? [1, 1] : [1, 1.75];

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="تالار قوانین کیهانی"
      className="fixed inset-0 z-50 w-full h-[100dvh] bg-[#060814] text-slate-100 overflow-hidden select-none"
    >
      {/* Full-Screen 3D Cosmic Temple Canvas */}
      <div className="absolute inset-0 w-full h-full">
        {contextLost ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-3 px-6 text-center bg-[#060814]">
            <p className="text-sm font-bold text-amber-200">
              ارتباط گرافیکی سه‌بعدی موقتاً قطع شد.
            </p>
            <button
              type="button"
              onClick={() => setContextLost(false)}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-400 text-slate-950 font-black text-sm cursor-pointer"
            >
              تلاش مجدد
            </button>
          </div>
        ) : (
          <Canvas
            shadows={!isSoftwareGl}
            dpr={effectiveDpr}
            camera={{ fov: 48, near: 0.2, far: 140, position: [0, 6.4, 14.8] }}
            gl={{
              antialias: !isSoftwareGl,
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.08,
              powerPreference: 'high-performance',
            }}
            onCreated={({ gl }) => {
              const dom = gl.domElement;
              const handleLost = (e: Event) => {
                e.preventDefault();
                setContextLost(true);
              };
              const handleRestored = () => {
                setContextLost(false);
              };
              dom.addEventListener('webglcontextlost', handleLost, false);
              dom.addEventListener('webglcontextrestored', handleRestored, false);
            }}
            className="w-full h-full block touch-none"
          >
            <WebGLSceneLifecycleGuard sceneId="hall_of_laws" />
            <CosmicTempleScene
              nodes={nodes}
              selectedLawId={selectedLawId}
              isSoftwareGl={isSoftwareGl}
              prefersReducedMotion={prefersReducedMotion}
              onSelectOrb={handleSelectOrb}
              onClearSelection={handleClearSelection}
            />
          </Canvas>
        )}
      </div>

      {/* Top Overlay HUD: Top-Right RTL Title + Top-Left Back Button */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-5 sm:pt-4">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
          {/* Top-Right (RTL Start) Sanctuary Title */}
          <div className="pointer-events-auto rounded-xl bg-[#0a0f22]/90 border border-amber-400/25 px-3.5 py-2 shadow-lg min-w-0">
            <h1 className="text-sm sm:text-base font-black text-amber-100 whitespace-nowrap truncate">
              تالار قوانین کیهانی
            </h1>
            <p className="text-[11px] text-slate-300/90 tabular-nums whitespace-nowrap">
              {unlockedCount.toLocaleString('fa-IR')} از {laws.length.toLocaleString('fa-IR')} قانون کشف‌شده
            </p>
          </div>

          {/* Top-Left (RTL End) Back Button */}
          <button
            type="button"
            onClick={onClose}
            className="pointer-events-auto min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#0c1226]/92 hover:bg-[#162040] active:scale-[0.98] border border-white/15 px-4 py-2 text-xs sm:text-sm font-extrabold text-slate-100 shadow-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <span>بازگشت</span>
            <ArrowRight className="w-4 h-4 text-amber-300 rotate-180" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Bottom HUD: Compact Law Inspection Card or Subtle Interaction Hint */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5 sm:pb-5 flex justify-center">
        {selectedLaw ? (
          <section
            aria-label={selectedLaw.name}
            className="pointer-events-auto w-full max-w-md max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-2xl bg-[#0b1022]/94 border border-amber-400/35 p-3.5 sm:p-4 shadow-[0_14px_38px_rgba(0,0,0,0.72)] space-y-2.5 sm:space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <h2 className="text-sm sm:text-base font-black text-amber-100 truncate">
                  {selectedLaw.name}
                </h2>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-300">
                  {selectedLaw.category && (
                    <>
                      <span>{selectedLaw.category}</span>
                      <span aria-hidden="true" className="text-slate-500">
                        ·
                      </span>
                    </>
                  )}
                  <span
                    className={
                      selectedLawIsMastered
                        ? 'text-emerald-300 font-extrabold'
                        : selectedLaw.active && selectedLaw.unlocked
                          ? 'text-amber-300 font-bold'
                          : selectedLaw.unlocked
                            ? 'text-cyan-300 font-bold'
                            : 'text-indigo-300 font-semibold'
                    }
                  >
                    {selectedLawIsMastered
                      ? 'تثبیت‌شده ✓'
                      : selectedLaw.active && selectedLaw.unlocked
                        ? 'فعال در میدان'
                        : selectedLaw.unlocked
                          ? 'کشف‌شده'
                          : 'کشف‌نشده (قفل)'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClearSelection}
                aria-label="بستن جزئیات قانون"
                className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg bg-white/5 hover:bg-white/12 text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <p className="text-xs sm:text-[13px] leading-relaxed text-slate-200/95 line-clamp-2">
              {selectedLaw.description && selectedLaw.description.trim().length > 0
                ? selectedLaw.description
                : selectedLaw.unlocked
                  ? 'این قانون کیهانی در دسترس شماست و می‌توانید آن را انتخاب کنید.'
                  : 'این قانون هنوز کشف نشده است. برای مشاهده شرایط آزادسازی انتخاب کنید.'}
            </p>

            {!selectedLawIsMastered && daoTrialChallenge && (
              <div className="rounded-xl border border-amber-400/25 bg-[#0f1730]/85 overflow-hidden">
                <button
                  type="button"
                  aria-expanded={trialPanelOpen}
                  onClick={() => setTrialPanelOpen((prev) => !prev)}
                  className="w-full min-h-[40px] flex items-center justify-between gap-2 px-3 py-2 text-xs font-extrabold text-amber-200 hover:bg-white/[0.04] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
                >
                  <span className="truncate">⚡ آزمون تسلط قانون</span>
                  <span className="inline-flex items-center gap-1.5 shrink-0 text-[11px] font-bold text-slate-300">
                    {trialOutcome && (
                      <span
                        className={
                          trialOutcome.succeeded ? 'text-emerald-300' : 'text-amber-300'
                        }
                      >
                        {trialOutcome.succeeded ? 'موفق' : 'تلاش مجدد'}
                      </span>
                    )}
                    <ChevronDown
                      className={`w-4 h-4 text-amber-300 transition-transform duration-200 ${
                        trialPanelOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </span>
                </button>

                {trialPanelOpen && (
                  <div className="border-t border-white/10 px-3 py-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-cyan-200 truncate">
                        {daoTrialChallenge.titleFa}
                      </span>
                      <span className="text-[11px] text-amber-300/90 font-semibold tabular-nums shrink-0">
                        +{daoTrialChallenge.masteryBonusPct.toLocaleString('fa-IR')}٪ تسلط
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-slate-200">
                      {daoTrialChallenge.instructionFa}
                    </p>

                    <div className="grid grid-cols-1 gap-1.5">
                      {daoTrialChallenge.optionsFa.map((option, idx) => {
                        const isSelected = trialSelectedIdx === idx;
                        const optionToneClass =
                          isSelected && trialOutcome
                            ? trialOutcome.succeeded
                              ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-100'
                              : 'bg-amber-500/20 border-amber-400/60 text-amber-100'
                            : 'bg-white/[0.04] hover:bg-white/[0.1] active:scale-[0.99] border-white/10 text-slate-100';

                        return (
                          <button
                            key={`${daoTrialChallenge.trialId}-${idx}`}
                            type="button"
                            onClick={() => handleSelectTrialOption(idx)}
                            className={`w-full min-h-[40px] rounded-lg border px-3 py-2 text-right text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${optionToneClass}`}
                          >
                            {option}
                          </button>
                        );
                      })}
                    </div>

                    {trialOutcome && (
                      <div
                        role="status"
                        aria-live="polite"
                        className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                          trialOutcome.succeeded
                            ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200'
                            : 'bg-amber-500/15 border-amber-400/45 text-amber-200'
                        }`}
                      >
                        <span className="truncate font-semibold" title={trialOutcome.feedbackFa}>
                          {trialOutcome.feedbackFa}
                        </span>
                        <button
                          type="button"
                          onClick={handleRetryTrial}
                          className="shrink-0 inline-flex items-center gap-1 rounded-md bg-white/10 hover:bg-white/20 px-2 py-1 text-[11px] font-bold text-white whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>تلاش مجدد</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {selectedLawIsMastered && wisdomReviewOpen && (
              <div className="rounded-xl border border-emerald-400/40 bg-emerald-950/45 px-3 py-2.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-emerald-200">تثبیت‌شده ✓ · مرور حکمت</span>
                  <span className="text-[11px] text-emerald-300/90">تسلط کامل</span>
                </div>
                <p className="leading-relaxed text-slate-200">
                  {selectedLaw.description && selectedLaw.description.trim().length > 0
                    ? selectedLaw.description
                    : 'حکمت این قانون کیهانی در هسته تمدن شما تثبیت شده و نیازی به تکرار آزمون نیست.'}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                if (selectedLawIsMastered) {
                  setWisdomReviewOpen((prev) => !prev);
                  return;
                }
                if (selectedLaw.unlocked) {
                  onSelectLaw(selectedLaw.id);
                } else {
                  setTrialLaw(selectedLaw);
                }
              }}
              className={`w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-black transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300 ${
                selectedLawIsMastered
                  ? 'bg-emerald-950/75 hover:bg-emerald-900/75 border border-emerald-400/55 text-emerald-200'
                  : selectedLaw.active && selectedLaw.unlocked
                    ? 'bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200'
                    : selectedLaw.unlocked
                      ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                      : 'bg-indigo-950/90 hover:bg-indigo-900/90 border border-indigo-400/35 text-indigo-100'
              }`}
            >
              {selectedLawIsMastered ? (
                <>
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>تثبیت‌شده ✓ · مرور حکمت</span>
                </>
              ) : selectedLaw.active && selectedLaw.unlocked ? (
                <>
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>قانون فعال است · انتخاب مجدد</span>
                </>
              ) : selectedLaw.unlocked ? (
                <>
                  <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>انتخاب قانون</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>بررسی قانون قفل‌شده</span>
                </>
              )}
            </button>
          </section>
        ) : (
          <div className="rounded-xl bg-[#0a0f22]/85 border border-white/10 px-3.5 py-2 text-[11px] sm:text-xs text-slate-300 shadow-md">
            {laws.length > 0
              ? 'برای چرخش بکشید · روی هر گوی قانون ضربه بزنید'
              : 'هنوز قانونی در تالار ثبت نشده است'}
          </div>
        )}
      </div>

      {trialLaw && !isLawOrbMastered(effectiveMasteredLawIds, trialLaw.id) && (
        <LawComprehensionTrial
          law={trialLaw}
          onPass={() => {
            const passedId = trialLaw.id;
            commitOrbMastery(passedId);
            setTrialLaw(null);
            setWisdomReviewOpen(true);
            onSelectLaw(passedId);
          }}
          onCancel={() => setTrialLaw(null)}
        />
      )}
    </div>
  );
};

export default HallOfLaws3D;
