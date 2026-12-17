<?php
/**
 * Compare the installed bundle with the available upgrades.
 *
 * @package WP_Recipe_Maker
 */

$free = 'free' === $current;
$action_url = $free ? 'https://bootstrapped.ventures/wp-recipe-maker/get-the-plugin/' : 'https://bootstrapped.ventures/account/license-keys/';
$demos = array(
	'adjustable-servings' => 'adjustable-servings',
	'cook-mode' => 'cook-mode-popup',
	'nutrition-label' => 'nutrition-label',
	'links' => 'ingredient-links',
	'user-ratings' => 'user-ratings',
	'kitchen-timer' => 'kitchen-timer',
	'unit-conversion' => 'unit-conversion',
	'custom-recipe-fields' => 'custom-recipe-fields',
	'collections' => 'recipe-collections',
	'saved-recipe-collection' => 'saved-recipe-collection',
	'recipe-submission' => 'recipe-submission',
	'ecommerce-products' => 'ecommerce-products',
);
$guides = array(
	'nutrition-calculation' => 'https://help.bootstrapped.ventures/article/21-nutrition-facts-calculation',
	'ai-assistant' => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/ai-assistant/',
);
?>
<div class="wrap wprm-addons">
	<h1 id="wprm-addons-top" tabindex="-1"><?php esc_html_e( 'Upgrade WP Recipe Maker', 'wp-recipe-maker' ); ?></h1>
	<hr class="wp-header-end">
	<div class="wprm-addons-intro">
		<p>
			<?php
			printf(
				/* translators: %s: Installed WP Recipe Maker plan, e.g. Premium. */
				esc_html__( 'You’re using %s.', 'wp-recipe-maker' ),
				'<strong>' . esc_html( $plans[ $current ] ) . '</strong>'
			);
			?>
			<?php if ( $free ) : ?>
				<?php esc_html_e( 'Compare what each plan adds to your recipes.', 'wp-recipe-maker' ); ?>
			<?php else : ?>
				<?php esc_html_e( 'Select “View Upgrades” next to your license to see your upgrade price.', 'wp-recipe-maker' ); ?>
			<?php endif; ?>
		</p>
		<a class="button button-primary button-compact wprm-icon-link" href="<?php echo esc_url( $action_url ); ?>" target="_blank" rel="noopener noreferrer">
			<?php echo $free ? esc_html__( 'View plans and pricing', 'wp-recipe-maker' ) : esc_html__( 'Upgrade my license', 'wp-recipe-maker' ); ?>
			<span class="dashicons dashicons-external" aria-hidden="true"></span>
		</a>
		<a class="wprm-addons-jump" href="#wprm-addons-included"><?php esc_html_e( 'Already included', 'wp-recipe-maker' ); ?></a>
	</div>
	<div class="wprm-addons-layout">
		<div class="wprm-addons-panel">
			<table aria-label="<?php esc_attr_e( 'Compare upgrades', 'wp-recipe-maker' ); ?>">
				<thead>
					<tr>
						<th scope="col"><?php esc_html_e( 'What you can add', 'wp-recipe-maker' ); ?></th>
						<?php foreach ( array_keys( $upgrades ) as $plan ) : ?>
							<th scope="col"><?php echo esc_html( $plans[ $plan ] ); ?></th>
						<?php endforeach; ?>
					</tr>
				</thead>
				<?php $previous = $current; ?>
				<?php foreach ( $upgrades as $minimum => $rows ) : ?>
					<tbody>
						<tr class="wprm-addons-group">
							<th scope="rowgroup">
								<strong><?php echo esc_html( $plans[ $minimum ] ); ?></strong>
								<?php
								/* translators: %s: Previous plan, e.g. Premium. */
								printf( esc_html__( 'Includes everything in %s', 'wp-recipe-maker' ), esc_html( $plans[ $previous ] ) );
								?>
							</th>
						</tr>
						<?php foreach ( $rows as $id => $row ) : ?>
							<tr>
								<th scope="row">
									<div class="wprm-addons-feature">
										<div>
											<strong><?php echo esc_html( $row['name'] ); ?></strong>
											<?php if ( ! empty( $row['description'] ) ) : ?>
												<p><?php echo esc_html( $row['description'] ); ?></p>
											<?php endif; ?>
										</div>
										<?php if ( isset( $demos[ $id ] ) || isset( $guides[ $id ] ) ) : ?>
											<?php $url = isset( $demos[ $id ] ) ? 'https://demo.wprecipemaker.com/' . $demos[ $id ] . '/' : $guides[ $id ]; ?>
											<a class="wprm-icon-link" href="<?php echo esc_url( $url ); ?>" target="_blank" rel="noopener noreferrer">
												<?php echo isset( $demos[ $id ] ) ? esc_html__( 'Demo', 'wp-recipe-maker' ) : esc_html__( 'Guide', 'wp-recipe-maker' ); ?>
												<span class="screen-reader-text"><?php echo esc_html( $row['name'] ); ?></span>
												<span class="dashicons dashicons-external" aria-hidden="true"></span>
											</a>
										<?php endif; ?>
									</div>
								</th>
								<?php $available = false; ?>
								<?php foreach ( array_keys( $upgrades ) as $plan ) : ?>
									<?php $available = $available || $minimum === $plan; ?>
									<td>
										<?php if ( $available ) : ?>
											<span class="dashicons dashicons-yes-alt" aria-hidden="true"></span>
											<span class="screen-reader-text"><?php esc_html_e( 'Included', 'wp-recipe-maker' ); ?></span>
										<?php else : ?>
											<span aria-hidden="true">&mdash;</span>
											<span class="screen-reader-text"><?php esc_html_e( 'Not included', 'wp-recipe-maker' ); ?></span>
										<?php endif; ?>
									</td>
								<?php endforeach; ?>
							</tr>
						<?php endforeach; ?>
					</tbody>
					<?php $previous = $minimum; ?>
				<?php endforeach; ?>
			</table>
		</div>
		<section class="wprm-addons-panel wprm-addons-included" id="wprm-addons-included" tabindex="-1">
			<h2>
				<?php
				/* translators: %s: Installed plan, e.g. Premium. */
				printf( esc_html__( 'Included with %s', 'wp-recipe-maker' ), esc_html( $plans[ $current ] ) );
				?>
			</h2>
			<ul>
				<?php foreach ( $included as $name ) : ?>
					<li><span class="dashicons dashicons-yes" aria-hidden="true"></span><?php echo esc_html( $name ); ?></li>
				<?php endforeach; ?>
			</ul>
			<a class="wprm-icon-link" href="https://demo.wprecipemaker.com/" target="_blank" rel="noopener noreferrer">
				<?php esc_html_e( 'Browse all demos', 'wp-recipe-maker' ); ?>
				<span class="dashicons dashicons-external" aria-hidden="true"></span>
			</a>
			<a class="wprm-addons-jump" href="#wprm-addons-top"><?php esc_html_e( 'Back to top', 'wp-recipe-maker' ); ?></a>
		</section>
	</div>
</div>
