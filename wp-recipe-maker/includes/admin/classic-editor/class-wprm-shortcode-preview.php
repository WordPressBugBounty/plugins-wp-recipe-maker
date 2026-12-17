<?php
/**
 * Handle the display of the shortcode in the TinyMCE editor.
 *
 * @link       https://bootstrapped.ventures
 * @since      1.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin/classic-editor
 */

/**
 * Handle the display of the shortcode in the TinyMCE editor.
 *
 * @since      1.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/admin/classic-editor
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Shortcode_Preview {

	/**
	 * Register actions and filters.
	 *
	 * @since    1.0.0
	 */
	public static function init() {
		add_action( 'wp_ajax_wprm_shortcode_preview', array( __CLASS__, 'ajax_shortcode_preview' ) );
		add_filter( 'mce_css', array( __CLASS__, 'preview_styles' ) );
		add_filter( 'mce_external_plugins', array( __CLASS__, 'tinymce_shortcode_plugin' ) );
	}

	/**
	 * Load the scoped preview styles inside TinyMCE's iframe.
	 *
	 * @since 20.0.0
	 * @param string $styles Comma-separated editor stylesheets.
	 */
	public static function preview_styles( $styles ) {
		return $styles . ',' . WPRM_URL . 'assets/css/admin/shortcode-preview.css?ver=' . WPRM_VERSION;
	}

	/**
	 * Return preview to be used for recipe shortcode.
	 *
	 * @since    1.0.0
	 */
	public static function ajax_shortcode_preview() {
		$preview = '';

		if ( check_ajax_referer( 'wprm', 'security', false ) ) {
			// The public nonce does not grant access to editor previews.
			if ( ! current_user_can( 'edit_posts' ) ) {
				wp_die( '', '', array( 'response' => 403 ) );
			}

			$recipe_id = isset( $_POST['recipe_id'] ) ? intval( $_POST['recipe_id'] ) : 0; // Input var okay.

			$post = $recipe_id > 0 ? get_post( $recipe_id ) : null;
			if ( $recipe_id > 0 && $post && WPRM_POST_TYPE === $post->post_type && ! current_user_can( 'read_post', $recipe_id ) ) {
				wp_die( '', '', array( 'response' => 403 ) );
			}

			$preview .= '<span class="wprm-preview-bar">';
			$preview .= '<span class="wprm-preview-id" data-wprm-recipe="' . $recipe_id . '">WP Recipe Maker #' . $recipe_id . '</span>';
			$preview .= '<span class="wprm-preview-actions">';
			$preview .= '<button type="button" aria-haspopup="dialog">' . esc_html__( 'Edit recipe', 'wp-recipe-maker' ) . '</button>';
			$preview .= '<button type="button" aria-haspopup="dialog" data-wprm-recipe-remove="' . $recipe_id . '">' . esc_html__( 'Remove', 'wp-recipe-maker' ) . '</button>';
			$preview .= '</span></span>';

			if ( ! is_null( $post ) && WPRM_POST_TYPE === $post->post_type  ) {
					$recipe = WPRM_Recipe_Manager::get_recipe( $recipe_id );
					if ( ! $recipe ) {
						wp_die( '', '', array( 'response' => 403 ) );
					}
					ob_start();
					require( WPRM_DIR . 'templates/admin/shortcode-preview.php' );
					$preview .= ob_get_contents();
					ob_end_clean();
			}
		}

		echo $preview; // @codingStandardsIgnoreLine
		wp_die();
	}

	/**
	 * Load custom TinyMCE plugin for handling the recipe shortcode.
	 *
	 * @since    1.0.0
	 * @param		 array $plugin_array Plugins to be used by TinyMCE.
	 */
	public static function tinymce_shortcode_plugin( $plugin_array ) {
		 $plugin_array['wprecipemaker'] = WPRM_URL . 'assets/js/other/tinymce-shortcode-preview.js';
		 return $plugin_array;
	}
}

WPRM_Shortcode_Preview::init();
