import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearCityModelKitCache,
  computeRivalCityLivingProfile,
  disposeClonedKitInstance,
  getCityModelKitEntry,
  loadCityModelKitAsset,
  NATIVE_RIVAL_ARCH_STYLES,
  normalizeLoadedModelScene,
  resolveCityModelBuildingKey,
  resolvePlayerArchStyle,
  resolveRivalCityArchStyle,
  type CityArchStyle,
} from '../cityModelKitLoader';

function makeBoxGroup(width: number, height: number, depth: number, offset = [0, 0, 0]): THREE.Group {
  const group = new THREE.Group();
  const geometry = new THREE.BoxGeometry(width, height, depth);
  const material = new THREE.MeshStandardMaterial({ color: 0x999999 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(offset[0], offset[1], offset[2]);
  group.add(mesh);
  return group;
}

describe('cityModelKitLoader', () => {
  beforeEach(() => {
    clearCityModelKitCache();
  });

  it('reserves architect_citadel strictly for the player and lists 11 distinct native rival styles', () => {
    expect(resolvePlayerArchStyle()).toBe('architect_citadel');
    expect(NATIVE_RIVAL_ARCH_STYLES.length).toBe(11);
    expect(new Set(NATIVE_RIVAL_ARCH_STYLES).size).toBe(11);
    expect(NATIVE_RIVAL_ARCH_STYLES).not.toContain('architect_citadel');
  });

  it('never returns architect_citadel for rival cities and strictly honors excludeStyle', () => {
    const biomes = [
      'volcanic',
      'desert',
      'ice',
      'ocean',
      'crystal',
      'jungle',
      'forest',
      'meadow',
      'ash',
      '',
    ];
    const speciesList = ['human', 'elf', 'demon', 'aquatic', 'dragon', 'insect', ''];

    for (const planetBiome of biomes) {
      for (const speciesId of speciesList) {
        for (let seed = 0; seed < 5; seed += 1) {
          const style = resolveRivalCityArchStyle({ speciesId, planetBiome, seed });
          expect(style).not.toBe('architect_citadel');
          expect(NATIVE_RIVAL_ARCH_STYLES).toContain(style);

          const excluded = resolveRivalCityArchStyle({
            speciesId,
            planetBiome,
            seed,
            excludeStyle: style,
          });
          expect(excluded).not.toBe('architect_citadel');
          expect(excluded).not.toBe(style);
        }
      }
    }
  });

  it('deterministically maps planet biomes to appropriate native architectural styles', () => {
    const volcanicStyle = resolveRivalCityArchStyle({
      planetBiome: 'volcanic_lava',
      speciesId: 'titan',
      seed: 42,
    });
    expect(['obsidian_forge', 'ash_nomad']).toContain(volcanicStyle);

    const frostStyle = resolveRivalCityArchStyle({
      planetBiome: 'frost_tundra',
      speciesId: 'human',
      seed: 17,
    });
    expect(frostStyle).toBe('frost_bastion');

    const desertStyle = resolveRivalCityArchStyle({
      planetBiome: 'desert_dune',
      speciesId: 'nomad',
      seed: 9,
    });
    expect(desertStyle).toBe('desert_sultanate');

    const oceanStyle = resolveRivalCityArchStyle({
      planetBiome: 'ocean_coral',
      speciesId: 'aquatic',
      seed: 108,
    });
    expect(oceanStyle).toBe('sunken_coral');

    // Deterministic repeatability
    expect(
      resolveRivalCityArchStyle({ planetBiome: 'volcanic_lava', speciesId: 'titan', seed: 42 }),
    ).toBe(volcanicStyle);
  });

  it('computes independent rival living profiles with distinct biome visuals and scaled population/walls', () => {
    const volcanic = computeRivalCityLivingProfile({
      planetBiome: 'volcanic',
      speciesId: 'demon',
      cityLevel: 1,
      population: 30,
      seed: 1,
    });
    const frost = computeRivalCityLivingProfile({
      planetBiome: 'ice_glacier',
      speciesId: 'human',
      cityLevel: 3,
      population: 1200,
      seed: 2,
    });
    const desert = computeRivalCityLivingProfile({
      planetBiome: 'desert_arid',
      speciesId: 'merchant',
      cityLevel: 5,
      population: 12000,
      seed: 3,
    });
    const jungle = computeRivalCityLivingProfile({
      planetBiome: 'jungle_swamp',
      speciesId: 'insect',
      cityLevel: 4,
      population: 4000,
      seed: 4,
    });

    const activities = new Set([
      volcanic.ambientActivity,
      frost.ambientActivity,
      desert.ambientActivity,
      jungle.ambientActivity,
    ]);
    expect(activities.size).toBe(4);

    const tints = new Set([
      volcanic.biomeTintHex,
      frost.biomeTintHex,
      desert.biomeTintHex,
      jungle.biomeTintHex,
    ]);
    expect(tints.size).toBe(4);

    expect(volcanic.hasPerimeterWalls).toBe(false);
    expect(frost.hasPerimeterWalls).toBe(true);
    expect(desert.hasPerimeterWalls).toBe(true);

    expect(volcanic.activeCitizenCount).toBeGreaterThanOrEqual(4);
    expect(desert.activeCitizenCount).toBeLessThanOrEqual(18);
    expect(desert.activeCitizenCount).toBeGreaterThan(volcanic.activeCitizenCount);
    expect(desert.patrolDensity).toBeGreaterThanOrEqual(volcanic.patrolDensity);
  });

  it('resolves town_hall levels 1..5 with clamping and maps all building types safely', () => {
    expect(resolveCityModelBuildingKey('town_hall', 1)).toBe('town_hall_lv1');
    expect(resolveCityModelBuildingKey('town_hall', 3)).toBe('town_hall_lv3');
    expect(resolveCityModelBuildingKey('town_hall', 5)).toBe('town_hall_lv5');
    expect(resolveCityModelBuildingKey('town_hall', -10)).toBe('town_hall_lv1');
    expect(resolveCityModelBuildingKey('town_hall', 99)).toBe('town_hall_lv5');
    expect(resolveCityModelBuildingKey('town_hall', Number.NaN)).toBe('town_hall_lv1');

    expect(resolveCityModelBuildingKey('forge')).toBe('blacksmith');
    expect(resolveCityModelBuildingKey('blacksmith')).toBe('blacksmith');
    expect(resolveCityModelBuildingKey('market')).toBe('market');
    expect(resolveCityModelBuildingKey('barracks')).toBe('barracks');
    expect(resolveCityModelBuildingKey('academy')).toBe('academy');
    expect(resolveCityModelBuildingKey('wall_tower')).toBe('wall_tower');
    expect(resolveCityModelBuildingKey('landmark')).toBe('landmark');
    expect(resolveCityModelBuildingKey('tree')).toBe('tree');
    expect(resolveCityModelBuildingKey('unknown_structure')).toBe('house');
  });

  it('constructs clean primary and fallback paths in getCityModelKitEntry', () => {
    const playerEntry = getCityModelKitEntry('architect_citadel', 'town_hall_lv5');
    expect(playerEntry.primaryPath).toBe('/assets/models/architect_citadel/town_hall_lv5.glb');
    expect(playerEntry.fallbackPath).toBe('/assets/models/default/town_hall_lv5.glb');
    expect(playerEntry.targetFootprint).toBeGreaterThan(0);
    expect(playerEntry.castShadow).toBe(true);
    expect(playerEntry.receiveShadow).toBe(true);

    const rivalEntry = getCityModelKitEntry('eastern_jade', 'blacksmith');
    expect(rivalEntry.primaryPath).toBe('/assets/models/eastern_jade/blacksmith.glb');
    expect(rivalEntry.fallbackPath).toBe('/assets/models/default/blacksmith.glb');
  });

  it('normalizes loaded model scenes to targetFootprint, centered X/Z, grounded min.y=0, and guards zero-size groups', () => {
    const offCenterModel = makeBoxGroup(6, 4, 3, [12, 8, -5]);
    const normalized = normalizeLoadedModelScene(offCenterModel, 3, {
      castShadow: true,
      receiveShadow: true,
    });

    const box = new THREE.Box3().setFromObject(normalized);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    expect(Math.max(size.x, size.z)).toBeCloseTo(3, 5);
    expect(center.x).toBeCloseTo(0, 5);
    expect(center.z).toBeCloseTo(0, 5);
    expect(box.min.y).toBeCloseTo(0, 5);

    normalized.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        expect(child.castShadow).toBe(true);
        expect(child.receiveShadow).toBe(true);
      }
    });

    const emptyGroup = new THREE.Group();
    const zeroNorm = normalizeLoadedModelScene(emptyGroup, 4);
    expect(zeroNorm.children.length).toBe(1);
    expect(Number.isFinite(zeroNorm.position.x)).toBe(true);
    expect(Number.isFinite(zeroNorm.position.y)).toBe(true);
    expect(Number.isFinite(zeroNorm.position.z)).toBe(true);

    disposeClonedKitInstance(normalized);
  });

  it('falls back cleanly from primaryPath to fallbackPath and returns independent cached clones', async () => {
    const loaderSpy = vi.fn(async (url: string) => {
      if (url === '/assets/models/desert_sultanate/market.glb') {
        return null;
      }
      if (url === '/assets/models/default/market.glb') {
        return makeBoxGroup(4, 2, 2);
      }
      return null;
    });

    const first = await loadCityModelKitAsset('desert_sultanate', 'market', loaderSpy);
    const second = await loadCityModelKitAsset('desert_sultanate', 'market', loaderSpy);

    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(first).not.toBe(second);
    expect(loaderSpy).toHaveBeenCalledTimes(2);
    expect(loaderSpy).toHaveBeenNthCalledWith(1, '/assets/models/desert_sultanate/market.glb');
    expect(loaderSpy).toHaveBeenNthCalledWith(2, '/assets/models/default/market.glb');

    first!.position.set(10, 0, 10);
    expect(second!.position.x).toBe(0);
  });

  it('deduplicates concurrent loads and caches missing assets without throwing or re-fetching', async () => {
    const hitSpy = vi.fn(async () => {
      await Promise.resolve();
      return makeBoxGroup(2, 2, 2);
    });

    const [a, b, c] = await Promise.all([
      loadCityModelKitAsset('celestial_elf', 'academy', hitSpy),
      loadCityModelKitAsset('celestial_elf', 'academy', hitSpy),
      loadCityModelKitAsset('celestial_elf', 'academy', hitSpy),
    ]);

    expect(hitSpy).toHaveBeenCalledTimes(1);
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect(c).not.toBeNull();
    expect(a).not.toBe(b);
    expect(b).not.toBe(c);

    const missSpy = vi.fn(async () => {
      throw new Error('404 Not Found');
    });

    const miss1 = await loadCityModelKitAsset('frost_bastion', 'wall_tower', missSpy);
    const miss2 = await loadCityModelKitAsset('frost_bastion', 'wall_tower', missSpy);

    expect(miss1).toBeNull();
    expect(miss2).toBeNull();
    // Primary + fallback on first call, zero additional fetches after 'missing' is cached
    expect(missSpy).toHaveBeenCalledTimes(2);
  });

  it('guards NaN/Infinity/negative/empty inputs across all exports and resets cleanly with clearCityModelKitCache', async () => {
    const rival = resolveRivalCityArchStyle({
      speciesId: '',
      planetBiome: '',
      seed: Number.NaN,
      excludeStyle: 'architect_citadel',
    });
    expect(rival).not.toBe('architect_citadel');
    expect(NATIVE_RIVAL_ARCH_STYLES).toContain(rival);

    const profile = computeRivalCityLivingProfile({
      speciesId: '',
      planetBiome: '',
      cityLevel: Number.POSITIVE_INFINITY,
      population: -9999,
      seed: Number.NEGATIVE_INFINITY,
    });
    expect(profile.archStyle).not.toBe('architect_citadel');
    expect(profile.activeCitizenCount).toBeGreaterThanOrEqual(4);
    expect(profile.activeCitizenCount).toBeLessThanOrEqual(18);
    expect(profile.patrolDensity).toBeGreaterThanOrEqual(1);
    expect(profile.patrolDensity).toBeLessThanOrEqual(5);
    expect(profile.hasPerimeterWalls).toBe(false);

    expect(resolveCityModelBuildingKey('', Number.NaN)).toBe('house');
    expect(resolveCityModelBuildingKey('town_hall', Number.POSITIVE_INFINITY)).toBe('town_hall_lv1');

    const badEntry = getCityModelKitEntry('invalid_style' as CityArchStyle, 'house');
    expect(badEntry.archStyle).toBe('medieval_kingdom');

    const normBadFootprint = normalizeLoadedModelScene(makeBoxGroup(2, 2, 2), Number.NaN, {
      yOffset: Number.POSITIVE_INFINITY,
    });
    const normBox = new THREE.Box3().setFromObject(normBadFootprint);
    expect(Number.isFinite(normBox.min.y)).toBe(true);
    expect(normBox.min.y).toBeCloseTo(0, 5);

    const spy = vi.fn(async () => makeBoxGroup(2, 2, 2));
    await loadCityModelKitAsset('bio_hive', 'house', spy);
    expect(spy).toHaveBeenCalledTimes(1);

    await loadCityModelKitAsset('bio_hive', 'house', spy);
    expect(spy).toHaveBeenCalledTimes(1);

    clearCityModelKitCache();
    await loadCityModelKitAsset('bio_hive', 'house', spy);
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
