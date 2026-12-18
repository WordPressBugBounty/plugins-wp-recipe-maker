import React, { Component } from 'react';

import Loader from 'Shared/Loader';
import { EditSessionContext } from '../recipe/editing/flush';
import keepSelectionVisible from '../general/keep-selection';

export default class FieldTinymce extends Component {
    static contextType = EditSessionContext;

    constructor(props) {
        super(props);

        // Make sure each render gets a unique UID.
        const uid = parseInt( wprm_admin_modal.editor_uid );
        wprm_admin_modal.editor_uid = uid + 1;

        this.state = {
            editorHtml: false,
            editorId: `wprm-admin-modal-notes-editor-${uid}`,
        }

        this.initEditor = this.initEditor.bind(this);
        this.initTextarea = this.initTextarea.bind(this);
        this.initTinyMCE = this.initTinyMCE.bind(this);
        this.notifyReady = this.notifyReady.bind(this);
        this.insertContent = this.insertContent.bind(this);
        this.insertText = this.insertText.bind(this);
        this.syncValueFromProps = this.syncValueFromProps.bind(this);
        this.flushPendingChange = this.flushPendingChange.bind(this);
        this.getSelectionHtml = this.getSelectionHtml.bind(this);
        this.highlightSelection = this.highlightSelection.bind(this);

        this.textareaEventsAttached = false;
        this.isSyncingValue = false;
        this.hasPendingChange = false;
    }

    componentDidMount() {
        const editor = document.getElementById( 'wprm-admin-modal-notes-placeholder' );
        if ( ! editor ) {
            // Placeholder doesn't exist, can't initialize editor.
            return;
        }
        let editorHtml = editor.innerHTML;
        editorHtml = editorHtml.replace( /wprm-admin-modal-notes-editor/g, this.state.editorId );

        this.setState({
            editorHtml,
        });
    }

    componentDidUpdate( prevProps, prevState ) {
        if ( this.state.editorHtml && ! prevState.editorHtml ) {
            this.initEditor();
            return;
        }

        if ( prevProps.value !== this.props.value ) {
            this.syncValueFromProps();
        }
    }

    initEditor() {
        if ( typeof window.tinymce !== 'undefined' ) {
            this.initTinyMCE();
        } else {
            this.initTextarea();
        }
    }

    initTextarea() {
        const textarea = this.getTextarea();

        if ( typeof window.quicktags !== 'undefined' ) {
            try {
                window.quicktags( { id: this.state.editorId } );
            } catch(e) {
                // Needed for Divi compatibility.
            }
        }

        if ( textarea ) {
            textarea.value = this.getNormalizedValue();

            // The text tab's textarea is made from the page's editor template, so it gets the
            // field's visible label and hint here (props.labelledBy, props.describedBy: their ids).
            if ( this.props.labelledBy ) {
                textarea.setAttribute( 'aria-labelledby', this.props.labelledBy );
            }
            if ( this.props.describedBy ) {
                textarea.setAttribute( 'aria-describedby', this.props.describedBy );
            }

            if ( ! this.textareaEventsAttached ) {
                [ 'input', 'blur' ].forEach( ( event ) => {
                    textarea.addEventListener( event, () => {
                        if ( this.isSyncingValue ) {
                            return;
                        }

                        this.props.onChange( textarea.value );

                        if ( 'blur' === event && 'function' === typeof this.props.onBlur ) {
                            this.props.onBlur( textarea.value );
                        }
                    } );
                });
                this.textareaEventsAttached = true;
            }
        }

        this.notifyReady();
    }

    initTinyMCE() {
        // Clean up first.
        const container = document.getElementById( `wp-${this.state.editorId}-editor-container` );
        if ( ! container ) {
            // Container doesn't exist, fall back to textarea mode.
            this.initTextarea();
            return;
        }
        container.outerHTML = `<textarea id="${this.state.editorId}"></textarea>`;

        const $wrap = tinymce.$( `#wp-${this.state.editorId}-wrap` );
        if ( ! $wrap || $wrap.length === 0 ) {
            // Wrap doesn't exist, fall back to textarea mode.
            this.initTextarea();
            return;
        }

        // Force to text mode and init.
        $wrap.removeClass( 'tmce-active' ).addClass( 'html-active' );
        this.initTextarea();

        // Force to visual mode and init.
        $wrap.removeClass( 'html-active' ).addClass( 'tmce-active' );

        let args = {};
        if ( typeof window.tinyMCEPreInit !== 'undefined' && tinyMCEPreInit.hasOwnProperty('mceInit') && tinyMCEPreInit.mceInit.hasOwnProperty('wprm-admin-modal-notes-editor') ) {
            // Copy, so the shared settings WordPress printed aren't changed.
            args = { ...tinyMCEPreInit.mceInit['wprm-admin-modal-notes-editor'] };
        }
        if ( args.hasOwnProperty('body_class') ) {
            args.body_class = args.body_class.replace( /wprm-admin-modal-notes-editor/g, this.state.editorId );
        }
        args.selector = `#${this.state.editorId}`;

        // Attach the listeners while the editor is created. tinymce.init() can create it
        // after returning, and then tinymce.get() right after init finds nothing and typed
        // notes never reach the recipe.
        const previousSetup = args.setup;
        args.setup = ( editor ) => {
            if ( 'function' === typeof previousSetup ) {
                previousSetup( editor );
            }

            this.attachEditorListeners( editor );
        };

        window.tinymce.init( args );

        this.notifyReady();
    }

    attachEditorListeners( editor ) {
        // TinyMCE only reports a change on blur or a new undo level, so typed text can still
        // be pending when the recipe is saved or closed: register it with the edit session.
        editor.on('input ExecCommand paste', () => {
            if ( ! this.isSyncingValue && ! this.hasPendingChange ) {
                this.hasPendingChange = true;

                if ( this.context ) {
                    this.unregisterPendingEdit = this.context.register( this.flushPendingChange );
                }
            }
        });

        // Keys in the visual editor stay inside its iframe. Pass the editor's shortcuts and
        // Escape on to the modal, so ⌘S saves and Escape closes from Notes too (plan 8.5).
        editor.on('keydown', ( event ) => {
            const isSave = ( event.metaKey || event.ctrlKey ) && ! event.altKey && 's' === String( event.key ).toLowerCase();
            const container = document.getElementById( `wp-${ this.state.editorId }-wrap` ) || this.getTextarea();

            if ( ! container || ! ( isSave || 'Escape' === event.key ) ) {
                return;
            }

            if ( isSave ) {
                event.preventDefault();
            }

            container.dispatchEvent( new KeyboardEvent( 'keydown', {
                key: event.key,
                code: event.code,
                keyCode: event.keyCode,
                metaKey: event.metaKey,
                ctrlKey: event.ctrlKey,
                shiftKey: event.shiftKey,
                bubbles: true,
                cancelable: true,
            } ) );
        });

        editor.on('change', () => {
            if ( this.isSyncingValue ) {
                return;
            }

            this.clearPendingChange();

            // Safari adds an undo level, with a change, after the keys of ⌘S come up, while the
            // save is running. The same text again is not an edit.
            const content = editor.getContent();
            if ( content !== this.getNormalizedValue() ) {
                this.props.onChange( content );
            }
        });

        editor.on('blur', () => {
            if ( this.isSyncingValue ) {
                return;
            }

            if ( 'function' === typeof this.props.onBlur ) {
                this.props.onBlur( editor.getContent() );
            }
        });
    }

    clearPendingChange() {
        this.hasPendingChange = false;

        if ( this.unregisterPendingEdit ) {
            this.unregisterPendingEdit();
            this.unregisterPendingEdit = null;
        }
    }

    flushPendingChange() {
        const editor = this.getEditor();
        const hadPendingChange = this.hasPendingChange;

        this.clearPendingChange();

        if ( hadPendingChange && editor && ! editor.isHidden() ) {
            this.props.onChange( editor.getContent() );
        }
    }

    getTextarea() {
        return document.getElementById( this.state.editorId );
    }

    getEditor() {
        if ( typeof window.tinyMCE !== 'undefined' ) {
            return window.tinyMCE.get( this.state.editorId );
        }
        if ( typeof window.tinymce !== 'undefined' ) {
            return window.tinymce.get( this.state.editorId );
        }

        return false;
    }

    getNormalizedValue() {
        return 'string' === typeof this.props.value ? this.props.value : '';
    }

    syncValueFromProps() {
        const value = this.getNormalizedValue();
        const textarea = this.getTextarea();

        if ( textarea && textarea.value !== value ) {
            textarea.value = value;
        }

        const editor = this.getEditor();

        if ( editor && editor.getContent() !== value ) {
            this.isSyncingValue = true;

            editor.setContent( value );
            editor.save();

            window.setTimeout( () => {
                this.isSyncingValue = false;
            }, 0 );
        }
    }

    notifyReady() {
        if ( 'function' === typeof this.props.onReady ) {
            this.props.onReady({
                editorId: this.state.editorId,
                insertContent: this.insertContent,
                insertText: this.insertText,
                getSelectionHtml: this.getSelectionHtml,
                highlightSelection: this.highlightSelection,
            });
        }
    }

    /**
     * The selected content as HTML, '' without a selection. For "Save as snippet" in Notes
     * (docs/plans/archive/20.0.0-recipe-modal-phase-1.md, section 3.10).
     *
     * @return {string}
     */
    getSelectionHtml() {
        const editor = this.getEditor();

        if ( editor && ! editor.isHidden() ) {
            return editor.selection && ! editor.selection.isCollapsed() ? editor.selection.getContent() : '';
        }

        const textarea = this.getTextarea();
        if ( ! textarea || 'number' !== typeof textarea.selectionStart ) {
            return '';
        }

        return ( textarea.value || '' ).slice( textarea.selectionStart, textarea.selectionEnd );
    }

    /**
     * Keep the visual editor's selection visible while focus is elsewhere, like in the
     * Snippets menu. Not for the Text tab: a textarea can't show it without focus.
     *
     * @return {Function} Removes the highlight.
     */
    highlightSelection() {
        const editor = this.getEditor();

        if ( ! editor || editor.isHidden() || ! editor.selection || editor.selection.isCollapsed() ) {
            return () => {};
        }

        return keepSelectionVisible( editor.selection.getRng() );
    }

    insertContent( text ) {
        const editor = this.getEditor();

        // Right after the editor opens TinyMCE can still be starting, without a selection to
        // insert at: insert once it's ready.
        if ( editor && ! editor.initialized ) {
            editor.once( 'init', () => this.insertContent( text ) );
            return;
        }

        if ( editor && ! editor.isHidden() ) {
            editor.focus( true );
            editor.selection.collapse( false );
            editor.execCommand( 'mceInsertContent', false, text );
            this.props.onChange( editor.getContent() );
            return;
        }

        const textarea = this.getTextarea();
        if ( ! textarea ) {
            return;
        }

        const value = textarea.value || '';

        if ( 'number' === typeof textarea.selectionStart && 'number' === typeof textarea.selectionEnd ) {
            const start = textarea.selectionStart;
            const end = textarea.selectionEnd;

            textarea.value = `${ value.slice( 0, start ) }${ text }${ value.slice( end ) }`;

            const cursor = start + text.length;
            textarea.focus();
            textarea.setSelectionRange( cursor, cursor );
        } else {
            textarea.value = `${ value }${ text }`;
        }

        this.props.onChange( textarea.value );
    }

    /**
     * Insert plain text, like a tip's shortcode. insertContent() takes HTML, which the visual
     * editor parses: there "<", ">" and "&" are written as entities so they stay text. The Text
     * tab is the HTML itself and gets the text as it is, as if typed there.
     *
     * @param {string} text Plain text.
     */
    insertText( text ) {
        const editor = this.getEditor();

        // Visual or not is only known once TinyMCE is ready.
        if ( editor && ! editor.initialized ) {
            editor.once( 'init', () => this.insertText( text ) );
            return;
        }

        const visual = editor && ! editor.isHidden();
        this.insertContent( visual ? text.replace( /&/g, '&amp;' ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' ) : text );
    }
  
    componentWillUnmount() {
        this.clearPendingChange();

        if ( typeof window.tinyMCE !== 'undefined' ) {
            window.tinyMCE.remove(`#${this.state.editorId}`);
        }

        if ( 'function' === typeof this.props.onReady ) {
            this.props.onReady( false );
        }
    }
  
    render() {
        if ( ! this.state.editorHtml ) {
            return <Loader/>;
        }

        return (
            <div
                id="wprm-admin-modal-field-tinymce-container"
                dangerouslySetInnerHTML={ { __html: this.state.editorHtml } }
            />
        );
    }
}
