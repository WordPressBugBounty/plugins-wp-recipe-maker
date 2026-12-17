import React from 'react';

const classNamePrefix = 'wprm-dialog-select';

// Let selects in a scrolling dialog escape its body while remaining in the focus trap.
export const fixedDialogSelectMenu = {
    classNamePrefix,
    menuPosition: 'fixed',
    menuPlacement: 'auto',
    menuPortalTarget: null,
    // react-select 3 measures a fixed menu when it opens, so close it if the field scrolls away.
    closeMenuOnScroll: ( event ) => event.target.classList?.contains( 'wprm-recipe-editor-dialog-body' ),
    onKeyDown: ( event ) => {
        // Let the select handle Escape first when its menu is open.
        if ( 'Escape' === event.key && event.currentTarget.querySelector( `.${ classNamePrefix }__menu` ) ) {
            event.stopPropagation();
        }
    },
};

export default React.createContext( null );
