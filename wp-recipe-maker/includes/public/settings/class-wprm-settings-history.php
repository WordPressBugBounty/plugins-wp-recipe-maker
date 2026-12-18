<?php
/**
 * History of settings saves.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/settings
 */

/**
 * History of settings saves (docs/plans/archive/20.0.0-settings-page.md, section 3.9): when, who and
 * what changed, with the old values so the Settings page can put them back as unsaved changes.
 *
 * Every write of the wprm_settings option is recorded, not only the Settings page's own saves:
 * the onboarding wizard, the dashboard, the Template Editor and code. The Settings page sets a
 * context (source and label) around its own saves. Keys and passwords are stored as "replaced",
 * never as a value. The last 50 saves are kept, in an option that is not autoloaded.
 *
 * The Changelog keeps getting its own entries for settings changes, as before.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/settings
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Settings_History {

	/**
	 * Option that holds the entries, newest first.
	 */
	const OPTION = 'wprm_settings_history';

	/**
	 * How many saves are kept.
	 */
	const MAX_ENTRIES = 50;

	/**
	 * Largest value (as JSON, in bytes) stored for restoring. Larger values are recorded as changed only.
	 */
	const MAX_VALUE_BYTES = 65536;

	/**
	 * Context of the save in progress: source and label.
	 *
	 * @var array|false
	 */
	private static $context = false;

	/**
	 * Id of the last entry this request added.
	 *
	 * @var string|false
	 */
	private static $last_entry_id = false;

	/**
	 * Whether a write since set_context() changed settings without History recording it.
	 *
	 * @var bool
	 */
	private static $last_failed = false;

	/**
	 * The settings as they were before a delete of the option in progress, false when none.
	 *
	 * @var array|false
	 */
	private static $deleting = false;

	/**
	 * Register actions.
	 *
	 * @since    20.0.0
	 */
	public static function init() {
		add_action( 'update_option_wprm_settings', array( __CLASS__, 'updated' ), 10, 2 );
		add_action( 'add_option_wprm_settings', array( __CLASS__, 'added' ), 10, 2 );
		add_action( 'delete_option', array( __CLASS__, 'deleting' ) );
		add_action( 'deleted_option', array( __CLASS__, 'deleted' ) );
	}

	/**
	 * Set the context of the next writes.
	 *
	 * @since    20.0.0
	 * @param    array $context { source: page|import|reset|restore, label }.
	 */
	public static function set_context( $context ) {
		self::$context = is_array( $context ) ? $context : false;
		self::$last_entry_id = false;
		self::$last_failed = false;
	}

	/**
	 * Clear the context.
	 *
	 * @since    20.0.0
	 */
	public static function clear_context() {
		self::$context = false;
	}

	/**
	 * Id of the last entry this request added.
	 *
	 * @since    20.0.0
	 * @return   string|false
	 */
	public static function get_last_entry_id() {
		return self::$last_entry_id;
	}

	/**
	 * Whether a write since set_context() changed settings that History could not record (its
	 * option could not be written, or the settings lock was lost). The settings change itself
	 * stands; it just has no entry to undo it from.
	 *
	 * @since    20.0.0
	 * @return   bool
	 */
	public static function last_record_failed() {
		return self::$last_failed;
	}

	/**
	 * The option was updated.
	 *
	 * @since    20.0.0
	 * @param    mixed $old_value Value before.
	 * @param    mixed $new_value Value after.
	 */
	public static function updated( $old_value, $new_value ) {
		self::record( is_array( $old_value ) ? $old_value : array(), is_array( $new_value ) ? $new_value : array() );
	}

	/**
	 * The option was added.
	 *
	 * @since    20.0.0
	 * @param    string $option Option name.
	 * @param    mixed  $value  Value.
	 */
	public static function added( $option, $value ) {
		self::record( array(), is_array( $value ) ? $value : array() );
	}

	/**
	 * The option is about to be deleted (Reset on the Tools page): keep what it holds, so the
	 * reset can be recorded once the delete really happened (deleted()).
	 *
	 * @since    20.0.0
	 * @param    string $option Option name.
	 */
	public static function deleting( $option ) {
		if ( 'wprm_settings' !== $option ) {
			return;
		}
		$old = get_option( 'wprm_settings', array() );
		self::$deleting = is_array( $old ) ? $old : array();
	}

	/**
	 * The option was deleted: everything went back to the defaults. WordPress only fires this
	 * when the row was removed, so a failed delete leaves no History entry (review 3, R3-3).
	 *
	 * @since    20.0.0
	 * @param    string $option Option name.
	 */
	public static function deleted( $option ) {
		if ( 'wprm_settings' !== $option || false === self::$deleting ) {
			return;
		}
		$old = self::$deleting;
		self::$deleting = false;

		if ( ! self::$context ) {
			self::$context = array(
				'source' => 'reset',
				'label' => __( 'Reset to the defaults', 'wp-recipe-maker' ),
			);
			self::record( $old, array() );
			self::$context = false;
			return;
		}

		self::record( $old, array() );
	}

	/**
	 * Record a write.
	 *
	 * @since    20.0.0
	 * @param    array $old_settings Stored before.
	 * @param    array $new_settings Stored after.
	 */
	private static function record( $old_settings, $new_settings ) {
		$changes = self::get_changes( $old_settings, $new_settings );

		if ( ! $changes ) {
			return;
		}

		$context = self::$context ? self::$context : self::guess_context();

		$entry = array(
			'id' => uniqid( 'h', true ),
			'time' => time(),
			'user' => get_current_user_id(),
			'source' => isset( $context['source'] ) ? sanitize_key( $context['source'] ) : 'other',
			'label' => isset( $context['label'] ) ? sanitize_text_field( $context['label'] ) : '',
			'changes' => $changes,
		);

		// History's own read and write under the settings lock, so two saves never drop an entry.
		// A save from the Settings page, update_settings() and the Tools reset already hold it.
		$lock = WPRM_Settings_Lock::lock_settings();

		try {
			// A fallback lock that expired under this request: writing could drop another save's entry.
			if ( ! is_wp_error( $lock ) && is_wp_error( WPRM_Settings_Lock::verify_held() ) ) {
				self::$last_failed = true;
				return;
			}

			wp_cache_delete( self::OPTION, 'options' );
			$entries = self::get_raw_entries();
			array_unshift( $entries, $entry );
			$entries = array_slice( $entries, 0, self::MAX_ENTRIES );

			// Never autoloaded: only the Settings page reads it. The entry is new, so false means
			// the write did not happen.
			if ( update_option( self::OPTION, $entries, false ) ) {
				self::$last_entry_id = $entry['id'];
			} else {
				self::$last_failed = true;
			}
		} finally {
			// Without the lock (busy for too long) the entry is still written: better than none.
			if ( ! is_wp_error( $lock ) ) {
				WPRM_Settings_Lock::unlock_settings( $lock );
			}
		}
	}

	/**
	 * Where a write without context came from.
	 *
	 * @since    20.0.0
	 * @return   array { source, label }
	 */
	private static function guess_context() {
		if ( defined( 'WP_CLI' ) && WP_CLI ) {
			return array(
				'source' => 'code',
				'label' => __( 'WP-CLI', 'wp-recipe-maker' ),
			);
		}

		if ( defined( 'REST_REQUEST' ) && REST_REQUEST ) {
			$route = isset( $GLOBALS['wp']->query_vars['rest_route'] ) ? (string) $GLOBALS['wp']->query_vars['rest_route'] : '';

			if ( 0 === strpos( $route, '/wp-recipe-maker/v1/template' ) ) {
				return array(
					'source' => 'screen',
					'label' => __( 'Template Editor', 'wp-recipe-maker' ),
				);
			}

			if ( 0 === strpos( $route, '/wp-recipe-maker/v1/setting' ) ) {
				return array(
					'source' => 'screen',
					'label' => __( 'Another WP Recipe Maker screen', 'wp-recipe-maker' ),
				);
			}
		}

		if ( wp_doing_ajax() ) {
			return array(
				'source' => 'screen',
				'label' => __( 'Another WP Recipe Maker screen', 'wp-recipe-maker' ),
			);
		}

		return array(
			'source' => 'code',
			'label' => __( 'Saved by WP Recipe Maker or another plugin', 'wp-recipe-maker' ),
		);
	}

	/**
	 * What changed between two stored values, with the defaults for missing keys.
	 *
	 * @since    20.0.0
	 * @param    array $old_settings Stored before.
	 * @param    array $new_settings Stored after.
	 * @return   array [ { id, before, after, secret, restorable } ]
	 */
	public static function get_changes( $old_settings, $new_settings ) {
		$defaults = WPRM_Settings::get_defaults();
		$secrets = WPRM_Settings_Secrets::get_ids();
		$known = self::get_classified_ids();
		$changes = array();

		$keys = array_unique( array_merge( array_keys( $old_settings ), array_keys( $new_settings ) ) );

		foreach ( $keys as $id ) {
			$has_default = array_key_exists( $id, $defaults );
			$before = array_key_exists( $id, $old_settings ) ? $old_settings[ $id ] : ( $has_default ? $defaults[ $id ] : null );
			$after = array_key_exists( $id, $new_settings ) ? $new_settings[ $id ] : ( $has_default ? $defaults[ $id ] : null );

			if ( maybe_serialize( $before ) === maybe_serialize( $after ) ) {
				continue;
			}

			if ( in_array( $id, $secrets, true ) ) {
				// Never readable: only whether a key is there now.
				$changes[] = array(
					'id' => $id,
					'secret' => true,
					'set' => ! empty( $after ),
					'restorable' => false,
				);
				continue;
			}

			if ( ! isset( $known[ $id ] ) ) {
				// Not a setting the page knows (another plugin's key, a hidden group, a setting of a
				// higher edition): it could be anything, so only that it changed.
				$changes[] = array(
					'id' => $id,
					'secret' => false,
					'unclassified' => true,
					'restorable' => false,
				);
				continue;
			}

			$size = strlen( (string) wp_json_encode( $before ) ) + strlen( (string) wp_json_encode( $after ) );
			if ( $size > self::MAX_VALUE_BYTES ) {
				$changes[] = array(
					'id' => $id,
					'secret' => false,
					'restorable' => false,
				);
				continue;
			}

			$changes[] = array(
				'id' => $id,
				'before' => $before,
				'after' => $after,
				'secret' => false,
				'restorable' => true,
			);
		}

		return $changes;
	}

	/**
	 * Setting ids History may keep values of: registered settings shown on the Settings page.
	 *
	 * @since    20.0.0
	 * @return   array id => true
	 */
	private static function get_classified_ids() {
		$ids = array();
		foreach ( WPRM_Settings::get_details() as $id => $setting ) {
			if ( isset( $setting['type'] ) && 'button' !== $setting['type'] ) {
				$ids[ $id ] = true;
			}
		}
		foreach ( WPRM_Settings_Save::get_hidden_ids() as $id ) {
			unset( $ids[ $id ] );
		}
		return $ids;
	}

	/**
	 * A stored change as it may be shown: redacted again with today's list of keys, so an id
	 * that became a key after it was recorded never shows its value, and without values for ids
	 * History cannot classify.
	 *
	 * @since    20.0.0
	 * @param    array $change  Stored change.
	 * @param    array $secrets id => true.
	 * @param    array $known   id => true.
	 * @return   array
	 */
	private static function redact( $change, $secrets, $known ) {
		$id = isset( $change['id'] ) ? (string) $change['id'] : '';

		if ( isset( $secrets[ $id ] ) ) {
			$set = ! empty( $change['set'] ) || ( array_key_exists( 'after', $change ) && ! empty( $change['after'] ) );
			return array(
				'id' => $id,
				'secret' => true,
				'set' => $set,
				'restorable' => false,
			);
		}

		if ( ! isset( $known[ $id ] ) ) {
			return array(
				'id' => $id,
				'secret' => false,
				'unclassified' => true,
				'restorable' => false,
			);
		}

		return $change;
	}

	/**
	 * Stored entries.
	 *
	 * @since    20.0.0
	 * @return   array
	 */
	private static function get_raw_entries() {
		$entries = get_option( self::OPTION, array() );
		return is_array( $entries ) ? array_values( array_filter( $entries, 'is_array' ) ) : array();
	}

	/**
	 * Entries for the Settings page, newest first, with the name of who saved.
	 *
	 * @since    20.0.0
	 * @param    int $limit Most entries.
	 * @return   array
	 */
	public static function get_entries( $limit = self::MAX_ENTRIES ) {
		return self::prepare( array_slice( self::get_raw_entries(), 0, max( 1, (int) $limit ) ), true );
	}

	/**
	 * One entry, as the page sees it (redacted), or with its stored values for the server's own
	 * use (Undo).
	 *
	 * @since    20.0.0
	 * @param    string $id     Entry id.
	 * @param    bool   $redact Redact keys and unclassified ids.
	 * @return   array|false
	 */
	public static function get_entry( $id, $redact = true ) {
		foreach ( self::get_raw_entries() as $entry ) {
			if ( isset( $entry['id'] ) && $id === $entry['id'] ) {
				$prepared = self::prepare( array( $entry ), $redact );
				return $prepared[0];
			}
		}
		return false;
	}

	/**
	 * Entries with the name of who saved and, when asked, redacted changes.
	 *
	 * @since    20.0.0
	 * @param    array $entries Stored entries.
	 * @param    bool  $redact  Redact keys and unclassified ids.
	 * @return   array
	 */
	private static function prepare( $entries, $redact ) {
		$names = array();
		$secrets = array_flip( WPRM_Settings_Secrets::get_ids() );
		$known = self::get_classified_ids();

		foreach ( $entries as $index => $entry ) {
			$user_id = isset( $entry['user'] ) ? (int) $entry['user'] : 0;

			if ( ! isset( $names[ $user_id ] ) ) {
				$user = $user_id ? get_userdata( $user_id ) : false;
				$names[ $user_id ] = $user ? $user->display_name : '';
			}

			$changes = isset( $entry['changes'] ) && is_array( $entry['changes'] ) ? array_values( array_filter( $entry['changes'], 'is_array' ) ) : array();
			if ( $redact ) {
				foreach ( $changes as $change_index => $change ) {
					$changes[ $change_index ] = self::redact( $change, $secrets, $known );
				}
			}

			$entries[ $index ]['user_name'] = $names[ $user_id ];
			$entries[ $index ]['changes'] = $changes;
		}

		return $entries;
	}

	/**
	 * The most recent entry that changed a setting.
	 *
	 * @since    20.0.0
	 * @param    string $id Setting id.
	 * @return   array|false
	 */
	public static function get_last_change_of( $id ) {
		foreach ( self::get_entries() as $entry ) {
			foreach ( $entry['changes'] as $change ) {
				if ( isset( $change['id'] ) && $id === $change['id'] ) {
					return $entry;
				}
			}
		}
		return false;
	}
}

WPRM_Settings_History::init();
