/**
 * Targets the editor can scroll to and focus.
 *
 * Group ids from before 20.0.0 stay the public contract: scrollToGroup(), the SEO checker's
 * issue targets and admin URLs use them (docs/plans/archive/20.0.0-recipe-modal.md, section 4.1).
 * The Media group became part of Recipe details and Import became the paste flow, so their
 * ids resolve through this table. Times is a section again, under its own id.
 */
const ALIASES = {
    media: { section: 'general', field: 'photo' },
    import: { action: 'paste' },
};

/**
 * Normalize a target.
 *
 * @param {string|Object} target Legacy group id, section id, or { section, field }.
 * @return {Object|null} { section, field } or { action }, null for an empty target.
 */
export const resolveTarget = ( target ) => {
    if ( ! target ) {
        return null;
    }

    if ( 'string' === typeof target ) {
        if ( ALIASES.hasOwnProperty( target ) ) {
            return { ...ALIASES[ target ] };
        }

        return { section: target, field: null };
    }

    if ( 'object' === typeof target && ( target.section || target.action ) ) {
        return {
            field: null,
            ...target,
        };
    }

    return null;
};

/**
 * DOM id of a section, also the scroll target of its rail entry.
 *
 * @param {string} sectionId Section id.
 * @return {string}
 */
export const getSectionElementId = ( sectionId ) => `wprm-admin-modal-fields-group-${ sectionId }`;
