<?php
/**
 * Handle the recipe printing.
 *
 * @link       https://bootstrapped.ventures
 * @since      1.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Handle the recipe printing.
 *
 * @since      1.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Print {
	/** @var array Public post contexts carried by dedicated PDF tickets, for this request only. */
	private static $public_render_contexts = array();
	/** @var bool Public post parameters apply only to individual recipe print pages. */
	private static $single_recipe_context = true;
	/** @var array Visible recipe IDs per visitor and parent post, for this request only. */
	private static $parent_content_recipe_ids = array();

	/**
	 * Parent posts being rendered for the check right now, by cache key.
	 *
	 * @since    20.0.0
	 * @access   private
	 * @var      array $parent_content_checking Cache keys of checks in progress.
	 */
	private static $parent_content_checking = array();

	/**
	 * Register actions and filters.
	 *
	 * @since    1.0.0
	 */
	public static function init() {
		add_action( 'init', array( __CLASS__, 'print_page' ) );

		add_filter( 'wprm_print_output', array( __CLASS__, 'output_first' ), 1, 2 );
		add_filter( 'wprm_print_output', array( __CLASS__, 'output_last' ), 999, 2 );
	}

	/**
	 * Get the print slug.
	 *
	 * @since	6.1.0
	 */
	public static function slug() {
		$slug = WPRM_Settings::get( 'print_slug' );

		if ( ! $slug ) {
			$slug = WPRM_Settings::get_default( 'print_slug' );
		}

		return $slug;
	}

	/**
	 * Get a safe identifier for a recipe print URL.
	 *
	 * Slugs are only used when they uniquely identify the intended recipe after
	 * applying the same optional wprm- prefix normalization as the print resolver.
	 *
	 * @since	10.8.2
	 * @param	int    $recipe_id Recipe ID.
	 * @param	string $slug      Stored recipe slug.
	 */
	public static function get_recipe_identifier( $recipe_id, $slug ) {
		$recipe_id = intval( $recipe_id );
		$slug = trim( (string) $slug );

		// Remove optional wprm- prefix, as is done for generated print URLs.
		if ( 0 === strpos( $slug, 'wprm-' ) ) {
			$slug = substr( $slug, 5 );
		}

		if ( ! $slug ) {
			return $recipe_id;
		}

		// Numeric identifiers are resolved as recipe IDs before trying a slug lookup.
		if ( '' . intval( $slug ) === $slug && WPRM_POST_TYPE === get_post_type( intval( $slug ) ) && $recipe_id !== intval( $slug ) ) {
			return $recipe_id;
		}

		$matching_recipe_ids = self::get_recipe_ids_by_slug( $slug );

		return 1 === count( $matching_recipe_ids ) && $recipe_id === $matching_recipe_ids[0] ? $slug : $recipe_id;
	}

	/**
	 * Get the global print access setting.
	 *
	 * @since	10.6.0
	 */
	public static function access() {
		$access = WPRM_Settings::get( 'print_access' );

		if ( ! in_array( $access, array( 'everyone', 'logged_in', 'administrators', 'disabled' ), true ) ) {
			$access = WPRM_Settings::get_default( 'print_access' );
		}

		return $access ? $access : 'everyone';
	}

	/**
	 * Check if the current visitor can access print functionality.
	 *
	 * @since	10.6.0
	 */
	public static function has_access() {
		$access = self::access();
		$has_access = true;

		if ( 'disabled' === $access ) {
			$has_access = false;
		} elseif ( 'logged_in' === $access && ! is_user_logged_in() ) {
			$has_access = false;
		} elseif ( 'administrators' === $access && ! current_user_can( 'administrator' ) ) {
			$has_access = false;
		}

		return apply_filters( 'wprm_print_has_access', $has_access, $access );
	}

	/**
	 * Check if someone is trying to reach the print page.
	 *
	 * @since    1.3.0
	 */
	public static function print_page() {
		$request_uri = isset( $_SERVER['REQUEST_URI'] ) ? wp_unslash( $_SERVER['REQUEST_URI'] ) : '';
		preg_match( '/[\/\?]' . self::slug() . '[\/=](.+?)(\/)?$/', $request_uri, $print_url ); // Input var okay.
		$print_query = isset( $print_url[1] ) ? $print_url[1] : '';

		// Get individual print args.
		$print_query = str_ireplace( '?', '/', $print_query );
		$print_query = str_ireplace( '&', '/', $print_query );
		$print_args = $print_query ? explode( '/', $print_query ) : array();

		// Backwards compatibility with old /wprm_print/123 URL
		if ( $print_args && '' . intval( $print_args[0] ) === $print_args[0] ) {
			$print_args = array_merge(
				array( 'recipe' ),
				$print_args
			);
		}

		// Assume we're printing a single recipe if only 1 argument is set.
		$print_arg_options = apply_filters( 'wprm_print_arg_options', array( 'recipe', 'recipes', 'collection', 'shopping-list' ) );
		if ( $print_args && ! in_array( $print_args[0], $print_arg_options ) ) {
			$print_args = array_merge(
				array( 'recipe' ),
				$print_args
			);
		}

		if ( $print_args && 1 <= count( $print_args ) && $print_args[0] ) {
			// Print permissions can change between requests and depend on the visitor.
			// Do this before redirects too, so neither access nor denials are cached.
			if ( ! defined( 'DONOTCACHEPAGE' ) ) {
				define( 'DONOTCACHEPAGE', true );
			}
			nocache_headers();
			header( 'Cache-Control: no-cache, must-revalidate, max-age=0, no-store, private' );

			if ( ! self::has_access() ) {
				wp_redirect( home_url() );
				exit();
			}

			WPRM_Context::set( 'print' );
			self::$single_recipe_context = 'recipe' === $print_args[0];

			// Convert slug to ID if we're printing a single recipe.
			if ( 'recipe' === $print_args[0] && 'slug' === WPRM_Settings::get( 'print_recipe_identifier' ) ) {
				// Don't do anything if it's actually an ID. Unless that ID is not actually a recipe.
				if ( '' . intval( $print_args[1] ) !== $print_args[1] || WPRM_POST_TYPE !== get_post_type( intval( $print_args[1] ) ) ) {
					$recipe = self::get_recipe_post_by_slug( $print_args[1] );

					if ( $recipe ) {
						$print_args[1] = $recipe->ID;
					}
				}
			}

			// Get assets to output while making sure nothing gets output yet.
			ob_start();
			$output = apply_filters( 'wprm_print_output', array(
				'type' => false,
				'assets' => array(),
				'recipe_ids' => array(),
			), $print_args );
			$prevent_from_getting_output = ob_get_contents();
			ob_end_clean();

			if ( $output && $output['type'] ) {
				// Prevent WP Rocket lazy image loading on print page.
				add_filter( 'do_rocket_lazyload', '__return_false' );

				// Prevent Avada lazy image loading on print page.
				if ( class_exists( 'Fusion_Images' ) && property_exists( 'Fusion_Images', 'lazy_load' ) ) {
					Fusion_Images::$lazy_load = false;
				}

				// Allow overriding of template file.
				$print_file = apply_filters( 'wprm_print_output_template_file', apply_filters( 'wprm_print_file', WPRM_DIR . 'templates/public/print.php' ), $output, $print_args );

				// Load print template file.
				header( 'HTTP/1.1 200 OK' );
				require( $print_file );

				// No flush() here: it sends headers early (mod_php, and PHP-FPM since PHP 8.4), which
				// breaks output buffer callbacks that still set headers. Exit flushes all buffers.
				exit;
			} else {
				// Redirect to homepage.
				wp_redirect( home_url() );
				exit();
			}
		}
	}

	/**
	 * Get a recipe post by its print URL slug.
	 *
	 * @since	10.6.2
	 * @param	string $slug Slug from the print URL.
	 */
	private static function get_recipe_post_by_slug( $slug ) {
		$slug = trim( (string) $slug );

		if ( ! $slug ) {
			return false;
		}

		// Test with wprm- prefix first, as that could have been removed.
		$recipe_slugs = array_values( array_unique( array(
			'wprm-' . $slug,
			$slug,
		) ) );

		foreach ( $recipe_slugs as $recipe_slug ) {
			$recipe = get_page_by_path( $recipe_slug, OBJECT, WPRM_POST_TYPE );

			if ( $recipe ) {
				return $recipe;
			}

			$recipes = get_posts( array(
				'name'                   => $recipe_slug,
				'post_type'              => WPRM_POST_TYPE,
				'post_status'            => 'any',
				'numberposts'            => 1,
				'orderby'                => 'ID',
				'order'                  => 'ASC',
				'suppress_filters'       => true,
				'cache_results'          => false,
				'no_found_rows'          => true,
				'update_post_meta_cache' => false,
				'update_post_term_cache' => false,
			) );

			if ( ! empty( $recipes ) ) {
				return $recipes[0];
			}
		}

		return false;
	}

	/**
	 * Get recipe IDs matching a print URL slug.
	 *
	 * @since	10.8.2
	 * @param	string $slug Slug from the print URL.
	 */
	private static function get_recipe_ids_by_slug( $slug ) {
		static $recipe_ids_by_slug = array();

		$slug = trim( (string) $slug );

		if ( isset( $recipe_ids_by_slug[ $slug ] ) ) {
			return $recipe_ids_by_slug[ $slug ];
		}

		$recipe_ids = array();
		$recipe_slugs = array_values( array_unique( array(
			'wprm-' . $slug,
			$slug,
		) ) );

		$recipes = get_posts( array(
			'post_name__in'          => $recipe_slugs,
			'post_type'              => WPRM_POST_TYPE,
			'post_status'            => 'any',
			'numberposts'            => 2,
			'fields'                 => 'ids',
			'orderby'                => 'ID',
			'order'                  => 'ASC',
			'suppress_filters'       => true,
			'no_found_rows'          => true,
			'update_post_meta_cache' => false,
			'update_post_term_cache' => false,
		) );

		foreach ( $recipes as $recipe ) {
			$recipe_ids[] = intval( is_object( $recipe ) ? $recipe->ID : $recipe );
		}

		$recipe_ids_by_slug[ $slug ] = array_values( array_unique( $recipe_ids ) );

		return $recipe_ids_by_slug[ $slug ];
	}

	/**
	 * Get output for the print page with high priority.
	 *
	 * @since    6.1.0
	 * @param	array $output 	Current output for the print page.
	 * @param	array $args	 	Arguments for the print page.
	 */
	public static function output_first( $output, $args ) {
		$is_pdf_download_page = apply_filters( 'wprm_print_is_pdf_download_page', false, $args );

        // Direct print documents bypass wp_enqueue_scripts and its localization.
        $output['assets'][] = array(
            'type' => 'custom',
            'html' => '<script>var wprm_public = ' . wp_json_encode( WPRM_Assets::localize_public(), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT ) . ';</script>',
        );
		// Default assets to load.
		$output['assets'][] = array(
			'type' => 'css',
			'url' => WPRM_URL . 'dist/public-' . WPRM_Settings::get( 'recipe_template_mode' ) . '.css',
			'version' => WPRM_VERSION,
		);
		$output['assets'][] = array(
			'type' => 'css',
			'url' => WPRM_URL . 'dist/print.css',
			'version' => WPRM_VERSION,
		);
		$output['assets'][] = array(
			'type' => 'js',
			'url' => WPRM_URL . 'dist/print.js',
			'version' => WPRM_VERSION,
		);
		$output['assets'][] = array(
			'type' => 'custom',
			'html' => '<style>' . WPRM_Assets::get_custom_css( 'print' ) . '</style>',
		);
		$output['assets'][] = array(
			'type' => 'custom',
			'html' => self::print_accent_color_styling(),
		);
		$output['assets'][] = array(
			'type' => 'custom',
			'html' => '<script>var wprm_print_settings = ' . wp_json_encode( array(
				'print_remove_links' => WPRM_Settings::get( 'print_remove_links' ),
				'print_new_tab' => WPRM_Settings::get( 'print_new_tab' ),
				'pdf_download_enabled' => WPRM_Settings::get( 'pdf_download_enabled' ),
				'utilities_endpoint' => rtrim( get_rest_url( null, 'wp-recipe-maker/v1/utilities' ), '/' ),
				'nonce' => wp_create_nonce( 'wprm' ),
				'auto_pdf_download' => $is_pdf_download_page,
				'texts' => self::print_page_texts(),
				// Remembered choices are per site: sites in subfolders of one host share the browser's storage.
				'site' => (string) wp_parse_url( home_url( '/' ), PHP_URL_PATH ),
			) ) . ';</script>',
		);

		if ( WPRM_Settings::get( 'print_recipe_page_break' ) ) {
			$output['assets'][] = array(
				'type' => 'custom',
				'html' => '<style>@media print { .wprm-print-recipe + .wprm-print-recipe { page-break-before: always; } }</style>',
			);
		}

		// Printing a single recipe.
		if ( 'recipe' === $args[0] ) {
			$recipe_id = intval( $args[1] );

			if ( WPRM_POST_TYPE === get_post_type( $recipe_id ) ) {
				$recipe = self::get_recipe( $recipe_id );

				if ( ! $recipe ) {
					return $output;
				}

				// Get template to output.
				$template = false;
				if ( isset( $args[2] ) ) {
					$template_slug = sanitize_key( $args[2] );
					$template = WPRM_Template_Manager::get_template_by_slug( $template_slug );
				}

				// Use default print template if no specific template set.
				if ( ! $template ) {
					$template = WPRM_Template_Manager::get_template_by_type( 'print', $recipe->type() );
				}

				// Add styling for this recipe's print template.
				$output['assets'][] = array(
					'type' => 'custom',
					'html' => '<style type="text/css">' . WPRM_Template_Manager::get_template_css( $template ) . '</style>',
				);

				// Add options to header.
				$output['header'] = self::print_header_images( $recipe );
				$output['type'] = 'recipe';
				$output['recipe'] = $recipe;
				$output['template'] = $template['slug'];
				$output['recipe_ids'][] = $recipe_id;
				$output['title'] = $recipe->name() . ' - ' . get_bloginfo( 'name' );
				$output['url'] = self::recipe_permalink( $recipe );
				$output['html'] = '<div id="wprm-print-recipe-0" data-recipe-id="' . $recipe_id . '" class="wprm-print-recipe wprm-print-recipe-' . $recipe_id . '"  data-servings="' . esc_attr( $recipe->servings() ) . '">' . WPRM_Template_Manager::get_template( $recipe, 'print', $template['slug'] ) . '</div>';
			}
		}

		// Printing a list of recipes.
		if ( 'recipes' === $args[0] ) {
			$recipes = array();
			$recipe_ids = isset( $args[1] ) ? self::decode_ids( $args[1] ) : array();

			if ( $recipe_ids ) {
				$all_recipes = array();
				for ( $i = 0; $i < count( $recipe_ids ); $i += 2 ) {
					// Servings passed along as large number to support decimals.
					$servings_passed = floatval( $recipe_ids[ $i + 1 ] );
					$servings = $servings_passed / pow( 10, 6 );

					// Prevent most backwards compatibility issues.
					if ( $servings_passed < 100 ) {
						$servings = $servings_passed;
					}

					$all_recipes[] = array(
						'id' => intval( $recipe_ids[ $i ] ),
						'servings' => $servings,
					);
				}
	
				// Maybe remove duplicates.
				if ( WPRM_Settings::get( 'recipe_collections_print_recipes_multiple_times' ) ) {
					$unique_recipes = $all_recipes;
				} else {
					$serialized = array_map( 'serialize', $all_recipes );
					$unique = array_unique( $serialized );
					$unique_recipes = array_intersect_key( $all_recipes, $unique );
				}

				// Get template to output.
				$custom_template = false;
				if ( isset( $args[2] ) ) {
					$template_slug = sanitize_key( $args[2] );
					$custom_template = WPRM_Template_Manager::get_template_by_slug( $template_slug );
				}

				if ( $custom_template ) {
					// Add styling for this recipe's print template.
					$output['assets'][] = array(
						'type' => 'custom',
						'html' => '<style type="text/css">' . WPRM_Template_Manager::get_template_css( $custom_template ) . '</style>',
					);
				}

				$uid = 1;
				$output['html'] = '';
				$template_styles_added = array();
				foreach ( $unique_recipes as $unique_recipe ) {
					if ( WPRM_POST_TYPE === get_post_type( $unique_recipe['id'] ) ) {
						$recipe = self::get_recipe( $unique_recipe['id'] );
	
						if ( ! $recipe ) {
							continue;
						}
	
						$recipes[] = array(
							'id' => $uid,
							'recipe_id' => $unique_recipe['id'],
							'original_servings' => $recipe->servings(),
							'servings' => 0 < $unique_recipe['servings'] ? $unique_recipe['servings'] : $recipe->servings(),
						);
	
						// Add styling for this recipe's print template, once for recipes that share it.
						if ( ! $custom_template ) {
							$template_styles = WPRM_Template_Manager::get_template_styles( $recipe, 'print-collection' );

							if ( ! in_array( $template_styles, $template_styles_added, true ) ) {
								$template_styles_added[] = $template_styles;
								$output['assets'][] = array(
									'type' => 'custom',
									'html' => $template_styles,
								);
							}
						}
						$recipe_template = WPRM_Template_Manager::get_template( $recipe, 'print-collection', $custom_template ? $custom_template['slug'] : false );

						// Update ID for adjustable servings.
						$recipe_template = str_replace( 'wprm-recipe-servings-' . $unique_recipe['id'], 'wprm-recipe-servings-' . $uid, $recipe_template );
						$recipe_template = str_replace( 'wprm-recipe-servings-unit-' . $unique_recipe['id'], 'wprm-recipe-servings-unit-' . $uid, $recipe_template );
						$recipe_template = str_replace( 'wprm-nutrition-portions-' . $unique_recipe['id'], 'wprm-nutrition-portions-' . $uid, $recipe_template );
						$recipe_template = str_replace( 'wprm-recipe-adjustable-servings-' . $unique_recipe['id'] . '-container', 'wprm-recipe-adjustable-servings-' . $uid . '-container', $recipe_template );
						$recipe_template = str_replace( 'wprm-recipe-advanced-servings-' . $unique_recipe['id'] . '-container', 'wprm-recipe-advanced-servings-' . $uid . '-container', $recipe_template );

						// Update ID for linked ingriedents.
						$recipe_template = str_replace( 'wprm-recipe-instruction-ingredient-' . $unique_recipe['id'] . '-', 'wprm-recipe-instruction-ingredient-' . $uid . '-', $recipe_template );
						$recipe_template = str_replace( 'wprm-inline-ingredient-' . $unique_recipe['id'] . '-', 'wprm-inline-ingredient-' . $uid . '-', $recipe_template );

						$output['html'] .= '<div id="wprm-print-recipe-' . $uid . '" data-original-recipe-id="' . $unique_recipe['id'] . '" data-recipe-id="' . $uid . '" class="wprm-print-recipe wprm-print-recipe-' . $uid . '" data-servings="' . esc_attr( $recipe->servings() ) . '">' . $recipe_template . '</div>';
						$output['recipe_ids'][] = $unique_recipe['id'];
						$uid++;
					}
				}
			}

			// Only claim the page if a recipe was found, so invalid links redirect like single recipes do.
			if ( $recipes ) {
				// Add options to header.
				$output['header'] = self::print_header_images();
				$output['type'] = 'recipes';
				$output['recipes'] = $recipes;
			}
		}

		return $output;
	}

	/**
	 * Get custom styling for the print accent color.
	 *
	 * @since    6.1.0
	 */
	public static function print_accent_color_styling() {
		$output = '';
		$color = WPRM_Settings::get( 'print_accent_color' );
		$color_default = WPRM_Settings::get_default( 'print_accent_color' );

		if ( $color !== $color_default ) {
			$output .= '<style>';
			$output .= ' :root { --wprm-print-accent: ' . $color . '; }';
			$output .= ' #wprm-print-button-print { border-color: ' . $color . ' !important; background-color: ' . $color . ' !important; }';
			$output .= ' .wprm-print-toggle:checked + label:before { border-color: ' . $color . ' !important; background: ' . $color . ' !important; }';
			$output .= ' .wprm-print-option-container a.wprm-print-option { border-color: ' . $color . ' !important; }';
			$output .= ' .wprm-print-option-container a.wprm-print-option.option-active { background-color: ' . $color . ' !important; }';
			$output .= '</style>';
		}

		return $output;
	}

	/**
	 * Visitor-facing texts the print page script needs.
	 *
	 * @since    20.0.0
	 */
	public static function print_page_texts() {
		return array(
			'include' => __( 'Include', 'wp-recipe-maker' ),
			'servings' => __( 'Servings', 'wp-recipe-maker' ),
			'units' => __( 'Units', 'wp-recipe-maker' ),
			'size' => __( 'Text size', 'wp-recipe-maker' ),
			'options' => __( 'Options', 'wp-recipe-maker' ),
			'done' => __( 'Done', 'wp-recipe-maker' ),
			'email_me_failed' => __( 'The form could not be opened. Please try again later.', 'wp-recipe-maker' ),
			/* translators: %s: what the recipe is printed with, like "8 servings · Metric". */
			'printing_with' => __( 'Printing with: %s', 'wp-recipe-maker' ),
		);
	}

	/**
	 * The mail link of the Email Link button: this print page's address, with the recipe name as subject.
	 *
	 * @since    20.0.0
	 * @param    string $subject Subject of the mail, the recipe name.
	 */
	public static function email_link( $subject ) {
		$url = self::current_url();
		$body = $subject ? $subject . "\n" . $url : $url;

		return 'mailto:?subject=' . rawurlencode( $subject ) . '&body=' . rawurlencode( $body );
	}

	/**
	 * Address of the page being shown: the site's own scheme and host, with the path and query asked for.
	 *
	 * @since    20.0.0
	 */
	public static function current_url() {
		$home = wp_parse_url( home_url() );
		$scheme = isset( $home['scheme'] ) ? $home['scheme'] : ( is_ssl() ? 'https' : 'http' );
		$host = isset( $home['host'] ) ? $home['host'] : '';
		$port = isset( $home['port'] ) ? ':' . $home['port'] : '';
		$uri = isset( $_SERVER['REQUEST_URI'] ) ? wp_unslash( $_SERVER['REQUEST_URI'] ) : '/'; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized

		return esc_url_raw( $scheme . '://' . $host . $port . $uri );
	}

	/**
	 * Whether a QR code gets printed for this recipe, as output_last() decides it.
	 *
	 * @since    20.0.0
	 * @param    mixed $recipe Recipe getting printed, false when printing several.
	 */
	public static function prints_qr_code( $recipe ) {
		if ( ! $recipe || ! WPRM_Settings::get( 'print_qr_code' ) ) {
			return false;
		}

		return self::recipe_permalink( $recipe ) || WPRM_Settings::get( 'print_qr_code_use_homepage' );
	}

	/**
	 * The "Email Me" button of the print page: opens the "Email me this recipe" form of Email Collection.
	 *
	 * Only where that form can really be used: the setting is on, a single recipe is printed and the
	 * place asks this visitor for this recipe (the same checks as its own route).
	 *
	 * @since    20.0.0
	 * @param    array $output Print page output.
	 */
	public static function email_me_button( $output ) {
		if ( ! WPRM_Settings::get( 'print_email_me_button' ) || ! isset( $output['type'] ) || 'recipe' !== $output['type'] || empty( $output['recipe'] ) ) {
			return '';
		}

		if ( ! class_exists( 'WPRM_Email_Collection' ) || ! class_exists( 'WPRM_Email_Collection_Recipe_Email' ) ) {
			return '';
		}

		if ( ! WPRM_Email_Collection::page_offers_prompt() || ! WPRM_Email_Collection::is_place_active( WPRM_Email_Collection_Recipe_Email::PLACEMENT ) ) {
			return '';
		}

		$recipe_id = $output['recipe']->id();
		// The post the recipe was printed from, as the print link carries it. The route checks it again.
		$post_id = isset( $_GET['wprm_public_post'] ) ? absint( wp_unslash( $_GET['wprm_public_post'] ) ) : 0; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$source = WPRM_Email_Collection::resolve_source( $recipe_id, $post_id );

		if ( is_wp_error( $source ) ) {
			return '';
		}

		return '<button type="button" id="wprm-print-button-email-me" class="wprm-print-button" data-recipe-id="' . esc_attr( $recipe_id ) . '" data-post-id="' . esc_attr( $post_id ) . '" aria-haspopup="dialog">' . esc_html( __( 'Email Me', 'wp-recipe-maker' ) ) . '</button>';
	}

	/**
	 * Get print header image toggles.
	 *
	 * @since    6.1.0
	 * @param	mixed $recipe Recipe getting printed.
	 */
	public static function print_header_images( $recipe = false ) {
		$header = '';

		// QR code toggle. Only where a QR code gets printed: a single recipe with a page to link to (see output_last()).
		if ( WPRM_Settings::get( 'print_qr_code' ) && WPRM_Settings::get( 'print_qr_code_toggle' ) && self::prints_qr_code( $recipe ) ) {
			$header .= '<div class="wprm-print-toggle-container">';
			$header .= '<input type="checkbox" id="wprm-print-toggle-qr" class="wprm-print-toggle" value="1" checked="checked"/><label for="wprm-print-toggle-qr">' . __( 'QR Code', 'wp-recipe-maker' ) . '</label>';
			$header .= '</div>';
		}

		// Recipe image toggle.
		if ( false === $recipe || $recipe->image() ) {
			$checked = WPRM_Settings::get( 'print_show_recipe_image' ) ? 'checked="checked"' : '';

			$header .= '<div class="wprm-print-toggle-container">';
			$header .= '<input type="checkbox" id="wprm-print-toggle-recipe-image" class="wprm-print-toggle" value="1" ' . $checked . '/><label for="wprm-print-toggle-recipe-image">' . __( 'Recipe Image', 'wp-recipe-maker' ) . '</label>';
			$header .= '</div>';
		}

		// Equipment toggle.
		if ( false === $recipe || $recipe->equipment() ) {
			$checked = WPRM_Settings::get( 'print_show_equipment' ) ? ' checked="checked"' : '';

			$header .= '<div class="wprm-print-toggle-container">';
			$header .= '<input type="checkbox" id="wprm-print-toggle-recipe-equipment" class="wprm-print-toggle" value="1" ' . $checked . '/><label for="wprm-print-toggle-recipe-equipment">' . __( 'Equipment', 'wp-recipe-maker' ) . '</label>';
			$header .= '</div>';
		}

		// Ingredient images toggle.
		$has_ingredient_images = false;
		$ingredients_flat = $recipe ? $recipe->ingredients_flat() : array();

		foreach( $ingredients_flat as $ingredient ) {
			if ( isset( $ingredient['id'] ) && $ingredient['id'] ) {
				$image_id = intval( get_term_meta( $ingredient['id'], 'wprmp_ingredient_image_id', true ) );

				if ( $image_id ) {
					$has_ingredient_images = true;
					break;
				}
			}
		}

		if ( false === $recipe || $has_ingredient_images ) {
			$checked = WPRM_Settings::get( 'print_show_ingredient_images' ) ? ' checked="checked"' : '';

			$header .= '<div class="wprm-print-toggle-container">';
			$header .= '<input type="checkbox" id="wprm-print-toggle-recipe-ingredient-media" class="wprm-print-toggle" value="1" ' . $checked . '/><label for="wprm-print-toggle-recipe-ingredient-media">' . __( 'Ingredient Images', 'wp-recipe-maker' ) . '</label>';
			$header .= '</div>';
		}

		// Instruction images toggle.
		$has_instructions_media = false;
		$instructions_flat = $recipe ? $recipe->instructions_flat() : array();

		foreach( $instructions_flat as $instruction ) {
			if ( isset( $instruction['image'] ) && $instruction['image'] || ( isset( $instruction['video'] ) && isset( $instruction['video']['type'] ) && in_array( $instruction['video']['type'], array( 'upload', 'embed' ) ) ) ) {
				$has_instructions_media = true;
				break;
			}
		}

		if ( false === $recipe || $has_instructions_media ) {
			$checked = WPRM_Settings::get( 'print_show_instruction_images' ) ? ' checked="checked"' : '';

			$header .= '<div class="wprm-print-toggle-container">';
			$header .= '<input type="checkbox" id="wprm-print-toggle-recipe-instruction-media" class="wprm-print-toggle" value="1" ' . $checked . '/><label for="wprm-print-toggle-recipe-instruction-media">' . __( 'Instruction Images', 'wp-recipe-maker' ) . '</label>';
			$header .= '</div>';
		}

		// Recipe notes toggle.
		if ( false === $recipe || $recipe->notes() ) {
			$checked = WPRM_Settings::get( 'print_show_notes' ) ? ' checked="checked"' : '';

			$header .= '<div class="wprm-print-toggle-container">';
			$header .= '<input type="checkbox" id="wprm-print-toggle-recipe-notes" class="wprm-print-toggle" value="1" ' . $checked . '/><label for="wprm-print-toggle-recipe-notes">' . __( 'Notes', 'wp-recipe-maker' ) . '</label>';
			$header .= '</div>';
		}

		return $header;
	}

	/**
	 * Get output for the print page with low priority.
	 *
	 * @since    6.1.0
	 * @param	array $output 	Current output for the print page.
	 * @param	array $args	 	Arguments for the print page.
	 */
	public static function output_last( $output, $args ) {
		if ( $output ) {
			// Add optional custom print CSS setting.
			if ( isset( $output['assets'] ) ) {
				$custom_print_css_setting = apply_filters( 'wprm_print_custom_css_setting', 'print_css', $args, $output );
				$custom_print_css = WPRM_Settings::get( $custom_print_css_setting );

				if ( $custom_print_css ) {
					$output['assets'][] = array(
						'type' => 'custom',
						'html' => '<style id="wprm-print-custom-css">' . $custom_print_css . '</style>',
					);	
				}
			}

			// Add optional QR code and print credit.
			if ( 'recipe' === $args[0] && isset( $output['html'] ) ) {
				$footer_html = '';
				$recipe = self::get_recipe( intval( $args[1] ) );

				// Optional print credit.
				if ( WPRM_Settings::get( 'print_credit_use_html' ) ) {
					$credit = WPRM_Settings::get( 'print_credit_html' );
				} else {
					$credit = WPRM_Settings::get( 'print_credit' );
				}

				if ( $recipe && $credit ) {
					$output['html'] .= '<div id="wprm-print-footer">' . $recipe->replace_placeholders( $credit ) . '</div>';

					// Add class to indicate there's a print credit.
					if ( ! isset( $output['classes'] ) ) {
						$output['classes'] = array();
					}
					$output['classes'][] = 'wprm-print-has-footer';
				}

				// Optional QR Code.
				if ( $recipe && WPRM_Settings::get( 'print_qr_code' ) ) {
					$url = self::recipe_permalink( $recipe );

					if ( ! $url && WPRM_Settings::get( 'print_qr_code_use_homepage' ) ) {
						$url = WPRM_Compatibility::get_home_url();
					}

					if ( $url ) {
						// Generate QR code.
						require_once( WPRM_DIR . 'vendor/phpqrcode/phpqrcode.php' );
						$img = QRCode::png( $url );

						$output['html'] .= '<div class="wprm-qr-code-container"><img class="wprm-qr-code" src="data:image/png;base64,' . base64_encode( $img ) . '" alt="' . esc_attr( __( 'QR Code linking back to recipe', 'wp-recipe-maker' ) ) . '"></div>';

						$output['classes'][] = 'wprm-print-has-qr-code';
					}
				}
			}

			// Add option link back.

			if ( isset( $output['url'] ) && $output['url'] ) {
				$output['assets'][] = array(
					'type' => 'custom',
					'html' => '<script>var wprm_print_url = ' . wp_json_encode( $output['url'] ) . ';</script>',
				);
			}

			// Print size options.
			if ( WPRM_Settings::get( 'print_size_options' ) ) {
				$output['header'] = isset( $output['header'] ) ? $output['header'] : '';
				$output['header'] .= self::get_size_header();
			}
		}

		return $output;
	}

	/**
	 * Get header for size options.
	 *
	 * @since	8.7.0
	 */
	private static function get_size_header() {
		$output = '';

		$output .= '<div id="wprm-print-size-container" class="wprm-print-option-container">';

		$options = array(
			'small' => __( 'Smaller', 'wp-recipe-maker' ),
			'normal' => __( 'Normal', 'wp-recipe-maker' ),
			'large' => __( 'Larger', 'wp-recipe-maker' ),
		);

		foreach ( $options as $value => $label ) {
			$active = 'normal' === $value ? ' option-active' : '';
			$output .= '<a href="#" role="button" class="wprm-print-size wprm-print-option' . $active . '" data-size="' . esc_attr( $value ) . '" aria-pressed="' . ( 'normal' === $value ? 'true' : 'false' ) . '" aria-label="' . esc_attr( __( 'Make print size', 'wp-recipe-maker' ) . ' ' . $label ) . '">' . esc_html( $label ) . '</a>';
		}

		$output .= '</div>';

		return $output;
	}

	/**
	 * Bulk print recipes.
	 *
	 * @since	6.1.0
	 * @param	array $recipe_ids IDs of the recipes to print.
	 */
	public static function bulk_print_url( $recipe_ids ) {
		if ( ! self::has_access() ) {
			return false;
		}

		$ids_to_encode = array();
		foreach( $recipe_ids as $id ) {
			$ids_to_encode[] = $id;
			$ids_to_encode[] = 0; // Use original servings.
		}
		$encoded = self::encode_ids( $ids_to_encode );

		// Combine with function in class-wprm-recipe:
		$home_url = WPRM_Compatibility::get_home_url();
		$query_params = false;

		if ( false !== strpos( $home_url, '?' ) ) {
			$home_url_parts = explode( '?', $home_url, 2 );

			$home_url = trailingslashit( $home_url_parts[0] );
			$query_params = $home_url_parts[1];
		}

		$template = '';
		if ( 'default_recipe_template' !== WPRM_Settings::get( 'default_print_template_admin' ) ) {
			$template = '/' . WPRM_Settings::get( 'default_print_template_admin' );
		}

		if ( get_option( 'permalink_structure' ) ) {
			$print_url = $home_url . WPRM_Print::slug() . '/recipes/' . $encoded . $template;

			if ( $query_params ) {
				$print_url .= '?' . $query_params;
			}
		} else {
			$print_url = $home_url . '?' . WPRM_Print::slug() . '=recipes&' . $encoded . $template;

			if ( $query_params ) {
				$print_url .= '&' . $query_params;
			}
		}

		return $print_url;
	}

	/**
	 * Encode recipe ids for printing.
	 *
	 * @since	6.1.0
	 * @param	array $recipe_ids	IDs of the recipes to encode for printing.
	 * @param	mixed $servings 	Optional servings for these recipes.
	 */
	public static function encode_ids( $recipe_ids ) {
		require_once( WPRM_DIR . 'vendor/hashids/lib/Hashids/HashGenerator.php' );
		require_once( WPRM_DIR . 'vendor/hashids/lib/Hashids/Hashids.php' );
		$hashids = new Hashids\Hashids('wp-recipe-maker');
		return $hashids->encode( $recipe_ids );
	}

	/**
	 * Encode recipe ids from printed URL.
	 *
	 * @since	6.1.0
	 * @param	mixed $encoded 	Encoded recipe ids.
	 */
	public static function decode_ids( $encoded ) {
		require_once( WPRM_DIR . 'vendor/hashids/lib/Hashids/HashGenerator.php' );
		require_once( WPRM_DIR . 'vendor/hashids/lib/Hashids/Hashids.php' );
		$hashids = new Hashids\Hashids('wp-recipe-maker');
		return $hashids->decode( $encoded );
	}

	/** Attach the actual rendering post to a generated print link when needed. */
	public static function add_public_render_context( $url, $recipe_id ) {
		$parameters = WPRM_Recipe_Manager::public_render_context_parameters( $recipe_id, get_the_ID() );
		return $parameters ? add_query_arg( $parameters, $url ) : $url;
	}

	/** Read an individual post parameter or the context carried by a PDF ticket. */
	private static function request_public_render_parameters( $recipe_id ) {
		if ( isset( self::$public_render_contexts[ $recipe_id ] ) ) {
			return self::$public_render_contexts[ $recipe_id ];
		}
		return self::$single_recipe_context ? $_GET : array();
	}

	/** Keep a PDF ticket's accessible post context available to nested print lookups. */
	public static function remember_public_render_context( $recipe_id, $parameters ) {
		if ( WPRM_Recipe_Manager::get_public_render_post_id( $recipe_id, $parameters ) ) {
			self::$public_render_contexts[ $recipe_id ] = $parameters;
		}
	}

	/** Use the validated rendering page for return links and QR codes. */
	public static function recipe_permalink( $recipe ) {
		$post_id = WPRM_Recipe_Manager::get_public_render_post_id( $recipe->id(), self::request_public_render_parameters( $recipe->id() ) );
		return $post_id ? get_permalink( $post_id ) : $recipe->permalink();
	}

	/**
	 * Load a recipe for printing without relaxing the ordinary recipe accessor.
	 *
	 * Unpublished direct-link sharing applies only to print documents. Never put
	 * these objects in the recipe manager's cache or override WP capabilities.
	 *
	 * @since 10.9.0
	 * @param int $recipe_id Recipe to print.
	 */
	public static function get_recipe( $recipe_id ) {
		$recipe_id = intval( $recipe_id );
		$parameters = self::request_public_render_parameters( $recipe_id );
		$recipe = WPRM_Recipe_Manager::get_recipe_with_public_context( $recipe_id, $parameters, $public_post_id );

		if ( ! $recipe ) {
			if ( 'print' !== WPRM_Context::get() || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) || wp_doing_ajax()
				|| ! self::has_access() || WPRM_Settings::get( 'print_published_recipes_only' ) ) {
				return false;
			}

			$post = get_post( $recipe_id );
			if ( ! $post instanceof WP_Post || WPRM_POST_TYPE !== $post->post_type
				|| ! in_array( $post->post_status, array( 'draft', 'pending', 'future' ), true ) || '' !== $post->post_password ) {
				return false;
			}

			// Respect explicit access denials from capability integrations.
			$caps = map_meta_cap( 'read_post', get_current_user_id(), $recipe_id );
			if ( in_array( 'do_not_allow', $caps, true ) ) {
				return false;
			}

			$parent_id = intval( get_post_meta( $recipe_id, 'wprm_parent_post_id', true ) );
			if ( $parent_id ) {
				$parent = get_post( $parent_id );
				if ( ! $parent instanceof WP_Post || $parent_id === $recipe_id
					|| ! in_array( $parent->post_status, array( 'publish', 'draft', 'pending', 'future' ), true ) || '' !== $parent->post_password ) {
					return false;
				}
				if ( in_array( 'do_not_allow', map_meta_cap( 'read_post', get_current_user_id(), $parent_id ), true ) ) {
					return false;
				}
			}

			$recipe = new WPRM_Recipe( $post );
		}

		return self::has_permission( $recipe, $public_post_id ) ? $recipe : false;
	}

	/**
	 * Check if current user has the permissions to print a particular recipe.
	 * 
	 * With "only print recipes in the parent content" the parent post is rendered
	 * to see which recipes it shows this visitor. A caller that only decides
	 * whether to show a control while a page is being rendered passes false for
	 * $render_parent: an answer already known is used, an unknown one counts as
	 * allowed, and the action itself must check again with the full rule.
	 *
	 * @since	6.3.0
	 * @param	mixed $recipe         Recipe to print.
	 * @param	int   $public_post_id Post the recipe is shown on, if not its parent post.
	 * @param	bool  $render_parent  Render the parent post when the rule needs it.
	 */
	public static function has_permission( $recipe, $public_post_id = 0, $render_parent = true ) {
		if ( ! $recipe || ! self::has_access() ) {
			return false;
		}

		// Admin always has permission.
		if ( current_user_can( 'administrator' ) ) {
			return true;
		}

		// Simple check: is recipe published?
		if ( WPRM_Settings::get( 'print_published_recipes_only' ) && 'publish' !== $recipe->post_status() ) {
			return false;
		}
		if ( in_array( $recipe->post_status(), array( 'private', 'trash' ), true ) && ! current_user_can( 'read_post', $recipe->id() ) ) {
			return false;
		}

		// Preserve password and membership protection when sharing print links.
		if ( post_password_required( $recipe->id() ) && ! current_user_can( 'edit_post', $recipe->id() ) ) {
			return false;
		}
		$parent_post = $public_post_id ? get_post( $public_post_id ) : $recipe->parent_post();
		if ( $parent_post && in_array( $parent_post->post_status, array( 'private', 'trash' ), true ) && ! current_user_can( 'read_post', $parent_post->ID ) ) {
			return false;
		}
		if ( $parent_post && post_password_required( $parent_post ) && ! current_user_can( 'edit_post', $parent_post->ID ) ) {
			return false;
		}
		if ( ! WPRM_Access::can_access( $recipe->id(), $recipe, $public_post_id ) ) {
			return false;
		}

		// Advanced check: is recipe readable in parent post?
		if ( WPRM_Settings::get( 'print_recipes_in_parent_content_only' ) ) {
			$parent_post = $public_post_id ? get_post( $public_post_id ) : $recipe->parent_post();

			if ( $parent_post ) {
				$cache_key = get_current_user_id() . ':' . $parent_post->ID;
				if ( isset( self::$parent_content_recipe_ids[ $cache_key ] ) ) {
					return isset( self::$parent_content_recipe_ids[ $cache_key ][ $recipe->id() ] );
				}
				if ( ! $render_parent ) {
					return true;
				}
				// Asked again by something in the post that is being rendered for this very
				// check: rendering it once more would never end. Not known yet means no.
				if ( isset( self::$parent_content_checking[ $cache_key ] ) ) {
					return false;
				}
				self::$parent_content_checking[ $cache_key ] = true;

				// Membership integrations must still filter the actual rendering post.
				$previous_post = $GLOBALS['post'] ?? null;
				$previous_context = WPRM_Template_Shortcodes::get_recipe_context();
				try {
					$GLOBALS['post'] = $parent_post;
					setup_postdata( $parent_post );
					$post_content = apply_filters( 'the_content', $parent_post->post_content );
					preg_match_all( '/id="wprm-recipe-container-(\d+)"/', $post_content, $matches );
					// Share the filtered visibility snapshot across single and bulk print lookups.
					// Content/filter changes take effect on the next request, including empty results.
					self::$parent_content_recipe_ids[ $cache_key ] = array_fill_keys( $matches[1], true );
					return isset( self::$parent_content_recipe_ids[ $cache_key ][ $recipe->id() ] );
				} finally {
					unset( self::$parent_content_checking[ $cache_key ] );
					$GLOBALS['post'] = $previous_post;
					if ( $previous_post instanceof WP_Post ) {
						setup_postdata( $previous_post );
					}
					WPRM_Template_Shortcodes::set_current_recipe_id( ...$previous_context );
				}
			}
			
			return false;
		}

		return true;
	}
}

WPRM_Print::init();
