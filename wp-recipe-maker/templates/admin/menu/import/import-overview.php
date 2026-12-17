<?php
/**
 * Import sources and recipes waiting for review.
 *
 * @package WP_Recipe_Maker
 */

$detected = array();
$searchable = array();
$imported_recipes = array();
foreach ( self::$importers as $importer ) {
	$uid = $importer->get_uid();
	$count = $importer->get_recipe_count();
	if ( intval( $count ) > 0 ) {
		$detected[ $uid ] = array(
			'name' => $importer->get_name(),
			'count' => $count,
			'search' => $importer->requires_search(),
			'compare' => $importer->can_describe() && WPRM_Onboarding::can_use_home(),
		);
	} elseif ( $importer->requires_search() ) {
		$searchable[ $uid ] = $importer->get_name();
	}
	$recipes = self::get_imported_recipes( $uid, true );
	if ( $recipes ) {
		$imported_recipes[ $uid ] = array( 'name' => $importer->get_name(), 'recipes' => $recipes );
	}
}
natcasesort( $searchable );
uasort( $detected, static function( $a, $b ) {
	return ( $b['compare'] <=> $a['compare'] ) ?: strnatcasecmp( $a['name'], $b['name'] );
} );
$primary_uid = key( $detected );

$importer_docs_urls = array(
	'bigoven'            => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/import-from-bigoven/',
	'cookbook'           => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/import-from-cookbook/',
	'cooked'             => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/import-from-cooked/',
	'create'             => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/import-from-create-by-mediavine/',
	'easyrecipe'         => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/import-from-easyrecipe/',
	'foodiepress'        => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/import-from-foodiepress/',
	// 'json-ld'            => '',
	'mealplannerpro'     => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/import-from-meal-planner-pro/',
	'purr'               => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/import-from-purr-recipe-plugin/',
	'recipecard'         => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/import-from-recipe-card/',
	'recipes-generator'  => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/import-from-recipes-generator/',
	'simmer'             => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/import-from-recipes-by-simmer/',
	'simplerecipepro'    => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/import-from-simple-recipe-pro/',
	'simplerecipepro-new'=> 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/import-from-simple-recipe-pro/',
	'tasty'              => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/import-from-tasty-recipes/',
	'wordpress'          => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/import-from-wordpress-com-shortcode/',
	'wpdelicious'        => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/import-from-wp-delicious/',
	'wpultimaterecipe'   => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/import-from-wp-ultimate-recipe/',
	'wpzoom'             => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/import-from-recipe-card-blocks-by-wpzoom/',
	'wpzoom_cpt'         => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/import-from-recipe-card-blocks-by-wpzoom/',
	'yummly'             => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/import-from-yummly/',
	'ziplist'            => 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/import-from-ziplist/',
);

$docs_link = static function( $url, $name ) {
	// translators: %s: import source.
	$label = sprintf( __( 'Import guide for %s', 'wp-recipe-maker' ), $name );
	?>
	<a class="wprm-import-guide" href="<?php echo esc_url( $url ); ?>" aria-label="<?php echo esc_attr( $label ); ?>" title="<?php echo esc_attr( $label ); ?>" target="_blank" rel="noopener noreferrer"><span class="dashicons dashicons-editor-help" aria-hidden="true"></span></a>
	<?php
};
?>
<div class="wrap wprm-import">
	<h1><?php esc_html_e( 'Import recipes', 'wp-recipe-maker' ); ?></h1>
	<hr class="wp-header-end">
	<?php if ( $imported_recipes ) : ?>
		<?php require WPRM_DIR . 'templates/admin/menu/import/import-review.php'; ?>
	<?php endif; ?>

	<?php if ( $detected ) : ?>
	<section class="wprm-import-panel">
		<header>
			<h2><?php esc_html_e( 'Recipes found on this site', 'wp-recipe-maker' ); ?></h2>
			<p><?php esc_html_e( 'Choose the plugin you used. More than one importer can find the same recipe.', 'wp-recipe-maker' ); ?></p>
		</header>
		<?php foreach ( $detected as $uid => $source ) : ?>
			<div class="wprm-import-row">
				<div>
					<h3><?php echo esc_html( $source['name'] ); ?>
					<?php if ( isset( $importer_docs_urls[ $uid ] ) ) {
						$docs_link( $importer_docs_urls[ $uid ], $source['name'] );
					} ?></h3>
					<p><?php
					// translators: %s: number of recipes found, possibly an estimate.
					printf( esc_html( _n( '%s recipe found', '%s recipes found', intval( $source['count'] ), 'wp-recipe-maker' ) ), esc_html( $source['count'] ) );
					?></p>
				</div>
				<div class="wprm-import-actions">
					<?php if ( $source['search'] ) : ?>
						<a href="<?php echo esc_url( add_query_arg( 'from', $uid, admin_url( 'admin.php?page=wprm_import_search' ) ) ); ?>"><?php esc_html_e( 'Search again', 'wp-recipe-maker' ); ?></a>
					<?php endif; ?>
					<?php if ( $source['compare'] ) : ?>
						<a class="button<?php echo $uid === $primary_uid ? ' button-primary' : ''; ?>" href="<?php echo esc_url( admin_url( 'admin.php?page=wprecipemaker#/import/' . $uid ) ); ?>"><?php esc_html_e( 'Compare one recipe', 'wp-recipe-maker' ); ?></a>
					<?php endif; ?>
					<a class="button<?php echo ! $source['compare'] && $uid === $primary_uid ? ' button-primary' : ''; ?>" href="<?php echo esc_url( add_query_arg( array( 'from' => $uid, 'p' => 0 ), admin_url( 'admin.php?page=wprm_import' ) ) ); ?>"><?php esc_html_e( 'Select recipes', 'wp-recipe-maker' ); ?></a>
				</div>
			</div>
		<?php endforeach; ?>
		<?php require WPRM_DIR . 'templates/admin/menu/import/import-warning.php'; ?>
	</section>
	<?php endif; ?>

	<div class="wprm-import-columns">
		<?php if ( $searchable ) : ?>
		<section class="wprm-import-panel">
			<header>
				<h2><?php esc_html_e( 'Search posts and pages', 'wp-recipe-maker' ); ?></h2>
				<p><?php esc_html_e( 'Some plugins store recipes in post content. Search for the format you used, then review the matches before importing.', 'wp-recipe-maker' ); ?></p>
			</header>
			<?php foreach ( $searchable as $uid => $name ) : ?>
				<div class="wprm-import-row">
					<div><?php echo esc_html( $name ); ?>
						<?php if ( isset( $importer_docs_urls[ $uid ] ) ) {
							$docs_link( $importer_docs_urls[ $uid ], $name );
						} ?>
					</div>
					<a class="button" href="<?php echo esc_url( add_query_arg( 'from', $uid, admin_url( 'admin.php?page=wprm_import_search' ) ) ); ?>">
						<?php esc_html_e( 'Search', 'wp-recipe-maker' ); ?> <span class="screen-reader-text"><?php echo esc_html( $name ); ?></span>
					</a>
				</div>
			<?php endforeach; ?>
		</section>
		<?php endif; ?>
		<div>
			<section class="wprm-import-panel">
				<header><h2><?php esc_html_e( 'Import from a file', 'wp-recipe-maker' ); ?></h2></header>
				<?php if ( WPRM_Addons::is_active( 'premium' ) ) :
					$files = array(
						'json' => array( __( 'Import recipes from JSON', 'wp-recipe-maker' ), __( 'Create, update or skip recipes by ID or slug.', 'wp-recipe-maker' ), __( 'Import from JSON', 'wp-recipe-maker' ), 'import-recipes-from-json' ),
						'csv' => array( __( 'Import recipes from CSV', 'wp-recipe-maker' ), __( 'Match spreadsheet columns to recipe fields.', 'wp-recipe-maker' ), __( 'Import from CSV', 'wp-recipe-maker' ), 'import-recipes-from-csv' ),
						'paprika' => array( __( 'Paprika', 'wp-recipe-maker' ), __( 'Use an export from Paprika Recipe Manager.', 'wp-recipe-maker' ), __( 'Import from Paprika', 'wp-recipe-maker' ), 'import-recipes-from-the-paprika-recipe-manager-app' ),
						'taxonomies' => array( __( 'Taxonomy terms', 'wp-recipe-maker' ), __( 'Import terms from a WP Recipe Maker JSON file.', 'wp-recipe-maker' ), __( 'Import terms', 'wp-recipe-maker' ), 'json-import-and-export-for-taxonomy-terms' ),
					);
					foreach ( $files as $key => list( $title, $description, $action, $guide ) ) : ?>
						<div class="wprm-import-row">
							<div>
								<h3><?php echo esc_html( $title ); ?> <?php $docs_link( 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/' . $guide . '/', $title ); ?></h3>
								<p><?php echo esc_html( $description ); ?></p>
							</div>
							<a class="button" href="<?php echo esc_url( admin_url( 'admin.php?page=wprm_import_' . $key ) ); ?>"><?php echo esc_html( $action ); ?></a>
						</div>
					<?php endforeach; ?>
				<?php else : ?>
					<div class="wprm-import-row">
						<div>
							<h3><?php esc_html_e( 'CSV, JSON & Paprika import', 'wp-recipe-maker' ); ?> <?php $docs_link( 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/import-recipes-from-json/', 'JSON' ); ?></h3>
							<p><?php esc_html_e( 'Import recipes from CSV files, JSON files, taxonomy terms from JSON, or recipes from Paprika.', 'wp-recipe-maker' ); ?></p>
						</div>
						<a class="button" href="https://bootstrapped.ventures/wp-recipe-maker/get-the-plugin/" target="_blank" rel="noopener noreferrer"><?php esc_html_e( 'Get WP Recipe Maker Premium', 'wp-recipe-maker' ); ?></a>
					</div>
				<?php endif; ?>
			</section>
			<?php if ( WPRM_AI_Assistant::is_enabled() && current_user_can( WPRM_Settings::get( 'features_ai_assistant_access' ) ) ) :
				$ai_url = defined( 'WPRMP_BUNDLE' ) && 'Elite' === WPRMP_BUNDLE ? 'admin.php?page=wprm_ai_assistant&tool=import_with_ai' : 'admin.php?page=wprm_ai_assistant';
				?>
				<section class="wprm-import-panel wprm-import-row">
					<div>
						<h2><?php esc_html_e( 'Import from text', 'wp-recipe-maker' ); ?> <?php $docs_link( 'https://help.bootstrapped.ventures/import-text-with-ai/', __( 'AI Assistant', 'wp-recipe-maker' ) ); ?></h2>
						<p><?php esc_html_e( 'Turn recipe text into a recipe with AI.', 'wp-recipe-maker' ); ?></p>
					</div>
					<a class="button" href="<?php echo esc_url( admin_url( $ai_url ) ); ?>"><?php esc_html_e( 'Open AI Assistant', 'wp-recipe-maker' ); ?></a>
				</section>
			<?php endif; ?>
		</div>
	</div>
</div>
