<?php
/**
 * Local recipe checks for Manage and Home. Only the small sets of missing
 * fields and detected embeds are indexed. Publication and access are live.
 *
 * @since 20.0.0
 * @package WP_Recipe_Maker
 */
class WPRM_Recipe_Checks {
	const EVENT = 'wprm_check_archive';
	const STATE = 'wprm_check_archive_state';
	const INDEX = '_wprm_recipe_checks';
	const USES = '_wprm_recipe_embeds';
	const BATCH = 40;
	const HOME_LIMIT = 50;

	/** Featured image changes can arrive after save_post in the block editor. */
	private static $photos = array();

	public static function init() {
		add_action( 'wprm_recipe_checked', array( __CLASS__, 'index_recipe' ), 10, 2 );
		add_action( 'save_post', array( __CLASS__, 'index_post' ), 100, 2 );
		foreach ( array( 'added_post_meta', 'updated_post_meta', 'deleted_post_meta' ) as $hook ) {
			add_action( $hook, array( __CLASS__, 'photo_changed' ), 10, 3 );
		}
		add_action( 'admin_init', array( __CLASS__, 'schedule' ) );
		add_action( self::EVENT, array( __CLASS__, 'advance' ) );
		add_action( 'rest_api_init', array( __CLASS__, 'routes' ) );
	}

	public static function routes() {
		register_rest_route( 'wp-recipe-maker/v1', '/manage/recipe-checks', array(
			'methods' => 'POST',
			'permission_callback' => array( 'WPRM_Api_Manage_Recipes', 'api_required_permissions' ),
			'callback' => array( __CLASS__, 'handle' ),
		) );
	}

	public static function deactivate() {
		wp_clear_scheduled_hook( self::EVENT );
	}

	public static function post_types() {
		return array_diff( (array) apply_filters( 'wprm_health_check_post_types', array( 'post', 'page', WPRM_POST_TYPE ) ), array( WPRM_POST_TYPE ) );
	}

	public static function photo_changed( $meta_id, $post_id, $key ) {
		if ( '_thumbnail_id' !== $key ) {
			return;
		}
		if ( WPRM_POST_TYPE === get_post_type( $post_id ) ) {
			$ids = array( $post_id );
		} elseif ( WPRM_Settings::get( 'recipe_image_use_featured' ) ) {
			$ids = array_filter( explode( ',', get_post_meta( $post_id, self::USES, true ) ), function( $id ) use ( $post_id ) {
				return $id && (int) $post_id === (int) get_post_meta( $id, 'wprm_parent_post_id', true );
			} );
		} else {
			return;
		}
		foreach ( array_filter( array_map( 'intval', $ids ) ) as $id ) {
			self::$photos[ $id ] = true;
		}
		if ( self::$photos ) {
			add_action( 'shutdown', array( __CLASS__, 'refresh_photos' ) );
		}
	}

	public static function refresh_photos() {
		// A normal WPRM save has already checked its recipe and removed it from this list.
		WPRM_Seo_Checker::update_seo_for_recipes( array_keys( self::$photos ) );
	}

	/** Read saved blocks and shortcodes only. Never render page builders in a background job. */
	public static function index_post( $id, $post ) {
		if ( ! in_array( $post->post_type, self::post_types(), true ) || 'publish' !== $post->post_status ) {
			return;
		}
		$ids = array_unique( array_map( 'intval', WPRM_Recipe_Manager::get_recipe_ids_from_content( $post->post_content, true ) ) );
		$value = implode( ',', $ids );
		if ( get_post_meta( $id, self::USES, true ) === $value ) {
			return true;
		}
		return $ids ? (bool) update_post_meta( $id, self::USES, $value ) : delete_post_meta( $id, self::USES );
	}

	/** The same field ids as the editor. Keep optional choices separate from SEO metadata. */
	public static function index_recipe( $recipe, $seo ) {
		unset( self::$photos[ $recipe->id() ] );
		$type = $recipe->type();
		$missing = array_intersect( array_column( $seo['issues'], 'id' ), array(
			'name', 'image', 'image_size', 'ingredients', 'instructions', 'summary', 'times',
			'servings', 'course', 'cuisine', 'keyword', 'calories', 'cost', 'equipment',
		) );

		if ( 'food' === $type || 'howto' === $type ) {
			// A step with an image or a video may intentionally have no text.
			foreach ( $recipe->instructions_without_groups() as $step ) {
				if ( empty( $step['image'] ) && empty( $step['video'] ) && '' === trim( wp_strip_all_tags( $step['text'] ?? '' ) ) ) {
					$missing[] = 'empty_step';
					break;
				}
			}
			if ( ! $recipe->equipment() ) {
				$missing[] = 'equipment';
			}
			if ( ! trim( wp_strip_all_tags( $recipe->notes() ) ) ) {
				$missing[] = 'notes';
			}
			if ( 'food' === $type && is_numeric( $recipe->image_id() ) && $recipe->image_id() ) {
				$meta = wp_get_attachment_metadata( $recipe->image_id() );
				if ( isset( $meta['sizes'] ) && is_array( $meta['sizes'] ) && array_diff( array( 'wprm-metadata-1_1', 'wprm-metadata-4_3', 'wprm-metadata-16_9' ), array_keys( $meta['sizes'] ) ) ) {
					$missing[] = 'crops';
				}
			}
		}

		$ids = array();
		$aside = $recipe->checks_set_aside();
		foreach ( array_unique( $missing ) as $id ) {
			if ( ! in_array( self::field( $id ), $aside, true ) ) {
				$ids[] = $id;
			}
		}
		$value = $type . '|' . implode( ',', $ids );
		return update_post_meta( $recipe->id(), self::INDEX, $value ) || get_post_meta( $recipe->id(), self::INDEX, true ) === $value;
	}

	private static function field( $id ) {
		if ( in_array( $id, array( 'course', 'cuisine', 'keyword' ), true ) ) {
			return 'category:' . $id;
		}
		if ( in_array( $id, array( 'image_size', 'crops' ), true ) ) {
			return 'image';
		}
		return 'empty_step' === $id ? 'instructions' : $id;
	}

	/** Keep the initial pass, settings changes and weekly reconciliation off page loads. */
	private static function signature() {
		return md5( '1|' . WPRM_Seo_Checker::signature() . '|' . implode( ',', self::post_types() ) );
	}

	/** Used by Manage and Kitchen to distinguish a complete pass from partial or stale data. */
	public static function scan_due( $state ) {
		return empty( $state['finished'] ) || $state['finished'] < time() - WEEK_IN_SECONDS || self::signature() !== ( $state['signature'] ?? '' );
	}

	public static function schedule() {
		if ( wp_doing_ajax() || ! current_user_can( WPRM_Settings::get( 'features_manage_access' ) ) ) {
			return;
		}
		$state = get_option( self::STATE, array() );
		$next = wp_next_scheduled( self::EVENT );
		if ( ! $next || ( $next > time() + 120 && self::signature() !== ( $state['signature'] ?? '' ) ) ) {
			wp_schedule_single_event( time() + 30, self::EVENT );
		}
	}

	/**
	 * Scan recipes first, then their posts. The UI can also advance the same cursor
	 * when WP-Cron is slow. The manual diagnostics tool has its own independent run.
	 */
	public static function advance( $force = false ) {
		global $wpdb;
		$lock = self::STATE . '_lock';
		$held = get_option( $lock );
		if ( $held && (int) $held < time() - 300 ) {
			delete_option( $lock );
		}
		if ( ! add_option( $lock, time(), '', false ) ) {
			wp_schedule_single_event( time() + 60, self::EVENT );
			return;
		}
		try {
			$state = get_option( self::STATE, array() );
			$signature = self::signature();
			if ( $signature !== ( $state['signature'] ?? '' ) || ! empty( $state['finished'] ) ) {
				if ( ! $force && $signature === ( $state['signature'] ?? '' ) && $state['finished'] > time() - WEEK_IN_SECONDS ) {
					return;
				}
				$state = array( 'signature' => $signature, 'cursor' => 0, 'posts' => false, 'failed' => 0, 'scanned' => 0 );
			}

			$types = $state['posts'] ? self::post_types() : array( WPRM_POST_TYPE );
			$ids = array();
			if ( $types ) {
				$in = implode( ',', array_fill( 0, count( $types ), '%s' ) );
				$ids = $wpdb->get_col( $wpdb->prepare(
					"SELECT ID FROM {$wpdb->posts} WHERE post_type IN ($in) AND post_status = 'publish' AND ID > %d ORDER BY ID LIMIT %d",
					array_merge( array_values( $types ), array( $state['cursor'], self::BATCH ) )
				) );
				if ( $wpdb->last_error ) {
					return;
				}
			}
			foreach ( $ids as $id ) {
				try {
					if ( $state['posts'] ) {
						$post = get_post( $id );
						if ( $post && false === self::index_post( $id, $post ) ) {
							$state['failed']++;
						}
					} else {
						$recipe = WPRM_Recipe_Manager::get_recipe( $id );
						if ( ! $recipe || ! self::index_recipe( $recipe, WPRM_Seo_Checker::check_recipe( $recipe, array( 'context' => 'editor' ) ) ) ) {
							$state['failed']++;
						}
					}
				} catch ( Throwable $error ) {
					$state['failed']++;
				}
				$state['cursor'] = (int) $id;
				$state['scanned']++;
			}
			if ( count( $ids ) < self::BATCH ) {
				if ( $state['posts'] ) {
					$state['finished'] = time();
				} else {
					$state['posts'] = true;
					$state['cursor'] = 0;
				}
			}
			update_option( self::STATE, $state, false );
		} finally {
			if ( empty( $state['finished'] ) ) {
				wp_schedule_single_event( time() + 60, self::EVENT );
			} else {
				// A foreground pass can finish before a scheduled continuation runs.
				$next = $state['finished'] + WEEK_IN_SECONDS;
				if ( wp_next_scheduled( self::EVENT ) !== $next ) {
					wp_clear_scheduled_hook( self::EVENT );
					wp_schedule_single_event( $next, self::EVENT );
				}
			}
			delete_option( $lock );
		}
	}

	/** Only published, editable recipes. For embedded cards the parent must also be public. */
	private static function rows( $home = false ) {
		global $wpdb;
		$permissions = WPRM_Api_Manage_Recipes::permission_where( 'edit_post' );
		$parent = '';
		if ( 'public' !== WPRM_Settings::get( 'post_type_structure' ) ) {
			$parent = "JOIN {$wpdb->postmeta} m ON m.post_id = {$wpdb->posts}.ID AND m.meta_key = 'wprm_parent_post_id'
				JOIN {$wpdb->posts} p ON p.ID = CAST(m.meta_value AS UNSIGNED) AND p.post_status = 'publish' AND p.post_password = ''";
		}
		// Home only needs one suggestion. Keep the full archive query on the report page.
		$where = $home ? " AND c.meta_value REGEXP '(^|[|,])(image|name|instructions|ingredients|empty_step)(,|$)' " : '';
		$limit = $home ? ' LIMIT ' . self::HOME_LIMIT : '';
		$rows = $wpdb->get_results( $wpdb->prepare(
			"SELECT {$wpdb->posts}.ID, {$wpdb->posts}.post_title, c.meta_value
			FROM {$wpdb->posts} {$parent}
			LEFT JOIN {$wpdb->postmeta} c ON c.post_id = {$wpdb->posts}.ID AND c.meta_key = %s
			WHERE {$wpdb->posts}.post_type = %s AND {$wpdb->posts}.post_status = 'publish'
			AND {$wpdb->posts}.post_password = '' AND {$permissions} {$where}
			ORDER BY {$wpdb->posts}.ID DESC {$limit}",
			self::INDEX, WPRM_POST_TYPE
		), OBJECT_K );
		if ( $wpdb->last_error ) {
			throw new RuntimeException( 'Cannot read recipe checks.' );
		}
		if ( WPRM_Api_Manage_Recipes::needs_recipe_check() ) {
			foreach ( $rows as $id => $row ) {
				if ( ! current_user_can( 'edit_post', $id ) ) {
					unset( $rows[ $id ] );
				}
			}
		}
		return $rows;
	}

	/** Saved choices take effect immediately, even halfway through the weekly scan. */
	public static function issues( $value, $settings ) {
		$ids = array();
		if ( ! is_string( $value ) || false === strpos( $value, '|' ) ) {
			return $ids;
		}
		list( $type, $missing ) = explode( '|', $value, 2 );
		foreach ( array_filter( explode( ',', $missing ) ) as $id ) {
			$field = self::field( $id );
			$default = $settings['google'] && 'notes' !== $id && ( 'equipment' !== $id || 'howto' === $type );
			if ( ! ( $settings['fields'][ $field ] ?? $default ) ) {
				continue;
			}
			if ( ! $settings['google'] && in_array( $id, array( 'image_size', 'crops' ), true ) ) {
				continue;
			}
			$ids[] = 'howto' === $type && 'image' === $id ? 'howto_image' : $id;
		}
		return $ids;
	}

	/** A reminder is personal, and scoped to this site on multisite. */
	private static function reminders( $request = null ) {
		$key = 'wprm_checks_' . get_current_blog_id();
		$user = get_current_user_id();
		$now = time();
		$values = array_filter( (array) get_user_meta( $user, $key, true ), function( $until ) use ( $now ) {
			return is_numeric( $until ) && ( 0 === $until || $until > $now );
		} );
		if ( $request && isset( $request['reminder'] ) && in_array( $request['action'], array( 'hide', 'later', 'restore' ), true ) ) {
			$id = $request['reminder'];
			if ( is_string( $id ) && preg_match( '/^[a-z_]{1,32}(-[0-9]{1,20}(-[a-f0-9]{12})?)?$/D', $id ) ) {
				if ( 'restore' === $request['action'] ) {
					unset( $values[ $id ] );
				} else {
					$values[ $id ] = 'later' === $request['action'] ? $now + WEEK_IN_SECONDS : 0;
				}
				$values = array_slice( $values, -1000, null, true );
				if ( ! update_user_meta( $user, $key, $values ) && get_user_meta( $user, $key, true ) !== $values ) {
					throw new RuntimeException( 'Cannot save check preferences.' );
				}
			}
		}
		return $values;
	}

	public static function suggestion() {
		$settings = WPRM_Modal_Checks::get();
		$hidden = self::reminders();
		$labels = array(
			'name' => __( 'Add a recipe name', 'wp-recipe-maker' ),
			'image' => __( 'Add a recipe photo', 'wp-recipe-maker' ),
			'instructions' => __( 'Add the instructions', 'wp-recipe-maker' ),
			'ingredients' => __( 'Check the ingredient list', 'wp-recipe-maker' ),
			'empty_step' => __( 'Review an empty instruction step', 'wp-recipe-maker' ),
		);
		try {
			$rows = self::rows( true );
		} catch ( Throwable $error ) {
			return null;
		}
		// Keep Home bounded. Count only eligible cards and never imply a full
		// archive total when we reached the limit of the preview.
		$groups = array();
		foreach ( $rows as $id => $row ) {
			$issues = array_intersect( array_keys( $labels ), self::issues( $row->meta_value, $settings ) );
			foreach ( $issues as $issue ) {
				if ( ! isset( $hidden[ $issue ] ) && ! isset( $hidden[ $issue . '-' . $id ] ) && current_user_can( 'edit_post', $id ) ) {
					$groups[ $issue ][] = (int) $id;
				}
			}
		}
		foreach ( $labels as $issue => $label ) {
			if ( ! empty( $groups[ $issue ] ) ) {
				$ids = $groups[ $issue ];
				return array(
					'id' => 'checks-' . $issue,
					'issue' => $issue,
					'ids' => array_slice( $ids, 0, 5 ),
					'count' => count( $ids ),
					'limited' => count( $rows ) >= self::HOME_LIMIT,
					'priority' => in_array( $issue, array( 'name', 'image', 'instructions' ), true ) ? 5 : 15,
					'title' => $label,
					'url' => admin_url( 'admin.php?page=wprm_manage#/recipe-checks/show=' . $issue ),
				);
			}
		}
		return null;
	}

	/** Multiple uses are a review, not an error. Only include published, readable posts. */
	private static function embeds( $rows ) {
		global $wpdb;
		$uses = array();
		$types = self::post_types();
		if ( ! $types ) {
			return array( array(), array() );
		}
		$in = implode( ',', array_fill( 0, count( $types ), '%s' ) );
		$posts = $wpdb->get_results( $wpdb->prepare(
			"SELECT p.ID, p.post_title, m.meta_value FROM {$wpdb->postmeta} m JOIN {$wpdb->posts} p ON p.ID = m.post_id
			WHERE m.meta_key = %s AND p.post_type IN ($in) AND p.post_status = 'publish' AND p.post_password = '' ORDER BY p.ID",
			array_merge( array( self::USES ), array_values( $types ) )
		), OBJECT_K );
		if ( $wpdb->last_error ) {
			throw new RuntimeException( 'Cannot read recipe embeds.' );
		}
		$other = array();
		foreach ( $posts as $post ) {
			foreach ( array_filter( array_map( 'absint', explode( ',', $post->meta_value ) ) ) as $id ) {
				if ( isset( $rows[ $id ] ) ) {
					$uses[ $id ][] = (int) $post->ID;
				} else {
					$other[ $id ][] = (int) $post->ID;
				}
			}
		}

		// An embed absent from this user's list might be another author's recipe,
		// private, or unpublished. Only a genuinely missing or trashed card is broken.
		$broken = array();
		foreach ( array_chunk( array_keys( $other ), 500 ) as $ids ) {
			$in = implode( ',', array_map( 'intval', $ids ) );
			$existing = $wpdb->get_col( $wpdb->prepare(
				"SELECT ID FROM {$wpdb->posts} WHERE ID IN ($in) AND post_type = %s AND post_status <> 'trash'", WPRM_POST_TYPE
			) );
			if ( $wpdb->last_error ) {
				throw new RuntimeException( 'Cannot verify recipe embeds.' );
			}
			foreach ( array_diff( $ids, $existing ) as $missing ) {
				foreach ( $other[ $missing ] as $post_id ) {
					if ( current_user_can( 'edit_post', $post_id ) ) {
						$broken[ $post_id ]['name'] = $posts[ $post_id ]->post_title;
						$broken[ $post_id ]['edit'] = get_edit_post_link( $post_id, 'raw' );
						$broken[ $post_id ]['ids'][] = $missing;
					}
				}
			}
		}
		$links = array();
		foreach ( $uses as $id => $post_ids ) {
			if ( count( $post_ids ) > 1 ) {
				foreach ( $post_ids as $post_id ) {
					if ( current_user_can( 'read_post', $post_id ) ) {
						$links[ $id ][] = array(
							'id' => $post_id,
							'name' => $posts[ $post_id ]->post_title,
							'edit' => current_user_can( 'edit_post', $post_id ) ? get_edit_post_link( $post_id, 'raw' ) : '',
						);
					}
				}
				if ( count( $links[ $id ] ?? array() ) < 2 ) {
					unset( $links[ $id ] );
				}
			}
		}
		return array( $links, $broken );
	}

	/** Group field checks once for the report or all saved view counts in a request. */
	private static function field_groups( $rows, $hidden = array() ) {
		$groups = array();
		$settings = WPRM_Modal_Checks::get();
		foreach ( $rows as $id => $row ) {
			foreach ( self::issues( $row->meta_value, $settings ) as $issue ) {
				if ( ! isset( $hidden[ $issue ] ) && ! isset( $hidden[ $issue . '-' . $id ] ) ) {
					$groups[ $issue ][] = $id;
				}
			}
		}
		return $groups;
	}

	private static function duplicates( $rows ) {
		$names = array();
		foreach ( $rows as $id => $row ) {
			$name = trim( $row->post_title );
			if ( '' !== $name ) {
				$names[ $name ][] = $id;
			}
		}
		$duplicates = array();
		foreach ( $names as $ids ) {
			if ( count( $ids ) > 1 ) {
				$duplicates[ $ids[0] ] = $ids;
			}
		}
		return $duplicates;
	}

	/** If another post or recipe joins a set the user should see it again. */
	private static function review_keys( $duplicates, $links ) {
		$keys = array();
		foreach ( $duplicates as $id => $ids ) {
			$keys['duplicate'][ $id ] = 'duplicate-' . $id . '-' . substr( md5( implode( ',', $ids ) ), 0, 12 );
		}
		foreach ( $links as $id => $posts ) {
			$keys['multiple'][ $id ] = 'multiple-' . $id . '-' . substr( md5( implode( ',', array_column( $posts, 'id' ) ) ), 0, 12 );
		}
		return $keys;
	}

	/**
	 * A saved view stores only the check key. Resolve it for the current reader.
	 * Ordinary field checks need neither name comparisons nor post embeds.
	 */
	public static function view_groups( $kind ) {
		$hidden = self::reminders();
		if ( 'fields' === $kind ) {
			return self::field_groups( self::rows(), $hidden );
		}
		if ( isset( $hidden[ $kind ] ) || ! in_array( $kind, array( 'duplicate', 'multiple' ), true ) ) {
			return array();
		}
		$rows = self::rows();
		$duplicates = 'duplicate' === $kind ? self::duplicates( $rows ) : array();
		$links = 'multiple' === $kind ? self::embeds( $rows )[0] : array();
		$keys = self::review_keys( $duplicates, $links );
		$ids = array();
		foreach ( $keys[ $kind ] ?? array() as $id => $key ) {
			if ( ! isset( $hidden[ $key ] ) ) {
				// One row per recipe, even when the report groups a name.
				foreach ( $duplicates[ $id ] ?? array( $id ) as $recipe_id ) {
					$ids[] = $recipe_id;
				}
			}
		}
		return array( $kind => $ids );
	}

	private static function report( $request ) {
		$rows = self::rows();
		$groups = self::field_groups( $rows );
		$titles = array();
		$checked = 0;
		foreach ( $rows as $id => $row ) {
			$titles[ $id ] = $row->post_title;
			if ( null !== $row->meta_value ) {
				$checked++;
			}
		}
		$duplicates = self::duplicates( $rows );
		list( $links, $broken ) = self::embeds( $rows );
		$groups['broken'] = array_keys( $broken );
		$groups['duplicate'] = array_keys( $duplicates );
		$groups['multiple'] = array_keys( $links );
		return array(
			'total' => count( $rows ),
			'checked' => $checked,
			'titles' => $titles,
			'keys' => self::review_keys( $duplicates, $links ),
			'groups' => $groups,
			'duplicates' => $duplicates,
			'links' => $links,
			'broken' => $broken,
			'reminders' => self::reminders( $request ),
		);
	}

	public static function handle( $request ) {
		$can_scan = current_user_can( WPRM_Settings::get( 'features_tools_access' ) );
		$state = get_option( self::STATE, array() );
		$running = self::scan_due( $state );
		if ( $can_scan && ( $running || 'restart' === $request['action'] ) ) {
			self::advance( 'restart' === $request['action'] );
			$state = get_option( self::STATE, array() );
			$running = self::scan_due( $state );
		}
		$result = array(
			'canScan' => $can_scan,
			'running' => $running,
			'scanned' => $state['scanned'] ?? 0,
			'failed' => $state['failed'] ?? 0,
			'finished' => $running ? '' : wp_date( get_option( 'date_format' ) . ' ' . get_option( 'time_format' ), $state['finished'] ),
		);
		if ( $running && 'progress' === $request['action'] ) {
			return $result;
		}
		try {
			return $result + self::report( $request );
		} catch ( Throwable $error ) {
			return new WP_Error( 'wprm_checks_report', __( 'The recipe checks could not be loaded. Please try again.', 'wp-recipe-maker' ), array( 'status' => 500 ) );
		}
	}
}
WPRM_Recipe_Checks::init();
