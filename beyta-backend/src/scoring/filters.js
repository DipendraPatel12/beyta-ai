// Hard filters: things that make a listing a wrong answer, however good the rest looks.
// A listing that fails any of them is dropped (score 0, "excluded") with the reason.
// The same rules are applied in SQL where possible, so the candidate set stays small.
const cfg = require('./config');
const { label, capital, money, plural } = require('./text');
const { locationInfo } = require('./location');

const has = (v) => v !== undefined && v !== null;

/** @returns {{ key: string, text: string }[]} empty when the listing passes every filter */
function hardFilters(listing, prefs, context = {}) {
  const fails = [];
  const fail = (key, text) => fails.push({ key, text });

  // Buy / rent. An unknown type on the listing is not held against it.
  if (has(prefs.listing_type) && has(listing.listing_type) && listing.listing_type !== prefs.listing_type) {
    fail('wrong_listing_type', `This is a ${listing.listing_type} listing, you are looking for ${prefs.listing_type}`);
  }

  // Property type (apartment, villa, ...)
  const types = (prefs.property_types || []).map((t) => String(t).toLowerCase());
  if (types.length && listing.property_type && !types.includes(String(listing.property_type).toLowerCase())) {
    fail('wrong_property_type', `It is a ${String(listing.property_type).toLowerCase()}, not one of the types you chose`);
  }

  // City: only when we can tell which city the preferred places are in
  const loc = locationInfo(listing, prefs, context);
  if (loc.wrongCity) fail('wrong_city', `It is in ${listing.city}, outside the areas you chose`);

  // Price far above the budget
  if (has(prefs.budget_max) && has(listing.price)) {
    const cap = prefs.budget_max * (1 + cfg.price.overBudgetLimit);
    if (listing.price > cap) {
      fail('over_budget', `${money(listing.price)} is well above your maximum budget of ${money(prefs.budget_max)}`);
    }
  }

  // Bedrooms: one short is a soft miss (scored 0.5); two or more short, or any short when not allowed, is dropped
  if (has(prefs.bedrooms_min) && has(listing.bedrooms)) {
    const short = prefs.bedrooms_min - listing.bedrooms;
    if (short >= 2 || (short === 1 && !cfg.bedrooms.oneShortAllowed)) {
      fail('too_few_bedrooms', `${plural(listing.bedrooms, 'bedroom', 'bedrooms')}, you asked for at least ${prefs.bedrooms_min}`);
    }
  }

  // A must-have amenity the listing clearly does not have. "Not listed" is not the same as "no".
  for (const key of prefs.must_have || []) {
    if (listing.amenities && listing.amenities[key] === false) {
      fail('missing_must_have', `No ${label(key).replace(/^an? /, '')}, which you marked as a must-have`);
    }
  }

  return fails.map((f) => ({ ...f, text: capital(f.text) }));
}

module.exports = { hardFilters };
