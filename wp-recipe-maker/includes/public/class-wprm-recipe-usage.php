<?php
/** Detected recipe embeds for the editor, independent of parent-post synchronization. */
class WPRM_Recipe_Usage {
	/**
	 * Read saved content only: never render builders, run Health Check or change recipe data.
	 * The bounded scan is deliberately a list of detected uses, not a complete dependency index.
	 * Cache IDs only; post details and permissions are evaluated afresh for each request.
	 */
	public static function get( $recipe_id, $current_post_id = 0 ) {
		global $wpdb;
		$recipe_id = intval( $recipe_id );
		$types = array_unique( array_merge( get_post_types( array( 'public' => true ) ), get_post_types( array( 'show_ui' => true ) ) ) );
		$types = array_values( array_diff( $types, array( WPRM_POST_TYPE, 'attachment', 'revision', 'wp_block', 'wp_template', 'wp_template_part', 'nav_menu_item' ) ) );
		$statuses = array( 'publish', 'future', 'draft', 'pending', 'private' );
		$key = 'v1:' . get_current_user_id() . ':' . $recipe_id . ':' . md5( wp_cache_get_last_changed( 'posts' ) . wp_json_encode( $types ) );
		$found = wp_cache_get( $key, 'wprm_recipe_usage' );
		if ( false === $found ) {
			$found = array( 'ids' => array(), 'limited' => false );
			if ( $types ) {
				// SQL narrows candidates; the parser confirms exact IDs. Prefer direct ID matches
				// so many unrelated synced patterns cannot crowd out ordinary recipe embeds.
				$type_sql = implode( ',', array_fill( 0, count( $types ), '%s' ) );
				$status_sql = implode( ',', array_fill( 0, count( $statuses ), '%s' ) );
				$args = array_merge( $types, $statuses, array( '%' . $wpdb->esc_like( (string) $recipe_id ) . '%', '%wprm%', '%wp-recipe-maker%', '%wp:core/block%', '%' . $wpdb->esc_like( (string) $recipe_id ) . '%' ) );
				$rows = $wpdb->get_results( $wpdb->prepare(
					"SELECT ID, post_content FROM {$wpdb->posts} WHERE post_type IN ($type_sql) AND post_status IN ($status_sql) AND ((post_content LIKE %s AND (post_content LIKE %s OR post_content LIKE %s)) OR post_content LIKE %s) ORDER BY (post_content LIKE %s) DESC, ID DESC LIMIT 201",
					$args
				) );
				$found['limited'] = count( $rows ) > 200;
				foreach ( array_slice( $rows, 0, 200 ) as $row ) {
					$ids = WPRM_Recipe_Manager::get_recipe_ids_from_content( $row->post_content, true );
					if ( in_array( $recipe_id, array_map( 'intval', $ids ), true ) ) { $found['ids'][] = intval( $row->ID ); }
				}
			}
			wp_cache_set( $key, $found, 'wprm_recipe_usage', 60 );
		}

		$ids = $found['ids'];
		$current = $current_post_id ? get_post( $current_post_id ) : null;
		// The calling embed knows it is present in the editor before the post is saved.
		$current_allowed = $current && in_array( $current->post_type, $types, true )
			&& in_array( $current->post_status, array_merge( $statuses, array( 'auto-draft' ) ), true )
			&& current_user_can( 'edit_post', $current->ID );
		$unsaved = $current_allowed && ! in_array( intval( $current->ID ), $ids, true );
		if ( $current_allowed ) { $ids[] = intval( $current->ID ); }
		$ids = array_values( array_unique( $ids ) );
		$posts = array();
		$count = 0;
		foreach ( $ids as $id ) {
			$post = get_post( $id );
			if ( ! $post || ( ! in_array( $post->post_status, $statuses, true ) && ! ( $current_allowed && $id === intval( $current->ID ) ) ) ) { continue; }
			$count++;
			// Do not reveal private/draft titles, IDs or URLs to other authors.
			if ( ! current_user_can( 'edit_post', $id ) && ( 'publish' !== $post->post_status || $post->post_password || ! current_user_can( 'read_post', $id ) ) ) { continue; }
			$status = get_post_status_object( $post->post_status );
			$posts[] = array(
				'id' => $id,
				'title' => wp_specialchars_decode( get_the_title( $post ), ENT_QUOTES ),
				'status' => $status ? $status->label : $post->post_status,
				'url' => esc_url_raw( current_user_can( 'edit_post', $id ) ? get_edit_post_link( $id, 'raw' ) : get_permalink( $id ) ),
				'current' => $current_allowed && $id === intval( $current->ID ),
				'unsaved' => $unsaved && $id === intval( $current->ID ),
			);
		}
		return array( 'count' => $count, 'posts' => $posts, 'has_hidden' => count( $posts ) < $count, 'limited' => $found['limited'] );
	}
}
