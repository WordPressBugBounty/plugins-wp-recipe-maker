/**
 * What the Categories rows work out from their terms, without React or the browser
 * (docs/plans/archive/20.0.0-recipe-modal-categories.md). A term is { term_id, name, count }:
 * a number as term_id for a term that exists, its own name for one typed in this editor.
 */

// A taxonomy with this many terms or fewer shows all of them in its row.
export const SHOW_ALL_MAX = 16;
// A longer one shows the chosen terms and this many of the most used.
export const MOST_USED = 8;
// Entries a list under the field shows before it scrolls.
export const LIST_MAX = 50;

const clean = ( name ) => String( null === name || undefined === name ? '' : name ).replace( /\s+/g, ' ' ).trim();

/**
 * Name of a term as typed or stored.
 *
 * @param {Object} term Term.
 * @return {string} Name.
 */
export const termName = ( term ) => clean( term && ( term.name || ( 'string' === typeof term.term_id ? term.term_id : '' ) ) );

/** Whether a term was typed here and isn't saved yet. */
export const isNewTerm = ( term ) => 'number' !== typeof ( term && term.term_id );

/** Names compare without their capitals, as WordPress does when it looks a term up. */
export const fold = ( name ) => clean( name ).toLowerCase();
export const sameName = ( a, b ) => fold( a ) === fold( b );

/**
 * What identifies a term in a row.
 *
 * @param {Object} term Term.
 * @return {string} Key.
 */
export const termKey = ( term ) => isNewTerm( term ) ? `new:${ fold( termName( term ) ) }` : `id:${ term.term_id }`;

/** Whether text holds more than one name: commas and line breaks separate them. */
export const hasSeparator = ( text ) => /[,\n]/.test( String( text || '' ) );

/**
 * The names in a typed or pasted list, without doubles.
 *
 * @param {string} text Text with commas or line breaks.
 * @return {Array} Names.
 */
export const splitList = ( text ) => {
    const seen = {};

    return String( text || '' ).split( /[,\n]+/ ).map( clean ).filter( ( name ) => {
        if ( ! name || seen[ fold( name ) ] ) {
            return false;
        }
        seen[ fold( name ) ] = true;
        return true;
    } );
};

/**
 * A pasted text as one line: line breaks become commas, which a text field would drop.
 *
 * @param {string} text Clipboard text.
 * @return {string} Text for the field.
 */
export const pastedList = ( text ) => String( text || '' ).split( /\r?\n+/ ).map( clean ).filter( Boolean ).join( ', ' );

/**
 * A term by its name: the one written exactly like it, and otherwise one that only
 * differs in capitals.
 *
 * @param {Array}  terms Terms to look in.
 * @param {string} name  Name.
 * @return {Object} { exact, other }
 */
export const findByName = ( terms, name ) => {
    const wanted = clean( name );
    const exact = terms.find( ( term ) => termName( term ) === wanted ) || null;

    return {
        exact,
        other: exact ? null : terms.find( ( term ) => sameName( termName( term ), wanted ) ) || null,
    };
};

/**
 * The term a name stands for: the one that exists, or a new one.
 *
 * @param {Array}   terms     Terms that are known.
 * @param {string}  name      Name.
 * @param {boolean} creatable Whether the taxonomy takes new terms.
 * @return {Object|null} Term, or null when it doesn't exist and can't be added.
 */
export const termForName = ( terms, name, creatable = true ) => {
    const wanted = clean( name );
    const found = findByName( terms, wanted );

    if ( ! wanted ) {
        return null;
    }
    if ( found.exact || found.other ) {
        return found.exact || found.other;
    }

    return creatable ? { term_id: wanted, name: wanted } : null;
};

/**
 * The terms a row starts with, in order.
 *
 * A short taxonomy shows everything, most used first, so a term keeps its place from recipe
 * to recipe. A long one shows what the recipe has and the most used of the rest.
 *
 * @param {Object}  args
 * @param {Array}   args.top     The taxonomy's most used terms, most used first.
 * @param {Array}   args.value   The recipe's terms.
 * @param {boolean} args.showAll Whether the row shows the whole taxonomy.
 * @return {Array} Term keys.
 */
export const startingRow = ( { top, value, showAll } ) => {
    const chosen = value.map( termKey );
    const most = top.map( termKey );

    if ( showAll ) {
        return [ ...most, ...chosen.filter( ( key ) => ! most.includes( key ) ) ];
    }

    return [ ...chosen, ...most.filter( ( key ) => ! chosen.includes( key ) ).slice( 0, MOST_USED ) ];
};

/**
 * The row after the recipe's terms changed: nothing moves, a term chosen from the list
 * joins at the end, and a typed term that was taken off again is gone.
 *
 * @param {Array} row   Term keys in the row.
 * @param {Array} value The recipe's terms.
 * @return {Array} Term keys.
 */
export const nextRow = ( row, value ) => {
    const chosen = value.map( termKey );
    const kept = row.filter( ( key ) => 0 !== key.indexOf( 'new:' ) || chosen.includes( key ) );

    return [ ...kept, ...chosen.filter( ( key ) => ! kept.includes( key ) ) ];
};

/**
 * What the list under the field offers for what is typed.
 *
 * Option types: "term" (an existing term), "create" (the typed name as a new term), "use"
 * and "rename" (a name that exists with other capitals), "list" (several names at once) and
 * "one" (a text with commas as one term).
 *
 * @param {Object}  args
 * @param {string}  args.query     What is typed.
 * @param {Array}   args.known     Every term the editor knows, most used first.
 * @param {Array}   args.value     The recipe's terms.
 * @param {Array}   args.row       Term keys shown in the row.
 * @param {boolean} args.creatable Whether the taxonomy takes new terms.
 * @param {boolean} args.canRename Whether this user may rename its terms.
 * @return {Object} { options, active, capitals }: `active` is the option Enter takes, -1 for none.
 */
export const listOptions = ( { query, known, value, row = [], creatable = true, canRename = false } ) => {
    const chosen = value.map( termKey );
    const everything = [ ...known, ...value.filter( ( term ) => isNewTerm( term ) ) ];
    const asOption = ( term ) => ( { type: 'term', term, on: chosen.includes( termKey( term ) ) } );
    const typed = clean( query );
    const names = hasSeparator( query ) ? splitList( query ) : [ typed ].filter( Boolean );

    // Nothing typed: what the row doesn't show.
    if ( ! names.length ) {
        return {
            options: known.filter( ( term ) => ! row.includes( termKey( term ) ) && ! chosen.includes( termKey( term ) ) ).slice( 0, LIST_MAX ).map( asOption ),
            active: -1,
            capitals: null,
        };
    }

    // Several names.
    if ( 1 < names.length ) {
        // What the recipe has already isn't added again.
        const terms = names.map( ( name ) => termForName( everything, name, creatable ) ).filter( ( term ) => term && ! chosen.includes( termKey( term ) ) );
        const options = [];

        if ( 1 < terms.length ) {
            options.push( { type: 'list', terms, fresh: terms.filter( isNewTerm ).map( termName ) } );
        } else if ( terms.length ) {
            options.push( isNewTerm( terms[ 0 ] ) ? { type: 'create', name: termName( terms[ 0 ] ) } : asOption( terms[ 0 ] ) );
        }
        if ( creatable ) {
            const whole = findByName( everything, typed );
            options.push( whole.exact || whole.other ? asOption( whole.exact || whole.other ) : { type: 'one', name: typed } );
        }

        return { options, active: options.length ? 0 : -1, capitals: null };
    }

    // One name. A comma after it says: exactly this, not the first match.
    const name = names[ 0 ];
    const exactly = hasSeparator( query );
    const found = findByName( everything, name );
    const matches = everything
        .filter( ( term ) => -1 !== fold( termName( term ) ).indexOf( fold( name ) ) && term !== found.exact && term !== found.other )
        .map( ( term, index ) => ( { term, index, starts: 0 === fold( termName( term ) ).indexOf( fold( name ) ) } ) )
        .sort( ( a, b ) => ( b.starts - a.starts ) || ( a.index - b.index ) )
        .slice( 0, LIST_MAX )
        .map( ( match ) => asOption( match.term ) );

    if ( found.exact ) {
        return { options: [ asOption( found.exact ), ...matches ], active: 0, capitals: null };
    }

    if ( found.other ) {
        const options = [ { type: 'use', term: found.other, on: chosen.includes( termKey( found.other ) ) } ];

        if ( isNewTerm( found.other ) || canRename ) {
            options.push( { type: 'rename', term: found.other, name } );
        }

        return { options: [ ...options, ...matches ], active: 0, capitals: found.other };
    }

    const options = creatable ? [ ...matches, { type: 'create', name } ] : matches;

    return {
        options,
        active: ! options.length ? -1 : exactly && creatable ? options.length - 1 : 0,
        capitals: null,
    };
};
