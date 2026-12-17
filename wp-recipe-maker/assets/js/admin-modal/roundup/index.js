import React, { Component, Fragment } from 'react';

import '../../../css/admin/modal/roundup.scss';

import Api from 'Shared/Api';
import Loader from 'Shared/Loader';
import { formatText } from 'Shared/placeholders';
import RequestFailureInline from 'Shared/RequestFailureInline';
import { __wprm } from 'Shared/Translations';
import DialogContents from '../general/DialogContents';
import { confirmDialog } from '../general/Dialog';

import Media from '../general/Media';
import FieldText from '../fields/FieldText';
import FieldRichText from '../fields/FieldRichText';
import { FieldToolbarContext } from '../general/Toolbar';
import FieldTextarea from '../fields/FieldTextarea';
import { createEditSession, EditSessionContext } from '../recipe/editing/flush';

import { hasProtectedDetails, mergeMetadata, clearAutofilled, retryMessage, missingDetailsMessage, valueSignature, validMetadataUrl, roundupLinkProblem, currentRequest } from './metadata.cjs';
import { linkProblemMessage, siteLinkProtocols } from 'Shared/links.cjs';

import Preview from './Preview';
import Picker from '../select/Picker';
import { postSource, recipeSource } from '../select/sources';

const hasImage = ( image ) => !! image && ( 0 < parseInt( image.id, 10 ) || -1 === parseInt( image.id, 10 ) || '' !== ( image.url || '' ) );

// An image that is only a link to another website's: a recipe or post item can't show it.
const isLinkedImage = ( image ) => !! image && 0 >= ( parseInt( image.id, 10 ) || 0 ) && '' !== ( image.url || '' );

// Whether a recipe or post item has a name, summary, image or button text of its own: what
// "Change how it shows" holds, and what is saved with the item.
const hasOverrides = ( fields ) => !! ( fields.name || fields.summary || fields.button || hasImage( fields.image ) );

/**
 * A roundup item: a link to one of the site's recipes, posts or pages, or to a recipe on another
 * website, with an optional name, summary, image and button text of its own. In the editor's
 * dialog frame (App.js). Opened by the Recipe Roundup Item block (blocks/recipe-roundup), the
 * classic editor's menu (menu/index.js) and, for an item of a list, by the List window, which
 * draws it in its own place (list/index.js).
 *
 * `WPRM_Modal.open( 'roundup', args )`:
 * - `fields.roundup`  The item to edit: { type, id, link, nofollow, newtab, image, image_url,
 *                     credit, name, summary, button, template }. None for a new item.
 * - `listTemplate`    The list's template, for the preview of a list's item.
 * - `insertCallback( { type, post, link, nofollow, newtab, name, summary, image, credit, button } )`
 *                     Called on Add item / Update item, after which the window closes. `post` is
 *                     { id, text } for a recipe or post, `image` is { id, url }.
 *
 * Picking a recipe or post is the shared picker (select/Picker.js); an item that has one shows it
 * as a card, with a button to pick another. For a recipe or post, the fields that change how the
 * item shows are optional and start folded away; for another website they are the item.
 */
export default class Roundup extends Component {
    static dialogFrame = { size: 'wide' };

    constructor(props) {
        super(props);

        let type = 'internal';
        let post = false;
        let link = '';
        let nofollow = wprm_admin.settings.recipe_roundup_default_nofollow ? true : false;
        let newtab = wprm_admin.settings.recipe_roundup_default_newtab ? true : false;
        let name = '';
        let summary = '';
        let button = '';
        let image = {
            id: 0,
            url: '',
        }
        let credit = '';

        // Fallback to classic textarea if summary existed before and wasn't created in rich editor.
        let fallbackToTextarea = false;

        const roundup = props.args.fields && props.args.fields.roundup ? props.args.fields.roundup : false;

        if ( roundup ) {
            if ( roundup.id ) {
                type = roundup.type && 'external' !== roundup.type ? roundup.type : 'internal';
                post = {
                    id: parseInt( roundup.id, 10 ),
                    text: 'internal' === type ? `${ __wprm( 'Recipe' ) } #${ roundup.id }` : `${ __wprm( 'Post' ) } #${ roundup.id }`,
                };
                image.id = roundup.image || 0;
                image.url = roundup.image_url || '';
                name = roundup.name || '';
                summary = ( roundup.summary || '' ).replaceAll( '%0A', '\n');
                button = roundup.button || '';
            } else if ( roundup.link ) {
                type = 'external';
                link = roundup.link;
                nofollow = roundup.nofollow ? true : false;
                newtab = roundup.newtab ? true : false;
                name = roundup.name || '';
                summary = ( roundup.summary || '' ).replaceAll( '%0A', '\n');
                button = roundup.button || '';
                image.id = roundup.image || 0;
                image.url = roundup.image_url || '';
                credit = roundup.credit || '';

                // Existing roundup summary that doesn't start with "<p>" => created as regular textarea.
                if ( summary && '<p>' !== summary.substr( 0, 3 ) ) {
                    fallbackToTextarea = true;
                }
            } else if ( roundup.type && [ 'internal', 'post', 'external' ].includes( roundup.type ) ) {
                // A new item of a list starts with an empty one of a type.
                type = roundup.type;
            }
        }

        this.isNew = ! roundup || ( ! roundup.id && ! roundup.link );
        // A saved link is handed back as it was while it isn't changed, even one Add item
        // wouldn't take for a new item: the front end has always shown it (roundupLinkProblem).
        this.savedLink = 'external' === type ? link : null;

        // The summary passes typed text on 500ms after the last keystroke or when it loses
        // focus. Closing and adding publish it first, so nothing typed just before is lost
        // (recipe/editing/flush.js).
        this.pendingEdits = false;
        this.editSession = createEditSession( {
            onPendingChange: ( pending ) => {
                this.pendingEdits = pending;
            },
        } );

        // The recipe and the post picked for each kind, so going to another kind and back keeps
        // them (changeType).
        this.picks = { internal: false, post: false };
        if ( post ) {
            this.picks[ type ] = post;
        }
        // An external item's own image and credit while another kind is picked: they can't show
        // for a recipe or post, and come back with External site.
        this.externalOnly = null;
        // The latest summary request per recipe or post id (loadPostSummary).
        this.summaryRequests = {};
        // Whether the person folded "Change how it shows" away themselves since the last kind or
        // pick, with what it holds in view (toggleCustomize). Otherwise a folded section never
        // hides a name, summary, image or button text that would be saved (submit).
        this.foldedByUser = false;
        // The recipe or post whose pick unfolded "Change how it shows": a double click on it
        // picks it without adding it right away, so what will be saved can be seen first.
        this.revealedPick = null;

        this.state = {
            type,
            post,
            // What is known of the recipes and posts shown as a card, by id: { id, name, image_url },
            // { id, missing: true } or { id, failed } when it couldn't be loaded (failure or null).
            postSummaries: {},
            // Picking another recipe or post for an item that has one.
            changing: false,
            link,
            linkError: false,
            nofollow,
            newtab,
            name,
            summary,
            image,
            credit,
            button,
            // The fields that change how a recipe or post shows: open when any is used.
            customize: 'external' !== type && ( !! props.args.itemTitle || hasOverrides( { name, summary, button, image } ) ),
            preview: false,
            loading: false,
            saving: false,
            imageFailure: null,
            fallbackToTextarea,
            metadataStatus: '',
            // Presentation only: '', 'loading', 'success' or 'error'. Never serialized.
            metadataStatusKind: '',
            metadataProvider: '',
            metadataRequestedProvider: '',
            metadataFetched: false,
            metadataRevision: 0,
            replaceDetails: false,
        };
        this.requestGeneration = 0;
        this.autoValues = {};
        this.protectedFields = {};
        this.latestFields = { name, summary, image, credit };
        this.sources = {
            internal: recipeSource(),
            post: postSource(),
        };
        this.done = false;
        this.originalSignature = this.signature( this.state );

        this.form = React.createRef();
        this.linkField = React.createRef();
        this.previewButton = React.createRef();
        this.pickAnother = React.createRef();
        this.customizeToggle = React.createRef();

        this.loadDetailsFromURL = this.loadDetailsFromURL.bind(this);
        this.saveImage = this.saveImage.bind(this);
        this.selectImage = this.selectImage.bind(this);
        this.submit = this.submit.bind(this);
        this.allowCloseModal = this.allowCloseModal.bind(this);
        this.onPreviewKeyDown = this.onPreviewKeyDown.bind(this);
    }

    componentDidMount() {
        this.mounted = true;

        if ( this.state.post ) {
            this.loadPostSummary( this.state.post.id );
        }
    }

    componentWillUnmount() {
        this.mounted = false;
        this.requestGeneration++;
        clearTimeout( this.metadataTimeout );
        document.removeEventListener( 'keydown', this.onPreviewKeyDown, true );
    }

    /**
     * The name and image of the item's recipe or post, for its card.
     *
     * @param {number} id
     */
    loadPostSummary( id ) {
        let failure = false;

        // Only the latest request for an id counts: an earlier one that answers later (like the
        // first load, still running when the kind was switched away and back) is left out.
        const request = ( this.summaryRequests[ id ] || 0 ) + 1;
        this.summaryRequests[ id ] = request;

        this.setState( ( state ) => {
            const postSummaries = { ...state.postSummaries };
            delete postSummaries[ id ];
            return { postSummaries };
        } );

        // Only the site's answer that the post doesn't exist says "Not found". Anything else, like
        // a server that is down for a moment, is a failure with Try again on the card.
        Api.utilities.getPostSummary( id, {
            returnSuppressedError: true,
            onFailure: ( description ) => { failure = description; },
        } ).then( ( data ) => {
            if ( ! this.mounted || request !== this.summaryRequests[ id ] ) {
                return;
            }

            let summary;
            if ( data && data.post && data.post.id ) {
                summary = data.post;
            } else if ( data && 'wprm_post_not_found' === data.suppressedErrorCode ) {
                summary = { id, missing: true };
            } else {
                // A failed request, or an answer without the post in it (the card says it
                // couldn't load it, with Try again).
                summary = { id, failed: failure || null };
            }

            this.setState( ( state ) => ( { postSummaries: { ...state.postSummaries, [ id ]: summary } } ) );
        } );
    }

    /**
     * What the card shows for a recipe or post: what was loaded for it, or the name it was
     * picked with.
     *
     * @param {Object} post { id, name }.
     * @return {Object|null} { id, name, image_url }, { id, missing }, { id, failed }, or null while loading.
     */
    summaryFor( post ) {
        if ( ! post ) {
            return null;
        }
        if ( this.state.postSummaries.hasOwnProperty( post.id ) ) {
            return this.state.postSummaries[ post.id ];
        }
        return post.name ? { id: post.id, name: post.name, image_url: post.image_url || '' } : null;
    }

    /**
     * What the item is, to tell whether it changed.
     *
     * @param {Object} state
     * @return {string}
     */
    signature( state ) {
        const legacy = state.fallbackToTextarea;

        return JSON.stringify( [
            state.type,
            'external' === state.type ? state.link : ( state.post ? state.post.id : 0 ),
            'external' === state.type ? [ state.nofollow, state.newtab, valueSignature( 'credit', state.credit, legacy ) ] : [],
            valueSignature( 'name', state.name, legacy ),
            valueSignature( 'summary', state.summary, legacy ),
            valueSignature( 'image', state.image, legacy ),
            state.button || '',
        ] );
    }

    changesMade() {
        return this.signature( this.state ) !== this.originalSignature;
    }

    /**
     * Whether leaving the page would lose something, for App.js's question before leaving.
     *
     * @return {boolean}
     */
    hasUnsavedChanges() {
        return ! this.done && ( this.changesMade() || this.hasPendingEdits() );
    }

    /**
     * Whether the summary holds an edit it hasn't passed on yet, or text that is still being
     * composed (IME). Read from the session right away, not from state.
     *
     * @return {boolean}
     */
    hasPendingEdits() {
        return this.pendingEdits || this.editSession.isComposing();
    }

    /**
     * Pass the summary's pending edit on, then call back once the state has it. Always after a
     * state update, also when nothing is pending: the summary can have published on its blur
     * just before, without that update being applied yet.
     *
     * @param {Function} callback
     */
    flushEdits( callback ) {
        this.editSession.flush();
        this.setState( {}, callback );
    }

    /**
     * Called by App.js (or the List window) before the window closes: not while an image is saved
     * locally, and only after asking when the item changed. Escape in the preview goes back to
     * editing instead (onPreviewKeyDown).
     *
     * @return {boolean|Promise<boolean>}
     */
    allowCloseModal() {
        if ( this.state.saving ) {
            return false;
        }

        if ( this.done ) {
            return true;
        }

        // Text typed in the summary right before Escape can still be waiting to be passed on:
        // pass it on first, so it counts (and an edit typed back to what was saved doesn't).
        return new Promise( ( resolve ) => this.flushEdits( () => {
            if ( this.done || ( ! this.changesMade() && ! this.editSession.isComposing() ) ) {
                resolve( true );
                return;
            }

            resolve( confirmDialog( { message: this.isNew ? __wprm( 'Close without adding this item?' ) : __wprm( 'Are you sure you want to close without saving changes?' ) } ) );
        } ) );
    }

    selectionsMade() {
        if ( 'external' === this.state.type ) {
            return '' !== this.state.link.trim();
        } else {
            return false !== this.state.post && !! this.state.post;
        }
    }

    /**
     * A new link or another kind of item: details loaded for the old link go.
     *
     * @param {Object}   changes State changes.
     * @param {Function} more    Optional: more state changes once the loaded details are cleared,
     *                           returned from ( cleared ) => ( {} ).
     */
    changeSource( changes, more = null ) {
        // The summary's pending text counts as an edit of it, so it isn't cleared as autofilled.
        this.editSession.flush();
        this.requestGeneration++;
        const cleared = clearAutofilled( this.latestFields, this.autoValues, this.protectedFields, this.state.fallbackToTextarea );
        Object.assign( this.latestFields, cleared );
        this.autoValues = {};
        const extra = more ? more( cleared ) : {};
        this.setState( state => ({ ...changes, ...cleared, ...extra, linkError: false, metadataRevision: state.metadataRevision + ( Object.prototype.hasOwnProperty.call( cleared, 'summary' ) ? 1 : 0 ), replaceDetails: false, loading: false, metadataStatus: '', metadataStatusKind: '', metadataFetched: false, metadataProvider: '', metadataRequestedProvider: '' }) );
    }

    changeType( type ) {
        const from = this.state.type;
        if ( type === from ) {
            return;
        }

        const changes = { type, changing: false };

        // A recipe is no post and a post no recipe: each kind keeps its own pick, so going to
        // another kind and back finds it again. One that was being replaced without a new pick
        // yet is the one that was there.
        if ( 'external' !== from ) {
            this.picks[ from ] = this.state.post || ( this.state.changing && this.keptPost ) || false;
        }
        if ( 'external' !== type ) {
            const pick = this.picks[ type ] || false;
            changes.post = pick;
            if ( pick && ! this.state.postSummaries.hasOwnProperty( pick.id ) && ! pick.name ) {
                this.loadPostSummary( pick.id );
            }
        }
        // A pick that comes back shows as its card.
        this.pickedHere = false;
        this.keptPost = null;

        // Called once the details loaded for the link are cleared (changeSource).
        this.changeSource( changes, () => {
            let setAside = {};
            if ( 'external' === from && 'external' !== type ) {
                // An image that only links to another website and the image credit can't show for
                // a recipe or post (the front end leaves them out): kept aside for External site.
                const external = {};
                const kept = {};
                if ( isLinkedImage( this.latestFields.image ) ) {
                    external.image = this.latestFields.image;
                    kept.image = { id: 0, url: '' };
                }
                if ( this.latestFields.credit ) {
                    external.credit = this.latestFields.credit;
                    kept.credit = '';
                }
                this.externalOnly = Object.keys( external ).length ? external : null;
                Object.assign( this.latestFields, kept );
                setAside = kept;
            }

            if ( 'external' === type && this.externalOnly ) {
                // Back to External site: its own image and credit come back where nothing replaced them.
                const back = {};
                if ( this.externalOnly.image && ! hasImage( this.latestFields.image ) ) {
                    back.image = this.externalOnly.image;
                }
                if ( this.externalOnly.credit && ! this.latestFields.credit ) {
                    back.credit = this.externalOnly.credit;
                }
                this.externalOnly = null;
                Object.assign( this.latestFields, back );
                return back;
            }

            if ( 'external' !== type ) {
                // What stays (a name, summary, button text or image) is saved with the recipe or
                // post too, so it shows instead of waiting folded away. From any kind to any.
                return { ...setAside, ...this.unfoldFor( { ...this.latestFields, button: this.state.button } ) };
            }

            return {};
        } );
    }

    /**
     * "Change how it shows" after another kind or pick: open when it holds anything that would
     * be saved, so nothing is saved that is out of sight.
     *
     * @param {Object} fields { name, summary, image, button } as they are now.
     * @return {Object} State changes.
     */
    unfoldFor( fields ) {
        this.foldedByUser = false;
        return hasOverrides( fields ) ? { customize: true } : {};
    }

    /**
     * A recipe or post picked in the picker (or the one that was there kept).
     *
     * @param {Object|false} post     The pick, or false for none.
     * @param {Function}     callback Optional: called once the state has it.
     */
    pickPost( post, callback = undefined ) {
        if ( post ) {
            // A double click picks with its first click: when that click unfolded what will be
            // saved, its second one doesn't add the item before that can be seen.
            const unfolds = ! this.state.customize && hasOverrides( this.currentFields() );
            this.revealedPick = unfolds ? post.id : ( this.revealedPick === post.id ? post.id : null );
        }
        this.setState( { post, ...( post ? this.unfoldFor( this.currentFields() ) : {} ) }, callback );
    }

    /**
     * The name, summary, image and button text as they are now, also when not in state yet.
     *
     * @return {Object}
     */
    currentFields() {
        return { name: this.latestFields.name, summary: this.latestFields.summary, image: this.latestFields.image, button: this.state.button };
    }

    toggleCustomize() {
        const customize = ! this.state.customize;
        this.foldedByUser = ! customize;
        this.revealedPick = null;
        this.setState( { customize } );
    }

    changeField( field, value ) {
        const oldValue = this.latestFields[ field ];
        if ( valueSignature( field, oldValue, this.state.fallbackToTextarea ) !== valueSignature( field, value, this.state.fallbackToTextarea ) ) {
            this.protectedFields[ field ] = true;
        }
        this.latestFields[ field ] = value;
        this.setState({ [ field ]: value });
    }

    loadDetailsFromURL( provider = wprm_admin.settings.recipe_roundup_metadata_provider || 'auto', refresh = false ) {
        if ( this.state.loading ) { return; }
        // The summary goes away while loading: pass its pending text on first, so the merge
        // below keeps it (it updates latestFields right away).
        this.editSession.flush();
        if ( document.activeElement && document.activeElement.blur ) { document.activeElement.blur(); }
        const url = this.state.link;
        if ( ! validMetadataUrl( url ) ) {
            this.setState({ metadataStatus: __wprm( 'Enter a complete http:// or https:// URL.' ), metadataStatusKind: 'error' });
            return;
        }
        const replace = this.state.replaceDetails;
        const request = { url, generation: ++this.requestGeneration };
        this.setState({ loading: true, linkError: false, metadataStatus: __wprm( 'Loading details…' ), metadataStatusKind: 'loading', metadataProvider: provider, metadataRequestedProvider: provider }, async () => {
            const isCurrent = () => currentRequest( request, this.requestGeneration, this.state );
            if ( ! isCurrent() ) { return; }
            let timer;
            try {
                const timeout = new Promise( ( resolve, reject ) => {
                    timer = setTimeout( () => reject( new Error( 'timeout' ) ), 25000 );
                    this.metadataTimeout = timer;
                } );
                // A failed request is shown in this status, under the button that tries again,
                // instead of the shared notice opening over the modal.
                let failure = false;
                const result = await Promise.race( [ Api.utilities.getUrlMetadata( url, provider, refresh, { onFailure: description => { failure = description; } } ), timeout ] );
                if ( ! isCurrent() ) { return; }
                if ( failure ) {
                    const status = <RequestFailureInline as="span" short failure={ failure } lead={ __wprm( 'Details could not be loaded: %reason%' ) } note={ __wprm( 'Try again or enter the details manually.' ) } />;
                    this.setState({ metadataStatus: status, metadataStatusKind: 'error', metadataFetched: true });
                    return;
                }
                if ( ! result || ! result.success ) {
                    let message = result && result.message ? result.message : __wprm( 'Details could not be loaded. Check the URL or enter the details manually.' );
                    if ( result && result.retry_after ) { message += ' ' + retryMessage( result.retry_after, __wprm ); }
                    if ( result && result.cached ) { message += ' ' + __wprm( 'Recent unsuccessful attempt. Use Reload details to try again.' ); }
                    this.setState({ metadataStatus: message, metadataStatusKind: 'error', metadataFetched: true, metadataProvider: result && result.provider_used || provider });
                    return;
                }
                const { updates, kept } = mergeMetadata( this.latestFields, result, this.autoValues, this.protectedFields, this.state.fallbackToTextarea, replace );
                if ( replace ) { Object.keys( updates ).forEach( field => { delete this.protectedFields[ field ]; } ); }
                Object.assign( this.autoValues, updates );
                Object.assign( this.latestFields, updates );
                let message = result.provider_used === 'php' ? __wprm( 'Details loaded from website.' ) : __wprm( 'Details loaded using Microlink.' );
                if ( result.cached ) { message += ' ' + __wprm( 'Cached details.' ); }
                const missing = missingDetailsMessage( result, __wprm );
                if ( missing ) { message += ' ' + missing; }
                if ( replace ) { message += ' ' + __wprm( 'Available details replaced the existing values.' ); }
                if ( kept ) { message += ' ' + __wprm( 'Your existing edits were kept.' ); }
                this.setState({ ...updates, metadataStatus: message, metadataStatusKind: 'success', metadataFetched: true, metadataProvider: result.provider_used, replaceDetails: false });
            } catch ( error ) {
                if ( isCurrent() ) {
                    this.setState({ metadataStatus: __wprm( 'Details could not be loaded. Try again or enter the details manually.' ), metadataStatusKind: 'error', metadataFetched: true });
                }
            } finally {
                clearTimeout( timer );
                if ( isCurrent() ) { this.setState({ loading: false }); }
            }
        } );
    }

    loadMainDetails() {
        // First attempt uses the configured provider. Later attempts repeat the originally requested provider and bypass caches.
        if ( this.state.metadataFetched ) {
            this.loadDetailsFromURL( this.state.metadataRequestedProvider || wprm_admin.settings.recipe_roundup_metadata_provider, true );
        } else {
            this.loadDetailsFromURL();
        }
    }

    selectImage() {
        Media.selectImage( ( attachment ) => {
            this.changeField( 'image', { id: attachment.id, url: attachment.url } );
            this.setState( { imageFailure: null } );
        } );
    }

    saveImage() {
        const url = this.state.image.url;

        if ( ! url || this.state.saving ) {
            return;
        }

        let failure = false;
        this.setState( { saving: true, imageFailure: null }, () => {
            Api.utilities.saveImage( url, { onFailure: ( description ) => { failure = description; } } ).then( ( image ) => {
                if ( ! this.mounted ) {
                    return;
                }

                if ( image && image.id ) {
                    this.changeField( 'image', image );
                    this.setState( { saving: false } );
                } else {
                    this.setState( { saving: false, imageFailure: failure || false } );
                }
            } );
        } );
    }

    submit( event, next = false ) {
        if ( event ) {
            event.preventDefault();
        }

        if ( this.state.loading || this.state.saving || this.done || ! this.selectionsMade() ) {
            return;
        }

        // A saved link that wasn't changed goes back as it was. A new or changed one must be a
        // link the front end keeps; it is saved without surrounding spaces.
        const savedLink = null !== this.savedLink && this.state.link === this.savedLink;
        const linkProblem = 'external' === this.state.type && ! savedLink ? roundupLinkProblem( this.state.link, siteLinkProtocols() ) : '';
        if ( linkProblem ) {
            // false, or what is wrong: 'invalid' or 'dot-relative'. From the preview, back to
            // editing, where the message is.
            this.setState( { linkError: linkProblem, preview: false }, () => {
                if ( this.linkField.current ) {
                    this.linkField.current.focus();
                }
            } );
            return;
        }

        // A name, summary, image or button text is saved with a recipe or post too. Folded away
        // without having been seen (only the person folding it themselves counts), it is shown
        // first instead of being saved out of sight.
        if ( 'external' !== this.state.type && ! this.state.customize && ! this.foldedByUser ) {
            this.editSession.flush();
            if ( hasOverrides( this.currentFields() ) ) {
                this.setState( { customize: true, preview: false }, () => {
                    if ( this.customizeToggle.current ) {
                        this.customizeToggle.current.focus();
                    }
                } );
                return;
            }
        }

        const finish = () => {
            if ( this.done || ! this.mounted ) {
                return;
            }

            this.done = true;
            if ( 'function' === typeof this.props.args.insertCallback ) {
                const { type, post, nofollow, newtab, name, summary, image, credit, button } = this.state;
                const link = savedLink ? this.state.link : this.state.link.trim();
                const fields = { type, post, link, nofollow, newtab, name, summary, image, credit, button };
                if ( next && this.props.args.onNext ) {
                    this.props.args.onNext( fields );
                    return;
                }
                this.props.args.insertCallback( fields );
            }
            this.props.maybeCloseModal();
        };

        // Text still waiting in the summary is passed on first, and the item is handed over
        // once the state has it. Otherwise right away, so callers have the item on the click.
        if ( this.editSession.flush() ) {
            this.setState( {}, finish );
        } else {
            finish();
        }
    }

    renderTypeChoice() {
        const { type } = this.state;
        const idPrefix = this.idPrefix();
        const types = [
            { value: 'internal', label: __wprm( 'My recipes' ) },
            { value: 'post', label: __wprm( 'Posts & pages' ) },
            { value: 'external', label: __wprm( 'External site' ) },
        ];

        return (
            <fieldset className="wprm-admin-modal-roundup-type">
                <legend className="wprm-admin-modal-roundup-heading">{ __wprm( 'Link to' ) }</legend>
                <div className="wprm-admin-modal-roundup-type-options">
                    {
                        types.map( ( option ) => (
                            <label
                                key={ option.value }
                                className={ `wprm-admin-modal-roundup-type-option${ type === option.value ? ' wprm-admin-modal-roundup-type-option-picked' : '' }` }
                            >
                                <input
                                    type="radio"
                                    name={ `${ idPrefix }-type` }
                                    value={ option.value }
                                    checked={ type === option.value }
                                    onChange={ () => this.changeType( option.value ) }
                                />
                                <span>{ option.label }</span>
                            </label>
                        ) )
                    }
                </div>
            </fieldset>
        );
    }

    /**
     * The recipe or post of the item: a card with its name, or the picker.
     */
    renderPick() {
        const { type, post, changing } = this.state;
        const isRecipe = 'internal' === type;

        // An item that has one shows it, until another is picked.
        if ( post && ! changing && ! this.pickedHere ) {
            const known = this.summaryFor( post );
            const missing = known && known.missing;
            const failed = known && undefined !== known.failed;

            return (
                <div className="wprm-admin-modal-roundup-picked">
                    <div className="wprm-admin-modal-roundup-heading" id={ `${ this.idPrefix() }-picked-label` }>{ isRecipe ? __wprm( 'Recipe' ) : __wprm( 'Post or page' ) }</div>
                    <div className={ `wprm-admin-modal-roundup-picked-card${ missing ? ' wprm-admin-modal-roundup-picked-card-missing' : '' }` } role="group" aria-labelledby={ `${ this.idPrefix() }-picked-label` }>
                        <div className="wprm-admin-modal-roundup-picked-image">
                            { known && known.image_url ? <img src={ known.image_url } alt="" /> : null }
                        </div>
                        <div className="wprm-admin-modal-roundup-picked-text">
                            <span className="wprm-admin-modal-roundup-picked-name">
                                {
                                    known
                                    ? (
                                        failed
                                        ? <RequestFailureInline
                                            as="span"
                                            short
                                            failure={ known.failed }
                                            lead={ isRecipe ? __wprm( 'Couldn\'t load the recipe: %reason%' ) : __wprm( 'Couldn\'t load the post: %reason%' ) }
                                            fallback={ isRecipe ? __wprm( 'Couldn\'t load the recipe.' ) : __wprm( 'Couldn\'t load the post.' ) }
                                            onRetry={ () => {
                                                // Try again goes away while it loads: the focus stays on the card.
                                                if ( this.pickAnother.current ) {
                                                    this.pickAnother.current.focus();
                                                }
                                                this.loadPostSummary( post.id );
                                            } }
                                        />
                                        : ( missing ? __wprm( 'Not found. It might have been deleted.' ) : known.name )
                                    )
                                    : <Loader />
                                }
                            </span>
                            <span className="wprm-admin-modal-roundup-picked-meta">{ formatText( __wprm( 'ID %id%' ), { id: post.id } ) }</span>
                        </div>
                        <button
                            ref={ this.pickAnother }
                            type="button"
                            className="button button-compact"
                            onClick={ () => {
                                this.keptPost = post;
                                this.setState( { changing: true } );
                            } }
                        >{ isRecipe ? __wprm( 'Pick another recipe' ) : __wprm( 'Pick another post' ) }</button>
                    </div>
                </div>
            );
        }

        return (
            <div className="wprm-admin-modal-roundup-picker">
                <Picker
                    key={ type }
                    source={ this.sources[ type ] }
                    // Picking another: nothing is picked until one is, and the item keeps the one
                    // that was there meanwhile (the picker doesn't list it when it isn't among the
                    // latest, and would let go of it).
                    value={ changing && ! this.pickedHere ? null : ( post || null ) }
                    onChange={ ( picked ) => {
                        if ( ! picked && changing && this.keptPost ) {
                            this.pickedHere = false;
                            this.pickPost( this.keptPost );
                            return;
                        }
                        this.pickedHere = true;
                        this.pickPost( picked || false );
                    } }
                    onConfirm={ ( picked ) => {
                        this.pickedHere = true;
                        const unfolds = this.revealedPick === picked.id || ( ! this.state.customize && hasOverrides( this.currentFields() ) );
                        this.pickPost( picked, () => {
                            // Picked, and what will be saved with it unfolded: added once seen.
                            if ( unfolds ) {
                                this.revealedPick = null;
                                return;
                            }
                            this.submit();
                        } );
                    } }
                    // Enter submits the form; focus starts here for a new item.
                    autoFocus={ this.isNew || changing }
                    idPrefix={ `${ this.idPrefix() }-picker-${ type }` }
                    label={ isRecipe ? __wprm( 'Find a recipe' ) : __wprm( 'Find a post or page' ) }
                    placeholder={ isRecipe ? __wprm( 'Search by name or ID' ) : __wprm( 'Search by title or ID' ) }
                />
                {
                    changing && this.keptPost
                    &&
                    <button
                        type="button"
                        className="button-link wprm-admin-modal-roundup-keep"
                        onClick={ () => {
                            const kept = this.keptPost;
                            this.keptPost = null;
                            this.pickedHere = false;
                            this.setState( { changing: false } );
                            // The picker goes away with the focus in it: back to the button it came from.
                            this.pickPost( kept, () => {
                                if ( this.pickAnother.current ) {
                                    this.pickAnother.current.focus();
                                }
                            } );
                        } }
                    >{ __wprm( 'Keep the one that was there' ) }</button>
                }
            </div>
        );
    }

    renderLink() {
        const providers = ( wprm_admin.settings.recipe_roundup_metadata_providers || [] ).filter( provider => provider !== this.state.metadataProvider );
        const statusKind = this.state.metadataStatusKind;
        const linkId = `${ this.idPrefix() }-link`;
        const errorId = `${ this.idPrefix() }-link-error`;

        return (
            <div className="wprm-admin-modal-roundup-source-section">
                <label className="wprm-admin-modal-roundup-heading" htmlFor={ linkId }>{ __wprm( 'Recipe URL' ) }</label>
                <div className="wprm-admin-modal-roundup-link-row">
                    <textarea
                        ref={ this.linkField }
                        id={ linkId }
                        className="wprm-admin-modal-roundup-link"
                        name="roundup-link"
                        rows={ 1 }
                        inputMode="url"
                        autoComplete="off"
                        autoCapitalize="off"
                        spellCheck={ false }
                        placeholder="https://demo.wprecipemaker.com/amazing-vegetable-pizza/"
                        value={ this.state.link }
                        disabled={ this.state.loading }
                        autoFocus={ this.isNew }
                        aria-invalid={ this.state.linkError ? 'true' : undefined }
                        aria-describedby={ this.state.linkError ? errorId : undefined }
                        onChange={ (e) => {
                            // A URL is a single line: the textarea only exists to wrap long URLs.
                            this.changeSource({ link: e.target.value.replace( /[\r\n]+/g, '' ) });
                        }}
                        onKeyDown={ (e) => {
                            if ( 'Enter' === e.key ) {
                                // Enter loads the details of a new address, as that is the next step.
                                e.preventDefault();
                                if ( ! e.nativeEvent.isComposing && this.state.link && ! this.state.metadataFetched ) {
                                    this.loadMainDetails();
                                }
                            }
                        }}
                    />
                    <button
                        type="button"
                        className="button button-compact wprm-admin-modal-roundup-load-details"
                        disabled={ this.state.loading || ! this.state.link }
                        aria-busy={ this.state.loading ? 'true' : 'false' }
                        onClick={ () => this.loadMainDetails() }
                    >
                        { this.state.metadataFetched ? __wprm( 'Reload details' ) : __wprm( 'Load details' ) }
                    </button>
                </div>
                {
                    this.state.linkError
                    &&
                    <p className="wprm-admin-modal-roundup-field-error" id={ errorId }>
                        { linkProblemMessage( this.state.linkError, __wprm ) }
                    </p>
                }
                { ! this.state.metadataStatus && ! this.state.linkError && <p className="wprm-admin-modal-roundup-field-help">{ __wprm( 'Load details fills in the name, summary and image from that page.' ) }</p> }
                { hasProtectedDetails( this.latestFields, this.autoValues, this.protectedFields, this.state.fallbackToTextarea ) &&
                    <Fragment>
                        <label className="wprm-roundup-metadata-replace">
                            <input
                                type="checkbox"
                                checked={ this.state.replaceDetails }
                                disabled={ this.state.loading }
                                onChange={ e => this.setState({ replaceDetails: e.target.checked }) }
                            />
                            { __wprm( 'Replace existing details' ) }
                        </label>
                        { this.state.replaceDetails && <p className="wprm-roundup-metadata-replace-help">{ __wprm( 'The next load replaces your name, summary, image and credit where new values are available.' ) }</p> }
                    </Fragment>
                }
                <div
                    className={ `wprm-roundup-metadata-status${ statusKind ? ` wprm-roundup-metadata-status-${ statusKind }` : '' }` }
                    role="status"
                    aria-live="polite"
                >{ this.state.metadataStatus }</div>
                { this.state.metadataFetched && 0 < providers.length &&
                    <div className="wprm-roundup-metadata-actions">
                        { providers.map( provider => (
                            <button
                                key={ provider }
                                type="button"
                                className={ `wprm-roundup-provider-retry ${ statusKind === 'error' ? 'button button-compact' : 'button-link' }` }
                                disabled={ this.state.loading || ! this.state.link }
                                onClick={ () => this.loadDetailsFromURL( provider ) }
                            >
                                { provider === 'php' ? __wprm( 'Try self-hosted' ) : __wprm( 'Try Microlink' ) }
                            </button>
                        ) ) }
                    </div>
                }
            </div>
        );
    }

    renderLinkOptions() {
        const idPrefix = this.idPrefix();

        return (
            <fieldset className="wprm-admin-modal-roundup-source-section wprm-admin-modal-roundup-link-options">
                <legend className="wprm-admin-modal-roundup-heading">{ __wprm( 'Link options' ) }</legend>
                <label className="wprm-admin-modal-roundup-checkbox" htmlFor={ `${ idPrefix }-new-tab` }>
                    <input
                        id={ `${ idPrefix }-new-tab` }
                        type="checkbox"
                        checked={ this.state.newtab }
                        onChange={(e) => {
                            this.setState({ newtab: e.target.checked });
                        }}
                    />
                    { __wprm( 'Open link in new tab' ) }
                </label>
                <label className="wprm-admin-modal-roundup-checkbox" htmlFor={ `${ idPrefix }-nofollow` }>
                    <input
                        id={ `${ idPrefix }-nofollow` }
                        type="checkbox"
                        checked={ this.state.nofollow }
                        onChange={(e) => {
                            this.setState({ nofollow: e.target.checked });
                        }}
                    />
                    { __wprm( 'Add rel="nofollow" to link' ) }
                </label>
            </fieldset>
        );
    }

    renderImage() {
        const { type, image } = this.state;
        const shown = hasImage( image );
        const isExternalImage = 'external' === type && -1 === parseInt( image.id, 10 ) && '' !== image.url;
        const labelId = `${ this.idPrefix() }-image-label`;

        return (
            <div className="wprm-admin-modal-roundup-image" role="group" aria-labelledby={ labelId }>
                <div className="wprm-admin-modal-roundup-image-header">
                    <div className="wprm-admin-modal-roundup-field-label" id={ labelId }>
                        { __wprm( 'Image' ) }
                    </div>
                    {
                        shown && ! this.state.saving
                        &&
                        <div className="wprm-admin-modal-roundup-image-actions">
                            {
                                isExternalImage
                                &&
                                <button type="button" className="button button-compact" onClick={ this.saveImage }>{ __wprm( 'Save image locally' ) }</button>
                            }
                            <button type="button" className="button button-compact" onClick={ this.selectImage }>{ __wprm( 'Change image' ) }</button>
                            <button type="button" className="button button-compact" onClick={ () => this.changeField( 'image', { id: 0, url: '' } ) }>{ __wprm( 'Remove image' ) }</button>
                        </div>
                    }
                </div>
                {
                    this.state.saving
                    ?
                    <div className="wprm-admin-modal-roundup-image-saving" role="status"><Loader /><span>{ __wprm( 'Saving image…' ) }</span></div>
                    :
                    <Fragment>
                        {
                            shown
                            ?
                            <div className="wprm-admin-modal-roundup-image-preview">
                                <img src={ image.url } alt="" />
                                { isExternalImage && <span className="wprm-admin-modal-roundup-image-badge">{ __wprm( 'External image' ) }</span> }
                            </div>
                            :
                            <button type="button" className="button button-compact wprm-admin-modal-roundup-image-select" onClick={ this.selectImage }>{ __wprm( 'Select image' ) }</button>
                        }
                    </Fragment>
                }
                {
                    null !== this.state.imageFailure
                    &&
                    <RequestFailureInline
                        className="wprm-admin-modal-roundup-image-failure"
                        failure={ this.state.imageFailure || null }
                        short
                        lead={ __wprm( 'The image could not be saved: %reason%' ) }
                        fallback={ __wprm( 'The image could not be saved.' ) }
                        onRetry={ this.saveImage }
                    />
                }
                {
                    'external' === type && shown
                    &&
                    <div className="wprm-admin-modal-roundup-field wprm-admin-modal-roundup-image-credit">
                        <label>
                            <span className="wprm-admin-modal-roundup-field-label">{ __wprm( 'Image credit' ) }</span>
                            <FieldText
                                name="image-credit"
                                placeholder={ 'demo.wprecipemaker.com' }
                                value={ this.state.credit }
                                onChange={ (credit) => {
                                    this.changeField( 'credit', credit );
                                }}
                            />
                        </label>
                        { this.autoValues.credit && ! this.protectedFields.credit && <p className="wprm-admin-modal-roundup-field-help">{ __wprm( 'Suggested from the website name; edit if needed.' ) }</p> }
                    </div>
                }
            </div>
        );
    }

    renderFields() {
        const { type } = this.state;

        // Hide fields while fetching so the rich text editor remounts with the fetched values.
        if ( this.state.loading ) {
            return <div className="wprm-admin-modal-roundup-loading"><Loader/></div>;
        }

        const summary = 'external' !== type ? this.summaryFor( this.state.post ) : null;
        const known = summary && ! summary.missing && undefined === summary.failed ? summary : null;
        const pickedName = known ? known.name : ( this.state.post && this.state.post.name ? this.state.post.name : '' );
        let namePlaceholder = __wprm( 'Name of the recipe' );
        if ( 'external' !== type ) {
            namePlaceholder = pickedName ? pickedName : ( 'internal' === type ? __wprm( 'The recipe\'s name' ) : __wprm( 'The post\'s title' ) );
        }
        const summaryPlaceholder = 'external' === type
            ? __wprm( 'Short description of this recipe…' )
            : ( 'internal' === type ? __wprm( 'The recipe\'s summary' ) : __wprm( 'The post\'s excerpt' ) );

        return (
            <Fragment>
                { this.renderImage() }
                <label className="wprm-admin-modal-roundup-field">
                    <span className="wprm-admin-modal-roundup-field-label">{ __wprm( 'Name' ) }</span>
                    <FieldText
                        name="recipe-name"
                        placeholder={ namePlaceholder }
                        value={ this.state.name }
                        onChange={ (name) => {
                            this.changeField( 'name', name );
                        }}
                    />
                </label>
                {
                    this.state.fallbackToTextarea
                    ?
                    <label className="wprm-admin-modal-roundup-field">
                        <span className="wprm-admin-modal-roundup-field-label">{ __wprm( 'Summary' ) }</span>
                        <FieldTextarea
                            placeholder={ summaryPlaceholder }
                            value={ this.state.summary }
                            onChange={ (summary) => {
                                this.changeField( 'summary', summary );
                            }}
                        />
                    </label>
                    :
                    <div className="wprm-admin-modal-roundup-field" role="group" aria-labelledby={ `${ this.idPrefix() }-summary-label` }>
                        <div className="wprm-admin-modal-roundup-field-label" id={ `${ this.idPrefix() }-summary-label` }>{ __wprm( 'Summary' ) }</div>
                        <FieldRichText
                            key={ this.state.metadataRevision }
                            toolbar="roundup"
                            placeholder={ summaryPlaceholder }
                            value={ this.state.summary }
                            onChange={ (summary) => {
                                // Remove empty lines before saving.
                                summary = summary.replaceAll( '<p></p>', '' );
                                summary = summary.replaceAll( '<p><br></p>', '' );
                                summary = summary.replaceAll( '<p><br/></p>', '' );

                                this.changeField( 'summary', summary );
                            }}
                        />
                    </div>
                }
                <label className="wprm-admin-modal-roundup-field">
                    <span className="wprm-admin-modal-roundup-field-label">{ __wprm( 'Button text' ) }</span>
                    <FieldText
                        placeholder={ __wprm( 'Leave blank to use the template\'s text' ) }
                        value={ this.state.button }
                        onChange={ (button) => {
                            this.setState({ button });
                        }}
                    />
                </label>
            </Fragment>
        );
    }

    renderDetails() {
        const { type, customize } = this.state;
        const detailsId = `${ this.idPrefix() }-details`;

        if ( 'external' === type ) {
            return (
                <div className="wprm-admin-modal-roundup-details" id={ detailsId }>
                    { this.renderFields() }
                </div>
            );
        }

        // For a recipe or post the item shows its own name, summary and image: changing them is optional.
        return (
            <div className="wprm-admin-modal-roundup-customize">
                <button
                    type="button"
                    className="wprm-admin-modal-roundup-customize-toggle"
                    aria-expanded={ customize }
                    aria-controls={ detailsId }
                    ref={ this.customizeToggle }
                    onClick={ () => this.toggleCustomize() }
                >
                    <svg className="wprm-admin-modal-roundup-customize-chevron" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M7.5 5l5 5-5 5" /></svg>
                    <span className="wprm-admin-modal-roundup-customize-text">
                        <span className="wprm-admin-modal-roundup-customize-label">{ __wprm( 'Change how it shows' ) }</span>
                        <span className="wprm-admin-modal-roundup-customize-hint">
                            { 'internal' === type ? __wprm( 'Optional: another name, summary, image or button text than the recipe\'s.' ) : __wprm( 'Optional: another name, summary, image or button text than the post\'s.' ) }
                        </span>
                    </span>
                </button>
                <div className="wprm-admin-modal-roundup-details" id={ detailsId } hidden={ ! customize }>
                    { customize && this.renderFields() }
                </div>
            </div>
        );
    }

    idPrefix() {
        return ( this.props.titleId || 'wprm-admin-modal-roundup-title' ).replace( /-title$/, '' ) + '-roundup';
    }

    openPreview() {
        // The preview shows the summary as typed, also text still waiting to be passed on.
        this.editSession.flush();
        this.editScroll = this.scrollParent() ? this.scrollParent().scrollTop : 0;
        this.setState({ preview: true });
    }

    componentDidUpdate( prevProps, prevState ) {
        if ( this.props.onExternalChange && this.state !== prevState ) {
            this.props.onExternalChange( this.externalDraft() );
        }
        if ( this.state.preview !== prevState.preview ) {
            if ( this.state.preview ) {
                document.addEventListener( 'keydown', this.onPreviewKeyDown, true );
            } else {
                document.removeEventListener( 'keydown', this.onPreviewKeyDown, true );
            }
        }
    }

    /**
     * Escape anywhere in the window while the preview shows, like on the footer's Preview
     * button, goes back to editing instead of closing the window. Before react-modal sees it.
     * Inside the preview's frame, Preview.js does the same.
     *
     * @param {KeyboardEvent} event
     */
    onPreviewKeyDown( event ) {
        if ( 'Escape' !== event.key || event.defaultPrevented || ! this.state.preview || event.isComposing ) {
            return;
        }

        const title = document.getElementById( this.props.titleId || 'wprm-admin-modal-roundup-title' );
        const win = title ? title.closest( '.ReactModal__Content' ) : null;
        if ( ! win || ! win.contains( event.target ) ) {
            return;
        }

        event.preventDefault();
        event.stopPropagation();
        this.closePreview();
    }

    closePreview() {
        this.setState({ preview: false }, () => {
            if ( this.scrollParent() ) {
                this.scrollParent().scrollTop = this.editScroll || 0;
            }
            if ( this.previewButton.current ) {
                this.previewButton.current.focus();
            }
        });
    }

    scrollParent() {
        return this.form.current ? this.form.current.closest( '.wprm-recipe-editor-dialog-body' ) : null;
    }

    // The list picker keeps this editor mounted when switching tabs, including its
    // pending rich text, metadata request and image selection.
    externalDraft() {
        const data = this.previewItem();
        data.link = data.link.trim();
        data.type = 'external';
        data.summary = data.summary.replace( /\r?\n|\r/g, '%0A' );
        const problem = roundupLinkProblem( data.link, siteLinkProtocols() );
        return {
            data,
            ready: !! data.link && ! problem,
            problem: problem && data.link ? linkProblemMessage( problem, __wprm ) : '',
            saving: this.state.saving,
            busy: this.state.saving || this.state.loading,
        };
    }

    previewItem() {
        const { type, post, link, nofollow, newtab, name, summary, image, credit, button } = this.state;
        const saved = this.props.args.fields && this.props.args.fields.roundup || {};
        return {
            id: type === 'external' ? 0 : post && post.id || 0,
            link, nofollow: nofollow ? '1' : '', newtab: newtab ? '1' : '',
            name, summary, image: parseInt( image.id, 10 ) || 0, image_url: image.url || '', credit, button,
            template: saved.template || '',
        };
    }

    render() {
        const { type, preview, loading, saving } = this.state;
        const titleId = this.props.titleId || 'wprm-admin-modal-roundup-title';
        const formId = `${ this.idPrefix() }-form`;
        const ready = this.selectionsMade();

        if ( this.props.onExternalChange ) {
            return (
                <EditSessionContext.Provider value={ this.editSession }>
                    <FieldToolbarContext.Provider value={ true }>
                        <div className="wprm-admin-modal-roundup-container wprm-admin-modal-roundup-container-external">
                            { this.renderLink() }
                            { this.renderDetails() }
                            { this.renderLinkOptions() }
                        </div>
                    </FieldToolbarContext.Provider>
                </EditSessionContext.Provider>
            );
        }

        return (
            <DialogContents
                titleId={ titleId }
                title={ this.props.args.itemTitle || ( this.isNew ? __wprm( 'Add a roundup item' ) : __wprm( 'Edit roundup item' ) ) }
                headerActions={ this.props.args.itemTitle && <button type="button" className="button-link" onClick={ this.props.maybeCloseModal }>{ __wprm( 'Back to list' ) }</button> }
                onClose={ () => this.props.maybeCloseModal() }
                footer={
                    <Fragment>
                        <button
                            ref={ this.previewButton }
                            type="button"
                            className="button button-compact wprm-roundup-preview-toggle"
                            aria-pressed={ preview }
                            disabled={ loading || saving || ! ready }
                            onClick={ () => preview ? this.closePreview() : this.openPreview() }
                        >{ __wprm( 'Preview' ) }</button>
                        <button type="button" className="button button-compact" onClick={ () => this.props.maybeCloseModal() }>{ __wprm( 'Cancel' ) }</button>
                        { this.props.args.onNext && <button type="button" className="button button-compact" disabled={ loading || saving || ! ready } onClick={ event => this.submit( event, true ) }>{ __wprm( 'Update & next' ) }</button> }
                        <button
                            type="submit"
                            form={ formId }
                            className="button button-primary button-compact"
                            disabled={ loading || saving || ! ready }
                        >
                            { this.isNew ? __wprm( 'Add item' ) : __wprm( 'Update item' ) }
                        </button>
                    </Fragment>
                }
            >
                <EditSessionContext.Provider value={ this.editSession }>
                    { /* The summary's text toolbar shows at the field, in its compact form. */ }
                    <FieldToolbarContext.Provider value={ true }>
                        <form
                            ref={ this.form }
                            id={ formId }
                            hidden={ preview }
                            className={ `wprm-admin-modal-roundup-container wprm-admin-modal-roundup-container-${ type }` }
                            onSubmit={ this.submit }
                        >
                            { this.renderTypeChoice() }
                            { 'external' === type ? this.renderLink() : this.renderPick() }
                            { this.props.args.itemTitle && 'external' !== type && <div className="wprm-admin-modal-list-help">
                                { __wprm( 'Changes apply only to this roundup. Leave a field blank to use the original.' ) }
                            </div> }
                            { this.renderDetails() }
                            { 'external' === type && this.renderLinkOptions() }
                        </form>
                    </FieldToolbarContext.Provider>
                </EditSessionContext.Provider>
                { preview && <Preview item={ this.previewItem() } listTemplate={ this.props.args.listTemplate } onClose={ () => this.closePreview() } /> }
            </DialogContents>
        );
    }
}
