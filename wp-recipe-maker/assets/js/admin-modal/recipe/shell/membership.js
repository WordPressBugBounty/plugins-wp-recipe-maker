/**
 * Session rules for what the editor shows (docs/plans/archive/20.0.0-recipe-modal.md, section 4.3).
 *
 * Latches remember, for the rest of the session, which sections, tools and fields were shown
 * because they had content or because the user added or revealed them. So a section that is
 * emptied while editing stays where it is, and nothing moves by itself while someone types.
 * They are kept above the sections, which remount on save, Undo and Redo.
 *
 * All functions are pure and return new latches.
 */

const KEYS = {
    section: 'sections',
    tool: 'tools',
    field: 'fields',
};

/**
 * @return {Object} Empty latches.
 */
export const createLatches = () => ( {
    sections: [],
    tools: [],
    fields: [],
} );

/**
 * Whether an item is latched.
 *
 * @param {Object} latches Latches.
 * @param {string} kind    'section', 'tool' or 'field'.
 * @param {string} id      Item id.
 * @return {boolean}
 */
export const isLatched = ( latches, kind, id ) => latches[ KEYS[ kind ] ].includes( id );

/**
 * Latch items, for example the ones the recipe has content for, or one the user added.
 *
 * @param {Object} latches Latches.
 * @param {string} kind    'section', 'tool' or 'field'.
 * @param {Array}  ids     Item ids.
 * @return {Object} Latches, the same object when nothing changed.
 */
export const latch = ( latches, kind, ids ) => {
    const key = KEYS[ kind ];
    const added = ids.filter( ( id ) => ! latches[ key ].includes( id ) );

    if ( ! added.length ) {
        return latches;
    }

    return {
        ...latches,
        [ key ]: latches[ key ].concat( added ),
    };
};

/**
 * Release a latch. Only for a deliberate action: the user switched a section to Optional
 * or a tool off while the recipe has no content for it.
 *
 * @param {Object} latches Latches.
 * @param {string} kind    'section', 'tool' or 'field'.
 * @param {string} id      Item id.
 * @return {Object} Latches, the same object when nothing changed.
 */
export const unlatch = ( latches, kind, id ) => {
    const key = KEYS[ kind ];

    if ( ! latches[ key ].includes( id ) ) {
        return latches;
    }

    return {
        ...latches,
        [ key ]: latches[ key ].filter( ( latched ) => latched !== id ),
    };
};

/**
 * Split sections into the rail's main and Optional groups, in registry order.
 *
 * @param {Array}    sections Registry sections.
 * @param {Function} resolve  Returns resolveItem()'s result for a section.
 * @return {Object} { main: [ sections ], optional: [ sections ] }. Unavailable sections are in neither.
 */
export const getSectionGroups = ( sections, resolve ) => {
    const groups = { main: [], optional: [] };

    sections.forEach( ( section ) => {
        const resolved = resolve( section );

        if ( ! resolved.available ) {
            return;
        }

        if ( resolved.effective.visible ) {
            groups.main.push( section );
        } else {
            groups.optional.push( section );
        }
    } );

    return groups;
};
