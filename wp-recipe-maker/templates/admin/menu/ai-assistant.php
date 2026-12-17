<?php
/**
 * Template for the AI Assistant page.
 *
 * @link       https://bootstrapped.ventures
 * @since      10.4.1
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/admin/menu
 */

$documentation_url = 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/ai-assistant/';
$icons = array(
	'import_with_ai' => 'upload',
	'generate_ideas' => 'lightbulb',
	'nutrition_review' => 'carrot',
	'unit_conversion_review' => 'leftright',
	'suggest_tags' => 'tag',
	'template_editor' => 'layout',
);
$groups = array(
	array( __( 'Create content', 'wp-recipe-maker' ), array( 'import_with_ai', 'generate_ideas' ) ),
	array( __( 'Review recipes', 'wp-recipe-maker' ), array( 'nutrition_review', 'unit_conversion_review' ) ),
	array( __( 'In the editors', 'wp-recipe-maker' ), array( 'suggest_tags', 'template_editor' ) ),
	array( __( 'More tools', 'wp-recipe-maker' ), array_diff( array_keys( $tools ), array_keys( $icons ) ) ),
);
?>

<div class="wrap wprm-ai-assistant-page">
	<div class="wprm-ai-heading">
		<h1><?php esc_html_e( 'AI Assistant', 'wp-recipe-maker' ); ?></h1>
		<span class="wprm-ai-beta"><?php esc_html_e( 'Beta', 'wp-recipe-maker' ); ?></span>
		<a class="wprm-icon-link" href="<?php echo esc_url( $documentation_url ); ?>" target="_blank" rel="noopener noreferrer"><?php esc_html_e( 'Documentation', 'wp-recipe-maker' ); ?> <span class="dashicons dashicons-external" aria-hidden="true"></span></a>
	</div>
	<p><?php esc_html_e( 'Choose a tool, review its suggestions and decide what to save. Only send content you’re comfortable sharing with AI services.', 'wp-recipe-maker' ); ?></p>
	<?php foreach ( $groups as list( $title, $keys ) ) : ?>
		<?php $keys = array_intersect( $keys, array_keys( $tools ) ); ?>
		<?php if ( $keys ) : ?>
			<section class="wprm-ai-group">
				<h2><?php echo esc_html( $title ); ?></h2>
				<div class="wprm-ai-grid">
					<?php foreach ( $keys as $key ) : ?>
						<?php
						$tool = $tools[ $key ];
						$button = isset( $tool['button'] ) && is_array( $tool['button'] ) ? $tool['button'] : array();
						$locked = ! empty( $button['locked'] );
						$tooltip = $button['tooltip'] ?? '';
						?>
						<div class="wprm-ai-tool">
							<span class="dashicons dashicons-<?php echo esc_attr( $icons[ $key ] ?? 'admin-tools' ); ?>" aria-hidden="true"></span>
							<div>
								<h3><?php echo esc_html( $tool['name'] ); ?></h3>
								<p><?php echo esc_html( $tool['description'] ); ?></p>
								<div class="wprm-ai-tool-actions">
									<?php if ( is_callable( $button['callback'] ?? false ) ) : ?>
										<?php echo call_user_func( $button['callback'], $tool, $button ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
									<?php elseif ( ! empty( $button['html'] ) ) : ?>
										<?php echo $button['html']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
									<?php elseif ( ! empty( $button['label'] ) && ! empty( $button['url'] ) ) : ?>
										<a class="<?php echo esc_attr( $button['class'] ?? 'button button-compact' ); ?><?php echo $locked ? ' wprm-icon-link' : ''; ?><?php echo $tooltip ? ' wprm-ai-assistant-tippy' : ''; ?>" data-wprm-tooltip="<?php echo esc_attr( $tooltip ); ?>" href="<?php echo esc_url( $button['url'] ); ?>"<?php echo ( $button['new_tab'] ?? true ) ? ' target="_blank" rel="noopener noreferrer"' : ''; ?>>
											<?php if ( $locked ) : ?><span class="dashicons dashicons-lock" aria-hidden="true"></span><?php endif; ?>
											<?php echo $locked ? esc_html__( 'Requires Elite', 'wp-recipe-maker' ) : esc_html( $button['label'] ); ?>
											<span class="screen-reader-text"> — <?php echo esc_html( $tool['name'] ); ?></span>
										</a>
									<?php endif; ?>
									<?php if ( ! empty( $tool['documentation_url'] ) ) : ?>
										<a href="<?php echo esc_url( $tool['documentation_url'] ); ?>" target="_blank" rel="noopener noreferrer"><?php esc_html_e( 'Learn more', 'wp-recipe-maker' ); ?><span class="screen-reader-text"> — <?php echo esc_html( $tool['name'] ); ?></span></a>
									<?php endif; ?>
								</div>
							</div>
						</div>
					<?php endforeach; ?>
				</div>
			</section>
		<?php endif; ?>
	<?php endforeach; ?>
	<p class="wprm-ai-notice"><?php esc_html_e( 'Pricing for the built-in tools is still being decided. Tools may change or become unavailable during the beta.', 'wp-recipe-maker' ); ?> <a href="mailto:support@bootstrapped.ventures"><?php esc_html_e( 'Send feedback', 'wp-recipe-maker' ); ?></a></p>

	<section class="wprm-ai-group">
		<h2><?php esc_html_e( 'Use your own AI assistant', 'wp-recipe-maker' ); ?></h2>
		<div class="wprm-ai-grid">
			<div class="wprm-ai-tool">
				<span class="dashicons dashicons-admin-links" aria-hidden="true"></span>
				<div>
					<h3><?php esc_html_e( 'AI Agents & MCP', 'wp-recipe-maker' ); ?></h3>
					<p><?php esc_html_e( 'Connect an AI assistant like Claude to your recipes and ask “Which of my desserts are missing nutrition facts?” Access is read-only by default. You can also allow agents to create and edit drafts.', 'wp-recipe-maker' ); ?></p>
					<p><?php esc_html_e( 'Included in WP Recipe Maker Free. Requires WordPress 6.9 or later and the MCP Adapter plugin.', 'wp-recipe-maker' ); ?></p>
					<div class="wprm-ai-tool-actions">
						<a class="button button-compact wprm-icon-link" href="https://help.bootstrapped.ventures/docs/wp-recipe-maker/ai-agents-mcp/" target="_blank" rel="noopener noreferrer"><?php esc_html_e( 'MCP setup guide', 'wp-recipe-maker' ); ?> <span class="dashicons dashicons-external" aria-hidden="true"></span></a>
						<?php if ( current_user_can( 'manage_options' ) && function_exists( 'wp_register_ability' ) && function_exists( 'wp_register_ability_category' ) ) : ?>
							<a href="<?php echo esc_url( admin_url( 'admin.php?page=wprm_settings#permissions/abilities_exposure' ) ); ?>"><?php esc_html_e( 'Manage agent access', 'wp-recipe-maker' ); ?></a>
						<?php endif; ?>
					</div>
				</div>
			</div>
		</div>
	</section>
</div>
