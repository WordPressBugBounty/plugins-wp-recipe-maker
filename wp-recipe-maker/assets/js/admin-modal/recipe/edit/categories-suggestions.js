import ApiWrapper from 'Shared/ApiWrapper';
import { __wprm } from 'Shared/Translations';

import { getTermStore } from '../../fields/FieldTerms/store';
import { isNewTerm, sameName, termForName, termKey, termName } from '../../fields/FieldTerms/terms';

/**
 * Tags the AI suggests for the recipe being edited
 * (docs/plans/archive/20.0.0-recipe-modal-categories.md). The header of Categories asks for them and its rows show them, so they are
 * kept here, outside both.
 */

const MAX_POPULAR_TERMS_PER_CATEGORY = 10;
const IDLE = { status: 'idle', suggestions: {} };

let state = IDLE;
let request = 0;
const listeners = new Set();

const set = ( next ) => {
    state = next;
    listeners.forEach( ( listener ) => listener() );
};

export const subscribeToSuggestions = ( listener ) => {
    listeners.add( listener );
    return () => listeners.delete( listener );
};
export const getSuggestions = () => state;
export const clearSuggestions = () => {
    request++;
    set( IDLE );
};

/** The recipe's terms of a taxonomy, with the names the editor knows them by. */
const currentTerms = ( key, tags ) => ( ( tags || {} )[ key ] || [] )
    .filter( Boolean )
    .map( ( term ) => isNewTerm( term ) ? term : ( getTermStore( key ).get( term.term_id ) || term ) );

/**
 * Suggestions the recipe doesn't have yet, as terms, per taxonomy.
 *
 * @param {Object} suggestions Suggested names per taxonomy.
 * @param {Object} tags        The recipe's terms per taxonomy.
 * @return {Object} Terms per taxonomy; taxonomies without any are left out.
 */
export const openSuggestions = ( suggestions, tags ) => {
    const open = {};

    Object.keys( suggestions || {} ).forEach( ( key ) => {
        const category = ( wprm_admin_modal.categories || {} )[ key ];

        if ( ! category ) {
            return;
        }

        const current = currentTerms( key, tags );
        const chosen = current.map( termKey );
        const terms = [];

        ( suggestions[ key ] || [] ).forEach( ( name ) => {
            const term = termForName( [ ...getTermStore( key ).all(), ...current ], name, false !== category.creatable );

            if ( term && ! chosen.includes( termKey( term ) ) && ! terms.some( ( other ) => termKey( other ) === termKey( term ) ) ) {
                terms.push( term );
            }
        } );

        if ( terms.length ) {
            open[ key ] = terms;
        }
    } );

    return open;
};

/**
 * Ask the AI for tags.
 *
 * @param {Object} recipe Recipe as it is in the editor.
 * @return {Promise} Resolves with an error message, or false when there are suggestions.
 */
export const requestSuggestions = ( recipe ) => {
    const mine = ++request;
    const tags = recipe.tags || {};
    const categories = Object.keys( wprm_admin_modal.categories ).map( ( key ) => ( {
        key,
        name: wprm_admin_modal.categories[ key ].label || key,
    } ) );

    // What the recipe has, and what the site uses most: the AI prefers terms that exist.
    const existingTerms = {};
    const popularTerms = {};
    categories.forEach( ( { key } ) => {
        const names = currentTerms( key, tags ).map( termName ).filter( Boolean );

        if ( names.length ) {
            existingTerms[ key ] = names;
        }
        if ( 'suitablefordiet' !== key ) {
            const popular = getTermStore( key ).all().map( termName ).filter( ( name ) => name && ! names.some( ( other ) => sameName( other, name ) ) ).slice( 0, MAX_POPULAR_TERMS_PER_CATEGORY );

            if ( popular.length ) {
                popularTerms[ key ] = popular;
            }
        }
    } );

    const data = { recipe, categories };
    if ( Object.keys( existingTerms ).length ) {
        data.existingTerms = existingTerms;
    }
    if ( Object.keys( popularTerms ).length ) {
        data.popularTerms = popularTerms;
    }

    set( { status: 'loading', suggestions: {} } );

    const failed = ( message ) => {
        if ( mine === request ) {
            set( IDLE );
        }
        return mine === request ? message : false;
    };

    return ApiWrapper.call( `${ wprm_admin.endpoints.modal }/ai-suggest-tags`, 'POST', data ).then( ( response ) => {
        if ( mine !== request ) {
            return false;
        }
        if ( false === response ) {
            // The request's own message has said what went wrong.
            set( IDLE );
            return false;
        }
        if ( ! response || ! response.success || ! response.suggestions ) {
            return failed( ( response && response.error ) || __wprm( 'Failed to get AI suggestions. Please try again.' ) );
        }

        const suggestions = {};
        Object.keys( response.suggestions ).forEach( ( key ) => {
            suggestions[ key ] = ( response.suggestions[ key ] || [] ).map( ( name ) => String( name || '' ).trim() ).filter( Boolean );
        } );

        set( { status: 'ready', suggestions } );
        return false;
    } ).catch( () => failed( __wprm( 'An error occurred while fetching suggestions. Please try again.' ) ) );
};
