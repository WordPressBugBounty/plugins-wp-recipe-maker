import React, { useContext } from 'react';

import FieldLabelContext from './FieldLabelContext';
 
const FieldText = (props) => {
    // Named by its container's label, unless it has a name of its own.
    const labelId = useContext( FieldLabelContext );
    const ownName = props[ 'aria-label' ] || props[ 'aria-labelledby' ];

    const disabled = props.hasOwnProperty( 'disabled' ) ? props.disabled : false;
    const type = props.hasOwnProperty( 'type' ) ? props.type : 'text';

    return (
        <input
            type={ type }
            min={ props.hasOwnProperty( 'min' ) ? props.min : null }
            max={ props.hasOwnProperty( 'max' ) ? props.max : null }
            step={ props.hasOwnProperty( 'step' ) ? props.step : null }
            disabled={ disabled }
            readOnly={ !! props.readOnly }
            name={props.name}
            id={ props.id }
            data-field={ props[ 'data-field' ] }
            aria-label={ props[ 'aria-label' ] }
            aria-required={ props[ 'aria-required' ] }
            aria-describedby={ props[ 'aria-describedby' ] }
            aria-invalid={ props[ 'aria-invalid' ] }
            aria-labelledby={ ownName ? props[ 'aria-labelledby' ] : ( labelId || undefined ) }
            className={props.className || ''}
            value={props.value}
            placeholder={props.placeholder}
            autoFocus={ !! props.autoFocus }
            onChange={(e) => {
                props.onChange( e.target.value );
            }}
            onBlur={(e) => {
                if ( props.onBlur ) {
                    props.onBlur( e.target.value );
                }
            }}
            onKeyDown={(e) => {
                if ( 'number' === props.type ) {
                    // Don't allow dash in number field as it breaks the value.
                    if ( '-' === e.key ) {
                        e.preventDefault();
                    }
                }
                
                if ( props.onKeyDown ) {
                    props.onKeyDown(e);
                }
            }}
        />
    );
}
export default FieldText;
