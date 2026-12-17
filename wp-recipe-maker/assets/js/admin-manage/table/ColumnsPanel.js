import React, { useEffect, useRef, useState } from 'react';
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

import { __wprm } from 'Shared/Translations';
import { useLayer } from '../../admin-modal/recipe/shell/layers';
import ManageIcon from './icons';
import SearchInput from './SearchInput';

/**
 * Highlight what was searched for in a column name.
 */
const Highlight = ( { text, query } ) => {
    if ( ! query ) {
        return text;
    }
    const index = text.toLowerCase().indexOf( query );
    if ( -1 === index ) {
        return text;
    }
    return <>{ text.substring( 0, index ) }<mark>{ text.substring( index, index + query.length ) }</mark>{ text.substring( index + query.length ) }</>;
};

/**
 * A shown column in the panel: drag it by its grip, or focus the grip and use the arrow keys.
 */
const ShownRow = ( { column, fixed, index, count, onRemove, onMove } ) => {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable( { id: column.id, disabled: fixed } );
    const style = { transform: CSS.Transform.toString( transform ), transition };

    return (
        <li ref={ setNodeRef } style={ style } className={ `wprm-manage-shown-row${ isDragging ? ' wprm-manage-shown-row-dragging' : '' }` } data-col={ column.id }>
            <button
                type="button"
                className="wprm-manage-grip"
                disabled={ fixed }
                aria-label={ fixed ? column.label : `${ __wprm( 'Move' ) } ${ column.label }. ${ __wprm( 'Use the up and down arrow keys.' ) }` }
                { ...( fixed ? {} : listeners ) }
                { ...( fixed ? {} : { 'aria-roledescription': attributes[ 'aria-roledescription' ] } ) }
                onKeyDown={ ( event ) => {
                    if ( fixed ) {
                        return;
                    }
                    if ( 'ArrowUp' === event.key && 1 < index ) {
                        event.preventDefault();
                        onMove( column.id, -1 );
                    } else if ( 'ArrowDown' === event.key && index < count - 1 ) {
                        event.preventDefault();
                        onMove( column.id, 1 );
                    }
                } }
            >
                <ManageIcon type="grip" />
            </button>
            <span className="wprm-manage-shown-label">{ column.label }</span>
            {
                fixed
                ? <span className="wprm-manage-shown-lock">{ __wprm( 'always first' ) }</span>
                : (
                    false !== column.hideable
                    &&
                    <button type="button" className="wprm-manage-icon-button" aria-label={ `${ __wprm( 'Hide' ) } ${ column.label }` } onClick={ () => onRemove( column.id ) }>
                        <ManageIcon type="close" size={ 14 } />
                    </button>
                )
            }
        </li>
    );
};

/**
 * The Columns panel (mockups 2 and 4): docked on the right, it narrows the table instead of
 * covering it. A search box, the shown columns in their real order, then every column by group.
 *
 * @param {Object}   props
 * @param {Array}    props.columns   Every column of the table.
 * @param {Array}    props.shown     Ids of the shown columns, in order; the first is fixed.
 * @param {Function} props.onChange  Called with the new list of shown ids.
 * @param {Function} props.onReset   Back to the table's default columns.
 * @param {Function} props.onClose   Closes the panel.
 * @param {Array}    props.groupsOrder Order of the groups.
 */
const ColumnsPanel = ( { columns, shown, onChange, onReset, onClose, groupsOrder } ) => {
    const ref = useRef( null );
    const [ search, setSearch ] = useState( '' );
    const [ announcement, setAnnouncement ] = useState( '' );
    const sensors = useSensors( useSensor( PointerSensor, { activationConstraint: { distance: 4 } } ) );

    // A docked panel: Escape closes it and focus goes back to the Columns button, Tab is not kept inside.
    useLayer( ref, { open: true, onDismiss: onClose, initialFocus: 'input[type="search"]', blocksShortcuts: false } );

    const byId = {};
    columns.forEach( ( column ) => { byId[ column.id ] = column; } );
    const shownColumns = shown.map( ( id ) => byId[ id ] ).filter( ( column ) => column );

    const move = ( id, direction ) => {
        const from = shown.indexOf( id );
        const to = from + direction;
        if ( to < 1 || to >= shown.length ) {
            return;
        }
        onChange( arrayMove( shown, from, to ) );
        setAnnouncement( `${ byId[ id ].label }: ${ __wprm( 'position' ) } ${ to + 1 } ${ __wprm( 'of' ) } ${ shown.length }` );
        // The row moves; keep the keyboard on its grip.
        window.requestAnimationFrame( () => {
            const grip = ref.current && ref.current.querySelector( `[data-col="${ id }"] .wprm-manage-grip` );
            if ( grip ) {
                grip.focus();
            }
        } );
    };

    const toggle = ( id ) => {
        if ( shown.includes( id ) ) {
            onChange( shown.filter( ( entry ) => entry !== id ) );
        } else {
            onChange( [ ...shown, id ] );
        }
    };

    const groups = [];
    columns.forEach( ( column ) => {
        if ( ! groups.includes( column.group ) ) {
            groups.push( column.group );
        }
    } );
    if ( groupsOrder ) {
        groups.sort( ( a, b ) => ( groupsOrder.indexOf( a ) + 1 || 99 ) - ( groupsOrder.indexOf( b ) + 1 || 99 ) );
    }

    const query = search.trim().toLowerCase();
    const matching = query ? columns.filter( ( column ) => column.label.toLowerCase().includes( query ) ) : [];

    const option = ( column, showGroup ) => {
        const fixed = shown[0] === column.id;
        return (
            <label key={ column.id } className="wprm-manage-column-option">
                <input
                    type="checkbox"
                    checked={ shown.includes( column.id ) }
                    disabled={ fixed || false === column.hideable && shown.includes( column.id ) }
                    onChange={ () => toggle( column.id ) }
                />
                <span className="wprm-manage-column-option-label"><Highlight text={ column.label } query={ query } /></span>
                { showGroup && <span className="wprm-manage-column-option-group">{ column.group }</span> }
            </label>
        );
    };

    return (
        <aside ref={ ref } className="wprm-manage-panel" aria-label={ __wprm( 'Columns' ) }>
            <div className="wprm-manage-panel-header">
                <h2>{ __wprm( 'Columns' ) }</h2>
                <button type="button" className="wprm-manage-icon-button" aria-label={ __wprm( 'Close the columns' ) } onClick={ onClose }>
                    <ManageIcon type="close" />
                </button>
            </div>
            <div className="wprm-manage-panel-body">
                <SearchInput value={ search } placeholder={ __wprm( 'Find a column...' ) } aria-label={ __wprm( 'Find a column' ) } onChange={ ( event ) => setSearch( event.target.value ) } />
                <div className="wprm-manage-panel-heading">
                    <h3 id="wprm-manage-shown-heading">{ __wprm( 'Shown, in this order' ) }</h3>
                    <button type="button" className="button-link" onClick={ onReset }>{ __wprm( 'Back to the default' ) }</button>
                </div>
                <DndContext
                    sensors={ sensors }
                    collisionDetection={ closestCenter }
                    onDragEnd={ ( { active, over } ) => {
                        if ( over && active.id !== over.id ) {
                            const to = Math.max( 1, shown.indexOf( over.id ) );
                            onChange( arrayMove( shown, shown.indexOf( active.id ), to ) );
                        }
                    } }
                >
                    <SortableContext items={ shown } strategy={ verticalListSortingStrategy }>
                        <ol className="wprm-manage-shown" aria-labelledby="wprm-manage-shown-heading">
                            {
                                shownColumns.map( ( column, index ) => (
                                    <ShownRow key={ column.id } column={ column } fixed={ 0 === index } index={ index } count={ shownColumns.length } onRemove={ toggle } onMove={ move } />
                                ) )
                            }
                        </ol>
                    </SortableContext>
                </DndContext>
                <div className="screen-reader-text" aria-live="polite">{ announcement }</div>
                {
                    query
                    ?
                    <div className="wprm-manage-column-group">
                        <h3>{ `${ matching.length } ${ 1 === matching.length ? __wprm( 'column matches' ) : __wprm( 'columns match' ) }` }</h3>
                        <div className="wprm-manage-column-list">{ matching.map( ( column ) => option( column, true ) ) }</div>
                    </div>
                    :
                    groups.map( ( group ) => {
                        const inGroup = columns.filter( ( column ) => column.group === group );
                        return (
                            <div key={ group } className="wprm-manage-column-group" role="group" aria-label={ group }>
                                <h3>{ group } <span>{ inGroup.length }</span></h3>
                                <div className="wprm-manage-column-grid">{ inGroup.map( ( column ) => option( column, false ) ) }</div>
                            </div>
                        );
                    } )
                }
            </div>
        </aside>
    );
};

export default ColumnsPanel;
