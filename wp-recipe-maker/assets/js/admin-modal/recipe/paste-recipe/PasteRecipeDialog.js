import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import '../../../../css/admin/modal/recipe/paste-list.scss';
import '../../../../css/admin/modal/recipe/paste-recipe.scss';

import Api from 'Shared/Api';
import Icon from 'Shared/Icon';
import Loader from 'Shared/Loader';
import { formatText } from 'Shared/placeholders';
import RequestFailureInline from 'Shared/RequestFailureInline';
import Tooltip from 'Shared/Tooltip';
import { __wprm } from 'Shared/Translations';
import { EquipmentPreview, IngredientPreview, InstructionPreview, RecipeImageUrlPreview, formatTime as formatAiTime, getTagItems, useAIRecipeImport } from 'Shared/AiRecipeImport';
import { confirmDialog } from 'Modal/general/Dialog';

import { getModalConfig } from '../../config';
import { getTimeLabels, getTimeWords } from '../../fields/FieldTime';
import EditorDialog from '../shell/EditorDialog';
import { isEmptyRow } from '../editing/operations';
import { parseEquipment } from '../editing/parse-equipment';
import { formatTime, getCustomTimes, parseTime } from '../editing/time-text';
import { textToHtml, textToParagraphs } from '../writing/html';
import { hasStepExtras } from '../writing/steps';
import { GrowingField } from '../paste-list';
import { createRow, getGroupName, getItems, getSentenceBreaks, isGroupRow, locateLine, reconcileRows, splitAtBreaks } from '../paste-list/lines';
import { replaceTyped } from '../paste-list/replace-typed';
import { recognizeRecipe, findUnplaced } from './recognize';
import { getSegments, shiftRange } from './marks';
import { TEXT_LAYOUT, getBoxPosition, getSelectionLines, getTrimmedRange } from './selection';

// The lists, whose lines become rows.
const LIST_FIELDS = [ 'equipment', 'ingredients', 'instructions' ];

// The fields of "From the text", in the order of the editor's sections.
const TEXT_FIELDS = [ 'name', 'summary', 'times', 'equipment', 'ingredients', 'instructions', 'notes' ];

// What a selection can be used as, in the order of the old text import's buttons.
// The rows that take a line or two; "Not sure" comes after them, above the lists.
const SHORT_FIELDS = [ 'name', 'summary', 'times' ];

const ASSIGNABLE = [ 'name', 'summary', 'equipment', 'ingredients', 'instructions', 'notes' ];

// What a text without headings can be used as in one go, like a pasted list of ingredients.
const WHOLE = [ 'equipment', 'ingredients', 'instructions', 'notes' ];

// The parts of an AI answer, in the order they are shown.
const AI_PARTS = [ 'details', 'times', 'equipment', 'ingredients', 'instructions', 'notes', 'tags', 'nutrition' ];
const TIME_KEYS = [ 'prep_time', 'cook_time', 'total_time' ];

// How long the result side has to stay the same before what it found is announced.
const ANNOUNCE_DELAY = 800;

const plain = ( html ) => `${ html || '' }`.replace( /<[^>]*>/g, ' ' ).replace( /&nbsp;/g, ' ' ).replace( /\s+/g, ' ' ).trim();
const hasText = ( value ) => !! plain( value );

const getLabels = () => ( {
    name: __wprm( 'Name' ),
    summary: __wprm( 'Summary' ),
    times: __wprm( 'Times and servings' ),
    details: __wprm( 'Name and summary' ),
    equipment: __wprm( 'Equipment' ),
    ingredients: __wprm( 'Ingredients' ),
    instructions: __wprm( 'Instructions' ),
    notes: __wprm( 'Notes' ),
    tags: __wprm( 'Tags' ),
    nutrition: __wprm( 'Nutrition facts' ),
    image: __wprm( 'Photo' ),
} );

/**
 * What the recipe has now, per field, for the "Replaces the current …" lines.
 *
 * @param {Object} recipe
 * @return {Object}
 */
const getCurrent = ( recipe ) => ( {
    name: hasText( recipe.name ),
    summary: hasText( recipe.summary ),
    times: TIME_KEYS.filter( ( key ) => 0 < parseInt( recipe[ key ] ) ),
    customTimes: getCustomTimes( recipe ).some( ( time ) => time && 0 < parseInt( time.time ) ),
    servings: 0 < parseFloat( recipe.servings ) || hasText( recipe.servings_unit ),
    // Any row that holds something: also a group, an amount without a name, a step that is only a photo.
    equipment: ( recipe.equipment || [] ).some( ( item ) => item && ! isEmptyRow( item ) ),
    ingredients: ( recipe.ingredients_flat || [] ).some( ( row ) => row && ( 'group' === row.type ? hasText( row.name ) : ! isEmptyRow( row ) ) ),
    instructions: ( recipe.instructions_flat || [] ).some( ( row ) => row && ( hasText( row.text ) || hasStepExtras( row ) ) ),
    // The stored notes, not their text: notes that are only a photo are notes too.
    notes: 'string' === typeof recipe.notes && '' !== recipe.notes.trim(),
    image: 0 < parseInt( recipe.image_id ) || hasText( recipe.image_url ),
    nutrition: !! ( recipe.nutrition && hasText( recipe.nutrition.calories ) ),
    tags: recipe.tags || {},
} );

/**
 * The quiet line under a field that would overwrite what the recipe has, or ''.
 *
 * @param {string} field   Field or AI part.
 * @param {Object} current From getCurrent().
 * @param {Object} incoming What would go in: for 'details' and 'times' the recipe fields, for
 *                          'tags' the tags.
 * @return {string}
 */
const getReplacesText = ( field, current, incoming = {} ) => {
    switch ( field ) {
        case 'name':
            return current.name ? __wprm( 'Replaces the current name' ) : '';
        case 'summary':
            return current.summary ? __wprm( 'Replaces the current summary' ) : '';
        case 'details': {
            const name = current.name && hasText( incoming.name );
            const summary = current.summary && hasText( incoming.summary );
            if ( name && summary ) {
                return __wprm( 'Replaces the current name and summary' );
            }
            return name ? __wprm( 'Replaces the current name' ) : ( summary ? __wprm( 'Replaces the current summary' ) : '' );
        }
        case 'times': {
            const times = current.times.some( ( key ) => 0 < parseInt( incoming[ key ] ) )
                || ( current.customTimes && Array.isArray( incoming.custom_times ) && 0 < incoming.custom_times.length );
            const servings = current.servings && 0 < parseFloat( incoming.servings );
            if ( times && servings ) {
                return __wprm( 'Replaces the current times and servings' );
            }
            return times ? __wprm( 'Replaces the current times' ) : ( servings ? __wprm( 'Replaces the current servings' ) : '' );
        }
        case 'equipment':
            return current.equipment ? __wprm( 'Replaces the current equipment' ) : '';
        case 'ingredients':
            return current.ingredients ? __wprm( 'Replaces the current ingredients' ) : '';
        case 'instructions':
            return current.instructions ? __wprm( 'Replaces the current instructions' ) : '';
        case 'notes':
            return current.notes ? __wprm( 'Replaces the current notes' ) : '';
        case 'image':
            return current.image ? __wprm( 'Replaces the current photo' ) : '';
        case 'nutrition':
            return current.nutrition ? __wprm( 'Replaces the current nutrition facts' ) : '';
        case 'tags':
            return Object.keys( incoming || {} ).some( ( key ) => Array.isArray( current.tags[ key ] ) && current.tags[ key ].length )
                ? __wprm( 'Replaces the current terms in these categories' )
                : '';
        default:
            return '';
    }
};

/**
 * The recipe fields a part of an AI answer sets: what its review shows, and nothing else. An
 * empty value or a time of 0 in the answer sets nothing, so it can't take the place of what
 * the recipe has without being seen; servings without a unit keep the recipe's unit.
 *
 * @param {Object} imported The imported recipe.
 * @param {string} part     One of AI_PARTS.
 * @return {Object} Recipe fields, none when the answer has nothing for this part.
 */
const getAiFields = ( imported, part ) => {
    const fields = {};
    const some = ( value, test ) => Array.isArray( value ) && value.some( test );

    switch ( part ) {
        case 'details':
            [ 'name', 'summary' ].filter( ( key ) => hasText( imported[ key ] ) ).forEach( ( key ) => {
                fields[ key ] = imported[ key ];
            } );
            break;
        case 'times': {
            TIME_KEYS.filter( ( key ) => 0 < parseInt( imported[ key ] ) ).forEach( ( key ) => {
                fields[ key ] = imported[ key ];
            } );

            // As a list: it takes the place of the recipe's custom times (time-text.js).
            const customTimes = getCustomTimes( imported ).filter( ( time ) => time && 0 < parseInt( time.time ) );
            if ( customTimes.length ) {
                fields.custom_times = customTimes;
            }

            if ( 0 < parseFloat( imported.servings ) ) {
                fields.servings = imported.servings;

                if ( hasText( imported.servings_unit ) ) {
                    fields.servings_unit = imported.servings_unit;
                    if ( hasText( imported.servings_unit_plural ) ) {
                        fields.servings_unit_plural = imported.servings_unit_plural;
                    }
                }
            }
            break;
        }
        case 'equipment':
            if ( some( imported.equipment, ( item ) => item && item.name ) ) {
                fields.equipment = imported.equipment.filter( ( item ) => item && item.name );
            }
            break;
        case 'ingredients':
            if ( some( imported.ingredients_flat, ( row ) => row && ( row.name || row.amount ) ) ) {
                fields.ingredients_flat = imported.ingredients_flat;
            }
            break;
        case 'instructions':
            if ( some( imported.instructions_flat, ( row ) => row && ( row.text || row.name ) ) ) {
                fields.instructions_flat = imported.instructions_flat;
            }
            break;
        case 'notes':
            if ( hasText( imported.notes ) ) {
                fields.notes = imported.notes;
            }
            break;
        case 'tags':
            if ( 0 < getTagItems( imported ).length ) {
                fields.tags = imported.tags;
            }
            break;
        case 'nutrition': {
            const nutrition = imported.nutrition && 'object' === typeof imported.nutrition ? imported.nutrition : {};
            const keys = Object.keys( nutrition ).filter( ( key ) => hasText( nutrition[ key ] ) );

            if ( keys.length ) {
                fields.nutrition = keys.reduce( ( all, key ) => ( { ...all, [ key ]: nutrition[ key ] } ), {} );
            }
            break;
        }
    }

    return fields;
};

/**
 * The parts an AI answer holds.
 *
 * @param {Object} recipe The imported recipe.
 * @return {Array} Part ids, in the order they are shown.
 */
const getAiParts = ( recipe ) => ( recipe ? AI_PARTS.filter( ( part ) => 0 < Object.keys( getAiFields( recipe, part ) ).length ) : [] );

/**
 * "Paste your recipe" and "Import with AI" in one window (docs/plans/archive/20.0.0-recipe-modal.md,
 * section 4.5): the pasted text on one side, what goes into the recipe on the other. Section
 * headings in the text are recognized as it changes (recognize.js); text can also be chosen by
 * hand: selecting it shows the fields it can go to next to the selection (selection.js), and
 * recognition leaves a field chosen that way alone; text that goes to a field has that field's
 * tint in the text and its dot on the other side (marks.js); the lines of a
 * list become rows with Paste list's rules (paste-list/lines.js), and corrections in the rows
 * and fields stay with their text while the rest of the text changes. What the review shows
 * is what goes into the recipe: nothing is set that it doesn't show. With AI available, "Import with AI" runs on
 * click and its answer is shown next to the recognized text, a checkbox per part.
 *
 * @param {Object}   props
 * @param {string}   props.mode    'paste' or 'ai': which action is the primary button.
 * @param {Object}   props.recipe  The recipe in the editor, for the "Replaces the current …" lines.
 * @param {Function} props.onApply Called with ( fields, 'text' | 'ai' ): the recipe fields to set.
 *                                 False when the recipe can't take them now; the dialog stays.
 * @param {Function} props.onClose Close without changing the recipe.
 */
const PasteRecipeDialog = ( props ) => {
    const { aiAvailable } = getModalConfig();
    const labels = getLabels();
    const recipe = props.recipe || {};
    const current = useMemo( () => getCurrent( recipe ), [ recipe ] );
    const sentences = 'undefined' !== typeof wprm_admin_modal && wprm_admin_modal.settings && 'punctuation' === wprm_admin_modal.settings.import_instructions_split;
    const useDays = !! ( wprm_admin.settings && wprm_admin.settings.recipe_times_use_days );

    // "Back to typing" keeps the text for the next time the dialog opens in this editor (Shell.js).
    const [ text, setText ] = useState( () => props.initialText || '' );
    // What recognition is not sure about (recognize.js, "Not sure"), by the item's stable key:
    // 'notes' or 'leave'.
    const [ unsureChoices, setUnsureChoices ] = useState( {} );
    // The "Not sure" control that gets focus after the next render: { key, control }, or null.
    const [ focusUnsure, setFocusUnsure ] = useState( null );
    const resultSide = useRef( null );
    // Field => text chosen or typed by hand; recognition doesn't change these.
    const [ manual, setManual ] = useState( {} );
    // Field => the text it had from the recipe text when a correction was typed in it. The
    // correction stays while that text is the same, like a row's stays with its line.
    const [ typed, setTyped ] = useState( {} );
    // Field => 'selection' or 'all' for what was chosen by hand, for the quiet line that says so.
    const [ chosen, setChosen ] = useState( {} );
    // Field => { start, end } of the text chosen for it by hand, which the field follows while
    // the text changes.
    const [ picked, setPicked ] = useState( {} );
    // Field => true for fields left out with their remove control.
    const [ left, setLeft ] = useState( {} );
    const [ rows, setRows ] = useState( { equipment: [], ingredients: [], instructions: [] } );
    // Which result shows once there is an AI import: 'text' or 'ai'.
    const [ view, setView ] = useState( 'text' );
    // The text the last AI import was asked for, or null before the first.
    const [ aiText, setAiText ] = useState( null );
    const [ parts, setParts ] = useState( {} );
    const [ applying, setApplying ] = useState( false );
    const [ applyFailure, setApplyFailure ] = useState( null );
    const [ hint, setHint ] = useState( '' );
    const [ announcement, setAnnouncement ] = useState( '' );
    const [ focusResult, setFocusResult ] = useState( false );
    // The step whose field gets focus once its line was split into steps, or null.
    const [ focusStep, setFocusStep ] = useState( null );

    // The selection whose field buttons show: { start, end, backward, point }, or null.
    const [ picking, setPicking ] = useState( null );

    const nextId = useRef( 0 );
    const textField = useRef( null );
    const stepList = useRef( null );
    // While a line is split into steps: the texts between the one before and the one after.
    const splitting = useRef( null );
    const textSide = useRef( null );
    const picker = useRef( null );
    const marksLayer = useRef( null );
    // While the mouse button is down the selection is still being made.
    const pointerDown = useRef( false );
    // Where the mouse button was let go, for the selection that made.
    const pointer = useRef( null );
    // The selection whose buttons were used or closed, which doesn't show them again.
    const dismissed = useRef( null );
    // The selection right before the edit that is coming, or null.
    const beforeEdit = useRef( null );
    const resultHeading = useRef( null );
    // The text each list's rows were made from last.
    const rowSources = useRef( { equipment: '', ingredients: '', instructions: '' } );
    // Choices by hand that went with their text, by the text before that edit: undo brings
    // the text back, and its choices with it.
    const dropped = useRef( [] );
    // Counts the runs of the ingredient parser: an answer for an older run is not used.
    const applyRun = useRef( 0 );
    const mounted = useRef( true );
    useEffect( () => () => {
        mounted.current = false;
    }, [] );

    const ai = useAIRecipeImport();

    const recognizeOptions = useMemo( () => {
        const words = getTimeWords();

        return {
            headings: {
                ingredients: [ __wprm( 'Ingredients' ) ],
                instructions: [ __wprm( 'Instructions' ) ],
                equipment: [ __wprm( 'Equipment' ) ],
                notes: [ __wprm( 'Notes' ) ],
            },
            labels: {
                prep_time: [ __wprm( 'Prep Time' ) ],
                cook_time: [ __wprm( 'Cook Time' ) ],
                total_time: [ __wprm( 'Total Time' ) ],
                servings: [ __wprm( 'Servings' ) ],
            },
            parseTime: ( value ) => parseTime( value, words ),
        };
    }, [] );
    const recognize = ( value ) => recognizeRecipe( value, recognizeOptions );
    const recognized = useMemo( () => recognize( text ), [ text ] );

    // The text recognition has for a field, or null.
    const recognizedFor = ( field, rec ) => {
        if ( rec.sections.hasOwnProperty( field ) ) {
            return rec.sections[ field ];
        }
        return rec.hasOwnProperty( field ) ? rec[ field ] : null;
    };

    /**
     * The text a field gets: chosen by hand, recognized, or nothing.
     */
    const sourceFor = ( field, rec, man, lft ) => {
        if ( lft[ field ] ) {
            return null;
        }
        return man.hasOwnProperty( field ) ? man[ field ] : recognizedFor( field, rec );
    };

    // The rows follow their lists' text; a row whose line is still there keeps what was set in
    // it. A list whose text is the same is left as it is, whatever else changed.
    const syncRows = ( rec, man, lft ) => {
        const before = rowSources.current;
        const sources = LIST_FIELDS.reduce( ( all, field ) => ( { ...all, [ field ]: sourceFor( field, rec, man, lft ) || '' } ), {} );

        if ( LIST_FIELDS.every( ( field ) => sources[ field ] === before[ field ] ) ) {
            return;
        }
        rowSources.current = sources;

        setRows( ( currentRows ) => LIST_FIELDS.reduce( ( all, field ) => {
            if ( sources[ field ] === before[ field ] ) {
                all[ field ] = currentRows[ field ];
                return all;
            }

            const items = sources[ field ] ? getItems( sources[ field ], { field, sentences: 'instructions' === field && sentences, parseEquipment } ) : [];

            all[ field ] = reconcileRows( currentRows[ field ], items, ( item ) => createRow( item, 'instructions', ++nextId.current ) );
            return all;
        }, {} ) );
    };

    // Show the field buttons for what is selected in the text now, or take them away.
    const updatePicking = ( onFocus ) => {
        const element = textField.current;
        if ( ! mounted.current || ! element || pointerDown.current ) {
            return;
        }

        const range = getTrimmedRange( element.value, element.selectionStart, element.selectionEnd );
        if ( ! range ) {
            // Safari reports no selection while the field takes focus and puts it back after,
            // which is not the selection going away.
            if ( true !== onFocus ) {
                dismissed.current = null;
            }
            setPicking( null );
            return;
        }
        if ( dismissed.current && dismissed.current.start === range.start && dismissed.current.end === range.end ) {
            return;
        }

        const backward = 'backward' === element.selectionDirection;
        const point = pointer.current;
        dismissed.current = null;
        setPicking( ( now ) => ( now && now.start === range.start && now.end === range.end ? now : { ...range, backward, point } ) );
    };

    // Take the buttons away until something else is selected.
    const dismissPicking = () => {
        const element = textField.current;
        if ( element ) {
            dismissed.current = getTrimmedRange( element.value, element.selectionStart, element.selectionEnd );
            if ( picker.current && picker.current.contains( document.activeElement ) ) {
                element.focus();
            }
        }
        setPicking( null );
    };

    const startPointerSelection = ( event ) => {
        const doc = event.currentTarget.ownerDocument;
        const onUp = ( up ) => {
            doc.removeEventListener( 'mouseup', onUp, true );
            pointerDown.current = false;
            pointer.current = { x: up.clientX, y: up.clientY };
            updatePicking();
            // Once more when the browser is done: a click inside a selection clears it late.
            window.setTimeout( () => {
                updatePicking();
                pointer.current = null;
            }, 0 );
        };

        pointerDown.current = true;
        pointer.current = null;
        dismissed.current = null;
        setPicking( null );
        doc.addEventListener( 'mouseup', onUp, true );
    };

    const placePicker = () => {
        const element = textField.current;
        const box = picker.current;
        const side = textSide.current;
        if ( ! picking || ! element || ! box || ! side ) {
            return;
        }

        const field = element.getBoundingClientRect();
        box.style.maxWidth = `${ field.width }px`;

        const lines = getSelectionLines( element, picking.start, picking.end );
        if ( ! lines ) {
            return;
        }

        const bounds = side.getBoundingClientRect();
        const position = getBoxPosition( {
            lines,
            field,
            bounds,
            size: box.getBoundingClientRect(),
            point: picking.point,
            backward: picking.backward,
        } );

        box.style.left = `${ position.left - bounds.left - side.clientLeft }px`;
        box.style.top = `${ position.top - bounds.top - side.clientTop }px`;
    };
    useLayoutEffect( placePicker, [ picking ] );
    // For the listeners below, which outlive a render.
    const placePickerRef = useRef( placePicker );
    placePickerRef.current = placePicker;

    const isPicking = !! picking;
    useEffect( () => {
        const side = textSide.current;
        if ( ! isPicking || ! side ) {
            return undefined;
        }

        // On the element, ahead of the dialog's own Escape (shell/layers.js): one Escape takes
        // the buttons away, the next one closes the dialog.
        const onKeyDown = ( event ) => {
            if ( 'Escape' === event.key ) {
                event.preventDefault();
                event.stopPropagation();
                dismissPicking();
            }
        };
        const onResize = () => placePickerRef.current();

        side.addEventListener( 'keydown', onKeyDown );
        window.addEventListener( 'resize', onResize );

        return () => {
            side.removeEventListener( 'keydown', onKeyDown );
            window.removeEventListener( 'resize', onResize );
        };
    }, [ isPicking ] );

    // The browser's own `select` also comes for Select All from a menu.
    useEffect( () => {
        const element = textField.current;
        if ( ! element ) {
            return undefined;
        }

        // What is selected right before an edit is what the edit replaces. Undo and redo
        // change text elsewhere.
        const onBeforeInput = ( event ) => {
            beforeEdit.current = /^history/.test( event.inputType || '' ) ? null : { start: element.selectionStart, end: element.selectionEnd };
        };

        element.addEventListener( 'select', updatePicking );
        element.addEventListener( 'beforeinput', onBeforeInput );
        return () => {
            element.removeEventListener( 'select', updatePicking );
            element.removeEventListener( 'beforeinput', onBeforeInput );
        };
    }, [] );

    // With the keyboard the buttons are the next stop after the text.
    const pickingByKeyboard = isPicking && ! picking.point;
    useEffect( () => {
        if ( pickingByKeyboard ) {
            setAnnouncement( __wprm( 'Text selected. Press Tab to choose where it goes.' ) );
        }
    }, [ pickingByKeyboard ] );

    // The text of a selection as a field's value.
    const cleanSelection = ( field, selection ) => ( 'name' === field
        ? selection.replace( /\s+/g, ' ' ).trim()
        : selection.split( /\r\n|\r|\n/ ).map( ( line ) => line.trim() ).join( '\n' ).trim() );

    // The text a field has from the recipe text: what was chosen for it by hand, or recognized.
    const baseFor = ( field, value, ranges, rec ) => ( ranges[ field ]
        ? cleanSelection( field, value.substring( ranges[ field ].start, ranges[ field ].end ) )
        : recognizedFor( field, rec ) );

    const changeText = ( value, hint = {} ) => {
        const rec = recognize( value );
        const nextPicked = {};
        const nextManual = { ...manual };
        const nextChosen = { ...chosen };
        const nextTyped = { ...typed };
        const lost = {};

        // An edit made of several, like a line split into steps: one text per edit.
        const path = [ text, ...( hint.through || [] ), value ];

        // What was chosen by hand stays with its text: it moves along, takes what is typed in
        // it, and goes when its text does, which gives the field back to recognition.
        Object.keys( picked ).forEach( ( field ) => {
            let range = picked[ field ];

            for ( let step = 1; step < path.length && range; step++ ) {
                range = shiftRange( range, path[ step - 1 ], path[ step ], hint.through ? {} : hint ).range;
            }

            if ( range ) {
                nextPicked[ field ] = range;
                return;
            }
            lost[ field ] = picked[ field ];
            delete nextManual[ field ];
            delete nextChosen[ field ];
            delete nextTyped[ field ];
        } );

        // Undo brings the text back as it was: what was chosen in it comes back with it.
        const back = dropped.current.find( ( entry ) => entry.text === value );
        if ( back ) {
            Object.keys( back.picked ).filter( ( field ) => ! nextPicked[ field ] && ! left[ field ] ).forEach( ( field ) => {
                nextPicked[ field ] = back.picked[ field ];
                nextChosen[ field ] = back.chosen[ field ];
                delete nextTyped[ field ];
            } );
            dropped.current = dropped.current.filter( ( entry ) => entry !== back );
        }
        if ( Object.keys( lost ).length ) {
            dropped.current = [ { text, picked: lost, chosen: { ...chosen } }, ...dropped.current ].slice( 0, 10 );
        }

        // A correction typed in a field stays while the text it corrected is the same. When
        // that changes, like with another recipe pasted over this one, the field follows the
        // text again.
        Object.keys( nextTyped ).forEach( ( field ) => {
            if ( baseFor( field, value, nextPicked, rec ) !== nextTyped[ field ] ) {
                delete nextTyped[ field ];
                delete nextManual[ field ];
            }
        } );
        Object.keys( nextPicked ).filter( ( field ) => ! nextTyped.hasOwnProperty( field ) ).forEach( ( field ) => {
            nextManual[ field ] = baseFor( field, value, nextPicked, rec );
        } );

        dismissed.current = null;
        setText( value );
        setPicked( nextPicked );
        setManual( nextManual );
        setChosen( nextChosen );
        setTyped( nextTyped );
        setHint( '' );
        setApplyFailure( null );
        syncRows( rec, nextManual, left );
    };

    // Use the selection, or all of the text, as a field. It replaces what recognition found there.
    const assign = ( field, all = false ) => {
        const element = textField.current;
        const range = all
            ? getTrimmedRange( text, 0, text.length )
            : ( element ? getTrimmedRange( element.value, element.selectionStart, element.selectionEnd ) : null );

        if ( ! range ) {
            return;
        }

        const value = cleanSelection( field, text.substring( range.start, range.end ) );
        const nextManual = { ...manual, [ field ]: value };
        const nextLeft = { ...left };
        delete nextLeft[ field ];
        // Last in the list: where two choices overlap, the tint is that of the latest one.
        const nextPicked = { ...picked };
        delete nextPicked[ field ];
        nextPicked[ field ] = range;
        const nextTyped = { ...typed };
        delete nextTyped[ field ];

        setPicked( nextPicked );
        setManual( nextManual );
        setTyped( nextTyped );
        setLeft( nextLeft );
        setChosen( { ...chosen, [ field ]: all ? 'all' : 'selection' } );
        setHint( '' );
        setView( 'text' );
        syncRows( recognized, nextManual, nextLeft );
        setAnnouncement( formatText( all ? __wprm( '%field% set from all of the text.' ) : __wprm( '%field% set from the selected text.' ), { field: labels[ field ] } ) );
        dismissPicking();
        if ( all ) {
            // The button that was pressed is gone with the empty state.
            setFocusResult( true );
        }
    };

    // Leave a field out again. Recognition doesn't bring it back; choosing it by hand does,
    // and so does putting it back.
    const leaveOut = ( field ) => {
        const nextManual = { ...manual };
        delete nextManual[ field ];
        const nextLeft = { ...left, [ field ]: true };
        const nextPicked = { ...picked };
        delete nextPicked[ field ];
        const nextTyped = { ...typed };
        delete nextTyped[ field ];

        setPicked( nextPicked );
        setManual( nextManual );
        setTyped( nextTyped );
        setLeft( nextLeft );
        setChosen( { ...chosen, [ field ]: false } );
        syncRows( recognized, nextManual, nextLeft );
        setAnnouncement( formatText( __wprm( '%field% left out.' ), { field: labels[ field ] } ) );
        setFocusResult( true );
    };

    // Take a field that was left out back in, as recognition has it.
    const putBack = ( field ) => {
        const nextLeft = { ...left };
        delete nextLeft[ field ];

        setLeft( nextLeft );
        syncRows( recognized, manual, nextLeft );
        setAnnouncement( formatText( __wprm( '%field% put back.' ), { field: labels[ field ] } ) );
        // The button that was pressed is gone.
        setFocusResult( true );
    };

    // A button that turns disabled while the import or the ingredient parser runs drops the focus
    // on the page, where Escape and Tab no longer reach the dialog: the result side gets it.
    useEffect( () => {
        const active = document.activeElement;
        if ( ( ai.importing || applying ) && ( ! active || active === document.body || active.disabled ) ) {
            setFocusResult( true );
        }
    }, [ ai.importing, applying ] );

    useEffect( () => {
        if ( focusResult && resultHeading.current ) {
            resultHeading.current.focus();
            setFocusResult( false );
        }
    }, [ focusResult ] );

    const changeValue = ( field, value ) => {
        setManual( ( values ) => ( { ...values, [ field ]: value } ) );
        if ( ! typed.hasOwnProperty( field ) ) {
            setTyped( { ...typed, [ field ]: baseFor( field, text, picked, recognized ) } );
        }
    };

    // Where the steps are in the recipe text: what was chosen as instructions, or the lines
    // recognition used for them.
    const stepsRange = () => {
        if ( picked.instructions ) {
            return picked.instructions;
        }

        const marks = recognized.marks.filter( ( mark ) => 'instructions' === mark.field );
        return marks.length ? { start: marks[0].start, end: marks[ marks.length - 1 ].end } : null;
    };

    /**
     * Where a step's line can be split into a step per sentence, for its "Split into … steps"
     * link. Not when steps are split at sentences already, nor for a step that was corrected:
     * its line would start over.
     *
     * @param {Object} row    Row of the instructions.
     * @param {string} source The text the rows were made from.
     * @return {Object|null} `{ start, breaks }`: where the line starts in the recipe text and
     *                       the places in it to make a line break of (getSentenceBreaks()).
     */
    const getStepSplit = ( row, source ) => {
        if ( sentences || row.edited || ! source ) {
            return null;
        }

        const line = source.split( /\r\n|\r|\n/ )[ row.source ];
        if ( ! line || ! getSentenceBreaks( line.trim() ).length ) {
            return null;
        }

        const place = locateLine( text, source, row.source, stepsRange() );
        if ( ! place ) {
            return null;
        }

        const breaks = getSentenceBreaks( text.substring( place.start, place.end ) );
        return breaks.length ? { start: place.start, breaks } : null;
    };

    // Put each sentence of a step on its own line in the recipe text; its rows follow, like
    // for any other edit of the text. As typed, so undo in the text takes it back.
    const splitStep = ( index, split ) => {
        const texts = splitAtBreaks( text, split.start, split.breaks );
        const value = texts[ texts.length - 1 ];
        const through = texts.slice( 0, -1 );
        const from = split.start + split.breaks[0].start;
        const to = split.start + split.breaks[ split.breaks.length - 1 ].end;

        splitting.current = through;
        const typedIn = replaceTyped( textField.current, from, to, value.substring( from, value.length - ( text.length - to ) ) );
        splitting.current = null;

        if ( ! typedIn ) {
            changeText( value, { through } );
        }

        setAnnouncement( formatText( __wprm( 'Split into %count% steps.' ), { count: split.breaks.length + 1 } ) );
        setFocusStep( index );
    };

    useEffect( () => {
        if ( null === focusStep ) {
            return;
        }

        const item = stepList.current ? stepList.current.children[ focusStep ] : null;
        const field = item ? item.querySelector( 'textarea, input[type="text"]' ) : null;
        if ( field ) {
            field.focus();
        }
        setFocusStep( null );
    }, [ focusStep ] );

    const changeRow = ( field, id, change ) => setRows( ( currentRows ) => ( {
        ...currentRows,
        [ field ]: currentRows[ field ].map( ( row ) => ( id === row.id ? { ...row, ...change } : row ) ),
    } ) );

    // What "From the text" holds now.
    const valueOf = ( field ) => {
        const source = sourceFor( field, recognized, manual, left );
        return null === source ? '' : source;
    };
    // The times and servings found in the text, as recipe fields. Servings without a unit
    // keep the unit the recipe has.
    const timeFields = {
        ...recognized.times,
        ...( recognized.servings && { servings: recognized.servings.servings } ),
        ...( recognized.servings && recognized.servings.unit && { servings_unit: recognized.servings.unit } ),
    };
    const hasTimes = ! left.times && 0 < Object.keys( timeFields ).length;
    // The fields with something to fill in.
    const filled = TEXT_FIELDS.filter( ( field ) => {
        if ( 'times' === field ) {
            return hasTimes;
        }
        if ( LIST_FIELDS.includes( field ) ) {
            return 0 < rows[ field ].length;
        }
        return '' !== `${ valueOf( field ) }`.trim();
    } );
    // "Not sure": what recognition did not guess into a field, until the person says. Without
    // headings, once anything goes in, every line that is not placed is asked about: a line
    // chosen by hand is placed, and so is what recognition found (also when left out, which the
    // person decided).
    const pickedRanges = Object.keys( picked ).map( ( field ) => picked[ field ] );
    const coveredByPick = ( item ) => pickedRanges.some( ( range ) => range.start < item.end && range.end > item.start );
    const unsure = useMemo( () => {
        const items = ( recognized.unsure || [] ).filter( ( item ) => 'line' !== item.kind || ! coveredByPick( item ) );

        if ( recognized.found || ! filled.length ) {
            return items;
        }

        const seen = {};
        const free = findUnplaced( text, [ ...recognized.marks, ...pickedRanges ] ).map( ( item ) => {
            const base = `free:${ item.text }`;
            seen[ base ] = ( seen[ base ] || 0 ) + 1;
            return { ...item, key: `${ base }#${ seen[ base ] }` };
        } );

        return [ ...items, ...free ].sort( ( a, b ) => a.start - b.start );
    }, [ text, recognized, picked, filled.join( ',' ) ] );
    const unsurePending = unsure.filter( ( item ) => ! unsureChoices[ item.key ] );
    const unsureNotes = unsure.filter( ( item ) => 'notes' === unsureChoices[ item.key ] ).map( ( item ) => item.text );
    // Notes that go in without a Notes row from the text are added to the notes the recipe has:
    // any stored notes, also notes that are only a photo (which have no text).
    const storedNotes = 'string' === typeof recipe.notes ? recipe.notes.trim() : '';
    const addsToNotes = 0 < unsureNotes.length && ! filled.includes( 'notes' ) && '' !== storedNotes;
    // A field that was emptied by hand stays to be typed in; it fills in nothing.
    const shown = TEXT_FIELDS.filter( ( field ) => filled.includes( field ) || ( ! left[ field ] && typed.hasOwnProperty( field ) ) );
    // What was left out and is still in the text, to put back.
    const restorable = TEXT_FIELDS.filter( ( field ) => {
        if ( ! left[ field ] ) {
            return false;
        }
        return 'times' === field ? 0 < Object.keys( timeFields ).length : '' !== `${ recognizedFor( field, recognized ) || '' }`.trim();
    } );

    // AI.
    const aiParts = getAiParts( ai.importedRecipe );
    const aiImage = !! ai.importedRecipe && 0 < ai.imageUrls.length;
    const aiStale = !! ai.importedRecipe && null !== aiText && aiText !== text;

    useEffect( () => {
        if ( ai.importedRecipe ) {
            setParts( getAiParts( ai.importedRecipe ).reduce( ( all, part ) => ( { ...all, [ part ]: true } ), {} ) );
            setAnnouncement( __wprm( 'Imported with AI. Choose what goes into the recipe.' ) );
        }
    }, [ ai.importedRecipe ] );

    useEffect( () => {
        if ( ai.error ) {
            setAnnouncement( '' );
        }
    }, [ ai.error ] );

    const importWithAi = () => {
        if ( ! text.trim() ) {
            setHint( __wprm( 'Paste or type a recipe first.' ) );
            if ( textField.current ) {
                textField.current.focus();
            }
            return;
        }

        setHint( '' );
        setApplyFailure( null );
        setAiText( text );
        setView( 'ai' );
        setAnnouncement( __wprm( 'Importing recipe with AI...' ) );
        ai.importRecipe( text );
    };

    const cancelAi = () => {
        ai.cancelImport();
        setAiText( null );
        setView( 'text' );
        setAnnouncement( __wprm( 'Import with AI stopped.' ) );
        if ( textField.current ) {
            textField.current.focus();
        }
    };

    // What is announced once the found fields stay the same for a moment.
    const shownKey = filled.join( ',' );
    const lastShown = useRef( '' );
    useEffect( () => {
        if ( 'text' !== view || shownKey === lastShown.current ) {
            return undefined;
        }

        const timer = setTimeout( () => {
            lastShown.current = shownKey;
            setAnnouncement( filled.length ? formatText( __wprm( 'Found: %fields%' ), { fields: filled.map( ( field ) => labels[ field ] ).join( ', ' ) } ) : '' );
        }, ANNOUNCE_DELAY );

        return () => clearTimeout( timer );
    }, [ shownKey, view ] );

    // Applying.
    const showingAi = 'ai' === view && !! aiText;

    // The text that goes to a field has that field's tint: the lines recognition used, unless
    // the field was chosen by hand or left out, and then what was chosen by hand. Not while the
    // AI's answer shows, which is not made of these lines.
    const segments = useMemo( () => {
        if ( showingAi ) {
            return [ { text, field: null } ];
        }

        return getSegments( text, [
            ...recognized.marks.filter( ( mark ) => ! left[ mark.field ] && ! picked[ mark.field ] ),
            ...Object.keys( picked ).map( ( field ) => ( { field, ...picked[ field ] } ) ),
        ] );
    }, [ text, recognized, left, picked, showingAi ] );

    // The tints sit where the text is: same font, padding and width, scrolled along.
    const syncMarks = ( styles = false ) => {
        const element = textField.current;
        const layer = marksLayer.current;
        if ( ! element || ! layer ) {
            return;
        }

        if ( styles ) {
            const style = window.getComputedStyle( element );
            TEXT_LAYOUT.forEach( ( property ) => {
                layer.style[ property ] = style[ property ];
            } );
            [ 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderRadius' ].forEach( ( property ) => {
                layer.style[ property ] = style[ property ];
            } );
        }

        // Over the text and not its scrollbar, which takes its width from the text and is on
        // the left of a right-to-left field (clientLeft has it then, with the border).
        const borderLeft = parseFloat( layer.style.borderLeftWidth ) || 0;
        const borderRight = parseFloat( layer.style.borderRightWidth ) || 0;
        layer.style.left = `${ element.clientLeft - borderLeft }px`;
        layer.style.width = `${ element.clientWidth + borderLeft + borderRight }px`;
        layer.style.height = `${ element.offsetHeight }px`;
        layer.scrollTop = element.scrollTop;
        layer.scrollLeft = element.scrollLeft;
    };
    useLayoutEffect( () => {
        const element = textField.current;
        syncMarks( true );

        // The field's size and font change with the window: stacked, or a phone.
        if ( ! element || 'undefined' === typeof ResizeObserver ) {
            return undefined;
        }
        const observer = new ResizeObserver( () => syncMarks( true ) );
        observer.observe( element );
        return () => observer.disconnect();
    }, [] );
    useLayoutEffect( () => syncMarks() );

    // A change to what is reviewed while the ingredient parser runs: its answer is for what
    // was there before, and is not used.
    const stopApplying = () => {
        applyRun.current++;
        setApplying( false );
    };
    useEffect( () => {
        if ( applying ) {
            stopApplying();
        }
    }, [ text, manual, left, rows, view ] );
    const canApply = ! applying && ! ai.importing && ( showingAi
        ? !! ai.importedRecipe && ( aiParts.some( ( part ) => parts[ part ] ) || !! ai.selectedImageUrl )
        // Text that is "not sure" is decided first: it is never dropped or guessed.
        : ( 0 < filled.length || 0 < unsureNotes.length ) && 0 === unsurePending.length );

    // Hand the fields to the editor, which may not be able to take them now.
    const fillIn = ( fields, kind ) => {
        if ( false === props.onApply( fields, kind ) ) {
            setHint( __wprm( 'The recipe is being updated. Try again in a moment.' ) );
        }
    };

    const applyAi = () => {
        const imported = ai.importedRecipe;
        const fields = {};

        // The checked parts, each with what its review shows.
        aiParts.filter( ( part ) => parts[ part ] ).forEach( ( part ) => {
            Object.assign( fields, getAiFields( imported, part ) );
        } );

        // Only the categories in the answer change.
        if ( fields.tags ) {
            fields.tags = { ...( recipe.tags || {} ), ...fields.tags };
        }
        if ( fields.nutrition && 'object' === typeof fields.nutrition ) {
            fields.nutrition = { ...( recipe.nutrition || {} ), ...fields.nutrition };
        }
        if ( ai.selectedImageUrl ) {
            fields.image_id = 0;
            fields.image_url = ai.selectedImageUrl;
        }

        fillIn( fields, 'ai' );
    };

    const groupName = ( row ) => ( row.edited ? `${ row.fields.text }`.replace( /\s*:+$/, '' ).trim() : getGroupName( row ) );

    const applyText = () => {
        const fields = {};

        if ( filled.includes( 'name' ) ) {
            fields.name = `${ valueOf( 'name' ) }`.replace( /\s+/g, ' ' ).trim();
        }
        if ( filled.includes( 'summary' ) ) {
            const summary = `${ valueOf( 'summary' ) }`.trim();
            fields.summary = /\n/.test( summary ) ? textToParagraphs( summary ) : textToHtml( summary );
        }
        if ( filled.includes( 'notes' ) || unsureNotes.length ) {
            // The text put in the notes comes after the notes of the text. Without a Notes row
            // (and its "Replaces the current notes") it comes after the notes the recipe has.
            const notes = [ filled.includes( 'notes' ) ? `${ valueOf( 'notes' ) }`.trim() : '', ...unsureNotes ].filter( Boolean );
            fields.notes = `${ addsToNotes ? recipe.notes : '' }${ textToParagraphs( notes.join( '\n\n' ) ) }`;
        }
        if ( hasTimes ) {
            Object.assign( fields, timeFields );
        }
        if ( rows.equipment.length ) {
            fields.equipment = rows.equipment.map( ( row, index ) => {
                const parsed = { amount: '', name: row.fields.text, notes: '', ...parseEquipment( row.fields.text ) };
                return Object.keys( parsed ).reduce( ( item, key ) => ( { ...item, [ key ]: 'string' === typeof parsed[ key ] ? textToHtml( parsed[ key ] ) : parsed[ key ] } ), { uid: index } );
            } );
        }
        if ( rows.instructions.length ) {
            fields.instructions_flat = rows.instructions.map( ( row, index ) => ( isGroupRow( row )
                ? { uid: index, type: 'group', name: textToHtml( groupName( row ) ) }
                : { uid: index, type: 'instruction', text: textToParagraphs( row.fields.text ), image: 0, image_url: '' } ) );
        }

        if ( ! rows.ingredients.length ) {
            fillIn( fields, 'text' );
            return;
        }

        // Ingredient lines are split into amount, unit, name and notes on the server first.
        const ingredients = rows.ingredients.map( ( row, index ) => ( isGroupRow( row )
            ? { uid: index, type: 'group', name: textToHtml( groupName( row ) ) }
            : { uid: index, type: 'ingredient', amount: '', unit: '', name: textToHtml( row.fields.text ), notes: '' } ) );
        const toParse = {};
        rows.ingredients.forEach( ( row, index ) => {
            if ( ! isGroupRow( row ) ) {
                toParse[ index ] = row.fields.text;
            }
        } );

        if ( ! Object.keys( toParse ).length ) {
            fillIn( { ...fields, ingredients_flat: ingredients }, 'text' );
            return;
        }

        let failure = null;
        const run = ++applyRun.current;
        setApplying( true );
        setApplyFailure( null );
        Api.import.parseIngredients( toParse, { onFailure: ( description ) => {
            failure = description;
        } } ).then( ( data ) => {
            // Closed, or what is reviewed changed since: this answer is for what was there before.
            if ( ! mounted.current || run !== applyRun.current ) {
                return;
            }
            setApplying( false );

            if ( ! data || ! data.parsed ) {
                setApplyFailure( { failure } );
                return;
            }

            Object.keys( toParse ).forEach( ( index ) => {
                const parsed = data.parsed[ index ] || {};
                if ( ! parsed.name ) {
                    return;
                }
                ingredients[ index ] = {
                    ...ingredients[ index ],
                    amount: textToHtml( parsed.amount || '' ),
                    unit: textToHtml( parsed.unit || '' ),
                    name: textToHtml( parsed.name ),
                    notes: textToHtml( parsed.notes || '' ),
                };
            } );

            fillIn( { ...fields, ingredients_flat: ingredients }, 'text' );
        } );
    };

    const apply = () => {
        if ( ! canApply ) {
            return;
        }
        if ( showingAi ) {
            applyAi();
        } else {
            applyText();
        }
    };

    // Closing asks when something would be lost: choices or corrections by hand, an AI answer,
    // or more than a couple of lines of text.
    const corrected = 0 < Object.keys( manual ).length || 0 < Object.keys( left ).length
        || LIST_FIELDS.some( ( field ) => rows[ field ].some( ( row ) => row.edited || null !== row.group ) );
    const hasWork = corrected || !! ai.importedRecipe || 2 < text.split( /\r\n|\r|\n/ ).filter( ( line ) => line.trim() ).length;

    const close = () => {
        // Nothing is filled in behind the question below, or after closing.
        if ( applying ) {
            stopApplying();
        }

        if ( ! hasWork ) {
            props.onClose();
            return;
        }

        confirmDialog( {
            title: __wprm( 'Close without filling in the recipe?' ),
            message: __wprm( 'The pasted text and what was chosen for it will be lost.' ),
            confirmLabel: __wprm( 'Discard' ),
            cancelLabel: __wprm( 'Keep editing' ),
            destructive: true,
        } ).then( ( confirmed ) => {
            if ( confirmed && mounted.current ) {
                props.onClose();
            }
        } );
    };

    // "Back to typing": nothing is filled in, and the text is there again next time.
    const backToTyping = () => {
        if ( applying ) {
            stopApplying();
        }
        if ( props.onKeep ) {
            props.onKeep( text );
        }
        props.onClose();
    };

    // Rendering.
    const textId = 'wprm-paste-recipe-text';
    const helpId = 'wprm-paste-recipe-help';
    const aiPrimary = aiAvailable && 'ai' === props.mode && ! ( showingAi && ai.importedRecipe );

    const removeButton = ( field ) => (
        <Tooltip content={ __wprm( 'Leave out' ) }>
            <button
                type="button"
                className="wprm-paste-list-row-remove wprm-paste-recipe-leave-out"
                aria-label={ formatText( __wprm( 'Leave out %field%' ), { field: labels[ field ] } ) }
                onClick={ () => leaveOut( field ) }
            >
                <Icon type="close" />
            </button>
        </Tooltip>
    );

    // The text the steps' rows are made from.
    const stepsSource = sourceFor( 'instructions', recognized, manual, left );

    const renderRows = ( field ) => (
        <>
            { 'equipment' !== field && <p className="wprm-paste-list-help">{ __wprm( 'Check a line to make it a group heading.' ) }</p> }
            <ul ref={ 'instructions' === field ? stepList : undefined } className={ `wprm-paste-recipe-rows wprm-paste-recipe-rows-${ field }` }>
                {
                    rows[ field ].map( ( row, index ) => {
                        const group = 'equipment' !== field && isGroupRow( row );
                        const number = index + 1;
                        const split = 'instructions' === field && ! group ? getStepSplit( row, stepsSource ) : null;
                        const fieldLabel = 'instructions' === field ? __wprm( 'Step text' ) : ( 'ingredients' === field ? __wprm( 'Ingredient' ) : __wprm( 'Equipment' ) );

                        return (
                            <li
                                key={ row.id }
                                className={ `wprm-paste-recipe-row${ group ? ' wprm-paste-recipe-row-group' : '' }` }
                                role="group"
                                aria-label={ formatText( __wprm( 'Line %number%' ), { number } ) }
                            >
                                {
                                    'equipment' !== field
                                    &&
                                    <label className="wprm-paste-recipe-row-tick">
                                        <input
                                            type="checkbox"
                                            checked={ group }
                                            aria-label={ `${ __wprm( 'Mark as group heading' ) }: ${ plain( row.fields.text ).slice( 0, 40 ) }` }
                                            onChange={ ( e ) => changeRow( field, row.id, { group: e.target.checked } ) }
                                        />
                                    </label>
                                }
                                {
                                    'instructions' === field && ! group
                                    ?
                                    <GrowingField
                                        className="wprm-paste-recipe-row-text wprm-paste-recipe-row-step"
                                        value={ row.fields.text }
                                        aria-label={ fieldLabel }
                                        onChange={ ( e ) => changeRow( field, row.id, { fields: { text: e.target.value }, edited: true } ) }
                                    />
                                    :
                                    <input
                                        type="text"
                                        className="wprm-paste-recipe-row-text"
                                        value={ group && ! row.edited ? getGroupName( row ) : row.fields.text }
                                        aria-label={ group ? __wprm( 'Group heading' ) : fieldLabel }
                                        onChange={ ( e ) => changeRow( field, row.id, { fields: { text: e.target.value }, edited: true } ) }
                                    />
                                }
                                {
                                    split
                                    &&
                                    // More than one sentence in a step: one click makes a step of each.
                                    <button
                                        type="button"
                                        className="button-link wprm-paste-recipe-row-split"
                                        onClick={ () => splitStep( index, split ) }
                                    >{ formatText( __wprm( 'Split into %count% steps' ), { count: split.breaks.length + 1 } ) }</button>
                                }
                            </li>
                        );
                    } )
                }
            </ul>
        </>
    );

    /**
     * The times and servings that recipe fields set, label over value.
     *
     * @param {Object} fields Recipe fields: from the text (timeFields) or an AI part (getAiFields).
     */
    const renderTimes = ( fields ) => {
        const time = ( minutes ) => formatTime( parseInt( minutes ), getTimeLabels(), useDays );
        const items = [
            [ 'prep_time', __wprm( 'Prep Time' ) ],
            [ 'cook_time', __wprm( 'Cook Time' ) ],
            [ 'total_time', __wprm( 'Total Time' ) ],
        ].filter( ( [ key ] ) => 0 < parseInt( fields[ key ] ) ).map( ( [ key, label ] ) => ( { label, value: time( fields[ key ] ) } ) );

        getCustomTimes( fields ).filter( ( custom ) => custom && 0 < parseInt( custom.time ) ).forEach( ( custom ) => {
            items.push( { label: plain( custom.label ) || __wprm( 'Custom Time' ), value: time( custom.time ) } );
        } );

        if ( 0 < parseFloat( fields.servings ) ) {
            // Without a unit of its own the number goes with the unit the recipe has.
            const kept = 1 !== parseFloat( fields.servings ) && hasText( recipe.servings_unit_plural ) ? recipe.servings_unit_plural : recipe.servings_unit;
            const unit = plain( hasText( fields.servings_unit ) ? fields.servings_unit : kept );

            items.push( { label: __wprm( 'Servings' ), value: [ fields.servings, unit ].filter( Boolean ).join( ' ' ) } );
        }

        return (
            <dl className="wprm-paste-recipe-times">
                {
                    items.map( ( item, index ) => (
                        <div key={ index } className="wprm-paste-recipe-time">
                            <dt>{ item.label }</dt>
                            <dd>{ item.value }</dd>
                        </div>
                    ) )
                }
            </dl>
        );
    };

    const renderTextField = ( field ) => {
        const headingId = `wprm-paste-recipe-field-${ field }`;
        // An emptied field replaces nothing.
        const replaces = filled.includes( field ) ? getReplacesText( field, current, 'times' === field ? timeFields : {} ) : '';
        let control = null;

        if ( 'name' === field ) {
            control = <input type="text" className="wprm-paste-recipe-name" value={ valueOf( 'name' ) } aria-labelledby={ headingId } onChange={ ( e ) => changeValue( 'name', e.target.value ) } />;
        } else if ( 'summary' === field || 'notes' === field ) {
            control = <GrowingField className="wprm-paste-recipe-long" value={ valueOf( field ) } aria-labelledby={ headingId } onChange={ ( e ) => changeValue( field, e.target.value ) } />;
        } else if ( 'times' === field ) {
            control = renderTimes( timeFields );
        } else {
            control = renderRows( field );
        }

        return (
            <section key={ field } className={ `wprm-paste-recipe-field wprm-paste-recipe-field-${ field }` } aria-labelledby={ headingId }>
                <div className="wprm-paste-recipe-field-header">
                    <span className={ `wprm-paste-recipe-dot wprm-paste-recipe-color-${ field }` } aria-hidden="true"></span>
                    <h4 id={ headingId }>{ labels[ field ] }</h4>
                    { chosen[ field ] && <span className="wprm-paste-recipe-field-source">{ 'all' === chosen[ field ] ? __wprm( 'All of the text' ) : __wprm( 'From your selection' ) }</span> }
                    <span className="wprm-recipe-editor-dialog-grow"></span>
                    { removeButton( field ) }
                </div>
                { replaces && <p className="wprm-paste-recipe-replaces">{ replaces }</p> }
                { control }
            </section>
        );
    };

    const renderAiPart = ( part ) => {
        const imported = ai.importedRecipe;
        const checked = !! parts[ part ];
        // What this part sets: its review shows that, and nothing else.
        const fields = getAiFields( imported, part );
        let incoming = {};
        let preview = null;

        switch ( part ) {
            case 'details':
                incoming = fields;
                preview = <>
                    { hasText( imported.name ) && <p className="wprm-paste-recipe-ai-name">{ plain( imported.name ) }</p> }
                    { hasText( imported.summary ) && <p>{ plain( imported.summary ) }</p> }
                </>;
                break;
            case 'times':
                incoming = fields;
                preview = renderTimes( fields );
                break;
            case 'equipment':
                preview = <EquipmentPreview equipment={ fields.equipment } showHeading={ false } />;
                break;
            case 'ingredients':
                preview = <IngredientPreview ingredients={ imported.ingredients_flat } showHeading={ false } />;
                break;
            case 'instructions':
                preview = <InstructionPreview instructions={ imported.instructions_flat } showHeading={ false } />;
                break;
            case 'notes':
                preview = <p>{ plain( imported.notes ) }</p>;
                break;
            case 'tags':
                incoming = imported.tags;
                preview = <ul className="wprm-paste-recipe-ai-list">{ getTagItems( imported ).map( ( tag ) => <li key={ tag.key }><strong>{ tag.label }:</strong> { tag.value }</li> ) }</ul>;
                break;
            case 'nutrition':
                preview = <ul className="wprm-paste-recipe-ai-list">{ Object.keys( fields.nutrition ).map( ( key ) => <li key={ key }>{ key.replace( /_/g, ' ' ) }: { plain( fields.nutrition[ key ] ) }</li> ) }</ul>;
                break;
        }

        const replaces = checked ? getReplacesText( part, current, incoming ) : '';
        const checkboxId = `wprm-paste-recipe-part-${ part }`;

        return (
            <section key={ part } className={ `wprm-paste-recipe-field wprm-paste-recipe-part-${ part }` }>
                <div className="wprm-paste-recipe-field-header">
                    <input
                        id={ checkboxId }
                        type="checkbox"
                        checked={ checked }
                        onChange={ ( e ) => setParts( { ...parts, [ part ]: e.target.checked } ) }
                    />
                    <label htmlFor={ checkboxId }>{ labels[ part ] }</label>
                </div>
                { replaces && <p className="wprm-paste-recipe-replaces">{ replaces }</p> }
                <div className="wprm-paste-recipe-ai-preview">{ preview }</div>
            </section>
        );
    };

    // A "Not sure" row: text recognition did not guess into a field. Put in Notes or Leave out,
    // and either can be undone.
    const renderUnsure = ( item, index ) => {
        const choice = unsureChoices[ item.key ];
        const choose = ( value ) => {
            setUnsureChoices( ( all ) => {
                const next = { ...all };
                if ( value ) {
                    next[ item.key ] = value;
                } else {
                    delete next[ item.key ];
                }
                return next;
            } );
            // The control in its place keeps the focus: Undo after a choice, the choice after Undo.
            setFocusUnsure( { key: item.key, control: value ? 'undo' : 'notes' } );
        };
        const headingId = `wprm-paste-recipe-unsure-${ index }`;
        return (
            <section key={ item.key } data-unsure={ item.key } className={ `wprm-paste-recipe-field wprm-paste-recipe-unsure${ choice ? ' wprm-paste-recipe-unsure-decided' : '' }` } aria-labelledby={ headingId }>
                <div className="wprm-paste-recipe-field-header">
                    <span className="wprm-paste-recipe-dot wprm-paste-recipe-color-unsure" aria-hidden="true"></span>
                    <h4 id={ headingId } tabIndex="-1">{ __wprm( 'Not sure' ) }</h4>
                </div>
                <p className="wprm-paste-recipe-unsure-text">{ `"${ item.text }"` }</p>
                <p className="wprm-paste-recipe-unsure-actions">
                    {
                        choice
                        ? <>
                            <span>
                                {
                                    'notes' === choice
                                    ? ( addsToNotes ? __wprm( 'Goes after the notes the recipe has.' ) : __wprm( 'Goes in the notes.' ) )
                                    : __wprm( 'Left out.' )
                                }
                            </span>
                            <button type="button" className="button-link" data-unsure-control="undo" onClick={ () => choose( null ) }>{ __wprm( 'Undo' ) }</button>
                        </>
                        : <>
                            <button type="button" className="button-link" data-unsure-control="notes" onClick={ () => choose( 'notes' ) }>{ __wprm( 'Put in Notes' ) }</button>
                            <button type="button" className="button-link" data-unsure-control="leave" onClick={ () => choose( 'leave' ) }>{ __wprm( 'Leave out' ) }</button>
                        </>
                    }
                </p>
            </section>
        );
    };

    // Focus that a "Not sure" choice asked for, once its row shows the new controls.
    const unsureElement = ( key, selector ) => {
        if ( ! resultSide.current ) {
            return null;
        }
        const row = Array.from( resultSide.current.querySelectorAll( '[data-unsure]' ) ).find( ( element ) => key === element.getAttribute( 'data-unsure' ) );
        return row ? row.querySelector( selector ) : null;
    };
    useEffect( () => {
        if ( ! focusUnsure ) {
            return;
        }
        const target = unsureElement( focusUnsure.key, `[data-unsure-control="${ focusUnsure.control }"]` );
        if ( target ) {
            target.focus();
        }
        setFocusUnsure( null );
    }, [ focusUnsure ] );

    // The footer's link: to the first row still to decide, its first choice focused.
    const goToUnsure = () => {
        if ( ! unsurePending.length ) {
            return;
        }
        const target = unsureElement( unsurePending[0].key, '[data-unsure-control="notes"]' );
        if ( target ) {
            target.scrollIntoView( { block: 'center', behavior: 'smooth' } );
            target.focus( { preventScroll: true } );
        }
    };

    // What was left out, each a button that takes it back in.
    const leftOutLine = 0 < restorable.length && (
        <p className="wprm-paste-recipe-left-out">
            <span>{ __wprm( 'Left out. Put back:' ) }</span>
            {
                restorable.map( ( field ) => (
                    <button
                        key={ field }
                        type="button"
                        className="button-link"
                        aria-label={ formatText( __wprm( 'Put back %field%' ), { field: labels[ field ] } ) }
                        onClick={ () => putBack( field ) }
                    >{ labels[ field ] }</button>
                ) )
            }
        </p>
    );

    let result;
    if ( showingAi && ai.importing ) {
        result = (
            <div className="wprm-paste-recipe-progress">
                <Loader />
                <p>{ __wprm( 'Importing recipe with AI...' ) }</p>
                <button type="button" className="button-link" onClick={ cancelAi }>{ __wprm( 'Stop importing' ) }</button>
            </div>
        );
    } else if ( showingAi && ai.error ) {
        result = (
            <div className="wprm-paste-recipe-ai-error">
                {
                    React.isValidElement( ai.error )
                    ? ai.error
                    : <p role="alert">{ ai.error }{ ' ' }<button type="button" className="button-link" onClick={ importWithAi }>{ __wprm( 'Try again' ) }</button></p>
                }
            </div>
        );
    } else if ( showingAi && ai.importedRecipe ) {
        result = <>
            { aiStale && <p className="wprm-paste-recipe-replaces wprm-paste-recipe-stale">{ __wprm( 'The text changed after this import. Import again to use the new text.' ) }</p> }
            { aiParts.map( renderAiPart ) }
            {
                aiImage
                &&
                <section className="wprm-paste-recipe-field wprm-paste-recipe-part-image" aria-labelledby="wprm-paste-recipe-part-image">
                    <div className="wprm-paste-recipe-field-header">
                        <h4 id="wprm-paste-recipe-part-image">{ labels.image }</h4>
                    </div>
                    { ai.selectedImageUrl && getReplacesText( 'image', current ) && <p className="wprm-paste-recipe-replaces">{ getReplacesText( 'image', current ) }</p> }
                    <div className="wprm-paste-recipe-ai-preview">
                        <RecipeImageUrlPreview
                            name="wprm-paste-recipe-image-url"
                            imageUrls={ ai.imageUrls }
                            selectedImageUrl={ ai.selectedImageUrl }
                            onSelectedImageUrlChange={ ai.onSelectedImageUrlChange }
                            showHeading={ false }
                        />
                    </div>
                </section>
            }
            { ! aiParts.length && ! aiImage && <p className="wprm-paste-recipe-empty">{ __wprm( 'The AI found nothing to use in this text.' ) }</p> }
        </>;
    } else if ( shown.length || unsure.length ) {
        // "Not sure" comes right under the short rows (name, summary, times), above the lists,
        // so it is seen without scrolling (mockup s-paste).
        result = <>
            { shown.filter( ( field ) => SHORT_FIELDS.includes( field ) ).map( renderTextField ) }
            { unsure.map( renderUnsure ) }
            { shown.filter( ( field ) => ! SHORT_FIELDS.includes( field ) ).map( renderTextField ) }
            { leftOutLine }
            <p className="wprm-paste-recipe-wrong">{ __wprm( 'Wrong? Select text on the left and say what it is.' ) }</p>
        </>;
    } else if ( restorable.length ) {
        result = (
            <div className="wprm-paste-recipe-empty">
                <p>{ __wprm( 'Everything found in the text is left out.' ) }</p>
                { leftOutLine }
            </div>
        );
    } else {
        result = text.trim()
            ? (
                <div className="wprm-paste-recipe-empty">
                    <p>{ __wprm( 'No headings like "Ingredients" or "Instructions" found. Select text and pick where it goes, or use all of it as:' ) }</p>
                    <div className="wprm-paste-recipe-all" role="group" aria-label={ __wprm( 'Use all of the text as' ) }>
                        {
                            WHOLE.map( ( field ) => (
                                <button key={ field } type="button" className="button button-compact" onClick={ () => assign( field, true ) }>{ labels[ field ] }</button>
                            ) )
                        }
                    </div>
                </div>
            )
            : <p className="wprm-paste-recipe-empty">{ __wprm( 'Paste a recipe, or a part of one, to see what goes where.' ) }</p>;
    }

    return (
        <EditorDialog
            id="paste-recipe"
            className={ `wprm-paste-recipe${ aiAvailable ? ' wprm-paste-recipe-with-ai' : '' }` }
            title={ 'ai' === props.mode && aiAvailable ? __wprm( 'Import with AI' ) : __wprm( 'Paste your recipe' ) }
            initialFocus=".wprm-paste-recipe-text"
            onClose={ close }
            footer={ <>
                {
                    applyFailure
                    &&
                    <span className="wprm-paste-list-error wprm-paste-recipe-apply-error">
                        {
                            applyFailure.failure
                            ?
                            <RequestFailureInline
                                as="span"
                                failure={ applyFailure.failure }
                                lead={ __wprm( 'The ingredients could not be split into their fields: %reason%' ) }
                                short
                                onRetry={ apply }
                            />
                            :
                            <span role="alert">
                                { __wprm( 'The ingredients could not be split into their fields.' ) }{ ' ' }
                                <button type="button" className="button-link" onClick={ apply }>{ __wprm( 'Try again' ) }</button>
                            </span>
                        }
                    </span>
                }
                {
                    ! applyFailure
                    &&
                    <span className="wprm-paste-recipe-footer-note">
                        {
                            ! showingAi && unsurePending.length
                            ? <button type="button" className="button-link wprm-paste-recipe-go-unsure" onClick={ goToUnsure }>
                                {
                                    1 === unsurePending.length
                                    ? __wprm( '1 line still needs a place' )
                                    : formatText( __wprm( '%count% lines still need a place' ), { count: unsurePending.length } )
                                }
                            </button>
                            : __wprm( 'Your text stays as it is until you press the button.' )
                        }
                    </span>
                }
                <span className="wprm-recipe-editor-dialog-grow"></span>
                { applying && <span className="wprm-paste-list-loader" aria-hidden="true"><Loader /></span> }
                <button type="button" className="button button-compact" onClick={ backToTyping }>{ __wprm( 'Back to typing' ) }</button>
                {
                    aiAvailable
                    &&
                    <button
                        type="button"
                        className={ aiPrimary ? 'button button-primary button-compact' : 'button button-compact wprm-button-ai' }
                        disabled={ ai.importing || applying }
                        onClick={ importWithAi }
                    >{ ai.importedRecipe ? __wprm( 'Import again' ) : __wprm( 'Import with AI' ) }</button>
                }
                <button
                    type="button"
                    className={ `button button-compact${ aiPrimary ? '' : ' button-primary' }` }
                    disabled={ ! canApply }
                    onClick={ apply }
                >{ __wprm( 'Use this recipe' ) }</button>
            </> }
        >
            <div
                className="wprm-paste-recipe-columns"
                onKeyDown={ ( e ) => {
                    // ⌘↵ or Ctrl+↵ fills in the recipe, from the text or a row.
                    if ( 'Enter' === e.key && ( e.metaKey || e.ctrlKey ) && ! e.altKey && ! e.shiftKey ) {
                        e.preventDefault();
                        apply();
                    }
                } }
            >
                <div
                    className="wprm-paste-recipe-text-side"
                    ref={ textSide }
                    onBlur={ ( e ) => {
                        // Focus that leaves the text and its buttons takes the buttons away.
                        const to = e.relatedTarget;
                        if ( ! to || ( to !== textField.current && ! ( picker.current && picker.current.contains( to ) ) ) ) {
                            setPicking( null );
                        }
                    } }
                >
                    <label className="wprm-paste-list-heading" htmlFor={ textId }>{ __wprm( 'What you pasted' ) }</label>
                    <div className="wprm-paste-recipe-text-box">
                        { /* Behind the text, the same text once more with a tint per field. */ }
                        <div ref={ marksLayer } className="wprm-paste-recipe-marks" aria-hidden="true">
                            {
                                segments.map( ( segment, index ) => ( segment.field
                                    ? <span key={ index } className={ `wprm-paste-recipe-mark wprm-paste-recipe-color-${ segment.field }` }>{ segment.text }</span>
                                    : segment.text ) )
                            }
                            { /* A last line that is empty has its height in the field too. */ ' ' }
                        </div>
                        <textarea
                            id={ textId }
                            ref={ textField }
                            className="wprm-paste-recipe-text"
                            value={ text }
                            placeholder={ __wprm( 'Paste or type recipe' ) }
                            aria-describedby={ helpId }
                            onChange={ ( e ) => {
                                // What the field knows about this edit, for what was chosen by hand (marks.js).
                                const selection = beforeEdit.current;
                                beforeEdit.current = null;
                                changeText( e.target.value, splitting.current ? { through: splitting.current } : { caret: e.target.selectionEnd, selection } );
                            } }
                            onSelect={ updatePicking }
                            onFocus={ () => updatePicking( true ) }
                            onMouseDown={ startPointerSelection }
                            onKeyDown={ () => {
                                pointer.current = null;
                            } }
                            onScroll={ () => {
                                syncMarks();
                                placePicker();
                            } }
                        />
                    </div>
                    {
                        picking
                        &&
                        // Right after the text, so Tab goes from the selection to its buttons.
                        <div
                            ref={ picker }
                            className="wprm-paste-recipe-pick"
                            role="group"
                            aria-label={ __wprm( 'Use the selected text as' ) }
                            // The selection stays in the text while a button is pressed.
                            onMouseDown={ ( e ) => e.preventDefault() }
                        >
                            {
                                ASSIGNABLE.map( ( field ) => (
                                    <button
                                        key={ field }
                                        type="button"
                                        // A field that has text already says so: the selection takes its place.
                                        title={ filled.includes( field ) ? __wprm( 'Already filled in: the selection replaces it.' ) : undefined }
                                        onClick={ () => assign( field ) }
                                    >
                                        { filled.includes( field ) && <span className={ `wprm-paste-recipe-dot wprm-paste-recipe-color-${ field }` } aria-hidden="true"></span> }
                                        { labels[ field ] }
                                    </button>
                                ) )
                            }
                        </div>
                    }
                    <p id={ helpId } className="wprm-paste-list-help">{ __wprm( 'Headings like Ingredients and Instructions are recognized. To choose by hand, select text and pick where it goes.' ) }</p>
                    { hint && <p className="wprm-paste-recipe-hint" role="alert">{ hint }</p> }
                </div>
                <div className="wprm-paste-recipe-result-side">
                    <div className="wprm-paste-recipe-result-header">
                        <h3 className="wprm-paste-list-heading" ref={ resultHeading } tabIndex={ -1 }>{ __wprm( 'What goes where' ) }</h3>
                        {
                            null !== aiText
                            &&
                            <div className="wprm-paste-recipe-views" role="group" aria-label={ __wprm( 'Show' ) }>
                                <button type="button" className="button-link" aria-pressed={ ! showingAi } onClick={ () => setView( 'text' ) }>{ __wprm( 'From the text' ) }</button>
                                <button type="button" className="button-link" aria-pressed={ showingAi } onClick={ () => setView( 'ai' ) }>{ __wprm( 'With AI' ) }</button>
                            </div>
                        }
                    </div>
                    <div className="wprm-paste-recipe-result" ref={ resultSide } aria-busy={ showingAi && ai.importing ? 'true' : undefined }>
                        { result }
                    </div>
                </div>
                <span className="screen-reader-text" role="status">{ announcement }</span>
            </div>
        </EditorDialog>
    );
};

export default PasteRecipeDialog;
