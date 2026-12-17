/**
 * A copy of the unsaved changes in the browser (localStorage), so a crash, a reload by accident
 * or an expired login does not lose them. Pure rules here; page/Recovery.js reads and writes.
 *
 * The copy: { version: 1, edits: { id: { value, time, base } } }, time in ms when the value was set,
 * base the saved value the edit was made against (put back as the edit's save base, so a save
 * after someone else changed the setting meanwhile runs into the normal conflict window).
 * Keys and passwords are never in it, in any form; an edit whose value holds a key staged on the
 * page is left out too.
 */

export const RECOVERY_VERSION = 1;
export const RECOVERY_MAX_AGE = 24 * 60 * 60 * 1000;

/**
 * The storage key: one copy per site and user (several sites can share a browser origin).
 *
 * @param {Object} site { url, blog, user }.
 * @return {string}
 */
export const recoveryKey = ( site ) => `wprm-settings-unsaved:${ String( site.url || '' ).replace( /\/+$/, '' ) }:${ site.blog || 1 }:${ site.user || 0 }`;

/**
 * Which unsaved changes were typed on the page, per setting, after an edit: a plain edit (no
 * origin, or the page's own) marks its settings, a Restore or Reset unmarks them. Other
 * settings keep their mark, so a Restore of one setting does not stop the copy of the others.
 *
 * @param {Object} typed   id => true.
 * @param {Object} changes id => value of this edit.
 * @param {Object} origin  The edit's origin ({ source }), if any.
 * @return {Object} New id => true.
 */
export const typedAfterEdit = ( typed, changes, origin ) => {
    const plain = ! origin || 'page' === origin.source;
    const next = { ...typed };
    Object.keys( changes ).forEach( ( id ) => {
        if ( plain ) {
            next[ id ] = true;
        } else {
            delete next[ id ];
        }
    } );
    return next;
};

/**
 * The values unsaved changes are based on, after some changes were removed (Undo, Discard,
 * typing the saved value back). A recovered change brings the saved value it was made against,
 * so a save still notices what someone else changed since. That base belongs to the recovered
 * change alone: once the change is gone, the setting is based on the value this page loaded
 * again, so a fresh change to it is not reported as a conflict.
 *
 * @param {Object} base  id => value the changes are based on.
 * @param {Object} saved id => saved value as this page knows it.
 * @param {Object} edits id => unsaved value, after the removal.
 * @param {Array}  ids   Settings whose change may have been removed.
 * @return {Object} New id => base (the same object when nothing changes).
 */
export const baseAfterRemoval = ( base, saved, edits, ids ) => {
    const has = ( object, id ) => Object.prototype.hasOwnProperty.call( object, id );
    let next = base;
    ids.forEach( ( id ) => {
        // Still pending: its base stays.
        if ( has( edits, id ) ) {
            return;
        }
        const known = has( saved, id );
        const asLoaded = known ? has( base, id ) && base[ id ] === saved[ id ] : ! has( base, id );
        if ( asLoaded ) {
            return;
        }
        next = next === base ? { ...base } : next;
        if ( known ) {
            next[ id ] = saved[ id ];
        } else {
            delete next[ id ];
        }
    } );
    return next;
};

/**
 * Whether a value holds one of these texts: as a string, or anywhere inside a nested value
 * (keys included).
 *
 * @param {*}     value Value.
 * @param {Array} texts Non-empty strings.
 * @return {boolean}
 */
export const holdsText = ( value, texts ) => {
    if ( ! texts.length || null === value || undefined === value ) {
        return false;
    }
    if ( 'object' === typeof value ) {
        return Object.keys( value ).some( ( key ) => holdsText( key, texts ) || holdsText( value[ key ], texts ) );
    }
    const text = String( value );
    return texts.some( ( secret ) => text.includes( secret ) );
};

/**
 * The copy to keep for these unsaved changes.
 *
 * @param {Object}   edits    Unsaved changes, id => value (only the plain typed ones).
 * @param {Object}   previous The copy kept so far (its times stay for values that did not change).
 * @param {Object}   options  {
 *     now,
 *     secret: id => bool,
 *     base:   id => saved value the edit is made against,
 *     staged: values of keys staged on the page now (an edit holding one is left out),
 *     keep:   { id: { value, time, base } } entries to keep besides the edits,
 * }
 * @return {Object|null} The copy, or null when there is nothing to keep.
 */
export const recoveryCopy = ( edits, previous, { now, secret, base = () => null, staged = [], keep = {} } ) => {
    const before = previous && previous.edits ? previous.edits : {};
    const texts = staged.filter( ( text ) => 'string' === typeof text && '' !== text.trim() );
    const entries = {};
    Object.entries( keep ).forEach( ( [ id, entry ] ) => {
        if ( ! secret( id ) && ! holdsText( entry.value, texts ) ) {
            entries[ id ] = entry;
        }
    } );
    Object.entries( edits ).forEach( ( [ id, value ] ) => {
        if ( secret( id ) || holdsText( value, texts ) ) {
            return;
        }
        const same = before[ id ] && JSON.stringify( before[ id ].value ) === JSON.stringify( value );
        const against = base( id );
        entries[ id ] = { value, time: same ? before[ id ].time : now, base: undefined === against ? null : against };
    } );
    return Object.keys( entries ).length ? { version: RECOVERY_VERSION, edits: entries } : null;
};

/**
 * What a stored copy can offer now: entries younger than a day, for settings that still exist and
 * this edition includes, that are not keys, whose value differs from the saved one and that know
 * the saved value they were made against (a copy without it, from before that was kept, is
 * dropped: without it a save could overwrite someone else's save without asking).
 *
 * @param {Object} copy    Stored copy (parsed).
 * @param {Object} options { now, saved, known: id => bool, included: id => bool, secret: id => bool, same: ( a, b ) => bool }.
 * @return {Object} { edits: id => value, base: id => saved value it was made against, entries: id => { value, time, base }, newest } (empty edits: offer nothing).
 */
export const recoveryOffer = ( copy, { now, saved, known, included, secret, same } ) => {
    const result = { edits: {}, base: {}, entries: {}, newest: 0 };
    if ( ! copy || RECOVERY_VERSION !== copy.version || ! copy.edits || 'object' !== typeof copy.edits ) {
        return result;
    }
    Object.entries( copy.edits ).forEach( ( [ id, entry ] ) => {
        if ( ! entry || 'object' !== typeof entry || ! Object.prototype.hasOwnProperty.call( entry, 'value' ) || ! Object.prototype.hasOwnProperty.call( entry, 'base' ) ) {
            return;
        }
        const time = Number( entry.time ) || 0;
        if ( now - time > RECOVERY_MAX_AGE || time > now + 60000 ) {
            return;
        }
        if ( secret( id ) || ! known( id ) || ! included( id ) ) {
            return;
        }
        if ( same( entry.value, saved[ id ] ) ) {
            return;
        }
        result.edits[ id ] = entry.value;
        result.base[ id ] = entry.base;
        result.entries[ id ] = { value: entry.value, time, base: entry.base };
        result.newest = Math.max( result.newest, time );
    } );
    return result;
};

/**
 * "10 minutes ago" and the like, for the strip.
 *
 * @param {number} then Time in ms.
 * @param {number} now  Time in ms.
 * @return {Object} { unit: now|minutes|hours, count }
 */
export const ageOf = ( then, now ) => {
    const minutes = Math.max( 0, Math.floor( ( now - then ) / 60000 ) );
    if ( minutes < 1 ) {
        return { unit: 'now', count: 0 };
    }
    if ( minutes < 60 ) {
        return { unit: 'minutes', count: minutes };
    }
    return { unit: 'hours', count: Math.floor( minutes / 60 ) };
};
