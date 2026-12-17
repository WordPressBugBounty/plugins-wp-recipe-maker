/**
 * Template settings and the kind of template they are for: a roundup template as the Food
 * Recipe Template is usually chosen by accident (the dropdowns list every kind). The same rule
 * as WPRM_Settings_Checks::check_template_kind(), on the value as it stands on the page.
 *
 * Pure functions, no React and no globals.
 */

const KINDS = [ 'snippet', 'roundup', 'favorites' ];

/**
 * The kind of a template type: recipe (a full recipe card), snippet, roundup or favorites.
 *
 * @param {string} type Type of a template, or the type a dropdown lists first.
 * @return {string}
 */
export const templateKind = ( type ) => ( KINDS.includes( type ) ? type : 'recipe' );

/**
 * Whether a template setting holds a template of another kind than it is for.
 *
 * @param {Object} setting   Row or structure setting.
 * @param {*}      value     Its value.
 * @param {Object} templates Modern templates by slug: { slug: { name, type } }.
 * @return {Object|false} { actual, expected, name }, or false: not a template setting, a choice
 *                        that is not a template ("Use same as…"), an unknown template, or the right kind.
 */
export const templateMismatch = ( setting, value, templates ) => {
    if ( ! setting || 'dropdownTemplateModern' !== setting.type || 'string' !== typeof value || '' === value ) {
        return false;
    }
    if ( setting.options && Object.prototype.hasOwnProperty.call( setting.options, value ) ) {
        return false;
    }
    const template = templates && Object.prototype.hasOwnProperty.call( templates, value ) ? templates[ value ] : false;
    if ( ! template || 'object' !== typeof template ) {
        return false;
    }
    const actual = templateKind( template.type );
    const expected = templateKind( setting.priority );
    return actual === expected ? false : { actual, expected, name: template.name ? String( template.name ) : value };
};
