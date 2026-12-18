import React, { Component } from 'react';
import Modal from 'react-modal';
import DialogHost from './general/Dialog';

// Only if modal is on page.
if ( document.getElementById( 'wprm-admin-modal' ) ) {
    Modal.setAppElement( '#wprm-admin-modal' );
}

import '../../css/admin/modal/app.scss';
import '../../css/admin/modal/general/fields.scss';
import '../../css/admin/modal/general/frame.scss';
import '../../css/admin/modal/general/dialog-form.scss';

import ErrorBoundary from 'Shared/ErrorBoundary';
import { takeUnmountBackup } from './recipe/backup/backup';
import { ModalConfigProvider } from './config';
import { __wprm } from 'Shared/Translations';
const { hooks } = WPRecipeMakerAdmin['wp-recipe-maker/dist/shared'];

import BulkEdit from './bulk-edit';
import Idea from './idea';
import InputFields from './input-fields';
import List from './list';
import Menu from './menu';
import Recipe from './recipe';
import { YouTubeSetup } from './recipe/YouTubeSetup';
import Roundup from './roundup';
import Select from './select';
import Taxonomy from './taxonomy';
import AddRecipeToPost from './add-recipe-to-post';
import OnboardingPlace from './onboarding/Place';
import GoBack from './go-back';
import KitchenConnect from './kitchen/Connect';

const contentBlocks = {
    'bulk-edit': BulkEdit,
    idea: Idea,
    'input-fields': InputFields,
    list: List,
    menu: Menu,
    recipe: Recipe,
    'youtube-setup': YouTubeSetup,
    roundup: Roundup,
    select: Select,
    taxonomy: Taxonomy,
    'add-recipe-to-post': AddRecipeToPost,
    'onboarding-place': OnboardingPlace,
    'go-back': GoBack,
    'kitchen-connect': KitchenConnect,
};

/**
 * The recipe editor's dialog frame for a window that asks for it, at any level: a content
 * block with a static `dialogFrame`, `true` or `{ size: 'wide' }`. The window gets the
 * editor's look (css/admin/modal/general/frame.scss) and the content a `titleId`, for the
 * title it draws with general/DialogContents.js. Content from add-ons and Premium asks the
 * same way, without needing anything from Free's bundle; on an older Free it gets no
 * `titleId` and can draw its old header and footer instead.
 *
 * @param {Function} Content   The content block.
 * @param {string}   level     'primary', 'secondary' or 'tertiary'.
 * @param {string}   className The window's classes without the frame.
 * @return {Object} { className, aria, titleId } for the window and its content.
 */
const getFrame = ( Content, level, className ) => {
    const frame = Content ? Content.dialogFrame : false;

    if ( ! frame ) {
        return { className };
    }

    const titleId = `wprm-admin-modal-${ level }-title`;
    const size = 'object' === typeof frame && frame.size ? ` wprm-admin-modal-frame-${ frame.size }` : '';

    return {
        className: `${ className } wprm-admin-modal-frame${ size } wprm-recipe-editor-panel wprm-recipe-editor-dialog`,
        aria: { labelledby: titleId },
        // Only read when the title is missing, like after a crash of the content.
        label: __wprm( 'Dialog' ),
        titleId,
    };
};

export default class App extends Component {
    constructor() {
        super();
    
        this.state = {
            modalIsOpen: false,
            mode: '',
            args: {},
            openCounter: 0,
            secondaryModalIsOpen: false,
            secondaryMode: '',
            secondaryArgs: {},
            tertiaryModalIsOpen: false,
            tertiaryMode: '',
            tertiaryArgs: {},
        };

        // Every opening of a secondary or tertiary window, also one that replaces a window of
        // the same type: React keeps that content, so its ref alone doesn't tell them apart.
        this.openings = [ 0, 0 ];

        this.content = React.createRef();
        this.secondaryContent = React.createRef();
        this.tertiaryContent = React.createRef();

        this.onBeforeUnload = this.onBeforeUnload.bind(this);
        this.close = this.close.bind(this);
        this.closeIfAllowed = this.closeIfAllowed.bind(this);
        this.crashWorkNote = this.crashWorkNote.bind(this);
        this.openSecondary = this.openSecondary.bind(this);
        this.closeSecondary = this.closeSecondary.bind(this);
        this.closeSecondaryIfAllowed = this.closeSecondaryIfAllowed.bind(this);
        this.openTertiary = this.openTertiary.bind(this);
        this.closeTertiary = this.closeTertiary.bind(this);
        this.closeTertiaryIfAllowed = this.closeTertiaryIfAllowed.bind(this);
    }

    componentDidUpdate() {
        this.nameUnframedWindows();
    }

    /**
     * A window without the dialog frame, like the Product window of an older Premium, draws its
     * own heading: it names the window too, for screen readers. With the frame, the content
     * names it by `titleId`.
     */
    nameUnframedWindows() {
        ( this.windowElements || [] ).forEach( ( element, level ) => {
            if ( ! element || ! element.isConnected || element.classList.contains( 'wprm-admin-modal-frame' ) ) {
                return;
            }

            const heading = element.querySelector( 'h1, h2, h3' );

            if ( ! heading ) {
                return;
            }

            // A heading with buttons in it, like Roundup's Preview: its text alone.
            if ( heading.querySelector( 'button, a, input, select, textarea' ) ) {
                const text = heading.cloneNode( true );
                text.querySelectorAll( 'button, a, input, select, textarea' ).forEach( ( control ) => control.remove() );
                const label = text.textContent.replace( /\s+/g, ' ' ).trim();

                element.removeAttribute( 'aria-labelledby' );
                if ( label && label !== element.getAttribute( 'aria-label' ) ) {
                    element.setAttribute( 'aria-label', label );
                }
                return;
            }

            if ( ! heading.id ) {
                heading.id = `wprm-admin-modal-heading-${ level }-${ Date.now() }`;
            }
            if ( heading.id !== element.getAttribute( 'aria-labelledby' ) ) {
                element.setAttribute( 'aria-labelledby', heading.id );
            }
        } );
    }

    /**
     * After the editor crashed: what happened to its unsaved changes (recipe/index.js writes the
     * waiting backup when it goes). Other modals keep nothing, so they say nothing.
     *
     * @return {string}
     */
    crashWorkNote() {
        // Only what the editor of this opening noted: a recipe that was replaced by this one
        // (open( 'recipe', args, true )) notes its own backup as it goes, after this one started.
        const backup = takeUnmountBackup( this.state.args );

        if ( 'recipe' !== this.state.mode || ! backup || null === backup.kept ) {
            return '';
        }
        if ( ! backup.kept ) {
            return __wprm( 'Your unsaved changes to this recipe could not be kept on this device. Reloading the page loses them.' );
        }
        return backup.isNew
            ? __wprm( 'Your unsaved changes to this recipe are kept on this device. After reloading, start a new recipe to get them back.' )
            : __wprm( 'Your unsaved changes to this recipe are kept on this device. After reloading, open the recipe again to get them back.' );
    }

    open( mode, args = {}, forceOpen = false ) {
        if ( forceOpen || ! this.state.modalIsOpen ) {
            // What an earlier editor noted about its unsaved changes is not about this opening.
            takeUnmountBackup();
            this.setState({
                modalIsOpen: true,
                mode,
                args,
                // Gives the content a new key, so opening while open starts from the new args.
                openCounter: this.state.openCounter + 1,
                secondaryModalIsOpen: false,
                tertiaryModalIsOpen: false,
            }, () => {
                // Don't set onbeforeunload for simple modals that don't have unsaved changes
                const simpleModals = [ 'add-recipe-to-post', 'select' ];
                if ( ! simpleModals.includes( mode ) ) {
                    window.onbeforeunload = this.onBeforeUnload;
                }
            });
        }
    }

    /**
     * Ask before leaving the page while a modal is open. Content with hasUnsavedChanges(),
     * like the recipe editor, only asks when something would be lost; other content and
     * content that isn't there, like after an error, always ask.
     *
     * @return {string|undefined} The question, or nothing to leave without asking.
     */
    onBeforeUnload() {
        const open = [ this.content.current ];

        if ( this.state.secondaryModalIsOpen ) {
            open.push( this.secondaryContent.current );
        }
        if ( this.state.tertiaryModalIsOpen ) {
            open.push( this.tertiaryContent.current );
        }

        const wouldLoseChanges = open.some( ( content ) => ! content || 'function' !== typeof content.hasUnsavedChanges || content.hasUnsavedChanges() );

        return wouldLoseChanges ? __wprm( 'Are you sure you want to leave this page?' ) : undefined;
    }

    close(callback = false) {
        // Store closeCallback before closing
        const closeCallback = this.state.args && this.state.args.closeCallback && 'function' === typeof this.state.args.closeCallback ? this.state.args.closeCallback : false;
        
        this.setState({
            modalIsOpen: false,
            secondaryModalIsOpen: false,
            tertiaryModalIsOpen: false,
        }, () => {
            window.onbeforeunload = null;
            
            // Call the provided callback first
            if ( 'function' === typeof callback ) {
                callback();
            }
            
            // Then call closeCallback if provided (after modal is closed)
            if ( closeCallback ) {
                closeCallback();
            }

            // Whatever was open: the editor's own page closes with it (admin-modal/frame.js).
            if ( 'function' === typeof this.props.onClosed ) {
                this.props.onClosed();
            }
        });
    }

    /**
     * The open windows, from the editor up: the content of each, false when closed.
     *
     * @return {Array}
     */
    openStack() {
        return [
            this.state.modalIsOpen && this.content.current,
            this.state.secondaryModalIsOpen && this.secondaryContent.current,
            this.state.tertiaryModalIsOpen && this.tertiaryContent.current,
        ];
    }

    /**
     * Which opening each window is: a window replaced by another one is not the window asked.
     *
     * @return {Array}
     */
    openingsNow() {
        return [
            this.state.modalIsOpen && this.state.openCounter,
            this.state.secondaryModalIsOpen && this.openings[0],
            this.state.tertiaryModalIsOpen && this.openings[1],
        ];
    }

    /**
     * Ask the given windows, top first, whether they may close: a save they are waiting for or
     * a change they hold is not lost along with the window below. One question at a time, for
     * every window: another close while one is asked does nothing. When the windows changed
     * while a question was open, like one that opened on top, nothing closes.
     *
     * @param {number}   from  Index in openStack() of the lowest window to close.
     * @param {Function} close Closes them, called when they may.
     * @return {Promise<boolean>} Whether they closed.
     */
    async allowCloseFrom( from, close ) {
        if ( this.closeGuardPending ) {
            return false;
        }

        const stack = this.openStack();
        const openings = this.openingsNow();
        const unchanged = () => {
            const now = this.openStack();
            const openingsNow = this.openingsNow();
            return stack.every( ( content, index ) => content === now[ index ] && openings[ index ] === openingsNow[ index ] );
        };

        this.closeGuardPending = true;
        try {
            for ( let level = stack.length - 1; level >= from; level-- ) {
                const content = stack[ level ];

                if ( ! content ) {
                    continue;
                }

                const allowed = 'function' !== typeof content.allowCloseModal || await content.allowCloseModal();

                if ( ! allowed || ! unchanged() ) {
                    return false;
                }
            }

            if ( ! unchanged() ) {
                return false;
            }

            // Only now the windows know they go, like the editor that drops its backup when its
            // changes were let go: a close that was called off leaves them as they were. They
            // close right away, so no window opens between this check and the close.
            for ( let level = stack.length - 1; level >= from; level-- ) {
                if ( stack[ level ] && 'function' === typeof stack[ level ].closeAllowed ) {
                    stack[ level ].closeAllowed();
                }
            }

            close();
            return true;
        } finally {
            this.closeGuardPending = false;
        }
    }

    async closeIfAllowed(callback = false) {
        // Closing the editor closes the windows on top of it too: they decide first.
        await this.allowCloseFrom( 0, () => this.close(callback) );
    }
    openSecondary( mode, args = {} ) {
        this.openings = [ this.openings[0] + 1, this.openings[1] ];
        this.setState({
            secondaryModalIsOpen: true,
            secondaryMode: mode,
            secondaryArgs: args,
            tertiaryModalIsOpen: false,
        });
    }

    closeSecondary(callback = false) { 
        this.setState({
            secondaryModalIsOpen: false,
            tertiaryModalIsOpen: false,
        }, () => {
            if ( 'function' === typeof callback ) {
                callback();
            }
        });
    }

    /**
     * The close a secondary or tertiary window gets: for its own opening, so a window that
     * finishes after another one replaced it doesn't close that one.
     *
     * @param {number} level   0 for secondary, 1 for tertiary.
     * @param {number} opening this.openings[ level ] when the window opened.
     * @return {Function}
     */
    closeOpening( level, opening ) {
        // The same function for every render of an opening.
        if ( ! this.openingCloses ) {
            this.openingCloses = [ {}, {} ];
        }
        if ( ! this.openingCloses[ level ][ opening ] ) {
            this.openingCloses[ level ] = {
                [ opening ]: ( callback = false ) => {
                    if ( opening !== this.openings[ level ] ) {
                        return Promise.resolve();
                    }
                    return 0 === level ? this.closeSecondaryIfAllowed( callback ) : this.closeTertiaryIfAllowed( callback );
                },
            };
        }

        return this.openingCloses[ level ][ opening ];
    }

    async closeSecondaryIfAllowed(callback = false) {
        await this.allowCloseFrom( 1, () => this.closeSecondary(callback) );
    }

    openTertiary( mode, args = {} ) {
        this.openings = [ this.openings[0], this.openings[1] + 1 ];
        this.setState({
            tertiaryModalIsOpen: true,
            tertiaryMode: mode,
            tertiaryArgs: args,
        });
    }

    closeTertiary(callback = false) {
        this.setState({
            tertiaryModalIsOpen: false,
        }, () => {
            if ( 'function' === typeof callback ) {
                callback();
            }
        });
    }

    async closeTertiaryIfAllowed(callback = false) {
        await this.allowCloseFrom( 2, () => this.closeTertiary(callback) );
    }

    addTextToEditor( text, editorId ) {
        if (typeof tinyMCE == 'undefined' || !tinyMCE.get(editorId) || tinyMCE.get(editorId).isHidden()) {
            var current = jQuery('textarea#' + editorId).val();
            jQuery('textarea#' + editorId).val(current + text);
        } else {
            tinyMCE.get(editorId).focus(true);
            tinyMCE.activeEditor.selection.collapse(false);
            tinyMCE.activeEditor.execCommand('mceInsertContent', false, text);
        }
    };

    refreshEditor( editorId ) {
        if ( typeof tinyMCE !== 'undefined' && tinyMCE.get(editorId) && !tinyMCE.get(editorId).isHidden() ) {
            tinyMCE.get(editorId).focus(true);
            tinyMCE.activeEditor.setContent(tinyMCE.activeEditor.getContent());
        }
    };

    render() {
        let allContentBlocks = hooks.applyFilters( 'modal', contentBlocks );
        let allRecipeContentBlocks = hooks.applyFilters( 'modalRecipe', {} );
        const Content = allContentBlocks.hasOwnProperty(this.state.mode) ? allContentBlocks[this.state.mode] : false;
        const SecondaryContent = allContentBlocks.hasOwnProperty(this.state.secondaryMode) ? allContentBlocks[this.state.secondaryMode] : 
                                 allRecipeContentBlocks.hasOwnProperty(this.state.secondaryMode) ? allRecipeContentBlocks[this.state.secondaryMode] : false;
        const TertiaryContent = allContentBlocks.hasOwnProperty(this.state.tertiaryMode) ? allContentBlocks[this.state.tertiaryMode] :
                                allRecipeContentBlocks.hasOwnProperty(this.state.tertiaryMode) ? allRecipeContentBlocks[this.state.tertiaryMode] : false;

        if ( ! Content ) {
            // Same position as below, so the host and its queued dialogs survive opening the modal.
            return <ModalConfigProvider><DialogHost /></ModalConfigProvider>;
        }

        const primaryOverlayClass = this.state.secondaryModalIsOpen 
            ? "wprm-admin-modal-overlay wprm-admin-modal-overlay-dimmed"
            : "wprm-admin-modal-overlay";
        const secondaryOverlayClass = this.state.tertiaryModalIsOpen
            ? "wprm-admin-modal-overlay-secondary wprm-admin-modal-overlay-dimmed"
            : "wprm-admin-modal-overlay-secondary";

        const primaryFrame = getFrame( Content, 'primary', `wprm-admin-modal wprm-admin-modal-${ this.state.mode } wp-core-ui` );
        const secondaryFrame = getFrame( SecondaryContent, 'secondary', `wprm-admin-modal wprm-admin-modal-secondary wprm-admin-modal-recipe wprm-admin-modal-${ this.state.secondaryMode } wp-core-ui` );
        const tertiaryFrame = getFrame( TertiaryContent, 'tertiary', `wprm-admin-modal wprm-admin-modal-tertiary wprm-admin-modal-${ this.state.tertiaryMode } wp-core-ui` );

        return (
            <ModalConfigProvider>
                <DialogHost />
                <Modal
                    isOpen={ this.state.modalIsOpen }
                    onRequestClose={ this.closeIfAllowed }
                    overlayClassName={ primaryOverlayClass }
                    aria={ primaryFrame.aria }
                    contentLabel={ primaryFrame.label }
                    className={ primaryFrame.className }
                    contentRef={ ( element ) => { this.windowElements = this.windowElements || []; this.windowElements[ 0 ] = element; this.nameUnframedWindows(); } }
                    onAfterOpen={ () => this.nameUnframedWindows() }
                >
                    { /* The same key as the content: a new opening starts without the crash notice of
                         the last one, and remounts nothing that did not remount before. */ }
                    <ErrorBoundary
                        key={ `${ this.state.mode }-${ this.state.openCounter }` }
                        module={ `Modal ${ this.state.mode }` }
                        workNote={ this.crashWorkNote }
                    >
                        <Content
                            key={ `${ this.state.mode }-${ this.state.openCounter }` }
                            ref={ this.content }
                            mode={ this.state.mode }
                            titleId={ primaryFrame.titleId }
                            args={ this.state.args }
                            maybeCloseModal={ this.closeIfAllowed }
                            openSecondaryModal={ this.openSecondary }
                        />
                    </ErrorBoundary>
                </Modal>
                
                { SecondaryContent && (
                    <Modal
                        isOpen={ this.state.secondaryModalIsOpen }
                        onRequestClose={ this.closeSecondaryIfAllowed }
                        overlayClassName={ secondaryOverlayClass }
                        aria={ secondaryFrame.aria }
                        contentLabel={ secondaryFrame.label }
                        className={ secondaryFrame.className }
                        contentRef={ ( element ) => { this.windowElements = this.windowElements || []; this.windowElements[ 1 ] = element; this.nameUnframedWindows(); } }
                        onAfterOpen={ () => this.nameUnframedWindows() }
                    >
                        { /* A key per opening: a window opened in place of one of the same type starts
                             from its own args, and what the other one still does stays its own. */ }
                        <ErrorBoundary module="SecondaryModal" key={ `secondary-${ this.openings[0] }` }>
                            <SecondaryContent
                                key={ `secondary-${ this.openings[0] }` }
                                ref={ this.secondaryContent }
                                mode={ this.state.secondaryMode }
                                args={ this.state.secondaryArgs }
                                maybeCloseModal={ this.closeOpening( 0, this.openings[0] ) }
                                { ...this.state.secondaryArgs }
                                // After the args, so the title the window is named by stays this one.
                                titleId={ secondaryFrame.titleId }
                                openSecondaryModal={ this.openTertiary }
                            />
                        </ErrorBoundary>
                    </Modal>
                )}

                { TertiaryContent && (
                    <Modal
                        isOpen={ this.state.tertiaryModalIsOpen }
                        onRequestClose={ this.closeTertiaryIfAllowed }
                        overlayClassName="wprm-admin-modal-overlay-tertiary"
                        aria={ tertiaryFrame.aria }
                        contentLabel={ tertiaryFrame.label }
                        className={ tertiaryFrame.className }
                        contentRef={ ( element ) => { this.windowElements = this.windowElements || []; this.windowElements[ 2 ] = element; this.nameUnframedWindows(); } }
                        onAfterOpen={ () => this.nameUnframedWindows() }
                    >
                        <ErrorBoundary module="TertiaryModal" key={ `tertiary-${ this.openings[1] }` }>
                            <TertiaryContent
                                key={ `tertiary-${ this.openings[1] }` }
                                ref={ this.tertiaryContent }
                                mode={ this.state.tertiaryMode }
                                args={ this.state.tertiaryArgs }
                                maybeCloseModal={ this.closeOpening( 1, this.openings[1] ) }
                                { ...this.state.tertiaryArgs }
                                // After the args, so the title the window is named by stays this one.
                                titleId={ tertiaryFrame.titleId }
                            />
                        </ErrorBoundary>
                    </Modal>
                )}
            </ModalConfigProvider>
        );
    }
}
