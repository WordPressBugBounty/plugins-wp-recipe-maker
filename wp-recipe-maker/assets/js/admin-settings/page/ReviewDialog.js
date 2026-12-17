import React from 'react';

import { __wprm } from 'Shared/Translations';

import { describeChange } from '../model/values';
import { usePage } from './context';
import { SECRETS } from './data';
import Dialog from './Dialog';
import Swatch from './Swatch';
import { alsoChanges } from './impact';

/**
 * Review (section 3.8): every unsaved change with where it is, old → new, what else it changes
 * and Undo per line. Keys only say "Replaced".
 */
const ReviewDialog = ( { onClose } ) => {
    const { settings, details, built, values, errors, editedChapters, navigate } = usePage();
    const { state } = settings;
    const ids = Object.keys( state.edits );
    const order = editedChapters;
    ids.sort( ( a, b ) => order.indexOf( details[ a ] ? details[ a ].chapter : 'other' ) - order.indexOf( details[ b ] ? details[ b ].chapter : 'other' ) );
    const invalid = Object.keys( errors ).length;

    if ( ! ids.length && ! state.saving ) {
        // Everything undone: nothing left to review.
        window.setTimeout( onClose, 0 );
    }

    const title = 1 === ids.length ? __wprm( 'Review 1 change' ) : __wprm( 'Review %count% changes' ).replace( '%count%', ids.length );

    return (
        <Dialog
            id="review"
            title={ title }
            aside={ __wprm( 'Nothing is live until you save.' ) }
            onClose={ onClose }
            busy={ state.saving }
            className="wprm-sp-dialog-wide"
            footer={ (
                <>
                    <span className="wprm-sp-muted wprm-sp-grow">
                        { __wprm( 'Saved changes can be undone from History.' ) }
                    </span>
                    <button type="button" className="button button-compact" onClick={ onClose } disabled={ state.saving }>{ __wprm( 'Keep editing' ) }</button>
                    <button type="button" className="button button-primary button-compact" disabled={ state.saving || 0 < invalid || ! ids.length } onClick={ () => settings.save().then( ( ok ) => ok && onClose() ) }>
                        { state.saving ? __wprm( 'Saving…' ) : ( 1 === ids.length ? __wprm( 'Save 1 change' ) : __wprm( 'Save %count% changes' ).replace( '%count%', ids.length ) ) }
                    </button>
                </>
            ) }
        >
            <ul className="wprm-sp-review">
                {
                    ids.map( ( id ) => {
                        const row = details[ id ] || { id, name: id };
                        const chapter = built.chapters[ row.chapter ];
                        const change = describeChange( row, state.saved[ id ], state.edits[ id ], SECRETS.has( id ) );
                        const effects = alsoChanges( id, state.saved[ id ], state.edits[ id ], values );
                        return (
                            <li key={ id } className="wprm-sp-review-item">
                                <div className="wprm-sp-review-main">
                                    <div className="wprm-sp-muted">{ chapter ? chapter.name : '' }{ row.sectionName ? ` › ${ row.sectionName }` : '' }</div>
                                    <div className="wprm-sp-review-name">
                                        <button type="button" className="button-link" onClick={ () => {
                                            onClose();
                                            navigate( { view: 'chapter', chapter: row.chapter, setting: id } );
                                        } }>{ row.name || id }</button>
                                    </div>
                                    <div className="wprm-sp-review-values">
                                        {
                                            change.replaced
                                            ? <><span className="wprm-sp-new">{ change.after }</span> <span className="wprm-sp-muted">{ __wprm( 'Keys and passwords are never shown here.' ) }</span></>
                                            : <><Swatch row={ row } value={ state.saved[ id ] } /><del className="wprm-sp-old">{ change.before }</del> <span aria-hidden="true">›</span><span className="screen-reader-text">{ __wprm( 'becomes' ) }</span> <Swatch row={ row } value={ state.edits[ id ] } /><ins className="wprm-sp-new">{ change.after }</ins></>
                                        }
                                    </div>
                                    { errors[ id ] && <div className="wprm-sp-row-error">{ errors[ id ] }</div> }
                                    {
                                        0 < effects.length
                                        && <div className="wprm-sp-review-effects">
                                            <strong>{ __wprm( 'This also changes:' ) }</strong>
                                            <ul>{ effects.map( ( effect ) => <li key={ effect }>{ effect }</li> ) }</ul>
                                        </div>
                                    }
                                </div>
                                <button type="button" className="button-link" onClick={ () => settings.undo( [ id ] ) } disabled={ state.saving } aria-label={ __wprm( 'Undo the change to %name%' ).replace( '%name%', row.name || id ) }>{ __wprm( 'Undo' ) }</button>
                            </li>
                        );
                    } )
                }
            </ul>
        </Dialog>
    );
};

export default ReviewDialog;
