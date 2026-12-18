import React, { useEffect, useState } from 'react';
import ApiWrapper from 'Shared/ApiWrapper';
import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import '../../css/admin/manage/shopping-groups.scss';

const request = ( mode, data, options ) => ApiWrapper.call( `${ wprm_admin.endpoints.manage }/taxonomy/shopping-groups/${ mode }`, 'POST', data, options );
const actions = { rename: __wprm( 'Rename' ), merge: __wprm( 'Merge' ), delete: __wprm( 'Delete' ) };

export default function ShoppingGroups() {
    const [ data, setData ] = useState( null );
    const [ search, setSearch ] = useState( '' );
    const [ edit, setEdit ] = useState( null );
    const [ busy, setBusy ] = useState( false );
    const [ status, setStatus ] = useState( '' );

    const load = async ( signal ) => {
        const response = await request( 'inventory', {}, { signal } );
        if ( ! signal || ! signal.aborted ) {
            setData( response && Array.isArray( response.groups ) ? response : false );
        }
    };
    useEffect( () => {
        const controller = new AbortController();
        load( controller.signal );
        return () => controller.abort();
    }, [] );

    const groups = data ? [ ...data.groups ].sort( ( a, b ) => a.name.localeCompare( b.name ) ) : [];
    const visible = groups.filter( item => item.name.toLowerCase().includes( search.trim().toLowerCase() ) );
    const target = edit && edit.to.trim();
    const duplicate = edit && edit.mode === 'rename' && target !== edit.from && groups.some( item => item.name === target );

    const submit = async event => {
        event.preventDefault();
        if ( busy || duplicate || ( edit.mode !== 'delete' && ( ! target || edit.from === target ) ) ) {
            return;
        }
        setBusy( true );
        let remaining = edit.count;
        while ( remaining > 0 ) {
            // After the first batch of a rename, the destination must already exist.
            const mode = edit.mode === 'rename' && remaining < edit.count ? 'merge' : edit.mode;
            const result = await request( 'change', { mode, from: edit.from, to: target, remaining } );
            if ( ! result || ! Number.isInteger( result.saved ) || result.saved < 1 ) {
                break;
            }
            remaining -= result.saved;
            if ( ! result.complete ) {
                break;
            }
            setStatus( formatText( __wprm( 'Updated %done% of %total% ingredients.' ), { done: edit.count - remaining, total: edit.count } ) );
        }
        if ( remaining ) {
            setStatus( formatText( __wprm( 'Confirmed %done% of %total% changes. Review the refreshed groups before trying again.' ), { done: edit.count - remaining, total: edit.count } ) );
        } else if ( edit.remember ) {
            const response = await request( 'remember', { changes: [ { from: edit.from, to: target } ] } );
            setStatus( previous => previous + ' ' + ( response && response.remembered ? __wprm( 'Future suggestions updated.' ) : __wprm( 'Future suggestions were not updated. Check your shopping list settings.' ) ) );
        }
        setEdit( null );
        setSearch( '' );
        await load();
        setBusy( false );
    };

    return (
        <div className="wprm-manage-shopping-groups">
            <h1>{ __wprm( 'Shopping List Groups' ) }</h1>
            <p>{ __wprm( 'Changes apply to all ingredients in a group. Previously generated shopping lists stay unchanged.' ) }</p>
            <p><a href="#/ingredient">{ __wprm( 'Manage ingredients' ) }</a>{ ' · ' }{ __wprm( 'Assign a new group name to an ingredient to create a group.' ) }</p>
            { data && groups.length > 0 && <input type="search" className="wprm-manage-input" aria-label={ __wprm( 'Search groups' ) }
                placeholder={ __wprm( 'Search groups' ) } value={ search } disabled={ !! edit || busy } onChange={ event => setSearch( event.target.value ) } /> }
            <div role="status">{ status }</div>
            { null === data && <p>{ __wprm( 'Loading…' ) }</p> }
            { false === data && <button className="button" onClick={ () => load() }>{ __wprm( 'Try again' ) }</button> }
            { data && ! visible.length && <p>{ groups.length ? __wprm( 'No matching groups.' ) : __wprm( 'No ingredients have a shopping list group yet.' ) }</p> }
            { data && visible.length > 0 && <table className="widefat">
                <thead><tr><th>{ __wprm( 'Group' ) }</th><th>{ __wprm( 'Ingredients' ) }</th><th>{ __wprm( 'Actions' ) }</th></tr></thead>
                <tbody>{ visible.map( ( { name, count } ) => (
                    <React.Fragment key={ name }>
                        <tr>
                            <th scope="row">{ name }</th>
                            <td>{ count.toLocaleString() }</td>
                            <td><div className="wprm-groups-actions">
                                { Object.entries( actions ).map( ( [ mode, label ] ) => (
                                    <button key={ mode } type="button" className={ mode === 'delete' ? 'button-link button-link-delete' : 'button-link' }
                                        disabled={ !! edit || busy || ( mode === 'merge' && groups.length < 2 ) }
                                        onClick={ () => {
                                            setStatus( '' );
                                            setEdit( { mode, from: name, count, to: mode === 'rename' ? name : '', remember: false } );
                                        } }>{ label }<span className="screen-reader-text"> { name }</span></button>
                                ) ) }
                            </div></td>
                        </tr>
                        { edit && edit.from === name && <tr><td colSpan="3">
                            <form onSubmit={ submit }>
                                { edit.mode === 'rename' && <label>{ __wprm( 'New group name' ) }
                                    <input type="text" autoFocus disabled={ busy } value={ edit.to } onChange={ event => setEdit( { ...edit, to: event.target.value } ) } />
                                </label> }
                                { duplicate && <p role="alert">{ __wprm( 'That group already exists. Use Merge to combine the groups.' ) }</p> }
                                { edit.mode === 'merge' && <label>{ __wprm( 'Merge into' ) }
                                    <select autoFocus disabled={ busy } value={ edit.to } onChange={ event => setEdit( { ...edit, to: event.target.value } ) }>
                                        <option value="">{ __wprm( 'Choose group' ) }</option>
                                        { groups.filter( item => item.name !== name ).map( item => <option key={ item.name } value={ item.name }>{ item.name }</option> ) }
                                    </select>
                                </label> }
                                <p>{ formatText( edit.mode === 'delete'
                                    ? __wprm( 'Delete “%group%”? All ingredients in this group (%count%) will be kept and left ungrouped.' )
                                    : __wprm( 'This will change the group for every ingredient in “%group%” (%count%).' ), { group: name, count } ) }</p>
                                { wprm_admin_manage.can_remember_shopping_groups && data.defaults.includes( name ) && <label>
                                    <input type="checkbox" disabled={ busy } checked={ edit.remember } onChange={ event => setEdit( { ...edit, remember: event.target.checked } ) } />
                                    { edit.mode === 'delete' ? __wprm( 'Also disable future suggestions for this group' ) : __wprm( 'Also use the new name for future suggestions on this site' ) }
                                </label> }
                                <div className="wprm-groups-actions">
                                    <button className={ 'button ' + ( edit.mode === 'delete' ? 'button-link-delete' : 'button-primary' ) }
                                        disabled={ busy || duplicate || ( edit.mode !== 'delete' && ( ! target || target === name ) ) }>{ actions[ edit.mode ] }</button>
                                    <button className="button" type="button" disabled={ busy } onClick={ () => setEdit( null ) }>{ __wprm( 'Cancel' ) }</button>
                                </div>
                            </form>
                        </td></tr> }
                    </React.Fragment>
                ) ) }</tbody>
            </table> }
        </div>
    );
}
