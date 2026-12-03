// The shared preferences store (feature 4). Everything that reads or changes a user's saved
// preferences goes through here: the Manage Preferences screen, the AI Master, the scorer and the
// alert job. The user id always comes from the caller's signed session, never from request data.
const { wpDbApp } = require('../config/db');
const { table } = require('../config/tables');
const { HttpError } = require('../utils/http-error');
const { ownedListingIds, knownLocations } = require('../listings/reader');
const { validatePreferencesPatch, BLOCKS } = require('./schemas');
const { applyPatch, effective } = require('./merge');

const PREFS = table('user_preferences');
const HISTORY = table('user_preferences_history');
const SOURCES = new Set(['screen', 'chat', 'system']);

/** JSON columns come back as objects from MySQL and as text from MariaDB. */
function parseJson(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  }
  return value;
}

function toRecord(userId, row) {
  const blocks = {
    buy_preferences: parseJson(row?.buy_preferences),
    sell_profile: parseJson(row?.sell_profile),
    alerts: parseJson(row?.alerts),
    inferred: parseJson(row?.inferred),
  };
  return {
    user_id: Number(userId),
    buy_preferences: blocks.buy_preferences || {},
    sell_profile: blocks.sell_profile || {},
    alerts: blocks.alerts || {},
    inferred: blocks.inferred || {},
    version: row ? Number(row.version) : 0,
    updated_at: row?.updated_at || null,
    effective: effective(blocks),
  };
}

function assertUserId(userId) {
  if (!Number.isInteger(userId) || userId <= 0) throw new HttpError(401, 'Not logged in', 'unauthenticated');
}

/** The saved preferences of one user (an empty record, version 0, if they have none yet). */
async function getPreferences(userId) {
  assertUserId(userId);
  const [rows] = await wpDbApp.query(`SELECT * FROM \`${PREFS}\` WHERE user_id = ?`, [userId]);
  return toRecord(userId, rows[0]);
}

/** Notes for the UI: things that were saved but look wrong. They never block saving. */
async function buildWarnings(patch) {
  const warnings = [];
  for (const block of ['buy_preferences', 'inferred']) {
    const locations = patch[block]?.locations;
    if (!Array.isArray(locations) || !locations.length) continue;
    const known = await knownLocations();
    for (const name of locations) {
      if (!known.has(name.trim().toLowerCase())) {
        warnings.push({ field: `${block}.locations`, message: `"${name}" does not match any current listing location` });
      }
    }
  }
  return warnings;
}

/** A seller can only attach listings they own. Same error whether it is missing or someone else's. */
async function assertOwnsListings(userId, ids) {
  if (!Array.isArray(ids) || !ids.length) return;
  const owned = new Set(await ownedListingIds(userId, ids));
  const foreign = ids.filter((id) => !owned.has(Number(id)));
  if (foreign.length) {
    throw new HttpError(403, 'You can only add your own listings', 'not_your_listing');
  }
}

/**
 * Change a user's preferences. Only the fields in `patchInput` change; the rest is kept.
 *   source  'screen' (Manage Preferences), 'chat' (the AI Master) or 'system'
 * Returns { preferences, changed, warnings }. Nothing is written (and the version does not move)
 * when the update changes nothing.
 */
async function updatePreferences(userId, patchInput, { source = 'screen' } = {}) {
  assertUserId(userId);
  if (!SOURCES.has(source)) throw new HttpError(500, `Unknown update source "${source}"`, 'internal');

  const { expected_version: expectedVersion, ...patch } = validatePreferencesPatch(patchInput);
  await assertOwnsListings(userId, patch.sell_profile?.listing_ids);

  // Make sure the row exists BEFORE the transaction (and committed). Creating it inside the
  // transaction makes simultaneous first saves deadlock each other.
  await wpDbApp.query(
    `INSERT IGNORE INTO \`${PREFS}\` (user_id, version, created_at, updated_at) VALUES (?, 0, UTC_TIMESTAMP(), UTC_TIMESTAMP())`,
    [userId],
  );

  // If the database still reports a deadlock, nothing was saved by that attempt, so trying again is safe.
  for (let attempt = 1; ; attempt += 1) {
    try {
      const outcome = await saveInTransaction(userId, patch, expectedVersion, source);
      if (outcome.unchanged) return { preferences: outcome.preferences, changed: false, warnings: [] };
      break;
    } catch (err) {
      if (err.code === 'ER_LOCK_DEADLOCK' && attempt < 3) continue;
      throw err;
    }
  }

  return { preferences: await getPreferences(userId), changed: true, warnings: await buildWarnings(patch) };
}

/** One attempt: lock the user's row, apply the patch, write the row and its history entry. */
async function saveInTransaction(userId, patch, expectedVersion, source) {
  const conn = await wpDbApp.getConnection();
  try {
    await conn.beginTransaction();

    // Lock the row so two saves at the same time are applied one after the other, not over each other.
    const [rows] = await conn.query(`SELECT * FROM \`${PREFS}\` WHERE user_id = ? FOR UPDATE`, [userId]);
    const row = rows[0];
    const currentVersion = Number(row.version);

    if (expectedVersion !== undefined && expectedVersion !== currentVersion) {
      throw new HttpError(409, 'Preferences were changed elsewhere. Reload and try again.', 'version_conflict', { current_version: currentVersion });
    }

    const current = {};
    for (const block of BLOCKS) current[block] = parseJson(row[block]);
    const { next, changes } = applyPatch(current, patch);

    if (!Object.keys(changes).length) {
      await conn.commit();
      return { unchanged: true, preferences: toRecord(userId, row) };
    }

    const version = currentVersion + 1;
    const json = (v) => (v === null ? null : JSON.stringify(v));
    await conn.query(
      `UPDATE \`${PREFS}\` SET buy_preferences = ?, sell_profile = ?, alerts = ?, inferred = ?,
              version = ?, updated_at = UTC_TIMESTAMP() WHERE user_id = ?`,
      [json(next.buy_preferences), json(next.sell_profile), json(next.alerts), json(next.inferred), version, userId],
    );
    await conn.query(
      `INSERT INTO \`${HISTORY}\` (user_id, version, source, changes, created_at) VALUES (?, ?, ?, ?, UTC_TIMESTAMP())`,
      [userId, version, source, JSON.stringify(changes)],
    );
    await conn.commit();
    return { unchanged: false };
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

/** Forget one whole block (buy_preferences, sell_profile, alerts or inferred). */
async function resetBlock(userId, block, options) {
  if (!BLOCKS.includes(block)) throw new HttpError(400, `Unknown block "${block}"`, 'invalid_input');
  return updatePreferences(userId, { [block]: null }, options);
}

/** Save things the AI guessed. They go in the "inferred" block and never overwrite what the user said. */
async function setInferred(userId, fields) {
  return updatePreferences(userId, { inferred: fields }, { source: 'chat' });
}

/** The most recent changes, newest first. */
async function getHistory(userId, limit = 20) {
  assertUserId(userId);
  const [rows] = await wpDbApp.query(
    `SELECT version, source, changes, created_at FROM \`${HISTORY}\` WHERE user_id = ? ORDER BY version DESC LIMIT ?`,
    [userId, Math.min(Math.max(Number(limit) || 20, 1), 100)],
  );
  return rows.map((r) => ({ version: Number(r.version), source: r.source, changes: parseJson(r.changes), created_at: r.created_at }));
}

module.exports = { getPreferences, updatePreferences, resetBlock, setInferred, getHistory };
