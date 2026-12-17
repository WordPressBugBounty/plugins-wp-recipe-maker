import React, { Component, Fragment } from 'react';

import '../../../css/admin/modal/list.scss';

import DialogContents from '../general/DialogContents';

import ListGeneral from './edit/ListGeneral';
import ListMetadata from './edit/ListMetadata';
import ListItems from './edit/ListItems';

import Roundup from '../roundup';
import Preview from '../roundup/Preview';
import AddItems from './AddItems';

import Loader from 'Shared/Loader';
import Api from 'Shared/Api';
import { formatText } from 'Shared/placeholders';
import { __wprm } from 'Shared/Translations';
import RequestFailureInline from 'Shared/RequestFailureInline';
import { confirmDialog } from 'Modal/general/Dialog';
import { createEditSession, EditSessionContext } from '../recipe/editing/flush';
import SelectMenuContext, { fixedDialogSelectMenu } from '../fields/SelectMenuContext';
import { FieldToolbarContext } from '../general/Toolbar';

/**
 * A list of recipes, posts and links to other websites, with text between them, for the List block
 * (blocks/list), Elementor (other/elementor.js) and the Manage page. In the editor's dialog frame
 * (App.js). An item is edited in the Roundup window, drawn in this one's place.
 *
 * `WPRM_Modal.open( 'list', args )`:
 * - `list`            The list to edit, as Manage has it.
 * - `listId`          Or the id of a list to load.
 * - `cloneList`       With `listId`: start a new list from a copy of it.
 * - `restoreRevision` With `list`: a revision, saved over the list it belongs to.
 * - `saveCallback( list )` Called after every save, with the list as saved.
 * Without `list` or `listId` it starts a new list.
 */
export default class List extends Component {
    static dialogFrame = { size: 'wide' };

    constructor(props) {
        super(props);

        let list = JSON.parse( JSON.stringify( wprm_admin_modal.list ) );
        let loadingList = false;

        if ( props.args.hasOwnProperty( 'list' ) ) {
            list = JSON.parse( JSON.stringify( props.args.list ) );
        } else if ( props.args.hasOwnProperty( 'listId' ) ) {
            loadingList = true;
        }

        this.state = {
            list,
            originalList: props.args.cloneList || props.args.restoreRevision ? {} : JSON.parse( JSON.stringify( list ) ),
            // false, 'save' or 'close': what the running save does after.
            savingChanges: false,
            saveResult: false,
            saveErrorMessage: false,
            saveFailure: false,
            loadingList,
            // null, or the failure of loading the list (false without details).
            loadFailure: null,
            forceRerender: 0,
            // false, or a picker, preview or the roundup item edited in this window's place.
            editingItem: false,
            displayOpen: false,
            undo: null,
            // A text item holds typed text it hasn't passed on yet.
            pendingEdits: false,
            // "Remove the missing items" is asking the site which ones are still missing: its
            // answer changes the items, so nothing is saved until it is in.
            checkingMissing: false,
        };

        // Text items pass typed text on 500ms after the last keystroke or when they lose focus.
        // Saving, closing and opening an item publish it first (recipe/editing/flush.js).
        this.pendingEdits = false;
        this.editSession = createEditSession( {
            onPendingChange: ( pending ) => {
                this.pendingEdits = pending;
                if ( this.mounted ) {
                    this.setState( state => ( { pendingEdits: pending, undo: pending ? null : state.undo } ) );
                }
            },
        } );

        this.itemEditor = React.createRef();
        this.body = React.createRef();

        // Bind functions.
        this.onListChange = this.onListChange.bind(this);
        this.onEditItem = this.onEditItem.bind(this);
        this.onAddItem = this.onAddItem.bind(this);
        this.closeItem = this.closeItem.bind(this);
        this.onCheckingMissing = this.onCheckingMissing.bind(this);
        this.listItems = React.createRef();

        // Recipes and posts the items link to, kept while the list makes way for an item editor.
        this.postCache = {};
        this.saveList = this.saveList.bind(this);
        this.allowCloseModal = this.allowCloseModal.bind(this);
        this.changesMade = this.changesMade.bind(this);
    }

    componentDidMount() {
        this.mounted = true;

        if ( this.state.loadingList ) {
            this.loadList();
        } else {
            this.focusFirstField();
        }
    }

    componentWillUnmount() {
        this.mounted = false;
        clearTimeout( this.savedTimer );
        clearTimeout( this.waitingTimer );
        clearTimeout( this.focusTimer );
    }

    loadList() {
        const { args } = this.props;
        let failure = false;

        this.setState( { loadingList: true, loadFailure: null } );
        Api.list.get( args.listId, { onFailure: ( description ) => { failure = description; } } ).then( ( data ) => {
            if ( ! this.mounted ) {
                return;
            }

            if ( ! data || ! data.list ) {
                // Not an empty new list in its place: saving that would make another list.
                this.setState( { loadingList: false, loadFailure: failure || false } );
                return;
            }

            const list = JSON.parse( JSON.stringify( data.list ) );

            if ( args.cloneList ) {
                delete list.id;
                delete list.meta_issues;
            }

            this.setState( {
                list,
                originalList: args.cloneList ? {} : JSON.parse( JSON.stringify( list ) ),
                loadingList: false,
            }, () => this.focusFirstField() );
        } );
    }

    /**
     * react-modal focuses the window after it opened; a new list starts in its name, a list that
     * exists stays with the window, so Escape and Tab start from the top.
     */
    focusFirstField() {
        if ( this.state.list.id ) {
            return;
        }

        this.focusTimer = setTimeout( () => {
            const body = this.body.current;
            const name = body ? body.querySelector( 'input[name="list-name"]' ) : null;

            if ( name && ! body.contains( document.activeElement ) ) {
                name.focus();
            }
        }, 0 );
    }

    onListChange( fields, callback = false ) {
        this.setState((prevState) => ({
            list: {
                ...prevState.list,
                ...fields,
            },
            undo: null,
            saveResult: 'ok' === prevState.saveResult ? false : prevState.saveResult,
        }), () => {
            if ( false !== callback ) {
                callback();
            }
        });
    }

    /**
     * Edit a roundup item in this window's place.
     *
     * @param {number} index The item's index.
     */
    onEditItem( index ) {
        if ( false === index ) {
            this.closeItem();
            return;
        }

        if ( this.state.list.items.hasOwnProperty( index ) ) {
            this.openItem( { index, positions: this.listItems.current.positions() } );
        }
    }

    /**
     * Open the picker at an insertion point or replace a single item.
     *
     * @param {number} index Where it goes.
     */
    onAddItem( index, replace = false ) {
        this.openItem( { index, picker: true, replace, positions: this.listItems.current.positions() } );
    }

    addItems( incoming ) {
        const { index, replace } = this.state.editingItem;
        const items = this.state.list.items.slice();
        let uid = items.reduce( ( max, item ) => Math.max( max, Number( item.uid ) || 0 ), -1 );
        items.splice( index, replace ? 1 : 0, ...incoming.map( item => ( { ...item, uid: ++uid } ) ) );
        const message = replace ? __wprm( 'Item replaced' ) : 1 === incoming.length ? __wprm( 'Item added' ) : formatText( __wprm( '%count% items added' ), { count: incoming.length } );
        this.changeRows( items, index, message, () => this.returnToList( index ) );
    }

    // One step only. Rows are immutable, and every subsequent list edit invalidates this snapshot.
    changeRows( items, index, message, callback ) {
        this.setState( state => ( {
            list: { ...state.list, items },
            undo: { items: state.list.items, index, message },
            saveResult: 'ok' === state.saveResult ? false : state.saveResult,
        } ), callback );
    }

    removeItem( index ) {
        this.editSession.flush();
        const items = this.state.list.items.slice();
        items.splice( index, 1 );
        this.changeRows( items, index, __wprm( 'Item removed' ), () => this.undoButton?.focus() );
    }

    undoRows() {
        const { undo } = this.state;
        if ( ! undo ) { return; }
        this.onListChange( { items: undo.items }, () => {
            if ( undo.items.length ) {
                this.focusRow( Math.min( undo.index, undo.items.length - 1 ) );
            } else {
                this.body.current?.querySelector( '.wprm-list-add .button-primary' )?.focus();
            }
        } );
    }

    focusRow( index ) {
        const row = this.body.current?.querySelector( '[data-list-index="' + index + '"]' );
        row?.querySelector( '.wprm-list-edit, [contenteditable=true], .wprm-recipe-editor-row-menu-button' )?.focus();
    }

    /**
     * The list is re-rendered while an item is open, so the button an item was opened from is
     * found again by its label and how many elements with that label come before it. Only the
     * action counts, like "Edit List Item" of "Edit List Item: Name": names load again.
     *
     * @param {Element} element The opener.
     * @return {Function|null} Finds the opener in the list as it is now.
     */
    openerFinder( element ) {
        const root = this.body.current;
        if ( ! root || ! element || ! root.contains( element ) ) {
            return null;
        }
        const label = ( node ) => ( node.getAttribute( 'aria-label' ) || node.textContent.trim() ).split( ':' )[0];
        const like = ( container ) => Array.from( container.querySelectorAll( element.tagName ) ).filter( ( node ) => label( node ) === label( element ) );
        const position = like( root ).indexOf( element );

        return () => {
            const matches = this.body.current ? like( this.body.current ) : [];
            return matches[ Math.min( position, matches.length - 1 ) ] || null;
        };
    }

    openItem( editingItem ) {
        // The text items go away while the item is open: pass their pending text on first.
        this.editSession.flush();
        this.findItemOpener = this.openerFinder( document.activeElement );
        this.listScroll = this.body.current ? this.body.current.closest( '.wprm-recipe-editor-dialog-body' ) : null;
        this.listScrollTop = this.listScroll ? this.listScroll.scrollTop : 0;
        this.setState( { editingItem }, () => {
            // The button it was opened from is gone with the list: start in the item, unless the
            // item editor already focused something of its own (the picker of a new item). After
            // the key press that opened it, so its Enter doesn't also submit the item.
            clearTimeout( this.focusTimer );
            this.focusTimer = setTimeout( () => this.focusItem(), 0 );
        } );
    }

    focusItem() {
        const title = this.props.titleId ? document.getElementById( this.props.titleId ) : null;
        const win = title ? title.closest( '.ReactModal__Content' ) : null;
        if ( ! this.mounted || false === this.state.editingItem || ! win ) {
            return;
        }
        // The heading only holds focus for want of anything else (DialogContents).
        if ( win.contains( document.activeElement ) && document.activeElement !== title ) {
            return;
        }
        const body = win.querySelector( '.wprm-recipe-editor-dialog-body' );
        const start = body && ( body.querySelector( 'input[type="search"], input[type="radio"]:checked' ) || body.querySelector( 'input, button, textarea' ) );
        ( start || win ).focus();
    }

    /**
     * Back to the list from the item, after asking when the item has changes. A second call while
     * the first still asks (Cancel twice, Cancel and Escape) waits for that one instead of asking
     * again.
     *
     * @return {Promise<boolean>} Whether it went back.
     */
    closeItem() {
        if ( this.closingItem ) {
            return this.closingItem;
        }

        const closing = this.runCloseItem().finally( () => {
            if ( this.closingItem === closing ) {
                this.closingItem = null;
            }
        } );
        this.closingItem = closing;
        return closing;
    }

    async runCloseItem() {
        const editor = this.itemEditor.current;
        const allowed = ! editor || 'function' !== typeof editor.allowCloseModal || await editor.allowCloseModal();

        if ( ! allowed || ! this.mounted || false === this.state.editingItem ) {
            return false;
        }

        this.returnToList( this.state.editingItem.stepped ? this.state.editingItem.index : undefined );
        return true;
    }

    returnToList( index ) {
        this.setState( { editingItem: false }, () => {
            const scroll = this.body.current ? this.body.current.closest( '.wprm-recipe-editor-dialog-body' ) : null;
            if ( scroll ) {
                scroll.scrollTop = this.listScrollTop || 0;
            }

            // Back where the item was opened from, like its row's Edit button.
            const opener = this.findItemOpener ? this.findItemOpener() : null;
            this.findItemOpener = null;
            if ( undefined !== index ) {
                this.focusRow( index );
            } else if ( opener && 'function' === typeof opener.focus ) {
                opener.focus();
            }
        } );
    }

    editItem( fields, nextIndex ) {
        const { editingItem } = this.state;

        if ( false === editingItem ) {
            return;
        }

        const items = this.state.list.items || [];
        const current = items[ editingItem.index ];

        if ( ! current ) {
            return;
        }

        const newItems = JSON.parse( JSON.stringify( items ) );
        const newRoundup = {
            ...( current && current.data.template ? { template: current.data.template } : {} ),
            type: fields.type,
            id: 'external' !== fields.type ? fields.post.id : 0,
            link: fields.link,
            nofollow: fields.nofollow ? '1' : '',
            newtab: fields.newtab ? '1' : '',
            image: parseInt( fields.image.id ),
            image_url: fields.image.url,
            credit: fields.credit,
            name: fields.name,
            button: fields.button,
            summary: fields.summary.replace(/\r?\n|\r/gm, '%0A'),
        };

        newItems[ editingItem.index ] = { ...current, data: newRoundup };
        this.onListChange( { items: newItems }, () => {
            if ( undefined !== nextIndex ) {
                this.setState( { editingItem: { ...editingItem, index: nextIndex, stepped: true } }, () => this.focusItem() );
            }
        } );
    }

    /**
     * The list of items starts or stops asking the site which items are still missing.
     *
     * @param {boolean} checking Whether it is asking.
     */
    onCheckingMissing( checking ) {
        if ( this.mounted ) {
            this.setState( { checkingMissing: !! checking } );
        }
    }

    saveList( closeAfter = false ) {
        // Not while the missing items are checked: the answer removes items, and a save that is
        // on its way would put them back.
        if ( this.state.savingChanges || this.state.checkingMissing || false !== this.state.editingItem ) {
            return;
        }

        // Text typed in a text item right before is part of the save. Its update is queued
        // before the one below, so the list sent has it.
        this.editSession.flush();

        clearTimeout( this.savedTimer );
        this.waitingTimer = setTimeout(() => {
            if ( this.mounted && this.state.savingChanges ) {
                this.setState({
                    saveResult: 'waiting',
                });
            }
        }, 5000 );

        this.focusBeforeSave = document.activeElement;
        this.setState({
            savingChanges: closeAfter ? 'close' : 'save',
            saveResult: false,
            saveErrorMessage: false,
            saveFailure: false,
        }, () => {
            // Items the site couldn't read stay as stored while they're unchanged, so an
            // edit of the title doesn't replace them. Adding items replaces them, after a backup.
            const sentList = { ...this.state.list };
            const original = this.state.originalList || {};
            delete sentList.meta_issues;
            if ( original.meta_issues && original.meta_issues.items && JSON.stringify( sentList.items ) === JSON.stringify( original.items ) ) {
                delete sentList.items;
            }

            // A failed save is shown next to Save, with Try again and Details.
            let saveFailure = false;
            Api.list.save(sentList, { onFailure: ( failure ) => { saveFailure = failure; } }).then((data) => {
                clearTimeout( this.waitingTimer );

                if ( ! this.mounted ) {
                    return;
                }

                if ( data && data.list && data.list_save_errors ) {
                    // Some fields (such as items whose backup failed) could not be stored.
                    // Keep the editor's draft items so they aren't lost and can be retried.
                    const savedList = JSON.parse( JSON.stringify( data.list ) );
                    this.setState((prevState) => ({
                        list: {
                            ...prevState.list,
                            id: savedList.id,
                            ...( savedList.meta_issues ? { meta_issues: savedList.meta_issues } : {} ),
                        },
                        originalList: savedList,
                        savingChanges: false,
                        saveResult: 'not_saved',
                        saveErrorMessage: data.list_save_errors.message,
                    }), () => {
                        if ( 'function' === typeof this.props.args.saveCallback ) {
                            this.props.args.saveCallback( savedList );
                        }
                        this.restoreFocus();
                    });
                } else if ( data && data.list ) {
                    const list = JSON.parse( JSON.stringify( data.list ) );
                    this.setState((prevState) => ({
                        list,
                        originalList: JSON.parse( JSON.stringify( list ) ),
                        savingChanges: false,
                        saveResult: 'ok',
                        undo: null,
                        forceRerender: prevState.forceRerender + 1,
                    }), () => {
                        if ( 'function' === typeof this.props.args.saveCallback ) {
                            this.props.args.saveCallback( list );
                        }
                        if ( closeAfter ) {
                            this.props.maybeCloseModal();
                            return;
                        }
                        this.restoreFocus();

                        // Say it was saved for a few seconds.
                        this.savedTimer = setTimeout(() => {
                            if ( this.mounted && 'ok' === this.state.saveResult ) {
                                this.setState({
                                    saveResult: false,
                                });
                            }
                        }, 3000);
                    });
                } else {
                    this.setState({
                        savingChanges: false,
                        saveResult: 'failed',
                        saveFailure,
                        saveClose: closeAfter,
                    }, () => this.restoreFocus() );
                }
            });
        });
    }

    /**
     * After a save: back to where the user was, instead of the title the dialog focused while
     * the buttons could not be used.
     */
    restoreFocus() {
        const target = this.focusBeforeSave;
        this.focusBeforeSave = null;
        const active = document.activeElement;
        const lost = ! active || active === document.body || 'H2' === active.tagName || 'dialog' === active.getAttribute( 'role' );

        if ( lost && target && target.isConnected && ! target.disabled ) {
            target.focus();
        }
    }

    /**
     * Whether leaving the page would lose something, for App.js's question before leaving.
     *
     * @return {boolean}
     */
    hasUnsavedChanges() {
        const editor = this.itemEditor.current;
        return !! this.state.savingChanges || this.changesMade() || this.hasPendingEdits() || !! ( editor && editor.hasUnsavedChanges && editor.hasUnsavedChanges() );
    }

    /**
     * Whether a text item holds text it hasn't passed on yet, or text still being composed (IME).
     *
     * @return {boolean}
     */
    hasPendingEdits() {
        return this.pendingEdits || this.editSession.isComposing();
    }

    /**
     * Called by App.js before the window closes, like on Escape: from an item, back to the list
     * first. Never while saving, and only after asking when changes would be lost.
     *
     * @return {boolean|Promise<boolean>}
     */
    allowCloseModal() {
        if ( false !== this.state.editingItem ) {
            if ( ! this.itemEditor.current?.backFromReview?.() ) {
                this.closeItem();
            }
            return false;
        }

        if ( this.state.savingChanges ) {
            return false;
        }

        if ( this.state.loadingList || null !== this.state.loadFailure ) {
            return true;
        }

        // Text typed in a text item right before Escape can still be waiting: pass it on first,
        // so it counts.
        return new Promise( ( resolve ) => {
            this.editSession.flush();
            this.setState( {}, () => {
                if ( ! this.changesMade() && ! this.editSession.isComposing() ) {
                    resolve( true );
                    return;
                }

                resolve( confirmDialog( { message: __wprm( 'Are you sure you want to close without saving changes?' ) } ) );
            } );
        } );
    }

    changesMade() {
        if ( this.state.loadingList || null !== this.state.loadFailure ) {
            return false;
        }

        if ( typeof window.lodash !== 'undefined' ) {
            return ! window.lodash.isEqual( this.state.list, this.state.originalList );
        } else {
            return JSON.stringify( this.state.list ) !== JSON.stringify( this.state.originalList );
        }
    }

    title() {
        if ( this.state.loadingList || null !== this.state.loadFailure ) {
            return this.props.args.cloneList ? __wprm( 'Copy of a list' ) : __wprm( 'Edit list' );
        }

        if ( this.state.list.id ) {
            return formatText( __wprm( 'Edit list #%id%' ), { id: this.state.list.id } );
        }

        // A copy stays one until it is saved as a list of its own.
        return this.props.args.cloneList ? __wprm( 'Copy of a list' ) : __wprm( 'New list' );
    }

    renderItem() {
        const { editingItem, list } = this.state;
        const { index, picker, preview, positions, replace } = editingItem;
        if ( preview ) {
            return (
                <DialogContents titleId={ this.props.titleId } title={ __wprm( 'Roundup list preview' ) } onClose={ this.closeItem }>
                    <Preview item={ list.items } listTemplate={ list.template } onClose={ this.closeItem } />
                </DialogContents>
            );
        }
        if ( picker ) {
            return <AddItems postCache={ this.postCache } ref={ this.itemEditor } titleId={ this.props.titleId } list={ list } positions={ positions } replace={ replace } onClose={ this.closeItem } onAdd={ items => this.addItems( items ) } />;
        }
        const item = list.items[ index ];
        const indices = Array.from( positions.keys() );
        const next = indices.find( i => i > index );

        return (
            <Roundup
                key={ item.uid }
                ref={ this.itemEditor }
                titleId={ this.props.titleId }
                maybeCloseModal={ this.closeItem }
                args={{
                    listTemplate: list.template,
                    itemTitle: positions.has( index ) ? formatText( __wprm( 'Edit item %number% of %total%' ), { number: positions.get( index ), total: positions.size } ) : __wprm( 'Edit roundup item' ),
                    onNext: undefined !== next ? fields => this.editItem( fields, next ) : null,
                    fields: {
                        roundup: item.data,
                    },
                    insertCallback: ( fields ) => {
                        this.editItem( fields );
                    }
                }}
            />
        );
    }

    renderFooter() {
        const { savingChanges, saveResult } = this.state;
        // Text still being typed in a text item counts: Save publishes it first.
        const changesMade = this.changesMade() || this.state.pendingEdits;
        const unusable = this.state.loadingList || null !== this.state.loadFailure;

        return (
            <Fragment>
                <span className="wprm-admin-modal-list-save-status">
                    {
                        'failed' === saveResult
                        &&
                        <RequestFailureInline
                            as="span"
                            failure={ this.state.saveFailure }
                            lead={ __wprm( 'Couldn\'t save: %reason%' ) }
                            fallback={ __wprm( 'Couldn\'t save.' ) }
                            onRetry={ this.state.checkingMissing ? null : () => this.saveList( !! this.state.saveClose ) }
                        />
                    }
                    {
                        'not_saved' === saveResult && this.state.saveErrorMessage
                        &&
                        <span className="wprm-admin-modal-list-save-error" role="alert">{ this.state.saveErrorMessage }</span>
                    }
                    { ! savingChanges && ! saveResult && this.state.undo && <span role="status">
                        { this.state.undo.message } <button type="button" className="button-link" ref={ button => { this.undoButton = button; } } onClick={ () => this.undoRows() }>{ __wprm( 'Undo' ) }</button>
                    </span> }
                    { changesMade && ! savingChanges && ! saveResult && ! this.state.undo && <span role="status">{ __wprm( 'Unsaved changes' ) }</span> }
                    { 'waiting' === saveResult && <span role="status">{ __wprm( 'Still saving…' ) }</span> }
                    { 'ok' === saveResult && <span className="wprm-admin-modal-list-saved" role="status">{ __wprm( 'Saved' ) }</span> }
                </span>
                <button
                    type="button"
                    className="button button-compact"
                    onClick={ () => this.props.maybeCloseModal() }
                    disabled={ !! savingChanges }
                >
                    { changesMade ? __wprm( 'Cancel' ) : __wprm( 'Close' ) }
                </button>
                <button
                    type="button"
                    className="button button-compact"
                    onClick={ () => { this.saveList( false ) } }
                    disabled={ unusable || ! changesMade || !! savingChanges || this.state.checkingMissing }
                >
                    { 'save' === savingChanges ? __wprm( 'Saving…' ) : __wprm( 'Save' ) }
                </button>
                <button
                    type="button"
                    className="button button-primary button-compact"
                    onClick={ () => { this.saveList( true ) } }
                    disabled={ unusable || ! changesMade || !! savingChanges || this.state.checkingMissing }
                >
                    { 'close' === savingChanges ? __wprm( 'Saving…' ) : __wprm( 'Save & close' ) }
                </button>
            </Fragment>
        );
    }

    renderBody() {
        const idPrefix = ( this.props.titleId || 'wprm-admin-modal-list-title' ).replace( /-title$/, '' ) + '-list';

        if ( this.state.loadingList ) {
            return <div className="wprm-admin-modal-list-loading" role="status"><Loader /><span>{ __wprm( 'Loading list…' ) }</span></div>;
        }

        if ( null !== this.state.loadFailure ) {
            return (
                <div className="wprm-admin-modal-list-load-failed">
                    <RequestFailureInline
                        failure={ this.state.loadFailure || null }
                        lead={ __wprm( 'The list could not be loaded: %reason%' ) }
                        fallback={ __wprm( 'The list could not be loaded.' ) }
                        onRetry={ () => this.loadList() }
                    />
                </div>
            );
        }

        const { list } = this.state;

        return (
            <div
                className="wprm-admin-modal-list-fields"
                id="wprm-admin-modal-list-content"
                // Nothing changes while the list is being saved.
                inert={ this.state.savingChanges ? '' : undefined }
            >
                <ListGeneral
                    idPrefix={ idPrefix }
                    name={ list.name }
                    note={ list.note }
                    onListChange={ this.onListChange }
                />
                <div className="wprm-list-settings">
                    <button type="button" aria-expanded={ this.state.displayOpen } onClick={ () => this.setState( state => ( { displayOpen: ! state.displayOpen } ) ) }>
                        <strong>{ __wprm( 'Display & SEO' ) }</strong>
                        <span>{ wprm_admin.recipe_templates.modern[ list.template ]?.name || __wprm( 'Use default from settings' ) } · { list.metadata_output ? __wprm( 'ItemList on' ) : __wprm( 'ItemList off' ) }</span>
                        <span aria-hidden="true">{ this.state.displayOpen ? '−' : '+' }</span>
                    </button>
                    { this.state.displayOpen &&
                    <ListMetadata
                        idPrefix={ idPrefix }
                        template={ list.template }
                        metadata_output={ list.metadata_output }
                        metadata_name={ list.metadata_name }
                        metadata_description={ list.metadata_description }
                        onListChange={ this.onListChange }
                    />
                    }
                </div>
                <section className="wprm-admin-modal-list-section wprm-admin-modal-list-section-items" aria-label={ __wprm( 'Items' ) }>
                    {
                        list.meta_issues && list.meta_issues.items
                        &&
                        <p className="wprm-admin-modal-list-unreadable" role="alert">
                            { __wprm( 'The items stored for this list could not be read, probably because another plugin or an import changed how they are stored. They show empty. Saving keeps them as stored unless you add items. Adding items replaces the stored version, and the site keeps a backup of it.' ) }
                        </p>
                    }
                    <ListItems
                        ref={ this.listItems }
                        items={ list.items }
                        // After a save the site numbers the items anew: their text editors start
                        // over from the saved list instead of showing what another row had.
                        saveGeneration={ this.state.forceRerender }
                        openSecondaryModal={ this.props.openSecondaryModal }
                        postCache={ this.postCache }
                        onEditItem={ this.onEditItem }
                        onAddItem={ this.onAddItem }
                        onRemove={ index => this.removeItem( index ) }
                        onListChange={ this.onListChange }
                        onCheckingMissing={ this.onCheckingMissing }
                    />
                </section>
            </div>
        );
    }

    render() {
        if ( false !== this.state.editingItem ) {
            const { editingItem, list } = this.state;

            if ( editingItem.preview || editingItem.picker || ( list.items && list.items.hasOwnProperty( editingItem.index ) ) ) {
                return this.renderItem();
            }
        }

        return (
            <DialogContents
                titleId={ this.props.titleId }
                title={ this.title() }
                headerActions={ this.state.list.items?.length > 0 && ! this.state.loadingList && ! this.state.loadFailure ?
                    <button type="button" className="button button-compact" disabled={ !! this.state.savingChanges || this.state.checkingMissing } onClick={ () => this.openItem( { preview: true } ) }>{ __wprm( 'Preview' ) }</button> : null }
                onClose={ () => this.props.maybeCloseModal() }
                busy={ !! this.state.savingChanges }
                footer={ this.renderFooter() }
            >
                <EditSessionContext.Provider value={ this.editSession }>
                    { /* The List template dropdown stays in the window: Escape closes only it, and it closes when the body scrolls. */ }
                    <SelectMenuContext.Provider value={ fixedDialogSelectMenu }>
                        { /* The text items' toolbars show at the field, in their compact form. */ }
                        <FieldToolbarContext.Provider value={ true }>
                            <div ref={ this.body } className="wprm-admin-modal-list-body">
                                { this.renderBody() }
                            </div>
                        </FieldToolbarContext.Provider>
                    </SelectMenuContext.Provider>
                </EditSessionContext.Provider>
            </DialogContents>
        );
    }
}
