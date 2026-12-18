import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import Api from 'Shared/Api';
import { parseNutritionServings } from 'Shared/nutrition';
import { settingsUrl } from 'Shared/SettingsLink';
const { hooks } = WPRecipeMakerAdmin['wp-recipe-maker/dist/shared'];

import { getCalculatedNutrients, getShownServingsUnit, openNutritionCalculation } from '../edit/RecipeNutrition';
import useRecipeChecks, { sameRecipeData } from './useRecipeChecks';
import { getClientIssues, mergeIssues } from './client-checks';
import { getNutritionChanges, getNutritionState } from './nutrition-changes';
import { getChangedValueCards } from './changed-cards';
import {
    filterGoogleIssues,
    getMissingSiteChecks,
    getSiteCheckItems,
    isDefaultSiteChecks,
    normalizeSiteChecks,
    pruneSiteChecks,
    setCheckAside,
} from './site-checks';
import { getSiteCheckRows } from './site-check-rows';
import { SETTINGS_TARGETS } from './settings-targets';

const EMPTY_ARRAY = [];

/**
 * What the nutrition card shows with a stored calculation (docs/plans/archive/nutrition-calculation.md,
 * stage 3, checks.png): "working" while the new numbers are worked out, then old and new for the
 * main facts and the values that are kept, or why there are no numbers yet.
 *
 * @param {Object} options
 * @return {Object} The card's progress, attention, numbers and actions.
 */
const getStoredCardFields = ( { storedCheck, resolved, updating, recipe, definitions, nutritionCheck, onOpen, onUpdate, onRetry } ) => {
    // While "Update the facts" runs the card is busy: nothing else in it can be used, and the calculation
    // isn't offered (it would open on facts that are about to change).
    const busy = !! ( updating && updating.busy );
    const open = busy ? null : { id: 'open', label: __wprm( 'Open the calculation' ), onSelect: onOpen, kind: 'link' };
    const actions = ( ...list ) => list.filter( Boolean );

    let card = null;
    if ( resolved && resolved.done ) {
        try {
            card = nutritionCheck.getCard( recipe, resolved.result );
        } catch ( error ) {
            card = null;
        }
    }

    // Working, or an answer from before the site remembered something new: worked out again.
    if ( ! resolved || ! resolved.done || ( card && card.stale ) ) {
        let text = __wprm( 'Working out the new numbers…' );
        if ( 1 === storedCheck.lookups ) {
            text = __wprm( 'Working out the new numbers: looking up 1 ingredient' );
        } else if ( 1 < storedCheck.lookups ) {
            text = formatText( __wprm( 'Working out the new numbers: looking up %count% ingredients' ), { count: storedCheck.lookups } );
        }
        return { progress: { text }, announce: text, actions: actions( open ), dismissDisabled: busy };
    }

    // A request that failed or didn't end in time: nothing to show, but it can be tried again.
    if ( ! card || card.failed ) {
        const text = __wprm( "The new numbers couldn't be worked out." );
        return {
            attention: { text },
            announce: text,
            actions: actions( { id: 'retry', label: __wprm( 'Try again' ), onSelect: onRetry, disabled: busy }, open ),
            dismissDisabled: busy,
        };
    }

    if ( card.look ) {
        const count = 1 === card.look.count
            ? __wprm( 'No new numbers yet: 1 ingredient needs a look.' )
            : formatText( __wprm( 'No new numbers yet: %count% ingredients need a look.' ), { count: card.look.count } );
        const text = [ count, card.look.text ].filter( Boolean ).join( ' ' );
        return { attention: { text }, announce: text, actions: actions( open && { ...open, kind: 'button' } ), dismissDisabled: busy };
    }

    // No ingredient is counted: no new numbers, and nothing to update the facts with.
    if ( card.none ) {
        return { attention: { text: card.none.text }, announce: card.none.text, actions: actions( open && { ...open, kind: 'button' } ), dismissDisabled: busy };
    }

    const unitOf = ( nutrient ) => definitions[ nutrient ] && definitions[ nutrient ].unit ? definitions[ nutrient ].unit : '';
    const labelOf = ( nutrient ) => definitions[ nutrient ] ? `${ definitions[ nutrient ].label }` : nutrient;
    const perServing = parseNutritionServings( recipe.servings_nutrition ) || 0 < parseFloat( recipe.servings );
    const error = updating && updating.error ? __wprm( "The facts couldn't be updated. Try again." ) : '';

    return {
        numbers: {
            label: perServing ? __wprm( 'Per serving, with these changes' ) : __wprm( 'With these changes' ),
            items: ( card.numbers || [] ).map( ( item ) => ( {
                id: item.nutrient,
                from: item.from,
                to: item.to,
                unit: unitOf( item.nutrient ),
                name: 'calories' === item.nutrient ? '' : labelOf( item.nutrient ).toLowerCase(),
            } ) ),
            notes: ( card.kept || [] ).map( ( item ) => ( {
                id: item.nutrient,
                tag: __wprm( 'typed in' ),
                text: '' === item.value
                    ? formatText( __wprm( '%name% stays empty' ), { name: labelOf( item.nutrient ) } )
                    : formatText( __wprm( '%name% stays %value%' ), { name: labelOf( item.nutrient ), value: [ item.value, unitOf( item.nutrient ) ].filter( Boolean ).join( ' ' ) } ),
            } ) ),
        },
        attention: error ? { text: error } : null,
        announce: error || ( busy ? __wprm( 'Updating the facts…' ) : __wprm( 'The new numbers are ready.' ) ),
        actions: actions(
            { id: 'update', label: busy ? __wprm( 'Updating the facts…' ) : __wprm( 'Update the facts' ), onSelect: onUpdate, disabled: busy },
            open
        ),
        dismissDisabled: busy,
    };
};

/**
 * Recipe checks state: site checks, Google checks (client + server), nutrition freshness
 * card, changed value cards, rail markers, and the pre-save nutrition guard
 * (docs/plans/archive/20.0.0-recipe-modal.md, section 9.2 and section 20, item 26).
 *
 * All derived arrays/counts are memoized so scroll or unrelated shell UI updates don't
 * recompute filters, cards, or markers.
 *
 * @param {Object} options
 * @return {Object} Checks state, derived issues/badges/markers, and handlers.
 */
const useRecipeChecksState = ( {
    recipe,
    snapshot,
    registry,
    resolved,
    config,
    checksShown,
    loadingRecipe,
    savingChanges,
    onNutritionWriting,
    nutritionBaseline,
    onNutritionBaselineChange,
    onRecipeChange,
    openSecondaryModal,
    rightPanel,
    setRightPanel,
    docked,
    setUpgradesOpen,
    scrollToTarget,
    setNotice,
} ) => {
    const [ checksOpened, setChecksOpened ] = useState( 'checks' === rightPanel );
    const [ siteChecksOpen, setSiteChecksOpen ] = useState( false );

    // On a new recipe the badge waits for the first save or for the panel to be opened once,
    // so fields the user hasn't reached aren't flagged.
    const badgeAllowed = !! recipe.id || checksOpened;

    // What this site checks: fields it expects on every recipe, and whether Google's
    // recipe results are checked at all. Rows follow the registry, so they exist only for
    // what this site and recipe have.
    const [ siteChecks, setSiteChecks ] = useState( () => normalizeSiteChecks( config.modal.site_checks ) );
    const siteCheckRows = useMemo( () => getSiteCheckRows( { sections: registry.sections, config, recipe: snapshot } ), [ registry, config, snapshot ] );
    const siteCheckItems = useMemo( () => getSiteCheckItems( recipe, siteCheckRows, siteChecks ), [ recipe, siteCheckRows, siteChecks ] );
    const missingSiteChecks = useMemo( () => getMissingSiteChecks( siteCheckItems ), [ siteCheckItems ] );
    const canChooseChecks = !! ( config.canManageSiteDefaults && Api.modal && Api.modal.saveSiteChecks );

    const serverChecks = useRecipeChecks( recipe, {
        // Without Google, or with Checks switched off, nothing asks the server.
        enabled: checksShown && siteChecks.google && ! loadingRecipe && ( 'checks' === rightPanel || badgeAllowed ),
        saving: savingChanges,
    } );

    const clientIssues = useMemo( () => {
        if ( ! siteChecks.google ) {
            return EMPTY_ARRAY;
        }

        return getClientIssues( recipe, {
            name: __wprm( 'A name is required for Google recipe results.' ),
            image: 'howto' === recipe.type ? __wprm( 'A photo is recommended for Google results.' ) : __wprm( 'A photo is required for Google recipe results.' ),
        } );
    }, [ recipe, siteChecks.google ] );

    // Pro hands over a controller for a recipe with a stored nutrition calculation
    // (docs/plans/archive/nutrition-calculation.md, stage 3): the card then compares with that calculation, so
    // the warning survives saving and undo, and brings the new numbers. Without one, or with a Premium
    // before 20.0.0, the card compares with the recipe as it was opened, saved or calculated.
    const nutritionCheck = useMemo( () => {
        const controller = hooks.applyFilters( 'modalRecipeNutritionCheck', null );
        return controller && 'function' === typeof controller.getState && 'function' === typeof controller.resolve ? controller : null;
    }, [] );
    const isHowto = 'howto' === recipe.type;
    // With a stored calculation the card doesn't need facts in the recipe: one whose values all rounded
    // away still changes with its ingredients. Without one, the comparison needs them (nutrition-changes.js).
    const storedCheck = useMemo( () => {
        if ( ! nutritionCheck || isHowto ) {
            return null;
        }
        try {
            return nutritionCheck.getState( recipe );
        } catch ( error ) {
            return null;
        }
    }, [ nutritionCheck, isHowto, recipe.id, recipe.ingredients_flat, recipe.servings, recipe.servings_nutrition, recipe.nutrition_calculation ] );

    // What changed since the nutrition facts were set, as a card (plan section 20, item 26).
    const nutritionChanges = useMemo( () => {
        if ( storedCheck ) {
            return storedCheck.behind && ! storedCheck.ok ? storedCheck.changes : null;
        }

        return isHowto ? null : getNutritionChanges( recipe, nutritionBaseline, {
            calculated: getCalculatedNutrients(),
            getServingsUnit: getShownServingsUnit,
            parseNutritionServings,
        } );
    }, [ storedCheck, isHowto, recipe, nutritionBaseline ] );

    // The new numbers are worked out while Checks is open, never while typing (decision 3 of the
    // plan), for this recipe, its stored calculation and the lines to look up (resolveKey): other
    // servings or a scaled amount need no lookup, so they don't start one again; the card works its
    // numbers out from the recipe as it is. Nothing while the recipe is loading. An answer for another
    // recipe or stored calculation, or after closing, is dropped.
    const checksOpen = checksShown && 'checks' === rightPanel;
    // Read when an update is about to write: closing Checks right before must stop it, also before the
    // effects that give it up have run.
    const checksOpenRef = useRef( checksOpen );
    checksOpenRef.current = checksOpen;
    const [ retries, setRetries ] = useState( 0 );
    // Goes up when what the site remembers changes: numbers worked out from before are worked out again.
    const [ memory, setMemory ] = useState( 0 );
    const resolveKey = storedCheck && nutritionChanges && checksOpen && ! loadingRecipe ? `${ storedCheck.resolveKey }#${ retries }#${ memory }` : null;
    const recipeRef = useRef( recipe );
    recipeRef.current = recipe;
    const [ nutritionResolved, setResolved ] = useState( null );
    const [ updating, setUpdating ] = useState( null );
    // "The facts are updated, but the site couldn't remember the foods": until Checks closes.
    const [ nutritionNotice, setNutritionNotice ] = useState( null );
    useEffect( () => {
        if ( ! resolveKey ) {
            setResolved( null );
            return undefined;
        }

        const controller = new AbortController();
        setResolved( { key: resolveKey, done: false, result: null } );
        Promise.resolve()
            .then( () => nutritionCheck.resolve( recipeRef.current, { signal: controller.signal } ) )
            .catch( () => null )
            .then( ( result ) => {
                if ( ! controller.signal.aborted ) {
                    setResolved( { key: resolveKey, done: true, result } );
                }
            } );

        return () => controller.abort();
    }, [ resolveKey, nutritionCheck ] );

    // "Update the facts" can be given up until it starts writing: by closing Checks, by any change of
    // the recipe (an edit, an undo) and by the editor closing. Once it writes, it finishes and is applied.
    const updateRun = useRef( null );
    const mounted = useRef( true );
    // "Update the facts" makes the site remember what it writes: that doesn't make its own numbers old.
    // Another change of what the site remembers meanwhile counts once it is done.
    const memoryWhileUpdating = useRef( false );
    useEffect( () => {
        if ( ! nutritionCheck || 'function' !== typeof nutritionCheck.onMemoryChange ) {
            return undefined;
        }

        return nutritionCheck.onMemoryChange( () => {
            if ( updateRun.current ) {
                memoryWhileUpdating.current = true;
            } else {
                setMemory( ( count ) => count + 1 );
            }
        } );
    }, [ nutritionCheck ] );
    useEffect( () => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            if ( updateRun.current ) {
                updateRun.current.controller.abort();
            }
        };
    }, [] );
    useEffect( () => {
        const run = updateRun.current;
        if ( run && ! run.canWrite() ) {
            run.controller.abort();
        }
        // "The facts couldn't be updated" is about the recipe as it was.
        if ( ! run ) {
            setUpdating( ( previous ) => previous && previous.error && checksOpen && sameRecipeData( previous.recipe, recipe ) ? previous : null );
        }
        if ( ! checksOpen ) {
            setNutritionNotice( null );
        }
    }, [ checksOpen, recipe ] );
    useEffect( () => {
        if ( ! updateRun.current ) {
            setUpdating( null );
        }
    }, [ resolveKey ] );

    const nutritionCard = useMemo( () => {
        if ( ! nutritionChanges ) {
            return null;
        }

        const plain = ( text ) => `${ text || '' }`.replace( /<[^>]*>/g, '' ).trim();
        const line = ( row ) => [ row.amount, plain( row.name ) ].filter( Boolean ).join( ' ' );
        const baseline = nutritionBaseline;
        const changes = [
            nutritionChanges.servings && { label: __wprm( 'Servings' ), from: nutritionChanges.servings.from, to: nutritionChanges.servings.to },
            nutritionChanges.nutritionServings && { label: __wprm( 'Nutrition Servings' ), from: `${ baseline.servingsNutrition || '' }`, to: `${ recipe.servings_nutrition || '' }` },
            ...nutritionChanges.changed.map( ( row ) => ( { label: plain( row.name ), from: row.from, to: row.to } ) ),
            ...( nutritionChanges.renamed || [] ).map( ( row ) => ( { label: __wprm( 'Renamed' ), from: plain( row.from ), to: plain( row.to ) } ) ),
            ...nutritionChanges.added.map( ( row ) => ( { label: __wprm( 'Added' ), text: line( row ) } ) ),
            ...nutritionChanges.removed.map( ( row ) => ( { label: __wprm( 'Removed' ), text: line( row ) } ) ),
        ].filter( Boolean );
        const shown = 8;
        const definitions = config.modal.nutrition || {};
        const card = {
            id: 'nutrition_outdated',
            group: 'changed',
            level: 'recommended',
            title: __wprm( 'Nutrition facts' ),
            message: __wprm( 'Servings or ingredients changed since the nutrition facts were set. Check them.' ),
            target: { section: 'nutrition' },
            targetLabel: __wprm( 'Go to Nutrition' ),
            changes: changes.length > shown
                ? [ ...changes.slice( 0, shown ), { text: formatText( __wprm( 'and %count% more' ), { count: changes.length - shown } ) } ]
                : changes,
        };
        const calculate = ( args ) => openNutritionCalculation( {
            recipe,
            onRecipeChange,
            openSecondaryModal,
            // Right for the recipe as it is after the new facts, with the number they were divided by.
            onCalculated: ( updated ) => onNutritionBaselineChange( getNutritionState( updated || recipe ) ),
            args,
        } );

        if ( storedCheck ) {
            const key = storedCheck.resolveKey;
            const resolvedNow = nutritionResolved && nutritionResolved.key === resolveKey ? nutritionResolved : null;

            return { ...card, ...getStoredCardFields( {
                storedCheck,
                resolved: resolvedNow,
                // Busy until the update is done, also when the lines changed meanwhile.
                updating: updating && ( updating.busy || updating.key === key ) ? updating : null,
                recipe,
                definitions,
                nutritionCheck,
                onOpen: () => {
                    if ( updateRun.current ) {
                        return;
                    }
                    calculate( 'function' === typeof nutritionCheck.getWindowArgs ? nutritionCheck.getWindowArgs( recipe, resolvedNow && resolvedNow.done ? resolvedNow.result : null ) : {} );
                },
                onRetry: () => {
                    if ( ! updateRun.current ) {
                        setRetries( ( count ) => count + 1 );
                    }
                },
                onUpdate: () => {
                    if ( updateRun.current || ! resolvedNow || ! resolvedNow.done ) {
                        return;
                    }

                    const controller = new AbortController();
                    // Use the same guard here and right before writing, even if the effect hasn't run yet.
                    const canWrite = () => ! controller.signal.aborted && mounted.current && checksOpenRef.current && sameRecipeData( recipe, recipeRef.current );
                    updateRun.current = { controller, canWrite };
                    setUpdating( { key, busy: true } );
                    setNutritionNotice( null );

                    let writing = false;
                    // From here until the facts are in the recipe the editor waits, as for a save.
                    const onWrite = () => {
                        writing = true;
                        if ( 'function' === typeof onNutritionWriting ) {
                            onNutritionWriting( true );
                        }
                    };
                    Promise.resolve()
                        .then( () => nutritionCheck.update( recipe, resolvedNow.result, { signal: controller.signal, canWrite, onWrite } ) )
                        .catch( () => ( { status: 'failed' } ) )
                        .then( ( answer ) => {
                            updateRun.current = null;
                            if ( writing && 'function' === typeof onNutritionWriting ) {
                                onNutritionWriting( false );
                            }
                            if ( memoryWhileUpdating.current ) {
                                memoryWhileUpdating.current = false;
                                setMemory( ( count ) => count + 1 );
                            }
                            if ( ! mounted.current ) {
                                return;
                            }

                            // Written: applied as one step. Nothing in the recipe changed meanwhile: it waited.
                            if ( answer && 'done' === answer.status && answer.patch ) {
                                setUpdating( null );
                                onRecipeChange( answer.patch, {
                                    historyMode: 'immediate',
                                    historyBoundary: true,
                                    historyKey: 'nutrition:from_checks',
                                } );
                                if ( false === answer.remembered ) {
                                    setNutritionNotice( __wprm( "The facts are updated, but the site couldn't remember the foods for your other recipes." ) );
                                }
                                return;
                            }

                            // Given up: nothing was written and nothing changes.
                            if ( ! answer || 'given_up' === answer.status || controller.signal.aborted ) {
                                setUpdating( null );
                                return;
                            }

                            setUpdating( { key, error: true, recipe } );
                        } );
                },
            } ), onDismiss: () => {
                if ( updateRun.current ) {
                    return;
                }

                // Kept in the stored calculation, so it lasts past saving; a step under Nutrition.
                const patch = nutritionCheck.markOk( recipe );
                if ( patch ) {
                    onRecipeChange( patch, {
                        historyMode: 'immediate',
                        historyBoundary: true,
                        historyKey: 'nutrition:ok',
                    } );
                }
            } };
        }

        // The facts someone looks at first, as they are now.
        const facts = [ 'calories', 'carbohydrates', 'protein', 'fat' ]
            .filter( ( nutrient ) => definitions[ nutrient ] && recipe.nutrition && false !== recipe.nutrition[ nutrient ] && '' !== recipe.nutrition[ nutrient ] && null !== recipe.nutrition[ nutrient ] && undefined !== recipe.nutrition[ nutrient ] )
            .map( ( nutrient ) => [ recipe.nutrition[ nutrient ], definitions[ nutrient ].unit, 'calories' === nutrient ? '' : `${ definitions[ nutrient ].label }`.toLowerCase() ].filter( Boolean ).join( ' ' ) );
        const setFor = baseline && baseline.servings && baseline.servings.amount
            ? [ baseline.servings.amount, getShownServingsUnit( baseline.servings ) ].filter( Boolean ).join( ' ' )
            : '';
        const markOk = () => onNutritionBaselineChange( getNutritionState( recipe ) );

        return {
            ...card,
            value: setFor || facts.length ? {
                label: setFor ? formatText( __wprm( 'Set for %servings%' ), { servings: setFor } ) : '',
                text: facts.join( ' · ' ),
            } : null,
            actions: config.addons.pro ? [ {
                id: 'calculate',
                label: __wprm( 'Calculate again' ),
                onSelect: () => calculate(),
            } ] : [],
            onDismiss: markOk,
        };
    }, [ nutritionChanges, storedCheck, resolveKey, nutritionResolved, updating, nutritionCheck, recipe, nutritionBaseline, config, onNutritionBaselineChange, onNutritionWriting, onRecipeChange, openSecondaryModal ] );

    // Converted amounts and product amounts whose ingredient or equipment changed since.
    const conversionAvailable = !! ( resolved.tools[ 'ingredients.unit-conversion' ] && resolved.tools[ 'ingredients.unit-conversion' ].available && config.addons.pro );
    const ingredientProductsAvailable = !! ( resolved.tools[ 'ingredients.products' ] && resolved.tools[ 'ingredients.products' ].available && config.addons.elite );
    const equipmentProductsAvailable = !! ( resolved.tools[ 'equipment.products' ] && resolved.tools[ 'equipment.products' ].available && config.addons.elite );
    const valueCards = useMemo( () => getChangedValueCards( recipe, {
        conversion: conversionAvailable,
        ingredientProducts: ingredientProductsAvailable,
        equipmentProducts: equipmentProductsAvailable,
        onRecipeChange,
    } ), [ recipe.ingredients_flat, recipe.equipment, conversionAvailable, ingredientProductsAvailable, equipmentProductsAvailable, onRecipeChange ] );

    // Google's issues as this site wants them: none with Google off, none for a field the site
    // switched off. The client's name and photo replace the server's.
    const googleIssues = useMemo( () => filterGoogleIssues(
        mergeIssues( clientIssues, siteChecks.google ? serverChecks.issues : EMPTY_ARRAY ),
        siteCheckRows,
        siteChecks,
        recipe.type
    ), [ clientIssues, serverChecks.issues, siteCheckRows, siteChecks, recipe.type ] );

    // Add-ons add issues, and cards for values of theirs that may be out of date; the third
    // argument lets a card change the recipe.
    const issues = useMemo( () => hooks.applyFilters(
        'modalRecipeChecks',
        mergeIssues( [ ...googleIssues, ...( nutritionCard ? [ nutritionCard ] : [] ), ...valueCards ], [], [] ),
        recipe,
        { onRecipeChange, openSecondaryModal }
    ), [ googleIssues, nutritionCard, valueCards, recipe, onRecipeChange, openSecondaryModal ] );

    const requiredCount = useMemo( () => issues.filter( ( issue ) => 'required' === issue.level ).length, [ issues ] );
    const cards = useMemo( () => issues.filter( ( issue ) => 'changed' === issue.group ), [ issues ] );
    // Changed values always count; what Google requires and what the site expects wait like
    // the checks themselves.
    const badgeCount = cards.length + ( badgeAllowed ? requiredCount + missingSiteChecks.length : 0 );

    // Sections a card is about get a dot in the rail, and so do sections with a field the site
    // expects; nothing else shows on the sheet.
    const markedSections = useMemo( () => ( ! checksShown ? EMPTY_ARRAY : [
        ...cards.map( ( issue ) => issue.target && issue.target.section ),
        ...( badgeAllowed ? missingSiteChecks.map( ( item ) => item.target && item.target.section ) : [] ),
    ].filter( Boolean ) ), [ checksShown, cards, badgeAllowed, missingSiteChecks ] );

    // "Not for this recipe", saved with the recipe.
    const setSiteCheckAside = useCallback( ( id, aside ) => onRecipeChange( ( current ) => ( {
        checks_set_aside: setCheckAside( current.checks_set_aside, id, aside ),
    } ), {
        historyMode: 'immediate',
        historyBoundary: true,
        historyKey: 'checks:set_aside',
    } ), [ onRecipeChange ] );

    // Saving "What to check": only what differs from the defaults, and a reset when nothing does.
    const saveSiteChecks = useCallback( ( draft ) => {
        const pruned = pruneSiteChecks( draft, siteCheckRows );
        const request = isDefaultSiteChecks( pruned ) ? Api.modal.clearSiteChecks() : Api.modal.saveSiteChecks( pruned );

        return request.then( ( saved ) => {
            if ( ! saved || 'object' !== typeof saved ) {
                return false;
            }

            // The next editor opened on this page uses it too.
            if ( window.wprm_admin_modal ) {
                window.wprm_admin_modal.site_checks = saved;
            }
            setSiteChecks( normalizeSiteChecks( saved ) );
            setSiteChecksOpen( false );
            setNotice( { message: __wprm( 'Saved for this site.' ), type: 'success' } );
            return true;
        } ).catch( () => false );
    }, [ siteCheckRows, setNotice ] );

    // Whether the user has had the nutrition card in front of them, since it appeared.
    const hasNutritionCard = useMemo( () => cards.some( ( issue ) => 'nutrition_outdated' === issue.id ), [ cards ] );
    const [ nutritionCardSeen, setNutritionCardSeen ] = useState( false );
    const [ checksNotice, setChecksNotice ] = useState( null );
    useEffect( () => {
        setNutritionCardSeen( hasNutritionCard && 'checks' === rightPanel ? true : ( seen ) => hasNutritionCard && seen );

        if ( 'checks' !== rightPanel || ! hasNutritionCard ) {
            setChecksNotice( null );
        }
    }, [ rightPanel, hasNutritionCard ] );

    const showChecks = useCallback( () => {
        if ( ! checksShown ) {
            return;
        }

        setUpgradesOpen( false );
        setRightPanel( 'checks' );
        setChecksOpened( true );
    }, [ checksShown, setUpgradesOpen, setRightPanel ] );

    // Shows the nutrition card when the user hasn't seen it yet, and says so. With Checks
    // switched off there is no card to show, so nothing stops a save.
    const showNutritionCard = useCallback( ( beforeLeaving ) => {
        if ( ! checksShown || ! hasNutritionCard || nutritionCardSeen ) {
            return false;
        }

        if ( beforeLeaving ) {
            setChecksNotice( __wprm( 'The nutrition facts may be out of date. Have a look, then save again to keep them as they are.' ) );
        }
        showChecks();
        return true;
    }, [ checksShown, hasNutritionCard, nutritionCardSeen, showChecks ] );

    // A row with a value that may be out of date links to Checks ("Changed: see Checks").
    const showChecksRef = useRef( showChecks );
    showChecksRef.current = showChecks;
    useEffect( () => {
        const open = () => showChecksRef.current();
        document.addEventListener( 'wprm:recipe-editor-checks', open );

        return () => document.removeEventListener( 'wprm:recipe-editor-checks', open );
    }, [] );

    const toggleChecks = useCallback( () => {
        if ( 'checks' === rightPanel ) {
            setRightPanel( null );
        } else {
            setRightPanel( 'checks' );
            setChecksOpened( true );
        }
    }, [ rightPanel, setRightPanel ] );

    const fixIssue = useCallback( ( target ) => {
        if ( 'string' === typeof target && target.startsWith( 'settings_' ) ) {
            const url = settingsUrl( SETTINGS_TARGETS[ target ] || '' );
            if ( url ) {
                window.open( url, '_blank', 'noopener' );
            }
            return;
        }

        // A panel covering the editor would hide the field.
        if ( ! docked ) {
            setRightPanel( null );
        }
        scrollToTarget( target );
    }, [ docked, setRightPanel, scrollToTarget ] );

    return {
        siteChecks,
        siteCheckRows,
        siteCheckItems,
        canChooseChecks,
        siteChecksOpen,
        setSiteChecksOpen,
        serverChecks,
        issues,
        badgeCount,
        markedSections,
        checksNotice: checksNotice || nutritionNotice,
        showNutritionCard,
        toggleChecks,
        fixIssue,
        setSiteCheckAside,
        saveSiteChecks,
    };
};

export default useRecipeChecksState;
