import { createRoot } from 'react-dom/client';
import React from 'react';
import { HashRouter } from 'react-router-dom';

import App from './admin-manage/App';
import ExportCsvModal from './admin-manage/export-csv/Modal';
import PluralModal from './admin-manage/plural/Modal';
import MergeTermModal from './admin-manage/merge/Modal';
const { hooks } = WPRecipeMakerAdmin['wp-recipe-maker/dist/shared'];

hooks.addFilter( 'modal', 'wp-recipe-maker/manage-export-csv', ( modal ) => {
    modal['manage-export-csv'] = ExportCsvModal;
    return modal;
} );

hooks.addFilter( 'modal', 'wp-recipe-maker/manage-plural', ( modal ) => {
    modal['manage-plural'] = PluralModal;
    return modal;
} );

hooks.addFilter( 'modal', 'wp-recipe-maker/manage-merge-term', ( modal ) => {
    modal['manage-merge-term'] = MergeTermModal;
    return modal;
} );

let appContainer = document.getElementById( 'wprm-admin-manage' );

if (appContainer) {
	const root = createRoot(appContainer);
	root.render(
		<HashRouter
			hashType="noslash"
		>
    	    <App/>
  	    </HashRouter>
	);
}
