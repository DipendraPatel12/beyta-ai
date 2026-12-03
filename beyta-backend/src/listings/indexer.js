// Builds wp_beyta_newone_listings_index from the WordPress tables.
// Reads with the read-only connection; writes with the write connection.
// Never deletes rows (the write account has no DELETE): listings that are no
// longer live are marked is_active = 0.
const { wpDb, wpDbWrite, wpTable } = require('../config/db');
const cfg = require('./config');
const { transformListing } = require('./transform');

const BATCH = 200;
const COLUMNS = [
  'listing_id', 'url', 'slug', 'title', 'listing_type', 'status', 'is_active',
  'property_type_id', 'property_type', 'city_id', 'city', 'neighborhood', 'address',
  'lat', 'lng', 'price', 'currency', 'bedrooms', 'bathrooms', 'balconies', 'parking',
  'storage', 'area_sqm', 'lot_size_sqm', 'outdoor_size_sqm', 'floor_number', 'year_built',
  'property_condition', 'furnished', 'amenities', 'thumbnail_url', 'owner_user_id',
  'published_at', 'updated_at',
];

// Only these meta keys are ever read. Contact fields are not in this list.
const READ_META_KEYS = [
  ...Object.values(cfg.meta),
  ...Object.values(cfg.yesNoAmenities),
  cfg.poolMeta,
];

/** The table is created by the migration (npm run db:migrate:wp). Fail early with a clear message if it is missing. */
async function assertTable() {
  const [rows] = await wpDbWrite.query('SHOW TABLES LIKE ?', [cfg.indexTable]);
  if (!rows.length) throw new Error(`Table ${cfg.indexTable} not found. Run: npm run db:migrate:wp`);
}

async function fetchPosts(ids) {
  const where = ids
    ? `post_type = ? AND ID IN (?)`
    : `post_type = ? AND post_status IN (?)`;
  const params = ids ? [cfg.postType, ids] : [cfg.postType, cfg.liveStatuses];
  const [rows] = await wpDb.query(
    `SELECT ID, post_title, post_name, post_author, post_status, post_date_gmt, post_modified_gmt
       FROM ${wpTable('posts')} WHERE ${where} ORDER BY ID`,
    params,
  );
  return rows;
}

async function fetchMeta(ids) {
  const [rows] = await wpDb.query(
    `SELECT post_id, meta_key, meta_value FROM ${wpTable('postmeta')}
      WHERE post_id IN (?) AND meta_key IN (?)`,
    [ids, READ_META_KEYS],
  );
  const byPost = new Map();
  for (const r of rows) {
    if (!byPost.has(r.post_id)) byPost.set(r.post_id, {});
    byPost.get(r.post_id)[r.meta_key] = r.meta_value;
  }
  return byPost;
}

async function fetchTerms(ids) {
  const [rows] = await wpDb.query(
    `SELECT tr.object_id AS post_id, tt.taxonomy, t.term_id, t.name
       FROM ${wpTable('term_relationships')} tr
       JOIN ${wpTable('term_taxonomy')} tt ON tt.term_taxonomy_id = tr.term_taxonomy_id
       JOIN ${wpTable('terms')} t ON t.term_id = tt.term_id
      WHERE tr.object_id IN (?) AND tt.taxonomy IN (?)
      ORDER BY t.term_id`,
    [ids, Object.values(cfg.taxonomies)],
  );
  const byPost = new Map();
  for (const r of rows) {
    const key = Object.keys(cfg.taxonomies).find((k) => cfg.taxonomies[k] === r.taxonomy);
    if (!byPost.has(r.post_id)) byPost.set(r.post_id, {});
    const terms = byPost.get(r.post_id);
    if (!terms[key]) terms[key] = { id: r.term_id, name: r.name }; // first term wins
  }
  return byPost;
}

async function fetchThumbnails(metaByPost) {
  const attachmentIds = [...new Set(
    [...metaByPost.values()].map((m) => m[cfg.meta.thumbnail]).filter(Boolean).map(Number),
  )];
  const files = new Map();
  if (!attachmentIds.length) return files;
  const [rows] = await wpDb.query(
    `SELECT post_id, meta_value FROM ${wpTable('postmeta')}
      WHERE meta_key = '_wp_attached_file' AND post_id IN (?)`,
    [attachmentIds],
  );
  for (const r of rows) files.set(r.post_id, r.meta_value);
  return files;
}

async function upsertRows(rows) {
  if (!rows.length) return;
  const placeholders = rows.map(() => `(${COLUMNS.map(() => '?').join(',')}, UTC_TIMESTAMP())`).join(',');
  const values = rows.flatMap((row) => COLUMNS.map((c) => row[c]));
  const updates = [...COLUMNS.slice(1), 'indexed_at'].map((c) => `${c} = VALUES(${c})`).join(', ');
  await wpDbWrite.query(
    `INSERT INTO \`${cfg.indexTable}\` (${COLUMNS.join(',')}, indexed_at) VALUES ${placeholders}
     ON DUPLICATE KEY UPDATE ${updates}`,
    values,
  );
}

async function markInactive(ids) {
  if (!ids.length) return 0;
  const [res] = await wpDbWrite.query(
    `UPDATE \`${cfg.indexTable}\` SET is_active = 0, indexed_at = UTC_TIMESTAMP()
      WHERE listing_id IN (?) AND is_active = 1`,
    [ids],
  );
  return res.affectedRows;
}

/**
 * Index live listings.
 *  - no arguments: full rebuild (every live listing; others are marked inactive)
 *  - { ids: [...] }: only those listings (used by the WordPress save hook later)
 */
async function indexListings({ ids } = {}) {
  await assertTable();
  const wanted = ids && ids.length ? ids.map(Number) : null;

  const posts = await fetchPosts(wanted);
  let indexed = 0;
  for (let i = 0; i < posts.length; i += BATCH) {
    const chunk = posts.slice(i, i + BATCH);
    const chunkIds = chunk.map((p) => p.ID);
    const [meta, terms] = await Promise.all([fetchMeta(chunkIds), fetchTerms(chunkIds)]);
    const thumbs = await fetchThumbnails(meta);
    const rows = chunk.map((post) => {
      const m = meta.get(post.ID) || {};
      return transformListing({
        post,
        meta: m,
        terms: terms.get(post.ID) || {},
        thumbnailFile: thumbs.get(Number(m[cfg.meta.thumbnail])),
      });
    });
    await upsertRows(rows);
    indexed += rows.length;
  }

  // Anything we were asked about (or any row, on a full rebuild) that is no longer live
  let deactivated = 0;
  if (wanted) {
    const liveIds = new Set(posts.map((p) => Number(p.ID)));
    deactivated = await markInactive(wanted.filter((id) => !liveIds.has(id)));
  } else {
    const liveIds = posts.map((p) => Number(p.ID));
    const [res] = await wpDbWrite.query(
      liveIds.length
        ? `UPDATE \`${cfg.indexTable}\` SET is_active = 0, indexed_at = UTC_TIMESTAMP()
            WHERE is_active = 1 AND listing_id NOT IN (?)`
        : `UPDATE \`${cfg.indexTable}\` SET is_active = 0, indexed_at = UTC_TIMESTAMP() WHERE is_active = 1`,
      liveIds.length ? [liveIds] : [],
    );
    deactivated = res.affectedRows;
  }

  return { indexed, deactivated };
}

module.exports = { indexListings, assertTable, READ_META_KEYS };
