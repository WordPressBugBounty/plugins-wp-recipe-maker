/**
 * Setting values as short text, for Review, History, "Different from defaults", the saved value
 * under a changed row and "Copy for support". Keys and passwords never show their value.
 */
import { __wprm } from 'Shared/Translations';

// One value can be stored in two forms: a declared default is 31 or 'demo', the saved value "31" or
// { id: 'demo', text: ... } (a number field saves text, a recipe choice its id with the title).
const comparable = ( value ) => {
    if ( undefined === value || null === value ) {
        return null;
    }
    if ( 'number' === typeof value ) {
        return String( value );
    }
    if ( 'object' === typeof value && ! Array.isArray( value ) && Object.prototype.hasOwnProperty.call( value, 'id' ) && Object.prototype.hasOwnProperty.call( value, 'text' ) ) {
        return String( value.id );
    }
    return value;
};

/**
 * Whether two values are the same, the way they are stored.
 *
 * @param {*} a Value.
 * @param {*} b Value.
 * @return {boolean}
 */
export const sameValue = ( a, b ) => JSON.stringify( comparable( a ) ) === JSON.stringify( comparable( b ) );

const truncate = ( text, max = 40 ) => ( text.length <= max ? text : `${ text.slice( 0, max - 1 ) }…` );

const optionLabel = ( setting, value ) => {
    if ( ! setting || ! setting.options || 'object' !== typeof setting.options ) {
        return false;
    }
    const key = String( value );
    return Object.prototype.hasOwnProperty.call( setting.options, key ) ? String( setting.options[ key ] ) : false;
};

// Template names by slug, per kind (modern, legacy): the same list the template dropdowns use
// (wprm_admin.recipe_templates). Set once by the page; empty in the model tests unless set there.
let templateNames = { modern: {}, legacy: {} };

/**
 * The template names formatValue() uses for template choices.
 *
 * @param {Object} templates { modern: { slug: { name } }, legacy: { slug: { name } } }.
 */
export const setTemplateNames = ( templates ) => {
    const names = ( list ) => {
        const result = {};
        Object.entries( list && 'object' === typeof list ? list : {} ).forEach( ( [ slug, template ] ) => {
            if ( template && template.name ) {
                result[ slug ] = String( template.name );
            }
        } );
        return result;
    };
    templateNames = {
        modern: names( templates && templates.modern ),
        legacy: names( templates && templates.legacy ),
    };
};

// A template choice's name, or false when it is not a template setting or the slug is unknown
// (a template that was deleted: the slug is shown then).
const templateName = ( setting, value ) => {
    const kind = setting && { dropdownTemplateModern: 'modern', dropdownTemplateLegacy: 'legacy' }[ setting.type ];
    if ( ! kind || 'string' !== typeof value ) {
        return false;
    }
    return Object.prototype.hasOwnProperty.call( templateNames[ kind ], value ) ? templateNames[ kind ][ value ] : false;
};

const lineCount = ( text ) => {
    const lines = String( text ).split( /\r\n|\r|\n/ ).filter( ( line ) => line.trim().length );
    return lines.length;
};

// Names for values that point to something on the site (a page, a user): set by the pickers (B2).
let namer = null;
export const setValueNamer = ( fn ) => {
    namer = fn;
};

/**
 * A value as text.
 *
 * @param {Object}  setting Row or structure setting (type, options, suffix).
 * @param {*}       value   Value.
 * @param {Object}  options { secret: true for keys, max: longest text }.
 * @return {string}
 */
export const formatValue = ( setting, value, options = {} ) => {
    const type = setting ? setting.type : '';

    if ( options.secret ) {
        return value ? __wprm( 'Set' ) : __wprm( 'Empty' );
    }

    const named = namer && setting && 'string' === typeof value ? namer( setting, value ) : false;
    if ( named ) {
        return truncate( named, options.max );
    }

    if ( 'toggle' === type || 'boolean' === typeof value ) {
        return value ? __wprm( 'On' ) : __wprm( 'Off' );
    }

    if ( 'dropdownRecipe' === type && value && 'object' === typeof value ) {
        if ( value.text ) {
            return truncate( String( value.text ), options.max );
        }
        return value.id ? __wprm( 'Recipe #%id%' ).replace( '%id%', value.id ) : __wprm( 'Empty' );
    }

    if ( 'import_units' === ( setting && setting.id ) && Array.isArray( value ) ) {
        return __wprm( '%count% units' ).replace( '%count%', value.length );
    }

    if ( Array.isArray( value ) ) {
        if ( ! value.length ) {
            return __wprm( 'None' );
        }
        const items = value.map( ( item ) => optionLabel( setting, item ) || String( item ) );
        return 3 < items.length ? `${ items.slice( 0, 3 ).join( ', ' ) } ${ __wprm( '+%count% more' ).replace( '%count%', items.length - 3 ) }` : items.join( ', ' );
    }

    if ( null === value || undefined === value ) {
        return __wprm( 'Empty' );
    }

    if ( 'object' === typeof value ) {
        const count = Object.keys( value ).length;
        return count ? __wprm( '%count% items' ).replace( '%count%', count ) : __wprm( 'Empty' );
    }

    const label = optionLabel( setting, value );
    if ( false !== label ) {
        return label;
    }

    const template = templateName( setting, value );
    if ( false !== template ) {
        return truncate( template, options.max );
    }

    const text = String( value );
    if ( ! text.trim().length ) {
        return __wprm( 'Empty' );
    }

    if ( [ 'code', 'textarea', 'richTextarea' ].includes( type ) && 1 < lineCount( text ) ) {
        return __wprm( '%count% lines' ).replace( '%count%', lineCount( text ) );
    }

    if ( 'number' === type && setting.suffix ) {
        return `${ text } ${ setting.suffix }`;
    }

    return truncate( text.replace( /\s+/g, ' ' ).trim(), options.max );
};

/**
 * "Old → new" for a change. Keys only say "Replaced".
 *
 * @param {Object}  setting Setting.
 * @param {*}       before  Old value.
 * @param {*}       after   New value.
 * @param {boolean} secret  Whether it is a key.
 * @return {Object} { before, after, replaced }
 */
export const describeChange = ( setting, before, after, secret = false ) => {
    if ( secret ) {
        return { before: '', after: after ? __wprm( 'Replaced' ) : __wprm( 'Removed' ), replaced: true };
    }
    return { before: formatValue( setting, before ), after: formatValue( setting, after ), replaced: false };
};
