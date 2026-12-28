import { describe, expect, it } from 'vitest';
import {
  applyHotelRest,
  createDefaultCityHotelState,
  evaluateHotelRestAvailability,
  getHotelRestPackages,
} from '../cityHotelEngine';

describe('cityHotelEngine stay buttons & feedback', () => {
  it('exposes the 75 gold warm suite and 160 gold royal chamber at city level 1', () => {
    const packages = getHotelRestPackages(1);
    const warm = packages.find((p) => p.id === 'warm_suite');
    const royal = packages.find((p) => p.id === 'royal_chamber');

    expect(warm?.goldCost).toBe(75);
    expect(royal?.goldCost).toBe(160);
  });

  it('deducts gold, restores energy & morale, and keeps input state immutable on valid stay', () => {
    const initialState = createDefaultCityHotelState();
    const packages = getHotelRestPackages(1);
    const royal = packages.find((p) => p.id === 'royal_chamber')!;
    const warm = packages.find((p) => p.id === 'warm_suite')!;

    const royalResult = applyHotelRest(initialState, royal, 300, 4, {
      battleEnergy: 10,
      maxBattleEnergy: 100,
      planetEnergy: 20,
      planetEnergyCap: 200,
      moralePct: 60,
    });

    expect(royalResult.ok).toBe(true);
    expect(royalResult.reason).toBe('ok');
    expect(royalResult.nextGold).toBe(140);
    expect(royalResult.energyGained).toBe(royal.energyRestore);
    expect(royalResult.moraleBoostPct).toBe(royal.moraleBoostPct);
    expect(royalResult.nextState.lastRestGameDay).toBe(4);
    expect(initialState.lastRestGameDay).toBe(0);
    expect(royalResult.messageFa).toContain('تالار شاهانه');
    expect(royalResult.messageFa).toContain('۱۶۰');

    const warmResult = applyHotelRest(royalResult.nextState, warm, royalResult.nextGold, 4, {
      battleEnergy: 20,
      maxBattleEnergy: 100,
      planetEnergy: 40,
      planetEnergyCap: 200,
      moralePct: 70,
    });
    expect(warmResult.ok).toBe(true);
    expect(warmResult.nextGold).toBe(65);
    expect(warmResult.messageFa).toContain('سوئیت گرم');
    expect(warmResult.messageFa).toContain('۷۵');
  });

  it('returns clear Persian feedback when gold is insufficient for royal or warm stay', () => {
    const state = createDefaultCityHotelState();
    const royal = getHotelRestPackages(1).find((p) => p.id === 'royal_chamber')!;

    const res = applyHotelRest(state, royal, 50, 2, {
      battleEnergy: 10,
      maxBattleEnergy: 100,
      moralePct: 50,
    });

    expect(res.ok).toBe(false);
    expect(res.reason).toBe('insufficient_gold');
    expect(res.nextGold).toBe(50);
    expect(res.energyGained).toBe(0);
    expect(res.moraleBoostPct).toBe(0);
    expect(res.messageFa).toContain('طلای کافی');
    expect(res.messageFa).toContain('۱۶۰');
    expect(res.messageFa).toContain('۵۰');
  });

  it('blocks rest with clear Persian message when both energy and morale are full', () => {
    const state = createDefaultCityHotelState();
    const warm = getHotelRestPackages(1).find((p) => p.id === 'warm_suite')!;

    const availability = evaluateHotelRestAvailability(warm, 500, {
      battleEnergy: 100,
      maxBattleEnergy: 100,
      planetEnergy: 200,
      planetEnergyCap: 200,
      moralePct: 100,
    });

    expect(availability.allowed).toBe(false);
    expect(availability.reason).toBe('already_full');
    expect(availability.messageFa).toContain('انرژی و روحیه');

    const res = applyHotelRest(state, warm, 500, 3, {
      battleEnergy: 100,
      maxBattleEnergy: 100,
      planetEnergy: 200,
      planetEnergyCap: 200,
      moralePct: 100,
    });
    expect(res.ok).toBe(false);
    expect(res.nextGold).toBe(500);
    expect(res.nextState.lastRestGameDay).toBe(0);
  });

  it('explains when energy is already full but allows morale boost', () => {
    const state = createDefaultCityHotelState();
    const warm = getHotelRestPackages(1).find((p) => p.id === 'warm_suite')!;

    const res = applyHotelRest(state, warm, 200, 5, {
      battleEnergy: 100,
      maxBattleEnergy: 100,
      planetEnergy: 200,
      planetEnergyCap: 200,
      moralePct: 72,
    });

    expect(res.ok).toBe(true);
    expect(res.nextGold).toBe(125);
    expect(res.energyGained).toBe(0);
    expect(res.moraleBoostPct).toBe(warm.moraleBoostPct);
    expect(res.messageFa).toContain('انرژی شما پیش‌تر پر بود');
    expect(res.messageFa).toContain('روحیه');
  });

  it('rejects non-finite numeric inputs safely without corrupting state', () => {
    const state = createDefaultCityHotelState();
    const royal = getHotelRestPackages(1).find((p) => p.id === 'royal_chamber')!;

    const nanRes = applyHotelRest(state, royal, Number.NaN, 1);
    expect(nanRes.ok).toBe(false);
    expect(nanRes.reason).toBe('invalid');
    expect(Number.isFinite(nanRes.nextGold)).toBe(true);

    const infRes = applyHotelRest(state, royal, Number.POSITIVE_INFINITY, 1);
    expect(infRes.ok).toBe(false);
    expect(infRes.reason).toBe('invalid');
    expect(Number.isFinite(infRes.nextGold)).toBe(true);
  });
});
