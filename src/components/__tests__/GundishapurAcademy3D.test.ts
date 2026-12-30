import { describe, expect, it } from 'vitest';
import { GundishapurAcademy3D } from '../GundishapurAcademy3D';
import { computeGundishapurSnapshot } from '../../utils/iranShahrGundishapurEngine';

describe('GundishapurAcademy3D component (Roadmap 3, Phase 13 — Wave 2 Finale)', () => {
  it('exports GundishapurAcademy3D as a valid React component', () => {
    expect(GundishapurAcademy3D).toBeDefined();
    expect(typeof GundishapurAcademy3D).toBe('function');
  });

  it('handles unconstructed snapshot safely', () => {
    const unbuiltSnap = computeGundishapurSnapshot(null);
    expect(unbuiltSnap.isConstructed).toBe(false);
    expect(unbuiltSnap.lifespanBonusPercent).toBe(0);
    expect(unbuiltSnap.mortalityReductionPercent).toBe(0);
    expect(unbuiltSnap.scholarWisdomBonusPercent).toBe(0);
  });
});
