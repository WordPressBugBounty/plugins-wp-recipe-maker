(function() {
	tinymce.PluginManager.add('wprecipemaker', function(editor, url) {
		function replaceShortcodes(content) {
			return content.replace(/\[wprm-recipe ([^\]]*)\]/g, function(match) {
				return html(match);
			});
		}

		function html(data) {
			var id = data.match(/id="?'?(\d+)/i);
			
			if(!id) {
				return data;
			}

			data = window.encodeURIComponent(data);

			var ajax_data = {
				action: 'wprm_shortcode_preview',
				security: wprm_admin.nonce,
				recipe_id: id[1]
			};

			// The recipe stays in the post when its preview fails: only the preview is missing. Say so in
			// the placeholder, and tell the shared notice (this file is not bundled, so it sends the event itself).
			var previewFailed = function(jqXHR) {
				var content = editor.getContent({format: 'raw'});
				content = content.replace('>Loading WP Recipe Maker #' + id[1] + '<', '>' + text('WP Recipe Maker recipe #%id%. The preview could not be loaded, the recipe is still in the post.').replace('%id%', id[1]) + '<');
				editor.setContent(content);
				reportFailure(jqXHR);
			};

			jQuery.post(wprm_admin.ajax_url, ajax_data, function(preview, textStatus, jqXHR) {
				// A failed nonce check answers 200 with an empty body (or "0", "-1"): a real preview
				// always starts with the recipe's name.
				var body = 'string' === typeof preview ? preview.trim() : '';
				if ('' === body || '0' === body || '-1' === body) {
					previewFailed(jqXHR);
					return;
				}

				var content = editor.getContent({format: 'raw'});
				content = content.replace('>Loading WP Recipe Maker #' + id[1] + '<', '>' + preview + '<');
				editor.setContent(content);
			}, 'html').fail(previewFailed);

			return '<span class="wprm-placeholder" contentEditable="false">&nbsp;</span><div class="wprm-shortcode" contentEditable="false" ' +
					'data-wprm-recipe="' + id[1] + '" data-wprm-shortcode="' + data + '" data-mce-resize="false" data-mce-placeholder="1">Loading WP Recipe Maker #' + id[1] + '</div><span class="wprm-placeholder" contentEditable="false">&nbsp;</span>';
		}

		// A text from the admin translations (templates/admin/translations.php), or the English one.
		function text(english) {
			var translations = window.wprm_admin && wprm_admin.translations ? wprm_admin.translations : {};
			var translated = translations[english] ? translations[english] : english;
			return String(translated).replace(/[<>&"]/g, function(character) {
				return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[character];
			});
		}

		// The failure in the shape of shared/RequestFailure.js describeRequestFailure(), sent to the notice host.
		function reportFailure(jqXHR) {
			var status = parseInt(jqXHR && jqXHR.status) || 0;
			var body = jqXHR && 'string' === typeof jqXHR.responseText ? jqXHR.responseText : '';
			var trimmed = body.trim();
			// The same rules as shared/AjaxWrapper.js isLoggedOutResponse(). The 2xx cases come from the
			// success callback above, which sends an empty or "0" answer here.
			var ok = 200 <= status && status < 300;
			var loggedOut = '-1' === trimmed || ( '0' === trimmed && ( 400 === status || ok ) ) || ( ok && '' === trimmed );
			var failure = {
				transport: 'ajax',
				kind: ! status ? 'network' : ( loggedOut ? 'logged-out' : 'http' ),
				method: 'POST',
				endpoint: false,
				action: 'wprm_shortcode_preview',
				url: wprm_admin.ajax_url,
				redirected: false,
				status: status,
				statusText: jqXHR && jqXHR.statusText ? jqXHR.statusText : '',
				code: false,
				serverMessage: false,
				wordpressError: false,
				bodyText: body,
				errorMessage: false
			};

			try {
				document.dispatchEvent(new CustomEvent('wprm:request-failure', { detail: { failure: failure, handled: false } }));
			} catch (e) {
				// Without the notice the placeholder says enough.
			}
		}

		function restoreShortcodes(content) {
			function getAttr(str, name) {
				name = new RegExp(name + '=\"([^\"]+)\"').exec(str);
				return name ? window.decodeURIComponent(name[1]) : '';
			}

			content = content.replace(/<p><span class="wprm-(?=(.*?span>))\1\s*<\/p>/g, '');
			content = content.replace(/<span class="wprm-.*?span>/g, '');

			return content.replace(/(?:<p(?: [^>]+)?>)*(<div [^>]+>[\s\S]*?<\/div>)(?:<\/p>)*/g, function(match, div) {
				var data = getAttr(div, 'data-wprm-shortcode');

				if (data) {
					return '<p>' + data + '</p>';
				}

				return match;
			});
		}

		// The admin colour is set on the parent body, outside the editor iframe.
		editor.on('init', function() {
			var accent = window.getComputedStyle(document.body).getPropertyValue('--wprm-admin-accent');
			if (accent) {
				editor.getBody().style.setProperty('--wprm-admin-accent', accent);
			}
		});

		// TinyMCE normally turns Enter into a new paragraph, even on a focused button.
		editor.on('keydown', function(event) {
			if ((event.key === 'Enter' || event.key === ' ') && jQuery(event.target).is('.wprm-preview-bar button')) {
				event.preventDefault();
				event.stopImmediatePropagation();
				event.target.click();
			}
		}, true);

		// A click includes keyboard activation of the buttons inside the non-editable preview.
		editor.on('click', function(event) {
			var shortcode = jQuery(event.target).closest('.wprm-shortcode');

			if (shortcode.length > 0) {
				if (jQuery(event.target).closest('[data-wprm-recipe-remove]').length) {
					var text = wprm_admin.text;
					// The plugin's own dialog where the shared bundle is loaded, the browser's otherwise.
					var remove = window.WPRM_Dialog ? window.WPRM_Dialog.confirm({
						title: text.shortcode_remove_title || text.shortcode_remove,
						message: text.shortcode_remove_message,
						confirmLabel: text.shortcode_remove_confirm,
						destructive: true,
					}) : Promise.resolve(confirm(text.shortcode_remove));

					remove.then(function(confirmed) {
						if (confirmed && shortcode[0].parentNode) {
							editor.undoManager.transact(function() {
								editor.dom.remove(shortcode[0]);
							});
						}
					});
				} else {
					var id = shortcode.data('wprm-recipe');
					WPRM_Modal.open( 'recipe', {
						recipeId: id,
						usagePostId: ( document.querySelector( '#post_ID' ) || {} ).value,
						saveCallback: ( recipe ) => {
							// Refresh tinyMCE.
							if ( typeof tinyMCE !== 'undefined' && tinyMCE.get(editor.id) && !tinyMCE.get(editor.id).isHidden() ) {
								tinyMCE.get(editor.id).focus(true);
								tinyMCE.activeEditor.setContent(tinyMCE.activeEditor.getContent());
							}
						},
					} );
				}
			}
		});

		editor.on('BeforeSetContent', function(event) {
			if(event.content.indexOf('<yoastmark') === -1) {
				event.content = event.content.replace(/(<p>)?\s*<span class="wprm-placeholder" data-mce-contenteditable="false">&nbsp;<\/span>\s*(<\/p>)?/gi,'');
				event.content = event.content.replace(/^(\s*<p>)(\s*\[wprm-recipe)/, '$1<span class="wprm-placeholder" contentEditable="false">&nbsp;</span>$2');
				event.content = replaceShortcodes(event.content);
			}
		});

		editor.on('PostProcess', function(event) {
			if (event.get) {
				event.content = restoreShortcodes(event.content);
			}
		});
	});
})();
