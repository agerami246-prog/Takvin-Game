import { describe, expect, it } from 'vitest';
import {
  buildGameReturnUrl,
  buildTerraformingPreviewUrl,
  isTerraformingPreviewSearch,
  navigateBackToGame,
  navigateToTerraformingPreview,
} from '../terraformingPreviewNavigation';

describe('terraformingPreviewNavigation', () => {
  it('detects ?preview=terraforming query parameter accurately', () => {
    expect(isTerraformingPreviewSearch('?preview=terraforming')).toBe(true);
    expect(isTerraformingPreviewSearch('?lang=fa&preview=terraforming&tab=1')).toBe(true);
    expect(isTerraformingPreviewSearch('?preview=other')).toBe(false);
    expect(isTerraformingPreviewSearch('')).toBe(false);
    expect(isTerraformingPreviewSearch(null)).toBe(false);
    expect(isTerraformingPreviewSearch(undefined)).toBe(false);
  });

  it('builds terraforming preview URL while preserving pathname, other params, and hash', () => {
    expect(buildTerraformingPreviewUrl('https://example.com/')).toBe('/?preview=terraforming');
    expect(buildTerraformingPreviewUrl('https://example.com/app?lang=fa#city')).toBe(
      '/app?lang=fa&preview=terraforming#city',
    );
    expect(buildTerraformingPreviewUrl('https://example.com/?preview=terraforming')).toBe(
      '/?preview=terraforming',
    );
  });

  it('builds clean game return URL while preserving other query params and hash', () => {
    expect(buildGameReturnUrl('https://example.com/?preview=terraforming')).toBe('/');
    expect(buildGameReturnUrl('https://example.com/app?lang=fa&preview=terraforming#city')).toBe(
      '/app?lang=fa#city',
    );
    expect(buildGameReturnUrl('https://example.com/app?preview=other')).toBe('/app?preview=other');
  });

  it('fails safely in non-browser SSR/Node environments without throwing', () => {
    expect(typeof window).toBe('undefined');
    expect(navigateToTerraformingPreview()).toBe(false);
    expect(navigateBackToGame()).toBe(false);
  });
});
