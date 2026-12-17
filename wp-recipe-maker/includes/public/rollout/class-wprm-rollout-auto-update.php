<?php
/**
 * Bring forward the next update check when both plugins have automatic updates enabled.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/rollout
 */

/**
 * A site with automatic updates enabled for both plugins may briefly lose paid features
 * between updates. Ask WordPress to check again once, without changing its decision.
 *
 * WordPress's updater runs twice a day and the run that brings WP Recipe Maker 20 still has the old
 * code loaded, so the paid plugin's turn would only come half a day later. The first request that
 * loads the new version therefore plans one extra run, half a minute later
 * (maybe_schedule_run(), run()).
 *
 * Switched off with: add_filter( 'wprm_rollout_update_paid_by_itself', '__return_false' );
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/rollout
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Rollout_Auto_Update {

	/**
	 * Option with the one attempt, written when WordPress starts it (pre_auto_update):
	 * { time, from, to, result: 'pending'|'updated'|'failed'|'skipped', message }.
	 *
	 * @since 20.0.0
	 */
	const OPTION = 'wprm_rollout_paid_auto_update';

	/**
	 * Option with the version of WP Recipe Maker for which the extra run was decided, so it is
	 * decided once per version and costs later requests one read of a loaded option.
	 *
	 * @since 20.0.0
	 */
	const CHECKED = 'wprm_rollout_paid_auto_update_checked';

	/**
	 * The event of the extra run.
	 *
	 * @since 20.0.0
	 */
	const EVENT = 'wprm_rollout_paid_auto_update_run';

	/**
	 * Seconds between deciding on the extra run and the run.
	 *
	 * @since 20.0.0
	 */
	const RUN_DELAY = 30;

	/**
	 * Register actions and filters.
	 *
	 * @since 20.0.0
	 */
	public static function init() {
		add_action( 'pre_auto_update', array( __CLASS__, 'pre_auto_update' ), 10, 2 );
		add_action( 'automatic_updates_complete', array( __CLASS__, 'automatic_updates_complete' ) );
		// After the plugins are loaded: the paid plugin's version and licence are read.
		add_action( 'init', array( __CLASS__, 'maybe_schedule_run' ), 99 );
		add_action( self::EVENT, array( __CLASS__, 'run' ) );
	}

	/**
	 * Whether everything but a known update holds: reason_not() checks the update last.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	private static function waits_for_update_only() {
		return 'no_update' === self::reason_not( null );
	}

	/**
	 * Once per version of WP Recipe Maker, on the first request that loads it: when the paid
	 * plugin would be updated by itself, plan the extra run. Nothing is asked from the shop or
	 * WordPress.org here, this can be a visitor's request.
	 *
	 * @since 20.0.0
	 */
	public static function maybe_schedule_run() {
		if ( WPRM_VERSION === get_site_option( self::CHECKED ) ) {
			return;
		}
		// WordPress's updater only runs on the main site, and events belong to the site that plans them.
		if ( wp_installing() || ! is_main_network() || ! is_main_site() ) {
			return;
		}
		// WordPress's updater is still at work (this request can be its own check that the site
		// still loads): a run planned now could start before it is done and would be skipped. A
		// later request decides. WP_Upgrader::create_lock() keeps its time in this option.
		$lock = get_option( 'auto_updater.lock' );
		if ( $lock && $lock > time() - HOUR_IN_SECONDS ) {
			return;
		}

		update_site_option( self::CHECKED, WPRM_VERSION );
		if ( self::waits_for_update_only() && ! wp_next_scheduled( self::EVENT ) ) {
			wp_schedule_single_event( time() + self::RUN_DELAY, self::EVENT );
		}
	}

	/**
	 * The extra run. Asks for the paid plugin's update again first: the paid plugin's updater
	 * keeps the shop's answer for three hours, and that answer can be from before the new version
	 * was out. Then WordPress's own automatic updater runs, as it does twice a day.
	 *
	 * @since 20.0.0
	 */
	public static function run() {
		if ( ! self::waits_for_update_only() ) {
			return;
		}
		WPRM_Rollout::refresh_paid_offer( WPRM_Rollout::versions() );

		/** This action is documented in wp-admin/includes/class-wp-upgrader.php */
		do_action( 'wp_maybe_auto_update' );
	}

	/**
	 * The one attempt, false before it.
	 *
	 * @since 20.0.0
	 * @return array|false
	 */
	public static function attempt() {
		$attempt = get_site_option( self::OPTION, false );
		return is_array( $attempt ) ? $attempt : false;
	}

	/**
	 * Why the paid plugin is not updated by itself, false when it may be.
	 *
	 * @since 20.0.0
	 * @param object|null $item     The update WordPress knows for the paid plugin (new_version).
	 * @param array|null  $versions WPRM_Rollout::versions() (default: the site's).
	 * @return string|false
	 */
	public static function reason_not( $item = null, $versions = null ) {
		$versions = null === $versions ? WPRM_Rollout::versions() : $versions;

		if ( ! apply_filters( 'wprm_rollout_update_paid_by_itself', true ) ) {
			return 'switched_off';
		}
		if ( self::attempt() ) {
			return 'tried';
		}
		if ( 'A' !== WPRM_Rollout::notice_case( $versions ) ) {
			// No paid plugin, already on the required version, or no active licence.
			return 'not_needed';
		}
		$automatic = (array) get_site_option( 'auto_update_plugins', array() );
		if ( ! in_array( $versions['free_file'], $automatic, true ) ) {
			return 'free_not_automatic';
		}
		if ( empty( $versions['paid_file'] ) || ! in_array( $versions['paid_file'], $automatic, true ) ) {
			return 'paid_not_automatic';
		}
		// WordPress only loads these in the admin and in its own updater; a visitor's request and
		// a cron event ask too (maybe_schedule_run(), run()).
		if ( ! function_exists( 'wp_is_auto_update_enabled_for_type' ) ) {
			require_once ABSPATH . 'wp-admin/includes/update.php';
		}
		if ( ! class_exists( 'WP_Automatic_Updater' ) ) {
			require_once ABSPATH . 'wp-admin/includes/class-wp-automatic-updater.php';
		}
		if ( ! wp_is_file_mod_allowed( 'automatic_updater' ) || ! wp_is_auto_update_enabled_for_type( 'plugin' ) ) {
			return 'not_allowed';
		}
		$updater = new WP_Automatic_Updater();
		if ( $updater->is_disabled() ) {
			return 'not_allowed';
		}
		$new_version = is_object( $item ) && isset( $item->new_version ) ? (string) $item->new_version : '';
		if ( '' === $new_version || version_compare( $new_version, $versions['paid_required'], '<' ) ) {
			// WordPress doesn't know an update that is new enough.
			return 'no_update';
		}
		return false;
	}

	/**
	 * Whether an offer is the paid plugin's.
	 *
	 * @since 20.0.0
	 * @param object $item The update offer.
	 * @return bool
	 */
	private static function is_paid_offer( $item ) {
		$versions = WPRM_Rollout::versions();
		return is_object( $item ) && ! empty( $item->plugin ) && ! empty( $versions['paid_file'] ) && $item->plugin === $versions['paid_file'];
	}

	/**
	 * Record the first eligible paid update WordPress starts.
	 *
	 * @since 20.0.0
	 * @param string $type The type of update: 'plugin', 'theme', ….
	 * @param object $item The update offer.
	 */
	public static function pre_auto_update( $type, $item ) {
		if ( 'plugin' !== $type || ! self::is_paid_offer( $item ) || false !== self::reason_not( $item ) ) {
			return;
		}
		$versions = WPRM_Rollout::versions();
		update_site_option( self::OPTION, array(
			'time' => time(),
			'from' => $versions['paid'],
			'to' => (string) $item->new_version,
			'result' => 'pending',
			'message' => '',
		) );
	}

	/**
	 * Record how the attempt ended.
	 *
	 * @since 20.0.0
	 * @param array $results WordPress's results, per type.
	 */
	public static function automatic_updates_complete( $results ) {
		$attempt = self::attempt();
		if ( ! $attempt || 'pending' !== $attempt['result'] ) {
			return;
		}
		$versions = WPRM_Rollout::versions();
		$plugins = isset( $results['plugin'] ) && is_array( $results['plugin'] ) ? $results['plugin'] : array();
		foreach ( $plugins as $result ) {
			if ( ! is_object( $result ) || ! isset( $result->item->plugin ) || $result->item->plugin !== $versions['paid_file'] ) {
				continue;
			}
			$failed = is_wp_error( $result->result ) || ! $result->result;
			$attempt['result'] = $failed ? 'failed' : 'updated';
			$attempt['message'] = is_wp_error( $result->result ) ? wp_strip_all_tags( $result->result->get_error_message() ) : '';
			update_site_option( self::OPTION, $attempt );
			return;
		}
		// Started, but WordPress reported no result for it.
		$attempt['result'] = 'skipped';
		update_site_option( self::OPTION, $attempt );
	}
}

WPRM_Rollout_Auto_Update::init();
