// Defaults used when a user has not set a value. They are NOT stored: a user who never touches
// the weights keeps getting the current defaults, even if we change them later.

// How much each criterion counts in the match %. Must add up to 100. (Proposal values from the
// architecture guide, section 1C. To be confirmed with the Beyta product owner.)
const DEFAULT_WEIGHTS = Object.freeze({ price: 30, location: 25, size: 15, bedrooms: 15, amenities: 15 });

// Alerts are opt-in: nothing is sent until the user turns them on.
const DEFAULT_ALERTS = Object.freeze({
  enabled: false,
  channels: ['in_app'],
  min_match: 80,
  frequency: 'instant',
  max_per_day: 5,
});

// Inferred (guessed) values count for less than what the user said. The scorer applies this.
const INFERRED_FACTOR = 0.5;

module.exports = { DEFAULT_WEIGHTS, DEFAULT_ALERTS, INFERRED_FACTOR };
