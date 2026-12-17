import React, { useEffect, useRef } from 'react';

import { __wprm } from 'Shared/Translations';

/**
 * The full-screen steps of the guided start and the example: the plugin's name, the steps
 * "Your recipe → Its post → The look" and what the screen offers on the right ("Finish later",
 * the example's badge). Over the whole admin, like the Template Editor; Escape is left to the
 * screen's own buttons, so nothing is lost by a key press.
 *
 * Focus moves to the screen's heading when a step opens, and again when its content is replaced
 * (`ready` changes, like loading → loaded), as long as the person did not move it elsewhere in
 * the meantime: focus is never left on the page's body.
 *
 * @param {Object}  props
 * @param {string}  props.label    Name of the screen, for screen readers.
 * @param {number}  props.step     The step shown (1-3), 4 when all are done, 0 without steps.
 * @param {Array}   props.skipped  Steps (1-3) the person left out: shown without a tick.
 * @param {boolean} props.noLook   Leave out step 3: the person may not change the look.
 * @param {string}  props.ready    What the screen shows now ('loading', 'ready', 'failed' …).
 * @param {Object}  props.right    What goes on the right of the bar.
 * @param {Object}  props.children The screen.
 * @return {JSX.Element}
 */
const Screen = ( { label, step = 0, skipped = [], noLook = false, ready = '', right = null, children } ) => {
    const screen = useRef( null );
    const first = useRef( true );

    useEffect( () => {
        document.body.classList.add( 'wprm-home-screen-open' );
        return () => document.body.classList.remove( 'wprm-home-screen-open' );
    }, [] );

    useEffect( () => {
        const heading = screen.current ? screen.current.querySelector( 'h1' ) : null;
        const active = document.activeElement;
        const lost = ! active || active === document.body || ! document.body.contains( active );
        // The first time always; later only when focus was lost with the replaced content.
        if ( heading && ( first.current || lost ) ) {
            heading.setAttribute( 'tabindex', '-1' );
            heading.focus();
        }
        first.current = false;
    }, [ step, ready ] );

    const steps = [
        __wprm( 'Your recipe' ),
        __wprm( 'Its post' ),
    ];
    if ( ! noLook ) {
        steps.push( __wprm( 'The look' ) );
    }

    return (
        <div ref={ screen } className="wprm-home-screen" role="region" aria-label={ label }>
            <div className="wprm-home-screen-bar">
                <div className="wprm-home-screen-brand">
                    <span className="wprm-home-screen-logo" aria-hidden="true" />
                    WP Recipe Maker
                </div>
                {
                    0 < step
                    &&
                    <ol className="wprm-home-screen-steps">
                        {
                            steps.map( ( name, index ) => {
                                const number = index + 1;
                                let state = number < step ? 'done' : ( number === step ? 'current' : 'todo' );
                                if ( 'done' === state && skipped.includes( number ) ) {
                                    state = 'skipped';
                                }
                                return (
                                    <li key={ number } className={ `wprm-home-screen-step-${ state }` } aria-current={ 'current' === state ? 'step' : undefined }>
                                        <span className="wprm-home-screen-step-mark" aria-hidden="true">{ 'done' === state ? '' : number }</span>
                                        <span className="screen-reader-text">{ 'done' === state ? __wprm( 'Done:' ) : '' }{ 'skipped' === state ? __wprm( 'Left out:' ) : '' } </span>
                                        { name }
                                        { 'skipped' === state && <span className="wprm-home-screen-step-note" aria-hidden="true"> · { __wprm( 'left out' ) }</span> }
                                    </li>
                                );
                            } )
                        }
                    </ol>
                }
                <div className="wprm-home-screen-right">{ right }</div>
            </div>
            <div className="wprm-home-screen-body">
                { children }
            </div>
        </div>
    );
};
export default Screen;
