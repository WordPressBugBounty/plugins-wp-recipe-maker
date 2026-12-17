/**
 * The splash after a major update (WPRM_Whats_New::render(), mockup m1) and the links that open
 * "Go back to version 10.9" (data-wprm-go-back), on every page with the admin scripts.
 *
 * Without this script the splash shows every screen one under the other and the go-back links go
 * to a page that opens the window.
 *
 * @since 20.0.0
 */
import '../../css/admin/whats-new.scss';

const ready = ( callback ) => {
    if ( 'loading' !== document.readyState ) {
        callback();
    } else {
        document.addEventListener( 'DOMContentLoaded', callback );
    }
};

/**
 * Open the go-back window when the dialog frame is on this page.
 *
 * @return {boolean} Whether it opened.
 */
const openGoBack = () => {
    if ( window.WPRM_Modal && 'function' === typeof window.WPRM_Modal.open ) {
        window.WPRM_Modal.open( 'go-back', {}, true );
        return true;
    }
    return false;
};

/**
 * The modal renders after this script: wait for it a few seconds.
 *
 * @param {number} tries Tries left.
 */
const openGoBackWhenReady = ( tries = 50 ) => {
    if ( ! openGoBack() && 0 < tries ) {
        window.setTimeout( () => openGoBackWhenReady( tries - 1 ), 100 );
    }
};

/**
 * Screens as tabs: arrow keys, Home and End move between them (WAI-ARIA tabs, automatic
 * activation). Focus starts on the heading.
 *
 * @param {HTMLElement} splash The splash.
 */
const setUpSplash = ( splash ) => {
    const tablist = splash.querySelector( '[role="tablist"]' );
    const tabs = tablist ? Array.from( tablist.querySelectorAll( '[role="tab"]' ) ) : [];
    const panels = tabs.map( ( tab ) => document.getElementById( tab.getAttribute( 'aria-controls' ) ) );

    if ( tabs.length && panels.every( Boolean ) ) {
        tablist.hidden = false;
        splash.classList.add( 'wprm-whats-new-tabbed' );

        panels.forEach( ( panel, index ) => {
            panel.setAttribute( 'role', 'tabpanel' );
            panel.setAttribute( 'aria-labelledby', tabs[ index ].id );
            panel.tabIndex = 0;
        } );

        const select = ( index, focus ) => {
            tabs.forEach( ( tab, tabIndex ) => {
                const selected = tabIndex === index;
                tab.setAttribute( 'aria-selected', selected ? 'true' : 'false' );
                tab.tabIndex = selected ? 0 : -1;
                panels[ tabIndex ].hidden = ! selected;
            } );
            if ( focus ) {
                tabs[ index ].focus();
            }
        };

        tabs.forEach( ( tab, index ) => {
            tab.addEventListener( 'click', () => select( index, false ) );
            tab.addEventListener( 'keydown', ( event ) => {
                let next = null;
                if ( 'ArrowRight' === event.key ) {
                    next = ( index + 1 ) % tabs.length;
                } else if ( 'ArrowLeft' === event.key ) {
                    next = ( index - 1 + tabs.length ) % tabs.length;
                } else if ( 'Home' === event.key ) {
                    next = 0;
                } else if ( 'End' === event.key ) {
                    next = tabs.length - 1;
                }
                if ( null !== next ) {
                    event.preventDefault();
                    select( next, true );
                }
            } );
        } );

        select( Math.max( 0, tabs.findIndex( ( tab ) => 'true' === tab.getAttribute( 'aria-selected' ) ) ), false );
    }

    // "Continue to Manage" goes to the page that was asked for, with its #/… part too. The link
    // first tells the site that the splash is dealt with; the site then sends the browser on to
    // the page's own address, and the browser keeps the #/… part.
    const continueLink = splash.querySelector( '.wprm-whats-new-continue' );
    if ( continueLink && '1' === splash.dataset.keepHash && window.location.hash ) {
        continueLink.href = continueLink.href.split( '#' )[0] + window.location.hash;
    }

    const heading = document.getElementById( 'wprm-whats-new-title' );
    if ( heading ) {
        heading.focus();
    }
};

ready( () => {
    const splash = document.getElementById( 'wprm-whats-new-splash' );
    if ( splash ) {
        setUpSplash( splash );
    }

    document.addEventListener( 'click', ( event ) => {
        const link = event.target && event.target.closest ? event.target.closest( '[data-wprm-go-back]' ) : null;
        if ( link && openGoBack() ) {
            event.preventDefault();
        }
    } );

    if ( '1' === new URLSearchParams( window.location.search ).get( 'go-back' ) ) {
        openGoBackWhenReady();
    }
} );
