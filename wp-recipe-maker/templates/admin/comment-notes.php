<?php
/**
 * Private notes for one editable comment, requested from the comments list.
 *
 * @since 20.0.0
 * @package WP_Recipe_Maker
 */

?>
<div class="wprm-comment-notes-header">
	<strong><?php esc_html_e( 'Private notes', 'wp-recipe-maker' ); ?></strong>
	<button type="button" class="button-link wprm-comment-notes-close" aria-label="<?php esc_attr_e( 'Close private notes', 'wp-recipe-maker' ); ?>">
		<span class="dashicons dashicons-no-alt" aria-hidden="true"></span>
	</button>
</div>
<?php if ( $notes ) : ?>
	<ul>
		<?php foreach ( array_reverse( $notes ) as $note ) :
			$author = get_userdata( $note['user'] );
			?>
			<li>
				<div class="wprm-comment-note-byline">
					<?php echo esc_html( $author ? $author->display_name : __( 'Unknown', 'wp-recipe-maker' ) ); ?>
					&middot; <?php echo esc_html( mysql2date( get_option( 'date_format' ) . ' ' . get_option( 'time_format' ), $note['datetime'] ) ); ?>
				</div>
				<div class="wprm-comment-note-text"><?php echo esc_html( $note['text'] ); ?></div>
			</li>
		<?php endforeach; ?>
	</ul>
<?php endif; ?>
<textarea rows="2" aria-label="<?php esc_attr_e( 'New private note', 'wp-recipe-maker' ); ?>" placeholder="<?php esc_attr_e( 'Write a private note…', 'wp-recipe-maker' ); ?>"></textarea>
<button type="button" class="button button-primary wprm-comment-note-save" disabled><?php esc_html_e( 'Add note', 'wp-recipe-maker' ); ?></button>
