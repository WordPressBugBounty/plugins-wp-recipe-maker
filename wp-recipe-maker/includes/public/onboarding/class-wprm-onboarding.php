<?php
/**
 * Onboarding: what a new site and a new person get, and what an existing site never gets.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/onboarding
 */

/**
 * The rules of docs/plans/archive/20.0.0-onboarding.md, part 2:
 *
 * - Whether a site started on 20.0.0 or later is decided once and stored in the option
 *   wprm_onboarding_site. Activating the plugin on a site without any WP Recipe Maker data
 *   decides "new" there and then, before the plugin wrote anything (mark_new_install(), also for
 *   network activation and a new site of a network). Every other site is decided "existing" on
 *   its first admin request (WPRM_Migrations): an update, a restored database or a plugin
 *   switched on without its activation hook. Every doubt counts as an existing site: an existing
 *   site never sees the start, the checklist or a changed default.
 * - What belongs to a person (introduction skipped, list hidden, a suggestion put off) is user
 *   option wprm_onboarding (per site on multisite).
 * - What is true for the site (a recipe exists, it is in a post, a look was chosen) is worked out
 *   from the site every time, never stored as a flag.
 * - New sites get other defaults for a few existing settings (new_install_defaults()), given the
 *   way the template fonts setting does it: the settings structure's default changes, nothing is
 *   written to wprm_settings, and "Reset to Defaults" gives every site the new defaults.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/onboarding
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Onboarding {

	/**
	 * Option with the site's decision: { start: 'new'|'existing', temperature: 'C'|'F', version, time }.
	 *
	 * @since 20.0.0
	 */
	const SITE_OPTION = 'wprm_onboarding_site';

	/**
	 * User option (per site) with the person's state.
	 *
	 * @since 20.0.0
	 */
	const USER_OPTION = 'wprm_onboarding';

	/**
	 * How long "Not now" puts off a suggestion, in seconds.
	 *
	 * @since 20.0.0
	 */
	const SNOOZE = 14 * DAY_IN_SECONDS;

	/**
	 * Decisions read in this request by blog id, so the settings structure filter does not read
	 * the option each time. Per blog: a multisite request can switch between sites.
	 *
	 * @since 20.0.0
	 * @var   array Blog id => array|false.
	 */
	private static $decisions = array();

	/**
	 * Most sites a network activation decides one by one; the others are decided on their first
	 * admin request, as existing.
	 *
	 * @since 20.0.0
	 */
	const NETWORK_ACTIVATION_LIMIT = 500;

	/**
	 * Register actions and filters.
	 *
	 * @since 20.0.0
	 */
	public static function init() {
		// After WPRM_Template_Fonts (priority 10), so both change the same structure.
		add_filter( 'wprm_settings_structure', array( __CLASS__, 'set_setting_defaults' ), 20 );
		add_filter( 'wprm_settings_reset_defaults', array( __CLASS__, 'reset_defaults' ) );
		add_action( 'update_option_' . self::SITE_OPTION, array( __CLASS__, 'forget_decision' ) );
		add_action( 'add_option_' . self::SITE_OPTION, array( __CLASS__, 'forget_decision' ) );
		add_action( 'delete_option_' . self::SITE_OPTION, array( __CLASS__, 'forget_decision' ) );
		// A site added to a network where the plugin is network-active starts without any data.
		add_action( 'wp_initialize_site', array( __CLASS__, 'new_network_site' ), 200 );
	}

	/*
	 * ---------------------------------------------------------------------------------------
	 * The site: new or existing.
	 * ---------------------------------------------------------------------------------------
	 */

	/**
	 * The site's stored decision, false while undecided.
	 *
	 * @since 20.0.0
	 * @return array|false
	 */
	public static function get_site_decision() {
		$blog = get_current_blog_id();
		if ( ! array_key_exists( $blog, self::$decisions ) ) {
			$decision = get_option( self::SITE_OPTION, false );
			self::$decisions[ $blog ] = self::is_valid_decision( $decision ) ? $decision : false;
		}
		return self::$decisions[ $blog ];
	}

	/**
	 * Forget the decisions read in this request.
	 *
	 * @since 20.0.0
	 */
	public static function forget_decision() {
		self::$decisions = array();
	}

	/**
	 * On activation (WPRM_Activator): a site without any WP Recipe Maker data is a new site, and
	 * that is recorded now, before the plugin's first request writes its first option. With
	 * network activation every site of the network is looked at (up to NETWORK_ACTIVATION_LIMIT).
	 *
	 * @since 20.0.0
	 * @param bool $network_wide Whether the plugin is activated for the whole network.
	 */
	public static function activated( $network_wide = false ) {
		if ( ! $network_wide || ! is_multisite() ) {
			self::mark_new_install();
			return;
		}
		$sites = get_sites( array(
			'fields' => 'ids',
			'number' => self::NETWORK_ACTIVATION_LIMIT,
			'deleted' => 0,
			'archived' => 0,
		) );
		foreach ( $sites as $site_id ) {
			switch_to_blog( $site_id );
			self::mark_new_install();
			restore_current_blog();
		}
	}

	/**
	 * A site was added to a network: decide it when the plugin is active for the whole network.
	 *
	 * @since 20.0.0
	 * @param WP_Site $site The new site.
	 */
	public static function new_network_site( $site ) {
		if ( ! is_object( $site ) || empty( $site->blog_id ) ) {
			return;
		}
		if ( ! function_exists( 'is_plugin_active_for_network' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}
		if ( ! is_plugin_active_for_network( plugin_basename( WPRM_DIR . 'wp-recipe-maker.php' ) ) ) {
			return;
		}
		switch_to_blog( (int) $site->blog_id );
		self::mark_new_install();
		restore_current_blog();
	}

	/**
	 * Record "new" for the current site when it has no WP Recipe Maker data at all. Does nothing
	 * on a decided site or a site with any trace of the plugin.
	 *
	 * @since 20.0.0
	 * @return array|false The decision, false when the site stays undecided.
	 */
	public static function mark_new_install() {
		if ( self::get_site_decision() ) {
			return self::get_site_decision();
		}
		if ( ! class_exists( 'WPRM_Migrations' ) || ! WPRM_Migrations::is_new_install() ) {
			return false;
		}
		return self::decide_site( true );
	}

	/**
	 * Whether a stored value is a complete decision.
	 *
	 * @since 20.0.0
	 * @param mixed $decision Stored value.
	 * @return bool
	 */
	private static function is_valid_decision( $decision ) {
		return is_array( $decision )
			&& isset( $decision['start'], $decision['temperature'] )
			&& in_array( $decision['start'], array( 'new', 'existing' ), true )
			&& in_array( $decision['temperature'], array( 'C', 'F' ), true );
	}

	/**
	 * Whether this site started on 20.0.0 or later. Undecided counts as existing.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function is_new_site() {
		$decision = self::get_site_decision();
		return $decision && 'new' === $decision['start'];
	}

	/**
	 * Decide once whether this is a new site: "new" from mark_new_install(), "existing" from the
	 * first admin request of a site that is still undecided (WPRM_Migrations). Does nothing when
	 * decided; the first decision stored wins. A site that went through the old onboarding
	 * (wprm_onboarded) is an existing site whatever else it looks like.
	 *
	 * @since 20.0.0
	 * @param bool $is_new_install Whether the site has no WP Recipe Maker data (checked before anything was stored).
	 * @return array|false The stored decision.
	 */
	public static function decide_site( $is_new_install ) {
		global $wpdb;

		$decision = self::get_site_decision();
		if ( $decision ) {
			return $decision;
		}

		$is_new = $is_new_install && false === get_option( 'wprm_onboarded', false );
		$decision = array(
			'start' => $is_new ? 'new' : 'existing',
			'temperature' => self::temperature_unit_for_locale( get_locale() ),
			'version' => defined( 'WPRM_VERSION' ) ? WPRM_VERSION : '',
			'time' => time(),
		);

		// INSERT IGNORE: a decision another request stored in the meantime wins (as template fonts do).
		$wpdb->query(
			$wpdb->prepare(
				"INSERT IGNORE INTO {$wpdb->options} ( option_name, option_value, autoload ) VALUES ( %s, %s, %s )",
				self::SITE_OPTION,
				maybe_serialize( $decision ),
				'on'
			)
		);
		wp_cache_delete( self::SITE_OPTION, 'options' );
		wp_cache_delete( 'alloptions', 'options' );
		wp_cache_delete( 'notoptions', 'options' );
		self::forget_decision();

		// Defaults read earlier in this request were the undecided ones.
		if ( class_exists( 'WPRM_Settings' ) ) {
			WPRM_Settings::get_defaults( true );
		}

		return self::get_site_decision();
	}

	/**
	 * °F for the site languages of the few countries that use it, °C for every other.
	 *
	 * @since 20.0.0
	 * @param string $locale WordPress locale, like en_US.
	 * @return string 'C' or 'F'.
	 */
	public static function temperature_unit_for_locale( $locale ) {
		$locale = is_string( $locale ) ? $locale : '';
		// United States, Liberia, Myanmar, the Bahamas, Belize, the Cayman Islands, Palau.
		$fahrenheit = array( 'US', 'LR', 'MM', 'BS', 'BZ', 'KY', 'PW' );
		$parts = explode( '_', $locale );
		$region = isset( $parts[1] ) ? strtoupper( substr( $parts[1], 0, 2 ) ) : '';

		// "en" alone (no region) is WordPress' US English.
		if ( 'en' === $locale || in_array( $region, $fahrenheit, true ) ) {
			return 'F';
		}
		return 'C';
	}

	/*
	 * ---------------------------------------------------------------------------------------
	 * Defaults for new installs.
	 * ---------------------------------------------------------------------------------------
	 */

	/**
	 * The defaults a site started on 20.0.0 or later gets for existing settings. An existing site
	 * keeps the old defaults until its settings are reset.
	 *
	 * @since 20.0.0
	 * @param string|null $temperature 'C' or 'F' (default: the site's decision or its language).
	 * @return array Setting id => default.
	 */
	public static function new_install_defaults( $temperature = null ) {
		if ( null === $temperature ) {
			$decision = self::get_site_decision();
			$temperature = $decision ? $decision['temperature'] : self::temperature_unit_for_locale( get_locale() );
		}

		return apply_filters( 'wprm_onboarding_new_install_defaults', array(
			// "Jump to Recipe" and "Print Recipe" at the top of posts with a recipe.
			'recipe_snippets_automatically_add_modern' => true,
			'default_temperature_unit' => $temperature,
			'recipe_author_display_default' => 'post_author',
			'recipe_name_from_post_title' => true,
			'recipe_image_use_featured' => true,
			'adjustable_servings_result_line' => true,
		) );
	}

	/**
	 * New sites: give the settings their new defaults, so the settings screen, the REST API and
	 * the renderer show the same value while nothing is stored.
	 *
	 * @since 20.0.0
	 * @param array $structure Settings structure.
	 * @return array
	 */
	public static function set_setting_defaults( $structure ) {
		if ( ! is_array( $structure ) || ! self::is_new_site() ) {
			return $structure;
		}

		$defaults = self::new_install_defaults();

		foreach ( $structure as $group_id => $group ) {
			if ( ! isset( $group['subGroups'] ) || ! is_array( $group['subGroups'] ) ) {
				continue;
			}
			foreach ( $group['subGroups'] as $sub_group_id => $sub_group ) {
				if ( ! isset( $sub_group['settings'] ) || ! is_array( $sub_group['settings'] ) ) {
					continue;
				}
				foreach ( $sub_group['settings'] as $index => $setting ) {
					if ( isset( $setting['id'] ) && array_key_exists( $setting['id'], $defaults ) ) {
						$structure[ $group_id ]['subGroups'][ $sub_group_id ]['settings'][ $index ]['default'] = $defaults[ $setting['id'] ];
					}
				}
			}
		}

		return $structure;
	}

	/**
	 * "Reset to Defaults" gives every site the defaults of 20.0.0, like the template fonts setting.
	 *
	 * @since 20.0.0
	 * @param array $defaults Setting id => value.
	 * @return array
	 */
	public static function reset_defaults( $defaults ) {
		if ( is_array( $defaults ) ) {
			foreach ( self::new_install_defaults() as $id => $value ) {
				if ( array_key_exists( $id, $defaults ) ) {
					$defaults[ $id ] = $value;
				}
			}
		}
		return $defaults;
	}

	/*
	 * ---------------------------------------------------------------------------------------
	 * The person.
	 * ---------------------------------------------------------------------------------------
	 */

	/**
	 * Keys a person's state may hold, with how to clean each.
	 *
	 * @since 20.0.0
	 * @return array Key => 'time' | 'map'.
	 */
	private static function state_keys() {
		return array(
			'started' => 'time',       // Pressed Start.
			'skipped' => 'time',       // Skip the introduction.
			'later' => 'time',         // Finish later.
			'finished' => 'time',      // Reached the closing screen.
			'checklistHidden' => 'time',
			'googleChecked' => 'time', // Opened the check of how Google reads a recipe.
			'snoozed' => 'map',        // Suggestion id => until.
			'dismissed' => 'map',      // Arrival card id => when it was put away (stage 2).
			'seen' => 'map',           // What's new: splash, editor line or Home strip id => when (WPRM_Whats_New).
		);
	}

	/**
	 * A person's state.
	 *
	 * @since 20.0.0
	 * @param int $user_id User (default: current).
	 * @return array
	 */
	public static function get_user_state( $user_id = 0 ) {
		$user_id = $user_id ? (int) $user_id : get_current_user_id();
		$state = $user_id ? get_user_option( self::USER_OPTION, $user_id ) : array();
		return self::sanitize_state( is_array( $state ) ? $state : array() );
	}

	/**
	 * Keep known keys with valid values.
	 *
	 * @since 20.0.0
	 * @param array $state State.
	 * @return array
	 */
	private static function sanitize_state( $state ) {
		$clean = array();
		foreach ( self::state_keys() as $key => $type ) {
			if ( ! isset( $state[ $key ] ) ) {
				continue;
			}
			if ( 'time' === $type && is_numeric( $state[ $key ] ) && 0 < (int) $state[ $key ] ) {
				$clean[ $key ] = (int) $state[ $key ];
			}
			if ( 'map' === $type && is_array( $state[ $key ] ) ) {
				$map = array();
				foreach ( $state[ $key ] as $id => $until ) {
					if ( is_string( $id ) && preg_match( '/^[a-z0-9_-]{1,64}$/', $id ) && is_numeric( $until ) ) {
						$map[ $id ] = (int) $until;
					}
				}
				$clean[ $key ] = $map;
			}
		}
		return $clean;
	}

	/**
	 * Record something about the current person.
	 *
	 * @since 20.0.0
	 * @param string $event  One of: start, skip, later, finish, hide-checklist, google-checked,
	 *                       snooze, dismiss, seen, reset.
	 * @param string $id     For snooze: the suggestion. For dismiss: the arrival card. For seen:
	 *                       what's new that was shown or closed (WPRM_Whats_New::seen_ids()).
	 * @return array|WP_Error The new state.
	 */
	public static function record( $event, $id = '' ) {
		$user_id = get_current_user_id();
		if ( ! $user_id ) {
			return new WP_Error( 'wprm_onboarding_user', __( 'You need to be logged in.', 'wp-recipe-maker' ), array( 'status' => 401 ) );
		}

		$state = self::get_user_state( $user_id );
		$now = time();

		// Home's news list was on the screen: its items are read (the menu's count goes).
		if ( 'news-read' === $event ) {
			WPRM_Onboarding_Home::load_admin_classes();
			$news = WPRM_Dashboard::get_news();
			if ( $news['latest_date'] && $news['latest_date'] !== WPRM_Dashboard::get_last_news_read() ) {
				WPRM_Dashboard::update_last_news_read( $news['latest_date'] );
			}
			return $state;
		}

		switch ( $event ) {
			case 'start':
				$state['started'] = $now;
				unset( $state['later'] );
				break;
			case 'skip':
				$state['skipped'] = $now;
				break;
			case 'later':
				$state['later'] = $now;
				break;
			case 'finish':
				$state['finished'] = $now;
				unset( $state['later'] );
				break;
			case 'hide-checklist':
				$state['checklistHidden'] = $now;
				break;
			case 'google-checked':
				$state['googleChecked'] = $now;
				break;
			case 'snooze':
				if ( ! is_string( $id ) || ! preg_match( '/^[a-z0-9_-]{1,64}$/', $id ) ) {
					return new WP_Error( 'wprm_onboarding_invalid', __( 'This suggestion does not exist.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
				}
				$state['snoozed'] = isset( $state['snoozed'] ) ? $state['snoozed'] : array();
				// Old entries go, so the list stays small.
				$state['snoozed'] = array_filter( $state['snoozed'], function( $until ) use ( $now ) {
					return $until > $now;
				} );
				$state['snoozed'][ $id ] = $now + self::SNOOZE;
				break;
			case 'dismiss':
				if ( ! in_array( $id, array( 'import', 'licence', 'author' ), true ) ) {
					return new WP_Error( 'wprm_onboarding_invalid', __( 'This card does not exist.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
				}
				$state['dismissed'] = isset( $state['dismissed'] ) ? $state['dismissed'] : array();
				$state['dismissed'][ $id ] = $now;
				break;
			case 'seen':
				if ( ! class_exists( 'WPRM_Whats_New' ) || ! in_array( $id, WPRM_Whats_New::seen_ids(), true ) ) {
					return new WP_Error( 'wprm_onboarding_invalid', __( 'Unknown step.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
				}
				$state['seen'] = isset( $state['seen'] ) ? $state['seen'] : array();
				$state['seen'][ $id ] = isset( $state['seen'][ $id ] ) ? $state['seen'][ $id ] : $now;
				break;
			case 'reset':
				$state = array();
				break;
			default:
				return new WP_Error( 'wprm_onboarding_invalid', __( 'Unknown step.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}

		if ( $state ) {
			update_user_option( $user_id, self::USER_OPTION, $state );
		} else {
			delete_user_option( $user_id, self::USER_OPTION );
		}

		return self::get_user_state( $user_id );
	}

	/*
	 * ---------------------------------------------------------------------------------------
	 * What the site has.
	 * ---------------------------------------------------------------------------------------
	 */

	/**
	 * Whether the site has any recipe, trash and automatic drafts left out: one indexed lookup.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function has_recipes() {
		global $wpdb;
		return (bool) $wpdb->get_var( $wpdb->prepare(
			"SELECT ID FROM {$wpdb->posts} WHERE post_type = %s AND post_status NOT IN ( 'trash', 'auto-draft', 'inherit' ) LIMIT 1",
			WPRM_POST_TYPE
		) );
	}

	/**
	 * Whether there is a recipe the current person can insert or duplicate: their own, a
	 * published one, or any when they may edit others' recipes or read private ones.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function has_usable_recipes() {
		$type = get_post_type_object( WPRM_POST_TYPE );
		if ( ! $type ) {
			return self::has_recipes();
		}
		if ( current_user_can( $type->cap->edit_others_posts ) || current_user_can( $type->cap->read_private_posts ) ) {
			return self::has_recipes();
		}
		global $wpdb;
		return (bool) $wpdb->get_var( $wpdb->prepare(
			"SELECT ID FROM {$wpdb->posts} WHERE post_type = %s AND ( post_status = 'publish' OR ( post_author = %d AND post_status NOT IN ( 'trash', 'auto-draft', 'inherit' ) ) ) LIMIT 1",
			WPRM_POST_TYPE,
			get_current_user_id()
		) );
	}

	/**
	 * Number of recipes, trash and automatic drafts left out.
	 *
	 * @since 20.0.0
	 * @return int
	 */
	public static function count_recipes() {
		global $wpdb;
		return (int) $wpdb->get_var( $wpdb->prepare(
			"SELECT COUNT(ID) FROM {$wpdb->posts} WHERE post_type = %s AND post_status NOT IN ( 'trash', 'auto-draft', 'inherit' )",
			WPRM_POST_TYPE
		) );
	}

	/**
	 * Whether the current person sees the start (mockup c1c) on Home: a new site without recipes,
	 * a person who may create recipes and has not skipped the introduction.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function shows_start() {
		if ( ! self::is_new_site() || ! self::can( 'create_recipes' ) ) {
			return false;
		}
		$state = self::get_user_state();
		if ( isset( $state['skipped'] ) ) {
			return false;
		}
		return 0 === self::count_recipes();
	}

	/**
	 * Whether the person may use Home: one rule for the page, its data and its actions, the
	 * "Access to Home Page" setting (features_dashboard_access). Each action also needs its own
	 * capability (can()).
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function can_use_home() {
		$capability = WPRM_Settings::get( 'features_dashboard_access' );
		return is_string( $capability ) && '' !== $capability && current_user_can( $capability );
	}

	/**
	 * Whether the person may use all of Help: the "Access to Help Page" setting
	 * (features_faq_access).
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function has_full_help() {
		$capability = WPRM_Settings::get( 'features_faq_access' );
		return is_string( $capability ) && '' !== $capability && current_user_can( $capability );
	}

	/**
	 * The capability that lets someone create recipes: the recipe post type's create_posts. It
	 * opens Home and Help in their short form for writers, and the guide for authors.
	 *
	 * @since 20.0.0
	 * @return string
	 */
	public static function writer_capability() {
		$type = get_post_type_object( WPRM_POST_TYPE );
		return $type && ! empty( $type->cap->create_posts ) ? $type->cap->create_posts : 'edit_posts';
	}

	/**
	 * Where the guide for authors is: inside Help, which anyone who may create recipes can open.
	 * The guide's old address (admin.php?page=wprm_authors_guide) leads here.
	 *
	 * @since 20.0.0
	 * @return string
	 */
	public static function authors_guide_url() {
		return admin_url( 'admin.php?page=wprm_faq#/authors' );
	}

	/**
	 * Whether the person is a writer who gets the short Home and Help: someone who may create
	 * recipes and publish posts (an Author or Editor on a default site, not a Contributor), on a
	 * site that started on 20.0.0 or later. On a site that had WP Recipe Maker before, writers
	 * get nothing new: the pages keep their access settings, as before 20.0.0.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function is_writer() {
		if ( ! self::is_new_site() || ! self::can( 'create_recipes' ) ) {
			return false;
		}
		$type = get_post_type_object( 'post' );
		return $type && current_user_can( $type->cap->publish_posts );
	}

	/**
	 * Whether the person may open Home: all of it (can_use_home()), or the short Home for
	 * writers (is_writer()).
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function can_open_home() {
		return self::can_use_home() || self::is_writer();
	}

	/**
	 * Whether the person may open Help: all of it (has_full_help()), or the short Help for
	 * writers (is_writer()).
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function can_open_help() {
		return self::has_full_help() || self::is_writer();
	}

	/**
	 * The capability a menu page of WP Recipe Maker is registered with for the current person:
	 * its access setting for someone who has it, else creating recipes for a writer (is_writer(),
	 * who gets the short page), else the access setting (so the page stays closed).
	 *
	 * @since 20.0.0
	 * @param string $setting features_dashboard_access or features_faq_access.
	 * @return string
	 */
	public static function menu_capability( $setting ) {
		$capability = WPRM_Settings::get( $setting );
		$capability = is_string( $capability ) && '' !== $capability ? $capability : 'manage_options';
		if ( current_user_can( $capability ) ) {
			return $capability;
		}
		return self::is_writer() ? self::writer_capability() : $capability;
	}

	/**
	 * What the current person may do in the onboarding.
	 *
	 * @since 20.0.0
	 * @param string $what create_recipes, create_posts, change_look.
	 * @return bool
	 */
	public static function can( $what ) {
		switch ( $what ) {
			case 'create_recipes':
				$type = get_post_type_object( WPRM_POST_TYPE );
				return $type && current_user_can( $type->cap->create_posts );
			case 'create_posts':
				$type = get_post_type_object( 'post' );
				return $type && current_user_can( $type->cap->create_posts );
			case 'change_look':
				// The Template Editor and the settings both need this (WPRM_Api_Template_Editor::permission()).
				return current_user_can( 'manage_options' );
		}
		return false;
	}

	/*
	 * ---------------------------------------------------------------------------------------
	 * The editor the person uses.
	 * ---------------------------------------------------------------------------------------
	 */

	/**
	 * Which editor integrations are likely relevant to the current user. Guidance only: it
	 * selects or saves nothing. (Moved from the FAQ page, where it was added in 10.8.1.)
	 *
	 * @since 20.0.0
	 * @return array { detected_editors: list, likely_editor: one or '' }.
	 */
	public static function get_editor_detection() {
		$active_plugins = get_option( 'active_plugins', array() );
		$active_plugins = is_array( $active_plugins ) ? $active_plugins : array();

		if ( is_multisite() ) {
			$network_plugins = get_site_option( 'active_sitewide_plugins', array() );
			if ( is_array( $network_plugins ) ) {
				$active_plugins = array_merge( $active_plugins, array_keys( $network_plugins ) );
			}
		}

		$is_active = static function( $plugin ) use ( $active_plugins ) {
			return in_array( $plugin, $active_plugins, true );
		};

		$detected_editors = array();

		if ( $is_active( 'elementor/elementor.php' ) ) {
			$detected_editors[] = 'elementor';
		}

		$theme = wp_get_theme();
		$divi_theme = 'divi' === strtolower( $theme->get_template() ) || 'divi' === strtolower( $theme->get_stylesheet() );
		if ( $divi_theme || $is_active( 'divi-builder/divi-builder.php' ) ) {
			$detected_editors[] = 'divi';
		}

		if ( ! WPRM_Recipe_Manager::user_uses_block_editor() ) {
			$detected_editors[] = 'classic';
		}

		$other_builders = array(
			'bb-plugin/fl-builder.php',
			'beaver-builder-lite-version/fl-builder.php',
			'breakdance/plugin.php',
			'brizy/brizy.php',
			'js_composer/js_composer.php',
			'oxygen/functions.php',
			'siteorigin-panels/siteorigin-panels.php',
		);
		foreach ( $other_builders as $plugin ) {
			if ( $is_active( $plugin ) ) {
				$detected_editors[] = 'other';
				break;
			}
		}

		$detected_editors = array_values( array_unique( $detected_editors ) );
		$likely_editor = 1 === count( $detected_editors ) ? $detected_editors[0] : '';

		return array(
			'detected_editors' => $detected_editors,
			'likely_editor' => $likely_editor,
		);
	}

	/**
	 * The editor a new post of the current person opens in, with the page builder found next to
	 * it: what the guided start says ("You use the block editor…") and how the recipe is placed.
	 *
	 * @since 20.0.0
	 * @return array { editor: 'block'|'classic', builder: ''|'elementor'|'divi'|'other' }.
	 */
	public static function get_editor() {
		$detection = self::get_editor_detection();
		$builder = '';
		foreach ( array( 'elementor', 'divi', 'other' ) as $candidate ) {
			if ( in_array( $candidate, $detection['detected_editors'], true ) ) {
				$builder = $candidate;
				break;
			}
		}
		return array(
			'editor' => WPRM_Recipe_Manager::user_uses_block_editor() ? 'block' : 'classic',
			'builder' => $builder,
		);
	}
}

WPRM_Onboarding::init();
