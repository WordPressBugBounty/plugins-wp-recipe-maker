import React, { useRef, useState } from 'react';
import he from 'he';
import { __wprm } from 'Shared/Translations';
import { fill } from './shared';

const HELP = 'https://help.bootstrapped.ventures';
const PAGE_SIZE = 5;
let index;

// Use the same live data and product filter as the help site. Load the plugin's
// copy of Pagefind only on submit, never execute a remote script in wp-admin.
const findArticles = async ( query ) => {
    const { createInstance } = await import( /* webpackIgnore: true */ `${ wprm_admin.wprm_url }assets/pagefind/pagefind.js?v=1.5.2` );
    if ( ! index ) {
        index = createInstance( { basePath: HELP + '/pagefind/', baseUrl: HELP, noWorker: true, excerptLength: 24 } );
    }
    const { results } = await index.search( query, { filters: { Plugin: 'WP Recipe Maker' } } );
    return results;
};

const readArticle = async ( result ) => {
    const { url, meta, excerpt } = await result.data();
    const link = new URL( url, HELP );
    if ( link.origin !== HELP || ! link.pathname.startsWith( '/wp-recipe-maker/' ) || ! meta.title ) {
        throw new Error( 'Invalid article' );
    }
    // Pagefind marks matching words. Render the excerpt as plain text.
    return { url: link.href, title: he.decode( meta.title ), text: he.decode( excerpt.replace( /<\/?mark>/gi, '' ) ) };
};

const DocumentationSearch = () => {
    const [ query, setQuery ] = useState( '' );
    const [ results, setResults ] = useState( null );
    const [ busy, setBusy ] = useState( false );
    const [ failed, setFailed ] = useState( false );
    const sequence = useRef( 0 );

    const change = ( value ) => {
        ++sequence.current;
        setQuery( value );
        setResults( null );
        setBusy( false );
        setFailed( false );
    };

    const load = async ( previous ) => {
        const request = ++sequence.current;
        setBusy( true );
        setFailed( false );
        let timeout;
        try {
            const articles = previous ? previous.articles : [];
            const nextPage = async () => {
                const matches = previous ? previous.matches : await findArticles( query.trim() );
                const more = await Promise.all( matches.slice( articles.length, articles.length + PAGE_SIZE ).map( readArticle ) );
                return { matches, articles: articles.concat( more ) };
            };
            const page = await Promise.race( [
                nextPage(),
                new Promise( ( _, reject ) => { timeout = setTimeout( reject, 12000 ); } ),
            ] );
            if ( sequence.current === request ) {
                setResults( page );
            }
        } catch {
            if ( sequence.current === request ) {
                index = null;
                setFailed( true );
            }
        } finally {
            clearTimeout( timeout );
            if ( sequence.current === request ) {
                setBusy( false );
            }
        }
    };

    return (
        <form role="search" className="wprm-help-search" onSubmit={ ( event ) => {
            event.preventDefault();
            if ( ! busy && query.trim() ) load( null );
        } }>
            <label htmlFor="wprm-help-search">{ __wprm( 'Search WP Recipe Maker documentation' ) }</label>
            <input id="wprm-help-search" type="search" value={ query } onChange={ ( event ) => change( event.target.value ) } required pattern=".*\S.*" placeholder={ __wprm( 'Try “nutrition”' ) } />
            <button className="button button-primary wprm-icon-link" type="submit" disabled={ busy }>
                <span className="dashicons dashicons-search" aria-hidden="true" />
                { __wprm( 'Search' ) }
            </button>
            <div className="wprm-help-results">
                <div role="status">
                    { busy && __wprm( 'Searching…' ) }
                    { failed && <>{ __wprm( 'Could not load the results.' ) } <a href={ HELP + '/wp-recipe-maker/?q=' + encodeURIComponent( query.trim() ) } target="_blank" rel="noopener noreferrer">{ __wprm( 'Search on the help site' ) }</a></> }
                    { ! busy && ! failed && results && ( results.matches.length
                        ? fill( __wprm( 'Matching articles (%count%)' ), { count: results.matches.length } )
                        : __wprm( 'No articles found. Try a different search term.' ) ) }
                </div>
                { results && results.articles.length > 0 && <>
                    <ul>
                        { results.articles.map( ( article ) => (
                            <li key={ article.url }>
                                <a className="wprm-icon-link" href={ article.url } target="_blank" rel="noopener noreferrer">
                                    { article.title }
                                    <span className="dashicons dashicons-external" aria-hidden="true" />
                                    <span className="screen-reader-text">{ __wprm( '(opens in a new tab)' ) }</span>
                                </a>
                                <p>{ article.text }</p>
                            </li>
                        ) ) }
                    </ul>
                    { results.matches.length > results.articles.length && <button className="button" type="button" disabled={ busy } onClick={ () => load( results ) }>{ __wprm( 'Load more results' ) }</button> }
                </> }
            </div>
        </form>
    );
};

export default DocumentationSearch;
