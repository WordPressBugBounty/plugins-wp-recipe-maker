import React from 'react';
import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import ManageIcon from '../table/icons';

const stepLabel = ( step ) => step.name || ( step.tip ? __wprm( 'Tip' ) : '' );

export const instructionsExport = ( preview ) => ( preview?.groups || [] ).flatMap( ( group ) => [
    group.name,
    ...group.steps.map( ( step ) => [ stepLabel( step ), step.text ].filter( Boolean ).join( ': ' ) || ( step.photo ? __wprm( 'Step photo' ) : '' ) ),
] ).filter( Boolean ).join( '; ' );

export default function InstructionsCell( { preview } ) {
    if ( ! preview || ! preview.groups.length ) {
        return null;
    }

    let number = 0;

    return <div className="wprm-manage-instructions">
        { preview.steps > 0 && <span className="wprm-manage-muted">
            { formatText( __wprm( 'Steps with photos: %photos%/%steps%' ), preview ) }
        </span> }
        { preview.groups.filter( ( group ) => group.name || group.steps.length ).map( ( group, index ) => (
            <div key={ index } className="wprm-manage-instruction-group">
                { group.name && <strong>{ group.name }</strong> }
                { group.steps.map( ( step, i ) => <div key={ i } className="wprm-manage-instruction">
                    <span className="wprm-manage-muted">{ step.tip ? __wprm( 'Tip' ) : `${ ++number }.` }</span>
                    <div>
                        { step.name && <strong>{ step.name } </strong> }
                        { step.text }
                        { step.photo && <span title={ __wprm( 'Step photo' ) }> <ManageIcon type="image" size={ 12 } /><span className="screen-reader-text">{ __wprm( 'Step photo' ) }</span></span> }
                    </div>
                </div> ) }
            </div>
        ) ) }
    </div>;
}

export const instructionFilters = () => [
    {
        id: 'step_photos',
        Header: __wprm( 'Step photos' ),
        options: [
            { value: 'any', label: __wprm( 'Has step photos' ) },
            { value: 'none', label: __wprm( 'No step photos' ) },
            { value: 'missing', label: __wprm( 'At least one step is missing a photo' ) },
            { value: 'all_steps', label: __wprm( 'Every step has a photo' ) },
        ],
    },
    {
        id: 'step_ingredients',
        Header: __wprm( 'Ingredients in instructions' ),
        options: [
            { value: 'inline', label: __wprm( 'Has inline ingredients' ) },
            { value: 'no_inline', label: __wprm( 'No inline ingredients' ) },
            { value: 'associated', label: __wprm( 'Has associated ingredients' ) },
            { value: 'no_associated', label: __wprm( 'No associated ingredients' ) },
            { value: 'either', label: __wprm( 'Has inline or associated ingredients' ) },
            { value: 'both', label: __wprm( 'Has both inline and associated ingredients' ) },
            { value: 'neither', label: __wprm( 'Has neither inline nor associated ingredients' ) },
        ],
    },
];
