import React, { useEffect, useState } from 'react';

import { __wprm } from 'Shared/Translations';

const Countdown = ( { countdown } ) => {
    const { days, hours, minutes, seconds } = countdown;
    const total = ( ( days * 24 + hours ) * 60 + minutes ) * 60 + seconds;
    const [ left, setLeft ] = useState( total );

    useEffect( () => {
        const start = Date.now();
        const interval = setInterval( () => {
            const remaining = total - Math.round( ( Date.now() - start ) / 1000 );
            setLeft( remaining );
            if ( remaining <= 0 ) {
                clearInterval( interval );
            }
        }, 1000 );
        return () => clearInterval( interval );
    }, [ total ] );

    if ( left <= 0 ) {
        return <p role="status">{ __wprm( 'This offer has ended.' ) }</p>;
    }

    const units = [
        [ Math.floor( left / 86400 ), __wprm( 'day' ), __wprm( 'days' ) ],
        [ Math.floor( left % 86400 / 3600 ), __wprm( 'hour' ), __wprm( 'hours' ) ],
        [ Math.floor( left % 3600 / 60 ), __wprm( 'minute' ), __wprm( 'minutes' ) ],
        [ left % 60, __wprm( 'second' ), __wprm( 'seconds' ) ],
    ];

    return (
        <div className="wprm-admin-dashboard-marketing-countdown" role="timer">
            <span className="dashicons dashicons-clock" aria-hidden="true" />
            <strong>{ __wprm( 'Time left' ) }</strong>
            <span className="wprm-offer-time">
                { units.map( ( [ value, singular, plural ], index ) => (
                    <span key={ index }>{ value } { 1 === value ? singular : plural }</span>
                ) ) }
            </span>
        </div>
    );
};

export default Countdown;
