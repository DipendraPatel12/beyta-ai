<?php
/**
 * POST /wp-json/beyta-ai/v1/token
 *
 * Issues a short-lived JWT the widget sends to the Express API as
 * "Authorization: Bearer <token>". Response: { token, expires_in }.
 *
 * Claims:
 *   iss  site URL            aud  "beyta-ai"
 *   sub  "wp:<user id>" for logged-in users, null for guests
 *   gid  stable anonymous guest id (cookie), so guest preferences persist
 *   iat / exp
 *
 * Abuse protection: same-origin check, per-IP rate limit, and the normal
 * WordPress nonce check for logged-in users (done by core REST cookie auth).
 */

defined( 'ABSPATH' ) || exit;

const BEYTA_AI_GUEST_COOKIE = 'beyta_ai_gid';
const BEYTA_AI_RATE_LIMIT   = 30;   // tokens …
const BEYTA_AI_RATE_WINDOW  = 600;  // … per 10 minutes per IP

add_action(
	'rest_api_init',
	function () {
		register_rest_route(
			'beyta-ai/v1',
			'/token',
			array(
				'methods'             => 'POST',
				'callback'            => 'beyta_ai_issue_token',
				'permission_callback' => 'beyta_ai_token_permission',
			)
		);
	}
);

/** Only accept requests coming from this site (blocks other sites from minting tokens). */
function beyta_ai_token_permission( WP_REST_Request $request ) {
	$origin = $request->get_header( 'origin' );
	if ( ! $origin ) {
		$origin = $request->get_header( 'referer' );
	}
	if ( ! $origin ) {
		return new WP_Error( 'beyta_ai_origin', __( 'Missing origin.', 'beyta-ai-assistant' ), array( 'status' => 403 ) );
	}
	$allowed = array( wp_parse_url( home_url(), PHP_URL_HOST ), wp_parse_url( site_url(), PHP_URL_HOST ) );
	/** Filter: add extra hosts (e.g. a staging domain) that may request tokens. */
	$allowed = apply_filters( 'beyta_ai_token_allowed_hosts', array_filter( array_unique( $allowed ) ) );
	$host    = wp_parse_url( $origin, PHP_URL_HOST );
	if ( ! $host || ! in_array( strtolower( $host ), array_map( 'strtolower', $allowed ), true ) ) {
		return new WP_Error( 'beyta_ai_origin', __( 'Origin not allowed.', 'beyta-ai-assistant' ), array( 'status' => 403 ) );
	}
	return true;
}

function beyta_ai_client_ip() {
	// REMOTE_ADDR only: forwarded headers are trivially spoofed. Behind a proxy/CDN, use the filter.
	$ip = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '0.0.0.0';
	return apply_filters( 'beyta_ai_client_ip', $ip );
}

function beyta_ai_rate_limited() {
	$key   = 'beyta_ai_rl_' . md5( beyta_ai_client_ip() );
	$count = (int) get_transient( $key );
	if ( $count >= BEYTA_AI_RATE_LIMIT ) {
		return true;
	}
	set_transient( $key, $count + 1, BEYTA_AI_RATE_WINDOW );
	return false;
}

/** Stable anonymous id for guests, kept in an HttpOnly cookie for a year. */
function beyta_ai_guest_id() {
	$existing = isset( $_COOKIE[ BEYTA_AI_GUEST_COOKIE ] ) ? sanitize_text_field( wp_unslash( $_COOKIE[ BEYTA_AI_GUEST_COOKIE ] ) ) : '';
	if ( preg_match( '/^[a-f0-9-]{36}$/', $existing ) ) {
		return $existing;
	}
	$id = wp_generate_uuid4();
	if ( ! headers_sent() ) {
		setcookie(
			BEYTA_AI_GUEST_COOKIE,
			$id,
			array(
				'expires'  => time() + YEAR_IN_SECONDS,
				'path'     => COOKIEPATH ? COOKIEPATH : '/',
				'domain'   => COOKIE_DOMAIN,
				'secure'   => is_ssl(),
				'httponly' => true,
				'samesite' => 'Lax',
			)
		);
	}
	return $id;
}

function beyta_ai_issue_token( WP_REST_Request $request ) {
	$secret = beyta_ai_jwt_secret();
	if ( strlen( $secret ) < 32 ) {
		return new WP_Error( 'beyta_ai_not_configured', __( 'Token signing is not configured.', 'beyta-ai-assistant' ), array( 'status' => 503 ) );
	}
	// Logged-in users only: no tokens for guests (get_current_user_id() is 0 without a valid cookie + nonce).
	if ( ! get_current_user_id() ) {
		return new WP_Error( 'beyta_ai_login_required', __( 'Please log in to use the assistant.', 'beyta-ai-assistant' ), array( 'status' => 401 ) );
	}
	if ( beyta_ai_rate_limited() ) {
		return new WP_Error( 'rate_limited', __( 'Too many requests. Please try again in a few minutes.', 'beyta-ai-assistant' ), array( 'status' => 429 ) );
	}

	$ttl     = (int) beyta_ai_setting( 'token_ttl' );
	$user_id = get_current_user_id(); // 0 unless the request carried a valid WP nonce + login cookie
	$now     = time();

	$claims = array(
		'iss' => home_url(),
		'aud' => 'beyta-ai',
		'sub' => $user_id ? 'wp:' . $user_id : null,
		'gid' => beyta_ai_guest_id(),
		'iat' => $now,
		'exp' => $now + $ttl,
	);
	if ( $user_id ) {
		$claims['name'] = wp_get_current_user()->display_name;
	}

	/**
	 * Filter: add or change claims. The email is not included by default;
	 * add it here if the Express API needs it (e.g. to email alerts):
	 *   $claims['email'] = wp_get_current_user()->user_email;
	 */
	$claims = apply_filters( 'beyta_ai_token_claims', $claims, $user_id );

	$response = new WP_REST_Response(
		array(
			'token'      => beyta_ai_jwt_encode( $claims, $secret ),
			'expires_in' => $ttl,
		)
	);
	$response->header( 'Cache-Control', 'no-store, private' );
	return $response;
}
