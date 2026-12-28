import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type NativeRivalArchStyle =
  | 'medieval_kingdom'
  | 'celestial_elf'
  | 'obsidian_forge'
  | 'eastern_jade'
  | 'desert_sultanate'
  | 'primal_tribal'
  | 'arcane_crystal'
  | 'bio_hive'
  | 'frost_bastion'
  | 'sunken_coral'
  | 'ash_nomad';

export type CityArchStyle = 'architect_citadel' | NativeRivalArchStyle;

export type CityModelBuildingKey =
  | 'town_hall_lv1'
  | 'town_hall_lv2'
  | 'town_hall_lv3'
  | 'town_hall_lv4'
  | 'town_hall_lv5'
  | 'house'
  | 'wall_tower'
  | 'landmark'
  | 'blacksmith'
  | 'market'
  | 'barracks'
  | 'academy'
  | 'tree';

export type RivalAmbientActivity =
  | 'forge_smoke'
  | 'arcane_wisps'
  | 'market_caravans'
  | 'tribal_fires'
  | 'bio_spores'
  | 'frost_braziers'
  | 'jade_lanterns';

export interface RivalCityLivingProfile {
  archStyle: Exclude<CityArchStyle, 'architect_citadel'>;
  biomeTintHex: string;
  nightLanternHex: string;
  ambientActivity: RivalAmbientActivity;
  activeCitizenCount: number;
  patrolDensity: number;
  hasPerimeterWalls: boolean;
}

export interface CityModelKitEntry {
  archStyle: CityArchStyle;
  buildingKey: CityModelBuildingKey;
  primaryPath: string;
  fallbackPath: string;
  targetFootprint: number;
  castShadow: boolean;
  receiveShadow: boolean;
}

export const NATIVE_RIVAL_ARCH_STYLES: readonly Exclude<CityArchStyle, 'architect_citadel'>[] = [
  'medieval_kingdom',
  'celestial_elf',
  'obsidian_forge',
  'eastern_jade',
  'desert_sultanate',
  'primal_tribal',
  'arcane_crystal',
  'bio_hive',
  'frost_bastion',
  'sunken_coral',
  'ash_nomad',
] as const;

const VALID_ARCH_STYLES: ReadonlySet<string> = new Set<CityArchStyle>([
  'architect_citadel',
  ...NATIVE_RIVAL_ARCH_STYLES,
]);

const VALID_BUILDING_KEYS: ReadonlySet<string> = new Set<CityModelBuildingKey>([
  'town_hall_lv1',
  'town_hall_lv2',
  'town_hall_lv3',
  'town_hall_lv4',
  'town_hall_lv5',
  'house',
  'wall_tower',
  'landmark',
  'blacksmith',
  'market',
  'barracks',
  'academy',
  'tree',
]);

const BUILDING_FOOTPRINTS: Readonly<Record<CityModelBuildingKey, number>> = {
  town_hall_lv1: 2.6,
  town_hall_lv2: 3.2,
  town_hall_lv3: 3.8,
  town_hall_lv4: 4.4,
  town_hall_lv5: 5.0,
  house: 1.4,
  wall_tower: 1.6,
  landmark: 3.0,
  blacksmith: 2.0,
  market: 2.2,
  barracks: 2.4,
  academy: 2.4,
  tree: 1.2,
};

const STYLE_BIOME_TINT_PALETTES: Readonly<
  Record<Exclude<CityArchStyle, 'architect_citadel'>, readonly [string, string, string]>
> = {
  medieval_kingdom: ['#8c9a7b', '#7b8fa1', '#9c8a72'],
  celestial_elf: ['#84c7a8', '#9bd3d9', '#b8d8a3'],
  obsidian_forge: ['#70362f', '#593b47', '#8a3e29'],
  eastern_jade: ['#4ca68a', '#63b59b', '#3f917a'],
  desert_sultanate: ['#d9a86c', '#c98e5b', '#e0ba7e'],
  primal_tribal: ['#8f6d4a', '#7c8249', '#a36544'],
  arcane_crystal: ['#8a75d6', '#699ee6', '#a46fd9'],
  bio_hive: ['#68ab54', '#7ab869', '#579468'],
  frost_bastion: ['#8ec5e8', '#a6d2eb', '#78add6'],
  sunken_coral: ['#42a8b8', '#5cc2c9', '#3b8da8'],
  ash_nomad: ['#8a6354', '#7a594d', '#9c6e56'],
};

const STYLE_LANTERN_HEX: Readonly<Record<Exclude<CityArchStyle, 'architect_citadel'>, string>> = {
  medieval_kingdom: '#ffbe55',
  celestial_elf: '#8ef5d4',
  obsidian_forge: '#ff6a2b',
  eastern_jade: '#ffd466',
  desert_sultanate: '#ffaa44',
  primal_tribal: '#ff7d38',
  arcane_crystal: '#94b8ff',
  bio_hive: '#7cf29c',
  frost_bastion: '#7ee0ff',
  sunken_coral: '#59f2e0',
  ash_nomad: '#ff8243',
};

const STYLE_AMBIENT_ACTIVITY: Readonly<
  Record<Exclude<CityArchStyle, 'architect_citadel'>, RivalAmbientActivity>
> = {
  medieval_kingdom: 'market_caravans',
  celestial_elf: 'arcane_wisps',
  obsidian_forge: 'forge_smoke',
  eastern_jade: 'jade_lanterns',
  desert_sultanate: 'market_caravans',
  primal_tribal: 'tribal_fires',
  arcane_crystal: 'arcane_wisps',
  bio_hive: 'bio_spores',
  frost_bastion: 'frost_braziers',
  sunken_coral: 'bio_spores',
  ash_nomad: 'tribal_fires',
};

function sanitizeFinite(value: number | undefined | null, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function sanitizeSeed(seed?: number): number {
  const safe = sanitizeFinite(seed, 0);
  return Math.abs(Math.trunc(safe)) >>> 0;
}

function normalizeText(value?: string | null): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function selectBiomeCandidates(
  biome: string,
  species: string,
): readonly Exclude<CityArchStyle, 'architect_citadel'>[] {
  if (/ash|cinder|nomad|scorch|char/.test(biome)) {
    return ['ash_nomad', 'obsidian_forge'];
  }
  if (/volcan|lava|magma|inferno|obsidian|ember|basalt/.test(biome)) {
    return ['obsidian_forge', 'ash_nomad'];
  }
  if (/desert|arid|sand|dune|canyon|badland|savanna/.test(biome)) {
    return ['desert_sultanate'];
  }
  if (/ice|frost|tundra|glacier|snow|arctic|frozen|polar/.test(biome)) {
    return ['frost_bastion'];
  }
  if (/ocean|coral|aquatic|sea|reef|water|tidal|abyss|lagoon/.test(biome)) {
    return ['sunken_coral'];
  }
  if (/crystal|arcane|nebula|astral|void|aether|ether|mystic/.test(biome)) {
    return ['arcane_crystal'];
  }
  if (/jungle|swamp|bio|fungal|marsh|spore|mire|bog/.test(biome)) {
    return ['bio_hive'];
  }
  if (/bamboo|jade|orient|sakura|mist_valley/.test(biome)) {
    return ['eastern_jade'];
  }
  if (/forest|meadow|wood|grove|plains|temperate|grass|highland|hill/.test(biome)) {
    return ['celestial_elf', 'eastern_jade', 'medieval_kingdom', 'primal_tribal'];
  }

  // Fallback to species-inspired styling if biome has no explicit keyword
  if (/elf|sylvan|fae|celestial/.test(species)) {
    return ['celestial_elf', 'arcane_crystal'];
  }
  if (/dwarf|forge|demon|infernal|titan|golem/.test(species)) {
    return ['obsidian_forge', 'ash_nomad'];
  }
  if (/dragon|jade|eastern|spirit|monk/.test(species)) {
    return ['eastern_jade', 'arcane_crystal'];
  }
  if (/aquatic|fish|turtle|coral|mer/.test(species)) {
    return ['sunken_coral'];
  }
  if (/insect|hive|beast|wild|tribal|orc/.test(species)) {
    return ['bio_hive', 'primal_tribal'];
  }
  if (/frost|ice|snow|yeti/.test(species)) {
    return ['frost_bastion'];
  }
  if (/sand|nomad|desert|sun/.test(species)) {
    return ['desert_sultanate', 'ash_nomad'];
  }

  return NATIVE_RIVAL_ARCH_STYLES;
}

export function resolvePlayerArchStyle(): CityArchStyle {
  return 'architect_citadel';
}

export function resolveRivalCityArchStyle(input?: {
  speciesId?: string;
  planetBiome?: string;
  seed?: number;
  excludeStyle?: CityArchStyle;
} | null): Exclude<CityArchStyle, 'architect_citadel'> {
  const safeInput = input ?? {};
  const species = normalizeText(safeInput.speciesId);
  const biome = normalizeText(safeInput.planetBiome);
  const seed = sanitizeSeed(safeInput.seed);
  const excludeStyle = safeInput.excludeStyle;

  const candidates = selectBiomeCandidates(biome, species);
  const filteredCandidates = candidates.filter((style) => style !== excludeStyle);

  const pool: readonly Exclude<CityArchStyle, 'architect_citadel'>[] =
    filteredCandidates.length > 0
      ? filteredCandidates
      : NATIVE_RIVAL_ARCH_STYLES.filter((style) => style !== excludeStyle);

  const safePool = pool.length > 0 ? pool : NATIVE_RIVAL_ARCH_STYLES;
  const deterministicHash = hashString(`${biome}::${species}::${seed}`);
  return safePool[deterministicHash % safePool.length];
}

export function computeRivalCityLivingProfile(input?: {
  speciesId?: string;
  planetBiome?: string;
  cityLevel?: number;
  population?: number;
  seed?: number;
} | null): RivalCityLivingProfile {
  const safeInput = input ?? {};
  const archStyle = resolveRivalCityArchStyle({
    speciesId: safeInput.speciesId,
    planetBiome: safeInput.planetBiome,
    seed: safeInput.seed,
  });

  const safeLevel = Math.max(1, Math.min(20, Math.floor(sanitizeFinite(safeInput.cityLevel, 1))));
  const safePopulation = Math.max(0, sanitizeFinite(safeInput.population, 0));
  const seed = sanitizeSeed(safeInput.seed);
  const biome = normalizeText(safeInput.planetBiome);

  const palette = STYLE_BIOME_TINT_PALETTES[archStyle];
  const tintIndex = hashString(`${archStyle}::${biome}::${seed}`) % palette.length;
  const biomeTintHex = palette[tintIndex];
  const nightLanternHex = STYLE_LANTERN_HEX[archStyle];
  const ambientActivity = STYLE_AMBIENT_ACTIVITY[archStyle];

  const levelCitizenBonus = Math.min(8, (safeLevel - 1) * 1.4);
  const popCitizenBonus = Math.min(6, Math.log10(safePopulation + 1) * 1.5);
  const activeCitizenCount = Math.max(
    4,
    Math.min(18, Math.round(4 + levelCitizenBonus + popCitizenBonus)),
  );

  const popPatrolBonus = safePopulation >= 1000 ? 1 : 0;
  const patrolDensity = Math.max(
    1,
    Math.min(5, Math.floor(1 + (safeLevel - 1) * 0.75 + popPatrolBonus)),
  );

  const hasPerimeterWalls = safeLevel >= 3;

  return {
    archStyle,
    biomeTintHex,
    nightLanternHex,
    ambientActivity,
    activeCitizenCount,
    patrolDensity,
    hasPerimeterWalls,
  };
}

export function resolveCityModelBuildingKey(
  buildingType: string,
  level = 1,
): CityModelBuildingKey {
  const safeType = normalizeText(buildingType).replace(/[\s-]+/g, '_');
  if (!safeType) {
    return 'house';
  }

  if (VALID_BUILDING_KEYS.has(safeType)) {
    return safeType as CityModelBuildingKey;
  }

  const clampedLevel = Number.isFinite(level)
    ? Math.max(1, Math.min(5, Math.floor(level)))
    : 1;

  if (/^(town_hall|townhall|citadel|keep|capitol|hall|palace)$/.test(safeType)) {
    return `town_hall_lv${clampedLevel}` as CityModelBuildingKey;
  }
  if (/^(house|home|cottage|residence|hut|dwelling|villa)$/.test(safeType)) {
    return 'house';
  }
  if (/^(wall_tower|wall|tower|bastion|watchtower|gatehouse)$/.test(safeType)) {
    return 'wall_tower';
  }
  if (/^(landmark|monument|statue|shrine|temple|wonder|obelisk)$/.test(safeType)) {
    return 'landmark';
  }
  if (/^(blacksmith|forge|smithy|foundry|workshop|smelter)$/.test(safeType)) {
    return 'blacksmith';
  }
  if (/^(market|bazaar|shop|granary|trade_post|guildhall)$/.test(safeType)) {
    return 'market';
  }
  if (/^(barracks|garrison|armory|camp|training_ground)$/.test(safeType)) {
    return 'barracks';
  }
  if (/^(academy|library|university|observatory|sanctum|school)$/.test(safeType)) {
    return 'academy';
  }
  if (/^(tree|oak|pine|palm|flora|sapling)$/.test(safeType)) {
    return 'tree';
  }

  return 'house';
}

export function getCityModelKitEntry(
  archStyle: CityArchStyle,
  buildingKey: CityModelBuildingKey,
): CityModelKitEntry {
  const safeArchStyle: CityArchStyle = VALID_ARCH_STYLES.has(archStyle)
    ? archStyle
    : 'medieval_kingdom';
  const safeBuildingKey: CityModelBuildingKey = VALID_BUILDING_KEYS.has(buildingKey)
    ? buildingKey
    : 'house';

  return {
    archStyle: safeArchStyle,
    buildingKey: safeBuildingKey,
    primaryPath: `/assets/models/${safeArchStyle}/${safeBuildingKey}.glb`,
    fallbackPath: `/assets/models/default/${safeBuildingKey}.glb`,
    targetFootprint: BUILDING_FOOTPRINTS[safeBuildingKey],
    castShadow: true,
    receiveShadow: true,
  };
}

export function normalizeLoadedModelScene(
  root: THREE.Object3D,
  targetFootprint: number,
  options?: { castShadow?: boolean; receiveShadow?: boolean; yOffset?: number },
): THREE.Group {
  const wrapper = new THREE.Group();
  const safeFootprint =
    typeof targetFootprint === 'number' && Number.isFinite(targetFootprint) && targetFootprint > 0
      ? targetFootprint
      : 1;
  const castShadow = options?.castShadow ?? true;
  const receiveShadow = options?.receiveShadow ?? true;
  const yOffset = sanitizeFinite(options?.yOffset, 0);

  if (!root || typeof root.traverse !== 'function') {
    wrapper.name = 'normalized_kit_empty';
    return wrapper;
  }

  wrapper.name = root.name ? `${root.name}_normalized` : 'normalized_kit_model';

  root.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = castShadow;
      child.receiveShadow = receiveShadow;
    }
  });

  root.updateMatrixWorld(true);
  const initialBox = new THREE.Box3().setFromObject(root);

  const hasFiniteBounds =
    !initialBox.isEmpty() &&
    Number.isFinite(initialBox.min.x) &&
    Number.isFinite(initialBox.min.y) &&
    Number.isFinite(initialBox.min.z) &&
    Number.isFinite(initialBox.max.x) &&
    Number.isFinite(initialBox.max.y) &&
    Number.isFinite(initialBox.max.z);

  if (!hasFiniteBounds) {
    root.position.set(0, yOffset, 0);
    wrapper.add(root);
    wrapper.updateMatrixWorld(true);
    return wrapper;
  }

  const size = new THREE.Vector3();
  initialBox.getSize(size);
  const horizontalSpan = Math.max(size.x, size.z);
  const fallbackSpan = Math.max(size.x, size.y, size.z);
  const span = horizontalSpan > 1e-6 ? horizontalSpan : fallbackSpan;

  if (!Number.isFinite(span) || span <= 1e-6) {
    root.position.set(0, yOffset, 0);
    wrapper.add(root);
    wrapper.updateMatrixWorld(true);
    return wrapper;
  }

  const uniformScale = safeFootprint / span;
  root.scale.multiplyScalar(uniformScale);
  root.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(root);
  const center = new THREE.Vector3();
  scaledBox.getCenter(center);

  if (
    Number.isFinite(center.x) &&
    Number.isFinite(center.z) &&
    Number.isFinite(scaledBox.min.y)
  ) {
    root.position.x -= center.x;
    root.position.z -= center.z;
    root.position.y += yOffset - scaledBox.min.y;
  }

  root.updateMatrixWorld(true);
  wrapper.add(root);
  wrapper.updateMatrixWorld(true);
  return wrapper;
}

export type CityModelAssetLoaderFn = (url: string) => Promise<THREE.Object3D | null>;

const modelAssetCache = new Map<string, THREE.Group | 'missing'>();
const inFlightLoads = new Map<string, Promise<THREE.Group | null>>();
let sharedGltfLoader: GLTFLoader | null = null;

function getSharedGltfLoader(): GLTFLoader {
  if (!sharedGltfLoader) {
    sharedGltfLoader = new GLTFLoader();
  }
  return sharedGltfLoader;
}

async function defaultLoadModelUrl(url: string): Promise<THREE.Object3D | null> {
  try {
    if (typeof window === 'undefined' || typeof fetch === 'undefined') {
      return null;
    }
    const gltf = await getSharedGltfLoader().loadAsync(url);
    return gltf?.scene ?? null;
  } catch {
    return null;
  }
}

async function tryLoadUrl(
  loaderFn: CityModelAssetLoaderFn,
  url: string,
): Promise<THREE.Object3D | null> {
  try {
    const result = await loaderFn(url);
    return result ?? null;
  } catch {
    return null;
  }
}

export async function loadCityModelKitAsset(
  archStyle: CityArchStyle,
  buildingKey: CityModelBuildingKey,
  customLoader?: CityModelAssetLoaderFn,
): Promise<THREE.Group | null> {
  const entry = getCityModelKitEntry(archStyle, buildingKey);
  const cacheKey = `${entry.archStyle}:${entry.buildingKey}`;

  const cached = modelAssetCache.get(cacheKey);
  if (cached === 'missing') {
    return null;
  }
  if (cached) {
    return cached.clone(true);
  }

  let pending = inFlightLoads.get(cacheKey);
  if (!pending) {
    const loaderFn = customLoader ?? defaultLoadModelUrl;
    pending = (async () => {
      try {
        let rawScene = await tryLoadUrl(loaderFn, entry.primaryPath);
        if (!rawScene) {
          rawScene = await tryLoadUrl(loaderFn, entry.fallbackPath);
        }

        if (!rawScene) {
          modelAssetCache.set(cacheKey, 'missing');
          return null;
        }

        const normalized = normalizeLoadedModelScene(rawScene, entry.targetFootprint, {
          castShadow: entry.castShadow,
          receiveShadow: entry.receiveShadow,
        });
        modelAssetCache.set(cacheKey, normalized);
        return normalized;
      } catch {
        modelAssetCache.set(cacheKey, 'missing');
        return null;
      } finally {
        inFlightLoads.delete(cacheKey);
      }
    })();

    inFlightLoads.set(cacheKey, pending);
  }

  const template = await pending;
  return template ? template.clone(true) : null;
}

function disposeMaterialResources(material: THREE.Material): void {
  const matRecord = material as unknown as Record<string, unknown>;
  const textureSlots = [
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
  ];
  for (const slot of textureSlots) {
    const maybeTex = matRecord[slot];
    if (maybeTex && typeof (maybeTex as THREE.Texture).dispose === 'function') {
      (maybeTex as THREE.Texture).dispose();
    }
  }
  material.dispose();
}

export function disposeClonedKitInstance(group: THREE.Object3D): void {
  if (!group || typeof group.traverse !== 'function') {
    return;
  }

  group.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        for (const mat of mesh.material) {
          if (mat) disposeMaterialResources(mat);
        }
      } else {
        disposeMaterialResources(mesh.material);
      }
    }
  });

  if (group.parent) {
    group.parent.remove(group);
  }
}

export function clearCityModelKitCache(): void {
  for (const cached of modelAssetCache.values()) {
    if (cached !== 'missing') {
      disposeClonedKitInstance(cached);
    }
  }
  modelAssetCache.clear();
  inFlightLoads.clear();
}
