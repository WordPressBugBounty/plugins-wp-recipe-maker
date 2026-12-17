import React, { Component } from 'react';
import ReactDOM from 'react-dom';
import { DragDropContext, Droppable } from 'react-beautiful-dnd';

import { __wprm } from 'Shared/Translations';
import InlineIngredientsHelper from '../RecipeInstructions/InlineIngredientsHelper';
import FieldIngredient from '../../../fields/FieldIngredient';
import QuickEntry from '../../writing/QuickEntry';
import { tabAddsRow } from '../../writing/tab';
import { appendRows, createUidAllocator, getGroups, insertRow, isEmptyRow, moveRow, moveToGroup, removeRow, updateRow } from '../../editing/operations';
import SplitIngredient from '../../split-ingredient';
import PasteList from '../../paste-list';
import { focusTrigger } from '../../shell/layers';
import { syncSplitsInSteps } from '../../split-ingredient/parts';
import { withoutIngredientInSteps } from '../../editing/removed-rows';

const valueChanged = ( a, b ) => a !== b && JSON.stringify( a ) !== JSON.stringify( b );

// A row in the list, and the text fields of a row.
const ROW_SELECTOR = '.wprm-admin-modal-field-ingredient, .wprm-admin-modal-field-ingredient-group';
const ROW_FIELD_SELECTOR = '.wprm-admin-modal-field-richtext';

export default class IngredientsEdit extends Component {
    constructor(props) {
        super(props);

        this.container = React.createRef();

        // The uid of the ingredient that is being split, while its dialog is open.
        this.state = {
            splitUid: null,
            // Whether the dialog to paste ingredients is open.
            pasting: false,
        };

        // Row to focus after the next render, set by addField(). Rows from quick entry or a
        // pasted list leave focus where it is.
        this.lastAddedIndex = false;

        this.ingredientsRef = { current: props.ingredients };
        this.rowCallbacks = new Map();
        this.onDragEnd = this.onDragEnd.bind( this );
    }

    shouldComponentUpdate(nextProps, nextState) {
        return this.state.splitUid !== nextState.splitUid
               || this.state.pasting !== nextState.pasting
               || this.props.type !== nextProps.type
               || this.props.separateFields !== nextProps.separateFields
               || this.props.connectorControl !== nextProps.connectorControl
               || this.props.rowMarksKey !== nextProps.rowMarksKey
               || valueChanged( this.props.ingredients, nextProps.ingredients )
               || valueChanged( this.props.instructions, nextProps.instructions );
    }

    /**
     * A row that is filled in from outside, like a quick entry line when the parser answers,
     * is rendered as a new row, which would leave the cursor nowhere when it was in one of the
     * row's fields. Remember that field, to put the cursor back in it.
     *
     * @param {Object} prevProps Props before this update.
     * @return {Object|null} The row and its field that have the cursor, when the row is replaced.
     */
    getSnapshotBeforeUpdate( prevProps ) {
        const container = this.container.current;
        const active = 'undefined' === typeof document ? null : document.activeElement;
        const rowElement = container && active && container.contains( active ) ? active.closest( ROW_SELECTOR ) : null;

        if ( ! rowElement ) {
            return null;
        }

        const before = prevProps.ingredients[ Array.from( container.querySelectorAll( ROW_SELECTOR ) ).indexOf( rowElement ) ];
        const after = before ? this.props.ingredients.find( ( row ) => before.uid === row.uid ) : null;

        if ( ! after || before.type !== after.type || before.externalUpdate === after.externalUpdate ) {
            return null;
        }

        const field = Array.from( rowElement.querySelectorAll( ROW_FIELD_SELECTOR ) ).indexOf( active );

        return -1 === field ? null : { uid: before.uid, field };
    }

    componentDidUpdate( prevProps, prevState, replacedFocus ) {
        this.ingredientsRef.current = this.props.ingredients;

        if ( replacedFocus ) {
            this.focusRowField( replacedFocus.uid, replacedFocus.field );
        }

        if ( this.rowCallbacks.size > this.props.ingredients.length + 16 ) {
            const activeUids = new Set( this.props.ingredients.map( ( row ) => row.uid ) );
            for ( const uid of this.rowCallbacks.keys() ) {
                if ( ! activeUids.has( uid ) ) {
                    this.rowCallbacks.delete( uid );
                }
            }
        }

        if ( false !== this.lastAddedIndex && this.props.ingredients.length > prevProps.ingredients.length ) {
            this.focusRow( this.lastAddedIndex );
            this.lastAddedIndex = false;
        }
    }

    getRowIndex( uid ) {
        return this.ingredientsRef.current.findIndex( ( row ) => uid === row.uid );
    }

    /**
     * Stable per-uid callbacks so rows don't receive fresh closures on every render.
     *
     * @param {number} uid Row uid.
     * @return {Object}
     */
    getRowCallbacks( uid ) {
        if ( ! this.rowCallbacks.has( uid ) ) {
            this.rowCallbacks.set( uid, {
                onTab: ( event ) => {
                    const rows = this.ingredientsRef.current;
                    const index = this.getRowIndex( uid );
                    const field = rows[ index ];
                    if ( ! field ) {
                        return;
                    }

                    // Create new ingredient if we're tabbing in the last one, unless it's
                    // still empty: then Tab moves on to the entry line.
                    if ( index === rows.length - 1 && tabAddsRow( field, event.target.closest( '.wprm-admin-modal-field-ingredient, .wprm-admin-modal-field-ingredient-group' ) ) ) {
                        event.preventDefault();
                        // Use timeout to fix focus problem (because of preventDefault?).
                        setTimeout( () => {
                            this.addField( 'ingredient' );
                        } );
                    }
                },
                onChangeName: ( name, changeOptions = {} ) => {
                    this.props.onRecipeChange( ( recipe ) => {
                        const ingredients = recipe && recipe.ingredients_flat ? recipe.ingredients_flat : [];
                        const updated = updateRow( ingredients, uid, { name } );

                        return updated ? { ingredients_flat: updated.rows } : {};
                    }, {
                        historyMode: 'debounced',
                        historyBoundary: !! changeOptions.historyBoundary,
                        historyKey: `ingredients:${ uid }:name`,
                    } );
                },
                onChangeIngredient: ( ingredient, changeOptions = {} ) => {
                    this.props.onRecipeChange( ( recipe ) => {
                        const ingredients = recipe && recipe.ingredients_flat ? recipe.ingredients_flat : [];
                        const instructions = recipe && recipe.instructions_flat ? recipe.instructions_flat : [];
                        const updated = updateRow( ingredients, uid, ingredient );

                        if ( ! updated ) {
                            return {};
                        }

                        // Update text only for steps that actually reference this inline ingredient.
                        let instructionsChanged = false;
                        const updatedInstructions = instructions.map( ( instruction ) => {
                            if ( instruction && 'instruction' === instruction.type && Object.prototype.hasOwnProperty.call( instruction, 'text' ) ) {
                                const updatedText = InlineIngredientsHelper.updateInlineIngredientInText( updated.row, instruction.text );
                                if ( instruction.text !== updatedText ) {
                                    instructionsChanged = true;
                                    return {
                                        ...instruction,
                                        text: updatedText,
                                        externalUpdate: Date.now(),
                                    };
                                }
                            }
                            return instruction;
                        } );

                        const nextInstructions = syncSplitsInSteps( updated.row, instructionsChanged ? updatedInstructions : instructions );

                        return nextInstructions === instructions
                            ? { ingredients_flat: updated.rows }
                            : { ingredients_flat: updated.rows, instructions_flat: nextInstructions };
                    }, {
                        historyMode: 'debounced',
                        historyBoundary: !! changeOptions.historyBoundary,
                        historyKey: `ingredients:${ uid }:fields`,
                    } );
                },
                onDelete: () => {
                    this.props.onRecipeChange( ( recipe ) => {
                        const ingredients = recipe && recipe.ingredients_flat ? recipe.ingredients_flat : [];
                        const instructions = recipe && recipe.instructions_flat ? recipe.instructions_flat : [];
                        const result = removeRow( ingredients, uid );

                        if ( ! result ) {
                            return {};
                        }

                        const nextInstructions = withoutIngredientInSteps( result.removed, instructions );

                        return nextInstructions === instructions
                            ? { ingredients_flat: result.rows }
                            : { ingredients_flat: result.rows, instructions_flat: nextInstructions };
                    }, {
                        historyMode: 'immediate',
                        historyBoundary: true,
                        historyKey: `ingredients:${ uid }:delete`,
                    } );
                },
                onAdd: () => {
                    const index = this.getRowIndex( uid );
                    this.addField( 'ingredient', -1 === index ? false : index );
                },
                onAddGroup: () => {
                    const index = this.getRowIndex( uid );
                    this.addField( 'group', -1 === index ? false : index );
                },
                onInsertAbove: () => {
                    const index = this.getRowIndex( uid );
                    if ( -1 !== index ) {
                        this.addField( 'ingredient', index - 1 );
                    }
                },
                onMove: ( delta ) => this.changeRow( uid, 'move', ( rows, from ) => moveRow( rows, from, from + delta ) ),
                onMoveToGroup: ( groupUid ) => this.changeRow( uid, 'move', ( rows, from ) => moveToGroup( rows, from, groupUid ) ),
                onConvert: () => this.convertRow( uid ),
                onSplit: () => this.setState( { splitUid: uid } ),
            } );
        }

        return this.rowCallbacks.get( uid );
    }

    /**
     * Put the cursor in the first field of a row.
     *
     * @param {number} index Row index.
     */
    focusRow( index ) {
        const inputs = this.container.current ? this.container.current.querySelectorAll('.wprm-admin-modal-field-ingredient-group-name, .wprm-admin-modal-field-ingredient-amount') : [];

        if ( inputs.length && inputs[ index ] ) {
            inputs[ index ].focus();
        }
    }

    /**
     * Put the cursor in a text field of a row, unless it went somewhere else in the meantime.
     *
     * @param {number} uid   Row uid.
     * @param {number} field Index of the field among the row's text fields.
     */
    focusRowField( uid, field ) {
        const container = this.container.current;
        const rowElement = container ? container.querySelectorAll( ROW_SELECTOR )[ this.props.ingredients.findIndex( ( row ) => uid === row.uid ) ] : null;
        const fieldElement = rowElement ? rowElement.querySelectorAll( ROW_FIELD_SELECTOR )[ field ] : null;

        if ( fieldElement && ( ! document.activeElement || document.body === document.activeElement ) ) {
            fieldElement.focus( { preventScroll: true } );
        }
    }

    /**
     * The separate fields of a row, for typing it field by field: from Enter on the empty
     * entry line, or "Add Ingredient" when the editor preferences ask for separate fields.
     * An empty row at the end, like a new recipe's first row, is used before adding one.
     */
    showFields() {
        const last = this.props.ingredients.length - 1;

        // An empty list is hidden until a row holds something; this row is asked for.
        this.listShown = true;

        if ( 0 <= last && isEmptyRow( this.props.ingredients[ last ] ) ) {
            this.forceUpdate( () => this.focusRow( last ) );
        } else {
            this.addField( 'ingredient' );
        }
    }

    onDragEnd(result) {
        if ( result.destination ) {
            const sourceIndex = result.source.index;
            const destinationIndex = result.destination.index;
            this.props.onRecipeChange( ( recipe ) => {
                const ingredients = recipe && recipe.ingredients_flat ? recipe.ingredients_flat : [];
                const newFields = moveRow( ingredients, sourceIndex, destinationIndex );

                return newFields === ingredients ? null : { ingredients_flat: newFields };
            }, {
                historyMode: 'immediate',
                historyBoundary: true,
                historyKey: 'ingredients:reorder',
            } );
        }
    }

    /**
     * Save the parts an ingredient is split into, and bring the steps that use its parts in
     * line: their texts, and parts that are gone.
     *
     * @param {number} uid    Ingredient uid.
     * @param {Array}  splits Parts, [ { id, percentage } ]; empty for one ingredient again.
     */
    saveSplits( uid, splits ) {
        this.props.onRecipeChange( ( recipe ) => {
            const ingredients = recipe && recipe.ingredients_flat ? recipe.ingredients_flat : [];
            const instructions = recipe && recipe.instructions_flat ? recipe.instructions_flat : [];
            const updated = updateRow( ingredients, uid, { splits } );

            if ( ! updated ) {
                return {};
            }

            const nextInstructions = syncSplitsInSteps( updated.row, instructions );

            return nextInstructions === instructions
                ? { ingredients_flat: updated.rows }
                : { ingredients_flat: updated.rows, instructions_flat: nextInstructions };
        }, {
            historyMode: 'immediate',
            historyBoundary: true,
            historyKey: `ingredients:${ uid }:split`,
        } );
    }

    /**
     * The dialog to split an ingredient, over the whole editor.
     *
     * @return {Object|null} Portal into the editor, or nothing while no ingredient is split.
     */
    renderSplit() {
        const ingredient = null === this.state.splitUid ? null : this.props.ingredients.find( ( row ) => this.state.splitUid === row.uid );
        const editor = this.container.current ? this.container.current.closest( '.wprm-recipe-editor' ) : null;

        if ( ! ingredient || ! editor ) {
            return null;
        }

        return ReactDOM.createPortal(
            <SplitIngredient
                ingredient={ ingredient }
                instructions={ this.props.instructions }
                onSave={ ( splits ) => this.saveSplits( ingredient.uid, splits ) }
                onClose={ () => this.setState( { splitUid: null } ) }
            />,
            editor
        );
    }

    /**
     * Add pasted ingredients at the end of the list, as the entry line adds a pasted list: a
     * new recipe's empty first row is used, not left above them. Or replace the list: every
     * current row goes as deleting it by hand does, and the new rows get uids none of them
     * had, so nothing that still names an old uid points at a new row. One undo step.
     *
     * @param {Array}  ingredients_flat Rows from the paste dialog.
     * @param {Object} options
     * @param {bool}   options.replace  Replace the current rows.
     */
    addPasted( ingredients_flat, { replace = false } = {} ) {
        this.props.onRecipeChange( ( recipe ) => {
            const currentIngredients = recipe && recipe.ingredients_flat ? recipe.ingredients_flat : [];

            if ( ! replace ) {
                return {
                    ingredients_flat: appendRows( currentIngredients, ingredients_flat ).rows,
                };
            }

            const instructions = recipe && recipe.instructions_flat ? recipe.instructions_flat : [];
            const nextInstructions = currentIngredients.reduce( ( steps, row ) => withoutIngredientInSteps( row, steps ), instructions );
            const allocateUid = createUidAllocator( currentIngredients );
            const rows = ingredients_flat.map( ( { uid, ...row } ) => ( { ...row, uid: allocateUid() } ) );

            return nextInstructions === instructions
                ? { ingredients_flat: rows }
                : { ingredients_flat: rows, instructions_flat: nextInstructions };
        }, {
            historyMode: 'immediate',
            historyBoundary: true,
            historyKey: replace ? 'ingredients:bulk_replace' : 'ingredients:bulk_add',
        } );
    }

    /**
     * The dialog to paste ingredients, over the whole editor.
     *
     * @return {Object|null} Portal into the editor, or nothing while it is closed.
     */
    renderPaste() {
        const editor = this.container.current ? this.container.current.closest( '.wprm-recipe-editor' ) : null;

        if ( ! this.state.pasting || ! editor ) {
            return null;
        }

        return ReactDOM.createPortal(
            <PasteList
                field="ingredients"
                recipeType={ this.props.type }
                current={ this.props.ingredients.filter( ( row ) => 'group' !== row.type && ! isEmptyRow( row ) ).length }
                onAdd={ ( ingredients_flat, options ) => this.addPasted( ingredients_flat, options ) }
                onClose={ () => this.setState( { pasting: false } ) }
            />,
            editor
        );
    }

    /**
     * Change the rows through the row menu, finding the row by uid in the latest recipe.
     *
     * @param {number}   uid       Row uid.
     * @param {string}   key       History key.
     * @param {Function} transform ( rows, index ) => new rows.
     */
    changeRow( uid, key, transform ) {
        this.props.onRecipeChange( ( recipe ) => {
            const ingredients = recipe && recipe.ingredients_flat ? recipe.ingredients_flat : [];
            const index = ingredients.findIndex( ( row ) => uid === row.uid );
            const newFields = -1 === index ? ingredients : transform( ingredients, index );

            return newFields === ingredients ? null : { ingredients_flat: newFields };
        }, {
            historyMode: 'immediate',
            historyBoundary: true,
            historyKey: `ingredients:${ uid }:${ key }`,
        } );
    }

    /**
     * An ingredient becomes a group header and the other way around. A header keeps all the
     * ingredient's text, so nothing typed is lost.
     */
    convertRow( uid ) {
        this.changeRow( uid, 'convert', ( rows, index ) => {
            const row = rows[ index ];
            const newFields = [ ...rows ];

            if ( 'group' === row.type ) {
                newFields[ index ] = { uid: row.uid, type: 'ingredient', amount: '', unit: '', name: row.name || '', notes: '', externalUpdate: Date.now() };
            } else {
                const name = [ row.amount, row.unit, row.name, row.notes ].map( ( part ) => `${ part || '' }`.trim() ).filter( Boolean ).join( ' ' );
                newFields[ index ] = { uid: row.uid, type: 'group', name, externalUpdate: Date.now() };
            }

            return newFields;
        } );
    }

    addField(type, afterIndex = false) {
        const newField = 'group' === type
            ? { type: 'group', name: '' }
            : { type: 'ingredient', amount: '', unit: '', name: '', notes: '' };

        this.props.onRecipeChange( ( recipe ) => {
            const ingredients = recipe && recipe.ingredients_flat ? recipe.ingredients_flat : [];
            const { rows, index } = insertRow( ingredients, newField, afterIndex );
            this.lastAddedIndex = index;

            return {
                ingredients_flat: rows,
            };
        }, {
            historyMode: 'immediate',
            historyBoundary: true,
            historyKey: `ingredients:add:${ type }`,
        } );
    }

    render() {
        this.ingredientsRef.current = this.props.ingredients;

        // Only the first ingredient shows the notes example; others show it while focused.
        const firstIngredientIndex = this.props.ingredients.findIndex( ( field ) => 'ingredient' === field.type );

        // Groups a row can move to, for the row menu. Names and uids only, so adding a row
        // doesn't re-render every other row.
        const groupList = getGroups( this.props.ingredients );
        const groups = groupList.map( ( group ) => ( { uid: group.uid, name: group.name } ) );
        const getGroupUid = ( index ) => {
            const group = groupList.find( ( candidate ) => candidate.index < index && index < candidate.end );
            return group ? group.uid : null;
        };

        // Once the list shows it stays, so a row emptied while typing doesn't disappear. With
        // separate fields chosen in the editor preferences, a new recipe's empty first row
        // shows from the start, as before 20.0.0.
        this.listShown = this.listShown || this.props.separateFields || ! this.props.ingredients.every( isEmptyRow );

        // A named ingredient's marks, set or not: the set ones show, all of them are in its menu.
        const rowMarks = this.props.ingredients.map( ( field ) => 'group' !== field.type && field.name && this.props.getRowMarks ? this.props.getRowMarks( field ) : null );

        // The icons beside the fields get one width in the whole list (rows.scss), so every
        // row's notes and the entry line end in the same place. Each kind of mark has its own
        // column, split first, and only once a row in the list has one: a recipe without
        // links, products or splits keeps all the room for its fields.
        const markColumns = [
            ...( this.props.ingredients.some( ( field ) => 'group' !== field.type && field.splits && field.splits.length ) ? [ 'split' ] : [] ),
            ...( this.props.getRowMarks ? this.props.getRowMarks( {} ) : [] )
                .map( ( mark ) => mark.id )
                .filter( ( id ) => rowMarks.some( ( marks ) => marks && marks.some( ( mark ) => id === mark.id && mark.set ) ) ),
        ];
        const iconSlots = markColumns.length;

        return (
            <div
                className="wprm-admin-modal-field-ingredient-edit-container"
                ref={ this.container }
                style={ { '--wprm-recipe-editor-row-icon-slots': iconSlots } }
            >
                <DragDropContext
                    onDragEnd={ this.onDragEnd }
                >
                    <Droppable
                        droppableId="wprm-ingredients"
                    >
                        {(provided, snapshot) => (
                            <div
                                // An empty list is only its entry line: the column headings and
                                // a new recipe's empty first row wait until there is a row with
                                // something in it. Quick entry fills that empty row first.
                                className={`${ this.listShown ? '' : 'wprm-recipe-editor-list-empty' }${ snapshot.isDraggingOver ? ' wprm-admin-modal-field-ingredient-container-draggingover' : ''}`}
                                ref={provided.innerRef}
                                {...provided.droppableProps}
                            >
                                <div className="wprm-admin-modal-field-ingredient-header-container">
                                    <div className="wprm-admin-modal-field-ingredient-header">{ __wprm( 'Amount' ) }</div>
                                    <div className="wprm-admin-modal-field-ingredient-header">{ __wprm( 'Unit' ) }</div>
                                    <div className="wprm-admin-modal-field-ingredient-header">{ __wprm( 'Name' ) } <span className="wprm-admin-modal-field-ingredient-header-required">({ __wprm( 'required' ) })</span></div>
                                    <div className="wprm-admin-modal-field-ingredient-header">{ __wprm( 'Notes' ) }</div>
                                </div>
                                {
                                    this.props.ingredients.map( ( field, index ) => (
                                        <FieldIngredient
                                            { ...field }
                                            recipeType={ this.props.type }
                                            recipeLanguage={ this.props.language }
                                            recipeUnitSystem={ this.props.unitSystem }
                                            connectorControl={ this.props.connectorControl }
                                            index={ index }
                                            marks={ rowMarks[ index ] }
                                            markColumns={ markColumns }
                                            isFirstIngredient={ index === firstIngredientIndex }
                                            key={ `ingredient-${field.uid}${ field.externalUpdate ? `-${ field.externalUpdate }` : '' }` }
                                            isLast={ index === this.props.ingredients.length - 1 }
                                            groups={ groups }
                                            groupUid={ getGroupUid( index ) }
                                            openSecondaryModal={ this.props.openSecondaryModal }
                                            { ...this.getRowCallbacks( field.uid ) }
                                        />
                                    ) )
                                }
                                {provided.placeholder}
                            </div>
                        )}
                    </Droppable>
                </DragDropContext>
                <QuickEntry
                    field="ingredients"
                    recipeType={ this.props.type }
                    language={ this.props.language }
                    onRecipeChange={ this.props.onRecipeChange }
                    onShowFields={ () => this.showFields() }
                    hidden={ this.props.separateFields }
                />
                { /* The entry line adds rows; the rest are quiet links. */ }
                <div
                    className="wprm-admin-modal-field-ingredient-actions wprm-recipe-editor-list-links"
                >
                    {
                        this.props.separateFields
                        &&
                        <button
                            type="button"
                            className="button-link wprm-recipe-editor-list-links-primary"
                            onClick={ ( e ) => {
                                e.preventDefault();
                                this.showFields();
                            } }
                        >{ 'howto' === this.props.type ? __wprm( 'Add material' ) : __wprm( 'Add ingredient' ) }</button>
                    }
                    <button
                        type="button"
                        className="button-link"
                        onClick={(e) => {
                            e.preventDefault();
                            this.addField( 'group' );
                        } }
                    >{ __wprm( 'Add group' ) }</button>
                    <button
                        type="button"
                        className="button-link"
                        onClick={(e) => {
                            e.preventDefault();
                            focusTrigger( e );
                            this.setState( { pasting: true } );
                        } }
                    >{ 'howto' === this.props.type ? __wprm( 'Paste materials' ) : __wprm( 'Paste ingredients' ) }</button>
                </div>
                { this.renderSplit() }
                { this.renderPaste() }
            </div>
        );
    }
}
