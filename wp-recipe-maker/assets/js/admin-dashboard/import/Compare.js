import React, { useEffect, useRef, useState } from 'react';

import '../../../css/admin/dashboard/import.scss';
import Api from 'Shared/Api';
import { __wprm } from 'Shared/Translations';
import RequestFailureInline from 'Shared/RequestFailureInline';
import { parseJson } from 'Shared/RequestFailure';
import { SettingsSentence } from 'Shared/SettingsLink';
import SiteFrame from '../home/SiteFrame';

const NoticeText = ( { text, instruction } ) => (
    <>
        { text }
        { instruction && <> <SettingsSentence { ...instruction } newTab /></> }
    </>
);

/**
 * "Bring your recipes over" (mockup s-import): one of the person's own recipes from another
 * plugin, as it is now and as it would be in WP Recipe Maker, before anything changes.
 *
 * Everything shown comes from the importer in describe mode (WPRM_Onboarding_Import): nothing
 * is saved until "Convert this one recipe". "Review all" is the regular import screen.
 *
 * What is shown is what is converted: picking another recipe clears the comparison at once, and
 * "Convert this one recipe" waits until the picked recipe's description is the one on screen. It
 * sends the ID of that description. A failure belongs to the recipe that was tried.
 *
 * @param {Object}   props
 * @param {string}   props.uid    The importer.
 * @param {Function} props.onHome Back to Home.
 * @return {JSX.Element}
 */
const Compare = ( { uid, onHome, checksUrl } ) => {
    const [ source, setSource ] = useState( null );
    const [ failed, setFailed ] = useState( '' );
    const [ shown, setShown ] = useState( '' );
    // { id, answer } for the recipe it describes; answer false when it could not be read.
    const [ described, setDescribed ] = useState( null );
    const [ describing, setDescribing ] = useState( false );
    const [ converting, setConverting ] = useState( false );
    const [ converted, setConverted ] = useState( null );
    // { id, failure } of the recipe that was tried.
    const [ convertError, setConvertError ] = useState( null );
    const [ loadingMore, setLoadingMore ] = useState( false );
    const heading = useRef( null );

    const loadSource = ( keep = '' ) => {
        setFailed( '' );
        return Api.onboarding.getImportSource( uid ).then( ( answer ) => {
            if ( ! answer ) {
                setFailed( __wprm( 'The recipes could not be loaded. Reload the page to try again.' ) );
                return;
            }
            setSource( answer );
            const ids = answer.recipes.map( ( recipe ) => recipe.id );
            pick( ids.includes( keep ) ? keep : ( ids.length ? ids[0] : '' ) );
        } );
    };

    // Another recipe: the comparison of the one before goes at once.
    const pick = ( id ) => {
        setShown( id );
        setDescribed( ( now ) => ( now && now.id === id ? now : null ) );
    };

    useEffect( () => {
        loadSource();
        if ( heading.current ) {
            heading.current.focus();
        }
    }, [ uid ] );

    useEffect( () => {
        if ( ! shown ) {
            setDescribed( null );
            setDescribing( false );
            return;
        }
        let active = true;
        const id = shown;
        setDescribing( true );
        Api.onboarding.describeImport( uid, id ).then( ( answer ) => {
            if ( active ) {
                setDescribed( { id, answer: answer || false } );
                setDescribing( false );
            }
        } );
        return () => {
            active = false;
        };
    }, [ uid, shown ] );

    // The description on screen, only when it is the picked recipe's.
    const current = described && described.id === shown && ! describing ? described.answer : null;

    // Convert the recipe whose description is on screen, by its ID.
    const convert = ( id = described ? described.id : '' ) => {
        if ( ! id || ! current || id !== shown ) {
            return;
        }
        setConverting( true );
        setConvertError( null );
        Api.onboarding.convertImport( uid, id, {
            onFailure: ( failure ) => setConvertError( { id, failure } ),
        } ).then( ( answer ) => {
            setConverting( false );
            if ( answer && answer.recipeId ) {
                setConverted( answer );
            }
        } );
    };

    // "Show more": the next page of the picker, added to the list.
    const showMore = () => {
        setLoadingMore( true );
        Api.onboarding.getImportSource( uid, source.page + 1 ).then( ( answer ) => {
            setLoadingMore( false );
            if ( answer ) {
                setSource( {
                    ...answer,
                    recipes: [ ...source.recipes, ...answer.recipes ],
                    hidden: source.hidden + answer.hidden,
                } );
                // The first recipe this person may change, when the pages before had none.
                if ( ! shown && answer.recipes.length ) {
                    pick( answer.recipes[0].id );
                }
            }
        } );
    };

    const next = () => {
        setConverted( null );
        setDescribed( null );
        setConvertError( null );
        loadSource();
    };

    const editRecipe = ( recipeId ) => window.WPRM_Modal.open( 'recipe', { recipeId } );

    // A conversion that could not be confirmed (its lock was lost) names the recipe it wrote.
    const unconfirmed = ( failure ) => {
        if ( ! failure || 'wprm_import_unconfirmed' !== failure.code ) {
            return null;
        }
        const body = parseJson( failure.bodyText );
        const data = body && body.data && 'object' === typeof body.data ? body.data : {};
        return { message: failure.serverMessage, recipeId: parseInt( data.recipeId, 10 ) || 0 };
    };

    const name = source ? source.name : '';

    const header = (
        <div className="wprm-home-header wprm-import-compare-header">
            <div>
                <h1 ref={ heading } tabIndex="-1">{ __wprm( 'Bring your recipes over' ) }</h1>
                { name && <span className="wprm-import-compare-from">{ __wprm( 'from' ) } { name }</span> }
            </div>
            <div className="wprm-import-compare-header-links">
                <button type="button" className="button-link" onClick={ onHome }>{ __wprm( 'Back to Home' ) }</button>
                { source && <a href={ source.overviewUrl }>{ __wprm( 'Choose another source' ) }</a> }
            </div>
        </div>
    );

    if ( failed ) {
        return <div className="wprm-home wprm-import-compare">{ header }<p className="wprm-home-error" role="alert">{ failed }</p></div>;
    }
    if ( ! source ) {
        return <div className="wprm-home wprm-import-compare">{ header }<p className="wprm-home-muted" role="status">{ __wprm( 'Loading...' ) }</p></div>;
    }

    // Importers that cannot describe a recipe: the regular import screen, said plainly.
    if ( ! source.describable ) {
        return (
            <div className="wprm-home wprm-import-compare">
                { header }
                <div className="wprm-home-card wprm-import-compare-fallback">
                    <h2>{ __wprm( 'A side-by-side view is not available for this source yet' ) }</h2>
                    <p>{ __wprm( 'The import page lists your recipes and converts the ones you choose. Try one recipe first and look at it before you convert the rest.' ) }</p>
                    <a className="button button-primary" href={ source.importUrl }>{ __wprm( 'Go to the import page' ) }</a>
                </div>
            </div>
        );
    }

    const ratingNotice = converted && converted.ratingNotice && (
        <p><NoticeText text={ converted.ratingNotice } instruction={ converted.instruction } /> { converted.toolsUrl && <a href={ converted.toolsUrl }>{ __wprm( 'Open Tools' ) }</a> }</p>
    );

    if ( converted && converted.partial ) {
        // Saved as a recipe, but the card is not in its post: its own state, no second conversion.
        return (
            <div className="wprm-home wprm-import-compare">
                { header }
                <div className="wprm-home-card wprm-import-compare-done wprm-import-compare-partial" role="status">
                    <div className="wprm-home-eyebrow">{ __wprm( 'Partly done' ) }</div>
                    <h2>{ converted.name }</h2>
                    <p>{ converted.partial.message }</p>
                    { ratingNotice }
                    <div className="wprm-import-compare-actions">
                        <button type="button" className="button button-primary" onClick={ () => editRecipe( converted.recipeId ) }>{ __wprm( 'Edit the recipe' ) }</button>
                        <button type="button" className="button" onClick={ next }>{ __wprm( 'Look at another recipe' ) }</button>
                        { checksUrl && <a href={ checksUrl }>{ __wprm( 'Review published recipes in Manage' ) }</a> }
                        <a href={ converted.importOverviewUrl }>{ __wprm( 'Review all on the import page' ) }</a>
                    </div>
                </div>
            </div>
        );
    }

    if ( converted ) {
        const post = converted.posts && converted.posts.length ? converted.posts[0] : null;
        const trashed = converted.trashed && converted.trashed.length ? converted.trashed : [];
        let where = __wprm( 'It is a WP Recipe Maker recipe now. We could not find the post it is in. Where it was shown before, it still shows.' );
        if ( 1 === trashed.length ) {
            where = __wprm( 'It is a WP Recipe Maker recipe now. Its card replaced the old one in “%title%”, which is in the trash. It shows again when that post is restored.' ).replace( '%title%', trashed[0].title );
        } else if ( trashed.length ) {
            where = __wprm( 'It is a WP Recipe Maker recipe now. Its card replaced the old one in %titles%, which are in the trash. It shows again when one of those posts is restored.' ).replace( '%titles%', trashed.map( ( item ) => `“${ item.title }”` ).join( ', ' ) );
        }
        return (
            <div className="wprm-home wprm-import-compare">
                { header }
                <div className="wprm-home-card wprm-import-compare-done" role="status">
                    <div className="wprm-home-eyebrow wprm-home-eyebrow-good">{ __wprm( 'Converted' ) }</div>
                    <h2>{ converted.name }</h2>
                    <p>
                        {
                            ! post
                            ? where
                            : (
                                'end' === converted.place
                                ? __wprm( 'It is a WP Recipe Maker recipe now. Its page is a regular post with the card at the end, at a new address: set up a redirect from the old one.' )
                                : __wprm( 'It is a WP Recipe Maker recipe now, in the same place in its post.' )
                            )
                        }
                    </p>
                    { ratingNotice }
                    <div className="wprm-import-compare-actions">
                        { post && <a className="button button-primary" href={ post.url } target="_blank" rel="noopener noreferrer">{ 'end' === converted.place ? __wprm( 'See it at its new address' ) : __wprm( 'See it in its post' ) }</a> }
                        <button type="button" className="button" onClick={ () => editRecipe( converted.recipeId ) }>{ __wprm( 'Edit the recipe' ) }</button>
                        <button type="button" className="button" onClick={ next }>{ __wprm( 'Look at another recipe' ) }</button>
                        <a href={ converted.importOverviewUrl }>{ __wprm( 'Review all on the import page' ) }</a>
                    </div>
                </div>
            </div>
        );
    }

    const showMoreButton = source.more && <button type="button" className="button-link" onClick={ showMore } disabled={ loadingMore }>{ loadingMore ? __wprm( 'Loading...' ) : __wprm( 'Show more' ) }</button>;

    if ( ! source.recipes.length ) {
        // Nothing waiting: converted. Recipes waiting that this person may not change: say so,
        // and keep Show more when a later page may hold one they may change.
        const waiting = 0 < source.count;
        return (
            <div className="wprm-home wprm-import-compare">
                { header }
                <div className="wprm-home-card wprm-import-compare-fallback">
                    {
                        waiting
                        ? <>
                            <h2>{ __wprm( 'No recipes you may change here' ) }</h2>
                            <p>
                                {
                                    1 === source.count
                                    ? __wprm( '1 recipe is waiting, but you may not change it. Ask someone who manages this site.' )
                                    : __wprm( '%count% recipes are waiting, but you may not change them. Ask someone who manages this site.' ).replace( '%count%', source.count )
                                }
                            </p>
                            { showMoreButton && <p>{ __wprm( 'There are more recipes to look through.' ) } { showMoreButton }</p> }
                        </>
                        : <>
                            <h2>{ __wprm( 'No recipes left to bring over' ) }</h2>
                            <p>{ __wprm( 'Every recipe from this plugin is converted.' ) }</p>
                            <a className="button" href={ source.overviewUrl }>{ __wprm( 'Go to the import page' ) }</a>
                        </>
                    }
                </div>
            </div>
        );
    }

    const now = current ? current.now : null;
    const failedHere = convertError && convertError.id === shown ? convertError.failure : null;
    const notConfirmed = unconfirmed( failedHere );

    return (
        <div className="wprm-home wprm-import-compare">
            { header }
            <div className="wprm-home-card wprm-import-compare-count">
                <span className="wprm-import-compare-number">{ source.count }</span>
                <div>
                    <strong>{ 1 === source.count ? __wprm( 'recipe found that was made with' ) : __wprm( 'recipes found that were made with' ) } { name }</strong>
                    <span className="wprm-home-muted">{ __wprm( 'Nothing is changed yet. Look at one of your own recipes first.' ) }</span>
                </div>
                <div className="wprm-import-compare-pick">
                    <label>
                        <span>{ __wprm( 'Shown:' ) }</span>
                        <select value={ shown } onChange={ ( event ) => pick( event.target.value ) } disabled={ converting }>
                            { source.recipes.map( ( recipe ) => <option key={ recipe.id } value={ recipe.id }>{ recipe.name || `#${ recipe.id }` }</option> ) }
                        </select>
                    </label>
                    {
                        ( source.more || source.recipes.length < source.count )
                        &&
                        <span className="wprm-home-muted wprm-import-compare-showing">
                            { __wprm( 'Showing %shown% of %count%' ).replace( '%shown%', source.recipes.length ).replace( '%count%', source.count ) }
                            { source.hidden > 0 && <> · { __wprm( 'Recipes you may not change are left out.' ) }</> }
                            { showMoreButton && <> · { showMoreButton }</> }
                        </span>
                    }
                </div>
            </div>
            {
                described && described.id === shown && false === described.answer
                ?
                <p className="wprm-home-error" role="alert">{ __wprm( 'This recipe could not be read. Choose another one.' ) }</p>
                :
                <div className={ `wprm-import-compare-columns${ ! current ? ' wprm-import-compare-busy' : '' }` } aria-busy={ ! current }>
                    <section className="wprm-import-compare-now" aria-label={ `${ __wprm( 'Now' ) } · ${ name }` }>
                        <div className="wprm-home-eyebrow">{ __wprm( 'Now' ) } · { name }</div>
                        {
                            now
                            ?
                            <div className="wprm-import-compare-old">
                                <h3>{ now.name }</h3>
                                {
                                    ( now.meta.length > 0 || now.commentRatings > 0 || now.ratings )
                                    &&
                                    <p className="wprm-import-compare-old-meta">
                                        { [
                                            now.ratings ? `★ ${ now.ratings.average } · ${ now.ratings.count } ${ __wprm( 'ratings' ) }` : '',
                                            now.commentRatings > 0 ? `★ ${ now.commentRatings } ${ __wprm( 'ratings in comments' ) }` : '',
                                            ...now.meta,
                                        ].filter( Boolean ).join( ' · ' ) }
                                    </p>
                                }
                                { now.summary && <p>{ now.summary }</p> }
                                <h4>{ __wprm( 'Ingredients' ) }</h4>
                                { now.ingredients.map( ( group, index ) => (
                                    <React.Fragment key={ index }>
                                        { group.name && <h5>{ group.name }</h5> }
                                        <ul>{ group.items.map( ( item, itemIndex ) => <li key={ itemIndex }>{ item }</li> ) }</ul>
                                    </React.Fragment>
                                ) ) }
                                <h4>{ __wprm( 'Instructions' ) }</h4>
                                { now.instructions.map( ( group, index ) => (
                                    <React.Fragment key={ index }>
                                        { group.name && <h5>{ group.name }</h5> }
                                        <ol>{ group.items.map( ( item, itemIndex ) => <li key={ itemIndex }>{ item }</li> ) }</ol>
                                    </React.Fragment>
                                ) ) }
                                {
                                    now.notes
                                    &&
                                    <>
                                        <h4>{ __wprm( 'Notes' ) }</h4>
                                        <p>{ now.notes }</p>
                                    </>
                                }
                            </div>
                            :
                            <p className="wprm-home-muted" role="status">{ __wprm( 'Loading...' ) }</p>
                        }
                    </section>
                    <section className="wprm-import-compare-after" aria-label={ `${ __wprm( 'After' ) } · WP Recipe Maker` }>
                        <div className="wprm-home-eyebrow">{ __wprm( 'After' ) } · WP Recipe Maker</div>
                        {
                            current
                            &&
                            <SiteFrame
                                key={ current.previewUrl }
                                src={ current.previewUrl }
                                address={ current.posts.length ? current.posts[0].url : '' }
                                title={ __wprm( 'The recipe in WP Recipe Maker' ) }
                                width={ 900 }
                                height={ 1100 }
                            />
                        }
                    </section>
                    <section className="wprm-import-compare-comes" aria-label={ __wprm( 'What comes along' ) }>
                        <div className="wprm-home-eyebrow">{ __wprm( 'What comes along' ) }</div>
                        {
                            current
                            &&
                            <ul className="wprm-home-card wprm-import-compare-checks">
                                { current.comes.map( ( row, index ) => (
                                    <li key={ index } className={ `wprm-import-compare-check-${ row.state }` }>
                                        <span className="screen-reader-text">{ 'ok' === row.state ? __wprm( 'Comes along:' ) : __wprm( 'Needs a look:' ) } </span>
                                        <strong>{ row.title }</strong>
                                        { row.text && <span><NoticeText text={ row.text } instruction={ row.instruction } /></span> }
                                        { row.link && <a href={ row.link.url } target="_blank" rel="noopener noreferrer">{ row.link.label }</a> }
                                    </li>
                                ) ) }
                            </ul>
                        }
                    </section>
                </div>
            }
            <div className="wprm-import-compare-actions">
                <button type="button" className="button button-primary button-hero" onClick={ () => convert( described ? described.id : '' ) } disabled={ ! current || converting }>
                    { converting ? __wprm( 'Converting...' ) : __wprm( 'Convert this one recipe' ) }
                </button>
                <a className="button button-hero" href={ source.importUrl }>
                    { __wprm( 'Review all' ) } { source.count }…
                </a>
                <span className="wprm-home-muted">
                    { __wprm( 'After converting, the recipe is no longer in the other plugin. Make a backup first if you want a way back.' ) }
                </span>
            </div>
            {
                notConfirmed
                ? <div className="wprm-request-failure-status" role="alert">
                    <strong>{ notConfirmed.message }</strong>
                    { 0 < notConfirmed.recipeId && <> <button type="button" className="button-link" onClick={ () => editRecipe( notConfirmed.recipeId ) }>{ __wprm( 'Look at the recipe' ) }</button></> }
                </div>
                : failedHere && <RequestFailureInline failure={ failedHere } lead={ __wprm( 'Not converted: %reason%' ) } onRetry={ () => convert( convertError.id ) } />
            }
        </div>
    );
};
export default Compare;
