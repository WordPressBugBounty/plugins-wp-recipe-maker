<?php
/**
 * Quick actions in the WordPress comments list.
 *
 * @since 20.0.0
 * @package WP_Recipe_Maker
 */

$flag_label = __( 'Flag for follow-up', 'wp-recipe-maker' );
$notes_label = __( 'Private notes', 'wp-recipe-maker' );
?>
<div class="wprm-comment-actions hide-if-no-js" data-comment-id="<?php echo esc_attr( $comment_id ); ?>">
	<button type="button" class="wprm-comment-flag" aria-pressed="<?php echo $flagged ? 'true' : 'false'; ?>" aria-label="<?php echo esc_attr( $flag_label ); ?>" data-unflag="<?php esc_attr_e( 'Remove flag', 'wp-recipe-maker' ); ?>">
		<span class="dashicons dashicons-flag" aria-hidden="true"></span>
	</button>
	<button type="button" class="wprm-comment-notes-toggle" aria-expanded="false" data-wprm-tooltip="<?php echo esc_attr( $notes_label ); ?>">
		<span class="dashicons dashicons-welcome-write-blog" aria-hidden="true"></span>
		<?php esc_html_e( 'Notes', 'wp-recipe-maker' ); ?>
		<span class="wprm-comment-note-count"><?php echo $notes ? esc_html( count( $notes ) ) : ''; ?></span>
	</button>
</div>
