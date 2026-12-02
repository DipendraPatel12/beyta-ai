// Every number the scorer uses lives here. The values are PROPOSALS from the architecture guide (section 1C)
// and need to be confirmed with the Beyta product owner. Change them here, nowhere else.
//
// The weights themselves (price 30, location 25, ...) are per-user preferences with defaults in
// src/preferences/defaults.js, because a user can say "location matters most".
module.exports = {
  price: {
    overBudgetLimit: 0.15, // price this far above budget_max is dropped; the score reaches 0 there
    upperHalfFloor: 0.9, // inside the band, the upper half slides from 1.0 down to this at budget_max
    belowBand: 0.9, // cheaper than budget_min: still good, but not "inside the band"
  },
  location: {
    sameCity: 0.3, // right city, not one of the preferred areas
  },
  bedrooms: {
    oneShort: 0.5, // one bedroom fewer than asked. Two or more fewer drops the listing.
    oneShortAllowed: true,
  },
  size: {
    drift: 0.25, // area this far (as a share of the limit) outside the range scores 0
  },
  amenities: {
    mustHaveMultiplier: 2, // must-haves count double in the share
  },
  currencySymbol: '₪',
};
