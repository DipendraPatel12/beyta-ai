<?php
/**
 * Plugin settings: defaults, reading and sanitizing.
 * Stored in a single option, so plugin updates never overwrite them.
 */

defined( 'ABSPATH' ) || exit;

const BEYTA_AI_OPTION = 'beyta_ai_settings';

function beyta_ai_defaults() {
	return array(
		'enabled'       => 1,
		'mode'          => 'mock',   // 'mock' (demo data) | 'live' (Express API)
		'api_base'      => '',       // e.g. https://api.beyta.com/v1
		'jwt_secret'    => '',       // used only if BEYTA_AI_JWT_SECRET is not defined in wp-config.php
		'token_ttl'     => 900,      // seconds
		'maps'          => 1,        // Google Maps embeds in comparisons
		'load_font'     => 1,        // load Exo 2 if the theme doesn't
		'hide_on'       => '',       // comma-separated page/post IDs
		'color_primary' => '',       // empty = design default
		'color_navy'    => '',
		'title'         => '',       // empty = "Beyta AI"
		'subtitle'      => '',       // empty = "Your Personal Property Advisor"
		'pill_text'     => '',       // empty = "Find your dream home with"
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
 * The shared JWT secret. Prefer a constant in wp-config.php:
 *   define( 'BEYTA_AI_JWT_SECRET', 'long-random-string' );
 */
function beyta_ai_jwt_secret() {
	if ( defined( 'BEYTA_AI_JWT_SECRET' ) && BEYTA_AI_JWT_SECRET ) {
		return (string) BEYTA_AI_JWT_SECRET;
	}
	return (string) beyta_ai_setting( 'jwt_secret' );
}

function beyta_ai_secret_from_constant() {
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

	$api             = isset( $input['api_base'] ) ? esc_url_raw( trim( $input['api_base'] ), array( 'https', 'http' ) ) : '';
	$out['api_base'] = untrailingslashit( $api );

	// Secret: keep the stored one when the field is left empty (it is never printed back).
	$secret = isset( $input['jwt_secret'] ) ? trim( (string) $input['jwt_secret'] ) : '';
	if ( ! empty( $input['jwt_secret_clear'] ) ) {
		$out['jwt_secret'] = '';
	} elseif ( '' !== $secret ) {
		$out['jwt_secret'] = $secret;
	} else {
		$out['jwt_secret'] = $current['jwt_secret'];
	}

	$ttl              = isset( $input['token_ttl'] ) ? absint( $input['token_ttl'] ) : $defaults['token_ttl'];
	$out['token_ttl'] = min( 86400, max( 60, $ttl ) );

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
		if ( '' === $out['api_base'] ) {
			add_settings_error( BEYTA_AI_OPTION, 'beyta_ai_api', __( 'Live mode needs an API base URL. The widget will show an error until it is set.', 'beyta-ai-assistant' ) );
		}
		if ( '' === ( beyta_ai_secret_from_constant() ? 'x' : $out['jwt_secret'] ) ) {
			add_settings_error( BEYTA_AI_OPTION, 'beyta_ai_secret', __( 'Live mode needs a JWT secret (wp-config.php constant or the field below). Tokens cannot be issued without it.', 'beyta-ai-assistant' ) );
		}
	}

	return $out;
}
