/**
 * What the steps of the editor's Undo history changed, in words, for the History list in the
 * top bar.
 *
 * The history keeps the recipe as it was before each change (Recipe.recordHistoryBeforeChange()),
 * not what the change was. A step is described by comparing the recipe before and after it,
 * so every change gets a description, whichever control made it. Pure: labels and the names
 * of nutrients, categories and custom fields are passed in, so it can be tested without the
 * editor.
 */

const DETAIL_LENGTH = 80;
const LISTED = 2;

const ENTITIES = { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': '\'', '&#039;': '\'' };

/**
 * A value as one line of plain text.
 *
 * @param {*} value Text, possibly with markup.
 * @return {string}
 */
export const fullText = ( value ) => {
    if ( undefined === value || null === value || false === value || 'object' === typeof value ) {
        return '';
    }

    return String( value )
        // A paragraph or line ends a word; bold or a link doesn't.
        .replace( /<\/?(?:p|div|br|li|ul|ol|h[1-6]|blockquote)\b[^>]*>/gi, ' ' )
        .replace( /<[^>]*>/g, '' )
        .replace( /&(?:nbsp|amp|lt|gt|quot|#0?39);/g, ( entity ) => ENTITIES[ entity ] )
        .replace( /\s+/g, ' ' )
        .trim();
};

export const plainText = ( value ) => {
    const text = fullText( value );
    return text.length > DETAIL_LENGTH ? `${ text.slice( 0, DETAIL_LENGTH - 1 ).trim() }…` : text;
};

// PHP encodes an empty map as [], so an empty array and an empty object are the same value.
const isEmptyMap = ( value ) => value && 'object' === typeof value && 0 === Object.keys( value ).length;

/**
 * Whether two values of a recipe are the same, whatever the order of their keys.
 *
 * @param {*} a Value.
 * @param {*} b Value.
 * @return {boolean}
 */
export const isSameValue = ( a, b ) => {
    if ( a === b ) {
        return true;
    }

    if ( ! a || ! b || 'object' !== typeof a || 'object' !== typeof b ) {
        return false;
    }

    if ( isEmptyMap( a ) && isEmptyMap( b ) ) {
        return true;
    }

    if ( Array.isArray( a ) !== Array.isArray( b ) ) {
        return false;
    }

    const keys = Object.keys( a );

    return keys.length === Object.keys( b ).length
        && keys.every( ( key ) => Object.prototype.hasOwnProperty.call( b, key ) && isSameValue( a[ key ], b[ key ] ) );
};

const list = ( value ) => Array.isArray( value ) ? value.filter( ( row ) => row && 'object' === typeof row ) : [];
const map = ( value ) => value && 'object' === typeof value && ! Array.isArray( value ) ? value : {};

/**
 * Up to two names, and how many more there are: "flour, sugar +3".
 *
 * @param {Array} names Names; empty ones are left out.
 * @return {string}
 */
const listed = ( names ) => {
    const filled = names.filter( Boolean );
    const more = names.length - Math.min( filled.length, LISTED );

    return `${ filled.slice( 0, LISTED ).join( ', ' ) }${ 0 < more && filled.length ? ` +${ more }` : '' }`;
};

const withVerb = ( verb, names ) => {
    const text = listed( names );

    return text ? `${ verb }: ${ text }` : verb;
};

const ingredientText = ( row ) => 'group' === row.type
    ? plainText( row.name )
    : plainText( [ row.amount, row.unit, row.name ].map( plainText ).filter( Boolean ).join( ' ' ) );
const equipmentText = ( row ) => plainText( [ row.amount, row.name ].map( plainText ).filter( Boolean ).join( ' ' ) );
const instructionText = ( row ) => plainText( 'group' === row.type ? row.name : row.text ) || plainText( row.name );

// What a row holds for another view of its section, by the field it is kept in.
const INGREDIENT_VIEWS = {
    converted: 'unitConversion',
    conversion_item_snapshot: 'unitConversion',
    link: 'ingredientLinks',
    product: 'products',
    product_amount: 'products',
    product_item_snapshot: 'products',
};
const EQUIPMENT_VIEWS = {
    product: 'products',
    product_amount: 'products',
    product_item_snapshot: 'products',
};

// Looked up for the editor, never part of a change (editing/display-cache.js). The ids of custom
// times exist in the editor only too (editing/time-text.js).
const DISPLAY_CACHES = { ingredients_flat: 'globalLink', equipment: 'affiliate', custom_times: 'uid' };

/**
 * A recipe without what was looked up for the editor. A lookup that comes in between two
 * steps is no part of either.
 *
 * @param {Object} recipe Recipe.
 * @return {Object} The same recipe when it has none, else a copy without them.
 */
const withoutLookups = ( recipe ) => {
    let result = map( recipe );

    Object.keys( DISPLAY_CACHES ).forEach( ( field ) => {
        const cache = DISPLAY_CACHES[ field ];

        if ( list( result[ field ] ).some( ( row ) => Object.prototype.hasOwnProperty.call( row, cache ) ) ) {
            result = {
                ...result,
                [ field ]: result[ field ].map( ( row ) => {
                    if ( ! row || 'object' !== typeof row ) {
                        return row;
                    }

                    const { [ cache ]: dropped, ...rest } = row;
                    return rest;
                } ),
            };
        }
    } );

    return result;
};

/**
 * The keys of a map whose values differ.
 *
 * @param {Object} before Map before.
 * @param {Object} after  Map after.
 * @return {Array} Keys.
 */
const changedKeysOf = ( before, after ) => Array.from( new Set( [ ...Object.keys( map( before ) ), ...Object.keys( map( after ) ) ] ) )
    .filter( ( key ) => ! isSameValue( map( before )[ key ], map( after )[ key ] ) );

/**
 * What changed in the rows of a section.
 *
 * @param {Array}    before  Rows before.
 * @param {Array}    after   Rows after.
 * @param {Function} getText A row in words.
 * @param {Object}   views   Row fields that belong to another view of the section.
 * @param {Object}   labels  Labels.
 * @return {Object} { detail, view, keys }: `view` is the label of the one view all changes
 *                  are in; `keys` are the fields that changed when rows only changed in
 *                  place, else null.
 */
const describeRows = ( before, after, getText, views, labels ) => {
    const uid = ( row ) => String( row.uid );
    const previous = new Map( before.map( ( row ) => [ uid( row ), row ] ) );
    const current = new Map( after.map( ( row ) => [ uid( row ), row ] ) );

    const added = after.filter( ( row ) => ! previous.has( uid( row ) ) );
    const removed = before.filter( ( row ) => ! current.has( uid( row ) ) );
    const changedKeys = new Set();
    const changed = after.filter( ( row ) => {
        const was = previous.get( uid( row ) );

        if ( ! was ) {
            return false;
        }

        const keys = changedKeysOf( was, row );
        keys.forEach( ( key ) => changedKeys.add( key ) );

        return 0 < keys.length;
    } );

    const kept = ( rows, others ) => rows.map( uid ).filter( ( id ) => others.has( id ) );
    const moved = kept( before, current ).join( ',' ) !== kept( after, previous ).join( ',' );

    const parts = [];
    if ( added.length ) {
        parts.push( withVerb( labels.added, added.map( getText ) ) );
    }
    if ( removed.length ) {
        parts.push( withVerb( labels.removed, removed.map( getText ) ) );
    }
    if ( changed.length ) {
        const text = listed( changed.map( getText ) );
        if ( text ) {
            parts.push( text );
        }
    }
    if ( moved && ! parts.length ) {
        parts.push( labels.reordered );
    }

    // Converting amounts or linking ingredients changes rows, but is no edit of the list.
    const viewsChanged = Array.from( new Set( Array.from( changedKeys ).map( ( key ) => views[ key ] || '' ) ) );
    const view = ! added.length && ! removed.length && ! moved && 1 === viewsChanged.length && viewsChanged[0] ? labels[ viewsChanged[0] ] : '';

    return {
        detail: parts.join( ' · ' ),
        view,
        keys: ! added.length && ! removed.length && ! moved ? Array.from( changedKeys ) : null,
    };
};

const describeTerms = ( before, after, { labels } ) => {
    const names = ( terms ) => list( terms ).map( ( term ) => plainText( term.name ) );
    const parts = [];

    changedKeysOf( before, after ).forEach( ( taxonomy ) => {
        const was = names( map( before )[ taxonomy ] );
        const now = names( map( after )[ taxonomy ] );
        const added = now.filter( ( name ) => ! was.includes( name ) );
        const removed = was.filter( ( name ) => ! now.includes( name ) );

        if ( added.length ) {
            parts.push( withVerb( labels.added, added ) );
        }
        if ( removed.length ) {
            parts.push( withVerb( labels.removed, removed ) );
        }
    } );

    return parts.join( ' · ' );
};

const text = ( key ) => ( before, after, { labels } ) => plainText( after[ key ] ) || ( plainText( before[ key ] ) ? labels.removed : '' );
const media = ( key ) => ( before, after, { labels } ) => {
    const has = ( recipe ) => !! recipe[ key ] && '0' !== String( recipe[ key ] );

    return has( before ) && ! has( after ) ? labels.removed : '';
};
const time = ( key ) => ( before, after, { labels } ) => {
    const minutes = parseInt( after[ key ], 10 );

    if ( 0 < minutes ) {
        return `${ minutes } ${ labels.minutes }`;
    }

    return 0 < parseInt( before[ key ], 10 ) ? labels.removed : '';
};
// A recipe from before 20.0.0 has only the single custom time fields (time-text.js getCustomTimes()).
const customTimesOf = ( recipe ) => Array.isArray( recipe.custom_times )
    ? list( recipe.custom_times )
    : [ { label: recipe.custom_time_label, time: recipe.custom_time, zero: recipe.custom_time_zero } ].filter( ( customTime ) => plainText( customTime.label ) || 0 < parseInt( customTime.time, 10 ) || customTime.zero );
const customTimes = ( before, after, { labels } ) => {
    const was = customTimesOf( before );
    const now = customTimesOf( after );
    const customTimeText = ( customTime ) => {
        const minutes = parseInt( customTime.time, 10 ) || 0;
        // A time of 0 only shows when it's set to.
        const time = 0 < minutes || customTime.zero ? `${ Math.max( 0, minutes ) } ${ labels.minutes }` : '';
        return plainText( [ plainText( customTime.label ), time ].filter( Boolean ).join( ' ' ) );
    };
    // What a custom time shows, to tell them apart.
    const shown = ( customTime ) => JSON.stringify( [ plainText( customTime.label ), Math.max( 0, parseInt( customTime.time, 10 ) || 0 ), !! customTime.zero ] );
    const parts = [];

    if ( was.length === now.length ) {
        const text = listed( now.filter( ( customTime, index ) => shown( customTime ) !== shown( was[ index ] ) ).map( customTimeText ) );
        if ( text ) {
            parts.push( text );
        }
    } else {
        // Counted, so removing one of two equal custom times is a removal too.
        const left = was.map( shown );
        const added = now.filter( ( customTime ) => {
            const index = left.indexOf( shown( customTime ) );
            if ( -1 === index ) {
                return true;
            }
            left[ index ] = null;
            return false;
        } );
        const removed = was.filter( ( customTime, index ) => null !== left[ index ] );

        if ( added.length ) {
            parts.push( withVerb( labels.added, added.map( customTimeText ) ) );
        }
        if ( removed.length ) {
            parts.push( withVerb( labels.removed, removed.map( customTimeText ) ) );
        }
    }

    return parts.join( ' · ' );
};
const names = ( key, namesOf ) => ( before, after, options ) => listed(
    changedKeysOf( before[ key ], after[ key ] ).map( ( changed ) => plainText( ( options[ namesOf ] || {} )[ changed ] ) || '' )
);
const rows = ( key, getText, views = {} ) => ( before, after, { labels } ) => describeRows( list( before[ key ] ), list( after[ key ] ), getText, views, labels );

const isHowto = ( recipe ) => 'howto' === recipe.type;

/**
 * What the editor shows as one field or list, with the recipe fields it is kept in. A
 * function as label picks it from the recipe; `describe` returns the detail, or
 * { detail, view } for a list.
 */
export const FIELDS = [
    { label: 'name', keys: [ 'name' ], describe: text( 'name' ) },
    { label: ( recipe ) => isHowto( recipe ) ? 'description' : 'summary', keys: [ 'summary' ], describe: text( 'summary' ) },
    { label: 'image', keys: [ 'image_id', 'image_url', 'image_dimensions' ], describe: media( 'image_id' ) },
    { label: 'pinImage', keys: [ 'pin_image_id', 'pin_image_url', 'pin_image_repin_id' ], describe: media( 'pin_image_id' ) },
    { label: 'video', keys: [ 'video_id', 'video_url', 'video_embed', 'video_thumb_url' ] },
    { label: 'type', keys: [ 'type' ] },
    { label: 'author', keys: [ 'author_display', 'author_name', 'author_link', 'author_bio', 'author' ] },
    {
        label: ( recipe ) => isHowto( recipe ) ? 'yield' : 'servings',
        keys: [ 'servings', 'servings_unit', 'servings_unit_plural', 'servings_advanced', 'servings_advanced_enabled' ],
        describe: ( before, after ) => plainText( [ after.servings, after.servings_unit ].map( plainText ).filter( Boolean ).join( ' ' ) ),
    },
    { label: 'cost', keys: [ 'cost' ], describe: text( 'cost' ) },
    { label: 'prepTime', keys: [ 'prep_time', 'prep_time_zero' ], describe: time( 'prep_time' ) },
    { label: ( recipe ) => isHowto( recipe ) ? 'activeTime' : 'cookTime', keys: [ 'cook_time', 'cook_time_zero' ], describe: time( 'cook_time' ) },
    { label: 'customTime', keys: [ 'custom_times', 'custom_time', 'custom_time_zero', 'custom_time_label' ], describe: customTimes },
    { label: 'totalTime', keys: [ 'total_time' ], describe: time( 'total_time' ) },
    {
        label: ( recipe ) => isHowto( recipe ) ? 'materials' : 'ingredients',
        keys: [ 'ingredients_flat', 'ingredients' ],
        describe: rows( 'ingredients_flat', ingredientText, INGREDIENT_VIEWS ),
    },
    { label: 'equipment', keys: [ 'equipment' ], describe: rows( 'equipment', equipmentText, EQUIPMENT_VIEWS ) },
    {
        label: 'instructions',
        keys: [ 'instructions_flat', 'instructions' ],
        describe: rows( 'instructions_flat', instructionText ),
        // The ingredients and equipment of a step follow those lists: deleting an ingredient
        // takes it out of its steps, which is no change of the instructions themselves.
        follows: { ingredients: [ 'ingredients_flat' ], equipment: [ 'equipment' ] },
    },
    { label: 'nutrition', keys: [ 'nutrition', 'servings_nutrition', 'nutrition_calculation' ], describe: names( 'nutrition', 'nutrients' ) },
    { label: 'categories', keys: [ 'tags' ], describe: ( before, after, options ) => describeTerms( before.tags, after.tags, options ) },
    { label: 'notes', keys: [ 'notes' ], describe: text( 'notes' ) },
    { label: 'customFields', keys: [ 'custom_fields' ], describe: names( 'custom_fields', 'customFields' ) },
    { label: 'unitConversion', keys: [ 'unit_system', 'unit_conversion' ] },
    { label: 'ingredientLinks', keys: [ 'ingredient_links_type' ] },
    { label: 'status', keys: [ 'post_status' ] },
    { label: 'slug', keys: [ 'slug' ], describe: text( 'slug' ) },
    // Never the password itself.
    { label: 'password', keys: [ 'post_password' ] },
    { label: 'date', keys: [ 'date', 'date_formatted' ] },
    { label: 'postAuthor', keys: [ 'post_author', 'post_author_name', 'post_author_link' ] },
    { label: 'language', keys: [ 'language' ] },
    { label: 'checks', keys: [ 'checks_set_aside' ] },
];

const FIELD_OF_KEY = {};
FIELDS.forEach( ( field ) => field.keys.forEach( ( key ) => {
    FIELD_OF_KEY[ key ] = field;
} ) );

// Given by the site when the recipe is saved, not something the user changes.
const IGNORED_KEYS = [ 'id', 'version', 'parent_post' ];

/**
 * What one step changed.
 *
 * @param {Object} before  Recipe before the step.
 * @param {Object} after   Recipe after it.
 * @param {Object} options
 * @param {Object} options.labels       Words, by the names used in this file.
 * @param {Object} options.nutrients    Names of nutrients, by key.
 * @param {Object} options.customFields Names of custom fields, by key.
 * @return {Object} { label, detail }: where the change is, like "Ingredients", and what it
 *                  is, like "Added: 2 cups flour". The detail can be empty.
 */
export const describeChange = ( before, after, options ) => {
    const labels = options.labels;
    const was = withoutLookups( before );
    const now = withoutLookups( after );

    const changed = [];
    let other = false;
    const changedRecipeKeys = changedKeysOf( was, now );

    changedRecipeKeys.forEach( ( key ) => {
        if ( IGNORED_KEYS.includes( key ) ) {
            return;
        }

        const field = FIELD_OF_KEY[ key ];

        if ( ! field ) {
            other = true;
        } else if ( ! changed.includes( field ) ) {
            changed.push( field );
        }
    } );

    // In the order of the editor, whatever the order of the recipe's fields.
    const described = FIELDS.filter( ( field ) => changed.includes( field ) ).map( ( field ) => {
        const result = field.describe ? field.describe( was, now, options ) : '';
        const { detail, view = '', keys = null } = 'object' === typeof result ? result : { detail: result };

        if ( field.follows && keys && keys.length && 1 < changed.length
            && keys.every( ( key ) => field.follows[ key ] && field.follows[ key ].some( ( followed ) => changedRecipeKeys.includes( followed ) ) ) ) {
            return null;
        }

        return {
            label: view || labels[ 'function' === typeof field.label ? field.label( now ) : field.label ],
            detail,
        };
    } ).filter( Boolean );

    if ( other || ! described.length ) {
        described.push( { label: labels.recipe, detail: '' } );
    }

    if ( 1 === described.length ) {
        return described[0];
    }

    return {
        label: labels.several,
        detail: Array.from( new Set( described.map( ( field ) => field.label ) ) ).join( ', ' ),
    };
};

/**
 * The History list: every state the recipe can go back or forward to, newest first.
 *
 * @param {Object}   history
 * @param {Array}    history.past      Recipes to undo to, oldest first.
 * @param {Object}   history.recipe    The recipe now.
 * @param {Array}    history.future    Recipes to redo to, the next one last.
 * @param {boolean}  history.truncated Whether the oldest steps were dropped at the limit.
 * @param {Object}   history.saved     The recipe as the site has it.
 * @param {Array}    history.saves     { sent, saved } of each save: the recipe as it was sent
 *                                     and as the site returned it, where those differ.
 * @param {Object}   options           As for describeChange().
 * @return {Array} { snapshot, position, label, detail, saved }: `position` is 'undone',
 *                 'current' or 'past'; `label` and `detail` say what led to that state.
 */
export const getHistoryEntries = ( { past = [], recipe, future = [], truncated = false, saved = null, saves = [] }, options ) => {
    const states = [ ...past, recipe, ...future.slice().reverse() ];
    const labels = options.labels;
    const savedRecipe = saved ? withoutLookups( saved ) : null;

    // Saving puts the site's version of the recipe in the editor, with for example a slug
    // and a date. That is no part of the step before the save: describe what was sent.
    const asEdited = ( snapshot ) => {
        const save = saves.find( ( pair ) => isSameValue( withoutLookups( pair.saved ), withoutLookups( snapshot ) ) );

        return save ? save.sent : snapshot;
    };

    return states.map( ( snapshot, index ) => {
        let step;

        if ( 0 < index ) {
            step = describeChange( states[ index - 1 ], asEdited( snapshot ), options );
        } else if ( truncated ) {
            step = { label: labels.earlier, detail: '' };
        } else {
            step = { label: snapshot && snapshot.id ? labels.opened : labels.newRecipe, detail: '' };
        }

        return {
            snapshot,
            position: index < past.length ? 'past' : index === past.length ? 'current' : 'undone',
            saved: !! savedRecipe && isSameValue( withoutLookups( snapshot ), savedRecipe ),
            ...step,
        };
    } ).reverse();
};
