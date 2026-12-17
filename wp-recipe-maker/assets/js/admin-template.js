import { createRoot } from 'react-dom/client';
import React from 'react';
import Modal from 'react-modal';

import App from './template-editor/app/App';

const appContainer = document.getElementById( 'wprm-template' );

if ( appContainer ) {
	const root = createRoot( appContainer );
	appContainer.classList.add( 'wprm-te-root' );
	Modal.setAppElement( appContainer );
	root.render( <App /> );
}
