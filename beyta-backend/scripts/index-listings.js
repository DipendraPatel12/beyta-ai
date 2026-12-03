// Usage:
//   node scripts/index-listings.js            full rebuild of every live listing
//   node scripts/index-listings.js --id 40865 one listing (use several --id flags for more)
const { indexListings } = require('../src/listings/indexer');
const { wpDb, wpDbWrite } = require('../src/config/db');

const args = process.argv.slice(2);
const ids = [];
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--id' && args[i + 1]) ids.push(Number(args[(i += 1)]));
}

(async () => {
  const started = Date.now();
  const result = await indexListings(ids.length ? { ids } : {});
  console.log(`Indexed ${result.indexed} listing(s), deactivated ${result.deactivated}, in ${Date.now() - started} ms`);
})()
  .catch((err) => {
    console.error('Indexing failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => Promise.all([wpDb.end(), wpDbWrite.end()]));
