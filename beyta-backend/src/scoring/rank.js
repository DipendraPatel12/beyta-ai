// Score a set of listings and put them in order: highest match first, then newest.
// Listings that fail a hard filter are returned separately and never shown as matches.
const { scoreListing } = require('./buy-scorer');

const time = (l) => (l.published_at ? new Date(l.published_at).getTime() : 0);

/**
 * @returns {{ ranked: object[], excluded: object[], scored: boolean }}
 *   ranked   [{ ...listing, score, rank, label }] best first. label is "Best Match" on the top one.
 *   scored   false when there was nothing to compare against (the order is then just newest first)
 */
function rankListings(listings, preferences, options = {}) {
  const results = listings.map((listing) => ({ listing, score: scoreListing(listing, preferences, options) }));

  const excluded = results.filter((r) => r.score.excluded).map((r) => ({ ...r.listing, score: r.score }));
  const kept = results.filter((r) => !r.score.excluded);
  const scored = kept.some((r) => r.score.scored);

  kept.sort(
    (a, b) =>
      (b.score.match ?? -1) - (a.score.match ?? -1) ||
      time(b.listing) - time(a.listing) ||
      Number(b.listing.listing_id) - Number(a.listing.listing_id),
  );

  const ranked = kept.map((r, i) => ({
    ...r.listing,
    score: r.score,
    rank: i + 1,
    label: i === 0 && r.score.scored ? 'Best Match' : null,
  }));

  return { ranked, excluded, scored };
}

module.exports = { rankListings };
