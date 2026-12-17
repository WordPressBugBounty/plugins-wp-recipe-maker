window.WPRecipeMaker = typeof window.WPRecipeMaker === "undefined" ? {} : window.WPRecipeMaker;

window.WPRecipeMaker.print = {
	hasAccess: () => {
		if ( wprm_public.settings.hasOwnProperty( 'print_access_allowed' ) ) {
			return !! wprm_public.settings.print_access_allowed;
		}

		const access = wprm_public.settings.hasOwnProperty( 'print_access' ) ? wprm_public.settings.print_access : 'everyone';

		if ( 'disabled' === access ) {
			return false;
		}
		if ( 'logged_in' === access && 0 >= parseInt( wprm_public.user ) ) {
			return false;
		}

		return true;
	},
		init: () => {
			document.addEventListener( 'click', function(e) {
				const target = e.target.closest ? e.target.closest( '.wprm-recipe-print, .wprm-print-recipe-shortcode' ) : false;
				if ( target ) {
					WPRecipeMaker.print.onClick( target, e );
				}
			}, false );
		},
	onClick: ( el, e ) => {
		if ( ! WPRecipeMaker.print.hasAccess() ) {
			e.preventDefault();
			return;
		}

		let recipeId = el.dataset.recipeId;

		// Backwards compatibility.
		if ( !recipeId ) {
			const container = el.closest( '.wprm-recipe-container' );

			if ( container ) {
				recipeId = container.dataset.recipeId; 
			}
		}

		// Still no recipe ID? Just follow the link. Override otherwise.
		if ( recipeId ) {
			e.preventDefault();
			recipeId = parseInt( recipeId );
			const printIdentifier = el.dataset.hasOwnProperty( 'printIdentifier' ) ? el.dataset.printIdentifier : recipeId;

			// Optional template to print.
			const template = el.dataset.hasOwnProperty( 'template' ) ? el.dataset.template : '';
			
			// Analytics.
			let location = 'other';

			const parent = el.closest( '.wprm-recipe' );
			if ( parent ) {
				if ( parent.classList.contains( 'wprm-recipe-snippet' ) ) {
					location = 'snippet';
				} else if ( parent.classList.contains( 'wprm-recipe-roundup-item' ) ) {
					location = 'roundup';
				} else {
					location = 'recipe';
				}
			}

			// Actually print.
			const resume = ( handoff ) => {
				window.WPRecipeMaker.analytics.registerAction( recipeId, wprm_public.post_id, 'print', { location } );
				WPRecipeMaker.print.recipeAsIs( recipeId, template, printIdentifier, el.getAttribute( 'href' ), handoff );
			};
			if ( WPRecipeMaker.emailCollection && WPRecipeMaker.emailCollection.maybePrompt( el, recipeId, el.getAttribute( 'href' ), resume ) ) {
				return;
			}
			resume();
		}
	},
	recipeAsIs: ( id, template = '', identifier = false, printUrl = false, handoff = undefined ) => {
		let servings = false,
			system = 1,
			advancedServings = false;

		window.WPRecipeMaker.manager.getRecipe( id ).then( ( recipe ) => {
			if ( recipe ) {
				// Unit System.
				if ( recipe.data.hasOwnProperty( 'currentSystem' ) ) {
					system = recipe.data.currentSystem;
				}

				// Only if servings changed.
				if ( recipe.data.currentServingsParsed !== recipe.data.originalServingsParsed ) {
					servings = recipe.data.currentServingsParsed;
				}

				// Advanced Servings.
				advancedServings = recipe.data.currentAdvancedServings;
			}

			WPRecipeMaker.print.recipe( id, servings, system, advancedServings, template, identifier, printUrl, handoff );
		}, () => {
			// A failed recipe lookup must not strand a reserved print window.
			WPRecipeMaker.print.recipe( id, servings, system, advancedServings, template, identifier, printUrl, handoff );
		} );
	},
	recipe: ( id, servings = false, system = 1, advancedServings = false, template = '', identifier = false, printUrl = false, handoff = undefined ) => {
		let urlArgs = identifier ? identifier : id;
		if ( template ) {
			urlArgs += `/${template}`;
		}

		let url = WPRecipeMaker.print.getUrl( urlArgs );
		if ( ! url ) {
			if ( handoff && handoff.window && ! handoff.window.closed ) handoff.window.close();
			return;
		}

		// Preserve link-specific context only for this recipe's print destination.
		if ( WPRecipeMaker.print.isPrintUrl( printUrl, url ) ) {
			url = printUrl;
		} else {
			const data = window.wprm_recipes && window.wprm_recipes[ `recipe-${id}` ];
			if ( data && data.public_render_context && data.public_render_context.wprm_public_post ) {
				url += ( url.includes( '?' ) ? '&' : '?' ) + 'wprm_public_post=' + encodeURIComponent( data.public_render_context.wprm_public_post );
			}
		}
		const target = wprm_public.settings.print_new_tab ? '_blank' : '_self';

		// Pass along data to print window before opening it.
		const printArgs = {
			id,
			system,
			servings,
			advancedServings,
		};
		try {
			localStorage.setItem( 'wprmPrintArgs', JSON.stringify( printArgs ) );
		} catch ( e ) {
			// Storage unavailable or full. Still open the print page; a new tab gets the args through its onload handler.
			try {
				localStorage.removeItem( 'wprmPrintArgs' );
			} catch {}
		}

		// Open print window.
		let printWindow;
		if ( handoff ) {
			if ( handoff.window && ! handoff.window.closed ) {
				printWindow = handoff.window;
				printWindow.location.replace( url );
			} else {
				printWindow = handoff.tryNewTab && '_blank' === target ? window.open( url, '_blank' ) : null;
				if ( ! printWindow ) printWindow = window.open( url, '_self' );
			}
		} else {
			printWindow = window.open( url, target );
		}

		// Focus on print window when opening in new tab.
		if ( '_blank' === target && printWindow ) {
			printWindow.onload = () => {
				printWindow.focus();

				if ( printWindow.hasOwnProperty( 'WPRMPrint' ) ) {
					printWindow.WPRMPrint.setArgs( printArgs );
				}
			};
		}
	},
	isPrintUrl: ( printUrl, generatedUrl ) => {
		if ( typeof printUrl !== 'string' || ! printUrl.trim() || printUrl.trim().charAt( 0 ) === '#' ) {
			return false;
		}

		try {
			const link = new URL( printUrl, document.baseURI || window.location.href );
			const expected = new URL( generatedUrl );
			if ( ! /^https?:$/.test( link.protocol ) || link.origin !== expected.origin || link.username || link.password
				|| link.pathname.replace( /\/$/, '' ) !== expected.pathname.replace( /\/$/, '' ) ) {
				return false;
			}
			// The PHP print resolver expects the print argument first in a query URL.
			if ( ! wprm_public.permalinks && ! link.search.startsWith( '?' + wprm_public.print_slug + '=' ) ) {
				return false;
			}

			// This includes the configured print argument for plain permalinks and
			// home URL parameters (for example, the language) in either URL format.
			let matches = true;
			expected.searchParams.forEach( ( value, key ) => {
				const values = link.searchParams.getAll( key );
				const expectedValues = expected.searchParams.getAll( key );
				if ( values.length !== expectedValues.length || values.some( ( item, index ) => item !== expectedValues[ index ] ) ) {
					matches = false;
				}
			} );
			return matches;
		} catch ( error ) {
			return false;
		}
	},
	getUrl: ( args ) => {
		if ( ! WPRecipeMaker.print.hasAccess() ) {
			return false;
		}

		const urlParts = wprm_public.home_url.split(/\?(.+)/);
		
		// Ensure base URL always has a trailing slash before appending the slug.
		let printUrl = urlParts[0];
		if ( !printUrl.endsWith( '/' ) ) {
			printUrl += '/';
		}

		if ( wprm_public.permalinks ) {
			printUrl += wprm_public.print_slug + '/' + args;

			if ( urlParts[1] ) {
				printUrl += '?' + urlParts[1];
			}
		} else {
			printUrl += '?' + wprm_public.print_slug + '=' + args;

			if ( urlParts[1] ) {
				printUrl += '&' + urlParts[1];
			}
		}

		return printUrl;
	},
};

ready(() => {
	window.WPRecipeMaker.print.init();
});

function ready( fn ) {
    if (document.readyState != 'loading'){
        fn();
    } else {
        document.addEventListener('DOMContentLoaded', fn);
    }
}
