/**
 * Checks of a rendered template (mockup s-phone): text contrast, buttons and links without a name,
 * sideways scrolling on a phone, empty photo space, print width. They read the page the canvas or
 * a hidden probe rendered. No React; the color maths is tested in Node.
 */

/**
 * A CSS color as the browser computes it ("rgb(1, 2, 3)" or "rgba(1, 2, 3, 0.5)").
 *
 * @param {string} value Computed color.
 * @return {object|null} { r, g, b, a }.
 */
export function parseColor( value ) {
	const match = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec( String( value || '' ).trim() );
	if ( ! match ) {
		return null;
	}
	let alpha = undefined === match[ 4 ] ? 1 : parseFloat( match[ 4 ] );
	if ( match[ 4 ] && match[ 4 ].endsWith( '%' ) ) {
		alpha /= 100;
	}
	return { r: +match[ 1 ], g: +match[ 2 ], b: +match[ 3 ], a: alpha };
}

/**
 * A color on top of another (alpha blending).
 *
 * @param {object} top Color.
 * @param {object} bottom Opaque color.
 * @return {object} Opaque color.
 */
export function blend( top, bottom ) {
	const a = top.a;
	return { r: top.r * a + bottom.r * ( 1 - a ), g: top.g * a + bottom.g * ( 1 - a ), b: top.b * a + bottom.b * ( 1 - a ), a: 1 };
}

/**
 * Relative luminance (WCAG 2).
 *
 * @param {object} color Color.
 * @return {number} Luminance.
 */
function luminance( color ) {
	const channel = ( value ) => {
		const c = value / 255;
		return c <= 0.03928 ? c / 12.92 : Math.pow( ( c + 0.055 ) / 1.055, 2.4 );
	};
	return 0.2126 * channel( color.r ) + 0.7152 * channel( color.g ) + 0.0722 * channel( color.b );
}

/**
 * Contrast ratio of two opaque colors, 1 to 21.
 *
 * @param {object} one Color.
 * @param {object} two Color.
 * @return {number} Ratio.
 */
export function contrastRatio( one, two ) {
	const a = luminance( one );
	const b = luminance( two );
	return ( Math.max( a, b ) + 0.05 ) / ( Math.min( a, b ) + 0.05 );
}

/**
 * The lowest ratio the text needs: 3 for large text, 4.5 otherwise.
 *
 * @param {number} size Font size in px.
 * @param {number} weight Font weight.
 * @return {number} Ratio.
 */
export function neededRatio( size, weight ) {
	return size >= 24 || ( size >= 18.66 && weight >= 700 ) ? 3 : 4.5;
}

/**
 * Whether a ratio is below what the text needs (with the rounding margin the Checks panel has
 * always used, so a ratio shown as "4.5" never fails an aim of 4.5).
 *
 * @param {number} ratio Ratio.
 * @param {number} needed Needed ratio.
 * @return {boolean} Whether it is too low.
 */
export function tooLow( ratio, needed ) {
	return ratio + 0.01 < needed;
}

/**
 * Whether an accent color is very light for the two ways templates use it (round 7): as text or
 * links on a white page, and as the background of a button with white text. Both are the color
 * against white, so one ratio answers both: the Checks panel's own sum. The Site styles panel
 * only speaks up below 3 to 1, the least any text may have; between that and the 4.5 that body
 * text needs, the Checks panel is the place that says so, with the text it found.
 *
 * @param {object|null} color Color, as parseColor() gives it; one with alpha is drawn on white.
 * @return {object|null} { ratio, needed, hard }, or null without a color.
 */
export function accentOnWhite( color ) {
	if ( ! color ) {
		return null;
	}
	const white = { r: 255, g: 255, b: 255, a: 1 };
	const opaque = color.a < 1 ? blend( color, white ) : color;
	const ratio = contrastRatio( opaque, white );
	// What large text needs (neededRatio( 24, 400 )): the lowest aim there is.
	const needed = neededRatio( 24, 400 );
	return { ratio, needed, hard: tooLow( ratio, needed ) };
}

/**
 * A color as hex, for people.
 *
 * @param {object} color Color.
 * @return {string} Hex.
 */
export function hex( color ) {
	const part = ( value ) => Math.round( value ).toString( 16 ).padStart( 2, '0' );
	return `#${ part( color.r ) }${ part( color.g ) }${ part( color.b ) }`.toUpperCase();
}

const visible = ( win, element ) => {
	const style = win.getComputedStyle( element );
	if ( 'none' === style.display || 'hidden' === style.visibility || '0' === style.opacity ) {
		return false;
	}
	const rect = element.getBoundingClientRect();
	return rect.width > 0 && rect.height > 0;
};

/**
 * The background a text is drawn on: the first ancestor with a background color.
 *
 * @param {Window} win Window.
 * @param {Element} element Element.
 * @return {object|null} Color, or null when an image is behind it (cannot be checked).
 */
function backgroundOf( win, element ) {
	const layers = [];
	for ( let node = element; node && 1 === node.nodeType; node = node.parentElement ) {
		const style = win.getComputedStyle( node );
		if ( style.backgroundImage && 'none' !== style.backgroundImage ) {
			return null;
		}
		const color = parseColor( style.backgroundColor );
		if ( color && color.a > 0 ) {
			layers.push( color );
			if ( color.a >= 1 ) {
				break;
			}
		}
	}
	let result = { r: 255, g: 255, b: 255, a: 1 };
	for ( let index = layers.length - 1; index >= 0; index-- ) {
		result = blend( layers[ index ], result );
	}
	return result;
}

/**
 * Text that is hard to read on its background.
 *
 * @param {Window} win Window of the rendered page.
 * @param {Element} root Element holding the template.
 * @return {object} { problems: [ { element, ratio, needed, color, background } ], unchecked }.
 */
export function contrastProblems( win, root ) {
	const problems = [];
	let unchecked = 0;
	const seen = new Set();
	const elements = root ? Array.from( root.querySelectorAll( '*' ) ) : [];
	for ( const element of elements ) {
		const ownText = Array.from( element.childNodes ).some( ( node ) => 3 === node.nodeType && node.textContent.trim() );
		if ( ! ownText || ! visible( win, element ) ) {
			continue;
		}
		const style = win.getComputedStyle( element );
		const color = parseColor( style.color );
		const background = backgroundOf( win, element );
		if ( ! color || ! background ) {
			unchecked++;
			continue;
		}
		const text = blend( color, background );
		const ratio = contrastRatio( text, background );
		const needed = neededRatio( parseFloat( style.fontSize ) || 16, parseInt( style.fontWeight, 10 ) || 400 );
		const key = `${ hex( text ) }|${ hex( background ) }|${ needed }`;
		if ( tooLow( ratio, needed ) && ! seen.has( key ) ) {
			seen.add( key );
			problems.push( { element, ratio, needed, color: hex( text ), background: hex( background ) } );
		}
	}
	problems.sort( ( a, b ) => a.ratio / a.needed - b.ratio / b.needed );
	return { problems, unchecked };
}

/**
 * Buttons and links a screen reader cannot name.
 *
 * @param {Window} win Window.
 * @param {Element} root Element holding the template.
 * @return {Array} Elements.
 */
export function unnamedControls( win, root ) {
	if ( ! root ) {
		return [];
	}
	return Array.from( root.querySelectorAll( 'a[href], button, [role="button"], input:not([type="hidden"]), select' ) ).filter( ( element ) => {
		if ( ! visible( win, element ) || 'true' === element.getAttribute( 'aria-hidden' ) ) {
			return false;
		}
		const labelled = element.getAttribute( 'aria-labelledby' );
		if ( labelled && labelled.split( /\s+/ ).some( ( id ) => {
			const label = element.ownerDocument.getElementById( id );
			return label && label.textContent.trim();
		} ) ) {
			return false;
		}
		if ( ( element.getAttribute( 'aria-label' ) || '' ).trim() || ( element.getAttribute( 'title' ) || '' ).trim() ) {
			return false;
		}
		if ( element.labels && Array.from( element.labels ).some( ( label ) => label.textContent.trim() ) ) {
			return false;
		}
		if ( ( element.textContent || '' ).trim() ) {
			return false;
		}
		return ! Array.from( element.querySelectorAll( 'img[alt], svg title, [aria-label]' ) ).some( ( inner ) => ( inner.getAttribute( 'alt' ) || inner.getAttribute( 'aria-label' ) || inner.textContent || '' ).trim() );
	} );
}

/**
 * Elements that stick out of the page sideways (the page scrolls sideways on a phone).
 *
 * @param {Window} win Window.
 * @param {Element} root Element holding the template.
 * @return {object} { overflow: bool, element: the deepest element that sticks out, or null }.
 */
export function sidewaysOverflow( win, root ) {
	const width = win.document.documentElement.clientWidth;
	const overflow = win.document.documentElement.scrollWidth > width + 1;
	// Inside a box that scrolls or cuts off its content, sticking out is meant (a row that scrolls).
	const clipped = ( element ) => {
		for ( let node = element.parentElement; node && node !== root.parentElement; node = node.parentElement ) {
			if ( 'visible' !== win.getComputedStyle( node ).overflowX && node.getBoundingClientRect().right <= width + 1 ) {
				return true;
			}
		}
		return false;
	};
	let element = null;
	if ( root ) {
		for ( const candidate of Array.from( root.querySelectorAll( '*' ) ) ) {
			const rect = candidate.getBoundingClientRect();
			if ( rect.width > 0 && rect.right > width + 1 && visible( win, candidate ) && ! clipped( candidate ) ) {
				element = candidate;
			}
		}
	}
	return { overflow: overflow || !! element, element };
}

/**
 * How many lines the recipe name takes: the most of any name shown in the template.
 *
 * @param {Window} win Window.
 * @param {Element} root Element holding the template.
 * @return {object} { lines, element } (0 lines and no element when no name shows).
 */
export function nameLines( win, root ) {
	let result = { lines: 0, element: null };
	if ( ! root ) {
		return result;
	}
	for ( const element of Array.from( root.querySelectorAll( '.wprm-recipe-name' ) ) ) {
		if ( ! visible( win, element ) ) {
			continue;
		}
		// Each line of text has its own box: count the different heights they start at.
		const range = win.document.createRange();
		range.selectNodeContents( element );
		const tops = new Set();
		Array.from( range.getClientRects() ).forEach( ( rect ) => {
			if ( rect.width > 0 && rect.height > 0 ) {
				tops.add( Math.round( rect.top / 4 ) );
			}
		} );
		if ( tops.size > result.lines ) {
			result = { lines: tops.size, element };
		}
	}
	return result;
}

/**
 * Space kept for a photo that is not there.
 *
 * @param {Window} win Window.
 * @param {Element} root Element holding the template.
 * @return {Array} Elements.
 */
export function emptyPhotoSpace( win, root ) {
	if ( ! root ) {
		return [];
	}
	return Array.from( root.querySelectorAll( '[class*="wprm-recipe-image"], [class*="wprm-recipe-video"]' ) ).filter( ( element ) => {
		// A container with a header ("Video") or any other text is not empty space.
		if ( element.querySelector( 'img, video, iframe, picture, svg' ) || ( element.textContent || '' ).trim() || ! visible( win, element ) ) {
			return false;
		}
		return element.getBoundingClientRect().height > 24;
	} ).filter( ( element, index, list ) => ! list.some( ( other ) => other !== element && other.contains( element ) ) );
}
