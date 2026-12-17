import React from 'react';

import { __wprm } from 'Shared/Translations';

import { usePage } from './context';
import { shownSearch } from './search-shown';
import Row from './Row';
import { LockText, WaitsFor } from './Section';
import IconAction from './IconAction';

const MOST = 60;

const CONTROLS = 'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])';

/**
 * Where Enter (and Tab, Arrow Down) from the search field goes: the first result that is shown,
 * the lead line, a row or a line of the other results, in the order they are on the page. For a
 * row its control; for a panel of its own (a special row), its first control or link. A row with
 * nothing to operate takes focus itself: a control locked for a higher edition stays disabled,
 * a locked panel or a line of information has no control at all. Shift+Tab from there goes back
 * to search.
 *
 * @param {Element|null} results The results element.
 * @return {Element|null}
 */
export const firstResultTarget = ( results ) => {
    const item = results ? results.querySelector( '.wprm-sp-result-lead .wprm-sp-list-item, .wprm-sp-result-rows .wprm-sp-row, .wprm-sp-result-group .wprm-sp-list-item' ) : null;
    if ( ! item ) {
        return null;
    }
    if ( item.classList.contains( 'wprm-sp-row' ) ) {
        const control = item.querySelector( `.wprm-sp-row-control :is(${ CONTROLS })` );
        if ( control ) {
            return control;
        }
        const inside = item.classList.contains( 'wprm-sp-row-special' ) ? item.querySelector( `${ CONTROLS }, a[href]` ) : null;
        if ( inside ) {
            return inside;
        }
        return item.hasAttribute( 'tabindex' ) ? item : item.querySelector( `${ CONTROLS }, a[href]` );
    }
    return item.querySelector( `a[href], ${ CONTROLS }` );
};

/**
 * Above a setting that does nothing right now: what it waits for, with a link to that switch,
 * and that a change waits too (C7). The setting stays changeable.
 *
 * @param {Object} state From rowState().
 * @return {Node|null}
 */
const waitingNote = ( state ) => {
    if ( state.lock ) {
        return <div className="wprm-sp-row-waits"><LockText lock={ state.lock } /></div>;
    }
    if ( 'waiting' !== state.state ) {
        return null;
    }
    return (
        <div className="wprm-sp-row-waits">
            <WaitsFor unmet={ [ ...state.sectionUnmet, ...state.unmet ] } />
            { ' ' }
            { __wprm( 'You can change it now; the change has no effect until then.' ) }
        </div>
    );
};

/**
 * Search results (pick 6B): the real rows, changeable in place, grouped by chapter and section;
 * then chapters, things on this page and other screens.
 */
const SearchResults = () => {
    const { query, setQuery, index, built, values, navigate } = usePage();

    // The matches, the place named exactly by the query (the lead, on a line of its own), and
    // the real rows without the ones hidden by the template mode (search-shown.js).
    const { lead, groups, others, count } = shownSearch( index, query, built, values );

    let shown = 0;
    const visibleGroups = [];
    groups.forEach( ( group ) => {
        if ( shown >= MOST ) {
            return;
        }
        const rows = group.rows.slice( 0, MOST - shown );
        shown += rows.length;
        visibleGroups.push( { ...group, rows } );
    } );
    const total = groups.reduce( ( count, group ) => count + group.rows.length, 0 );

    // A chapter, a thing on this page or another screen, as one line with a link.
    const otherItem = ( entry ) => {
        if ( 'elsewhere' === entry.type ) {
            return (
                <li key={ `elsewhere-${ entry.id }` } className="wprm-sp-list-item">
                    <div className="wprm-sp-grow">
                        <strong>{ entry.item.name }</strong>
                        <div className="wprm-sp-muted">{ entry.item.description }</div>
                    </div>
                    { entry.item.url && <a href={ entry.item.url }>{ __wprm( 'Open %where%' ).replace( '%where%', entry.item.where ) }</a> }
                </li>
            );
        }
        if ( 'chapter' === entry.type ) {
            const chapter = built.chapters[ entry.chapter ];
            return (
                <li key={ `chapter-${ entry.id }` } className="wprm-sp-list-item">
                    <div className="wprm-sp-grow">
                        <strong>{ chapter.name }</strong>
                        <div className="wprm-sp-muted">{ chapter.description }</div>
                    </div>
                    <button type="button" className="button-link" onClick={ () => navigate( { view: 'chapter', chapter: chapter.slug } ) }>{ __wprm( 'Open chapter' ) }</button>
                </li>
            );
        }
        return (
            <li key={ `thing-${ entry.id }` } className="wprm-sp-list-item">
                <div className="wprm-sp-grow">
                    <strong>{ entry.label }</strong>
                    <div className="wprm-sp-muted">{ entry.description }</div>
                </div>
                <button type="button" className="button-link" onClick={ () => navigate( entry.chapter ? { view: 'chapter', chapter: entry.chapter, tab: entry.tab } : { view: 'defaults' } ) }>{ __wprm( 'Open' ) }</button>
            </li>
        );
    };

    const onKeyDown = ( e ) => {
        // Shift+Tab from the first result goes back to the search field, which Tab came from.
        if ( 'Tab' === e.key && e.shiftKey ) {
            const first = firstResultTarget( e.currentTarget );
            const input = document.getElementById( 'wprm-sp-search-input' );
            if ( first && first === e.target && input ) {
                e.preventDefault();
                input.focus();
            }
            return;
        }
        if ( 'Escape' === e.key && ! e.defaultPrevented ) {
            e.preventDefault();
            const input = document.getElementById( 'wprm-sp-search-input' );
            if ( input ) {
                input.focus();
            }
        }
    };

    return (
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
        <article className="wprm-sp-results" aria-labelledby="wprm-sp-results-title" onKeyDown={ onKeyDown }>
            <h2 id="wprm-sp-results-title">{ __wprm( 'Results for “%query%”' ).replace( '%query%', query.trim() ) }</h2>
            {
                0 < count
                && <p className="wprm-sp-results-hint">{ __wprm( 'Press Enter to go to the first result, Escape to clear the search.' ) }</p>
            }
            {
                ! count
                && <p className="wprm-sp-muted">{ __wprm( 'No setting matches these words. Try fewer words, or another word for the same thing.' ) }</p>
            }
            {
                lead
                && <section className="wprm-sp-result-group wprm-sp-result-lead" aria-labelledby="wprm-sp-results-lead">
                    <div className="wprm-sp-result-head"><span id="wprm-sp-results-lead">{ __wprm( 'Best match' ) }</span></div>
                    <ul className="wprm-sp-card wprm-sp-list">{ otherItem( lead ) }</ul>
                </section>
            }
            {
                visibleGroups.map( ( group ) => (
                    <section className="wprm-sp-result-group" key={ group.key } aria-label={ `${ group.chapter.name }${ group.section.name ? ` › ${ group.section.name }` : '' }` }>
                        <div className="wprm-sp-result-head">
                            <span>
                                { group.chapter.name }
                                { group.section.name && <> › { group.section.name }</> }
                                { ! group.chapter.available && <span className="wprm-sp-tag wprm-sp-tag-quiet">{ __wprm( 'With an upgrade' ) }</span> }
                            </span>
                            <span className="wprm-sp-icon-actions">
                                <IconAction
                                    icon="open"
                                    href={ `#${ group.chapter.slug }/${ group.section.id }` }
                                    onClick={ () => setQuery( '' ) }
                                    hint={ __wprm( 'Open chapter' ) }
                                    label={ __wprm( 'Open the %chapter% chapter' ).replace( '%chapter%', group.chapter.name ) }
                                />
                            </span>
                        </div>
                        <div className="wprm-sp-card wprm-sp-result-rows">
                            { group.rows.map( ( { row, state } ) => <Row key={ row.key } row={ row } state={ state } scope="search-" note={ waitingNote( state ) } editionShown={ state.lock ? state.lock.edition : false } /> ) }
                        </div>
                    </section>
                ) )
            }
            {
                total > shown
                && <p className="wprm-sp-muted">{ __wprm( '%count% more settings match. Add a word to see fewer.' ).replace( '%count%', total - shown ) }</p>
            }
            {
                0 < others.length
                && <section className="wprm-sp-result-group" aria-labelledby="wprm-sp-results-other">
                    <div className="wprm-sp-result-head"><span id="wprm-sp-results-other">{ __wprm( 'Chapters, tools and other screens' ) }</span></div>
                    <ul className="wprm-sp-card wprm-sp-list">
                        {
                            others.map( otherItem )
                        }
                    </ul>
                </section>
            }
        </article>
    );
};

export default SearchResults;
