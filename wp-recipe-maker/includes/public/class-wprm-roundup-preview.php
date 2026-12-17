<?php
/** Read-only rendering of an unsaved roundup item or list in an isolated document. */
class WPRM_Roundup_Preview {
	/** Render the same shortcode and template used by the published item. */
	public static function render( $request ) {
		$params = $request->get_json_params();
		$list = isset( $params['items'] );
		if ( ! is_array( $params ) || strlen( $request->get_body() ) > ( $list ? 1048576 : 131072 ) ) {
			return self::invalid();
		}
		$cards = array();
		$choices = array();
		foreach ( WPRM_Template_Manager::get_templates() as $templates ) {
			foreach ( $templates as $template ) {
				if ( 'roundup' === $template['type'] && ( empty( $template['premium'] ) || WPRM_Addons::is_active( 'premium' ) ) ) {
					$choices[ $template['slug'] ] = array( 'slug' => $template['slug'], 'name' => $template['name'] );
				}
			}
		}
		$preview_template = isset( $params['preview_template'] ) ? $params['preview_template'] : '';
		if ( ! is_string( $preview_template ) || ( '' !== $preview_template && ! isset( $choices[ $preview_template ] ) ) ) {
			return self::invalid();
		}
		if ( isset( $params['list_template'] ) && ! is_string( $params['list_template'] ) ) {
			return self::invalid();
		}
		if ( $list ) {
			if ( ! is_array( $params['items'] ) || count( $params['items'] ) > 500 ) {
				return self::invalid();
			}
			$slug = isset( $params['list_template'] ) ? $params['list_template'] : '';
			$actual = isset( $choices[ $slug ] ) ? $choices[ $slug ] : array( 'slug' => '', 'name' => __( 'Use item defaults', 'wp-recipe-maker' ) );
			$info = array(
				'actual_template' => $actual + array( 'source' => 'list' ),
				'templates'       => array_values( $choices ),
				'skipped'         => 0,
			);
			$invalid = false;
			foreach ( $params['items'] as $item ) {
				$data = isset( $item['data'] ) && is_array( $item['data'] ) ? $item['data'] : array();
				$type = isset( $item['type'] ) ? $item['type'] : '';
				if ( 'text' === $type && isset( $data['text'] ) && is_string( $data['text'] ) ) {
					// Preview formatted prose without running arbitrary shortcodes from the request.
					$cards[] = wp_kses_post( $data['text'] );
					continue;
				}
				if ( 'roundup' === $type ) {
					$card = self::prepare_item( $data, $params, true );
					if ( is_wp_error( $card ) && 'wprm_roundup_preview_forbidden' === $card->get_error_code() ) {
						return $card;
					}
					if ( '' === $card ) {
						// Missing sources can leave a valid list with nothing to display.
						++$info['skipped'];
						continue;
					}
					if ( is_array( $card ) ) {
						$cards[] = $card;
						continue;
					}
				}
				// Skip a malformed row without losing the other cards.
				$invalid = true;
				++$info['skipped'];
			}
			if ( ! $cards && $invalid ) {
				return self::invalid();
			}
		} else {
			if ( ! isset( $params['item'] ) || ! is_array( $params['item'] ) ) {
				return self::invalid();
			}
			$atts = self::prepare_item( $params['item'], $params, false );
			if ( is_wp_error( $atts ) ) {
				return $atts;
			}
			$id = isset( $atts['id'] ) ? $atts['id'] : '0';
			$recipe = intval( $id ) ? WPRM_Recipe_Manager::get_recipe( intval( $id ) ) : false;
			$actual_slug = isset( $atts['template'] ) ? trim( $atts['template'] ) : '';
			$actual = WPRM_Recipe_Roundup::resolve_template( $actual_slug, $recipe ? $recipe->type() : 'food' );
			$source = $actual && $actual_slug === $actual['slug'] ? ( isset( $params['list_template'] ) && 'default' !== $params['list_template'] ? 'list' : 'item' ) : 'settings';
			$cards[] = $atts;
			$info = array(
				'actual_template' => array( 'slug' => $actual ? $actual['slug'] : '', 'name' => $actual ? $actual['name'] : __( 'No template', 'wp-recipe-maker' ), 'source' => $source ),
				'templates' => array_values( $choices ),
			);
		}

		// Register frontend assets before rendering; the actual shortcode queues its dependencies.
		// Only print styles. This is a static card preview, not an executable copy of the page.
		ob_start();
		wp_enqueue_scripts();
		ob_end_clean();
		$context = WPRM_Template_Shortcodes::get_recipe_context();
		// Summary shortcodes may reference other recipes or lists. Check those IDs too.
		$guard = function ( $output, $tag, $attributes ) {
			if ( 0 === strpos( $tag, 'wprm-' ) && is_array( $attributes ) && ! empty( $attributes['id'] ) && is_numeric( $attributes['id'] ) && ! self::can_preview_post( intval( $attributes['id'] ) ) ) {
				return '';
			}
			return $output;
		};
		add_filter( 'pre_do_shortcode_tag', $guard, 10, 3 );
		try {
			$html = '';
			foreach ( $cards as $card ) {
				if ( is_string( $card ) ) {
					$html .= $card;
					continue;
				}
				// A temporary template choice never changes the saved item or list.
				if ( '' !== $preview_template ) {
					$card['template'] = $preview_template;
				}
				foreach ( $card as $key => $value ) {
					$card[ $key ] = WPRM_List_Shortcode::clean_up_shortcode_attribute( $value );
				}
				$html .= WPRM_Recipe_Roundup::shortcode( $card );
			}
			if ( $list && '' !== trim( $html ) ) {
				$html = '<div class="wprm-list">' . WPRM_Shortcode_Other::recipe_counter_total( $html ) . '</div>';
			}
		} finally {
			remove_filter( 'pre_do_shortcode_tag', $guard, 10 );
			WPRM_Template_Shortcodes::set_current_recipe_id( ...$context );
		}
		ob_start();
		wp_print_styles();
		WPRM_Template_Manager::templates_css();
		WPRM_Assets::custom_css();
		wp_custom_css_cb();
		$styles = ob_get_clean();
		// Effective theme settings include any Site Editor overrides. Resolve CSS units in the preview document.
		$content_size = function_exists( 'wp_get_global_settings' ) ? wp_get_global_settings( array( 'layout', 'contentSize' ) ) : '';
		$content_size = is_string( $content_size ) && strlen( $content_size ) <= 1024 ? trim( $content_size ) : '';
		$document = '<!doctype html><html lang="' . esc_attr( get_bloginfo( 'language' ) ) . '" dir="' . ( is_rtl() ? 'rtl' : 'ltr' ) . '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
			. '<meta http-equiv="Content-Security-Policy" content="script-src &#39;none&#39;; object-src &#39;none&#39;; frame-src &#39;none&#39;; base-uri &#39;none&#39;; form-action &#39;none&#39;">'
			. $styles . '<style>html{margin:0!important;min-width:0}body{margin:0!important;padding:20px;box-sizing:border-box;min-width:0}img{max-width:100%}</style></head><body>' . $html . '</body></html>';
		$response = new WP_REST_Response( $info + array(
			'document' => $document,
			'content_size' => $content_size ?: '680px',
			'empty' => '' === trim( $html ),
		) );
		$response->header( 'Cache-Control', 'private, no-store' );
		return $response;
	}

	private static function prepare_item( $item, $params, $list ) {
		$atts = array();
		foreach ( array( 'id', 'link', 'image', 'image_url', 'credit', 'summary', 'name', 'button', 'template', 'nofollow', 'newtab' ) as $key ) {
			if ( isset( $item[ $key ] ) ) {
				if ( ! is_scalar( $item[ $key ] ) ) { return self::invalid(); }
				$atts[ $key ] = (string) $item[ $key ];
			}
		}
		if ( isset( $params['list_template'] ) ) {
			$atts = WPRM_List_Shortcode::roundup_item_attributes( $atts, $params['list_template'] );
		}
		$id = isset( $atts['id'] ) ? $atts['id'] : '0';
		if ( ! ctype_digit( $id ) ) { return self::invalid(); }
		if ( intval( $id ) ) {
			if ( $list && ( ! get_post( intval( $id ) ) || 'trash' === get_post_status( intval( $id ) ) ) ) {
				return '';
			}
			if ( ! self::can_preview_post( intval( $id ) ) ) {
				return new WP_Error( 'wprm_roundup_preview_forbidden', __( 'You are not allowed to preview this item.', 'wp-recipe-maker' ), array( 'status' => 403 ) );
			}
		} elseif ( $list ) {
			// Saved lists can also contain site-relative and scheme-less links.
			if ( empty( $atts['link'] ) || ! esc_url_raw( $atts['link'] ) ) { return self::invalid(); }
		} elseif ( empty( $atts['link'] ) || ! preg_match( '~^https?://~i', $atts['link'] ) || ! wp_parse_url( $atts['link'], PHP_URL_HOST ) ) {
			return self::invalid();
		}

		return $atts;
	}

	private static function can_preview_post( $id ) {
		$post = get_post( $id );
		if ( ! $post ) { return false; }
		// Published recipes are embeddable even when their post type has no public URL.
		$published_recipe = WPRM_POST_TYPE === $post->post_type && 'publish' === $post->post_status && current_user_can( 'read_post', $id );
		return current_user_can( 'edit_post', $id ) || ( ! $post->post_password && ( $published_recipe || is_post_publicly_viewable( $post ) ) );
	}

	private static function invalid() {
		return new WP_Error( 'wprm_roundup_preview_invalid', __( 'Select a recipe or enter a complete website URL before previewing.', 'wp-recipe-maker' ), array( 'status' => 400 ) );
	}
}
