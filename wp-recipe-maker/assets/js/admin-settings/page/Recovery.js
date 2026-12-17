import React, { useEffect, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';

import { ageOf, recoveryCopy, recoveryKey, recoveryOffer } from '../model/recovery';
import { sameValue } from '../model/values';
import { usePage } from './context';
import { SECRETS, SITE } from './data';

// The browser's storage, or false when it cannot be used (private mode, blocked, full): the
// feature is then silently off.
const storage = {
    read( key ) {
        try {
            const raw = window.localStorage.getItem( key );
            return raw ? JSON.parse( raw ) : null;
        } catch ( e ) {
            return null;
        }
    },
    write( key, copy ) {
        try {
            if ( copy ) {
                window.localStorage.setItem( key, JSON.stringify( copy ) );
            } else {
                window.localStorage.removeItem( key );
            }
        } catch ( e ) {
            // Full or blocked: no copy, nothing to say.
        }
    },
};

const secret = ( id ) => SECRETS.has( id );

const ageText = ( then ) => {
    const age = ageOf( then, Date.now() );
    if ( 'minutes' === age.unit ) {
        return 1 === age.count ? __wprm( '1 minute ago' ) : __wprm( '%count% minutes ago' ).replace( '%count%', age.count );
    }
    if ( 'hours' === age.unit ) {
        return 1 === age.count ? __wprm( '1 hour ago' ) : __wprm( '%count% hours ago' ).replace( '%count%', age.count );
    }
    return __wprm( 'a moment ago' );
};

/**
 * Unsaved changes kept in the browser (localStorage, per site and user) while there are any, so
 * a crash, an accidental reload or an expired login does not lose them. Only plain unsaved
 * changes are kept: not the ones a Restore or Reset everything put there, never keys. The copy
 * follows the unsaved changes, so it goes on Save (for what was saved), Discard and the last Undo.
 *
 * Opening the page with a copy shows a calm strip above the content: "You have 5 unsaved
 * changes from 10 minutes ago." with "Put back as unsaved" (they become ordinary unsaved
 * changes; nothing is saved) and "Discard".
 */
const Recovery = () => {
    const { settings, included, details } = usePage();
    const { edits, typed, saved, base } = settings.state;
    const key = recoveryKey( SITE );
    const stored = useRef( undefined );
    if ( undefined === stored.current ) {
        stored.current = storage.read( key );
    }

    // What the copy found at load can offer: once, before any change on this page.
    const [ offer, setOffer ] = useState( () => {
        const found = recoveryOffer( stored.current, {
            now: Date.now(),
            saved,
            known: ( id ) => !! details[ id ] && 'setting' === details[ id ].kind && ! details[ id ].fromCatalog,
            included,
            secret,
            same: sameValue,
        } );
        return Object.keys( found.edits ).length ? found : null;
    } );
    const [ announce, setAnnounce ] = useState( '' );
    const strip = useRef( null );

    // Keep the copy in step with the typed unsaved changes (per setting: a Restore or Reset of
    // one setting does not stop the copy of the others); while the strip waits for an answer, its
    // entries stay in it too. Each change keeps the saved value it was made against. A change
    // whose value holds a key staged on the page now is left out.
    useEffect( () => {
        const plain = {};
        const staged = [];
        Object.entries( edits ).forEach( ( [ id, value ] ) => {
            if ( secret( id ) ) {
                staged.push( value );
            } else if ( typed[ id ] ) {
                plain[ id ] = value;
            }
        } );
        const against = ( id ) => {
            if ( Object.prototype.hasOwnProperty.call( base, id ) ) {
                return base[ id ];
            }
            return Object.prototype.hasOwnProperty.call( saved, id ) ? saved[ id ] : null;
        };
        const copy = recoveryCopy( plain, stored.current, { now: Date.now(), secret, base: against, staged, keep: offer ? offer.entries : {} } );
        storage.write( key, copy );
        stored.current = copy;
    }, [ edits, typed, base, offer ] );

    const count = offer ? Object.keys( offer.edits ).length : 0;
    const text = offer
        ? ( 1 === count ? __wprm( 'You have 1 unsaved change from %age%.' ) : __wprm( 'You have %count% unsaved changes from %age%.' ).replace( '%count%', count ) ).replace( '%age%', ageText( offer.newest ) )
        : '';

    // Said once to screen readers, politely, after the page has settled.
    useEffect( () => {
        if ( ! offer ) {
            return undefined;
        }
        const timer = window.setTimeout( () => setAnnounce( text ), 500 );
        return () => window.clearTimeout( timer );
    }, [] );

    const close = () => {
        setOffer( null );
        setAnnounce( '' );
        const main = document.getElementById( 'wprm-sp-main' );
        if ( main && strip.current && strip.current.contains( document.activeElement ) ) {
            main.focus();
        }
    };

    const putBack = () => {
        // A setting changed on the page meanwhile keeps that change. Each change is based on the
        // saved value it was made against, so a save after someone else saved that setting in the
        // meantime opens the conflict window instead of overwriting it.
        const changes = {};
        const against = {};
        Object.entries( offer.edits ).forEach( ( [ id, value ] ) => {
            if ( ! Object.prototype.hasOwnProperty.call( edits, id ) ) {
                changes[ id ] = value;
                against[ id ] = offer.base[ id ];
            }
        } );
        if ( Object.keys( changes ).length ) {
            settings.edit( changes, Object.keys( edits ).length ? undefined : { source: 'page', label: '' }, against );
        }
        close();
    };

    return (
        <>
            <div className="screen-reader-text" aria-live="polite">{ announce }</div>
            {
                offer
                && <div className="wprm-sp-recovery" ref={ strip }>
                    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13 3a9 9 0 0 0-9 9H1l4 4 4-4H6a7 7 0 1 1 2.05 4.95l-1.42 1.42A9 9 0 1 0 13 3zm-1 5v5l4.25 2.52.77-1.28-3.52-2.09V8z" /></svg>
                    <span className="wprm-sp-grow">{ text }</span>
                    <button type="button" className="button button-compact" onClick={ putBack }>{ __wprm( 'Put back as unsaved' ) }</button>
                    <button type="button" className="button-link" onClick={ close }>{ __wprm( 'Discard' ) }</button>
                </div>
            }
        </>
    );
};

export default Recovery;
