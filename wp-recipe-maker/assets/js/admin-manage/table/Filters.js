import React, { useEffect, useMemo, useRef, useState } from 'react';
import he from 'he';

import { __wprm } from 'Shared/Translations';
import ApiWrapper from 'Shared/ApiWrapper';
import ManageIcon from './icons';
import Tip from './Tip';
import Popover from './Popover';
import SearchInput, { searchFieldProps } from './SearchInput';
import { describeFilter, getDatePeriods, parseDateFilter } from './columns';

/**
 * Filtering in the Manage shell (docs/plans/archive/20.0.0-manage-page.md, decisions 2 and 6):
 * "+ Filter" on any field, shown or not, an editor that fits the field, and a chip per filter.
 *
 * A filter is { id, value } with the value as the table's route takes it, so views, deep links
 * and the old filters all use one format.
 */

// A count can be text, like "12…" while checks are still being made (DataTable.countSets()).
const formatCount = ( count, labels ) => ( null === count || undefined === count ? '' : `${ 'string' === typeof count ? count : Number( count ).toLocaleString() } ${ 1 === count ? labels.singular.toLowerCase() : labels.plural.toLowerCase() }` );

/**
 * Terms of a taxonomy for its filter: the ones the page has, or a search on the server when
 * the site has too many to send along (as the old TaxonomyFilter did).
 */
const useTerms = ( taxonomyKey, search ) => {
    const taxonomy = window.wprm_admin_modal && wprm_admin_modal.categories ? wprm_admin_modal.categories[ taxonomyKey ] : null;
    const [ found, setFound ] = useState( null );

    useEffect( () => {
        if ( ! taxonomy || false !== taxonomy.all_terms_loaded || ! search.trim() ) {
            setFound( null );
            return undefined;
        }

        let current = true;
        const timer = window.setTimeout( () => {
            ApiWrapper.call( `${ wprm_admin.endpoints.modal }/categories`, 'POST', { taxonomy: taxonomyKey, search: search.trim() } ).then( ( response ) => {
                if ( current ) {
                    setFound( response && response.terms ? response.terms : [] );
                }
            } );
        }, 250 );

        return () => {
            current = false;
            window.clearTimeout( timer );
        };
    }, [ taxonomyKey, search ] );

    const all = taxonomy ? taxonomy.terms || [] : [];
    const query = search.trim().toLowerCase();
    const terms = found || ( query ? all.filter( ( term ) => he.decode( term.name ).toLowerCase().includes( query ) ) : all );

    return { taxonomy, terms };
};

/**
 * Name of a term, from what the page has.
 *
 * @param {string} taxonomyKey Taxonomy key, like course.
 * @param {string} id          Term ID.
 * @return {string|null} Name.
 */
export const getTermName = ( taxonomyKey, id ) => {
    const taxonomy = window.wprm_admin_modal && wprm_admin_modal.categories ? wprm_admin_modal.categories[ taxonomyKey ] : null;
    const term = taxonomy ? ( taxonomy.terms || [] ).find( ( entry ) => `${ entry.term_id }` === `${ id }` ) : null;
    return term ? he.decode( term.name ) : null;
};

const Segments = ( { value, options, onChange, label } ) => (
    <div className="wprm-manage-segments" role="radiogroup" aria-label={ label }>
        {
            options.map( ( option ) => (
                <button
                    key={ option.value }
                    type="button"
                    role="radio"
                    aria-checked={ value === option.value }
                    className={ value === option.value ? 'wprm-manage-segment-on' : undefined }
                    onClick={ () => onChange( option.value ) }
                    onKeyDown={ ( event ) => {
                        const index = options.findIndex( ( entry ) => entry.value === value );
                        if ( 'ArrowRight' === event.key || 'ArrowLeft' === event.key ) {
                            event.preventDefault();
                            const next = options[ ( index + ( 'ArrowRight' === event.key ? 1 : options.length - 1 ) ) % options.length ];
                            onChange( next.value );
                            const buttons = event.currentTarget.parentNode.querySelectorAll( 'button' );
                            buttons[ options.indexOf( next ) ].focus();
                        }
                    } }
                    tabIndex={ value === option.value ? 0 : -1 }
                >{ option.label }</button>
            ) )
        }
    </div>
);

const parseRange = ( value ) => {
    const text = `${ value || '' }`.trim();
    if ( 'empty' === text ) {
        return { mode: 'empty', from: '', to: '' };
    }
    // "<" and ">" from older links and views stay strict when the filter is saved again.
    let match = text.match( /^(<=?)\s*([\d.]+)$/ );
    if ( match ) {
        return { mode: 'max', from: match[2], to: '', strict: '<' === match[1] };
    }
    match = text.match( /^(>=?)\s*([\d.]+)$/ );
    if ( match ) {
        return { mode: 'min', from: match[2], to: '', strict: '>' === match[1] };
    }
    match = text.match( /^([\d.]+)\s*-\s*([\d.]+)$/ );
    if ( match ) {
        return { mode: 'between', from: match[1], to: match[2] };
    }
    match = text.match( /^=?\s*(.+)$/ );
    if ( match ) {
        return { mode: 'is', from: match[1], to: '' };
    }
    return { mode: 'max', from: '', to: '' };
};

/**
 * Minutes in a time like "90", "1h 30m", "1 hour 30 minutes" or "1.5 hours".
 *
 * @param {string} text Time.
 * @return {number|false} Minutes, false when it isn't a time.
 */
export const parseMinutes = ( text ) => {
    const value = `${ text }`.trim().toLowerCase().replace( ',', '.' );
    if ( /^\d+(\.\d+)?$/.test( value ) ) {
        return parseFloat( value );
    }
    const units = { d: 1440, h: 60, m: 1 };
    const part = /(\d+(?:\.\d+)?)\s*(days?|d|hours?|hrs?|h|minutes?|mins?|m)\s*/y;
    let minutes = 0;
    let end = 0;
    let match;
    while ( end < value.length && ( match = part.exec( value ) ) ) {
        minutes += parseFloat( match[1] ) * units[ match[2][0] ];
        end = part.lastIndex;
    }
    return 0 < end && end === value.length ? Math.round( minutes * 100 ) / 100 : false;
};

const rangeValue = ( { mode, from, to, strict }, type ) => {
    const number = ( text ) => `${ text }`.trim().replace( ',', '.' );
    const valid = ( text ) => /^\d+(\.\d+)?$/.test( number( text ) );
    if ( 'empty' === mode ) {
        return 'empty';
    }
    if ( 'is' === mode ) {
        // A time can be typed as "1h 30m": it's matched in minutes.
        if ( 'time' === type ) {
            const minutes = parseMinutes( from );
            return false === minutes ? false : `${ Math.round( minutes ) }`;
        }
        return valid( from ) ? number( from ) : false;
    }
    if ( 'between' === mode ) {
        return valid( from ) && valid( to ) ? `${ number( from ) }-${ number( to ) }` : false;
    }
    if ( ! valid( from ) ) {
        return false;
    }
    if ( 'max' === mode ) {
        return `${ strict ? '<' : '<=' }${ number( from ) }`;
    }
    return `${ strict ? '>' : '>=' }${ number( from ) }`;
};

// A range of days as the server takes it; false while nothing is filled in, or the days are the wrong way round.
const dateValue = ( { period, from, to, text } ) => {
    if ( 'text' === period ) {
        return text;
    }
    if ( 'range' === period ) {
        const day = /^\d{4}-\d{2}-\d{2}$/;
        if ( ( from && ! day.test( from ) ) || ( to && ! day.test( to ) ) || ( ! from && ! to ) || ( from && to && from > to ) ) {
            return false;
        }
        return `range:${ from }..${ to }`;
    }
    return period ? `period:${ period }` : false;
};

const parseTerms = ( value ) => {
    const text = `${ value || '' }`;
    if ( 'none' === text ) {
        return { mode: 'empty', ids: [] };
    }
    if ( 'any' === text ) {
        return { mode: 'any', ids: [] };
    }
    const match = text.match( /^(in|not):(.+)$/ );
    if ( match ) {
        return { mode: 'in' === match[1] ? 'is' : 'not', ids: match[2].split( ',' ) };
    }
    return { mode: 'is', ids: text && 'all' !== text ? [ text ] : [] };
};

const termsValue = ( { mode, ids } ) => {
    if ( 'empty' === mode ) {
        return 'none';
    }
    if ( 'any' === mode ) {
        return 'any';
    }
    if ( ! ids.length ) {
        return false;
    }
    // A single term keeps the format of the old filter and of deep links.
    if ( 'is' === mode && 1 === ids.length ) {
        return `${ ids[0] }`;
    }
    return `${ 'is' === mode ? 'in' : 'not' }:${ ids.join( ',' ) }`;
};

/**
 * The editor of one filter: what to fill in depends on the field (mockup 5, bottom).
 *
 * @param {Object}   props
 * @param {Object}   props.column   Column with filterDef.
 * @param {*}        props.value    Current value, false for none.
 * @param {Function} props.onApply  Called with the new value, false to remove it.
 * @param {Function} props.counts   ( values ) => Promise of counts per value, or null when the table can't count.
 * @param {Object}   props.labels   Singular and plural name of a row.
 * @param {Function} props.onBack   Back to the list of fields, when opened from "+ Filter".
 */
export const FilterEditor = ( { column, value, onApply, counts, labels, onBack } ) => {
    const filter = column.filterDef;
    const [ draft, setDraft ] = useState( () => {
        switch ( filter.type ) {
            case 'time':
            case 'number':
                return parseRange( value );
            case 'terms':
                return parseTerms( value );
            case 'date':
                return parseDateFilter( value );
            case 'checks':
                return {
                    ids: value && 0 === `${ value }`.indexOf( 'missing:' ) ? `${ value }`.substring( 8 ).split( ',' ) : [],
                    overall: value && -1 === `${ value }`.indexOf( ':' ) ? `${ value }` : '',
                };
            case 'text':
                if ( ( filter.choices || [] ).some( ( choice ) => choice.value === value ) ) {
                    return { value: '', choice: value };
                }
                return filter.empty && 'is:empty' === value ? { value: '', empty: true } : { value: value || '' };
            default:
                return { value: value || '' };
        }
    } );
    const [ search, setSearch ] = useState( '' );
    const [ optionCounts, setOptionCounts ] = useState( {} );
    const [ draftCount, setDraftCount ] = useState( null );
    const { taxonomy, terms } = useTerms( 'terms' === filter.type ? filter.taxonomy : '', search );

    const draftValue = useMemo( () => {
        switch ( filter.type ) {
            case 'time':
            case 'number':
                return rangeValue( draft, filter.type );
            case 'terms':
                return termsValue( draft );
            case 'date':
                return dateValue( draft );
            case 'checks':
                if ( draft.overall ) {
                    return draft.overall;
                }
                return draft.ids.length ? `missing:${ draft.ids.join( ',' ) }` : false;
            case 'text':
                if ( draft.choice ) {
                    return draft.choice;
                }
                if ( draft.empty ) {
                    return 'is:empty';
                }
                return draft.value.trim() ? draft.value : false;
            default:
                return draft.value || false;
        }
    }, [ draft ] );

    // Counts next to the choices: what each would leave with the other filters.
    useEffect( () => {
        if ( ! counts ) {
            return;
        }
        let values = [];
        if ( 'options' === filter.type ) {
            values = filter.options.map( ( option ) => option.value );
        } else if ( 'checks' === filter.type ) {
            values = [
                ...filter.options.map( ( option ) => `missing:${ option.value }` ),
                ...( filter.legacy || [] ).map( ( option ) => option.value ),
            ];
        }
        if ( values.length ) {
            counts( values ).then( ( result ) => {
                if ( result ) {
                    setOptionCounts( result );
                }
            } );
        }
    }, [] );

    // What the filter as filled in now would leave.
    useEffect( () => {
        if ( ! counts ) {
            return undefined;
        }
        if ( false === draftValue ) {
            setDraftCount( null );
            return undefined;
        }
        const timer = window.setTimeout( () => {
            counts( [ draftValue ] ).then( ( result ) => setDraftCount( result ? result[ draftValue ] : null ) );
        }, 300 );
        return () => window.clearTimeout( timer );
    }, [ draftValue ] );

    // A date range that isn't filled in yet, or is the wrong way round, can't be applied: the
    // filter that is there stays until it is (or until "Remove").
    const incomplete = 'date' === filter.type && false === draftValue;
    const apply = () => {
        if ( ! incomplete ) {
            onApply( draftValue );
        }
    };
    const onKeyDown = ( event ) => {
        if ( 'Enter' === event.key && event.target.matches( 'input[type="text"], input[type="number"], input[type="search"], input[type="date"]' ) ) {
            event.preventDefault();
            apply();
        }
    };

    let body = null;
    const id = `wprm-manage-filter-${ column.id }`;

    switch ( filter.type ) {
        case 'options':
            body = (
                <div className="wprm-manage-choices" role="radiogroup" aria-label={ column.label }>
                    {
                        filter.options.map( ( option ) => (
                            <label key={ option.value } className={ `wprm-manage-choice${ draft.value === option.value ? ' wprm-manage-choice-on' : '' }` }>
                                <input type="radio" name={ id } checked={ draft.value === option.value } onChange={ () => setDraft( { value: option.value } ) } />
                                <span className="wprm-manage-choice-label">{ option.label }</span>
                                { undefined !== optionCounts[ option.value ] && <span className="wprm-manage-choice-count">{ optionCounts[ option.value ] }</span> }
                            </label>
                        ) )
                    }
                </div>
            );
            break;
        case 'checks':
            body = (
                <div className="wprm-manage-choices wprm-manage-choices-scroll" role="group" aria-label={ column.label }>
                    {
                        filter.options.map( ( option ) => {
                            const checked = draft.ids.includes( option.value );
                            return (
                                <label key={ option.value } className={ `wprm-manage-choice${ checked ? ' wprm-manage-choice-on' : '' }` }>
                                    <input type="checkbox" checked={ checked } onChange={ () => setDraft( { overall: '', ids: checked ? draft.ids.filter( ( entry ) => entry !== option.value ) : [ ...draft.ids, option.value ] } ) } />
                                    <span className="wprm-manage-choice-label">{ option.label }</span>
                                    { undefined !== optionCounts[ `missing:${ option.value }` ] && <span className="wprm-manage-choice-count">{ optionCounts[ `missing:${ option.value }` ] }</span> }
                                </label>
                            );
                        } )
                    }
                    {
                        // The overall results the SEO column could filter on before.
                        filter.legacy && 0 < filter.legacy.length
                        &&
                        <>
                            <div className="wprm-manage-menu-heading">{ __wprm( 'Overall result' ) }</div>
                            {
                                filter.legacy.map( ( option ) => (
                                    <label key={ option.value } className={ `wprm-manage-choice${ draft.overall === option.value ? ' wprm-manage-choice-on' : '' }` }>
                                        <input type="radio" name={ `${ id }-overall` } checked={ draft.overall === option.value } onChange={ () => setDraft( { ids: [], overall: option.value } ) } />
                                        <span className="wprm-manage-choice-label">{ option.label }</span>
                                        { undefined !== optionCounts[ option.value ] && <span className="wprm-manage-choice-count">{ optionCounts[ option.value ] }</span> }
                                    </label>
                                ) )
                            }
                        </>
                    }
                </div>
            );
            break;
        case 'terms': {
            const modes = [
                { value: 'is', label: __wprm( 'is' ) },
                { value: 'not', label: __wprm( 'is not' ) },
                { value: 'empty', label: __wprm( 'is empty' ) },
                { value: 'any', label: __wprm( 'is not empty' ) },
            ];
            body = (
                <>
                    <Segments value={ draft.mode } options={ modes } label={ column.label } onChange={ ( mode ) => setDraft( { ...draft, mode } ) } />
                    {
                        [ 'is', 'not' ].includes( draft.mode )
                        &&
                        <>
                            <SearchInput className="wprm-manage-search-small" value={ search } placeholder={ `${ __wprm( 'Find' ) } ${ column.label.toLowerCase() }...` } aria-label={ `${ __wprm( 'Find' ) } ${ column.label }` } onChange={ ( event ) => setSearch( event.target.value ) } />
                            <div className="wprm-manage-choices wprm-manage-choices-scroll" role="group" aria-label={ column.label }>
                                {
                                    terms.slice( 0, 200 ).map( ( term ) => {
                                        const termId = `${ term.term_id }`;
                                        const checked = draft.ids.includes( termId );
                                        return (
                                            <label key={ termId } className={ `wprm-manage-choice${ checked ? ' wprm-manage-choice-on' : '' }` }>
                                                <input type="checkbox" checked={ checked } onChange={ () => setDraft( { ...draft, ids: checked ? draft.ids.filter( ( entry ) => entry !== termId ) : [ ...draft.ids, termId ] } ) } />
                                                <span className="wprm-manage-choice-label">{ he.decode( term.name ) }</span>
                                                { term.count ? <span className="wprm-manage-choice-count">{ term.count }</span> : null }
                                            </label>
                                        );
                                    } )
                                }
                                { 0 === terms.length && <p className="wprm-manage-muted">{ taxonomy && false === taxonomy.all_terms_loaded && ! search ? __wprm( 'Type to find a term.' ) : __wprm( 'Nothing found.' ) }</p> }
                            </div>
                        </>
                    }
                </>
            );
            break;
        }
        case 'time':
        case 'number': {
            const modes = [
                { value: 'max', label: draft.strict && 'max' === draft.mode ? __wprm( 'less than' ) : __wprm( 'at most' ) },
                { value: 'min', label: draft.strict && 'min' === draft.mode ? __wprm( 'more than' ) : __wprm( 'at least' ) },
                { value: 'between', label: __wprm( 'between' ) },
                { value: 'is', label: __wprm( 'is' ) },
                { value: 'empty', label: __wprm( 'is empty' ) },
            ];
            const unit = 'time' === filter.type ? __wprm( 'minutes' ) : ( filter.unit || '' );
            body = (
                <>
                    <Segments value={ draft.mode } options={ modes } label={ column.label } onChange={ ( mode ) => setDraft( { ...draft, mode, strict: false } ) } />
                    {
                        'empty' !== draft.mode
                        &&
                        <div className="wprm-manage-range">
                            <input
                                type="text"
                                inputMode={ 'is' === draft.mode && 'time' === filter.type ? 'text' : 'decimal' }
                                className="wprm-manage-input"
                                value={ draft.from }
                                aria-label={ 'between' === draft.mode ? __wprm( 'From' ) : column.label }
                                placeholder={ 'is' === draft.mode && 'time' === filter.type ? __wprm( 'e.g. 1h 30m' ) : undefined }
                                onChange={ ( event ) => setDraft( { ...draft, from: event.target.value } ) }
                            />
                            {
                                'between' === draft.mode
                                &&
                                <>
                                    <span>{ __wprm( 'and' ) }</span>
                                    <input type="text" inputMode="decimal" className="wprm-manage-input" value={ draft.to } aria-label={ __wprm( 'To' ) } onChange={ ( event ) => setDraft( { ...draft, to: event.target.value } ) } />
                                </>
                            }
                            { unit && ! ( 'is' === draft.mode && 'time' === filter.type && ! /^\s*[\d.,]*\s*$/.test( draft.from ) ) && <span className="wprm-manage-muted">{ unit }</span> }
                        </div>
                    }
                </>
            );
            break;
        }
        case 'date': {
            const choice = ( period, label ) => (
                <label key={ period } className={ `wprm-manage-choice${ draft.period === period ? ' wprm-manage-choice-on' : '' }` }>
                    <input type="radio" name={ id } checked={ draft.period === period } onChange={ () => setDraft( { ...draft, period } ) } />
                    <span className="wprm-manage-choice-label">{ label }</span>
                </label>
            );
            body = (
                <>
                    <div className="wprm-manage-choices" role="radiogroup" aria-label={ column.label }>
                        {
                            // Text typed in the filter of before 20.0.0 stays until another choice is made.
                            'text' === draft.period && choice( 'text', `${ __wprm( 'Contains' ) } “${ draft.text }”` )
                        }
                        { getDatePeriods().map( ( period ) => choice( period.value, period.label ) ) }
                        { choice( 'range', __wprm( 'Custom range' ) ) }
                    </div>
                    {
                        'range' === draft.period
                        &&
                        <div className="wprm-manage-date-range">
                            <div className="wprm-manage-date-range-fields">
                                <input type="date" className="wprm-manage-input" value={ draft.from } max={ draft.to || undefined } aria-label={ __wprm( 'From' ) } onChange={ ( event ) => setDraft( { ...draft, from: event.target.value } ) } />
                                <span>{ __wprm( 'to' ) }</span>
                                <input type="date" className="wprm-manage-input" value={ draft.to } min={ draft.from || undefined } aria-label={ __wprm( 'To' ) } onChange={ ( event ) => setDraft( { ...draft, to: event.target.value } ) } />
                            </div>
                            <p className="wprm-manage-muted">{ __wprm( 'Leave one side empty for “before” or “after”.' ) }</p>
                        </div>
                    }
                </>
            );
            break;
        }
        case 'text':
            body = (
                <>
                    {
                        // A field that can also be filtered on having nothing filled in.
                        // "contains" a text, or one of the column's own choices: "is empty", "is a share or a pin".
                        ( filter.empty || 0 < ( filter.choices || [] ).length )
                        &&
                        <Segments
                            value={ draft.choice || ( draft.empty ? 'empty' : 'contains' ) }
                            options={ [
                                { value: 'contains', label: __wprm( 'contains' ) },
                                ...( filter.empty ? [ { value: 'empty', label: __wprm( 'is empty' ) } ] : [] ),
                                ...( filter.choices || [] ).map( ( choice ) => ( { value: choice.value, label: choice.label } ) ),
                            ] }
                            label={ column.label }
                            onChange={ ( mode ) => setDraft( { ...draft, empty: 'empty' === mode, choice: [ 'contains', 'empty' ].includes( mode ) ? '' : mode } ) }
                        />
                    }
                    {
                        ! draft.empty && ! draft.choice
                        &&
                        <input
                            type="text"
                            { ...searchFieldProps }
                            className="wprm-manage-input wprm-manage-input-wide"
                            value={ draft.value }
                            placeholder={ __wprm( 'Contains...' ) }
                            aria-label={ `${ column.label } ${ __wprm( 'contains' ) }` }
                            // An ID takes numbers only (review 7).
                            { ...( column.filterNumeric ? { inputMode: 'numeric', pattern: '[0-9]*' } : {} ) }
                            onChange={ ( event ) => setDraft( { ...draft, value: column.filterNumeric ? event.target.value.replace( /[^0-9]/g, '' ) : event.target.value } ) }
                        />
                    }
                </>
            );
            break;
        case 'custom': {
            // The table's own filter, as it was in the filter row.
            const Component = filter.Component;
            body = (
                <div className="wprm-manage-custom-filter">
                    <Component filter={ draft.value ? { id: column.id, value: draft.value } : undefined } onChange={ ( next ) => setDraft( { value: next } ) } column={ column } />
                </div>
            );
            break;
        }
        default:
            body = null;
    }

    return (
        <div className="wprm-manage-filter-editor" onKeyDown={ onKeyDown }>
            <div className="wprm-manage-filter-editor-title">
                {
                    onBack
                    &&
                    <Tip text={ __wprm( 'Back to the fields' ) }>
                        <button type="button" className="wprm-manage-icon-button wprm-manage-filter-back" aria-label={ __wprm( 'Back to the fields' ) } onClick={ onBack }>
                            <ManageIcon type="chevronLeft" />
                        </button>
                    </Tip>
                }
                <strong>{ column.label }</strong>
                { 'checks' === filter.type && <span className="wprm-manage-muted"> { __wprm( 'missing any of' ) }</span> }
            </div>
            { body }
            <div className="wprm-manage-popover-footer">
                <span className="wprm-manage-muted" aria-live="polite">{ null !== draftCount ? formatCount( draftCount, labels ) : '' }</span>
                { value && <button type="button" className="button button-compact" onClick={ () => onApply( false ) }>{ __wprm( 'Remove' ) }</button> }
                <button type="button" className="button button-primary button-compact" disabled={ incomplete || ( false === draftValue && ! value ) } onClick={ apply }>{ __wprm( 'Done' ) }</button>
            </div>
        </div>
    );
};

/**
 * "+ Filter": pick a field, then fill in its editor (mockup 5, top).
 */
export const AddFilter = ( { columns, oftenFiltered, activeIds, valueFor, onApply, counts, labels, groupsOrder, buttonRef, open, setOpen, preselect } ) => {
    const [ search, setSearch ] = useState( '' );
    const [ group, setGroup ] = useState( null );
    const [ picked, setPicked ] = useState( null );

    useEffect( () => {
        if ( open ) {
            setSearch( '' );
            setGroup( null );
            setPicked( preselect || null );
        }
    }, [ open, preselect ] );

    const filterable = columns.filter( ( column ) => column.filterDef );
    const groups = [];
    filterable.forEach( ( column ) => {
        if ( ! groups.includes( column.group ) ) {
            groups.push( column.group );
        }
    } );
    if ( groupsOrder ) {
        groups.sort( ( a, b ) => groupsOrder.indexOf( a ) - groupsOrder.indexOf( b ) );
    }

    const query = search.trim().toLowerCase();
    // A few words on what the filter does, from the filter or the column (filterHint).
    const describe = ( column ) => column.filterDef.hint || column.filterHint || '';

    const item = ( column ) => (
        <button key={ column.id } type="button" role="menuitem" className="wprm-manage-menu-item" onClick={ () => setPicked( column.id ) }>
            <span className="wprm-manage-menu-item-label">{ column.label }</span>
            { activeIds.includes( column.id ) ? <span className="wprm-manage-menu-item-hint">{ __wprm( 'in use' ) }</span> : ( describe( column ) ? <span className="wprm-manage-menu-item-hint">{ describe( column ) }</span> : null ) }
        </button>
    );

    const pickedColumn = picked ? filterable.find( ( column ) => column.id === picked ) : null;
    const often = ( oftenFiltered || [] ).map( ( id ) => filterable.find( ( column ) => column.id === id ) ).filter( ( column ) => column );
    // A table whose fields are all in one group lists them right away, without the folder.
    const flat = 1 === groups.length && 0 === often.length;
    let content;

    if ( pickedColumn ) {
        // A field that is in use opens with what it filters on now, to change it.
        const current = valueFor ? valueFor( pickedColumn.id ) : false;
        content = (
            <FilterEditor
                key={ pickedColumn.id }
                column={ pickedColumn }
                value={ current || false }
                labels={ labels }
                counts={ counts ? ( values ) => counts( pickedColumn.id, values ) : null }
                onBack={ preselect === pickedColumn.id ? undefined : () => setPicked( null ) }
                onApply={ ( value ) => {
                    setOpen( false );
                    if ( false !== value || current ) {
                        onApply( pickedColumn.id, value );
                    }
                } }
            />
        );
    } else {
        const matches = query ? filterable.filter( ( column ) => column.label.toLowerCase().includes( query ) || `${ column.group }`.toLowerCase().includes( query ) ) : [];
        content = (
            <>
                <SearchInput value={ search } placeholder={ __wprm( 'Filter on...' ) } aria-label={ __wprm( 'Filter on' ) } onChange={ ( event ) => { setSearch( event.target.value ); setGroup( null ); } } />
                <div className="wprm-manage-menu-items wprm-manage-filter-fields" role="menu" aria-label={ __wprm( 'Fields' ) }>
                    {
                        query
                        ?
                        (
                            matches.length
                            ? matches.map( item )
                            : <p className="wprm-manage-muted wprm-manage-menu-empty" role="status">{ __wprm( 'No fields match.' ) }</p>
                        )
                        :
                        (
                            flat
                            ?
                            filterable.map( item )
                            :
                            group
                            ?
                            <>
                                <button type="button" role="menuitem" className="wprm-manage-menu-item" onClick={ () => setGroup( null ) }>
                                    <ManageIcon type="chevronLeft" />
                                    <span className="wprm-manage-menu-item-label">{ __wprm( 'Every field' ) }</span>
                                </button>
                                <div className="wprm-manage-menu-heading" aria-hidden="true">{ group }</div>
                                { filterable.filter( ( column ) => column.group === group ).map( item ) }
                            </>
                            :
                            <>
                                {
                                    0 < often.length
                                    &&
                                    <>
                                        <div className="wprm-manage-menu-heading" aria-hidden="true">{ __wprm( 'Often used' ) }</div>
                                        { often.map( item ) }
                                        <hr className="wprm-manage-menu-separator" />
                                    </>
                                }
                                <div className="wprm-manage-menu-heading" aria-hidden="true">{ __wprm( 'Every field' ) }</div>
                                {
                                    groups.map( ( name ) => (
                                        <button key={ name } type="button" role="menuitem" className="wprm-manage-menu-item" onClick={ () => setGroup( name ) }>
                                            <span className="wprm-manage-menu-item-label">{ name }</span>
                                            <span className="wprm-manage-menu-item-hint">{ filterable.filter( ( column ) => column.group === name ).length }</span>
                                            <ManageIcon type="chevronRight" />
                                        </button>
                                    ) )
                                }
                            </>
                        )
                    }
                </div>
            </>
        );
    }

    return (
        open
        &&
        <Popover
            anchor={ buttonRef }
            onClose={ () => setOpen( false ) }
            label={ pickedColumn ? `${ __wprm( 'Filter on' ) } ${ pickedColumn.label }` : __wprm( 'Add a filter' ) }
            focusKey={ `${ picked || '' }|${ group || '' }` }
            className="wprm-manage-filter-popover"
            width={ pickedColumn ? 340 : 300 }
            onKeyDown={ ( event ) => {
                if ( pickedColumn || ! [ 'ArrowDown', 'ArrowUp' ].includes( event.key ) ) {
                    return;
                }
                const entries = Array.from( event.currentTarget.querySelectorAll( 'input[type="search"], [role="menuitem"]' ) );
                const index = entries.indexOf( document.activeElement );
                const next = entries[ ( index + ( 'ArrowDown' === event.key ? 1 : entries.length - 1 ) ) % entries.length ];
                if ( next ) {
                    event.preventDefault();
                    next.focus();
                }
            } }
        >
            { content }
        </Popover>
    );
};

/**
 * One chip per filter. A chip opens its editor; × removes it. A filter from the link the
 * page was opened with is marked as such.
 */
export const FilterChip = ( { column, value, fixed, onRemove, onApply, counts, labels, termName } ) => {
    const ref = useRef( null );
    const [ open, setOpen ] = useState( false );
    const label = column ? ( column.chipLabel || column.label ) : '';
    const words = column ? describeFilter( column, value, { termName } ) : `${ value }`;
    const canEdit = column && column.filterDef && ! fixed;

    return (
        <span className={ `wprm-manage-chip${ fixed ? ' wprm-manage-chip-fixed' : '' }${ open ? ' wprm-manage-chip-open' : '' }` }>
            <button
                ref={ ref }
                type="button"
                className="wprm-manage-chip-button"
                disabled={ ! canEdit }
                aria-haspopup={ canEdit ? 'dialog' : undefined }
                aria-expanded={ canEdit ? open : undefined }
                onClick={ () => setOpen( ! open ) }
            >
                <b>{ label }</b> { words }
            </button>
            <button type="button" className="wprm-manage-chip-remove" aria-label={ `${ __wprm( 'Remove filter' ) }: ${ label } ${ words }` } onClick={ onRemove }>
                <ManageIcon type="close" size={ 14 } />
            </button>
            {
                open && canEdit
                &&
                <Popover anchor={ ref } onClose={ () => setOpen( false ) } label={ `${ __wprm( 'Filter on' ) } ${ label }` } width={ 340 } className="wprm-manage-filter-popover">
                    <FilterEditor
                        column={ column }
                        value={ value }
                        labels={ labels }
                        counts={ counts ? ( values ) => counts( column.id, values ) : null }
                        onApply={ ( next ) => {
                            setOpen( false );
                            onApply( next );
                        } }
                    />
                </Popover>
            }
        </span>
    );
};
