<?php
/**
 * Bounded, editor-only URL metadata orchestration. No frontend fetching.
 *
 * @package WP_Recipe_Maker
 */
class WPRM_Url_Metadata {
	const CACHE_VERSION = '3';
	const MAX_BYTES = 2097152;

	public static function mode() {
		$mode = WPRM_Settings::get( 'recipe_roundup_metadata_provider' );
		return in_array( $mode, array( 'auto', 'php', 'microlink' ), true ) ? $mode : 'auto';
	}

	public static function providers() {
		return array_values( array_filter( array( 'php', 'microlink' ), function( $provider ) {
			return ( 'php' !== $provider || class_exists( 'DOMDocument' ) ) && ( 'php' !== self::mode() || 'php' === $provider );
		} ) );
	}

	/** Arguments are validated before DNS or HTTP activity. */
	public static function get( $params ) {
		$url = isset( $params['url'] ) ? $params['url'] : null;
		$provider = array_key_exists( 'provider', $params ) ? $params['provider'] : self::mode();
		$refresh = array_key_exists( 'refresh', $params ) ? $params['refresh'] : false;
		if ( ! self::valid_url( $url ) ) {
			return self::argument_error( 'invalid_url', __( 'Enter a complete http:// or https:// URL.', 'wp-recipe-maker' ) );
		}
		if ( ! is_bool( $refresh ) ) {
			return self::argument_error( 'invalid_refresh', __( 'Invalid refresh option.', 'wp-recipe-maker' ) );
		}
		if ( ! is_string( $provider ) || ! in_array( $provider, array( 'auto', 'php', 'microlink' ), true ) || ( 'auto' === $provider && 'auto' !== self::mode() ) || ( 'microlink' === $provider && 'php' === self::mode() ) ) {
			return self::argument_error( 'invalid_provider', __( 'This metadata provider is not enabled in the roundup settings.', 'wp-recipe-maker' ) );
		}
		if ( ! self::public_url( $url ) ) {
			return self::failure( 'blocked_destination', __( 'This URL cannot be fetched. Use a public website URL.', 'wp-recipe-maker' ) );
		}
		$url = self::normalize_url( $url );
		$deadline = microtime( true ) + 20;
		if ( ! self::safe_destination( $url ) ) {
			return self::failure( 'blocked_destination', __( 'This URL cannot be fetched. Use a public website URL.', 'wp-recipe-maker' ) );
		}
		$order = 'auto' === $provider ? array( 'php', 'microlink' ) : array( $provider );
		$key = (string) WPRM_Settings::get( 'microlink_api_key' );
		$counted = false;
		$self_hosted_failure = null;
		$result = self::failure( 'unavailable', __( 'Self-hosted fetching requires the PHP DOM extension. You can enter the details manually.', 'wp-recipe-maker' ) );
		foreach ( $order as $current ) {
			if ( 'php' === $current && ! class_exists( 'DOMDocument' ) ) {
				continue;
			}
			$scope = 'microlink' === $current ? $key : '';
			$cache_key = self::cache_key( array( 'result', $url, $current, $scope ) );
			$cached = $refresh ? false : get_transient( $cache_key );
			if ( is_array( $cached ) && ! empty( $cached['success'] ) ) {
				$cached['cached'] = true;
				return $cached;
			}
			if ( 'microlink' === $current ) {
				$cooldown = get_transient( self::cache_key( array( 'cooldown', $key ) ) );
				if ( is_array( $cooldown ) && $cooldown['until'] > time() ) {
					$result = $cooldown['result'];
					$result['retry_after'] = $cooldown['until'] - time();
					$result['provider_used'] = 'microlink';
					continue;
				}
			}
			$failure_key = self::cache_key( array( 'failure', $url, $current, $scope ) );
			$failed = $refresh ? false : get_transient( $failure_key );
			if ( is_array( $failed ) && isset( $failed['success'] ) && ! $failed['success'] ) {
				$result = $failed;
				$result['cached'] = true;
				if ( 'php' === $current ) { $self_hosted_failure = $result; }
				continue;
			}
			if ( ! $counted ) {
				$limit_key = self::cache_key( array( 'limit', get_current_user_id() ) );
				$limit = get_transient( $limit_key );
				if ( ! is_array( $limit ) || $limit['until'] <= time() ) {
					$limit = array( 'count' => 0, 'until' => time() + 60 );
				}
				if ( $limit['count'] >= 30 ) {
					return self::failure( 'local_limit', __( 'Please wait a moment before loading more URLs.', 'wp-recipe-maker' ), $limit['until'] - time() );
				}
				++$limit['count'];
				set_transient( $limit_key, $limit, max( 1, $limit['until'] - time() ) );
				$counted = true;
			}
			if ( microtime( true ) >= $deadline ) {
				return self::timeout();
			}
			$result = 'php' === $current ? WPRM_Url_Metadata_PHP::fetch( $url, min( $deadline, microtime( true ) + 10 ) ) : WPRM_Url_Metadata_Microlink::fetch( $url, $key, $deadline );
			$result['provider_used'] = $current;
			$result['cached'] = false;
			if ( 'microlink' === $current && ! empty( $result['_cooldown'] ) ) {
				self::set_cooldown( $key, self::failure( 'quota', __( 'Microlink limit reached. You can enter the details manually.', 'wp-recipe-maker' ), $result['_cooldown'] ) );
			}
			unset( $result['_cooldown'] );
			if ( ! empty( $result['success'] ) ) {
				delete_transient( $failure_key );
				set_transient( $cache_key, $result, DAY_IN_SECONDS );
				return $result;
			}
			if ( 'microlink' === $current && ! empty( $result['retry_after'] ) ) {
				self::set_cooldown( $key, $result );
			}
			if ( in_array( $result['code'], array( 'wprm_url_metadata_empty', 'wprm_url_metadata_fetch_failed', 'wprm_url_metadata_provider_failed', 'wprm_url_metadata_challenge', 'wprm_url_metadata_unsupported', 'wprm_url_metadata_redirects', 'wprm_url_metadata_timeout' ), true ) ) {
				set_transient( $failure_key, $result, 'wprm_url_metadata_empty' === $result['code'] ? 5 * MINUTE_IN_SECONDS : MINUTE_IN_SECONDS );
			}
			if ( 'php' === $current ) { $self_hosted_failure = $result; }
		}
		if ( 'auto' === $provider && $self_hosted_failure && isset( $result['provider_used'] ) && 'microlink' === $result['provider_used'] ) {
			/* translators: 1: Self-hosted fetch failure message, 2: Microlink failure message. */
			$result['message'] = sprintf( __( 'Self-hosted fetching: %1$s Microlink: %2$s', 'wp-recipe-maker' ), $self_hosted_failure['message'], $result['message'] );
		}
		return $result;
	}

	private static function set_cooldown( $key, $result ) {
		set_transient( self::cache_key( array( 'cooldown', $key ) ), array( 'until' => time() + $result['retry_after'], 'result' => $result ), $result['retry_after'] );
	}

	public static function cache_key( $parts ) {
		return 'wprm_url_metadata_' . hash_hmac( 'sha256', wp_json_encode( array( get_current_blog_id(), self::CACHE_VERSION, $parts ) ), wp_salt() );
	}

	public static function argument_error( $code, $message ) {
		return new WP_Error( 'wprm_url_metadata_' . $code, $message, array( 'status' => 400 ) );
	}

	public static function failure( $code, $message, $retry_after = 0 ) {
		$result = array( 'success' => false, 'code' => 'wprm_url_metadata_' . $code, 'message' => $message );
		if ( $retry_after > 0 ) {
			$result['retry_after'] = min( DAY_IN_SECONDS, max( 1, (int) $retry_after ) );
		}
		return $result;
	}

	public static function timeout() {
		return self::failure( 'timeout', __( 'Loading details took too long. Try again or enter the details manually.', 'wp-recipe-maker' ) );
	}

	public static function valid_url( $url ) {
		if ( ! is_string( $url ) || '' === $url || strlen( $url ) > 4096 || preg_match( '/[\x00-\x20\x7f\\\\]/', $url ) ) {
			return false;
		}
		$parts = wp_parse_url( $url );
		return $parts && ! empty( $parts['host'] ) && isset( $parts['scheme'] ) && in_array( strtolower( $parts['scheme'] ), array( 'http', 'https' ), true );
	}

	public static function normalize_url( $url ) {
		$p = wp_parse_url( $url );
		return strtolower( $p['scheme'] ) . '://' . strtolower( $p['host'] ) . ( isset( $p['port'] ) ? ':' . $p['port'] : '' ) . ( isset( $p['path'] ) ? $p['path'] : '/' ) . ( isset( $p['query'] ) ? '?' . $p['query'] : '' );
	}

	/** Syntactic policy also used for images, which are not fetched here. */
	public static function public_url( $url ) {
		if ( ! self::valid_url( $url ) ) {
			return false;
		}
		$p = wp_parse_url( $url );
		if ( isset( $p['user'] ) || isset( $p['pass'] ) || ( isset( $p['port'] ) && ! in_array( $p['port'], array( 80, 443 ), true ) ) ) {
			return false;
		}
		$host = strtolower( rtrim( trim( $p['host'], '[]' ), '.' ) );
		if ( preg_match( '/(^|\.)(localhost|local|internal)$/', $host ) || false !== strpos( $host, '%' ) ) {
			return false;
		}
		if ( filter_var( $host, FILTER_VALIDATE_IP ) ) {
			return self::public_ip( $host );
		}
		// Reject ambiguous numeric/hex host forms before a transport normalizes them.
		return false === strpos( $host, ':' ) && ! preg_match( '/^(?:0x[0-9a-f]+|[0-9.]+)$/i', $host ) && false !== strpos( $host, '.' );
	}

	private static function public_ip( $ip ) {
		// Mapped IPv4 and transition/local IPv6 ranges must not bypass IPv4 policy.
		if ( false !== strpos( $ip, ':' ) ) {
			$packed = inet_pton( $ip );
			if ( ! $packed || ( ord( $packed[0] ) & 0xe0 ) !== 0x20 ) {
				return false;
			}
			// Compare packed prefixes so expanded/zero-padded spellings cannot bypass checks.
			$prefix = unpack( 'nfirst/nsecond', $packed );
			if ( 0x2002 === $prefix['first'] || ( 0x2001 === $prefix['first'] && ( $prefix['second'] <= 0x01ff || 0x0db8 === $prefix['second'] ) ) || ( 0x3fff === $prefix['first'] && $prefix['second'] < 0x1000 ) ) {
				return false;
			}
		}
		if ( false === strpos( $ip, ':' ) ) {
			$octets = array_map( 'intval', explode( '.', $ip ) );
			if ( $octets[0] >= 224 || ( 100 === $octets[0] && $octets[1] >= 64 && $octets[1] <= 127 ) || ( 192 === $octets[0] && 0 === $octets[1] && in_array( $octets[2], array( 0, 2 ), true ) ) || ( 198 === $octets[0] && ( in_array( $octets[1], array( 18, 19 ), true ) || ( 51 === $octets[1] && 100 === $octets[2] ) ) ) || ( 203 === $octets[0] && 0 === $octets[1] && 113 === $octets[2] ) ) { return false; }
		}
		return false !== filter_var( $ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE );
	}

	public static function safe_destination( $url ) {
		if ( ! self::public_url( $url ) || ! wp_http_validate_url( $url ) ) {
			return false;
		}
		$host = trim( wp_parse_url( $url, PHP_URL_HOST ), '[]' );
		if ( ! filter_var( $host, FILTER_VALIDATE_IP ) && function_exists( 'dns_get_record' ) ) {
			$records = @dns_get_record( $host, DNS_A + DNS_AAAA );
			foreach ( is_array( $records ) ? $records : array() as $record ) {
				$ip = isset( $record['ip'] ) ? $record['ip'] : ( isset( $record['ipv6'] ) ? $record['ipv6'] : '' );
				if ( $ip && ! self::public_ip( $ip ) ) {
					return false;
				}
			}
		}
		return true;
	}

	/** Resolve relative paths with dot segments without changing encoded paths/queries. */
	public static function resolve_url( $url, $base ) {
		$url = trim( $url );
		$absolute = WP_Http::make_absolute_url( $url, $base );
		if ( ! self::valid_url( $absolute ) ) {
			return '';
		}
		$p = wp_parse_url( $absolute );
		$segments = explode( '/', isset( $p['path'] ) ? $p['path'] : '/' );
		$output = array();
		foreach ( $segments as $segment ) {
			if ( '..' === $segment ) {
				if ( count( $output ) > 1 ) { array_pop( $output ); }
			} elseif ( '.' !== $segment ) {
				$output[] = $segment;
			}
		}
		$path = implode( '/', $output );
		if ( in_array( end( $segments ), array( '.', '..' ), true ) ) { $path .= '/'; }
		return $p['scheme'] . '://' . ( isset( $p['user'] ) ? $p['user'] . '@' : '' ) . $p['host'] . ( isset( $p['port'] ) ? ':' . $p['port'] : '' ) . $path . ( isset( $p['query'] ) ? '?' . $p['query'] : '' );
	}

	public static function normalize_text( $text, $length, $multiline = false ) {
		if ( ! is_string( $text ) ) { return ''; }
		$text = html_entity_decode( $text, ENT_QUOTES | ENT_HTML5, 'UTF-8' );
		$text = $multiline ? sanitize_textarea_field( $text ) : sanitize_text_field( $text );
		$text = html_entity_decode( $text, ENT_QUOTES | ENT_HTML5, 'UTF-8' );
		return html_entity_decode( wp_html_excerpt( esc_html( $text ), $length, '' ), ENT_QUOTES | ENT_HTML5, 'UTF-8' );
	}

	public static function normalize_image( $image, $base ) {
		if ( ! is_string( $image ) || '' === trim( $image ) ) { return ''; }
		$image = self::resolve_url( $image, $base );
		return self::public_url( $image ) ? esc_url_raw( $image ) : '';
	}

	public static function normalize( $data, $base ) {
		$result = array( 'success' => true );
		foreach ( array( 'title' => 500, 'summary' => 5000, 'credit' => 200 ) as $field => $length ) {
			$result[ $field ] = self::normalize_text( isset( $data[ $field ] ) ? $data[ $field ] : '', $length, 'summary' === $field );
		}
		$result['image_url'] = self::normalize_image( isset( $data['image_url'] ) ? $data['image_url'] : '', $base );
		// A publisher name alone is not useful recipe metadata.
		if ( '' === $result['title'] && '' === $result['summary'] && '' === $result['image_url'] ) {
			return self::failure( 'empty', __( 'No details were found. Try another provider or enter the details manually.', 'wp-recipe-maker' ) );
		}
		$result['partial'] = '' === $result['title'] || '' === $result['summary'] || '' === $result['image_url'];
		return $result;
	}
}
