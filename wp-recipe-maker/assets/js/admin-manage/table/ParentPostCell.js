import React from 'react';
import he from 'he';

import { __wprm } from 'Shared/Translations';
import ManageIcon from './icons';
import Tip from './Tip';
import { getParentParts } from './combinedColumns';

/**
 * The Parent Post column of the Recipes and Roundup Lists tables: the post's name on the first
 * line, using the whole width of the column, with its status when it isn't published; under it,
 * smaller, the post's ID, its language on a multilingual site (recipes) and the pencil to edit
 * the post, which only shows on hover or keyboard focus and so takes no room from the name.
 *
 * The name links to the post. Cut off with an ellipsis when the column is narrow: the link's text
 * is the whole name for screen readers, and its tooltip says it in full.
 *
 * A post the user can't read says so, with only its ID. A post that no longer exists keeps the ID
 * it stored, as the Parent ID column showed it.
 *
 * @param {Object}  props
 * @param {Object}  props.row       Recipe or list.
 * @param {boolean} props.language  Whether to show the post's language.
 * @param {Object}  props.statuses  Post status names, by status.
 */
const ParentPostCell = ( { row, language = false, statuses = {} } ) => {
    const languages = language && window.wprm_admin_manage && wprm_admin_manage.multilingual ? wprm_admin_manage.multilingual.languages : null;
    const parts = getParentParts( row, languages );

    if ( 'none' === parts.kind ) {
        return <span className="wprm-manage-muted">{ __wprm( 'Not in a post' ) }</span>;
    }

    const parentPost = row.parent_post;
    const viewUrl = 'post' === parts.kind && row.parent_post_url ? he.decode( `${ row.parent_post_url }` ) : false;
    const editUrl = 'post' === parts.kind && row.parent_post_edit_url ? he.decode( `${ row.parent_post_edit_url }` ) : false;
    const status = 'post' === parts.kind && parentPost.post_status && 'publish' !== parentPost.post_status
        ? ( statuses[ parentPost.post_status ] ? he.decode( `${ statuses[ parentPost.post_status ] }` ) : parentPost.post_status )
        : '';

    let name;
    if ( 'hidden' === parts.kind ) {
        name = <em className="wprm-manage-parent-post-name wprm-manage-muted">{ __wprm( 'In a post you cannot view' ) }</em>;
    } else if ( 'missing' === parts.kind ) {
        name = <span className="wprm-manage-parent-post-name wprm-manage-muted">{ __wprm( 'Not in a post' ) }</span>;
    } else if ( viewUrl ) {
        name = (
            <Tip text={ `${ __wprm( 'View Parent Post' ) }: ${ parts.title }` }>
                <a className="wprm-manage-link wprm-manage-parent-post-name" href={ viewUrl } target="_blank" rel="noopener noreferrer">{ parts.title }</a>
            </Tip>
        );
    } else {
        name = (
            <Tip text={ parts.title }>
                <span className="wprm-manage-parent-post-name" tabIndex={ 0 }>{ parts.title }</span>
            </Tip>
        );
    }

    const details = [ parts.id ? `${ __wprm( 'ID' ) } ${ parts.id }` : '', parts.language ].filter( ( detail ) => detail );

    return (
        <span className="wprm-manage-parent-post">
            <span className="wprm-manage-parent-post-line">
                { name }
                { status && <span className="wprm-manage-badge">{ status }</span> }
            </span>
            {
                ( 0 < details.length || editUrl )
                &&
                <span className="wprm-manage-parent-post-details">
                    {
                        details.map( ( detail, index ) => (
                            <span key={ index } className={ 0 === index && parts.id ? 'wprm-manage-parent-post-id' : 'wprm-manage-parent-post-language' }>{ detail }</span>
                        ) )
                    }
                    {
                        editUrl
                        &&
                        <Tip text={ __wprm( 'Edit Parent Post' ) }>
                            <a className="wprm-manage-edit-button wprm-manage-parent-post-edit" href={ editUrl } target="_blank" rel="noopener noreferrer" aria-label={ `${ __wprm( 'Edit Parent Post' ) }: ${ parts.title }` }>
                                <ManageIcon type="edit" size={ 14 } />
                            </a>
                        </Tip>
                    }
                </span>
            }
        </span>
    );
};

export default ParentPostCell;
