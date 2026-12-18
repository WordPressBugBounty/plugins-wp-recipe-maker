/**
 * Rules behind the "/" menu (docs/plans/archive/20.0.0-recipe-modal.md, section 10.4).
 */

/**
 * Whether a typed "/" opens the menu: at the start of a line or after a space, so "1/2",
 * "and/or" and URLs never do.
 *
 * @param {string} before Text of the line before the "/".
 * @return {bool}
 */
export const isSlashTrigger = ( before ) => '' === before || /\s$/.test( before );

const normalize = ( text ) => `${ text }`.toLowerCase().replace( /\s+/g, ' ' );

/**
 * Whether a command or entry matches what was typed after the "/": its label or a keyword
 * starts with it, or one of their words does.
 *
 * @param {Object} item  { label, keywords }.
 * @param {string} query Typed text.
 * @return {bool}
 */
export const matchesQuery = ( item, query ) => {
    const q = normalize( query );

    if ( '' === q ) {
        return true;
    }

    return [ item.label, ...( item.keywords || [] ) ].some( ( text ) => {
        const t = normalize( text );
        return t.startsWith( q ) || t.includes( ` ${ q }` );
    } );
};

/**
 * The entries that match what was typed, those whose label starts with it first: "g" lists
 * "garlic" before "fresh ginger".
 *
 * @param {Array}  items Entries on offer.
 * @param {string} query Typed text.
 * @return {Array}
 */
export const filterByQuery = ( items, query ) => {
    const q = normalize( query );
    const matches = items.filter( ( item ) => matchesQuery( item, query ) );

    if ( '' === q ) {
        return matches;
    }

    const starts = ( item ) => normalize( item.label ).startsWith( q );

    return [ ...matches.filter( starts ), ...matches.filter( ( item ) => ! starts( item ) ) ];
};

/**
 * Whether the menu closes on what was typed: a space that leaves nothing to choose, or a
 * space right after the "/".
 *
 * @param {Array}  items Entries on offer.
 * @param {string} query Typed text.
 * @return {bool}
 */
export const closesOnQuery = ( items, query ) => /\s$/.test( query ) && ( '' === query.trim() || ! items.some( ( item ) => matchesQuery( item, query ) ) );

/**
 * How a command follows its tool (plan 10.4): listed when the tool is on, listed with what
 * it turns on when the tool is off by default, left out when the user turned the tool off
 * or the site doesn't have it.
 *
 * @param {Object|undefined} tool Resolved tool, as config/resolve.js resolveItem().
 * @return {string} 'on', 'turns-on' or 'hidden'.
 */
export const getCommandState = ( tool ) => {
    if ( ! tool ) {
        return 'on';
    }

    if ( ! tool.available ) {
        return 'hidden';
    }

    if ( tool.effective && tool.effective.visible ) {
        return 'on';
    }

    return tool.configured && 'user' === tool.configured.source ? 'hidden' : 'turns-on';
};
