/**
 * Runtime configuration.
 *
 * WordPress prints `window.BeytaAI = {...}` before this script loads
 * (see beyta-ai-assistant.php). The demo page sets it by hand.
 *
 *   mode      'mock' → fake data in the browser (UI development)
 *             'live' → real calls to the Express API
 *   apiBase   Express API base URL, e.g. https://api.beyta.com/v1
 *   tokenUrl  WordPress endpoint that returns a short-lived JWT
 *   nonce     WordPress REST nonce (sent when requesting the token)
 *   assetsUrl URL of the plugin's /assets/ folder (auto-detected)
 *   strings   optional overrides for any UI text in i18n/en.js
 *   maps      false = no Google Maps iframes in comparisons (privacy / cookie consent)
 */
const user = (typeof window !== 'undefined' && window.BeytaAI) || {};

// .../assets/js/config.js  →  .../assets/
const detectedAssets = new URL('../', import.meta.url).href;

export const config = Object.freeze({
  mode: user.mode === 'live' ? 'live' : 'mock',
  apiBase: (user.apiBase || '').replace(/\/+$/, ''),
  tokenUrl: user.tokenUrl || '',
  nonce: user.nonce || '',
  // Guests can open the widget; typing or clicking inside asks them to log in (see main.js)
  loggedIn: user.loggedIn !== false, // defaults to true so the standalone demo page keeps working
  loginUrl: user.loginUrl || '',
  registerUrl: user.registerUrl || '',
  assetsUrl: user.assetsUrl || detectedAssets,
  version: user.version || 'dev',
  loadFont: user.loadFont !== false,
  maps: user.maps !== false, // Google Maps embeds in the comparison report (false = link only)
  strings: user.strings || {},
  theme: user.theme || {}, // CSS variable overrides from wp-admin, e.g. { '--beyta-primary': '#e4572e' }
  debug: Boolean(user.debug),
});

export function assetUrl(path) {
  return config.assetsUrl + path;
}
