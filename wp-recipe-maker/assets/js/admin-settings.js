import { createRoot } from 'react-dom/client';
import React from 'react';

import '../css/admin/settings.scss';

import App from './admin-settings/page/App';
import KitchenPage from './admin-settings/KitchenPage';
import EmailCollectionEditor from './admin-settings/EmailCollectionEditor';

const container = document.getElementById( 'wprm-settings' );
if ( container ) {
	const root = createRoot( container );
	root.render( <App /> );
}

const kitchenContainer = document.getElementById( 'wprm-kitchen' );
if ( kitchenContainer ) {
	const root = createRoot( kitchenContainer );
	root.render( <KitchenPage /> );
}

const emailEditorContainer = document.getElementById( 'wprm-email-collection-editor' );
if (emailEditorContainer) {
	const root = createRoot(emailEditorContainer);
	root.render(<EmailCollectionEditor/>);
}
