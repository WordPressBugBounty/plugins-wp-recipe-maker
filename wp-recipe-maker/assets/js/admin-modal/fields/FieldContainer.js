
import React, { Fragment, useId } from 'react';

import HelpIcon from 'Shared/HelpIcon';

import FieldLabelContext from './FieldLabelContext';

/**
 * A field with its label. Inputs inside take the label as their accessible name through
 * FieldLabelContext, unless they have a name of their own.
 *
 * `actions` are links that belong to this one field, like "Edit as HTML". They sit at the
 * end of the label's row and are not part of the field's name.
 */
const FieldContainer = (props) => {
    const labelId = `wprm-admin-modal-field-label${ useId().replace( /:/g, '-' ) }`;

    let className = 'wprm-admin-modal-field-container';

    if ( props.id ) {
        className += ` wprm-admin-modal-field-container-${props.id}`;
    }

    const label = (
        <Fragment>
            <span id={ labelId } className={ props.help ? 'wprm-admin-modal-field-label-text-with-help' : undefined }>{props.label}</span><HelpIcon help={ props.help } />
        </Fragment>
    );

    return (
        <div className={ className } data-wprm-target={ props.target ? props.target : undefined }>
            {
                props.label
                ?
                <Fragment>
                    {
                        props.actions
                        ?
                        <div className="wprm-admin-modal-field-label wprm-admin-modal-field-label-with-actions">
                            <span className="wprm-admin-modal-field-label-name">{ label }</span>
                            <span className="wprm-admin-modal-field-label-actions">{ props.actions }</span>
                        </div>
                        :
                        <div className="wprm-admin-modal-field-label">{ label }</div>
                    }
                    <div className="wprm-admin-modal-field">
                        <FieldLabelContext.Provider value={ labelId }>{ props.children }</FieldLabelContext.Provider>
                    </div>
                </Fragment>
                :
                props.children
            }
        </div>
    );
}
export default FieldContainer;
