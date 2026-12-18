import React, { useEffect, useId, useState } from 'react';
import ApiWrapper from 'Shared/ApiWrapper';
import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';

const batchSize = 200;
const pageSize = 25;
const request = ( mode, data, options ) => ApiWrapper.call( `${ wprm_admin.endpoints.manage }/taxonomy/shopping-groups/${ mode }`, 'POST', data, options );

export async function applyShoppingGroups( { options: rows, changes }, progress ) {
    let saved = 0;
    for ( let start = 0; start < rows.length; start += batchSize ) {
        progress( { done: start, total: rows.length } );
        const batch = rows.slice( start, start + batchSize ).map( ( { id, name, group } ) => ( { id, name, group: group.trim() } ) );
        const response = await request( 'apply', { rows: batch } );
        if ( ! response || ! Number.isInteger( response.saved ) ) {
            return { result: formatText( __wprm( 'Confirmed %count% changes before the request failed. Check your ingredients before trying again.' ), { count: saved } ) };
        }
        saved += response.saved;
    }
    let note = '';
    if ( changes.length ) {
        const response = saved === rows.length && await request( 'remember', { changes } );
        note = ' ' + ( response && response.remembered ? __wprm( 'Future suggestions updated.' ) : __wprm( 'Future suggestions were not updated. Check your shopping list settings.' ) );
    }
    return { result: formatText( __wprm( 'Shopping list groups saved for %saved% of %total% ingredients.' ), { saved, total: rows.length } )
        + ( saved < rows.length ? ' ' + __wprm( 'Check any unsaved ingredients. They may have changed during review.' ) : '' ) + note };
}

const matchLabels = {
    exact: __wprm( 'Exact match' ),
    review: __wprm( 'Check ingredient language' ),
    alias: __wprm( 'Alternative name' ),
    variant: __wprm( 'Name variant' ),
    simplified: __wprm( 'Simplified name' ),
    combination: __wprm( 'Same aisle for all ingredients' ),
    pattern: __wprm( 'Pattern match' ),
    disabled: __wprm( 'Group disabled' ),
    other: __wprm( 'Other' ),
    unknown: __wprm( 'No match' ),
};

export default function ShoppingGroups( { ids, action, onActionChange } ) {
    const listId = useId();
    const [ rows, setRows ] = useState( null );
    const [ groups, setGroups ] = useState( [] );
    const [ limits, setLimits ] = useState( new Map() );
    const [ editor, setEditor ] = useState( null );
    const [ loaded, setLoaded ] = useState( 0 );

    const update = ( next, remembered = action.remembered || [] ) => {
        setRows( next );
        const options = next.filter( row => row.selected && row.group );
        const changes = remembered.filter( change => options.some( row => row.source === change.from && row.group === change.to ) );
        setEditor( null );
        onActionChange( { ...action, options, changes, remembered, editing: false } );
    };

    useEffect( () => {
        const controller = new AbortController();
        const { signal } = controller;
        async function preview() {
            const names = new Set();
            const all = [];
            for ( let start = 0; start < ids.length; start += batchSize ) {
                const batch = ids.slice( start, start + batchSize );
                const response = await request( 'preview', { ids: batch }, { signal } );
                if ( signal.aborted ) {
                    return;
                }
                if ( ! response || ! Array.isArray( response.rows ) ) {
                    setRows( false );
                    return;
                }
                response.groups.forEach( group => names.add( group ) );
                response.rows.forEach( row => all.push( { ...row, source: row.group, selected: 'exact' === row.match } ) );
                setLoaded( start + batch.length );
            }
            // Keep the site's own choices available alongside the configured aisle names.
            const existing = await request( 'inventory', {}, { signal } );
            if ( ! signal.aborted ) {
                if ( ! existing || ! Array.isArray( existing.groups ) ) {
                    setRows( false );
                    return;
                }
                existing.groups.forEach( item => names.add( item.name ) );
                setGroups( [ ...names ] );
                update( all );
            }
        }
        preview();
        return () => controller.abort();
    }, [ ids ] );

    if ( null === rows ) {
        return <p role="status">{ formatText( __wprm( 'Checking ingredients… %done% of %total%' ), { done: loaded, total: ids.length } ) }</p>;
    }
    if ( false === rows ) {
        return <p role="alert">{ __wprm( 'Could not load suggestions. Go back and try again.' ) }</p>;
    }
    if ( ! rows.length ) {
        return <p role="status">{ __wprm( 'No ungrouped ingredients in this selection.' ) }</p>;
    }

    const sections = new Map();
    for ( const row of rows ) {
        if ( ! sections.has( row.group ) ) {
            sections.set( row.group, [] );
        }
        sections.get( row.group ).push( row );
    }
    const names = [ ...new Set( [ ...groups, ...sections.keys() ] ) ].filter( Boolean ).sort( ( a, b ) => a.localeCompare( b ) );
    const allSelected = rows.every( row => ! row.group || row.selected );
    const start = ( group, item = null ) => {
        setEditor( { group, item, value: '' } );
        onActionChange( { ...action, editing: true } );
    };
    const destination = editor && editor.value.trim();
    const commit = () => {
        if ( ! destination || destination === editor.group ) {
            return;
        }
        if ( editor.item ) {
            // Moving an individual ingredient is always a one-off decision.
            update( rows.map( row => row === editor.item ? { ...row, group: destination, source: '', selected: true } : row ) );
        } else {
            // This includes rows below "Show more", keeping unchecked matches unchecked.
            update( rows.map( row => row.group === editor.group ? { ...row, group: destination } : row ),
                action.remembered.filter( change => change.to !== editor.group ) );
        }
    };
    const controls = () => (
        <div className="wprm-shopping-group-editor">
            <input type="text" list={ listId } autoFocus value={ editor.value }
                aria-label={ editor.item ? formatText( __wprm( 'Shopping list group for %name%' ), { name: editor.item.name } ) : __wprm( 'New group name' ) }
                placeholder={ __wprm( 'Choose or type a group' ) }
                onChange={ event => setEditor( { ...editor, value: event.target.value } ) }
                onKeyDown={ event => {
                    if ( 'Enter' === event.key && ! event.nativeEvent.isComposing ) {
                        event.preventDefault();
                        commit();
                    }
                } } />
            <button type="button" className="button button-compact" disabled={ ! destination || destination === editor.group } onClick={ commit }>
                { editor.item ? __wprm( 'Move' ) : sections.has( destination ) && destination ? __wprm( 'Merge' ) : __wprm( 'Rename' ) }
            </button>
            <button type="button" className="button-link" onClick={ () => update( rows ) }>{ __wprm( 'Cancel' ) }</button>
        </div>
    );

    return (
        <div className="wprm-shopping-group-review">
            <datalist id={ listId }>{ names.map( group => <option key={ group } value={ group } /> ) }</datalist>
            <div className="wprm-shopping-group-bar">
                <span role="status">{ formatText( __wprm( '%selected% selected · %total% ungrouped' ), { selected: action.options.length, total: rows.length } ) }</span>
                <button type="button" className="button-link" disabled={ !! editor || ! rows.some( row => row.group ) }
                    onClick={ () => update( rows.map( row => ( { ...row, selected: ! allSelected && !! row.group } ) ) ) }>
                    { allSelected ? __wprm( 'Clear selection' ) : __wprm( 'Select all suggestions' ) }
                </button>
            </div>
            { [ ...sections ].map( ( [ group, items ] ) => {
                const limit = limits.get( group ) || pageSize;
                const sources = [ ...new Set( items.map( row => row.source ) ) ].filter( name => name && name !== group );
                return (
                    <section key={ group } className="wprm-shopping-group-section" aria-label={ group || __wprm( 'No suggestion' ) }>
                        <div className="wprm-shopping-group-bar">
                            <strong>{ group || __wprm( 'No suggestion' ) } ({ items.length })</strong>
                            { group && <button type="button" disabled={ !! editor } className="button-link"
                                aria-label={ formatText( __wprm( 'Rename %group%' ), { group } ) }
                                onClick={ () => start( group ) }>{ __wprm( 'Rename or merge' ) }</button> }
                        </div>
                        { editor && ! editor.item && editor.group === group && controls() }
                        { wprm_admin_modal.can_remember_shopping_groups && sources.map( from => (
                            <label key={ from } className="wprm-shopping-group-remember">
                                <input type="checkbox" disabled={ !! editor || ! items.some( item => item.source === from && item.selected ) }
                                    checked={ action.changes.some( change => change.from === from ) }
                                    onChange={ event => update( rows, event.target.checked
                                        ? [ ...action.remembered, { from, to: group } ]
                                        : action.remembered.filter( change => change.from !== from ) ) } />
                                { formatText( __wprm( 'Use “%to%” instead of “%from%” for future suggestions on this site' ), { from, to: group } ) }
                            </label>
                        ) ) }
                        { items.slice( 0, limit ).map( row => (
                            <React.Fragment key={ row.id }>
                                <div className="wprm-shopping-group-row">
                                    <label>
                                        <input type="checkbox" checked={ row.selected } disabled={ !! editor || ! group }
                                            onChange={ event => update( rows.map( other => other === row ? { ...row, selected: event.target.checked } : other ) ) } />
                                        <span>{ row.name }{ 'exact' !== row.match && <small>{ matchLabels[ row.match ] }</small> }</span>
                                    </label>
                                    <button type="button" className="button-link" disabled={ !! editor } onClick={ () => start( group, row ) }
                                        aria-label={ formatText( __wprm( 'Move %name%' ), { name: row.name } ) }>
                                        { group ? __wprm( 'Move' ) : __wprm( 'Choose group' ) }
                                    </button>
                                </div>
                                { editor && editor.item === row && controls() }
                            </React.Fragment>
                        ) ) }
                        { items.length > limit && <button type="button" className="button-link" onClick={ () => setLimits( new Map( limits ).set( group, limit + pageSize ) ) }>
                            { formatText( __wprm( 'Show %count% more' ), { count: Math.min( pageSize, items.length - limit ) } ) }
                        </button> }
                    </section>
                );
            } ) }
        </div>
    );
}
