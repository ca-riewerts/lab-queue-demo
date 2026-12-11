/**
 * Utility functions for API calls
 */

/**
 * Gets the base URL for API calls based on the current environment
 * In development: returns empty string (proxied through webpack dev server)
 * In production: detects the base path from the current URL
 */
export function getApiBaseUrl(): string {
  // In development mode, use relative paths (webpack proxy handles it)
  if (process.env.NODE_ENV === 'development') {
    return '';
  }

  // In production, determine base path from current URL
  const pathname = window.location.pathname;

  // If we're served from a subdirectory (like /LabQ/), use that as the base
  if (pathname.startsWith('/LabQ/')) {
    return '/LabQ';
  }

  // If we're at the root or in any other subdirectory, detect the base
  const pathSegments = pathname.split('/').filter(segment => segment.length > 0);

  // If there are path segments and we're not at a known API or static file path,
  // assume the first segment is the application base
  if (
    pathSegments.length > 0 &&
    !pathSegments[0].startsWith('api') &&
    !pathSegments[0].includes('.')
  ) {
    return `/${pathSegments[0]}`;
  }

  // Default to root
  return '';
}

/**
 * Constructs a full API URL by combining the base URL with the API path
 * @param apiPath - The API path (e.g., '/api/user/current')
 * @returns The full API URL
 */
export function getApiUrl(apiPath: string): string {
  const baseUrl = getApiBaseUrl();

  // Ensure apiPath starts with '/'
  if (!apiPath.startsWith('/')) {
    apiPath = '/' + apiPath;
  }

  return baseUrl + apiPath;
}

/**
 * Gets the base URL for static assets based on the current environment
 * In development: returns empty string (served from root)
 * In production: detects the base path from the current URL
 */
export function getStaticAssetBaseUrl(): string {
  // In development mode, use root path
  if (process.env.NODE_ENV === 'development') {
    return '';
  }

  // In production, determine base path from current URL
  const pathname = window.location.pathname;

  // If we're served from a subdirectory (like /LabQ/), use that as the base
  if (pathname.startsWith('/LabQ/')) {
    return '/LabQ';
  }

  // If we're at the root or in any other subdirectory, detect the base
  const pathSegments = pathname.split('/').filter(segment => segment.length > 0);

  // If there are path segments and we're not at a known API or static file path,
  // assume the first segment is the application base
  if (
    pathSegments.length > 0 &&
    !pathSegments[0].startsWith('api') &&
    !pathSegments[0].includes('.')
  ) {
    return `/${pathSegments[0]}`;
  }

  // Default to root
  return '';
}
