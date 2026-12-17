<?php
/**
 * Responsible for the download of a bulk export from the Manage page.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 */

/**
 * Responsible for the download of a bulk export from the Manage page.
 *
 * An export is never written to a file. Asking for one stores what to export, and answers
 * with a link that sends it as a download to the user who asked, and to nobody else.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Export_Download {

	/**
	 * Number of items to write before what WordPress kept in memory for them is let go of.
	 *
	 * @since    20.0.0
	 * @access   private
	 * @var      int $items_per_batch Number of items.
	 */
	private static $items_per_batch = 100;

	/**
	 * Register actions and filters.
	 *
	 * @since    20.0.0
	 */
	public static function init() {
		// Logged in users only: there is no action for visitors.
		add_action( 'wp_ajax_wprm_export_download', array( __CLASS__, 'ajax_download' ) );
		// After WPRM_Migrations (priority 10): this stores a specific migration, and a stored one
		// tells the migrations that the site is not a new install.
		add_action( 'admin_init', array( __CLASS__, 'maybe_remove_old_files' ), 20 );
	}

	/**
	 * Prepare an export for the current user.
	 *
	 * @since    20.0.0
	 * @param    string $type    What to export: 'recipes' or 'terms'.
	 * @param    array  $ids     IDs of the recipes or terms to export.
	 * @param    mixed  $options Export options to use, for recipes.
	 * @return   array|false The answer for the bulk edit request, false when there is nothing to export.
	 */
	public static function prepare( $type, $ids, $options = array() ) {
		$type = 'terms' === $type ? 'terms' : 'recipes';
		$ids = array_values( array_unique( array_filter( array_map( 'intval', (array) $ids ) ) ) );

		if ( ! $ids || ! get_current_user_id() ) {
			return false;
		}

		// The export file of an earlier version has no use anymore.
		self::remove_old_files();

		$key = strtolower( wp_generate_password( 32, false ) );

		$stored = set_transient(
			'wprm_export_' . $key,
			array(
				'user' => get_current_user_id(),
				'type' => $type,
				'ids' => $ids,
				'options' => array(
					'type' => is_array( $options ) && isset( $options['type'] ) && 'with_parent' === $options['type'] ? 'with_parent' : 'recipe',
					'user_ratings' => is_array( $options ) && ! empty( $options['user_ratings'] ),
				),
			),
			12 * HOUR_IN_SECONDS
		);

		// Without it the link would lead nowhere.
		if ( ! $stored ) {
			return array(
				'result' => esc_html__( 'The export could not be prepared. Please try again.', 'wp-recipe-maker' ),
			);
		}

		$url = add_query_arg(
			array(
				'action' => 'wprm_export_download',
				'export' => $key,
				'_wpnonce' => wp_create_nonce( 'wprm_export_download_' . $key ),
			),
			admin_url( 'admin-ajax.php' )
		);
		$filename = self::get_filename( $type );

		return array(
			// For a window that only knows how to show a result as text.
			'result' => esc_html__( 'Your export is ready.', 'wp-recipe-maker' ) . '<br/><a href="' . esc_url( $url ) . '" download="' . esc_attr( $filename ) . '">' . esc_html__( 'Download the export file', 'wp-recipe-maker' ) . '</a>',
			'download' => array(
				'url' => $url,
				'filename' => $filename,
				'type' => $type,
			),
		);
	}

	/**
	 * Send a prepared export as a download.
	 *
	 * @since    20.0.0
	 */
	public static function ajax_download() {
		$export = self::get_export_for_current_user();

		if ( ! $export ) {
			wp_die( esc_html__( 'This download is not available. Export again from the Manage page.', 'wp-recipe-maker' ), '', array( 'response' => 403 ) );
		}

		// A large export needs more memory and time than a regular request gets.
		wp_raise_memory_limit( 'admin' );

		if ( function_exists( 'set_time_limit' ) ) {
			set_time_limit( 0 );
		}

		nocache_headers();
		header( 'Content-Type: application/json; charset=utf-8' );
		header( 'Content-Disposition: attachment; filename="' . self::get_filename( $export['type'] ) . '"' );
		header( 'X-Content-Type-Options: nosniff' );
		header( 'X-Robots-Tag: noindex, nofollow' );

		self::output( $export );

		// Ends the request without a status or anything more in the file.
		wp_die( '', '', array( 'response' => null ) );
	}

	/**
	 * Get the export this request asks for, when the current user is who prepared it.
	 *
	 * @since    20.0.0
	 * @return   array|false Export to send, false when this user does not get it.
	 */
	private static function get_export_for_current_user() {
		if ( ! current_user_can( WPRM_Settings::get( 'features_manage_access' ) ) ) {
			return false;
		}

		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- The nonce is checked right below.
		$key = isset( $_GET['export'] ) ? sanitize_key( wp_unslash( $_GET['export'] ) ) : '';
		$nonce = isset( $_GET['_wpnonce'] ) ? sanitize_key( wp_unslash( $_GET['_wpnonce'] ) ) : '';
		// phpcs:enable

		if ( ! $key || ! wp_verify_nonce( $nonce, 'wprm_export_download_' . $key ) ) {
			return false;
		}

		$export = get_transient( 'wprm_export_' . $key );

		if ( ! is_array( $export ) || ! isset( $export['user'], $export['type'], $export['ids'], $export['options'] ) || ! is_array( $export['ids'] ) ) {
			return false;
		}

		// Only for who asked for it, whatever somebody else may do.
		if ( ! get_current_user_id() || intval( $export['user'] ) !== get_current_user_id() ) {
			return false;
		}

		return $export;
	}

	/**
	 * Output an export as JSON, one item at a time.
	 *
	 * Written out as json_encode() with JSON_PRETTY_PRINT writes the whole list, without
	 * holding all of it in memory: what was loaded for an item is let go of again, so a large
	 * export needs about as much memory as a small one.
	 *
	 * @since    20.0.0
	 * @param    array $export Export to output.
	 */
	private static function output( $export ) {
		$empty = true;
		$done = 0;

		echo '[';

		foreach ( $export['ids'] as $id ) {
			$item = self::get_item( $export['type'], intval( $id ), $export['options'] );
			$json = $item ? wp_json_encode( $item, JSON_PRETTY_PRINT ) : false;

			if ( 'recipes' === $export['type'] ) {
				WPRM_Recipe_Manager::invalidate_recipe( intval( $id ) );
			}

			$done++;
			if ( 0 === $done % self::$items_per_batch ) {
				self::free_memory();
			}

			if ( false === $json ) {
				continue;
			}

			// JSON keeps line breaks inside values escaped, so every line break here is one of the layout.
			echo ( $empty ? '' : ',' ) . "\n    " . str_replace( "\n", "\n    ", $json ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
			$empty = false;
		}

		echo $empty ? ']' : "\n]";
	}

	/**
	 * Let go of the posts, terms and users WordPress keeps in memory for this request.
	 *
	 * Only what this request holds: a persistent object cache keeps what it stored.
	 *
	 * @since    20.0.0
	 */
	private static function free_memory() {
		if ( function_exists( 'wp_cache_supports' ) && wp_cache_supports( 'flush_runtime' ) ) {
			wp_cache_flush_runtime();
		}
	}

	/**
	 * Get the data to export for a recipe or term, as the current user may see it.
	 *
	 * @since    20.0.0
	 * @param    string $type    What to export: 'recipes' or 'terms'.
	 * @param    int    $id      ID of the recipe or term.
	 * @param    array  $options Export options to use, for recipes.
	 * @return   array|false Data to export, false when there is none.
	 */
	private static function get_item( $type, $id, $options ) {
		if ( 'terms' === $type ) {
			if ( ! class_exists( 'WPRMP_Export_Taxonomies' ) ) {
				return false;
			}

			$term = get_term( $id );

			return $term && ! is_wp_error( $term ) ? WPRMP_Export_Taxonomies::clean_up_term_for_export( $term ) : false;
		}

		if ( ! class_exists( 'WPRMP_Export_JSON' ) ) {
			return false;
		}

		// Only a recipe this user may read.
		$recipe = WPRM_Recipe_Manager::get_recipe( $id );

		return $recipe ? self::without_unreadable_parent( WPRMP_Export_JSON::get_data_for_export( $recipe, $options ), $recipe ) : false;
	}

	/**
	 * Leave the post a recipe is in out of its export data, for who may not read and edit that post.
	 *
	 * Premium does this itself since 20.0.0. An older Premium, which this plugin still works
	 * with, exports the whole post to anybody who may read the recipe.
	 *
	 * @since    20.0.0
	 * @param    mixed       $data   Data to export for the recipe.
	 * @param    WPRM_Recipe $recipe Recipe the data is of.
	 * @return   mixed
	 */
	private static function without_unreadable_parent( $data, $recipe ) {
		if ( is_array( $data ) && ! empty( $data['parent'] ) ) {
			$parent = $recipe->parent_post();

			if ( ! $parent || ! WPRM_Recipe_Manager::current_user_can_read_post( $parent ) || ! current_user_can( 'edit_post', $parent->ID ) ) {
				$data['parent'] = false;
			}
		}

		return $data;
	}

	/**
	 * Get the name of the downloaded file.
	 *
	 * @since    20.0.0
	 * @param    string $type What to export: 'recipes' or 'terms'.
	 * @return   string
	 */
	private static function get_filename( $type ) {
		return ( 'terms' === $type ? 'wprm-taxonomy-export-' : 'wprm-recipe-export-' ) . wp_date( 'Y-m-d' ) . '.json';
	}

	/**
	 * Remove the files earlier versions left in the uploads folder, until they are known to be gone.
	 *
	 * @since    20.0.0
	 */
	public static function maybe_remove_old_files() {
		// An older Premium still extracts a Paprika file into the uploads folder on its import
		// page. It has read what it needs by the end of that request.
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Only compared with a page name.
		if ( isset( $_GET['page'] ) && 'wprm_import_paprika' === $_GET['page'] ) {
			add_action( 'shutdown', array( __CLASS__, 'remove_old_files' ) );
		}

		if ( WPRM_Migrations::is_migrated_to( 'export_files_removed' ) ) {
			return;
		}

		// Tried again on the next admin request for as long as a file could not be removed.
		if ( self::remove_old_files() ) {
			WPRM_Migrations::set_migrated_to( 'export_files_removed' );
		}
	}

	/**
	 * Remove the files earlier versions left in the uploads folder.
	 *
	 * Before 20.0.0 an export was written to a file with a fixed name in the uploads folder,
	 * where anybody could fetch it, and it stayed there. The Paprika import did the same with
	 * the file it was given.
	 *
	 * @since    20.0.0
	 * @return   boolean Whether no such file is left.
	 */
	public static function remove_old_files() {
		$upload_dir = wp_upload_dir( null, false );

		if ( empty( $upload_dir['basedir'] ) ) {
			return true;
		}

		$dir = trailingslashit( $upload_dir['basedir'] ) . 'wprm/';
		$removed = true;

		foreach ( array( 'WPRM Recipe Export.json', 'WPRM Taxonomy Export.json' ) as $filename ) {
			$file = $dir . $filename;

			// A link to a file that is gone still counts: file_exists() follows it.
			if ( ! file_exists( $file ) && ! is_link( $file ) ) {
				continue;
			}

			wp_delete_file( $file );
			clearstatcache( true, $file );

			if ( file_exists( $file ) || is_link( $file ) ) {
				// A file that cannot be deleted can often still be emptied. Never through a
				// link: that would empty what it points to.
				$handle = is_link( $file ) ? false : @fopen( $file, 'w' ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged, WordPress.WP.AlternativeFunctions.file_system_operations_fopen
				if ( $handle ) {
					fclose( $handle ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fclose
				}
				$removed = false;
			}
		}

		// The folder was only made for these files.
		if ( $removed && is_dir( $dir ) ) {
			$left = scandir( $dir );

			if ( is_array( $left ) && ! array_diff( $left, array( '.', '..' ) ) ) {
				@rmdir( $dir ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged, WordPress.WP.AlternativeFunctions.file_system_operations_rmdir
			}
		}

		// What the Paprika import of an earlier version extracted there, and left behind.
		if ( ! self::remove_folder( trailingslashit( $upload_dir['basedir'] ) . 'wprm-import-paprika/' ) ) {
			$removed = false;
		}

		return $removed;
	}

	/**
	 * Remove a folder this plugin made in the uploads folder, with everything in it.
	 *
	 * @since    20.0.0
	 * @param    string $dir Path of the folder, with a trailing slash.
	 * @return   boolean Whether the folder is gone.
	 */
	private static function remove_folder( $dir ) {
		$path = untrailingslashit( $dir );

		// A link to somewhere else: only the link goes, what it points to is not ours to empty.
		if ( is_link( $path ) ) {
			wp_delete_file( $path );
			clearstatcache();

			return ! is_link( $path );
		}

		if ( ! is_dir( $dir ) ) {
			return true;
		}

		$items = scandir( $dir );

		foreach ( is_array( $items ) ? array_diff( $items, array( '.', '..' ) ) : array() as $item ) {
			$path = $dir . $item;

			if ( is_dir( $path ) && ! is_link( $path ) ) {
				self::remove_folder( trailingslashit( $path ) );
			} else {
				wp_delete_file( $path );
			}
		}

		@rmdir( $dir ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged, WordPress.WP.AlternativeFunctions.file_system_operations_rmdir
		clearstatcache();

		return ! is_dir( $dir );
	}
}

WPRM_Export_Download::init();
