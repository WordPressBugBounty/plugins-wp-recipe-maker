import React, { Component } from 'react';
import { Draggable } from 'react-beautiful-dnd';

import Api from 'Shared/Api';
import Icon from 'Shared/Icon';
import Loader from 'Shared/Loader';
import { validHttpUrl } from 'Shared/links.cjs';
import { __wprm } from 'Shared/Translations';

import RowMenu from '../general/RowMenu';
import FieldRichText from './FieldRichText';

// Space picks up or drops an item, the arrow keys move it.
const handle = (provided, label) => (
    <div
        className="wprm-admin-modal-field-item-handle"
        {...provided.dragHandleProps}
        aria-label={ label }
    ><Icon type="drag" /></div>
);

export default class FieldListItem extends Component {
    constructor(props) {
        super(props);

        const { item, post } = this.props;
        let loading = false;

        if ( 'roundup' === item.type ) {
            if ( ( 'internal' === item.data.type || 'post' === item.data.type ) && ! post ) {
                loading = true;
                this.loadPost( item.data.id );
            }
        }

        this.state = {
            loading,
            postLoadFailed: false,
        };
    }

    loadPost(postId) {
        if ( ! postId || 0 >= postId ) {
            this.setState({ loading: false, postLoadFailed: false });
            return;
        }

        // Only the site's answer that the post doesn't exist makes it "not found". Anything else,
        // like no permission or a failed request, says it couldn't be loaded, and the request's
        // own notice says why.
        Api.utilities.getPostSummary( postId, { returnSuppressedError: true } ).then((data) => {
            if ( data && 'wprm_post_not_found' === data.suppressedErrorCode ) {
                this.setState({
                    loading: false,
                    postLoadFailed: 'not-found',
                }, () => {
                    if ( 'function' === typeof this.props.onLoadPostError ) {
                        this.props.onLoadPostError( postId, 'not-found' );
                    }
                });
            } else if ( data && data.post ) {
                const post = JSON.parse( JSON.stringify( data.post ) );

                // Ensure post has required fields
                if ( post && post.id ) {
                    this.setState({
                        loading: false,
                        postLoadFailed: false,
                    }, () => {
                        this.props.onLoadPost( post );
                    });
                } else {
                    // Invalid post data
                    this.setState({
                        loading: false,
                        postLoadFailed: 'failed',
                    }, () => {
                        if ( 'function' === typeof this.props.onLoadPostError ) {
                            this.props.onLoadPostError( postId, 'failed' );
                        }
                    });
                }
            } else {
                // No permission, a failed request or an invalid response.
                this.setState({
                    loading: false,
                    postLoadFailed: 'failed',
                }, () => {
                    if ( 'function' === typeof this.props.onLoadPostError ) {
                        this.props.onLoadPostError( postId, 'failed' );
                    }
                });
            }
        });
    }

    componentDidUpdate(prevProps) {
        const { item, post } = this.props;
        const prevItem = prevProps.item;
        const prevPost = prevProps.post;

        // Check if we need to load the post (item ID changed or post is missing)
        if ( 'roundup' === item.type && ( 'internal' === item.data.type || 'post' === item.data.type ) ) {
            const itemId = item.data.id;
            const prevItemId = prevItem.data.id;

            // Only load if:
            // 1. Item ID changed and we don't have a post for the new ID, OR
            // 2. Item ID is the same but post was removed (shouldn't happen, but handle it)
            if ( itemId && itemId > 0 ) {
                if ( itemId !== prevItemId ) {
                    // Item ID changed - load new post if we don't have it
                    if ( ! post || post.id !== itemId ) {
                        this.setState({ loading: true, postLoadFailed: false });
                        this.loadPost( itemId );
                    }
                } else if ( ! post && prevPost ) {
                    // Post was removed (unlikely, but handle it)
                    // Don't reload, just clear loading state
                    if ( this.state.loading ) {
                        this.setState({ loading: false });
                    }
                } else if ( ! post && ! this.state.loading && ! this.state.postLoadFailed ) {
                    // Post is missing and we're not already loading - start loading
                    // (Skip if a previous load failed, e.g. deleted post, to avoid an infinite retry loop.)
                    this.setState({ loading: true });
                    this.loadPost( itemId );
                }
            }
        }
    }

    render() {
        const { item, post } = this.props;
        const canEditRecipe = 'roundup' === item.type && item.data && 'internal' === item.data.type && 0 < parseInt( item.data.id ) && ! this.state.loading && ! this.state.postLoadFailed && 'function' === typeof this.props.onEditRecipe;
        let typeLabel = __wprm( 'Text' );

        if ( 'roundup' === item.type ) {
            if ( 'internal' === item.data.type ) {
                typeLabel = __wprm( 'Recipe' );
            } else if ( 'post' === item.data.type ) {
                typeLabel = __wprm( 'Post' );
            } else if ( 'external' === item.data.type ) {
                typeLabel = __wprm( 'External' );
            }
        }

        const { data } = item;
        const { index, missing, number, onEdit, onReplace } = this.props;
        const text = 'text' === item.type;
        const external = 'external' === data.type;
        const image = data.image_url || ( post && post.image_url );
        const custom = ! external && ( data.name || data.summary || data.button || Number( data.image ) || data.image_url || data.credit || ( data.template && 'default' !== data.template ) );
        const website = external && validHttpUrl( data.link ) ? new URL( data.link ) : null;
        const host = website ? website.hostname : data.link;
        let name = data.name || ( post && post.name ) || host || typeLabel;
        if ( 'deleted' === missing || post?.missing || ( ! post && 'not-found' === this.state.postLoadFailed ) ) {
            name = ( data.name ? data.name + ' · ' : '' ) + __wprm( 'Post not found' );
        } else if ( ! post && this.state.postLoadFailed ) {
            name = __wprm( 'Could not load this post' );
        }
        if ( post && post.trashed ) { name += ' (' + __wprm( 'in the trash' ) + ')'; }
        const label = text ? ( new DOMParser().parseFromString( data.text || '', 'text/html' ).body.textContent.replace( /\s+/g, ' ' ).trim().slice( 0, 40 ) || typeLabel ) : name;
        const actions = [
            ...( canEditRecipe && ! missing ? [ { id: 'recipe', label: __wprm( 'Edit original recipe' ), onSelect: this.props.onEditRecipe } ] : [] ),
            ...( ! text && ! missing ? [ { id: 'replace', label: __wprm( 'Replace item' ), onSelect: onReplace } ] : [] ),
            { id: 'insert', label: __wprm( 'Insert items below' ), onSelect: this.props.onAdd },
            { id: 'text', label: __wprm( 'Insert text below' ), onSelect: this.props.onInsertText },
            { id: 'up', label: __wprm( 'Move up' ), onSelect: () => this.props.onMove( -1 ), disabled: 0 === index },
            { id: 'down', label: __wprm( 'Move down' ), onSelect: () => this.props.onMove( 1 ), disabled: this.props.last },
            { id: 'remove', label: __wprm( 'Remove from list' ), onSelect: this.props.onDelete, className: 'wprm-list-warning' },
        ];

        return (
            <Draggable draggableId={ 'item-' + item.uid } index={ index }>
                { provided => (
                    <div className={ 'wprm-admin-modal-field-item wprm-admin-modal-field-item-' + item.type }
                        data-list-index={ index } ref={ provided.innerRef } { ...provided.draggableProps }>
                        { handle( provided, __wprm( 'Move List Item' ) + ': ' + label ) }
                        { text ? (
                            <div className="wprm-admin-modal-field-item-container wprm-list-text">
                                <span className="wprm-admin-modal-field-item-type">{ typeLabel }</span>
                                <FieldRichText
                                    className="wprm-admin-modal-field-item-text"
                                    aria-label={ typeLabel }
                                    toolbar="list"
                                    value={ data.text }
                                    placeholder={ __wprm( 'Write an introduction or add text between recipes…' ) }
                                    onChange={ value => this.props.onChange( { text: value } ) }
                                    key={ this.props.externalUpdate }
                                />
                            </div>
                        ) : (
                            <>
                                <span className="wprm-list-number">{ number || '–' }</span>
                                { image ? <img src={ image } alt="" /> : <span className="wprm-list-no-photo" aria-hidden="true" /> }
                                <div className="wprm-list-description">
                                    { this.state.loading ? <Loader /> :
                                        <button type="button" tabIndex={ -1 } aria-label={ ( missing ? __wprm( 'Replace' ) : __wprm( 'Edit' ) ) + ': ' + name }
                                            className={ 'wprm-admin-modal-field-item-name' + ( missing ? ' wprm-list-warning' : '' ) }
                                            onClick={ missing ? onReplace : onEdit }>{ name }</button>
                                    }
                                    <span>
                                        <span className="wprm-admin-modal-field-item-type">{ typeLabel }</span>
                                        { external ? <> · { website ? <a href={ website.href } target="_blank" rel="noopener noreferrer">{ host } ↗</a> : host }</> : ' #' + data.id }
                                        { !! custom && <span className="wprm-list-custom">{ __wprm( 'Customized' ) }</span> }
                                    </span>
                                </div>
                                <button type="button" className="button-link wprm-list-edit"
                                    aria-label={ ( missing ? __wprm( 'Replace item' ) : __wprm( 'Edit List Item' ) ) + ': ' + name }
                                    onClick={ missing ? onReplace : onEdit }>{ missing ? __wprm( 'Replace' ) : __wprm( 'Edit' ) }</button>
                            </>
                        ) }
                        <RowMenu label={ __wprm( 'Row actions' ) + ': ' + label } items={ actions } />
                    </div>
                ) }
            </Draggable>
        );
    }
}
