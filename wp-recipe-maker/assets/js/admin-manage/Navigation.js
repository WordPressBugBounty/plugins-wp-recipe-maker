import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import { __wprm } from 'Shared/Translations';
import Popover from './table/Popover';
import ManageIcon from './table/icons';
import SearchInput from './table/SearchInput';
import Tip from './table/Tip';
import { DEFAULT_PINS, getGroups, getTableCount, getTableCountText, getTableGroup, getTableName, isTableAvailable, subscribeTableCounts } from './tables';
import { getPins, setPins, subscribe } from './preferences';

const pathFor = ( key ) => ( 'recipe' === key ? '/' : `/${ key }` );

/**
 * The count next to a table's name, with what it counts as its tooltip (and, for who doesn't
 * see the tooltip, as part of the link's name).
 *
 * @param {Object} props
 * @param {string} props.tableKey Table key.
 * @param {Object} props.options  Table options.
 */
const TableCount = ( { tableKey, options } ) => {
    const count = getTableCount( tableKey, options );
    if ( ! ( 0 < count ) ) {
        return null;
    }
    const text = getTableCountText( tableKey, options, count );

    return (
        <>
            <Tip text={ text }>
                <span className="wprm-manage-count" aria-hidden={ text ? 'true' : undefined }>{ count.toLocaleString() }</span>
            </Tip>
            { text && <span className="screen-reader-text">{ `, ${ text }` }</span> }
        </>
    );
};

/**
 * Navigation A (docs/plans/archive/20.0.0-manage-page.md, decision 1): "Recipes", the tables this
 * user pinned, the open table when it isn't pinned, then "All tables" with every table in four
 * groups, a search box and a pin on each. Tables this site doesn't have are named in one muted
 * line at the bottom of that list (decision 3).
 *
 * @param {Object} props
 * @param {Object} props.datatables Tables by key.
 * @param {string} props.current    Key of the open table.
 */
const Navigation = ( { datatables, current } ) => {
    const [ pins, setPinsState ] = useState( () => getPins() || DEFAULT_PINS );
    const [ open, setOpen ] = useState( false );
    const [ search, setSearch ] = useState( '' );
    const allButton = useRef( null );

    useEffect( () => subscribe( ( state ) => setPinsState( state.user.pins || DEFAULT_PINS ) ), [] );

    // A count that changed, like after a recipe went to the trash: draw the tabs again.
    const [ , setCountsVersion ] = useState( 0 );
    useEffect( () => subscribeTableCounts( () => setCountsVersion( ( version ) => version + 1 ) ), [] );

    const keys = Object.keys( datatables );
    const available = keys.filter( ( key ) => isTableAvailable( datatables[ key ] ) );
    const paid = keys.filter( ( key ) => ! isTableAvailable( datatables[ key ] ) );

    const togglePin = ( key ) => {
        const next = pins.includes( key ) ? pins.filter( ( pin ) => pin !== key ) : [ ...pins, key ];
        setPinsState( next );
        setPins( next );
    };

    const tabs = [ 'recipe', ...pins.filter( ( key ) => 'recipe' !== key && available.includes( key ) ) ];
    // An open table shows as a tab too, unless it is one this install has no access to.
    if ( current && ! tabs.includes( current ) && available.includes( current ) ) {
        tabs.push( current );
    }

    const tabLabel = ( key ) => ( 'recipe' === key ? __wprm( 'Recipes' ) : getTableName( key, datatables[ key ] ) );

    const query = search.trim().toLowerCase();
    const matches = ( key ) => ! query || getTableName( key, datatables[ key ] ).toLowerCase().includes( query );
    // While searching, groups without a match are left out.
    const groups = getGroups()
        .map( ( group ) => ( { ...group, keys: available.filter( ( key ) => getTableGroup( key, datatables[ key ] ) === group.id && matches( key ) ) } ) )
        .filter( ( group ) => ! query || group.keys.length );

    // Arrow keys go through the tables (and back to the search box), Enter in the search box
    // opens the first match.
    const onKeyDown = ( event ) => {
        const links = Array.from( event.currentTarget.querySelectorAll( '.wprm-manage-directory-item a' ) );
        const input = event.currentTarget.querySelector( 'input[type="search"]' );
        if ( 'Enter' === event.key && event.target === input ) {
            event.preventDefault();
            if ( links[0] ) {
                links[0].click();
            }
            return;
        }
        if ( ! [ 'ArrowDown', 'ArrowUp' ].includes( event.key ) || ! links.length ) {
            return;
        }
        const entries = [ input, ...links ].filter( ( entry ) => entry );
        const index = entries.indexOf( document.activeElement );
        const next = entries[ ( index + ( 'ArrowDown' === event.key ? 1 : entries.length - 1 ) ) % entries.length ];
        if ( next ) {
            event.preventDefault();
            next.focus();
        }
    };

    return (
        <nav className="wprm-manage-nav" aria-label={ __wprm( 'Manage tables' ) }>
            <div className="wprm-manage-nav-tabs">
                {
                    tabs.map( ( key ) => {
                        return (
                            <Link
                                key={ key }
                                to={ pathFor( key ) }
                                className={ `wprm-manage-nav-tab${ key === current ? ' wprm-manage-nav-tab-current' : '' }` }
                                aria-current={ key === current ? 'page' : undefined }
                            >
                                { tabLabel( key ) }
                                { /* What waits in a table shows on its tab too, like new recipe submissions. */ }
                                <TableCount tableKey={ key } options={ datatables[ key ] } />
                            </Link>
                        );
                    } )
                }
            </div>
            <button
                ref={ allButton }
                type="button"
                className={ `wprm-manage-button wprm-manage-nav-all${ open ? ' wprm-manage-button-open' : '' }` }
                aria-haspopup="dialog"
                aria-expanded={ open }
                onClick={ () => {
                    setSearch( '' );
                    setOpen( ! open );
                } }
            >
                { __wprm( 'All tables' ) }
                <ManageIcon type="chevronDown" />
            </button>
            {
                open
                &&
                <Popover anchor={ allButton } onClose={ () => setOpen( false ) } label={ __wprm( 'All tables' ) } className="wprm-manage-directory" initialFocus="input" onKeyDown={ onKeyDown }>
                    <SearchInput
                        className="wprm-manage-directory-search"
                        value={ search }
                        placeholder={ __wprm( 'Find a table...' ) }
                        aria-label={ __wprm( 'Find a table' ) }
                        onChange={ ( event ) => setSearch( event.target.value ) }
                    />
                    <div className="wprm-manage-directory-groups">
                        {
                            groups.map( ( group ) => {
                                const inGroup = group.keys;

                                return (
                                    <div key={ group.id } className="wprm-manage-directory-group" role="group" aria-labelledby={ `wprm-manage-directory-${ group.id }` }>
                                        <h3 id={ `wprm-manage-directory-${ group.id }` }>{ group.label }</h3>
                                        {
                                            inGroup.map( ( key ) => {
                                                const pinned = 'recipe' === key || pins.includes( key );
                                                const name = getTableName( key, datatables[ key ] );
                                                const pinTip = 'recipe' === key ? __wprm( 'Recipes are always pinned' ) : ( pinned ? __wprm( 'Unpin from the tabs at the top' ) : __wprm( 'Pin as a tab at the top' ) );

                                                return (
                                                    <div key={ key } className={ `wprm-manage-directory-item${ key === current ? ' wprm-manage-directory-item-current' : '' }` }>
                                                        <Link to={ pathFor( key ) } aria-current={ key === current ? 'page' : undefined } onClick={ () => setOpen( false ) }>
                                                            { name }
                                                            <TableCount tableKey={ key } options={ datatables[ key ] } />
                                                            { key === current && <ManageIcon type="check" className="wprm-manage-directory-check" /> }
                                                        </Link>
                                                        <Tip text={ pinTip } wrap>
                                                            <button
                                                                type="button"
                                                                className={ `wprm-manage-pin${ pinned ? ' wprm-manage-pin-set' : '' }` }
                                                                aria-pressed={ pinned }
                                                                disabled={ 'recipe' === key }
                                                                aria-label={ 'recipe' === key ? __wprm( 'Recipes are always pinned' ) : `${ pinned ? __wprm( 'Unpin' ) : __wprm( 'Pin' ) } ${ name }` }
                                                                onClick={ () => togglePin( key ) }
                                                            >
                                                                <ManageIcon type="pin" />
                                                            </button>
                                                        </Tip>
                                                    </div>
                                                );
                                            } )
                                        }
                                    </div>
                                );
                            } )
                        }
                        { query && 0 === groups.length && <p className="wprm-manage-muted wprm-manage-directory-empty" role="status">{ __wprm( 'No tables match.' ) }</p> }
                    </div>
                    {
                        0 < paid.length
                        &&
                        <p className="wprm-manage-directory-paid">
                            <span className="wprm-manage-directory-paid-label">{ __wprm( 'With a paid plan:' ) }</span>{ ' ' }
                            { paid.map( ( key ) => getTableName( key, datatables[ key ] ) ).join( ', ' ) }
                            { ' · ' }
                            <a href={ wprm_admin_manage.paid_info_url || 'https://bootstrapped.ventures/wp-recipe-maker/get-the-plugin/' } target="_blank" rel="noopener noreferrer">{ __wprm( 'What these do' ) }</a>
                        </p>
                    }
                </Popover>
            }
        </nav>
    );
};

export default Navigation;
