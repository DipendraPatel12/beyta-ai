<?php
/**
 * Minimal HS256 JSON Web Token encoder (no dependencies).
 * The Express API verifies these with the same shared secret,
 * e.g. jsonwebtoken.verify(token, secret, { algorithms: ['HS256'], audience: 'beyta-ai' }).
 */

defined( 'ABSPATH' ) || exit;

function beyta_ai_base64url( $data ) {
	return rtrim( strtr( base64_encode( $data ), '+/', '-_' ), '=' );
}

/**
 * @param array  $claims Payload claims.
 * @param string $secret Shared secret (at least 32 characters recommended).
 * @return string Signed token "header.payload.signature".
 */
function beyta_ai_jwt_encode( array $claims, $secret ) {
	$header   = array( 'alg' => 'HS256', 'typ' => 'JWT' );
	$segments = array(
		beyta_ai_base64url( wp_json_encode( $header ) ),
		beyta_ai_base64url( wp_json_encode( $claims ) ),
	);
	$signature  = hash_hmac( 'sha256', implode( '.', $segments ), $secret, true );
	$segments[] = beyta_ai_base64url( $signature );
	return implode( '.', $segments );
}
