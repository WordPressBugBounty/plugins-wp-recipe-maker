<?php
/**
 * Saving from the Settings page: only changed settings, with conflict detection.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/settings
 */

/**
 * Saving from the Settings page (docs/plans/archive/20.0.0-settings-page.md, section 3.8).
 *
 * The page sends only the settings it changed, with the value it based each change on. The
 * stored settings are read again right before writing: a setting someone else saved in the
 * meantime is a conflict, which the person decides; every other setting saved elsewhere is
 * kept. Also the import preview (section 3.9).
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/settings
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Settings_Save {

	/**
	 * Sources a save from the Settings page can have, with their History label.
	 *
	 * @since    20.0.0
	 * @return   array
	 */
	private static function sources() {
		return array( 'page', 'import', 'reset', 'restore' );
	}

	/**
	 * Setting ids the Settings page leaves out: groups marked hidden are edited on their own page.
	 *
	 * @since    20.0.0
	 * @return   array
	 */
	public static function get_hidden_ids() {
		return WPRM_Settings::get_hidden_setting_ids();
	}

	/**
	 * The settings as stored right now (not the copy this request loaded earlier), with the
	 * wprm_settings filter applied and defaults for missing keys: what the page shows.
	 *
	 * @since    20.0.0
	 * @return   array
	 */
	public static function get_fresh_settings() {
		wp_cache_delete( 'wprm_settings', 'options' );
		wp_cache_delete( 'alloptions', 'options' );
		wp_cache_delete( 'notoptions', 'options' );
		$stored = get_option( 'wprm_settings', array() );
		$stored = is_array( $stored ) ? $stored : array();
		$filtered = apply_filters( 'wprm_settings', $stored );

		return array_merge( WPRM_Settings::get_defaults(), is_array( $filtered ) ? $filtered : $stored );
	}

	/**
	 * All settings for the page, without the hidden ones.
	 *
	 * @since    20.0.0
	 * @return   array
	 */
	public static function get_page_settings() {
		$settings = WPRM_Settings::get_settings_with_defaults();
		return array_diff_key( $settings, array_flip( self::get_hidden_ids() ) );
	}

	/**
	 * Whether two values are the same, the way the page compares them.
	 *
	 * @since    20.0.0
	 * @param    mixed $a Value.
	 * @param    mixed $b Value.
	 * @return   bool
	 */
	public static function same( $a, $b ) {
		return wp_json_encode( $a ) === wp_json_encode( $b );
	}

	/**
	 * Split the requested changes into the ones the page may write and the ones it skips, with
	 * the reason: unknown (not a setting here), hidden (edited on its own page) or edition (a
	 * setting of a higher edition, whose stored value is kept).
	 *
	 * @since    20.0.0
	 * @param    array $values id => value.
	 * @return   array { allowed: id => value, skipped: [ { id, reason } ] }
	 */
	public static function split_allowed( $values ) {
		$result = array(
			'allowed' => array(),
			'skipped' => array(),
		);
		if ( ! is_array( $values ) ) {
			return $result;
		}

		$details = WPRM_Settings::get_details();
		$hidden = array_flip( self::get_hidden_ids() );
		$required = WPRM_Settings_Editions::get_site_required_map();
		$active = WPRM_Settings_Editions::get_active();

		foreach ( $values as $id => $value ) {
			$id = (string) $id;

			if ( ! WPRM_Settings_Editions::includes( isset( $required[ $id ] ) ? $required[ $id ] : false, $active ) ) {
				$result['skipped'][] = array( 'id' => $id, 'reason' => 'edition', 'edition' => $required[ $id ] );
			} elseif ( ! isset( $details[ $id ] ) || ! isset( $details[ $id ]['type'] ) || 'button' === $details[ $id ]['type'] ) {
				$result['skipped'][] = array( 'id' => $id, 'reason' => 'unknown' );
			} elseif ( isset( $hidden[ $id ] ) ) {
				$result['skipped'][] = array( 'id' => $id, 'reason' => 'hidden' );
			} else {
				$result['allowed'][ $id ] = $value;
			}
		}
		return $result;
	}

	/**
	 * A value the page can send back to say which value it showed, without the value itself:
	 * a conflict over a key never sends the other person's key to the page.
	 *
	 * @since    20.0.0
	 * @param    mixed $value Value.
	 * @return   string
	 */
	public static function token( $value ) {
		return wp_hash( 'wprm_settings_seen|' . wp_json_encode( $value ) );
	}

	/**
	 * The stored settings with defaults and the wprm_settings filter, as the page shows them.
	 *
	 * @since    20.0.0
	 * @param    array $stored Stored settings.
	 * @return   array
	 */
	private static function with_defaults( $stored ) {
		$filtered = apply_filters( 'wprm_settings', $stored );
		return array_merge( WPRM_Settings::get_defaults(), is_array( $filtered ) ? $filtered : $stored );
	}

	/**
	 * Save changed settings (section 3.8).
	 *
	 * Holds the settings lock from reading the stored settings until History has its entry, so
	 * the conflict check, the merge, the write and History never interleave with another save.
	 *
	 * A conflict is a changed setting whose stored value is no longer the value the page based
	 * the change on. The person chooses: "theirs" drops the change; "mine" saves it only while
	 * the stored value is still the one the conflict dialog showed (resolve[id] = { choice: mine,
	 * seen: token }), otherwise it is a conflict again with the newer value.
	 *
	 * @since    20.0.0
	 * @param    array  $changes id => new value.
	 * @param    array  $base    id => value the page based the change on.
	 * @param    array  $resolve id => theirs | { choice: mine, seen: token from the conflict }.
	 * @param    string $source  page, import, reset or restore (Undo after a save is a restore).
	 * @param    string $label   Label for History, like the import file name.
	 * @return   array|WP_Error { settings, entry, written, unchanged, refused, skipped, history_status }, a wprm_settings_conflict error with the conflicts, or why nothing was saved.
	 */
	public static function save( $changes, $base, $resolve = array(), $source = 'page', $label = '' ) {
		$split = self::split_allowed( $changes );
		$changes = $split['allowed'];
		$skipped = $split['skipped'];
		$base = is_array( $base ) ? $base : array();
		$resolve = is_array( $resolve ) ? $resolve : array();
		$source = in_array( $source, self::sources(), true ) ? $source : 'page';
		$refused = array();

		// What each change becomes once sanitized: a value the sanitizer drops is refused.
		$sanitized = self::sanitize_quietly( $changes );
		foreach ( array_keys( $changes ) as $id ) {
			if ( ! array_key_exists( $id, $sanitized ) ) {
				$refused[] = array( 'id' => $id, 'reason' => 'invalid' );
				unset( $changes[ $id ] );
			}
		}

		$lock = WPRM_Settings_Lock::lock_settings();
		if ( is_wp_error( $lock ) ) {
			return $lock;
		}

		try {
			$stored_before = WPRM_Settings_Lock::load_stored_settings();
			if ( is_wp_error( $stored_before ) ) {
				return $stored_before;
			}
			$fresh = self::with_defaults( $stored_before );
			$secrets = array_flip( WPRM_Settings_Secrets::get_ids() );
			$conflicts = array();

			foreach ( $changes as $id => $value ) {
				// "Use theirs" is a decision to leave this setting alone: honoured first, even when
				// the stored value has changed again since, back to the base value or elsewhere (R3-5).
				$choice = isset( $resolve[ $id ] ) ? $resolve[ $id ] : '';
				if ( 'theirs' === $choice || ( is_array( $choice ) && isset( $choice['choice'] ) && 'theirs' === $choice['choice'] ) ) {
					unset( $changes[ $id ] );
					continue;
				}

				if ( ! array_key_exists( $id, $base ) || ! array_key_exists( $id, $fresh ) ) {
					continue;
				}

				$theirs = $fresh[ $id ];
				if ( self::same( $theirs, $base[ $id ] ) || self::same( $theirs, $value ) || self::same( $theirs, $sanitized[ $id ] ) ) {
					continue;
				}
				if ( is_array( $choice ) && isset( $choice['choice'], $choice['seen'] ) && 'mine' === $choice['choice'] && hash_equals( self::token( $theirs ), (string) $choice['seen'] ) ) {
					// Still the value the person saw when choosing theirs over it.
					continue;
				}

				$entry = WPRM_Settings_History::get_last_change_of( $id );
				$conflict = array(
					'id' => $id,
					'token' => self::token( $theirs ),
					'user' => $entry && ! empty( $entry['user_name'] ) ? $entry['user_name'] : '',
					'time' => $entry ? (int) $entry['time'] : 0,
					'secret' => isset( $secrets[ $id ] ),
				);
				if ( ! isset( $secrets[ $id ] ) ) {
					// Keys: who changed it and when, never the key.
					$conflict['theirs'] = $theirs;
					$conflict['mine'] = $value;
				}
				$conflicts[] = $conflict;
			}

			if ( $conflicts ) {
				return new WP_Error(
					'wprm_settings_conflict',
					__( 'Someone else changed one of these settings while you were editing.', 'wp-recipe-maker' ),
					array(
						'status' => 409,
						'conflicts' => $conflicts,
						'skipped' => $skipped,
						'refused' => $refused,
					)
				);
			}

			$entry_id = false;
			$history_failed = false;
			$written = array();
			$unchanged = array();
			if ( $changes ) {
				WPRM_Settings_History::set_context( array(
					'source' => $source,
					'label' => $label,
				) );

				try {
					WPRM_Settings::update_settings(
						$changes,
						array(
							'log_change' => true,
							'source' => 'settings_page',
						)
					);
				} finally {
					$entry_id = WPRM_Settings_History::get_last_entry_id();
					$history_failed = WPRM_Settings_History::last_record_failed();
					WPRM_Settings_History::clear_context();
				}

				// What the database holds now decides, per setting, what was written.
				$stored_after = WPRM_Settings_Lock::load_stored_settings();
				$stored_after = is_wp_error( $stored_after ) ? $stored_before : $stored_after;
				$defaults = WPRM_Settings::get_defaults();
				$error = method_exists( 'WPRM_Settings', 'get_last_update_error' ) ? WPRM_Settings::get_last_update_error() : false;

				foreach ( $changes as $id => $value ) {
					$default = array_key_exists( $id, $defaults ) ? $defaults[ $id ] : null;
					$after = array_key_exists( $id, $stored_after ) ? $stored_after[ $id ] : $default;
					$before = array_key_exists( $id, $stored_before ) ? $stored_before[ $id ] : $default;

					if ( self::same( $after, $sanitized[ $id ] ) ) {
						$written[ $id ] = $after;
						if ( self::same( $before, $after ) ) {
							// It already had this value: stored as asked, but nothing changed.
							$unchanged[] = $id;
						}
					} elseif ( ! $error && ! self::same( $after, $before ) ) {
						// A wprm_settings_update callback stored it in its own form.
						$written[ $id ] = $after;
					} else {
						$refused[] = array(
							'id' => $id,
							'reason' => $error ? $error->get_error_code() : 'not_written',
						);
					}
				}

				if ( ! $written && is_wp_error( $error ) && 'wprm_settings_busy' === $error->get_error_code() ) {
					// The lock was lost before the write (see WPRM_Settings_Lock::verify_held()): nothing was saved.
					return $error;
				}
			}
		} finally {
			WPRM_Settings_Lock::unlock_settings( $lock );
		}

		$entry = $entry_id ? WPRM_Settings_History::get_entry( $entry_id ) : false;
		$changed = count( $written ) - count( $unchanged );

		return array(
			'settings' => self::get_page_settings(),
			'entry' => $entry ? $entry : false,
			// Stored as asked, id => value; the ids in unchanged already had that value.
			'written' => (object) $written,
			'unchanged' => $unchanged,
			'refused' => $refused,
			'skipped' => $skipped,
			// recorded, failed (the settings changed, History has no entry for it) or none (nothing changed).
			'history_status' => $entry ? 'recorded' : ( $changed > 0 || $history_failed ? 'failed' : 'none' ),
		);
	}

	/**
	 * Sanitize settings without registering WPML strings (nothing is saved).
	 *
	 * @since    20.0.0
	 * @param    array $settings id => value.
	 * @return   array
	 */
	public static function sanitize_quietly( $settings ) {
		global $wp_filter;

		$hook = 'wpml_register_single_string';
		$original = isset( $wp_filter[ $hook ] ) ? $wp_filter[ $hook ] : null;
		unset( $wp_filter[ $hook ] );

		try {
			return WPRM_Settings::sanitize_settings( $settings );
		} finally {
			if ( null !== $original ) {
				$wp_filter[ $hook ] = $original; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
			}
		}
	}

	/**
	 * What an import would change. Nothing is written.
	 *
	 * @since    20.0.0
	 * @param    array $file_settings The settings of the file.
	 * @return   array { changes: [ { id, current, incoming } ], same, left_out: [ { id, reason } ], choices: [ { id, reason, current, incoming, text } ] }
	 */
	public static function import_preview( $file_settings ) {
		$result = array(
			'changes' => array(),
			'same' => 0,
			'left_out' => array(),
			'choices' => array(),
		);

		if ( ! is_array( $file_settings ) ) {
			return $result;
		}

		if ( ! class_exists( 'WPRM_Tools_Settings_Transfer' ) ) {
			require_once WPRM_DIR . 'includes/admin/tools/class-wprm-tools-settings-transfer.php';
		}

		$details = WPRM_Settings::get_details();
		$never = array_flip( WPRM_Settings_Secrets::get_never_imported_ids() );
		$hidden = array_flip( self::get_hidden_ids() );
		$current = self::get_page_settings();
		$required = WPRM_Settings_Editions::get_site_required_map();
		$active = WPRM_Settings_Editions::get_active();

		foreach ( $file_settings as $id => $value ) {
			$id = (string) $id;

			if ( isset( $never[ $id ] ) ) {
				$result['left_out'][] = array( 'id' => $id, 'reason' => 'secret' );
				continue;
			}
			if ( ! WPRM_Settings_Editions::includes( isset( $required[ $id ] ) ? $required[ $id ] : false, $active ) ) {
				// Not active on this edition: its stored value stays as it is.
				$result['left_out'][] = array( 'id' => $id, 'reason' => 'edition', 'edition' => $required[ $id ] );
				continue;
			}
			if ( ! isset( $details[ $id ] ) || ( isset( $details[ $id ]['type'] ) && 'button' === $details[ $id ]['type'] ) ) {
				$result['left_out'][] = array( 'id' => $id, 'reason' => 'unknown' );
				continue;
			}
			if ( isset( $hidden[ $id ] ) ) {
				$result['left_out'][] = array( 'id' => $id, 'reason' => 'hidden' );
				continue;
			}

			try {
				$sanitized = self::sanitize_quietly( array( $id => $value ) );
			} catch ( \Throwable $e ) {
				// A value of the wrong kind in a hand-edited file (text where a list belongs): left out, the rest is still shown.
				$sanitized = array();
			}
			if ( ! array_key_exists( $id, $sanitized ) ) {
				$result['left_out'][] = array( 'id' => $id, 'reason' => 'invalid' );
				continue;
			}
			$incoming = $sanitized[ $id ];

			// Templates and recipes that do not exist on this site: the person chooses.
			list( $checked, $warnings ) = WPRM_Tools_Settings_Transfer::validate_template_settings( array( $id => $incoming ) );
			if ( ! array_key_exists( $id, $checked ) ) {
				$result['choices'][] = array(
					'id' => $id,
					'reason' => 'dropdownRecipe' === $details[ $id ]['type'] ? 'recipe' : 'template',
					'current' => isset( $current[ $id ] ) ? $current[ $id ] : null,
					'incoming' => $incoming,
					'text' => $warnings ? wp_strip_all_tags( $warnings[0] ) : '',
				);
				continue;
			}

			if ( array_key_exists( $id, $current ) && self::same( $current[ $id ], $incoming ) ) {
				$result['same']++;
				continue;
			}

			$result['changes'][] = array(
				'id' => $id,
				'current' => array_key_exists( $id, $current ) ? $current[ $id ] : null,
				'incoming' => $incoming,
			);
		}

		return $result;
	}
}
