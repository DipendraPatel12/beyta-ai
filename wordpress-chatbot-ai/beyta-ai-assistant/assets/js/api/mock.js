/**
 * Mock API — runs entirely in the browser.
 *
 * It behaves like the Express server will: it receives the same
 * request payloads and returns the same response shapes defined in
 * docs/api-contract.md. Treat this file as an executable example of
 * the contract when building the backend.
 *
 * POST /chat  request:  { session_id, action?, step?, value?, note?, message? }
 *             response: { blocks: [...], preferences?: {...}, resolved?: { step, value, label } }
 */
import { formatRange, parseBudget } from '../utils/format.js';
import { PROPERTIES } from './mock-data.js';
import { buildComparison, explain } from './mock-compare.js';

let lastComparison = null;

const FIRST_PAGE = 2; // top matches shown first (Figma: "top 2 matches")
const PAGE_SIZE = 4; // "show more" adds this many

const PREFS_KEY = 'beyta-ai:mock-prefs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const latency = (min = 450, max = 900) => sleep(min + Math.random() * (max - min));

let prefs = load();
function load() {
  try {
    return JSON.parse(sessionStorage.getItem(PREFS_KEY)) || {};
  } catch {
    return {};
  }
}
function save() {
  try {
    sessionStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
}

/* ------------------------------------------------------------------ */
/* Question definitions (the backend/AI would generate these)          */
/* ------------------------------------------------------------------ */

const INTENT_OPTIONS = [
  { value: 'buy', label: 'Buy a Property', reply: 'I want to buy a property.' },
  { value: 'rent', label: 'Rent a Property', reply: 'I want to rent a property.' },
];

const LOCATION_OPTIONS = [
  { value: 'Tel Aviv', label: 'Tel Aviv' },
  { value: 'Haifa', label: 'Haifa' },
  { value: 'Jerusalem', label: 'Jerusalem' },
  { value: 'Bet Shemesh', label: 'Bet Shemesh' },
];

const BUDGET_RANGES = {
  buy: [
    { min: 1_500_000, max: 2_000_000 },
    { min: 2_000_000, max: 2_500_000 },
    { min: 2_500_000, max: 3_000_000 },
  ],
  rent: [
    { min: 4_000, max: 6_000 },
    { min: 6_000, max: 8_000 },
    { min: 8_000, max: 10_000 },
  ],
};

const TYPE_OPTIONS = [
  { value: 'apartment', label: 'Apartment' },
  { value: 'villa', label: 'Villa' },
  { value: 'penthouse', label: 'Penthouse' },
  { value: 'any', label: 'Any Property' },
];

const BEDROOM_OPTIONS = [
  { value: 0, label: 'Studio' },
  { value: 1, label: '1 Bedroom' },
  { value: 2, label: '2 Bedrooms' },
  { value: 3, label: '3 Bedrooms' },
];

const AMENITY_OPTIONS = [
  { value: 'parking', label: 'Parking', icon: 'am-parking' },
  { value: 'balcony', label: 'Balcony', icon: 'am-balcony' },
  { value: 'pool', label: 'Swimming Pool', icon: 'am-pool' },
  { value: 'gym', label: 'Gym', icon: 'am-gym' },
  { value: 'garden', label: 'Garden', icon: 'am-garden' },
  { value: 'elevator', label: 'Elevator', icon: 'am-elevator' },
  { value: 'sea_view', label: 'Sea View', icon: 'am-seaview' },
  { value: 'security', label: 'Security', icon: 'am-security' },
  { value: 'storage', label: 'Storage Room', icon: 'am-storage' },
  { value: 'transport', label: 'Public Transport', icon: 'am-transport' },
];

const QUESTIONS = {
  intent: () => ({
    type: 'welcome',
    step: 'intent',
    greeting: "Hi! I'm",
    name: 'Beyta AI',
    text: "I'll help you find a property that fits your lifestyle and budget.",
    question: 'Are you looking to buy or rent?',
    options: INTENT_OPTIONS,
  }),

  location: () => ({
    type: 'options',
    step: 'location',
    text: 'Great! Do you already have a preferred location?',
    hint: "If you're exploring Israel, Tel Aviv, Haifa and Jerusalem are popular places to consider, each offering a different lifestyle.",
    mode: 'single',
    layout: 'chips',
    options: LOCATION_OPTIONS,
  }),

  budget: () => {
    const rent = prefs.deal === 'rent';
    return {
      type: 'budget',
      step: 'budget',
      title: rent ? "What's your approximate monthly budget?" : "What's your approximate budget?",
      text: 'Setting a comfortable budget range will help me find properties that offer the best value.',
      label: 'Select a range',
      ranges: BUDGET_RANGES[rent ? 'rent' : 'buy'].map((r) => ({ ...r, label: formatRange(r.min, r.max) })),
      custom: { label: 'Custom Budget' },
      help: 'You can also type a specific number in the box below',
    };
  },

  type: () => ({
    type: 'options',
    step: 'type',
    title: 'Great! What type of property are you interested in?',
    hint: 'Based on your requirements, an apartment could be a convenient option for city living, while a villa offers more private space.',
    label: 'Choose property type',
    mode: 'single',
    layout: 'chips',
    options: TYPE_OPTIONS,
  }),

  beds: () => ({
    type: 'options',
    step: 'beds',
    title: 'How many bedrooms would you prefer?',
    text: 'This will help me narrow down properties that offer the right amount of space for your needs.',
    label: 'Choose bedrooms',
    mode: 'single',
    layout: 'chips',
    options: BEDROOM_OPTIONS,
  }),

  amenities: () => ({
    type: 'options',
    step: 'amenities',
    title: 'Almost there! What features or amenities would make this property ideal for you?',
    text: 'You can select multiple options based on your lifestyle.',
    label: 'Select amenities (multiple)',
    mode: 'multi',
    layout: 'grid',
    options: AMENITY_OPTIONS,
    note: {
      label: "Anything else you'd like me to consider?",
      placeholder: 'Example: Close to schools, quiet neighborhood, natural light...',
    },
    echo: false,
  }),
};

const ORDER = ['intent', 'location', 'budget', 'type', 'beds', 'amenities'];

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const labelOf = (options, value) => options.find((o) => o.value === value)?.label ?? String(value);

function bedsLabel(n) {
  if (n === 0) return 'Studio';
  return `${n} ${n === 1 ? 'Bed' : 'Beds'}`;
}

function publicPrefs() {
  return {
    deal: prefs.deal ?? null,
    location: prefs.location ?? null,
    budget: prefs.budget ? { ...prefs.budget, currency: 'ILS' } : null,
    property_type: prefs.type ?? null,
    bedrooms: prefs.beds ?? null,
    amenities: prefs.amenities ?? [],
    notes: prefs.notes ?? '',
  };
}

function summaryBlock() {
  const items = [
    { label: 'Purpose', value: prefs.deal === 'rent' ? 'Rent' : 'Buy' },
    prefs.location && { label: 'Location', value: prefs.location },
    prefs.budget && { label: 'Budget', value: formatRange(prefs.budget.min, prefs.budget.max, '–') },
    prefs.type && { label: 'Type', value: labelOf(TYPE_OPTIONS, prefs.type) },
    prefs.beds != null && { label: 'Bedrooms', value: bedsLabel(prefs.beds) },
  ];
  if (prefs.amenities?.length) {
    const names = prefs.amenities.map((v) => labelOf(AMENITY_OPTIONS, v));
    items.push({ label: 'Amenities', value: names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(', ') });
  }
  return { type: 'pref_summary', title: 'Preferences Saved', items: items.filter(Boolean) };
}

function nextStepAfter(step) {
  const index = ORDER.indexOf(step);
  return ORDER[index + 1] || null;
}

function respondNext(step, resolved) {
  const refining = prefs.refining;
  const next = refining ? null : nextStepAfter(step);
  if (next) return { blocks: [QUESTIONS[next]()], preferences: publicPrefs(), resolved };

  // All questions answered (or one refined) → summary + "analyzing", then the UI calls { action: 'search' }
  prefs.refining = false;
  save();
  return {
    blocks: [
      summaryBlock(),
      { type: 'text', text: "**Thanks! I have everything I need.** I'm now searching for properties that best match your preferences." },
      { type: 'analyzing', text: 'Analyzing', next: { action: 'search' } },
    ],
    preferences: publicPrefs(),
    resolved,
  };
}

/** Apply a structured answer (chip click, budget, amenities). */
function applyAnswer(step, value, note) {
  switch (step) {
    case 'intent':
      prefs.deal = value;
      break;
    case 'location':
      prefs.location = value;
      break;
    case 'budget':
      prefs.budget = { min: Number(value?.min) || 0, max: Number(value?.max) || 0 };
      break;
    case 'type':
      prefs.type = value;
      break;
    case 'beds':
      prefs.beds = Number(value);
      break;
    case 'amenities':
      prefs.amenities = Array.isArray(value) ? value : [];
      prefs.notes = note || '';
      break;
    default:
      break;
  }
  save();
}

/** Understand typed text for the current step (the AI does this in production). */
function interpret(step, message) {
  const text = message.trim();
  const lower = text.toLowerCase();

  switch (step) {
    case 'intent':
      if (/\brent/.test(lower)) return { value: 'rent', label: 'Rent a Property' };
      if (/\b(buy|purchase|own)/.test(lower)) return { value: 'buy', label: 'Buy a Property' };
      return null;
    case 'location': {
      const known = LOCATION_OPTIONS.find((o) => lower.includes(o.label.toLowerCase()));
      return known ? { value: known.value, label: known.label } : { value: text, label: text };
    }
    case 'budget': {
      const range = parseBudget(text);
      return range ? { value: range, label: formatRange(range.min, range.max), custom: true } : null;
    }
    case 'type': {
      const found = TYPE_OPTIONS.find((o) => lower.includes(o.label.toLowerCase().split(' ')[0]));
      return found ? { value: found.value, label: found.label } : null;
    }
    case 'beds': {
      if (/studio/.test(lower)) return { value: 0, label: 'Studio' };
      const n = parseInt(lower.match(/\d+/)?.[0], 10);
      if (Number.isNaN(n)) return null;
      const opt = BEDROOM_OPTIONS.find((o) => o.value === n);
      return { value: n, label: opt?.label || `${n} Bedrooms` };
    }
    case 'amenities': {
      const picked = AMENITY_OPTIONS.filter((o) => lower.includes(o.label.toLowerCase().split(' ')[0])).map((o) => o.value);
      return { value: picked, label: text, note: text };
    }
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ */
/* Ranking (the backend + AI do this for real)                         */
/* ------------------------------------------------------------------ */

const rentOf = (price) => Math.round((price * 0.0036) / 100) * 100;

function scoreProperty(p) {
  const rent = prefs.deal === 'rent';
  const price = rent ? rentOf(p.price) : p.price;
  const { min = 0, max = 0 } = prefs.budget || {};
  let score = 60;
  const reasons = [];

  if (max) {
    if (price <= max && price >= min) {
      score += 16;
      // closer to the middle of the range scores a little higher
      const mid = (min + max) / 2;
      score -= Math.round((Math.abs(price - mid) / Math.max(1, max - min)) * 6);
      reasons.push(price <= max * 0.92 ? 'fits your budget comfortably' : 'is right within your budget');
    } else if (price < min) {
      score += 12;
      reasons.push('comes in under your budget');
    } else {
      score -= Math.min(25, Math.round(((price - max) / max) * 100));
    }
  }

  if (prefs.beds != null) {
    const diff = Math.abs(p.beds - prefs.beds);
    score += diff === 0 ? 10 : diff === 1 ? 4 : -6;
    if (diff === 0) reasons.push(p.beds === 0 ? 'is the studio size you asked for' : `has the ${p.beds} bedrooms you want`);
  }

  if (prefs.type && prefs.type !== 'any') score += p.type === prefs.type ? 5 : -8;

  const wanted = prefs.amenities || [];
  if (wanted.length) {
    const hits = wanted.filter((a) => p.amenities.includes(a));
    score += Math.round((hits.length / wanted.length) * 8);
    if (hits.length) reasons.push(`includes ${hits.length === wanted.length ? 'all' : `${hits.length} of`} your must-have amenities`);
  }

  score += p.verified ? 1 : 0;
  score -= Math.round(Math.abs(p.area - 105) / 30); // mild size preference, breaks ties
  score = Math.max(55, Math.min(97, score));
  return { property: p, score, price, reasons };
}

function ranked() {
  // The same listing set is reused for every city in mock mode.
  return PROPERTIES.map(scoreProperty).sort((a, b) => b.score - a.score);
}

function toCard({ property: p, score, price, reasons }, index) {
  const city = prefs.location || 'Tel Aviv';
  const rent = prefs.deal === 'rent';
  const why = reasons.slice(0, 2).join(' and ') || `offers ${p.feature}`;
  const underBudget = prefs.budget?.max && price <= prefs.budget.max * 0.92;

  return {
    id: p.id,
    title: p.title,
    price,
    price_period: rent ? 'month' : null,
    location: `${city}, Israel`,
    beds: p.beds,
    baths: p.baths,
    area_m2: p.area,
    image: p.image,
    url: `#property-${p.id}`,
    match: score,
    best_match: index === 0,
    flag: underBudget ? { label: 'Under Budget', tone: 'success' } : p.verified ? { label: 'Verified', tone: 'success' } : null,
    reason: `${index === 0 ? 'Excellent match: it' : 'It'} ${why}, with ${p.feature}.`,
  };
}

function resultsPage(cursor, size) {
  const all = ranked();
  const items = all.slice(cursor, cursor + size).map((r, i) => toCard(r, cursor + i));
  const next = cursor + items.length;
  const remaining = all.length - next;
  return {
    items,
    total: all.length,
    more: remaining > 0 ? { label: `${String(remaining).padStart(2, '0')} More Properties`, action: 'show_more', cursor: next } : null,
  };
}

const REFINE_OPTIONS = [
  { value: 'location', label: 'Location' },
  { value: 'budget', label: 'Budget' },
  { value: 'type', label: 'Property Type' },
  { value: 'beds', label: 'Bedrooms' },
  { value: 'amenities', label: 'Amenities' },
];

const REPROMPT = {
  intent: 'Just so I can help properly — are you looking to **buy** or **rent**?',
  budget: 'Could you share a budget like **2M** or **between 2M and 2.5M**?',
  type: 'Which type suits you best — apartment, villa, penthouse, or any?',
  beds: 'How many bedrooms? For example **2** or **studio**.',
};

/* ------------------------------------------------------------------ */
/* Public API (same signatures as live.js)                             */
/* ------------------------------------------------------------------ */

export async function sendMessage(payload = {}) {
  const { action, step, value, note, message, reset } = payload;

  if (action === 'start') {
    if (reset) {
      prefs = {};
      save();
    }
    await sleep(250);
    return { blocks: [QUESTIONS.intent()], preferences: publicPrefs() };
  }

  if (action === 'search') {
    await sleep(1800);
    const page = resultsPage(0, FIRST_PAGE);
    const top = page.items;
    return {
      blocks: [
        {
          type: 'text',
          text: "**I've found some properties that match what you're looking for!** Here are your best matches, ranked based on your preferences.",
          caption: `I’ve found ${page.total} properties for you below, featuring the top ${top.length} matches based on your criteria.`,
        },
        { type: 'property_results', results_id: `r-${Date.now()}`, ...page },
        {
          type: 'suggestions',
          text: 'Would you like to explore one of these properties in depth, compare key specs side-by-side, or adjust criteria?',
          items: [
            { label: `Compare Top ${top.length} Properties`, action: 'compare', value: top.map((p) => p.id) },
            { label: 'Refine Search', action: 'refine' },
            { label: 'Show more Properties', action: 'show_more' },
          ],
        },
      ],
      preferences: publicPrefs(),
    };
  }

  if (action === 'show_more') {
    await latency(400, 700);
    const cursor = Number(payload.cursor) || FIRST_PAGE;
    return { blocks: [{ type: 'property_results', mode: 'append', results_id: payload.results_id, ...resultsPage(cursor, PAGE_SIZE) }] };
  }

  if (action === 'refine') {
    await latency();
    return {
      blocks: [
        { type: 'options', step: 'refine', text: 'Sure! What would you like to change?', label: 'Choose what to update', mode: 'single', layout: 'chips', options: REFINE_OPTIONS },
      ],
    };
  }

  if (action === 'compare') {
    await latency();
    const count = Array.isArray(value) ? value.length : 2;
    const which = count === 2 ? 'both properties' : `these ${count} properties`;
    return {
      blocks: [
        {
          type: 'text',
          text: `**I'm analyzing ${which} to help you understand which one better fits your requirements.** I'm comparing their pricing, location, size, features, and overall value to identify the key differences.`,
        },
        { type: 'analyzing', text: 'Analyzing', next: { action: 'compare_report', value } },
      ],
    };
  }

  if (action === 'compare_report') {
    await sleep(1800);
    const report = buildComparison(Array.isArray(value) ? value : [], {
      all: PROPERTIES,
      city: prefs.location || 'Tel Aviv',
      rent: prefs.deal === 'rent',
      matchOf: (p) => scoreProperty(p).score,
    });
    if (!report) return { blocks: [{ type: 'text', text: 'I need at least two properties to compare.' }] };
    lastComparison = report;
    return {
      blocks: [
        report,
        {
          type: 'suggestions',
          text: 'Would you like me to explain the financial differences, explore the location advantages, or help you decide which property better suits your needs?',
          items: [
            { label: 'Explain Financial Differences', action: 'explain', value: 'financial' },
            { label: 'Compare Locations', action: 'explain', value: 'location' },
            { label: 'Which Offers Better Value?', action: 'explain', value: 'value' },
          ],
        },
      ],
    };
  }

  if (action === 'explain') {
    await latency();
    return {
      blocks: [
        { type: 'text', text: explain(value, lastComparison) },
        {
          type: 'suggestions',
          items: [
            { label: 'Explain Financial Differences', action: 'explain', value: 'financial' },
            { label: 'Compare Locations', action: 'explain', value: 'location' },
            { label: 'Which Offers Better Value?', action: 'explain', value: 'value' },
            { label: 'Refine Search', action: 'refine' },
          ].filter((s) => s.value !== value),
        },
      ],
    };
  }

  await latency();

  // Refine: user picked which preference to change → ask that question again
  if (step === 'refine') {
    if (!QUESTIONS[value]) return { blocks: [{ type: 'text', text: "Sorry, I can't change that yet." }] };
    prefs.refining = true;
    save();
    return { blocks: [QUESTIONS[value]()] };
  }

  // Free text typed in the composer
  if (message != null) {
    if (!step) {
      return { blocks: [{ type: 'text', text: "Thanks! I've noted that. Use the options above, or type **start over** to begin again." }] };
    }
    const understood = interpret(step, message);
    if (!understood) {
      return { blocks: [{ type: 'text', text: REPROMPT[step] || "Sorry, I didn't quite catch that. Could you rephrase?" }] };
    }
    applyAnswer(step, understood.value, understood.note);
    return respondNext(step, { step, ...understood });
  }

  // Structured answer (chip / budget / amenities)
  if (step && ORDER.includes(step)) {
    applyAnswer(step, value, note);
    return respondNext(step);
  }

  return { blocks: [{ type: 'text', text: "Sorry, I didn't understand that request." }] };
}

export async function getPreferences() {
  await sleep(150);
  return { preferences: publicPrefs() };
}

export async function updatePreferences(patch) {
  await sleep(150);
  prefs = { ...prefs, ...patch };
  save();
  return { preferences: publicPrefs() };
}

export async function compare() {
  await sleep(300);
  return { blocks: [{ type: 'text', text: 'Comparison arrives in milestone M5.' }] };
}

export async function getAlerts() {
  await sleep(150);
  return { alerts: [], unread: 0 };
}

export async function markAlertsRead() {
  return { ok: true };
}
