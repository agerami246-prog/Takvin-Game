import React, {
  Component,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  createGlbLazyAssetLoader,
  normalizeGlbAssetPath,
  resolveGlbLoaderThermalPolicy,
  type GlbLazyAssetLoader,
  type GlbLoadPayload,
  type GlbLoadPriority,
  type GlbLoaderStats,
} from '../utils/glbLazyAssetLoaderEngine';
import {
  resolveInitialThermalProfile,
  THERMAL_PROFILE_CHANGE_EVENT,
} from '../utils/planetThermalRuntimeBridge';
import type { DisposableResource } from '../utils/sharedRaceAssetCacheEngine';
import { isThermalPresetId, type ThermalPresetId } from '../utils/thermalPerformanceEngine';

export interface SafeGLTFBounds {
  width: number;
  height: number;
  depth: number;
  minY: number;
  maxY: number;
  computedScale: number;
}

export interface SafeGLTFModelProps {
  /** مسیر فایل .glb یا .gltf (مثلاً /models/citadel_ancient.glb) */
  url: string;
  /** کامپوننت یا مش جایگزین در صورت خطا در بارگذاری یا نبود فایل */
  fallback?: React.ReactNode;
  /** کامپوننت جایگزین هنگام بارگذاری (در صورت نبود، از fallback استفاده می‌شود) */
  loadingFallback?: React.ReactNode;
  /** موقعیت محلی مدل */
  position?: [number, number, number];
  /** چرخش محلی مدل */
  rotation?: [number, number, number];
  /** مقیاس مدل (عددی یا برداری) */
  scale?: number | [number, number, number];
  /** فعال‌سازی سایه‌افکنی روی تمام مش‌های داخلی */
  castShadow?: boolean;
  /** فعال‌سازی دریافت سایه روی تمام مش‌های داخلی */
  receiveShadow?: boolean;
  /** قفل کردن دقیق کف مدل روی Y=0 و مرکزیت X/Z */
  alignBottomToZero?: boolean;
  /** مرکزیت افقی X/Z بدون تغییر محور Y */
  centerXZ?: boolean;
  /** مقیاس خودکار یکنواخت برای رسیدن بیشینه عرض/عمق افقی به این مقدار */
  targetHorizontalSpan?: number;
  /** مقیاس خودکار یکنواخت برای رسیدن ارتفاع کل مدل (محور Y) به این مقدار */
  targetHeight?: number;
  /** کلون مستقل متریال‌های تمام مش‌ها برای رنگ‌آمیزی و درخشش اختصاصی بدون تداخل بین نمونه‌ها */
  cloneMaterials?: boolean;
  /** نام نودهایی که باید پیش از رندر و محاسبه باکس حذف شوند (مثل زمین اضافی داخل فایل) */
  hiddenNodeNames?: ReadonlyArray<string>;
  /** گزارش ابعاد محاسبه‌شده پس از اعمال مقیاس */
  onBoundsComputed?: (bounds: SafeGLTFBounds) => void;
  /** فراخوانی پس از آماده‌سازی صحنه کلون‌شده برای اعمال متریال اختصاصی یا اتصال انیمیشن زیرنودها */
  onSceneReady?: (
    clonedScene: THREE.Object3D,
    bounds: SafeGLTFBounds,
    animations?: ReadonlyArray<THREE.AnimationClip>,
  ) => void;
  /** اولویت بارگذاری در صف تنبل و بودجه حرارتی */
  priority?: GlbLoadPriority;
  /** پروفایل حرارتی اختیاری برای اعمال بودجه .glb */
  thermalPresetId?: ThermalPresetId;
}

interface LoadedGlbBundle extends DisposableResource {
  readonly scene: THREE.Object3D;
  readonly animations: ReadonlyArray<THREE.AnimationClip>;
  retain: () => () => void;
}

const EMPTY_ANIMATION_CLIPS: ReadonlyArray<THREE.AnimationClip> = Object.freeze([]);
const HARD_MAX_GLB_FILE_KB = 500;
const TEXTURE_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'aoMap',
  'alphaMap',
  'bumpMap',
  'envMap',
  'displacementMap',
  'lightMap',
] as const;

let sharedGltfLoader: GLTFLoader | null = null;
let sharedLazyAssetLoader: GlbLazyAssetLoader<LoadedGlbBundle> | null = null;
let thermalPresetSynced = false;

function getSharedGltfParser(): GLTFLoader {
  if (!sharedGltfLoader) {
    sharedGltfLoader = new GLTFLoader();
  }
  return sharedGltfLoader;
}

function disposeMaterialAndTextures(material: THREE.Material): void {
  const matRecord = material as unknown as Record<string, unknown>;
  for (let i = 0; i < TEXTURE_SLOTS.length; i += 1) {
    const tex = matRecord[TEXTURE_SLOTS[i]];
    if (tex && typeof (tex as THREE.Texture).dispose === 'function') {
      try {
        (tex as THREE.Texture).dispose();
      } catch {
        // Ignore already-disposed textures
      }
    }
  }
  try {
    material.dispose();
  } catch {
    // Ignore already-disposed materials
  }
}

function disposeObject3DResources(root: THREE.Object3D): void {
  if (!root || typeof root.traverse !== 'function') {
    return;
  }
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      try {
        mesh.geometry.dispose();
      } catch {
        // Ignore already-disposed geometries
      }
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        for (let i = 0; i < mesh.material.length; i += 1) {
          const mat = mesh.material[i];
          if (mat) {
            disposeMaterialAndTextures(mat);
          }
        }
      } else {
        disposeMaterialAndTextures(mesh.material);
      }
    }
  });
}

function createLoadedGlbBundle(
  scene: THREE.Object3D,
  animations: ReadonlyArray<THREE.AnimationClip>,
): LoadedGlbBundle {
  let activeUsers = 0;
  let disposeRequested = false;
  let disposed = false;

  const finalizeDispose = (): void => {
    if (disposed || activeUsers > 0 || !disposeRequested) {
      return;
    }
    disposed = true;
    disposeObject3DResources(scene);
  };

  return {
    scene,
    animations,
    retain: () => {
      activeUsers += 1;
      let released = false;
      return () => {
        if (released) return;
        released = true;
        activeUsers = Math.max(0, activeUsers - 1);
        finalizeDispose();
      };
    },
    dispose: () => {
      disposeRequested = true;
      finalizeDispose();
    },
  };
}

function measureGlbComplexity(root: THREE.Object3D): { triangles: number; drawCalls: number } {
  let triangles = 0;
  let drawCalls = 0;

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    drawCalls += Array.isArray(mesh.material) ? Math.max(1, mesh.material.length) : 1;
    const geom = mesh.geometry;
    if (!geom) return;

    if (geom.index) {
      triangles += Math.floor(geom.index.count / 3);
    } else {
      const posAttr = geom.attributes?.position;
      if (posAttr) {
        triangles += Math.floor(posAttr.count / 3);
      }
    }
  });

  return { triangles, drawCalls };
}

function resolveResourceBasePath(url: string): string {
  const cleanPath = url.split(/[?#]/)[0] ?? '';
  const lastSlash = cleanPath.lastIndexOf('/');
  return lastSlash >= 0 ? cleanPath.slice(0, lastSlash + 1) : '';
}

async function fetchAndParseGlbAsset(path: string): Promise<GlbLoadPayload<LoadedGlbBundle>> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    throw new Error('Browser fetch is unavailable in current environment');
  }

  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} while loading ${path}`);
  }

  const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
  if (contentType.includes('text/html')) {
    throw new Error(`Received HTML fallback instead of GLB binary for ${path}`);
  }

  const buffer = await response.arrayBuffer();
  const fileSizeKb = buffer.byteLength / 1024;

  // Short-circuit before heavy binary parsing if file clearly exceeds the universal 500 KB cap
  if (!Number.isFinite(fileSizeKb) || fileSizeKb <= 0 || fileSizeKb > HARD_MAX_GLB_FILE_KB) {
    return {
      asset: {
        scene: new THREE.Group(),
        animations: EMPTY_ANIMATION_CLIPS,
        retain: () => () => {},
        dispose: () => {},
      },
      fileSizeKb,
      triangles: 0,
      drawCalls: 0,
    };
  }

  const basePath = resolveResourceBasePath(path);
  const gltf = await new Promise<{ scene: THREE.Object3D; animations?: THREE.AnimationClip[] }>(
    (resolve, reject) => {
      getSharedGltfParser().parse(
        buffer,
        basePath,
        (parsed) => resolve(parsed),
        (err) => reject(err instanceof Error ? err : new Error(String(err))),
      );
    },
  );

  const scene = gltf?.scene;
  if (!scene) {
    throw new Error(`Parsed GLB contained no scene for ${path}`);
  }

  const animations =
    Array.isArray(gltf.animations) && gltf.animations.length > 0
      ? gltf.animations
      : EMPTY_ANIMATION_CLIPS;
  const { triangles, drawCalls } = measureGlbComplexity(scene);

  return {
    asset: createLoadedGlbBundle(scene, animations),
    fileSizeKb,
    triangles,
    drawCalls,
  };
}

/**
 * Returns the shared lazy `.glb` loader controller without side effects on import.
 */
export function getSharedGlbLazyLoader(): GlbLazyAssetLoader<LoadedGlbBundle> {
  if (!sharedLazyAssetLoader) {
    sharedLazyAssetLoader = createGlbLazyAssetLoader<LoadedGlbBundle>({
      presetId: 'balanced',
      loaderFn: fetchAndParseGlbAsset,
    });
  }
  return sharedLazyAssetLoader;
}

function syncSharedLoaderThermalPresetOnce(): ThermalPresetId {
  const loader = getSharedGlbLazyLoader();
  if (!thermalPresetSynced && typeof window !== 'undefined') {
    thermalPresetSynced = true;
    const initialProfile = resolveInitialThermalProfile();
    loader.setThermalPreset(initialProfile.presetId);
    return initialProfile.presetId;
  }
  return resolveInitialThermalProfile().presetId;
}

/** Returns live cache/queue statistics for the shared lazy `.glb` loader. */
export function getSharedGlbLazyLoaderStats(): GlbLoaderStats {
  return getSharedGlbLazyLoader().getStats();
}

/** Disposes all cached `.glb` GPU resources cleanly during teardown. */
export function disposeSharedGlbLazyLoader(): number {
  if (!sharedLazyAssetLoader) {
    return 0;
  }
  return sharedLazyAssetLoader.disposeAll();
}

interface SafeGLTFErrorBoundaryProps {
  url: string;
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

interface SafeGLTFErrorBoundaryState {
  hasError: boolean;
}

class SafeGLTFErrorBoundary extends Component<
  SafeGLTFErrorBoundaryProps,
  SafeGLTFErrorBoundaryState
> {
  state: SafeGLTFErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): SafeGLTFErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.warn(`[SafeGLTFModel] Could not render model "${this.props.url}", falling back:`, error);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return this.props.fallback ?? null;
    }
    return this.props.children;
  }
}

interface InnerPreparedGLTFMeshProps {
  scene: THREE.Object3D;
  animations: ReadonlyArray<THREE.AnimationClip>;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number | [number, number, number];
  castShadow: boolean;
  receiveShadow: boolean;
  alignBottomToZero: boolean;
  centerXZ: boolean;
  targetHorizontalSpan?: number;
  targetHeight?: number;
  cloneMaterials: boolean;
  hiddenKey: string;
  onBoundsComputed?: (bounds: SafeGLTFBounds) => void;
  onSceneReady?: (
    clonedScene: THREE.Object3D,
    bounds: SafeGLTFBounds,
    animations?: ReadonlyArray<THREE.AnimationClip>,
  ) => void;
}

const InnerPreparedGLTFMesh: React.FC<InnerPreparedGLTFMeshProps> = ({
  scene,
  animations,
  position,
  rotation,
  scale,
  castShadow,
  receiveShadow,
  alignBottomToZero,
  centerXZ,
  targetHorizontalSpan,
  targetHeight,
  cloneMaterials,
  hiddenKey,
  onBoundsComputed,
  onSceneReady,
}) => {
  const safeAnimations = animations ?? EMPTY_ANIMATION_CLIPS;
  const onSceneReadyRef = useRef(onSceneReady);
  onSceneReadyRef.current = onSceneReady;
  const onBoundsComputedRef = useRef(onBoundsComputed);
  onBoundsComputedRef.current = onBoundsComputed;

  const scaleKey = Array.isArray(scale) ? `${scale[0]}_${scale[1]}_${scale[2]}` : `${scale}`;

  const prepared = useMemo(() => {
    const cloned = scene.clone(true);
    const clonedMaterialList: THREE.Material[] = [];

    if (hiddenKey) {
      const hiddenSet = new Set(hiddenKey.split('|').filter(Boolean));
      const nodesToRemove: THREE.Object3D[] = [];
      cloned.traverse((obj) => {
        if (obj.name && hiddenSet.has(obj.name)) {
          nodesToRemove.push(obj);
        }
      });
      for (const node of nodesToRemove) {
        node.parent?.remove(node);
      }
    }

    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = castShadow;
        mesh.receiveShadow = receiveShadow;

        if (cloneMaterials && mesh.material) {
          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map((mat) => {
              const copy = mat.clone();
              clonedMaterialList.push(copy);
              return copy;
            });
          } else {
            const copy = mesh.material.clone();
            clonedMaterialList.push(copy);
            mesh.material = copy;
          }
        }
      }
    });

    cloned.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    const isValidBox = !box.isEmpty();

    if (isValidBox) {
      box.getSize(size);
      box.getCenter(center);
    }

    let autoScale = 1;
    if (
      targetHeight !== undefined &&
      targetHeight > 0 &&
      Number.isFinite(size.y) &&
      size.y > 0.0001
    ) {
      autoScale = targetHeight / size.y;
    } else if (
      targetHorizontalSpan !== undefined &&
      targetHorizontalSpan > 0 &&
      Number.isFinite(Math.max(size.x, size.z)) &&
      Math.max(size.x, size.z) > 0.0001
    ) {
      autoScale = targetHorizontalSpan / Math.max(size.x, size.z);
    }

    const offset: [number, number, number] = isValidBox
      ? [
          alignBottomToZero || centerXZ ? (Number.isFinite(center.x) ? -center.x : 0) : 0,
          alignBottomToZero ? (Number.isFinite(box.min.y) ? -box.min.y : 0) : 0,
          alignBottomToZero || centerXZ ? (Number.isFinite(center.z) ? -center.z : 0) : 0,
        ]
      : [0, 0, 0];

    const finalScale: number | [number, number, number] = Array.isArray(scale)
      ? [scale[0] * autoScale, scale[1] * autoScale, scale[2] * autoScale]
      : scale * autoScale;

    const scaleX = Array.isArray(finalScale) ? finalScale[0] : finalScale;
    const scaleY = Array.isArray(finalScale) ? finalScale[1] : finalScale;
    const scaleZ = Array.isArray(finalScale) ? finalScale[2] : finalScale;

    const bounds: SafeGLTFBounds = {
      width: size.x * Math.abs(scaleX),
      height: size.y * Math.abs(scaleY),
      depth: size.z * Math.abs(scaleZ),
      minY: (isValidBox ? box.min.y + offset[1] : 0) * scaleY,
      maxY: (isValidBox ? box.max.y + offset[1] : 0) * scaleY,
      computedScale: autoScale,
    };

    return {
      cloned,
      clonedMaterialList,
      offset,
      finalScale,
      bounds,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    scene,
    hiddenKey,
    castShadow,
    receiveShadow,
    alignBottomToZero,
    centerXZ,
    targetHorizontalSpan,
    targetHeight,
    cloneMaterials,
    scaleKey,
  ]);

  useLayoutEffect(() => {
    onSceneReadyRef.current?.(prepared.cloned, prepared.bounds, safeAnimations);
  }, [prepared.cloned, prepared.bounds, safeAnimations]);

  useEffect(() => {
    onBoundsComputedRef.current?.(prepared.bounds);
  }, [prepared.bounds]);

  useEffect(() => {
    const mats = prepared.clonedMaterialList;
    return () => {
      for (let i = 0; i < mats.length; i += 1) {
        mats[i].dispose();
      }
    };
  }, [prepared.clonedMaterialList]);

  return (
    <group position={position} rotation={rotation} scale={prepared.finalScale}>
      <primitive object={prepared.cloned} position={prepared.offset} />
    </group>
  );
};

/**
 * کامپوننت کمکی و ایمن برای بارگذاری تنبل و هوشمند فایل‌های سه‌بعدی .glb:
 * - بارگذاری درخواستی با صف اولویت‌دار و حذف درخواست‌های هم‌زمان تکراری
 * - کنترل بودجه حرارتی (سقف ۵۰۰ کیلوبایت، مثلث‌ها و draw calls) و کش هوشمند LRU
 * - کلون مستقل صحنه و متریال‌ها (cloneMaterials) و آزادسازی حافظه هنگام unmount
 * - جایگزینی خودکار با مش رویه‌ای (fallback) در حالت آفلاین، خطای ۴۰۴ یا فایل‌های سنگین
 */
export const SafeGLTFModel: React.FC<SafeGLTFModelProps> = ({
  url,
  fallback = null,
  loadingFallback,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  castShadow = true,
  receiveShadow = true,
  alignBottomToZero = false,
  centerXZ = false,
  targetHorizontalSpan,
  targetHeight,
  cloneMaterials = false,
  hiddenNodeNames,
  onBoundsComputed,
  onSceneReady,
  priority = 'normal',
  thermalPresetId,
}) => {
  const hiddenKey = hiddenNodeNames && hiddenNodeNames.length > 0 ? hiddenNodeNames.join('|') : '';
  const suspenseFallback = loadingFallback !== undefined ? loadingFallback : fallback;
  const normalizedUrl = normalizeGlbAssetPath(url);

  const [loadedBundle, setLoadedBundle] = useState<LoadedGlbBundle | null>(() => {
    if (!normalizedUrl) return null;
    return getSharedGlbLazyLoader().getCached(normalizedUrl)?.asset ?? null;
  });
  const [loadPhase, setLoadPhase] = useState<'loading' | 'ready' | 'fallback'>(() => {
    if (!normalizedUrl) return 'fallback';
    const cached = getSharedGlbLazyLoader().getCached(normalizedUrl);
    return cached ? 'ready' : 'loading';
  });

  useEffect(() => {
    const loader = getSharedGlbLazyLoader();
    if (isThermalPresetId(thermalPresetId)) {
      loader.setThermalPreset(thermalPresetId);
    } else {
      syncSharedLoaderThermalPresetOnce();
    }

    if (typeof window === 'undefined') {
      return;
    }

    const handleThermalChange = (event: Event): void => {
      if (isThermalPresetId(thermalPresetId)) return;
      const customEvent = event as CustomEvent<ThermalPresetId>;
      if (isThermalPresetId(customEvent?.detail)) {
        loader.setThermalPreset(customEvent.detail);
      } else {
        const currentProfile = resolveInitialThermalProfile();
        loader.setThermalPreset(currentProfile.presetId);
      }
    };

    window.addEventListener(THERMAL_PROFILE_CHANGE_EVENT, handleThermalChange);
    return () => {
      window.removeEventListener(THERMAL_PROFILE_CHANGE_EVENT, handleThermalChange);
    };
  }, [thermalPresetId]);

  useEffect(() => {
    if (!normalizedUrl) {
      setLoadedBundle(null);
      setLoadPhase('fallback');
      return;
    }

    const loader = getSharedGlbLazyLoader();
    const cached = loader.getCached(normalizedUrl);
    if (cached) {
      setLoadedBundle(cached.asset);
      setLoadPhase('ready');
    } else {
      setLoadedBundle(null);
      setLoadPhase('loading');
    }

    let cancelled = false;
    void loader
      .requestAsset(normalizedUrl, {
        priority,
        presetId: thermalPresetId,
      })
      .then((result) => {
        if (cancelled) return;
        if (result.status === 'ready' && result.asset) {
          setLoadedBundle(result.asset);
          setLoadPhase('ready');
        } else {
          setLoadedBundle(null);
          setLoadPhase('fallback');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [normalizedUrl, priority, thermalPresetId]);

  useEffect(() => {
    if (!loadedBundle) return;
    return loadedBundle.retain();
  }, [loadedBundle]);

  if (loadPhase === 'ready' && loadedBundle) {
    return (
      <SafeGLTFErrorBoundary key={url} url={url} fallback={fallback}>
        <InnerPreparedGLTFMesh
          scene={loadedBundle.scene}
          animations={loadedBundle.animations}
          position={position}
          rotation={rotation}
          scale={scale}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
          alignBottomToZero={alignBottomToZero}
          centerXZ={centerXZ}
          targetHorizontalSpan={targetHorizontalSpan}
          targetHeight={targetHeight}
          cloneMaterials={cloneMaterials}
          hiddenKey={hiddenKey}
          onBoundsComputed={onBoundsComputed}
          onSceneReady={onSceneReady}
        />
      </SafeGLTFErrorBoundary>
    );
  }

  if (loadPhase === 'loading') {
    return <>{suspenseFallback}</>;
  }

  return <>{fallback}</>;
};

export interface PreloadSafeGLTFOptions {
  readonly priority?: GlbLoadPriority;
  readonly presetId?: ThermalPresetId;
}

/**
 * پیش‌بارگذاری تنبل و غیرمسدودکننده فایل‌های .glb در کش LRU با رعایت پروفایل حرارتی:
 * - در حالت فوق‌خنک (ultra_cool) پیش‌بارگذاری پس‌زمینه به‌طور خودکار رد می‌شود.
 * - پیش‌بارگذاری به زمان بیکاری مرورگر (idle) موکول می‌شود تا زمان راه‌اندازی اولیه افزایش نیابد.
 */
export function preloadSafeGLTF(url: string, options?: PreloadSafeGLTFOptions): void {
  if (typeof window === 'undefined') {
    return;
  }

  const normalizedUrl = normalizeGlbAssetPath(url);
  if (!normalizedUrl) {
    return;
  }

  const priority = options?.priority ?? 'prefetch';
  const resolvedPresetId = isThermalPresetId(options?.presetId)
    ? options.presetId
    : syncSharedLoaderThermalPresetOnce();
  const policy = resolveGlbLoaderThermalPolicy(resolvedPresetId);

  if (priority === 'prefetch' && !policy.allowBackgroundPrefetch) {
    return;
  }

  const scheduleLoad = (): void => {
    try {
      void getSharedGlbLazyLoader().requestAsset(normalizedUrl, {
        priority,
        presetId: resolvedPresetId,
      });
    } catch {
      // Never propagate background prefetch errors
    }
  };

  if (priority === 'prefetch') {
    const winWithIdle = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    };
    if (typeof winWithIdle.requestIdleCallback === 'function') {
      winWithIdle.requestIdleCallback(scheduleLoad, { timeout: 2500 });
    } else {
      window.setTimeout(scheduleLoad, 900);
    }
    return;
  }

  scheduleLoad();
}
