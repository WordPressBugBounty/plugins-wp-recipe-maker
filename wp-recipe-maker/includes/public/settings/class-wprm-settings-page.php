<?php
/**
 * Data the Settings page needs besides the settings themselves.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/settings
 */

/**
 * Data the Settings page needs besides the settings themselves (docs/plans/archive/20.0.0-settings-page.md,
 * section 6.1). Localized as wprm_settings_page next to the existing wprm_settings.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/settings
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Settings_Page {

	/**
	 * Screen id of the Settings page.
	 */
	const SCREEN = 'wp-recipe-maker_page_wprm_settings';

	/**
	 * Capability the Settings page and its routes check.
	 */
	const CAPABILITY = 'manage_options';

	/**
	 * Register actions and filters.
	 *
	 * @since    20.0.0
	 */
	public static function init() {
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'localize' ), 20 );
		add_filter( 'wprm_localize_admin', array( __CLASS__, 'localize_admin' ) );
	}

	/**
	 * Whether the current user can open the Settings page.
	 *
	 * @since    20.0.0
	 * @return   bool
	 */
	public static function can_open() {
		return current_user_can( self::CAPABILITY );
	}

	/**
	 * The admin address of the Settings page, opened on a setting or a chapter. The page opens
	 * the chapter of a setting id and marks its row, and also takes a chapter slug or
	 * "chapter/setting_id".
	 *
	 * @since    20.0.0
	 * @param    string $target Setting id, chapter slug or "chapter/setting_id". Empty for the Overview.
	 * @return   string
	 */
	public static function get_url( $target = '' ) {
		$url = admin_url( 'admin.php?page=wprm_settings' );
		$target = preg_replace( '/[^A-Za-z0-9_\/-]/', '', (string) $target );

		return $target ? $url . '#' . $target : $url;
	}

	/**
	 * The address of a setting for the current user: empty when they cannot open the Settings
	 * page, so a text that names a setting stays plain text for them.
	 *
	 * @since    20.0.0
	 * @param    string $target Setting id, chapter slug or "chapter/setting_id".
	 * @return   string
	 */
	public static function get_user_url( $target = '' ) {
		return self::can_open() ? self::get_url( $target ) : '';
	}

	/**
	 * A sentence that names a setting, as escaped HTML: the words that name it are a link to it
	 * for who can open the Settings page, plain text for anyone else.
	 *
	 * @since    20.0.0
	 * @param    string $text    Translated sentence with %setting% where the words go.
	 * @param    string $words   Translated words that name the setting.
	 * @param    string $target  Setting id or chapter slug.
	 * @param    bool   $new_tab Open in a new tab (from a screen that holds unsaved work).
	 * @return   string
	 */
	public static function link_sentence( $text, $words, $target, $new_tab = false ) {
		$parts = explode( '%setting%', (string) $text, 2 );
		$url = self::get_user_url( $target );
		$link = $url
			? '<a href="' . esc_url( $url ) . '"' . ( $new_tab ? ' target="_blank" rel="noopener noreferrer"' : '' ) . '>' . esc_html( $words ) . '</a>'
			: esc_html( $words );

		return esc_html( $parts[0] ) . $link . ( isset( $parts[1] ) ? esc_html( $parts[1] ) : '' );
	}

	/**
	 * The Settings page's address for the admin scripts (wprm_admin.settings_url), only for who
	 * can open it. Shared/SettingsLink.js builds a setting's address from it.
	 *
	 * @since    20.0.0
	 * @param    array $data Data of wprm_admin.
	 * @return   array
	 */
	public static function localize_admin( $data ) {
		$data['settings_url'] = self::get_user_url();
		return $data;
	}

	/**
	 * Localize the data on the Settings page.
	 *
	 * @since    20.0.0
	 */
	public static function localize() {
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : false;

		if ( ! $screen || self::SCREEN !== $screen->id || ! wp_script_is( 'wprm-admin-settings', 'enqueued' ) ) {
			return;
		}

		wp_localize_script( 'wprm-admin-settings', 'wprm_settings_page', self::get_data() );
	}

	/**
	 * Everything the page needs.
	 *
	 * @since    20.0.0
	 * @return   array
	 */
	public static function get_data() {
		$data = array(
			'edition' => self::get_edition(),
			'license' => self::get_license(),
			'secrets' => array_values( WPRM_Settings_Secrets::get_ids() ),
			'hidden' => array_values( WPRM_Settings_Save::get_hidden_ids() ),
			'set_by_code' => self::get_set_by_code(),
			'attention' => self::get_attention(),
			'export_excluded' => array_values( WPRM_Settings_Secrets::get_never_imported_ids() ),
			'proof_ids' => WPRM_Settings_Proof::get_allowed_ids(),
			'preferences' => self::get_preferences(),
			'services' => self::get_services(),
			'roles' => self::get_roles(),
			'recipes' => WPRM_Api_Settings_Page::get_recipes(),
			'history' => WPRM_Settings_History::get_entries( 5 ),
			'catalog' => self::get_catalog(),
			'site' => array(
				'name' => get_bloginfo( 'name' ),
				'url' => home_url(),
				'version' => WPRM_VERSION,
				'premium_version' => defined( 'WPRMP_VERSION' ) ? WPRMP_VERSION : '',
				'first_version' => self::get_first_version(),
			),
			'endpoints' => array(
				'page' => rtrim( get_rest_url( null, 'wp-recipe-maker/v1/settings-page' ), '/' ),
			),
			'urls' => array(
				'settings' => self::get_url(),
				'template_editor' => admin_url( 'admin.php?page=wprm_template_editor' ),
				'tools' => admin_url( 'admin.php?page=wprm_tools' ),
				'manage' => admin_url( 'admin.php?page=wprm_manage' ),
				'collected_emails' => admin_url( 'admin.php?page=wprm_manage#/email-contacts' ),
				'signup_form' => admin_url( 'admin.php?page=wprm_email_collection_form' ),
				'import' => admin_url( 'admin.php?page=wprm_import_overview' ),
				'health_check' => admin_url( 'admin.php?page=wprm_health_check' ),
				'faq' => admin_url( 'admin.php?page=wprm_faq' ),
				'changelog' => admin_url( 'admin.php?page=wprm_manage#changelog' ),
				'users' => admin_url( 'users.php' ),
				'permalinks' => admin_url( 'options-permalink.php' ),
				'documentation' => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/',
				'editions' => 'https://bootstrapped.ventures/wp-recipe-maker/get-the-plugin/',
			),
		);

		return apply_filters( 'wprm_settings_page_data', $data );
	}

	/**
	 * The highest active edition.
	 *
	 * @since    20.0.0
	 * @return   string free, premium, pro or elite.
	 */
	public static function get_edition() {
		foreach ( array( 'elite', 'pro', 'premium' ) as $edition ) {
			if ( WPRM_Addons::is_active( $edition ) ) {
				return $edition;
			}
		}
		return 'free';
	}

	/**
	 * License state for the top bar: never the key itself.
	 *
	 * @since    20.0.0
	 * @return   array { status: none|valid|expired|inactive, product }
	 */
	public static function get_license() {
		if ( ! class_exists( 'WPRMP_License' ) ) {
			return array(
				'status' => 'none',
				'product' => '',
			);
		}

		$status = 'inactive';
		$product = '';
		foreach ( WPRMP_License::get_products() as $id => $details ) {
			$product = $id;
			$key = WPRM_Settings::get( 'license_' . $id );
			if ( ! $key ) {
				$status = 'missing';
				continue;
			}

			$product_status = WPRMP_License::get_license_status( $id );
			if ( 'valid' === $product_status ) {
				$status = 'valid';
				break;
			}
			$status = 'expired' === $product_status ? 'expired' : 'inactive';
		}

		return array(
			'status' => $status,
			'product' => $product,
		);
	}

	/**
	 * Settings whose value comes from code (the wprm_settings filter) instead of the stored option.
	 *
	 * @since    20.0.0
	 * @return   array id => value used.
	 */
	public static function get_set_by_code() {
		$stored = get_option( 'wprm_settings', array() );
		$stored = is_array( $stored ) ? $stored : array();
		$defaults = WPRM_Settings::get_defaults();
		$raw = array_merge( $defaults, $stored );
		$used = WPRM_Settings::get_settings_with_defaults();

		$set_by_code = array();
		foreach ( $used as $id => $value ) {
			if ( ! isset( $defaults[ $id ] ) || WPRM_Settings_Secrets::is_secret( $id ) ) {
				continue;
			}
			// License tracking is kept in its own option and synced in by Premium.
			if ( 'license_allow_tracking' === $id ) {
				continue;
			}
			if ( ! array_key_exists( $id, $raw ) || ! WPRM_Settings_Save::same( $raw[ $id ], $value ) ) {
				$set_by_code[ $id ] = $value;
			}
		}
		return $set_by_code;
	}

	/**
	 * Things that need attention, from real checks only.
	 *
	 * @since    20.0.0
	 * @return   array [ { id, text, chapter, setting } ]
	 */
	public static function get_attention() {
		$items = array();

		$license = self::get_license();
		if ( in_array( $license['status'], array( 'missing', 'inactive', 'expired' ), true ) ) {
			$items[] = array(
				'id' => 'license',
				'title' => 'expired' === $license['status'] ? __( 'Your license key has expired', 'wp-recipe-maker' ) : __( 'Your license key is not active', 'wp-recipe-maker' ),
				'text' => __( 'Plugin updates are paused until it is active.', 'wp-recipe-maker' ),
				'chapter' => 'license-key',
				'setting' => 'license_' . $license['product'],
			);
		}

		if ( WPRM_Addons::is_active( 'premium' ) && class_exists( 'WPRMP_Amazon_Api_Creators' ) && ! WPRMP_Amazon_Api_Creators::has_api_credentials() ) {
			$settings = WPRM_Settings::get_settings();
			if ( ! empty( $settings['amazon_access_key'] ) || ! empty( $settings['amazon_secret_key'] ) || ( isset( $settings['amazon_api_type'] ) && 'paapi' === $settings['amazon_api_type'] ) ) {
				$items[] = array(
					'id' => 'amazon',
					'title' => __( 'Amazon Products needs Creators API credentials', 'wp-recipe-maker' ),
					'text' => __( 'The old access keys no longer work.', 'wp-recipe-maker' ),
					'chapter' => 'amazon-products',
					'setting' => 'amazon_credential_id',
				);
			}
		}

		if ( WPRM_Addons::is_active( 'pro' ) && WPRM_Settings::get( 'translate_api_key' ) && ! WPRM_Settings::get( 'translate_enabled' ) ) {
			$items[] = array(
				'id' => 'translate',
				'title' => __( 'The Translation API is off', 'wp-recipe-maker' ),
				'text' => __( 'A key is saved, but ingredients are not translated.', 'wp-recipe-maker' ),
				'chapter' => 'translation-api',
				'setting' => 'translate_enabled',
			);
		}

		// The signup form was saved on its own page, but the prompt is off: nothing shows to readers.
		if ( class_exists( 'WPRM_Email_Collection' ) && WPRM_Email_Collection::is_entitled() && ! WPRM_Settings::get( 'email_collection_enabled' ) && self::email_form_set_up() ) {
			$items[] = array(
				'id' => 'email_collection',
				'kind' => 'off',
				'title' => __( 'Email Collection is set up but switched off', 'wp-recipe-maker' ),
				'text' => __( 'The signup form is ready. Nothing shows to readers yet.', 'wp-recipe-maker' ),
				'chapter' => 'email-collection',
				'setting' => 'email_collection_enabled',
			);
		}

		return apply_filters( 'wprm_settings_page_attention', $items );
	}

	/**
	 * Whether the newsletter signup form was saved at least once on its own page (a setting of
	 * the hidden emailCollectionForm group is stored).
	 *
	 * @since    20.0.0
	 * @return   bool
	 */
	private static function email_form_set_up() {
		$structure = WPRM_Settings::get_structure();
		if ( ! isset( $structure['emailCollectionForm']['subGroups'] ) ) {
			return false;
		}
		$stored = get_option( 'wprm_settings', array() );
		$stored = is_array( $stored ) ? $stored : array();
		foreach ( $structure['emailCollectionForm']['subGroups'] as $sub_group ) {
			foreach ( isset( $sub_group['settings'] ) ? $sub_group['settings'] : array() as $setting ) {
				if ( isset( $setting['id'] ) && array_key_exists( $setting['id'], $stored ) ) {
					return true;
				}
			}
		}
		return false;
	}

	/**
	 * What the server knows beyond the settings, which a save can change: the Needs attention
	 * items, the services' stored answers for the Integrations cards and the license state. In the
	 * page data, and again in every write's answer and settings re-read, so Overview and the
	 * cards follow a save without reloading the page.
	 *
	 * @since    20.0.0
	 * @return   array { attention, services, license }
	 */
	public static function get_facts() {
		return array(
			'attention' => self::get_attention(),
			'services' => self::get_services(),
			'license' => self::get_license(),
			// "Worth a look" (WPRM_Settings_Checks), refreshed after a save like the rest.
			'checks' => class_exists( 'WPRM_Settings_Checks' ) ? WPRM_Settings_Checks::get_facts() : array( 'items' => array(), 'dismissed' => array() ),
		);
	}

	/**
	 * Roles with their capabilities, for the Permissions picker.
	 *
	 * @since    20.0.0
	 * @return   array [ { slug, name, capabilities: [] } ]
	 */
	public static function get_roles() {
		$roles = array();
		foreach ( wp_roles()->roles as $slug => $role ) {
			$roles[] = array(
				'slug' => $slug,
				'name' => translate_user_role( $role['name'] ),
				'capabilities' => array_keys( array_filter( (array) $role['capabilities'] ) ),
			);
		}
		return $roles;
	}

	/**
	 * What a chapter's starting points (the Settings page's model/starting-points.js) must not
	 * change on this site, by chapter slug: setting ids a pick would do harm with. A choice that
	 * would change one of them is not offered. Asked by the box when it shows (the
	 * settings-page/starting-point-locks route), not with the page: the answer costs a search
	 * through the recipes.
	 *
	 * Unit Conversion: once recipes that follow the default unit system have a conversion,
	 * changing the default system would make them show their own amounts under the other
	 * system's name.
	 *
	 * @since    20.0.0
	 * @return   array slug => setting ids
	 */
	public static function get_starting_point_locks() {
		$locks = array();

		if ( class_exists( 'WPRMPUC_Manager' ) && self::has_converted_recipes() ) {
			$locks['unit-conversion'] = array( 'unit_conversion_system_default' );
		}

		return $locks;
	}

	/**
	 * Whether a recipe that follows the default unit system has a conversion: a converted
	 * amount, or a converted unit alone (the recipe card offers the other system for either).
	 * Conversions are stored by unit system number, and a recipe set to "default" counts its own
	 * amounts as the default system: changing that setting swaps what such a recipe shows.
	 *
	 * @since    20.0.0
	 * @return   bool
	 */
	public static function has_converted_recipes() {
		global $wpdb;

		$suppressed = $wpdb->suppress_errors( true );
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery
		$found = $wpdb->get_var(
			$wpdb->prepare(
				"SELECT p.ID FROM {$wpdb->posts} p
				INNER JOIN {$wpdb->postmeta} i ON i.post_id = p.ID AND i.meta_key = 'wprm_ingredients'
				LEFT JOIN {$wpdb->postmeta} s ON s.post_id = p.ID AND s.meta_key = 'wprm_unit_system'
				WHERE p.post_type = %s AND p.post_status NOT IN ( 'trash', 'auto-draft' )
				AND ( s.meta_value IS NULL OR s.meta_value NOT IN ( '1', '2' ) )
				AND i.meta_value LIKE %s
				AND i.meta_value REGEXP %s
				LIMIT 1",
				WPRM_POST_TYPE,
				'%' . $wpdb->esc_like( '"converted"' ) . '%',
				'converted";a:[0-9]+:.i:[12];a:[0-9]+:.s:6:"amount";s:([1-9]|0:"";s:4:"unit";s:[1-9])'
			)
		);
		$wpdb->suppress_errors( $suppressed );

		return ! empty( $found );
	}

	/**
	 * User meta key of the Settings page's view preferences.
	 */
	const PREFERENCES_KEY = 'wprm_settings_page_preferences';

	/**
	 * Option with the version a site started on, stored once and only for a new install
	 * (WPRM_Migrations). The Overview's "New since your last visit" counts from it for a user who
	 * never marked anything as seen; a site that was updated has no such option, so there
	 * everything the page lists as added is new.
	 */
	const FIRST_VERSION_OPTION = 'wprm_new_install_version';

	/**
	 * Store the version a new install started on. Never changes a version stored before.
	 *
	 * @since    20.0.0
	 */
	public static function store_first_version() {
		add_option( self::FIRST_VERSION_OPTION, WPRM_VERSION, '', false );
	}

	/**
	 * The version this site started on when it was a new install, '' for a site that was updated.
	 *
	 * @since    20.0.0
	 * @return   string
	 */
	public static function get_first_version() {
		return self::sanitize_version( get_option( self::FIRST_VERSION_OPTION, '' ) );
	}

	/**
	 * A plugin version as stored: numbers with dots, optionally followed by a suffix such as
	 * -beta1. Anything else is ''.
	 *
	 * @since    20.0.0
	 * @param    mixed $version Version.
	 * @return   string
	 */
	public static function sanitize_version( $version ) {
		$version = is_string( $version ) ? trim( $version ) : '';
		return 40 >= strlen( $version ) && preg_match( '/^\d+(\.\d+)*([-+.~][0-9A-Za-z.+~-]*)?$/', $version ) ? $version : '';
	}

	/**
	 * The current user's view preferences of this page: whether "With an upgrade" is folded, and
	 * up to which plugin version they marked the Overview's new settings as seen.
	 *
	 * @since    20.0.0
	 * @param    int $user_id User, the current one by default.
	 * @return   array { upgrade_folded: bool, seen_version: string ('' for never) }
	 */
	public static function get_preferences( $user_id = 0 ) {
		$user_id = $user_id ? (int) $user_id : get_current_user_id();
		$stored = $user_id ? get_user_meta( $user_id, self::PREFERENCES_KEY, true ) : array();
		return self::sanitize_preferences( is_array( $stored ) ? $stored : array() );
	}

	/**
	 * Store view preferences of the current user. Unknown keys are dropped.
	 *
	 * @since    20.0.0
	 * @param    array $preferences Preferences to change.
	 * @return   array|false All preferences, or false without a user.
	 */
	public static function save_preferences( $preferences ) {
		$user_id = get_current_user_id();
		if ( ! $user_id ) {
			return false;
		}
		$merged = self::sanitize_preferences( array_merge( self::get_preferences( $user_id ), is_array( $preferences ) ? $preferences : array() ) );
		update_user_meta( $user_id, self::PREFERENCES_KEY, $merged );
		return $merged;
	}

	/**
	 * Preferences as stored.
	 *
	 * @since    20.0.0
	 * @param    array $preferences Preferences.
	 * @return   array
	 */
	private static function sanitize_preferences( $preferences ) {
		$seen = isset( $preferences['seen_version'] ) ? self::sanitize_version( $preferences['seen_version'] ) : '';

		// Never further than this build can have shown: a later version must not count as seen.
		// A development build still has the previous version number while the page lists 20.0.0.
		$newest = version_compare( WPRM_VERSION, '20.0.0', '<' ) ? '20.0.0' : WPRM_VERSION;
		if ( $seen && version_compare( $seen, $newest, '>' ) ) {
			$seen = $newest;
		}

		return array(
			'upgrade_folded' => ! empty( $preferences['upgrade_folded'] ),
			'seen_version' => $seen,
		);
	}

	/**
	 * What the plugin already knows about services beyond the settings themselves, for the
	 * Integrations cards. Only stored answers, nothing is asked here.
	 *
	 * @since    20.0.0
	 * @return   array service => { status, code, message, time }
	 */
	public static function get_services() {
		$services = array();

		if ( class_exists( 'WPRMP_Amazon_Queue' ) && method_exists( 'WPRMP_Amazon_Queue', 'get_status' ) && WPRM_Addons::is_active( 'premium' ) ) {
			$status = WPRMP_Amazon_Queue::get_status();
			$error = isset( $status['last_error'] ) && is_array( $status['last_error'] ) ? $status['last_error'] : array();

			$services['amazon'] = array(
				'credentials' => ! empty( $status['has_credentials'] ),
				'paused' => ! empty( $status['paused'] ),
				'code' => isset( $error['code'] ) ? sanitize_text_field( $error['code'] ) : '',
				'time' => isset( $error['time'] ) ? (int) $error['time'] : 0,
			);
		}

		return $services;
	}

	/**
	 * Settings of higher editions this site does not have, for "With an upgrade".
	 *
	 * @since    20.0.0
	 * @param    bool $translate Whether the page shows it (texts in the site's language), or a
	 *                           writer only needs its editions (no translation pass).
	 * @return   array Groups like the settings structure, or an empty array on Elite.
	 */
	public static function get_catalog( $translate = true ) {
		static $groups = null;

		if ( WPRM_Addons::is_active( 'elite' ) ) {
			return array();
		}

		if ( null === $groups ) {
			$groups = array();
			$file = WPRM_DIR . 'templates/settings/upgrade-catalog.json';
			$catalog = file_exists( $file ) ? json_decode( file_get_contents( $file ), true ) : false; // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
			if ( is_array( $catalog ) && isset( $catalog['groups'] ) && is_array( $catalog['groups'] ) ) {
				$groups = $catalog['groups'];
			}
		}

		if ( ! $translate || ! $groups ) {
			return $groups;
		}

		// The texts in the site's language, through the free plugin's translations.
		$strings_file = WPRM_DIR . 'templates/settings/upgrade-catalog-strings.php';
		$strings = file_exists( $strings_file ) ? include $strings_file : array();
		return is_array( $strings ) && $strings ? self::translate_catalog( $groups, $strings ) : $groups;
	}

	/**
	 * Replace the catalogue's texts with their translations.
	 *
	 * @since    20.0.0
	 * @param    mixed $value   Part of the catalogue.
	 * @param    array $strings English text => translated text.
	 * @param    string $key    Key of this part in its parent.
	 * @return   mixed
	 */
	private static function translate_catalog( $value, $strings, $key = '' ) {
		if ( is_string( $value ) ) {
			return in_array( $key, array( 'name', 'description', 'placeholder', 'suffix', 'option' ), true ) && isset( $strings[ $value ] ) ? $strings[ $value ] : $value;
		}
		if ( ! is_array( $value ) ) {
			return $value;
		}
		foreach ( $value as $k => $item ) {
			if ( 'dependency' === $k ) {
				continue;
			}
			$value[ $k ] = self::translate_catalog( $item, $strings, 'options' === $key ? 'option' : $k );
		}
		return $value;
	}
}

WPRM_Settings_Page::init();
