import React from 'react';

import Tooltip from 'Shared/Tooltip';

const ICONS = {
    split: <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 13.2V8.1L2.9 3" /><path d="M8 8.1L13.1 3" /><path d="M2.8 6.3V2.9h3.4" /><path d="M13.2 6.3V2.9H9.8" /></svg>,
    link: <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6.8 9.2a2.6 2.6 0 0 0 3.7 0l2.3-2.3a2.6 2.6 0 0 0-3.7-3.7l-.9.9" /><path d="M9.2 6.8a2.6 2.6 0 0 0-3.7 0L3.2 9.1a2.6 2.6 0 0 0 3.7 3.7l.9-.9" /></svg>,
    product: <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1.8 2.5h1.9l1.6 7.3h6.6l1.4-5.1H4.4" /><circle cx="6.1" cy="12.6" r=".9" /><circle cx="11.2" cy="12.6" r=".9" /></svg>,
};

/**
 * Marks on a row of the plain view (docs/plans/archive/20.0.0-recipe-modal.md, section 20, item
 * 22): what the row has in the section's other views, like a link or a product. A row only
 * shows a mark for what it has; adding one is in its "⋯" menu. A press opens that view at
 * the row. A split ingredient has a mark for its split as well, which opens the split.
 *
 * Every kind of mark has its own column in the list, so a link is never where another row
 * has its product: a row puts an empty placeholder in each column it has nothing for.
 *
 * @param {Object} props
 * @param {Array}  props.marks   Marks as { id, icon: 'split' | 'link' | 'product', label, set, onClick }.
 *                               Only the set ones show.
 * @param {Array}  props.columns Ids of the marks the list has room for, in their order. Without
 *                               it a row shows its set marks next to each other.
 */
const RowMarks = ( { marks, columns } ) => {
    const set = Array.isArray( marks ) ? marks.filter( ( mark ) => mark.set ) : [];
    const ids = Array.isArray( columns ) ? columns : set.map( ( mark ) => mark.id );

    if ( ! set.length ) {
        return null;
    }

    return (
        <span className="wprm-recipe-editor-row-marks">
            {
                ids.map( ( id ) => {
                    const mark = set.find( ( candidate ) => id === candidate.id );

                    if ( ! mark ) {
                        return <span key={ id } className="wprm-recipe-editor-row-mark-placeholder" data-mark={ id } aria-hidden="true" />;
                    }

                    return (
                        <Tooltip key={ id } content={ mark.label }>
                            <button
                                type="button"
                                className="wprm-recipe-editor-row-mark-button"
                                data-mark={ id }
                                aria-label={ mark.label }
                                onClick={ mark.onClick }
                            >{ ICONS[ mark.icon ] }</button>
                        </Tooltip>
                    );
                } )
            }
        </span>
    );
};

/**
 * Entries for a row's "⋯" menu that add or edit what its marks are about, like "Add a
 * link…" or "Edit product…": the way to a view at a row that has no mark yet, and on a
 * phone, which hides the marks, the way at every row.
 *
 * @param {Array} marks The row's marks, set or not; those with a menuLabel get an entry.
 * @return {Array} Entries for general/RowMenu.js.
 */
export const markMenuItems = ( marks ) => ( Array.isArray( marks ) ? marks : [] )
    .filter( ( mark ) => mark.menuLabel )
    .map( ( mark ) => ( { id: `mark-${ mark.id }`, label: mark.menuLabel, keepFocus: false, onSelect: mark.onClick } ) );

export default RowMarks;
