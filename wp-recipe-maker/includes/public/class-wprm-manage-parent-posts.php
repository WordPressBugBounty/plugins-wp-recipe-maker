<?php
/**
 * Sorting and filtering the Manage page's recipes and roundup lists on the name of the post they are in.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * The Parent Post column of the Recipes and Roundup Lists tables sorts on the name of the post
 * (wprm_parent_post_id) and filters on part of it, on the server, so it works across pages.
 *
 * The Manage page can be opened up to users who can't read every post. The rows only name a
 * post the current user may read (WPRM_Recipe_Manager::get_parent_post_manage_data()), so the
 * sort and the filter only use those names too: a post the user can't read sorts like a row
 * without a name and never matches a name, so neither the rows nor their order tell its title.
 *
 * Use the same per-post read capability as the visible Manage row. Sites can restrict even
 * published posts. A name filter only checks parents whose title matches the search.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Manage_Parent_Posts {

	/**
	 * Query argument of the sort on the parent post's name.
	 *
	 * @since    20.0.0
	 */
	const SORT_ARG = 'wprm_parent_name_sort';

	/**
	 * Query argument of the filter on the parent post's name.
	 *
	 * @since    20.0.0
	 */
	const FILTER_ARG = 'wprm_parent_name';

	/**
	 * Meta field that holds the parent post of a recipe or list.
	 *
	 * @since    20.0.0
	 */
	const META_KEY = 'wprm_parent_post_id';

	/**
	 * What this request found out, per user.
	 *
	 * @since    20.0.0
	 * @var      array
	 */
	private static $cache = array();

	/**
	 * Register actions and filters.
	 *
	 * @since    20.0.0
	 */
	public static function init() {
		add_filter( 'posts_where', array( __CLASS__, 'posts_where' ), 10, 2 );
		add_filter( 'posts_orderby', array( __CLASS__, 'posts_orderby' ), 10, 2 );
	}

	/**
	 * Forget what earlier requests in this PHP process found out.
	 *
	 * @since    20.0.0
	 */
	public static function reset() {
		self::$cache = array();
	}

	/**
	 * Sort the posts of these query args on the name of their parent post. Uses the direction
	 * already in $args['order'].
	 *
	 * @since    20.0.0
	 * @param    array $args WP_Query args.
	 * @return   array Args.
	 */
	public static function sort_by_name( $args ) {
		unset( $args['meta_key'], $args[ WPRM_Manage_Sort::ARG ] );
		$args[ self::SORT_ARG ] = array(
			'desc' => isset( $args['order'] ) && 'DESC' === strtoupper( $args['order'] ),
		);
		// Replaced by the clause of posts_orderby(); anything that changes it later (a count with
		// 'none', a list in 'post__in' order) keeps its own order.
		$args['orderby'] = 'ID';
		return $args;
	}

	/**
	 * Only keep the posts of these query args whose parent post's name has this text.
	 *
	 * @since    20.0.0
	 * @param    array $args  WP_Query args.
	 * @param    mixed $value Text.
	 * @return   array Args.
	 */
	public static function filter_by_name( $args, $value ) {
		$value = is_scalar( $value ) ? trim( (string) $value ) : '';
		if ( '' === $value ) {
			return $args;
		}

		// Combined with an earlier one, as two filters on the same field would.
		$values = isset( $args[ self::FILTER_ARG ] ) && is_array( $args[ self::FILTER_ARG ] ) ? $args[ self::FILTER_ARG ] : array();
		$values[] = substr( $value, 0, 200 );
		$args[ self::FILTER_ARG ] = $values;
		return $args;
	}

	/**
	 * WHERE of a query with a filter on the parent post's name.
	 *
	 * @since    20.0.0
	 * @param    string   $where WHERE clause.
	 * @param    WP_Query $query Query.
	 */
	public static function posts_where( $where, $query ) {
		$values = $query->get( self::FILTER_ARG );
		if ( ! $values || ! is_array( $values ) ) {
			return $where;
		}

		foreach ( $values as $value ) {
			$where .= ' AND ' . self::name_where( $value );
		}
		return $where;
	}

	/**
	 * ORDER BY of a query sorted on the parent post's name: rows whose parent post the user may
	 * read and that has a name first, on that name, then rows in a post without a name, that
	 * doesn't exist or the user can't read, then rows that aren't in a post. Within each, by the
	 * row's ID, in the same direction.
	 *
	 * @since    20.0.0
	 * @param    string   $orderby ORDER BY clause.
	 * @param    WP_Query $query   Query.
	 */
	public static function posts_orderby( $orderby, $query ) {
		global $wpdb;

		$sort = $query->get( self::SORT_ARG );
		if ( ! $sort || ! is_array( $sort ) || 'ID' !== $query->get( 'orderby' ) ) {
			return $orderby;
		}

		$direction = ! empty( $sort['desc'] ) ? 'DESC' : 'ASC';
		$id_column = "{$wpdb->posts}.ID";
		$name = self::name_sql( $id_column );
		$parent = $wpdb->prepare( "(SELECT MAX(wprm_parent_id.meta_value) FROM {$wpdb->postmeta} wprm_parent_id WHERE wprm_parent_id.post_id = {$id_column} AND wprm_parent_id.meta_key = %s)", self::META_KEY ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared

		return "(COALESCE({$name}, '') = '') ASC, (COALESCE({$parent}, '') IN ('', '0')) ASC, {$name} {$direction}, {$id_column} {$direction}";
	}

	/**
	 * The name of a row's parent post as SQL, NULL when it has none, the post doesn't exist or
	 * the current user may not read it.
	 *
	 * @since    20.0.0
	 * @param    string $id_column Column of the row's ID.
	 * @return   string SQL.
	 */
	private static function name_sql( $id_column ) {
		global $wpdb;

		return $wpdb->prepare(
			"(SELECT wprm_parent.post_title FROM {$wpdb->postmeta} wprm_parent_meta INNER JOIN {$wpdb->posts} wprm_parent ON wprm_parent.ID = wprm_parent_meta.meta_value WHERE wprm_parent_meta.post_id = {$id_column} AND wprm_parent_meta.meta_key = %s AND " . self::readable_where() . ' ORDER BY wprm_parent_meta.meta_id ASC LIMIT 1)', // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			self::META_KEY
		);
	}

	/**
	 * Rows whose parent post the current user may read and has this text in its name, as SQL.
	 *
	 * @since    20.0.0
	 * @param    string $value Text.
	 * @return   string SQL condition.
	 */
	private static function name_where( $value ) {
		global $wpdb;

		// WordPress can store "&" in a title as "&amp;": look for the text both ways.
		$likes = array_unique( array( $value, esc_html( $value ) ) );
		$titles = array();
		foreach ( $likes as $like ) {
			$titles[] = $wpdb->prepare( 'wprm_parent.post_title LIKE %s', '%' . $wpdb->esc_like( $like ) . '%' );
		}

		$matches = '( ' . implode( ' OR ', $titles ) . ' )';

		return $wpdb->prepare(
			"{$wpdb->posts}.ID IN ( SELECT wprm_parent_meta.post_id FROM {$wpdb->postmeta} wprm_parent_meta INNER JOIN {$wpdb->posts} wprm_parent ON wprm_parent.ID = wprm_parent_meta.meta_value WHERE wprm_parent_meta.meta_key = %s AND " . self::readable_where( $matches ) . ' )', // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			self::META_KEY
		);
	}

	/**
	 * SQL matching referenced parents that pass the same access check as their displayed title.
	 *
	 * @since 20.0.0
	 * @param string $title_where Prepared title condition, or an empty string for sorting.
	 * @return string SQL condition on the wprm_parent alias.
	 */
	private static function readable_where( $title_where = '' ) {
		global $wpdb;

		$key = get_current_user_id() . '|' . $title_where;
		if ( ! isset( self::$cache[ $key ] ) ) {
			$sql = $wpdb->prepare(
				"SELECT DISTINCT wprm_parent.ID FROM {$wpdb->postmeta} wprm_parent_meta INNER JOIN {$wpdb->posts} wprm_parent ON wprm_parent.ID = wprm_parent_meta.meta_value WHERE wprm_parent_meta.meta_key = %s",
				self::META_KEY
			);
			if ( '' !== $title_where ) {
				$sql .= ' AND ' . $title_where;
			}
			$candidates = array_map( 'intval', $wpdb->get_col( $sql ) ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared

			$readable = array();
			// A few hundred at a time, so a long list doesn't keep every post in memory.
			$forget = ! wp_using_ext_object_cache();
			foreach ( array_chunk( $candidates, 500 ) as $chunk ) {
				$uncached = $forget ? array_values( array_filter( $chunk, function( $id ) {
					return false === wp_cache_get( $id, 'posts' );
				} ) ) : array();

				_prime_post_caches( $chunk, false, false );

				foreach ( $chunk as $id ) {
					if ( $id && WPRM_Recipe_Manager::current_user_can_read_post( $id ) ) {
						$readable[] = $id;
					}
				}

				foreach ( $uncached as $id ) {
					wp_cache_delete( $id, 'posts' );
				}
			}

			self::$cache[ $key ] = $readable ? 'wprm_parent.ID IN ( ' . implode( ',', $readable ) . ' )' : '1 = 0';
		}

		return self::$cache[ $key ];
	}
}

WPRM_Manage_Parent_Posts::init();
