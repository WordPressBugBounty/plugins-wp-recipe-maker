<?php
/**
 * "Bring your recipes over": another plugin's recipe next to the same recipe in WP Recipe Maker.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/onboarding
 */

/**
 * The comparison of mockup s-import (docs/plans/archive/20.0.0-onboarding.md, stage 2 C).
 *
 * Everything shown comes from the importer itself, in describe mode (WPRM_Import::describe_recipe()):
 * the import array an import with the default settings would make, without creating terms,
 * term meta, attachments or posts. Importers that cannot describe get an honest fallback: the
 * regular import screen.
 *
 * - "Now" is the plain text of that array: what the other plugin holds.
 * - "After" is the example page (WPRM_Onboarding_Example) drawing a WPRM_Recipe_Shell built from
 *   the array without the save sanitizer, in the site's own template.
 * - "What comes along" is worked out from the array and the importer's describe_extras().
 * - "Convert this one recipe" runs the real import for that one recipe.
 *
 * Only for people who may import (features_import_access) and use Home.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/onboarding
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Onboarding_Import {

	/**
	 * Transient with the sources found on the site.
	 *
	 * @since 20.0.0
	 */
	const SOURCES = 'wprm_onboarding_import_sources';

	/**
	 * How many recipes the picker lists.
	 *
	 * @since 20.0.0
	 */
	const LIST_LIMIT = 100;

	/**
	 * Register actions and filters.
	 *
	 * @since 20.0.0
	 */
	public static function init() {
		add_action( 'wprm_recipes_imported', array( __CLASS__, 'forget_sources' ) );
		add_action( 'activated_plugin', array( __CLASS__, 'forget_sources' ) );
		add_action( 'deactivated_plugin', array( __CLASS__, 'forget_sources' ) );
		add_action( 'save_post_tasty_recipe', array( __CLASS__, 'forget_sources' ) );
		add_action( 'save_post_recipe', array( __CLASS__, 'forget_sources' ) );
		add_action( 'deleted_post', array( __CLASS__, 'forget_sources_after_delete' ), 10, 2 );
	}

	/**
	 * Forget the sources when another plugin's recipe is deleted for good.
	 *
	 * @since 20.0.0
	 * @param int     $post_id Post.
	 * @param WP_Post $post    Post.
	 */
	public static function forget_sources_after_delete( $post_id, $post = null ) {
		if ( $post && in_array( $post->post_type, array( 'tasty_recipe', 'recipe', 'mv_create' ), true ) ) {
			self::forget_sources();
		}
	}

	/**
	 * The importers live with the admin classes; REST requests and the example page need them too.
	 *
	 * @since 20.0.0
	 */
	public static function load() {
		if ( ! class_exists( 'WPRM_Import' ) ) {
			require_once WPRM_DIR . 'includes/admin/import/class-wprm-import.php';
		}
		if ( ! class_exists( 'WPRM_Import_Helper' ) ) {
			require_once WPRM_DIR . 'includes/admin/class-wprm-import-helper.php';
		}
		if ( ! class_exists( 'WPRM_Import_Manager' ) ) {
			require_once WPRM_DIR . 'includes/admin/class-wprm-import-manager.php';
		}
	}

	/**
	 * Whether the person may import recipes.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function can_import() {
		return current_user_can( WPRM_Settings::get( 'features_import_access' ) );
	}

	/**
	 * Name of a source the way people know the plugin.
	 *
	 * @since 20.0.0
	 * @param WPRM_Import $importer Importer.
	 * @return string
	 */
	public static function source_name( $importer ) {
		$names = array(
			'tasty' => 'Tasty Recipes',
			'create' => 'Create by Mediavine',
			'wpdelicious' => 'WP Delicious',
		);
		$uid = $importer->get_uid();
		return isset( $names[ $uid ] ) ? $names[ $uid ] : $importer->get_name();
	}

	/**
	 * The importer for a uid, when it exists.
	 *
	 * @since 20.0.0
	 * @param string $uid Importer uid.
	 * @return WPRM_Import|false
	 */
	public static function get_importer( $uid ) {
		self::load();
		return WPRM_Import_Manager::get_importer( sanitize_title( (string) $uid ) );
	}

	/**
	 * Other plugins' recipes on the site, for the importers that can describe a recipe. Kept for
	 * ten minutes (Create keeps its recipes in its own tables, which change without a hook we can
	 * follow), forgotten after an import, a save or a permanent delete.
	 *
	 * @since 20.0.0
	 * @return array List of { uid, name, count }, most recipes first.
	 */
	public static function get_sources() {
		$cached = get_transient( self::SOURCES );
		if ( is_array( $cached ) ) {
			return $cached;
		}

		self::load();
		$sources = array();
		foreach ( WPRM_Import_Manager::get_importers() as $importer ) {
			if ( ! $importer->can_describe() ) {
				continue;
			}
			$count = intval( $importer->get_recipe_count() );
			if ( 0 < $count ) {
				$sources[] = array(
					'uid' => $importer->get_uid(),
					'name' => self::source_name( $importer ),
					'count' => $count,
				);
			}
		}
		usort( $sources, function( $a, $b ) {
			return $b['count'] - $a['count'];
		} );

		set_transient( self::SOURCES, $sources, 10 * MINUTE_IN_SECONDS );
		return $sources;
	}

	/**
	 * Forget the sources found.
	 *
	 * @since 20.0.0
	 */
	public static function forget_sources() {
		delete_transient( self::SOURCES );
	}

	/**
	 * A source with its recipes, for the picker.
	 *
	 * @since 20.0.0
	 * Only the recipes this person may convert are listed (see check_access()), a page of
	 * LIST_LIMIT at a time.
	 *
	 * @param string $uid  Importer uid.
	 * @param int    $page Page of the list, from 0.
	 * @return array|WP_Error { uid, name, describable, count, recipes: [{ id, name }], page, more,
	 *                        hidden, importUrl, overviewUrl }.
	 */
	public static function get_source( $uid, $page = 0 ) {
		$importer = self::get_importer( $uid );
		if ( ! $importer ) {
			return new WP_Error( 'wprm_import_source', __( 'This import source does not exist.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}

		$import_url = add_query_arg( array( 'from' => $importer->get_uid(), 'p' => 0 ), admin_url( 'admin.php?page=wprm_import' ) );
		$source = array(
			'uid' => $importer->get_uid(),
			'name' => self::source_name( $importer ),
			'describable' => $importer->can_describe(),
			'count' => intval( $importer->get_recipe_count() ),
			'recipes' => array(),
			'page' => max( 0, intval( $page ) ),
			'more' => false,
			'hidden' => 0,
			'importUrl' => $import_url,
			'overviewUrl' => admin_url( 'admin.php?page=wprm_import_overview' ),
		);

		if ( $source['describable'] ) {
			$page = $source['page'];
			$listed = $importer->get_recipes( $page );
			if ( count( $listed ) > self::LIST_LIMIT ) {
				// An importer that lists everything at once.
				$all = $listed;
				$listed = array_slice( $all, $page * self::LIST_LIMIT, self::LIST_LIMIT, true );
				$source['more'] = count( $all ) > ( $page + 1 ) * self::LIST_LIMIT;
			} else {
				$source['more'] = self::LIST_LIMIT === count( $listed ) && $source['count'] > ( $page + 1 ) * self::LIST_LIMIT;
			}
			// Each recipe is checked the way describe() and convert() check it.
			foreach ( $listed as $id => $recipe ) {
				if ( is_wp_error( self::check_access( $importer, (string) $id ) ) ) {
					$source['hidden']++;
					continue;
				}
				$source['recipes'][] = array(
					'id' => (string) $id,
					'name' => wp_strip_all_tags( isset( $recipe['name'] ) ? (string) $recipe['name'] : '' ),
				);
			}
		}

		return $source;
	}

	/**
	 * The one form of an ID in the other plugin, checked: "012" and "12" are the same recipe.
	 *
	 * @since 20.0.0
	 * @param WPRM_Import $importer Importer.
	 * @param string      $id       ID in the other plugin.
	 * @return string|WP_Error
	 */
	public static function canonical_id( $importer, $id ) {
		$id = trim( (string) $id );
		$numeric = in_array( $importer->get_uid(), array( 'tasty', 'create', 'wpdelicious' ), true );
		if ( $numeric ? ! preg_match( '/^\d{1,19}$/', $id ) || ! intval( $id ) : ! preg_match( '/^[A-Za-z0-9_-]{1,64}$/', $id ) ) {
			return new WP_Error( 'wprm_import_recipe', __( 'This recipe cannot be found, or it was converted already.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}
		return WPRM_Import_Manager::canonical_recipe_id( $importer, $id );
	}

	/**
	 * The post the other plugin keeps the recipe in, which converting turns into the WP Recipe
	 * Maker recipe (Tasty and WP Delicious: the recipe itself, Create: its card's post).
	 *
	 * @since 20.0.0
	 * @param WPRM_Import $importer Importer.
	 * @param string      $id       ID in the other plugin.
	 * @return int Post, 0 when the recipe is not a post.
	 */
	private static function source_post_id( $importer, $id ) {
		switch ( $importer->get_uid() ) {
			case 'tasty':
			case 'wpdelicious':
				return intval( $id );
			case 'create':
				global $wpdb;
				$table = $wpdb->prefix . 'mv_creations';
				if ( $table !== $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $table ) ) ) {
					return 0;
				}
				return intval( $wpdb->get_var( $wpdb->prepare( "SELECT object_id FROM `{$table}` WHERE id = %d", intval( $id ) ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table name from the prefix.
		}
		return 0;
	}

	/**
	 * The posts converting writes to: the source post, and for Create the posts whose card it
	 * replaces.
	 *
	 * @since 20.0.0
	 * @param WPRM_Import $importer Importer.
	 * @param string      $id       ID in the other plugin.
	 * @param array       $extras   describe_extras().
	 * @return int[]
	 */
	private static function changed_posts( $importer, $id, $extras ) {
		$changed = array();
		$source = self::source_post_id( $importer, $id );
		if ( $source && get_post( $source ) ) {
			$changed[] = $source;
		}
		if ( 'create' === $importer->get_uid() || 'wpdelicious' === $importer->get_uid() ) {
			$changed = array_merge( $changed, array_map( 'intval', array_keys( $extras['posts'] ) ) );
		}
		return array_values( array_unique( $changed ) );
	}

	/**
	 * Whether the current user may read or edit a post. A post type of a plugin that is not
	 * active is unknown to WordPress: it follows the rules of posts.
	 *
	 * @since 20.0.0
	 * @param WP_Post $post   Post.
	 * @param string  $action 'read' or 'edit'.
	 * @return bool
	 */
	private static function user_can_post( $post, $action ) {
		if ( get_post_type_object( $post->post_type ) ) {
			return current_user_can( $action . '_post', $post->ID );
		}

		$own = (int) $post->post_author === get_current_user_id();
		if ( 'read' === $action ) {
			if ( 'publish' === $post->post_status ) {
				return current_user_can( 'read' );
			}
			if ( 'private' === $post->post_status ) {
				return $own ? current_user_can( 'read' ) : current_user_can( 'read_private_posts' );
			}
		}
		if ( ! current_user_can( 'edit_posts' ) || ( ! $own && ! current_user_can( 'edit_others_posts' ) ) ) {
			return false;
		}
		if ( in_array( $post->post_status, array( 'publish', 'future' ), true ) && ! current_user_can( 'edit_published_posts' ) ) {
			return false;
		}
		if ( 'private' === $post->post_status && ! current_user_can( 'edit_private_posts' ) ) {
			return false;
		}
		return true;
	}

	/**
	 * Whether the current user may see and convert this recipe: create recipes, edit the
	 * recipe's own post, read every post whose title is shown and edit every post converting
	 * changes. Checked before anything is read out, downloaded or written.
	 *
	 * @since 20.0.0
	 * @param WPRM_Import $importer Importer.
	 * @param string      $id       ID in the other plugin (canonical).
	 * @param array|null  $extras   describe_extras(), when known.
	 * @return true|WP_Error 403 when not allowed.
	 */
	public static function check_access( $importer, $id, $extras = null ) {
		$refused = new WP_Error( 'wprm_import_forbidden', __( 'You may not convert this recipe: it, or a post it is in, belongs to someone else.', 'wp-recipe-maker' ), array( 'status' => 403 ) );

		if ( ! WPRM_Onboarding::can( 'create_recipes' ) ) {
			return $refused;
		}
		if ( null === $extras ) {
			$extras = wp_parse_args( $importer->describe_extras( $id, array() ), array( 'posts' => array() ) );
		}

		$source = self::source_post_id( $importer, $id );
		$source_post = $source ? get_post( $source ) : null;
		if ( $source_post && ! self::user_can_post( $source_post, 'edit' ) ) {
			return $refused;
		}
		foreach ( array_keys( $extras['posts'] ) as $post_id ) {
			$post = get_post( $post_id );
			if ( $post && ! self::user_can_post( $post, 'read' ) ) {
				return $refused;
			}
		}
		foreach ( self::changed_posts( $importer, $id, $extras ) as $post_id ) {
			$post = get_post( $post_id );
			if ( $post && ! self::user_can_post( $post, 'edit' ) ) {
				return $refused;
			}
		}
		return true;
	}

	/**
	 * Whether a recipe is still waiting in the other plugin: listed by the importer and not
	 * converted yet.
	 *
	 * @since 20.0.0
	 * @param WPRM_Import $importer Importer.
	 * @param string      $id       ID in the other plugin.
	 * @return bool
	 */
	public static function is_waiting( $importer, $id ) {
		switch ( $importer->get_uid() ) {
			case 'tasty':
				return 'tasty_recipe' === get_post_type( intval( $id ) );
			case 'wpdelicious':
				return 'recipe' === get_post_type( intval( $id ) ) && metadata_exists( 'post', intval( $id ), 'delicious_recipes_metadata' );
			case 'create':
				global $wpdb;
				$table = $wpdb->prefix . 'mv_creations';
				if ( $table !== $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $table ) ) ) {
					return false;
				}
				$object_id = $wpdb->get_var( $wpdb->prepare( "SELECT object_id FROM `{$table}` WHERE id = %d AND type IN ('recipe','diy')", intval( $id ) ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table name from the prefix.
				return null !== $object_id && WPRM_POST_TYPE !== get_post_type( intval( $object_id ) );
		}

		// Importers added by others: the first page of their list.
		return array_key_exists( $id, $importer->get_recipes( 0 ) );
	}

	/**
	 * One recipe described: Now, What comes along, and the address of After.
	 *
	 * @since 20.0.0
	 * @param string $uid Importer uid.
	 * @param string $id  ID in the other plugin.
	 * @return array|WP_Error
	 */
	public static function describe( $uid, $id ) {
		$importer = self::get_importer( $uid );
		if ( ! $importer || ! $importer->can_describe() ) {
			return new WP_Error( 'wprm_import_describe', __( 'A side-by-side view is not available for this source.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}
		$id = self::canonical_id( $importer, $id );
		if ( is_wp_error( $id ) ) {
			return $id;
		}
		if ( ! self::is_waiting( $importer, $id ) ) {
			return new WP_Error( 'wprm_import_recipe', __( 'This recipe cannot be found, or it was converted already.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}
		$access = self::check_access( $importer, $id );
		if ( is_wp_error( $access ) ) {
			return $access;
		}

		$recipe = $importer->describe_recipe( $id );
		if ( ! is_array( $recipe ) ) {
			return is_wp_error( $recipe ) ? $recipe : new WP_Error( 'wprm_import_describe', __( 'This recipe could not be read.', 'wp-recipe-maker' ), array( 'status' => 500 ) );
		}
		$extras = wp_parse_args( $importer->describe_extras( $id, $recipe ), array(
			'posts' => array(),
			'place' => '',
			'ratings' => 0,
			'average' => 0,
			'comment_ratings' => 0,
		) );

		// A post in the trash is converted as well (Create), listed after the others: the After
		// view shows the first post, and readers never see a post in the trash.
		$posts = array();
		$trashed = array();
		foreach ( $extras['posts'] as $post_id => $title ) {
			$in_trash = 'trash' === get_post_status( $post_id );
			$entry = array(
				'id' => intval( $post_id ),
				'title' => wp_strip_all_tags( (string) $title ),
				'url' => $in_trash ? '' : get_permalink( $post_id ),
				'trashed' => $in_trash,
			);
			if ( $in_trash ) {
				$trashed[] = $entry;
			} else {
				$posts[] = $entry;
			}
		}
		$posts = array_merge( $posts, $trashed );

		return array(
			'id' => (string) $id,
			'name' => wp_strip_all_tags( isset( $recipe['name'] ) ? (string) $recipe['name'] : '' ),
			'now' => self::now( $recipe, $extras ),
			'comes' => self::comes_along( $importer, $recipe, $extras ),
			'posts' => $posts,
			'previewUrl' => WPRM_Onboarding_Example::get_url( array(
				'import' => $importer->get_uid(),
				'source' => (string) $id,
				'title' => $posts ? $posts[0]['title'] : '',
			) ),
		);
	}

	/**
	 * Plain text of a value from the other plugin.
	 *
	 * @since 20.0.0
	 * @param mixed $value Value.
	 * @return string
	 */
	private static function plain( $value ) {
		if ( ! is_scalar( $value ) ) {
			return '';
		}
		return trim( preg_replace( '/\s+/', ' ', html_entity_decode( wp_strip_all_tags( (string) $value ), ENT_QUOTES, 'UTF-8' ) ) );
	}

	/**
	 * Minutes as text: "20 min", "1 hr 10 min".
	 *
	 * @since 20.0.0
	 * @param mixed $minutes Minutes.
	 * @return string
	 */
	private static function minutes( $minutes ) {
		$minutes = intval( $minutes );
		if ( $minutes < 60 ) {
			/* translators: %d: number of minutes. */
			return sprintf( __( '%d min', 'wp-recipe-maker' ), $minutes );
		}
		$hours = floor( $minutes / 60 );
		$rest = $minutes % 60;
		/* translators: %d: number of hours. */
		$text = sprintf( __( '%d hr', 'wp-recipe-maker' ), $hours );
		if ( $rest ) {
			/* translators: %d: number of minutes. */
			$text .= ' ' . sprintf( __( '%d min', 'wp-recipe-maker' ), $rest );
		}
		return $text;
	}

	/**
	 * Text of an ingredient in the import array.
	 *
	 * @since 20.0.0
	 * @param array $ingredient Ingredient.
	 * @return string
	 */
	private static function ingredient_text( $ingredient ) {
		if ( isset( $ingredient['raw'] ) && ! isset( $ingredient['name'] ) ) {
			return self::plain( $ingredient['raw'] );
		}
		$parts = array();
		foreach ( array( 'amount', 'unit', 'name' ) as $field ) {
			if ( isset( $ingredient[ $field ] ) && '' !== self::plain( $ingredient[ $field ] ) ) {
				$parts[] = self::plain( $ingredient[ $field ] );
			}
		}
		$text = implode( ' ', $parts );
		if ( isset( $ingredient['notes'] ) && '' !== self::plain( $ingredient['notes'] ) ) {
			$text .= ', ' . self::plain( $ingredient['notes'] );
		}
		return $text;
	}

	/**
	 * Groups of a list field as plain text.
	 *
	 * @since 20.0.0
	 * @param array  $groups Groups.
	 * @param string $field  'ingredients' or 'instructions'.
	 * @return array List of { name, items }.
	 */
	private static function plain_groups( $groups, $field ) {
		$plain = array();
		foreach ( is_array( $groups ) ? $groups : array() as $group ) {
			$items = array();
			foreach ( isset( $group[ $field ] ) && is_array( $group[ $field ] ) ? $group[ $field ] : array() as $item ) {
				$text = 'ingredients' === $field ? self::ingredient_text( $item ) : self::plain( isset( $item['text'] ) ? $item['text'] : '' );
				if ( '' !== $text ) {
					$items[] = $text;
				}
			}
			$name = self::plain( isset( $group['name'] ) ? $group['name'] : '' );
			if ( $items || '' !== $name ) {
				$plain[] = array(
					'name' => $name,
					'items' => $items,
				);
			}
		}
		return $plain;
	}

	/**
	 * Count of the items in groups.
	 *
	 * @since 20.0.0
	 * @param array  $groups Groups.
	 * @param string $field  'ingredients' or 'instructions'.
	 * @return int
	 */
	private static function count_items( $groups, $field ) {
		$count = 0;
		foreach ( self::plain_groups( $groups, $field ) as $group ) {
			$count += count( $group['items'] );
		}
		return $count;
	}

	/**
	 * How many ingredients the import splits into an amount or unit and a name, parsed the way
	 * the import does it.
	 *
	 * @since 20.0.0
	 * @param array $groups Ingredient groups of the import array.
	 * @return int
	 */
	private static function count_split( $groups ) {
		$split = 0;
		foreach ( is_array( $groups ) ? $groups : array() as $group ) {
			foreach ( isset( $group['ingredients'] ) && is_array( $group['ingredients'] ) ? $group['ingredients'] : array() as $ingredient ) {
				if ( isset( $ingredient['raw'] ) && ! isset( $ingredient['name'] ) ) {
					$ingredient = WPRM_Recipe_Parser::parse_ingredient( wp_strip_all_tags( $ingredient['raw'] ) );
				}
				$amount = isset( $ingredient['amount'] ) ? trim( wp_strip_all_tags( (string) $ingredient['amount'] ) ) : '';
				$unit = isset( $ingredient['unit'] ) ? trim( wp_strip_all_tags( (string) $ingredient['unit'] ) ) : '';
				if ( '' !== $amount || '' !== $unit ) {
					$split++;
				}
			}
		}
		return $split;
	}

	/**
	 * "Now": what the other plugin holds, as plain text.
	 *
	 * @since 20.0.0
	 * @param array $recipe Import array.
	 * @param array $extras Extras.
	 * @return array
	 */
	private static function now( $recipe, $extras ) {
		$meta = array();
		if ( ! empty( $recipe['prep_time'] ) ) {
			/* translators: %s: a time like "20 min". */
			$meta[] = sprintf( __( 'Prep %s', 'wp-recipe-maker' ), self::minutes( $recipe['prep_time'] ) );
		}
		if ( ! empty( $recipe['cook_time'] ) ) {
			/* translators: %s: a time like "20 min". */
			$meta[] = sprintf( __( 'Cook %s', 'wp-recipe-maker' ), self::minutes( $recipe['cook_time'] ) );
		}
		if ( ! empty( $recipe['custom_time'] ) ) {
			$label = self::plain( isset( $recipe['custom_time_label'] ) ? $recipe['custom_time_label'] : '' );
			$meta[] = ( '' !== $label ? $label : __( 'Other', 'wp-recipe-maker' ) ) . ' ' . self::minutes( $recipe['custom_time'] );
		}
		if ( ! empty( $recipe['servings'] ) ) {
			$unit = self::plain( isset( $recipe['servings_unit'] ) ? $recipe['servings_unit'] : '' );
			/* translators: %s: servings, like "8" or "8 slices". */
			$meta[] = sprintf( __( 'Serves %s', 'wp-recipe-maker' ), trim( self::plain( $recipe['servings'] ) . ' ' . $unit ) );
		}

		$ratings = null;
		if ( 0 < $extras['ratings'] ) {
			$ratings = array( 'count' => intval( $extras['ratings'] ), 'average' => floatval( $extras['average'] ) );
		}

		return array(
			'name' => self::plain( isset( $recipe['name'] ) ? $recipe['name'] : '' ),
			'summary' => self::plain( isset( $recipe['summary'] ) ? $recipe['summary'] : '' ),
			'meta' => $meta,
			'ratings' => $ratings,
			'commentRatings' => intval( $extras['comment_ratings'] ),
			'ingredients' => self::plain_groups( isset( $recipe['ingredients'] ) ? $recipe['ingredients'] : array(), 'ingredients' ),
			'instructions' => self::plain_groups( isset( $recipe['instructions'] ) ? $recipe['instructions'] : array(), 'instructions' ),
			'notes' => self::plain( isset( $recipe['notes'] ) ? $recipe['notes'] : '' ),
		);
	}

	/**
	 * A list of words: "a, b and c".
	 *
	 * @since 20.0.0
	 * @param array $items Words.
	 * @return string
	 */
	private static function and_list( $items ) {
		$items = array_values( $items );
		if ( count( $items ) < 2 ) {
			return implode( '', $items );
		}
		$last = array_pop( $items );
		/* translators: 1: a list like "photo, times", 2: the last item. */
		return sprintf( __( '%1$s and %2$s', 'wp-recipe-maker' ), implode( ', ', $items ), $last );
	}

	/**
	 * Explain when imported votes are stored but excluded from the recipe average.
	 *
	 * @since 20.0.0
	 * @return array|false Notice and optional instruction linking to the setting.
	 */
	private static function user_ratings_notice() {
		if ( WPRM_Rating::counts_user_ratings() ) {
			return false;
		}

		if ( ! WPRM_Addons::is_active( 'premium' ) ) {
			return array(
				'text' => __( 'WP Recipe Maker saves these votes. To include them in the average, you need User Ratings in WP Recipe Maker Premium.', 'wp-recipe-maker' ),
				'instruction' => false,
			);
		}

		return array(
			'text' => __( 'WP Recipe Maker saves these votes.', 'wp-recipe-maker' ),
			'instruction' => array(
				/* translators: %setting%: the words "turn on User Ratings", as a link. */
				'text' => __( 'To include them in the average, %setting% and run Find Ratings in Tools.', 'wp-recipe-maker' ),
				'words' => __( 'turn on User Ratings', 'wp-recipe-maker' ),
				'setting' => 'features_user_ratings',
			),
		);
	}

	/**
	 * Find Ratings reads the linked parent, even when several posts share a card.
	 *
	 * @since 20.0.0
	 * @param array $extras Source details before conversion.
	 * @param int   $parent Expected or confirmed parent ID, or zero if unlinked.
	 * @return string
	 */
	private static function comment_ratings_notice( $extras, $parent ) {
		if ( ! $parent ) {
			$message = __( 'Run Find Parents, then Find Ratings in Tools. Only ratings from the linked parent post can count.', 'wp-recipe-maker' );
		} elseif ( count( $extras['posts'] ) > 1 && isset( $extras['comment_ratings_by_post'] ) ) {
			$message = sprintf(
				/* translators: 1: parent post title, 2: ratings on that post, 3: ratings across all posts. */
				__( 'Run Find Ratings in Tools to count ratings from the parent post “%1$s” (%2$d of %3$d). Ratings on other posts stay with their comments.', 'wp-recipe-maker' ),
				wp_strip_all_tags( (string) $extras['posts'][ $parent ] ),
				isset( $extras['comment_ratings_by_post'][ $parent ] ) ? $extras['comment_ratings_by_post'][ $parent ] : 0,
				$extras['comment_ratings']
			);
		} else {
			$message = __( 'After conversion, run Find Ratings in Tools to include ratings from comments on the parent post.', 'wp-recipe-maker' );
		}

		if ( ! WPRM_Settings::get( 'features_comment_ratings' ) && ! WPRM_Rating::counts_user_ratings() ) {
			$message = __( 'Turn on Comment Ratings.', 'wp-recipe-maker' ) . ' ' . $message;
		}
		return $message;
	}

	/**
	 * "What comes along": each row says what the import does with a part of the recipe. A row
	 * that needs the person's attention has state 'look'.
	 *
	 * @since 20.0.0
	 * @param WPRM_Import $importer Importer.
	 * @param array       $recipe   Import array.
	 * @param array       $extras   Extras.
	 * @return array List of { state, title, text, link: { label, url } }.
	 */
	private static function comes_along( $importer, $recipe, $extras ) {
		$rows = array();
		$source = self::source_name( $importer );

		// The basics.
		$present = array();
		$missing = array();
		$basics = array(
			'name' => __( 'name', 'wp-recipe-maker' ),
			'image_id' => __( 'photo', 'wp-recipe-maker' ),
			'times' => __( 'times', 'wp-recipe-maker' ),
			'servings' => __( 'servings', 'wp-recipe-maker' ),
		);
		foreach ( $basics as $field => $label ) {
			$has = 'times' === $field
				? ( ! empty( $recipe['prep_time'] ) || ! empty( $recipe['cook_time'] ) || ! empty( $recipe['total_time'] ) )
				: ! empty( $recipe[ $field ] );
			if ( $has ) {
				$present[] = $label;
			} else {
				$missing[] = $label;
			}
		}
		if ( $present ) {
			$rows[] = array(
				'state' => 'ok',
				'title' => ucfirst( self::and_list( $present ) ),
				/* translators: 1: the other plugin, 2: list of missing parts like "photo and times". */
				'text' => $missing ? sprintf( __( 'Empty in %1$s: %2$s.', 'wp-recipe-maker' ), $source, self::and_list( $missing ) ) : '',
			);
		}

		// Ingredients, steps, notes.
		$ingredients = self::count_items( isset( $recipe['ingredients'] ) ? $recipe['ingredients'] : array(), 'ingredients' );
		$steps = self::count_items( isset( $recipe['instructions'] ) ? $recipe['instructions'] : array(), 'instructions' );
		$parts = array();
		/* translators: %d: number of ingredients. */
		$parts[] = sprintf( _n( '%d ingredient', '%d ingredients', $ingredients, 'wp-recipe-maker' ), $ingredients );
		/* translators: %d: number of steps. */
		$parts[] = sprintf( _n( '%d step', '%d steps', $steps, 'wp-recipe-maker' ), $steps );
		if ( '' !== self::plain( isset( $recipe['notes'] ) ? $recipe['notes'] : '' ) ) {
			$parts[] = __( 'the notes', 'wp-recipe-maker' );
		}
		$split = self::count_split( isset( $recipe['ingredients'] ) ? $recipe['ingredients'] : array() );
		if ( ! $ingredients || ! $steps ) {
			$text = __( 'Check the recipe after converting: a part is empty.', 'wp-recipe-maker' );
		} elseif ( $split === $ingredients ) {
			$text = __( 'The import separates the amount or unit of each ingredient from its name.', 'wp-recipe-maker' );
		} elseif ( $split ) {
			/* translators: 1: number of ingredients split, 2: number of ingredients. */
			$text = sprintf( __( 'The import separates the amount or unit where it finds one: in %1$d of %2$d ingredients. The others come along as text.', 'wp-recipe-maker' ), $split, $ingredients );
		} else {
			$text = __( 'The ingredients come along as text, without a separate amount and unit.', 'wp-recipe-maker' );
		}
		$rows[] = array(
			'state' => $ingredients && $steps ? 'ok' : 'look',
			'title' => implode( ', ', $parts ),
			'text' => $text,
		);

		// Step photos copied to the Media Library.
		$uploads = isset( $recipe['described_uploads'] ) ? count( $recipe['described_uploads'] ) : 0;
		if ( $uploads ) {
			$rows[] = array(
				'state' => 'ok',
				/* translators: %d: number of photos. */
				'title' => sprintf( _n( '%d step photo', '%d step photos', $uploads, 'wp-recipe-maker' ), $uploads ),
				'text' => __( 'When you convert, we try to copy them to your Media Library. A photo that cannot be reached stays out.', 'wp-recipe-maker' ),
			);
		}

		// Ratings.
		$tools = self::can_open_tools() ? array(
			'label' => __( 'Tools', 'wp-recipe-maker' ),
			'url' => admin_url( 'admin.php?page=wprm_tools' ),
		) : false;
		if ( 0 < $extras['ratings'] ) {
			$notice = self::user_ratings_notice();
			$rows[] = array(
				'state' => $notice ? 'look' : 'ok',
				/* translators: %d: number of ratings. */
				'title' => sprintf( _n( '%d rating', '%d ratings', $extras['ratings'], 'wp-recipe-maker' ), $extras['ratings'] ),
				/* translators: %s: average rating like 4.8. */
				'text' => sprintf( __( 'Average %s.', 'wp-recipe-maker' ), number_format_i18n( $extras['average'], 1 ) ) . ' ' . ( $notice ? $notice['text'] : __( 'The stars stay on the recipe.', 'wp-recipe-maker' ) ),
				'instruction' => $notice ? $notice['instruction'] : false,
				'link' => ! empty( $notice['instruction'] ) ? $tools : false,
			);
		}
		if ( 0 < $extras['comment_ratings'] ) {
			$rows[] = array(
				'state' => 'look',
				/* translators: %d: number of ratings. */
				'title' => sprintf( _n( '%d star rating in comments', '%d star ratings in comments', $extras['comment_ratings'], 'wp-recipe-maker' ), $extras['comment_ratings'] ),
				'text' => self::comment_ratings_notice( $extras, (int) key( $extras['posts'] ) ),
				'link' => $tools,
			);
		}

		// Its place.
		$titles = array();
		foreach ( array_slice( $extras['posts'], 0, 3, true ) as $post_id => $title ) {
			$titles[] = 'trash' === get_post_status( $post_id )
				/* translators: %s: post title. */
				? sprintf( __( '“%s” (in the trash)', 'wp-recipe-maker' ), wp_strip_all_tags( (string) $title ) )
				/* translators: %s: post title. */
				: sprintf( __( '“%s”', 'wp-recipe-maker' ), wp_strip_all_tags( (string) $title ) );
		}
		if ( 'same' === $extras['place'] && $titles ) {
			$rows[] = array(
				'state' => 'ok',
				'title' => __( 'Its place in the post', 'wp-recipe-maker' ),
				/* translators: %s: post titles. */
				'text' => sprintf( __( '%s. The new card takes the old one’s place; the address stays the same.', 'wp-recipe-maker' ), self::and_list( $titles ) ),
			);
		} elseif ( 'same' === $extras['place'] ) {
			$rows[] = array(
				'state' => 'look',
				'title' => __( 'Its post was not found', 'wp-recipe-maker' ),
				'text' => __( 'We could not find the post it is in. Where it was shown before, it still shows.', 'wp-recipe-maker' ),
			);
		} elseif ( 'end' === $extras['place'] ) {
			$rows[] = array(
				'state' => 'look',
				'title' => __( 'Its page becomes a post', 'wp-recipe-maker' ),
				/* translators: %s: the other plugin. */
				'text' => sprintf( __( '%s shows each recipe on a page of its own. After converting, that page is a regular post with the card at the end, at a new address. Set up a redirect from the old one.', 'wp-recipe-maker' ), $source ),
				'link' => array(
					'label' => __( 'How', 'wp-recipe-maker' ),
					'url' => 'https://help.bootstrapped.ventures/article/338-import-from-wp-delicious',
				),
			);
		}

		// Nutrition.
		$nutrition = isset( $recipe['nutrition'] ) && is_array( $recipe['nutrition'] ) ? $recipe['nutrition'] : array();
		$values = array_filter( array_diff_key( $nutrition, array( 'serving_size' => 1, 'serving_unit' => 1 ) ), function( $value ) {
			return is_scalar( $value ) && '' !== trim( (string) $value );
		} );
		if ( $values ) {
			$count = count( $values );
			if ( ! WPRM_Addons::is_active( 'premium' ) ) {
				// Free knows calories only; the values are saved all the same.
				$rows[] = array(
					'state' => 'look',
					/* translators: %d: number of nutrition values. */
					'title' => sprintf( _n( 'Nutrition facts (%d value)', 'Nutrition facts (%d values)', $count, 'wp-recipe-maker' ), $count ),
					'text' => __( 'Saved with the recipe. The nutrition label on the card comes with WP Recipe Maker Premium.', 'wp-recipe-maker' ),
				);
			} else {
				$unknown = array_diff( array_keys( $values ), array_keys( WPRM_Nutrition::get_fields( true ) ) );
				$rows[] = $unknown ? array(
					'state' => 'look',
					'title' => __( 'Nutrition: needs a look', 'wp-recipe-maker' ),
					/* translators: %s: nutrient names. */
					'text' => sprintf( __( 'No matching field for: %s.', 'wp-recipe-maker' ), implode( ', ', $unknown ) ),
				) : array(
					'state' => 'ok',
					/* translators: %d: number of nutrition values. */
					'title' => sprintf( _n( 'Nutrition facts (%d value)', 'Nutrition facts (%d values)', $count, 'wp-recipe-maker' ), $count ),
					'text' => '',
				);
			}
		}

		// Video, equipment, tags.
		$others = array();
		if ( ! empty( $recipe['video_embed'] ) || ! empty( $recipe['video_id'] ) ) {
			$others[] = __( 'the video', 'wp-recipe-maker' );
		}
		$equipment = isset( $recipe['equipment'] ) && is_array( $recipe['equipment'] ) ? count( $recipe['equipment'] ) : 0;
		if ( $equipment ) {
			/* translators: %d: number of pieces of equipment. */
			$others[] = sprintf( _n( '%d piece of equipment', '%d pieces of equipment', $equipment, 'wp-recipe-maker' ), $equipment );
		}
		$taxonomies = WPRM_Taxonomies::get_taxonomies();
		foreach ( isset( $recipe['tags'] ) && is_array( $recipe['tags'] ) ? $recipe['tags'] : array() as $key => $terms ) {
			$terms = array_filter( (array) $terms );
			if ( $terms && isset( $taxonomies[ 'wprm_' . $key ] ) ) {
				$others[] = strtolower( $taxonomies[ 'wprm_' . $key ]['name'] );
			}
		}
		if ( $others ) {
			$rows[] = array(
				'state' => 'ok',
				'title' => ucfirst( self::and_list( $others ) ),
				'text' => '',
			);
		}

		return $rows;
	}

	/**
	 * The recipe as it would be in WP Recipe Maker, for the example page: a shell built from the
	 * import array without the save sanitizer, so no term is created.
	 *
	 * @since 20.0.0
	 * @param string    $uid                 Importer uid.
	 * @param string    $id                  ID in the other plugin.
	 * @param bool|null $counts_user_ratings Site setting before the example frame disables voting.
	 * @return WPRM_Recipe_Shell|false
	 */
	public static function get_shell( $uid, $id, $counts_user_ratings = null ) {
		if ( null === $counts_user_ratings ) {
			$counts_user_ratings = WPRM_Rating::counts_user_ratings();
		}
		$importer = self::get_importer( $uid );
		if ( ! $importer || ! $importer->can_describe() ) {
			return false;
		}
		$id = self::canonical_id( $importer, $id );
		if ( is_wp_error( $id ) || ! self::is_waiting( $importer, $id ) || is_wp_error( self::check_access( $importer, $id ) ) ) {
			return false;
		}
		$recipe = $importer->describe_recipe( $id );
		if ( ! is_array( $recipe ) ) {
			return false;
		}
		$extras = wp_parse_args( $importer->describe_extras( $id, $recipe ), array( 'ratings' => 0, 'average' => 0 ) );

		$ingredients = array();
		foreach ( isset( $recipe['ingredients'] ) && is_array( $recipe['ingredients'] ) ? $recipe['ingredients'] : array() as $group ) {
			$items = array();
			foreach ( isset( $group['ingredients'] ) && is_array( $group['ingredients'] ) ? $group['ingredients'] : array() as $ingredient ) {
				if ( isset( $ingredient['raw'] ) && ! isset( $ingredient['name'] ) ) {
					$ingredient = array_replace( $ingredient, WPRM_Recipe_Parser::parse_ingredient( wp_strip_all_tags( $ingredient['raw'] ) ) );
				}
				$items[] = array(
					'amount' => isset( $ingredient['amount'] ) ? wp_strip_all_tags( (string) $ingredient['amount'] ) : '',
					'unit' => isset( $ingredient['unit'] ) ? wp_strip_all_tags( (string) $ingredient['unit'] ) : '',
					'name' => isset( $ingredient['name'] ) ? wp_strip_all_tags( (string) $ingredient['name'] ) : '',
					'notes' => isset( $ingredient['notes'] ) ? wp_strip_all_tags( (string) $ingredient['notes'] ) : '',
					'id' => 0,
				);
			}
			$ingredients[] = array(
				'name' => isset( $group['name'] ) ? wp_strip_all_tags( (string) $group['name'] ) : '',
				'ingredients' => $items,
			);
		}

		$instructions = array();
		foreach ( isset( $recipe['instructions'] ) && is_array( $recipe['instructions'] ) ? $recipe['instructions'] : array() as $group ) {
			$items = array();
			foreach ( isset( $group['instructions'] ) && is_array( $group['instructions'] ) ? $group['instructions'] : array() as $instruction ) {
				$items[] = array(
					'name' => '',
					'text' => wp_kses_post( isset( $instruction['text'] ) ? (string) $instruction['text'] : '' ),
					'image' => isset( $instruction['image'] ) ? intval( $instruction['image'] ) : 0,
				);
			}
			$instructions[] = array(
				'name' => isset( $group['name'] ) ? wp_strip_all_tags( (string) $group['name'] ) : '',
				'instructions' => $items,
			);
		}

		$tags = array();
		foreach ( isset( $recipe['tags'] ) && is_array( $recipe['tags'] ) ? $recipe['tags'] : array() as $key => $terms ) {
			$tags[ $key ] = array_values( array_filter( array_map( 'wp_strip_all_tags', array_map( 'strval', (array) $terms ) ) ) );
		}

		$equipment = array();
		foreach ( isset( $recipe['equipment'] ) && is_array( $recipe['equipment'] ) ? $recipe['equipment'] : array() as $item ) {
			if ( isset( $item['name'] ) ) {
				$equipment[] = array( 'name' => wp_strip_all_tags( (string) $item['name'] ) );
			}
		}

		$image_id = isset( $recipe['image_id'] ) ? intval( $recipe['image_id'] ) : 0;
		$data = array(
			'id' => 'import',
			'type' => isset( $recipe['type'] ) && 'howto' === $recipe['type'] ? 'howto' : 'food',
			'name' => isset( $recipe['name'] ) ? wp_strip_all_tags( (string) $recipe['name'] ) : '',
			'summary' => wp_kses_post( isset( $recipe['summary'] ) ? (string) $recipe['summary'] : '' ),
			'servings' => isset( $recipe['servings'] ) ? floatval( $recipe['servings'] ) : 0,
			'servings_unit' => isset( $recipe['servings_unit'] ) ? wp_strip_all_tags( (string) $recipe['servings_unit'] ) : '',
			'prep_time' => isset( $recipe['prep_time'] ) ? intval( $recipe['prep_time'] ) : 0,
			'cook_time' => isset( $recipe['cook_time'] ) ? intval( $recipe['cook_time'] ) : 0,
			'total_time' => isset( $recipe['total_time'] ) ? intval( $recipe['total_time'] ) : 0,
			'custom_time' => isset( $recipe['custom_time'] ) ? intval( $recipe['custom_time'] ) : 0,
			'custom_time_label' => isset( $recipe['custom_time_label'] ) ? wp_strip_all_tags( (string) $recipe['custom_time_label'] ) : '',
			'tags' => $tags,
			'equipment' => $equipment,
			'ingredients' => $ingredients,
			'instructions' => $instructions,
			'notes' => wp_kses_post( isset( $recipe['notes'] ) ? (string) $recipe['notes'] : '' ),
			'nutrition' => isset( $recipe['nutrition'] ) && is_array( $recipe['nutrition'] ) ? array_map( 'strval', array_filter( $recipe['nutrition'], 'is_scalar' ) ) : array(),
			'cost' => isset( $recipe['cost'] ) ? wp_strip_all_tags( (string) $recipe['cost'] ) : '',
			// The video as the import stores it (WPRM_Recipe_Sanitizer).
			'video_embed' => isset( $recipe['video_embed'] ) ? WPRM_Recipe_Sanitizer::sanitize_html( str_ireplace( '[wprm-recipe-video]', '', trim( (string) $recipe['video_embed'] ) ) ) : '',
			'video_id' => isset( $recipe['video_id'] ) ? intval( $recipe['video_id'] ) : 0,
			'pin_image_id' => isset( $recipe['pin_image_id'] ) && wp_attachment_is_image( intval( $recipe['pin_image_id'] ) ) ? intval( $recipe['pin_image_id'] ) : 0,
			'image_id' => $image_id && wp_attachment_is_image( $image_id ) ? $image_id : 0,
			'post_author' => get_current_user_id(),
			'author_display' => ! empty( $recipe['author_name'] ) ? 'custom' : 'disabled',
			'author_name' => ! empty( $recipe['author_name'] ) ? wp_strip_all_tags( (string) $recipe['author_name'] ) : '',
			'parent_url' => '#',
			'permalink' => '#',
			'print_url' => '#',
			'print_identifier' => 'import',
			'rating' => 0 < $extras['ratings'] && $counts_user_ratings ? array(
				'count' => intval( $extras['ratings'] ),
				'total' => round( $extras['ratings'] * $extras['average'] ),
				'average' => floatval( $extras['average'] ),
			) : false,
		);

		$shell = new WPRM_Recipe_Shell( $data );
		WPRM_Template_Shortcodes::set_current_recipe_shell( $shell );
		return $shell;
	}

	/**
	 * Convert one recipe with the real import, with the import screen's default settings.
	 *
	 * - The ID is checked and put in its one form first ("012" is recipe 12).
	 * - Refused (403) before anything is downloaded or written when the person may not change
	 *   the recipe or a post it is in (check_access()).
	 * - One conversion of a recipe at a time: the import's own per-recipe lock
	 *   (WPRM_Import_Manager::recipe_lock_name()), which the import screen uses too. Under it the
	 *   posts are listed again and checked again; that list is the one the importer may write to
	 *   (WPRM_Import::limit_writes_to()), each of its posts is locked (the same lock as placing a
	 *   recipe, by ID, lowest first) and a post someone has open in the editor is refused (409).
	 *   Import locks last WPRM_Lock::IMPORT_EXPIRES. When the import returns, the locks are
	 *   checked to still be this request's: when one was lost, nothing more is written and the
	 *   answer says the conversion could not be confirmed. The locks are kept until the read-back
	 *   and the parent link are done.
	 * - Create and WP Delicious: the written posts are read back; when the recipe was saved but
	 *   the card is not in a post, the answer is "partly done" (`partial`), with the recipe.
	 * - The recipe is linked to the first post that shows it, looked at again right before.
	 *
	 * @since 20.0.0
	 * @param string $uid Importer uid.
	 * @param string $id  ID in the other plugin.
	 * @return array|WP_Error { recipeId, name, posts, trashed, place, linked, partial, commentRatings,
	 *                        ratingNotice, instruction, importOverviewUrl, toolsUrl }. `partial` is false, or { message }.
	 *                        `trashed`: posts in the trash that have the new card, { id, title }.
	 */
	public static function convert( $uid, $id ) {
		$importer = self::get_importer( $uid );
		if ( ! $importer || ! $importer->can_describe() ) {
			return new WP_Error( 'wprm_import_describe', __( 'A side-by-side view is not available for this source.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}
		$id = self::canonical_id( $importer, $id );
		if ( is_wp_error( $id ) ) {
			return $id;
		}
		$not_waiting = new WP_Error( 'wprm_import_recipe', __( 'This recipe cannot be found, or it was converted already.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		$busy = new WP_Error( 'wprm_import_busy', __( 'This recipe is being converted already. Wait a moment and reload.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
		if ( ! self::is_waiting( $importer, $id ) ) {
			return $not_waiting;
		}

		// A first check, so a refusal comes before any lock.
		$access = self::check_access( $importer, $id, self::get_extras( $importer, $id ) );
		if ( is_wp_error( $access ) ) {
			return $access;
		}

		$lock = WPRM_Import_Manager::recipe_lock_name( $importer, $id );
		if ( ! WPRM_Lock::acquire( $lock, 0, WPRM_Lock::IMPORT_EXPIRES ) ) {
			return $busy;
		}

		if ( ! function_exists( 'wp_check_post_lock' ) ) {
			require_once ABSPATH . 'wp-admin/includes/post.php';
		}

		$post_locks = array();
		try {
			if ( ! self::is_waiting( $importer, $id ) ) {
				return $not_waiting;
			}

			// Under the lock: the posts once more, and the checks on exactly those posts.
			$extras = self::get_extras( $importer, $id );
			$access = self::check_access( $importer, $id, $extras );
			if ( is_wp_error( $access ) ) {
				return $access;
			}

			$changed = self::changed_posts( $importer, $id, $extras );
			sort( $changed, SORT_NUMERIC );
			foreach ( $changed as $post_id ) {
				$editing = wp_check_post_lock( $post_id );
				if ( $editing ) {
					$person = get_userdata( $editing );
					return new WP_Error(
						'wprm_post_locked',
						sprintf(
							// translators: 1: name of the person editing the post, 2: title of the post.
							__( '%1$s is editing "%2$s" right now. Convert this recipe when they are done.', 'wp-recipe-maker' ),
							$person ? $person->display_name : __( 'Someone else', 'wp-recipe-maker' ),
							html_entity_decode( get_the_title( $post_id ), ENT_QUOTES, 'UTF-8' )
						),
						array( 'status' => 409 )
					);
				}
				if ( ! WPRM_Lock::acquire( 'place_post_' . $post_id, 5, WPRM_Lock::IMPORT_EXPIRES ) ) {
					return new WP_Error( 'wprm_add_to_post_busy', __( 'A post this recipe is in is being changed right now. Try again in a moment.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
				}
				$post_locks[] = 'place_post_' . $post_id;
			}

			// The importer writes to the posts that were checked and locked, and no other.
			$importer->limit_writes_to( array_map( 'intval', array_keys( $extras['posts'] ) ) );
			try {
				$result = WPRM_Import_Manager::import_recipes( $importer, array( $id ), $importer->get_default_post_data() );
			} finally {
				$importer->limit_writes_to( null );
			}
			$skipped = WPRM_Import_Manager::$skipped;
			$unconfirmed = WPRM_Import_Manager::$unconfirmed;

			if ( is_wp_error( $result ) ) {
				return $result;
			}

			$recipe_id = is_array( $result ) && isset( $result[ $id ] ) ? intval( $result[ $id ] ) : 0;
			if ( isset( $unconfirmed[ $id ] ) ) {
				$recipe_id = intval( $unconfirmed[ $id ] );
			} elseif ( isset( $skipped[ $id ] ) ) {
				return 'busy' === $skipped[ $id ] ? $busy : $not_waiting;
			}
			if ( ! $recipe_id ) {
				return new WP_Error( 'wprm_import_failed', __( 'The recipe could not be converted.', 'wp-recipe-maker' ), array( 'status' => 500 ) );
			}
			self::forget_sources();

			// Still this request's conversion? When a lock was lost (it outlived its time and
			// another request took it), nothing more is written: what is in the recipe and its
			// posts now can't be confirmed from here.
			$owned = ! isset( $unconfirmed[ $id ] ) && WPRM_Lock::still_owned( $lock );
			foreach ( $post_locks as $post_lock ) {
				$owned = $owned && WPRM_Lock::still_owned( $post_lock );
			}
			if ( ! $owned ) {
				return new WP_Error(
					'wprm_import_unconfirmed',
					__( 'The conversion could not be confirmed: it took so long that another conversion of this recipe may have started. Look at the recipe before you go on.', 'wp-recipe-maker' ),
					array(
						'status' => 409,
						'recipeId' => $recipe_id,
					)
				);
			}

			// Create and WP Delicious put the new card in posts: read them back. A card that did
			// not land leaves the recipe saved and the post as it was: partly done.
			$partial = false;
			if ( in_array( $importer->get_uid(), array( 'create', 'wpdelicious' ), true ) ) {
				foreach ( array_keys( $extras['posts'] ) as $post_id ) {
					if ( ! self::post_shows_recipe( $importer, $post_id, $id, $recipe_id, true ) ) {
						$post = get_post( $post_id );
						$partial = array(
							'message' => sprintf(
								/* translators: %s: post title. */
								__( 'The recipe is saved in WP Recipe Maker, but its card could not be put in "%s". Open the recipe and use "Add to a post", or put it in that post yourself.', 'wp-recipe-maker' ),
								$post ? html_entity_decode( get_the_title( $post ), ENT_QUOTES, 'UTF-8' ) : '#' . intval( $post_id )
							),
						);
						break;
					}
				}
			}

			// The posts that really show the recipe now, looked at again: the parent is the first.
			// A post in the trash that has the new card is named apart, without an address:
			// nobody sees it until the post is restored.
			$posts = array();
			$trashed = array();
			foreach ( $extras['posts'] as $post_id => $title ) {
				if ( self::post_shows_recipe( $importer, $post_id, $id, $recipe_id ) ) {
					$posts[] = array(
						'id' => intval( $post_id ),
						'title' => wp_strip_all_tags( (string) get_the_title( $post_id ) ),
						'url' => get_permalink( $post_id ),
					);
				} elseif ( 'trash' === get_post_status( $post_id ) && self::post_shows_recipe( $importer, $post_id, $id, $recipe_id, true ) ) {
					$trashed[] = array(
						'id' => intval( $post_id ),
						'title' => wp_strip_all_tags( (string) get_the_title( $post_id ) ),
					);
				}
			}

			// Link the recipe to the post it is in now, as a save of that post would.
			$linked = false;
			if ( $posts ) {
				$parent = $posts[0]['id'];
				WPRM_Recipe_Saver::sync_recipes_in_post_now( $parent, array( $recipe_id ), get_current_user_id() );
				wp_cache_delete( $recipe_id, 'post_meta' );
				$linked = $parent === intval( get_post_meta( $recipe_id, 'wprm_parent_post_id', true ) );
			}
		} finally {
			foreach ( array_reverse( $post_locks ) as $post_lock ) {
				WPRM_Lock::release( $post_lock );
			}
			WPRM_Lock::release( $lock );
		}

		if ( class_exists( 'WPRM_Onboarding_Home' ) ) {
			WPRM_Onboarding_Home::forget_site_facts();
		}

		$notice = $extras['ratings'] ? self::user_ratings_notice() : false;
		if ( $extras['comment_ratings'] ) {
			$notice = array( 'text' => self::comment_ratings_notice( $extras, $linked ? $parent : 0 ) );
		}

		return array(
			'recipeId' => $recipe_id,
			'name' => wp_strip_all_tags( (string) get_the_title( $recipe_id ) ),
			'posts' => $posts,
			'trashed' => $trashed,
			'place' => (string) $extras['place'],
			'linked' => $linked,
			'partial' => $partial,
			'commentRatings' => intval( $extras['comment_ratings'] ),
			'ratingNotice' => $notice ? $notice['text'] : '',
			'instruction' => $notice['instruction'] ?? false,
			'importOverviewUrl' => admin_url( 'admin.php?page=wprm_import_overview' ),
			'toolsUrl' => ( $extras['comment_ratings'] || ! empty( $notice['instruction'] ) ) && self::can_open_tools() ? admin_url( 'admin.php?page=wprm_tools' ) : '',
		);
	}

	/**
	 * What converting means beyond the fields, with the defaults filled in.
	 *
	 * @since 20.0.0
	 * @param WPRM_Import $importer Importer.
	 * @param string      $id       ID in the other plugin.
	 * @return array See WPRM_Import::describe_extras().
	 */
	private static function get_extras( $importer, $id ) {
		return wp_parse_args( $importer->describe_extras( $id, array() ), array(
			'posts' => array(),
			'place' => '',
			'ratings' => 0,
			'average' => 0,
			'comment_ratings' => 0,
		) );
	}

	/**
	 * Whether a post shows the converted recipe, read fresh from the database. Tasty: a real
	 * [tasty-recipe] shortcode or block of it (the converted recipe keeps its ID), not one written
	 * as an example, or a Tasty Recipe widget in its Elementor data. Others: the WP Recipe Maker card, as a save of the post finds it. WP
	 * Delicious: in a regular post.
	 *
	 * @since 20.0.0
	 * @param WPRM_Import $importer  Importer.
	 * @param int         $post_id   Post.
	 * @param string      $id        ID in the other plugin.
	 * @param int         $recipe_id WP Recipe Maker recipe.
	 * @param bool        $in_trash  Also a post in the trash (the card landed there, but nobody
	 *                               sees it: never the recipe's post).
	 * @return bool
	 */
	private static function post_shows_recipe( $importer, $post_id, $id, $recipe_id, $in_trash = false ) {
		clean_post_cache( $post_id );
		$post = get_post( $post_id );
		if ( ! $post || ( 'trash' === $post->post_status && ! $in_trash ) ) {
			return false;
		}
		if ( 'tasty' === $importer->get_uid() && method_exists( $importer, 'post_shows_recipe' ) ) {
			wp_cache_delete( $post->ID, 'post_meta' );
			return $importer->post_shows_recipe( $post->ID, $id );
		}
		if ( 'wpdelicious' === $importer->get_uid() && 'post' !== $post->post_type ) {
			return false;
		}
		return in_array( intval( $recipe_id ), array_map( 'intval', WPRM_Recipe_Manager::get_recipe_ids_from_content( $post->post_content ) ), true );
	}

	/**
	 * Whether the current user may open the Tools page.
	 *
	 * @since 20.0.0
	 * @return bool
	 */
	public static function can_open_tools() {
		return current_user_can( WPRM_Settings::get( 'features_tools_access' ) );
	}
}

WPRM_Onboarding_Import::init();
