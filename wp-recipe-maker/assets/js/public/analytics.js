import { analyticsClickSelector } from './analytics-selector';

window.WPRecipeMaker = typeof window.WPRecipeMaker === "undefined" ? {} : window.WPRecipeMaker;

window.WPRecipeMaker.analytics = {
	init: () => {
		if ( wprm_public.settings.analytics_enabled || wprm_public.settings.google_analytics_enabled ) {
			document.addEventListener( 'click', function(e) {
				if ( e._wprmAnalyticsQueued ) {
					return;
				}
				const target = e.target.closest ? e.target.closest( analyticsClickSelector ) : false;
				if ( target ) {
					window.WPRecipeMaker.analytics.checkClick( target, e );
				}
			}, false );
		}
	},
	checkClick: ( target, e ) => {
		if ( target.matches( '[data-wprm-google-preferred-sources]' ) ) {
			const container = target.closest( '.wprm-recipe-container[data-recipe-id]' );
			const recipeId = container ? container.dataset.recipeId : false;
			const meta = {
				mode: target.dataset.wprmGooglePreferredSourcesMode,
			};

			if ( recipeId ) {
				window.WPRecipeMaker.analytics.registerAction( recipeId, wprm_public.post_id, 'google-preferred-sources-button', meta );
			} else {
				// The shortcode can also appear outside a recipe card. GA can still record that click.
				window.WPRecipeMaker.analytics.registerActionGoogleAnalytics( 0, wprm_public.post_id, 'google-preferred-sources-button', meta );
			}
			return true;
		} else if ( target.matches( '.wprm-recipe-jump' ) ) {
			const recipeId = target.dataset.hasOwnProperty( 'recipe' ) ? target.dataset.recipe : false;

			if ( recipeId ) {
				window.WPRecipeMaker.analytics.registerAction( recipeId, wprm_public.post_id, 'jump-to-recipe' );
			}
			return true;
		} else if ( target.matches( '.wprm-recipe-jump-video' ) ) {
			const recipeId = target.dataset.hasOwnProperty( 'recipe' ) ? target.dataset.recipe : false;

			if ( recipeId ) {
				window.WPRecipeMaker.analytics.registerAction( recipeId, wprm_public.post_id, 'jump-to-video' );
			}
			return true;
		} else if ( target.matches( '.wprm-recipe-pin' ) ) {
			const recipeId = target.dataset.hasOwnProperty( 'recipe' ) ? target.dataset.recipe : false;

			if ( recipeId ) {
				window.WPRecipeMaker.analytics.registerAction( recipeId, wprm_public.post_id, 'pin-button' );
			}
			return true;
		} else if ( target.matches( '.wprm-recipe-facebook-share' ) ) {
			const recipeId = target.dataset.hasOwnProperty( 'recipe' ) ? target.dataset.recipe : false;

			if ( recipeId ) {
				window.WPRecipeMaker.analytics.registerAction( recipeId, wprm_public.post_id, 'facebook-share-button' );
			}
			return true;
		} else if ( target.matches( '.wprm-recipe-messenger-share' ) ) {
			const recipeId = target.dataset.hasOwnProperty( 'recipe' ) ? target.dataset.recipe : false;

			if ( recipeId ) {
				window.WPRecipeMaker.analytics.registerAction( recipeId, wprm_public.post_id, 'messenger-share-button' );
			}
			return true;
		} else if ( target.matches( '.wprm-recipe-twitter-share' ) ) {
			const recipeId = target.dataset.hasOwnProperty( 'recipe' ) ? target.dataset.recipe : false;

			if ( recipeId ) {
				window.WPRecipeMaker.analytics.registerAction( recipeId, wprm_public.post_id, 'twitter-share-button' );
			}
			return true;
		} else if ( target.matches( '.wprm-recipe-bluesky-share' ) ) {
			const recipeId = target.dataset.hasOwnProperty( 'recipe' ) ? target.dataset.recipe : false;

			if ( recipeId ) {
				window.WPRecipeMaker.analytics.registerAction( recipeId, wprm_public.post_id, 'bluesky-share-button' );
			}
			return true;
		} else if ( target.matches( '.wprm-recipe-mastodon-share' ) ) {
			const recipeId = target.dataset.hasOwnProperty( 'recipe' ) ? target.dataset.recipe : false;

			if ( recipeId ) {
				window.WPRecipeMaker.analytics.registerAction( recipeId, wprm_public.post_id, 'mastodon-share-button' );
			}
			return true;
		} else if ( target.matches( '.wprm-recipe-tumblr-share' ) ) {
			const recipeId = target.dataset.hasOwnProperty( 'recipe' ) ? target.dataset.recipe : false;

			if ( recipeId ) {
				window.WPRecipeMaker.analytics.registerAction( recipeId, wprm_public.post_id, 'tumblr-share-button' );
			}
			return true;
		} else if ( target.matches( '.wprm-recipe-text-share' ) ) {
			const recipeId = target.dataset.hasOwnProperty( 'recipe' ) ? target.dataset.recipe : false;

			if ( recipeId ) {
				window.WPRecipeMaker.analytics.registerAction( recipeId, wprm_public.post_id, 'text-share-button' );
			}
			return true;
		} else if ( target.matches( '.wprm-recipe-whatsapp-share' ) ) {
			const recipeId = target.dataset.hasOwnProperty( 'recipe' ) ? target.dataset.recipe : false;

			if ( recipeId ) {
				window.WPRecipeMaker.analytics.registerAction( recipeId, wprm_public.post_id, 'whatsapp-share-button' );
			}
			return true;
		} else if ( target.matches( '.wprm-recipe-email-share' ) ) {
			const recipeId = target.dataset.hasOwnProperty( 'recipe' ) ? target.dataset.recipe : false;

			if ( recipeId ) {
				window.WPRecipeMaker.analytics.registerAction( recipeId, wprm_public.post_id, 'email-share-button' );
			}
			return true;
		} else if ( target.matches( '.wprm-recipe-favorite' ) ) {
			const recipeId = target.dataset.hasOwnProperty( 'recipeId' ) ? target.dataset.recipeId : false;

			if ( recipeId ) {
				window.WPRecipeMaker.analytics.registerAction( recipeId, wprm_public.post_id, 'favorite-button', {
					action: target.classList.contains( 'wprm-recipe-favorite-active' ) ? 'remove' : 'add',
				} );
			}
			return true;
		} else if ( target.matches( '.wprm-recipe-add-to-collection-recipe' ) ) {
			const recipeId = target.dataset.hasOwnProperty( 'recipe' ) ? target.dataset.recipeId : false;

			if ( recipeId ) {
				window.WPRecipeMaker.analytics.registerAction( recipeId, wprm_public.post_id, 'add-to-collections-button' );
			}
			return true;
		} else if ( target.matches( '.wprm-recipe-add-to-shopping-list' ) ) {
			const recipeId = target.dataset.hasOwnProperty( 'recipe' ) ? target.dataset.recipeId : false;

			if ( recipeId ) {
				window.WPRecipeMaker.analytics.registerAction( recipeId, wprm_public.post_id, 'add-to-shopping-list-button' );
			}
			return true;
		} else if ( target.matches( '.wprm-recipe-cook-mode' ) ) {
			const recipeId = target.dataset.hasOwnProperty( 'recipeId' ) ? target.dataset.recipeId : false;

			if ( recipeId ) {
				window.WPRecipeMaker.analytics.registerAction( recipeId, wprm_public.post_id, 'cook-mode-button' );
			}
			return true;
		} else if ( target.matches( '.wprm-recipe-equipment a' ) ) {
			const container = target.closest( '.wprm-recipe-equipment-container' );

			if ( container ) {
				const item = target.closest( '.wprm-recipe-equipment-item' );
				const type = item && item.classList.contains( 'wprm-recipe-equipment-item-has-image' ) ? 'image' : 'text';
				const name = item ? item.querySelector( '.wprm-recipe-equipment-name' ) : target;
				const recipeId = container.dataset.recipe; 

				if ( recipeId ) {
					window.WPRecipeMaker.analytics.registerAction( recipeId, wprm_public.post_id, 'equipment-link', {
						url: target.href,
						type,
						name: name ? name.innerText : 'unknown',
					} );
				}
			}
			return true;
		} else if ( target.matches( '.wprm-recipe-ingredient a' ) ) {
			const container = target.closest( '.wprm-recipe-ingredients-container' );

			// Get ingredient name.
			let name = false;
			const parent = target.closest( '.wprm-recipe-ingredient' );
			if ( parent) {
				name = parent.querySelector( '.wprm-recipe-ingredient-name' );
			}

			if ( container ) {
				const recipeId = container.dataset.recipe; 

				if ( recipeId ) {
					window.WPRecipeMaker.analytics.registerAction( recipeId, wprm_public.post_id, 'ingredient-link', {
						url: target.href,
						name: name ? name.innerText : 'unknown',
					} );
				}
			}
			return true;
		} else if ( target.matches( '.wprm-recipe-instruction a' ) ) {
			const container = target.closest( '.wprm-recipe-instructions-container' );

			if ( container ) {
				const recipeId = container.dataset.recipe; 

				if ( recipeId ) {
					window.WPRecipeMaker.analytics.registerAction( recipeId, wprm_public.post_id, 'instruction-link', {
						url: target.href,
					} );
				}
			}
			return true;
		}

		return false;
	},
	registerAction: ( recipeId, postId, type, meta = {} ) => {		
		window.WPRecipeMaker.analytics.registerActionLocal( recipeId, postId, type, meta );
		window.WPRecipeMaker.analytics.registerActionGoogleAnalytics( recipeId, postId, type, meta );
	},
	registerActionOnce: ( recipeId, postId, type, meta = {} ) => {
		const analytics = window.WPRecipeMaker.analytics;

		// Local and Google Analytics are tracked separately, so an action blocked locally (no consent yet)
		// can still be recorded locally after consent, without sending a duplicate Google Analytics event.
		if ( ! analytics.isRegisteredOnce( 'local', recipeId, type ) && analytics.registerActionLocal( recipeId, postId, type, meta ) ) {
			analytics.markRegisteredOnce( 'local', recipeId, type );
		}

		if ( ! analytics.isRegisteredOnce( 'google', recipeId, type ) && analytics.registerActionGoogleAnalytics( recipeId, postId, type, meta ) ) {
			analytics.markRegisteredOnce( 'google', recipeId, type );
		}
	},
	isRegisteredOnce: ( destination, recipeId, type ) => {
		const registered = window.WPRecipeMaker.analytics.registeredActions[ destination ];
		return !! ( registered && registered.hasOwnProperty( `recipe-${recipeId}` ) && registered[`recipe-${recipeId}`].hasOwnProperty( type ) );
	},
	markRegisteredOnce: ( destination, recipeId, type ) => {
		const registered = window.WPRecipeMaker.analytics.registeredActions;

		if ( ! registered.hasOwnProperty( destination ) ) {
			registered[ destination ] = {};
		}
		if ( ! registered[ destination ].hasOwnProperty( `recipe-${recipeId}` ) ) {
			registered[ destination ][`recipe-${recipeId}`] = {};
		}
		registered[ destination ][`recipe-${recipeId}`][ type ] = true;
	},
	registerActionLocal: ( recipeId, postId, type, meta = {} ) => {
		if ( wprm_public.settings.analytics_enabled ) {
			// Respect "Do Not Track" like the server does, so no visitor cookie is written for actions that would be discarded.
			if ( '1' === window.navigator.doNotTrack || '1' === window.doNotTrack ) {
				return false;
			}

			// Ignore these for local tracking, tracked in PHP.
			if ( 'comment-rating' === type || 'user-rating' === type ) {
				return false;
			}

			// Check live WP Consent API "statistics" consent before the visitor cookie is read or written.
			// Denied or unresolved actions are dropped, never queued for later.
			const consent = getAnalyticsConsentState();
			if ( 'allow' !== consent ) {
				if ( 'deny' === consent ) {
					expireAnalyticsVisitorCookie();
				}
				return false;
			}

			let headers = {
				'Accept': 'application/json',
				'Content-Type': 'application/json',
			};

			// Only require nonce when logged in to prevent caching problems for regular visitors.
			if ( 0 < parseInt( wprm_public.user ) ) {
				headers['X-WP-Nonce'] = wprm_public.api_nonce;
			}

			// Register action through API.
			fetch( wprm_public.endpoints.analytics, {
				method: 'POST',
				headers,
				credentials: 'same-origin',
				body: JSON.stringify({
					recipeId,
					postId,
					type,
					meta,
					uid: getAnalyticsVisitorId(),
					nonce: wprm_public.nonce,
				}),
			});

			return true;
		}

		return false;
	},
	registerActionGoogleAnalytics: ( recipeId, postId, type, meta = {} ) => {
		if ( wprm_public.settings.google_analytics_enabled && window.hasOwnProperty( 'gtag' ) ) {
			const event = 'wprm_' + type.replace( /-/g, '_' );
			const label = type.replace( /-/g, ' ' );

			let eventData = {
				event_category: 'wprecipemaker',
				event_label: 'WPRM ' + label.charAt(0).toUpperCase() + label.slice(1),
				wprm_recipe_id: '' + recipeId,
				wprm_post_id: '' + postId,
			};
			
			// Check if recipe object is available.
			const recipe = window.WPRecipeMaker.manager.getRecipeImmediately( recipeId );
			
			if ( recipe ) {
				if ( recipe.data.hasOwnProperty( 'name' ) ) {
					eventData.wprm_recipe_name = recipe.data.name;
				}
				if ( recipe.data.hasOwnProperty( 'slug' ) ) {
					eventData.wprm_recipe_slug = recipe.data.slug;
				}
			}

			// Special case for ratings.
			if ( ( 'comment-rating' === type || 'user-rating' === type ) && meta.hasOwnProperty( 'rating' ) ) {
				eventData.value = meta.rating;
				delete meta.rating;
			}

			// Pass along other meta.
			if ( meta && 'object' === typeof meta ) {
				Object.keys( meta ).forEach( ( key ) => {
					if ( '' !== meta[key] && null !== meta[key] && typeof meta[key] !== 'undefined' ) {
						eventData[`wprm_event_${key}`] = '' + meta[key];
					}
				} );
			}

			window.gtag( 'event', event, eventData );
			return true;
		}

		return false;
	},
	registeredActions: {},
};

ready(() => {
	window.WPRecipeMaker.analytics.init();
});

function ready( fn ) {
    if (document.readyState != 'loading'){
        fn();
    } else {
        document.addEventListener('DOMContentLoaded', fn);
    }
}

function getCookieEntry( name ) {
	if ( ! document.cookie ) {
		return null;
	}

	const cookies = document.cookie.split( ';' );
	for ( let i = 0; i < cookies.length; i++ ) {
		const pair = cookies[ i ];
		const index = pair.indexOf( '=' );
		if ( -1 === index ) {
			continue;
		}

		if ( pair.slice( 0, index ).trim() === name ) {
			return pair.slice( index + 1 ).trim();
		}
	}

	return null;
}

function getCookieValue( name ) {
	const value = getCookieEntry( name );
	return null === value ? '' : value;
}

const ANALYTICS_VISITOR_COOKIE = 'wprm_analytics_visitor';
const ANALYTICS_COOKIE_LIFETIME_DEFAULT = 7776000; // 90 days, keep in sync with WPRM_Analytics.
const ANALYTICS_COOKIE_LIFETIME_MAX = 34560000; // 400 days, keep in sync with WPRM_Analytics.

// Visitor cookie lifecycle is documented in docs/analytics/visitor-cookie.md.
function getAnalyticsVisitorId() {
	const lifetime = normalizeAnalyticsCookieLifetime( wprm_public.settings.analytics_cookie_lifetime );
	const now = Math.floor( Date.now() / 1000 );
	let raw = getCookieValue( ANALYTICS_VISITOR_COOKIE );

	try {
		raw = decodeURIComponent( raw );
	} catch ( e ) {
		raw = '';
	}

	const state = resolveAnalyticsVisitorCookie( raw, now, lifetime, generateAnalyticsVisitorId );

	// Only write when issuing or adopting an ID, never to renew a valid cookie.
	if ( state.write ) {
		setAnalyticsVisitorCookie( state.id, state.issuedAt, lifetime, now );
	}

	return state.id;
}

// Must stay in sync with WPRM_Analytics::normalize_cookie_lifetime().
function normalizeAnalyticsCookieLifetime( lifetime ) {
	let value;

	if ( 'number' === typeof lifetime ) {
		value = lifetime;
	} else if ( 'string' === typeof lifetime && /^\d+(\.\d+)?$/.test( lifetime.trim() ) ) {
		value = parseFloat( lifetime.trim() );
	} else {
		return ANALYTICS_COOKIE_LIFETIME_DEFAULT;
	}

	if ( ! Number.isFinite( value ) || value < 1 ) {
		return ANALYTICS_COOKIE_LIFETIME_DEFAULT;
	}

	return Math.min( Math.floor( value ), ANALYTICS_COOKIE_LIFETIME_MAX );
}

// Must stay in sync with WPRM_Analytics::resolve_visitor_cookie().
function resolveAnalyticsVisitorCookie( raw, now, lifetime, generate ) {
	raw = 'string' === typeof raw ? raw : '';
	let status = '' === raw ? 'missing' : 'invalid';
	const match = raw.match( /^v1\.(\d{1,12})\.([a-z0-9_-]{1,64})$/ );

	if ( match ) {
		const issuedAt = parseInt( match[1], 10 );

		// Future timestamps are tolerated up to one lifetime to absorb client clock skew.
		if ( 0 < issuedAt && issuedAt <= now + lifetime ) {
			if ( issuedAt + lifetime > now ) {
				return { id: match[2], issuedAt, status: 'valid', write: false };
			}
			status = 'expired';
		}
	} else if ( 'missing' !== status && 0 !== raw.indexOf( 'v1.' ) ) {
		// Legacy cookies stored the bare ID. Keep the ID as previously recorded (sanitize_key) so unique counts stay continuous.
		const legacyId = raw.toLowerCase().replace( /[^a-z0-9_\-]/g, '' );

		if ( '' !== legacyId && legacyId.length <= 64 ) {
			return { id: legacyId, issuedAt: now, status: 'legacy', write: true };
		}
	}

	return { id: generate(), issuedAt: now, status, write: true };
}

function generateAnalyticsVisitorId() {
	if ( window.crypto && window.crypto.getRandomValues ) {
		const values = new Uint32Array( 2 );
		window.crypto.getRandomValues( values );

		return Date.now().toString( 36 ) + values[0].toString( 36 ) + values[1].toString( 36 );
	}

	return Date.now().toString( 36 ) + Math.random().toString( 36 ).substring( 2, 12 );
}

function setAnalyticsVisitorCookie( id, issuedAt, lifetime, now ) {
	const expires = issuedAt + lifetime;
	const maxAge = Math.max( 0, expires - now );
	let cookie = ANALYTICS_VISITOR_COOKIE + '=' + encodeURIComponent( 'v1.' + issuedAt + '.' + id ) + '; expires=' + new Date( expires * 1000 ).toUTCString() + '; max-age=' + maxAge + '; path=/; SameSite=Lax';

	if ( 'https:' === window.location.protocol ) {
		cookie += '; Secure';
	}

	document.cookie = cookie;
}

function expireAnalyticsVisitorCookie() {
	if ( '' === getCookieValue( ANALYTICS_VISITOR_COOKIE ) ) {
		return;
	}

	// Same name, host and path as current and legacy (2038) cookies, so this removes either.
	let cookie = ANALYTICS_VISITOR_COOKIE + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; max-age=0; path=/; SameSite=Lax';

	if ( 'https:' === window.location.protocol ) {
		cookie += '; Secure';
	}

	document.cookie = cookie;
}

function getAnalyticsConsentCookiePrefix( api ) {
	if ( api && 'string' === typeof api.cookie_prefix ) {
		return api.cookie_prefix;
	}
	if ( 'undefined' !== typeof wprm_public && wprm_public.settings && 'string' === typeof wprm_public.settings.analytics_consent_cookie_prefix ) {
		return wprm_public.settings.analytics_consent_cookie_prefix;
	}
	return 'wp_consent';
}

/**
 * Live WP Consent API state for the "statistics" category, read on every action.
 * Only site-level config is localized, so cached pages stay identical for all visitors.
 * See docs/analytics/visitor-cookie.md.
 *
 * @return {string} "allow", "deny" (consent absent or denied) or "unresolved" (fail closed, keep the cookie).
 */
function getAnalyticsConsentState() {
	const expected = !! ( 'undefined' !== typeof wprm_public && wprm_public.settings && wprm_public.settings.analytics_consent_api );
	const hasConsentFn = 'function' === typeof window.wp_has_consent;

	if ( ! hasConsentFn && ! expected ) {
		return 'allow';
	}

	const api = window.consent_api && 'object' === typeof window.consent_api ? window.consent_api : {};
	const prefix = getAnalyticsConsentCookiePrefix( api );
	const cookieEntry = getCookieEntry( prefix + '_statistics' );
	const cookieValue = null === cookieEntry ? '' : cookieEntry;

	// Always honor an explicit denial cookie immediately, even before the API script or dynamic consent type resolves.
	if ( 'deny' === cookieValue ) {
		return 'deny';
	}

	if ( ! hasConsentFn ) {
		// WP Consent API is active on the site but its script did not load (yet): fail closed without touching the cookie.
		return 'unresolved';
	}

	const phpWaitForConsent = !! api.waitfor_consent_hook && '0' !== api.waitfor_consent_hook;
	const waitForConsentType = phpWaitForConsent || ( !! window.waitfor_consent_hook && '0' !== window.waitfor_consent_hook );

	// wp_has_consent() returns true while the consent type is unset, so wait for the banner to define it.
	if ( waitForConsentType && ! window.wp_consent_type ) {
		return 'unresolved';
	}

	let consentType = window.wp_consent_type;
	if ( 'undefined' === typeof consentType ) {
		consentType = 'undefined' !== typeof window.wp_fallback_consent_type ? window.wp_fallback_consent_type : api.consent_type;
	}

	// Upstream PHP rejects a present-but-empty statistics cookie in optout mode, while upstream JS treats it as absent.
	// Match PHP so the browser does not create a visitor cookie, send a discarded POST, or consume registerActionOnce().
	if ( consentType && null !== cookieEntry && 'allow' !== cookieValue ) {
		return 'deny';
	}

	if ( ! window.wp_has_consent( 'statistics' ) ) {
		return 'deny';
	}

	// When PHP's waitfor_consent_hook is active, the server requires an explicit "allow" cookie
	// before recording an action. Stay unresolved in the browser too so we do not create an
	// unused visitor cookie, send a discarded POST, or consume registerActionOnce().
	if ( phpWaitForConsent && 'allow' !== cookieValue ) {
		return 'unresolved';
	}

	return 'allow';
}

function listenForAnalyticsConsent() {
	// Runs at bundle load, so never throw when the localized data is missing.
	if ( 'undefined' === typeof wprm_public || ! wprm_public.settings || ! wprm_public.settings.analytics_enabled ) {
		return;
	}

	const check = () => {
		if ( 'deny' === getAnalyticsConsentState() ) {
			expireAnalyticsVisitorCookie();
		}
	};

	// A grant needs no handling: the next action reads consent live. Earlier actions are never replayed.
	document.addEventListener( 'wp_listen_for_consent_change', ( e ) => {
		const changed = e && e.detail ? e.detail : {};

		if ( 'deny' === changed.statistics ) {
			expireAnalyticsVisitorCookie();
		} else {
			check();
		}
	} );
	document.addEventListener( 'wp_consent_type_defined', check );

	// Returning visitors who already denied, and banners that initialized before this script.
	check();

	// WP Consent API enqueues late (PHP_INT_MAX - 100) and emits no readiness event for a static type,
	// so recheck once the document and deferred scripts have finished loading.
	if ( 'loading' === document.readyState ) {
		document.addEventListener( 'DOMContentLoaded', check );
	}
	if ( 'function' === typeof window.addEventListener ) {
		window.addEventListener( 'load', check );
	}
}

// Called after the constants above are initialized.
listenForAnalyticsConsent();
