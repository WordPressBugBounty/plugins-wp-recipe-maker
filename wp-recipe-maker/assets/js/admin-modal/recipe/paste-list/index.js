import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

import '../../../../css/admin/modal/recipe/paste-list.scss';

import Api from 'Shared/Api';
import Icon from 'Shared/Icon';
import Loader from 'Shared/Loader';
import { formatText } from 'Shared/placeholders';
import Tooltip from 'Shared/Tooltip';
import { SettingsSentence } from 'Shared/SettingsLink';
import { __wprm } from 'Shared/Translations';
import { confirmDialog } from 'Modal/general/Dialog';

import EditorDialog from '../shell/EditorDialog';
import { getEquipmentParseSettings, parseEquipment } from '../editing/parse-equipment';
import { createParseQueue, getPastedLines, matchPastedHeadings } from '../writing/quick-entry';
import { carryHeadings, countEntries, countGroups, createRow, getGroupName, getSentenceBreaks, hasCorrections, getItems, getLines, getRecipeRows, isGroupRow, reconcileRows, removeRowFromText, splitAtBreaks } from './lines';
import { replaceTyped } from './replace-typed';

// How long typing in the textarea pauses before its new lines go to the parser.
const PARSE_DELAY = 350;

// How long the list has to stay the same before its number of lines is announced.
const ANNOUNCE_DELAY = 800;

// The longest a row's text gets in the name of its checkbox.
const SUMMARY_LENGTH = 40;

/**
 * The words of the dialog, for what is pasted.
 *
 * @param {string} kind 'ingredients', 'materials', 'instructions' or 'equipment'.
 * @return {Object}
 */
const getTexts = ( kind ) => {
    switch ( kind ) {
        case 'materials':
            return {
                title: __wprm( 'Paste materials' ),
                label: __wprm( 'Paste your materials, one per line.' ),
                placeholder: [ __wprm( 'For the frame:' ), __wprm( '2 sheets of cardboard, cut to size' ), __wprm( '1 roll of tape' ) ],
                empty: __wprm( 'Paste materials above to review them.' ),
                help: __wprm( 'Each line is split into amount, unit, name and notes. Correct what came out wrong, and check a line to make it a group heading.' ),
                addNone: __wprm( 'Add materials' ),
                addOne: __wprm( 'Add 1 material' ),
                addMany: __wprm( 'Add %count% materials' ),
                replaceOne: __wprm( 'Replace with 1 material' ),
                replaceMany: __wprm( 'Replace with %count% materials' ),
                currentOne: __wprm( 'Replace the 1 current material' ),
                currentMany: __wprm( 'Replace the %count% current materials' ),
                fields: {
                    amount: __wprm( 'Material amount' ),
                    unit: __wprm( 'Material unit' ),
                    name: __wprm( 'Material name' ),
                    notes: __wprm( 'Material notes' ),
                    group: __wprm( 'Material group name' ),
                },
            };
        case 'instructions':
            return {
                title: __wprm( 'Paste instructions' ),
                label: __wprm( 'Paste your instructions, one step per line.' ),
                placeholder: [ __wprm( 'For the sauce:' ), __wprm( 'Heat the oil in a large pan.' ), __wprm( 'Bake for 12 minutes until golden.' ) ],
                empty: __wprm( 'Paste instructions above to review them.' ),
                help: __wprm( 'Check a line to make it a group heading.' ),
                addNone: __wprm( 'Add instructions' ),
                addOne: __wprm( 'Add 1 step' ),
                addMany: __wprm( 'Add %count% steps' ),
                replaceOne: __wprm( 'Replace with 1 step' ),
                replaceMany: __wprm( 'Replace with %count% steps' ),
                currentOne: __wprm( 'Replace the 1 current step' ),
                currentMany: __wprm( 'Replace the %count% current steps' ),
                fields: {
                    text: __wprm( 'Step text' ),
                    group: __wprm( 'Instruction group name' ),
                },
            };
        case 'equipment':
            return {
                title: __wprm( 'Paste equipment' ),
                label: __wprm( 'Paste your equipment, one per line.' ),
                placeholder: [ __wprm( '1 large skillet' ), __wprm( '2 baking sheets' ), __wprm( 'Stand mixer' ) ],
                empty: __wprm( 'Paste equipment above to review them.' ),
                help: [ 'comma', 'parentheses', 'both' ].includes( getEquipmentParseSettings().notesIdentifier )
                    ? __wprm( 'Each line is split into amount, name and notes. Correct what came out wrong.' )
                    : __wprm( 'Each line is split into amount and name. Correct what came out wrong.' ),
                addNone: __wprm( 'Add equipment' ),
                addOne: __wprm( 'Add 1 item' ),
                addMany: __wprm( 'Add %count% items' ),
                replaceOne: __wprm( 'Replace with 1 item' ),
                replaceMany: __wprm( 'Replace with %count% items' ),
                currentOne: __wprm( 'Replace the 1 current equipment item' ),
                currentMany: __wprm( 'Replace the %count% current equipment items' ),
                fields: {
                    amount: __wprm( 'Equipment amount' ),
                    name: __wprm( 'Equipment name' ),
                    notes: __wprm( 'Equipment notes' ),
                },
            };
        default:
            return {
                title: __wprm( 'Paste ingredients' ),
                label: __wprm( 'Paste your ingredients, one per line.' ),
                placeholder: [ __wprm( 'For the sauce:' ), __wprm( '1/2 red pepper, thinly sliced' ), __wprm( '2 tbsp olive oil' ) ],
                empty: __wprm( 'Paste ingredients above to review them.' ),
                help: __wprm( 'Each line is split into amount, unit, name and notes. Correct what came out wrong, and check a line to make it a group heading.' ),
                addNone: __wprm( 'Add ingredients' ),
                addOne: __wprm( 'Add 1 ingredient' ),
                addMany: __wprm( 'Add %count% ingredients' ),
                replaceOne: __wprm( 'Replace with 1 ingredient' ),
                replaceMany: __wprm( 'Replace with %count% ingredients' ),
                currentOne: __wprm( 'Replace the 1 current ingredient' ),
                currentMany: __wprm( 'Replace the %count% current ingredients' ),
                fields: {
                    amount: __wprm( 'Ingredient amount' ),
                    unit: __wprm( 'Ingredient unit' ),
                    name: __wprm( 'Ingredient name' ),
                    notes: __wprm( 'Ingredient notes' ),
                    group: __wprm( 'Ingredient group name' ),
                },
            };
    }
};

/**
 * A text field that grows with its text, for a step. It measures again when its text or its
 * width changes, like on a phone that is turned.
 *
 * @param {Object} props Props for the textarea.
 */
export const GrowingField = ( props ) => {
    const field = useRef( null );

    const measure = () => {
        const element = field.current;
        if ( element ) {
            element.style.height = 'auto';
            element.style.height = `${ element.scrollHeight + element.offsetHeight - element.clientHeight }px`;
        }
    };

    useLayoutEffect( measure, [ props.value ] );

    useEffect( () => {
        const element = field.current;
        if ( ! element || 'undefined' === typeof ResizeObserver ) {
            return undefined;
        }

        let width = element.clientWidth;
        const observer = new ResizeObserver( () => {
            if ( element.clientWidth !== width ) {
                width = element.clientWidth;
                measure();
            }
        } );
        observer.observe( element );

        return () => observer.disconnect();
    }, [] );

    return <textarea ref={ field } rows={ 1 } { ...props } />;
};

/**
 * Paste a list of ingredients, instructions or equipment and add it at the end of the
 * recipe's list (docs/plans/archive/20.0.0-recipe-modal.md, section 10.1). The textarea is where the
 * lines are fixed, the list under it where their meaning is: each line becomes a row with the
 * entry line's rules (list markers and a first line like "Ingredients:" go, a line ending in a
 * colon or a heading of a pasted page is a group), ingredients are split into their fields by
 * the parser as they come in, and every row can be corrected, checked as a group heading or
 * removed. Editing the textarea afterwards only changes the rows of the lines that changed
 * (lines.js). A dialog over the editor (shell/EditorDialog.js).
 *
 * @param {Object}   props
 * @param {string}   props.field      'ingredients', 'instructions' or 'equipment'.
 * @param {string}   props.recipeType Recipe type: 'howto' pastes materials.
 * @param {number}   props.current    How many filled rows (not groups) the recipe's list has;
 *                                    with any, the rows can replace them instead.
 * @param {Function} props.onAdd      Called with the rows to add, as ingredients_flat,
 *                                    instructions_flat or equipment rows, their text as the
 *                                    editor stores it, and { replace }: whether they take the
 *                                    place of the list's current rows.
 * @param {Function} props.onClose    Close the dialog.
 */
const PasteList = ( props ) => {
    const { field } = props;
    const isIngredients = 'ingredients' === field;
    const isEquipment = 'equipment' === field;
    const isInstructions = 'instructions' === field;
    const kind = isIngredients && 'howto' === props.recipeType ? 'materials' : field;
    const texts = getTexts( kind );
    const sentences = isInstructions && 'undefined' !== typeof wprm_admin_modal && wprm_admin_modal.settings && 'punctuation' === wprm_admin_modal.settings.import_instructions_split;

    const [ text, setText ] = useState( '' );
    const [ rows, setRows ] = useState( [] );
    // Rows taken out with their remove button, for asking before closing.
    const [ removed, setRemoved ] = useState( 0 );
    // Add was pressed while lines were still with the parser.
    const [ adding, setAdding ] = useState( false );
    // Replace the list's current rows instead of adding to them. Off every time it opens.
    const [ replace, setReplace ] = useState( false );
    // What the status region says, for what can't be seen.
    const [ announcement, setAnnouncement ] = useState( '' );
    // The row whose remove button gets focus after a row was removed, or 'text'.
    const [ focusAfter, setFocusAfter ] = useState( null );
    // The line whose step gets focus once it was split into steps, or null.
    const [ focusStep, setFocusStep ] = useState( null );

    // The rows of the last render, for timers and answers that arrive later.
    const rowsRef = useRef( rows );
    rowsRef.current = rows;

    const nextId = useRef( 0 );
    // Which lines of the textarea are headings of a pasted page (lines.js, carryHeadings()).
    const lineHeadings = useRef( [] );
    // The lines of the last paste with their headings, for the change it makes.
    const pendingPaste = useRef( null );
    const parseTimer = useRef( null );
    const mounted = useRef( true );
    const removeButtons = useRef( {} );
    const textField = useRef( null );
    const rowList = useRef( null );
    // The number of lines the status region said last.
    const lastCount = useRef( 0 );

    useEffect( () => () => {
        mounted.current = false;
        clearTimeout( parseTimer.current );
    }, [] );

    // The parser's answers fill in the rows that still wait for them. A row changed by hand in
    // the meantime is done already and keeps what was typed. The request is one nobody asked
    // for, so it fails quietly, into the notice under the list.
    const queue = useRef( null );
    if ( ! queue.current && isIngredients ) {
        queue.current = createParseQueue( {
            parse: ( lines ) => Api.import.parseIngredients( lines, { silent: true } ),
            apply: ( items, parsed ) => {
                if ( ! mounted.current ) {
                    return;
                }

                setRows( ( current ) => current.map( ( row ) => {
                    const index = items.findIndex( ( item ) => item.id === row.id );

                    if ( -1 === index || 'waiting' !== row.parse ) {
                        return row;
                    }
                    if ( ! parsed ) {
                        return { ...row, parse: 'failed' };
                    }

                    const result = parsed[ index ] || {};
                    if ( ! result.name ) {
                        return { ...row, parse: 'done' };
                    }

                    const fields = { ...row.fields };
                    [ 'amount', 'unit', 'name', 'notes' ].forEach( ( key ) => {
                        if ( 'string' === typeof result[ key ] ) {
                            fields[ key ] = result[ key ];
                        }
                    } );

                    return { ...row, fields, parse: 'done' };
                } ) );
            },
        } );
    }

    // Send the lines that wait for the parser, now.
    const sendPending = () => {
        clearTimeout( parseTimer.current );

        const items = rowsRef.current
            .filter( ( row ) => 'none' === row.parse && ! isGroupRow( row ) )
            .map( ( row ) => ( { id: row.id, text: row.text } ) );

        if ( ! queue.current || ! items.length ) {
            return;
        }

        const sent = items.map( ( item ) => item.id );
        setRows( ( current ) => current.map( ( row ) => ( sent.includes( row.id ) && 'none' === row.parse ? { ...row, parse: 'waiting' } : row ) ) );
        queue.current.add( items );
    };

    // Ingredient lines go to the parser once typing pauses; a pasted list goes as one request.
    const pendingKey = rows.filter( ( row ) => isIngredients && 'none' === row.parse && ! isGroupRow( row ) ).map( ( row ) => row.id ).join( ',' );
    useEffect( () => {
        if ( ! pendingKey ) {
            return undefined;
        }

        parseTimer.current = setTimeout( sendPending, PARSE_DELAY );
        return () => clearTimeout( parseTimer.current );
    }, [ pendingKey ] );

    const createFor = ( item ) => createRow( item, field, ++nextId.current );

    /**
     * The items of a text, with the headings its lines carry.
     *
     * @param {string} value  Text of the textarea.
     * @param {Array}  pasted Lines of the paste that brought new lines, or null.
     * @return {Object} { items, headings }.
     */
    const itemsFor = ( value, pasted = null ) => {
        const headings = carryHeadings( lineHeadings.current, getLines( value ).map( ( line ) => line.text ), pasted );
        const items = getItems( value, { field, headings: headings.map( ( line ) => line.heading ), sentences, parseEquipment } );

        return { items, headings };
    };

    const changeText = ( value ) => {
        const { items, headings } = itemsFor( value, pendingPaste.current );

        pendingPaste.current = null;
        lineHeadings.current = headings;
        setText( value );
        setRows( ( current ) => reconcileRows( current, items, createFor ) );
        // Whatever Add was waiting for has changed.
        setAdding( false );
    };

    const changeRow = ( id, change ) => setRows( ( current ) => current.map( ( row ) => ( id === row.id ? { ...row, ...change( row ) } : row ) ) );

    // A field changed by hand is done: no answer of the parser changes it anymore.
    const changeField = ( id, key, value ) => changeRow( id, ( row ) => ( {
        fields: { ...row.fields, [ key ]: value },
        edited: true,
        parse: 'none' === row.parse || 'waiting' === row.parse || 'failed' === row.parse ? 'done' : row.parse,
    } ) );

    const countText = ( count ) => ( 1 === count ? __wprm( '1 line in the list' ) : formatText( __wprm( '%count% lines in the list' ), { count } ) );

    const removeRow = ( id ) => {
        const index = rows.findIndex( ( row ) => id === row.id );
        const others = rows.filter( ( row ) => id !== row.id );
        const value = removeRowFromText( text, rows, id, ( candidate ) => itemsFor( candidate ).items );
        const { items, headings } = itemsFor( value );
        const nextRows = reconcileRows( others, items, createFor );

        lineHeadings.current = headings;
        setText( value );
        setRows( nextRows );
        setRemoved( ( count ) => count + 1 );
        setAnnouncement( `${ __wprm( 'Line removed.' ) } ${ countText( nextRows.length ) }` );
        lastCount.current = nextRows.length;

        // Focus goes to the remove button of the row now in its place, or the one before, or
        // the textarea: something that is still there after the change.
        const next = nextRows[ index ] || nextRows[ index - 1 ];
        setFocusAfter( next ? next.id : 'text' );
    };

    useEffect( () => {
        if ( null === focusAfter ) {
            return;
        }

        const target = 'text' === focusAfter ? textField.current : removeButtons.current[ focusAfter ];
        ( target || textField.current ).focus();
        setFocusAfter( null );
    }, [ focusAfter ] );

    /**
     * Where a step's line can be split into a step per sentence, for its "Split into … steps"
     * link. Not when steps are split at sentences already, nor for a step that was corrected:
     * its line would start over.
     *
     * @param {Object} row Row of the list.
     * @return {Object|null} `{ start, breaks }`: where the line starts in the text and the
     *                       places in it to make a line break of (getSentenceBreaks()).
     */
    const getStepSplit = ( row ) => {
        if ( ! isInstructions || sentences || row.edited ) {
            return null;
        }

        const lines = text.split( '\n' );
        const line = lines[ row.source ];
        const breaks = line ? getSentenceBreaks( line.replace( /\r$/, '' ) ) : [];

        return breaks.length ? { start: lines.slice( 0, row.source ).reduce( ( offset, before ) => offset + before.length + 1, 0 ), breaks } : null;
    };

    // Put each sentence of a step on its own line in the text; its rows follow, like for any
    // other edit of the text. As typed, so undo in the text takes it back.
    const splitStep = ( index, split ) => {
        const texts = splitAtBreaks( text, split.start, split.breaks );
        const value = texts[ texts.length - 1 ];
        const from = split.start + split.breaks[0].start;
        const to = split.start + split.breaks[ split.breaks.length - 1 ].end;

        if ( ! replaceTyped( textField.current, from, to, value.substring( from, value.length - ( text.length - to ) ) ) ) {
            changeText( value );
        }

        setAnnouncement( formatText( __wprm( 'Split into %count% steps.' ), { count: split.breaks.length + 1 } ) );
        setFocusStep( index );
    };

    useEffect( () => {
        if ( null === focusStep ) {
            return;
        }

        const item = rowList.current ? rowList.current.children[ focusStep ] : null;
        const stepField = item ? item.querySelector( 'textarea' ) : null;
        if ( stepField ) {
            stepField.focus();
        }
        setFocusStep( null );
    }, [ focusStep ] );

    // A row is waiting while its line is not back from the parser yet.
    const isWaiting = ( row ) => ( 'none' === row.parse || 'waiting' === row.parse ) && ! isGroupRow( row );
    const waiting = rows.some( isWaiting );
    const failed = rows.filter( ( row ) => 'failed' === row.parse && ! isGroupRow( row ) );
    const count = countEntries( rows, field );
    const groups = countGroups( rows, field );

    // The number of lines, once the list stays the same for a moment.
    useEffect( () => {
        if ( rows.length === lastCount.current ) {
            return undefined;
        }

        const timer = setTimeout( () => {
            if ( rowsRef.current.length !== lastCount.current ) {
                lastCount.current = rowsRef.current.length;
                setAnnouncement( countText( rowsRef.current.length ) );
            }
        }, ANNOUNCE_DELAY );

        return () => clearTimeout( timer );
    }, [ rows.length ] );

    // When the parser is done with the lines.
    const wasWaiting = useRef( false );
    useEffect( () => {
        if ( wasWaiting.current && ! waiting && rows.length ) {
            // A fast parser can finish before the delayed line count. Keep the result
            // in the live region until the list actually changes again.
            lastCount.current = rows.length;
            setAnnouncement( failed.length ? __wprm( 'Some lines could not be split into their fields.' ) : __wprm( 'Lines split into their fields.' ) );
        }
        wasWaiting.current = waiting;
    }, [ waiting ] );

    const current = 0 < props.current ? props.current : 0;
    const replacing = replace && 0 < current;

    const add = () => {
        props.onAdd( getRecipeRows( rows, field ), { replace: replacing } );
        props.onClose();
    };

    const canAdd = 0 < rows.length && ! adding;

    const requestAdd = () => {
        if ( ! canAdd ) {
            return;
        }

        if ( waiting ) {
            // Lines still in the typing pause go out now.
            sendPending();
            setAdding( true );
        } else {
            add();
        }
    };

    // Added once the parser has answered for every line. When it failed, or the list was
    // emptied in the meantime, nothing is added: the notice says what happened.
    useEffect( () => {
        if ( ! adding || waiting ) {
            return;
        }

        setAdding( false );
        if ( rows.length && ! failed.length ) {
            add();
        }
    }, [ adding, waiting ] );

    // Corrected by hand in the list: a field, a check, a group's name, or a removed row. The
    // Replace checkbox is not a correction.
    const corrected = hasCorrections( rows, removed );

    // Something to lose for Escape and ✕: corrections, or more than a couple of lines.
    const hasWork = 2 < rows.length || corrected;

    /**
     * Close, asking first when something would be lost.
     *
     * @param {bool} ask Whether there is something to lose.
     */
    const closeAsking = ( ask ) => {
        if ( ! ask ) {
            props.onClose();
            return;
        }

        confirmDialog( {
            title: __wprm( 'Close without adding?' ),
            message: __wprm( 'The pasted lines and the changes made to them will be lost.' ),
            confirmLabel: __wprm( 'Discard' ),
            cancelLabel: __wprm( 'Keep editing' ),
            destructive: true,
        } ).then( ( confirmed ) => {
            if ( confirmed && mounted.current ) {
                props.onClose();
            }
        } );
    };

    // Escape and ✕ ask when there is something to lose; Cancel only for corrections by hand.
    const askToClose = () => closeAsking( hasWork );
    const cancel = () => closeAsking( corrected );

    /**
     * What the button says: what it adds, or what replaces the current rows.
     *
     * @param {bool} replaces Whether the rows replace the current ones.
     * @return {string}
     */
    const getAddLabel = ( replaces ) => {
        if ( 1 === count ) {
            return formatText( replaces ? texts.replaceOne : texts.addOne, { count } );
        }
        if ( 1 < count ) {
            return formatText( replaces ? texts.replaceMany : texts.addMany, { count } );
        }
        if ( 1 === groups ) {
            return replaces ? __wprm( 'Replace with 1 group' ) : __wprm( 'Add 1 group' );
        }
        if ( 1 < groups ) {
            return formatText( replaces ? __wprm( 'Replace with %count% groups' ) : __wprm( 'Add %count% groups' ), { count: groups } );
        }
        return texts.addNone;
    };
    const addLabel = getAddLabel( replacing );

    const textId = `wprm-paste-list-${ field }-text`;
    const helpId = `wprm-paste-list-${ field }-help`;
    const sentencesId = `wprm-paste-list-${ field }-sentences`;
    const columnLabels = {
        amount: __wprm( 'Amount' ),
        unit: __wprm( 'Unit' ),
        name: __wprm( 'Name' ),
        notes: __wprm( 'Notes' ),
    };
    const columns = isEquipment ? [ 'amount', 'name', 'notes' ] : [ 'amount', 'unit', 'name', 'notes' ];
    const textHelp = isEquipment ? '' : __wprm( 'A line ending in a colon becomes a group heading.' );

    // What a row says now, short, for the name of its checkbox.
    const getSummary = ( row, group ) => {
        let summary = row.text;

        if ( group ) {
            summary = getGroupName( row );
        } else if ( isInstructions ) {
            summary = row.fields.text;
        } else if ( isIngredients ) {
            summary = [ row.fields.amount, row.fields.unit, row.fields.name ].filter( Boolean ).join( ' ' );
        }

        summary = `${ summary || '' }`.replace( /\s+/g, ' ' ).trim();
        return SUMMARY_LENGTH < summary.length ? `${ summary.slice( 0, SUMMARY_LENGTH - 1 ).trim() }…` : summary;
    };

    const renderRow = ( row, index ) => {
        const group = ! isEquipment && isGroupRow( row );
        const number = index + 1;
        const split = group ? null : getStepSplit( row );
        let content;

        if ( group ) {
            content = (
                <input
                    type="text"
                    className="wprm-paste-list-row-group-name"
                    value={ getGroupName( row ) }
                    aria-label={ texts.fields.group }
                    onChange={ ( e ) => changeRow( row.id, () => ( { groupName: e.target.value } ) ) }
                />
            );
        } else if ( isInstructions ) {
            content = (
                <GrowingField
                    className="wprm-paste-list-row-step"
                    value={ row.fields.text }
                    aria-label={ texts.fields.text }
                    onChange={ ( e ) => changeField( row.id, 'text', e.target.value ) }
                />
            );
        } else {
            content = columns.map( ( key ) => (
                <input
                    key={ key }
                    type="text"
                    className={ `wprm-paste-list-row-${ key }` }
                    value={ row.fields[ key ] }
                    placeholder={ columnLabels[ key ] }
                    aria-label={ texts.fields[ key ] }
                    onChange={ ( e ) => changeField( row.id, key, e.target.value ) }
                />
            ) );
        }

        return (
            <li
                key={ row.id }
                className={ `wprm-paste-list-row${ group ? ' wprm-paste-list-row-group' : '' }${ ! group && isWaiting( row ) ? ' wprm-paste-list-row-waiting' : '' }` }
                // The row's fields are named like the editor's own; the group says which line.
                role="group"
                aria-label={ formatText( __wprm( 'Line %number%' ), { number } ) }
                aria-busy={ ! group && isWaiting( row ) ? 'true' : undefined }
            >
                {
                    ! isEquipment
                    &&
                    <label className="wprm-paste-list-row-tick">
                        <input
                            type="checkbox"
                            checked={ group }
                            aria-label={ `${ __wprm( 'Mark as group heading' ) }: ${ getSummary( row, group ) }` }
                            onChange={ ( e ) => changeRow( row.id, () => ( { group: e.target.checked } ) ) }
                        />
                    </label>
                }
                { content }
                <Tooltip content={ __wprm( 'Remove line' ) }>
                    <button
                        type="button"
                        ref={ ( node ) => {
                            if ( node ) {
                                removeButtons.current[ row.id ] = node;
                            } else {
                                delete removeButtons.current[ row.id ];
                            }
                        } }
                        className="wprm-paste-list-row-remove"
                        aria-label={ formatText( __wprm( 'Remove line %number%' ), { number } ) }
                        onClick={ () => removeRow( row.id ) }
                    >
                        <Icon type="trash" />
                    </button>
                </Tooltip>
                {
                    split
                    &&
                    // More than one sentence in a step: one click makes a step of each.
                    <button
                        type="button"
                        className="button-link wprm-paste-list-row-split"
                        onClick={ () => splitStep( index, split ) }
                    >{ formatText( __wprm( 'Split into %count% steps' ), { count: split.breaks.length + 1 } ) }</button>
                }
            </li>
        );
    };

    const describedBy = [ textHelp ? helpId : '', sentences ? sentencesId : '' ].filter( Boolean ).join( ' ' );

    return (
        <EditorDialog
            id={ `paste-${ field }` }
            className={ `wprm-paste-list wprm-paste-list-${ field }${ 0 < current ? ' wprm-paste-list-has-replace' : '' }` }
            title={ texts.title }
            initialFocus=".wprm-paste-list-text"
            onClose={ askToClose }
            footer={ <>
                {
                    0 < current
                    &&
                    <label className="wprm-paste-list-replace">
                        <input
                            type="checkbox"
                            checked={ replace }
                            onChange={ ( e ) => {
                                setReplace( e.target.checked );
                                // Once, what the button does now.
                                setAnnouncement( getAddLabel( e.target.checked ) );
                            } }
                        />
                        <span>{ formatText( 1 === current ? texts.currentOne : texts.currentMany, { count: current } ) }</span>
                    </label>
                }
                {
                    0 < failed.length
                    &&
                    <span className="wprm-paste-list-error">
                        { __wprm( 'Some lines could not be split into their fields. They are added with the whole line as the name.' ) }{ ' ' }
                        <button
                            type="button"
                            className="button-link"
                            onClick={ () => setRows( ( current ) => current.map( ( row ) => ( 'failed' === row.parse ? { ...row, parse: 'none' } : row ) ) ) }
                        >{ __wprm( 'Try again' ) }</button>
                    </span>
                }
                <span className="wprm-recipe-editor-dialog-grow"></span>
                { ( adding || ( waiting && 0 < rows.length ) ) && <span className="wprm-paste-list-loader" aria-hidden="true"><Loader /></span> }
                <button type="button" className="button button-compact" onClick={ cancel }>{ __wprm( 'Cancel' ) }</button>
                <button
                    type="button"
                    className="button button-primary button-compact"
                    disabled={ ! canAdd }
                    onClick={ requestAdd }
                >{ addLabel }</button>
            </> }
        >
            <div
                className="wprm-paste-list-content"
                onKeyDown={ ( e ) => {
                    // ⌘↵ or Ctrl+↵ adds, from the textarea or a row.
                    if ( 'Enter' === e.key && ( e.metaKey || e.ctrlKey ) && ! e.altKey && ! e.shiftKey ) {
                        e.preventDefault();
                        requestAdd();
                    }
                } }
            >
                <label className="wprm-paste-list-heading" htmlFor={ textId }>{ texts.label }</label>
                <textarea
                    id={ textId }
                    ref={ textField }
                    className="wprm-paste-list-text"
                    value={ text }
                    placeholder={ texts.placeholder.join( '\n' ) }
                    aria-describedby={ describedBy || undefined }
                    onPaste={ ( e ) => {
                        const data = e.clipboardData;
                        const html = data ? data.getData( 'text/html' ) : '';

                        // The headings of a page or document, for the lines this paste brings.
                        if ( html && ! isEquipment && 'undefined' !== typeof DOMParser ) {
                            const keys = getLines( data.getData( 'text/plain' ) ).map( ( line ) => line.text );
                            const flags = matchPastedHeadings( keys, getPastedLines( html ) );
                            pendingPaste.current = keys.map( ( key, index ) => ( { key, heading: flags[ index ] } ) );
                        } else {
                            pendingPaste.current = null;
                        }
                    } }
                    onChange={ ( e ) => changeText( e.target.value ) }
                />
                { textHelp && <p id={ helpId } className="wprm-paste-list-help">{ textHelp }</p> }
                {
                    sentences
                    &&
                    <p id={ sentencesId } className="wprm-paste-list-help wprm-paste-list-sentences"><SettingsSentence text={ __wprm( 'Steps are split at the end of each sentence, as set in the %setting%.' ) } words={ __wprm( 'import settings' ) } setting="import_instructions_split" newTab /></p>
                }

                <h3 className="wprm-paste-list-heading">{ isEquipment ? __wprm( 'Review lines' ) : __wprm( 'Review lines and group headings' ) }</h3>
                {
                    0 === rows.length
                    ?
                    <p className="wprm-paste-list-empty">{ texts.empty }</p>
                    :
                    <>
                        <p className="wprm-paste-list-help">{ texts.help }</p>
                        {
                            ! isInstructions
                            &&
                            <div className="wprm-paste-list-header" aria-hidden="true">
                                { ! isEquipment && <span className="wprm-paste-list-header-tick"></span> }
                                { columns.map( ( key ) => <span key={ key } className={ `wprm-paste-list-header-${ key }` }>{ columnLabels[ key ] }</span> ) }
                            </div>
                        }
                        <ul ref={ rowList } className="wprm-paste-list-rows">
                            { rows.map( renderRow ) }
                        </ul>
                    </>
                }
                <span className="screen-reader-text" role="status">{ announcement }</span>
            </div>
        </EditorDialog>
    );
};

export default PasteList;
