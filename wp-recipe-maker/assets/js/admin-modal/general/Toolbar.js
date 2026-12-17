import React from 'react';
import ReactDOM from 'react-dom';

/**
 * Where a window wants the text toolbar of its rich text fields.
 *
 * - false (the default): in `#wprm-admin-modal-toolbar-container`, a place of its own the
 *   window has, like the recipe editor's bar under its header.
 * - true: at the field, just above it on the right, in the compact form with only what a
 *   summary or a note takes (fields/FieldRichText/Toolbar/FieldToolbar.js). For the windows
 *   outside the recipe editor: Idea, roundup item and List.
 */
export const FieldToolbarContext = React.createContext( false );

const Toolbar = (props) => {
    const toolbarContainer = document.getElementById( 'wprm-admin-modal-toolbar-container' );

    if ( ! toolbarContainer ) {
        return null;
    } else {
        return ReactDOM.createPortal(
            <div
                className="wprm-admin-modal-toolbar"
                onMouseDown={ (event) => {
                    event.preventDefault();
                }}
            >
                { props.children }
            </div>,
            toolbarContainer,
        );
    }
}
export default Toolbar;