import React from 'react';

/**
 * Text of one detail value: nothing for an empty one, JSON for a list or object.
 *
 * @param {*} value Value.
 * @return {string} Text.
 */
export const detailText = ( value ) => {
    if ( null === value || undefined === value ) {
        return '';
    }
    if ( 'object' === typeof value ) {
        try {
            return JSON.stringify( value );
        } catch ( error ) {
            return '';
        }
    }
    return `${ value }`;
};

/**
 * The fields of a details object (Analytics, Changelog) as "field: value" lines. Rows without
 * details (null) or with empty values in them show nothing for those (review 7, finding 6).
 *
 * @param {Object} props
 * @param {*}      props.value Details.
 */
const DetailsList = ( { value } ) => (
    <div>
        {
            value && 'object' === typeof value
            ?
            Object.keys( value ).map( ( field, index ) => (
                <div key={ index }><strong>{ field }:</strong> { detailText( value[ field ] ) }</div>
            ) )
            :
            null
        }
    </div>
);

export default DetailsList;
