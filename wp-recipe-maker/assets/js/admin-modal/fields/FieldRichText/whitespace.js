// Some apps put a non-breaking space (U+00A0) between every word on the clipboard.
// Text like that can't wrap, so pasting it into a field causes horizontal overflow.
// Only text where NBSP is clearly the word separator gets changed; any intentional
// NBSP (number/unit pairs, French punctuation) is kept.
const NBSP = ' ';
const MIN_NBSP = 3;

// Treat as NBSP-dominated when there are enough NBSP and no ordinary spaces at all.
// Lines are trimmed so edge padding and whitespace between blocks don't count.
const isNbspDominated = ( text ) => {
    let nbsp = 0;

    for ( const line of text.split( '\n' ) ) {
        const trimmed = line.trim();

        if ( trimmed.includes( ' ' ) ) {
            return false;
        }

        nbsp += trimmed.split( NBSP ).length - 1;
    }

    return nbsp >= MIN_NBSP;
};

// Keep NBSP after a digit (5 g, 350 °F, 1 000) and around French punctuation.
const keepNbsp = ( before, after ) => /\d/.test( before ) || '«' === before || /[:;!?»%]/.test( after );

/**
 * Replace NBSP word separators with ordinary spaces in NBSP-dominated text.
 * Newlines separate blocks. The result always has the same length as the input.
 *
 * @param {string} text Text to normalize.
 * @return {string} Normalized text, or the original text when it isn't NBSP-dominated.
 */
export const normalizeNbspSeparators = ( text ) => {
    if ( ! text || ! text.includes( NBSP ) || ! isNbspDominated( text ) ) {
        return text;
    }

    let normalized = '';
    for ( let i = 0; i < text.length; i++ ) {
        const char = text[ i ];
        normalized += NBSP === char && ! keepNbsp( text[ i - 1 ] || '', text[ i + 1 ] || '' ) ? ' ' : char;
    }

    return normalized;
};

/**
 * Normalize NBSP word separators in a deserialized Slate fragment, in place.
 * The decision and exceptions use the text of the whole fragment, so text split
 * across marks (<strong>350</strong>&nbsp;°F) keeps its context.
 *
 * @param {Array} fragment Slate nodes to normalize.
 * @param {Function} isInline Returns true for inline elements.
 * @return {Array} The same fragment.
 */
export const normalizeNbspInFragment = ( fragment, isInline ) => {
    const leaves = [];
    let stream = '';

    const walk = ( nodes ) => {
        for ( const node of nodes ) {
            if ( 'string' === typeof node.text ) {
                leaves.push( { node, start: stream.length } );
                stream += node.text;
            } else if ( 'code' === node.type ) {
                // Leave HTML/shortcode content alone.
                stream += '￼';
            } else if ( Array.isArray( node.children ) ) {
                const isBlock = ! isInline( node );

                if ( isBlock ) { stream += '\n'; }
                walk( node.children );
                if ( isBlock ) { stream += '\n'; }
            }
        }
    };
    walk( fragment );

    const normalized = normalizeNbspSeparators( stream );

    if ( normalized !== stream ) {
        for ( const { node, start } of leaves ) {
            node.text = normalized.slice( start, start + node.text.length );
        }
    }

    return fragment;
};
