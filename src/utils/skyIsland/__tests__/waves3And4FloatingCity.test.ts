import { describe, expect, it } from 'vitest';
import {
  SKY_ISLAND_DISTRICT_REGISTRY,
  SKY_ISLAND_GLOBAL_PHASE_NUMBER,
  SKY_ISLAND_ROADMAP_CURRENT_PHASE,
} from '../skyIslandCoreEngine';
import {
  RADIAL_ROAD_CONFIG,
  RADIAL_ROAD_SURFACE_Y,
  computeRadialRoadLayout,
  computeRadialRoadSnapshot,
  constructRadialRoadNetwork,
  loadRadialRoadState,
  maintainRadialRoadNetwork,
  setRadialRoadMode,
} from '../radialRoadNetwork';
import {
  CENTRAL_PLAZA_SURFACE_Y,
  computeCentralPlazaTerraceSpec,
  constructCentralPlazaTerrace,
} from '../centralPlazaTerrace';
import {
  ROAD_CURB_SURFACE_Y,
  computeRoadCurbSegments,
  constructRoadCurbDetails,
} from '../roadCurbDetails';
import {
  SMART_PLOT_TOTAL_SLOTS,
  computeSmartPlotAlignments,
  constructSmartPlotAlignmentGrid,
} from '../smartPlotAlignmentGrid';
import {
  constructInstancedCityCitizens,
  createCityCitizenTransformBuffer,
  fillCityCitizenTransformInto,
  getCityCitizenCountForQuality,
} from '../instancedCityCitizens';
import {
  computeGrandTownHallSpec,
  constructGrandTownHall,
} from '../grandTownHallMesh';
import {
  computeResidentialHouseInstances,
  constructResidentialHousePack,
} from '../residentialHousePack';
import {
  HOUSE_VISUAL_MAX_LEVEL,
  constructHouseLevelVisuals,
  loadHouseVisualsState,
  resolveHouseLevelVisualSpec,
  upgradeHouseVisualTier,
} from '../houseLevelVisuals';
import {
  computeGoldenDomeMonumentsSpec,
  constructGoldenDomeMonuments,
} from '../goldenDomeMonuments';
import {
  computeNeighborhoodPropsSnapshot,
  constructNeighborhoodProps,
  createNeighborhoodPropTransformBuffer,
  fillNeighborhoodPropTransformInto,
  getNeighborhoodPropCountForQuality,
  loadNeighborhoodPropsState,
} from '../neighborhoodPropsInstancer';
import { tickDistrictIntegrity } from '../skyIslandDistrictFactory';
import {
  UNIFIED_GAMEPLAY_SUBSYSTEM_PREFIXES,
  collectSubsystemLocalStateForSave,
  listAllSubsystemKeysForSave,
  restoreSubsystemLocalStateForSave,
} from '../../unifiedSubsystemBackupEngine';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

describe('Roadmap 4 — Waves 3 & 4 (Phases 11–20 / Global 141–150)', () => {
  it('advances roadmap counters to Phase 20 (Global 150) and activates Waves 3 & 4 in registry', () => {
    expect(SKY_ISLAND_ROADMAP_CURRENT_PHASE).toBeGreaterThanOrEqual(20);
    expect(SKY_ISLAND_GLOBAL_PHASE_NUMBER).toBeGreaterThanOrEqual(150);

    const w3 = SKY_ISLAND_DISTRICT_REGISTRY.find((d) => d.id === 'radial_plaza_citizens');
    const w4 = SKY_ISLAND_DISTRICT_REGISTRY.find((d) => d.id === 'grand_town_hall_golden_quarter');
    expect(w3?.isActiveInCurrentBuild).toBe(true);
    expect(w4?.isActiveInCurrentBuild).toBe(true);
  });

  it('enforces anti-Z-fighting vertical surface layering across roads, plaza, and curbs', () => {
    expect(RADIAL_ROAD_SURFACE_Y).toBeGreaterThan(0);
    expect(CENTRAL_PLAZA_SURFACE_Y).toBeGreaterThan(RADIAL_ROAD_SURFACE_Y);
    expect(ROAD_CURB_SURFACE_Y).toBeGreaterThan(CENTRAL_PLAZA_SURFACE_Y);

    const roads = computeRadialRoadLayout();
    expect(roads.filter((s) => s.kind === 'ring').length).toBe(2);
    expect(roads.filter((s) => s.kind === 'radial').length).toBe(8);

    const plaza = computeCentralPlazaTerraceSpec();
    expect(plaza.stairFlights.length).toBe(4);

    const curbs = computeRoadCurbSegments();
    expect(curbs.length).toBeGreaterThan(60);
  });

  it('aligns all 16 build plots toward the nearest ring road with entrance walkways', () => {
    const plots = computeSmartPlotAlignments();
    expect(plots.length).toBe(SMART_PLOT_TOTAL_SLOTS);
    for (const p of plots) {
      expect(Number.isFinite(p.facingRad)).toBe(true);
      const len = Math.hypot(p.walkwayEndX - p.walkwayStartX, p.walkwayEndZ - p.walkwayStartZ);
      expect(len).toBeGreaterThan(0.5);
    }
  });

  it('scales InstancedMesh citizen and prop counts by mobile quality and freezes on reducedMotion', () => {
    expect(getCityCitizenCountForQuality('high')).toBe(48);
    expect(getCityCitizenCountForQuality('medium')).toBe(28);
    expect(getCityCitizenCountForQuality('medium', 'balanced')).toBe(14);
    expect(getCityCitizenCountForQuality('high', 'ultra_cool')).toBe(8);

    expect(getNeighborhoodPropCountForQuality('high')).toBe(64);
    expect(getNeighborhoodPropCountForQuality('medium')).toBe(40);
    expect(getNeighborhoodPropCountForQuality('medium', 'balanced')).toBe(20);
    expect(getNeighborhoodPropCountForQuality('high', 'ultra_cool')).toBe(12);

    const bufA = createCityCitizenTransformBuffer();
    const bufB = createCityCitizenTransformBuffer();
    fillCityCitizenTransformInto(bufA, 3, 28, 0, true);
    fillCityCitizenTransformInto(bufB, 3, 28, 42.5, true);
    expect(bufA).toEqual(bufB);
    expect(bufA.bobOffset).toBe(0);

    const propBuf = createNeighborhoodPropTransformBuffer();
    fillNeighborhoodPropTransformInto(propBuf, 0, 40);
    expect(propBuf.kind).toBe('lantern');
    expect(Number.isFinite(propBuf.x)).toBe(true);
  });

  it('implements Wave 4 town hall, residential house pack, Lv.1–5 evolution, and golden domes', () => {
    const townHall = computeGrandTownHallSpec();
    expect(townHall.columnCount).toBe(6);
    expect(townHall.roofHex).toBe('#c83e37');

    const houses = computeResidentialHouseInstances();
    expect(houses.length).toBeGreaterThanOrEqual(10);

    const lv1 = resolveHouseLevelVisualSpec(1);
    const lv5 = resolveHouseLevelVisualSpec(5);
    expect(lv1.stories).toBe(1);
    expect(lv1.hasSolarRoofPanels).toBe(false);
    expect(lv5.stories).toBe(2);
    expect(lv5.hasSolarRoofPanels).toBe(true);
    expect(lv5.heightScale).toBeGreaterThan(lv1.heightScale);

    const domes = computeGoldenDomeMonumentsSpec();
    expect(domes.length).toBeGreaterThanOrEqual(3);
    expect(domes[0].metalness).toBeGreaterThan(0.5);
  });

  it('isolates state per saveId, enforces anti-Soft-Lock >= 0.6 floor, and supports Lv.1→5 upgrades', () => {
    const store = createMemoryStorage();
    constructRadialRoadNetwork('slot_a', 1000, store);
    setRadialRoadMode('slot_a', 'ceremonial_marble', 1010, store);
    expect(loadRadialRoadState('slot_a', store).isConstructed).toBe(true);
    expect(loadRadialRoadState('slot_b', store).isConstructed).toBe(false);

    const worn = tickDistrictIntegrity(RADIAL_ROAD_CONFIG, loadRadialRoadState('slot_a', store), 500, 2000);
    expect(worn.integrityPercent).toBe(0);
    const snap = computeRadialRoadSnapshot({ houseUpgradeLevel: 5 }, worn, 10);
    expect(snap.efficiencyFactor).toBeGreaterThanOrEqual(0.6);
    expect(snap.needsMaintenance).toBe(true);

    maintainRadialRoadNetwork('slot_a', 2100, store);
    expect(loadRadialRoadState('slot_a', store).integrityPercent).toBe(100);

    constructHouseLevelVisuals('slot_a', 3000, store);
    for (let i = 0; i < 6; i += 1) {
      upgradeHouseVisualTier('slot_a', 3100 + i, store);
    }
    expect(loadHouseVisualsState('slot_a', store).level).toBe(HOUSE_VISUAL_MAX_LEVEL);
  });

  it('registers all 10 Wave 3–4 localStorage keys in unifiedSubsystemBackupEngine for round-trip backup', () => {
    const expectedPrefixes = [
      'takvin_sky_island_radial_roads_v1_',
      'takvin_sky_island_central_plaza_v1_',
      'takvin_sky_island_road_curbs_v1_',
      'takvin_sky_island_smart_plots_v1_',
      'takvin_sky_island_city_citizens_v1_',
      'takvin_sky_island_town_hall_v1_',
      'takvin_sky_island_residential_pack_v1_',
      'takvin_sky_island_house_visuals_v1_',
      'takvin_sky_island_golden_domes_v1_',
      'takvin_sky_island_neighborhood_props_v1_',
    ];
    for (const prefix of expectedPrefixes) {
      expect(UNIFIED_GAMEPLAY_SUBSYSTEM_PREFIXES).toContain(prefix);
    }

    const store = createMemoryStorage();
    constructRadialRoadNetwork('save_orig', 100, store);
    constructCentralPlazaTerrace('save_orig', 101, store);
    constructRoadCurbDetails('save_orig', 102, store);
    constructSmartPlotAlignmentGrid('save_orig', 103, store);
    constructInstancedCityCitizens('save_orig', 104, store);
    constructGrandTownHall('save_orig', 105, store);
    constructResidentialHousePack('save_orig', 106, store);
    constructHouseLevelVisuals('save_orig', 107, store);
    constructGoldenDomeMonuments('save_orig', 108, store);
    constructNeighborhoodProps('save_orig', 109, store);

    const keys = listAllSubsystemKeysForSave('save_orig', store);
    for (const prefix of expectedPrefixes) { expect(keys).toContain(`${prefix}save_orig`); }

    const bundle = collectSubsystemLocalStateForSave('save_orig', store);
    restoreSubsystemLocalStateForSave('save_dest', bundle, { storageOverride: store });

    const destProps = loadNeighborhoodPropsState('save_dest', store);
    expect(destProps.isConstructed).toBe(true);
    const destSnap = computeNeighborhoodPropsSnapshot({ houseUpgradeLevel: 5 }, destProps, 19);
    expect(destSnap.synergyMultiplier).toBeGreaterThan(1.5);
  });
});
