# Beyta AI Assistant — Build Plan

Chat widget for beyta.com (WordPress + Elementor), built in **vanilla JS**, packaged as a
**WordPress plugin**, talking to a separate **Express** backend.

Design source: Figma file "Beyta (Claude)", section *Dark Theme*.

## Who builds what

| Frontend (this repo) | Backend (Express — built separately) |
|---|---|
| Chat widget UI, responsive, matching Figma | Endpoints under `/api/*` (`beyta-backend`) |
| WordPress plugin (loads widget, proxies REST calls with HMAC auth, listing sync hooks) | AI integration, scoring, match % |
| Mock mode with contract-shaped data | Property data access |
| API contract document | Preferences storage, alerts job, auth verification |

## Architecture

```
Browser widget ──same-origin + X-WP-Nonce──▶ WordPress REST (/wp-json/beyta-ai/v1/*)
                                                      │
                                          HMAC-SHA256 signed headers
                                                      ▼
                                             Express API (/api/*) ──▶ AI model + MySQL
```

- Widget lives in a Shadow DOM → theme / Elementor CSS cannot break it.
- The UI only renders **blocks** returned by the API (`text`, `options`, `budget`, …).
- `assets/js/api/mock.js` and `assets/js/api/live.js` export the same functions;
  switching to the real backend = `mode: 'live'` + `apiBase`.

## Milestones

| # | Deliverable | Status |
|---|---|---|
| M1 | Tokens, launcher + pill, popup shell, header, composer | ✅ Done |
| M2 | Guided flow: buy/rent → location → budget (+custom) → type → beds → amenities → summary → analyzing | ✅ Done |
| M3 | Property result cards (match %, badges, reason), "show more", suggestions, refine search | ✅ Done |
| M4 | Compare selection tray + full-page view (expand button, auto-opens for comparisons) | ✅ Done |
| M5 | Comparison report: cards, recommendation, tabs, diff matrix, finance, maps, details, follow-up chips | ✅ Done |
| M6 | Alerts bell/panel + My Preferences panel | ⏸ Skipped — not in Figma (add when designs exist) |
| M7 | Plugin: wp-admin settings page, JWT token endpoint, shortcode, installable .zip | ✅ Done |
| M8 | Final API contract with examples for every endpoint | Draft started |

## Responsive rules

| Width | Behavior |
|---|---|
| ≤ 480px | Full-screen chat, 56px launcher, 16px inputs (no iOS zoom), safe-area padding |
| 481–1024px | Floating 440px popup, height fits the screen |
| > 1024px | Exact Figma: 440 × 680 popup |
| Full view (> 480px) | Whole window, 880px content column, wide property cards. Opened with the ⤢ button or automatically for comparisons |
| Chat width ≤ 360px | Amenities grid becomes one column (container query) |

## Theming

All colors, fonts, radii, shadows: `beyta-ai-assistant/assets/css/tokens.css`.
Override from the theme without editing the plugin:

```css
beyta-ai-assistant { --beyta-primary: #E4572E; }
```

All fixed UI text: `beyta-ai-assistant/assets/js/i18n/en.js` (override with `window.BeytaAI.strings`).
