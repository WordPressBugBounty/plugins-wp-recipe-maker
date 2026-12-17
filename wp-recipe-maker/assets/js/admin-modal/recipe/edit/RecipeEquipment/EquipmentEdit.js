import React, { Component } from 'react';
import ReactDOM from 'react-dom';
import { DragDropContext, Droppable } from 'react-beautiful-dnd';

import '../../../../../css/admin/modal/recipe/fields/equipment.scss';

import { __wprm } from 'Shared/Translations';
import FieldEquipment from '../../../fields/FieldEquipment';
import QuickEntry from '../../writing/QuickEntry';
import { tabAddsRow } from '../../writing/tab';
import { appendRows, createUidAllocator, insertRow, isEmptyRow, moveRow, removeRow, updateRow } from '../../editing/operations';
import PasteList from '../../paste-list';
import { focusTrigger } from '../../shell/layers';
import { withoutEquipmentInSteps } from '../../editing/removed-rows';

const valueChanged = ( a, b ) => a !== b && JSON.stringify( a ) !== JSON.stringify( b );

export default class EquipmentEdit extends Component {
    constructor(props) {
        super(props);

        this.container = React.createRef();

        // Whether the dialog to paste equipment is open.
        this.state = {
            pasting: false,
        };

        // Row to focus after the next render, set by addField(). Rows from quick entry leave
        // focus where it is.
        this.lastAddedIndex = false;

        this.equipmentRef = { current: props.equipment };
        this.rowCallbacks = new Map();
        this.onDragEnd = this.onDragEnd.bind( this );
    }

    shouldComponentUpdate(nextProps, nextState) {
        return this.state.pasting !== nextState.pasting
               || this.props.type !== nextProps.type
               || this.props.separateFields !== nextProps.separateFields
               || this.props.rowMarksKey !== nextProps.rowMarksKey
               || valueChanged( this.props.equipment, nextProps.equipment );
    }

    componentDidUpdate( prevProps ) {
        this.equipmentRef.current = this.props.equipment;

        if ( this.rowCallbacks.size > this.props.equipment.length + 16 ) {
            const activeUids = new Set( this.props.equipment.map( ( row ) => row.uid ) );
            for ( const uid of this.rowCallbacks.keys() ) {
                if ( ! activeUids.has( uid ) ) {
                    this.rowCallbacks.delete( uid );
                }
            }
        }

        if ( false !== this.lastAddedIndex && this.props.equipment.length > prevProps.equipment.length ) {
            this.focusRow( this.lastAddedIndex );
            this.lastAddedIndex = false;
        }
    }

    getRowIndex( uid, fallbackIndex = -1 ) {
        if ( undefined !== uid && null !== uid && '' !== uid ) {
            const found = this.equipmentRef.current.findIndex( ( row ) => row && uid === row.uid );
            if ( 0 <= found ) {
                return found;
            }
        }
        return 0 <= fallbackIndex && fallbackIndex < this.equipmentRef.current.length ? fallbackIndex : -1;
    }

    buildRowCallbacks( uid, fallbackIndex = -1 ) {
        const keySuffix = undefined !== uid && null !== uid && '' !== uid ? uid : fallbackIndex;
        return {
            onTab: ( event ) => {
                const rows = this.equipmentRef.current;
                const index = this.getRowIndex( uid, fallbackIndex );
                const field = rows[ index ];
                if ( ! field ) {
                    return;
                }

                // Create new equipment if we're tabbing in the last one, unless it's
                // still empty: then Tab moves on to the entry line.
                if ( index === rows.length - 1 && tabAddsRow( field, event.target.closest( '.wprm-admin-modal-field-equipment' ) ) ) {
                    event.preventDefault();
                    // Use timeout to fix focus problem (because of preventDefault?).
                    setTimeout( () => {
                        this.addField();
                    } );
                }
            },
            onAdd: () => {
                const index = this.getRowIndex( uid, fallbackIndex );
                this.addField( -1 === index ? false : index );
            },
            onInsertAbove: () => {
                const index = this.getRowIndex( uid, fallbackIndex );
                if ( -1 !== index ) {
                    this.addField( index - 1 );
                }
            },
            onMove: ( delta ) => {
                this.props.onRecipeChange( ( recipe ) => {
                    const equipment = recipe && recipe.equipment ? recipe.equipment : [];
                    const from = undefined !== uid && null !== uid && '' !== uid
                        ? equipment.findIndex( ( row ) => row && uid === row.uid )
                        : fallbackIndex;
                    const newFields = -1 === from || from >= equipment.length ? equipment : moveRow( equipment, from, from + delta );

                    return newFields === equipment ? null : { equipment: newFields };
                }, {
                    historyMode: 'immediate',
                    historyBoundary: true,
                    historyKey: `equipment:${ keySuffix }:move`,
                } );
            },
            onChangeEquipment: ( equipment, changeOptions = {} ) => {
                this.props.onRecipeChange( ( recipe ) => {
                    const currentEquipment = recipe && recipe.equipment ? recipe.equipment : [];
                    const updated = updateRow( currentEquipment, uid, equipment, fallbackIndex );

                    return updated ? { equipment: updated.rows } : {};
                }, {
                    historyMode: 'debounced',
                    historyBoundary: !! changeOptions.historyBoundary,
                    historyKey: `equipment:${ keySuffix }:fields`,
                } );
            },
            onDelete: () => {
                this.props.onRecipeChange( ( recipe ) => {
                    const currentEquipment = recipe && recipe.equipment ? recipe.equipment : [];
                    const result = removeRow( currentEquipment, uid, fallbackIndex );

                    if ( ! result ) {
                        return {};
                    }

                    const instructions = recipe && recipe.instructions_flat ? recipe.instructions_flat : [];
                    const instructionsFlat = withoutEquipmentInSteps( [ result.removed ? result.removed.uid : uid ], instructions );
                    const instructionsChanged = instructionsFlat !== instructions;

                    return instructionsChanged
                        ? { equipment: result.rows, instructions_flat: instructionsFlat }
                        : { equipment: result.rows };
                }, {
                    historyMode: 'immediate',
                    historyBoundary: true,
                    historyKey: `equipment:${ keySuffix }:delete`,
                } );
            },
        };
    }

    /**
     * Stable per-uid callbacks so rows don't receive fresh closures on every render.
     * Falls back to row index when a standalone caller passes rows without uids.
     *
     * @param {*}      uid           Row uid.
     * @param {number} fallbackIndex Row index.
     * @return {Object}
     */
    getRowCallbacks( uid, fallbackIndex ) {
        if ( undefined === uid || null === uid || '' === uid ) {
            return this.buildRowCallbacks( uid, fallbackIndex );
        }

        if ( ! this.rowCallbacks.has( uid ) ) {
            this.rowCallbacks.set( uid, this.buildRowCallbacks( uid, -1 ) );
        }

        return this.rowCallbacks.get( uid );
    }

    /**
     * Put the cursor in the first field of a row.
     *
     * @param {number} index Row index.
     */
    focusRow( index ) {
        const inputs = this.container.current ? this.container.current.querySelectorAll('.wprm-admin-modal-field-equipment-amount') : [];

        if ( inputs.length && inputs[ index ] ) {
            inputs[ index ].focus();
        }
    }

    /**
     * The separate fields of a row (see IngredientsEdit.showFields()).
     */
    showFields() {
        const last = this.props.equipment.length - 1;

        this.listShown = true;

        if ( 0 <= last && isEmptyRow( this.props.equipment[ last ] ) ) {
            this.forceUpdate( () => this.focusRow( last ) );
        } else {
            this.addField();
        }
    }

    onDragEnd(result) {
        if ( result.destination ) {
            const sourceIndex = result.source.index;
            const destinationIndex = result.destination.index;
            this.props.onRecipeChange( ( recipe ) => {
                const equipment = recipe && recipe.equipment ? recipe.equipment : [];
                const newFields = moveRow( equipment, sourceIndex, destinationIndex );

                return newFields === equipment ? null : { equipment: newFields };
            }, {
                historyMode: 'immediate',
                historyBoundary: true,
                historyKey: 'equipment:reorder',
            } );
        }
    }

    addField( afterIndex = false ) {
        this.props.onRecipeChange( ( recipe ) => {
            const equipment = recipe && recipe.equipment ? recipe.equipment : [];
            const { rows, index } = insertRow( equipment, { name: '' }, afterIndex );
            this.lastAddedIndex = index;

            return {
                equipment: rows,
            };
        }, {
            historyMode: 'immediate',
            historyBoundary: true,
            historyKey: 'equipment:add',
        } );
    }

    /**
     * Add pasted equipment at the end of the list, as the entry line adds a pasted list. Or
     * replace the list: every current row goes, as deleting it by hand does, and the new rows
     * get uids none of them had. One undo step.
     *
     * @param {Array}  equipment Rows from the paste dialog.
     * @param {Object} options
     * @param {bool}   options.replace Replace the current rows.
     */
    addPasted( equipment, { replace = false } = {} ) {
        this.props.onRecipeChange( ( recipe ) => {
            const current = recipe && recipe.equipment ? recipe.equipment : [];

            if ( ! replace ) {
                return {
                    equipment: appendRows( current, equipment ).rows,
                };
            }

            const instructions = recipe && recipe.instructions_flat ? recipe.instructions_flat : [];
            const instructionsFlat = withoutEquipmentInSteps( current.map( ( row ) => row.uid ), instructions );
            const allocateUid = createUidAllocator( current );
            const rows = equipment.map( ( row ) => ( { ...row, uid: allocateUid() } ) );

            return instructionsFlat === instructions
                ? { equipment: rows }
                : { equipment: rows, instructions_flat: instructionsFlat };
        }, {
            historyMode: 'immediate',
            historyBoundary: true,
            historyKey: replace ? 'equipment:bulk_replace' : 'equipment:bulk_add',
        } );
    }

    /**
     * The dialog to paste equipment, over the whole editor.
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
                field="equipment"
                recipeType={ this.props.type }
                current={ this.props.equipment.filter( ( row ) => ! isEmptyRow( row ) ).length }
                onAdd={ ( equipment, options ) => this.addPasted( equipment, options ) }
                onClose={ () => this.setState( { pasting: false } ) }
            />,
            editor
        );
    }

    render() {
        this.equipmentRef.current = this.props.equipment;

        // Once the list shows it stays, so a row emptied while typing doesn't disappear.
        this.listShown = this.listShown || this.props.separateFields || ! this.props.equipment.every( isEmptyRow );

        // One width for the icons beside the fields in the whole list, with a column for each
        // kind of mark a row in it has (see IngredientsEdit).
        const rowMarks = this.props.equipment.map( ( field ) => field.name && this.props.getRowMarks ? this.props.getRowMarks( field ) : null );
        const markColumns = ( this.props.getRowMarks ? this.props.getRowMarks( {} ) : [] )
            .map( ( mark ) => mark.id )
            .filter( ( id ) => rowMarks.some( ( marks ) => marks && marks.some( ( mark ) => id === mark.id && mark.set ) ) );
        const iconSlots = markColumns.length;

        return (
            <div
                className="wprm-admin-modal-field-equipment-edit-container"
                ref={ this.container }
                style={ { '--wprm-recipe-editor-row-icon-slots': iconSlots } }
            >
                <DragDropContext
                    onDragEnd={ this.onDragEnd }
                >
                    <Droppable
                        droppableId="wprm-equipment"
                    >
                        {(provided, snapshot) => (
                            <div
                                // An empty list is only its entry line (see IngredientsEdit).
                                className={`${ this.listShown ? '' : 'wprm-recipe-editor-list-empty' }${ snapshot.isDraggingOver ? ' wprm-admin-modal-field-equipment-container-draggingover' : ''}`}
                                ref={provided.innerRef}
                                {...provided.droppableProps}
                            >
                                <div className="wprm-admin-modal-field-equipment-header-container">
                                    <div className="wprm-admin-modal-field-equipment-header">{ __wprm( 'Amount' ) }</div>
                                    <div className="wprm-admin-modal-field-equipment-header">{ __wprm( 'Name' ) } <span className="wprm-admin-modal-field-equipment-header-required">({ __wprm( 'required' ) })</span></div>
                                    <div className="wprm-admin-modal-field-equipment-header">{ __wprm( 'Notes' ) }</div>
                                </div>
                                {
                                    this.props.equipment.map( ( field, index ) => {
                                        const hasUid = undefined !== field.uid && null !== field.uid && '' !== field.uid;
                                        const rowId = hasUid ? `equipment-uid-${ field.uid }` : `equipment-index-${ index }`;

                                        return (
                                            <FieldEquipment
                                                { ...field }
                                                recipeType={ this.props.type }
                                                index={ index }
                                                draggableId={ rowId }
                                                marks={ rowMarks[ index ] }
                                                markColumns={ markColumns }
                                                key={ `${ rowId }${ field.externalUpdate ? `-${ field.externalUpdate }` : '' }` }
                                                isLast={ index === this.props.equipment.length - 1 }
                                                { ...this.getRowCallbacks( field.uid, index ) }
                                            />
                                        );
                                    } )
                                }
                                {provided.placeholder}
                            </div>
                        )}
                    </Droppable>
                </DragDropContext>
                <QuickEntry
                    field="equipment"
                    recipeType={ this.props.type }
                    onRecipeChange={ this.props.onRecipeChange }
                    onShowFields={ () => this.showFields() }
                    hidden={ this.props.separateFields }
                />
                <div className="wprm-admin-modal-field-equipment-actions wprm-recipe-editor-list-links">
                    {
                        // Separate fields chosen in the editor preferences: the add link of before
                        // 20.0.0, which also uses an empty row at the end before adding one.
                        this.props.separateFields
                        &&
                        <button
                            type="button"
                            className="button-link wprm-recipe-editor-list-links-primary"
                            onClick={ ( e ) => {
                                e.preventDefault();
                                this.showFields();
                            } }
                        >{ __wprm( 'Add equipment' ) }</button>
                    }
                    <button
                        type="button"
                        className="button-link"
                        onClick={ ( e ) => {
                            e.preventDefault();
                            focusTrigger( e );
                            this.setState( { pasting: true } );
                        } }
                    >{ __wprm( 'Paste equipment' ) }</button>
                </div>
                { this.renderPaste() }
            </div>
        );
    }
}
