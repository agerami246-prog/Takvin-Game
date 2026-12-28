/**
 * @file waves5And6FloatingCity.test.ts
 * @description Integration & unit test suite for Roadmap 4 — Waves 5 & 6
 * (Phases 21–30 / Global Phases 151–160).
 */

import { describe, expect, it, beforeEach } from 'vitest';
import {
  SKY_ISLAND_DISTRICT_REGISTRY,
  SKY_ISLAND_GLOBAL_PHASE_NUMBER,
  SKY_ISLAND_ROADMAP_CURRENT_PHASE,
} from '../skyIslandCoreEngine';
import {
  OBSERVATORY_CONFIG,
  computeObservatorySpec,
  constructObservatory,
  getObservatorySweepAngle,
  loadObservatoryState,
  computeObservatorySnapshot,
} from '../observatoryBuildingMesh';
import {
  QUANTUM_REACTOR_CONFIG,
  computeQuantumReactorSpec,
  constructQuantumReactor,
  getQuantumCorePulse,
} from '../quantumReactorMesh';
import {
  PLANETARY_DEFENSE_CONFIG,
  computePlanetaryDefenseSpec,
  constructPlanetaryDefense,
} from '../planetaryDefenseMesh';
import {
  SOLAR_ISLETS_CONFIG,
  SOLAR_ISLET_ARRAY_COUNT,
  computeSolarIsletArraySpecs,
  constructSolarIslets,
  getSolarPanelCountForQuality,
} from '../solarIsletStructures';
import {
  WORKSHOP_VISUALS_CONFIG,
  WORKSHOP_VISUALS_MAX_LEVEL,
  constructWorkshopVisuals,
  resolveWorkshopLevelVisualSpec,
  upgradeWorkshopVisualsLevel,
} from '../workshopLevelVisuals';
import {
  BIO_DOME_SHELL_CONFIG,
  computeBioDomeShellSpec,
  constructBioDomeShell,
} from '../bioDomeShellMesh';
import {
  BIO_DOME_INTERIOR_CONFIG,
  computeBioDomeInteriorSpec,
  constructBioDomeInterior,
} from '../bioDomeInteriorWorld';
import {
  SPACEPORT_PAD_CONFIG,
  computeSpaceportPadSpec,
  constructSpaceportPad,
} from '../spaceportPadMesh';
import {
  GALACTIC_ROCKET_CONFIG,
  computeGalacticRocketSpec,
  constructGalacticRocket,
} from '../galacticRocketMesh';
import {
  ROCKET_LAUNCH_CONFIG,
  constructRocketLaunch,
  createRocketLaunchFrameBuffer,
  fillRocketLaunchFrameInto,
  getRocketExhaustParticleCount,
} from '../rocketLaunchSequence';
import {
  UNIFIED_GAMEPLAY_SUBSYSTEM_PREFIXES,
  collectSubsystemLocalStateForSave,
  listAllSubsystemKeysForSave,
  restoreSubsystemLocalStateForSave,
} from '../../unifiedSubsystemBackupEngine';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

const memoryStorage = createMemoryStorage();
Object.defineProperty(globalThis, 'localStorage', {
  value: memoryStorage,
  configurable: true,
  writable: true,
});
Object.defineProperty(globalThis, 'window', {
  value: { localStorage: memoryStorage },
  configurable: true,
  writable: true,
});

describe('Roadmap 4 — Waves 5 & 6 (Phases 21–30 / Global 151–160)', () => {
  beforeEach(() => {
    memoryStorage.clear();
  });

  it('activates Wave 5 and Wave 6 in SKY_ISLAND_DISTRICT_REGISTRY and advances phase pointers to 30/160', () => {
    expect(SKY_ISLAND_ROADMAP_CURRENT_PHASE).toBeGreaterThanOrEqual(30);
    expect(SKY_ISLAND_GLOBAL_PHASE_NUMBER).toBeGreaterThanOrEqual(160);
    const wave5 = SKY_ISLAND_DISTRICT_REGISTRY.find((d) => d.id === 'observatory_quantum_defense');
    const wave6 = SKY_ISLAND_DISTRICT_REGISTRY.find((d) => d.id === 'bio_dome_spaceport');
    expect(wave5?.isActiveInCurrentBuild).toBe(true);
    expect(wave6?.isActiveInCurrentBuild).toBe(true);
  });

  it('enforces Lv.5 main house lock and anti-Soft-Lock efficiency floor >= 0.6', () => {
    const state = constructObservatory('save_lv_check', 1000);
    const lockedSnap = computeObservatorySnapshot({ houseUpgradeLevel: 4 }, state, 20, 20);
    expect(lockedSnap.isUnlocked).toBe(false);

    const unlockedSnap = computeObservatorySnapshot({ houseUpgradeLevel: 5 }, state, 20, 20);
    expect(unlockedSnap.isUnlocked).toBe(true);

    const degraded = { ...state, integrityPercent: 0 };
    const degradedSnap = computeObservatorySnapshot({ houseUpgradeLevel: 5 }, degraded, 20, 20);
    expect(degradedSnap.efficiencyFactor).toBeGreaterThanOrEqual(0.6);
  });

  it('verifies Wave 5 Observatory, Quantum Reactor, Planetary Defense, Solar Islets, and Workshop Lv.1–10', () => {
    const obs = computeObservatorySpec();
    expect(obs.dishCount).toBe(3);
    expect(getObservatorySweepAngle(12, true)).toBe(getObservatorySweepAngle(0, true));

    const qr = computeQuantumReactorSpec();
    expect(qr.ringRadii.length).toBe(3);
    expect(getQuantumCorePulse(10, true)).toBe(1);

    const def = computePlanetaryDefenseSpec();
    expect(def.centerX).toBeLessThan(0);

    expect(getSolarPanelCountForQuality('high')).toBe(SOLAR_ISLET_ARRAY_COUNT);
    expect(getSolarPanelCountForQuality('medium', 'balanced')).toBe(4);
    expect(getSolarPanelCountForQuality('high', 'ultra_cool')).toBe(3);
    expect(computeSolarIsletArraySpecs().length).toBe(SOLAR_ISLET_ARRAY_COUNT);

    constructWorkshopVisuals('ws_save', 1000);
    let lvState = upgradeWorkshopVisualsLevel('ws_save', 2000);
    for (let i = 0; i < 12; i += 1) {
      lvState = upgradeWorkshopVisualsLevel('ws_save', 3000 + i);
    }
    expect(lvState.level).toBe(WORKSHOP_VISUALS_MAX_LEVEL);
    const lv1 = resolveWorkshopLevelVisualSpec(1);
    const lv10 = resolveWorkshopLevelVisualSpec(10);
    expect(lv1.hasCrownRing).toBe(false);
    expect(lv10.hasCrownRing).toBe(true);
    expect(lv10.spireCount).toBeGreaterThan(lv1.spireCount);
  });

  it('prevents Bio-Dome mobile alpha-sorting glitches via renderOrder and depthWrite: false', () => {
    const shell = computeBioDomeShellSpec();
    const interior = computeBioDomeInteriorSpec();
    expect(shell.depthWrite).toBe(false);
    expect(interior.renderOrder).toBeLessThan(shell.renderOrder);
    expect(interior.trees.length).toBeGreaterThanOrEqual(4);
  });

  it('runs deterministic Zero-Allocation Rocket Launch state machine and scales exhaust by thermal preset', () => {
    const pad = computeSpaceportPadSpec();
    const rocket = computeGalacticRocketSpec();
    expect(pad.centerX).toBeGreaterThan(0);
    expect(rocket.padX).toBe(pad.centerX);

    expect(getRocketExhaustParticleCount('high')).toBe(48);
    expect(getRocketExhaustParticleCount('medium', 'balanced')).toBe(18);
    expect(getRocketExhaustParticleCount('high', 'ultra_cool')).toBe(0);
    expect(getRocketExhaustParticleCount('high', 'high_quality', true)).toBe(0);

    const buf = createRocketLaunchFrameBuffer();
    fillRocketLaunchFrameInto(buf, 1.0, 'ceremonial_cycle', false);
    expect(buf.phase).toBe('idle');
    fillRocketLaunchFrameInto(buf, 5.0, 'ceremonial_cycle', false);
    expect(buf.phase).toBe('countdown');
    fillRocketLaunchFrameInto(buf, 9.0, 'ceremonial_cycle', false);
    expect(buf.phase).toBe('ascending');
    expect(buf.altitudeOffset).toBeGreaterThan(0);
    fillRocketLaunchFrameInto(buf, 15.0, 'ceremonial_cycle', false);
    expect(buf.phase).toBe('orbital_return');

    fillRocketLaunchFrameInto(buf, 9.0, 'ceremonial_cycle', true);
    expect(buf.phase).toBe('idle');
    expect(buf.altitudeOffset).toBe(0);
  });

  it('isolates all 10 Wave 5 & 6 keys by saveId and round-trips through unifiedSubsystemBackupEngine', () => {
    const saveA = 'save_waves56_alpha';
    const saveB = 'save_waves56_beta';

    constructObservatory(saveA, 100);
    constructQuantumReactor(saveA, 101);
    constructPlanetaryDefense(saveA, 102);
    constructSolarIslets(saveA, 103);
    constructWorkshopVisuals(saveA, 104);
    constructBioDomeShell(saveA, 105);
    constructBioDomeInterior(saveA, 106);
    constructSpaceportPad(saveA, 107);
    constructGalacticRocket(saveA, 108);
    constructRocketLaunch(saveA, 109);

    expect(loadObservatoryState(saveA).isConstructed).toBe(true);
    expect(loadObservatoryState(saveB).isConstructed).toBe(false);

    const expectedPrefixes = [
      OBSERVATORY_CONFIG.storagePrefix,
      QUANTUM_REACTOR_CONFIG.storagePrefix,
      PLANETARY_DEFENSE_CONFIG.storagePrefix,
      SOLAR_ISLETS_CONFIG.storagePrefix,
      WORKSHOP_VISUALS_CONFIG.storagePrefix,
      BIO_DOME_SHELL_CONFIG.storagePrefix,
      BIO_DOME_INTERIOR_CONFIG.storagePrefix,
      SPACEPORT_PAD_CONFIG.storagePrefix,
      GALACTIC_ROCKET_CONFIG.storagePrefix,
      ROCKET_LAUNCH_CONFIG.storagePrefix,
    ];
    const keys = listAllSubsystemKeysForSave(saveA, memoryStorage);
    for (const prefix of expectedPrefixes) {
      expect(UNIFIED_GAMEPLAY_SUBSYSTEM_PREFIXES).toContain(prefix);
      expect(keys).toContain(`${prefix}${saveA}`);
    }

    const bundle = collectSubsystemLocalStateForSave(saveA, memoryStorage);
    memoryStorage.clear();
    expect(loadObservatoryState(saveA).isConstructed).toBe(false);
    restoreSubsystemLocalStateForSave(saveA, bundle, { storageOverride: memoryStorage });
    expect(loadObservatoryState(saveA).isConstructed).toBe(true);
  });
});
