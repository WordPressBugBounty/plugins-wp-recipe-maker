<?php
/** Self-hosted HTML metadata extraction. @package WP_Recipe_Maker */
class WPRM_Url_Metadata_PHP {
	public static function fetch( $url, $deadline ) {
		for ( $hop = 0; $hop <= 3; ++$hop ) {
			if ( ! WPRM_Url_Metadata::safe_destination( $url ) ) {
				return WPRM_Url_Metadata::failure( 'blocked_destination', __( 'The website redirects to a URL that cannot be fetched safely.', 'wp-recipe-maker' ) );
			}
			$remaining = $deadline - microtime( true );
			if ( $remaining <= 0 ) { return WPRM_Url_Metadata::timeout(); }
			$response = wp_safe_remote_get( $url, array(
				'timeout' => $remaining, 'redirection' => 0, 'sslverify' => true,
				'limit_response_size' => WPRM_Url_Metadata::MAX_BYTES,
				'user-agent' => 'WP Recipe Maker; https://bootstrapped.ventures/wp-recipe-maker/',
				'headers' => array( 'Accept' => 'text/html,application/xhtml+xml' ),
				'cookies' => array(),
			) );
			if ( is_wp_error( $response ) ) {
				return WPRM_Url_Metadata::failure( 'fetch_failed', __( 'The website could not be reached. Try again or enter the details manually.', 'wp-recipe-maker' ) );
			}
			if ( microtime( true ) >= $deadline ) { return WPRM_Url_Metadata::timeout(); }
			$status = wp_remote_retrieve_response_code( $response );
			if ( in_array( $status, array( 301, 302, 303, 307, 308 ), true ) ) {
				$location = wp_remote_retrieve_header( $response, 'location' );
				$url = is_string( $location ) ? WPRM_Url_Metadata::resolve_url( $location, $url ) : '';
				continue;
			}
			if ( $status < 200 || $status >= 300 ) {
				return WPRM_Url_Metadata::failure( 'fetch_failed', __( 'The website did not allow its details to be loaded. Try another provider or enter the details manually.', 'wp-recipe-maker' ) );
			}
			$body = wp_remote_retrieve_body( $response );
			$content_type = (string) wp_remote_retrieve_header( $response, 'content-type' );
			if ( ( $content_type && ! preg_match( '~^(text/html|application/xhtml\+xml)(?:\s*;|$)~i', $content_type ) ) || ( ! $content_type && ! preg_match( '/<(?:!doctype\s+html|html|head|meta|title)\b/i', substr( $body, 0, 8192 ) ) ) ) {
				return WPRM_Url_Metadata::failure( 'unsupported', __( 'This URL did not return a supported HTML page within the size limit.', 'wp-recipe-maker' ) );
			}
			return self::parse( substr( $body, 0, WPRM_Url_Metadata::MAX_BYTES ), $url, $content_type, strlen( $body ) >= WPRM_Url_Metadata::MAX_BYTES );
		}
		return WPRM_Url_Metadata::failure( 'redirects', __( 'The website redirected too many times. Enter the final page URL instead.', 'wp-recipe-maker' ) );
	}

	public static function parse( $html, $url, $content_type = '', $truncated = false ) {
		if ( ! class_exists( 'DOMDocument' ) ) {
			return WPRM_Url_Metadata::failure( 'unavailable', __( 'Self-hosted fetching requires the PHP DOM extension.', 'wp-recipe-maker' ) );
		}
		// Challenge-platform scripts also appear on ordinary pages using JavaScript Detections.
		if ( preg_match( '~(?:\b_cf_chl_opt\b|id\s*=\s*["\'](?:challenge-form|cf-challenge-running)["\'])~i', $html ) ) {
			return WPRM_Url_Metadata::failure( 'challenge', __( 'This website requires a browser check. Try another provider or enter the details manually.', 'wp-recipe-maker' ) );
		}
		if ( $truncated ) {
			// Parse only a complete head: never invent metadata from a tag cut off at the limit.
			if ( ! preg_match( '~</head\s*>~i', $html, $head, PREG_OFFSET_CAPTURE ) ) {
				return WPRM_Url_Metadata::failure( 'unsupported', __( 'The page did not provide a complete HTML head within the size limit.', 'wp-recipe-maker' ) );
			}
			$html = substr( $html, 0, $head[0][1] + strlen( $head[0][0] ) );
		}
		$charset = 'UTF-8';
		if ( preg_match( '/charset\s*=\s*["\']?([a-z0-9_-]+)/i', $content_type, $match ) || preg_match( '/<meta\b[^>]*charset\s*=\s*["\']?([a-z0-9_-]+)/i', substr( $html, 0, 8192 ), $match ) ) {
			$charset = $match[1];
		}
		if ( ! in_array( strtolower( $charset ), array( 'utf-8', 'utf8' ), true ) ) {
			$converted = false;
			try {
				if ( function_exists( 'iconv' ) ) { $converted = @iconv( $charset, 'UTF-8', $html ); }
				elseif ( function_exists( 'mb_convert_encoding' ) ) { $converted = @mb_convert_encoding( $html, 'UTF-8', $charset ); }
			} catch ( Throwable $error ) { $converted = false; }
			if ( false !== $converted ) { $html = $converted; }
		}
		$html = wp_check_invalid_utf8( $html, true );
		$previous = libxml_use_internal_errors( true );
		try {
			$dom = new DOMDocument();
			$dom->resolveExternals = false;
			$dom->substituteEntities = false;
			if ( ! $dom->loadHTML( '<?xml encoding="UTF-8">' . $html, LIBXML_NONET ) ) {
				return WPRM_Url_Metadata::normalize( array(), $url );
			}
			$xpath = new DOMXPath( $dom );
			$meta = array();
			foreach ( $xpath->query( '//meta[@content]' ) as $node ) {
				$key = strtolower( $node->getAttribute( 'property' ) ?: $node->getAttribute( 'name' ) );
				$value = trim( $node->getAttribute( 'content' ) );
				if ( '' !== $value ) { $meta[ $key ][] = $value; }
			}
			$base = $xpath->query( '//base[@href]' )->item( 0 );
			if ( $base ) {
				$resolved = WPRM_Url_Metadata::resolve_url( $base->getAttribute( 'href' ), $url );
				if ( WPRM_Url_Metadata::public_url( $resolved ) ) { $url = $resolved; }
			}
			$data = array();
			foreach ( array( 'title' => array( 'og:title', 'twitter:title' ), 'summary' => array( 'og:description', 'twitter:description', 'description' ), 'image_url' => array( 'og:image', 'og:image:url', 'og:image:secure_url', 'twitter:image', 'twitter:image:src' ), 'credit' => array( 'og:site_name' ) ) as $field => $keys ) {
				foreach ( $keys as $key ) {
					foreach ( isset( $meta[ $key ] ) ? $meta[ $key ] : array() as $candidate ) {
						$valid = 'image_url' === $field ? WPRM_Url_Metadata::normalize_image( $candidate, $url ) : WPRM_Url_Metadata::normalize_text( $candidate, 5000, 'summary' === $field );
						if ( '' !== $valid ) { $data[ $field ] = $candidate; break 2; }
					}
				}
			}
			if ( ! isset( $data['image_url'] ) ) {
				// Older link-preview markup, then explicitly marked microdata images.
				$candidates = array();
				foreach ( $xpath->query( '//link[@rel][@href]' ) as $node ) {
					$relations = preg_split( '/\s+/', strtolower( trim( $node->getAttribute( 'rel' ) ) ) );
					if ( in_array( 'image_src', $relations, true ) ) { $candidates[] = $node->getAttribute( 'href' ); }
				}
				foreach ( $xpath->query( '//meta[@itemprop][@content] | //link[@itemprop][@href] | //img[@itemprop][@src]' ) as $node ) {
					$properties = preg_split( '/\s+/', trim( $node->getAttribute( 'itemprop' ) ) );
					if ( in_array( 'image', $properties, true ) ) {
						$attribute = 'meta' === $node->tagName ? 'content' : ( 'link' === $node->tagName ? 'href' : 'src' );
						$candidates[] = $node->getAttribute( $attribute );
					}
				}
				foreach ( $candidates as $candidate ) {
					if ( '' !== WPRM_Url_Metadata::normalize_image( $candidate, $url ) ) { $data['image_url'] = $candidate; break; }
				}
			}
			if ( ! isset( $data['title'] ) ) {
				foreach ( array( '//title', '//h1' ) as $query ) {
					foreach ( $xpath->query( $query ) as $node ) {
						if ( '' !== WPRM_Url_Metadata::normalize_text( $node->textContent, 500 ) ) { $data['title'] = $node->textContent; break 2; }
					}
				}
			}
			return WPRM_Url_Metadata::normalize( $data, $url );
		} finally {
			libxml_clear_errors();
			libxml_use_internal_errors( $previous );
		}
	}
}
