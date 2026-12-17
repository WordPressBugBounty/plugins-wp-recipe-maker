import React, { forwardRef, useEffect, useRef, useState } from 'react';
import Api from 'Shared/Api';
import Icon from 'Shared/Icon';
import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import '../../../../css/admin/modal/recipe/shared-recipe.scss';

/**
 * Look up the posts a recipe is embedded in, once per recipe and containing post.
 *
 * The result belongs to an editor session, not recipe data, history or local backups.
 *
 * @param {number} recipeId      Recipe being edited, 0 while loading or for a new recipe.
 * @param {number} currentPostId Post the editor was opened from, 0 when there is none.
 * @return {Object|null} The usage when the recipe is in two or more posts, otherwise null.
 */
export function useSharedRecipeUsage( recipeId, currentPostId = 0 ) {
    const [ result, setResult ] = useState( null );
    useEffect( () => {
        setResult( null );
        if ( ! recipeId || ! Api.modal || ! Api.modal.getRecipeUsage ) { return undefined; }
        let active = true;
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        Api.modal.getRecipeUsage( recipeId, currentPostId, controller ? { signal: controller.signal } : {} ).then( ( data ) => {
            if ( active && data && Array.isArray( data.posts ) ) { setResult( { ...data, recipeId, currentPostId } ); }
        } ).catch( () => {} );
        return () => { active = false; if ( controller ) { controller.abort(); } };
    }, [ recipeId, currentPostId ] );

    if ( ! result || result.recipeId !== recipeId || result.currentPostId !== currentPostId || result.count < 2 ) { return null; }
    return result;
}

/**
 * Whether the notice or only its label shows. A dismissed notice stays a label until the
 * recipe is found in more posts than when it was dismissed: then it is new to the user.
 *
 * @param {Object}   options
 * @param {Object}   options.usage           Result of useSharedRecipeUsage().
 * @param {Object}   options.dismissedCounts Dismissed notices, from the user's preferences.
 * @param {Function} options.getKey          Key of a recipe in dismissedCounts.
 * @param {Function} options.onDismiss       Stores a dismissal: ( recipeId, count ).
 * @return {Object} { collapsed, reopened, dismiss, reopen, labelRef, noticeRef }
 */
export function useSharedRecipeNoticeState( { usage, dismissedCounts, getKey, onDismiss } ) {
    // A choice made in this editor, for the recipe it was made for.
    const [ choice, setChoice ] = useState( null );
    const [ focusTarget, setFocusTarget ] = useState( null );
    const labelRef = useRef( null );
    const noticeRef = useRef( null );

    const dismissedAt = usage ? parseInt( ( dismissedCounts || {} )[ getKey( usage.recipeId ) ], 10 ) || 0 : 0;
    const collapsed = !! usage && ( choice && choice.recipeId === usage.recipeId ? choice.collapsed : dismissedAt >= usage.count );

    // Focus follows the swap, so keyboard users don't land on the top of the page.
    useEffect( () => {
        if ( ! focusTarget ) { return; }
        const element = 'label' === focusTarget ? labelRef.current : noticeRef.current;
        if ( element ) { element.focus(); }
        setFocusTarget( null );
    }, [ focusTarget ] );

    const dismiss = () => {
        if ( ! usage ) { return; }
        setChoice( { recipeId: usage.recipeId, collapsed: true } );
        setFocusTarget( 'label' );
        onDismiss( usage.recipeId, usage.count );
    };
    const reopen = () => {
        if ( ! usage ) { return; }
        setChoice( { recipeId: usage.recipeId, collapsed: false } );
        setFocusTarget( 'notice' );
    };

    const reopened = !! usage && !! choice && choice.recipeId === usage.recipeId && ! choice.collapsed;

    return { collapsed, reopened, dismiss, reopen, labelRef, noticeRef };
}

/**
 * What stays of a dismissed notice: a label after the recipe's name that opens it again.
 */
export const SharedRecipeLabel = forwardRef( ( { usage, onOpen }, ref ) => (
    <button
        ref={ ref }
        type="button"
        className="wprm-recipe-shared-chip"
        onClick={ onOpen }
        title={ __wprm( 'Saving changes updates this recipe everywhere it is embedded.' ) }
    >{ formatText( __wprm( 'Shared in %count% posts' ), { count: usage.count } ) }</button>
) );

/**
 * Warns that saving changes a recipe embedded in more than one post.
 *
 * Mounted per recipe (keyed by the shell), so the open details start closed for each one.
 *
 * @param {Object}   props
 * @param {Object}   props.usage         Result of useSharedRecipeUsage().
 * @param {number}   props.currentPostId Post the editor was opened from, 0 when there is none.
 * @param {boolean}  props.premium       Whether Clone Recipe is available.
 * @param {boolean}  props.showPosts     Start with the list of posts open.
 * @param {Function} props.onDismiss     Hides the notice until the recipe is in more posts.
 */
const SharedRecipeNotice = forwardRef( ( { usage, currentPostId = 0, premium = false, showPosts = false, onDismiss }, ref ) => {
    const [ expanded, setExpanded ] = useState( !! showPosts );
    const [ help, setHelp ] = useState( false );

    if ( ! usage ) { return null; }
    return (
        <aside ref={ ref } tabIndex={ -1 } className="wprm-recipe-shared-notice" aria-label={ __wprm( 'Shared recipe' ) }>
            <div className="wprm-recipe-shared-body">
                <div aria-live="polite">
                    <strong>{ __wprm( 'This recipe is shared.' ) }</strong>{ ' ' }
                    { __wprm( 'Saving changes updates this recipe everywhere it is embedded.' ) }
                    { !! currentPostId && ` ${ __wprm( 'This also affects published posts before you update this post.' ) }` }
                </div>
                <div className="wprm-recipe-shared-actions">
                    <button type="button" aria-expanded={ expanded } onClick={ () => setExpanded( ! expanded ) }>
                        { formatText( __wprm( 'View detected posts (%count%)' ), { count: usage.count } ) }
                    </button>
                    <button type="button" aria-expanded={ help } onClick={ () => setHelp( ! help ) }>{ __wprm( 'Need an independent version?' ) }</button>
                </div>
                { expanded && <div className="wprm-recipe-shared-posts">
                    <ul>{ usage.posts.map( ( post ) => <li key={ post.id }>
                        <a href={ post.url || undefined } target="_blank" rel="noopener noreferrer">{ post.title || formatText( __wprm( 'Post #%id%' ), { id: post.id } ) }</a>
                        { ' — ' }{ post.status }{ post.current && ` (${ __wprm( 'this post' ) })` }{ post.unsaved && ` — ${ __wprm( 'added in this editor' ) }` }
                    </li> ) }</ul>
                    { usage.has_hidden && <p>{ __wprm( 'Some post details are unavailable with your permissions.' ) }</p> }
                    <p>{ __wprm( 'Detected uses may not include every page builder or dynamically added recipe.' ) }</p>
                    { usage.limited && <p>{ __wprm( 'The lookup reached its limit. There may be more posts.' ) }</p> }
                </div> }
                { help && <p className="wprm-recipe-shared-help">{ premium
                    ? __wprm( 'To change only this version, use Clone Recipe in WP Recipe Maker → Manage, then replace the recipe block or shortcode in this post with the new copy. Cloning alone does not replace it. Close without saving if you want to keep the shared recipe unchanged.' )
                    : __wprm( 'To change only this version, create a separate recipe and replace the recipe block or shortcode in this post with it. Close without saving if you want to keep the shared recipe unchanged.' )
                }</p> }
            </div>
            {
                onDismiss
                &&
                <button type="button" className="wprm-recipe-shared-dismiss" onClick={ onDismiss } aria-label={ __wprm( 'Dismiss this notice' ) }>
                    <Icon type="close" color="currentColor" />
                </button>
            }
        </aside>
    );
} );

export default SharedRecipeNotice;
