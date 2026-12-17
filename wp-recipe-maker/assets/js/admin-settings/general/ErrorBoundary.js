import React from 'react';

import { __wprm } from 'Shared/Translations';
import SharedErrorBoundary from 'Shared/ErrorBoundary';

/**
 * Around each setting: one that crashes shows the shared crash notice in its place, and the
 * other settings keep working.
 *
 * @param {Object}  props
 * @param {string}  props.settingId       The setting, for the report.
 * @param {boolean} props.settingsChanged Whether there are unsaved changes, which reloading loses.
 */
const ErrorBoundary = ( props ) => (
    <SharedErrorBoundary
        module={ props.settingId ? `Setting ${ props.settingId }` : 'Setting' }
        title={ __wprm( 'This setting stopped working' ) }
        message={ props.settingsChanged
            ? __wprm( 'The other settings still work. Save your changes first, then reload the page to use this one again.' )
            : __wprm( 'The other settings still work. Reloading the page usually helps.' ) }
    >
        { props.children }
    </SharedErrorBoundary>
);
export default ErrorBoundary;
