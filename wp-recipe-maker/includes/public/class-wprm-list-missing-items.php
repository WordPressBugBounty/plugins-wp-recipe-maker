<?php
/**
 * Roundup List items that point at a recipe or post that is no longer on the site.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Which items of the Roundup Lists point at a recipe or post that is no longer on the site,
 * for the Manage page (its Items column and the "With missing items" view).
 *
 * An item is missing when it is a roundup item of type `internal` (a recipe) or `post` (any
 * other post) with an ID above 0, and that post does not exist or is in the trash. A draft,
 * pending, scheduled or private post is not missing: it can still be published. External links
 * are not looked at. A list whose items cannot be read has no missing items. Every stored item
 * counts: a list holding the same trashed recipe twice has two missing items. Like
 * WPRM_List::items(), only the first stored row of a list's items is read.
 *
 * The view and its count need the answer for all lists at once: one query for the lists' items
 * (in chunks) and one for the status of the posts they point at (in chunks), remembered for the
 * rest of the request, as the counts next to the table's views call the route once per view.
 * A page of rows only needs its own lists (prime()), which costs next to nothing: with 2,000
 * lists of 25 items, all lists take about 80 ms, a page of 25 about 1 ms.
 * Anything that changes a post's existence or status, or a list's items, forgets both.
 *
 * Only IDs and counts come out of here, never a post's title.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_List_Missing_Items {

	/**
	 * Lists read per query, so a site with a lot of long lists never holds all of them at once.
	 *
	 * @since    20.0.0
	 */
	const LIST_CHUNK = 250;

	/**
	 * Post IDs looked up per query.
	 *
	 * @since    20.0.0
	 */
	const ID_CHUNK = 1000;

	/**
	 * Missing items by list ID, for the lists that have any: the number of items per missing post
	 * ID, sorted by post ID. Null until worked out.
	 *
	 * @since    20.0.0
	 * @var      array|null
	 */
	private static $missing = null;

	/**
	 * Missing items by list ID of lists looked up on their own (prime()), empty for none.
	 *
	 * @since    20.0.0
	 * @var      array
	 */
	private static $some = array();

	/**
	 * Register actions.
	 *
	 * @since    20.0.0
	 */
	public static function init() {
		// A post deleted, trashed, restored or published changes what is missing.
		add_action( 'deleted_post', array( __CLASS__, 'reset' ) );
		add_action( 'transition_post_status', array( __CLASS__, 'reset' ) );
		// A list saved with other items.
		add_action( 'added_post_meta', array( __CLASS__, 'meta_changed' ), 10, 3 );
		add_action( 'updated_post_meta', array( __CLASS__, 'meta_changed' ), 10, 3 );
		add_action( 'deleted_post_meta', array( __CLASS__, 'meta_changed' ), 10, 3 );
	}

	/**
	 * Forget what was worked out.
	 *
	 * @since    20.0.0
	 */
	public static function reset() {
		self::$missing = null;
		self::$some = array();
	}

	/**
	 * Forget what was worked out when a list's items change.
	 *
	 * @since    20.0.0
	 * @param    mixed  $meta_ids  Meta ID or IDs.
	 * @param    int    $object_id Post ID.
	 * @param    string $meta_key  Meta key.
	 */
	public static function meta_changed( $meta_ids, $object_id, $meta_key ) {
		if ( 'wprm_items' === $meta_key ) {
			self::reset();
		}
	}

	/**
	 * The missing items of every list that has any.
	 *
	 * @since    20.0.0
	 * @return   array By list ID: the number of items per missing post ID, sorted by post ID.
	 */
	public static function all() {
		if ( null === self::$missing ) {
			self::$missing = self::find();
		}

		return self::$missing;
	}

	/**
	 * The missing items of a list: the number of items per missing post ID.
	 *
	 * @since    20.0.0
	 * @param    int $list_id List ID.
	 * @return   array Number of items by post ID, sorted by post ID.
	 */
	public static function counts_for_list( $list_id ) {
		$list_id = intval( $list_id );

		if ( null !== self::$missing ) {
			return isset( self::$missing[ $list_id ] ) ? self::$missing[ $list_id ] : array();
		}

		self::prime( array( $list_id ) );
		return self::$some[ $list_id ];
	}

	/**
	 * The posts the missing items of a list point at, each once.
	 *
	 * @since    20.0.0
	 * @param    int $list_id List ID.
	 * @return   array Sorted post IDs.
	 */
	public static function for_list( $list_id ) {
		return array_keys( self::counts_for_list( $list_id ) );
	}

	/**
	 * The number of missing items of a list. An item that is in the list twice counts twice.
	 *
	 * @since    20.0.0
	 * @param    int $list_id List ID.
	 * @return   int Number of items.
	 */
	public static function count_for_list( $list_id ) {
		return intval( array_sum( self::counts_for_list( $list_id ) ) );
	}

	/**
	 * Work out the missing items of these lists only, for a page of rows, unless the answer for
	 * all lists is already there.
	 *
	 * @since    20.0.0
	 * @param    array $list_ids List IDs.
	 */
	public static function prime( $list_ids ) {
		if ( null !== self::$missing ) {
			return;
		}

		$list_ids = array_values( array_diff( array_unique( array_filter( array_map( 'intval', (array) $list_ids ) ) ), array_keys( self::$some ) ) );
		if ( ! $list_ids ) {
			return;
		}

		$found = self::find( $list_ids );
		foreach ( $list_ids as $list_id ) {
			self::$some[ $list_id ] = isset( $found[ $list_id ] ) ? $found[ $list_id ] : array();
		}
	}

	/**
	 * The lists that have at least one missing item.
	 *
	 * @since    20.0.0
	 * @return   array List IDs.
	 */
	public static function list_ids() {
		return array_keys( self::all() );
	}

	/**
	 * Work out the missing items of all lists that are not in the trash, or of these lists.
	 *
	 * @since    20.0.0
	 * @param    array|null $only List IDs, null for all lists.
	 * @return   array By list ID, for the lists that have any: the number of items per missing
	 *                 post ID, sorted by post ID.
	 */
	private static function find( $only = null ) {
		global $wpdb;

		$referred = array();
		$all_ids = array();
		$last_id = 0;
		$only_sql = '';

		if ( null !== $only ) {
			$only = array_values( array_filter( array_map( 'intval', $only ) ) );
			if ( ! $only ) {
				return array();
			}
			// Integers only.
			$only_sql = ' AND p.ID IN (' . implode( ',', $only ) . ')';
		}

		do {
			// Keyset paging: each chunk starts after the last list of the one before. Only the first
			// stored row of a list's items (lowest meta_id) is read, the one WPRM_List::items() uses,
			// so there is one row per list and paging by list ID cannot skip or repeat one.
			// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- $only_sql holds integers only.
			$rows = $wpdb->get_results(
				$wpdb->prepare(
					"SELECT p.ID AS list_id, m.meta_value AS items
					FROM {$wpdb->posts} p
					INNER JOIN {$wpdb->postmeta} m ON m.meta_id = (
						SELECT MIN( m2.meta_id ) FROM {$wpdb->postmeta} m2
						WHERE m2.post_id = p.ID AND m2.meta_key = 'wprm_items'
					)
					WHERE p.post_type = %s AND p.post_status <> 'trash' AND p.ID > %d{$only_sql}
					ORDER BY p.ID ASC
					LIMIT %d",
					WPRM_LIST_POST_TYPE,
					$last_id,
					self::LIST_CHUNK
				)
			);

			if ( ! $rows ) {
				break;
			}

			foreach ( $rows as $row ) {
				$list_id = intval( $row->list_id );
				$last_id = max( $last_id, $list_id );

				$counts = self::referred_counts( $row->items );
				if ( $counts ) {
					$referred[ $list_id ] = $counts;
					foreach ( $counts as $id => $count ) {
						$all_ids[ $id ] = true;
					}
				}
			}
		} while ( count( $rows ) === self::LIST_CHUNK );

		if ( ! $all_ids ) {
			return array();
		}

		// The IDs that are still on the site and not in the trash.
		$present = array();
		foreach ( array_chunk( array_keys( $all_ids ), self::ID_CHUNK ) as $chunk ) {
			$placeholders = implode( ',', array_fill( 0, count( $chunk ), '%d' ) );
			// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- placeholders only.
			$found = $wpdb->get_col( $wpdb->prepare( "SELECT ID FROM {$wpdb->posts} WHERE ID IN ($placeholders) AND post_status <> 'trash'", $chunk ) );
			foreach ( $found as $id ) {
				$present[ intval( $id ) ] = true;
			}
		}

		$missing = array();
		foreach ( $referred as $list_id => $counts ) {
			$gone = array();
			foreach ( $counts as $id => $count ) {
				if ( ! isset( $present[ $id ] ) ) {
					$gone[ $id ] = $count;
				}
			}

			if ( $gone ) {
				ksort( $gone );
				$missing[ $list_id ] = $gone;
			}
		}

		return $missing;
	}

	/**
	 * The recipe and post IDs the stored items of a list point at, read the way the list reads
	 * them (WPRM_List::stored_items()), with the number of items that point at each. Nothing for
	 * items that cannot be read.
	 *
	 * @since    20.0.0
	 * @param    mixed $raw Stored wprm_items value.
	 * @return   array Number of items by post ID.
	 */
	public static function referred_counts( $raw ) {
		$issue = null;
		$items = WPRM_Meta_Storage::read_array( $raw, 'list_items', $issue, array( 'decode' => false ) );

		if ( $issue && 'unrecoverable' === $issue['status'] ) {
			return array();
		}

		$counts = array();
		foreach ( $items as $item ) {
			$id = self::item_post_id( $item );
			if ( $id ) {
				$counts[ $id ] = isset( $counts[ $id ] ) ? $counts[ $id ] + 1 : 1;
			}
		}

		return $counts;
	}

	/**
	 * The recipe or post an item points at.
	 *
	 * @since    20.0.0
	 * @param    mixed $item Stored item.
	 * @return   int Post ID, 0 for an item that points at none.
	 */
	public static function item_post_id( $item ) {
		if ( ! is_array( $item ) || ! isset( $item['type'] ) || 'roundup' !== $item['type'] ) {
			return 0;
		}

		$data = isset( $item['data'] ) && is_array( $item['data'] ) ? $item['data'] : array();
		$type = isset( $data['type'] ) ? $data['type'] : '';

		if ( 'internal' !== $type && 'post' !== $type ) {
			return 0;
		}

		$id = isset( $data['id'] ) && is_scalar( $data['id'] ) ? intval( $data['id'] ) : 0;

		return 0 < $id ? $id : 0;
	}
}

WPRM_List_Missing_Items::init();
