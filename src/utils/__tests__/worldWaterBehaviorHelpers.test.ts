import { describe, expect, it } from 'vitest';
import { BARRACKS_SOLDIER_ENERGY_COST } from '../dungeonSquadPrepEngine';
import {
  createProceduralPoseOutput,
  evaluateProceduralPoseInPlace,
} from '../raceAnimationControllerEngine';
import {
  LAND_DRY_CLEARANCE,
  RIVER_MOUTH_SUBMERGE_OFFSET,
  computeRiverCrossAlpha,
  computeRiverMouthFade,
  computeUnderwaterCitadelPlacement,
  computeUnderwaterWaterOpacity,
  computeWingedHoverAltitude,
  createMermaidSwimWaveOutput,
  evaluateMermaidSwimWaveInPlace,
  evaluateUnderwaterCityVisibility,
  isAquaticRaceId,
  isDryLandPosition,
  isWingedOrAerialRaceId,
  resolveAquaticTailConfig,
  shouldAcceptLandStep,
} from '../worldWaterBehaviorHelpers';

describe('worldWaterBehaviorHelpers — anti-regression guards', () => {
  it('1) locks winged fairies strictly above waterLevel and prevents land units from entering water', () => {
    // Winged race detection (registry IDs and Persian/English names)
    expect(isWingedOrAerialRaceId('race_5')).toBe(true);
    expect(isWingedOrAerialRaceId('پریان جنگل')).toBe(true);
    expect(isWingedOrAerialRaceId('angel')).toBe(true);
    expect(isWingedOrAerialRaceId('فرشته نگهبان')).toBe(true);
    expect(isWingedOrAerialRaceId('human')).toBe(false);
    expect(isWingedOrAerialRaceId('race_1')).toBe(false);

    const waterLevel = -8.5;
    // Deep ocean below waterLevel: winged fairy still hovers strictly above waterLevel
    const overOceanY = computeWingedHoverAltitude(-32, waterLevel, 2.4, -0.45);
    expect(overOceanY).toBeGreaterThan(waterLevel);
    expect(overOceanY).toBeGreaterThanOrEqual(waterLevel + 1.44);

    // High mountain above waterLevel: winged fairy hovers above groundY
    const overMountainY = computeWingedHoverAltitude(45, waterLevel, 2.4, -0.2);
    expect(overMountainY).toBeGreaterThan(45);

    // Non-finite input sanitization
    const safeY = computeWingedHoverAltitude(Number.NaN, Number.POSITIVE_INFINITY, -5, Number.NaN);
    expect(Number.isFinite(safeY)).toBe(true);
    expect(safeY).toBeGreaterThan(0);

    // Land dry-ground guard (`> waterLevel + 0.25`)
    expect(LAND_DRY_CLEARANCE).toBe(0.25);
    expect(isDryLandPosition(waterLevel + 0.3, waterLevel)).toBe(true);
    expect(isDryLandPosition(waterLevel + 0.25, waterLevel)).toBe(false);
    expect(isDryLandPosition(waterLevel - 2.0, waterLevel)).toBe(false);
    expect(isDryLandPosition(Number.NaN, waterLevel)).toBe(false);

    // From dry land, stepping into water or shoreline margin is rejected
    expect(shouldAcceptLandStep(waterLevel - 0.5, waterLevel, waterLevel + 2.0)).toBe(false);
    expect(shouldAcceptLandStep(waterLevel + 0.2, waterLevel, waterLevel + 2.0)).toBe(false);
    // From dry land, stepping to dry land is accepted
    expect(shouldAcceptLandStep(waterLevel + 1.2, waterLevel, waterLevel + 2.0)).toBe(true);
    // If stranded in water, only strictly uphill escape steps are accepted
    expect(shouldAcceptLandStep(waterLevel - 0.2, waterLevel, waterLevel - 1.0)).toBe(true);
    expect(shouldAcceptLandStep(waterLevel - 1.5, waterLevel, waterLevel - 1.0)).toBe(false);
  });

  it('2) configures aquatic creatures with a non-bipedal swimming mermaid tail and zero-allocation kinematics', () => {
    expect(isAquaticRaceId('race_18')).toBe(true);
    expect(isAquaticRaceId('سیرن اقیانوسی')).toBe(true);
    expect(isAquaticRaceId('human', 'mermaid')).toBe(true);
    expect(isAquaticRaceId('human', 'aquatic_human')).toBe(true);
    expect(isAquaticRaceId('dragon', 'leviathan')).toBe(true);
    expect(isAquaticRaceId('human')).toBe(false);

    const sirenConfig = resolveAquaticTailConfig('race_18');
    expect(sirenConfig.isAquatic).toBe(true);
    expect(sirenConfig.useMermaidTail).toBe(true);
    expect(sirenConfig.bipedalLegs).toBe(false);
    expect(sirenConfig.hasCaudalFin).toBe(true);
    expect(sirenConfig.tailSegments).toBeGreaterThanOrEqual(2);

    const mermaidConfig = resolveAquaticTailConfig('elf', 'mermaid');
    expect(mermaidConfig.useMermaidTail).toBe(true);
    expect(mermaidConfig.bipedalLegs).toBe(false);
    expect(mermaidConfig.swimMode).toBe('mermaid_tail');

    const humanConfig = resolveAquaticTailConfig('human');
    expect(humanConfig.useMermaidTail).toBe(false);
    expect(humanConfig.bipedalLegs).toBe(true);
    expect(humanConfig.swimMode).toBe('none');

    // In-place zero-allocation swim wave verification
    const wave = createMermaidSwimWaveOutput();
    const returnedRef = evaluateMermaidSwimWaveInPlace(wave, 1.25, 0.4, 1.1);
    expect(returnedRef).toBe(wave);
    expect(Number.isFinite(wave.upperTailRotX)).toBe(true);
    expect(Number.isFinite(wave.lowerTailRotX)).toBe(true);
    expect(Number.isFinite(wave.caudalFinRotX)).toBe(true);

    const poseA = createProceduralPoseOutput();
    evaluateProceduralPoseInPlace(poseA, 'walk', 0.5, { archetype: 'aquatic' });
    expect(poseA.leftLimbRotX).toBe(0);
    expect(poseA.rightLimbRotX).toBe(0);
    expect(Math.abs(wave.upperTailRotX) + Math.abs(wave.caudalFinRotX)).toBeGreaterThan(0);

    // Non-finite time sanitization
    evaluateMermaidSwimWaveInPlace(wave, Number.NaN, Number.POSITIVE_INFINITY, Number.NaN);
    expect(Number.isFinite(wave.pelvisPitchX)).toBe(true);
    expect(Number.isFinite(wave.bodyHeaveY)).toBe(true);
  });

  it('3) validates underwater city placement between seabed and waterLevel without skirt or opacity occlusion', () => {
    const waterLevel = -8.5;
    const closeAlpha = computeUnderwaterWaterOpacity(1.0);
    const midAlpha = computeUnderwaterWaterOpacity(70);
    const highAlpha = computeUnderwaterWaterOpacity(220);

    expect(closeAlpha).toBeLessThan(midAlpha);
    expect(midAlpha).toBeLessThanOrEqual(highAlpha);
    expect(highAlpha).toBeLessThanOrEqual(0.6);

    const validCity = evaluateUnderwaterCityVisibility({
      seabedY: -36,
      waterLevel,
      domeRadius: 10.5,
      waterAlpha: highAlpha,
      waterDepthWrite: false,
      horizonSkirtY: waterLevel - 4.6,
      horizonSkirtCoversBasin: false,
    });
    expect(validCity.valid).toBe(true);
    expect(validCity.clearsWaterSurface).toBe(true);
    expect(validCity.clearsHorizonSkirt).toBe(true);
    expect(validCity.visibleThroughWater).toBe(true);
    expect(validCity.plinthSeatedOnSeabed).toBe(true);
    expect(validCity.domeTopY).toBeLessThan(waterLevel);

    // Regression: old solid horizon skirt at waterLevel - 4.6 covering basin MUST fail
    const buriedBySkirt = evaluateUnderwaterCityVisibility({
      seabedY: -36,
      waterLevel,
      domeRadius: 10.5,
      waterAlpha: 0.56,
      waterDepthWrite: false,
      horizonSkirtY: waterLevel - 4.6,
      horizonSkirtCoversBasin: true,
    });
    expect(buriedBySkirt.valid).toBe(false);
    expect(buriedBySkirt.clearsHorizonSkirt).toBe(false);

    // Regression: opaque water or depthWrite: true MUST fail visibility
    const occludedByWater = evaluateUnderwaterCityVisibility({
      seabedY: -36,
      waterLevel,
      domeRadius: 10.5,
      waterAlpha: 0.92,
      waterDepthWrite: true,
      horizonSkirtY: -60,
      horizonSkirtCoversBasin: false,
    });
    expect(occludedByWater.valid).toBe(false);
    expect(occludedByWater.visibleThroughWater).toBe(false);
  });

  it('4) tapers river height below waterLevel - 0.04 and fades alpha to 0 before entering ocean basin', () => {
    const waterLevel = -8.5;
    const upstream = computeRiverMouthFade(24, 21.8, waterLevel, 0.25);
    expect(upstream.y).toBeGreaterThan(waterLevel);
    expect(upstream.alpha).toBeGreaterThan(0.9);
    expect(upstream.isSubmerged).toBe(false);

    const mouth = computeRiverMouthFade(waterLevel + 0.16, waterLevel - 5.0, waterLevel, 0.98);
    expect(mouth.y).toBeLessThanOrEqual(waterLevel - 0.04);
    expect(mouth.y).toBeLessThanOrEqual(waterLevel + RIVER_MOUTH_SUBMERGE_OFFSET + 0.001);
    expect(mouth.alpha).toBe(0);
    expect(mouth.isSubmerged).toBe(true);

    // Lateral bank edge fades cleanly to 0
    expect(computeRiverCrossAlpha(0)).toBe(0);
    expect(computeRiverCrossAlpha(1)).toBe(0);
    expect(computeRiverCrossAlpha(0.5)).toBe(1);
  });

  it('5) keeps single-source barracks soldier energy cost at 10 (not hardcoded 100)', () => {
    expect(BARRACKS_SOLDIER_ENERGY_COST).toBe(10);
  });

  it('6) places underwater citadel above maxFootprintGroundY and fully below waterLevel with finite outputs', () => {
    const waterLevel = -8.5;
    // Funnel-shaped deep ocean basin simulating Planet3D OCEAN_BASINS pit
    const basinHeight = (x: number, z: number): number => {
      const d = Math.hypot(x - 545, z - 585);
      const k = Math.max(0, 1 - d / 315);
      return -2.6 - k * k * 36.2;
    };

    const placed = computeUnderwaterCitadelPlacement({
      x: 545,
      z: 585,
      waterLevel,
      getGroundY: basinHeight,
      footprintRadius: 26,
      minDomeRadius: 4.5,
      maxDomeRadius: 11.5,
    });

    expect(placed.valid).toBe(true);
    expect(placed.baseY).toBeGreaterThanOrEqual(placed.maxFootprintGroundY);
    expect(placed.baseY).toBeCloseTo(placed.maxFootprintGroundY + 0.15, 5);
    expect(placed.domeTopY).toBeLessThan(waterLevel);
    expect(placed.domeTopY).toBeLessThanOrEqual(waterLevel - 0.35 + 1e-6);
    expect(placed.baseY - placed.pedestalHeight).toBeLessThanOrEqual(placed.minFootprintGroundY);
    expect(Number.isFinite(placed.x)).toBe(true);
    expect(Number.isFinite(placed.z)).toBe(true);
    expect(Number.isFinite(placed.baseY)).toBe(true);
    expect(Number.isFinite(placed.domeTopY)).toBe(true);
    expect(Number.isFinite(placed.domeRadius)).toBe(true);
    expect(Number.isFinite(placed.pedestalHeight)).toBe(true);

    // Off-center sloped basin still seats above max footprint ground Y and keeps dome underwater
    const sloped = computeUnderwaterCitadelPlacement({
      x: 580,
      z: 610,
      waterLevel,
      getGroundY: (x, z) => -30 + (x - 580) * 0.18 + Math.sin(z * 0.1) * 2.5,
      footprintRadius: 24,
    });
    expect(sloped.valid).toBe(true);
    expect(sloped.baseY).toBeGreaterThanOrEqual(sloped.maxFootprintGroundY);
    expect(sloped.domeTopY).toBeLessThan(waterLevel);

    // Shallow terrain is rejected cleanly with finite values
    const shallow = computeUnderwaterCitadelPlacement({
      x: 0,
      z: 0,
      waterLevel,
      getGroundY: () => waterLevel - 2.0,
    });
    expect(shallow.valid).toBe(false);
    expect(Number.isFinite(shallow.baseY)).toBe(true);
    expect(Number.isFinite(shallow.domeTopY)).toBe(true);
    expect(shallow.baseY).toBeGreaterThanOrEqual(shallow.maxFootprintGroundY);

    // Non-finite inputs and sampler outputs never produce NaN or Infinity
    const sanitized = computeUnderwaterCitadelPlacement({
      x: Number.NaN,
      z: Number.POSITIVE_INFINITY,
      waterLevel: Number.NaN,
      footprintRadius: Number.NEGATIVE_INFINITY,
      searchRadius: Number.NaN,
      getGroundY: () => Number.NaN,
    });
    expect(sanitized.valid).toBe(false);
    expect(Number.isFinite(sanitized.x)).toBe(true);
    expect(Number.isFinite(sanitized.z)).toBe(true);
    expect(Number.isFinite(sanitized.baseY)).toBe(true);
    expect(Number.isFinite(sanitized.domeTopY)).toBe(true);
    expect(Number.isFinite(sanitized.domeRadius)).toBe(true);
    expect(Number.isFinite(sanitized.pedestalHeight)).toBe(true);
    expect(Number.isFinite(sanitized.waterLevel)).toBe(true);
  });
});
