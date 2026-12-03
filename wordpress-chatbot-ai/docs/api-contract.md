# Beyta AI Assistant — API Contract (draft v0.1)

The agreement between the chat widget and the Express backend.
Status: **draft**. Covers the discovery chat (M1–M2). Results, comparison,
alerts and preferences sections are outlined and will be detailed in later milestones.

> Executable reference: `beyta-ai-assistant/assets/js/api/mock.js` implements this
> contract in the browser. If this document and the mock disagree, flag it.

---

## 1. Basics

| Item | Value |
|---|---|
| Browser Base URL | `/wp-json/beyta-ai/v1` (WordPress REST proxy, injected as `window.BeytaAI.apiBase`) |
| Backend Base URL | `http://127.0.0.1:4100/api` (server-to-server only; Express never receives browser traffic) |
| Format | JSON, UTF-8. Request keys are `snake_case`. |
| Auth (Browser → WP) | WordPress login cookie + `X-WP-Nonce` (logged-in users only) |
| Auth (WP → Express) | HMAC-SHA256 headers (`X-Beyta-User-Id`, `X-Beyta-Timestamp`, `X-Beyta-Signature`) using `BEYTA_AI_SHARED_SECRET` |
| Currency | Amounts are integers in ILS (₪), e.g. `2350000` |

### Auth (WordPress REST Proxy + HMAC-SHA256)

1. The widget calls `/wp-json/beyta-ai/v1/*` on the same WordPress origin with `credentials: 'same-origin'` and `X-WP-Nonce`.
2. WordPress checks the Origin/Referer host and verifies `get_current_user_id() > 0` (guests receive `401`).
3. WordPress forwards the call to Express (`/api/*`) signed with `BEYTA_AI_SHARED_SECRET`:
   - `X-Beyta-User-Id`: WordPress user ID (or `system` for internal `/api/internal/*` listing sync hooks)
   - `X-Beyta-Timestamp`: Unix seconds (Express rejects skew > 300s)
   - `X-Beyta-Signature`: hex HMAC-SHA256 of `<timestamp>\n<actor>\n<METHOD>\n<path_with_query>\n<sha256_hex(raw_body)>`

### CORS (Express)

**Not needed.** Browsers only call WordPress on the same origin; WordPress calls Express server-to-server.

### Errors

Any non-2xx response from Express or the proxy:

```json
{ "success": false, "code": "rate_limited", "message": "Too many requests. Please slow down." }
```

Suggested codes: `invalid_input`, `unauthenticated`, `rate_limited`, `backend_unreachable`, `internal`.
The widget shows a friendly message and a **Try again** button (it resends the same payload).

---

## 2. `POST /chat` — the conversation

### Request

```jsonc
{
  "session_id": "8f2c…",          // always sent, stable per browser tab
  "action": "start",              // optional: "start" | "search" | <suggestion action>
  "reset": true,                  // optional with action "start": clear the conversation
  "step": "budget",               // optional: which question is being answered
  "value": { "min": 2000000, "max": 2500000 }, // optional: structured answer
  "note": "Close to schools",     // optional: free-text extra (amenities step)
  "message": "around 2.5M"        // optional: text typed in the input box
}
```

Request shapes the widget sends:

| When | Payload |
|---|---|
| Chat opens for the first time | `{ action: "start" }` |
| "Start over" | `{ action: "start", reset: true }` |
| User clicks an option | `{ step, value }` (+ `note` for amenities) |
| User types text | `{ message, step }`, where `step` is the open question (or omitted) |
| Automatic follow-up after an `analyzing` block | the block's `next` object, e.g. `{ action: "search" }` |
| Suggestion chip | `{ action, value }` from the chip |

### Response

```json
{
  "blocks": [ /* rendered top-to-bottom, see §3 */ ],
  "preferences": { /* optional, current saved preferences, see §4 */ },
  "resolved": { "step": "budget", "value": { "min": 0, "max": 2500000 }, "label": "Up to ₪2.5M" }
}
```

`resolved` is optional. Send it when **typed text** answered an open question. The widget then
marks that question as answered and highlights the matching option.

### Steps (discovery flow)

`intent` → `location` → `budget` → `type` → `beds` → `amenities` → summary + `analyzing` → `search`

| step | `value` type | Example |
|---|---|---|
| `intent` | `"buy"` \| `"rent"` | `"buy"` |
| `location` | string | `"Tel Aviv"` |
| `budget` | `{ min, max }` integers (min may be 0) | `{ "min": 2000000, "max": 2500000 }` |
| `type` | `"apartment"` \| `"villa"` \| `"penthouse"` \| `"any"` | `"apartment"` |
| `beds` | integer (0 = studio) | `3` |
| `amenities` | string[] + `note` | `["parking","balcony"]` |

The backend decides the questions, their wording and order. It can skip steps it already knows
(for example a returning user) or add new ones. The widget just renders what it receives.

---

## 3. Block types

Every block has a `type`. Blocks with a `step` are questions. They can be answered once and then
show in a faded "settled" state.

### `welcome`: intro with two big choices

```json
{
  "type": "welcome",
  "step": "intent",
  "greeting": "Hi! I'm",
  "name": "Beyta AI",
  "text": "I'll help you find a property that fits your lifestyle and budget.",
  "question": "Are you looking to buy or rent?",
  "options": [
    { "value": "buy", "label": "Buy a Property", "reply": "I want to buy a property." },
    { "value": "rent", "label": "Rent a Property", "reply": "I want to rent a property." }
  ]
}
```

`reply` (optional) is the text shown in the user's bubble. It defaults to `label`.

### `text`: plain bot message

```json
{
  "type": "text",
  "text": "**Thanks! I have everything I need.** I'm now searching…",
  "hint": "optional 💡 tip",
  "caption": "optional small grey line under the bubble"
}
```

`**bold**` is the only markup supported. All other text is rendered as plain text, never as HTML.

### `options`: question with choices

```json
{
  "type": "options",
  "step": "type",
  "title": "Great! What type of property are you interested in?",
  "text": "optional sub-text",
  "hint": "optional 💡 tip",
  "label": "Choose property type",
  "mode": "single",
  "layout": "chips",
  "options": [ { "value": "apartment", "label": "Apartment" } ]
}
```

| Field | Notes |
|---|---|
| `title` / `text` | `title` = bold question, `text` = grey sub-text. With no title, `text` is the normal message. |
| `mode` | `"single"` (click = answer) or `"multi"` (tiles + Continue) |
| `layout` | `"chips"` or `"grid"` (grid is used with multi) |
| `options[].icon` | grid only. Icon name, one of: `am-parking`, `am-balcony`, `am-pool`, `am-gym`, `am-garden`, `am-elevator`, `am-seaview`, `am-security`, `am-storage`, `am-transport` |
| `note` | multi only: `{ "label": "...", "placeholder": "..." }` free-text field |
| `echo` | `false` = don't show a user bubble after answering (used for amenities) |

### `budget`: ranges + custom min/max

```json
{
  "type": "budget",
  "step": "budget",
  "title": "What's your approximate budget?",
  "text": "Setting a comfortable budget range will help me find properties that offer the best value.",
  "label": "Select a range",
  "ranges": [ { "min": 2000000, "max": 2500000, "label": "₪2M – ₪2.5M" } ],
  "custom": { "label": "Custom Budget" },
  "help": "You can also type a specific number in the box below"
}
```

Answer value: `{ "min": 2000000, "max": 2500000 }`.

### `pref_summary`: "Preferences Saved" card

```json
{
  "type": "pref_summary",
  "title": "Preferences Saved",
  "items": [ { "label": "Purpose", "value": "Buy" }, { "label": "Budget", "value": "₪2M–₪2.5M" } ]
}
```

### `analyzing`: progress line that triggers a follow-up

```json
{ "type": "analyzing", "text": "Analyzing", "next": { "action": "search" } }
```

The widget immediately sends `next` as a new `/chat` request and removes the line when the reply
arrives. Use it for slow work, such as AI ranking.

### `suggestions`: quick follow-up chips

```json
{
  "type": "suggestions",
  "text": "Would you like to explore one of these properties in depth, compare key specs side-by-side, or adjust criteria?",
  "items": [
    { "label": "Compare Top 2 Properties", "action": "compare", "value": [41161, 41218] },
    { "label": "Refine Search", "action": "refine" },
    { "label": "Show more Properties", "action": "show_more" }
  ]
}
```

Clicking a chip sends `{ action, value }` to `/chat`. Two actions are handled differently:

| action | Handled by | Behavior |
|---|---|---|
| `restart` | widget only | Clears the chat and sends `{ action: "start", reset: true }` |
| `show_more` | widget → API | Loads more cards into the latest `property_results` list (see below). The chips stay active. |

### `property_results`: ranked property cards

```json
{
  "type": "property_results",
  "results_id": "r-1795691554",
  "total": 10,
  "items": [ /* property objects, best first */ ],
  "more": { "label": "08 More Properties", "action": "show_more", "cursor": 2 }
}
```

`more` is `null` when everything has been shown. Its `label` is shown as written, followed by "show more →".

**Property object** (also used by comparison and alerts later):

```json
{
  "id": 41161,
  "title": "Modern 3-Bedroom Apartment",
  "price": 2350000,
  "price_period": null,
  "location": "Tel Aviv, Israel",
  "beds": 3,
  "baths": 2,
  "area_m2": 110,
  "image": "https://beyta.com/wp-content/uploads/…/photo.jpg",
  "url": "https://beyta.com/property/…/",
  "match": 96,
  "best_match": true,
  "flag": { "label": "Verified", "tone": "success" },
  "reason": "Excellent match for your budget and preferred location in central Tel Aviv."
}
```

| Field | Notes |
|---|---|
| `price_period` | `null` for sale; `"month"` for rent (shown as "₪8,200 / mo") |
| `beds` | `0` = Studio |
| `match` | integer 0–100, shown as "96% Match" |
| `best_match` | `true` on one card at most: shows the "★ Best Match" badge on the photo |
| `flag` | optional green tag next to the price ("Verified", "Under Budget"). `tone` is `"success"` for now. |
| `reason` | one short sentence explaining the match, shown after ✨. Keep it under about 120 characters. |
| `url` | opened in a new tab when it starts with `http`. Use the real listing URL. |
| `image` | landscape photo, at least 480px wide. The card crops it to fit. |

**Loading more:** the widget sends

```json
{ "session_id": "…", "action": "show_more", "cursor": 2, "results_id": "r-1795691554" }
```

and expects a block with `"mode": "append"`. The widget adds its items to the existing list instead of
creating a new one:

```json
{ "blocks": [ { "type": "property_results", "mode": "append", "results_id": "r-1795691554", "items": [ … ], "more": { "label": "04 More Properties", "action": "show_more", "cursor": 6 }, "total": 10 } ] }
```

### Comparison request

The user selects 2–3 properties with the card **Compare** buttons. Selection is kept in the widget,
with no API call. They then press **Continue to Comparison**, or the "Compare Top 2 Properties" chip.
The widget:

1. shows the user bubble "Yes, Compare A vs B",
2. switches to the full view (desktop and tablet),
3. sends `{ "action": "compare", "value": [41161, 41218] }`.

The backend should reply quickly with an explanation and an `analyzing` block that triggers the slow report:

```json
{
  "blocks": [
    { "type": "text", "text": "**I'm analyzing both properties to help you understand which one better fits your requirements.** I'm comparing their pricing, location, size, features, and overall value to identify the key differences." },
    { "type": "analyzing", "text": "Analyzing", "next": { "action": "compare_report", "value": [41161, 41218] } }
  ]
}
```

`{ "action": "compare_report", "value": [...] }` returns the `comparison` block (see
[`comparison`](#comparison-the-comparison-report) below), usually followed by a `suggestions` block.
The widget clears the selection once the first reply arrives.

### Refine search

The "Refine Search" chip sends `{ action: "refine" }`. The backend replies with an `options` question,
`step: "refine"`, whose option values are step names (`location`, `budget`, `type`, `beds`, `amenities`).
When the user picks one, the backend asks that question again. After it's answered, the backend goes
straight to the summary + `analyzing` → `search`, which returns a new `property_results` list.

### `comparison`: the comparison report

**Send all values already formatted**, for example `"₪2,350,000"`, `"110 m²"` or `"Equal"`. The widget
only lays them out, so you control currency, wording and language. The arrays support 2 or 3 properties.
Every section is optional: leave one out and the widget skips that section and its tab.

```jsonc
{
  "type": "comparison",
  "comparison_id": "c-41161-41218",           // stable id (used for section anchors)
  "intro": "I've completed the comparison of both properties. Here's a breakdown…",

  "properties": [                               // big side-by-side cards
    {
      "id": 41161,
      "label": "Property 1",
      "title": "Modern 3-Bedroom Apartment",
      "subtitle": "Park Quarter, Tel Aviv",     // shown with a pin icon
      "price": "₪2,350,000",
      "match": 97,
      "image": "https://…/photo.jpg",
      "url": "https://beyta.com/property/…/",
      "specs": [                                // 2×2 grid; icon: bed | bath | area | outdoor | none
        { "icon": "bed", "text": "3 Bedrooms" },
        { "icon": "bath", "text": "2 Bathrooms" },
        { "icon": "area", "text": "110 m² Indoor" },
        { "icon": "outdoor", "text": "20 m² Outdoor", "strong": true }
        // or { "icon": "none", "text": "Outdoor: Not available", "muted": true }
      ]
    }
  ],

  "recommendation": {
    "badge": "Top Overall Value",
    "winner_id": 41161,
    "summary": "**Modern 3-Bedroom Apartment** is the stronger overall option…",
    "highlights": [                             // usually 2 boxes; tone: primary (blue) | neutral
      { "tone": "primary", "icon": "thumb", "title": "Why Modern 3-Bedroom Apartment stands out",
        "points": ["8 m² more indoor space (110 vs 102 m²)", "20 m² private outdoor balcony"] },
      { "tone": "neutral", "icon": "piggy", "title": "Where Spacious City Apartment wins",
        "points": ["**₪150,000** lower asking price", "Estimated monthly savings of ~₪586/mo"] }
    ]
  },

  "differences": {
    "title": "Key Differences Matrix",
    "source": "Verified Tabu & Listing Records",
    "columns": ["Modern 3-Bedroom Apartment", "Spacious City Apartment"],
    "rows": [
      { "feature": "Asking Price",
        "values": [ { "text": "₪2,350,000", "strong": true }, { "text": "₪2,200,000", "strong": true } ],
        "difference": { "text": "Property 2 is ₪150,000 cheaper", "tone": "success" } }
    ]
  },

  "financial": {
    "title": "Financial Comparison & Ownership Costs",
    "variance_label": "Net Variance",
    "variance": "₪586/mo",
    "cards": [
      { "property_id": 41161, "title": "Modern 3-Bedroom Apartment", "price": "₪2,350,000",
        "rows": [ { "label": "Down Payment (25%)", "value": "₪587,500" },
                  { "label": "Mortgage (25y @ 3.8%)", "value": "₪9,110 / mo" } ],
        "total": { "label": "Est. Total Monthly", "value": "₪9,825 / mo", "tone": "primary" } }
    ],
    "disclaimer": "* Estimates are calculated for illustrative purposes…"
  },

  "location": {
    "title": "Location & Neighborhood Analysis",
    "region": "Tel Aviv Region",
    "items": [
      { "property_id": 41161,
        "heading": "נחל שחם 13, Tel Aviv",        // Hebrew is fine: rendered with dir="auto"
        "tag": "Park",
        "map": { "lat": 32.0853, "lng": 34.7818 },  // or { "query": "address" }, or { "embed_url": "…" }
        "facts": [ { "label": "City", "value": "Tel Aviv" },
                   { "label": "Neighborhood", "value": "רובע הפארק" },
                   { "label": "Address", "value": "נחל שחם 13, רובע הפארק" } ] }
    ]
  },

  "details": {
    "title": "All Property Details",
    "groups": [                                 // collapsible; icon: tag | ruler | outdoor2 | building
      { "id": "detail", "title": "Property Detail", "icon": "tag", "open": true,
        "rows": [
          { "label": "Property Status", "diff": false,
            "values": [ { "text": "Active Listing", "tone": "success", "dot": true },
                        { "text": "Active Listing", "tone": "success", "dot": true } ] },
          { "label": "Asking Price", "diff": true,
            "values": [ { "text": "₪2,350,000", "strong": true }, { "text": "₪2,200,000", "strong": true } ] }
        ] }
    ]
  }
}
```

**Cell values** (`values[]`, `difference`) are either a plain string or an object:

| Field | Effect |
|---|---|
| `text` | the value |
| `strong` | bold navy (use for the better value) |
| `muted` / `faint` | grey / light grey (for example "Not available") |
| `mono` | monospace (IDs) |
| `tone` | `success` (green), `primary` (blue bold), `equal` (blue), `strong` (navy bold), `muted` |
| `dot` | small dot before the text (status) |

`diff: true` on a details row adds the blue **DIFF** badge and keeps the row visible when
"Show differences only" is ticked.

**Maps:** the widget builds a Google Maps embed from `map.lat`/`map.lng`, or from `map.query`.
`map.embed_url` overrides both. With `window.BeytaAI.maps = false`, no map iframe is loaded and only
the "View on Map" link is shown, for example until cookie consent is given.

### Follow-up questions after a report

The design ends with three chips. Send them as a `suggestions` block, with `action: "explain"` and
`value` set to `financial`, `location` or `value`. The backend replies with a `text` block (the AI's
explanation), optionally followed by more suggestions.

### Coming next (M6)

`alerts` and the preferences panel. Their fields will be added here before that milestone starts.

---

## 4. Preferences object (shared by chat, comparison, and alerts)

Matches `beyta-backend` (`GET /api/preferences`, `PATCH /api/preferences`):

```json
{
  "user_id": 42,
  "buy_preferences": {
    "locations": ["Tel Aviv"],
    "budget_min": 2000000,
    "budget_max": 2500000,
    "bedrooms_min": 3,
    "property_types": ["apartment"],
    "listing_type": "sale",
    "must_have": ["parking", "balcony", "elevator"]
  },
  "sell_profile": {},
  "alerts": { "enabled": false, "channels": ["in_app"], "min_match": 80, "frequency": "instant", "max_per_day": 5 },
  "inferred": {},
  "version": 1
}
```

---

## 5. Other endpoints

| WP Proxy Path | Express Backend Path | Purpose | Response (summary) |
|---|---|---|---|
| `GET /me` | `GET /api/me` | Verify signed user | `{ success: true, user_id }` |
| `GET /preferences` | `GET /api/preferences` | Read saved preferences | `{ success: true, preferences }` |
| `PATCH /preferences` | `PATCH /api/preferences` | Partial update | `{ success: true, preferences, changed, warnings }` |
| `DELETE /preferences/:block` | `DELETE /api/preferences/:block` | Reset a preferences block | `{ success: true, preferences, changed }` |
| `GET /preferences/history` | `GET /api/preferences/history` | Preference change log | `{ success: true, history }` |
| `POST /compare` | `POST /api/compare` | Compare 2–5 listings (coming next) | `{ blocks: [ { type: "comparison", … } ] }` |
| `GET /alerts` | `GET /api/alerts` | New matching listings (coming next) | `{ alerts: [...], unread }` |
| `POST /alerts/read` | `POST /api/alerts/read` | Mark alerts read (coming next) | `{ ok: true }` |
