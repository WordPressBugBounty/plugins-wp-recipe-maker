import React from 'react';

import '../../css/admin/shared/help-icon.scss';
import Tooltip from './Tooltip';
import { __wprm } from './Translations';

/**
 * The question mark after a label. Its tooltip shows on hover, keyboard focus and tap.
 *
 * @param {Object} props
 * @param {string} props.help  Text of the tooltip. Nothing renders without it.
 * @param {string} props.label Optional accessible name, "Help" by default.
 */
const HelpIcon = ( props ) => {
    if ( ! props.help ) {
        return null;
    }

    return (
        <Tooltip content={ props.help }>
            <span
                className="wprm-admin-help-icon"
                tabIndex={ 0 }
                role="img"
                aria-label={ props.label || __wprm( 'Help' ) }
            >
                { /* The question mark, drawn like the line icons of the recipe editor. Its disc is the span's background. */ }
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false"
                    fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M6.18 6.13a1.88 1.88 0 0 1 3.64.62c0 1.25-1.87 1.88-1.87 1.88" />
                    <path d="M8 11.13h.01" />
                </svg>
            </span>
        </Tooltip>
    );
};

export default HelpIcon;
