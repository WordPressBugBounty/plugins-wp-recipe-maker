import React, { useEffect, useMemo, useRef, useState } from 'react';
import Modal from 'react-modal';

import DataTable from '../DataTable';
import BulkEditDialog from './BulkEditDialog';
import Columns, { contactStateLabel, formatDate } from './Columns';
import ManageIcon from '../table/icons';
import { __wprm } from 'Shared/Translations';
import { emailRequest } from 'Shared/email-collection-api';
import '../../../css/admin/manage/email-collection.scss';

const format = ( text, values ) => Object.entries( values ).reduce( ( result, [ key, value ] ) => result.replace( `%${key}%`, String( value ) ), __wprm( text ) );
const failure = ( error ) => error.message || __wprm( 'This action could not be completed. Please try again.' );
const emptyResult = { rows: [], total: 0, filtered: 0, pages: 0 };
const knownFilters = [ 'email', 'state', 'created_at', 'recipe_id', 'post_id' ];

function Dialog( { title, onClose, children, busy = false } ) {
    return <Modal isOpen appElement={ document.getElementById( 'wpwrap' ) || document.getElementById( 'wprm-admin-manage' ) } onRequestClose={ busy ? undefined : onClose }
        shouldCloseOnOverlayClick={ false } className="wprm-email-admin-dialog" overlayClassName="wprm-email-admin-overlay"
        contentLabel={ title }>
        <header><h2>{ title }</h2><button type="button" className="button" onClick={ onClose } disabled={ busy }>{ __wprm( 'Close' ) }</button></header>
        { children }
    </Modal>;
}

/**
 * One notice above the table, in the look of the Manage page's other notices (Notices.js).
 */
function PageNotice( { type = 'warning', className = '', children, ...attributes } ) {
    return <div className={ `wprm-admin-notice wprm-admin-notice-${ type }${ className ? ` ${ className }` : '' }` } { ...attributes }>
        <ManageIcon type="warning" className="wprm-admin-notice-icon"/>
        <div className="wprm-admin-notice-content"><div className="wprm-admin-notice-text">{ children }</div></div>
    </div>;
}

const same = ( a, b ) => JSON.stringify( a ) === JSON.stringify( b );
const pick = ( source, ids ) => ids.reduce( ( result, id ) => ( { ...result, [ id ]: source[ id ] } ), {} );
const optionLabel = ( field, value ) => 'toggle' === field.type ? ( value ? __wprm( 'On' ) : __wprm( 'Off' ) ) : ( field.options && field.options[ value ] ) || String( value );

/**
 * Addresses that asked not to get recipe emails (the link in every recipe email). Only a count:
 * the addresses are not kept, so single blocks cannot be shown. Clearing needs a confirmation that
 * says what it does. Shown when there are blocks, "Email me this recipe" is on, or the list was lost.
 *
 * Lost: the list or its key is gone (a partial restore, a recreated table), so earlier requests
 * cannot be read and recipe emails are paused. Starting a new list is the administrator's call.
 *
 * Keyboard: opening a confirmation moves focus to its Cancel; Cancel returns it to the button
 * that opened it; after the action, focus goes to the heading, which is always there.
 */
export function RecipeEmailBlocks( { meta, status, onChanged } ) {
    const [ confirming, setConfirming ] = useState( null ); // null, 'clear' or 'start'
    const [ busy, setBusy ] = useState( false );
    const [ error, setError ] = useState( '' );
    const [ message, setMessage ] = useState( '' );
    const [ focusTarget, setFocusTarget ] = useState( null ); // null, 'cancel', 'opener' or 'heading'
    const headingRef = useRef( null );
    const cancelRef = useRef( null );
    const openerRef = useRef( null );
    const blocks = status && status.blocks;

    useEffect( () => {
        if ( ! focusTarget ) return;
        const target = { cancel: cancelRef, opener: openerRef, heading: headingRef }[ focusTarget ];
        if ( target && target.current ) {
            target.current.focus();
            setFocusTarget( null );
        } else if ( 'heading' !== focusTarget ) {
            // The button is gone (the status changed meanwhile): the heading is always there.
            setFocusTarget( 'heading' );
        }
    } );

    // Stays while a result message shows, so focus has somewhere to go after the action.
    if ( ! blocks || ! ( blocks.lost || blocks.count > 0 || blocks.recipe_email || message ) ) {
        return null;
    }

    const open = ( kind ) => { setConfirming( kind ); setMessage( '' ); setError( '' ); setFocusTarget( 'cancel' ); };
    const cancel = () => { setConfirming( null ); setFocusTarget( 'opener' ); };

    const run = async ( endpoint, body, done ) => {
        if ( busy ) return;
        setBusy( true ); setError( '' ); setMessage( '' );
        try {
            await emailRequest( endpoint, body );
            setConfirming( null );
            setMessage( done );
            setFocusTarget( 'heading' );
            onChanged();
        } catch ( caught ) {
            setError( failure( caught ) );
        } finally {
            setBusy( false );
        }
    };

    const clear = () => run( meta.endpoints.clear_blocks, { confirm: 'clear-blocks' }, __wprm( 'All blocks were cleared.' ) );
    const startOver = () => run( meta.endpoints.start_over_blocks, { confirm: 'start-over' }, __wprm( 'A new list was started. Recipe emails can be sent again.' ) );

    let body;
    if ( blocks.lost ) {
        body = <>
            <p className="wprm-email-blocks-lost">{ __wprm( 'Earlier requests not to get recipe emails can no longer be read on this website, so recipe emails are paused. This happens when the list or its key is lost, for example after restoring only part of the database.' ) }</p>
            <p>{ __wprm( 'Restoring a database backup that holds both the list and its key brings them back. Otherwise, start a new list: addresses that asked before can then get recipe emails again.' ) }</p>
            { 'start' === confirming
                ? <div className="wprm-email-blocks-confirm">
                    <p>{ __wprm( 'Starting a new list means addresses that asked not to get recipe emails can get them again when someone asks for one. Only do this when you cannot restore a backup.' ) }</p>
                    <div className="wprm-email-blocks-actions">
                        <button type="button" className="button" ref={ cancelRef } disabled={ busy } onClick={ cancel }>{ __wprm( 'Cancel' ) }</button>
                        <button type="button" className="button button-primary" disabled={ busy } onClick={ startOver }>{ busy ? __wprm( 'Starting…' ) : __wprm( 'Start a new list' ) }</button>
                    </div>
                </div>
                : <div className="wprm-email-blocks-actions">
                    <button type="button" className="button" ref={ openerRef } onClick={ () => open( 'start' ) }>{ __wprm( 'Start a new list' ) }</button>
                </div> }
        </>;
    } else {
        let countText = __wprm( 'The number of blocked addresses could not be read.' );
        if ( 'number' === typeof blocks.count ) {
            countText = 1 === blocks.count
                ? __wprm( '1 address asked not to get recipe emails from this website.' )
                : format( '%count% addresses asked not to get recipe emails from this website.', { count: blocks.count } );
        }
        body = <>
            <p className="wprm-email-blocks-count">{ countText }</p>
            { 'clear' === confirming
                ? <div className="wprm-email-blocks-confirm">
                    <p>{ __wprm( 'Clearing all blocks means these addresses can get recipe emails again when someone asks for one. Single blocks cannot be shown or cleared one by one, because the addresses are not kept.' ) }</p>
                    <div className="wprm-email-blocks-actions">
                        <button type="button" className="button" ref={ cancelRef } disabled={ busy } onClick={ cancel }>{ __wprm( 'Cancel' ) }</button>
                        <button type="button" className="button button-primary" disabled={ busy } onClick={ clear }>{ busy ? __wprm( 'Clearing…' ) : __wprm( 'Clear all blocks' ) }</button>
                    </div>
                </div>
                : blocks.count > 0 && <div className="wprm-email-blocks-actions">
                    <button type="button" className="button" ref={ openerRef } onClick={ () => open( 'clear' ) }>{ __wprm( 'Clear all blocks' ) }</button>
                </div> }
        </>;
    }

    return <section className="wprm-email-blocks" aria-labelledby="wprm-email-blocks-title">
        <h3 id="wprm-email-blocks-title" ref={ headingRef } tabIndex={ -1 }>{ __wprm( 'Stopped recipe emails' ) }</h3>
        { body }
        { error && <p role="alert">{ error }</p> }
        <p role="status">{ message }</p>
    </section>;
}

/**
 * Retention and uninstall settings for the collected records. Saves only the fields changed here,
 * and only if nobody saved them elsewhere since they were loaded, unless the user reviewed those
 * other values and chose to replace them. `status` (from the status endpoint, may still be loading)
 * shows the retention in effect and the last automatic cleanup.
 */
export function DataSettingsDialog( { meta, status, onClose, onSaved } ) {
    const fields = meta.data_fields || [];
    const [ saved, setSaved ] = useState( null );
    const [ values, setValues ] = useState( null );
    const [ conflict, setConflict ] = useState( null );
    const [ busy, setBusy ] = useState( false );
    const [ error, setError ] = useState( '' );
    const [ message, setMessage ] = useState( '' );

    useEffect( () => {
        emailRequest( meta.endpoints.data_settings ).then( ( result ) => {
            setSaved( result.settings ); setValues( result.settings );
        } ).catch( ( caught ) => setError( failure( caught ) ) );
    }, [] );

    const changed = saved && values ? fields.map( ( field ) => field.id ).filter( ( id ) => ! same( values[ id ], saved[ id ] ) ) : [];
    const change = ( id, value ) => { setValues( ( previous ) => ( { ...previous, [ id ]: value } ) ); setMessage( '' ); };

    const save = async ( overwrite = false ) => {
        if ( busy || ! changed.length ) return;
        setBusy( true ); setError( '' ); setMessage( '' );
        try {
            const body = { changes: pick( values, changed ), base: pick( saved, changed ) };
            if ( overwrite && conflict ) {
                // Exactly the values shown in the conflict: if they changed yet again, nothing is saved.
                body.reviewed = pick( conflict.settings, conflict.ids.filter( ( id ) => changed.includes( id ) ) );
            }
            const result = await emailRequest( meta.endpoints.data_settings, body );
            setSaved( result.settings ); setValues( result.settings ); setConflict( null );
            setMessage( __wprm( 'Settings saved.' ) );
            onSaved();
        } catch ( caught ) {
            if ( 'wprm_email_collection_settings_conflict' === caught.code && caught.data && Array.isArray( caught.data.conflicts ) ) {
                setConflict( { ids: caught.data.conflicts, settings: caught.data.settings || {} } );
            } else {
                setError( failure( caught ) );
            }
        } finally {
            setBusy( false );
        }
    };

    const useStored = () => {
        // Take the values saved elsewhere, keep this page's other edits.
        const stored = { ...saved, ...conflict.settings };
        const started = saved;
        setSaved( stored );
        setValues( ( previous ) => fields.reduce( ( next, field ) => {
            const edited = ! conflict.ids.includes( field.id ) && ! same( previous[ field.id ], started[ field.id ] );
            return { ...next, [ field.id ]: edited ? previous[ field.id ] : stored[ field.id ] };
        }, {} ) );
        setConflict( null );
    };

    return <Dialog title={ __wprm( 'Retention and uninstall' ) } busy={ busy } onClose={ onClose }>
        <p>{ __wprm( 'Applies to records already collected, also when the signup prompt is disabled or Premium is not active. Downloading records does not change their retention.' ) }</p>
        { status && <p className="wprm-email-retention">
            { status.retention_days ? format( 'Requests are kept for %days% days after the latest request.', { days: status.retention_days } ) : __wprm( 'Requests are kept until you delete them.' ) }
            { status.cleanup && <>{ ' ' }{ __wprm( 'Last automatic cleanup' ) }: { status.cleanup.last_run_at ? formatDate( status.cleanup.last_run_at ) : __wprm( 'Not yet run' ) }.</> }
        </p> }
        { ! values && ! error && <p role="status">{ __wprm( 'Loading…' ) }</p> }
        { values && <fieldset className="wprm-email-data-settings" disabled={ busy }>
            { fields.map( ( field ) => {
                const id = `wprm-email-data-${ field.id }`;
                return <div className="wprm-email-data-setting" key={ field.id }>
                    { 'toggle' === field.type
                        ? <label htmlFor={ id }><input id={ id } type="checkbox" checked={ !! values[ field.id ] } aria-describedby={ `${ id }-description` } onChange={ ( event ) => change( field.id, event.target.checked ) }/>{ field.name }</label>
                        : <><label htmlFor={ id }>{ field.name }</label><select id={ id } value={ String( values[ field.id ] ) } aria-describedby={ `${ id }-description` } onChange={ ( event ) => change( field.id, event.target.value ) }>
                            { Object.keys( field.options || {} ).map( ( key ) => <option value={ key } key={ key }>{ field.options[ key ] }</option> ) }
                        </select></> }
                    { field.description && <p className="description" id={ `${ id }-description` }>{ field.description }</p> }
                </div>;
            } ) }
        </fieldset> }
        { conflict && <div role="alert">
            <p>{ __wprm( 'These settings were changed elsewhere since you opened this dialog, so nothing was saved:' ) }</p>
            <ul>{ conflict.ids.map( ( id ) => {
                const field = fields.find( ( entry ) => entry.id === id ) || { id, name: id };
                return <li key={ id }>{ field.name }: { optionLabel( field, conflict.settings[ id ] ) }</li>;
            } ) }</ul>
        </div> }
        { error && <p role="alert">{ error }</p> }
        { message && <p role="status">{ message }</p> }
        <footer>
            { conflict
                ? <>
                    <button type="button" className="button" disabled={ busy } onClick={ useStored }>{ __wprm( 'Use the saved values' ) }</button>
                    <button type="button" className="button button-primary" disabled={ busy || ! changed.length } onClick={ () => save( true ) }>{ __wprm( 'Save my version anyway' ) }</button>
                </>
                : <button type="button" className="button button-primary" disabled={ busy || ! changed.length } onClick={ () => save() }>{ busy ? __wprm( 'Saving…' ) : __wprm( 'Save settings' ) }</button> }
        </footer>
        { /* A separate part with its own action: clearing never waits for the settings above to be saved. */ }
        <RecipeEmailBlocks meta={ meta } status={ status } onChanged={ onSaved }/>
    </Dialog>;
}

/**
 * Only the filters the private list endpoint understands, plus a fixed filter from the URL
 * (like #/email-contacts/recipe_id=12).
 */
export const listFilters = ( filtered, filter ) => {
    const result = ( filtered || [] ).filter( ( entry ) => entry && knownFilters.includes( entry.id ) && 'string' === typeof entry.value );

    if ( Array.isArray( filter ) && 2 === filter.length && [ 'recipe_id', 'post_id' ].includes( filter[0] ) && /^[1-9][0-9]{0,18}$/.test( filter[1] ) && ! result.some( ( entry ) => entry.id === filter[0] ) ) {
        result.push( { id: filter[0], value: filter[1] } );
    }

    return result;
};

/**
 * Collected Emails in the standard Manage table. Every request goes through the private
 * email request helper, never the shared API wrapper, so addresses stay out of its diagnostic
 * logs and support reports.
 */
export default function EmailContactsPage( props ) {
    const meta = wprm_admin_manage.email_collection;
    const [ status, setStatus ] = useState( null );
    const [ error, setError ] = useState( '' );
    const [ busy, setBusy ] = useState( false );
    const [ detail, setDetail ] = useState( null );
    const [ operation, setOperation ] = useState( null );
    const [ exporting, setExporting ] = useState( false );
    const [ exportOptions, setExportOptions ] = useState( { kind: 'contacts', format: 'spreadsheet', scope: 'eligible' } );
    const [ exportPreview, setExportPreview ] = useState( null );
    const [ exportSelection, setExportSelection ] = useState( { filtered: [], ids: [] } );
    const [ dataSettings, setDataSettings ] = useState( () => {
        try { return 'data' === new URLSearchParams( window.location.search ).get( 'wprm_email_settings' ); } catch ( caught ) { return false; }
    } );
    const downloadFrame = useRef( null );
    const listController = useRef( null );
    const table = useRef( null );
    const handlers = useRef( {} );

    const loadStatus = () => emailRequest( meta.endpoints.status ).then( setStatus ).catch( ( caught ) => setError( failure( caught ) ) );
    useEffect( () => { loadStatus(); }, [] );
    // A notice that arrives or goes moves the table: it fills the screen from where it starts now.
    useEffect( () => {
        if ( table.current ) table.current.updateHeight();
    }, [ status, error ] );
    useEffect( () => () => {
        if ( downloadFrame.current ) downloadFrame.current.remove();
        if ( listController.current ) listController.current.abort();
    }, [] );

    const refresh = () => {
        if ( table.current ) {
            // Also ends a "Select all that match" selection.
            table.current.clearSelection();
            table.current.refreshData();
        }
        loadStatus();
    };
    const perform = async ( callback ) => {
        if ( busy ) return;
        setBusy( true ); setError( '' );
        try { await callback(); } catch ( caught ) { setError( failure( caught ) ); }
        finally { setBusy( false ); }
    };
    // The selection as the bar shows it: the ticked rows, or every row "Select all that match" got.
    const selectedIds = () => ( table.current && table.current.getSelectionIds() ) || [];
    // Bulk actions and the export of the selection take this many contacts at most.
    const maxIds = meta.max_ids || 500;
    const currentFilters = () => table.current ? listFilters( table.current.getMeaningfulFilters(), table.current.props.filter ) : [];

    const previewOperation = () => perform( async () => {
        const { ids, action } = operation;
        const preview = await emailRequest( meta.endpoints.bulk, { ids, action, preview: true } );
        setOperation( { ...operation, preview } );
    } );
    const openExport = () => {
        // The selection and filters at the moment of opening, so the preview matches what was chosen.
        const ids = selectedIds();
        setExportSelection( { filtered: currentFilters(), ids } );
        const canExportSelection = 0 < ids.length && ids.length <= maxIds;
        setExportOptions( ( previous ) => ( { ...previous, scope: 'selected' === previous.scope && ! canExportSelection ? 'eligible' : previous.scope } ) );
        setExportPreview( null ); setExporting( true );
    };
    const download = () => {
        if ( ! exportPreview ) return;
        if ( downloadFrame.current ) downloadFrame.current.remove();
        const frame = document.createElement( 'iframe' );
        frame.name = 'wprm-email-download'; frame.hidden = true; frame.title = __wprm( 'CSV download' );
        frame.onload = () => {
            try {
                const text = frame.contentDocument.body.textContent;
                if ( text && text.trim() ) setError( __wprm( 'The download could not be completed. Refresh the preview and try again.' ) );
            } catch ( caught ) { /* Download responses may not have a document. */ }
        };
        document.body.appendChild( frame ); downloadFrame.current = frame;
        const form = document.createElement( 'form' );
        form.method = 'POST'; form.action = exportPreview.download.url; form.target = frame.name;
        Object.entries( exportPreview.download.fields ).forEach( ( [ name, value ] ) => {
            const input = document.createElement( 'input' ); input.type = 'hidden'; input.name = name; input.value = String( value ); form.appendChild( input );
        } );
        document.body.appendChild( form ); form.submit(); form.remove();
    };
    const changeExport = ( key, value ) => { setExportOptions( ( previous ) => ( { ...previous, [ key ]: value } ) ); setExportPreview( null ); };

    // Columns and header buttons are created once by the table; they read the latest handlers here.
    handlers.current = {
        openDetail: ( id ) => perform( async () => setDetail( await emailRequest( meta.endpoints.contact + id ) ) ),
        openExport,
        openDataSettings: () => setDataSettings( true ),
        status,
        busy,
    };

    const options = useMemo( () => ( {
        id: 'email-contacts',
        route: 'email-contacts',
        // Same parent and title as the entry in App.js, which builds the menu.
        parent: __wprm( 'Features' ),
        title: __wprm( 'Collected Emails' ),
        label: {
            singular: __wprm( 'Collected Email' ),
            plural: __wprm( 'Collected Emails' ),
        },
        bulkEdit: { open: ( ids, title ) => {
            setError( '' );
            setOperation( { ids, title, action: '', preview: null } );
        } },
        stringIds: true,
        // Views can hold a signup address: never saved for users who can't open this table.
        shareViews: false,
        maxSelection: maxIds,
        csvExport: false,
        createButton: false,
        defaultSort: [ { id: 'created_at', desc: true } ],
        // Address verification is always "Not verified" (the details say so too), so it is only offered under Change Columns.
        selectedColumns: [ 'bulk_edit', 'email', 'state', 'created_at', 'last_requested_at', 'recipe_id' ],
        // One view per status, each with its count on the tab.
        views: [
            { id: 'all', name: __wprm( 'All collected emails' ) },
            { id: 'eligible', name: __wprm( 'Eligible' ), filters: [ { id: 'state', value: 'eligible' } ] },
            { id: 'excluded', name: __wprm( 'Excluded' ), filters: [ { id: 'state', value: 'suppressed' } ] },
            { id: 'expired', name: __wprm( 'Expired' ), filters: [ { id: 'state', value: 'expired' } ] },
        ],
        // The counts of the status request, for the views that list everything or one status.
        // None while a link's fixed filter (#/email-contacts/recipe_id=12) narrows the list.
        viewCounts: ( views, datatable ) => {
            const counts = handlers.current.status && handlers.current.status.counts;
            if ( ! counts || ( Array.isArray( datatable.props.filter ) && 2 === datatable.props.filter.length ) ) {
                return {};
            }
            const perState = { eligible: counts.eligible, suppressed: counts.suppressed, expired: counts.expired };
            return views.reduce( ( result, view ) => {
                const filters = view.filters || [];
                if ( view.search ) {
                    return result;
                }
                if ( ! filters.length ) {
                    return { ...result, [ view.id ]: counts.total };
                }
                if ( 1 === filters.length && 'state' === filters[0].id && perState.hasOwnProperty( filters[0].value ) ) {
                    return { ...result, [ view.id ]: perState[ filters[0].value ] };
                }
                return result;
            }, {} );
        },
        // Only shows without a search or filter: nothing was collected, or everything was removed.
        noDataText: __wprm( 'No signup requests have been collected on this website yet.' ),
        columns: { getColumns: ( datatable ) => Columns.getColumns( datatable, handlers ) },
        fetchData: ( args ) => {
            if ( ! meta.storage_ready ) {
                return Promise.resolve( emptyResult );
            }
            if ( listController.current ) listController.current.abort();
            const controller = new AbortController();
            listController.current = controller;
            const sorted = ( args.sorted || [] ).filter( ( sort ) => sort && 'string' === typeof sort.id ).slice( 0, 1 );

            return emailRequest( meta.endpoints.list, {
                page: args.page,
                pageSize: args.pageSize,
                sorted: sorted.length ? sorted : [ { id: 'created_at', desc: true } ],
                filtered: listFilters( args.filtered, args.filter ),
                // Which rows are new since this user's last visit (WPRM_Manage_Seen).
                ...( args.mark_seen ? { mark_seen: 1 } : {} ),
                ...( undefined !== args.new_after ? { new_after: args.new_after, new_since: args.new_since } : {} ),
            }, controller.signal ).then( ( result ) => {
                setError( '' );
                return result;
            } ).catch( ( caught ) => {
                if ( ! controller.signal.aborted ) setError( failure( caught ) );
                return false;
            } );
        },
        headerLinks: () => (
            <nav className="wprm-admin-manage-header-links" aria-label={ __wprm( 'Email collection settings' ) }>
                <a href={ meta.editor_url }>{ __wprm( 'Edit signup form' ) }</a>
                <a href={ meta.settings_url }>{ __wprm( 'Email Collection Settings' ) }</a>
                <button type="button" className="button-link" onClick={ () => handlers.current.openDataSettings() }>{ __wprm( 'Retention and uninstall' ) }</button>
            </nav>
        ),
        headerButtons: () => (
            <button type="button" className="wprm-manage-button wprm-manage-button-primary" disabled={ ! meta.storage_ready || handlers.current.busy } onClick={ () => handlers.current.openExport() }>{ __wprm( 'Download CSV' ) }</button>
        ),
    } ), [] );

    const evidenceLabels = {
        purpose: __wprm( 'Purpose' ), placement: __wprm( 'Where the form appeared' ), locale: __wprm( 'Language' ),
        heading: __wprm( 'Heading' ), description: __wprm( 'Description' ), email_label: __wprm( 'Email field label' ),
        email_placeholder: __wprm( 'Email placeholder' ), submit_label: __wprm( 'Signup button' ), skip_label: __wprm( 'Continue without signing up button' ),
        privacy_label: __wprm( 'Privacy link label' ), privacy_notice: __wprm( 'Short notice' ), privacy_url: __wprm( 'Privacy policy URL' ),
        withdrawal_contact: __wprm( 'Contact for signups' ), contact_label: __wprm( 'Contact link label' ),
        checkbox_label: __wprm( 'Newsletter checkbox' ), confirmation: __wprm( 'Confirmation' ),
    };
    // Places in words, like "Before downloading a recipe PDF"; an unknown place shows its stored ID.
    const placeLabels = ( meta.places || [] ).reduce( ( labels, place ) => ( { ...labels, [ place.id ]: place.label } ), {} );
    const evidenceValue = ( key, value ) => 'purpose' === key && 'newsletter' === value ? __wprm( 'Newsletter signup' ) : 'placement' === key && placeLabels.hasOwnProperty( value ) ? placeLabels[ value ] : value;
    const reasons = status && status.capture ? status.capture.reasons : [];

    // Counts sit on the tabs of the views and the settings links next to Filter (see options);
    // a notice only shows when something needs attention.
    return <div className="wprm-email-admin" aria-busy={ busy }>
        <p className="description wprm-email-admin-description">{ __wprm( 'Signup requests stored on this website. Addresses are not verified and no emails are sent automatically.' ) }</p>
        { /* Always rendered, so the warning is announced when the status arrives after the page. */ }
        <div role="status">
            { status && ( ! status.capture.available || ( status.blocks && status.blocks.lost ) ) && <div className="wprm-admin-manage-notices">
                { ! status.capture.available && <PageNotice>
                    { __wprm( 'The signup prompt is currently inactive.' ) }{ ' ' }
                    <a href={ meta.settings_url }>{ reasons.includes( 'disabled' ) ? __wprm( 'Enable it in the settings' ) : __wprm( 'See what is needed in the settings' ) }</a>
                </PageNotice> }
                { status.blocks && status.blocks.lost && <PageNotice className="wprm-email-blocks-paused">
                    { __wprm( 'Recipe emails are paused: earlier requests not to get recipe emails can no longer be read on this website.' ) }{ ' ' }
                    <button type="button" className="button-link" onClick={ () => setDataSettings( true ) }>{ __wprm( 'See what you can do' ) }</button>
                </PageNotice> }
            </div> }
        </div>
        { error && <div className="wprm-admin-manage-notices"><PageNotice type="error" role="alert">{ error }</PageNotice></div> }
        <DataTable
            ref={ table }
            type="email-contacts"
            filter={ props.filter }
            onRemoveFilter={ props.onRemoveFilter }
            options={ options }
        />
        { detail && <Dialog title={ __wprm( 'Signup request details' ) } onClose={ () => setDetail( null ) }>
            <h3>{ detail.email }</h3><p>{ contactStateLabel( detail ) } · { __wprm( 'Not verified' ) }</p>
            <p>{ __wprm( 'First collected' ) }: { formatDate( detail.created_at ) }<br/>{ __wprm( 'Latest request' ) }: { formatDate( detail.last_requested_at ) }<br/>{ __wprm( 'Expires' ) }: { formatDate( detail.expires_at ) }</p>
            { ( detail.events || [] ).map( ( event ) => <article className="wprm-email-evidence" key={ event.public_id || event.id || event.created_at }>
                <h3>{ formatDate( event.created_at ) }</h3><dl>{ Object.entries( event.form.content || {} ).filter( ( [ , value ] ) => 'string' === typeof value ).map( ( [ key, value ] ) => <React.Fragment key={ key }><dt>{ evidenceLabels[ key ] || key.replace( /_/g, ' ' ) }</dt><dd>{ evidenceValue( key, value ) || '—' }</dd></React.Fragment> ) }</dl>
            </article> ) }
        </Dialog> }
        { operation && <BulkEditDialog
            operation={ operation }
            busy={ busy }
            error={ error }
            onClose={ () => setOperation( null ) }
            onSelect={ ( { value } ) => setOperation( { ...operation, action: value } ) }
            onPreview={ previewOperation }
            onConfirm={ () => perform( async () => {
                await emailRequest( meta.endpoints.bulk, { ids: operation.ids, action: operation.action, confirm: true } );
                setOperation( null ); setDetail( null ); refresh();
            } ) }
        /> }
        { dataSettings && <DataSettingsDialog meta={ meta } status={ status } onClose={ () => setDataSettings( false ) } onSaved={ loadStatus }/> }
        { exporting && <Dialog title={ __wprm( 'Download collected emails' ) } busy={ busy } onClose={ () => setExporting( false ) }>
            <p>{ __wprm( 'Use your email provider’s appropriate confirmation and import process. Downloading a list does not confirm ownership or override an earlier unsubscribe.' ) }{ ' ' }
                { __wprm( 'Expired requests are already excluded from eligible exports, even while cleanup is pending.' ) }</p>
            <label>{ __wprm( 'Include' ) }<select disabled={ busy } value={ exportOptions.scope } onChange={ ( event ) => changeExport( 'scope', event.target.value ) }><option value="eligible">{ __wprm( 'All eligible signup requests' ) }</option><option value="filtered">{ __wprm( 'Current filters' ) }</option><option value="selected" disabled={ ! exportSelection.ids.length || exportSelection.ids.length > maxIds }>{ __wprm( 'Selected records' ) }</option><option value="all">{ __wprm( 'All records, including excluded and expired' ) }</option></select></label>
            <label>{ __wprm( 'Contents' ) }<select disabled={ busy } value={ exportOptions.kind } onChange={ ( event ) => changeExport( 'kind', event.target.value ) }><option value="contacts">{ __wprm( 'Addresses with consent summary' ) }</option><option value="evidence">{ __wprm( 'Complete consent evidence' ) }</option></select></label>
            <label>{ __wprm( 'Format' ) }<select disabled={ busy } value={ exportOptions.format } onChange={ ( event ) => changeExport( 'format', event.target.value ) }><option value="spreadsheet">{ __wprm( 'Spreadsheet-safe CSV' ) }</option><option value="import">{ __wprm( 'Email provider import CSV (original values)' ) }</option></select></label>
            <p>{ 'import' === exportOptions.format ? __wprm( 'For direct import into your provider only. Do not open this file in a spreadsheet: original values can be interpreted as formulas.' ) : __wprm( 'Formula-like values get a protective apostrophe. Choose the provider-import format when exact email addresses are required.' ) }</p>
            { 'eligible' !== exportOptions.scope && <p>{ __wprm( 'This selection can include expired or excluded records. Check each record’s status before any import.' ) }</p> }
            { error && <p role="alert">{ error }</p> }
            { exportPreview && <p role="status">{ format( 'Rows ready: %count%. New signups will not be added to this download; records removed or excluded since preview may be omitted.', { count: exportPreview.rows } ) }</p> }
            <footer><button type="button" className="button" disabled={ busy } onClick={ () => perform( async () => setExportPreview( await emailRequest( meta.endpoints.export, { ...exportOptions, filtered: exportSelection.filtered, ids: exportSelection.ids } ) ) ) }>{ __wprm( 'Preview download' ) }</button>
                <button type="button" className="button button-primary" disabled={ busy || ! exportPreview || ! exportPreview.rows } onClick={ download }>{ __wprm( 'Download CSV' ) }</button></footer>
        </Dialog> }
    </div>;
}
