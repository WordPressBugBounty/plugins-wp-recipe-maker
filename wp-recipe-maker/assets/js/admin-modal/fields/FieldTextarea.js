import React, { useContext } from 'react';

import FieldLabelContext from './FieldLabelContext';
 
const FieldTextarea = (props) => {
    // Named by its container's label, unless it has a name of its own.
    const labelId = useContext( FieldLabelContext );
    const ownName = props[ 'aria-label' ] || props[ 'aria-labelledby' ];

    return (
        <textarea
            id={ props.id }
            data-field={ props[ 'data-field' ] }
            aria-label={ props[ 'aria-label' ] }
            aria-required={ props[ 'aria-required' ] }
            aria-describedby={ props[ 'aria-describedby' ] }
            aria-invalid={ props[ 'aria-invalid' ] }
            aria-labelledby={ ownName ? props[ 'aria-labelledby' ] : ( labelId || undefined ) }
            value={props.value}
            placeholder={props.placeholder}
            onChange={(e) => {
                props.onChange(e.target.value);
            }}
            onBlur={(e) => {
                if ( props.onBlur ) {
                    props.onBlur(e.target.value);
                }
            }}
        />
    );
}
export default FieldTextarea;
