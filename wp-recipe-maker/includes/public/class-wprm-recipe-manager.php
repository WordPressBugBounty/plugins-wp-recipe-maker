<?php
/**
 * Responsible for returning recipes.
 *
 * @link       https://bootstrapped.ventures
 * @since      1.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Responsible for returning recipes.
 *
 * @since      1.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Recipe_Manager {

	/**
	 * Recipes that have already been requested for easy subsequent access.
	 *
	 * @since    1.0.0
	 * @access   private
	 * @var      array    $recipes    Array containing recipes that have already been requested for easy access.
	 */
	private static $recipes = array();

	/**
	 * Array of posts with the recipes in them.
	 *
	 * @since    4.2.0
	 * @access   private
	 * @var      array    $posts    Array containing posts with recipes in them.
	 */
	private static $posts = array();

	/** @var array Public rendering posts remembered per recipe, for this request only. */
	private static $public_render_contexts = array();

	/**
	 * Recipe cards authorized in this request, with the post rendering them.
	 *
	 * @since 20.0.0
	 * @var array
	 */
	private static $rendered_recipes = array();

	/**
	 * Register actions and filters.
	 *
	 * @since    1.0.0
	 */
	public static function init() {
		add_action( 'wp_ajax_wprm_get_recipe', array( __CLASS__, 'ajax_get_recipe' ) );
		add_action( 'wp_ajax_wprm_search_recipes', array( __CLASS__, 'ajax_search_recipes' ) );
		add_action( 'wp_ajax_wprm_search_posts', array( __CLASS__, 'ajax_search_posts' ) );
		add_action( 'wp_ajax_wprm_create_post_for_recipe', array( __CLASS__, 'ajax_create_post_for_recipe' ) );
		add_action( 'wp_ajax_wprm_add_recipe_to_post', array( __CLASS__, 'ajax_add_recipe_to_post' ) );

		add_action( 'wp_footer', array( __CLASS__, 'recipe_data_in_footer' ) );
	}

	/**
	 * Get all recipes. Should generally not be used.
	 *
	 * @since    1.2.0
	 */
	public static function get_recipes() {
		$recipes = array();

		$limit = 200;
		$offset = 0;

		while ( true ) {
			$args = array(
					'post_type' => WPRM_POST_TYPE,
					'post_status' => 'any',
					'orderby' => 'date',
					'order' => 'DESC',
					'posts_per_page' => $limit,
					'offset' => $offset,
					'suppress_filters' => true,
					'lang' => '',
			);

			$query = new WP_Query( $args );

			if ( ! $query->have_posts() ) {
				break;
			}

			$posts = $query->posts;

			foreach ( $posts as $post ) {
				// Only include recipes the user can read/edit to respect WordPress access controls.
				if ( ! current_user_can( 'read_post', $post->ID ) ) {
					continue;
				}

				$recipes[ $post->ID ] = array(
					'name' => $post->post_title,
				);

				wp_cache_delete( $post->ID, 'posts' );
				wp_cache_delete( $post->ID, 'post_meta' );
			}

			$offset += $limit;
			wp_cache_flush();
		}

		return $recipes;
	}

	/**
	 * How many posts get_latest_readable_posts() checks at most, readable or not.
	 *
	 * @since    20.0.0
	 * @var      int
	 */
	const LATEST_READABLE_MAX_CHECKED = 200;

	/**
	 * The newest posts the current user may read, newest first, then by highest ID. Posts the
	 * user may not read (other users' drafts, for example) are skipped and the next ones taken,
	 * so they cannot crowd out older readable posts. Used by the picker's search without a
	 * search term only.
	 *
	 * To keep this bounded on a site with many unreadable posts, it looks at no more than
	 * $limit + LATEST_READABLE_MAX_CHECKED posts in all, whatever page size a query ends up
	 * with (a pre_get_posts filter can change it); past that, fewer than $limit posts are
	 * returned. It also stops when a query brings nothing it has not seen yet.
	 *
	 * The first query asks for exactly $limit posts, so a user who can read them all costs no
	 * more than a single query did.
	 *
	 * @since    20.0.0
	 * @param    array $args  WP_Query arguments: the post type, status and so on. Order, number
	 *                        and offset are set here.
	 * @param    int   $limit Number of posts to return.
	 * @return   WP_Post[]
	 */
	public static function get_latest_readable_posts( $args, $limit ) {
		$limit = max( 1, intval( $limit ) );
		$max_checked = $limit + self::LATEST_READABLE_MAX_CHECKED;
		$posts = array();
		$seen = array();
		$checked = 0;
		$offset = 0;
		$per_page = $limit;

		$args['orderby'] = array(
			'date' => 'DESC',
			'ID' => 'DESC',
		);
		$args['no_found_rows'] = true;
		unset( $args['order'], $args['paged'], $args['nopaging'] );

		while ( count( $posts ) < $limit && $checked < $max_checked ) {
			$args['posts_per_page'] = $per_page;
			$args['offset'] = $offset;

			$query = new WP_Query( $args );
			$returned = is_array( $query->posts ) ? $query->posts : array();
			$new = 0;

			foreach ( $returned as $post ) {
				// The bound counts the posts looked at, not the page size asked for.
				if ( $checked >= $max_checked || count( $posts ) >= $limit ) {
					break;
				}

				$post = get_post( $post );

				// A post can move between two pages when one is added meanwhile; each post once.
				if ( ! $post || isset( $seen[ $post->ID ] ) ) {
					continue;
				}
				$seen[ $post->ID ] = true;
				$checked++;
				$new++;

				// The query alone does not keep out other users' drafts.
				if ( current_user_can( 'read_post', $post->ID ) ) {
					$posts[] = $post;
				}
			}

			// Nothing new: the end of the posts, or a filter that keeps giving the same ones.
			if ( 0 === $new ) {
				break;
			}

			// A shorter page than the query used is the last one. The query's own number, as a
			// filter may have changed the one asked for.
			$used_per_page = isset( $query->query_vars['posts_per_page'] ) ? intval( $query->query_vars['posts_per_page'] ) : $per_page;
			if ( 0 < $used_per_page && count( $returned ) < $used_per_page ) {
				break;
			}

			$offset += count( $returned );
			$per_page = max( 1, min( 50, $max_checked - $checked ) );
		}

		return $posts;
	}

	/**
	 * Get the x latest recipes.
	 *
	 * @since	4.0.0
	 * @param	int $limit Number of recipes to get, defaults to 10.
	 * @param	mixed $display How to display the recipes.
	 */
	public static function get_latest_recipes( $limit = 10, $display = 'name' ) {
		$recipes = array();

		$args = array(
				'post_type' => WPRM_POST_TYPE,
				'post_status' => 'any',
				'orderby' => 'date',
				'order' => 'DESC',
				'posts_per_page' => $limit,
				'offset' => 0,
				'suppress_filters' => true,
				'lang' => '',
		);

		$query = new WP_Query( $args );

		if ( $query->have_posts() ) {
			$posts = $query->posts;

			foreach ( $posts as $post ) {
				// Only include recipes the user can read/edit to respect WordPress access controls.
				if ( ! current_user_can( 'read_post', $post->ID ) ) {
					continue;
				}

				// Special case.
				if ( 'manage' === $display ) {
					$recipe = self::get_recipe( $post );

					if ( $recipe ) {
						$recipes[] = $recipe->get_data_manage();
					}

					continue;
				}

				switch ( $display ) {
					case 'id':
						$text = $post->ID . ' ' . $post->post_title;
						break;
					default:
						$text = $post->post_title;
				}

				$recipes[] = array(
					'id' =>  $post->ID,
					'text' => $text,
				);
			}
		}

		return $recipes;
	}

	/**
	 * Get latest posts.
	 *
	 * @since    9.0.0
	 * @param    int    $limit   Number of posts to get.
	 * @param    string $display Display format ('name' or 'id').
	 * @return   array  Array of posts with 'id' and 'text' keys.
	 */
	public static function get_latest_posts( $limit = 10, $display = 'name' ) {
		$posts = array();

		// Get allowed post types (exclude recipes and attachments).
		$ignore_post_types = array(
			WPRM_POST_TYPE,
			'attachment',
		);
		$public_post_types = get_post_types( array( 'public' => true ), 'names' );
		$allowed_post_types = array_diff( $public_post_types, $ignore_post_types );

		// If no allowed post types, return empty array.
		if ( empty( $allowed_post_types ) ) {
			return array();
		}

		$args = array(
			'post_type' => $allowed_post_types,
			'post_status' => 'any',
			'orderby' => 'date',
			'order' => 'DESC',
			'posts_per_page' => $limit,
			'offset' => 0,
			'suppress_filters' => true,
			'lang' => '',
		);

		$query = new WP_Query( $args );

		if ( $query->have_posts() ) {
			$query_posts = $query->posts;
			$post_type_cache = array(); // Cache post type objects.

			foreach ( $query_posts as $post ) {
				// Only include posts the user can read/edit to respect WordPress access controls.
				if ( ! current_user_can( 'read_post', $post->ID ) ) {
					continue;
				}

				// Get post type name (cached).
				if ( ! isset( $post_type_cache[ $post->post_type ] ) ) {
					$post_type_object = get_post_type_object( $post->post_type );
					$post_type_cache[ $post->post_type ] = $post_type_object ? $post_type_object->labels->singular_name : $post->post_type;
				}
				$post_type_label = $post_type_cache[ $post->post_type ];

				switch ( $display ) {
					case 'id':
						$text = $post_type_label . ' - ' . $post->ID . ' - ' . $post->post_title;
						break;
					default:
						$text = $post->post_title;
				}

				$posts[] = array(
					'id' => $post->ID,
					'text' => $text,
				);
			}
		}

		return $posts;
	}

	/**
	 * One page for Add items. Advance past the queried rows, including any removed
	 * by the caller's read_post checks. Fetch one extra to avoid a count query.
	 *
	 * @since 20.0.0
	 * @param array $args Search query.
	 * @param int   $offset Number of results already scanned.
	 * @return array Posts and next offset, or zero at the end.
	 */
	public static function get_roundup_page( $args, $offset ) {
		$limit = 50;
		$args['offset'] = $offset;
		$args['posts_per_page'] = $limit + 1;
		$args['no_found_rows'] = true;
		$args['orderby'] = array( 'date' => 'DESC', 'ID' => 'DESC' );
		if ( '' !== $args['s'] ) {
			$args['orderby'] = array( 'relevance' => 'DESC' ) + $args['orderby'];
		} else {
			unset( $args['s'] );
		}
		$query = new WP_Query( $args );
		$more = count( $query->posts ) > $limit;
		return array( array_slice( $query->posts, 0, $limit ), $more ? $offset + $limit : 0 );
	}

	/**
	 * Extra fields only requested by the list builder. Keep the same read checks and
	 * query constraints for the latest, typed search and exact ID paths.
	 */
	private static function roundup_search_filters( $taxonomies, &$args ) {
		$filters = array();
		foreach ( $taxonomies as $taxonomy ) {
			if ( ! taxonomy_exists( $taxonomy ) ) {
				continue;
			}
			$id = isset( $_POST[ $taxonomy ] ) ? absint( $_POST[ $taxonomy ] ) : 0;
			if ( $id ) {
				$args['tax_query'][] = array(
					'taxonomy' => $taxonomy,
					'terms'    => array( $id ),
				);
			}
			if ( ! empty( $_POST['include_terms'] ) ) {
				$terms = get_terms( array( 'taxonomy' => $taxonomy, 'hide_empty' => true ) );
				if ( ! is_wp_error( $terms ) ) {
					foreach ( $terms as $term ) {
						$filters[ $taxonomy ][] = array( 'id' => $term->term_id, 'name' => self::roundup_term_label( $term ) );
					}
				}
			}
		}
		return $filters;
	}

	private static function roundup_term_label( $term ) {
		$name = $term->name;
		if ( 'wprm_suitablefordiet' === $term->taxonomy ) {
			$labels = WPRM_Taxonomies::get_diet_taxonomy_terms();
			$label = get_term_meta( $term->term_id, 'wprm_term_label', true );
			$name = $label ? $label : ( isset( $labels[ $name ] ) ? $labels[ $name ] : $name );
		}
		return self::search_details_text( $name );
	}

	private static function roundup_search_details( $post, $taxonomies ) {
		$labels = array();
		foreach ( $taxonomies as $taxonomy ) {
			$terms = get_the_terms( $post, $taxonomy );
			if ( $terms && ! is_wp_error( $terms ) ) {
				foreach ( $terms as $term ) {
					$labels[] = self::roundup_term_label( $term );
				}
			}
		}
		return array(
			'image_url' => get_the_post_thumbnail_url( $post, 'thumbnail' ),
			'terms'     => $labels,
		);
	}

	/**
	 * Search for recipes by keyword.
	 *
	 * @since    1.8.0
	 */
	public static function ajax_search_recipes() {
		if ( check_ajax_referer( 'wprm', 'security', false ) ) {
			// Require edit_posts capability to prevent unauthorized access.
			if ( ! current_user_can( 'edit_posts' ) ) {
				wp_send_json_error( array(
					'message' => __( 'You do not have permission to perform this action.', 'wp-recipe-maker' ),
				) );
				wp_die();
			}

			$search = isset( $_POST['search'] ) ? sanitize_text_field( wp_unslash( $_POST['search'] ) ) : ''; // Input var okay.

			// The recipe editor's "Duplicate a recipe" asks for a date and the post a recipe is used
			// in as well, in a separate "details" list. Other callers don't ask and get what they always got.
			$details = isset( $_POST['details'] ) ? rest_sanitize_boolean( wp_unslash( $_POST['details'] ) ) : false; // Input var okay.

			$recipes = array();
			$recipes_with_id = array();
			$recipes_details = array();

			$args = array(
				'post_type' => WPRM_POST_TYPE,
				'post_status' => 'any',
				'posts_per_page' => 100,
				's' => $search,
				'suppress_filters' => true,
				'lang' => '',
			);

			$roundup = $details && ! empty( $_POST['roundup'] );
			if ( $roundup ) {
				$taxonomies = array( 'wprm_course', 'wprm_cuisine', 'wprm_suitablefordiet' );
				$filters = self::roundup_search_filters( $taxonomies, $args );
			}

			$offset = $roundup && isset( $_POST['roundup_offset'] ) ? absint( $_POST['roundup_offset'] ) : 0;
			if ( $roundup ) {
				list( $posts, $next_offset ) = self::get_roundup_page( $args, $offset );
			} elseif ( $details && '' === $search ) {
				// Without a search, the latest recipes the user can read.
				unset( $args['s'] );
				$posts = self::get_latest_readable_posts( $args, 20 );
			} else {
				$query = new WP_Query( $args );
				$posts = $query->posts;
			}

			// If searching for number, include exact result first.
			if ( ! $offset && is_numeric( $search ) ) {
				$id = abs( intval( $search ) );

				if ( $id > 0 ) {
					$tax_query = isset( $args['tax_query'] ) ? $args['tax_query'] : array();
					$args = array(
						'tax_query' => $tax_query,
						'post_type' => WPRM_POST_TYPE,
						'post_status' => 'any',
						'posts_per_page' => 100,
						'post__in' => array( $id ),
					);
	
					$query = new WP_Query( $args );
	
					$posts = array_merge( $query->posts, $posts );
				}
			}

			if ( $details ) {
				// The posts the recipes are in, in one query instead of one each.
				$parent_ids = array();
				foreach ( $posts as $post ) {
					$parent_ids[] = absint( get_post_meta( $post->ID, 'wprm_parent_post_id', true ) );
				}
				_prime_post_caches( array_unique( array_filter( $parent_ids ) ), false, false );
			}

			$found = array();

			foreach ( $posts as $post ) {
				// The exact result for a number can also match the search; each recipe once.
				if ( isset( $found[ $post->ID ] ) ) {
					continue;
				}

				// Only include recipes the user can read/edit to respect WordPress access controls.
				if ( ! current_user_can( 'read_post', $post->ID ) ) {
					continue;
				}

				$found[ $post->ID ] = true;

				$recipes[] = array(
					'id' => $post->ID,
					'text' => $post->post_title,
				);

				$recipes_with_id[] = array(
					'id' => $post->ID,
					'text' => $post->ID . ' - ' . $post->post_title,
				);

				if ( $details ) {
					$detail = self::get_search_details( $post );
					$recipes_details[] = $roundup ? $detail + self::roundup_search_details( $post, $taxonomies ) : $detail;
				}
			}

			$response = array(
				'recipes' => $recipes,
				'recipes_with_id' => $recipes_with_id,
			);

			if ( $details ) {
				$response['details'] = $recipes_details;
			}

			if ( $roundup ) {
				$response['filters'] = $filters;
				$response['next_offset'] = $next_offset;
			}

			wp_send_json_success( $response );
		}

		wp_die();
	}

	/**
	 * What the recipe picker shows for a recipe in a search: its name, date, status and the post
	 * it is used in, as plain text. The post's title is only given to who can read that post.
	 *
	 * @since    20.0.0
	 * @param    WP_Post $post Recipe post.
	 * @return   array
	 */
	private static function get_search_details( $post ) {
		$parent_id = absint( get_post_meta( $post->ID, 'wprm_parent_post_id', true ) );
		$parent = '';

		if ( $parent_id && current_user_can( 'read_post', $parent_id ) ) {
			$parent_post = get_post( $parent_id );

			if ( $parent_post && WPRM_POST_TYPE !== $parent_post->post_type ) {
				$parent = $parent_post->post_title;
			}
		}

		return array(
			'id' => $post->ID,
			'name' => self::search_details_text( $post->post_title ),
			'date' => self::search_details_text( get_the_date( '', $post ) ),
			'parent' => self::search_details_text( $parent ),
			'status' => self::search_details_status( $post ),
		);
	}

	/**
	 * Plain text for the search details: no tags, entities decoded, so the editor shows it as text.
	 * Also used for the lists' details (WPRM_List_Manager).
	 *
	 * @since    20.0.0
	 * @param    mixed $text Text that may hold HTML.
	 * @return   string
	 */
	public static function search_details_text( $text ) {
		return trim( html_entity_decode( wp_strip_all_tags( (string) $text ), ENT_QUOTES, 'UTF-8' ) );
	}

	/**
	 * The status of a post for the search details, like "Draft", or nothing when it is published.
	 *
	 * @since    20.0.0
	 * @param    WP_Post $post Recipe, list or other post.
	 * @return   string
	 */
	public static function search_details_status( $post ) {
		if ( 'publish' === $post->post_status ) {
			return '';
		}

		$status = get_post_status_object( $post->post_status );

		return $status ? self::search_details_text( $status->label ) : '';
	}

	/**
	 * Whether the current user may read a post. A visitor has no capabilities at all,
	 * so for a visitor this is whether anybody can view the post.
	 *
	 * @since    20.0.0
	 * @param    mixed $post Post or ID of the post.
	 * @return   bool
	 */
	public static function current_user_can_read_post( $post ) {
		// get_post() falls back to the global post for an empty value.
		$post = $post instanceof WP_Post || 0 < intval( $post ) ? get_post( $post ) : null;

		if ( ! $post instanceof WP_Post ) {
			return false;
		}

		return is_user_logged_in() ? current_user_can( 'read_post', $post->ID ) : is_post_publicly_viewable( $post );
	}

	/**
	 * Whether the current user may learn the title of the post a recipe is in.
	 *
	 * Behind WPRM_Recipe::parent_post_name(), so it runs for every visitor on the front end.
	 * A post with a publicly viewable status is named for everybody, as it always was, whatever
	 * its post type. Any other status (draft, pending, future, private, trash, a custom one)
	 * only for who may read that post, or for a visitor on a validated public preview of it.
	 * A post that does not exist has nothing to hide.
	 *
	 * The URL needs no such check: WordPress itself gives the plain URL ("?p=", "?page_id="),
	 * without the slug, for a post that is not public to who may not read it.
	 *
	 * @since    20.0.0
	 * @param    mixed $post Post or ID of the post.
	 * @return   bool
	 */
	public static function current_user_can_see_parent_post( $post ) {
		// get_post() falls back to the global post for an empty value.
		$post = $post instanceof WP_Post || 0 < intval( $post ) ? get_post( $post ) : null;

		if ( ! $post instanceof WP_Post ) {
			return true;
		}

		if ( is_post_status_viewable( get_post_status( $post ) ) ) {
			return true;
		}

		// A visitor who opened a valid Public Post Preview link is looking at that post.
		if ( WPRM_Compatibility::is_public_post_preview( $post->ID ) ) {
			return true;
		}

		return current_user_can( 'read_post', $post->ID );
	}

	/**
	 * How the Manage page and the dashboard describe the post a recipe or list is used in.
	 *
	 * These pages can be opened up to users who cannot read every post, so like the search
	 * details above this only gives what the current user may see of that post: nothing but
	 * its ID when they cannot read it, and its title, status and link, without its body or
	 * password, when they can read but not edit it. Who can edit the post gets it in full.
	 *
	 * @since    20.0.0
	 * @param    mixed $parent_post_id ID of the parent post, empty when there is none.
	 * @return   array Values for parent_post, parent_post_url, parent_post_edit_url and parent_post_hidden.
	 *                 parent_post is a WP_Post, false, or for a post the user reads but cannot edit
	 *                 a plain object with only ID, post_title, post_status and post_type.
	 */
	public static function get_parent_post_manage_data( $parent_post_id ) {
		// The same test as current_user_can_read_post(): absint() would turn a corrupt negative ID into another post.
		$parent_post_id = 0 < intval( $parent_post_id ) ? intval( $parent_post_id ) : 0;
		$parent_post = $parent_post_id ? get_post( $parent_post_id ) : false;

		$data = array(
			'parent_post' => $parent_post,
			'parent_post_url' => '',
			'parent_post_edit_url' => '',
			'parent_post_hidden' => false,
		);

		if ( ! $parent_post instanceof WP_Post ) {
			return $data;
		}

		if ( ! self::current_user_can_read_post( $parent_post ) ) {
			$data['parent_post'] = false;
			$data['parent_post_hidden'] = true;

			return $data;
		}

		$data['parent_post_url'] = get_permalink( $parent_post );
		$data['parent_post_edit_url'] = get_edit_post_link( $parent_post_id );

		if ( ! current_user_can( 'edit_post', $parent_post_id ) ) {
			$data['parent_post'] = (object) array(
				'ID' => $parent_post->ID,
				'post_title' => $parent_post->post_title,
				'post_status' => $parent_post->post_status,
				'post_type' => $parent_post->post_type,
			);
		}

		return $data;
	}

	/**
	 * Search for posts by keyword.
	 *
	 * @since    9.0.0
	 */
	public static function ajax_search_posts() {
		if ( check_ajax_referer( 'wprm', 'security', false ) ) {
			// Require edit_posts capability to prevent unauthorized access.
			if ( ! current_user_can( 'edit_posts' ) ) {
				wp_send_json_error( array(
					'message' => __( 'You do not have permission to perform this action.', 'wp-recipe-maker' ),
				) );
				wp_die();
			}

			$search = isset( $_POST['search'] ) ? sanitize_text_field( wp_unslash( $_POST['search'] ) ) : ''; // Input var okay.

			// The post picker (Roundup, Add recipe to post) asks for the type, date and status as
			// well, in a separate "details" list. Other callers don't ask and get what they always got.
			$details = isset( $_POST['details'] ) ? rest_sanitize_boolean( wp_unslash( $_POST['details'] ) ) : false; // Input var okay.

			$found_posts = array();
			$found_posts_with_id = array();
			$found_posts_details = array();
			$seen_post_ids = array(); // Track post IDs to prevent duplicates.

			// Get allowed post types (exclude recipes and attachments).
			$ignore_post_types = array(
				WPRM_POST_TYPE,
				'attachment',
			);
			$public_post_types = get_post_types( array( 'public' => true ), 'names' );
			$allowed_post_types = array_diff( $public_post_types, $ignore_post_types );

			// If no allowed post types, return empty results.
			if ( empty( $allowed_post_types ) ) {
				wp_send_json_success( array(
					'posts' => array(),
					'posts_with_id' => array(),
				) );
				wp_die();
			}

			$args = array(
				'post_type' => $allowed_post_types,
				'post_status' => 'any',
				'posts_per_page' => 100,
				's' => $search,
				'suppress_filters' => true,
				'lang' => '',
			);

			$roundup = $details && ! empty( $_POST['roundup'] );
			if ( $roundup ) {
				$taxonomies = array( 'category' );
				$filters = self::roundup_search_filters( $taxonomies, $args );
			}

			$offset = $roundup && isset( $_POST['roundup_offset'] ) ? absint( $_POST['roundup_offset'] ) : 0;
			if ( $roundup ) {
				list( $posts, $next_offset ) = self::get_roundup_page( $args, $offset );
			} elseif ( $details && '' === $search ) {
				// Without a search, the latest posts the user can read.
				unset( $args['s'] );
				$posts = self::get_latest_readable_posts( $args, 20 );
			} else {
				$query = new WP_Query( $args );
				$posts = $query->posts;
			}

			// If searching for number, include exact result first.
			if ( ! $offset && is_numeric( $search ) ) {
				$id = abs( intval( $search ) );

				if ( $id > 0 ) {
					$tax_query = isset( $args['tax_query'] ) ? $args['tax_query'] : array();
					$args = array(
						'tax_query' => $tax_query,
						'post_type' => $allowed_post_types,
						'post_status' => 'any',
						'posts_per_page' => 100,
						'post__in' => array( $id ),
					);
	
					$query = new WP_Query( $args );
	
					// Merge and deduplicate by post ID.
					$id_posts = array();
					foreach ( $query->posts as $id_post ) {
						$id_posts[ $id_post->ID ] = $id_post;
					}
					foreach ( $posts as $post ) {
						if ( ! isset( $id_posts[ $post->ID ] ) ) {
							$id_posts[ $post->ID ] = $post;
						}
					}
					$posts = array_values( $id_posts );
				}
			}

			foreach ( $posts as $post ) {
				// Skip if we've already processed this post ID.
				if ( isset( $seen_post_ids[ $post->ID ] ) ) {
					continue;
				}

				// Only include posts the user can read/edit to respect WordPress access controls.
				if ( ! current_user_can( 'read_post', $post->ID ) ) {
					continue;
				}

				// Mark this post ID as seen.
				$seen_post_ids[ $post->ID ] = true;

				$found_posts[] = array(
					'id' => $post->ID,
					'text' => $post->post_title,
				);

				// Get post type name.
				$post_type_object = get_post_type_object( $post->post_type );
				$post_type_label = $post_type_object ? $post_type_object->labels->singular_name : $post->post_type;

				$found_posts_with_id[] = array(
					'id' => $post->ID,
					'text' => $post_type_label . ' - ' . $post->ID . ' - ' . $post->post_title,
				);

				if ( $details ) {
					$detail = array(
						'id' => $post->ID,
						'name' => self::search_details_text( $post->post_title ),
						'type' => self::search_details_text( $post_type_label ),
						'date' => self::search_details_text( get_the_date( '', $post ) ),
						'status' => self::search_details_status( $post ),
					);
					$found_posts_details[] = $roundup ? $detail + self::roundup_search_details( $post, $taxonomies ) : $detail;
				}
			}

			$response = array(
				'posts' => $found_posts,
				'posts_with_id' => $found_posts_with_id,
			);

			if ( $details ) {
				$response['details'] = $found_posts_details;
			}

			if ( $roundup ) {
				$response['filters'] = $filters;
				$response['next_offset'] = $next_offset;
			}

			wp_send_json_success( $response );
		}

		wp_die();
	}

	/**
	 * Get recipe data by ID through AJAX.
	 *
	 * @since    1.0.0
	 */
	public static function ajax_get_recipe() {
		if ( check_ajax_referer( 'wprm', 'security', false ) ) {
			// Require edit_posts capability to prevent unauthorized access.
			if ( ! current_user_can( 'edit_posts' ) ) {
				wp_send_json_error( array(
					'message' => __( 'You do not have permission to perform this action.', 'wp-recipe-maker' ),
				) );
				wp_die();
			}

			$recipe_id = isset( $_POST['recipe_id'] ) ? intval( $_POST['recipe_id'] ) : 0; // Input var okay.

			if ( $recipe_id > 0 ) {
				// Only return recipe data if the user can read/edit the recipe.
				if ( ! current_user_can( 'read_post', $recipe_id ) ) {
					wp_send_json_error( array(
						'message' => __( 'You do not have permission to access this recipe.', 'wp-recipe-maker' ),
					) );
					wp_die();
				}
			}

			$recipe = self::get_recipe( $recipe_id );
			$recipe_data = $recipe ? $recipe->get_data() : array();

			wp_send_json_success( array(
				'recipe' => $recipe_data,
			) );
		}

		wp_die();
	}

	/**
	 * Get user's editor preference (block or classic).
	 *
	 * @since    1.0.0
	 * @return   bool True if user prefers block editor, false for classic editor.
	 */
	private static function get_user_editor_preference() {
		return self::user_uses_block_editor();
	}

	/**
	 * Whether a new post of the current user opens in the block editor.
	 *
	 * With the Classic Editor plugin active, the person's own choice counts when the site lets
	 * people choose, and otherwise the site's choice (the plugin's option, classic by default).
	 *
	 * @since    20.0.0
	 * @return   bool
	 */
	public static function user_uses_block_editor() {
		if ( ! class_exists( 'Classic_Editor' ) ) {
			return ! ( function_exists( 'use_block_editor_for_post_type' ) && ! use_block_editor_for_post_type( 'post' ) );
		}

		$site_editor = get_option( 'classic-editor-replace', 'classic' );
		$allow_users = 'allow' === get_option( 'classic-editor-allow-users', 'disallow' );
		$user_editor = $allow_users ? get_user_meta( get_current_user_id(), 'editor', true ) : '';

		if ( 'classic' === $user_editor || 'block' === $user_editor ) {
			return 'block' === $user_editor;
		}

		return 'block' === $site_editor;
	}

	/**
	 * Determine if a post uses block editor.
	 *
	 * @since    1.0.0
	 * @param    WP_Post|int $post Post object or post ID.
	 * @return   bool True if post uses block editor, false otherwise.
	 */
	private static function post_uses_block_editor( $post ) {
		if ( function_exists( 'use_block_editor_for_post' ) ) {
			return use_block_editor_for_post( $post );
		}
		
		// Fallback: check meta if Classic Editor plugin is active
		if ( class_exists( 'Classic_Editor' ) ) {
			$post_id = is_object( $post ) ? $post->ID : absint( $post );
			$classic_remember = get_post_meta( $post_id, 'classic-editor-remember', true );
			return ( 'classic-editor' !== $classic_remember );
		}
		
		// No Classic Editor plugin, assume block editor
		return true;
	}

	/**
	 * Set editor preference meta for a post.
	 *
	 * @since    1.0.0
	 * @param    int  $post_id Post ID.
	 * @param    bool $use_block_editor Whether to use block editor.
	 * @return   string Edit link with appropriate query args.
	 */
	private static function set_post_editor_preference( $post_id, $use_block_editor ) {
		$edit_link = admin_url( add_query_arg( array(
			'post' => $post_id,
			'action' => 'edit',
		), 'post.php' ) );
		
		// Remove any existing editor preference
		delete_post_meta( $post_id, 'classic-editor-remember' );
		delete_post_meta( $post_id, '_wp_use_block_editor_for_post' );
		
		if ( class_exists( 'Classic_Editor' ) ) {
			if ( ! $use_block_editor ) {
				// User prefers classic editor
				update_post_meta( $post_id, 'classic-editor-remember', 'classic-editor' );
			} else {
				// User prefers block editor (or no preference, default to block)
				update_post_meta( $post_id, '_wp_use_block_editor_for_post', true );
				$edit_link = add_query_arg( 'classic-editor__forget', '', $edit_link );
			}
		} else {
			// Classic Editor plugin not active, ensure block editor
			update_post_meta( $post_id, '_wp_use_block_editor_for_post', true );
		}
		
		return $edit_link;
	}

	/**
	 * Format recipe content for insertion into post.
	 *
	 * @since    1.0.0
	 * @param    int  $recipe_id Recipe ID.
	 * @param    bool $use_block_editor Whether to use block format.
	 * @return   string Formatted recipe content.
	 */
	private static function format_recipe_content( $recipe_id, $use_block_editor ) {
		if ( $use_block_editor ) {
			// Use block format for block editor
			return '<!-- wp:wp-recipe-maker/recipe {"id":' . absint( $recipe_id ) . '} /-->';
		} else {
			// Use shortcode for classic editor
			return '[wprm-recipe id="' . absint( $recipe_id ) . '"]';
		}
	}

	/**
	 * Create a new post for a recipe.
	 *
	 * @since    1.0.0
	 */
	public static function ajax_create_post_for_recipe() {
		if ( check_ajax_referer( 'wprm', 'security', false ) ) {
			// Require edit_posts capability to prevent unauthorized access.
			if ( ! current_user_can( 'edit_posts' ) ) {
				wp_send_json_error( array(
					'message' => __( 'You do not have permission to perform this action.', 'wp-recipe-maker' ),
				) );
				wp_die();
			}

			$recipe_id = isset( $_POST['recipe_id'] ) ? absint( $_POST['recipe_id'] ) : 0; // Input var okay.

			if ( $recipe_id > 0 ) {
				// Placing a recipe changes it (its parent post): the same check as the place route.
				if ( ! self::current_user_can_place_recipe( $recipe_id ) ) {
					wp_send_json_error( array(
						'message' => __( 'You do not have permission to access this recipe.', 'wp-recipe-maker' ),
					) );
					wp_die();
				}

				$result = self::create_post_for_recipe( $recipe_id );

				if ( is_wp_error( $result ) ) {
					wp_send_json_error( array(
						'message' => $result->get_error_message(),
					) );
				} else {
					wp_send_json_success( array(
						'editLink' => $result['edit_link'],
					) );
				}
			} else {
				wp_send_json_error( array(
					'message' => __( 'Invalid recipe ID.', 'wp-recipe-maker' ),
				) );
			}
		}

		wp_die();
	}

	/**
	 * Create a draft post containing a recipe. The caller checks access to the recipe itself.
	 *
	 * @since    20.0.0
	 * @param    int   $recipe_id Recipe to put in the post.
	 * @param    array $args      Optional. 'post_type' (default post), 'title' (default the recipe name),
	 *                            'content' before the recipe, 'excerpt', 'meta_input' and 'guid'.
	 * @return   array|WP_Error The post_id and edit_link of the new post.
	 */
	public static function create_post_for_recipe( $recipe_id, $args = array() ) {
		$recipe = self::get_recipe( $recipe_id );

		if ( ! $recipe ) {
			return new WP_Error( 'wprm_recipe_not_found', __( 'Recipe not found.', 'wp-recipe-maker' ) );
		}

		// Validate post type capabilities
		$post_type = isset( $args['post_type'] ) ? $args['post_type'] : 'post';
		$post_type_object = get_post_type_object( $post_type );

		if ( ! $post_type_object || ! current_user_can( $post_type_object->cap->create_posts ) ) {
			return new WP_Error( 'wprm_create_post_forbidden', __( 'You do not have permission to create posts.', 'wp-recipe-maker' ) );
		}

		// Determine if post will use block editor
		$use_block_editor = self::get_user_editor_preference();

		if ( $use_block_editor && 'post' !== $post_type ) {
			$use_block_editor = function_exists( 'use_block_editor_for_post_type' )
				? use_block_editor_for_post_type( $post_type )
				: post_type_supports( $post_type, 'editor' ) && ! empty( $post_type_object->show_in_rest );
		}

		// Format content based on editor type
		$content = self::format_recipe_content( $recipe_id, $use_block_editor );

		if ( isset( $args['content'] ) && '' !== $args['content'] ) {
			$content = $args['content'] . "\n\n" . $content;
		}

		// WordPress removes slashes while storing posts.
		$post = array(
			'post_type' => $post_type,
			'post_status' => 'draft',
			'post_title' => wp_slash( isset( $args['title'] ) ? $args['title'] : sanitize_text_field( $recipe->name() ) ),
			'post_content' => wp_slash( $content ),
		);

		if ( isset( $args['excerpt'] ) ) {
			$post['post_excerpt'] = wp_slash( $args['excerpt'] );
		}

		if ( ! empty( $args['meta_input'] ) && is_array( $args['meta_input'] ) ) {
			$post['meta_input'] = $args['meta_input'];
		}

		if ( ! empty( $args['guid'] ) ) {
			$post['guid'] = $args['guid'];
		}

		$post_id = wp_insert_post( $post, true );

		if ( is_wp_error( $post_id ) ) {
			return new WP_Error( 'wprm_create_post_failed', __( 'Failed to create post: ', 'wp-recipe-maker' ) . $post_id->get_error_message() );
		}

		if ( ! $post_id ) {
			return new WP_Error( 'wprm_create_post_failed', __( 'Failed to create post.', 'wp-recipe-maker' ) );
		}

		// Set editor preference and get edit link
		$edit_link = self::set_post_editor_preference( $post_id, $use_block_editor );

		return array(
			'post_id' => $post_id,
			'edit_link' => $edit_link,
		);
	}

	/**
	 * Add recipe shortcode to an existing post.
	 *
	 * @since    1.0.0
	 */
	public static function ajax_add_recipe_to_post() {
		if ( check_ajax_referer( 'wprm', 'security', false ) ) {
			// Require edit_posts capability to prevent unauthorized access.
			if ( ! current_user_can( 'edit_posts' ) ) {
				wp_send_json_error( array(
					'message' => __( 'You do not have permission to perform this action.', 'wp-recipe-maker' ),
				) );
				wp_die();
			}

			$recipe_id = isset( $_POST['recipe_id'] ) ? absint( $_POST['recipe_id'] ) : 0; // Input var okay.
			$post_id = isset( $_POST['post_id'] ) ? absint( $_POST['post_id'] ) : 0; // Input var okay.

			if ( $recipe_id > 0 && $post_id > 0 ) {
				// The same checks as the place route: may edit the recipe, and the post is one a
				// recipe can be added to (type, status) that this person may edit.
				if ( ! self::current_user_can_place_recipe( $recipe_id ) ) {
					wp_send_json_error( array(
						'message' => __( 'You do not have permission to perform this action.', 'wp-recipe-maker' ),
					) );
					wp_die();
				}
				$target = self::check_placement_post( get_post( $post_id ) );
				if ( is_wp_error( $target ) ) {
					wp_send_json_error( array(
						'message' => $target->get_error_message(),
					) );
					wp_die();
				}

				$result = self::add_recipe_to_post( $recipe_id, $post_id );

				if ( is_wp_error( $result ) ) {
					wp_send_json_error( array(
						'message' => $result->get_error_message(),
					) );
				} else {
					wp_send_json_success( array(
						'editLink' => $result['edit_link'],
					) );
				}
			} else {
				wp_send_json_error( array(
					'message' => __( 'Invalid recipe ID or post ID.', 'wp-recipe-maker' ),
				) );
			}
		}

		wp_die();
	}

	/**
	 * Post types a recipe can be added to from "Add to a post" and "Where does this recipe go?".
	 *
	 * @since    20.0.0
	 * @return   array Post types.
	 */
	public static function get_placement_post_types() {
		return (array) apply_filters( 'wprm_place_recipe_post_types', array( 'post', 'page' ) );
	}

	/**
	 * Post statuses of the posts a recipe can be added to: what a person writes, not trash,
	 * automatic drafts or revisions.
	 *
	 * @since    20.0.0
	 * @return   array Post statuses.
	 */
	public static function get_placement_statuses() {
		return array( 'publish', 'future', 'draft', 'pending', 'private' );
	}

	/**
	 * Whether the current user may put a recipe in a post: that changes the recipe (its parent
	 * post), so it needs the right to edit the recipe.
	 *
	 * @since    20.0.0
	 * @param    int $recipe_id Recipe.
	 * @return   bool
	 */
	public static function current_user_can_place_recipe( $recipe_id ) {
		$recipe_id = absint( $recipe_id );
		return $recipe_id && WPRM_POST_TYPE === get_post_type( $recipe_id ) && current_user_can( 'edit_post', $recipe_id );
	}

	/**
	 * Whether the current user may add a recipe to this post: a type and status from
	 * get_placement_post_types() and get_placement_statuses(), and a post the user may edit.
	 *
	 * @since    20.0.0
	 * @param    WP_Post|null $post Post.
	 * @return   true|WP_Error
	 */
	public static function check_placement_post( $post ) {
		if ( ! $post || ! in_array( $post->post_type, self::get_placement_post_types(), true ) || ! in_array( $post->post_status, self::get_placement_statuses(), true ) ) {
			return new WP_Error( 'wprm_place_post', __( 'This post cannot be found.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}
		if ( ! current_user_can( 'edit_post', $post->ID ) ) {
			return new WP_Error( 'wprm_place_forbidden', __( 'You may not change this post.', 'wp-recipe-maker' ), array( 'status' => 403 ) );
		}
		return true;
	}

	/**
	 * The editor a post opens in, as WP Recipe Maker places a recipe in it.
	 *
	 * @since    20.0.0
	 * @param    WP_Post|int $post Post.
	 * @return   string 'block' or 'classic'.
	 */
	public static function get_post_editor( $post ) {
		return self::post_uses_block_editor( $post ) ? 'block' : 'classic';
	}

	/**
	 * Add a recipe at the end of an existing post, in the format of the editor the post uses.
	 * The caller checks access to the recipe and the post.
	 *
	 * The post is read again at the moment of writing, under a lock, so two requests never append
	 * from the same old content. A post someone else has open in the editor right now (the
	 * WordPress post lock) is refused: their next save would remove the recipe again. A post
	 * that already holds the recipe is left as it is ('already' in the answer).
	 *
	 * @since    20.0.0
	 * @param    int $recipe_id Recipe.
	 * @param    int $post_id   Post.
	 * @return   array|WP_Error The post_id, edit_link and already (bool).
	 */
	public static function add_recipe_to_post( $recipe_id, $post_id ) {
		$recipe = self::get_recipe( $recipe_id );

		if ( ! $recipe || ! get_post( $post_id ) ) {
			return new WP_Error( 'wprm_add_to_post_missing', __( 'Recipe or post not found.', 'wp-recipe-maker' ) );
		}

		$lock = 'place_post_' . absint( $post_id );
		if ( ! WPRM_Lock::acquire( $lock, 5 ) ) {
			return new WP_Error( 'wprm_add_to_post_busy', __( 'This post is being changed right now. Try again in a moment.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
		}

		try {
			clean_post_cache( $post_id );
			$post = get_post( $post_id );

			if ( ! function_exists( 'wp_check_post_lock' ) ) {
				require_once ABSPATH . 'wp-admin/includes/post.php';
			}
			$editing = wp_check_post_lock( $post );
			if ( $editing ) {
				$person = get_userdata( $editing );
				return new WP_Error(
					'wprm_post_locked',
					sprintf(
						// translators: 1: name of the person editing the post, 2: title of the post.
						__( '%1$s is editing "%2$s" right now. Choose another post, or add the recipe when they are done.', 'wp-recipe-maker' ),
						$person ? $person->display_name : __( 'Someone else', 'wp-recipe-maker' ),
						html_entity_decode( get_the_title( $post ), ENT_QUOTES, 'UTF-8' )
					),
					array( 'status' => 409 )
				);
			}

			if ( in_array( absint( $recipe_id ), array_map( 'absint', self::get_recipe_ids_from_content( $post->post_content ) ), true ) ) {
				return array(
					'post_id' => $post->ID,
					'edit_link' => get_edit_post_link( $post->ID, '' ),
					'already' => true,
				);
			}

			// Determine if post uses block editor (consistent with new post creation)
			$use_block_editor = self::post_uses_block_editor( $post );
			$recipe_content = self::format_recipe_content( $recipe_id, $use_block_editor );

			/**
			 * Runs between reading the post and writing it with the recipe added.
			 *
			 * @since 20.0.0
			 * @param int $post_id   Post.
			 * @param int $recipe_id Recipe.
			 */
			do_action( 'wprm_add_recipe_to_post_before_write', $post->ID, $recipe_id );

			// Read the post again, straight from the database, right before writing: a save that
			// landed since the first read is kept and the recipe is added to its text. WordPress
			// has no compare-and-save for posts, so a save in the last few milliseconds before
			// wp_update_post() is not covered, as with any two WordPress saves.
			$fresh = self::read_post_for_write( $post->ID );
			if ( is_wp_error( $fresh ) ) {
				return $fresh;
			}

			if ( in_array( absint( $recipe_id ), array_map( 'absint', self::get_recipe_ids_from_content( $fresh->post_content ) ), true ) ) {
				return array(
					'post_id' => $post->ID,
					'edit_link' => get_edit_post_link( $post->ID, '' ),
					'already' => true,
				);
			}

			// Append recipe to existing content
			$content = $fresh->post_content . "\n\n" . $recipe_content;

			// WordPress removes slashes while storing posts, so the backslashes already in the content need slashing.
			$updated = wp_update_post( array(
				'ID' => $post->ID,
				'post_content' => wp_slash( $content ),
			), true );
		} finally {
			WPRM_Lock::release( $lock );
		}

		if ( is_wp_error( $updated ) ) {
			return new WP_Error( 'wprm_add_to_post_failed', __( 'Failed to update post: ', 'wp-recipe-maker' ) . $updated->get_error_message() );
		}

		if ( ! $updated ) {
			return new WP_Error( 'wprm_add_to_post_failed', __( 'Failed to update post.', 'wp-recipe-maker' ) );
		}

		// Don't change editor preference for existing posts - use get_edit_post_link
		// which respects the post's current editor preference
		return array(
			'post_id' => $post_id,
			'edit_link' => get_edit_post_link( $post_id, '' ),
			'already' => false,
		);
	}

	/**
	 * Read a post straight from the database right before a recipe is added to it, and check
	 * again that it is a post a recipe can go in and that the current user may edit it.
	 *
	 * @since    20.0.0
	 * @param    int $post_id Post.
	 * @return   object|WP_Error Row with ID, post_type, post_status and post_content.
	 */
	private static function read_post_for_write( $post_id ) {
		global $wpdb;

		$row = $wpdb->get_row( $wpdb->prepare( "SELECT ID, post_type, post_status, post_content FROM {$wpdb->posts} WHERE ID = %d", $post_id ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Must bypass the cache.
		clean_post_cache( $post_id );

		if ( ! $row ) {
			return new WP_Error( 'wprm_place_post', __( 'This post cannot be found.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}

		$post = get_post( $post_id );
		$checked = self::check_placement_post( $post );
		if ( is_wp_error( $checked ) ) {
			return $checked;
		}
		if ( $row->post_type !== $post->post_type || $row->post_status !== $post->post_status ) {
			return new WP_Error( 'wprm_add_to_post_busy', __( 'This post is being changed right now. Try again in a moment.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
		}

		return $row;
	}

	/**
	 * Get recipe object by ID.
	 *
	 * @since    1.0.0
	 * @param		 mixed $post_or_recipe_id ID or Post Object for the recipe we want.
	 * @param		 int   $public_post_id Optional public post that embeds this recipe.
	 */
	public static function get_recipe( $post_or_recipe_id, $public_post_id = 0 ) {
		if ( 'demo' === $post_or_recipe_id ) {
			return self::get_demo_recipe();
		} elseif ( 'feature-explorer' === $post_or_recipe_id ) {
			return self::get_feature_explorer_demo_recipe();
		} else {
			$recipe_id = is_object( $post_or_recipe_id ) && $post_or_recipe_id instanceof WP_Post ? $post_or_recipe_id->ID : intval( $post_or_recipe_id );
		}

		// Check the stored post on every access, including cache hits and WP_Post inputs.
		if ( $recipe_id <= 0 ) {
			return false;
		}
		$post = get_post( $recipe_id );
		if ( ! $post instanceof WP_Post || WPRM_POST_TYPE !== $post->post_type ) {
			return false;
		}

		// Recipes are embedded publicly even when their post type is not public.
		$status = get_post_status_object( get_post_status( $post ) );
		if ( ( ! $status || ! $status->public ) && ! current_user_can( 'read_post', $recipe_id ) ) {
			// A public parent only makes up for an out-of-sync unpublished recipe.
			// Private and trashed recipes were restricted deliberately.
			if ( ! in_array( $post->post_status, array( 'draft', 'pending', 'future' ), true ) ) {
				return false;
			}

			$public_post_id = intval( $public_post_id );
			if ( ! $public_post_id ) {
				$public_post_id = intval( get_post_meta( $recipe_id, 'wprm_parent_post_id', true ) );
			}

			if ( ! WPRM_Compatibility::public_post_preview_can_read_recipe( $recipe_id )
				&& ! self::is_public_recipe_context( $recipe_id, $public_post_id ) ) {
				return false;
			}
		}

		// Only get new recipe object if it hasn't been retrieved before.
		if ( ! array_key_exists( $recipe_id, self::$recipes ) ) {
			self::$recipes[ $recipe_id ] = new WPRM_Recipe( $post );
		}

		return self::$recipes[ $recipe_id ];
	}

	/**
	 * Check if a recipe is being accessed in a public post context.
	 *
	 * A recipe status can get out of sync with its parent post. In that case the
	 * public rendering context or stored parent is authoritative.
	 *
	 * @since    10.8.4
	 * @param	 int $recipe_id Recipe ID.
	 * @param	 int $post_id Post that is rendering the recipe.
	 */
	private static function is_public_recipe_context( $recipe_id, $post_id ) {
		$post_id = intval( $post_id );
		// PPP temporarily marks its parent as published in memory. That must not
		// make unrelated recipes embedded in this preview publicly accessible.
		if ( $post_id <= 0 || $post_id === intval( $recipe_id ) || WPRM_Compatibility::is_public_post_preview( $post_id ) ) {
			return false;
		}

		$post = get_post( $post_id );
		if ( ! $post instanceof WP_Post ) {
			return false;
		}

		$status = get_post_status_object( get_post_status( $post ) );
		if ( ! $status || ! $status->public || post_password_required( $post ) ) {
			return false;
		}

		return true;
	}

	/**
	 * Validate a public rendering context before carrying it to other page lookups.
	 * This does not grant ordinary REST/AJAX access or authorize a preview parent.
	 *
	 * @since 10.9.0
	 */
	public static function can_use_public_render_context( $recipe_id, $post_id ) {
		return self::is_frontend_render_request() && ! is_feed() && self::can_access_public_render_context( $recipe_id, $post_id );
	}

	/** Check live restrictions for a public recipe/post pair. */
	private static function can_access_public_render_context( $recipe_id, $post_id ) {
		if ( ! self::is_public_recipe_context( $recipe_id, $post_id ) ) {
			return false;
		}
		$post = get_post( $recipe_id );
		if ( ! $post instanceof WP_Post || WPRM_POST_TYPE !== $post->post_type
			|| ! in_array( $post->post_status, array( 'publish', 'draft', 'pending', 'future' ), true )
			|| post_password_required( $post ) ) {
			return false;
		}
		foreach ( array( $recipe_id, $post_id ) as $id ) {
			if ( in_array( 'do_not_allow', map_meta_cap( 'read_post', get_current_user_id(), $id ), true ) ) {
				return false;
			}
		}
		return WPRM_Access::can_access( $post_id ) && WPRM_Access::can_access( $recipe_id, new WPRM_Recipe( $post ), $post_id );
	}

	/**
	 * Carry the rendering post to individual print/PDF requests when needed.
	 * Separate requests validate current access and recipe membership in the post.
	 */
	public static function public_render_context_parameters( $recipe_id, $post_id = 0 ) {
		$post_id = self::get_public_render_context( $recipe_id, $post_id );
		if ( ! $post_id || ( 'publish' === get_post_status( $recipe_id ) && $post_id === intval( get_post_meta( $recipe_id, 'wprm_parent_post_id', true ) ) ) ) {
			return array();
		}
		return array(
			'wprm_public_post' => $post_id,
		);
	}

	/** Accept a supplied post only while it is accessible and contains the recipe. */
	public static function get_public_render_post_id( $recipe_id, $parameters ) {
		if ( ! is_array( $parameters ) || ! isset( $parameters['wprm_public_post'] ) ) {
			return 0;
		}
		$post_id = $parameters['wprm_public_post'];
		if ( ! is_int( $post_id ) && ! ( is_string( $post_id ) && ctype_digit( $post_id ) ) ) {
			return 0;
		}
		$post_id = intval( $post_id );
		if ( ! self::can_access_public_render_context( $recipe_id, $post_id ) ) {
			return 0;
		}
		// Share one containment snapshot per post for this request, including empty results.
		// Access restrictions above are still checked on every lookup.
		$recipe_ids = self::get_recipe_ids_from_post( $post_id, false, true );
		return in_array( intval( $recipe_id ), array_map( 'intval', (array) $recipe_ids ), true ) ? $post_id : 0;
	}

	/**
	 * Load for a public action without changing ordinary REST/admin access.
	 *
	 * @param int   $recipe_id Recipe to load.
	 * @param array $parameters Optional public rendering context.
	 * @param int   $public_post_id Receives the validated post ID, or zero.
	 */
	public static function get_recipe_with_public_context( $recipe_id, $parameters = array(), &$public_post_id = 0 ) {
		$recipe = self::get_recipe( $recipe_id );
		$public_post_id = self::get_public_render_post_id( $recipe_id, $parameters );
		if ( $public_post_id ) {
			return self::get_recipe( $recipe_id, $public_post_id );
		}
		if ( ! $recipe || ( in_array( $recipe->post_status(), array( 'private', 'trash' ), true ) && ! current_user_can( 'read_post', $recipe_id ) )
			|| ( post_password_required( $recipe_id ) && ! current_user_can( 'edit_post', $recipe_id ) )
			|| ! WPRM_Access::can_access( $recipe_id, $recipe ) ) {
			return false;
		}
		$parent = $recipe->parent_post();
		if ( $parent && ( ( in_array( $parent->post_status, array( 'private', 'trash' ), true ) && ! current_user_can( 'read_post', $parent->ID ) )
			|| ( post_password_required( $parent ) && ! current_user_can( 'edit_post', $parent->ID ) ) ) ) {
			return false;
		}
		return $recipe;
	}

	/**
	 * Check passwords and membership restrictions before returning recipe data publicly.
	 *
	 * Recipe editors retain access even when they are not members themselves.
	 *
	 * @since 10.9.3
	 * @param int         $recipe_id     Recipe ID.
	 * @param string|null $password      Optional password supplied for the recipe itself.
	 * @param mixed       $recipe        Optional already loaded recipe.
	 */
	public static function recipe_allows_public_read( $recipe_id, $password = null, $recipe = false ) {
		$recipe_id = intval( $recipe_id );

		if ( ! $recipe instanceof WPRM_Recipe || intval( $recipe->id() ) !== $recipe_id ) {
			$recipe = self::get_recipe( $recipe_id );
		}

		if ( ! $recipe ) {
			return false;
		}

		if ( current_user_can( 'edit_post', $recipe_id ) ) {
			return true;
		}

		return self::recipe_passwords_allow_read( $recipe_id, $password )
			&& WPRM_Access::can_access( $recipe_id, $recipe );
	}

	/**
	 * Check the recipe's own password and its recorded parent's password before
	 * public output. Only refuses: callers still need the ordinary accessor.
	 *
	 * Recipe editors keep their existing access. Otherwise the recipe's own password
	 * needs a valid cookie or the matching native REST password, and the parent's
	 * password needs its cookie or edit access to that parent.
	 *
	 * @since 10.9.2
	 * @param int         $recipe_id Recipe ID.
	 * @param string|null $password  Optional password supplied for the recipe itself.
	 */
	public static function recipe_passwords_allow_read( $recipe_id, $password = null ) {
		$recipe_id = intval( $recipe_id );
		$post = $recipe_id > 0 ? get_post( $recipe_id ) : null;
		if ( ! $post instanceof WP_Post || WPRM_POST_TYPE !== $post->post_type ) {
			return false;
		}
		if ( current_user_can( 'edit_post', $recipe_id ) ) {
			return true;
		}

		if ( post_password_required( $post ) && ! ( is_string( $password ) && '' !== $password && hash_equals( $post->post_password, $password ) ) ) {
			return false;
		}

		$parent_id = intval( get_post_meta( $recipe_id, 'wprm_parent_post_id', true ) );
		if ( $parent_id > 0 && $parent_id !== $recipe_id ) {
			$parent = get_post( $parent_id );
			if ( $parent instanceof WP_Post && post_password_required( $parent ) && ! current_user_can( 'edit_post', $parent_id ) ) {
				return false;
			}
		}

		return true;
	}

	/**
	 * Whether WordPress is serving a frontend page or feed.
	 *
	 * @since 20.0.0
	 */
	private static function is_frontend_render_request() {
		return ! is_admin() && ! wp_doing_ajax() && ! wp_is_rest_endpoint();
	}

	/**
	 * Singular page this request asked for, in an ordinary page request. Its own
	 * restrictions apply to every recipe card and every footer ID on it.
	 *
	 * @since 20.0.0
	 */
	private static function get_requested_page_id() {
		if ( ! self::is_frontend_render_request() || is_feed() || ! is_singular() ) {
			return 0;
		}
		return intval( get_queried_object_id() );
	}

	/**
	 * Posts a recipe card render may rely on.
	 *
	 * - host:    post that embeds the card and stands in for the stored parent. Only in a page
	 *            request, and only when the global post is the post being rendered: the requested
	 *            page, a post in the main loop or a post whose content is being filtered. Outside
	 *            that (a sidebar after an archive loop, say) the global post can be stale, so the
	 *            stored parent stays authoritative.
	 * - lookup:  post to load an out-of-sync unpublished recipe through. The host in page requests.
	 *            Elsewhere the caller chooses the post, so get_recipe_for_card() only accepts it
	 *            after the public containment check.
	 * - checked: outside page requests, the caller's post. Its restrictions apply, it grants nothing.
	 *
	 * @since 20.0.0
	 * @param mixed $recipe_id Recipe ID.
	 * @param int   $post_id   Global post at render time.
	 */
	public static function get_card_render_context( $recipe_id, $post_id ) {
		$context = array( 'host' => 0, 'lookup' => 0, 'checked' => 0 );
		$post_id = intval( $post_id );
		if ( $post_id <= 0 || $post_id === intval( $recipe_id ) || ! get_post( $post_id ) ) {
			return $context;
		}

		if ( ! self::is_frontend_render_request() ) {
			$context['checked'] = $post_id;
		} elseif ( is_feed() ) {
			// Only the item WordPress is serving can supply the embedding post in a feed.
			$query = $GLOBALS['wp_the_query'];
			if ( $query->in_the_loop && $post_id === intval( $query->post->ID ?? 0 ) ) {
				$context['host'] = $post_id;
				$context['lookup'] = $post_id;
			} else {
				$context['checked'] = $post_id;
			}
		} elseif ( $post_id === self::get_requested_page_id() || in_the_loop() || doing_filter( 'the_content' ) ) {
			$context['host'] = $post_id;
			$context['lookup'] = $post_id;
		}
		return $context;
	}

	/**
	 * Load a recipe for a card. A caller-chosen post outside page requests only helps an
	 * out-of-sync unpublished recipe when it is public and really contains the recipe.
	 *
	 * @since 20.0.0
	 * @param mixed $recipe_id Recipe ID.
	 * @param array $context   From get_card_render_context(), lookup updated when used.
	 */
	public static function get_recipe_for_card( $recipe_id, &$context ) {
		static $checking_posts = array();
		$recipe = self::get_recipe( $recipe_id, $context['lookup'] );

		$post_id = $context['checked'];
		if ( ! $recipe && $post_id && ! isset( $checking_posts[ $post_id ] ) && is_numeric( $recipe_id )
			&& in_array( get_post_status( intval( $recipe_id ) ), array( 'draft', 'pending', 'future' ), true ) ) {
			// A builder can render this shortcode again while its post is being checked.
			$checking_posts[ $post_id ] = true;
			try {
				$verified_post_id = self::get_public_render_post_id( intval( $recipe_id ), array( 'wprm_public_post' => (string) $post_id ) );
			} finally {
				unset( $checking_posts[ $post_id ] );
			}
			if ( $verified_post_id ) {
				$context['lookup'] = $verified_post_id;
				$recipe = self::get_recipe( $recipe_id, $verified_post_id );
			}
		}
		return $recipe;
	}

	/**
	 * Membership check for a frontend recipe card or its frontend data.
	 *
	 * Every post involved is checked on its own, so a recipe-level wprm_can_access result
	 * cannot skip any of them: the requested singular page, the embedding host or the
	 * caller's post, and the stored parent whenever no host stands in for it. No containment
	 * scan: it could render builders reentrantly. Passwords keep their existing handling.
	 * Recipe editors keep access, as in recipe_allows_public_read().
	 *
	 * @since 20.0.0
	 * @param mixed $recipe  Loaded recipe.
	 * @param array $context From get_card_render_context(), or empty for a footer ID no card rendered.
	 */
	public static function recipe_allows_frontend_render( $recipe, $context = array() ) {
		if ( ! $recipe instanceof WPRM_Recipe || intval( $recipe->id() ) <= 0 ) {
			return false;
		}
		$recipe_id = intval( $recipe->id() );
		if ( current_user_can( 'edit_post', $recipe_id ) ) {
			return true;
		}

		$host = intval( $context['host'] ?? 0 );
		$post_ids = array( self::get_requested_page_id(), $host, intval( $context['checked'] ?? 0 ) );
		if ( ! $host ) {
			$post_ids[] = intval( $recipe->parent_post_id() );
		}
		foreach ( array_unique( $post_ids ) as $post_id ) {
			if ( $post_id > 0 && $post_id !== $recipe_id && ! WPRM_Access::can_access( $post_id ) ) {
				return false;
			}
		}

		return WPRM_Access::can_access( $recipe_id, $recipe, $host );
	}

	/**
	 * Remember a recipe card rendered in this request with its context, every context
	 * once, so footer data can authorize it again at serialization.
	 *
	 * @since 20.0.0
	 * @param int   $recipe_id Recipe ID.
	 * @param array $context   From get_card_render_context().
	 */
	public static function remember_rendered_recipe( $recipe_id, $context ) {
		$recipe_id = intval( $recipe_id );
		if ( $recipe_id > 0 ) {
			$context = array(
				'host' => intval( $context['host'] ?? 0 ),
				'lookup' => intval( $context['lookup'] ?? 0 ),
				'checked' => intval( $context['checked'] ?? 0 ),
			);
			self::$rendered_recipes[ $recipe_id ][ implode( ':', $context ) ] = $context;
		}
	}

	/**
	 * Frontend data for one footer ID, authorized again now. A card rendered in this request
	 * may use any of its contexts that still passes. Other IDs, added through
	 * wprm_recipes_on_page, get the canonical check: stored parent and requested page,
	 * never a remembered rendering context.
	 *
	 * @since 20.0.0
	 * @param mixed $recipe_id Recipe ID.
	 */
	private static function get_footer_recipe( $recipe_id ) {
		// These two identifiers load built-in demo shells rather than stored recipes.
		if ( in_array( $recipe_id, array( 'demo', 'feature-explorer' ), true ) ) {
			return self::get_recipe( $recipe_id );
		}
		if ( ! is_numeric( $recipe_id ) ) {
			return false;
		}
		$recipe_id = intval( $recipe_id );

		if ( isset( self::$rendered_recipes[ $recipe_id ] ) ) {
			foreach ( self::$rendered_recipes[ $recipe_id ] as $context ) {
				$recipe = self::get_recipe( $recipe_id, $context['lookup'] );
				if ( $recipe && self::recipe_allows_frontend_render( $recipe, $context ) ) {
					return $recipe;
				}
			}
			return false;
		}

		$recipe = self::get_recipe( $recipe_id );
		return $recipe && self::recipe_allows_frontend_render( $recipe ) ? $recipe : false;
	}

	/**
	 * Rendering post to put on a recipe wrapper, so frontend data can still be loaded
	 * when footer data is missing. Only a candidate: requests validate it again.
	 *
	 * @since 10.9.2
	 * @param int $recipe_id Recipe ID.
	 * @param int $post_id   Post rendering the recipe.
	 */
	public static function public_render_post_candidate( $recipe_id, $post_id ) {
		$post_id = intval( $post_id );
		if ( ! self::is_public_recipe_context( $recipe_id, $post_id ) ) {
			return 0;
		}
		// Not needed when the recipe is published and its parent is the rendering post.
		if ( 'publish' === get_post_status( $recipe_id ) && $post_id === intval( get_post_meta( $recipe_id, 'wprm_parent_post_id', true ) ) ) {
			return 0;
		}
		return $post_id;
	}

	/** Remember a context only when server-side recipe rendering has authorized it. */
	public static function remember_public_render_context( $recipe_id, $post_id ) {
		$recipe_id = intval( $recipe_id );
		$post_id = intval( $post_id );
		if ( self::can_use_public_render_context( $recipe_id, $post_id ) ) {
			self::$public_render_contexts[ $recipe_id ][ $post_id ] = $post_id;
		}
	}

	/** Get a remembered context, rechecking current restrictions even on cache hits. */
	public static function get_public_render_context( $recipe_id, $post_id = 0 ) {
		$contexts = self::$public_render_contexts[ intval( $recipe_id ) ] ?? array();
		if ( $post_id ) {
			$contexts = isset( $contexts[ $post_id ] ) ? array( $post_id ) : array();
		}
		foreach ( $contexts as $id ) {
			if ( self::can_use_public_render_context( $recipe_id, $id ) ) {
				return $id;
			}
		}
		return 0;
	}

	/**
	 * Get demo recipe.
	 *
	 * @since	5.8.0
	 */
	public static function get_demo_recipe() {
		ob_start();
		include( WPRM_DIR . 'templates/admin/demo-recipe.json' );
		$json = ob_get_contents();
		ob_end_clean();

		$json_recipe = json_decode( $json, true );
		$json_recipe = apply_filters( 'wprm_demo_recipe', $json_recipe );

		$sanitized_recipe = WPRM_Recipe_Sanitizer::sanitize( $json_recipe );

		// Fix technical fields.
		$sanitized_recipe['id'] = 'demo';
		$sanitized_recipe['parent_url'] = '#';
		$sanitized_recipe['post_author'] = $json_recipe['post_author'];
		$sanitized_recipe['ingredients_flat'] = $json_recipe['ingredients_flat'];
		$sanitized_recipe['instructions_flat'] = $json_recipe['instructions_flat'];

		// Set some additional fields.
		$sanitized_recipe['image_url'] = WPRM_URL . 'assets/images/demo-recipe.jpg';
		$sanitized_recipe['pin_image_url'] = WPRM_URL . 'assets/images/demo-recipe.jpg';
		$sanitized_recipe['rating'] = array(
			'count' => 8,
			'total' => 30,
			'average' => 3.75,
		);
		$sanitized_recipe['permalink'] = home_url() . '/demo-recipe/';

		$demo_recipe = new WPRM_Recipe_Shell( $sanitized_recipe );
		WPRM_Template_Shortcodes::set_current_recipe_shell( $demo_recipe );

		return $demo_recipe;
	}

	/**
	 * Get Feature Explorer demo recipe.
	 *
	 * @since	10.5.0
	 */
	public static function get_feature_explorer_demo_recipe() {
		ob_start();
		include( WPRM_DIR . 'templates/admin/feature-explorer-demo-recipe.json' );
		$json = ob_get_contents();
		ob_end_clean();

		$json_recipe = json_decode( $json, true );
		$json_recipe = apply_filters( 'wprm_feature_explorer_demo_recipe', $json_recipe );

		$sanitized_recipe = WPRM_Recipe_Sanitizer::sanitize( $json_recipe );

		// Fix technical fields.
		$sanitized_recipe['id'] = 'feature-explorer';
		$sanitized_recipe['parent_url'] = '#';
		$sanitized_recipe['post_author'] = $json_recipe['post_author'];
		$sanitized_recipe['ingredients_flat'] = $json_recipe['ingredients_flat'];
		$sanitized_recipe['instructions_flat'] = $json_recipe['instructions_flat'];

		// Feature Explorer specific taxonomy icons (inline SVG) for tag image rendering.
		$sanitized_recipe['feature_explorer_taxonomy_icons'] = self::get_feature_explorer_taxonomy_icons();

		// Set some additional fields.
		$sanitized_recipe['image_url'] = WPRM_URL . 'assets/images/demo-recipe.jpg';
		$sanitized_recipe['pin_image_url'] = WPRM_URL . 'assets/images/demo-recipe.jpg';
		$sanitized_recipe['rating'] = array(
			'count' => 8,
			'total' => 30,
			'average' => 3.75,
		);
		$sanitized_recipe['permalink'] = home_url() . '/feature-explorer-demo-recipe/';

		$demo_recipe = new WPRM_Recipe_Shell( $sanitized_recipe );
		WPRM_Template_Shortcodes::set_current_recipe_shell( $demo_recipe );

		return $demo_recipe;
	}

	/**
	 * Get sanitized Feature Explorer taxonomy icon map.
	 *
	 * @since	10.5.0
	 */
	public static function get_feature_explorer_taxonomy_icons() {
		static $sanitized_icons = null;

		if ( null !== $sanitized_icons ) {
			return $sanitized_icons;
		}

		ob_start();
		include( WPRM_DIR . 'templates/admin/feature-explorer-demo-recipe.json' );
		$json = ob_get_contents();
		ob_end_clean();

		$json_recipe = json_decode( $json, true );
		$json_recipe = apply_filters( 'wprm_feature_explorer_demo_recipe', $json_recipe );

		$sanitized_icons = self::sanitize_feature_explorer_taxonomy_icons(
			isset( $json_recipe['feature_explorer_taxonomy_icons'] ) ? $json_recipe['feature_explorer_taxonomy_icons'] : array()
		);

		return $sanitized_icons;
	}

	/**
	 * Sanitize Feature Explorer taxonomy icon map.
	 *
	 * @since	10.5.0
	 * @param	mixed $icon_map Raw icon map from JSON.
	 */
	private static function sanitize_feature_explorer_taxonomy_icons( $icon_map ) {
		$sanitized = array();

		if ( ! is_array( $icon_map ) ) {
			return $sanitized;
		}

		foreach ( $icon_map as $taxonomy_key => $terms ) {
			$taxonomy_key = sanitize_key( $taxonomy_key );
			if ( ! $taxonomy_key || ! is_array( $terms ) ) {
				continue;
			}

			$sanitized[ $taxonomy_key ] = array();

			foreach ( $terms as $term_slug => $svg ) {
				$term_slug = sanitize_key( $term_slug );
				$svg = self::sanitize_feature_explorer_inline_svg( $svg );

				if ( $term_slug && $svg ) {
					$sanitized[ $taxonomy_key ][ $term_slug ] = $svg;
				}
			}
		}

		return $sanitized;
	}

	/**
	 * Sanitize inline SVG markup for Feature Explorer demo icons.
	 *
	 * @since	10.5.0
	 * @param	mixed $svg Raw SVG markup.
	 */
	private static function sanitize_feature_explorer_inline_svg( $svg ) {
		if ( ! is_string( $svg ) ) {
			return '';
		}

		$allowed_svg_tags = array(
			'svg' => array(
				'xmlns' => true,
				'viewbox' => true,
				'viewBox' => true,
				'width' => true,
				'height' => true,
				'fill' => true,
				'stroke' => true,
				'stroke-width' => true,
				'stroke-linecap' => true,
				'stroke-linejoin' => true,
				'aria-hidden' => true,
				'role' => true,
				'focusable' => true,
				'class' => true,
			),
			'g' => array(
				'fill' => true,
				'stroke' => true,
				'stroke-width' => true,
				'stroke-linecap' => true,
				'stroke-linejoin' => true,
				'transform' => true,
				'class' => true,
			),
			'path' => array(
				'd' => true,
				'fill' => true,
				'stroke' => true,
				'stroke-width' => true,
				'stroke-linecap' => true,
				'stroke-linejoin' => true,
				'fill-rule' => true,
				'clip-rule' => true,
				'transform' => true,
				'class' => true,
			),
			'circle' => array(
				'cx' => true,
				'cy' => true,
				'r' => true,
				'fill' => true,
				'stroke' => true,
				'stroke-width' => true,
				'class' => true,
			),
			'rect' => array(
				'x' => true,
				'y' => true,
				'width' => true,
				'height' => true,
				'rx' => true,
				'ry' => true,
				'fill' => true,
				'stroke' => true,
				'stroke-width' => true,
				'class' => true,
			),
			'line' => array(
				'x1' => true,
				'y1' => true,
				'x2' => true,
				'y2' => true,
				'stroke' => true,
				'stroke-width' => true,
				'stroke-linecap' => true,
				'class' => true,
			),
			'polygon' => array(
				'points' => true,
				'fill' => true,
				'stroke' => true,
				'stroke-width' => true,
				'class' => true,
			),
			'polyline' => array(
				'points' => true,
				'fill' => true,
				'stroke' => true,
				'stroke-width' => true,
				'class' => true,
			),
			'title' => array(),
			'desc' => array(),
		);

		$svg = trim( $svg );
		$svg = wp_kses( $svg, $allowed_svg_tags );

		if ( false === stripos( $svg, '<svg' ) ) {
			return '';
		}

		return $svg;
	}

	/**
	 * Get an array of recipe IDs that are in a specific post.
	 *
	 * @since	4.2.0
	 * @param	mixed	$post_id Optional post ID. Uses current post if not set.
	 * @param	boolean	$ignore_cache Whether the cache should be ignored.
	 * @param	boolean	$for_public_context Whether to check print/PDF containment instead of ordinary discovery.
	 */
	public static function get_recipe_ids_from_post( $post_id = false, $ignore_cache = false, $for_public_context = false ) {
		// Default to current post ID and sanitize.
		if ( ! $post_id ) {
			$post_id = get_the_ID();
		}
		$post_id = intval( $post_id );
		// Containment scans must not populate the list used by syncing and metadata.
		$cache_key = $for_public_context ? $post_id . ':containment' : $post_id;

		// Search through post content if not in cache only.
		if ( $ignore_cache || ! isset( self::$posts[ $cache_key ] ) ) {
			$post = get_post( $post_id );

			if ( $post ) {
				if ( WPRM_POST_TYPE === $post->post_type ) {
					self::$posts[ $cache_key ] = array( $post_id );
				} else {
					$recipe_ids = self::get_recipe_ids_from_content( $post->post_content, $for_public_context );

					// Thrive Architect compatibility.
					if ( function_exists( 'tve_get_post_meta' ) ) {
						$content = tve_get_post_meta( $post_id, 'tve_updated_post', true );
						$thrive_recipe_ids = self::get_recipe_ids_from_content( $content, $for_public_context );

						$recipe_ids = array_values( array_unique( array_merge( $recipe_ids, $thrive_recipe_ids ) ) );
					}

					// Themify Builder compatibility.
					if ( 0 === strpos( $post->post_content, '<!-- wp:themify-builder/canvas /-->' ) ) {
						$ThemifyBuilder = isset( $GLOBALS['ThemifyBuilder'] ) ? $GLOBALS['ThemifyBuilder'] : false;

						if ( $ThemifyBuilder ) {
							$content = $ThemifyBuilder->get_builder_output( $post->ID );
						
							if ( $content ) {
								preg_match_all( '/id="wprm-recipe-container-(\d+)"/m', $content, $matches );
								$recipe_ids = array_values( array_unique( array_merge( $recipe_ids, $matches[1] ) ) );
							}
						}
					}

					// Bricks Builder compatibility.
					if (class_exists('\Bricks\Frontend') && method_exists('\Bricks\Frontend', 'render_content')) {
						$bricks_builder_used = get_post_meta( $post_id, '_bricks_editor_mode', true );

						if ( $bricks_builder_used && 'bricks' === $bricks_builder_used ) {
							$bricks_data = get_post_meta( $post_id, '_bricks_page_content_2', true );
	
							if ( $bricks_data ) {
								// Set a flag to prevent infinite recursion
								static $processing_bricks = false;

								if ( ! $processing_bricks ) {
									$processing_bricks = true;
									
									ob_start();
									\Bricks\Frontend::render_content( $bricks_data );
									$bricks_output = ob_get_contents();
									ob_end_clean();
		
									$bricks_recipe_ids = self::get_recipe_ids_from_content( $bricks_output, $for_public_context );
									$recipe_ids = array_values( array_unique( array_merge( $recipe_ids, $bricks_recipe_ids ) ) );
									
									$processing_bricks = false;
								}
							}
						}
					}

					// Allow for filtering of recipe IDs found in the post.
					$recipe_ids = apply_filters( 'wprm_get_recipe_ids_from_post', $recipe_ids, $post_id );
					
					self::$posts[ $cache_key ] = $recipe_ids;
				}
			} else {
				// Fail now and give another chance to find ids later.
				return false;
			}
		}

		return self::$posts[ $cache_key ];
	}

	/**
	 * Get an array of recipe IDs that are in the content.
	 *
	 * @since    1.0.0
	 * @param		 mixed $content Content we want to check for recipes.
	 * @param		 boolean $for_public_context Whether to check print/PDF containment, excluding attribute-only references and including synced patterns.
	 */
	public static function get_recipe_ids_from_content( $content, $for_public_context = false ) {
		// Ordinary comments are not embeds. Keep block delimiters and legacy recipe
		// markers for their respective parsers. Only ordinary discovery scans block attributes.
		$discovery_content = preg_replace_callback( '/<!--.*?(?:-->|$)/s', function( $match ) {
			return preg_match( '/^<!--(?:\s+\/?wp:|WPRM Recipe \d+-->|End WPRM Recipe-->)/', $match[0] ) ? $match[0] : ' ';
		}, (string) $content );
		// Gutenberg.
		$gutenberg_matches = array();
		$gutenberg_patern = '/<!--\s+wp:(wp\-recipe\-maker\/recipe)(\s+(\{.*?\}))?\s+(\/)?-->/';
		preg_match_all( $gutenberg_patern, $discovery_content, $matches );

		if ( isset( $matches[3] ) ) {
			foreach ( $matches[3] as $block_attributes_json ) {
				if ( ! empty( $block_attributes_json ) ) {
					$attributes = json_decode( $block_attributes_json, true );
					if ( ! is_null( $attributes ) ) {
						if ( isset( $attributes['id'] ) ) {
							$gutenberg_matches[] = intval( $attributes['id'] );
						}
					}
				}
			}
		}

		// Classic Editor.
		preg_match_all( WPRM_Fallback_Recipe::get_fallback_regex(), $discovery_content, $matches );
		$classic_matches = isset( $matches[1] ) ? array_map( 'intval', $matches[1] ) : array();

		// Site Origin Page Builder Compatibility.
		$content = str_ireplace( '\&quot;', '"', $content );

		// Use WordPress shortcode syntax, including its double-bracket escape rule.
		$shortcode_matches = array();
		$divi_matches = array();
		$tags = array( 'wprm-recipe' );
		if ( function_exists( 'et_core_is_builder_used_on_current_request' ) ) {
			$tags[] = 'divi_wprm_recipe';
		}
		$shortcode_pattern = '/' . get_shortcode_regex( $tags ) . '/s';
		// Scan outside comments separately so removal cannot join text into a shortcode.
		$shortcode_contents = array();
		foreach ( preg_split( '/(<!--.*?(?:-->|$))/s', $content, -1, PREG_SPLIT_DELIM_CAPTURE ) as $part ) {
			if ( 0 === strpos( $part, '<!--' ) ) {
				if ( ! $for_public_context && preg_match( '/^<!--\s+wp:/', $part ) && function_exists( 'parse_blocks' ) ) {
					$shortcode_contents = array_merge( $shortcode_contents, self::get_shortcode_content_from_block_attributes( parse_blocks( $part ) ) );
				}
			} else {
				$shortcode_contents[] = $part;
			}
		}
		foreach ( $shortcode_contents as $shortcode_content ) {
			preg_match_all( $shortcode_pattern, $shortcode_content, $matches, PREG_SET_ORDER );
			foreach ( $matches as $match ) {
				if ( '[' === $match[1] && ']' === $match[6] ) {
					continue;
				}
				$attributes = shortcode_parse_atts( stripslashes( $match[3] ) );
				$key = 'wprm-recipe' === $match[2] ? 'id' : 'recipe_id';
				$recipe_id = is_array( $attributes ) && isset( $attributes[ $key ] ) ? intval( $attributes[ $key ] ) : 0;
				if ( $recipe_id > 0 ) {
					if ( 'wprm-recipe' === $match[2] ) {
						$shortcode_matches[] = $recipe_id;
					} else {
						$divi_matches[] = $recipe_id;
					}
				}
			}
		}

		$divi5_matches = self::get_recipe_ids_from_divi5_blocks( $discovery_content );
		$synced_matches = $for_public_context && function_exists( 'parse_blocks' ) ? self::get_recipe_ids_from_synced_blocks( parse_blocks( $discovery_content ) ) : array();

		$recipe_ids = array_values( array_unique( array_merge( $gutenberg_matches, $synced_matches, $classic_matches, $shortcode_matches, $divi_matches, $divi5_matches ) ) );

		// Allow for filtering of recipe IDs found in the content.
		$recipe_ids = apply_filters( 'wprm_get_recipe_ids_from_content', $recipe_ids, $content );

		return $recipe_ids;
	}

	/** Preserve block-attribute shortcode discovery without treating it as public containment. */
	private static function get_shortcode_content_from_block_attributes( $blocks ) {
		$content = array();
		foreach ( $blocks as $block ) {
			$attributes = $block['attrs'] ?? array();
			array_walk_recursive( $attributes, function( $value ) use ( &$content ) {
				if ( is_string( $value ) ) {
					$content[] = $value;
				}
			} );
			if ( ! empty( $block['innerBlocks'] ) ) {
				$content = array_merge( $content, self::get_shortcode_content_from_block_attributes( $block['innerBlocks'] ) );
			}
		}
		return $content;
	}

	/** Follow published, unprotected synced patterns with a guard for reference cycles. */
	private static function get_recipe_ids_from_synced_blocks( $blocks ) {
		static $seen_refs = array();
		$ids = array();
		foreach ( $blocks as $block ) {
			if ( 'core/block' === ( $block['blockName'] ?? '' ) ) {
				$ref = intval( $block['attrs']['ref'] ?? 0 );
				$post = $ref ? get_post( $ref ) : false;
				if ( $post && 'wp_block' === $post->post_type && 'publish' === $post->post_status && ! $post->post_password && ! isset( $seen_refs[ $ref ] ) ) {
					$seen_refs[ $ref ] = true;
					try {
						$ids = array_merge( $ids, self::get_recipe_ids_from_content( $post->post_content, true ) );
					} finally {
						unset( $seen_refs[ $ref ] );
					}
				}
			}
			if ( ! empty( $block['innerBlocks'] ) ) {
				$ids = array_merge( $ids, self::get_recipe_ids_from_synced_blocks( $block['innerBlocks'] ) );
			}
		}
		return $ids;
	}

	/**
	 * Extract recipe IDs from Divi 5 blocks.
	 *
	 * @since 10.0.0
	 * @param mixed $content Content we want to check for recipes.
	 */
	private static function get_recipe_ids_from_divi5_blocks( $content ) {
		if ( false === strpos( $content, 'wprm/recipe' ) ) {
			return array();
		}

		if ( ! function_exists( 'parse_blocks' ) ) {
			return array();
		}

		$blocks = parse_blocks( $content );

		if ( empty( $blocks ) ) {
			return array();
		}

		return self::extract_recipe_ids_from_divi5_blocks( $blocks );
	}

	/**
	 * Recursively loop through blocks to find Divi 5 recipe modules.
	 *
	 * @since 10.0.0
	 * @param array $blocks Parsed block list.
	 */
	private static function extract_recipe_ids_from_divi5_blocks( $blocks ) {
		$ids = array();

		foreach ( $blocks as $block ) {
			if ( ! is_array( $block ) ) {
				continue;
			}

			if ( isset( $block['blockName'] ) && 'wprm/recipe' === $block['blockName'] ) {
				$maybe_id = self::get_recipe_id_from_divi5_attrs( isset( $block['attrs'] ) ? $block['attrs'] : array() );

				if ( $maybe_id ) {
					$ids[] = $maybe_id;
				}
			}

			if ( ! empty( $block['innerBlocks'] ) && is_array( $block['innerBlocks'] ) ) {
				$ids = array_merge( $ids, self::extract_recipe_ids_from_divi5_blocks( $block['innerBlocks'] ) );
			}
		}

		return $ids;
	}

	/**
	 * Attempt to extract a numeric recipe ID from Divi 5 block attributes.
	 *
	 * @since 10.0.0
	 * @param array $attrs Block attributes.
	 */
	private static function get_recipe_id_from_divi5_attrs( $attrs ) {
		if ( empty( $attrs ) || ! is_array( $attrs ) ) {
			return false;
		}

		$candidates = array();

		// Native attribute structure when the recipe field is stored as an object.
		if ( isset( $attrs['recipe']['innerContent']['desktop']['value'] ) ) {
			$candidates[] = $attrs['recipe']['innerContent']['desktop']['value'];
		}

		if ( isset( $attrs['recipe']['innerContent']['value'] ) ) {
			$candidates[] = $attrs['recipe']['innerContent']['value'];
		}

		if ( isset( $attrs['recipe']['value'] ) ) {
			$candidates[] = $attrs['recipe']['value'];
		}

		// Some conversions flatten the property name to a dotted or underscored string.
		if ( isset( $attrs['recipe.innerContent'] ) ) {
			$candidates[] = $attrs['recipe.innerContent'];
		}

		if ( isset( $attrs['recipe_innerContent'] ) ) {
			$candidates[] = $attrs['recipe_innerContent'];
		}

		foreach ( $candidates as $candidate ) {
			$recipe_id = self::normalize_divi5_recipe_candidate( $candidate );

			if ( $recipe_id ) {
				return $recipe_id;
			}
		}

		// As a final fallback, search recursively for a numeric "value" key.
		foreach ( $attrs as $key => $attr ) {
			if ( ! is_string( $key ) || false === strpos( $key, 'recipe' ) || ! is_array( $attr ) ) {
				continue;
			}

			$maybe_id = self::normalize_divi5_recipe_candidate( $attr );

			if ( $maybe_id ) {
				return $maybe_id;
			}
		}

		return false;
	}

	/**
	 * Normalize data stored in a Divi 5 attribute to a recipe ID.
	 *
	 * @since 10.0.0
	 * @param mixed $candidate Candidate value to inspect.
	 */
	private static function normalize_divi5_recipe_candidate( $candidate ) {
		if ( is_array( $candidate ) ) {
			if ( isset( $candidate['value'] ) ) {
				return self::normalize_divi5_recipe_candidate( $candidate['value'] );
			}

			foreach ( $candidate as $value ) {
				$maybe = self::normalize_divi5_recipe_candidate( $value );

				if ( $maybe ) {
					return $maybe;
				}
			}

			return false;
		}

		if ( is_numeric( $candidate ) ) {
			$recipe_id = absint( $candidate );
			return $recipe_id > 0 ? $recipe_id : false;
		}

		if ( is_string( $candidate ) ) {
			if ( preg_match( '/id="?(\\d+)"?/', $candidate, $matches ) ) {
				return absint( $matches[1] );
			}

			if ( preg_match( '/\\d+/', $candidate, $matches ) ) {
				return absint( $matches[0] );
			}
		}

		return false;
	}

	/**
	 * Invalidate cached recipe.
	 *
	 * @since    1.0.0
	 * @param		 int $recipe_id ID of the recipe to invalidate.
	 */
	public static function invalidate_recipe( $recipe_id ) {
		if ( array_key_exists( $recipe_id, self::$recipes ) ) {
			unset( self::$recipes[ $recipe_id ] );
		}
	}

	/**
	 * Recipe data to pass along in footer.
	 *
	 * @since	8.10.0
	 * @param array $recipe_ids Recipes rendered on this page.
	 * @param bool $for_print Load data using print permissions for a print document.
	 */
	public static function recipe_data_in_footer( $recipe_ids = array(), $for_print = false ) {
		// add_action will pass along empty string, so make sure we have an array.
		$recipe_ids = is_array( $recipe_ids ) ? $recipe_ids : array();

		$recipes = apply_filters( 'wprm_recipes_on_page', $recipe_ids );

		if ( $recipes ) {
			$recipe_data = array();
			$recipes = array_unique( $recipes );

			foreach( $recipes as $recipe_id ) {
				if ( $for_print ) {
					// Print documents authorize through WPRM_Print::get_recipe().
					$recipe = WPRM_Print::get_recipe( $recipe_id );
				} else {
					// Any code can add IDs to this list, so a card must have been authorized for it.
					$recipe = self::get_footer_recipe( $recipe_id );
				}

				if ( $recipe ) {
					$recipe_data[ 'recipe-' . $recipe_id ] = $recipe->get_data_frontend();
					$context = self::public_render_context_parameters( $recipe_id );
					if ( $context ) {
						$recipe_data[ 'recipe-' . $recipe_id ]['public_render_context'] = $context;
					}
				}
			}

			if ( $recipe_data ) {
				echo '<script>window.wprm_recipes = ' . wp_json_encode( $recipe_data ) . '</script>';
			}
		}
	}
}

WPRM_Recipe_Manager::init();
