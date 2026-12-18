<?php
/**
 * Template for refresh video metadata page.
 *
 * @link       https://bootstrapped.ventures
 * @since      6.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/admin/menu/tools
 */

$tool_title = __( 'Refresh video metadata', 'wp-recipe-maker' );
$tool_description = __( 'Progress tracks scheduling. Background refreshes can continue after you leave this page.', 'wp-recipe-maker' );
$total = count( $posts );
// translators: %d: number of items in this run.
$scope = sprintf( _n( '%d recipe', '%d recipes', $total, 'wp-recipe-maker' ), $total );
$start_label = __( 'Schedule refresh', 'wp-recipe-maker' );
$accepted = WPRM_YouTube::service();
$personal_key = (bool) trim( (string) WPRM_Settings::get( 'metadata_youtube_api_key' ) );
$tool_settings = array(
	'metadata_youtube_service' => array(
		__( 'YouTube Terms of Service', 'wp-recipe-maker' ),
		$accepted ? __( 'Accepted', 'wp-recipe-maker' ) : __( 'Not accepted', 'wp-recipe-maker' ),
	),
	'metadata_youtube_api_key' => array(
		__( 'YouTube Data API key', 'wp-recipe-maker' ),
		'proxy' === $accepted ? __( 'Bootstrapped Ventures video service', 'wp-recipe-maker' ) : ( $personal_key ? __( 'Personal key configured', 'wp-recipe-maker' ) : __( 'No personal key configured', 'wp-recipe-maker' ) ),
	),
);
$settings_effect = $accepted
	? __( 'WP Recipe Maker will use the YouTube Data API to look up video details, including the upload date.', 'wp-recipe-maker' )
	: __( 'YouTube API lookups are off. Without an upload date, WP Recipe Maker cannot save YouTube video metadata. Other video providers are unaffected.', 'wp-recipe-maker' );
$video = true;
$result = __( 'Scheduling finished. Check refresh status below to see which videos have updated.', 'wp-recipe-maker' );
include __DIR__ . '/task.php';

?>
<div class="wrap wprm-tools wprm-tools-video">
	<section>
		<h2><?php esc_html_e( 'Saved video metadata', 'wp-recipe-maker' ); ?></h2>
		<div class="wprm-tools-body">
			<p id="wprm-video-tool-message" role="status" aria-live="polite"></p>
			<p><button type="button" class="button button-compact" id="wprm-video-check-status" disabled><?php esc_html_e( 'Check refresh status', 'wp-recipe-maker' ); ?></button></p>
			<?php if ( current_user_can( 'manage_options' ) ) : ?>
				<form id="wprm-video-refresh-now">
					<div class="wprm-video-refresh-controls">
						<label for="wprm-video-recipe-id"><?php esc_html_e( 'Recipe ID', 'wp-recipe-maker' ); ?>
							<input id="wprm-video-recipe-id" type="number" min="1" step="1" required>
						</label>
						<button class="button button-compact" type="submit" disabled><?php esc_html_e( 'Refresh this recipe now', 'wp-recipe-maker' ); ?></button>
					</div>
					<p class="description"><?php esc_html_e( 'Runs one refresh here and verifies saved metadata. This can take a while. An active refresh will not be interrupted.', 'wp-recipe-maker' ); ?></p>
				</form>
			<?php endif; ?>
		</div>
	</section>
	<div id="wprm-tools-report"></div>
</div>
