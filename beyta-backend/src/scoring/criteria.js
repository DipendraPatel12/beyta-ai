// The five scoring criteria. Each takes one listing and the user's preferences and returns:
//   null                                 the user stated no preference for this, so it is not scored
//   { unknown: true, notes: [...] }      the preference exists but the listing has no data for it
//   { score: 0..1, met: [...], missed: [...] }
// "met" and "missed" items are { key, text }, built only from real values (see text.js).
const cfg = require('./config');
const { label, capital, money, percent, plural, sqm } = require('./text');
const { locationInfo } = require('./location');

const has = (v) => v !== undefined && v !== null;
const clamp01 = (n) => Math.max(0, Math.min(1, n));
const item = (key, text) => ({ key, text });

/* ---------- price ---------- */
function price(listing, prefs) {
  const lo = has(prefs.budget_min) ? prefs.budget_min : null;
  const hi = has(prefs.budget_max) ? prefs.budget_max : null;
  if (lo === null && hi === null) return null;
  if (!has(listing.price)) {
    return { unknown: true, notes: [item('price_unknown', 'The price is not listed, so price was not scored')] };
  }
  const p = listing.price;
  const { upperHalfFloor, belowBand, overBudgetLimit } = cfg.price;

  if (hi !== null && p > hi) {
    // Above budget: slides from the floor at budget_max down to 0 at budget_max + 15%
    const over = (p - hi) / (hi * overBudgetLimit);
    return {
      score: clamp01(upperHalfFloor * (1 - over)),
      met: [],
      missed: [item('over_budget', `${money(p)} is ${percent((p - hi) / hi)} above your maximum budget of ${money(hi)}`)],
    };
  }
  if (lo !== null && p < lo) {
    return { score: belowBand, met: [item('below_budget_range', `${money(p)} is below your usual range, within your maximum`)], missed: [] };
  }
  // Inside the band: 1.0 in the lower half, sliding to the floor at the top of the band
  let score = 1;
  if (hi !== null) {
    const mid = ((lo ?? 0) + hi) / 2;
    if (p > mid && hi > mid) score = 1 - (1 - upperHalfFloor) * ((p - mid) / (hi - mid));
  }
  return { score: clamp01(score), met: [item('budget_fit', `Within your budget at ${money(p)}`)], missed: [] };
}

/* ---------- location ---------- */
function location(listing, prefs, context) {
  const info = locationInfo(listing, prefs, context);
  if (!info.applicable) return null;
  if (!info.known) return { unknown: true, notes: [item('location_unknown', 'The location is not listed, so location was not scored')] };

  const where = listing.neighborhood || listing.city;
  // Name the place the USER chose (e.g. their city), not a finer place they never mentioned
  if (info.exact) return { score: 1, met: [item('location_fit', `In ${info.matched}, one of your preferred areas`)], missed: [] };
  return {
    score: cfg.location.sameCity,
    met: [],
    missed: [item('location_nearby', `In ${where}, not one of your preferred areas`)],
  };
}

/* ---------- bedrooms ---------- */
function bedrooms(listing, prefs) {
  if (!has(prefs.bedrooms_min)) return null;
  if (!has(listing.bedrooms)) {
    return { unknown: true, notes: [item('bedrooms_unknown', 'The number of bedrooms is not listed, so bedrooms was not scored')] };
  }
  const want = prefs.bedrooms_min;
  const have = listing.bedrooms;
  if (have >= want) {
    const text = have === want ? `${plural(have, 'bedroom', 'bedrooms')}, as requested` : `${plural(have, 'bedroom', 'bedrooms')}, more than the ${want} you asked for`;
    return { score: 1, met: [item('bedrooms_fit', text)], missed: [] };
  }
  return {
    score: cfg.bedrooms.oneShort,
    met: [],
    missed: [item('bedrooms_short', `${plural(have, 'bedroom', 'bedrooms')}, one fewer than the ${want} you asked for`)],
  };
}

/* ---------- size ---------- */
function size(listing, prefs) {
  const lo = has(prefs.area_sqm_min) ? prefs.area_sqm_min : null;
  const hi = has(prefs.area_sqm_max) ? prefs.area_sqm_max : null;
  if (lo === null && hi === null) return null;
  if (!has(listing.area_sqm)) {
    return { unknown: true, notes: [item('size_unknown', 'The size is not listed, so size was not scored')] };
  }
  const a = listing.area_sqm;
  const { drift } = cfg.size;

  if (lo !== null && a < lo) {
    const off = (lo - a) / lo;
    return { score: clamp01(1 - off / drift), met: [], missed: [item('size_small', `${sqm(a)} is ${percent(off)} smaller than your minimum of ${sqm(lo)}`)] };
  }
  if (hi !== null && a > hi) {
    const off = (a - hi) / hi;
    return { score: clamp01(1 - off / drift), met: [], missed: [item('size_large', `${sqm(a)} is ${percent(off)} larger than your maximum of ${sqm(hi)}`)] };
  }
  return { score: 1, met: [item('size_fit', `${sqm(a)}, inside your size range`)], missed: [] };
}

/* ---------- amenities ---------- */
function amenities(listing, prefs) {
  const must = prefs.must_have || [];
  const nice = prefs.nice_to_have || [];
  if (!must.length && !nice.length) return null;

  const flags = listing.amenities || {};
  const m = cfg.amenities.mustHaveMultiplier;
  let earned = 0;
  let possible = 0;
  const met = [];
  const missed = [];

  const check = (key, isMust) => {
    const weight = isMust ? m : 1;
    possible += weight;
    if (flags[key] === true) {
      earned += weight;
      met.push(item(`has_${key}`, `Has ${label(key)}`));
    } else if (flags[key] === false) {
      missed.push(item(`no_${key}`, `No ${label(key).replace(/^an? /, '')}`));
    } else {
      // Not listed: we cannot say it is there, so it does not count as present
      missed.push(item(`unlisted_${key}`, `${capital(label(key))} not listed`));
    }
  };
  must.forEach((k) => check(k, true));
  nice.forEach((k) => check(k, false));

  return { score: possible ? earned / possible : 0, met, missed };
}

module.exports = { criteria: { price, location, bedrooms, size, amenities } };
