/**
 * A line diff for showing a code change in a narrow panel: only the changed lines, with a line
 * of context around them. Replaces the old editor's side-by-side ai-comparison/diff.js.
 */

const lines = ( text ) => String( text || '' ).replace( /\r\n?/g, '\n' ).split( '\n' );

/**
 * Every line of both texts in order, marked as kept (' '), removed ('-') or added ('+').
 *
 * @param {string} before Text before.
 * @param {string} after Text after.
 * @return {Array} [ { type, line } ].
 */
export function lineDiff( before, after ) {
	const a = lines( before );
	const b = lines( after );

	// Same start and end are kept as they are; only the middle is compared line by line.
	let start = 0;
	while ( start < a.length && start < b.length && a[ start ] === b[ start ] ) {
		start++;
	}
	let endA = a.length;
	let endB = b.length;
	while ( endA > start && endB > start && a[ endA - 1 ] === b[ endB - 1 ] ) {
		endA--;
		endB--;
	}
	const midA = a.slice( start, endA );
	const midB = b.slice( start, endB );
	const middle = [];

	if ( midA.length * midB.length > 250000 ) {
		// Too large to compare line by line: all of the middle changed.
		midA.forEach( ( line ) => middle.push( { type: '-', line } ) );
		midB.forEach( ( line ) => middle.push( { type: '+', line } ) );
	} else {
		// Longest common subsequence, walked from the start.
		const table = Array.from( { length: midA.length + 1 }, () => new Array( midB.length + 1 ).fill( 0 ) );
		for ( let i = midA.length - 1; i >= 0; i-- ) {
			for ( let j = midB.length - 1; j >= 0; j-- ) {
				table[ i ][ j ] = midA[ i ] === midB[ j ] ? table[ i + 1 ][ j + 1 ] + 1 : Math.max( table[ i + 1 ][ j ], table[ i ][ j + 1 ] );
			}
		}
		let i = 0;
		let j = 0;
		while ( i < midA.length && j < midB.length ) {
			if ( midA[ i ] === midB[ j ] ) {
				middle.push( { type: ' ', line: midA[ i ] } );
				i++;
				j++;
			} else if ( table[ i + 1 ][ j ] >= table[ i ][ j + 1 ] ) {
				middle.push( { type: '-', line: midA[ i ] } );
				i++;
			} else {
				middle.push( { type: '+', line: midB[ j ] } );
				j++;
			}
		}
		for ( ; i < midA.length; i++ ) {
			middle.push( { type: '-', line: midA[ i ] } );
		}
		for ( ; j < midB.length; j++ ) {
			middle.push( { type: '+', line: midB[ j ] } );
		}
	}

	return [
		...a.slice( 0, start ).map( ( line ) => ( { type: ' ', line } ) ),
		...middle,
		...a.slice( endA ).map( ( line ) => ( { type: ' ', line } ) ),
	];
}

/**
 * The changed parts of a diff, each with some kept lines around it.
 *
 * @param {Array} diff From lineDiff.
 * @param {number} context Kept lines to show around a change.
 * @return {Array} [ [ { type, line } ] ]: groups of lines.
 */
export function changedHunks( diff, context = 1 ) {
	const show = new Array( diff.length ).fill( false );
	diff.forEach( ( entry, index ) => {
		if ( ' ' !== entry.type ) {
			for ( let k = Math.max( 0, index - context ); k <= Math.min( diff.length - 1, index + context ); k++ ) {
				show[ k ] = true;
			}
		}
	} );
	const hunks = [];
	let current = null;
	diff.forEach( ( entry, index ) => {
		if ( show[ index ] ) {
			if ( ! current ) {
				current = [];
				hunks.push( current );
			}
			current.push( entry );
		} else {
			current = null;
		}
	} );
	return hunks;
}
