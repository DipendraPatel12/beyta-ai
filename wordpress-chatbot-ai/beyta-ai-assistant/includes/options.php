<?php
/**
 * Plugin settings: defaults, reading, and sanitizing.
 * Stored in a single option so plugin updates never overwrite them.
 */

defined( 'ABSPATH' ) || exit;

const BEYTA_AI_OPTION = 'beyta_ai_settings';

function beyta_ai_defaults() {
	return array(
		'enabled'       => 1,
		'mode'          => 'mock',                  // 'mock' (demo data) | 'live' (Express API via WP proxy)
		'api_base'      => 'http://127.0.0.1:4100', // Server-to-server Express URL (never printed to browser)
		'shared_secret' => '',                      // Fallback only if BEYTA_AI_SHARED_SECRET is not in wp-config.php
		'jwt_secret'    => '',                      // Deprecated alias kept only for backwards compatibility
		'maps'          => 1,                       // Google Maps embeds in comparisons
		'load_font'     => 1,                       // Load Exo 2 if the theme doesn't
		'hide_on'       => '',                      // Comma-separated page/post IDs
		'color_primary' => '',                      // Empty = design default
		'color_navy'    => '',
		'title'         => '',                      // Empty = "Beyta AI"
		'subtitle'      => '',                      // Empty = "Your Personal Property Advisor"
		'pill_text'     => '',                      // Empty = "Find your dream home with"
	);
}

function beyta_ai_settings() {
	$saved = get_option( BEYTA_AI_OPTION, array() );
	return wp_parse_args( is_array( $saved ) ? $saved : array(), beyta_ai_defaults() );
}

function beyta_ai_setting( $key ) {
	$settings = beyta_ai_settings();
	return isset( $settings[ $key ] ) ? $settings[ $key ] : null;
}

/**
 * Server-to-server Express backend base URL (origin + port, without trailing /api).
 * Prefer defining BEYTA_AI_BACKEND_URL in wp-config.php.
 */
function beyta_ai_backend_url() {
	if ( defined( 'BEYTA_AI_BACKEND_URL' ) && BEYTA_AI_BACKEND_URL ) {
		$raw = (string) BEYTA_AI_BACKEND_URL;
	} else {
		$raw = (string) beyta_ai_setting( 'api_base' );
		// Older installs saved an empty URL; an empty value means "use the default".
		if ( '' === trim( $raw ) ) {
			$defaults = beyta_ai_defaults();
			$raw      = (string) $defaults['api_base'];
		}
	}
	$url = untrailingslashit( trim( $raw ) );
	return preg_replace( '#/(api|v1)$#i', '', $url );
}

/** True when WordPress can reach and sign requests to the backend (URL set, secret of 32+ characters). */
function beyta_ai_backend_ready() {
	return '' !== beyta_ai_backend_url() && strlen( beyta_ai_shared_secret() ) >= 32;
}

function beyta_ai_backend_url_from_constant() {
	return defined( 'BEYTA_AI_BACKEND_URL' ) && BEYTA_AI_BACKEND_URL;
}

/**
 * Shared HMAC secret matching BEYTA_AI_SHARED_SECRET in beyta-backend/.env.
 * Prefer a constant in wp-config.php:
 *   define( 'BEYTA_AI_SHARED_SECRET', 'long-random-string' );
 */
function beyta_ai_shared_secret() {
	if ( defined( 'BEYTA_AI_SHARED_SECRET' ) && BEYTA_AI_SHARED_SECRET ) {
		return (string) BEYTA_AI_SHARED_SECRET;
	}
	$env = getenv( 'BEYTA_AI_SHARED_SECRET' );
	if ( is_string( $env ) && '' !== $env ) {
		return $env;
	}
	// Backwards-compatible fallbacks if migrating from the earlier JWT setup.
	if ( defined( 'BEYTA_AI_JWT_SECRET' ) && BEYTA_AI_JWT_SECRET ) {
		return (string) BEYTA_AI_JWT_SECRET;
	}
	$saved = (string) beyta_ai_setting( 'shared_secret' );
	if ( '' !== $saved ) {
		return $saved;
	}
	return (string) beyta_ai_setting( 'jwt_secret' );
}

function beyta_ai_secret_from_constant() {
	if ( defined( 'BEYTA_AI_SHARED_SECRET' ) && BEYTA_AI_SHARED_SECRET ) {
		return true;
	}
	$env = getenv( 'BEYTA_AI_SHARED_SECRET' );
	if ( is_string( $env ) && '' !== $env ) {
		return true;
	}
	return defined( 'BEYTA_AI_JWT_SECRET' ) && BEYTA_AI_JWT_SECRET;
}

function beyta_ai_sanitize_settings( $input ) {
	$current  = beyta_ai_settings();
	$defaults = beyta_ai_defaults();
	$input    = is_array( $input ) ? $input : array();
	$out      = array();

	$out['enabled']   = empty( $input['enabled'] ) ? 0 : 1;
	$out['maps']      = empty( $input['maps'] ) ? 0 : 1;
	$out['load_font'] = empty( $input['load_font'] ) ? 0 : 1;
	$out['mode']      = ( isset( $input['mode'] ) && 'live' === $input['mode'] ) ? 'live' : 'mock';

	$api             = isset( $input['api_base'] ) ? esc_url_raw( trim( $input['api_base'] ), array( 'https', 'http' ) ) : $defaults['api_base'];
	$out['api_base'] = preg_replace( '#/(api|v1)$#i', '', untrailingslashit( $api ) );

	// Secret: keep the stored one when the field is left empty (never printed back).
	$secret = isset( $input['shared_secret'] ) ? trim( (string) $input['shared_secret'] ) : '';
	if ( ! empty( $input['shared_secret_clear'] ) ) {
		$out['shared_secret'] = '';
		$out['jwt_secret']    = '';
	} elseif ( '' !== $secret ) {
		$out['shared_secret'] = $secret;
		$out['jwt_secret']    = '';
	} else {
		$out['shared_secret'] = '' !== $current['shared_secret'] ? $current['shared_secret'] : $current['jwt_secret'];
		$out['jwt_secret']    = '';
	}

	$ids            = isset( $input['hide_on'] ) ? preg_split( '/[\s,]+/', (string) $input['hide_on'], -1, PREG_SPLIT_NO_EMPTY ) : array();
	$out['hide_on'] = implode( ',', array_filter( array_map( 'absint', $ids ) ) );

	foreach ( array( 'color_primary', 'color_navy' ) as $key ) {
		$color       = isset( $input[ $key ] ) ? sanitize_hex_color( $input[ $key ] ) : '';
		$out[ $key ] = $color ? $color : '';
	}

	foreach ( array( 'title', 'subtitle', 'pill_text' ) as $key ) {
		$out[ $key ] = isset( $input[ $key ] ) ? sanitize_text_field( $input[ $key ] ) : '';
	}

	if ( 'live' === $out['mode'] ) {
		if ( '' === $out['api_base'] && ! beyta_ai_backend_url_from_constant() ) {
			add_settings_error( BEYTA_AI_OPTION, 'beyta_ai_api', __( 'Live mode needs a Backend URL (e.g. http://127.0.0.1:4100).', 'beyta-ai-assistant' ) );
		}
		$effective_secret = beyta_ai_secret_from_constant() ? str_repeat( 'x', 32 ) : $out['shared_secret'];
		if ( strlen( $effective_secret ) < 32 ) {
			add_settings_error( BEYTA_AI_OPTION, 'beyta_ai_secret', __( 'Live mode needs a shared secret of at least 32 characters (BEYTA_AI_SHARED_SECRET in wp-config.php or the field below).', 'beyta-ai-assistant' ) );
		}
	}

	return $out;
}
