/**
 * Which text of "Paste your recipe" goes to which field, to tint it in the text (PasteRecipeDialog.js
 * draws the tints behind the textarea): the lines recognition used (recognize.js) and what was
 * chosen by hand, which stays with its text while the text around and inside it changes.
 * Without React, so it can be tested with node (tests/checks/modal-paste-recipe.test.cjs).
 */
import { getTrimmedRange } from './selection';

// A space that is on the line of the text next to it.
const isLineSpace = ( character ) => ' ' === character || '\t' === character || ' ' === character;

/**
 * A range without the white space around it, except the spaces at its ends that are on the
 * line of its text: after "cake " the next word that is typed still belongs to it.
 *
 * @param {string} text  The text.
 * @param {number} start Start of the range.
 * @param {number} end   End of the range.
 * @return {Object|null} `{ start, end }`, or null when the range has no text.
 */
export const keepRange = ( text, start, end ) => {
    const trimmed = getTrimmedRange( text, start, end );
    if ( ! trimmed ) {
        return null;
    }

    let from = trimmed.start;
    let to = trimmed.end;
    while ( from > start && isLineSpace( text[ from - 1 ] ) ) {
        from--;
    }
    while ( to < end && isLineSpace( text[ to ] ) ) {
        to++;
    }

    return { start: from, end: to };
};

// How much two texts start and end with alike, each counted on its own.
const getCommon = ( oldText, newText ) => {
    const shortest = Math.min( oldText.length, newText.length );
    let prefix = 0;
    while ( prefix < shortest && oldText[ prefix ] === newText[ prefix ] ) {
        prefix++;
    }
    let suffix = 0;
    while ( suffix < shortest && oldText[ oldText.length - 1 - suffix ] === newText[ newText.length - 1 - suffix ] ) {
        suffix++;
    }

    return { shortest, prefix, suffix };
};

/**
 * The one edit between two texts: what differs once what they start and end with alike is
 * taken off. In text that repeats, like two lines that read the same, adding or removing one
 * of them can be read as several edits; where the caret is after the edit says which it was.
 *
 * @param {string} oldText Text before the edit.
 * @param {string} newText Text after it.
 * @param {Object} hint
 * @param {number} hint.caret End of the selection in the new text, right after the edit.
 * @return {Object} `{ start, oldEnd, newEnd }`: the old text from `start` to `oldEnd` became
 *                  the new text from `start` to `newEnd`.
 */
export const getEdit = ( oldText, newText, { caret = null } = {} ) => {
    const { shortest, ...common } = getCommon( oldText, newText );
    let { prefix, suffix } = common;

    if ( prefix + suffix > shortest ) {
        // Text was only added or only removed, anywhere from `shortest - suffix` to `prefix`.
        // The caret ends up after what was typed, and where text was removed.
        const hinted = Number.isInteger( caret ) ? shortest - ( newText.length - caret ) : prefix;

        prefix = Math.max( shortest - suffix, Math.min( prefix, hinted ) );
        suffix = shortest - prefix;
    } else {
        suffix = Math.min( suffix, shortest - prefix );
    }

    return { start: prefix, oldEnd: oldText.length - suffix, newEnd: newText.length - suffix };
};

/**
 * Whether an edit typed or pasted over all of a range, or removed all of it: the range was
 * inside what was selected right before the edit. Only when the texts agree with that.
 *
 * @param {Object} range   `{ start, end }` in the old text.
 * @param {string} oldText Text before the edit.
 * @param {string} newText Text after it.
 * @param {Object} hint    `{ caret, selection }`, see shiftRange().
 * @return {boolean}
 */
const wasSelected = ( range, oldText, newText, { caret = null, selection = null } = {} ) => {
    if ( ! selection || selection.start >= selection.end || ! Number.isInteger( caret ) ) {
        return false;
    }

    const { prefix, suffix } = getCommon( oldText, newText );
    const after = oldText.length - selection.end;

    return selection.start <= prefix && after <= suffix && selection.start <= caret && newText.length - after === caret
        && selection.start <= range.start && range.end <= selection.end;
};

/**
 * A range of the old text in the new text, after one edit.
 *
 * Text typed inside the range, at its start or right after its end belongs to it, unless a
 * line break is between them: a new line under the range is not part of it. Text that takes
 * the place of a part of the range is not part of it either, and a range that is replaced or
 * removed as a whole is gone.
 *
 * Replaced as a whole is more than the texts can say: "1 pear" pasted over "1 cup sugar"
 * reads as an edit inside it, as both end in "r". The field knows what was selected: a range
 * inside that selection whose text is not the same after is gone. One whose text is the same,
 * like when a text is pasted over itself with a line more, stays.
 *
 * @param {Object} range   `{ start, end }` in the old text.
 * @param {string} oldText Text before the edit.
 * @param {string} newText Text after it.
 * @param {Object} hint    What the field knows about the edit.
 * @param {number} hint.caret     End of the selection in the new text, right after the edit.
 * @param {Object} hint.selection `{ start, end }` in the old text, right before the edit. Not
 *                                for undo and redo, which change text elsewhere.
 * @return {Object} `{ range, touched }`: the range in the new text or null, and whether its
 *                  text changed.
 */
export const shiftRange = ( range, oldText, newText, hint = {} ) => {
    if ( oldText === newText ) {
        return { range, touched: false };
    }

    const { start: from, oldEnd, newEnd } = getEdit( oldText, newText, hint );
    const moved = newEnd - oldEnd;
    const shifted = { range: { start: range.start + moved, end: range.end + moved }, touched: false };
    const same = { range, touched: false };
    const gone = { range: null, touched: true };
    let start = range.start;
    let end = range.end + moved;

    if ( oldEnd === from ) {
        // Text was added, nothing removed.
        const added = newText.substring( from, newEnd );

        if ( from < range.start || ( from === range.start && /[\r\n]$/.test( added ) ) ) {
            return shifted;
        }
        if ( from > range.end || ( from === range.end && /^[\r\n]/.test( added ) ) ) {
            return same;
        }
    } else {
        if ( oldEnd <= range.start ) {
            return shifted;
        }
        if ( from >= range.end ) {
            return same;
        }
        if ( from <= range.start && range.end <= oldEnd ) {
            return gone;
        }
        if ( from < range.start ) {
            // The start was replaced: what took its place is not part of the range.
            start = newEnd;
        }
        if ( oldEnd > range.end ) {
            // An end that was replaced stops where the edit starts.
            end = from;
        }
    }

    const kept = start < end ? keepRange( newText, start, end ) : null;

    if ( ! kept || wasSelected( range, oldText, newText, hint ) ) {
        return gone;
    }

    return { range: kept, touched: oldText.substring( range.start, range.end ) !== newText.substring( kept.start, kept.end ) };
};

/**
 * A text cut into pieces by field, for one tint per piece. Marks may overlap: a later mark in
 * the list goes over an earlier one.
 *
 * @param {string} text  The text.
 * @param {Array}  marks `{ field, start, end }`.
 * @return {Array} `{ text, field }` in the order of the text, `field` null where nothing is marked.
 */
export const getSegments = ( text, marks ) => {
    const length = text.length;
    const valid = marks
        .map( ( mark ) => ( { field: mark.field, start: Math.max( 0, mark.start ), end: Math.min( length, mark.end ) } ) )
        .filter( ( mark ) => mark.start < mark.end );
    const cuts = Array.from( new Set( [ 0, length, ...valid.map( ( mark ) => mark.start ), ...valid.map( ( mark ) => mark.end ) ] ) ).sort( ( a, b ) => a - b );
    const segments = [];

    for ( let index = 0; index < cuts.length - 1; index++ ) {
        const start = cuts[ index ];
        const end = cuts[ index + 1 ];
        let field = null;

        valid.forEach( ( mark ) => {
            if ( mark.start <= start && end <= mark.end ) {
                field = mark.field;
            }
        } );

        const last = segments[ segments.length - 1 ];
        if ( last && last.field === field ) {
            last.text += text.substring( start, end );
        } else {
            segments.push( { text: text.substring( start, end ), field } );
        }
    }

    return segments;
};
