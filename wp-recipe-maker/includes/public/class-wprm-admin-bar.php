<?php
/**
 * Responsible for the admin bar.
 *
 * @link       https://bootstrapped.ventures
 * @since      8.10.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Responsible for the admin bar.
 *
 * @since      8.10.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Admin_Bar {
	private static $editable_recipes = false;

	/**
	 * Register actions and filters.
	 *
	 * @since    8.10.0
	 */
	public static function init() {
		add_action( 'admin_bar_menu', array( __CLASS__, 'admin_bar_menu' ), 80 );
		add_action( 'wp_before_admin_bar_render', array( __CLASS__, 'admin_bar_debug_menu' ) );
		add_action( 'wp', array( __CLASS__, 'load_editor_frame' ) );
	}

	/**
	 * Check if admin bar functionality should be loaded.
	 *
	 * @since    8.10.0
	 */
	public static function should_load_admin_bar() {
		if ( is_admin() || WPRM_Preview::is_preview() || ! is_admin_bar_showing() ) {
			return false;
		}

		// Prevent admin bar when editing in Divi (breaks their text editor).
		if ( isset( $_GET['et_fb'] ) ) {
			return false;
		}

		return WPRM_Settings::get( 'admin_bar_menu_item' );
	}

	/**
	 * Load what opens the recipe editor over the page.
	 *
	 * The editor itself runs on its own admin page (WPRM_Recipe_Editor_Page) in an iframe,
	 * so the theme's styles and scripts don't reach it.
	 *
	 * @since    8.10.0
	 * @since    20.0.0 Loads the editor frame instead of the modal and all admin assets.
	 */
	public static function load_editor_frame() {
		if ( ! self::should_load_admin_bar() ) {
			return;
		}

		// Check if there is anything to edit.
		$recipes = self::get_editable_recipes();
		if ( ! $recipes ) {
			return;
		}

		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'enqueue_editor_frame' ) );
	}

	/**
	 * Enqueue what opens the recipe editor over the page.
	 *
	 * @since    20.0.0
	 */
	public static function enqueue_editor_frame() {
		wp_enqueue_style( 'wprm-editor-frame', WPRM_URL . 'dist/editor-frame.css', array(), WPRM_VERSION, 'all' );
		wp_enqueue_script( 'wprm-editor-frame', WPRM_URL . 'dist/editor-frame.js', array(), WPRM_VERSION, true );

		wp_localize_script( 'wprm-editor-frame', 'wprm_editor_frame', array(
			'text' => array(
				'title' => __( 'Recipe editor', 'wp-recipe-maker' ),
				'loading' => __( 'Opening the recipe editor…', 'wp-recipe-maker' ),
				'slow' => __( 'The recipe editor is taking a while to open.', 'wp-recipe-maker' ),
				'failed' => __( 'The recipe editor could not be opened over this page.', 'wp-recipe-maker' ),
				'open_page' => __( 'Open it on its own page', 'wp-recipe-maker' ),
				'cancel' => __( 'Cancel', 'wp-recipe-maker' ),
				'reloading' => __( 'Showing your changes…', 'wp-recipe-maker' ),
			),
		) );
	}

	/**
	 * Get editable recipes on current page.
	 *
	 * @since    8.10.1
	 */
	public static function get_editable_recipes() {
		if ( false === self::$editable_recipes ) {
			// Check for recipes in this post first.
			$recipe_ids = WPRM_Recipe_Manager::get_recipe_ids_from_post();
			$recipes = array();

			if ( $recipe_ids ) {
				foreach ( $recipe_ids as $recipe_id ) {
					$recipe = WPRM_Recipe_Manager::get_recipe( $recipe_id );

					if ( $recipe && current_user_can( 'edit_post', $recipe_id ) ) {
						$recipes[] = $recipe;
					}
				}
			}

			self::$editable_recipes = $recipes;
		}

		return self::$editable_recipes;
	}

	/**
	 * Add item to admin bar.
	 *
	 * @since    8.10.0
	 */
	public static function admin_bar_menu( $wp_admin_bar ) {
		if ( ! self::should_load_admin_bar() ) {
			return;
		}

		$should_output_menu = false;
		$main_menu = array(
			'id'    => 'wp-recipe-maker',
			'parent' => null,
			'group'  => null,
			'title' => '<span class="ab-icon" aria-hidden="true"></span><span class="ab-label">WP Recipe Maker</span>',
			'meta'  => array( 'title' => 'WP Recipe Maker' ),
		);

		// If there are recipes, make the main menu open the first one for editing.
		$recipes = self::get_editable_recipes();
		if ( $recipes ) {
			$main_menu['href'] = self::get_edit_recipe_url( $recipes[0]->id() );
			$main_menu['meta'] = array(
				'onclick' => self::get_edit_recipe(),
			);
		}

		if ( WPRM_Debug::debugging() ) {
			$should_output_menu = true;
		}

		// Shortcuts
		if ( current_user_can( WPRM_Settings::get( 'features_dashboard_access' ) ) || current_user_can( WPRM_Settings::get( 'features_manage_access' ) ) ) {
			$should_output_menu = true;
			$wp_admin_bar->add_node(
				array(
					'parent' => 'wp-recipe-maker',
					'id'     => 'wprm-shortcuts-header',
					'title'  => __( 'Shortcuts', 'wp-recipe-maker' ),
				)
			);

			if ( current_user_can( WPRM_Settings::get( 'features_dashboard_access' ) ) ) {
				$wp_admin_bar->add_node(
					array(
						'parent' => 'wp-recipe-maker',
						'id'     => 'wprm-dashboard',
						'title'  => __( 'Dashboard', 'wp-recipe-maker' ),
						'href'   => admin_url( 'admin.php?page=wprecipemaker' ),
					)
				);
			}
			if ( current_user_can( WPRM_Settings::get( 'features_manage_access' ) ) ) {
				$wp_admin_bar->add_node(
					array(
						'parent' => 'wp-recipe-maker',
						'id'     => 'wprm-manage',
						'title'  => __( 'Manage', 'wp-recipe-maker' ),
						'href'   => admin_url( 'admin.php?page=wprm_manage' ),
					)
				);

				$wp_admin_bar->add_node(
					array(
						'parent' => 'wp-recipe-maker',
						'id'     => 'wprm-create-recipe',
						'title'  => __( 'Create Recipe', 'wp-recipe-maker' ),
						'href'   => admin_url( 'admin.php?page=wprm_manage&action=create' ),
					)
				);

				// Check for pending recipe submissions.
				if ( WPRM_Settings::get( 'recipe_submission_admin_bar' ) ) {
					$count_posts = wp_count_posts( WPRM_POST_TYPE );
					$submissions_count = $count_posts->pending;

					if ( 0 < $submissions_count ) {
						$wp_admin_bar->add_node(
							array(
								'parent' => 'wp-recipe-maker',
								'id'     => 'wprm-recipe-submissions',
								'title'  => __( 'Recipe Submissions', 'wp-recipe-maker' ) . ' (' . $submissions_count . ')',
								'href'   => admin_url( 'admin.php?page=wprm_manage#recipe-submission' ),
							)
						);

						// translators: %s: Number of pending recipe submissions.
						$label = sprintf( _n( '%s pending recipe submission', '%s pending recipe submissions', $submissions_count, 'wp-recipe-maker' ), number_format_i18n( $submissions_count ) );
						$badge = ' ' . sprintf( '<span style="display: none;" class="wprm-admin-bar-badge"><span aria-hidden="true">%1$d</span><span class="screen-reader-text">%2$s</span></span>', $submissions_count, $label );

						// Insert badge before last </span>.
						$pos = strrpos( $main_menu['title'], '</span>' );
						$main_menu['title'] = substr_replace( $main_menu['title'], $badge . '</span>', $pos, strlen( '</span>' ) );
					}
				}
			}
		}

		// Show recipes to edit, if there are any.
		if ( $recipes ) {
			$should_output_menu = true;
			$wp_admin_bar->add_group(
				array(
					'parent' => 'wp-recipe-maker',
					'id'     => 'wprm-recipes',
				)
			);

			$wp_admin_bar->add_node(
				array(
					'parent' => 'wprm-recipes',
					'id'     => 'wprm-recipes-header',
					'title'  => __( 'Edit Recipes', 'wp-recipe-maker' ),
				)
			);
			
			foreach ( $recipes as $recipe ) {
				$wp_admin_bar->add_node(
					array(
						'parent' => 'wprm-recipes',
						'id'     => 'wprm-edit-recipe-' . $recipe->id(),
						'title'  => '#' . $recipe->id() . ' - ' . $recipe->name(),
						'href'   => self::get_edit_recipe_url( $recipe->id() ),
						'meta'	 => array(
							'onclick' => self::get_edit_recipe(),
						)
					)
				);
			}
		}
		
		// Only output if there is actually something to see.
		if ( $should_output_menu ) {
			$wp_admin_bar->add_menu( $main_menu );
		}
	}

	/**
	 * Get onclick action for editing a recipe: open the link's editor page over this page.
	 * Without the script, the link opens that page like any other.
	 *
	 * @since    8.10.0
	 * @since    20.0.0 Opens the editor page of the link in a frame.
	 */
	public static function get_edit_recipe() {
		return 'return ! ( window.WPRMEditorFrame && window.WPRMEditorFrame.open( this, event ) );';
	}

	/**
	 * URL of the editor page for a recipe, coming back to this page when closed.
	 *
	 * @since    20.0.0
	 * @param    int $recipe_id Recipe to edit.
	 * @return   string
	 */
	public static function get_edit_recipe_url( $recipe_id ) {
		$return_url = '';

		if ( isset( $_SERVER['HTTP_HOST'], $_SERVER['REQUEST_URI'] ) ) {
			$return_url = set_url_scheme( 'http://' . wp_unslash( $_SERVER['HTTP_HOST'] ) . wp_unslash( $_SERVER['REQUEST_URI'] ) ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Validated as a redirect by the editor page.
		}

		$args = array(
			'page' => 'wprm_recipe_editor',
			'recipe_id' => absint( $recipe_id ),
		);

		if ( $return_url ) {
			$args['return'] = rawurlencode( $return_url );
		}

		return add_query_arg( $args, admin_url( 'admin.php' ) );
	}

	/**
	 * Add debug information to the admin bar.
	 *
	 * @since	10.3.0
	 */
	public static function admin_bar_debug_menu() {
		if ( ! self::should_load_admin_bar() || ! WPRM_Debug::debugging() ) {
			return;
		}

		global $wp_admin_bar;

		if ( ! $wp_admin_bar || ! $wp_admin_bar->get_node( 'wp-recipe-maker' ) ) {
			return;
		}

		$metadata_outputs = WPRM_Debug::get_tracked_metadata_outputs();

		$wp_admin_bar->add_group(
			array(
				'parent' => 'wp-recipe-maker',
				'id'     => 'wprm-debug',
			)
		);

		$wp_admin_bar->add_node(
			array(
				'parent' => 'wprm-debug',
				'id'     => 'wprm-debug-header',
				'title'  => __( 'Debug', 'wp-recipe-maker' ),
			)
		);

		$wp_admin_bar->add_node(
			array(
				'parent' => 'wprm-debug',
				'id'     => 'wprm-debug-summary',
				'title'  => sprintf( _n( '%s metadata output', '%s metadata outputs', count( $metadata_outputs ), 'wp-recipe-maker' ), number_format_i18n( count( $metadata_outputs ) ) ),
			)
		);

		if ( empty( $metadata_outputs ) ) {
			$wp_admin_bar->add_node(
				array(
					'parent' => 'wprm-debug',
					'id'     => 'wprm-debug-empty',
					'title'  => __( 'No WPRM metadata output on this page', 'wp-recipe-maker' ),
				)
			);

			return;
		}

		foreach ( $metadata_outputs as $index => $metadata_output ) {
			$entry_id = 'wprm-debug-entry-' . $index;
			$panel_id = $entry_id . '-panel';
			$payload = wp_json_encode( $metadata_output['payload'], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES );
			$payload = $payload ? $payload : '{}';

			$actions = array(
				sprintf(
					'<a href="#" class="wprm-admin-bar-debug-action wprm-admin-bar-debug-action-copy" onclick="%s">%s</a>',
					esc_attr( self::get_copy_metadata_action( $index ) ),
					esc_html__( 'Copy JSON', 'wp-recipe-maker' )
				),
				sprintf(
					'<a href="%1$s" class="wprm-admin-bar-debug-action wprm-admin-bar-debug-action-validator" onclick="%2$s" target="_blank" rel="noopener noreferrer">%3$s</a>',
					esc_url( 'https://search.google.com/test/rich-results' ),
					esc_attr( self::get_validator_action( $index, 'rich-results' ) ),
					esc_html__( 'Rich Results', 'wp-recipe-maker' )
				),
				sprintf(
					'<a href="%1$s" class="wprm-admin-bar-debug-action wprm-admin-bar-debug-action-validator" onclick="%2$s" target="_blank" rel="noopener noreferrer">%3$s</a>',
					esc_url( 'https://validator.schema.org/' ),
					esc_attr( self::get_validator_action( $index, 'schema-validator' ) ),
					esc_html__( 'Schema Validator', 'wp-recipe-maker' )
				),
			);

			$wp_admin_bar->add_node(
				array(
					'parent' => 'wprm-debug',
					'id'     => $entry_id,
					'title'  => esc_html( $metadata_output['label'] ),
					'meta'   => array(
						'class' => 'wprm-admin-bar-debug-entry-node',
					),
				)
			);

			$wp_admin_bar->add_node(
				array(
					'parent' => $entry_id,
					'id'     => $panel_id,
					'title'  => '<div class="wprm-admin-bar-debug-panel"><div class="wprm-admin-bar-debug-entry-header">' . esc_html( $metadata_output['label'] ) . '</div><div class="wprm-admin-bar-debug-actions">' . implode( '', $actions ) . '</div><div class="wprm-admin-bar-debug-json"><pre>' . esc_html( $payload ) . '</pre></div></div>',
					'meta'   => array(
						'class' => 'wprm-admin-bar-debug-panel-node',
					),
				)
			);
		}
	}

	/**
	 * Get onclick action for validating metadata code.
	 *
	 * @since	10.3.0
	 * @param	int    $index Index of the metadata entry.
	 * @param	string $validator Validator to open.
	 */
	private static function get_validator_action( $index, $validator ) {
		return 'if ( window.WPRecipeMaker && window.WPRecipeMaker.debug ) { window.WPRecipeMaker.debug.prepareAdminBarValidator(' . intval( $index ) . ', ' . wp_json_encode( $validator ) . ', this); }';
	}

	/**
	 * Get onclick action for copying metadata JSON.
	 *
	 * @since	10.3.0
	 * @param	int $index Index of the metadata entry.
	 */
	private static function get_copy_metadata_action( $index ) {
		return 'return window.WPRecipeMaker && window.WPRecipeMaker.debug ? window.WPRecipeMaker.debug.copyAdminBarMetadata(' . intval( $index ) . ', this) : false;';
	}
}

WPRM_Admin_Bar::init();
