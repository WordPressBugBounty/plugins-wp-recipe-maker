// Marked as soon as this script runs (in the head), so the phone layout can start with the
// options closed instead of showing them for a moment. Without this script they stay open.
document.documentElement.classList.add( 'wprm-print-js' );

// Below this width the options are behind the Options button (docs/plans/archive/20.0.0-print-page-controls.md).
const PHONE_QUERY = '(max-width: 699.98px)';

// A visitor's own include choices and text size, in their browser only (plan 3.7). Per site: two
// WordPress sites in subfolders of one host share the browser's storage, so the key has the site's path.
const REMEMBER_KEY_PREFIX = 'wprm-print-choices';

// Print waits at most this long for the recipe card's choices to be applied, then prints what is there.
const READY_MAX_WAIT = 15000;

// What each include checkbox shows or hides. Used for the checkbox itself and for the PDF route.
const TOGGLE_TARGETS = {
    'wprm-print-toggle-recipe-image': '.wprm-recipe-image, .wprm-condition-field-image:not(.wprm-condition-inverse)',
    'wprm-print-toggle-recipe-equipment': '.wprm-recipe-equipment-container',
    'wprm-print-toggle-recipe-ingredient-media': '.wprm-recipe-ingredient-image',
    'wprm-print-toggle-recipe-instruction-media': '.wprm-recipe-instruction-media',
    'wprm-print-toggle-recipe-notes': '.wprm-recipe-notes-container',
    // The shortcode container holds the header and a template's box (Meadow) around the label.
    'wprm-print-toggle-recipe-nutrition': '.wprm-recipe-nutrition-header, .wprm-nutrition-label-container, .wprm-nutrition-label-shortcode-container, .wprm-condition-field-nutrition:not(.wprm-condition-inverse)',
    'wprm-print-toggle-qr': '.wprm-qr-code-container',
    'wprm-print-toggle-collection-name': '.wprmprc-container-header-container',
    'wprm-print-toggle-collection-description': '.wprmprc-collection-description',
    'wprm-print-toggle-collection-images': '.wprmprc-collection-item-image',
    'wprm-print-toggle-collection-servings': '.wprmprc-collection-item-servings',
    'wprm-print-toggle-collection-nutrition': '.wprmprc-collection-column-nutrition, .wprmprc-collection-item-nutrition',
    'wprm-print-toggle-collection-qr': '.wprmprc-collection-item-qr',
    'wprm-print-toggle-shopping-list-collection': '.wprmprc-shopping-list-collection',
    'wprm-print-toggle-shopping-list': '.wprmprc-shopping-list-list',
    'wprm-print-toggle-checked-items': '.wprmprc-shopping-list-list-ingredient-checked',
};

// Include checkboxes of a single recipe, offered only when the printed recipe has what they toggle.
const TOGGLE_PRESENCE = {
    'wprm-print-toggle-recipe-image': '.wprm-recipe-image',
    'wprm-print-toggle-recipe-equipment': '.wprm-recipe-equipment-container',
    'wprm-print-toggle-recipe-ingredient-media': '.wprm-recipe-ingredient-image',
    'wprm-print-toggle-recipe-instruction-media': '.wprm-recipe-instruction-media',
    'wprm-print-toggle-recipe-notes': '.wprm-recipe-notes-container',
    'wprm-print-toggle-recipe-nutrition': '.wprm-nutrition-label-container',
    'wprm-print-toggle-qr': '.wprm-qr-code-container',
};

window.WPRMPrint = {
    args: {},
    setArgs( args ) {
        this.args = args;
        this.maybeSetBackUrl( args );
        document.dispatchEvent( new Event( 'wprmPrintArgs' ) );
    },
	maybeSetBackUrl( args ) {
        if ( ! args || 'string' !== typeof args.backUrl || ! args.backUrl ) {
            return;
        }

        const backButton = document.querySelector( '#wprm-print-button-back' );

        if ( ! backButton ) {
            return;
        }

        try {
            const backUrl = new URL( args.backUrl, window.location.href );

            if ( backUrl.origin === window.location.origin ) {
                backButton.href = backUrl.href;
            }
        } catch {
            // Keep the server-rendered fallback URL.
        }
    },
	init() {
        this.checkToggles();

        // On click print button.
        const printButton = document.querySelector( '#wprm-print-button-print' );
        if ( printButton ) {
            printButton.addEventListener( 'click', (e) => {
                e.preventDefault();
                this.onClickPrint();
            });
        }

        // Explain the workaround when printing is likely blocked by an in-app browser.
        this.maybeShowInAppNotice();

        // A visitor's own earlier choices, before the checkboxes are applied.
        this.applyRememberedToggles();

        // On click toggle.
        const toggles = [ ...document.querySelectorAll( '.wprm-print-toggle' )];

        for ( let toggle of toggles ) {
            // Event listener.
            toggle.addEventListener( 'change', (e) => {
                this.onClickToggle( toggle );
                this.rememberToggle( toggle );
            });

            // Initial state.
            this.onClickToggle( toggle );
        }

        // On click Email.
        const emailButton = document.querySelector( '#wprm-print-button-email' );
        if ( emailButton ) {
            // The server already put the mail link in the href; this one also has what the address bar has now.
            emailButton.href = this.getEmailLink();
            emailButton.addEventListener( 'click', (e) => {
                e.preventDefault();
                this.onClickEmail();
            });
        }

        // On click Email Me (the "Email me this recipe" form of Email Collection).
        const emailMeButton = document.querySelector( '#wprm-print-button-email-me' );
        if ( emailMeButton ) {
            emailMeButton.addEventListener( 'click', (e) => {
                e.preventDefault();
                this.onClickEmailMe( emailMeButton );
            });
        }

        // On click PDF.
        const pdfButton = document.querySelector( '#wprm-print-button-pdf' );
        if ( pdfButton ) {
            pdfButton.addEventListener( 'click', (e) => {
                e.preventDefault();
                this.onClickPdf();
            });

            // A link with the role of a button (as on master): Space presses it too.
            if ( 'A' === pdfButton.tagName ) {
                this.activateWithSpace( pdfButton );
            }
        }

        // Size changer.
        this.sizeChanger = document.querySelector( '#wprm-print-size-container' );
        this.initSizeChanger();

        // Add padding at bottom of recipe template to fit footer ad.
        const footerAd = document.querySelector( '#wprm-print-footer-ad' );
        if ( footerAd ) {
            const footerAdHeight = footerAd.offsetHeight;
            document.querySelector( 'body' ).style.paddingBottom = footerAdHeight + 'px';
        }

        // Optional remove links.
        if ( window.hasOwnProperty( 'wprm_print_settings' ) && window.wprm_print_settings.print_remove_links ) {
            this.removeLinks();
        }

        // Labelled groups, the phone's Options button and the line that stays in view.
        this.initHeader();

        // Trigger init event.
        document.dispatchEvent( new Event( 'wprmPrintInit' ) );

        // Check for print args set in local storage. Needs to happen after init.
        // Storage can be unavailable or hold invalid data, the opener's onload handler can still pass the args.
        let args = false;
        try {
            args = localStorage.getItem( 'wprmPrintArgs' );
            localStorage.removeItem( 'wprmPrintArgs' );
            args = args ? JSON.parse( args ) : false;
        } catch {
            args = false;
        }

        this.maybeSetStoredArgs( args );
    },
    maybeSetStoredArgs( args ) {
        if ( ! args || 'object' !== typeof args ) {
            return;
        }

        const hasArg = ( key ) => Object.prototype.hasOwnProperty.call( args, key );

        if ( hasArg( 'id' ) ) {
            const firstRecipe = document.querySelector( '#wprm-print-recipe-0' );
            const firstRecipeId = firstRecipe && firstRecipe.dataset.hasOwnProperty( 'recipeId' ) ? parseInt( firstRecipe.dataset.recipeId ) : false;

            if ( firstRecipeId && firstRecipeId === parseInt( args.id ) ) {
                this.setArgs( args );
            }
        } else if ( hasArg( 'collection' ) && hasArg( 'recipes' ) ) {
            const collectionPrintApp = document.querySelector( '#wprm-recipe-collections-print-app' );

            if ( collectionPrintApp ) {
                this.setArgs( args );
            }
        } else if ( 'shopping-list' === args.type && document.body.classList.contains( 'wprm-print-shopping-list' ) ) {
            this.setArgs( args );
        }
    },
    removeLinks() {
        const recipeCards = document.querySelectorAll( '#wprm-print-content .wprm-print-recipe' );

        for ( let recipeCard of recipeCards ) {
            const links = recipeCard.querySelectorAll( 'a:not(.wprm-recipe-link)' );

            for ( let link of links ) {
                link.outerHTML = '<span>' + link.innerHTML + '</span>';
            }
        }
    },
    checkToggles() {
        // Only offer a checkbox when the printed recipe has what it shows or hides.
        for ( let id of Object.keys( TOGGLE_PRESENCE ) ) {
            if ( ! document.querySelector( '#wprm-print-content ' + TOGGLE_PRESENCE[ id ].split( ', ' ).join( ', #wprm-print-content ' ) ) ) {
                const toggle = document.getElementById( id );
                if ( toggle ) {
                    toggle.parentNode.style.display = 'none';
                }
            }
        }
    },
    getToggleTargets( id ) {
        return TOGGLE_TARGETS.hasOwnProperty( id ) ? TOGGLE_TARGETS[ id ] : false;
    },
    onClickToggle( toggle ) {
        // Get elements to toggle.
        const selector = this.getToggleTargets( toggle.id );
        const elems = selector ? document.querySelectorAll( selector ) : [];

        // Toggle display for elems.
        for ( let elem of elems ) {
            if ( toggle.checked ) {
                elem.style.display = '';
            } else {
                elem.style.display = 'none';
            }
        }
    },
    /**
     * Include choices as the page shows them: { toggle id: checked }. Passed to a PDF made in another tab.
     */
    getToggleStates() {
        const states = {};
        for ( let toggle of document.querySelectorAll( '.wprm-print-toggle' ) ) {
            if ( toggle.id && 'none' !== toggle.parentNode.style.display ) {
                states[ toggle.id ] = !! toggle.checked;
            }
        }
        return states;
    },
    /**
     * Apply include choices without checkboxes on the page (the PDF page in its own tab).
     */
    applyToggleStates( states ) {
        if ( ! states || 'object' !== typeof states ) {
            return;
        }
        for ( let id of Object.keys( states ) ) {
            if ( this.getToggleTargets( id ) ) {
                this.onClickToggle( { id, checked: !! states[ id ] } );
            }
        }
    },
    // Things that must be done before Print or a PDF may go ahead, like servings arriving from the card.
    readyPending: 0,
    readyWaiters: [],
    addReadyPromise( promise ) {
        if ( ! promise || 'function' !== typeof promise.then ) {
            return;
        }

        this.readyPending++;
        const settled = () => {
            this.readyPending--;
            if ( 0 >= this.readyPending ) {
                this.readyPending = 0;
                const waiters = this.readyWaiters;
                this.readyWaiters = [];
                waiters.forEach( ( resolve ) => resolve() );
            }
        };
        promise.then( settled, settled );
    },
    isReady() {
        return 0 === this.readyPending;
    },
    /**
     * Resolves once nothing is pending any more, including what was added while waiting, or after maxWait.
     */
    whenReady( maxWait = READY_MAX_WAIT ) {
        if ( this.isReady() ) {
            return Promise.resolve();
        }

        return new Promise( ( resolve ) => {
            this.readyWaiters.push( resolve );
            // Never let something that does not finish block printing for good.
            setTimeout( resolve, maxWait );
        } );
    },
    printing: false,
    onClickPrint() {
        if ( this.printing ) {
            return;
        }
        this.printing = true;

        const printButton = document.querySelector( '#wprm-print-button-print' );
        const deadline = Date.now() + READY_MAX_WAIT;
        const busyTimer = setTimeout( () => {
            if ( printButton ) {
                printButton.setAttribute( 'aria-busy', 'true' );
            }
        }, 500 );

        const attempt = () => {
            this.whenReady( Math.max( 0, deadline - Date.now() ) ).then( () => {
                // Use setTimeout to prevent print window going blank in Safari.
                setTimeout( () => {
                    // Something arrived in the meantime (the card's choices, late): wait for that too.
                    if ( ! this.isReady() && Date.now() < deadline ) {
                        attempt();
                        return;
                    }

                    clearTimeout( busyTimer );
                    if ( printButton ) {
                        printButton.removeAttribute( 'aria-busy' );
                    }
                    this.printing = false;
                    this.printWithRecipeUrl();
                }, 200 );
            } );
        };
        attempt();
    },
    /**
     * Print with the recipe's own address in the browser's page margin, and put the print page's back after.
     */
    printWithRecipeUrl() {
        let currentUrl = false;
        if ( window.hasOwnProperty( 'wprm_print_url' ) && window.wprm_print_url ) {
            try {
                currentUrl = window.location.href;
                window.history.replaceState( window.history.state, document.title, window.wprm_print_url );
            } catch {
                currentUrl = false;
            }
        }

        let restored = false;
        const restore = () => {
            if ( restored || ! currentUrl ) {
                return;
            }
            restored = true;
            window.removeEventListener( 'afterprint', restore );
            try {
                window.history.replaceState( window.history.state, document.title, currentUrl );
            } catch {}
        };

        // Most browsers wait in print() until the dialog closes, some (on phones) do not: those say when with afterprint.
        window.addEventListener( 'afterprint', restore );
        try {
            window.print();
        } finally {
            if ( currentUrl ) {
                // A browser without afterprint keeps the recipe address at most a minute.
                setTimeout( restore, 60000 );
            }
        }
    },
    isFacebookInAppBrowser( userAgent ) {
        // Heuristic: Facebook's iOS and Android in-app browsers add FBAN, FBAV or FB_IAB tokens to the user agent.
        return /\b(FBAN|FBAV|FB_IAB)\//.test( userAgent || '' );
    },
    maybeShowInAppNotice() {
        const notice = document.querySelector( '#wprm-print-in-app-notice' );

        if ( ! notice || ! this.isFacebookInAppBrowser( window.navigator.userAgent ) ) {
            return;
        }

        // The Print button stays available, as printing might still work on some devices or app versions.
        notice.hidden = false;
        document.body.classList.add( 'wprm-print-in-app-browser' );

        const copyButton = notice.querySelector( '#wprm-print-button-copy-link' );
        if ( copyButton ) {
            copyButton.addEventListener( 'click', (e) => {
                e.preventDefault();
                this.onClickCopyLink( copyButton );
            });
        }
    },
    getPageLink() {
        const url = new URL( window.location.href );
        url.hash = '';
        return url.href;
    },
    onClickCopyLink( copyButton ) {
        const link = this.getPageLink();
        const status = document.querySelector( '#wprm-print-in-app-notice-status' );

        const setStatus = ( message ) => {
            if ( status ) {
                // Clear first so screen readers announce repeated messages.
                status.textContent = '';
                setTimeout( () => {
                    status.textContent = message;
                }, 50 );
            }
        };

        this.copyText( link ).then( ( copied ) => {
            if ( copied ) {
                setStatus( copyButton.dataset.success );
            } else {
                this.showManualCopyLink( link );
                setStatus( copyButton.dataset.failure );
            }
        });
    },
    copyText( text ) {
        if ( window.navigator.clipboard && window.isSecureContext ) {
            try {
                return window.navigator.clipboard.writeText( text ).then( () => true, () => this.copyTextLegacy( text ) );
            } catch {
                // Fall through to legacy copy.
            }
        }

        return Promise.resolve( this.copyTextLegacy( text ) );
    },
    copyTextLegacy( text ) {
        const textarea = document.createElement( 'textarea' );
        textarea.value = text;
        textarea.setAttribute( 'readonly', '' );
        textarea.style.position = 'fixed';
        textarea.style.top = '0';
        textarea.style.left = '-9999px';
        textarea.style.fontSize = '16px'; // Prevent iOS zoom.

        document.body.appendChild( textarea );
        textarea.select();
        textarea.setSelectionRange( 0, text.length );

        let copied = false;
        try {
            copied = document.execCommand( 'copy' );
        } catch {
            copied = false;
        }

        document.body.removeChild( textarea );
        return copied;
    },
    showManualCopyLink( link ) {
        const input = document.querySelector( '#wprm-print-in-app-notice-url' );

        if ( ! input ) {
            return;
        }

        input.value = link;
        input.parentNode.hidden = false;
        input.focus();
        input.select();
        input.setSelectionRange( 0, link.length );
    },
    /**
     * The mail link: this page's address, with the recipe name as subject. Every part encoded.
     */
    getEmailLink() {
        const button = document.querySelector( '#wprm-print-button-email' );
        const subject = button && button.dataset.subject ? button.dataset.subject : document.title;
        const link = this.getPageLink();
        const body = subject ? subject + '\n' + link : link;

        return 'mailto:?subject=' + encodeURIComponent( subject ) + '&body=' + encodeURIComponent( body );
    },
    onClickEmail() {
        window.location.href = this.getEmailLink();
    },
    emailFormLoading: false,
    onClickEmailMe( button ) {
        const recipeId = parseInt( button.dataset.recipeId ) || 0;
        if ( ! recipeId || this.emailFormLoading ) {
            return;
        }

        // The form sends the post this recipe was printed from; the server checked the same one for this button.
        if ( window.wprm_public ) {
            window.wprm_public.post_id = parseInt( button.dataset.postId ) || 0;
        }

        this.emailFormLoading = true;
        button.setAttribute( 'aria-busy', 'true' );
        const done = () => {
            this.emailFormLoading = false;
            button.removeAttribute( 'aria-busy' );
        };

        // The same form and route as the recipe card's "Email Me" button, loaded when first needed.
        import( /* webpackChunkName: "wp-recipe-maker/dist/print-email-collection" */ '../public/email-collection' ).then( () => {
            done();
            const feature = window.WPRecipeMaker && window.WPRecipeMaker.emailCollection;
            if ( ! feature || 'function' !== typeof feature.emailRecipe || ! feature.emailRecipe( button, recipeId ) ) {
                this.showEmailMeNotice();
            }
        }, () => {
            done();
            this.showEmailMeNotice();
        } );
    },
    showEmailMeNotice() {
        const texts = this.getTexts();
        this.showMessage( 'email-me', texts.email_me_failed || '', 'alert' );
    },
    onClickPdf() {
        // Download PDF is a Premium feature, see wp-recipe-maker-premium/assets/js/print/index.js.
    },
    getTexts() {
        return window.hasOwnProperty( 'wprm_print_settings' ) && window.wprm_print_settings.texts ? window.wprm_print_settings.texts : {};
    },
    /**
     * A message under the line of buttons (a PDF that failed, for example). Empty text removes it.
     *
     * @param {string}           key     Which message, so a new one replaces the old one.
     * @param {string|Element}   content Text or an element.
     * @param {string}           role    'alert' or 'status'.
     */
    showMessage( key, content, role = 'status' ) {
        const messages = document.querySelector( '.wprm-print-header-messages' );
        if ( ! messages ) {
            return false;
        }

        const old = messages.querySelector( `[data-message="${ key }"]` );
        if ( old ) {
            old.remove();
        }

        if ( ! content ) {
            return false;
        }

        const message = document.createElement( 'div' );
        message.className = 'wprm-print-header-message wprm-print-header-message-' + key;
        message.dataset.message = key;
        message.setAttribute( 'role', role );

        if ( 'string' === typeof content ) {
            message.textContent = content;
        } else {
            message.appendChild( content );
        }

        messages.appendChild( message );
        return message;
    },
    sizeChanger: false,
    initSizeChanger() {
        if ( this.sizeChanger ) {
            const options = this.sizeChanger.querySelectorAll( '.wprm-print-option' );

            // On click. The links are buttons: never follow "#", so the page does not jump to the top.
            for ( let option of options ) {
                option.addEventListener( 'click', ( e ) => {
                    e.preventDefault();
                    this.setSize( option.dataset.size );
                    this.rememberSize( option.dataset.size );
                });
                this.activateWithSpace( option );
            }

            const remembered = this.readRemembered();
            if ( remembered.size && 'normal' !== remembered.size && this.sizeChanger.querySelector( `.wprm-print-option[data-size="${ remembered.size }"]` ) ) {
                this.setSize( remembered.size );
            }
        }
    },
    /**
     * A link that acts as a button also reacts to the space bar, like a button.
     */
    activateWithSpace( link ) {
        link.addEventListener( 'keydown', ( e ) => {
            if ( ' ' === e.key || 'Spacebar' === e.key ) {
                e.preventDefault();
                link.click();
            }
        } );
    },
    currentSize: 'normal',
    setSize( size ) {
        if ( ['small', 'normal', 'large'].includes( size ) ) {
            const multiplier = this.getSizeMultiplier( size );
            this.currentSize = size;

            // Collection print layouts don't use recipe templates.
            const collectionLayouts = document.querySelectorAll( '.wprm-recipe-collections-layout-grid, .wprm-recipe-collections-layout-classic' );
            for ( let content of collectionLayouts ) {
                switch ( size ) {
                    case 'small':
                        content.style.fontSize = '0.8em';
                        break;
                    case 'normal':
                        content.style.fontSize = '';
                        break;
                    case 'large':
                        content.style.fontSize = '1.2em';
                        break;
                }
            }

            // Scale each recipe template root independently so templates with a fixed
            // font-size (like Meadow) still react to the size controls.
            const printRecipes = document.querySelectorAll( '#wprm-print-content .wprm-print-recipe' );
            if ( printRecipes.length ) {
                for ( let printRecipe of printRecipes ) {
                    const template = this.getPrintRecipeTemplateRoot( printRecipe );
                    this.setScaledFontSizeForElement( template, multiplier );
                }
            } else {
                const printContent = document.querySelector( '#wprm-print-content' );
                if ( printContent ) {
                    switch ( size ) {
                        case 'small':
                            printContent.style.fontSize = '0.8em';
                            break;
                        case 'normal':
                            printContent.style.fontSize = '';
                            break;
                        case 'large':
                            printContent.style.fontSize = '1.2em';
                            break;
                    }
                }
            }

            if ( this.sizeChanger ) {
                const options = this.sizeChanger.querySelectorAll( '.wprm-print-option' );
                for ( let option of options ) {
                    option.classList.remove( 'option-active');
                    option.setAttribute( 'aria-pressed', size === option.dataset.size ? 'true' : 'false' );

                    if ( size === option.dataset.size ) {
                        option.classList.add( 'option-active' );
                    }
                }
            }
        }
    },
    getPrintRecipeTemplateRoot( printRecipe ) {
        if ( ! printRecipe ) {
            return false;
        }

        const templateRoot = printRecipe.querySelector( '[class*="wprm-recipe-template-"]' );
        if ( templateRoot ) {
            return templateRoot;
        }

        return printRecipe.firstElementChild ? printRecipe.firstElementChild : false;
    },
    getSizeMultiplier( size ) {
        switch ( size ) {
            case 'small':
                return 0.8;
            case 'large':
                return 1.2;
            case 'normal':
            default:
                return 1;
        }
    },
    setScaledFontSizeForElement( element, multiplier ) {
        if ( ! element ) {
            return;
        }

        if ( ! element.dataset.hasOwnProperty( 'wprmPrintOriginalInlineFontSize' ) ) {
            const inlineFontSize = element.style.getPropertyValue( 'font-size' );
            element.dataset.wprmPrintOriginalInlineFontSize = '' === inlineFontSize
                ? '__wprm_empty__'
                : inlineFontSize;
        }

        if ( ! element.dataset.hasOwnProperty( 'wprmPrintOriginalComputedFontSize' ) ) {
            const computedFontSize = parseFloat( window.getComputedStyle( element ).fontSize );
            if ( ! isNaN( computedFontSize ) && 0 < computedFontSize ) {
                element.dataset.wprmPrintOriginalComputedFontSize = computedFontSize;
            }
        }

        if ( 1 === multiplier ) {
            if ( '__wprm_empty__' === element.dataset.wprmPrintOriginalInlineFontSize ) {
                element.style.removeProperty( 'font-size' );
            } else {
                element.style.setProperty( 'font-size', element.dataset.wprmPrintOriginalInlineFontSize );
            }
            return;
        }

        const originalFontSize = parseFloat( element.dataset.wprmPrintOriginalComputedFontSize );
        if ( ! isNaN( originalFontSize ) && 0 < originalFontSize ) {
            element.style.fontSize = `${ originalFontSize * multiplier }px`;
        }
    },
    maybeRedirect( url ) {
        if ( url && 0 === Object.keys( this.args ).length ) {
            window.location.replace( url );
        }
    },

    /* ---- Remembered choices (plan 3.7): only what the visitor changed by hand. ---- */

    getRememberKey() {
        const site = window.hasOwnProperty( 'wprm_print_settings' ) && 'string' === typeof window.wprm_print_settings.site ? window.wprm_print_settings.site : '/';
        return REMEMBER_KEY_PREFIX + ':' + site;
    },
    readRemembered() {
        try {
            const stored = JSON.parse( window.localStorage.getItem( this.getRememberKey() ) );
            return stored && 'object' === typeof stored && ! Array.isArray( stored ) ? stored : {};
        } catch {
            return {};
        }
    },
    writeRemembered( choices ) {
        try {
            const toggles = choices.toggles && Object.keys( choices.toggles ).length ? choices.toggles : false;
            if ( ! toggles && ! choices.size ) {
                window.localStorage.removeItem( this.getRememberKey() );
                return;
            }
            window.localStorage.setItem( this.getRememberKey(), JSON.stringify( {
                ...( toggles ? { toggles } : {} ),
                ...( choices.size ? { size: choices.size } : {} ),
            } ) );
        } catch {
            // Storage blocked or full: the page simply does not remember.
        }
    },
    applyRememberedToggles() {
        const remembered = this.readRemembered();
        if ( ! remembered.toggles || 'object' !== typeof remembered.toggles ) {
            return;
        }

        for ( let toggle of document.querySelectorAll( '.wprm-print-toggle' ) ) {
            if ( toggle.id && remembered.toggles.hasOwnProperty( toggle.id ) && 'boolean' === typeof remembered.toggles[ toggle.id ] ) {
                toggle.checked = remembered.toggles[ toggle.id ];
            }
        }
    },
    rememberToggle( toggle ) {
        if ( ! toggle.id ) {
            return;
        }
        const remembered = this.readRemembered();
        const toggles = remembered.toggles && 'object' === typeof remembered.toggles ? remembered.toggles : {};

        // Back to the site's own default: follow the site again, also when it changes that default later.
        if ( toggle.checked === toggle.defaultChecked ) {
            delete toggles[ toggle.id ];
        } else {
            toggles[ toggle.id ] = toggle.checked;
        }

        this.writeRemembered( { ...remembered, toggles } );
    },
    rememberSize( size ) {
        const remembered = this.readRemembered();
        this.writeRemembered( { ...remembered, size: 'normal' === size ? false : size } );
    },

    /* ---- The header: groups, Options on a phone, the line that stays in view. ---- */

    isPhone() {
        return !! ( window.matchMedia && window.matchMedia( PHONE_QUERY ).matches );
    },
    initHeader() {
        this.header = document.querySelector( '#wprm-print-header' );
        this.headerMain = document.querySelector( '#wprm-print-header-main' );
        this.options = document.querySelector( '#wprm-print-header-options' );
        this.optionsButton = document.querySelector( '.wprm-print-options-button' );
        this.printButton = document.querySelector( '#wprm-print-button-print' );

        this.initOptionGroups();
        this.initOptionsButton();
        this.initHeaderOrder();
        this.initPinnedLine();
        this.updateSummary();
    },
    optionGroups: {},
    initOptionGroups() {
        if ( ! this.options ) {
            return;
        }

        const texts = this.getTexts();
        const known = [
            [ 'include', texts.include, ( node ) => node.matches( '.wprm-print-toggle-container' ) ],
            [ 'servings', texts.servings, ( node ) => 'wprm-print-servings-container' === node.id ],
            [ 'units', texts.units, ( node ) => 'wprm-print-unit-conversion-container' === node.id ],
            [ 'size', texts.size, ( node ) => 'wprm-print-size-container' === node.id ],
        ];
        const found = {};
        const other = [];

        for ( let node of [ ...this.options.children ] ) {
            if ( node.matches( '.wprm-print-spacer, script, style, template' ) ) {
                continue;
            }

            const match = known.find( ( group ) => group[2]( node ) );
            if ( match ) {
                found[ match[0] ] = found[ match[0] ] || [];
                found[ match[0] ].push( node );
            } else {
                // Something another plugin added: a group of its own, in the order it came.
                other.push( node );
            }
        }

        for ( let group of known ) {
            if ( found[ group[0] ] ) {
                this.optionGroups[ group[0] ] = this.addOptionGroup( group[0], group[1], found[ group[0] ] );
            }
        }
        other.forEach( ( node, index ) => {
            this.optionGroups[ 'other-' + index ] = this.addOptionGroup( 'other', false, [ node ] );
        } );

        // Done closes the options on a phone.
        const done = document.createElement( 'div' );
        done.className = 'wprm-print-options-done';
        const doneButton = document.createElement( 'button' );
        doneButton.type = 'button';
        doneButton.className = 'wprm-print-button wprm-print-options-done-button';
        doneButton.textContent = texts.done || 'Done';
        doneButton.addEventListener( 'click', () => {
            this.setOptionsOpen( false );
            if ( this.optionsButton ) {
                this.optionsButton.focus();
            }
        } );
        done.appendChild( doneButton );
        this.options.appendChild( done );

        this.options.classList.add( 'wprm-print-options-grouped' );
        this.updateOptionGroups();
    },
    addOptionGroup( key, label, nodes ) {
        const group = document.createElement( 'div' );
        group.className = 'wprm-print-option-group wprm-print-option-group-' + key;

        if ( label ) {
            const labelId = 'wprm-print-option-group-label-' + key;
            const labelElem = document.createElement( 'span' );
            labelElem.className = 'wprm-print-option-group-label';
            labelElem.id = labelId;
            labelElem.textContent = label;
            group.setAttribute( 'role', 'group' );
            group.setAttribute( 'aria-labelledby', labelId );
            group.appendChild( labelElem );
        }

        const items = document.createElement( 'div' );
        items.className = 'wprm-print-option-group-items';
        for ( let node of nodes ) {
            items.appendChild( node );
        }
        group.appendChild( items );

        const done = this.options.querySelector( '.wprm-print-options-done' );
        this.options.insertBefore( group, done );
        return group;
    },
    /**
     * A group only shows when something in it applies; Options only when a group does.
     */
    updateOptionGroups() {
        let visible = 0;

        for ( let key of Object.keys( this.optionGroups ) ) {
            const group = this.optionGroups[ key ];
            const items = [ ...group.querySelectorAll( ':scope > .wprm-print-option-group-items > *' ) ];
            const shown = items.some( ( item ) => 'none' !== item.style.display && ! item.hidden );

            group.hidden = ! shown;
            if ( shown ) {
                visible++;
            }
        }

        const hasOptions = 0 < visible;
        if ( this.header ) {
            this.header.classList.toggle( 'wprm-print-header-has-options', hasOptions );
        }
        if ( this.optionsButton ) {
            this.optionsButton.hidden = ! hasOptions;
        }
    },
    optionsOpen: false,
    initOptionsButton() {
        if ( ! this.options || ! this.header || ! this.headerMain ) {
            if ( this.optionsButton ) {
                this.optionsButton.hidden = true;
            }
            return;
        }

        // A print template of a site's own (through the template file hooks) can lack the button: add it.
        if ( ! this.optionsButton ) {
            this.optionsButton = document.createElement( 'button' );
            this.optionsButton.type = 'button';
            this.optionsButton.className = 'wprm-print-button wprm-print-options-button';
            this.optionsButton.setAttribute( 'aria-controls', 'wprm-print-header-options' );
            this.optionsButton.textContent = this.getTexts().options || 'Options';
            this.headerMain.insertBefore( this.optionsButton, this.printButton && this.printButton.parentNode === this.headerMain ? this.printButton : null );
            this.updateOptionGroups();
        }

        this.optionsButton.addEventListener( 'click', () => {
            // Pressed on the line pinned at the top: the panel is up in the page, bring it into view.
            if ( this.pinned ) {
                this.scrollToHeader();
                this.setOptionsOpen( true );
                return;
            }
            this.setOptionsOpen( ! this.optionsOpen );
        } );
        this.setOptionsOpen( false );

        // Only now the options may be closed on a phone: there is a button that opens them.
        this.header.classList.add( 'wprm-print-options-ready' );
    },
    scrollToHeader() {
        const top = this.header.getBoundingClientRect().top + window.pageYOffset;
        window.scrollTo( 0, Math.max( 0, top ) );
        this.updatePinnedLine();
    },
    setOptionsOpen( open ) {
        this.optionsOpen = !! open;

        if ( this.options ) {
            this.options.classList.toggle( 'wprm-print-options-open', this.optionsOpen );
        }
        if ( this.header ) {
            this.header.classList.toggle( 'wprm-print-header-options-open', this.optionsOpen );
        }
        if ( this.optionsButton ) {
            this.optionsButton.setAttribute( 'aria-expanded', this.optionsOpen ? 'true' : 'false' );
        }

        // The pinned line's height can change with it.
        this.updatePinnedLine();
    },
    /**
     * The order of the first line follows what is seen, for the keyboard and screen readers too.
     * Desktop: Go Back, Email, PDF and other buttons, Print (the order of the server).
     * Phone: Go Back, Options, Print, then the other buttons on a line of their own.
     * Only Options and Print move; every button stays a direct child of #wprm-print-header-main.
     */
    initHeaderOrder() {
        if ( ! this.headerMain || ! this.printButton || this.printButton.parentNode !== this.headerMain ) {
            return;
        }

        this.headerBreak = document.createElement( 'span' );
        this.headerBreak.className = 'wprm-print-header-break';
        this.headerBreak.setAttribute( 'aria-hidden', 'true' );

        // Where the server put Options and Print, to put them back on a wider screen.
        this.headerMoved = [ this.optionsButton, this.printButton ].filter( ( el ) => el && el.parentNode === this.headerMain ).map( ( el ) => {
            const marker = document.createComment( '' );
            this.headerMain.insertBefore( marker, el );
            return { el, marker };
        } );

        this.arrangeHeader();
        if ( window.matchMedia ) {
            const query = window.matchMedia( PHONE_QUERY );
            const onChange = () => {
                this.setPinned( false );
                this.arrangeHeader();
                this.updatePinnedLine();
            };
            if ( query.addEventListener ) {
                query.addEventListener( 'change', onChange );
            } else if ( query.addListener ) {
                query.addListener( onChange );
            }
        }
    },
    arrangedPhone: null,
    arrangeHeader() {
        if ( ! this.headerMoved ) {
            return;
        }

        const phone = this.isPhone();
        if ( phone === this.arrangedPhone ) {
            return;
        }
        this.arrangedPhone = phone;

        // Moving a button in the page takes the focus off it; give it back.
        const focused = document.activeElement;

        if ( phone ) {
            const back = this.headerMain.querySelector( ':scope > #wprm-print-button-back' );
            const before = back ? back.nextSibling : this.headerMain.firstChild;
            for ( let { el } of this.headerMoved ) {
                this.headerMain.insertBefore( el, before );
            }
            this.headerMain.insertBefore( this.headerBreak, before );
        } else {
            for ( let { el, marker } of this.headerMoved ) {
                this.headerMain.insertBefore( el, marker );
            }
            this.headerMain.appendChild( this.headerBreak );
        }

        if ( focused && focused !== document.activeElement && this.headerMain.contains( focused ) ) {
            focused.focus( { preventScroll: true } );
        }
    },
    // What makes the printed recipe differ from the recipe as written (servings, units, pan): Premium adds these.
    summaryProviders: [],
    addSummaryProvider( provider ) {
        if ( 'function' === typeof provider ) {
            this.summaryProviders.push( provider );
            this.updateSummary();
        }
    },
    updateSummary() {
        if ( ! this.header ) {
            return;
        }

        let parts = [];
        for ( let provider of this.summaryProviders ) {
            try {
                const provided = provider();
                if ( Array.isArray( provided ) ) {
                    parts = parts.concat( provided.filter( ( part ) => 'string' === typeof part && part ) );
                }
            } catch {
                // A part that cannot be described is left out.
            }
        }

        const messages = document.querySelector( '.wprm-print-header-messages' );
        if ( ! messages ) {
            return;
        }

        let summary = messages.querySelector( '.wprm-print-header-summary' );
        if ( ! parts.length ) {
            if ( summary ) {
                summary.remove();
            }
            return;
        }

        if ( ! summary ) {
            summary = document.createElement( 'div' );
            summary.className = 'wprm-print-header-summary';
            messages.insertBefore( summary, messages.firstChild );
        }

        const texts = this.getTexts();
        const format = texts.printing_with && -1 !== texts.printing_with.indexOf( '%s' ) ? texts.printing_with : 'Printing with: %s';
        summary.textContent = format.replace( '%s', parts.join( ' · ' ) );
    },
    pinned: false,
    initPinnedLine() {
        if ( ! this.headerMain ) {
            return;
        }

        // Keeps the line's place in the page while it is pinned to the top of the screen.
        this.pinSpacer = document.createElement( 'div' );
        this.pinSpacer.className = 'wprm-print-header-main-spacer';
        this.pinSpacer.setAttribute( 'aria-hidden', 'true' );
        this.headerMain.insertAdjacentElement( 'afterend', this.pinSpacer );

        let queued = false;
        const queue = () => {
            if ( ! queued ) {
                queued = true;
                window.requestAnimationFrame( () => {
                    queued = false;
                    this.updatePinnedLine();
                } );
            }
        };

        window.addEventListener( 'scroll', queue, { passive: true } );
        window.addEventListener( 'resize', () => {
            // Measured again from the line in its place.
            this.setPinned( false );
            queue();
        } );
        this.updatePinnedLine();
    },
    /**
     * Whether buttons follow the first line on a line of their own (a phone with Email or PDF buttons).
     * Those scroll away with the page; only the first line comes back at the top.
     */
    hasSecondLine() {
        if ( ! this.headerBreak || ! this.headerBreak.parentNode || 'none' === window.getComputedStyle( this.headerBreak ).display ) {
            return false;
        }

        for ( let el = this.headerBreak.nextElementSibling; el; el = el.nextElementSibling ) {
            if ( el.offsetParent || 'fixed' === window.getComputedStyle( el ).position ) {
                return true;
            }
        }
        return false;
    },
    secondLine: false,
    updatePinnedLine() {
        if ( ! this.headerMain || ! this.pinSpacer || ! this.header ) {
            return;
        }

        // Never while the header is not shown (a site's own CSS, or the PDF page).
        if ( ! this.header.offsetParent && 'fixed' !== window.getComputedStyle( this.header ).position ) {
            this.setPinned( false );
            return;
        }

        // Measured while the line is in its place; kept while it is pinned (its second line is hidden then).
        if ( ! this.pinned ) {
            this.secondLine = this.hasSecondLine();
        }

        const rect = ( this.pinned ? this.pinSpacer : this.headerMain ).getBoundingClientRect();

        // One line: it stays put from the moment it reaches the top. With a second line: the whole
        // line scrolls away as part of the page first, then the first line comes back at the top.
        const pin = this.secondLine ? rect.bottom < 0 : rect.top < 0;
        this.setPinned( pin );
    },
    setPinned( pin ) {
        if ( pin === this.pinned || ! this.headerMain || ! this.pinSpacer ) {
            return;
        }

        if ( pin ) {
            this.pinSpacer.style.height = this.headerMain.offsetHeight + 'px';
        } else {
            this.pinSpacer.style.height = '';
        }

        this.pinned = pin;
        this.headerMain.classList.toggle( 'wprm-print-header-main-pinned', pin );
        this.headerMain.classList.toggle( 'wprm-print-header-main-pinned-slide', pin && this.secondLine );
        document.body.classList.toggle( 'wprm-print-header-pinned', pin );
    },
};

ready(() => {
    try {
        window.WPRMPrint.init();
    } finally {
        // From here on the phone's options only stay closed where the script set up the Options button.
        document.documentElement.classList.add( 'wprm-print-ready' );
    }
});

function ready( fn ) {
    if (document.readyState != 'loading'){
        fn();
    } else {
        document.addEventListener('DOMContentLoaded', fn);
    }
}
