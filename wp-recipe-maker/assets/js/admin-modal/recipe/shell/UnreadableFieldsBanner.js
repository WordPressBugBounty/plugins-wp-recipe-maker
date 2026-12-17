import React, { Fragment } from 'react';

import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';

import { getUnreadableFields, UNREADABLE_FIELD_KEYS } from '../editing/unreadable-fields';

const hasOwn = ( object, key ) => Object.prototype.hasOwnProperty.call( object, key );

/**
 * Names of the fields the site can fail to read (WPRM_Recipe::USER_ARRAY_FIELDS).
 *
 * @return {Object} Label by field.
 */
const getLabels = () => ( {
    ingredients: __wprm( 'Ingredients' ),
    instructions: __wprm( 'Instructions' ),
    equipment: __wprm( 'Equipment' ),
    servings_advanced: __wprm( 'Baking pan' ),
    checks_set_aside: __wprm( 'Checks' ),
    nutrition: __wprm( 'Nutrition' ),
    submission_user: __wprm( 'Recipe Submission' ),
} );

/**
 * The note in a section whose stored value the site couldn't read.
 *
 * @param {Object} recipe    Recipe.
 * @param {string} sectionId Section, named like the field.
 * @return {string|false} Text of the note, false when the field could be read.
 */
export const getUnreadableSectionNote = ( recipe, sectionId ) => {
    if ( ! getUnreadableFields( recipe ).includes( sectionId ) ) {
        return false;
    }

    if ( ! hasOwn( UNREADABLE_FIELD_KEYS, sectionId ) ) {
        return __wprm( 'This stored data is not replaced by saving in this editor and will stay untouched.' );
    }

    return __wprm( 'What is stored here could not be read, so this list starts empty. Saving keeps the stored version unless you add something here.' );
};

/**
 * Warns about fields of the recipe that the site couldn't read, which show empty. A save leaves
 * them as stored unless they're changed (editing/unreadable-fields.js).
 *
 * @param {Object} props
 * @param {Object} props.recipe Recipe.
 */
const UnreadableFieldsBanner = ( { recipe } ) => {
    const fields = getUnreadableFields( recipe );

    if ( ! fields.length ) {
        return null;
    }

    const labels = getLabels();
    const labelFor = ( field ) => hasOwn( labels, field ) ? labels[ field ] : field;
    const names = fields.map( labelFor ).join( ', ' );
    const editableFields = fields.filter( ( field ) => hasOwn( UNREADABLE_FIELD_KEYS, field ) );
    const nonEditableFields = fields.filter( ( field ) => ! hasOwn( UNREADABLE_FIELD_KEYS, field ) );
    const nonEditableNames = nonEditableFields.map( labelFor ).join( ', ' );

    return (
        <div className="wprm-recipe-editor-banner wprm-recipe-editor-banner-unreadable" role="alert">
            <p>
                { formatText( __wprm( 'Part of this recipe could not be read, probably because another plugin or an import changed how it is stored: %fields%.' ), { fields: names } ) }
                {
                    editableFields.length > 0
                    &&
                    <Fragment>
                        { ' ' }
                        { __wprm( 'These parts show empty. Saving keeps them as stored unless you change them. Changing them replaces the stored version, and the site keeps a backup of it.' ) }
                    </Fragment>
                }
                {
                    editableFields.length === 0 && nonEditableFields.length > 0
                    &&
                    <Fragment>
                        { ' ' }
                        { __wprm( 'This stored data is not replaced by saving in this editor and will stay untouched.' ) }
                    </Fragment>
                }
                {
                    editableFields.length > 0 && nonEditableFields.length > 0
                    &&
                    <Fragment>
                        { ' ' }
                        { formatText( __wprm( '%fields% cannot be replaced from this editor and will stay untouched when you save.' ), { fields: nonEditableNames } ) }
                    </Fragment>
                }
            </p>
        </div>
    );
};
export default UnreadableFieldsBanner;
