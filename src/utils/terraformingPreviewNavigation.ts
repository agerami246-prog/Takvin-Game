export const TERRAFORMING_PREVIEW_PARAM = 'preview';
export const TERRAFORMING_PREVIEW_VALUE = 'terraforming';
export const PREVIEW_ROUTE_CHANGE_EVENT = 'takvin:preview-route-change';

/**
 * Pure helper to determine whether a query string activates the terraforming preview view.
 */
export function isTerraformingPreviewSearch(search?: string | null): boolean {
  if (typeof search !== 'string' || search.length === 0) {
    return false;
  }
  try {
    const params = new URLSearchParams(search);
    return params.get(TERRAFORMING_PREVIEW_PARAM) === TERRAFORMING_PREVIEW_VALUE;
  } catch {
    return false;
  }
}

/**
 * Pure helper that builds a relative URL with `?preview=terraforming`,
 * preserving pathname, other query parameters, and hash.
 */
export function buildTerraformingPreviewUrl(currentHref: string): string {
  try {
    const url = new URL(currentHref, 'http://localhost');
    url.searchParams.set(TERRAFORMING_PREVIEW_PARAM, TERRAFORMING_PREVIEW_VALUE);
    const search = url.searchParams.toString();
    return `${url.pathname}${search ? `?${search}` : ''}${url.hash}`;
  } catch {
    return `?${TERRAFORMING_PREVIEW_PARAM}=${TERRAFORMING_PREVIEW_VALUE}`;
  }
}

/**
 * Pure helper that removes `?preview=terraforming` from the URL to return to the main game,
 * preserving pathname, other query parameters, and hash.
 */
export function buildGameReturnUrl(currentHref: string): string {
  try {
    const url = new URL(currentHref, 'http://localhost');
    if (url.searchParams.get(TERRAFORMING_PREVIEW_PARAM) === TERRAFORMING_PREVIEW_VALUE) {
      url.searchParams.delete(TERRAFORMING_PREVIEW_PARAM);
    }
    const search = url.searchParams.toString();
    return `${url.pathname}${search ? `?${search}` : ''}${url.hash}`;
  } catch {
    return '/';
  }
}

function applyRelativeNavigation(nextUrl: string): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    window.history.pushState(null, '', nextUrl);
    window.dispatchEvent(new CustomEvent(PREVIEW_ROUTE_CHANGE_EVENT));
    return true;
  } catch {
    try {
      window.location.assign(nextUrl);
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Navigates cleanly to `?preview=terraforming` without mutating game save state.
 */
export function navigateToTerraformingPreview(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const nextUrl = buildTerraformingPreviewUrl(window.location.href);
  return applyRelativeNavigation(nextUrl);
}

/**
 * Returns cleanly from `?preview=terraforming` to the main game view.
 */
export function navigateBackToGame(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const nextUrl = buildGameReturnUrl(window.location.href);
  return applyRelativeNavigation(nextUrl);
}
