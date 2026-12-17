import { __wprm } from 'Shared/Translations';

/**
 * Things on this page that are not settings but should be found by search (section 3.7).
 *
 * @param {Object} built From buildChapters().
 * @return {Array} [ { id, chapter, tab, name, description, keywords } ]
 */
export const getThings = ( built ) => {
    const things = [];
    if ( built.chapters[ 'settings-tools' ] ) {
        things.push(
            { id: 'tools-export', chapter: 'settings-tools', tab: 'export', name: __wprm( 'Export settings' ), description: __wprm( 'Download your settings as a file.' ), keywords: [ 'backup', 'download', 'copy', 'move', 'migrate', 'json', 'file' ] },
            { id: 'tools-import', chapter: 'settings-tools', tab: 'export', name: __wprm( 'Import settings' ), description: __wprm( 'Use the settings of an exported file, after a look at what changes.' ), keywords: [ 'upload', 'restore', 'file', 'json', 'migrate' ] },
            { id: 'tools-reset', chapter: 'settings-tools', tab: 'reset', name: __wprm( 'Reset all settings' ), description: __wprm( 'Put every setting back to its default.' ), keywords: [ 'defaults', 'start over', 'clear' ] },
            { id: 'tools-history', chapter: 'settings-tools', tab: 'history', name: __wprm( 'Settings history' ), description: __wprm( 'The last 50 saves, with who saved and what changed.' ), keywords: [ 'undo', 'restore', 'changes', 'log', 'who' ] },
        );
    }
    things.push( { id: 'defaults', chapter: false, view: 'defaults', name: __wprm( 'Different from defaults' ), description: __wprm( 'Every setting you changed, with its default.' ), keywords: [ 'changed', 'support', 'reset', 'default' ] } );
    return things;
};
