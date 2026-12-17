import React, { useState } from 'react';

import { __wprm } from 'Shared/Translations';

import { tryAmount } from '../model/previews';

/**
 * "Try an amount" in the Adjustable Servings preview (B4): type an amount as you write it in a
 * recipe and see what a visitor gets after a servings change, with the values on this page,
 * unsaved ones included. Folded until opened.
 */
const TryAmount = ( { values } ) => {
    const [ open, setOpen ] = useState( false );
    const [ amount, setAmount ] = useState( '1 1/2' );
    const [ servings, setServings ] = useState( '4' );
    const [ wanted, setWanted ] = useState( '6' );
    const id = 'wprm-sp-try-amount';

    const answer = open ? tryAmount( amount, servings, wanted, values ) : null;
    let output = null;
    if ( answer ) {
        if ( 'empty' === answer.state ) {
            output = <span className="wprm-sp-muted">{ __wprm( 'Type an amount, like 1 1/2, ⅓ or 2-3.' ) }</span>;
        } else if ( 'servings' === answer.state ) {
            output = <span>{ __wprm( 'Servings need to be a number above 0.' ) }</span>;
        } else if ( 'unreadable' === answer.state ) {
            output = <span>{ __wprm( 'There is no number in this amount that can be read, so it stays as it is when the servings change.' ) }</span>;
        } else {
            let read;
            if ( answer.range ) {
                read = __wprm( 'Read as a range: %low% to %high%' ).replace( '%low%', answer.read[ 0 ] ).replace( '%high%', answer.read[ 1 ] );
            } else if ( 1 < answer.read.length ) {
                read = __wprm( 'Read as %count% numbers: %numbers%' ).replace( '%count%', answer.read.length ).replace( '%numbers%', answer.read.join( ', ' ) );
            } else {
                read = __wprm( 'Read as %number%' ).replace( '%number%', answer.read[ 0 ] );
            }
            output = (
                <>
                    <span className="wprm-sp-try-result">
                        { __wprm( 'A visitor sees' ) } <strong>{ answer.result }</strong>
                    </span>
                    <span className="wprm-sp-muted">{ read }</span>
                </>
            );
        }
    }

    return (
        <div className="wprm-sp-try">
            <button type="button" className="button-link wprm-sp-try-toggle" aria-expanded={ open } aria-controls={ id } onClick={ () => setOpen( ! open ) }>
                <span aria-hidden="true">{ open ? '▾' : '▸' }</span> { __wprm( 'Try an amount' ) }
            </button>
            {
                open
                && <div className="wprm-sp-try-body" id={ id }>
                    <div className="wprm-sp-try-fields">
                        <label>
                            <span>{ __wprm( 'Amount in the recipe' ) }</span>
                            <input type="text" className="wprm-sp-input" value={ amount } onChange={ ( e ) => setAmount( e.target.value ) } spellCheck={ false } />
                        </label>
                        <label>
                            <span>{ __wprm( 'Recipe servings' ) }</span>
                            <input type="text" inputMode="decimal" className="wprm-sp-input wprm-sp-input-number" value={ servings } onChange={ ( e ) => setServings( e.target.value ) } />
                        </label>
                        <label>
                            <span>{ __wprm( 'Changed to' ) }</span>
                            <input type="text" inputMode="decimal" className="wprm-sp-input wprm-sp-input-number" value={ wanted } onChange={ ( e ) => setWanted( e.target.value ) } />
                        </label>
                    </div>
                    <p className="wprm-sp-try-output" aria-live="polite">{ output }</p>
                    <p className="wprm-sp-muted wprm-sp-preview-note">{ __wprm( 'Uses the settings on this page, also the ones not saved yet. The unit does not change the amount.' ) }</p>
                </div>
            }
        </div>
    );
};

export default TryAmount;
