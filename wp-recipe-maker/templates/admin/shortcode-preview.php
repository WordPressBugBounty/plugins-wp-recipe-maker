<?php
/**
 * Template for the recipe shortcode preview.
 *
 * @link       https://bootstrapped.ventures
 * @since      1.2.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/templates/admin
 */

// Keep the outer shortcode wrapper as the only div. TinyMCE restores it on save.
$plain = static function( $value ) {
	return strip_shortcodes( wp_strip_all_tags( $value ) );
};
$image = $recipe->image( array( 100, 100 ) );
$facts = array();
foreach ( array( 'prep_time', 'cook_time', 'total_time' ) as $key ) {
	$minutes = $recipe->$key();
	if ( $minutes ) {
		$facts[] = array( WPRM_Template_Helper::label( $key ), $minutes . 'm' );
	}
}
foreach ( $recipe->custom_times() as $time ) {
	if ( $time['time'] && $time['label'] ) {
		$facts[] = array( $time['label'], $time['time'] . 'm' );
	}
}
if ( $recipe->servings() ) {
	$facts[] = array( WPRM_Template_Helper::label( 'servings' ), $recipe->servings() . ' ' . $recipe->servings_unit_for_servings() );
}
if ( $recipe->author() ) {
	$facts[] = array( WPRM_Template_Helper::label( 'author' ), $recipe->author() );
}
?>
<span class="wprm-preview-intro">
	<?php if ( $image ) : ?>
		<span class="wprm-preview-photo"><?php echo wp_kses_post( $image ); ?></span>
	<?php endif; ?>
	<span class="wprm-preview-description">
		<span class="wprm-preview-title"><?php echo esc_html( $plain( $recipe->name() ) ); ?></span>
		<?php echo esc_html( $plain( $recipe->summary() ) ); ?>
		<span class="wprm-preview-tags">
			<?php foreach ( WPRM_Taxonomies::get_taxonomies() as $taxonomy => $options ) : ?>
				<?php
				$key = substr( $taxonomy, 5 );
				$terms = $recipe->tags( $key );
				if ( $terms ) :
					?>
					<span class="wprm-preview-tag"><?php echo esc_html( WPRM_Template_Helper::label( $key . '_tags', $options['singular_name'] ) . ': ' . implode( ', ', wp_list_pluck( $terms, 'name' ) ) ); ?></span>
				<?php endif; ?>
			<?php endforeach; ?>
		</span>
	</span>
</span>
<?php if ( $facts ) : ?>
	<span class="wprm-preview-facts">
		<?php foreach ( $facts as $fact ) : ?>
			<span class="wprm-preview-fact"><?php echo esc_html( $fact[0] ); ?> <strong><?php echo esc_html( $fact[1] ); ?></strong></span>
		<?php endforeach; ?>
	</span>
<?php endif; ?>
<?php
$equipment = $recipe->equipment();
$ingredients = $recipe->ingredients();
$instructions = $recipe->instructions();
$notes = $plain( $recipe->notes() );
$nutrition = array_filter( $recipe->nutrition() );
$serving_unit = isset( $nutrition['serving_unit'] ) ? $nutrition['serving_unit'] : '';
unset( $nutrition['serving_unit'] );
?>
<?php if ( $equipment ) : ?>
	<span class="wprm-preview-section">
		<span class="wprm-preview-heading"><?php esc_html_e( 'Equipment', 'wp-recipe-maker' ); ?></span>
		<?php echo esc_html( implode( ', ', array_map( $plain, wp_list_pluck( $equipment, 'name' ) ) ) ); ?>
	</span>
<?php endif; ?>
<?php if ( $ingredients || $instructions ) : ?>
	<span class="wprm-preview-section wprm-preview-columns">
		<?php if ( $ingredients ) : ?>
			<span class="wprm-preview-column">
				<span class="wprm-preview-heading"><?php echo esc_html( WPRM_Template_Helper::label( 'ingredients' ) ); ?></span>
				<?php foreach ( $ingredients as $group ) : ?>
					<?php if ( $group['name'] ) : ?>
						<span class="wprm-preview-group"><?php echo esc_html( $plain( $group['name'] ) ); ?></span>
					<?php endif; ?>
					<?php foreach ( $group['ingredients'] as $ingredient ) : ?>
						<span class="wprm-preview-item">
							<?php echo esc_html( $plain( $ingredient['amount'] . ' ' . $ingredient['unit'] . ' ' . $ingredient['name'] ) ); ?>
							<?php if ( $ingredient['notes'] ) : ?>
								<span class="wprm-preview-note"><?php echo esc_html( $plain( $ingredient['notes'] ) ); ?></span>
							<?php endif; ?>
						</span>
					<?php endforeach; ?>
				<?php endforeach; ?>
			</span>
		<?php endif; ?>
		<?php if ( $instructions ) : ?>
			<span class="wprm-preview-column">
				<span class="wprm-preview-heading"><?php echo esc_html( WPRM_Template_Helper::label( 'instructions' ) ); ?></span>
				<?php foreach ( $instructions as $group ) : ?>
					<?php if ( $group['name'] ) : ?>
						<span class="wprm-preview-group"><?php echo esc_html( $plain( $group['name'] ) ); ?></span>
					<?php endif; ?>
					<?php foreach ( $group['instructions'] as $index => $instruction ) : ?>
						<span class="wprm-preview-step"><strong><?php echo (int) $index + 1; ?>.</strong> <?php echo esc_html( $plain( $instruction['text'] ) ); ?></span>
					<?php endforeach; ?>
				<?php endforeach; ?>
			</span>
		<?php endif; ?>
	</span>
<?php endif; ?>
<?php if ( $notes ) : ?>
	<span class="wprm-preview-section">
		<span class="wprm-preview-heading"><?php echo esc_html( WPRM_Template_Helper::label( 'notes' ) ); ?></span>
		<?php echo esc_html( $notes ); ?>
	</span>
<?php endif; ?>
<?php if ( $nutrition ) : ?>
	<span class="wprm-preview-section">
		<span class="wprm-preview-heading"><?php esc_html_e( 'Nutrition', 'wp-recipe-maker' ); ?></span>
		<?php $fields = WPRM_Nutrition::get_fields( true ); ?>
		<?php foreach ( $nutrition as $field => $value ) : ?>
			<?php
			$label = isset( $fields[ $field ]['label'] ) ? $fields[ $field ]['label'] : str_replace( '_', ' ', $field );
			$unit = isset( $fields[ $field ]['unit'] ) ? $fields[ $field ]['unit'] : '';
			if ( 'serving_size' === $field && $serving_unit ) {
				$unit = $serving_unit;
			}
			?>
			<span class="wprm-preview-nutrient"><?php echo esc_html( $label . ' ' . $value . ' ' . $unit ); ?></span>
		<?php endforeach; ?>
	</span>
<?php endif; ?>
