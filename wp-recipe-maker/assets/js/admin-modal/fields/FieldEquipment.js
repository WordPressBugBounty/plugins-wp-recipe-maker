import React, { Component } from 'react';
import { Draggable } from 'react-beautiful-dnd';
import { isKeyHotkey } from 'is-hotkey';

const isTabHotkey = isKeyHotkey('tab');

import Icon from 'Shared/Icon';
import { __wprm } from 'Shared/Translations';

import FieldRichText from './FieldRichText';
import RowMenu from '../general/RowMenu';
import RowMarks, { markMenuItems } from '../general/RowMarks';

const handle = (provided) => (
    <div
        className="wprm-admin-modal-field-equipment-handle"
        {...provided.dragHandleProps}
        tabIndex="-1"
    ><Icon type="drag" /></div>
);

export default class FieldEquipment extends Component {
    shouldComponentUpdate(nextProps) {
        return JSON.stringify(this.props) !== JSON.stringify(nextProps);
    }

    render() {
        const amount = this.props.amount ? this.props.amount : '';
        const notes = this.props.notes ? this.props.notes : '';

        return (
            <Draggable
                draggableId={ this.props.draggableId || `equipment-${ this.props.uid }` }
                index={ this.props.index }
            >
                {(provided, snapshot) => {
                    return (
                        <div
                            className="wprm-admin-modal-field-equipment"
                            ref={provided.innerRef}
                            {...provided.draggableProps}
                        >
                            { handle(provided) }
                            <div className="wprm-admin-modal-field-equipment-text-container">
                                <FieldRichText
                                    singleLine
                                    toolbar={ wprm_admin.addons.premium ? 'all' : 'no-link' }
                                    className="wprm-admin-modal-field-equipment-amount"
                                    aria-label={ __wprm( 'Equipment amount' ) }
                                    value={ amount }
                                    placeholder="1"
                                    onChange={ (amount, changeOptions = {}) => this.props.onChangeEquipment( { amount }, changeOptions ) }
                                />
                                <FieldRichText
                                    singleLine
                                    toolbar="equipment"
                                    aria-label={ __wprm( 'Equipment name' ) }
                                    value={ this.props.name }
                                    placeholder={ 'howto' === this.props.recipeType ? __wprm( 'Pair of scissors' ) : __wprm( 'Pressure cooker' ) }
                                    // Another name has other affiliate fields and another product: looked up again (editing/row-lookups.js).
                                    onChange={ (name, changeOptions = {}) => this.props.onChangeEquipment( { name, affiliate: false, product: false }, changeOptions ) }
                                />
                                <FieldRichText
                                    singleLine
                                    toolbar={ wprm_admin.addons.premium ? 'all' : 'no-link' }
                                    value={ notes }
                                    commandField="equipment-notes"
                                    aria-label={ __wprm( 'Equipment notes' ) }
                                    placeholder={ __wprm( 'optional' ) }
                                    onChange={ (notes, changeOptions = {}) => this.props.onChangeEquipment( { notes }, changeOptions ) }
                                    onKeyDown={(event) => {
                                        if ( isTabHotkey(event) ) {
                                            this.props.onTab(event);
                                        }
                                    }}
                                />
                            </div>
                            <div className="wprm-admin-modal-field-equipment-after-container">
                                <div className="wprm-admin-modal-field-equipment-after-container-icons">
                                    <RowMarks marks={ this.props.marks } columns={ this.props.markColumns } />
                                {
                                    this.props.onMove
                                    &&
                                    <RowMenu
                                        label={ __wprm( 'Equipment actions' ) }
                                        items={ [
                                            { id: 'up', label: __wprm( 'Move up' ), disabled: 0 === this.props.index, onSelect: () => this.props.onMove( -1 ) },
                                            { id: 'down', label: __wprm( 'Move down' ), disabled: !! this.props.isLast, onSelect: () => this.props.onMove( 1 ) },
                                            { id: 'above', label: __wprm( 'Insert above' ), keepFocus: false, onSelect: this.props.onInsertAbove },
                                            { id: 'below', label: __wprm( 'Insert below' ), keepFocus: false, onSelect: this.props.onAdd },
                                            ...markMenuItems( this.props.marks ),
                                            { id: 'delete', label: __wprm( 'Delete' ), keepFocus: false, onSelect: this.props.onDelete },
                                        ] }
                                    />
                                }
                                </div>
                            </div>
                        </div>
                    )
                }}
            </Draggable>
        );
    }
}
