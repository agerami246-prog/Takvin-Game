import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { Flame, Sparkles, X, RefreshCw, Crown } from 'lucide-react';
import { WebGLSceneLifecycleGuard } from './WebGLSceneLifecycleGuard';
import { StaticMergedGroup } from './StaticMergedGroup';
import { useHardwareBackDismiss } from '../hooks/useHardwareBackDismiss';
import type { DeceasedSoulRecord } from '../utils/creatureLifecycleEngine';
import { buildCemeteryEpitaphRecord } from '../utils/cemeteryLegacyAndRelicsEngine';
import {
  CEREMONY_RITUAL_SPECS,
  advanceCeremonyTimelineInPlace,
  createCeremonyTimelineState,
  createDefaultCemeteryCeremonyState,
  enqueueDeceasedSoulForCeremony,
  executeCemeteryCeremony,
  getCeremonyPhaseLabelFa,
  loadCemeteryCeremonyState,
  resetCeremonyTimelineInPlace,
  resolveCemeteryThemePalette,
  saveCemeteryCeremonyState,
  startCeremonyTimelineInPlace,
  type CemeteryCeremonyPersistedState,
  type CemeteryThemePalette,
  type CeremonyPhase,
  type CeremonyRitualId,
  type CeremonyTimelineState,
} from '../utils/cemeteryCeremonyEngine';
import { playGameSfx } from '../utils/gameAudioAndFeelEngine';
import { GuidanceJitTipBanner, ModalQuickHelpButton } from './GuidanceUiHelpers';

export interface CityCemetery3DProps {
  deceasedRecords: readonly DeceasedSoulRecord[];
  cityName?: string;
  saveId?: string;
  gold?: number;
  currentGameDay?: number;
  isIranShahrActive?: boolean;
  prefersReducedMotion?: boolean;
  muted?: boolean;
  onBlessSoul?: (recordId: string) => void;
  onClose: () => void;
  soulEssence?: number;
  purifiedSoulIds?: readonly string[];
  canHoldRitual?: boolean;
  onHoldMemorialRitual?: () => void;
  onCeremonyExecuted?: (payload: {
    ritualId: CeremonyRitualId;
    goldSpent: number;
    essenceGained: number;
    essenceSpent: number;
    moraleBoostPct: number;
    populationBonus: number;
    heroPowerBonus: number;
    honoredSoulNameFa: string;
    messageFa: string;
  }) => void;
}

interface PlacedHeadstoneNode {
  record: DeceasedSoulRecord;
  isAncientFallback: boolean;
  index: number;
  x: number;
  z: number;
  rotY: number;
}

interface WispSlot {
  baseX: number;
  baseY: number;
  baseZ: number;
  radius: number;
  speed: number;
  phase: number;
  isGold: boolean;
  scaleBase: number;
}

const MAX_HEADSTONES = 36;
const MAX_WISPS = 42;
const LANTERN_COUNT = 8; // 6 ring lanterns + 2 southern gate lanterns
const CYPRESS_COUNT = 10;
const WALL_PILLAR_COUNT = 12;
const MOURNER_COUNT = 6;
const BURIAL_CANDLE_COUNT = 12;

const GATE_Z = 10.6;
const GRAVE_Z = 3.1;
const POOL_Z = 0;

const ANCIENT_FALLBACK_RECORDS: readonly DeceasedSoulRecord[] = [
  {
    id: 'ancient-ancestor-1',
    nameFa: 'نیاکان بنیان‌گذار شهر',
    raceId: 'human',
    ageYears: 112,
    cause: 'old_age',
    causeFa: 'آرامش جاودان نیاکان',
    inheritedSkillPct: 12,
    gameDay: 1,
  },
  {
    id: 'ancient-ancestor-2',
    nameFa: 'سنگ‌تراش نخستین معبد',
    raceId: 'human',
    ageYears: 96,
    cause: 'old_age',
    causeFa: 'کهولت سن و میراث ماندگار',
    inheritedSkillPct: 9.5,
    gameDay: 1,
  },
  {
    id: 'ancient-ancestor-3',
    nameFa: 'نگهبان فانوس‌های سپیده‌دم',
    raceId: 'human',
    ageYears: 104,
    cause: 'old_age',
    causeFa: 'آرامش در سایه سروهای کهن',
    inheritedSkillPct: 11,
    gameDay: 1,
  },
];

// Module-level scratch objects — strictly zero allocations inside useFrame
const _camTargetGoal = new THREE.Vector3(0, 1.0, 1.2);
const _defaultTarget = new THREE.Vector3(0, 1.0, 1.2);
const _dummy = new THREE.Object3D();
const _tmpColor = new THREE.Color();
const _colorCyan = new THREE.Color('#38bdf8');
const _colorTurquoise = new THREE.Color('#2dd4bf');
const _colorGold = new THREE.Color('#fbbf24');
const _colorBrightGold = new THREE.Color('#fde68a');
const _colorSlate = new THREE.Color('#253147');
const _colorSelected = new THREE.Color('#475f85');
const _colorRadiantStone = new THREE.Color('#8c7143');
const _colorDimCandle = new THREE.Color('#1f2937');
const _colorWarmFlame = new THREE.Color('#fbbf24');
const _colorMournerCloak = new THREE.Color('#1e293b');
const _colorMournerCloakIran = new THREE.Color('#0f3d44');
const _colorMournerCloakGrand = new THREE.Color('#3b2c1a');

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

function createCourtyardTexture(
  palette: CemeteryThemePalette,
  isIranShahrActive: boolean,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size * 0.5;
    const cy = size * 0.5;

    const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, size * 0.5);
    if (isIranShahrActive) {
      grad.addColorStop(0, '#164148');
      grad.addColorStop(0.45, '#2b261e');
      grad.addColorStop(0.82, '#1f1b15');
      grad.addColorStop(1, '#121514');
    } else {
      grad.addColorStop(0, '#1c2a3e');
      grad.addColorStop(0.5, '#151c2c');
      grad.addColorStop(0.85, '#0f1624');
      grad.addColorStop(1, '#0b0f1a');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Concentric flagstone rings
    const rings = [52, 92, 138, 184, 232];
    for (let rIdx = 0; rIdx < rings.length; rIdx += 1) {
      const rOuter = rings[rIdx];
      const rInner = rIdx === 0 ? 22 : rings[rIdx - 1];
      const segs = 12 + rIdx * 6;
      for (let s = 0; s < segs; s += 1) {
        const a0 = (s / segs) * Math.PI * 2;
        const a1 = ((s + 1) / segs) * Math.PI * 2;
        const shade = 24 + ((s * 13 + rIdx * 17) % 14);
        ctx.fillStyle = isIranShahrActive
          ? `rgba(${shade + 24}, ${shade + 18}, ${shade + 6}, 0.42)`
          : `rgba(${shade + 8}, ${shade + 15}, ${shade + 28}, 0.48)`;
        ctx.beginPath();
        ctx.arc(cx, cy, rOuter - 1.5, a0 + 0.01, a1 - 0.01);
        ctx.arc(cx, cy, rInner + 1.5, a1 - 0.01, a0 + 0.01, true);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(7, 10, 17, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // Inlaid turquoise/cyan & gold memorial rings
    ctx.strokeStyle = isIranShahrActive ? 'rgba(45, 212, 191, 0.45)' : 'rgba(56, 189, 248, 0.28)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 92, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = isIranShahrActive ? 'rgba(245, 185, 66, 0.5)' : 'rgba(251, 191, 36, 0.3)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 184, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle Persian geometric star ring around pool when Iran-Shahr is active
    if (isIranShahrActive) {
      ctx.strokeStyle = 'rgba(245, 185, 66, 0.35)';
      ctx.lineWidth = 1.5;
      for (let k = 0; k < 8; k += 1) {
        const ang = (k / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * 44, cy + Math.sin(ang) * 44);
        ctx.lineTo(cx + Math.cos(ang + 0.39) * 86, cy + Math.sin(ang + 0.39) * 86);
        ctx.lineTo(cx + Math.cos(ang + 0.785) * 44, cy + Math.sin(ang + 0.785) * 44);
        ctx.stroke();
      }
    }

    // Silence unused lint warning while keeping deterministic palette signature
    void palette;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, Math.max(1, Number.isFinite(maxAnisotropy) ? maxAnisotropy : 1));
  return tex;
}

function computeHeadstoneLayout(
  deceasedRecords: readonly DeceasedSoulRecord[],
  extraMemorialCount: number,
): PlacedHeadstoneNode[] {
  const isFallback = deceasedRecords.length === 0;
  const sourceList = isFallback ? ANCIENT_FALLBACK_RECORDS : deceasedRecords;
  const baseCount = Math.min(sourceList.length, MAX_HEADSTONES);
  const targetCount = Math.min(
    MAX_HEADSTONES,
    Math.max(baseCount, Math.min(18, baseCount + Math.max(0, Math.floor(extraMemorialCount)))),
  );

  const placed: PlacedHeadstoneNode[] = [];
  // Arrange in two majestic northern/lateral arcs behind the pool so the southern procession path stays clear!
  const ringConfigs = [
    { radius: 5.4, capacity: 10 },
    { radius: 7.4, capacity: 12 },
    { radius: 9.2, capacity: 14 },
  ];

  let idx = 0;
  for (let r = 0; r < ringConfigs.length && idx < targetCount; r += 1) {
    const ring = ringConfigs[r];
    const countInRing = Math.min(ring.capacity, targetCount - idx);
    // Arc spans from -PI*1.12 to +PI*0.12 (northern side, leaving southern gate z>0 wide open)
    const arcSpan = Math.PI * 1.18;
    const centerAngle = -Math.PI * 0.5;
    for (let j = 0; j < countInRing; j += 1) {
      const frac = countInRing === 1 ? 0.5 : j / (countInRing - 1);
      const angle = centerAngle - arcSpan * 0.5 + frac * arcSpan;
      const x = Math.cos(angle) * ring.radius;
      const z = Math.sin(angle) * ring.radius;
      const rawRec =
        idx < sourceList.length
          ? sourceList[idx]
          : {
              id: `memorial-stone-${idx + 1}`,
              nameFa: `یادمان نیاکان ${idx + 1}`,
              raceId: 'human',
              ageYears: 90 + (idx % 30),
              cause: 'old_age' as const,
              causeFa: 'ثبت‌شده در آیین یادبود',
              inheritedSkillPct: 10,
              gameDay: 1,
            };
      placed.push({
        record: rawRec,
        isAncientFallback: isFallback || idx >= sourceList.length,
        index: idx,
        x,
        z,
        rotY: Math.atan2(-x, -z),
      });
      idx += 1;
    }
  }

  return placed;
}

const EnvironmentRig: React.FC<{ palette: CemeteryThemePalette }> = ({ palette }) => {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);

    const prevEnv = scene.environment;
    const prevBg = scene.background;
    const prevFog = scene.fog;

    scene.environment = envTarget.texture;
    scene.background = new THREE.Color(palette.skyHex);
    scene.fog = new THREE.FogExp2(palette.fogHex, 0.02);

    return () => {
      scene.environment = prevEnv;
      scene.background = prevBg;
      scene.fog = prevFog;
      envTarget.dispose();
      roomEnv.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, palette.skyHex, palette.fogHex]);

  return null;
};

interface CemeterySanctuarySceneProps {
  nodes: PlacedHeadstoneNode[];
  selectedId: string | null;
  blessedIds: Record<string, boolean>;
  purifiedIdsMap: Record<string, boolean>;
  isIranShahrActive: boolean;
  palette: CemeteryThemePalette;
  prefersReducedMotion: boolean;
  isSoftwareGl: boolean;
  timelineRef: React.MutableRefObject<CeremonyTimelineState>;
  onPhaseChange: (phase: CeremonyPhase, progress: number) => void;
  onBurialBeat: () => void;
  onSelectHeadstone: (id: string) => void;
  onClearSelection: () => void;
}

const CemeterySanctuaryScene: React.FC<CemeterySanctuarySceneProps> = ({
  nodes,
  selectedId,
  blessedIds,
  purifiedIdsMap,
  isIranShahrActive,
  palette,
  prefersReducedMotion,
  isSoftwareGl,
  timelineRef,
  onPhaseChange,
  onBurialBeat,
  onSelectHeadstone,
  onClearSelection,
}) => {
  const { gl } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const pointerDownRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const isUserInteractingRef = useRef(false);
  const cameraGlideActiveRef = useRef(false);

  const obeliskCrystalRef = useRef<THREE.Mesh>(null);
  const obeliskRingRef = useRef<THREE.Mesh>(null);
  const poolSurfaceRef = useRef<THREE.Mesh>(null);
  const bierGroupRef = useRef<THREE.Group>(null);
  const bierTrimMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const headstonePlinthsRef = useRef<THREE.InstancedMesh>(null);
  const headstoneTabletsRef = useRef<THREE.InstancedMesh>(null);
  const headstoneGemsRef = useRef<THREE.InstancedMesh>(null);
  const headstoneHalosRef = useRef<THREE.InstancedMesh>(null);

  const cypressTrunkRef = useRef<THREE.InstancedMesh>(null);
  const cypressLowerRef = useRef<THREE.InstancedMesh>(null);
  const cypressUpperRef = useRef<THREE.InstancedMesh>(null);

  const lanternFlamesRef = useRef<THREE.InstancedMesh>(null);
  const burialCandlesRef = useRef<THREE.InstancedMesh>(null);

  const mournerBodyRef = useRef<THREE.InstancedMesh>(null);
  const mournerHeadRef = useRef<THREE.InstancedMesh>(null);
  const mournerLanternRef = useRef<THREE.InstancedMesh>(null);

  const wispsMeshRef = useRef<THREE.InstancedMesh>(null);

  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;
  const purifiedIdsRef = useRef(purifiedIdsMap);
  purifiedIdsRef.current = purifiedIdsMap;
  const blessedIdsRef = useRef(blessedIds);
  blessedIdsRef.current = blessedIds;
  const lastReportedPhaseRef = useRef<CeremonyPhase>('idle');
  const lastReportedPctRef = useRef<number>(-1);
  const onPhaseChangeRef = useRef(onPhaseChange);
  onPhaseChangeRef.current = onPhaseChange;
  const onBurialBeatRef = useRef(onBurialBeat);
  onBurialBeatRef.current = onBurialBeat;

  // Smooth camera target when selecting a headstone
  useEffect(() => {
    if (!selectedId) {
      _camTargetGoal.copy(_defaultTarget);
      cameraGlideActiveRef.current = true;
      return;
    }
    const found = nodes.find((n) => n.record.id === selectedId);
    if (found) {
      _camTargetGoal.set(found.x * 0.42, 1.0, found.z * 0.42);
      cameraGlideActiveRef.current = true;
    }
  }, [selectedId, nodes]);

  const courtyardTex = useMemo(() => {
    const maxAniso = gl.capabilities.getMaxAnisotropy();
    return createCourtyardTexture(palette, isIranShahrActive, maxAniso);
  }, [gl, palette, isIranShahrActive]);

  useEffect(() => {
    return () => {
      courtyardTex.dispose();
    };
  }, [courtyardTex]);

  // Shared geometries disposed deterministically on unmount
  const sharedGeos = useMemo(() => {
    return {
      plinthGeo: new THREE.BoxGeometry(0.9, 0.22, 0.48),
      tabletGeo: new THREE.BoxGeometry(0.7, 1.25, 0.22),
      gemGeo: new THREE.OctahedronGeometry(0.11, 0),
      haloGeo: new THREE.RingGeometry(0.55, 0.72, 20),
      cypressTrunkGeo: new THREE.CylinderGeometry(0.13, 0.21, 1.1, 7),
      cypressLowerGeo: new THREE.ConeGeometry(0.76, 2.7, 8),
      cypressUpperGeo: new THREE.ConeGeometry(0.46, 2.2, 8),
      flameGeo: new THREE.SphereGeometry(0.13, 8, 8),
      candleGeo: new THREE.CylinderGeometry(0.055, 0.065, 0.24, 6),
      mournerBodyGeo: new THREE.ConeGeometry(0.28, 1.15, 7),
      mournerHeadGeo: new THREE.SphereGeometry(0.16, 8, 8),
      mournerLanternGeo: new THREE.OctahedronGeometry(0.11, 0),
      wispGeo: new THREE.OctahedronGeometry(0.1, 0),
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(sharedGeos).forEach((g) => g.dispose());
    };
  }, [sharedGeos]);

  // Deterministic perimeter geometry layout (walls, arches, cypresses, lanterns, candles)
  const layout = useMemo(() => {
    const wallPosts: Array<{ x: number; z: number; angle: number }> = [];
    const wallSegments: Array<{ x: number; z: number; rotY: number; length: number }> = [];
    const wallRadius = 11.4;

    for (let i = 0; i < WALL_PILLAR_COUNT; i += 1) {
      const a0 = (i / WALL_PILLAR_COUNT) * Math.PI * 2;
      const a1 = ((i + 1) / WALL_PILLAR_COUNT) * Math.PI * 2;
      const x0 = Math.cos(a0) * wallRadius;
      const z0 = Math.sin(a0) * wallRadius;
      const x1 = Math.cos(a1) * wallRadius;
      const z1 = Math.sin(a1) * wallRadius;

      wallPosts.push({ x: x0, z: z0, angle: a0 });

      // Leave southern gate (+Z direction, angle ~ PI/2) wide open for procession
      const midAngle = (a0 + a1) * 0.5;
      const normMid = ((midAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      if (Math.abs(normMid - Math.PI * 0.5) > 0.34) {
        const mx = (x0 + x1) * 0.5;
        const mz = (z0 + z1) * 0.5;
        const dx = x1 - x0;
        const dz = z1 - z0;
        wallSegments.push({
          x: mx,
          z: mz,
          rotY: Math.atan2(dx, dz),
          length: Math.sqrt(dx * dx + dz * dz) - 0.35,
        });
      }
    }

    const cypresses: Array<{ x: number; z: number; scale: number }> = [];
    for (let i = 0; i < CYPRESS_COUNT; i += 1) {
      const angle = (i / CYPRESS_COUNT) * Math.PI * 2 + 0.18;
      // Keep southern gate clear
      const normA = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const effectiveAngle = Math.abs(normA - Math.PI * 0.5) < 0.25 ? angle + 0.42 : angle;
      const r = 10.25 + (i % 2) * 0.42;
      cypresses.push({
        x: Math.cos(effectiveAngle) * r,
        z: Math.sin(effectiveAngle) * r,
        scale: 0.85 + (i % 3) * 0.14,
      });
    }

    const lanterns: Array<{ x: number; z: number; y: number }> = [];
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const r = 3.85;
      lanterns.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, y: 1.98 });
    }
    // Flanking southern gate lanterns
    lanterns.push({ x: -1.65, z: GATE_Z - 0.4, y: 2.35 });
    lanterns.push({ x: 1.65, z: GATE_Z - 0.4, y: 2.35 });

    const candles: Array<{ x: number; z: number }> = [];
    for (let i = 0; i < BURIAL_CANDLE_COUNT; i += 1) {
      const a = (i / BURIAL_CANDLE_COUNT) * Math.PI * 2;
      candles.push({
        x: Math.cos(a) * 1.18,
        z: GRAVE_Z + Math.sin(a) * 0.92,
      });
    }

    // 4 decorative Persian arch colonnade pillars (visible & themed for Iran-Shahr)
    const archAngles = [-Math.PI * 0.8, -Math.PI * 0.2, Math.PI * 0.24, Math.PI * 0.76];

    return { wallPosts, wallSegments, cypresses, lanterns, candles, archAngles };
  }, []);

  // Deterministic wisp/ascension particle slots
  const wispSlots = useMemo<WispSlot[]>(() => {
    const slots: WispSlot[] = [];
    for (let i = 0; i < MAX_WISPS; i += 1) {
      const a = (i / MAX_WISPS) * Math.PI * 2;
      const r = 1.6 + ((i * 7) % 13) * 0.58;
      slots.push({
        baseX: Math.cos(a) * r,
        baseY: 0.7 + (i % 5) * 0.52,
        baseZ: Math.sin(a) * r,
        radius: 0.25 + (i % 4) * 0.12,
        speed: 0.55 + (i % 5) * 0.14,
        phase: i * 0.67,
        isGold: i % 2 === 0,
        scaleBase: 0.65 + (i % 3) * 0.24,
      });
    }
    return slots;
  }, []);

  // Initialize static InstancedMeshes (cypresses & lantern flames & initial mourners)
  useEffect(() => {
    if (cypressTrunkRef.current && cypressLowerRef.current && cypressUpperRef.current) {
      for (let i = 0; i < CYPRESS_COUNT; i += 1) {
        const tree = layout.cypresses[i];
        _dummy.position.set(tree.x, 0.55 * tree.scale, tree.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(tree.scale);
        _dummy.updateMatrix();
        cypressTrunkRef.current.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(tree.x, 2.05 * tree.scale, tree.z);
        _dummy.updateMatrix();
        cypressLowerRef.current.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(tree.x, 3.65 * tree.scale, tree.z);
        _dummy.updateMatrix();
        cypressUpperRef.current.setMatrixAt(i, _dummy.matrix);
      }
      cypressTrunkRef.current.instanceMatrix.needsUpdate = true;
      cypressLowerRef.current.instanceMatrix.needsUpdate = true;
      cypressUpperRef.current.instanceMatrix.needsUpdate = true;
      cypressTrunkRef.current.computeBoundingSphere();
      cypressLowerRef.current.computeBoundingSphere();
      cypressUpperRef.current.computeBoundingSphere();
    }

    if (lanternFlamesRef.current) {
      for (let i = 0; i < LANTERN_COUNT; i += 1) {
        const l = layout.lanterns[i];
        _dummy.position.set(l.x, l.y, l.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1.15, 1);
        _dummy.updateMatrix();
        lanternFlamesRef.current.setMatrixAt(i, _dummy.matrix);
      }
      lanternFlamesRef.current.instanceMatrix.needsUpdate = true;
      lanternFlamesRef.current.computeBoundingSphere();
    }

    if (burialCandlesRef.current) {
      for (let i = 0; i < BURIAL_CANDLE_COUNT; i += 1) {
        const c = layout.candles[i];
        _dummy.position.set(c.x, 0.14, c.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        burialCandlesRef.current.setMatrixAt(i, _dummy.matrix);
        burialCandlesRef.current.setColorAt(i, _colorDimCandle);
      }
      burialCandlesRef.current.instanceMatrix.needsUpdate = true;
      if (burialCandlesRef.current.instanceColor) {
        burialCandlesRef.current.instanceColor.needsUpdate = true;
      }
      burialCandlesRef.current.computeBoundingSphere();
    }

    if (wispsMeshRef.current) {
      for (let i = 0; i < MAX_WISPS; i += 1) {
        const s = wispSlots[i];
        _dummy.position.set(s.baseX, s.baseY, s.baseZ);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(s.scaleBase);
        _dummy.updateMatrix();
        wispsMeshRef.current.setMatrixAt(i, _dummy.matrix);
        wispsMeshRef.current.setColorAt(
          i,
          s.isGold ? _colorGold : isIranShahrActive ? _colorTurquoise : _colorCyan,
        );
      }
      wispsMeshRef.current.instanceMatrix.needsUpdate = true;
      if (wispsMeshRef.current.instanceColor) {
        wispsMeshRef.current.instanceColor.needsUpdate = true;
      }
      wispsMeshRef.current.computeBoundingSphere();
    }
  }, [layout, wispSlots, isIranShahrActive]);

  // Populate headstone InstancedMeshes whenever layout/selection/purified state updates
  useEffect(() => {
    const pMesh = headstonePlinthsRef.current;
    const tMesh = headstoneTabletsRef.current;
    const gMesh = headstoneGemsRef.current;
    const hMesh = headstoneHalosRef.current;
    if (!pMesh || !tMesh || !gMesh || !hMesh) return;

    const count = Math.min(nodes.length, MAX_HEADSTONES);
    pMesh.count = count;
    tMesh.count = count;
    gMesh.count = count;
    hMesh.count = count;

    for (let i = 0; i < count; i += 1) {
      const n = nodes[i];
      const recId = n.record.id;
      const isSel = recId === selectedId;
      const isHonored =
        Boolean(purifiedIdsMap[recId]) || Boolean(blessedIds[recId]) || n.isAncientFallback;
      const scaleMul = isSel ? 1.12 : 1.0;

      _dummy.position.set(n.x, 0.11 * scaleMul, n.z);
      _dummy.rotation.set(0, n.rotY, 0);
      _dummy.scale.setScalar(scaleMul);
      _dummy.updateMatrix();
      pMesh.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(n.x, 0.82 * scaleMul, n.z);
      _dummy.rotation.set(0, n.rotY, 0);
      _dummy.scale.setScalar(scaleMul);
      _dummy.updateMatrix();
      tMesh.setMatrixAt(i, _dummy.matrix);
      tMesh.setColorAt(
        i,
        isSel ? _colorSelected : isHonored && isIranShahrActive ? _colorRadiantStone : _colorSlate,
      );

      _dummy.position.set(n.x, 1.72 * scaleMul, n.z);
      _dummy.rotation.set(0, n.rotY, 0);
      _dummy.scale.setScalar(isSel ? 1.25 : isHonored ? 1.0 : 0.72);
      _dummy.updateMatrix();
      gMesh.setMatrixAt(i, _dummy.matrix);
      gMesh.setColorAt(
        i,
        isHonored ? _colorGold : isIranShahrActive ? _colorTurquoise : _colorCyan,
      );

      _dummy.position.set(n.x, 0.04, n.z);
      _dummy.rotation.set(-Math.PI * 0.5, 0, 0);
      _dummy.scale.setScalar(isSel ? 1.15 : isHonored ? 0.78 : 0.001);
      _dummy.updateMatrix();
      hMesh.setMatrixAt(i, _dummy.matrix);
      hMesh.setColorAt(
        i,
        isHonored ? _colorGold : isIranShahrActive ? _colorTurquoise : _colorCyan,
      );
    }

    pMesh.instanceMatrix.needsUpdate = true;
    tMesh.instanceMatrix.needsUpdate = true;
    gMesh.instanceMatrix.needsUpdate = true;
    hMesh.instanceMatrix.needsUpdate = true;
    if (tMesh.instanceColor) tMesh.instanceColor.needsUpdate = true;
    if (gMesh.instanceColor) gMesh.instanceColor.needsUpdate = true;
    if (hMesh.instanceColor) hMesh.instanceColor.needsUpdate = true;
    pMesh.computeBoundingSphere();
    tMesh.computeBoundingSphere();
    gMesh.computeBoundingSphere();
    hMesh.computeBoundingSphere();
  }, [nodes, selectedId, purifiedIdsMap, blessedIds, isIranShahrActive]);

  // Strictly zero-allocation useFrame loop
  useFrame((state, rawDelta) => {
    const dt = rawDelta < 0.05 ? rawDelta : 0.05;
    const t = prefersReducedMotion ? 0 : state.clock.elapsedTime;
    const tl = timelineRef.current;

    // 1. Advance live ceremony state machine in-place
    if (tl.phase !== 'idle' && tl.phase !== 'completed') {
      advanceCeremonyTimelineInPlace(tl, dt);
      if (tl.justEnteredBurial) {
        onBurialBeatRef.current();
      }
      const pct = Math.round(tl.overallProgress * 100);
      if (tl.phase !== lastReportedPhaseRef.current || Math.abs(pct - lastReportedPctRef.current) >= 4) {
        lastReportedPhaseRef.current = tl.phase;
        lastReportedPctRef.current = pct;
        onPhaseChangeRef.current(tl.phase, tl.overallProgress);
      }
    } else if (tl.phase !== lastReportedPhaseRef.current) {
      lastReportedPhaseRef.current = tl.phase;
      lastReportedPctRef.current = tl.phase === 'completed' ? 100 : 0;
      onPhaseChangeRef.current(tl.phase, tl.overallProgress);
    }

    const phase = tl.phase;
    const p = tl.phaseProgress;
    const isGrand = tl.ritualId === 'grand_heroic';
    const isAscension = phase === 'ascension';
    const isBurial = phase === 'burial';
    const isProcession = phase === 'procession';
    const isActiveCeremony = isProcession || isBurial || isAscension;

    // 2. Damped camera focus glide
    const controls = controlsRef.current;
    if (controls && cameraGlideActiveRef.current && !isUserInteractingRef.current) {
      controls.target.x = THREE.MathUtils.damp(controls.target.x, _camTargetGoal.x, 5.5, dt);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, _camTargetGoal.y, 5.5, dt);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, _camTargetGoal.z, 5.5, dt);
      const dx = controls.target.x - _camTargetGoal.x;
      const dy = controls.target.y - _camTargetGoal.y;
      const dz = controls.target.z - _camTargetGoal.z;
      if (dx * dx + dy * dy + dz * dz < 0.0005) {
        controls.target.copy(_camTargetGoal);
        cameraGlideActiveRef.current = false;
      }
      controls.update();
    }

    // 3. Central ancestral crystal & luminous reincarnation pool
    if (obeliskCrystalRef.current) {
      const surge = isAscension ? Math.sin(p * Math.PI) * 0.42 : 0;
      obeliskCrystalRef.current.position.y = 3.9 + Math.sin(t * 1.4) * 0.1 + surge;
      obeliskCrystalRef.current.rotation.y = t * (isAscension ? 2.4 : 0.65);
    }
    if (obeliskRingRef.current) {
      obeliskRingRef.current.rotation.z = t * (isAscension ? 1.8 : 0.4);
      obeliskRingRef.current.rotation.x = Math.PI * 0.5 + Math.sin(t * 0.7) * 0.1;
    }
    if (poolSurfaceRef.current) {
      const poolScale = isAscension
        ? 1.0 + Math.sin(p * Math.PI) * 0.1
        : 1.0 + Math.sin(t * 1.8) * 0.025;
      poolSurfaceRef.current.scale.set(poolScale, 1, poolScale);
    }

    // 4. Live procession mourners & glowing bier
    const mBody = mournerBodyRef.current;
    const mHead = mournerHeadRef.current;
    const mLantern = mournerLanternRef.current;
    const bier = bierGroupRef.current;

    if (mBody && mHead && mLantern) {
      const showMourners = isActiveCeremony || phase === 'completed';
      for (let i = 0; i < MOURNER_COUNT; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const row = Math.floor(i / 2);
        let mx = side * (1.2 + row * 0.28);
        let mz = GRAVE_Z + 0.5 + row * 0.85;
        let bobY = 0;

        if (!showMourners) {
          _dummy.scale.setScalar(0.001);
          _dummy.position.set(0, -10, 0);
        } else if (isProcession) {
          const startZ = GATE_Z - 0.6 + row * 0.95;
          const endZ = GRAVE_Z + 0.25 + row * 0.85;
          mz = startZ + (endZ - startZ) * p;
          bobY = Math.abs(Math.sin(t * 5.2 + i * 0.9)) * 0.06;
          _dummy.scale.setScalar(1);
          _dummy.position.set(mx, 0.58 + bobY, mz);
        } else {
          // Flanking the fresh grave during burial / ascension / completed
          mx = side * (1.55 + row * 0.35);
          mz = GRAVE_Z - 0.4 + row * 0.82;
          bobY = isAscension ? Math.sin(t * 2.2 + i) * 0.03 : 0;
          _dummy.scale.setScalar(1);
          _dummy.position.set(mx, 0.58 + bobY, mz);
        }

        _dummy.rotation.set(0, side * -0.25, 0);
        _dummy.updateMatrix();
        mBody.setMatrixAt(i, _dummy.matrix);
        mBody.setColorAt(
          i,
          isGrand
            ? _colorMournerCloakGrand
            : isIranShahrActive
              ? _colorMournerCloakIran
              : _colorMournerCloak,
        );

        _dummy.position.set(mx, showMourners ? 1.28 + bobY : -10, mz);
        _dummy.scale.setScalar(showMourners ? 1 : 0.001);
        _dummy.updateMatrix();
        mHead.setMatrixAt(i, _dummy.matrix);

        const lx = mx - side * 0.34;
        const ly = showMourners
          ? 0.98 + bobY + (isAscension ? Math.sin(p * Math.PI) * 0.22 : 0)
          : -10;
        _dummy.position.set(lx, ly, mz - 0.14);
        _dummy.scale.setScalar(showMourners ? (isGrand ? 1.3 : 1.0) : 0.001);
        _dummy.updateMatrix();
        mLantern.setMatrixAt(i, _dummy.matrix);
        mLantern.setColorAt(
          i,
          isGrand ? _colorBrightGold : isIranShahrActive ? _colorTurquoise : _colorWarmFlame,
        );
      }
      mBody.instanceMatrix.needsUpdate = true;
      mHead.instanceMatrix.needsUpdate = true;
      mLantern.instanceMatrix.needsUpdate = true;
      if (mBody.instanceColor) mBody.instanceColor.needsUpdate = true;
      if (mLantern.instanceColor) mLantern.instanceColor.needsUpdate = true;
    }

    if (bier) {
      if (isProcession) {
        bier.visible = true;
        bier.position.set(0, 0.72 + Math.abs(Math.sin(t * 4.6)) * 0.04, GATE_Z - (GATE_Z - GRAVE_Z) * p);
        bier.scale.setScalar(1);
      } else if (isBurial) {
        bier.visible = true;
        // Gentle descent onto the grave plinth
        const ease = 1 - (1 - p) * (1 - p);
        bier.position.set(0, 0.72 - ease * 0.44, GRAVE_Z);
        bier.scale.setScalar(1);
      } else if (isAscension || phase === 'completed') {
        bier.visible = true;
        bier.position.set(0, 0.28, GRAVE_Z);
        bier.scale.setScalar(1);
      } else {
        bier.visible = false;
      }
    }
    if (bierTrimMatRef.current) {
      bierTrimMatRef.current.emissive.copy(
        isGrand ? _colorBrightGold : isIranShahrActive ? _colorTurquoise : _colorGold,
      );
      bierTrimMatRef.current.emissiveIntensity = isBurial || isAscension ? 2.2 : 1.3;
    }

    // 5. Ring of ceremonial burial candles around the fresh grave
    const candles = burialCandlesRef.current;
    if (candles) {
      for (let i = 0; i < BURIAL_CANDLE_COUNT; i += 1) {
        const c = layout.candles[i];
        let lit = 0;
        if (isBurial) {
          const threshold = i / BURIAL_CANDLE_COUNT;
          lit = p >= threshold ? 1 : 0;
        } else if (isAscension || phase === 'completed') {
          lit = 1;
        }
        const flicker = lit > 0 ? 1 + Math.sin(t * 7.2 + i * 1.4) * 0.12 : 0.72;
        _dummy.position.set(c.x, 0.14, c.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, flicker, 1);
        _dummy.updateMatrix();
        candles.setMatrixAt(i, _dummy.matrix);
        candles.setColorAt(
          i,
          lit > 0 ? (isGrand ? _colorBrightGold : _colorWarmFlame) : _colorDimCandle,
        );
      }
      candles.instanceMatrix.needsUpdate = true;
      if (candles.instanceColor) candles.instanceColor.needsUpdate = true;
    }

    // 6. Gentle flickering perimeter spirit lanterns (emissive only, zero pointLights)
    const flames = lanternFlamesRef.current;
    if (flames && !prefersReducedMotion) {
      for (let i = 0; i < LANTERN_COUNT; i += 1) {
        const l = layout.lanterns[i];
        const f = 0.92 + Math.sin(t * 6.5 + i * 1.6) * 0.12 + (isGrand && isActiveCeremony ? 0.25 : 0);
        _dummy.position.set(l.x, l.y, l.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(f, f * 1.18, f);
        _dummy.updateMatrix();
        flames.setMatrixAt(i, _dummy.matrix);
      }
      flames.instanceMatrix.needsUpdate = true;
    }

    // 7. Soul-essence particles: calm drift in idle, luminous arc from grave -> reincarnation pool in ascension
    const wisps = wispsMeshRef.current;
    if (wisps) {
      for (let i = 0; i < MAX_WISPS; i += 1) {
        const s = wispSlots[i];
        if (isAscension) {
          // Each particle arcs from grave (0, 0.45, GRAVE_Z) to central pool (0, 0.8, 0) and spirals upward
          const stagger = (p + i * 0.023) % 1;
          const arcX = Math.sin(stagger * Math.PI * 3 + s.phase) * (0.45 + (1 - stagger) * 0.65);
          const arcZ = GRAVE_Z + (POOL_Z - GRAVE_Z) * Math.min(1, stagger * 1.25);
          const arcY = 0.45 + Math.sin(stagger * Math.PI) * 1.85 + stagger * 2.6;
          const sc = s.scaleBase * (0.85 + Math.sin(stagger * Math.PI) * 0.95);
          _dummy.position.set(arcX, arcY, arcZ);
          _dummy.rotation.set(0, t * 2.2 + s.phase, stagger * 4);
          _dummy.scale.setScalar(sc);
          _dummy.updateMatrix();
          wisps.setMatrixAt(i, _dummy.matrix);
          _tmpColor.copy(
            i % 2 === 0 ? _colorBrightGold : isIranShahrActive ? _colorTurquoise : _colorCyan,
          );
          wisps.setColorAt(i, _tmpColor);
        } else {
          const ang = t * s.speed + s.phase;
          const wx = s.baseX + Math.cos(ang) * s.radius;
          const wy = s.baseY + Math.sin(t * 1.1 + s.phase) * 0.28;
          const wz = s.baseZ + Math.sin(ang) * s.radius;
          const sc = s.scaleBase * (0.82 + Math.sin(t * 2.1 + s.phase) * 0.2);
          _dummy.position.set(wx, wy, wz);
          _dummy.rotation.set(0, ang, t * 0.5);
          _dummy.scale.setScalar(sc);
          _dummy.updateMatrix();
          wisps.setMatrixAt(i, _dummy.matrix);
          _tmpColor.copy(
            s.isGold ? _colorGold : isIranShahrActive ? _colorTurquoise : _colorCyan,
          );
          wisps.setColorAt(i, _tmpColor);
        }
      }
      wisps.instanceMatrix.needsUpdate = true;
      if (wisps.instanceColor) wisps.instanceColor.needsUpdate = true;
    }

    // 8. Gentle bobbing for floating headstone gems
    const gMesh = headstoneGemsRef.current;
    if (gMesh && !prefersReducedMotion) {
      const count = Math.min(nodesRef.current.length, MAX_HEADSTONES);
      const selId = selectedIdRef.current;
      const pMap = purifiedIdsRef.current;
      const bMap = blessedIdsRef.current;
      for (let i = 0; i < count; i += 1) {
        const n = nodesRef.current[i];
        const isSel = n.record.id === selId;
        const isHon = Boolean(pMap[n.record.id]) || Boolean(bMap[n.record.id]) || n.isAncientFallback;
        const sMul = isSel ? 1.12 : 1.0;
        _dummy.position.set(n.x, 1.72 * sMul + Math.sin(t * 2.2 + i * 0.7) * 0.06, n.z);
        _dummy.rotation.set(0, t * 0.8 + i, 0);
        _dummy.scale.setScalar(isSel ? 1.25 : isHon ? 1.0 : 0.72);
        _dummy.updateMatrix();
        gMesh.setMatrixAt(i, _dummy.matrix);
      }
      gMesh.instanceMatrix.needsUpdate = true;
    }
  });

  const handlePointerDown = useCallback((e: ThreeEvent<PointerEvent>) => {
    pointerDownRef.current.x = e.clientX;
    pointerDownRef.current.y = e.clientY;
  }, []);

  const handleTabletClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      const dx = e.clientX - pointerDownRef.current.x;
      const dy = e.clientY - pointerDownRef.current.y;
      if (dx * dx + dy * dy > 100) return;
      const idx = e.instanceId;
      if (typeof idx === 'number' && idx >= 0 && idx < nodesRef.current.length) {
        onSelectHeadstone(nodesRef.current[idx].record.id);
      }
    },
    [onSelectHeadstone],
  );

  const handleCourtyardClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      const dx = e.clientX - pointerDownRef.current.x;
      const dy = e.clientY - pointerDownRef.current.y;
      if (dx * dx + dy * dy > 100) return;
      onClearSelection();
    },
    [onClearSelection],
  );

  return (
    <>
      <EnvironmentRig palette={palette} />

      <OrbitControls
        ref={controlsRef}
        makeDefault
        target={[0, 1.0, 1.2]}
        enableDamping={!isSoftwareGl}
        dampingFactor={0.06}
        enablePan={false}
        rotateSpeed={0.72}
        enableZoom
        minDistance={5.8}
        maxDistance={19}
        minPolarAngle={0.34}
        maxPolarAngle={Math.PI * 0.46}
        onStart={() => {
          isUserInteractingRef.current = true;
          cameraGlideActiveRef.current = false;
        }}
        onEnd={() => {
          isUserInteractingRef.current = false;
        }}
      />

      {/* Lightweight 3-light rig (zero pointLights for lanterns/candles) */}
      <hemisphereLight
        args={[isIranShahrActive ? '#99f6e4' : '#7dd3fc', palette.skyHex, 0.82]}
      />
      <directionalLight
        position={[-9, 14, -8]}
        intensity={1.15}
        color={isIranShahrActive ? '#fde68a' : '#bae6fd'}
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={512}
        shadow-mapSize-height={512}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
      />
      <directionalLight position={[10, 7, 10]} intensity={0.55} color="#fde68a" />

      {/* Main carved courtyard pavement (1 DC) */}
      <mesh
        position={[0, -0.04, 0]}
        receiveShadow={!isSoftwareGl}
        onPointerDown={handlePointerDown}
        onClick={handleCourtyardClick}
      >
        <cylinderGeometry args={[11.6, 11.8, 0.12, 36]} />
        <meshStandardMaterial map={courtyardTex} roughness={0.86} metalness={0.14} />
      </mesh>

      {/* Luminous central reincarnation pool surface (1 DC) */}
      <mesh ref={poolSurfaceRef} position={[0, 0.14, POOL_Z]} rotation={[-Math.PI * 0.5, 0, 0]}>
        <circleGeometry args={[1.48, 28]} />
        <meshStandardMaterial
          color={palette.poolWaterHex}
          emissive={palette.poolEmissiveHex}
          emissiveIntensity={1.65}
          roughness={0.16}
          metalness={0.35}
        />
      </mesh>

      {/* ALL static stone architecture, gate, pathway, arches, wall & lantern posts merged into <= 3 DC */}
      <StaticMergedGroup
        batchKey={isIranShahrActive ? 'cemetery_arch_iranshahr' : 'cemetery_arch_default'}
        castShadow={!isSoftwareGl}
        receiveShadow={!isSoftwareGl}
      >
        {/* Outer foundation */}
        <mesh position={[0, -0.36, 0]}>
          <cylinderGeometry args={[12.1, 12.8, 0.56, 32]} />
          <meshStandardMaterial color={palette.stoneBaseHex} roughness={0.92} metalness={0.12} />
        </mesh>

        {/* Stone procession pathway from southern gate to grave altar to reincarnation pool */}
        <mesh position={[0, 0.03, 5.4]}>
          <boxGeometry args={[2.1, 0.06, 10.6]} />
          <meshStandardMaterial color={palette.pathwayHex} roughness={0.88} metalness={0.1} />
        </mesh>

        {/* Pathway golden curb trims */}
        <mesh position={[-1.12, 0.06, 5.4]}>
          <boxGeometry args={[0.14, 0.1, 10.6]} />
          <meshStandardMaterial color={palette.stoneTrimHex} roughness={0.55} metalness={0.45} />
        </mesh>
        <mesh position={[1.12, 0.06, 5.4]}>
          <boxGeometry args={[0.14, 0.1, 10.6]} />
          <meshStandardMaterial color={palette.stoneTrimHex} roughness={0.55} metalness={0.45} />
        </mesh>

        {/* Fresh grave stone altar dais at (0, 0, GRAVE_Z) */}
        <mesh position={[0, 0.1, GRAVE_Z]}>
          <boxGeometry args={[1.7, 0.2, 2.2]} />
          <meshStandardMaterial color={palette.stoneBaseHex} roughness={0.84} metalness={0.2} />
        </mesh>
        <mesh position={[0, 0.21, GRAVE_Z]}>
          <boxGeometry args={[1.4, 0.04, 1.9]} />
          <meshStandardMaterial color={palette.stoneTrimHex} roughness={0.52} metalness={0.48} />
        </mesh>

        {/* Southern entrance gate archway */}
        <mesh position={[-1.65, 1.5, GATE_Z]}>
          <boxGeometry args={[0.62, 3.0, 0.62]} />
          <meshStandardMaterial color={palette.archHex} roughness={0.62} metalness={0.28} />
        </mesh>
        <mesh position={[1.65, 1.5, GATE_Z]}>
          <boxGeometry args={[0.62, 3.0, 0.62]} />
          <meshStandardMaterial color={palette.archHex} roughness={0.62} metalness={0.28} />
        </mesh>
        <mesh position={[0, 3.05, GATE_Z]}>
          <boxGeometry args={[4.2, 0.42, 0.72]} />
          <meshStandardMaterial color={palette.stoneTrimHex} roughness={0.42} metalness={0.65} />
        </mesh>
        <mesh position={[0, 3.55, GATE_Z]}>
          <coneGeometry args={[1.1, 0.7, 4]} />
          <meshStandardMaterial
            color={palette.accentGoldHex}
            roughness={0.28}
            metalness={0.82}
          />
        </mesh>

        {/* Central reincarnation pool octagonal rim & ancestral obelisk base */}
        <mesh position={[0, 0.12, POOL_Z]}>
          <cylinderGeometry args={[1.95, 2.15, 0.28, 8]} />
          <meshStandardMaterial color={palette.stoneBaseHex} roughness={0.85} metalness={0.2} />
        </mesh>
        <mesh position={[0, 0.24, POOL_Z]}>
          <torusGeometry args={[1.62, 0.14, 6, 16]} />
          <meshStandardMaterial color={palette.stoneTrimHex} roughness={0.44} metalness={0.6} />
        </mesh>
        {/* Slim shrine spire rising behind pool */}
        <mesh position={[0, 1.7, -1.65]}>
          <cylinderGeometry args={[0.24, 0.56, 3.3, 4]} />
          <meshStandardMaterial color={palette.archHex} roughness={0.62} metalness={0.28} />
        </mesh>
        <mesh position={[0, 3.45, -1.65]}>
          <coneGeometry args={[0.3, 0.45, 4]} />
          <meshStandardMaterial color={palette.accentGoldHex} roughness={0.25} metalness={0.85} />
        </mesh>

        {/* Decorative garden archways (turquoise-gold iwans in Iran-Shahr) */}
        {layout.archAngles.map((ang, i) => {
          const r = 8.9;
          const ax = Math.cos(ang) * r;
          const az = Math.sin(ang) * r;
          const rotY = Math.atan2(-ax, -az);
          return (
            <group key={`arch_${i}`} position={[ax, 0, az]} rotation={[0, rotY, 0]}>
              <mesh position={[-1.0, 1.35, 0]}>
                <boxGeometry args={[0.38, 2.7, 0.38]} />
                <meshStandardMaterial color={palette.archHex} roughness={0.58} metalness={0.3} />
              </mesh>
              <mesh position={[1.0, 1.35, 0]}>
                <boxGeometry args={[0.38, 2.7, 0.38]} />
                <meshStandardMaterial color={palette.archHex} roughness={0.58} metalness={0.3} />
              </mesh>
              <mesh position={[0, 2.8, 0]}>
                <boxGeometry args={[2.5, 0.32, 0.46]} />
                <meshStandardMaterial color={palette.stoneTrimHex} roughness={0.4} metalness={0.65} />
              </mesh>
            </group>
          );
        })}

        {/* Perimeter carved wall posts */}
        {layout.wallPosts.map((post, idx) => (
          <group key={`wp_${idx}`} position={[post.x, 0, post.z]} rotation={[0, -post.angle, 0]}>
            <mesh position={[0, 0.65, 0]}>
              <boxGeometry args={[0.52, 1.3, 0.52]} />
              <meshStandardMaterial color={palette.stoneBaseHex} roughness={0.88} metalness={0.18} />
            </mesh>
            <mesh position={[0, 1.44, 0]} rotation={[0, Math.PI * 0.25, 0]}>
              <coneGeometry args={[0.42, 0.34, 4]} />
              <meshStandardMaterial color={palette.stoneTrimHex} roughness={0.52} metalness={0.48} />
            </mesh>
          </group>
        ))}

        {/* Perimeter low stone wall spans */}
        {layout.wallSegments.map((seg, idx) => (
          <group key={`ws_${idx}`} position={[seg.x, 0, seg.z]} rotation={[0, seg.rotY, 0]}>
            <mesh position={[0, 0.46, 0]}>
              <boxGeometry args={[0.32, 0.9, seg.length]} />
              <meshStandardMaterial color={palette.stoneBaseHex} roughness={0.9} metalness={0.14} />
            </mesh>
            <mesh position={[0, 0.96, 0]}>
              <boxGeometry args={[0.42, 0.12, seg.length + 0.06]} />
              <meshStandardMaterial color={palette.stoneTrimHex} roughness={0.58} metalness={0.4} />
            </mesh>
          </group>
        ))}

        {/* Lantern posts & caps */}
        {layout.lanterns.map((lantern, idx) => (
          <group key={`lp_${idx}`} position={[lantern.x, 0, lantern.z]}>
            <mesh position={[0, lantern.y * 0.48, 0]}>
              <cylinderGeometry args={[0.08, 0.12, lantern.y * 0.94, 7]} />
              <meshStandardMaterial color={palette.stoneBaseHex} roughness={0.82} metalness={0.3} />
            </mesh>
            <mesh position={[0, lantern.y + 0.2, 0]}>
              <coneGeometry args={[0.3, 0.26, 6]} />
              <meshStandardMaterial color={palette.stoneTrimHex} roughness={0.45} metalness={0.62} />
            </mesh>
          </group>
        ))}
      </StaticMergedGroup>

      {/* Central floating ancestral crystal & celestial ring (2 DC) */}
      <mesh ref={obeliskCrystalRef} position={[0, 3.9, -1.65]}>
        <octahedronGeometry args={[0.26, 0]} />
        <meshStandardMaterial
          color="#e0f2fe"
          emissive={palette.accentPrimaryHex}
          emissiveIntensity={1.9}
          roughness={0.15}
          metalness={0.35}
        />
      </mesh>
      <mesh ref={obeliskRingRef} position={[0, 3.9, -1.65]} rotation={[Math.PI * 0.5, 0, 0]}>
        <torusGeometry args={[0.58, 0.028, 6, 24]} />
        <meshStandardMaterial
          color={palette.accentGoldHex}
          emissive={palette.accentGoldHex}
          emissiveIntensity={1.2}
          roughness={0.22}
          metalness={0.82}
        />
      </mesh>

      {/* InstancedMesh Headstones (4 DC total for up to 36 headstones, click via instanceId) */}
      <instancedMesh
        ref={headstonePlinthsRef}
        args={[sharedGeos.plinthGeo, undefined, MAX_HEADSTONES]}
        frustumCulled={false}
      >
        <meshStandardMaterial color={palette.stoneBaseHex} roughness={0.88} metalness={0.18} />
      </instancedMesh>
      <instancedMesh
        ref={headstoneTabletsRef}
        args={[sharedGeos.tabletGeo, undefined, MAX_HEADSTONES]}
        frustumCulled={false}
        onPointerDown={handlePointerDown}
        onClick={handleTabletClick}
      >
        <meshStandardMaterial color="#ffffff" roughness={0.72} metalness={0.26} />
      </instancedMesh>
      <instancedMesh
        ref={headstoneGemsRef}
        args={[sharedGeos.gemGeo, undefined, MAX_HEADSTONES]}
        frustumCulled={false}
      >
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </instancedMesh>
      <instancedMesh
        ref={headstoneHalosRef}
        args={[sharedGeos.haloGeo, undefined, MAX_HEADSTONES]}
        frustumCulled={false}
      >
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.75}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </instancedMesh>

      {/* InstancedMesh Cypress Trees (3 DC) */}
      <instancedMesh
        ref={cypressTrunkRef}
        args={[sharedGeos.cypressTrunkGeo, undefined, CYPRESS_COUNT]}
        frustumCulled={false}
      >
        <meshStandardMaterial color="#2a1e1a" roughness={0.92} metalness={0.08} />
      </instancedMesh>
      <instancedMesh
        ref={cypressLowerRef}
        args={[sharedGeos.cypressLowerGeo, undefined, CYPRESS_COUNT]}
        frustumCulled={false}
      >
        <meshStandardMaterial color={palette.cypressLowerHex} roughness={0.86} metalness={0.1} />
      </instancedMesh>
      <instancedMesh
        ref={cypressUpperRef}
        args={[sharedGeos.cypressUpperGeo, undefined, CYPRESS_COUNT]}
        frustumCulled={false}
      >
        <meshStandardMaterial color={palette.cypressTopHex} roughness={0.8} metalness={0.12} />
      </instancedMesh>

      {/* InstancedMesh Emissive Lantern Flames & Burial Candles (2 DC) */}
      <instancedMesh
        ref={lanternFlamesRef}
        args={[sharedGeos.flameGeo, undefined, LANTERN_COUNT]}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color="#fef08a"
          emissive={palette.accentGoldHex}
          emissiveIntensity={2.3}
          roughness={0.18}
          metalness={0.1}
        />
      </instancedMesh>
      <instancedMesh
        ref={burialCandlesRef}
        args={[sharedGeos.candleGeo, undefined, BURIAL_CANDLE_COUNT]}
        frustumCulled={false}
      >
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </instancedMesh>

      {/* InstancedMesh Procession Mourners with Lanterns (3 DC) */}
      <instancedMesh
        ref={mournerBodyRef}
        args={[sharedGeos.mournerBodyGeo, undefined, MOURNER_COUNT]}
        frustumCulled={false}
      >
        <meshStandardMaterial color="#ffffff" roughness={0.82} metalness={0.12} />
      </instancedMesh>
      <instancedMesh
        ref={mournerHeadRef}
        args={[sharedGeos.mournerHeadGeo, undefined, MOURNER_COUNT]}
        frustumCulled={false}
      >
        <meshStandardMaterial color="#d8c3a5" roughness={0.78} metalness={0.08} />
      </instancedMesh>
      <instancedMesh
        ref={mournerLanternRef}
        args={[sharedGeos.mournerLanternGeo, undefined, MOURNER_COUNT]}
        frustumCulled={false}
      >
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </instancedMesh>

      {/* Ceremonial Bier / Radiant Monument (2 DC) */}
      <group ref={bierGroupRef} visible={false} position={[0, 0.72, GATE_Z]}>
        <mesh position={[0, 0, 0]}>
          <boxGeometry args={[0.92, 0.42, 1.56]} />
          <meshStandardMaterial
            color={isIranShahrActive ? '#0f5c63' : '#1e293b'}
            roughness={0.55}
            metalness={0.35}
          />
        </mesh>
        <mesh position={[0, 0.25, 0]}>
          <boxGeometry args={[0.68, 0.09, 1.24]} />
          <meshStandardMaterial
            ref={bierTrimMatRef}
            color={palette.accentGoldHex}
            emissive={palette.accentGoldHex}
            emissiveIntensity={1.5}
            roughness={0.22}
            metalness={0.82}
          />
        </mesh>
      </group>

      {/* InstancedMesh Soul-Essence Wisps & Ascension Particles (1 DC) */}
      <instancedMesh
        ref={wispsMeshRef}
        args={[sharedGeos.wispGeo, undefined, MAX_WISPS]}
        frustumCulled={false}
      >
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.9}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </instancedMesh>
    </>
  );
};

export const CityCemetery3D: React.FC<CityCemetery3DProps> = ({
  deceasedRecords,
  cityName,
  saveId = 'default',
  gold = 0,
  currentGameDay = 1,
  isIranShahrActive = false,
  prefersReducedMotion = false,
  muted = false,
  onBlessSoul,
  onClose,
  soulEssence = 0,
  purifiedSoulIds = [],
  onHoldMemorialRitual,
  onCeremonyExecuted,
}) => {
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const palette = useMemo(
    () => resolveCemeteryThemePalette(isIranShahrActive),
    [isIranShahrActive],
  );

  // SaveId-scoped persisted ceremony state
  const [ceremonyState, setCeremonyState] = useState<CemeteryCeremonyPersistedState>(() =>
    loadCemeteryCeremonyState(saveId),
  );

  // Sync when saveId changes
  useEffect(() => {
    setCeremonyState(loadCemeteryCeremonyState(saveId));
  }, [saveId]);

  // Keep local displayed gold & soulEssence synchronized with parent props while preventing double-deduction
  const [localGoldOffset, setLocalGoldOffset] = useState(0);
  const [localEssenceOffset, setLocalEssenceOffset] = useState(0);
  useEffect(() => {
    setLocalGoldOffset(0);
  }, [gold, saveId]);
  useEffect(() => {
    setLocalEssenceOffset(0);
  }, [soulEssence, saveId]);

  const effectiveGold = Math.max(
    0,
    Math.floor((Number.isFinite(gold) ? gold : 0) + localGoldOffset),
  );
  const effectiveSoulEssence = Math.max(
    0,
    Math.floor((Number.isFinite(soulEssence) ? soulEssence : 0) + localEssenceOffset),
  );

  // Enqueue any newly deceased records into the ceremony queue (idempotent, non-mutating)
  useEffect(() => {
    if (!Array.isArray(deceasedRecords) || deceasedRecords.length === 0) return;
    setCeremonyState((prev) => {
      let next = prev;
      for (let i = 0; i < deceasedRecords.length; i += 1) {
        next = enqueueDeceasedSoulForCeremony(next, deceasedRecords[i]);
      }
      if (next !== prev) {
        saveCemeteryCeremonyState(saveId, next);
      }
      return next;
    });
  }, [deceasedRecords, saveId]);

  // Hardware back & Escape dismissal (standalone safety even if mounted without GamePage wrapper)
  useHardwareBackDismiss(true, onClose, {
    id: 'city-cemetery-3d-modal',
    priority: 36,
    labelFa: 'آرامستان و تالار تناسخ',
  });
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const nodes = useMemo(
    () => computeHeadstoneLayout(deceasedRecords, ceremonyState.memorialCount),
    [deceasedRecords, ceremonyState.memorialCount],
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [blessedIds, setBlessedIds] = useState<Record<string, boolean>>({});
  const [phase, setPhase] = useState<CeremonyPhase>('idle');
  const [phaseProgress, setPhaseProgress] = useState<number>(0);
  const [feedbackFa, setFeedbackFa] = useState<string | null>(null);
  const [feedbackOk, setFeedbackOk] = useState<boolean>(true);
  const processedKeysRef = useRef<Set<string>>(new Set());
  const timelineRef = useRef<CeremonyTimelineState>(createCeremonyTimelineState());
  const isCeremonyBusy =
    phase === 'procession' || phase === 'burial' || phase === 'ascension';

  const purifiedIdsMap = useMemo(() => {
    const map: Record<string, boolean> = {};
    if (Array.isArray(purifiedSoulIds)) {
      for (let i = 0; i < purifiedSoulIds.length; i += 1) {
        const id = purifiedSoulIds[i];
        if (id) map[id] = true;
      }
    }
    return map;
  }, [purifiedSoulIds]);

  const selectedNode = useMemo(
    () => (selectedId ? nodes.find((n) => n.record.id === selectedId) ?? null : null),
    [nodes, selectedId],
  );
  const selectedEpitaph = useMemo(
    () => (selectedNode ? buildCemeteryEpitaphRecord(selectedNode.record) : null),
    [selectedNode],
  );

  const handlePhaseChange = useCallback((nextPhase: CeremonyPhase, progress: number) => {
    setPhase(nextPhase);
    setPhaseProgress(Number.isFinite(progress) ? progress : 0);
  }, []);

  const handleBurialBeat = useCallback(() => {
    if (!muted) {
      playGameSfx('ritual_chime');
    }
  }, [muted]);

  const runCeremony = useCallback(
    (ritualId: CeremonyRitualId) => {
      if (isCeremonyBusy) return;
      const actionKey = `${saveId}:${ritualId}:${ceremonyState.ceremonyCount}:${Math.floor(Date.now() / 600)}`;
      const baseState =
        ceremonyState.saveId === saveId
          ? ceremonyState
          : createDefaultCemeteryCeremonyState(saveId);
      const result = executeCemeteryCeremony({
        state: baseState,
        ritualId,
        currentGold: effectiveGold,
        currentSoulEssence: effectiveSoulEssence,
        currentGameDay,
        actionKey,
        processedActionKeys: processedKeysRef.current,
      });

      if (!result.ok) {
        setFeedbackOk(false);
        setFeedbackFa(result.messageFa);
        return;
      }

      processedKeysRef.current.add(actionKey);
      setCeremonyState(result.nextState);
      saveCemeteryCeremonyState(saveId, result.nextState);

      if (!onCeremonyExecuted) {
        // Standalone fallback update so counters always stay responsive
        if (result.goldSpent > 0) setLocalGoldOffset((v) => v - result.goldSpent);
        if (result.essenceGained > 0) setLocalEssenceOffset((v) => v + result.essenceGained);
        if (result.essenceSpent > 0) setLocalEssenceOffset((v) => v - result.essenceSpent);
      } else {
        onCeremonyExecuted({
          ritualId: result.ritualId,
          goldSpent: result.goldSpent,
          essenceGained: result.essenceGained,
          essenceSpent: result.essenceSpent,
          moraleBoostPct: result.moraleBoostPct,
          populationBonus: result.populationBonus,
          heroPowerBonus: result.heroPowerBonus,
          honoredSoulNameFa: result.honoredSoulNameFa,
          messageFa: result.messageFa,
        });
      }

      if (ritualId === 'peaceful_lantern' || ritualId === 'grand_heroic') {
        onHoldMemorialRitual?.();
      }

      setFeedbackOk(true);
      setFeedbackFa(result.messageFa);
      resetCeremonyTimelineInPlace(timelineRef.current);
      startCeremonyTimelineInPlace(timelineRef.current, ritualId, prefersReducedMotion);
      setPhase(timelineRef.current.phase);
      setPhaseProgress(timelineRef.current.overallProgress);
      if (!muted) {
        playGameSfx('ritual_chime');
      }
    },
    [
      isCeremonyBusy,
      saveId,
      ceremonyState,
      effectiveGold,
      effectiveSoulEssence,
      currentGameDay,
      onCeremonyExecuted,
      onHoldMemorialRitual,
      prefersReducedMotion,
      muted,
    ],
  );

  const handleBlessSelected = useCallback(() => {
    if (!selectedNode) return;
    const id = selectedNode.record.id;
    setBlessedIds((prev) => ({ ...prev, [id]: true }));
    onBlessSoul?.(id);
    if (!muted) playGameSfx('ritual_chime');
  }, [selectedNode, onBlessSoul, muted]);

  const totalMemorials = Math.max(deceasedRecords.length, ceremonyState.memorialCount);
  const grandSpec = CEREMONY_RITUAL_SPECS.grand_heroic;
  const reincSpec = CEREMONY_RITUAL_SPECS.soul_reincarnation;
  const canAffordGrand = effectiveGold >= grandSpec.goldCost;
  const canAffordReinc = effectiveSoulEssence >= reincSpec.essenceCost;

  const phaseLabelFa = getCeremonyPhaseLabelFa(phase);
  const barPct = Math.round(Math.min(1, Math.max(0, phaseProgress)) * 100);

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="آرامستان و تالار تناسخ"
      className="relative w-full h-full min-h-[420px] overflow-hidden select-none font-sans"
      style={{ backgroundColor: palette.skyHex }}
    >
      {/* Dedicated WebGL Canvas Container (dpr capped at 1.5 for mobile thermals) */}
      <div className="absolute inset-0">
        <Canvas
          shadows={!isSoftwareGl}
          dpr={isSoftwareGl ? 1 : [1, 1.5]}
          camera={{ position: [0, 6.4, 13.8], fov: 44, near: 0.2, far: 80 }}
          gl={{
            antialias: !isSoftwareGl,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.1,
          }}
        >
          <WebGLSceneLifecycleGuard sceneId="city_cemetery" />
          <CemeterySanctuaryScene
            nodes={nodes}
            selectedId={selectedId}
            blessedIds={blessedIds}
            purifiedIdsMap={purifiedIdsMap}
            isIranShahrActive={isIranShahrActive}
            palette={palette}
            prefersReducedMotion={prefersReducedMotion}
            isSoftwareGl={isSoftwareGl}
            timelineRef={timelineRef}
            onPhaseChange={handlePhaseChange}
            onBurialBeat={handleBurialBeat}
            onSelectHeadstone={setSelectedId}
            onClearSelection={() => setSelectedId(null)}
          />
        </Canvas>
      </div>

      {/* Minimal Top Bar — no backdrop-filter, safe-area padded, center unobstructed */}
      <div className="pointer-events-none fixed top-0 inset-x-0 z-10 flex items-start justify-between gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top,0px))]">
        <div className="pointer-events-auto min-w-0 flex flex-col gap-1.5">
          <div className="flex items-center gap-2 rounded-2xl border border-amber-400/35 bg-[#0a1222]/92 px-3 py-2 shadow-lg">
            <Flame
              className="w-4 h-4 shrink-0"
              style={{ color: palette.accentGoldHex }}
              aria-hidden="true"
            />
            <h2 className="text-xs sm:text-sm font-black text-amber-100 truncate">
              آرامستان و تالار تناسخ{cityName ? ` · ${cityName}` : ''}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
            <div className="inline-flex items-center gap-1 rounded-xl border border-amber-400/40 bg-[#0d172a]/92 px-2.5 py-1 text-amber-200 tabular-nums">
              <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              <span>جوهر روح: {effectiveSoulEssence.toLocaleString('fa-IR')}</span>
            </div>
            <div className="inline-flex items-center gap-1 rounded-xl border border-cyan-400/35 bg-[#0d172a]/92 px-2.5 py-1 text-cyan-100 tabular-nums">
              <span>یادمان‌ها: {totalMemorials.toLocaleString('fa-IR')}</span>
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
          <ModalQuickHelpButton helpKey="cemetery" popoverAlignClass="left-0 top-12" />
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن آرامستان"
            className="flex min-w-[44px] min-h-[44px] items-center justify-center rounded-xl border border-slate-600/70 bg-[#0d172a]/92 hover:bg-[#1a2947] active:scale-95 text-slate-100 shadow-lg transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* One-time lightweight Just-in-Time tip for Cemetery (saveId-scoped) */}
      <div className="pointer-events-none fixed top-[max(5.5rem,calc(env(safe-area-inset-top,0px)+4.75rem))] inset-x-0 z-10 flex justify-center px-3">
        <GuidanceJitTipBanner tipId="cemetery" saveId={saveId} />
      </div>

      {/* Optional compact epitaph card only when a stone is tapped */}
      {selectedNode && selectedEpitaph && (
        <div className="pointer-events-auto fixed left-3 right-3 sm:left-auto sm:right-4 bottom-[max(8.75rem,calc(env(safe-area-inset-bottom,0px)+8.5rem))] z-10 sm:w-80 rounded-2xl border border-cyan-400/35 bg-[#0b1324]/95 p-3 shadow-2xl">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-black text-white truncate">
                {selectedNode.record.nameFa}
              </div>
              <div className="text-[11px] text-cyan-200 truncate">
                {selectedEpitaph.occupationFa} · یادگار: {selectedEpitaph.relicNameFa}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              aria-label="بستن کارت سنگ‌مزار"
              className="flex min-w-[36px] min-h-[36px] items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[11px] text-amber-200 truncate">
              {selectedNode.record.causeFa}
            </span>
            <button
              type="button"
              onClick={handleBlessSelected}
              className="min-h-[40px] rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-95 px-3 text-[11px] font-black text-slate-950 cursor-pointer shrink-0"
            >
              {blessedIds[selectedNode.record.id] ? 'نثار شد ✓' : 'نثار نور'}
            </button>
          </div>
        </div>
      )}

      {/* Minimal Bottom Dock — live ceremony status + 3 clear 44px+ action buttons */}
      <div className="pointer-events-none fixed bottom-0 inset-x-0 z-10 flex justify-center px-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]">
        <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-slate-700/80 bg-[#0a1222]/94 p-2.5 shadow-2xl space-y-2">
          {/* Live phase status + progress bar */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
              <span
                className={`truncate ${
                  phase === 'ascension'
                    ? 'text-teal-200'
                    : phase === 'burial'
                      ? 'text-amber-200'
                      : phase === 'procession'
                        ? 'text-cyan-200'
                        : 'text-slate-200'
                }`}
              >
                {phaseLabelFa}
              </span>
              {isCeremonyBusy && (
                <span className="text-amber-300 tabular-nums shrink-0">
                  {barPct.toLocaleString('fa-IR')}٪
                </span>
              )}
            </div>
            {isCeremonyBusy && (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full transition-[width] duration-100"
                  style={{
                    width: `${barPct}%`,
                    backgroundColor:
                      phase === 'ascension' ? palette.accentPrimaryHex : palette.accentGoldHex,
                  }}
                />
              </div>
            )}
            {feedbackFa && !isCeremonyBusy && (
              <p
                role={feedbackOk ? 'status' : 'alert'}
                className={`text-[11px] font-semibold truncate ${
                  feedbackOk ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {feedbackFa}
              </p>
            )}
          </div>

          {/* 3 Clear RTL Touch Action Buttons (>= 44px height, no overflow-x) */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              disabled={isCeremonyBusy}
              onClick={() => runCeremony('peaceful_lantern')}
              className={`min-h-[48px] flex flex-col items-center justify-center rounded-xl px-1.5 py-1.5 text-[11px] font-black transition cursor-pointer ${
                isCeremonyBusy
                  ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  : 'bg-sky-500/20 hover:bg-sky-500/30 active:scale-95 border border-cyan-400/50 text-cyan-100'
              }`}
            >
              <span className="inline-flex items-center gap-1 leading-tight">
                <Flame className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>برگزاری تدفین</span>
              </span>
              <span className="text-[10px] font-bold text-cyan-200/85">رایگان</span>
            </button>

            <button
              type="button"
              disabled={isCeremonyBusy || !canAffordGrand}
              onClick={() => runCeremony('grand_heroic')}
              className={`min-h-[48px] flex flex-col items-center justify-center rounded-xl px-1.5 py-1.5 text-[11px] font-black transition ${
                isCeremonyBusy || !canAffordGrand
                  ? 'bg-slate-800/90 border border-slate-700/70 text-slate-500 cursor-not-allowed'
                  : 'bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 cursor-pointer'
              }`}
            >
              <span className="inline-flex items-center gap-1 leading-tight">
                <Crown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>آیین باشکوه</span>
              </span>
              <span
                className={`text-[10px] font-bold tabular-nums ${
                  isCeremonyBusy || !canAffordGrand ? 'text-slate-500' : 'text-slate-900/85'
                }`}
              >
                {grandSpec.goldCost.toLocaleString('fa-IR')} طلا
              </span>
            </button>

            <button
              type="button"
              disabled={isCeremonyBusy || !canAffordReinc}
              onClick={() => runCeremony('soul_reincarnation')}
              className={`min-h-[48px] flex flex-col items-center justify-center rounded-xl px-1.5 py-1.5 text-[11px] font-black transition ${
                isCeremonyBusy || !canAffordReinc
                  ? 'bg-slate-800/90 border border-slate-700/70 text-slate-500 cursor-not-allowed'
                  : 'bg-teal-500 hover:bg-teal-400 active:scale-95 text-slate-950 cursor-pointer'
              }`}
            >
              <span className="inline-flex items-center gap-1 leading-tight">
                <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>اجرای تناسخ</span>
              </span>
              <span
                className={`text-[10px] font-bold tabular-nums ${
                  isCeremonyBusy || !canAffordReinc ? 'text-slate-500' : 'text-slate-900/85'
                }`}
              >
                {reincSpec.essenceCost.toLocaleString('fa-IR')} جوهر
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CityCemetery3D;
