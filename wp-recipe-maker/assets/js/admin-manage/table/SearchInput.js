import React, { forwardRef } from 'react';

import ManageIcon from './icons';

/**
 * What every search and live-search field of the Manage page sets: no autocorrect, no
 * capitals, no autofill and no spellcheck, so the browser never changes what was typed while
 * the list below already follows it.
 */
export const searchFieldProps = {
    autoComplete: 'off',
    autoCorrect: 'off',
    autoCapitalize: 'off',
    spellCheck: false,
};

/**
 * A search field with its icon: the table search, find a table, find a column, add a column,
 * the field list and term search of a filter.
 *
 * @param {Object} props
 * @param {string} props.className Extra class of the wrapper.
 * @param {string} props.type      Input type, 'search' unless a filter needs 'text'.
 * Other props go to the input.
 */
const SearchInput = forwardRef( ( { className, icon = true, type = 'search', ...input }, ref ) => {
    const field = <input ref={ ref } type={ type } { ...searchFieldProps } { ...input } />;

    if ( ! icon ) {
        return field;
    }

    return (
        <div className={ `wprm-manage-search${ className ? ` ${ className }` : '' }` }>
            <ManageIcon type="search" />
            { field }
        </div>
    );
} );

export default SearchInput;
