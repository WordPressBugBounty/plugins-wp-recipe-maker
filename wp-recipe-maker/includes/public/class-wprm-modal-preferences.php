<?php
/**
 * Per-user preferences for the recipe modal.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Per-user preferences for the recipe modal.
 *
 * Only explicit choices are stored; everything else resolves in the modal at render
 * time. See docs/plans/archive/20.0.0-recipe-modal.md, section 6.3, for the data contract.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Modal_Preferences {

	/**
	 * User meta key the preferences are stored in.
	 *
	 * @since 20.0.0
	 */
	const META_KEY = 'wprm_modal_preferences';

	/**
	 * Version of the data contract.
	 *
	 * @since 20.0.0
	 */
	const VERSION = 1;

	/**
	 * Maximum number of entries kept per map or list, to keep the stored value small.
	 *
	 * @since 20.0.0
	 */
	const MAX_ENTRIES = 200;

	/**
	 * Get the stored preferences for a user.
	 *
	 * @since 20.0.0
	 * @param int $user_id User to get the preferences for.
	 * @return array Sanitized preferences with their revision (0 when never saved) and the
	 *               time they were last saved.
	 */
	public static function get( $user_id ) {
		$user_id = intval( $user_id );
		$stored = $user_id ? get_user_meta( $user_id, self::META_KEY, true ) : false;
		$stored = is_array( $stored ) ? $stored : array();

		return array_merge( self::sanitize( $stored ), self::get_meta( $stored ) );
	}

	/**
	 * Replace the stored preferences for a user.
	 *
	 * Every save increases the revision, which the modal uses to tell which copy is newer.
	 * Timestamps alone can't: two saves often happen in the same second.
	 *
	 * @since 20.0.0
	 * @param int   $user_id     User to save the preferences for.
	 * @param mixed $preferences Preferences to store, sanitized before saving.
	 * @return array|false Stored preferences, or false when there is no user.
	 */
	public static function save( $user_id, $preferences ) {
		$user_id = intval( $user_id );

		if ( ! $user_id ) {
			return false;
		}

		$stored = get_user_meta( $user_id, self::META_KEY, true );
		$previous = self::get_meta( is_array( $stored ) ? $stored : array() );

		$sanitized = self::sanitize( is_array( $preferences ) ? $preferences : array() );
		$sanitized['revision'] = $previous['revision'] + 1;
		$sanitized['modified'] = time();

		update_user_meta( $user_id, self::META_KEY, $sanitized );

		return $sanitized;
	}

	/**
	 * Get the revision and modified time of stored preferences.
	 *
	 * @since 20.0.0
	 * @param array $stored Stored preferences.
	 * @return array Revision and modified time, 0 when never saved.
	 */
	private static function get_meta( $stored ) {
		return array(
			'revision' => isset( $stored['revision'] ) ? max( 0, intval( $stored['revision'] ) ) : 0,
			'modified' => isset( $stored['modified'] ) ? max( 0, intval( $stored['modified'] ) ) : 0,
		);
	}

	/**
	 * Sanitize preferences against the data contract. Unknown keys are dropped, unknown
	 * section, tool and field ids are kept because an add-on may be inactive for a while.
	 *
	 * @since 20.0.0
	 * @param array $preferences Preferences to sanitize.
	 * @return array Sanitized preferences, without revision and modified time.
	 */
	public static function sanitize( $preferences ) {
		$preferences = is_array( $preferences ) ? $preferences : array();

		return array(
			'version'               => self::VERSION,
			'base'                  => isset( $preferences['base'] ) && 'everything' === $preferences['base'] ? 'everything' : 'site',
			'sections'              => self::sanitize_map( $preferences, 'sections', array( 'always', 'optional' ) ),
			'tools'                 => self::sanitize_map( $preferences, 'tools', 'boolean' ),
			'fields'                => self::sanitize_map( $preferences, 'fields', array( 'always', 'used' ) ),
			'modes'                 => self::sanitize_map( $preferences, 'modes', 'key' ),
			'dismissed'             => self::sanitize_list( $preferences, 'dismissed' ),
			// Dismissed shared recipe notices: "r<recipe ID>" => number of posts at the time.
			'shared'                => self::sanitize_map( $preferences, 'shared', 'key' ),
		);
	}

	/**
	 * Sanitize a map of ids to values.
	 *
	 * @since 20.0.0
	 * @param array        $preferences All preferences.
	 * @param string       $key         Key of the map to sanitize.
	 * @param array|string $allowed     Allowed values, 'boolean' or 'key' for a sanitized key.
	 * @return array Sanitized map. Empty maps encode as [] in JSON; the modal treats that as {}.
	 */
	private static function sanitize_map( $preferences, $key, $allowed ) {
		$map = isset( $preferences[ $key ] ) && is_array( $preferences[ $key ] ) ? $preferences[ $key ] : array();
		$sanitized = array();

		foreach ( $map as $id => $value ) {
			if ( count( $sanitized ) >= self::MAX_ENTRIES ) {
				break;
			}

			$id = self::sanitize_id( $id );
			if ( '' === $id ) {
				continue;
			}

			if ( 'boolean' === $allowed ) {
				$sanitized[ $id ] = self::to_boolean( $value );
			} elseif ( 'key' === $allowed ) {
				$value = is_scalar( $value ) ? self::sanitize_id( $value ) : '';
				if ( '' !== $value ) {
					$sanitized[ $id ] = $value;
				}
			} elseif ( is_string( $value ) && in_array( $value, $allowed, true ) ) {
				$sanitized[ $id ] = $value;
			}
		}

		return $sanitized;
	}

	/**
	 * Sanitize a list of ids.
	 *
	 * @since 20.0.0
	 * @param array  $preferences All preferences.
	 * @param string $key         Key of the list to sanitize.
	 * @return array Sanitized list without duplicates.
	 */
	private static function sanitize_list( $preferences, $key ) {
		$list = isset( $preferences[ $key ] ) && is_array( $preferences[ $key ] ) ? $preferences[ $key ] : array();
		$sanitized = array();

		foreach ( $list as $id ) {
			if ( count( $sanitized ) >= self::MAX_ENTRIES ) {
				break;
			}

			$id = is_scalar( $id ) ? self::sanitize_id( $id ) : '';
			if ( '' !== $id && ! in_array( $id, $sanitized, true ) ) {
				$sanitized[] = $id;
			}
		}

		return $sanitized;
	}

	/**
	 * Sanitize an id like "instructions", "instructions.inline-ingredients" or "times.custom_time".
	 *
	 * @since 20.0.0
	 * @param mixed $id Id to sanitize.
	 * @return string Sanitized id, empty when invalid.
	 */
	private static function sanitize_id( $id ) {
		$id = (string) $id;

		if ( strlen( $id ) > 100 || ! preg_match( '/^[A-Za-z0-9][A-Za-z0-9_.-]*$/D', $id ) ) {
			return '';
		}

		return $id;
	}

	/**
	 * Interpret a value from JSON or form data as a boolean.
	 *
	 * @since 20.0.0
	 * @param mixed $value Value to interpret.
	 * @return bool
	 */
	private static function to_boolean( $value ) {
		if ( is_string( $value ) ) {
			return in_array( strtolower( $value ), array( '1', 'true', 'on', 'yes' ), true );
		}

		return (bool) $value;
	}
}
