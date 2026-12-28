import { describe, expect, it } from 'vitest';
import {
  evaluateBuildingPlacement,
  generateBuildableSlots,
  getPlacementRejectionMessageFa,
  type ExistingBuildingFootprint,
  type PlacementRejectionCode,
} from '../buildingPlacementSnapEngine';

describe('buildingPlacementSnapEngine', () => {
  it('generates well over 4 open concentric slots by default (>= 24) with deterministic coordinates', () => {
    const first = generateBuildableSlots({ existingBuildings: [] });
    const second = generateBuildableSlots({ existingBuildings: [] });

    expect(first.length).toBeGreaterThanOrEqual(24);
    expect(first.every((slot) => !slot.isOccupied)).toBe(true);
    expect(first).toEqual(second);

    const uniqueIds = new Set(first.map((slot) => slot.id));
    expect(uniqueIds.size).toBe(first.length);
  });

  it('marks only overlapping slots as occupied without false positives on neighboring open slots', () => {
    const emptySlots = generateBuildableSlots({
      centerRadiusMin: 5,
      centerRadiusMax: 13,
      ringCount: 3,
      slotsPerRing: 10,
      existingBuildings: [],
      minClearance: 1.4,
    });
    expect(emptySlots.length).toBe(30);

    const occupiedTargets = [emptySlots[0], emptySlots[7], emptySlots[18]];
    const existingBuildings: ExistingBuildingFootprint[] = occupiedTargets.map((slot, idx) => ({
      id: `existing_${idx}`,
      x: slot.x,
      z: slot.z,
      radius: 1.1,
    }));

    const evaluatedSlots = generateBuildableSlots({
      centerRadiusMin: 5,
      centerRadiusMax: 13,
      ringCount: 3,
      slotsPerRing: 10,
      existingBuildings,
      minClearance: 1.4,
    });

    const occupiedIds = evaluatedSlots.filter((s) => s.isOccupied).map((s) => s.id);
    expect(occupiedIds).toEqual(occupiedTargets.map((s) => s.id));
    expect(evaluatedSlots.filter((s) => !s.isOccupied).length).toBe(27);
  });

  it('snaps cleanly to the nearest unoccupied slot within snapRadius', () => {
    const slots = generateBuildableSlots({
      centerRadiusMin: 5,
      centerRadiusMax: 13,
      ringCount: 3,
      slotsPerRing: 10,
      existingBuildings: [],
    });
    const targetSlot = slots[4];

    const result = evaluateBuildingPlacement(
      { x: targetSlot.x + 0.45, z: targetSlot.z - 0.35 },
      {
        existingBuildings: [],
        slots,
        snapRadius: 2.0,
        maxRadius: 16,
      },
    );

    expect(result.isValid).toBe(true);
    expect(result.reasonCode).toBe('NONE');
    expect(result.matchedSlotId).toBe(targetSlot.id);
    expect(result.snappedPoint).toEqual({ x: targetSlot.x, z: targetSlot.z });
    expect(result.reasonFa.trim().length).toBeGreaterThan(0);
  });

  it('allows placing the 5th, 10th, and 20th buildings cleanly without any hidden 4-building cap', () => {
    const placed: ExistingBuildingFootprint[] = [];

    for (let buildNumber = 1; buildNumber <= 20; buildNumber += 1) {
      const slots = generateBuildableSlots({
        centerRadiusMin: 5,
        centerRadiusMax: 13,
        ringCount: 3,
        slotsPerRing: 10,
        existingBuildings: placed,
        minClearance: 1.4,
      });

      const nextOpenSlot = slots.find((s) => !s.isOccupied);
      expect(nextOpenSlot).toBeDefined();

      const evaluation = evaluateBuildingPlacement(
        {
          x: (nextOpenSlot?.x ?? 0) + 0.12,
          z: (nextOpenSlot?.z ?? 0) - 0.1,
        },
        {
          existingBuildings: placed,
          slots,
          snapRadius: 2.0,
          minClearance: 1.4,
          maxRadius: 16,
          hasEnoughResources: true,
        },
      );

      expect(evaluation.isValid).toBe(true);
      expect(evaluation.reasonCode).toBe('NONE');
      expect(evaluation.matchedSlotId).toBe(nextOpenSlot?.id);

      placed.push({
        id: `building_${buildNumber}`,
        x: evaluation.snappedPoint.x,
        z: evaluation.snappedPoint.z,
        radius: 1.1,
      });
    }

    expect(placed).toHaveLength(20);
  });

  it('rejects overlap, water/hazard, steep slope, out-of-bounds, insufficient resources, and max capacity with exact Persian hints', () => {
    const overlapRes = evaluateBuildingPlacement(
      { x: 6, z: 0 },
      {
        existingBuildings: [{ id: 'b1', x: 6.2, z: 0.1, radius: 1.2 }],
        minClearance: 1.4,
        maxRadius: 16,
      },
    );
    expect(overlapRes.isValid).toBe(false);
    expect(overlapRes.reasonCode).toBe('OVERLAP');
    expect(overlapRes.reasonFa).toBe(getPlacementRejectionMessageFa('OVERLAP'));

    const waterRes = evaluateBuildingPlacement(
      { x: 6, z: 0 },
      {
        existingBuildings: [],
        isWaterOrHazard: true,
        maxRadius: 16,
      },
    );
    expect(waterRes.isValid).toBe(false);
    expect(waterRes.reasonCode).toBe('WATER_OR_HAZARD');
    expect(waterRes.reasonFa).toBe(getPlacementRejectionMessageFa('WATER_OR_HAZARD'));

    const slopeRes = evaluateBuildingPlacement(
      { x: 6, z: 0 },
      {
        existingBuildings: [],
        slopeAngleDeg: 38,
        maxSlopeDeg: 28,
        maxRadius: 16,
      },
    );
    expect(slopeRes.isValid).toBe(false);
    expect(slopeRes.reasonCode).toBe('STEEP_SLOPE');
    expect(slopeRes.reasonFa).toBe(getPlacementRejectionMessageFa('STEEP_SLOPE'));

    const boundsRes = evaluateBuildingPlacement(
      { x: 25, z: 0 },
      {
        existingBuildings: [],
        maxRadius: 16,
      },
    );
    expect(boundsRes.isValid).toBe(false);
    expect(boundsRes.reasonCode).toBe('OUT_OF_BOUNDS');
    expect(boundsRes.reasonFa).toBe(getPlacementRejectionMessageFa('OUT_OF_BOUNDS'));

    const resourceRes = evaluateBuildingPlacement(
      { x: 6, z: 0 },
      {
        existingBuildings: [],
        hasEnoughResources: false,
        maxRadius: 16,
      },
    );
    expect(resourceRes.isValid).toBe(false);
    expect(resourceRes.reasonCode).toBe('INSUFFICIENT_RESOURCES');
    expect(resourceRes.reasonFa).toBe(getPlacementRejectionMessageFa('INSUFFICIENT_RESOURCES'));

    const capRes = evaluateBuildingPlacement(
      { x: 6, z: 0 },
      {
        existingBuildings: [
          { id: 'b1', x: 1, z: 1 },
          { id: 'b2', x: -1, z: -1 },
        ],
        maxCapacity: 2,
        maxRadius: 16,
      },
    );
    expect(capRes.isValid).toBe(false);
    expect(capRes.reasonCode).toBe('MAX_CAPACITY');
    expect(capRes.reasonFa).toBe(getPlacementRejectionMessageFa('MAX_CAPACITY'));
  });

  it('enforces deterministic rejection priority: INSUFFICIENT_RESOURCES -> OUT_OF_BOUNDS -> WATER_OR_HAZARD -> STEEP_SLOPE -> OVERLAP', () => {
    const overlappingBuilding: ExistingBuildingFootprint[] = [{ id: 'b1', x: 25, z: 0 }];

    const r1 = evaluateBuildingPlacement(
      { x: 25, z: 0 },
      {
        existingBuildings: overlappingBuilding,
        maxRadius: 16,
        hasEnoughResources: false,
        isWaterOrHazard: true,
        slopeAngleDeg: 50,
      },
    );
    expect(r1.reasonCode).toBe('INSUFFICIENT_RESOURCES');

    const r2 = evaluateBuildingPlacement(
      { x: 25, z: 0 },
      {
        existingBuildings: overlappingBuilding,
        maxRadius: 16,
        hasEnoughResources: true,
        isWaterOrHazard: true,
        slopeAngleDeg: 50,
      },
    );
    expect(r2.reasonCode).toBe('OUT_OF_BOUNDS');

    const r3 = evaluateBuildingPlacement(
      { x: 6, z: 0 },
      {
        existingBuildings: [{ id: 'b1', x: 6, z: 0 }],
        maxRadius: 16,
        hasEnoughResources: true,
        isWaterOrHazard: true,
        slopeAngleDeg: 50,
      },
    );
    expect(r3.reasonCode).toBe('WATER_OR_HAZARD');

    const r4 = evaluateBuildingPlacement(
      { x: 6, z: 0 },
      {
        existingBuildings: [{ id: 'b1', x: 6, z: 0 }],
        maxRadius: 16,
        hasEnoughResources: true,
        isWaterOrHazard: false,
        slopeAngleDeg: 50,
        maxSlopeDeg: 28,
      },
    );
    expect(r4.reasonCode).toBe('STEEP_SLOPE');

    const r5 = evaluateBuildingPlacement(
      { x: 6, z: 0 },
      {
        existingBuildings: [{ id: 'b1', x: 6, z: 0 }],
        maxRadius: 16,
        hasEnoughResources: true,
        isWaterOrHazard: false,
        slopeAngleDeg: 10,
        maxSlopeDeg: 28,
      },
    );
    expect(r5.reasonCode).toBe('OVERLAP');
  });

  it('degrades safely without throwing on NaN/Infinity coordinates and malformed numeric options', () => {
    const slots = generateBuildableSlots({
      centerRadiusMin: Number.NaN,
      centerRadiusMax: Number.POSITIVE_INFINITY,
      ringCount: Number.NaN,
      slotsPerRing: Number.NEGATIVE_INFINITY,
      minClearance: Number.NaN,
      existingBuildings: [
        { id: 'bad_nan', x: Number.NaN, z: 3 },
        { id: 'bad_inf', x: 2, z: Number.POSITIVE_INFINITY },
      ],
    });
    expect(slots.length).toBeGreaterThanOrEqual(24);
    expect(slots.every((s) => Number.isFinite(s.x) && Number.isFinite(s.z))).toBe(true);

    const nanEval = evaluateBuildingPlacement(
      { x: Number.NaN, z: Number.POSITIVE_INFINITY },
      {
        existingBuildings: [{ id: 'bad', x: Number.NaN, z: Number.NEGATIVE_INFINITY }],
        slots,
        snapRadius: Number.NaN,
        minClearance: Number.NaN,
        maxRadius: Number.NaN,
        slopeAngleDeg: Number.NaN,
        maxSlopeDeg: Number.NaN,
      },
    );
    expect(nanEval.isValid).toBe(false);
    expect(nanEval.reasonCode).toBe('OUT_OF_BOUNDS');
    expect(Number.isFinite(nanEval.snappedPoint.x)).toBe(true);
    expect(Number.isFinite(nanEval.snappedPoint.z)).toBe(true);
    expect(nanEval.reasonFa.trim().length).toBeGreaterThan(0);
  });

  it('provides non-empty Persian messages for every PlacementRejectionCode', () => {
    const allCodes: PlacementRejectionCode[] = [
      'NONE',
      'OVERLAP',
      'WATER_OR_HAZARD',
      'STEEP_SLOPE',
      'OUT_OF_BOUNDS',
      'INSUFFICIENT_RESOURCES',
      'MAX_CAPACITY',
    ];
    for (const code of allCodes) {
      const msg = getPlacementRejectionMessageFa(code);
      expect(typeof msg).toBe('string');
      expect(msg.trim().length).toBeGreaterThan(4);
    }
  });
});
