import { describe, expect, it } from 'vitest';
import { YazdWindcatchers3D } from '../YazdWindcatchers3D';
import { computeWindcatchersSnapshot } from '../../utils/iranShahrWindcatchersEngine';

describe('YazdWindcatchers3D component (Roadmap 3, Phase 10 — [جشنواره])', () => {
  it('exports YazdWindcatchers3D as a valid React component', () => {
    expect(YazdWindcatchers3D).toBeDefined();
    expect(typeof YazdWindcatchers3D).toBe('function');
  });

  it('handles unconstructed snapshot safely', () => {
    const unbuiltSnap = computeWindcatchersSnapshot(null);
    expect(unbuiltSnap.isConstructed).toBe(false);
  });
});
