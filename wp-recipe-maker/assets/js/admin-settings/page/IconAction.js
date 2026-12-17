import React from 'react';

import Tooltip from 'Shared/Tooltip';

// 24px icons in the page's style (filled paths, currentColor).
const ICONS = {
    // Arrow to the right: go to the chapter.
    open: <path d="M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z" />,
    // Circular arrow: back to the default.
    reset: <path d="M12 5V2L8 6l4 4V7c3.31 0 6 2.69 6 6 0 2.97-2.17 5.43-5 5.91v2.02c3.95-.49 7-3.85 7-7.93 0-4.42-3.58-8-8-8zm-6 8c0-1.65.67-3.15 1.76-4.24L6.34 7.34A7.956 7.956 0 0 0 4 13c0 4.08 3.05 7.44 7 7.93v-2.02c-2.83-.48-5-2.94-5-5.91z" />,
    // Curved arrow back: undo the unsaved change.
    undo: <path d="M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z" />,
    // Crossed-out eye: don't show this again ("Worth a look").
    hide: <path d="M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78l3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z" />,
    // Eye: show it again.
    show: <path d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z" />,
};

/**
 * A small icon button (or link) with a tooltip, for dense lists where text links get heavy.
 * The accessible name says what it does and to what; the tooltip says it in short.
 *
 * @param {Object}   props
 * @param {string}   props.icon    open, reset, undo, hide or show.
 * @param {string}   props.label   Accessible name, like "Reset Custom Hash to its default".
 * @param {string}   props.hint    Tooltip text (plain text from translations, no names).
 * @param {string}   props.href    Makes it a link.
 * @param {Function} props.onClick Click handler (of a button, or of a link before it is followed).
 */
const IconAction = ( { icon, label, hint, href, onClick } ) => {
    const svg = <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="currentColor">{ ICONS[ icon ] }</g></svg>;
    const child = href
        ? <a className="wprm-sp-icon-action" href={ href } onClick={ onClick } aria-label={ label }>{ svg }</a>
        : <button type="button" className="wprm-sp-icon-action" onClick={ onClick } aria-label={ label }>{ svg }</button>;
    return <Tooltip content={ hint }>{ child }</Tooltip>;
};

export default IconAction;
