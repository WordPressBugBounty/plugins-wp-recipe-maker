/**
 * Which bundled fonts a template uses and loads. Pure functions, so they can be tested
 * without a browser. Mirrors WPRM_Template_Fonts::get_fonts_in_css() in PHP.
 *
 * A template's `fonts` list holds the keys of the bundled fonts the plugin outputs
 * @font-face rules for (like "inter"). `families` maps those keys to family names
 * ({ inter: 'Inter', gloock: 'Gloock' }).
 */

/**
 * CSS without its comments.
 *
 * @param {string} css CSS.
 * @return {string}
 */
const stripComments = ( css ) => {
    let result = '';
    let offset = 0;
    let start;

    while ( -1 !== ( start = css.indexOf( '/*', offset ) ) ) {
        result += css.slice( offset, start ) + ' ';
        const end = css.indexOf( '*/', start + 2 );

        if ( -1 === end ) {
            return result;
        }
        offset = end + 2;
    }

    return result + css.slice( offset );
};

// CSS whitespace only: a non-breaking space is part of a name, as in PHP.
const cssWhitespace = /[ \t\n\r\f]+/g;
const trimCss = ( text ) => text.replace( /^[ \t\n\r\f]+|[ \t\n\r\f]+$/g, '' );

const angleUnits = [ 'deg', 'grad', 'rad', 'turn' ];

/**
 * Whether a word in a font shorthand is its size: a length or percentage, 0, a size
 * keyword or a function like calc(). Not a weight like 700 or an angle like 10deg
 * (after "oblique").
 *
 * @param {string} word Word.
 * @return {boolean}
 */
const isFontSize = ( word ) => {
    const number = /^\+?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)([a-z]*|%)$/i.exec( word );

    if ( number ) {
        if ( '' === number[1] ) {
            return 0 === parseFloat( word );
        }

        return ! angleUnits.includes( number[1].toLowerCase() );
    }

    return /^(?:xx-small|x-small|small|medium|large|x-large|xx-large|xxx-large|smaller|larger|[a-z-]+\([^]*)$/i.test( word );
};

/**
 * The family list of a font shorthand, like "Lora, serif" in "italic 700 1em/1.2 Lora, serif":
 * what follows the size and optional line height. Without a size there is no family.
 * Splits only at top-level whitespace and slashes, so functions like
 * clamp(12px, 2vw, 24px) stay one word. Mirrors get_families_in_font_shorthand() in PHP.
 *
 * @param {string} value Shorthand value.
 * @return {string}
 */
const getFamiliesInFontShorthand = ( value ) => {
    const whitespace = ' \t\n\r\f';
    // Looking for the size, then 'slash' (after it), 'line-height' (after a slash).
    let state = 'size';
    let i = 0;

    while ( i < value.length ) {
        let char = value[ i ];

        if ( whitespace.includes( char ) ) {
            i++;
            continue;
        }

        if ( 'slash' === state ) {
            if ( '/' !== char ) {
                return value.slice( i );
            }
            state = 'line-height';
            i++;
            continue;
        }

        // A family list or a slash before the size: no valid shorthand.
        if ( '/,"\''.includes( char ) ) {
            return '';
        }

        // One word, with any parentheses in it.
        const start = i;
        let depth = 0;
        while ( i < value.length ) {
            char = value[ i ];
            if ( '(' === char ) {
                depth++;
            } else if ( ')' === char ) {
                depth = Math.max( 0, depth - 1 );
            } else if ( 0 === depth && ( whitespace + '/,"\'' ).includes( char ) ) {
                break;
            }
            i++;
        }

        if ( 'line-height' === state ) {
            return value.slice( i );
        }

        if ( isFontSize( value.slice( start, i ) ) ) {
            state = 'slash';
        }
    }

    return '';
};

/**
 * Family names in one declaration value, lowercase.
 *
 * @param {string} property Lowercase property name.
 * @param {string} value    Declaration value.
 * @return {string[]}
 */
const getFamiliesInDeclaration = ( property, value ) => {
    // "! important" at the end, outside quotes, is not part of the value.
    let cleaned = value.replace( /![ \t\n\r\f]*important[ \t\n\r\f]*$/i, '' );

    // Shorthand: style, weight, size and line height come before the families.
    if ( 'font' === property ) {
        cleaned = getFamiliesInFontShorthand( cleaned );
    }

    const tokenRegex = /"([^"]*)"|'([^']*)'|([^,"']+)/g;
    const names = [];
    let token;

    while ( null !== ( token = tokenRegex.exec( cleaned ) ) ) {
        const quoted = undefined === token[3];
        let name = quoted ? ( undefined !== token[1] ? token[1] : token[2] ) : token[3];

        // Unquoted: CSS whitespace (not a non-breaking space) between words counts as one
        // space. Quoted: the name is exactly what is between the quotes.
        if ( ! quoted ) {
            name = trimCss( name.replace( cssWhitespace, ' ' ) );
        }
        name = name.toLowerCase();

        if ( name ) {
            names.push( name );
        }
    }

    return names;
};

/**
 * Bundled fonts a stylesheet asks for, in order of first use. Mirrors
 * WPRM_Template_Fonts::get_fonts_in_css() in PHP, which documents the rules and the
 * known limits. tests/checks/fixtures/template-font-css-cases.json holds the cases
 * both must agree on.
 *
 * @param {string} css      CSS to look at.
 * @param {Object} families Font key => family name.
 * @return {string[]} Font keys.
 */
export const getFontsInCss = ( css, families ) => {
    if ( 'string' !== typeof css || ! css || ! families ) {
        return [];
    }

    const keysByFamily = {};
    Object.keys( families ).forEach( ( key ) => {
        keysByFamily[ String( families[ key ] ).toLowerCase() ] = key;
    } );

    const fonts = [];
    const declarationRegex = /(?:^|[;{ \t\n\r\f])(font-family|font|--[a-z0-9_-]+)[ \t\n\r\f]*:[ \t\n\r\f]*([^;{}]+)/gi;
    const cleaned = stripComments( css );
    let declaration;

    while ( null !== ( declaration = declarationRegex.exec( cleaned ) ) ) {
        getFamiliesInDeclaration( declaration[1].toLowerCase(), declaration[2] ).forEach( ( name ) => {
            const font = Object.prototype.hasOwnProperty.call( keysByFamily, name ) ? keysByFamily[ name ] : false;

            if ( font && ! fonts.includes( font ) ) {
                fonts.push( font );
            }
        } );
    }

    return fonts;
};

/**
 * Bundled fonts in a single font property value, like '"Gloock", serif'.
 *
 * @param {string} value    Property value.
 * @param {Object} families Font key => family name.
 * @return {string[]} Font keys.
 */
export const getFontsInValue = ( value, families ) => {
    if ( 'string' !== typeof value || ! value ) {
        return [];
    }

    return getFontsInCss( `font-family: ${ value };`, families );
};

/**
 * CSS of a template without one property: its stylesheet (where properties are
 * placeholders like %wprm_main_font_family%) plus the values of all other properties.
 * Fonts found here are still used when that property changes.
 *
 * @param {Object} template   Template in the editor, with style.css and style.properties.
 * @param {string} propertyId Property that changes.
 * @return {string} CSS.
 */
export const getCssWithoutProperty = ( template, propertyId ) => {
    if ( ! template ) {
        return '';
    }

    const style = template.style || {};
    let css = 'string' === typeof style.css ? style.css : ( template.css || '' );

    Object.values( style.properties || {} ).forEach( ( property ) => {
        if ( property && property.id !== propertyId && 'string' === typeof property.value ) {
            css += `\nfont-family: ${ property.value };`;
        }
    } );

    return css;
};

/**
 * A font list with fonts dropped and fonts added: the fonts the change does not touch stay as
 * they are (also fonts nothing refers to), added fonts go at the end. Also drops duplicates an
 * older editor could leave in the list.
 *
 * @param {string[]} fonts  Current font list.
 * @param {string[]} remove Fonts to drop.
 * @param {string[]} add    Fonts to load.
 * @return {string[]} New font list.
 */
const changeFontList = ( fonts, remove, add ) => {
    const current = Array.isArray( fonts ) ? fonts : [];
    let result = current.filter( ( font, index ) => ! remove.includes( font ) && index === current.indexOf( font ) );
    add.forEach( ( font ) => {
        if ( ! result.includes( font ) ) {
            result = result.concat( [ font ] );
        }
    } );

    return result;
};

/**
 * The font list after a font property changes from oldValue to newValue.
 * The newly chosen bundled font is added. The old font is removed only when nothing
 * else in the template still uses it. Fonts the change does not touch stay as they are,
 * also fonts that no property refers to.
 *
 * @param {Object}   args
 * @param {string[]} args.fonts        Current font list.
 * @param {string}   args.oldValue     Property value before the change.
 * @param {string}   args.newValue     Property value after the change.
 * @param {string}   args.usedElsewhere CSS of the rest of the template, see getCssWithoutProperty().
 * @param {Object}   args.families     Font key => family name.
 * @return {string[]} New font list.
 */
export const getFontsAfterChange = ( { fonts, oldValue, newValue, usedElsewhere = '', families } ) => {
    const newFonts = getFontsInValue( newValue, families );
    const oldFonts = getFontsInValue( oldValue, families );
    const stillUsed = getFontsInCss( usedElsewhere, families );

    return changeFontList( fonts, oldFonts.filter( ( font ) => ! newFonts.includes( font ) && ! stillUsed.includes( font ) ), newFonts );
};

/**
 * The font list after the template's CSS changes as a whole (a change undone from History), by
 * the same rule as getFontsAfterChange(): a bundled font the CSS starts using is added, one it
 * stops using is dropped, the others stay as they are.
 *
 * @param {Object}   args
 * @param {string[]} args.fonts     Current font list.
 * @param {string[]} args.start     The list a change starts from (a built-in template that loads
 *                                  its fonts by itself: every font its CSS uses). Default: fonts.
 * @param {string}   args.cssBefore Full CSS before.
 * @param {string}   args.cssAfter  Full CSS after.
 * @param {Object}   args.families  Font key => family name.
 * @return {string[]} New font list, or `fonts` itself when the fonts the CSS uses did not change.
 */
export const getFontsAfterCssChange = ( { fonts, start = null, cssBefore, cssAfter, families } ) => {
    const usedBefore = getFontsInCss( cssBefore, families );
    const usedAfter = getFontsInCss( cssAfter, families );
    const dropped = usedBefore.filter( ( font ) => ! usedAfter.includes( font ) );
    const added = usedAfter.filter( ( font ) => ! usedBefore.includes( font ) );

    if ( ! dropped.length && ! added.length ) {
        return fonts;
    }

    return changeFontList( start || fonts, dropped, added );
};

/**
 * Bundled fonts the template's CSS uses that are not in its font list.
 *
 * @param {string}   css      Full template CSS, with property values.
 * @param {string[]} fonts    Font list.
 * @param {Object}   families Font key => family name.
 * @return {string[]} Font keys.
 */
export const getMissingFonts = ( css, fonts, families ) => {
    const list = Array.isArray( fonts ) ? fonts : [];
    return getFontsInCss( css, families ).filter( ( font ) => ! list.includes( font ) );
};

/**
 * Readable list of font names, like "Inter and Gloock".
 *
 * @param {string[]} fonts    Font keys.
 * @param {Object}   families Font key => family name.
 * @param {string}   pattern  How the last name joins the others, translated: "%list% and %last%".
 * @return {string}
 */
export const getFontNames = ( fonts, families, pattern = '%list% and %last%' ) => {
    const names = fonts.map( ( font ) => families && families[ font ] ? families[ font ] : font );

    if ( names.length < 2 ) {
        return names.join( '' );
    }

    return pattern.replace( '%list%', names.slice( 0, -1 ).join( ', ' ) ).replace( '%last%', names[ names.length - 1 ] );
};

export default {
    getFontsInCss,
    getFontsInValue,
    getCssWithoutProperty,
    getFontsAfterChange,
    getFontsAfterCssChange,
    getMissingFonts,
    getFontNames,
};
