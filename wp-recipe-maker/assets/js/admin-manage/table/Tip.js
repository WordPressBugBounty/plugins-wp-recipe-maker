import React from 'react';
import he from 'he';

import Tooltip from 'Shared/Tooltip';

/**
 * The plugin's tooltip on a control of the Manage page, in the place of a `title` (which only
 * shows after the browser's delay). The text is plain text: it is escaped here, because the
 * shared tooltip takes HTML and names of users and terms end up in these.
 *
 * @param {Object}  props
 * @param {string}  props.text      What the tooltip says; nothing shows without it.
 * @param {string}  props.placement Side of the control, 'top' by default.
 * @param {boolean} props.wrap      Put the control in a span that carries the tooltip: for a
 *                                  button that can be disabled, which gets no pointer events.
 */
const Tip = ( { text, placement, wrap, children } ) => {
    const content = text ? he.escape( `${ text }` ) : '';
    const child = wrap ? <span className="wprm-manage-tip-wrap">{ children }</span> : children;

    // The tooltip stays around the control without a text too, switched off, so the control
    // isn't made again (and doesn't lose focus) when its tooltip comes or goes. Escape hides it
    // and still closes the popover or menu it is in. Around a span, it shows when the control
    // inside gets keyboard focus (focus itself doesn't reach the span).
    // Above the page's popovers and menus (z-index 100050 in shell.scss): a control inside one,
    // like a pin in "All tables", shows its tooltip over it instead of behind it.
    return (
        <Tooltip content={ content } placement={ placement || 'top' } keepMounted passEscape trigger={ wrap ? 'mouseenter focusin' : undefined } zIndex={ 100060 }>
            { child }
        </Tooltip>
    );
};

export default Tip;
