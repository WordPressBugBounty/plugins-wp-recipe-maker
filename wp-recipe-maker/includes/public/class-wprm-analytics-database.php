<?php
/**
 * Responsible for the analytics database.
 *
 * @link       https://bootstrapped.ventures
 * @since      6.5.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Responsible for the analytics database.
 *
 * @since      6.5.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Analytics_Database {
	/**
	 * Current version of the analytics database structure.
	 *
	 * @since    6.5.0
	 * @access   private
	 * @var      mixed $database_version Current version of the analytics database structure.
	 */
	private static $database_version = '1.1';

	/**
	 * Register actions and filters.
	 *
	 * @since    6.5.0
	 */
	public static function init() {
		add_action( 'plugins_loaded', array( __CLASS__, 'check_database_version' ), 1 );
	}

	/**
	 * Check if the correct database version is present.
	 *
	 * @since    6.5.0
	 */
	public static function check_database_version() {
		$current_version = get_option( 'wprm_analytics_db_version', '0.0' );

		if ( version_compare( $current_version, self::$database_version ) < 0 ) {
			self::update_database( $current_version );
		}
	}

	/**
	 * Create or update the rating database.
	 *
	 * @since    6.5.0
	 * @param    mixed $from Database version to update from.
	 */
	public static function update_database( $from ) {
		global $wpdb;

		$table_name = self::get_table_name();
		$charset_collate = $wpdb->get_charset_collate();

		$sql = "CREATE TABLE $table_name (
		id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
		type varchar(64) NOT NULL,
		meta longtext NULL,
		post_id bigint(20) unsigned NOT NULL,
		recipe_id bigint(20) unsigned NOT NULL,
		user_id bigint(20) unsigned NOT NULL DEFAULT '0',
		visitor_id varchar(64) NOT NULL,
		visitor longtext NULL,
		created_at datetime DEFAULT '0000-00-00 00:00:00' NOT NULL,
		PRIMARY KEY (id),
		KEY created_at (created_at),
		KEY recipe_type_created_at (recipe_id, type, created_at)
		) $charset_collate;";

		require_once( ABSPATH . 'wp-admin/includes/upgrade.php' );
		$result = dbDelta( $sql );

		update_option( 'wprm_analytics_db_version', self::$database_version );
	}

	/**
	 * Get the name of an analytics database table.
	 *
	 * @since    6.5.0
	 */
	public static function get_table_name() {
		global $wpdb;
		return $wpdb->prefix . 'wprm_analytics' ;
	}

	/**
	 * Sanitize an action.
	 *
	 * @since    6.5.0
	 * @param    mixed $unsanitized_action Action to sanitize.
	 */
	public static function sanitize( $unsanitized_action ) {
		// Date.
		$action['created_at'] = current_time( 'mysql' );

		// Keys.
		$action['type'] = isset( $unsanitized_action['type'] ) ? sanitize_key( $unsanitized_action['type'] ) : '';
		$action['visitor_id'] = isset( $unsanitized_action['visitor_id'] ) ? sanitize_key( $unsanitized_action['visitor_id'] ) : '';

		// Integers.
		$action['post_id'] = isset( $unsanitized_action['post_id'] ) ? intval( $unsanitized_action['post_id'] ) : 0;
		$action['recipe_id'] = isset( $unsanitized_action['recipe_id'] ) ? intval( $unsanitized_action['recipe_id'] ) : 0;
		$action['user_id'] = isset( $unsanitized_action['user_id'] ) ? intval( $unsanitized_action['user_id'] ) : get_current_user_id();

		// Arrays.
		$action['meta'] = isset( $unsanitized_action['meta'] ) ? $unsanitized_action['meta'] : array();
		if ( in_array( $action['type'], array( 'ingredient-link', 'equipment-link', 'instruction-link' ), true ) && is_array( $action['meta'] ) ) {
			$action['meta']['link_target'] = WPRM_Analytics_Export::normalize_link_target( isset( $action['meta']['url'] ) ? $action['meta']['url'] : '' );
		}
		$action['meta'] = maybe_serialize( $action['meta'] );

		$action['visitor'] = isset( $unsanitized_action['visitor'] ) ? $unsanitized_action['visitor'] : array();
		$action['visitor'] = maybe_serialize( $action['visitor'] );

		return $action;
	}

	/**
	 * Add an action to the database.
	 *
	 * @since    6.5.0
	 * @param    mixed $unsanitized_action Action to add to the database.
	 */
	public static function add( $unsanitized_action ) {
		global $wpdb;
		$table_name = self::get_table_name();

		$action = self::sanitize( $unsanitized_action );
		return $wpdb->insert( $table_name, $action );
	}

	/**
	 * Purge old actions.
	 *
	 * @since    7.4.0
	 * @param    int $days Number of days to keep.
	 */
	public static function purge( $days ) {
		global $wpdb;
		$table_name = self::get_table_name();
		$created_at = self::get_purge_cutoff( $days )->format( 'Y-m-d H:i:s' );

		$wpdb->query( $wpdb->prepare( "DELETE FROM `$table_name` WHERE created_at < %s", $created_at ) );

		return true;
	}

	/**
	 * Whether a purge with this number of days would remove any action.
	 *
	 * @since    20.0.0
	 * @param    int $days Number of days to keep.
	 * @return   bool
	 */
	public static function has_actions_to_purge( $days ) {
		global $wpdb;
		$table_name = self::get_table_name();
		$created_at = self::get_purge_cutoff( $days )->format( 'Y-m-d H:i:s' );

		return (bool) $wpdb->get_var( $wpdb->prepare( "SELECT 1 FROM `$table_name` WHERE created_at < %s LIMIT 1", $created_at ) );
	}

	/**
	 * Count the records shown by the cleanup notice and its action log link.
	 *
	 * @since 20.0.0
	 * @param DateTimeImmutable $cutoff First instant to keep in the site timezone.
	 * @return int
	 */
	public static function count_actions_before( $cutoff ) {
		global $wpdb;
		$table_name = self::get_table_name();

		return (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM `$table_name` WHERE created_at < %s", $cutoff->format( 'Y-m-d H:i:s' ) ) );
	}

	/**
	 * Oldest created_at that a purge keeps.
	 *
	 * @since    20.0.0
	 * @param    int $days Number of days to keep.
	 * @return   DateTimeImmutable
	 */
	public static function get_purge_cutoff( $days ) {
		$days = intval( $days );
		// Keep whole site-local days, matching created_at and the export boundary.
		return current_datetime()->modify( $days . ' days ago' )->setTime( 0, 0 );
	}

	/**
	 * Delete a single or array of actions.
	 *
	 * @since    6.5.0
	 * @param    mixed $id_or_ids Action IDs to delete.
	 */
	public static function delete( $id_or_ids ) {
		global $wpdb;
		$table_name = self::get_table_name();

		$ids = is_array( $id_or_ids ) ? $id_or_ids : array( $id_or_ids );

		$wpdb->query( $wpdb->prepare(
			"DELETE FROM `%1s`
			WHERE ID IN (" . implode( ', ', array_fill( 0, count( $ids ), '%d' ) ) . ")",
			array_merge( array( $table_name ), $ids )
		) );

		return true;
	}

	/**
	 * Query actions.
	 *
	 * @since    6.5.0
	 * @param    mixed $args Arguments for the query.
	 */
	public static function get( $args ) {
		global $wpdb;
		$table_name = self::get_table_name();

		// Sanitize arguments.
		$order = isset( $args['order'] ) ? strtoupper( $args['order'] ) : '';
		$order = in_array( $order, array( 'ASC', 'DESC' ), true ) ? $order : 'DESC';

		$orderby = isset( $args['orderby'] ) ? sanitize_key( $args['orderby'] ) : 'created_at';

		$offset = isset( $args['offset'] ) ? intval( $args['offset'] ) : 0;
		$limit = isset( $args['limit'] ) ? intval( $args['limit'] ) : 0;

		$where = isset( $args['where'] ) ? trim( $args['where'] ) : '';

		// Query ratings.
		$query_where = $where ? ' WHERE ' . $where : '';
		$query_order = ' ORDER BY ' . $orderby . ' ' . $order;
		$query_limit = $limit ? ' LIMIT ' . $offset . ',' . $limit : '';

		// Count without limit.
		$query_count = 'SELECT count(*) FROM ' . $table_name . $query_where;
		$count = $wpdb->get_var( $query_count );

		// Query ratings.
		$query_actions = 'SELECT * FROM ' . $table_name . $query_where . $query_order . $query_limit;
		$actions = $wpdb->get_results( $query_actions );

		// Unserialize fields.
		foreach ( $actions as $action ) {
			$action->meta = maybe_unserialize( $action->meta );
			$action->visitor = maybe_unserialize( $action->visitor );
		}

		return array(
			'total' => intval( $count ),
			'actions' => $actions,
		);
	}

	/**
	 * Count all actions, or the ones a condition leaves.
	 *
	 * @since    6.5.0
	 * @param    string $where Optional condition, as built (and escaped) by the caller. Never from a request.
	 */
	public static function count( $where = '' ) {
		global $wpdb;
		$table_name = self::get_table_name();

		$where = is_string( $where ) ? trim( $where ) : '';
		$query = 'SELECT count(*) FROM ' . $table_name . ( $where ? ' WHERE ' . $where : '' );
		$count = $wpdb->get_var( $query );

		return intval( $count );
	}

	/**
	 * Get actions data for a specific day.
	 *
	 * @since    7.4.0
	 */
	public static function get_aggregated_actions_for( $date ) {
		global $wpdb;
		$table_name = self::get_table_name();

		$datetime = new DateTime( $date );
		if ( ! $datetime ) return false;

		$start = $datetime->format( 'Y-m-d 00:00:00' );
		$end = $datetime->format( 'Y-m-d 23:59:59' );

		$actions = $wpdb->get_results( $wpdb->prepare(
			"SELECT
				type,
				recipe_id,
				count(*) as total,
				count(distinct visitor_id) as total_unique
			FROM `%1s`
			WHERE
				created_at >= %s
				AND created_at <= %s
			GROUP BY
				type,
				recipe_id",
			array(
				$table_name,
				$start,
				$end,
			)
		) );

		return $actions;
	}

	/**
	 * Get actions data aggregated per day for a date range. Uses a single
	 * query so large ranges don't need one query per day.
	 *
	 * @since    10.7.0
	 * @param    mixed $start Start of the range, anything DateTime understands.
	 * @param    mixed $end   End of the range, anything DateTime understands.
	 */
	public static function get_aggregated_actions_between( $start, $end ) {
		global $wpdb;
		$table_name = self::get_table_name();

		$start_datetime = new DateTime( $start );
		$end_datetime = new DateTime( $end );
		if ( ! $start_datetime || ! $end_datetime ) return false;

		$actions = $wpdb->get_results( $wpdb->prepare(
			"SELECT
				DATE(created_at) as day,
				type,
				recipe_id,
				count(*) as total,
				count(distinct visitor_id) as total_unique
			FROM `%1s`
			WHERE
				created_at >= %s
				AND created_at <= %s
			GROUP BY
				day,
				type,
				recipe_id",
			array(
				$table_name,
				$start_datetime->format( 'Y-m-d 00:00:00' ),
				$end_datetime->format( 'Y-m-d 23:59:59' ),
			)
		) );

		return $actions;
	}

	/**
	 * Get actions data aggregated per type for a single recipe.
	 *
	 * @since    10.7.0
	 * @param    int   $recipe_id Recipe to get the data for.
	 * @param    mixed $start Optional start of the range, anything DateTime understands. Lifetime when false.
	 */
	public static function get_aggregated_actions_for_recipe( $recipe_id, $start = false ) {
		global $wpdb;
		$table_name = self::get_table_name();

		$query_start = '';
		$query_args = array( $table_name, intval( $recipe_id ) );

		if ( false !== $start ) {
			$start_datetime = new DateTime( $start );
			if ( ! $start_datetime ) return false;

			$query_start = ' AND created_at >= %s';
			$query_args[] = $start_datetime->format( 'Y-m-d 00:00:00' );
		}

		$actions = $wpdb->get_results( $wpdb->prepare(
			"SELECT
				type,
				count(*) as total,
				count(distinct visitor_id) as total_unique
			FROM `%1s`
			WHERE
				recipe_id = %d" . $query_start . "
			GROUP BY
				type",
			$query_args
		) );

		return $actions;
	}

	/**
	 * Get the number of actions of a specific type for a single recipe.
	 *
	 * @since    10.8.0
	 * @param    int    $recipe_id Recipe to get the count for.
	 * @param    string $type Action type to count.
	 * @param    mixed  $start Optional start of the range, anything DateTime understands. All retained data when false.
	 * @param    bool   $unique Whether to count unique visitors instead of all actions.
	 * @return   int Number of matching actions.
	 */
	public static function get_action_count_for_recipe( $recipe_id, $type, $start = false, $unique = false ) {
		global $wpdb;
		$table_name = self::get_table_name();

		$recipe_id = intval( $recipe_id );
		$type = sanitize_key( $type );

		if ( ! $recipe_id || ! $type ) {
			return 0;
		}

		$query_start = '';
		$query_args = array( $table_name, $recipe_id, $type );

		if ( false !== $start ) {
			try {
				$start_datetime = new DateTime( $start );
			} catch ( Exception $e ) {
				return 0;
			}

			$query_start = ' AND created_at >= %s';
			$query_args[] = $start_datetime->format( 'Y-m-d 00:00:00' );
		}

		$count_expression = $unique ? 'count(distinct visitor_id)' : 'count(*)';
		$count = $wpdb->get_var( $wpdb->prepare(
			"SELECT
				$count_expression
			FROM `%1s`
			WHERE
				recipe_id = %d
				AND type = %s" . $query_start,
			$query_args
		) );

		return intval( $count );
	}
}

WPRM_Analytics_Database::init();
