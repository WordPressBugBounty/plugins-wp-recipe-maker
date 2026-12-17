import { __wprm } from 'Shared/Translations';

import { formatValue, sameValue } from '../model/values';
import { restoreEdits } from '../model/tools';

/**
 * Words for a History entry: who, where from, what changed.
 */
export const sourceText = ( entry ) => {
    const labels = {
        page: __wprm( 'Settings page' ),
        import: __wprm( 'Imported from a file' ),
        reset: __wprm( 'Reset to the defaults' ),
        restore: __wprm( 'Restored from History' ),
        code: __wprm( 'WP-CLI or code' ),
        template_editor: __wprm( 'Template Editor' ),
        other: __wprm( 'Another screen or plugin' ),
    };
    return entry.label || labels[ entry.source ] || labels.other;
};

/**
 * A one-line summary of an entry: "Star Size 18 px → 24 px", "14 settings imported".
 *
 * @param {Object} entry   History entry.
 * @param {Object} details id => row.
 * @return {Object} { name, from, to, text }
 */
export const entrySummary = ( entry, details ) => {
    const changes = entry.changes || [];
    if ( 1 === changes.length ) {
        const change = changes[0];
        const row = details[ change.id ] || { id: change.id, name: change.id };
        if ( change.secret ) {
            return { name: row.name || change.id, text: change.set ? __wprm( 'Replaced' ) : __wprm( 'Removed' ) };
        }
        if ( false === change.restorable ) {
            return { name: row.name || change.id, text: __wprm( 'Changed' ) };
        }
        return { name: row.name || change.id, from: formatValue( row, change.before, { max: 30 } ), to: formatValue( row, change.after, { max: 30 } ) };
    }
    if ( 'import' === entry.source ) {
        return { name: __wprm( '%count% settings imported' ).replace( '%count%', changes.length ) };
    }
    if ( 'reset' === entry.source ) {
        return { name: __wprm( '%count% settings reset' ).replace( '%count%', changes.length ) };
    }
    return { name: __wprm( '%count% settings saved' ).replace( '%count%', changes.length ) };
};

/**
 * What Undo and "Restore earlier values" would put back from a History entry: the values from
 * before it that differ from the values on the page now. Keys, values History did not keep,
 * unclassified ids and settings this edition does not include are left out (restoreEdits).
 *
 * @param {Object}   entry    History entry.
 * @param {Object}   values   The values on the page now (saved with the unsaved changes on top).
 * @param {Function} included id => whether the edition includes it.
 * @param {string}   onlyId   Only this setting.
 * @return {Object} id => value before
 */
export const restorable = ( entry, values, included = () => true, onlyId = false ) => {
    const edits = restoreEdits( entry, onlyId, included );
    Object.keys( edits ).forEach( ( id ) => {
        if ( sameValue( values[ id ], edits[ id ] ) ) {
            delete edits[ id ];
        }
    } );
    return edits;
};

/**
 * The History label of a save that puts back earlier values (Undo or Restore), with the time
 * of the save it goes back on as a date, since the label is kept.
 *
 * @param {Object} entry History entry.
 * @return {string}
 */
export const restoreLabel = ( entry ) => {
    const date = new Date( ( entry.time || 0 ) * 1000 );
    const when = date.toLocaleString( undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' } );
    return __wprm( 'Restored the values from before the save of %time%' ).replace( '%time%', when );
};
