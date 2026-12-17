/**
 * The Template Editor's canvas frame: nothing a click on the card does is saved, and nothing leaves
 * the editor (round 8). Printed inline at the top of the canvas page's head, before any other
 * script, so every script of the card runs with it. Every preview of the editor uses that page
 * (the editing canvas, the previews in dialogs, History, the review, the gallery), so all of them
 * are guarded the same way.
 *
 * - Requests that write (favorites, collections, shopping list, private notes, ratings, analytics,
 *   anything else that is not a plain read) are not sent. They get a local answer, so the script
 *   that asked goes on as it would on the site, without errors: where the answer can say "done"
 *   without the site (a favorite, a private note) the card shows its "after" look; elsewhere the
 *   answer is the site's "no" and the card stays as it was.
 * - The few requests that are sent as POST but only read (the recipe's data for servings and units,
 *   the ratings summary, the favorites list, a sanitized text, the cart's contents) go as usual.
 * - window.open opens nothing; alert, confirm and prompt show nothing; forms never submit;
 *   navigator.sendBeacon sends nothing.
 * - localStorage and sessionStorage are copies in memory: what the card reads is there, what it
 *   writes is gone with the frame (the owner's own browser data is left alone). Cookies can be
 *   read and not written (the analytics script gives every visitor a cookie).
 * - A link is never opened by a middle click or dragged out of the frame (a plain click is the
 *   canvas's own business: it selects, or tries the block).
 * - A read that is a write in disguise is held back too: a GET with _method or with
 *   X-HTTP-Method-Override, and admin-ajax by GET.
 *
 * This holds what the plugin's own visitor scripts do. It is not a wall against hostile code: the
 * frame is on the site's own origin (the editor reads and marks its content), and the template's
 * own scripts never run there in the first place (app/canvas/inert.js).
 *
 * Each request held back is listed in wprmTemplateCanvasGuard.held and announced with the event
 * "wprm-template-canvas-held" on the window ({ detail: { kind, method, url } }).
 *
 * Plain ES5 without the DOM in decide(), so tests can load it (tests/checks/template-editor-round8.test.cjs).
 */
( function ( win ) {
	'use strict';
	if ( ! win || win.wprmTemplateCanvasGuard ) {
		return;
	}

	// The part of a REST address after its namespace, also for sites without pretty links
	// (?rest_route=/wp-recipe-maker/v1/...).
	function restPath( url ) {
		var text = String( url || '' );
		try {
			text = decodeURIComponent( text );
		} catch ( e ) {
			// Keep it as it is.
		}
		var match = /\/wp-recipe-maker\/v1(\/[^?&#]*)/.exec( text );
		return match ? match[ 1 ].replace( /\/+$/, '' ) : null;
	}

	// The "action" of an admin-ajax request: a FormData, URLSearchParams or url-encoded text body.
	function ajaxAction( url, body ) {
		if ( ! /admin-ajax\.php/.test( String( url || '' ) ) ) {
			return null;
		}
		if ( body && 'function' === typeof body.get ) {
			return body.get( 'action' );
		}
		var match = /(?:^|&)action=([^&]*)/.exec( 'string' === typeof body ? body : '' );
		return match ? decodeURIComponent( match[ 1 ] ) : '';
	}

	function parse( body ) {
		if ( 'string' !== typeof body ) {
			return null;
		}
		try {
			return JSON.parse( body );
		} catch ( e ) {
			return null;
		}
	}

	/**
	 * What happens to a request from the card.
	 *
	 * @param {string} method HTTP method.
	 * @param {string} url    Address.
	 * @param {*}      body   Body as given to fetch or XMLHttpRequest.send.
	 * @return {object} { send: true } or { send: false, kind, status, answer }.
	 */
	function decide( method, url, body, override ) {
		var verb = String( method || 'GET' ).toUpperCase();
		var text = String( url || '' );
		// WordPress reads the real method from _method or from the X-HTTP-Method-Override header.
		var inUrl = /[?&]_method=([a-z]+)/i.exec( text );
		if ( override || inUrl ) {
			verb = String( override || inUrl[ 1 ] ).toUpperCase();
		}
		if ( 'GET' === verb || 'HEAD' === verb || 'OPTIONS' === verb ) {
			// admin-ajax runs its action for a GET as well.
			if ( /admin-ajax\.php/.test( text ) && ! /[?&]action=wprmp_get_cart_data(&|#|$)/.test( text ) ) {
				return { send: false, kind: 'other', status: 200, answer: { success: false, data: 'Not sent from the Template Editor.' } };
			}
			return { send: true };
		}
		var path = restPath( url );
		var data = parse( body );
		if ( null !== path ) {
			// Sent as POST, but they only read.
			if ( 'POST' === verb && /^\/manage\/recipe\/\d+$/.test( path ) && data && 'frontend' === data.format ) {
				return { send: true };
			}
			if ( 'POST' === verb && ( '/utilities/sanitize' === path || '/user-rating/summary-popup' === path || '/favorites/render' === path ) ) {
				return { send: true };
			}
			// A favorite: the site would answer with the list as it is now; the card shows it as added or removed.
			if ( /^\/favorites\/(\d+(\/data)?|merge)$/.test( path ) ) {
				var storage = data && data.favorites && 'object' === typeof data.favorites ? data.favorites : {};
				return { send: false, kind: 'favorite', status: 200, answer: { favorites: Array.isArray( storage.favorites ) ? storage.favorites : [], data: storage.data && 'object' === typeof storage.data ? storage.data : {} } };
			}
			// Private notes: kept for the session of the frame, as if saved.
			if ( /^\/private-notes\/\d+$/.test( path ) ) {
				return { send: false, kind: 'private-notes', status: 200, answer: true };
			}
			// Collections and the shopping list: the button comes back as it was.
			if ( /collection/.test( path ) || /shopping-list/.test( path ) ) {
				return { send: false, kind: 'collection', status: 200, answer: true };
			}
			if ( /^\/user-rating\/\d+$/.test( path ) ) {
				return { send: false, kind: 'rating', status: 403, answer: { code: 'wprm_template_canvas', message: 'Not sent from the Template Editor.' } };
			}
			if ( /^\/analytics/.test( path ) ) {
				return { send: false, kind: 'analytics', status: 200, answer: true };
			}
			return { send: false, kind: 'other', status: 403, answer: { code: 'wprm_template_canvas', message: 'Not sent from the Template Editor.' } };
		}
		var action = ajaxAction( url, body );
		if ( null !== action ) {
			if ( 'wprmp_get_cart_data' === action ) {
				return { send: true };
			}
			return { send: false, kind: 'wprm_user_rate_recipe' === action ? 'rating' : 'other', status: 200, answer: { success: false, data: 'Not sent from the Template Editor.' } };
		}
		// Comments, other sites, anything else that writes.
		return { send: false, kind: 'other', status: 403, answer: { code: 'wprm_template_canvas', message: 'Not sent from the Template Editor.' } };
	}

	var guard = {
		decide: decide,
		held: [],
	};
	win.wprmTemplateCanvasGuard = guard;

	function hold( kind, method, url ) {
		var entry = { kind: kind, method: String( method || '' ).toUpperCase(), url: String( url || '' ) };
		guard.held.push( entry );
		try {
			win.dispatchEvent( new win.CustomEvent( 'wprm-template-canvas-held', { detail: entry } ) );
		} catch ( e ) {
			// Nothing listens in an old browser.
		}
	}

	// Only in a page (tests load this file without a document to try decide()).
	if ( ! win.document ) {
		return;
	}

	// A header of a request, from a Headers object, a list of pairs or a plain object.
	function headerOf( headers, name ) {
		if ( ! headers ) {
			return '';
		}
		try {
			if ( 'function' === typeof headers.get ) {
				return headers.get( name ) || '';
			}
			var pairs = Array.isArray( headers ) ? headers : Object.keys( headers ).map( function ( key ) {
				return [ key, headers[ key ] ];
			} );
			for ( var index = 0; index < pairs.length; index++ ) {
				if ( String( pairs[ index ][ 0 ] ).toLowerCase() === name ) {
					return String( pairs[ index ][ 1 ] || '' );
				}
			}
		} catch ( e ) {
			// Read as not set.
		}
		return '';
	}

	// fetch.
	if ( win.fetch && win.Response ) {
		var realFetch = win.fetch;
		win.fetch = function ( input, init ) {
			var url = 'string' === typeof input ? input : ( input && input.url ) || String( input );
			var method = ( init && init.method ) || ( input && 'object' === typeof input && input.method ) || 'GET';
			var result = decide( method, url, init ? init.body : null, headerOf( init && init.headers, 'x-http-method-override' ) || headerOf( input && 'object' === typeof input ? input.headers : null, 'x-http-method-override' ) );
			if ( result.send ) {
				return realFetch.apply( this, arguments );
			}
			hold( result.kind, method, url );
			return Promise.resolve( new win.Response( JSON.stringify( result.answer ), { status: result.status, headers: { 'Content-Type': 'application/json' } } ) );
		};
	}

	// XMLHttpRequest (jQuery and older scripts): a held request ends as if the site answered.
	if ( win.XMLHttpRequest ) {
		var proto = win.XMLHttpRequest.prototype;
		var realOpen = proto.open;
		var realSend = proto.send;
		proto.open = function ( method, url ) {
			this.wprmTeRequest = { method: method, url: url };
			return realOpen.apply( this, arguments );
		};
		var realHeader = proto.setRequestHeader;
		proto.setRequestHeader = function ( name, value ) {
			if ( this.wprmTeRequest && 'x-http-method-override' === String( name ).toLowerCase() ) {
				this.wprmTeRequest.override = String( value || '' );
			}
			return realHeader.apply( this, arguments );
		};
		proto.send = function ( body ) {
			var request = this.wprmTeRequest || { method: 'GET', url: '' };
			var result = decide( request.method, request.url, body, request.override );
			if ( result.send ) {
				return realSend.apply( this, arguments );
			}
			hold( result.kind, request.method, request.url );
			var xhr = this;
			var text = JSON.stringify( result.answer );
			win.setTimeout( function () {
				try {
					Object.defineProperty( xhr, 'readyState', { configurable: true, value: 4 } );
					Object.defineProperty( xhr, 'status', { configurable: true, value: result.status } );
					Object.defineProperty( xhr, 'responseText', { configurable: true, value: text } );
					Object.defineProperty( xhr, 'response', { configurable: true, value: text } );
					xhr.dispatchEvent( new win.Event( 'readystatechange' ) );
					xhr.dispatchEvent( new win.Event( 'load' ) );
					xhr.dispatchEvent( new win.Event( 'loadend' ) );
				} catch ( e ) {
					// The script that asked waits forever: nothing was sent either way.
				}
			}, 0 );
		};
	}

	if ( win.navigator && win.navigator.sendBeacon ) {
		try {
			win.navigator.sendBeacon = function ( url ) {
				hold( 'analytics', 'POST', url );
				return true;
			};
		} catch ( e ) {
			// Read-only in this browser: analytics still use fetch first.
		}
	}

	// A window that is never opened: what scripts do with it (focus, write, set its address) does nothing.
	win.open = function ( url ) {
		hold( 'window', 'OPEN', url || '' );
		var stub = {
			closed: false,
			opener: null,
			location: { href: '', assign: function () {}, replace: function () {}, reload: function () {} },
			document: { title: '', body: null, write: function () {}, writeln: function () {}, open: function () {}, close: function () {} },
			focus: function () {},
			blur: function () {},
			print: function () {},
			postMessage: function () {},
			addEventListener: function () {},
			removeEventListener: function () {},
			close: function () {
				stub.closed = true;
			},
		};
		return stub;
	};
	win.alert = function () {};
	win.confirm = function () {
		return false;
	};
	win.prompt = function () {
		return null;
	};

	// Forms never submit, by a button or by a script.
	win.document.addEventListener( 'submit', function ( event ) {
		event.preventDefault();
	}, true );
	if ( win.HTMLFormElement ) {
		win.HTMLFormElement.prototype.submit = function () {
			hold( 'form', 'POST', this.action || '' );
		};
		win.HTMLFormElement.prototype.requestSubmit = function () {
			hold( 'form', 'POST', this.action || '' );
		};
	}

	// A link is not opened in a new tab by a middle click, nor dragged out of the frame.
	function onLink( event ) {
		var target = event.target;
		return !! ( target && target.closest && target.closest( 'a[href], area[href]' ) );
	}
	win.document.addEventListener( 'auxclick', function ( event ) {
		if ( onLink( event ) ) {
			event.preventDefault();
		}
	}, true );
	win.document.addEventListener( 'mousedown', function ( event ) {
		// The middle button: some browsers open the link (or start scrolling) on the press.
		if ( 1 === event.button && onLink( event ) ) {
			event.preventDefault();
		}
	}, true );
	win.document.addEventListener( 'dragstart', function ( event ) {
		if ( onLink( event ) ) {
			event.preventDefault();
		}
	}, true );

	// Cookies are read as they are and never written: the card's scripts would set the visitor's
	// analytics cookie (or take it away) in the owner's own browser.
	try {
		var cookies = Object.getOwnPropertyDescriptor( win.Document.prototype, 'cookie' ) || Object.getOwnPropertyDescriptor( win.HTMLDocument.prototype, 'cookie' );
		if ( cookies && cookies.get ) {
			Object.defineProperty( win.document, 'cookie', {
				configurable: true,
				get: function () {
					return cookies.get.call( win.document );
				},
				set: function ( value ) {
					hold( 'cookie', 'SET', String( value || '' ).split( '=' )[ 0 ] );
				},
			} );
		}
	} catch ( e ) {
		// Left as it is in a browser that does not allow it.
	}

	// Storage in memory, starting from what the browser has.
	function memoryStorage( real ) {
		var values = {};
		try {
			for ( var index = 0; index < real.length; index++ ) {
				var key = real.key( index );
				values[ key ] = real.getItem( key );
			}
		} catch ( e ) {
			// Blocked storage: start empty.
		}
		var storage = {
			getItem: function ( key ) {
				return Object.prototype.hasOwnProperty.call( values, key ) ? values[ key ] : null;
			},
			setItem: function ( key, value ) {
				values[ String( key ) ] = String( value );
			},
			removeItem: function ( key ) {
				delete values[ key ];
			},
			clear: function () {
				values = {};
			},
			key: function ( index ) {
				var keys = Object.keys( values );
				return index < keys.length ? keys[ index ] : null;
			},
		};
		Object.defineProperty( storage, 'length', {
			get: function () {
				return Object.keys( values ).length;
			},
		} );
		return storage;
	}
	[ 'localStorage', 'sessionStorage' ].forEach( function ( name ) {
		try {
			var copy = memoryStorage( win[ name ] );
			Object.defineProperty( win, name, { configurable: true, get: function () {
				return copy;
			} } );
		} catch ( e ) {
			// Left as it is: the favorites and collections of a logged-in owner use the site, not storage.
		}
	} );
}( 'undefined' !== typeof window ? window : null ) );
