import React, { useContext, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import he from 'he';

import ApiWrapper from 'Shared/ApiWrapper';
import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';

import FieldLabelContext from '../FieldLabelContext';
import { keepFocusOnPress, useLayer } from '../../recipe/shell/layers';
import { getTermStore } from './store';
import {
    SHOW_ALL_MAX,
    findByName,
    hasSeparator,
    isNewTerm,
    listOptions,
    nextRow,
    pastedList,
    sameName,
    startingRow,
    termForName,
    termKey,
    termName,
} from './terms';

const icon = ( path ) => <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{ path }</svg>;
const TICK = icon( <path d="M3.5 8.4l3 3 6-6.6" /> );
const PLUS = icon( <path d="M8 3.5v9M3.5 8h9" /> );
const PENCIL = icon( <path d="M10.8 2.7l2.5 2.5-7.6 7.6-3.2.7.7-3.2z" /> );
const SPARK = <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true" focusable="false"><path d="M7 1.5l1.4 3.9 3.9 1.4-3.9 1.4L7 12.100 5.600 8.200 1.700 6.800l3.900-1.400zM12.500 10l.7 1.800 1.800.7-1.800.7-.7 1.800-.7-1.800-1.800-.7 1.800-.7z" /></svg>;

const recipes = ( count ) => 1 === count ? __wprm( '1 recipe' ) : formatText( __wprm( '%count% recipes' ), { count } );

/**
 * The terms of one taxonomy on a recipe (docs/plans/archive/20.0.0-recipe-modal-categories.md):
 * every term is a button that turns it on or off, and a text field finds and adds the rest.
 * A term can be renamed where it stands; that is saved at once, for the whole site.
 *
 * @param {Object}   props
 * @param {string}   props.id          Taxonomy key, like "course".
 * @param {Array}    props.value       The recipe's terms.
 * @param {Function} props.onChange    Called with the recipe's new terms.
 * @param {Array}    props.suggestions Names suggested for this recipe.
 */
const FieldTerms = ( props ) => {
    const { id } = props;
    const category = ( wprm_admin_modal.categories || {} )[ id ] || {};
    const creatable = false !== category.creatable;
    const canRename = !! category.can_rename;
    const allLoaded = false !== category.all_terms_loaded;
    const total = category.total_terms || 0;
    const showAll = allLoaded && total <= SHOW_ALL_MAX;

    const store = getTermStore( id );
    useSyncExternalStore( store.subscribe, store.getVersion );

    const labelId = useContext( FieldLabelContext );
    const listId = `wprm-admin-modal-field-terms-list${ useId().replace( /:/g, '-' ) }`;
    const wrap = useRef( null );
    const input = useRef( null );
    const mounted = useRef( true );
    const press = useRef( null );

    const [ query, setQuery ] = useState( '' );
    const [ open, setOpen ] = useState( false );
    const [ picked, setPicked ] = useState( null );
    const [ searching, setSearching ] = useState( false );
    const [ renaming, setRenaming ] = useState( null );
    const [ notice, setNotice ] = useState( null );

    useEffect( () => () => { mounted.current = false; }, [] );

    // The recipe's terms with the names the editor knows them by.
    const value = ( Array.isArray( props.value ) ? props.value : [] ).filter( ( term ) => term && termName( term ) );
    const known = store.all();
    const current = value.map( ( term ) => isNewTerm( term ) ? term : ( store.get( term.term_id ) || { ...term, name: he.decode( String( term.name || '' ) ) } ) );
    const chosen = current.map( termKey );

    // A recipe can have terms the editor wasn't loaded with.
    const unknown = value.filter( ( term ) => ! isNewTerm( term ) && ! store.get( term.term_id ) );
    useEffect( () => {
        if ( unknown.length ) {
            store.put( unknown );
        }
    }, [ unknown.map( termKey ).join( ',' ) ] );

    // The row keeps its order while the editor is open.
    const rowKeys = useRef( null );
    rowKeys.current = null === rowKeys.current ? startingRow( { top: known, value: current, showAll } ) : nextRow( rowKeys.current, current );
    const byKey = {};
    known.forEach( ( term ) => { byKey[ termKey( term ) ] = term; } );
    current.forEach( ( term ) => { byKey[ termKey( term ) ] = term; } );
    const row = rowKeys.current.filter( ( key ) => byKey[ key ] );

    const change = ( terms ) => {
        // Terms the recipe already had go back as they were.
        const before = {};
        value.forEach( ( term, index ) => { before[ chosen[ index ] ] = term; } );
        props.onChange( terms.map( ( term ) => before[ termKey( term ) ] || term ) );
    };
    const add = ( terms ) => {
        const added = [];
        terms.forEach( ( term ) => {
            if ( ! chosen.includes( termKey( term ) ) && ! added.some( ( other ) => termKey( other ) === termKey( term ) ) ) {
                added.push( term );
            }
        } );
        if ( added.length ) {
            change( [ ...current, ...added ] );
        }
    };
    const toggle = ( term ) => {
        const key = termKey( term );
        change( chosen.includes( key ) ? current.filter( ( other ) => termKey( other ) !== key ) : [ ...current, term ] );
    };

    // Look on the server for what the loaded terms don't have.
    const typed = query.trim();
    useEffect( () => {
        if ( allLoaded || ! typed || hasSeparator( query ) ) {
            setSearching( false );
            return undefined;
        }

        setSearching( true );
        const timer = window.setTimeout( () => {
            ApiWrapper.call( `${ wprm_admin.endpoints.modal }/categories`, 'POST', { taxonomy: id, search: typed }, { silent: true } ).then( ( response ) => {
                if ( mounted.current ) {
                    store.put( response && response.terms ? response.terms : [] );
                    setSearching( ( now ) => typed === input.current?.value.trim() ? false : now );
                }
            } ).catch( () => mounted.current && setSearching( false ) );
        }, 250 );

        return () => window.clearTimeout( timer );
    }, [ typed, allLoaded ] );

    const list = listOptions( { query, known, value: current, row, creatable, canRename } );
    const active = picked && picked.query === query && picked.index < list.options.length ? picked.index : list.active;
    const hint = ! typed && creatable;
    const showList = open && ! renaming && ( 0 < list.options.length || hint || !! typed );

    /**
     * Give a term another name. One the recipe only just got changes with the recipe; one
     * that exists changes for the whole site, at once.
     */
    const rename = ( term, to, { andAdd = false, undo = false } = {} ) => {
        const name = String( to || '' ).replace( /\s+/g, ' ' ).trim();
        const from = termName( term );
        // A rename chosen from the list has no box open: it gets one when there is something to say.
        const fail = ( error ) => mounted.current && setRenaming( ( now ) => ! now || ( now.quiet && ! error ) ? null : { ...now, busy: false, quiet: false, error } );

        if ( ! name || name === from ) {
            setRenaming( null );
            return;
        }

        if ( isNewTerm( term ) ) {
            const taken = findByName( [ ...known, ...current.filter( ( other ) => other !== term ) ], name );
            if ( ( taken.exact || taken.other ) && ( taken.exact || taken.other ) !== term ) {
                fail( formatText( __wprm( '“%name%” already exists.' ), { name: termName( taken.exact || taken.other ) } ) );
                return;
            }
            const renamed = { term_id: name, name };
            const without = current.filter( ( other ) => other !== term );
            change( chosen.includes( termKey( term ) ) || andAdd ? [ ...without, renamed ] : without );
            setRenaming( null );
            return;
        }

        const isTaken = ( terms ) => terms.some( ( other ) => other.term_id !== term.term_id && sameName( termName( other ), name ) );
        const taken = () => fail( formatText( __wprm( '“%name%” already exists.' ), { name } ) );

        if ( isTaken( known ) ) {
            taken();
            return;
        }

        setRenaming( ( now ) => now ? { ...now, busy: true, error: null } : now );

        // Terms the editor wasn't loaded with can have the name too.
        const check = allLoaded
            ? Promise.resolve( false )
            : ApiWrapper.call( `${ wprm_admin.endpoints.modal }/categories`, 'POST', { taxonomy: id, search: name }, { silent: true } )
                .then( ( response ) => isTaken( ( response && response.terms ? response.terms : [] ).map( ( other ) => ( { ...other, name: he.decode( String( other.name || '' ) ) } ) ) ) );

        check.then( ( exists ) => {
            if ( exists ) {
                taken();
                return false;
            }
            return ApiWrapper.call( `${ wprm_admin.endpoints.taxonomy }${ id }/${ term.term_id }`, 'POST', { name } );
        } ).then( ( response ) => {
            if ( ! mounted.current || false === response ) {
                // The request's own message has said what went wrong.
                fail( null );
                return;
            }
            if ( ! response || ! response.id ) {
                return;
            }

            store.rename( term.term_id, he.decode( String( response.name || name ) ) );
            setRenaming( null );
            setNotice( undo ? null : { term: { ...term, name }, from, count: term.count || 0 } );

            if ( andAdd && ! chosen.includes( termKey( term ) ) ) {
                change( [ ...current, term ] );
            }
        } ).catch( () => fail( __wprm( 'The name could not be changed. Try again.' ) ) );
    };

    const choose = ( option ) => {
        switch ( option.type ) {
            case 'term':
            case 'use':
                add( [ option.term ] );
                break;
            case 'create':
            case 'one':
                add( [ { term_id: option.name, name: option.name } ] );
                break;
            case 'list':
                add( option.terms );
                break;
            case 'rename':
                if ( ! rowKeys.current.includes( termKey( option.term ) ) ) {
                    rowKeys.current = [ ...rowKeys.current, termKey( option.term ) ];
                }
                setRenaming( { key: termKey( option.term ), text: option.name, busy: true, error: null, quiet: true } );
                rename( option.term, option.name, { andAdd: true } );
                break;
        }

        setQuery( '' );
        setPicked( null );
    };

    const startRename = ( term ) => {
        setOpen( false );
        setNotice( null );
        // A term from the list has no place in the row yet.
        if ( ! rowKeys.current.includes( termKey( term ) ) ) {
            rowKeys.current = [ ...rowKeys.current, termKey( term ) ];
        }
        setRenaming( { key: termKey( term ), text: termName( term ), busy: false, error: null } );
    };

    useLayer( wrap, {
        open: showList || ( !! renaming && ! renaming.quiet ),
        autoFocus: false,
        restoreFocus: false,
        blocksShortcuts: false,
        onDismiss: () => {
            if ( renaming ) {
                setRenaming( null );
            } else if ( query ) {
                setQuery( '' );
            } else {
                setOpen( false );
            }
        },
    } );

    const onKeyDown = ( event ) => {
        if ( 'ArrowDown' === event.key || 'ArrowUp' === event.key ) {
            if ( list.options.length ) {
                event.preventDefault();
                const step = 'ArrowDown' === event.key ? 1 : -1;
                setOpen( true );
                setPicked( { query, index: ( ( -1 === active && 0 > step ? 0 : active ) + step + list.options.length ) % list.options.length } );
            }
        } else if ( 'Enter' === event.key ) {
            // Never the editor's own default button.
            event.preventDefault();
            if ( showList && list.options[ active ] ) {
                choose( list.options[ active ] );
            }
        }
    };

    const onPaste = ( event ) => {
        const text = event.clipboardData ? event.clipboardData.getData( 'text' ) : '';

        // A text field drops line breaks: keep them as commas.
        if ( /\n/.test( text.trim() ) ) {
            event.preventDefault();
            const field = event.target;
            const start = field.selectionStart === null ? query.length : field.selectionStart;
            const end = field.selectionEnd === null ? query.length : field.selectionEnd;
            setQuery( query.slice( 0, start ) + pastedList( text ) + query.slice( end ) );
            setOpen( true );
        }
    };

    let placeholder = __wprm( 'Add your own…' );
    if ( ! showAll ) {
        placeholder = formatText( creatable ? __wprm( 'Search %count% or add…' ) : __wprm( 'Search %count%…' ), { count: total } );
    } else if ( ! known.length ) {
        placeholder = __wprm( 'Type a name and press Enter…' );
    }

    const suggestions = ( props.suggestions || [] )
        .map( ( name ) => termForName( [ ...known, ...current ], name, creatable ) )
        .filter( ( term, index, all ) => term && ! chosen.includes( termKey( term ) ) && index === all.findIndex( ( other ) => other && termKey( other ) === termKey( term ) ) );
    const suggestedKeys = suggestions.map( termKey );
    const extraSuggestions = suggestions.filter( ( term ) => ! row.includes( termKey( term ) ) );
    const hasItems = 0 < row.length || 0 < extraSuggestions.length;

    // A list or box that would reach past the end of the row opens towards the row instead.
    const keepInside = ( element ) => {
        if ( element && wrap.current ) {
            element.classList.remove( 'wprm-admin-modal-field-terms-end' );
            element.classList.toggle( 'wprm-admin-modal-field-terms-end', element.getBoundingClientRect().right > wrap.current.getBoundingClientRect().right + 1 );
        }
    };

    // Press and hold renames on a touch screen, where nothing hovers.
    const hold = ( term ) => ( {
        onPointerDown: ( event ) => {
            if ( 'touch' === event.pointerType && ( canRename || isNewTerm( term ) ) ) {
                window.clearTimeout( press.current );
                press.current = window.setTimeout( () => {
                    press.current = 'held';
                    startRename( term );
                }, 550 );
            }
        },
        onPointerUp: () => { if ( 'held' !== press.current ) { window.clearTimeout( press.current ); } },
        onPointerLeave: () => { if ( 'held' !== press.current ) { window.clearTimeout( press.current ); } },
        onPointerCancel: () => { window.clearTimeout( press.current ); press.current = null; },
        onContextMenu: ( event ) => { if ( 'held' === press.current ) { event.preventDefault(); } },
    } );

    const renameBox = ( term ) => {
        const count = term.count || 0;
        const confirm = () => ! renaming.busy && rename( term, renaming.text );

        return (
            <span
                key={ termKey( term ) }
                className="wprm-admin-modal-field-terms-rename"
                onBlur={ ( event ) => {
                    if ( ! renaming.busy && ! event.currentTarget.contains( event.relatedTarget ) ) {
                        setRenaming( null );
                    }
                } }
            >
                <input
                    type="text"
                    autoFocus
                    size={ Math.max( 6, renaming.text.length + 1 ) }
                    value={ renaming.text }
                    aria-label={ formatText( __wprm( 'New name for %item%' ), { item: termName( term ) } ) }
                    onFocus={ ( event ) => event.target.select() }
                    onChange={ ( event ) => setRenaming( { ...renaming, text: event.target.value, error: null } ) }
                    onKeyDown={ ( event ) => {
                        if ( 'Enter' === event.key ) {
                            event.preventDefault();
                            confirm();
                        }
                    } }
                />
                <span ref={ keepInside } className="wprm-admin-modal-field-terms-rename-box" onMouseDown={ keepFocusOnPress }>
                    {
                        renaming.error
                        ? <span className="wprm-admin-modal-field-terms-rename-error" role="alert">{ renaming.error }</span>
                        : ! isNewTerm( term ) && <span className="wprm-admin-modal-field-terms-rename-text">
                            { 1 < count ? formatText( __wprm( 'The name changes on all %count% recipes that use it.' ), { count } ) : __wprm( 'The name changes everywhere it is used.' ) }
                        </span>
                    }
                    <span className="wprm-admin-modal-field-terms-rename-actions">
                        <button type="button" className="button button-primary button-small" disabled={ renaming.busy } onClick={ confirm }>{ __wprm( 'Rename' ) }</button>
                        <button type="button" className="button-link" onClick={ () => setRenaming( null ) }>{ __wprm( 'Cancel' ) }</button>
                    </span>
                </span>
            </span>
        );
    };

    const option = ( item, index ) => {
        const isActive = index === active;
        const key = `${ item.type }-${ item.term ? termKey( item.term ) : item.name || 'list' }`;
        let content;

        switch ( item.type ) {
            case 'term':
                content = <>
                    { item.on && <span className="wprm-admin-modal-field-terms-option-icon">{ TICK }</span> }
                    <span className="wprm-admin-modal-field-terms-option-label">{ termName( item.term ) }</span>
                    { ! isNewTerm( item.term ) && <span className="wprm-admin-modal-field-terms-option-note">{ recipes( item.term.count || 0 ) }</span> }
                    {
                        canRename && ! typed && ! isNewTerm( item.term )
                        && <button
                            type="button"
                            tabIndex={ -1 }
                            className="wprm-admin-modal-field-terms-option-edit"
                            aria-label={ formatText( __wprm( 'Rename %item%' ), { item: termName( item.term ) } ) }
                            title={ __wprm( 'Rename' ) }
                            onClick={ ( event ) => {
                                event.stopPropagation();
                                startRename( item.term );
                            } }
                        >{ PENCIL }</button>
                    }
                </>;
                break;
            case 'create':
                content = <><span className="wprm-admin-modal-field-terms-option-icon">{ PLUS }</span><span className="wprm-admin-modal-field-terms-option-label">{ formatText( __wprm( 'Add “%name%” as new' ), { name: item.name } ) }</span></>;
                break;
            case 'one':
                content = <><span className="wprm-admin-modal-field-terms-option-icon">{ PLUS }</span><span className="wprm-admin-modal-field-terms-option-label">{ formatText( __wprm( 'Add “%name%” as one term' ), { name: item.name } ) }</span></>;
                break;
            case 'use':
                content = <><span className="wprm-admin-modal-field-terms-option-icon">{ TICK }</span><span className="wprm-admin-modal-field-terms-option-label">{ formatText( __wprm( 'Use “%name%”' ), { name: termName( item.term ) } ) }</span></>;
                break;
            case 'rename':
                content = <>
                    <span className="wprm-admin-modal-field-terms-option-icon">{ PENCIL }</span>
                    <span className="wprm-admin-modal-field-terms-option-label">{ formatText( __wprm( 'Rename it to “%name%”' ), { name: item.name } ) }</span>
                    { ! isNewTerm( item.term ) && <span className="wprm-admin-modal-field-terms-option-note">{ recipes( item.term.count || 0 ) }</span> }
                </>;
                break;
            case 'list':
                content = <>
                    <span className="wprm-admin-modal-field-terms-option-icon">{ PLUS }</span>
                    <span className="wprm-admin-modal-field-terms-option-label">
                        { formatText( __wprm( 'Add %count% terms' ), { count: item.terms.length } ) }
                        <span className="wprm-admin-modal-field-terms-option-detail">
                            { item.terms.map( termName ).join( ' · ' ) }
                            { allLoaded && 0 < item.fresh.length && item.fresh.length < item.terms.length && ` (${ formatText( __wprm( 'new: %names%' ), { names: item.fresh.join( ', ' ) } ) })` }
                        </span>
                    </span>
                </>;
                break;
        }

        return (
            <li
                key={ key }
                id={ `${ listId }-${ index }` }
                role="option"
                aria-selected={ isActive }
                className={ `wprm-admin-modal-field-terms-option wprm-admin-modal-field-terms-option-${ item.type }${ isActive ? ' wprm-admin-modal-field-terms-option-active' : '' }` }
                onMouseMove={ () => ! isActive && setPicked( { query, index } ) }
                onClick={ () => {
                    choose( item );
                    if ( input.current ) {
                        input.current.focus();
                    }
                } }
            >
                { content }
                { isActive && <kbd aria-hidden="true">↵</kbd> }
            </li>
        );
    };

    return (
        <div
            ref={ wrap }
            className={ `wprm-admin-modal-field-terms${ creatable ? '' : ' wprm-admin-modal-field-terms-fixed' }${ hasItems ? '' : ' wprm-admin-modal-field-terms-empty' }` }
            role="group"
            aria-labelledby={ labelId || undefined }
        >
            {
                hasItems
                && <div className="wprm-admin-modal-field-terms-items">
                    {
                        row.map( ( key ) => {
                            const term = byKey[ key ];
                            const on = chosen.includes( key );
                            const renamable = canRename || isNewTerm( term );

                            if ( renaming && ! renaming.quiet && renaming.key === key ) {
                                return renameBox( term );
                            }

                            return (
                                <span key={ key } className="wprm-admin-modal-field-terms-item">
                                    <button
                                        type="button"
                                        className={ `wprm-admin-modal-field-terms-term${ on ? ' wprm-admin-modal-field-terms-term-on' : '' }${ suggestedKeys.includes( key ) ? ' wprm-admin-modal-field-terms-term-suggested' : '' }` }
                                        aria-pressed={ on }
                                        aria-keyshortcuts={ renamable ? 'F2' : undefined }
                                        title={ suggestedKeys.includes( key ) ? __wprm( 'Suggested for this recipe' ) : undefined }
                                        onClick={ () => {
                                            if ( 'held' === press.current ) {
                                                press.current = null;
                                                return;
                                            }
                                            setNotice( null );
                                            toggle( term );
                                        } }
                                        onKeyDown={ ( event ) => {
                                            if ( 'F2' === event.key && renamable ) {
                                                event.preventDefault();
                                                startRename( term );
                                            }
                                        } }
                                        { ...hold( term ) }
                                    >
                                        { on ? TICK : suggestedKeys.includes( key ) ? SPARK : null }
                                        <span>{ termName( term ) }</span>
                                        { isNewTerm( term ) && <span className="wprm-admin-modal-field-terms-new" title={ __wprm( 'Added when the recipe is saved' ) }>{ __wprm( 'New' ) }</span> }
                                    </button>
                                    {
                                        renamable
                                        && <button
                                            type="button"
                                            tabIndex={ -1 }
                                            className="wprm-admin-modal-field-terms-edit"
                                            aria-label={ formatText( __wprm( 'Rename %item%' ), { item: termName( term ) } ) }
                                            title={ __wprm( 'Rename' ) }
                                            onClick={ () => startRename( term ) }
                                        >{ PENCIL }</button>
                                    }
                                </span>
                            );
                        } )
                    }
                    {
                        extraSuggestions.map( ( term ) => (
                            <button
                                key={ `suggested-${ termKey( term ) }` }
                                type="button"
                                className="wprm-admin-modal-field-terms-term wprm-admin-modal-field-terms-term-suggested"
                                aria-pressed={ false }
                                title={ __wprm( 'Suggested for this recipe' ) }
                                onClick={ () => add( [ term ] ) }
                            >{ SPARK }<span>{ termName( term ) }</span></button>
                        ) )
                    }
                </div>
            }
            {
                ( creatable || ! showAll )
                && <span className="wprm-admin-modal-field-terms-entry">
                    <input
                        ref={ input }
                        type="text"
                        role="combobox"
                        autoComplete="off"
                        aria-labelledby={ labelId || undefined }
                        aria-autocomplete="list"
                        aria-expanded={ showList }
                        aria-controls={ showList ? listId : undefined }
                        aria-activedescendant={ showList && -1 < active ? `${ listId }-${ active }` : undefined }
                        placeholder={ placeholder }
                        value={ query }
                        onChange={ ( event ) => {
                            setQuery( event.target.value );
                            setOpen( true );
                            setNotice( null );
                        } }
                        onFocus={ () => setOpen( true ) }
                        onClick={ () => setOpen( true ) }
                        onBlur={ ( event ) => {
                            if ( ! wrap.current || ! wrap.current.contains( event.relatedTarget ) ) {
                                setOpen( false );
                            }
                        } }
                        onKeyDown={ onKeyDown }
                        onPaste={ onPaste }
                    />
                    {
                        showList
                        && <div ref={ keepInside } className="wprm-admin-modal-field-terms-list" onMouseDown={ keepFocusOnPress }>
                            { list.capitals && <div className="wprm-admin-modal-field-terms-list-note">{ formatText( __wprm( '“%name%” exists, with other capitals.' ), { name: termName( list.capitals ) } ) }</div> }
                            { ! typed && ! showAll && 0 < list.options.length && <div className="wprm-admin-modal-field-terms-list-title">{ __wprm( 'Most used' ) }</div> }
                            <ul id={ listId } role="listbox" aria-labelledby={ labelId || undefined }>
                                { list.options.map( option ) }
                            </ul>
                            { searching && <div className="wprm-admin-modal-field-terms-list-status" role="status">{ __wprm( 'Searching…' ) }</div> }
                            { !! typed && ! searching && ! list.options.length && <div className="wprm-admin-modal-field-terms-list-status" role="status">{ __wprm( 'No matches' ) }</div> }
                            {
                                hint
                                && <div className="wprm-admin-modal-field-terms-list-hint">
                                    <span>{ __wprm( 'Type any name and press Enter to add it. Paste a list with commas to add several at once.' ) }</span>
                                    { canRename && wprm_admin.manage_url && <a href={ `${ wprm_admin.manage_url }#/${ id }` } target="_blank" rel="noopener noreferrer">{ __wprm( 'Manage all' ) }</a> }
                                </div>
                            }
                        </div>
                    }
                </span>
            }
            {
                notice
                && <div className="wprm-admin-modal-field-terms-notice" role="status">
                    { TICK }
                    <span>{ 1 < notice.count ? formatText( __wprm( 'Renamed on %count% recipes.' ), { count: notice.count } ) : __wprm( 'Renamed.' ) }</span>
                    <button
                        type="button"
                        className="button-link"
                        onClick={ () => {
                            setNotice( null );
                            rename( notice.term, notice.from, { undo: true } );
                        } }
                    >{ __wprm( 'Undo' ) }</button>
                </div>
            }
        </div>
    );
};

export default FieldTerms;
