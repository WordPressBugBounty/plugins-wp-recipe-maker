import React, { Component, Fragment } from 'react';
import { DragDropContext, Droppable } from 'react-beautiful-dnd';

import '../../../../css/admin/modal/recipe/fields/list-item.scss';

import Api from 'Shared/Api';
import { formatText } from 'Shared/placeholders';
import { __wprm } from 'Shared/Translations';
import FieldListItem from '../../fields/FieldListItem';
import Notice from 'Modal/general/Notice';

export default class ListItems extends Component {
    notice = React.createRef();

    constructor(props) {
        super(props);

        this.state = {
            // What was loaded before this list was shown again, after editing an item (postCache).
            posts: { ...( props.postCache || {} ) },
            // "Remove the missing items" is asking the site again whether they are still missing.
            checkingUnavailable: false,
        };

        this.container = React.createRef();
    }

    shouldComponentUpdate(nextProps, nextState) {
        return JSON.stringify( this.props.items ) !== JSON.stringify( nextProps.items ) || JSON.stringify( this.state.posts ) !== JSON.stringify( nextState.posts ) || this.state.checkingUnavailable !== nextState.checkingUnavailable || this.props.saveGeneration !== nextProps.saveGeneration;
    }

    componentWillUnmount() {
        this.unmounted = true;

        // A check of the missing items that is still running: its answer is not waited for, and
        // a late failure is not reported on the page behind the editor.
        if ( this.missingCheck ) {
            this.missingCheck.abort();
            this.missingCheck = null;
            this.setChecking( false );
        }
    }

    /**
     * Tell the List window that the missing items are being checked, so it doesn't save meanwhile.
     *
     * @param {boolean} checking Whether the check is running.
     */
    setChecking( checking ) {
        if ( 'function' === typeof this.props.onCheckingMissing ) {
            this.props.onCheckingMissing( checking );
        }
    }

    componentDidUpdate(prevProps, prevState) {
        if ( this.props.postCache && this.state.posts !== prevState.posts ) {
            Object.assign( this.props.postCache, this.state.posts );
        }
    }

    // Keep confirmed missing rows in the same cache as other summaries. This also
    // restores their status after Undo, without another request or a count change.
    missingReason( id ) {
        const post = this.state.posts[ id ];
        return post?.missing ? 'deleted' : post?.trashed ? 'trash' : false;
    }

    /**
     * The recipes and posts of this list that are missing, each once, with the number of items
     * that point at it (count): an item in the list twice counts twice, like the Manage page.
     *
     * @return {Object[]} { id, type, reason, name, count }, sorted by ID.
     */
    getUnavailableEntries() {
        const unavailableEntries = {};

        this.props.items.forEach((item) => {
            if ( 'roundup' !== item.type || ( 'internal' !== item.data.type && 'post' !== item.data.type ) ) {
                return;
            }

            const itemId = parseInt( item.data.id );
            if ( 0 >= itemId || ! this.missingReason( itemId ) ) {
                return;
            }

            if ( unavailableEntries.hasOwnProperty( itemId ) ) {
                unavailableEntries[ itemId ].count++;
            } else {
                const post = this.state.posts[ itemId ];
                let name = item.data.name && item.data.name.trim() ? item.data.name.trim() : '';
                // A post in the trash still has its own name.
                if ( ! name && post && post.name && post.name.trim() ) {
                    name = post.name.trim();
                }
                unavailableEntries[ itemId ] = {
                    id: itemId,
                    type: item.data.type,
                    reason: this.missingReason( itemId ),
                    name,
                    count: 1,
                };
            }
        });

        return Object.values( unavailableEntries ).sort((a, b) => a.id - b.id );
    }

    /**
     * Remove the items whose recipe or post is still missing. What the list showed may be outdated
     * (restored from the trash in another tab, or loaded before an item editor was opened), so the
     * site is asked again first: only a post it still doesn't find or that is still in the trash is
     * removed. A restored post stays, and so does one whose check failed.
     */
    removeUnavailableItems() {
        const unavailableEntries = this.getUnavailableEntries();
        if ( ! unavailableEntries.length || this.state.checkingUnavailable ) {
            return;
        }

        const controller = 'undefined' !== typeof AbortController ? new AbortController() : { signal: undefined, abort: () => {} };
        this.missingCheck = controller;
        this.setState({ checkingUnavailable: true });
        this.setChecking( true );

        const checks = unavailableEntries.map( ( entry ) => Api.utilities.getPostSummary( entry.id, { returnSuppressedError: true, signal: controller.signal } ).then(
            ( data ) => {
                if ( data && 'wprm_post_not_found' === data.suppressedErrorCode ) {
                    return { id: entry.id, status: 'deleted' };
                }
                if ( data && data.post && data.post.id ) {
                    return { id: entry.id, status: data.post.trashed ? 'trash' : 'restored', post: data.post };
                }
                // No permission, a failed request or an invalid answer: nothing is known.
                return { id: entry.id, status: 'unknown' };
            },
            () => ( { id: entry.id, status: 'unknown' } )
        ) );

        Promise.all( checks ).then( ( results ) => {
            if ( this.unmounted || this.missingCheck !== controller ) {
                return;
            }

            this.missingCheck = null;
            this.setChecking( false );

            const confirmed = {};
            const restored = [];
            results.forEach( ( result ) => {
                if ( 'deleted' === result.status || 'trash' === result.status ) {
                    confirmed[ result.id ] = true;
                } else if ( 'restored' === result.status ) {
                    restored.push( result );
                }
            } );

            Object.keys( confirmed ).forEach( id => { delete this.props.postCache[ id ]; } );

            // Restored posts show as they are now, and leave the notice. Unknown ones stay in it.
            this.setState( ( prevState ) => {
                const posts = { ...prevState.posts };
                restored.forEach( ( result ) => {
                    posts[ result.id ] = JSON.parse( JSON.stringify( result.post ) );
                } );
                Object.keys( confirmed ).forEach( ( id ) => {
                    delete posts[ id ];
                } );

                return {
                    posts,
                    checkingUnavailable: false,
                };
            } );

            if ( restored.length ) {
                const kept = this.props.items.filter( ( item ) => restored.some( ( result ) => result.id === this.itemPostId( item ) ) ).length;
                if ( this.notice.current ) {
                    this.notice.current.show( 1 === kept
                        ? __wprm( '1 item was kept: its recipe or post is no longer in the trash.' )
                        : formatText( __wprm( '%count% items were kept: their recipe or post is no longer in the trash.' ), { count: kept } ), 'info' );
                }
            }

            if ( ! Object.keys( confirmed ).length ) {
                return;
            }

            // The items as they are now, in case they changed during the check.
            const newFields = this.props.items.filter( ( item ) => ! confirmed[ this.itemPostId( item ) ] );

            this.props.onListChange({
                items: newFields,
            });
        } );
    }

    /**
     * The recipe or post an item points at.
     *
     * @param {Object} item List item.
     * @return {number} Post ID, 0 for an item that points at none.
     */
    itemPostId( item ) {
        if ( ! item || 'roundup' !== item.type || ! item.data || ( 'internal' !== item.data.type && 'post' !== item.data.type ) ) {
            return 0;
        }

        const itemId = parseInt( item.data.id );
        return 0 < itemId ? itemId : 0;
    }

    /**
     * The sentence above the missing items: how many items of the list point at a recipe or post
     * that is missing, the number the Manage page gives and "Remove the missing items" removes.
     *
     * @param {Object[]} entries getUnavailableEntries().
     * @return {string} The sentence.
     */
    getUnavailableSentence( entries ) {
        const count = entries.reduce( ( total, entry ) => total + entry.count, 0 );

        if ( entries.some( ( entry ) => 'trash' === entry.reason ) ) {
            return 1 === count
                ? __wprm( '1 item points at a recipe or post that is in the trash or could not be found anymore.' )
                : formatText( __wprm( '%count% items point at a recipe or post that is in the trash or could not be found anymore.' ), { count } );
        }

        return 1 === count
            ? __wprm( '1 item points at a recipe or post that could not be found anymore and might have been deleted.' )
            : formatText( __wprm( '%count% items point at a recipe or post that could not be found anymore and might have been deleted.' ), { count } );
    }

    onDragEnd(result) {
        if ( result.destination ) {
            let newFields = JSON.parse( JSON.stringify( this.props.items ) );
            const sourceIndex = result.source.index;
            const destinationIndex = result.destination.index;

            const field = newFields.splice(sourceIndex, 1)[0];
            newFields.splice(destinationIndex, 0, field);

            this.props.onListChange({
                items: newFields,
            });
        }
    }

    positions() {
        const positions = new Map();
        this.props.items.forEach( ( item, index ) => {
            if ( 'roundup' === item.type && this.isValidItem( item ) && ! this.missingReason( this.itemPostId( item ) ) ) {
                positions.set( index, positions.size + 1 );
            }
        } );
        return positions;
    }

    addText( index ) {
        const items = this.props.items.slice();
        const uid = items.reduce( ( max, item ) => Math.max( max, Number( item.uid ) || 0 ), -1 ) + 1;
        items.splice( index, 0, { uid, type: 'text', data: { text: '' } } );
        this.props.onListChange( { items }, () => {
            this.container.current?.querySelector( '[data-list-index="' + index + '"] [contenteditable=true]' )?.focus();
        } );
    }

    refreshPostSummary( postId ) {
        postId = parseInt( postId );

        if ( ! postId || 0 >= postId ) {
            return;
        }

        Api.utilities.getPostSummary( postId ).then((data) => {
            if ( data && data.post && data.post.id ) {
                const post = JSON.parse( JSON.stringify( data.post ) );

                this.setState((prevState) => {
                    let posts = JSON.parse( JSON.stringify( prevState.posts ) );
                    posts[ post.id ] = post;

                    return {
                        posts,
                    };
                });
            }
        });
    }

    editRecipe( item ) {
        if ( 'function' !== typeof this.props.openSecondaryModal || 'roundup' !== item.type || ! item.data || 'internal' !== item.data.type ) {
            return;
        }

        const recipeId = parseInt( item.data.id );
        if ( ! recipeId || 0 >= recipeId ) {
            return;
        }

        this.props.openSecondaryModal( 'recipe', {
            recipeId,
            saveCallback: ( recipe ) => {
                this.refreshPostSummary( recipe && recipe.id ? recipe.id : recipeId );
            },
        } );
    }

    isValidItem( item ) {
        if ( 'roundup' === item.type ) {
            if ( ( 'internal' === item.data.type || 'post' === item.data.type ) && 0 < item.data.id ) {
                return true;
            }
            if ( 'external' === item.data.type && item.data.link ) {
                return true;
            }
        }

        return 'text' === item.type;
    }

    render() {
        const unavailableEntries = this.getUnavailableEntries();
        const visibleItemCount = this.props.items ? this.props.items.filter((item) => this.isValidItem( item ) ).length : 0;
        const positions = this.positions();
        const textCount = this.props.items.filter( item => 'text' === item.type ).length;
        const missing = unavailableEntries.reduce( ( count, item ) => count + item.count, 0 );

        return (
            <div
                className="wprm-admin-modal-field-items-container"
                ref={ this.container }
            >
                <div className="wprm-list-bar">
                    <div className="wprm-list-totals">
                        <h3>{ __wprm( 'Items' ) } <span className="wprm-list-count">{ positions.size }</span></h3>
                        { textCount > 0 && <span>{ 1 === textCount ? __wprm( '+ 1 text block' ) : formatText( __wprm( '+ %count% text blocks' ), { count: textCount } ) }</span> }
                        { missing > 0 && <span className="wprm-list-warning">{ formatText( __wprm( '%count% missing' ), { count: missing } ) }</span> }
                    </div>
                    <div className="wprm-list-add">
                        <button type="button" className="button button-compact" onClick={ () => this.addText( this.props.items.length ) }>{ __wprm( 'Add text' ) }</button>
                        <button type="button" className="button button-primary button-compact" onClick={ () => this.props.onAddItem( this.props.items.length ) }><span aria-hidden="true">+ </span>{ __wprm( 'Add items' ) }</button>
                    </div>
                </div>
                <Notice ref={ this.notice } />
                <DragDropContext
                    onDragEnd={this.onDragEnd.bind(this)}
                >
                    <Droppable
                        droppableId="wprm-items"
                    >
                        {(provided, snapshot) => (
                            <div
                                className={`${ snapshot.isDraggingOver ? ' wprm-admin-modal-field-items-container-draggingover' : ''}`}
                                ref={provided.innerRef}
                                {...provided.droppableProps}
                            >
                                {
                                    this.props.hasOwnProperty( 'items' ) && this.props.items && this.props.items.length > 0
                                    &&
                                    <Fragment>
                                        {
                                            0 < unavailableEntries.length
                                            &&
                                            <div className="wprm-admin-modal-field-items-unavailable notice notice-warning inline">
                                                <p role="status">{ this.getUnavailableSentence( unavailableEntries ) }</p>
                                                <ul>
                                                    {
                                                        unavailableEntries.map((entry) => {
                                                            const typeLabel = 'internal' === entry.type ? __wprm( 'Recipe' ) : __wprm( 'Post' );
                                                            const reason = 'trash' === entry.reason
                                                                ? __wprm( 'In the trash: restore it from there to keep it in this list.' )
                                                                : __wprm( 'Not found, might have been deleted.' );
                                                            // A recipe or post in the list more than once is one line.
                                                            const times = 1 < entry.count ? ` ${ formatText( __wprm( 'It is in this list %count% times.' ), { count: entry.count } ) }` : '';
                                                            return (
                                                                <li key={ `unavailable-${entry.id}` }>
                                                                    { `${ typeLabel } #${entry.id}${ entry.name ? ` - ${entry.name}` : '' }. ${ reason }${ times }` }
                                                                </li>
                                                            );
                                                        })
                                                    }
                                                </ul>
                                                <button
                                                    type="button"
                                                    className="button button-compact"
                                                    disabled={ this.state.checkingUnavailable }
                                                    aria-busy={ this.state.checkingUnavailable ? 'true' : undefined }
                                                    onClick={ (e) => {
                                                        e.preventDefault();
                                                        this.removeUnavailableItems();
                                                    } }
                                                >
                                                    { this.state.checkingUnavailable ? __wprm( 'Checking the missing items…' ) : __wprm( 'Remove the missing items' ) }
                                                </button>
                                            </div>
                                        }
                                        {
                                            this.props.items.map((item, index) => {
                                                let itemPost = false;

                                                if ( this.isValidItem( item ) ) {
                                                    if ( ( 'internal' === item.data.type || 'post' === item.data.type ) && 0 < item.data.id ) {
                                                        if ( this.state.posts.hasOwnProperty( item.data.id ) ) {
                                                            itemPost = this.state.posts[ item.data.id ];
                                                        }
                                                    }
                                                }

                                                if ( ! this.isValidItem( item ) ) {
                                                    return null;
                                                }

                                                return (
                                                    <FieldListItem
                                                        item={ item }
                                                        post={ itemPost }
                                                        onLoadPost={ (post) => {
                                                            this.setState((prevState) => {
                                                                let posts = JSON.parse( JSON.stringify( prevState.posts ) );
                                                                posts[ post.id ] = post;

                                                                return {
                                                                    posts,
                                                                };
                                                            });
                                                        } }
                                                        onLoadPostError={ (postId, reason) => {
                                                            // Only a post the site says doesn't exist is missing: no
                                                            // permission or a failed request says nothing about it.
                                                            if ( ! postId || 0 >= postId || 'not-found' !== reason ) {
                                                                return;
                                                            }

                                                            this.setState((prevState) => ( {
                                                                posts: { ...prevState.posts, [ postId ]: { id: postId, missing: true } },
                                                            } ));
                                                        } }
                                                        index={ index }
                                                        number={ positions.get( index ) }
                                                        missing={ this.missingReason( this.itemPostId( item ) ) }
                                                        last={ index === this.props.items.length - 1 }
                                                        onMove={ offset => this.onDragEnd( { source: { index }, destination: { index: index + offset } } ) }
                                                        onInsertText={ () => this.addText( index + 1 ) }
                                                        onReplace={ () => this.props.onAddItem( index, true ) }
                                                        key={ `item-${item.uid}` }
                                                        externalUpdate={ this.props.saveGeneration || 0 }
                                                        onChange={ ( data ) => {
                                                            let newFields = JSON.parse( JSON.stringify( this.props.items ) );
                                                            newFields[ index ].data = {
                                                                ...newFields[ index ].data,
                                                                ...data,
                                                            }

                                                            this.props.onListChange({
                                                                items: newFields,
                                                            });
                                                        } }
                                                        onEdit={ () => { this.props.onEditItem( index ) } }
                                                        onEditRecipe={ () => { this.editRecipe( item ) } }
                                                        onAdd={ () => this.props.onAddItem( index + 1 ) }
                                                        onDelete={ () => this.props.onRemove( index ) }
                                                    />
                                                )
                                            })
                                        }
                                    </Fragment>
                                }
                                {provided.placeholder}
                            </div>
                        )}
                    </Droppable>
                </DragDropContext>
                {
                    0 === visibleItemCount
                    &&
                    <p className="wprm-admin-modal-field-items-empty">{ __wprm( 'No items yet. Add a recipe, a post or a link to another website, with text between them if you like.' ) }</p>
                }
            </div>
        );
    }
}
