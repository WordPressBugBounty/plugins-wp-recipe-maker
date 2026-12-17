<?php
/**
 * Loads plugin classes that have no side effects when PHP first needs them.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes
 */

/**
 * Loads plugin classes that have no side effects when PHP first needs them.
 *
 * Only files that define classes and do nothing else when included belong in this map: no ::init() call, hook or
 * other code outside the class body. Classes that register hooks stay in the require_once list of the main plugin
 * class. tests/checks/php-classmap-autoloader.php checks every entry.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Autoloader {

	/**
	 * Class name => file, relative to the plugin directory.
	 *
	 * @since    20.0.0
	 * @access   private
	 * @var      array $classmap Class name => file.
	 */
	private static $classmap = array(
		'WPRM_Settings_Lock' => 'includes/public/settings/class-wprm-settings-lock.php',
		'WPRM_Settings_Editions' => 'includes/public/settings/class-wprm-settings-editions.php',
		'WPRM_Settings_Secrets' => 'includes/public/settings/class-wprm-settings-secrets.php',
		'WPRM_Settings_Save' => 'includes/public/settings/class-wprm-settings-save.php',
		'WPRM_Settings_Proof' => 'includes/public/settings/class-wprm-settings-proof.php',
		'WPRM_Ability_Recipe_Query' => 'includes/public/abilities/class-wprm-ability-recipe-query.php',
		'WPRM_Ability_Recipe_Projection' => 'includes/public/abilities/class-wprm-ability-recipe-projection.php',
		'WPRM_Ability_Recipe_Input' => 'includes/public/abilities/class-wprm-ability-recipe-input.php',
		'WPRM_Ability_Recipe_Rows' => 'includes/public/abilities/class-wprm-ability-recipe-rows.php',
		'WPRM_Abilities_Recipes' => 'includes/public/abilities/class-wprm-abilities-recipes.php',
		'WPRM_Abilities_Taxonomies' => 'includes/public/abilities/class-wprm-abilities-taxonomies.php',
		'WPRM_App_Token_Store' => 'includes/public/api/class-wprm-app-token-store.php',
		'WPRM_Modal_Preferences' => 'includes/public/class-wprm-modal-preferences.php',
		'WPRM_Modal_Checks' => 'includes/public/class-wprm-modal-checks.php',
		'WPRM_Recipe_Usage' => 'includes/public/class-wprm-recipe-usage.php',
		'WPRM_Url_Metadata' => 'includes/public/url-metadata/class-wprm-url-metadata.php',
		'WPRM_Url_Metadata_PHP' => 'includes/public/url-metadata/class-wprm-url-metadata-php.php',
		'WPRM_Url_Metadata_Microlink' => 'includes/public/url-metadata/class-wprm-url-metadata-microlink.php',
		'WPRM_Access' => 'includes/public/class-wprm-access.php',
		'WPRM_JS_Runtime' => 'includes/public/class-wprm-js-runtime.php',
		'WPRM_Cache' => 'includes/public/class-wprm-cache.php',
		'WPRM_Context' => 'includes/public/class-wprm-context.php',
		'WPRM_Db_Charset' => 'includes/public/class-wprm-db-charset.php',
		'WPRM_Email_Collection_Rate_Limit' => 'includes/public/class-wprm-email-collection-rate-limit.php',
		'WPRM_Email_Collection_Recipe_Email' => 'includes/public/class-wprm-email-collection-recipe-email.php',
		'WPRM_Icon' => 'includes/public/class-wprm-icon.php',
		'WPRM_Idea_Manager' => 'includes/public/class-wprm-idea-manager.php',
		'WPRM_Idea_Saver' => 'includes/public/class-wprm-idea-saver.php',
		'WPRM_Idea' => 'includes/public/class-wprm-idea.php',
		'WPRM_List_Shell' => 'includes/public/class-wprm-list-shell.php',
		'WPRM_List' => 'includes/public/class-wprm-list.php',
		'WPRM_Lock' => 'includes/public/class-wprm-lock.php',
		'WPRM_Meta_Storage' => 'includes/public/class-wprm-meta-storage.php',
		'WPRM_Manage_Counts' => 'includes/public/class-wprm-manage-counts.php',
		'WPRM_Manage_Date_Filter' => 'includes/public/class-wprm-manage-date-filter.php',
		'WPRM_Manage_Instructions' => 'includes/public/class-wprm-manage-instructions.php',
		'WPRM_Manage_Recipe_Search' => 'includes/public/class-wprm-manage-recipe-search.php',
		'WPRM_Manage_Seen' => 'includes/public/class-wprm-manage-seen.php',
		'WPRM_Nutrition' => 'includes/public/class-wprm-nutrition.php',
		'WPRM_Placeholder' => 'includes/public/class-wprm-placeholder.php',
		'WPRM_Roundup_Preview' => 'includes/public/class-wprm-roundup-preview.php',
		'WPRM_Proxy' => 'includes/public/class-wprm-proxy.php',
		'WPRM_Rating' => 'includes/public/class-wprm-rating.php',
		'WPRM_Recipe_Parser' => 'includes/public/class-wprm-recipe-parser.php',
		'WPRM_Recipe_Sanitizer' => 'includes/public/class-wprm-recipe-sanitizer.php',
		'WPRM_Recipe_Shell' => 'includes/public/class-wprm-recipe-shell.php',
		'WPRM_Recipe' => 'includes/public/class-wprm-recipe.php',
		'WPRM_Term_Plural_Updater' => 'includes/public/class-wprm-term-plural-updater.php',
		'WPRM_Template_Store' => 'includes/public/class-wprm-template-store.php',
		'WPRM_Template_Package' => 'includes/public/class-wprm-template-package.php',
		'WPRM_Template_Shortcode' => 'includes/public/class-wprm-template-shortcode.php',
		'WPRM_Tooltip' => 'includes/public/class-wprm-tooltip.php',
		'WPRM_Tip' => 'includes/public/class-wprm-tip.php',
		'WPRM_Template_Helper' => 'includes/public/deprecated/class-wprm-template-helper.php',
		'WPRM_Import' => 'includes/admin/import/class-wprm-import.php',
		'WPRM_Feedback' => 'includes/admin/class-wprm-feedback.php',
		'WPRM_Health_Check' => 'includes/admin/class-wprm-health-check.php',
		'WPRM_Import_Helper' => 'includes/admin/class-wprm-import-helper.php',
	);

	/**
	 * Register the autoloader.
	 *
	 * @since    20.0.0
	 */
	public static function register() {
		spl_autoload_register( array( __CLASS__, 'load' ) );
	}

	/**
	 * Load the file of a class in the map.
	 *
	 * PHP class names are case-insensitive, so the lookup is too: class_exists( 'wprm_recipe' ) must load the
	 * same file as class_exists( 'WPRM_Recipe' ), even when it is the first reference to that class.
	 *
	 * @since    20.0.0
	 * @param    string $class Class name, in any case.
	 */
	public static function load( $class ) {
		static $lookup = null;
		if ( null === $lookup ) {
			$lookup = array_change_key_case( self::$classmap, CASE_LOWER );
		}

		$key = strtolower( $class );
		if ( isset( $lookup[ $key ] ) ) {
			require_once WPRM_DIR . $lookup[ $key ];
		}
	}
}
