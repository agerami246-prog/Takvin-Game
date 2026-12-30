import { shouldBypassSecondaryWebGLCanvas } from '../utils/platformRuntime';
import React, {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { WebGLSceneLifecycleGuard } from './WebGLSceneLifecycleGuard';
import * as THREE from 'three';
import type { User } from 'firebase/auth';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Dices,
  Eye,
  EyeOff,
  LogIn,
  LogOut,
  Mail,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { ALL_SEEDS, SEED_CATEGORIES, type SeedDataItem } from '../data/seedData';
import { ALL_RACES, type RaceDataItem } from '../data/raceData';
import {
  CREATION_GOAL_QUESTION,
  determineSeedByDestiny,
  ENEMY_RESPONSE_QUESTION,
  POWER_SOURCE_QUESTION,
  type CreationGoalOption,
  type EnemyResponseOption,
  type PlanetRace,
  type PowerSourceOption,
} from '../data/destinyQuiz';
import type { ConcreteSeedId, GameSave } from '../types/game';
import { resolveSeedBranchTheme } from '../utils/creationMenuVisualCatalog';
import {
  resolveRaceCardArt,
  resolveSeedCardArt,
  type CreationCardAccent,
  type CreationCardArtResult,
  type CreationCardStatBar,
} from '../utils/creationCardArtEngine';
import {
  resolveCreationPlanetPreviewTheme,
  type CreationPlanetPreviewTheme,
} from '../utils/creationPlanetPreviewEngine';
import { computeCarouselPageBounds } from '../utils/creationCarouselFilterEngine';
import {
  RACE_CATALOG_CATEGORY_PILLS,
  filterRacesCatalog,
  getRaceCategoryCounts,
  type RaceCatalogCategoryFilter,
} from '../utils/raceCatalogFilterEngine';
import {
  CREATION_LAUNCH_DURATION_MS,
  DEFAULT_CREATION_CAMERA_Z,
  evaluateCreationZoomFrame,
  type CreationLaunchPhase,
  type CreationZoomFrame,
} from '../utils/creationTransitionEngine';
import {
  applyOnboardingPathPreset,
  buildOnboardingGameSave,
  createDefaultOnboardingState,
  ONBOARDING_ADVANCED_TITLE_FA,
  ONBOARDING_BIOMES,
  ONBOARDING_CORES,
  ONBOARDING_HEADLINE_FA,
  ONBOARDING_LAUNCHING_CTA_FA,
  ONBOARDING_PATH_CARDS,
  ONBOARDING_PRIMARY_CTA_FA,
  ONBOARDING_SUBTITLE_FA,
  PERSIAN_PLANET_NAME_POOL,
  pickRandomPersianPlanetName,
  resolveOnboardingBiome,
  resolveOnboardingCore,
  validateOnboardingConfig,
  type OnboardingCreationConfig,
  type OnboardingPathId,
} from '../utils/onboardingQuickStartEngine';
import { playTactileSfxSafe } from '../utils/dynamicAudioFeelEngine';
import {
  isCapacitorNativeApp,
  validateEmailPasswordInput,
  type EmailPasswordAuthMode,
} from '../utils/apkAuthModeHelper';
import { useHardwareBackDismiss } from '../hooks/useHardwareBackDismiss';
import {
  clearTemporaryAppCaches,
  persistReducedMotionPreference,
  readEffectiveReducedMotion,
} from '../utils/reducedMotionAndCacheUtils';
import { GoldenLoadingScreen } from './GoldenLoadingScreen';
import { PrivacyPolicyContent } from './PrivacyPolicyContent';

interface OnboardingViewProps {
  user: User | null;
  localGuestUid?: string | null;
  authLoading: boolean;
  authError?: string | null;
  onSignIn: () => Promise<void>;
  onEmailPasswordAuth?: (params: {
    email: string;
    password: string;
    mode: EmailPasswordAuthMode;
  }) => Promise<boolean>;
  onGuestSignIn?: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onClearAuthError?: () => void;
  onComplete: (savedGame: GameSave) => Promise<void> | void;
  hasExistingSave?: boolean;
  suspendWebGL?: boolean;
  onResumeExisting?: () => void;
  onCreatingPlanetChange?: (state: {
    active: boolean;
    raceName?: string;
    planetName?: string;
  }) => void;
}

const DESKTOP_PAGE_SIZE = 9;
const LAUNCH_ZOOM_DELAY_MS = CREATION_LAUNCH_DURATION_MS;

const PREVIEW_STAR_COUNT = 64;
const PREVIEW_ZOOM_DURATION_SEC = CREATION_LAUNCH_DURATION_MS / 1000;
const PREVIEW_BASE_CAMERA_Z = DEFAULT_CREATION_CAMERA_Z;
const PREVIEW_BASE_CAMERA_Y = 0.24;
const PREVIEW_ZOOMED_CAMERA_Y = 0.04;
const PREVIEW_BASE_FOV = 42;
const PREVIEW_ZOOMED_FOV = 56;

const LOCAL_GUEST_UID_STORAGE_KEY = 'takvin_local_guest_uid_v1';
const LOCAL_GUEST_ACTIVE_STORAGE_KEY = 'takvin_local_guest_active_v1';
const VALID_UID_REGEX = /^[a-zA-Z0-9_\-]+$/;

// Module-scoped scratch objects to guarantee 100% zero allocations inside useFrame
const PREVIEW_SCRATCH_SURFACE = new THREE.Color();
const PREVIEW_SCRATCH_EMISSIVE = new THREE.Color();
const PREVIEW_SCRATCH_ATMOSPHERE = new THREE.Color();
const PREVIEW_SCRATCH_CLOUD = new THREE.Color();
const PREVIEW_SCRATCH_RING = new THREE.Color();
const PREVIEW_SCRATCH_STAR_OBJ = new THREE.Object3D();
const PREVIEW_SCRATCH_ZOOM_FRAME: CreationZoomFrame = {
  cameraZ: PREVIEW_BASE_CAMERA_Z,
  planetScale: 1,
  overlayOpacity: 1,
  isDone: false,
};

const PREVIEW_FRESNEL_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewPosition;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewPosition = -mvPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const PREVIEW_FRESNEL_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uPower;

  varying vec3 vNormalView;
  varying vec3 vViewPosition;

  void main() {
    vec3 normalDir = normalize(vNormalView);
    vec3 viewDir = normalize(vViewPosition);
    float ndotv = clamp(dot(normalDir, viewDir), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, uPower);
    float alpha = clamp(fresnel * uIntensity, 0.0, 0.9);
    gl_FragColor = vec4(uColor * (0.95 + fresnel * 0.6), alpha);
  }
`;

const PREVIEW_RING_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PREVIEW_RING_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    vec2 centered = vUv - vec2(0.5);
    float dist = length(centered) * 2.0;
    float innerFade = smoothstep(0.54, 0.66, dist);
    float outerFade = 1.0 - smoothstep(0.86, 1.0, dist);
    float bands = 0.72 + 0.28 * sin(dist * 46.0);
    float alpha = innerFade * outerFade * bands * uOpacity;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

function ensureOnboardingLocalGuestUid(): string {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const existing = window.localStorage.getItem(LOCAL_GUEST_UID_STORAGE_KEY);
      const validUid =
        existing && VALID_UID_REGEX.test(existing) && existing.length >= 6
          ? existing
          : `local_guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      window.localStorage.setItem(LOCAL_GUEST_UID_STORAGE_KEY, validUid);
      window.localStorage.setItem(LOCAL_GUEST_ACTIVE_STORAGE_KEY, '1');
      return validUid;
    }
  } catch {
    // Ignore storage access restrictions
  }
  return 'local_guest_offline';
}

function toFaDigits(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  return safe.toLocaleString('fa-IR');
}

function previewSafeFinite(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function previewSeededRandom(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function detectCreationPreviewWebGL(): { supported: boolean; isSoftwareGl: boolean } {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { supported: false, isSoftwareGl: false };
  }
  try {
    const probeCanvas = document.createElement('canvas');
    const gl =
      probeCanvas.getContext('webgl2') ||
      probeCanvas.getContext('webgl') ||
      probeCanvas.getContext('experimental-webgl');
    if (!gl) {
      return { supported: false, isSoftwareGl: false };
    }
    const glCtx = gl as WebGLRenderingContext;
    const ext = glCtx.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : glCtx.RENDERER;
    const rendererName = String(glCtx.getParameter(param) ?? '');
    glCtx.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
      rendererName,
    );
    return { supported: true, isSoftwareGl };
  } catch {
    return { supported: false, isSoftwareGl: false };
  }
}

function createPreviewSurfaceTexture(): THREE.DataTexture {
  const width = 128;
  const height = 64;
  const data = new Uint8Array(width * height * 4);

  for (let y = 0; y < height; y += 1) {
    const v = y / height;
    const lat = (v - 0.5) * Math.PI;
    const band = Math.sin(lat * 6.0) * 0.5 + 0.5;
    for (let x = 0; x < width; x += 1) {
      const u = x / width;
      const lon = u * Math.PI * 2.0;
      const waveA = Math.sin(lon * 3.0 + Math.cos(lat * 4.0) * 1.4) * 0.5 + 0.5;
      const waveB = Math.cos(lon * 7.0 - lat * 5.0) * 0.5 + 0.5;
      const grain = previewSeededRandom(x * 31 + y * 131) * 0.14;
      const shade = Math.max(
        0.58,
        Math.min(1.0, 0.66 + band * 0.12 + waveA * 0.14 + waveB * 0.08 + grain - 0.07),
      );
      const byteVal = Math.round(shade * 255);
      const idx = (y * width + x) * 4;
      data[idx] = byteVal;
      data[idx + 1] = byteVal;
      data[idx + 2] = byteVal;
      data[idx + 3] = 255;
    }
  }

  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createPreviewCloudTexture(): THREE.DataTexture {
  const width = 128;
  const height = 64;
  const data = new Uint8Array(width * height * 4);

  for (let y = 0; y < height; y += 1) {
    const v = y / height;
    const lat = (v - 0.5) * Math.PI;
    const poleMask = Math.cos(lat * 0.92);
    for (let x = 0; x < width; x += 1) {
      const u = x / width;
      const lon = u * Math.PI * 2.0;
      const swirl =
        Math.sin(lon * 4.0 + Math.sin(lat * 5.0) * 1.6) * 0.5 +
        Math.cos(lon * 9.0 + lat * 7.0) * 0.3 +
        previewSeededRandom(x * 53 + y * 97) * 0.2;
      const density = Math.max(0, Math.min(1, (swirl - 0.24) * 1.65 * poleMask));
      const alphaByte = Math.round(density * 235);
      const idx = (y * width + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = alphaByte;
    }
  }

  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

interface PreviewErrorBoundaryProps {
  fallback: React.ReactNode;
  children: React.ReactNode;
}

interface PreviewErrorBoundaryState {
  hasError: boolean;
}

class Preview3DErrorBoundary extends Component<
  PreviewErrorBoundaryProps,
  PreviewErrorBoundaryState
> {
  state: PreviewErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): PreviewErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

const StaticPlanetBackdrop: React.FC<{ theme: CreationPlanetPreviewTheme }> = ({ theme }) => (
  <div
    aria-hidden="true"
    className="pointer-events-none fixed inset-0 z-0 transition-all duration-700"
    style={{
      backgroundImage: [
        `radial-gradient(circle at 50% 34%, ${theme.atmosphereHex}36 0%, ${theme.surfaceHex}30 28%, transparent 62%)`,
        `radial-gradient(circle at 18% 18%, ${theme.cloudHex}20 0%, transparent 48%)`,
        'linear-gradient(180deg, #05040d 0%, #0b0718 55%, #05040c 100%)',
      ].join(', '),
    }}
  />
);

const LiveCreationPlanetScene: React.FC<{
  theme: CreationPlanetPreviewTheme;
  zoomingIn: boolean;
}> = ({ theme, zoomingIn }) => {
  const { camera } = useThree();

  const planetGroupRef = useRef<THREE.Group | null>(null);
  const surfaceMeshRef = useRef<THREE.Mesh | null>(null);
  const cloudMeshRef = useRef<THREE.Mesh | null>(null);
  const ringMeshRef = useRef<THREE.Mesh | null>(null);
  const starsRef = useRef<THREE.InstancedMesh | null>(null);
  const rimLightRef = useRef<THREE.PointLight | null>(null);
  const zoomProgressRef = useRef<number>(0);

  const surfaceTexture = useMemo(() => createPreviewSurfaceTexture(), []);
  const cloudTexture = useMemo(() => createPreviewCloudTexture(), []);

  const surfaceGeometry = useMemo(() => new THREE.SphereGeometry(1.18, 44, 32), []);
  const cloudGeometry = useMemo(() => new THREE.SphereGeometry(1.225, 36, 28), []);
  const atmosphereGeometry = useMemo(() => new THREE.SphereGeometry(1.29, 36, 28), []);
  const outerHaloGeometry = useMemo(() => new THREE.SphereGeometry(1.42, 28, 20), []);
  const ringGeometry = useMemo(() => {
    const geom = new THREE.RingGeometry(1.54, 2.28, 64, 1);
    const pos = geom.attributes.position;
    const uv = geom.attributes.uv;
    if (pos && uv) {
      for (let i = 0; i < pos.count; i += 1) {
        const px = pos.getX(i);
        const py = pos.getY(i);
        uv.setXY(i, px / 4.56 + 0.5, py / 4.56 + 0.5);
      }
      uv.needsUpdate = true;
    }
    return geom;
  }, []);
  const starGeometry = useMemo(() => new THREE.OctahedronGeometry(1, 0), []);

  const surfaceMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(theme.surfaceHex),
        emissive: new THREE.Color(theme.atmosphereHex),
        emissiveIntensity: 0.24,
        roughness: 0.62,
        metalness: 0.14,
        map: surfaceTexture,
        bumpMap: surfaceTexture,
        bumpScale: 0.032,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [surfaceTexture],
  );

  const cloudMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(theme.cloudHex),
        map: cloudTexture,
        transparent: true,
        opacity: 0.44,
        roughness: 0.92,
        metalness: 0,
        depthWrite: false,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cloudTexture],
  );

  const atmosphereMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(theme.atmosphereHex) },
          uIntensity: { value: previewSafeFinite(theme.atmosphereIntensity, 1.0) },
          uPower: { value: 2.65 },
        },
        vertexShader: PREVIEW_FRESNEL_VERTEX_SHADER,
        fragmentShader: PREVIEW_FRESNEL_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const outerHaloMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(theme.atmosphereHex) },
          uIntensity: { value: previewSafeFinite(theme.atmosphereIntensity * 0.4, 0.4) },
          uPower: { value: 3.6 },
        },
        vertexShader: PREVIEW_FRESNEL_VERTEX_SHADER,
        fragmentShader: PREVIEW_FRESNEL_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const ringMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(theme.ringHex ?? theme.atmosphereHex) },
          uOpacity: { value: theme.ringHex ? 0.72 : 0 },
        },
        vertexShader: PREVIEW_RING_VERTEX_SHADER,
        fragmentShader: PREVIEW_RING_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const starMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#E2E8F0',
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    const mesh = starsRef.current;
    if (!mesh) return;
    for (let i = 0; i < PREVIEW_STAR_COUNT; i += 1) {
      const u = previewSeededRandom(i * 17 + 3);
      const v = previewSeededRandom(i * 29 + 11);
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const radius = 11.5 + previewSeededRandom(i * 43 + 7) * 11.5;
      const sinPhi = Math.sin(phi);
      const scale = 0.022 + previewSeededRandom(i * 61 + 5) * 0.032;
      PREVIEW_SCRATCH_STAR_OBJ.position.set(
        radius * sinPhi * Math.cos(theta),
        radius * Math.cos(phi) * 0.78,
        -4.0 - Math.abs(radius * sinPhi * Math.sin(theta)) * 0.85,
      );
      PREVIEW_SCRATCH_STAR_OBJ.rotation.set(0, 0, 0);
      PREVIEW_SCRATCH_STAR_OBJ.scale.setScalar(scale);
      PREVIEW_SCRATCH_STAR_OBJ.updateMatrix();
      mesh.setMatrixAt(i, PREVIEW_SCRATCH_STAR_OBJ.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, []);

  useEffect(() => {
    return () => {
      surfaceTexture.dispose();
      cloudTexture.dispose();
      surfaceGeometry.dispose();
      cloudGeometry.dispose();
      atmosphereGeometry.dispose();
      outerHaloGeometry.dispose();
      ringGeometry.dispose();
      starGeometry.dispose();
      surfaceMaterial.dispose();
      cloudMaterial.dispose();
      atmosphereMaterial.dispose();
      outerHaloMaterial.dispose();
      ringMaterial.dispose();
      starMaterial.dispose();
    };
  }, [
    surfaceTexture,
    cloudTexture,
    surfaceGeometry,
    cloudGeometry,
    atmosphereGeometry,
    outerHaloGeometry,
    ringGeometry,
    starGeometry,
    surfaceMaterial,
    cloudMaterial,
    atmosphereMaterial,
    outerHaloMaterial,
    ringMaterial,
    starMaterial,
  ]);

  // Zero-allocation animation & live theme interpolation loop
  useFrame((state, delta) => {
    const dt = Math.min(0.05, Math.max(0.001, previewSafeFinite(delta, 0.016)));
    const elapsed = previewSafeFinite(state.clock.elapsedTime, 0);
    const lerpFactor = 1 - Math.exp(-5.0 * dt);

    const rotSpeed = Math.max(0.05, Math.min(0.6, previewSafeFinite(theme.rotationSpeed, 0.18)));
    const targetIntensity = Math.max(
      0.4,
      Math.min(1.5, previewSafeFinite(theme.atmosphereIntensity, 1.0)),
    );

    PREVIEW_SCRATCH_SURFACE.set(theme.surfaceHex);
    PREVIEW_SCRATCH_ATMOSPHERE.set(theme.atmosphereHex);
    PREVIEW_SCRATCH_EMISSIVE.copy(PREVIEW_SCRATCH_ATMOSPHERE).multiplyScalar(0.55);
    PREVIEW_SCRATCH_CLOUD.set(theme.cloudHex);
    PREVIEW_SCRATCH_RING.set(theme.ringHex ?? theme.atmosphereHex);

    surfaceMaterial.color.lerp(PREVIEW_SCRATCH_SURFACE, lerpFactor);
    surfaceMaterial.emissive.lerp(PREVIEW_SCRATCH_EMISSIVE, lerpFactor);
    cloudMaterial.color.lerp(PREVIEW_SCRATCH_CLOUD, lerpFactor);

    (atmosphereMaterial.uniforms.uColor.value as THREE.Color).lerp(
      PREVIEW_SCRATCH_ATMOSPHERE,
      lerpFactor,
    );
    atmosphereMaterial.uniforms.uIntensity.value = THREE.MathUtils.lerp(
      previewSafeFinite(atmosphereMaterial.uniforms.uIntensity.value as number, targetIntensity),
      targetIntensity,
      lerpFactor,
    );

    (outerHaloMaterial.uniforms.uColor.value as THREE.Color).lerp(
      PREVIEW_SCRATCH_ATMOSPHERE,
      lerpFactor,
    );
    outerHaloMaterial.uniforms.uIntensity.value = THREE.MathUtils.lerp(
      previewSafeFinite(
        outerHaloMaterial.uniforms.uIntensity.value as number,
        targetIntensity * 0.38,
      ),
      targetIntensity * 0.38,
      lerpFactor,
    );

    (ringMaterial.uniforms.uColor.value as THREE.Color).lerp(PREVIEW_SCRATCH_RING, lerpFactor);
    const targetRingOpacity = theme.ringHex ? 0.74 : 0;
    const nextRingOpacity = THREE.MathUtils.lerp(
      previewSafeFinite(ringMaterial.uniforms.uOpacity.value as number, targetRingOpacity),
      targetRingOpacity,
      lerpFactor,
    );
    ringMaterial.uniforms.uOpacity.value = nextRingOpacity;
    if (ringMeshRef.current) {
      ringMeshRef.current.visible = nextRingOpacity > 0.01;
      if (ringMeshRef.current.visible) {
        ringMeshRef.current.rotation.z += dt * rotSpeed * 0.42;
      }
    }

    if (rimLightRef.current) {
      rimLightRef.current.color.lerp(PREVIEW_SCRATCH_ATMOSPHERE, lerpFactor);
    }

    if (surfaceMeshRef.current) {
      surfaceMeshRef.current.rotation.y += dt * (zoomingIn ? rotSpeed * 2.8 : rotSpeed);
    }
    if (cloudMeshRef.current) {
      cloudMeshRef.current.rotation.y += dt * (zoomingIn ? rotSpeed * 3.4 : rotSpeed * 1.38);
      cloudMeshRef.current.rotation.x = Math.sin(elapsed * 0.18) * 0.06;
    }

    const prevZoom = zoomProgressRef.current;
    if (zoomingIn) {
      zoomProgressRef.current = Math.min(1, prevZoom + dt / PREVIEW_ZOOM_DURATION_SEC);
    } else if (prevZoom > 0) {
      zoomProgressRef.current = Math.max(0, prevZoom - dt / PREVIEW_ZOOM_DURATION_SEC);
    }

    const zoomFrame = evaluateCreationZoomFrame(
      zoomProgressRef.current,
      PREVIEW_BASE_CAMERA_Z,
      PREVIEW_SCRATCH_ZOOM_FRAME,
    );

    if (planetGroupRef.current) {
      planetGroupRef.current.position.y = Math.sin(elapsed * 0.6) * 0.045;
      planetGroupRef.current.scale.setScalar(previewSafeFinite(zoomFrame.planetScale, 1));
    }
    if (starsRef.current) {
      starsRef.current.rotation.y = elapsed * 0.012;
    }

    const eased = Math.max(0, Math.min(1, 1 - previewSafeFinite(zoomFrame.overlayOpacity, 1)));
    const targetY = THREE.MathUtils.lerp(PREVIEW_BASE_CAMERA_Y, PREVIEW_ZOOMED_CAMERA_Y, eased);
    camera.position.set(
      0,
      previewSafeFinite(targetY, PREVIEW_BASE_CAMERA_Y),
      previewSafeFinite(zoomFrame.cameraZ, PREVIEW_BASE_CAMERA_Z),
    );
    camera.lookAt(0, 0, 0);

    if (camera instanceof THREE.PerspectiveCamera) {
      const nextFov = THREE.MathUtils.lerp(PREVIEW_BASE_FOV, PREVIEW_ZOOMED_FOV, eased);
      if (Math.abs(camera.fov - nextFov) > 0.01) {
        camera.fov = previewSafeFinite(nextFov, PREVIEW_BASE_FOV);
        camera.updateProjectionMatrix();
      }
    }
  });

  return (
    <>
      <ambientLight intensity={0.28} />
      <hemisphereLight args={['#BAE6FD', '#0F172A', 0.56]} />
      <directionalLight position={[4.5, 3.2, 4.0]} intensity={1.75} color="#FFF7ED" />
      <pointLight
        ref={rimLightRef}
        position={[-3.8, -1.6, -2.2]}
        intensity={2.4}
        distance={14}
        color={theme.atmosphereHex}
      />

      <instancedMesh
        ref={starsRef}
        args={[starGeometry, starMaterial, PREVIEW_STAR_COUNT]}
        frustumCulled={false}
      />

      <group ref={planetGroupRef} position={[0, 0, 0]}>
        <mesh ref={surfaceMeshRef} geometry={surfaceGeometry} material={surfaceMaterial} />
        <mesh ref={cloudMeshRef} geometry={cloudGeometry} material={cloudMaterial} />
        <mesh geometry={atmosphereGeometry} material={atmosphereMaterial} />
        <mesh geometry={outerHaloGeometry} material={outerHaloMaterial} />
        <mesh
          ref={ringMeshRef}
          geometry={ringGeometry}
          material={ringMaterial}
          rotation={[Math.PI * 0.39, 0.2, -0.16]}
          visible={Boolean(theme.ringHex)}
        />
      </group>
    </>
  );
};

const LiveCreationPlanetBackdrop3D: React.FC<{
  theme: CreationPlanetPreviewTheme;
  zoomingIn: boolean;
}> = ({ theme, zoomingIn }) => {
  const [webGlStatus, setWebGlStatus] = useState<{
    supported: boolean;
    isSoftwareGl: boolean;
  }>({ supported: false, isSoftwareGl: false });

  useEffect(() => {
    setWebGlStatus(detectCreationPreviewWebGL());
  }, []);

  if (typeof window === 'undefined' || !webGlStatus.supported || shouldBypassSecondaryWebGLCanvas()) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none select-none"
      style={{ pointerEvents: 'none', width: '100%', height: '100%' }}
    >
      <Preview3DErrorBoundary fallback={null}>
        <Canvas
          dpr={webGlStatus.isSoftwareGl ? 1 : [1, 1.5]}
          camera={{
            position: [0, PREVIEW_BASE_CAMERA_Y, PREVIEW_BASE_CAMERA_Z],
            fov: PREVIEW_BASE_FOV,
            near: 0.1,
            far: 80,
          }}
          gl={{
            antialias: !webGlStatus.isSoftwareGl,
            alpha: true,
            powerPreference: 'high-performance',
          }}
          style={{ pointerEvents: 'none', width: '100%', height: '100%' }}
        >
          <WebGLSceneLifecycleGuard sceneId="onboarding_preview" />
          <LiveCreationPlanetScene theme={theme} zoomingIn={zoomingIn} />
        </Canvas>
      </Preview3DErrorBoundary>
    </div>
  );
};

const CosmicEmblemSvg: React.FC<{
  accent: CreationCardAccent;
  size?: number;
}> = ({ accent, size = 40 }) => {
  const safeSize = Number.isFinite(size) ? Math.max(28, Math.min(64, size)) : 40;
  const { emblemKey, primaryHex, borderHex, glowBgClass } = accent;

  return (
    <div
      aria-hidden="true"
      className={`relative shrink-0 rounded-xl p-0.5 bg-gradient-to-br ${glowBgClass}`}
      style={{
        width: safeSize,
        height: safeSize,
        border: `1px solid ${borderHex}66`,
      }}
    >
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 44 44"
        fill="none"
        className="block rounded-[10px] bg-[#070512]/80"
      >
        <circle
          cx="22"
          cy="22"
          r="17"
          stroke={borderHex}
          strokeOpacity="0.22"
          strokeWidth="0.9"
          strokeDasharray="2.5 3"
        />

        {emblemKey === 'celestial' && (
          <g stroke={primaryHex} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <ellipse
              cx="22"
              cy="22"
              rx="14.5"
              ry="5.5"
              transform="rotate(-24 22 22)"
              stroke={borderHex}
              strokeOpacity="0.7"
            />
            <path
              d="M22 7.5L24.7 17.3L34.5 22L24.7 26.7L22 36.5L19.3 26.7L9.5 22L19.3 17.3L22 7.5Z"
              fill={`${primaryHex}30`}
            />
            <circle cx="22" cy="22" r="3" fill={borderHex} stroke="none" />
          </g>
        )}

        {emblemKey === 'forge' && (
          <g stroke={primaryHex} strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="22,8.5 33,15 33,29 22,35.5 11,29 11,15" fill={`${primaryHex}24`} />
            <polygon
              points="22,14.5 27.8,18 27.8,26 22,29.5 16.2,26 16.2,18"
              stroke={borderHex}
              fill={`${primaryHex}20`}
            />
            <circle cx="22" cy="22" r="2.6" fill={borderHex} stroke="none" />
          </g>
        )}

        {emblemKey === 'verdant' && (
          <g stroke={primaryHex} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M32 11.5C22.5 11.5 13 16.5 12 31.5C27 30.5 32 21 32 11.5Z"
              fill={`${primaryHex}28`}
            />
            <path d="M12 31.5L27 16.5" stroke={borderHex} />
          </g>
        )}

        {emblemKey === 'void' && (
          <g stroke={primaryHex} strokeWidth="1.5" strokeLinecap="round">
            <circle cx="22" cy="22" r="6.8" fill="#04030b" stroke={borderHex} />
            <ellipse
              cx="22"
              cy="22"
              rx="14.5"
              ry="6.2"
              transform="rotate(28 22 22)"
              strokeOpacity="0.88"
            />
          </g>
        )}

        {emblemKey === 'martial' && (
          <g stroke={primaryHex} strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M22 8.5L32.5 14.5V23.5C32.5 29.2 28 33.4 22 35.8C16 33.4 11.5 29.2 11.5 23.5V14.5L22 8.5Z"
              fill={`${primaryHex}24`}
            />
            <path d="M16 17L28 28.5M28 17L16 28.5" stroke={borderHex} />
          </g>
        )}

        {emblemKey === 'arcane' && (
          <g stroke={primaryHex} strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="22,8.5 33,27.5 11,27.5" fill={`${primaryHex}1d`} />
            <polygon points="22,35.5 33,16.5 11,16.5" stroke={borderHex} strokeOpacity="0.85" />
            <circle cx="22" cy="22" r="2.8" fill={borderHex} stroke="none" />
          </g>
        )}
      </svg>
    </div>
  );
};

const CreationCardStatBars: React.FC<{
  stats: readonly CreationCardStatBar[];
}> = ({ stats }) => (
  <div className="space-y-1.5 pt-2 border-t border-white/10">
    {stats.map((stat) => {
      const clamped = Math.max(
        15,
        Math.min(100, Number.isFinite(stat.valuePct) ? Math.round(stat.valuePct) : 50),
      );
      return (
        <div key={stat.labelFa} className="flex items-center gap-2 text-[11px]">
          <span className="w-[64px] shrink-0 text-slate-300/85 truncate">{stat.labelFa}</span>
          <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${stat.barColorClass}`}
              style={{ width: `${clamped}%` }}
            />
          </div>
          <span className="w-7 text-left font-semibold text-slate-200 tabular-nums shrink-0">
            {toFaDigits(clamped)}
          </span>
        </div>
      );
    })}
  </div>
);

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  user,
  localGuestUid = null,
  authLoading,
  authError = null,
  onSignIn,
  onEmailPasswordAuth,
  onGuestSignIn,
  onSignOut,
  onClearAuthError,
  onComplete,
  hasExistingSave = false,
  suspendWebGL = false,
  onResumeExisting,
  onCreatingPlanetChange,
}) => {
  const isNativeApk = useMemo(() => isCapacitorNativeApp(), []);
  const effectiveUid = user?.uid ?? localGuestUid ?? null;
  const isAuthenticated = Boolean(effectiveUid);

  // Instant valid defaults on mount so the primary CTA is enabled from second 0
  const [config, setConfig] = useState<OnboardingCreationConfig>(() =>
    createDefaultOnboardingState(),
  );
  const [hasCustomName, setHasCustomName] = useState(false);

  // Advanced customization accordion MUST start collapsed by default
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);

  // Auth & Destiny Quiz modals
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<EmailPasswordAuthMode>('login');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isAuthBusy, setIsAuthBusy] = useState(false);
  const [localAuthFormError, setLocalAuthFormError] = useState<string | null>(null);

  // Advanced race & seed filters (used only when accordion is opened)
  const [raceSearchQuery, setRaceSearchQuery] = useState('');
  const [selectedRaceCategory, setSelectedRaceCategory] =
    useState<RaceCatalogCategoryFilter>('all');
  const [raceDesktopPage, setRaceDesktopPage] = useState(0);
  const [raceCarouselIndex, setRaceCarouselIndex] = useState(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [seedDesktopPage, setSeedDesktopPage] = useState(0);
  const [seedCarouselIndex, setSeedCarouselIndex] = useState(0);

  const [showQuizModal, setShowQuizModal] = useState(false);
  const [showSettingsPrivacyModal, setShowSettingsPrivacyModal] = useState(false);
  const [settingsPrivacyTab, setSettingsPrivacyTab] = useState<'settings' | 'privacy'>('settings');
  const [reducedMotionEnabled, setReducedMotionEnabled] = useState<boolean>(() =>
    readEffectiveReducedMotion(),
  );
  const [onboardingGraphicsQuality, setOnboardingGraphicsQuality] = useState<
    'high' | 'medium' | 'low'
  >(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const stored = window.localStorage.getItem('takvin_graphics_quality');
        if (stored === 'high' || stored === 'medium' || stored === 'low') return stored;
      }
    } catch {
      // Ignore storage read errors
    }
    return 'medium';
  });
  const [cacheClearFeedback, setCacheClearFeedback] = useState<string | null>(null);
  const [goal, setGoal] = useState<CreationGoalOption>('conquer_galaxy');
  const [enemyResponse, setEnemyResponse] = useState<EnemyResponseOption>('ruthless_attack');
  const [powerSource, setPowerSource] = useState<PowerSourceOption>('technology');

  const [launchPhase, setLaunchPhase] = useState<CreationLaunchPhase>('idle');
  const isZoomingLaunch = launchPhase !== 'idle';
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const raceCarouselRef = useRef<HTMLDivElement | null>(null);
  const seedCarouselRef = useRef<HTMLDivElement | null>(null);
  const isMountedRef = useRef(true);
  const launchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (launchTimerRef.current !== null) {
        globalThis.clearTimeout(launchTimerRef.current);
        launchTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      setShowAuthModal(false);
      setLocalAuthFormError(null);
      setPasswordInput('');
    }
  }, [isAuthenticated]);

  useHardwareBackDismiss(showQuizModal, () => setShowQuizModal(false), {
    id: 'onboarding_destiny_quiz',
    priority: 10,
  });

  useHardwareBackDismiss(
    showAuthModal && !isAuthBusy,
    () => setShowAuthModal(false),
    {
      id: 'onboarding_auth_modal',
      priority: 10,
    },
  );

  useHardwareBackDismiss(
    showSettingsPrivacyModal,
    () => setShowSettingsPrivacyModal(false),
    {
      id: 'onboarding_settings_privacy_modal',
      priority: 10,
    },
  );

  const validation = useMemo(() => validateOnboardingConfig(config), [config]);

  const launchOverlayFrame = useMemo(
    () => evaluateCreationZoomFrame(launchPhase === 'idle' ? 0 : 1, PREVIEW_BASE_CAMERA_Z),
    [launchPhase],
  );

  const raceArtById = useMemo(() => {
    const map = new Map<string, CreationCardArtResult>();
    for (const race of ALL_RACES) {
      map.set(
        race.id,
        resolveRaceCardArt({
          raceId: race.id,
          raceCategory: race.category,
          nameFa: race.name,
        }),
      );
    }
    return map;
  }, []);

  const seedArtById = useMemo(() => {
    const map = new Map<string, CreationCardArtResult>();
    for (const seed of ALL_SEEDS) {
      map.set(
        seed.id,
        resolveSeedCardArt({
          seedId: seed.id,
          nameFa: seed.name,
        }),
      );
    }
    return map;
  }, []);

  const activeRaceData: RaceDataItem = useMemo(
    () => ALL_RACES.find((r) => r.id === config.raceId) ?? ALL_RACES[0],
    [config.raceId],
  );

  const activeSeedData: SeedDataItem = useMemo(
    () => ALL_SEEDS.find((s) => s.id === config.seedId) ?? ALL_SEEDS[0],
    [config.seedId],
  );

  const activeCore = useMemo(() => resolveOnboardingCore(config.coreId), [config.coreId]);
  const activeBiome = useMemo(() => resolveOnboardingBiome(config.biomeId), [config.biomeId]);
  const activeSeedTheme = useMemo(
    () => resolveSeedBranchTheme(activeSeedData.category || activeSeedData.name),
    [activeSeedData],
  );

  const previewTheme: CreationPlanetPreviewTheme = useMemo(
    () =>
      resolveCreationPlanetPreviewTheme({
        selectedSeedId: config.seedId,
        selectedRaceId: config.raceId,
      }),
    [config.raceId, config.seedId],
  );

  const raceCategoryCounts = useMemo(() => getRaceCategoryCounts(ALL_RACES), []);

  const filteredRaces = useMemo(
    () =>
      filterRacesCatalog(ALL_RACES, {
        category: selectedRaceCategory,
        query: raceSearchQuery,
      }),
    [raceSearchQuery, selectedRaceCategory],
  );

  const isRaceFilterActive =
    selectedRaceCategory !== 'all' || raceSearchQuery.trim().length > 0;

  const filteredSeeds = useMemo(() => {
    const trimmedSearch = searchQuery.trim().toLowerCase();
    return ALL_SEEDS.filter((seed) => {
      const matchesCategory =
        selectedCategory === 'ALL' || seed.category === selectedCategory;
      if (!matchesCategory) return false;
      if (!trimmedSearch) return true;
      return (
        seed.name.toLowerCase().includes(trimmedSearch) ||
        seed.category.toLowerCase().includes(trimmedSearch) ||
        seed.energyName.toLowerCase().includes(trimmedSearch) ||
        seed.populationName.toLowerCase().includes(trimmedSearch) ||
        seed.powerName.toLowerCase().includes(trimmedSearch) ||
        seed.wisdomName.toLowerCase().includes(trimmedSearch)
      );
    });
  }, [searchQuery, selectedCategory]);

  const raceTotalPages = Math.max(1, Math.ceil(filteredRaces.length / DESKTOP_PAGE_SIZE));
  const safeRacePage = Math.min(raceDesktopPage, raceTotalPages - 1);
  const pagedRacesDesktop = useMemo(() => {
    const start = safeRacePage * DESKTOP_PAGE_SIZE;
    return filteredRaces.slice(start, start + DESKTOP_PAGE_SIZE);
  }, [filteredRaces, safeRacePage]);

  const seedTotalPages = Math.max(1, Math.ceil(filteredSeeds.length / DESKTOP_PAGE_SIZE));
  const safeSeedPage = Math.min(seedDesktopPage, seedTotalPages - 1);
  const pagedSeedsDesktop = useMemo(() => {
    const start = safeSeedPage * DESKTOP_PAGE_SIZE;
    return filteredSeeds.slice(start, start + DESKTOP_PAGE_SIZE);
  }, [filteredSeeds, safeSeedPage]);

  const raceCarouselBounds = useMemo(
    () => computeCarouselPageBounds(filteredRaces.length, raceCarouselIndex),
    [filteredRaces.length, raceCarouselIndex],
  );

  const seedCarouselBounds = useMemo(
    () => computeCarouselPageBounds(filteredSeeds.length, seedCarouselIndex),
    [filteredSeeds.length, seedCarouselIndex],
  );

  useEffect(() => {
    setRaceDesktopPage(0);
    setRaceCarouselIndex(0);
    if (raceCarouselRef.current) {
      raceCarouselRef.current.scrollTo({ left: 0, behavior: 'auto' });
    }
  }, [raceSearchQuery, selectedRaceCategory]);

  useEffect(() => {
    setSeedDesktopPage(0);
    setSeedCarouselIndex(0);
    if (seedCarouselRef.current) {
      seedCarouselRef.current.scrollTo({ left: 0, behavior: 'auto' });
    }
  }, [searchQuery, selectedCategory]);

  const scrollCarouselToIndex = useCallback(
    (
      container: HTMLDivElement | null,
      targetIndex: number,
      total: number,
      setIndex?: React.Dispatch<React.SetStateAction<number>>,
    ) => {
      if (!container || !Number.isFinite(total) || total <= 0) return;
      const { safeIndex } = computeCarouselPageBounds(total, targetIndex);
      setIndex?.(safeIndex);
      const child = container.children[safeIndex] as HTMLElement | undefined;
      if (child && typeof child.scrollIntoView === 'function') {
        child.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    },
    [],
  );

  const handleCarouselScroll = useCallback(
    (
      container: HTMLDivElement | null,
      total: number,
      setIndex: React.Dispatch<React.SetStateAction<number>>,
    ) => {
      if (!container || !Number.isFinite(total) || total <= 1) {
        setIndex(0);
        return;
      }
      const firstChild = container.children[0] as HTMLElement | undefined;
      const cardWidth = firstChild ? firstChild.offsetWidth + 12 : 280;
      if (!Number.isFinite(cardWidth) || cardWidth <= 0) return;
      const rawOffset = Math.abs(container.scrollLeft);
      const { safeIndex } = computeCarouselPageBounds(total, Math.round(rawOffset / cardWidth));
      setIndex(safeIndex);
    },
    [],
  );

  const handleSelectPath = useCallback(
    (nextPath: OnboardingPathId) => {
      playTactileSfxSafe('ui_tap');
      setErrorMessage(null);
      setConfig((prev) =>
        applyOnboardingPathPreset(prev, nextPath, {
          preserveCustomName: hasCustomName,
        }),
      );
    },
    [hasCustomName],
  );

  const handlePickRandomName = useCallback(() => {
    playTactileSfxSafe('ui_tap');
    setHasCustomName(true);
    setErrorMessage(null);
    setConfig((prev) => ({
      ...prev,
      planetName: pickRandomPersianPlanetName(undefined, prev.planetName),
    }));
  }, []);

  const handlePickRandomRace = useCallback(() => {
    const idx = Math.floor(Math.random() * ALL_RACES.length);
    const chosen = ALL_RACES[idx] ?? ALL_RACES[0];
    setConfig((prev) => ({ ...prev, raceId: chosen.id }));
    setRaceSearchQuery('');
    setSelectedRaceCategory('all');
    const fullIndex = ALL_RACES.findIndex((r) => r.id === chosen.id);
    if (fullIndex >= 0) {
      setRaceDesktopPage(Math.floor(fullIndex / DESKTOP_PAGE_SIZE));
      setRaceCarouselIndex(fullIndex);
      if (typeof window !== 'undefined') {
        window.requestAnimationFrame(() => {
          scrollCarouselToIndex(raceCarouselRef.current, fullIndex, ALL_RACES.length);
        });
      }
    }
    setErrorMessage(null);
  }, [scrollCarouselToIndex]);

  const handlePickFateRandomSeed = useCallback(() => {
    const randomIndex = Math.floor(Math.random() * ALL_SEEDS.length);
    const chosen = ALL_SEEDS[randomIndex] ?? ALL_SEEDS[0];
    setConfig((prev) => ({
      ...prev,
      seedId: chosen.id,
      isRandomFateSelected: true,
    }));
    setSearchQuery('');
    setSelectedCategory('ALL');
    const fullIndex = ALL_SEEDS.findIndex((s) => s.id === chosen.id);
    if (fullIndex >= 0) {
      setSeedDesktopPage(Math.floor(fullIndex / DESKTOP_PAGE_SIZE));
      setSeedCarouselIndex(fullIndex);
      if (typeof window !== 'undefined') {
        window.requestAnimationFrame(() => {
          scrollCarouselToIndex(seedCarouselRef.current, fullIndex, ALL_SEEDS.length);
        });
      }
    }
    setErrorMessage(null);
  }, [scrollCarouselToIndex]);

  const handleApplyDestinyQuiz = useCallback(() => {
    const recommended = determineSeedByDestiny(
      { goal, enemyResponse, powerSource },
      activeRaceData.name as PlanetRace,
    );
    setConfig((prev) => ({
      ...prev,
      seedId: recommended,
      isRandomFateSelected: false,
    }));
    setShowQuizModal(false);
    setSearchQuery('');
    setSelectedCategory('ALL');
    const fullIndex = ALL_SEEDS.findIndex((s) => s.id === recommended);
    if (fullIndex >= 0) {
      setSeedDesktopPage(Math.floor(fullIndex / DESKTOP_PAGE_SIZE));
      setSeedCarouselIndex(fullIndex);
      if (typeof window !== 'undefined') {
        window.requestAnimationFrame(() => {
          scrollCarouselToIndex(seedCarouselRef.current, fullIndex, ALL_SEEDS.length);
        });
      }
    }
    setErrorMessage(null);
  }, [activeRaceData.name, enemyResponse, goal, powerSource, scrollCarouselToIndex]);

  const handleConfirmAndStart = async () => {
    if (isSaving || isZoomingLaunch) return;
    setErrorMessage(null);

    const check = validateOnboardingConfig(config);
    if (!check.isValid) {
      playTactileSfxSafe('alert_warn');
      setErrorMessage(check.reasonFa ?? 'لطفاً نام معتبری برای سیاره وارد کنید.');
      setIsAdvancedOpen(true);
      return;
    }

    const resolvedOwnerId = effectiveUid ?? ensureOnboardingLocalGuestUid();
    const trimmedName = config.planetName.trim();

    playTactileSfxSafe('dao_unlock');
    setLaunchPhase('launching');
    await new Promise<void>((resolve) => {
      launchTimerRef.current = globalThis.setTimeout(() => {
        launchTimerRef.current = null;
        resolve();
      }, LAUNCH_ZOOM_DELAY_MS);
    });

    if (!isMountedRef.current) return;

    setLaunchPhase('entered');
    setIsSaving(true);
    onCreatingPlanetChange?.({
      active: true,
      raceName: activeRaceData.name,
      planetName: trimmedName,
    });

    let createdSuccessfully = false;
    try {
      const initialSave = buildOnboardingGameSave({
        config,
        ownerId: resolvedOwnerId,
      });
      await onComplete(initialSave);
      createdSuccessfully = true;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'خطا در ساخت و ذخیره سیاره.';
      if (isMountedRef.current) {
        setErrorMessage(
          message.includes('permission') || message.includes('Missing or insufficient')
            ? 'دسترسی نوشتن در پایگاه داده تایید نشد. لطفاً دوباره تلاش کنید.'
            : !message.startsWith('{') && message.trim().length > 0
              ? message
              : 'ساخت سیاره با خطا مواجه شد. لطفاً دوباره تلاش کنید.',
        );
      }
    } finally {
      if (isMountedRef.current) {
        setIsSaving(false);
        if (!createdSuccessfully) {
          setLaunchPhase('idle');
          onCreatingPlanetChange?.({ active: false });
        }
      }
    }
  };

  const renderRaceCard = (race: RaceDataItem, isMobileCard: boolean) => {
    const isSelected = config.raceId === race.id;
    const art =
      raceArtById.get(race.id) ??
      resolveRaceCardArt({
        raceId: race.id,
        raceCategory: race.category,
        nameFa: race.name,
      });
    const { accent, stats } = art;

    return (
      <button
        key={race.id}
        type="button"
        role="option"
        aria-selected={isSelected}
        onClick={() => {
          setConfig((prev) => ({ ...prev, raceId: race.id }));
          setErrorMessage(null);
        }}
        className={`relative overflow-hidden text-right rounded-2xl border p-3.5 transition-colors flex flex-col justify-between gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
          isMobileCard ? 'snap-center shrink-0 w-[82vw] max-w-[300px]' : 'w-full'
        } ${
          isSelected
            ? 'bg-[#151029]/95 border-amber-300/80'
            : 'bg-[#0b0918]/88 border-white/10 hover:border-white/25 hover:bg-[#120e24]/92'
        }`}
        style={{
          borderColor: isSelected ? accent.borderHex : undefined,
        }}
      >
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              {race.id === 'race_20' ? (
                <img
                  src="/assets/iran_shahr/portraits/white_demon.png"
                  alt={race.name}
                  loading="lazy"
                  decoding="async"
                  className="w-10 h-10 rounded-xl object-cover object-top border border-amber-300/45 shrink-0 bg-slate-950"
                />
              ) : (
                <CosmicEmblemSvg accent={accent} size={40} />
              )}
              <div className="min-w-0 space-y-0.5">
                <div className="text-sm font-extrabold text-white truncate">{race.name}</div>
                <div className="text-[11px] text-slate-400 truncate">
                  {accent.badgeTextFa}
                </div>
              </div>
            </div>

            {isSelected && (
              <span
                className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-slate-950"
                style={{ backgroundColor: accent.primaryHex }}
                aria-hidden="true"
              >
                <Check className="w-3.5 h-3.5 stroke-[2.75]" />
              </span>
            )}
          </div>

          <div
            className="text-xs font-bold truncate"
            style={{ color: isSelected ? '#FEF3C7' : accent.borderHex }}
          >
            {race.bonus}
          </div>

          <p className="text-[11px] text-slate-300/80 leading-relaxed line-clamp-2">
            {race.description}
          </p>
        </div>

        <CreationCardStatBars stats={stats} />
      </button>
    );
  };

  const renderSeedCard = (seed: SeedDataItem, isMobileCard: boolean) => {
    const isSelected = config.seedId === seed.id;
    const art =
      seedArtById.get(seed.id) ??
      resolveSeedCardArt({
        seedId: seed.id,
        nameFa: seed.name,
      });
    const { accent, stats } = art;

    return (
      <button
        key={seed.id}
        type="button"
        role="option"
        aria-selected={isSelected}
        onClick={() => {
          setConfig((prev) => ({
            ...prev,
            seedId: seed.id,
            isRandomFateSelected: false,
          }));
          setErrorMessage(null);
        }}
        className={`relative overflow-hidden text-right rounded-2xl border p-3.5 transition-colors flex flex-col justify-between gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
          isMobileCard ? 'snap-center shrink-0 w-[82vw] max-w-[300px]' : 'w-full'
        } ${
          isSelected
            ? 'bg-[#151029]/95 border-amber-300/80'
            : 'bg-[#0b0918]/88 border-white/10 hover:border-white/25 hover:bg-[#120e24]/92'
        }`}
        style={{
          borderColor: isSelected ? accent.borderHex : undefined,
        }}
      >
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <CosmicEmblemSvg accent={accent} size={40} />
              <div className="min-w-0 space-y-0.5">
                <div
                  className="text-sm font-extrabold truncate"
                  style={{ color: isSelected ? '#FEF3C7' : '#F8FAFC' }}
                >
                  {seed.name}
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {accent.badgeTextFa}
                </div>
              </div>
            </div>

            {isSelected && (
              <span
                className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-slate-950"
                style={{ backgroundColor: accent.primaryHex }}
                aria-hidden="true"
              >
                <Check className="w-3.5 h-3.5 stroke-[2.75]" />
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] bg-white/[0.03] rounded-xl px-2.5 py-2 border border-white/[0.06]">
            <div className="truncate">
              <span className="text-slate-400">انرژی: </span>
              <span className="font-semibold text-slate-100">{seed.energyName}</span>
            </div>
            <div className="truncate">
              <span className="text-slate-400">جمعیت: </span>
              <span className="font-semibold text-slate-100">{seed.populationName}</span>
            </div>
            <div className="truncate">
              <span className="text-slate-400">قدرت: </span>
              <span className="font-semibold text-slate-100">{seed.powerName}</span>
            </div>
            <div className="truncate">
              <span className="text-slate-400">خرد: </span>
              <span className="font-semibold text-slate-100">{seed.wisdomName}</span>
            </div>
          </div>
        </div>

        <CreationCardStatBars stats={stats} />
      </button>
    );
  };

  return (
    <div
      dir="rtl"
      className="relative min-h-[100dvh] w-full text-slate-100 flex flex-col overflow-x-hidden"
      style={{ backgroundColor: '#05040c' }}
    >
      {/* Live 3D Rotating Planet Preview Background (SSR/WebGL-safe with static fallback) */}
      <StaticPlanetBackdrop theme={previewTheme} />
      {!suspendWebGL && (
        <LiveCreationPlanetBackdrop3D theme={previewTheme} zoomingIn={isZoomingLaunch} />
      )}

      {/* Contrast Scrim */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1] bg-gradient-to-b from-[#05040c]/68 via-[#05040c]/25 to-[#05040c]/88"
      />

      {isSaving && !onCreatingPlanetChange && (
        <GoldenLoadingScreen
          mode="creating"
          initialRaceName={activeRaceData.name}
          planetName={config.planetName.trim() || undefined}
        />
      )}

      {/* Foreground Content Layer */}
      <div
        className={`relative z-10 flex-1 flex flex-col justify-between transition-all duration-500 ease-in-out ${
          isZoomingLaunch ? 'scale-[0.98] pointer-events-none' : 'scale-100'
        }`}
        style={{ opacity: launchOverlayFrame.overlayOpacity }}
      >
        {/* Minimal Top Header */}
        <header className="w-full border-b border-white/10 bg-[#060812]/80">
          <div className="max-w-3xl mx-auto px-3 sm:px-4 h-14 flex items-center justify-between gap-2">
            <span className="text-sm sm:text-base font-extrabold tracking-tight text-amber-200 whitespace-nowrap truncate min-w-0">
              تکوین: معمار سیارات
            </span>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {hasExistingSave && onResumeExisting && (
                <button
                  type="button"
                  data-testid="onboarding-resume-existing"
                  onClick={() => {
                    playTactileSfxSafe('ui_tap');
                    onResumeExisting();
                  }}
                  className="min-h-[44px] px-2.5 sm:px-3.5 py-1.5 text-xs font-extrabold text-slate-950 bg-amber-400 hover:bg-amber-300 border border-amber-200 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  ادامه سیاره قبلی
                </button>
              )}

              <button
                type="button"
                data-testid="onboarding-settings-privacy-btn"
                aria-label="تنظیمات و حریم خصوصی"
                onClick={() => {
                  playTactileSfxSafe('ui_tap');
                  setCacheClearFeedback(null);
                  setSettingsPrivacyTab('settings');
                  setShowSettingsPrivacyModal(true);
                }}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                <Settings className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">تنظیمات و حریم خصوصی</span>
              </button>

              {isAuthenticated ? (
                <button
                  type="button"
                  disabled={isSaving || isZoomingLaunch}
                  onClick={() => {
                    playTactileSfxSafe('ui_tap');
                    void onSignOut();
                  }}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 rounded-xl transition-colors whitespace-nowrap disabled:opacity-45 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>خروج</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={authLoading || isAuthBusy || isSaving || isZoomingLaunch}
                  onClick={() => {
                    playTactileSfxSafe('ui_tap');
                    setLocalAuthFormError(null);
                    onClearAuthError?.();
                    setShowAuthModal(true);
                  }}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 rounded-xl transition-colors whitespace-nowrap disabled:opacity-45 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                  <span>ورود</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main Focus Area: Title + <=8-word Subtitle + 2 Large Path Cards + Collapsed Advanced Accordion */}
        <main className="flex-1 max-w-2xl w-full mx-auto px-4 pt-4 sm:pt-7 pb-4 flex flex-col justify-center gap-3.5 sm:gap-5">
          {/* Short Headline + <=8-word Subtitle */}
          <div className="text-center space-y-1">
            <h1 className="text-xl sm:text-3xl font-black text-white tracking-tight [text-wrap:balance]">
              {ONBOARDING_HEADLINE_FA}
            </h1>
            <p className="text-xs sm:text-sm font-medium text-slate-200/90">
              {ONBOARDING_SUBTITLE_FA}
            </p>
          </div>

          {/* Exactly 2 Large, Clear Path Cards */}
          <div
            role="radiogroup"
            aria-label="انتخاب مسیر آفرینش سیاره"
            className="grid grid-cols-1 gap-3"
          >
            {ONBOARDING_PATH_CARDS.map((card) => {
              const isSelected = config.pathId === card.id;
              const isIranShahr = card.id === 'iran_shahr';

              return (
                <button
                  key={card.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  data-path-id={card.id}
                  onClick={() => handleSelectPath(card.id)}
                  className={`w-full min-h-[76px] text-right rounded-2xl border p-4 sm:p-5 transition-all duration-200 flex items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 active:scale-[0.99] ${
                    isSelected
                      ? isIranShahr
                        ? 'bg-[#0b2329]/92 border-teal-400 shadow-[0_0_0_1px_rgba(45,212,191,0.45),0_14px_32px_rgba(13,148,136,0.28)]'
                        : 'bg-[#17122c]/92 border-amber-300 shadow-[0_0_0_1px_rgba(252,211,77,0.45),0_14px_32px_rgba(245,158,11,0.22)]'
                      : 'bg-[#0b0918]/84 border-white/15 hover:border-white/30 hover:bg-[#120e24]/90'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="text-base sm:text-lg font-extrabold text-white leading-snug">
                      {card.titleFa}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-300/90 leading-snug">
                      {card.subtitleFa}
                    </p>
                  </div>

                  <span
                    aria-hidden="true"
                    className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
                      isSelected
                        ? isIranShahr
                          ? 'bg-teal-400 border-teal-300 text-slate-950'
                          : 'bg-amber-300 border-amber-200 text-slate-950'
                        : 'bg-white/[0.04] border-white/25 text-transparent'
                    }`}
                  >
                    <Check className="w-4 h-4 stroke-[3]" />
                  </span>
                </button>
              );
            })}
          </div>

          {/* Unboxed 1-line live summary of active defaults */}
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] sm:text-xs text-slate-300/90 px-1">
            <span>نام: {config.planetName}</span>
            <span aria-hidden="true">·</span>
            <span>{activeRaceData.name}</span>
            <span aria-hidden="true">·</span>
            <span>{activeBiome.labelFa}</span>
            <span aria-hidden="true">·</span>
            <span>{activeCore.labelFa}</span>
          </div>

          {/* Collapsible Advanced Customization Accordion (Closed by Default) */}
          <div className="rounded-2xl border border-white/12 bg-[#090714]/84 overflow-hidden">
            <button
              type="button"
              aria-expanded={isAdvancedOpen}
              aria-controls="advanced-planet-customization"
              onClick={() => {
                playTactileSfxSafe('ui_tap');
                setIsAdvancedOpen((prev) => !prev);
              }}
              className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-2 text-xs sm:text-sm font-bold text-slate-100 hover:bg-white/[0.04] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <SlidersHorizontal className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                <span className="truncate">{ONBOARDING_ADVANCED_TITLE_FA}</span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-slate-300 shrink-0 transition-transform duration-200 ${
                  isAdvancedOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {isAdvancedOpen && (
              <div
                id="advanced-planet-customization"
                className="border-t border-white/10 p-3.5 sm:p-5 space-y-5"
              >
                {/* 1. Manual Planet Name + Random Name Picker */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="planet-name-input"
                      className="text-xs sm:text-sm font-bold text-amber-100"
                    >
                      نام سیاره
                    </label>
                    <button
                      type="button"
                      onClick={handlePickRandomName}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-amber-200 bg-amber-400/12 hover:bg-amber-400/20 border border-amber-300/35 rounded-xl transition-colors"
                    >
                      <Dices className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>نام تصادفی</span>
                    </button>
                  </div>

                  <input
                    id="planet-name-input"
                    type="text"
                    maxLength={80}
                    value={config.planetName}
                    onChange={(e) => {
                      setHasCustomName(true);
                      setConfig((prev) => ({ ...prev, planetName: e.target.value }));
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="نام دلخواه سیاره را بنویسید..."
                    className="w-full min-h-[46px] px-3.5 py-2.5 text-sm font-semibold bg-[#06040e]/92 border border-white/20 rounded-xl text-white placeholder:text-slate-400/70 focus:outline-none focus:border-amber-300 focus:ring-2 focus:ring-amber-300/25"
                  />

                  <div className="flex flex-wrap items-center gap-1.5">
                    {PERSIAN_PLANET_NAME_POOL.slice(0, 6).map((suggested) => (
                      <button
                        key={suggested}
                        type="button"
                        onClick={() => {
                          setHasCustomName(true);
                          setConfig((prev) => ({ ...prev, planetName: suggested }));
                          setErrorMessage(null);
                        }}
                        className="min-h-[36px] px-2.5 py-1 text-xs rounded-lg bg-white/[0.05] hover:bg-white/12 border border-white/10 text-slate-200 transition-colors"
                      >
                        {suggested}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. Core & Biome Selectors */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="text-xs sm:text-sm font-bold text-amber-100">هسته سیاره</div>
                    <div className="grid grid-cols-1 gap-1.5">
                      {ONBOARDING_CORES.map((core) => {
                        const selected = config.coreId === core.id;
                        return (
                          <button
                            key={core.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() =>
                              setConfig((prev) => ({ ...prev, coreId: core.id }))
                            }
                            className={`min-h-[44px] text-right px-3 py-2 rounded-xl border transition-colors ${
                              selected
                                ? 'bg-amber-400/15 border-amber-300 text-white'
                                : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07]'
                            }`}
                          >
                            <div className="text-xs font-bold">{core.labelFa}</div>
                            <div className="text-[11px] text-slate-400">{core.hintFa}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs sm:text-sm font-bold text-amber-100">زیست‌بوم آغازین</div>
                    <div className="grid grid-cols-1 gap-1.5">
                      {ONBOARDING_BIOMES.map((biome) => {
                        const selected = config.biomeId === biome.id;
                        return (
                          <button
                            key={biome.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() =>
                              setConfig((prev) => ({ ...prev, biomeId: biome.id }))
                            }
                            className={`min-h-[44px] text-right px-3 py-2 rounded-xl border transition-colors ${
                              selected
                                ? 'bg-amber-400/15 border-amber-300 text-white'
                                : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07]'
                            }`}
                          >
                            <div className="text-xs font-bold">{biome.labelFa}</div>
                            <div className="text-[11px] text-slate-400">{biome.hintFa}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* 3. Race Selection (All 100 Races) */}
                <div className="space-y-3 pt-2 border-t border-white/10">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs sm:text-sm font-bold text-amber-100">
                      انتخاب نژاد ({toFaDigits(ALL_RACES.length)} نژاد)
                    </div>
                    <button
                      type="button"
                      onClick={handlePickRandomRace}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border border-amber-300/40 bg-amber-400/12 hover:bg-amber-400/20 text-amber-200 transition-colors"
                    >
                      <Dices className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>نژاد تصادفی</span>
                    </button>
                  </div>

                  <div className="relative">
                    <label htmlFor="race-search-input" className="sr-only">
                      جستجوی نژاد
                    </label>
                    <Search
                      className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="race-search-input"
                      type="text"
                      value={raceSearchQuery}
                      onChange={(e) => setRaceSearchQuery(e.target.value)}
                      placeholder="جستجوی نام نژاد..."
                      className="w-full min-h-[44px] pr-9 pl-11 py-2 text-xs sm:text-sm bg-[#06040e]/85 border border-white/15 rounded-xl text-white placeholder:text-slate-400/75 focus:outline-none focus:border-amber-300/75"
                    />
                    {raceSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setRaceSearchQuery('')}
                        aria-label="پاک کردن جستجوی نژاد"
                        className="absolute left-0.5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-300 hover:text-white"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div
                    role="tablist"
                    aria-label="فیلتر دسته‌های نژاد"
                    className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
                  >
                    {RACE_CATALOG_CATEGORY_PILLS.map((pill) => {
                      const active = selectedRaceCategory === pill.id;
                      const count =
                        pill.id === 'all'
                          ? raceCategoryCounts.total
                          : (raceCategoryCounts.byCategory[pill.id] ?? 0);
                      return (
                        <button
                          key={pill.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setSelectedRaceCategory(pill.id)}
                          className={`min-h-[44px] px-3 py-1.5 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-amber-300 text-slate-950 border-amber-300'
                              : 'bg-white/[0.05] text-slate-200 border-white/12 hover:bg-white/12'
                          }`}
                        >
                          {pill.labelFa} ({toFaDigits(count)})
                        </button>
                      );
                    })}
                  </div>

                  {filteredRaces.length === 0 ? (
                    <div className="py-5 text-center rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                      <p className="text-xs text-slate-300">نژادی یافت نشد.</p>
                      {isRaceFilterActive && (
                        <button
                          type="button"
                          onClick={() => {
                            setRaceSearchQuery('');
                            setSelectedRaceCategory('all');
                          }}
                          className="min-h-[44px] px-4 py-1.5 text-xs font-bold text-slate-950 bg-amber-300 rounded-xl"
                        >
                          نمایش همه نژادها
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="md:hidden space-y-2.5">
                        <div
                          ref={raceCarouselRef}
                          role="listbox"
                          aria-label="فهرست نژادها"
                          onScroll={() =>
                            handleCarouselScroll(
                              raceCarouselRef.current,
                              filteredRaces.length,
                              setRaceCarouselIndex,
                            )
                          }
                          className="overflow-x-auto snap-x snap-mandatory flex gap-3 no-scrollbar pb-1 touch-pan-x"
                        >
                          {filteredRaces.map((race) => renderRaceCard(race, true))}
                        </div>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <button
                            type="button"
                            disabled={!raceCarouselBounds.canPrev}
                            onClick={() =>
                              scrollCarouselToIndex(
                                raceCarouselRef.current,
                                raceCarouselBounds.safeIndex - 1,
                                filteredRaces.length,
                                setRaceCarouselIndex,
                              )
                            }
                            className="min-h-[44px] min-w-[44px] px-3 inline-flex items-center gap-1 rounded-xl bg-white/[0.07] border border-white/15 disabled:opacity-35"
                          >
                            <ChevronRight className="w-4 h-4" aria-hidden="true" />
                            <span>قبلی</span>
                          </button>
                          <span className="text-slate-300 tabular-nums">
                            {raceCarouselBounds.counterFa}
                          </span>
                          <button
                            type="button"
                            disabled={!raceCarouselBounds.canNext}
                            onClick={() =>
                              scrollCarouselToIndex(
                                raceCarouselRef.current,
                                raceCarouselBounds.safeIndex + 1,
                                filteredRaces.length,
                                setRaceCarouselIndex,
                              )
                            }
                            className="min-h-[44px] min-w-[44px] px-3 inline-flex items-center gap-1 rounded-xl bg-white/[0.07] border border-white/15 disabled:opacity-35"
                          >
                            <span>بعدی</span>
                            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      <div className="hidden md:block space-y-3">
                        <div
                          role="listbox"
                          aria-label="فهرست نژادها"
                          className="grid grid-cols-2 gap-2.5"
                        >
                          {pagedRacesDesktop.map((race) => renderRaceCard(race, false))}
                        </div>
                        {raceTotalPages > 1 && (
                          <div className="flex items-center justify-between text-xs text-slate-300">
                            <button
                              type="button"
                              disabled={safeRacePage <= 0}
                              onClick={() => setRaceDesktopPage((p) => Math.max(0, p - 1))}
                              className="min-h-[44px] px-3 inline-flex items-center gap-1 rounded-xl bg-white/[0.05] border border-white/10 disabled:opacity-35"
                            >
                              <ChevronRight className="w-4 h-4" aria-hidden="true" />
                              <span>صفحه قبل</span>
                            </button>
                            <span className="tabular-nums">
                              صفحه {toFaDigits(safeRacePage + 1)} از {toFaDigits(raceTotalPages)}
                            </span>
                            <button
                              type="button"
                              disabled={safeRacePage >= raceTotalPages - 1}
                              onClick={() =>
                                setRaceDesktopPage((p) => Math.min(raceTotalPages - 1, p + 1))
                              }
                              className="min-h-[44px] px-3 inline-flex items-center gap-1 rounded-xl bg-white/[0.05] border border-white/10 disabled:opacity-35"
                            >
                              <span>صفحه بعد</span>
                              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>

                {/* 4. Law Seed Selection (All 100 Seeds + Destiny Quiz) */}
                <div className="space-y-3 pt-2 border-t border-white/10">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs sm:text-sm font-bold text-amber-100">
                      انتخاب بذر ({toFaDigits(ALL_SEEDS.length)} بذر)
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowQuizModal(true)}
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border border-indigo-400/50 bg-indigo-500/18 hover:bg-indigo-500/28 text-indigo-100 transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>پیشنهاد هوشمند</span>
                      </button>
                      <button
                        type="button"
                        onClick={handlePickFateRandomSeed}
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border border-amber-300/40 bg-white/[0.06] hover:bg-white/12 text-amber-200 transition-colors"
                      >
                        <Dices className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>بذر تصادفی</span>
                      </button>
                    </div>
                  </div>

                  <div className="relative">
                    <label htmlFor="seed-search-input" className="sr-only">
                      جستجوی بذر
                    </label>
                    <Search
                      className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="seed-search-input"
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="جستجوی نام بذر..."
                      className="w-full min-h-[44px] pr-9 pl-11 py-2 text-xs sm:text-sm bg-[#06040e]/85 border border-white/15 rounded-xl text-white placeholder:text-slate-400/75 focus:outline-none focus:border-amber-300/75"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="پاک کردن جستجوی بذر"
                        className="absolute left-0.5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-300 hover:text-white"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div
                    role="tablist"
                    aria-label="فیلتر دسته‌های بذر"
                    className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={selectedCategory === 'ALL'}
                      onClick={() => setSelectedCategory('ALL')}
                      className={`min-h-[44px] px-3 py-1.5 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
                        selectedCategory === 'ALL'
                          ? 'bg-amber-300 text-slate-950 border-amber-300'
                          : 'bg-white/[0.05] text-slate-200 border-white/12 hover:bg-white/12'
                      }`}
                    >
                      همه ({toFaDigits(ALL_SEEDS.length)})
                    </button>
                    {SEED_CATEGORIES.map((category) => {
                      const active = selectedCategory === category;
                      return (
                        <button
                          key={category}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setSelectedCategory(category)}
                          className={`min-h-[44px] px-3 py-1.5 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-amber-300 text-slate-950 border-amber-300'
                              : 'bg-white/[0.05] text-slate-200 border-white/12 hover:bg-white/12'
                          }`}
                        >
                          {category}
                        </button>
                      );
                    })}
                  </div>

                  {filteredSeeds.length === 0 ? (
                    <div className="py-5 text-center rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                      <p className="text-xs text-slate-300">بذری یافت نشد.</p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setSelectedCategory('ALL');
                        }}
                        className="min-h-[44px] px-4 py-1.5 text-xs font-bold text-slate-950 bg-amber-300 rounded-xl"
                      >
                        نمایش همه بذرها
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="md:hidden space-y-2.5">
                        <div
                          ref={seedCarouselRef}
                          role="listbox"
                          aria-label="فهرست بذرها"
                          onScroll={() =>
                            handleCarouselScroll(
                              seedCarouselRef.current,
                              filteredSeeds.length,
                              setSeedCarouselIndex,
                            )
                          }
                          className="overflow-x-auto snap-x snap-mandatory flex gap-3 no-scrollbar pb-1 touch-pan-x"
                        >
                          {filteredSeeds.map((seed) => renderSeedCard(seed, true))}
                        </div>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <button
                            type="button"
                            disabled={!seedCarouselBounds.canPrev}
                            onClick={() =>
                              scrollCarouselToIndex(
                                seedCarouselRef.current,
                                seedCarouselBounds.safeIndex - 1,
                                filteredSeeds.length,
                                setSeedCarouselIndex,
                              )
                            }
                            className="min-h-[44px] min-w-[44px] px-3 inline-flex items-center gap-1 rounded-xl bg-white/[0.07] border border-white/15 disabled:opacity-35"
                          >
                            <ChevronRight className="w-4 h-4" aria-hidden="true" />
                            <span>قبلی</span>
                          </button>
                          <span className="text-slate-300 tabular-nums">
                            {seedCarouselBounds.counterFa}
                          </span>
                          <button
                            type="button"
                            disabled={!seedCarouselBounds.canNext}
                            onClick={() =>
                              scrollCarouselToIndex(
                                seedCarouselRef.current,
                                seedCarouselBounds.safeIndex + 1,
                                filteredSeeds.length,
                                setSeedCarouselIndex,
                              )
                            }
                            className="min-h-[44px] min-w-[44px] px-3 inline-flex items-center gap-1 rounded-xl bg-white/[0.07] border border-white/15 disabled:opacity-35"
                          >
                            <span>بعدی</span>
                            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      <div className="hidden md:block space-y-3">
                        <div
                          role="listbox"
                          aria-label="فهرست بذرها"
                          className="grid grid-cols-2 gap-2.5"
                        >
                          {pagedSeedsDesktop.map((seed) => renderSeedCard(seed, false))}
                        </div>
                        {seedTotalPages > 1 && (
                          <div className="flex items-center justify-between text-xs text-slate-300">
                            <button
                              type="button"
                              disabled={safeSeedPage <= 0}
                              onClick={() => setSeedDesktopPage((p) => Math.max(0, p - 1))}
                              className="min-h-[44px] px-3 inline-flex items-center gap-1 rounded-xl bg-white/[0.05] border border-white/10 disabled:opacity-35"
                            >
                              <ChevronRight className="w-4 h-4" aria-hidden="true" />
                              <span>صفحه قبل</span>
                            </button>
                            <span className="tabular-nums">
                              صفحه {toFaDigits(safeSeedPage + 1)} از {toFaDigits(seedTotalPages)}
                            </span>
                            <button
                              type="button"
                              disabled={safeSeedPage >= seedTotalPages - 1}
                              onClick={() =>
                                setSeedDesktopPage((p) => Math.min(seedTotalPages - 1, p + 1))
                              }
                              className="min-h-[44px] px-3 inline-flex items-center gap-1 rounded-xl bg-white/[0.05] border border-white/10 disabled:opacity-35"
                            >
                              <span>صفحه بعد</span>
                              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {(errorMessage || authError) && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-950/85 border border-red-500/60 text-red-100 text-xs sm:text-sm"
            >
              {errorMessage || authError}
            </div>
          )}
        </main>

        {/* Sticky Bottom CTA Bar: Thumb-ready, >=48px, High Contrast, Safe-Area Aware */}
        <footer
          aria-label="دکمه شروع آفرینش"
          className="sticky bottom-0 z-30 w-full border-t border-white/12 bg-slate-950/92 backdrop-blur-md px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          <div className="max-w-2xl mx-auto">
            <button
              type="button"
              disabled={!validation.isValid || isSaving || isZoomingLaunch}
              onClick={() => {
                void handleConfirmAndStart();
              }}
              className="w-full min-h-[48px] h-12 sm:h-[52px] inline-flex items-center justify-center gap-2 px-6 py-3 text-base font-black text-slate-950 rounded-xl transition-all duration-200 whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white hover:brightness-110 active:scale-[0.98]"
              style={{
                background:
                  config.pathId === 'iran_shahr'
                    ? 'linear-gradient(135deg, #FDE047 0%, #F59E0B 65%, #14B8A6 100%)'
                    : `linear-gradient(135deg, #FEF08A 0%, #F59E0B 60%, ${activeSeedTheme.accentHex} 100%)`,
                boxShadow: '0 8px 26px rgba(245, 158, 11, 0.4)',
              }}
            >
              <Compass className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>
                {isZoomingLaunch || isSaving
                  ? ONBOARDING_LAUNCHING_CTA_FA
                  : ONBOARDING_PRIMARY_CTA_FA}
              </span>
            </button>
          </div>
        </footer>
      </div>

      {/* 3-Question Destiny Recommender Modal (inside Advanced Customization) */}
      {showQuizModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain"
          role="dialog"
          aria-modal="true"
          aria-labelledby="destiny-quiz-modal-title"
          onClick={() => setShowQuizModal(false)}
        >
          <div
            className="max-w-2xl w-full max-h-[90dvh] my-auto overflow-y-auto overscroll-contain bg-[#0e0a1f] border border-white/15 rounded-2xl p-4 sm:p-6 shadow-[0_24px_64px_rgba(0,0,0,0.75)] space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <Sparkles className="w-5 h-5 text-amber-300 shrink-0" aria-hidden="true" />
                <h2
                  id="destiny-quiz-modal-title"
                  className="text-base sm:text-lg font-extrabold text-white truncate"
                >
                  پیشنهاد هوشمند با ۳ سؤال سرنوشت
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowQuizModal(false)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-white/8 hover:bg-white/15 text-slate-200 border border-white/10 shrink-0"
                aria-label="بستن"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-5">
              <div className="space-y-2">
                <div className="text-xs sm:text-sm font-bold text-amber-200">
                  ۱. {CREATION_GOAL_QUESTION.question}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {CREATION_GOAL_QUESTION.choices.map((choice) => {
                    const selected = goal === choice.value;
                    return (
                      <button
                        key={choice.value}
                        type="button"
                        onClick={() => setGoal(choice.value)}
                        className={`min-h-[44px] text-right p-3 rounded-xl border transition-colors ${
                          selected
                            ? 'bg-amber-400/15 border-amber-300 text-white'
                            : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07]'
                        }`}
                      >
                        <div className="text-xs font-bold">{choice.label}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                          {choice.hint}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs sm:text-sm font-bold text-amber-200">
                  ۲. {ENEMY_RESPONSE_QUESTION.question}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ENEMY_RESPONSE_QUESTION.choices.map((choice) => {
                    const selected = enemyResponse === choice.value;
                    return (
                      <button
                        key={choice.value}
                        type="button"
                        onClick={() => setEnemyResponse(choice.value)}
                        className={`min-h-[44px] text-right p-3 rounded-xl border transition-colors ${
                          selected
                            ? 'bg-amber-400/15 border-amber-300 text-white'
                            : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07]'
                        }`}
                      >
                        <div className="text-xs font-bold">{choice.label}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                          {choice.hint}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs sm:text-sm font-bold text-amber-200">
                  ۳. {POWER_SOURCE_QUESTION.question}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {POWER_SOURCE_QUESTION.choices.map((choice) => {
                    const selected = powerSource === choice.value;
                    return (
                      <button
                        key={choice.value}
                        type="button"
                        onClick={() => setPowerSource(choice.value)}
                        className={`min-h-[44px] text-right p-3 rounded-xl border transition-colors ${
                          selected
                            ? 'bg-amber-400/15 border-amber-300 text-white'
                            : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07]'
                        }`}
                      >
                        <div className="text-xs font-bold">{choice.label}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                          {choice.hint}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => setShowQuizModal(false)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-200 bg-white/[0.06] hover:bg-white/12 border border-white/12 rounded-xl"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={handleApplyDestinyQuiz}
                className="min-h-[44px] px-5 py-2 text-xs font-extrabold text-slate-950 bg-amber-300 hover:bg-amber-200 rounded-xl"
              >
                اعمال بذر پیشنهادی
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Optional Account Modal (Only opened if user explicitly taps Login in Header) */}
      {showAuthModal && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain"
          role="dialog"
          aria-modal="true"
          aria-labelledby="apk-auth-modal-title"
          onClick={() => {
            if (!isAuthBusy) setShowAuthModal(false);
          }}
        >
          <div
            className="max-w-md w-full my-auto bg-[#0e0a1f] border border-white/15 rounded-2xl p-4 sm:p-6 shadow-[0_24px_64px_rgba(0,0,0,0.8)] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div className="min-w-0">
                <h2
                  id="apk-auth-modal-title"
                  className="text-base sm:text-lg font-extrabold text-white truncate"
                >
                  ورود به حساب کاربری
                </h2>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  بازیابی پیشرفت ذخیره‌شده روی حساب شما
                </p>
              </div>
              <button
                type="button"
                disabled={isAuthBusy}
                onClick={() => setShowAuthModal(false)}
                aria-label="بستن پنجره ورود"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-white/[0.07] hover:bg-white/15 text-slate-200 border border-white/10 shrink-0 disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!isNativeApk && (
              <>
                <button
                  type="button"
                  disabled={authLoading || isAuthBusy}
                  onClick={async () => {
                    playTactileSfxSafe('ui_tap');
                    setLocalAuthFormError(null);
                    onClearAuthError?.();
                    setIsAuthBusy(true);
                    try {
                      await onSignIn();
                    } finally {
                      if (isMountedRef.current) setIsAuthBusy(false);
                    }
                  }}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-slate-950 bg-amber-300 hover:bg-amber-200 rounded-xl transition-colors disabled:opacity-50"
                >
                  <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>ورود سریع با حساب گوگل</span>
                </button>

                <div className="flex items-center gap-3 text-[11px] text-slate-400">
                  <span className="flex-1 h-px bg-white/10" />
                  <span>یا ورود با ایمیل</span>
                  <span className="flex-1 h-px bg-white/10" />
                </div>
              </>
            )}

            <div
              role="tablist"
              aria-label="انتخاب نوع ورود با ایمیل"
              className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-white/[0.04] border border-white/10"
            >
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'login'}
                disabled={isAuthBusy}
                onClick={() => {
                  setAuthMode('login');
                  setLocalAuthFormError(null);
                  onClearAuthError?.();
                }}
                className={`min-h-[44px] rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                  authMode === 'login'
                    ? 'bg-amber-300 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                ورود
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'register'}
                disabled={isAuthBusy}
                onClick={() => {
                  setAuthMode('register');
                  setLocalAuthFormError(null);
                  onClearAuthError?.();
                }}
                className={`min-h-[44px] rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                  authMode === 'register'
                    ? 'bg-amber-300 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                ساخت حساب جدید
              </button>
            </div>

            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                if (isAuthBusy) return;
                const validationResult = validateEmailPasswordInput(
                  emailInput,
                  passwordInput,
                  authMode,
                );
                if (!validationResult.ok) {
                  setLocalAuthFormError(validationResult.errorFa);
                  return;
                }
                setLocalAuthFormError(null);
                onClearAuthError?.();
                if (!onEmailPasswordAuth) return;
                setIsAuthBusy(true);
                try {
                  const ok = await onEmailPasswordAuth({
                    email: emailInput,
                    password: passwordInput,
                    mode: authMode,
                  });
                  if (ok && isMountedRef.current) {
                    setShowAuthModal(false);
                  }
                } finally {
                  if (isMountedRef.current) setIsAuthBusy(false);
                }
              }}
            >
              <div className="space-y-1.5">
                <label htmlFor="apk-auth-email" className="block text-xs font-bold text-slate-200">
                  ایمیل
                </label>
                <input
                  id="apk-auth-email"
                  type="email"
                  dir="ltr"
                  autoComplete="email"
                  value={emailInput}
                  onChange={(e) => {
                    setEmailInput(e.target.value);
                    if (localAuthFormError) setLocalAuthFormError(null);
                  }}
                  placeholder="name@example.com"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-[#06040e] border border-white/20 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-300"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="apk-auth-password"
                  className="block text-xs font-bold text-slate-200"
                >
                  رمز عبور (حداقل ۶ کاراکتر)
                </label>
                <div className="relative flex items-center">
                  <input
                    id="apk-auth-password"
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                    value={passwordInput}
                    onChange={(e) => {
                      setPasswordInput(e.target.value);
                      if (localAuthFormError) setLocalAuthFormError(null);
                    }}
                    placeholder="••••••"
                    className="w-full min-h-[44px] pl-12 pr-3.5 py-2 text-sm bg-[#06040e] border border-white/20 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-300"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
                    className="absolute left-1 min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-400 hover:text-white rounded-lg"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {(localAuthFormError || authError) && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-950/85 border border-red-500/60 text-red-100 text-xs leading-relaxed"
                >
                  {localAuthFormError || authError}
                </div>
              )}

              <button
                type="submit"
                disabled={isAuthBusy || authLoading}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-extrabold text-slate-950 bg-amber-300 hover:bg-amber-200 rounded-xl transition-colors disabled:opacity-50"
              >
                <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {isAuthBusy
                    ? 'در حال ارتباط...'
                    : authMode === 'register'
                      ? 'ساخت حساب جدید'
                      : 'ورود با ایمیل'}
                </span>
              </button>
            </form>

            {onGuestSignIn && (
              <div className="pt-3 border-t border-white/10">
                <button
                  type="button"
                  disabled={isAuthBusy || authLoading}
                  onClick={async () => {
                    playTactileSfxSafe('ui_tap');
                    setLocalAuthFormError(null);
                    onClearAuthError?.();
                    setIsAuthBusy(true);
                    try {
                      await onGuestSignIn();
                      if (isMountedRef.current) setShowAuthModal(false);
                    } finally {
                      if (isMountedRef.current) setIsAuthBusy(false);
                    }
                  }}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-emerald-100 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 rounded-xl transition-colors disabled:opacity-50"
                >
                  <UserCheck className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                  <span>ادامه در حالت مهمان</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Settings & Privacy Policy Modal (Accessible right from Start Screen) */}
      {showSettingsPrivacyModal && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 bg-black/82 flex items-center justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain safe-area-top safe-area-bottom safe-area-x"
          role="dialog"
          aria-modal="true"
          aria-labelledby="onboarding-settings-privacy-title"
          onClick={() => setShowSettingsPrivacyModal(false)}
        >
          <div
            className="max-w-lg w-full max-h-[88dvh] my-auto overflow-y-auto overscroll-contain bg-[#0e0a1f] border border-amber-400/35 rounded-2xl p-4 sm:p-5 space-y-4 text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div className="min-w-0">
                <h2
                  id="onboarding-settings-privacy-title"
                  className="text-base font-extrabold text-amber-200 truncate"
                >
                  تنظیمات و حریم خصوصی
                </h2>
                <p className="text-[11px] text-slate-400">تکوین: معمار سیارات — نسخه ۱.۰</p>
              </div>
              <button
                type="button"
                onClick={() => setShowSettingsPrivacyModal(false)}
                aria-label="بستن تنظیمات و حریم خصوصی"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-white/[0.07] hover:bg-white/15 border border-white/10 text-slate-200 shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              role="tablist"
              aria-label="تب‌های تنظیمات و حریم خصوصی"
              className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-950/80 border border-white/10"
            >
              <button
                type="button"
                role="tab"
                aria-selected={settingsPrivacyTab === 'settings'}
                onClick={() => setSettingsPrivacyTab('settings')}
                className={`min-h-[44px] rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  settingsPrivacyTab === 'settings'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Settings className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>تنظیمات</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={settingsPrivacyTab === 'privacy'}
                onClick={() => setSettingsPrivacyTab('privacy')}
                className={`min-h-[44px] rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  settingsPrivacyTab === 'privacy'
                    ? 'bg-emerald-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>حریم خصوصی</span>
              </button>
            </div>

            {settingsPrivacyTab === 'settings' ? (
              <div className="space-y-3">
                <button
                  type="button"
                  role="switch"
                  aria-checked={reducedMotionEnabled}
                  onClick={() => {
                    const next = !reducedMotionEnabled;
                    setReducedMotionEnabled(next);
                    persistReducedMotionPreference(next);
                  }}
                  className={`min-h-[44px] w-full flex items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-bold transition cursor-pointer ${
                    reducedMotionEnabled
                      ? 'border-amber-400/60 bg-amber-500/15 text-amber-100'
                      : 'border-white/15 bg-slate-900/80 text-slate-200'
                  }`}
                >
                  <span>کاهش حرکت و انیمیشن (Reduced Motion)</span>
                  <span className="shrink-0 rounded-md border border-current/30 px-2 py-0.5 text-[11px] font-extrabold">
                    {reducedMotionEnabled ? 'فعال' : 'خاموش'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next: 'high' | 'medium' | 'low' =
                      onboardingGraphicsQuality === 'high'
                        ? 'medium'
                        : onboardingGraphicsQuality === 'medium'
                          ? 'low'
                          : 'high';
                    setOnboardingGraphicsQuality(next);
                    try {
                      if (typeof window !== 'undefined' && window.localStorage) {
                        window.localStorage.setItem('takvin_graphics_quality', next);
                      }
                    } catch {
                      // Ignore storage error
                    }
                  }}
                  className="min-h-[44px] w-full flex items-center justify-between gap-2.5 rounded-xl border border-sky-500/35 bg-slate-900/80 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-sky-100 cursor-pointer"
                >
                  <span>کیفیت گرافیک سه‌بعدی</span>
                  <span className="shrink-0 rounded-md border border-sky-400/40 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-extrabold">
                    {onboardingGraphicsQuality === 'high'
                      ? 'بالا'
                      : onboardingGraphicsQuality === 'medium'
                        ? 'متوسط'
                        : 'پایین (موبایل)'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const res = clearTemporaryAppCaches();
                    setCacheClearFeedback(res.messageFa);
                  }}
                  className="min-h-[44px] w-full flex items-center justify-center gap-2 rounded-xl border border-cyan-500/35 bg-cyan-950/35 hover:bg-cyan-950/55 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-cyan-100 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>پاک‌سازی کش موقت (بدون حذف سیو)</span>
                </button>

                {cacheClearFeedback && (
                  <div
                    role="status"
                    className="rounded-xl border border-emerald-400/40 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-100 leading-relaxed"
                  >
                    {cacheClearFeedback}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setSettingsPrivacyTab('privacy')}
                  className="min-h-[44px] w-full flex items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-slate-900/80 px-3.5 py-2.5 text-xs font-bold text-emerald-200 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>مطالعه سیاست حریم خصوصی</span>
                </button>
              </div>
            ) : (
              <PrivacyPolicyContent language="fa" />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
