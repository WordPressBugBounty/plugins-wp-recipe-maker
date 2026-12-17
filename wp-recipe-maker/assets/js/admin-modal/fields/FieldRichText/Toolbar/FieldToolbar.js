import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ReactEditor, useSlateStatic } from 'slate-react';

// Room between the toolbar and the field.
const GAP = 4;

/**
 * The nearest ancestor that scrolls, whose visible part the toolbar has to stay in.
 *
 * @param {Element} element
 * @return {Element|null}
 */
export const scrollParent = ( element ) => {
    for ( let parent = element.parentElement; parent; parent = parent.parentElement ) {
        const overflow = window.getComputedStyle( parent ).overflowY;
        if ( 'auto' === overflow || 'scroll' === overflow ) {
            return parent;
        }
    }
    return null;
};

/**
 * The text toolbar of a field in a window that asks for it at the field (FieldToolbarContext
 * in general/Toolbar.js): just above the field and aligned to its right, so in a form it
 * takes the empty end of the field's label line, and on a List text row, which has no label
 * line, it floats over the row above. It takes no room, so nothing moves.
 *
 * Where there is no room above in the visible part of the scroll area (the field is at its
 * top), it goes just below the field instead. Narrower than the toolbar, the field lets the
 * toolbar run on to its left, but never past the scroll area's left edge.
 *
 * Rendered next to the field's editable element, so both have the same offset parent:
 * the windows make the field's parent the positioned one.
 *
 * @param {Object} props
 * @param {*}      props.children The toolbar's buttons.
 */
const FieldToolbar = ( props ) => {
    const editor = useSlateStatic();
    const element = useRef( null );
    const [ position, setPosition ] = useState( null );

    const place = useRef( null );
    place.current = () => {
        const node = element.current;
        let field = null;
        try {
            field = ReactEditor.toDOMNode( editor, editor );
        } catch ( e ) {
            field = null;
        }

        if ( ! node || ! field || node.offsetParent !== field.offsetParent ) {
            return;
        }

        const width = node.offsetWidth;
        const height = node.offsetHeight;
        const fieldRect = field.getBoundingClientRect();
        const scroller = scrollParent( field );
        const area = scroller ? scroller.getBoundingClientRect() : { top: 0, left: 0 };

        const below = fieldRect.top - height - GAP < area.top;
        const top = below ? field.offsetTop + field.offsetHeight + GAP : field.offsetTop - height - GAP;
        const viewportLeft = Math.max( area.left + GAP, fieldRect.right - width );
        const left = field.offsetLeft + Math.round( viewportLeft - fieldRect.left );

        setPosition( ( current ) => current && current.top === top && current.left === left && current.below === below ? current : { top, left, below } );
    };

    // After every render: the field changed size, or what the toolbar shows did.
    useLayoutEffect( () => {
        place.current();
    } );

    // And while the window scrolls (above or below) or changes size.
    useEffect( () => {
        const update = () => place.current();
        window.addEventListener( 'scroll', update, true );
        window.addEventListener( 'resize', update );

        return () => {
            window.removeEventListener( 'scroll', update, true );
            window.removeEventListener( 'resize', update );
        };
    }, [] );

    return (
        <div
            ref={ element }
            className={ `wprm-admin-modal-toolbar wprm-admin-modal-toolbar-at-field${ position && position.below ? ' wprm-admin-modal-toolbar-at-field-below' : '' }` }
            style={ position ? { top: position.top, left: position.left } : { visibility: 'hidden' } }
            onMouseDown={ ( event ) => {
                event.preventDefault();
            } }
        >
            { props.children }
        </div>
    );
};

export default FieldToolbar;
