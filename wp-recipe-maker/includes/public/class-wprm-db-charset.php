<?php
/**
 * Store text the database character set cannot hold as numeric HTML entities.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Store text the database character set cannot hold as numeric HTML entities.
 *
 * Databases on utf8/utf8mb3 cannot store emoji, and latin1 cannot store non-Latin
 * text. Depending on where the narrower charset is, MySQL rejects the whole write
 * or silently replaces characters with "?".
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Db_Charset {

	/**
	 * Session charsets of the database connection, cached per request.
	 *
	 * @since 20.0.0
	 * @var array|null
	 */
	private static $session = null;

	/**
	 * Probe results, keyed by charset chain and character.
	 *
	 * @since 20.0.0
	 * @var array
	 */
	private static $storable = array();

	/**
	 * Forget the cached charsets, for when the connection charset changes.
	 *
	 * @since 20.0.0
	 */
	public static function clear_cache() {
		self::$session = null;
		self::$storable = array();
	}

	/**
	 * Character sets a value passes through when it is saved and read.
	 *
	 * A narrower column charset makes wpdb reject the whole write (utf8mb3) or MySQL
	 * replace characters with "?" (latin1). A narrower connection charset makes MySQL
	 * replace them silently.
	 *
	 * @since 20.0.0
	 * @param string $table           Table name.
	 * @param string $column          Column name.
	 * @param bool   $include_results Include the conversion applied when reading the value back.
	 * @return array Charset names in the order a value travels: sent, interpreted, stored, read back.
	 */
	public static function get_storage_charsets( $table, $column, $include_results = true ) {
		global $wpdb;

		if ( empty( $wpdb->is_mysql ) ) {
			return array();
		}

		if ( null === self::$session ) {
			$session = $wpdb->get_row( 'SELECT @@character_set_client AS cs_client, @@character_set_connection AS cs_connection, @@character_set_results AS cs_results', ARRAY_A );
			self::$session = is_array( $session ) ? $session : array();
		}

		$column_charset = $wpdb->get_col_charset( $table, $column );

		$charsets = array(
			isset( self::$session['cs_client'] ) ? self::$session['cs_client'] : '',
			isset( self::$session['cs_connection'] ) ? self::$session['cs_connection'] : '',
			is_string( $column_charset ) ? $column_charset : '',
		);
		if ( $include_results ) {
			$charsets[] = isset( self::$session['cs_results'] ) ? self::$session['cs_results'] : '';
		}
		foreach ( $charsets as $key => $charset ) {
			$charsets[ $key ] = substr( preg_replace( '/[^a-z0-9_]/', '', strtolower( (string) $charset ) ), 0, 32 );
		}

		return array_values( array_filter( $charsets ) );
	}

	/**
	 * How to find the characters a charset chain cannot store.
	 *
	 * @since 20.0.0
	 * @param array $charsets Charsets from get_storage_charsets().
	 * @return string 'none' when everything can be stored, '4byte' when only characters outside
	 *                the Basic Multilingual Plane (emoji) cannot, 'probe' to ask the database.
	 */
	public static function get_mode( $charsets ) {
		$mode = 'none';

		foreach ( $charsets as $charset ) {
			if ( 'utf8mb4' === $charset ) {
				continue;
			}
			if ( in_array( $charset, array( 'utf8', 'utf8mb3' ), true ) ) {
				$mode = '4byte';
				continue;
			}
			return 'probe';
		}

		return $mode;
	}

	/**
	 * Encode the characters that a database column cannot store as numeric entities.
	 *
	 * The result is the same for the same text on the same site, so it can be used both
	 * to store a value and to look it up again. Text that can be stored is returned as is.
	 *
	 * @since 20.0.0
	 * @param mixed  $text   Text to store.
	 * @param string $table  Table name.
	 * @param string $column Column name.
	 * @return mixed
	 */
	public static function encode_unstorable( $text, $table, $column ) {
		if ( ! is_string( $text ) || ! preg_match( '/[^\x00-\x7F]/', $text ) ) {
			return $text;
		}

		$charsets = self::get_storage_charsets( $table, $column );
		$mode = self::get_mode( $charsets );

		if ( 'none' === $mode ) {
			return $text;
		}

		if ( '4byte' === $mode ) {
			// utf8mb3 stores every other character, so this matches what the database would accept.
			$encoded = preg_replace_callback( '/[\x{10000}-\x{10FFFF}]/u', array( __CLASS__, 'numeric_entity_match' ), $text );
			return is_string( $encoded ) ? $encoded : $text;
		}

		if ( false === preg_match_all( '/[^\x00-\x7F]/u', $text, $matches ) ) {
			// Invalid UTF-8: keep the text, so the save fails visibly.
			return $text;
		}

		$unstorable = self::get_unstorable_characters( array_unique( $matches[0] ), $charsets );
		if ( false === $unstorable ) {
			// The database could not tell. Plain ASCII can be stored in any charset.
			return self::encode_non_ascii( $text );
		}

		$entities = array();
		foreach ( $unstorable as $character ) {
			$entities[ $character ] = self::numeric_entity( $character );
		}

		return $entities ? strtr( $text, $entities ) : $text;
	}

	/**
	 * Ask the database which characters cannot survive storage.
	 *
	 * Each distinct character is sent hex-encoded (so the query itself is not altered by
	 * the connection) and converted through the same charsets as a real save.
	 *
	 * @since 20.0.0
	 * @param array $characters Distinct non-ASCII characters.
	 * @param array $charsets   Charsets from get_storage_charsets().
	 * @return array|false Unstorable characters, false when the database could not tell.
	 */
	private static function get_unstorable_characters( $characters, $charsets ) {
		global $wpdb;

		$chain = implode( ',', $charsets );
		if ( ! isset( self::$storable[ $chain ] ) ) {
			self::$storable[ $chain ] = array();
		}

		$unknown = array_values( array_diff( $characters, array_keys( self::$storable[ $chain ] ) ) );

		if ( $unknown ) {
			$suppress = $wpdb->suppress_errors( true );
			foreach ( array_chunk( $unknown, 100 ) as $chunk ) {
				$expressions = array();
				foreach ( $chunk as $character ) {
					$expression = "X'" . bin2hex( $character ) . "'";
					foreach ( $charsets as $charset ) {
						$expression = "CONVERT( $expression USING $charset )";
					}
					// Convert each character on its own: MySQL can drop the rest of a string after an invalid sequence.
					$expressions[] = "IFNULL( HEX( $expression ), '' )";
				}

				$result = $wpdb->get_var( "SELECT CONCAT_WS( ',', " . implode( ', ', $expressions ) . ' )' );
				$results = is_string( $result ) ? explode( ',', $result ) : array();

				if ( count( $results ) !== count( $chunk ) ) {
					$wpdb->suppress_errors( $suppress );
					return false;
				}

				foreach ( $chunk as $index => $character ) {
					self::$storable[ $chain ][ $character ] = strtolower( $results[ $index ] ) === bin2hex( $character );
				}
			}
			$wpdb->suppress_errors( $suppress );
		}

		$unstorable = array();
		foreach ( $characters as $character ) {
			if ( ! self::$storable[ $chain ][ $character ] ) {
				$unstorable[] = $character;
			}
		}

		return $unstorable;
	}

	/**
	 * Encode every non-ASCII character as a numeric entity.
	 *
	 * Entities are plain ASCII, so the result can be stored in any database charset.
	 *
	 * @since 20.0.0
	 * @param string $text Text to encode.
	 * @return string Encoded text, or the text unchanged when it is not valid UTF-8.
	 */
	public static function encode_non_ascii( $text ) {
		return self::encode_characters( $text );
	}

	/**
	 * Encode a string for a storage retry, without changing existing HTML entities.
	 *
	 * @since 20.0.0
	 * @param string $text Text to encode.
	 * @param string $mode 'supplementary' for characters above U+FFFF, 'all' for every non-ASCII character.
	 * @return string
	 */
	public static function encode_characters( $text, $mode = 'all' ) {
		$pattern = 'supplementary' === $mode ? '/[\x{10000}-\x{10FFFF}]/u' : '/[^\x00-\x7F]/u';
		$encoded = preg_replace_callback( $pattern, array( __CLASS__, 'numeric_entity_match' ), $text );
		return is_string( $encoded ) ? $encoded : $text;
	}

	/**
	 * Decode numeric entities for non-ASCII characters, preserving ASCII and legacy C1 references.
	 *
	 * @since 20.0.0
	 * @param string $text         Text with numeric entities.
	 * @param bool   $storage_only Only the lowercase hexadecimal form this class writes.
	 * @return string
	 */
	public static function decode_non_ascii_entities( $text, $storage_only = false ) {
		if ( ! is_string( $text ) || false === strpos( $text, '&#' ) ) {
			return $text;
		}

		$pattern = $storage_only ? '/&#x([0-9a-f]{1,6});/' : '/&#(?:[xX]([0-9a-fA-F]{1,6})|([0-9]{1,7}));/';
		$decoded = preg_replace_callback( $pattern, array( __CLASS__, 'decode_entity' ), $text );

		return is_string( $decoded ) ? $decoded : $text;
	}

	/**
	 * Recover the exact Unicode code point encoded for storage, without HTML's C1 remapping.
	 *
	 * @since 20.0.0
	 * @param array $match Numeric entity match.
	 * @return string
	 */
	private static function decode_entity( $match ) {
		$code = isset( $match[2] ) && '' !== $match[2] ? intval( $match[2] ) : hexdec( $match[1] );

		// Legacy HTML references in the C1 range must not become invisible control characters.
		if ( $code < 0xA0 || $code > 0x10FFFF || ( $code >= 0xD800 && $code <= 0xDFFF ) ) {
			return $match[0];
		}
		if ( $code < 0x800 ) {
			return chr( 0xC0 | ( $code >> 6 ) ) . chr( 0x80 | ( $code & 0x3F ) );
		}
		if ( $code < 0x10000 ) {
			return chr( 0xE0 | ( $code >> 12 ) ) . chr( 0x80 | ( ( $code >> 6 ) & 0x3F ) ) . chr( 0x80 | ( $code & 0x3F ) );
		}
		return chr( 0xF0 | ( $code >> 18 ) ) . chr( 0x80 | ( ( $code >> 12 ) & 0x3F ) ) . chr( 0x80 | ( ( $code >> 6 ) & 0x3F ) ) . chr( 0x80 | ( $code & 0x3F ) );
	}

	/**
	 * Numeric HTML entity for one UTF-8 character, without requiring mbstring.
	 *
	 * @since 20.0.0
	 * @param string $character Single multibyte UTF-8 character.
	 * @return string
	 */
	public static function numeric_entity( $character ) {
		$bytes = array_values( unpack( 'C*', $character ) );
		$code = $bytes[0] & ( 0xFF >> ( count( $bytes ) + 1 ) );
		foreach ( array_slice( $bytes, 1 ) as $byte ) {
			$code = ( $code << 6 ) | ( $byte & 0x3F );
		}
		return '&#x' . dechex( $code ) . ';';
	}

	/**
	 * Numeric entity for a preg match.
	 *
	 * @since 20.0.0
	 * @param array $match Match with the character at index 0.
	 * @return string
	 */
	public static function numeric_entity_match( $match ) {
		return self::numeric_entity( $match[0] );
	}
}
