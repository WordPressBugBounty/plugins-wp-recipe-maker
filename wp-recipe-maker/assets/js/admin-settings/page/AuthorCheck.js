import React, { useEffect, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';
import RequestFailureInline from 'Shared/RequestFailureInline';

import Api from './api';
import { usePage } from './context';
import { AUTHOR_CHECK_IDS, RECIPES } from './data';
import { RecipePicker } from './ProofButton';

/**
 * "Check a recipe" (B3): where one recipe gets the author its card shows, under the author
 * settings of Recipe Editing. The server renders the byline with the author shortcode and says
 * where the name comes from (WPRM_Settings_Author_Check), saved and with the unsaved author
 * settings. It loads when it comes into view, not with the page.
 */

/**
 * The unsaved edits the check uses: only the author settings.
 *
 * @param {Object} edits Unsaved edits.
 * @return {Object}
 */
export const authorEdits = ( edits ) => {
    const used = {};
    Object.keys( edits ).forEach( ( id ) => {
        if ( AUTHOR_CHECK_IDS.includes( id ) ) {
            used[ id ] = edits[ id ];
        }
    } );
    return used;
};

const Result = ( { result, recipe, title } ) => {
    const { navigate } = usePage();
    const details = [];
    if ( result.shown ) {
        details.push( result.link ? ( result.new_tab ? __wprm( 'Links to %url% in a new tab' ) : __wprm( 'Links to %url%' ) ).replace( '%url%', result.link ) : __wprm( 'No link' ) );
        if ( result.image ) {
            details.push( __wprm( 'With a picture' ) );
        }
    }
    return (
        <div className="wprm-sp-author-result">
            { title && <div className="wprm-sp-author-title">{ title }</div> }
            {
                // The shortcode's own output, cleaned on the server; links in it do nothing here.
                // Without an author the line below says so.
                result.shown
                && <div className="wprm-sp-author-byline">
                    <span className="wprm-sp-preview-text" inert="" dangerouslySetInnerHTML={ { __html: result.html } } />
                </div>
            }
            { 0 < details.length && <div className="wprm-sp-author-details">{ details.join( ' · ' ) }</div> }
            <p className="wprm-sp-author-source">{ result.text }</p>
            <p className="wprm-sp-author-change">
                {
                    'recipe' === result.change
                    ? <>
                        { __wprm( 'This is set in the recipe.' ) }
                        { ' ' }
                        <a href={ recipe.edit_url } target="_blank" rel="noopener noreferrer">{ __wprm( 'Edit this recipe' ) }<span className="screen-reader-text"> { __wprm( '(opens in a new tab)' ) }</span></a>
                    </>
                    : <>
                        { __wprm( 'This comes from the settings above.' ) }
                        { ' ' }
                        <button type="button" className="button-link" onClick={ () => navigate( { view: 'chapter', chapter: 'recipe-editing', setting: 'recipe_author_display_default' } ) }>{ __wprm( 'Go to Default Author' ) }</button>
                    </>
                }
            </p>
        </div>
    );
};

const AuthorCheck = () => {
    const { edits, saved } = usePage();
    const used = authorEdits( edits );
    const usedKey = JSON.stringify( used );
    // The saved author settings: after a save the saved card is asked again.
    const savedKey = JSON.stringify( AUTHOR_CHECK_IDS.map( ( id ) => ( saved ? saved[ id ] : undefined ) ) );
    const [ visible, setVisible ] = useState( false );
    const [ recipe, setRecipe ] = useState( { id: 0 } );
    const [ answer, setAnswer ] = useState( null );
    const [ failure, setFailure ] = useState( false );
    const [ empty, setEmpty ] = useState( false );
    const [ attempt, setAttempt ] = useState( 0 );
    const root = useRef( null );
    const latest = useRef( 0 );
    const loadedKey = useRef( '' );

    useEffect( () => {
        if ( visible || ! root.current ) {
            return undefined;
        }
        if ( 'undefined' === typeof IntersectionObserver ) {
            setVisible( true );
            return undefined;
        }
        const observer = new IntersectionObserver( ( entries ) => {
            if ( entries.some( ( entry ) => entry.isIntersecting ) ) {
                observer.disconnect();
                setVisible( true );
            }
        } );
        observer.observe( root.current );
        return () => observer.disconnect();
    }, [ visible ] );

    const keyFor = ( id ) => `${ id }|${ usedKey }|${ savedKey }`;

    const load = () => {
        const key = keyFor( recipe.id );
        // Whatever is still on its way was asked for another recipe or other edits (also edits
        // that were undone since): its answer is never shown.
        const request = ++latest.current;
        if ( ! visible || key === loadedKey.current ) {
            return undefined;
        }
        setFailure( false );
        setEmpty( false );
        const timer = window.setTimeout( () => {
            Api.authorCheck( recipe.id, used, {
                suppressErrorCodes: [ 'wprm_settings_author_check_recipe' ],
                returnSuppressedError: true,
                onFailure: ( result ) => {
                    if ( request === latest.current ) {
                        setFailure( result );
                    }
                },
            } ).then( ( result ) => {
                // An older answer never replaces a newer one.
                if ( request !== latest.current || ! result ) {
                    return;
                }
                if ( result.suppressedErrorCode ) {
                    setEmpty( true );
                    return;
                }
                if ( result.recipe ) {
                    const answered = keyFor( result.recipe.id );
                    loadedKey.current = answered;
                    if ( result.recipe.id !== recipe.id ) {
                        setRecipe( ( current ) => ( { ...current, ...result.recipe } ) );
                    }
                    setAnswer( { ...result, key: answered } );
                }
            } );
        }, answer ? 400 : 0 );
        return () => window.clearTimeout( timer );
    };
    useEffect( load, [ visible, recipe.id, usedKey, savedKey, attempt ] );

    // Only the answer for this recipe with these edits and these saved settings.
    const current = answer && answer.recipe && answer.recipe.id === recipe.id && keyFor( recipe.id ) === answer.key ? answer : null;

    return (
        <div className="wprm-sp-preview wprm-sp-author-check" ref={ root } role="group" aria-labelledby="wprm-sp-author-check-label">
            <span className="wprm-sp-preview-label" id="wprm-sp-author-check-label">{ __wprm( 'Check a recipe' ) }</span>
            <p className="wprm-sp-muted wprm-sp-author-intro">{ __wprm( 'Where a recipe gets the author its card shows.' ) }</p>
            <RecipePicker id="wprm-sp-author-recipe" recipe={ recipe } onChange={ ( picked ) => {
                loadedKey.current = '';
                setRecipe( picked );
            } } />
            <div aria-live="polite">
                {
                    empty
                    && <p>
                        {
                            RECIPES.length
                            ? __wprm( 'There is no published recipe to start with. Choose a recipe above to check it.' )
                            : __wprm( 'Add a recipe to check where its author comes from.' )
                        }
                    </p>
                }
                { failure && <RequestFailureInline failure={ failure } onRetry={ () => {
                    loadedKey.current = '';
                    setAttempt( ( count ) => count + 1 );
                } } /> }
                { ! failure && ! empty && ! current && <p className="wprm-sp-muted">{ __wprm( 'Loading…' ) }</p> }
                {
                    ! failure && current
                    && <div className={ `wprm-sp-author-results${ current.edits ? ' has-edits' : '' }` }>
                        <Result result={ current.saved } recipe={ current.recipe } title={ current.edits ? __wprm( 'Saved' ) : '' } />
                        { current.edits && <Result result={ current.edits } recipe={ current.recipe } title={ __wprm( 'With your edits' ) } /> }
                    </div>
                }
            </div>
            <p className="wprm-sp-muted wprm-sp-preview-note">{ __wprm( 'Your recipe template decides whether the card shows the author at all, and with or without a picture.' ) }</p>
        </div>
    );
};

/**
 * The check for a section: under the author settings of Recipe Editing.
 *
 * @param {Object} section Built section.
 * @return {Function|null}
 */
export const getSectionCheck = ( section ) => ( section.rows.some( ( row ) => 'recipe_author_display_default' === row.id && ! row.fromCatalog ) ? AuthorCheck : null );

export default AuthorCheck;
