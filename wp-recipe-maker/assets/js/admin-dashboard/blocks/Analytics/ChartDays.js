import React from 'react';
import { __wprm } from 'Shared/Translations';

// Shared by Home and Reports. Every bar has a visible date and value.
export default function ChartDays( { data } ) {
    const max = Math.max( 1, ...data.map( day => day.total ) );
    return <div className="wprm-report-week">
        <div>
            <strong>{ data.reduce( ( total, day ) => total + day.total, 0 ).toLocaleString() }</strong>
            { __wprm( 'Interactions in the last 7 days' ) }
            <span>{ __wprm( 'Including today so far' ) }</span>
        </div>
        <ol aria-label={ __wprm( 'Daily interactions' ) }>
            { data.map( day => <li key={ day.date }>
                <span>{ day.date }</span>
                <span aria-hidden="true" style={ { height: 68 * day.total / max } } />
                <b>{ day.total.toLocaleString() }</b>
            </li> ) }
        </ol>
    </div>;
}
