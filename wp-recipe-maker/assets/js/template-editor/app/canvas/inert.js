/**
 * Template markup made safe to show in the editor's previews (plan 2.10, "What previews run").
 *
 * Every preview of the editor (the canvas, the gallery, the Library, the review and conflict
 * cards, the import's first look, the feature examples) shows the rendered template inside a
 * frame on this site. A template can come from anywhere (an import, a pasted file, the AI), so its
 * own markup never runs there: scripts, inline event handlers (onclick, onerror…) and javascript:
 * addresses are removed before the markup goes in. The plugin's own front-end scripts still run
 * on the result, so servings, timers and tabs work as on the site.
 *
 * The markup is parsed in a separate document made by DOMParser: scripts do not run there and
 * images are not loaded, so nothing happens before it is cleaned.
 */

// Elements that run code, load other documents into this one or change the page itself. noscript
// goes too: in a page that runs scripts its content is not shown.
const DROP = 'script, noscript, object, embed, applet, base, meta, frame, frameset, portal, link[rel="import"]';

// Attributes that hold an address.
const URL_ATTRIBUTES = [ 'href', 'src', 'action', 'formaction', 'xlink:href', 'data', 'poster', 'background', 'ping', 'lowsrc', 'dynsrc' ];

/**
 * Whether an address runs code when followed or loaded.
 *
 * @param {string} value Address.
 * @param {string} tag Tag of the element.
 * @return {boolean} Whether it does.
 */
function runsCode( value, tag ) {
	// Browsers ignore whitespace and control characters in the scheme: "java\nscript:" works.
	// eslint-disable-next-line no-control-regex
	const address = String( value ).replace( /[\u0000- ]/g, '' ).toLowerCase();
	if ( /^(javascript|vbscript|livescript):/.test( address ) ) {
		return true;
	}
	// A document of its own in a frame.
	return [ 'iframe', 'object', 'embed' ].includes( tag ) && /^data:(text\/html|application\/xhtml|image\/svg)/.test( address );
}

/**
 * Remove what runs code from a parsed document's body.
 *
 * @param {Element} root Root element.
 * @return {number} How many things were removed.
 */
export function makeInert( root ) {
	let removed = 0;
	root.querySelectorAll( DROP ).forEach( ( element ) => {
		element.remove();
		removed++;
	} );
	const all = [ root, ...root.querySelectorAll( '*' ) ];
	for ( const element of all ) {
		const tag = element.tagName.toLowerCase();
		for ( const name of element.getAttributeNames() ) {
			const lower = name.toLowerCase();
			const value = element.getAttribute( name );
			if (
				lower.startsWith( 'on' ) ||
				'srcdoc' === lower ||
				( URL_ATTRIBUTES.includes( lower ) && runsCode( value, tag ) ) ||
				// SVG animation can set an address later: <set attributeName="href" to="javascript:…">.
				( [ 'to', 'from', 'values', 'by' ].includes( lower ) && /script:/i.test( value ) )
			) {
				element.removeAttribute( name );
				removed++;
			}
		}
		// Template content is a document fragment of its own.
		if ( 'template' === tag && element.content ) {
			const holder = element.ownerDocument.createElement( 'div' );
			holder.appendChild( element.content );
			removed += makeInert( holder );
			element.content.append( ...holder.childNodes );
		}
	}
	return removed;
}

/**
 * Put rendered template markup into an element of a frame, without running any of its code.
 *
 * @param {Element} element Element in the frame.
 * @param {string} html Rendered markup.
 */
export function setInertHtml( element, html ) {
	const parsed = new window.DOMParser().parseFromString( `<!DOCTYPE html><html><body>${ html }</body></html>`, 'text/html' );
	makeInert( parsed.body );
	const target = element.ownerDocument;
	const nodes = Array.from( parsed.body.childNodes ).map( ( node ) => target.importNode( node, true ) );
	element.replaceChildren( ...nodes );
}
