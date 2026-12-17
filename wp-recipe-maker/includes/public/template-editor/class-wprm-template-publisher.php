<?php
/**
 * Publishing drafts, saved versions, undo and the template list's operations.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/template-editor
 */

/**
 * A publication writes, in one WPRM_Template_Store::atomic() operation (all or nothing):
 * - the template (or the site's own new version of a built-in or theme template);
 * - a saved version of the result (and of the state before, the first time);
 * - the changes to where templates are used (the template settings);
 * - site style changes;
 * - an entry in the publication journal, used to undo it.
 *
 * Before writing, under the same lock, it checks that nothing changed since the review: the draft
 * (generation and revision), the template the draft was opened from (durable id, revision and
 * fingerprint), and the places and site styles the review showed (expected values). Anything else
 * is a conflict, and the editor offers the ways forward: keep the draft on top of the new version
 * after looking at the review again (WPRM_Template_Drafts::rebase()), keep the other version (throw
 * the draft away), or keep the draft as a separate copy (publish with separateCopy).
 *
 * Publishing trims the whole HTML and CSS document, as the template store always did; drafts keep
 * the text exactly.
 *
 * Storage, none of it autoloaded:
 * - wprm_template_versions_<slug>: list of saved versions (id, when, who, description), newest first;
 * - wprm_template_version_<id>: content of one saved version;
 * - wprm_template_publications: the last publications (WPRM_Template_Publisher::JOURNAL_SIZE).
 * Versions and journal entries record the template's durable id (localTemplateId): a template made
 * later with the same slug never sees them. Deleting a template removes its draft, presence and
 * saved versions.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/template-editor
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Template_Publisher {

	/**
	 * Settings that may be published together with places (publish_settings()).
	 *
	 * @since 20.0.0
	 */
	const SETTINGS_WITH_PLACES = array( 'recipe_snippets_automatically_add_modern' );

	/**
	 * Publications kept for undo.
	 *
	 * @since 20.0.0
	 */
	const JOURNAL_SIZE = 20;

	/**
	 * Format version written by this editor (absent = 1).
	 *
	 * @since 20.0.0
	 */
	const FORMAT_VERSION = 2;

	/**
	 * Placeholder for "the template this publication writes" in place changes.
	 *
	 * @since 20.0.0
	 */
	const THIS_TEMPLATE = '@template';

	/**
	 * Template types a new template can have.
	 *
	 * @since 20.0.0
	 */
	const TYPES = array( 'recipe', 'snippet', 'roundup', 'favorites' );

	/**
	 * Option with the templates recent create requests made, by request id (safe retries).
	 *
	 * @since 20.0.0
	 */
	const CREATE_REQUESTS = 'wprm_template_create_requests';

	/**
	 * Saved versions kept per template.
	 *
	 * @since 20.0.0
	 * @return int Limit.
	 */
	public static function get_versions_limit() {
		return max( 1, intval( apply_filters( 'wprm_template_saved_versions_limit', 30 ) ) );
	}

	/**
	 * Saved versions of a template, newest first, without content. Only versions of the template
	 * that has the slug now.
	 *
	 * @since 20.0.0
	 * @param string $slug Template slug.
	 * @return array Versions.
	 */
	public static function get_versions( $slug ) {
		$template = WPRM_Template_Drafts::get_template( $slug );
		if ( ! $template ) {
			return array();
		}
		$versions = get_option( 'wprm_template_versions_' . WPRM_Template_Manager::slugify( $slug ), array() );
		$versions = is_array( $versions ) ? $versions : array();
		$own = array();
		foreach ( $versions as $version ) {
			if ( ! isset( $version['localTemplateId'] ) || $version['localTemplateId'] !== $template['localTemplateId'] ) {
				continue;
			}
			$user = get_userdata( $version['userId'] );
			$version['userName'] = $user ? $user->display_name : '';
			// Still what is published (nothing changed it since).
			$version['isCurrent'] = intval( $version['revision'] ) === intval( $template['revision'] ) && isset( $version['fingerprint'] ) && WPRM_Template_Drafts::fingerprint( $template ) === $version['fingerprint'];
			$own[] = $version;
		}
		return $own;
	}

	/**
	 * One saved version with its content.
	 *
	 * @since 20.0.0
	 * @param string $id Version id.
	 * @return array|false Version.
	 */
	public static function get_version( $id ) {
		if ( ! self::is_id( $id ) ) {
			return false;
		}
		$version = get_option( 'wprm_template_version_' . $id, false );
		return is_array( $version ) ? $version : false;
	}

	/**
	 * Content of a saved version of a template (name, html, css, fonts), written for the template's
	 * slug, to show on the canvas. False when the version is not one of this template.
	 *
	 * @since 20.0.0
	 * @param string $id       Version id.
	 * @param array  $template Template.
	 * @return array|false Content.
	 */
	public static function get_version_content( $id, $template ) {
		$version = self::get_version( $id );
		if ( ! $version || $template['slug'] !== $version['slug'] || ! isset( $version['localTemplateId'] ) || $version['localTemplateId'] !== $template['localTemplateId'] ) {
			return false;
		}
		$version = self::content_for_slug( $version, $template['slug'] );
		return array(
			'name' => $version['name'],
			'html' => $version['html'],
			'css' => $version['css'],
			'fonts' => $version['fonts'],
		);
	}

	/**
	 * Publications that can still be undone, newest first.
	 *
	 * @since 20.0.0
	 * @return array Publications.
	 */
	public static function get_publications() {
		$journal = get_option( 'wprm_template_publications', array() );
		return is_array( $journal ) ? $journal : array();
	}

	/**
	 * Whether a string is a version or publication id.
	 *
	 * @since 20.0.0
	 * @param mixed $id Id.
	 * @return bool Whether it is one.
	 */
	private static function is_id( $id ) {
		return is_string( $id ) && preg_match( '/^[a-f0-9-]{36}$/', $id );
	}

	/**
	 * Sanitise the description of a publication: a sentence and a list of short changes.
	 *
	 * @since 20.0.0
	 * @param mixed $description Description from the editor.
	 * @return array { summary, changes }.
	 */
	public static function sanitize_description( $description ) {
		$summary = '';
		$changes = array();
		if ( is_string( $description ) ) {
			$summary = $description;
		} elseif ( is_array( $description ) ) {
			$summary = isset( $description['summary'] ) && is_string( $description['summary'] ) ? $description['summary'] : '';
			if ( isset( $description['changes'] ) && is_array( $description['changes'] ) ) {
				foreach ( array_slice( $description['changes'], 0, 50 ) as $change ) {
					if ( is_string( $change ) && '' !== trim( $change ) ) {
						$changes[] = mb_substr( sanitize_text_field( $change ), 0, 200 );
					}
				}
			}
		}
		return array(
			'summary' => mb_substr( sanitize_text_field( $summary ), 0, 500 ),
			'changes' => $changes,
		);
	}

	/**
	 * Inside atomic(): add a saved version and drop the oldest beyond the limit.
	 *
	 * @since 20.0.0
	 * @param array  $template    Template the version belongs to (slug, localTemplateId, revision).
	 * @param array  $content     Content: name, html, css, fonts, written for $template's slug.
	 * @param array  $description { summary, changes }.
	 * @param string $kind        published, baseline, undo or restored.
	 * @return string Version id.
	 */
	private static function add_version( $template, $content, $description, $kind ) {
		$id = wp_generate_uuid4();
		$slug = $template['slug'];
		$index_name = 'wprm_template_versions_' . $slug;
		$index = WPRM_Template_Store::read_option( $index_name );
		$index = is_array( $index ) ? $index : array();
		$fonts = isset( $content['fonts'] ) && is_array( $content['fonts'] ) ? array_values( $content['fonts'] ) : array();

		WPRM_Template_Store::write_option( 'wprm_template_version_' . $id, array(
			'id' => $id,
			'slug' => $slug,
			'localTemplateId' => $template['localTemplateId'],
			// The slug the content's classes and selectors are written for.
			'contentSlug' => $slug,
			'name' => $content['name'],
			'html' => $content['html'],
			'css' => $content['css'],
			'fonts' => $fonts,
		), 'no' );

		array_unshift( $index, array(
			'id' => $id,
			'kind' => $kind,
			'createdAt' => time(),
			'userId' => get_current_user_id(),
			'description' => $description,
			'localTemplateId' => $template['localTemplateId'],
			'revision' => isset( $template['revision'] ) ? intval( $template['revision'] ) : 0,
			'fingerprint' => WPRM_Template_Drafts::fingerprint( array_merge( $content, array( 'fonts' => $fonts ) ) ),
			'name' => $content['name'],
		) );

		$limit = self::get_versions_limit();
		while ( count( $index ) > $limit ) {
			$dropped = array_pop( $index );
			WPRM_Template_Store::delete_option_row( 'wprm_template_version_' . $dropped['id'] );
		}
		WPRM_Template_Store::write_option( $index_name, $index, 'no' );
		return $id;
	}

	/**
	 * Inside atomic(): forget everything the Template Editor keeps for a template that is deleted:
	 * its draft, presence and saved versions.
	 *
	 * @since 20.0.0
	 * @param string $slug Template slug.
	 */
	public static function forget_in_operation( $slug ) {
		$slug = WPRM_Template_Manager::slugify( $slug );
		$index_name = 'wprm_template_versions_' . $slug;
		$index = WPRM_Template_Store::read_option( $index_name );
		if ( is_array( $index ) ) {
			foreach ( $index as $version ) {
				if ( isset( $version['id'] ) && self::is_id( $version['id'] ) ) {
					WPRM_Template_Store::delete_option_row( 'wprm_template_version_' . $version['id'] );
				}
			}
			WPRM_Template_Store::delete_option_row( $index_name );
		}
		WPRM_Template_Drafts::forget_in_operation( $slug );
	}

	/**
	 * Inside atomic(): the stored site style values.
	 *
	 * @since 20.0.0
	 * @return array Role => value.
	 */
	private static function read_site_styles() {
		$stored = WPRM_Template_Store::read_option( WPRM_Template_Site_Styles::OPTION );
		return is_array( $stored ) ? $stored : array();
	}

	/**
	 * Inside atomic(): check that the site styles a publication changes still have the values its
	 * review showed ('' for unset). Every changed role needs an expected value.
	 *
	 * @since 20.0.0
	 * @param array $changes  Role => new value.
	 * @param mixed $expected Role => value the review showed.
	 * @return true|WP_Error True or a conflict.
	 */
	private static function check_site_styles_expected( $changes, $expected ) {
		$expected = is_array( $expected ) ? $expected : array();
		$current = WPRM_Template_Site_Styles::sanitize( self::read_site_styles() );
		foreach ( $changes as $role => $value ) {
			if ( ! array_key_exists( $role, $expected ) ) {
				return new WP_Error( 'wprm_template_invalid', __( 'Say what each changed site style was in the review.', 'wp-recipe-maker' ), array( 'status' => 400, 'role' => $role ) );
			}
			if ( (string) $expected[ $role ] !== ( isset( $current[ $role ] ) ? $current[ $role ] : '' ) ) {
				return new WP_Error( 'wprm_template_site_styles_changed', __( 'The site styles were changed somewhere else since the review. Look at the changes again.', 'wp-recipe-maker' ), array( 'status' => 409, 'role' => $role, 'siteStyles' => (object) $current ) );
			}
		}
		return true;
	}

	/**
	 * Inside atomic(): write site style changes.
	 *
	 * @since 20.0.0
	 * @param array $changes Role => value ('' to unset), from WPRM_Template_Site_Styles::validate_changes().
	 * @return array|null { before, after } or null when nothing changed.
	 */
	private static function write_site_styles( $changes ) {
		$before = self::read_site_styles();
		$after = $before;
		foreach ( $changes as $role => $value ) {
			if ( '' === $value ) {
				unset( $after[ $role ] );
			} else {
				$after[ $role ] = $value;
			}
		}
		$after = WPRM_Template_Site_Styles::sanitize( $after );
		if ( $after === $before ) {
			return null;
		}
		WPRM_Template_Store::write_option( WPRM_Template_Site_Styles::OPTION, $after, 'yes' );
		return array(
			'before' => $before,
			'after' => $after,
		);
	}

	/**
	 * Inside atomic(): add a publication to the journal.
	 *
	 * @since 20.0.0
	 * @param array $publication Publication.
	 */
	private static function journal( $publication ) {
		$journal = WPRM_Template_Store::read_option( 'wprm_template_publications' );
		$journal = is_array( $journal ) ? $journal : array();
		array_unshift( $journal, $publication );
		WPRM_Template_Store::write_option( 'wprm_template_publications', array_slice( $journal, 0, self::JOURNAL_SIZE ), 'no' );
	}

	/**
	 * Error: the template changed since the draft was opened.
	 *
	 * @since 20.0.0
	 * @param array $template Template as it is now.
	 * @param array $draft    Draft.
	 * @return WP_Error Conflict.
	 */
	private static function base_changed( $template, $draft ) {
		return new WP_Error(
			'wprm_template_base_changed',
			__( 'This template was changed somewhere else since your draft started. Look at both versions and choose: keep your draft on top of the new version, keep the other version, or keep your draft as a separate copy.', 'wp-recipe-maker' ),
			array(
				'status' => 409,
				'template' => WPRM_Template_Drafts::describe_template( $template ),
				'base' => $draft['base'],
				'draft' => WPRM_Template_Drafts::describe_draft( $draft ),
			)
		);
	}

	/**
	 * The stored site style values, read fresh (outside the lock), for a review.
	 *
	 * @since 20.0.0
	 * @return array Role => value.
	 */
	private static function read_site_styles_fresh() {
		wp_cache_delete( WPRM_Template_Site_Styles::OPTION, 'options' );
		wp_cache_delete( 'alloptions', 'options' );
		$stored = get_option( WPRM_Template_Site_Styles::OPTION, array() );
		return WPRM_Template_Site_Styles::sanitize( is_array( $stored ) ? $stored : array() );
	}

	/**
	 * Short fingerprint of everything a review shows a publication will do: every place it reaches
	 * (followers included) with what it shows before and after, the languages that keep their own
	 * choice, and the templates and places a site style change reaches or not. Publishing sends it
	 * back and the publication recomputes it under the lock: when anything differs, the person sees
	 * the review again instead of a publication that does something else.
	 *
	 * @since 20.0.0
	 * @param array $effects       Place effects from WPRM_Template_Places::describe_changes().
	 * @param array $style_effects From WPRM_Template_Site_Styles::describe_effects().
	 * @param array $extra         Anything else the review decides on.
	 * @return string Key.
	 */
	private static function review_key( $effects, $style_effects, $extra = array() ) {
		$places = array();
		foreach ( $effects as $effect ) {
			$places[] = array( $effect['id'], $effect['before'], $effect['after'], $effect['breaksFollow'], (array) $effect['languages'] );
		}
		$styles = array();
		foreach ( $style_effects['templates'] as $template ) {
			$styles[] = array( $template['slug'], $template['roles'], $template['places'] );
		}
		foreach ( $style_effects['notAffected'] as $template ) {
			$styles[] = array( $template['slug'], $template['roles'], $template['reason'] );
		}
		return hash( 'sha256', wp_json_encode( array( $places, $styles, $extra ) ) );
	}

	/**
	 * What publishing a draft does, from given settings and site styles (the stored ones for the
	 * review, the ones under the lock for the publication).
	 *
	 * @since 20.0.0
	 * @param array       $template    Template.
	 * @param array|false $draft       Its draft.
	 * @param array       $args        { places, separateCopy }.
	 * @param array       $settings    Settings with defaults.
	 * @param array       $site_styles Stored site styles.
	 * @return array|WP_Error Review data.
	 */
	private static function compute_review( $template, $draft, $args, $settings, $site_styles ) {
		$separate = ! empty( $args['separateCopy'] );
		$own = $separate || WPRM_Template_Drafts::needs_own_version( $template );

		$defaults = array();
		if ( isset( $args['places'] ) && is_array( $args['places'] ) ) {
			$changes = $args['places'];
		} else {
			$changes = $draft && isset( $draft['places'] ) ? $draft['places'] : array();
			if ( $own && ! $separate ) {
				$defaults = WPRM_Template_Places::default_own_version_changes( $template['slug'], $settings );
				$changes = array_merge( $defaults, $changes );
			}
		}
		$validated = WPRM_Template_Places::validate_changes( $changes, $template );
		if ( is_wp_error( $validated ) ) {
			return $validated;
		}

		$expected_places = array();
		foreach ( WPRM_Template_Places::get( $settings ) as $place ) {
			if ( array_key_exists( $place['id'], $changes ) ) {
				$expected_places[ $place['id'] ] = $place['value'];
			}
		}
		$style_changes = $draft && ! empty( $draft['siteStyles'] ) ? $draft['siteStyles'] : array();
		$expected_styles = array();
		foreach ( $style_changes as $role => $value ) {
			$expected_styles[ $role ] = isset( $site_styles[ $role ] ) ? $site_styles[ $role ] : '';
		}

		$effects = WPRM_Template_Places::describe_changes( $validated, $settings );
		// Site styles: the templates that change, read with this draft's CSS, in the places as they
		// will be after the publication.
		$after = $validated;
		if ( $draft && $own ) {
			// An own version or a separate copy is a new template. The original stays as it is, in
			// the places it keeps, and follows or not as it did; the new one is read from the draft
			// and has the places this publication gives it (review 16).
			$new_name = $draft['name'];
			if ( $new_name === $template['name'] ) {
				/* translators: %s: template name. */
				$new_name = sprintf( __( '%s (my version)', 'wp-recipe-maker' ), $template['name'] );
			}
			$style_effects = WPRM_Template_Site_Styles::describe_effects(
				$style_changes,
				array(),
				WPRM_Template_Places::get( array_merge( $settings, $after ), array( self::THIS_TEMPLATE ) ),
				array(),
				array(
					array(
						'slug' => self::THIS_TEMPLATE,
						'name' => $new_name,
						'premium' => ! empty( $template['premium'] ),
						'css' => (string) $draft['css'],
						'html' => (string) $draft['html'],
					),
				)
			);
		} else {
			foreach ( $after as $setting => $value ) {
				if ( self::THIS_TEMPLATE === $value ) {
					$after[ $setting ] = $template['slug'];
				}
			}
			$style_effects = WPRM_Template_Site_Styles::describe_effects(
				$style_changes,
				$draft ? array( $template['slug'] => $draft['css'] ) : array(),
				WPRM_Template_Places::get( array_merge( $settings, $after ) ),
				$draft ? array( $template['slug'] => $draft['html'] ) : array()
			);
		}

		// The places that already show the template and get the edit without a change of their own
		// (followers included). An own version or a separate copy is a new template: its places
		// are all in the effects.
		$showing = $own ? array() : WPRM_Template_Places::get_places_showing( $template['slug'], WPRM_Template_Places::get( $settings ) );

		// Posts and saved roundup lists that name the template themselves. An edit in place reaches
		// them; an own version or a separate copy leaves them on the original. Either way the
		// review says so, and a post that starts naming the template before Publish changes the key.
		$direct = WPRM_Template_Places::get_direct_references( $template['slug'] );

		// What the review was made from: the draft's identity and revision and the template as it is
		// now. Publishing recomputes the key from the draft and template under the lock, so a draft
		// saved in another window since, or a template published since, gets a fresh review.
		$identity = array(
			$draft ? $draft['generation'] : '',
			$draft ? intval( $draft['revision'] ) : 0,
			$template['localTemplateId'],
			intval( $template['revision'] ),
			WPRM_Template_Drafts::fingerprint( $template ),
		);

		return array(
			'template' => WPRM_Template_Drafts::describe_template( $template ),
			'draft' => $draft ? WPRM_Template_Drafts::describe_draft( $draft ) : false,
			'baseChanged' => $draft ? ! WPRM_Template_Drafts::base_matches( $draft['base'], $template ) : false,
			'ownVersion' => $own,
			'places' => array(
				'changes' => (object) $changes,
				'defaults' => (object) $defaults,
				'effects' => $effects,
				'expected' => (object) $expected_places,
				'showing' => $showing,
				'direct' => $direct,
			),
			'siteStyles' => array(
				'changes' => (object) $style_changes,
				'expected' => (object) $expected_styles,
				'effects' => $style_effects,
			),
			'reviewKey' => self::review_key( $effects, $style_effects, array( $own, $separate, $showing, $identity, WPRM_Template_Places::direct_references_key( $direct ) ) ),
		);
	}

	/**
	 * What publishing a draft would do, for the review: the template as it is now, whether it
	 * changed since the draft was opened, the place changes (for a new own version: every place
	 * that shows the original, unless the editor says otherwise) with their effects (followers and
	 * the languages that keep their own choice included), the templates a site style change reaches
	 * and the ones it does not (with the reason), the values the review shows, and reviewKey, to
	 * send back with the publication.
	 *
	 * @since 20.0.0
	 * @param string $slug Template slug.
	 * @param array  $args { places: place id => value or null for the default, separateCopy }.
	 * @return array|WP_Error Review data.
	 */
	public static function review( $slug, $args ) {
		$template = WPRM_Template_Drafts::get_template( $slug );
		if ( ! $template ) {
			return new WP_Error( 'wprm_template_missing', __( 'This template no longer exists.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}
		return self::compute_review( $template, WPRM_Template_Drafts::get_for( $template ), $args, WPRM_Template_Places::read_settings(), self::read_site_styles_fresh() );
	}

	/**
	 * What publishing place and site style changes without a template would do, from given
	 * settings and site styles.
	 *
	 * @since 20.0.0
	 * @param array $places      Setting id => value, from WPRM_Template_Places::validate_changes().
	 * @param array $changes     Place id => value, as sent.
	 * @param array $styles      Role => value, from WPRM_Template_Site_Styles::validate_changes().
	 * @param array $settings    Settings with defaults.
	 * @param array $site_styles Stored site styles.
	 * @return array Review data.
	 */
	private static function compute_settings_review( $places, $changes, $styles, $settings, $site_styles ) {
		$expected_places = array();
		foreach ( WPRM_Template_Places::get( $settings ) as $place ) {
			if ( array_key_exists( $place['id'], $changes ) ) {
				$expected_places[ $place['id'] ] = $place['value'];
			}
		}
		$expected_styles = array();
		foreach ( $styles as $role => $value ) {
			$expected_styles[ $role ] = isset( $site_styles[ $role ] ) ? $site_styles[ $role ] : '';
		}
		$effects = WPRM_Template_Places::describe_changes( $places, $settings );
		$style_effects = WPRM_Template_Site_Styles::describe_effects( $styles, array(), WPRM_Template_Places::get( array_merge( $settings, $places ) ) );
		return array(
			'places' => array(
				'changes' => (object) $changes,
				'effects' => $effects,
				'expected' => (object) $expected_places,
			),
			'siteStyles' => array(
				'changes' => (object) $styles,
				'expected' => (object) $expected_styles,
				'effects' => $style_effects,
			),
			'reviewKey' => self::review_key( $effects, $style_effects ),
		);
	}

	/**
	 * Review of changes to where templates are used and to the site styles, without a template
	 * ("Where templates are used", "Used for" without a draft, the site styles panel): the same data
	 * as a template review, to send back with publish_settings().
	 *
	 * @since 20.0.0
	 * @param array|null $places      Place id => slug or follow value.
	 * @param array|null $site_styles Role => value ('' to unset).
	 * @return array|WP_Error Review data.
	 */
	public static function review_settings( $places, $site_styles ) {
		$changes = null === $places ? array() : $places;
		$settings = WPRM_Template_Places::validate_changes( $changes );
		if ( is_wp_error( $settings ) ) {
			return $settings;
		}
		$styles = WPRM_Template_Site_Styles::validate_changes( null === $site_styles ? array() : $site_styles );
		if ( is_wp_error( $styles ) ) {
			return $styles;
		}
		return self::compute_settings_review( $settings, $changes, $styles, WPRM_Template_Places::read_settings(), self::read_site_styles_fresh() );
	}

	/**
	 * A template write that may also change settings (where templates are used), under the lock
	 * of the Settings page as well.
	 *
	 * The store's own lock keeps template writes apart, but a settings save (WPRM_Settings,
	 * the Settings page) holds another one: without it, a save that read the settings just before
	 * a publication would write them back afterwards and silently undo the template the
	 * publication chose. Order: settings lock first, then the store's. Nothing inside a store
	 * operation asks for the settings lock, so the two can never wait on each other.
	 *
	 * The lock is kept until WPRM_Template_Places::after_write() is done, as a settings save keeps
	 * it until its Settings History entry is written.
	 *
	 * @since 20.0.0
	 * @param callable $callback Operation for WPRM_Template_Store::atomic().
	 * @param callable $places   Gets the result, returns its { before, after } places change.
	 * @return mixed|WP_Error The result, or wprm_settings_busy when a settings save could not be waited for.
	 */
	private static function atomic_with_settings( $callback, $places ) {
		$lock = WPRM_Settings_Lock::lock_settings();
		if ( is_wp_error( $lock ) ) {
			return $lock;
		}
		try {
			$result = WPRM_Template_Store::atomic( $callback );
			if ( ! is_wp_error( $result ) ) {
				WPRM_Template_Places::after_write( call_user_func( $places, $result ) );
			}
			return $result;
		} finally {
			WPRM_Settings_Lock::unlock_settings( $lock );
		}
	}

	/**
	 * Error: the publication would do something else than its review showed.
	 *
	 * @since 20.0.0
	 * @param array $review The review as it is now.
	 * @return WP_Error Conflict.
	 */
	private static function review_changed( $review ) {
		return new WP_Error( 'wprm_template_review_changed', __( 'Something changed since you looked at the review, so publishing would now do something else. Look at the changes again.', 'wp-recipe-maker' ), array(
			'status' => 409,
			'review' => $review,
		) );
	}

	/**
	 * Publish the draft of a template.
	 *
	 * @since 20.0.0
	 * @param string $slug Template slug (of the draft).
	 * @param array  $args {
	 *     @type string     $generation         Draft generation the review was made from.
	 *     @type int        $draftRevision      Draft revision the review was made from.
	 *     @type int|null   $templateRevision   Revision of the template the review showed.
	 *     @type array|null $places             Place id => slug, follow value or '@template'. Null: the
	 *                                          draft's own changes, and for a new own version every
	 *                                          place that showed the original (worked out under the
	 *                                          lock, from the settings as they are then).
	 *     @type array      $expectedPlaces     Place id => value the review showed, for every place
	 *                                          in $places (or in the draft's changes).
	 *     @type array      $expectedSiteStyles Role => value the review showed, for every site style
	 *                                          the draft changes.
	 *     @type bool       $separateCopy       Publish as a new template, used only by the places given
	 *                                          (none is fine). Also the way to keep a draft whose
	 *                                          template changed meanwhile.
	 *     @type string     $name               Name for a new template.
	 *     @type mixed      $description        Description from the review.
	 *     @type string     $reviewKey          reviewKey of the review the person confirmed. When given,
	 *                                          the publication is refused (409
	 *                                          wprm_template_review_changed, with the review as it is
	 *                                          now) unless it does exactly what that review showed.
	 *                                          The REST route requires it.
	 * }
	 * @return array|WP_Error { template, publication, places } or an error; nothing is written on error.
	 */
	public static function publish( $slug, $args ) {
		$slug = WPRM_Template_Manager::slugify( $slug );
		$separate = ! empty( $args['separateCopy'] );
		if ( $separate && ( ! isset( $args['places'] ) || ! is_array( $args['places'] ) ) ) {
			return new WP_Error( 'wprm_template_places', __( 'Choose where the separate copy is used (or nowhere).', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}
		$description = self::sanitize_description( isset( $args['description'] ) ? $args['description'] : '' );

		$result = self::atomic_with_settings( function() use ( $slug, $args, $separate, $description ) {
			$original = WPRM_Template_Drafts::get_template_in_operation( $slug );
			if ( ! $original ) {
				return new WP_Error( 'wprm_template_missing', __( 'This template no longer exists.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
			}
			$draft_name = WPRM_Template_Drafts::option_name( $original['slug'] );
			$draft = WPRM_Template_Store::read_option( $draft_name );
			$draft = WPRM_Template_Drafts::belongs_to( $draft, $original ) ? $draft : false;
			$checked = WPRM_Template_Drafts::check_expected( $draft, array(
				'generation' => isset( $args['generation'] ) ? $args['generation'] : '',
				'revision' => isset( $args['draftRevision'] ) ? $args['draftRevision'] : 0,
			) );
			if ( is_wp_error( $checked ) ) {
				return $checked;
			}
			if ( ! $draft ) {
				return new WP_Error( 'wprm_template_no_draft', __( 'There is nothing to publish: this template has no draft.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
			}

			$own = $separate || WPRM_Template_Drafts::needs_own_version( $original );
			if ( ! $separate ) {
				// The template must still be the one the draft was opened from.
				if ( ! WPRM_Template_Drafts::base_matches( $draft['base'], $original ) ) {
					return self::base_changed( $original, $draft );
				}
				$expected = isset( $args['templateRevision'] ) && null !== $args['templateRevision'] ? intval( $args['templateRevision'] ) : -1;
				if ( $expected !== intval( $original['revision'] ) ) {
					return new WP_Error( 'wprm_template_stale', __( 'This template was changed somewhere else since you started. Look at the changes again before publishing.', 'wp-recipe-maker' ), array( 'status' => 409, 'revision' => $original['revision'] ) );
				}
			}

			// What the publication does, from the settings and site styles under the lock. Compared
			// with the review the person confirmed before anything is kept.
			$fresh = null;
			if ( isset( $args['reviewKey'] ) && null !== $args['reviewKey'] ) {
				$fresh = self::compute_review( $original, $draft, array(
					'places' => isset( $args['places'] ) && is_array( $args['places'] ) ? $args['places'] : null,
					'separateCopy' => $separate,
				), WPRM_Template_Places::read_settings_in_operation(), WPRM_Template_Site_Styles::sanitize( self::read_site_styles() ) );
				if ( is_wp_error( $fresh ) ) {
					return $fresh;
				}
			}

			$content = array(
				'name' => $draft['name'],
				'html' => $draft['html'],
				'css' => $draft['css'],
				'fonts' => $draft['fonts'],
				'formatVersion' => self::FORMAT_VERSION,
			);

			if ( $own ) {
				// A built-in template has no font list: the "Load fonts of built-in templates"
				// setting decides. The own version keeps loading the fonts the original loaded,
				// as long as its CSS still uses them, and every bundled font its CSS uses while
				// that setting is on (what the canvas showed).
				$still_used = WPRM_Template_Fonts::get_fonts_in_css( $content['css'] );
				$loaded = array_intersect( WPRM_Template_Fonts::get_template_fonts( $original ), $still_used );
				$content['fonts'] = WPRM_Template_Fonts::complete_font_list( $original, array_merge( $content['fonts'], $loaded ), $content['css'] );

				// The site's own version: a new database template, with the original's slug in its
				// classes rewritten (prepare_template_for_save does that for oldSlug).
				$name = isset( $args['name'] ) && is_string( $args['name'] ) && '' !== trim( $args['name'] ) ? $args['name'] : $draft['name'];
				if ( $name === $original['name'] ) {
					/* translators: %s: template name. */
					$name = sprintf( __( '%s (my version)', 'wp-recipe-maker' ), $original['name'] );
				}
				$saved = WPRM_Template_Store::save_in_operation( array_merge( $content, array(
					'slug' => false,
					'oldSlug' => $original['slug'],
					'name' => $name,
					'type' => $original['type'],
					'premium' => $original['premium'],
					'basedOn' => array(
						'slug' => $original['slug'],
						'location' => $original['location'],
						'name' => $original['name'],
						'localTemplateId' => $original['localTemplateId'],
					),
				) ) );
				if ( is_wp_error( $saved ) ) {
					return $saved;
				}
				// The original as the first saved version, written for the new slug so restoring
				// it styles the own version (and not the original).
				$baseline = WPRM_Template_Package::rewrite_slug( array(
					'slug' => $original['slug'],
					'html' => $original['html'],
					'css' => $original['css'],
				), $saved['slug'] );
				$version_before = self::add_version( array_merge( $saved, array( 'revision' => 0 ) ), array(
					'name' => $original['name'],
					'html' => $baseline['html'],
					'css' => $baseline['css'],
					'fonts' => isset( $original['fonts'] ) ? $original['fonts'] : array(),
				), array(
					/* translators: %s: template name. */
					'summary' => sprintf( __( 'Made from %s', 'wp-recipe-maker' ), $original['name'] ),
					'changes' => array(),
				), 'baseline' );
			} else {
				$stored = $original;
				// The state before, as a saved version: the latest one if it is still what is stored,
				// otherwise (first publication, or saved somewhere else since) a new one.
				$versions = WPRM_Template_Store::read_option( 'wprm_template_versions_' . $stored['slug'] );
				$latest = $versions && isset( $versions[0]['localTemplateId'] ) && $versions[0]['localTemplateId'] === $stored['localTemplateId'] ? $versions[0] : false;
				if ( $latest && intval( $latest['revision'] ) === $stored['revision'] && isset( $latest['fingerprint'] ) && WPRM_Template_Drafts::fingerprint( $stored ) === $latest['fingerprint'] ) {
					$version_before = $latest['id'];
				} else {
					$version_before = self::add_version( $stored, $stored, array(
						'summary' => $latest ? __( 'Changed outside the Template Editor', 'wp-recipe-maker' ) : __( 'Before the first publication in the Template Editor', 'wp-recipe-maker' ),
						'changes' => array(),
					), 'baseline' );
				}
				$saved = WPRM_Template_Store::save_in_operation( array_merge( $stored, $content, array( 'localTemplateId' => $stored['localTemplateId'] ) ), $stored['revision'] );
				if ( is_wp_error( $saved ) ) {
					return $saved;
				}
			}
			$version_after = self::add_version( $saved, $saved, $description, 'published' );

			// Where templates are used, worked out from the settings as they are now.
			WPRM_Template_Manager::reset_cache();
			$settings_now = WPRM_Template_Places::read_settings_in_operation();
			if ( isset( $args['places'] ) && is_array( $args['places'] ) ) {
				$explicit = $args['places'];
				$automatic = array();
			} else {
				$explicit = isset( $draft['places'] ) ? $draft['places'] : array();
				$automatic = $own && ! $separate ? WPRM_Template_Places::default_own_version_changes( $original['slug'], $settings_now ) : array();
			}
			$validated_explicit = WPRM_Template_Places::validate_changes( $explicit, $original );
			if ( is_wp_error( $validated_explicit ) ) {
				return $validated_explicit;
			}
			$checked = WPRM_Template_Places::check_expected_in_operation( $validated_explicit, isset( $args['expectedPlaces'] ) ? $args['expectedPlaces'] : array() );
			if ( is_wp_error( $checked ) ) {
				return $checked;
			}
			$settings = WPRM_Template_Places::validate_changes( array_merge( $automatic, $explicit ), $original );
			if ( is_wp_error( $settings ) ) {
				return $settings;
			}
			foreach ( $settings as $setting => $value ) {
				if ( self::THIS_TEMPLATE === $value ) {
					$settings[ $setting ] = $saved['slug'];
				}
			}
			$places_change = WPRM_Template_Places::write_in_operation( $settings );

			// Site styles.
			$site_styles_change = null;
			if ( ! empty( $draft['siteStyles'] ) ) {
				$checked = self::check_site_styles_expected( $draft['siteStyles'], isset( $args['expectedSiteStyles'] ) ? $args['expectedSiteStyles'] : array() );
				if ( is_wp_error( $checked ) ) {
					return $checked;
				}
				$site_styles_change = self::write_site_styles( $draft['siteStyles'] );
			}

			// The places reached (followers and languages included) and the templates a site style
			// change reaches must be what the review showed. Everything above is undone otherwise.
			if ( $fresh && ! hash_equals( $fresh['reviewKey'], (string) $args['reviewKey'] ) ) {
				return self::review_changed( $fresh );
			}

			$publication = array(
				'id' => wp_generate_uuid4(),
				'slug' => $saved['slug'],
				'localTemplateId' => $saved['localTemplateId'],
				'sourceSlug' => $original['slug'],
				'name' => $saved['name'],
				'createdAt' => time(),
				'userId' => get_current_user_id(),
				'description' => $description,
				'createdTemplate' => $own,
				'templateRevision' => $saved['revision'],
				'versionBefore' => $version_before,
				'versionAfter' => $version_after,
				'places' => $places_change,
				'siteStyles' => $site_styles_change,
				'undone' => false,
			);
			self::journal( $publication );

			// The draft is now the template (or the separate copy).
			WPRM_Template_Store::delete_option_row( $draft_name );

			return array(
				'template' => $saved,
				'publication' => $publication,
			);
		}, function( $result ) {
			return $result['publication']['places'];
		} );

		if ( is_wp_error( $result ) ) {
			return $result;
		}
		do_action( 'wprm_template_published', $result['publication'] );

		return array(
			'template' => WPRM_Template_Drafts::describe_template( WPRM_Template_Drafts::get_template( $result['template']['slug'] ) ),
			'publication' => $result['publication'],
			'places' => WPRM_Template_Places::get(),
		);
	}

	/**
	 * Publish changes to where templates are used and to the site styles, without a template
	 * (from "Where templates are used" or the site styles panel). Journaled like any publication,
	 * so it can be undone.
	 *
	 * @since 20.0.0
	 * @param array|null $places      Place id => slug or follow value.
	 * @param array|null $site_styles Role => value ('' to unset).
	 * @param mixed      $description Description from the review.
	 * @param array      $expected    { places: place id => value, siteStyles: role => value } the
	 *                                review showed, for every place and role that changes, and
	 *                                reviewKey from review_settings() (required by the REST route).
	 *                                The expected values are checked first (409 *_changed), then
	 *                                the key (409 wprm_template_review_changed). Optional 'check':
	 *                                a callable run inside the lock before anything else, which
	 *                                refuses the publication by returning a WP_Error (the guided
	 *                                start compares the whole look it showed there).
	 * @param array      $extra       Other settings written in the same publication (setting id =>
	 *                                true or false), like the top-of-post buttons the guided start
	 *                                sets with the look (WPRM_Onboarding_Look). Only toggles of
	 *                                SETTINGS_WITH_PLACES; undo puts them back with the places.
	 * @return array|WP_Error { publication, places, siteStyles } or an error; nothing is written on error.
	 */
	public static function publish_settings( $places, $site_styles, $description, $expected = array(), $extra = array() ) {
		$settings = WPRM_Template_Places::validate_changes( null === $places ? array() : $places );
		if ( is_wp_error( $settings ) ) {
			return $settings;
		}
		foreach ( is_array( $extra ) ? $extra : array() as $id => $value ) {
			if ( ! in_array( $id, self::SETTINGS_WITH_PLACES, true ) || ! is_bool( $value ) ) {
				return new WP_Error( 'wprm_template_invalid', __( 'One of the settings cannot be changed here.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
			}
			$settings[ $id ] = $value;
		}
		$site_styles = WPRM_Template_Site_Styles::validate_changes( null === $site_styles ? array() : $site_styles );
		if ( is_wp_error( $site_styles ) ) {
			return $site_styles;
		}
		$description = self::sanitize_description( $description );
		$expected = is_array( $expected ) ? $expected : array();
		$changes = null === $places ? array() : $places;

		$result = self::atomic_with_settings( function() use ( $settings, $site_styles, $description, $expected, $changes ) {
			if ( isset( $expected['check'] ) && is_callable( $expected['check'] ) ) {
				$checked = call_user_func( $expected['check'] );
				if ( is_wp_error( $checked ) ) {
					return $checked;
				}
			}
			$checked = WPRM_Template_Places::check_expected_in_operation( $settings, isset( $expected['places'] ) ? $expected['places'] : array() );
			if ( is_wp_error( $checked ) ) {
				return $checked;
			}
			$checked = self::check_site_styles_expected( $site_styles, isset( $expected['siteStyles'] ) ? $expected['siteStyles'] : array() );
			if ( is_wp_error( $checked ) ) {
				return $checked;
			}
			if ( isset( $expected['reviewKey'] ) && null !== $expected['reviewKey'] ) {
				// The publication must do what the review the person confirmed showed.
				$fresh = self::compute_settings_review( $settings, $changes, $site_styles, WPRM_Template_Places::read_settings_in_operation(), WPRM_Template_Site_Styles::sanitize( self::read_site_styles() ) );
				if ( ! hash_equals( $fresh['reviewKey'], (string) $expected['reviewKey'] ) ) {
					return self::review_changed( $fresh );
				}
			}
			$places_change = WPRM_Template_Places::write_in_operation( $settings );
			$site_styles_change = $site_styles ? self::write_site_styles( $site_styles ) : null;
			if ( $places_change['before'] === $places_change['after'] && ! $site_styles_change ) {
				return new WP_Error( 'wprm_template_nothing_changed', __( 'Nothing changed.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
			}
			$publication = array(
				'id' => wp_generate_uuid4(),
				'slug' => null,
				'localTemplateId' => null,
				'sourceSlug' => null,
				'name' => '',
				'createdAt' => time(),
				'userId' => get_current_user_id(),
				'description' => $description,
				'createdTemplate' => false,
				'templateRevision' => null,
				'versionBefore' => null,
				'versionAfter' => null,
				'places' => $places_change,
				'siteStyles' => $site_styles_change,
				'undone' => false,
			);
			self::journal( $publication );
			return array( 'publication' => $publication );
		}, function( $result ) {
			return $result['publication']['places'];
		} );

		if ( is_wp_error( $result ) ) {
			return $result;
		}
		do_action( 'wprm_template_published', $result['publication'] );

		return array(
			'publication' => $result['publication'],
			'places' => WPRM_Template_Places::get(),
			'siteStyles' => (object) WPRM_Template_Site_Styles::get(),
		);
	}

	/**
	 * Inside atomic(): what still refers to a template: places (in any language), an open draft,
	 * posts that choose it in a shortcode or block.
	 *
	 * @since 20.0.0
	 * Saved roundup lists count too: [wprm-list] renders the template a list or one of its items
	 * chooses, and that choice is in the list, not in a post's content.
	 *
	 * @param array $template Template.
	 * @return array { places: place ids, draft: bool, posts: post ids, postsPartial: bool (the
	 *               search stopped before reading every post), lists: list ids }.
	 */
	private static function references_in_operation( $template ) {
		$settings = WPRM_Template_Store::read_option( 'wprm_settings' );
		$draft = WPRM_Template_Store::read_option( WPRM_Template_Drafts::option_name( $template['slug'] ) );
		$posts = WPRM_Template_Places::get_posts_with_own_template( 20, array(
			'slug' => $template['slug'],
			'checkAccess' => false,
		) );
		return array(
			'places' => WPRM_Template_Places::find_references_in_settings( $template['slug'], is_array( $settings ) ? $settings : array() ),
			'draft' => WPRM_Template_Drafts::belongs_to( $draft, $template ),
			'posts' => wp_list_pluck( $posts['posts'], 'id' ),
			'postsPartial' => $posts['partial'],
			'lists' => wp_list_pluck( WPRM_Template_Places::get_lists_with_template( $template['slug'] ), 'id' ),
		);
	}

	/**
	 * Plain words for what refers to a template.
	 *
	 * @since 20.0.0
	 * @param array $references From references_in_operation().
	 * @return array List of phrases.
	 */
	private static function describe_references( $references ) {
		$kinds = WPRM_Template_Places::get_kinds();
		$types = array(
			'food' => __( 'food recipes', 'wp-recipe-maker' ),
			'howto' => __( 'how-to instructions', 'wp-recipe-maker' ),
			'other' => __( 'other recipes', 'wp-recipe-maker' ),
		);
		$phrases = array();
		foreach ( $references['places'] as $id ) {
			$language = false;
			if ( false !== strpos( $id, '@' ) ) {
				list( $id, $language ) = explode( '@', $id, 2 );
			}
			list( $kind, $type ) = explode( ':', $id );
			$label = isset( $kinds[ $kind ] ) ? $kinds[ $kind ]['label'] : $kind;
			/* translators: 1: place, for example "Recipe card". 2: recipe type, for example "food recipes". */
			$phrase = sprintf( __( '%1$s (%2$s)', 'wp-recipe-maker' ), $label, isset( $types[ $type ] ) ? $types[ $type ] : $type );
			if ( $language ) {
				/* translators: 1: place. 2: language code. */
				$phrase = sprintf( __( '%1$s in language %2$s', 'wp-recipe-maker' ), $phrase, $language );
			}
			$phrases[] = $phrase;
		}
		if ( $references['draft'] ) {
			$phrases[] = __( 'an open draft', 'wp-recipe-maker' );
		}
		if ( $references['posts'] ) {
			/* translators: %d: number of posts. */
			$phrases[] = sprintf( _n( '%d post that chooses it', '%d posts that choose it', count( $references['posts'] ), 'wp-recipe-maker' ), count( $references['posts'] ) );
		}
		if ( ! empty( $references['lists'] ) ) {
			/* translators: %d: number of saved roundup lists. */
			$phrases[] = sprintf( _n( '%d saved roundup list that chooses it', '%d saved roundup lists that choose it', count( $references['lists'] ), 'wp-recipe-maker' ), count( $references['lists'] ) );
		}
		if ( ! empty( $references['postsPartial'] ) ) {
			$phrases[] = __( 'possibly posts that choose it (there were too many posts to check them all)', 'wp-recipe-maker' );
		}
		return $phrases;
	}

	/**
	 * Undo a publication: the template goes back to the version before it (or the own version it
	 * made is removed), and the places and site styles it changed go back. Refused when any of those
	 * changed since, so a later change is never thrown away silently.
	 *
	 * A template the publication made is only removed when nothing refers to it after the places
	 * went back: no place (in any language, followers included through the place they follow), no
	 * open draft, no post that chooses it, no saved roundup list or list item that chooses it, and
	 * the search for posts read every post. Otherwise it is kept, with its saved versions, and the
	 * result says why.
	 *
	 * @since 20.0.0
	 * @param string $id Publication id.
	 * @return array|WP_Error { publication, places, keptTemplate } or an error; nothing is written on error.
	 */
	public static function undo( $id ) {
		if ( ! self::is_id( $id ) ) {
			return new WP_Error( 'wprm_template_publication_missing', __( 'This publication can no longer be undone.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}

		$result = self::atomic_with_settings( function() use ( $id ) {
			$journal = WPRM_Template_Store::read_option( 'wprm_template_publications' );
			$journal = is_array( $journal ) ? $journal : array();
			$index = false;
			foreach ( $journal as $i => $entry ) {
				if ( $entry['id'] === $id ) {
					$index = $i;
				}
			}
			if ( false === $index || $journal[ $index ]['undone'] ) {
				return new WP_Error( 'wprm_template_publication_missing', __( 'This publication can no longer be undone.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
			}
			$entry = $journal[ $index ];

			// Nothing may have changed since: the same template (durable id), at the same revision.
			$stored = false;
			if ( $entry['slug'] ) {
				$stored = WPRM_Template_Store::read_option( 'wprm_template_' . $entry['slug'] );
				$stored = $stored ? WPRM_Template_Store::describe( $stored ) : false;
				if ( ! $stored || ( isset( $entry['localTemplateId'] ) && $stored['localTemplateId'] !== $entry['localTemplateId'] ) ) {
					return new WP_Error( 'wprm_template_changed_since', __( 'This template was deleted since it was published.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
				}
				if ( $stored['revision'] !== intval( $entry['templateRevision'] ) ) {
					return new WP_Error( 'wprm_template_changed_since', __( 'This template was changed again since this publication. Restore a saved version instead.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
				}
			}
			$settings = WPRM_Template_Store::read_option( 'wprm_settings' );
			$settings = is_array( $settings ) ? $settings : array();
			foreach ( $entry['places']['after'] as $setting => $value ) {
				$current = array_key_exists( $setting, $settings ) ? $settings[ $setting ] : null;
				if ( $current !== $value ) {
					return new WP_Error( 'wprm_template_changed_since', __( 'Where templates are used was changed since this publication.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
				}
			}
			if ( $entry['siteStyles'] ) {
				if ( self::read_site_styles() !== $entry['siteStyles']['after'] ) {
					return new WP_Error( 'wprm_template_changed_since', __( 'The site styles were changed since this publication.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
				}
			}

			// Places and site styles back.
			$places_change = WPRM_Template_Places::write_in_operation( $entry['places']['before'] );
			if ( $entry['siteStyles'] ) {
				WPRM_Template_Store::write_option( WPRM_Template_Site_Styles::OPTION, $entry['siteStyles']['before'], 'yes' );
			}

			// The template back.
			$kept = false;
			if ( ! $stored ) {
				// A publication of places or site styles only.
				$kept = false;
			} elseif ( $entry['createdTemplate'] ) {
				// Look at the state after the places went back.
				$references = self::references_in_operation( $stored );
				if ( $references['places'] || $references['draft'] || $references['posts'] || $references['lists'] || $references['postsPartial'] ) {
					$phrases = self::describe_references( $references );
					$kept = array(
						'slug' => $stored['slug'],
						'name' => $stored['name'],
						'references' => $references,
						'message' => sprintf(
							/* translators: 1: template name. 2: list of what still uses it. */
							__( '"%1$s" was kept, because it is still used: %2$s. Delete it from the template list when you no longer need it.', 'wp-recipe-maker' ),
							$stored['name'],
							implode( ', ', $phrases )
						),
					);
				} else {
					WPRM_Template_Store::delete_in_operation( $entry['slug'] );
					self::forget_in_operation( $entry['slug'] );
				}
			} else {
				$before = WPRM_Template_Store::read_option( 'wprm_template_version_' . $entry['versionBefore'] );
				if ( ! $before || ( isset( $before['localTemplateId'] ) && $before['localTemplateId'] !== $stored['localTemplateId'] ) ) {
					return new WP_Error( 'wprm_template_publication_missing', __( 'The version before this publication is no longer kept.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
				}
				$before = self::content_for_slug( $before, $stored['slug'] );
				$saved = WPRM_Template_Store::save_in_operation( array_merge( $stored, array(
					'name' => $before['name'],
					'html' => $before['html'],
					'css' => $before['css'],
					'fonts' => $before['fonts'],
				) ), $stored['revision'] );
				if ( is_wp_error( $saved ) ) {
					return $saved;
				}
				self::add_version( $saved, $saved, array(
					'summary' => __( 'Undid a publication', 'wp-recipe-maker' ),
					'changes' => array(),
				), 'undo' );
			}

			$journal[ $index ]['undone'] = true;
			$journal[ $index ]['undoneAt'] = time();
			$journal[ $index ]['undoneBy'] = get_current_user_id();
			if ( $kept ) {
				$journal[ $index ]['keptTemplate'] = $kept;
			}
			WPRM_Template_Store::write_option( 'wprm_template_publications', $journal, 'no' );

			return array(
				'publication' => $journal[ $index ],
				'places' => $places_change,
				'keptTemplate' => $kept,
			);
		}, function( $result ) {
			return $result['places'];
		} );

		if ( is_wp_error( $result ) ) {
			return $result;
		}
		do_action( 'wprm_template_publication_undone', $result['publication'] );

		return array(
			'publication' => $result['publication'],
			'places' => WPRM_Template_Places::get(),
			'keptTemplate' => $result['keptTemplate'],
		);
	}

	/**
	 * Content of a saved version, with its classes and selectors written for a slug.
	 *
	 * @since 20.0.0
	 * @param array  $version Saved version.
	 * @param string $slug    Slug the content is for.
	 * @return array Version with html and css for the slug.
	 */
	private static function content_for_slug( $version, $slug ) {
		$content_slug = isset( $version['contentSlug'] ) ? $version['contentSlug'] : $version['slug'];
		$version['fonts'] = isset( $version['fonts'] ) && is_array( $version['fonts'] ) ? $version['fonts'] : array();
		if ( $content_slug === $slug ) {
			return $version;
		}
		$rewritten = WPRM_Template_Package::rewrite_slug( array(
			'slug' => $content_slug,
			'html' => $version['html'],
			'css' => $version['css'],
		), $slug );
		$version['html'] = $rewritten['html'];
		$version['css'] = $rewritten['css'];
		$version['contentSlug'] = $slug;
		return $version;
	}

	/**
	 * Restore a saved version: its content (HTML, CSS and fonts, written for the template's slug)
	 * becomes the draft, which then goes through the review and is published like any other change.
	 * The name stays what it is, and an existing draft keeps its pending place and site style
	 * choices.
	 *
	 * @since 20.0.0
	 * @param string $slug    Template slug.
	 * @param string $id      Version id.
	 * @param array  $expect  { generation, revision } of the draft the editor has (none for no draft).
	 * @param string $session Editor session id.
	 * @return array|WP_Error Draft.
	 */
	public static function restore( $slug, $id, $expect, $session ) {
		$template = WPRM_Template_Drafts::get_template( $slug );
		$version = self::get_version( $id );
		if ( ! $template || ! $version || $template['slug'] !== $version['slug'] || ! isset( $version['localTemplateId'] ) || $version['localTemplateId'] !== $template['localTemplateId'] ) {
			return new WP_Error( 'wprm_template_version_missing', __( 'This saved version is no longer kept.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}
		$version = self::content_for_slug( $version, $template['slug'] );
		$expect = is_array( $expect ) ? $expect : array();
		$expect['base'] = 'current';
		return WPRM_Template_Drafts::save( $template['slug'], array(
			'html' => $version['html'],
			'css' => $version['css'],
			'fonts' => $version['fonts'],
		), $expect, $session );
	}

	/**
	 * Make a blank template (template list: "New template"), or add an imported one: with
	 * $content, the template gets that content and its first saved version in one operation.
	 *
	 * A request id made by the browser makes a retry safe: when the answer to an earlier attempt was
	 * lost but the template was made, the same id gives back that template instead of a second one.
	 *
	 * @since 20.0.0
	 * @param string     $name    Name.
	 * @param string     $type    Template type (recipe, snippet, roundup or favorites).
	 * @param array|null $content { html, css, fonts, slug: the slug its classes are written for }.
	 * @param string     $request Id of this attempt, the same for its retries ('' for none).
	 * @return array|WP_Error Template.
	 */
	public static function create( $name, $type, $content = null, $request = '' ) {
		$name = is_string( $name ) ? trim( sanitize_text_field( $name ) ) : '';
		if ( '' === $name || ! in_array( $type, self::TYPES, true ) ) {
			return new WP_Error( 'wprm_template_invalid', __( 'Give the new template a name and a type.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}
		$imported = null;
		if ( null !== $content ) {
			$imported = WPRM_Template_Drafts::sanitize_content( is_array( $content ) ? array_intersect_key( $content, array_flip( array( 'html', 'css', 'fonts' ) ) ) : null );
			if ( is_wp_error( $imported ) ) {
				return $imported;
			}
			// The slug the imported classes and selectors are written for, rewritten to the new one.
			$imported['oldSlug'] = isset( $content['slug'] ) && is_string( $content['slug'] ) ? WPRM_Template_Manager::slugify( $content['slug'] ) : '';
		}
		$request = is_string( $request ) ? substr( preg_replace( '/[^A-Za-z0-9_-]/', '', $request ), 0, 64 ) : '';
		$saved = WPRM_Template_Store::atomic( function() use ( $name, $type, $imported, $request ) {
			// A retry of an attempt that already made its template: give that one back.
			$requests = '' !== $request ? WPRM_Template_Store::read_option( self::CREATE_REQUESTS ) : array();
			$requests = is_array( $requests ) ? $requests : array();
			if ( '' !== $request && isset( $requests[ $request ] ) ) {
				$earlier = WPRM_Template_Drafts::get_template_in_operation( $requests[ $request ]['slug'] );
				if ( $earlier ) {
					return $earlier;
				}
			}
			$template = array(
				'slug' => false,
				'name' => $name,
				'type' => $type,
				'premium' => false,
				'html' => $imported && isset( $imported['html'] ) ? $imported['html'] : '',
				'css' => $imported && isset( $imported['css'] ) ? $imported['css'] : '',
				'fonts' => $imported && isset( $imported['fonts'] ) ? $imported['fonts'] : array(),
				'formatVersion' => self::FORMAT_VERSION,
			);
			if ( $imported && '' !== $imported['oldSlug'] ) {
				$template['oldSlug'] = $imported['oldSlug'];
			}
			$saved = WPRM_Template_Store::save_in_operation( $template );
			if ( ! is_wp_error( $saved ) && '' !== $request ) {
				// Kept for a day, at most the last 50 attempts.
				$requests = array_filter( $requests, function( $entry ) {
					return is_array( $entry ) && isset( $entry['time'] ) && $entry['time'] > time() - DAY_IN_SECONDS;
				} );
				$requests[ $request ] = array( 'slug' => $saved['slug'], 'time' => time() );
				WPRM_Template_Store::write_option( self::CREATE_REQUESTS, array_slice( $requests, -50, null, true ) );
			}
			if ( is_wp_error( $saved ) || ! $imported ) {
				return $saved;
			}
			// An import is kept as the template's first saved version, in the same operation: there
			// is never a template without its content.
			self::add_version( $saved, $saved, array(
				'summary' => __( 'Imported', 'wp-recipe-maker' ),
				'changes' => array(),
			), 'published' );
			return $saved;
		} );
		if ( is_wp_error( $saved ) ) {
			return $saved;
		}
		return WPRM_Template_Drafts::describe_template( WPRM_Template_Drafts::get_template( $saved['slug'] ) );
	}

	/**
	 * Copy a template as it is published (template list: "Duplicate"). The copy is used nowhere and
	 * is not linked to Kitchen; its classes and selectors are written for its own slug.
	 *
	 * With $draft ("Keep both" after a draft conflict) the copy also gets that content as its draft,
	 * rewritten for the copy's slug, in the same operation: there is never a copy without the work.
	 *
	 * @since 20.0.0
	 * @param string     $slug    Template slug.
	 * @param string     $name    Name of the copy ('' for "<name> (copy)").
	 * @param array|null $draft   { html, css, fonts } written for $slug, or null.
	 * @param string     $session Editor session id for the draft.
	 * @return array|WP_Error Template, with 'draft' when one was made.
	 */
	public static function duplicate( $slug, $name, $draft = null, $session = '' ) {
		$source = WPRM_Template_Drafts::get_template( $slug );
		if ( ! $source || 'modern' !== $source['mode'] ) {
			return new WP_Error( 'wprm_template_missing', __( 'This template no longer exists.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}
		$name = is_string( $name ) ? trim( sanitize_text_field( $name ) ) : '';
		/* translators: %s: template name. */
		$name = '' !== $name ? $name : sprintf( __( '%s (copy)', 'wp-recipe-maker' ), $source['name'] );
		if ( null !== $draft ) {
			$draft = WPRM_Template_Drafts::sanitize_content( is_array( $draft ) ? array_intersect_key( $draft, array_flip( array( 'html', 'css', 'fonts' ) ) ) : null );
			if ( is_wp_error( $draft ) ) {
				return $draft;
			}
		}
		$made_draft = false;
		$saved = WPRM_Template_Store::atomic( function() use ( $source, $name, $draft, $session, &$made_draft ) {
			$saved = WPRM_Template_Store::save_in_operation( array(
				'slug' => false,
				'oldSlug' => $source['slug'],
				'name' => $name,
				'type' => $source['type'],
				'premium' => $source['premium'],
				'html' => $source['html'],
				'css' => $source['css'],
				// A copy of a built-in template keeps loading the fonts the original loads.
				'fonts' => WPRM_Template_Fonts::is_file_template( $source ) ? WPRM_Template_Fonts::get_template_fonts( $source ) : ( isset( $source['fonts'] ) && is_array( $source['fonts'] ) ? $source['fonts'] : array() ),
				'formatVersion' => isset( $source['formatVersion'] ) ? $source['formatVersion'] : 1,
				'basedOn' => array(
					'slug' => $source['slug'],
					'location' => $source['location'],
					'name' => $source['name'],
					'localTemplateId' => $source['localTemplateId'],
				),
			) );
			if ( is_wp_error( $saved ) || null === $draft ) {
				return $saved;
			}
			// "Keep both": the person's own work becomes the copy's draft, with its classes and
			// selectors written for the copy, in the same operation.
			$rewritten = WPRM_Template_Package::rewrite_slug( array(
				'slug' => $source['slug'],
				'html' => isset( $draft['html'] ) ? $draft['html'] : $source['html'],
				'css' => isset( $draft['css'] ) ? $draft['css'] : $source['css'],
			), $saved['slug'] );
			$made_draft = WPRM_Template_Drafts::start_in_operation( $saved, array(
				'html' => $rewritten['html'],
				'css' => $rewritten['css'],
				// The fonts the draft loaded on the original: a built-in template's draft also loads
				// the bundled fonts its CSS uses, which the copy (a template of the site) must list.
				'fonts' => WPRM_Template_Fonts::complete_font_list( $source, isset( $draft['fonts'] ) ? $draft['fonts'] : $saved['fonts'], $rewritten['css'] ),
			), $session );
			return $saved;
		} );
		if ( is_wp_error( $saved ) ) {
			return $saved;
		}
		$described = WPRM_Template_Drafts::describe_template( WPRM_Template_Drafts::get_template( $saved['slug'] ) );
		if ( $made_draft ) {
			$described['draft'] = $made_draft;
		}
		return $described;
	}

	/**
	 * Delete a template of the site, and in the same operation give every place that uses it
	 * another template. Its draft, presence and saved versions go with it.
	 *
	 * @since 20.0.0
	 * @param string $slug Template slug.
	 * @param array  $args {
	 *     @type string $localTemplateId Durable id of the template the person chose to delete.
	 *     @type int    $revision        Its revision.
	 *     @type array  $replacements    Place id => slug or follow value, for every place that uses
	 *                                   the template.
	 *     @type array  $expectedPlaces  Place id => value the confirmation showed, for every place in
	 *                                   $replacements. A place whose value changed since gets 409
	 *                                   wprm_template_places_changed with the places as they are;
	 *                                   a replacement is only written for a place that still uses
	 *                                   the template.
	 * }
	 * @return array|WP_Error { deleted, places, posts, lists } with the posts and saved roundup
	 *                        lists that still choose it (they show their place's template now).
	 */
	public static function delete( $slug, $args ) {
		$slug = WPRM_Template_Manager::slugify( $slug );
		$replacements = isset( $args['replacements'] ) && is_array( $args['replacements'] ) ? $args['replacements'] : array();
		foreach ( $replacements as $value ) {
			if ( $value === $slug || self::THIS_TEMPLATE === $value ) {
				return new WP_Error( 'wprm_template_places', __( 'Choose another template for the places that use this one.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
			}
		}
		$settings = WPRM_Template_Places::validate_changes( $replacements );
		if ( is_wp_error( $settings ) ) {
			return $settings;
		}

		$expected = isset( $args['expectedPlaces'] ) && is_array( $args['expectedPlaces'] ) ? $args['expectedPlaces'] : array();

		$result = self::atomic_with_settings( function() use ( $slug, $args, $settings, $replacements, $expected ) {
			$stored = WPRM_Template_Store::read_option( 'wprm_template_' . $slug );
			if ( ! $stored ) {
				return new WP_Error( 'wprm_template_missing', __( 'Only templates of this site can be deleted.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
			}
			$stored = WPRM_Template_Store::describe( $stored );
			if ( ! isset( $args['localTemplateId'], $args['revision'] ) || $args['localTemplateId'] !== $stored['localTemplateId'] || intval( $args['revision'] ) !== $stored['revision'] ) {
				return new WP_Error( 'wprm_template_stale', __( 'This template was changed somewhere else. Look at it again before deleting it.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
			}
			// The places the confirmation showed must still hold what it showed.
			$checked = WPRM_Template_Places::check_expected_in_operation( $settings, $expected );
			if ( is_wp_error( $checked ) ) {
				return $checked;
			}
			$references = self::references_in_operation( $stored );
			$missing = array();
			foreach ( $references['places'] as $place ) {
				if ( false !== strpos( $place, '@' ) || ! array_key_exists( $place, $replacements ) ) {
					$missing[] = $place;
				}
			}
			if ( $missing ) {
				return new WP_Error( 'wprm_template_in_use', __( 'This template is still used. Choose another template for every place that uses it.', 'wp-recipe-maker' ), array( 'status' => 409, 'places' => $missing ) );
			}
			// Only places that still use the template get their replacement.
			$using = array();
			foreach ( WPRM_Template_Places::get( WPRM_Template_Places::read_settings_in_operation() ) as $place ) {
				if ( in_array( $place['id'], $references['places'], true ) ) {
					$using[] = $place['setting'];
				}
			}
			$places_change = WPRM_Template_Places::write_in_operation( array_intersect_key( $settings, array_flip( $using ) ) );
			WPRM_Template_Store::delete_in_operation( $slug );
			self::forget_in_operation( $slug );
			return array(
				'places' => $places_change,
				'posts' => $references['posts'],
				'lists' => $references['lists'],
			);
		}, function( $result ) {
			return $result['places'];
		} );

		if ( is_wp_error( $result ) ) {
			return $result;
		}
		do_action( 'wprm_template_deleted', $slug );
		return array(
			'deleted' => $slug,
			'places' => WPRM_Template_Places::get(),
			// Posts and saved roundup lists that choose the deleted template show their place's
			// template from now on.
			'posts' => $result['posts'],
			'lists' => $result['lists'],
		);
	}
}
