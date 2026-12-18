/**
 * The Template Editor's dialog frame: a title, a body, and actions at the bottom, on react-modal
 * like the recipe editor's dialogs, so focus is kept inside and returns where it was. It is the
 * Template Editor's own frame next to the recipe editor's (admin-modal/general/Dialog.js and
 * frame.js): see "Dialogs" in docs/plans/archive/20.0.0-template-editor.md for why there are two.
 */
import React from 'react';
import Modal from 'react-modal';

import { t } from '../i18n';
import Icon from './Icon';
import { appRoot, dialogHost } from './layers';

/**
 * A dialog.
 *
 * @param {object} props { title, onClose, children, actions, size: small|medium|large|full, className, closeLabel, initialFocus }.
 * @return {JSX.Element} Dialog.
 */
export default function Dialog( { title, onClose, children, actions = null, size = 'medium', className = '', describedBy, role = 'dialog', closable = true } ) {
	const titleId = React.useId();
	return (
		<Modal
			isOpen
			onRequestClose={ closable ? onClose : undefined }
			shouldCloseOnOverlayClick={ false }
			shouldCloseOnEsc={ closable }
			role={ role }
			aria={ { labelledby: titleId, describedby: describedBy, modal: true } }
			overlayClassName="wprm-te-dialog-overlay"
			className={ `wprm-te-dialog wprm-te-dialog-${ size }${ className ? ' ' + className : '' }` }
			// Outside the root that react-modal hides from screen readers while the dialog is open.
			parentSelector={ dialogHost }
			appElement={ appRoot() }
		>
			<div className="wprm-te-dialog-header">
				<h2 id={ titleId }>{ title }</h2>
				{ closable && (
					<button type="button" className="wprm-te-icon-button" onClick={ onClose } aria-label={ t( 'Close' ) }>
						<Icon name="close" size={ 18 } />
					</button>
				) }
			</div>
			<div className="wprm-te-dialog-body">{ children }</div>
			{ actions && <div className="wprm-te-dialog-actions">{ actions }</div> }
		</Modal>
	);
}

/**
 * Put focus on something inside a dialog that has just opened. react-modal puts focus on the
 * dialog frame itself once it is open, later on a busy machine, so this tries a few times, and
 * only while focus is still outside the dialog or on its frame (never away from something the
 * person moved to).
 *
 * @param {Function} find Returns the element to focus, or null.
 * @return {Function} Stop trying.
 */
export function focusWhenOpen( find ) {
	const timers = [ 30, 200, 600, 1500 ].map( ( delay ) => setTimeout( () => {
		const target = find();
		const dialog = target ? target.closest( '.wprm-te-dialog' ) : null;
		const active = document.activeElement;
		if ( ! target || active === target ) {
			return;
		}
		if ( ! dialog || ! dialog.contains( active ) || active === dialog ) {
			target.focus( { preventScroll: true } );
		}
	}, delay ) );
	return () => timers.forEach( ( timer ) => clearTimeout( timer ) );
}
