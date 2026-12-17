const HIGHLIGHT = 'wprm-kept-selection';
const STYLE_ID = 'wprm-kept-selection-style';
const noop = () => {};

/**
 * Keep a selection visible while focus is somewhere else, like in the Snippets menu or the
 * "Save as snippet" prompt: an editor without focus stops showing what is selected. It paints
 * a copy of the range with the CSS Custom Highlight API, so the content itself is untouched.
 * Browsers without that API just don't show it.
 *
 * @param {Range} range DOM range, in the document it belongs to (an editor's iframe too).
 * @return {Function} Removes the highlight.
 */
const keepSelectionVisible = ( range ) => {
    const doc = range && ! range.collapsed && range.startContainer ? range.startContainer.ownerDocument : null;
    const win = doc ? doc.defaultView : null;

    if ( ! win || ! win.CSS || ! win.CSS.highlights || 'function' !== typeof win.Highlight ) {
        return noop;
    }

    if ( ! doc.getElementById( STYLE_ID ) ) {
        const style = doc.createElement( 'style' );
        style.id = STYLE_ID;
        style.textContent = `::highlight(${ HIGHLIGHT }) { background-color: Highlight; }`;
        ( doc.head || doc.documentElement ).appendChild( style );
    }

    const highlight = new win.Highlight( range.cloneRange() );
    win.CSS.highlights.set( HIGHLIGHT, highlight );

    return () => {
        if ( win.CSS.highlights.get( HIGHLIGHT ) === highlight ) {
            win.CSS.highlights.delete( HIGHLIGHT );
        }
    };
};

export default keepSelectionVisible;
