/**
 * Compare what loading a saved revision would change, using the editor's field
 * groups. The same projection drives the comparison and the actual Undo step.
 */
import { FIELDS, fullText, isSameValue } from './history-steps';
import { withoutDisplayCaches, retainDisplayCaches } from './display-cache';
import { flagOf, isEmptyCustomTime, withImportedCustomTimes, withoutCustomTimeUids } from './time-text';
import { normalizeImportedServings, recipeFlags } from './import';
import { ensureRowUids } from './row-uids';

const lists = [ 'ingredients_flat', 'equipment', 'instructions_flat' ];
const media = { image_id: 'image_url', pin_image_id: 'pin_image_url', video_id: 'video_thumb_url' };
// The flat lists are what the editor writes. Ignore the second, grouped copies,
// publication details, and data that only exists in the live API response.
const excluded = new Set( [
    'custom_time', 'custom_time_zero', 'custom_time_label', // Derived from custom_times on load.
    'ingredients', 'instructions', 'post_status', 'slug', 'post_password', 'date', 'date_formatted',
    'post_author', 'post_author_name', 'post_author_link', 'language', 'nutrition_calculation',
] );
const fields = FIELDS.map( field => ( { ...field, keys: field.keys.filter( key => ! excluded.has( key ) ) } ) )
    .filter( field => field.keys.length );
const has = ( data, key ) => Object.prototype.hasOwnProperty.call( data, key );

// Copy all editable content, including unchanged sections. Start with new recipe
// defaults for publication, ownership and any fields the snapshot didn't hold.
export function newRecipeFromRevision( defaults, data ) {
    const snapshot = prepareRevision( data );
    const recipe = { ...defaults };
    const omitted = [];
    for ( const { keys, label } of fields ) {
        for ( const key of keys ) {
            if ( 'checks_set_aside' === key ) { continue; }
            if ( has( snapshot, key ) ) {
                recipe[ key ] = snapshot[ key ];
            }
            // The site omits unreadable lists when saving a revision. Optional fields
            // may simply predate the feature, so only flag those when actually invalid.
            const missing = ! has( snapshot, key ) && ( lists.includes( key ) || has( data, key ) );
            const partialTags = 'tags' === key && snapshot.tags && Object.keys( data.tags ).length !== Object.keys( snapshot.tags ).length;
            if ( missing || partialTags ) {
                omitted.push( 'function' === typeof label ? label( snapshot ) : label );
            }
        }
    }
    return { recipe, omitted };
}

// WordPress stores term objects, but a recipe only chooses the term. Usage
// counts, names and the ordering returned by get_the_terms can change later.
const termKey = term => String( term && ( term.term_id || term.name ) || term );
const termKeys = values => ( Array.isArray( values ) ? values : [] ).filter( Boolean ).map( termKey ).sort();
export const termText = term => fullText( term && ( term.name || term ) );
const imageId = value => value && typeof value === 'object' && has( value, 'id' ) ? Number( value.id ) : null;
const nameForms = [ 'name_singular', 'name_plural', 'unit_system_names' ];
const unitForms = [ 'unit_singular', 'unit_plural', 'unit_connector', 'unit_connector_spacing', 'unit_connector_pluralizes_ingredient' ];

const comparableRow = ( row, key, globalLinks ) => {
    const copy = { ...row, uid: String( row.uid ) };
    if ( 'instructions_flat' === key ) {
        delete copy.image_url;
        copy.image = Number( row.image || 0 );
    } else {
        delete copy.product_item_snapshot;
        if ( 'ingredients_flat' === key ) {
            delete copy.conversion_item_snapshot;
            if ( globalLinks ) { delete copy.link; }
            [ ...nameForms, ...unitForms ].forEach( name => delete copy[ name ] );
            if ( row.converted ) {
                copy.converted = { ...row.converted };
                Object.keys( copy.converted ).forEach( system => {
                    const values = { ...copy.converted[ system ] };
                    unitForms.forEach( name => delete values[ name ] );
                    copy.converted[ system ] = values;
                } );
            }
        }
    }
    return copy;
};

// Keep lookups for the same term only. In particular a change of amount should
// not lose the plural forms or connector of its unit.
const keepForms = ( row, source, field, keys ) => {
    if ( ! source || row[ field ] !== source[ field ] ) { return; }
    for ( const key of keys ) {
        if ( has( source, key ) ) { row[ key ] = source[ key ]; }
    }
};

const keepLookups = ( row, source ) => {
    if ( ! source ) { return row; }
    const next = { ...row };
    keepForms( next, source, 'name', nameForms );
    keepForms( next, source, 'unit', unitForms );
    if ( row.converted && source.converted ) {
        next.converted = { ...row.converted };
        Object.keys( next.converted ).forEach( system => {
            const values = { ...next.converted[ system ] };
            keepForms( values, source.converted[ system ], 'unit', unitForms );
            next.converted[ system ] = values;
        } );
    }
    return next;
};

export function prepareRevision( data ) {
    const fields = { ...data };
    for ( const key of recipeFlags ) {
        if ( '0' === fields[ key ] ) { fields[ key ] = false; }
    }
    // On newer revisions these fields mirror only the first time. Discard them
    // before validation so a damaged list can't become an empty or partial one.
    if ( has( fields, 'custom_times' ) ) {
        delete fields.custom_time;
        delete fields.custom_time_zero;
        delete fields.custom_time_label;
    }
    // Never interpret an unreadable list as a request to delete its rows.
    for ( const key of [ ...lists, 'custom_times' ] ) {
        const invalidRow = row => ! row || typeof row !== 'object' || Array.isArray( row )
            || ( 'custom_times' === key && isEmptyCustomTime( row ) );
        if ( ! Array.isArray( fields[ key ] ) || fields[ key ].some( invalidRow ) ) {
            delete fields[ key ];
        }
    }
    for ( const key of [ 'tags', 'nutrition', 'custom_fields' ] ) {
        if ( ! fields[ key ] || 'object' !== typeof fields[ key ] ) { delete fields[ key ]; }
    }
    if ( fields.tags ) {
        fields.tags = { ...fields.tags };
        for ( const [ name, terms ] of Object.entries( fields.tags ) ) {
            if ( ! Array.isArray( terms ) || terms.some( term => ! term ) ) { delete fields.tags[ name ]; }
        }
    }
    if ( ! Array.isArray( fields.checks_set_aside ) ) { delete fields.checks_set_aside; }
    return ensureRowUids( withImportedCustomTimes( normalizeImportedServings( fields ) ) );
}

export const rowText = row => ! row ? '' : fullText( [ row.amount, row.unit, row.name, row.text, row.notes ].filter( Boolean ).join( ' ' ) );
const indexRows = rows => new Map( rows.map( row => [ String( row.uid ), row ] ) );
const stepNumbers = rows => new Map( rows.filter( row => 'instruction' === row.type ).map( ( row, i ) => [ String( row.uid ), i + 1 ] ) );

function compareRows( key, before, after, label, labels, changes ) {
    const from = before[ key ] || [];
    const to = after[ key ];
    const left = indexRows( from );
    const right = indexRows( to );
    const oldSteps = stepNumbers( from );
    const newSteps = stepNumbers( to );
    const staged = [];
    for ( const id of new Set( [ ...right.keys(), ...left.keys() ] ) ) {
        const a = left.get( id );
        const b = right.get( id );
        if ( a && b && isSameValue( comparableRow( a, key, 'global' === before.ingredient_links_type ), comparableRow( b, key, 'global' === after.ingredient_links_type ) ) ) {
            staged.push( a );
            continue;
        }
        let next = b;
        if ( b ) {
            if ( 'ingredients_flat' === key ) { next = keepLookups( b, a ); }
            if ( a && a.image_url && Number( a.image ) === Number( b.image ) ) {
                next = { ...next, image_url: a.image_url };
            }
            staged.push( next );
        }
        const step = newSteps.get( id ) || oldSteps.get( id );
        const detail = step ? labels.step + ' ' + step : fullText( ( b || a ).name );
        changes.push( {
            label: [ label, detail ].filter( Boolean ).join( ' · ' ),
            before: rowText( a ),
            after: rowText( b ),
            imageBefore: a && a.image_url,
            imageAfter: next && next.image_url,
        } );
    }
    const shared = ( from, to ) => [ ...from.keys() ].filter( id => to.has( id ) );
    if ( ! isSameValue( shared( left, right ), shared( right, left ) ) ) {
        changes.push( { label: label + ' · ' + labels.reordered, before: from.map( rowText ).join( '\n' ), after: to.map( rowText ).join( '\n' ) } );
    }
    return staged;
}

const join = values => values.map( fullText ).filter( Boolean ).join( ' ' );
const minutes = ( value, zero, labels ) => Number( value ) || flagOf( zero ) ? join( [ value || 0, labels.minutes ] ) : '';
const numberText = value => null == value || false === value ? '' : String( value );
// WordPress stores an unset serving count as zero. The editor uses an empty input.
const servingsAmount = value => 0 === Number( value ) ? '' : numberText( value );
export const servingsText = data => join( [ servingsAmount( data.servings ), data.servings_unit ] );
const numeric = [ 'prep_time', 'cook_time', 'total_time', 'servings_nutrition' ];

function sameField( name, a, b ) {
    if ( recipeFlags.includes( name ) ) { return flagOf( a ) === flagOf( b ); }
    if ( 'servings_unit_plural' === name ) { return ( a || '' ) === ( b || '' ); }
    if ( 'servings' === name ) { return servingsAmount( a ) === servingsAmount( b ); }
    if ( numeric.includes( name ) ) { return numberText( a ) === numberText( b ); }
    return isSameValue( a, b );
}

export function videoText( data ) {
    // Treat embeds as text only. Never insert an iframe or script into the editor.
    const embed = String( data.video_embed || '' );
    const source = embed.match( /\bsrc\s*=\s*["']([^"']+)["']/i );
    return source ? source[ 1 ] : fullText( embed ) || embed || fullText( data.video_url || data.video_id || '' );
}

function valueOf( data, key, { labels, authors = [], checks = {} } ) {
    switch ( key ) {
        case 'servings': return servingsText( data );
        case 'prep_time':
        case 'cook_time':
        case 'total_time': return minutes( data[ key ], data[ key + '_zero' ], labels );
        case 'custom_times': return ( data.custom_times || [] ).map( time => join( [ time.label, minutes( time.time, time.zero, labels ) ] ) ).join( ', ' );
        case 'author_display': {
            const option = authors.find( item => item.value === data.author_display );
            const name = option ? option.label : data.author_display;
            return 'custom' === ( option ? option.actual : data.author_display ) ? join( [ name, data.author_name, data.author_link, data.author_bio ] ) : fullText( name );
        }
        case 'image_id':
        case 'pin_image_id': return data[ key ] && ! data[ media[ key ] ] ? labels.unavailableImage : '';
        case 'video_id': return videoText( data );
        case 'checks_set_aside': return ( data.checks_set_aside || [] ).map( id => checks[ id ] || id ).join( ', ' );
        default: return fullText( data[ key ] );
    }
}

// An unset Premium field is false. Clearing it stores empty text or an empty image.
const emptyCustomField = value => null == value || false === value || '' === value || 0 === imageId( value );

function sameEntry( key, a, b ) {
    if ( 'tags' === key ) { return isSameValue( termKeys( a ), termKeys( b ) ); }
    if ( 'nutrition' === key ) { return numberText( a ) === numberText( b ); }
    if ( 'custom_fields' === key ) {
        if ( emptyCustomField( a ) && emptyCustomField( b ) ) { return true; }
        if ( null !== imageId( a ) || null !== imageId( b ) ) { return imageId( a ) === imageId( b ); }
    }
    return isSameValue( a, b );
}

function compareMap( key, before, after, label, options, changes, saved ) {
    const { labels, nutrients, customFields, categories = {} } = options;
    const names = { nutrition: nutrients, tags: categories, custom_fields: customFields }[ key ];
    const values = { ...before };
    const incoming = { ...after };
    if ( 'nutrition' === key ) {
        // WP omits empty facts from an otherwise complete nutrition map. The saver
        // needs explicit blanks. Preserve unknown add-on fields and absent maps.
        for ( const name of Object.keys( values ) ) {
            if ( has( nutrients, name ) && ! has( incoming, name ) ) { incoming[ name ] = ''; }
        }
    }
    const show = value => {
        if ( Array.isArray( value ) ) { return value.map( termText ).filter( Boolean ).join( ', ' ); }
        return imageId( value ) && ! value.url ? labels.unavailableImage : fullText( value );
    };
    for ( const [ name, value ] of Object.entries( incoming ) ) {
        const was = values[ name ];
        if ( sameEntry( key, was, value ) ) { continue; }
        changes.push( {
            label: label + ' · ' + ( names[ name ] || name ),
            before: show( was ),
            after: show( value ),
            imageBefore: was && was.url,
            imageAfter: value && value.url,
        } );
        values[ name ] = value;
    }
    // Reverting an unsaved addition should restore the saved map exactly, with
    // neither a new blank nutrient nor historical copies of live term metadata.
    if ( saved && Object.keys( { ...values, ...saved } ).every( name => sameEntry( key, values[ name ], saved[ name ] ) ) ) {
        return saved;
    }
    return values;
}

export function compareRevision( recipe, snapshot, options, saved = null ) {
    const { labels } = options;
    const before = withoutCustomTimeUids( withoutDisplayCaches( recipe ) );
    const after = withoutCustomTimeUids( withoutDisplayCaches( { ...recipe, ...snapshot } ) );
    const changes = [];
    const sections = [];
    const patch = {};
    for ( const field of fields ) {
        const key = field.keys[ 0 ];
        const image = media[ key ];
        const sameAttachment = image && Number( before[ key ] || 0 ) === Number( after[ key ] || 0 );
        const changed = field.keys.filter( name => {
            if ( ! has( snapshot, name ) ) { return false; }
            if ( sameAttachment && [ key, image, 'video_url', 'image_dimensions' ].includes( name ) ) { return false; }
            return ! sameField( name, before[ name ], after[ name ] );
        } );
        if ( ! changed.length ) { continue; }
        const label = labels[ 'function' === typeof field.label ? field.label( after ) : field.label ];
        const start = changes.length;
        if ( lists.includes( key ) ) {
            const rows = compareRows( key, before, after, label, labels, changes );
            if ( changes.length > start ) {
                // A return to the saved list must also restore its lookup data, including
                // rows deleted in this session. Keep the editor clean in that case.
                const original = saved && saved[ key ];
                const matches = original && original.length === rows.length && rows.every( ( row, i ) => isSameValue(
                    comparableRow( row, key, 'global' === after.ingredient_links_type ),
                    comparableRow( original[ i ], key, 'global' === saved.ingredient_links_type )
                ) );
                patch[ key ] = matches ? original : rows;
            }
        } else if ( [ 'tags', 'nutrition', 'custom_fields' ].includes( key ) ) {
            if ( changed.includes( key ) ) {
                const values = compareMap( key, before[ key ], after[ key ], label, options, changes, saved && saved[ key ] );
                if ( changes.length > start ) { patch[ key ] = values; }
            }
            if ( changed.includes( 'servings_nutrition' ) ) {
                changes.push( { label: labels.nutritionServings, before: fullText( before.servings_nutrition ), after: fullText( after.servings_nutrition ) } );
                patch.servings_nutrition = snapshot.servings_nutrition;
            }
        } else {
            changes.push( {
                label,
                before: valueOf( before, key, options ),
                after: valueOf( after, key, options ),
                imageBefore: image && Number( before[ key ] ) > 0 && before[ image ],
                imageAfter: image && Number( after[ key ] ) > 0 && after[ image ],
            } );
            // Toggling "0 min" also writes numeric 0 over WordPress's '0'.
            // Restore the saved minutes along with the flag when both mean zero.
            if ( saved && changed.includes( key + '_zero' ) && has( snapshot, key )
                && has( saved, key ) && sameField( key, saved[ key ], snapshot[ key ] ) ) {
                patch[ key ] = saved[ key ];
            }
            for ( const name of changed ) {
                // Keep the saved representation when undoing a draft. A legacy
                // '0' flag would turn a control on in JS, even though PHP reads it as off.
                const value = saved && has( saved, name ) && sameField( name, saved[ name ], snapshot[ name ] )
                    ? saved[ name ] : snapshot[ name ];
                patch[ name ] = recipeFlags.includes( name ) && '0' === value ? false : value;
            }
        }
        if ( changes.length > start ) { sections.push( label ); }
    }
    return { changes, fields: retainDisplayCaches( patch, recipe ), summary: sections.join( ', ' ) };
}
