/**
 * Text edits with a position map.
 *
 * An edit replaces the range [start, end) of the old source. Its new text is a list of pieces.
 * A piece copied from the old source says where from (`from`), so nodes inside moved text keep
 * their identity after the source is parsed again. Copies made by "duplicate" set `copy`, so the
 * copied nodes get new identities instead of stealing the original's.
 */

/**
 * Turn an edit into its list of pieces.
 *
 * @param {object} edit Edit with `text` or `pieces`.
 * @return {Array} Pieces.
 */
function piecesOf( edit ) {
	if ( edit.pieces ) {
		return edit.pieces.filter( ( piece ) => piece.text.length );
	}
	return edit.text ? [ { text: edit.text } ] : [];
}

/**
 * Sort edits and check that they do not overlap. Edits may touch.
 *
 * @param {Array} edits Edits.
 * @param {number} length Old source length.
 * @return {Array} Sorted edits.
 */
export function normalizeEdits( edits, length ) {
	const sorted = edits
		.map( ( edit, order ) => ( { ...edit, order } ) )
		.sort( ( a, b ) => a.start - b.start || a.end - b.end || a.order - b.order );

	let last = 0;
	for ( const edit of sorted ) {
		if ( edit.start < 0 || edit.end > length || edit.start > edit.end ) {
			throw new Error( `Edit range ${ edit.start }-${ edit.end } is outside the source.` );
		}
		if ( edit.start < last ) {
			throw new Error( `Edits overlap at ${ edit.start }.` );
		}
		last = edit.end;
	}
	return sorted;
}

/**
 * Apply edits to a source.
 *
 * @param {string} src Old source.
 * @param {Array} edits Edits in old offsets.
 * @return {object} { source, map } where map is a list of segments
 *                  { newStart, newEnd, oldStart|null }.
 */
export function applyEdits( src, edits ) {
	const sorted = normalizeEdits( edits, src.length );
	let out = '';
	let pos = 0;
	const map = [];

	const add = ( text, oldStart ) => {
		if ( ! text.length ) {
			return;
		}
		map.push( { newStart: out.length, newEnd: out.length + text.length, oldStart } );
		out += text;
	};

	for ( const edit of sorted ) {
		add( src.slice( pos, edit.start ), pos );
		for ( const piece of piecesOf( edit ) ) {
			const origin = undefined !== piece.from && ! piece.copy ? piece.from : null;
			add( piece.text, origin );
		}
		pos = edit.end;
	}
	add( src.slice( pos ), pos );

	return { source: out, map };
}

/**
 * Old offset of a new offset, or null when the character was inserted or copied.
 *
 * @param {Array} map Segments from applyEdits.
 * @param {number} position New offset.
 * @return {number|null} Old offset.
 */
export function mapToOld( map, position ) {
	let low = 0;
	let high = map.length - 1;
	while ( low <= high ) {
		const middle = ( low + high ) >> 1;
		const segment = map[ middle ];
		if ( position < segment.newStart ) {
			high = middle - 1;
		} else if ( position >= segment.newEnd ) {
			low = middle + 1;
		} else {
			return null === segment.oldStart ? null : segment.oldStart + ( position - segment.newStart );
		}
	}
	return null;
}
