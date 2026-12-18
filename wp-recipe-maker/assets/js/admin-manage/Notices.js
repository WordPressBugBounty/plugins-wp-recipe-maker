import React, { useEffect, useState } from 'react';

import '../../css/admin/manage/notices.scss';

import Api from 'Shared/Api';
import { __wprm } from 'Shared/Translations';
import ManageIcon from './table/icons';
import Tip from './table/Tip';

const youtubeNotice = 'youtube_metadata_setup';

/**
 * Links a notice can show as buttons: { label, url, primary }. Only http(s) and relative URLs.
 */
const getActions = ( notice ) => {
    if ( ! Array.isArray( notice.actions ) ) {
        return [];
    }

    return notice.actions.filter( ( action ) => action && 'string' === typeof action.label && 'string' === typeof action.url && /^(https?:\/\/|\/(?!\/))/i.test( action.url ) );
};

// A short version is optional. Notices with inline links and no summary always show in full.
const NoticeText = ( { notice } ) => {
    const [ expanded, setExpanded ] = useState( false );
    return (
        <div className="wprm-admin-notice-text">
            <div className="wprm-admin-notice-copy" dangerouslySetInnerHTML={ { __html: expanded || ! notice.summary ? notice.text : notice.summary } } />
            {
                notice.summary &&
                <button type="button" className="button-link" aria-expanded={ expanded } onClick={ () => setExpanded( ! expanded ) }>
                    { expanded ? __wprm( 'Hide details' ) : __wprm( 'Details' ) }
                </button>
            }
        </div>
    );
};

/**
 * Keep short notices on one line. A named dismissal is a choice alongside the actions
 * (like "Keep the current look"). Otherwise use the usual close button.
 *
 * The Manage screen shows all notices. Other screens (dashboard, settings) pass a location and
 * only show the notices that list it in their location.
 *
 * The classes wprm-admin-manage-notices, wprm-admin-notice, wprm-admin-notice-content,
 * wprm-admin-notice-title, wprm-admin-notice-text and wprm-admin-notice-dismiss stay, for
 * code and styles that rely on them.
 */
const Notices = ( { location } ) => {
    const [ dismissed, setDismissed ] = useState( [] );
    const notices = 'undefined' !== typeof wprm_admin_modal && Array.isArray( wprm_admin_modal.notices ) ? wprm_admin_modal.notices : [];
    const shown = notices.filter( ( notice ) => notice && ! notice.dismissed && ! dismissed.includes( notice ) )
        .filter( ( notice ) => ! location || ( Array.isArray( notice.location ) && notice.location.includes( location ) ) );

    const remove = ( notice ) => {
        const row = document.activeElement?.closest( '.wprm-admin-notice' );
        if ( row && row.dataset.notice === notice.id ) {
            const adjacent = row.nextElementSibling || row.previousElementSibling;
            const next = adjacent || row.closest( '#wprm-admin-manage, .wprm-home, .wprm-tools-page' )?.querySelector(
                '#wprm-admin-manage-content button:not(:disabled), .wprm-home-tabs [aria-current], .wprm-home-start button, .wprm-tools-search input'
            );
            next?.focus();
        }
        notice.dismissed = true;
        setDismissed( ( current ) => [ ...current, notice ] );
    };

    // Setup can also finish inside a recipe opened over this page.
    const youtube = shown.find( notice => youtubeNotice === notice.id );
    useEffect( () => {
        if ( ! youtube ) { return; }
        const enabled = () => remove( youtube );
        document.addEventListener( 'wprm:youtube-enabled', enabled );
        return () => document.removeEventListener( 'wprm:youtube-enabled', enabled );
    }, [ youtube ] );

    if ( ! shown.length ) {
        return null;
    }

    const dismiss = async ( notice ) => {
        if ( ! notice.id || await Api.general.dismissNotice( notice.id ) ) {
            remove( notice );
        }
    };

    return (
        <div className="wprm-admin-manage-notices">
            {
                shown.map( ( notice, index ) => {
                    const dismissable = false !== notice.dismissable;
                    const title = notice.title ? `${ notice.title }` : '';
                    const actions = getActions( notice );
                    const choice = actions.length > 0 && notice.dismiss_label;
                    const status = [ 'success', 'error' ].includes( notice.status ) ? notice.status : ( dismissable ? '' : 'warning' );
                    const icon = 'success' === status ? 'check' : ( status ? 'warning' : 'megaphone' );

                    return (
                        <div
                            className={ `wprm-admin-notice${ status ? ' wprm-admin-notice-' + status : '' }${ actions.length ? ' wprm-admin-notice-actionable' : '' }` }
                            role={ 'error' === status ? 'alert' : 'success' === status ? 'status' : 'group' }
                            aria-label={ title || undefined }
                            tabIndex={ -1 }
                            key={ notice.id || index }
                            data-notice={ notice.id || undefined }
                        >
                            <ManageIcon type={ icon } className="wprm-admin-notice-icon" />
                            <div className="wprm-admin-notice-content">
                                { title && <strong className="wprm-admin-notice-title">{ title }</strong> }{ ' ' }
                                <NoticeText notice={ notice } />
                                {
                                    0 < actions.length
                                    &&
                                    <div className="wprm-admin-notice-actions">
                                        {
                                            notice === youtube && wprm_admin_modal.youtube_setup && 'wprm_settings' !== location
                                            ? <button
                                                type="button"
                                                className="button button-secondary button-compact"
                                                aria-haspopup="dialog"
                                                onClick={ () => window.WPRM_Modal.open( 'youtube-setup' ) }
                                            >{ __wprm( 'Set up YouTube details' ) }</button>
                                            : actions.map( ( action, actionIndex ) => (
                                                <a
                                                    key={ actionIndex }
                                                    className={ `button ${ action.primary ? 'button-primary' : 'button-secondary' } button-compact` }
                                                    href={ action.url }
                                                >{ action.label }</a>
                                            ) )
                                        }
                                        {
                                            dismissable && choice
                                            &&
                                            <button
                                                type="button"
                                                className="button button-secondary button-compact"
                                                onClick={ () => dismiss( notice ) }
                                            >{ notice.dismiss_label }</button>
                                        }
                                    </div>
                                }
                            </div>
                            {
                                dismissable && ! choice
                                &&
                                <div className="wprm-admin-notice-dismiss">
                                    <Tip text={ __wprm( 'Dismiss' ) }>
                                        <button
                                            type="button"
                                            className="wprm-manage-icon-button"
                                            aria-label={ title ? `${ __wprm( 'Dismiss' ) }: ${ title }` : __wprm( 'Dismiss this notice' ) }
                                            onClick={ () => dismiss( notice ) }
                                        >
                                            <ManageIcon type="close" />
                                        </button>
                                    </Tip>
                                </div>
                            }
                        </div>
                    );
                } )
            }
        </div>
    );
};

export default Notices;
