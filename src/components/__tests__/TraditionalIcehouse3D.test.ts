import { describe, expect, it } from 'vitest';
import { TraditionalIcehouse3D } from '../TraditionalIcehouse3D';
import { computeIcehouseSnapshot } from '../../utils/iranShahrIcehouseEngine';

describe('TraditionalIcehouse3D component (Roadmap 3, Phase 11 — [جشنواره])', () => {
  it('exports TraditionalIcehouse3D as a valid React component', () => {
    expect(TraditionalIcehouse3D).toBeDefined();
    expect(typeof TraditionalIcehouse3D).toBe('function');
  });

  it('handles unconstructed snapshot safely', () => {
    const unbuiltSnap = computeIcehouseSnapshot(null);
    expect(unbuiltSnap.isConstructed).toBe(false);
    expect(unbuiltSnap.winterFamineImmune).toBe(false);
    expect(unbuiltSnap.efficiencyFactor).toBe(0);
  });
});
