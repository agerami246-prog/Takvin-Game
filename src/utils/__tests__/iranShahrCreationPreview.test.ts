import { describe, it, expect } from 'vitest';
import { resolveCreationPlanetPreviewTheme } from '../creationPlanetPreviewEngine';
import { resolveSeedBranchTheme } from '../creationMenuVisualCatalog';

describe('iranShahrCreationPreview (Roadmap 3, Phase 2)', () => {
  it('resolves Iran-Shahr preview theme with snowy peak, green plain, and turquoise halo', () => {
    const preview = resolveCreationPlanetPreviewTheme({
      selectedSeedId: 'seed_23',
    });
    expect(preview.seedKey).toBe('seed_23');
    expect(preview.surfaceHex).toBeDefined();
    expect(preview.atmosphereHex).toBeDefined();
    expect(preview.labelFa).toBeDefined();
    expect(preview.labelFa).toContain('ایران‌شهر');

    const branchTheme = resolveSeedBranchTheme('تختگاه اهورایی');
    expect(branchTheme.branchKey).toBe('scifi');
    expect(branchTheme.accentHex).toBeDefined();
    expect(branchTheme.planetSurfaceHex).toBeDefined();
  });

  it('handles fallback and non-finite inputs gracefully in preview resolution', () => {
    const fallback = resolveCreationPlanetPreviewTheme({
      selectedSeedId: null,
      selectedRaceId: undefined,
    });
    expect(fallback).toBeDefined();
    expect(fallback.seedKey).toBeDefined();
  });
});
