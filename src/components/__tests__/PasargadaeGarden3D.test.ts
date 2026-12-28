import { describe, expect, it } from 'vitest';
import { PasargadaeGarden3D } from '../PasargadaeGarden3D';
import { computePasargadaeSnapshot } from '../../utils/iranShahrPasargadaeEngine';

describe('PasargadaeGarden3D component (Roadmap 3, Phase 9 — [جشنواره])', () => {
  it('exports PasargadaeGarden3D as a valid React component', () => {
    expect(PasargadaeGarden3D).toBeDefined();
    expect(typeof PasargadaeGarden3D).toBe('function');
  });

  it('handles unconstructed snapshot safely', () => {
    const unbuiltSnap = computePasargadaeSnapshot(null);
    expect(unbuiltSnap.isConstructed).toBe(false);
  });
});
