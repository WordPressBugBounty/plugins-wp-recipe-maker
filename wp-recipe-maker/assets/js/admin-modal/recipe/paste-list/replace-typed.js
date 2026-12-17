/**
 * Replace a part of a text field's text the way typing does: the field's own undo takes it
 * back, and its change handler hears of it like of any other edit. Focus goes to the field.
 *
 * @param {Element} element     The textarea.
 * @param {number}  start       Start of the text to replace.
 * @param {number}  end         End of it.
 * @param {string}  replacement What takes its place.
 * @return {bool} Whether the field has the new text now. False where the browser can't do
 *                this; the text is then to be set the usual way.
 */
export const replaceTyped = ( element, start, end, replacement ) => {
    if ( ! element || 'undefined' === typeof document || 'function' !== typeof document.execCommand ) {
        return false;
    }

    const expected = `${ element.value.slice( 0, start ) }${ replacement }${ element.value.slice( end ) }`;

    try {
        element.focus( { preventScroll: true } );
        element.setSelectionRange( start, end );

        return document.execCommand( 'insertText', false, replacement ) && element.value === expected;
    } catch ( e ) {
        return false;
    }
};
