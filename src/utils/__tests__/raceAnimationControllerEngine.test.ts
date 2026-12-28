import { describe, expect, it } from 'vitest';
import {
  UNIT_ANIM_STATES,
  createProceduralPoseOutput,
  evaluateProceduralPoseInPlace,
  matchGlbAnimationClip,
  resolveAnimThermalProfile,
  type ProceduralPoseOutput,
  type UnitAnimState,
} from '../raceAnimationControllerEngine';

function assertAllPoseFieldsFinite(pose: ProceduralPoseOutput): void {
  expect(Number.isFinite(pose.bodyBobY)).toBe(true);
  expect(Number.isFinite(pose.bodyTiltX)).toBe(true);
  expect(Number.isFinite(pose.leftLimbRotX)).toBe(true);
  expect(Number.isFinite(pose.rightLimbRotX)).toBe(true);
  expect(Number.isFinite(pose.wingFlapZ)).toBe(true);
  expect(Number.isFinite(pose.capeSwayX)).toBe(true);
  expect(Number.isFinite(pose.weaponSwingX)).toBe(true);
}

describe('raceAnimationControllerEngine (Phase 19 — Lightweight Movement & Combat Animations)', () => {
  describe('resolveAnimThermalProfile', () => {
    it('returns tighter budgets and disables secondary motion for ultra_cool', () => {
      const ultra = resolveAnimThermalProfile('ultra_cool');
      expect(ultra).toEqual({
        updateIntervalMs: 50,
        maxAnimatedUnits: 32,
        enableSecondaryMotion: false,
      });
    });

    it('returns fuller budgets with secondary motion enabled for balanced and high_quality', () => {
      const balanced = resolveAnimThermalProfile('balanced');
      const high = resolveAnimThermalProfile('high_quality');
      const fallback = resolveAnimThermalProfile(undefined);

      expect(balanced).toEqual({
        updateIntervalMs: 33,
        maxAnimatedUnits: 64,
        enableSecondaryMotion: true,
      });
      expect(high).toEqual({
        updateIntervalMs: 16,
        maxAnimatedUnits: 120,
        enableSecondaryMotion: true,
      });
      expect(fallback).toEqual(balanced);

      // Monotonic thermal scaling
      const ultra = resolveAnimThermalProfile('ultra_cool');
      expect(ultra.updateIntervalMs).toBeGreaterThan(balanced.updateIntervalMs);
      expect(balanced.updateIntervalMs).toBeGreaterThan(high.updateIntervalMs);
      expect(ultra.maxAnimatedUnits).toBeLessThan(balanced.maxAnimatedUnits);
      expect(balanced.maxAnimatedUnits).toBeLessThan(high.maxAnimatedUnits);
    });
  });

  describe('matchGlbAnimationClip', () => {
    it('matches standard Blender/Mixamo/GLB clip aliases case-insensitively', () => {
      const standardClips = [
        'Idle_01',
        'Walk_Cycle',
        'Slash_Attack',
        'Victory_Cheer',
      ];

      const idleMatch = matchGlbAnimationClip(standardClips, 'idle');
      expect(idleMatch.requestedState).toBe('idle');
      expect(idleMatch.matchedClipName).toBe('Idle_01');
      expect(idleMatch.useProceduralFallback).toBe(false);
      expect(Number.isFinite(idleMatch.playbackSpeed)).toBe(true);
      expect(idleMatch.playbackSpeed).toBeGreaterThan(0);

      const walkMatch = matchGlbAnimationClip(standardClips, 'walk');
      expect(walkMatch.matchedClipName).toBe('Walk_Cycle');
      expect(walkMatch.useProceduralFallback).toBe(false);

      const attackMatch = matchGlbAnimationClip(standardClips, 'attack');
      expect(attackMatch.matchedClipName).toBe('Slash_Attack');
      expect(attackMatch.useProceduralFallback).toBe(false);

      const celebrateMatch = matchGlbAnimationClip(standardClips, 'celebrate');
      expect(celebrateMatch.matchedClipName).toBe('Victory_Cheer');
      expect(celebrateMatch.useProceduralFallback).toBe(false);
    });

    it('matches secondary aliases across idle/walk/attack/celebrate conventions', () => {
      expect(matchGlbAnimationClip(['Armature|BreatheLoop'], 'idle').matchedClipName).toBe(
        'Armature|BreatheLoop',
      );
      expect(matchGlbAnimationClip(['Character_Stand'], 'idle').matchedClipName).toBe(
        'Character_Stand',
      );
      expect(matchGlbAnimationClip(['Mixamo_Run_Fast'], 'walk').matchedClipName).toBe(
        'Mixamo_Run_Fast',
      );
      expect(matchGlbAnimationClip(['Guard_March02'], 'walk').matchedClipName).toBe(
        'Guard_March02',
      );
      expect(matchGlbAnimationClip(['Mage_CastSpell'], 'attack').matchedClipName).toBe(
        'Mage_CastSpell',
      );
      expect(matchGlbAnimationClip(['HeavyStrike'], 'attack').matchedClipName).toBe(
        'HeavyStrike',
      );
      expect(matchGlbAnimationClip(['Hero_Cheer_01'], 'celebrate').matchedClipName).toBe(
        'Hero_Cheer_01',
      );
    });

    it('cleanly falls back to procedural motion when clips are missing, empty, or unmatched', () => {
      for (const state of UNIT_ANIM_STATES) {
        const emptyResult = matchGlbAnimationClip([], state);
        expect(emptyResult.requestedState).toBe(state);
        expect(emptyResult.matchedClipName).toBeNull();
        expect(emptyResult.useProceduralFallback).toBe(true);

        const nullResult = matchGlbAnimationClip(null, state);
        expect(nullResult.matchedClipName).toBeNull();
        expect(nullResult.useProceduralFallback).toBe(true);

        const undefinedResult = matchGlbAnimationClip(undefined, state);
        expect(undefinedResult.matchedClipName).toBeNull();
        expect(undefinedResult.useProceduralFallback).toBe(true);
      }

      // Partial clip set (only idle present): walk & attack must fall back instead of freezing in T-pose
      const partialClips = ['White_Idle'];
      expect(matchGlbAnimationClip(partialClips, 'idle').useProceduralFallback).toBe(false);
      expect(matchGlbAnimationClip(partialClips, 'walk')).toMatchObject({
        requestedState: 'walk',
        matchedClipName: null,
        useProceduralFallback: true,
      });
      // Ensures "White" does not falsely trigger the "hit" alias
      expect(matchGlbAnimationClip(partialClips, 'attack')).toMatchObject({
        requestedState: 'attack',
        matchedClipName: null,
        useProceduralFallback: true,
      });
    });
  });

  describe('evaluateProceduralPoseInPlace', () => {
    it('mutates and returns the exact same output reference (zero per-frame allocation)', () => {
      const out = createProceduralPoseOutput();
      expect(out).toEqual({
        bodyBobY: 0,
        bodyTiltX: 0,
        leftLimbRotX: 0,
        rightLimbRotX: 0,
        wingFlapZ: 0,
        capeSwayX: 0,
        weaponSwingX: 0,
      });

      const returned = evaluateProceduralPoseInPlace(out, 'walk', 0.35, {
        phaseOffset: 0.2,
        archetype: 'humanoid',
        enableSecondaryMotion: true,
      });

      expect(returned).toBe(out);
      assertAllPoseFieldsFinite(returned);
      expect(out.leftLimbRotX).not.toBe(0);
      expect(out.rightLimbRotX).toBeCloseTo(-out.leftLimbRotX, 6);
    });

    it('produces distinct, deterministic, finite poses across idle, walk, attack, and celebrate', () => {
      const snapshots: Record<UnitAnimState, ProceduralPoseOutput> = {
        idle: createProceduralPoseOutput(),
        walk: createProceduralPoseOutput(),
        attack: createProceduralPoseOutput(),
        celebrate: createProceduralPoseOutput(),
      };

      const sampleTimeSec = 0.28;
      for (const state of UNIT_ANIM_STATES) {
        const res = evaluateProceduralPoseInPlace(snapshots[state], state, sampleTimeSec, {
          archetype: 'humanoid',
          enableSecondaryMotion: true,
        });
        expect(res).toBe(snapshots[state]);
        assertAllPoseFieldsFinite(res);
      }

      // Determinism check
      const repeatWalk = createProceduralPoseOutput();
      evaluateProceduralPoseInPlace(repeatWalk, 'walk', sampleTimeSec, {
        archetype: 'humanoid',
        enableSecondaryMotion: true,
      });
      expect(repeatWalk).toEqual(snapshots.walk);

      // Pairwise distinctness across all 4 states
      const serialized = UNIT_ANIM_STATES.map((state) => JSON.stringify(snapshots[state]));
      expect(new Set(serialized).size).toBe(4);

      // Semantic motion checks:
      // - walk tilts forward and alternates limbs strongly
      expect(snapshots.walk.bodyTiltX).toBeGreaterThan(0.05);
      expect(Math.abs(snapshots.walk.leftLimbRotX)).toBeGreaterThan(
        Math.abs(snapshots.idle.leftLimbRotX),
      );
      // - attack drives a pronounced weapon swing arc
      expect(Math.abs(snapshots.attack.weaponSwingX)).toBeGreaterThan(
        Math.abs(snapshots.idle.weaponSwingX),
      );
      // - celebrate raises both limbs and bounces higher than idle
      expect(snapshots.celebrate.leftLimbRotX).toBeLessThan(-0.7);
      expect(snapshots.celebrate.rightLimbRotX).toBeLessThan(-0.7);
      expect(snapshots.celebrate.bodyBobY).toBeGreaterThan(snapshots.idle.bodyBobY);
    });

    it('suppresses wingFlapZ and capeSwayX when enableSecondaryMotion is false', () => {
      const withSecondary = createProceduralPoseOutput();
      const withoutSecondary = createProceduralPoseOutput();

      for (const state of UNIT_ANIM_STATES) {
        evaluateProceduralPoseInPlace(withSecondary, state, 0.42, {
          archetype: 'winged',
          enableSecondaryMotion: true,
        });
        evaluateProceduralPoseInPlace(withoutSecondary, state, 0.42, {
          archetype: 'winged',
          enableSecondaryMotion: false,
        });

        expect(Math.abs(withSecondary.wingFlapZ)).toBeGreaterThan(0);
        expect(Math.abs(withSecondary.capeSwayX)).toBeGreaterThan(0);

        expect(withoutSecondary.wingFlapZ).toBe(0);
        expect(withoutSecondary.capeSwayX).toBe(0);

        // Primary body & limb animation remains active even when secondary motion is disabled
        expect(withoutSecondary.bodyBobY).toBe(withSecondary.bodyBobY);
        expect(withoutSecondary.leftLimbRotX).toBe(withSecondary.leftLimbRotX);
        expect(withoutSecondary.weaponSwingX).toBe(withSecondary.weaponSwingX);
      }
    });

    it('applies archetype cadence adjustments for winged, draconic, and ethereal units', () => {
      const humanoidPose = evaluateProceduralPoseInPlace(createProceduralPoseOutput(), 'idle', 0.4, {
        archetype: 'humanoid',
        enableSecondaryMotion: true,
      });
      const wingedPose = evaluateProceduralPoseInPlace(createProceduralPoseOutput(), 'idle', 0.4, {
        archetype: 'winged',
        enableSecondaryMotion: true,
      });
      const draconicPose = evaluateProceduralPoseInPlace(createProceduralPoseOutput(), 'idle', 0.4, {
        archetype: 'draconic',
        enableSecondaryMotion: true,
      });
      const etherealPose = evaluateProceduralPoseInPlace(createProceduralPoseOutput(), 'idle', 0.4, {
        archetype: 'ethereal',
        enableSecondaryMotion: true,
      });

      expect(wingedPose.wingFlapZ).not.toBeCloseTo(humanoidPose.wingFlapZ, 4);
      expect(draconicPose.wingFlapZ).not.toBeCloseTo(humanoidPose.wingFlapZ, 4);
      expect(wingedPose.wingFlapZ).not.toBeCloseTo(draconicPose.wingFlapZ, 4);
      expect(etherealPose.bodyBobY).toBeGreaterThan(humanoidPose.bodyBobY);
    });

    it('safely handles NaN, Infinity, and -Infinity timestamps and phase offsets', () => {
      const badNumbers = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
      const zeroBaseline = evaluateProceduralPoseInPlace(createProceduralPoseOutput(), 'attack', 0, {
        phaseOffset: 0,
        archetype: 'draconic',
        enableSecondaryMotion: true,
      });

      for (const bad of badNumbers) {
        const out = createProceduralPoseOutput();
        const result = evaluateProceduralPoseInPlace(out, 'attack', bad, {
          phaseOffset: bad,
          archetype: 'draconic',
          enableSecondaryMotion: true,
        });

        expect(result).toBe(out);
        assertAllPoseFieldsFinite(result);
        expect(result).toEqual(zeroBaseline);
      }
    });
  });
});
