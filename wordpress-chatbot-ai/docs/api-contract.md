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
| Base URL | `https://api.beyta.com/v1` (configurable, `apiBase`) |
| Format | JSON, UTF-8. Request keys are `snake_case`. |
| Auth | `Authorization: Bearer <jwt>` on every request |
| Currency | Amounts are integers in ILS (₪), e.g. `2350000` |

### Auth (JWT issued by WordPress)

1. The widget calls `POST /wp-json/beyta-ai/v1/token` on the WordPress site. The plugin handles this.
2. WordPress replies `{ "token": "<jwt>", "expires_in": 900 }`.
3. The JWT is signed with HS256 using the shared secret `BEYTA_AI_JWT_SECRET` (at least 32 characters):

```json
// logged-in user
{ "iss": "https://beyta.com", "aud": "beyta-ai", "sub": "wp:42", "gid": "036b7efe-…", "iat": 1795695938, "exp": 1795696838, "name": "Dana" }
// guest
{ "iss": "https://beyta.com", "aud": "beyta-ai", "sub": null,    "gid": "43d0541f-…", "iat": 1795695938, "exp": 1795696838 }
```

| Claim | Meaning |
|---|---|
| `sub` | `wp:<user id>` when logged in to WordPress, otherwise `null` |
| `gid` | Stable anonymous id kept in a cookie for one year, so guest preferences survive between visits. When `sub` is set, merge the guest's data into the user. |
| `name` | Display name, for logged-in users only. Add the email with the `beyta_ai_token_claims` filter if needed. |

**Express verification** (tested against tokens from the plugin):

```js
import jwt from 'jsonwebtoken';

export function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  try {
    req.user = jwt.verify(token, process.env.BEYTA_AI_JWT_SECRET, {
      algorithms: ['HS256'],
      audience: 'beyta-ai',
      issuer: 'https://beyta.com',          // your WordPress home URL
    });
    req.userKey = req.user.sub || `guest:${req.user.gid}`;   // key for preferences/history
    next();
  } catch (e) {
    res.status(401).json({ error: { code: 'unauthorized', message: e.message } });
  }
}
```

On `401` the widget fetches a fresh token once and retries the request.

The token endpoint only answers requests from the site itself (Origin/Referer check) and allows
30 tokens per 10 minutes per IP. On a staging domain or behind a CDN, see the `beyta_ai_token_allowed_hosts`
and `beyta_ai_client_ip` filters in the plugin's readme.txt.

### CORS (Express)

Allow origins `https://beyta.com` and the staging domain; allow headers
`Authorization, Content-Type`; methods `GET, POST, PUT, OPTIONS`.

### Errors

Any non-2xx response:

```json
{ "error": { "code": "rate_limited", "message": "Too many requests, try again in a minute." } }
```

Suggested codes: `bad_request`, `unauthorized`, `rate_limited`, `ai_unavailable`, `internal`.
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

## 4. Preferences object (shared by chat, comparison and alerts)

```json
{
  "deal": "buy",
  "location": "Tel Aviv",
  "budget": { "min": 2000000, "max": 2500000, "currency": "ILS" },
  "property_type": "apartment",
  "bedrooms": 3,
  "amenities": ["parking", "balcony", "elevator"],
  "notes": "Close to schools"
}
```

Unknown values are `null` (or `[]` / `""`).

---

## 5. Other endpoints (outline, to be detailed)

| Method & path | Purpose | Response (summary) |
|---|---|---|
| `GET /preferences` | Read saved preferences | `{ preferences }` |
| `PUT /preferences` | Partial update | `{ preferences }` |
| `POST /compare` | `{ property_ids: [..] }` → personalized comparison | `{ blocks: [ { type: "comparison", … } ] }` |
| `GET /alerts` | New matching listings, strongest first | `{ alerts: [...], unread }` |
| `POST /alerts/read` | `{ ids: [..] }` | `{ ok: true }` |
