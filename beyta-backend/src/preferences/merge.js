// Pure functions: how an update changes a saved record, and what the scorer should actually use.
const { isDeepStrictEqual } = require('node:util');
const { DEFAULT_WEIGHTS, DEFAULT_ALERTS } = require('./defaults');
const { BLOCKS } = require('./schemas');

const isEmpty = (obj) => !obj || Object.keys(obj).length === 0;

/**
 * Apply a patch to the stored blocks.
 *   - a block set to null is reset
 *   - a field set to null is forgotten
 *   - any other value replaces the old one (arrays are replaced, not merged)
 * @returns {{ next: object, changes: object }}  changes = { block: { field: { from, to } } }
 */
function applyPatch(current, patch) {
  const next = {};
  const changes = {};

  for (const block of BLOCKS) {
    const before = current[block] || null;
    next[block] = before;
    if (!(block in patch)) continue;

    const incoming = patch[block];
    if (incoming === null) {
      if (before !== null) {
        changes[block] = { '*': { from: before, to: null } };
        next[block] = null;
      }
      continue;
    }

    const merged = { ...(before || {}) };
    const blockChanges = {};
    for (const [field, value] of Object.entries(incoming)) {
      const old = merged[field];
      if (value === null) {
        if (field in merged) {
          blockChanges[field] = { from: old, to: null };
          delete merged[field];
        }
      } else if (!isDeepStrictEqual(old, value)) {
        blockChanges[field] = { from: old === undefined ? null : old, to: value };
        merged[field] = value;
      }
    }
    if (Object.keys(blockChanges).length) {
      changes[block] = blockChanges;
      next[block] = isEmpty(merged) ? null : merged;
    }
  }
  return { next, changes };
}

/**
 * What the scorer and alerts should use: what the user said, filled in with what the system
 * guessed for anything the user left empty, then defaults for weights and alerts.
 * `sources` says where each buy value came from so the UI can ask the user to confirm guesses.
 */
function effective(blocks) {
  const explicit = blocks.buy_preferences || {};
  const inferred = blocks.inferred || {};
  const buy = {};
  const sources = {};
  for (const key of new Set([...Object.keys(inferred), ...Object.keys(explicit)])) {
    if (key in explicit) {
      buy[key] = explicit[key];
      sources[key] = 'explicit';
    } else {
      buy[key] = inferred[key];
      sources[key] = 'inferred';
    }
  }
  return {
    buy_preferences: { ...buy, weights: { ...DEFAULT_WEIGHTS, ...(buy.weights || {}) } },
    sources,
    sell_profile: blocks.sell_profile || {},
    alerts: { ...DEFAULT_ALERTS, ...(blocks.alerts || {}) },
  };
}

module.exports = { applyPatch, effective };
