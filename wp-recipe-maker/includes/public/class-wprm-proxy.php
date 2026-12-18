<?php
/**
 * Handle the proxy server.
 *
 * @link       https://bootstrapped.ventures
 * @since      10.0.4
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Handle the proxy server.
 *
 * @since      10.0.4
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Proxy {

	const PROXY_SECRET = 'Sit4aliQUa1eiUsMod2eXERc';
	const YOUTUBE_URL = 'https://proxy.bootstrapped.ventures/api/youtube-video';

	/**
	 * Send only a video ID. WordPress normally puts the site URL in its User-Agent.
	 * Return the HTTP response so the worker can distinguish missing videos from outages.
	 *
	 * @since 20.0.0
	 */
	public static function youtube_video( $video_id ) {
		if ( ! is_string( $video_id ) || ! preg_match( '/^[a-zA-Z0-9_-]{11}$/D', $video_id ) ) {
			return new WP_Error( 'invalid_video_id' );
		}

		return wp_remote_post( self::YOUTUBE_URL, array(
			'timeout'             => 8,
			'redirection'         => 0,
			'sslverify'           => true,
			'limit_response_size' => 65536,
			'user-agent'          => 'WP Recipe Maker/' . WPRM_VERSION,
			'headers'             => array(
				'Content-Type'   => 'application/json',
				'X-Proxy-Secret' => self::PROXY_SECRET,
			),
			'body'                => wp_json_encode( array( 'videoId' => $video_id ) ),
		) );
	}

	/**
	 * Call the proxy server.
	 *
	 * @since    10.0.4
	 */
	public static function call( $endpoint_key, $data = array(), $headers = array() ) {
		// Valid endpoints.
		$endpoints = array(
			'instacart' => array(
				'url' => 'api/instacart',
				'method' => 'POST',
			),
		);

		// Check if endpoint exists.
		if ( ! isset( $endpoints[ $endpoint_key ] ) ) {
			return false;
		}
		$endpoint = $endpoints[ $endpoint_key ];

		// Maybe add additional headers.
		$headers = array_merge( array(
			'accept' => 'application/json',
			'content-type' => 'application/json',
			'X-Plugin-Version'  => WPRM_VERSION,
			'X-Site-URL'        => home_url(),
			'X-Proxy-Secret'    => self::PROXY_SECRET,
		), $headers );

		// Call proxy server.
		$response = wp_remote_post( 'https://proxy.bootstrapped.ventures/' . $endpoint['url'], array(
			'timeout' => 60,
			'sslverify' => true,
			'headers' => $headers,
			'body' => json_encode( $data ),
		) );

		if ( is_wp_error( $response ) ) {
			return false;
		}

		$body = wp_remote_retrieve_body( $response );
		$decoded = json_decode( $body, true ); // true = return as array instead of object
		
		return $decoded;
	}
}
