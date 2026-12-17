import { useEffect } from 'react';

// Windows that follow the keyboard now; the last one to go clears what they set.
let users = 0;

/**
 * An on-screen keyboard covers the bottom of the screen without making the page smaller.
 * While `enabled`, this tells the styles what is still in sight: the class
 * `wprm-modal-keyboard-open` on the root and the variables `--wprm-modal-keyboard`,
 * `--wprm-modal-viewport-height` and `--wprm-modal-viewport-top`. A window that uses them
 * fits what is visible, so its bars stay in sight: the recipe editor (recipe/layouts.scss)
 * and the `select` window (general/frame.scss).
 *
 * @param {boolean} enabled Whether the window follows the keyboard, like on a small screen.
 */
const useKeyboardViewport = ( enabled ) => {
    useEffect( () => {
        const viewport = window.visualViewport;

        if ( ! enabled || ! viewport ) {
            return undefined;
        }

        const root = document.documentElement;
        const clear = () => {
            root.classList.remove( 'wprm-modal-keyboard-open' );
            [ '--wprm-modal-keyboard', '--wprm-modal-viewport-height', '--wprm-modal-viewport-top' ].forEach( ( name ) => root.style.removeProperty( name ) );
        };
        const update = () => {
            // A keyboard, not a browser bar that slides away or a pinch zoom.
            if ( 120 < window.innerHeight - viewport.height && 1.05 > viewport.scale ) {
                root.style.setProperty( '--wprm-modal-keyboard', `${ Math.max( 0, Math.round( window.innerHeight - viewport.height - viewport.offsetTop ) ) }px` );
                root.style.setProperty( '--wprm-modal-viewport-height', `${ Math.round( viewport.height ) }px` );
                root.style.setProperty( '--wprm-modal-viewport-top', `${ Math.round( viewport.offsetTop ) }px` );
                root.classList.add( 'wprm-modal-keyboard-open' );
            } else {
                clear();
            }
        };

        users++;
        update();
        viewport.addEventListener( 'resize', update );
        viewport.addEventListener( 'scroll', update );

        return () => {
            viewport.removeEventListener( 'resize', update );
            viewport.removeEventListener( 'scroll', update );
            users--;
            // A window over the editor that closes leaves the editor's values in place.
            if ( ! users ) {
                clear();
            }
        };
    }, [ enabled ] );
};

export default useKeyboardViewport;
