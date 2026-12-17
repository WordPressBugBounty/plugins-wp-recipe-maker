<?php
/**
 * Local email collection: newsletter signup requests stored on this site.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Local email collection: newsletter signup requests stored on this site.
 *
 * A saved request is not a confirmed subscription: address ownership is never
 * verified by this feature and no email is sent. Each request keeps evidence of
 * the exact form revision the reader saw. Capture is optional, disabled by
 * default and Premium-gated, while managing, exporting and erasing collected
 * data always remains available to administrators.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Email_Collection {

	const PURPOSE = 'newsletter';
	// The first place, and the one used when a caller names none (see places()).
	const PLACEMENT = 'before_print';
	const ACTION_SIGNUP = 'signup_request';
	const STATUS_REQUESTED = 'requested';
	const STATUS_SUPPRESSED = 'suppressed';
	const VERIFICATION_UNVERIFIED = 'unverified';
	const EMAIL_MAX_LENGTH = 254;
	const MAX_EVENTS_PER_CONTACT = 25;
	const MAX_IDS = 500;
	const CONTENT_SCHEMA = 1;
	const CAPABILITY = 'manage_options';
	const SEEN_OPTION = 'wprm_email_collection_revisions_seen';
	const CLEANUP_OPTION = 'wprm_email_collection_cleanup';
	const EDITOR_PAGE = 'wprm_email_collection_form';
	// Kinds of places (see places()): asking before an action the reader then continues,
	// or a request the reader starts themselves (like "Email me this recipe").
	const KIND_GATE = 'gate';
	const KIND_REQUEST = 'request';
	private static $preview_settings = array();

	/**
	 * Register actions and filters.
	 *
	 * @since    20.0.0
	 */
	public static function init() {
		add_action( 'wprm_hourly_cron', array( __CLASS__, 'scheduled_cleanup' ) );
		add_filter( 'wprm_translatable_settings', array( __CLASS__, 'translatable_settings' ) );
		add_action( 'add_option_wprm_settings', array( __CLASS__, 'settings_updated' ), 10, 0 );
		// Old and new stored settings: only places whose wording changed get new revisions.
		add_action( 'update_option_wprm_settings', array( __CLASS__, 'settings_updated' ), 10, 2 );
		add_filter( 'wprm_admin_manage_localize', array( __CLASS__, 'manage_localize' ) );
		add_filter( 'wprm_manage_table_capabilities', array( __CLASS__, 'manage_table_capability' ) );
		add_filter( 'wprm_localize_admin', array( __CLASS__, 'admin_localize' ) );
		add_action( 'admin_head', array( __CLASS__, 'settings_page_fonts' ) );
	}

	/*
	|--------------------------------------------------------------------------
	| Settings and availability
	|--------------------------------------------------------------------------
	*/

	/**
	 * Get an email collection setting.
	 *
	 * @since    20.0.0
	 * @param    string $key Setting key without the email_collection_ prefix.
	 */
	public static function setting( $key ) {
		if ( array_key_exists( $key, self::$preview_settings ) ) { return self::$preview_settings[ $key ]; }
		return WPRM_Settings::get( 'email_collection_' . $key );
	}

	/**
	 * Resolve unsaved admin values through the reader's actual normalization.
	 *
	 * @since    20.0.0
	 * @param    array  $settings  Unsaved values, keyed without the email_collection_ prefix.
	 * @param    string $placement Place to show the form for.
	 */
	public static function preview_form( $settings, $placement = self::PLACEMENT ) {
		$allowed = array_merge( array_keys( self::copy_fields() ), array( 'privacy_url', 'withdrawal_contact', 'preset', 'spacing', 'corners', 'font_heading', 'font_body' ) );
		foreach ( self::places() as $place ) { $allowed = array_merge( $allowed, array_values( $place['labels'] ) ); }
		foreach ( self::color_defaults() as $key => $value ) { $allowed[] = 'color_' . $key; }
		if ( ! is_array( $settings ) || count( $settings ) > 60 || ! self::get_place( $placement ) ) { return self::error( 'invalid_request' ); }
		$overrides = array();
		foreach ( $settings as $key => $value ) {
			if ( ! in_array( $key, $allowed, true ) || ! is_string( $value ) || strlen( $value ) > 8192 ) { return self::error( 'invalid_request' ); }
			$overrides[ $key ] = $value;
		}
		$previous = self::$preview_settings;
		self::$preview_settings = $overrides;
		try {
			return self::format_form( array( 'key' => null, 'content' => self::get_form_content( $placement ) ) );
		} finally { self::$preview_settings = $previous; }
	}

	/*
	|--------------------------------------------------------------------------
	| Places
	|--------------------------------------------------------------------------
	*/

	/**
	 * Places where the signup prompt can be shown, in display order.
	 *
	 * Every place has its own on/off setting and its own two button labels,
	 * because those name the action the reader continues with. All other
	 * wording and the look are shared. A place prompts only when it is switched
	 * on and the feature it sits in front of is available on this site.
	 *
	 * Keys of each place:
	 * - label:          shown to administrators (editor, Manage, exports).
	 * - description:    what the place covers, shown with its toggle.
	 * - kind:           KIND_GATE: asks before an action, which continues afterwards (skip,
	 *                   signup or failure), see ask() in the reader script. KIND_REQUEST:
	 *                   the reader starts it and asks for something; nothing continues.
	 * - setting:        on/off setting key, without the email_collection_ prefix.
	 * - default:        whether the place is on by default.
	 * - labels:         copy key => setting key of the place's own button labels.
	 * - default_labels: copy key => default wording of those labels.
	 * - recipe:         whether a request names the recipe it was shown for.
	 * - trigger:        the reader action the prompt is shown before.
	 * - required:       addon the place needs ('premium' or 'elite').
	 * - unavailable:    callable returning why the place cannot prompt on this site (empty when it can).
	 * - visitor:        callable returning why the place cannot prompt for the current visitor
	 *                   (empty when it can). Checked by active_places(), so by the page data,
	 *                   the form endpoint and the signup endpoint alike. Recipe places check
	 *                   the visitor's print permission per recipe instead (resolve_source()).
	 *
	 * @since    20.0.0
	 */
	public static function places() {
		$print_disabled = function() {
			return 'disabled' === WPRM_Print::access() ? array( 'print_disabled' ) : array();
		};
		$everyone = function() {
			return array();
		};

		return array(
			'before_print' => array(
				'label' => __( 'Before printing a recipe', 'wp-recipe-maker' ),
				'description' => __( 'Ask when a reader clicks a print button in a recipe card or a print recipe link.', 'wp-recipe-maker' ),
				'setting' => 'place_before_print',
				'default' => true,
				// Stored setting IDs from before there were several places.
				'labels' => array( 'submit_label' => 'submit_label', 'skip_label' => 'skip_label' ),
				'default_labels' => array(
					'submit_label' => __( 'Subscribe & print', 'wp-recipe-maker' ),
					'skip_label' => __( 'Just print this recipe', 'wp-recipe-maker' ),
				),
				'recipe' => true,
				'trigger' => 'print',
				'kind' => self::KIND_GATE,
				'required' => 'premium',
				'unavailable' => $print_disabled,
				'visitor' => $everyone,
			),
			'before_pdf_download' => array(
				'label' => __( 'Before downloading a recipe PDF', 'wp-recipe-maker' ),
				'description' => __( 'Ask when a reader clicks a Download PDF button. Needs PDF Download to be enabled.', 'wp-recipe-maker' ),
				'setting' => 'place_before_pdf_download',
				'default' => false,
				'labels' => array( 'submit_label' => 'before_pdf_download_submit_label', 'skip_label' => 'before_pdf_download_skip_label' ),
				'default_labels' => array(
					'submit_label' => __( 'Subscribe & download', 'wp-recipe-maker' ),
					'skip_label' => __( 'Just download the PDF', 'wp-recipe-maker' ),
				),
				'recipe' => true,
				'trigger' => 'pdf_download',
				'kind' => self::KIND_GATE,
				'required' => 'premium',
				'unavailable' => function() use ( $print_disabled ) {
					$reasons = $print_disabled();
					if ( ! WPRM_Settings::get( 'pdf_download_enabled' ) ) {
						$reasons[] = 'pdf_download_disabled';
					}
					return $reasons;
				},
				'visitor' => $everyone,
			),
			'before_collection_print' => array(
				'label' => __( 'Before printing from Recipe Collections', 'wp-recipe-maker' ),
				'description' => __( 'Ask when a reader clicks Print Collection, Print Recipes or Print Shopping List in Recipe Collections. Requests from here name no single recipe.', 'wp-recipe-maker' ),
				'setting' => 'place_before_collection_print',
				'default' => false,
				'labels' => array( 'submit_label' => 'before_collection_print_submit_label', 'skip_label' => 'before_collection_print_skip_label' ),
				'default_labels' => array(
					'submit_label' => __( 'Subscribe & print', 'wp-recipe-maker' ),
					'skip_label' => __( 'Just print', 'wp-recipe-maker' ),
				),
				'recipe' => false,
				'trigger' => 'collection_print',
				'kind' => self::KIND_GATE,
				'required' => 'elite',
				'unavailable' => function() use ( $print_disabled ) {
					$reasons = $print_disabled();
					if ( ! WPRM_Addons::is_active( 'elite' ) ) {
						$reasons[] = 'elite_required';
					} elseif ( ! WPRM_Settings::get( 'recipe_collections_print' )
						&& ! WPRM_Settings::get( 'recipe_collections_print_recipes' )
						&& ! ( WPRM_Settings::get( 'recipe_collections_shopping_list' ) && ( WPRM_Settings::get( 'recipe_collections_shopping_list_print' ) || WPRM_Settings::get( 'recipe_collections_shopping_list_print_recipes' ) ) ) ) {
						$reasons[] = 'collection_print_disabled';
					}
					return $reasons;
				},
				// The same rule as the Recipe Collections shortcode (Elite add-on), read from
				// its setting so this plugin needs no Elite class: with access limited to
				// signed-in users, a visitor who is not signed in cannot use Collections.
				'visitor' => function() {
					return 'logged_in' === WPRM_Settings::get( 'recipe_collections_access' ) && ! is_user_logged_in() ? array( 'collections_signed_in_only' ) : array();
				},
			),
			// Readers ask for the recipe by email from a button in the recipe card. The checkbox
			// label is the consent statement, so this place has its own heading and description too.
			'email_recipe' => array(
				'label' => __( 'Email me this recipe', 'wp-recipe-maker' ),
				'description' => __( 'Readers get the recipe by email from an "Email Me" button in your recipe template, and can tick a box to also sign up.', 'wp-recipe-maker' ),
				'setting' => 'place_email_recipe',
				'default' => false,
				'labels' => array(
					'heading' => 'email_recipe_heading',
					'description' => 'email_recipe_description',
					'submit_label' => 'email_recipe_submit_label',
					'checkbox_label' => 'email_recipe_checkbox_label',
					'confirmation' => 'email_recipe_confirmation',
				),
				'default_labels' => array(
					'heading' => __( 'Email me this recipe', 'wp-recipe-maker' ),
					'description' => __( 'Enter your email address and we will send you this recipe.', 'wp-recipe-maker' ),
					'submit_label' => __( 'Email me the recipe', 'wp-recipe-maker' ),
					'checkbox_label' => __( 'Also sign me up for the newsletter', 'wp-recipe-maker' ),
					'confirmation' => __( 'Sent. Check your inbox.', 'wp-recipe-maker' ),
				),
				// The wording this form shows, in order: no skip button, a checkbox and a confirmation.
				'copy' => array( 'heading', 'description', 'email_label', 'email_placeholder', 'submit_label', 'checkbox_label', 'confirmation', 'privacy_label', 'privacy_notice', 'contact_label' ),
				'recipe' => true,
				'trigger' => 'email_recipe',
				'kind' => self::KIND_REQUEST,
				'required' => 'premium',
				'unavailable' => $print_disabled,
				'visitor' => $everyone,
			),
		);
	}

	/**
	 * Wording fields a place shows, with their maximum lengths, in the order of its content.
	 *
	 * Places without their own list show copy_fields(), so their revision content
	 * (and so their revision keys) stay the same as before other places existed.
	 *
	 * @since    20.0.0
	 * @param    array $place Place from places().
	 */
	public static function place_copy_fields( $place ) {
		if ( empty( $place['copy'] ) ) {
			return self::copy_fields();
		}

		$fields = array_merge( self::copy_fields(), self::request_copy_fields() );
		$own = array();
		foreach ( $place['copy'] as $key ) {
			if ( isset( $fields[ $key ] ) ) {
				$own[ $key ] = $fields[ $key ];
			}
		}
		return $own;
	}

	/**
	 * Wording only a place the reader starts shows (see KIND_REQUEST).
	 *
	 * @since    20.0.0
	 */
	public static function request_copy_fields() {
		return array(
			'checkbox_label' => array( 'max' => 120, 'multiline' => false ),
			'confirmation' => array( 'max' => 200, 'multiline' => false ),
		);
	}

	/**
	 * Get a place by ID.
	 *
	 * @since    20.0.0
	 * @param    mixed $id Place ID.
	 * @return   array|false Place, or false when there is no such place.
	 */
	public static function get_place( $id ) {
		$places = self::places();
		return is_string( $id ) && isset( $places[ $id ] ) ? $places[ $id ] : false;
	}

	/**
	 * Name of a place for administrators, or the stored ID for an unknown place.
	 *
	 * @since    20.0.0
	 * @param    string $id Place ID.
	 */
	public static function place_label( $id ) {
		$place = self::get_place( $id );
		return $place ? $place['label'] : (string) $id;
	}

	/**
	 * Every place with whether it is switched on and whether it can prompt here.
	 *
	 * @since    20.0.0
	 * @param    array|null $capture Capture status, see capture_status(). Computed when not given.
	 * @return   array Places keyed by ID, without callables.
	 */
	public static function place_statuses( $capture = null ) {
		$statuses = array();
		$global = null === $capture ? self::capture_status( false ) : $capture;

		$entitled = self::is_entitled();

		foreach ( self::places() as $id => $place ) {
			$reasons = call_user_func( $place['unavailable'] );
			// Asking needs Premium (see is_entitled()); a place that needs Elite already says so.
			if ( ! $entitled && ! in_array( 'elite_required', $reasons, true ) ) {
				array_unshift( $reasons, 'premium_required' );
			}
			$enabled = (bool) self::setting( $place['setting'] );
			$settings = array();
			foreach ( $place['labels'] as $copy_key => $setting_key ) {
				$settings[ $copy_key ] = 'email_collection_' . $setting_key;
			}

			$statuses[ $id ] = array(
				'id' => $id,
				'label' => $place['label'],
				'setting' => 'email_collection_' . $place['setting'],
				'labels' => $settings,
				'recipe' => $place['recipe'],
				'trigger' => $place['trigger'],
				'kind' => $place['kind'],
				'required' => $place['required'],
				'enabled' => $enabled,
				'available' => empty( $reasons ),
				'reasons' => array_values( $reasons ),
				'active' => $enabled && empty( $reasons ) && $global['available'],
			);
		}

		return $statuses;
	}

	/**
	 * IDs of the places where the current visitor is asked right now.
	 *
	 * A place must ask on this site (place_statuses()) and accept the current
	 * visitor (the place's visitor rule, like the Recipe Collections access
	 * setting). The page data, the form endpoint and the signup endpoint all
	 * use this, so a visitor a place does not accept is never asked there and
	 * the action goes ahead.
	 *
	 * @since    20.0.0
	 */
	public static function active_places() {
		if ( ! self::setting( 'enabled' ) || ! self::is_entitled() ) {
			return array();
		}

		$places = self::places();
		$active = array();
		foreach ( self::place_statuses() as $id => $status ) {
			if ( $status['active'] && ! self::visitor_reasons( $places[ $id ] ) ) {
				$active[] = $id;
			}
		}
		return $active;
	}

	/**
	 * Why a place does not accept the current visitor, empty when it does.
	 *
	 * @since    20.0.0
	 * @param    array $place Place from places().
	 * @return   array Reason codes.
	 */
	private static function visitor_reasons( $place ) {
		$reasons = isset( $place['visitor'] ) && is_callable( $place['visitor'] ) ? call_user_func( $place['visitor'] ) : array();
		return is_array( $reasons ) ? array_values( $reasons ) : array();
	}

	/**
	 * Whether the current visitor is asked in a place right now.
	 *
	 * @since    20.0.0
	 * @param    string $id Place ID.
	 */
	public static function is_place_active( $id ) {
		return in_array( $id, self::active_places(), true );
	}

	/**
	 * Whether the current user may access collected email data.
	 *
	 * Deliberately independent of the configurable Manage page capability.
	 *
	 * @since    20.0.0
	 */
	public static function can_manage() {
		return current_user_can( self::CAPABILITY );
	}

	/**
	 * The Collected Emails table of the Manage page needs the same capability as its data, so its
	 * saved layouts and views (which can hold a signup address) only go to those who can see it.
	 *
	 * @since    20.0.0
	 * @param    array $capabilities Capability by Manage table key.
	 */
	public static function manage_table_capability( $capabilities ) {
		$capabilities['email-contacts'] = self::CAPABILITY;
		return $capabilities;
	}

	/**
	 * Whether this site is entitled to capture new signup requests.
	 *
	 * @since    20.0.0
	 */
	public static function is_entitled() {
		/**
		 * Filter whether new signup requests can be captured.
		 *
		 * Managing, exporting and erasing existing records never depends on this.
		 *
		 * @since 20.0.0
		 * @param bool $entitled Whether WP Recipe Maker Premium is active.
		 */
		return (bool) apply_filters( 'wprm_email_collection_capture_entitled', WPRM_Addons::is_active( 'premium' ) );
	}

	/**
	 * Configured retention for signup requests in days, or 0 to keep them until deleted.
	 *
	 * @since    20.0.0
	 */
	public static function retention_days() {
		$value = self::setting( 'retention' );

		if ( 'never' === $value ) {
			return 0;
		}

		$days = intval( $value );
		return in_array( $days, array( 30, 60, 90, 180, 365, 730 ), true ) ? $days : 90;
	}

	/**
	 * Requests last made before this UTC time are expired, or false without expiry.
	 *
	 * @since    20.0.0
	 */
	public static function retention_cutoff() {
		$days = self::retention_days();
		return $days ? gmdate( 'Y-m-d H:i:s', WPRM_Email_Collection_Database::timestamp() - $days * DAY_IN_SECONDS ) : false;
	}

	/**
	 * Check whether new signup requests can be captured and why not.
	 *
	 * Reason no_place: every place is switched off or not available on this
	 * site (not added when printing is disabled or Premium is missing, which
	 * already explain it).
	 *
	 * @since    20.0.0
	 * @param    bool $include_places Also require a place that can prompt.
	 */
	public static function capture_status( $include_places = true ) {
		$reasons = array();

		if ( ! self::setting( 'enabled' ) ) {
			$reasons[] = 'disabled';
		}
		if ( ! self::is_entitled() ) {
			$reasons[] = 'not_entitled';
		}
		// Uses the last verified storage check (checked again soon after a storage
		// failure, or when an administrator opens the storage status). Missing,
		// unverified or unknown storage blocks capture.
		$storage = WPRM_Email_Collection_Database::readiness();
		if ( 'not_transactional' === $storage ) {
			$reasons[] = 'storage_not_transactional';
		} elseif ( 'ready' !== $storage ) {
			$reasons[] = 'storage_not_ready';
		}
		if ( 'disabled' === WPRM_Print::access() ) {
			$reasons[] = 'print_disabled';
		}
		if ( ! self::get_privacy_url() ) {
			$reasons[] = 'privacy_url_missing';
		}
		if ( $include_places && ! array_intersect( array( 'print_disabled', 'not_entitled' ), $reasons ) ) {
			$usable = false;
			foreach ( self::place_statuses( array( 'available' => true ) ) as $place ) {
				$usable = $usable || ( $place['enabled'] && $place['available'] );
			}
			if ( ! $usable ) {
				$reasons[] = 'no_place';
			}
		}

		return array(
			'available' => empty( $reasons ),
			'reasons' => $reasons,
		);
	}

	/**
	 * Whether new signup requests can be captured right now, in at least one place.
	 *
	 * @since    20.0.0
	 */
	public static function is_capture_available() {
		if ( ! self::setting( 'enabled' ) || ! self::is_entitled() ) {
			return false;
		}
		$status = self::capture_status();
		return $status['available'];
	}

	/**
	 * Setup recommendations that do not block capture.
	 *
	 * @since    20.0.0
	 */
	public static function setup_warnings() {
		$warnings = array();
		$contact = self::get_withdrawal_contact();

		if ( ! $contact['type'] ) {
			$warnings[] = 'withdrawal_contact_missing';
		}

		$appearance = self::get_appearance();
		if ( $appearance['contrast']['button'] < 4.5 ) {
			$warnings[] = 'low_contrast_button';
		}
		if ( $appearance['contrast']['text'] < 4.5 ) {
			$warnings[] = 'low_contrast_text';
		}

		return $warnings;
	}

	/**
	 * Settings with reader-facing wording that WPML can translate.
	 *
	 * @since    20.0.0
	 * @param    array $settings Translatable setting IDs.
	 */
	public static function translatable_settings( $settings ) {
		foreach ( self::copy_fields() as $key => $field ) {
			$settings[] = 'email_collection_' . $key;
		}
		foreach ( self::places() as $place ) {
			foreach ( $place['labels'] as $setting_key ) {
				$settings[] = 'email_collection_' . $setting_key;
			}
		}
		// The recipe email readers ask for (WPRM_Email_Collection_Recipe_Email).
		$settings[] = 'email_collection_recipe_email_subject';
		$settings[] = 'email_collection_recipe_email_intro';
		return array_values( array_unique( $settings ) );
	}

	/**
	 * Settings were saved: wording may have changed.
	 *
	 * Marks the current revisions of every place whose wording settings changed
	 * in this save as superseded now, in every locale, so the grace period for
	 * old cached forms starts when a change is saved. A change to shared wording
	 * (heading, description, privacy link, ...) affects every place; a change to
	 * a place's button labels only that place. Revisions of other places stay
	 * current, so a page in a secondary language served from a full-page cache
	 * keeps working after an unrelated save.
	 *
	 * Without both versions of the settings (the first save, or a direct call)
	 * every place is treated as changed. A revision whose wording is unchanged
	 * is reinstated the next time a page with its form is rendered.
	 *
	 * @since    20.0.0
	 * @param    mixed $old_settings Stored settings before the save (update_option_wprm_settings).
	 * @param    mixed $new_settings Stored settings after the save.
	 */
	public static function settings_updated( $old_settings = null, $new_settings = null ) {
		WPRM_Email_Collection_Database::check_database_version();
		if ( ! WPRM_Email_Collection_Database::is_installed() ) {
			return;
		}

		$changed = is_array( $old_settings ) && is_array( $new_settings ) ? self::places_with_changed_wording( $old_settings, $new_settings ) : array_keys( self::places() );
		if ( ! $changed ) {
			return;
		}

		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'revisions' );
		$in = implode( ', ', array_fill( 0, count( $changed ), '%s' ) );
		WPRM_Email_Collection_Database::quiet( 'query', array( $wpdb->prepare( "UPDATE `$table` SET superseded_at = %s WHERE superseded_at IS NULL AND placement IN ($in)", array_merge( array( WPRM_Email_Collection_Database::now() ), $changed ) ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared

		// Forget the current revision of the changed places only ("placement|locale" slots).
		$seen = get_option( self::SEEN_OPTION, array() );
		if ( ! is_array( $seen ) ) {
			delete_option( self::SEEN_OPTION );
			return;
		}
		foreach ( array_keys( $seen ) as $slot ) {
			$parts = explode( '|', (string) $slot, 2 );
			if ( in_array( $parts[0], $changed, true ) ) {
				unset( $seen[ $slot ] );
			}
		}
		update_option( self::SEEN_OPTION, $seen, true );
	}

	/**
	 * Setting keys of the wording a place shows, without the email_collection_ prefix.
	 *
	 * @since    20.0.0
	 * @param    array $place Place from places().
	 * @return   array Copy key (or privacy_url, withdrawal_contact) => setting key.
	 */
	private static function wording_settings( $place ) {
		$keys = array();
		foreach ( array_keys( self::place_copy_fields( $place ) ) as $key ) {
			// The place's own wording (its button labels, ...); everything else is shared.
			$keys[ $key ] = isset( $place['labels'][ $key ] ) ? $place['labels'][ $key ] : $key;
		}
		$keys['privacy_url'] = 'privacy_url';
		$keys['withdrawal_contact'] = 'withdrawal_contact';
		return $keys;
	}

	/**
	 * Places whose wording settings differ between two versions of the stored settings.
	 *
	 * @since    20.0.0
	 * @param    array $old_settings Stored settings before a save.
	 * @param    array $new_settings Stored settings after it.
	 * @return   array Place IDs.
	 */
	public static function places_with_changed_wording( $old_settings, $new_settings ) {
		$value = function( $settings, $key ) {
			$id = 'email_collection_' . $key;
			return array_key_exists( $id, $settings ) ? $settings[ $id ] : WPRM_Settings::get_default( $id );
		};

		$changed = array();
		foreach ( self::places() as $id => $place ) {
			foreach ( self::wording_settings( $place ) as $setting_key ) {
				if ( ! self::same_setting_value( $value( $old_settings, $setting_key ), $value( $new_settings, $setting_key ) ) ) {
					$changed[] = $id;
					break;
				}
			}
		}
		return $changed;
	}

	/*
	|--------------------------------------------------------------------------
	| Reader-facing wording and form revisions
	|--------------------------------------------------------------------------
	*/

	/**
	 * Reader-facing copy settings and their maximum lengths.
	 *
	 * @since    20.0.0
	 */
	public static function copy_fields() {
		return array(
			'heading' => array( 'max' => 120, 'multiline' => false ),
			'description' => array( 'max' => 600, 'multiline' => true ),
			'email_label' => array( 'max' => 80, 'multiline' => false ),
			'email_placeholder' => array( 'max' => 80, 'multiline' => false ),
			'submit_label' => array( 'max' => 60, 'multiline' => false ),
			'skip_label' => array( 'max' => 60, 'multiline' => false ),
			'privacy_label' => array( 'max' => 80, 'multiline' => false ),
			'privacy_notice' => array( 'max' => 600, 'multiline' => true ),
			'contact_label' => array( 'max' => 80, 'multiline' => false ),
		);
	}

	/**
	 * Copy fields that fall back to their default instead of rendering an empty control.
	 *
	 * @since    20.0.0
	 */
	public static function required_copy_fields() {
		return array( 'email_label', 'submit_label', 'skip_label', 'privacy_label', 'contact_label', 'checkbox_label', 'confirmation' );
	}

	/**
	 * Setting IDs edited on the signup form page, in display order.
	 *
	 * @since    20.0.0
	 */
	public static function form_setting_ids() {
		$ids = array();
		$structure = WPRM_Settings::get_structure();

		if ( isset( $structure['emailCollectionForm']['subGroups'] ) ) {
			foreach ( $structure['emailCollectionForm']['subGroups'] as $group ) {
				foreach ( $group['settings'] as $setting ) {
					if ( isset( $setting['id'] ) ) {
						$ids[] = $setting['id'];
					}
				}
			}
		}

		return $ids;
	}

	/**
	 * Setting IDs for the collected records (retention and uninstall), edited on the Manage page.
	 *
	 * @since    20.0.0
	 */
	public static function data_setting_ids() {
		$ids = array();
		$structure = WPRM_Settings::get_structure();

		if ( isset( $structure['collectedEmails']['settings'] ) ) {
			foreach ( $structure['collectedEmails']['settings'] as $setting ) {
				if ( isset( $setting['id'] ) ) {
					$ids[] = $setting['id'];
				}
			}
		}

		return $ids;
	}

	/**
	 * Retention and uninstall setting fields for the Manage page, without callbacks.
	 *
	 * @since    20.0.0
	 */
	public static function data_setting_fields() {
		$fields = array();
		$structure = WPRM_Settings::get_structure();

		if ( isset( $structure['collectedEmails']['settings'] ) ) {
			foreach ( $structure['collectedEmails']['settings'] as $setting ) {
				if ( isset( $setting['id'] ) ) {
					unset( $setting['sanitize'] );
					$fields[] = $setting;
				}
			}
		}

		return $fields;
	}

	/**
	 * Setting IDs a scoped settings request may read and change.
	 *
	 * @since    20.0.0
	 * @param    string $scope 'form' (signup form editor) or 'data' (retention and uninstall).
	 */
	public static function scoped_setting_ids( $scope ) {
		if ( 'form' === $scope ) {
			return self::form_setting_ids();
		}
		if ( 'data' === $scope ) {
			return self::data_setting_ids();
		}
		return array();
	}

	/**
	 * Stored (untranslated) values of a scope's settings, with defaults.
	 *
	 * @since    20.0.0
	 * @param    string $scope Settings scope.
	 */
	public static function get_scoped_settings( $scope ) {
		$stored = WPRM_Settings::get_settings_with_defaults();
		$values = array();

		foreach ( self::scoped_setting_ids( $scope ) as $id ) {
			$values[ $id ] = array_key_exists( $id, $stored ) ? $stored[ $id ] : '';
		}

		return $values;
	}

	/**
	 * Whether two setting values are the same once sent through JSON.
	 *
	 * @since    20.0.0
	 * @param    mixed $a First value.
	 * @param    mixed $b Second value.
	 */
	public static function same_setting_value( $a, $b ) {
		$normalize = function( $value ) {
			if ( is_bool( $value ) ) {
				return $value ? '1' : '';
			}
			if ( null === $value ) {
				return '';
			}
			return is_scalar( $value ) ? (string) $value : wp_json_encode( $value );
		};

		return $normalize( $a ) === $normalize( $b );
	}

	/**
	 * Save changed settings of a scope, unless they changed elsewhere in the meantime.
	 *
	 * The page sends the fields it changed and, for each, the stored value it
	 * started from. While other WPRM settings saves wait, every field is checked
	 * against the stored value: when one changed elsewhere (to something other
	 * than this new value), nothing is saved and the conflict lists the fields
	 * with the stored values. To keep its own version after showing that,
	 * the page sends the stored values it showed as $reviewed: these replace the
	 * starting values for the check, so a field that changed yet again still
	 * conflicts. Other settings are never written.
	 *
	 * @since    20.0.0
	 * @param    string $scope    Settings scope, see scoped_setting_ids().
	 * @param    mixed  $changes  New values, keyed by setting ID.
	 * @param    mixed  $base     Stored values the page started from, for the same IDs.
	 * @param    mixed  $reviewed Optional: stored values shown in a conflict that the user chose to overwrite.
	 * @return   array|WP_Error { settings: stored values of the scope } or an error. The 409 conflict error has data conflicts (IDs) and settings (stored values of the scope).
	 */
	public static function save_scoped_settings( $scope, $changes, $base, $reviewed = array() ) {
		$ids = self::scoped_setting_ids( $scope );
		$reviewed = null === $reviewed ? array() : $reviewed;

		if ( ! $ids || ! is_array( $changes ) || ! is_array( $base ) || ! is_array( $reviewed ) || ! $changes || count( $changes ) > count( $ids ) ) {
			return self::error( 'invalid_request' );
		}

		foreach ( array( $changes, $base, $reviewed ) as $values ) {
			foreach ( $values as $id => $value ) {
				if ( ! in_array( $id, $ids, true ) || ! array_key_exists( $id, $changes ) || ( ! is_scalar( $value ) && null !== $value ) || ( is_string( $value ) && strlen( $value ) > 10000 ) ) {
					return self::error( 'invalid_request' );
				}
			}
		}
		foreach ( $changes as $id => $value ) {
			if ( ! array_key_exists( $id, $base ) ) {
				return self::error( 'invalid_request' );
			}
		}

		$check = function( $stored, $sanitized ) use ( $ids, $changes, $base, $reviewed ) {
			$conflicts = array();

			foreach ( $changes as $id => $value ) {
				// A value the setting's own sanitization rejects outright (like an unknown dropdown option).
				if ( ! array_key_exists( $id, $sanitized ) ) {
					return self::error( 'invalid_request' );
				}

				$current = array_key_exists( $id, $stored ) ? $stored[ $id ] : '';
				$expected = array_key_exists( $id, $reviewed ) ? $reviewed[ $id ] : $base[ $id ];

				// Saved elsewhere with exactly this value already: nothing is lost.
				if ( ! self::same_setting_value( $current, $expected ) && ! self::same_setting_value( $current, $sanitized[ $id ] ) ) {
					$conflicts[] = $id;
				}
			}

			if ( $conflicts ) {
				$current = array();
				foreach ( $ids as $id ) {
					$current[ $id ] = array_key_exists( $id, $stored ) ? $stored[ $id ] : '';
				}

				return new WP_Error( 'wprm_email_collection_settings_conflict', __( 'These settings were changed elsewhere since you opened this page. Nothing was saved.', 'wp-recipe-maker' ), array(
					'status' => 409,
					'conflicts' => $conflicts,
					'settings' => $current,
				) );
			}

			return true;
		};

		$result = WPRM_Settings::update_settings_if( $changes, $check, array(
			'log_change' => true,
			'source' => 'form' === $scope ? 'email_collection_form' : 'email_collection_data',
		) );

		if ( is_wp_error( $result ) ) {
			return $result;
		}

		return array( 'settings' => self::get_scoped_settings( $scope ) );
	}

	/**
	 * Normalize reader-facing text to plain text.
	 *
	 * @since    20.0.0
	 * @param    mixed $value     Value to normalize.
	 * @param    int   $max       Maximum length in characters.
	 * @param    bool  $multiline Whether to keep line breaks.
	 */
	public static function normalize_text( $value, $max, $multiline = false ) {
		$value = is_scalar( $value ) ? (string) $value : '';
		$value = wp_check_invalid_utf8( $value, true );
		$value = wp_strip_all_tags( $value );
		$value = html_entity_decode( $value, ENT_QUOTES, 'UTF-8' );
		$value = str_replace( array( "\r\n", "\r" ), "\n", $value );

		if ( $multiline ) {
			$lines = array_map( 'trim', explode( "\n", preg_replace( '/[^\S\n]+/u', ' ', $value ) ) );
			$value = preg_replace( "/\n{3,}/", "\n\n", implode( "\n", $lines ) );
		} else {
			$value = preg_replace( '/\s+/u', ' ', $value );
		}

		$value = trim( (string) $value );
		return mb_substr( $value, 0, $max );
	}

	/**
	 * Get the privacy policy URL shown to readers.
	 *
	 * @since    20.0.0
	 */
	public static function get_privacy_url() {
		$url = trim( (string) self::setting( 'privacy_url' ) );

		if ( '' === $url && function_exists( 'get_privacy_policy_url' ) ) {
			$url = get_privacy_policy_url();
		}

		return self::sanitize_http_url( $url );
	}

	/**
	 * Sanitize an absolute http(s) URL, returning an empty string when invalid.
	 *
	 * @since    20.0.0
	 * @param    string $url URL to sanitize.
	 */
	public static function sanitize_http_url( $url ) {
		$url = trim( (string) $url );

		if ( '' === $url ) {
			return '';
		}
		if ( '/' === substr( $url, 0, 1 ) && '//' !== substr( $url, 0, 2 ) ) {
			$url = home_url( $url );
		}
		if ( ! preg_match( '#^https?://#i', $url ) ) {
			return '';
		}

		$url = esc_url_raw( $url, array( 'http', 'https' ) );
		return $url && strlen( $url ) <= 2048 && wp_parse_url( $url, PHP_URL_HOST ) ? $url : '';
	}

	/**
	 * Get the contact readers can use to withdraw or ask for deletion.
	 *
	 * @since    20.0.0
	 */
	public static function get_withdrawal_contact() {
		$value = trim( (string) self::setting( 'withdrawal_contact' ) );
		$empty = array( 'type' => '', 'value' => '', 'href' => '' );

		if ( '' === $value ) {
			return $empty;
		}
		if ( strlen( $value ) <= self::EMAIL_MAX_LENGTH && is_email( $value ) ) {
			return array( 'type' => 'email', 'value' => $value, 'href' => 'mailto:' . $value );
		}

		$url = self::sanitize_http_url( $value );
		return $url ? array( 'type' => 'url', 'value' => $url, 'href' => $url ) : $empty;
	}

	/**
	 * Locale of the wording shown to the current reader.
	 *
	 * @since    20.0.0
	 */
	public static function current_locale() {
		$locale = preg_replace( '/[^A-Za-z0-9_@.\-]/', '', (string) get_locale() );
		return substr( $locale ? $locale : 'en_US', 0, 20 );
	}

	/**
	 * Wording shown to readers in the current locale.
	 *
	 * This is the evidence content: every field a reader sees around their
	 * decision, including where the form was shown and that place's button
	 * labels. Appearance is deliberately excluded.
	 *
	 * @since    20.0.0
	 * @param    string $placement Place the form is shown in.
	 */
	public static function get_form_content( $placement = self::PLACEMENT ) {
		$place = self::get_place( $placement );
		if ( ! $place ) {
			$placement = self::PLACEMENT;
			$place = self::get_place( $placement );
		}

		$content = array(
			'schema' => self::CONTENT_SCHEMA,
			'purpose' => self::PURPOSE,
			'placement' => $placement,
			'locale' => self::current_locale(),
		);

		$settings = self::wording_settings( $place );
		foreach ( self::place_copy_fields( $place ) as $key => $field ) {
			// The button labels are the place's own; everything else is shared.
			$setting_key = $settings[ $key ];
			$value = self::normalize_text( self::setting( $setting_key ), $field['max'], $field['multiline'] );

			// Required wording falls back to the default instead of an empty control.
			if ( '' === $value && in_array( $key, self::required_copy_fields(), true ) ) {
				$value = self::normalize_text( WPRM_Settings::get_default( 'email_collection_' . $setting_key ), $field['max'], $field['multiline'] );
			}

			$content[ $key ] = $value;
		}

		$contact = self::get_withdrawal_contact();

		// Evidence records what readers saw: no contact link is shown without a contact.
		if ( '' === $contact['value'] ) {
			$content['contact_label'] = '';
		}
		$content['privacy_url'] = self::get_privacy_url();
		$content['withdrawal_contact'] = $contact['value'];

		return $content;
	}

	/**
	 * Stable revision key for wording.
	 *
	 * @since    20.0.0
	 * @param    array $content Form content.
	 */
	public static function revision_key( $content ) {
		return substr( hash( 'sha256', wp_json_encode( $content ) ), 0, 32 );
	}

	/**
	 * How long superseded wording is still accepted from cached pages.
	 *
	 * @since    20.0.0
	 */
	public static function revision_grace_seconds() {
		/**
		 * Filter how many days a superseded form revision stays valid for submissions.
		 *
		 * Covers full-page caches that keep serving older wording.
		 *
		 * @since 20.0.0
		 * @param int $days Grace period in days.
		 */
		$days = intval( apply_filters( 'wprm_email_collection_revision_grace_days', 14 ) );
		return max( 0, min( 90, $days ) ) * DAY_IN_SECONDS;
	}

	/**
	 * Get or create the revision for the current wording of a place.
	 *
	 * @since    20.0.0
	 * Issuing wording makes it the current revision of its place and locale and
	 * retires the others. Only a rendered page does that, and a signup that
	 * brings a revision the site does not hold. Without $issue nothing is
	 * written: wording that is not the known current revision comes back with ID 0.
	 *
	 * @param    bool   $verify    Verify the stored row instead of trusting the cached map.
	 * @param    string $placement Place the form is shown in.
	 * @param    bool   $issue     Store the wording as the current revision when it is not yet.
	 * @return   array|false Revision ID, key and content, or false when storage failed.
	 */
	public static function get_current_revision( $verify = false, $placement = self::PLACEMENT, $issue = true ) {
		if ( ! WPRM_Email_Collection_Database::is_installed() ) {
			return false;
		}

		$content = self::get_form_content( $placement );
		$key = self::revision_key( $content );
		// Each place has its own wording (its button labels), so its own current revision.
		$slot = $content['placement'] . '|' . $content['locale'];

		// Only the latest revision per place and locale skips the database, so
		// wording that changes back (A, B, A) still retires B.
		$seen = get_option( self::SEEN_OPTION, array() );
		$seen = is_array( $seen ) ? $seen : array();

		if ( isset( $seen[ $slot ]['key'], $seen[ $slot ]['id'] ) && $key === $seen[ $slot ]['key'] ) {
			$id = intval( $seen[ $slot ]['id'] );

			if ( ! $verify || self::revision_row_exists( $id, $key ) ) {
				return array( 'id' => $id, 'key' => $key, 'content' => $content );
			}
		}

		if ( ! $issue ) {
			return array( 'id' => 0, 'key' => $key, 'content' => $content );
		}

		$id = self::ensure_revision( $key, $content );
		if ( ! $id ) {
			return false;
		}

		unset( $seen[ $slot ] );
		$seen[ $slot ] = array( 'key' => $key, 'id' => $id );
		if ( count( $seen ) > 50 ) {
			$seen = array_slice( $seen, -50, null, true );
		}
		update_option( self::SEEN_OPTION, $seen, true );

		return array( 'id' => $id, 'key' => $key, 'content' => $content );
	}

	/**
	 * Check that a revision row exists.
	 *
	 * @since    20.0.0
	 * @param    int    $id  Revision row ID.
	 * @param    string $key Revision key.
	 */
	private static function revision_row_exists( $id, $key ) {
		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'revisions' );

		// A failed or cancelled lookup is "not verified": the caller then looks the revision up again.
		$found = WPRM_Email_Collection_Database::read( 'get_var', $wpdb->prepare( "SELECT id FROM `$table` WHERE id = %d AND revision_key = %s AND superseded_at IS NULL", $id, $key ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		return ! is_wp_error( $found ) && (bool) $found;
	}

	/**
	 * Store a revision and mark it as the current wording for its locale.
	 *
	 * @since    20.0.0
	 * @param    string $key     Revision key.
	 * @param    array  $content Form content.
	 * @return   int Revision row ID, or 0 on failure.
	 */
	private static function ensure_revision( $key, $content ) {
		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'revisions' );
		$now = WPRM_Email_Collection_Database::now();
		$select = $wpdb->prepare( "SELECT id, superseded_at FROM `$table` WHERE revision_key = %s", $key ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared

		// read(): a cancelled lookup would otherwise return a row of an earlier query.
		$row = WPRM_Email_Collection_Database::read( 'get_row', $select );
		if ( is_wp_error( $row ) ) {
			return 0;
		}
		if ( ! $row ) {
			WPRM_Email_Collection_Database::quiet( 'query', array( $wpdb->prepare(
				"INSERT IGNORE INTO `$table` (revision_key, purpose, placement, locale, content, created_at, superseded_at) VALUES (%s, %s, %s, %s, %s, %s, NULL)", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
				$key,
				$content['purpose'],
				$content['placement'],
				$content['locale'],
				wp_json_encode( $content ),
				$now
			) ) );
			$row = WPRM_Email_Collection_Database::read( 'get_row', $select );
		}

		if ( ! $row || is_wp_error( $row ) ) {
			return 0;
		}

		$id = intval( $row->id );

		// Other wording for this locale is no longer current; its grace period starts now.
		WPRM_Email_Collection_Database::quiet( 'query', array( $wpdb->prepare(
			"UPDATE `$table` SET superseded_at = %s WHERE purpose = %s AND placement = %s AND locale = %s AND superseded_at IS NULL AND id <> %d", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			$now,
			$content['purpose'],
			$content['placement'],
			$content['locale'],
			$id
		) ) );

		if ( null !== $row->superseded_at ) {
			WPRM_Email_Collection_Database::quiet( 'query', array( $wpdb->prepare( "UPDATE `$table` SET superseded_at = NULL WHERE id = %d", $id ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		}

		return $id;
	}

	/**
	 * Resolve a submitted revision key to wording the server issued.
	 *
	 * @since    20.0.0
	 * @param    string $key       Submitted revision key.
	 * @param    string $placement Place the request says the form was shown in.
	 * @return   array|WP_Error Revision row ID and placement, or error.
	 */
	public static function resolve_revision( $key, $placement = self::PLACEMENT ) {
		if ( ! is_string( $key ) || ! preg_match( '/^[a-f0-9]{32}$/', $key ) ) {
			return self::error( 'invalid_request' );
		}

		// A revision the site holds is judged by its stored state alone, without generating
		// any wording: a request cannot be trusted to run in the translation context of the
		// page that showed the form (REST may use the default language, and filters can
		// differ). Pages are what issue wording and retire what they no longer show.
		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'revisions' );
		$row = WPRM_Email_Collection_Database::read( 'get_row', $wpdb->prepare( "SELECT id, placement, superseded_at FROM `$table` WHERE revision_key = %s", $key ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( is_wp_error( $row ) ) {
			return self::error( 'storage_failed' );
		}

		if ( $row ) {
			// Current for its locale, or superseded recently enough for cached pages.
			$grace = self::revision_grace_seconds();
			if ( null === $row->superseded_at || ( 0 < $grace && strtotime( $row->superseded_at . ' UTC' ) >= WPRM_Email_Collection_Database::timestamp() - $grace ) ) {
				return array( 'id' => intval( $row->id ), 'placement' => $row->placement );
			}

			return self::error( 'revision_expired' );
		}

		// Not held (anymore): only this request's own current wording can match. It is
		// compared before anything is written, and stored only when it is the one submitted.
		$current = self::get_current_revision( false, $placement, false );
		if ( ! $current ) {
			return self::error( 'storage_failed' );
		}

		if ( hash_equals( $current['key'], $key ) ) {
			$current = self::get_current_revision( true, $placement );
			if ( ! $current ) {
				return self::error( 'storage_failed' );
			}

			return array( 'id' => $current['id'], 'placement' => $current['content']['placement'] );
		}

		return self::error( 'revision_expired' );
	}

	/*
	|--------------------------------------------------------------------------
	| Appearance
	|--------------------------------------------------------------------------
	*/

	/**
	 * Presets: one renderer, different spacing, borders and corners.
	 *
	 * @since    20.0.0
	 */
	public static function get_presets() {
		return array(
			'minimal' => array( 'spacing' => 'comfortable', 'corners' => 'rounded', 'border' => 'thin', 'shadow' => 'none' ),
			'soft' => array( 'spacing' => 'comfortable', 'corners' => 'pill', 'border' => 'none', 'shadow' => 'soft' ),
			'editorial' => array( 'spacing' => 'compact', 'corners' => 'square', 'border' => 'rule', 'shadow' => 'none' ),
		);
	}

	/**
	 * Fonts available for the form. Bundled fonts never load from a third party.
	 *
	 * @since    20.0.0
	 */
	public static function get_font_options() {
		$fonts = array(
			'inherit' => array( 'label' => __( 'Match site', 'wp-recipe-maker' ), 'family' => '' ),
			'system' => array( 'label' => __( 'System Font', 'wp-recipe-maker' ), 'family' => '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen-Sans, Ubuntu, Cantarell, "Helvetica Neue", sans-serif' ),
			'georgia' => array( 'label' => 'Georgia', 'family' => 'Georgia, serif' ),
			'arial' => array( 'label' => 'Arial', 'family' => 'Arial, Helvetica, sans-serif' ),
		);

		$bundled = array(
			'asar' => array( 'Asar', 'serif' ),
			'cormorant-garamond' => array( 'Cormorant Garamond', 'serif' ),
			'fraunces' => array( 'Fraunces', 'serif' ),
			'gloock' => array( 'Gloock', 'serif' ),
			'lora' => array( 'Lora', 'serif' ),
			'playfair-display' => array( 'Playfair Display', 'serif' ),
			'anton' => array( 'Anton', 'sans-serif' ),
			'inter' => array( 'Inter', 'sans-serif' ),
			'jost' => array( 'Jost', 'sans-serif' ),
			'mulish' => array( 'Mulish', 'sans-serif' ),
			'nunito' => array( 'Nunito', 'sans-serif' ),
			'open-sans' => array( 'Open Sans', 'sans-serif' ),
			'oswald' => array( 'Oswald', 'sans-serif' ),
			'poppins' => array( 'Poppins', 'sans-serif' ),
			'quicksand' => array( 'Quicksand', 'sans-serif' ),
			'amatic-sc' => array( 'Amatic SC', 'cursive' ),
			'caveat' => array( 'Caveat', 'cursive' ),
			'dancing-script' => array( 'Dancing Script', 'cursive' ),
			'pacifico' => array( 'Pacifico', 'cursive' ),
			'courier-prime' => array( 'Courier Prime', 'monospace' ),
		);

		foreach ( $bundled as $key => $font ) {
			$fonts[ $key ] = array(
				'label' => $font[0],
				'family' => '"' . $font[0] . '", ' . $font[1],
				'bundled' => true,
			);
		}

		return $fonts;
	}

	/**
	 * Default colors.
	 *
	 * @since    20.0.0
	 */
	public static function color_defaults() {
		return array(
			'accent' => '#1f2937',
			'button_text' => '#ffffff',
			'background' => '#ffffff',
			'text' => '#1f2937',
			'border' => '#d1d5db',
		);
	}

	/**
	 * Validate a hex color.
	 *
	 * @since    20.0.0
	 * @param    mixed  $value    Color to validate.
	 * @param    string $fallback Fallback color.
	 */
	public static function sanitize_color( $value, $fallback ) {
		$value = is_string( $value ) ? strtolower( trim( $value ) ) : '';
		return preg_match( '/^#([0-9a-f]{3}|[0-9a-f]{6})$/', $value ) ? $value : $fallback;
	}

	/**
	 * WCAG contrast ratio between two hex colors.
	 *
	 * @since    20.0.0
	 * @param    string $first  First color.
	 * @param    string $second Second color.
	 */
	public static function contrast_ratio( $first, $second ) {
		$luminance = function( $hex ) {
			$hex = ltrim( $hex, '#' );
			if ( 3 === strlen( $hex ) ) {
				$hex = $hex[0] . $hex[0] . $hex[1] . $hex[1] . $hex[2] . $hex[2];
			}
			$channels = array();
			foreach ( array( 0, 2, 4 ) as $offset ) {
				$channel = hexdec( substr( $hex, $offset, 2 ) ) / 255;
				$channels[] = $channel <= 0.03928 ? $channel / 12.92 : pow( ( $channel + 0.055 ) / 1.055, 2.4 );
			}
			return 0.2126 * $channels[0] + 0.7152 * $channels[1] + 0.0722 * $channels[2];
		};

		$lighter = max( $luminance( $first ), $luminance( $second ) );
		$darker = min( $luminance( $first ), $luminance( $second ) );
		return round( ( $lighter + 0.05 ) / ( $darker + 0.05 ), 2 );
	}

	/**
	 * Resolved appearance for the form renderer.
	 *
	 * @since    20.0.0
	 * @param    bool $include_font_css Include @font-face rules for selected bundled fonts.
	 */
	public static function get_appearance( $include_font_css = false ) {
		$presets = self::get_presets();
		$preset = self::setting( 'preset' );
		$preset = isset( $presets[ $preset ] ) ? $preset : 'minimal';
		$resolved = $presets[ $preset ];

		$overrides = array();
		$allowed = array(
			'spacing' => array( 'compact', 'comfortable' ),
			'corners' => array( 'square', 'rounded', 'pill' ),
		);
		foreach ( $allowed as $key => $options ) {
			$value = self::setting( $key );
			$overrides[ $key ] = in_array( $value, $options, true ) ? $value : null;
			if ( $overrides[ $key ] ) {
				$resolved[ $key ] = $overrides[ $key ];
			}
		}

		$colors = array();
		foreach ( self::color_defaults() as $key => $default ) {
			$colors[ $key ] = self::sanitize_color( self::setting( 'color_' . $key ), $default );
		}

		$font_options = self::get_font_options();
		$fonts = array();
		$font_css = '';
		foreach ( array( 'heading', 'body' ) as $key ) {
			$font = self::setting( 'font_' . $key );
			$font = isset( $font_options[ $font ] ) ? $font : 'inherit';
			$fonts[ $key ] = array(
				'key' => $font,
				'family' => $font_options[ $font ]['family'],
			);

			if ( $include_font_css && ! empty( $font_options[ $font ]['bundled'] ) && false === strpos( $font_css, '/*wprm-font:' . $font . '*/' ) ) {
				$font_css .= '/*wprm-font:' . $font . '*/' . WPRM_Template_Fonts::get_css_for_font( $font );
			}
		}

		$appearance = array(
			'preset' => $preset,
			'spacing' => $resolved['spacing'],
			'corners' => $resolved['corners'],
			'border' => $resolved['border'],
			'shadow' => $resolved['shadow'],
			'overrides' => $overrides,
			'colors' => $colors,
			'fonts' => $fonts,
			'contrast' => array(
				'button' => self::contrast_ratio( $colors['button_text'], $colors['accent'] ),
				'text' => self::contrast_ratio( $colors['text'], $colors['background'] ),
			),
		);

		if ( $include_font_css ) {
			$appearance['font_face_css'] = $font_css;
		}

		return $appearance;
	}

	/**
	 * Load all bundled fonts on the settings page for the form preview.
	 *
	 * @since    20.0.0
	 */
	public static function settings_page_fonts() {
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : false;

		if ( $screen && in_array( $screen->id, array( 'wp-recipe-maker_page_wprm_settings', self::editor_screen_id() ), true ) && self::can_manage() ) {
			echo '<style type="text/css">' . WPRM_Template_Fonts::get_css_for_all_fonts() . '</style>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
		}
	}

	/*
	|--------------------------------------------------------------------------
	| Public configuration
	|--------------------------------------------------------------------------
	*/

	/**
	 * Form configuration for the reader prompt in a place. Contains no email records.
	 *
	 * @since    20.0.0
	 * @param    string $placement Place to show the form in.
	 * @param    bool   $issue     Store the wording as the current revision (a rendered page), or only describe it.
	 * @param    bool   $verify    Check the stored row instead of trusting the cached map, for a form that replaces refused wording.
	 * @return   array|false Configuration, or false when readers are not asked there.
	 */
	public static function get_public_form( $placement = self::PLACEMENT, $issue = true, $verify = false ) {
		return self::is_place_active( $placement ) ? self::current_form( $placement, $issue, $verify ) : false;
	}

	/**
	 * Form for the current wording of a place, without checking whether the place asks readers.
	 *
	 * @since    20.0.0
	 * @param    string $placement Place to show the form in.
	 * @param    bool   $issue     Store the wording as the current revision when it is not yet.
	 * @param    bool   $verify    Check the stored row instead of trusting the cached map.
	 * @return   array|false Configuration, or false when storage failed.
	 */
	private static function current_form( $placement, $issue = true, $verify = false ) {
		$revision = self::get_current_revision( $verify, $placement, $issue );
		return $revision ? self::format_form( $revision ) : false;
	}

	/**
	 * Format a form revision for rendering.
	 *
	 * @since    20.0.0
	 * @param    array $revision Revision with key and content.
	 */
	public static function format_form( $revision ) {
		$content = $revision['content'];
		$contact = self::get_withdrawal_contact();

		$place = self::get_place( $content['placement'] );
		$copy = array();
		foreach ( self::place_copy_fields( $place ? $place : array() ) as $key => $field ) {
			// Revisions saved before a field existed simply did not show it.
			$copy[ $key ] = isset( $content[ $key ] ) ? $content[ $key ] : '';
		}
		$copy['privacy_url'] = $content['privacy_url'];
		$copy['withdrawal_contact'] = array(
			'type' => $contact['value'] === $content['withdrawal_contact'] ? $contact['type'] : '',
			'value' => $content['withdrawal_contact'],
			'href' => $contact['value'] === $content['withdrawal_contact'] ? $contact['href'] : '',
		);

		return array(
			'version' => 1,
			'revision' => $revision['key'],
			'purpose' => $content['purpose'],
			'placement' => $content['placement'],
			// Not part of the evidence: how the reader script uses the form (see places()).
			'kind' => $place ? $place['kind'] : self::KIND_GATE,
			'locale' => $content['locale'],
			'copy' => $copy,
			'appearance' => self::get_appearance( true ),
			'fields' => array(
				'email' => array(
					'name' => 'email',
					'type' => 'email',
					'autocomplete' => 'email',
					'max_length' => self::EMAIL_MAX_LENGTH,
				),
				'honeypot' => 'website',
			),
		);
	}

	/**
	 * Data added to the wprm_public script. No email records, ever.
	 *
	 * @since    20.0.0
	 */
	public static function public_localize() {
		if ( ! self::page_offers_prompt() ) {
			return array( 'enabled' => false );
		}

		// Only places that ask readers right now; a place that is off or not
		// available on this site is simply absent, so its action goes ahead.
		$forms = array();
		$appearance = null;
		foreach ( self::active_places() as $placement ) {
			$form = self::current_form( $placement );
			if ( $form ) {
				// The look is shared by every place: sent once.
				$appearance = $form['appearance'];
				unset( $form['appearance'] );
				$forms[ $placement ] = $form;
			}
		}

		if ( ! $forms ) {
			return array( 'enabled' => false );
		}

		return array(
			'enabled' => true,
			'endpoints' => array(
				'form' => rest_url( 'wp-recipe-maker/v1/email-collection/form' ),
				'signup' => rest_url( 'wp-recipe-maker/v1/email-collection/signup' ),
				'email_recipe' => rest_url( 'wp-recipe-maker/v1/email-collection/email-recipe' ),
			),
			'appearance' => $appearance,
			'places' => $forms,
		);
	}

	/**
	 * Whether this page may offer the prompt at all (not a preview, not switched off by a filter).
	 *
	 * @since    20.0.0
	 */
	public static function page_offers_prompt() {
		// Previews never show the prompt, so they can never collect an address.
		$preview = ( function_exists( 'is_preview' ) && is_preview() ) || ( function_exists( 'is_customize_preview' ) && is_customize_preview() );

		/**
		 * Filter whether the signup prompt is offered on this page.
		 *
		 * Lets another print-gate integration prevent stacked prompts. Capture
		 * itself stays protected by the server-side checks.
		 *
		 * @since 20.0.0
		 * @param bool $show Whether to offer the prompt.
		 */
		return ! $preview && (bool) apply_filters( 'wprm_email_collection_show_prompt', true );
	}

	/**
	 * Add authorized management metadata to the Manage page.
	 *
	 * @since    20.0.0
	 * @param    array $data Manage page data.
	 */
	public static function manage_localize( $data ) {
		$data['email_collection'] = self::admin_metadata();
		return $data;
	}

	/**
	 * Add authorized availability metadata to WPRM admin pages.
	 *
	 * @since    20.0.0
	 * @param    array $data Admin data.
	 */
	public static function admin_localize( $data ) {
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : false;

		// The Manage page gets the same data through wprm_admin_manage_localize.
		if ( $screen && in_array( $screen->id, array( 'wp-recipe-maker_page_wprm_settings', 'wp-recipe-maker_page_wprm_manage', self::editor_screen_id() ), true ) ) {
			$data['email_collection'] = self::admin_metadata();
		}

		return $data;
	}

	/**
	 * Screen ID of the hidden signup form editor page.
	 *
	 * @since    20.0.0
	 */
	public static function editor_screen_id() {
		return 'admin_page_' . self::EDITOR_PAGE;
	}

	/**
	 * Availability and route metadata for administrators. No email records or counts.
	 *
	 * @since    20.0.0
	 */
	public static function admin_metadata() {
		if ( ! self::can_manage() ) {
			return array( 'can_manage' => false );
		}

		$manage = rest_url( 'wp-recipe-maker/v1/manage/' );

		return array(
			'can_manage' => true,
			// Most contacts one bulk or export request takes.
			'max_ids' => self::MAX_IDS,
			'storage_ready' => WPRM_Email_Collection_Database::is_installed(),
			// The tables were set up at some point, at whatever version: storage that is not ready is then a problem, not a first setup.
			'storage_known' => false !== get_option( WPRM_Email_Collection_Database::VERSION_OPTION, false ),
			'capture' => self::capture_status(),
			'warnings' => self::setup_warnings(),
			'premium_active' => WPRM_Addons::is_active( 'premium' ),
			'retention_days' => self::retention_days(),
			'enabled' => (bool) self::setting( 'enabled' ),
			'settings_url' => WPRM_Settings_Page::get_url( 'email_collection_enabled' ),
			'editor_url' => admin_url( 'admin.php?page=' . self::EDITOR_PAGE ),
			'data_settings_url' => admin_url( 'admin.php?page=wprm_manage&wprm_email_settings=data#/email-contacts' ),
			'data_fields' => self::data_setting_fields(),
			'privacy_settings_url' => admin_url( 'options-privacy.php' ),
			'print_settings_url' => WPRM_Settings_Page::get_url( 'print_access' ),
			'pdf_settings_url' => WPRM_Settings_Page::get_url( 'pdf_download_enabled' ),
			'collections_settings_url' => WPRM_Settings_Page::get_url( 'recipe_collections_print' ),
			'template_editor_url' => admin_url( 'admin.php?page=wprm_template_editor' ),
			'places' => array_values( self::place_statuses() ),
			// Admin screens only, never a public page view: one or two small queries.
			'recipe_emails_paused' => WPRM_Email_Collection_Database::is_installed() && 'lost' === WPRM_Email_Collection_Blocks::state(),
			'manage_url' => admin_url( 'admin.php?page=wprm_manage#/email-contacts' ),
			'presets' => self::get_presets(),
			'fonts' => self::get_font_options(),
			'color_defaults' => self::color_defaults(),
			'endpoints' => array(
				'list' => $manage . 'email-contacts',
				'contact' => $manage . 'email-contacts/',
				'bulk' => $manage . 'email-contacts/bulk',
				'status' => $manage . 'email-collection/status',
				'cleanup' => $manage . 'email-collection/cleanup',
				'purge' => $manage . 'email-collection/purge',
				'clear_blocks' => $manage . 'email-collection/blocks/clear',
				'start_over_blocks' => $manage . 'email-collection/blocks/start-over',
				'export' => $manage . 'email-collection/export',
				'preview' => $manage . 'email-collection/preview',
				'form_settings' => $manage . 'email-collection/settings/form',
				'data_settings' => $manage . 'email-collection/settings/data',
			),
			'download' => array(
				'url' => admin_url( 'admin-ajax.php' ),
				'action' => 'wprm_email_collection_export',
				'nonce' => wp_create_nonce( 'wprm_email_collection_export' ),
				'method' => 'POST',
			),
		);
	}

	/*
	|--------------------------------------------------------------------------
	| Validation and eligibility
	|--------------------------------------------------------------------------
	*/

	/**
	 * Validate an email address without altering it.
	 *
	 * Only surrounding whitespace is removed. Plus tags, dots and letter case are
	 * preserved. Addresses must be ASCII (internationalized domains in punycode),
	 * at most 254 characters with a local part of at most 64.
	 *
	 * @since    20.0.0
	 * @param    mixed $email Submitted email.
	 * @return   string|WP_Error Validated email or error.
	 */
	public static function validate_email( $email ) {
		if ( ! is_string( $email ) ) {
			return self::error( 'invalid_email' );
		}

		$email = trim( $email, " \t\n\r\0\x0B" );
		$at = strrpos( $email, '@' );

		if ( '' === $email
			|| strlen( $email ) > self::EMAIL_MAX_LENGTH
			|| ! preg_match( '/^[\x21-\x7E]+$/', $email )
			|| false === $at
			|| $at > 64
			|| is_email( $email ) !== $email ) {
			return self::error( 'invalid_email' );
		}

		return $email;
	}

	/**
	 * Comparison key: the full address lowercased. Nothing is stripped.
	 *
	 * @since    20.0.0
	 * @param    string $email Email address.
	 */
	public static function comparison_key( $email ) {
		return strtolower( trim( (string) $email ) );
	}

	/**
	 * Hash of the comparison key, used for the unique index.
	 *
	 * @since    20.0.0
	 * @param    string $email Email address.
	 */
	public static function email_hash( $email ) {
		return hash( 'sha256', self::comparison_key( $email ) );
	}

	/**
	 * Check that a recipe and its source are publicly printable by this visitor.
	 *
	 * Uses the existing print permission and public rendering context checks.
	 * Previews, drafts, private and password-protected content never qualify.
	 *
	 * @since    20.0.0
	 * @param    int $recipe_id Recipe being printed.
	 * @param    int $post_id   Optional post the recipe was shown in.
	 * @return   array|WP_Error Recipe and source post IDs, or error.
	 */
	public static function resolve_source( $recipe_id, $post_id = 0 ) {
		$recipe_id = intval( $recipe_id );
		$post_id = intval( $post_id );

		if ( $recipe_id <= 0 || ! WPRM_Print::has_access() ) {
			return self::error( 'not_eligible' );
		}

		$parameters = $post_id > 0 ? array( 'wprm_public_post' => (string) $post_id ) : array();
		$public_post_id = 0;
		$recipe = WPRM_Recipe_Manager::get_recipe_with_public_context( $recipe_id, $parameters, $public_post_id );

		if ( ! $recipe || ! WPRM_Print::has_permission( $recipe, $public_post_id ) ) {
			return self::error( 'not_eligible' );
		}

		$source_post_id = 0;
		if ( $public_post_id ) {
			if ( ! self::is_public_post( $public_post_id ) ) {
				return self::error( 'not_eligible' );
			}
			$source_post_id = intval( $public_post_id );
		} else {
			if ( ! self::is_public_post( $recipe_id, true ) ) {
				return self::error( 'not_eligible' );
			}

			$parent_id = intval( $recipe->parent_post_id() );
			if ( $parent_id && $parent_id !== $recipe_id ) {
				if ( ! self::is_public_post( $parent_id ) ) {
					return self::error( 'not_eligible' );
				}
				$source_post_id = $parent_id;
			}
		}

		return array(
			'recipe_id' => $recipe_id,
			'post_id' => $source_post_id,
		);
	}

	/**
	 * Source of a request from a place that names no single recipe (like a Recipe Collections print).
	 *
	 * The page is recorded only when it is publicly viewable; an unknown page
	 * (0) is allowed, because collections can be shown outside a post.
	 *
	 * The page is reported by the reader's browser and NOT verified to show
	 * Recipe Collections: collections can be rendered by page builders,
	 * widgets or theme templates outside the post content, so a content check
	 * would reject real pages. For these places the stored post ID only means
	 * "a public page the browser named". Who may be asked here is decided by
	 * the place's visitor rule (see places()), not by this page.
	 *
	 * @since    20.0.0
	 * @param    int $recipe_id Must be 0: these places have no recipe.
	 * @param    int $post_id   Optional page the form was shown on.
	 * @return   array|WP_Error Recipe (0) and post IDs, or error.
	 */
	public static function resolve_page_source( $recipe_id, $post_id = 0 ) {
		$post_id = intval( $post_id );

		if ( 0 !== intval( $recipe_id ) ) {
			return self::error( 'invalid_request' );
		}
		if ( ! WPRM_Print::has_access() ) {
			return self::error( 'not_eligible' );
		}
		if ( $post_id > 0 && ! self::is_public_post( $post_id ) ) {
			return self::error( 'not_eligible' );
		}

		return array(
			'recipe_id' => 0,
			'post_id' => max( 0, $post_id ),
		);
	}

	/**
	 * Check if a post is publicly viewable without a password.
	 *
	 * @since    20.0.0
	 * @param    int  $post_id   Post ID.
	 * @param    bool $is_recipe Whether this is the recipe itself (recipe posts are not publicly queryable).
	 */
	private static function is_public_post( $post_id, $is_recipe = false ) {
		$post = get_post( $post_id );

		if ( ! $post instanceof WP_Post || '' !== $post->post_password ) {
			return false;
		}

		if ( $is_recipe ) {
			return WPRM_POST_TYPE === $post->post_type && 'publish' === $post->post_status;
		}

		return function_exists( 'is_post_publicly_viewable' ) ? is_post_publicly_viewable( $post ) : 'publish' === $post->post_status;
	}

	/*
	|--------------------------------------------------------------------------
	| Capture
	|--------------------------------------------------------------------------
	*/

	/**
	 * Handle a public signup request.
	 *
	 * Callers must only expose the generic result to the reader: nothing about
	 * whether the address existed, was suppressed or was stored.
	 *
	 * @since    20.0.0
	 * @param    array $input Validated request shape: email, revision, recipe_id, post_id, placement, submission_id, website.
	 * @return   array|WP_Error Internal result, or error.
	 */
	public static function submit_signup( $input ) {
		if ( ! self::is_capture_available() ) {
			return self::error( 'unavailable' );
		}

		// Without working counters there is no limit, so nothing is accepted.
		$limited = WPRM_Email_Collection_Rate_Limit::hit();
		if ( is_wp_error( $limited ) ) {
			return self::error( 'temporarily_unavailable' );
		}
		if ( true !== $limited ) {
			return self::error( 'rate_limited', array( 'retry_after' => intval( $limited ) ) );
		}

		// Filled honeypot: same response, nothing stored.
		if ( isset( $input['website'] ) && '' !== $input['website'] ) {
			return array( 'stored' => false, 'reason' => 'honeypot' );
		}

		$email = self::validate_email( isset( $input['email'] ) ? $input['email'] : '' );
		if ( is_wp_error( $email ) ) {
			return $email;
		}

		$placement = isset( $input['placement'] ) ? $input['placement'] : '';
		$place = self::get_place( $placement );
		// A place the reader starts has its own route (WPRM_Email_Collection_Recipe_Email).
		if ( ! $place || self::KIND_GATE !== $place['kind'] ) {
			return self::error( 'invalid_request' );
		}
		// Switched off, or its feature is not available here: the reader just continues.
		if ( ! self::is_place_active( $placement ) ) {
			return self::error( 'unavailable' );
		}

		$recipe_id = isset( $input['recipe_id'] ) ? intval( $input['recipe_id'] ) : 0;
		$post_id = isset( $input['post_id'] ) ? $input['post_id'] : 0;
		if ( $place['recipe'] ) {
			if ( $recipe_id <= 0 ) {
				return self::error( 'invalid_request' );
			}
			$source = self::resolve_source( $recipe_id, $post_id );
		} else {
			$source = self::resolve_page_source( $recipe_id, $post_id );
		}
		if ( is_wp_error( $source ) ) {
			return $source;
		}

		$revision = self::resolve_revision( isset( $input['revision'] ) ? $input['revision'] : '', $placement );
		if ( is_wp_error( $revision ) ) {
			return $revision;
		}
		// Wording shown in another place is not evidence for this one.
		if ( $revision['placement'] !== $placement ) {
			return self::error( 'invalid_request' );
		}

		$result = self::store_request( $email, $revision['id'], $source, isset( $input['submission_id'] ) ? $input['submission_id'] : '', $placement );
		if ( is_wp_error( $result ) ) {
			return self::error( 'storage_failed' );
		}

		$result['stored'] = true;
		return $result;
	}

	/**
	 * Store a signup request and its evidence atomically.
	 *
	 * One contact exists per purpose and comparison key (unique index). The
	 * contact row is locked for the rest of the transaction, so parallel
	 * requests for one address are serialized. Each contact keeps one consent
	 * event per form revision (unique index), bounded per contact: a full
	 * contact keeps its first event and the most recent ones. Suppressed
	 * contacts are never reactivated or extended by a request. A retry of the
	 * submission accepted last (same client identifier) changes nothing.
	 * Deadlocks and lock timeouts are retried.
	 *
	 * @since    20.0.0
	 * @param    string $email         Validated email.
	 * @param    int    $revision_id   Form revision row ID.
	 * @param    array  $source        Recipe and post IDs.
	 * @param    string $submission_id Optional client retry identifier.
	 * @param    string $placement     Place the form was shown in.
	 * @return   array|WP_Error Result details, or error.
	 */
	public static function store_request( $email, $revision_id, $source, $submission_id = '', $placement = self::PLACEMENT ) {
		$submission_hash = is_string( $submission_id ) && preg_match( '/^[A-Za-z0-9_\-]{8,64}$/', $submission_id ) ? hash( 'sha256', $submission_id ) : '';

		for ( $attempt = 1; $attempt <= 3; $attempt++ ) {
			$result = WPRM_Email_Collection_Database::transaction( function() use ( $email, $revision_id, $source, $submission_hash, $placement ) {
				return WPRM_Email_Collection::store_request_in_transaction( $email, $revision_id, $source, $submission_hash, $placement );
			} );

			if ( ! is_wp_error( $result ) ) {
				return $result;
			}

			$data = $result->get_error_data();
			$db_error = is_array( $data ) && isset( $data['db_error'] ) ? $data['db_error'] : '';
			if ( ! preg_match( '/deadlock|lock wait timeout/i', $db_error ) ) {
				break;
			}
		}

		return $result;
	}

	/**
	 * Transaction body for store_request(). Do not call directly.
	 *
	 * @since    20.0.0
	 * @param    string $email           Validated email.
	 * @param    int    $revision_id     Form revision row ID.
	 * @param    array  $source          Recipe and post IDs.
	 * @param    string $submission_hash Hashed client retry identifier.
	 * @param    string $placement       Place the form was shown in.
	 */
	public static function store_request_in_transaction( $email, $revision_id, $source, $submission_hash, $placement = self::PLACEMENT ) {
		global $wpdb;
		$contacts = WPRM_Email_Collection_Database::table( 'contacts' );
		$consents = WPRM_Email_Collection_Database::table( 'consents' );
		$revisions = WPRM_Email_Collection_Database::table( 'revisions' );
		$now = WPRM_Email_Collection_Database::now();
		$hash = self::email_hash( $email );
		$public_id = WPRM_Email_Collection_Database::generate_public_id();
		// The database error comes from the failed read itself when there is one:
		// wpdb's last_error only describes the most recent statement.
		$failed = function( $code, $read_error = null ) use ( $wpdb ) {
			$data = is_wp_error( $read_error ) ? $read_error->get_error_data() : null;
			$db_error = is_array( $data ) && isset( $data['db_error'] ) ? $data['db_error'] : $wpdb->last_error;
			return new WP_Error( 'wprm_email_collection_' . $code, $code, array( 'db_error' => $db_error ) );
		};

		// Evidence must reference stored wording.
		$revision_found = WPRM_Email_Collection_Database::read( 'get_var', $wpdb->prepare( "SELECT id FROM `$revisions` WHERE id = %d", $revision_id ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( is_wp_error( $revision_found ) ) {
			return $failed( 'revision_read', $revision_found );
		}
		if ( ! $revision_found ) {
			return $failed( 'revision_missing' );
		}

		// Creates the contact, or takes an exclusive lock on the existing one.
		$inserted = $wpdb->query( $wpdb->prepare(
			"INSERT INTO `$contacts` (public_id, purpose, email, email_hash, status, verification, record_revision, request_count, source_recipe_id, source_post_id, last_submission_hash, created_at, last_requested_at, status_changed_at, updated_at) VALUES (%s, %s, %s, %s, %s, %s, 1, 1, %d, %d, %s, %s, %s, NULL, %s) ON DUPLICATE KEY UPDATE updated_at = updated_at", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			$public_id,
			self::PURPOSE,
			$email,
			$hash,
			self::STATUS_REQUESTED,
			self::VERIFICATION_UNVERIFIED,
			$source['recipe_id'],
			$source['post_id'],
			$submission_hash,
			$now,
			$now,
			$now
		) );
		if ( false === $inserted ) {
			return $failed( 'contact_write' );
		}

		$contact = WPRM_Email_Collection_Database::read( 'get_row', $wpdb->prepare( "SELECT id, public_id, status, last_requested_at, last_submission_hash FROM `$contacts` WHERE purpose = %s AND email_hash = %s FOR UPDATE", self::PURPOSE, $hash ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( ! $contact || is_wp_error( $contact ) ) {
			return $failed( 'contact_read', $contact );
		}

		$created = hash_equals( $public_id, (string) $contact->public_id );
		$result = array(
			'contact_id' => $contact->public_id,
			'contact_created' => $created,
			'event_created' => false,
			'suppressed' => false,
		);

		// Repeated anonymous requests never clear or extend a suppression.
		if ( self::STATUS_SUPPRESSED === $contact->status ) {
			$result['suppressed'] = true;
			return $result;
		}

		// Locking reads: a plain read could use a snapshot from before a parallel
		// request for this address committed its evidence.
		$existing = false;
		$event_count = 0;
		$cutoff = self::retention_cutoff();
		if ( ! $created && $cutoff && $contact->last_requested_at < $cutoff ) {
			// Cron would have erased the whole contact. Replace it in this same
			// transaction so dates, source, identity and counts start afresh too.
			// A new internal ID also respects previously previewed export bounds.
			if ( false === $wpdb->query( $wpdb->prepare( "DELETE FROM `$consents` WHERE contact_id = %d", $contact->id ) ) ) {
				return $failed( 'expired_evidence_delete' );
			}
			if ( 1 !== intval( $wpdb->query( $wpdb->prepare( "DELETE FROM `$contacts` WHERE id = %d", $contact->id ) ) ) ) {
				return $failed( 'expired_contact_delete' );
			}
			return self::store_request_in_transaction( $email, $revision_id, $source, $submission_hash, $placement );
		}

		// A retry of the submission that was accepted last (the reader's browser
		// sends the same identifier again when it did not get the answer) is one
		// request: answered as stored, with count, date and evidence untouched.
		if ( ! $created && '' !== $submission_hash && hash_equals( (string) $contact->last_submission_hash, $submission_hash ) ) {
			$result['repeated'] = true;
			return $result;
		}

		if ( ! $created ) {
			$existing = WPRM_Email_Collection_Database::read( 'get_var', $wpdb->prepare( "SELECT id FROM `$consents` WHERE contact_id = %d AND action = %s AND form_revision_id = %d FOR UPDATE", $contact->id, self::ACTION_SIGNUP, $revision_id ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			if ( is_wp_error( $existing ) ) {
				return $failed( 'evidence_read', $existing );
			}
			$event_count = WPRM_Email_Collection_Database::read( 'get_var', $wpdb->prepare( "SELECT COUNT(*) FROM `$consents` WHERE contact_id = %d FOR UPDATE", $contact->id ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			if ( is_wp_error( $event_count ) ) {
				return $failed( 'evidence_read', $event_count );
			}
			$event_count = intval( $event_count );
		}

		if ( ! $existing && $event_count >= self::MAX_EVENTS_PER_CONTACT ) {
			// Full: make room for the wording of this request. The first event
			// (what the reader originally agreed to) and the most recent ones
			// stay; the oldest in between goes.
			$drop = WPRM_Email_Collection_Database::read( 'get_col', $wpdb->prepare( "SELECT id FROM `$consents` WHERE contact_id = %d ORDER BY id ASC LIMIT %d, %d FOR UPDATE", $contact->id, 1, $event_count - self::MAX_EVENTS_PER_CONTACT + 1 ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			if ( is_wp_error( $drop ) ) {
				return $failed( 'evidence_read', $drop );
			}
			$drop = array_map( 'intval', (array) $drop );
			if ( ! $drop ) {
				return $failed( 'evidence_trim' );
			}
			$dropped = $wpdb->query( $wpdb->prepare( "DELETE FROM `$consents` WHERE contact_id = %d AND id IN (" . implode( ', ', array_fill( 0, count( $drop ), '%d' ) ) . ')', array_merge( array( $contact->id ), $drop ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			if ( count( $drop ) !== intval( $dropped ) ) {
				return $failed( 'evidence_trim' );
			}
		}

		if ( ! $existing ) {
			$event_public_id = WPRM_Email_Collection_Database::generate_public_id();
			$event = $wpdb->query( $wpdb->prepare(
				"INSERT INTO `$consents` (public_id, contact_id, action, purpose, placement, form_revision_id, recipe_id, post_id, submission_hash, created_at) VALUES (%s, %d, %s, %s, %s, %d, %d, %d, %s, %s)", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
				$event_public_id,
				$contact->id,
				self::ACTION_SIGNUP,
				self::PURPOSE,
				$placement,
				$revision_id,
				$source['recipe_id'],
				$source['post_id'],
				$submission_hash,
				$now
			) );
			if ( 1 !== intval( $event ) ) {
				return $failed( 'event_write' );
			}

			$result['event_created'] = true;
			$result['event_id'] = $event_public_id;
		}

		// A contact must never exist without evidence.
		if ( $created && ! $result['event_created'] ) {
			return $failed( 'evidence_missing' );
		}

		if ( ! $created ) {
			$updated = $wpdb->query( $wpdb->prepare( "UPDATE `$contacts` SET last_requested_at = %s, request_count = request_count + 1, record_revision = record_revision + 1, last_submission_hash = %s, updated_at = %s WHERE id = %d", $now, $submission_hash, $now, $contact->id ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			if ( 1 !== intval( $updated ) ) {
				return $failed( 'contact_update' );
			}
		}

		return $result;
	}

	/*
	|--------------------------------------------------------------------------
	| Management
	|--------------------------------------------------------------------------
	*/

	/**
	 * Normalize DataTable filters into a validated filter array.
	 *
	 * @since    20.0.0
	 * @param    mixed $filtered DataTable filters: list of { id, value }.
	 * @return   array|WP_Error Normalized filters, or error.
	 */
	public static function normalize_filters( $filtered ) {
		$filters = array();

		if ( empty( $filtered ) ) {
			return $filters;
		}
		if ( ! is_array( $filtered ) || count( $filtered ) > 10 ) {
			return self::error( 'invalid_filter' );
		}

		foreach ( $filtered as $filter ) {
			if ( ! is_array( $filter ) || ! isset( $filter['id'] ) || ! is_string( $filter['id'] ) || ! array_key_exists( 'value', $filter ) || ! is_scalar( $filter['value'] ) ) {
				return self::error( 'invalid_filter' );
			}

			$value = trim( (string) $filter['value'] );

			switch ( $filter['id'] ) {
				case 'email':
					if ( strlen( $value ) > self::EMAIL_MAX_LENGTH ) {
						return self::error( 'invalid_filter' );
					}
					if ( '' !== $value ) {
						$filters['email'] = $value;
					}
					break;
				case 'state':
				case 'status':
					$value = '' === $value ? 'all' : $value;
					if ( ! in_array( $value, array( 'all', 'eligible', 'requested', 'expired', 'suppressed' ), true ) ) {
						return self::error( 'invalid_filter' );
					}
					$filters['state'] = $value;
					break;
				case 'created_at':
					if ( '' === $value ) {
						break;
					}
					$range = self::date_prefix_range( $value );
					if ( ! $range ) {
						return self::error( 'invalid_filter' );
					}
					$filters['created_from'] = $range[0];
					$filters['created_before'] = $range[1];
					break;
				case 'source_recipe_id':
				case 'recipe_id':
				case 'source_post_id':
				case 'post_id':
					if ( '' === $value ) {
						break;
					}
					if ( ! ctype_digit( $value ) || strlen( $value ) > 19 ) {
						return self::error( 'invalid_filter' );
					}
					$filters[ false !== strpos( $filter['id'], 'recipe' ) ? 'recipe_id' : 'post_id' ] = intval( $value );
					break;
				default:
					return self::error( 'invalid_filter' );
			}
		}

		return $filters;
	}

	/**
	 * Convert a site-local YYYY, YYYY-MM or YYYY-MM-DD prefix into a UTC range.
	 *
	 * @since    20.0.0
	 * @param    string $value Date prefix.
	 * @return   array|false Inclusive start and exclusive end, or false.
	 */
	private static function date_prefix_range( $value ) {
		if ( ! preg_match( '/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/', $value, $match ) ) {
			return false;
		}

		$year = intval( $match[1] );
		$month = isset( $match[2] ) ? intval( $match[2] ) : 1;
		$day = isset( $match[3] ) ? intval( $match[3] ) : 1;
		if ( $year < 2000 || $year > 2200 || ! checkdate( $month, $day, $year ) ) {
			return false;
		}

		$utc = new DateTimeZone( 'UTC' );
		$start = new DateTimeImmutable( sprintf( '%04d-%02d-%02d 00:00:00', $year, $month, $day ), wp_timezone() );
		$interval = isset( $match[3] ) ? '+1 day' : ( isset( $match[2] ) ? '+1 month' : '+1 year' );
		$end = $start->modify( $interval );

		return array( $start->setTimezone( $utc )->format( 'Y-m-d H:i:s' ), $end->setTimezone( $utc )->format( 'Y-m-d H:i:s' ) );
	}

	/**
	 * Build a WHERE clause for contact queries.
	 *
	 * @since    20.0.0
	 * @param    array $filters Normalized filters, optionally with ids (public IDs) and max_id.
	 * @return   array SQL with placeholders and its arguments.
	 */
	public static function build_where( $filters ) {
		global $wpdb;
		$where = array();
		$args = array();
		$cutoff = self::retention_cutoff();
		$state = isset( $filters['state'] ) ? $filters['state'] : 'all';

		switch ( $state ) {
			case 'eligible':
				$where[] = 'status = %s';
				$args[] = self::STATUS_REQUESTED;
				if ( $cutoff ) {
					$where[] = 'last_requested_at >= %s';
					$args[] = $cutoff;
				}
				break;
			case 'expired':
				$where[] = 'status = %s';
				$args[] = self::STATUS_REQUESTED;
				$where[] = 'last_requested_at < %s';
				$args[] = $cutoff ? $cutoff : '1970-01-01 00:00:00';
				break;
			case 'requested':
			case 'suppressed':
				$where[] = 'status = %s';
				$args[] = 'requested' === $state ? self::STATUS_REQUESTED : self::STATUS_SUPPRESSED;
				break;
		}

		if ( isset( $filters['email'] ) ) {
			$where[] = 'email LIKE %s';
			$args[] = '%' . $wpdb->esc_like( $filters['email'] ) . '%';
		}
		if ( isset( $filters['created_from'] ) ) {
			$where[] = 'created_at >= %s';
			$args[] = $filters['created_from'];
		}
		if ( isset( $filters['created_before'] ) ) {
			$where[] = 'created_at < %s';
			$args[] = $filters['created_before'];
		}
		if ( isset( $filters['recipe_id'] ) ) {
			$where[] = 'source_recipe_id = %d';
			$args[] = $filters['recipe_id'];
		}
		if ( isset( $filters['post_id'] ) ) {
			$where[] = 'source_post_id = %d';
			$args[] = $filters['post_id'];
		}
		if ( isset( $filters['ids'] ) ) {
			if ( empty( $filters['ids'] ) ) {
				$where[] = '1 = 0';
			} else {
				$where[] = 'public_id IN (' . implode( ', ', array_fill( 0, count( $filters['ids'] ), '%s' ) ) . ')';
				$args = array_merge( $args, $filters['ids'] );
			}
		}
		if ( isset( $filters['max_id'] ) ) {
			$where[] = 'id <= %d';
			$args[] = $filters['max_id'];
		}

		return array(
			'sql' => $where ? ' WHERE ' . implode( ' AND ', $where ) : '',
			'args' => $args,
		);
	}

	/**
	 * Prepare a query with optional arguments.
	 *
	 * @since    20.0.0
	 * @param    string $sql  SQL with placeholders.
	 * @param    array  $args Arguments.
	 */
	public static function prepare( $sql, $args ) {
		global $wpdb;
		return $args ? $wpdb->prepare( $sql, $args ) : $sql; // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
	}

	/**
	 * Validate a list of public contact IDs.
	 *
	 * @since    20.0.0
	 * @param    mixed $ids Submitted IDs.
	 * @return   array|WP_Error Unique valid IDs, or error.
	 */
	public static function validate_ids( $ids ) {
		if ( ! is_array( $ids ) || empty( $ids ) || count( $ids ) > self::MAX_IDS ) {
			return self::error( 'invalid_ids' );
		}

		$valid = array();
		foreach ( $ids as $id ) {
			if ( ! is_string( $id ) || ! preg_match( '/^[a-f0-9]{32}$/', $id ) ) {
				return self::error( 'invalid_ids' );
			}
			$valid[ $id ] = $id;
		}

		return array_values( $valid );
	}

	/**
	 * Query contacts for the Manage table.
	 *
	 * @since    20.0.0
	 * @param    array $args Filters, orderby, order, limit and offset.
	 */
	public static function query_contacts( $args ) {
		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'contacts' );

		$orderby = isset( $args['orderby'] ) && in_array( $args['orderby'], array( 'created_at', 'last_requested_at', 'email', 'status', 'request_count' ), true ) ? $args['orderby'] : 'created_at';
		$order = isset( $args['order'] ) && 'ASC' === $args['order'] ? 'ASC' : 'DESC';
		$limit = max( 1, min( self::MAX_IDS, isset( $args['limit'] ) ? intval( $args['limit'] ) : 25 ) );
		$offset = max( 0, isset( $args['offset'] ) ? intval( $args['offset'] ) : 0 );

		$where = self::build_where( isset( $args['filters'] ) ? $args['filters'] : array() );

		$total = WPRM_Email_Collection_Database::read( 'get_var', "SELECT COUNT(*) FROM `$table`" ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( is_wp_error( $total ) ) { return self::error( 'storage_failed' ); }
		$filtered = WPRM_Email_Collection_Database::read( 'get_var', self::prepare( "SELECT COUNT(*) FROM `$table`" . $where['sql'], $where['args'] ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( is_wp_error( $filtered ) ) { return self::error( 'storage_failed' ); }

		$sql = "SELECT * FROM `$table`" . $where['sql'] . " ORDER BY $orderby $order, id $order LIMIT %d OFFSET %d";
		$rows = WPRM_Email_Collection_Database::read( 'get_results', $wpdb->prepare( $sql, array_merge( $where['args'], array( $limit, $offset ) ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		if ( is_wp_error( $rows ) ) { return self::error( 'storage_failed' ); }

		self::prime_source_posts( $rows );

		$formatted = array_map( array( __CLASS__, 'format_contact' ), $rows );

		// For the Manage table: which addresses came in after the last one its user saw
		// (WPRM_Manage_Seen). The row number itself stays here.
		if ( isset( $args['new_after'] ) && null !== $args['new_after'] ) {
			foreach ( $rows as $index => $row ) {
				$formatted[ $index ]['is_new'] = intval( $row->id ) > intval( $args['new_after'] );
			}
		}

		return array(
			'rows' => $formatted,
			'total' => intval( $total ),
			'filtered' => intval( $filtered ),
		);
	}

	/**
	 * Prime post caches for source recipes and posts.
	 *
	 * @since    20.0.0
	 * @param    array $rows Contact or event rows.
	 */
	public static function prime_source_posts( $rows ) {
		$ids = array();
		foreach ( $rows as $row ) {
			foreach ( array( 'source_recipe_id', 'source_post_id', 'recipe_id', 'post_id' ) as $key ) {
				if ( ! empty( $row->$key ) ) {
					$ids[] = intval( $row->$key );
				}
			}
		}

		$ids = array_values( array_unique( $ids ) );
		if ( $ids && function_exists( '_prime_post_caches' ) ) {
			_prime_post_caches( $ids, false, false );
		}
	}

	/**
	 * Format a UTC datetime as ISO 8601.
	 *
	 * @since    20.0.0
	 * @param    string|null $datetime MySQL datetime in UTC.
	 */
	public static function format_datetime( $datetime ) {
		if ( ! $datetime ) {
			return null;
		}

		$timestamp = strtotime( $datetime . ' UTC' );
		return $timestamp ? gmdate( 'Y-m-d\TH:i:s\Z', $timestamp ) : null;
	}

	/**
	 * Derived local state: eligible, expired or suppressed.
	 *
	 * @since    20.0.0
	 * @param    object $row Contact row.
	 */
	public static function contact_state( $row ) {
		if ( self::STATUS_SUPPRESSED === $row->status ) {
			return 'suppressed';
		}

		$cutoff = self::retention_cutoff();
		return $cutoff && $row->last_requested_at < $cutoff ? 'expired' : 'eligible';
	}

	/**
	 * Expiry time for a requested contact, or null.
	 *
	 * @since    20.0.0
	 * @param    object $row Contact row.
	 */
	public static function contact_expires_at( $row ) {
		$days = self::retention_days();

		if ( ! $days || self::STATUS_SUPPRESSED === $row->status ) {
			return null;
		}

		return gmdate( 'Y-m-d\TH:i:s\Z', strtotime( $row->last_requested_at . ' UTC' ) + $days * DAY_IN_SECONDS );
	}

	/**
	 * Describe a source post for administrators.
	 *
	 * @since    20.0.0
	 * @param    int $post_id Post ID.
	 */
	public static function describe_post( $post_id ) {
		$post_id = intval( $post_id );
		$post = $post_id ? get_post( $post_id ) : null;

		if ( ! $post instanceof WP_Post ) {
			return array( 'id' => $post_id, 'title' => '', 'url' => '', 'edit_url' => '', 'exists' => false );
		}

		return array(
			'id' => $post_id,
			'title' => wp_strip_all_tags( $post->post_title ),
			'url' => WPRM_POST_TYPE === $post->post_type ? '' : (string) get_permalink( $post ),
			'edit_url' => (string) get_edit_post_link( $post, 'raw' ),
			'exists' => true,
		);
	}

	/**
	 * Format a contact row for administrators.
	 *
	 * @since    20.0.0
	 * @param    object $row Contact row.
	 */
	public static function format_contact( $row ) {
		$cutoff = self::retention_cutoff();
		return array(
			'id' => $row->public_id,
			'email' => $row->email,
			'status' => $row->status,
			'state' => self::contact_state( $row ),
			'past_retention' => (bool) ( $cutoff && $row->last_requested_at < $cutoff ),
			'verification' => $row->verification,
			'purpose' => $row->purpose,
			'created_at' => self::format_datetime( $row->created_at ),
			'last_requested_at' => self::format_datetime( $row->last_requested_at ),
			'expires_at' => self::contact_expires_at( $row ),
			'status_changed_at' => self::format_datetime( $row->status_changed_at ),
			'request_count' => intval( $row->request_count ),
			'record_revision' => intval( $row->record_revision ),
			'source' => array(
				'recipe' => self::describe_post( $row->source_recipe_id ),
				'post' => self::describe_post( $row->source_post_id ),
			),
		);
	}

	/**
	 * Get consent events with their wording for contacts.
	 *
	 * @since    20.0.0
	 * @param    array $contact_ids Internal contact IDs.
	 * @return   array|WP_Error Event rows grouped by internal contact ID, or WP_Error when they could not be read.
	 */
	public static function get_events_for_contacts( $contact_ids ) {
		global $wpdb;
		$consents = WPRM_Email_Collection_Database::table( 'consents' );
		$revisions = WPRM_Email_Collection_Database::table( 'revisions' );
		$contact_ids = array_values( array_unique( array_map( 'intval', $contact_ids ) ) );

		if ( ! $contact_ids ) {
			return array();
		}

		$rows = WPRM_Email_Collection_Database::read( 'get_results', $wpdb->prepare(
			"SELECT e.*, r.revision_key, r.locale, r.content, r.created_at AS revision_created_at, r.superseded_at AS revision_superseded_at FROM `$consents` e LEFT JOIN `$revisions` r ON r.id = e.form_revision_id WHERE e.contact_id IN (" . implode( ', ', array_fill( 0, count( $contact_ids ), '%d' ) ) . ') ORDER BY e.contact_id ASC, e.id ASC', // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			$contact_ids
		) );
		if ( is_wp_error( $rows ) ) {
			return $rows;
		}

		$grouped = array();
		foreach ( is_array( $rows ) ? $rows : array() as $row ) {
			$grouped[ intval( $row->contact_id ) ][] = $row;
		}

		return $grouped;
	}

	/**
	 * Format a consent event with the exact wording shown.
	 *
	 * @since    20.0.0
	 * @param    object $row Event row joined with its revision.
	 */
	public static function format_event( $row ) {
		$content = json_decode( isset( $row->content ) ? (string) $row->content : '', true );
		$content = is_array( $content ) ? $content : array();

		return array(
			'id' => $row->public_id,
			'action' => $row->action,
			'purpose' => $row->purpose,
			'placement' => $row->placement,
			'placement_label' => self::place_label( $row->placement ),
			'created_at' => self::format_datetime( $row->created_at ),
			'recipe' => self::describe_post( $row->recipe_id ),
			'post' => self::describe_post( $row->post_id ),
			'form' => array(
				'revision' => isset( $row->revision_key ) ? $row->revision_key : null,
				'locale' => isset( $row->locale ) ? $row->locale : null,
				'created_at' => self::format_datetime( isset( $row->revision_created_at ) ? $row->revision_created_at : null ),
				'superseded_at' => self::format_datetime( isset( $row->revision_superseded_at ) ? $row->revision_superseded_at : null ),
				'content' => $content,
			),
		);
	}

	/**
	 * Get a contact with all of its consent evidence.
	 *
	 * @since    20.0.0
	 * @param    string $public_id Public contact ID.
	 * @return   array|false|WP_Error Contact details, false when not found, or WP_Error when the lookup failed.
	 */
	public static function get_contact( $public_id ) {
		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'contacts' );

		if ( ! is_string( $public_id ) || ! preg_match( '/^[a-f0-9]{32}$/', $public_id ) ) {
			return false;
		}

		$row = WPRM_Email_Collection_Database::read( 'get_row', $wpdb->prepare( "SELECT * FROM `$table` WHERE public_id = %s", $public_id ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( is_wp_error( $row ) ) { return self::error( 'storage_failed' ); }
		if ( ! $row ) {
			return false;
		}

		$events = self::get_events_for_contacts( array( $row->id ) );
		if ( is_wp_error( $events ) ) { return self::error( 'storage_failed' ); }
		$events = isset( $events[ intval( $row->id ) ] ) ? $events[ intval( $row->id ) ] : array();
		self::prime_source_posts( array_merge( array( $row ), $events ) );

		$contact = self::format_contact( $row );
		$contact['events'] = array_map( array( __CLASS__, 'format_event' ), $events );

		return $contact;
	}

	/**
	 * Suppress or unsuppress contacts. Only explicit administrator actions change this.
	 *
	 * @since    20.0.0
	 * @param    array  $public_ids Validated public contact IDs.
	 * @param    string $status     New status.
	 * @return   int|WP_Error Number of contacts changed.
	 */
	public static function set_status( $public_ids, $status ) {
		return WPRM_Email_Collection_Database::transaction( function() use ( $public_ids, $status ) {
			global $wpdb;
			$table = WPRM_Email_Collection_Database::table( 'contacts' );

			if ( ! in_array( $status, array( self::STATUS_REQUESTED, self::STATUS_SUPPRESSED ), true ) ) {
				return self::error( 'invalid_request' );
			}

			$now = WPRM_Email_Collection_Database::now();
			$placeholders = implode( ', ', array_fill( 0, count( $public_ids ), '%s' ) );
			if ( self::STATUS_REQUESTED === $status ) {
				$rows = WPRM_Email_Collection_Database::read( 'get_results', $wpdb->prepare( "SELECT last_requested_at FROM `$table` WHERE status = %s AND public_id IN ($placeholders) FOR UPDATE", array_merge( array( self::STATUS_SUPPRESSED ), $public_ids ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
				if ( is_wp_error( $rows ) ) {
					return self::error( 'storage_failed' );
				}
				$cutoff = self::retention_cutoff();
				foreach ( $rows as $row ) {
					if ( $cutoff && $row->last_requested_at < $cutoff ) {
						return new WP_Error( 'wprm_email_collection_restore_expired', __( 'These records are past retention and cannot be restored. Leave them excluded, or delete them and ask readers to sign up again.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
					}
				}
			}
			$updated = WPRM_Email_Collection_Database::quiet( 'query', array( $wpdb->prepare(
				"UPDATE `$table` SET status = %s, status_changed_at = %s, record_revision = record_revision + 1, updated_at = %s WHERE status <> %s AND public_id IN ($placeholders)", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
				array_merge( array( $status, $now, $now, $status ), $public_ids )
			) ) );

			return false === $updated ? self::error( 'storage_failed' ) : intval( $updated );
		} );
	}

	/** Count expired exclusions without changing their retention or evidence. */
	public static function expired_exclusions( $public_ids ) {
		global $wpdb;
		$cutoff = self::retention_cutoff();
		if ( ! $cutoff ) { return 0; }
		$table = WPRM_Email_Collection_Database::table( 'contacts' );
		$placeholders = implode( ', ', array_fill( 0, count( $public_ids ), '%s' ) );
		$count = WPRM_Email_Collection_Database::read( 'get_var', $wpdb->prepare( "SELECT COUNT(*) FROM `$table` WHERE status = %s AND last_requested_at < %s AND public_id IN ($placeholders)", array_merge( array( self::STATUS_SUPPRESSED, $cutoff ), $public_ids ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		return is_wp_error( $count ) ? self::error( 'storage_failed' ) : intval( $count );
	}

	/**
	 * Count what deleting contacts would remove.
	 *
	 * @since    20.0.0
	 * @param    array $public_ids Validated public contact IDs.
	 */
	public static function count_for_delete( $public_ids ) {
		global $wpdb;
		$contacts = WPRM_Email_Collection_Database::table( 'contacts' );
		$consents = WPRM_Email_Collection_Database::table( 'consents' );
		$placeholders = implode( ', ', array_fill( 0, count( $public_ids ), '%s' ) );

		$count = WPRM_Email_Collection_Database::read( 'get_var', $wpdb->prepare( "SELECT COUNT(*) FROM `$contacts` WHERE public_id IN ($placeholders)", $public_ids ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( is_wp_error( $count ) ) { return self::error( 'storage_failed' ); }
		$events = WPRM_Email_Collection_Database::read( 'get_var', $wpdb->prepare( "SELECT COUNT(*) FROM `$consents` e INNER JOIN `$contacts` c ON c.id = e.contact_id WHERE c.public_id IN ($placeholders)", $public_ids ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		return is_wp_error( $events ) ? self::error( 'storage_failed' ) : array( 'contacts' => intval( $count ), 'events' => intval( $events ) );
	}

	/**
	 * Delete contacts and their consent evidence.
	 *
	 * @since    20.0.0
	 * @param    string $where SQL condition on the contacts table with placeholders.
	 * @param    array  $args  Arguments for the condition.
	 * @param    int    $limit Maximum contacts to delete.
	 * @return   array|WP_Error Deleted contact and event counts.
	 */
	private static function delete_where( $where, $args, $limit ) {
		return WPRM_Email_Collection_Database::transaction( function() use ( $where, $args, $limit ) {
			global $wpdb;
			$contacts = WPRM_Email_Collection_Database::table( 'contacts' );
			$consents = WPRM_Email_Collection_Database::table( 'consents' );

			// A failed lookup must never look like "nothing to delete": wpdb
			// returns an empty array for both.
			$ids = WPRM_Email_Collection_Database::read( 'get_col', WPRM_Email_Collection::prepare( "SELECT id FROM `$contacts` WHERE $where ORDER BY id ASC LIMIT %d FOR UPDATE", array_merge( $args, array( $limit ) ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			if ( is_wp_error( $ids ) ) {
				return $ids;
			}

			$ids = array_map( 'intval', $ids );
			if ( ! $ids ) {
				return array( 'contacts' => 0, 'events' => 0 );
			}

			// Stop at the first failed statement: the next one would clear its error.
			$id_list = implode( ', ', $ids );
			$events = $wpdb->query( "DELETE FROM `$consents` WHERE contact_id IN ($id_list)" ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			if ( false === $events ) {
				return new WP_Error( 'wprm_email_collection_storage', 'delete', array( 'db_error' => $wpdb->last_error ) );
			}

			$deleted = $wpdb->query( "DELETE FROM `$contacts` WHERE id IN ($id_list)" ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			if ( false === $deleted ) {
				return new WP_Error( 'wprm_email_collection_storage', 'delete', array( 'db_error' => $wpdb->last_error ) );
			}

			return array( 'contacts' => intval( $deleted ), 'events' => intval( $events ) );
		} );
	}

	/**
	 * Delete specific contacts and their evidence.
	 *
	 * @since    20.0.0
	 * @param    array $public_ids Validated public contact IDs.
	 */
	public static function delete_contacts( $public_ids ) {
		$placeholders = implode( ', ', array_fill( 0, count( $public_ids ), '%s' ) );
		return self::delete_where( "public_id IN ($placeholders)", $public_ids, count( $public_ids ) );
	}

	/**
	 * Delete a batch of all contacts and evidence. Call until remaining is zero.
	 *
	 * @since    20.0.0
	 * @param    int $batch_size Contacts per batch.
	 */
	public static function delete_all_batch( $batch_size = 500 ) {
		global $wpdb;
		$contacts = WPRM_Email_Collection_Database::table( 'contacts' );
		$consents = WPRM_Email_Collection_Database::table( 'consents' );

		$result = self::delete_where( '1 = 1', array(), max( 1, min( 1000, intval( $batch_size ) ) ) );
		if ( is_wp_error( $result ) ) {
			return $result;
		}

		$remaining = WPRM_Email_Collection_Database::read( 'get_var', "SELECT COUNT(*) FROM `$contacts`" ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( is_wp_error( $remaining ) ) {
			// Unknown is not "0 remaining": the caller must not report completion.
			return $remaining;
		}
		$remaining = intval( $remaining );
		if ( 0 === $remaining ) {
			// Defensive: evidence must never outlive its contact.
			$orphans = WPRM_Email_Collection_Database::quiet( 'query', array( "DELETE FROM `$consents` WHERE NOT EXISTS (SELECT 1 FROM `$contacts` c WHERE c.id = `$consents`.contact_id)" ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			if ( false === $orphans ) {
				return self::error( 'storage_failed' );
			}
			$result['events'] += intval( $orphans );
		}

		$result['remaining'] = $remaining;
		return $result;
	}

	/**
	 * Delete expired signup requests in bounded batches.
	 *
	 * The expiry condition is re-checked under a row lock, so a request that is
	 * renewed concurrently is not deleted. Suppressed contacts never expire.
	 *
	 * @since    20.0.0
	 * @param    int $batch_size  Contacts per batch.
	 * @param    int $max_batches Maximum batches per call.
	 * @return   array Deleted counts and remaining expired contacts.
	 */
	public static function cleanup_expired( $batch_size = 200, $max_batches = 5 ) {
		$deleted = array( 'contacts' => 0, 'events' => 0, 'remaining' => 0 );
		$cutoff = self::retention_cutoff();

		if ( ! $cutoff ) {
			return $deleted;
		}

		for ( $batch = 0; $batch < $max_batches; $batch++ ) {
			$result = self::delete_where( 'status = %s AND last_requested_at < %s', array( self::STATUS_REQUESTED, $cutoff ), $batch_size );

			if ( is_wp_error( $result ) ) {
				return $result;
			}

			$deleted['contacts'] += $result['contacts'];
			$deleted['events'] += $result['events'];

			if ( $result['contacts'] < $batch_size ) {
				break;
			}
		}

		$counts = self::get_counts();
		if ( is_wp_error( $counts ) ) { return $counts; }
		$deleted['remaining'] = $counts['expired'];

		return $deleted;
	}

	/**
	 * Remove superseded wording that no evidence refers to.
	 *
	 * Kept for 30 days beyond the submission grace period, so a request that
	 * passed validation can never lose its wording.
	 *
	 * @since    20.0.0
	 */
	public static function cleanup_revisions() {
		global $wpdb;
		$revisions = WPRM_Email_Collection_Database::table( 'revisions' );
		$consents = WPRM_Email_Collection_Database::table( 'consents' );
		$before = gmdate( 'Y-m-d H:i:s', WPRM_Email_Collection_Database::timestamp() - self::revision_grace_seconds() - 30 * DAY_IN_SECONDS );

		$ids = WPRM_Email_Collection_Database::read( 'get_col', $wpdb->prepare( "SELECT r.id FROM `$revisions` r WHERE r.superseded_at IS NOT NULL AND r.superseded_at < %s AND NOT EXISTS (SELECT 1 FROM `$consents` e WHERE e.form_revision_id = r.id) ORDER BY r.id ASC LIMIT 100", $before ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( is_wp_error( $ids ) ) {
			return $ids;
		}
		$ids = array_map( 'intval', $ids );

		if ( ! $ids ) {
			return 0;
		}

		$id_list = implode( ', ', $ids );
		$deleted = WPRM_Email_Collection_Database::quiet( 'query', array( "DELETE FROM `$revisions` WHERE id IN ($id_list) AND superseded_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM `$consents` e WHERE e.form_revision_id = `$revisions`.id)" ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		return false === $deleted ? self::error( 'storage_failed' ) : intval( $deleted );
	}

	/**
	 * Hourly cleanup. Runs whether or not capture is enabled or entitled.
	 *
	 * @since    20.0.0
	 */
	public static function scheduled_cleanup() {
		if ( ! WPRM_Email_Collection_Database::is_installed() ) {
			return;
		}

		// A failed step is returned as an error and not recorded as a completed run.
		$deleted = self::cleanup_expired();
		if ( is_wp_error( $deleted ) ) { return $deleted; }
		$revisions = self::cleanup_revisions();
		if ( is_wp_error( $revisions ) ) { return $revisions; }
		WPRM_Email_Collection_Rate_Limit::cleanup();

		update_option( self::CLEANUP_OPTION, array(
			'last_run_at' => WPRM_Email_Collection_Database::now(),
			'deleted_contacts' => $deleted['contacts'],
			'deleted_events' => $deleted['events'],
			'remaining_expired' => $deleted['remaining'],
		), false );

		return $deleted;
	}

	/**
	 * Count contacts by local state.
	 *
	 * @since    20.0.0
	 */
	public static function get_counts() {
		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'contacts' );
		$cutoff = self::retention_cutoff();

		$row = WPRM_Email_Collection_Database::read( 'get_row', $wpdb->prepare(
			"SELECT COUNT(*) AS total, SUM(CASE WHEN status = %s THEN 1 ELSE 0 END) AS suppressed, SUM(CASE WHEN status = %s AND last_requested_at < %s THEN 1 ELSE 0 END) AS expired FROM `$table`", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			self::STATUS_SUPPRESSED,
			self::STATUS_REQUESTED,
			$cutoff ? $cutoff : '1970-01-01 00:00:00'
		) );

		if ( is_wp_error( $row ) ) { return self::error( 'storage_failed' ); }
		$total = $row ? intval( $row->total ) : 0;
		$suppressed = $row ? intval( $row->suppressed ) : 0;
		$expired = $row ? intval( $row->expired ) : 0;

		return array(
			'total' => $total,
			'eligible' => max( 0, $total - $suppressed - $expired ),
			'expired' => $expired,
			'suppressed' => $suppressed,
		);
	}

	/**
	 * Status overview for administrators.
	 *
	 * @since    20.0.0
	 */
	public static function get_status() {
		$installed = WPRM_Email_Collection_Database::is_installed();
		$state = WPRM_Email_Collection_Database::state();
		$cleanup = get_option( self::CLEANUP_OPTION, array() );
		$counts = $installed ? self::get_counts() : array( 'total' => 0, 'eligible' => 0, 'expired' => 0, 'suppressed' => 0 );
		if ( is_wp_error( $counts ) ) { return $counts; }
		// Addresses that asked not to get recipe emails: only a count, the addresses are not kept.
		// Null when it cannot be read, so the rest of the status still shows.
		$blocks = $installed ? WPRM_Email_Collection_Blocks::count() : 0;
		// lost: earlier requests cannot be read (see WPRM_Email_Collection_Blocks::state()),
		// recipe emails are paused until an administrator starts a new list. Null when unknown.
		$blocks_state = $installed ? WPRM_Email_Collection_Blocks::state() : 'new';

		return array(
			'capture' => self::capture_status(),
			'warnings' => self::setup_warnings(),
			'storage' => array(
				'installed' => $installed,
				'version' => get_option( WPRM_Email_Collection_Database::VERSION_OPTION, '0.0' ),
				'transactional' => WPRM_Email_Collection_Database::is_transactional(),
				'tables' => ! empty( $state['tables'] ),
				'missing_tables' => isset( $state['missing'] ) && is_array( $state['missing'] ) ? array_values( $state['missing'] ) : array(),
				'checked_at' => isset( $state['checked_at'] ) ? self::format_datetime( $state['checked_at'] ) : null,
			),
			'counts' => $counts,
			'blocks' => array(
				'count' => is_wp_error( $blocks ) ? null : $blocks,
				'lost' => is_wp_error( $blocks_state ) ? null : 'lost' === $blocks_state,
				// "Email me this recipe" is switched on (with the prompt), so blocks can come in.
				'recipe_email' => (bool) self::setting( 'enabled' ) && (bool) self::setting( 'place_email_recipe' ),
			),
			'retention_days' => self::retention_days(),
			'cleanup' => array(
				'last_run_at' => is_array( $cleanup ) && isset( $cleanup['last_run_at'] ) ? self::format_datetime( $cleanup['last_run_at'] ) : null,
				'deleted_contacts' => is_array( $cleanup ) && isset( $cleanup['deleted_contacts'] ) ? intval( $cleanup['deleted_contacts'] ) : 0,
				'remaining_expired' => is_array( $cleanup ) && isset( $cleanup['remaining_expired'] ) ? intval( $cleanup['remaining_expired'] ) : 0,
				'next_run_at' => function_exists( 'wp_next_scheduled' ) && wp_next_scheduled( 'wprm_hourly_cron' ) ? gmdate( 'Y-m-d\TH:i:s\Z', wp_next_scheduled( 'wprm_hourly_cron' ) ) : null,
			),
			'premium_active' => WPRM_Addons::is_active( 'premium' ),
			'entitled' => self::is_entitled(),
		);
	}

	/*
	|--------------------------------------------------------------------------
	| Personal data
	|--------------------------------------------------------------------------
	*/

	/**
	 * Find contacts for an email address (any purpose).
	 *
	 * @since    20.0.0
	 * @param    string $email Email address.
	 * @return   array|WP_Error Contact rows, or WP_Error when they could not be read.
	 */
	public static function find_by_email( $email ) {
		global $wpdb;
		$table = WPRM_Email_Collection_Database::table( 'contacts' );

		$rows = WPRM_Email_Collection_Database::read( 'get_results', $wpdb->prepare( "SELECT * FROM `$table` WHERE email_hash = %s ORDER BY id ASC", self::email_hash( $email ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( is_wp_error( $rows ) ) {
			return $rows;
		}
		return is_array( $rows ) ? $rows : array();
	}

	/**
	 * Erase all records for an email address.
	 *
	 * @since    20.0.0
	 * @param    string $email Email address.
	 * @return   array|WP_Error Deleted contact and event counts.
	 */
	public static function erase_email( $email ) {
		return self::delete_where( 'email_hash = %s', array( self::email_hash( $email ) ), 10 );
	}

	/*
	|--------------------------------------------------------------------------
	| Errors
	|--------------------------------------------------------------------------
	*/

	/**
	 * Create a feature error with a generic reader-safe message.
	 *
	 * @since    20.0.0
	 * @param    string $code Error code without prefix.
	 * @param    array  $data Additional error data.
	 */
	public static function error( $code, $data = array() ) {
		$errors = array(
			'invalid_request' => array( 400, __( 'This signup request could not be processed.', 'wp-recipe-maker' ) ),
			'invalid_email' => array( 400, __( 'Please enter a valid email address.', 'wp-recipe-maker' ) ),
			'invalid_filter' => array( 400, __( 'Invalid filter.', 'wp-recipe-maker' ) ),
			'invalid_ids' => array( 400, __( 'Invalid selection.', 'wp-recipe-maker' ) ),
			'not_eligible' => array( 403, __( 'Signup is not available for this recipe.', 'wp-recipe-maker' ) ),
			'unavailable' => array( 403, __( 'Signup is not available right now.', 'wp-recipe-maker' ) ),
			'revision_expired' => array( 409, __( 'This signup form has changed. Please review it and try again.', 'wp-recipe-maker' ) ),
			'rate_limited' => array( 429, __( 'Too many signup attempts. Please try again later.', 'wp-recipe-maker' ) ),
			'storage_failed' => array( 500, __( 'Your signup could not be saved. Please try again.', 'wp-recipe-maker' ) ),
			'temporarily_unavailable' => array( 503, __( 'Signup is temporarily unavailable. You can still print this recipe.', 'wp-recipe-maker' ) ),
			'send_failed' => array( 500, __( 'The recipe could not be sent. Please try again.', 'wp-recipe-maker' ) ),
			'personal_data_failed' => array( 500, __( 'WP Recipe Maker could not read the newsletter signup requests for this address, so they were not exported. Please try again.', 'wp-recipe-maker' ) ),
			'personal_data_erase_failed' => array( 500, __( 'WP Recipe Maker could not delete newsletter signup requests for this address. Please try again.', 'wp-recipe-maker' ) ),
			'personal_data_erase_unconfirmed' => array( 500, __( 'WP Recipe Maker could not confirm that all newsletter signup requests for this address were deleted. Please run the erasure again.', 'wp-recipe-maker' ) ),
		);

		$error = isset( $errors[ $code ] ) ? $errors[ $code ] : $errors['invalid_request'];
		$data['status'] = $error[0];

		return new WP_Error( 'wprm_email_collection_' . $code, $error[1], $data );
	}
}

WPRM_Email_Collection::init();
