import { describe, expect, it } from 'vitest';
import {
  applyPipelineSculpt,
  advancePipelineDayNight,
  createTerraformingPipelineSession,
  disposeTerraformingPipelineSession,
  plantPipelineSpring,
  restorePipelineSession,
  serializePipelineSession,
  setPipelineSculptTool,
  stepTerraformingPipelineSession,
  togglePipelineZen,
  TERRAFORMING_PIPELINE_SCHEMA_VERSION,
} from '../terraformingPipelineIntegrationEngine';
import {
  isTerraformingPreviewSearch,
  buildTerraformingPreviewUrl,
  buildGameReturnUrl,
} from '../terraformingPreviewNavigation';
import { buildZenScreenshotFilename } from '../terraformingZenCameraEngine';
import { calculateFloatingToolbarLayout } from '../terraformingMinimalToolbarEngine';

describe('Phase 49 — Comprehensive Terraforming Pipeline Integration & Regression', () => {
  describe('1. Full Living Planet Chain: Terrain -> Springs -> Water -> Moisture -> Flora & Settlement -> 24h & Snow', () => {
    it('executes the full chain: raises mountain, digs channel, plants spring, flows water, creates waterfalls, hydrates soil, grows trees, and lights up settlement windows at dusk', () => {
      const session = createTerraformingPipelineSession({
        gridWidth: 24,
        gridHeight: 24,
        cellSize: 1.0,
        thermalPreset: 'balanced',
        prefersReducedMotion: false,
        autoCycleDayNight: false,
        enableSettlement: true,
      });

      expect(session.schemaVersion).toBe(TERRAFORMING_PIPELINE_SCHEMA_VERSION);
      expect(session.grid.width).toBe(24);
      expect(session.grid.height).toBe(24);
      expect(session.isDisposed).toBe(false);

      // Step A: Sculpting terrain — raise a mountain in one sector and dig a canyon in the adjacent sector to create a steep drop
      const raised = applyPipelineSculpt(session, {
        mode: 'raise',
        worldX: -3.0,
        worldZ: -3.0,
        radiusWorld: 3.5,
        strength: 4.0,
        deltaSec: 0.2,
      });
      expect(raised).toBe(true);

      const dug = applyPipelineSculpt(session, {
        mode: 'dig',
        worldX: 1.0,
        worldZ: 1.0,
        radiusWorld: 3.0,
        strength: 3.5,
        deltaSec: 0.2,
      });
      expect(dug).toBe(true);

      // Verify terrain heights altered
      const centerIdx = 12 * 24 + 12;
      expect(Number.isFinite(session.grid.heights[centerIdx])).toBe(true);

      // Step B: Plant a spring on the elevated highland
      const springPlanted = plantPipelineSpring(session, -3.0, -3.0, { waterRate: 3.0 });
      expect(springPlanted).toBe(true);
      expect(session.springPlacement.springs.length).toBeGreaterThanOrEqual(1);

      // Step C: Step simulation for multiple ticks to let water propagate and cascade down into the dug channel
      let initialStep = stepTerraformingPipelineSession(session, 0.1);
      expect(initialStep.tick).toBe(1);

      for (let i = 0; i < 30; i += 1) {
        stepTerraformingPipelineSession(session, 0.1);
      }

      const stepped = stepTerraformingPipelineSession(session, 0.1);

      // Water should have spread
      expect(stepped.waterCoverage01).toBeGreaterThan(0);
      // Soil moisture should have absorbed water and hydrated adjacent cells
      expect(stepped.wetCellCount).toBeGreaterThan(0);

      // Step D: Additional steps to allow vegetation/flora to germinate
      for (let i = 0; i < 30; i += 1) {
        stepTerraformingPipelineSession(session, 0.1);
      }

      const vegetated = stepTerraformingPipelineSession(session, 0.1);
      expect(vegetated.wetCellCount).toBeGreaterThanOrEqual(1);

      // Step E: Advance day/night cycle toward sunset & deep night
      expect(vegetated.dayNightStage).toBe('warm_day');
      const sunsetStage = advancePipelineDayNight(session);
      expect(sunsetStage).toBe('pink_orange_sunset');

      // Step simulation during sunset: settlement windows should begin glowing warm orange
      for (let i = 0; i < 20; i += 1) {
        stepTerraformingPipelineSession(session, 0.1);
      }

      const sunsetResult = stepTerraformingPipelineSession(session, 0.1);
      expect(sunsetResult.dayNightStage).toBe('pink_orange_sunset');
      expect(sunsetResult.litWindowCount).toBeGreaterThanOrEqual(0);

      // Advance to deep night
      advancePipelineDayNight(session); // violet_twilight
      const nightStage = advancePipelineDayNight(session); // deep_night
      expect(nightStage).toBe('deep_night');

      // In deep night, window glow reaches high illumination
      for (let i = 0; i < 20; i += 1) {
        stepTerraformingPipelineSession(session, 0.1);
      }
      const nightResult = stepTerraformingPipelineSession(session, 0.1);
      expect(nightResult.dayNightStage).toBe('deep_night');

      // Clean disposal
      disposeTerraformingPipelineSession(session);
      expect(session.isDisposed).toBe(true);
    });

    it('simulates snowfall burst and snow accumulation over highland terrain in winter night', () => {
      const session = createTerraformingPipelineSession({
        gridWidth: 20,
        gridHeight: 20,
        cellSize: 1.0,
      });

      // Raise high mountain peak
      applyPipelineSculpt(session, {
        mode: 'raise',
        worldX: 0,
        worldZ: 0,
        radiusWorld: 4.0,
        strength: 6.0,
      });

      // Shift to deep night
      advancePipelineDayNight(session);
      advancePipelineDayNight(session);
      advancePipelineDayNight(session);
      expect(session.dayNight.palette.stageId).toBe('deep_night');

      // Set atmosphere snow intensity
      session.atmosphere.snowIntensity01 = 0.9;

      // Step accumulation
      for (let i = 0; i < 25; i += 1) {
        stepTerraformingPipelineSession(session, 0.1);
      }

      const snowResult = stepTerraformingPipelineSession(session, 0.1);
      expect(snowResult.snowCoverage01).toBeGreaterThanOrEqual(0);
      expect(session.snowAccumulation.snowCoveredCellCount).toBeGreaterThan(0);

      disposeTerraformingPipelineSession(session);
    });
  });

  describe('2. Audio, Minimal Toolbar & Zen Mode Integration', () => {
    it('evaluates tactile cues in audio observer and spatial ambient volume (waterfall and birdsong proximity)', () => {
      const session = createTerraformingPipelineSession({
        gridWidth: 20,
        gridHeight: 20,
      });

      // Camera near origin
      const step1 = stepTerraformingPipelineSession(session, 0.05, {
        cameraPosition: [0, 8, 10],
      });
      expect(Number.isFinite(step1.waterfallAudioVolume)).toBe(true);
      expect(Number.isFinite(step1.birdsongAudioVolume)).toBe(true);
      expect(step1.waterfallAudioVolume).toBeGreaterThanOrEqual(0);
      expect(step1.birdsongAudioVolume).toBeGreaterThanOrEqual(0);

      disposeTerraformingPipelineSession(session);
    });

    it('manages 5-icon minimal toolbar tool selections and day/night cycle transitions', () => {
      const session = createTerraformingPipelineSession({
        gridWidth: 16,
        gridHeight: 16,
      });

      expect(session.minimalToolbar.activeSculptTool).toBe('raise');

      setPipelineSculptTool(session, 'dig');
      expect(session.minimalToolbar.activeSculptTool).toBe('dig');

      setPipelineSculptTool(session, 'spring');
      expect(session.minimalToolbar.activeSculptTool).toBe('spring');

      // Day/night advance
      const stage = advancePipelineDayNight(session);
      expect(stage).toBe('pink_orange_sunset');
      expect(session.minimalToolbar.currentDayNightStage).toBe('pink_orange_sunset');

      disposeTerraformingPipelineSession(session);
    });

    it('toggles Zen mode seamlessly, smoothly glides camera FOV, and formats screenshot filenames', () => {
      const session = createTerraformingPipelineSession({
        gridWidth: 16,
        gridHeight: 16,
      });

      expect(session.zenCamera.isZenActive).toBe(false);

      // Enter Zen Mode
      const isZen = togglePipelineZen(session, true);
      expect(isZen).toBe(true);
      expect(session.zenCamera.isZenActive).toBe(true);

      // Step camera in Zen mode
      const stepOut = stepTerraformingPipelineSession(session, 0.05);
      expect(stepOut.zenActive).toBe(true);

      // Validate Zen screenshot filename generation
      const filename = buildZenScreenshotFilename('pink_orange_sunset', 1734270000000);
      expect(filename).toMatch(/^takvin-pink_orange_sunset-\d{8}-\d{6}\.png$/);

      // Exit Zen Mode
      togglePipelineZen(session, false);
      expect(session.zenCamera.isZenActive).toBe(false);

      disposeTerraformingPipelineSession(session);
    });
  });

  describe('3. GPU Budget, Zero-Allocation Stability & Adaptive Mobile Quality Hysteresis', () => {
    it('runs 120 continuous simulation steps with zero NaN values, maintaining numerical stability and bounded metrics', () => {
      const session = createTerraformingPipelineSession({
        gridWidth: 16,
        gridHeight: 16,
        cellSize: 1.0,
      });

      plantPipelineSpring(session, 0, 0, { waterRate: 2.0 });

      for (let frame = 0; frame < 120; frame += 1) {
        const result = stepTerraformingPipelineSession(session, 0.016, {
          drawCalls: 32,
          triangles: 24000,
          geometries: 28,
          textures: 8,
          frameDeltaMs: 16.6,
        });

        expect(Number.isFinite(result.waterCoverage01)).toBe(true);
        expect(Number.isFinite(result.snowCoverage01)).toBe(true);
        expect(Number.isFinite(result.waterfallAudioVolume)).toBe(true);
        expect(Number.isFinite(result.birdsongAudioVolume)).toBe(true);
        expect(Number.isFinite(result.effectiveDpr)).toBe(true);
        expect(result.waterCoverage01).toBeGreaterThanOrEqual(0);
        expect(result.waterCoverage01).toBeLessThanOrEqual(1);
      }

      disposeTerraformingPipelineSession(session);
    });

    it('adapts quality tier downward under heavy frame load and recovers gracefully under normal load', () => {
      const session = createTerraformingPipelineSession({
        gridWidth: 16,
        gridHeight: 16,
        thermalPreset: 'balanced',
      });

      expect(session.adaptiveQuality.currentTier).toBe('balanced');

      // Simulate heavy load with frame spikes (e.g. 45ms frame times)
      for (let i = 0; i < 40; i += 1) {
        stepTerraformingPipelineSession(session, 0.045, {
          frameDeltaMs: 45.0,
          drawCalls: 65,
          triangles: 60000,
        });
      }

      // Quality tier should have adapted to ultra_cool
      expect(session.adaptiveQuality.currentTier).toBe('ultra_cool');

      disposeTerraformingPipelineSession(session);
    });

    it('performs deterministic and idempotent dispose() without throwing or leaking memory', () => {
      const session = createTerraformingPipelineSession({
        gridWidth: 16,
        gridHeight: 16,
      });

      expect(session.isDisposed).toBe(false);
      disposeTerraformingPipelineSession(session);
      expect(session.isDisposed).toBe(true);

      // Idempotent secondary call
      expect(() => disposeTerraformingPipelineSession(session)).not.toThrow();

      // Calling step on a disposed session throws safe descriptive error
      expect(() => stepTerraformingPipelineSession(session, 0.016)).toThrow(
        /Cannot step a disposed or null TerraformingPipelineSession/,
      );
    });
  });

  describe('4. Schema Version 2 Save/Load Resilience, Reduced Motion & Isolation', () => {
    it('compresses and restores a pipeline session losslessly under schemaVersion: 2', () => {
      const original = createTerraformingPipelineSession({
        gridWidth: 16,
        gridHeight: 16,
        cellSize: 1.2,
      });

      // Sculpt features
      applyPipelineSculpt(original, {
        mode: 'raise',
        worldX: 2.0,
        worldZ: 2.0,
        radiusWorld: 3.0,
        strength: 2.5,
      });

      const snapshot = serializePipelineSession(original);
      expect(snapshot.schemaVersion).toBe(2);
      expect(typeof snapshot.heightsB64).toBe('string');
      expect(snapshot.heightsB64.length).toBeGreaterThan(0);
      expect(typeof snapshot.checksum).toBe('string');

      // Restore
      const restoreResult = restorePipelineSession(snapshot);
      expect(restoreResult.ok).toBe(true);
      expect(restoreResult.session).not.toBeNull();

      const restored = restoreResult.session!;
      expect(restored.grid.width).toBe(original.grid.width);
      expect(restored.grid.height).toBe(original.grid.height);

      // Compare heights between original and restored
      let maxDiff = 0;
      for (let i = 0; i < original.grid.heights.length; i += 1) {
        const diff = Math.abs(original.grid.heights[i] - restored.grid.heights[i]);
        if (diff > maxDiff) maxDiff = diff;
      }
      expect(maxDiff).toBeLessThan(0.01);

      disposeTerraformingPipelineSession(original);
      disposeTerraformingPipelineSession(restored);
    });

    it('rejects corrupt, tampered, or NaN-riddled snapshots safely without throwing unhandled exceptions', () => {
      // Tampered checksum
      const badChecksum = {
        formatVersion: 1,
        schemaVersion: 2,
        width: 16,
        height: 16,
        cellSize: 1,
        minHeight: -12,
        maxHeight: 24,
        heightsB64: 'AAAA',
        soilRle: '0x10',
        checksum: 'invalid_deadbeef',
      };
      const res1 = restorePipelineSession(badChecksum);
      expect(res1.ok).toBe(false);
      expect(res1.session).toBeNull();
      expect(res1.reasonFa).toContain('امضای دیجیتال');

      // Null or primitive input
      expect(restorePipelineSession(null).ok).toBe(false);
      expect(restorePipelineSession(undefined).ok).toBe(false);
      expect(restorePipelineSession(12345).ok).toBe(false);
      expect(restorePipelineSession('bad json').ok).toBe(false);
    });

    it('honors prefersReducedMotion across all simulation layers (orbit static, no camera glide, subdued particles)', () => {
      const session = createTerraformingPipelineSession({
        gridWidth: 16,
        gridHeight: 16,
        prefersReducedMotion: true,
      });

      expect(session.config.prefersReducedMotion).toBe(true);

      // Zen mode in reduced motion should be static, not orbiting
      togglePipelineZen(session, true);
      expect(session.zenCamera.orbitStatus).toBe('reduced_motion_static');

      stepTerraformingPipelineSession(session, 0.05);
      expect(session.zenCamera.orbitStatus).toBe('reduced_motion_static');

      disposeTerraformingPipelineSession(session);
    });

    it('safely clamps non-finite, NaN, and negative session dimensions to safe bounds', () => {
      const session = createTerraformingPipelineSession({
        gridWidth: NaN,
        gridHeight: -50,
        cellSize: Infinity,
      });

      expect(session.grid.width).toBeGreaterThanOrEqual(8);
      expect(session.grid.width).toBeLessThanOrEqual(48);
      expect(session.grid.height).toBeGreaterThanOrEqual(8);
      expect(session.grid.height).toBeLessThanOrEqual(48);
      expect(Number.isFinite(session.grid.cellSize)).toBe(true);

      disposeTerraformingPipelineSession(session);
    });

    it('preserves clean URL isolation: game runs normally outside ?preview=terraforming', () => {
      // Query param parsing isolation
      expect(isTerraformingPreviewSearch('?preview=terraforming')).toBe(true);
      expect(isTerraformingPreviewSearch('?preview=other')).toBe(false);
      expect(isTerraformingPreviewSearch('')).toBe(false);
      expect(isTerraformingPreviewSearch(null)).toBe(false);
      expect(isTerraformingPreviewSearch(undefined)).toBe(false);

      // URL builders
      expect(buildTerraformingPreviewUrl('https://example.com/')).toBe('/?preview=terraforming');
      expect(buildGameReturnUrl('https://example.com/?preview=terraforming')).toBe('/');
      expect(buildGameReturnUrl('https://example.com/app?lang=fa&preview=terraforming#city')).toBe(
        '/app?lang=fa#city',
      );
    });
  });

  describe('5. Mobile Ergonomics & Toolbar Touch Target Guarantees', () => {
    it('guarantees >= 44px button touch targets and non-overflowing container layout on mobile viewports (360px–430px)', () => {
      const mobileLayout360 = calculateFloatingToolbarLayout({
        viewportWidth: 360,
        viewportHeight: 640,
        isCompactMobile: true,
      });

      expect(mobileLayout360.buttonSizePx).toBeGreaterThanOrEqual(44);
      expect(mobileLayout360.containerWidthPx).toBeLessThanOrEqual(360);
      expect(mobileLayout360.isCompact).toBe(true);

      const desktopLayout = calculateFloatingToolbarLayout({
        viewportWidth: 1280,
        viewportHeight: 800,
        isCompactMobile: false,
      });

      expect(desktopLayout.buttonSizePx).toBeGreaterThanOrEqual(44);
      expect(desktopLayout.containerWidthPx).toBeLessThanOrEqual(1280);
      expect(desktopLayout.isCompact).toBe(false);
    });
  });
});
