/**
 * The theme's colors and fonts, read from the canvas page (block themes and themes with a
 * theme.json give them as --wp--preset--color--* and --wp--preset--font-family--*).
 */

/**
 * Read the theme's presets.
 *
 * @param {Window} win Canvas window.
 * @return {object} { colors: [ { name, value } ], fonts: [ { label, value } ] }.
 */
export function readTheme( win ) {
	const colors = [];
	const fonts = [];
	const seen = new Set();
	try {
		const root = win.getComputedStyle( win.document.body );
		// The theme's own palette (and the site's custom colors), as the canvas page lists them:
		// WordPress's default palette (Vivid red, Pale pink…) is not the theme's.
		const listed = win.document.body.getAttribute( 'data-wprm-palette' );
		const own = null === listed ? null : new Set( listed.split( ' ' ).filter( Boolean ) );
		for ( const sheet of Array.from( win.document.styleSheets ) ) {
			let rules;
			try {
				rules = sheet.cssRules;
			} catch ( e ) {
				continue;
			}
			for ( const rule of Array.from( rules || [] ) ) {
				if ( ! rule.style ) {
					continue;
				}
				for ( let i = 0; i < rule.style.length; i++ ) {
					const name = rule.style[ i ];
					if ( seen.has( name ) ) {
						continue;
					}
					const color = /^--wp--preset--color--(.+)$/.exec( name );
					const font = /^--wp--preset--font-family--(.+)$/.exec( name );
					if ( ! color && ! font ) {
						continue;
					}
					seen.add( name );
					const label = ( color || font )[ 1 ].replace( /-/g, ' ' ).replace( /\b[a-z]/g, ( letter ) => letter.toUpperCase() );
					const computed = root.getPropertyValue( name ).trim();
					if ( color && computed && colors.length < 16 && ( ! own || own.has( color[ 1 ] ) ) ) {
						colors.push( { name: label, value: `var(${ name })`, shown: computed } );
					}
					if ( font && fonts.length < 12 ) {
						fonts.push( { label, value: `var(${ name })` } );
					}
				}
			}
		}
	} catch ( e ) {
		// A theme without presets gives none.
	}
	return { colors, fonts };
}
