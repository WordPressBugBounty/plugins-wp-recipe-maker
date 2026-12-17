import React, { forwardRef } from 'react';

import { __wprm } from 'Shared/Translations';

/**
 * Shared icon close button for recipe editor panels and dialogs (Checks, Preview,
 * Preferences, Upgrades, EditorDialog).
 */
const PanelCloseButton = forwardRef( ( { className = '', onClick, disabled }, ref ) => (
    <button
        ref={ ref }
        type="button"
        className={ `wprm-recipe-editor-panel-close${ className ? ` ${ className }` : '' }` }
        aria-label={ __wprm( 'Close' ) }
        disabled={ disabled }
        onClick={ onClick }
    >
        <svg viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" focusable="false">
            <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
        </svg>
    </button>
) );

export default PanelCloseButton;
