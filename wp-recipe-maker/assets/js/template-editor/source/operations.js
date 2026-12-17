/**
 * Operations on template documents. Each one turns into text edits that touch only the range it
 * is about, then the document is parsed again with ids kept (document.js).
 *
 * An operation is a plain object, so the editor can keep them in its undo history, and
 * applyOperation( doc, op ) returns the new document. Invalid operations throw an Error with a
 * message for developers; the interface prevents them.
 *
 * When an edit cannot be placed safely (a comment inside the value to change, a block whose end is
 * not certain, a shortcode WordPress would read differently afterwards), applyOperation() throws an
 * EditInCode error and changes nothing: the interface offers the code editor for that part
 * instead. tryOperation() returns that as a result. Nothing is ever guessed.
 *
 * Moving or duplicating a block copies its text exactly; only the line break and indentation
 * around it are written.
 */

import { parseHtmlTree } from './html';
import { blockChildren, canHoldChildren, contains, editPart, isBlock, setPartSource } from './document';
import { encodeAttributeValue, isValidAttributeName } from './shortcode';
import { valueBounds } from './css';
import { indentUnit, isOwnLine, lineEnd, lineEnding, lineIndent, lineStart } from './text';

const fail = ( message ) => {
	throw new Error( message );
};

/**
 * An edit that is left to the code editor. `reason` says why, for the interface:
 * - comment-in-value: the value to change has a comment inside it;
 * - inline-style: the style attribute uses a character reference the writer does not know, or
 *   ends inside a string, comment or parenthesis;
 * - quoted-attribute: the attribute is unquoted and holds a quote;
 * - no-block: an at-rule statement has no block to put a declaration in;
 * - shortcodes-changed: the edit would change which shortcodes WordPress runs elsewhere;
 * - a node's codeOnly reason (inferred-end, escape, escaped-shortcode, shortcode-crosses-html,
 *   unregistered-shortcode, unpaired-shortcode-close, shortcode-not-run, raw-text, ...).
 */
export class EditInCode extends Error {
	/**
	 * @param {string} reason Reason.
	 * @param {string} id     Node id the edit was about, if any.
	 */
	constructor( reason, id = null ) {
		super( `Edit this in code: ${ reason }${ id ? ` (${ id })` : '' }.` );
		this.name = 'EditInCode';
		this.editInCode = true;
		this.reason = reason;
		this.id = id;
	}
}

const inCode = ( reason, id ) => {
	throw new EditInCode( reason, id );
};

/**
 * Refuse a structural change of a node that is code only.
 *
 * @param {object} node Node.
 */
const requireStructural = ( node ) => {
	if ( node.codeOnly ) {
		inCode( node.codeOnly, node.id );
	}
};

const getNode = ( part, id, kinds ) => {
	const node = part.nodes[ id ];
	if ( ! node ) {
		fail( `No node ${ id }.` );
	}
	if ( kinds && ! kinds.includes( node.kind ) ) {
		fail( `Node ${ id } is a ${ node.kind }, expected ${ kinds.join( ' or ' ) }.` );
	}
	return node;
};

/* ---------------------------------------------------------------------------------------------
 * Shortcode attributes
 * ------------------------------------------------------------------------------------------- */

/**
 * Edits that set a shortcode attribute. The last occurrence wins in WordPress, so that is the one
 * changed; the value keeps its quote style when it can hold the new value.
 *
 * @param {object} part HTML part.
 * @param {object} node Shortcode node.
 * @param {string} name Attribute name.
 * @param {string} value Value as shown to people (decoded).
 * @return {Array} Edits.
 */
function setShortcodeAttributeEdits( part, node, name, value ) {
	if ( ! isValidAttributeName( name ) ) {
		fail( `Invalid attribute name ${ name }.` );
	}
	const key = name.toLowerCase();
	const value_ = String( value );
	const matches = node.attributes.filter( ( attribute ) => attribute.name === key );
	const attribute = matches[ matches.length - 1 ];

	if ( attribute ) {
		if ( '"' === attribute.quote ) {
			return [ { start: attribute.valueStart, end: attribute.valueEnd, text: encodeAttributeValue( value_ ) } ];
		}
		if ( "'" === attribute.quote && ! /['\]]/.test( value_ ) ) {
			return [ { start: attribute.valueStart, end: attribute.valueEnd, text: value_ } ];
		}
		if ( '' === attribute.quote && /^[^\s'"\]/]+$/.test( value_ ) ) {
			return [ { start: attribute.valueStart, end: attribute.valueEnd, text: value_ } ];
		}
		return [ { start: attribute.start, end: attribute.end, text: `${ attribute.writtenName }="${ encodeAttributeValue( value_ ) }"` } ];
	}

	// New attribute after the last one, or after the tag name.
	const last = node.attributes[ node.attributes.length - 1 ];
	const at = last ? last.end : node.open.nameEnd;
	return [ { start: at, end: at, text: ` ${ key }="${ encodeAttributeValue( value_ ) }"` } ];
}

/**
 * Edits that remove every occurrence of a shortcode attribute with the whitespace before it.
 *
 * @param {object} part HTML part.
 * @param {object} node Shortcode node.
 * @param {string} name Attribute name.
 * @return {Array} Edits.
 */
function removeShortcodeAttributeEdits( part, node, name ) {
	const key = name.toLowerCase();
	return node.attributes
		.filter( ( attribute ) => attribute.name === key )
		.map( ( attribute ) => {
			let start = attribute.start;
			while ( start > node.open.nameEnd && /\s/.test( part.source[ start - 1 ] ) ) {
				start--;
			}
			return { start, end: attribute.end, text: '' };
		} );
}

/* ---------------------------------------------------------------------------------------------
 * HTML attributes, classes and inline styles
 * ------------------------------------------------------------------------------------------- */

/**
 * Edits that set an HTML attribute. The value is attribute text as it should be written
 * (entities, shortcodes and all); only a double quote is encoded when it would end the value.
 *
 * @param {object} part HTML part.
 * @param {object} node Element or layout node.
 * @param {string} name Attribute name.
 * @param {string} value Attribute text.
 * @return {Array} Edits.
 */
function setTagAttributeEdits( part, node, name, value ) {
	if ( ! /^[a-zA-Z_:][-a-zA-Z0-9_:.]*$/.test( name ) ) {
		fail( `Invalid attribute name ${ name }.` );
	}
	const key = name.toLowerCase();
	const text = String( value );
	const attribute = node.attributes.find( ( candidate ) => candidate.name === key );
	if ( attribute ) {
		if ( '"' === attribute.quote ) {
			return [ { start: attribute.valueStart, end: attribute.valueEnd, text: text.replace( /"/g, '&quot;' ) } ];
		}
		if ( "'" === attribute.quote && ! text.includes( "'" ) ) {
			return [ { start: attribute.valueStart, end: attribute.valueEnd, text } ];
		}
		return [ { start: attribute.start, end: attribute.end, text: `${ attribute.writtenName }="${ text.replace( /"/g, '&quot;' ) }"` } ];
	}
	const last = node.attributes[ node.attributes.length - 1 ];
	const at = last ? last.end : node.startTag.nameEnd;
	return [ { start: at, end: at, text: ` ${ key }="${ text.replace( /"/g, '&quot;' ) }"` } ];
}

/**
 * Edits that remove an HTML attribute with the whitespace before it.
 *
 * @param {object} part HTML part.
 * @param {object} node Element or layout node.
 * @param {string} name Attribute name.
 * @return {Array} Edits.
 */
function removeTagAttributeEdits( part, node, name ) {
	const key = name.toLowerCase();
	return node.attributes
		.filter( ( attribute ) => attribute.name === key )
		.map( ( attribute ) => {
			let start = attribute.start;
			while ( start > node.startTag.nameEnd && /\s/.test( part.source[ start - 1 ] ) ) {
				start--;
			}
			return { start, end: attribute.end, text: '' };
		} );
}

/**
 * Edits that add a class name at the end of the class attribute.
 *
 * @param {object} part HTML part.
 * @param {object} node Element or layout node.
 * @param {string} className Class.
 * @return {Array} Edits.
 */
function addClassEdits( part, node, className ) {
	if ( ! /^[^\s"'<>]+$/.test( className ) ) {
		fail( `Invalid class name ${ className }.` );
	}
	if ( node.classes.some( ( entry ) => entry.name === className ) ) {
		return [];
	}
	const attribute = node.attributes.find( ( candidate ) => 'class' === candidate.name );
	if ( ! attribute || null === attribute.value ) {
		return setTagAttributeEdits( part, node, 'class', className );
	}
	const last = node.classes[ node.classes.length - 1 ];
	if ( ! last ) {
		return [ { start: attribute.valueStart, end: attribute.valueEnd, text: className } ];
	}
	if ( '' === attribute.quote ) {
		return [ { start: attribute.start, end: attribute.end, text: `${ attribute.writtenName }="${ attribute.value } ${ className }"` } ];
	}
	return [ { start: last.end, end: last.end, text: ' ' + className } ];
}

/**
 * Edits that remove a class name and one space next to it.
 *
 * @param {object} part HTML part.
 * @param {object} node Element or layout node.
 * @param {string} className Class.
 * @return {Array} Edits.
 */
function removeClassEdits( part, node, className ) {
	const attribute = node.attributes.find( ( candidate ) => 'class' === candidate.name );
	return node.classes
		.filter( ( entry ) => entry.name === className )
		.map( ( entry ) => {
			let start = entry.start;
			let end = entry.end;
			if ( start > attribute.valueStart && /\s/.test( part.source[ start - 1 ] ) ) {
				start--;
			} else if ( end < attribute.valueEnd && /\s/.test( part.source[ end ] ) ) {
				end++;
			}
			return { start, end, text: '' };
		} );
}

/**
 * Write CSS text for an attribute with the given quote.
 *
 * @param {string} text  CSS text.
 * @param {string} quote Quote of the attribute ('"', "'" or '').
 * @return {string} Attribute text.
 */
function encodeForAttribute( text, quote ) {
	const escaped = text.replace( /&/g, '&amp;' );
	if ( "'" === quote ) {
		return escaped.replace( /'/g, '&#39;' );
	}
	return escaped.replace( /"/g, '&quot;' );
}

/**
 * Edits that set one declaration of an inline style attribute, such as
 * --wprm-layout-container-text-color. Other declarations, comments and spacing keep their text.
 *
 * @param {object} part HTML part.
 * @param {object} node Element or layout node.
 * @param {string} property CSS property.
 * @param {string} value CSS value.
 * @return {Array} Edits.
 */
function setStyleEdits( part, node, property, value ) {
	assertSafeCssValue( value );
	if ( ! /^-{0,2}[a-zA-Z][\w-]*$/.test( property ) ) {
		fail( `Invalid CSS property ${ property }.` );
	}
	const attribute = node.attributes.find( ( candidate ) => 'style' === candidate.name );
	if ( ! attribute || null === attribute.value ) {
		return setTagAttributeEdits( part, node, 'style', encodeForAttribute( `${ property }: ${ value };`, '"' ) );
	}
	if ( node.styleIssue ) {
		inCode( 'inline-style', node.id );
	}
	const src = part.source;

	// An unquoted attribute gets quotes when the new text needs them.
	const requote = ( edits ) => {
		if ( '' !== attribute.quote ) {
			return edits;
		}
		let text = src.slice( attribute.valueStart, attribute.valueEnd );
		// From the end, and at the same offset the later edit first, so the text comes out in order.
		const sorted = edits.map( ( edit, order ) => ( { ...edit, order } ) ).sort( ( a, b ) => b.start - a.start || b.order - a.order );
		for ( const edit of sorted ) {
			text = text.slice( 0, edit.start - attribute.valueStart ) + edit.text + text.slice( edit.end - attribute.valueStart );
		}
		if ( ! /[\s"'=<>`]/.test( text ) ) {
			return edits;
		}
		if ( /"/.test( src.slice( attribute.valueStart, attribute.valueEnd ) ) ) {
			inCode( 'quoted-attribute', node.id );
		}
		return [ { start: attribute.start, end: attribute.end, text: `${ attribute.writtenName }="${ text.replace( /"/g, '&quot;' ) }"` } ];
	};
	const write = ( text ) => ( '' === attribute.quote ? text : encodeForAttribute( text, attribute.quote ) );

	const existing = node.style.filter( ( declaration ) => declaration.property === property );
	if ( existing.length ) {
		const declaration = existing[ existing.length - 1 ];
		if ( declaration.commentInValue ) {
			inCode( 'comment-in-value', node.id );
		}
		return requote( [ { start: declaration.valueStart, end: declaration.valueEnd, text: write( value ) } ] );
	}

	const text = attribute.value;
	const declarationText = `${ property }: ${ value }`;
	const last = node.style[ node.style.length - 1 ];
	if ( ! last ) {
		// Only whitespace or comments in it.
		const trimmed = text.trimEnd();
		const at = attribute.valueStart + trimmed.length;
		return requote( [ { start: at, end: at, text: ( trimmed.length ? ' ' : '' ) + write( declarationText + ';' ) } ] );
	}
	// Follow the attribute's own habit: a final semicolon or not, a space after semicolons or not.
	const at = attribute.valueStart + text.trimEnd().length;
	const space = /;\s/.test( text ) || ! text.includes( ';' ) ? ' ' : '';
	if ( last.semicolonEnd > last.end ) {
		return requote( [ { start: at, end: at, text: space + write( declarationText + ';' ) } ] );
	}
	return requote( [
		{ start: last.end, end: last.end, text: ';' },
		{ start: at, end: at, text: space + write( declarationText ) },
	] );
}

/**
 * Edits that remove one declaration of an inline style attribute. The style attribute goes when
 * nothing is left in it.
 *
 * @param {object} part HTML part.
 * @param {object} node Element or layout node.
 * @param {string} property CSS property.
 * @return {Array} Edits.
 */
function removeStyleEdits( part, node, property ) {
	const matches = node.style.filter( ( declaration ) => declaration.property === property );
	if ( ! matches.length ) {
		return [];
	}
	if ( node.styleIssue ) {
		inCode( 'inline-style', node.id );
	}
	const attribute = node.attributes.find( ( candidate ) => 'style' === candidate.name );
	if ( matches.length === node.style.length && ! /\/\*/.test( attribute.value ) ) {
		return removeTagAttributeEdits( part, node, 'style' );
	}
	const last = node.style[ node.style.length - 1 ];
	return matches.map( ( declaration ) => {
		const index = node.style.indexOf( declaration );
		if ( declaration === last && 0 < index ) {
			// Last one: take the separator before it, so "a: 1; b: 2" becomes "a: 1" again and
			// "a: 1; b: 2;" becomes "a: 1;".
			const previous = node.style[ index - 1 ];
			const ownSemicolon = declaration.semicolonEnd > declaration.end;
			const start = ownSemicolon ? previous.semicolonEnd : previous.end;
			return { start, end: declaration.semicolonEnd, text: '' };
		}
		let end = declaration.semicolonEnd;
		while ( end < attribute.valueEnd && /\s/.test( part.source[ end ] ) ) {
			end++;
		}
		return { start: declaration.start, end, text: '' };
	} );
}

/**
 * Refuse CSS values that could end a declaration, a rule or a style element: ";", "{" and "}"
 * outside strings, comment markers, "<" and unterminated strings. Font names keep their quotes.
 *
 * Quotes are fine in a style attribute: the writer encodes them for the attribute.
 *
 * @param {string} value CSS value.
 */
export function assertSafeCssValue( value ) {
	const text = String( value );
	let quote = '';
	for ( let i = 0; i < text.length; i++ ) {
		const ch = text[ i ];
		if ( quote ) {
			if ( '\\' === ch ) {
				i++;
			} else if ( ch === quote ) {
				quote = '';
			}
			continue;
		}
		if ( '"' === ch || "'" === ch ) {
			quote = ch;
		} else if ( ';' === ch || '{' === ch || '}' === ch ) {
			fail( `Unsafe CSS value ${ text }.` );
		}
	}
	if ( quote || /<|\/\*|\*\//.test( text ) || /[\r\n]/.test( text ) ) {
		fail( `Unsafe CSS value ${ text }.` );
	}
}

/* ---------------------------------------------------------------------------------------------
 * Blocks
 * ------------------------------------------------------------------------------------------- */

/**
 * Where block children of a parent go: the content range and how lines are indented in it.
 *
 * @param {object} part HTML part.
 * @param {string|null} parentId Parent id or null for the root.
 * @return {object} { contentStart, contentEnd, closingStart }.
 */
function contentOf( part, parentId ) {
	if ( null === parentId ) {
		return { contentStart: 0, contentEnd: part.source.length, root: true };
	}
	const parent = getNode( part, parentId );
	if ( ! canHoldChildren( parent ) ) {
		fail( `Node ${ parentId } cannot hold blocks.` );
	}
	return { contentStart: parent.contentStart, contentEnd: parent.contentEnd, root: false, parent };
}

/**
 * Edits that put text at a position among the blocks of a parent. Lines are kept: a block that
 * goes next to a block on its own line gets its own line with the same indentation.
 *
 * @param {object} part HTML part.
 * @param {string|null} parentId Parent id.
 * @param {number} position Index among the block children.
 * @param {Function} pieces ( indent ) => pieces of the inserted text.
 * @param {string|null} skip Block id to leave out of the count (the block being moved).
 * @return {Array} Edits.
 */
function insertEdits( part, parentId, position, pieces, skip = null ) {
	const src = part.source;
	const eol = lineEnding( src );
	const siblings = blockChildren( part, parentId ).filter( ( id ) => id !== skip );
	const index = Math.max( 0, Math.min( position, siblings.length ) );

	if ( index < siblings.length ) {
		const anchor = part.nodes[ siblings[ index ] ];
		if ( isOwnLine( src, anchor.start, anchor.end ) ) {
			const indent = lineIndent( src, anchor.start );
			return [ { start: anchor.start, end: anchor.start, pieces: [ ...pieces( indent ), { text: eol + indent } ] } ];
		}
		return [ { start: anchor.start, end: anchor.start, pieces: pieces( '' ) } ];
	}

	if ( siblings.length ) {
		const anchor = part.nodes[ siblings[ siblings.length - 1 ] ];
		if ( isOwnLine( src, anchor.start, anchor.end ) ) {
			const indent = lineIndent( src, anchor.start );
			return [ { start: anchor.end, end: anchor.end, pieces: [ { text: eol + indent }, ...pieces( indent ) ] } ];
		}
		return [ { start: anchor.end, end: anchor.end, pieces: pieces( '' ) } ];
	}

	// No blocks yet.
	const { contentStart, contentEnd, root, parent } = contentOf( part, parentId );
	if ( root ) {
		const trailing = src.length && ! /\n\s*$/.test( src ) ? eol : '';
		return [ { start: src.length, end: src.length, pieces: [ { text: trailing }, ...pieces( '' ) ] } ];
	}
	const content = src.slice( contentStart, contentEnd );
	if ( content.includes( '\n' ) && '' === content.trim() ) {
		// <div>\n    </div>: a line between the tags, one step deeper than the closing tag.
		const closingIndent = lineIndent( src, contentEnd );
		const indent = lineIndent( src, parent.start ) + indentUnit( src );
		const at = lineStart( src, contentEnd );
		if ( at > contentStart ) {
			return [ { start: at, end: at, pieces: [ { text: indent }, ...pieces( indent ), { text: eol } ] } ];
		}
		return [ { start: contentEnd, end: contentEnd, pieces: [ { text: eol + indent }, ...pieces( indent ), { text: eol + closingIndent } ] } ];
	}
	return [ { start: contentStart, end: contentStart, pieces: pieces( '' ) } ];
}

/**
 * Whether the children of a parent from index lo to index hi (block children, as blockChildren
 * lists them) stand on one line together somewhere: at least one pair of neighbours has no line
 * break between them, like `[wprm-recipe-jump] - [wprm-recipe-print]`.
 *
 * @param {object} part HTML part.
 * @param {Array} children Block children of the parent.
 * @param {number} lo First index.
 * @param {number} hi Last index.
 * @return {boolean} Whether they do.
 */
export function sharesLine( part, children, lo, hi ) {
	for ( let at = Math.max( 0, lo ); at < Math.min( hi, children.length - 1 ); at++ ) {
		const gap = part.source.slice( part.nodes[ children[ at ] ].end, part.nodes[ children[ at + 1 ] ].start );
		if ( ! /[\r\n]/.test( gap ) ) {
			return true;
		}
	}
	return false;
}

/**
 * A move inside the same parent among blocks that share a line with text between them
 * (`[wprm-recipe-jump] - [wprm-recipe-print]`): the text stays where it is and the blocks change
 * places around it (`[wprm-recipe-print] - [wprm-recipe-jump]`). Blocks on lines of their own move
 * with their line instead (insertEdits and removalRange), so this is null for them.
 *
 * @param {object} part HTML part.
 * @param {string} id Block being moved.
 * @param {string|null} parent Parent it goes to.
 * @param {number} position Index among the parent's block children without the moved block.
 * @return {Array|null} Edits ([] when nothing changes), or null when this is not such a move.
 */
export function reorderAroundText( part, id, parent, position ) {
	const node = part.nodes[ id ];
	// Text that is moved itself goes where it is put.
	if ( ! node || 'text' === node.kind || ( node.parent ?? null ) !== parent ) {
		return null;
	}
	const children = blockChildren( part, parent );
	const from = children.indexOf( id );
	const others = children.filter( ( child ) => child !== id );
	const to = Math.max( 0, Math.min( position, others.length ) );
	if ( from < 0 || from === to ) {
		return null;
	}
	const lo = Math.min( from, to );
	const hi = Math.max( from, to );
	if ( ! sharesLine( part, children, lo, hi ) ) {
		return null;
	}
	// The children in their new order; text keeps its slot, the other blocks fill the other slots
	// in that order.
	const order = [ ...others.slice( 0, to ), id, ...others.slice( to ) ];
	const isText = ( child ) => 'text' === part.nodes[ child ].kind;
	const moving = order.filter( ( child ) => ! isText( child ) );
	const slots = children.filter( ( child ) => ! isText( child ) );
	const edits = [];
	slots.forEach( ( slot, at ) => {
		if ( slot === moving[ at ] ) {
			return;
		}
		const block = part.nodes[ moving[ at ] ];
		const place = part.nodes[ slot ];
		edits.push( { start: place.start, end: place.end, pieces: [ { text: part.source.slice( block.start, block.end ), from: block.start } ] } );
	} );
	return edits;
}

/**
 * Range to cut when a block goes: its own line(s) when it has them, otherwise just the block.
 *
 * @param {object} part HTML part.
 * @param {object} node Block node.
 * @return {object} { start, end }.
 */
function removalRange( part, node ) {
	const src = part.source;
	if ( isOwnLine( src, node.start, node.end ) ) {
		const start = lineStart( src, node.start );
		const end = lineEnd( src, node.end );
		if ( end < src.length ) {
			return { start, end: end + 1 };
		}
		// Last line: take the line break before it instead.
		let before = start;
		if ( before > 0 && '\n' === src[ before - 1 ] ) {
			before--;
			if ( before > 0 && '\r' === src[ before - 1 ] ) {
				before--;
			}
		}
		return { start: before, end };
	}
	return { start: node.start, end: node.end };
}

/**
 * The blocks inside a container as text for its place: without the container's tags, the blank
 * lines around them and one step of indentation. Content in a pre or textarea element is kept
 * exactly.
 *
 * @param {object} part HTML part.
 * @param {object} node Container node.
 * @return {string} Text ('' when the container is empty).
 */
function unwrappedText( part, node ) {
	const src = part.source;
	const inner = src.slice( node.contentStart, node.contentEnd );
	if ( '' === inner.trim() ) {
		return '';
	}
	if ( ! inner.includes( '\n' ) || /<(pre|textarea)\b/i.test( inner ) ) {
		return inner.trim();
	}
	const lines = inner.split( /\r?\n/ );
	while ( lines.length && '' === lines[ 0 ].trim() ) {
		lines.shift();
	}
	while ( lines.length && '' === lines[ lines.length - 1 ].trim() ) {
		lines.pop();
	}
	const childIndent = /^[ \t]*/.exec( lines[ 0 ] )[ 0 ];
	const ownIndent = lineIndent( src, node.start );
	return lines.map( ( line, index ) => {
		const body = line.startsWith( childIndent ) ? line.slice( childIndent.length ) : line.replace( /^[ \t]+/, '' );
		return ( index && '' !== body ? ownIndent : '' ) + body;
	} ).join( lineEnding( src ) );
}

/**
 * Pieces for the text of an existing block at its new place: its text exactly as it is, also the
 * indentation of its later lines (it can be inside a pre element or an attribute value). Only the
 * line break and indentation before and after it are new (insertEdits()).
 *
 * @param {object} part HTML part.
 * @param {object} node Block node.
 * @param {boolean} copy Whether it is a copy.
 * @return {Function} () => pieces.
 */
function blockPieces( part, node, copy ) {
	const text = part.source.slice( node.start, node.end );
	return () => [ { text, from: node.start, copy } ];
}

/**
 * Pieces for new text placed at an indentation: every line after the first gets the indentation.
 *
 * @param {string} text Text.
 * @return {Function} ( indent ) => pieces.
 */
function newTextPieces( text ) {
	return ( indent ) => [ { text: indent ? text.replace( /\n(?=[^\n])/g, '\n' + indent ) : text } ];
}

/* ---------------------------------------------------------------------------------------------
 * CSS
 * ------------------------------------------------------------------------------------------- */

/**
 * Declarations bound to a template property.
 *
 * @param {object} part CSS part.
 * @param {string} propertyId Property id without "wprm_".
 * @return {Array} Declaration nodes.
 */
export function propertyDeclarations( part, propertyId ) {
	return part.order
		.map( ( id ) => part.nodes[ id ] )
		.filter( ( node ) => 'declaration' === node.kind && node.propertyComment && part.nodes[ node.propertyComment ].property.id === propertyId );
}

/**
 * Edits that set, add or remove a field of a property comment (type=color, site=accent ...).
 *
 * @param {object} part CSS part.
 * @param {object} comment Comment node.
 * @param {string} key Field.
 * @param {string|null} value Value, or null to remove the field.
 * @return {Array} Edits.
 */
function propertyFieldEdits( part, comment, key, value ) {
	if ( ! /^[\w-]+$/.test( key ) || ( null !== value && ! /^[^\s=*/]+$/.test( value ) ) ) {
		fail( `Invalid property field ${ key }=${ value }.` );
	}
	const field = comment.property.fields.find( ( candidate ) => candidate.key === key );
	if ( field ) {
		if ( null === value ) {
			let start = field.start;
			while ( /[ \t]/.test( part.source[ start - 1 ] ) ) {
				start--;
			}
			return [ { start, end: field.end, text: '' } ];
		}
		return [ { start: field.valueStart, end: field.valueEnd, text: value } ];
	}
	if ( null === value ) {
		return [];
	}
	const at = comment.property.lastTokenEnd;
	return [ { start: at, end: at, text: ` ${ key }=${ value }` } ];
}

/**
 * The range of a declaration value that a new value replaces: without the comments and spacing
 * around it, which stay. A comment inside the value leaves it to the code editor.
 *
 * @param {object} part CSS part.
 * @param {object} node Declaration node.
 * @return {object} { start, end }.
 */
function declarationValueRange( part, node ) {
	const bounds = valueBounds( part.source.slice( node.valueStart, node.valueEnd ) );
	if ( bounds.interiorComment ) {
		inCode( 'comment-in-value', node.id );
	}
	if ( bounds.start >= bounds.end ) {
		return { start: node.valueStart, end: node.valueEnd };
	}
	return { start: node.valueStart + bounds.start, end: node.valueStart + bounds.end };
}

/* ---------------------------------------------------------------------------------------------
 * Structure check
 * ------------------------------------------------------------------------------------------- */

/**
 * What WordPress would run and what is code only, as a list of short strings: one per shortcode
 * (name, opening tag, enclosing or not) and per code-only region (reason and text).
 *
 * @param {object} part HTML part (or a parsed tree with plain nodes when ids is null).
 * @param {Array} roots Root nodes or ids.
 * @param {boolean} plain Whether roots are plain nodes (parseHtmlTree) rather than ids.
 * @return {Array} Sorted signature.
 */
function signature( part, roots, plain = false ) {
	const items = [];
	const visit = ( list ) => {
		for ( const entry of list ) {
			const node = plain ? entry : part.nodes[ entry ];
			if ( 'shortcode' === node.kind ) {
				items.push( `sc:${ node.name }:${ part.source.slice( node.open.start, node.open.end ) }:${ node.close ? 1 : 0 }` );
			} else if ( 'raw' === node.kind && 'raw-text' !== node.reason ) {
				items.push( `raw:${ node.reason }:${ part.source.slice( node.start, node.end ) }` );
			}
			if ( node.children ) {
				visit( node.children );
			}
		}
	};
	visit( roots );
	return items.sort();
}

/**
 * Check that a structural edit changed only the shortcodes it was about: the shortcodes and
 * code-only regions after it are the ones before, without those of the removed nodes and with
 * those of the inserted text. Otherwise the edit made WordPress read something else differently
 * (a closing tag that now pairs with another opening tag, for example) and goes to the code editor.
 *
 * @param {object} before Document before.
 * @param {object} after Document after.
 * @param {Array} removed Removed nodes.
 * @param {string} inserted Inserted text.
 * @return {object} after.
 */
function checked( before, after, removed, inserted, renamed = null ) {
	if ( before === after ) {
		return after;
	}
	const expected = signature( before.html, before.html.roots );
	if ( renamed ) {
		// A renamed shortcode: its own entry changes, nothing else may.
		expected.splice( expected.indexOf( renamed.before ), 1, renamed.after );
	}
	for ( const node of removed ) {
		for ( const item of signature( before.html, [ node.id ] ) ) {
			expected.splice( expected.indexOf( item ), 1 );
		}
	}
	if ( inserted ) {
		const tree = parseHtmlTree( inserted, before.html.options || {} );
		expected.push( ...signature( tree, tree.roots, true ) );
	}
	expected.sort();
	const actual = signature( after.html, after.html.roots );
	if ( expected.join( '\n' ) !== actual.join( '\n' ) ) {
		inCode( 'shortcodes-changed' );
	}
	return after;
}

/* ---------------------------------------------------------------------------------------------
 * Apply
 * ------------------------------------------------------------------------------------------- */

/**
 * Apply one operation.
 *
 * HTML: setAttribute, removeAttribute, setShortcodeName, setTagAttribute, removeTagAttribute,
 * addClass, removeClass, setStyle, removeStyle, setTagName, insertBlock, moveBlock,
 * duplicateBlock, removeBlock, unwrapBlock, wrapBlock, replaceBlock, setHtml.
 * CSS: setDeclaration, setProperty, setPropertyField, insertDeclaration, removeDeclaration,
 * appendCss, setCss.
 *
 * @param {object} doc Document.
 * @param {object} op Operation.
 * @return {object} New document. To find what an insert or duplicate made, use
 *                  newBlockIds( before, after ).
 */
export function applyOperation( doc, op ) {
	const html = doc.html;
	const css = doc.css;

	switch ( op.type ) {
		case 'setAttribute':
			return editPart( doc, 'html', setShortcodeAttributeEdits( html, getNode( html, op.id, [ 'shortcode' ] ), op.name, op.value ) );
		case 'removeAttribute':
			return editPart( doc, 'html', removeShortcodeAttributeEdits( html, getNode( html, op.id, [ 'shortcode' ] ), op.name ) );
		case 'setShortcodeName': {
			const node = getNode( html, op.id, [ 'shortcode' ] );
			if ( ! /^[^<>&/[\]\x00-\x20=]+$/.test( op.name ) ) {
				fail( `Invalid shortcode name ${ op.name }.` );
			}
			const edits = [ { start: node.open.nameStart, end: node.open.nameEnd, text: op.name } ];
			if ( node.close ) {
				edits.push( { start: node.close.start + 2, end: node.close.end - 1, text: op.name } );
			}
			// The same ownership check as structural edits: the renamed tag must not pair with
			// another closing tag, or become a name WordPress does not run.
			const open = html.source.slice( node.open.start, node.open.end );
			const renamedOpen = html.source.slice( node.open.start, node.open.nameStart ) + op.name + html.source.slice( node.open.nameEnd, node.open.end );
			const closed = node.close ? 1 : 0;
			return checked( doc, editPart( doc, 'html', edits ), [], '', {
				before: `sc:${ node.name }:${ open }:${ closed }`,
				after: `sc:${ op.name }:${ renamedOpen }:${ closed }`,
			} );
		}
		case 'setTagAttribute':
			return editPart( doc, 'html', setTagAttributeEdits( html, getNode( html, op.id, [ 'element', 'layout' ] ), op.name, op.value ) );
		case 'removeTagAttribute':
			return editPart( doc, 'html', removeTagAttributeEdits( html, getNode( html, op.id, [ 'element', 'layout' ] ), op.name ) );
		case 'addClass':
			return editPart( doc, 'html', addClassEdits( html, getNode( html, op.id, [ 'element', 'layout' ] ), op.className ) );
		case 'removeClass':
			return editPart( doc, 'html', removeClassEdits( html, getNode( html, op.id, [ 'element', 'layout' ] ), op.className ) );
		case 'setStyle':
			return editPart( doc, 'html', setStyleEdits( html, getNode( html, op.id, [ 'element', 'layout' ] ), op.property, op.value ) );
		case 'removeStyle':
			return editPart( doc, 'html', removeStyleEdits( html, getNode( html, op.id, [ 'element', 'layout' ] ), op.property ) );
		case 'setTagName': {
			const node = getNode( html, op.id, [ 'element', 'layout' ] );
			requireStructural( node );
			if ( ! /^[a-zA-Z][a-zA-Z0-9-]*$/.test( op.tagName ) ) {
				fail( `Invalid tag name ${ op.tagName }.` );
			}
			const edits = [ { start: node.startTag.nameStart, end: node.startTag.nameEnd, text: op.tagName } ];
			if ( node.endTag ) {
				const nameStart = node.endTag.start + 2;
				const written = /^[^\s/>]*/.exec( html.source.slice( nameStart ) )[ 0 ];
				edits.push( { start: nameStart, end: nameStart + written.length, text: op.tagName } );
			}
			return editPart( doc, 'html', edits );
		}
		case 'insertBlock':
			return checked( doc, editPart( doc, 'html', insertEdits( html, op.parent ?? null, op.index ?? Infinity, newTextPieces( op.text ) ) ), [], op.text );
		case 'moveBlock': {
			const node = getNode( html, op.id );
			requireStructural( node );
			const parent = op.parent ?? null;
			if ( null !== parent && contains( html, op.id, parent ) ) {
				fail( 'A block cannot move into itself.' );
			}
			// Blocks sharing a line with text between them change places around the text.
			const around = reorderAroundText( html, op.id, parent, op.index ?? Infinity );
			if ( around ) {
				return around.length ? checked( doc, editPart( doc, 'html', around ), [], '' ) : doc;
			}
			const removal = removalRange( html, node );
			const insertion = insertEdits( html, parent, op.index ?? Infinity, blockPieces( html, node, false ), op.id );
			const at = insertion[ 0 ].start;
			if ( at > removal.start && at < removal.end ) {
				// Moving next to itself: the insertion point is inside the removed line. Nothing moves.
				return doc;
			}
			return checked( doc, editPart( doc, 'html', [ { start: removal.start, end: removal.end, text: '' }, ...insertion ] ), [], '' );
		}
		case 'duplicateBlock': {
			const node = getNode( html, op.id );
			requireStructural( node );
			const parent = node.parent;
			const siblings = blockChildren( html, parent );
			const index = siblings.indexOf( op.id ) + 1;
			return checked( doc, editPart( doc, 'html', insertEdits( html, parent, index, blockPieces( html, node, true ) ) ), [], html.source.slice( node.start, node.end ) );
		}
		case 'removeBlock': {
			const node = getNode( html, op.id );
			requireStructural( node );
			const range = removalRange( html, node );
			return checked( doc, editPart( doc, 'html', [ { start: range.start, end: range.end, text: '' } ] ), [ node ], '' );
		}
		case 'unwrapBlock': {
			// The container goes, the blocks inside it stay where it was.
			const node = getNode( html, op.id );
			requireStructural( node );
			if ( ! canHoldChildren( node ) ) {
				fail( `Node ${ op.id } holds no blocks.` );
			}
			const text = unwrappedText( html, node );
			if ( '' === text ) {
				const range = removalRange( html, node );
				return checked( doc, editPart( doc, 'html', [ { start: range.start, end: range.end, text: '' } ] ), [ node ], '' );
			}
			return checked( doc, editPart( doc, 'html', [ { start: node.start, end: node.end, text } ] ), [ node ], text );
		}
		case 'wrapBlock': {
			// A container around one block (a layout container unless another one is given).
			const node = getNode( html, op.id );
			requireStructural( node );
			const open = op.open || '<div class="wprm-layout-container">';
			const close = op.close || '</div>';
			const src = html.source;
			const inner = src.slice( node.start, node.end );
			let text = open + inner + close;
			if ( isOwnLine( src, node.start, node.end ) ) {
				// Its own lines, one step deeper. Later lines of the block are kept as they are (they
				// can be inside a pre element or an attribute value).
				const indent = lineIndent( src, node.start );
				const eol = lineEnding( src );
				text = open + eol + indent + indentUnit( src ) + inner + eol + indent + close;
			}
			return checked( doc, editPart( doc, 'html', [ { start: node.start, end: node.end, text } ] ), [ node ], text );
		}
		case 'replaceBlock': {
			const node = getNode( html, op.id );
			requireStructural( node );
			return checked( doc, editPart( doc, 'html', [ { start: node.start, end: node.end, text: op.text } ] ), [ node ], op.text );
		}
		case 'setHtml':
			return setPartSource( doc, 'html', op.text );

		case 'setDeclaration': {
			const node = getNode( css, op.id, [ 'declaration' ] );
			assertSafeCssValue( op.value );
			return editPart( doc, 'css', [ { ...declarationValueRange( css, node ), text: String( op.value ) } ] );
		}
		case 'setProperty': {
			assertSafeCssValue( op.value );
			const declarations = propertyDeclarations( css, op.property );
			if ( ! declarations.length ) {
				fail( `No template property ${ op.property }.` );
			}
			return editPart( doc, 'css', declarations.map( ( node ) => ( { ...declarationValueRange( css, node ), text: String( op.value ) } ) ) );
		}
		case 'setPropertyField': {
			const declarations = propertyDeclarations( css, op.property );
			if ( ! declarations.length ) {
				fail( `No template property ${ op.property }.` );
			}
			const edits = declarations.flatMap( ( node ) => propertyFieldEdits( css, css.nodes[ node.propertyComment ], op.key, op.value ?? null ) );
			return editPart( doc, 'css', edits );
		}
		case 'insertDeclaration': {
			const rule = getNode( css, op.rule, [ 'rule', 'atrule' ] );
			if ( rule.statement || undefined === rule.blockStart ) {
				inCode( 'no-block', op.rule );
			}
			assertSafeCssValue( op.value );
			if ( ! /^-{0,2}[a-zA-Z][\w-]*$/.test( op.property ) ) {
				fail( `Invalid CSS property ${ op.property }.` );
			}
			const comment = op.comment ? ` /* ${ op.comment } */` : '';
			const declarationText = `${ op.property }: ${ op.value };${ comment }`;
			const children = ( rule.children || [] ).map( ( id ) => css.nodes[ id ] ).filter( ( node ) => 'space' !== node.kind );
			const last = children[ children.length - 1 ];
			const src = css.source;
			const eol = lineEnding( src );
			if ( last && isOwnLine( src, last.start, last.end ) ) {
				const at = 'declaration' === last.kind && last.propertyComment ? css.nodes[ last.propertyComment ].end : last.end;
				const suffix = 'declaration' === last.kind && ! last.hasSemicolon ? ';' : '';
				return editPart( doc, 'css', [ { start: at, end: at, text: suffix + eol + lineIndent( src, last.start ) + declarationText } ] );
			}
			if ( last ) {
				const suffix = 'declaration' === last.kind && ! last.hasSemicolon ? ';' : '';
				return editPart( doc, 'css', [ { start: last.end, end: last.end, text: suffix + ' ' + declarationText } ] );
			}
			const inner = src.slice( rule.blockStart + 1, rule.blockEnd );
			if ( inner.includes( '\n' ) ) {
				const indent = lineIndent( src, rule.start ) + indentUnit( src );
				return editPart( doc, 'css', [ { start: rule.blockStart + 1, end: rule.blockEnd, text: eol + indent + declarationText + eol + lineIndent( src, rule.start ) } ] );
			}
			return editPart( doc, 'css', [ { start: rule.blockStart + 1, end: rule.blockEnd, text: ' ' + declarationText + ' ' } ] );
		}
		case 'removeDeclaration': {
			const node = getNode( css, op.id, [ 'declaration' ] );
			const end = node.propertyComment ? css.nodes[ node.propertyComment ].end : node.end;
			const src = css.source;
			if ( isOwnLine( src, node.start, end ) ) {
				const start = lineStart( src, node.start );
				const stop = lineEnd( src, end );
				return editPart( doc, 'css', [ { start, end: Math.min( stop + 1, src.length ), text: '' } ] );
			}
			let stop = end;
			while ( stop < src.length && /[ \t]/.test( src[ stop ] ) ) {
				stop++;
			}
			return editPart( doc, 'css', [ { start: node.start, end: stop, text: '' } ] );
		}
		case 'appendCss': {
			const src = css.source;
			const eol = lineEnding( src );
			const separator = src.length ? ( src.endsWith( '\n' ) ? '' : eol ) : '';
			return editPart( doc, 'css', [ { start: src.length, end: src.length, text: separator + op.text } ] );
		}
		case 'setCss':
			return setPartSource( doc, 'css', op.text );
		default:
			return fail( `Unknown operation ${ op.type }.` );
	}
}

/**
 * Apply one operation, or say that it has to be done in the code editor.
 *
 * @param {object} doc Document.
 * @param {object} op Operation.
 * @return {object} { doc, ok: true } or { doc (unchanged), ok: false, editInCode: true, reason, id }.
 *                  Other errors (an invalid operation) are thrown.
 */
export function tryOperation( doc, op ) {
	try {
		return { doc: applyOperation( doc, op ), ok: true };
	} catch ( error ) {
		if ( error && error.editInCode ) {
			return { doc, ok: false, editInCode: true, reason: error.reason, id: error.id || op.id || null };
		}
		throw error;
	}
}

/**
 * Apply a list of operations in order.
 *
 * @param {object} doc Document.
 * @param {Array} ops Operations.
 * @return {object} New document.
 */
export function applyOperations( doc, ops ) {
	return ops.reduce( applyOperation, doc );
}

/**
 * Blocks that exist in after but not in before (what an insert or duplicate made), outermost
 * only: their children are new as well but are not listed.
 *
 * @param {object} before Document before.
 * @param {object} after Document after.
 * @return {Array} New block ids.
 */
export function newBlockIds( before, after ) {
	const part = after.html;
	return part.order.filter( ( id ) => {
		const node = part.nodes[ id ];
		if ( before.html.nodes[ id ] || ! isBlock( part, node ) ) {
			return false;
		}
		return null === node.parent || !! before.html.nodes[ node.parent ];
	} );
}
