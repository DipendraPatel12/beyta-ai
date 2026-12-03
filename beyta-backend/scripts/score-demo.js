// Shows the scorer on your real listings.
//   npm run score:demo
//   npm run score:demo -- '{"locations":["Tel Aviv"],"budget_max":4000000,"bedrooms_min":2,"must_have":["elevator"]}'
const { listActive, locationCityMap } = require('../src/listings/reader');
const { rankListings } = require('../src/scoring');
const { effective } = require('../src/preferences/merge');
const { wpDb } = require('../src/config/db');

const sample = {
  locations: ['Bet Shemesh'], budget_max: 3_000_000, bedrooms_min: 3, area_sqm_min: 80, must_have: ['elevator'], nice_to_have: ['parking'],
};

(async () => {
  const buy = process.argv[2] ? JSON.parse(process.argv[2]) : sample;
  console.log('Preferences:', JSON.stringify(buy));
  const { buy_preferences, sources } = effective({ buy_preferences: buy });
  const [listings, locationCity] = await Promise.all([listActive({ limit: 50 }), locationCityMap()]);
  const { ranked, excluded } = rankListings(listings, buy_preferences, { sources, context: { locationCity } });

  console.log(`\n${ranked.length} ranked, ${excluded.length} dropped (of ${listings.length} live listings)\n`);
  for (const l of ranked.slice(0, 5)) {
    console.log(`#${l.rank}  ${String(l.score.match).padStart(3)}%  ${l.label ? '[Best Match] ' : ''}listing ${l.listing_id}  ${l.title}`);
    console.log(`      ${l.city || '?'} | ${l.price ? `₪${l.price.toLocaleString('en-US')}` : 'no price'} | ${l.bedrooms ?? '?'} bed | ${l.area_sqm ?? '?'} m²`);
    console.log(`      points: ${JSON.stringify(l.score.breakdown)}`);
    l.score.met.forEach((t) => console.log(`      + ${t}`));
    l.score.missed.forEach((t) => console.log(`      - ${t}`));
    l.score.notes.forEach((t) => console.log(`      ? ${t}`));
    console.log('');
  }
  const why = {};
  for (const e of excluded) for (const k of e.score.keys.excluded) why[k] = (why[k] || 0) + 1;
  console.log('Dropped because:', JSON.stringify(why));
})()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => wpDb.end());
