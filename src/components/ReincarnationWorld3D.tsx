import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { WebGLSceneLifecycleGuard } from './WebGLSceneLifecycleGuard';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { ArrowRight, RefreshCw, Sparkles, X } from 'lucide-react';
import type { DeceasedSoulRecord } from '../utils/creatureLifecycleEngine';
import {
  getReincarnationPaths,
  canReincarnateSoul,
  type ReincarnationPathId,
} from '../utils/reincarnationEngine';
import {
  evaluateSoulKarma,
  getCrossRaceRebirthOptions,
  resolveBridgeOfForgetfulnessCrossing,
  type BridgeMemoryChoice,
  type RebirthTargetRaceId,
} from '../utils/reincarnationKarmaAndBridgeEngine';

export interface ReincarnationWorld3DProps {
  purifiedSouls: readonly DeceasedSoulRecord[];
  rebornCount?: number;
  soulEssence: number;
  onReincarnateSoul: (recordId: string, pathId: ReincarnationPathId) => void;
  onClose: () => void;
}

interface SoulOrbNode {
  record: DeceasedSoulRecord;
  index: number;
  orbitRadius: number;
  baseAngle: number;
  baseY: number;
  orbitSpeed: number;
  bobPhase: number;
}

interface EtherealWispSlot {
  radius: number;
  angleOffset: number;
  speed: number;
  verticalSpeed: number;
  baseHeight: number;
  scaleBase: number;
  isGold: boolean;
}

const MAX_WISPS = 36;
const LOTUS_PLINTH_COUNT = 8;
const WHEEL_SPOKE_COUNT = 8;
const VORTEX_SURGE_DURATION_SEC = 2.2;

// Module-level scratch objects to guarantee strictly zero allocations inside useFrame
const _wispDummy = new THREE.Object3D();
const _wispColorGold = new THREE.Color('#fbbf24');
const _wispColorIndigo = new THREE.Color('#818cf8');
const _wispColorSurgeGold = new THREE.Color('#fef08a');
const _camTargetGoal = new THREE.Vector3(0, 2.1, 0);
const _defaultCamTarget = new THREE.Vector3(0, 2.1, 0);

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

function createAstralRiverTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const cx = size * 0.5;
    const cy = size * 0.5;

    const grad = ctx.createRadialGradient(cx, cy, 24, cx, cy, size * 0.5);
    grad.addColorStop(0, '#1e1b4b');
    grad.addColorStop(0.38, '#17153b');
    grad.addColorStop(0.72, '#0f1029');
    grad.addColorStop(1, '#070814');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Concentric cosmic ripples & golden-indigo samsara inlays
    const ringRadii = [80, 145, 215, 290, 365, 440];
    for (let i = 0; i < ringRadii.length; i += 1) {
      const r = ringRadii[i];
      ctx.strokeStyle =
        i % 2 === 0 ? 'rgba(251, 191, 36, 0.34)' : 'rgba(129, 140, 248, 0.32)';
      ctx.lineWidth = i % 2 === 0 ? 3 : 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 16 celestial radial mandala rays
    for (let s = 0; s < 16; s += 1) {
      const a = (s / 16) * Math.PI * 2;
      ctx.strokeStyle =
        s % 2 === 0 ? 'rgba(251, 191, 36, 0.22)' : 'rgba(99, 102, 241, 0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 82, cy + Math.sin(a) * 82);
      ctx.lineTo(cx + Math.cos(a) * 440, cy + Math.sin(a) * 440);
      ctx.stroke();
    }

    // Starlight astral river dust
    for (let i = 0; i < 600; i += 1) {
      const u = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1);
      const v = Math.abs((Math.sin(i * 78.233) * 43758.5453) % 1);
      ctx.fillStyle =
        i % 3 === 0 ? 'rgba(253, 224, 71, 0.18)' : 'rgba(165, 180, 252, 0.14)';
      ctx.fillRect(u * size, v * size, 2.5, 2.5);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Number.isFinite(maxAnisotropy) && maxAnisotropy > 0 ? maxAnisotropy : 1);
  return tex;
}

function computeSoulOrbNodes(purifiedSouls: readonly DeceasedSoulRecord[]): SoulOrbNode[] {
  const count = Math.min(purifiedSouls.length, 24);
  const nodes: SoulOrbNode[] = [];
  for (let i = 0; i < count; i += 1) {
    const ringIndex = Math.floor(i / 8);
    const countInRing = Math.min(8, count - ringIndex * 8);
    const slotInRing = i % 8;
    const baseAngle = (slotInRing / Math.max(1, countInRing)) * Math.PI * 2;
    const orbitRadius = 3.8 + ringIndex * 1.15;
    const baseY = 1.65 + (i % 3) * 0.45 + ringIndex * 0.25;
    nodes.push({
      record: purifiedSouls[i],
      index: i,
      orbitRadius,
      baseAngle,
      baseY,
      orbitSpeed: 0.24 - ringIndex * 0.04,
      bobPhase: i * 0.85,
    });
  }
  return nodes;
}

const AstralEnvironmentRig: React.FC = () => {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);

    const prevEnv = scene.environment;
    const prevBg = scene.background;
    const prevFog = scene.fog;

    scene.environment = envTarget.texture;
    scene.background = new THREE.Color('#070817');
    scene.fog = new THREE.FogExp2('#070817', 0.02);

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

interface ReincarnationSanctuarySceneProps {
  orbNodes: SoulOrbNode[];
  selectedSoulId: string | null;
  vortexTriggerCount: number;
  isSoftwareGl: boolean;
  onSelectOrb: (id: string) => void;
  onClearSelection: () => void;
}

const ReincarnationSanctuaryScene: React.FC<ReincarnationSanctuarySceneProps> = ({
  orbNodes,
  selectedSoulId,
  vortexTriggerCount,
  isSoftwareGl,
  onSelectOrb,
  onClearSelection,
}) => {
  const { gl } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const pointerDownRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const isUserInteractingRef = useRef(false);
  const cameraGlideActiveRef = useRef(false);

  const wheelOuterGroupRef = useRef<THREE.Group>(null);
  const wheelInnerRingRef = useRef<THREE.Mesh>(null);
  const wheelCoreCrystalRef = useRef<THREE.Mesh>(null);
  const sereneEmptyCrystalRef = useRef<THREE.Mesh>(null);
  const riverDiscRef = useRef<THREE.Mesh>(null);
  const wispsMeshRef = useRef<THREE.InstancedMesh>(null);

  const plinthGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const orbGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const orbCoreRefs = useRef<Array<THREE.Mesh | null>>([]);
  const orbRingRefs = useRef<Array<THREE.Mesh | null>>([]);

  const orbNodesRef = useRef<SoulOrbNode[]>(orbNodes);
  orbNodesRef.current = orbNodes;
  const selectedSoulIdRef = useRef<string | null>(selectedSoulId);
  selectedSoulIdRef.current = selectedSoulId;

  const surgeTimerRef = useRef<number>(0);
  const prevTriggerCountRef = useRef<number>(vortexTriggerCount);
  const wasSurgingRef = useRef<boolean>(false);

  useEffect(() => {
    if (vortexTriggerCount > prevTriggerCountRef.current) {
      prevTriggerCountRef.current = vortexTriggerCount;
      surgeTimerRef.current = VORTEX_SURGE_DURATION_SEC;
    }
  }, [vortexTriggerCount]);

  useEffect(() => {
    _camTargetGoal.copy(_defaultCamTarget);
    cameraGlideActiveRef.current = true;
  }, [selectedSoulId]);

  const astralRiverTex = useMemo(() => {
    const maxAniso = gl.capabilities.getMaxAnisotropy();
    return createAstralRiverTexture(maxAniso);
  }, [gl]);

  useEffect(() => {
    return () => {
      astralRiverTex.dispose();
    };
  }, [astralRiverTex]);

  const sharedGeos = useMemo(() => {
    return {
      wispGeo: new THREE.OctahedronGeometry(0.11, 0),
      spokeGeo: new THREE.CylinderGeometry(0.06, 0.06, 4.9, 10),
      spokeRuneNodeGeo: new THREE.OctahedronGeometry(0.18, 0),
      plinthBaseGeo: new THREE.CylinderGeometry(0.68, 0.88, 0.42, 6),
      plinthCapGeo: new THREE.CylinderGeometry(0.78, 0.62, 0.2, 6),
      lotusPetalGeo: new THREE.ConeGeometry(0.24, 0.46, 5),
      lotusFlameGeo: new THREE.OctahedronGeometry(0.17, 0),
      orbCoreGeo: new THREE.SphereGeometry(0.26, 20, 20),
      orbAuraGeo: new THREE.SphereGeometry(0.42, 16, 16),
      orbHaloGeo: new THREE.TorusGeometry(0.38, 0.025, 8, 28),
      orbHitGeo: new THREE.SphereGeometry(0.68, 12, 12),
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(sharedGeos).forEach((g) => g.dispose());
    };
  }, [sharedGeos]);

  // 36 rising ethereal soul wisps
  const wispSlots = useMemo<EtherealWispSlot[]>(() => {
    const slots: EtherealWispSlot[] = [];
    for (let i = 0; i < MAX_WISPS; i += 1) {
      slots.push({
        radius: 0.9 + (i % 9) * 0.48,
        angleOffset: (i / MAX_WISPS) * Math.PI * 2,
        speed: 0.65 + (i % 5) * 0.16,
        verticalSpeed: 0.42 + (i % 4) * 0.14,
        baseHeight: (i / MAX_WISPS) * 5.8,
        scaleBase: 0.72 + (i % 3) * 0.24,
        isGold: i % 2 === 0,
      });
    }
    return slots;
  }, []);

  useEffect(() => {
    const mesh = wispsMeshRef.current;
    if (!mesh) return;
    for (let i = 0; i < MAX_WISPS; i += 1) {
      const slot = wispSlots[i];
      const x = Math.cos(slot.angleOffset) * slot.radius;
      const z = Math.sin(slot.angleOffset) * slot.radius;
      _wispDummy.position.set(x, slot.baseHeight, z);
      _wispDummy.scale.setScalar(slot.scaleBase);
      _wispDummy.updateMatrix();
      mesh.setMatrixAt(i, _wispDummy.matrix);
      mesh.setColorAt(i, slot.isGold ? _wispColorGold : _wispColorIndigo);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [wispSlots]);

  // Floating lotus stone plinths surrounding the astral river
  const lotusPlinths = useMemo(() => {
    const list: Array<{ x: number; y: number; z: number; angle: number; phase: number }> = [];
    const radius = 6.9;
    for (let i = 0; i < LOTUS_PLINTH_COUNT; i += 1) {
      const angle = (i / LOTUS_PLINTH_COUNT) * Math.PI * 2;
      list.push({
        x: Math.cos(angle) * radius,
        y: 0.48 + (i % 2) * 0.22,
        z: Math.sin(angle) * radius,
        angle,
        phase: i * 0.9,
      });
    }
    return list;
  }, []);

  // Wheel spokes angles
  const wheelSpokes = useMemo(() => {
    const list: number[] = [];
    for (let i = 0; i < WHEEL_SPOKE_COUNT; i += 1) {
      list.push((i / WHEEL_SPOKE_COUNT) * Math.PI);
    }
    return list;
  }, []);

  // Strictly zero-allocation useFrame
  useFrame((state, rawDelta) => {
    const dt = rawDelta < 0.05 ? rawDelta : 0.05;
    const t = state.clock.elapsedTime;

    // 2.2-second golden vortex surge timer
    const isSurging = surgeTimerRef.current > 0;
    let surgeProgress = 0;
    let surgeEnvelope = 0;
    if (isSurging) {
      surgeTimerRef.current = Math.max(0, surgeTimerRef.current - dt);
      surgeProgress = 1 - surgeTimerRef.current / VORTEX_SURGE_DURATION_SEC;
      surgeEnvelope = Math.sin(surgeProgress * Math.PI);
    }

    // Damped camera target
    const controls = controlsRef.current;
    if (controls && cameraGlideActiveRef.current && !isUserInteractingRef.current) {
      controls.target.x = THREE.MathUtils.damp(controls.target.x, _camTargetGoal.x, 5.5, dt);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, _camTargetGoal.y, 5.5, dt);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, _camTargetGoal.z, 5.5, dt);
      const dx = controls.target.x - _camTargetGoal.x;
      const dy = controls.target.y - _camTargetGoal.y;
      const dz = controls.target.z - _camTargetGoal.z;
      if (dx * dx + dy * dy + dz * dz < 0.0004) {
        controls.target.copy(_camTargetGoal);
        cameraGlideActiveRef.current = false;
      }
      controls.update();
    }

    // 1. Wheel of Samsara rotation
    if (wheelOuterGroupRef.current) {
      wheelOuterGroupRef.current.rotation.z += dt * (0.28 + surgeEnvelope * 2.4);
      wheelOuterGroupRef.current.position.y = 3.25 + Math.sin(t * 1.1) * 0.12;
    }
    if (wheelInnerRingRef.current) {
      wheelInnerRingRef.current.rotation.z -= dt * (0.52 + surgeEnvelope * 3.1);
      wheelInnerRingRef.current.rotation.y = Math.sin(t * 0.8) * 0.24;
    }
    if (wheelCoreCrystalRef.current) {
      wheelCoreCrystalRef.current.rotation.y += dt * (0.9 + surgeEnvelope * 3.5);
      wheelCoreCrystalRef.current.rotation.x = Math.sin(t * 1.4) * 0.35;
      const coreScale = 1 + surgeEnvelope * 0.45 + Math.sin(t * 2.2) * 0.06;
      wheelCoreCrystalRef.current.scale.setScalar(coreScale);
    }
    if (sereneEmptyCrystalRef.current) {
      sereneEmptyCrystalRef.current.position.y = 1.45 + Math.sin(t * 1.6) * 0.14;
      sereneEmptyCrystalRef.current.rotation.y = t * 0.75;
    }

    // 2. Astral river gentle rotation
    if (riverDiscRef.current) {
      riverDiscRef.current.rotation.y = t * 0.05;
    }

    // 3. Floating lotus stone plinths bobbing
    for (let i = 0; i < lotusPlinths.length; i += 1) {
      const plinth = plinthGroupRefs.current[i];
      if (!plinth) continue;
      const meta = lotusPlinths[i];
      plinth.position.y = meta.y + Math.sin(t * 1.3 + meta.phase) * 0.14;
    }

    // 4. Orbiting golden soul orbs
    const currentOrbs = orbNodesRef.current;
    const currentSelected = selectedSoulIdRef.current;
    for (let i = 0; i < currentOrbs.length; i += 1) {
      const node = currentOrbs[i];
      const group = orbGroupRefs.current[i];
      if (!group) continue;

      const isSelected = node.record.id === currentSelected;
      const angle = node.baseAngle + t * node.orbitSpeed;
      const r = node.orbitRadius * (1 - surgeEnvelope * 0.18);
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      const y =
        node.baseY +
        Math.sin(t * 1.8 + node.bobPhase) * 0.22 +
        (isSelected ? 0.22 : 0) +
        surgeEnvelope * 0.3;

      group.position.set(x, y, z);

      const targetScale = isSelected ? 1.32 : 1.0;
      const nextScale = THREE.MathUtils.damp(group.scale.x, targetScale, 8.5, dt);
      group.scale.setScalar(nextScale);

      if (isSelected) {
        _camTargetGoal.set(x * 0.38, Math.max(1.4, y * 0.7), z * 0.38);
      }

      const core = orbCoreRefs.current[i];
      if (core) {
        core.rotation.y = t * 1.5 + i;
      }

      const ring = orbRingRefs.current[i];
      if (ring) {
        ring.rotation.z = t * (isSelected ? 2.4 : 1.1) + i;
        ring.rotation.x = Math.PI * 0.35 + Math.sin(t * 1.4 + i) * 0.25;
      }
    }

    // 5. Single InstancedMesh (max 36 rising ethereal soul wisps) with 2.2-second golden vortex surge
    const wispMesh = wispsMeshRef.current;
    if (wispMesh) {
      for (let i = 0; i < MAX_WISPS; i += 1) {
        const slot = wispSlots[i];
        const spiralAngle =
          slot.angleOffset + t * (slot.speed + surgeEnvelope * 3.8) + surgeProgress * 4.2;
        const vortexTighten = 1 - surgeEnvelope * 0.42;
        const r = slot.radius * vortexTighten;

        const rawHeight =
          (slot.baseHeight + t * (slot.verticalSpeed + surgeEnvelope * 2.6)) % 6.2;
        const wx = Math.cos(spiralAngle) * r;
        const wy = 0.25 + rawHeight;
        const wz = Math.sin(spiralAngle) * r * 0.65;

        const pulse =
          slot.scaleBase *
          (0.84 + Math.sin(t * 2.6 + i) * 0.2 + surgeEnvelope * 0.85);

        _wispDummy.position.set(wx, wy, wz);
        _wispDummy.rotation.set(t * 0.8, spiralAngle, t * (0.7 + surgeEnvelope * 2.5));
        _wispDummy.scale.setScalar(pulse);
        _wispDummy.updateMatrix();
        wispMesh.setMatrixAt(i, _wispDummy.matrix);

        if (isSurging) {
          wispMesh.setColorAt(i, i % 2 === 0 ? _wispColorSurgeGold : _wispColorGold);
        } else if (wasSurgingRef.current) {
          wispMesh.setColorAt(i, slot.isGold ? _wispColorGold : _wispColorIndigo);
        }
      }
      wispMesh.instanceMatrix.needsUpdate = true;
      if ((isSurging || wasSurgingRef.current) && wispMesh.instanceColor) {
        wispMesh.instanceColor.needsUpdate = true;
      }
      wasSurgingRef.current = isSurging;
    }
  });

  const handlePointerDown = useCallback((e: ThreeEvent<PointerEvent>) => {
    pointerDownRef.current.x = e.clientX;
    pointerDownRef.current.y = e.clientY;
  }, []);

  const handleOrbTap = useCallback(
    (recordId: string, e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      const dx = e.clientX - pointerDownRef.current.x;
      const dy = e.clientY - pointerDownRef.current.y;
      if (dx * dx + dy * dy > 100) return;
      onSelectOrb(recordId);
    },
    [onSelectOrb],
  );

  const handleBackgroundTap = useCallback(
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
      <AstralEnvironmentRig />

      {/* Mobile Touch Orbit Controls with Clamped Polar Angle & Zoom Limits */}
      <OrbitControls
        ref={controlsRef}
        makeDefault
        target={[0, 2.1, 0]}
        enableDamping={!isSoftwareGl}
        dampingFactor={0.06}
        enablePan
        screenSpacePanning={false}
        panSpeed={0.6}
        rotateSpeed={0.72}
        enableZoom
        minDistance={5.5}
        maxDistance={18.5}
        minPolarAngle={0.25}
        maxPolarAngle={Math.PI * 0.47}
        onStart={() => {
          isUserInteractingRef.current = true;
          cameraGlideActiveRef.current = false;
        }}
        onEnd={() => {
          isUserInteractingRef.current = false;
        }}
      />

      {/* Cosmic Golden-Indigo Lighting Rig */}
      <hemisphereLight args={['#a5b4fc', '#0f172a', 0.72]} />
      <directionalLight
        position={[8, 14, 10]}
        intensity={1.25}
        color="#fde68a"
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-11}
        shadow-camera-right={11}
        shadow-camera-top={11}
        shadow-camera-bottom={-11}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[-9, 8, -8]} intensity={0.62} color="#818cf8" />
      <pointLight position={[0, 3.2, 0]} color="#fbbf24" intensity={18} distance={16} decay={1.7} />

      {/* Single Lightweight InstancedMesh (max 36 rising ethereal soul wisps) */}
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

      {/* Calm Reflective Astral River Platform */}
      <group>
        {/* Stepped dark cosmic foundation */}
        <mesh position={[0, -0.34, 0]} receiveShadow={!isSoftwareGl}>
          <cylinderGeometry args={[9.4, 10.2, 0.5, 48]} />
          <meshStandardMaterial color="#0b0d20" roughness={0.88} metalness={0.22} />
        </mesh>

        {/* Reflective astral river surface */}
        <mesh
          ref={riverDiscRef}
          position={[0, -0.04, 0]}
          receiveShadow={!isSoftwareGl}
          onPointerDown={handlePointerDown}
          onClick={handleBackgroundTap}
        >
          <cylinderGeometry args={[8.8, 8.95, 0.12, 48]} />
          <meshStandardMaterial
            map={astralRiverTex}
            roughness={0.22}
            metalness={0.68}
          />
        </mesh>

        {/* Golden sanctuary rim ring */}
        <mesh position={[0, 0.04, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
          <torusGeometry args={[8.82, 0.08, 12, 64]} />
          <meshStandardMaterial
            color="#fbbf24"
            emissive="#d97706"
            emissiveIntensity={0.65}
            roughness={0.28}
            metalness={0.86}
          />
        </mesh>
      </group>

      {/* Giant Slowly Rotating Golden-Indigo Wheel of Samsara */}
      <group ref={wheelOuterGroupRef} position={[0, 3.25, 0]}>
        {/* Outer golden Dharma rim */}
        <mesh castShadow={!isSoftwareGl}>
          <torusGeometry args={[2.55, 0.14, 16, 64]} />
          <meshStandardMaterial
            color="#fbbf24"
            emissive="#d97706"
            emissiveIntensity={0.85}
            roughness={0.22}
            metalness={0.9}
          />
        </mesh>

        {/* Secondary indigo astral ring */}
        <mesh>
          <torusGeometry args={[2.18, 0.075, 14, 56]} />
          <meshStandardMaterial
            color="#818cf8"
            emissive="#4f46e5"
            emissiveIntensity={1.1}
            roughness={0.26}
            metalness={0.78}
          />
        </mesh>

        {/* Counter-rotating inner rune ring */}
        <mesh ref={wheelInnerRingRef}>
          <torusGeometry args={[1.42, 0.08, 14, 48]} />
          <meshStandardMaterial
            color="#fde047"
            emissive="#f59e0b"
            emissiveIntensity={1.2}
            roughness={0.2}
            metalness={0.88}
          />
        </mesh>

        {/* 8 Rune Spokes + Outer Crown Gems */}
        {wheelSpokes.map((angle, idx) => (
          <group key={`spoke_${idx}`} rotation={[0, 0, angle]}>
            <mesh geometry={sharedGeos.spokeGeo}>
              <meshStandardMaterial
                color="#f59e0b"
                emissive="#b45309"
                emissiveIntensity={0.6}
                roughness={0.3}
                metalness={0.85}
              />
            </mesh>
            <mesh geometry={sharedGeos.spokeRuneNodeGeo} position={[0, 2.55, 0]}>
              <meshStandardMaterial
                color="#e0e7ff"
                emissive="#6366f1"
                emissiveIntensity={1.4}
                roughness={0.18}
                metalness={0.5}
              />
            </mesh>
            <mesh geometry={sharedGeos.spokeRuneNodeGeo} position={[0, -2.55, 0]}>
              <meshStandardMaterial
                color="#e0e7ff"
                emissive="#6366f1"
                emissiveIntensity={1.4}
                roughness={0.18}
                metalness={0.5}
              />
            </mesh>
          </group>
        ))}

        {/* Wheel hub core crystal */}
        <mesh ref={wheelCoreCrystalRef}>
          <octahedronGeometry args={[0.52, 0]} />
          <meshStandardMaterial
            color="#fef08a"
            emissive="#f59e0b"
            emissiveIntensity={1.9}
            roughness={0.15}
            metalness={0.45}
          />
        </mesh>
      </group>

      {/* Serene Glowing Center Crystal when purifiedSouls is empty */}
      {orbNodes.length === 0 && (
        <group position={[0, 0, 0]}>
          <mesh ref={sereneEmptyCrystalRef} position={[0, 1.45, 0]}>
            <octahedronGeometry args={[0.46, 0]} />
            <meshStandardMaterial
              color="#c7d2fe"
              emissive="#6366f1"
              emissiveIntensity={1.8}
              roughness={0.14}
              metalness={0.38}
            />
          </mesh>
          <mesh position={[0, 0.06, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
            <ringGeometry args={[0.95, 1.25, 32]} />
            <meshBasicMaterial
              color="#818cf8"
              transparent
              opacity={0.55}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}

      {/* Surrounding Floating Lotus Stone Plinths */}
      <group>
        {lotusPlinths.map((plinth, idx) => (
          <group
            key={`lotus_plinth_${idx}`}
            ref={(el) => {
              plinthGroupRefs.current[idx] = el;
            }}
            position={[plinth.x, plinth.y, plinth.z]}
            rotation={[0, -plinth.angle, 0]}
          >
            <mesh geometry={sharedGeos.plinthBaseGeo} castShadow={!isSoftwareGl}>
              <meshStandardMaterial color="#1e1b4b" roughness={0.82} metalness={0.24} />
            </mesh>
            <mesh geometry={sharedGeos.plinthCapGeo} position={[0, 0.3, 0]}>
              <meshStandardMaterial color="#312e81" roughness={0.68} metalness={0.36} />
            </mesh>
            {/* Stylized Lotus Crown Petals */}
            {[0, 1, 2, 3, 4, 5].map((pIdx) => {
              const pAngle = (pIdx / 6) * Math.PI * 2;
              return (
                <mesh
                  key={`petal_${pIdx}`}
                  geometry={sharedGeos.lotusPetalGeo}
                  position={[
                    Math.cos(pAngle) * 0.38,
                    0.52,
                    Math.sin(pAngle) * 0.38,
                  ]}
                  rotation={[0.35, -pAngle, 0]}
                >
                  <meshStandardMaterial
                    color="#fbbf24"
                    emissive="#b45309"
                    emissiveIntensity={0.55}
                    roughness={0.32}
                    metalness={0.75}
                  />
                </mesh>
              );
            })}
            <mesh geometry={sharedGeos.lotusFlameGeo} position={[0, 0.72, 0]}>
              <meshStandardMaterial
                color="#fde047"
                emissive="#f59e0b"
                emissiveIntensity={1.65}
                roughness={0.18}
                metalness={0.3}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Interactive Glowing Golden Soul Orbs Orbiting the Wheel */}
      <group>
        {orbNodes.map((node, idx) => {
          const isSelected = node.record.id === selectedSoulId;
          return (
            <group
              key={node.record.id}
              ref={(el) => {
                orbGroupRefs.current[idx] = el;
              }}
              position={[
                Math.cos(node.baseAngle) * node.orbitRadius,
                node.baseY,
                Math.sin(node.baseAngle) * node.orbitRadius,
              ]}
            >
              {/* Luminous golden soul core */}
              <mesh
                ref={(el) => {
                  orbCoreRefs.current[idx] = el;
                }}
                geometry={sharedGeos.orbCoreGeo}
              >
                <meshStandardMaterial
                  color={isSelected ? '#fef08a' : '#fbbf24'}
                  emissive={isSelected ? '#f59e0b' : '#d97706'}
                  emissiveIntensity={isSelected ? 2.6 : 1.75}
                  roughness={0.15}
                  metalness={0.35}
                />
              </mesh>

              {/* Soft outer ethereal aura */}
              <mesh geometry={sharedGeos.orbAuraGeo}>
                <meshBasicMaterial
                  color={isSelected ? '#fde047' : '#fbbf24'}
                  transparent
                  opacity={isSelected ? 0.38 : 0.22}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                />
              </mesh>

              {/* Orbiting halo ring around soul orb */}
              <mesh
                ref={(el) => {
                  orbRingRefs.current[idx] = el;
                }}
                geometry={sharedGeos.orbHaloGeo}
              >
                <meshStandardMaterial
                  color={isSelected ? '#a5b4fc' : '#fcd34d'}
                  emissive={isSelected ? '#6366f1' : '#f59e0b'}
                  emissiveIntensity={1.4}
                  roughness={0.22}
                  metalness={0.8}
                />
              </mesh>

              {/* Generous invisible hit sphere for mobile touch selection */}
              <mesh
                geometry={sharedGeos.orbHitGeo}
                onPointerDown={handlePointerDown}
                onClick={(e) => handleOrbTap(node.record.id, e)}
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

export const ReincarnationWorld3D: React.FC<ReincarnationWorld3DProps> = ({
  purifiedSouls,
  rebornCount = 0,
  soulEssence,
  onReincarnateSoul,
  onClose,
}) => {
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const paths = useMemo(() => getReincarnationPaths(), []);
  const crossRaceOptions = useMemo(() => getCrossRaceRebirthOptions(), []);
  const orbNodes = useMemo(() => computeSoulOrbNodes(purifiedSouls), [purifiedSouls]);

  const [selectedSoulId, setSelectedSoulId] = useState<string | null>(() =>
    purifiedSouls.length > 0 ? purifiedSouls[0].id : null,
  );
  const [selectedPathId, setSelectedPathId] = useState<ReincarnationPathId>('mortal_prodigy');
  const [bridgeChoice, setBridgeChoice] = useState<BridgeMemoryChoice>('full_forgetfulness');
  const [targetRaceId, setTargetRaceId] = useState<RebirthTargetRaceId>('humanoid');
  const [architectIntervened, setArchitectIntervened] = useState<boolean>(false);
  const [vortexTriggerCount, setVortexTriggerCount] = useState<number>(0);

  useEffect(() => {
    if (purifiedSouls.length === 0) {
      setSelectedSoulId(null);
      return;
    }
    if (!selectedSoulId || !purifiedSouls.some((s) => s.id === selectedSoulId)) {
      setSelectedSoulId(purifiedSouls[0].id);
    }
  }, [purifiedSouls, selectedSoulId]);

  const selectedSoul = useMemo(
    () => purifiedSouls.find((s) => s.id === selectedSoulId) ?? null,
    [purifiedSouls, selectedSoulId],
  );

  const selectedKarmaVerdict = useMemo(() => {
    if (!selectedSoul) return null;
    const skill = Number.isFinite(selectedSoul.inheritedSkillPct)
      ? selectedSoul.inheritedSkillPct
      : 0;
    const age = Number.isFinite(selectedSoul.ageYears) ? selectedSoul.ageYears : 30;
    const braveryDeeds =
      selectedSoul.cause === 'combat' ? 2 + (age % 2) : Math.max(0, Math.floor(skill / 14));
    const civicServiceDeeds = Math.max(0, Math.floor(skill / 10));
    const betrayalCount =
      skill <= 5 || (selectedSoul.cause === 'starvation' && age < 35) ? 2 : 0;
    return evaluateSoulKarma({
      braveryDeeds,
      civicServiceDeeds,
      betrayalCount,
      ageAtDeath: age,
    });
  }, [selectedSoul]);

  const bridgeCrossingOutcome = useMemo(() => {
    if (!selectedKarmaVerdict) return null;
    return resolveBridgeOfForgetfulnessCrossing({
      verdict: selectedKarmaVerdict,
      choice: bridgeChoice,
      targetRace: targetRaceId,
      architectIntervened,
    });
  }, [selectedKarmaVerdict, bridgeChoice, targetRaceId, architectIntervened]);

  const safeSoulEssence = Number.isFinite(soulEssence)
    ? Math.max(0, Math.floor(soulEssence))
    : 0;
  const safeRebornCount = Number.isFinite(rebornCount)
    ? Math.max(0, Math.floor(rebornCount))
    : 0;

  const canAffordSelectedPath = useMemo(
    () => canReincarnateSoul(safeSoulEssence, selectedPathId),
    [safeSoulEssence, selectedPathId],
  );

  const handleSelectOrb = useCallback((id: string) => {
    setSelectedSoulId(id);
  }, []);

  const handleClearSelection = useCallback(() => {
    setSelectedSoulId(null);
  }, []);

  const handleTriggerReincarnation = useCallback(() => {
    if (!selectedSoul || !canAffordSelectedPath) return;
    setVortexTriggerCount((prev) => prev + 1);
    onReincarnateSoul(selectedSoul.id, selectedPathId);
  }, [selectedSoul, canAffordSelectedPath, onReincarnateSoul, selectedPathId]);

  return (
    <div
      dir="rtl"
      className="relative w-full h-full min-h-[480px] bg-[#070817] text-slate-100 overflow-hidden select-none font-sans"
    >
      {/* Dedicated WebGL Canvas Container */}
      <div className="absolute inset-0">
        <Canvas
          shadows={!isSoftwareGl}
          dpr={isSoftwareGl ? 1 : [1, 2]}
          camera={{ position: [0, 5.4, 11.2], fov: 46, near: 0.2, far: 90 }}
          gl={{
            antialias: !isSoftwareGl,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.14,
          }}
        >
          <WebGLSceneLifecycleGuard sceneId="reincarnation_world" />
          <ReincarnationSanctuaryScene
            orbNodes={orbNodes}
            selectedSoulId={selectedSoulId}
            vortexTriggerCount={vortexTriggerCount}
            isSoftwareGl={isSoftwareGl}
            onSelectOrb={handleSelectOrb}
            onClearSelection={handleClearSelection}
          />
        </Canvas>
      </div>

      {/* Top RTL HUD Bar: Top-Right Title Badge + Soul Essence Pill + Reborn Count Badge; Top-Left Return Button */}
      <div className="pointer-events-none absolute top-0 inset-x-0 z-10 flex items-start justify-between p-3 sm:p-4 gap-3">
        {/* Top-Right Cluster (first child in RTL flex row) */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <div className="flex flex-col gap-0.5 rounded-2xl bg-[#0e1129]/95 border border-amber-400/35 px-4 py-2 shadow-xl">
            <div className="flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-amber-400 shrink-0" />
              <h2 className="text-sm sm:text-base font-bold text-amber-200 tracking-tight">
                دنیای تناسخ
              </h2>
            </div>
            <span className="text-[11px] text-indigo-200/85">
              ارواح تطهیرشده آماده باززایی:{' '}
              <strong className="text-amber-300 font-semibold">
                {purifiedSouls.length.toLocaleString('fa-IR')}
              </strong>
            </span>
          </div>

          {/* «جوهر روح: X» Pill */}
          <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#141838]/95 border border-amber-400/40 px-3 py-2 text-xs sm:text-sm font-bold text-amber-200 shadow-lg">
            <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>جوهر روح: {safeSoulEssence.toLocaleString('fa-IR')}</span>
          </div>

          {/* Reborn Count Badge */}
          <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#141838]/95 border border-indigo-400/40 px-3 py-2 text-xs sm:text-sm font-semibold text-indigo-200 shadow-lg">
            <span>باززادگان: {safeRebornCount.toLocaleString('fa-IR')}</span>
          </div>
        </div>

        {/* Top-Left Return Button */}
        <button
          type="button"
          onClick={onClose}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-xl bg-[#121633]/95 hover:bg-[#1c224d] active:scale-95 border border-slate-600/60 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-100 shadow-lg transition"
        >
          <span>بازگشت</span>
          <ArrowRight className="w-4 h-4 text-amber-300 rotate-180" />
        </button>
      </div>

      {/* Bottom RTL Interactive Area */}
      <div className="pointer-events-none absolute bottom-2 sm:bottom-4 inset-x-0 z-10 flex flex-col items-center gap-2 px-3">
        {purifiedSouls.length === 0 ? (
          <div className="pointer-events-auto max-w-md rounded-2xl bg-[#0e1129]/95 border border-indigo-400/35 px-4 py-3 text-center shadow-2xl">
            <p className="text-xs sm:text-sm font-semibold text-indigo-100">
              بلور مرکزی چرخه سامسارا در آرامش کیهانی می‌درخشد.
            </p>
            <p className="text-[11px] sm:text-xs text-slate-300 mt-1">
              ابتدا در «آرامستان شهر» ارواح نیاکان را تطهیر یا یادبود برگزار کنید تا گوی‌های روح برای تناسخ پدیدار شوند.
            </p>
          </div>
        ) : selectedSoul ? (
          <div className="pointer-events-auto w-full max-w-lg rounded-2xl bg-[#0c1026]/95 border border-amber-400/40 p-3 sm:p-3.5 shadow-2xl">
            <div className="flex items-start justify-between gap-2 mb-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                  <h3 className="text-sm sm:text-base font-bold text-white">
                    {selectedSoul.nameFa}
                  </h3>
                  <span className="text-xs font-semibold text-emerald-300">
                    میراث مهارت: +{selectedSoul.inheritedSkillPct.toLocaleString('fa-IR')}٪
                  </span>
                </div>
                <p className="text-[11px] text-indigo-200/80 mt-0.5">
                  مسیر باززایی در چرخ سامسارا را انتخاب کنید
                </p>
              </div>
              <button
                type="button"
                onClick={handleClearSelection}
                aria-label="بستن کارت روح"
                className="rounded-lg p-1 text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 1. Karma Verdict Pill + Conditional Architect Intervention Toggle */}
            {selectedKarmaVerdict && (
              <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl bg-[#13183a] border border-indigo-400/30 px-2.5 py-1.5 mb-2">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span
                    className={`font-bold ${
                      selectedKarmaVerdict.alignment === 'radiant_virtue'
                        ? 'text-emerald-300'
                        : selectedKarmaVerdict.alignment === 'shadow_debt'
                          ? 'text-rose-300'
                          : 'text-amber-200'
                    }`}
                  >
                    {selectedKarmaVerdict.verdictLabelFa}
                  </span>
                  <span className="rounded-md bg-slate-900/90 border border-slate-700 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                    کارما: {selectedKarmaVerdict.karmaScore.toLocaleString('fa-IR')}
                  </span>
                </div>

                {selectedKarmaVerdict.needsArchitectIntervention && (
                  <button
                    type="button"
                    onClick={() => setArchitectIntervened((prev) => !prev)}
                    className={`rounded-lg px-2 py-1 text-[11px] font-bold border transition ${
                      architectIntervened
                        ? 'bg-amber-400 text-slate-950 border-amber-300 shadow'
                        : 'bg-amber-500/20 text-amber-200 border-amber-400/60 hover:bg-amber-500/30'
                    }`}
                  >
                    ✨ مداخله معمار (نجات روح)
                  </button>
                )}
              </div>
            )}

            {/* 2. Bridge of Forgetfulness Selector («پل فراموشی») */}
            <div className="mb-2">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-indigo-200">پل فراموشی:</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setBridgeChoice('full_forgetfulness')}
                  className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold text-center transition ${
                    bridgeChoice === 'full_forgetfulness'
                      ? 'bg-[#1b2250] border-amber-400 text-amber-200'
                      : 'bg-[#111530] border-slate-700/70 text-slate-300 hover:border-indigo-400/50'
                  }`}
                >
                  🌊 فراموشی کامل (رشد خالص +۲۰٪)
                </button>
                <button
                  type="button"
                  onClick={() => setBridgeChoice('retain_memory')}
                  className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold text-center transition ${
                    bridgeChoice === 'retain_memory'
                      ? 'bg-[#1b2250] border-amber-400 text-amber-200'
                      : 'bg-[#111530] border-slate-700/70 text-slate-300 hover:border-indigo-400/50'
                  }`}
                >
                  🔥 حفظ خاطره (انتقال ۳۵٪ مهارت)
                </button>
              </div>
            </div>

            {/* 3. Cross-Race Rebirth Strip («تناسخ میان‌نژادی») */}
            <div className="mb-2">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <span className="text-[11px] font-semibold text-indigo-200 shrink-0">
                  تناسخ میان‌نژادی:
                </span>
                {crossRaceOptions.map((race) => {
                  const active = race.id === targetRaceId;
                  return (
                    <button
                      key={race.id}
                      type="button"
                      onClick={() => setTargetRaceId(race.id)}
                      className={`shrink-0 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                        active
                          ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                          : 'bg-[#121633] border-slate-700/70 text-slate-300 hover:border-indigo-400/50'
                      }`}
                    >
                      {race.labelFa}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3 Reincarnation Path Selection Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 mb-2">
              {paths.map((path) => {
                const isActive = path.id === selectedPathId;
                const affordable = canReincarnateSoul(safeSoulEssence, path.id);
                return (
                  <button
                    key={path.id}
                    type="button"
                    onClick={() => setSelectedPathId(path.id)}
                    className={`flex flex-col items-start rounded-xl border p-2 text-right transition ${
                      isActive
                        ? 'bg-[#1a1f47] border-amber-400 shadow-md'
                        : 'bg-[#121633] border-slate-700/70 hover:border-indigo-400/60'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full gap-1">
                      <span className="text-xs font-bold text-amber-100 truncate">
                        {path.titleFa}
                      </span>
                      <span
                        className={`text-[11px] font-bold whitespace-nowrap shrink-0 ${
                          affordable ? 'text-amber-300' : 'text-rose-300'
                        }`}
                      >
                        {path.essenceCost.toLocaleString('fa-IR')} جوهر
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-300 mt-0.5 line-clamp-1 leading-relaxed">
                      {path.shortDescFa}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Crisp 1-line Bridge Crossing Outcome Preview right above the confirmation button */}
            {bridgeCrossingOutcome && (
              <div className="rounded-lg bg-[#111633] border border-amber-400/25 px-2.5 py-1 mb-2 text-[11px] text-amber-100 truncate">
                <strong className="text-amber-300">{bridgeCrossingOutcome.titleFa}</strong>
                {' — '}
                <span>{bridgeCrossingOutcome.statBonusLabelFa}</span>
              </div>
            )}

            {/* Action Bar with «آغاز تناسخ» Button */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs text-slate-300">
                {purifiedSouls.length > 1 && (
                  <span>
                    روح{' '}
                    {(
                      purifiedSouls.findIndex((s) => s.id === selectedSoul.id) + 1
                    ).toLocaleString('fa-IR')}{' '}
                    از {purifiedSouls.length.toLocaleString('fa-IR')}
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={!canAffordSelectedPath}
                onClick={handleTriggerReincarnation}
                className={`inline-flex items-center gap-2 rounded-xl font-bold text-xs sm:text-sm px-4 py-2 shadow-md transition ${
                  canAffordSelectedPath
                    ? 'bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 cursor-pointer'
                    : 'bg-slate-800 text-slate-400 border border-slate-700/70 cursor-not-allowed'
                }`}
              >
                <RefreshCw className="w-4 h-4" />
                <span>آغاز تناسخ</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="pointer-events-auto rounded-xl bg-[#0e1129]/95 border border-slate-700/70 px-3.5 py-2 text-xs text-slate-200 shadow-lg">
            برای انتخاب مسیر باززایی، روی یکی از گوی‌های طلایی روح پیرامون چرخ سامسارا ضربه بزنید.
          </div>
        )}
      </div>
    </div>
  );
};

export default ReincarnationWorld3D;
