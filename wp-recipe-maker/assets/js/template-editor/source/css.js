/**
 * Source-preserving parser for template CSS.
 *
 * Node kinds:
 * - rule: selector { ... }, possibly nested inside another rule (CSS nesting)
 * - atrule: @media/@supports/@container/... { ... } or a statement such as @import ...;
 * - declaration: property: value; with the offsets of the value and of !important
 * - comment: /* ... *\/. A comment that starts with "wprm_" right after a declaration's
 *   semicolon is a property comment: it names the declaration as a template property that the
 *   editor offers (/* wprm_accent_color type=color *\/). That binding is what PHP reads too
 *   (WPRM_Template_Css_Properties), so the two must agree; tests/fixtures/template-source keeps
 *   them honest.
 * - raw: text that is none of the above (a stray "}", an unterminated comment).
 */

/**
 * Comments and strings of a piece of CSS text, read with the CSS rules: a string ends at its quote
 * or at a line end and a backslash escapes the next character; a comment runs to "*\/".
 *
 * @param {string} text CSS text.
 * @return {object} { comments: [{ start, end }], unterminated: 'string', 'comment' or null }.
 */
export function scanCss( text ) {
	const comments = [];
	let unterminated = null;
	let pos = 0;
	while ( pos < text.length ) {
		const ch = text[ pos ];
		if ( '\\' === ch ) {
			pos += 2;
		} else if ( '"' === ch || "'" === ch ) {
			let at = pos + 1;
			while ( at < text.length && text[ at ] !== ch && '\n' !== text[ at ] ) {
				at += '\\' === text[ at ] ? 2 : 1;
			}
			if ( at >= text.length || '\n' === text[ at ] ) {
				unterminated = 'string';
			}
			pos = at + 1;
		} else if ( '/' === ch && '*' === text[ pos + 1 ] ) {
			const close = text.indexOf( '*/', pos + 2 );
			if ( -1 === close ) {
				unterminated = 'comment';
				comments.push( { start: pos, end: text.length } );
				break;
			}
			comments.push( { start: pos, end: close + 2 } );
			pos = close + 2;
		} else {
			pos++;
		}
	}
	return { comments, unterminated };
}

/**
 * The part of a declaration value an edit may replace: without whitespace and comments around it.
 * A comment inside the value (between two of its parts) cannot be kept by a replacement, so
 * `interiorComment` tells the writer to leave the value to the code editor.
 *
 * @param {string} text Value text as written.
 * @return {object} { start, end, interiorComment } relative to text.
 */
export function valueBounds( text ) {
	const { comments } = scanCss( text );
	let start = 0;
	let end = text.length;
	let moved = true;
	while ( moved && start < end ) {
		moved = false;
		if ( /\s/.test( text[ start ] ) ) {
			start++;
			moved = true;
		} else {
			const comment = comments.find( ( candidate ) => candidate.start === start );
			if ( comment ) {
				start = comment.end;
				moved = true;
			}
		}
	}
	moved = true;
	while ( moved && end > start ) {
		moved = false;
		if ( /\s/.test( text[ end - 1 ] ) ) {
			end--;
			moved = true;
		} else {
			const comment = comments.find( ( candidate ) => candidate.end === end );
			if ( comment ) {
				end = comment.start;
				moved = true;
			}
		}
	}
	const interiorComment = comments.some( ( comment ) => comment.start >= start && comment.end <= end );
	return { start, end, interiorComment };
}

/**
 * Skip a string starting at i.
 *
 * @param {string} src Source.
 * @param {number} i Offset of the quote.
 * @return {number} Offset after the closing quote (or the end).
 */
function skipString( src, i ) {
	const quote = src[ i ];
	let pos = i + 1;
	while ( pos < src.length ) {
		if ( '\\' === src[ pos ] ) {
			pos += 2;
			continue;
		}
		if ( src[ pos ] === quote || '\n' === src[ pos ] ) {
			return pos + 1;
		}
		pos++;
	}
	return src.length;
}

/**
 * Skip a comment starting at i.
 *
 * @param {string} src Source.
 * @param {number} i Offset of "/*".
 * @return {number} Offset after "*\/", or the end of the source.
 */
function skipComment( src, i ) {
	const close = src.indexOf( '*/', i + 2 );
	return -1 === close ? src.length : close + 2;
}

/**
 * Find the end of a prelude or declaration: the first ";", "{" or "}" outside strings, comments,
 * parentheses and brackets.
 *
 * @param {string} src Source.
 * @param {number} i Start.
 * @param {number} limit End of the enclosing block.
 * @return {object} { pos, char } where char is ";", "{", "}" or "" at the limit.
 */
function scanPrelude( src, i, limit ) {
	let pos = i;
	let depth = 0;
	while ( pos < limit ) {
		const ch = src[ pos ];
		if ( '"' === ch || "'" === ch ) {
			pos = skipString( src, pos );
			continue;
		}
		if ( '/' === ch && '*' === src[ pos + 1 ] ) {
			pos = skipComment( src, pos );
			continue;
		}
		if ( '(' === ch || '[' === ch ) {
			depth++;
		} else if ( ( ')' === ch || ']' === ch ) && depth ) {
			depth--;
		} else if ( ! depth && ( ';' === ch || '{' === ch || '}' === ch ) ) {
			return { pos, char: ch };
		}
		pos++;
	}
	return { pos: Math.min( pos, limit ), char: '' };
}

/**
 * Find the "}" that closes the block opened at i.
 *
 * @param {string} src Source.
 * @param {number} i Offset of "{".
 * @param {number} limit End of the enclosing block.
 * @return {number} Offset of the closing "}", or -1.
 */
function findBlockEnd( src, i, limit ) {
	let depth = 0;
	let pos = i;
	while ( pos < limit ) {
		const ch = src[ pos ];
		if ( '"' === ch || "'" === ch ) {
			pos = skipString( src, pos );
			continue;
		}
		if ( '/' === ch && '*' === src[ pos + 1 ] ) {
			pos = skipComment( src, pos );
			continue;
		}
		if ( '{' === ch ) {
			depth++;
		} else if ( '}' === ch ) {
			depth--;
			if ( 0 === depth ) {
				return pos;
			}
		}
		pos++;
	}
	return -1;
}

/**
 * Parse a property comment: "wprm_<id> key=value key=value".
 *
 * @param {string} src Source.
 * @param {number} start Comment start ("/*").
 * @param {number} end Comment end (after "*\/").
 * @return {object|null} { id, fields: [{ key, value, start, end, valueStart, valueEnd }], textEnd }.
 */
export function parsePropertyComment( src, start, end ) {
	const innerStart = start + 2;
	const innerEnd = src.endsWith( '*/', end ) ? end - 2 : end;
	const inner = src.slice( innerStart, innerEnd );
	const leading = /^\s*/.exec( inner )[ 0 ].length;
	if ( ! inner.startsWith( 'wprm_', leading ) ) {
		return null;
	}
	const tokens = [];
	const expression = /\S+/g;
	let match;
	while ( null !== ( match = expression.exec( inner ) ) ) {
		tokens.push( { text: match[ 0 ], start: innerStart + match.index, end: innerStart + match.index + match[ 0 ].length } );
	}
	const id = tokens[ 0 ].text.slice( 5 );
	if ( ! id ) {
		return null;
	}
	const fields = [];
	for ( const token of tokens.slice( 1 ) ) {
		const pieces = token.text.split( '=' );
		if ( 2 !== pieces.length ) {
			continue;
		}
		fields.push( {
			key: pieces[ 0 ],
			value: pieces[ 1 ],
			start: token.start,
			end: token.end,
			valueStart: token.start + pieces[ 0 ].length + 1,
			valueEnd: token.end,
		} );
	}
	return {
		id,
		idStart: tokens[ 0 ].start,
		idEnd: tokens[ 0 ].end,
		fields,
		lastTokenEnd: tokens[ tokens.length - 1 ].end,
	};
}

/**
 * Parse the items of a block: declarations, nested rules, at-rules and comments.
 *
 * @param {string} src Source.
 * @param {number} from Start offset.
 * @param {number} to End offset.
 * @param {boolean} topLevel Whether this is the stylesheet itself.
 * @param {Array} warnings Collects problems found.
 * @return {Array} Nodes.
 */
function parseItems( src, from, to, topLevel, warnings ) {
	const nodes = [];
	let pos = from;
	let textStart = -1;

	const pushWhitespace = ( end ) => {
		if ( -1 !== textStart && end > textStart ) {
			nodes.push( { kind: 'space', start: textStart, end } );
		}
		textStart = -1;
	};

	while ( pos < to ) {
		const ch = src[ pos ];
		if ( /\s/.test( ch ) ) {
			if ( -1 === textStart ) {
				textStart = pos;
			}
			pos++;
			continue;
		}
		pushWhitespace( pos );

		if ( '/' === ch && '*' === src[ pos + 1 ] ) {
			const end = Math.min( skipComment( src, pos ), to );
			const node = { kind: 'comment', start: pos, end };
			if ( ! src.endsWith( '*/', end ) ) {
				node.kind = 'raw';
				node.reason = 'unterminated-comment';
				warnings.push( { type: 'unterminated-comment', start: pos, end } );
			}
			nodes.push( node );
			pos = end;
			continue;
		}

		if ( '}' === ch ) {
			warnings.push( { type: 'stray-brace', start: pos, end: pos + 1 } );
			nodes.push( { kind: 'raw', start: pos, end: pos + 1, reason: 'stray-brace' } );
			pos++;
			continue;
		}

		const prelude = scanPrelude( src, pos, to );
		const preludeText = src.slice( pos, prelude.pos );
		const preludeTrimmedEnd = pos + preludeText.trimEnd().length;

		if ( '{' === prelude.char ) {
			const close = findBlockEnd( src, prelude.pos, to );
			if ( -1 === close ) {
				warnings.push( { type: 'unterminated-block', start: pos, end: to } );
				nodes.push( { kind: 'raw', start: pos, end: to, reason: 'unterminated-block' } );
				pos = to;
				continue;
			}
			const isAt = '@' === ch;
			const node = {
				kind: isAt ? 'atrule' : 'rule',
				start: pos,
				end: close + 1,
				preludeStart: pos,
				preludeEnd: preludeTrimmedEnd,
				blockStart: prelude.pos,
				blockEnd: close,
				children: parseItems( src, prelude.pos + 1, close, false, warnings ),
			};
			if ( isAt ) {
				const name = /^@([\w-]+)/.exec( preludeText );
				node.name = name ? name[ 1 ].toLowerCase() : '';
			} else {
				node.selector = src.slice( pos, preludeTrimmedEnd );
			}
			nodes.push( node );
			pos = close + 1;
			continue;
		}

		// Statement: declaration or at-rule statement, ended by ";", "}" or the block end.
		const hasSemicolon = ';' === prelude.char;
		const end = hasSemicolon ? prelude.pos + 1 : preludeTrimmedEnd;
		if ( '@' === ch ) {
			const name = /^@([\w-]+)/.exec( preludeText );
			nodes.push( { kind: 'atrule', name: name ? name[ 1 ].toLowerCase() : '', start: pos, end, preludeStart: pos, preludeEnd: preludeTrimmedEnd, statement: true } );
		} else {
			const declaration = parseDeclaration( src, pos, preludeTrimmedEnd, end, hasSemicolon );
			if ( declaration ) {
				nodes.push( declaration );
			} else {
				warnings.push( { type: topLevel ? 'stray-text' : 'invalid-declaration', start: pos, end } );
				nodes.push( { kind: 'raw', start: pos, end, reason: 'invalid-declaration' } );
			}
		}
		pos = end;
	}
	pushWhitespace( to );
	bindPropertyComments( src, nodes );
	return nodes;
}

/**
 * Parse one declaration.
 *
 * @param {string} src Source.
 * @param {number} start Start.
 * @param {number} textEnd End of the declaration text without the semicolon.
 * @param {number} end End including the semicolon.
 * @param {boolean} hasSemicolon Whether it ends with a semicolon.
 * @return {object|null} Declaration node.
 */
function parseDeclaration( src, start, textEnd, end, hasSemicolon ) {
	const text = src.slice( start, textEnd );
	const colon = indexOutsideComments( text, ':' );
	if ( -1 === colon ) {
		return null;
	}
	const property = text.slice( 0, colon ).trim();
	if ( ! property || /[\s{}]/.test( property ) ) {
		return null;
	}
	let valueStart = start + colon + 1;
	while ( valueStart < textEnd && /\s/.test( src[ valueStart ] ) ) {
		valueStart++;
	}
	let valueEnd = textEnd;
	let important = null;
	const importantMatch = /!\s*important\s*$/i.exec( src.slice( valueStart, textEnd ) );
	if ( importantMatch ) {
		important = { start: valueStart + importantMatch.index, end: textEnd };
		valueEnd = valueStart + importantMatch.index;
		while ( valueEnd > valueStart && /\s/.test( src[ valueEnd - 1 ] ) ) {
			valueEnd--;
		}
	}
	return {
		kind: 'declaration',
		property: property.toLowerCase(),
		writtenProperty: property,
		start,
		end,
		propertyStart: start,
		propertyEnd: start + text.indexOf( property ) + property.length,
		value: src.slice( valueStart, valueEnd ),
		valueStart,
		valueEnd,
		important,
		hasSemicolon,
		propertyComment: null,
	};
}

/**
 * Index of a character outside of comments.
 *
 * @param {string} text Text.
 * @param {string} char Character.
 * @return {number} Index or -1.
 */
function indexOutsideComments( text, char ) {
	for ( let i = 0; i < text.length; i++ ) {
		if ( '/' === text[ i ] && '*' === text[ i + 1 ] ) {
			const close = text.indexOf( '*/', i + 2 );
			if ( -1 === close ) {
				return -1;
			}
			i = close + 1;
			continue;
		}
		if ( text[ i ] === char ) {
			return i;
		}
	}
	return -1;
}

/**
 * A comment that starts with "wprm_" and follows a declaration's semicolon with only whitespace
 * between them names that declaration as a template property (same rule as the PHP reader).
 *
 * @param {string} src Source.
 * @param {Array} nodes Nodes of one block.
 */
function bindPropertyComments( src, nodes ) {
	for ( let n = 0; n < nodes.length; n++ ) {
		const node = nodes[ n ];
		if ( 'declaration' !== node.kind || ! node.hasSemicolon ) {
			continue;
		}
		let next = n + 1;
		if ( nodes[ next ] && 'space' === nodes[ next ].kind ) {
			next++;
		}
		const comment = nodes[ next ];
		if ( ! comment || 'comment' !== comment.kind ) {
			continue;
		}
		const parsed = parsePropertyComment( src, comment.start, comment.end );
		if ( ! parsed ) {
			continue;
		}
		comment.property = parsed;
		node.propertyComment = comment;
	}
}

/**
 * Parse template CSS.
 *
 * @param {string} src Source.
 * @return {object} { source, roots, warnings } with plain nested nodes (no ids yet).
 */
export function parseCssTree( src ) {
	const warnings = [];
	const roots = parseItems( src, 0, src.length, true, warnings );
	return { source: src, roots, warnings };
}
