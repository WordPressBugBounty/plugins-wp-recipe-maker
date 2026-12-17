/**
 * What WordPress's do_shortcode() runs, worked out the way WordPress does it (wp-includes/shortcodes.php).
 *
 * The template parser builds its blocks from these matches, so a block is exactly a shortcode that
 * WordPress would run, with the content WordPress would give it. In order:
 *
 * 1. Only registered names that appear in the text as a whole name ("[name" followed by a character
 *    that cannot be part of a name) take part (the first lines of do_shortcode()).
 * 2. The text is split into HTML pieces the way wp_html_split() does: a piece starts at "<" and ends at
 *    the first ">" (comments and CDATA have their own ends), whatever quotes there are. Square
 *    brackets inside those pieces never reach the main pass (do_shortcodes_in_html_tags() runs the
 *    shortcodes in attribute values itself and encodes every bracket that is left). They are masked
 *    here with characters of the same length, so offsets stay the same.
 * 3. get_shortcode_regex() runs over the masked text from left to right: an opening tag encloses
 *    everything up to the first closing tag with the same name, and [[name]] (with both doubled
 *    brackets around the whole match) is printed as text.
 *
 * No DOM, no React. Offsets are offsets in the original text.
 */

// Characters a shortcode name can hold (the class in do_shortcode() and add_shortcode()).
const NAME_CHARACTER = /[^<>&/[\]\x00-\x20=]/;
const NAME_RUN = /\[([^<>&/[\]\x00-\x20=]+)/g;
const WORD_OR_HYPHEN = /[A-Za-z0-9_-]/;

// Same length as "[" and "]", and never part of a shortcode.
const MASK_OPEN = '\u0001';
const MASK_CLOSE = '\u0002';

/**
 * The HTML pieces of a text as wp_html_split() finds them.
 *
 * @param {string} text Text.
 * @param {number} from Start offset.
 * @param {number} to End offset.
 * @return {Array} { start, end, kind } with kind element, comment or cdata.
 */
export function htmlPieces( text, from = 0, to = text.length ) {
	const pieces = [];
	let pos = text.indexOf( '<', from );
	while ( -1 !== pos && pos < to ) {
		let end;
		let kind = 'element';
		if ( text.startsWith( '<!--', pos ) ) {
			// '!' then "-" not followed by "->" and anything but "-", repeated, then an optional "-->".
			kind = 'comment';
			let at = pos + 2;
			while ( at < to && '-' === text[ at ] && ! text.startsWith( '->', at + 1 ) ) {
				at++;
				while ( at < to && '-' !== text[ at ] ) {
					at++;
				}
			}
			end = text.startsWith( '-->', at ) && at + 3 <= to ? at + 3 : at;
		} else if ( text.startsWith( '<![CDATA[', pos ) ) {
			kind = 'cdata';
			const close = text.indexOf( ']]>', pos + 9 );
			end = -1 === close || close + 3 > to ? to : close + 3;
		} else {
			const close = text.indexOf( '>', pos + 1 );
			end = -1 === close || close + 1 > to ? to : close + 1;
		}
		pieces.push( { start: pos, end, kind } );
		pos = text.indexOf( '<', end );
	}
	return pieces;
}

/**
 * The text with the square brackets inside HTML pieces masked.
 *
 * @param {string} text Text.
 * @return {string} Masked text of the same length.
 */
export function maskHtml( text ) {
	let masked = '';
	let last = 0;
	for ( const piece of htmlPieces( text ) ) {
		masked += text.slice( last, piece.start ) + text.slice( piece.start, piece.end ).replace( /\[/g, MASK_OPEN ).replace( /\]/g, MASK_CLOSE );
		last = piece.end;
	}
	return masked + text.slice( last );
}

/**
 * Turn the registry option into a test: a list or Set of names, or a function.
 *
 * @param {Array|Set|Function} registry Registered names.
 * @return {Function} ( name ) => bool.
 */
export function registryTest( registry ) {
	if ( 'function' === typeof registry ) {
		return registry;
	}
	const names = registry instanceof Set ? registry : new Set( registry || [] );
	return ( name ) => names.has( name );
}

/**
 * Names do_shortcode() puts in its pattern for a text: registered names that appear as a whole
 * name after "[". The outer call looks at the text as written (names in attribute values count);
 * a shortcode's content arrives with the brackets in HTML already encoded, so there they do not.
 *
 * @param {string} masked Text to look in.
 * @param {number} from Start offset.
 * @param {number} to End offset.
 * @param {Function} isRegistered Registry test.
 * @return {Array} Names, longest first (see findShortcodeMatches()).
 */
function tagNames( masked, from, to, isRegistered ) {
	const names = new Set();
	const text = masked.slice( from, to );
	NAME_RUN.lastIndex = 0;
	let match;
	while ( null !== ( match = NAME_RUN.exec( text ) ) ) {
		if ( isRegistered( match[ 1 ] ) ) {
			names.add( match[ 1 ] );
		}
	}
	return [ ...names ].sort( ( a, b ) => b.length - a.length );
}

/**
 * Try get_shortcode_regex() at one position.
 *
 * @param {string} masked Masked text.
 * @param {number} pos Offset of "[".
 * @param {number} to End offset of the scope.
 * @param {Array} names Names in the pattern.
 * @return {object|null} Match.
 */
function matchAt( masked, pos, to, names ) {
	const tries = '[' === masked[ pos + 1 ] ? [ true, false ] : [ false ];
	for ( const doubled of tries ) {
		const nameStart = pos + 1 + ( doubled ? 1 : 0 );
		// The pattern lists the names in the order they were registered; when two of them match at
		// the same place (one is a prefix of the other and a "." follows), WordPress takes the first
		// registered. The longest is taken here, which is the same for every name WP Recipe Maker has.
		const name = names.find( ( candidate ) => masked.startsWith( candidate, nameStart )
			&& nameStart + candidate.length <= to
			&& ! WORD_OR_HYPHEN.test( masked[ nameStart + candidate.length ] || '' ) );
		if ( ! name ) {
			continue;
		}
		const nameEnd = nameStart + name.length;
		const bracket = masked.indexOf( ']', nameEnd );
		if ( -1 === bracket || bracket >= to ) {
			continue;
		}
		const selfClosing = '/' === masked[ bracket - 1 ] && bracket - 1 >= nameEnd;
		const match = {
			name,
			start: pos,
			doubledOpen: doubled,
			doubledClose: false,
			nameStart,
			nameEnd,
			attributesEnd: selfClosing ? bracket - 1 : bracket,
			openEnd: bracket + 1,
			selfClosing,
			close: null,
			end: bracket + 1,
		};
		if ( ! selfClosing ) {
			const closeTag = '[/' + name + ']';
			const close = masked.indexOf( closeTag, bracket + 1 );
			if ( -1 !== close && close + closeTag.length <= to ) {
				match.close = { start: close, end: close + closeTag.length };
				match.end = close + closeTag.length;
			}
		}
		if ( ']' === masked[ match.end ] && match.end < to ) {
			match.doubledClose = true;
			match.end++;
		}
		// [[name]] and [[name]...[/name]] are printed as text, without the outer brackets.
		match.escaped = match.doubledOpen && match.doubledClose;
		return match;
	}
	return null;
}

/**
 * The shortcodes do_shortcode() runs in a range of a text, left to right, without the ones inside
 * their content (those are found when the content is read in turn).
 *
 * @param {string} masked Text from maskHtml().
 * @param {number} from Start offset.
 * @param {number} to End offset.
 * @param {Function} isRegistered Registry test.
 * @param {string} nameSource Text the names are looked for in: the text as written for the whole
 *                            template, the masked text for a shortcode's content.
 * @return {Array} Matches: { name, start, end, doubledOpen, doubledClose, escaped, nameStart,
 *                 nameEnd, attributesEnd, openEnd, selfClosing, close: { start, end } | null }.
 *                 start and end include the doubled brackets when there are any.
 */
export function findShortcodeMatches( masked, from, to, isRegistered, nameSource = masked ) {
	const names = tagNames( nameSource, from, to, isRegistered );
	const matches = [];
	if ( ! names.length ) {
		return matches;
	}
	let pos = masked.indexOf( '[', from );
	while ( -1 !== pos && pos < to ) {
		const match = matchAt( masked, pos, to, names );
		if ( match ) {
			matches.push( match );
			pos = masked.indexOf( '[', match.end );
		} else {
			pos = masked.indexOf( '[', pos + 1 );
		}
	}
	return matches;
}

/**
 * What do_shortcode() does with a text, as a tree: every shortcode it runs with the ones it runs
 * inside its content (WP Recipe Maker's enclosing shortcodes run their content through
 * do_shortcode() too). Used by tests and by checks that an edit kept the same shortcodes.
 *
 * @param {string} text Text.
 * @param {Array|Set|Function} registry Registered names.
 * @return {Array} Tree of { name, escaped, selfClosing, enclosing, text, children }.
 */
export function shortcodeTree( text, registry ) {
	const isRegistered = registryTest( registry );
	const masked = maskHtml( text );
	const read = ( from, to, top = false ) => findShortcodeMatches( masked, from, to, isRegistered, top ? text : masked ).map( ( match ) => ( {
		name: match.name,
		escaped: match.escaped,
		selfClosing: match.selfClosing,
		enclosing: !! match.close,
		text: text.slice( match.start + ( match.doubledOpen ? 1 : 0 ), match.end - ( match.doubledClose ? 1 : 0 ) ),
		children: match.close && ! match.escaped ? read( match.openEnd, match.close.start ) : [],
	} ) );
	return read( 0, text.length, true );
}

/**
 * Whether a character can be part of a shortcode name.
 *
 * @param {string} character Character.
 * @return {boolean} Whether it can.
 */
export function isNameCharacter( character ) {
	return NAME_CHARACTER.test( character );
}
