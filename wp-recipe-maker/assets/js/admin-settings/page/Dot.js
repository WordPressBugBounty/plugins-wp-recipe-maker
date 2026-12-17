import React from 'react';

import Tooltip from 'Shared/Tooltip';
import { __wprm } from 'Shared/Translations';

/**
 * What a chapter's state dot means: the short text screen readers get, the tooltip, and the
 * tooltip next to an unsaved count (the dot follows the saved settings, which the unsaved
 * changes may turn around).
 *
 * @param {string} state on, off or attention.
 * @return {Object} { label, hint, saved }
 */
export const dotText = ( state ) => {
    switch ( state ) {
        case 'on':
            return { label: __wprm( 'On' ), hint: __wprm( 'Switched on' ), saved: __wprm( 'Saved as switched on' ) };
        case 'off':
            return { label: __wprm( 'Off' ), hint: __wprm( 'Switched off' ), saved: __wprm( 'Saved as switched off' ) };
        case 'attention':
            return { label: __wprm( 'Needs attention' ), hint: __wprm( 'Needs attention: see the Overview' ), saved: __wprm( 'Needs attention: see the Overview' ) };
        default:
            return { label: '', hint: '', saved: '' };
    }
};

/**
 * The state dot of a chapter in the rail: on (green), off (ring), needs attention (amber).
 * Its meaning is in screen reader text; the rail adds the tooltip.
 *
 * @param {Object} props
 * @param {string} props.state on, off, attention or false.
 */
const Dot = ( { state } ) => {
    if ( ! state ) {
        return null;
    }
    return <span className={ `wprm-sp-dot wprm-sp-dot-${ state }` }><span className="screen-reader-text">{ dotText( state ).label }</span></span>;
};

/**
 * The dot of a setting whose value on the page differs from its default. Its tooltip (and the
 * text screen readers get) says what the default is; the row itself does not repeat it.
 *
 * @param {Object} props
 * @param {string} props.value The default as text, when there is one to name.
 */
export const DiffersDot = ( { value } ) => {
    const named = 'string' === typeof value && '' !== value;
    const text = named ? __wprm( 'Differs from the default: %value%' ).replace( '%value%', value ) : __wprm( 'Differs from the default' );
    return (
        <Tooltip content={ text }>
            <span className="wprm-sp-differs-dot"><span className="screen-reader-text">{ named ? text : __wprm( 'Differs from the default.' ) }</span></span>
        </Tooltip>
    );
};

export default Dot;
