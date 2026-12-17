import React from 'react';
import { __wprm } from 'Shared/Translations';
import SettingsLink from 'Shared/SettingsLink';
import ReportTable, { average } from 'Shared/reports/ReportTable';

export default function App() {
    const { enabled, retention, log } = window.wprm_report_context;
    const records = Object.values( window.wprm_reports_data );
    const recipes = records.filter( row => row.recipe_id ).map( row => ( {
        ...row,
        name: row.recipe_name,
        id: row.recipe_id,
        date: row.recipe_date,
        url: row.recipe_permalink,
    } ) );

    return <>
        { ! enabled && <p className="wprm-report-panel wprm-report-content">
            { __wprm( 'Local analytics is off. Only previously recorded actions can appear here.' ) }{ ' ' }
            <SettingsLink setting="analytics_enabled">{ __wprm( 'Analytics settings' ) }</SettingsLink>
        </p> }
        { records.length > recipes.length && <p>{ __wprm( 'Unavailable recipes were omitted.' ) }</p> }
        { ! recipes.length ? <p className="wprm-report-panel wprm-report-content">{ __wprm( 'No recipes are available to report on.' ) }</p> :
            <ReportTable recipes={ recipes } filename="recipe-interactions" allLabel={ __wprm( 'All retained data' ) }
                metrics={ {
                    total: __wprm( 'Interactions' ),
                    print: __wprm( 'Prints' ),
                    unique: __wprm( 'Visitors per recipe' ),
                    print_unique: __wprm( 'Print visitors per recipe' ),
                } }
                facts={ prefix => [
                    { key: 'date', label: __wprm( 'Recipe date' ), format: value => value.slice( 0, 10 ) },
                    { key: prefix + 'daily', label: __wprm( 'Daily average' ), format: average },
                ] }
                description={ ( metric, period ) => <>
                    { metric.includes( 'unique' ) && __wprm( 'Each visitor ID counts once per recipe. The same visitor can count for several recipes.' ) }{ ' ' }
                    { period !== 'lifetime' && __wprm( 'Today is still in progress.' ) }{ ' ' }
                    { __wprm( 'Daily averages divide retained counts by days since recipe creation.' ) }{ ' ' }
                    { 'unlimited' !== retention && __wprm( 'Retention is set to %days% days.' ).replace( '%days%', retention ) }{ ' ' }
                    { log && <a href={ log }>{ __wprm( 'View action log' ) }</a> }
                </> }
            /> }
    </>;
}
