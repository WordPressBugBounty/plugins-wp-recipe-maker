<?php
/**
 * The Template Editor canvas: the template rendered with a recipe, in the active theme's styles.
 * Output by WPRM_Template_Canvas::maybe_canvas(), which checked the capability and nonce.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/admin
 *
 * @var array        $rendered       { html, css } or WP_Error.
 * @var string|false $content_width  The theme's content width.
 * @var bool         $is_block_theme Whether the theme is a block theme.
 * @var string       $place          Kind of place shown.
 * @var array|false  $demo_data      The demo recipe's data for the card's scripts.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

// phpcs:disable WordPress.WP.GlobalVariablesOverride.Prohibited -- Template variables, not globals.
$wprm_canvas_html = is_wp_error( $rendered ) ? '<p class="wprm-template-canvas-error">' . esc_html( $rendered->get_error_message() ) . '</p>' : $rendered['html'];
$wprm_canvas_css = is_wp_error( $rendered ) ? '' : $rendered['css'];
?><!DOCTYPE html>
<html <?php language_attributes(); ?>>
<head>
	<meta charset="<?php bloginfo( 'charset' ); ?>">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<meta name="robots" content="noindex, nofollow">
	<title><?php esc_html_e( 'Template Editor canvas', 'wp-recipe-maker' ); ?></title>
	<?php // Before any other script: what the card does on a click is never saved and never leaves the editor (round 8). ?>
	<script id="wprm-template-canvas-guard"><?php echo file_get_contents( WPRM_DIR . 'templates/admin/template-editor-canvas-guard.js' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped, WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- The plugin's own script file. ?></script>
	<?php wp_head(); ?>
	<style id="wprm-template-canvas-frame">
		html, body { margin: 0; }
		<?php // The column is the post's content column: as wide as the theme makes it, without padding of its own beside the card. ?>
		.wprm-template-canvas-column { box-sizing: border-box; margin: 0 auto; padding: 24px 0; <?php echo $content_width ? 'max-width: ' . esc_attr( $content_width ) . ';' : ''; ?> }
	</style>
	<?php // The template's CSS, as the head of a post would have it. Replaced by the editor while editing. ?>
	<style id="wprm-template-canvas-css"><?php echo $wprm_canvas_css; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Template CSS, output as on the front end. ?></style>
</head>
<?php
// The colours the theme itself offers (its theme.json palette and the site's own colours), not
// WordPress's default palette: the editor's colour picker lists only these as the theme's.
$wprm_canvas_palette = array();
if ( function_exists( 'wp_get_global_settings' ) ) {
	$wprm_palette_origins = wp_get_global_settings( array( 'color', 'palette' ) );
	foreach ( array( 'theme', 'custom' ) as $wprm_palette_origin ) {
		if ( isset( $wprm_palette_origins[ $wprm_palette_origin ] ) && is_array( $wprm_palette_origins[ $wprm_palette_origin ] ) ) {
			foreach ( $wprm_palette_origins[ $wprm_palette_origin ] as $wprm_palette_color ) {
				if ( isset( $wprm_palette_color['slug'] ) ) {
					$wprm_canvas_palette[] = _wp_to_kebab_case( $wprm_palette_color['slug'] );
				}
			}
		}
	}
}
?>
<body <?php body_class( 'wprm-template-canvas' ); ?> data-wprm-place="<?php echo esc_attr( $place ); ?>" data-wprm-palette="<?php echo esc_attr( implode( ' ', $wprm_canvas_palette ) ); ?>">
<?php if ( $is_block_theme ) : ?>
	<div class="wp-site-blocks">
		<main class="wp-block-group has-global-padding is-layout-constrained">
			<div class="entry-content wp-block-post-content has-global-padding is-layout-constrained">
				<div class="wprm-template-canvas-column" id="wprm-template-canvas-content"><?php echo $wprm_canvas_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Rendered template, output as on the front end. ?></div>
			</div>
		</main>
	</div>
<?php else : ?>
	<div id="page" class="site">
		<main id="main" class="site-main">
			<article class="post type-post status-publish hentry">
				<div class="entry-content">
					<div class="wprm-template-canvas-column" id="wprm-template-canvas-content"><?php echo $wprm_canvas_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Rendered template, output as on the front end. ?></div>
				</div>
			</article>
		</main>
	</div>
<?php endif; ?>
<?php if ( $demo_data ) : ?>
<script id="wprm-template-canvas-demo">window.wprm_recipes = Object.assign( window.wprm_recipes || {}, <?php echo wp_json_encode( array( 'recipe-demo' => $demo_data ) ); ?> );</script>
<?php endif; ?>
<?php wp_footer(); ?>
</body>
</html>
