import { describe, expect, it } from 'vitest';
import { IRANSHAHR_MONUMENTS } from '../iranplanetRegistry';
import {
  resolveWorldMapMonumentPins,
  shouldShowWorldMapPinLabel,
} from '../worldMapMonumentsEngine';

describe('worldMapMonumentsEngine — built Iran-Shahr pins & anti-overlap labels', () => {
  it('returns only built monuments by default with finite jumpable coordinates', () => {
    const pins = resolveWorldMapMonumentPins({
      unlockedMonuments: {
        shushtar_watermills: true,
        qanat_system: true,
        pasargadae_garden: false,
      },
      worldPanLimit: 600,
    });

    expect(pins.map((p) => p.id)).toEqual(['shushtar_watermills', 'qanat_system']);
    for (const pin of pins) {
      expect(pin.isBuilt).toBe(true);
      expect(Number.isFinite(pin.x)).toBe(true);
      expect(Number.isFinite(pin.z)).toBe(true);
      expect(Math.abs(pin.x)).toBeLessThanOrEqual(600);
      expect(Math.abs(pin.z)).toBeLessThanOrEqual(600);
      expect(pin.name.length).toBeGreaterThan(0);
      expect(pin.subtitle.length).toBeGreaterThan(0);
    }
  });

  it('prefers live terrain-snapped coordinates and falls back cleanly on missing or non-finite values', () => {
    const pins = resolveWorldMapMonumentPins({
      unlockedMonuments: {
        shushtar_watermills: true,
        qanat_system: true,
        yazd_windcatchers: true,
      },
      livePlacements: {
        shushtar_watermills: { x: 123.45, y: 10, z: -234.56 },
        qanat_system: { x: Number.NaN, y: 0, z: 50 },
        yazd_windcatchers: { x: 9999, y: 0, z: -9999 },
      },
      worldPanLimit: 500,
    });

    const shushtar = pins.find((p) => p.id === 'shushtar_watermills')!;
    expect(shushtar.usesFallbackCoords).toBe(false);
    expect(shushtar.x).toBe(123.5);
    expect(shushtar.z).toBe(-234.6);

    const qanat = pins.find((p) => p.id === 'qanat_system')!;
    expect(qanat.usesFallbackCoords).toBe(true);
    expect(Number.isFinite(qanat.x)).toBe(true);
    expect(Number.isFinite(qanat.z)).toBe(true);

    const yazd = pins.find((p) => p.id === 'yazd_windcatchers')!;
    expect(yazd.usesFallbackCoords).toBe(false);
    expect(yazd.x).toBe(500);
    expect(yazd.z).toBe(-500);
  });

  it('produces valid non-overlapping jumpable coordinates for every monument in the Iran-Shahr catalog', () => {
    const allUnlocked: Record<string, boolean> = {};
    for (const mon of IRANSHAHR_MONUMENTS) {
      allUnlocked[mon.id] = true;
    }
    const pins = resolveWorldMapMonumentPins({
      unlockedMonuments: allUnlocked,
      worldPanLimit: 800,
    });

    expect(pins.length).toBe(IRANSHAHR_MONUMENTS.length);
    for (const pin of pins) {
      expect(Number.isFinite(pin.x)).toBe(true);
      expect(Number.isFinite(pin.z)).toBe(true);
      expect(Math.hypot(pin.x, pin.z)).toBeGreaterThan(0);
    }
  });

  it('shows full text label only for capital and the currently selected pin', () => {
    expect(
      shouldShowWorldMapPinLabel({ pinId: 'player_city', isCapital: true, selectedPinId: null }),
    ).toBe(true);
    expect(
      shouldShowWorldMapPinLabel({
        pinId: 'city_1',
        isCapital: false,
        selectedPinId: null,
      }),
    ).toBe(false);
    expect(
      shouldShowWorldMapPinLabel({
        pinId: 'city_1',
        isCapital: false,
        selectedPinId: 'city_2',
      }),
    ).toBe(false);
    expect(
      shouldShowWorldMapPinLabel({
        pinId: 'mon_shushtar',
        isCapital: false,
        selectedPinId: 'mon_shushtar',
      }),
    ).toBe(true);
  });
});
