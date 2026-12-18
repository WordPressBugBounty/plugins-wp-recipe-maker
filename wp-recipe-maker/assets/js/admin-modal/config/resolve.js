/**
 * Resolve what the editor shows for a section, tool or optional field.
 *
 * Three separate answers (docs/plans/archive/20.0.0-recipe-modal-phase-1.md, section 3.5):
 * - available:  the item exists for this recipe and site (registered, its condition holds,
 *               its plan is owned). Decided by the registry and passed in.
 * - configured: what the preferences say, ignoring the recipe. First match wins: the user's
 *               explicit choice, "Show everything", the site default, the built-in default.
 *               This is what the preferences panel shows and what site defaults save.
 * - effective:  what the rail and editor render. Data wins: an item the recipe has content
 *               for is visible whatever the preferences say, and so is an item revealed
 *               during this session.
 */

/**
 * Values per kind of item, and which value means "visible without content".
 */
export const ITEM_KINDS = {
    section: { key: 'sections', values: [ 'always', 'optional' ], visible: 'always', hidden: 'optional' },
    tool: { key: 'tools', values: [ true, false ], visible: true, hidden: false },
    field: { key: 'fields', values: [ 'always', 'used' ], visible: 'always', hidden: 'used' },
};

const getMap = ( source, key ) => {
    const map = source && source[ key ];

    // PHP encodes empty maps as [].
    return map && 'object' === typeof map && ! Array.isArray( map ) ? map : {};
};

const isValid = ( kind, value ) => ITEM_KINDS[ kind ].values.includes( value );

/**
 * What the preferences say about an item, ignoring the recipe.
 *
 * @param {string} kind     'section', 'tool' or 'field'.
 * @param {string} id       Item id, tools and fields prefixed with their section.
 * @param {*}      builtIn  Built-in default value.
 * @param {Object} sources  preferences and siteDefaults.
 * @return {Object} { value, source }, source being user, everything, site or default.
 */
export const resolveConfigured = ( kind, id, builtIn, { preferences = {}, siteDefaults = {} } = {} ) => {
    const { key, visible } = ITEM_KINDS[ kind ];

    const userValue = getMap( preferences, key )[ id ];
    if ( isValid( kind, userValue ) ) {
        return { value: userValue, source: 'user' };
    }

    if ( 'everything' === preferences.base ) {
        return { value: visible, source: 'everything' };
    }

    const siteValue = getMap( siteDefaults, key )[ id ];
    if ( isValid( kind, siteValue ) ) {
        return { value: siteValue, source: 'site' };
    }

    return { value: isValid( kind, builtIn ) ? builtIn : visible, source: 'default' };
};

/**
 * Resolve an item.
 *
 * @param {string} kind    'section', 'tool' or 'field'.
 * @param {string} id      Item id.
 * @param {Object} item    builtIn (default value), available, fixed (always visible, can't
 *                         be configured), hasContent and revealed (latched in this session).
 * @param {Object} sources preferences and siteDefaults.
 * @return {Object} { available, configured: { value, source }, effective: { visible, reason } }.
 */
export const resolveItem = ( kind, id, item = {}, sources = {} ) => {
    const { visible } = ITEM_KINDS[ kind ];
    const available = false !== item.available;

    const configured = item.fixed
        ? { value: visible, source: 'fixed' }
        : resolveConfigured( kind, id, item.builtIn, sources );

    let reason = null;
    if ( available ) {
        if ( item.hasContent ) {
            reason = 'content';
        } else if ( visible === configured.value ) {
            reason = 'configured';
        } else if ( item.revealed ) {
            reason = 'session';
        }
    }

    return {
        available,
        configured,
        effective: {
            visible: null !== reason,
            reason,
        },
    };
};

/**
 * Preferences after "Show everything": everything visible from now on, with later individual
 * changes applying on top. Explicit hide values are removed, explicit show values stay.
 *
 * @param {Object} preferences Current preferences.
 * @return {Object} New preferences.
 */
export const showEverything = ( preferences ) => {
    const next = { ...preferences, base: 'everything' };

    Object.keys( ITEM_KINDS ).forEach( ( kind ) => {
        const { key, hidden } = ITEM_KINDS[ kind ];
        const map = getMap( preferences, key );

        next[ key ] = Object.keys( map ).reduce( ( kept, id ) => {
            if ( hidden !== map[ id ] ) {
                kept[ id ] = map[ id ];
            }
            return kept;
        }, {} );
    } );

    return next;
};

/**
 * Preferences after "Reset": the editor follows the site default again. Remembered views,
 * dismissed tips and the collapsed upgrade group are kept; they aren't editor layout.
 *
 * @param {Object} preferences Current preferences.
 * @return {Object} New preferences.
 */
export const resetLayout = ( preferences ) => ( {
    ...preferences,
    base: 'site',
    sections: {},
    tools: {},
    fields: {},
} );

/**
 * The configured values worth saving as a site default: only what differs from the
 * built-in defaults, never content-driven visibility or session reveals.
 *
 * @param {Array}  items   Items as { kind, id, builtIn, fixed }.
 * @param {Object} sources preferences and siteDefaults.
 * @return {Object} { sections, tools, fields }.
 */
export const getSiteDefaultsFromPreferences = ( items, sources ) => {
    const defaults = { sections: {}, tools: {}, fields: {} };

    items.forEach( ( { kind, id, builtIn, fixed } ) => {
        if ( fixed ) {
            return;
        }

        const { value } = resolveConfigured( kind, id, builtIn, sources );

        if ( value !== builtIn ) {
            defaults[ ITEM_KINDS[ kind ].key ][ id ] = value;
        }
    } );

    return defaults;
};
