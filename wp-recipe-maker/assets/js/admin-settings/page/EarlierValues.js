import React, { useEffect, useState } from 'react';

import { __wprm } from 'Shared/Translations';

import { formatValue, sameValue } from '../model/values';
import { usePage } from './context';
import { DEFAULTS } from './data';
import Dialog from './Dialog';
import { restorable } from './history';
import { formatTime } from './time';

/**
 * Earlier values of one setting, from History, with "Use the value before" as an unsaved change.
 * The default closes the list: where the setting started, whatever History still holds.
 */
const EarlierValues = ( { row, onClose } ) => {
    const { settings, values, included } = usePage();
    const [ entries, setEntries ] = useState( null );

    useEffect( () => {
        settings.refreshHistory().then( ( result ) => setEntries( result || [] ) );
    }, [] );

    const hasDefault = Object.prototype.hasOwnProperty.call( DEFAULTS, row.id );
    const changes = ( entries || [] ).flatMap( ( entry ) => ( entry.changes || [] ).filter( ( change ) => change.id === row.id && false !== change.restorable ).map( ( change ) => ( { entry, change } ) ) );

    return (
        <Dialog id="earlier" title={ __wprm( 'Earlier values of %name%' ).replace( '%name%', row.name || row.id ) } onClose={ onClose } className="wprm-sp-dialog-small">
            { null === entries && <p>{ __wprm( 'Loading…' ) }</p> }
            { null !== entries && ! changes.length && <p>{ __wprm( 'No earlier values in the last 50 saves.' ) }</p> }
            {
                0 < changes.length
                && <ul className="wprm-sp-earlier">
                    {
                        changes.map( ( { entry, change } ) => (
                            <li key={ entry.id }>
                                <div>
                                    <span className="wprm-sp-old">{ formatValue( row, change.before, { max: 50 } ) }</span>
                                    { ' → ' }
                                    <span className="wprm-sp-new">{ formatValue( row, change.after, { max: 50 } ) }</span>
                                </div>
                                <div className="wprm-sp-muted">{ formatTime( entry.time ) }{ entry.user_name ? ` · ${ entry.user_name }` : '' }</div>
                                <button type="button" className="button button-compact" disabled={ ! Object.keys( restorable( entry, values, included, row.id ) ).length } onClick={ () => {
                                    settings.restore( entry, included, row.id );
                                    onClose();
                                } }>{ __wprm( 'Use the value before' ) }</button>
                            </li>
                        ) )
                    }
                </ul>
            }
            {
                hasDefault
                && <div className="wprm-sp-earlier-default">
                    <div>{ __wprm( 'Default: %value%' ).replace( '%value%', formatValue( row, DEFAULTS[ row.id ], { max: 80 } ) ) }</div>
                    <button type="button" className="button button-compact" disabled={ sameValue( values[ row.id ], DEFAULTS[ row.id ] ) } onClick={ () => {
                        settings.edit( { [ row.id ]: DEFAULTS[ row.id ] } );
                        onClose();
                    } }>{ __wprm( 'Use the default' ) }</button>
                </div>
            }
        </Dialog>
    );
};

export default EarlierValues;
