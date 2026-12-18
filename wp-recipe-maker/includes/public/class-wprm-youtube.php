<?php
/**
 * Site-wide YouTube metadata choice. The old terms switch defaulted to true
 * and cannot establish agreement to the new service.
 *
 * @package WP_Recipe_Maker
 */
class WPRM_YouTube {
	const POLICY = 'youtube-metadata-privacy.html';
	const NOTICE = 'youtube_metadata_setup';

	/** Only an explicit selection enables a route. Never silently switch routes. */
	public static function service() {
		$choice = WPRM_Settings::get( 'metadata_youtube_service' );
		if ( 'proxy' === $choice || ( 'personal' === $choice && '' !== trim( (string) WPRM_Settings::get( 'metadata_youtube_api_key' ) ) ) ) {
			return $choice;
		}
		return false;
	}

	/** Sites that deliberately switched this off should not be prompted. */
	public static function pending( $settings = null ) {
		$settings = $settings ?? WPRM_Settings::get_settings();
		return ! isset( $settings['metadata_youtube_service'] )
			&& ( ! isset( $settings['metadata_youtube_agree_terms'] ) || $settings['metadata_youtube_agree_terms'] );
	}

	public static function editor_options() {
		if ( ! current_user_can( 'manage_options' ) || ! self::pending() ) {
			return false;
		}
		return array(
			'hasKey' => '' !== trim( (string) WPRM_Settings::get( 'metadata_youtube_api_key' ) ),
			'policy' => WPRM_URL . self::POLICY,
			'prompt' => ! get_user_option( 'wprm_youtube_prompt_seen' ),
		);
	}

	/** The modal only handles initial setup. Later changes go through Settings. */
	public static function setup( $request ) {
		$body = $request->get_json_params();
		$choice = $body['choice'] ?? '';
		if ( 'later' === $choice ) {
			update_user_option( get_current_user_id(), 'wprm_youtube_prompt_seen', 1 );
			return array( 'deferred' => true );
		}
		if ( ! in_array( $choice, array( 'personal', 'proxy' ), true ) || true !== ( $body['accepted'] ?? false ) ) {
			return new WP_Error( 'wprm_youtube_choice', __( 'Choose a service and accept the terms before enabling video details.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
		}
		$update = array( 'metadata_youtube_service' => $choice );
		if ( isset( $body['key'] ) ) {
			if ( 'personal' !== $choice || ! is_string( $body['key'] ) || ! preg_match( '/^[a-zA-Z0-9_-]{20,128}$/D', trim( $body['key'] ) ) ) {
				return new WP_Error( 'wprm_youtube_key', __( 'Check your YouTube Data API key.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
			}
			$update['metadata_youtube_api_key'] = trim( $body['key'] );
		}
		$result = WPRM_Settings::update_settings_if( $update, function( $current, $changes ) use ( $choice ) {
			// Check under the settings lock so a stale dialog cannot replace a key or another admin's decision.
			$stored = get_option( 'wprm_settings', array() );
			$has_key = '' !== trim( (string) $current['metadata_youtube_api_key'] );
			$needs_key = 'personal' === $choice && ! $has_key;
			if ( ! self::pending( $stored ) || $needs_key !== isset( $changes['metadata_youtube_api_key'] ) ) {
				return new WP_Error( 'wprm_youtube_changed', __( 'Review the current video metadata settings before continuing.', 'wp-recipe-maker' ), array( 'status' => 409 ) );
			}
			return true;
		} );
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		$id = absint( $body['recipeId'] ?? 0 );
		if ( $id && WPRM_POST_TYPE === get_post_type( $id ) && current_user_can( 'edit_post', $id ) ) {
			WPRM_MetadataVideo::schedule_refresh( WPRM_Recipe_Manager::get_recipe( $id ), true );
		}
		return array( 'enabled' => self::service() === $choice );
	}

	/** Match links, embed markup and the YouTube Lyte shortcode, never arbitrary video providers. */
	public static function is_embed( $embed ) {
		return is_string( $embed ) && preg_match( '~(?:^|//|[\s"\x27])(?:[a-z0-9-]+\.)*(?:youtube(?:-nocookie)?\.com|youtu\.be)/|\[lyte\s[^\]]*\bid\s*=~i', $embed );
	}

	public static function notice( $notices ) {
		global $wpdb;
		if ( ! current_user_can( 'manage_options' ) || ! self::pending() || get_user_option( 'wprm_youtube_prompt_seen' ) || WPRM_Notices::is_dismissed( self::NOTICE ) ) {
			return $notices;
		}
		// Avoid scanning instructions on each admin page load. Check the actual video fields, not links in directions.
		$found = get_transient( 'wprm_youtube_has_videos' );
		if ( false === $found || is_numeric( $found ) ) {
			// Limit recipe loads per request, including sites with many links in ordinary instruction text.
			$rows = $wpdb->get_results( $wpdb->prepare(
				"SELECT m.meta_id, m.post_id FROM {$wpdb->postmeta} m
				INNER JOIN {$wpdb->posts} p ON p.ID = m.post_id
				WHERE m.meta_id > %d AND p.post_type = %s AND p.post_status NOT IN ('trash','auto-draft')
				AND (m.meta_key = 'wprm_video_embed' OR (m.meta_key = 'wprm_instructions' AND m.meta_value LIKE '%%embed%%'))
				AND (m.meta_value LIKE '%%youtu%%' OR m.meta_value LIKE '%%[lyte %%')
				ORDER BY m.meta_id LIMIT 20", (int) $found, WPRM_POST_TYPE
			) );
			$found = 'no';
			foreach ( (array) $rows as $row ) {
				$recipe = WPRM_Recipe_Manager::get_recipe( $row->post_id );
				if ( $recipe && self::has_youtube( $recipe ) ) {
					$found = 'yes';
					break;
				}
				if ( 20 === count( $rows ) ) {
					$found = (int) $row->meta_id;
				}
			}
			set_transient( 'wprm_youtube_has_videos', $found, HOUR_IN_SECONDS );
		}
		if ( 'yes' === $found ) {
			$notices[] = array(
				'id' => self::NOTICE,
				'capability' => 'manage_options',
				'location' => array( 'wprm_dashboard', 'wprm_manage', 'wprm_settings', 'wprm_tools' ),
				'title' => __( 'Set up YouTube video details', 'wp-recipe-maker' ),
				'text' => __( 'Your recipes include YouTube videos. Choose how to refresh video details for search engines before saved details expire. Videos will still play without this feature.', 'wp-recipe-maker' ),
				'actions' => array( array(
					'label' => __( 'Review video settings', 'wp-recipe-maker' ),
					'url' => admin_url( 'admin.php?page=wprm_settings#metadata_youtube_service' ),
				) ),
			);
		}
		return $notices;
	}

	public static function has_youtube( $recipe ) {
		if ( ! $recipe->video_id() && self::is_embed( $recipe->video_embed() ) ) {
			return true;
		}
		foreach ( $recipe->instructions() as $group ) {
			foreach ( $group['instructions'] ?? array() as $step ) {
				if ( 'tip' !== ( $step['type'] ?? '' ) && 'embed' === ( $step['video']['type'] ?? '' ) && self::is_embed( $step['video']['embed'] ?? '' ) ) {
					return true;
				}
			}
		}
		return false;
	}
}

add_filter( 'wprm_admin_notices', array( 'WPRM_YouTube', 'notice' ) );
add_filter( 'wprm_settings_export_exclusions', function( $ids ) {
	$ids[] = 'metadata_youtube_service';
	$ids[] = 'metadata_youtube_api_key';
	return $ids;
} );
add_filter( 'wprm_per_site_notice_ids', function( $ids ) {
	$ids[] = WPRM_YouTube::NOTICE;
	return $ids;
} );
