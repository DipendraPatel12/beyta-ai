<?php
/**
 * WordPress REST proxy (/wp-json/beyta-ai/v1/*) -> Express Backend (/api/*).
 *
 * The browser only ever talks to WordPress using its normal login cookie + X-WP-Nonce.
 * WordPress resolves the authenticated user ID (get_current_user_id()) and signs every
 * server-to-server request to Express with HMAC-SHA256:
 *
 *   X-Beyta-User-Id    WordPress user ID (or "system" for internal sync hooks)
 *   X-Beyta-Timestamp  Unix seconds
 *   X-Beyta-Signature  hex HMAC-SHA256 of:
 *                        <timestamp>\n<actor>\n<METHOD>\n<path_with_query>\n<sha256_hex(raw_body)>
 */

defined( 'ABSPATH' ) || exit;

add_action(
	'rest_api_init',
	function () {
		$ns = 'beyta-ai/v1';

		// Admin diagnostic endpoint: checks Express /api/health and signed /api/me.
		register_rest_route(
			$ns,
			'/health',
			array(
				'methods'             => 'GET',
				'callback'            => 'beyta_ai_rest_health',
				'permission_callback' => function () {
					return current_user_can( 'manage_options' );
				},
			)
		);

		register_rest_route(
			$ns,
			'/me',
			array(
				'methods'             => 'GET',
				'callback'            => function ( WP_REST_Request $req ) {
					return beyta_ai_proxy_user_request( $req, '/api/me' );
				},
				'permission_callback' => 'beyta_ai_user_permission',
			)
		);

		register_rest_route(
			$ns,
			'/preferences',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => function ( WP_REST_Request $req ) {
						return beyta_ai_proxy_user_request( $req, '/api/preferences' );
					},
					'permission_callback' => 'beyta_ai_user_permission',
				),
				array(
					// Accept both PATCH (canonical Express method) and PUT (legacy client contract).
					'methods'             => 'PATCH, PUT',
					'callback'            => function ( WP_REST_Request $req ) {
						return beyta_ai_proxy_user_request( $req, '/api/preferences', 'PATCH' );
					},
					'permission_callback' => 'beyta_ai_user_permission',
				),
			)
		);

		register_rest_route(
			$ns,
			'/preferences/history',
			array(
				'methods'             => 'GET',
				'callback'            => function ( WP_REST_Request $req ) {
					return beyta_ai_proxy_user_request( $req, '/api/preferences/history' );
				},
				'permission_callback' => 'beyta_ai_user_permission',
			)
		);

		register_rest_route(
			$ns,
			'/preferences/(?P<block>[a-z_]+)',
			array(
				'methods'             => 'DELETE',
				'callback'            => function ( WP_REST_Request $req ) {
					$block = sanitize_key( $req['block'] );
					return beyta_ai_proxy_user_request( $req, '/api/preferences/' . $block, 'DELETE' );
				},
				'permission_callback' => 'beyta_ai_user_permission',
			)
		);

		register_rest_route(
			$ns,
			'/chat',
			array(
				'methods'             => 'POST',
				'callback'            => function ( WP_REST_Request $req ) {
					return beyta_ai_proxy_user_request( $req, '/api/chat' );
				},
				'permission_callback' => 'beyta_ai_user_permission',
			)
		);

		register_rest_route(
			$ns,
			'/compare',
			array(
				'methods'             => 'POST',
				'callback'            => function ( WP_REST_Request $req ) {
					return beyta_ai_proxy_user_request( $req, '/api/compare' );
				},
				'permission_callback' => 'beyta_ai_user_permission',
			)
		);

		register_rest_route(
			$ns,
			'/alerts',
			array(
				'methods'             => 'GET',
				'callback'            => function ( WP_REST_Request $req ) {
					return beyta_ai_proxy_user_request( $req, '/api/alerts' );
				},
				'permission_callback' => 'beyta_ai_user_permission',
			)
		);

		register_rest_route(
			$ns,
			'/alerts/read',
			array(
				'methods'             => 'POST',
				'callback'            => function ( WP_REST_Request $req ) {
					return beyta_ai_proxy_user_request( $req, '/api/alerts/read' );
				},
				'permission_callback' => 'beyta_ai_user_permission',
			)
		);
	}
);

/** Only accept requests coming from this WordPress site and an authenticated WP user. */
function beyta_ai_user_permission( WP_REST_Request $request ) {
	$origin = $request->get_header( 'origin' );
	if ( ! $origin ) {
		$origin = $request->get_header( 'referer' );
	}
	if ( $origin ) {
		$allowed = array( wp_parse_url( home_url(), PHP_URL_HOST ), wp_parse_url( site_url(), PHP_URL_HOST ) );
		$allowed = apply_filters( 'beyta_ai_token_allowed_hosts', array_filter( array_unique( $allowed ) ) );
		$allowed = apply_filters( 'beyta_ai_allowed_hosts', $allowed );
		$host    = wp_parse_url( $origin, PHP_URL_HOST );
		if ( ! $host || ! in_array( strtolower( $host ), array_map( 'strtolower', $allowed ), true ) ) {
			return new WP_Error( 'beyta_ai_origin', __( 'Origin not allowed.', 'beyta-ai-assistant' ), array( 'status' => 403 ) );
		}
	} elseif ( 'GET' !== strtoupper( $request->get_method() ) ) {
		return new WP_Error( 'beyta_ai_origin', __( 'Missing origin.', 'beyta-ai-assistant' ), array( 'status' => 403 ) );
	}

	// Logged-in users only (get_current_user_id() requires valid WP auth cookie + X-WP-Nonce).
	if ( ! get_current_user_id() ) {
		return new WP_Error( 'beyta_ai_login_required', __( 'Please log in to use the assistant.', 'beyta-ai-assistant' ), array( 'status' => 401 ) );
	}

	return true;
}

/** Exact HMAC-SHA256 signature matching beyta-backend/src/middlewares/auth.middleware.js. */
function beyta_ai_sign_request( $secret, $timestamp, $actor, $method, $path_with_query, $raw_body = '' ) {
	$payload = implode(
		"\n",
		array(
			(string) $timestamp,
			(string) $actor,
			strtoupper( (string) $method ),
			(string) $path_with_query,
			hash( 'sha256', (string) $raw_body ),
		)
	);
	return hash_hmac( 'sha256', $payload, $secret );
}

/**
 * Send a signed (or public, when $actor === null) server-to-server HTTP request to Express.
 *
 * @return array{ status: int, data: mixed, raw: string }|WP_Error
 */
function beyta_ai_request_backend( $method, $api_path, $actor = null, $raw_body = '', $query_params = array(), $timeout = 30 ) {
	$base = beyta_ai_backend_url();
	if ( '' === $base ) {
		return new WP_Error( 'beyta_ai_not_configured', __( 'Backend URL is not configured.', 'beyta-ai-assistant' ), array( 'status' => 503 ) );
	}

	$method          = strtoupper( (string) $method );
	$path_with_query = '/' . ltrim( (string) $api_path, '/' );
	if ( ! empty( $query_params ) ) {
		$qs = http_build_query( $query_params, '', '&', PHP_QUERY_RFC3986 );
		if ( '' !== $qs ) {
			$path_with_query .= ( false === strpos( $path_with_query, '?' ) ? '?' : '&' ) . $qs;
		}
	}

	$headers = array(
		'Accept' => 'application/json',
	);

	$body = ( 'GET' === $method || 'HEAD' === $method ) ? '' : (string) $raw_body;
	if ( '' !== $body ) {
		$headers['Content-Type'] = 'application/json';
	}

	if ( null !== $actor ) {
		$secret = beyta_ai_shared_secret();
		if ( strlen( $secret ) < 32 ) {
			return new WP_Error( 'beyta_ai_not_configured', __( 'Shared secret is not configured (minimum 32 characters).', 'beyta-ai-assistant' ), array( 'status' => 503 ) );
		}
		$timestamp                    = (string) time();
		$headers['X-Beyta-User-Id']   = (string) $actor;
		$headers['X-Beyta-Timestamp'] = $timestamp;
		$headers['X-Beyta-Signature'] = beyta_ai_sign_request( $secret, $timestamp, $actor, $method, $path_with_query, $body );
	}

	$args = array(
		'method'  => $method,
		'timeout' => (int) $timeout,
		'headers' => $headers,
	);
	if ( '' !== $body ) {
		$args['body'] = $body;
	}

	$res = wp_remote_request( $base . $path_with_query, $args );
	if ( is_wp_error( $res ) ) {
		return new WP_Error( 'backend_unreachable', $res->get_error_message(), array( 'status' => 502 ) );
	}

	$status = (int) wp_remote_retrieve_response_code( $res );
	$raw    = (string) wp_remote_retrieve_body( $res );
	$data   = json_decode( $raw, true );

	return array(
		'status' => $status ? $status : 502,
		'data'   => is_array( $data ) ? $data : null,
		// Same JSON decoded as objects: keeps {} as {} when passed back to the browser
		// (decoding into arrays would turn empty objects into []).
		'json'   => is_array( $data ) ? json_decode( $raw ) : null,
		'raw'    => $raw,
	);
}

/** Forward the current WordPress user's REST request to Express and return its JSON response. */
function beyta_ai_proxy_user_request( WP_REST_Request $request, $api_path, $method_override = null ) {
	$user_id = get_current_user_id();
	$method  = $method_override ? strtoupper( $method_override ) : strtoupper( $request->get_method() );
	$raw     = ( 'GET' === $method || 'DELETE' === $method ) ? '' : (string) $request->get_body();
	$query   = $request->get_query_params();
	unset( $query['_wpnonce'] );

	$result = beyta_ai_request_backend( $method, $api_path, (string) $user_id, $raw, $query, 30 );
	if ( is_wp_error( $result ) ) {
		$err_data = $result->get_error_data();
		$status   = is_array( $err_data ) && ! empty( $err_data['status'] ) ? (int) $err_data['status'] : 502;
		$response = new WP_REST_Response(
			array(
				'success' => false,
				'code'    => $result->get_error_code(),
				'message' => $result->get_error_message(),
			),
			$status
		);
		$response->header( 'Cache-Control', 'no-store, private' );
		return $response;
	}

	$payload  = null !== $result['json'] ? $result['json'] : array(
		'success' => false,
		'code'    => 'invalid_backend_response',
		'message' => __( 'Unexpected response from the AI backend.', 'beyta-ai-assistant' ),
	);
	$response = new WP_REST_Response( $payload, $result['status'] );
	$response->header( 'Cache-Control', 'no-store, private' );
	return $response;
}

/** Admin health check: verifies Express /api/health and HMAC-signed /api/me. */
function beyta_ai_rest_health() {
	$health = beyta_ai_request_backend( 'GET', '/api/health', null, '', array(), 5 );
	if ( is_wp_error( $health ) ) {
		return new WP_REST_Response(
			array(
				'success' => false,
				'code'    => $health->get_error_code(),
				'message' => $health->get_error_message(),
			),
			502
		);
	}

	$user_id = get_current_user_id();
	$me      = beyta_ai_request_backend( 'GET', '/api/me', (string) $user_id, '', array(), 5 );
	if ( is_wp_error( $me ) ) {
		return new WP_REST_Response(
			array(
				'success' => false,
				'health'  => $health['data'],
				'code'    => $me->get_error_code(),
				'message' => $me->get_error_message(),
			),
			502
		);
	}

	$ok = ( 200 === $health['status'] ) && ( 200 === $me['status'] );
	return new WP_REST_Response(
		array(
			'success' => $ok,
			'health'  => $health['data'],
			'auth'    => array(
				'status'  => $me['status'],
				'user_id' => isset( $me['data']['user_id'] ) ? $me['data']['user_id'] : null,
				'message' => isset( $me['data']['message'] ) ? $me['data']['message'] : null,
			),
		),
		$ok ? 200 : 502
	);
}
