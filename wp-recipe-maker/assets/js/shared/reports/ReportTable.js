import React, { Fragment, useMemo, useState } from 'react';
import { __wprm } from 'Shared/Translations';
import { downloadToCsv } from 'Shared/CSV';
import { csvRows, formatAverage, periodFor, selectRows } from './data';

export const number = value => value.toLocaleString( document.documentElement.lang || undefined, { maximumFractionDigits: 2 } );
export const average = value => formatAverage( value, number );
const delta = value => ( value > 0 ? '+' : '' ) + number( value );
const noDateFilter = { period: '', from: '', to: '' };
const periods = {
    '7_days': __wprm( 'Last 7 days' ),
    '31_days': __wprm( 'Last 31 days' ),
    '365_days': __wprm( 'Last 365 days' ),
};

export function Export( { columns, rows, filename, primary = false } ) {
    return <button type="button" className={ 'button button-compact' + ( primary ? ' button-primary' : '' ) } disabled={ ! rows.length }
        onClick={ () => downloadToCsv( filename, columns.map( col => col.label ), csvRows( columns, rows ) ) }>
        { __wprm( 'Download CSV' ) }
    </button>;
}

function Details( { row, columns, log } ) {
    return <div className="wprm-report-detail">
        <dl>{ columns.map( col => <div key={ col.key }>
            <dt>{ col.label }{ col.partial && ' *' }</dt><dd>{ number( row[ col.key ] ) }</dd>
        </div> ) }</dl>
        { columns.some( col => col.partial ) && <span className="wprm-report-muted">* { __wprm( 'Limited history' ) }</span> }
        <div className="wprm-report-controls">
            { row.editable && <button type="button" className="button button-compact"
                onClick={ () => WPRM_Modal.open( 'recipe', { recipeId: row.id } ) }>{ __wprm( 'Edit Recipe' ) }</button> }
            { row.url && <a href={ row.url } target="_blank" rel="noopener noreferrer">{ __wprm( 'View Recipe' ) }</a> }
            { log && <a href={ log + '/recipe_id=' + row.id }>{ __wprm( 'View action log' ) }</a> }
        </div>
    </div>;
}

export default function ReportTable( { recipes, metrics, filename, allLabel, facts, description } ) {
    const context = window.wprm_report_context;
    const [ metric, setMetric ] = useState( Object.keys( metrics )[0] );
    const [ period, setPeriod ] = useState( '7_days' );
    const [ search, setSearch ] = useState( '' );
    const [ date, setDate ] = useState( noDateFilter );
    const [ sort, setSort ] = useState( 'current' );
    const [ descending, setDescending ] = useState( true );
    const [ page, setPage ] = useState( 0 );
    const [ size, setSize ] = useState( 10 );
    const [ expanded, setExpanded ] = useState( null );
    const { label, previous, partial } = periodFor( context, period );
    const options = { ...periods, lifetime: allLabel };
    const prefix = metric ? metric + '_' : '';
    const reset = () => {
        setSort( 'current' );
        setDescending( true );
        setPage( 0 );
    };
    const rows = useMemo( () => recipes.map( recipe => {
        const current = recipe[ prefix + period ];
        const prior = recipe[ prefix + 'previous_' + period ];
        return { ...recipe, current, prior, change: current - prior };
    } ), [ recipes, prefix, period ] );
    const range = date.period === 'range' ? date : context.recipeDates?.[ date.period ];
    const filterDate = value => {
        setDate( value );
        setPage( 0 );
    };
    const filtered = useMemo( () => selectRows( rows, search, range, sort, descending ), [ rows, search, range, sort, descending ] );
    const stats = useMemo( () => rows.reduce( ( result, row ) => {
        result.total += row.current;
        result.prior += row.prior || 0;
        result.active += row.current > 0 ? 1 : 0;
        result.max = Math.max( result.max, row.current );
        return result;
    }, { total: 0, prior: 0, active: 0, max: 0 } ), [ rows ] );
    const { total, prior, active, max } = stats;
    const first = page * size;
    const end = Math.min( first + size, filtered.length );
    const columns = [
        { key: 'name', label: __wprm( 'Recipe' ) },
        ...facts( prefix ),
        { key: 'current', label: options[ period ] },
        ...( previous ? [
            { key: 'prior', label: __wprm( 'Previous' ) },
            { key: 'change', label: __wprm( 'Change' ), format: delta },
        ] : [] ),
    ];
    const history = Object.entries( options ).map( ( [ key, title ] ) => {
        const range = periodFor( context, key );
        return { key: prefix + key, label: title, partial: range.partial };
    } );
    const csv = [
        { key: 'id', label: __wprm( 'Recipe ID' ) },
        ...columns.map( col => {
            if ( 'current' === col.key ) return { ...col, label: metrics[ metric ] + ' · ' + ( label || allLabel ), partial };
            if ( 'prior' === col.key ) return { ...col, label: metrics[ metric ] + ' · ' + previous };
            return col;
        } ),
        ...history.filter( col => col.key !== prefix + period ),
    ].map( col => col.partial ? { ...col, label: col.label + ' · ' + __wprm( 'Limited history' ) } : col );
    const orderBy = key => {
        setDescending( key === sort ? ! descending : 'name' !== key );
        setSort( key );
        setPage( 0 );
    };
    return <>
        <section className="wprm-report-panel">
            <div className="wprm-report-bar">
                <div className="wprm-report-controls">
                    { metric ? <label>{ __wprm( 'Metric' ) }<select value={ metric } onChange={ e => { setMetric( e.target.value ); reset(); } }>
                        { Object.entries( metrics ).map( ( [ key, text ] ) => <option key={ key } value={ key }>{ text }</option> ) }
                    </select></label> : <h2>{ metrics[ metric ] }</h2> }
                    <label>{ __wprm( 'Period' ) }<select value={ period } onChange={ e => { setPeriod( e.target.value ); reset(); } }>
                        { Object.entries( options ).map( ( [ key, text ] ) => <option key={ key } value={ key }>{ text }</option> ) }
                    </select></label>
                </div>
                <span className="wprm-report-muted">{ __wprm( 'As of' ) } { context.generated }</span>
            </div>
            <div className="wprm-report-stats" aria-live="polite">
                <div>{ metrics[ metric ] }<strong>{ number( total ) }</strong>{ label || allLabel }</div>
                { previous && <>
                    <div>{ __wprm( 'Previous period' ) }<strong>{ number( prior ) }</strong>{ previous }</div>
                    <div>{ __wprm( 'Change' ) }<strong>{ delta( total - prior ) }</strong>
                        { prior ? delta( 100 * ( total - prior ) / prior ) + '%' : __wprm( 'No previous activity' ) }
                    </div>
                </> }
                <div>{ __wprm( 'Recipes with activity' ) }<strong>{ number( active ) }</strong>
                    { __wprm( 'Recipes in report' ) } · { number( rows.length ) }</div>
            </div>
            <div className="wprm-report-note">
                { ! total && <strong>{ __wprm( 'No activity found for this selection.' ) } </strong> }
                { partial && <strong>{ __wprm( 'Only part of this period may be available.' ) } </strong> }
                { label && ! previous && <span>{ __wprm( 'There is not enough tracking history for a reliable comparison.' ) } </span> }
                { description( metric, period ) }
            </div>
        </section>

        <section className="wprm-report-panel">
            <div className="wprm-report-bar">
                <h2>{ __wprm( 'By recipe' ) }</h2>
                <div className="wprm-report-controls wprm-report-filters">
                    <input type="search" value={ search } placeholder={ __wprm( 'Search by recipe name or ID...' ) }
                        aria-label={ __wprm( 'Search by recipe name or ID...' ) } onChange={ e => { setSearch( e.target.value ); setPage( 0 ); } } />
                    { context.recipeDates && <label>{ __wprm( 'Recipe date' ) }
                        <select value={ date.period } onChange={ e => filterDate( { ...noDateFilter, period: e.target.value } ) }>
                            <option value="">{ __wprm( 'All dates' ) }</option>
                            { Object.entries( context.recipeDates ).map( ( [ key, preset ] ) => <option key={ key } value={ key }>{ preset.label }</option> ) }
                            <option value="range">{ __wprm( 'Custom range' ) }</option>
                        </select>
                    </label> }
                    { date.period === 'range' && <div className="wprm-report-range">
                        <label>{ __wprm( 'From' ) }<input type="date" value={ date.from } max={ date.to || undefined }
                            onChange={ e => filterDate( { ...date, from: e.target.value } ) } /></label>
                        <label>{ __wprm( 'To' ) }<input type="date" value={ date.to } min={ date.from || undefined }
                            onChange={ e => filterDate( { ...date, to: e.target.value } ) } /></label>
                    </div> }
                    <Export primary columns={ csv } rows={ filtered } filename={ [ filename, metric, period, context.today ].filter( Boolean ).join( '-' ) } />
                </div>
            </div>
            <div className="wprm-report-mobile-sort">
                <label>{ __wprm( 'Sort by' ) }<select value={ sort } onChange={ e => orderBy( e.target.value ) }>
                    { columns.map( col => <option key={ col.key } value={ col.key }>{ col.label }</option> ) }
                </select></label>
                <button className="button button-compact" onClick={ () => orderBy( sort ) }>{ descending ? __wprm( 'Descending' ) : __wprm( 'Ascending' ) }</button>
            </div>
            <table className="wprm-report-table wprm-report-recipes" aria-label={ metrics[ metric ] }
                style={ { '--wprm-count-width': Math.max( 2, number( max ).length ) + 'ch' } }>
                <thead><tr>{ columns.map( col => <th key={ col.key } scope="col" data-column={ col.key }
                    aria-sort={ sort === col.key ? descending ? 'descending' : 'ascending' : undefined }>
                    <button type="button" onClick={ () => orderBy( col.key ) }>{ col.label }
                        { sort === col.key && <span aria-hidden="true">{ descending ? ' ↓' : ' ↑' }</span> }</button>
                </th> ) }</tr></thead>
                <tbody>{ filtered.slice( first, end ).map( row => <Fragment key={ row.id }>
                    <tr>{ columns.map( ( { key, label: title, format = number } ) => 'name' === key ?
                        <th key={ key } scope="row"><button type="button" className="wprm-report-name" aria-expanded={ expanded === row.id }
                            onClick={ () => setExpanded( expanded === row.id ? null : row.id ) }>
                            <span aria-hidden="true" className={ 'dashicons dashicons-arrow-' + ( expanded === row.id ? 'down' : 'right' ) + '-alt2' } />
                            <span>{ row.name || '#' + row.id }</span></button></th>
                        : <td key={ key } data-label={ title } className={ key === 'current' ? 'wprm-report-current' : undefined }>
                            { 'current' === key ? <span className="wprm-report-value">
                                <span aria-hidden="true" className="wprm-report-meter"><span style={ { width: ( max ? 100 * row.current / max : 0 ) + '%' } } /></span>
                                { number( row.current ) }
                            </span> : format( row[ key ] ) }
                        </td> ) }</tr>
                    { expanded === row.id && <tr><td className="wprm-report-expanded" colSpan={ columns.length }>
                        <Details row={ row } columns={ history } log={ context.log } />
                    </td></tr> }
                </Fragment> ) }</tbody>
            </table>
            { ! filtered.length && <div className="wprm-report-content" role="status">{ __wprm( 'No recipes match your filters.' ) } <button type="button" className="button-link"
                onClick={ () => { setSearch( '' ); filterDate( noDateFilter ); } }>{ __wprm( 'Clear filters' ) }</button></div> }
            <div className="wprm-report-bar">
                <span role="status">{ filtered.length ? first + 1 : 0 }–{ end } / { filtered.length } · { __wprm( 'CSV includes all matching recipes.' ) }</span>
                <div className="wprm-report-controls">
                    <label>{ __wprm( 'Rows' ) }<select value={ size } onChange={ e => { setSize( Number( e.target.value ) ); setPage( 0 ); } }>
                        { [ 10, 25, 50, 100 ].map( count => <option key={ count }>{ count }</option> ) }</select></label>
                    <button className="button button-compact" disabled={ ! page } onClick={ () => setPage( page - 1 ) }>{ __wprm( 'Previous' ) }</button>
                    <button className="button button-compact" disabled={ end === filtered.length } onClick={ () => setPage( page + 1 ) }>{ __wprm( 'Next' ) }</button>
                </div>
            </div>
        </section>
    </>;
}
