import React, { useEffect, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';

import { differentFromDefaults, supportText, resetEdits } from '../model/tools';
import { formatValue, sameValue } from '../model/values';
import { usePage } from './context';
import { ADDONS, DEFAULTS, SECRETS, SITE } from './data';
import { copyText } from './Row';
import Swatch from './Swatch';
import IconAction from './IconAction';

/**
 * "Different from defaults" (section 3.9): every saved setting that is not at its default, per
 * chapter, with Reset per setting and per chapter (as unsaved changes) and "Copy for support".
 */
const DefaultsView = () => {
    const { built, saved, edits, settings, navigate } = usePage();
    const [ copied, setCopied ] = useState( false );
    const heading = useRef( null );

    useEffect( () => {
        window.scrollTo( 0, 0 );
        if ( heading.current ) {
            heading.current.focus( { preventScroll: true } );
        }
    }, [] );

    const chapters = [ ...built.headings.flatMap( ( heading ) => heading.chapters ), ...built.addOns, ...built.upgrade ];
    const groups = differentFromDefaults( chapters, saved, DEFAULTS, { secrets: SECRETS, addons: ADDONS, gates: built.gates } );
    const count = groups.reduce( ( total, group ) => total + group.rows.filter( ( item ) => ! item.inactive ).length, 0 );
    const inactiveCount = groups.reduce( ( total, group ) => total + group.rows.filter( ( item ) => item.inactive ).length, 0 );

    const copy = () => {
        const text = supportText( groups, {
            title: __wprm( 'WP Recipe Maker settings that differ from the defaults' ),
            site: SITE.url,
            version: [ SITE.version, SITE.premium_version ? `Premium ${ SITE.premium_version }` : '' ].filter( Boolean ).join( ' · ' ),
        } );
        copyText( text ).then( () => {
            setCopied( true );
            window.setTimeout( () => setCopied( false ), 3000 );
        } );
    };

    return (
        <article className="wprm-sp-defaults" aria-labelledby="wprm-sp-defaults-title">
            <div className="wprm-sp-chapter-head">
                <h2 id="wprm-sp-defaults-title" ref={ heading } tabIndex={ -1 }>{ __wprm( 'Different from defaults' ) }</h2>
                {
                    0 < count
                    && <button type="button" className="button button-compact" onClick={ copy }>
                        { copied ? __wprm( 'Copied' ) : __wprm( 'Copy for support' ) }
                    </button>
                }
            </div>
            <p className="wprm-sp-chapter-description">
                {
                    0 === count
                    ? __wprm( 'Every setting is at its default, as WP Recipe Maker ships it.' )
                    : ( 1 === count ? __wprm( '1 setting on this site is not at its default. Everything else is as WP Recipe Maker ships it.' ) : __wprm( '%count% settings on this site are not at their default. Everything else is as WP Recipe Maker ships it.' ).replace( '%count%', count ) )
                }
                { ' ' }
                {
                    0 < inactiveCount
                    && <>{ 1 === inactiveCount ? __wprm( '1 more is kept from before but not active on this edition.' ) : __wprm( '%count% more are kept from before but not active on this edition.' ).replace( '%count%', inactiveCount ) }{ ' ' }</>
                }
                { __wprm( 'Keys and license details are left out.' ) }
            </p>
            <span className="screen-reader-text" aria-live="polite">{ copied ? __wprm( 'Copied for support.' ) : '' }</span>
            {
                groups.map( ( group ) => {
                    const active = group.rows.filter( ( item ) => ! item.inactive );
                    const reset = resetEdits( active.map( ( item ) => item.row ), DEFAULTS );
                    const pending = active.filter( ( item ) => ! Object.prototype.hasOwnProperty.call( edits, item.row.id ) || ! sameValue( edits[ item.row.id ], DEFAULTS[ item.row.id ] ) ).length;
                    return (
                        <section className="wprm-sp-defaults-group" key={ group.chapter.slug } aria-labelledby={ `wprm-sp-defaults-${ group.chapter.slug }` }>
                            <div className="wprm-sp-result-head">
                                <span id={ `wprm-sp-defaults-${ group.chapter.slug }` }>{ group.chapter.name } <span className="wprm-sp-count">{ group.rows.length }</span></span>
                                <span className="wprm-sp-icon-actions">
                                    <IconAction
                                        icon="open"
                                        href={ `#${ group.chapter.slug }` }
                                        hint={ __wprm( 'Open chapter' ) }
                                        label={ __wprm( 'Open the %chapter% chapter' ).replace( '%chapter%', group.chapter.name ) }
                                    />
                                    {
                                        0 < pending
                                        && <IconAction
                                            icon="reset"
                                            hint={ 1 === active.length ? __wprm( 'Reset this one to its default' ) : __wprm( 'Reset these %count% to their defaults' ).replace( '%count%', active.length ) }
                                            label={ ( 1 === active.length ? __wprm( 'Reset the setting in %chapter% to its default' ) : __wprm( 'Reset the %count% settings in %chapter% to their defaults' ).replace( '%count%', active.length ) ).replace( '%chapter%', group.chapter.name ) }
                                            onClick={ () => settings.edit( reset, { source: 'reset', label: __wprm( 'Reset %chapter% to the defaults' ).replace( '%chapter%', group.chapter.name ) } ) }
                                        />
                                    }
                                </span>
                            </div>
                            <table className="wprm-sp-table">
                                <thead>
                                    <tr>
                                        <th scope="col">{ __wprm( 'Setting' ) }</th>
                                        <th scope="col">{ __wprm( 'Default' ) }</th>
                                        <th scope="col">{ __wprm( 'This site' ) }</th>
                                        <th scope="col" className="wprm-sp-table-action"><span className="screen-reader-text">{ __wprm( 'Actions' ) }</span></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {
                                        group.rows.map( ( item ) => {
                                            const edited = Object.prototype.hasOwnProperty.call( edits, item.row.id );
                                            const section = group.chapter.sections.find( ( s ) => s.id === item.row.section );
                                            return (
                                                <tr key={ item.row.id }>
                                                    <th scope="row">
                                                        <button type="button" className="button-link wprm-sp-table-name" onClick={ () => navigate( { view: 'chapter', chapter: group.chapter.slug, setting: item.row.id } ) }>{ item.row.name || item.row.id }</button>
                                                        { section && section.name && <span className="wprm-sp-muted"> { section.name }</span> }
                                                    </th>
                                                    <td data-label={ __wprm( 'Default' ) }><Swatch row={ item.row } value={ item.default } />{ formatValue( item.row, item.default, { max: 50 } ) }</td>
                                                    <td data-label={ __wprm( 'This site' ) }>
                                                        <Swatch row={ item.row } value={ item.value } />{ formatValue( item.row, item.value, { max: 50 } ) }
                                                        {
                                                            edited
                                                            && <div className="wprm-sp-row-saved">{ __wprm( 'Unsaved: %value%' ).replace( '%value%', formatValue( item.row, edits[ item.row.id ], { max: 40 } ) ) }</div>
                                                        }
                                                    </td>
                                                    <td className="wprm-sp-table-action">
                                                        {
                                                            item.inactive
                                                            ? <span className="wprm-sp-muted">{ __wprm( 'Kept, not active on this edition' ) }</span>
                                                            : edited
                                                            ? <IconAction
                                                                icon="undo"
                                                                hint={ __wprm( 'Undo the unsaved change' ) }
                                                                label={ __wprm( 'Undo the change to %name%' ).replace( '%name%', item.row.name || item.row.id ) }
                                                                onClick={ () => settings.undo( [ item.row.id ] ) }
                                                            />
                                                            : <IconAction
                                                                icon="reset"
                                                                hint={ __wprm( 'Reset to the default' ) }
                                                                label={ __wprm( 'Reset %name% to its default' ).replace( '%name%', item.row.name || item.row.id ) }
                                                                onClick={ () => settings.edit( { [ item.row.id ]: DEFAULTS[ item.row.id ] } ) }
                                                            />
                                                        }
                                                    </td>
                                                </tr>
                                            );
                                        } )
                                    }
                                </tbody>
                            </table>
                        </section>
                    );
                } )
            }
        </article>
    );
};

export default DefaultsView;
