import React, { Fragment, useEffect, useRef, useState } from 'react';

import Icon from 'Shared/Icon';
import ApiWrapper from 'Shared/ApiWrapper';
import { Improve, Kitchen, ReaderActivity } from './Returning';
import { __wprm } from 'Shared/Translations';

const fill = ( text, values ) => text.replace( /%([a-z]+)%/g, ( match, key ) => ( values.hasOwnProperty( key ) ? values[ key ] : match ) );

const statusLabel = ( status ) => ( {
    publish: __wprm( 'Published' ),
    draft: __wprm( 'Draft' ),
    pending: __wprm( 'Pending' ),
    future: __wprm( 'Scheduled' ),
    private: __wprm( 'Private' ),
}[ status ] || status );

/**
 * Why a post a recipe is in cannot be seen yet, by its status.
 *
 * @param {Object} post { title, status }.
 * @return {string}
 */
const unpublishedText = ( post ) => {
    const titled = {
        draft: __wprm( '"%title%" is still a draft.' ),
        pending: __wprm( '"%title%" is waiting for review.' ),
        future: __wprm( '"%title%" is scheduled and not published yet.' ),
        private: __wprm( '"%title%" is private: only people logged in to your site can see it.' ),
    };
    const untitled = {
        draft: __wprm( 'The post is still a draft.' ),
        pending: __wprm( 'The post is waiting for review.' ),
        future: __wprm( 'The post is scheduled and not published yet.' ),
        private: __wprm( 'The post is private: only people logged in to your site can see it.' ),
    };
    const status = titled.hasOwnProperty( post.status ) ? post.status : 'draft';
    return post.title ? fill( titled[ status ], { title: post.title } ) : untitled[ status ];
};

/**
 * "Getting started" (c5c): steps that tick themselves from the site's state.
 */
const Checklist = ( { checklist, actions } ) => {
    const texts = {
        recipe: { title: __wprm( 'Write your first recipe' ) },
        post: { title: __wprm( 'Put it in a post' ) },
        look: { title: __wprm( 'Choose the look of your recipe card' ) },
        publish: { title: __wprm( 'Publish the post' ) },
        google: { title: __wprm( 'See your recipe the way Google reads it' ) },
        buttons: { title: __wprm( 'Add "Jump to Recipe" to your posts' ) },
    };

    const detail = ( step ) => {
        if ( step.done ) {
            return null;
        }
        switch ( step.id ) {
            case 'recipe':
                return { action: <button type="button" className="button button-compact" onClick={ actions.createRecipe }>{ __wprm( 'Create recipe' ) }</button> };
            case 'post':
                return step.recipe ? {
                    text: fill( __wprm( '"%name%" is saved, but not in a post yet.' ), { name: step.recipe.name } ),
                    action: <button type="button" className="button button-compact" onClick={ () => actions.addToPost( step.recipe ) }>{ __wprm( 'Add to a post' ) }</button>,
                } : null;
            case 'look':
                return step.post ? {
                    action: <button type="button" className="button button-compact" onClick={ () => actions.chooseLook( step.post ) }>{ __wprm( 'Choose the look' ) }</button>,
                } : { text: __wprm( 'Once your recipe is in a post.' ) };
            case 'publish':
                return step.post ? {
                    text: unpublishedText( step.post ),
                    action: step.post.editUrl ? <a className="button button-compact" href={ step.post.editUrl }>{ __wprm( 'Open the post' ) }</a> : null,
                } : null;
            case 'google':
                return step.testUrl ? {
                    text: __wprm( 'Checks the published post for the details Google asks for.' ),
                    action: <a href={ step.testUrl } target="_blank" rel="noopener noreferrer" onClick={ actions.googleChecked }>{ __wprm( 'Run the check' ) }</a>,
                } : { text: __wprm( 'Once the post is published.' ) };
            case 'buttons':
                return { action: <button type="button" className="button-link" onClick={ actions.turnOnButtons }>{ __wprm( 'Turn on' ) }</button> };
        }
        return null;
    };

    return (
        <section className="wprm-home-card" aria-labelledby="wprm-home-checklist-title">
            <div className="wprm-home-card-header">
                <h2 id="wprm-home-checklist-title">{ __wprm( 'Getting started' ) }</h2>
                <span className="wprm-home-progress-text">{ fill( __wprm( '%done% of %total%' ), { done: checklist.done, total: checklist.total } ) }</span>
                <progress className="wprm-home-progress" max={ checklist.total } value={ checklist.done } aria-label={ __wprm( 'Steps done' ) } />
                <button type="button" className="button-link wprm-home-card-header-action" onClick={ actions.hideChecklist }>{ __wprm( 'Hide this list' ) }</button>
            </div>
            <ul className="wprm-home-steps">
                {
                    checklist.steps.map( ( step ) => {
                        const more = detail( step );
                        return (
                            <li key={ step.id } className={ step.done ? 'wprm-home-step-done' : '' }>
                                <span className="wprm-home-step-mark" aria-hidden="true" />
                                <span className="wprm-home-step-text">
                                    <span className="screen-reader-text">{ step.done ? __wprm( 'Done:' ) : __wprm( 'To do:' ) } </span>
                                    <strong>{ texts[ step.id ] ? texts[ step.id ].title : step.id }</strong>
                                    { more && more.text && <span>{ more.text }</span> }
                                </span>
                                { more && more.action && <span className="wprm-home-step-action">{ more.action }</span> }
                            </li>
                        );
                    } )
                }
            </ul>
        </section>
    );
};

/**
 * "Worth doing next": one suggestion.
 */
const Next = ( { next, actions } ) => {
    let title = '';
    let text = '';
    let button = null;

    switch ( next.id ) {
        case 'not-in-post':
            if ( next.count > 1 ) {
                title = fill( __wprm( '%count% recipes are not in a post' ), { count: next.count } );
                text = fill( __wprm( 'Readers and Google cannot see a recipe until it is in a post. The newest is "%name%".' ), { name: next.recipe.name } );
            } else {
                title = __wprm( '1 recipe is not in a post' );
                text = fill( __wprm( '"%name%" is saved, but readers and Google cannot see it until it is in a post.' ), { name: next.recipe.name } );
            }
            button = <button type="button" className="button button-primary button-compact" onClick={ () => actions.addToPost( next.recipe ) }>{ __wprm( 'Add it to a post' ) }</button>;
            break;
        case 'google-required':
            title = fill( __wprm( '"%name%" misses something Google requires' ), { name: next.recipe.name } );
            text = fill( __wprm( 'Missing: %fields%. Google may not show it as a recipe until it is filled in.' ), { fields: next.recipe.missing.join( ', ' ) } );
            button = <button type="button" className="button button-primary button-compact" onClick={ () => actions.editRecipe( next.recipe.id ) }>{ __wprm( 'Fill it in' ) }</button>;
            break;
        case 'licence':
            title = fill( __wprm( 'Your %plan% licence is not active' ), { plan: next.product } );
            text = __wprm( 'Activate it to get support and the updates of your plan: new features, fixes and security updates.' );
            button = <a className="button button-primary button-compact" href={ next.url }>{ __wprm( 'Activate the licence' ) }</a>;
            break;
        case 'look':
            title = __wprm( 'Choose the look of your recipe card' );
            text = __wprm( 'See your own recipe in each template, with the colours of your theme.' );
            button = <button type="button" className="button button-primary button-compact" onClick={ () => actions.chooseLook( next.post ) }>{ __wprm( 'Choose the look' ) }</button>;
            break;
        default:
            // A suggestion from an add-on (wprm_onboarding_suggestions) brings its own words.
            title = next.title || '';
            text = next.text || '';
            button = next.url ? <a className="button button-primary button-compact" href={ next.url }>{ next.button || __wprm( 'Open' ) }</a> : null;
    }

    if ( ! title ) {
        return null;
    }

    return (
        <section className="wprm-home-card wprm-home-next" aria-labelledby="wprm-home-next-title">
            <div className="wprm-home-eyebrow">{ __wprm( 'Worth doing next' ) }</div>
            <h2 id="wprm-home-next-title">{ title }</h2>
            <p>{ text }</p>
            <div className="wprm-home-next-actions">
                { button }
                <button type="button" className="button-link" onClick={ () => actions.snooze( next.id ) }>{ __wprm( 'Not now' ) }</button>
            </div>
        </section>
    );
};

// The first list comes with Home. Fetch other views only when selected, and
// reload the active one after an edit without letting a late response replace it.
export const Recipes = ( { recipes: recent, urls, actions, canManage } ) => {
    const [ view, setView ] = useState( 'edited' );
    const [ result, setResult ] = useState( null );
    const [ retry, setRetry ] = useState( 0 );
    useEffect( () => {
        if ( 'edited' === view ) return;
        const controller = new AbortController();
        ApiWrapper.call( `${ wprm_admin.endpoints.dashboard }/recipes/${ view }`, 'GET', false, { signal: controller.signal, silent: true } ).then( rows => {
            if ( ! controller.signal.aborted ) setResult( { view, recent, rows } );
        } );
        return () => controller.abort();
    }, [ view, recent, retry ] );
    const recipes = 'edited' === view ? recent : ( result?.view === view && result.recent === recent ? result.rows : null );
    const views = { edited: __wprm( 'Recently edited' ), drafts: __wprm( 'Drafts' ), published: __wprm( 'Recently published' ) };
    return (
        <section className="wprm-home-card" aria-labelledby="wprm-home-recipes-title">
            <div className="wprm-home-card-header wprm-home-recipe-header">
                <h2 id="wprm-home-recipes-title">{ __wprm( 'Your recipes' ) }</h2>
                <div className="wprm-home-card-header-action">
                    { canManage && <><a href={ `${ urls.manage }#/recipe-checks` }>{ __wprm( 'Recipe checks' ) }</a> · </> }
                    { false !== canManage && urls.manage && <a href={ urls.manage }>{ __wprm( 'All recipes' ) }</a> }
                </div>
            </div>
            { !! recent.length &&
                <div className="wprm-home-views" role="group" aria-label={ __wprm( 'Continue working' ) }>
                    { Object.entries( views ).map( ( [ id, label ] ) =>
                        <button type="button" key={ id } aria-pressed={ id === view } onClick={ () => {
                            if ( id !== view ) {
                                setResult( null );
                                setView( id );
                            }
                        } }>{ label }</button>
                    ) }
                </div>
            }
            {
                null === recipes ? <p className="wprm-home-card-empty" role="status">{ __wprm( 'Loading…' ) }</p>
                : ! recipes ? <p className="wprm-home-card-empty" role="alert">
                    { __wprm( 'The list could not be loaded.' ) }{ ' ' }
                    <button type="button" className="button-link" onClick={ () => { setResult( null ); setRetry( retry + 1 ); } }>{ __wprm( 'Try again' ) }</button>
                </p>
                : ! recipes.length && 'edited' !== view ?
                <p className="wprm-home-card-empty" role="status">{ 'drafts' === view ? __wprm( 'No recipes in drafts or posts awaiting review.' ) : __wprm( 'No published recipes yet.' ) }</p>
                : ! recipes.length ?
                <p className="wprm-home-card-empty">{ __wprm( 'No recipes yet.' ) } <button type="button" className="button-link" onClick={ actions.createRecipe }>{ __wprm( 'Create your first recipe' ) }</button></p>
                :
                <ul className="wprm-home-recipes">
                    {
                        recipes.map( ( recipe ) => {
                            let where = __wprm( 'Not in a post yet' );
                            if ( recipe.inPost ) {
                                where = recipe.postTitle ? `${ fill( __wprm( 'In "%title%"' ), { title: recipe.postTitle } ) } · ${ statusLabel( recipe.postStatus ) }` : __wprm( 'In a post' );
                            }

                            let status = null;
                            if ( ! recipe.inPost && recipe.canEdit ) {
                                status = <button type="button" className="button button-compact" onClick={ () => actions.addToPost( recipe ) }>{ __wprm( 'Add to a post' ) }</button>;
                            } else if ( recipe.required.length ) {
                                const count = recipe.required.length;
                                status = (
                                    <Fragment>
                                        <span className="wprm-home-pill wprm-home-pill-warning" title={ recipe.required.join( ', ' ) }>
                                            { 1 === count ? __wprm( '1 detail missing' ) : fill( __wprm( '%count% details missing' ), { count } ) }
                                        </span>
                                        { recipe.canEdit && <button type="button" className="button-link" onClick={ () => actions.editRecipe( recipe.id, { showChecks: true } ) }>{ __wprm( 'Fix' ) }<span className="screen-reader-text"> { recipe.name }</span></button> }
                                    </Fragment>
                                );
                            } else if ( 'other' !== recipe.type ) {
                                // Google only reads a published post: before that the details are filled, no more.
                                status = 'publish' === recipe.postStatus
                                    ? <span className="wprm-home-pill wprm-home-pill-good">{ __wprm( 'Ready for Google' ) }</span>
                                    : <span className="wprm-home-pill wprm-home-pill-good">{ __wprm( 'Required details filled' ) }</span>;
                            }

                            return (
                                <li key={ recipe.id }>
                                    {
                                        recipe.image
                                        ? <img src={ recipe.image } alt="" />
                                        : <span className="wprm-home-recipe-no-image" aria-hidden="true" />
                                    }
                                    <span className="wprm-home-recipe-text">
                                        <span className="wprm-home-recipe-title">
                                            {
                                                recipe.canEdit
                                                ? <button type="button" className="button-link wprm-home-recipe-name" onClick={ () => actions.editRecipe( recipe.id ) }>{ recipe.name || __wprm( '(no name)' ) }</button>
                                                : <strong>{ recipe.name || __wprm( '(no name)' ) }</strong>
                                            }
                                            {
                                                recipe.viewUrl &&
                                                <a className="wprm-home-recipe-view" href={ recipe.viewUrl } target="_blank" rel="noopener noreferrer" aria-label={ `${ __wprm( 'View Recipe' ) } ${ recipe.name }` }>
                                                    <Icon type="eye" color="currentColor" title={ __wprm( 'View Recipe' ) } />
                                                </a>
                                            }
                                        </span>
                                        <span>{ where }{ recipe.postEditUrl && <> · <a href={ recipe.postEditUrl }>{ __wprm( 'Edit post' ) }<span className="screen-reader-text"> { recipe.postTitle }</span></a></> }</span>
                                    </span>
                                    <span className="wprm-home-recipe-status">{ status }</span>
                                </li>
                            );
                        } )
                    }
                </ul>
            }
        </section>
    );
};

/**
 * The Help card: the documentation and three links.
 */
const HelpCard = ( { home } ) => {
    const classic = home.editor && 'classic' === home.editor.editor;
    return (
        <section className="wprm-home-card" aria-labelledby="wprm-home-help-title">
            <div className="wprm-home-card-header">
                <h2 id="wprm-home-help-title">{ __wprm( 'Help' ) }</h2>
            </div>
            <ul className="wprm-home-links">
                <li><a href={ home.urls.docs } target="_blank" rel="noopener noreferrer">{ __wprm( 'Search the documentation' ) }</a></li>
                <li><a href={ home.urls.docsCreating } target="_blank" rel="noopener noreferrer">{ classic ? __wprm( 'Add a recipe in the Classic editor' ) : __wprm( 'Add a recipe in the block editor' ) }</a></li>
                <li><a href={ home.urls.videos } target="_blank" rel="noopener noreferrer">{ __wprm( 'Videos: WP Recipe Maker explained' ) }</a></li>
                { home.user.can.help && <li><a href={ home.urls.help }>{ __wprm( 'Ask support a question' ) }</a></li> }
            </ul>
        </section>
    );
};

/**
 * "New in WP Recipe Maker": the news feed of the old Dashboard. The latest items first, all of them
 * one click away, each with its label and what is new since the person last saw the list. The items
 * count as read once the list was on the screen (onSeen).
 */
const News = ( { news, onSeen } ) => {
    const [ all, setAll ] = useState( false );
    const list = useRef( null );
    const seen = useRef( false );

    useEffect( () => {
        if ( ! list.current || seen.current || ! onSeen ) {
            return;
        }
        const markSeen = () => {
            if ( ! seen.current ) {
                seen.current = true;
                onSeen();
            }
        };
        if ( 'undefined' === typeof window.IntersectionObserver ) {
            markSeen();
            return;
        }
        const observer = new window.IntersectionObserver( ( entries ) => {
            if ( entries.some( ( entry ) => entry.isIntersecting ) ) {
                markSeen();
                observer.disconnect();
            }
        } );
        observer.observe( list.current );
        return () => observer.disconnect();
    }, [ news ] );

    if ( ! news || ! news.length ) {
        return null;
    }
    const newCount = news.filter( ( item ) => item.new ).length;
    // The latest four, and at least every new item.
    const shown = all ? news : news.slice( 0, Math.max( 4, newCount ) );

    return (
        <section className="wprm-home-card" aria-labelledby="wprm-home-news-title">
            <div className="wprm-home-card-header">
                <h2 id="wprm-home-news-title">{ __wprm( 'New in WP Recipe Maker' ) }</h2>
                { 0 < newCount && <span className="wprm-home-pill wprm-home-pill-new">{ 1 === newCount ? __wprm( '1 new' ) : fill( __wprm( '%count% new' ), { count: newCount } ) }</span> }
            </div>
            <ul className={ `wprm-home-news${ all ? ' wprm-home-news-all' : '' }` } ref={ list }>
                {
                    shown.map( ( item, index ) => (
                        <li key={ index } className={ item.new ? 'wprm-home-news-new' : '' }>
                            <span className="wprm-home-news-meta">
                                { item.new && <span className="screen-reader-text">{ __wprm( 'new' ) }</span> }
                                { item.label && <span className={ `wprm-home-news-label wprm-home-news-label-${ item.label_key || 'other' }` }>{ item.label }</span> }
                                <time dateTime={ item.date }>{ item.date_formatted }</time>
                            </span>
                            { item.url
                                ? <a className="wprm-icon-link" href={ item.url } target="_blank" rel="noopener noreferrer">
                                    { item.title }
                                    <span className="dashicons dashicons-external" aria-hidden="true" />
                                </a>
                                : item.title }
                        </li>
                    ) )
                }
            </ul>
            {
                news.length > shown.length || all
                ? <div className="wprm-home-news-footer">
                    <button type="button" className="button-link wprm-icon-link" aria-expanded={ all } onClick={ () => setAll( ! all ) }>
                        { all ? __wprm( 'Show fewer' ) : __wprm( 'Show all news' ) }
                        <span className={ `dashicons dashicons-arrow-${ all ? 'up' : 'down' }-alt2` } aria-hidden="true" />
                    </button>
                </div>
                : null
            }
        </section>
    );
};

/**
 * Home after the start (mockup c5c).
 *
 * @param {Object} props
 * @param {Object} props.home    Home's data.
 * @param {Array}  props.news    News items.
 * @param {Object} props.actions What the buttons do (App.js).
 * @param {Array}  props.cards   Other cards for the side column: Analytics, the feedback request.
 * @return {JSX.Element}
 */
const Overview = ( { home, news, actions, cards } ) => (
    <div className="wprm-home-overview">
        <div className="wprm-home-overview-main">
            { home.checklist && <Checklist checklist={ home.checklist } actions={ actions } /> }
            <Recipes recipes={ home.recipes } urls={ home.urls } canManage={ home.user.can.manage } actions={ actions } />
            { cards.main }
            { home.user.can.manage && <ReaderActivity manage={ home.urls.manage } /> }
        </div>
        <div className="wprm-home-overview-side">
            { home.next && <Next next={ home.next } actions={ actions } /> }
            { home.improve && <Improve batch={ home.improve } actions={ actions } /> }
            { home.kitchen && <Kitchen kitchen={ home.kitchen } premium={ home.site.plans.premium } refresh={ actions.refresh } /> }
            <HelpCard home={ home } />
            <News news={ news } onSeen={ actions.newsSeen } />
            { cards.side }
        </div>
    </div>
);
export default Overview;
