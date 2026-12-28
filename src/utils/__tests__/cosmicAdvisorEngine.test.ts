import { describe, expect, it } from 'vitest';
import {
  computeAdvisorHighlightPulse,
  resolveCosmicAdvisorCue,
} from '../cosmicAdvisorEngine';

describe('cosmicAdvisorEngine', () => {
  it('returns the welcome build cue on a brand-new planet', () => {
    const cue = resolveCosmicAdvisorCue({
      day: 1,
      population: 0,
      buildingCount: 0,
      activeLawsCount: 0,
    });

    expect(cue).not.toBeNull();
    expect(cue?.mood).toBe('welcome');
    expect(cue?.targetKey).toBe('build');
    expect(cue?.titleFa.length).toBeGreaterThan(0);
    expect(cue?.messageFa.length).toBeGreaterThan(0);
    expect(cue?.targetLabelFa.length).toBeGreaterThan(0);
  });

  it('returns null when advisor is muted', () => {
    const cue = resolveCosmicAdvisorCue({
      day: 1,
      population: 0,
      buildingCount: 0,
      activeLawsCount: 0,
      isAdvisorMuted: true,
    });

    expect(cue).toBeNull();
  });

  it('deterministically progresses through laws, market, council, dungeon, and evolution cues', () => {
    const lawCue = resolveCosmicAdvisorCue({
      day: 1,
      population: 10,
      buildingCount: 1,
      activeLawsCount: 0,
    });
    expect(lawCue?.targetKey).toBe('hall_of_laws');

    const alertCue = resolveCosmicAdvisorCue({
      day: 4,
      population: 8,
      buildingCount: 2,
      activeLawsCount: 1,
    });
    expect(alertCue?.mood).toBe('alert');
    expect(alertCue?.targetKey).toBe('build');

    const marketCue = resolveCosmicAdvisorCue({
      day: 2,
      population: 18,
      buildingCount: 2,
      activeLawsCount: 1,
    });
    expect(marketCue?.targetKey).toBe('market');

    const councilCue = resolveCosmicAdvisorCue({
      day: 3,
      population: 25,
      buildingCount: 2,
      activeLawsCount: 1,
      dismissedIds: [marketCue!.id],
    });
    expect(councilCue?.targetKey).toBe('council');

    const dungeonCue = resolveCosmicAdvisorCue({
      day: 4,
      population: 25,
      buildingCount: 3,
      activeLawsCount: 1,
      dismissedIds: [marketCue!.id, councilCue!.id],
    });
    expect(dungeonCue?.targetKey).toBe('dungeon');

    const celebrateCue = resolveCosmicAdvisorCue({
      day: 6,
      population: 50,
      buildingCount: 4,
      activeLawsCount: 2,
      dismissedIds: [marketCue!.id, councilCue!.id, dungeonCue!.id],
    });
    expect(celebrateCue?.mood).toBe('celebrate');
    expect(celebrateCue?.targetKey).toBe('evolution');
  });

  it('returns null once all relevant cues have been dismissed', () => {
    const dismissed: string[] = [];
    for (let i = 0; i < 20; i += 1) {
      const cue = resolveCosmicAdvisorCue({
        day: 6,
        population: 50,
        buildingCount: 4,
        activeLawsCount: 2,
        dismissedIds: dismissed,
      });
      if (!cue) break;
      dismissed.push(cue.id);
    }

    const finalCue = resolveCosmicAdvisorCue({
      day: 6,
      population: 50,
      buildingCount: 4,
      activeLawsCount: 2,
      dismissedIds: dismissed,
    });
    expect(finalCue).toBeNull();
  });

  it('guards non-finite numeric inputs safely', () => {
    const cue = resolveCosmicAdvisorCue({
      day: Number.NaN,
      population: Number.POSITIVE_INFINITY,
      buildingCount: Number.NEGATIVE_INFINITY,
      activeLawsCount: Number.NaN,
    });

    expect(cue).not.toBeNull();
    expect(Number.isFinite(cue?.priority)).toBe(true);
  });

  it('computes finite bounded highlight pulse values for valid and invalid elapsedSec', () => {
    const samples = [0, 0.25, 0.5, 1.2, -3, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
    for (const t of samples) {
      const pulse = computeAdvisorHighlightPulse(t);
      expect(Number.isFinite(pulse.scale)).toBe(true);
      expect(Number.isFinite(pulse.offsetY)).toBe(true);
      expect(Number.isFinite(pulse.glowOpacity)).toBe(true);
      expect(pulse.scale).toBeGreaterThanOrEqual(1);
      expect(pulse.scale).toBeLessThanOrEqual(1.1);
      expect(pulse.glowOpacity).toBeGreaterThanOrEqual(0);
      expect(pulse.glowOpacity).toBeLessThanOrEqual(1);
    }
  });
});
