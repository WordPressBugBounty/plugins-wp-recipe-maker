import { useEffect, useState } from 'react';

import useKeyboardViewport from '../../general/useKeyboardViewport';
import useMediaQuery from './useMediaQuery';

/**
 * Responsive layout breakpoints, narrow-content tracking, and mobile on-screen keyboard
 * viewport CSS variables (docs/plans/archive/20.0.0-recipe-modal.md, section 14).
 *
 * @param {Object} contentRef Ref to the scrollable editor content element.
 * @return {Object} { docked, narrow, phone, compact, layout, railLayout, contentNarrow }.
 */
// From this width the Checks and Preview panels sit next to the form; below it they lie over it.
export const DOCKED_QUERY = '(min-width: 1440px)';

const useEditorViewport = ( contentRef ) => {
    const docked = useMediaQuery( DOCKED_QUERY );
    const narrow = useMediaQuery( '(max-width: 1099px)' );
    const phone = useMediaQuery( '(max-width: 781px)' );
    const compact = useMediaQuery( '(max-height: 599px)' );
    const layout = phone ? 'phone' : ( narrow ? 'tablet' : 'desktop' );
    const railLayout = phone || ( narrow && compact ) ? 'sheet' : ( narrow ? 'strip' : 'rail' );

    // An on-screen keyboard covers the bottom of the screen: the editor fits what is still in
    // sight, so its top bar stays and a phone's text toolbar sits right above the keyboard
    // (layouts.scss).
    useKeyboardViewport( narrow );

    // A narrow editor column (a smaller screen, or Checks docked beside it) adjusts row density.
    const [ contentNarrow, setContentNarrow ] = useState( false );
    useEffect( () => {
        const element = contentRef.current;
        if ( ! element || 'undefined' === typeof window.ResizeObserver ) {
            return undefined;
        }

        const observer = new window.ResizeObserver( ( entries ) => {
            const width = entries[0] ? entries[0].contentRect.width : element.clientWidth;
            setContentNarrow( 900 > width );
        } );
        observer.observe( element );

        return () => observer.disconnect();
    }, [ contentRef ] );

    return {
        docked,
        narrow,
        phone,
        compact,
        layout,
        railLayout,
        contentNarrow,
    };
};

export default useEditorViewport;
