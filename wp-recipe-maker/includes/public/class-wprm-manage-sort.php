<?php
/**
 * Sorting the Manage page's tables on a stored field without leaving rows out.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * WordPress sorts on a meta field ('orderby' => 'meta_value' with a 'meta_key') with an inner
 * join on that field, so a recipe or term without it drops out of the result: sorting changed
 * which rows matched. Here the sort value is looked up per row instead, rows without it (or
 * with an empty one) stay in the result and come after the others, in either direction.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Manage_Sort {

	/**
	 * Query argument that holds the sort.
	 *
	 * @since    20.0.0
	 */
	const ARG = 'wprm_meta_sort';

	/**
	 * Register actions and filters.
	 *
	 * @since    20.0.0
	 */
	public static function init() {
		add_filter( 'posts_orderby', array( __CLASS__, 'posts_orderby' ), 10, 2 );
		add_filter( 'terms_clauses', array( __CLASS__, 'terms_clauses' ), 10, 3 );
	}

	/**
	 * Sort the posts or terms of these query args on a meta field, keeping the ones without it.
	 * Uses the direction already in $args['order'].
	 *
	 * @since    20.0.0
	 * @param    array   $args     WP_Query or WP_Term_Query args.
	 * @param    string  $meta_key Meta key to sort on.
	 * @param    boolean $numeric  Whether to compare as numbers.
	 * @return   array Args.
	 */
	public static function by_meta( $args, $meta_key, $numeric = false ) {
		unset( $args['meta_key'] );
		$args[ self::ARG ] = array(
			'key' => (string) $meta_key,
			'numeric' => (bool) $numeric,
			'desc' => isset( $args['order'] ) && 'DESC' === strtoupper( $args['order'] ),
		);
		// Replaced by the clause below; anything that changes it later (a count with
		// 'none', a list in 'post__in' order) keeps its own order.
		$args['orderby'] = 'ID';
		return $args;
	}

	/**
	 * The ORDER BY of a sort: rows with a value first, sorted on it, then the ones without, by ID.
	 *
	 * @since    20.0.0
	 * @param    array  $sort      Sort from by_meta().
	 * @param    string $id_column Column of the row's ID.
	 * @param    string $table     Meta table.
	 * @param    string $object    Object ID column of the meta table.
	 * @return   string|false
	 */
	private static function order_sql( $sort, $id_column, $table, $object ) {
		global $wpdb;

		if ( ! is_array( $sort ) || empty( $sort['key'] ) ) {
			return false;
		}

		$direction = ! empty( $sort['desc'] ) ? 'DESC' : 'ASC';
		$value = $wpdb->prepare( "(SELECT MAX(wprm_sort.meta_value) FROM {$table} wprm_sort WHERE wprm_sort.{$object} = {$id_column} AND wprm_sort.meta_key = %s)", $sort['key'] ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$sorted = ! empty( $sort['numeric'] ) ? "CAST({$value} AS DECIMAL(30,10))" : $value;

		return "(COALESCE({$value}, '') = '') ASC, {$sorted} {$direction}, {$id_column} {$direction}";
	}

	/**
	 * Order of a WP_Query with a meta sort.
	 *
	 * @since    20.0.0
	 * @param    string   $orderby ORDER BY clause.
	 * @param    WP_Query $query   Query.
	 */
	public static function posts_orderby( $orderby, $query ) {
		global $wpdb;

		$sort = $query->get( self::ARG );
		if ( ! $sort || 'ID' !== $query->get( 'orderby' ) ) {
			return $orderby;
		}

		$sql = self::order_sql( $sort, "{$wpdb->posts}.ID", $wpdb->postmeta, 'post_id' );
		return $sql ? $sql : $orderby;
	}

	/**
	 * Order of a WP_Term_Query with a meta sort.
	 *
	 * @since    20.0.0
	 * @param    array $pieces     Query clauses.
	 * @param    array $taxonomies Taxonomies.
	 * @param    array $args       Query args.
	 */
	public static function terms_clauses( $pieces, $taxonomies, $args ) {
		global $wpdb;

		if ( empty( $args[ self::ARG ] ) || 'ID' !== ( isset( $args['orderby'] ) ? $args['orderby'] : '' ) || ( isset( $args['fields'] ) && 'count' === $args['fields'] ) ) {
			return $pieces;
		}

		$sql = self::order_sql( $args[ self::ARG ], 't.term_id', $wpdb->termmeta, 'term_id' );
		if ( $sql ) {
			$pieces['orderby'] = 'ORDER BY ' . $sql;
			$pieces['order'] = '';
		}
		return $pieces;
	}
}

WPRM_Manage_Sort::init();

// The sort and filter on the name of a recipe's or list's parent post.
require_once( dirname( __FILE__ ) . '/class-wprm-manage-parent-posts.php' );
