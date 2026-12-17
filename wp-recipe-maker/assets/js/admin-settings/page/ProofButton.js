import React, { useEffect, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';
import RequestFailureInline from 'Shared/RequestFailureInline';

import Api from './api';
import { usePage } from './context';
import { PROOF_IDS, RECIPES } from './data';
import Combobox from './Combobox';
import Dialog from './Dialog';

/**
 * The proof runs in a sandbox without the site's origin, where the print page's scripts cannot
 * use localStorage (they remember the reader's print options there). Give them one that only
 * lives as long as the frame, so the controls on the page keep working.
 */
const STORAGE_SHIM = '<script>(function(){try{window.localStorage;}catch(e){var d={};var s={getItem:function(k){return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null;},setItem:function(k,v){d[k]=String(v);},removeItem:function(k){delete d[k];},clear:function(){d={};},key:function(i){return Object.keys(d)[i]||null;}};Object.defineProperty(s,"length",{get:function(){return Object.keys(d).length;}});try{Object.defineProperty(window,"localStorage",{value:s,configurable:true});}catch(f){}}})();</script>';

/**
 * The print page with the storage shim as the first thing in its head.
 *
 * @param {string} html Print page.
 * @return {string}
 */
const withStorage = ( html ) => ( /<head[^>]*>/i.test( html ) ? html.replace( /<head[^>]*>/i, ( head ) => head + STORAGE_SHIM ) : STORAGE_SHIM + html );

/**
 * The unsaved edits the proof uses: only print settings (the Print Version and PDF Download
 * chapters, and the print CSS of Custom Style), as the server allows.
 *
 * @param {Object} edits Unsaved edits.
 * @return {Object} { used, other }
 */
export const proofEdits = ( edits ) => {
    const used = {};
    let other = 0;
    Object.keys( edits ).forEach( ( id ) => {
        if ( PROOF_IDS.has( id ) ) {
            used[ id ] = edits[ id ];
        } else {
            other++;
        }
    } );
    return { used, other };
};

const recipeOption = ( item ) => ( { value: String( item.id ), label: item.name || `#${ item.id }`, recipe: item } );
const INITIAL_RECIPES = RECIPES.map( recipeOption );

/**
 * Pick a recipe: one searchable dropdown with the recent ones, or the ones that match what you
 * type (searched on the server).
 *
 * @param {Object}   props
 * @param {string}   props.id       Id of the control.
 * @param {Object}   props.recipe   The recipe chosen now ({ id: 0 } for none).
 * @param {Function} props.onChange Called with the recipe picked.
 */
export const RecipePicker = ( { id, recipe, onChange } ) => {
    const load = ( words ) => {
        let failed = false;
        return Api.recipes( words, { onFailure: ( result ) => {
            failed = result || true;
        } } ).then( ( result ) => {
            if ( failed || ! result || ! Array.isArray( result.recipes ) ) {
                return { failure: failed || true };
            }
            return { options: result.recipes.map( recipeOption ) };
        } );
    };

    // The recipe chosen now stays in the first choices, also when it is not a recent one.
    const shape = ( list, searching ) => ( searching || ! recipe.id || list.some( ( option ) => option.value === String( recipe.id ) ) ? list : [ recipeOption( recipe ), ...list ] );

    return (
        <div className="wprm-sp-proof-recipe">
            <label htmlFor={ id }>{ __wprm( 'Recipe' ) }</label>
            <Combobox
                id={ id }
                selected={ recipe.id ? String( recipe.id ) : '' }
                selectedLabel={ recipe.id ? recipe.name || `#${ recipe.id }` : '' }
                placeholder={ __wprm( 'Find a recipe' ) }
                load={ load }
                initialOptions={ INITIAL_RECIPES }
                shape={ shape }
                onChoose={ ( value, option ) => onChange( option.recipe ) }
                listLabel={ __wprm( 'Recipe' ) }
            />
        </div>
    );
};

/**
 * The print proof (pick 5B, section 3.10): the print page of one of your recipes, saved or with
 * your unsaved print edits, rendered for you only and shown in a frame. It never gets a public
 * address; "Open the real print page" opens the saved one.
 */
const ProofSheet = ( { onClose } ) => {
    const { edits, details } = usePage();
    const { used, other } = proofEdits( edits );
    const hasEdits = 0 < Object.keys( used ).length;
    const [ mode, setMode ] = useState( hasEdits ? 'edits' : 'saved' );
    const [ recipe, setRecipe ] = useState( RECIPES.length ? RECIPES[ 0 ] : { id: 0 } );
    const [ html, setHtml ] = useState( null );
    const [ failure, setFailure ] = useState( false );
    const latest = useRef( 0 );
    const sent = 'edits' === mode ? used : {};
    const sentKey = JSON.stringify( sent );

    const load = () => {
        if ( ! recipe.id ) {
            return;
        }
        const request = ++latest.current;
        setHtml( null );
        setFailure( false );
        Api.proof( recipe.id, sent, { onFailure: ( result ) => {
            if ( request === latest.current ) {
                setFailure( result );
            }
        } } ).then( ( result ) => {
            // A slower, older request never replaces the page of a newer one.
            if ( request === latest.current && result && 'string' === typeof result.html ) {
                setHtml( result.html );
            }
        } );
    };
    useEffect( load, [ recipe.id, mode, sentKey ] );

    const changed = Object.keys( used ).map( ( id ) => ( details[ id ] ? details[ id ].name || id : id ) );
    let diff = __wprm( 'The print page as readers get it now.' );
    if ( 'edits' === mode && hasEdits ) {
        diff = __wprm( 'Differs from the saved page in: %list%.' ).replace( '%list%', changed.slice( 0, 6 ).join( ', ' ) + ( 6 < changed.length ? ` ${ __wprm( 'and %count% more' ).replace( '%count%', changed.length - 6 ) }` : '' ) );
    }
    const otherText = 0 < other
        ? ( 1 === other ? __wprm( '1 other unsaved change is not about printing, so it is not used here.' ) : __wprm( '%count% other unsaved changes are not about printing, so they are not used here.' ).replace( '%count%', other ) )
        : '';

    return (
        <Dialog id="proof" title={ __wprm( 'Print page proof' ) } onClose={ onClose } variant="sheet" className="wprm-sp-proof">
            <div className="wprm-sp-proof-bar">
                <div className="wprm-sp-segmented" role="radiogroup" aria-label={ __wprm( 'Which settings' ) }>
                    <label className={ 'saved' === mode ? 'is-on' : '' }><input type="radio" name="wprm-sp-proof-mode" checked={ 'saved' === mode } onChange={ () => setMode( 'saved' ) } /> { __wprm( 'Saved' ) }</label>
                    <label className={ 'edits' === mode ? 'is-on' : '' }><input type="radio" name="wprm-sp-proof-mode" checked={ 'edits' === mode } disabled={ ! hasEdits } onChange={ () => setMode( 'edits' ) } /> { __wprm( 'With your edits' ) }</label>
                </div>
                <RecipePicker id="wprm-sp-proof-recipe" recipe={ recipe } onChange={ setRecipe } />
                {
                    recipe.print_url
                    && <a className="wprm-sp-proof-real" href={ recipe.print_url } target="_blank" rel="noopener noreferrer">{ __wprm( 'Open the real print page' ) }</a>
                }
            </div>
            <p className="wprm-sp-muted wprm-sp-proof-diff" aria-live="polite">
                { diff }
                { otherText && <> { otherText }</> }
            </p>
            { ! recipe.id && <p>{ __wprm( 'Add a recipe to see the print page.' ) }</p> }
            { failure && <RequestFailureInline failure={ failure } onRetry={ load } /> }
            { !! recipe.id && ! failure && null === html && <p>{ __wprm( 'Loading…' ) }</p> }
            {
                null !== html
                && <iframe
                    className="wprm-sp-proof-frame"
                    title={ __wprm( 'Print page of the recipe' ) }
                    srcDoc={ withStorage( html ) }
                    sandbox="allow-scripts"
                />
            }
        </Dialog>
    );
};

const ProofButton = () => {
    const { setDialog, edits } = usePage();
    const count = Object.keys( edits ).length;
    return (
        <div className="wprm-sp-proof-open">
            <button type="button" className="button button-compact" onClick={ () => setDialog( { render: ( close ) => <ProofSheet onClose={ close } /> } ) }>
                { __wprm( 'See the print page' ) }
            </button>
            <span className="wprm-sp-muted">{ count ? __wprm( 'Compare the saved page with your unsaved edits.' ) : __wprm( 'With one of your recipes, for you only.' ) }</span>
        </div>
    );
};

export default ProofButton;
