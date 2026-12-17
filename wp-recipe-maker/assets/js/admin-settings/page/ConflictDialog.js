import React, { useState } from 'react';

import { __wprm } from 'Shared/Translations';

import { formatValue } from '../model/values';
import { usePage } from './context';
import { SECRETS } from './data';
import Dialog from './Dialog';
import { formatTime } from './time';

/**
 * Someone else saved a setting you changed (section 3.8): per setting, keep yours or use theirs.
 * Everything else is saved as usual.
 */
const ConflictDialog = () => {
    const { settings, details } = usePage();
    const { state } = settings;
    const conflicts = state.conflicts || [];
    const [ choices, setChoices ] = useState( () => {
        const initial = {};
        conflicts.forEach( ( conflict ) => {
            initial[ conflict.id ] = 'mine';
        } );
        return initial;
    } );

    const title = 1 === conflicts.length ? __wprm( 'This setting was changed by someone else' ) : __wprm( '%count% settings were changed by someone else' ).replace( '%count%', conflicts.length );

    return (
        <Dialog
            id="conflict"
            title={ title }
            onClose={ settings.cancelConflicts }
            className="wprm-sp-dialog-medium"
            footer={ (
                <>
                    <span className="wprm-sp-grow" />
                    <button type="button" className="button button-compact" onClick={ settings.cancelConflicts }>{ __wprm( 'Keep editing' ) }</button>
                    <button type="button" className="button button-primary button-compact" onClick={ () => settings.resolve( choices ) }>{ __wprm( 'Save with these choices' ) }</button>
                </>
            ) }
        >
            <p>
                {
                    1 === conflicts.length
                    ? __wprm( 'Since you opened this page, this setting was saved somewhere else. Choose which value to keep. Your other changes are saved as usual. If it changes again before you save, you are asked again.' )
                    : __wprm( 'Since you opened this page, these settings were saved somewhere else. Choose which value to keep. Your other changes are saved as usual. If one changes again before you save, you are asked again.' )
                }
            </p>
            <ul className="wprm-sp-conflicts">
                {
                    conflicts.map( ( conflict ) => {
                        const row = details[ conflict.id ] || { id: conflict.id, name: conflict.id };
                        const secret = conflict.secret || SECRETS.has( conflict.id );
                        // An import says what it wanted to save; otherwise it is the unsaved change.
                        const mine = Object.prototype.hasOwnProperty.call( conflict, 'mine' ) ? conflict.mine : state.edits[ conflict.id ];
                        const show = ( value ) => formatValue( row, value, { max: 60 } );
                        const who = conflict.user ? ( conflict.time ? __wprm( '%user% saved this %time%.' ).replace( '%user%', conflict.user ).replace( '%time%', formatTime( conflict.time ) ) : __wprm( '%user% saved this.' ).replace( '%user%', conflict.user ) ) : __wprm( 'Saved from another screen or by code.' );
                        const name = `wprm-sp-conflict-${ conflict.id }`;
                        return (
                            <li key={ conflict.id } className="wprm-sp-conflict">
                                <fieldset>
                                    <legend><strong>{ row.name || conflict.id }</strong> <span className="wprm-sp-muted wprm-sp-conflict-who">{ who }</span></legend>
                                    <label className="wprm-sp-choice">
                                        <input type="radio" name={ name } checked={ 'mine' === choices[ conflict.id ] } onChange={ () => setChoices( { ...choices, [ conflict.id ]: 'mine' } ) } />
                                        <span>{ __wprm( 'Keep yours:' ) } <strong>{ secret ? ( mine ? __wprm( 'the key you entered' ) : __wprm( 'no key' ) ) : show( mine ) }</strong></span>
                                    </label>
                                    <label className="wprm-sp-choice">
                                        <input type="radio" name={ name } checked={ 'theirs' === choices[ conflict.id ] } onChange={ () => setChoices( { ...choices, [ conflict.id ]: 'theirs' } ) } />
                                        <span>{ __wprm( 'Use theirs:' ) } <strong>{ secret ? __wprm( 'the key saved there (not shown)' ) : show( conflict.theirs ) }</strong></span>
                                    </label>
                                </fieldset>
                            </li>
                        );
                    } )
                }
            </ul>
        </Dialog>
    );
};

export default ConflictDialog;
