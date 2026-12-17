import React, { Component, useEffect, useState } from 'react';

import Api from 'Shared/Api';
import ApiWrapper from 'Shared/ApiWrapper';
import RequestFailureInline from 'Shared/RequestFailureInline';
import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import DialogContents from '../general/DialogContents';
import { confirmDialog } from '../general/Dialog';
import Roundup from '../roundup';
import { recipeSource, postSource, listSource } from '../select/sources';

const itemKey = item => {
    if ( 'roundup' !== item.type ) { return null; }
    const { type, id, link } = item.data;
    return 'external' === type ? `url:${( link || '' ).trim()}` : `post:${parseInt( id, 10 )}`;
};

// Keep text blocks and the order of the source list. Never deduplicate by title.
function newItems( existing, incoming ) {
    const keys = new Set( existing.map( itemKey ) );
    return incoming.filter( item => {
        const key = itemKey( item );
        if ( key && keys.has( key ) ) { return false; }
        keys.add( key );
        return true;
    } );
}

function postItem( row, type ) {
    return {
        type: 'roundup',
        data: {
            type, id: row.id, link: '', image: 0, image_url: '', credit: '',
            name: '', button: '', summary: '', template: '',
            nofollow: wprm_admin.settings.recipe_roundup_default_nofollow ? '1' : '',
            newtab: wprm_admin.settings.recipe_roundup_default_newtab ? '1' : '',
        },
    };
}

const image = url => url ? <img src={ url } alt="" /> : <span className="wprm-list-no-photo" aria-hidden="true" />;

// Imported recipes usually only store a post ID. Resolve the name when reviewing,
// and share the summary with the list so it does not fetch it again after Add.
function ReviewDetails( { entry, postCache, onRemove, disabled } ) {
    const { item, label, image: url } = entry;
    const { data } = item;
    const id = 'roundup' === item.type && Number( data.id );
    const [ post, setPost ] = useState( postCache[ id ] );
    useEffect( () => {
        if ( ! id || label || postCache[ id ] ) { return; }
        const controller = new AbortController();
        Api.utilities.getPostSummary( id, { signal: controller.signal, onFailure: () => {} } ).then( result => {
            if ( ! controller.signal.aborted && result?.post ) {
                postCache[ id ] = result.post;
                setPost( result.post );
            }
        } );
        return () => controller.abort();
    }, [ id ] );
    const text = 'text' === item.type ? new DOMParser().parseFromString( data.text || '', 'text/html' ).body.textContent.trim() || __wprm( 'Text' ) : '';
    const name = label || data.name || text || post?.name || data.link || formatText( __wprm( 'ID %id%' ), { id } );
    return <>
        { 'roundup' === item.type && image( url || data.image_url || post?.image_url ) }
        <span className="wprm-list-description">{ name }</span>
        <button type="button" className="button-link" aria-label={ __wprm( 'Remove' ) + ': ' + name } disabled={ disabled } onClick={ onRemove }>{ __wprm( 'Remove' ) }</button>
    </>;
}

function Search( { type, list, selected, replace, onToggle, onImport, importing, positions } ) {
    const lists = 'list' === type;
    const posts = 'post' === type;
    const [ source ] = useState( () => lists ? listSource( { excludeIds: [ list.id ] } ) : posts ? postSource() : recipeSource() );
    const [ search, setSearch ] = useState( '' );
    const [ filters, setFilters ] = useState( {} );
    const [ terms, setTerms ] = useState( null );
    const [ result, setResult ] = useState( null );
    const [ page, setPage ] = useState( { offset: 0 } );
    const [ loading, setLoading ] = useState( true );
    const [ expanded, setExpanded ] = useState( true );

    // Each tab keeps its own query. Ignore late replies, including a previous filter's results.
    useEffect( () => {
        let current = true;
        setLoading( true );
        const timer = setTimeout( async () => {
            const params = { roundup: 1, roundup_offset: page.offset, include_terms: lists || terms ? 0 : 1, ...filters };
            const answer = await source.search( search.trim().replace( /^#(?=\d)/, '' ), params );
            if ( ! current ) { return; }
            if ( ! terms && answer.filters ) { setTerms( answer.filters ); }
            setResult( previous => {
                if ( ! page.offset ) { return answer; }
                if ( answer.failure ) { return { ...previous, failure: answer.failure }; }
                // A numeric search may already have pinned the exact match to the top.
                const ids = new Set( previous.rows.map( row => row.id ) );
                return { ...answer, rows: previous.rows.concat( answer.rows.filter( row => ! ids.has( row.id ) ) ) };
            } );
            setLoading( false );
        }, search && ! page.offset ? 250 : 0 );
        return () => { current = false; clearTimeout( timer ); };
    }, [ search, filters, page ] );

    const resetQuery = ( query, active ) => {
        setSearch( query );
        setFilters( active );
        setPage( { offset: 0 } );
    };
    const taxonomies = posts ? {
        category: [ __wprm( 'Category' ), __wprm( 'All categories' ) ],
    } : {
        wprm_course: [ __wprm( 'Course' ), __wprm( 'All courses' ) ],
        wprm_cuisine: [ __wprm( 'Cuisine' ), __wprm( 'All cuisines' ) ],
        wprm_suitablefordiet: [ __wprm( 'Diet' ), __wprm( 'All diets' ) ],
    };
    const available = [];
    const used = [];
    ( result?.rows || [] ).forEach( row => {
        ( ! lists && positions.has( row.id ) ? used : available ).push( row );
    } );
    const label = lists ? __wprm( 'Find a list' ) : posts ? __wprm( 'Find a post or page' ) : __wprm( 'Find a recipe' );
    const describe = row => (
        <>
            { ! lists && image( row.image_url ) }
            <span className="wprm-list-description">
                <strong>{ row.name || source.labels.unnamed( row.id ) }</strong>
                <span>
                    { [ ...row.meta, ...( row.terms || [] ) ].join( ' · ' ) }
                    { row.text_count > 0 && ( 1 === row.text_count ? ' ' + __wprm( '+ 1 text block' ) : ' ' + formatText( __wprm( '+ %count% text blocks' ), { count: row.text_count } ) ) }
                    { row.missing > 0 && <span className="wprm-list-warning"> · { formatText( __wprm( '%count% missing' ), { count: row.missing } ) }</span> }
                </span>
            </span>
        </>
    );

    return (
        <div className="wprm-list-search">
            <input type="search" aria-label={ label } placeholder={ __wprm( 'Search by name or ID' ) } value={ search } onChange={ e => resetQuery( e.target.value, filters ) } />
            <div className="wprm-list-filters">
                { Object.entries( taxonomies ).map( ( [ key, labels ] ) => terms?.[ key ]?.length > 0 &&
                    <select key={ key } aria-label={ labels[0] } value={ filters[ key ] || '' } onChange={ e => resetQuery( search, { ...filters, [ key ]: e.target.value } ) }>
                        <option value="">{ labels[1] }</option>
                        { terms[ key ].map( term => <option key={ term.id } value={ term.id }>{ term.name }</option> ) }
                    </select>
                ) }
            </div>
            <div className="wprm-list-bar">
                <span role="status">{ loading ? __wprm( 'Loading…' ) : result?.failure ? '' : formatText( __wprm( '%count% available' ), { count: available.length } ) }</span>
                { ( search || Object.values( filters ).some( Boolean ) ) &&
                    <button className="button-link" type="button" onClick={ () => resetQuery( '', {} ) }>{ __wprm( 'Clear filters' ) }</button> }
            </div>
            { ! loading && result?.failure && <RequestFailureInline failure={ result.failure } fallback={ source.labels.failed } lead={ source.labels.failedReason } onRetry={ () => setPage( { ...page } ) } /> }
            { ! loading && result && ! result.failure && ! result.nextOffset && ! available.length && <p>{ used.length ? __wprm( 'All matches are already in your list.' ) : source.labels.none }</p> }
            { available.map( row => {
                if ( lists ) {
                    return (
                        <div className="wprm-list-option" key={ row.id }>
                            { describe( row ) }
                            <button type="button" className="button button-compact" disabled={ loading || !! importing } onClick={ () => onImport( row.id ) }>
                                { row.id === importing ? __wprm( 'Adding items…' ) : __wprm( 'Select items' ) }
                            </button>
                        </div>
                    );
                }
                const index = selected.findIndex( entry => 'roundup' === entry.item.type && Number( entry.item.data.id ) === row.id );
                return (
                    <label className="wprm-list-option" key={ row.id }>
                        <input type={ replace ? 'radio' : 'checkbox' } name={ replace ? 'wprm-replace-item' : undefined } disabled={ loading } checked={ index >= 0 } onChange={ () => onToggle( selected[ index ], { item: postItem( row, type ), label: row.name, image: row.image_url } ) } />
                        { describe( row ) }
                        { index >= 0 && ! replace && <span className="wprm-list-count">{ index + 1 }</span> }
                    </label>
                );
            } ) }
            { !! result?.nextOffset && ! result.failure &&
                <button type="button" className="button-link wprm-list-load-more" disabled={ loading } onClick={ () => setPage( { offset: result.nextOffset } ) }>{ __wprm( 'Load more' ) }</button> }
            { used.length > 0 && <div className="wprm-list-used">
                <button type="button" aria-expanded={ expanded } onClick={ () => setExpanded( ! expanded ) }>
                    { formatText( __wprm( 'Already in list (%count%)' ), { count: used.length } ) }
                    <span aria-hidden="true">{ expanded ? '−' : '+' }</span>
                </button>
                { expanded && used.map( row => <div key={ row.id } className="wprm-list-option">
                    { describe( row ) }
                    { positions.get( row.id ) && <span>{ formatText( __wprm( 'Item %number%' ), { number: positions.get( row.id ) } ) }</span> }
                </div> ) }
            </div> }
        </div>
    );
}

// Selection order belongs to the window, not the current search results or tab.
export default class AddItems extends Component {
    state = {
        tab: 'internal', visited: [ 'internal' ], selected: [], reviewing: false,
        external: null, externalOrder: null, generation: 0, importing: null, notice: '',
    };
    external = React.createRef();
    picker = React.createRef();
    reviewButton = React.createRef();
    order = 0;

    componentWillUnmount() {
        this.request?.abort();
        this.request = null;
    }

    // Keep an external draft independent of the selected recipes. Revisiting a tab or
    // receiving metadata never chooses a replacement. A temporary invalid URL keeps its place.
    selection( state = this.state ) {
        const { selected, external, externalOrder } = state;
        if ( ! external ) { return { entries: selected }; }
        const item = { type: 'roundup', data: external.data };
        const key = itemKey( item );
        const duplicate = external.ready && ( this.props.list.items.some( row => itemKey( row ) === key ) ||
            selected.some( entry => itemKey( entry.item ) === key ) );
        const included = external.ready && ! duplicate && ( ! this.props.replace || ( ! selected.length && ! state.linkDeselected ) );
        if ( ! included ) { return { entries: selected, duplicate, included }; }

        const entries = selected.slice();
        const index = entries.findIndex( entry => entry.order > externalOrder );
        entries.splice( index < 0 ? entries.length : index, 0, { item, external: true } );
        return { entries, duplicate, included };
    }

    hasDraft() {
        const { external } = this.state;
        if ( this.external.current?.hasPendingEdits() ) { return true; }
        if ( ! external ) { return false; }
        const { link, name, summary, image, image_url, credit, button } = external.data;
        // A duplicate URL alone or a checkbox toggle has no new content to discard.
        return !! ( ( link && ! this.selection().duplicate ) || name.trim() || image || image_url ||
            credit.trim() || button.trim() || summary.replace( /<[^>]*>|%0A|&nbsp;/g, '' ).trim() );
    }

    hasUnsavedChanges() {
        return !! this.state.selected.length || this.hasDraft();
    }

    async flushExternal() {
        const editor = this.external.current;
        if ( editor ) {
            // Wait for the embedded editor and its parent to publish pending Slate edits.
            await new Promise( resolve => editor.flushEdits( () => this.setState( {}, resolve ) ) );
        }
    }

    async allowCloseModal() {
        if ( this.state.external?.saving ) { return false; }
        await this.flushExternal();
        return ! this.hasUnsavedChanges() || confirmDialog( { message: __wprm( 'Leave without adding your selection?' ) } );
    }

    backFromReview() {
        if ( ! this.state.reviewing ) { return false; }
        this.setState( { reviewing: false }, () => this.reviewButton.current?.focus() );
        return true;
    }

    toggle( existing, entry ) {
        const choice = entry && { ...entry, order: ++this.order };
        this.setState( ( { selected, external } ) => ( {
            notice: '',
            linkDeselected: this.props.replace && !! external?.ready,
            selected: existing ? selected.filter( row => row !== existing ) : this.props.replace ? [ choice ] : [ ...selected, choice ],
        } ) );
    }

    changeExternal = external => {
        const order = ++this.order;
        this.setState( state => ( {
            external,
            linkDeselected: state.linkDeselected && external.data.link === state.external?.data.link,
            externalOrder: null === state.externalOrder && external.ready ? order : state.externalOrder,
        } ) );
    };

    clearExternal = () => {
        this.setState( state => ( { external: null, externalOrder: null, generation: state.generation + 1 } ) );
    };

    removeSelection( entry, index ) {
        if ( entry.external ) { this.clearExternal(); }
        else { this.toggle( entry ); }
        this.setState( state => ( { reviewing: !! this.selection( state ).entries.length } ), () => {
            const buttons = this.picker.current.querySelectorAll( '.wprm-list-selection button' );
            const next = buttons[ Math.min( index, buttons.length - 1 ) ];
            ( next || this.picker.current.querySelector( '.wprm-list-tabs [aria-pressed=true]' ) )?.focus();
        } );
    }

    importList = async id => {
        if ( this.request || Number( this.props.list.id ) === id ) { return; }
        const controller = new AbortController();
        this.request = controller;
        const order = ++this.order;
        this.setState( { importing: id, notice: '' } );
        // Request fresh missing IDs only for this import. Show a single failure in the picker.
        const url = `${wprm_admin.endpoints.list}/${id}?roundup_import=1&t=${Date.now()}`;
        const response = await ApiWrapper.call( url, 'GET', false, {
            signal: controller.signal,
            onFailure: () => {},
        } ).catch( () => null );
        if ( this.request !== controller ) { return; }
        this.request = null;
        this.setState( state => {
            const existing = this.props.list.items.concat( this.selection( state ).entries.map( e => e.item ) );
            // Text has no post ID. Re-selecting this source must not copy its text twice.
            const rows = response?.list?.items;
            const missing = new Set( response?.list?.missing_item_ids || [] );
            const source = Array.isArray( rows ) ? rows.filter( item => {
                if ( 'text' === item.type ) { return !! item.data.text; }
                if ( 'roundup' !== item.type ) { return false; }
                if ( 'external' === item.data.type ) { return !! item.data.link; }
                const id = Number( item.data.id );
                return id > 0 && ! missing.has( id );
            } ) : [];
            const selectedText = state.selected.filter( e => e.sourceId === id && 'text' === e.item.type );
            const items = newItems( existing, source ).filter( item =>
                'text' !== item.type || ! selectedText.some( e => e.item.uid === item.uid )
            );
            // Keep the source list ahead of anything picked while it loaded.
            const selected = state.selected.slice();
            const insertAt = selected.findIndex( entry => entry.order > order );
            selected.splice( insertAt < 0 ? selected.length : insertAt, 0, ...items.map( item => ( { item, sourceId: id, order } ) ) );
            return {
                importing: null,
                selected,
                notice: ! Array.isArray( rows ) ? __wprm( 'The selected list could not be loaded.' ) : ! items.length ? __wprm( 'No new items to add.' ) : __wprm( 'Items selected. Duplicates and missing items were skipped.' ),
            };
        } );
    };

    add = async () => {
        await this.flushExternal();
        const { entries, included, duplicate } = this.selection();
        if ( this.state.external?.busy || this.request || ! entries.length ) { return; }
        if ( ! this.props.replace && ! included && ! duplicate && this.hasDraft() ) {
            if ( ! await confirmDialog( { message: __wprm( 'Add your selection without the external link?' ) } ) ) { return; }
        }
        this.props.onAdd( entries.map( entry => entry.item ) );
    };

    render() {
        const { list, replace, onClose } = this.props;
        const positions = new Map();
        list.items.forEach( ( item, index ) => {
            const id = Number( item.data.id );
            if ( 'roundup' === item.type && id && ! positions.has( id ) ) { positions.set( id, this.props.positions.get( index ) ); }
        } );
        const { external, tab, reviewing, importing, notice } = this.state;
        const { entries: selected, included, duplicate } = this.selection();
        const count = selected.length;
        const tabs = { internal: __wprm( 'My recipes' ), post: __wprm( 'Posts & pages' ), external: __wprm( 'External site' ) };
        if ( ! replace ) { tabs.list = __wprm( 'Another list' ); }
        const busy = external?.busy || !! importing;
        const addLabel = replace ? __wprm( 'Replace item' ) : ! count ? __wprm( 'Add items' ) : 1 === count ? __wprm( 'Add 1 item' ) : formatText( __wprm( 'Add %count% items' ), { count } );
        const browse = key => this.setState( state => ( {
            tab: key, reviewing: false, notice: '', visited: state.visited.includes( key ) ? state.visited : state.visited.concat( key ),
        } ) );
        return (
            <DialogContents
                titleId={ this.props.titleId }
                title={ replace ? __wprm( 'Replace item' ) : __wprm( 'Add items' ) }
                onClose={ onClose }
                headerActions={ <button type="button" className="button-link" onClick={ onClose }>{ __wprm( 'Back to list' ) }</button> }
                footer={ <>
                    { ! count && <span className="wprm-list-review">{ replace ? __wprm( 'Select a replacement' ) : __wprm( 'Select one or more items' ) }</span> }
                    { count > 0 && <button type="button" ref={ this.reviewButton } aria-expanded={ reviewing } className="button-link wprm-list-review" onClick={ () => {
                        if ( ! this.backFromReview() ) {
                            this.setState( { reviewing: true, notice: '' }, () => this.picker.current.querySelector( '.wprm-list-selection button' )?.focus() );
                        }
                    } }>
                        { reviewing ? __wprm( 'Keep browsing' ) : formatText( __wprm( '%count% selected' ), { count } ) }
                    </button> }
                    { ! replace && ! included && ! duplicate && ( reviewing || 'external' !== tab ) && this.hasDraft() &&
                        <button type="button" className="button-link" onClick={ () => browse( 'external' ) }>{ __wprm( 'Finish link' ) }</button> }
                    <button type="button" className="button button-compact" onClick={ onClose }>{ __wprm( 'Cancel' ) }</button>
                    <button type="button" className="button button-primary button-compact" disabled={ busy || ! count } onClick={ this.add }>{ addLabel }</button>
                </> }
            >
                <div ref={ this.picker } className="wprm-list-picker">
                    <div className="wprm-list-tabs">
                        { Object.entries( tabs ).map( ( [ key, label ] ) =>
                            <button type="button" key={ key } aria-pressed={ ! reviewing && key === tab } onClick={ () => browse( key ) }>{ label }</button>
                        ) }
                    </div>
                    { ! reviewing && 'list' === tab && <p>{ __wprm( 'Select items from another list. Missing items and duplicates are skipped.' ) }</p> }
                    <div role="status">{ notice }</div>
                    { reviewing && <div className="wprm-list-selection">
                        <strong>{ replace ? __wprm( 'Selected replacement' ) : __wprm( 'Items will be added in this order.' ) }</strong>
                        { selected.map( ( entry, index ) => (
                            <div key={ itemKey( entry.item ) || `text-${entry.sourceId}-${entry.item.uid}` } className="wprm-list-option">
                                <span>{ index + 1 }</span>
                                <ReviewDetails entry={ entry } postCache={ this.props.postCache } disabled={ entry.external && busy }
                                    onRemove={ () => this.removeSelection( entry, index ) } />
                            </div>
                        ) ) }
                    </div> }
                    { this.state.visited.map( key => (
                        <div key={ key } hidden={ reviewing || key !== tab }>
                            { 'external' === key ? <>
                                <Roundup key={ this.state.generation } ref={ this.external } titleId={ this.props.titleId }
                                    args={ { fields: { roundup: { type: 'external' } } } }
                                    onExternalChange={ this.changeExternal }
                                />
                                <div className="wprm-list-bar">
                                    <span role="status">{ duplicate ? __wprm( 'Already in list' ) : external?.problem || ( included ? __wprm( 'This link is included in your selection.' ) : '' ) }</span>
                                    { replace && external?.ready && ! duplicate && ! included &&
                                        <button type="button" className="button button-compact" disabled={ busy } onClick={ () => this.setState( { selected: [], linkDeselected: false } ) }>{ __wprm( 'Use this link' ) }</button> }
                                    <button type="button" className="button-link" disabled={ busy } onClick={ this.clearExternal }>{ __wprm( 'Clear link' ) }</button>
                                </div>
                            </> : <Search type={ key } list={ list } selected={ selected } positions={ positions } replace={ replace } onToggle={ ( ...args ) => this.toggle( ...args ) } importing={ importing } onImport={ this.importList } /> }
                        </div>
                    ) ) }
                </div>
            </DialogContents>
        );
    }
}
