import React, { useEffect, useState } from 'react';
import { __wprm } from 'Shared/Translations';
import Loader from 'Shared/Loader';
import { formatText } from 'Shared/placeholders';
import Api from 'Shared/Api';

import ChartDays from './ChartDays';
import ChartTable from './ChartTable';

const Metric = ( { label, total, previous, url } ) => {
    const delta = previous ? Math.round( 100 * ( total - previous ) / previous ) : null;
    return <div>
        { url ? <a href={ url }>{ label }</a> : label }
        <div>
            <strong>{ total.toLocaleString() }</strong>
            { null !== delta && <span className={ delta > 0 ? 'wprm-home-increase' : 'wprm-home-muted' }>
                { delta > 0 ? '+' : '' }{ delta.toLocaleString() }%
            </span> }
        </div>
    </div>;
};

const Summary = ( { data } ) => {
    const { report, collections, saves, trend, previous, showPrints } = data.week;
    const prints = data.per_type.find( row => 'print' === row.id )?.total || 0;
    return <div className="wprm-home-week">
        <div className="wprm-home-muted">
            { previous || saves?.previous ? __wprm( 'Last 7 days including today so far, compared with the previous 7 days' ) : __wprm( 'Last 7 days including today so far' ) }
        </div>
        <div className="wprm-home-metrics">
            <Metric label={ __wprm( 'Interactions' ) } total={ data.total } previous={ previous?.total } url={ report } />
            { showPrints && <Metric label={ __wprm( 'Prints' ) } total={ prints } previous={ previous?.prints } url={ report } /> }
            { saves && <Metric label={ __wprm( 'Collection saves' ) } total={ saves.current } previous={ saves.previous } url={ collections } /> }
        </div>
        { trend && <p>
            <strong>{ __wprm( 'Trending' ) }</strong> · { formatText( __wprm( '%recipe% went from %previous% to %current% prints.' ), {
                recipe: trend.name, previous: trend.previous.toLocaleString(), current: trend.current.toLocaleString(),
            } ) }
        </p> }
        { collections && <p className="wprm-home-muted">
            { saves ? formatText( __wprm( 'Dated saves in member collections as of %time%.' ), { time: saves.asOf } ) : __wprm( 'Want to see how often members saved your recipes?' ) }{ ' ' }
            <a href={ collections }>{ saves ? __wprm( 'Refresh report' ) : __wprm( 'Run the collections report' ) }</a>
        </p> }
    </div>;
};

export default function Charts() {
    const [ data, setData ] = useState( null );
    useEffect( () => {
        Api.dashboard.getAnalytics().then( response => setData( response ? response.data : false ) );
    }, [] );

    if ( null === data ) return <Loader />;
    if ( ! data ) return <p className="wprm-home-card-empty">{ __wprm( 'Analytics could not be loaded.' ) }</p>;
    if ( ! data.total && ! data.week?.saves && ! data.week?.previous?.total ) return <p className="wprm-home-card-empty">{ __wprm( 'No actions found for the last 7 days. If you just enabled analytics they should start showing up soon.' ) }</p>;

    return <>
        { data.week && <Summary data={ data } /> }
        <ChartDays data={ data.per_day } />
        { !! data.total && <details>
            <summary>{ __wprm( 'Top recipes and interaction types' ) }</summary>
            <div className="wprm-home-analytics-tables">
                <ChartTable title={ __wprm( 'Top recipes' ) } label={ __wprm( 'Recipe' ) } data={ data.per_recipe } />
                <ChartTable title={ __wprm( 'Interactions' ) } label={ __wprm( 'Type' ) } data={ data.per_type } />
            </div>
        </details> }
    </>;
}
