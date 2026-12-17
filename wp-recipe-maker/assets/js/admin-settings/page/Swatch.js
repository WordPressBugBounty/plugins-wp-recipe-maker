import React from 'react';

/**
 * A small chip of a colour setting's value, next to its hex code in lists (Review, Different
 * from defaults). Nothing for other settings or a value that is not a hex colour.
 *
 * @param {Object} props
 * @param {Object} props.row   Built row.
 * @param {*}      props.value The value.
 */
const Swatch = ( { row, value } ) => {
    if ( ! row || 'color' !== row.type || 'string' !== typeof value || ! /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test( value.trim() ) ) {
        return null;
    }
    return <span className="wprm-sp-swatch" style={ { backgroundColor: value.trim() } } aria-hidden="true" />;
};

export default Swatch;
