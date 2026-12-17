import React, { useEffect, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';

import { buildExport, editionIncludes, parseSettingsFile, resetPlan } from '../model/tools';
import { TOOLS_TABS } from '../model/routes';
import { chapterRows } from '../model/chapters';
import { formatValue, sameValue } from '../model/values';
import { usePage } from './context';
import { ADDONS, DEFAULTS, EXPORT_EXCLUDED, SECRETS, SITE, URLS } from './data';
import { ConfirmDialog } from './Dialog';
import ImportDialog from './ImportDialog';
import { restorable, sourceText } from './history';
import { formatTime } from './time';
import { filterHistory, historyChoices } from '../model/history-filter';
import IconAction from './IconAction';

const tabName = ( tab ) => ( {
    export: __wprm( 'Export and import' ),
    reset: __wprm( 'Reset' ),
    history: __wprm( 'History' ),
}[ tab ] );

/**
 * Settings Tools (pick 7B): export, import with a look at what changes, reset and History,
 * inside Settings.
 */
const SettingsTools = () => {
    const { route, navigate } = usePage();
    const tab = TOOLS_TABS.includes( route.tab ) ? route.tab : 'export';
    const tabs = useRef( null );

    const onKeyDown = ( e ) => {
        const index = TOOLS_TABS.indexOf( tab );
        let next = null;
        if ( 'ArrowRight' === e.key ) {
            next = TOOLS_TABS[ ( index + 1 ) % TOOLS_TABS.length ];
        } else if ( 'ArrowLeft' === e.key ) {
            next = TOOLS_TABS[ ( index - 1 + TOOLS_TABS.length ) % TOOLS_TABS.length ];
        }
        if ( next ) {
            e.preventDefault();
            navigate( { view: 'chapter', chapter: 'settings-tools', tab: next } );
            window.requestAnimationFrame( () => {
                const button = tabs.current && tabs.current.querySelector( `#wprm-sp-tab-${ next }` );
                if ( button ) {
                    button.focus();
                }
            } );
        }
    };

    return (
        <div className="wprm-sp-tools">
            <div className="wprm-sp-tabs" role="tablist" aria-label={ __wprm( 'Settings Tools' ) } ref={ tabs } onKeyDown={ onKeyDown }>
                {
                    TOOLS_TABS.map( ( name ) => (
                        <button
                            key={ name }
                            type="button"
                            role="tab"
                            id={ `wprm-sp-tab-${ name }` }
                            aria-selected={ name === tab }
                            aria-controls={ `wprm-sp-tabpanel-${ name }` }
                            tabIndex={ name === tab ? 0 : -1 }
                            className="wprm-sp-tab"
                            onClick={ () => navigate( { view: 'chapter', chapter: 'settings-tools', tab: name } ) }
                        >{ tabName( name ) }</button>
                    ) )
                }
            </div>
            <div role="tabpanel" id={ `wprm-sp-tabpanel-${ tab }` } aria-labelledby={ `wprm-sp-tab-${ tab }` } className="wprm-sp-tabpanel">
                { 'export' === tab && <ExportImport /> }
                { 'reset' === tab && <Reset /> }
                { 'history' === tab && <History /> }
            </div>
        </div>
    );
};

const download = ( data, name ) => {
    const blob = new Blob( [ JSON.stringify( data, null, 2 ) ], { type: 'application/json' } );
    const url = URL.createObjectURL( blob );
    const link = document.createElement( 'a' );
    link.href = url;
    link.download = name;
    document.body.appendChild( link );
    link.click();
    document.body.removeChild( link );
    window.setTimeout( () => URL.revokeObjectURL( url ), 1000 );
};

const ExportImport = () => {
    const { built, saved, differCount } = usePage();
    const [ scope, setScope ] = useState( 'all' );
    const [ chosen, setChosen ] = useState( [] );
    const [ file, setFile ] = useState( null );
    const [ fileError, setFileError ] = useState( '' );
    const [ dragging, setDragging ] = useState( false );
    const input = useRef( null );
    const chapters = [ ...built.headings.flatMap( ( heading ) => heading.chapters ), ...built.addOns ].filter( ( chapter ) => 'settings-tools' !== chapter.slug && chapter.settingCount );

    const doExport = () => {
        const data = buildExport( saved, {
            scope,
            chapters: chapters.filter( ( chapter ) => chosen.includes( chapter.slug ) ),
            defaults: DEFAULTS,
            secrets: SECRETS,
            excluded: EXPORT_EXCLUDED,
            version: SITE.version,
            site: SITE.url,
        } );
        const host = ( SITE.url || '' ).replace( /^https?:\/\//, '' ).replace( /[^a-z0-9]+/gi, '-' ).replace( /^-|-$/g, '' ) || 'site';
        download( data, `wprm-settings-${ host }-${ new Date().toISOString().slice( 0, 10 ) }.json` );
    };

    const readFile = ( picked ) => {
        setFileError( '' );
        if ( ! picked ) {
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            const parsed = parseSettingsFile( String( reader.result || '' ) );
            if ( parsed.error ) {
                setFileError( 'json' === parsed.error ? __wprm( 'This file could not be read. Choose a .json file exported from WP Recipe Maker.' ) : __wprm( 'This is not a WP Recipe Maker settings file.' ) );
                return;
            }
            setFile( { name: picked.name, settings: parsed.settings } );
        };
        reader.onerror = () => setFileError( __wprm( 'This file could not be read.' ) );
        reader.readAsText( picked );
    };

    return (
        <div className="wprm-sp-tools-grid">
            <section className="wprm-sp-card wprm-sp-tool" aria-labelledby="wprm-sp-export-title">
                <h3 id="wprm-sp-export-title">{ __wprm( 'Export' ) }</h3>
                <p className="wprm-sp-muted">{ __wprm( 'Keys, passwords and the license are left out.' ) }</p>
                <fieldset className="wprm-sp-choices">
                    <legend className="screen-reader-text">{ __wprm( 'What to export' ) }</legend>
                    <label className="wprm-sp-choice"><input type="radio" name="wprm-sp-export-scope" checked={ 'all' === scope } onChange={ () => setScope( 'all' ) } /> { __wprm( 'All settings' ) }</label>
                    <label className="wprm-sp-choice"><input type="radio" name="wprm-sp-export-scope" checked={ 'changed' === scope } onChange={ () => setScope( 'changed' ) } /> { __wprm( 'Only the %count% that differ from the defaults' ).replace( '%count%', differCount ) }</label>
                    <label className="wprm-sp-choice"><input type="radio" name="wprm-sp-export-scope" checked={ 'chapters' === scope } onChange={ () => setScope( 'chapters' ) } /> { __wprm( 'Only some chapters…' ) }</label>
                </fieldset>
                {
                    'chapters' === scope
                    && <fieldset className="wprm-sp-chapter-picks">
                        <legend className="screen-reader-text">{ __wprm( 'Chapters to export' ) }</legend>
                        {
                            chapters.map( ( chapter ) => (
                                <label key={ chapter.slug } className="wprm-sp-choice">
                                    <input type="checkbox" checked={ chosen.includes( chapter.slug ) } onChange={ ( e ) => setChosen( e.target.checked ? [ ...chosen, chapter.slug ] : chosen.filter( ( slug ) => slug !== chapter.slug ) ) } />
                                    { chapter.name }
                                </label>
                            ) )
                        }
                    </fieldset>
                }
                <button type="button" className="button button-compact" disabled={ 'chapters' === scope && ! chosen.length } onClick={ doExport }>{ __wprm( 'Export' ) }</button>
            </section>
            <section className="wprm-sp-card wprm-sp-tool" aria-labelledby="wprm-sp-import-title">
                <h3 id="wprm-sp-import-title">{ __wprm( 'Import' ) }</h3>
                <p className="wprm-sp-muted">{ __wprm( 'You see what would change before anything is applied.' ) }</p>
                <div
                    className={ `wprm-sp-drop${ dragging ? ' is-dragging' : '' }` }
                    onDragOver={ ( e ) => {
                        e.preventDefault();
                        setDragging( true );
                    } }
                    onDragLeave={ () => setDragging( false ) }
                    onDrop={ ( e ) => {
                        e.preventDefault();
                        setDragging( false );
                        readFile( e.dataTransfer.files && e.dataTransfer.files[0] );
                    } }
                >
                    <span>{ __wprm( 'Drop a settings file here, or' ) } </span>
                    <button type="button" className="button-link" onClick={ () => input.current.click() }>{ __wprm( 'choose a file' ) }</button>
                    <input ref={ input } type="file" accept=".json,application/json" className="screen-reader-text" tabIndex={ -1 } aria-hidden="true" onChange={ ( e ) => {
                        readFile( e.target.files && e.target.files[0] );
                        e.target.value = '';
                    } } />
                </div>
                { fileError && <p className="wprm-sp-row-error" role="alert">{ fileError }</p> }
            </section>
            { file && <ImportDialog file={ file } onClose={ () => setFile( null ) } /> }
        </div>
    );
};

/**
 * Settings grouped by chapter, as a short list that opens to show every name.
 *
 * @param {Object} props
 * @param {Array}  props.groups [ { chapter, items: [ { row, from, to } ] } ].
 */
const ChangeList = ( { groups } ) => {
    const [ open, setOpen ] = useState( {} );
    return (
        <ul className="wprm-sp-change-groups">
            {
                groups.map( ( group ) => {
                    const expanded = !! open[ group.chapter.slug ];
                    const listId = `wprm-sp-change-group-${ group.chapter.slug }`;
                    return (
                        <li key={ group.chapter.slug }>
                            <button type="button" className="button-link wprm-sp-change-group-toggle" aria-expanded={ expanded } aria-controls={ listId } onClick={ () => setOpen( { ...open, [ group.chapter.slug ]: ! expanded } ) }>
                                { group.chapter.name } <span className="wprm-sp-count">{ group.items.length }</span>
                            </button>
                            {
                                expanded
                                && <ul id={ listId } className="wprm-sp-history-changes">
                                    {
                                        group.items.map( ( item ) => (
                                            <li key={ item.row.id }>
                                                <span>{ item.row.name || item.row.id }:</span>
                                                { ' ' }<del className="wprm-sp-old">{ formatValue( item.row, item.from, { max: 40 } ) }</del>
                                                { ' → ' }<ins className="wprm-sp-new">{ formatValue( item.row, item.to, { max: 40 } ) }</ins>
                                                {
                                                    undefined !== item.edit
                                                    && <span className="wprm-sp-muted"> { __wprm( '(your unsaved change to %value% is dropped)' ).replace( '%value%', formatValue( item.row, item.edit, { max: 30 } ) ) }</span>
                                                }
                                            </li>
                                        ) )
                                    }
                                </ul>
                            }
                        </li>
                    );
                } )
            }
        </ul>
    );
};

const Reset = () => {
    const { built, saved, edits, settings } = usePage();
    const [ confirm, setConfirm ] = useState( false );
    const chapters = [ ...built.headings.flatMap( ( heading ) => heading.chapters ), ...built.addOns ];
    const settingRows = ( chapter ) => chapterRows( chapter ).filter( ( row ) => 'setting' === row.kind && row.id && ! row.fromCatalog && ! SECRETS.has( row.id ) && 'kitchen_connection' !== row.id );
    // Settings of a higher edition keep their value: a reset never changes them.
    // That includes values kept from before on a lower edition, in the chapters "With an upgrade".
    const defaultOf = ( row ) => ( Object.prototype.hasOwnProperty.call( DEFAULTS, row.id ) ? DEFAULTS[ row.id ] : row.default );
    const leftAlone = [ ...chapters, ...built.upgrade ].flatMap( chapterRows )
        .filter( ( row, index, list ) => 'setting' === row.kind && row.id && ! SECRETS.has( row.id ) && list.findIndex( ( other ) => other.id === row.id ) === index )
        .filter( ( row ) => ! editionIncludes( row, ADDONS, { gates: built.gates, values: saved } ) && Object.prototype.hasOwnProperty.call( saved, row.id ) && undefined !== defaultOf( row ) && ! sameValue( saved[ row.id ], defaultOf( row ) ) );
    // From what the page would save: the saved values and the unsaved edits together.
    const resettable = chapters.flatMap( ( chapter ) => settingRows( chapter ).filter( ( row ) => editionIncludes( row, ADDONS, { gates: built.gates, values: saved } ) ) );
    const plan = resetPlan( resettable, saved, edits, DEFAULTS );
    // Each setting under the first chapter that has it.
    const planned = ( list ) => {
        const listed = new Set();
        return chapters.map( ( chapter ) => {
            const ids = new Set( settingRows( chapter ).map( ( row ) => row.id ) );
            const items = list.filter( ( item ) => ids.has( item.row.id ) && ! listed.has( item.row.id ) );
            items.forEach( ( item ) => listed.add( item.row.id ) );
            return { chapter, items };
        } ).filter( ( group ) => group.items.length );
    };
    const groups = planned( plan.items );
    const droppedGroups = planned( plan.dropped.map( ( item ) => ( { row: item.row, from: item.edit, to: item.to } ) ) );
    const count = plan.count;

    return (
        <section className="wprm-sp-card wprm-sp-tool" aria-labelledby="wprm-sp-reset-title" id="wprm-sp-reset">
            <h3 id="wprm-sp-reset-title">{ __wprm( 'Reset all settings to their defaults' ) }</h3>
            <p>{ __wprm( 'Every setting goes back to how WP Recipe Maker ships it, as unsaved changes: you review them and save, or discard them. Keys, the license and connections stay as they are.' ) }</p>
            <p className="wprm-sp-muted">
                {
                    0 === count
                    ? __wprm( 'Every setting is at its default already.' )
                    : ( 0 < plan.items.length && ( 1 === plan.items.length ? __wprm( '1 saved setting would change:' ) : __wprm( '%count% saved settings would change:' ).replace( '%count%', plan.items.length ) ) )
                }
            </p>
            { 0 < groups.length && <ChangeList groups={ groups } /> }
            {
                0 < plan.dropped.length
                && <>
                    <p className="wprm-sp-muted">{ 1 === plan.dropped.length ? __wprm( '1 unsaved change would be dropped, as that setting is at its default already:' ) : __wprm( '%count% unsaved changes would be dropped, as those settings are at their default already:' ).replace( '%count%', plan.dropped.length ) }</p>
                    <ChangeList groups={ droppedGroups } />
                </>
            }
            {
                0 < leftAlone.length
                && <p className="wprm-sp-muted">{ 1 === leftAlone.length ? __wprm( '1 setting of a higher edition is left as it is.' ) : __wprm( '%count% settings of a higher edition are left as they are.' ).replace( '%count%', leftAlone.length ) }</p>
            }
            <button type="button" className="button button-compact" disabled={ ! count || settings.state.saving } onClick={ () => setConfirm( true ) }>{ __wprm( 'Reset all settings…' ) }</button>
            { URLS.tools && <p className="wprm-sp-muted">{ __wprm( 'The Tools page still has a reset that saves right away, for when this page does not load.' ) }</p> }
            {
                confirm
                && <ConfirmDialog
                    title={ __wprm( 'Reset all settings?' ) }
                    text={ [
                        0 < plan.items.length ? __wprm( '%count% settings change to their default as unsaved changes. Nothing is saved until you save.' ).replace( '%count%', plan.items.length ) : __wprm( 'Every setting is at its default as saved. Nothing is saved until you save.' ),
                        0 < plan.dropped.length ? ( 1 === plan.dropped.length ? __wprm( '1 unsaved change is dropped.' ) : __wprm( '%count% unsaved changes are dropped.' ).replace( '%count%', plan.dropped.length ) ) : '',
                    ].filter( Boolean ).join( ' ' ) }
                    confirm={ __wprm( 'Reset as unsaved changes' ) }
                    onConfirm={ () => settings.edit( plan.changes, { source: 'reset', label: __wprm( 'Reset all settings to the defaults' ) } ) }
                    onClose={ () => setConfirm( false ) }
                />
            }
        </section>
    );
};

/**
 * The chapters of the settings in a History entry, in a sentence.
 *
 * @param {Object} entry   History entry.
 * @param {Object} details id => row.
 * @param {Object} built   Built chapters.
 * @return {string}
 */
const entryChapters = ( entry, details, built ) => {
    const names = [];
    ( entry.changes || [] ).forEach( ( change ) => {
        const row = details[ change.id ];
        const chapter = row && built.chapters[ row.chapter ];
        if ( chapter && ! names.includes( chapter.name ) ) {
            names.push( chapter.name );
        }
    } );
    if ( 2 < names.length ) {
        return __wprm( '%count% chapters' ).replace( '%count%', names.length );
    }
    return names.join( ', ' );
};

const History = () => {
    const { settings, details, values, built, included } = usePage();
    const [ entries, setEntries ] = useState( null );
    const [ open, setOpen ] = useState( {} );
    // The filter: words of a setting, a chapter and a person, all three together.
    const [ filter, setFilter ] = useState( { text: '', chapter: '', person: '' } );
    // Opened saves that show all their changes, not only the ones that match the filter.
    const [ showAll, setShowAll ] = useState( {} );
    const filterInput = useRef( null );
    const version = settings.state.historyVersion;

    // Loaded when the tab opens and again after every completed write.
    useEffect( () => {
        settings.refreshHistory().then( ( result ) => setEntries( result || false ) );
    }, [ version ] );

    if ( null === entries ) {
        return <p>{ __wprm( 'Loading…' ) }</p>;
    }
    if ( false === entries ) {
        return <p className="wprm-sp-row-error">{ __wprm( 'History could not be loaded.' ) }</p>;
    }

    // What a change and a save are called, for the filter: the names as shown on the page. A save
    // belongs to the person who made it, or without one to where it came from (WP-CLI, …).
    const describe = {
        change: ( change ) => {
            const row = details[ change.id ];
            return row ? [ row.name, row.sectionName, change.id ].filter( Boolean ).join( ' ' ) : change.id;
        },
        chapter: ( change ) => ( details[ change.id ] && details[ change.id ].chapter ) || '',
        person: ( entry ) => ( entry.user_name ? `user:${ entry.user || entry.user_name }` : `source:${ sourceText( entry ) }` ),
        personName: ( entry ) => entry.user_name || sourceText( entry ),
    };
    const order = [];
    built.headings.forEach( ( heading ) => heading.chapters.forEach( ( chapter ) => order.push( chapter ) ) );
    Object.values( built.chapters ).forEach( ( chapter ) => ! order.includes( chapter ) && order.push( chapter ) );
    const choices = historyChoices( entries, describe, order );
    const filtered = filterHistory( entries, filter, describe );
    const shown = filtered ? filtered.map( ( item ) => item.entry ) : entries;
    const matchesOf = {};
    ( filtered || [] ).forEach( ( item ) => {
        matchesOf[ item.entry.id ] = item.matches;
    } );

    const changeFilter = ( part ) => {
        setFilter( { ...filter, ...part } );
        setShowAll( {} );
    };

    const clearFilter = () => {
        setFilter( { text: '', chapter: '', person: '' } );
        setShowAll( {} );
        if ( filterInput.current ) {
            filterInput.current.focus();
        }
    };

    const changeLine = ( entry, change ) => {
        const row = details[ change.id ] || { id: change.id, name: change.id };
        const name = row.name || change.id;
        const canRestoreOne = 1 < entry.changes.length && Object.prototype.hasOwnProperty.call( restorable( entry, values, included, change.id ), change.id );
        let what;
        if ( change.secret ) {
            what = <span className="wprm-sp-new">{ change.set ? __wprm( 'Replaced' ) : __wprm( 'Removed' ) }</span>;
        } else if ( change.unclassified ) {
            what = <span className="wprm-sp-muted">{ __wprm( 'Changed' ) }</span>;
        } else if ( false === change.restorable ) {
            what = <span className="wprm-sp-muted">{ __wprm( 'Changed (too long to keep)' ) }</span>;
        } else {
            what = <><del className="wprm-sp-old">{ formatValue( row, change.before, { max: 40 } ) }</del>{ ' → ' }<ins className="wprm-sp-new">{ formatValue( row, change.after, { max: 40 } ) }</ins></>;
        }
        // The name opens the setting (#chapter/setting_id), when the page has it.
        const place = details[ change.id ] && details[ change.id ].chapter;
        return (
            <li key={ change.id }>
                <span className="wprm-sp-history-change">
                    { place ? <a href={ `#${ place }/${ change.id }` }>{ name }</a> : <span>{ name }</span> }: { what }
                    { ! included( change.id ) && details[ change.id ] && <span className="wprm-sp-muted"> { __wprm( '(not active on this edition)' ) }</span> }
                </span>
                {
                    canRestoreOne
                    && <span className="wprm-sp-history-put-back">
                        <IconAction
                            icon="undo"
                            hint={ __wprm( 'Put back this one' ) }
                            label={ __wprm( 'Put back %name% as it was before this save' ).replace( '%name%', name ) }
                            onClick={ () => settings.restore( entry, included, change.id ) }
                        />
                    </span>
                }
            </li>
        );
    };

    return (
        <section aria-labelledby="wprm-sp-history-title">
            <h3 id="wprm-sp-history-title" className="screen-reader-text">{ __wprm( 'History' ) }</h3>
            <p className="wprm-sp-muted">{ __wprm( 'The last 50 saves of the settings, from this page and everywhere else. Keys are never shown.' ) }</p>
            <p className="wprm-sp-muted">{ __wprm( '“Restore earlier values” puts back the values from before a save (the crossed-out ones) as unsaved changes, like Undo after a save. You can review them first; nothing changes until you save.' ) }</p>
            { ! entries.length && <p>{ __wprm( 'Nothing saved yet. Saves made from now on show here.' ) }</p> }
            {
                0 < entries.length
                && <div className="wprm-sp-history-filter">
                    <label htmlFor="wprm-sp-history-filter" className="screen-reader-text">{ __wprm( 'Filter by setting' ) }</label>
                    <input
                        ref={ filterInput }
                        id="wprm-sp-history-filter"
                        type="search"
                        className="wprm-sp-input"
                        autoComplete="off"
                        placeholder={ __wprm( 'Filter by setting' ) }
                        value={ filter.text }
                        aria-describedby="wprm-sp-history-filter-count"
                        onChange={ ( e ) => changeFilter( { text: e.target.value } ) }
                        onKeyDown={ ( e ) => {
                            if ( 'Escape' === e.key && filter.text ) {
                                e.preventDefault();
                                e.stopPropagation();
                                changeFilter( { text: '' } );
                            }
                        } }
                    />
                    {
                        0 < choices.chapters.length
                        && <select
                            className="wprm-sp-select"
                            aria-label={ __wprm( 'Filter by chapter' ) }
                            value={ filter.chapter }
                            onChange={ ( e ) => changeFilter( { chapter: e.target.value } ) }
                        >
                            <option value="">{ __wprm( 'All chapters' ) }</option>
                            { choices.chapters.map( ( chapter ) => <option key={ chapter.value } value={ chapter.value }>{ chapter.label }</option> ) }
                        </select>
                    }
                    {
                        // With one person only, there is nothing to choose.
                        1 < choices.people.length
                        && <select
                            className="wprm-sp-select"
                            aria-label={ __wprm( 'Filter by person' ) }
                            value={ filter.person }
                            onChange={ ( e ) => changeFilter( { person: e.target.value } ) }
                        >
                            <option value="">{ __wprm( 'Anyone' ) }</option>
                            { choices.people.map( ( person ) => <option key={ person.value } value={ person.value }>{ person.label }</option> ) }
                        </select>
                    }
                    <span id="wprm-sp-history-filter-count" className="wprm-sp-muted" aria-live="polite">
                        { filtered && 0 < filtered.length ? ( 1 === filtered.length ? __wprm( '1 save' ) : __wprm( '%count% saves' ).replace( '%count%', filtered.length ) ) : '' }
                        { /* Nothing found is said too; the line under the fields shows it. */ }
                        { filtered && ! filtered.length && <span className="screen-reader-text">{ __wprm( 'No save matches this filter.' ) }</span> }
                    </span>
                    {
                        filtered && 0 < filtered.length
                        && <button type="button" className="button-link" onClick={ clearFilter }>{ __wprm( 'Clear filter' ) }</button>
                    }
                </div>
            }
            {
                filtered && ! filtered.length
                && <p className="wprm-sp-history-empty">
                    { __wprm( 'No save matches this filter.' ) }
                    { ' ' }
                    <button type="button" className="button-link" onClick={ clearFilter }>{ __wprm( 'Clear filter' ) }</button>
                </p>
            }
            {
                0 < shown.length
                && <ol className="wprm-sp-card wprm-sp-history">
                    {
                        shown.map( ( entry ) => {
                            const changes = entry.changes || [];
                            const restoreCount = Object.keys( restorable( entry, values, included ) ).length;
                            const matches = matchesOf[ entry.id ];
                            // With a filter, a save opens on its matching changes; "Show all" adds the rest.
                            const expanded = 1 === changes.length || !! matches || !! open[ entry.id ];
                            const partial = matches && matches.length < changes.length && ! showAll[ entry.id ];
                            const listed = partial ? changes.filter( ( change ) => matches.includes( change.id ) ) : changes;
                            const where = entryChapters( entry, details, built );
                            const listId = `wprm-sp-history-${ entry.id.replace( /[^a-z0-9]/gi, '' ) }`;
                            const who = [ entry.user_name, 'page' !== entry.source || ! entry.user_name ? sourceText( entry ) : '' ].filter( Boolean ).join( ' · ' );
                            return (
                                <li key={ entry.id } className="wprm-sp-history-entry">
                                    <div className="wprm-sp-history-when">
                                        <strong>{ formatTime( entry.time ) }</strong>
                                        <span className="wprm-sp-muted">{ who }</span>
                                    </div>
                                    <div className="wprm-sp-history-what">
                                        <div>
                                            <strong>{ 1 === changes.length ? __wprm( '1 setting' ) : __wprm( '%count% settings' ).replace( '%count%', changes.length ) }</strong>
                                            { where && <> { __wprm( 'in %where%' ).replace( '%where%', where ) }</> }
                                            {
                                                1 < changes.length && ! matches
                                                && <> <button type="button" className="button-link" aria-expanded={ expanded } aria-controls={ listId } onClick={ () => setOpen( { ...open, [ entry.id ]: ! expanded } ) }>{ expanded ? __wprm( 'Hide' ) : __wprm( 'Show' ) }</button></>
                                            }
                                        </div>
                                        {
                                            expanded
                                            && <ul className="wprm-sp-history-changes" id={ listId }>
                                                { listed.map( ( change ) => changeLine( entry, change ) ) }
                                            </ul>
                                        }
                                        {
                                            partial
                                            && <button type="button" className="button-link wprm-sp-history-more" onClick={ () => setShowAll( { ...showAll, [ entry.id ]: true } ) }>
                                                { 1 === changes.length - listed.length ? __wprm( 'Show 1 other change' ) : __wprm( 'Show %count% other changes' ).replace( '%count%', changes.length - listed.length ) }
                                            </button>
                                        }
                                    </div>
                                    <div className="wprm-sp-history-actions">
                                        {
                                            0 < restoreCount
                                            && <button type="button" className="button button-compact" onClick={ () => settings.restore( entry, included ) } aria-label={ __wprm( 'Restore earlier values, from before the save of %time%' ).replace( '%time%', formatTime( entry.time ) ) }>
                                                { __wprm( 'Restore earlier values' ) }
                                            </button>
                                        }
                                    </div>
                                </li>
                            );
                        } )
                    }
                </ol>
            }
        </section>
    );
};

export default SettingsTools;
