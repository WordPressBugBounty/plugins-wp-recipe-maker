<?php
/**
 * Responsible for handling the recipe interactions report.
 *
 * @link       https://bootstrapped.ventures
 * @since      9.5.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 */

/**
 * Responsible for handling the recipe interactions report.
 *
 * @since      9.5.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Reports_Recipe_Interactions {

	/**
	 * Register actions and filters.
	 *
	 * @since	9.5.0
	 */
	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'add_submenu_page' ), 20 );
		add_action( 'wp_ajax_wprm_report_recipe_interactions', array( __CLASS__, 'ajax_report_recipe_interactions' ) );
	}

	/**
	 * Add the reports submenu to the WPRM menu.
	 *
	 * @since	9.5.0
	 */
	public static function add_submenu_page() {
		add_submenu_page( '', __( 'Recipe Interactions Report', 'wp-recipe-maker' ), __( 'Recipe Interactions Report', 'wp-recipe-maker' ), WPRM_Settings::get( 'features_reports_access' ), 'wprm_report_recipe_interactions', array( __CLASS__, 'report_template' ) );
	}

	/**
	 * Get the template for the report.
	 *
	 * @since    9.5.0
	 */
	public static function report_template() {
		$report_finished = isset( $_GET['wprm_report_finished'] ) ? (bool) sanitize_key( $_GET['wprm_report_finished'] ) : false;

		if ( $report_finished ) {
			$rows = WPRM_Reports_Manager::results( 'interactions' );
			if ( false !== $rows ) {
				wp_localize_script( 'wprm-admin', 'wprm_reports_data', $rows );
			}
		} else {
			$args = array(
				'post_type' => WPRM_POST_TYPE,
				'post_status' => 'all',
				'posts_per_page' => -1,
				'fields' => 'ids',
			);
	
			$posts = get_posts( $args );
	
			$run = WPRM_Reports_Manager::start_report( 'interactions', count( $posts ) );

			// Only when debugging.
			if ( WPRM_Reports_Manager::$debugging ) {
				$result = self::report_recipe_interactions( $posts, $run ); // Input var okay.
				WPRM_Debug::log( $result );
				die();
			}
	
			// Handle via AJAX.
			wp_localize_script( 'wprm-admin', 'wprm_reports', array(
				'action' => 'report_recipe_interactions',
				'posts' => $posts,
				'args' => array( 'run' => $run['id'] ),
			));
		}

		require_once( WPRM_DIR . 'templates/admin/menu/reports/recipe-interactions.php' );
	}

	/**
	 * Generate the report through AJAX.
	 *
	 * @since    9.5.0
	 */
	public static function ajax_report_recipe_interactions() {
		if ( check_ajax_referer( 'wprm', 'security', false ) ) {
			if ( current_user_can( WPRM_Settings::get( 'features_reports_access' ) ) ) {
				$posts = isset( $_POST['posts'] ) ? json_decode( wp_unslash( $_POST['posts'] ) ) : array(); // Input var okay.

				$run = WPRM_Reports_Manager::current_report( 'interactions' );
				if ( ! is_array( $posts ) || ! $run || ! isset( $_POST['args']['run'] ) || $run['id'] !== $_POST['args']['run'] ) {
					wp_send_json_error();
				}

				$posts_left = array();
				$posts_processed = array();

				if ( count( $posts ) > 0 ) {
					$posts_left = $posts;
					$posts_processed = array_map( 'intval', array_splice( $posts_left, 0, 10 ) );

					$result = self::report_recipe_interactions( $posts_processed, $run );

					if ( is_wp_error( $result ) ) {
						wp_send_json_error();
					}
				}

				wp_send_json_success( array(
					'posts_processed' => $posts_processed,
					'posts_left' => $posts_left,
				) );
			}
		}

		wp_die();
	}

	/**
	 * Generate the report.
	 *
	 * @since	9.5.0
	 * @param   array $run Report generation and cutoff.
	 * @param	array $posts IDs of posts to search.
	 */
	public static function report_recipe_interactions( $posts, $run ) {
		global $wpdb;
		$table = WPRM_Analytics_Database::get_table_name();
		$until = wp_date( 'Y-m-d H:i:s', $run['time'] );
		$ranges = array( 'lifetime' => array( '1970-01-01', $until ) );
		foreach ( WPRM_Reports_Manager::periods( $run['time'] ) as $key => $period ) {
			$start = $period['start']->format( 'Y-m-d' );
			$ranges[ $key ] = array( $start, $until );
			$ranges[ 'previous_' . $key ] = array( $period['previous']->format( 'Y-m-d' ), $period['start']->modify( '-1 second' )->format( 'Y-m-d H:i:s' ) );
		}

		foreach ( $posts as $recipe_id ) {
			$recipe = WPRM_Recipe_Manager::get_recipe( $recipe_id );
			if ( ! $recipe ) {
				// Count the processed row, without exposing inaccessible recipe data.
				WPRM_Reports_Manager::save_data( $recipe_id, array( 'run' => $run['id'] ) );
				continue;
			}

			$data = array(
				'run' => $run['id'],
				'recipe_id' => $recipe_id,
				'recipe_name' => $recipe->name(),
				'recipe_permalink' => $recipe->permalink( true ),
				'recipe_date' => $recipe->date(),
				'editable' => current_user_can( 'edit_post', $recipe_id ),
			);

			// Count distinct visitors across the entire range, never by summing days.
			foreach ( $ranges as $key => $range ) {
				$counts = $wpdb->get_row( $wpdb->prepare(
					"SELECT COUNT(*) AS total,
						COUNT(DISTINCT NULLIF(visitor_id, '')) AS visitors,
						COUNT(CASE WHEN type = 'print' THEN 1 END) AS prints,
						COUNT(DISTINCT CASE WHEN type = 'print' THEN NULLIF(visitor_id, '') END) AS printers
					FROM `$table` WHERE recipe_id = %d AND created_at BETWEEN %s AND %s",
					$recipe_id, $range[0], $range[1]
				) );
				if ( ! $counts ) {
					return new WP_Error( 'report_query_failed' );
				}
				$data[ 'total_' . $key ] = (int) $counts->total;
				$data[ 'unique_' . $key ] = (int) $counts->visitors;
				$data[ 'print_' . $key ] = (int) $counts->prints;
				$data[ 'print_unique_' . $key ] = (int) $counts->printers;
			}

			$created = get_post_timestamp( $recipe_id );
			$days = max( 1, ceil( ( $run['time'] - $created ) / DAY_IN_SECONDS ) );
			foreach ( array( 'total', 'unique', 'print', 'print_unique' ) as $metric ) {
				$data[ $metric . '_daily' ] = $data[ $metric . '_lifetime' ] / $days;
			}
			WPRM_Reports_Manager::save_data( $recipe_id, $data );
		}
	}
}

WPRM_Reports_Recipe_Interactions::init();
