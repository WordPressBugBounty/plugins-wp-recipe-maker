import React from 'react';

import { __wprm } from 'Shared/Translations';
import FieldLabelContext from '../../fields/FieldLabelContext';
import FieldText from '../../fields/FieldText';

/**
 * The list's name and note: not shown to visitors, and seen by everyone who can edit the list.
 *
 * @param {Object}   props
 * @param {string}   props.idPrefix     Prefix for the ids.
 * @param {string}   props.name
 * @param {string}   props.note
 * @param {Function} props.onListChange Called with the changed fields.
 */
const ListGeneral = (props) => {
    const nameId = `${ props.idPrefix }-name-label`;
    const noteId = `${ props.idPrefix }-note-label`;

    return (
        <div className="wprm-admin-modal-list-general">
            <div className="wprm-admin-modal-list-field wprm-admin-modal-list-field-name">
                <div className="wprm-admin-modal-list-label" id={ nameId }>{ __wprm( 'Name' ) }</div>
                <FieldLabelContext.Provider value={ nameId }>
                    <FieldText
                        name="list-name"
                        placeholder={ __wprm( 'Name of the list' ) }
                        value={ props.name }
                        onChange={ (name) => {
                            props.onListChange( { name } );
                        }}
                    />
                </FieldLabelContext.Provider>
            </div>
            <div className="wprm-admin-modal-list-field wprm-admin-modal-list-field-note">
                <div className="wprm-admin-modal-list-label" id={ noteId }>{ __wprm( 'Note' ) }</div>
                <FieldLabelContext.Provider value={ noteId }>
                    <FieldText
                        name="list-note"
                        value={ props.note }
                        onChange={ (note) => {
                            props.onListChange( { note } );
                        }}
                        placeholder={ __wprm( 'Optional note about this list' ) }
                    />
                </FieldLabelContext.Provider>
            </div>
            <p className="wprm-admin-modal-list-help">{ __wprm( 'Not shown to visitors. They help you find the list on the Manage page.' ) }</p>
        </div>
    );
}
export default ListGeneral;
