<?php
/**
 * Template for an AI Assistant tool sub-page.
 *
 * @link       https://bootstrapped.ventures
 * @since      10.5.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/admin/menu
 */

$back_url = admin_url( 'admin.php?page=wprm_ai_assistant' );
$tools = WPRM_AI_Assistant::get_tools();
?>

<div class="wrap wprm-ai-assistant-page">
	<div class="wprm-ai-back">
		<a href="<?php echo esc_url( $back_url ); ?>" class="wprm-ai-assistant-back-link">&larr; <?php esc_html_e( 'Back to AI Assistant', 'wp-recipe-maker' ); ?></a>
		<span class="wprm-ai-beta"><?php esc_html_e( 'Beta', 'wp-recipe-maker' ); ?></span>
	</div>
	<?php if ( ! empty( $tools[ $tool ]['button']['locked'] ) ) : ?>
		<h1><?php echo esc_html( $tools[ $tool ]['name'] ); ?></h1>
		<p><?php esc_html_e( 'AI tools require the Elite Bundle during the beta.', 'wp-recipe-maker' ); ?> <a href="<?php echo esc_url( $tools[ $tool ]['button']['url'] ); ?>" target="_blank" rel="noopener noreferrer"><?php esc_html_e( 'Learn more', 'wp-recipe-maker' ); ?></a></p>
	<?php else : ?>
		<div id="wprm-ai-assistant-tool" data-tool="<?php echo esc_attr( $tool ); ?>"></div>
	<?php endif; ?>
</div>
