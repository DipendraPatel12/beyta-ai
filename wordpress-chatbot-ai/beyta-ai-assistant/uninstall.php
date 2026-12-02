<?php
/**
 * Runs when the plugin is deleted from wp-admin: removes its settings.
 * (Chat history lives in the visitor's browser / the Express backend, not in WordPress.)
 */

defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

delete_option( 'beyta_ai_settings' );
