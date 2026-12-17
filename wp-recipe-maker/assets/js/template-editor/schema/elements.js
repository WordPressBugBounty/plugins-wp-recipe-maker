import LayoutSurface from './layout-surface';
import Blocks from './blocks';

// Layout elements and their properties come from the shared block description
// (includes/public/template-editor/blocks.json).
const layoutElementsData = Object.values( Blocks.layout.elements ).map( ( element ) => ( {
    id: element.class,
    description: element.description,
} ) );

// Backward compatible array of IDs
const layoutElements = layoutElementsData.map(({ id }) => id);

// Quick lookup for descriptions
const layoutElementDescriptions = layoutElementsData.reduce((acc, { id, description }) => {
    acc[id] = description || '';
    return acc;
}, {});

// Basic properties are always visible, surface/overlay/visibility properties follow in collapsed sections.
const propertiesForElement = {};
for ( const [ key, element ] of Object.entries( Blocks.layout.elements ) ) {
    propertiesForElement[ key ] = [ ...element.properties, ...LayoutSurface.propertiesForElement[ element.surface ] ];
}

// Manually entered colors can be anything, but must not break out of the style attribute or declaration.
const isSafeStyleValue = ( value ) => 'string' === typeof value && ! /["'<>;{}\\]|\/\*/.test( value );

const potentialProperties = {
    'text-color': {
        name: 'Text Color',
        type: 'color',
        styleToValue: ( style ) => LayoutSurface.getStyleValue( style, 'text-color' ) || 'inherit',
        valueToStyle: ( value ) => {
            if ( 'inherit' === value || ! isSafeStyleValue( value ) ) {
                return [];
            }
            return [ 'text-color: ' + value ];
        },
    },
    'background-color': {
        name: 'Background Color',
        type: 'color',
        styleToValue: ( style ) => LayoutSurface.getStyleValue( style, 'background-color' ) || 'inherit',
        valueToStyle: ( value ) => {
            if ( 'inherit' === value || ! isSafeStyleValue( value ) ) {
                return [];
            }
            return [ 'background-color: ' + value ];
        },
    },
    custom: {
        name: 'Custom Class',
        help: 'Should not start with wprm-',
        type: 'text',
        classesToValue: ( classes ) => {
            const otherClasses = classes.filter( ( c ) => ! c.startsWith( 'wprm-' ) );
            return otherClasses.join( ' ' );
        },
        valueToClasses: ( value ) => {
            return value.split( /\s+/ ).map( className => className.replace( /[^a-zA-Z0-9_-]/g, '' ) ).filter( Boolean );
        },
    },
    ...LayoutSurface.properties,
};

// Properties stored as classes, from the shared block description.
for ( const [ id, property ] of Object.entries( Blocks.layout.properties ) ) {
    if ( 'class' !== property.storage ) {
        continue;
    }
    potentialProperties[ id ] = {
        name: property.name,
        type: property.type,
        classesToValue: ( classes ) => Blocks.classesToValue( property, classes ),
        valueToClasses: ( value ) => Blocks.valueToClasses( property, value ),
    };
    if ( 'dropdown' === property.type ) {
        potentialProperties[ id ].options = Object.fromEntries( property.options.map( ( option ) => [ option.value, option.label ] ) );
    }
}

// Get the editable properties of a parsed layout element, with their current values.
const getProperties = ( shortcode ) => {
    let properties = {};
    const elementId = shortcode.id.replace('wprm-layout-', '');
    const structure = propertiesForElement.hasOwnProperty( elementId ) ? propertiesForElement[ elementId ] : false;
    const classes = shortcode.hasOwnProperty( 'classes' ) ? shortcode.classes : [];
    const style = shortcode.hasOwnProperty( 'style' ) ? shortcode.style : [];

    if ( structure ) {
        for ( let id of structure ) {
            let property = potentialProperties.hasOwnProperty(id) ? { ...potentialProperties[id] } : false;

            if ( property ) {
                property.id = id;

                if ( property.hasOwnProperty( 'classesToValue' ) ) {
                    property.value = property.classesToValue( classes );
                } else if ( property.hasOwnProperty( 'styleToValue' ) ) {
                    property.value = property.styleToValue( style );
                } else if ( property.hasOwnProperty( 'default' ) ) {
                    // Section headers display their default as label.
                    property.value = property.default;
                }

                properties[id] = property;
            }
        }
    }

    return properties;
}

const getClasses = ( properties ) => {
    let classes = [];

    for ( let property of Object.values(properties) ) {
        if ( property.value && property.hasOwnProperty( 'valueToClasses' ) ) {
            classes = classes.concat( property.valueToClasses( property.value ) );
        }
    }

    return classes;
}

const getStyle = ( properties ) => {
    let style = [];

    for ( let property of Object.values(properties) ) {
        if ( property.value && property.hasOwnProperty( 'valueToStyle' ) ) {
            style = style.concat( property.valueToStyle( property.value ) );
        }
    }

    return style;
}

export default {
    layoutElements,
    layoutElementDescriptions,
    propertiesForElement,
    potentialProperties,
    getProperties,
    getClasses,
    getStyle,
};