// Run: node scripts/check-wp-db.js  — proves the read-only WordPress connection works.
const { wpDb, wpTable } = require('../src/config/db');

(async () => {
  const [rows] = await wpDb.query(
    `SELECT post_status, COUNT(*) AS n FROM ${wpTable('posts')} WHERE post_type = 'property' GROUP BY post_status`,
  );
  console.log('Properties by status:', rows);
  try {
    await wpDb.query(`SELECT COUNT(*) FROM ${wpTable('users')}`);
    console.log('WARNING: wp_users is readable (it should not be)');
  } catch (e) {
    console.log('wp_users blocked, as intended:', e.code);
  }
  await wpDb.end();
})().catch((e) => {
  console.error('Connection failed:', e.message);
  process.exit(1);
});
