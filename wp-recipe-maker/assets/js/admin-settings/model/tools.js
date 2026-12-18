/**
 * "Different from defaults", History restore, export and import selection, and conflicts
 * (docs/plans/archive/20.0.0-settings-page.md, sections 3.8 and 3.9). Pure functions.
 */
import { chapterRows } from './chapters';
import { gateLock } from './dependencies';
import { formatValue, sameValue } from './values';

/**
 * Whether the site's edition includes a row: its own edition, and (with gating) not waiting for
 * a setting of a higher edition (round 3, see gateLock()).
 *
 * @param {Object} row    Built row.
 * @param {Object} addons { premium, pro, elite }.
 * @param {Object} gating { gates (from buildChapters()), values (saved values) }, optional.
 * @return {boolean}
 */
export const editionIncludes = ( row, addons = {}, gating = null ) => {
    if ( row && row.required && ! addons[ row.required ] ) {
        return false;
    }
    const gate = row && row.id && gating && gating.gates ? gating.gates[ row.id ] : null;
    return ! gate || ! gateLock( gate.dependency, gating.values || {}, addons, gating.gates, new Set( [ row.id ] ) );
};

/**
 * Settings that differ from their defaults, by chapter, in rail order. A setting of a higher
 * edition that still has a value from before is listed as inactive: kept, without actions.
 *
 * @param {Array}  chapters Built chapters in rail order (available ones, add-ons, with an upgrade).
 * @param {Object} values   Values as shown (saved + unsaved).
 * @param {Object} defaults Default values (wprm_settings.defaults).
 * @param {Object} options  { secrets: Set of key ids, addons, gates }; with gates, values are the saved values.
 * @return {Array} [ { chapter, rows: [ { row, value, default, inactive } ] } ]
 */
export const differentFromDefaults = ( chapters, values, defaults, options = {} ) => {
    const secrets = options.secrets || new Set();
    const addons = options.addons || { premium: true, pro: true, elite: true };
    const defaultOf = ( row ) => ( Object.prototype.hasOwnProperty.call( defaults, row.id ) ? defaults[ row.id ] : row.default );
    return chapters.map( ( chapter ) => ( {
        chapter,
        rows: chapterRows( chapter )
            .filter( ( row ) => 'setting' === row.kind && row.id && ! secrets.has( row.id ) )
            .filter( ( row ) => undefined !== defaultOf( row ) && Object.prototype.hasOwnProperty.call( values, row.id ) )
            .filter( ( row ) => ! sameValue( values[ row.id ], defaultOf( row ) ) )
            .map( ( row ) => ( { row, value: values[ row.id ], default: defaultOf( row ), inactive: ! editionIncludes( row, addons, { gates: options.gates, values } ) } ) ),
    } ) ).filter( ( group ) => group.rows.length );
};

/**
 * The list as plain text, for "Copy for support".
 *
 * @param {Array}  groups  From differentFromDefaults().
 * @param {Object} context { title, site, version }.
 * @return {string}
 */
export const supportText = ( groups, context = {} ) => {
    const lines = [];
    if ( context.title ) {
        lines.push( context.title );
    }
    if ( context.site || context.version ) {
        lines.push( [ context.site, context.version ].filter( Boolean ).join( ' · ' ) );
    }
    groups.forEach( ( group ) => {
        lines.push( '' );
        lines.push( `${ group.chapter.name } (${ group.rows.length })` );
        group.rows.forEach( ( item ) => {
            lines.push( `- ${ item.row.name || item.row.id } [${ item.row.id }]: ${ formatValue( item.row, item.default, { max: 80 } ) } → ${ formatValue( item.row, item.value, { max: 80 } ) }` );
        } );
    } );
    return lines.join( '\n' );
};

/**
 * Edits that put every setting of a list back to its default.
 *
 * @param {Array}  rows     Rows.
 * @param {Object} defaults Defaults (what "Reset" sets: wprm_settings.defaults).
 * @return {Object} id => default
 */
export const resetEdits = ( rows, defaults ) => {
    const edits = {};
    rows.forEach( ( row ) => {
        if ( row.id && Object.prototype.hasOwnProperty.call( defaults, row.id ) ) {
            edits[ row.id ] = defaults[ row.id ];
        }
    } );
    return edits;
};

/**
 * What "Reset all settings" would do, from what the page would save (saved values and unsaved
 * edits together):
 *
 * - items:   saved settings that differ from their default, with the unsaved edit that is
 *            dropped for them, if any;
 * - dropped: unsaved edits of settings whose saved value is the default already, which the reset
 *            drops;
 * - changes: the edits that leave every one of these rows at its default, to apply with
 *            applyEdits() (a row whose saved value is the default loses its edit there).
 *
 * @param {Array}  rows     Rows a reset may change.
 * @param {Object} saved    Saved values.
 * @param {Object} edits    Unsaved changes.
 * @param {Object} defaults Defaults.
 * @return {Object} { items: [ { row, from, to, edit } ], dropped: [ { row, edit, to } ], changes, count }
 */
export const resetPlan = ( rows, saved, edits, defaults ) => {
    const items = [];
    const dropped = [];
    const changes = {};
    rows.forEach( ( row ) => {
        if ( ! row.id || ! Object.prototype.hasOwnProperty.call( defaults, row.id ) || Object.prototype.hasOwnProperty.call( changes, row.id ) ) {
            return;
        }
        const to = defaults[ row.id ];
        const edited = Object.prototype.hasOwnProperty.call( edits, row.id );
        changes[ row.id ] = to;
        if ( ! sameValue( saved[ row.id ], to ) ) {
            items.push( { row, from: saved[ row.id ], to, edit: edited && ! sameValue( edits[ row.id ], to ) ? edits[ row.id ] : undefined } );
        } else if ( edited && ! sameValue( edits[ row.id ], to ) ) {
            dropped.push( { row, edit: edits[ row.id ], to } );
        }
    } );
    return { items, dropped, changes, count: items.length + dropped.length };
};

/**
 * Edits that restore the values from before a History entry. Keys, values History did not keep
 * and settings this edition does not include are never put back.
 *
 * @param {Object}   entry    History entry { changes: [ { id, before, secret, restorable } ] }.
 * @param {string}   onlyId   Restore only this setting.
 * @param {Function} included id => whether the edition includes the setting.
 * @return {Object} id => value before
 */
export const restoreEdits = ( entry, onlyId = false, included = () => true ) => {
    const edits = {};
    ( entry && entry.changes ? entry.changes : [] ).forEach( ( change ) => {
        if ( change.secret || false === change.restorable || change.unclassified || ! Object.prototype.hasOwnProperty.call( change, 'before' ) ) {
            return;
        }
        if ( onlyId && change.id !== onlyId ) {
            return;
        }
        if ( ! included( change.id ) ) {
            return;
        }
        edits[ change.id ] = undefined === change.before ? null : change.before;
    } );
    return edits;
};

/**
 * The settings file to download. Same format as the export on the Tools page, so either imports.
 *
 * @param {Object} values   Saved values.
 * @param {Object} options  { scope: all|changed|chapters, chapters: built chapters to include, defaults, secrets: Set, version, site }.
 * @return {Object} { version, exported_at, site_url, scope, settings }
 */
export const buildExport = ( values, options = {} ) => {
    const secrets = options.secrets || new Set();
    const defaults = options.defaults || {};
    let ids = Object.keys( values );

    if ( 'chapters' === options.scope ) {
        const allowed = new Set( ( options.chapters || [] ).flatMap( ( chapter ) => chapterRows( chapter ).map( ( row ) => row.id ).filter( Boolean ) ) );
        ids = ids.filter( ( id ) => allowed.has( id ) );
    }
    if ( 'changed' === options.scope ) {
        ids = ids.filter( ( id ) => Object.prototype.hasOwnProperty.call( defaults, id ) && ! sameValue( values[ id ], defaults[ id ] ) );
    }

    // Keys and what wprm_settings_export_exclusions leaves out, as the import never takes them.
    const excluded = options.excluded || new Set();
    const settings = {};
    ids.filter( ( id ) => ! secrets.has( id ) && ! excluded.has( id ) ).forEach( ( id ) => {
        settings[ id ] = values[ id ];
    } );

    return {
        version: options.version || '',
        exported_at: options.now || new Date().toISOString(),
        site_url: options.site || '',
        scope: options.scope || 'all',
        settings,
    };
};

/**
 * Read a settings file.
 *
 * @param {string} text File contents.
 * @return {Object} { settings } or { error }
 */
export const parseSettingsFile = ( text ) => {
    let data;
    try {
        data = JSON.parse( text );
    } catch ( e ) {
        return { error: 'json' };
    }
    if ( ! data || 'object' !== typeof data || ! data.settings || 'object' !== typeof data.settings || Array.isArray( data.settings ) ) {
        return { error: 'format' };
    }
    return { settings: data.settings, version: data.version || '', site: data.site_url || '' };
};

/**
 * What an import applies: the ticked changes, and the choice made for values that cannot be
 * copied as they are.
 *
 * @param {Object} preview  From the import-preview route: { changes: [ { id, incoming } ], choices: [ { id, incoming, keep } ] }.
 * @param {Set}    unticked Ids the person unticked.
 * @param {Object} choices  id => value chosen for a "needs a choice" line (undefined = keep this site's value).
 * @return {Object} id => value
 */
export const importSelection = ( preview, unticked = new Set(), choices = {} ) => {
    const selected = {};
    ( preview.changes || [] ).forEach( ( change ) => {
        if ( ! unticked.has( change.id ) ) {
            selected[ change.id ] = change.incoming;
        }
    } );
    ( preview.choices || [] ).forEach( ( choice ) => {
        if ( Object.prototype.hasOwnProperty.call( choices, choice.id ) && undefined !== choices[ choice.id ] ) {
            selected[ choice.id ] = choices[ choice.id ];
        }
    } );
    return selected;
};

/**
 * An import preview read again (after a refusal, a failure or a write with no answer): what the
 * person chose stays chosen (R3-1). A line they unticked stays unticked, a replacement choice
 * stays, and the value each line was reviewed against stays its base, so a change made meanwhile
 * comes back as a conflict instead of being overwritten. Lines that are new since the first look
 * start unticked and are named, so nothing is applied that the person did not choose.
 *
 * @param {Object} state   { reviewed: id => value seen, unticked: Set, choices: id => value, first: bool }.
 * @param {Object} preview { changes: [ { id, current } ], choices: [ { id, current } ] }.
 * @return {Object} { reviewed, unticked, choices, fresh: Set of new ids }
 */
export const carryImportChoices = ( state, preview ) => {
    const reviewed = { ...( state.reviewed || {} ) };
    const fresh = new Set();
    const changes = preview.changes || [];
    const choiceItems = preview.choices || [];
    [ ...changes, ...choiceItems ].forEach( ( item ) => {
        if ( ! Object.prototype.hasOwnProperty.call( reviewed, item.id ) ) {
            reviewed[ item.id ] = item.current;
            if ( ! state.first ) {
                fresh.add( item.id );
            }
        }
    } );
    const unticked = new Set( state.unticked || [] );
    changes.forEach( ( change ) => {
        if ( fresh.has( change.id ) ) {
            unticked.add( change.id );
        }
    } );
    const choices = {};
    choiceItems.forEach( ( choice ) => {
        if ( state.choices && Object.prototype.hasOwnProperty.call( state.choices, choice.id ) ) {
            choices[ choice.id ] = state.choices[ choice.id ];
        }
    } );
    return { reviewed, unticked, choices, fresh };
};

/**
 * The base of an import's save: per selected line, the value it was reviewed against.
 *
 * @param {Object} selection From importSelection().
 * @param {Object} reviewed  id => value seen, from carryImportChoices().
 * @return {Object} id => base value.
 */
export const importBase = ( selection, reviewed ) => {
    const base = {};
    Object.keys( selection ).forEach( ( id ) => {
        if ( Object.prototype.hasOwnProperty.call( reviewed, id ) ) {
            base[ id ] = reviewed[ id ];
        }
    } );
    return base;
};

/**
 * After a conflict: the person chose per setting between their value ("mine") and the value
 * someone else saved ("theirs"). "theirs" drops the unsaved change and takes the site's value as
 * saved; "mine" keeps the change and sends it again on the condition that the site still has the
 * value the dialog showed (its token). Nothing the person did not see is overwritten: when it
 * changed again meanwhile, the server answers with a new conflict.
 *
 * @param {Object} state     { saved, base, edits }.
 * @param {Array}  conflicts [ { id, theirs, token, secret } ].
 * @param {Object} choices   id => mine|theirs.
 * @return {Object} { saved, base, edits, resolve }
 */
export const resolveConflicts = ( state, conflicts, choices ) => {
    const saved = { ...state.saved };
    const base = { ...state.base };
    const edits = { ...state.edits };
    const resolve = conflictResolve( conflicts, choices );

    conflicts.forEach( ( conflict ) => {
        const known = Object.prototype.hasOwnProperty.call( conflict, 'theirs' );
        if ( known ) {
            // What the server holds now is what the next save is based on.
            saved[ conflict.id ] = conflict.theirs;
            base[ conflict.id ] = conflict.theirs;
        }
        if ( 'theirs' === resolve[ conflict.id ] ) {
            delete edits[ conflict.id ];
        } else if ( known && sameValue( edits[ conflict.id ], conflict.theirs ) ) {
            delete edits[ conflict.id ];
        }
    } );

    return { saved, base, edits, resolve };
};

/**
 * The resolve part of a save after a conflict: "theirs", or "mine" with the token of the value
 * the dialog showed.
 *
 * @param {Array}  conflicts [ { id, token } ].
 * @param {Object} choices   id => mine|theirs.
 * @return {Object} id => 'theirs' | { choice: 'mine', seen }
 */
export const conflictResolve = ( conflicts, choices ) => {
    const resolve = {};
    conflicts.forEach( ( conflict ) => {
        resolve[ conflict.id ] = 'theirs' === choices[ conflict.id ] ? 'theirs' : { choice: 'mine', seen: conflict.token || '' };
    } );
    return resolve;
};
