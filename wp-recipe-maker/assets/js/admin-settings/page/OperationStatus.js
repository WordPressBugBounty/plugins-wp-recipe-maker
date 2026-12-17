import React from 'react';

import { __wprm } from 'Shared/Translations';
import RequestFailureInline from 'Shared/RequestFailureInline';

import { operationText } from './operation';

/**
 * A write that is not settled (checking, not applied, not known, failed, refused), with Try again
 * or Check again. Used by the Import dialog and the save bar.
 *
 * @param {Object}   props
 * @param {Object}   props.operation  From the settings state.
 * @param {Function} props.onRetry    Send it again.
 * @param {Function} props.onCheck    Read the saved settings again.
 * @param {boolean}  props.busy       A write is on its way: the actions wait.
 * @param {string}   props.className  Optional class.
 */
const OperationStatus = ( { operation, onRetry, onCheck, busy = false, className = '' } ) => {
    const { text, action, tone } = operationText( operation );

    if ( 'failed' === operation.kind && operation.failure ) {
        return <RequestFailureInline failure={ operation.failure } lead={ text } short className={ className } onRetry={ busy ? null : onRetry } />;
    }

    const words = 'failed' === operation.kind ? text.replace( '%reason%', __wprm( 'the site did not answer as expected' ) ) : text;
    return (
        <div className={ `wprm-sp-operation${ 'alert' === tone ? ' is-warning' : '' }${ className ? ` ${ className }` : '' }` } role={ tone }>
            <span>{ words }</span>
            {
                'retry' === action
                && <> <button type="button" className="button-link" disabled={ busy } onClick={ onRetry }>{ __wprm( 'Try again' ) }</button></>
            }
            {
                'check' === action
                && <> <button type="button" className="button-link" disabled={ busy } onClick={ onCheck }>{ __wprm( 'Check again' ) }</button></>
            }
        </div>
    );
};

export default OperationStatus;
