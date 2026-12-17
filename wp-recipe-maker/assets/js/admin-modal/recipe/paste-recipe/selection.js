/**
 * Where the selected text of a textarea is on screen, to put the field buttons of Paste your
 * recipe next to it. A textarea doesn't say where its text is, so the text is laid out once more
 * in a hidden element with the same font, padding and width, and measured there.
 */

// What decides where a line breaks and how high it is.
export const TEXT_LAYOUT = [
    'direction',
    'fontFamily',
    'fontSize',
    'fontWeight',
    'fontStyle',
    'fontVariant',
    'fontStretch',
    'fontKerning',
    'fontFeatureSettings',
    'lineHeight',
    'letterSpacing',
    'wordSpacing',
    'textTransform',
    'textIndent',
    'textAlign',
    'tabSize',
    'paddingTop',
    'paddingRight',
    'paddingBottom',
    'paddingLeft',
];

/**
 * A selection without the white space around it, as a triple-click also takes the line break.
 *
 * @param {string} value Text of the field.
 * @param {number} start Start of the selection.
 * @param {number} end   End of the selection.
 * @return {Object|null} `{ start, end }`, or null when nothing but white space is selected.
 */
export const getTrimmedRange = ( value, start, end ) => {
    const selected = `${ value || '' }`.substring( start, end );
    const trimmed = selected.trim();

    if ( ! trimmed ) {
        return null;
    }

    const from = start + selected.indexOf( trimmed );

    return { start: from, end: from + trimmed.length };
};

/**
 * The first and the last line of a selection, in viewport coordinates. Lines scrolled out of
 * the textarea are outside of its box here too.
 *
 * @param {HTMLTextAreaElement} textarea Field.
 * @param {number}              start    Start of the selection.
 * @param {number}              end      End of the selection.
 * @return {Object|null} `{ first, last }`, each with left, right, top and bottom.
 */
export const getSelectionLines = ( textarea, start, end ) => {
    const doc = textarea.ownerDocument;
    const view = doc.defaultView;

    if ( ! view || ! doc.body ) {
        return null;
    }

    const style = view.getComputedStyle( textarea );
    const mirror = doc.createElement( 'div' );
    const mark = doc.createElement( 'span' );
    const value = textarea.value;

    TEXT_LAYOUT.forEach( ( property ) => {
        mirror.style[ property ] = style[ property ];
    } );
    Object.assign( mirror.style, {
        position: 'absolute',
        top: '0',
        left: '-9999px',
        visibility: 'hidden',
        boxSizing: 'border-box',
        // Without the scrollbar, which takes its width from the text.
        width: `${ textarea.clientWidth }px`,
        height: 'auto',
        margin: '0',
        border: '0',
        whiteSpace: 'pre-wrap',
        overflowWrap: 'break-word',
    } );
    mirror.setAttribute( 'aria-hidden', 'true' );

    mark.textContent = value.substring( start, end );
    mirror.appendChild( doc.createTextNode( value.substring( 0, start ) ) );
    mirror.appendChild( mark );
    // What follows decides where the last word of the selection wraps.
    mirror.appendChild( doc.createTextNode( value.substring( end ) ) );
    doc.body.appendChild( mirror );

    const origin = mirror.getBoundingClientRect();
    const lines = Array.from( mark.getClientRects() ).filter( ( line ) => 0 < line.height );
    const field = textarea.getBoundingClientRect();
    const x = field.left + textarea.clientLeft - textarea.scrollLeft - origin.left;
    const y = field.top + textarea.clientTop - textarea.scrollTop - origin.top;

    doc.body.removeChild( mirror );

    if ( ! lines.length ) {
        return null;
    }

    const place = ( line ) => ( {
        left: line.left + x,
        right: line.right + x,
        top: line.top + y,
        bottom: line.bottom + y,
    } );

    return { first: place( lines[ 0 ] ), last: place( lines[ lines.length - 1 ] ) };
};

const clamp = ( value, min, max ) => Math.max( min, Math.min( value, Math.max( min, max ) ) );

/**
 * Where a box of buttons goes for a selection: under its last line or above its first one,
 * whichever is where the pointer or the caret ended, and inside `bounds`.
 *
 * @param {Object}  options
 * @param {Object}  options.lines    From getSelectionLines.
 * @param {Object}  options.field    The textarea's box.
 * @param {Object}  options.bounds   The box the buttons have to stay in.
 * @param {Object}  options.size     Width and height of the buttons' box.
 * @param {Object}  options.point    Where the pointer was let go, `{ x, y }`, or null.
 * @param {boolean} options.backward Whether the selection was made towards its start.
 * @param {number}  options.gap      Space between the text and the box.
 * @return {Object} `{ left, top }` in viewport coordinates.
 */
export const getBoxPosition = ( { lines, field, bounds, size, point = null, backward = false, gap = 6 } ) => {
    const { first, last } = lines;
    const middle = ( line ) => ( line.top + line.bottom ) / 2;

    // The end the pointer is nearest to; a selection on one line counts as its end.
    const atStart = point
        ? Math.abs( point.y - middle( first ) ) < Math.abs( point.y - middle( last ) )
        : backward;
    const x = point ? point.x : ( atStart ? first.left : last.right );

    // A line scrolled out of the field counts as the field's edge.
    const above = ( line ) => clamp( line.top, field.top, field.bottom ) - gap - size.height;
    const below = ( line ) => clamp( line.bottom, field.top, field.bottom ) + gap;

    let top;
    if ( atStart ) {
        top = above( first );
        if ( top < bounds.top ) {
            top = below( first );
        }
    } else {
        top = below( last );
        if ( top + size.height > bounds.bottom ) {
            top = above( last );
        }
    }

    return {
        left: clamp( x - ( size.width / 2 ), field.left, field.right - size.width ),
        top: clamp( top, bounds.top, bounds.bottom - size.height ),
    };
};
