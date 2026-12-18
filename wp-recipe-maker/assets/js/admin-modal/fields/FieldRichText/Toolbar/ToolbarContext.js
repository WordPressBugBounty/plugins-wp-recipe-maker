import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ReactEditor, useSlateSelection, useSlateStatic } from 'slate-react';

import { scrollParent } from './FieldToolbar';

// Room between the panel and the edges it has to stay within.
const EDGE = 8;

/**
 * The part of the window where something inside a scroll area can be seen: that area's
 * inside (without its scrollbars), within the browser window.
 *
 * @param {Element|null} scroller The scroll area, null for the window.
 * @return {Object} { top, right, bottom, left } in viewport pixels.
 */
const visibleArea = ( scroller ) => {
    const area = { top: 0, left: 0, right: window.innerWidth, bottom: window.innerHeight };

    if ( scroller ) {
        const rect = scroller.getBoundingClientRect();
        const left = rect.left + scroller.clientLeft;
        const top = rect.top + scroller.clientTop;

        area.left = Math.max( area.left, left );
        area.top = Math.max( area.top, top );
        area.right = Math.min( area.right, left + scroller.clientWidth );
        area.bottom = Math.min( area.bottom, top + scroller.clientHeight );
    }

    return area;
};

/**
 * What belongs to the text at the cursor: its link, temperature or inline ingredient, and
 * the name suggestions of an ingredient, unit or equipment field.
 *
 * Under the recipe editor's top bar the toolbar is far from the text, so this opens at the
 * text instead (docs/plans/archive/20.0.0-recipe-modal.md, section 20, item 24): under the line
 * with the cursor, or under the field for name suggestions. The same from the compact toolbar
 * at the field (FieldToolbar.js), which would otherwise grow over what is above it; there it
 * stays within the visible part of the window's scroll area. Elsewhere it stays a row of the
 * toolbar.
 *
 * @param {Object}  props
 * @param {boolean} props.underField Whether it belongs to the whole field (suggestions)
 *                                   instead of the text at the cursor.
 */
const ToolbarContext = ( props ) => {
    const editor = useSlateStatic();
    const selection = useSlateSelection();
    const element = useRef( null );
    const [ position, setPosition ] = useState( null );

    const place = useRef( null );
    place.current = () => {
        const node = element.current;
        // Also from a toolbar at the field (FieldToolbar.js): a row in it would make it grow over
        // what is above.
        const toolbar = node ? node.closest( '.wprm-admin-modal-toolbar-below .wprm-admin-modal-toolbar, .wprm-admin-modal-toolbar-at-field' ) : null;

        // Not under the top bar or at the field, or nothing to show: a plain row.
        if ( ! toolbar || ! node.childElementCount ) {
            setPosition( null );
            return;
        }

        let anchor = null;
        try {
            anchor = props.underField || ! editor.selection
                ? ReactEditor.toDOMNode( editor, editor ).getBoundingClientRect()
                : ReactEditor.toDOMRange( editor, editor.selection ).getBoundingClientRect();
        } catch ( e ) {
            anchor = null;
        }

        // The toolbar is the containing block (it is a size container), so place within it.
        const origin = toolbar.getBoundingClientRect();

        // No place at the text to be found: right under the bar, where it is never lost.
        if ( ! anchor || ( ! anchor.width && ! anchor.height && ! anchor.top ) ) {
            const fallback = { top: Math.round( origin.height ), left: 20 };
            setPosition( ( current ) => current && current.top === fallback.top && current.left === fallback.left ? current : fallback );
            return;
        }

        const width = node.offsetWidth;
        const height = node.offsetHeight;
        const below = anchor.bottom + 6;
        const above = anchor.top - height - 6;
        let next;

        if ( toolbar.classList.contains( 'wprm-admin-modal-toolbar-at-field' ) ) {
            // From the compact toolbar in a window, inside the window's scroll area, which
            // hides what goes past its edges: stay within its visible part, narrower if needed.
            const area = visibleArea( scrollParent( toolbar ) );
            // At most the 560px of the stylesheet (general/rich-text.scss).
            const maxWidth = Math.max( 0, Math.min( 560, Math.floor( area.right - area.left - 2 * EDGE ) ) );
            const shown = Math.min( width, maxWidth );
            const left = Math.max( area.left + EDGE, Math.min( anchor.left, area.right - EDGE - shown ) );

            // Under the line, or over it when only that has room; with room on neither side,
            // where it is seen best, even over the text.
            let top = below;
            if ( below + height > area.bottom - EDGE ) {
                top = above >= area.top + EDGE ? above : Math.max( area.top + EDGE, area.bottom - EDGE - height );
            }

            next = { top: Math.round( top - origin.top ), left: Math.round( left - origin.left ), maxWidth };
        } else {
            const top = below + height > window.innerHeight - 8 && above > origin.bottom ? above : below;
            const left = Math.max( 8, Math.min( anchor.left, window.innerWidth - width - 8 ) );

            next = { top: Math.round( top - origin.top ), left: Math.round( left - origin.left ) };
        }

        setPosition( ( current ) => current && current.top === next.top && current.left === next.left && current.maxWidth === next.maxWidth ? current : next );
    };

    // After every render: the cursor moved, or what is shown changed size.
    useLayoutEffect( () => {
        place.current();
    } );

    // And while the editor scrolls or the window changes size.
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
            className={ `wprm-admin-modal-toolbar-context${ position ? ' wprm-admin-modal-toolbar-context-at-text' : '' }` }
            style={ position ? { top: position.top, left: position.left, maxWidth: position.maxWidth } : undefined }
            // Read by the layout effect through the selection: keeps this in step with the cursor.
            data-selection={ selection ? 'set' : 'none' }
        >
            { props.children }
        </div>
    );
};

export default ToolbarContext;
