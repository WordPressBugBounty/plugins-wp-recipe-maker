import React from 'react';

import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';

/**
 * The result of an export: the file to download, and what to do with it. The button that
 * downloads it is in the window's footer (bulk-edit/index.js).
 *
 * @param {Object}  props
 * @param {string}  props.headingId  ID for the heading, which describes the footer's button.
 * @param {Object}  props.download   { url, filename, type }, with type 'recipes' or 'terms'.
 * @param {boolean} props.downloaded The download was started.
 * @param {number}  props.count      How many recipes or terms were selected.
 */
export default function ExportDownload( { headingId, download, downloaded, count } ) {
    const terms = 'terms' === download.type;

    // Terms go by many names: ingredients, equipment, courses.
    let ready = __wprm( 'Your export is ready to download' );
    if ( ! terms ) {
        ready = 1 === count ? __wprm( '1 recipe is ready to download' ) : formatText( __wprm( '%count% recipes are ready to download' ), { count } );
    }

    return (
        <div className="wprm-admin-modal-bulk-edit-download">
            <h3 id={ headingId } className="wprm-admin-modal-bulk-edit-step-title">{ downloaded ? __wprm( 'Your download has started' ) : ready }</h3>
            <p className="wprm-admin-modal-bulk-edit-step-hint">
                {
                    downloaded
                    ? __wprm( 'Look for this file in the Downloads folder of your computer.' )
                    : __wprm( 'The button below saves this file to the Downloads folder of your computer.' )
                }
            </p>
            <div className="wprm-admin-modal-bulk-edit-download-file">
                <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M11.5 2.5h-6a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-10l-4-4z" /><path d="M11.5 2.5v4h4" /></svg>
                <span className="wprm-admin-modal-bulk-edit-download-name">{ download.filename }</span>
                {
                    downloaded
                    &&
                    <a className="wprm-admin-modal-bulk-edit-download-again" href={ download.url } download={ download.filename }>{ __wprm( 'Download again' ) }</a>
                }
            </div>
            <p className="wprm-admin-modal-bulk-edit-download-next">
                {
                    terms
                    ? __wprm( 'To use it on another site, go to WP Recipe Maker > Import Recipes there and choose "Import Taxonomy Terms".' )
                    : __wprm( 'To use it on another site, go to WP Recipe Maker > Import Recipes there and choose "Import from JSON".' )
                }
            </p>
        </div>
    );
}
