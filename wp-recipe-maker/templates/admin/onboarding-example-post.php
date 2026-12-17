<?php
/**
 * The example recipe post of the onboarding, drawn in the active theme's styles. Output by
 * WPRM_Onboarding_Example::maybe_page(), which checked the person and the nonce.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/admin
 *
 * @var string       $card           Rendered recipe card.
 * @var string       $snippet        Rendered top-of-post buttons, or ''.
 * @var string       $css            Template CSS.
 * @var string       $post_title     Title of the example post.
 * @var string|false $content_width  The theme's content width.
 * @var bool         $is_block_theme Whether the theme is a block theme.
 * @var string       $recipe_id      Id of the example recipe ('demo').
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

// A few of the site's pages, as the menu of the drawing.
$wprm_example_pages = get_pages( array(
	'number' => 3,
	'sort_column' => 'menu_order,post_title',
	'post_status' => 'publish',
) );
?><!DOCTYPE html>
<html <?php language_attributes(); ?>>
<head>
	<meta charset="<?php bloginfo( 'charset' ); ?>">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<meta name="robots" content="noindex, nofollow">
	<title><?php echo esc_html( $post_title ); ?></title>
	<script id="wprm-onboarding-example-guard">
	/* The example writes nothing on the site: requests that could (anything but GET and HEAD) and
	   forms are refused before WP Recipe Maker's own scripts load. Reader features that write are
	   also turned off on the server (WPRM_Onboarding_Example::reader_features_off()). */
	( function() {
		var reading = function( method ) { method = ( method || 'GET' ).toUpperCase(); return 'GET' === method || 'HEAD' === method; };
		var refusal = JSON.stringify( { code: 'wprm_example', message: 'Not available in the example.', data: { status: 403 } } );
		if ( window.fetch ) {
			var fetch = window.fetch;
			window.fetch = function( input, init ) {
				var method = init && init.method ? init.method : ( input && input.method ? input.method : 'GET' );
				if ( ! reading( method ) ) {
					return Promise.resolve( new Response( refusal, { status: 403, headers: { 'Content-Type': 'application/json' } } ) );
				}
				return fetch.apply( this, arguments );
			};
		}
		var open = XMLHttpRequest.prototype.open;
		XMLHttpRequest.prototype.open = function( method ) {
			var args = Array.prototype.slice.call( arguments );
			if ( ! reading( method ) ) {
				args[0] = 'GET';
				args[1] = 'data:application/json,' + encodeURIComponent( refusal );
			}
			return open.apply( this, args );
		};
		if ( navigator.sendBeacon ) {
			navigator.sendBeacon = function() { return true; };
		}
		document.addEventListener( 'submit', function( event ) { event.preventDefault(); }, true );
		HTMLFormElement.prototype.submit = function() {};
	} )();
	</script>
	<?php wp_head(); ?>
	<style id="wprm-onboarding-example-frame">
		html, body { margin: 0; }
		.wprm-example-column { box-sizing: border-box; margin: 0 auto; padding: 0 24px 48px; <?php echo $content_width ? 'max-width: calc(' . esc_attr( $content_width ) . ' + 48px);' : 'max-width: 760px;'; ?> }
		.wprm-example-site { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 20px 24px; border-bottom: 1px solid rgba(0,0,0,.1); }
		.wprm-example-site-name { margin: 0; font-size: 1.4em; font-weight: 700; }
		.wprm-example-site-name a, .wprm-example-menu a { color: inherit; text-decoration: none; }
		.wprm-example-menu { display: flex; gap: 20px; margin: 0; padding: 0; list-style: none; font-size: .9em; }
		.wprm-example-title { margin: 32px 0 16px; }
		.wprm-example-story { margin: 20px 0 28px; }
		.wprm-example-story span { display: block; height: 12px; margin: 10px 0; border-radius: 6px; background: currentColor; opacity: .12; }
		.wprm-example-story span:nth-child(2) { width: 70%; }
		.wprm-example-story span:nth-child(3) { width: 85%; }
	</style>
	<style id="wprm-onboarding-example-css"><?php echo $css; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Template CSS, output as on the front end. ?></style>
</head>
<body <?php body_class( 'wprm-onboarding-example single single-post' ); ?>>
<?php
ob_start();
?>
<header class="wprm-example-site">
	<p class="wprm-example-site-name wp-block-site-title"><a href="#" tabindex="-1"><?php echo esc_html( get_bloginfo( 'name' ) ); ?></a></p>
	<?php if ( $wprm_example_pages ) : ?>
	<ul class="wprm-example-menu" aria-hidden="true">
		<?php foreach ( $wprm_example_pages as $wprm_example_page ) : ?>
		<li><a href="#" tabindex="-1"><?php echo esc_html( get_the_title( $wprm_example_page ) ); ?></a></li>
		<?php endforeach; ?>
	</ul>
	<?php endif; ?>
</header>
<div class="wprm-example-column">
	<h1 class="wprm-example-title entry-title wp-block-post-title"><?php echo esc_html( $post_title ); ?></h1>
	<?php echo $snippet; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Rendered template. ?>
	<div class="wprm-example-story" aria-hidden="true"><span></span><span></span><span></span></div>
	<div id="wprm-recipe-container-<?php echo esc_attr( $recipe_id ); ?>" class="wprm-recipe-container" data-recipe-id="<?php echo esc_attr( $recipe_id ); ?>">
		<?php echo $card; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Rendered template. ?>
	</div>
</div>
<?php
$wprm_example_content = ob_get_clean();
?>
<?php if ( $is_block_theme ) : ?>
	<div class="wp-site-blocks">
		<main class="wp-block-group">
			<div class="entry-content wp-block-post-content"><?php echo $wprm_example_content; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built above. ?></div>
		</main>
	</div>
<?php else : ?>
	<div id="page" class="site">
		<main id="main" class="site-main">
			<article class="post type-post status-publish hentry">
				<div class="entry-content"><?php echo $wprm_example_content; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built above. ?></div>
			</article>
		</main>
	</div>
<?php endif; ?>
<?php wp_footer(); ?>
</body>
</html>
