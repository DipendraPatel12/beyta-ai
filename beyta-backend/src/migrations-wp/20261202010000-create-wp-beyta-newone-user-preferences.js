'use strict';

// Shared user preferences (feature 4 of the proposal): one saved record per user that the chat,
// the comparison and the alerts all read, plus an append-only history of changes.
//
// "explicit" values are what the user said or set on the Manage Preferences screen.
// "inferred" values are what the system guessed; they carry less weight and must be confirmed.

const { table } = require('../config/tables');

const PREFS = table('user_preferences');
const HISTORY = table('user_preferences_history');

module.exports = {
  async up(queryInterface, Sequelize) {
    const { BIGINT, INTEGER, STRING, DATE, JSON: JSONTYPE } = Sequelize;
    const existing = (await queryInterface.showAllTables()).map((t) => (typeof t === 'string' ? t : t.tableName));

    if (!existing.includes(PREFS)) {
      await queryInterface.createTable(
        PREFS,
        {
          user_id: { type: BIGINT.UNSIGNED, primaryKey: true, allowNull: false }, // WordPress user id
          buy_preferences: { type: JSONTYPE },
          sell_profile: { type: JSONTYPE },
          alerts: { type: JSONTYPE },
          inferred: { type: JSONTYPE }, // same shape as buy_preferences, guessed by the system
          version: { type: INTEGER.UNSIGNED, allowNull: false, defaultValue: 1 },
          created_at: { type: DATE, allowNull: false },
          updated_at: { type: DATE, allowNull: false },
        },
        { charset: 'utf8mb4', collate: 'utf8mb4_unicode_ci' },
      );
    }

    if (!existing.includes(HISTORY)) {
      await queryInterface.createTable(
        HISTORY,
        {
          id: { type: BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true, allowNull: false },
          user_id: { type: BIGINT.UNSIGNED, allowNull: false },
          version: { type: INTEGER.UNSIGNED, allowNull: false },
          source: { type: STRING(20), allowNull: false }, // screen | chat | system
          changes: { type: JSONTYPE, allowNull: false }, // { block: { field: { from, to } } }
          created_at: { type: DATE, allowNull: false },
        },
        { charset: 'utf8mb4', collate: 'utf8mb4_unicode_ci' },
      );
      await queryInterface.addIndex(HISTORY, ['user_id', 'version'], { name: 'idx_user_version' });
    }
  },

  // The write account has no DROP privilege, so rolling back needs an admin account.
  async down(queryInterface) {
    await queryInterface.dropTable(HISTORY);
    await queryInterface.dropTable(PREFS);
  },
};
