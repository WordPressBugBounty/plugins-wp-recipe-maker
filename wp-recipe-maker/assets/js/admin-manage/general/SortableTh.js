import React from 'react';

/**
 * Header cell for react-table that sorts from the keyboard too.
 *
 * react-table's own header cell sorts on click only and stays out of the tab order. A sortable header
 * (react-table marks it with "-cursor-pointer") takes focus, sorts with Enter or Space (Shift adds a
 * column, like Shift-click) and tells screen readers how the column is sorted. The filter row uses the
 * same component without a sort toggle, so it renders as before.
 *
 * Pass it as ReactTable's ThComponent. It must stay the same component between renders.
 */
const SortableTh = ( { toggleSort, className, children, ...rest } ) => {
    const classes = ( className || '' ).split( /\s+/ );
    const sortable = 'function' === typeof toggleSort && classes.includes( '-cursor-pointer' );

    let sortProps = {};
    if ( sortable ) {
        let sort = 'none';
        if ( classes.includes( '-sort-asc' ) ) {
            sort = 'ascending';
        } else if ( classes.includes( '-sort-desc' ) ) {
            sort = 'descending';
        }

        sortProps = {
            tabIndex: 0,
            'aria-sort': sort,
            onKeyDown: ( event ) => {
                // Only the header itself, not a field inside it.
                if ( event.target !== event.currentTarget ) {
                    return;
                }
                if ( 'Enter' === event.key || ' ' === event.key ) {
                    event.preventDefault();
                    toggleSort( event );
                }
            },
        };
    }

    return (
        <div
            className={ `rt-th ${ className || '' }` }
            onClick={ ( event ) => toggleSort && toggleSort( event ) }
            role="columnheader"
            tabIndex="-1"
            { ...sortProps }
            { ...rest }
        >
            { children }
        </div>
    );
};

export default SortableTh;
