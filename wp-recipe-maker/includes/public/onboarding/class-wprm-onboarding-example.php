<?php
/**
 * The example recipe post: drawn in the site's theme, never stored.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/onboarding
 */

/**
 * The example (mockup c6a) and the picture of the goal on the start (c1c).
 *
 * The page is /?wprm_onboarding_example=1&_wpnonce=…, like the Template Editor's canvas: the
 * theme's styles, the site's name, a post title, the top-of-post buttons, a few lines standing in
 * for the story, and the recipe card. Nothing on it is stored:
 *
 * - the recipe is a WPRM_Recipe_Shell built from templates/admin/demo-recipe.json without the save
 *   sanitizer (which creates ingredient, unit and equipment terms for unknown names);
 * - changes made in the editor arrive as POST data (field wprm_example_recipe) and only replace
 *   text fields of that shell;
 * - the template, colour and buttons come from the query (WPRM_Onboarding_Look::apply_overrides()).
 *
 * tests/checks/onboarding-wordpress.php proves the database is unchanged after rendering it.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/onboarding
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Onboarding_Example {

	/**
	 * Nonce action of the page.
	 *
	 * @since 20.0.0
	 */
	const NONCE = 'wprm_onboarding_example';

	/**
	 * Register actions and filters.
	 *
	 * @since 20.0.0
	 */
	public static function init() {
		add_action( 'template_redirect', array( __CLASS__, 'maybe_page' ), 0 );
	}

	/**
	 * The demo recipe as editor data: what "Edit the example recipe" opens.
	 *
	 * @since 20.0.0
	 * @return array Recipe fields.
	 */
	public static function get_editor_recipe() {
		$json = self::read_demo();
		$tags = array();
		foreach ( isset( $json['tags'] ) && is_array( $json['tags'] ) ? $json['tags'] : array() as $taxonomy => $names ) {
			$tags[ $taxonomy ] = array();
			foreach ( (array) $names as $name ) {
				// The editor shows terms by name; there is no term on the site for them.
				$tags[ $taxonomy ][] = array(
					'term_id' => $name,
					'name' => $name,
				);
			}
		}
		$recipe = array_intersect_key( $json, array_flip( array( 'type', 'name', 'summary', 'servings', 'servings_unit', 'prep_time', 'cook_time', 'total_time', 'custom_time', 'custom_time_label', 'ingredients_flat', 'instructions_flat', 'equipment', 'notes', 'nutrition', 'cost' ) ) );
		$recipe['tags'] = $tags;
		$recipe['image_id'] = -1;
		$recipe['image_url'] = WPRM_URL . 'assets/images/demo-recipe.jpg';
		$recipe['author_display'] = 'disabled';
		return $recipe;
	}

	/**
	 * The demo recipe file.
	 *
	 * @since 20.0.0
	 * @return array
	 */
	private static function read_demo() {
		$json = json_decode( file_get_contents( WPRM_DIR . 'templates/admin/demo-recipe.json' ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- Local file.
		return is_array( $json ) ? $json : array();
	}

	/**
	 * The example recipe as a shell, with the person's unsaved changes.
	 *
	 * @since 20.0.0
	 * @param array|null $changes Editor data (only text fields are used), or null.
	 * @return WPRM_Recipe_Shell
	 */
	public static function get_recipe( $changes = null ) {
		$json = self::read_demo();
		$data = array(
			'id' => 'demo',
			'type' => 'food',
			'name' => isset( $json['name'] ) ? $json['name'] : '',
			'summary' => isset( $json['summary'] ) ? $json['summary'] : '',
			'servings' => isset( $json['servings'] ) ? $json['servings'] : 0,
			'servings_unit' => isset( $json['servings_unit'] ) ? $json['servings_unit'] : '',
			'prep_time' => isset( $json['prep_time'] ) ? $json['prep_time'] : 0,
			'cook_time' => isset( $json['cook_time'] ) ? $json['cook_time'] : 0,
			'total_time' => isset( $json['total_time'] ) ? $json['total_time'] : 0,
			'custom_time' => isset( $json['custom_time'] ) ? $json['custom_time'] : 0,
			'custom_time_label' => isset( $json['custom_time_label'] ) ? $json['custom_time_label'] : '',
			'tags' => isset( $json['tags'] ) ? $json['tags'] : array(),
			'equipment' => isset( $json['equipment'] ) ? $json['equipment'] : array(),
			'ingredients_flat' => isset( $json['ingredients_flat'] ) ? $json['ingredients_flat'] : array(),
			'instructions_flat' => isset( $json['instructions_flat'] ) ? $json['instructions_flat'] : array(),
			'notes' => isset( $json['notes'] ) ? $json['notes'] : '',
			'nutrition' => isset( $json['nutrition'] ) ? $json['nutrition'] : array(),
			'post_author' => get_current_user_id(),
			'author_display' => 'disabled',
		);

		if ( is_array( $changes ) ) {
			$data = array_merge( $data, self::clean_changes( $changes ) );
		}

		$data['ingredients'] = self::groups( 'ingredients', $data['ingredients_flat'] );
		$data['instructions'] = self::groups( 'instructions', $data['instructions_flat'] );
		$data['image_url'] = WPRM_URL . 'assets/images/demo-recipe.jpg';
		$data['pin_image_url'] = $data['image_url'];
		$data['parent_url'] = '#';
		$data['permalink'] = '#';
		// The Print Recipe button only shows with a print address: the example's goes nowhere, so
		// the buttons match the ones a real post gets (WPRM_SC_Print).
		$data['print_url'] = '#';
		$data['print_identifier'] = 'demo';
		$data['rating'] = array(
			'count' => 28,
			'total' => 129,
			'average' => 4.6,
		);

		$recipe = new WPRM_Recipe_Shell( $data );
		WPRM_Template_Shortcodes::set_current_recipe_shell( $recipe );
		return $recipe;
	}

	/**
	 * Text fields of editor data, cleaned. Nothing that would need a term, an image or a post.
	 *
	 * @since 20.0.0
	 * @param array $changes Editor data.
	 * @return array Fields.
	 */
	public static function clean_changes( $changes ) {
		$clean = array();
		$text = function( $value ) {
			return is_scalar( $value ) ? sanitize_text_field( (string) $value ) : '';
		};

		foreach ( array( 'name', 'servings_unit', 'custom_time_label' ) as $field ) {
			if ( isset( $changes[ $field ] ) ) {
				$clean[ $field ] = $text( $changes[ $field ] );
			}
		}
		foreach ( array( 'summary', 'notes' ) as $field ) {
			if ( isset( $changes[ $field ] ) && is_scalar( $changes[ $field ] ) ) {
				$clean[ $field ] = wp_kses_post( (string) $changes[ $field ] );
			}
		}
		foreach ( array( 'servings', 'prep_time', 'cook_time', 'total_time', 'custom_time' ) as $field ) {
			if ( isset( $changes[ $field ] ) && is_scalar( $changes[ $field ] ) ) {
				$clean[ $field ] = max( 0, floatval( str_replace( ',', '.', (string) $changes[ $field ] ) ) );
			}
		}
		if ( isset( $changes['tags'] ) && is_array( $changes['tags'] ) ) {
			$clean['tags'] = array();
			foreach ( array( 'course', 'cuisine', 'keyword' ) as $taxonomy ) {
				$terms = isset( $changes['tags'][ $taxonomy ] ) && is_array( $changes['tags'][ $taxonomy ] ) ? $changes['tags'][ $taxonomy ] : array();
				$clean['tags'][ $taxonomy ] = array_values( array_filter( array_map( function( $term ) use ( $text ) {
					return $text( is_array( $term ) && isset( $term['name'] ) ? $term['name'] : $term );
				}, $terms ) ) );
			}
		}
		if ( isset( $changes['ingredients_flat'] ) && is_array( $changes['ingredients_flat'] ) ) {
			$rows = array();
			foreach ( $changes['ingredients_flat'] as $uid => $row ) {
				if ( ! is_array( $row ) ) {
					continue;
				}
				$type = isset( $row['type'] ) && 'group' === $row['type'] ? 'group' : 'ingredient';
				$rows[] = array(
					'uid' => isset( $row['uid'] ) && is_numeric( $row['uid'] ) ? intval( $row['uid'] ) : $uid,
					'type' => $type,
					'amount' => $text( isset( $row['amount'] ) ? $row['amount'] : '' ),
					'unit' => $text( isset( $row['unit'] ) ? $row['unit'] : '' ),
					'name' => $text( isset( $row['name'] ) ? $row['name'] : '' ),
					'notes' => $text( isset( $row['notes'] ) ? $row['notes'] : '' ),
				);
			}
			$clean['ingredients_flat'] = $rows;
		}
		if ( isset( $changes['instructions_flat'] ) && is_array( $changes['instructions_flat'] ) ) {
			$rows = array();
			foreach ( $changes['instructions_flat'] as $row ) {
				if ( ! is_array( $row ) ) {
					continue;
				}
				$type = isset( $row['type'] ) && 'group' === $row['type'] ? 'group' : 'instruction';
				$rows[] = array(
					'type' => $type,
					'name' => $text( isset( $row['name'] ) ? $row['name'] : '' ),
					'text' => wp_kses_post( isset( $row['text'] ) && is_scalar( $row['text'] ) ? (string) $row['text'] : '' ),
				);
			}
			$clean['instructions_flat'] = $rows;
		}
		return $clean;
	}

	/**
	 * Groups of ingredients or instructions from a flat list, the way the sanitizer shapes them,
	 * without looking up or creating terms.
	 *
	 * @since 20.0.0
	 * @param string $field 'ingredients' or 'instructions'.
	 * @param array  $flat  Flat list.
	 * @return array Groups.
	 */
	private static function groups( $field, $flat ) {
		$groups = array();
		$current = array(
			'name' => '',
			$field => array(),
		);
		foreach ( (array) $flat as $row ) {
			if ( ! is_array( $row ) ) {
				continue;
			}
			if ( isset( $row['type'] ) && 'group' === $row['type'] ) {
				if ( $current[ $field ] || '' !== $current['name'] ) {
					$groups[] = $current;
				}
				$current = array(
					'name' => isset( $row['name'] ) ? $row['name'] : '',
					$field => array(),
				);
				continue;
			}
			unset( $row['type'] );
			if ( 'ingredients' === $field ) {
				$row = array_merge( array( 'amount' => '', 'unit' => '', 'name' => '', 'notes' => '', 'id' => 0 ), $row );
				unset( $row['converted'] );
			} else {
				$row = array_merge( array( 'name' => '', 'text' => '', 'image' => 0 ), $row );
				unset( $row['image_url'], $row['ingredients'] );
			}
			$current[ $field ][] = $row;
		}
		$groups[] = $current;
		return $groups;
	}

	/**
	 * Address of the page.
	 *
	 * @since 20.0.0
	 * @param array $args Query: title, template, accent, buttons.
	 * @return string Address.
	 */
	public static function get_url( $args = array() ) {
		return add_query_arg( array_merge( array(
			'wprm_onboarding_example' => '1',
			'_wpnonce' => wp_create_nonce( self::NONCE ),
		), $args ), home_url( '/' ) );
	}

	/**
	 * In the example frame, features where a reader writes to the site are off: ratings and
	 * analytics. The frame's own guard (templates/admin/onboarding-example-post.php) refuses any
	 * other request that could write, like a collection or a form.
	 *
	 * @since 20.0.0
	 */
	private static function reader_features_off() {
		add_filter( 'wprm_settings', function( $values ) {
			return array_merge( is_array( $values ) ? $values : array(), array(
				'features_user_ratings' => false,
				'features_comment_ratings' => false,
				'analytics_enabled' => false,
			) );
		}, 1001 );
		WPRM_Settings::reset_cache();
	}

	/**
	 * Output the example page when asked for, and stop.
	 *
	 * @since 20.0.0
	 */
	public static function maybe_page() {
		// phpcs:disable WordPress.Security.NonceVerification -- Checked below.
		if ( ! isset( $_GET['wprm_onboarding_example'] ) ) {
			return;
		}
		$nonce = isset( $_GET['_wpnonce'] ) ? sanitize_text_field( wp_unslash( $_GET['_wpnonce'] ) ) : '';
		if ( ! is_user_logged_in() || ! WPRM_Onboarding::can_use_home() || ! WPRM_Onboarding::can( 'create_recipes' ) || ! wp_verify_nonce( $nonce, self::NONCE ) ) {
			wp_die( esc_html__( 'This example is only shown inside WP Recipe Maker.', 'wp-recipe-maker' ), 403 );
		}

		$changes = null;
		if ( isset( $_POST['wprm_example_recipe'] ) && is_string( $_POST['wprm_example_recipe'] ) ) {
			$decoded = json_decode( wp_unslash( $_POST['wprm_example_recipe'] ), true ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Cleaned field by field in clean_changes().
			$changes = is_array( $decoded ) ? $decoded : null;
		}

		$look = WPRM_Onboarding_Look::get_current();
		foreach ( array( 'template', 'accent', 'buttons' ) as $key ) {
			if ( isset( $_GET[ $key ] ) ) {
				$look[ $key ] = sanitize_text_field( wp_unslash( $_GET[ $key ] ) );
			}
		}
		$title = isset( $_GET['title'] ) ? sanitize_text_field( wp_unslash( $_GET['title'] ) ) : '';
		// phpcs:enable WordPress.Security.NonceVerification

		// A WPRM Kitchen design can be previewed too (the look step after "Not now").
		$look = WPRM_Onboarding_Look::validate( $look, true );
		if ( is_wp_error( $look ) ) {
			$look = WPRM_Onboarding_Look::get_current();
			$look['buttons'] = (bool) $look['buttons'];
		}
		WPRM_Onboarding_Look::apply_overrides( $look );
		// The frame disables voting, but its read-only average should match the site.
		$counts_user_ratings = WPRM_Rating::counts_user_ratings();
		self::reader_features_off();

		// The look step after "Not now" shows the person's own recipe in this neutral post.
		$own_id = isset( $_GET['recipe'] ) ? absint( $_GET['recipe'] ) : 0;
		$own = $own_id && current_user_can( 'read_post', $own_id ) ? WPRM_Recipe_Manager::get_recipe( $own_id ) : false;

		// "Bring your recipes over": another plugin's recipe as it would be after converting.
		$import_uid = isset( $_GET['import'] ) ? sanitize_title( wp_unslash( $_GET['import'] ) ) : '';
		if ( ! $own && '' !== $import_uid ) {
			$source_id = isset( $_GET['source'] ) ? sanitize_text_field( wp_unslash( $_GET['source'] ) ) : '';
			$own = WPRM_Onboarding_Import::can_import() ? WPRM_Onboarding_Import::get_shell( $import_uid, $source_id, $counts_user_ratings ) : false;
			if ( ! $own ) {
				wp_die( esc_html__( 'This recipe cannot be found, or it was converted already.', 'wp-recipe-maker' ), 404 );
			}
		}

		$recipe = $own ? $own : self::get_recipe( $changes );
		$card = WPRM_Template_Manager::get_template( $recipe, 'single' );
		// Rendering the card lets go of the shell: without it again, the buttons would look up the
		// recipe "demo" (the Template Editor's demo recipe, with its video and no print address).
		if ( $recipe instanceof WPRM_Recipe_Shell ) {
			WPRM_Template_Shortcodes::set_current_recipe_shell( $recipe );
		}
		$snippet = $look['buttons'] ? WPRM_Template_Manager::get_template( $recipe, 'snippet' ) : '';
		$css = WPRM_Template_Manager::get_template_css( WPRM_Template_Manager::get_template_by_type( 'single' ) );
		if ( $snippet ) {
			$css .= WPRM_Template_Manager::get_template_css( WPRM_Template_Manager::get_template_by_type( 'snippet' ) );
		}
		$post_title = '' !== $title ? $title : ( $own ? $own->name() : __( 'The pizza we make on Fridays', 'wp-recipe-maker' ) );

		nocache_headers();
		header( 'X-Robots-Tag: noindex, nofollow' );
		if ( ! defined( 'DONOTCACHEPAGE' ) ) {
			define( 'DONOTCACHEPAGE', true );
		}
		send_frame_options_header();
		show_admin_bar( false );
		WPRM_Template_Canvas::limit_assets();

		$content_width = WPRM_Template_Canvas::get_content_width();
		$is_block_theme = function_exists( 'wp_is_block_theme' ) && wp_is_block_theme();
		$recipe_id = $recipe->id();
		require WPRM_DIR . 'templates/admin/onboarding-example-post.php';
		exit;
	}
}

WPRM_Onboarding_Example::init();
