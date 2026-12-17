<?php
/**
 * Settings shown before running a tool. Only settings supported by this edition can be edited.
 *
 * @package WP_Recipe_Maker
 */

$editable = array();
$by_code = array();
if ( isset( $scan_settings ) && WPRM_Settings_Page::can_open() ) {
	$by_code = WPRM_Settings_Page::get_set_by_code();
	$allowed = WPRM_Settings_Save::split_allowed( $scan_settings );
	$editable = array_diff_key( $allowed['allowed'], $by_code );
}
?>
<div class="wprm-tools-settings"
	<?php if ( isset( $scan_settings ) ) : ?>
		data-scan-settings="<?php echo esc_attr( wp_json_encode( $scan_settings ) ); ?>"
	<?php endif; ?>
	<?php if ( $editable ) : ?>
		data-save-url="<?php echo esc_url( get_rest_url( null, 'wp-recipe-maker/v1/settings-page/save' ) ); ?>"
		data-save-label="<?php echo esc_attr( $save_label ); ?>"
	<?php endif; ?>
>
	<?php if ( isset( $tool_options ) ) : ?>
		<?php $tool_options( $editable, $by_code ); ?>
	<?php else : ?>
		<dl>
			<?php foreach ( $tool_settings as $setting_id => list( $name, $value ) ) : ?>
				<?php
				$setting_url = WPRM_Settings_Page::get_user_url( $setting_id );
				$can_edit = is_bool( $value ) && isset( $editable[ $setting_id ] );
				?>
				<dt>
					<?php if ( $can_edit ) : ?>
						<label for="wprm-tool-<?php echo esc_attr( $setting_id ); ?>"><?php echo esc_html( $name ); ?></label>
					<?php elseif ( $setting_url ) : ?>
						<a href="<?php echo esc_url( $setting_url ); ?>"><?php echo esc_html( $name ); ?></a>
					<?php else : ?>
						<?php echo esc_html( $name ); ?>
					<?php endif; ?>
				</dt>
				<dd>
					<?php if ( $can_edit ) : ?>
						<input type="checkbox" id="wprm-tool-<?php echo esc_attr( $setting_id ); ?>" data-setting="<?php echo esc_attr( $setting_id ); ?>" aria-describedby="wprm-tools-effect" <?php checked( $value ); ?> />
					<?php elseif ( is_bool( $value ) ) : ?>
						<?php echo esc_html( $value ? __( 'On', 'wp-recipe-maker' ) : __( 'Off', 'wp-recipe-maker' ) ); ?>
						<?php if ( isset( $by_code[ $setting_id ] ) ) { esc_html_e( 'Set by code', 'wp-recipe-maker' ); } ?>
					<?php else : ?>
						<?php echo esc_html( $value ); ?>
					<?php endif; ?>
				</dd>
			<?php endforeach; ?>
		</dl>
		<p id="wprm-tools-effect" aria-live="polite"
			<?php if ( isset( $rating_effects ) ) : ?>
				data-rating-effects="<?php echo esc_attr( wp_json_encode( $rating_effects ) ); ?>"
			<?php endif; ?>
		><?php echo esc_html( $settings_effect ); ?></p>
	<?php endif; ?>
	<?php if ( $editable ) : ?>
		<p class="wprm-tools-save-error" role="alert" hidden>
			<?php esc_html_e( 'The scan did not start because the settings could not be confirmed.', 'wp-recipe-maker' ); ?>
			<a href="<?php echo esc_url( admin_url( 'admin.php?page=' . $scan_page ) ); ?>"><?php esc_html_e( 'Reload to check the settings and try again.', 'wp-recipe-maker' ); ?></a>
		</p>
	<?php endif; ?>
</div>
