<?php
/**
 * Save post meta on databases that cannot store every character.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Save post meta on databases that cannot store every character.
 *
 * A post meta column or connection that isn't utf8mb4 makes wpdb reject the whole
 * write (utf8/utf8mb3 and emoji) or makes MySQL replace characters with "?" (a
 * narrower connection, or latin1 and non-Latin text). update_post_meta() returns
 * false both for those failures and for unchanged values, so every write is verified
 * by reading it back. Only when that fails, the characters that cannot be stored are
 * saved as numeric HTML entities, which decode() turns back into characters on read.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Meta_Storage {

	/**
	 * Keys inside meta values that are never encoded, because entities would break them.
	 *
	 * @since 20.0.0
	 * @var   array
	 */
	const RAW_VALUE_KEYS = array( 'url', 'link', 'embed', 'author_link', 'video_embed', 'image', 'image_url', 'thumbnail_url', 'thumbnailUrl', 'contentUrl', 'embedUrl', '@id', '@context', '@type', 'suitableForDiet' );

	/**
	 * Meta keys that are never encoded, because entities would break them.
	 *
	 * @since 20.0.0
	 * @var   array
	 */
	const RAW_META_KEYS = array( 'wprm_author_link', 'wprm_video_embed' );

	/**
	 * Whether a field is a URL, embed or identifier that must retain its exact stored text.
	 *
	 * @since 20.0.0
	 * @param string $key Field or meta key.
	 * @return bool
	 */
	public static function is_raw_key( $key ) {
		return in_array( $key, self::RAW_VALUE_KEYS, true ) || in_array( $key, self::RAW_META_KEYS, true );
	}

	/**
	 * Save a single post meta value and verify it was stored.
	 *
	 * @since 20.0.0
	 * @param int    $post_id Post ID.
	 * @param string $key     Meta key.
	 * @param mixed  $value   Meta value, slashed like update_post_meta() expects.
	 * @param array  $args    Optional. 'encode' => false to never encode this value.
	 * @return true|WP_Error
	 */
	public static function update( $post_id, $key, $value, $args = array() ) {
		$failed = self::update_many( $post_id, array( $key => $value ), $args );
		return isset( $failed[ $key ] ) ? $failed[ $key ] : true;
	}

	/**
	 * Save several post meta values and verify they were stored.
	 *
	 * Values are written as is first. Values that don't read back are written again
	 * with only the characters above U+FFFF encoded (enough for utf8/utf8mb3), then
	 * with every non-ASCII character encoded (latin1). Retries and rollback only run
	 * when a narrower charset could explain the mismatch. Rollback compares the
	 * verified row bytes so it cannot overwrite a write made after verification.
	 *
	 * @since 20.0.0
	 * @param int   $post_id Post ID.
	 * @param array $meta    Meta values by key, slashed like update_post_meta() expects.
	 * @param array $args    Optional. 'encode' => false to never encode these values.
	 * @return array WP_Error by meta key for the values that could not be saved.
	 */
	public static function update_many( $post_id, $meta, $args = array() ) {
		global $wpdb;

		$post_id = intval( $post_id );
		$meta = is_array( $meta ) ? $meta : array();
		$encode = ! isset( $args['encode'] ) || false !== $args['encode'];

		if ( ! $post_id || ! $meta ) {
			return array();
		}

		$keys = array_map( 'strval', array_keys( $meta ) );
		$non_ascii = array();
		foreach ( $meta as $key => $value ) {
			if ( 1 === preg_match( '/[^\x00-\x7F]/', (string) maybe_serialize( wp_unslash( $value ) ) ) ) {
				$non_ascii[ $key ] = true;
			}
		}
		$storage_mode = $non_ascii ? WPRM_Db_Charset::get_mode( WPRM_Db_Charset::get_storage_charsets( $wpdb->postmeta, 'meta_value' ) ) : 'none';
		// On utf8mb4 a mismatch cannot be caused by a narrower charset. In particular,
		// a concurrent writer or a lagging replica must never trigger retries or rollback.
		$snapshot = 'none' !== $storage_mode ? self::snapshot( $post_id, array_keys( $non_ascii ) ) : false;

		// Not update_post_meta(), which would save meta for a revision on its parent post.
		foreach ( $meta as $key => $value ) {
			update_metadata( 'post', $post_id, $key, $value );
		}

		$failed = array();
		$observed = null;
		$stored = self::read( $post_id, $keys, $observed );

		foreach ( $meta as $key => $value ) {
			$key = strval( $key );
			$unslashed = wp_unslash( $value );

			if ( self::is_stored( $post_id, $key, $unslashed, $stored ) ) {
				continue;
			}

			$saved = false;
			$charset_failure = 'none' !== $storage_mode && isset( $non_ascii[ $key ] );
			if ( $charset_failure && '4byte' === $storage_mode ) {
				$charset_failure = 1 === preg_match( '/[\x{10000}-\x{10FFFF}]/u', maybe_serialize( $unslashed ) );
			}
			$current = is_array( $observed ) && isset( $observed[ $key ] ) ? array( $key => $observed[ $key ] ) : false;
			if ( $charset_failure && $encode && ! in_array( $key, self::RAW_META_KEYS, true ) ) {
				$attempt = $unslashed;

				foreach ( array( 'supplementary', 'all' ) as $mode ) {
					$encoded = self::encode( $attempt, $mode );

					// Encoding didn't change anything, so writing again won't help. Serialized, because objects are cloned.
					if ( maybe_serialize( $encoded ) === maybe_serialize( $attempt ) ) {
						continue;
					}

					$attempt = $encoded;
					update_metadata( 'post', $post_id, $key, wp_slash( $encoded ) );

					$attempt_stored = self::read( $post_id, array( $key ), $current );
					if ( self::is_stored( $post_id, $key, $encoded, $attempt_stored ) ) {
						$saved = true;
						break;
					}
				}
			}

			if ( ! $saved ) {
				if ( $charset_failure ) {
					// Raw URLs cannot be encoded, but a narrowed connection can still corrupt them.
					// Restore only the row bytes observed at verification, preserving later writes.
					self::restore( $post_id, $snapshot, $key, $current );
				}
				$failed[ $key ] = self::failure( $key, $unslashed, $charset_failure );
			}
		}

		return $failed;
	}

	/**
	 * Store the meta rows for some keys as hex, so a rollback restores the exact bytes.
	 *
	 * Reading through get_post_meta() is not enough: a malformed serialized value
	 * reads as false, and a narrower connection already alters the characters it reads.
	 *
	 * @since 20.0.0
	 * @param int   $post_id Post ID.
	 * @param array $keys    Meta keys.
	 * @return array|false Hex values by meta ID, grouped by meta key. False when this is not a MySQL database.
	 */
	public static function snapshot( $post_id, $keys ) {
		global $wpdb;

		if ( empty( $wpdb->is_mysql ) || ! $keys ) {
			return false;
		}

		$placeholders = implode( ', ', array_fill( 0, count( $keys ), '%s' ) );
		$rows = $wpdb->get_results( $wpdb->prepare( "SELECT meta_id, meta_key, HEX( meta_value ) AS hex_value FROM {$wpdb->postmeta} WHERE post_id = %d AND meta_key IN ( {$placeholders} ) ORDER BY meta_id", array_merge( array( $post_id ), $keys ) ), ARRAY_A );

		if ( ! is_array( $rows ) || ! empty( $wpdb->last_error ) ) {
			return false;
		}

		$snapshot = array_fill_keys( $keys, array() );
		foreach ( $rows as $row ) {
			$snapshot[ $row['meta_key'] ][ intval( $row['meta_id'] ) ] = $row['hex_value'];
		}

		return $snapshot;
	}

	/**
	 * Put back the meta rows of a key stored before a failed save.
	 *
	 * MySQL can accept a write while replacing characters with "?", which leaves a
	 * corrupted value behind. Hex values keep the restore independent of the connection.
	 *
	 * @since 20.0.0
	 * @param int         $post_id  Post ID.
	 * @param array|false $snapshot Snapshot from snapshot().
	 * @param string      $key      Meta key to restore.
	 * @param array|false $observed Row bytes at verification time. Null reads them now for legacy callers.
	 */
	public static function restore( $post_id, $snapshot, $key, $observed = null ) {
		global $wpdb;

		if ( ! is_array( $snapshot ) || ! isset( $snapshot[ $key ] ) ) {
			return;
		}

		$current = null === $observed ? self::snapshot( $post_id, array( $key ) ) : $observed;
		if ( ! is_array( $current ) || ! isset( $current[ $key ] ) ) {
			return;
		}
		if ( is_array( $current ) && $current[ $key ] === $snapshot[ $key ] ) {
			return;
		}

		foreach ( $snapshot[ $key ] as $meta_id => $hex_value ) {
			if ( isset( $current[ $key ][ $meta_id ] ) ) {
				$wpdb->query( $wpdb->prepare( "UPDATE {$wpdb->postmeta} SET meta_value = UNHEX( %s ) WHERE meta_id = %d AND HEX( meta_value ) = %s", $hex_value, $meta_id, $current[ $key ][ $meta_id ] ) );
			}
		}

		// Remove rows the failed save added.
		if ( is_array( $current ) ) {
			foreach ( array_diff( array_keys( $current[ $key ] ), array_keys( $snapshot[ $key ] ) ) as $meta_id ) {
				$wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->postmeta} WHERE meta_id = %d AND HEX( meta_value ) = %s", $meta_id, $current[ $key ][ $meta_id ] ) );
			}
		}

		wp_cache_delete( $post_id, 'post_meta' );
	}

	/**
	 * Encode characters as numeric HTML entities in every string of a value.
	 *
	 * Runs on the unserialized value: changing bytes in a serialized string would
	 * break its stored lengths. URLs and embed codes are never encoded.
	 *
	 * @since 20.0.0
	 * @param mixed  $value Value to encode.
	 * @param string $mode  'supplementary' for characters above U+FFFF only, 'all' for every non-ASCII character.
	 * @return mixed
	 */
	public static function encode( $value, $mode = 'all' ) {
		if ( is_array( $value ) ) {
			foreach ( $value as $key => $child ) {
				if ( ! self::is_raw_key( $key ) ) {
					$value[ $key ] = self::encode( $child, $mode );
				}
			}
		} elseif ( $value instanceof stdClass || $value instanceof WP_Term ) {
			// Like the terms in recipe revisions. Cloned, so cached objects are not changed.
			$value = clone $value;
			foreach ( get_object_vars( $value ) as $key => $child ) {
				if ( ! self::is_raw_key( $key ) ) {
					$value->$key = self::encode( $child, $mode );
				}
			}
		} elseif ( is_string( $value ) ) {
			$value = WPRM_Db_Charset::encode_characters( $value, $mode );
		}

		return $value;
	}

	/**
	 * Decode storage-generated numeric entities in descriptive strings of a value.
	 *
	 * Only lowercase hexadecimal entities for non-ASCII characters are decoded.
	 * URLs, embeds, legacy C1 references and other HTML entities keep their stored meaning.
	 *
	 * @since 20.0.0
	 * @param mixed $value Value to decode.
	 * @return mixed
	 */
	public static function decode( $value, $depth = 0 ) {
		if ( $depth > 32 ) {
			return $value;
		}

		if ( is_array( $value ) ) {
			foreach ( $value as $key => $child ) {
				if ( ! self::is_raw_key( $key ) ) {
					$value[ $key ] = self::decode( $child, $depth + 1 );
				}
			}
		} elseif ( $value instanceof stdClass || $value instanceof WP_Term ) {
			$value = clone $value;
			foreach ( get_object_vars( $value ) as $key => $child ) {
				if ( ! self::is_raw_key( $key ) ) {
					$value->$key = self::decode( $child, $depth + 1 );
				}
			}
		} elseif ( is_string( $value ) && false !== strpos( $value, '&#' ) ) {
			$value = WPRM_Db_Charset::decode_non_ascii_entities( $value, true );
		}

		return $value;
	}

	/**
	 * Decode a stored meta value, unserializing it first when needed.
	 *
	 * @since 20.0.0
	 * @param mixed $value Raw meta value.
	 * @return mixed
	 */
	public static function decode_meta_value( $value ) {
		if ( ! is_string( $value ) || false === strpos( $value, '&#' ) ) {
			return $value;
		}

		if ( is_serialized( $value ) ) {
			$unserialized = @maybe_unserialize( $value );
			return false === $unserialized ? $value : self::decode( $unserialized );
		}

		return self::decode( $value );
	}

	/**
	 * Read an array meta value from its raw stored string, recovering extra serialization layers.
	 *
	 * Other plugins and migrations sometimes save an already serialized string, which
	 * WordPress serializes again. Up to max_extra_layers of those are peeled, without
	 * JSON decoding, length repair or recursion into nested values. Objects are never
	 * instantiated on the first parse: allowed_classes applies before WordPress's own
	 * maybe_unserialize() could run. The result always passes a light shape check for the
	 * field, so consumers never get a value they would crash on.
	 *
	 * $issue is null for a normal value, array( 'status' => 'recovered', 'layers' => n, 'repaired' => bool )
	 * when extra layers were peeled or lengths repaired, and array( 'status' => 'unrecoverable',
	 * 'reason' => too_deep|object|malformed|wrong_type|too_large|shape ) when the value
	 * cannot be used. Unrecoverable values read as an empty array.
	 *
	 * @since 20.0.0
	 * @param mixed  $raw   Raw meta value, as stored in the post meta cache.
	 * @param string $field Field the value belongs to, for its shape check. Like ingredients, equipment or rating.
	 * @param mixed  $issue Receives what was wrong with the value, or null.
	 * @param array  $args  Optional. 'allowed_classes' (default false), 'max_extra_layers' (default 2), 'max_bytes' (default 4 MB) and 'decode' (default true) to decode storage entities.
	 * @return array
	 */
	public static function read_array( $raw, $field, &$issue = null, $args = array() ) {
		$issue = null;
		$args = array_merge( array(
			'allowed_classes' => false,
			'max_extra_layers' => 2,
			'max_bytes' => 4194304,
			'decode' => true,
		), is_array( $args ) ? $args : array() );

		if ( null === $raw || '' === $raw || false === $raw ) {
			return array();
		}

		$layers = 0;
		$repaired = false;
		$reason = false;
		$value = $raw;

		if ( is_string( $raw ) ) {
			$string = trim( $raw );
			$value = @unserialize( $string, array( 'allowed_classes' => $args['allowed_classes'] ) );

			if ( false === $value && 'b:0;' !== $string ) {
				if ( ! is_serialized( $string ) ) {
					// Cut off serialized data, or something else entirely, like JSON or plain text.
					$reason = 1 === preg_match( '/^[aOCsibdN]:/', $string ) ? 'malformed' : 'wrong_type';
				} elseif ( strlen( $string ) > $args['max_bytes'] ) {
					$reason = 'too_large';
				} else {
					// Whitespace and string lengths changed by search-and-replace tools.
					$value = @unserialize( self::repair_lengths( $string ), array( 'allowed_classes' => $args['allowed_classes'] ) );
					$repaired = true;
					if ( false === $value ) {
						$reason = 'malformed';
					}
				}
			}

			// A serialized string inside: peel a few extra layers, nothing more.
			while ( ! $reason && is_string( $value ) ) {
				$string = trim( $value );

				if ( ! is_serialized( $string ) ) {
					$reason = 'wrong_type';
				} elseif ( $layers >= $args['max_extra_layers'] ) {
					$reason = 'too_deep';
				} elseif ( strlen( $string ) > $args['max_bytes'] ) {
					$reason = 'too_large';
				} else {
					$value = @unserialize( $string, array( 'allowed_classes' => $args['allowed_classes'] ) );
					$layers++;
					if ( false === $value && 'b:0;' !== $string ) {
						$reason = 'malformed';
					}
				}
			}
		}

		if ( ! $reason ) {
			if ( is_object( $value ) ) {
				$reason = 'object';
			} elseif ( ! is_array( $value ) ) {
				$reason = 'wrong_type';
			} elseif ( ( ! is_string( $raw ) || $layers || $repaired || 1 === preg_match( '/[;{]\s*[OC]:\d+:"/', $raw ) ) && self::has_disallowed_object( $value, $args['allowed_classes'] ) ) {
				// The pattern can also match text inside a string, so it only decides whether to look closer.
				$reason = 'object';
			} else {
				$value = self::check_shape( $value, $field );
				if ( false === $value ) {
					$reason = 'shape';
				}
			}
		}

		if ( $reason ) {
			$issue = array(
				'status' => 'unrecoverable',
				'reason' => $reason,
			);
			return array();
		}

		if ( $layers || $repaired ) {
			$issue = array(
				'status' => 'recovered',
				'layers' => $layers,
				'repaired' => $repaired,
			);
		}

		// Decode after unwrapping, entities in a serialized string would break its lengths.
		if ( $args['decode'] && is_string( $raw ) && false !== strpos( $raw, '&#' ) ) {
			$value = self::decode( $value );
		}

		return $value;
	}

	/**
	 * Read an array post meta value with read_array(), from the cached raw row.
	 *
	 * Uses the post meta cache WordPress fills for get_post_meta(), so no extra query is
	 * needed, and parses the raw stored string before WordPress could unserialize it.
	 *
	 * @since 20.0.0
	 * @param int    $post_id  Post ID.
	 * @param string $meta_key Meta key.
	 * @param string $field    Field the value belongs to, see read_array().
	 * @param mixed  $issue    Receives what was wrong with the value, or null.
	 * @param array  $args     Optional. See read_array().
	 * @return array
	 */
	public static function read_post_meta_array( $post_id, $meta_key, $field, &$issue = null, $args = array() ) {
		$all = get_post_meta( intval( $post_id ) );
		$raw = is_array( $all ) && isset( $all[ $meta_key ][0] ) ? $all[ $meta_key ][0] : null;

		return self::read_array( $raw, $field, $issue, $args );
	}

	/**
	 * Keep the exact stored bytes of a meta key before a save replaces a value that could not be read.
	 *
	 * Every row of the key is stored as hex (base64 of the cached raw string when this is not
	 * a MySQL database) in a new row of the backup key, which is read back to verify it.
	 * Backup keys start with an underscore, so they stay private and out of recipe versions.
	 *
	 * @since 20.0.0
	 * @param int    $post_id    Post ID.
	 * @param string $meta_key   Meta key to back up.
	 * @param string $backup_key Meta key for the backup, like _wprm_unreadable_ingredients.
	 * @return true|WP_Error
	 */
	public static function backup( $post_id, $meta_key, $backup_key ) {
		global $wpdb;

		$post_id = intval( $post_id );

		if ( ! empty( $wpdb->is_mysql ) ) {
			$snapshot = self::snapshot( $post_id, array( $meta_key ) );
			if ( ! is_array( $snapshot ) || empty( $snapshot[ $meta_key ] ) ) {
				return new WP_Error( 'wprm_meta_backup_failed', __( 'This field could not be read and its stored value could not be backed up, so it was not replaced.', 'wp-recipe-maker' ), array( 'key' => $meta_key ) );
			}

			$backup = array(
				'format' => 'hex',
				'rows' => array_values( $snapshot[ $meta_key ] ),
			);
		} else {
			$all = get_post_meta( $post_id );
			$rows = is_array( $all ) && isset( $all[ $meta_key ] ) ? array_map( 'base64_encode', array_map( 'strval', $all[ $meta_key ] ) ) : array();
			if ( ! $rows ) {
				return new WP_Error( 'wprm_meta_backup_failed', __( 'This field could not be read and its stored value could not be backed up, so it was not replaced.', 'wp-recipe-maker' ), array( 'key' => $meta_key ) );
			}

			$backup = array(
				'format' => 'base64',
				'rows' => $rows,
			);
		}

		$backup['meta_key'] = $meta_key;
		$backup['time'] = time();

		// A new row, so earlier backups are kept. The value is ASCII only, any charset stores it.
		$meta_id = add_metadata( 'post', $post_id, $backup_key, wp_slash( $backup ) );
		$stored = $meta_id ? $wpdb->get_var( $wpdb->prepare( "SELECT meta_value FROM {$wpdb->postmeta} WHERE meta_id = %d", $meta_id ) ) : null;

		if ( ! $meta_id || maybe_serialize( $backup ) !== $stored ) {
			return new WP_Error( 'wprm_meta_backup_failed', __( 'This field could not be read and its stored value could not be backed up, so it was not replaced.', 'wp-recipe-maker' ), array( 'key' => $meta_key ) );
		}

		return true;
	}

	/**
	 * Remove stored meta rows directly without invoking WordPress's unserialize() comparison.
	 *
	 * Called only after backup() verified a copy of an unreadable row, so the replacement
	 * write inserts cleanly without passing the old untrusted bytes through maybe_unserialize().
	 *
	 * @since 20.0.0
	 * @param int    $post_id  Post ID.
	 * @param string $meta_key Meta key to remove.
	 */
	public static function delete_raw_rows( $post_id, $meta_key ) {
		global $wpdb;

		$post_id = intval( $post_id );
		if ( ! $post_id || '' === (string) $meta_key ) {
			return false;
		}

		if ( ! empty( $wpdb->postmeta ) ) {
			$deleted = $wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->postmeta} WHERE post_id = %d AND meta_key = %s", $post_id, $meta_key ) );
			if ( false === $deleted || ! empty( $wpdb->last_error ) ) {
				return false;
			}
		} else {
			if ( ! delete_metadata( 'post', $post_id, $meta_key ) ) {
				return false;
			}
		}

		wp_cache_delete( $post_id, 'post_meta' );
		return true;
	}

	/**
	 * Log a stored array value that needed recovery or could not be read, when debugging.
	 *
	 * @since 20.0.0
	 * @param int        $post_id Post ID.
	 * @param string     $field   Field.
	 * @param array|null $issue   Issue from read_array().
	 */
	public static function log_issue( $post_id, $field, $issue ) {
		if ( $issue && class_exists( 'WPRM_Debug' ) && WPRM_Debug::debugging() ) {
			WPRM_Debug::log( 'meta', 'Post ' . intval( $post_id ) . ' ' . $field . ': ' . wp_json_encode( $issue ) );
		}
	}

	/**
	 * Fix the whitespace and string lengths of a serialized value.
	 *
	 * @since 20.0.0
	 * @param string $serialized Serialized value.
	 * @return string
	 */
	private static function repair_lengths( $serialized ) {
		$serialized = preg_replace( '/\s+/', ' ', $serialized );

		return preg_replace_callback( '!s:(\d+):"(.*?)";!', function( $match ) {
			return intval( $match[1] ) === strlen( $match[2] ) ? $match[0] : 's:' . strlen( $match[2] ) . ':"' . $match[2] . '";';
		}, $serialized );
	}

	/**
	 * Whether a value holds an object of a class that isn't allowed, at any depth.
	 *
	 * @since 20.0.0
	 * @param mixed      $value           Value to check.
	 * @param array|bool $allowed_classes Allowed classes, like unserialize() takes them.
	 * @return bool
	 */
	private static function has_disallowed_object( $value, $allowed_classes, $depth = 0, &$visited = array() ) {
		if ( $depth > 32 ) {
			return true;
		}

		if ( is_object( $value ) ) {
			if ( true === $allowed_classes ) {
				if ( $value instanceof __PHP_Incomplete_Class ) {
					return true;
				}
			} elseif ( ! is_array( $allowed_classes ) || ! in_array( get_class( $value ), $allowed_classes, true ) ) {
				// Blocked classes unserialize as __PHP_Incomplete_Class, which is never in the list.
				return true;
			}

			$object_id = function_exists( 'spl_object_id' ) ? spl_object_id( $value ) : spl_object_hash( $value );
			if ( isset( $visited[ $object_id ] ) ) {
				return false;
			}
			$visited[ $object_id ] = true;

			foreach ( get_object_vars( $value ) as $child ) {
				if ( self::has_disallowed_object( $child, $allowed_classes, $depth + 1, $visited ) ) {
					return true;
				}
			}

			return false;
		}

		if ( is_array( $value ) ) {
			foreach ( $value as $child ) {
				if ( self::has_disallowed_object( $child, $allowed_classes, $depth + 1, $visited ) ) {
					return true;
				}
			}
		}

		return false;
	}

	/**
	 * Check the shape a field needs, so code using it cannot crash.
	 *
	 * @since 20.0.0
	 * @param array  $value Value to check.
	 * @param string $field Field the value belongs to.
	 * @return array|false Value, with missing group rows added, or false when the shape is wrong.
	 */
	private static function check_shape( $value, $field ) {
		if ( ! $value ) {
			return $value;
		}

		switch ( $field ) {
			case 'ingredients':
			case 'instructions':
				foreach ( $value as $index => $group ) {
					if ( ! is_array( $group ) ) {
						return false;
					}
					if ( ! array_key_exists( $field, $group ) ) {
						// Legacy groups without rows.
						$value[ $index ][ $field ] = array();
						continue;
					}
					if ( ! is_array( $group[ $field ] ) ) {
						return false;
					}
					foreach ( $group[ $field ] as $row ) {
						if ( ! is_array( $row ) ) {
							return false;
						}
					}
				}
				break;
			case 'equipment':
				// List items aren't checked here: WPRM_List::items() drops rows that aren't arrays and keeps the rest.
				foreach ( $value as $row ) {
					if ( ! is_array( $row ) ) {
						return false;
					}
				}
				break;
			case 'servings_advanced':
			case 'nutrition':
				foreach ( $value as $child ) {
					if ( null !== $child && ! is_scalar( $child ) ) {
						return false;
					}
				}
				break;
			case 'checks_set_aside':
				foreach ( $value as $child ) {
					if ( ! is_scalar( $child ) ) {
						return false;
					}
				}
				break;
			case 'rating':
				if ( ! array_key_exists( 'count', $value ) ) {
					return false;
				}
				break;
			case 'video_metadata':
				if ( ! array_key_exists( 'main', $value ) || ! array_key_exists( 'instructions', $value ) ) {
					return false;
				}
				if ( false !== $value['main'] && ! is_array( $value['main'] ) ) {
					return false;
				}
				if ( ! is_array( $value['instructions'] ) ) {
					return false;
				}
				foreach ( $value['instructions'] as $group ) {
					if ( ! is_array( $group ) ) {
						return false;
					}
					foreach ( $group as $step ) {
						if ( false !== $step && ! is_array( $step ) ) {
							return false;
						}
					}
				}
				break;
			case 'revision':
				if ( array_values( $value ) === $value ) {
					return false;
				}
				break;
		}

		return $value;
	}

	/**
	 * Read the stored meta values of some keys, bypassing the cache.
	 *
	 * @since 20.0.0
	 * @param int         $post_id  Post ID.
	 * @param array       $keys     Meta keys.
	 * @param array|false $snapshot Receives row bytes from the same verification read.
	 * @return array First stored value by meta key, keys without a stored row are left out.
	 */
	private static function read( $post_id, $keys, &$snapshot = null ) {
		global $wpdb;

		wp_cache_delete( $post_id, 'post_meta' );

		$placeholders = implode( ', ', array_fill( 0, count( $keys ), '%s' ) );
		$hex_column = ! empty( $wpdb->is_mysql ) ? ', HEX( meta_value ) AS hex_value' : '';
		$rows = $wpdb->get_results( $wpdb->prepare( "SELECT meta_id, meta_key, meta_value{$hex_column} FROM {$wpdb->postmeta} WHERE post_id = %d AND meta_key IN ( {$placeholders} ) ORDER BY meta_id", array_merge( array( $post_id ), $keys ) ), ARRAY_A );
		$snapshot = $hex_column ? array_fill_keys( $keys, array() ) : false;

		$stored = array();
		if ( is_array( $rows ) ) {
			foreach ( $rows as $row ) {
				if ( is_array( $snapshot ) ) {
					$snapshot[ $row['meta_key'] ][ intval( $row['meta_id'] ) ] = $row['hex_value'];
				}
				if ( ! array_key_exists( $row['meta_key'], $stored ) ) {
					$stored[ $row['meta_key'] ] = $row['meta_value'];
				}
			}
		}

		return $stored;
	}

	/**
	 * Whether the stored value matches what update_post_meta() was asked to store.
	 *
	 * @since 20.0.0
	 * @param int    $post_id Post ID.
	 * @param string $key     Meta key.
	 * @param mixed  $value   Unslashed value.
	 * @param array  $stored  Stored values from read().
	 * @return bool
	 */
	private static function is_stored( $post_id, $key, $value, $stored ) {
		if ( ! array_key_exists( $key, $stored ) ) {
			return false;
		}

		// Same steps update_metadata() takes before writing.
		$expected = maybe_serialize( sanitize_meta( $key, $value, 'post', get_post_type( $post_id ) ) );

		return (string) $expected === (string) $stored[ $key ];
	}

	/**
	 * Error for a meta value that could not be saved.
	 *
	 * @since 20.0.0
	 * @param string $key             Meta key.
	 * @param mixed  $value           Unslashed value that failed.
	 * @param bool   $charset_failure Whether a narrower charset could explain the failure.
	 * @return WP_Error
	 */
	private static function failure( $key, $value, $charset_failure = false ) {
		$unsupported = $charset_failure && 1 === preg_match( '/[^\x00-\x7F]/', maybe_serialize( $value ) );

		return new WP_Error(
			$unsupported ? 'wprm_meta_unsupported_characters' : 'wprm_meta_not_saved',
			$unsupported ? __( 'This field contains characters the database could not store. Converting the database tables and connection to utf8mb4 fixes this.', 'wp-recipe-maker' ) : __( 'This field could not be saved in the database.', 'wp-recipe-maker' ),
			array( 'key' => $key )
		);
	}
}
