import { describe, expect, it } from 'vitest';
import {
  LOW_FUEL_WARNING_THRESHOLD,
  advanceFleetTick,
  assignShipToFleet,
  buildPlanetaryFuelStatusSeries,
  calculateFleetArrivalEstimate,
  calculateFleetEfficiencyMetrics,
  calculateFleetStats,
  createFleet,
  dispatchFleet,
  formatEtaDurationFa,
  getReturningLowFuelFleets,
  recallFleet,
  refuelFleet,
  removeShipFromFleet,
  type FleetState,
} from '../fleetEngine';
import {
  calculateTripFuelCost,
  createSpaceship,
  type SpaceshipState,
} from '../spaceshipEngine';

describe('fleetEngine', () => {
  it('initializes a docked fleet deterministically with sanitized ship IDs and empty cargo', () => {
    const fleetA = createFleet(
      'fleet_alpha',
      'First Expedition',
      'planet_terra',
      ['ship_1', 'ship_2', 'ship_1', '  '],
      'Admiral Vance',
    );
    const fleetB = createFleet(
      'fleet_alpha',
      'First Expedition',
      'planet_terra',
      ['ship_1', 'ship_2', 'ship_1', '  '],
      'Admiral Vance',
    );

    expect(fleetA).toEqual(fleetB);
    expect(fleetA.id).toBe('fleet_alpha');
    expect(fleetA.name).toBe('First Expedition');
    expect(fleetA.commanderName).toBe('Admiral Vance');
    expect(fleetA.originPlanetId).toBe('planet_terra');
    expect(fleetA.targetPlanetId).toBeNull();
    expect(fleetA.shipIds).toEqual(['ship_1', 'ship_2']);
    expect(fleetA.mission).toBe('idle');
    expect(fleetA.status).toBe('docked');
    expect(fleetA.distance).toBe(0);
    expect(fleetA.travelProgress).toBe(0);
    expect(fleetA.etaTicks).toBe(0);
    expect(fleetA.cargo).toEqual({ food: 0, materials: 0, energy: 0, gold: 0 });
  });

  it('computes aggregate fleet stats using the slowest-ship speed rule and handles empty fleets', () => {
    const scout = createSpaceship('s_1', 'Dart', 'scout'); // speed 22
    const freighter = createSpaceship('s_2', 'Hauler', 'freighter'); // speed 11
    const dreadnought: SpaceshipState = {
      ...createSpaceship('s_3', 'Titan', 'dreadnought'), // speed 9
      currentHp: 375, // 50% of 750
      currentFuel: 180,
    };

    const allShips = [scout, freighter, dreadnought];
    const fleet = createFleet('f_1', 'Armada', 'planet_home', [
      's_1',
      's_2',
      's_3',
    ]);

    const stats = calculateFleetStats(fleet, allShips);
    expect(stats.shipCount).toBe(3);
    expect(stats.minSpeed).toBe(dreadnought.speed);
    expect(stats.totalCombatPower).toBe(
      scout.combatPower + freighter.combatPower + dreadnought.combatPower,
    );
    expect(stats.totalCargoCapacity).toBe(
      scout.cargoCapacity + freighter.cargoCapacity + dreadnought.cargoCapacity,
    );
    expect(stats.totalFuel).toBe(
      scout.currentFuel + freighter.currentFuel + dreadnought.currentFuel,
    );
    expect(stats.maxFuel).toBe(
      scout.maxFuel + freighter.maxFuel + dreadnought.maxFuel,
    );
    // (1 + 1 + 0.5) / 3 = 0.833333
    expect(stats.averageHpRatio).toBeCloseTo(2.5 / 3, 5);

    const emptyFleet = createFleet('f_empty', 'Empty', 'planet_home');
    expect(calculateFleetStats(emptyFleet, allShips)).toEqual({
      shipCount: 0,
      totalCombatPower: 0,
      totalCargoCapacity: 0,
      minSpeed: 0,
      totalFuel: 0,
      maxFuel: 0,
      averageHpRatio: 0,
    });
  });

  it('assigns ships cleanly and prevents duplicate or cross-fleet assignment conflicts', () => {
    const fleetA = createFleet('f_a', 'Alpha', 'planet_home', ['s_1']);
    const fleetB = createFleet('f_b', 'Beta', 'planet_home', ['s_2']);
    const allFleets = [fleetA, fleetB];

    // Valid assignment
    const added = assignShipToFleet(fleetA, 's_3', allFleets);
    expect(added.success).toBe(true);
    expect(added.reason).toBeUndefined();
    expect(added.updatedFleet.shipIds).toEqual(['s_1', 's_3']);
    // Original fleet is not mutated
    expect(fleetA.shipIds).toEqual(['s_1']);

    // Duplicate in same fleet
    const duplicate = assignShipToFleet(fleetA, 's_1', allFleets);
    expect(duplicate.success).toBe(false);
    expect(duplicate.updatedFleet.shipIds).toEqual(['s_1']);
    expect(duplicate.reason).toBeDefined();

    // Conflict with another fleet
    const conflict = assignShipToFleet(fleetA, 's_2', allFleets);
    expect(conflict.success).toBe(false);
    expect(conflict.updatedFleet.shipIds).toEqual(['s_1']);
    expect(conflict.reason).toContain('f_b');

    // Cannot assign to a non-docked fleet
    const flyingFleet: FleetState = { ...fleetA, status: 'in_transit' };
    const whileFlying = assignShipToFleet(flyingFleet, 's_4', [flyingFleet]);
    expect(whileFlying.success).toBe(false);
    expect(whileFlying.reason).toBeDefined();
  });

  it('removes ships only when the fleet is docked', () => {
    const dockedFleet = createFleet('f_rem', 'Escort', 'planet_home', [
      's_1',
      's_2',
    ]);

    const removed = removeShipFromFleet(dockedFleet, 's_1');
    expect(removed.success).toBe(true);
    expect(removed.updatedFleet.shipIds).toEqual(['s_2']);
    expect(dockedFleet.shipIds).toEqual(['s_1', 's_2']);

    const missing = removeShipFromFleet(dockedFleet, 's_999');
    expect(missing.success).toBe(false);
    expect(missing.reason).toBeDefined();

    const inTransitFleet: FleetState = {
      ...dockedFleet,
      status: 'in_transit',
    };
    const blocked = removeShipFromFleet(inTransitFleet, 's_1');
    expect(blocked.success).toBe(false);
    expect(blocked.updatedFleet.shipIds).toEqual(['s_1', 's_2']);
    expect(blocked.reason).toBeDefined();
  });

  it('rejects dispatching an empty fleet or a fleet that is not docked', () => {
    const scout = createSpaceship('s_1', 'Dart', 'scout');
    const emptyFleet = createFleet('f_empty', 'Ghost Wing', 'planet_home');

    const emptyResult = dispatchFleet(
      emptyFleet,
      [scout],
      'planet_mars',
      40,
      'patrol',
    );
    expect(emptyResult.success).toBe(false);
    expect(emptyResult.updatedFleet.status).toBe('docked');
    expect(emptyResult.updatedShips[0].status).toBe('docked');
    expect(emptyResult.reason).toBeDefined();

    const activeFleet: FleetState = {
      ...createFleet('f_busy', 'Vanguard', 'planet_home', ['s_1']),
      status: 'on_mission',
    };
    const busyResult = dispatchFleet(
      activeFleet,
      [scout],
      'planet_mars',
      40,
      'expedition',
    );
    expect(busyResult.success).toBe(false);
    expect(busyResult.reason).toBeDefined();
  });

  it('rejects dispatch when any ship has insufficient fuel and leaves all ships untouched', () => {
    const scout = createSpaceship('s_1', 'Dart', 'scout'); // full fuel (120)
    const lowFuelCorvette: SpaceshipState = {
      ...createSpaceship('s_2', 'Aegis', 'corvette'),
      currentFuel: 10,
    };
    const allShips = [scout, lowFuelCorvette];
    const fleet = createFleet('f_fuel', 'Strike Group', 'planet_home', [
      's_1',
      's_2',
    ]);

    const distance = 60;
    expect(calculateTripFuelCost(lowFuelCorvette, distance)).toBeGreaterThan(10);

    const result = dispatchFleet(
      fleet,
      allShips,
      'planet_outer',
      distance,
      'expedition',
    );

    expect(result.success).toBe(false);
    expect(result.reason).toContain('Aegis');
    expect(result.updatedFleet.status).toBe('docked');
    expect(result.updatedShips[0].currentFuel).toBe(scout.currentFuel);
    expect(result.updatedShips[0].status).toBe('docked');
    expect(result.updatedShips[1].currentFuel).toBe(10);
    expect(result.updatedShips[1].status).toBe('docked');
  });

  it('rejects dispatch when requested cargo exceeds total fleet cargo capacity', () => {
    const scout = createSpaceship('s_1', 'Dart', 'scout'); // cargoCapacity 60
    const fleet = createFleet('f_cargo', 'Courier', 'planet_home', ['s_1']);

    const result = dispatchFleet(
      fleet,
      [scout],
      'planet_colony',
      20,
      'transport',
      { food: 30, materials: 25, energy: 10, gold: 5 }, // total 70 > 60
    );

    expect(result.success).toBe(false);
    expect(result.reason).toContain('capacity');
    expect(result.updatedFleet.status).toBe('docked');
    expect(result.updatedShips[0].currentFuel).toBe(scout.currentFuel);
    expect(result.updatedShips[0].status).toBe('docked');
  });

  it('dispatches successfully, deducts per-ship fuel, sets in_transit status, and calculates ETA from slowest ship', () => {
    const scout = createSpaceship('s_1', 'Dart', 'scout'); // speed 22, cargo 60
    const freighter = createSpaceship('s_2', 'Hauler', 'freighter'); // speed 11, cargo 320
    const standby = createSpaceship('s_3', 'Reserve', 'corvette');
    const allShips = [scout, freighter, standby];

    const fleet = createFleet('f_tx', 'Supply Line', 'planet_home', [
      's_1',
      's_2',
    ]);
    const distance = 50;
    const expectedScoutFuel = calculateTripFuelCost(scout, distance);
    const expectedFreighterFuel = calculateTripFuelCost(freighter, distance);
    const expectedEta = Math.ceil(distance / freighter.speed); // ceil(50 / 11) = 5

    const cargo = { food: 100, materials: 150, energy: 50, gold: 20 };
    const result = dispatchFleet(
      fleet,
      allShips,
      'planet_outpost',
      distance,
      'transport',
      cargo,
    );

    expect(result.success).toBe(true);
    expect(result.reason).toBeUndefined();
    expect(result.updatedFleet.status).toBe('in_transit');
    expect(result.updatedFleet.targetPlanetId).toBe('planet_outpost');
    expect(result.updatedFleet.mission).toBe('transport');
    expect(result.updatedFleet.distance).toBe(distance);
    expect(result.updatedFleet.travelProgress).toBe(0);
    expect(result.updatedFleet.etaTicks).toBe(expectedEta);
    expect(result.updatedFleet.cargo).toEqual(cargo);

    const [uScout, uFreighter, uStandby] = result.updatedShips;
    expect(uScout.status).toBe('in_transit');
    expect(uScout.currentFuel).toBe(scout.currentFuel - expectedScoutFuel);
    expect(uFreighter.status).toBe('in_transit');
    expect(uFreighter.currentFuel).toBe(
      freighter.currentFuel - expectedFreighterFuel,
    );
    // Unrelated ship untouched
    expect(uStandby.status).toBe('docked');
    expect(uStandby.currentFuel).toBe(standby.currentFuel);
    // Inputs not mutated
    expect(scout.status).toBe('docked');
    expect(fleet.status).toBe('docked');
  });

  it('advances travelProgress and etaTicks deterministically until arrival transitions fleet to on_mission', () => {
    const colonyShip = createSpaceship('s_1', 'Mayflower', 'colony_ship'); // speed 10
    const fleet = createFleet('f_col', 'Pioneer', 'planet_home', ['s_1']);

    const dispatched = dispatchFleet(
      fleet,
      [colonyShip],
      'planet_eden',
      40, // 40 / 10 = 4 ticks
      'colonize',
    );
    expect(dispatched.success).toBe(true);
    expect(dispatched.updatedFleet.etaTicks).toBe(4);

    // Tick 1
    const tick1 = advanceFleetTick(
      dispatched.updatedFleet,
      dispatched.updatedShips,
      1,
    );
    expect(tick1.arrived).toBe(false);
    expect(tick1.updatedFleet.status).toBe('in_transit');
    expect(tick1.updatedFleet.etaTicks).toBe(3);
    expect(tick1.updatedFleet.travelProgress).toBeCloseTo(0.25, 5);

    // Tick 2..3 (multi-tick advance of 2 ticks)
    const tick3 = advanceFleetTick(tick1.updatedFleet, tick1.updatedShips, 2);
    expect(tick3.arrived).toBe(false);
    expect(tick3.updatedFleet.etaTicks).toBe(1);
    expect(tick3.updatedFleet.travelProgress).toBeCloseTo(0.75, 5);

    // Final tick -> arrival
    const arrived = advanceFleetTick(tick3.updatedFleet, tick3.updatedShips, 1);
    expect(arrived.arrived).toBe(true);
    expect(arrived.updatedFleet.status).toBe('on_mission');
    expect(arrived.updatedFleet.etaTicks).toBe(0);
    expect(arrived.updatedFleet.travelProgress).toBe(1);
    expect(arrived.updatedShips[0].status).toBe('exploring');

    // Further ticks while on_mission are a no-op
    const postArrival = advanceFleetTick(
      arrived.updatedFleet,
      arrived.updatedShips,
      3,
    );
    expect(postArrival.arrived).toBe(false);
    expect(postArrival.updatedFleet.status).toBe('on_mission');
  });

  it('recalls active fleets back to origin and guards all functions against NaN, Infinity, and negative inputs', () => {
    const colonyShip = createSpaceship('s_1', 'Odyssey', 'colony_ship'); // speed 10
    const fleet = createFleet('f_rec', 'Explorer', 'planet_home', ['s_1']);

    const dispatched = dispatchFleet(
      fleet,
      [colonyShip],
      'planet_frontier',
      40, // 4 ticks
      'expedition',
    );
    // Advance halfway (2 ticks -> progress 0.5)
    const halfway = advanceFleetTick(
      dispatched.updatedFleet,
      dispatched.updatedShips,
      2,
    );
    expect(halfway.updatedFleet.travelProgress).toBeCloseTo(0.5, 5);

    // Recall mid-transit -> return leg is half distance (20 -> 2 ticks)
    const recalled = recallFleet(halfway.updatedFleet, halfway.updatedShips);
    expect(recalled.success).toBe(true);
    expect(recalled.updatedFleet.status).toBe('returning');
    expect(recalled.updatedFleet.targetPlanetId).toBe('planet_home');
    expect(recalled.updatedFleet.distance).toBeCloseTo(20, 5);
    expect(recalled.updatedFleet.etaTicks).toBe(2);
    expect(recalled.updatedShips[0].status).toBe('in_transit');

    // Duplicate recall rejected
    const duplicateRecall = recallFleet(
      recalled.updatedFleet,
      recalled.updatedShips,
    );
    expect(duplicateRecall.success).toBe(false);

    // Advance 2 ticks to complete return and dock
    const returned = advanceFleetTick(
      recalled.updatedFleet,
      recalled.updatedShips,
      2,
    );
    expect(returned.arrived).toBe(true);
    expect(returned.updatedFleet.status).toBe('docked');
    expect(returned.updatedFleet.targetPlanetId).toBeNull();
    expect(returned.updatedFleet.mission).toBe('idle');
    expect(returned.updatedFleet.etaTicks).toBe(0);
    expect(returned.updatedShips[0].status).toBe('docked');

    // Recalling an already docked fleet fails cleanly
    expect(
      recallFleet(returned.updatedFleet, returned.updatedShips).success,
    ).toBe(false);

    // NaN / Infinity / negative guards
    const corruptedShip: SpaceshipState = {
      ...colonyShip,
      combatPower: Number.NaN,
      cargoCapacity: Number.POSITIVE_INFINITY,
      speed: -5,
      currentFuel: Number.NaN,
      maxFuel: Number.NEGATIVE_INFINITY,
      currentHp: -10,
      maxHp: Number.NaN,
    };
    const safeStats = calculateFleetStats(fleet, [corruptedShip]);
    for (const val of Object.values(safeStats)) {
      expect(Number.isFinite(val)).toBe(true);
      expect(val).toBeGreaterThanOrEqual(0);
    }

    expect(
      dispatchFleet(fleet, [colonyShip], 'planet_x', Number.NaN, 'patrol')
        .success,
    ).toBe(false);
    expect(
      dispatchFleet(
        fleet,
        [colonyShip],
        'planet_x',
        Number.POSITIVE_INFINITY,
        'patrol',
      ).success,
    ).toBe(false);
    expect(
      dispatchFleet(fleet, [colonyShip], 'planet_x', -25, 'patrol').success,
    ).toBe(false);

    const badTick = advanceFleetTick(
      dispatched.updatedFleet,
      dispatched.updatedShips,
      Number.NaN,
    );
    expect(badTick.arrived).toBe(false);
    expect(Number.isFinite(badTick.updatedFleet.travelProgress)).toBe(true);
    expect(Number.isFinite(badTick.updatedFleet.etaTicks)).toBe(true);

    const negTick = advanceFleetTick(
      dispatched.updatedFleet,
      dispatched.updatedShips,
      -10,
    );
    expect(negTick.arrived).toBe(false);
    expect(negTick.updatedFleet.etaTicks).toBe(
      dispatched.updatedFleet.etaTicks,
    );
  });

  it('automatically calculates distance-based arrival ETA, limiting ship, round-trip duration, and post-trip low-fuel warning', () => {
    const scout = createSpaceship('s_fast', 'Falcon', 'scout'); // speed 22, maxFuel 120
    const freighter = createSpaceship('s_slow', 'Barge', 'freighter'); // speed 11, maxFuel 200
    const fleet = createFleet('f_eta', 'Trade Convoy', 'planet_home', [
      's_fast',
      's_slow',
    ]);

    const nowMs = 1_700_000_000_000;
    const estimate = calculateFleetArrivalEstimate(
      fleet,
      [scout, freighter],
      60,
      { tickIntervalSeconds: 15, nowMs },
    );

    expect(estimate.distance).toBe(60);
    expect(estimate.fleetSpeed).toBe(11);
    expect(estimate.limitingShipId).toBe('s_slow');
    expect(estimate.limitingShipName).toBe('Barge');
    expect(estimate.etaTicks).toBe(6); // ceil(60 / 11)
    expect(estimate.etaSeconds).toBe(90); // 6 * 15
    expect(estimate.roundTripTicks).toBe(12);
    expect(estimate.roundTripSeconds).toBe(180);
    expect(estimate.estimatedArrivalTimestampMs).toBe(nowMs + 90_000);
    expect(estimate.canReachDestination).toBe(true);
    expect(formatEtaDurationFa(90)).toContain('دقیقه');
    expect(formatEtaDurationFa(0)).toBe('آنی');

    // Longer distance that leaves fuel below 30%
    const deepEstimate = calculateFleetArrivalEstimate(
      fleet,
      [scout, freighter],
      115,
      { tickIntervalSeconds: 15, nowMs },
    );
    expect(deepEstimate.canReachDestination).toBe(true);
    expect(deepEstimate.projectedFuelRatioAfterTrip).toBeLessThan(
      LOW_FUEL_WARNING_THRESHOLD,
    );
    expect(deepEstimate.willDropBelowLowFuelThreshold).toBe(true);
  });

  it('triggers low-fuel alerts exclusively for returning fleets below 30% fuel and resolves them via refuelFleet', () => {
    const returningLowShip: SpaceshipState = {
      ...createSpaceship('s_low', 'Vanguard', 'corvette'), // maxFuel 160
      currentFuel: 40, // 25% (< 30%)
      status: 'in_transit',
    };
    const returningEdgeShip: SpaceshipState = {
      ...createSpaceship('s_edge', 'Border', 'corvette'), // maxFuel 160
      currentFuel: 48, // exact 30% -> should NOT alert
      status: 'in_transit',
    };
    const dockedLowShip: SpaceshipState = {
      ...createSpaceship('s_dock', 'Anchored', 'scout'), // maxFuel 120
      currentFuel: 10, // 8% but docked -> should NOT alert
      status: 'docked',
    };

    const returningLowFleet: FleetState = {
      ...createFleet('f_ret_low', 'ناوگان اول', 'planet_home', ['s_low']),
      status: 'returning',
      targetPlanetId: 'planet_home',
      distance: 40,
      etaTicks: 3,
    };
    const returningEdgeFleet: FleetState = {
      ...createFleet('f_ret_edge', 'ناوگان دوم', 'planet_home', ['s_edge']),
      status: 'returning',
      targetPlanetId: 'planet_home',
      distance: 40,
      etaTicks: 3,
    };
    const dockedLowFleet = createFleet('f_dock_low', 'ناوگان سوم', 'planet_home', [
      's_dock',
    ]);

    const allShips = [returningLowShip, returningEdgeShip, dockedLowShip];
    const alerts = getReturningLowFuelFleets(
      [returningLowFleet, returningEdgeFleet, dockedLowFleet],
      allShips,
      { tickIntervalSeconds: 15 },
    );

    expect(alerts).toHaveLength(1);
    expect(alerts[0].fleetId).toBe('f_ret_low');
    expect(alerts[0].fuelPercent).toBe(25);
    expect(alerts[0].missingFuel).toBe(120);
    expect(alerts[0].etaSeconds).toBe(45);

    // Refueling up to 50% clears the <30% warning cleanly
    const refueled = refuelFleet(returningLowFleet, allShips, 200, 0.5);
    expect(refueled.totalFuelAdded).toBe(40); // 40 -> 80 (50% of 160)
    expect(refueled.totalEnergySpent).toBe(40);
    expect(refueled.remainingEnergy).toBe(160);

    const postRefuelAlerts = getReturningLowFuelFleets(
      [returningLowFleet],
      refueled.updatedShips,
    );
    expect(postRefuelAlerts).toHaveLength(0);
  });

  it('computes dashboard fleet efficiency metrics and planetary fuel status series deterministically', () => {
    const scout = createSpaceship('s_1', 'Scout', 'scout');
    const returningLow: SpaceshipState = {
      ...createSpaceship('s_2', 'Cruiser', 'corvette'),
      currentFuel: 20, // 12.5%
      status: 'in_transit',
    };
    const activeFleet: FleetState = {
      ...createFleet('f_1', 'آلفا', 'planet_home', ['s_1']),
      status: 'on_mission',
    };
    const lowFleet: FleetState = {
      ...createFleet('f_2', 'بتا', 'planet_home', ['s_2']),
      status: 'returning',
      etaTicks: 2,
    };

    const metrics = calculateFleetEfficiencyMetrics(
      [activeFleet, lowFleet],
      [scout, returningLow],
    );
    expect(metrics).toHaveLength(2);
    expect(metrics[0].efficiencyScore).toBeGreaterThan(metrics[1].efficiencyScore);
    expect(metrics[0].isLowFuelReturning).toBe(false);
    expect(metrics[1].isLowFuelReturning).toBe(true);

    const planetFuel = buildPlanetaryFuelStatusSeries([
      { id: 'home', name: 'زمین', currentFuel: 800, maxFuel: 1000, netRate: 25, isHome: true },
      { id: 'mars', name: 'مریخ', currentFuel: 450, maxFuel: 1000, netRate: 5 },
      { id: 'moon', name: 'ماه', currentFuel: 150, maxFuel: 1000, netRate: -3 },
    ]);
    expect(planetFuel.map((p) => p.status)).toEqual([
      'optimal',
      'moderate',
      'critical',
    ]);
    expect(planetFuel.map((p) => p.fuelPercent)).toEqual([80, 45, 15]);
  });
});
