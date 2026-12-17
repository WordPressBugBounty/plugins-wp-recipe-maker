import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';

import Api from 'Shared/Api';
import { __wprm } from 'Shared/Translations';
import { alertDialog, confirmDialog, promptDialog } from '../../general/Dialog';
import EditorDialog from '../shell/EditorDialog';
import { keepFocusOnPress, useLayer } from '../shell/layers';
import { toSnippetHtml } from './content';
import './snippets.scss';

const SnippetsContext = createContext( null );
export const useSnippets = () => useContext( SnippetsContext );

export const SnippetsProvider = ( { children } ) => {
    const [ snippets, setSnippets ] = useState( [] );
    const [ status, setStatus ] = useState( 'loading' );
    const [ managing, setManaging ] = useState( false );
    const notesEditor = useRef( null );
    const items = useRef( snippets );
    items.current = snippets;
    const alive = useRef( true );
    const requestGeneration = useRef( 0 );

    const service = useMemo( () => {
        let queue = Promise.resolve();
        const perform = async ( run ) => {
            const generation = ++requestGeneration.current;
            setStatus( 'loading' );
            let data;
            try { data = await run(); } catch ( e ) { data = false; }
            if ( alive.current && generation === requestGeneration.current ) {
                if ( data && Array.isArray( data.snippets ) ) {
                    items.current = data.snippets;
                    setSnippets( data.snippets );
                    setStatus( 'ready' );
                } else {
                    setStatus( 'error' );
                }
            }
            return !! ( data && Array.isArray( data.snippets ) );
        };
        const request = ( run ) => {
            queue = queue.then( () => perform( run ) );
            return queue;
        };
        const save = async ( snippet ) => {
            const ok = await request( () => Api.modal.saveSnippet( { ...snippet, content: toSnippetHtml( snippet.content ) } ) );
            if ( ! ok && alive.current ) {
                await alertDialog( { message: __wprm( 'The snippet could not be saved. Please try again. You can edit only your own snippets unless you are an administrator.' ) } );
            }
            return ok;
        };
        return {
            notesEditor,
            getItems: () => items.current,
            refresh: () => request( () => Api.modal.getSnippets() ),
            // With create, the manager opens straight on the form for a new snippet.
            manage: ( { create = false } = {} ) => setManaging( { create } ),
            save,
            // release: removes the highlight that keeps the selection visible during the prompt.
            saveSelection: async ( html, release = () => {} ) => {
                let name;
                try {
                    if ( ! html || ! html.trim() ) {
                        await alertDialog( { message: __wprm( 'Select some text to save as a snippet.' ) } );
                        return;
                    }
                    name = await promptDialog( { title: __wprm( 'Save as snippet' ), label: __wprm( 'Snippet name' ), value: '' } );
                } finally {
                    release();
                }
                if ( name && name.trim() ) { await save( { name, content: html } ); }
            },
            remove: async ( snippet ) => {
                if ( ! await confirmDialog( { title: __wprm( 'Delete snippet' ), message: snippet.name, destructive: true } ) ) { return false; }
                const ok = await request( () => Api.modal.deleteSnippet( snippet.id ) );
                if ( ! ok && alive.current ) { await alertDialog( { message: __wprm( 'The snippet could not be deleted. Please try again.' ) } ); }
                return ok;
            },
        };
    }, [] );

    useEffect( () => {
        alive.current = true;
        service.refresh();
        return () => { alive.current = false; };
    }, [] );

    return <SnippetsContext.Provider value={ { ...service, snippets, status, managing, closeManager: () => setManaging( false ) } }>
        { children }
    </SnippetsContext.Provider>;
};

/** Where the editor shows the snippet manager: inside `.wprm-recipe-editor`, like its other dialogs. */
export const SnippetManagerHost = () => {
    const snippets = useSnippets();
    return snippets && snippets.managing ? <SnippetManager create={ snippets.managing.create } onClose={ snippets.closeManager } /> : null;
};

const noop = () => {};

// A selection of only empty tags (a caret between paragraphs) has nothing to save.
const hasContent = ( html ) => !! html && ( /<img\b/i.test( html ) || '' !== html.replace( /<[^>]*>/g, '' ).replace( /&nbsp;|\s/g, '' ) );

export const NotesSnippets = () => {
    const snippets = useSnippets();
    const [ open, setOpen ] = useState( false );
    const menu = useRef( null );
    const trigger = useRef( null );
    const selection = useRef( '' );
    // Removes the highlight that keeps the selection visible while the menu has focus.
    const release = useRef( noop );
    const [ hasSelection, setHasSelection ] = useState( false );
    useLayer( menu, { open, onDismiss: () => setOpen( false ), trapFocus: true } );
    useEffect( () => {
        if ( ! open ) { release.current(); release.current = noop; }
    }, [ open ] );
    useEffect( () => () => release.current(), [] );
    if ( ! snippets ) { return null; }

    const captureSelection = () => {
        const editor = snippets.notesEditor.current;
        selection.current = editor ? editor.getSelectionHtml() : '';
        const has = hasContent( selection.current );
        setHasSelection( has );
        release.current();
        release.current = has && editor && editor.highlightSelection ? editor.highlightSelection() : noop;
    };
    const hasSnippets = snippets.snippets.length > 0;
    return <span className="wprm-recipe-editor-tools wprm-recipe-snippets">
        <button ref={ trigger } type="button" className="button-link wprm-recipe-editor-header-link" aria-haspopup="true" aria-expanded={ open }
            onMouseDown={ ( event ) => { captureSelection(); event.preventDefault(); } }
            onClick={ () => { if ( ! open ) { captureSelection(); snippets.refresh(); } setOpen( ! open ); } }>{ __wprm( 'Snippets' ) }</button>
        { /* Like the other menus it closes when focus leaves, also into the Notes editor's
             iframe: the selection it offers to save is read when it opens. */ }
        { open && <div ref={ menu } className="wprm-recipe-editor-popover wprm-recipe-editor-popover-right" aria-label={ __wprm( 'Snippets' ) } tabIndex={ -1 }
            onMouseDown={ keepFocusOnPress }
            onBlur={ ( e ) => {
                if ( ! e.currentTarget.contains( e.relatedTarget ) && e.relatedTarget !== trigger.current ) { setOpen( false ); }
            } }>
            { /* A refresh keeps the list it has, so the rows don't move under the pointer. */ }
            { 'loading' === snippets.status && ! hasSnippets && <p className="wprm-recipe-snippets-text" role="status">{ __wprm( 'Loading snippets…' ) }</p> }
            { 'error' === snippets.status && <p className="wprm-recipe-snippets-text" role="alert">{ __wprm( 'Snippets could not be loaded.' ) } <button type="button" className="button-link" onClick={ snippets.refresh }>{ __wprm( 'Try again' ) }</button></p> }
            { 'ready' === snippets.status && ! hasSnippets && <p className="wprm-recipe-snippets-text">{ __wprm( 'Save text you reuse, like a storage tip or an allergy note, and insert it into any recipe.' ) }</p> }
            { snippets.snippets.map( ( snippet ) => <button key={ snippet.id } type="button" className="wprm-recipe-snippet-insert" onClick={ () => {
                const editor = snippets.notesEditor.current;
                if ( editor ) { editor.insertContent( snippet.content ); }
                setOpen( false );
            } }>{ snippet.name }</button> ) }
            <hr />
            { /* Saving needs a selection, so without one the menu says how to make one. */ }
            { hasSelection
                ? <button type="button" className="wprm-recipe-snippets-action" onClick={ () => {
                    // The prompt takes over the highlight and removes it when it closes.
                    const keep = release.current;
                    release.current = noop;
                    setOpen( false );
                    snippets.saveSelection( selection.current, keep );
                } }>{ __wprm( 'Save selection as snippet…' ) }</button>
                : <p className="wprm-recipe-snippets-text wprm-recipe-snippets-hint">{ __wprm( 'Select text in your notes to save it as a snippet.' ) }</p> }
            { hasSnippets
                ? <button type="button" className="wprm-recipe-snippets-action" onClick={ () => { setOpen( false ); snippets.manage(); } }>{ __wprm( 'Manage snippets…' ) }</button>
                : <button type="button" className="wprm-recipe-snippets-action" onClick={ () => { setOpen( false ); snippets.manage( { create: true } ); } }>{ __wprm( 'New snippet…' ) }</button> }
        </div> }
    </span>;
};

// The snippet's text without its markup, to recognise it by in the list.
const excerptOf = ( html ) => {
    try {
        return ( new DOMParser().parseFromString( html || '', 'text/html' ).body.textContent || '' ).replace( /\s+/g, ' ' ).trim();
    } catch ( e ) {
        return '';
    }
};

/**
 * Snippets in a dialog over the editor: the list, with Edit and Delete for the snippets this
 * user may change, and the form for a new or edited one.
 *
 * @param {Object}   props
 * @param {boolean}  props.create  Open on the form for a new snippet, from the Snippets menu.
 *                                 Saving or cancelling it then closes the dialog.
 * @param {Function} props.onClose Close the dialog.
 */
const SnippetManager = ( { create, onClose } ) => {
    const service = useSnippets();
    const body = useRef( null );
    const [ draft, setDraft ] = useState( create ? { name: '', content: '' } : null );
    const [ saving, setSaving ] = useState( false );

    // Save, cancel and delete remove the focused control: keep the keyboard in the dialog.
    const focusClose = () => {
        const dialog = body.current && body.current.closest( '.wprm-recipe-editor-dialog' );
        const close = dialog && dialog.querySelector( '.wprm-recipe-editor-dialog-close' );
        if ( close ) { close.focus(); }
    };
    const backToList = () => {
        if ( create ) { onClose(); return; }
        setDraft( null );
        focusClose();
    };
    const canSave = draft && ! saving && draft.name.trim() && draft.content.trim();
    const saveDraft = async () => {
        if ( ! canSave ) { return; }
        setSaving( true );
        const saved = await service.save( draft );
        setSaving( false );
        if ( saved ) { backToList(); }
    };

    let title = __wprm( 'Manage snippets' );
    if ( draft ) { title = draft.id ? __wprm( 'Edit snippet' ) : __wprm( 'New snippet' ); }

    return <EditorDialog
        id="snippets"
        className="wprm-recipe-snippets-dialog"
        title={ title }
        initialFocus={ create ? '.wprm-recipe-snippet-form input' : null }
        onClose={ onClose }
        footer={ draft ? <>
            <span className="wprm-recipe-editor-dialog-grow"></span>
            <button type="button" className="button button-compact" disabled={ saving } onClick={ backToList }>{ __wprm( 'Cancel' ) }</button>
            <button type="button" className="button button-primary button-compact" disabled={ ! canSave } onClick={ saveDraft }>{ saving ? __wprm( 'Saving…' ) : __wprm( 'Save snippet' ) }</button>
        </> : <>
            <span className="wprm-recipe-editor-dialog-grow"></span>
            <button type="button" className="button button-compact" onClick={ () => setDraft( { name: '', content: '' } ) }>{ __wprm( 'New snippet' ) }</button>
        </> }
    >
        <div ref={ body }>
            { 'error' === service.status && <p className="wprm-recipe-snippets-error" role="alert">{ __wprm( 'Snippets could not be updated.' ) } <button type="button" className="button-link" onClick={ service.refresh }>{ __wprm( 'Try again' ) }</button></p> }
            { draft ? <div className="wprm-recipe-snippet-form">
                <div className="wprm-recipe-snippet-form-field">
                    <label htmlFor="wprm-recipe-snippet-name">{ __wprm( 'Snippet name' ) }</label>
                    <input id="wprm-recipe-snippet-name" autoFocus type="text" maxLength={ 200 } value={ draft.name } onChange={ ( e ) => setDraft( { ...draft, name: e.target.value } ) }
                        onKeyDown={ ( e ) => { if ( 'Enter' === e.key ) { e.preventDefault(); saveDraft(); } } } />
                </div>
                <div className="wprm-recipe-snippet-form-field">
                    <label htmlFor="wprm-recipe-snippet-content">{ __wprm( 'Content (HTML)' ) }</label>
                    <textarea id="wprm-recipe-snippet-content" rows={ 8 } spellCheck={ false } value={ draft.content } onChange={ ( e ) => setDraft( { ...draft, content: e.target.value } ) } />
                </div>
            </div> : <>
                <p className="wprm-recipe-snippets-intro">{ __wprm( 'Shared with everyone who can edit recipes. Inserting a snippet copies its text, so editing it here doesn\'t change recipes that already use it.' ) }</p>
                { 'ready' === service.status && ! service.snippets.length && <p className="wprm-recipe-snippets-empty">{ __wprm( 'No snippets yet.' ) }</p> }
                { 0 < service.snippets.length && <ul className="wprm-recipe-snippets-list">{ service.snippets.map( ( snippet ) => {
                    const nameId = `wprm-recipe-snippet-${ snippet.id }-name`;
                    const excerpt = excerptOf( snippet.content );
                    return <li key={ snippet.id }>
                        <span className="wprm-recipe-snippets-item">
                            <span id={ nameId } className="wprm-recipe-snippets-name">{ snippet.name }</span>
                            { excerpt && <span className="wprm-recipe-snippets-excerpt">{ excerpt }</span> }
                        </span>
                        { snippet.can_edit && <span className="wprm-recipe-snippets-actions">
                            <button type="button" className="button-link" aria-describedby={ nameId } onClick={ () => setDraft( { id: snippet.id, name: snippet.name, content: snippet.content } ) }>{ __wprm( 'Edit' ) }</button>
                            <button type="button" className="button-link button-link-delete" aria-describedby={ nameId } disabled={ 'loading' === service.status } onClick={ async () => { if ( await service.remove( snippet ) ) { focusClose(); } } }>{ __wprm( 'Delete' ) }</button>
                        </span> }
                    </li>;
                } ) }</ul> }
            </> }
        </div>
    </EditorDialog>;
};
