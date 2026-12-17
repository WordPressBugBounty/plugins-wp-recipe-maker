<?php
/**
 * Handle the recipe roundup feature.
 *
 * @link       https://bootstrapped.ventures
 * @since      4.3.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Handle the recipe roundup feature.
 *
 * @since      4.3.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Recipe_Roundup {

	/**
	 * Roundup overrides.
	 *
	 * @since	8.0.0
	 * @access	private
	 * @var		array $roundup_overrides Overrides to use for recipe values in the roundup.
	 */
	private static $roundup_overrides = array();

	/**
	 * Cached ItemList metadata resolution per post.
	 *
	 * @since	10.3.0
	 * @access	private
	 * @var		array $itemlist_metadata_cache Cached ItemList sources and payloads.
	 */
	private static $itemlist_metadata_cache = array();

	/**
	 * Track rendered list occurrences per post, for list renders outside of a content pass.
	 *
	 * @since	10.3.0
	 * @access	private
	 * @var		array $list_render_counts Count of rendered list instances.
	 */
	private static $list_render_counts = array();

	/**
	 * Open the_content render passes, innermost last.
	 *
	 * @since	20.0.0
	 * @access	private
	 * @var		array $content_renders Serial and post id of every open the_content pass.
	 */
	private static $content_renders = array();

	/**
	 * Number of the_content passes started in this request.
	 *
	 * @since	20.0.0
	 * @access	private
	 * @var		int $content_render_serial Serial of the last started pass.
	 */
	private static $content_render_serial = 0;

	/**
	 * Saved list placements tagged in the open content passes, per pass serial.
	 *
	 * @since	20.0.0
	 * @access	private
	 * @var		array $list_refs List id and saved instance index of every tagged placement.
	 */
	private static $list_refs = array();

	/**
	 * Random part of the list references of this request, so post content can't fake one.
	 *
	 * @since	20.0.0
	 * @access	private
	 * @var		string $list_ref_token Random token.
	 */
	private static $list_ref_token = '';

	/**
	 * List renders of the open content passes, per pass serial.
	 *
	 * @since	20.0.0
	 * @access	private
	 * @var		array $pass_list_renders Wrapper identities and inline metadata per render.
	 */
	private static $pass_list_renders = array();

	/**
	 * Attribute on the wrapper of a list rendered during a content pass, removed when the pass is done.
	 *
	 * @since	20.0.0
	 */
	const RENDER_MARKER_ATTRIBUTE = 'data-wprm-itemlist-render';

	/**
	 * Attribute that links a list shortcode or block to its saved placement during a content pass.
	 *
	 * @since	20.0.0
	 */
	const LIST_REF_ATTRIBUTE = 'wprm_itemlist_ref';

	/**
	 * Register actions and filters.
	 *
	 * @since    1.0.0
	 */
	public static function init() {
		add_shortcode( 'wprm-recipe-roundup-item', array( __CLASS__, 'shortcode' ) );

		add_action( 'init', array( __CLASS__, 'meta_fields_in_rest' ) );
		add_action( 'wp_head', array( __CLASS__, 'metadata_in_head' ), 2 );

		// Every content pass links the lists in its input to their saved placement, before WordPress renders them.
		add_filter( 'the_content', array( __CLASS__, 'start_content_render' ), PHP_INT_MIN );
		add_filter( 'the_content', array( __CLASS__, 'finish_content_render' ), PHP_INT_MAX );
	}

	/**
	 * Get how many the_content filters are running right now.
	 *
	 * @since	20.0.0
	 */
	private static function get_content_filter_depth() {
		global $wp_current_filter;

		return is_array( $wp_current_filter ) ? count( array_keys( $wp_current_filter, 'the_content', true ) ) : 0;
	}

	/**
	 * Get the content passes that are still running, innermost last.
	 *
	 * @since	20.0.0
	 */
	private static function get_open_content_renders() {
		$depth = self::get_content_filter_depth();

		// Passes that never finished are not open anymore.
		if ( count( self::$content_renders ) > $depth ) {
			self::close_content_renders( $depth );
		}

		return self::$content_renders;
	}

	/**
	 * Close the content passes after the first ones, and forget their list references.
	 *
	 * @since	20.0.0
	 * @param	int $keep Number of outer passes to keep open.
	 */
	private static function close_content_renders( $keep ) {
		foreach ( array_slice( self::$content_renders, $keep ) as $render ) {
			unset( self::$list_refs[ $render['serial'] ] );
			unset( self::$pass_list_renders[ $render['serial'] ] );
		}

		self::$content_renders = array_slice( self::$content_renders, 0, $keep );
	}

	/**
	 * Start a the_content pass: tag every list in its input with a reference to its saved placement.
	 * Every pass, nested ones included, gets its own references.
	 *
	 * @since	20.0.0
	 * @param	mixed $content Content being filtered.
	 */
	public static function start_content_render( $content ) {
		$depth = self::get_content_filter_depth();

		if ( 0 === $depth ) {
			return $content;
		}

		self::close_content_renders( $depth - 1 );

		self::$content_render_serial++;
		$serial = self::$content_render_serial;
		$post = self::get_current_singular_post();

		self::$content_renders[] = array(
			'serial' => $serial,
			'post_id' => $post ? $post->ID : 0,
		);

		if ( $post && is_string( $content ) && is_singular() && ( false !== strpos( $content, 'wprm-list' ) || false !== strpos( $content, 'wp-recipe-maker/list' ) ) ) {
			$content = self::tag_list_placements( $post, $content, $serial );
		}

		return $content;
	}

	/**
	 * Finish a the_content pass.
	 *
	 * @since	20.0.0
	 * @param	mixed $content Filtered content.
	 */
	public static function finish_content_render( $content ) {
		$depth = self::get_content_filter_depth();

		if ( 0 === $depth || count( self::$content_renders ) !== $depth ) {
			return $content;
		}

		$render = end( self::$content_renders );
		$content = self::settle_list_renders( $content, $render );

		self::close_content_renders( $depth - 1 );

		// A list that wasn't rendered keeps its saved markup.
		if ( is_string( $content ) && self::$list_ref_token && false !== strpos( $content, self::$list_ref_token ) ) {
			$content = preg_replace( '/(?: ' . self::LIST_REF_ATTRIBUTE . '="|,"' . self::LIST_REF_ATTRIBUTE . '":")' . preg_quote( self::$list_ref_token, '/' ) . '\.\d+\.\d+"/', '', $content );

			// Render markers of passes that ended without finishing, once the outermost pass is done.
			if ( 1 === $depth ) {
				$content = preg_replace( '/ ' . self::RENDER_MARKER_ATTRIBUTE . '="' . preg_quote( self::$list_ref_token, '/' ) . '\.\d+\.\d+"/', '', $content );
			}
		}

		return $content;
	}

	/**
	 * Tag the lists in the input of a content pass with a reference to their saved placement.
	 *
	 * @since	20.0.0
	 * @param	WP_Post $post	 Post the pass renders.
	 * @param	string  $content Input content of the pass.
	 * @param	int     $serial	 Serial of the pass.
	 */
	private static function tag_list_placements( $post, $content, $serial ) {
		$placements = self::get_list_placements_from_content( $content );

		if ( ! $placements ) {
			return $content;
		}

		$instances = self::get_saved_instance_indexes( $post, $content, $placements );

		self::get_list_ref_token();
		self::$list_refs[ $serial ] = array();

		// From the end, so the earlier offsets stay right.
		for ( $i = count( $placements ) - 1; 0 <= $i; $i-- ) {
			if ( null === $instances[ $i ] ) {
				continue;
			}

			$placement = $placements[ $i ];
			$ref = self::$list_ref_token . '.' . $serial . '.' . $i;

			self::$list_refs[ $serial ][ $i ] = array(
				'list_id' => $placement['list_id'],
				'instance_index' => $instances[ $i ],
			);

			// Added last, so it wins over a reference an outer pass already added to the same markup.
			$attribute = 'block' === $placement['syntax'] ? ',"' . self::LIST_REF_ATTRIBUTE . '":"' . $ref . '"' : ' ' . self::LIST_REF_ATTRIBUTE . '="' . $ref . '"';
			$content = substr_replace( $content, $attribute, $placement['ref_at'], 0 );
		}

		return $content;
	}

	/**
	 * Get the saved instance index of every list placement in the input of a content pass.
	 *
	 * @since	20.0.0
	 * @param	WP_Post $post		Post the pass renders.
	 * @param	string  $content	Input content of the pass.
	 * @param	array   $placements	List placements in the input.
	 * @return	array Saved instance index, or null when unknown, per placement.
	 */
	private static function get_saved_instance_indexes( $post, $content, $placements ) {
		global $id, $pages, $page, $multipage;

		$list_ids = wp_list_pluck( $placements, 'list_id' );
		$unknown = array_fill( 0, count( $placements ), null );

		// The whole saved content.
		if ( $content === $post->post_content ) {
			return wp_list_pluck( $placements, 'instance_index' );
		}

		// The page WordPress selected (all of it for a post without page breaks), as get_the_content() returns it.
		if ( intval( $id ) === $post->ID && is_array( $pages ) && $pages ) {
			$page_index = $multipage ? min( max( 1, intval( $page ) ), count( $pages ) ) - 1 : 0;

			if ( $content === $pages[ $page_index ] || $content === get_the_content() ) {
				$before = array();
				for ( $i = 0; $i < $page_index; $i++ ) {
					foreach ( self::get_list_placements_from_content( $pages[ $i ] ) as $placement ) {
						$before[ $placement['list_id'] ] = isset( $before[ $placement['list_id'] ] ) ? $before[ $placement['list_id'] ] + 1 : 1;
					}
				}

				$page_placements = self::get_list_placements_from_content( $pages[ $page_index ] );
				if ( wp_list_pluck( $page_placements, 'list_id' ) === $list_ids ) {
					$instances = array();
					foreach ( $page_placements as $placement ) {
						$instances[] = $placement['instance_index'] + ( isset( $before[ $placement['list_id'] ] ) ? $before[ $placement['list_id'] ] : 0 );
					}

					return $instances;
				}
			}

			// Pages can be identical, so a part of a paginated post can't be placed by its text.
			if ( $multipage ) {
				return $unknown;
			}
		}

		$saved = self::get_list_placements_from_content( $post->post_content );

		// One part of the saved content, when it's found only once.
		$delta = '' !== $content ? strpos( $post->post_content, $content ) : false;
		if ( false !== $delta && strrpos( $post->post_content, $content ) === $delta ) {
			$saved_by_offset = array();
			foreach ( $saved as $placement ) {
				$saved_by_offset[ $placement['offset'] ] = $placement['instance_index'];
			}

			$instances = array();
			foreach ( $placements as $placement ) {
				$instances[] = isset( $saved_by_offset[ $placement['offset'] + $delta ] ) ? $saved_by_offset[ $placement['offset'] + $delta ] : null;
			}

			return $instances;
		}

		return $unknown;
	}

	/**
	 * Get the ItemList metadata to output inside a list render.
	 *
	 * @since	20.0.0
	 * @param	mixed  $list List being rendered.
	 * @param	string $ref	 Reference to its saved placement, added by the content pass.
	 * @param   string $wrapper_attribute Temporary attribute for the owning content pass.
	 */
	public static function get_itemlist_metadata_for_list_render( $list, $ref, &$wrapper_attribute ) {
		$wrapper_attribute = '';
		if ( ! $list || ! self::can_output_singular_itemlist_metadata() ) {
			return '';
		}

		$list_id = intval( $list->id() );
		$renders = self::get_open_content_renders();
		if ( ! $renders ) {
			return self::get_list_metadata_html( $list_id, self::get_itemlist_metadata_payload_for_list( $list ) );
		}

		$placement = self::get_itemlist_metadata_payload_for_list_ref( $list, $ref, $renders );
		$render = end( $renders );
		$serial = $render['serial'];
		$payload = $placement ? $placement['payload'] : self::get_fallback_itemlist_metadata_payload_for_list( $list );
		$html = self::get_list_metadata_html( $list_id, $payload, false );

		// Track the wrapper even when the list has too few recipes to emit its own ItemList.
		if ( ! isset( self::$pass_list_renders[ $serial ] ) ) {
			self::$pass_list_renders[ $serial ] = array();
		}
		$index = count( self::$pass_list_renders[ $serial ] );
		self::$pass_list_renders[ $serial ][] = array(
			'list_id' => $list_id,
			'tagged' => (bool) $placement,
			'html' => $html,
		);
		$wrapper_attribute = ' ' . self::RENDER_MARKER_ATTRIBUTE . '="' . esc_attr( self::get_list_ref_token() . '.' . $serial . '.' . $index ) . '"';
		return $html;
	}

	/**
	 * Get the random token of the list references and render markers of this request.
	 *
	 * @since	20.0.0
	 */
	private static function get_list_ref_token() {
		if ( ! self::$list_ref_token ) {
			self::$list_ref_token = wp_generate_password( 20, false, false );
		}

		return self::$list_ref_token;
	}

	/**
	 * A builder can discard the tagged input and render the original post again. Apply the saved
	 * placements if the surviving untagged wrappers reproduce that sequence in document order.
	 * Additional embeds retain their own metadata. Only surviving scripts enter the debug log.
	 *
	 * @since 20.0.0
	 */
	private static function settle_list_renders( $content, $render ) {
		$serial = $render['serial'];
		if ( ! is_string( $content ) || empty( self::$pass_list_renders[ $serial ] ) ) {
			return $content;
		}

		$renders = self::$pass_list_renders[ $serial ];
		$attribute = ' ' . self::RENDER_MARKER_ATTRIBUTE . '="' . self::$list_ref_token . '.' . $serial . '.';
		$pattern = preg_quote( $attribute, '~' ) . '(\d+)"';
		if ( ! preg_match_all( '~' . $pattern . '~', $content, $matches ) ) {
			return $content;
		}

		$instances = array();
		$post = get_post( $render['post_id'] );
		if ( $post && ! empty( self::$list_refs[ $serial ] ) ) {
			$visible = array();
			foreach ( $matches[1] as $index ) {
				if ( ! isset( $renders[ $index ] ) || $renders[ $index ]['tagged'] || isset( $visible[ $index ] ) ) {
					$visible = array();
					break;
				}
				$visible[ $index ] = $renders[ $index ]['list_id'];
			}
			if ( $visible ) {
				$saved = self::get_list_placements_from_content( $post->post_content );
				if ( array_values( $visible ) === wp_list_pluck( $saved, 'list_id' ) ) {
					$instances = array_combine( array_keys( $visible ), wp_list_pluck( $saved, 'instance_index' ) );
				}
			}
		}

		return preg_replace_callback(
			'~' . $pattern . '([^<>]*>)(<script type="application/ld\+json">.*?</script>)?~s',
			static function( $match ) use ( $renders, $instances, $post ) {
				$index = $match[1];
				$tail = $match[2];
				$script = isset( $match[3] ) ? $match[3] : '';
				if ( ! isset( $renders[ $index ] ) ) {
					return $tail . $script;
				}
				$list_render = $renders[ $index ];
				$list_id = $list_render['list_id'];
				// Respect filters that removed or replaced our script. Never consume a different script.
				if ( '' !== $list_render['html'] && $script !== $list_render['html'] ) {
					return $tail . $script;
				}
				if ( isset( $instances[ $index ] ) ) {
					$list = WPRM_List_Manager::get_list( $list_id );
					$payload = $list ? self::get_itemlist_metadata_payload_for_instance( $post, $list, $instances[ $index ] ) : false;
					$extra = '' === $list_render['html'] ? $script : '';
					return $tail . self::get_list_metadata_html( $list_id, $payload ) . $extra;
				}
				if ( $list_render['html'] && WPRM_Debug::debugging() ) {
					$metadata = json_decode( substr( $script, strlen( '<script type="application/ld+json">' ), -strlen( '</script>' ) ), true );
					self::track_list_metadata( $list_id, $metadata );
				}
				return $tail . $script;
			},
			$content
		);
	}

	/**
	 * Get the ItemList metadata payload for a list rendered during a content pass.
	 *
	 * @since	20.0.0
	 * @param	mixed  $list	List being rendered.
	 * @param	string $ref		Reference to its saved placement.
	 * @param	array  $renders	Open content passes.
	 * @return	mixed Serial of the pass and payload (false for none), or false when the render isn't a tagged saved placement.
	 */
	private static function get_itemlist_metadata_payload_for_list_ref( $list, $ref, $renders ) {
		$list_id = intval( $list->id() );
		$parts = is_string( $ref ) ? explode( '.', $ref ) : array();

		if ( 3 === count( $parts ) && self::$list_ref_token && hash_equals( self::$list_ref_token, $parts[0] ) ) {
			$serial = intval( $parts[1] );
			$index = intval( $parts[2] );

			foreach ( $renders as $render ) {
				if ( $serial === $render['serial'] && isset( self::$list_refs[ $serial ][ $index ] ) && $list_id === self::$list_refs[ $serial ][ $index ]['list_id'] ) {
					$post = get_post( $render['post_id'] );

					if ( $post instanceof WP_Post ) {
						return array(
							'serial' => $serial,
							'payload' => self::get_itemlist_metadata_payload_for_instance( $post, $list, self::$list_refs[ $serial ][ $index ]['instance_index'] ),
						);
					}
				}
			}
		}

		return false;
	}

	/**
	 * Get the ItemList metadata payload for an instance of a list in a post.
	 *
	 * @since	20.0.0
	 * @param	WP_Post $post			Post with the list.
	 * @param	mixed   $list			List object.
	 * @param	int     $instance_index	Which placement of this list in the post.
	 */
	private static function get_itemlist_metadata_payload_for_instance( $post, $list, $instance_index ) {
		$list_id = intval( $list->id() );

		foreach ( self::get_resolved_itemlist_metadata_payloads( $post ) as $payload ) {
			if ( 'list' === $payload['location'] && $list_id === $payload['list_id'] && $instance_index === $payload['instance_index'] ) {
				return $payload;
			}
		}

		// A source whose metadata is combined into another one, or left out.
		foreach ( self::get_itemlist_metadata_sources_for_post( $post ) as $source ) {
			if ( 'list' === $source['type'] && $list_id === $source['list_id'] && $instance_index === $source['instance_index'] ) {
				return false;
			}
		}

		return self::get_fallback_itemlist_metadata_payload_for_list( $list );
	}

	/**
	 * Get the ItemList metadata payload for the current list render instance.
	 * Counts the list renders outside of content passes, in render order.
	 *
	 * @since	10.3.0
	 * @param	mixed $list List object to get metadata payload for.
	 */
	public static function get_itemlist_metadata_payload_for_list( $list ) {
		if ( ! $list || ! method_exists( $list, 'id' ) ) {
			return false;
		}

		if ( ! self::can_output_singular_itemlist_metadata() ) {
			return false;
		}

		$post = self::get_current_singular_post();
		if ( ! $post ) {
			return self::get_fallback_itemlist_metadata_payload_for_list( $list );
		}

		$post_id = $post->ID;
		$list_id = intval( $list->id() );

		if ( ! isset( self::$list_render_counts[ $post_id ] ) ) {
			self::$list_render_counts[ $post_id ] = array();
		}
		if ( ! isset( self::$list_render_counts[ $post_id ][ $list_id ] ) ) {
			self::$list_render_counts[ $post_id ][ $list_id ] = 0;
		}

		$instance_index = self::$list_render_counts[ $post_id ][ $list_id ];
		self::$list_render_counts[ $post_id ][ $list_id ]++;

		return self::get_itemlist_metadata_payload_for_instance( $post, $list, $instance_index );
	}

	/**
	 * Get the metadata script for a list payload.
	 *
	 * @since	20.0.0
	 * @param	int   $list_id List id.
	 * @param	mixed $payload Payload to output, or false for none.
	 */
	private static function get_list_metadata_html( $list_id, $payload, $track = true ) {
		if ( ! $payload ) {
			return '';
		}

		$metadata = self::get_itemlist_metadata( $payload['url'], $payload['name'], $payload['description'], $payload['post_ids'] );
		if ( ! $metadata ) {
			return '';
		}
		if ( $track ) {
			self::track_list_metadata( $list_id, $metadata );
		}
		return '<script type="application/ld+json">' . wp_json_encode( $metadata ) . '</script>';
	}

	private static function track_list_metadata( $list_id, $metadata ) {
		WPRM_Debug::track_metadata_output( array(
			'type' => 'ItemList',
			'source' => 'list_shortcode',
			'label' => sprintf( 'ItemList List #%d (list)', $list_id ),
			'object_id' => $list_id,
			'payload' => $metadata,
		) );
	}

	/**
	 * Output itemlist metadata in the HTML head.
	 *
	 * @since    4.3.0
	 */
	public static function metadata_in_head() {
		if ( self::can_output_singular_itemlist_metadata() ) {
			$post = self::get_current_singular_post();

			if ( $post ) {
				$payloads = self::get_resolved_itemlist_metadata_payloads( $post );

				foreach ( $payloads as $payload ) {
					if ( 'head' === $payload['location'] ) {
						$debug_context = array(
							'source' => 'head',
							'label' => isset( $payload['list_id'] ) ? sprintf( 'ItemList List #%d (head)', $payload['list_id'] ) : 'ItemList (head)',
							'object_id' => isset( $payload['list_id'] ) ? intval( $payload['list_id'] ) : $post->ID,
						);
						self::output_itemlist_metadata( $payload['url'], $payload['name'], $payload['description'], $payload['post_ids'], $debug_context );
					}
				}
			}
		}

		// Archive pages.
		if ( is_archive() && WPRM_Settings::get( 'itemlist_metadata_archive_pages' ) ) {
			self::list_metadata_for_archive_pages();	
		}
	}

	/**
	 * Output list metadata for archive pages.
	 *
	 * @since	8.0.0
	 */
	public static function list_metadata_for_archive_pages() {
		global $wp_query;

		$recipe_ids = array();
		foreach ( $wp_query->posts as $post ) {
			if ( WPRM_POST_TYPE === $post->post_type ) {
				$recipe_ids[] = $post->ID;
			} else if ( 'all' === WPRM_Settings::get( 'itemlist_metadata_archive_pages_post_types' ) ) {
				$recipe_ids_in_post = WPRM_Recipe_Manager::get_recipe_ids_from_post( $post->ID );

				if ( $recipe_ids_in_post ) {
					if ( ! WPRM_Settings::get( 'metadata_only_show_for_first_recipe' ) ) {
						// Output metadata for all recipes.
						$recipe_ids = array_merge( $recipe_ids, $recipe_ids_in_post );
					} else {
						// Only add metadata for first food recipe on page.
						foreach ( $recipe_ids_in_post as $recipe_id_in_post ) {
							$recipe = WPRM_Recipe_Manager::get_recipe( $recipe_id_in_post );
	
							if ( $recipe && 'other' !== $recipe->type() ) {
								$recipe_ids[] = $recipe_id_in_post;
								break;
							}
						}
					}
				}
			}
		}

		if ( 1 < count( $recipe_ids ) ) {
			// TODO term name.
			$http_host = isset( $_SERVER['HTTP_HOST'] ) ? sanitize_text_field( wp_unslash( $_SERVER['HTTP_HOST'] ) ) : '';
			$request_uri = isset( $_SERVER['REQUEST_URI'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REQUEST_URI'] ) ) : '';
			$url = (isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on' ? "https" : "http") . '://' . $http_host . $request_uri;
			self::output_itemlist_metadata(
				$url,
				'',
				'',
				$recipe_ids,
				array(
					'source' => 'archive',
					'label' => 'ItemList (archive)',
					'object_id' => get_queried_object_id(),
				)
			);
		}
	}

	/**
	 * Output ItemList metadata for a set of recipe ids.
	 *
	 * @since	8.0.0
	 * @param	mixed $url			URL of the roundup page.
	 * @param	mixed $name			Name for the ItemList.
	 * @param	mixed $description	Description for the ItemList.
	 * @param	mixed $post_ids 	IDs of the posts to get the ItemList metadata for.
	 * @param	array $debug_context Optional context for debug tracking.
	 */
	public static function output_itemlist_metadata( $url, $name, $description, $post_ids, $debug_context = array() ) {
		$metadata = self::get_itemlist_metadata( $url, $name, $description, $post_ids );

		if ( $metadata ) {
			$source = isset( $debug_context['source'] ) ? $debug_context['source'] : 'head';
			$label = isset( $debug_context['label'] ) && $debug_context['label'] ? $debug_context['label'] : sprintf( 'ItemList (%s)', str_replace( '_shortcode', '', $source ) );
			$object_id = isset( $debug_context['object_id'] ) ? intval( $debug_context['object_id'] ) : 0;

			WPRM_Debug::track_metadata_output(
				array(
					'type' => 'ItemList',
					'source' => $source,
					'label' => $label,
					'object_id' => $object_id,
					'payload' => $metadata,
				)
			);

			echo '<script type="application/ld+json">' . wp_json_encode( $metadata ) . '</script>';
		}
	}

	/**
	 * Build ItemList metadata for a set of recipe ids.
	 *
	 * @since	10.3.0
	 * @param	mixed $url			URL of the roundup page.
	 * @param	mixed $name			Name for the ItemList.
	 * @param	mixed $description	Description for the ItemList.
	 * @param	mixed $post_ids 	IDs of the posts to get the ItemList metadata for.
	 */
	private static function get_itemlist_metadata( $url, $name, $description, $post_ids ) {
		$metadata = array(
			'@context' => 'http://schema.org',
			'@type' => 'ItemList',
			'url' => $url,
			'itemListElement' => array(),
		);

		if ( $name ) {
			$metadata['name'] = wp_strip_all_tags( $name );
		}

		if ( $description ) {
			$metadata['description'] = wp_strip_all_tags( $description );
		}

		$item_list_counter = 0;
		foreach ( $post_ids as $post_id ) {
			$url = false;

			// Not shown in the list either.
			if ( self::is_in_trash( $post_id ) ) {
				continue;
			}
			
			if ( WPRM_POST_TYPE === get_post_type( $post_id ) ) {
				$recipe = WPRM_Recipe_Manager::get_recipe( $post_id );

				if ( $recipe ) {
					$url = $recipe->permalink();
				}
			} else {
				$url = get_permalink( $post_id );
			}

			if ( $url ) {
				$item_list_counter++;
				$metadata['itemListElement'][] = array(
					'@type'    => 'ListItem',
					'position' => $item_list_counter,
					'url'      => $url,
				);
			}
		}

		$metadata['numberOfItems'] = $item_list_counter;

		if ( 1 < $item_list_counter ) {
			return $metadata;
		}

		return false;
	}

	/**
	 * Check if singular roundup ItemList metadata can be output.
	 *
	 * @since	10.3.0
	 */
	private static function can_output_singular_itemlist_metadata() {
		return is_singular() && ( ! WPRM_Metadata::has_outputted_metadata() || false === WPRM_Settings::get( 'recipe_roundup_no_metadata_when_recipe' ) );
	}

	/**
	 * Get the current singular post.
	 *
	 * @since	10.3.0
	 */
	private static function get_current_singular_post() {
		$post = get_post();

		if ( $post instanceof WP_Post ) {
			return $post;
		}

		$post_id = get_the_ID();

		if ( $post_id ) {
			$post = get_post( $post_id );
			if ( $post instanceof WP_Post ) {
				return $post;
			}
		}

		return false;
	}

	/**
	 * Get fallback ItemList metadata payload for a list render that is not discoverable from post content.
	 *
	 * @since	10.3.0
	 * @param	mixed $list List object to get metadata payload for.
	 */
	private static function get_fallback_itemlist_metadata_payload_for_list( $list ) {
		if ( ! $list || ! $list->metadata_output() ) {
			return false;
		}

		$post = self::get_current_singular_post();
		$url = $post ? get_permalink( $post ) : '';

		return array(
			'location' => 'list',
			'list_id' => intval( $list->id() ),
			'instance_index' => 0,
			'url' => $url,
			'name' => $list->metadata_name(),
			'description' => $list->metadata_description(),
			'post_ids' => self::get_deduplicated_itemlist_post_ids( self::get_internal_post_ids_for_list( $list ) ),
		);
	}

	/**
	 * Get resolved ItemList metadata payloads for a singular post.
	 *
	 * @since	10.3.0
	 * @param	mixed $post Post to resolve metadata for.
	 */
	private static function get_resolved_itemlist_metadata_payloads( $post ) {
		$post = $post instanceof WP_Post ? $post : get_post( $post );

		if ( ! $post instanceof WP_Post ) {
			return array();
		}

		$post_id = $post->ID;
		if ( ! isset( self::$itemlist_metadata_cache[ $post_id ]['payloads'] ) ) {
			$sources = self::get_itemlist_metadata_sources_for_post( $post );
			$payloads = array();
			$mode = WPRM_Settings::get( 'recipe_roundup_multiple_itemlist_metadata' );

			if ( ! in_array( $mode, array( 'combine_first', 'first_only', 'multiple' ), true ) ) {
				$mode = 'combine_first';
			}

			if ( 'multiple' === $mode ) {
				foreach ( $sources as $source ) {
					$payloads[] = self::get_itemlist_metadata_payload_from_source( $source );
				}
			} elseif ( ! empty( $sources ) ) {
				$first_source = $sources[0];

				if ( 'first_only' === $mode ) {
					$payloads[] = self::get_itemlist_metadata_payload_from_source(
						$first_source,
						self::get_deduplicated_itemlist_post_ids( $first_source['post_ids'] )
					);
				} else {
					$combined_post_ids = array();
					foreach ( $sources as $source ) {
						$combined_post_ids = array_merge( $combined_post_ids, $source['post_ids'] );
					}

					$payloads[] = self::get_itemlist_metadata_payload_from_source(
						$first_source,
						self::get_deduplicated_itemlist_post_ids( $combined_post_ids )
					);
				}
			}

			if ( ! isset( self::$itemlist_metadata_cache[ $post_id ] ) ) {
				self::$itemlist_metadata_cache[ $post_id ] = array();
			}
			self::$itemlist_metadata_cache[ $post_id ]['sources'] = $sources;
			self::$itemlist_metadata_cache[ $post_id ]['payloads'] = $payloads;
		}

		return self::$itemlist_metadata_cache[ $post_id ]['payloads'];
	}

	/**
	 * Get collected ItemList metadata sources for a post.
	 *
	 * @since	10.3.0
	 * @param	mixed $post Post to collect sources for.
	 */
	private static function get_itemlist_metadata_sources_for_post( $post ) {
		$post = $post instanceof WP_Post ? $post : get_post( $post );

		if ( ! $post instanceof WP_Post ) {
			return array();
		}

		$post_id = $post->ID;
		if ( ! isset( self::$itemlist_metadata_cache[ $post_id ]['sources'] ) ) {
			$sources = array();
			$occurrences = self::get_itemlist_source_occurrences_from_content( $post->post_content );
			$list_instance_counts = array();
			$roundup_source = false;

			foreach ( $occurrences as $occurrence ) {
				if ( 'roundup' === $occurrence['type'] ) {
					if ( ! $roundup_source ) {
						$roundup_source = array(
							'type' => 'roundup',
							'order' => $occurrence['offset'],
							'location' => 'head',
							'url' => get_permalink( $post ),
							'name' => get_post_meta( $post_id, 'wprm-recipe-roundup-name', true ),
							'description' => get_post_meta( $post_id, 'wprm-recipe-roundup-description', true ),
							'post_ids' => array(),
						);
					}

					if ( ! empty( $occurrence['post_id'] ) ) {
						$roundup_source['post_ids'][] = $occurrence['post_id'];
					}

					continue;
				}

				if ( 'list' === $occurrence['type'] && ! empty( $occurrence['list_id'] ) ) {
					$list_id = $occurrence['list_id'];
					if ( ! isset( $list_instance_counts[ $list_id ] ) ) {
						$list_instance_counts[ $list_id ] = 0;
					}
					$instance_index = $list_instance_counts[ $list_id ];
					$list_instance_counts[ $list_id ]++;

					$list = WPRM_List_Manager::get_list( $list_id );
					if ( ! $list || ! $list->metadata_output() ) {
						continue;
					}

					$post_ids = self::get_internal_post_ids_for_list( $list );
					if ( empty( $post_ids ) ) {
						continue;
					}

					$sources[] = array(
						'type' => 'list',
						'order' => $occurrence['offset'],
						'location' => 'list',
						'list_id' => $list_id,
						'instance_index' => $instance_index,
						'url' => get_permalink( $post ),
						'name' => $list->metadata_name(),
						'description' => $list->metadata_description(),
						'post_ids' => $post_ids,
					);
				}
			}

			if ( $roundup_source && ! empty( $roundup_source['post_ids'] ) ) {
				$sources[] = $roundup_source;
			}

			usort(
				$sources,
				function( $a, $b ) {
					if ( $a['order'] === $b['order'] ) {
						return 0;
					}

					return $a['order'] < $b['order'] ? -1 : 1;
				}
			);

			if ( ! isset( self::$itemlist_metadata_cache[ $post_id ] ) ) {
				self::$itemlist_metadata_cache[ $post_id ] = array();
			}
			self::$itemlist_metadata_cache[ $post_id ]['sources'] = $sources;
		}

		return self::$itemlist_metadata_cache[ $post_id ]['sources'];
	}

	/**
	 * Convert a source to a metadata payload.
	 *
	 * @since	10.3.0
	 * @param	array $source Source to convert.
	 * @param	array $post_ids Optional list of post ids to use for the payload.
	 */
	private static function get_itemlist_metadata_payload_from_source( $source, $post_ids = false ) {
		$payload = array(
			'location' => $source['location'],
			'url' => $source['url'],
			'name' => $source['name'],
			'description' => $source['description'],
			'post_ids' => false === $post_ids ? $source['post_ids'] : $post_ids,
		);

		if ( 'list' === $source['type'] ) {
			$payload['list_id'] = $source['list_id'];
			$payload['instance_index'] = $source['instance_index'];
		}

		return $payload;
	}

	/**
	 * Get the list placements in content, in content order, with their instance index per list.
	 *
	 * @since	20.0.0
	 * @param	string $content Content to scan.
	 */
	private static function get_list_placements_from_content( $content ) {
		$placements = array();
		$counts = array();

		foreach ( self::get_itemlist_source_occurrences_from_content( $content ) as $occurrence ) {
			if ( 'list' === $occurrence['type'] ) {
				$list_id = $occurrence['list_id'];
				$counts[ $list_id ] = isset( $counts[ $list_id ] ) ? $counts[ $list_id ] + 1 : 1;

				$placements[] = array(
					'offset' => $occurrence['offset'],
					'syntax' => $occurrence['syntax'],
					'ref_at' => $occurrence['ref_at'],
					'list_id' => $list_id,
					'instance_index' => $counts[ $list_id ] - 1,
				);
			}
		}

		return $placements;
	}

	/**
	 * Get ordered ItemList source occurrences from content.
	 * Only counts what renders: escaped shortcodes and the shortcode saved inside a paired list or roundup item block don't.
	 *
	 * @since	10.3.0
	 * @param	string $content Post content to scan.
	 */
	private static function get_itemlist_source_occurrences_from_content( $content ) {
		$occurrences = array();
		$content = is_string( $content ) ? $content : '';

		$wprm_blocks = array(
			'wp-recipe-maker/list' => 'list',
			'wp-recipe-maker/recipe-roundup-item' => 'roundup',
		);

		// Block delimiters, paired the same way as the WordPress block parser does.
		$skipped_ranges = array();
		$stack = array();
		$delimiter_pattern = '/<!--\s+(?P<closer>\/)?wp:(?P<namespace>[a-z][a-z0-9_-]*\/)?(?P<name>[a-z][a-z0-9_-]*)\s+(?P<attrs>{(?:(?:[^}]+|}+(?=})|(?!}\s+\/?-->).)*+)?}\s+)?(?P<void>\/)?-->/s';

		if ( preg_match_all( $delimiter_pattern, $content, $delimiters, PREG_SET_ORDER | PREG_OFFSET_CAPTURE ) ) {
			foreach ( $delimiters as $delimiter ) {
				$offset = $delimiter[0][1];
				$end = $offset + strlen( $delimiter[0][0] );
				$namespace = isset( $delimiter['namespace'] ) && '' !== $delimiter['namespace'][0] ? $delimiter['namespace'][0] : 'core/';
				$block_name = $namespace . $delimiter['name'][0];

				if ( isset( $delimiter['closer'] ) && '/' === $delimiter['closer'][0] ) {
					$opener = array_pop( $stack );
					if ( $opener && $opener['skip_inner'] ) {
						$skipped_ranges[] = array( $opener['inner_start'], $offset );
					}
					continue;
				}

				if ( isset( $wprm_blocks[ $block_name ] ) ) {
					$attributes = isset( $delimiter['attrs'] ) && '' !== $delimiter['attrs'][0] ? json_decode( $delimiter['attrs'][0], true ) : array();
					$id = is_array( $attributes ) && isset( $attributes['id'] ) ? intval( $attributes['id'] ) : 0;

					if ( $id ) {
						// Right before the closing brace of the attributes.
						$ref_at = $delimiter['attrs'][1] + strlen( rtrim( $delimiter['attrs'][0] ) ) - 1;
						$occurrences[] = self::get_itemlist_source_occurrence( $wprm_blocks[ $block_name ], $offset, $id, 'block', $ref_at );
					}
				}

				if ( ! isset( $delimiter['void'] ) || '/' !== $delimiter['void'][0] ) {
					$stack[] = array(
						'inner_start' => $end,
						// These dynamic blocks render from their id and drop the inner content they saved.
						'skip_inner' => isset( $wprm_blocks[ $block_name ] ),
					);
				}
			}
		}

		// Like the block parser, an opener that's never closed takes the rest of the content.
		foreach ( $stack as $opener ) {
			if ( $opener['skip_inner'] ) {
				$skipped_ranges[] = array( $opener['inner_start'], strlen( $content ) );
			}
		}

		// Blocks inside a skipped block don't render either.
		$occurrences = array_values(
			array_filter(
				$occurrences,
				function( $occurrence ) use ( $skipped_ranges ) {
					return ! self::is_offset_in_ranges( $occurrence['offset'], $skipped_ranges );
				}
			)
		);

		$shortcode_tags = array(
			'wprm-list' => 'list',
			'wprm-recipe-roundup-item' => 'roundup',
		);
		$shortcode_pattern = get_shortcode_regex( array_keys( $shortcode_tags ) );
		if ( preg_match_all( '/' . $shortcode_pattern . '/s', $content, $matches, PREG_SET_ORDER | PREG_OFFSET_CAPTURE ) ) {
			foreach ( $matches as $match ) {
				$offset = $match[0][1];

				// Escaped as [[shortcode]], output as text.
				if ( '[' === $match[1][0] && ']' === $match[6][0] ) {
					continue;
				}

				if ( self::is_offset_in_ranges( $offset, $skipped_ranges ) ) {
					continue;
				}

				$attributes = shortcode_parse_atts( stripslashes( $match[3][0] ) );
				$id = is_array( $attributes ) && isset( $attributes['id'] ) ? intval( $attributes['id'] ) : 0;

				if ( $id ) {
					// Right after the attributes.
					$ref_at = $match[3][1] + strlen( $match[3][0] );
					$occurrences[] = self::get_itemlist_source_occurrence( $shortcode_tags[ $match[2][0] ], $offset, $id, 'shortcode', $ref_at );
				}
			}
		}

		usort(
			$occurrences,
			function( $a, $b ) {
				if ( $a['offset'] === $b['offset'] ) {
					return 0;
				}

				return $a['offset'] < $b['offset'] ? -1 : 1;
			}
		);

		return $occurrences;
	}

	/**
	 * Build a source occurrence.
	 *
	 * @since	20.0.0
	 * @param	string $type	list or roundup.
	 * @param	int    $offset	Offset in the content.
	 * @param	int    $id		List id or roundup item post id.
	 * @param	string $syntax	block or shortcode.
	 * @param	int    $ref_at	Offset where an attribute can be added.
	 */
	private static function get_itemlist_source_occurrence( $type, $offset, $id, $syntax, $ref_at ) {
		$occurrence = array(
			'type' => $type,
			'offset' => $offset,
			'syntax' => $syntax,
			'ref_at' => $ref_at,
		);
		$occurrence[ 'list' === $type ? 'list_id' : 'post_id' ] = $id;

		return $occurrence;
	}

	/**
	 * Check if an offset falls within one of the given ranges.
	 *
	 * @since	20.0.0
	 * @param	int   $offset Offset to check.
	 * @param	array $ranges Ranges as array( start, end ), end exclusive.
	 */
	private static function is_offset_in_ranges( $offset, $ranges ) {
		foreach ( $ranges as $range ) {
			if ( $offset >= $range[0] && $offset < $range[1] ) {
				return true;
			}
		}

		return false;
	}

	/**
	 * Whether the recipe or post a roundup item points at is in the trash.
	 *
	 * @since	20.0.0
	 * @param	int $post_id Recipe or post ID.
	 * @return	bool
	 */
	private static function is_in_trash( $post_id ) {
		return 'trash' === get_post_status( intval( $post_id ) );
	}

	/**
	 * Get internal post ids from a roundup list.
	 *
	 * @since	10.3.0
	 * @param	mixed $list List object to get ids for.
	 */
	private static function get_internal_post_ids_for_list( $list ) {
		$post_ids = array();

		if ( ! $list || ! method_exists( $list, 'items' ) ) {
			return $post_ids;
		}

		$items = $list->items();
		foreach ( $items as $item ) {
			if ( ! is_array( $item ) || ! isset( $item['type'] ) || 'roundup' !== $item['type'] ) {
				continue;
			}

			$data = isset( $item['data'] ) ? $item['data'] : array();
			if ( ! is_array( $data ) || ! isset( $data['type'] ) ) {
				continue;
			}

			if ( ( 'internal' === $data['type'] || 'post' === $data['type'] ) && ! empty( $data['id'] ) ) {
				$post_ids[] = intval( $data['id'] );
			}
		}

		return $post_ids;
	}

	/**
	 * Deduplicate post ids while preserving their first occurrence.
	 *
	 * @since	10.3.0
	 * @param	array $post_ids Post ids to deduplicate.
	 */
	private static function get_deduplicated_itemlist_post_ids( $post_ids ) {
		$deduplicated = array();
		$seen = array();

		foreach ( $post_ids as $post_id ) {
			$post_id = intval( $post_id );

			if ( ! $post_id || isset( $seen[ $post_id ] ) ) {
				continue;
			}

			$seen[ $post_id ] = true;
			$deduplicated[] = $post_id;
		}

		return $deduplicated;
	}

	/**
	 * Get recipe roundup items from the content.
	 *
	 * @since    4.3.0
	 * @param    mixed $content Content to get the recipe roundup items from.
	 */
	public static function get_items_from_content( $content ) {
		$post_ids = array();

		$recipe_shortcodes = array();
		$pattern = get_shortcode_regex( array( 'wprm-recipe-roundup-item' ) );

		if ( preg_match_all( '/' . $pattern . '/s', $content, $matches ) && array_key_exists( 2, $matches ) ) {
			foreach ( $matches[2] as $key => $value ) {
				if ( 'wprm-recipe-roundup-item' === $value ) {
					$recipe_shortcodes[ $matches[0][ $key ] ] = shortcode_parse_atts( stripslashes( $matches[3][ $key ] ) );
				}
			}
		}

		foreach ( $recipe_shortcodes as $shortcode => $shortcode_options ) {
			$post_id = isset( $shortcode_options['id'] ) ? intval( $shortcode_options['id'] ) : 0;

			if ( $post_id ) {
				$post_ids[] = $post_id;
			}
		}

		return $post_ids;
	}

	/**
	 * Register the meta fields in the REST API.
	 *
	 * @since    4.3.0
	 */
	public static function meta_fields_in_rest() {
		register_meta( 'post', 'wprm-recipe-roundup-name', array( 'show_in_rest' => true, 'single' => true ) );
		register_meta( 'post', 'wprm-recipe-roundup-description', array( 'show_in_rest' => true, 'single' => true ) );
	}

	/**
	 * Output for the recipe roundup item shortcode.
	 *
	 * @since    4.3.0
	 * @param    array $atts Options passed along with the shortcode.
	 */
	public static function shortcode( $atts ) {
		$atts = shortcode_atts(
			array(
				'id' => false,
				'align' => '',
				'link' => '',
				'image' => '',
				'image_url' => '',
				'credit' => '',
				'summary' => '',
				'name' => '',
				'button' => '',
				'template' => '',
				'nofollow' => false,
				'newtab' => true,
			),
			$atts,
			'wprm_recipe_roundup_item'
		);

		$recipe = false;
		$recipe_template = trim( $atts['template'] );
		$recipe_id = intval( $atts['id'] );
		self::$roundup_overrides = array();

		if ( $recipe_id ) {
			// A recipe or post in the trash is no longer on the site: never show it, also not to
			// a user who could still read it. Only the block editor's preview shows it.
			if ( self::is_in_trash( $recipe_id ) && ! WPRM_Context::is_gutenberg_preview() ) {
				return '';
			}

			$type = 'internal';
			$recipe = WPRM_Recipe_Manager::get_recipe( $recipe_id );

			if ( $atts['image'] && 0 < intval( $atts['image'] ) ) { self::$roundup_overrides['image_id'] = intval( $atts['image'] ); }
			if ( $atts['name'] ) 	{ self::$roundup_overrides['name'] = self::sanitize_roundup_text( $atts['name'] ); }
			if ( $atts['summary'] ) { self::$roundup_overrides['summary'] = self::sanitize_roundup_text( $atts['summary'], true ); }

			// If no recipe was found, maybe it was of a "post" type instead.
			if ( ! $recipe ) {
				$post = get_post( $recipe_id );

				if ( $post && WPRM_POST_TYPE !== $post->post_type ) {
					$type = 'post';

					$image = $atts['image'] && 0 < intval( $atts['image'] ) ? intval( $atts['image'] ) : get_post_thumbnail_id( $post );
					$name = self::sanitize_roundup_text( $atts['name'] );
					$summary = self::sanitize_roundup_text( $atts['summary'], true );

					$recipe_data = array(
						'type' => 'food',
						'parent_id' => true,
						'parent_url' => get_permalink( $post ),
						'permalink' => get_permalink( $post ),
						'post_status' => $post->post_status,
						'name' => $name ? $name : $post->post_title,
						'summary' => $summary ? $summary : '',
						'image_id' => $image,
						'parent_url_new_tab' => false,
						'parent_url_nofollow' => false,
						'parent_url_noopener' => false,
					);

					$recipe = new WPRM_Recipe_Shell( $recipe_data );
				}
			}

			// Only display published recipes/posts.
			if ( WPRM_Settings::get( 'recipe_roundup_published_only' ) ) {
				if ( $recipe && 'publish' !== $recipe->post_status() ) {
					// If not in Gutenberg preview, return empty shortcode.
					if ( ! WPRM_Context::is_gutenberg_preview() ) {
						return '';
					}
				}
			}
		} else {
			$type = 'external';
			$link = esc_url_raw( rawurldecode( $atts['link'] ) );
			$recipe_data = array(
				'type' => 'food',
				'parent_id' => true,
				'parent_url' => $link,
				'parent_external' => true,
				'permalink' => $link,
				'name' => self::sanitize_roundup_text( $atts['name'] ),
				'summary' => self::sanitize_roundup_text( $atts['summary'], true ),
				'parent_url_new_tab' => $atts['newtab'] ? true : false,
				'parent_url_nofollow' => $atts['nofollow'] ? true : false,
				'parent_url_noopener' => WPRM_Settings::get( 'recipe_roundup_external_noopener' ),
				'credit' => self::sanitize_roundup_text( $atts['credit'] ),
			);

			$image_id = intval( $atts['image'] );
			if ( -1 === $image_id ) {
				$recipe_data['image_id'] = 'url';
				$recipe_data['image_url'] = esc_url_raw( $atts['image_url'] );
			} else {
				$recipe_data['image_id'] = $image_id;
			}

			$recipe = new WPRM_Recipe_Shell( $recipe_data );
		}

		// Both internal and external.
		if ( $atts['button'] ) { self::$roundup_overrides['roundup_link_button_text'] = self::sanitize_roundup_text( $atts['button'] ); }

		if ( $recipe ) {
			$template = self::resolve_template( $atts['template'], $recipe->type() );

			if ( $template ) {
				WPRM_Assets::load();

				// Add to used templates.
				WPRM_Template_Manager::add_used_template( $template );

				$align_class = '';
				if ( isset( $atts['align'] ) && $atts['align'] ) {
					$align_class = ' align' . esc_attr( $atts['align'] );
				}

				$output = '<div class="wprm-recipe wprm-recipe-roundup-item wprm-recipe-roundup-item-' . esc_attr( $recipe->id() ) . ' wprm-recipe-template-' . esc_attr( $template['slug'] ) . esc_attr( $align_class ) . '" data-servings="' . esc_attr( $recipe->servings() ). '">';

				// Add filters for overrides and immediately remove after doing shortcode.
				add_filter( 'wprm_recipe_roundup_link_text', array( __CLASS__, 'roundup_link_text_override' ) );
				if ( 'internal' === $type ) {
					add_filter( 'wprm_recipe_field', array( __CLASS__, 'recipe_field_overrides' ), 10, 2 );
					WPRM_Template_Shortcodes::set_current_recipe_id( $recipe->id() );
					$output .= do_shortcode( $template['html'] );
					WPRM_Template_Shortcodes::set_current_recipe_id( false );
					remove_filter( 'wprm_recipe_field', array( __CLASS__, 'recipe_field_overrides' ), 10, 2 );
				} else {
					WPRM_Template_Shortcodes::set_current_recipe_shell( $recipe );
					$output .= do_shortcode( $template['html'] );
					WPRM_Template_Shortcodes::set_current_recipe_shell( false );
				}
				remove_filter( 'wprm_recipe_roundup_link_text', array( __CLASS__, 'roundup_link_text_override' ) );

				$output .= '</div>';

				return $output;
			}
		}

		return '';
	}

	/** Resolve the actual roundup template, shared by rendering and preview metadata. */
	public static function resolve_template( $slug, $recipe_type = 'food' ) {
		$slug = trim( $slug );
		$template = $slug ? WPRM_Template_Manager::get_template_by_slug( $slug ) : false;
		return $template ? $template : WPRM_Template_Manager::get_template_by_type( 'roundup', $recipe_type );
	}

	/**
	 * Maybe apply overrides to recipe fields.
	 *
	 * @since    8.0.0
	 * @param    mixed $output	Current recipe field output.
	 * @param    mixed $field	Current recipe field getting output.
	 */
	public static function recipe_field_overrides( $output, $field ) {
		foreach ( self::$roundup_overrides as $key => $value ) {
			if ( $value && $field === $key ) {
				return $value;
			}
		}

		return $output;
	}

	/**
	 * Maybe apply override to the roundup link text..
	 *
	 * @since    8.0.0
	 * @param    mixed $output	Current roundup link text.
	 */
	public static function roundup_link_text_override( $output ) {
		if ( isset( self::$roundup_overrides['roundup_link_button_text'] ) && self::$roundup_overrides['roundup_link_button_text'] ) {
			return self::$roundup_overrides['roundup_link_button_text'];
		}

		return $output;
	}

	/**
	 * Sanitize user-supplied text for roundup fields.
	 *
	 * @since	10.2.3
	 * @param	string $text Text to sanitize.
	 */
	private static function sanitize_roundup_text( $text, $multiline = false ) {
		if ( is_array( $text ) || is_object( $text ) ) {
			return '';
		}

		if ( ! is_string( $text ) ) {
			$text = (string) $text;
		}

		// Decode shortcode-provided values before sanitizing.
		$text = rawurldecode( $text );

		if ( $multiline ) {
			$text = str_replace( '%0A', '<br/>', $text );
		}

		return WPRM_Shortcode_Helper::sanitize_html( $text );
	}
}

WPRM_Recipe_Roundup::init();
