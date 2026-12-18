import React, { useEffect, useRef, useState } from 'react';

import '../../../css/admin/modal/picker.scss';

import Loader from 'Shared/Loader';
import RequestFailureInline from 'Shared/RequestFailureInline';
import { __wprm } from 'Shared/Translations';

import createDebouncedSearch from './createDebouncedSearch';
import { mergeLatest } from './sources';

// The check at the end of the picked row. aria-selected already says it to a screen reader.
const pickedIcon = (
    <svg className="wprm-picker-check" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M4.5 10.5l3.5 3.5 7.5-8" />
    </svg>
);

/**
 * Pick one recipe or list (docs/plans/archive/20.0.0-recipe-modal.md, section 4.5): a search field
 * over a list, the latest items until something is typed, then the search results, each row
 * with its details. One row is picked with a click or the arrow keys from the search field (a
 * combobox with a listbox); a double click, or Enter when the picker owns it, confirms it.
 * Used by "Duplicate a recipe" in the editor (recipe/shell/DuplicateRecipeDialog.js) and by
 * the `select` window (select/index.js). The dialog around it belongs to its host.
 *
 * @param {Object}   props
 * @param {Object}   props.source       What it lists (sources.js): { latest(), search(), labels }.
 * @param {Array}    props.fixedRows    Rows above the others that stay while searching, like
 *                                      "First recipe on page". They are no search result.
 * @param {Object}   props.value        The picked row, or null.
 * @param {Function} props.onChange     Called with the picked row, or null.
 * @param {Function} props.onConfirm    Called with a row on a double click, and on Enter with
 *                                      `enterConfirms`.
 * @param {boolean}  props.enterConfirms Whether the picker handles Enter. Not in a host that
 *                                      submits a form on Enter, like an editor dialog.
 * @param {boolean}  props.autoFocus    Focus the search field when it shows. Not in a host that
 *                                      places the focus itself.
 * @param {Array}    props.checkedIds   Pick several instead (the Manage page's merge window):
 *                                      the ids of the rows that are in. `value` is then only the
 *                                      row the arrow keys are on.
 * @param {Function} props.onToggle     With `checkedIds`: called with a row on a click, and on
 *                                      Enter with `enterConfirms`, to put it in or take it out.
 * @param {string}   props.idPrefix     Prefix for the ids, unique per picker.
 * @param {string}   props.label        The search field's label.
 * @param {string}   props.placeholder  The search field's placeholder.
 */
const Picker = ( props ) => {
    const { source, value = null, onChange, onConfirm, idPrefix } = props;
    const labels = source.labels;
    const fixedRows = props.fixedRows || [];
    // Several rows can be in: a click puts one in or takes it out.
    const multi = Array.isArray( props.checkedIds );

    const [ latest, setLatest ] = useState( () => source.latest() );
    // The answer with the latest items is still on its way.
    const [ latestPending, setLatestPending ] = useState( true );
    // That answer didn't come: false, or what went wrong (null when unknown).
    const [ latestFailure, setLatestFailure ] = useState( false );
    const [ search, setSearch ] = useState( '' );
    // 'idle' (the latest items), 'searching', 'done' or 'failed'.
    const [ state, setState ] = useState( 'idle' );
    const [ results, setResults ] = useState( [] );
    const [ failure, setFailure ] = useState( null );

    const searcher = useRef( null );
    if ( ! searcher.current ) {
        searcher.current = createDebouncedSearch( source.search );
    }
    const requestId = useRef( 0 );
    const listRef = useRef( null );
    const inputRef = useRef( null );

    const mounted = useRef( true );

    // The details of the latest items; the list shows without them until then.
    const loadLatest = () => {
        setLatestPending( true );
        setLatestFailure( false );
        source.search( '' ).then( ( answer ) => {
            if ( ! mounted.current ) {
                return;
            }
            if ( answer && answer.rows ) {
                setLatest( ( current ) => mergeLatest( current, answer ) );
            } else {
                setLatestFailure( answer && answer.failure && true !== answer.failure ? answer.failure : null );
            }
            setLatestPending( false );
        }, () => {
            if ( mounted.current ) {
                setLatestFailure( null );
                setLatestPending( false );
            }
        } );
    };

    useEffect( () => {
        mounted.current = true;
        loadLatest();

        return () => {
            mounted.current = false;
            searcher.current.cancel();
        };
    }, [] );

    useEffect( () => {
        if ( ! props.autoFocus || ! inputRef.current ) {
            return undefined;
        }

        const input = inputRef.current;
        input.focus();

        // A window that opens focuses itself after its content is drawn (react-modal).
        const frame = window.requestAnimationFrame( () => {
            const active = input.ownerDocument.activeElement;

            if ( input.isConnected && active !== input && ( ! active || active === input.ownerDocument.body || active.contains( input ) ) ) {
                input.focus();
            }
        } );

        return () => window.cancelAnimationFrame( frame );
    }, [] );

    const runSearch = ( text ) => {
        const id = ++requestId.current;

        if ( ! text.trim() ) {
            searcher.current.cancel();
            setState( 'idle' );
            setFailure( null );
            return;
        }

        setState( 'searching' );
        setFailure( null );
        searcher.current.loadOptions( text.trim() ).then( ( answer ) => {
            // A newer search, or one that was replaced before it ran, answers instead.
            if ( id !== requestId.current || ! answer || Array.isArray( answer ) ) {
                return;
            }
            if ( answer.failure ) {
                setFailure( true === answer.failure ? null : answer.failure );
                setState( 'failed' );
                return;
            }
            setResults( answer.rows );
            setState( 'done' );
        } );
    };

    // "Try again" goes away while the search runs again, so the focus goes back to the search
    // field instead of to the page, where Escape would no longer close the window.
    const retry = () => {
        if ( inputRef.current ) {
            inputRef.current.focus();
        }
        if ( search.trim() ) {
            runSearch( search );
        } else {
            loadLatest();
        }
    };

    const isFixed = ( row ) => !! row && fixedRows.some( ( fixed ) => fixed.id === row.id );

    const changeSearch = ( text ) => {
        setSearch( text );
        // A fixed row is no search result, so typing keeps it.
        if ( value && ! isFixed( value ) ) {
            onChange( null );
        }
        runSearch( text );
    };

    const rows = 'idle' === state ? latest : ( 'done' === state ? results : [] );
    const allRows = fixedRows.concat( rows );
    // Nothing was preloaded, like for a user whose own items are older than the newest ones, and
    // the latest items are not in yet: that is not "none found".
    const loadingLatest = 'idle' === state && latestPending && ! rows.length;
    // Nor is an answer that didn't come: with nothing preloaded to show, that is said, with a
    // way to try again. With preloaded items the list only misses their details.
    const latestFailed = 'idle' === state && ! latestPending && false !== latestFailure && ! rows.length;
    const failed = 'failed' === state || latestFailed;
    const shownFailure = latestFailed ? latestFailure : failure;
    const pickedIndex = value ? allRows.findIndex( ( row ) => row.id === value.id ) : -1;
    const pickedRow = -1 < pickedIndex ? allRows[ pickedIndex ] : null;

    // A picked row that is no longer listed, like a latest item the details left out, is not picked.
    useEffect( () => {
        if ( value && ! pickedRow ) {
            onChange( null );
        }
    }, [ value, pickedRow ] );

    // The picked row stays in view while moving with the arrow keys.
    useEffect( () => {
        if ( ! pickedRow || ! listRef.current ) {
            return;
        }
        const option = listRef.current.querySelector( `[data-row-id="${ pickedRow.id }"]` );
        if ( option && option.scrollIntoView ) {
            option.scrollIntoView( { block: 'nearest' } );
        }
    }, [ pickedRow ? pickedRow.id : null ] );

    const onKeyDown = ( event ) => {
        // Keys while an input method composes text, like Enter to accept a candidate, are its own.
        if ( event.nativeEvent.isComposing || 229 === event.keyCode ) {
            return;
        }

        if ( 'Enter' === event.key && props.enterConfirms ) {
            event.preventDefault();
            if ( pickedRow && ! event.repeat ) {
                if ( multi ) {
                    props.onToggle( pickedRow );
                } else {
                    onConfirm( pickedRow );
                }
            }
            return;
        }

        if ( ! allRows.length ) {
            return;
        }

        let index = null;
        if ( 'ArrowDown' === event.key ) {
            index = -1 === pickedIndex ? 0 : Math.min( allRows.length - 1, pickedIndex + 1 );
        } else if ( 'ArrowUp' === event.key ) {
            index = -1 === pickedIndex ? allRows.length - 1 : Math.max( 0, pickedIndex - 1 );
        } else if ( ( 'Home' === event.key || 'End' === event.key ) && event.ctrlKey ) {
            index = 'Home' === event.key ? 0 : allRows.length - 1;
        }

        if ( null !== index ) {
            event.preventDefault();
            onChange( allRows[ index ] );
        }
    };

    const listId = `${ idPrefix }-list`;
    const optionId = ( id ) => `${ idPrefix }-${ id }`;
    const searchId = `${ idPrefix }-search`;

    // Only search results are counted, not the fixed rows.
    let status = '';
    if ( loadingLatest ) {
        status = __wprm( 'Loading…' );
    } else if ( 'searching' === state ) {
        status = __wprm( 'Searching…' );
    } else if ( 'done' === state ) {
        status = rows.length ? labels.found( rows.length ) : labels.none;
    }

    return (
        <div className="wprm-picker">
            <label className="wprm-picker-label" htmlFor={ searchId }>{ props.label }</label>
            <input
                id={ searchId }
                ref={ inputRef }
                type="search"
                className="wprm-picker-search"
                value={ search }
                placeholder={ props.placeholder }
                autoComplete="off"
                role="combobox"
                aria-expanded={ 0 < allRows.length }
                aria-controls={ listId }
                aria-autocomplete="list"
                aria-activedescendant={ pickedRow ? optionId( pickedRow.id ) : undefined }
                onChange={ ( e ) => changeSearch( e.target.value ) }
                onKeyDown={ onKeyDown }
            />
            { /* What the list holds; the status region says it for screen readers, the list's name says "Latest recipes". */ }
            <p className="wprm-picker-caption" aria-hidden="true">
                { 'idle' === state ? labels.latest : ( 'done' === state && rows.length ? status : ' ' ) }
            </p>
            <div className="wprm-picker-results">
                <ul
                    id={ listId }
                    ref={ listRef }
                    role="listbox"
                    className="wprm-picker-list"
                    aria-label={ 'idle' === state ? labels.latest : labels.results }
                    aria-multiselectable={ multi ? true : undefined }
                    hidden={ ! allRows.length }
                >
                    {
                        allRows.map( ( row ) => {
                            const picked = !! pickedRow && row.id === pickedRow.id;
                            // The check: the picked row, or with several every row that is in.
                            const checked = multi ? props.checkedIds.includes( row.id ) : picked;
                            const meta = row.meta || [];
                            let className = 'wprm-picker-option';
                            if ( multi ) {
                                className += `${ picked ? ' wprm-picker-option-active' : '' }${ checked ? ' wprm-picker-option-checked' : '' }`;
                            } else if ( picked ) {
                                className += ' wprm-picker-option-picked';
                            }

                            return (
                                <li
                                    key={ row.id }
                                    id={ optionId( row.id ) }
                                    data-row-id={ row.id }
                                    role="option"
                                    aria-selected={ checked }
                                    className={ className }
                                    // The search field keeps the focus, as in a combobox.
                                    onMouseDown={ ( e ) => e.preventDefault() }
                                    onClick={ () => ( multi ? props.onToggle( row ) : onChange( row ) ) }
                                    onDoubleClick={ multi ? undefined : () => onConfirm( row ) }
                                >
                                    <span className="wprm-picker-name">{ row.name || labels.unnamed( row.id ) }</span>
                                    { 0 < meta.length && <span className="wprm-picker-meta">{ meta.join( ' · ' ) }</span> }
                                    { checked && pickedIcon }
                                </li>
                            );
                        } )
                    }
                </ul>
                {
                    ( 'searching' === state || loadingLatest )
                    &&
                    <div className="wprm-picker-state"><Loader /><span>{ loadingLatest ? __wprm( 'Loading…' ) : __wprm( 'Searching…' ) }</span></div>
                }
                {
                    failed
                    &&
                    <div className="wprm-picker-failed">
                        {
                            shownFailure
                            ? <RequestFailureInline failure={ shownFailure } lead={ labels.failedReason } short onRetry={ retry } />
                            : <p role="alert">{ labels.failed } <button type="button" className="button-link" onClick={ retry }>{ __wprm( 'Try again' ) }</button></p>
                        }
                    </div>
                }
                {
                    ( 'done' === state || 'idle' === state ) && ! rows.length && ! loadingLatest && ! latestFailed
                    &&
                    <p className="wprm-picker-state">{ labels.none }</p>
                }
            </div>
            <span className="screen-reader-text" role="status">{ status }</span>
        </div>
    );
};

export default Picker;
