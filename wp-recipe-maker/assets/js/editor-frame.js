/**
 * Opens the recipe editor over a front-end page from the admin bar (WPRM_Admin_Bar).
 *
 * The editor runs on its own admin page (WPRM_Recipe_Editor_Page) in an iframe, so the theme's
 * styles and scripts don't reach it. That page says when the editor is ready and when it
 * closed (admin-modal/frame.js). After closing, the page reloads if anything was saved, to show
 * the recipe as saved.
 *
 * When the page doesn't say it's ready, like where it can't be framed or the login expired,
 * this offers to open it on its own page instead, which is where the admin bar link goes
 * without this script.
 */
import '../css/public/editor-frame.scss';

// Messages from the editor page carry this (admin-modal/frame.js).
const MESSAGE_SOURCE = 'wprm-recipe-editor';

// After the frame loaded, how long it has to say it's ready before it counts as failed.
const READY_AFTER_LOAD = 4000;
// How long before offering the editor's own page while it is still loading.
const SLOW_LOADING = 15000;

const text = ( key ) => {
    const settings = window.wprm_editor_frame;
    return settings && settings.text && settings.text[ key ] ? settings.text[ key ] : '';
};

let current = false;

/**
 * Elements made inert while the editor is open, and how the page scrolled.
 */
const lockPage = ( layer ) => {
    const inert = [];

    Array.from( document.body.children ).forEach( ( element ) => {
        if ( element !== layer && ! element.inert && 'SCRIPT' !== element.tagName ) {
            element.inert = true;
            inert.push( element );
        }
    } );

    const html = document.documentElement;
    const overflow = html.style.overflow;
    html.style.overflow = 'hidden';

    return () => {
        inert.forEach( ( element ) => {
            element.inert = false;
        } );
        html.style.overflow = overflow;
    };
};

const createElement = ( tag, className, content = '' ) => {
    const element = document.createElement( tag );
    element.className = className;
    if ( content ) {
        element.textContent = content;
    }
    return element;
};

/**
 * Close the editor's frame.
 *
 * @param {boolean} saved Whether the editor saved anything, to reload the page and show it.
 */
const close = ( saved = false ) => {
    if ( ! current ) {
        return;
    }

    const { layer, iframe, message, actions, unlock, opener, timers, onMessage, onKeyDown } = current;
    current = false;

    timers.forEach( ( timer ) => clearTimeout( timer ) );
    window.removeEventListener( 'message', onMessage );
    document.removeEventListener( 'keydown', onKeyDown, true );

    const restore = () => {
        layer.remove();
        unlock();

        // Back to the link that opened it, or to the toolbar item when that link is in a
        // submenu that closed in the meantime.
        const target = [ opener, document.querySelector( '#wp-admin-bar-wp-recipe-maker > .ab-item' ) ].find(
            ( element ) => element && 'function' === typeof element.focus && element.getClientRects().length
        );

        if ( target ) {
            target.focus();
        }
    };

    if ( saved ) {
        // Wait for the page to show the saved recipe, instead of showing the old one first.
        iframe.remove();
        actions.hidden = true;
        message.textContent = text( 'reloading' );
        layer.classList.remove( 'wprm-editor-frame-ready', 'wprm-editor-frame-problem' );
        layer.classList.add( 'wprm-editor-frame-loading' );
        window.location.reload();

        // Something on the page can keep it from reloading, like its own unsaved changes. Then
        // it is still here a moment later and must be usable again.
        setTimeout( restore, 2000 );
        return;
    }

    restore();
};

/**
 * Open the editor page of an admin bar link over this page.
 *
 * @param {HTMLAnchorElement} link  The admin bar link.
 * @param {Event}             event The click, if any.
 * @return {boolean} true when it opened, false to follow the link instead.
 */
const open = ( link, event ) => {
    // A click to open the link elsewhere, like in a new tab, does that.
    if ( event && ( event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || ( event.button && 0 !== event.button ) ) ) {
        return false;
    }

    if ( current ) {
        return true;
    }

    let url;
    try {
        url = new URL( link.href, window.location.href );
    } catch ( e ) {
        return false;
    }

    // A frame of another site's page can't say it's ready (and WordPress doesn't allow it): open it instead.
    if ( url.origin !== window.location.origin ) {
        return false;
    }

    const layer = createElement( 'div', 'wprm-editor-frame-loading' );
    layer.id = 'wprm-editor-frame';

    const status = createElement( 'div', 'wprm-editor-frame-status' );
    status.setAttribute( 'role', 'status' );
    const spinner = createElement( 'span', 'wprm-editor-frame-spinner' );
    spinner.setAttribute( 'aria-hidden', 'true' );
    const message = createElement( 'span', 'wprm-editor-frame-message', text( 'loading' ) );
    status.append( spinner, message );

    const actions = createElement( 'div', 'wprm-editor-frame-actions' );
    actions.hidden = true;
    const openPage = createElement( 'a', 'wprm-editor-frame-button wprm-editor-frame-button-primary', text( 'open_page' ) );
    openPage.href = url.href;
    const cancel = createElement( 'button', 'wprm-editor-frame-button', text( 'cancel' ) );
    cancel.type = 'button';
    // What the editor saved before its page went away is still shown.
    cancel.addEventListener( 'click', () => close( saved ) );
    actions.append( openPage, cancel );

    const panel = createElement( 'div', 'wprm-editor-frame-panel' );
    panel.tabIndex = -1;
    panel.append( status, actions );

    const iframe = document.createElement( 'iframe' );
    iframe.className = 'wprm-editor-frame-iframe';
    iframe.title = text( 'title' );

    layer.append( panel, iframe );

    const timers = [];
    let ready = false;
    let saved = false;
    let problem = false;

    // Something went wrong or takes long: offer the editor's own page.
    const offerPage = ( key ) => {
        // A failed page doesn't become a slow one.
        if ( ready || ! current || 'failed' === problem ) {
            return;
        }
        problem = key;
        message.textContent = text( key );
        actions.hidden = false;
        layer.classList.add( 'wprm-editor-frame-problem' );
    };

    const setLoading = () => {
        ready = false;
        layer.classList.remove( 'wprm-editor-frame-ready' );
        layer.classList.add( 'wprm-editor-frame-loading' );
    };

    const onMessage = ( event ) => {
        if ( event.source !== iframe.contentWindow || event.origin !== url.origin ) {
            return;
        }
        const data = event.data;
        if ( ! data || 'object' !== typeof data || MESSAGE_SOURCE !== data.source ) {
            return;
        }

        if ( 'ready' === data.type ) {
            ready = true;
            problem = false;
            actions.hidden = true;
            message.textContent = text( 'loading' );
            layer.classList.remove( 'wprm-editor-frame-loading', 'wprm-editor-frame-problem' );
            layer.classList.add( 'wprm-editor-frame-ready' );
            iframe.focus();
        } else if ( 'leaving' === data.type ) {
            // The editor's page reloads, like after a crash: the next one says it's ready again.
            setLoading();
        } else if ( 'saved' === data.type ) {
            saved = true;
        } else if ( 'closed' === data.type ) {
            close( saved );
        }
    };

    // Escape cancels while loading. Once open, the editor gets the keys inside its frame.
    const onKeyDown = ( event ) => {
        if ( 'Escape' === event.key && ! ready ) {
            event.preventDefault();
            close( saved );
        }
    };

    // The editor's page says it's ready before it finishes loading. Any other page, like an
    // error or the login page, never does.
    iframe.addEventListener( 'load', () => {
        // The empty document a new frame starts with is not the editor's page loading.
        let blank = false;
        try {
            blank = 'about:blank' === iframe.contentWindow.location.href;
        } catch ( e ) {
            blank = false;
        }

        if ( ! ready && ! blank ) {
            timers.push( setTimeout( () => offerPage( 'failed' ), READY_AFTER_LOAD ) );
        }
    } );
    timers.push( setTimeout( () => offerPage( 'slow' ), SLOW_LOADING ) );

    current = {
        layer,
        iframe,
        message,
        actions,
        opener: link,
        timers,
        onMessage,
        onKeyDown,
        unlock: () => {},
    };

    window.addEventListener( 'message', onMessage );
    document.addEventListener( 'keydown', onKeyDown, true );

    // The address first, so the frame doesn't start out loading an empty page.
    iframe.src = url.href;
    document.body.appendChild( layer );
    current.unlock = lockPage( layer );
    panel.focus();

    return true;
};

window.WPRMEditorFrame = {
    open,
};
