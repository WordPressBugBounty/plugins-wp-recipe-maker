<?php
/**
 * Drafts of templates, kept on the server while someone edits.
 *
 * @link       https://bootstrapped.ventures
 * @since      20.0.0
 *
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/template-editor
 */

/**
 * One draft per template, in its own option (wprm_template_draft_<slug>, not autoloaded, so drafts
 * never weigh on a front-end page load). Visitors keep getting the published template until the
 * draft is published (WPRM_Template_Publisher).
 *
 * A draft of a built-in or theme template is kept under that template's slug and marked
 * "ownVersion": publishing it makes the site's own template instead of changing the file. Kitchen
 * templates are database templates and are edited in place, keeping their Kitchen link.
 *
 * Every draft has:
 * - a generation: an opaque id made when the draft starts. Discarding or publishing a draft and
 *   starting a new one makes a new generation, so a delayed request from a tab that edited the old
 *   draft never lands on the new one;
 * - a revision, counted within the generation. Every save, discard, restore and publication names
 *   the generation and revision it started from; anything else is refused with the current draft;
 * - a base: what the draft was opened from (the template's durable id, its revision and a
 *   fingerprint of its name, HTML, CSS and fonts). A draft whose durable id is not the template's
 *   belongs to a template that was deleted and is never shown for a new template with the slug.
 *
 * Drafts keep the HTML and CSS exactly as sent, leading and trailing whitespace included. Publishing
 * goes through the template store, which trims the whole document as it always did (see
 * WPRM_Template_Manager::prepare_template_for_save()).
 *
 * Two editors (people or tabs) are told apart by a session id the editor makes when it opens.
 * Presence (who else has the template open) is a separate small option per template.
 *
 * @since      20.0.0
 * @package    WP_Recipe_Maker
 * @subpackage WP_Recipe_Maker/includes/public/template-editor
 * @author     Brecht Vandersmissen <brecht@bootstrapped.ventures>
 */
class WPRM_Template_Drafts {

	/**
	 * Seconds after which an editor that stopped sending heartbeats no longer counts as present.
	 *
	 * @since 20.0.0
	 */
	const PRESENCE_TIMEOUT = 60;

	/**
	 * Option name of a draft.
	 *
	 * @since 20.0.0
	 * @param string $slug Template slug.
	 * @return string Option name.
	 */
	public static function option_name( $slug ) {
		return 'wprm_template_draft_' . WPRM_Template_Manager::slugify( $slug );
	}

	/**
	 * Option name of the presence list of a template.
	 *
	 * @since 20.0.0
	 * @param string $slug Template slug.
	 * @return string Option name.
	 */
	public static function presence_option_name( $slug ) {
		return 'wprm_template_presence_' . WPRM_Template_Manager::slugify( $slug );
	}

	/**
	 * Whether a template has to become the site's own version when it changes: built-in and theme
	 * templates, which live in files. Database templates, Kitchen ones included, change in place.
	 *
	 * @since 20.0.0
	 * @param array $template Template.
	 * @return bool Whether publishing makes a new template.
	 */
	public static function needs_own_version( $template ) {
		return 'database' !== $template['location'];
	}

	/**
	 * A template as the editor and drafts see it, with its durable id and revision.
	 *
	 * @since 20.0.0
	 * @param string $slug Template slug.
	 * @return array|false Template with html and css, or false.
	 */
	public static function get_template( $slug ) {
		$templates = WPRM_Template_Manager::get_templates();
		$slug = WPRM_Template_Manager::slugify( $slug );
		if ( ! isset( $templates['modern'][ $slug ] ) ) {
			return false;
		}
		$template = $templates['modern'][ $slug ];
		if ( 'database' !== $template['location'] ) {
			$template['css'] = (string) WPRM_Template_Manager::get_template_css( $template, false, false );
		}
		return WPRM_Template_Store::describe( $template );
	}

	/**
	 * Inside WPRM_Template_Store::atomic(): the template as stored right now. Database templates
	 * are read from the database, without caches; built-in and theme templates from their files.
	 *
	 * @since 20.0.0
	 * @param string $slug Template slug.
	 * @return array|false Template.
	 */
	public static function get_template_in_operation( $slug ) {
		$slug = WPRM_Template_Manager::slugify( $slug );
		$stored = WPRM_Template_Store::read_option( 'wprm_template_' . $slug );
		if ( $stored ) {
			return WPRM_Template_Store::describe( $stored );
		}
		$template = self::get_template( $slug );
		return $template && 'database' !== $template['location'] ? $template : false;
	}

	/**
	 * Fingerprint of what a template shows: its name, HTML, CSS and fonts. A Kitchen update, a save
	 * in the old editor and a plugin or theme update of a file template all change it.
	 *
	 * @since 20.0.0
	 * @param array $template Template.
	 * @return string Fingerprint.
	 */
	public static function fingerprint( $template ) {
		$fonts = isset( $template['fonts'] ) && is_array( $template['fonts'] ) ? array_values( $template['fonts'] ) : array();
		return hash( 'sha256', wp_json_encode( array( (string) $template['name'], (string) $template['html'], (string) $template['css'], $fonts ) ) );
	}

	/**
	 * The base a draft of this template records: durable id, revision and fingerprint.
	 *
	 * @since 20.0.0
	 * @param array $template Template from get_template().
	 * @return array Base.
	 */
	public static function base_of( $template ) {
		$template = WPRM_Template_Store::describe( $template );
		return array(
			'localTemplateId' => (string) $template['localTemplateId'],
			'revision' => intval( $template['revision'] ),
			'fingerprint' => self::fingerprint( $template ),
		);
	}

	/**
	 * Check a base sent by the editor.
	 *
	 * @since 20.0.0
	 * @param mixed $base Base.
	 * @return array|false Base or false.
	 */
	public static function sanitize_base( $base ) {
		if ( ! is_array( $base ) || ! isset( $base['localTemplateId'], $base['revision'], $base['fingerprint'] ) ) {
			return false;
		}
		if ( ! is_string( $base['localTemplateId'] ) || ! preg_match( '/^[a-zA-Z0-9-]{8,64}$/', $base['localTemplateId'] ) || ! is_string( $base['fingerprint'] ) || ! preg_match( '/^[a-f0-9]{64}$/', $base['fingerprint'] ) || ! is_numeric( $base['revision'] ) ) {
			return false;
		}
		return array(
			'localTemplateId' => $base['localTemplateId'],
			'revision' => intval( $base['revision'] ),
			'fingerprint' => $base['fingerprint'],
		);
	}

	/**
	 * Whether a draft was opened from the template as it is now.
	 *
	 * @since 20.0.0
	 * @param array $base     Base of the draft.
	 * @param array $template Template.
	 * @return bool Whether nothing changed.
	 */
	public static function base_matches( $base, $template ) {
		return self::base_of( $template ) === array(
			'localTemplateId' => isset( $base['localTemplateId'] ) ? (string) $base['localTemplateId'] : '',
			'revision' => isset( $base['revision'] ) ? intval( $base['revision'] ) : -1,
			'fingerprint' => isset( $base['fingerprint'] ) ? (string) $base['fingerprint'] : '',
		);
	}

	/**
	 * Whether a stored draft belongs to this template (and not to a deleted one with the same slug).
	 *
	 * @since 20.0.0
	 * @param array|false $draft    Draft.
	 * @param array       $template Template.
	 * @return bool Whether it does.
	 */
	public static function belongs_to( $draft, $template ) {
		$template = WPRM_Template_Store::describe( $template );
		return is_array( $draft ) && isset( $draft['base']['localTemplateId'], $draft['generation'] ) && $draft['base']['localTemplateId'] === $template['localTemplateId'];
	}

	/**
	 * Error for a value the editor sent that is not valid. Nothing is written.
	 *
	 * @since 20.0.0
	 * @param string $message Message.
	 * @param array  $data    Extra data.
	 * @return WP_Error Error.
	 */
	private static function invalid( $message, $data = array() ) {
		return new WP_Error( 'wprm_template_invalid', $message, array_merge( array( 'status' => 400 ), $data ) );
	}

	/**
	 * Check draft content. HTML and CSS are kept exactly as sent. Place and site style choices that
	 * are not valid are refused, never turned into something else.
	 *
	 * @since 20.0.0
	 * @param array      $content  Content: name, html, css, fonts, places, siteStyles. Keys that are
	 *                             not given are not in the result.
	 * @param array|null $template Template the draft is for (to check "@template" places), or null.
	 * @return array|WP_Error Content or a validation error.
	 */
	public static function sanitize_content( $content, $template = null ) {
		if ( ! is_array( $content ) ) {
			return self::invalid( __( 'The draft is not valid.', 'wp-recipe-maker' ) );
		}
		$sanitized = array();
		if ( isset( $content['name'] ) ) {
			if ( ! is_string( $content['name'] ) ) {
				return self::invalid( __( 'The template name is not valid.', 'wp-recipe-maker' ) );
			}
			$sanitized['name'] = sanitize_text_field( $content['name'] );
		}
		foreach ( array( 'html', 'css' ) as $key ) {
			if ( array_key_exists( $key, $content ) ) {
				if ( ! is_string( $content[ $key ] ) ) {
					return self::invalid( __( 'The template code is not valid.', 'wp-recipe-maker' ), array( 'field' => $key ) );
				}
				$sanitized[ $key ] = $content[ $key ];
			}
		}
		if ( isset( $content['fonts'] ) ) {
			if ( ! is_array( $content['fonts'] ) ) {
				return self::invalid( __( 'The template fonts are not valid.', 'wp-recipe-maker' ) );
			}
			$sanitized['fonts'] = array_values( array_map( 'sanitize_text_field', array_filter( $content['fonts'], 'is_string' ) ) );
		}

		// Pending "Used for" changes, published with the template. "@template" stands for the
		// template this draft publishes (its own version when it makes one).
		if ( isset( $content['places'] ) ) {
			if ( ! is_array( $content['places'] ) ) {
				return self::invalid( __( 'The places are not valid.', 'wp-recipe-maker' ) );
			}
			$places = array();
			foreach ( $content['places'] as $place => $value ) {
				if ( ! is_string( $place ) || ! is_string( $value ) || ! preg_match( '/^[a-z-]+:[a-z]+$/', $place ) ) {
					return self::invalid( __( 'One of the places is not valid.', 'wp-recipe-maker' ), array( 'place' => $place ) );
				}
				$places[ $place ] = $value;
			}
			$checked = WPRM_Template_Places::validate_changes( $places, $template );
			if ( is_wp_error( $checked ) ) {
				return $checked;
			}
			$sanitized['places'] = $places;
		}

		// Pending site style values (role => value, '' to unset).
		if ( isset( $content['siteStyles'] ) ) {
			$site_styles = WPRM_Template_Site_Styles::validate_changes( $content['siteStyles'] );
			if ( is_wp_error( $site_styles ) ) {
				return $site_styles;
			}
			$sanitized['siteStyles'] = $site_styles;
		}
		return $sanitized;
	}

	/**
	 * Session id sent by the editor.
	 *
	 * @since 20.0.0
	 * @param mixed $session Session id.
	 * @return string Session id or ''.
	 */
	public static function sanitize_session( $session ) {
		return is_string( $session ) && preg_match( '/^[a-zA-Z0-9-]{8,64}$/', $session ) ? $session : '';
	}

	/**
	 * Generation and revision the editor names.
	 *
	 * @since 20.0.0
	 * @param mixed $expect { generation, revision }.
	 * @return array { generation: string ('' for none), revision: int }.
	 */
	private static function sanitize_expect( $expect ) {
		$expect = is_array( $expect ) ? $expect : array();
		$generation = isset( $expect['generation'] ) && is_string( $expect['generation'] ) && preg_match( '/^[a-f0-9-]{36}$/', $expect['generation'] ) ? $expect['generation'] : '';
		return array(
			'generation' => $generation,
			'revision' => isset( $expect['revision'] ) && is_numeric( $expect['revision'] ) ? intval( $expect['revision'] ) : 0,
		);
	}

	/**
	 * The stored draft of a template, whoever it belongs to. Use get_for() to get the draft of the
	 * template that has the slug now.
	 *
	 * @since 20.0.0
	 * @param string $slug Template slug.
	 * @return array|false Draft or false.
	 */
	public static function get( $slug ) {
		$draft = get_option( self::option_name( $slug ), false );
		return is_array( $draft ) ? $draft : false;
	}

	/**
	 * The draft of a template.
	 *
	 * @since 20.0.0
	 * @param array $template Template.
	 * @return array|false Draft or false.
	 */
	public static function get_for( $template ) {
		$draft = self::get( $template['slug'] );
		return self::belongs_to( $draft, $template ) ? $draft : false;
	}

	/**
	 * Conflict: the draft is not the one the editor has.
	 *
	 * @since 20.0.0
	 * @param array|false $current Current draft.
	 * @return WP_Error Error with the current draft.
	 */
	private static function conflict( $current ) {
		return new WP_Error(
			'wprm_template_draft_conflict',
			$current
				? __( 'This draft was changed in another window or by someone else.', 'wp-recipe-maker' )
				: __( 'This draft was published or thrown away in another window or by someone else.', 'wp-recipe-maker' ),
			array(
				'status' => 409,
				'draft' => $current ? self::describe_draft( $current ) : false,
			)
		);
	}

	/**
	 * Inside atomic(): check that the editor has the current draft.
	 *
	 * @since 20.0.0
	 * @param array|false $current Current draft (of this template).
	 * @param mixed       $expect  { generation, revision } from the editor.
	 * @return true|WP_Error True or a conflict.
	 */
	public static function check_expected( $current, $expect ) {
		$expect = self::sanitize_expect( $expect );
		if ( ! $current ) {
			return '' === $expect['generation'] && 0 === $expect['revision'] ? true : self::conflict( false );
		}
		if ( $expect['generation'] !== $current['generation'] || $expect['revision'] !== intval( $current['revision'] ) ) {
			return self::conflict( $current );
		}
		return true;
	}

	/**
	 * The draft for the editor: the stored one, with a note when the template changed under it.
	 *
	 * @since 20.0.0
	 * @param string $slug Template slug.
	 * @return array|WP_Error { template, draft, baseChanged }.
	 */
	public static function open( $slug ) {
		$template = self::get_template( $slug );
		if ( ! $template ) {
			return new WP_Error( 'wprm_template_missing', __( 'This template no longer exists.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}
		$draft = self::get_for( $template );
		return array(
			'template' => self::describe_template( $template ),
			'draft' => $draft ? self::describe_draft( $draft ) : false,
			// The published template changed since the draft was opened: publishing needs a choice.
			'baseChanged' => $draft ? ! self::base_matches( $draft['base'], $template ) : false,
			// The fonts the published template and its draft really load (an Export carries these):
			// a built-in template loads the bundled fonts its CSS uses, which its stored list lacks.
			'loadedFonts' => array(
				'published' => WPRM_Template_Fonts::get_template_fonts( $template ),
				'draft' => $draft ? WPRM_Template_Fonts::complete_font_list( $template, isset( $draft['fonts'] ) ? $draft['fonts'] : array(), isset( $draft['css'] ) ? $draft['css'] : $template['css'] ) : false,
			),
		);
	}

	/**
	 * Template fields the editor needs.
	 *
	 * @since 20.0.0
	 * @param array $template Template.
	 * @return array Template.
	 */
	public static function describe_template( $template ) {
		$template = WPRM_Template_Store::describe( $template );
		return array(
			'slug' => $template['slug'],
			'name' => $template['name'],
			'type' => $template['type'],
			'location' => $template['location'],
			'premium' => (bool) $template['premium'],
			'custom' => (bool) $template['custom'],
			'kitchen' => isset( $template['kitchen'] ) ? $template['kitchen'] : false,
			'basedOn' => isset( $template['basedOn'] ) ? $template['basedOn'] : false,
			'formatVersion' => isset( $template['formatVersion'] ) ? intval( $template['formatVersion'] ) : 1,
			'revision' => intval( $template['revision'] ),
			'localTemplateId' => $template['localTemplateId'],
			'fingerprint' => self::fingerprint( $template ),
			'html' => $template['html'],
			'css' => $template['css'],
			'fonts' => isset( $template['fonts'] ) && is_array( $template['fonts'] ) ? array_values( $template['fonts'] ) : array(),
			'needsOwnVersion' => self::needs_own_version( $template ),
		);
	}

	/**
	 * Draft fields the editor needs, with the name of who saved it last.
	 *
	 * @since 20.0.0
	 * @param array $draft Draft.
	 * @return array Draft.
	 */
	public static function describe_draft( $draft ) {
		$user = get_userdata( $draft['updatedBy'] );
		$draft['updatedByName'] = $user ? $user->display_name : '';
		return $draft;
	}

	/**
	 * Save a draft.
	 *
	 * The first save starts a draft: it names no generation, and gives the base the editor opened
	 * (localTemplateId, revision and fingerprint from open()). Later saves name the generation and
	 * revision they started from. Keys not in $content keep the draft's value.
	 *
	 * @since 20.0.0
	 * @param string $slug    Template slug.
	 * @param array  $content Draft content.
	 * @param array  $expect  { generation, revision, base }: base is required for a new draft, or
	 *                        'current' to start from the template as it is now (restore).
	 * @param string $session Editor session id.
	 * @return array|WP_Error Saved draft, or a conflict with the current draft.
	 */
	public static function save( $slug, $content, $expect, $session ) {
		$template = self::get_template( $slug );
		if ( ! $template ) {
			return new WP_Error( 'wprm_template_missing', __( 'This template no longer exists.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
		}
		if ( 'modern' !== $template['mode'] ) {
			return new WP_Error( 'wprm_template_legacy', __( 'This template cannot be edited here.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}
		$content = self::sanitize_content( $content, $template );
		if ( is_wp_error( $content ) ) {
			return $content;
		}
		$expect = is_array( $expect ) ? $expect : array();
		$session = self::sanitize_session( $session );
		$name = self::option_name( $template['slug'] );

		return WPRM_Template_Store::atomic( function() use ( $template, $content, $expect, $session, $name ) {
			$current_template = self::get_template_in_operation( $template['slug'] );
			if ( ! $current_template ) {
				return new WP_Error( 'wprm_template_missing', __( 'This template no longer exists.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
			}
			$current = WPRM_Template_Store::read_option( $name );
			if ( ! self::belongs_to( $current, $current_template ) ) {
				// Left over from a deleted template with this slug: not this template's draft.
				$current = false;
			}
			$checked = self::check_expected( $current, $expect );
			if ( is_wp_error( $checked ) ) {
				return $checked;
			}

			if ( $current ) {
				$base = $current['base'];
			} elseif ( isset( $expect['base'] ) && 'current' === $expect['base'] ) {
				$base = self::base_of( $current_template );
			} else {
				$base = self::sanitize_base( isset( $expect['base'] ) ? $expect['base'] : null );
				if ( ! $base ) {
					return self::invalid( __( 'A new draft needs the template it was opened from.', 'wp-recipe-maker' ), array( 'code' => 'base_required' ) );
				}
				if ( $base['localTemplateId'] !== $current_template['localTemplateId'] ) {
					return new WP_Error( 'wprm_template_stale', __( 'This template was deleted and made again since you opened it. Open it again.', 'wp-recipe-maker' ), array( 'status' => 409, 'template' => self::describe_template( $current_template ) ) );
				}
			}

			$draft = array(
				'name' => $current ? $current['name'] : $current_template['name'],
				'html' => $current ? $current['html'] : $current_template['html'],
				'css' => $current ? $current['css'] : $current_template['css'],
				'fonts' => $current ? $current['fonts'] : ( isset( $current_template['fonts'] ) && is_array( $current_template['fonts'] ) ? array_values( $current_template['fonts'] ) : array() ),
			);
			foreach ( array( 'places', 'siteStyles' ) as $key ) {
				if ( $current && isset( $current[ $key ] ) ) {
					$draft[ $key ] = $current[ $key ];
				}
			}
			$draft = array_merge( $draft, $content, array(
				'slug' => $current_template['slug'],
				'type' => $current_template['type'],
				'ownVersion' => self::needs_own_version( $current_template ),
				'generation' => $current ? $current['generation'] : wp_generate_uuid4(),
				'base' => $base,
				'revision' => $current ? intval( $current['revision'] ) + 1 : 1,
				'createdAt' => $current ? $current['createdAt'] : time(),
				'createdBy' => $current ? $current['createdBy'] : get_current_user_id(),
				'updatedAt' => time(),
				'updatedBy' => get_current_user_id(),
				'session' => $session,
			) );
			if ( '' === $draft['name'] ) {
				$draft['name'] = $current_template['name'];
			}
			WPRM_Template_Store::write_option( $name, $draft, 'no' );
			return self::describe_draft( $draft );
		} );
	}

	/**
	 * Inside atomic(): start a draft for a template that has none yet (a copy made in the same
	 * operation, for "Keep both"). Its base is the template as it is now.
	 *
	 * @since 20.0.0
	 * @param array  $template Template as stored (slug, name, type, html, css, fonts, localTemplateId).
	 * @param array  $content  Sanitized content: name, html, css, fonts (written for $template's slug).
	 * @param string $session  Editor session id.
	 * @return array Draft as describe_draft() gives it.
	 */
	public static function start_in_operation( $template, $content, $session ) {
		$template = WPRM_Template_Store::describe( $template );
		$draft = array_merge( array(
			'name' => $template['name'],
			'html' => $template['html'],
			'css' => $template['css'],
			'fonts' => isset( $template['fonts'] ) && is_array( $template['fonts'] ) ? array_values( $template['fonts'] ) : array(),
			'places' => array(),
			'siteStyles' => array(),
		), array_intersect_key( $content, array_flip( array( 'name', 'html', 'css', 'fonts' ) ) ), array(
			'slug' => $template['slug'],
			'type' => $template['type'],
			'ownVersion' => self::needs_own_version( $template ),
			'generation' => wp_generate_uuid4(),
			'base' => self::base_of( $template ),
			'revision' => 1,
			'createdAt' => time(),
			'createdBy' => get_current_user_id(),
			'updatedAt' => time(),
			'updatedBy' => get_current_user_id(),
			'session' => self::sanitize_session( $session ),
		) );
		if ( '' === $draft['name'] ) {
			$draft['name'] = $template['name'];
		}
		WPRM_Template_Store::write_option( self::option_name( $template['slug'] ), $draft, 'no' );
		return self::describe_draft( $draft );
	}

	/**
	 * Keep the draft on top of the template as it is now, after the editor showed the changes made
	 * to it since the draft was opened. The base sent must be the template as it is now: the person
	 * saw exactly that.
	 *
	 * @since 20.0.0
	 * @param string $slug   Template slug.
	 * @param array  $expect { generation, revision } of the draft.
	 * @param mixed  $base   Base of the template the person saw (from open()).
	 * @return array|WP_Error Draft, or a conflict.
	 */
	public static function rebase( $slug, $expect, $base ) {
		$base = self::sanitize_base( $base );
		if ( ! $base ) {
			return self::invalid( __( 'Say which version of the template you looked at.', 'wp-recipe-maker' ) );
		}
		$name = self::option_name( $slug );
		return WPRM_Template_Store::atomic( function() use ( $slug, $expect, $base, $name ) {
			$template = self::get_template_in_operation( $slug );
			if ( ! $template ) {
				return new WP_Error( 'wprm_template_missing', __( 'This template no longer exists.', 'wp-recipe-maker' ), array( 'status' => 404 ) );
			}
			$current = WPRM_Template_Store::read_option( $name );
			$current = self::belongs_to( $current, $template ) ? $current : false;
			if ( ! $current ) {
				return self::conflict( false );
			}
			$checked = self::check_expected( $current, $expect );
			if ( is_wp_error( $checked ) ) {
				return $checked;
			}
			if ( ! self::base_matches( $base, $template ) ) {
				return new WP_Error( 'wprm_template_base_changed', __( 'The template changed again. Look at the changes again.', 'wp-recipe-maker' ), array( 'status' => 409, 'template' => self::describe_template( $template ) ) );
			}
			$current['base'] = $base;
			$current['revision'] = intval( $current['revision'] ) + 1;
			$current['updatedAt'] = time();
			$current['updatedBy'] = get_current_user_id();
			WPRM_Template_Store::write_option( $name, $current, 'no' );
			return self::describe_draft( $current );
		} );
	}

	/**
	 * Throw a draft away. The editor names the generation and revision it has; there is no way to
	 * throw away whatever draft there is.
	 *
	 * @since 20.0.0
	 * @param string $slug   Template slug.
	 * @param array  $expect { generation, revision }.
	 * @return true|WP_Error True, or a conflict.
	 */
	public static function discard( $slug, $expect ) {
		$expect = self::sanitize_expect( $expect );
		if ( '' === $expect['generation'] || ! $expect['revision'] ) {
			return self::invalid( __( 'Say which draft to throw away.', 'wp-recipe-maker' ) );
		}
		$name = self::option_name( $slug );
		return WPRM_Template_Store::atomic( function() use ( $name, $expect ) {
			$current = WPRM_Template_Store::read_option( $name );
			if ( ! $current || ! isset( $current['generation'] ) || $current['generation'] !== $expect['generation'] ) {
				// Already gone, or a newer draft started since: not the one the editor has.
				return $current ? self::conflict( $current ) : true;
			}
			if ( intval( $current['revision'] ) !== $expect['revision'] ) {
				return self::conflict( $current );
			}
			WPRM_Template_Store::delete_option_row( $name );
			return true;
		} );
	}

	/**
	 * Inside atomic(): remove a template's draft and presence (the template is deleted).
	 *
	 * @since 20.0.0
	 * @param string $slug Template slug.
	 */
	public static function forget_in_operation( $slug ) {
		foreach ( array( self::option_name( $slug ), self::presence_option_name( $slug ) ) as $name ) {
			if ( WPRM_Template_Store::option_exists( $name ) ) {
				WPRM_Template_Store::delete_option_row( $name );
			}
		}
	}

	/**
	 * All drafts, for "Resume draft" on the first screen. Reads only the draft rows.
	 *
	 * @since 20.0.0
	 * @return array Slug => { name, generation, revision, updatedAt, updatedBy, updatedByName }.
	 */
	public static function get_all() {
		global $wpdb;
		$rows = $wpdb->get_col( $wpdb->prepare( "SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE %s LIMIT 500", $wpdb->esc_like( 'wprm_template_draft_' ) . '%' ) );
		$templates = WPRM_Template_Manager::get_templates();
		$drafts = array();
		foreach ( $rows as $option ) {
			$draft = get_option( $option, false );
			if ( ! is_array( $draft ) || ! isset( $draft['slug'] ) || ! isset( $templates['modern'][ $draft['slug'] ] ) || ! self::belongs_to( $draft, $templates['modern'][ $draft['slug'] ] ) ) {
				continue;
			}
			if ( self::changes_nothing( $draft, $templates['modern'][ $draft['slug'] ] ) ) {
				// Every change taken back (Undo all changes, or undone one by one): there is nothing
				// to resume or publish, so it is not shown as a draft.
				continue;
			}
			$described = self::describe_draft( $draft );
			$drafts[ $draft['slug'] ] = array(
				'name' => $draft['name'],
				'generation' => $draft['generation'],
				'revision' => $draft['revision'],
				'updatedAt' => $draft['updatedAt'],
				'updatedBy' => $draft['updatedBy'],
				'updatedByName' => $described['updatedByName'],
			);
		}
		return $drafts;
	}

	/**
	 * Whether a draft is the template exactly as readers see it: the same name, HTML, CSS and
	 * fonts as when it started, on the same revision of the template, with no places or site
	 * styles to change.
	 *
	 * @since 20.0.0
	 * @param array $draft    Draft as stored.
	 * @param array $template Template from the template manager.
	 * @return bool Whether publishing it would change nothing.
	 */
	public static function changes_nothing( $draft, $template ) {
		if ( ! empty( $draft['places'] ) || ! empty( $draft['siteStyles'] ) || empty( $draft['base'] ) || ! is_array( $draft['base'] ) ) {
			return false;
		}
		$template = WPRM_Template_Store::describe( $template );
		$base = $draft['base'];
		return isset( $base['fingerprint'], $base['revision'] )
			&& intval( $base['revision'] ) === intval( $template['revision'] )
			&& hash_equals( (string) $base['fingerprint'], self::fingerprint( $draft ) );
	}

	/**
	 * Note that an editor session has a template open and return the other sessions that do.
	 *
	 * @since 20.0.0
	 * @param string $slug    Template slug.
	 * @param string $session Editor session id.
	 * @param bool   $leaving Whether the session closes the template.
	 * @return array List of { session, userId, name, self, seen } for the other sessions.
	 */
	public static function heartbeat( $slug, $session, $leaving = false ) {
		$session = self::sanitize_session( $session );
		$option = self::presence_option_name( $slug );
		$presence = get_option( $option, array() );
		$presence = is_array( $presence ) ? $presence : array();
		$now = time();

		foreach ( $presence as $id => $entry ) {
			if ( ! is_array( $entry ) || $entry['seen'] < $now - self::PRESENCE_TIMEOUT ) {
				unset( $presence[ $id ] );
			}
		}
		if ( $session ) {
			if ( $leaving ) {
				unset( $presence[ $session ] );
			} else {
				$presence[ $session ] = array(
					'userId' => get_current_user_id(),
					'seen' => $now,
				);
			}
		}
		if ( $presence ) {
			update_option( $option, $presence, false );
		} else {
			delete_option( $option );
		}

		$others = array();
		foreach ( $presence as $id => $entry ) {
			if ( $id === $session ) {
				continue;
			}
			$user = get_userdata( $entry['userId'] );
			$others[] = array(
				'session' => $id,
				'userId' => $entry['userId'],
				'name' => $user ? $user->display_name : '',
				// Same person in another tab or window.
				'self' => get_current_user_id() === $entry['userId'],
				'seen' => $entry['seen'],
			);
		}
		return $others;
	}
}
