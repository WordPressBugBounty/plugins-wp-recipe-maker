<?php
/** Microlink adapter. Credentials and upstream responses stay server-side. @package WP_Recipe_Maker */
class WPRM_Url_Metadata_Microlink {
	public static function fetch( $url, $key, $deadline ) {
		$remaining = min( 10, $deadline - microtime( true ) );
		if ( $remaining <= 0 ) { return WPRM_Url_Metadata::timeout(); }
		$endpoint = '' === $key ? 'https://api.microlink.io' : 'https://pro.microlink.io';
		$response = wp_safe_remote_get( $endpoint . '?url=' . rawurlencode( $url ), array(
			'timeout' => $remaining, 'redirection' => 0, 'sslverify' => true,
			'limit_response_size' => WPRM_Url_Metadata::MAX_BYTES,
			'headers' => '' === $key ? array() : array( 'x-api-key' => $key ),
		) );
		if ( is_wp_error( $response ) ) {
			return WPRM_Url_Metadata::failure( 'provider_failed', __( 'Microlink could not be reached. Try again or enter the details manually.', 'wp-recipe-maker' ) );
		}
		if ( microtime( true ) >= $deadline ) { return WPRM_Url_Metadata::timeout(); }
		$status = wp_remote_retrieve_response_code( $response );
		$body = wp_remote_retrieve_body( $response );
		$data = strlen( $body ) < WPRM_Url_Metadata::MAX_BYTES ? json_decode( $body, true ) : null;
		$code = is_array( $data ) && isset( $data['code'] ) && is_string( $data['code'] ) ? $data['code'] : '';
		if ( 429 === $status || in_array( $code, array( 'ERATE', 'ECONCURRENCY' ), true ) ) {
			$is_quota = 'ERATE' === $code;
			$retry = self::retry_after( $response, $is_quota );
			return WPRM_Url_Metadata::failure( $is_quota ? 'quota' : 'throttled', $is_quota ? __( 'Microlink limit reached. You can enter the details manually.', 'wp-recipe-maker' ) : __( 'Microlink is busy. Wait a moment and try again, or enter the details manually.', 'wp-recipe-maker' ), $retry );
		}
		if ( 200 !== $status || ! is_array( $data ) || ! isset( $data['status'], $data['data'] ) || 'success' !== $data['status'] || ! is_array( $data['data'] ) ) {
			return WPRM_Url_Metadata::failure( 'provider_failed', __( 'Microlink could not load these details. You can enter the details manually.', 'wp-recipe-maker' ) );
		}
		$metadata = $data['data'];
		$result = WPRM_Url_Metadata::normalize( array(
			'credit' => isset( $metadata['publisher'] ) ? $metadata['publisher'] : '',
			'title' => isset( $metadata['title'] ) ? $metadata['title'] : '',
			'summary' => isset( $metadata['description'] ) ? $metadata['description'] : '',
			'image_url' => isset( $metadata['image']['url'] ) ? $metadata['image']['url'] : '',
		), $url );
		$remaining_quota = wp_remote_retrieve_header( $response, 'x-rate-limit-remaining' );
		if ( is_scalar( $remaining_quota ) && preg_match( '/^0+$/', trim( (string) $remaining_quota ) ) ) {
			// Internal transport signal; the service strips it before caching or responding.
			$result['_cooldown'] = self::retry_after( $response, true );
		}
		return $result;
	}

	private static function retry_after( $response, $is_quota ) {
		$retry = $is_quota ? 300 : 2;
		$reset = $is_quota ? wp_remote_retrieve_header( $response, 'x-rate-limit-reset' ) : '';
		if ( is_numeric( $reset ) && $reset > time() ) {
			$retry = (int) min( DAY_IN_SECONDS, (float) $reset - time() );
		} else {
			$header = wp_remote_retrieve_header( $response, 'retry-after' );
			$delay = is_numeric( $header ) ? (float) $header : ( is_string( $header ) && $header ? strtotime( $header ) - time() : 0 );
			if ( $delay > 0 ) { $retry = $delay; }
		}
		return (int) min( $is_quota ? DAY_IN_SECONDS : 60, max( 1, $retry ) );
	}
}
