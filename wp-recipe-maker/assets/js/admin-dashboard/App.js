const { hooks } = WPRecipeMakerAdmin['wp-recipe-maker/dist/shared'];

import React, { useCallback, useEffect, useRef, useState } from 'react';

import '../../css/admin/dashboard/app.scss';
import '../../css/admin/dashboard/home.scss';
import Api from 'Shared/Api';
import { __wprm } from 'Shared/Translations';
import Marketing from './Marketing';
import Notices from '../admin-manage/Notices';

import Analytics from './blocks/Analytics';
import Feedback from './blocks/Feedback';
import Arrivals, { WhatsNewStrip } from './home/Arrivals';
import Features from './home/Features';
import Compare from './import/Compare';
import Overview from './home/Overview';
import Start from './home/Start';
import Writer from './home/Writer';
import Done from './start/Done';
import Example from './start/Example';
import Look from './start/Look';

/**
 * Home (docs/plans/archive/20.0.0-onboarding.md, 1): "Dashboard" before 20.0.0, at the same address.
 *
 * Its views by address, so the browser's Back button and a reload keep the place:
 * - (none): the start (c1c) on a new site, else the overview (c5c);
 * - #/features: "What WP Recipe Maker can do" (c5c2), also on a new site before the start;
 * - #/start/paste, #/start/write: open the editor (the guided start on a new site);
 * - #/start/look/<recipe>/<post>: step 3, the look (c3b);
 * - #/start/done/<recipe>[/look]: the end (c4c), /look after "Use this look";
 * - #/example: the example (c6a);
 * - #/import/<importer>: "Bring your recipes over" (s-import);
 * - #/welcome: the start again, also on a site that has recipes ("Show the introduction again"
 *   under Tools).
 */
const parseRoute = () => {
    const parts = window.location.hash.replace( /^#\/?/, '' ).split( '/' ).filter( Boolean );

    if ( 'features' === parts[0] ) {
        return { view: 'features' };
    }
    if ( 'example' === parts[0] ) {
        return { view: 'example' };
    }
    if ( 'import' === parts[0] && parts[1] ) {
        return { view: 'import', uid: parts[1] };
    }
    if ( 'welcome' === parts[0] ) {
        return { view: 'welcome' };
    }
    if ( 'start' === parts[0] ) {
        if ( 'look' === parts[1] && parts[2] ) {
            return { view: 'look', recipeId: parseInt( parts[2], 10 ), postId: parseInt( parts[3] || 0, 10 ) };
        }
        if ( 'done' === parts[1] && parts[2] ) {
            // …/look: the look step ended with "Use this look".
            return { view: 'done', recipeId: parseInt( parts[2], 10 ), lookUsed: 'look' === parts[3] };
        }
        if ( 'paste' === parts[1] || 'write' === parts[1] ) {
            return { view: 'home', open: parts[1] };
        }
    }
    return { view: 'home' };
};

const go = ( hash ) => {
    if ( hash ) {
        window.location.hash = hash;
    } else {
        // Back to Home itself, without an empty "#" in the address.
        window.history.pushState( null, '', window.location.pathname + window.location.search );
        window.dispatchEvent( new HashChangeEvent( 'hashchange' ) );
    }
};

const App = () => {
    const data = window.wprm_admin_dashboard;
    const [ home, setHome ] = useState( data.home );
    const [ route, setRoute ] = useState( parseRoute );
    // "What WP Recipe Maker can do" is worked out when its tab opens, not with every Home load.
    const [ features, setFeatures ] = useState( null );
    const [ featuresFailed, setFeaturesFailed ] = useState( false );
    const homeRef = useRef( home );
    homeRef.current = home;
    const previousView = useRef( route.view );

    useEffect( () => {
        const onHash = () => setRoute( parseRoute() );
        window.addEventListener( 'hashchange', onHash );
        return () => window.removeEventListener( 'hashchange', onHash );
    }, [] );

    // Back on Home from a screen that covered it (the look, the end, the example): focus goes to
    // Home's heading, never to the page itself. Also after the refresh that follows, which can
    // draw another heading (the start gives way to the overview).
    const restoreFocus = useRef( false );
    const focusHeading = ( always ) => {
        const active = document.activeElement;
        if ( ! always && active && active !== document.body && document.body.contains( active ) ) {
            return;
        }
        const heading = document.querySelector( '#wprm-admin-dashboard h1' );
        if ( heading ) {
            if ( ! heading.hasAttribute( 'tabindex' ) ) {
                heading.setAttribute( 'tabindex', '-1' );
            }
            heading.focus();
        }
    };
    useEffect( () => {
        const from = previousView.current;
        previousView.current = route.view;
        restoreFocus.current = [ 'look', 'done', 'example', 'import', 'welcome' ].includes( from ) && [ 'home', 'features' ].includes( route.view );
        if ( restoreFocus.current ) {
            window.requestAnimationFrame( () => focusHeading( true ) );
        }
    }, [ route.view ] );
    useEffect( () => {
        if ( restoreFocus.current ) {
            window.requestAnimationFrame( () => focusHeading( false ) );
        }
    }, [ home ] );

    useEffect( () => {
        if ( 'features' === route.view && ! features ) {
            setFeaturesFailed( false );
            Api.onboarding.getFeatures().then( ( answer ) => {
                if ( answer && answer.features ) {
                    setFeatures( answer );
                } else {
                    setFeaturesFailed( true );
                }
            } );
        }
    }, [ route.view, features ] );

    const refresh = useCallback( () => Api.onboarding.getHome().then( ( answer ) => {
        if ( answer ) {
            setHome( answer );
        }
        return answer;
    } ), [] );

    /**
     * "Where does this recipe go?" (c2b), over the editor when it is open.
     *
     * @param {Object}  recipe { id, name, image_url }.
     * @param {boolean} guided Part of the guided start.
     */
    const openPlace = useCallback( ( recipe, guided ) => {
        const next = ( postId ) => {
            if ( ! guided ) {
                refresh();
                return;
            }
            if ( window.WPRM_Modal ) {
                window.WPRM_Modal.close();
            }
            // The look step is for those who may change templates and settings; for others the
            // start ends after the post.
            go( homeRef.current.user.can.changeLook ? `#/start/look/${ recipe.id }/${ postId || 0 }` : `#/start/done/${ recipe.id }` );
        };
        const args = {
            recipe,
            guided,
            onPlaced: ( result ) => next( result.postId ),
            onNotNow: () => next( 0 ),
        };

        const modal = window.WPRM_Modal;
        if ( modal && modal.state && modal.state.modalIsOpen ) {
            modal.openSecondary( 'onboarding-place', args );
        } else {
            modal.open( 'onboarding-place', args );
        }
    }, [ refresh ] );

    /**
     * Open the recipe editor: in the guided start its first save leads to "Where does this
     * recipe go?"; otherwise it is the editor as everywhere.
     *
     * @param {string}  mode   'paste' or 'write'.
     * @param {boolean} guided Part of the guided start.
     */
    const openEditor = useCallback( ( mode, guided ) => {
        let first = true;
        if ( guided ) {
            Api.onboarding.record( 'start' );
        }
        window.WPRM_Modal.open( 'recipe', {
            startFrom: 'paste' === mode ? 'paste' : undefined,
            onboarding: guided,
            saveCallback: ( saved ) => {
                if ( guided && first && saved && saved.id ) {
                    first = false;
                    // After the editor has handled the save, and closed itself on "Save & Close".
                    window.setTimeout( () => openPlace( { id: saved.id, name: saved.name, image_url: saved.image_url }, true ), 0 );
                } else {
                    refresh();
                }
            },
        } );
    }, [ openPlace, refresh ] );

    // #/start/paste and #/start/write open the editor once, then Home stays.
    useEffect( () => {
        if ( 'home' === route.view && route.open ) {
            const guided = homeRef.current.showsStart;
            go( '' );
            openEditor( route.open, guided );
        }
    }, [ route ] );

    const actions = {
        refresh,
        createRecipe: () => openEditor( 'write', false ),
        editRecipe: ( id, options = {} ) => window.WPRM_Modal.open( 'recipe', { recipeId: id, saveCallback: refresh, ...options } ),
        addToPost: ( recipe ) => openPlace( { id: recipe.id, name: recipe.name, image_url: recipe.image }, false ),
        chooseLook: ( post ) => go( `#/start/look/${ post.recipeId }/${ post.id }` ),
        snooze: ( id ) => {
            const key = homeRef.current.improve?.id === id ? 'improve' : 'next';
            setHome( { ...homeRef.current, [ key ]: null } );
            Api.onboarding.record( 'snooze', id ).then( refresh );
        },
        hideChecklist: () => {
            setHome( { ...homeRef.current, checklist: null } );
            Api.onboarding.record( 'hide-checklist' ).then( refresh );
        },
        // The news list is on the screen: its items are read, and the menu's count goes.
        newsSeen: () => {
            Api.onboarding.record( 'news-read' );
        },
        googleChecked: () => {
            Api.onboarding.record( 'google-checked' ).then( refresh );
        },
        turnOnButtons: () => {
            Api.settings.save( { recipe_snippets_automatically_add_modern: true } ).then( refresh );
        },
        // An arrival card put away by this person (import, licence, author).
        dismissArrival: ( type ) => {
            setHome( { ...homeRef.current, arrivals: ( homeRef.current.arrivals || [] ).filter( ( arrival ) => arrival.type !== type ) } );
            Api.onboarding.record( 'dismiss', type ).then( refresh );
        },
        // The what's-new strip: shown once, also when it is opened.
        closeWhatsNew: () => {
            const strip = homeRef.current.whatsNew;
            setHome( { ...homeRef.current, whatsNew: false } );
            return strip ? Api.rollout.seen( strip.id ) : Promise.resolve( false );
        },
    };

    // The short Home for writers: no guided start, look, example, import or features tab. Any
    // other address shows this page.
    if ( home.writer ) {
        return (
            <Writer
                home={ home }
                actions={ {
                    ...actions,
                    pasteRecipe: () => openEditor( 'paste', false ),
                } }
            />
        );
    }

    const start = ( choice ) => {
        if ( 'example' === choice ) {
            go( '#/example' );
        } else {
            openEditor( choice, true );
        }
    };

    const skip = () => {
        setHome( { ...homeRef.current, showsStart: false } );
        Api.onboarding.record( 'skip' ).then( refresh );
    };

    const backHome = ( event = 'finish' ) => {
        Api.onboarding.record( event ).then( refresh );
        go( '' );
    };

    // The steps of the guided start and the example cover the whole screen.
    if ( 'look' === route.view ) {
        return (
            <Look
                key={ `${ route.recipeId }-${ route.postId }` }
                home={ home }
                recipeId={ route.recipeId }
                postId={ route.postId }
                onDone={ () => go( `#/start/done/${ route.recipeId }/look` ) }
                onLater={ () => backHome( 'later' ) }
            />
        );
    }
    if ( 'done' === route.view ) {
        return (
            <Done
                key={ route.recipeId }
                home={ home }
                recipeId={ route.recipeId }
                lookUsed={ route.lookUsed }
                onHome={ () => {
                    // Done recorded "finish" when it opened; only the Home data needs a refresh.
                    refresh();
                    go( '' );
                } }
                onEdit={ () => actions.editRecipe( route.recipeId, { showChecks: true } ) }
            />
        );
    }
    if ( 'example' === route.view ) {
        return (
            <Example
                home={ home }
                onStart={ () => {
                    go( '' );
                    openEditor( 'paste', home.showsStart );
                } }
                onClose={ () => go( '' ) }
            />
        );
    }

    if ( 'import' === route.view ) {
        return <Compare checksUrl={ home.user.can.manage ? `${ home.urls.manage }#/recipe-checks` : null } key={ route.uid } uid={ route.uid } onHome={ () => go( '' ) } />;
    }

    const marketing = data.marketing ? data.marketing : false;
    const header = (
        <>
            <Notices location="wprm_dashboard" />
            { false !== marketing && <Marketing campaign={ marketing } /> }
        </>
    );

    const arrivals = ( onStart ) => (
        <Arrivals
            home={ home }
            onStart={ onStart }
            onDismiss={ actions.dismissArrival }
            onRefresh={ refresh }
            onCreate={ actions.createRecipe }
        />
    );

    // An address that names the features tab shows it, also on a new site before the
    // introduction is started or skipped (Help links there); Overview shows the start again.
    if ( ( home.showsStart && 'features' !== route.view ) || 'welcome' === route.view ) {
        const again = ! home.showsStart;
        return (
            <div className="wprm-home">
                { header }
                <Start
                    home={ home }
                    top={ arrivals( true ) }
                    onStart={ ( choice ) => {
                        if ( again ) {
                            go( '' );
                        }
                        start( choice );
                    } }
                    onSkip={ again ? () => go( '' ) : skip }
                />
            </div>
        );
    }

    // Cards from the old Dashboard that stay (1, "What the old Dashboard blocks become"), and
    // the ones add-ons add with the dashboardBlocks filter.
    const extra = hooks.applyFilters( 'dashboardBlocks', [] );
    const cards = {
        main: (
            <>
                { data.settings && data.settings.analytics_enabled && <Analytics /> }
                { extra.map( ( block ) => {
                    const Block = block.block;
                    return <Block key={ block.id } />;
                } ) }
            </>
        ),
        // Up to date after each refresh, like the list it waits for.
        side: ( 'undefined' !== typeof home.feedback ? home.feedback : data.feedback ) ? <Feedback /> : null,
    };

    const onFeatures = 'features' === route.view;

    return (
        <div className="wprm-home">
            <div className="wprm-home-header">
                <h1>{ __wprm( 'Home' ) }</h1>
                {
                    home.user.can.createRecipes
                    &&
                    <button type="button" className="button button-primary" onClick={ actions.createRecipe }>{ __wprm( 'Create recipe' ) }</button>
                }
            </div>
            { header }
            <nav className="wprm-home-tabs" aria-label={ __wprm( 'Home' ) }>
                <a href="#/" aria-current={ onFeatures ? undefined : 'page' } onClick={ ( event ) => {
                    event.preventDefault();
                    go( '' );
                } }>{ __wprm( 'Overview' ) }</a>
                <a href="#/features" aria-current={ onFeatures ? 'page' : undefined }>{ __wprm( 'What WP Recipe Maker can do' ) }</a>
            </nav>
            {
                onFeatures
                ? (
                    features
                    ? <Features features={ features } />
                    : <p className="wprm-home-muted" role="status">{ featuresFailed ? __wprm( 'The features could not be loaded. Reload the page to try again.' ) : __wprm( 'Loading...' ) }</p>
                )
                : (
                    <>
                        <WhatsNewStrip
                            home={ home }
                            onClose={ () => actions.closeWhatsNew() }
                        />
                        { arrivals( false ) }
                        <Overview home={ home } news={ data.news } actions={ actions } cards={ cards } />
                    </>
                )
            }
        </div>
    );
};
export default App;
