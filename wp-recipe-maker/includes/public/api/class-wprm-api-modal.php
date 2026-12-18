<?php
/**
 * API for the recipe modal.
 *
 * @link       https://bootstrapped.ventures
 * @since      5.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * API for the recipe modal.
 *
 * @since      5.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Api_Modal {

	/**
	 * Register actions and filters.
	 *
	 * @since    5.0.0
	 */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'api_register_data' ) );
	}

	/**
	 * Register data for the REST API.
	 *
	 * @since    5.0.0
	 */
	public static function api_register_data() {
		if ( function_exists( 'register_rest_field' ) ) { // Prevent issue with Jetpack.
			register_rest_route( 'wp-recipe-maker/v1', '/modal/youtube', array(
				'callback' => array( 'WPRM_YouTube', 'setup' ),
				'methods' => 'POST',
				'permission_callback' => array( __CLASS__, 'api_site_defaults_permissions' ),
			) );
			register_rest_route( 'wp-recipe-maker/v1', '/modal/suggest', array(
				'callback' => array( __CLASS__, 'api_modal_suggest' ),
				'methods' => 'POST',
				'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
			));
		register_rest_route( 'wp-recipe-maker/v1', '/modal/ingredient/parse', array(
			'callback' => array( __CLASS__, 'api_modal_parse_ingredients' ),
			'methods' => 'POST',
			'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
		));
		register_rest_route( 'wp-recipe-maker/v1', '/modal/ingredient-unit/connector', array(
			'callback' => array( __CLASS__, 'api_modal_ingredient_unit_connector' ),
			'methods' => 'POST',
			'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
		));
		register_rest_route( 'wp-recipe-maker/v1', '/modal/categories', array(
			'callback' => array( __CLASS__, 'api_modal_categories' ),
			'methods' => 'POST',
			'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
		));
		register_rest_route( 'wp-recipe-maker/v1', '/modal/recipe-usage', array(
			'callback' => array( __CLASS__, 'api_recipe_usage' ),
			'methods' => 'GET',
			'permission_callback' => array( __CLASS__, 'api_recipe_usage_permissions' ),
			'args' => array(
				'id' => array( 'required' => true, 'type' => 'integer', 'minimum' => 1 ),
				'current_post_id' => array( 'type' => 'integer', 'minimum' => 0, 'default' => 0 ),
			),
		));
		register_rest_route( 'wp-recipe-maker/v1', '/modal/recipe-revisions', array(
			'callback' => array( __CLASS__, 'api_recipe_revisions' ),
			'methods' => 'GET',
			'permission_callback' => array( __CLASS__, 'api_recipe_revision_permissions' ),
			'args' => array(
				'id' => array( 'required' => true, 'type' => 'integer', 'minimum' => 1 ),
				'revision' => array( 'type' => 'integer', 'minimum' => 0, 'default' => 0 ),
				'older' => array( 'type' => 'integer', 'minimum' => 0, 'default' => 0 ),
				'newer' => array( 'type' => 'integer', 'minimum' => 0, 'default' => 0 ),
			),
		) );
		register_rest_route( 'wp-recipe-maker/v1', '/modal/check', array(
			'callback' => array( __CLASS__, 'api_check_recipe' ),
			'methods' => 'POST',
			'permission_callback' => array( __CLASS__, 'api_check_permissions' ),
			'args' => array(
				'recipe' => array( 'required' => true, 'type' => 'object' ),
				'id' => array( 'type' => 'integer', 'minimum' => 0 ),
			),
		));
		register_rest_route( 'wp-recipe-maker/v1', '/modal/site-defaults', array(
			array(
				'callback' => array( __CLASS__, 'api_save_modal_site_defaults' ),
				'methods' => 'POST',
				'permission_callback' => array( __CLASS__, 'api_site_defaults_permissions' ),
				'args' => array( 'defaults' => array( 'required' => true, 'type' => 'object' ) ),
			),
			array(
				'callback' => array( __CLASS__, 'api_clear_modal_site_defaults' ),
				'methods' => 'DELETE',
				'permission_callback' => array( __CLASS__, 'api_site_defaults_permissions' ),
			),
		));
		register_rest_route( 'wp-recipe-maker/v1', '/modal/checks', array(
			array(
				'callback' => array( __CLASS__, 'api_save_modal_checks' ),
				'methods' => 'POST',
				'permission_callback' => array( __CLASS__, 'api_site_defaults_permissions' ),
				'args' => array( 'checks' => array( 'required' => true, 'type' => 'object' ) ),
			),
			array(
				'callback' => array( __CLASS__, 'api_clear_modal_checks' ),
				'methods' => 'DELETE',
				'permission_callback' => array( __CLASS__, 'api_site_defaults_permissions' ),
			),
		));
		register_rest_route( 'wp-recipe-maker/v1', '/modal/snippets', array(
			array(
				'callback' => array( __CLASS__, 'api_get_modal_snippets' ),
				'methods' => 'GET',
				'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
			),
			array(
				'callback' => array( __CLASS__, 'api_save_modal_snippet' ),
				'methods' => 'POST',
				'permission_callback' => array( __CLASS__, 'api_snippet_permissions' ),
				'args' => array(
					'id' => array( 'type' => 'string' ),
					'name' => array( 'required' => true, 'type' => 'string', 'maxLength' => 200 ),
					'content' => array( 'required' => true, 'type' => 'string', 'maxLength' => 200000 ),
				),
			),
			array(
				'callback' => array( __CLASS__, 'api_delete_modal_snippet' ),
				'methods' => 'DELETE',
				'permission_callback' => array( __CLASS__, 'api_snippet_permissions' ),
				'args' => array( 'id' => array( 'required' => true, 'type' => 'string' ) ),
			),
		));
		register_rest_route( 'wp-recipe-maker/v1', '/modal/preferences', array(
			array(
				'callback' => array( __CLASS__, 'api_get_modal_preferences' ),
				'methods' => 'GET',
				'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
			),
			array(
				'callback' => array( __CLASS__, 'api_save_modal_preferences' ),
				'methods' => 'POST',
				'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
			),
		));
		}
	}

	/**
	 * Required permissions for the API.
	 *
	 * @since 5.0.0
	 */
	public static function api_required_permissions() {
		return current_user_can( 'edit_posts' );
	}

	/** Usage is editor context, never a public recipe field. */
	public static function api_recipe_usage_permissions( $request ) {
		$id = intval( $request->get_param( 'id' ) );
		return WPRM_POST_TYPE === get_post_type( $id ) && current_user_can( 'edit_post', $id );
	}

	public static function api_recipe_usage( $request ) {
		return WPRM_Recipe_Usage::get( $request->get_param( 'id' ), $request->get_param( 'current_post_id' ) );
	}

	/** Same access as Manage > Revisions, scoped to the recipe being edited. */
	public static function api_recipe_revision_permissions( $request ) {
		return current_user_can( WPRM_Settings::get( 'features_manage_access' ) ) && self::api_recipe_usage_permissions( $request );
	}

	/**
	 * Load one page of saved snapshots, optionally starting on the page of a Manage row.
	 * WordPress autosaves and unreadable snapshots are not restore points.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Request.
	 */
	public static function api_recipe_revisions( $request ) {
		$id = (int) $request['id'];
		$selected = (int) $request['revision'];
		$size = 12;
		$ids = array_values( wp_get_post_revisions( $id, array(
			'fields' => 'ids',
			'meta_key' => 'wprm_recipe',
			'check_enabled' => false, // Old revisions can still exist after recording is disabled.
		) ) );
		// Page from the edge of the visible list. Only IDs are needed to seek,
		// even when Manage jumps directly to a revision hundreds of saves ago.
		$newer = (int) $request['newer'];
		$older = (int) $request['older'];
		$anchor = $newer ?: $older;
		$position = $anchor && ! $selected ? array_search( $anchor, $ids, true ) : false;
		$previous = null;
		$has_newer = false;
		if ( false !== $position && $newer ) {
			$candidates = array_reverse( array_slice( $ids, 0, $position ) );
			$rows = self::revision_rows( $id, $candidates, $size + 1 );
			if ( count( $rows ) > $size ) {
				array_pop( $rows );
				$has_newer = true;
			}
			$rows = array_reverse( $rows );
			// The first row on the page we just left supplies the last summary.
			$baseline = self::revision_rows( $id, array_slice( $ids, $position ), 1 );
			$previous = $baseline[0]['fields'] ?? null;
		} else {
			$start = false === $position ? 0 : $position + 1;
			$rows = self::revision_rows( $id, array_slice( $ids, $start ), $size + 1 );
			$has_newer = $start > 0;
			// Align a deep Manage jump with the first known page boundary. An
			// unreadable snapshot can shift the window, never hide the target.
			if ( $selected && isset( $rows[ $size ] ) ) {
				$boundary = array_search( $rows[ $size ]['id'], $ids, true );
				$index = array_search( $selected, $ids, true );
				if ( false !== $index && $index >= $boundary ) {
					$start = $index - ( $index - $boundary ) % $size;
					$window = self::revision_rows( $id, array_slice( $ids, $start ), $size + 1 );
					// Keep the newest page and no selection for an invalid target.
					if ( in_array( $selected, array_column( $window, 'id' ), true ) ) {
						$rows = $window;
						$has_newer = true;
					}
				}
			}
			if ( count( $rows ) > $size ) {
				$previous = array_pop( $rows )['fields'];
			}
		}

		// Equipment names belong to the site-wide term. Resolve them in bulk
		// for both sides of the timeline, without changing a typed editor name.
		$equipment_ids = array();
		foreach ( array_merge( array_column( $rows, 'fields' ), array( $previous ) ) as $fields ) {
			foreach ( $fields['equipment'] ?? array() as $item ) {
				if ( is_array( $item ) && isset( $item['id'] ) && is_numeric( $item['id'] ) && $item['id'] > 0 ) {
					$equipment_ids[ (int) $item['id'] ] = true;
				}
			}
		}
		$names = $equipment_ids ? get_terms( array(
			'taxonomy' => 'wprm_equipment',
			'include' => array_keys( $equipment_ids ),
			'hide_empty' => false,
			'fields' => 'id=>name',
		) ) : array();
		$names = is_wp_error( $names ) ? array() : $names;
		if ( $previous ) {
			$previous = self::revision_equipment( $previous, $names );
		}
		foreach ( $rows as $index => $row ) {
			$revision = get_post( $row['id'] );
			$user = get_userdata( $revision->post_author );
			$rows[ $index ]['date'] = get_post_time( __( 'M j, Y', 'wp-recipe-maker' ) . ', ' . get_option( 'time_format' ), false, $revision, true );
			$rows[ $index ]['author'] = $user ? $user->display_name : '';
			$rows[ $index ]['fields'] = self::revision_images( self::revision_equipment( $row['fields'], $names ) );
		}

		return rest_ensure_response( array(
			'rows' => $rows,
			'has_newer' => $has_newer,
			'previous' => $previous,
			'enabled' => wp_revisions_enabled( get_post( $id ) ),
		) );
	}

	/** Read at most one window of usable snapshots, in the supplied direction. */
	private static function revision_rows( $id, $ids, $limit ) {
		$rows = array();
		for ( $offset = 0; $offset < count( $ids ); $offset += $limit ) {
			$chunk = array_slice( $ids, $offset, $limit );
			_prime_post_caches( $chunk, false, true );
			foreach ( $chunk as $revision_id ) {
				$revision = wp_get_post_revision( $revision_id );
				if ( ! $revision || (int) $revision->post_parent !== $id || wp_is_post_autosave( $revision ) ) {
					continue;
				}
				$data = WPRM_Recipe_Revisions::stored_revision_data( $revision_id );
				if ( $data ) {
					$fields = array_diff_key( $data, array_flip( WPRM_Ability_Recipe_Revisions::KEEP_ON_RESTORE ) );
					foreach ( array( 'ingredients_flat', 'equipment', 'instructions_flat', 'custom_fields' ) as $key ) {
						if ( isset( $fields[ $key ] ) ) {
							$fields[ $key ] = self::revision_items( $fields[ $key ], 'custom_fields' === $key );
						}
					}
					$rows[] = array( 'id' => $revision_id, 'fields' => $fields );
					if ( count( $rows ) === $limit ) {
						return $rows;
					}
				}
			}
		}
		return $rows;
	}

	/** Accept object rows in older snapshots. A malformed list must never mean "clear this list". */
	private static function revision_items( $items, $is_map ) {
		if ( $items instanceof stdClass ) {
			$items = (array) $items;
			if ( ! $is_map && ( ! $items || array_values( $items ) !== $items ) ) {
				return null;
			}
		}
		if ( ! is_array( $items ) ) {
			return null;
		}
		foreach ( $items as $index => $item ) {
			if ( $item instanceof stdClass ) {
				$items[ $index ] = (array) $item;
			}
		}
		return $items;
	}

	/** The saver looks up equipment by name, so a stale name can create a duplicate term. */
	private static function revision_equipment( $data, $names ) {
		foreach ( $data['equipment'] ?? array() as $index => $row ) {
			if ( is_array( $row ) && isset( $row['id'] ) && is_numeric( $row['id'] ) && isset( $names[ $row['id'] ] ) ) {
				$data['equipment'][ $index ]['name'] = $names[ $row['id'] ];
			}
		}
		return $data;
	}

	/** Resolve attachments on this site, even when revisions predate a move or a CDN change. */
	private static function revision_images( $data ) {
		$size = array( 150, 999 );
		foreach ( array( 'image', 'pin_image' ) as $image ) {
			if ( ! empty( $data[ $image . '_id' ] ) ) {
				$data[ $image . '_url' ] = wp_get_attachment_image_url( $data[ $image . '_id' ], $size ) ?: '';
			}
		}
		if ( ! empty( $data['video_id'] ) ) {
			$thumb = get_post_thumbnail_id( $data['video_id'] );
			$data['video_thumb_url'] = $thumb ? ( wp_get_attachment_image_url( $thumb, 'thumbnail' ) ?: '' ) : '';
			$data['video_url'] = wp_get_attachment_url( $data['video_id'] ) ?: '';
		}
		foreach ( $data['instructions_flat'] ?? array() as $index => $step ) {
			if ( is_array( $step ) && ! empty( $step['image'] ) ) {
				$data['instructions_flat'][ $index ]['image_url'] = wp_get_attachment_image_url( $step['image'], $size ) ?: '';
			}
		}
		foreach ( $data['custom_fields'] ?? array() as $key => $field ) {
			if ( is_array( $field ) && ! empty( $field['id'] ) && isset( $field['url'] ) ) {
				$data['custom_fields'][ $key ]['url'] = wp_get_attachment_image_url( $field['id'], 'full' ) ?: '';
			}
		}
		return $data;
	}

	/** Shared snippets are readable by recipe editors; only owners/admins may change one. */
	public static function api_snippet_permissions( $request ) {
		if ( ! self::api_required_permissions() ) { return false; }
		$id = $request->get_param( 'id' );
		if ( ! $id && 'DELETE' !== $request->get_method() ) { return true; }
		foreach ( (array) get_option( 'wprm_modal_snippets', array() ) as $snippet ) {
			if ( isset( $snippet['id'] ) && $id === $snippet['id'] ) {
				return current_user_can( 'manage_options' ) || get_current_user_id() === (int) $snippet['author'];
			}
		}
		return new WP_Error( 'wprm_snippet_missing', __( 'This snippet no longer exists.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
	}

	/** Return permission hints per user, never persist them in the option. */
	public static function api_get_modal_snippets() {
		$snippets = array_values( (array) get_option( 'wprm_modal_snippets', array() ) );
		foreach ( $snippets as &$snippet ) {
			$snippet['can_edit'] = current_user_can( 'manage_options' ) || get_current_user_id() === (int) $snippet['author'];
		}
		return array( 'snippets' => $snippets );
	}

	/** Convert references to their readable fallback before applying the Notes sanitizer. */
	public static function sanitize_snippet_content( $content ) {
		$content = preg_replace_callback( '/<wprm-code>(.*?)<\/wprm-code>/is', function( $match ) {
			return esc_html( self::sanitize_snippet_content( html_entity_decode( $match[1], ENT_QUOTES, 'UTF-8' ) ) );
		}, $content );
		// Notes may already contain shortcodes rather than the rich editor's custom elements.
		$content = preg_replace_callback( '/\[wprm-(?:ingredient|equipment|step|instruction)(?:-reference)?\b([^\]]*)\]/i', function( $match ) {
			$atts = shortcode_parse_atts( $match[1] );
			return esc_html( html_entity_decode( isset( $atts['text'] ) ? $atts['text'] : '', ENT_QUOTES, 'UTF-8' ) );
		}, $content );
		$content = preg_replace( '/<\/?wprm-(?:ingredient|equipment|step|instruction)(?:-reference)?\b[^>]*>/i', '', $content );
		$content = preg_replace( '/\[\/?adjustable\b[^\]]*\]/i', '', $content );
		$content = preg_replace( '/\[wprm-pan-size\b[^\]]*\]/i', 'pan size', $content );
		return WPRM_Recipe_Sanitizer::sanitize_notes( $content );
	}

	public static function api_save_modal_snippet( $request ) {
		return self::mutate_modal_snippets( $request, false );
	}

	public static function api_delete_modal_snippet( $request ) {
		return self::mutate_modal_snippets( $request, true );
	}

	/** Serialize read/modify/write so two authors cannot silently replace each other's work. */
	private static function mutate_modal_snippets( $request, $delete ) {
		$lock = 'wprm_modal_snippets_lock';
		$lease = get_option( $lock, '' );
		if ( $lease && (int) $lease < time() - 30 ) {
			// Recover an interrupted writer without deleting a newer writer's lease.
			global $wpdb;
			$wpdb->query( $wpdb->prepare( "DELETE FROM $wpdb->options WHERE option_name = %s AND option_value = %s", $lock, $lease ) );
			wp_cache_delete( $lock, 'options' );
		}
		$lease = time() . ':' . wp_generate_uuid4();
		if ( ! add_option( $lock, $lease, '', false ) ) {
			return new WP_Error( 'wprm_snippets_busy', __( 'Snippets are being updated. Please try again.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
		}
		try {
			// Recheck ownership under the lock, including when an item was deleted meanwhile.
			$permission = self::api_snippet_permissions( $request );
			if ( true !== $permission ) { return is_wp_error( $permission ) ? $permission : new WP_Error( 'wprm_snippet_forbidden', __( 'You cannot change this snippet.', 'wp-recipe-maker' ), array( 'status' => 403 ) ); }
			$snippets = (array) get_option( 'wprm_modal_snippets', array() );
			$id = $request->get_param( 'id' );
			$index = null;
			foreach ( $snippets as $key => $snippet ) {
				if ( $id === $snippet['id'] ) { $index = $key; break; }
			}
			if ( $delete ) {
				unset( $snippets[ $index ] );
			} else {
				$name = sanitize_text_field( $request->get_param( 'name' ) );
				$content = self::sanitize_snippet_content( $request->get_param( 'content' ) );
				if ( ! trim( $name ) || ! trim( wp_strip_all_tags( $content ) ) ) {
					return new WP_Error( 'wprm_snippet_empty', __( 'Enter a name and content for the snippet.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
				}
				$saved = array(
					'id' => $id ? $id : wp_generate_uuid4(),
					'name' => $name,
					'content' => $content,
					'author' => null === $index ? get_current_user_id() : $snippets[ $index ]['author'],
					'modified' => time(),
				);
				if ( null === $index ) { $snippets[] = $saved; } else { $snippets[ $index ] = $saved; }
			}
			update_option( 'wprm_modal_snippets', array_values( $snippets ), false );
			return self::api_get_modal_snippets();
		} finally {
			global $wpdb;
			$wpdb->query( $wpdb->prepare( "DELETE FROM $wpdb->options WHERE option_name = %s AND option_value = %s", $lock, $lease ) );
			wp_cache_delete( $lock, 'options' );
		}
	}

	/** Check both supported recipe identifiers before accepting editor data. */
	public static function api_check_permissions( $request ) {
		if ( ! current_user_can( 'edit_posts' ) ) { return false; }
		$recipe = $request->get_param( 'recipe' );
		$ids = array( $request->get_param( 'id' ), is_array( $recipe ) && isset( $recipe['id'] ) ? $recipe['id'] : 0 );
		foreach ( $ids as $id ) {
			if ( $id && ( ! is_scalar( $id ) || ! ctype_digit( (string) $id ) || ! current_user_can( 'edit_post', intval( $id ) ) ) ) { return false; }
		}
		return true;
	}

	/** Non-writing checks of the submitted recipe; no saved fields are merged in. */
	public static function api_check_recipe( $request ) {
		return WPRM_Seo_Checker::check_recipe( WPRM_Recipe_Shell::for_editor_checks( $request->get_param( 'recipe' ) ), array( 'context' => 'editor' ) );
	}

	/** @return bool Only site administrators can change site-wide defaults. */
	public static function api_site_defaults_permissions() {
		return current_user_can( 'manage_options' );
	}

	/** @param WP_REST_Request $request Current request. @return array|WP_Error */
	public static function api_save_modal_site_defaults( $request ) {
		return WPRM_Modal_Site_Defaults::save( $request->get_param( 'defaults' ) );
	}

	/** @return array|WP_Error Defaults after removing the site-wide override. */
	public static function api_clear_modal_site_defaults() {
		return WPRM_Modal_Site_Defaults::clear();
	}

	/** @param WP_REST_Request $request Current request. @return array|WP_Error What this site checks. */
	public static function api_save_modal_checks( $request ) {
		return WPRM_Modal_Checks::save( $request->get_param( 'checks' ) );
	}

	/** @return array|WP_Error The defaults, after removing the site's choices. */
	public static function api_clear_modal_checks() {
		return WPRM_Modal_Checks::clear();
	}

	/**
	 * Get the terms for a suggestions query, optionally only those that start with the search.
	 *
	 * @since 20.0.0
	 * @param array  $args        WP_Term_Query arguments, searching the name or one meta value.
	 * @param string $starts_with Text the name, or the meta value searched, has to start with.
	 */
	private static function get_suggestion_terms( $args, $starts_with = '' ) {
		$filter = false;

		if ( '' !== $starts_with ) {
			$filter = function( $clauses ) use ( $args, $starts_with ) {
				global $wpdb;

				// A query with one meta clause joins the meta table under its own name.
				$column = isset( $args['meta_query'] ) ? $wpdb->termmeta . '.meta_value' : 't.name';

				if ( 't.name' === $column || false !== strpos( $clauses['join'], $wpdb->termmeta ) ) {
					$clauses['where'] .= $wpdb->prepare( " AND {$column} LIKE %s", $wpdb->esc_like( $starts_with ) . '%' ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
				}

				return $clauses;
			};
			add_filter( 'terms_clauses', $filter );
		}

		$query = new WP_Term_Query( $args );
		$terms = $query->get_terms();

		if ( $filter ) {
			remove_filter( 'terms_clauses', $filter );
		}

		return $terms;
	}

	/**
	 * Handle suggest call to the REST API.
	 *
	 * @since 5.0.0
	 * @param WP_REST_Request $request Current request.
	 */
	public static function api_modal_suggest( $request ) {
		// Parameters.
		$params = $request->get_params();

		$type = isset( $params['type'] ) ? $params['type'] : 'ingredient';
		$search = isset( $params['search'] ) ? $params['search'] : '';
		$search = trim( strip_tags( $search ) );

		// ' is stored differently in the database. Make sure picks up.
		$search = str_replace( '&#39;', '&#039;', $search );

		// Get taxonomy.
		switch ( $type ) {
			case 'ingredient-unit':
				$taxonomy = 'wprm_ingredient_unit';
				break;
			case 'equipment':
				$taxonomy = 'wprm_equipment';
				break;
			default:
				$taxonomy = 'wprm_ingredient';
				break;
		}

		$language = ! empty( $params['language'] ) ? sanitize_key( $params['language'] ) : '';

		// Names can be asked for by how they start instead of what is in them: one letter is
		// in most names, but starts few. The editor does that for units and for one letter.
		$starts_with = '' !== $search && isset( $params['match'] ) && 'start' === $params['match'];

		// Regular search.
		$args = array(
			'taxonomy' => $taxonomy,
			'lang' => 'wprm_ingredient' === $taxonomy && $language ? $language : null,
			'hide_empty' => false,
			'number' => 10,
			'offset' => 0,
			'count' => true,
			'orderby' => 'count',
			'order' => 'DESC',
			'search' => $search,
		);

		$terms = self::get_suggestion_terms( $args, $starts_with ? $search : '' );
		$suggestions = array();

		// Search plural for ingredients and ingredient units.
		if ( 'wprm_ingredient' === $taxonomy || 'wprm_ingredient_unit' === $taxonomy ) {
			$plural_key = $taxonomy . '_plural';

			$args = array(
				'taxonomy' => $taxonomy,
				'lang' => 'wprm_ingredient' === $taxonomy && $language ? $language : null,
				'hide_empty' => false,
				'number' => 10,
				'offset' => 0,
				'count' => true,
				'orderby' => 'count',
				'order' => 'DESC',
				'meta_query' => array(
					array(
						'key' => $plural_key,
						'compare' => 'LIKE',
						'value' => $search,
					),
				),
			);

			$plural_terms = self::get_suggestion_terms( $args, $starts_with ? $search : '' );

			if ( $plural_terms && is_array( $plural_terms ) ) {
				foreach ( $plural_terms as $plural_term ) {
					$plural = get_term_meta( $plural_term->term_id, $plural_key, true );

					if ( $plural ) {
						$suggestions[ 'wprm_ingredient' === $taxonomy ? $plural_term->term_id . ':' . $plural : $plural ] = array(
							'id' => (int) $plural_term->term_id,
							'name' => $plural,
							'count' => $plural_term->count,
						);
					}
				}
			}

			if ( 'wprm_ingredient' === $taxonomy ) {
				$alias_keys = array(
					'wprm_ingredient_unit_system_1_singular',
					'wprm_ingredient_unit_system_1_plural',
					'wprm_ingredient_unit_system_2_singular',
					'wprm_ingredient_unit_system_2_plural',
				);

				foreach ( $alias_keys as $alias_key ) {
					$args = array(
						'taxonomy' => $taxonomy,
						'lang' => 'wprm_ingredient' === $taxonomy && $language ? $language : null,
						'hide_empty' => false,
						'number' => 10,
						'offset' => 0,
						'count' => true,
						'orderby' => 'count',
						'order' => 'DESC',
						'meta_query' => array(
							array(
								'key' => $alias_key,
								'compare' => 'LIKE',
								'value' => $search,
							),
						),
					);

					$alias_terms = self::get_suggestion_terms( $args, $starts_with ? $search : '' );

					if ( $alias_terms && is_array( $alias_terms ) ) {
						foreach ( $alias_terms as $alias_term ) {
							$alias = get_term_meta( $alias_term->term_id, $alias_key, true );

							if ( $alias && ! array_key_exists( $alias_term->term_id . ':' . $alias, $suggestions ) ) {
								$suggestions[ $alias_term->term_id . ':' . $alias ] = array(
									'id' => (int) $alias_term->term_id,
									'name' => $alias,
									'count' => $alias_term->count,
								);
							}
						}
					}
				}
			}
		}

		// Get suggestions from terms.
		if ( $terms && is_array( $terms ) ) {
			foreach ( $terms as $term ) {
				$key = 'wprm_ingredient' === $taxonomy ? $term->term_id . ':' . $term->name : $term->name;
				if ( ! array_key_exists( $key, $suggestions ) ) {
					$suggestions[ $key ] = array(
						'id' => (int) $term->term_id,
						'name' => $term->name,
						'count' => $term->count,
					);
				}
			}
		}

		$suggestions = array_values( $suggestions);

		// Include both forms of a unit that has a plural, so the one for an amount can be offered.
		if ( 'wprm_ingredient_unit' === $taxonomy ) {
			foreach ( $suggestions as &$suggestion ) {
				$term = get_term( $suggestion['id'], 'wprm_ingredient_unit' );
				$plural = get_term_meta( $suggestion['id'], 'wprm_ingredient_unit_plural', true );

				if ( $term && ! is_wp_error( $term ) && $term->name && $plural ) {
					$suggestion['name_singular'] = $term->name;
					$suggestion['name_plural'] = $plural;
				}
			}
			unset( $suggestion );
		}

		// Include configured ingredient name forms so a newly selected suggestion
		// can be singularized in editor previews before the recipe is first saved.
		if ( 'wprm_ingredient' === $taxonomy ) {
			foreach ( $suggestions as &$suggestion ) {
				$term_id = isset( $suggestion['id'] ) ? intval( $suggestion['id'] ) : 0;
				$selected_name = isset( $suggestion['name'] ) ? $suggestion['name'] : '';
				$name_forms = array();

				if ( $term_id ) {
					$term = get_term( $term_id, 'wprm_ingredient' );
					$plural = get_term_meta( $term_id, 'wprm_ingredient_plural', true );

					if ( $term && ! is_wp_error( $term ) && $term->name && $plural ) {
						$name_forms[] = array(
							'singular' => $term->name,
							'plural' => $plural,
						);
					}

					foreach ( array( 1, 2 ) as $system ) {
						$singular = get_term_meta( $term_id, 'wprm_ingredient_unit_system_' . $system . '_singular', true );
						$plural = get_term_meta( $term_id, 'wprm_ingredient_unit_system_' . $system . '_plural', true );

						if ( $singular && $plural ) {
							$name_forms[] = array(
								'singular' => $singular,
								'plural' => $plural,
							);
						}
					}
				}

				foreach ( $name_forms as $name_form ) {
					if ( 0 === strcasecmp( $selected_name, $name_form['singular'] ) || 0 === strcasecmp( $selected_name, $name_form['plural'] ) ) {
						$suggestion['name_singular'] = $name_form['singular'];
						$suggestion['name_plural'] = $name_form['plural'];
						break;
					}
				}
			}
			unset( $suggestion );
		}

		// Reorder based on count.
		usort( $suggestions, function($a, $b) {
			if ( $a['count'] == $b['count'] ) {
				return 0;
			}
			return $a['count'] > $b['count'] ? -1 : 1;
		} );

		if ( 'wprm_ingredient' === $taxonomy ) {
			foreach ( $suggestions as &$suggestion ) {
				$suggestion['selection_token'] = wp_create_nonce( 'wprm_ingredient_selection_' . $suggestion['id'] );
			}
			unset( $suggestion );
		}

		$data = array(
			'suggestions' => array_slice( $suggestions, 0, 10 ),
		);

		return rest_ensure_response( $data );
	}

	/**
	 * Get the recipe modal preferences of the current user.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Current request.
	 */
	public static function api_get_modal_preferences( $request ) {
		return rest_ensure_response( WPRM_Modal_Preferences::get( get_current_user_id() ) );
	}

	/**
	 * Replace the recipe modal preferences of the current user.
	 *
	 * @since 20.0.0
	 * @param WP_REST_Request $request Current request.
	 */
	public static function api_save_modal_preferences( $request ) {
		$params = $request->get_params();
		$preferences = isset( $params['preferences'] ) && is_array( $params['preferences'] ) ? $params['preferences'] : array();

		$saved = WPRM_Modal_Preferences::save( get_current_user_id(), $preferences );

		if ( false === $saved ) {
			return new WP_Error( 'wprm_modal_preferences_no_user', __( 'Preferences can only be saved for a logged in user.', 'wp-recipe-maker' ), array( 'status' => 403 ) );
		}

		return rest_ensure_response( $saved );
	}

	/**
	 * Handle parse ingredients call to the REST API.
	 *
	 * @since 5.0.0
	 * @param WP_REST_Request $request Current request.
	 */
	public static function api_modal_parse_ingredients( $request ) {
		// Parameters.
		$params = $request->get_params();

		$ingredients = isset( $params['ingredients'] ) ? $params['ingredients'] : '';
		$parsed = array();

		foreach ( $ingredients as $index => $ingredient ) {
			$parsed[ $index ] = WPRM_Recipe_Parser::parse_ingredient( $ingredient );
		}

		$data = array(
			'parsed' => $parsed,
		);

		return rest_ensure_response( $data );
	}

	/**
	 * Handle ingredient unit connector call to the REST API.
	 *
	 * @since 10.3.0
	 * @param WP_REST_Request $request Current request.
	 */
	public static function api_modal_ingredient_unit_connector( $request ) {
		// Parameters.
		$params = $request->get_params();

		$unit = isset( $params['unit'] ) ? sanitize_text_field( wp_strip_all_tags( $params['unit'] ) ) : '';
		$create = isset( $params['create'] ) ? rest_sanitize_boolean( $params['create'] ) : false;

		if ( ! $unit ) {
			return rest_ensure_response( array(
				'term_id' => 0,
				'found' => false,
			) );
		}

		$term_id = $create ? WPRM_Recipe_Sanitizer::get_ingredient_unit_id( $unit ) : self::get_existing_ingredient_unit_id( $unit );

		if ( ! $term_id ) {
			return rest_ensure_response( array(
				'term_id' => 0,
				'found' => false,
			) );
		}

		$term = get_term( $term_id, 'wprm_ingredient_unit' );

		if ( ! $term || is_wp_error( $term ) ) {
			return rest_ensure_response( array(
				'term_id' => 0,
				'found' => false,
			) );
		}

		$connector_data = WPRM_Ingredient_Display::get_unit_connector_data( $term_id );
		$plural = get_term_meta( $term_id, 'wprm_ingredient_unit_plural', true );
		$singular = $term->name;

		return rest_ensure_response( array(
			'term_id' => intval( $term_id ),
			'found' => true,
			'name' => $term->name,
			'singular' => $singular,
			'plural' => $plural,
			'connector' => $connector_data['connector'],
			'connector_spacing' => $connector_data['connector_spacing'],
			'connector_pluralizes_ingredient' => $connector_data['connector_pluralizes_ingredient'],
		) );
	}

	/**
	 * Get existing ingredient unit ID by unit text.
	 *
	 * @since 10.3.0
	 * @param string $unit Unit text.
	 */
	private static function get_existing_ingredient_unit_id( $unit ) {
		$unit = WPRM_Recipe_Sanitizer::sanitize_html( $unit );

		if ( ! $unit ) {
			return 0;
		}

		$args = array(
			'hide_empty' => false,
			'meta_query' => array(
				array(
					'key' => 'wprm_ingredient_unit_plural',
					'value' => $unit,
					'compare' => '=',
				),
			),
			'taxonomy' => 'wprm_ingredient_unit',
			'fields' => 'ids',
			'number' => 1,
		);
		$terms = get_terms( $args );

		if ( ! is_wp_error( $terms ) && isset( $terms[0] ) && $terms[0] ) {
			return intval( $terms[0] );
		}

		$term = term_exists( $unit, 'wprm_ingredient_unit' ); // @codingStandardsIgnoreLine

		if ( is_array( $term ) && isset( $term['term_id'] ) ) {
			return intval( $term['term_id'] );
		}

		return is_numeric( $term ) ? intval( $term ) : 0;
	}

	/** Add editor-only language details without modifying the cached term objects. */
	public static function category_editor_terms( $terms ) {
		return array_map( function( $term ) {
			$data = (array) $term;
			if ( function_exists( 'pll_get_term_language' ) ) {
				$data['language'] = pll_get_term_language( $term->term_id, 'slug' );
			}
			return $data;
		}, array_values( (array) $terms ) );
	}

	/**
	 * Handle categories call to the REST API.
	 *
	 * @since 8.10.0
	 * @param WP_REST_Request $request Current request.
	 */
	public static function api_modal_categories( $request ) {
		// Parameters.
		$params = $request->get_params();

		$taxonomy_key = isset( $params['taxonomy'] ) ? sanitize_text_field( $params['taxonomy'] ) : '';
		$search = isset( $params['search'] ) ? sanitize_text_field( $params['search'] ) : '';

		// Limit search string length to prevent abuse.
		if ( strlen( $search ) > 100 ) {
			$search = substr( $search, 0, 100 );
		}
		$term_ids = isset( $params['term_ids'] ) && is_array( $params['term_ids'] ) ? array_map( 'absint', $params['term_ids'] ) : array();

		if ( ! $taxonomy_key ) {
			return new WP_Error( 'missing_taxonomy', __( 'Taxonomy parameter is required.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}

		// Get full taxonomy name.
		$taxonomy = 'wprm_' . $taxonomy_key;
		$wprm_taxonomies = WPRM_Taxonomies::get_taxonomies();

		if ( ! isset( $wprm_taxonomies[ $taxonomy ] ) ) {
			return new WP_Error( 'invalid_taxonomy', __( 'Invalid taxonomy.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}

		// Limit term_ids array size to prevent DoS attacks or performance issues.
		// 100 is a reasonable limit for selected terms when editing a recipe.
		if ( count( $term_ids ) > 100 ) {
			$term_ids = array_slice( $term_ids, 0, 100 );
		}

		// Remove any zero or invalid IDs after sanitization.
		$term_ids = array_filter( $term_ids, function( $id ) {
			return $id > 0;
		} );

		$terms = array();

		// If specific term IDs are requested (for selected values), fetch those first.
		if ( ! empty( $term_ids ) ) {
			$args = array(
				'taxonomy' => $taxonomy,
				'lang' => '',
				'include' => $term_ids,
				'hide_empty' => false,
				'count' => true,
			);

			$query = new WP_Term_Query( $args );
			$fetched_terms = $query->get_terms();

			if ( $fetched_terms && is_array( $fetched_terms ) ) {
				foreach ( $fetched_terms as $term ) {
					$terms[ $term->term_id ] = $term;
				}
			}
		}

		// If search is provided, fetch matching terms.
		if ( $search ) {
			$args = array(
				'taxonomy' => $taxonomy,
				'lang' => '',
				'hide_empty' => false,
				'number' => 50, // Limit results to prevent large queries.
				'count' => true,
				'search' => $search,
				'orderby' => 'name',
				'order' => 'ASC',
			);

			$query = new WP_Term_Query( $args );
			$search_terms = $query->get_terms();

			if ( $search_terms && is_array( $search_terms ) ) {
				foreach ( $search_terms as $term ) {
					// Don't duplicate if already fetched.
					if ( ! isset( $terms[ $term->term_id ] ) ) {
						$terms[ $term->term_id ] = $term;
					}
				}
			}
		}

		// Convert to array format expected by frontend.
		$terms_array = self::category_editor_terms( $terms );

		$data = array(
			'terms' => $terms_array,
		);

		return rest_ensure_response( $data );
	}
}

WPRM_Api_Modal::init();
