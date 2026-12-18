<?php
/**
 * API for what a user keeps of the Manage page: pinned tables, column layouts and views.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 */

/**
 * API for what a user keeps of the Manage page (docs/plans/archive/20.0.0-manage-page.md, decisions 1, 7 and 11).
 *
 * Per user, in user meta: the pinned tables, the rows per page, and per table the column layout
 * (order and widths) and the views that user saved. Per site, in an option: the views saved
 * "for all users of this site".
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/api
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Api_Manage_Preferences {

	/**
	 * User meta key for one user's preferences.
	 */
	const USER_META = 'wprm_manage_preferences';

	/**
	 * The user meta key on this site. In a network user meta is shared by all sites, while a
	 * saved view holds what belongs to one site (the IDs of its terms, its columns), so there
	 * each site gets a key of its own.
	 *
	 * @since    20.0.0
	 */
	public static function user_meta_key() {
		global $wpdb;

		return is_multisite() ? $wpdb->get_blog_prefix() . self::USER_META : self::USER_META;
	}

	/**
	 * Option for the views shared with every user of the site.
	 */
	const SHARED_OPTION = 'wprm_manage_shared_views';

	/**
	 * Limits, so a request can't grow the stored data without bounds.
	 */
	const MAX_TABLES = 100;
	const MAX_COLUMNS = 250;
	const MAX_VIEWS = 50;
	const MAX_FILTERS = 30;
	const MAX_PINS = 40;
	const MAX_SHARED_TABLES = 60;

	/**
	 * Id of the view that shows everything of a table ("All recipes"): always there, never
	 * filtered. Views made by a user get another id.
	 */
	const ALL_VIEW = 'all';

	/**
	 * Most bytes one user's preferences and the shared views may take in the database.
	 */
	const MAX_USER_BYTES = 262144;
	const MAX_SHARED_BYTES = 262144;

	/**
	 * Register actions and filters.
	 *
	 * @since    20.0.0
	 */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'api_register_data' ) );
	}

	/**
	 * Register data for the REST API.
	 *
	 * @since    20.0.0
	 */
	public static function api_register_data() {
		if ( function_exists( 'register_rest_field' ) ) {
			register_rest_route( 'wp-recipe-maker/v1', '/manage/preferences', array(
				array(
					'callback' => array( __CLASS__, 'api_get_preferences' ),
					'methods' => 'GET',
					'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
				),
				array(
					'callback' => array( __CLASS__, 'api_update_preferences' ),
					'methods' => 'POST',
					'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
				),
			) );
			register_rest_route( 'wp-recipe-maker/v1', '/manage/preferences/shared-view', array(
				array(
					'callback' => array( __CLASS__, 'api_save_shared_view' ),
					'methods' => 'POST',
					'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
				),
				array(
					'callback' => array( __CLASS__, 'api_delete_shared_view' ),
					'methods' => 'DELETE',
					'permission_callback' => array( __CLASS__, 'api_required_permissions' ),
				),
			) );
		}
	}

	/**
	 * Same access as the rest of the Manage page.
	 *
	 * @since    20.0.0
	 */
	public static function api_required_permissions() {
		return current_user_can( WPRM_Settings::get( 'features_manage_access' ) );
	}

	/**
	 * Whether the current user may open a table of the Manage page. Most tables only need
	 * access to the Manage page; a table with its own capability (wprm_manage_table_capabilities,
	 * like Collected Emails) needs that too. A user only stores and gets the layouts and views,
	 * own or shared, of tables they can open, so a filter saved on such a table never reaches
	 * someone who can't see it.
	 *
	 * @since    20.0.0
	 * @param    string $table Table key.
	 */
	public static function can_open_table( $table ) {
		/**
		 * Capabilities that tables of the Manage page need on top of Manage access, by table key.
		 *
		 * @since 20.0.0
		 * @param array $capabilities Capability by table key.
		 */
		$capabilities = apply_filters( 'wprm_manage_table_capabilities', array() );

		return ! is_array( $capabilities ) || empty( $capabilities[ $table ] ) || current_user_can( $capabilities[ $table ] );
	}

	/**
	 * The answer for a table the current user can't open.
	 *
	 * @since    20.0.0
	 */
	private static function table_forbidden() {
		return new WP_Error( 'wprm_manage_table_forbidden', __( 'You do not have access to this table.', 'wp-recipe-maker' ), array( 'status' => 403 ) );
	}

	/**
	 * The preferences of the current user and the views shared on this site.
	 *
	 * @since    20.0.0
	 */
	public static function api_get_preferences() {
		return rest_ensure_response( self::get_response() );
	}

	/**
	 * Change parts of the current user's preferences. Only what is sent is changed:
	 * `pins`, `pageSize`, `migrated`, `layouts` (carried over from the browser: only for tables
	 * without a layout yet), the `layout` of one `table`, or exactly one operation on one view
	 * of one `table`:
	 *
	 * - `view`: store this view (added, or replaced by its id). A view that comes with the plugin
	 *   and was changed is stored as a view of the user with the same id (an override); storing
	 *   one brings it back when it was removed.
	 * - `deleteView`: remove the user's view (or override) with this id.
	 * - `hideView`: remove a view that comes with the plugin (an id), and its override.
	 * - `showView`: bring a removed view that comes with the plugin back (an id).
	 * - `restoreViews`: the ids of the views that come with the plugin: bring every removed one
	 *   back and drop their overrides. The user's own views stay.
	 *
	 * `deleteView` and `hideView` also carry `shipped`, the ids of the views the table comes
	 * with, so the server can refuse a removal that would leave the user without any view of
	 * the table (two tabs each removing a different view, review 8).
	 *
	 * A request with two operations, a list of views to replace the stored ones, or an
	 * operation that doesn't have the expected shape is refused and changes nothing.
	 *
	 * Each change is applied to what is stored at that moment (see update_stored()), and the
	 * answer is the result, so two tabs changing views don't undo each other: of two operations
	 * on the same view, the one that arrives last decides.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_update_preferences( $request ) {
		$params = $request->get_json_params();
		$params = is_array( $params ) ? $params : $request->get_params();
		$table = null;

		if ( isset( $params['table'] ) ) {
			$table = self::sanitize_key( $params['table'] );

			if ( ! $table ) {
				return new WP_Error( 'wprm_manage_invalid_table', __( 'This table does not exist.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
			}
			if ( ! self::can_open_table( $table ) ) {
				return self::table_forbidden();
			}
		}

		$operation = self::read_view_operation( $params, $table );
		if ( is_wp_error( $operation ) ) {
			return $operation;
		}

		$change = function( $preferences ) use ( $params, $table, $operation ) {
			if ( array_key_exists( 'pins', $params ) ) {
				$preferences['pins'] = self::sanitize_keys( $params['pins'], self::MAX_PINS );
			}

			// A browser import may arrive after an explicit change from another device.
			$import = isset( $params['layouts'] ) || ! empty( $params['migrated'] );
			if ( array_key_exists( 'pageSize', $params ) && ( ! $import || empty( $preferences['pageSize'] ) ) ) {
				$preferences['pageSize'] = self::sanitize_page_size( $params['pageSize'] );
			}

			if ( isset( $params['layouts'] ) && is_array( $params['layouts'] ) ) {
				foreach ( array_slice( $params['layouts'], 0, self::MAX_TABLES, true ) as $key => $layout ) {
					$key = self::sanitize_key( $key );
					if ( $key && is_array( $layout ) && self::can_open_table( $key ) && empty( $preferences['tables'][ $key ]['layout'] ) ) {
						$preferences['tables'][ $key ]['layout'] = self::sanitize_layout( $layout );
						if ( ! empty( $params['migrated'] ) ) {
							$preferences['migrated'] = true;
						}
					}
				}
			}

			if ( $table ) {
				$table_preferences = isset( $preferences['tables'][ $table ] ) && is_array( $preferences['tables'][ $table ] ) ? $preferences['tables'][ $table ] : array();

				if ( array_key_exists( 'layout', $params ) ) {
					if ( null === $params['layout'] ) {
						unset( $table_preferences['layout'] );
					} else {
						$table_preferences['layout'] = self::sanitize_layout( $params['layout'] );
					}
				}

				if ( $operation ) {
					$table_preferences = self::apply_view_operation( $table_preferences, $table, $operation );
					if ( is_wp_error( $table_preferences ) ) {
						return $table_preferences;
					}
				}

				// The most recently changed table goes last, so trimming below keeps it.
				unset( $preferences['tables'][ $table ] );
				if ( $table_preferences ) {
					$preferences['tables'][ $table ] = $table_preferences;
				}
			}

			// Keep the most recently changed tables when there are too many.
			if ( count( $preferences['tables'] ) > self::MAX_TABLES ) {
				$preferences['tables'] = array_slice( $preferences['tables'], -self::MAX_TABLES, null, true );
			}

			return $preferences;
		};

		$result = self::update_stored( 'user', $change );

		if ( is_wp_error( $result ) ) {
			return $result;
		}

		return rest_ensure_response( self::get_response() );
	}

	/**
	 * The one operation on a view a request carries, checked before anything is changed.
	 *
	 * @since    20.0.0
	 * @param    array       $params Request parameters.
	 * @param    string|null $table  Table key.
	 * @return   array|false|WP_Error The operation ( type, value, shipped ), false for none, or why it is refused.
	 */
	private static function read_view_operation( $params, $table ) {
		$invalid = new WP_Error( 'wprm_manage_invalid_view', __( 'This change of the views could not be made. Please reload the page and try again.', 'wp-recipe-maker' ), array( 'status' => 400 ) );

		// Replacing every view of a table at once is not supported: views change one at a time.
		if ( array_key_exists( 'views', $params ) || array_key_exists( 'hiddenViews', $params ) ) {
			return $invalid;
		}

		$types = array_values( array_intersect( array( 'view', 'deleteView', 'hideView', 'showView', 'restoreViews' ), array_keys( $params ) ) );

		if ( ! $types ) {
			return array_key_exists( 'shipped', $params ) ? $invalid : false;
		}

		if ( 1 < count( $types ) || ! $table ) {
			return $invalid;
		}

		// An operation on a view comes alone.
		foreach ( array( 'pins', 'pageSize', 'migrated', 'layouts', 'layout' ) as $other ) {
			if ( array_key_exists( $other, $params ) ) {
				return $invalid;
			}
		}

		$type = $types[0];
		$operation = array(
			'type' => $type,
			'value' => false,
			'shipped' => false,
		);

		if ( 'view' === $type ) {
			$operation['value'] = self::sanitize_view( $params['view'] );
		} elseif ( 'restoreViews' === $type ) {
			$operation['value'] = self::strict_keys( $params['restoreViews'] );
			if ( ! $operation['value'] ) {
				$operation['value'] = false;
			}
		} else {
			$operation['value'] = self::strict_key( $params[ $type ] );
		}

		if ( false === $operation['value'] ) {
			return $invalid;
		}

		if ( in_array( $type, array( 'deleteView', 'hideView' ), true ) ) {
			if ( ! array_key_exists( 'shipped', $params ) ) {
				return $invalid;
			}
			$operation['shipped'] = self::strict_keys( $params['shipped'] );
			if ( false === $operation['shipped'] ) {
				return $invalid;
			}
		} elseif ( array_key_exists( 'shipped', $params ) ) {
			return $invalid;
		}

		return $operation;
	}

	/**
	 * Apply one operation on a view to what is stored for a table.
	 *
	 * @since    20.0.0
	 * @param    array  $table_preferences What is stored for the table.
	 * @param    string $table             Table key.
	 * @param    array  $operation         From read_view_operation().
	 * @return   array|WP_Error What is stored for the table afterwards, or why it is refused.
	 */
	private static function apply_view_operation( $table_preferences, $table, $operation ) {
		$views = isset( $table_preferences['views'] ) && is_array( $table_preferences['views'] ) ? array_values( $table_preferences['views'] ) : array();
		$hidden = isset( $table_preferences['hiddenViews'] ) && is_array( $table_preferences['hiddenViews'] ) ? $table_preferences['hiddenViews'] : array();
		$value = $operation['value'];
		$delete = array();

		// The view that shows everything ("All recipes") is always there and never holds a
		// filter or a search: only its name, columns and sorting can be changed.
		if ( 'hideView' === $operation['type'] && self::ALL_VIEW === $value ) {
			return new WP_Error( 'wprm_manage_all_view', __( 'This view always shows everything, so it stays.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
		}
		if ( 'view' === $operation['type'] && self::ALL_VIEW === $value['id'] ) {
			$value['filters'] = array();
			$value['search'] = '';
		}
		$hidden = array_diff( $hidden, array( self::ALL_VIEW ) );

		switch ( $operation['type'] ) {
			case 'view':
				$found = false;
				foreach ( $views as $index => $existing ) {
					if ( isset( $existing['id'] ) && $existing['id'] === $value['id'] ) {
						$views[ $index ] = $value;
						$found = true;
					}
				}
				if ( ! $found ) {
					if ( count( $views ) >= self::MAX_VIEWS ) {
						return new WP_Error( 'wprm_manage_too_many_views', __( 'You have too many views on this table. Remove one first.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
					}
					$views[] = $value;
				}
				// Storing a view that comes with the plugin brings it back when another tab removed it.
				$hidden = array_diff( $hidden, array( $value['id'] ) );
				break;
			case 'deleteView':
				$delete[] = $value;
				break;
			case 'hideView':
				$delete[] = $value;
				$hidden = array_diff( $hidden, array( $value ) );
				$hidden[] = $value;
				break;
			case 'showView':
				$hidden = array_diff( $hidden, array( $value ) );
				break;
			case 'restoreViews':
				$delete = $value;
				$hidden = array();
				break;
		}

		if ( $delete ) {
			$views = array_values( array_filter( $views, function( $existing ) use ( $delete ) {
				return ! isset( $existing['id'] ) || ! in_array( $existing['id'], $delete, true );
			} ) );
		}

		// The newest removals are kept when there are too many.
		$hidden = array_slice( array_values( array_unique( array_filter( $hidden ) ) ), -self::MAX_VIEWS );

		// A removal never leaves the user without a view of the table: another tab may have
		// removed the others since this page last heard from the server.
		if ( false !== $operation['shipped'] && 0 === self::count_visible_views( $table, $views, $hidden, $operation['shipped'] ) ) {
			return new WP_Error( 'wprm_manage_last_view', __( 'This is the last view of this table, so it stays. Another tab or window may have removed the others.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
		}

		$table_preferences['views'] = $views;
		if ( ! $views ) {
			unset( $table_preferences['views'] );
		}
		if ( $hidden ) {
			$table_preferences['hiddenViews'] = $hidden;
		} else {
			unset( $table_preferences['hiddenViews'] );
		}

		return $table_preferences;
	}

	/**
	 * How many views of a table the user sees: those that come with the plugin and weren't
	 * removed (an override takes the place of its view), the user's own and the shared ones.
	 *
	 * @since    20.0.0
	 * @param    string $table   Table key.
	 * @param    array  $views   The user's views of the table.
	 * @param    array  $hidden  Ids of removed views that come with the plugin.
	 * @param    array  $shipped Ids of the views the table comes with.
	 * @return   int
	 */
	private static function count_visible_views( $table, $views, $hidden, $shipped ) {
		$count = count( array_diff( $shipped, $hidden ) );

		foreach ( $views as $view ) {
			if ( isset( $view['id'] ) && ! in_array( $view['id'], $shipped, true ) ) {
				$count++;
			}
		}

		$shared = self::get_shared_views();
		if ( isset( $shared[ $table ] ) && is_array( $shared[ $table ] ) ) {
			$count += count( $shared[ $table ] );
		}

		return $count;
	}

	/**
	 * Save a view for every user of this site: a new one, or an update of one this user may change.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_save_shared_view( $request ) {
		$params = $request->get_json_params();
		$params = is_array( $params ) ? $params : $request->get_params();
		$table = isset( $params['table'] ) ? self::sanitize_key( $params['table'] ) : '';
		$view = isset( $params['view'] ) ? self::sanitize_view( $params['view'] ) : false;

		// The id of the view that shows everything is not one a shared view can take.
		if ( ! $table || ! $view || self::ALL_VIEW === $view['id'] ) {
			return new WP_Error( 'wprm_manage_invalid_view', __( 'This view could not be saved.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}
		if ( ! self::can_open_table( $table ) ) {
			return self::table_forbidden();
		}

		$result = self::update_stored( 'shared', function( $shared ) use ( $table, $view ) {
			$views = isset( $shared[ $table ] ) && is_array( $shared[ $table ] ) ? $shared[ $table ] : array();
			$found = false;

			foreach ( $views as $index => $existing ) {
				if ( $existing['id'] === $view['id'] ) {
					if ( ! self::can_change_shared_view( $existing ) ) {
						return new WP_Error( 'wprm_manage_view_forbidden', __( 'Only the person who shared this view, or an administrator, can change it.', 'wp-recipe-maker' ), array( 'status' => 403 ) );
					}

					$view['author'] = $existing['author'];
					$views[ $index ] = $view;
					$found = true;
				}
			}

			if ( ! $found ) {
				if ( count( $views ) >= self::MAX_VIEWS ) {
					return new WP_Error( 'wprm_manage_too_many_views', __( 'This table has too many shared views. Remove one first.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
				}
				if ( ! isset( $shared[ $table ] ) && count( $shared ) >= self::MAX_SHARED_TABLES ) {
					return new WP_Error( 'wprm_manage_too_many_views', __( 'This site has shared views on too many tables. Remove some first.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
				}

				$view['author'] = get_current_user_id();
				$views[] = $view;
			}

			$shared[ $table ] = array_values( $views );
			return $shared;
		} );

		if ( is_wp_error( $result ) ) {
			return $result;
		}

		return rest_ensure_response( self::get_response() );
	}

	/**
	 * Remove a shared view.
	 *
	 * @since    20.0.0
	 * @param    WP_REST_Request $request Current request.
	 */
	public static function api_delete_shared_view( $request ) {
		$table = self::sanitize_key( $request->get_param( 'table' ) );
		$id = self::sanitize_key( $request->get_param( 'id' ) );

		// A table or id that can't be one is refused, not answered as removed.
		if ( ! $table || ! $id ) {
			return new WP_Error( 'wprm_manage_invalid_view', __( 'This change of the views could not be made. Please reload the page and try again.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}
		if ( ! self::can_open_table( $table ) ) {
			return self::table_forbidden();
		}

		if ( $table && $id ) {
			$result = self::update_stored( 'shared', function( $shared ) use ( $table, $id ) {
				if ( ! isset( $shared[ $table ] ) || ! is_array( $shared[ $table ] ) ) {
					return $shared;
				}

				foreach ( $shared[ $table ] as $index => $existing ) {
					if ( $existing['id'] === $id ) {
						if ( ! self::can_change_shared_view( $existing ) ) {
							return new WP_Error( 'wprm_manage_view_forbidden', __( 'Only the person who shared this view, or an administrator, can change it.', 'wp-recipe-maker' ), array( 'status' => 403 ) );
						}
						unset( $shared[ $table ][ $index ] );
					}
				}

				$shared[ $table ] = array_values( $shared[ $table ] );
				if ( ! $shared[ $table ] ) {
					unset( $shared[ $table ] );
				}
				return $shared;
			} );

			if ( is_wp_error( $result ) ) {
				return $result;
			}
		}

		return rest_ensure_response( self::get_response() );
	}

	/**
	 * Change the current user's preferences or the shared views, starting from what is stored
	 * right now, and only write when nothing changed it in between (compare and swap on the
	 * stored row). Otherwise the change is made again on the newer data, a few times at most.
	 *
	 * The compare is on the bytes (BINARY): the meta and option tables compare text without
	 * regard to case, so a view renamed from "Dinner" to "dinner" in between would look unchanged.
	 * The first write for a user adds a row and keeps it only if it is the first one: when two
	 * requests add one at the same time, the later row is removed and its change made again on
	 * the earlier one (user meta has no unique key to do this for us).
	 *
	 * The wprm_manage_preferences_before_write action runs between reading and writing, so a
	 * check can make another write happen right there (tests/checks/manage-preferences).
	 *
	 * @since    20.0.0
	 * @param    string   $what   'user' or 'shared'.
	 * @param    callable $change Gets the stored array, returns the new one or a WP_Error.
	 * @return   true|WP_Error
	 */
	private static function update_stored( $what, $change ) {
		global $wpdb;

		$user_id = get_current_user_id();
		$max_bytes = 'user' === $what ? self::MAX_USER_BYTES : self::MAX_SHARED_BYTES;

		for ( $attempt = 0; $attempt < 5; $attempt++ ) {
			if ( 'user' === $what ) {
				$row = $wpdb->get_row( $wpdb->prepare( "SELECT umeta_id AS id, meta_value AS value FROM {$wpdb->usermeta} WHERE user_id = %d AND meta_key = %s ORDER BY umeta_id ASC LIMIT 1", $user_id, self::user_meta_key() ) );
				$stored = $row ? maybe_unserialize( $row->value ) : array();
				$current = self::normalize_user_preferences( $stored );
			} else {
				$row = $wpdb->get_row( $wpdb->prepare( "SELECT option_id AS id, option_value AS value FROM {$wpdb->options} WHERE option_name = %s LIMIT 1", self::SHARED_OPTION ) );
				$stored = $row ? maybe_unserialize( $row->value ) : array();
				$current = is_array( $stored ) ? $stored : array();
			}

			$next = call_user_func( $change, $current );
			if ( is_wp_error( $next ) ) {
				return $next;
			}

			$value = maybe_serialize( $next );
			if ( $row && $value === $row->value ) {
				return true;
			}
			if ( strlen( $value ) > $max_bytes ) {
				return new WP_Error( 'wprm_manage_preferences_too_large', __( 'There are too many saved views. Remove some first.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
			}

			do_action( 'wprm_manage_preferences_before_write', $what, $attempt );

			if ( 'user' === $what ) {
				if ( $row ) {
					$written = $wpdb->query( $wpdb->prepare( "UPDATE {$wpdb->usermeta} SET meta_value = %s WHERE umeta_id = %d AND BINARY meta_value = BINARY %s", $value, $row->id, $row->value ) );
				} else {
					$written = self::add_first_user_row( $user_id, $value );
				}
				wp_cache_delete( $user_id, 'user_meta' );
			} else {
				if ( $row ) {
					$written = $wpdb->query( $wpdb->prepare( "UPDATE {$wpdb->options} SET option_value = %s WHERE option_id = %d AND BINARY option_value = BINARY %s", $value, $row->id, $row->value ) );
				} else {
					$written = $wpdb->query( $wpdb->prepare( "INSERT IGNORE INTO {$wpdb->options} ( option_name, option_value, autoload ) VALUES ( %s, %s, 'off' )", self::SHARED_OPTION, $value ) );
				}
				wp_cache_delete( self::SHARED_OPTION, 'options' );
				wp_cache_delete( 'notoptions', 'options' );
				wp_cache_delete( 'alloptions', 'options' );
			}

			if ( $written ) {
				return true;
			}
		}

		return new WP_Error( 'wprm_manage_preferences_busy', __( 'This was changed somewhere else at the same time. Please try again.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
	}
	/**
	 * Add the user's preferences row when there is none. Kept only when it is the user's first
	 * row: a request that added one at the same moment wins when its row came first, and this
	 * one then makes its change again on that row (update_stored()).
	 *
	 * @since    20.0.0
	 * @param    int    $user_id User ID.
	 * @param    string $value   Serialized preferences.
	 * @return   boolean Whether this row is the one that stays.
	 */
	private static function add_first_user_row( $user_id, $value ) {
		global $wpdb;

		$added = $wpdb->insert( $wpdb->usermeta, array(
			'user_id' => $user_id,
			'meta_key' => self::user_meta_key(),
			'meta_value' => $value,
		) );

		if ( ! $added ) {
			return false;
		}

		$id = intval( $wpdb->insert_id );
		$first = intval( $wpdb->get_var( $wpdb->prepare( "SELECT MIN(umeta_id) FROM {$wpdb->usermeta} WHERE user_id = %d AND meta_key = %s", $user_id, self::user_meta_key() ) ) );

		if ( $first === $id ) {
			return true;
		}

		$wpdb->delete( $wpdb->usermeta, array( 'umeta_id' => $id ) );
		return false;
	}

	/**
	 * Whether the current user may change or remove a shared view.
	 *
	 * @since    20.0.0
	 * @param    array $view Stored view.
	 */
	private static function can_change_shared_view( $view ) {
		return current_user_can( 'manage_options' ) || ( isset( $view['author'] ) && intval( $view['author'] ) === get_current_user_id() );
	}

	/**
	 * What the page gets: this user's preferences and the shared views, each marked with
	 * whether this user may change it. Only for tables this user can open: what is stored for
	 * another table stays stored, but isn't sent (a shared view of an administrator-only table,
	 * or what a user kept before losing access to one).
	 *
	 * @since    20.0.0
	 */
	public static function get_response() {
		$shared = array();

		foreach ( self::get_shared_views() as $table => $views ) {
			if ( ! is_array( $views ) || ! self::can_open_table( $table ) ) {
				continue;
			}
			$shared[ $table ] = array_map( function( $view ) {
				$view['canChange'] = self::can_change_shared_view( $view );
				$author = isset( $view['author'] ) ? get_userdata( intval( $view['author'] ) ) : false;
				$view['authorName'] = $author ? $author->display_name : '';
				unset( $view['author'] );
				return $view;
			}, $views );
		}

		$user = self::get_user_preferences( get_current_user_id() );
		foreach ( array_keys( $user['tables'] ) as $table ) {
			if ( ! self::can_open_table( $table ) ) {
				unset( $user['tables'][ $table ] );
			}
		}

		return array(
			'user' => $user,
			'shared' => (object) $shared,
		);
	}

	/**
	 * Stored preferences of a user, with defaults filled in.
	 *
	 * @since    20.0.0
	 * @param    int $user_id User to get the preferences for.
	 */
	public static function get_user_preferences( $user_id ) {
		return self::normalize_user_preferences( get_user_meta( $user_id, self::user_meta_key(), true ) );
	}

	/**
	 * Stored preferences as they are kept, with defaults filled in.
	 *
	 * @since    20.0.0
	 * @param    mixed $stored What is stored for the user.
	 */
	private static function normalize_user_preferences( $stored ) {
		$stored = is_array( $stored ) ? $stored : array();

		return array(
			'pins' => isset( $stored['pins'] ) && is_array( $stored['pins'] ) ? array_values( $stored['pins'] ) : null,
			'pageSize' => isset( $stored['pageSize'] ) ? self::sanitize_page_size( $stored['pageSize'] ) : null,
			'migrated' => ! empty( $stored['migrated'] ),
			'tables' => isset( $stored['tables'] ) && is_array( $stored['tables'] ) ? $stored['tables'] : array(),
		);
	}

	/**
	 * Views shared with all users, per table.
	 *
	 * @since    20.0.0
	 */
	public static function get_shared_views() {
		$shared = get_option( self::SHARED_OPTION, array() );
		return is_array( $shared ) ? $shared : array();
	}

	/**
	 * A key of a table, column or view: letters, numbers, underscores and dashes.
	 *
	 * @since    20.0.0
	 * @param    mixed $key Key to sanitize.
	 */
	public static function sanitize_key( $key ) {
		if ( ! is_string( $key ) && ! is_int( $key ) ) {
			return '';
		}

		$key = (string) $key;
		return 100 >= strlen( $key ) && preg_match( '/\A[A-Za-z0-9_\-]+\z/', $key ) ? $key : '';
	}

	/**
	 * A list of keys, without duplicates.
	 *
	 * @since    20.0.0
	 * @param    mixed $keys Keys to sanitize.
	 * @param    int   $max  Most keys to keep.
	 */
	private static function sanitize_keys( $keys, $max ) {
		if ( ! is_array( $keys ) ) {
			return array();
		}

		$keys = array_filter( array_map( array( __CLASS__, 'sanitize_key' ), array_values( $keys ) ) );
		return array_slice( array_values( array_unique( $keys ) ), 0, $max );
	}

	/**
	 * A key as it was sent, or false when it isn't one: a string of letters, numbers,
	 * underscores and dashes, at most 100 characters. Nothing is cut off or left out.
	 *
	 * @since    20.0.0
	 * @param    mixed $key Key to check.
	 * @return   string|false
	 */
	private static function strict_key( $key ) {
		if ( ! is_string( $key ) || 100 < strlen( $key ) || ! preg_match( '/\A[A-Za-z0-9_\-]+\z/', $key ) ) {
			return false;
		}
		return $key;
	}

	/**
	 * A list of keys as it was sent, or false when it isn't one: at most MAX_VIEWS, each a key
	 * (strict_key()). Duplicates are dropped.
	 *
	 * @since    20.0.0
	 * @param    mixed $keys Keys to check.
	 * @return   array|false
	 */
	private static function strict_keys( $keys ) {
		if ( ! is_array( $keys ) || array_values( $keys ) !== $keys || self::MAX_VIEWS < count( $keys ) ) {
			return false;
		}
		foreach ( $keys as $key ) {
			if ( false === self::strict_key( $key ) ) {
				return false;
			}
		}
		return array_values( array_unique( $keys ) );
	}

	/**
	 * Rows per page, one of the sizes the page offers.
	 *
	 * @since    20.0.0
	 * @param    mixed $size Size to sanitize.
	 */
	private static function sanitize_page_size( $size ) {
		$size = intval( $size );
		return in_array( $size, array( 5, 10, 20, 25, 50, 100, 500 ), true ) ? $size : 25;
	}

	/**
	 * A column layout: shown columns in order and their widths.
	 *
	 * @since    20.0.0
	 * @param    mixed $layout Layout to sanitize.
	 */
	private static function sanitize_layout( $layout ) {
		$layout = is_array( $layout ) ? $layout : array();
		$result = array(
			'columns' => self::sanitize_keys( isset( $layout['columns'] ) ? $layout['columns'] : array(), self::MAX_COLUMNS ),
			'widths' => self::sanitize_widths( isset( $layout['widths'] ) ? $layout['widths'] : array() ),
		);

		return $result;
	}

	/**
	 * Column widths in pixels, per column.
	 *
	 * @since    20.0.0
	 * @param    mixed $widths Widths to sanitize.
	 */
	private static function sanitize_widths( $widths ) {
		$result = array();

		if ( is_array( $widths ) ) {
			foreach ( array_slice( $widths, 0, self::MAX_COLUMNS, true ) as $column => $width ) {
				$column = self::sanitize_key( $column );
				if ( $column && is_numeric( $width ) ) {
					$result[ $column ] = max( 40, min( 1200, intval( $width ) ) );
				}
			}
		}

		return (object) $result;
	}

	/**
	 * A filter value as the Manage routes take it: a string, a number or a list of those.
	 *
	 * @since    20.0.0
	 * @param    mixed $value Value to sanitize.
	 */
	private static function sanitize_filter_value( $value ) {
		if ( is_bool( $value ) ) {
			return $value ? 'yes' : 'no';
		}
		if ( is_int( $value ) || is_float( $value ) ) {
			return $value;
		}
		if ( is_string( $value ) ) {
			return self::sanitize_plain_text( $value, 500 );
		}
		if ( is_array( $value ) ) {
			$values = array();
			foreach ( array_slice( array_values( $value ), 0, 100 ) as $item ) {
				if ( is_string( $item ) || is_int( $item ) || is_float( $item ) ) {
					$values[] = is_string( $item ) ? self::sanitize_plain_text( $item, 200 ) : $item;
				}
			}
			return $values;
		}

		return null;
	}

	/**
	 * Text kept as typed, like "<=30" or "10-20" in a filter, which sanitize_text_field() would
	 * change: valid UTF-8, no control characters, at most $max characters. It is only ever
	 * given back as JSON and shown as text.
	 *
	 * @since    20.0.0
	 * @param    string $text Text to sanitize.
	 * @param    int    $max  Most characters to keep.
	 */
	private static function sanitize_plain_text( $text, $max ) {
		$text = wp_check_invalid_utf8( $text, true );
		$text = preg_replace( '/[\x00-\x1F\x7F]/u', '', $text );
		$text = function_exists( 'mb_substr' ) ? mb_substr( $text, 0, $max ) : substr( $text, 0, $max );
		return trim( $text );
	}

	/**
	 * A view: name, filters, search, sort and optionally its own columns.
	 *
	 * @since    20.0.0
	 * @param    mixed $view View to sanitize.
	 */
	public static function sanitize_view( $view ) {
		if ( ! is_array( $view ) ) {
			return false;
		}

		$id = isset( $view['id'] ) ? self::sanitize_key( $view['id'] ) : '';
		$name = isset( $view['name'] ) && is_string( $view['name'] ) ? sanitize_text_field( $view['name'] ) : '';
		$name = function_exists( 'mb_substr' ) ? mb_substr( $name, 0, 80 ) : substr( $name, 0, 80 );

		if ( ! $id || '' === trim( $name ) ) {
			return false;
		}

		$filters = array();
		if ( isset( $view['filters'] ) && is_array( $view['filters'] ) ) {
			foreach ( array_slice( array_values( $view['filters'] ), 0, self::MAX_FILTERS ) as $filter ) {
				if ( ! is_array( $filter ) || ! isset( $filter['id'] ) ) {
					continue;
				}

				$filter_id = self::sanitize_key( $filter['id'] );
				$value = isset( $filter['value'] ) ? self::sanitize_filter_value( $filter['value'] ) : null;

				if ( $filter_id && null !== $value ) {
					$filters[] = array(
						'id' => $filter_id,
						'value' => $value,
					);
				}
			}
		}

		$sort = array();
		if ( isset( $view['sort'] ) && is_array( $view['sort'] ) ) {
			foreach ( array_slice( array_values( $view['sort'] ), 0, 1 ) as $entry ) {
				if ( is_array( $entry ) && isset( $entry['id'] ) && self::sanitize_key( $entry['id'] ) ) {
					$sort[] = array(
						'id' => self::sanitize_key( $entry['id'] ),
						'desc' => ! empty( $entry['desc'] ),
					);
				}
			}
		}

		$result = array(
			'id' => $id,
			'name' => $name,
			'filters' => $filters,
			'search' => isset( $view['search'] ) && is_string( $view['search'] ) ? self::sanitize_plain_text( $view['search'], 200 ) : '',
			'sort' => $sort,
		);

		if ( isset( $view['layout'] ) && is_array( $view['layout'] ) ) {
			$result['layout'] = self::sanitize_layout( $view['layout'] );
		}

		return $result;
	}
}

WPRM_Api_Manage_Preferences::init();
