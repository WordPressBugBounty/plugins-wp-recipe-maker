/**
 * Hash routes of the Template Editor page, including the addresses of the old editor (plan 3.10).
 * No React, so it can be tested in Node.
 *
 * Routes:
 *   home         #/ (first screen), place chosen with #/place/<place>
 *   templates    every template and the Kitchen designs, in one page:
 *                #/templates[/<kind>[/<slug>]], kind all|recipe|snippet|roundup|favorites;
 *                #/templates/for/<place>[/<slug>] while choosing one for a place;
 *                #/templates/import with the import window open.
 *                The old gallery (#/gallery/<place>) and Library (#/library[/<slug>|/import])
 *                lead here.
 *   whereUsed    #/where-used
 *   editor       #/editor/<slug>[/<panel>]
 *   explorer     the Add window on Features, on the template of the recipe card
 *   shortcode    #/shortcode[/<id>]
 */

// Kinds of place on the first screen, by the old editor's template type.
const PLACE_BY_TYPE = {
	recipe: 'recipe',
	snippet: 'snippet',
	roundup: 'roundup',
	favorites: 'favorites',
};

// Panels of the editor, by the old editor's mode.
const PANEL_BY_MODE = {
	properties: 'template',
	blocks: 'outline',
	add: 'add',
	html: 'code-html',
	css: 'code-css',
	'ai-assistant': 'ai',
	explorer: 'features',
};

export const KINDS = [ 'all', 'recipe', 'snippet', 'roundup', 'favorites' ];

export const PANELS = [ 'outline', 'template', 'add', 'features', 'code-html', 'code-css', 'ai', 'history', 'checks', 'site-styles' ];

const decode = ( part ) => {
	try {
		return decodeURIComponent( part );
	} catch ( e ) {
		return part;
	}
};

/**
 * Read a hash into a route.
 *
 * @param {string} hash Location hash, with or without #.
 * @return {object} { name, ...params, legacy: bool (an old address) }.
 */
export function parseHash( hash ) {
	const clean = String( hash || '' ).replace( /^#/, '' ).replace( /^\/+/, '' ).replace( /\/+$/, '' );
	const parts = clean ? clean.split( '/' ).map( decode ) : [];
	const [ first, second, third, fourth ] = parts;

	switch ( first ) {
		case undefined:
		case '':
			return { name: 'home', place: null };
		case 'place':
			return { name: 'home', place: second || null };
		case 'templates':
			if ( 'import' === second ) {
				return { name: 'templates', kind: 'all', place: null, slug: null, importing: true };
			}
			if ( 'for' === second && third ) {
				return { name: 'templates', kind: null, place: third, slug: fourth || null, importing: false };
			}
			return { name: 'templates', kind: KINDS.includes( second ) ? second : 'all', place: null, slug: ( KINDS.includes( second ) ? third : second ) || null, importing: false };
		// The gallery and the Library of before: the same page now.
		case 'gallery':
			return { name: 'templates', kind: null, place: second || 'recipe', slug: null, importing: false, legacy: true };
		case 'library':
			if ( 'import' === second ) {
				return { name: 'templates', kind: 'all', place: null, slug: null, importing: true, legacy: true };
			}
			return { name: 'templates', kind: 'all', place: null, slug: second || null, importing: false, legacy: true };
		case 'where-used':
			return { name: 'whereUsed' };
		case 'editor':
			if ( ! second ) {
				return { name: 'home', place: null };
			}
			return { name: 'editor', slug: second, panel: PANELS.includes( third ) ? third : null };
		case 'shortcode':
			return { name: 'shortcode', id: second || null };
		case 'explorer':
			return { name: 'explorer', legacy: true };

		// Old addresses.
		case 'manage':
			if ( ! second ) {
				return { name: 'home', place: null, legacy: true };
			}
			if ( 'import' === second ) {
				return { name: 'templates', kind: 'all', place: null, slug: null, importing: true, legacy: true };
			}
			if ( third ) {
				return { name: 'templates', kind: 'all', place: null, slug: third, importing: false, legacy: true };
			}
			return { name: 'home', place: PLACE_BY_TYPE[ second ] || null, legacy: true };
		case 'template':
			if ( ! second ) {
				return { name: 'home', place: null, legacy: true };
			}
			// #/template/<slug>/blocks/<uid>: block ids were never stable, open the outline.
			if ( 'blocks' === third && fourth ) {
				return { name: 'editor', slug: second, panel: 'outline', legacy: true };
			}
			return { name: 'editor', slug: second, panel: PANEL_BY_MODE[ third ] || null, legacy: true };
		default:
			return { name: 'home', place: null, unknown: clean };
	}
}

/**
 * The hash of a route.
 *
 * @param {object} route Route.
 * @return {string} Hash with #.
 */
export function routeHash( route ) {
	const enc = encodeURIComponent;
	switch ( route.name ) {
		case 'templates': {
			if ( route.importing ) {
				return '#/templates/import';
			}
			const tail = route.slug ? `/${ enc( route.slug ) }` : '';
			if ( route.place ) {
				return `#/templates/for/${ enc( route.place ) }${ tail }`;
			}
			const kind = KINDS.includes( route.kind ) ? route.kind : 'all';
			return 'all' === kind && ! tail ? '#/templates' : `#/templates/${ kind }${ tail }`;
		}
		case 'whereUsed':
			return '#/where-used';
		case 'editor':
			return `#/editor/${ enc( route.slug ) }${ route.panel ? '/' + route.panel : '' }`;
		case 'shortcode':
			return route.id ? `#/shortcode/${ enc( route.id ) }` : '#/shortcode';
		case 'home':
		default:
			return route.place ? `#/place/${ enc( route.place ) }` : '#/';
	}
}
