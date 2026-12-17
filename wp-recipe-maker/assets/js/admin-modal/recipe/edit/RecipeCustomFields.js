import React, { useContext, useRef, useState } from 'react';

import '../../../../css/admin/modal/recipe/fields/custom-fields.scss';

import { __wprm } from 'Shared/Translations';
import FieldContainer from '../../fields/FieldContainer';
import FieldImage from '../../fields/FieldImage';
import FieldLabelContext from '../../fields/FieldLabelContext';
import FieldNotes from '../../fields/FieldNotes';
import FieldText from '../../fields/FieldText';
import FieldRichText from '../../fields/FieldRichText';
import FieldTinymce from '../../fields/FieldTinymce';
import { insertTipOptions, usesWordPressEditor } from './RecipeNotes';
import { EditSessionContext } from '../editing/flush';
import { useTipStyleDialog } from '../tip-style';

const settings = 'undefined' !== typeof wprm_admin_modal && wprm_admin_modal.custom_fields ? wprm_admin_modal.custom_fields : {};
// Read on every render: the custom field window (Premium) updates the page's list after a save
// or delete, so a field made in the same tab shows here without a reload.
const getCustomFields = () => {
    const current = 'undefined' !== typeof wprm_admin_modal && wprm_admin_modal && wprm_admin_modal.custom_fields ? wprm_admin_modal.custom_fields : {};
    return current.fields && 'object' === typeof current.fields ? Object.values( current.fields ) : [];
};

// What a field of one line shows while empty.
const PLACEHOLDERS = {
    link: 'https://',
    email: 'name@example.com',
};

/**
 * The link in the header of Custom fields, to where the fields themselves are added and
 * renamed. Only for who can open that page.
 */
export const CustomFieldsHeaderActions = () => {
    if ( ! settings.can_manage || 'undefined' === typeof wprm_admin || ! wprm_admin.manage_url ) {
        return null;
    }

    return (
        <a
            className="wprm-recipe-editor-header-link"
            href={ `${ wprm_admin.manage_url }#/custom-fields` }
            target="_blank"
            rel="noopener noreferrer"
        >{ __wprm( 'Manage fields' ) }</a>
    );
};

// A long text as HTML: the whole field as text, for what the editor has no button for.
const LongTextSource = ( props ) => {
    const labelId = useContext( FieldLabelContext );

    return (
        <textarea
            className="wprm-admin-modal-field-notes-source"
            aria-labelledby={ labelId || undefined }
            spellCheck={ false }
            rows={ Math.min( 24, Math.max( 5, `${ props.value || '' }`.split( '\n' ).length + 2 ) ) }
            value={ props.value || '' }
            onChange={ ( e ) => props.onChange( e.target.value ) }
            onBlur={ ( e ) => props.onBlur( e.target.value ) }
        />
    );
};

/**
 * A long text with headings, lists and images (the "classic" field type). It is written in
 * the editor of the recipe's Notes and follows the "Notes Editor" setting with it, so what
 * is stored stays as it is: HTML the editor doesn't know is kept, and a text that wasn't
 * edited is never rewritten.
 *
 * @param {Object}   props
 * @param {Object}   props.field              The custom field.
 * @param {string}   props.value              Its stored HTML.
 * @param {Function} props.onFieldChange      Called with the field's key, value and history options.
 * @param {Function} props.openSecondaryModal Optional. Passed inside the recipe editor, where "/tip" opens the tip's dialog.
 */
const LongText = ( props ) => {
    const [ html, setHtml ] = useState( false );
    const editSession = useContext( EditSessionContext );

    // A block source still open with changes goes in first, so the HTML shows it.
    const toggleHtml = () => {
        if ( editSession ) {
            editSession.flush( { commitDrafts: true } );
        }
        setHtml( ! html );
    };
    const editor = useRef( null );
    const wordpress = usesWordPressEditor();
    const [ openTipDialog, tipDialog ] = useTipStyleDialog();

    const onChange = ( value ) => props.onFieldChange( props.field.key, value, {
        historyMode: 'debounced',
    } );
    const onBlur = ( value ) => props.onFieldChange( props.field.key, value, {
        historyMode: 'debounced',
        historyBoundary: true,
    } );

    let input;
    if ( wordpress ) {
        input = <FieldTinymce value={ props.value } onChange={ onChange } onBlur={ onBlur } />;
    } else if ( html ) {
        input = <LongTextSource value={ props.value } onChange={ onChange } onBlur={ onBlur } />;
    } else {
        input = (
            <FieldNotes
                value={ props.value }
                onReady={ ( handle ) => { editor.current = handle || null; } }
                onChange={ onChange }
                onBlur={ onBlur }
                onInsertTip={ props.openSecondaryModal ? () => openTipDialog( insertTipOptions( () => editor.current ) ) : undefined }
            />
        );
    }

    return (
        <FieldContainer
            id="custom-classic"
            label={ props.field.name }
            target={ `custom-fields.${ props.field.key }` }
            actions={
                // The WordPress editor has its own Text tab.
                ! wordpress
                &&
                <button type="button" className="button-link" aria-pressed={ html } onClick={ toggleHtml }>
                    { html ? __wprm( 'Back to the editor' ) : __wprm( 'Edit as HTML' ) }
                </button>
            }
        >{ input }{ tipDialog }</FieldContainer>
    );
};

/**
 * The fields a site added itself. A field of one line or an image shares its row with the
 * next ones; longer text takes the full width (custom-fields.scss).
 */
const RecipeCustomFields = (props) => {
    return (
        <div className="wprm-recipe-custom-fields">
            {
                getCustomFields().map((field) => {
                    const value = props.fields && props.fields.hasOwnProperty( field.key ) ? props.fields[ field.key ] : false;

                    switch( field.type ) {
                        case 'text':
                        case 'link':
                        case 'email':
                            const type = 'link' === field.type ? 'url' : field.type;

                            return (
                                <FieldContainer id={ `custom-${ field.type }` } label={ field.name } key={ field.key } target={ `custom-fields.${ field.key }` }>
                                    <FieldText
                                        type={ type }
                                        name={ `recipe-custom-${ field.key }` }
                                        placeholder={ PLACEHOLDERS[ field.type ] }
                                        value={ value ? value : '' }
                                        onChange={ (value) => {
                                            props.onFieldChange( field.key, value, {
                                                historyMode: 'debounced',
                                            } );
                                        }}
                                        onBlur={ (value) => {
                                            props.onFieldChange( field.key, value, {
                                                historyMode: 'debounced',
                                                historyBoundary: true,
                                            } );
                                        }}
                                    />
                                </FieldContainer>
                            );
                        case 'textarea':
                            return (
                                <FieldContainer id="custom-textarea" label={ field.name } key={ field.key } target={ `custom-fields.${ field.key }` }>
                                    <FieldRichText
                                        commandField="custom-field"
                                        value={ value ? value : '' }
                                        onChange={ (value, changeOptions = {}) => {
                                            props.onFieldChange( field.key, value, {
                                                historyMode: 'debounced',
                                                historyBoundary: !! changeOptions.historyBoundary,
                                            } );
                                        }}
                                    />
                                </FieldContainer>
                            );
                        case 'classic':
                            return (
                                <LongText
                                    key={ field.key }
                                    field={ field }
                                    value={ value ? value : '' }
                                    onFieldChange={ props.onFieldChange }
                                    openSecondaryModal={ props.openSecondaryModal }
                                />
                            );
                        case 'image':
                            return (
                                <FieldContainer id="custom-image" label={ field.name } key={ field.key } target={ `custom-fields.${ field.key }` }>
                                    <FieldImage
                                        tile="small"
                                        id={ value ? value.id : 0 }
                                        url={ value ? value.url : '' }
                                        onChange={ ( id, url ) => {
                                            props.onFieldChange( field.key, {
                                                id,
                                                url,
                                            }, {
                                                historyMode: 'immediate',
                                                historyBoundary: true,
                                            } );
                                        }}
                                    />
                                </FieldContainer>
                            );
                    }

                    return null;
                })
            }
        </div>
    );
}
export default RecipeCustomFields;
