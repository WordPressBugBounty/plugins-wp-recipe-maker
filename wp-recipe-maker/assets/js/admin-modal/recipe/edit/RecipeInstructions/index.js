import React, { Component, Fragment } from 'react';
import ReactDOM from 'react-dom';
import { DragDropContext, Droppable } from 'react-beautiful-dnd';
import he from 'he';
const { hooks } = WPRecipeMakerAdmin['wp-recipe-maker/dist/shared'];

import '../../../../../css/admin/modal/recipe/fields/instructions.scss';

import { __wprm } from 'Shared/Translations';
import Helpers from 'Shared/Helpers';

import FieldInstruction from '../../../fields/FieldInstruction';
import { appendRows, createUidAllocator, getGroups, insertRow, moveRow, moveToGroup, removeRow, updateRow } from '../../editing/operations';
import { getEquipmentLabels, getIngredientLabels } from '../../association-labels';
import { getTypedGroupName, groupNameHtml, hasStepExtras, isTextRow, planSplit, splitIntoSteps, splitOfferFor, stepToGroupName } from '../../writing/steps';
import { tabAddsStep } from '../../writing/tab';
import PasteList from '../../paste-list';
import { focusTrigger } from '../../shell/layers';

// View ids (docs/plans/archive/20.0.0-recipe-modal-phase-1.md, section 3.4) and the edit modes the
// instruction fields use. There is only the plain view, which shows step media when that
// tool is on: what a step uses is on a line under its text and inline ingredients are typed
// with "@" (plan section 20, item 23).
const VIEW_TO_EDIT_MODE = {
    edit: 'media',
};

const valueChanged = ( a, b ) => a !== b && JSON.stringify( a ) !== JSON.stringify( b );

// Nothing typed or added in it, like a new recipe's first step.
const hasNoText = ( row ) => '' === Helpers.stripHtml( `${ row.text || '' }` ).replace( /&nbsp;/g, ' ' ).trim();
const isBlankStep = ( row ) => !! row && 'instruction' === row.type && ! hasStepExtras( row ) && hasNoText( row );
const isBlankTip = ( row ) => !! row && 'tip' === row.type && hasNoText( row );

export default class RecipeInstructions extends Component {
    constructor(props) {
        super(props);

        this.state = {
            // Several paragraphs pasted into a step: { uid, steps, groups } (plan 10.3).
            splitOffer: false,
            // Steps whose "Make it a group" offer was turned down: uid => the text it was for.
            keptAsStep: {},
            // Whether the dialog to paste instructions is open.
            pasting: false,
        };

        this.container = React.createRef();

        // Row to focus after the next render, set by addField(), splitStep() and convertRow().
        this.lastAddedIndex = false;
        this.lastAddedUid = false;
        this.lastAddedFocus = 'start';
        this.lastAddedConverted = false;

        // Step and tip editors by uid, and the callbacks each one gets, kept stable so the
        // editors don't re-render for them (docs/plans/archive/20.0.0-recipe-modal-phase-1.md, 3.10).
        this.stepEditors = new Map();
        this.stepCallbacks = new Map();

        // Mutable ref to store instructions without causing re-renders.
        this.instructionsRef = { current: props.instructions };

        // Memoized derived data so editing one step doesn't pass fresh arrays to every other step.
        this.memoIngredients = null;
        this.memoEquipment = null;
        this.memoInstructions = null;

        this.onDragEnd = this.onDragEnd.bind( this );
    }

    shouldComponentUpdate(nextProps, nextState) {
        return this.state.splitOffer !== nextState.splitOffer
            || this.state.pasting !== nextState.pasting
            || this.state.keptAsStep !== nextState.keptAsStep
            || this.props.view !== nextProps.view
            || this.props.stepMedia !== nextProps.stepMedia
            || this.props.stepIngredients !== nextProps.stepIngredients
            || this.props.stepEquipment !== nextProps.stepEquipment
            || this.props.stepNames !== nextProps.stepNames
            || this.props.type !== nextProps.type
            || this.props.allowVideo !== nextProps.allowVideo
            || valueChanged( this.props.instructions, nextProps.instructions )
            || valueChanged( this.props.ingredients, nextProps.ingredients )
            || valueChanged( this.props.equipment, nextProps.equipment );
    }

    componentDidUpdate( prevProps ) {
        // Update ref on every update.
        this.instructionsRef.current = this.props.instructions;

        // Prune cached callbacks for deleted rows so the map stays bounded.
        if ( this.stepCallbacks.size > this.props.instructions.length + 16 ) {
            const activeUids = new Set( this.props.instructions.map( ( row ) => row.uid ) );
            for ( const uid of this.stepCallbacks.keys() ) {
                if ( ! activeUids.has( uid ) ) {
                    this.stepCallbacks.delete( uid );
                }
            }
        }

        // A converted row keeps the count of rows.
        const rowsAdded = this.props.instructions.length > prevProps.instructions.length;
        const rowConverted = this.lastAddedConverted && this.props.instructions !== prevProps.instructions;

        if ( false !== this.lastAddedIndex && ( rowsAdded || rowConverted ) ) {
            this.lastAddedConverted = false;

            const editor = this.stepEditors.get( this.lastAddedUid );

            if ( editor ) {
                editor.focusAt( this.lastAddedFocus );
            } else {
                // Groups have no step editor.
                const inputs = this.container.current.querySelectorAll('.wprm-admin-modal-field-richtext:not(.wprm-admin-modal-field-instruction-name)');

                if ( inputs.length && inputs[ this.lastAddedIndex ] ) {
                    inputs[ this.lastAddedIndex ].focus();
                }
            }

            this.lastAddedIndex = false;
        }
    }

    /**
     * Update a single instruction row immutably by uid without deep-cloning the whole list.
     *
     * @param {number}          uid            Row uid.
     * @param {Object|Function} patchOrUpdate  Fields to merge, or ( rowCopy ) => updatedRow.
     * @param {Object}          historyOptions History options passed to onRecipeChange.
     */
    updateInstructionRow( uid, patchOrUpdate, historyOptions, fallbackIndex = -1 ) {
        this.props.onRecipeChange( ( recipe ) => {
            const instructions = recipe && recipe.instructions_flat ? recipe.instructions_flat : [];
            const updated = updateRow( instructions, uid, patchOrUpdate, fallbackIndex );

            return updated ? { instructions_flat: updated.rows } : {};
        }, historyOptions );
    }

    /**
     * All callbacks for one instruction row, cached per uid so steps don't re-render for
     * fresh inline closures (docs/plans/archive/20.0.0-recipe-modal-phase-1.md, 3.10).
     *
     * @param {number} uid Step uid.
     * @return {Object}
     */
    getStepCallbacks( uid ) {
        if ( ! this.stepCallbacks.has( uid ) ) {
            this.stepCallbacks.set( uid, {
                editorRef: ( editor ) => {
                    if ( editor ) {
                        this.stepEditors.set( uid, editor );
                    } else {
                        this.stepEditors.delete( uid );
                    }
                },
                onEnterAtEmptyEnd: () => this.startNextStep( uid ),
                onBackspaceWhenEmpty: () => this.removeEmptyStep( uid ),
                onArrowUpAtFirstLine: () => this.focusNeighbour( uid, -1 ),
                onArrowDownAtLastLine: () => this.focusNeighbour( uid, 1 ),
                onPasteParagraphs: ( blocks ) => {
                    // A numbered list's labels on their own line don't count as steps.
                    const offer = splitOfferFor( planSplit( blocks ) );
                    if ( offer ) {
                        this.setState( { splitOffer: { uid, ...offer } } );
                    }
                },
                onMakeGroup: () => this.makeGroup( uid ),
                onKeepAsStep: ( text ) => this.setState( ( state ) => ( { keptAsStep: { ...state.keptAsStep, [ uid ]: text } } ) ),
                onSlashGroup: () => {
                    const index = this.getRowIndex( uid );
                    if ( -1 !== index ) {
                        this.addField( 'group', index - 1 );
                    }
                },
                onSplit: () => this.splitStep( uid ),
                onAddTipBelow: () => {
                    const index = this.getRowIndex( uid );
                    if ( -1 !== index ) {
                        this.addField( 'tip', index );
                    }
                },
                onDismissSplit: () => this.setState( ( state ) => state.splitOffer && uid === state.splitOffer.uid ? { splitOffer: false } : null ),
                onMove: ( delta ) => this.changeRow( uid, 'move', ( rows, from ) => moveRow( rows, from, from + delta ) ),
                onMoveToGroup: ( groupUid ) => this.changeRow( uid, 'move', ( rows, from ) => moveToGroup( rows, from, groupUid ) ),
                onInsertAbove: () => {
                    const index = this.getRowIndex( uid );
                    if ( -1 !== index ) {
                        this.addField( 'instruction', index - 1 );
                    }
                },
                onAdd: () => {
                    const index = this.getRowIndex( uid );
                    this.addField( 'instruction', -1 === index ? false : index );
                },
                onAddGroup: () => {
                    const index = this.getRowIndex( uid );
                    this.addField( 'group', -1 === index ? false : index );
                },
                onConvert: () => this.convertRow( uid ),
                onDelete: () => this.deleteRow( uid ),
                onTab: ( event ) => {
                    const rows = this.instructionsRef.current;
                    const index = this.getRowIndex( uid );
                    const field = rows[ index ];
                    if ( ! field ) {
                        return;
                    }

                    // Tab goes to the split or group offer when there is one.
                    const hasOffer = ( this.state.splitOffer && uid === this.state.splitOffer.uid )
                        || ( 'instruction' === field.type && field.text !== this.state.keptAsStep[ uid ] && ! hasStepExtras( field ) && false !== getTypedGroupName( field.text ) );
                    if ( ! hasOffer ) {
                        // Create new instruction if we're tabbing in the last one, unless it's
                        // still empty: then Tab moves on to the links below.
                        if ( index === rows.length - 1 && tabAddsStep( field, this.stepEditors.get( uid ) ) ) {
                            event.preventDefault();
                            // Use timeout to fix focus problem (because of preventDefault?).
                            setTimeout( () => {
                                this.addField( 'instruction' );
                            } );
                        }
                    }
                },
                onChangeName: ( name, changeOptions = {} ) => this.updateInstructionRow( uid, { name }, {
                    historyMode: 'debounced',
                    historyBoundary: !! changeOptions.historyBoundary,
                    historyKey: `instructions:${ uid }:name`,
                } ),
                onChangeText: ( text, changeOptions = {} ) => this.updateInstructionRow( uid, { text }, {
                    historyMode: 'debounced',
                    historyBoundary: !! changeOptions.historyBoundary,
                    historyKey: `instructions:${ uid }:text`,
                } ),
                onChangeImage: ( image, url ) => this.updateInstructionRow( uid, ( row ) => {
                    // Deep-clone only this single instruction row so extension filters mutating
                    // nested properties (e.g. video) cannot corrupt the pre-edit Undo snapshot.
                    const cloned = JSON.parse( JSON.stringify( row ) );
                    cloned.image = image;
                    cloned.image_url = url;
                    return hooks.applyFilters( 'modalRecipeInstructionImageChange', cloned, image, url );
                }, {
                    historyMode: 'immediate',
                    historyBoundary: true,
                    historyKey: `instructions:${ uid }:image`,
                } ),
                onChangeField: ( key, value, changeOptions = {} ) => this.updateInstructionRow( uid, { [ key ]: value }, {
                    historyMode: changeOptions.historyMode ? changeOptions.historyMode : 'debounced',
                    historyBoundary: !! changeOptions.historyBoundary,
                    historyKey: `instructions:${ uid }:${ key }`,
                } ),
                onChangeVideo: ( video, changeOptions = {} ) => this.updateInstructionRow( uid, { video }, {
                    historyMode: changeOptions.historyMode ? changeOptions.historyMode : 'debounced',
                    historyBoundary: !! changeOptions.historyBoundary,
                    historyKey: `instructions:${ uid }:video`,
                } ),
                onChangeIngredients: ( ingredients ) => this.updateInstructionRow( uid, { ingredients }, {
                    historyMode: 'immediate',
                    historyBoundary: true,
                    historyKey: `instructions:${ uid }:ingredients`,
                } ),
                onChangeEquipment: ( equipment ) => this.updateInstructionRow( uid, { equipment }, {
                    historyMode: 'immediate',
                    historyBoundary: true,
                    historyKey: `instructions:${ uid }:equipment`,
                } ),
                onChangeTipIcon: ( tip_icon ) => this.updateInstructionRow( uid, { tip_icon }, {
                    historyMode: 'immediate',
                    historyBoundary: true,
                    historyKey: `instructions:${ uid }:tip_icon`,
                } ),
                onChangeTipAccent: ( tip_accent, changeOptions = {} ) => this.updateInstructionRow( uid, { tip_accent }, {
                    historyMode: 'debounced',
                    historyBoundary: !! changeOptions.historyBoundary,
                    historyKey: `instructions:${ uid }:tip_accent`,
                } ),
                onChangeTipStyle: ( tip_icon, tip_accent, tip_style, tipTextColor, tipLabel ) => this.updateInstructionRow( uid, {
                    tip_icon,
                    tip_accent,
                    tip_style,
                    tip_text_color: tipTextColor || '',
                    tip_label: tipLabel || '',
                }, {
                    historyMode: 'immediate',
                    historyBoundary: true,
                    historyKey: `instructions:${ uid }:tip_style`,
                } ),
                onChangeAllTipsStyle: ( tipStyle, ownLabel ) => this.changeAllTipsStyle( tipStyle, ownLabel ),
            } );
        }

        return this.stepCallbacks.get( uid );
    }

    getRowIndex( uid ) {
        return this.instructionsRef.current.findIndex( ( row ) => uid === row.uid );
    }

    /**
     * Enter on the empty last line of a step: on to the next step, a new one unless the
     * next one is still empty.
     *
     * @param {number} uid Step uid.
     */
    startNextStep( uid ) {
        const rows = this.instructionsRef.current;
        const index = this.getRowIndex( uid );

        if ( -1 === index ) {
            return;
        }

        // A step that only says "For the sauce:" becomes a group, as in Ingredients.
        const editor = this.stepEditors.get( uid );
        if ( editor && editor.getHtml() !== this.state.keptAsStep[ uid ] && this.makeGroup( uid ) ) {
            return;
        }

        const next = rows[ index + 1 ];
        const nextEditor = next && 'instruction' === next.type ? this.stepEditors.get( next.uid ) : null;

        if ( nextEditor && nextEditor.isEmpty() && ! hasStepExtras( next ) ) {
            nextEditor.focusAt( 'start' );
            return;
        }

        this.addField( 'instruction', index );
    }

    /**
     * Turn a step that only holds a line like "For the sauce:" into a group, and go on in
     * the step after it: the next one when it's still empty, a new one otherwise.
     *
     * @param {number} uid Step uid.
     * @return {bool} Whether the step became a group.
     */
    makeGroup( uid ) {
        const rows = this.instructionsRef.current;
        const index = this.getRowIndex( uid );
        const row = rows[ index ];
        const editor = this.stepEditors.get( uid );

        if ( ! row || 'instruction' !== row.type || hasStepExtras( row ) ) {
            return false;
        }

        const name = getTypedGroupName( editor ? editor.getHtml() : row.text );
        if ( false === name ) {
            return false;
        }

        const next = rows[ index + 1 ];
        const nextEditor = next && 'instruction' === next.type ? this.stepEditors.get( next.uid ) : null;
        const reuseNext = !! nextEditor && nextEditor.isEmpty() && ! hasStepExtras( next );

        // The step's editor goes; it must not publish into the row that takes its place.
        if ( editor ) {
            editor.discard();
        }
        this.setState( { splitOffer: false } );

        this.props.onRecipeChange( ( recipe ) => {
            const instructions = recipe && recipe.instructions_flat ? recipe.instructions_flat : [];
            const at = instructions.findIndex( ( candidate ) => uid === candidate.uid );

            if ( -1 === at ) {
                return null;
            }

            const allocateUid = createUidAllocator( instructions );
            const group = { ...this.getNewRow( 'group' ), name: groupNameHtml( name ), uid: allocateUid() };
            const newFields = [ ...instructions ];

            if ( reuseNext ) {
                newFields.splice( at, 1, group );
            } else {
                const step = { ...this.getNewRow( 'instruction' ), uid: allocateUid() };
                newFields.splice( at, 1, group, step );

                this.lastAddedIndex = at + 1;
                this.lastAddedUid = step.uid;
                this.lastAddedFocus = 'start';
            }

            return {
                instructions_flat: newFields,
            };
        }, {
            historyMode: 'immediate',
            historyBoundary: true,
            historyKey: `instructions:${ uid }:group`,
        } );

        if ( reuseNext ) {
            nextEditor.focusAt( 'start' );
        }

        return true;
    }

    /**
     * "Add step" under the steps: a new step at the end, unless the last one is still
     * empty, like Enter at the end of a step.
     */
    addStepAtEnd() {
        const rows = this.instructionsRef.current;
        const last = rows[ rows.length - 1 ];
        const lastEditor = last && 'instruction' === last.type ? this.stepEditors.get( last.uid ) : null;

        if ( lastEditor && lastEditor.isEmpty() && ! hasStepExtras( last ) ) {
            lastEditor.focusAt( 'start' );
            return;
        }

        this.addField( 'instruction' );
    }

    /**
     * Backspace in an empty step: remove it and continue at the end of the step before.
     *
     * @param {number} uid Step uid.
     * @return {bool} False when the key keeps its usual meaning.
     */
    removeEmptyStep( uid ) {
        const rows = this.instructionsRef.current;
        const index = this.getRowIndex( uid );
        const previous = 0 < index ? rows[ index - 1 ] : null;
        const previousEditor = isTextRow( previous ) ? this.stepEditors.get( previous.uid ) : null;
        const editor = this.stepEditors.get( uid );

        if ( ! previousEditor || ! editor || hasStepExtras( rows[ index ] ) ) {
            return false;
        }

        // The removed editor must not publish into the row that takes its index.
        editor.discard();
        this.deleteRow( uid );
        previousEditor.focusAt( 'end' );

        return true;
    }

    /**
     * Arrow up on the first line or down on the last line: the step before or after, past
     * group headers.
     *
     * @param {number} uid       Step uid.
     * @param {number} direction -1 or 1.
     * @return {bool} False at the first or last step.
     */
    focusNeighbour( uid, direction ) {
        const rows = this.instructionsRef.current;

        for ( let i = this.getRowIndex( uid ) + direction; 0 <= i && i < rows.length; i += direction ) {
            const editor = isTextRow( rows[ i ] ) ? this.stepEditors.get( rows[ i ].uid ) : null;

            if ( editor ) {
                editor.focusAt( 0 > direction ? 'end' : 'start' );
                return true;
            }
        }

        return false;
    }

    /**
     * "Split into steps" after pasting paragraphs: every paragraph of the step becomes a step
     * of its own, in one history step. A pasted numbered list loses its "1.", "Step 2:" labels.
     *
     * @param {number} uid Step uid.
     */
    splitStep( uid ) {
        const editor = this.stepEditors.get( uid );
        if ( editor ) {
            editor.flush();
        }

        this.setState( { splitOffer: false } );

        this.props.onRecipeChange( ( recipe ) => {
            const instructions = recipe && recipe.instructions_flat ? recipe.instructions_flat : [];
            const index = instructions.findIndex( ( row ) => uid === row.uid );
            const parts = -1 === index ? [] : splitIntoSteps( instructions[ index ].text );

            if ( 2 > parts.length || ! parts.some( ( part ) => 'step' === part.type ) ) {
                return null;
            }

            // The pasted step keeps its row, with its photo and other settings, as the first
            // step; groups and the other steps get new rows around it.
            const allocateUid = createUidAllocator( instructions );
            let ownRowUsed = false;
            const newRows = parts.map( ( part ) => {
                if ( 'group' === part.type ) {
                    return { ...this.getNewRow( 'group' ), name: groupNameHtml( part.name ), uid: allocateUid() };
                }

                if ( ! ownRowUsed ) {
                    ownRowUsed = true;
                    // The step's editor shows its new text after remounting.
                    return { ...instructions[ index ], text: part.text, externalUpdate: Date.now() };
                }

                return { ...this.getNewRow( 'instruction' ), text: part.text, uid: allocateUid() };
            } );

            const newFields = [ ...instructions ];
            newFields.splice( index, 1, ...newRows );

            this.lastAddedIndex = index + newRows.length - 1;
            this.lastAddedUid = newRows[ newRows.length - 1 ].uid;
            this.lastAddedFocus = 'end';

            return {
                instructions_flat: newFields,
            };
        }, {
            historyMode: 'immediate',
            historyBoundary: true,
            historyKey: `instructions:${ uid }:split`,
        } );
    }

    /**
     * "Use for all tips in this recipe" in a tip's style dialog: every tip between the steps
     * gets the same style, icon, accent and text color, in one history step. Their text and
     * label stay: a label is what one tip says, not how it looks. The tip the dialog was for
     * gets its own label from it in the same step.
     *
     * @param {Object} tipStyle tip_icon, tip_style, tip_accent and tip_text_color.
     * @param {Object} ownLabel { uid, tip_label } of the tip the dialog was for, or null.
     */
    changeAllTipsStyle( tipStyle, ownLabel = null ) {
        this.props.onRecipeChange( ( recipe ) => {
            const instructions = recipe && recipe.instructions_flat ? recipe.instructions_flat : [];

            if ( ! instructions.some( ( row ) => 'tip' === row.type ) ) {
                return null;
            }

            return {
                instructions_flat: instructions.map( ( row ) => ( 'tip' === row.type ? {
                    ...row,
                    tip_icon: tipStyle.tip_icon || '',
                    tip_style: tipStyle.tip_style || '',
                    tip_accent: tipStyle.tip_accent || '',
                    tip_text_color: tipStyle.tip_text_color || '',
                    ...( ownLabel && ownLabel.uid === row.uid ? { tip_label: ownLabel.tip_label || '' } : {} ),
                } : row ) ),
            };
        }, {
            historyMode: 'immediate',
            historyBoundary: true,
            historyKey: 'instructions:tips:style',
        } );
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
            const instructions = recipe && recipe.instructions_flat ? recipe.instructions_flat : [];
            const index = instructions.findIndex( ( row ) => uid === row.uid );
            const newFields = -1 === index ? instructions : transform( instructions, index );

            return newFields === instructions ? null : { instructions_flat: newFields };
        }, {
            historyMode: 'immediate',
            historyBoundary: true,
            historyKey: `instructions:${ uid }:${ key }`,
        } );
    }

    /**
     * "Convert to group" and "Convert to step" in the row menu, as in Ingredients. A group
     * keeps all of the step's text on one line; a step's photo, video and what it uses go,
     * and Undo brings them back. The converted row has the focus after.
     *
     * @param {number} uid Row uid.
     */
    convertRow( uid ) {
        const editor = this.stepEditors.get( uid );

        // The step's latest text counts, and its editor must not publish into the new row.
        if ( editor ) {
            editor.flush();
            editor.discard();
        }
        this.setState( ( state ) => state.splitOffer && uid === state.splitOffer.uid ? { splitOffer: false } : null );

        this.props.onRecipeChange( ( recipe ) => {
            const instructions = recipe && recipe.instructions_flat ? recipe.instructions_flat : [];
            const index = instructions.findIndex( ( row ) => uid === row.uid );
            const row = instructions[ index ];

            if ( ! row || ! [ 'group', 'instruction' ].includes( row.type ) ) {
                return null;
            }

            // A new uid, so the row remounts as what it became.
            const newUid = createUidAllocator( instructions )();
            const newRow = 'group' === row.type
                ? { ...this.getNewRow( 'instruction' ), text: row.name ? `<p>${ row.name }</p>` : '', uid: newUid }
                : { ...this.getNewRow( 'group' ), name: stepToGroupName( row.name, row.text ), uid: newUid };

            const newFields = [ ...instructions ];
            newFields[ index ] = newRow;

            this.lastAddedIndex = index;
            this.lastAddedUid = newUid;
            this.lastAddedFocus = 'end';
            this.lastAddedConverted = true;

            return {
                instructions_flat: newFields,
            };
        }, {
            historyMode: 'immediate',
            historyBoundary: true,
            historyKey: `instructions:${ uid }:convert`,
        } );
    }

    deleteRow( uid ) {
        this.props.onRecipeChange( ( recipe ) => {
            const instructions = recipe && recipe.instructions_flat ? recipe.instructions_flat : [];
            const result = removeRow( instructions, uid );

            return result ? { instructions_flat: result.rows } : null;
        }, {
            historyMode: 'immediate',
            historyBoundary: true,
            historyKey: `instructions:${ uid }:delete`,
        } );
    }

    onDragEnd(result) {
        if ( result.destination ) {
            const sourceIndex = result.source.index;
            const destinationIndex = result.destination.index;
            this.props.onRecipeChange( ( recipe ) => {
                const instructions = recipe && recipe.instructions_flat ? recipe.instructions_flat : [];
                const newFields = moveRow( instructions, sourceIndex, destinationIndex );

                return newFields === instructions ? null : { instructions_flat: newFields };
            }, {
                historyMode: 'immediate',
                historyBoundary: true,
                historyKey: 'instructions:reorder',
            } );
        }
    }

    getNewRow( type ) {
        let newField;

        if ( 'group' === type ) {
            newField = {
                type: 'group',
                name: '',
            };
        } else if ( 'tip' === type ) {
            newField = {
                type: 'tip',
                name: '',
                text: '',
                tip_icon: '',
                tip_style: '',
                tip_accent: '',
                tip_text_color: '',
                tip_label: '',
            };
        } else {
            newField = {
                type: 'instruction',
                name: '',
                text: '',
                image: 0,
                image_url: '',
                ingredients: [],
                equipment: [],
            };
        }

        return hooks.applyFilters( 'modalRecipeInstructionDefaults', newField, type );
    }

    addField(type, afterIndex = false) {
        const newField = this.getNewRow( type );

        this.props.onRecipeChange( ( recipe ) => {
            const instructions = recipe && recipe.instructions_flat ? recipe.instructions_flat : [];
            const { rows, row, index } = insertRow( instructions, newField, afterIndex );

            this.lastAddedIndex = index;
            this.lastAddedUid = row.uid;
            this.lastAddedFocus = 'start';

            return {
                instructions_flat: rows,
            };
        }, {
            historyMode: 'immediate',
            historyBoundary: true,
            historyKey: `instructions:add:${ type }`,
        } );
    }

    getDerivedIngredients() {
        if ( this.memoIngredients !== this.props.ingredients ) {
            const allIngredients = this.props.ingredients.filter( ( ingredient ) => 'ingredient' === ingredient.type && '' !== ingredient.name );
            const ingredientLabels = getIngredientLabels( allIngredients );
            this.memoIngredients = this.props.ingredients;
            this.memoIngredientsResult = {
                allIngredients,
                ingredientLabels,
                ingredientLabelsKey: JSON.stringify( ingredientLabels ),
            };
        }

        return this.memoIngredientsResult;
    }

    getDerivedEquipment() {
        if ( this.memoEquipment !== this.props.equipment ) {
            const allEquipment = this.props.equipment.filter( ( equipment ) => equipment.name );
            const equipmentLabels = getEquipmentLabels( allEquipment );
            this.memoEquipment = this.props.equipment;
            this.memoEquipmentResult = {
                allEquipment,
                equipmentLabels,
                equipmentLabelsKey: JSON.stringify( equipmentLabels ),
            };
        }

        return this.memoEquipmentResult;
    }

    getDerivedInstructions() {
        if ( this.memoInstructions !== this.props.instructions ) {
            const groupList = getGroups( this.props.instructions );
            const groups = groupList.map( ( group ) => ( { uid: group.uid, name: group.name } ) );

            let stepCount = 0;
            const stepNumbers = this.props.instructions.map( ( row ) => {
                if ( 'group' === row.type ) {
                    stepCount = 0;
                    return 0;
                }
                return 'tip' === row.type ? 0 : ++stepCount;
            } );

            const usedIngredients = [];
            for ( let instruction of this.props.instructions ) {
                if ( instruction.hasOwnProperty( 'ingredients' ) && Array.isArray( instruction.ingredients ) ) {
                    for ( let ing of instruction.ingredients ) {
                        usedIngredients.push( String( ing ) );
                    }
                }
            }

            this.memoInstructions = this.props.instructions;
            this.memoInstructionsResult = {
                groupList,
                groups,
                stepNumbers,
                usedIngredients,
            };
        }

        return this.memoInstructionsResult;
    }

    /**
     * Add pasted instructions at the end of the list, as rows like the editor adds itself
     * (getNewRow()). Empty steps at the end, like a new recipe's first step, are used for them
     * instead of staying above them. Or replace the list: every current row goes, as deleting
     * it does, and the new rows get uids none of them had. One undo step.
     *
     * @param {Array}  instructions_flat Rows from the paste dialog.
     * @param {Object} options
     * @param {bool}   options.replace   Replace the current rows.
     */
    addPasted( instructions_flat, { replace = false } = {} ) {
        const newRows = instructions_flat.map( ( row ) => {
            const { uid, ...fields } = row;
            return { ...this.getNewRow( 'group' === row.type ? 'group' : 'instruction' ), ...fields };
        } );

        this.props.onRecipeChange( ( recipe ) => {
            const currentInstructions = recipe && recipe.instructions_flat ? recipe.instructions_flat : [];

            if ( replace ) {
                const allocateUid = createUidAllocator( currentInstructions );
                return {
                    instructions_flat: newRows.map( ( row ) => ( { ...row, uid: allocateUid() } ) ),
                };
            }

            return {
                instructions_flat: appendRows( currentInstructions, newRows, Date.now(), isBlankStep ).rows,
            };
        }, {
            historyMode: 'immediate',
            historyBoundary: true,
            historyKey: replace ? 'instructions:bulk_replace' : 'instructions:bulk_add',
        } );
    }

    /**
     * The dialog to paste instructions, over the whole editor.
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
                field="instructions"
                recipeType={ this.props.type }
                current={ this.props.instructions.filter( ( row ) => 'group' !== row.type && ! isBlankStep( row ) && ! isBlankTip( row ) ).length }
                onAdd={ ( instructions_flat, options ) => this.addPasted( instructions_flat, options ) }
                onClose={ () => this.setState( { pasting: false } ) }
            />,
            editor
        );
    }

    render() {
        // Update ref on every render too, to be safe.
        this.instructionsRef.current = this.props.instructions;

        // The shell only offers views that are available; anything else is the plain view.
        let editMode = VIEW_TO_EDIT_MODE.hasOwnProperty( this.props.view ) ? VIEW_TO_EDIT_MODE[ this.props.view ] : 'media';
        if ( 'media' === editMode && false === this.props.stepMedia ) {
            editMode = 'text';
        }

        const { groupList, groups, stepNumbers, usedIngredients } = this.getDerivedInstructions();
        const getGroupUid = ( index ) => {
            const group = groupList.find( ( candidate ) => candidate.index < index && index < candidate.end );
            return group ? group.uid : null;
        };

        const { allIngredients, ingredientLabels, ingredientLabelsKey } = this.getDerivedIngredients();
        const { allEquipment, equipmentLabels, equipmentLabelsKey } = this.getDerivedEquipment();

        // A step's name only matters where the site uses it for the metadata.
        const canName = false !== this.props.stepNames && 'ignore' !== wprm_admin.settings.metadata_instruction_name && 'other' !== this.props.type;

        // Ingredients a step's text mentions are suggested once the recipe links one to a step
        // (item 33): until then nothing says the user wants them linked.
        const suggestFrom = 0 < usedIngredients.length ? allIngredients.map( ( ingredient ) => ( { uid: ingredient.uid, name: ingredient.name } ) ) : null;
        const suggestKey = suggestFrom ? JSON.stringify( suggestFrom ) : '';

        // Now get unused ingredients (for display purposes only).
        let unusedIngredients = [];

        if ( 0 < usedIngredients.length ) {
            const usedSet = new Set( usedIngredients );

            for ( let ingredient of this.props.ingredients ) {
                if ( 'ingredient' === ingredient.type ) {
                    const uidStr = String( ingredient.uid );
                    const hasSplits = ingredient.splits && Array.isArray( ingredient.splits ) && ingredient.splits.length >= 2;

                    // Check if ingredient is used
                    const isIngredientUsed = usedSet.has( uidStr );

                    // Check which splits are used
                    const usedSplitIds = [];
                    if ( hasSplits ) {
                        usedIngredients.forEach( ( used ) => {
                            const usedStr = String( used );
                            if ( usedStr.includes( ':' ) ) {
                                const parts = usedStr.split( ':' );
                                if ( parts[0] === uidStr ) {
                                    usedSplitIds.push( parseInt( parts[1] ) );
                                }
                            }
                        } );
                    }

                    // Count valid splits
                    const validSplits = hasSplits ? ingredient.splits.filter( ( split ) => split.percentage !== undefined && split.percentage !== null ) : [];
                    const allSplitsUsed = hasSplits && validSplits.length > 0 && validSplits.every( ( split ) => usedSplitIds.includes( split.id ) );

                    // Add full ingredient if not used AND not all splits are used
                    if ( ! isIngredientUsed && ! allSplitsUsed ) {
                        const ingredientString = Helpers.getIngredientString( ingredient );

                        if ( ingredientString ) {
                            unusedIngredients.push( ingredientString );
                        }
                    }

                    // Add unused splits
                    if ( hasSplits ) {
                        for ( let split of ingredient.splits ) {
                            if ( split.percentage !== undefined && split.percentage !== null && ! usedSplitIds.includes( split.id ) ) {
                                const label = ingredientLabels[ `${ ingredient.uid }:${ split.id }` ];
                                if ( label ) {
                                    unusedIngredients.push( `└ ${ label }` );
                                }
                            }
                        }
                    }
                }
            }
        }

        return (
            <Fragment>
                <div
                    className={ `wprm-admin-modal-field-instruction-container wprm-admin-modal-field-instruction-container-${editMode}` }
                    ref={ this.container }
                >
                    <div className="wprm-admin-modal-field-instructions">
                        <DragDropContext
                            onDragEnd={ this.onDragEnd }
                        >
                            <Droppable
                                droppableId="wprm-instructions"
                            >
                                {(provided, snapshot) => (
                                    <div
                                        className={`${ snapshot.isDraggingOver ? ' wprm-admin-modal-field-instruction-container-draggingover' : ''}`}
                                        ref={provided.innerRef}
                                        {...provided.droppableProps}
                                    >
                                        {
                                            this.props.instructions.map((field, index) => (
                                                <FieldInstruction
                                                    { ...field }
                                                    index={ index }
                                                    stepNumber={ stepNumbers[ index ] }
                                                    key={ `instruction-${field.uid}` }
                                                    instructionsRef={ this.instructionsRef }
                                                    { ...this.getStepCallbacks( field.uid ) }
                                                    splitOffer={ this.state.splitOffer && field.uid === this.state.splitOffer.uid ? this.state.splitOffer.steps : 0 }
                                                    splitGroups={ this.state.splitOffer && field.uid === this.state.splitOffer.uid ? this.state.splitOffer.groups : 0 }
                                                    keptAsStep={ this.state.keptAsStep[ field.uid ] }
                                                    isLast={ index === this.props.instructions.length - 1 }
                                                    groups={ groups }
                                                    groupUid={ getGroupUid( index ) }
                                                    editMode={ editMode }
                                                    showIngredients={ false !== this.props.stepIngredients || 0 < ( field.ingredients || [] ).length }
                                                    showEquipment={ false !== this.props.stepEquipment || 0 < ( field.equipment || [] ).length }
                                                    canName={ canName }
                                                    ingredientLabels={ ingredientLabels }
                                                    ingredientLabelsKey={ ingredientLabelsKey }
                                                    equipmentLabels={ equipmentLabels }
                                                    equipmentLabelsKey={ equipmentLabelsKey }
                                                    openSecondaryModal={ this.props.openSecondaryModal }
                                                    recipeType={ this.props.type }
                                                    allowVideo={ this.props.allowVideo }
                                                    instructions={ this.props.instructions }
                                                    allIngredients={ allIngredients }
                                                    allEquipment={ allEquipment }
                                                    usedIngredients={ usedIngredients }
                                                    suggestFrom={ suggestFrom }
                                                    suggestKey={ suggestKey }
                                                />
                                            ))
                                        }
                                        {provided.placeholder}
                                    </div>
                                )}
                            </Droppable>
                        </DragDropContext>
                    </div>
                    {
                        // Once steps have ingredients, what no step uses yet is listed.
                        0 < usedIngredients.length && 0 < unusedIngredients.length
                        &&
                        <div className="wprm-admin-modal-field-instruction-unused-ingredients">
                            <span className="wprm-admin-modal-field-instruction-unused-ingredients-info">{ __wprm( 'Not in a step yet:' ) }</span>
                            {
                                unusedIngredients.map( ( ingredient, index ) => (
                                    <span className="wprm-admin-modal-field-instruction-unused-ingredients-ingredient" key={ index }>{ he.decode( ingredient ) }</span>
                                ) )
                            }
                        </div>
                    }
                    { /* Enter twice at the end of a step starts the next one, as the empty step's placeholder says. Adding a
                         step comes first and stands out a little; the others are quiet links after it. */ }
                    <div
                        className="wprm-admin-modal-field-instruction-actions wprm-recipe-editor-list-links"
                    >
                        <button
                            type="button"
                            className="button-link wprm-recipe-editor-list-links-primary wprm-admin-modal-field-instruction-actions-add-step"
                            onClick={(e) => {
                                e.preventDefault();
                                this.addStepAtEnd();
                            } }
                        >{ __wprm( 'Add step' ) }</button>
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
                                this.addField( 'tip' );
                            } }
                        >{ __wprm( 'Add tip' ) }</button>
                        <button
                            type="button"
                            className="button-link"
                            onClick={(e) => {
                                e.preventDefault();
                                focusTrigger( e );
                                this.setState( { pasting: true } );
                            } }
                        >{ __wprm( 'Paste instructions' ) }</button>
                    </div>
                </div>
                { this.renderPaste() }
            </Fragment>
        );
    }
}
