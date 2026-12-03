<?php
/**
 * Plugin Name:       Beyta AI Assistant
 * Description:       AI property assistant chat widget for Beyta — personalized discovery, smart comparison and saved preferences.
 * Version:           1.0.0
 * Requires at least: 6.5
 * Requires PHP:      7.4
 * Author:            Beyta
 * License:           GPL-2.0-or-later
 * Text Domain:       beyta-ai-assistant
 */

defined( 'ABSPATH' ) || exit;

define( 'BEYTA_AI_VERSION', '1.0.0' );
define( 'BEYTA_AI_FILE', __FILE__ );
define( 'BEYTA_AI_URL', plugin_dir_url( __FILE__ ) );
define( 'BEYTA_AI_PATH', plugin_dir_path( __FILE__ ) );

require_once BEYTA_AI_PATH . 'includes/options.php';
require_once BEYTA_AI_PATH . 'includes/backend-proxy.php';
require_once BEYTA_AI_PATH . 'includes/listing-sync.php';
require_once BEYTA_AI_PATH . 'includes/frontend.php';

if ( is_admin() ) {
	require_once BEYTA_AI_PATH . 'includes/settings-page.php';
}

/** Default settings on first activation. */
register_activation_hook(
	__FILE__,
	function () {
		if ( false === get_option( BEYTA_AI_OPTION ) ) {
			add_option( BEYTA_AI_OPTION, beyta_ai_defaults() );
		}
	}
);

/** "Settings" link on the Plugins screen. */
add_filter(
	'plugin_action_links_' . plugin_basename( __FILE__ ),
	function ( $links ) {
		$url = admin_url( 'options-general.php?page=beyta-ai-assistant' );
		array_unshift( $links, '<a href="' . esc_url( $url ) . '">' . esc_html__( 'Settings', 'beyta-ai-assistant' ) . '</a>' );
		return $links;
	}
);
