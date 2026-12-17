<?php
/**
 * Responsible for handling the WPRM reports.
 *
 * @link       https://bootstrapped.ventures
 * @since      9.5.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 */

/**
 * Responsible for handling the WPRM reports.
 *
 * @since      9.5.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Reports_Manager {

	/**
	 * Only to be enabled when debugging the report generation.
	 *
	 * @since    9.5.0
	 * @access   private
	 * @var      boolean    $debugging    Whether or not we are debugging the report generation.
	 */
	public static $debugging = false;

	/**
	 * Register actions and filters.
	 *
	 * @since	9.5.0
	 */
	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'add_submenu_page' ), 13 );
	}

	/**
	 * Add the tools submenu to the WPRM menu.
	 *
	 * @since	9.5.0
	 */
	public static function add_submenu_page() {
		add_submenu_page( 'wprecipemaker', __( 'WPRM Reports', 'wp-recipe-maker' ), __( 'Reports', 'wp-recipe-maker' ), WPRM_Settings::get( 'features_reports_access' ), 'wprm_reports', array( __CLASS__, 'reports_page_template' ) );
	}

	/**
	 * Get the template for the tools page.
	 *
	 * @since	9.5.0
	 */
	public static function reports_page_template() {
		// Maybe update database table.
		self::update_database();

		require_once( WPRM_DIR . 'templates/admin/reports.php' );
	}

	/**
	 * Reset the reports database.
	 *
	 * @since	9.5.0
	 */
	public static function update_database() {
		global $wpdb;

		$table_name = self::get_table_name();
		$charset_collate = $wpdb->get_charset_collate();

		// Create/update if needed.
		$sql = "CREATE TABLE $table_name (
		id bigint(20) unsigned NOT NULL AUTO_INCREMENT,		
		object_id bigint(20) unsigned NOT NULL,
		meta longtext NULL,
		PRIMARY KEY (id)
		) $charset_collate;";

		require_once( ABSPATH . 'wp-admin/includes/upgrade.php' );
		$result = dbDelta( $sql );
	}

	/**
	 * Get the name of the database table.
	 *
	 * @since	9.5.0
	 */
	public static function get_table_name() {
		global $wpdb;
		return $wpdb->prefix . 'wprm_reports' ;
	}

	/**
	 * All reports use the same scratch table. Keep the run and its site-local
	 * cutoff with the rows so a second report cannot silently replace the first.
	 *
	 * @since 20.0.0
	 */
	public static function start_report( $type, $count ) {
		self::update_database();
		self::clear_data();
		$run = array(
			'id' => wp_generate_uuid4(),
			'type' => $type,
			'owner' => get_current_user_id(),
			'count' => $count,
			'time' => time(),
		);
		self::save_data( 0, $run );
		return $run;
	}

	/** Read just the marker, never the individual collection rows, on batch requests. */
	public static function current_report( $type ) {
		global $wpdb;
		$table = self::get_table_name();
		$run = maybe_unserialize( $wpdb->get_var( "SELECT meta FROM `$table` WHERE object_id = 0 ORDER BY id ASC LIMIT 1" ) );
		return $run && $type === $run['type'] && get_current_user_id() === $run['owner'] ? $run : false;
	}

	/** The same dates as Home, including the current (incomplete) site day. */
	public static function periods( $time ) {
		$today = ( new DateTimeImmutable( '@' . $time ) )->setTimezone( wp_timezone() )->setTime( 0, 0 );
		$periods = array();
		foreach ( array( 7, 31, 365 ) as $days ) {
			$start = $today->modify( '-' . ( $days - 1 ) . ' days' );
			$periods[ $days . '_days' ] = array(
				'start' => $start,
				'previous' => $start->modify( "-$days days" ),
			);
		}
		return $periods;
	}

	/** Only expose the matching generation. An interrupted or replaced report must be run again. */
	public static function results( $type ) {
		$run = self::current_report( $type );
		if ( ! $run ) {
			return false;
		}
		$rows = self::get_data( $run['id'] );
		if ( count( $rows ) !== $run['count'] ) {
			return false;
		}

		$dates = array();
		foreach ( self::periods( $run['time'] ) as $key => $period ) {
			$dates[ $key ] = array(
				'start' => $period['start']->format( 'Y-m-d' ),
				'previous' => $period['previous']->format( 'Y-m-d' ),
				'end' => $period['start']->modify( '-1 day' )->format( 'Y-m-d' ),
			);
		}
		$context = array(
			'dates' => $dates,
			'today' => wp_date( 'Y-m-d', $run['time'] ),
			'generated' => wp_date( 'Y-m-d H:i P', $run['time'] ),
		);
		if ( 'interactions' === $type ) {
			global $wpdb;
			// Recipe publication dates follow Manage's calendar, independently of the interaction period.
			$reference = current_datetime()->setTimestamp( $run['time'] );
			$presets = array(
				'today'        => __( 'Today', 'wp-recipe-maker' ),
				'last_7_days'  => __( 'Last 7 days', 'wp-recipe-maker' ),
				'last_30_days' => __( 'Last 30 days', 'wp-recipe-maker' ),
				'this_month'   => __( 'This month', 'wp-recipe-maker' ),
				'last_month'   => __( 'Last month', 'wp-recipe-maker' ),
				'this_year'    => __( 'This year', 'wp-recipe-maker' ),
				'last_year'    => __( 'Last year', 'wp-recipe-maker' ),
			);
			foreach ( $presets as $key => $label ) {
				$bounds = WPRM_Manage_Date_Filter::bounds( 'period:' . $key, $reference );
				$context['recipeDates'][ $key ] = array(
					'label' => $label,
					'from'  => substr( $bounds['from'], 0, 10 ),
					// Manage uses an exclusive upper bound. Both date inputs are inclusive.
					'to'    => ( new DateTimeImmutable( $bounds['to'], wp_timezone() ) )->modify( '-1 day' )->format( 'Y-m-d' ),
				);
			}
			$table = WPRM_Analytics_Database::get_table_name();
			$context['oldest'] = $wpdb->get_var( "SELECT DATE(MIN(created_at)) FROM `$table`" );
			$context['enabled'] = WPRM_Settings::get( 'analytics_enabled' );
			$context['retention'] = WPRM_Settings::get( 'analytics_days_to_keep' );
			$context['log'] = current_user_can( WPRM_Settings::get( 'features_manage_access' ) ) ? admin_url( 'admin.php?page=wprm_manage#/analytics' ) : '';
		}
		// Keep just the two totals for Home. Reading every user's collections on a
		// dashboard visit would be expensive, and button clicks are not saves.
		if ( 'collections' === $type ) {
			$saves = array( 'time' => $run['time'], 'current' => 0, 'previous' => 0 );
			foreach ( $rows as $user ) {
				foreach ( $user['recipes'] ?? array() as $recipe ) {
					$saves['current'] += (int) ( $recipe['7_days'] ?? 0 );
					$saves['previous'] += (int) ( $recipe['previous_7_days'] ?? 0 );
				}
			}
			set_transient( 'wprm_home_collections_' . get_current_user_id(), $saves, DAY_IN_SECONDS );
		}
		// The Premium entry can run before the free admin script. Print both inputs with their consumer.
		wp_localize_script( 'collections' === $type ? 'wprmp-admin' : 'wprm-admin', 'wprm_report_context', $context );
		return $rows;
	}

	/**
	 * Clear data in the reports database.
	 *
	 * @since	9.5.0
	 */
	public static function clear_data() {
		global $wpdb;
		$table_name = self::get_table_name();

		$sql = "TRUNCATE TABLE $table_name";
		return $wpdb->query($sql);
	}

	/**
	 * Save data in the reports database.
	 *
	 * @since	9.5.0
	 */
	public static function save_data( $id, $meta ) {
		global $wpdb;
		$table_name = self::get_table_name();

		$data = array(
			'object_id' => intval( $id ),
			'meta' => maybe_serialize( $meta ),
		);
		
		return $wpdb->insert( $table_name, $data );
	}

	/**
	 * Get all data from the reports database.
	 *
	 * @since	9.5.0
	 */
	public static function get_data( $run_id = null ) {
		global $wpdb;
		$table_name = self::get_table_name();

		$rows = $wpdb->get_results( $wpdb->prepare( "SELECT object_id, meta FROM `%1s`", $table_name ) );

		// Construct data array.
		$data = array();
		foreach ( $rows as $row ) {
			$meta = maybe_unserialize( $row->meta );
			if ( $row->object_id && ( null === $run_id || ( isset( $meta['run'] ) && $run_id === $meta['run'] ) ) ) {
				unset( $meta['run'] );
				$data[ $row->object_id ] = $meta;
			}
		}

		return $data;
	}
}

WPRM_Reports_Manager::init();
