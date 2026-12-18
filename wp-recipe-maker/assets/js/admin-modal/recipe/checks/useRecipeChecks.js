import { useEffect, useRef, useState } from 'react';

import Api from 'Shared/Api';
import { withoutDisplayCaches } from '../editing/display-cache';

export const CHECK_DELAY = 1500;

const areRecipesEqual = ( a, b ) => {
    if ( a === b ) {
        return true;
    }
    if ( ! a || ! b || 'object' !== typeof a || 'object' !== typeof b ) {
        return false;
    }
    if ( 'undefined' !== typeof window && window.lodash && 'function' === typeof window.lodash.isEqual ) {
        return window.lodash.isEqual( a, b );
    }
    return JSON.stringify( a ) === JSON.stringify( b );
};

// A background lookup can replace the editor's recipe without changing any saved fields.
export const sameRecipeData = ( a, b ) => a === b || areRecipesEqual( withoutDisplayCaches( a ), withoutDisplayCaches( b ) );

/**
 * The server's Recipe checks for the recipe in the editor (docs/plans/archive/20.0.0-recipe-modal.md,
 * section 9.2): 1.5s after the last change, while enabled and not saving. A newer change
 * cancels the request in flight, and a late answer never replaces a newer one.
 *
 * Display caches looked up for the editor (`globalLink`, `affiliate`, `product: false`) are
 * stripped before comparing so background lookups never cancel or re-trigger server checks.
 *
 * @param {Object}  recipe          Recipe as it is in the editor.
 * @param {Object}  options
 * @param {boolean} options.enabled Whether to check: the panel is open or the badge may show.
 * @param {boolean} options.saving  Whether the recipe is being saved.
 * @return {Object} { issues, notChecked, checked }.
 */
const useRecipeChecks = ( recipe, { enabled, saving } ) => {
    const [ result, setResult ] = useState( { issues: [], notChecked: [], checked: false } );
    const generation = useRef( 0 );

    // Only track real recipe data changes while checks are enabled.
    // Track the last seen stripped object separately from stableRecipeRef so that after a
    // display-cache lookup produces an equal stripped copy, later renders skip deep equality.
    const strippedRecipe = enabled ? withoutDisplayCaches( recipe ) : null;
    const stableRecipeRef = useRef( strippedRecipe );
    const lastSeenStrippedRef = useRef( strippedRecipe );

    if ( strippedRecipe !== lastSeenStrippedRef.current ) {
        lastSeenStrippedRef.current = strippedRecipe;
        if ( strippedRecipe !== stableRecipeRef.current && ! areRecipesEqual( strippedRecipe, stableRecipeRef.current ) ) {
            stableRecipeRef.current = strippedRecipe;
        }
    }
    const checkedRecipe = stableRecipeRef.current;

    useEffect( () => {
        if ( ! enabled || saving || ! checkedRecipe || ! Api.modal || 'function' !== typeof Api.modal.checkRecipe ) {
            return undefined;
        }

        generation.current++;
        const current = generation.current;
        const controller = 'undefined' !== typeof window && 'undefined' !== typeof window.AbortController ? new window.AbortController() : null;

        const timer = setTimeout( () => {
            Api.modal.checkRecipe( checkedRecipe, controller ? { signal: controller.signal } : {} ).then( ( data ) => {
                if ( current !== generation.current || ! data ) {
                    return;
                }

                setResult( {
                    issues: Array.isArray( data.issues ) ? data.issues : [],
                    notChecked: Array.isArray( data.not_checked ) ? data.not_checked : [],
                    checked: true,
                } );
            } );
        }, CHECK_DELAY );

        return () => {
            clearTimeout( timer );
            if ( controller ) {
                controller.abort();
            }
        };
    }, [ checkedRecipe, enabled, saving ] );

    return result;
};

export default useRecipeChecks;
