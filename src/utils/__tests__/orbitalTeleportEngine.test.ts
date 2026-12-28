import { describe, expect, it } from 'vitest';
import {
  advanceOrbitalGateTick,
  chargeDimensionalGate,
  createInitialOrbitalTeleportState,
  evaluateOrbitalCommandSummary,
  getDimensionalGateUpgradeCost,
  launchCombinedOrbitalAssault,
  teleportArmyReinforcement,
  upgradeDimensionalGate,
  type OrbitalTeleportState,
} from '../orbitalTeleportEngine';

describe('orbitalTeleportEngine (Phase 29 · Part 1)', () => {
  it('1. initializes state with gateLevel 1, 60% warp charge, and 4 bilingual uncontrolled theaters', () => {
    const state = createInitialOrbitalTeleportState();
    expect(state.gateLevel).toBe(1);
    expect(state.warpChargePercent).toBe(60);
    expect(state.teleportedTroopsCount).toBe(0);
    expect(state.operationsCompleted).toBe(0);
    expect(state.recentOps).toEqual([]);
    expect(state.theaters).toHaveLength(4);
    expect(state.theaters.every((t) => t.controlled === false)).toBe(true);
    expect(state.theaters.every((t) => t.nameFa.length > 0 && t.nameEn.length > 0)).toBe(true);
    expect(
      state.theaters.every((t) => t.warpChargeCost >= 15 && t.warpChargeCost <= 50),
    ).toBe(true);
  });

  it('2. upgrades dimensional gate on valid resources, rejects insufficient funds, and enforces level 10 cap', () => {
    const initial = createInitialOrbitalTeleportState();
    const cost = getDimensionalGateUpgradeCost(initial.gateLevel);

    const failInsufficient = upgradeDimensionalGate(initial, {
      materials: cost.materials - 1,
      energy: cost.energy,
      gold: cost.gold,
    });
    expect(failInsufficient.success).toBe(false);
    expect(failInsufficient.updatedState.gateLevel).toBe(1);

    const successUpgrade = upgradeDimensionalGate(initial, {
      materials: cost.materials + 50,
      energy: cost.energy + 30,
      gold: cost.gold + 20,
    });
    expect(successUpgrade.success).toBe(true);
    expect(successUpgrade.updatedState.gateLevel).toBe(2);
    expect(successUpgrade.updatedState.warpChargePercent).toBe(80);
    expect(successUpgrade.updatedResources.materials).toBe(50);
    expect(successUpgrade.updatedResources.energy).toBe(30);
    expect(successUpgrade.updatedResources.gold).toBe(20);

    const maxLevelState: OrbitalTeleportState = {
      ...initial,
      gateLevel: 10,
    };
    expect(getDimensionalGateUpgradeCost(10)).toEqual({
      materials: 0,
      energy: 0,
      gold: 0,
    });
    const failMax = upgradeDimensionalGate(maxLevelState, {
      materials: 99999,
      energy: 99999,
      gold: 99999,
    });
    expect(failMax.success).toBe(false);
    expect(failMax.updatedState.gateLevel).toBe(10);
  });

  it('3. charges dimensional gate (+35% clamped to 100), deducts 40 energy, and rejects when full', () => {
    const initial = createInitialOrbitalTeleportState();

    const charged = chargeDimensionalGate(initial, { energy: 100 });
    expect(charged.success).toBe(true);
    expect(charged.updatedEnergy).toBe(60);
    expect(charged.updatedState.warpChargePercent).toBe(95);

    const chargedToCap = chargeDimensionalGate(charged.updatedState, { energy: 60 });
    expect(chargedToCap.success).toBe(true);
    expect(chargedToCap.updatedEnergy).toBe(20);
    expect(chargedToCap.updatedState.warpChargePercent).toBe(100);

    const failFull = chargeDimensionalGate(chargedToCap.updatedState, { energy: 200 });
    expect(failFull.success).toBe(false);
    expect(failFull.updatedEnergy).toBe(200);
  });

  it('4. teleports army reinforcements instantly and rejects when energy or warp charge is insufficient', () => {
    const initial = createInitialOrbitalTeleportState();

    const deployed = teleportArmyReinforcement(initial, 50, { energy: 80 });
    expect(deployed.success).toBe(true);
    expect(deployed.troopsDeployed).toBe(50);
    expect(deployed.updatedEnergy).toBe(50);
    expect(deployed.updatedState.warpChargePercent).toBe(35);
    expect(deployed.updatedState.teleportedTroopsCount).toBe(50);

    const failLowEnergy = teleportArmyReinforcement(deployed.updatedState, 50, {
      energy: 29,
    });
    expect(failLowEnergy.success).toBe(false);
    expect(failLowEnergy.troopsDeployed).toBe(0);

    const lowWarpState: OrbitalTeleportState = {
      ...initial,
      warpChargePercent: 24,
    };
    const failLowWarp = teleportArmyReinforcement(lowWarpState, 50, {
      energy: 100,
    });
    expect(failLowWarp.success).toBe(false);
    expect(failLowWarp.troopsDeployed).toBe(0);
  });

  it('5. resolves combined assault with full victory, capturing theater and granting full rewards', () => {
    const initial = createInitialOrbitalTeleportState();
    const assault = launchCombinedOrbitalAssault(
      initial,
      'orbital_ring',
      { orbitalPower: 250, groundPower: 250 },
      12,
      42,
    );

    expect(assault.success).toBe(true);
    expect(assault.orbitalVictory).toBe(true);
    expect(assault.groundVictory).toBe(true);
    expect(assault.fullVictory).toBe(true);
    expect(assault.rewardGold).toBe(180);
    expect(assault.rewardMaterials).toBe(140);
    expect(assault.updatedState.operationsCompleted).toBe(1);
    expect(assault.updatedState.warpChargePercent).toBe(45);
    expect(
      assault.updatedState.theaters.find((t) => t.id === 'orbital_ring')?.controlled,
    ).toBe(true);
    expect(assault.updatedState.recentOps[0]?.year).toBe(12);
  });

  it('6. handles partial victory (orbital victory only -> 30% salvage rewards, theater remains uncontrolled)', () => {
    const initial = createInitialOrbitalTeleportState();
    const assault = launchCombinedOrbitalAssault(
      initial,
      'surface_citadel',
      { orbitalPower: 300, groundPower: 10 },
      18,
      77,
    );

    expect(assault.success).toBe(true);
    expect(assault.orbitalVictory).toBe(true);
    expect(assault.groundVictory).toBe(false);
    expect(assault.fullVictory).toBe(false);
    expect(assault.rewardGold).toBe(Math.round(320 * 0.3));
    expect(assault.rewardMaterials).toBe(Math.round(260 * 0.3));
    expect(assault.updatedState.operationsCompleted).toBe(0);
    expect(
      assault.updatedState.theaters.find((t) => t.id === 'surface_citadel')?.controlled,
    ).toBe(false);
  });

  it('7. yields 0 rewards on double defeat and caps recentOps log at 10 entries', () => {
    let state: OrbitalTeleportState = {
      ...createInitialOrbitalTeleportState(),
      warpChargePercent: 100,
    };

    for (let i = 1; i <= 12; i += 1) {
      state = { ...state, warpChargePercent: 100 };
      const res = launchCombinedOrbitalAssault(
        state,
        'subspace_rift',
        { orbitalPower: 1, groundPower: 1 },
        100 + i,
        i * 13,
      );
      expect(res.success).toBe(true);
      expect(res.orbitalVictory).toBe(false);
      expect(res.groundVictory).toBe(false);
      expect(res.fullVictory).toBe(false);
      expect(res.rewardGold).toBe(0);
      expect(res.rewardMaterials).toBe(0);
      state = res.updatedState;
    }

    expect(state.recentOps).toHaveLength(10);
    expect(state.recentOps[0].year).toBe(112);
    expect(state.recentOps[9].year).toBe(103);
  });

  it('8. rejects assaults on already controlled theaters or when warp charge is insufficient', () => {
    const initial = createInitialOrbitalTeleportState();
    const captured = launchCombinedOrbitalAssault(
      initial,
      'orbital_ring',
      { orbitalPower: 300, groundPower: 300 },
      5,
      10,
    );
    expect(captured.fullVictory).toBe(true);

    const repeatAttempt = launchCombinedOrbitalAssault(
      captured.updatedState,
      'orbital_ring',
      { orbitalPower: 300, groundPower: 300 },
      6,
      11,
    );
    expect(repeatAttempt.success).toBe(false);
    expect(repeatAttempt.rewardGold).toBe(0);

    const lowWarpState: OrbitalTeleportState = {
      ...initial,
      warpChargePercent: 10,
    };
    const failWarp = launchCombinedOrbitalAssault(
      lowWarpState,
      'surface_citadel',
      { orbitalPower: 500, groundPower: 500 },
      7,
      12,
    );
    expect(failWarp.success).toBe(false);
  });

  it('9. advances yearly tick with deterministic warp recharge, tribute gold, and rank progression', () => {
    const initial = createInitialOrbitalTeleportState();
    expect(evaluateOrbitalCommandSummary(initial).rankEn).toBe('Gate Operator');

    const tickUncontrolled = advanceOrbitalGateTick(initial, 99);
    expect(tickUncontrolled.updatedState.warpChargePercent).toBe(60 + 18);
    expect(tickUncontrolled.tributeGold).toBe(0);

    const withControlled: OrbitalTeleportState = {
      ...initial,
      gateLevel: 3,
      warpChargePercent: 40,
      operationsCompleted: 3,
      theaters: initial.theaters.map((t, idx) =>
        idx < 3 ? { ...t, controlled: true } : t,
      ),
    };
    const tickControlled = advanceOrbitalGateTick(withControlled, 2025);
    const tickControlledSameSeed = advanceOrbitalGateTick(withControlled, 2025);

    expect(tickControlled.updatedState.warpChargePercent).toBe(40 + (15 + 3 * 3));
    expect(tickControlled.tributeGold).toBeGreaterThanOrEqual(75);
    expect(tickControlled.tributeGold).toBe(tickControlledSameSeed.tributeGold);
    expect(tickControlled.summary.rankEn).toBe('Dimensional Grand Marshal');
    expect(tickControlled.summary.rankFa).toBe('فرمانده بُعدی مطلق');
    expect(tickControlled.summary.synergyBonusPercent).toBe(3 * 5 + 3 * 10);
  });

  it('10. guards against NaN, Infinity, and negative numeric inputs across all engine functions', () => {
    const poisonedState: OrbitalTeleportState = {
      gateLevel: Number.NaN,
      warpChargePercent: Number.NEGATIVE_INFINITY,
      teleportedTroopsCount: -40,
      operationsCompleted: Number.POSITIVE_INFINITY,
      theaters: createInitialOrbitalTeleportState().theaters,
      recentOps: [],
    };

    const cost = getDimensionalGateUpgradeCost(Number.NaN);
    expect(Number.isFinite(cost.materials)).toBe(true);
    expect(cost.materials).toBeGreaterThan(0);

    const badTeleport = teleportArmyReinforcement(poisonedState, Number.NaN, {
      energy: Number.POSITIVE_INFINITY,
    });
    expect(badTeleport.success).toBe(false);
    expect(badTeleport.troopsDeployed).toBe(0);

    const negativeTeleport = teleportArmyReinforcement(
      createInitialOrbitalTeleportState(),
      -25,
      { energy: 100 },
    );
    expect(negativeTeleport.success).toBe(false);

    const cappedTeleport = teleportArmyReinforcement(
      createInitialOrbitalTeleportState(),
      9999,
      { energy: 100 },
    );
    expect(cappedTeleport.success).toBe(true);
    expect(cappedTeleport.troopsDeployed).toBe(500);

    const safeAssault = launchCombinedOrbitalAssault(
      { ...createInitialOrbitalTeleportState(), warpChargePercent: 100 },
      'orbital_ring',
      { orbitalPower: Number.NaN, groundPower: -500 },
      Number.NaN,
      Number.POSITIVE_INFINITY,
    );
    expect(safeAssault.success).toBe(true);
    expect(Number.isFinite(safeAssault.updatedState.warpChargePercent)).toBe(true);
    expect(safeAssault.updatedState.recentOps[0].year).toBeGreaterThanOrEqual(1);

    const safeTick = advanceOrbitalGateTick(poisonedState, Number.NaN);
    expect(Number.isFinite(safeTick.updatedState.warpChargePercent)).toBe(true);
    expect(Number.isFinite(safeTick.tributeGold)).toBe(true);
    expect(safeTick.summary.controlledTheaters).toBe(0);
  });
});
