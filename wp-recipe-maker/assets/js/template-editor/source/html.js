/**
 * Source-preserving parser for template HTML: HTML with WordPress shortcodes and layout elements.
 *
 * The result is a tree of nodes that point into the original text. Nothing is normalised: the
 * text is never rebuilt from the tree, writers change ranges of the original text (see
 * operations.js). Every character of the source belongs to exactly one leaf or tag range.
 *
 * Node kinds:
 * - shortcode: [name attributes], [name attributes /], or [name]content[/name] (enclosing)
 * - layout: a <div> with a wprm-layout-container, -column-container or -column class
 * - element: any other HTML element
 * - text: text between the above, including whitespace
 * - comment: <!-- ... --> and other markup declarations such as <!DOCTYPE>
 * - raw: something that does not fit (an end tag without start tag, script contents, an
 *   unterminated tag, a shortcode WordPress prints as text or does not run, a region where it is
 *   not certain what WordPress does). Kept as written and editable as code only.
 *
 * Shortcodes are exactly the ones WordPress runs (see wordpress.js): an opening shortcode encloses
 * everything up to the first closing tag with the same name, whatever HTML lies in between, and
 * only registered names count. Shortcodes inside HTML tags (attribute values), comments and the
 * text of style and script elements are never blocks: they are code. When the HTML reading here and
 * WordPress's own split disagree about where a shortcode starts or ends (a ">" inside a quoted
 * attribute, a closing tag inside a script), the whole region becomes one raw node.
 */

import description from '../../../../includes/public/template-editor/blocks.json';
import { scanCss, valueBounds } from './css';
import { parseShortcodeAttributes } from './shortcode';
import { findShortcodeMatches, maskHtml, registryTest } from './wordpress';

const VOID_ELEMENTS = new Set( [ 'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr' ] );
const RAW_TEXT_ELEMENTS = new Set( [ 'script', 'style', 'textarea', 'title' ] );

// Layout classes in order of priority. Exact class names, anywhere in the class attribute.
export const LAYOUT_CLASSES = {
	'wprm-layout-column-container': 'column-container',
	'wprm-layout-column': 'column',
	'wprm-layout-container': 'container',
};

const KNOWN_SHORTCODES = new Set( Object.keys( description.blocks ) );

/**
 * Default registry: the shortcodes in the shared block description. The editor passes the names
 * registered on the site instead (option `shortcodes`).
 *
 * @param {string} name Tag name.
 * @return {boolean} Whether it is a shortcode.
 */
export function defaultIsShortcode( name ) {
	return KNOWN_SHORTCODES.has( name );
}

/**
 * Whether a name looks like one of WP Recipe Maker's shortcodes, registered or not.
 *
 * @param {string} name Tag name.
 * @return {boolean} Whether it does.
 */
function looksLikeShortcode( name ) {
	return /^wprmp?-/.test( name );
}

/**
 * Read an HTML tag, comment or declaration at offset i.
 *
 * @param {string} src Source.
 * @param {number} i Offset of "<".
 * @return {Array|null} Tokens, or null when "<" is just text.
 */
function readAngle( src, i ) {
	if ( src.startsWith( '<!--', i ) ) {
		const close = src.indexOf( '-->', i + 4 );
		if ( -1 === close ) {
			return [ { type: 'raw', start: i, end: src.length, reason: 'unterminated-comment' } ];
		}
		return [ { type: 'comment', start: i, end: close + 3 } ];
	}

	if ( '!' === src[ i + 1 ] || '?' === src[ i + 1 ] ) {
		const close = src.indexOf( '>', i + 2 );
		if ( -1 === close ) {
			return [ { type: 'raw', start: i, end: src.length, reason: 'unterminated-declaration' } ];
		}
		return [ { type: 'comment', start: i, end: close + 1, declaration: true } ];
	}

	const endTag = /^<\/([a-zA-Z][^\s/>]*)[^>]*>/.exec( src.slice( i, i + 256 ) );
	if ( endTag ) {
		return [ { type: 'endTag', name: endTag[ 1 ].toLowerCase(), start: i, end: i + endTag[ 0 ].length } ];
	}

	const startName = /^<([a-zA-Z][^\s/>]*)/.exec( src.slice( i, i + 256 ) );
	if ( ! startName ) {
		return null;
	}

	const tag = readStartTag( src, i, startName[ 1 ] );
	if ( ! tag ) {
		return [ { type: 'raw', start: i, end: src.length, reason: 'unterminated-tag' } ];
	}

	const tokens = [ tag ];
	if ( RAW_TEXT_ELEMENTS.has( tag.name ) && ! tag.selfClosing ) {
		const closeExpression = new RegExp( `</${ tag.name }(?=[\\s/>])`, 'i' );
		const rest = src.slice( tag.end );
		const found = closeExpression.exec( rest );
		const contentEnd = found ? tag.end + found.index : src.length;
		if ( contentEnd > tag.end ) {
			tokens.push( { type: 'raw', start: tag.end, end: contentEnd, reason: 'raw-text' } );
		}
		if ( found ) {
			const close = src.indexOf( '>', contentEnd );
			const end = -1 === close ? src.length : close + 1;
			tokens.push( { type: 'endTag', name: tag.name, start: contentEnd, end } );
		}
	}
	return tokens;
}

/**
 * Read a start tag with its attributes.
 *
 * @param {string} src Source.
 * @param {number} i Offset of "<".
 * @param {string} writtenName Tag name as written.
 * @return {object|null} Start tag token, or null when it does not end.
 */
function readStartTag( src, i, writtenName ) {
	let pos = i + 1 + writtenName.length;
	const attributes = [];
	let selfClosing = false;

	while ( pos < src.length ) {
		const ch = src[ pos ];
		if ( '>' === ch ) {
			return {
				type: 'startTag',
				name: writtenName.toLowerCase(),
				nameStart: i + 1,
				nameEnd: i + 1 + writtenName.length,
				start: i,
				end: pos + 1,
				attributes,
				selfClosing,
			};
		}
		if ( /\s/.test( ch ) ) {
			pos++;
			continue;
		}
		if ( '/' === ch ) {
			selfClosing = '>' === src[ pos + 1 ];
			pos++;
			continue;
		}
		selfClosing = false;

		// Attribute name.
		const nameMatch = /^[^\s/>=]+/.exec( src.slice( pos, pos + 256 ) ) || /^=[^\s/>=]*/.exec( src.slice( pos, pos + 256 ) );
		const nameStart = pos;
		pos += nameMatch[ 0 ].length;
		const attribute = {
			name: nameMatch[ 0 ].toLowerCase(),
			writtenName: nameMatch[ 0 ],
			start: nameStart,
			end: pos,
			nameEnd: pos,
			value: null,
			quote: '',
			valueStart: pos,
			valueEnd: pos,
		};

		// Optional value.
		let look = pos;
		while ( look < src.length && /\s/.test( src[ look ] ) ) {
			look++;
		}
		if ( '=' === src[ look ] ) {
			look++;
			while ( look < src.length && /\s/.test( src[ look ] ) ) {
				look++;
			}
			const quote = src[ look ];
			if ( '"' === quote || "'" === quote ) {
				const close = src.indexOf( quote, look + 1 );
				if ( -1 === close ) {
					return null;
				}
				attribute.quote = quote;
				attribute.valueStart = look + 1;
				attribute.valueEnd = close;
				pos = close + 1;
			} else {
				const unquoted = /^[^\s>]*/.exec( src.slice( look ) )[ 0 ];
				attribute.valueStart = look;
				attribute.valueEnd = look + unquoted.length;
				pos = attribute.valueEnd;
			}
			attribute.value = src.slice( attribute.valueStart, attribute.valueEnd );
			attribute.end = pos;
		}
		attributes.push( attribute );
	}
	return null;
}

/**
 * Split source into flat HTML tokens: tags, comments, raw text and text. Square brackets are text
 * here; shortcodes are found by buildScope() the way WordPress finds them.
 *
 * @param {string} src Source.
 * @return {Array} Tokens.
 */
export function tokenizeHtml( src ) {
	const tokens = [];
	let textStart = -1;
	let i = 0;

	const flush = ( end ) => {
		if ( -1 !== textStart && end > textStart ) {
			tokens.push( { type: 'text', start: textStart, end } );
		}
		textStart = -1;
	};

	while ( i < src.length ) {
		const found = '<' === src[ i ] ? readAngle( src, i ) : null;
		if ( found ) {
			flush( i );
			tokens.push( ...found );
			i = found[ found.length - 1 ].end;
			continue;
		}
		if ( -1 === textStart ) {
			textStart = i;
		}
		i++;
	}
	flush( src.length );
	return tokens;
}

/**
 * Parse the class attribute of an element into class names with offsets.
 *
 * @param {object} attribute Class attribute.
 * @return {Array} { name, start, end }.
 */
function parseClasses( attribute ) {
	const classes = [];
	if ( ! attribute || null === attribute.value ) {
		return classes;
	}
	const expression = /\S+/g;
	let match;
	while ( null !== ( match = expression.exec( attribute.value ) ) ) {
		classes.push( { name: match[ 0 ], start: attribute.valueStart + match.index, end: attribute.valueStart + match.index + match[ 0 ].length } );
	}
	return classes;
}

// Character references that can appear in a style attribute and that the writer knows. Any other
// named reference (&semi; is a semicolon, &ast; a star) makes the style code only.
const ENTITIES = { quot: '"', amp: '&', apos: "'", lt: '<', gt: '>', nbsp: ' ' };

/**
 * Decode the character references of an attribute value, keeping where each character came from.
 *
 * @param {string} raw Value as written.
 * @return {object} { text, from: [source offset per character], to: [end offset per character], unknown }.
 */
function decodeAttribute( raw ) {
	let text = '';
	const from = [];
	const to = [];
	let unknown = false;
	let pos = 0;
	while ( pos < raw.length ) {
		if ( '&' === raw[ pos ] ) {
			const match = /^&(#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z][a-zA-Z0-9]{0,31});/.exec( raw.slice( pos, pos + 40 ) );
			if ( match ) {
				let decoded = null;
				const name = match[ 1 ];
				if ( '#' === name[ 0 ] ) {
					const code = 'x' === name[ 1 ] || 'X' === name[ 1 ] ? parseInt( name.slice( 2 ), 16 ) : parseInt( name.slice( 1 ), 10 );
					decoded = code > 0 && code <= 0x10ffff ? String.fromCodePoint( code ) : '�';
				} else if ( Object.prototype.hasOwnProperty.call( ENTITIES, name ) ) {
					decoded = ENTITIES[ name ];
				} else {
					unknown = true;
				}
				if ( null !== decoded ) {
					for ( const character of decoded ) {
						text += character;
						from.push( pos );
						to.push( pos + match[ 0 ].length );
					}
					pos += match[ 0 ].length;
					continue;
				}
			}
		}
		text += raw[ pos ];
		from.push( pos );
		to.push( pos + 1 );
		pos++;
	}
	return { text, from, to, unknown };
}

/**
 * Read an inline style attribute the way a browser does: character references decoded first, then
 * CSS, where semicolons inside strings, comments, parentheses and brackets do not end a
 * declaration. Offsets point into the source.
 *
 * @param {object} attribute Style attribute.
 * @return {object} { declarations, issue } where issue is why edits must go through the code
 *                  editor (unknown-entity, unterminated) or null.
 */
export function readStyleAttribute( attribute ) {
	const declarations = [];
	if ( ! attribute || null === attribute.value ) {
		return { declarations, issue: null };
	}
	const base = attribute.valueStart;
	const decoded = decodeAttribute( attribute.value );
	const text = decoded.text;
	const { comments, unterminated } = scanCss( text );
	const inComment = ( index ) => comments.find( ( comment ) => index >= comment.start && index < comment.end );
	const sourceStart = ( index ) => base + ( index < text.length ? decoded.from[ index ] : attribute.value.length );
	const sourceEnd = ( index ) => base + ( index > 0 ? decoded.to[ index - 1 ] : 0 );

	let issue = decoded.unknown ? 'unknown-entity' : null;
	let segmentStart = 0;
	let depth = 0;
	let quote = '';

	const finish = ( end, hasSemicolon ) => {
		const segment = text.slice( segmentStart, end );
		const bounds = valueBounds( segment );
		if ( bounds.start < bounds.end ) {
			const first = segmentStart + bounds.start;
			const last = segmentStart + bounds.end;
			let colon = -1;
			let level = 0;
			let inQuote = '';
			for ( let index = first; index < last; index++ ) {
				const comment = inComment( index );
				if ( comment ) {
					index = comment.end - 1;
					continue;
				}
				const ch = text[ index ];
				if ( inQuote ) {
					if ( '\\' === ch ) {
						index++;
					} else if ( ch === inQuote ) {
						inQuote = '';
					}
				} else if ( '"' === ch || "'" === ch ) {
					inQuote = ch;
				} else if ( '(' === ch || '[' === ch ) {
					level++;
				} else if ( ( ')' === ch || ']' === ch ) && level ) {
					level--;
				} else if ( ':' === ch && ! level ) {
					colon = index;
					break;
				}
			}
			const semicolonEnd = hasSemicolon ? sourceEnd( end + 1 ) : sourceEnd( last );
			if ( -1 === colon ) {
				declarations.push( { property: null, value: text.slice( first, last ), start: sourceStart( first ), end: sourceEnd( last ), valueStart: sourceStart( first ), valueEnd: sourceEnd( last ), semicolonEnd, commentInValue: false } );
			} else {
				const property = text.slice( first, colon ).replace( /\/\*[\s\S]*?\*\//g, '' ).trim();
				const valueText = text.slice( colon + 1, last );
				const value = valueBounds( valueText );
				const valueStart = colon + 1 + value.start;
				const valueEnd = colon + 1 + value.end;
				declarations.push( {
					property,
					value: text.slice( valueStart, valueEnd ),
					start: sourceStart( first ),
					end: sourceEnd( last ),
					valueStart: valueStart < valueEnd ? sourceStart( valueStart ) : sourceStart( colon + 1 ),
					valueEnd: valueStart < valueEnd ? sourceEnd( valueEnd ) : sourceStart( colon + 1 ),
					semicolonEnd,
					commentInValue: value.interiorComment,
				} );
			}
		}
		segmentStart = end + 1;
	};

	for ( let index = 0; index < text.length; index++ ) {
		const comment = inComment( index );
		if ( comment ) {
			index = comment.end - 1;
			continue;
		}
		const ch = text[ index ];
		if ( quote ) {
			if ( '\\' === ch ) {
				index++;
			} else if ( ch === quote || '\n' === ch ) {
				quote = '';
			}
		} else if ( '\\' === ch ) {
			index++;
		} else if ( '"' === ch || "'" === ch ) {
			quote = ch;
		} else if ( '(' === ch || '[' === ch ) {
			depth++;
		} else if ( ( ')' === ch || ']' === ch ) && depth ) {
			depth--;
		} else if ( ';' === ch && ! depth ) {
			finish( index, true );
		}
	}
	finish( text.length, false );
	if ( unterminated || depth ) {
		issue = issue || 'unterminated';
	}
	return { declarations, issue };
}

/**
 * Declarations of an inline style attribute with offsets.
 *
 * @param {object} attribute Style attribute.
 * @return {Array} { property, value, start, end, valueStart, valueEnd, semicolonEnd, commentInValue }.
 */
export function parseStyleAttribute( attribute ) {
	return readStyleAttribute( attribute ).declarations;
}

/**
 * Turn a start tag token into an element or layout node.
 *
 * @param {object} token Start tag token.
 * @return {object} Node without id.
 */
function elementNode( token ) {
	const classAttribute = findLast( token.attributes, 'class' );
	const styleAttribute = findLast( token.attributes, 'style' );
	const classes = parseClasses( classAttribute );
	const style = readStyleAttribute( styleAttribute );
	let layout = null;
	if ( 'div' === token.name ) {
		for ( const [ className, type ] of Object.entries( LAYOUT_CLASSES ) ) {
			if ( classes.some( ( entry ) => entry.name === className ) ) {
				layout = type;
				break;
			}
		}
	}
	return {
		kind: layout ? 'layout' : 'element',
		layout,
		tagName: token.name,
		start: token.start,
		end: token.end,
		startTag: { start: token.start, end: token.end, nameStart: token.nameStart, nameEnd: token.nameEnd },
		endTag: null,
		selfClosing: token.selfClosing,
		void: VOID_ELEMENTS.has( token.name ),
		attributes: token.attributes,
		classes,
		style: style.declarations,
		styleIssue: style.issue,
		contentStart: token.end,
		contentEnd: token.end,
		children: [],
	};
}

/**
 * Last attribute with a name: browsers use the first, but the old editor and WordPress kses
 * are not consistent, so writers change every occurrence and readers report the first.
 *
 * @param {Array} attributes Attributes.
 * @param {string} name Lowercase name.
 * @return {object|undefined} Attribute.
 */
function findLast( attributes, name ) {
	return attributes.find( ( attribute ) => attribute.name === name );
}

/**
 * Index of the first token that ends after pos.
 *
 * @param {Array} tokens Tokens, in order.
 * @param {number} pos Offset.
 * @return {number} Index (tokens.length when none).
 */
function firstTokenAfter( tokens, pos ) {
	let low = 0;
	let high = tokens.length;
	while ( low < high ) {
		const middle = ( low + high ) >> 1;
		if ( tokens[ middle ].end <= pos ) {
			low = middle + 1;
		} else {
			high = middle;
		}
	}
	return low;
}

/**
 * Tokens that overlap [from, to).
 *
 * @param {Array} tokens Tokens.
 * @param {number} from Start.
 * @param {number} to End.
 * @return {Array} Tokens.
 */
function tokensIn( tokens, from, to ) {
	const found = [];
	for ( let k = firstTokenAfter( tokens, from ); k < tokens.length && tokens[ k ].start < to; k++ ) {
		found.push( tokens[ k ] );
	}
	return found;
}

/**
 * Whether the part [from, to) of a shortcode is text for the HTML reading too: every token there is
 * text, or (inside the attribute text of the opening tag) markup that ends there as well.
 *
 * @param {object} context Parse context.
 * @param {number} from Start.
 * @param {number} to End.
 * @param {object|null} attributes { start, end } of the attribute text, or null.
 * @return {boolean} Whether it is.
 */
function isTextRange( context, from, to, attributes ) {
	return tokensIn( context.tokens, from, to ).every( ( token ) => 'text' === token.type
		|| ( attributes && 'raw' !== token.type && token.start >= attributes.start && token.end <= attributes.end ) );
}

/**
 * Text tokens with the shortcode-like tags WordPress does not run split off as raw nodes: unknown
 * names, closing tags without opening tag, and registered tags it skips (inside "< ... >" for
 * example). They are printed as text, so they are code here, not blocks.
 *
 * @param {object} context Parse context.
 * @param {number} from Start.
 * @param {number} to End.
 * @return {Array} Text and raw tokens.
 */
function splitText( context, from, to ) {
	const { src, isRegistered, warnings } = context;
	const pieces = [];
	let pos = from;
	const expression = /\[(\/?)([^<>&/[\]\x00-\x20=]+)/g;
	expression.lastIndex = from;
	let match;
	while ( null !== ( match = expression.exec( src ) ) && match.index < to ) {
		const name = match[ 2 ];
		const registered = isRegistered( name );
		if ( ! registered && ! looksLikeShortcode( name ) ) {
			continue;
		}
		const bracket = src.indexOf( ']', match.index );
		const end = -1 === bracket || bracket >= to ? Math.min( to, match.index + match[ 0 ].length ) : bracket + 1;
		let reason = 'unregistered-shortcode';
		if ( registered ) {
			reason = match[ 1 ] ? 'unpaired-shortcode-close' : 'shortcode-not-run';
		}
		if ( match.index > pos ) {
			pieces.push( { type: 'text', start: pos, end: match.index } );
		}
		pieces.push( { type: 'raw', start: match.index, end, reason, name } );
		warnings.push( { type: reason, start: match.index, end, name } );
		pos = end;
		expression.lastIndex = end;
	}
	if ( to > pos ) {
		pieces.push( { type: 'text', start: pos, end: to } );
	}
	return pieces;
}

/**
 * Build nodes for [from, to): the shortcodes WordPress runs there, with the HTML between them
 * nested within this scope.
 *
 * @param {object} context Parse context { src, masked, tokens, isRegistered, warnings }.
 * @param {number} from Start.
 * @param {number} to End.
 * @param {boolean} top Whether this is the whole template (not a shortcode's content).
 * @return {Array} Nodes.
 */
function buildScope( context, from, to, top ) {
	const { src, masked, tokens, isRegistered, warnings } = context;
	const matches = findShortcodeMatches( masked, from, to, isRegistered, top ? src : masked );

	// Shortcodes the HTML reading agrees on, and regions where it does not (or that WordPress
	// prints as text). A region grows over every tag it touches, so it never splits one.
	const shortcodes = [];
	let regions = [];
	for ( const match of matches ) {
		if ( match.escaped ) {
			regions.push( { start: match.start, end: match.end, reason: 'escaped-shortcode' } );
			continue;
		}
		const closing = match.close ? { start: match.close.start, end: match.end } : { start: match.end - ( match.doubledClose ? 1 : 0 ), end: match.end };
		const clean = isTextRange( context, match.start, match.openEnd, { start: match.nameEnd, end: match.attributesEnd } )
			&& isTextRange( context, closing.start, closing.end, null );
		if ( clean ) {
			shortcodes.push( match );
		} else {
			regions.push( { start: match.start, end: match.end, reason: 'shortcode-crosses-html' } );
		}
	}
	let changed = true;
	while ( changed && regions.length ) {
		changed = false;
		for ( const region of regions ) {
			for ( const token of tokensIn( tokens, region.start, region.end ) ) {
				if ( 'text' !== token.type && ( token.start < region.start || token.end > region.end ) ) {
					region.start = Math.max( from, Math.min( region.start, token.start ) );
					region.end = Math.min( to, Math.max( region.end, token.end ) );
					changed = true;
				}
			}
		}
		regions.sort( ( a, b ) => a.start - b.start );
		const merged = [];
		for ( const region of regions ) {
			const last = merged[ merged.length - 1 ];
			if ( last && region.start < last.end ) {
				last.end = Math.max( last.end, region.end );
				changed = true;
			} else {
				merged.push( region );
			}
		}
		regions = merged;
		// A region that reached a shortcode takes it in.
		for ( let index = shortcodes.length - 1; 0 <= index; index-- ) {
			const shortcode = shortcodes[ index ];
			const region = regions.find( ( candidate ) => candidate.start < shortcode.end && candidate.end > shortcode.start );
			if ( region ) {
				region.start = Math.min( region.start, shortcode.start );
				region.end = Math.max( region.end, shortcode.end );
				shortcodes.splice( index, 1 );
				changed = true;
			}
		}
	}

	const items = [];
	const addTokens = ( a, b ) => {
		for ( const token of tokensIn( tokens, a, b ) ) {
			const start = Math.max( a, token.start );
			const end = Math.min( b, token.end );
			if ( 'text' === token.type ) {
				items.push( ...splitText( context, start, end ) );
			} else if ( start === token.start && end === token.end ) {
				items.push( token );
			} else {
				// Cannot happen: scopes and regions end in text. Kept as code if it does.
				items.push( { type: 'raw', start, end, reason: 'split-markup' } );
			}
		}
	};

	const ordered = [
		...shortcodes.map( ( match ) => ( { start: match.start, end: match.end, match } ) ),
		...regions.map( ( region ) => ( { start: region.start, end: region.end, region } ) ),
	].sort( ( a, b ) => a.start - b.start );

	let pos = from;
	for ( const entry of ordered ) {
		addTokens( pos, entry.start );
		if ( entry.region ) {
			items.push( { type: 'raw', start: entry.region.start, end: entry.region.end, reason: entry.region.reason } );
		} else {
			const match = entry.match;
			if ( match.doubledOpen ) {
				items.push( { type: 'text', start: match.start, end: match.start + 1 } );
			}
			const end = match.end - ( match.doubledClose ? 1 : 0 );
			const node = {
				kind: 'shortcode',
				name: match.name,
				start: match.start + ( match.doubledOpen ? 1 : 0 ),
				end,
				open: { start: match.start + ( match.doubledOpen ? 1 : 0 ), end: match.openEnd, nameStart: match.nameStart, nameEnd: match.nameEnd, attributesEnd: match.attributesEnd },
				close: match.close ? { start: match.close.start, end: match.close.end } : null,
				selfClosing: match.selfClosing,
				attributes: parseShortcodeAttributes( src, match.nameEnd, match.attributesEnd ),
				contentStart: match.openEnd,
				contentEnd: match.close ? match.close.start : match.openEnd,
				children: [],
			};
			if ( match.doubledOpen || match.doubledClose ) {
				// "[[name]" or "[name]]": one bracket more and WordPress prints it as text.
				node.escapeAdjacent = true;
			}
			if ( match.close ) {
				node.children = buildScope( context, match.openEnd, match.close.start, false );
				fillGaps( node.children, node.contentStart, node.contentEnd );
				// HTML that starts inside and ends outside (or the other way round): moving or
				// removing the shortcode would take half an element with it.
				if ( hasBrokenHtml( node.children ) ) {
					node.htmlCrosses = true;
				}
			}
			items.push( node );
			if ( match.doubledClose ) {
				items.push( { type: 'text', start: end, end: match.end } );
			}
		}
		pos = entry.end;
	}
	addTokens( pos, to );

	return nestHtml( mergeText( items ), warnings );
}

/**
 * Whether nodes hold an end tag without start tag or an element without end tag, at any depth.
 *
 * @param {Array} nodes Nodes.
 * @return {boolean} Whether they do.
 */
function hasBrokenHtml( nodes ) {
	return nodes.some( ( node ) => node.implicitEnd || ( 'raw' === node.kind && 'unmatched-end-tag' === node.reason ) || ( node.children && hasBrokenHtml( node.children ) ) );
}

/**
 * Join text tokens that touch.
 *
 * @param {Array} items Tokens and nodes.
 * @return {Array} Items.
 */
function mergeText( items ) {
	const merged = [];
	for ( const item of items ) {
		const last = merged[ merged.length - 1 ];
		if ( last && 'text' === item.type && 'text' === last.type && last.end === item.start ) {
			last.end = item.end;
		} else {
			merged.push( 'text' === item.type ? { ...item } : item );
		}
	}
	return merged;
}

/**
 * Nest HTML start and end tags within one scope.
 *
 * @param {Array} items Tokens and finished shortcode nodes.
 * @param {Array} warnings Collects problems found.
 * @return {Array} Nodes.
 */
function nestHtml( items, warnings ) {
	const root = { children: [] };
	const stack = [ root ];
	const top = () => stack[ stack.length - 1 ];

	const closeImplicitly = ( node ) => {
		const last = node.children[ node.children.length - 1 ];
		node.end = last ? last.end : node.startTag.end;
		node.contentEnd = node.end;
		node.implicitEnd = true;
		warnings.push( { type: 'unclosed-element', start: node.start, end: node.startTag.end, name: node.tagName } );
	};

	for ( const item of items ) {
		if ( 'startTag' === item.type ) {
			const node = elementNode( item );
			top().children.push( node );
			if ( ! node.void && ! node.selfClosing ) {
				stack.push( node );
			}
		} else if ( 'endTag' === item.type ) {
			let index = -1;
			for ( let s = stack.length - 1; 0 < s; s-- ) {
				if ( stack[ s ].tagName === item.name ) {
					index = s;
					break;
				}
			}
			if ( -1 === index ) {
				warnings.push( { type: 'unmatched-end-tag', start: item.start, end: item.end, name: item.name } );
				top().children.push( { kind: 'raw', start: item.start, end: item.end, reason: 'unmatched-end-tag' } );
				continue;
			}
			while ( stack.length - 1 > index ) {
				closeImplicitly( stack.pop() );
			}
			const node = stack.pop();
			node.endTag = { start: item.start, end: item.end };
			node.contentEnd = item.start;
			node.end = item.end;
		} else if ( 'text' === item.type ) {
			top().children.push( { kind: 'text', start: item.start, end: item.end } );
		} else if ( 'comment' === item.type ) {
			top().children.push( { kind: 'comment', start: item.start, end: item.end, declaration: !! item.declaration } );
		} else if ( 'raw' === item.type ) {
			// Script and style text and [[escaped]] shortcodes are written that way on purpose.
			if ( 'raw-text' !== item.reason && 'escaped-shortcode' !== item.reason && ! item.name ) {
				warnings.push( { type: item.reason, start: item.start, end: item.end } );
			}
			top().children.push( { kind: 'raw', start: item.start, end: item.end, reason: item.reason } );
		} else {
			// Shortcode node or text node made in buildScope.
			top().children.push( item );
		}
	}
	while ( 1 < stack.length ) {
		closeImplicitly( stack.pop() );
	}

	// Fill content ranges.
	const finish = ( nodes ) => {
		for ( const node of nodes ) {
			if ( ( 'element' === node.kind || 'layout' === node.kind ) && node.children.length ) {
				finish( node.children );
				fillGaps( node.children, node.contentStart, node.contentEnd );
			}
		}
	};
	finish( root.children );
	return root.children;
}

/**
 * Children are contiguous already because every character is in a token. This checks it.
 *
 * @param {Array} children Child nodes.
 * @param {number} start Content start.
 * @param {number} end Content end.
 */
function fillGaps( children, start, end ) {
	let pos = start;
	for ( const child of children ) {
		if ( child.start !== pos ) {
			throw new Error( `Template parser gap at ${ pos }-${ child.start }.` );
		}
		pos = child.end;
	}
	if ( pos !== end ) {
		throw new Error( `Template parser gap at ${ pos }-${ end }.` );
	}
}

/**
 * Parse template HTML.
 *
 * @param {string} src Source.
 * @param {object} options { shortcodes } the names registered on the site (an array or Set, in
 *                         the order WordPress registered them), or { isShortcode( name ) }.
 *                         Default: the shortcodes in blocks.json.
 * @return {object} { source, roots: [nodes], warnings } with plain nested nodes (no ids yet).
 */
export function parseHtmlTree( src, options = {} ) {
	const context = {
		src,
		masked: maskHtml( src ),
		tokens: tokenizeHtml( src ),
		isRegistered: registryTest( options.shortcodes || options.isShortcode || defaultIsShortcode ),
		warnings: [],
	};
	const roots = buildScope( context, 0, src.length, true );
	fillGaps( roots, 0, src.length );
	return { source: src, roots, warnings: context.warnings };
}
