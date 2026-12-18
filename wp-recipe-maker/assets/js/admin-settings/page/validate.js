import { __wprm } from 'Shared/Translations';

/**
 * What is wrong with a value, if anything (docs/plans/archive/20.0.0-settings-page.md, section 3.4):
 * Save refuses while a value is invalid, and the row says what to enter.
 *
 * @param {Object} setting Row.
 * @param {*}      value   Value.
 * @return {string|false} What to enter instead.
 */
export const validate = ( setting, value ) => {
    if ( ! setting ) {
        return false;
    }
    if ( 'number' === setting.type ) {
        if ( '' === value || null === value || undefined === value ) {
            return false;
        }
        const number = Number( value );
        if ( Number.isNaN( number ) ) {
            return __wprm( 'Enter a number.' );
        }
        const min = undefined !== setting.min ? Number( setting.min ) : ( setting.suffix && /^(px|%|s|ms|em|rem)$/i.test( setting.suffix ) ? 0 : null );
        if ( null !== min && ! Number.isNaN( min ) && number < min ) {
            return __wprm( 'Enter %min% or more.' ).replace( '%min%', min );
        }
        if ( undefined !== setting.max && number > Number( setting.max ) ) {
            return __wprm( 'Enter %max% or less.' ).replace( '%max%', setting.max );
        }
    }
    if ( 'color' === setting.type && value && ! /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test( String( value ) ) ) {
        return __wprm( 'Enter a colour code like #1e73be, or pick one with the swatch.' );
    }
    if ( 'email' === setting.type && value && ! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test( String( value ).trim() ) ) {
        return __wprm( 'Enter an email address, like name@example.com.' );
    }
    return false;
};
