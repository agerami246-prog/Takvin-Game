import type { GraphicsQualityMode } from '../types/game';
import type { ThermalPresetId } from './thermalPerformanceEngine';

export type HudBackdropBlurMode = 'on' | 'off';

export interface BackdropBlurGateInput {
  readonly thermalPresetId?: ThermalPresetId | string | null;
  readonly graphicsQuality?: GraphicsQualityMode | string | null;
  readonly prefersReducedMotion?: boolean | null;
}

export type ActiveWorld3DRealmId =
  | 'dungeon'
  | 'hell'
  | 'hall_of_laws'
  | 'cemetery'
  | 'reincarnation'
  | 'hunter_guild'
  | 'hotel'
  | 'council';

export interface World3DOverlaySceneFlags {
  readonly hasDungeonInterior?: boolean;
  readonly hasHellWorld?: boolean;
  readonly hasHallOfLaws?: boolean;
  readonly showCemetery?: boolean;
  readonly showReincarnation?: boolean;
  readonly showHunterGuild?: boolean;
  readonly showCityHotel?: boolean;
  readonly showCouncilHall?: boolean;
  readonly isBattleModalOpen?: boolean;
  readonly isGenesisPlaying?: boolean;
  readonly suspendWebGL?: boolean;
}

export interface DisposableResource {
  dispose?: () => void;
  userData?: {
    sharedResource?: boolean;
    [key: string]: unknown;
  };
}

export interface DisposableTexture extends DisposableResource {
  isTexture?: boolean;
}

export interface DisposableMaterial extends DisposableResource {
  [key: string]: unknown;
}

export interface TraversableObject3D {
  geometry?: DisposableResource | null;
  material?: DisposableMaterial | ReadonlyArray<DisposableMaterial | null | undefined> | null;
  children?: ReadonlyArray<TraversableObject3D | null | undefined>;
  environment?: unknown;
  background?: unknown;
  userData?: {
    sharedResource?: boolean;
    [key: string]: unknown;
  };
}

export interface DisposeThreeObjectGraphResult {
  readonly geometriesDisposed: number;
  readonly materialsDisposed: number;
  readonly texturesDisposed: number;
  readonly objectsVisited: number;
}

export interface DisposeThreeObjectGraphOptions {
  readonly includeSceneEnvironment?: boolean;
  readonly includeSceneBackground?: boolean;
}

export const MATERIAL_TEXTURE_SLOTS = Object.freeze([
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'aoMap',
  'bumpMap',
  'alphaMap',
  'envMap',
  'displacementMap',
  'lightMap',
  'specularMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'sheenColorMap',
  'sheenRoughnessMap',
  'transmissionMap',
  'thicknessMap',
  'iridescenceMap',
  'iridescenceThicknessMap',
  'anisotropyMap',
  'gradientMap',
  'matcap',
] as const);

/**
 * Determines whether live GPU-heavy `backdrop-filter: blur(...)` is allowed on HUD surfaces.
 * Enabled strictly when running on the highest thermal preset AND highest graphics quality
 * AND the user has not requested reduced motion.
 */
export function shouldEnableLiveBackdropBlur(input: BackdropBlurGateInput | null | undefined): boolean {
  if (!input) return false;
  if (input.prefersReducedMotion === true) return false;
  return input.thermalPresetId === 'high_quality' && input.graphicsQuality === 'high';
}

export function resolveBackdropBlurMode(
  input: BackdropBlurGateInput | null | undefined,
): HudBackdropBlurMode {
  return shouldEnableLiveBackdropBlur(input) ? 'on' : 'off';
}

/**
 * Resolves the single mutually-exclusive active full-screen modal 3D realm using strict priority
 * order so two modal WebGL `<Canvas>` instances can never mount simultaneously.
 */
export function resolveActiveWorld3DRealm(
  flags: World3DOverlaySceneFlags | null | undefined,
): ActiveWorld3DRealmId | null {
  if (!flags) return null;
  if (flags.hasDungeonInterior) return 'dungeon';
  if (flags.hasHellWorld) return 'hell';
  if (flags.hasHallOfLaws) return 'hall_of_laws';
  if (flags.showCemetery) return 'cemetery';
  if (flags.showReincarnation) return 'reincarnation';
  if (flags.showHunterGuild) return 'hunter_guild';
  if (flags.showCityHotel) return 'hotel';
  if (flags.showCouncilHall) return 'council';
  return null;
}

/**
 * Returns true when the main `Planet3D` `<Canvas>` must unmount so at most one WebGL `<Canvas>`
 * context is active across the entire application at any time.
 */
export function isSingleCanvasBlockedByOverlay(
  flags: World3DOverlaySceneFlags | null | undefined,
): boolean {
  if (!flags) return false;
  if (flags.suspendWebGL) return true;
  if (flags.isGenesisPlaying) return true;
  if (flags.isBattleModalOpen) return true;
  return resolveActiveWorld3DRealm(flags) !== null;
}

function isSharedResource(resource: DisposableResource | null | undefined): boolean {
  return Boolean(resource && resource.userData && resource.userData.sharedResource === true);
}

function isDisposableTexture(value: unknown): value is DisposableTexture {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as DisposableTexture;
  return candidate.isTexture === true && typeof candidate.dispose === 'function';
}

function disposeTextureOnce(
  value: unknown,
  disposedTextures: Set<DisposableTexture>,
): number {
  if (!isDisposableTexture(value)) return 0;
  if (disposedTextures.has(value) || isSharedResource(value)) return 0;
  disposedTextures.add(value);
  try {
    value.dispose?.();
    return 1;
  } catch {
    return 0;
  }
}

function disposeMaterialOnce(
  material: DisposableMaterial | null | undefined,
  disposedMaterials: Set<DisposableMaterial>,
  disposedTextures: Set<DisposableTexture>,
): { materials: number; textures: number } {
  if (!material || typeof material !== 'object') {
    return { materials: 0, textures: 0 };
  }
  if (disposedMaterials.has(material) || isSharedResource(material)) {
    return { materials: 0, textures: 0 };
  }
  disposedMaterials.add(material);

  let textures = 0;
  for (let i = 0; i < MATERIAL_TEXTURE_SLOTS.length; i += 1) {
    const slot = MATERIAL_TEXTURE_SLOTS[i];
    textures += disposeTextureOnce(material[slot], disposedTextures);
  }

  const uniforms = material.uniforms;
  if (uniforms && typeof uniforms === 'object') {
    const keys = Object.keys(uniforms as Record<string, unknown>);
    for (let i = 0; i < keys.length; i += 1) {
      const uniformEntry = (uniforms as Record<string, { value?: unknown } | undefined>)[keys[i]];
      if (uniformEntry && typeof uniformEntry === 'object') {
        textures += disposeTextureOnce(uniformEntry.value, disposedTextures);
      }
    }
  }

  let materials = 0;
  if (typeof material.dispose === 'function') {
    try {
      material.dispose();
      materials = 1;
    } catch {
      materials = 0;
    }
  }

  return { materials, textures };
}

/**
 * Deterministically disposes every unique BufferGeometry, Material, and Texture attached to a
 * Three.js object graph (safe against cycles, partial mocks, and shared-resource flags).
 */
export function disposeThreeObjectGraph(
  root: TraversableObject3D | null | undefined,
  options?: DisposeThreeObjectGraphOptions,
): DisposeThreeObjectGraphResult {
  if (!root || typeof root !== 'object') {
    return {
      geometriesDisposed: 0,
      materialsDisposed: 0,
      texturesDisposed: 0,
      objectsVisited: 0,
    };
  }

  const visitedObjects = new Set<TraversableObject3D>();
  const disposedGeometries = new Set<DisposableResource>();
  const disposedMaterials = new Set<DisposableMaterial>();
  const disposedTextures = new Set<DisposableTexture>();

  let geometriesDisposed = 0;
  let materialsDisposed = 0;
  let texturesDisposed = 0;

  const stack: TraversableObject3D[] = [root];

  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || typeof current !== 'object' || visitedObjects.has(current)) continue;
    visitedObjects.add(current);

    if (current.geometry && typeof current.geometry === 'object') {
      const geo = current.geometry;
      if (!disposedGeometries.has(geo) && !isSharedResource(geo) && typeof geo.dispose === 'function') {
        disposedGeometries.add(geo);
        try {
          geo.dispose();
          geometriesDisposed += 1;
        } catch {
          // Ignore already-disposed or mock GPU failures
        }
      }
    }

    if (current.material) {
      if (Array.isArray(current.material)) {
        for (let i = 0; i < current.material.length; i += 1) {
          const result = disposeMaterialOnce(
            current.material[i],
            disposedMaterials,
            disposedTextures,
          );
          materialsDisposed += result.materials;
          texturesDisposed += result.textures;
        }
      } else {
        const result = disposeMaterialOnce(
          current.material as DisposableMaterial,
          disposedMaterials,
          disposedTextures,
        );
        materialsDisposed += result.materials;
        texturesDisposed += result.textures;
      }
    }

    if (Array.isArray(current.children)) {
      for (let i = 0; i < current.children.length; i += 1) {
        const child = current.children[i];
        if (child && typeof child === 'object' && !visitedObjects.has(child)) {
          stack.push(child);
        }
      }
    }
  }

  if (options?.includeSceneEnvironment !== false) {
    texturesDisposed += disposeTextureOnce(root.environment, disposedTextures);
  }
  if (options?.includeSceneBackground !== false) {
    texturesDisposed += disposeTextureOnce(root.background, disposedTextures);
  }

  return {
    geometriesDisposed,
    materialsDisposed,
    texturesDisposed,
    objectsVisited: visitedObjects.size,
  };
}

/**
 * Lightweight active WebGL `<Canvas>` registry for dev diagnostics and single-context assertions.
 */
const activeCanvasIds: string[] = [];

export function registerActiveWebGLCanvas(sceneId: string): () => void {
  const normalizedId = typeof sceneId === 'string' && sceneId.trim().length > 0 ? sceneId.trim() : 'webgl_scene';
  activeCanvasIds.push(normalizedId);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const idx = activeCanvasIds.lastIndexOf(normalizedId);
    if (idx !== -1) {
      activeCanvasIds.splice(idx, 1);
    }
  };
}

export function getActiveWebGLCanvasCount(): number {
  return activeCanvasIds.length;
}

export function getActiveWebGLCanvasIds(): ReadonlyArray<string> {
  return activeCanvasIds.slice();
}

export function resetActiveWebGLCanvasRegistryForTests(): void {
  activeCanvasIds.length = 0;
}
