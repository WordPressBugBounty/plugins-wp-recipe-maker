import { __wprm } from 'Shared/Translations';

const panText = ( pan, row ) => {
    if ( ! row.servings_advanced_enabled || '0' === row.servings_advanced_enabled || ! pan ) {
        return '';
    }
    const round = 'round' === pan.shape;
    const sizes = round ? [ pan.diameter ] : [ pan.width, pan.length ];
    if ( Number( pan.height ) > 0 ) {
        sizes.push( pan.height );
    }
    const shape = round ? __wprm( 'Round' ) : __wprm( 'Rectangle' );
    if ( ! sizes.some( ( size ) => Number( size ) > 0 ) ) {
        return shape;
    }
    const dimensions = sizes.map( ( size ) => Number( size ) > 0 ? size : '—' ).join( ' × ' );
    return `${ shape } · ${ dimensions } ${ 'cm' === pan.unit ? __wprm( 'cm' ) : __wprm( 'inch' ) }`;
};

export const recipeDetailColumns = () => {
    const conversion = wprm_admin_modal.unit_conversion;
    const systems = conversion && conversion.systems;
    const unitLabels = {
        '1': systems?.[1]?.label || __wprm( 'Unit System 1' ),
        '2': systems?.[2]?.label || __wprm( 'Unit System 2' ),
    };
    unitLabels.default = systems && unitLabels[ conversion.default_system ] ? `${ __wprm( 'Use Default' ) } (${ unitLabels[ conversion.default_system ] })` : __wprm( 'Use Default' );

    const choiceColumn = ( id, label, labels, fallback ) => {
        const text = ( value ) => labels[ value ] || labels[ fallback ];
        return {
            id,
            Header: label,
            accessor: id,
            width: 180,
            sortable: false,
            filter: { type: 'options', options: Object.keys( labels ).map( ( value ) => ( { value, label: labels[ value ] } ) ) },
            exportValue: text,
            Cell: ( row ) => text( row.value ),
        };
    };

    return [
        {
            id: 'servings_nutrition',
            Header: __wprm( 'Nutrition Servings' ),
            accessor: 'servings_nutrition',
            width: 140,
            filter: { type: 'number' },
            exportValue: ( value ) => value || '',
            Cell: ( row ) => row.value || '',
        },
        choiceColumn( 'unit_system', __wprm( 'Original Unit System' ), unitLabels, 'default' ),
        choiceColumn( 'ingredient_links_type', __wprm( 'Ingredient Link Type' ), {
            global: __wprm( 'Global links' ), custom: __wprm( 'Custom links for this recipe only' ),
        }, 'global' ),
        {
            id: 'servings_advanced',
            Header: __wprm( 'Baking Pan' ),
            accessor: 'servings_advanced',
            fields: [ 'servings_advanced', 'servings_advanced_enabled' ],
            width: 185,
            sortable: false,
            filter: { type: 'options', options: [
                { value: 'yes', label: __wprm( 'Has a baking pan' ) },
                { value: 'no', label: __wprm( 'No baking pan' ) },
            ] },
            exportValue: panText,
            Cell: ( row ) => panText( row.value, row.original ),
        },
    ];
};
