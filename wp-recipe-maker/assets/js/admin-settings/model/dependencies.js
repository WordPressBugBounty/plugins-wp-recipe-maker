/**
 * Whether a row or section does something right now, and if not, what it waits for
 * (docs/plans/archive/20.0.0-settings-page.md, section 3.5, option A of 2026-12-08). Settings that wait
 * for a switch on the same chapter page are not drawn: a quiet hint under that switch says how
 * many there are, and they appear as soon as the switch changes, before saving. Settings that wait
 * for something elsewhere, or for a higher edition, are one closed line that opens them. Only rows
 * that depend on the template mode (legacy or modern) are left out entirely, as today.
 */
import { __wprm } from 'Shared/Translations';

import { VISIBILITY_SETTINGS, dependencyList } from './chapters';

/**
 * Whether one dependency is met. Loose comparison, as today's page did ("1" == true).
 *
 * @param {Object} dependency { id, value, type }.
 * @param {Object} values     Current values.
 * @return {boolean}
 */
export const conditionMet = ( dependency, values ) => {
    const value = values[ dependency.id ];
    // eslint-disable-next-line eqeqeq
    const equal = value == dependency.value;
    return 'inverse' === dependency.type ? ! equal : equal;
};

/**
 * Whether all dependencies are met.
 *
 * @param {Object|Array} dependency Structure dependency.
 * @param {Object}       values     Current values.
 * @return {boolean}
 */
export const dependencyMet = ( dependency, values ) => dependencyList( dependency ).every( ( d ) => conditionMet( d, values ) );

const isVisibility = ( dependency ) => VISIBILITY_SETTINGS.includes( dependency.id );

/**
 * The setting of a higher edition that keeps one of these conditions from ever being met, if any
 * (round 3): on Free, User Ratings is Premium, so everything waiting for it is part of Premium
 * too. Conditions met right now never lock, and the template mode never does. Follows chains. The
 * same rule as WPRM_Settings_Editions::apply_gates() on the server.
 *
 * @param {Array}  dependencies Conditions.
 * @param {Object} values       Current values.
 * @param {Object} addons       { premium, pro, elite }.
 * @param {Object} gates        id => { required, dependency } from buildChapters().
 * @param {Set}    seen         Ids already followed.
 * @return {Object|false} { edition, setting }
 */
export const gateLock = ( dependencies, values, addons = {}, gates = {}, seen = new Set() ) => {
    for ( const dependency of dependencies ) {
        if ( isVisibility( dependency ) || seen.has( dependency.id ) || conditionMet( dependency, values ) ) {
            continue;
        }
        const gate = gates[ dependency.id ];
        if ( ! gate ) {
            continue;
        }
        if ( gate.required && ! addons[ gate.required ] ) {
            return { edition: gate.required, setting: dependency.id };
        }
        const next = new Set( seen );
        next.add( dependency.id );
        const lock = gateLock( gate.dependency, values, addons, gates, next );
        if ( lock ) {
            // The higher-edition switch at the end of the chain is the one to name.
            return lock;
        }
    }
    return false;
};

/**
 * The state of a row.
 *
 * @param {Object} row     Built row.
 * @param {Object} section Built section.
 * @param {Object} values  Current values (saved + unsaved).
 * @param {Object} addons  { premium, pro, elite }.
 * @param {Object} gates   id => { required, dependency } from buildChapters(), for settings that wait for a higher edition.
 * @return {Object} { state: active|waiting|paid|hidden, unmet: [dependencies], sectionUnmet: [dependencies], lock: { edition, setting } for a paid row locked by what it waits for }
 */
export const rowState = ( row, section, values, addons = {}, gates = null ) => {
    const all = [ ...dependencyList( section ? section.dependency : [] ), ...dependencyList( row.dependency ) ];

    if ( all.filter( isVisibility ).some( ( d ) => ! conditionMet( d, values ) ) ) {
        return { state: 'hidden', unmet: [], sectionUnmet: [] };
    }

    if ( row.required && ! addons[ row.required ] ) {
        return { state: 'paid', edition: row.required, unmet: [], sectionUnmet: [] };
    }

    const sectionUnmet = dependencyList( section ? section.dependency : [] ).filter( ( d ) => ! isVisibility( d ) && ! conditionMet( d, values ) );
    const unmet = dependencyList( row.dependency ).filter( ( d ) => ! isVisibility( d ) && ! conditionMet( d, values ) );

    if ( sectionUnmet.length || unmet.length ) {
        const lock = gates ? gateLock( [ ...sectionUnmet, ...unmet ], values, addons, gates, new Set( row.id ? [ row.id ] : [] ) ) : false;
        if ( lock ) {
            return { state: 'paid', edition: lock.edition, lock, unmet, sectionUnmet };
        }
        return { state: 'waiting', unmet, sectionUnmet };
    }

    return { state: 'active', unmet: [], sectionUnmet: [] };
};

/**
 * Whether a section shows at all on this site (template mode only).
 *
 * @param {Object} section Built section.
 * @param {Object} values  Current values.
 * @return {boolean}
 */
export const sectionVisible = ( section, values ) => dependencyList( section.dependency ).filter( isVisibility ).every( ( d ) => conditionMet( d, values ) );

const dependencyKey = ( list ) => list.map( ( d ) => `${ 'inverse' === d.type ? '!' : '' }${ d.id }=${ JSON.stringify( d.value ) }` ).join( '&' );

const unmetOf = ( state ) => [ ...state.sectionUnmet, ...state.unmet ];
const idsOf = ( state ) => unmetOf( state ).map( ( d ) => d.id ).filter( ( id, index, list ) => list.indexOf( id ) === index );

// Rows that wait: for a setting (waiting) or for a higher edition through a setting (lock).
const waitsOrLocked = ( entry ) => 'waiting' === entry.state.state || !! entry.state.lock;

/**
 * How many settings a list of rows holds; a list of only buttons counts its rows.
 *
 * @param {Array} rows [ { row, state } ].
 * @return {number}
 */
const settingCount = ( rows ) => rows.filter( ( { row } ) => 'setting' === row.kind ).length || rows.length;

/**
 * Rows of a section without the alternatives that do not apply: two rows with the same name are
 * one setting in two forms, each for one value of another switch (the No Access Message as rich
 * text or as HTML). When one form applies, the other is not another setting and is left out; when
 * both wait, the one whose other conditions are met stays, as the old page showed only that one.
 * Search still finds both, and a link to the other form still shows it.
 *
 * @param {Array}  entries [ { row, section, state } ] of one section.
 * @param {string} target  Setting a link points to.
 * @return {Array} Entries to lay out.
 */
const withoutAlternatives = ( entries, target ) => {
    const byName = {};
    entries.forEach( ( entry ) => {
        if ( entry.row.name && 'setting' === entry.row.kind ) {
            byName[ entry.row.name ] = [ ...( byName[ entry.row.name ] || [] ), entry ];
        }
    } );
    return entries.filter( ( entry ) => {
        const same = entry.row.name && 'setting' === entry.row.kind ? byName[ entry.row.name ] : [ entry ];
        if ( 1 === same.length || ! waitsOrLocked( entry ) || ( target && entry.row.id === target ) ) {
            return true;
        }
        if ( same.some( ( other ) => ! waitsOrLocked( other ) ) ) {
            return false;
        }
        // What every form waits for; keep the form that waits for nothing else.
        const keys = ( other ) => unmetOf( other.state ).map( ( d ) => dependencyKey( [ d ] ) );
        const common = keys( same[0] ).filter( ( key ) => same.every( ( other ) => keys( other ).includes( key ) ) );
        const keep = same.find( ( other ) => keys( other ).every( ( key ) => common.includes( key ) ) ) || same[0];
        return keep === entry;
    } );
};

/**
 * How a chapter is drawn (option A, Brecht 2026-12-08): every visible section split into blocks,
 * runs of sections that wait for the same thing elsewhere, and the hints under switches.
 *
 * A row that waits is "hidden" when the admin can do something about it right here, by changing
 * a control they can see on this chapter page: one of the settings it waits for is a changeable
 * row of this chapter, or itself such a hidden row (a chain). It is not drawn. When that one shown
 * setting is all it waits for, the hint under that setting counts it and it appears as soon as
 * that setting changes. Otherwise it waits for more (a hidden setting, a second switch, a setting
 * elsewhere) and is not counted: it shows up once what is left is shown, under that setting's
 * own hint, or as a closed line for what it waits for elsewhere. Every other row that waits (only
 * for settings in another chapter or that this page cannot change, or for a higher edition) is a
 * "waiting" block: one closed line that opens it.
 *
 * @param {Array}  sections Visible built sections of the chapter, in order.
 * @param {Object} values   Current values (saved + unsaved).
 * @param {Object} addons   Editions.
 * @param {Object} gates    From buildChapters(), see rowState().
 * @param {Object} options  { target }: the setting a link points to (an alternative form stays).
 * @return {Object} {
 *     items: [ { section, blocks, run, count } ]: blocks are { id, type: rows|waiting|hidden, key, unmet, lock, parent, dependency, rows, count };
 *            run is { id, index, sections, count, unmet, lock } for runs of sections that are one waiting block each, or null.
 *     hints: { parentId: [ { key, parent, dependency, section, parts: [ { block, section, count } ] } ] },
 * }
 */
export const chapterLayout = ( sections, values, addons = {}, gates = null, options = {} ) => {
    const target = options.target || '';
    const perSection = sections.map( ( section ) => {
        const entries = [];
        section.rows.forEach( ( row ) => {
            const state = rowState( row, section, values, addons, gates );
            if ( 'hidden' !== state.state ) {
                entries.push( { row, section, state } );
            }
        } );
        return withoutAlternatives( entries, target );
    } );

    const all = perSection.flat();
    const byId = {};
    all.forEach( ( entry ) => {
        if ( entry.row.id && ! byId[ entry.row.id ] ) {
            byId[ entry.row.id ] = entry;
        }
    } );
    const changeable = ( id ) => !! byId[ id ] && 'active' === byId[ id ].state.state && 'setting' === byId[ id ].row.kind;
    const waits = ( entry ) => 'waiting' === entry.state.state && ! entry.state.lock;

    // Grows until nothing changes: a row hidden under a hidden row needs that row decided first.
    const hidden = new Set();
    let grew = true;
    while ( grew ) {
        grew = false;
        all.forEach( ( entry ) => {
            if ( ! waits( entry ) || hidden.has( entry ) ) {
                return;
            }
            const ids = idsOf( entry.state ).filter( ( id ) => id !== entry.row.id );
            if ( ids.some( ( id ) => changeable( id ) || ( byId[ id ] && hidden.has( byId[ id ] ) ) ) ) {
                hidden.add( entry );
                grew = true;
            }
        } );
    }

    const items = sections.map( ( section, index ) => {
        const blocks = [];
        perSection[ index ].forEach( ( entry ) => {
            const { row, state } = entry;
            let type = 'rows';
            let key = '';
            let unmet = [];
            let parent = null;
            let dependency = null;
            if ( hidden.has( entry ) ) {
                type = 'hidden';
                unmet = unmetOf( state );
                const ids = idsOf( state );
                if ( 1 === ids.length && changeable( ids[0] ) ) {
                    parent = ids[0];
                    dependency = unmet.find( ( d ) => d.id === parent );
                    key = `hint:${ dependencyKey( [ dependency ] ) }`;
                } else {
                    key = `chain:${ dependencyKey( unmet.slice( 0, 1 ) ) }`;
                }
            } else if ( waitsOrLocked( entry ) ) {
                type = 'waiting';
                unmet = unmetOf( state );
                // Rows wait together when the first thing they wait for is the same: with User
                // Ratings off, everything below it is one block, whatever else each row also needs.
                key = state.lock ? `lock:${ state.lock.setting }` : dependencyKey( unmet.slice( 0, 1 ) );
            }
            const last = blocks[ blocks.length - 1 ];
            if ( last && last.type === type && last.key === key ) {
                last.rows.push( { row, state } );
                if ( 'rows' !== type ) {
                    // The reason shown is what all rows of the block wait for.
                    const keys = unmet.map( ( d ) => dependencyKey( [ d ] ) );
                    last.unmet = last.unmet.filter( ( d ) => keys.includes( dependencyKey( [ d ] ) ) );
                }
                return;
            }
            blocks.push( { type, key, unmet, lock: state.lock || false, parent, dependency, rows: [ { row, state } ] } );
        } );
        blocks.forEach( ( block ) => {
            // The first row makes the id, so it stays when rows above it come and go.
            block.id = `${ section.id }:${ block.type }:${ block.key }:${ block.rows[0].row.key }`;
            block.count = settingCount( block.rows );
        } );

        // A section that is one waiting block, without pointers, can be part of a run.
        const drawn = blocks.filter( ( block ) => 'hidden' !== block.type );
        const only = 1 === drawn.length && 'waiting' === drawn[0].type && ! ( section.pointers || [] ).length ? drawn[0] : null;
        return { section, blocks, run: null, waitKey: only ? only.key : null, count: only ? only.count : 0, unmet: only ? only.unmet : [], lock: only ? only.lock : false };
    } );

    // Runs of at least two sections that wait for the same thing (mockup dormant-b): one line.
    let start = 0;
    while ( start < items.length ) {
        let end = start;
        if ( items[ start ].waitKey ) {
            while ( end + 1 < items.length && items[ end + 1 ].waitKey === items[ start ].waitKey ) {
                end++;
            }
        }
        if ( end > start ) {
            const runItems = items.slice( start, end + 1 );
            let unmet = runItems[0].unmet;
            runItems.forEach( ( item ) => {
                const keys = item.unmet.map( ( d ) => dependencyKey( [ d ] ) );
                unmet = unmet.filter( ( d ) => keys.includes( dependencyKey( [ d ] ) ) );
            } );
            const run = {
                id: runItems[0].section.id,
                sections: runItems.map( ( item ) => item.section ),
                count: runItems.reduce( ( sum, item ) => sum + item.count, 0 ),
                unmet,
                lock: runItems[0].lock,
            };
            runItems.forEach( ( item, index ) => {
                item.run = { ...run, index };
            } );
        }
        start = end + 1;
    }

    // The hints under shown switches, one per condition.
    const hints = {};
    items.forEach( ( { section, blocks } ) => blocks.forEach( ( block ) => {
        if ( 'hidden' !== block.type || ! block.parent ) {
            return;
        }
        hints[ block.parent ] = hints[ block.parent ] || [];
        let hint = hints[ block.parent ].find( ( h ) => h.key === block.key );
        if ( ! hint ) {
            hint = { key: block.key, parent: block.parent, dependency: block.dependency, section: byId[ block.parent ].section, parts: [] };
            hints[ block.parent ].push( hint );
        }
        hint.parts.push( { block: block.id, section, count: block.count } );
    } ) );

    return {
        items: items.map( ( { section, blocks, run, count } ) => ( { section, blocks, run, count } ) ),
        hints,
    };
};

/**
 * The blocks of one section on its own (see chapterLayout()): settings it waits for elsewhere in
 * the chapter count as elsewhere here.
 *
 * @param {Object} section Built section.
 * @param {Object} values  Current values.
 * @param {Object} addons  Editions.
 * @param {Object} gates   From buildChapters(), see rowState().
 * @return {Array} Blocks.
 */
export const sectionBlocks = ( section, values, addons, gates = null ) => chapterLayout( [ section ], values, addons, gates ).items[0].blocks;

/**
 * What a hint under a switch counts, without the blocks a link opened in place.
 *
 * @param {Object}   hint     From chapterLayout().hints.
 * @param {Function} isOpen   Whether a hidden block (by id) is drawn open.
 * @return {Object|null} { count, sections: [ names ], number }, null when nothing is left to hint at.
 */
export const hintCount = ( hint, isOpen = () => false ) => {
    const parts = hint.parts.filter( ( part ) => ! isOpen( part.block ) );
    if ( ! parts.length ) {
        return null;
    }
    const sections = parts.map( ( part ) => part.section ).filter( ( section, index, list ) => list.indexOf( section ) === index );
    const elsewhere = 1 === sections.length && sections[0] === hint.section ? [] : sections;
    const names = elsewhere.map( ( section ) => section.name ).filter( Boolean );
    return {
        count: parts.reduce( ( sum, part ) => sum + part.count, 0 ),
        sections: names.length === elsewhere.length ? names : [],
    };
};

/**
 * One condition as words around the setting's name, said positively and with the choice's label,
 * never its stored value: "User Ratings is on", "Printing is Enabled" instead of "Printing is not
 * Disabled", "Pinterest Image is Recipe Image or Custom Image" instead of "is not First Image",
 * "Token is filled in" instead of "is not ''". A choice this site does not offer (its plugin is not
 * active) uses the label the structure gives in optionLabels.
 *
 * @param {Object} dependency { id, value, type }.
 * @param {Object} setting    The setting it is about (type, options, optionLabels), if known.
 * @param {Function} format   formatValue.
 * @return {string} Text with %setting% where the name goes.
 */
export const conditionText = ( dependency, setting, format ) => {
    const inverse = 'inverse' === dependency.type;
    const value = dependency.value;
    const isToggle = ( setting && 'toggle' === setting.type ) || 'boolean' === typeof value;
    if ( isToggle ) {
        // eslint-disable-next-line eqeqeq
        const wantsOn = inverse ? ! ( value == true ) : value == true;
        return wantsOn ? __wprm( '%setting% is on' ) : __wprm( '%setting% is off' );
    }

    const options = setting && setting.options && 'object' === typeof setting.options ? setting.options : null;
    const extra = setting && setting.optionLabels && 'object' === typeof setting.optionLabels ? setting.optionLabels : {};
    const labelOf = ( key ) => {
        if ( options && Object.prototype.hasOwnProperty.call( options, key ) ) {
            return format( setting, key, { max: 40 } );
        }
        return Object.prototype.hasOwnProperty.call( extra, key ) ? String( extra[ key ] ) : null;
    };

    if ( options ) {
        if ( inverse ) {
            // The other choices, when there are few enough to name.
            const others = Object.keys( options ).filter( ( key ) => String( key ) !== String( value ) ).map( labelOf );
            if ( 1 === others.length ) {
                return __wprm( '%setting% is %value%' ).replace( '%value%', others[0] );
            }
            if ( 1 < others.length && others.length <= 3 ) {
                const list = __wprm( '%list% or %last%' ).replace( '%list%', others.slice( 0, -1 ).join( ', ' ) ).replace( '%last%', others[ others.length - 1 ] );
                return __wprm( '%setting% is %value%' ).replace( '%value%', list );
            }
        }
        const label = labelOf( value );
        if ( null === label ) {
            return inverse ? __wprm( '%setting% is set' ) : __wprm( '%setting% has a choice this site does not offer' );
        }
        return ( inverse ? __wprm( '%setting% is not %value%' ) : __wprm( '%setting% is %value%' ) ).replace( '%value%', label );
    }

    // A text compared with nothing: filled in or empty.
    if ( '' === value || null === value || undefined === value ) {
        return inverse ? __wprm( '%setting% is filled in' ) : __wprm( '%setting% is empty' );
    }
    const label = labelOf( value );
    const shown = null !== label ? label : ( setting ? format( setting, value, { max: 40 } ) : String( value ) );
    return ( inverse ? __wprm( '%setting% is not %value%' ) : __wprm( '%setting% is %value%' ) ).replace( '%value%', shown );
};
