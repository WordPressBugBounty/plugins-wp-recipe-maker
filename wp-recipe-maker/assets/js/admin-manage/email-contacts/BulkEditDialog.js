import React, { useEffect, useRef, useState } from 'react';
import Modal from 'react-modal';

import { __wprm } from 'Shared/Translations';
import DialogContents from 'Modal/general/DialogContents';
import ActionChoices from 'Modal/bulk-edit/ActionChoices';
import { bulkEditPanel } from 'Modal/bulk-edit/panel';

const titleId = 'wprm-email-bulk-edit-title';

export default function BulkEditDialog( { operation, busy, error, onClose, onSelect, onPreview, onConfirm } ) {
    const { action, preview } = operation;
    const [ restoreApproved, setRestoreApproved ] = useState( false );
    const count = useRef( null );
    useEffect( () => {
        if ( preview && count.current ) count.current.focus();
    }, [ preview ] );

    const choices = [
        { value: 'suppress', label: __wprm( 'Exclude from exports' ) },
        { value: 'unsuppress', label: __wprm( 'Restore to exports' ) },
        { value: 'delete', label: __wprm( 'Delete local records' ) },
    ];
    const footer = preview ? (
        <button type="button" className="button button-primary"
            disabled={ busy || preview.blocked_expired > 0 || ( 'unsuppress' === action && ! restoreApproved ) }
            onClick={ onConfirm }>{ 'delete' === action ? __wprm( 'Delete permanently' ) : __wprm( 'Confirm' ) }</button>
    ) : (
        <button type="button" className="button button-primary" disabled={ busy || ! action } onClick={ onPreview }>{ __wprm( 'Review changes' ) }</button>
    );

    return (
        <Modal isOpen appElement={ document.getElementById( 'wpwrap' ) || document.getElementById( 'wprm-admin-manage' ) }
            aria={ { labelledby: titleId } } className={ bulkEditPanel } overlayClassName="wprm-admin-modal-overlay"
            shouldCloseOnOverlayClick={ false } shouldCloseOnEsc={ ! busy } onRequestClose={ onClose }>
            <DialogContents titleId={ titleId } title={ preview ? __wprm( 'Confirm record changes' ) : operation.title }
                busy={ busy } onClose={ onClose } footer={ footer }>
                { preview ? <>
                    <p ref={ count } tabIndex={ -1 }>{ __wprm( 'Records affected: %count%' ).replace( '%count%', preview.contacts ) }</p>
                    <p>{ 'delete' === action ? __wprm( 'Permanently delete these local addresses and their consent evidence? Downloaded files and contacts imported into an email provider are not deleted.' ) : 'suppress' === action ? __wprm( 'Exclude these records from future exports. This does not unsubscribe contacts already imported into an email provider.' ) : __wprm( 'Only restore records after verifying a new signup request. This does not change an email provider’s unsubscribe status.' ) }</p>
                    { 'unsuppress' === action && <label><input type="checkbox" disabled={ busy } checked={ restoreApproved } onChange={ ( event ) => setRestoreApproved( event.target.checked ) }/>{ __wprm( 'I have verified these readers want to sign up again.' ) }</label> }
                    { preview.blocked_expired > 0 && <p role="alert">{ __wprm( 'This selection includes records past retention. They cannot be restored. Leave them excluded, or delete them and ask readers to sign up again.' ) }</p> }
                </> : <ActionChoices options={ choices } value={ action } onSelect={ onSelect } disabled={ busy } /> }
                { error && <p role="alert">{ error }</p> }
            </DialogContents>
        </Modal>
    );
}
