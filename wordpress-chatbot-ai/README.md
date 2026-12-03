# Beyta AI Assistant

AI property assistant chat widget for beyta.com: vanilla JS, a WordPress plugin, and an Express backend.

## See it in your browser (no WordPress needed)

1. In VS Code, install the **Live Server** extension (by Ritwick Dey).
2. Right-click `demo/index.html` and choose **Open with Live Server**.
3. Click the round button at the bottom-right of the page.

No Live Server? From this folder, run `npx serve .` and open `http://localhost:3000/demo/`.
Double-clicking the HTML file won't work, because browsers block ES modules on `file://`.

**Test other screen sizes:** press F12, then Ctrl+Shift+M (device mode).
**Start fresh:** click "Reset chat & reload" on the demo page.

## Install on WordPress (staging first)

1. Build the zip: `powershell -ExecutionPolicy Bypass -File scripts\build-zip.ps1`
   → `dist/beyta-ai-assistant.zip`. Add `-NoDemoData` to leave out the sample photos.
2. wp-admin → **Plugins → Add New → Upload Plugin** → choose the zip → **Install** → **Activate**.
3. The chat button appears on every page in **Demo** mode, with sample data and no backend needed.
4. Change things under **Settings → Beyta AI**:

| Setting | What it does |
|---|---|
| Show the assistant / Hide on pages | Turn the widget on or off, or hide it on specific page IDs |
| Mode | **Demo** (sample data) or **Live** (Express API via WordPress proxy) |
| Backend URL | Server-to-server Express URL, e.g. `http://127.0.0.1:4100` (never exposed to browsers) |
| Shared secret | Matches `BEYTA_AI_SHARED_SECRET` in `beyta-backend/.env`. Better: put `define( 'BEYTA_AI_SHARED_SECRET', '…' );` in `wp-config.php` |
| Primary / Header color | Main brand colors (empty = Figma defaults) |
| Assistant name, Subtitle, Welcome bubble text | Header and launcher wording |
| Font / Maps | Load Exo 2 from Google; show Google Maps in comparisons |

**Requires** WordPress 6.5+ (uses the built-in JS module loader) and PHP 7.4+.

### Going live

1. Generate a secret of at least 32 random characters. Put it in `wp-config.php` as
   `BEYTA_AI_SHARED_SECRET`, and in `beyta-backend/.env` as `BEYTA_AI_SHARED_SECRET`.
2. Ensure Express (`beyta-backend`) is running (e.g. `http://127.0.0.1:4100`). No CORS is required because WordPress proxies all calls server-to-server with HMAC-SHA256 headers.
3. Settings → Beyta AI: enter the Backend URL, choose **Live**, save, and click **Test Backend Connection**.
4. Open the site as a logged-in user, then press F12 → Network. You should see same-origin requests to `wp-json/beyta-ai/v1/...` with an `X-WP-Nonce` header.

### Open the assistant from your own buttons

- Shortcode, in a page or the Elementor *Shortcode* widget: `[beyta_ai_button text="Ask Beyta AI"]`.
  Add `view="full"` to open the full-page view.
- Any HTML element: `<a href="#" data-beyta-ai-open="full">Compare with AI</a>`
- JavaScript: `window.BeytaAI.open()` / `window.BeytaAI.open('full')` / `window.BeytaAI.close()`

### Change colors without the settings page

```css
/* Appearance → Customize → Additional CSS */
beyta-ai-assistant { --beyta-primary: #E4572E; --beyta-navy: #1B2A4A; }
```

Every variable is listed in `beyta-ai-assistant/assets/css/tokens.css`.

## Folder layout

```
demo/                      demo page (not part of the plugin)
docs/PLAN.md               milestones and decisions
docs/api-contract.md       what the Express API must accept and return
scripts/build-zip.ps1      builds dist/beyta-ai-assistant.zip
beyta-ai-assistant/        the WordPress plugin
  beyta-ai-assistant.php   bootstrap
  includes/options.php     settings defaults + sanitizing
  includes/settings-page.php  wp-admin → Settings → Beyta AI
  includes/token-endpoint.php POST /wp-json/beyta-ai/v1/token (JWT for Express)
  includes/jwt.php         HS256 signer
  includes/frontend.php    loads the widget, prints config, [beyta_ai_button] shortcode
  assets/css/tokens.css    ALL colors / fonts / sizes
  assets/css/widget.css    chat styles (mobile-first)
  assets/css/comparison.css  comparison report styles
  assets/js/main.js        entry: Shadow DOM, open/close, full view, rendering
  assets/js/chat.js        conversation controller
  assets/js/store.js       state + sessionStorage
  assets/js/renderer.js    block type → component
  assets/js/api/           index (switch), live (Express), client (fetch + JWT), mock + mock-data + mock-compare
  assets/js/components/    launcher, header, composer, bubbles, chips, budget, cards, results, tray, comparison…
  assets/js/i18n/en.js     all fixed UI text
  assets/icons/            SVGs exported from Figma (expand/collapse are custom)
  assets/mock/             sample photos used in Demo mode only
```
