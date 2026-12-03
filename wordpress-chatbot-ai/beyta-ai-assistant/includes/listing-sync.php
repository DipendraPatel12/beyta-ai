<?php
/**
 * WordPress -> Express listing index sync hook (Architecture Guide §1F).
 *
 * When a property post is created, updated, published, unpublished, trashed, or
 * deleted in WordPress, notifies Express (/api/internal/listings/sync) on
 * shutdown so wp_beyta_newone_listings_index stays in sync immediately.
 */

defined( 'ABSPATH' ) || exit;

/** Post type slug used by RealHomes / Easy Real Estate. */
function beyta_ai_listing_post_type() {
	return (string) apply_filters( 'beyta_ai_listing_post_type', 'property' );
}

/** Collect changed property IDs during this request and flush once at shutdown. */
function beyta_ai_queue_listing_sync( $post_id ) {
	static $queued     = array();
	static $registered = false;

	$post_id = absint( $post_id );
	if ( ! $post_id ) {
		return;
	}
	// Sync whenever the backend is configured, independent of the widget's demo/live mode,
	// so the listings index stays current even while the chat UI still uses demo data.
	if ( ! beyta_ai_backend_ready() ) {
		return;
	}

	$queued[ $post_id ] = $post_id;

	if ( ! $registered ) {
		$registered = true;
		add_action(
			'shutdown',
			function () use ( &$queued ) {
				$ids = array_values( $queued );
				$queued = array();
				if ( empty( $ids ) ) {
					return;
				}
				foreach ( array_chunk( $ids, 100 ) as $chunk ) {
					$body   = wp_json_encode( array( 'listing_ids' => array_map( 'intval', $chunk ) ) );
					$result = beyta_ai_request_backend( 'POST', '/api/internal/listings/sync', 'system', $body, array(), 5 );
					if ( is_wp_error( $result ) || $result['status'] >= 400 ) {
						$msg = is_wp_error( $result ) ? $result->get_error_message() : ( 'HTTP ' . $result['status'] );
						error_log( '[Beyta AI] Listing sync failed for IDs ' . implode( ',', $chunk ) . ': ' . $msg );
					}
				}
			}
		);
	}
}

add_action(
	'save_post',
	function ( $post_id, $post ) {
		if ( wp_is_post_autosave( $post_id ) || wp_is_post_revision( $post_id ) ) {
			return;
		}
		if ( ! $post || beyta_ai_listing_post_type() !== $post->post_type || 'auto-draft' === $post->post_status ) {
			return;
		}
		beyta_ai_queue_listing_sync( $post_id );
	},
	20,
	2
);

add_action(
	'transition_post_status',
	function ( $new_status, $old_status, $post ) {
		if ( ! $post || beyta_ai_listing_post_type() !== $post->post_type ) {
			return;
		}
		if ( $new_status === $old_status || ( 'auto-draft' === $new_status && 'new' === $old_status ) ) {
			return;
		}
		beyta_ai_queue_listing_sync( $post->ID );
	},
	20,
	3
);

add_action(
	'before_delete_post',
	function ( $post_id ) {
		$post = get_post( $post_id );
		if ( $post && beyta_ai_listing_post_type() === $post->post_type ) {
			beyta_ai_queue_listing_sync( $post_id );
		}
	}
);
