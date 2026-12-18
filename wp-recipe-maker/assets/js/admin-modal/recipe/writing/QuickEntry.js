import React, { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import he from 'he';

import '../../../../css/admin/modal/recipe/writing.scss';

import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import Api from 'Shared/Api';
import { getFormQuantity } from 'Shared/quantities';

import { EditSessionContext } from '../editing/flush';
import { appendRows, applyParsedRow } from '../editing/operations';
import { parseEquipment } from '../editing/parse-equipment';
import { getIngredientUnitCacheKey, getIngredientUnitConnectorCache, loadIngredientUnitConnector } from '../ingredient-unit';
import InlineIngredientsHelper from '../edit/RecipeInstructions/InlineIngredientsHelper';
import ToolbarSuggest from '../../fields/FieldRichText/Toolbar/ToolbarSuggest';
import { applyUsedUnit, getEquipmentNameSpan, getIngredientNameSpan, getIngredientParseSettings, getIngredientUnitSpan, getUnitsToOffer, replaceName, replaceUnit } from './entry-name';
import { textToHtml } from './html';
import { createParseQueue, dropListHeader, getPastedLines, getRowsForLines, parsedToHtml, rowToHtml, splitLines } from './quick-entry';

// Suggestions start with the first letter of a unit or name: one letter finds the ones that
// start with it, "2 t" being tsp, tbsp and the like (ToolbarSuggest has the rules).
const SUGGEST_MIN_LENGTH = 1;

// Text of a suggestion as the line holds it.
const getPlainText = ( text ) => he.decode( `${ text || '' }`.replace( /<[^>]*>/g, '' ) ).trim();

// A suggestion's name as the line holds it.
const getSuggestionText = ( suggestion ) => getPlainText( suggestion.name );

/**
 * Quick entry at the end of Ingredients and Equipment (docs/plans/archive/20.0.0-recipe-modal.md,
 * section 10.1): type a line, press Enter, and it's a row. Focus stays, so a list is typed
 * line by line; pasting several lines adds them all.
 *
 * Ingredient rows appear at once with the line as their name and fill in when the parser
 * answers, without a history step of their own: undoing the row undoes both. A row the user
 * changed in the meantime keeps what they typed.
 *
 * Text left in the input is added when focus moves elsewhere in the page, like clicking
 * Save, so nothing typed is lost; switching to another window keeps it in the input (and in
 * the backup), and Escape clears it.
 *
 * While the name in the line is typed, the names the site already uses are offered under the
 * input, as under the name field of a row (ToolbarSuggest): "2 cups fl" offers "flour". Using
 * one replaces the name and leaves the rest of the line; Enter then adds the row.
 *
 * The word after an ingredient's amount gets the units the site uses as well, the ones that
 * start with it: "2 t" offers "tablespoons", and "2 cu" both "cups" and "cucumber". Using a unit
 * replaces that word, and the name is typed after it.
 *
 * Units and ingredients with a plural are offered in the form for the amount in the line, as
 * in the fields of a row: "1 t" offers "tablespoon", "2 eg" offers "eggs".
 *
 * @param {Object}   props
 * @param {string}   props.field          'ingredients' or 'equipment'.
 * @param {string}   props.recipeType     Recipe type, 'howto' uses materials.
 * @param {string}   props.language       Language of the recipe, for ingredient suggestions.
 * @param {Function} props.onRecipeChange Recipe.onRecipeChange().
 * @param {Function} props.onShowFields   Enter on the empty line: focus a row's separate
 *                                        fields instead, for typing it field by field.
 * @param {boolean}  props.hidden         Separate fields chosen in the editor preferences: no
 *                                        entry line, unless it holds text (from a backup).
 */
const QuickEntry = ( props ) => {
    const { field } = props;
    const isEquipment = 'equipment' === field;
    const recipeKey = isEquipment ? 'equipment' : 'ingredients_flat';
    const session = useContext( EditSessionContext );

    // Typed text is a draft in the edit session: it counts as unsaved, so Save and ⌘S are
    // offered, backups keep it, and it comes back when the input remounts or a backup is
    // restored. Blurring commits it.
    const draftKey = `quick-entry-${ field }`;
    const [ value, setValue ] = useState( () => ( session ? session.getDraft( draftKey ) : '' ) );
    const [ announcement, setAnnouncement ] = useState( '' );
    const [ focused, setFocused ] = useState( false );

    // Name suggestions: for the name the cursor is in, until one is used or Escape is pressed.
    const input = useRef( null );
    const suggest = useRef( null );
    const suggestBox = useRef( null );
    const [ caret, setCaret ] = useState( 0 );
    const [ suggestionsOffFor, setSuggestionsOffFor ] = useState( null );
    const [ suggestAbove, setSuggestAbove ] = useState( false );
    const placeSuggestions = useRef( null );
    const caretAfterRender = useRef( null );
    // The suggestion used for the line, to tell its row which ingredient was meant.
    const selection = useRef( null );
    // The unit used from the suggestions, which is a unit for this line whatever the parser
    // knows, and what the lookup found for the unit being typed.
    const [ usedUnit, setUsedUnit ] = useState( '' );
    const [ unitResults, setUnitResults ] = useState( null );
    // Counts the unit connectors that were looked up for the line, to show what they change.
    const [ , setConnectorsLoaded ] = useState( 0 );

    // After every render, as the commit on blur reads what the line holds now.
    const currentValue = useRef( value );
    currentValue.current = value;

    /**
     * How an ingredient line is split, with the unit used from the suggestions as one.
     *
     * @return {Object} Parse settings.
     */
    const getParseSettings = () => {
        const settings = getIngredientParseSettings();

        return usedUnit ? { ...settings, units: [ ...settings.units, usedUnit ] } : settings;
    };

    let nameSpan = null;
    let unitSpan = null;
    if ( focused && value !== suggestionsOffFor ) {
        const hasCaret = ( span, text ) => span && span.start <= caret && caret <= span.end && SUGGEST_MIN_LENGTH <= text.length;

        if ( isEquipment ) {
            nameSpan = getEquipmentNameSpan( value );
        } else {
            const settings = getParseSettings();

            nameSpan = getIngredientNameSpan( value, settings );
            unitSpan = getIngredientUnitSpan( value, settings );
            unitSpan = hasCaret( unitSpan, unitSpan ? unitSpan.unit : '' ) ? unitSpan : null;
        }

        nameSpan = hasCaret( nameSpan, nameSpan ? nameSpan.name : '' ) ? nameSpan : null;
    }

    // The units to offer for the word after the amount, once they are the ones for that word,
    // in the form for that amount.
    const unitTyped = unitSpan ? unitSpan.unit : '';
    const unitQuantity = unitSpan ? getFormQuantity( value.slice( 0, unitSpan.start ) ) : false;
    const unitSuggestions = useMemo( () => {
        if ( ! unitTyped || ! unitResults || unitResults.loading || unitResults.search !== unitTyped ) {
            return null;
        }

        const units = unitResults.suggestions.map( ( suggestion ) => ( {
            ...suggestion,
            name: getSuggestionText( suggestion ),
            name_singular: getPlainText( suggestion.name_singular ),
            name_plural: getPlainText( suggestion.name_plural ),
        } ) );

        return getUnitsToOffer( units, unitTyped, unitQuantity );
    }, [ unitTyped, unitQuantity, unitResults ] );

    useLayoutEffect( () => {
        if ( null !== caretAfterRender.current && input.current ) {
            input.current.setSelectionRange( caretAfterRender.current, caretAfterRender.current );
            caretAfterRender.current = null;
        }

        placeSuggestions.current();
    } );

    // The suggestions open under the line, or above it when the editor ends there.
    placeSuggestions.current = () => {
        const box = suggestBox.current;

        if ( box && input.current ) {
            const scroller = box.closest( '.wprm-recipe-editor-content' );
            const bottom = Math.min( window.innerHeight, scroller ? scroller.getBoundingClientRect().bottom : window.innerHeight );

            // Under the hint, which says what Enter does.
            setSuggestAbove( box.parentElement.getBoundingClientRect().bottom + 6 + box.offsetHeight > bottom - 8 );
        }
    };

    // The amount that decides the form of the name: the one in the line, unless the unit has a
    // connector that keeps the name as it is ("2 cups of flour"), as in the name field of a row.
    const nameUnit = nameSpan && nameSpan.unit ? nameSpan.unit : '';
    const nameUnitKey = getIngredientUnitCacheKey( nameUnit );
    const connectors = getIngredientUnitConnectorCache();
    const nameConnector = nameUnit && Object.prototype.hasOwnProperty.call( connectors, nameUnitKey ) ? connectors[ nameUnitKey ] : false;
    let nameQuantity;
    if ( nameSpan && ! isEquipment ) {
        nameQuantity = nameConnector && nameConnector.connector && ! nameConnector.connector_pluralizes_ingredient ? false : getFormQuantity( nameSpan.amount );
    }

    useEffect( () => {
        if ( ! nameUnit || Object.prototype.hasOwnProperty.call( getIngredientUnitConnectorCache(), nameUnitKey ) ) {
            return;
        }

        // In the background, as for the parser: without an answer the amount decides.
        loadIngredientUnitConnector( nameUnit, ( unit ) => Api.modal.getIngredientUnitConnector( unit, false, { silent: true } ) )
            .then( () => setConnectorsLoaded( ( count ) => count + 1 ) )
            .catch( () => {} );
    }, [ nameUnit, nameUnitKey ] );

    // They arrive after the line was typed, so the place is checked again when they do.
    const hasSuggestBox = !! ( nameSpan || unitSpan );
    useEffect( () => {
        if ( ! hasSuggestBox || ! suggestBox.current || 'undefined' === typeof ResizeObserver ) {
            return undefined;
        }

        const observer = new ResizeObserver( () => placeSuggestions.current() );
        observer.observe( suggestBox.current );

        return () => observer.disconnect();
    }, [ hasSuggestBox ] );

    useEffect( () => {
        if ( session ) {
            session.setDraft( draftKey, value );
        }
    }, [ session, draftKey, value ] );

    useEffect( () => ( session ? session.onDraftRestore( draftKey, setValue ) : undefined ), [ session, draftKey ] );

    // What was used from the suggestions belongs to the line it was used in.
    useEffect( () => {
        if ( ! value ) {
            selection.current = null;
            setUsedUnit( '' );
        }
    }, [ value ] );

    // Parse results arrive after renders; they use the current recipe, through these.
    const onRecipeChange = useRef( props.onRecipeChange );
    useEffect( () => {
        onRecipeChange.current = props.onRecipeChange;
    } );

    const queue = useRef( null );
    if ( ! queue.current && ! isEquipment ) {
        queue.current = createParseQueue( {
            // In the background: an error leaves the rows as typed, without the error popup.
            parse: ( lines ) => Api.import.parseIngredients( lines, { silent: true } ),
            apply: ( items, parsed ) => {
                if ( ! parsed ) {
                    // The rows keep the line as their name, which is still a valid ingredient.
                    return;
                }

                onRecipeChange.current( ( recipe ) => {
                    let ingredients = recipe && recipe.ingredients_flat ? recipe.ingredients_flat : [];
                    const filled = [];

                    let selected = false;

                    items.forEach( ( item, index ) => {
                        const rows = applyParsedRow( ingredients, item.uid, item.expected, parsedToHtml( applyUsedUnit( parsed[ index ], item.unit ) ) );

                        if ( rows ) {
                            ingredients = rows;
                            filled.push( rows.find( ( row ) => `${ row.uid }` === `${ item.uid }` ) );
                        }

                        // A suggestion was used for this line: the row is that ingredient, as when
                        // one is used in the name field (fields/FieldIngredient.js), while it
                        // still has that name.
                        const rowIndex = item.selection ? ingredients.findIndex( ( row ) => row && `${ row.uid }` === `${ item.uid }` ) : -1;

                        if ( -1 !== rowIndex && ingredients[ rowIndex ].name === textToHtml( item.selection.name ) ) {
                            const { suggestion } = item.selection;

                            ingredients = [ ...ingredients ];
                            ingredients[ rowIndex ] = {
                                ...ingredients[ rowIndex ],
                                id: suggestion.id,
                                selection_token: suggestion.selection_token,
                                name_singular: suggestion.name_singular || '',
                                name_plural: suggestion.name_plural || '',
                            };
                            selected = true;
                        }
                    } );

                    if ( ! filled.length && ! selected ) {
                        return null;
                    }

                    // A step may already reference the new row inline; keep its text in sync.
                    const instructions = recipe && recipe.instructions_flat ? recipe.instructions_flat : [];
                    let instructionsChanged = false;
                    const newInstructions = instructions.map( ( instruction ) => {
                        if ( 'instruction' !== instruction.type || 'string' !== typeof instruction.text ) {
                            return instruction;
                        }

                        let text = instruction.text;
                        filled.forEach( ( ingredient ) => {
                            text = InlineIngredientsHelper.updateInlineIngredientInText( ingredient, text );
                        } );

                        if ( text === instruction.text ) {
                            return instruction;
                        }

                        instructionsChanged = true;
                        return { ...instruction, text, externalUpdate: Date.now() };
                    } );

                    return {
                        ingredients_flat: ingredients,
                        ...( instructionsChanged && { instructions_flat: newInstructions } ),
                    };
                }, {
                    historyMode: 'none',
                    historyKey: 'ingredients:quick-entry:parse',
                } );
            },
        } );
    }

    /**
     * Add rows for text.
     *
     * @param {string} text
     * @param {Object} options
     * @param {bool}   options.pasted Pasted text: list markers and a first line like
     *                                "Ingredients:" go.
     * @param {string} options.html   The pasted HTML, for its headings.
     * @return {number} Number of rows added.
     */
    const commit = ( text, { pasted = false, html = '' } = {} ) => {
        let lines = splitLines( text, { pasted } );
        if ( pasted ) {
            lines = dropListHeader( lines );
        }

        if ( ! lines.length ) {
            return 0;
        }

        const pastedLines = pasted && ! isEquipment && html && 'undefined' !== typeof DOMParser ? getPastedLines( html ) : null;
        const entries = getRowsForLines( lines, { field, parseEquipment, pastedLines } );

        // The suggestions used for this line: the unit, and the name when it is still the one
        // in the line.
        const used = selection.current;
        selection.current = null;
        if ( ! pasted && 1 === entries.length && entries[0].parse ) {
            const span = used ? getIngredientNameSpan( lines[0], getParseSettings() ) : null;

            if ( span && span.name === used.name ) {
                entries[0].selection = used;
            }
            entries[0].unit = usedUnit;
        }

        // The uids are only known once the update runs on the latest recipe.
        let toParse = [];
        let updated;
        const rowsAdded = new Promise( ( resolve ) => {
            updated = resolve;
        } );

        onRecipeChange.current( ( recipe ) => {
            const current = recipe && recipe[ recipeKey ] ? recipe[ recipeKey ] : [];
            // The rows get their text as the fields store it; the parser gets the plain line.
            const { rows, added } = appendRows( current, entries.map( ( entry ) => rowToHtml( entry.row ) ) );

            // An updater can run more than once; the rows of the last run are read below.
            toParse = added
                .map( ( row, index ) => entries[ index ].parse ? { uid: row.uid, text: entries[ index ].parse, selection: entries[ index ].selection, unit: entries[ index ].unit, expected: { type: 'ingredient', amount: '', unit: '', name: row.name, notes: '' } } : false )
                .filter( Boolean );
            updated();

            return {
                [ recipeKey ]: rows,
            };
        }, {
            historyMode: 'immediate',
            historyBoundary: true,
            historyKey: `${ field }:quick-entry`,
        } );

        if ( queue.current ) {
            const parsed = rowsAdded.then( () => toParse.length ? queue.current.add( toParse ) : null );

            // Saving waits for the parse, so the saved row has its fields.
            if ( session ) {
                session.track( parsed );
            }
        }

        setValue( '' );
        setUsedUnit( '' );
        setSuggestionsOffFor( null );
        setAnnouncement(
            1 === lines.length
            ? formatText( __wprm( 'Added: %line%' ), { line: lines[0] } )
            : formatText( isEquipment ? __wprm( '%count% equipment added' ) : __wprm( '%count% lines added' ), { count: lines.length } )
        );

        return lines.length;
    };

    /**
     * Use a suggestion: it replaces the name in the line, and the rest of the line stays.
     *
     * @param {Object} suggestion Suggestion of ToolbarSuggest, its name as the term has it.
     */
    const applySuggestion = ( suggestion ) => {
        if ( ! nameSpan ) {
            return;
        }

        const name = getSuggestionText( suggestion );
        const replaced = replaceName( value, nameSpan, name );

        selection.current = isEquipment ? null : { name, suggestion };
        caretAfterRender.current = replaced.caret;
        setValue( replaced.line );
        setCaret( replaced.caret );
        // Not offered again for the name just used.
        setSuggestionsOffFor( replaced.line );
    };

    /**
     * Use a unit suggestion: it replaces the word after the amount, and the name comes next.
     *
     * @param {Object} suggestion Suggestion of ToolbarSuggest, its name as the term has it.
     */
    const applyUnitSuggestion = ( suggestion ) => {
        if ( ! unitSpan ) {
            return;
        }

        const unit = getSuggestionText( suggestion );
        const replaced = replaceUnit( value, unitSpan, unit );

        setUsedUnit( unit );
        caretAfterRender.current = replaced.caret;
        setValue( replaced.line );
        setCaret( replaced.caret );
        // Not offered again for the unit just used.
        setSuggestionsOffFor( replaced.line );
    };

    const isMaterials = 'howto' === props.recipeType;
    let placeholder = __wprm( 'Type or paste ingredients, e.g. 2 cups flour, sifted' );
    let label = __wprm( 'Add an ingredient' );
    let hint = __wprm( 'Press Enter to add it. A line ending in a colon starts a group. Paste a list to add every line.' );

    if ( isEquipment ) {
        placeholder = __wprm( 'Type or paste equipment, e.g. 1 large skillet' );
        label = __wprm( 'Add equipment' );
        hint = __wprm( 'Press Enter to add it. Paste a list to add every line.' );
    } else if ( isMaterials ) {
        placeholder = __wprm( 'Type or paste materials, e.g. 2 sheets of cardboard' );
        label = __wprm( 'Add a material' );
    }

    // Before anything is typed, the hint offers the separate fields too.
    if ( ! value.trim() && props.onShowFields ) {
        hint = __wprm( 'Type a line and press Enter. Press Enter on an empty line for separate fields.' );
    }

    const hintId = `wprm-recipe-editor-quick-entry-hint-${ field }`;

    // Text it still holds keeps it showing, so a restored draft is never unsaved out of sight.
    if ( props.hidden && ! value ) {
        return null;
    }

    return (
        <div className={ `wprm-recipe-editor-quick-entry wprm-recipe-editor-quick-entry-${ field }` }>
            <input
                ref={ input }
                type="text"
                className="wprm-recipe-editor-quick-entry-input"
                value={ value }
                placeholder={ placeholder }
                aria-label={ label }
                aria-describedby={ hintId }
                aria-autocomplete="list"
                // The suggestions are the site's own names; the browser's would cover them.
                autoComplete="off"
                onChange={ ( e ) => {
                    setValue( e.target.value );
                    setCaret( null === e.target.selectionEnd ? e.target.value.length : e.target.selectionEnd );
                } }
                onSelect={ ( e ) => setCaret( null === e.target.selectionEnd ? value.length : e.target.selectionEnd ) }
                onFocus={ () => setFocused( true ) }
                onBlur={ () => {
                    setFocused( false );

                    // Not when the whole window lost focus: the user is coming back.
                    if ( 'undefined' === typeof document || document.hasFocus() ) {
                        // What the line holds now: Tab on a chosen suggestion uses it first.
                        commit( currentValue.current );
                    }
                } }
                onKeyDown={ ( e ) => {
                    const composing = e.nativeEvent.isComposing || 229 === e.keyCode;

                    // A suggestion chosen with the arrow keys takes Enter, Tab and Escape first.
                    if ( suggest.current && suggest.current.onKeyDown( e ) ) {
                        return;
                    }

                    if ( 'Enter' === e.key && ! composing && ! e.shiftKey && ! e.metaKey && ! e.ctrlKey && ! e.altKey ) {
                        // Enter in an input would submit the form around the modal.
                        e.preventDefault();

                        if ( ! value.trim() && props.onShowFields ) {
                            setValue( '' );
                            props.onShowFields();
                        } else {
                            commit( value );
                        }
                    } else if ( 'Escape' === e.key && ! composing && suggestBox.current && suggestBox.current.childElementCount ) {
                        // Escape closes the suggestions first, and keeps what was typed.
                        e.preventDefault();
                        e.stopPropagation();
                        setSuggestionsOffFor( value );
                    } else if ( 'Escape' === e.key && ! composing && value ) {
                        // A first Escape clears the line instead of closing the editor with it.
                        e.preventDefault();
                        e.stopPropagation();
                        setValue( '' );
                    }
                } }
                onPaste={ ( e ) => {
                    const pasted = e.clipboardData ? e.clipboardData.getData( 'text/plain' ) : '';

                    if ( ! /[\r\n]/.test( pasted.trim() ) ) {
                        // One line: paste it into the input as usual.
                        return;
                    }

                    e.preventDefault();
                    const input = e.currentTarget;
                    const start = null === input.selectionStart ? value.length : input.selectionStart;
                    const end = null === input.selectionEnd ? value.length : input.selectionEnd;

                    commit( `${ value.slice( 0, start ) }${ pasted }${ value.slice( end ) }`, {
                        pasted: true,
                        html: e.clipboardData ? e.clipboardData.getData( 'text/html' ) : '',
                    } );
                } }
            />
            {
                ( nameSpan || unitSpan )
                &&
                <div
                    ref={ suggestBox }
                    className={ `wprm-recipe-editor-quick-entry-suggest${ suggestAbove ? ' wprm-recipe-editor-quick-entry-suggest-above' : '' }` }
                >
                    <ToolbarSuggest
                        ref={ suggest }
                        quiet
                        minLength={ SUGGEST_MIN_LENGTH }
                        type={ isEquipment ? 'equipment' : 'ingredient' }
                        language={ isEquipment ? '' : props.language }
                        value={ nameSpan ? nameSpan.name : '' }
                        quantity={ nameQuantity }
                        label={ __wprm( 'Name' ) }
                        before={ unitSpan ? {
                            label: __wprm( 'Unit' ),
                            suggestions: unitSuggestions || [],
                            loading: ! unitSuggestions,
                            onSelect: applyUnitSuggestion,
                            stay: true,
                        } : null }
                        getField={ () => input.current }
                        onSelect={ applySuggestion }
                    />
                </div>
            }
            {
                // Looks up the units for the word after the amount, for the suggestions above.
                unitSpan
                &&
                <ToolbarSuggest
                    headless
                    minLength={ SUGGEST_MIN_LENGTH }
                    type="ingredient-unit"
                    value={ unitSpan.unit }
                    onResults={ setUnitResults }
                />
            }
            <p
                id={ hintId }
                className={ `wprm-recipe-editor-quick-entry-hint${ focused ? '' : ' screen-reader-text' }` }
            >{ hint }</p>
            <span className="screen-reader-text" role="status">{ announcement }</span>
        </div>
    );
};

export default QuickEntry;
