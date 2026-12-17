import he from 'he';

/**
 * The accessible name of a row action: what it does and what it acts on, like "Edit Recipe: Pancakes".
 * Screen readers that list the buttons of a table can then tell the rows apart.
 *
 * @param {string} action The action, usually the icon's tooltip.
 * @param {string} name   The name of the row's object. May hold HTML or entities.
 * @return {string} The label, or the action alone when there is no name.
 */
const actionLabel = ( action, name ) => {
    const object = name || 0 === name ? he.decode( String( name ).replace( /<[^>]*>/g, ' ' ) ).replace( /\s+/g, ' ' ).trim() : '';
    return object ? `${ action }: ${ object }` : action;
};

export default actionLabel;
