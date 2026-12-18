/**
 * Times as text (docs/plans/archive/20.0.0-recipe-modal.md, section 20, items 20 and 21). A time is
 * typed freely and saved as minutes, as before; these functions read what was typed and
 * write a time back the way the field shows it.
 *
 * Pure functions: the translated unit names are passed in.
 */

const UNIT_MINUTES = { d: 24 * 60, h: 60, m: 1 };

// What people type, next to the translated names the caller adds.
const UNIT_WORDS = {
    d: [ 'd', 'day', 'days' ],
    h: [ 'h', 'hr', 'hrs', 'hour', 'hours' ],
    m: [ 'm', 'min', 'mins', 'minute', 'minutes' ],
};

const getUnit = ( word, words ) => [ 'd', 'h', 'm' ].find( ( unit ) => UNIT_WORDS[ unit ].includes( word ) || ( words[ unit ] || [] ).includes( word ) );

/**
 * Read a typed time.
 *
 * A bare number is minutes. "1:30" is hours and minutes. Otherwise numbers followed by a
 * unit, in any order and with or without spaces: "1h30", "1 hr 30 min", "1.5 h", "2 days".
 * A bare number after hours is minutes ("1h30").
 *
 * @param {string} text  What was typed.
 * @param {Object} words Extra unit names, lower case: { d: [], h: [], m: [] }.
 * @return {number|null} Whole minutes, or null when the text isn't a time. Empty text isn't one.
 */
export const parseTime = ( text, words = {} ) => {
    const value = `${ text }`.trim().toLowerCase().replace( /(\d),(\d)/g, '$1.$2' );

    if ( /^\d+(\.\d+)?$/.test( value ) ) {
        return Math.round( parseFloat( value ) );
    }

    const clock = value.match( /^(\d+):([0-5]?\d)$/ );
    if ( clock ) {
        return ( 60 * parseInt( clock[ 1 ] ) ) + parseInt( clock[ 2 ] );
    }

    let rest = value;
    let total = 0;
    let lastUnit = null;

    while ( rest ) {
        const part = rest.match( /^(\d+(?:\.\d+)?)\s*([^\d\s,&+]*)\s*(?:,|&|\+|and\b)?\s*/ );
        if ( ! part ) {
            return null;
        }

        const word = part[ 2 ].replace( /\.$/, '' );
        const unit = word ? getUnit( word, words ) : ( 'h' === lastUnit ? 'm' : null );
        if ( ! unit ) {
            return null;
        }

        total += parseFloat( part[ 1 ] ) * UNIT_MINUTES[ unit ];
        lastUnit = unit;
        rest = rest.slice( part[ 0 ].length );
    }

    return null === lastUnit ? null : Math.round( total );
};

/**
 * Write a time the way the field shows it: "1 hr 30 min", "45 min", "2 days 3 hr".
 *
 * @param {number}  minutes Minutes.
 * @param {Object}  labels  Unit names: { day, days, hr, min }.
 * @param {boolean} useDays Whether 24 hours and more are written with days.
 * @return {string}
 */
export const formatTime = ( minutes, labels, useDays = false ) => {
    const total = Math.max( 0, parseInt( minutes ) || 0 );
    const days = useDays ? Math.floor( total / UNIT_MINUTES.d ) : 0;
    const hours = Math.floor( ( total - ( days * UNIT_MINUTES.d ) ) / 60 );
    const rest = total % 60;
    const parts = [];

    if ( days ) {
        parts.push( `${ days } ${ 1 === days ? labels.day : labels.days }` );
    }
    if ( hours ) {
        parts.push( `${ hours } ${ labels.hr }` );
    }
    if ( rest || ! parts.length ) {
        parts.push( `${ rest } ${ labels.min }` );
    }

    return parts.join( ' ' );
};

const minutesOf = ( value ) => Math.max( 0, parseInt( value ) || 0 );

// Whether a stored flag is on, as the site reads it: "", "0" and false are off.
export const flagOf = ( value ) => !! value && '0' !== value;

/**
 * A field's new value, or the value the recipe has when they're the same: a value is kept with
 * the type it was loaded with ("20" stays "20", not 20), so an unchanged field is no change.
 *
 * @param {Object}   recipe    Recipe before the change.
 * @param {string}   key       Field.
 * @param {mixed}    value     New value.
 * @param {Function} normalize What the value means, like minutesOf().
 * @return {mixed}
 */
const keepLoaded = ( recipe, key, value, normalize ) => (
    recipe && Object.prototype.hasOwnProperty.call( recipe, key ) && normalize( recipe[ key ] ) === normalize( value ) ? recipe[ key ] : value
);

/**
 * Whether a custom time has nothing in it: no label, no time and not shown as zero. The site
 * drops those when it saves.
 *
 * @param {Object} customTime { label, time, zero }.
 * @return {boolean}
 */
export const isEmptyCustomTime = ( customTime ) => ! String( customTime.label || '' ).trim() && 0 === minutesOf( customTime.time ) && ! customTime.zero;

/**
 * The custom times of a recipe, in order. A recipe from before 20.0.0 has only the single
 * custom time fields, which are its first one.
 *
 * @param {Object} recipe Recipe.
 * @return {Array} { label, time, zero } for each.
 */
export const getCustomTimes = ( recipe ) => {
    if ( Array.isArray( recipe.custom_times ) ) {
        return recipe.custom_times;
    }

    const single = { label: recipe.custom_time_label || '', time: minutesOf( recipe.custom_time ), zero: flagOf( recipe.custom_time_zero ) };
    return isEmptyCustomTime( single ) ? [] : [ single ];
};

/**
 * An import or restore with the single custom time fields and no list, like a backup from
 * before 20.0.0: those fields describe all of its custom times, one or none, so they replace
 * the list instead of only its first entry.
 *
 *
 * A recipe read from text is no complete copy: it names a custom time when it found one and
 * fills in an empty one otherwise, which its review doesn't show. With `emptyKeeps` such an
 * empty custom time changes nothing, so the custom times already entered stay.
 *
 * @param {Object}  fields             Imported fields.
 * @param {Object}  options            Options.
 * @param {boolean} options.emptyKeeps Whether empty custom time fields leave the recipe's custom times alone.
 * @return {Object} The same fields when they have a list or no custom time fields, else a copy with the list.
 */
export const withImportedCustomTimes = ( fields, { emptyKeeps = false } = {} ) => {
    if ( ! fields || 'object' !== typeof fields || Array.isArray( fields.custom_times ) ) {
        return fields;
    }

    const singleKeys = [ 'custom_time', 'custom_time_zero', 'custom_time_label' ];
    if ( ! singleKeys.some( ( key ) => Object.prototype.hasOwnProperty.call( fields, key ) ) ) {
        return fields;
    }

    const customTimes = getCustomTimes( { ...fields, custom_times: undefined } );

    if ( emptyKeeps && ! customTimes.length ) {
        const rest = { ...fields };
        singleKeys.forEach( ( key ) => delete rest[ key ] );
        return rest;
    }

    return { ...fields, custom_times: customTimes };
};

/*
 * Custom times have an id in the editor only, `uid`, so a row keeps what is typed in it while
 * rows before it are removed, also through undo and redo. The site never stores it: its
 * sanitizer keeps only label, time and zero, and the editor leaves it out of what it saves and
 * of every comparison (withoutCustomTimeUids()). Ids are unique on the page, never reused.
 */
let lastCustomTimeUid = 0;

/**
 * A new id for a custom time in the editor.
 *
 * @return {number}
 */
export const nextCustomTimeUid = () => {
    lastCustomTimeUid += 1;
    return lastCustomTimeUid;
};

const hasCustomTimeUid = ( customTime ) => Number.isSafeInteger( customTime.uid ) && 0 < customTime.uid;

/**
 * Custom times that each have an id of their own (see nextCustomTimeUid()).
 *
 * @param {Array} customTimes Custom times.
 * @return {Array} The same list when every entry has a unique id, else a copy.
 */
export const withCustomTimeUids = ( customTimes ) => {
    if ( ! Array.isArray( customTimes ) ) {
        return customTimes;
    }

    // Ids that came with the list, from a backup or an undo step, are never handed out again.
    customTimes.forEach( ( customTime ) => {
        if ( customTime && hasCustomTimeUid( customTime ) && customTime.uid > lastCustomTimeUid ) {
            lastCustomTimeUid = customTime.uid;
        }
    } );

    const seen = new Set();
    let changed = false;
    const result = customTimes.map( ( customTime ) => {
        if ( ! customTime || 'object' !== typeof customTime ) {
            return customTime;
        }

        if ( hasCustomTimeUid( customTime ) && ! seen.has( customTime.uid ) ) {
            seen.add( customTime.uid );
            return customTime;
        }

        changed = true;
        return { ...customTime, uid: nextCustomTimeUid() };
    } );

    return changed ? result : customTimes;
};

/**
 * A change with an id for each of its custom times (see nextCustomTimeUid()).
 *
 * @param {Object} changes Changed fields.
 * @return {Object} The same changes when they have no custom times without one, else a copy.
 */
export const withNewCustomTimeUids = ( changes ) => {
    if ( ! changes || 'object' !== typeof changes || ! Array.isArray( changes.custom_times ) ) {
        return changes;
    }

    const customTimes = withCustomTimeUids( changes.custom_times );
    return customTimes === changes.custom_times ? changes : { ...changes, custom_times: customTimes };
};

/**
 * A complete recipe, as loaded or restored, with its list of custom times and their ids. A
 * recipe from before 20.0.0, like an older revision, has every custom time in the single
 * fields: that becomes its whole list, so saving it replaces the list on the site.
 *
 * @param {Object} recipe Complete recipe.
 * @return {Object} The same recipe when it has both already, else a copy.
 */
export const withAllCustomTimes = ( recipe ) => {
    if ( ! recipe || 'object' !== typeof recipe ) {
        return recipe;
    }

    const customTimes = withCustomTimeUids( Array.isArray( recipe.custom_times ) ? recipe.custom_times : getCustomTimes( recipe ) );
    return customTimes === recipe.custom_times ? recipe : { ...recipe, custom_times: customTimes };
};

const withoutUidsCache = new WeakMap();

/**
 * The recipe without the editor's ids of its custom times: what is saved and compared.
 *
 * @param {Object} recipe Recipe.
 * @return {Object} The same recipe when it has none, else a copy.
 */
export const withoutCustomTimeUids = ( recipe ) => {
    if ( ! recipe || 'object' !== typeof recipe || ! Array.isArray( recipe.custom_times ) ) {
        return recipe;
    }
    if ( withoutUidsCache.has( recipe ) ) {
        return withoutUidsCache.get( recipe );
    }

    let result = recipe;
    if ( recipe.custom_times.some( ( customTime ) => customTime && 'object' === typeof customTime && Object.prototype.hasOwnProperty.call( customTime, 'uid' ) ) ) {
        result = {
            ...recipe,
            custom_times: recipe.custom_times.map( ( customTime ) => {
                if ( ! customTime || 'object' !== typeof customTime || ! Object.prototype.hasOwnProperty.call( customTime, 'uid' ) ) {
                    return customTime;
                }
                const { uid, ...rest } = customTime; // eslint-disable-line no-unused-vars
                return rest;
            } ),
        };
    }

    withoutUidsCache.set( recipe, result );
    return result;
};

/**
 * A change to the recipe with its custom times in step: a new list also sets the single custom
 * time fields to its first entry, and a change of only those fields (an add-on) changes the
 * first entry, keeping later ones, as the site does when it saves them. Imports and restores
 * bring the whole list instead, see withImportedCustomTimes().
 *
 * Values that stay the same keep the type the recipe has, see keepLoaded().
 *
 * @param {Object} recipe  Recipe before the change.
 * @param {Object} changes Changed fields.
 * @return {Object} The changes, with both kept in step when either is in them.
 */
export const withCustomTimes = ( recipe, changes ) => {
    if ( ! changes || 'object' !== typeof changes ) {
        return changes;
    }

    let customTimes = changes.custom_times;

    if ( ! Array.isArray( customTimes ) ) {
        const singleKeys = [ 'custom_time', 'custom_time_zero', 'custom_time_label' ].filter( ( key ) => Object.prototype.hasOwnProperty.call( changes, key ) );

        if ( ! singleKeys.length ) {
            return changes;
        }

        const [ first = { label: '', time: 0, zero: false }, ...rest ] = getCustomTimes( recipe || {} );
        const changed = {
            ...first,
            label: singleKeys.includes( 'custom_time_label' ) ? keepLoaded( first, 'label', changes.custom_time_label || '', String ) : first.label,
            time: singleKeys.includes( 'custom_time' ) ? keepLoaded( first, 'time', minutesOf( changes.custom_time ), minutesOf ) : first.time,
            zero: singleKeys.includes( 'custom_time_zero' ) ? keepLoaded( first, 'zero', flagOf( changes.custom_time_zero ), flagOf ) : first.zero,
        };
        customTimes = isEmptyCustomTime( changed ) ? rest : [ changed, ...rest ];
    }

    const first = customTimes[ 0 ] || { label: '', time: 0, zero: false };

    return {
        ...changes,
        custom_times: customTimes,
        custom_time: keepLoaded( recipe, 'custom_time', minutesOf( first.time ), minutesOf ),
        custom_time_zero: keepLoaded( recipe, 'custom_time_zero', flagOf( first.zero ), flagOf ),
        custom_time_label: keepLoaded( recipe, 'custom_time_label', first.label || '', ( value ) => String( value || '' ) ),
    };
};

/**
 * The sum of prep, cook and every custom time.
 *
 * @param {Object} recipe Recipe.
 * @return {number} Minutes.
 */
export const getTimesSum = ( recipe ) => minutesOf( recipe.prep_time ) + minutesOf( recipe.cook_time ) + getCustomTimes( recipe ).reduce( ( sum, customTime ) => sum + minutesOf( customTime.time ), 0 );

/**
 * The total a change to another time leads to. While the total equals the sum (both empty
 * included) it follows the sum; a total that was typed differs from it and is never changed,
 * and neither is a total that was emptied while the other times add up to something.
 *
 * @param {Object}  recipe  Recipe before the change.
 * @param {Object}  changes Changed time fields, like { prep_time: 20 }.
 * @param {boolean} auto    Whether the total adds up by itself.
 * @return {Object} The changes, with total_time when it follows.
 */
export const withFollowingTotal = ( recipe, changes, auto = true ) => {
    const total = Math.max( 0, parseInt( recipe.total_time ) || 0 );

    if ( ! auto || total !== getTimesSum( recipe ) ) {
        return changes;
    }

    // An unchanged total keeps the type it was loaded with (keepLoaded()).
    return { ...changes, total_time: keepLoaded( recipe, 'total_time', getTimesSum( { ...recipe, ...changes } ), minutesOf ) };
};
