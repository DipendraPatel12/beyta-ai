// Names of OUR tables inside the WordPress database. Every table we create there starts with
// wp_beyta_newone_ so it can never clash with WordPress or with other plugins' tables.
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '..', '.env'), quiet: true });

const wpPrefix = process.env.WP_TABLE_PREFIX || 'wp_';
const OUR_PREFIX = `${wpPrefix}beyta_newone_`;

/** table('user_preferences') -> 'wp_beyta_newone_user_preferences' */
const table = (name) => `${OUR_PREFIX}${name}`;

module.exports = { wpPrefix, OUR_PREFIX, table };
