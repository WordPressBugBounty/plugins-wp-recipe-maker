<?php
/**
 * Counts next to the views of the Manage tables.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * A Manage table shows next to each of its views how many rows it holds. The table asks for
 * those in one request (`count_sets`, a list of { filtered, search, filter }). A route that
 * has no counting of its own answers through this class: each set is asked from the route as
 * a first page of one row, and the number of rows it reports is the count. That way a count
 * is always what the table would show, whatever the route filters on. The request says
 * `count_only`, so a route with a lot of rows (Analytics) can answer with the number alone.
 *
 * The Recipes route counts by itself (WPRM_Api_Manage_Recipes::count_recipe_sets()).
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Manage_Counts {

	/**
	 * Most sets one request counts.
	 *
	 * @since    20.0.0
	 */
	const MAX_SETS = 20;

	/**
	 * Whether a request asks for counts.
	 *
	 * @since    20.0.0
	 * @param    array $params Request parameters.
	 */
	public static function wanted( $params ) {
		return is_array( $params ) && ! empty( $params['count_sets'] ) && is_array( $params['count_sets'] );
	}

	/**
	 * Answer a request for counts.
	 *
	 * @since    20.0.0
	 * @param    array    $params   Request parameters, with count_sets.
	 * @param    callable $callback The route's own handler, which takes a WP_REST_Request and
	 *                              answers with `filtered`, the number of rows that match.
	 * @return   WP_REST_Response `counts`, in the order of the sets.
	 */
	public static function respond( $params, $callback ) {
		$counts = array();
		$base = $params;

		// A count never opens the table: what is new in it stays new.
		unset( $base['count_sets'], $base['mark_seen'], $base['sorted'] );

		foreach ( array_slice( array_values( $params['count_sets'] ), 0, self::MAX_SETS ) as $set ) {
			$set = is_array( $set ) ? $set : array();

			$request = new WP_REST_Request( 'POST' );
			$request->set_body_params(
				array_merge(
					$base,
					array(
						'filtered' => isset( $set['filtered'] ) && is_array( $set['filtered'] ) ? $set['filtered'] : array(),
						'filter' => isset( $set['filter'] ) && is_array( $set['filter'] ) ? $set['filter'] : false,
						'search' => isset( $set['search'] ) && is_scalar( $set['search'] ) ? (string) $set['search'] : '',
						'page' => 0,
						'pageSize' => 1,
						// A route with a lot of rows can leave out everything but the number.
						'count_only' => true,
					)
				)
			);

			$response = rest_ensure_response( call_user_func( $callback, $request ) );
			$data = is_wp_error( $response ) ? false : $response->get_data();
			$counts[] = is_array( $data ) && isset( $data['filtered'] ) ? intval( $data['filtered'] ) : 0;
		}

		return rest_ensure_response(
			array(
				'counts' => $counts,
			)
		);
	}
}
