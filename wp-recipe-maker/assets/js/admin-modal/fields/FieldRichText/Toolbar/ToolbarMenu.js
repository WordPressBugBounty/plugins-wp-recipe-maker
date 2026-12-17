import React, { useEffect, useRef, useState } from 'react';

/**
 * A menu in the text toolbar, like the less common characters. The toolbar keeps the focus
 * in the field (it prevents mouse-down), so the menu works on the field's selection.
 *
 * Its content stays mounted while closed: a button that opens a dialog must still be there
 * when the dialog answers.
 *
 * @param {Object} props
 * @param {*}      props.label    Text on the button.
 * @param {string} props.title    Optional. Its name, for a label that is a symbol like "⋯".
 * @param {string} props.tool     Id for `data-tool`.
 * @param {bool}   props.grid     Lay the buttons out as a grid, for characters.
 * @param {bool}   props.noCaret  No arrow after the label, for "⋯".
 * @param {*}      props.children The menu's buttons.
 */
const ToolbarMenu = ( props ) => {
    const [ open, setOpen ] = useState( false );
    const root = useRef( null );

    // A press anywhere else closes it, so only one menu is open at a time.
    useEffect( () => {
        if ( ! open ) {
            return undefined;
        }

        const onMouseDown = ( event ) => {
            if ( root.current && ! root.current.contains( event.target ) ) {
                setOpen( false );
            }
        };
        document.addEventListener( 'mousedown', onMouseDown, true );

        return () => document.removeEventListener( 'mousedown', onMouseDown, true );
    }, [ open ] );

    return (
        <span ref={ root } className="wprm-admin-modal-toolbar-menu" data-tool={ props.tool }>
            <span
                role="button"
                aria-haspopup="true"
                aria-expanded={ open }
                aria-label={ props.title }
                title={ props.title }
                className={ `wprm-admin-modal-toolbar-button wprm-admin-modal-toolbar-button-text${ open ? ' wprm-admin-modal-toolbar-button-active' : '' }` }
                onMouseDown={ ( event ) => {
                    event.preventDefault();
                    setOpen( ! open );
                } }
            >
                { props.label }
                { ! props.noCaret && <span className="wprm-admin-modal-toolbar-caret" aria-hidden="true" /> }
            </span>
            <span
                className={ `wprm-admin-modal-toolbar-popover${ props.grid ? ' wprm-admin-modal-toolbar-popover-grid' : '' }` }
                hidden={ ! open }
                // After the pressed button did its work.
                onClick={ () => setOpen( false ) }
            >{ props.children }</span>
        </span>
    );
};
export default ToolbarMenu;
