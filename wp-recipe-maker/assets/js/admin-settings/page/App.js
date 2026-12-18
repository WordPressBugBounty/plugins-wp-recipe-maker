import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import '../../../css/admin/settings-page.scss';

import { __wprm } from 'Shared/Translations';

import { buildChapters, placeOf } from '../model/chapters';
import { buildIndex } from '../model/search';
import { parseHash, buildHash } from '../model/routes';
import { chaptersWithEdits } from '../model/changes';
import { sameValue } from '../model/values';
import { editionIncludes } from '../model/tools';

import { PageContext } from './context';
import { ADDONS, CATALOG, DEFAULTS, HIDDEN, SECRETS, STRUCTURE, URLS } from './data';
import useSettings from './useSettings';
import { validate } from './validate';
import { getThings } from './things';
import './email-collection';
import './overrides';
import './StartingPoints';

import TopBar from './TopBar';
import Rail from './Rail';
import SaveBar from './SaveBar';
import Overview from './Overview';
import Chapter from './Chapter';
import SearchResults from './SearchResults';
import DefaultsView from './DefaultsView';
import ReviewDialog from './ReviewDialog';
import ConflictDialog from './ConflictDialog';
import SavedNotice from './SavedNotice';
import Recovery from './Recovery';

/**
 * The Settings page (docs/plans/archive/20.0.0-settings-page.md): a top bar with search, a rail with
 * every chapter, one chapter at a time, and a save bar while there are unsaved changes.
 */
const App = () => {
    const settings = useSettings();
    const { state, values } = settings;

    const built = useMemo( () => buildChapters( STRUCTURE, { addons: ADDONS, catalog: CATALOG, hidden: HIDDEN } ), [] );
    const index = useMemo( () => buildIndex( built, {
        urls: {
            templateEditor: URLS.template_editor,
            healthCheck: URLS.health_check,
            tools: URLS.tools,
            manage: URLS.manage,
            manageRatings: URLS.manage ? `${ URLS.manage }#/rating` : false,
            importRecipes: URLS.import,
            collectedEmails: URLS.collected_emails,
            signupForm: URLS.signup_form,
        },
        things: getThings( built ),
    } ), [ built ] );

    // id => row, for names and types of settings anywhere on the page.
    const details = useMemo( () => {
        const result = {};
        Object.values( built.chapters ).forEach( ( chapter ) => chapter.sections.forEach( ( section ) => section.rows.forEach( ( row ) => {
            if ( row.id && ! result[ row.id ] ) {
                result[ row.id ] = { ...row, chapterName: chapter.name, sectionName: section.name };
            }
        } ) ) );
        return result;
    }, [ built ] );

    // Whether the site's edition includes a setting: one rule for Reset, Restore and Undo, and import.
    // Also leaves out settings that wait for a setting of a higher edition (round 3).
    const included = useCallback( ( id ) => !! details[ id ] && editionIncludes( details[ id ], ADDONS, { gates: built.gates, values: state.saved } ), [ details, state.saved ] );

    const [ route, setRoute ] = useState( () => parseHash( window.location.hash, built, state.saved ) );
    const [ query, setQueryState ] = useState( '' );
    // Starting a search keeps where the chapter was scrolled to; clearing it, without going
    // anywhere else, comes back there (Chapter asks with takeSearchReturn()).
    const searchReturn = useRef( null );
    const setQuery = useCallback( ( next ) => {
        if ( ! query.trim() && String( next ).trim() ) {
            searchReturn.current = { y: window.scrollY, route };
        }
        setQueryState( next );
    }, [ query, route ] );
    const takeSearchReturn = useCallback( ( current ) => {
        const stored = searchReturn.current;
        searchReturn.current = null;
        return stored && stored.route === current ? stored.y : false;
    }, [] );
    const searching = !! query.trim();
    useEffect( () => {
        if ( searching ) {
            window.scrollTo( 0, 0 );
        }
    }, [ searching ] );
    const [ dialog, setDialog ] = useState( null );
    const [ railOpen, setRailOpen ] = useState( false );
    const main = useRef( null );

    // Back, Forward and links change the hash.
    useEffect( () => {
        const onHashChange = () => {
            const next = parseHash( window.location.hash, built, values );
            // An old link followed on the open page gets the new address in place too.
            if ( next.legacy || next.unknown ) {
                window.history.replaceState( null, '', buildHash( next ) );
            }
            setRoute( { ...next, at: Date.now() } );
            setQuery( '' );
            setRailOpen( false );
        };
        window.addEventListener( 'hashchange', onHashChange );
        return () => window.removeEventListener( 'hashchange', onHashChange );
    }, [ built, values ] );

    // An old link (#setting_id, #wprm-settings-group-…) gets the new address in place.
    useEffect( () => {
        if ( route.legacy || route.unknown ) {
            window.history.replaceState( null, '', buildHash( route ) );
        }
    }, [] );

    const navigate = useCallback( ( next ) => {
        const hash = buildHash( next );
        setQuery( '' );
        setRailOpen( false );
        if ( hash === window.location.hash ) {
            setRoute( { ...next, at: Date.now() } );
        } else {
            window.location.hash = hash;
        }
    }, [] );

    const openSetting = useCallback( ( id ) => {
        const place = placeOf( built, id, values );
        if ( place ) {
            navigate( { view: 'chapter', chapter: place.chapter, setting: id } );
        }
    }, [ built, values ] );

    // Leaving the page with unsaved changes asks first.
    const editCount = Object.keys( state.edits ).length;
    useEffect( () => {
        if ( ! editCount ) {
            return undefined;
        }
        const onBeforeUnload = ( event ) => {
            event.preventDefault();
            event.returnValue = '';
            return '';
        };
        window.addEventListener( 'beforeunload', onBeforeUnload );
        return () => window.removeEventListener( 'beforeunload', onBeforeUnload );
    }, [ editCount ] );

    const errors = useMemo( () => {
        const result = {};
        Object.keys( state.edits ).forEach( ( id ) => {
            const error = details[ id ] ? validate( details[ id ], state.edits[ id ] ) : false;
            if ( error ) {
                result[ id ] = error;
            }
        } );
        return result;
    }, [ state.edits, details ] );

    const order = useMemo( () => [ ...built.headings.flatMap( ( heading ) => heading.chapters.map( ( chapter ) => chapter.slug ) ), ...built.addOns.map( ( chapter ) => chapter.slug ), ...built.upgrade.map( ( chapter ) => chapter.slug ) ], [ built ] );
    const editedChapters = chaptersWithEdits( state.edits, built.settingIndex, order );

    // Dots: from saved values, so a dot only changes after saving.
    // Needs attention: from the server, refreshed by every write.
    const attentionChapters = new Set( state.facts.attention.map( ( item ) => item.chapter ) );
    const chapterState = useCallback( ( chapter ) => {
        if ( attentionChapters.has( chapter.slug ) ) {
            return 'attention';
        }
        if ( chapter.main && chapter.available ) {
            return chapter.main( state.saved ) ? 'on' : 'off';
        }
        return false;
    }, [ state.saved, state.facts ] );

    const differCount = useMemo( () => Object.keys( details ).filter( ( id ) => 'setting' === details[ id ].kind && ! details[ id ].fromCatalog && included( id ) && ! SECRETS.has( id ) && Object.prototype.hasOwnProperty.call( DEFAULTS, id ) && Object.prototype.hasOwnProperty.call( state.saved, id ) && ! sameValue( state.saved[ id ], DEFAULTS[ id ] ) ).length, [ state.saved, details ] );

    const context = {
        built,
        details,
        included,
        index,
        route,
        navigate,
        openSetting,
        values,
        saved: state.saved,
        edits: state.edits,
        discards: state.discards,
        errors,
        settings,
        chapterState,
        differCount,
        editedChapters,
        setDialog,
        query,
        setQuery,
        takeSearchReturn,
    };

    let view;
    if ( query.trim() ) {
        view = <SearchResults />;
    } else if ( 'defaults' === route.view ) {
        view = <DefaultsView />;
    } else if ( 'chapter' === route.view && built.chapters[ route.chapter ] ) {
        view = <Chapter key={ route.chapter } chapter={ built.chapters[ route.chapter ] } />;
    } else {
        view = <Overview />;
    }

    return (
        <PageContext.Provider value={ context }>
            <div className={ `wprm-sp${ editCount ? ' wprm-sp-has-edits' : '' }${ railOpen ? ' wprm-sp-rail-open' : '' }` }>
                <TopBar onToggleRail={ () => setRailOpen( ! railOpen ) } railOpen={ railOpen } />
                <div className="wprm-sp-body">
                    <Rail open={ railOpen } onClose={ () => setRailOpen( false ) } />
                    {
                        railOpen && <div className="wprm-sp-rail-backdrop" aria-hidden="true" onClick={ () => {
                            setRailOpen( false );
                            const toggle = document.querySelector( '.wprm-sp-rail-toggle' );
                            if ( toggle ) {
                                toggle.focus();
                            }
                        } } />
                    }
                    <main className="wprm-sp-main" ref={ main } id="wprm-sp-main" tabIndex={ -1 } aria-label={ __wprm( 'Settings' ) }>
                        <SavedNotice />
                        <Recovery />
                        { view }
                    </main>
                </div>
                <SaveBar onReview={ () => setDialog( { type: 'review' } ) } />
                {
                    dialog && 'review' === dialog.type
                    && <ReviewDialog onClose={ () => setDialog( null ) } />
                }
                {
                    state.conflicts
                    && <ConflictDialog />
                }
                {
                    dialog && dialog.render
                    && dialog.render( () => setDialog( null ) )
                }
            </div>
        </PageContext.Provider>
    );
};

export default App;
