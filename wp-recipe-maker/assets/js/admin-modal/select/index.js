import React, { Component } from 'react';

import { __wprm } from 'Shared/Translations';
import DialogContents from '../general/DialogContents';
import useKeyboardViewport from '../general/useKeyboardViewport';
import useMediaQuery from '../recipe/shell/useMediaQuery';

import Picker from './Picker';
import { listSource, recipeSource } from './sources';

/**
 * With an on-screen keyboard open the window fits what is still in sight (general/frame.scss),
 * as the recipe editor does, so its buttons stay in view. On the same screens as the editor
 * (useEditorViewport.js): phones upright or held sideways, and tablets.
 *
 * @return {null}
 */
const FitKeyboard = () => {
    useKeyboardViewport( useMediaQuery( '(max-width: 1099px)' ) );
    return null;
};

/**
 * The `select` window: pick one recipe or list, `WPRM_Modal.open( 'select', args )`, at any
 * level. In the editor's dialog frame (App.js), with the picker (Picker.js), which places the
 * focus and handles Enter here, as there is no form.
 *
 * Its arguments:
 * - `type`: 'recipe' (default) or 'list'.
 * - `title` and `button`: the window's title and its button.
 * - `fields.recipe.showFirst`: "First recipe on page" (id 0) as a fixed first row, picked from the start.
 * - `excludeIds`: ids that are never listed.
 * - `nextStepCallback( data )`: called on the button, Enter or a double click; the window stays,
 *   so the callback can replace it. Wins over `insertCallback`.
 * - `insertCallback( data )`: called the same way, after which the window closes.
 * `data` is { recipe: { id, text } } or { list: { id, text } }, with the option text callers
 * always got: "123 Name" for one of the latest, "123 - Name" for a search result.
 */
export default class Select extends Component {
    static dialogFrame = true;

    constructor(props) {
        super(props);

        const args = props.args || {};
        const type = 'list' === args.type ? 'list' : 'recipe';
        const excludeIds = Array.isArray( args.excludeIds ) ? args.excludeIds : [];

        this.fixedRows = [];
        if ( 'recipe' === type && args.fields && args.fields.recipe && args.fields.recipe.showFirst ) {
            this.fixedRows.push( {
                id: 0,
                name: __wprm( 'First recipe on page' ),
                text: __wprm( 'First recipe on page' ),
                meta: [],
            } );
        }

        this.source = 'list' === type ? listSource( { excludeIds } ) : recipeSource( { excludeIds } );
        this.confirmed = false;

        this.state = {
            type,
            picked: this.fixedRows.length ? this.fixedRows[0] : null,
        };

        this.confirm = this.confirm.bind(this);
    }

    confirm( row ) {
        const args = this.props.args || {};

        if ( ! row || this.confirmed ) {
            return;
        }

        const data = {};
        data[ this.state.type ] = {
            id: row.id,
            text: row.text,
        };

        if ( 'function' === typeof args.nextStepCallback ) {
            args.nextStepCallback( data );
        } else {
            // Closing can wait on the window; one pick is inserted once.
            this.confirmed = true;
            if ( 'function' === typeof args.insertCallback ) {
                args.insertCallback( data );
            }
            this.props.maybeCloseModal();
        }
    }

    render() {
        const args = this.props.args || {};
        const titleId = this.props.titleId || 'wprm-admin-modal-select-title';

        return (
            <DialogContents
                titleId={ titleId }
                title={ args.title ? args.title : 'WP Recipe Maker' }
                onClose={ () => this.props.maybeCloseModal() }
                footer={ <>
                    <button type="button" className="button button-compact" onClick={ () => this.props.maybeCloseModal() }>{ __wprm( 'Cancel' ) }</button>
                    <button
                        type="button"
                        className="button button-primary button-compact"
                        disabled={ ! this.state.picked }
                        onClick={ () => this.confirm( this.state.picked ) }
                    >{ args.button ? args.button : __wprm( 'Select' ) }</button>
                </> }
            >
                <FitKeyboard />
                <Picker
                    source={ this.source }
                    fixedRows={ this.fixedRows }
                    value={ this.state.picked }
                    onChange={ ( picked ) => this.setState( { picked } ) }
                    onConfirm={ this.confirm }
                    enterConfirms
                    autoFocus
                    // One per window level, so a picker over another one has its own ids.
                    idPrefix={ titleId.replace( /-title$/, '' ) + '-picker' }
                    label={ 'list' === this.state.type ? __wprm( 'Find a list' ) : __wprm( 'Find a recipe' ) }
                    placeholder={ __wprm( 'Search by name or ID' ) }
                />
            </DialogContents>
        );
    }
}
