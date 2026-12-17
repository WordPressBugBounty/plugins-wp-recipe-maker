<?php
/**
 * Site-level Recipe checks for the authenticated Kitchen connector.
 * Reads the existing index without running the scanner or loading recipes.
 *
 * @since 20.0.0
 * @package WP_Recipe_Maker
 */
class WPRM_Api_App_Recipe_Checks {
	const MAX_ROWS = 100;
	const MAX_EMBEDS = 100;

	/** Page the two inventories independently. Only these reads use site-wide scope. */
	public static function get( $request ) {
		$kind = $request['kind'] ?? 'recipes';
		$after = $request['after'] ?? '0';
		$limit = $request['limit'] ?? self::MAX_ROWS;
		if ( ! in_array( $kind, array( 'recipes', 'posts' ), true )
			|| ! self::valid_number( $after, 0, 9007199254740991 )
			|| ! self::valid_number( $limit, 1, self::MAX_ROWS ) ) {
			return new WP_Error( 'wprm_checks_invalid', __( 'Invalid recipe check request.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}
		try {
			$rows = self::rows( $kind, (int) $after, (int) $limit + 1 );
			$next = null;
			if ( count( $rows ) > (int) $limit ) {
				array_pop( $rows );
				$next = (int) end( $rows )->ID;
			}
			$items = 'posts' === $kind ? self::posts( $rows ) : self::recipes( $rows );
			$state = get_option( WPRM_Recipe_Checks::STATE, array() );
			$response = rest_ensure_response( array(
				'schema_version' => 'wprm.recipe_checks.v1',
				'site_id' => WPRM_Api_App_Kitchen::get_site_id(),
				'manage_url' => admin_url( 'admin.php?page=wprm_manage' ),
				'kind' => $kind,
				'scan' => array(
					'current' => ! WPRM_Recipe_Checks::scan_due( $state ) && empty( $state['failed'] ),
					'finished_at' => empty( $state['finished'] ) ? null : gmdate( 'Y-m-d\TH:i:s\Z', $state['finished'] ),
					'failed' => (int) ( $state['failed'] ?? 0 ),
				),
				'items' => $items,
				'next_after' => $next,
			) );
			$response->header( 'Cache-Control', 'no-store, private' );
			return $response;
		} catch ( Throwable $error ) {
			// A failed read must never look like the end of the inventory.
			return new WP_Error( 'wprm_checks_unavailable', __( 'Could not load recipe checks. Try again later.', 'wp-recipe-maker' ), array( 'status' => 503 ) );
		}
	}

	private static function valid_number( $value, $min, $max ) {
		return ( is_int( $value ) || is_string( $value ) ) && (string) (int) $value === (string) $value && (int) $value >= $min && (int) $value <= $max;
	}

	private static function public_types() {
		$types = array_filter( get_post_types( array(), 'objects' ), 'is_post_type_viewable' );
		return array_values( array_diff( array_keys( $types ), array( WPRM_POST_TYPE ) ) );
	}

	/** Apply the same visibility rule when returning a recipe ID through a post. */
	private static function parent_scope( &$params ) {
		global $wpdb;
		if ( 'public' === WPRM_Settings::get( 'post_type_structure' ) ) {
			return '';
		}
		$types = self::public_types();
		if ( ! $types ) {
			return ' AND 1 = 0';
		}
		$params = array_merge( $params, $types );
		$in = implode( ',', array_fill( 0, count( $types ), '%s' ) );
		return " AND EXISTS (SELECT 1 FROM {$wpdb->postmeta} m
			JOIN {$wpdb->posts} parent ON parent.ID = CAST(m.meta_value AS UNSIGNED)
			WHERE m.post_id = p.ID AND m.meta_key = 'wprm_parent_post_id'
			AND parent.post_status = 'publish' AND parent.post_password = '' AND parent.post_type IN ($in))";
	}

	/** Published, unprotected recipes and posts only. Page on IDs, never offsets. */
	private static function rows( $kind, $after, $limit ) {
		global $wpdb;
		$posts = 'posts' === $kind;
		$types = $posts ? array_intersect( WPRM_Recipe_Checks::post_types(), self::public_types() ) : array( WPRM_POST_TYPE );
		if ( ! $types ) {
			return array();
		}
		$params = array( $posts ? WPRM_Recipe_Checks::USES : WPRM_Recipe_Checks::INDEX );
		$join = $posts ? 'INNER JOIN' : 'LEFT JOIN';
		$params = array_merge( $params, array_values( $types ) );
		$parent = $posts ? '' : self::parent_scope( $params );
		$in = implode( ',', array_fill( 0, count( $types ), '%s' ) );
		$rows = $wpdb->get_results( $wpdb->prepare(
			"SELECT p.ID, p.post_title, p.post_modified_gmt, c.meta_value FROM {$wpdb->posts} p
			{$join} {$wpdb->postmeta} c ON c.post_id = p.ID AND c.meta_key = %s
			WHERE p.post_type IN ($in) AND p.post_status = 'publish' AND p.post_password = ''
			{$parent} AND p.ID > %d ORDER BY p.ID LIMIT %d",
			array_merge( $params, array( $after, $limit ) )
		), OBJECT_K );
		if ( $wpdb->last_error || count( $rows ) !== (int) $wpdb->num_rows ) {
			throw new RuntimeException( 'Cannot read recipe checks.' );
		}
		return $rows;
	}

	private static function item( $row ) {
		return array(
			'id' => (int) $row->ID,
			'modified_at' => '0000-00-00 00:00:00' === $row->post_modified_gmt ? null : str_replace( ' ', 'T', $row->post_modified_gmt ) . 'Z',
		);
	}

	/** Match the local report's exact trimmed names without sending titles twice. */
	private static function recipes( $rows ) {
		$settings = WPRM_Modal_Checks::get();
		$items = array();
		foreach ( $rows as $row ) {
			$name = trim( $row->post_title );
			$items[] = self::item( $row ) + array(
				'name_key' => '' === $name ? null : hash( 'sha256', $name ),
				'issues' => is_string( $row->meta_value ) && false !== strpos( $row->meta_value, '|' )
					? WPRM_Recipe_Checks::issues( $row->meta_value, $settings ) : null,
			);
		}
		return $items;
	}

	/** Count only missing or trashed cards as broken. Never expose private card IDs. */
	private static function posts( $rows ) {
		global $wpdb;
		$uses = array();
		$all = array();
		foreach ( $rows as $row ) {
			$ids = explode( ',', $row->meta_value, self::MAX_EMBEDS + 1 );
			if ( count( $ids ) <= self::MAX_EMBEDS ) {
				$uses[ $row->ID ] = array_filter( array_map( 'absint', $ids ) );
				foreach ( $uses[ $row->ID ] as $id ) {
					$all[ $id ] = $id;
				}
			}
		}
		$existing = array();
		$params = array();
		$parent = self::parent_scope( $params );
		$params[] = WPRM_POST_TYPE;
		foreach ( array_chunk( $all, 500 ) as $ids ) {
			$in = implode( ',', $ids );
			$existing += $wpdb->get_results( $wpdb->prepare(
				"SELECT p.ID, (p.post_status = 'publish' AND p.post_password = '' {$parent}) AS visible
				FROM {$wpdb->posts} p WHERE p.post_type = %s AND p.post_status <> 'trash' AND p.ID IN ($in)", $params
			), OBJECT_K );
			if ( $wpdb->last_error ) {
				throw new RuntimeException( 'Cannot verify recipe embeds.' );
			}
		}
		$items = array();
		foreach ( $rows as $row ) {
			$item = self::item( $row );
			if ( ! isset( $uses[ $row->ID ] ) ) {
				$items[] = $item + array( 'recipe_ids' => null, 'missing_count' => null );
				continue;
			}
			$visible = array();
			$missing = 0;
			foreach ( $uses[ $row->ID ] as $id ) {
				if ( ! isset( $existing[ $id ] ) ) {
					$missing++;
				} elseif ( $existing[ $id ]->visible ) {
					$visible[] = $id;
				}
			}
			$items[] = $item + array( 'recipe_ids' => $visible, 'missing_count' => $missing );
		}
		return $items;
	}
}
