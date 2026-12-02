<?php
/**
 * Front end: loads the widget, prints window.BeytaAI, and the [beyta_ai_button] shortcode.
 */

defined( 'ABSPATH' ) || exit;

/** Should the widget load on the current request? */
function beyta_ai_should_load() {
	if ( is_admin() || wp_doing_ajax() || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) || is_feed() ) {
		return false;
	}
	$enabled = (bool) beyta_ai_setting( 'enabled' );

	$hide_on = array_filter( array_map( 'absint', explode( ',', (string) beyta_ai_setting( 'hide_on' ) ) ) );
	if ( $enabled && $hide_on && is_singular() && in_array( get_queried_object_id(), $hide_on, true ) ) {
		$enabled = false;
	}

	/** Filter: final say on loading the widget (e.g. hide for some roles). */
	$enabled = (bool) apply_filters( 'beyta_ai_enabled', $enabled );

	// Shown to everyone. Guests are asked to log in when they type or click inside the chat (see assets/js/main.js).
	return $enabled;
}

/** URL of the page the visitor is on now. */
function beyta_ai_current_url() {
	$host = isset( $_SERVER['HTTP_HOST'] ) ? sanitize_text_field( wp_unslash( $_SERVER['HTTP_HOST'] ) ) : '';
	$path = isset( $_SERVER['REQUEST_URI'] ) ? esc_url_raw( wp_unslash( $_SERVER['REQUEST_URI'] ) ) : '/';
	return ( is_ssl() ? 'https://' : 'http://' ) . $host . $path;
}

/**
 * Beyta's own "Login or Register" page (slug: login-or-register).
 * Falls back to the standard wp-login.php if that page does not exist or is not published.
 */
function beyta_ai_auth_page_url() {
	$page = get_page_by_path( 'login-or-register' );
	if ( $page && 'publish' === $page->post_status ) {
		return add_query_arg( 'redirect_to', rawurlencode( beyta_ai_current_url() ), get_permalink( $page ) );
	}
	return '';
}

/** Where the "Log in" button goes. Filter 'beyta_ai_login_url' to point somewhere else. */
function beyta_ai_login_url() {
	$here = beyta_ai_current_url();
	$url  = beyta_ai_auth_page_url();
	return (string) apply_filters( 'beyta_ai_login_url', $url ? $url : wp_login_url( $here ), $here );
}

/** Where "Create account" goes: the same Login or Register page (it has a register tab). Empty = button hidden. */
function beyta_ai_register_url() {
	$url = beyta_ai_auth_page_url();
	if ( ! $url && get_option( 'users_can_register' ) ) {
		$url = wp_registration_url();
	}
	return (string) apply_filters( 'beyta_ai_register_url', $url );
}

/** The config object the widget reads (see assets/js/config.js). */
function beyta_ai_frontend_config() {
	$s = beyta_ai_settings();

	$strings = array();
	if ( $s['title'] ) {
		$strings['title']     = $s['title'];
		$strings['pillBrand'] = $s['title'];
		$strings['brand']     = $s['title'];
	}
	if ( $s['subtitle'] ) {
		$strings['subtitle'] = $s['subtitle'];
	}
	if ( $s['pill_text'] ) {
		$strings['pillLead'] = $s['pill_text'];
	}

	$theme = array();
	if ( $s['color_primary'] ) {
		$theme['--beyta-primary'] = $s['color_primary'];
	}
	if ( $s['color_navy'] ) {
		$theme['--beyta-navy'] = $s['color_navy'];
	}

	$config = array(
		'mode'      => $s['mode'],
		'apiBase'   => $s['api_base'],
		'tokenUrl'  => rest_url( 'beyta-ai/v1/token' ),
		'nonce'     => wp_create_nonce( 'wp_rest' ),
		'loggedIn'    => is_user_logged_in(),
		'loginUrl'    => beyta_ai_login_url(),
		'registerUrl' => beyta_ai_register_url(),
		'assetsUrl' => BEYTA_AI_URL . 'assets/',
		'version'   => BEYTA_AI_VERSION,
		'loadFont'  => (bool) $s['load_font'],
		'maps'      => (bool) $s['maps'],
		'strings'   => (object) $strings,
		'theme'     => (object) $theme,
	);

	/** Filter: change anything the widget receives. */
	return apply_filters( 'beyta_ai_config', $config );
}

add_action(
	'wp_enqueue_scripts',
	function () {
		if ( ! beyta_ai_should_load() ) {
			return;
		}
		wp_enqueue_script_module( 'beyta-ai-assistant', BEYTA_AI_URL . 'assets/js/main.js', array(), BEYTA_AI_VERSION );
	}
);

/** Config must exist before the module runs; modules are deferred, so the footer is fine. */
add_action(
	'wp_footer',
	function () {
		if ( ! beyta_ai_should_load() ) {
			return;
		}
		printf(
			"<script id=\"beyta-ai-config\">window.BeytaAI = %s;</script>\n",
			wp_json_encode( beyta_ai_frontend_config(), JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP )
		);
	},
	1
);

/**
 * [beyta_ai_button text="Ask Beyta AI" view="full"]
 * A button anywhere in a page/Elementor widget that opens the assistant.
 * view="full" opens the full-page view (desktop), default is the popup.
 */
add_shortcode(
	'beyta_ai_button',
	function ( $atts ) {
		$atts = shortcode_atts(
			array(
				'text'  => __( 'Ask Beyta AI', 'beyta-ai-assistant' ),
				'view'  => '',
				'class' => '',
			),
			$atts,
			'beyta_ai_button'
		);
		return sprintf(
			'<button type="button" class="beyta-ai-open %s" data-beyta-ai-open="%s">%s</button>',
			esc_attr( $atts['class'] ),
			'full' === $atts['view'] ? 'full' : 'compact',
			esc_html( $atts['text'] )
		);
	}
);
