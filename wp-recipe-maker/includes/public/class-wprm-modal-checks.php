<?php
/**
 * What the recipe editor's Checks look at on this site.
 *
 * Administrators choose which fields every recipe should have, and whether Google's recipe
 * results are checked at all (docs/plans/archive/20.0.0-recipe-modal.md, section 9.2). The editor
 * works the checks out itself; this class only keeps the choices.
 *
 * Stored is only what differs from the default of a row, plus the Google switch:
 * { google: bool, fields: { id: bool }, modified: int }. A row's default is on when Google
 * checks are on and Google asks for that field, off otherwise.
 *
 * Check ids: a field ("name", "image", "pin_image", "calories"), a feature a recipe uses
 * ("ingredient_links", "unit_conversion", "products", "step_images", "associated_ingredients",
 * "inline_ingredients", "nutrition_facts"), or a kind and a key
 * ("category:course", "custom:wine_pairing"). Recipes keep the ids they set aside in
 * checks_set_aside.
 *
 * @since 20.0.0
 * @package WP_Recipe_Maker
 */
class WPRM_Modal_Checks {
	const OPTION = 'wprm_modal_checks';
	const MAX_IDS = 200;

	/**
	 * Whether a check id is well formed.
	 *
	 * @param mixed $id Untrusted id.
	 * @return bool
	 */
	public static function is_id( $id ) {
		return is_string( $id ) && strlen( $id ) <= 100 && 1 === preg_match( '/^[a-z][a-z0-9_]*(?::[a-z0-9_-]+)?$/D', $id );
	}

	/**
	 * A boolean from JSON or form data, null for anything else.
	 *
	 * @param mixed $value Untrusted value.
	 * @return bool|null
	 */
	private static function to_boolean( $value ) {
		if ( is_bool( $value ) ) {
			return $value;
		}
		if ( 1 === $value || '1' === $value || 'true' === $value ) {
			return true;
		}
		if ( 0 === $value || '0' === $value || 'false' === $value ) {
			return false;
		}
		return null;
	}

	/**
	 * Keep the Google switch and well-formed choices; ignore everything else.
	 *
	 * @param mixed $checks Untrusted choices.
	 * @return array { google, fields }
	 */
	public static function sanitize( $checks ) {
		$checks = is_array( $checks ) ? $checks : array();
		$google = isset( $checks['google'] ) ? self::to_boolean( $checks['google'] ) : null;

		$fields = array();
		if ( isset( $checks['fields'] ) && is_array( $checks['fields'] ) ) {
			foreach ( $checks['fields'] as $id => $value ) {
				if ( count( $fields ) >= self::MAX_IDS ) {
					break;
				}
				$value = self::to_boolean( $value );
				if ( null !== $value && self::is_id( $id ) ) {
					$fields[ $id ] = $value;
				}
			}
		}

		return array(
			'google' => null === $google ? true : $google,
			'fields' => $fields,
		);
	}

	/**
	 * Check ids a recipe sets aside, as stored with the recipe.
	 *
	 * @param mixed $ids Untrusted list.
	 * @return array Unique valid ids.
	 */
	public static function sanitize_ids( $ids ) {
		$sanitized = array();
		foreach ( is_array( $ids ) ? $ids : array() as $id ) {
			if ( count( $sanitized ) >= self::MAX_IDS ) {
				break;
			}
			if ( self::is_id( $id ) && ! in_array( $id, $sanitized, true ) ) {
				$sanitized[] = $id;
			}
		}
		return $sanitized;
	}

	/** @return bool Whether the site changed anything. */
	public static function exists() {
		return null !== get_option( self::OPTION, null );
	}

	/** @return array The site's choices; Google on and no fields when unset. */
	public static function get() {
		$stored = get_option( self::OPTION, null );
		$checks = self::sanitize( $stored );
		$checks['modified'] = is_array( $stored ) && isset( $stored['modified'] ) ? max( 0, intval( $stored['modified'] ) ) : 0;
		return $checks;
	}

	/**
	 * Store the site's choices. The editor sends only what differs from the defaults.
	 *
	 * @param mixed $checks Choices to sanitize.
	 * @return array|WP_Error Stored choices, or an error if storing failed.
	 */
	public static function save( $checks ) {
		$sanitized = self::sanitize( $checks );
		$sanitized['modified'] = time();
		update_option( self::OPTION, $sanitized, false );
		if ( $sanitized !== self::get() ) {
			return new WP_Error( 'wprm_modal_checks_not_saved', __( 'What to check could not be saved.', 'wp-recipe-maker' ), array( 'status' => 500 ) );
		}
		return $sanitized;
	}

	/** @return array|WP_Error The defaults, after removing the site's choices. */
	public static function clear() {
		delete_option( self::OPTION );
		if ( self::exists() ) {
			return new WP_Error( 'wprm_modal_checks_not_cleared', __( 'What to check could not be reset.', 'wp-recipe-maker' ), array( 'status' => 500 ) );
		}
		return self::get();
	}
}
