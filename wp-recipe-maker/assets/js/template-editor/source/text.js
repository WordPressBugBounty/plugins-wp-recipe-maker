/**
 * Text helpers shared by the template source parsers and writers.
 *
 * Everything here works on plain strings and offsets. No DOM, no React.
 */

/**
 * Offset of the first character of the line that holds pos.
 *
 * @param {string} src Source text.
 * @param {number} pos Offset.
 * @return {number} Line start offset.
 */
export function lineStart( src, pos ) {
	return src.lastIndexOf( '\n', pos - 1 ) + 1;
}

/**
 * Offset of the newline that ends the line holding pos, or the source length.
 *
 * @param {string} src Source text.
 * @param {number} pos Offset.
 * @return {number} Line end offset (the "\n" itself is not part of the line).
 */
export function lineEnd( src, pos ) {
	const index = src.indexOf( '\n', pos );
	return -1 === index ? src.length : index;
}

/**
 * Whether the range [start, end) is alone on its line(s): only spaces or tabs before it on its
 * first line and only spaces, tabs or a carriage return after it on its last line.
 *
 * @param {string} src Source text.
 * @param {number} start Range start.
 * @param {number} end Range end.
 * @return {boolean} Whether the range has its own line.
 */
export function isOwnLine( src, start, end ) {
	const before = src.slice( lineStart( src, start ), start );
	const after = src.slice( end, lineEnd( src, end ) );
	return /^[ \t]*$/.test( before ) && /^[ \t\r]*$/.test( after );
}

/**
 * Indentation (spaces and tabs) at the start of the line that holds pos.
 *
 * @param {string} src Source text.
 * @param {number} pos Offset.
 * @return {string} Leading whitespace of that line.
 */
export function lineIndent( src, pos ) {
	const start = lineStart( src, pos );
	return /^[ \t]*/.exec( src.slice( start, lineEnd( src, start ) ) )[ 0 ];
}

/**
 * Line ending used by the source: "\r\n" when the first line ending is one, "\n" otherwise.
 *
 * @param {string} src Source text.
 * @return {string} Line ending.
 */
export function lineEnding( src ) {
	const index = src.indexOf( '\n' );
	return 0 < index && '\r' === src[ index - 1 ] ? '\r\n' : '\n';
}

/**
 * One indentation step as used by the source: a tab, or the smallest positive number of
 * leading spaces found on any line. Defaults to four spaces.
 *
 * @param {string} src Source text.
 * @return {string} Indentation unit.
 */
export function indentUnit( src ) {
	let smallest = 0;
	const lines = src.split( '\n' );
	for ( const line of lines ) {
		if ( '\t' === line[ 0 ] ) {
			return '\t';
		}
		const match = /^( +)\S/.exec( line );
		if ( match && ( 0 === smallest || match[ 1 ].length < smallest ) ) {
			smallest = match[ 1 ].length;
		}
	}
	return ' '.repeat( smallest || 4 );
}

/**
 * Re-indent the second and following lines of a block of text: lines that start with fromIndent
 * get toIndent instead. Returns pieces so that callers can keep track of which characters were
 * copied from where (see edits.js).
 *
 * @param {string} text Text that starts at offset `from` in the old source.
 * @param {number} from Offset of text in the old source.
 * @param {string} fromIndent Indentation the block had.
 * @param {string} toIndent Indentation the block gets.
 * @param {boolean} copy Whether the copied characters are a copy (duplicate) rather than a move.
 * @return {Array} Pieces: { text, from?, copy? }.
 */
export function reindentPieces( text, from, fromIndent, toIndent, copy = false ) {
	const pieces = [];
	if ( fromIndent === toIndent ) {
		return [ { text, from, copy } ];
	}
	let offset = 0;
	while ( offset < text.length ) {
		const newline = text.indexOf( '\n', offset );
		const lineEndAt = -1 === newline ? text.length : newline + 1;
		if ( 0 < offset && text.startsWith( fromIndent, offset ) && fromIndent.length ) {
			pieces.push( { text: toIndent } );
			pieces.push( { text: text.slice( offset + fromIndent.length, lineEndAt ), from: from + offset + fromIndent.length, copy } );
		} else if ( 0 < offset && ! fromIndent.length && toIndent.length && lineEndAt > offset && '\n' !== text[ offset ] && '\r' !== text[ offset ] ) {
			pieces.push( { text: toIndent } );
			pieces.push( { text: text.slice( offset, lineEndAt ), from: from + offset, copy } );
		} else {
			pieces.push( { text: text.slice( offset, lineEndAt ), from: from + offset, copy } );
		}
		offset = lineEndAt;
	}
	return pieces;
}

/**
 * The smallest single replacement that turns before into after: common prefix and suffix kept.
 *
 * @param {string} before Old text.
 * @param {string} after New text.
 * @return {object|null} { start, end, text } in old offsets, or null when equal.
 */
export function minimalReplacement( before, after ) {
	if ( before === after ) {
		return null;
	}
	let prefix = 0;
	const max = Math.min( before.length, after.length );
	while ( prefix < max && before[ prefix ] === after[ prefix ] ) {
		prefix++;
	}
	let suffix = 0;
	while (
		suffix < max - prefix
		&& before[ before.length - 1 - suffix ] === after[ after.length - 1 - suffix ]
	) {
		suffix++;
	}
	return {
		start: prefix,
		end: before.length - suffix,
		text: after.slice( prefix, after.length - suffix ),
	};
}

/**
 * The changes from one text to another as several small replacements instead of one: lines are
 * compared first (longest common subsequence), and a run of changed lines is replaced line by
 * line when both sides have as many lines, so every line that did not change, and the start of
 * every line that did, keeps its place. Parsing the result with editPart() then keeps the ids of
 * the blocks on those lines: a block whose settings changed stays the same block, instead of
 * reading as removed and added again.
 *
 * @param {string} before Old text.
 * @param {string} after New text.
 * @return {Array} Non-overlapping replacements { start, end, text } in old offsets.
 */
export function diffReplacements( before, after ) {
	if ( before === after ) {
		return [];
	}
	const split = ( text ) => {
		const lines = [];
		let start = 0;
		while ( start < text.length ) {
			const end = text.indexOf( '\n', start );
			const stop = -1 === end ? text.length : end + 1;
			lines.push( { start, text: text.slice( start, stop ) } );
			start = stop;
		}
		return lines;
	};
	const a = split( before );
	const b = split( after );
	// Too large for a table of every line pair: one replacement, as before.
	if ( a.length * b.length > 4000000 ) {
		const one = minimalReplacement( before, after );
		return one ? [ one ] : [];
	}
	const table = Array.from( { length: a.length + 1 }, () => new Uint32Array( b.length + 1 ) );
	for ( let i = a.length - 1; i >= 0; i-- ) {
		for ( let j = b.length - 1; j >= 0; j-- ) {
			table[ i ][ j ] = a[ i ].text === b[ j ].text ? table[ i + 1 ][ j + 1 ] + 1 : Math.max( table[ i + 1 ][ j ], table[ i ][ j + 1 ] );
		}
	}
	const replacements = [];
	const offsetA = ( i ) => ( i < a.length ? a[ i ].start : before.length );
	const flush = ( fromA, toA, fromB, toB ) => {
		if ( fromA === toA && fromB === toB ) {
			return;
		}
		if ( toA - fromA === toB - fromB ) {
			for ( let k = 0; k < toA - fromA; k++ ) {
				const one = minimalReplacement( a[ fromA + k ].text, b[ fromB + k ].text );
				if ( one ) {
					replacements.push( { start: a[ fromA + k ].start + one.start, end: a[ fromA + k ].start + one.end, text: one.text } );
				}
			}
			return;
		}
		const oldText = before.slice( offsetA( fromA ), offsetA( toA ) );
		const newText = b.slice( fromB, toB ).map( ( line ) => line.text ).join( '' );
		const one = minimalReplacement( oldText, newText );
		if ( one ) {
			replacements.push( { start: offsetA( fromA ) + one.start, end: offsetA( fromA ) + one.end, text: one.text } );
		}
	};
	let i = 0;
	let j = 0;
	let hunkA = 0;
	let hunkB = 0;
	while ( i < a.length || j < b.length ) {
		if ( i < a.length && j < b.length && a[ i ].text === b[ j ].text ) {
			flush( hunkA, i, hunkB, j );
			i++;
			j++;
			hunkA = i;
			hunkB = j;
		} else if ( j >= b.length || ( i < a.length && table[ i + 1 ][ j ] >= table[ i ][ j + 1 ] ) ) {
			i++;
		} else {
			j++;
		}
	}
	flush( hunkA, i, hunkB, j );
	return replacements;
}
