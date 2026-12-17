import React from 'react';

/** Preserve toolbar selection on pointer down and expose the same action to keyboards. */
export default function DialogButton( { onActivate, children, ...props } ) {
    return <span { ...props } role="button" tabIndex={ 0 }
        onMouseDown={ onActivate }
        onKeyDown={ event => {
            if ( 'Enter' === event.key || ' ' === event.key ) {
                event.preventDefault();
                onActivate( event );
            }
        } }
    >{ children }</span>;
}
