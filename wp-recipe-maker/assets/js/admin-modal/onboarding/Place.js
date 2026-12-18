import React, { Component } from 'react';

import '../../../css/admin/modal/onboarding.scss';

import Api from 'Shared/Api';
import { __wprm } from 'Shared/Translations';
import DialogContents from '../general/DialogContents';

const fill = ( text, values ) => text.replace( /%([a-z]+)%/g, ( match, key ) => ( values.hasOwnProperty( key ) ? values[ key ] : match ) );

/**
 * An id for one placement: the place route makes one draft post per id, so sending the same
 * request again (after a lost answer) never makes a second post.
 *
 * @return {string}
 */
const newRequestId = () => {
    if ( window.crypto && 'function' === typeof window.crypto.randomUUID ) {
        return window.crypto.randomUUID();
    }
    return `p${ Date.now().toString( 36 ) }-${ Math.random().toString( 36 ).slice( 2, 12 ) }`;
};

/**
 * Words for the editor in use (WPRM_Onboarding::get_editor()): how the recipe ends up in the post.
 *
 * @param {Object} editor { editor: 'block'|'classic', builder: ''|'elementor'|'divi'|'other' }.
 * @return {string}
 */
export const editorSentence = ( editor ) => {
    const { builder } = editor || {};

    if ( 'elementor' === builder ) {
        return __wprm( 'You use Elementor. The recipe is added to the post\'s content; in Elementor, the WP Recipe Maker widget shows it.' );
    }
    if ( 'divi' === builder ) {
        return __wprm( 'You use Divi. The recipe is added to the post\'s content; in Divi, the WP Recipe Maker module shows it.' );
    }
    if ( 'other' === builder ) {
        return __wprm( 'You use a page builder. The recipe is added to the post\'s content, where your builder shows the text of the post.' );
    }
    if ( editor && 'classic' === editor.editor ) {
        return __wprm( 'You use the Classic editor. The recipe is added as a recipe box you can move around in the post.' );
    }
    return __wprm( 'You use the block editor. The recipe is added as a "WPRM Recipe" block.' );
};

/**
 * "Where does this recipe go?" (mockup c2b, docs/plans/archive/20.0.0-onboarding.md 2.4): a new draft
 * post, a post the person already wrote, or not now. Opens by itself only in the guided start;
 * later from "Not in a post yet · Add to a post" in the editor and on Home.
 *
 * Args:
 * - `recipe`: { id, name, image_url }.
 * - `guided`: part of the guided start (the button texts and "Not now" lead on to the next step).
 * - `onPlaced( result )`: after the post was made or changed, with the place route's answer
 *   { status: 'placed'|'pending', pendingReason, already, postId, title, postStatus, editUrl,
 *   previewUrl, version, parentPost }. A pending answer is explained in the window first.
 * - `onNotNow()`: "Not now" was chosen.
 */
export default class Place extends Component {
    static dialogFrame = { size: 'wide' };

    constructor( props ) {
        super( props );

        const args = props.args || {};
        const recipe = args.recipe || {};
        const onboarding = wprm_admin.onboarding || {};

        this.canCreatePosts = false !== onboarding.canCreatePosts;
        this.requestId = newRequestId();
        this.state = {
            destination: this.canCreatePosts ? 'new' : 'existing',
            title: recipe.name || '',
            search: '',
            posts: [],
            related: 0,
            more: false,
            page: 1,
            parent: null,
            postId: 0,
            searching: true,
            busy: false,
            error: '',
            pending: null,
        };

        this.searchTimer = null;
        this.searchController = null;
        this.firstField = React.createRef();
        this.place = this.place.bind( this );
        this.close = this.close.bind( this );
    }

    componentDidMount() {
        this.search( '' );
        if ( this.firstField.current ) {
            this.firstField.current.focus();
        }
    }

    componentWillUnmount() {
        clearTimeout( this.searchTimer );
        if ( this.searchController ) {
            this.searchController.abort();
        }
    }

    search( search, page = 1 ) {
        const recipe = ( this.props.args || {} ).recipe || {};

        clearTimeout( this.searchTimer );
        this.searchTimer = setTimeout( () => {
            if ( this.searchController ) {
                this.searchController.abort();
            }
            this.searchController = 'undefined' !== typeof AbortController ? new AbortController() : null;

            this.setState( { searching: true } );
            Api.onboarding.searchPosts( search, recipe.id, this.searchController ? this.searchController.signal : undefined, page ).then( ( data ) => {
                if ( ! data ) {
                    this.setState( { searching: false } );
                    return;
                }
                this.setState( ( state ) => {
                    const posts = 1 === page ? ( data.posts || [] ) : [ ...state.posts, ...( data.posts || [] ).filter( ( post ) => ! state.posts.find( ( known ) => known.id === post.id ) ) ];
                    return {
                        searching: false,
                        posts,
                        page,
                        more: !! data.more,
                        related: 1 === page ? ( data.related || 0 ) : state.related,
                        parent: 1 === page && '' === search ? ( data.parent || null ) : state.parent,
                        // The related post is picked for "A post you already wrote" until another is.
                        postId: state.postId || data.related || 0,
                    };
                } );
            } );
        }, search && 1 === page ? 300 : 0 );
    }

    close() {
        if ( ! this.state.busy ) {
            this.props.maybeCloseModal();
        }
    }

    place() {
        const args = this.props.args || {};
        const recipe = args.recipe || {};
        const { destination, title, postId, pending } = this.state;

        if ( this.state.busy ) {
            return;
        }

        // A pending answer was explained: go on.
        if ( pending ) {
            this.props.maybeCloseModal();
            if ( 'function' === typeof args.onPlaced ) {
                args.onPlaced( pending );
            }
            return;
        }

        if ( 'later' === destination ) {
            this.props.maybeCloseModal();
            if ( 'function' === typeof args.onNotNow ) {
                args.onNotNow();
            }
            return;
        }

        if ( 'existing' === destination && ! postId ) {
            this.setState( { error: __wprm( 'Choose a post first.' ) } );
            return;
        }

        this.setState( { busy: true, error: '' } );
        Api.onboarding.place( {
            recipeId: recipe.id,
            destination,
            title,
            postId,
            requestId: this.requestId,
        }, {
            // The failure is shown in this window: the recipe stays saved.
            onFailure: ( failure ) => {
                let message = failure && failure.serverMessage ? failure.serverMessage : '';
                if ( ! message ) {
                    // No answer: the post may or may not have been made. Trying again uses the
                    // same request id, so it never makes a second post.
                    message = 'new' === destination
                        ? __wprm( 'Your site did not answer, so we do not know if the post was made. Try again: it will not make a second post.' )
                        : __wprm( 'Your site did not answer. Try again: the recipe is never added twice.' );
                }
                this.setState( { error: `${ message } ${ __wprm( 'Your recipe is saved.' ) }` } );
            },
        } ).then( ( data ) => {
            if ( ! data ) {
                this.setState( { busy: false } );
                return;
            }
            if ( 'pending' === data.status ) {
                this.setState( { busy: false, pending: data } );
                return;
            }
            this.setState( { busy: false }, () => {
                this.props.maybeCloseModal();
                if ( 'function' === typeof args.onPlaced ) {
                    args.onPlaced( data );
                }
            } );
        } );
    }

    renderPending() {
        const { pending, parent } = this.state;
        const title = pending.title || __wprm( 'the post' );
        let text = '';
        if ( 'busy' === pending.pendingReason ) {
            text = __wprm( 'The recipe is being saved somewhere else right now, so the post is linked to it in a moment, on the next page you open in the admin. Nothing else to do.' );
        } else if ( parent && parent.title ) {
            text = fill( __wprm( 'It stays linked to "%title%", where it was first. Readers and Google find it there; in "%post%" it shows as well.' ), { title: parent.title, post: title } );
        } else {
            text = __wprm( 'It stays linked to the post it was in first. Readers and Google find it there; in the new place it shows as well.' );
        }
        return (
            <div className="wprm-onboarding-place-pending" role="status">
                <strong>{ fill( __wprm( 'The recipe is in "%title%".' ), { title } ) }</strong>
                <p>{ text }</p>
            </div>
        );
    }

    renderParent() {
        const { parent } = this.state;
        if ( ! parent ) {
            return null;
        }
        return (
            <p className="wprm-onboarding-place-parent" role="note">
                {
                    parent.title
                    ? fill( __wprm( 'This recipe is already in "%title%".' ), { title: parent.title } )
                    : __wprm( 'This recipe is already in a post.' )
                }
                { ' ' }
                {
                    parent.editUrl
                    && <a href={ parent.editUrl }>{ __wprm( 'Open it' ) }</a>
                }
                { ' ' }
                <span className="wprm-onboarding-muted">{ __wprm( 'You can still add it to another post too.' ) }</span>
            </p>
        );
    }

    renderPicture() {
        const recipe = ( this.props.args || {} ).recipe || {};
        const onboarding = wprm_admin.onboarding || {};
        const title = 'new' === this.state.destination && this.state.title ? this.state.title : recipe.name;

        // A drawing, not a preview: the story on top, the recipe card under it.
        return (
            <figure className="wprm-onboarding-place-picture" aria-hidden="true">
                <div className="wprm-onboarding-place-picture-frame">
                    <div className="wprm-onboarding-place-picture-site">{ onboarding.siteName }</div>
                    <div className="wprm-onboarding-place-picture-title">{ title }</div>
                    <div className="wprm-onboarding-place-picture-story"><span /><span /></div>
                    <div className="wprm-onboarding-place-picture-card">
                        {
                            recipe.image_url
                            ? <img src={ recipe.image_url } alt="" />
                            : <div className="wprm-onboarding-place-picture-image" />
                        }
                        <div>
                            <div className="wprm-onboarding-place-picture-name">{ recipe.name }</div>
                            <span /><span /><span />
                        </div>
                    </div>
                </div>
                <figcaption>{ __wprm( 'Your story on top, the recipe card under it.' ) }</figcaption>
            </figure>
        );
    }

    renderOption( value, title, description, children = null ) {
        const checked = value === this.state.destination;

        return (
            <div className={ `wprm-onboarding-choice${ checked ? ' wprm-onboarding-choice-checked' : '' }` }>
                <label>
                    <input
                        type="radio"
                        name="wprm-onboarding-place"
                        value={ value }
                        checked={ checked }
                        ref={ checked ? this.firstField : null }
                        onChange={ () => this.setState( { destination: value, error: '' } ) }
                        disabled={ this.state.busy || !! this.state.pending }
                    />
                    <span className="wprm-onboarding-choice-text">
                        <strong>{ title }</strong>
                        <span>{ description }</span>
                    </span>
                </label>
                { checked && children }
            </div>
        );
    }

    renderPosts() {
        const { posts, related, postId, searching, search, more, page } = this.state;
        const statusLabel = {
            publish: __wprm( 'Published' ),
            draft: __wprm( 'Draft' ),
            pending: __wprm( 'Pending' ),
            future: __wprm( 'Scheduled' ),
            private: __wprm( 'Private' ),
        };

        return (
            <div className="wprm-onboarding-choice-extra">
                <input
                    type="search"
                    className="wprm-onboarding-field"
                    aria-label={ __wprm( 'Search your posts' ) }
                    placeholder={ __wprm( 'Search your posts' ) }
                    value={ search }
                    onChange={ ( event ) => {
                        this.setState( { search: event.target.value } );
                        this.search( event.target.value );
                    } }
                    disabled={ this.state.busy }
                />
                <div className="wprm-onboarding-posts" role="radiogroup" aria-label={ __wprm( 'Your posts' ) } aria-busy={ searching }>
                    {
                        ! searching && 0 === posts.length
                        &&
                        <p className="wprm-onboarding-muted">{ search ? __wprm( 'No post with these words.' ) : __wprm( 'You have no posts yet.' ) }</p>
                    }
                    {
                        posts.map( ( post ) => (
                            <label key={ post.id } className={ postId === post.id ? 'wprm-onboarding-post-checked' : '' }>
                                <input
                                    type="radio"
                                    name="wprm-onboarding-place-post"
                                    checked={ postId === post.id }
                                    onChange={ () => this.setState( { postId: post.id, error: '' } ) }
                                    disabled={ this.state.busy }
                                />
                                <span>{ post.title }</span>
                                <span className="wprm-onboarding-muted">
                                    { post.typeName ? `${ post.typeName } · ` : '' }
                                    { statusLabel[ post.status ] || post.status }
                                    { related === post.id && ` · ${ __wprm( 'Looks related' ) }` }
                                </span>
                            </label>
                        ) )
                    }
                </div>
                {
                    more
                    &&
                    <button type="button" className="button-link wprm-onboarding-more" onClick={ () => this.search( search, page + 1 ) } disabled={ searching || this.state.busy }>
                        { searching ? __wprm( 'Loading…' ) : __wprm( 'Show more posts' ) }
                    </button>
                }
            </div>
        );
    }

    render() {
        const args = this.props.args || {};
        const onboarding = wprm_admin.onboarding || {};
        const { destination, busy, pending, posts, postId } = this.state;

        let button = __wprm( 'Create draft post' );
        if ( pending ) {
            button = args.guided ? __wprm( 'Continue' ) : __wprm( 'Close' );
        } else if ( 'existing' === destination ) {
            button = __wprm( 'Add to this post' );
        } else if ( 'later' === destination ) {
            button = args.guided ? __wprm( 'Continue' ) : __wprm( 'Close' );
        }

        // An existing post gets the recipe in the format of the editor it opens in.
        let editor = onboarding.editor;
        const picked = 'existing' === destination ? posts.find( ( post ) => post.id === postId ) : null;
        if ( picked && picked.editor ) {
            editor = { ...( onboarding.editor || {} ), editor: picked.editor };
        }

        return (
            <DialogContents
                titleId={ this.props.titleId }
                title={ __wprm( 'Where does this recipe go?' ) }
                onClose={ this.close }
                busy={ busy }
                footer={
                    <div className="wprm-onboarding-place-footer">
                        <p className="wprm-onboarding-muted">
                            { editorSentence( editor ) }
                            {
                                onboarding.editor && onboarding.editor.builder
                                &&
                                <> <a href={ onboarding.docsBuilders } target="_blank" rel="noopener noreferrer">{ __wprm( 'How it works' ) }</a></>
                            }
                        </p>
                        <button type="button" className="button button-primary" onClick={ this.place } disabled={ busy }>
                            { busy ? __wprm( 'Working…' ) : button }
                        </button>
                    </div>
                }
            >
                <form
                    className="wprm-onboarding-place"
                    onSubmit={ ( event ) => {
                        event.preventDefault();
                        this.place();
                    } }
                >
                    <div className="wprm-onboarding-place-choices">
                        { pending && this.renderPending() }
                        { ! pending && this.renderParent() }
                        <p>{ __wprm( 'A recipe is shown inside a post. Readers and Google only see it once it is in one.' ) }</p>
                        {
                            this.canCreatePosts
                            &&
                            this.renderOption( 'new', __wprm( 'A new post' ), __wprm( 'A draft. Nothing is public until you publish.' ), (
                                <div className="wprm-onboarding-choice-extra">
                                    <input
                                        type="text"
                                        className="wprm-onboarding-field"
                                        aria-label={ __wprm( 'Title of the post' ) }
                                        value={ this.state.title }
                                        onChange={ ( event ) => this.setState( { title: event.target.value } ) }
                                        disabled={ busy }
                                    />
                                </div>
                            ) )
                        }
                        { this.renderOption( 'existing', __wprm( 'A post you already wrote' ), __wprm( 'The recipe is added at the end of it.' ), this.renderPosts() ) }
                        { this.renderOption( 'later', __wprm( 'Not now' ), __wprm( 'Keep it as a recipe. It is listed as "Not in a post yet".' ) ) }
                        { this.state.error && <p className="wprm-onboarding-error" role="alert">{ this.state.error }</p> }
                    </div>
                    <div className="wprm-onboarding-place-side">
                        <div className="wprm-onboarding-eyebrow">{ __wprm( 'How it fits together' ) }</div>
                        { this.renderPicture() }
                    </div>
                </form>
            </DialogContents>
        );
    }
}
