/**
 * Surface, overlay and visibility properties for the native layout elements.
 *
 * Values are stored the same way as the existing layout properties: classes for
 * choices and prefixed CSS variables in the inline style attribute for free values
 * (for example --wprm-layout-container-padding-top: 10px). The matching rules live
 * in assets/css/shortcodes/_layout-elements.scss.
 *
 * Every free value goes through a strict whitelist sanitizer before it is written,
 * so it can never contain quotes, angle brackets, semicolons, url() or other
 * characters that could break out of the style attribute or be stripped by kses.
 */

const widthBreakpoints = [ 400, 500, 600, 700, 800, 900 ];

// CSS-wide keywords would make a custom property behave unexpectedly.
const reservedColorKeywords = [ 'inherit', 'initial', 'unset', 'revert', 'default' ];

/**
 * Sanitize a CSS length.
 *
 * @param {string} value Raw value.
 * @param {object} options Allowed units and whether negative values are allowed.
 * @return {string} Normalized length or an empty string when invalid.
 */
const sanitizeLength = ( value, options = {} ) => {
    const units = options.units || [ 'px', 'em', 'rem' ];
    const allowNegative = !! options.allowNegative;
    const max = options.max || 1000;

    if ( 'string' !== typeof value && 'number' !== typeof value ) {
        return '';
    }

    const match = `${ value }`.trim().toLowerCase().match( /^(-?)(\d{1,4}(?:\.\d{1,3})?|\.\d{1,3})([a-z%]*)$/ );

    if ( ! match ) {
        return '';
    }

    const negative = '-' === match[1];
    const number = parseFloat( match[2] );
    let unit = match[3];

    if ( negative && ! allowNegative ) {
        return '';
    }

    if ( number > max ) {
        return '';
    }

    if ( 0 === number ) {
        return '0';
    }

    // Unitless numbers come from typing in the number field before picking a unit.
    if ( '' === unit ) {
        unit = 'px';
    }

    if ( ! units.includes( unit ) ) {
        return '';
    }

    return `${ negative ? '-' : '' }${ number }${ unit }`;
};

/**
 * Sanitize a rotation angle in degrees.
 *
 * @param {string} value Raw value, with or without deg unit.
 * @return {string} Normalized angle or an empty string when invalid.
 */
const sanitizeAngle = ( value ) => {
    if ( 'string' !== typeof value && 'number' !== typeof value ) {
        return '';
    }

    const match = `${ value }`.trim().toLowerCase().match( /^(-?)(\d{1,3}(?:\.\d{1,2})?)(deg)?$/ );

    if ( ! match ) {
        return '';
    }

    const number = parseFloat( match[2] );

    if ( number > 360 ) {
        return '';
    }

    if ( 0 === number ) {
        return '0deg';
    }

    return `${ match[1] }${ number }deg`;
};

/**
 * Sanitize a color: hex (3, 4, 6 or 8 digits for alpha), a named color or a CSS variable.
 *
 * @param {string} value Raw value.
 * @return {string} Color or an empty string when invalid.
 */
const sanitizeColor = ( value ) => {
    if ( 'string' !== typeof value ) {
        return '';
    }

    const color = value.trim();

    if ( /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test( color ) ) {
        return color;
    }

    if ( /^[a-z]{3,30}$/i.test( color ) && ! reservedColorKeywords.includes( color.toLowerCase() ) ) {
        return color;
    }

    if ( /^var\(--[a-z0-9_-]{1,60}\)$/i.test( color ) ) {
        return color;
    }

    return '';
};

/**
 * Sanitize a single CSS variable reference without fallback, like var(--blueprint-strip-width).
 * Case is kept because custom property names are case-sensitive.
 *
 * @param {string} value Raw value.
 * @return {string} Variable reference or an empty string when invalid.
 */
const sanitizeVariable = ( value ) => {
    if ( 'string' !== typeof value ) {
        return '';
    }

    const variable = value.trim();
    return /^var\(--[a-zA-Z0-9_-]{1,60}\)$/.test( variable ) ? variable : '';
};

/**
 * Get a value from the parsed style array. Tolerates spaces in hand-written HTML.
 *
 * @param {array} style Style declarations without the element prefix, like "padding-top: 10px".
 * @param {string} key Declaration name.
 * @return {string|false} Value or false when not set.
 */
const getStyleValue = ( style, key ) => {
    if ( ! Array.isArray( style ) ) {
        return false;
    }

    for ( let declaration of style ) {
        if ( 'string' !== typeof declaration ) {
            continue;
        }

        const separator = declaration.indexOf( ':' );

        if ( -1 !== separator && declaration.substring( 0, separator ).trim() === key ) {
            return declaration.substring( separator + 1 ).trim();
        }
    }

    return false;
};

/**
 * Property storing a sanitized free value in a CSS variable.
 *
 * @param {string} key Variable suffix, prefixed with --wprm-layout-<element>- on output.
 * @param {object} property Property definition (name, type, help, ...).
 * @param {function} sanitize Sanitizer returning an empty string for invalid values.
 * @param {string} defaultValue Value shown when nothing is set, never written.
 */
const styleProperty = ( key, property, sanitize, defaultValue = '' ) => ( {
    ...property,
    // The variable suffix, which is not always the property id (border-radius writes "radius").
    styleKey: key,
    styleToValue: ( style ) => {
        const value = getStyleValue( style, key );

        if ( false === value ) {
            return defaultValue;
        }

        // Hand-written values that fail sanitizing are shown, and saved, as the default.
        const clean = sanitize( value );
        return clean ? clean : defaultValue;
    },
    valueToStyle: ( value ) => {
        if ( value === defaultValue ) {
            return [];
        }

        const clean = sanitize( value );
        return clean ? [ `${ key }: ${ clean }` ] : [];
    },
} );

/**
 * Property storing one of a fixed set of options as a class.
 *
 * @param {string} prefix Class prefix, the option key is appended.
 * @param {object} property Property definition including options.
 * @param {string} defaultValue Option that outputs no class.
 */
const classProperty = ( prefix, property, defaultValue ) => ( {
    ...property,
    classesToValue: ( classes ) => {
        for ( let option of Object.keys( property.options ) ) {
            if ( option !== defaultValue && classes.includes( prefix + option ) ) {
                return option;
            }
        }
        return defaultValue;
    },
    valueToClasses: ( value ) => {
        if ( value === defaultValue || ! property.options.hasOwnProperty( value ) ) {
            return [];
        }
        return [ prefix + value ];
    },
} );

/**
 * Toggle property storing a single class.
 *
 * @param {string} className Class added when enabled.
 * @param {object} property Property definition.
 */
const toggleProperty = ( className, property ) => ( {
    ...property,
    type: 'toggle',
    classesToValue: ( classes ) => classes.includes( className ) ? '1' : '0',
    valueToClasses: ( value ) => '1' === value ? [ className ] : [],
} );

const header = ( name ) => ( {
    name,
    type: 'header',
    default: name,
} );

const length = ( options ) => ( value ) => sanitizeLength( value, options );
// Padding also takes a template variable, for example a palette size shared with the template CSS.
const spacingLength = length( { units: [ 'px', 'em', 'rem', '%' ] } );
const spacing = ( value ) => spacingLength( value ) || sanitizeVariable( value );
const borderWidth = length( { units: [ 'px', 'em', 'rem' ], max: 100 } );
const radius = length( { units: [ 'px', 'em', 'rem', '%' ] } );
const offset = length( { units: [ 'px', 'em', 'rem' ], allowNegative: true, max: 500 } );
// Overlay offsets also take a percentage of the parent's width or height, for example to follow percentage padding.
const overlayOffset = length( { units: [ 'px', 'em', 'rem', '%' ], allowNegative: true, max: 500 } );
const blur = length( { units: [ 'px', 'em', 'rem' ], max: 500 } );

const shadowDependency = { id: 'shadow', value: 'none', type: 'inverse' };
const narrowDependency = { id: 'narrow', value: 'none', type: 'inverse' };
const overlayDependency = { id: 'overlay', value: 'none', type: 'inverse' };

const widthVisibilityOptions = { always: 'Always' };
widthBreakpoints.slice().reverse().forEach( ( bp ) => {
    widthVisibilityOptions[ `max-${ bp }` ] = `Only at ${ bp }px recipe card width or less`;
} );
widthBreakpoints.forEach( ( bp ) => {
    widthVisibilityOptions[ `min-${ bp }` ] = `Only above ${ bp }px recipe card width`;
} );

const narrowOptions = { none: 'Never' };
widthBreakpoints.slice().reverse().forEach( ( bp ) => {
    narrowOptions[ `max-${ bp }` ] = `At ${ bp }px recipe card width or less`;
} );

const properties = {
    'header-spacing': header( 'Spacing' ),
    'padding-top': styleProperty( 'padding-top', {
        name: 'Padding Top',
        type: 'size',
        help: 'Overrides the padding preset for this side only. Leave empty to keep the preset.',
    }, spacing ),
    'padding-right': styleProperty( 'padding-right', { name: 'Padding Right', type: 'size' }, spacing ),
    'padding-bottom': styleProperty( 'padding-bottom', { name: 'Padding Bottom', type: 'size' }, spacing ),
    'padding-left': styleProperty( 'padding-left', { name: 'Padding Left', type: 'size' }, spacing ),
    narrow: classProperty( 'wprm-layout-narrow-', {
        name: 'Narrow Card Padding',
        type: 'dropdown',
        help: 'Use different padding when the recipe card is this wide or narrower. Empty sides keep the padding above, 0 removes it.',
        options: narrowOptions,
    }, 'none' ),
    'narrow-padding-top': styleProperty( 'narrow-padding-top', { name: 'Narrow Padding Top', type: 'size', dependency: narrowDependency }, spacing ),
    'narrow-padding-right': styleProperty( 'narrow-padding-right', { name: 'Narrow Padding Right', type: 'size', dependency: narrowDependency }, spacing ),
    'narrow-padding-bottom': styleProperty( 'narrow-padding-bottom', { name: 'Narrow Padding Bottom', type: 'size', dependency: narrowDependency }, spacing ),
    'narrow-padding-left': styleProperty( 'narrow-padding-left', { name: 'Narrow Padding Left', type: 'size', dependency: narrowDependency }, spacing ),

    'header-border': header( 'Border' ),
    'border-top-width': styleProperty( 'border-top-width', {
        name: 'Border Top',
        type: 'size',
        help: 'Border width for this side. Leave empty for no border.',
    }, borderWidth ),
    'border-right-width': styleProperty( 'border-right-width', { name: 'Border Right', type: 'size' }, borderWidth ),
    'border-bottom-width': styleProperty( 'border-bottom-width', { name: 'Border Bottom', type: 'size' }, borderWidth ),
    'border-left-width': styleProperty( 'border-left-width', { name: 'Border Left', type: 'size' }, borderWidth ),
    'border-style': styleProperty( 'border-style', {
        name: 'Border Style',
        type: 'dropdown',
        options: {
            solid: 'Solid',
            dashed: 'Dashed',
            dotted: 'Dotted',
            double: 'Double',
        },
    }, ( value ) => [ 'solid', 'dashed', 'dotted', 'double' ].includes( value ) ? value : '', 'solid' ),
    'border-color': styleProperty( 'border-color', {
        name: 'Border Color',
        type: 'color',
        help: 'Defaults to the text color.',
    }, sanitizeColor, 'currentColor' ),
    'border-radius': styleProperty( 'radius', {
        name: 'Corner Radius',
        type: 'size',
    }, radius ),

    'header-shadow': header( 'Shadow' ),
    shadow: classProperty( 'wprm-layout-shadow-', {
        name: 'Shadow',
        type: 'dropdown',
        options: {
            none: 'None',
            soft: 'Soft Shadow',
            hard: 'Hard Offset Shadow',
        },
    }, 'none' ),
    'shadow-color': styleProperty( 'shadow-color', {
        name: 'Shadow Color',
        type: 'color',
        help: 'Default is translucent black for soft shadows and black for hard shadows. Use an 8-digit hex code for transparency.',
        dependency: shadowDependency,
    }, sanitizeColor, 'default' ),
    'shadow-x': styleProperty( 'shadow-x', {
        name: 'Shadow Horizontal Offset',
        type: 'size',
        help: 'Default: 0 for soft shadows, 4px for hard shadows.',
        dependency: shadowDependency,
    }, offset ),
    'shadow-y': styleProperty( 'shadow-y', {
        name: 'Shadow Vertical Offset',
        type: 'size',
        help: 'Default: 4px.',
        dependency: shadowDependency,
    }, offset ),
    'shadow-blur': styleProperty( 'shadow-blur', {
        name: 'Shadow Blur',
        type: 'size',
        help: 'Default: 16px.',
        dependency: { id: 'shadow', value: 'soft' },
    }, blur ),

    'header-content': header( 'Content' ),
    'content-align': classProperty( 'wprm-column-content-', {
        name: 'Content Vertical Align',
        type: 'dropdown',
        help: 'Position the blocks inside this column when it is taller than its content, for example next to a taller column. Blocks placed directly in the column fill its width.',
        options: {
            default: 'Default',
            top: 'Top',
            middle: 'Middle',
            bottom: 'Bottom',
        },
    }, 'default' ),

    'header-effects': header( 'Effects' ),
    clip: toggleProperty( 'wprm-layout-clip', {
        name: 'Clip Content to Shape',
        help: 'Hide anything that overflows this element, for example image corners outside the corner radius.',
    } ),
    rotate: styleProperty( 'rotate', {
        name: 'Rotation',
        type: 'number',
        suffix: 'deg',
        help: 'Rotates this group and everything inside of it.',
    }, sanitizeAngle ),
    overlay: classProperty( 'wprm-layout-overlay-', {
        name: 'Overlay Position',
        type: 'dropdown',
        help: 'Place this container on top of its parent element, for example in the corner of a recipe image.',
        options: {
            none: 'None (normal flow)',
            'top-left': 'Top Left of Parent',
            'top-right': 'Top Right of Parent',
            'bottom-left': 'Bottom Left of Parent',
            'bottom-right': 'Bottom Right of Parent',
        },
    }, 'none' ),
    'overlay-x': styleProperty( 'overlay-x', {
        name: 'Overlay Horizontal Offset',
        type: 'size',
        help: 'Distance from the side of the parent, for example 10px or 5% of its width. Default: 10px.',
        dependency: overlayDependency,
    }, overlayOffset ),
    'overlay-y': styleProperty( 'overlay-y', {
        name: 'Overlay Vertical Offset',
        type: 'size',
        help: 'Distance from the top or bottom of the parent, for example 10px or 5% of its height. Default: 10px.',
        dependency: overlayDependency,
    }, overlayOffset ),

    'header-visibility': header( 'Visibility' ),
    'hide-empty': toggleProperty( 'wprm-layout-hide-empty', {
        name: 'Hide When Empty',
        help: 'Hide this element when the blocks inside of it do not output anything, for example a feature that is not available.',
    } ),
    'width-visibility': classProperty( 'wprm-layout-show-', {
        name: 'Show At Recipe Width',
        type: 'dropdown',
        help: 'Uses the recipe card width, not the screen width. Hidden elements can still be selected in the block list.',
        options: widthVisibilityOptions,
    }, 'always' ),
};

const surfaceProperties = [
    'header-spacing', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
    'narrow', 'narrow-padding-top', 'narrow-padding-right', 'narrow-padding-bottom', 'narrow-padding-left',
    'header-border', 'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width', 'border-style', 'border-color', 'border-radius',
    'header-shadow', 'shadow', 'shadow-color', 'shadow-x', 'shadow-y', 'shadow-blur',
];

const propertiesForElement = {
    container: [
        ...surfaceProperties,
        'header-effects', 'clip', 'rotate', 'overlay', 'overlay-x', 'overlay-y',
        'header-visibility', 'hide-empty', 'width-visibility',
    ],
    'column-container': [
        'header-visibility', 'hide-empty', 'width-visibility',
    ],
    column: [
        ...surfaceProperties,
        'header-content', 'content-align',
        'header-effects', 'clip',
        'header-visibility', 'hide-empty', 'width-visibility',
    ],
};

export default {
    widthBreakpoints,
    sanitizeLength,
    sanitizeAngle,
    sanitizeColor,
    sanitizeVariable,
    sanitizeSpacing: spacing,
    getStyleValue,
    properties,
    propertiesForElement,
};
