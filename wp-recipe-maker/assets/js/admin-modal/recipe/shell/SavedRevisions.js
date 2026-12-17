import React, { useEffect, useMemo, useRef, useState } from 'react';
import '../../../../css/admin/modal/recipe/saved-revisions.scss';
import ApiWrapper from 'Shared/ApiWrapper';
import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import { useModalConfig } from '../../config';
import EditorDialog from './EditorDialog';
import { getHistoryOptions } from './HistoryMenu';
import { flagOf } from '../editing/time-text';
import { fullText } from '../editing/history-steps';
import { compareRevision, prepareRevision, rowText, servingsText, termText, videoText } from '../editing/revisions';

function Highlight( { value, other } ) {
    if ( ! value ) { return <em>{ __wprm( 'Not included' ) }</em>; }
    if ( ! other || value === other ) { return value; }

    // Leave the common beginning and end unmarked. Never inject recipe HTML.
    const words = value.split( /(\s+)/ );
    const compare = other.split( /(\s+)/ );
    const length = Math.min( words.length, compare.length );
    let start = 0;
    let end = 0;
    while ( start < length && words[ start ] === compare[ start ] ) { start++; }
    while ( end < length - start && words[ words.length - 1 - end ] === compare[ compare.length - 1 - end ] ) { end++; }
    const middle = words.slice( start, words.length - end ).join( '' );
    return <>
        { words.slice( 0, start ).join( '' ) }
        { middle && <mark>{ middle }</mark> }
        { words.slice( words.length - end ).join( '' ) }
    </>;
}

function Photo( { url, alt = '' } ) {
    return !! url && <img src={ url } alt={ alt } loading="lazy" referrerPolicy="no-referrer" />;
}

function Differences( { changes } ) {
    if ( ! changes.length ) {
        return <p className="wprm-saved-revisions-empty" role="status">{ __wprm( 'This revision matches your editor.' ) }</p>;
    }
    const headings = [ __wprm( 'In your editor' ), __wprm( 'Selected revision' ) ];
    return <div>
        <div className="wprm-saved-revisions-columns wprm-saved-revisions-heading" aria-hidden="true">
            { headings.map( title => <span key={ title }>{ title }</span> ) }
        </div>
        { changes.map( ( { label, before, after, imageBefore, imageAfter }, i ) => (
            <div key={ i } className="wprm-saved-revisions-change">
                <div className="wprm-saved-revisions-field">{ label }</div>
                { before === after && ( imageBefore || '' ) === ( imageAfter || '' ) ?
                    <div>{ before } <em>{ __wprm( 'Formatting or other details changed.' ) }</em></div> :
                    <div className="wprm-saved-revisions-columns">
                        <span className="wprm-saved-revisions-arrow" aria-hidden="true">→</span>
                        { [ [ before, after, imageBefore ], [ after, before, imageAfter ] ].map( ( [ value, other, url ], side ) => (
                            <span key={ side }>
                                <span className="screen-reader-text">{ headings[ side ] } </span>
                                <Photo url={ url } alt={ label } />
                                { ( value || ! url ) && <Highlight value={ value } other={ other } /> }
                            </span>
                        ) ) }
                    </div>
                }
            </div>
        ) ) }
    </div>;
}

// A heading or tip interrupts the list without consuming a step number.
function RecipeRows( { rows, ordered } ) {
    const List = ordered ? 'ol' : 'ul';
    const blocks = [];
    let items = [];
    let start = 1;
    const flush = () => {
        if ( items.length ) {
            blocks.push( <List key={ 'list-' + start } start={ ordered ? start : undefined }>{ items }</List> );
            start += items.length;
            items = [];
        }
    };
    for ( const row of rows ) {
        if ( 'group' === row.type || 'tip' === row.type ) {
            flush();
            blocks.push( 'group' === row.type ?
                <h5 key={ row.uid }>{ rowText( row ) }</h5> :
                <p key={ row.uid }><strong>{ row.tip_label || __wprm( 'Tip' ) }</strong> { rowText( row ) }</p>
            );
        } else {
            items.push( <li key={ row.uid }><Photo url={ row.image_url } />{ rowText( row ) }</li> );
        }
    }
    flush();
    return blocks;
}

function FullRecipe( { recipe, options } ) {
    const { labels, nutrients, customFields } = options;
    const howto = 'howto' === recipe.type;
    const times = [
        [ labels.prepTime, recipe.prep_time, recipe.prep_time_zero ],
        [ howto ? labels.activeTime : labels.cookTime, recipe.cook_time, recipe.cook_time_zero ],
        ...( recipe.custom_times || [] ).map( time => [ time.label || labels.customTime, time.time, time.zero ] ),
        [ labels.totalTime, recipe.total_time ],
    ];
    const categories = Object.values( recipe.tags || {} ).flat().map( termText ).filter( Boolean );
    return <article className="wprm-saved-revisions-full">
        <Photo url={ recipe.image_url } />
        <h3>{ fullText( recipe.name ) }</h3>
        <div className="wprm-saved-revisions-meta">{ [
            servingsText( recipe ),
            ...times.filter( ( [ , minutes, zero ] ) => Number( minutes ) || flagOf( zero ) ).map( ( [ name, minutes ] ) => [ name, minutes || 0, labels.minutes ].join( ' ' ) ),
        ].filter( Boolean ).join( ' · ' ) }</div>
        { recipe.summary && <p>{ fullText( recipe.summary ) }</p> }
        { videoText( recipe ) && <p><strong>{ labels.video }</strong> { videoText( recipe ) }</p> }
        { !! categories.length && <p>{ categories.join( ', ' ) }</p> }
        { [
            [ labels.equipment, recipe.equipment ],
            [ howto ? labels.materials : labels.ingredients, recipe.ingredients_flat ],
            [ labels.instructions, recipe.instructions_flat ],
        ].map( ( [ title, rows ] ) => {
            if ( ! rows || ! rows.length ) { return null; }
            return <React.Fragment key={ title }>
                <h4>{ title }</h4>
                <RecipeRows rows={ rows } ordered={ rows === recipe.instructions_flat } />
            </React.Fragment>;
        } ) }
        { recipe.notes && <><h4>{ labels.notes }</h4><p>{ fullText( recipe.notes ) }</p></> }
        { [ [ labels.nutrition, recipe.nutrition, nutrients ], [ labels.customFields, recipe.custom_fields, customFields ] ].map( ( [ title, values, names ] ) => {
            const lines = Object.keys( values || {} ).filter( key => fullText( values[ key ] ) || values[ key ]?.id );
            return lines.length ? <React.Fragment key={ title }>
                <h4>{ title }</h4>
                { lines.map( key => <div key={ key }>{ names[ key ] || key } { values[ key ]?.id ?
                    ( values[ key ].url ? <Photo url={ values[ key ].url } alt={ names[ key ] || key } /> : labels.unavailableImage ) :
                    fullText( values[ key ] ) }</div> ) }
            </React.Fragment> : null;
        } ) }
    </article>;
}

function timeline( data, options ) {
    const revisions = data.rows.map( row => ( { ...row, fields: prepareRevision( row.fields ) } ) );
    return revisions.map( ( row, index ) => {
        const previous = revisions[ index + 1 ];
        const baseline = previous ? previous.fields : data.previous && prepareRevision( data.previous );
        if ( ! baseline ) { return row; }
        const { summary } = compareRevision( baseline, row.fields, options );
        return { ...row, summary: summary || __wprm( 'No recipe changes' ) };
    } );
}

export default function SavedRevisions( { recipe, saved, checkRows, initialId, dirty, busy, blocked, canUndo, onClose, onLoad } ) {
    const { modal, endpoints, manageUrl } = useModalConfig();
    const [ request, setRequest ] = useState( { page: 1, revision: initialId } );
    const [ result, setResult ] = useState( null );
    const [ selection, setSelection ] = useState( 0 );
    const [ full, setFull ] = useState( false );
    const [ confirm, setConfirm ] = useState( false );
    const [ problem, setProblem ] = useState( '' );
    const pane = useRef();
    const activeRow = useRef();
    const cancelButton = useRef();
    const loadButton = useRef();
    const backButton = useRef();
    const options = useMemo( () => {
        const values = getHistoryOptions( modal );
        values.labels.step = __wprm( 'Step' );
        values.labels.nutritionServings = __wprm( 'Nutrition Servings' );
        values.labels.unavailableImage = __wprm( 'Image unavailable' );
        values.nutrients.serving_size = __wprm( 'Serving Size' );
        values.nutrients.serving_unit = __wprm( 'Serving unit' );
        values.checks = Object.fromEntries( ( checkRows || [] ).map( row => [ row.id, row.label ] ) );
        return values;
    }, [ modal, checkRows ] );

    // A background lookup may change the editor while the request is in flight.
    // Read the latest values when selecting a row, without restarting the request.
    const current = useRef();
    current.current = { recipe, options };
    useEffect( () => {
        const controller = new AbortController();
        setResult( null );
        const query = new URLSearchParams( { id: recipe.id, revision: request.revision || 0 } );
        if ( request.older ) { query.set( 'older', request.older ); }
        if ( request.newer ) { query.set( 'newer', request.newer ); }
        const url = endpoints.modal + '/recipe-revisions?' + query;
        ApiWrapper.call( url, 'GET', false, { silent: true, signal: controller.signal } ).then( data => {
            if ( controller.signal.aborted ) { return; }
            if ( ! data || ! Array.isArray( data.rows ) ) {
                setResult( false );
                return;
            }
            const { recipe: editor, options: settings } = current.current;
            const rows = timeline( data, settings );
            // A Manage jump or a save in another tab can leave more history
            // above what we thought was page one. Resume numbering at the newest save.
            const page = ! data.has_newer ? 1 : request.page > 1 ? request.page : null;
            setResult( { ...data, rows, page } );
            let index = 0;
            if ( request.revision ) {
                index = rows.findIndex( row => row.id === request.revision );
            } else if ( ! data.has_newer && rows.length > 1 && ! compareRevision( editor, rows[ 0 ].fields, settings ).changes.length ) {
                // A WordPress revision normally holds the state *after* a save.
                index = 1;
            }
            setSelection( index );
        } );
        return () => controller.abort();
    }, [ recipe.id, request, endpoints.modal ] );

    const rows = result ? result.rows : [];
    const selected = rows[ selection ];
    const comparison = useMemo( () => selected && compareRevision( recipe, selected.fields, options, saved ), [ recipe, selected, options, saved ] );
    const count = comparison ? comparison.changes.length : 0;
    const choose = index => {
        setSelection( index );
        setConfirm( false );
        setProblem( '' );
    };
    const goTo = direction => {
        // Retry and the pager disappear while loading. Keep keyboard focus in the dialog.
        if ( cancelButton.current ) { cancelButton.current.focus(); }
        choose( 0 );
        if ( ! direction ) { setRequest( { ...request } ); return; }
        const newer = 'newer' === direction;
        const edge = newer ? rows[ 0 ] : rows[ rows.length - 1 ];
        setRequest( { [ direction ]: edge.id, page: result.page && result.page + ( newer ? -1 : 1 ) } );
    };
    useEffect( () => {
        if ( pane.current ) { pane.current.scrollTop = 0; }
    }, [ selection, full, confirm ] );

    useEffect( () => {
        if ( activeRow.current ) { activeRow.current.scrollIntoView( { block: 'nearest' } ); }
    }, [ selected ] );

    const issue = blocked || problem;
    const apply = () => {
        if ( issue || busy || ! count ) { return; }
        if ( dirty && ! confirm ) {
            setConfirm( true );
            return;
        }
        const error = onLoad( { fields: comparison.fields, date: selected.date } );
        if ( error ) {
            setConfirm( false );
            setProblem( error );
        }
    };

    // The confirmation has its own controls away from the original click target.
    // A second click or Enter must never accept it by accident.
    const wasConfirming = useRef( false );
    useEffect( () => {
        if ( confirm && backButton.current ) {
            backButton.current.focus();
        } else if ( wasConfirming.current || problem ) {
            const target = issue || ! count ? cancelButton : loadButton;
            if ( target.current ) { target.current.focus(); }
        }
        wasConfirming.current = confirm;
    }, [ confirm, problem, issue ] );

    const close = () => confirm ? setConfirm( false ) : onClose();
    // A separate editor reads the snapshot again. Only the two IDs cross tabs.
    const copyUrl = selected && modal.can_create_recipes && manageUrl ? new URL( manageUrl, window.location.href ) : null;
    if ( copyUrl ) {
        copyUrl.searchParams.set( 'action', 'new_from_revision' );
        copyUrl.searchParams.set( 'recipe_id', recipe.id );
        copyUrl.searchParams.set( 'revision_id', selected.id );
    }
    const footer = ! confirm && <>
        <div className="wprm-saved-revisions-help">
            { issue ? <span role="alert">{ issue }</span> : !! count && __wprm( 'Review in the editor before saving.' ) }
        </div>
        <button type="button" className="button button-compact" ref={ cancelButton } onClick={ close }>{ __wprm( 'Cancel' ) }</button>
        { copyUrl && <a className="button button-compact" href={ copyUrl.href } target="_blank" rel="noopener noreferrer">
            { __wprm( 'Open as new recipe' ) }
            <span className="screen-reader-text"> { __wprm( '(opens in a new tab)' ) }</span>
        </a> }
        <button type="button" className="button button-primary button-compact" ref={ loadButton } disabled={ busy || ! count || !! issue } onClick={ apply }>
            { __wprm( 'Load into editor' ) }
        </button>
    </>;

    return <EditorDialog id="saved-revisions" className="wprm-saved-revisions" title={ <>
        <span>{ __wprm( 'Saved revisions' ) }</span>
        <span className="wprm-saved-revisions-name">{ fullText( recipe.name ) }</span>
    </> } onClose={ close } footer={ footer }>
        { ! result ? <div className="wprm-saved-revisions-empty" role="status">
            { null === result ? __wprm( 'Loading revisions…' ) : <>
                <p>{ __wprm( 'Could not load revisions.' ) }</p>
                <button type="button" className="button" onClick={ () => goTo() }>{ __wprm( 'Try again' ) }</button>
            </> }
        </div> :
        ! rows.length ? <div className="wprm-saved-revisions-empty" role="status">
            { selection < 0 ? __wprm( 'This revision is no longer available.' ) :
                result.enabled ? __wprm( 'No saved revisions to show.' ) : __wprm( 'WordPress revisions are disabled for this recipe.' ) }
        </div> : <div className="wprm-saved-revisions-grid">
            <div className="wprm-saved-revisions-sidebar">
                <div className="wprm-saved-revisions-caption">{ __wprm( 'Revision history' ) }</div>
                <div className="wprm-saved-revisions-list" role="group" aria-label={ __wprm( 'Saved revisions' ) }>
                    { rows.map( ( row, i ) => (
                        <button type="button" className="wprm-saved-revisions-item" ref={ selection === i ? activeRow : null } key={ row.id } aria-pressed={ i === selection } onClick={ () => choose( i ) }>
                            <strong>{ row.date }</strong>
                            <span className="wprm-saved-revisions-author">{ row.author }{ ! i && ! result.has_newer && <span className="wprm-saved-revisions-latest">{ __wprm( 'Latest' ) }</span> }</span>
                            <span className="wprm-saved-revisions-summary" title={ row.summary }>{ row.summary }</span>
                        </button>
                    ) ) }
                </div>
                <select className="wprm-saved-revisions-select" aria-label={ __wprm( 'Choose a revision' ) } value={ selection } onChange={ e => choose( Number( e.target.value ) ) }>
                    { selection < 0 && <option value="-1" disabled>{ __wprm( 'Choose a revision' ) }</option> }
                    { rows.map( ( row, i ) => <option key={ row.id } value={ i }>{ [ ! i && ! result.has_newer && __wprm( 'Latest' ), row.date, row.author, i !== selection && row.summary ].filter( Boolean ).join( ' · ' ) }</option> ) }
                </select>
                { selected && selected.summary && <div className="wprm-saved-revisions-mobile-summary">{ selected.summary }</div> }
                { ( result.has_newer || result.previous ) && <div className="wprm-saved-revisions-pager">
                    <button type="button" className="button-link" disabled={ ! result.has_newer } onClick={ () => goTo( 'newer' ) }>{ __wprm( 'Newer' ) }</button>
                    { result.page > 0 && <span>{ __wprm( 'Page' ) } { result.page }</span> }
                    <button type="button" className="button-link" disabled={ ! result.previous } onClick={ () => goTo( 'older' ) }>{ __wprm( 'Older' ) }</button>
                </div> }
            </div>
            <div className="wprm-saved-revisions-right">
                { ! selected ? <div className="wprm-saved-revisions-empty" role="status">
                    { __wprm( 'This revision is no longer available.' ) }
                </div> : confirm ? <div className="wprm-saved-revisions-confirm" role="alert">
                    <h3>{ __wprm( 'Replace your unsaved edits?' ) }</h3>
                    <p>{ formatText( __wprm( 'This loads the revision from %date% into the editor.' ), { date: selected.date } ) }</p>
                    <p>{ canUndo ? __wprm( 'Undo brings back your edits.' ) : __wprm( 'Your unsaved edits will be replaced.' ) }</p>
                    <p>{ issue || __wprm( 'Your saved recipe won’t change yet.' ) }</p>
                    <div className="wprm-saved-revisions-actions">
                        <button type="button" ref={ backButton } className="button" onClick={ close }>{ __wprm( 'Go back' ) }</button>
                        <button type="button" className="button button-primary" disabled={ busy || ! count || !! issue } onClick={ apply }>{ __wprm( 'Replace my edits' ) }</button>
                    </div>
                </div> : <>
                    <div className="wprm-saved-revisions-views">
                        <button type="button" aria-pressed={ ! full } onClick={ () => setFull( false ) }>{ __wprm( 'Changes only' ) } <span>{ count }</span></button>
                        <button type="button" aria-pressed={ full } onClick={ () => setFull( true ) }>{ __wprm( 'Full recipe' ) }</button>
                    </div>
                    <div className="wprm-saved-revisions-scroll" ref={ pane } tabIndex={ 0 } role="region" aria-label={ full ? __wprm( 'Full recipe' ) : __wprm( 'Changes only' ) }>
                        { full ? <FullRecipe recipe={ selected.fields } options={ options } /> : <Differences changes={ comparison.changes } /> }
                    </div>
                </> }
            </div>
        </div> }
    </EditorDialog>;
}
