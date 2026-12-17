import React from 'react';
import PropTypes from 'prop-types';

import { alertDialog } from '../../../shared/DialogRequest';
import { __wprm } from '../../../shared/Translations';

const InformationButton = (props) => {
    return (
        <button
            className="button button-secondary button-compact"
            onClick={(e) => {
                e.preventDefault();
                if ( props.settingsChanged ) {
                    alertDialog( {
                        title: __wprm( 'Save your changes first' ),
                        message: __wprm( 'This button leaves the settings page. Save or cancel your changes first.' ),
                    } );
                } else {
                    window.location = props.setting.link;
                }
            } }
        >{props.setting.button}</button>
    );
}

InformationButton.propTypes = {
    setting: PropTypes.object.isRequired,
    settingsChanged: PropTypes.bool.isRequired,
}

export default InformationButton;