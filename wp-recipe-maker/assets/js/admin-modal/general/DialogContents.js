import React, { useEffect, useRef } from 'react';

import PanelCloseButton from '../recipe/shell/PanelCloseButton';

// The caller owns the dialog and its focus trap. Only the body scrolls.
export default function DialogContents( { titleId, title, headerActions, onClose, busy, children, footer } ) {
    const heading = useRef( null );
    useEffect( () => {
        // Disabling or replacing the submit button can drop focus onto the page behind the dialog.
        if ( undefined !== busy && document.activeElement === document.body ) {
            heading.current.focus();
        }
    }, [ busy ] );

    return (
        <>
            <div className="wprm-recipe-editor-dialog-header">
                <h2 id={ titleId } ref={ heading } tabIndex={ undefined !== busy ? -1 : undefined }>{ title }</h2>
                { headerActions }
                <PanelCloseButton className="wprm-recipe-editor-dialog-close" onClick={ onClose } disabled={ busy } />
            </div>
            <div className="wprm-recipe-editor-dialog-body">
                { children }
            </div>
            {
                // A step without actions, like Bulk Edit's list of actions, has no footer.
                footer
                &&
                <div className="wprm-recipe-editor-dialog-footer">
                    { footer }
                </div>
            }
        </>
    );
}
