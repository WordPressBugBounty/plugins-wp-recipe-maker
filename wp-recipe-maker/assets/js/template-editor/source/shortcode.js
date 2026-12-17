/**
 * WordPress shortcode syntax.
 *
 * Mirrors get_shortcode_regex() and shortcode_parse_atts() in wp-includes/shortcodes.php, but
 * keeps the offset of every attribute name and value so that a writer can change one value and
 * leave every other character as it was.
 */

// Characters WordPress allows in a shortcode tag name (see add_shortcode()).
export const SHORTCODE_NAME = /^[^<>&/[\]\x00-\x20=]+/;

// Same alternatives, in the same order, as shortcode_parse_atts(), with the trailing whitespace
// left out of the match so that ranges end where the value ends. PHP's \s (no /u flag) is the
// ASCII whitespace written out here; JavaScript's \s also matches other spaces.
const S = '[ \\t\\n\\v\\f\\r]';
const N = '[^ \\t\\n\\v\\f\\r]';
const ATTRIBUTE = new RegExp( [
	`([\\w-]+)${ S }*=${ S }*"([^"]*)"(?=${ S }|$)`,
	`([\\w-]+)${ S }*=${ S }*'([^']*)'(?=${ S }|$)`,
	`([\\w-]+)${ S }*=${ S }*([^ \\t\\n\\v\\f\\r'"]+)(?=${ S }|$)`,
	`"([^"]*)"(?=${ S }|$)`,
	`'([^']*)'(?=${ S }|$)`,
	`(${ N }+)(?=${ S }|$)`,
].join( '|' ), 'g' );

// shortcode_parse_atts() empties a value with "<" that is not balanced HTML.
const BALANCED_HTML = /^[^<]*(?:<[^>]*>[^<]*)*$/;

const C_ESCAPES = { n: '\n', t: '\t', r: '\r', a: '\x07', v: '\v', b: '\b', f: '\f' };

/**
 * PHP's stripcslashes(), which shortcode_parse_atts() applies to every value.
 *
 * @param {string} text Text.
 * @return {string} Text with C escapes read.
 */
export function stripcslashes( text ) {
	return text.replace( /\\(x[0-9A-Fa-f]{1,2}|[0-7]{1,3}|[\s\S]?)/g, ( whole, escape ) => {
		if ( '' === escape ) {
			return '';
		}
		if ( 'x' === escape[ 0 ] && 1 < escape.length ) {
			return String.fromCharCode( parseInt( escape.slice( 1 ), 16 ) );
		}
		if ( /^[0-7]+$/.test( escape ) ) {
			return String.fromCharCode( parseInt( escape, 8 ) & 255 );
		}
		return Object.prototype.hasOwnProperty.call( C_ESCAPES, escape ) ? C_ESCAPES[ escape ] : escape;
	} );
}

/**
 * Parse the attribute text of a shortcode opening tag.
 *
 * @param {string} src Whole source.
 * @param {number} start Offset where the attribute text starts (right after the tag name).
 * @param {number} end Offset where it ends (before "]" or "/]").
 * @return {Array} Attributes: { name, value, quote, start, end, valueStart, valueEnd, wordpressValue }.
 *                 name is lowercased like WordPress does, null for positional values. value is the
 *                 text as written; wordpressValue is what the shortcode gets (C escapes read,
 *                 '' when WordPress drops a value with unbalanced HTML). skipped: an empty
 *                 quoted positional value, which WordPress leaves out.
 */
export function parseShortcodeAttributes( src, start, end ) {
	// WordPress turns no-break and zero-width spaces into spaces first. Same length here.
	const text = src.slice( start, end ).replace( /[ ​]/g, ' ' );
	const attributes = [];
	ATTRIBUTE.lastIndex = 0;
	let match;
	while ( null !== ( match = ATTRIBUTE.exec( text ) ) ) {
		const at = start + match.index;
		const whole = match[ 0 ];
		let attribute;
		if ( undefined !== match[ 1 ] ) {
			attribute = named( match[ 1 ], match[ 2 ], '"', at, whole );
		} else if ( undefined !== match[ 3 ] ) {
			attribute = named( match[ 3 ], match[ 4 ], "'", at, whole );
		} else if ( undefined !== match[ 5 ] ) {
			attribute = named( match[ 5 ], match[ 6 ], '', at, whole );
		} else if ( undefined !== match[ 7 ] || undefined !== match[ 8 ] ) {
			const value = undefined !== match[ 7 ] ? match[ 7 ] : match[ 8 ];
			attribute = { name: null, value, quote: whole[ 0 ], start: at, end: at + whole.length, valueStart: at + 1, valueEnd: at + 1 + value.length };
		} else {
			attribute = { name: null, value: match[ 9 ], quote: '', start: at, end: at + whole.length, valueStart: at, valueEnd: at + whole.length };
		}
		// WordPress leaves out an empty quoted positional value ("" or '').
		if ( null === attribute.name && attribute.quote && '' === attribute.value ) {
			attribute.skipped = true;
		}
		const value = stripcslashes( attribute.value );
		attribute.wordpressValue = value.includes( '<' ) && ! BALANCED_HTML.test( value ) ? '' : value;
		attributes.push( attribute );
	}
	return attributes;
}

/**
 * Build a named attribute with offsets.
 *
 * @param {string} name Name as written.
 * @param {string} value Value without quotes.
 * @param {string} quote Quote character or ''.
 * @param {number} at Offset of the match.
 * @param {string} whole Whole match.
 * @return {object} Attribute.
 */
function named( name, value, quote, at, whole ) {
	const end = at + whole.length;
	const valueEnd = end - quote.length;
	return {
		name: name.toLowerCase(),
		writtenName: name,
		value,
		quote,
		start: at,
		end,
		valueStart: valueEnd - value.length,
		valueEnd,
	};
}

/**
 * Decode the two characters the template editor has always encoded in attribute values.
 *
 * @param {string} value Value as written.
 * @return {string} Value as shown to people.
 */
export function decodeAttributeValue( value ) {
	return value.replace( /&quot;/g, '"' ).replace( /&#93;/g, ']' );
}

/**
 * Encode a value for a double-quoted shortcode attribute. A double quote would end the value and
 * a closing bracket would end the shortcode, so both become entities, as the editor always did.
 *
 * @param {string} value Value as shown to people.
 * @return {string} Value as written.
 */
export function encodeAttributeValue( value ) {
	return String( value ).replace( /"/g, '&quot;' ).replace( /\]/g, '&#93;' );
}

/**
 * Whether an attribute name is valid for shortcode_parse_atts().
 *
 * @param {string} name Attribute name.
 * @return {boolean} Valid.
 */
export function isValidAttributeName( name ) {
	return /^[\w-]+$/.test( name );
}
