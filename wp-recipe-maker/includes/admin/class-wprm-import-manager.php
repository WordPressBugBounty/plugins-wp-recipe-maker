<?php
/**
 * Responsible for handling the import of recipes from other sources.
 *
 * @link       https://bootstrapped.ventures
 * @since      1.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 */

/**
 * Responsible for handling the import of recipes from other sources.
 *
 * @since      1.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Import_Manager {

	/**
	 * Only to be enabled when debugging the import.
	 *
	 * @since    1.25.0
	 * @access   private
	 * @var      boolean    $debugging    Whether or not we are debugging the import.
	 */
	private static $debugging = false;

	/**
	 * Importers that can be used to import recipes from other sources.
	 *
	 * @since    1.0.0
	 * @access   private
	 * @var      array    $importers    Array containing all available importers.
	 */
	private static $importers = array();

	/**
	 * Register actions and filters.
	 *
	 * @since    1.0.0
	 */
	public static function init() {
		self::load_importers();
		add_action( 'admin_menu', array( __CLASS__, 'add_submenu_page' ), 16 );
		add_action( 'admin_post_wprm_check_imported_recipes', array( __CLASS__, 'form_check_imported_recipes' ) );

		add_action( 'wp_ajax_wprm_import_recipes', array( __CLASS__, 'ajax_import_recipes' ) );
	}

	/**
	 * Add the import submenu to the WPRM menu.
	 *
	 * @since    1.0.0
	 */
	public static function add_submenu_page() {
		add_submenu_page( 'wprecipemaker', __( 'Import Recipes', 'wp-recipe-maker' ), __( 'Import Recipes', 'wp-recipe-maker' ), WPRM_Settings::get( 'features_import_access' ), 'wprm_import_overview', array( __CLASS__, 'overview_page_template' ) );
		add_submenu_page( '', __( 'Import Recipes', 'wp-recipe-maker' ), __( 'Import Recipes', 'wp-recipe-maker' ), WPRM_Settings::get( 'features_import_access' ), 'wprm_import', array( __CLASS__, 'import_page_template' ) );
		add_submenu_page( '', __( 'Search Recipes', 'wp-recipe-maker' ), __( 'Search Recipes', 'wp-recipe-maker' ), WPRM_Settings::get( 'features_import_access' ), 'wprm_import_search', array( __CLASS__, 'import_search_page_template' ) );
		add_submenu_page( '', __( 'Importing Recipes', 'wp-recipe-maker' ), __( 'Importing Recipes', 'wp-recipe-maker' ), WPRM_Settings::get( 'features_import_access' ), 'wprm_importing', array( __CLASS__, 'importing_recipes' ) );
	}

	/**
	 * Get the template for the import overview page.
	 *
	 * @since    1.0.0
	 */
	public static function overview_page_template() {
		require_once( WPRM_DIR . 'templates/admin/menu/import/import-overview.php' );
	}

	/**
	 * Get the template for the import page.
	 *
	 * @since    1.0.0
	 */
	public static function import_page_template() {
		require_once( WPRM_DIR . 'templates/admin/menu/import/import-recipes.php' );
	}

	/**
	 * Get the template for the import search page.
	 *
	 * @since    1.10.0
	 */
	public static function import_search_page_template() {
		require_once( WPRM_DIR . 'templates/admin/menu/import/import-search.php' );
	}

	/**
	 * Get the template for the importing page.
	 *
	 * @since    1.18.0
	 */
	public static function importing_recipes() {
		if ( isset( $_POST['wprm_import_recipes'] ) && wp_verify_nonce( sanitize_key( $_POST['wprm_import_recipes'] ), 'wprm_import_recipes' ) ) { // Input var okay.
			$importer_uid = isset( $_POST['importer'] ) ? sanitize_title( wp_unslash( $_POST['importer'] ) ) : ''; // Input var okay.
			$recipes = isset( $_POST['recipes'] ) ? array_map( 'sanitize_text_field', wp_unslash( $_POST['recipes'] ) ) : array(); // Input var okay.

			$importer = self::get_importer( $importer_uid );

			if ( $importer && count( $recipes ) > 0 ) {
				// Only when debugging.
				if ( self::$debugging ) {
					$result = self::import_recipes( $importer, $recipes, wp_unslash( $_POST ) ); // Input var okay.
					WPRM_Debug::log( $result );
					die();
				}

				// Import recipes via AJAX.
				wp_localize_script( 'wprm-admin', 'wprm_import', array(
					'importer_uid' => $importer_uid,
					// Not slashed: the AJAX handler removes the slashes its own request adds, not these.
					'post_data' => wp_unslash( $_POST ), // Input var okay.
					'recipes' => $recipes,
				));

				require_once( WPRM_DIR . 'templates/admin/menu/import/importing.php' );
				return;
			}
		}
		?>
		<div class="wrap wprm-import">
			<h1><?php esc_html_e( 'Import recipes', 'wp-recipe-maker' ); ?></h1>
			<p class="wprm-import-error" role="alert"><?php esc_html_e( 'The import could not start. Choose a source and select at least one recipe again.', 'wp-recipe-maker' ); ?></p>
			<a class="button" href="<?php echo esc_url( admin_url( 'admin.php?page=wprm_import_overview' ) ); ?>"><?php esc_html_e( 'Back to import recipes', 'wp-recipe-maker' ); ?></a>
		</div>
		<?php
	}

	/**
	 * Parse ingredients submitted through AJAX.
	 *
	 * @since    1.7.0
	 */
	public static function ajax_import_recipes() {
		if ( check_ajax_referer( 'wprm', 'security', false ) ) {
			if ( current_user_can( WPRM_Settings::get( 'features_import_access' ) ) ) {
				$importer_uid = isset( $_POST['importer_uid'] ) ? sanitize_title( wp_unslash( $_POST['importer_uid'] ) ) : ''; // Input var okay.
				$post_data = isset( $_POST['post_data'] ) ? wp_unslash( $_POST['post_data'] ) : array(); // Input var okay.
				$recipes = isset( $_POST['recipes'] ) ? array_map( 'sanitize_text_field', wp_unslash( $_POST['recipes'] ) ) : array(); // Input var okay.

				$importer = self::get_importer( $importer_uid );

				$recipes_left = array();
				$recipes_imported = array();

				if ( $importer && count( $recipes ) > 0 ) {
					$recipes_left = $recipes;
					$recipes_imported = array_splice( $recipes_left, 0, 3 );

					$result = self::import_recipes( $importer, $recipes_imported, $post_data ); // Input var okay.

					if ( is_wp_error( $result ) ) {
						wp_send_json_error( array(
							'redirect' => add_query_arg( array( 'from' => $importer_uid, 'error' => rawurlencode( $result->get_error_message() ) ), admin_url( 'admin.php?page=wprm_import' ) ),
						) );
					}
				}

				wp_send_json_success( array(
					'post_data' => $post_data,
					'recipes_left' => $recipes_left,
					'recipes_imported' => $recipes_imported,
					// The legacy field lists attempted IDs, including skipped and empty records.
					'converted_count' => isset( $result ) ? count( $result ) : 0,
					// Since 20.0.0: recipes skipped because another request was converting them or
					// they were converted already.
					'recipes_skipped' => $recipes_imported ? self::$skipped : array(),
				) );
			}
		}

		wp_die();
	}

	/**
	 * Mark the recipes selected in the form as checked.
	 *
	 * @since    1.0.0
	 */
	public static function form_check_imported_recipes() {
		if ( isset( $_POST['wprm_check_imported_recipes'] ) && wp_verify_nonce( sanitize_key( $_POST['wprm_check_imported_recipes'] ), 'wprm_check_imported_recipes' ) ) { // Input var okay.
			$importer_uid = isset( $_POST['importer'] ) ? sanitize_title( wp_unslash( $_POST['importer'] ) ) : ''; // Input var okay.
			$recipes = isset( $_POST['recipes'] ) ? array_map( 'sanitize_text_field', wp_unslash( $_POST['recipes'] ) ) : array(); // Input var okay.

			foreach ( $recipes as $recipe_id ) {
				$uid = get_post_meta( $recipe_id, 'wprm_import_source', true );

				if ( $uid === $importer_uid ) {
					update_post_meta( $recipe_id, 'wprm_import_source', $uid . '-checked' );
				}
			}
		}
		wp_safe_redirect( admin_url( 'admin.php?page=wprm_import_overview' ) );
		exit();
	}

	/**
	 * Import recipes using the specified importer.
	 *
	 * @since    1.0.0
	 * @param		 object $importer Importer to use for importing.
	 * @param		 array  $recipes IDs of recipes to import.
	 * @param		 array  $post_data POST data passed along when submitting the form.
	 * @return   array|WP_Error IDs of the new WP Recipe Maker recipes by the other plugin's ID (since 20.0.0), or the first error.
	 */
	public static function import_recipes( $importer, $recipes, $post_data ) {
		// Reverse sort by ID to make sure multiple recipes in the same post are handled correctly.
		arsort( $recipes );
		$converted = array();
		self::$skipped = array();
		self::$unconfirmed = array();

		foreach ( $recipes as $import_recipe_id ) {
			// One conversion of a recipe at a time, from the import screen and from Home alike: a
			// recipe another request is converting right now, or one converted already, is skipped.
			// The lock lasts longer than a request can run (WPRM_Lock::IMPORT_EXPIRES).
			$import_recipe_id = self::canonical_recipe_id( $importer, $import_recipe_id );
			$lock = self::recipe_lock_name( $importer, $import_recipe_id );
			if ( ! WPRM_Lock::acquire( $lock, 0, WPRM_Lock::IMPORT_EXPIRES ) ) {
				self::$skipped[ $import_recipe_id ] = 'busy';
				continue;
			}

			try {
				if ( ! self::is_still_waiting( $importer, $import_recipe_id ) ) {
					self::$skipped[ $import_recipe_id ] = 'converted';
					continue;
				}

				$result = self::import_one_recipe( $importer, $import_recipe_id, $post_data );

				// The lock was lost while converting (it expired and another request took it):
				// what this request wrote can't be confirmed, so nothing more is done with it.
				if ( $result && ! is_wp_error( $result ) && ! WPRM_Lock::still_owned( $lock ) ) {
					self::$skipped[ $import_recipe_id ] = 'unconfirmed';
					self::$unconfirmed[ $import_recipe_id ] = $result;
					continue;
				}
			} finally {
				WPRM_Lock::release( $lock );
			}

			if ( is_wp_error( $result ) ) {
				return $result;
			}
			if ( $result ) {
				$converted[ $import_recipe_id ] = $result;
			}
		}

		if ( $converted ) {
			do_action( 'wprm_recipes_imported', $converted, $importer->get_uid() );
		}
		return $converted;
	}

	/**
	 * Recipes the last import_recipes() call skipped: other plugin's ID => 'busy' (another request
	 * is converting it), 'converted' (it was converted already) or 'unconfirmed' (written, but the
	 * lock was lost on the way, see $unconfirmed).
	 *
	 * @since 20.0.0
	 * @var array
	 */
	public static $skipped = array();

	/**
	 * Recipes the last import_recipes() call wrote but lost the lock for: other plugin's ID =>
	 * the WP Recipe Maker recipe it wrote.
	 *
	 * @since 20.0.0
	 * @var array
	 */
	public static $unconfirmed = array();

	/**
	 * The one form of a recipe ID of another plugin, so "012" and "12" are the same recipe.
	 *
	 * @since 20.0.0
	 * @param WPRM_Import $importer Importer.
	 * @param mixed       $id       ID in the other plugin.
	 * @return string
	 */
	public static function canonical_recipe_id( $importer, $id ) {
		$id = trim( (string) $id );
		if ( preg_match( '/^\d{1,19}$/', $id ) ) {
			$id = (string) intval( $id );
		}
		return $id;
	}

	/**
	 * Name of the lock held while one recipe of another plugin is converted.
	 *
	 * @since 20.0.0
	 * @param WPRM_Import $importer Importer.
	 * @param mixed       $id       ID in the other plugin.
	 * @return string
	 */
	public static function recipe_lock_name( $importer, $id ) {
		$id = self::canonical_recipe_id( $importer, $id );
		$uid = sanitize_key( $importer->get_uid() );
		return preg_match( '/^\d{1,19}$/', $id ) ? 'import_' . $uid . '_' . $id : 'import_' . $uid . '_' . md5( $id );
	}

	/**
	 * Whether a recipe of another plugin still waits to be converted. Only known for the
	 * importers that can describe a recipe; others are always converted as asked.
	 *
	 * @since 20.0.0
	 * @param WPRM_Import $importer Importer.
	 * @param string      $id       ID in the other plugin.
	 * @return bool
	 */
	private static function is_still_waiting( $importer, $id ) {
		if ( ! in_array( $importer->get_uid(), array( 'tasty', 'create', 'wpdelicious' ), true ) || ! class_exists( 'WPRM_Onboarding_Import' ) ) {
			return true;
		}
		return WPRM_Onboarding_Import::is_waiting( $importer, $id );
	}

	/**
	 * Convert one recipe. The caller holds its lock.
	 *
	 * @since 20.0.0
	 * @param WPRM_Import $importer         Importer.
	 * @param string      $import_recipe_id ID in the other plugin.
	 * @param array       $post_data        POST data passed along when submitting the form.
	 * @return int|false|WP_Error ID of the WP Recipe Maker recipe, false when the importer had nothing.
	 */
	private static function import_one_recipe( $importer, $import_recipe_id, $post_data ) {
		$imported_recipe = $importer->get_recipe( $import_recipe_id, $post_data );
		$imported_recipe = apply_filters( 'wprm_import_recipe_' . $importer->get_uid(), $imported_recipe, $import_recipe_id, $post_data );

		if ( is_wp_error( $imported_recipe ) ) {
			return $imported_recipe;
		}

		if ( $imported_recipe ) {
			$imported_recipe['import_source'] = $importer->get_uid();

			$recipe_id = isset( $imported_recipe['import_id'] ) ? intval( $imported_recipe['import_id'] ) : 0;
			$recipe = WPRM_Recipe_Sanitizer::sanitize( $imported_recipe );

			if ( $recipe_id && false !== get_post_type( $recipe_id ) ) {
				if ( WPRM_POST_TYPE !== get_post_type( $recipe_id ) ) {
					set_post_type( $recipe_id, WPRM_POST_TYPE );
				}
				$saved = WPRM_Recipe_Saver::update_recipe( $recipe_id, $recipe );

				if ( is_wp_error( $saved ) ) {
					return $saved;
				}
			} else {
				$save_error = null;
				$recipe_id = WPRM_Recipe_Saver::create_recipe( $recipe, $save_error );

				// Don't replace the original recipe with one whose fields weren't saved.
				if ( ! $recipe_id ) {
					return new WP_Error( 'wprm_recipe_not_created', __( 'The recipe could not be created. Try again in a moment.', 'wp-recipe-maker' ) );
				}
				if ( is_wp_error( $save_error ) ) {
					return $save_error;
				}
			}

			$result = $importer->replace_recipe( $import_recipe_id, $recipe_id, $post_data );

			if ( is_wp_error( $result ) ) {
				return $result;
			}
			return $recipe_id;
		}

		return false;
	}

	/**
	 * Get importer by UID.
	 *
	 * @since    1.0.0
	 * @param		 int $uid UID of the importer.
	 */
	public static function get_importer( $uid ) {
		if ( ! self::$importers ) {
			self::load_importers();
		}

		$importer = false;
		foreach ( self::$importers as $possible_importer ) {
			if ( sanitize_title( $possible_importer->get_uid() ) === $uid ) {
				$importer = $possible_importer;
			}
		}

		return $importer;
	}

	/**
	 * Get recipes that were imported by a specific importer.
	 *
	 * @since    1.0.0
	 * @param		 int     $uid UID of the importer.
	 * @param		 boolean $exclude_checked Whether to exclude recipes that have already been checked.
	 */
	public static function get_imported_recipes( $uid, $exclude_checked = false ) {
		$args = array(
			'post_type' => WPRM_POST_TYPE,
			'post_status' => 'any',
			'orderby' => 'date',
			'order' => 'DESC',
			'meta_key' => 'wprm_import_source',
			'nopaging' => true,
		);

		if ( $exclude_checked ) {
			$args['meta_value'] = $uid;
		} else {
			$args['meta_value'] = array( $uid, $uid . '-checked' );
			$args['meta_compare'] = 'IN';
		}

		$query = new WP_Query( $args );

		if ( $query->have_posts() ) {
			return $query->posts;
		} else {
			return array();
		}
	}

	/**
	 * All importers.
	 *
	 * @since 20.0.0
	 * @return WPRM_Import[]
	 */
	public static function get_importers() {
		if ( ! self::$importers ) {
			self::load_importers();
		}
		return self::$importers;
	}

	/**
	 * Load all available importers from the /includes/admin/import directory.
	 *
	 * @since    1.0.0
	 */
	private static function load_importers() {
		$directories = apply_filters( 'wprm_importer_directories', array( WPRM_DIR . 'includes/admin/import' ) );
		$importers = array();
    
		foreach( $directories as $dir ) {
			if ( $handle = opendir( $dir ) ) {
				while ( false !== ( $file = readdir( $handle ) ) ) {
					preg_match( '/^class-wprm-import-(.*?).php/', $file, $match );
					if ( isset( $match[1] ) ) {
						require_once( $dir . '/' . $match[0] );
						$class_name = 'WPRM_Import_' . ucfirst( strtolower( $match[1] ) );
						$importers[] = new $class_name();
					}
				}
			}
		}
		self::$importers = $importers;
	}
}

WPRM_Import_Manager::init();
