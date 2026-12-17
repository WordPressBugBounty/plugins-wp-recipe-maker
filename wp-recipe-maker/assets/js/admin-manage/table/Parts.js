import React, { useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import ManageIcon from './icons';
import Popover from './Popover';
import SearchInput from './SearchInput';
import Tip from './Tip';

export const PAGE_SIZES = [ 5, 10, 20, 25, 50, 100, 500 ];

/**
 * Page numbers to show: the first, the last and two around the current one.
 *
 * @param {number} page  Current page, from 0.
 * @param {number} pages Number of pages.
 * @return {Array} Page indexes and 'gap'.
 */
export const pageList = ( page, pages ) => {
    const list = [];
    for ( let index = 0; index < pages; index++ ) {
        if ( 0 === index || pages - 1 === index || Math.abs( index - page ) <= 1 || ( page <= 2 && index <= 3 ) || ( page >= pages - 3 && index >= pages - 4 ) ) {
            list.push( index );
        } else if ( 'gap' !== list[ list.length - 1 ] ) {
            list.push( 'gap' );
        }
    }
    return list;
};

/**
 * "1–25 of 412", rows per page and the pages (mockup 1, bottom).
 */
export const Pagination = ( { page, pages, pageSize, total, onPage, onPageSize } ) => {
    const from = total ? page * pageSize + 1 : 0;
    const to = Math.min( total, ( page + 1 ) * pageSize );

    return (
        <div className="wprm-manage-footer">
            <span className="wprm-manage-footer-range">{ total ? `${ from.toLocaleString() }–${ to.toLocaleString() } ${ __wprm( 'of' ) } ${ Number( total ).toLocaleString() }` : '' }</span>
            <span className="wprm-manage-grow" />
            <label className="wprm-manage-footer-size">
                <span className="wprm-manage-footer-size-label">{ __wprm( 'Rows per page' ) }</span>
                <select className="wprm-manage-select" value={ pageSize } onChange={ ( event ) => onPageSize( parseInt( event.target.value ) ) }>
                    { PAGE_SIZES.map( ( size ) => <option key={ size } value={ size }>{ size }</option> ) }
                </select>
            </label>
            <nav className="wprm-manage-pages" aria-label={ __wprm( 'Pages' ) }>
                <button type="button" className="wprm-manage-page" disabled={ 0 === page } aria-label={ __wprm( 'Previous page' ) } onClick={ () => onPage( page - 1 ) }>
                    <ManageIcon type="chevronLeft" />
                </button>
                {
                    pageList( page, pages ).map( ( entry, index ) => (
                        'gap' === entry
                        ? <span key={ `gap-${ index }` } className="wprm-manage-page wprm-manage-page-gap" aria-hidden="true">…</span>
                        : <button key={ entry } type="button" className={ `wprm-manage-page${ entry === page ? ' wprm-manage-page-on' : '' }` } aria-current={ entry === page ? 'page' : undefined } aria-label={ `${ __wprm( 'Page' ) } ${ entry + 1 }` } onClick={ () => onPage( entry ) }>{ entry + 1 }</button>
                    ) )
                }
                <button type="button" className="wprm-manage-page" disabled={ page >= pages - 1 } aria-label={ __wprm( 'Next page' ) } onClick={ () => onPage( page + 1 ) }>
                    <ManageIcon type="chevronRight" />
                </button>
            </nav>
        </div>
    );
};

/**
 * The bar that replaces the pagination while rows are selected (mockup 6). A selection is the
 * rows this user may act on: "Select all N that match" counts those, and says how many rows
 * that match are left out because they can only be viewed.
 *
 * @param {Object}   props
 * @param {number}   props.count      Rows selected.
 * @param {boolean}  props.allMatching Everything that matches is selected.
 * @param {number}   props.selectable Rows that match and can be selected.
 * @param {number}   props.viewOnly   Rows that match and can only be viewed.
 * @param {boolean}  props.selecting  "Select all" is waiting for the server.
 * @param {string}   props.hold       Why "select all" and the actions wait, or ''.
 * @param {boolean}  props.limited    "Select all" stopped at the rows the server could check one by one.
 * @param {number}   props.selectLimit Most rows the table's actions take at once, or 0 for no limit.
 */
export const SelectionBar = ( { count, allMatching, selectable, viewOnly, selecting, hold, limited, selectLimit, labels, onSelectAll, onClear, actions } ) => {
    const noun = ( number ) => ( 1 === number ? labels.singular : labels.plural ).toLowerCase();
    // Booleans, so a table without a limit (0) doesn't render a stray "0" (Sol review 2).
    const tooManyMatch = 0 < selectLimit && selectable > selectLimit;
    const tooManySelected = 0 < selectLimit && count > selectLimit;
    const leftOut = 0 < viewOnly ? `${ Number( viewOnly ).toLocaleString() } ${ __wprm( 'view-only' ) } ${ noun( viewOnly ) } ${ 1 === viewOnly ? __wprm( 'is not included.' ) : __wprm( 'are not included.' ) }` : '';

    let text = `${ Number( count ).toLocaleString() } ${ __wprm( 'selected' ) }`;
    if ( allMatching && limited ) {
        // Not "all": more match than could be selected (finding 9 of review 4).
        text = `${ Number( count ).toLocaleString() } ${ __wprm( 'selected' ) }`;
    } else if ( allMatching ) {
        text = 0 < viewOnly
            ? `${ __wprm( 'All' ) } ${ Number( count ).toLocaleString() } ${ __wprm( 'you can edit are selected.' ) } ${ leftOut }`
            : `${ __wprm( 'All' ) } ${ Number( count ).toLocaleString() } ${ __wprm( 'selected' ) }`;
    }

    return (
        <div className="wprm-manage-selection" role="region" aria-label={ __wprm( 'Selection' ) }>
            <strong aria-live="polite">{ text }</strong>
            {
                // More match than the table's actions take at once, or more were ticked by hand:
                // say so in the place of "Select all".
                ( tooManySelected || ( ! allMatching && selectable > count && tooManyMatch ) )
                &&
                <span className="wprm-manage-selection-note">{
                    // Ticked by hand past the limit: unticking some is the way back.
                    ( tooManySelected ? __wprm( 'Bulk edit and export take up to %count% at once. Untick some to use them.' ) : __wprm( 'Up to %count% can be selected at once. Narrow the filters to select all that match.' ) ).replace( '%count%', Number( selectLimit ).toLocaleString() )
                }</span>
            }
            {
                ! allMatching && selectable > count && ! tooManyMatch
                &&
                <>
                    <Tip text={ hold } wrap>
                        <button type="button" className="button-link" disabled={ selecting || !! hold } onClick={ onSelectAll }>
                            {
                                selecting
                                ? __wprm( 'Selecting...' )
                                : `${ __wprm( 'Select all' ) } ${ Number( selectable ).toLocaleString() } ${ __wprm( 'that match' ) }`
                            }
                        </button>
                    </Tip>
                    { leftOut && <span className="wprm-manage-selection-note">{ leftOut }</span> }
                </>
            }
            {
                allMatching && limited
                &&
                <span className="wprm-manage-selection-note">{ __wprm( 'More match, but the selection stops here: only this many could be checked one by one. Narrow the filters to select the rest.' ) }</span>
            }
            <button type="button" className="button-link" onClick={ onClear }>{ __wprm( 'Clear' ) }</button>
            { hold && <span className="wprm-manage-selection-note" role="status">{ hold }</span> }
            <span className="wprm-manage-grow" />
            {
                actions.map( ( action ) => (
                    <Tip key={ action.id } text={ action.title } wrap>
                        <button type="button" className={ `wprm-manage-button wprm-manage-button-dark${ action.primary ? ' wprm-manage-button-light' : '' }` } disabled={ action.disabled } onClick={ action.onClick }>
                            { action.icon && <ManageIcon type={ action.icon } /> }
                            { action.label }
                        </button>
                    </Tip>
                ) )
            }
            <span className="screen-reader-text">{ labels.plural }</span>
        </div>
    );
};

/**
 * Recipes that were just moved to the trash, with the way back: above the pages, like the
 * selection bar. It stays until "Undo", its "×" or leaving the table.
 *
 * @param {Object}   props
 * @param {Array}    props.rows      [ { id, name } ].
 * @param {boolean}  props.busy      "Undo" is waiting for the server.
 * @param {Function} props.onUndo    Bring them back.
 * @param {Function} props.onDismiss Take the bar away.
 */
export const TrashedBar = ( { rows, busy, onUndo, onDismiss } ) => (
    <div className="wprm-manage-selection wprm-manage-trashed" role="status">
        <span>
            {
                1 === rows.length
                ? formatText( __wprm( '“%name%” was moved to the trash.' ), { name: rows[0].name } )
                : formatText( __wprm( '%count% recipes were moved to the trash.' ), { count: rows.length.toLocaleString() } )
            }
        </span>
        <button type="button" className="button-link" disabled={ busy } onClick={ onUndo }>{ busy ? __wprm( 'Restoring...' ) : __wprm( 'Undo' ) }</button>
        <span className="wprm-manage-grow" />
        <Tip text={ __wprm( 'Dismiss' ) }>
            <button type="button" className="wprm-manage-icon-button wprm-manage-trashed-dismiss" aria-label={ __wprm( 'Dismiss' ) } onClick={ onDismiss }>
                <ManageIcon type="close" />
            </button>
        </Tip>
    </div>
);

/**
 * The "+" at the end of the header (mockup 3, marker 2): add a column without opening the panel.
 */
export const AddColumn = ( { columns, shown, often, onAdd, onOpenPanel } ) => {
    const button = useRef( null );
    const [ open, setOpen ] = useState( false );
    const [ search, setSearch ] = useState( '' );

    const hidden = columns.filter( ( column ) => ! shown.includes( column.id ) );
    const query = search.trim().toLowerCase();
    const list = query
        ? hidden.filter( ( column ) => column.label.toLowerCase().includes( query ) ).slice( 0, 30 )
        : ( often || [] ).map( ( id ) => hidden.find( ( column ) => column.id === id ) ).filter( ( column ) => column ).slice( 0, 6 );

    return (
        <>
            <Tip text={ open ? '' : __wprm( 'Add a column' ) }>
                <button ref={ button } type="button" className="wprm-manage-icon-button wprm-manage-add-column" aria-label={ __wprm( 'Add a column' ) } aria-haspopup="dialog" aria-expanded={ open } onClick={ () => { setSearch( '' ); setOpen( ! open ); } }>
                    <ManageIcon type="plus" />
                </button>
            </Tip>
            {
                open
                &&
                <Popover
                    anchor={ button }
                    align="right"
                    onClose={ () => setOpen( false ) }
                    label={ __wprm( 'Add a column' ) }
                    width={ 300 }
                    onKeyDown={ ( event ) => {
                        if ( ! [ 'ArrowDown', 'ArrowUp' ].includes( event.key ) ) {
                            return;
                        }
                        const entries = Array.from( event.currentTarget.querySelectorAll( 'input[type="search"], [role="menuitem"]' ) );
                        const index = entries.indexOf( document.activeElement );
                        const next = entries[ ( index + ( 'ArrowDown' === event.key ? 1 : entries.length - 1 ) ) % entries.length ];
                        if ( next ) {
                            event.preventDefault();
                            next.focus();
                        }
                    } }
                >
                    <SearchInput value={ search } placeholder={ __wprm( 'Add a column...' ) } aria-label={ __wprm( 'Add a column' ) } onChange={ ( event ) => setSearch( event.target.value ) } />
                    <div className="wprm-manage-menu-items" role="menu" aria-label={ __wprm( 'Columns' ) }>
                        { ! query && 0 < list.length && <div className="wprm-manage-menu-heading" aria-hidden="true">{ __wprm( 'Often added' ) }</div> }
                        {
                            list.map( ( column ) => (
                                <button key={ column.id } type="button" role="menuitem" className="wprm-manage-menu-item" onClick={ () => { setOpen( false ); button.current.focus(); onAdd( column.id ); } }>
                                    <span className="wprm-manage-menu-item-label">{ column.label }</span>
                                    { query && <span className="wprm-manage-menu-item-hint">{ column.group }</span> }
                                </button>
                            ) )
                        }
                        { query && 0 === list.length && <p className="wprm-manage-muted wprm-manage-menu-empty">{ __wprm( 'Nothing found.' ) }</p> }
                        <hr className="wprm-manage-menu-separator" />
                        <button type="button" role="menuitem" className="wprm-manage-menu-item" onClick={ () => { setOpen( false ); onOpenPanel(); } }>
                            <ManageIcon type="columns" />
                            <span className="wprm-manage-menu-item-label">{ __wprm( 'All columns' ) }</span>
                            <span className="wprm-manage-menu-item-hint">{ columns.length }</span>
                        </button>
                    </div>
                </Popover>
            }
        </>
    );
};
