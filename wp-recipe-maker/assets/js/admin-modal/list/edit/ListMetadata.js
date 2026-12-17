import React from 'react';

import { __wprm } from 'Shared/Translations';
import FieldLabelContext from '../../fields/FieldLabelContext';
import FieldText from '../../fields/FieldText';
import FieldDropdownTemplate from '../../fields/FieldDropdownTemplate';

/**
 * How the list shows: its template, and the ItemList metadata for search engines, whose name and
 * description only show once it is on.
 *
 * @param {Object}   props
 * @param {string}   props.idPrefix     Prefix for the ids.
 * @param {string}   props.template
 * @param {boolean}  props.metadata_output
 * @param {string}   props.metadata_name
 * @param {string}   props.metadata_description
 * @param {Function} props.onListChange Called with the changed fields.
 */
const ListMetadata = (props) => {
    const templateId = `${ props.idPrefix }-template-label`;
    const metadataNameId = `${ props.idPrefix }-metadata-name-label`;
    const metadataDescriptionId = `${ props.idPrefix }-metadata-description-label`;
    const metadataHintId = `${ props.idPrefix }-metadata-hint`;

    return (
        <div className="wprm-admin-modal-list-display">
            <div className="wprm-admin-modal-list-field wprm-admin-modal-list-field-template">
                <div className="wprm-admin-modal-list-label" id={ templateId }>{ __wprm( 'List template' ) }</div>
                <FieldDropdownTemplate
                    priority="roundup"
                    custom={ { 'aria-labelledby': templateId } }
                    options={
                        [{
                            label: __wprm( 'General' ),
                            options: [
                                {
                                    value: 'default',
                                    label: __wprm( 'Use default from settings' ),
                                }
                            ],
                        }]
                    }
                    value={ props.template }
                    onChange={ (template) => {
                        props.onListChange( { template } );
                    }}
                    width={ 300 }
                />
            </div>
            <label className="wprm-admin-modal-list-checkbox">
                <input
                    type="checkbox"
                    checked={ !! props.metadata_output }
                    aria-describedby={ metadataHintId }
                    onChange={ ( event ) => props.onListChange( { metadata_output: event.target.checked } ) }
                />
                <span className="wprm-admin-modal-list-checkbox-text">
                    <span>{ __wprm( 'Output ItemList metadata' ) }</span>
                    <span className="wprm-admin-modal-list-help" id={ metadataHintId }>{ __wprm( 'Helps search engines understand the list, for example to show it as a carousel.' ) }</span>
                </span>
            </label>
            {
                props.metadata_output
                &&
                <div className="wprm-admin-modal-list-metadata">
                    <div className="wprm-admin-modal-list-field">
                        <div className="wprm-admin-modal-list-label" id={ metadataNameId }>{ __wprm( 'Name for search engines' ) }</div>
                        <FieldLabelContext.Provider value={ metadataNameId }>
                            <FieldText
                                placeholder={ __wprm( '10 Birthday Party Recipes' ) }
                                value={ props.metadata_name }
                                onChange={ (metadata_name) => {
                                    props.onListChange( { metadata_name } );
                                }}
                            />
                        </FieldLabelContext.Provider>
                    </div>
                    <div className="wprm-admin-modal-list-field">
                        <div className="wprm-admin-modal-list-label" id={ metadataDescriptionId }>{ __wprm( 'Description for search engines' ) }</div>
                        <FieldLabelContext.Provider value={ metadataDescriptionId }>
                            <FieldText
                                value={ props.metadata_description }
                                onChange={ (metadata_description) => {
                                    props.onListChange( { metadata_description } );
                                }}
                                placeholder={ __wprm( 'These recipes are great for a kids birthday party.' ) }
                            />
                        </FieldLabelContext.Provider>
                    </div>
                </div>
            }
        </div>
    );
}
export default ListMetadata;
