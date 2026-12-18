import React, { useEffect, useRef } from 'react';

import { __wprm } from 'Shared/Translations';
import Tooltip from 'Shared/Tooltip';

import { focusTrigger } from './layers';

/**
 * The rail: the editor's table of contents (docs/plans/archive/20.0.0-recipe-modal.md, section 4.3
 * as changed by section 20, items 18 and 32).
 *
 * One list with every section the editor shows, in order. Lists show their count, and a
 * section the recipe doesn't use yet is lighter. A section with something to look at in
 * Checks has a dot (section 20, item 26). On a site that doesn't own every paid
 * feature, one line at the end opens what an upgrade adds.
 *
 * Arrow keys move between entries.
 *
 * Layouts (plan section 14): 'rail' beside the editor on desktops; 'strip' above it on
 * tablets; 'sheet' inside the Sections sheet on phones.
 */
const Rail = ( props ) => {
    const nav = useRef( null );
    const layout = props.layout || 'rail';
    const isStrip = 'strip' === layout;

    // The strip scrolls sideways: keep the active section's chip in view.
    useEffect( () => {
        const active = isStrip && nav.current ? nav.current.querySelector( '.wprm-recipe-editor-rail-entry-active' ) : null;
        if ( active && active.scrollIntoView ) {
            active.scrollIntoView( { block: 'nearest', inline: 'nearest' } );
        }
    }, [ isStrip, props.activeSection ] );

    // Arrow keys move between the rail's main buttons, like a list.
    const onKeyDown = ( event ) => {
        const keys = isStrip ? [ 'ArrowRight', 'ArrowLeft', 'Home', 'End' ] : [ 'ArrowDown', 'ArrowUp', 'Home', 'End' ];
        if ( ! keys.includes( event.key ) ) {
            return;
        }

        // Entries in a collapsed group are hidden and can't take focus.
        const buttons = Array.from( nav.current.querySelectorAll( '[data-rail-entry]' ) ).filter( ( button ) => null !== button.offsetParent );
        const index = buttons.indexOf( event.target );

        if ( -1 === index ) {
            return;
        }

        event.preventDefault();
        let next = index;
        if ( 'ArrowDown' === event.key || 'ArrowRight' === event.key ) { next = Math.min( buttons.length - 1, index + 1 ); }
        if ( 'ArrowUp' === event.key || 'ArrowLeft' === event.key ) { next = Math.max( 0, index - 1 ); }
        if ( 'Home' === event.key ) { next = 0; }
        if ( 'End' === event.key ) { next = buttons.length - 1; }
        buttons[ next ].focus();
    };

    return (
        <nav
            ref={ nav }
            className={ `wprm-recipe-editor-rail wprm-recipe-editor-rail-${ layout }` }
            aria-label={ __wprm( 'Recipe sections' ) }
            onKeyDown={ onKeyDown }
        >
            <ul className="wprm-recipe-editor-rail-group">
                {
                    props.entries.map( ( entry ) => (
                        <RailEntry
                            key={ entry.id }
                            entry={ entry }
                            active={ props.activeSection === entry.id }
                            marked={ ( props.marked || [] ).includes( entry.id ) }
                            onSelect={ () => props.onSelect( entry.id ) }
                        />
                    ) )
                }
            </ul>
            {
                0 < props.upgrades.length
                &&
                <div className="wprm-recipe-editor-rail-upgrades">
                    <button
                        type="button"
                        data-rail-entry
                        className={ `wprm-recipe-editor-rail-upgrade${ props.upgradesOpen ? ' wprm-recipe-editor-rail-upgrade-active' : '' }` }
                        aria-haspopup="dialog"
                        onClick={ ( e ) => { focusTrigger( e ); props.onOpenUpgrades(); } }
                    >
                        <span className="wprm-recipe-editor-rail-upgrade-title">{ __wprm( 'More features with an upgrade' ) }</span>
                        {
                            ! isStrip
                            &&
                            <span className="wprm-recipe-editor-rail-upgrade-examples">
                                { props.upgrades.slice( 0, 3 ).map( ( upgrade ) => upgrade.label ).join( ', ' ) }{ 3 < props.upgrades.length ? '…' : '' }
                            </span>
                        }
                    </button>
                </div>
            }
        </nav>
    );
};

const RailEntry = ( { entry, active, marked, onSelect } ) => (
    <li className="wprm-recipe-editor-rail-item">
        <button
            type="button"
            data-rail-entry
            className={ `wprm-recipe-editor-rail-entry${ active ? ' wprm-recipe-editor-rail-entry-active' : '' }${ entry.empty ? ' wprm-recipe-editor-rail-entry-empty' : '' }` }
            aria-current={ active ? 'true' : undefined }
            onClick={ onSelect }
        >
            <span className="wprm-recipe-editor-rail-label">{ entry.label }</span>
            {
                marked
                &&
                <Tooltip content={ __wprm( 'Something to look at in Checks' ) }><span className="wprm-recipe-editor-rail-mark" role="img" aria-label={ __wprm( 'Something to look at in Checks' ) }></span></Tooltip>
            }
            {
                'number' === typeof entry.count && 0 < entry.count
                &&
                <span className="wprm-recipe-editor-rail-count">{ entry.count }</span>
            }
        </button>
    </li>
);

export default Rail;
