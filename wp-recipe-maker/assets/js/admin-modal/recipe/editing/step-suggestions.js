/**
 * Which ingredients a step's text mentions (docs/plans/archive/20.0.0-recipe-modal.md, section 20,
 * item 33). Pure, so it can be tested without the editor.
 */

const isWordCharacter = ( character ) => !! character && /[\p{L}\p{N}]/u.test( character );

const plain = ( html ) => `${ html || '' }`
    .replace( /<[^>]*>/g, ' ' )
    .replace( /\[[^\]]*\]/g, ' ' )
    .replace( /&nbsp;|&#160;/g, ' ' )
    .replace( /&amp;/g, '&' )
    .toLowerCase()
    .replace( /\s+/g, ' ' )
    .trim();

// Words that say how an ingredient is, not what it is: "ground" alone is no reason to
// suggest "ground turmeric". Other languages do without this list and match on the name.
const DESCRIPTORS = new Set( [
    'fresh', 'freshly', 'dried', 'ground', 'whole', 'large', 'small', 'medium', 'chopped', 'sliced', 'diced', 'minced',
    'grated', 'peeled', 'cooked', 'frozen', 'canned', 'boneless', 'skinless', 'unsalted', 'salted', 'extra', 'virgin',
    'plain', 'light', 'dark', 'sweet', 'white', 'black', 'green', 'ripe', 'warm', 'cold', 'with', 'without', 'from',
    'into', 'your', 'choice', 'taste', 'optional', 'more', 'for', 'and',
] );

/**
 * Where a word or phrase is in a text as whole words, with a plural "s" or "es" allowed
 * after it.
 *
 * @param {string} text   Lowercase text.
 * @param {string} phrase Lowercase word or phrase.
 * @return {Array|null} [ start, end ] or null.
 */
const findWords = ( text, phrase ) => {
    let from = 0;

    while ( phrase && from <= text.length - phrase.length ) {
        const start = text.indexOf( phrase, from );

        if ( -1 === start ) {
            return null;
        }

        let end = start + phrase.length;
        if ( ! isWordCharacter( text[ start - 1 ] ) ) {
            const rest = text.slice( end );
            const plural = /^(es|s)(?![\p{L}\p{N}])/u.exec( rest );

            if ( plural ) {
                end += plural[ 1 ].length;
            }
            if ( ! isWordCharacter( text[ end ] ) ) {
                return [ start, end ];
            }
        }

        from = start + 1;
    }

    return null;
};

// "tomatoes" is "tomato" and "cloves" is "clove".
const singular = ( word ) => {
    if ( 4 < word.length && /(oes|ses|xes|ches|shes)$/.test( word ) ) {
        return word.slice( 0, -2 );
    }

    return 3 < word.length && word.endsWith( 's' ) && ! word.endsWith( 'ss' ) ? word.slice( 0, -1 ) : word;
};

// The forms to look for; findWords() allows a plural after each.
const forms = ( word ) => [ ...new Set( [ word, singular( word ) ] ) ];

/**
 * The ingredients a step's text mentions.
 *
 * An ingredient is mentioned when its whole name is in the text, or one of its telling
 * words is: a word of four letters or more that no other ingredient of the recipe has
 * ("turmeric" for "ground turmeric", but not "oil" with both olive oil and sesame oil).
 * Longer names go first and take their words out of the text, so "coconut milk" in a step
 * doesn't also mention "milk".
 *
 * @param {string} text        The step's text, as HTML.
 * @param {Array}  ingredients The recipe's named ingredients: { uid, name }.
 * @return {Array} Uids of the mentioned ingredients, in the order of the recipe.
 */
export const getMentionedIngredients = ( text, ingredients ) => {
    let remaining = plain( text );

    if ( ! remaining ) {
        return [];
    }

    const rows = ( ingredients || [] )
        .map( ( ingredient, index ) => ( { uid: ingredient.uid, index, name: plain( ingredient.name ) } ) )
        .filter( ( row ) => row.name );
    const mentioned = new Set();
    const take = ( row, found ) => {
        mentioned.add( row );
        remaining = remaining.slice( 0, found[ 0 ] ) + ' '.repeat( found[ 1 ] - found[ 0 ] ) + remaining.slice( found[ 1 ] );
    };

    // Whole names, the longest first.
    [ ...rows ].sort( ( a, b ) => b.name.length - a.name.length ).forEach( ( row ) => {
        const found = forms( row.name ).map( ( form ) => findWords( remaining, form ) ).find( Boolean );

        if ( found ) {
            take( row, found );
        }
    } );

    // Telling words of the others.
    const wordsOf = ( row ) => row.name.split( /[^\p{L}\p{N}]+/u ).filter( ( word ) => 4 <= word.length && ! DESCRIPTORS.has( word ) );
    const counts = {};
    rows.forEach( ( row ) => new Set( wordsOf( row ).map( singular ) ).forEach( ( word ) => {
        counts[ word ] = ( counts[ word ] || 0 ) + 1;
    } ) );

    rows.filter( ( row ) => ! mentioned.has( row ) ).forEach( ( row ) => {
        const found = wordsOf( row )
            .filter( ( word ) => 1 === counts[ singular( word ) ] )
            .map( ( word ) => forms( word ).map( ( form ) => findWords( remaining, form ) ).find( Boolean ) )
            .find( Boolean );

        if ( found ) {
            take( row, found );
        }
    } );

    return rows.filter( ( row ) => mentioned.has( row ) ).map( ( row ) => row.uid );
};

// The parts of split ingredients that "@" put in a step's text, as "uid:splitId". A part
// that was removed since doesn't count.
const getInlineParts = ( text ) => {
    const parts = [];
    const regex = /(?:<|\[)wprm-ingredient\s([^>\]]*)/g;
    let match;

    while ( null !== ( match = regex.exec( `${ text || '' }` ) ) ) {
        const uid = /(?:^|\s)uid=["']?(\d+:\d+)["']?/.exec( match[ 1 ] );

        if ( uid && ! /(?:^|\s)removed=["']?1/.test( match[ 1 ] ) && ! parts.includes( uid[ 1 ] ) ) {
            parts.push( uid[ 1 ] );
        }
    }

    return parts;
};

/**
 * What to suggest for a step: the ingredients its text mentions and the step doesn't link
 * yet, neither as a whole nor as one of its splits. Where "@" put a part of a split
 * ingredient in the text, that part is suggested instead of the whole ingredient: the step
 * says "1 tbsp olive oil", so that is what it uses.
 *
 * @param {string} text        The step's text, as HTML.
 * @param {Array}  linked      What the step links: ingredient uids and "uid:splitId".
 * @param {Array}  ingredients The recipe's named ingredients: { uid, name }.
 * @param {number} limit       How many to suggest at most.
 * @return {Array} Ingredient uids, and "uid:splitId" for a part.
 */
export const getSuggestedIngredients = ( text, linked, ingredients, limit = 4 ) => {
    const links = new Set( ( linked || [] ).map( ( value ) => `${ value }` ) );
    const has = new Set( [ ...links ].map( ( value ) => value.split( ':' )[ 0 ] ) );
    const parts = getInlineParts( text );
    const partsOf = ( uid ) => parts.filter( ( key ) => key.split( ':' )[ 0 ] === `${ uid }` );
    const mentioned = new Set( getMentionedIngredients( text, ingredients ) );

    // An ingredient with a part in the text is mentioned, whatever the part reads as.
    return ( ingredients || [] ).map( ( ingredient ) => ingredient.uid ).filter( ( uid ) => mentioned.has( uid ) || partsOf( uid ).length ).flatMap( ( uid ) => {
        const own = partsOf( uid );

        // Linked as a whole, the step has all of it. Otherwise the parts in its text.
        if ( own.length ) {
            return links.has( `${ uid }` ) ? [] : own.filter( ( key ) => ! links.has( key ) );
        }

        return has.has( `${ uid }` ) ? [] : [ uid ];
    } ).slice( 0, limit );
};
