import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';

import { __wprm } from './Translations';
import { REQUEST_FAILURE_EVENT } from './RequestFailure';
import { addFailure, buildReport, emptyFailures, environment, failureText, mailtoHref, plainSentence, repeatLines } from './RequestFailureMessages';
import TechnicalDetails, { ContactSupport } from './TechnicalDetails';

/**
 * The one host for failed-request notices on every WPRM admin screen. Installed by the wprm-shared
 * bundle, it answers the event every copy of showRequestFailure() sends (Free, Premium, non-React
 * admin code), so all of them end up in the same notice with the same repeat handling.
 *
 * Nothing is rendered until the first failure; the root is then appended to document.body, outside
 * react-modal's app element, so it can sit on top of the recipe editor and the other WPRM modals.
 *
 * A failure is never lost: when its notice cannot be built (synchronously, before detail.handled is
 * set) showRequestFailure() falls back to alert(), and when it cannot be rendered (later, in React)
 * the error boundary closes the notice and shows the same alert().
 */
export function installRequestFailureHost( win = window ) {
    const doc = win.document;

    if ( ! doc || win.WPRMRequestFailureHost ) {
        return;
    }
    win.WPRMRequestFailureHost = true;

    let root = null;
    let failures = emptyFailures();
    // Each opening gets its own key, so a failure arriving while the last notice closes starts fresh.
    let opening = 0;
    // Opened from a screen's own "Details" link: the technical details start open.
    let detailsFirst = false;

    const render = () => {
        root.render(
            failures.entries.length
                ? (
                    <NoticeBoundary key={ opening } failure={ failures.entries[ 0 ].failure } onError={ renderFailed }>
                        <RequestFailureNotice failures={ failures } onClose={ close } win={ win } detailsOpenAtFirst={ detailsFirst } />
                    </NoticeBoundary>
                )
                : null
        );
    };

    const close = () => {
        failures = emptyFailures();
        render();
    };

    const renderFailed = ( failure ) => {
        close();
        win.alert( plainSentence( failure ) );
    };

    doc.addEventListener( REQUEST_FAILURE_EVENT, ( event ) => {
        const detail = event.detail;
        if ( ! detail || ! detail.failure ) {
            return;
        }

        try {
            const next = addFailure( failures, detail.failure );
            // Everything the notice will show, built now: if it throws, the alert() fallback takes over.
            noticeContent( next, win );

            if ( ! root ) {
                const container = doc.createElement( 'div' );
                container.id = 'wprm-request-failure-root';
                doc.body.appendChild( container );
                root = createRoot( container );
            }

            if ( ! failures.entries.length ) {
                opening++;
                detailsFirst = !! detail.details;
            }
            failures = next;
            render();
            detail.handled = true;
        } catch ( error ) {
            // Leave detail.handled false: showRequestFailure() falls back to alert().
            console.error( error );
        }
    } );
}

/**
 * What the notice shows for these failures.
 *
 * @param {Object} failures From addFailure().
 * @param {Object} win The window.
 * @returns {{ text: Object, lines: string[], report: Object, href: string, loginUrl: string }}
 */
export function noticeContent( failures, win ) {
    const report = buildReport( failures, environment( win ) );
    const info = win.wprm_admin && win.wprm_admin.request_failure ? win.wprm_admin.request_failure : {};

    return {
        text: failureText( failures.entries[ 0 ].failure ),
        lines: repeatLines( failures ),
        report,
        href: mailtoHref( report ),
        loginUrl: 'string' === typeof info.login_url ? info.login_url : '',
    };
}

/**
 * Error boundary around the notice (React only offers these as class components).
 */
class NoticeBoundary extends React.Component {
    constructor( props ) {
        super( props );
        this.state = { failed: false };
    }

    static getDerivedStateFromError() {
        return { failed: true };
    }

    componentDidCatch( error ) {
        console.error( error );
        this.props.onError( this.props.failure );
    }

    render() {
        return this.state.failed ? null : this.props.children;
    }
}

const SCROLL_LOCK_CLASS = 'wprm-request-failure-open';

// Set by the notice's stylesheet on its overlay: tells whether that stylesheet is on the page.
const STYLED_MARKER = '--wprm-request-failure-styled';

const FOCUSABLE = 'button:not([disabled]), a[href], textarea, input, select, [tabindex]:not([tabindex="-1"])';

// Shortcuts of the screen underneath that also have a browser default worth stopping: save, undo, redo, select all.
const SHORTCUT_KEYS = [ 's', 'z', 'y', 'a' ];

// Keys without a modifier that act on the screen underneath: they scroll it or edit in it.
// Function keys, Alt combinations and lone modifier keys belong to the browser and to screen readers.
const PAGE_KEYS = [ 'Enter', 'Backspace', 'Delete', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End' ];

// Layout that keeps the notice usable when its stylesheet (in admin.css) is missing from the page,
// for example when an optimization plugin removed it on the front end. Only used then.
const FALLBACK_STYLES = {
    overlay: { position: 'fixed', inset: 0, zIndex: 1000100, display: 'flex', overflowY: 'auto', padding: '24px', boxSizing: 'border-box', background: 'rgba(0, 0, 0, .5)', overscrollBehavior: 'contain' },
    dialog: { boxSizing: 'border-box', width: '100%', maxWidth: '480px', margin: 'auto', padding: '24px', background: '#fff', color: '#1e1e1e', borderRadius: '4px', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif', fontSize: '14px', lineHeight: 1.5, textAlign: 'left' },
};

export function RequestFailureNotice( { failures, onClose, win = window, detailsOpenAtFirst = false } ) {
    const [ detailsOpen, setDetailsOpen ] = useState( !! detailsOpenAtFirst );
    const [ unstyled, setUnstyled ] = useState( false );
    const overlay = useRef( null );
    const dialog = useRef( null );
    const closeButton = useRef( null );
    const onCloseRef = useRef( onClose );
    onCloseRef.current = onClose;

    const { text, lines, report, href, loginUrl } = noticeContent( failures, win );

    // Before the first paint: without its stylesheet the notice falls back to inline layout.
    const hasStylesheet = () => {
        const node = overlay.current;
        return ! node || '' !== win.getComputedStyle( node ).getPropertyValue( STYLED_MARKER ).trim();
    };
    useLayoutEffect( () => {
        if ( ! hasStylesheet() ) {
            setUnstyled( true );
        }
    }, [] );

    // A stylesheet that loads late (deferred by an optimization plugin) takes over from the fallback.
    useEffect( () => {
        if ( ! unstyled ) {
            return undefined;
        }
        let checks = 0;
        const timer = win.setInterval( () => {
            checks++;
            if ( hasStylesheet() ) {
                setUnstyled( false );
            }
            if ( hasStylesheet() || checks >= 40 ) {
                win.clearInterval( timer );
            }
        }, 500 );
        return () => win.clearInterval( timer );
    }, [ unstyled ] );

    // Move focus in, keep it in, keep keys from reaching the screen underneath, and lock its scrolling.
    useEffect( () => {
        const node = dialog.current;
        if ( ! node ) {
            return undefined;
        }
        const doc = node.ownerDocument;

        // Where focus was when the notice opened, like a field in the recipe editor.
        const opener = doc.activeElement;
        closeButton.current.focus();

        const keydown = ( event ) => {
            if ( 'Escape' === event.key ) {
                event.preventDefault();
                event.stopPropagation();
                event.stopImmediatePropagation();
                onCloseRef.current();
                return;
            }

            const active = doc.activeElement;
            const modifier = event.metaKey || event.ctrlKey;

            if ( 'Tab' === event.key ) {
                const focusable = Array.from( node.querySelectorAll( FOCUSABLE ) ).filter( ( element ) => element.getClientRects().length );
                event.stopPropagation();
                if ( ! focusable.length ) {
                    event.preventDefault();
                    return;
                }
                const firstElement = focusable[ 0 ];
                const lastElement = focusable[ focusable.length - 1 ];
                if ( event.shiftKey && ( active === firstElement || ! node.contains( active ) || active === node ) ) {
                    event.preventDefault();
                    lastElement.focus();
                } else if ( ! event.shiftKey && ( active === lastElement || ! node.contains( active ) ) ) {
                    event.preventDefault();
                    firstElement.focus();
                }
                return;
            }

            if ( ! node.contains( event.target ) ) {
                // Focus is outside the notice, on the page body say: no key may act on the screen underneath
                // (Space scrolls it, Cmd+S saves it, Cmd+Z undoes in it). Browser shortcuts like reload stay.
                const key = String( event.key );
                const actsOnPage = modifier
                    ? SHORTCUT_KEYS.includes( key.toLowerCase() )
                    : ! event.altKey && ( 1 === key.length || PAGE_KEYS.includes( key ) );
                if ( actsOnPage ) {
                    event.preventDefault();
                }
                event.stopPropagation();
                event.stopImmediatePropagation();
                closeButton.current && closeButton.current.focus();
                return;
            }

            // No "Save page" dialog or native undo from inside the notice either. Select all only works
            // in the details field: on a button it would select the page underneath.
            const inField = event.target && 'TEXTAREA' === event.target.tagName;
            if ( modifier && SHORTCUT_KEYS.includes( String( event.key ).toLowerCase() ) && ! ( inField && 'a' === String( event.key ).toLowerCase() ) ) {
                event.preventDefault();
            }
            // Shortcuts of the screen below (undo, save) listen on the document.
            event.stopPropagation();
        };

        // Other key events never reach the screen underneath while the notice is open.
        const otherKey = ( event ) => {
            event.stopPropagation();
            if ( ! node.contains( event.target ) ) {
                event.stopImmediatePropagation();
            }
        };

        // Focus that leaves the notice (react-modal takes it back after the window regains focus) returns.
        const focusin = ( event ) => {
            if ( ! node.contains( event.target ) ) {
                event.stopImmediatePropagation();
                closeButton.current && closeButton.current.focus();
            }
        };

        // The page underneath doesn't scroll. A class, not inline styles: nothing of the page's own or of a
        // modal underneath (which may close while the notice is open) is saved, overwritten or restored.
        const root = doc.documentElement;
        root.classList.add( SCROLL_LOCK_CLASS );

        // Capture on the window runs before any handler of the screen below.
        win.addEventListener( 'keydown', keydown, true );
        win.addEventListener( 'keyup', otherKey, true );
        win.addEventListener( 'keypress', otherKey, true );
        doc.addEventListener( 'focusin', focusin, true );
        return () => {
            win.removeEventListener( 'keydown', keydown, true );
            win.removeEventListener( 'keyup', otherKey, true );
            win.removeEventListener( 'keypress', otherKey, true );
            doc.removeEventListener( 'focusin', focusin, true );

root.classList.remove( SCROLL_LOCK_CLASS );

            // Give focus back once the notice is gone, unless the user already moved it elsewhere.
            const active = doc.activeElement;
            const lost = ! active || active === doc.body || node.contains( active );
            if ( lost && opener && opener !== doc.body && opener.isConnected && 'function' === typeof opener.focus ) {
                opener.focus();
            }
        };
    }, [] );

    return (
        <div
            ref={ overlay }
            className="wprm-request-failure-overlay"
            style={ unstyled ? FALLBACK_STYLES.overlay : undefined }
            // A click beside the notice neither closes it nor takes focus out of it.
            onMouseDown={ ( event ) => {
                if ( event.target === event.currentTarget ) {
                    event.preventDefault();
                }
            } }
        >
            <div
                ref={ dialog }
                className="wprm-request-failure"
                style={ unstyled ? FALLBACK_STYLES.dialog : undefined }
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="wprm-request-failure-title"
                aria-describedby="wprm-request-failure-message"
                // A click on its text keeps focus in the notice instead of moving it to the page body.
                tabIndex={ -1 }
            >
                <h2 id="wprm-request-failure-title">{ text.title }</h2>
                <p id="wprm-request-failure-message">{ text.message }</p>
                {
                    lines.map( ( line ) => <p key={ line } className="wprm-request-failure-repeat">{ line }</p> )
                }
                {
                    // Refused in the onboarding's example on purpose: no details or support to offer.
                    ! text.example
                    && <TechnicalDetails
                    id="wprm-request-failure-details"
                    text={ report.text }
                    open={ detailsOpen }
                    onToggle={ () => setDetailsOpen( ! detailsOpen ) }
                    unstyled={ unstyled }
                    win={ win }
                />
                }
                <div className="wprm-request-failure-actions" style={ unstyled ? { display: 'flex', flexWrap: 'wrap', gap: '12px', justifyContent: 'flex-end', marginTop: '24px' } : undefined }>
                    { ! text.example && <ContactSupport href={ href } onContact={ () => setDetailsOpen( true ) } unstyled={ unstyled } /> }
                    {
                        text.login && loginUrl
                        && <a className="wprm-request-failure-button" href={ loginUrl } target="_blank" rel="noopener noreferrer">{ __wprm( 'Log in again' ) }</a>
                    }
                    <button type="button" ref={ closeButton } className="wprm-request-failure-button wprm-request-failure-button-primary" onClick={ () => onClose() }>{ __wprm( 'Close' ) }</button>
                </div>
            </div>
        </div>
    );
}
