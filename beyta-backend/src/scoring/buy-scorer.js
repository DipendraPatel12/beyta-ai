// The match percentage for a BUYER: one listing against one set of preferences.
// Pure code: no database, no network, no AI. The same inputs always give the same answer, so chat,
// comparison and alerts can never disagree. The AI only explains the result; it never calculates it.
//
//   Match % = sum( weight x score ) over the criteria the user actually cares about, scaled to 100.
//
// Criteria the user stated no preference for are left out and the remaining weights are scaled up, so
// a user who only gave a budget is scored on price alone instead of being marked down for the rest.
// With every criterion in play and weights adding up to 100 this is exactly the guide's formula.
const { DEFAULT_WEIGHTS, INFERRED_FACTOR } = require('../preferences/defaults');
const { criteria } = require('./criteria');
const { hardFilters } = require('./filters');

const ORDER = ['price', 'location', 'bedrooms', 'size', 'amenities'];

// Which saved preference fields feed each criterion (to tell what the user said from what was guessed).
const FIELDS = {
  price: ['budget_min', 'budget_max'],
  location: ['locations'],
  bedrooms: ['bedrooms_min'],
  size: ['area_sqm_min', 'area_sqm_max'],
  amenities: ['must_have', 'nice_to_have'],
};

/** What the user said counts fully; a criterion built only from guesses counts INFERRED_FACTOR. */
function sourceFactor(key, sources) {
  if (!sources) return 1;
  const used = FIELDS[key].filter((f) => f in sources);
  if (!used.length) return 1;
  return used.some((f) => sources[f] === 'explicit') ? 1 : INFERRED_FACTOR;
}

/**
 * Combine criterion scores into points. Exported on its own so the arithmetic can be tested directly.
 * @param {{ key: string, weight: number, factor?: number, score: number }[]} parts
 * @returns {{ total: number|null, points: Record<string, number> }}
 */
function aggregate(parts) {
  const base = parts.reduce((sum, p) => sum + p.weight * (p.factor ?? 1), 0);
  if (base <= 0) return { total: null, points: {} };
  const points = {};
  let total = 0;
  for (const p of parts) {
    const pts = (100 * p.weight * (p.factor ?? 1) * p.score) / base;
    points[p.key] = pts;
    total += pts;
  }
  return { total, points };
}

const round1 = (n) => Math.round(n * 10) / 10;

/**
 * @param {object} listing      a row from the listings reader
 * @param {object} preferences  effective.buy_preferences from the preferences service
 * @param {object} [options]
 *   sources  effective.sources  (which values were said vs guessed)
 *   context  { locationCity }   to tell which city a preferred place is in
 */
function scoreListing(listing, preferences, { sources, context } = {}) {
  const prefs = preferences || {};
  const base = { listing_id: listing.listing_id, scored: true };

  const fails = hardFilters(listing, prefs, context);
  if (fails.length) {
    return {
      ...base,
      excluded: true,
      match: 0,
      breakdown: {},
      met: [],
      missed: [],
      notes: [],
      excluded_because: fails.map((f) => f.text),
      keys: { met: [], missed: [], excluded: fails.map((f) => f.key) },
    };
  }

  const weights = { ...DEFAULT_WEIGHTS, ...(prefs.weights || {}) };
  const parts = [];
  const met = [];
  const missed = [];
  const notes = [];

  for (const key of ORDER) {
    const result = criteria[key](listing, prefs, context);
    if (!result) continue; // no preference: not scored
    if (result.unknown) {
      notes.push(...result.notes);
      continue; // no data on the listing: not scored, and we say so
    }
    parts.push({ key, weight: weights[key], factor: sourceFactor(key, sources), score: result.score });
    met.push(...result.met);
    missed.push(...result.missed);
  }

  const { total, points } = aggregate(parts);
  if (total === null) {
    // Nothing to compare against (no preferences, or no data for any of them)
    return {
      ...base,
      scored: false,
      excluded: false,
      match: null,
      breakdown: {},
      met: [],
      missed: [],
      notes: notes.map((n) => n.text),
      excluded_because: [],
      keys: { met: [], missed: [], excluded: [] },
    };
  }

  return {
    ...base,
    excluded: false,
    match: Math.min(100, Math.max(0, Math.round(total))),
    breakdown: Object.fromEntries(Object.entries(points).map(([k, v]) => [k, round1(v)])),
    met: met.map((m) => m.text),
    missed: missed.map((m) => m.text),
    notes: notes.map((n) => n.text),
    excluded_because: [],
    keys: { met: met.map((m) => m.key), missed: missed.map((m) => m.key), excluded: [] },
  };
}

module.exports = { scoreListing, aggregate, sourceFactor, ORDER };
