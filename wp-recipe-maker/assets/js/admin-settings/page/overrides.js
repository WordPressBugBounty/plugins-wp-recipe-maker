import React from 'react';

import { __wprm } from 'Shared/Translations';

import { usePage } from './context';
import { addRowExtra } from './extras';

/**
 * Settings that another setting partly overrides while it has a value, beyond what the
 * structure's dependencies say (those fold a row away; these stay changeable and still do
 * something). A quiet note under the control says so and links to the other setting.
 */
const OVERRIDES = [
    // Combined stars are one dark image in posted comments; only the rating form still uses these.
    { id: 'template_color_comment_rating', by: 'performance_use_combined_stars', value: true },
    { id: 'comment_rating_star_padding', by: 'performance_use_combined_stars', value: true },
];

const OverriddenNote = ( { by } ) => {
    const { details, openSetting, built } = usePage();
    const name = details[ by ] ? details[ by ].name || by : by;
    return (
        <p className="wprm-sp-row-overridden">
            { __wprm( 'Only used in the comment form while “%name%” is on.' ).replace( '%name%', name ) }
            {
                built.settingIndex[ by ]
                && <> <button type="button" className="button-link" onClick={ () => openSetting( by ) }>{ __wprm( 'Go there' ) }</button></>
            }
        </p>
    );
};

OVERRIDES.forEach( ( override ) => {
    addRowExtra( { id: override.id }, ( { values } ) => ( values && override.value === values[ override.by ] ? <OverriddenNote by={ override.by } /> : null ) );
} );
