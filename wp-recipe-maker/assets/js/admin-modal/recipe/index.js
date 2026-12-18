import React, { Component } from 'react';
import { flushSync } from 'react-dom';

import '../../../css/admin/modal/recipe.scss';

import Api from 'Shared/Api';
import { __wprm } from 'Shared/Translations';

import EditRecipe from './edit';
import { hasYouTube } from './YouTubeSetup';
import { flushPreferences, forgetPreferences, loadPreferences } from '../config/preferences';
import { getDeviceModalStorage, getModalStorage, startExampleSession } from '../config/storage';
import { guardExample } from 'Shared/exampleGuard';
import { confirmDialog } from 'Modal/general/Dialog';
import { createEditSession, EditSessionContext } from './editing/flush';
import { retainDisplayCaches, withoutDisplayCaches } from './editing/display-cache';
import { applyTermProducts, rememberTermProduct } from './editing/product-rows';
import { applyTermFields, noteTermFields } from './editing/term-fields';
import { normalizeImportedServings, recipeFlags } from './editing/import';
import { newRecipeFromRevision } from './editing/revisions';
import { ensureRowUids } from './editing/row-uids';
import { outgoingRecipe } from './editing/outgoing';
import { withAllCustomTimes, withCustomTimes, withImportedCustomTimes, withNewCustomTimeUids, withoutCustomTimeUids } from './editing/time-text';
import { fillLeftOutFields, getUnreadableFields, snapshotUnreadable, withoutUntouchedUnreadable } from './editing/unreadable-fields';
import {
    createBackupWriter,
    createSessionId,
    getBackupName,
    listNewRecipeBackups,
    noteUnmountBackup,
    purgeExpiredBackups,
    readBackup,
} from './backup/backup';

const isEnabledSetting = ( value, defaultValue = true ) => {
    if ( 'undefined' === typeof value || null === value ) {
        return defaultValue;
    }

    if ( 'boolean' === typeof value ) {
        return value;
    }

    if ( 'number' === typeof value ) {
        return 0 !== value;
    }

    if ( 'string' === typeof value ) {
        const normalized = value.trim().toLowerCase();

        if ( [ '0', 'false', 'off', 'no', '' ].includes( normalized ) ) {
            return false;
        }

        if ( [ '1', 'true', 'on', 'yes' ].includes( normalized ) ) {
            return true;
        }
    }

    return !! value;
};

/**
 * Split what describes the saved recipe off recipe data from the server.
 *
 * The version is the save precondition for the recipe as loaded (docs/recipe-modal.md) and
 * parent_post describes where it is published. Both are kept next to the recipe, so history,
 * backups and change detection never contain them.
 *
 * @param {Object} data Recipe data.
 * @return {Object} { recipe, version, parentPost }, null when the data has none.
 */
const splitVersion = ( data ) => {
    const cloned = JSON.parse( JSON.stringify( data ) );
    const version = cloned.hasOwnProperty( 'version' ) ? cloned.version : null;
    const parentPost = cloned.parent_post && 'object' === typeof cloned.parent_post ? cloned.parent_post : null;
    delete cloned.version;
    delete cloned.parent_post;

    // Older titles can store ampersands as HTML entities. The Name field and modal
    // heading both use plain text, so decode them once before recording the saved baseline.
    if ( 'string' === typeof cloned.name ) {
        cloned.name = cloned.name.replace( /&(?:amp|#0*38|#x0*26);/gi, '&' );
    }

    // Use the same off value for both the editable copy and the saved baseline.
    for ( const key of recipeFlags ) {
        if ( '0' === cloned[ key ] ) { cloned[ key ] = false; }
    }

    // All custom times, also of a recipe from before 20.0.0 like an older revision (time-text.js).
    return { recipe: withAllCustomTimes( ensureRowUids( cloned ) ), version, parentPost };
};

const hasOwn = ( object, key ) => !! object && 'object' === typeof object && Object.prototype.hasOwnProperty.call( object, key );
const asObject = ( value ) => value && 'object' === typeof value && ! Array.isArray( value ) ? value : {};
const isEmptyValue = ( value ) => undefined === value || null === value || false === value || '' === value;

/**
 * What a save sends: the editor's recipe, and an empty value for what an earlier save of this session
 * wrote to the site and the editor's recipe no longer has. That is an undo past a save: the nutrition
 * facts and the calculation stored with them that "Use these values" added. Without the empty value the
 * site would keep them, as a save only writes the fields and nutrients it carries (WPRM_Recipe_Saver,
 * which the importers and partial saves rely on).
 *
 * Only what this session wrote: a field or nutrient the editor's recipe never had, like the stored
 * calculation and the nutrients a restored revision doesn't know about, stays as the site has it.
 *
 * @param {Object} recipe   The editor's recipe.
 * @param {Object} original The recipe as the site has it now (originalRecipe).
 * @param {Object} written  { calculation, nutrients: { key: true } } what this session wrote.
 * @return {Object} The data to send.
 */
const withUndoneValues = ( recipe, original, written ) => {
    let data = recipe;

    if ( written.calculation && ! hasOwn( recipe, 'nutrition_calculation' ) && hasOwn( original, 'nutrition_calculation' ) && ! isEmptyValue( original.nutrition_calculation ) ) {
        data = { ...data, nutrition_calculation: '' };
    }

    const before = asObject( original && original.nutrition );
    const now = asObject( recipe.nutrition );
    const undone = Object.keys( before ).filter( ( nutrient ) => written.nutrients[ nutrient ] && ! hasOwn( now, nutrient ) && ! isEmptyValue( before[ nutrient ] ) );
    if ( undone.length ) {
        const nutrition = { ...now };
        undone.forEach( ( nutrient ) => { nutrition[ nutrient ] = ''; } );
        data = { ...data, nutrition };
    }

    return data;
};

/**
 * Note what a save writes to the site: the calculation and the nutrients it sends with another value
 * than the site has (see withUndoneValues()).
 *
 * @param {Object} written  { calculation, nutrients }, changed in place.
 * @param {Object} sent     The data sent.
 * @param {Object} original The recipe as the site had it before the save.
 */
const noteWritten = ( written, sent, original ) => {
    if ( hasOwn( sent, 'nutrition_calculation' ) && ! isEmptyValue( sent.nutrition_calculation )
        && JSON.stringify( sent.nutrition_calculation ) !== JSON.stringify( hasOwn( original, 'nutrition_calculation' ) ? original.nutrition_calculation : null ) ) {
        written.calculation = true;
    }

    const before = asObject( original && original.nutrition );
    const now = asObject( sent.nutrition );
    Object.keys( now ).forEach( ( nutrient ) => {
        if ( ! hasOwn( before, nutrient ) || `${ before[ nutrient ] }` !== `${ now[ nutrient ] }` ) {
            written.nutrients[ nutrient ] = true;
        }
    } );
};

/**
 * Nutrition freshness compares servings and ingredients with when the nutrition facts were
 * last right: when the recipe opened, was saved or nutrition was recalculated. Kept here so
 * the Nutrition section can mount late or remount without resetting it.
 *
 * @param {Object} recipe Recipe.
 * @return {Object|null} Baseline, null without nutrition facts.
 */
const getNutritionBaseline = ( recipe ) => {
    const nutrition = recipe && recipe.nutrition && 'object' === typeof recipe.nutrition && ! Array.isArray( recipe.nutrition ) ? recipe.nutrition : {};
    const hasFacts = Object.keys( nutrition ).some( ( key ) => ! [ 'serving_size', 'serving_unit' ].includes( key ) && false !== nutrition[ key ] && '' !== nutrition[ key ] && null !== nutrition[ key ] );

    if ( ! hasFacts ) {
        return null;
    }

    return {
        ingredients: ( recipe.ingredients_flat || [] ).map( ( row ) => ( row && 'object' === typeof row ? { ...row } : row ) ),
        servings: { amount: recipe.servings, unit: recipe.servings_unit, unit_plural: recipe.servings_unit_plural },
        servingsNutrition: recipe.servings_nutrition,
    };
};

export default class Recipe extends Component {
    constructor(props) {
        super(props);

        // The onboarding's example recipe (args.example) leaves nothing behind, also not on this
        // device: its preferences, panels and backups live in memory until it closes
        // (config/storage.js), and requests that would change the site are refused
        // (Shared/exampleGuard). Ended again in componentWillUnmount().
        if ( props.args.example ) {
            // A preference change still waiting is saved first, as the user's own.
            flushPreferences();
            this.endExampleSession = startExampleSession();
            this.endExampleGuard = guardExample();
        }

        // Pick up preference changes made in other tabs since this page loaded.
        loadPreferences();

        const { revisionCopy, cloneRecipe, restoreRevision } = props.args;
        const startsWithChanges = !! ( revisionCopy || cloneRecipe || restoreRevision );
        const copy = revisionCopy ? newRecipeFromRevision( wprm_admin_modal.recipe, revisionCopy ) : null;
        this.omittedRevisionSections = copy ? copy.omitted : [];
        let { recipe, version: loadedVersion, parentPost } = splitVersion( copy ? copy.recipe : wprm_admin_modal.recipe );
        let loadingRecipe = false;

        // Fields the site couldn't read, which a save leaves out while they're unchanged (editing/unreadable-fields.js).
        let unreadable = {};

        if ( props.args.hasOwnProperty( 'recipe' ) ) {
            ( { recipe, version: loadedVersion, parentPost } = splitVersion( props.args.recipe ) );

            // A restored revision leaves the fields it doesn't hold as the site has them.
            const leftOut = props.args.restoreRevision && recipe.id ? fillLeftOutFields( recipe, wprm_admin_modal.recipe ) : [];
            unreadable = snapshotUnreadable( recipe, getUnreadableFields( recipe ).concat( leftOut ) );
        } else if ( props.args.hasOwnProperty( 'recipeId' ) ) {
            loadingRecipe = true;
            Api.recipe.get(props.args.recipeId).then((data) => {
                if ( data ) {
                    const { recipe, version, parentPost } = splitVersion( data.recipe );
                    const loadedUnreadable = props.args.cloneRecipe ? {} : snapshotUnreadable( recipe, getUnreadableFields( recipe ) );

                    if ( props.args.cloneRecipe ) {
                        delete recipe.id;
                        delete recipe.meta_issues;

                        // A duplicate is a new recipe: for a user who may not publish or edit the recipes
                        // of others it starts as their own draft, as the server only lets them save that.
                        if ( ! wprm_admin_modal.can_publish_and_edit_others ) {
                            recipe.post_status = 'draft';
                            recipe.post_author = wprm_admin_modal.user_id;
                            recipe.date = wprm_admin_modal.recipe.date;
                        }

                        // A separate clone belongs to the selected editing language. Keeping the
                        // source language would make translated-parent sync treat it as a shared original.
                        const multilingual = wprm_admin_modal.multilingual;
                        if ( 'public' !== wprm_admin.settings.post_type_structure
                            && multilingual && 'wpml' === multilingual.plugin
                            && multilingual.current && multilingual.languages
                            && Object.prototype.hasOwnProperty.call( multilingual.languages, multilingual.current ) ) {
                            recipe.language = multilingual.current;
                        }
                    }

                    this.setState({
                        recipe,
                        unreadable: loadedUnreadable,
                        loadedVersion: props.args.cloneRecipe ? null : version,
                        parentPost: props.args.cloneRecipe ? null : parentPost,
                        nutritionBaseline: getNutritionBaseline( recipe ),
                        recovery: this.findRecovery( recipe, props.args.cloneRecipe ? null : version ),
                        originalRecipe: startsWithChanges ? {} : JSON.parse( JSON.stringify( withoutDisplayCaches( recipe ) ) ),
                        loadingRecipe: false,
                        historyPast: [],
                        historyFuture: [],
                        historyPastUnreadable: [],
                        historyFutureUnreadable: [],
                        historyTruncated: false,
                        historySaves: [],
                        mode: 'recipe',
                    }, () => {
                        // Scroll once the loaded recipe has been rendered.
                        this.scrollToGroup( this.props.args.scrollToGroup );
                        this.registerShell( this.shell );

                        if ( this.changesMade() ) {
                            this.backup.schedule( this.state.recipe );
                        }
                    });
                } else {
                    // Loading recipe failed.
                    this.setState({
                        loadingRecipe: false,
                    });
                }
            });
        }

        // Backups of unsaved changes on this device (backup/backup.js).
        this.sessionId = createSessionId();
        // What the saves of this session wrote to the site, so a save after an undo past one of them
        // removes it again (withUndoneValues()).
        this.written = { calculation: false, nutrients: {} };
        // The example's backups stay in the example session's memory (see above); any other
        // editor uses this device, also while an example happens to be open elsewhere on the page.
        this.storage = props.args.example ? getModalStorage() : getDeviceModalStorage();
        if ( ! props.args.example ) {
            purgeExpiredBackups( this.storage );
        }
        this.backup = createBackupWriter( {
            storage: this.storage,
            getName: () => getBackupName( this.state.recipe && this.state.recipe.id, this.sessionId ),
            getVersion: () => this.state.loadedVersion,
            getDrafts: () => ( this.editSession ? this.editSession.getDrafts() : {} ),
            getUnreadable: () => ( this.state && this.state.unreadable ? this.state.unreadable : {} ),
            // A backup is restored as a complete recipe and gets new ids then (editing/outgoing.js).
            prepare: outgoingRecipe,
            onChange: ( backupStatus ) => this.setState( { backupStatus } ),
        } );

        this.state = {
            recipe,
            unreadable,
            hasPendingEdits: false,
            loadedVersion,
            parentPost,
            nutritionBaseline: getNutritionBaseline( recipe ),
            backupStatus: { status: null },
            recovery: loadingRecipe || startsWithChanges ? null : this.findRecovery( recipe, loadedVersion ),
            originalRecipe: startsWithChanges ? {} : JSON.parse( JSON.stringify( withoutDisplayCaches( recipe ) ) ),
            savingChanges: false,
            // "Update the facts" in Checks is writing (docs/plans/archive/nutrition-calculation.md, stage 3): the
            // site remembers the foods, then the facts go into the recipe as one step. The editor waits for
            // it as it waits for a save, and takes no change meanwhile (isWaiting()).
            nutritionWriting: false,
            saveResult: false,
            saveErrorMessage: false,
            // What went wrong when saving failed (RequestFailure.js), shown in the save status.
            saveFailure: false,
            saveWarnings: [],
            loadingRecipe,
            forceRerender: 0,
            historyPast: [],
            historyFuture: [],
            historyPastUnreadable: [],
            historyFutureUnreadable: [],
            // Whether the oldest steps were dropped at the limit: the History list then starts
            // at "Earlier changes" instead of the recipe as it was opened.
            historyTruncated: false,
            // { sent, saved } of the saves that changed the recipe on the way, like a new
            // recipe getting its slug: the History list describes steps without that.
            historySaves: [],
            historyLimitNotice: false,
        };
        this.historyEnabled = isEnabledSetting( wprm_admin.settings.recipe_modal_undo_redo_history, true );

        // Fields with unpublished input register here (editing/flush.js).
        this.editSession = createEditSession( {
            onPendingChange: ( hasPendingEdits ) => this.setState( { hasPendingEdits } ),
            onDraftChange: () => this.updateBackup(),
        } );

        this.historyDebounceTimer = null;
        this.historyDebounceOpen = false;
        this.historyDebounceKey = false;
        this.historyPendingSnapshot = false;
        this.historyPendingUnreadable = {};
        this.historyPendingKey = false;
        this.historyMaxSteps = 20;
        this.historyLimitNoticeTimer = null;
        this.historyLimitReachedInUpdate = false;

        // Bind functions.
        this.scrollToGroup = this.scrollToGroup.bind(this);
        this.onRecipeChange = this.onRecipeChange.bind(this);
        this.onImportJSON = this.onImportJSON.bind(this);
        this.saveRecipe = this.saveRecipe.bind(this);
        this.openYouTube = ( afterSave = null ) => {
            const setup = wprm_admin_modal.youtube_setup;
            this.setState( { youtubeDialog: {
                setup,
                recipeId: this.state.recipe.id || 0,
                afterSave: !! afterSave,
                onClose: enabled => {
                    // Neither the key nor the site choice belongs in recipe history or backups.
                    wprm_admin_modal.youtube_setup = enabled ? false : { ...setup, prompt: false };
                    this.setState( { youtubeDialog: null }, afterSave );
                },
            } } );
        };
        this.setUids = this.setUids.bind(this);
        this.allowCloseModal = this.allowCloseModal.bind(this);
        this.changesMade = this.changesMade.bind(this);
        this.onUndo = this.onUndo.bind(this);
        this.onRedo = this.onRedo.bind(this);
        this.onHistoryJump = this.onHistoryJump.bind(this);
        this.resetHistory = this.resetHistory.bind(this);
        this.showHistoryLimitNotice = this.showHistoryLimitNotice.bind(this);
        this.applyPendingEdits = this.applyPendingEdits.bind(this);
        this.getRecipeSnapshot = this.getRecipeSnapshot.bind(this);
        this.registerShell = this.registerShell.bind(this);
        this.flushBackup = this.flushBackup.bind(this);
        this.onVisibilityChange = this.onVisibilityChange.bind(this);
        this.restoreBackup = this.restoreBackup.bind(this);
        this.discardBackup = this.discardBackup.bind(this);
        this.openBackupAsNewRecipe = this.openBackupAsNewRecipe.bind(this);
        this.setNutritionBaseline = this.setNutritionBaseline.bind(this);
        this.confirmLeave = this.confirmLeave.bind(this);
        this.setNutritionWriting = this.setNutritionWriting.bind(this);
        // Set at once, not when React gets to it: a click right after must find it.
        this.nutritionWriting = false;

        // The editor shell scrolls and starts flows; until it has rendered, remember the request.
        this.shell = null;
        this.pendingScrollTarget = null;
        this.startFromHandled = false;
    }

    /**
     * Called by the editor shell when it is ready (and with null when it goes away).
     *
     * @param {Object|null} shell { scrollToTarget, startFrom }.
     */
    registerShell( shell ) {
        this.shell = shell;

        if ( ! shell || this.state.loadingRecipe ) {
            return;
        }

        if ( this.pendingScrollTarget ) {
            shell.scrollToTarget( this.pendingScrollTarget );
            this.pendingScrollTarget = null;
        }

        if ( this.props.args.startFrom && ! this.startFromHandled ) {
            this.startFromHandled = true;
            shell.startFrom( this.props.args.startFrom );
        }
    }

    /**
     * Publish what fields haven't published yet and wait until the recipe has it.
     *
     * For transitions: saving, closing, switching views, removing sections, Undo and Redo.
     * These also commit edits still open in their own editor, like a Notes block's changed
     * source (editing/flush.js); the preview's refresh passes commitDrafts false.
     *
     * @param {Object}  options
     * @param {boolean} options.commitDrafts Commit open edits too. Default true.
     * @return {Promise} Resolves once the recipe in state includes every pending edit.
     */
    applyPendingEdits( { commitDrafts = true } = {} ) {
        this.editSession.flush( { commitDrafts } );

        return new Promise( ( resolve ) => this.setState( {}, resolve ) );
    }

    /**
     * The recipe including every pending edit, right now.
     *
     * For moments that can't wait for React, like pagehide and backup writes.
     *
     * @return {Object} Recipe.
     */
    getRecipeSnapshot() {
        flushSync( () => {
            this.editSession.flush();
        } );

        return this.state.recipe;
    }

    componentDidMount() {
        if ( ! this.state.loadingRecipe ) {
            this.scrollToGroup( this.props.args.scrollToGroup );

            // Opened with unsaved changes, like a restored revision: back them up too.
            if ( this.hasUnsavedInput() ) {
                this.backup.schedule( this.state.recipe );
            }
        }

        // Write the backup right away when the tab goes to the background or the page closes.
        document.addEventListener( 'visibilitychange', this.onVisibilityChange );
        window.addEventListener( 'pagehide', this.flushBackup );
    }

    componentDidUpdate( prevProps, prevState ) {
        if ( prevState.recipe !== this.state.recipe && ! this.state.loadingRecipe && ! prevState.loadingRecipe ) {
            this.updateBackup();
        }
    }

    /**
     * Whether anything would be lost now: unsaved changes, or text in an input that isn't
     * part of the recipe yet, like a quick entry line.
     *
     * @return {bool}
     */
    hasUnsavedInput() {
        return this.changesMade() || 0 < Object.keys( this.editSession.getDrafts() ).length;
    }

    /**
     * Back up what would be lost, or remove the backup when nothing would be, for example
     * after Undo back to what the site has.
     */
    updateBackup() {
        if ( this.state.loadingRecipe ) {
            return;
        }

        if ( this.hasUnsavedInput() ) {
            this.backup.schedule( this.state.recipe );
        } else if ( this.state.recovery && ! this.state.backupStatus.status ) {
            // Undo before the scheduled write must not erase the earlier session's copy.
            this.backup.cancel();
        } else if ( this.backup.hasPending() || this.state.backupStatus.status ) {
            // A lookup can refresh the recipe during a read-only visit. Only
            // discard backups made in this session when undoing back to saved.
            this.backup.clear();
        }
    }

    componentWillUnmount() {
        document.removeEventListener( 'visibilitychange', this.onVisibilityChange );
        window.removeEventListener( 'pagehide', this.flushBackup );

        // Close and the queue's steps write or remove the backup before the editor goes (this.left).
        // Without them it crashed (the modal's error boundary took its place) or it was opened again
        // over itself: a write still waiting is written now, or the last two seconds of changes are
        // lost. The boundary reads what happened to them (takeUnmountBackup()).
        const owner = this.props.args;
        if ( this.left || this.state.loadingRecipe ) {
            noteUnmountBackup( null, false, owner );
        } else {
            const isNew = ! ( this.state.recipe && this.state.recipe.id );
            if ( this.backup.hasPending() ) {
                noteUnmountBackup( this.backup.flush(), isNew, owner );
            } else {
                noteUnmountBackup( this.hasUnsavedInput() ? 'saved' === ( this.state.backupStatus || {} ).status : null, isNew, owner );
            }
        }
        this.backup.cancel();

        this.closeHistoryDebounceWindow();

        if ( this.endExampleSession ) {
            this.endExampleSession();
            this.endExampleSession = null;
            this.endExampleGuard();
            this.endExampleGuard = null;
            // The example's preference changes are thrown away: read them again from the user's copy.
            forgetPreferences();
        }

        if ( this.historyLimitNoticeTimer ) {
            clearTimeout( this.historyLimitNoticeTimer );
            this.historyLimitNoticeTimer = null;
        }
    }

    onVisibilityChange() {
        if ( 'hidden' === document.visibilityState ) {
            this.flushBackup();
        }
    }

    /**
     * Write the backup now, including text still pending in a field.
     */
    flushBackup() {
        if ( this.state.loadingRecipe ) {
            return;
        }

        const recipe = this.getRecipeSnapshot();

        if ( this.hasUnsavedInput() ) {
            this.backup.flush( recipe );
        }
    }

    /**
     * Unsaved changes from earlier to offer when a recipe opens (plan 8.3). Never applied
     * automatically.
     *
     * @param {Object} recipe  Recipe as loaded.
     * @param {string} version Its version token.
     * @return {Object|null} { backup, others, changedSince } or null.
     */
    findRecovery( recipe, version ) {
        if ( recipe && recipe.id ) {
            const backup = readBackup( this.storage, getBackupName( recipe.id ) );

            const hasDrafts = backup && backup.drafts && 0 < Object.keys( backup.drafts ).length;
            if ( ! backup || ( this.isRecipeEqual( backup.recipe, recipe ) && ! hasDrafts ) ) {
                return null;
            }

            return {
                backup,
                others: [],
                changedSince: !! ( backup.version && version && backup.version !== version ),
            };
        }

        const backups = listNewRecipeBackups( this.storage, this.sessionId );

        return backups.length ? { backup: backups[ 0 ], others: backups.slice( 1 ), changedSince: false } : null;
    }

    /**
     * Put a backup's recipe in the editor, as one undoable change.
     */
    restoreBackup() {
        const recovery = this.state.recovery;

        if ( ! recovery ) {
            return;
        }

        const restored = { ...withAllCustomTimes( ensureRowUids( { ...recovery.backup.recipe } ) ) };
        if ( this.state.recipe.id ) {
            restored.id = this.state.recipe.id;
        } else {
            delete restored.id;
        }

        // Before the recipe: the sections remount and their inputs read the drafts.
        this.editSession.restoreDrafts( recovery.backup.drafts );

        this.onRecipeChange( restored, {
            forceRerender: true,
            historyMode: 'immediate',
            historyBoundary: true,
            historyKey: 'backup:restore',
        } );

        // A new recipe's backup from another session lives on under this session's name.
        if ( recovery.backup.name !== getBackupName( this.state.recipe.id, this.sessionId ) ) {
            this.storage.remove( recovery.backup.name );
        }

        const backupUnreadable = recovery.backup.unreadable && 'object' === typeof recovery.backup.unreadable
            ? JSON.parse( JSON.stringify( recovery.backup.unreadable ) )
            : {};

        this.setState( ( prevState ) => ( {
            recovery: null,
            ...( Object.keys( backupUnreadable ).length ? {
                unreadable: {
                    ...( prevState.unreadable || {} ),
                    ...backupUnreadable,
                },
            } : {} ),
        } ) );
    }

    /**
     * Remove the offered backup; show the next new-recipe backup, if any.
     */
    discardBackup() {
        const recovery = this.state.recovery;

        if ( ! recovery ) {
            return;
        }

        this.storage.remove( recovery.backup.name );

        this.setState( {
            recovery: recovery.others.length ? { backup: recovery.others[ 0 ], others: recovery.others.slice( 1 ), changedSince: false } : null,
        } );
    }

    /**
     * Open a backup of a recipe that changed since as a new recipe, so nothing is overwritten.
     */
    openBackupAsNewRecipe() {
        const recovery = this.state.recovery;

        if ( ! recovery ) {
            return;
        }

        const recipe = { ...recovery.backup.recipe };
        delete recipe.id;
        this.storage.remove( recovery.backup.name );

        window.WPRM_Modal.open( 'recipe', {
            recipe,
            restoreRevision: true,
            saveCallback: this.props.args.saveCallback,
        }, true );
    }

    /**
     * Before moving on without saving, for example to the next recipe in a queue: true when
     * there's nothing unsaved or the user chose to leave the changes, whose backup is removed.
     *
     * @return {Promise<boolean>}
     */
    confirmLeave() {
        if ( this.isWaiting() ) {
            return Promise.resolve( false );
        }

        return this.applyPendingEdits().then( () => {
            if ( this.isWaiting() ) {
                return false;
            }
            if ( ! this.hasUnsavedInput() ) {
                // A global link with its own Save, as when closing (allowCloseModal()).
                if ( this.editSession.hasSideDrafts() ) {
                    return confirmDialog( {
                        title: __wprm( 'Links not saved yet' ),
                        message: __wprm( 'You changed a global ingredient link without saving it. Global links have their own Save, in Ingredients > Links, as they change every recipe that uses the ingredient.' ),
                        confirmLabel: __wprm( 'Leave without saving the links' ),
                    } ).then( ( confirmed ) => {
                        if ( confirmed ) {
                            this.left = true;
                        }
                        return confirmed;
                    } );
                }

                this.left = true;
                return true;
            }

            this.backup.flush( this.state.recipe );

            return confirmDialog( {
                message: __wprm( 'Leave this recipe without saving your changes?' ),
                confirmLabel: __wprm( 'Leave without saving' ),
                destructive: true,
            } ).then( ( confirmed ) => {
                if ( confirmed ) {
                    this.backup.clear();
                    this.left = true;
                }
                return confirmed;
            } );
        } );
    }

    setNutritionBaseline( nutritionBaseline ) {
        this.setState( { nutritionBaseline } );
    }

    cloneRecipe(recipe) {
        return JSON.parse(JSON.stringify(recipe));
    }

    isRecipeEqual(a, b) {
        if ( a === b ) {
            return true;
        }

        // The ids of custom times exist in the editor only (time-text.js).
        a = withoutCustomTimeUids( a );
        b = withoutCustomTimeUids( b );

        if ( typeof window.lodash !== 'undefined' ) {
            return window.lodash.isEqual(a, b);
        }

        return JSON.stringify(a) === JSON.stringify(b);
    }

    /**
     * Whether a change leaves a field as it is. A list of custom times is compared without the
     * editor's ids, as isRecipeEqual() does for a whole recipe.
     *
     * @param {string} key Field.
     * @param {mixed}  a   Value before.
     * @param {mixed}  b   Value after.
     * @return {boolean}
     */
    isFieldEqual( key, a, b ) {
        return 'custom_times' === key ? this.isRecipeEqual( { custom_times: a }, { custom_times: b } ) : this.isRecipeEqual( a, b );
    }

    scheduleHistoryDebounceClose() {
        // Typing history windows are closed explicitly on blur/boundary.
    }

    closeHistoryDebounceWindow() {
        if ( this.historyDebounceTimer ) {
            clearTimeout(this.historyDebounceTimer);
            this.historyDebounceTimer = null;
        }

        this.historyDebounceOpen = false;
        this.historyDebounceKey = false;
        this.historyPendingSnapshot = false;
        this.historyPendingUnreadable = {};
        this.historyPendingKey = false;
    }

    resetHistory() {
        this.closeHistoryDebounceWindow();

        this.setState({
            historyPast: [],
            historyFuture: [],
            historyPastUnreadable: [],
            historyFutureUnreadable: [],
            historyTruncated: false,
            historySaves: [],
        });
    }

    normalizeOnRecipeChangeOptions(optionsOrForceRerender = false) {
        if ( 'boolean' === typeof optionsOrForceRerender ) {
            return {
                forceRerender: optionsOrForceRerender,
                historyMode: 'immediate',
                historyBoundary: false,
                historyKey: false,
                resetHistory: false,
            };
        }

        if ( ! optionsOrForceRerender || 'object' !== typeof optionsOrForceRerender ) {
            return {
                forceRerender: false,
                historyMode: 'immediate',
                historyBoundary: false,
                historyKey: false,
                resetHistory: false,
            };
        }

        return {
            forceRerender: !! optionsOrForceRerender.forceRerender,
            // 'none' completes an earlier change without a history step of its own, like a
            // parse result filling in the row the user just added.
            historyMode: [ 'debounced', 'none' ].includes( optionsOrForceRerender.historyMode ) ? optionsOrForceRerender.historyMode : 'immediate',
            historyBoundary: !! optionsOrForceRerender.historyBoundary,
            historyKey: optionsOrForceRerender.historyKey || false,
            resetHistory: !! optionsOrForceRerender.resetHistory,
            // With a function as the change: also apply it to the recipe as it was opened,
            // for what the site would have given with it: products looked up for rows
            // (editing/row-lookups.js) and calculated nutrients (edit/RecipeNutrition.js).
            asOpened: !! optionsOrForceRerender.asOpened,
            // { field, rows }: products the Product window saved to the terms of these rows.
            termProducts: optionsOrForceRerender.termProducts && 'object' === typeof optionsOrForceRerender.termProducts ? optionsOrForceRerender.termProducts : false,
            // { field, cache, termId, names, values, at, seen }: fields saved to (or seen of) the
            // term of rows, like Premium's equipment affiliate fields (editing/term-fields.js).
            termFields: optionsOrForceRerender.termFields && 'object' === typeof optionsOrForceRerender.termFields ? optionsOrForceRerender.termFields : false,
        };
    }

    /**
     * Note fields saved to the term of rows in this editor, or seen of it (editing/term-fields.js).
     * Like products, they are no change to the recipe, so recipe history doesn't hold them; they
     * are kept for as long as this editor is open.
     *
     * @param {Object} note { field, cache, termId, names, values, at, seen }.
     * @return {Array} The fields of the note that are the newest this editor knows of the term:
     *                 the only ones its change gives the rows (also a change it asked before).
     */
    rememberTermFields( note ) {
        if ( 'equipment' !== note.field || 'affiliate' !== note.cache || ! note.values || 'object' !== typeof note.values ) {
            return [];
        }

        if ( ! this.termFields ) {
            this.termFields = {};
        }
        if ( ! this.termFields[ note.field ] ) {
            this.termFields[ note.field ] = new Map();
        }

        return noteTermFields( this.termFields[ note.field ], note );
    }

    /**
     * Note the products saved to ingredient or equipment terms in this editor (Premium's
     * Products view). They are no change to the recipe, so recipe history doesn't hold them.
     *
     * @param {Object} termProducts { field, rows }, rows with a name and their product.
     */
    rememberTermProducts( termProducts ) {
        const { field, rows } = termProducts;

        if ( ! [ 'ingredients_flat', 'equipment' ].includes( field ) || ! Array.isArray( rows ) ) {
            return;
        }

        if ( ! this.termProducts ) {
            this.termProducts = {};
        }
        if ( ! this.termProducts[ field ] ) {
            this.termProducts[ field ] = new Map();
        }

        rows.forEach( ( row ) => rememberTermProduct( this.termProducts[ field ], row ) );
    }

    /**
     * The rows with the product their term has now, as far as this editor saved it: rows
     * restored by Undo or Redo, or sent back by a save that started before, show the product
     * the term had then (editing/product-rows.js).
     *
     * @param {Object} recipe A recipe or some of its fields.
     * @return {Object} The same object when no row changes.
     */
    withTermProducts( recipe ) {
        if ( ! recipe || 'object' !== typeof recipe ) {
            return recipe;
        }

        // And the fields saved to terms the same way (editing/term-fields.js).
        if ( this.termFields && this.termFields.equipment && Array.isArray( recipe.equipment ) ) {
            const rows = applyTermFields( recipe.equipment, this.termFields.equipment, 'affiliate' );

            if ( rows !== recipe.equipment ) {
                recipe = { ...recipe, equipment: rows };
            }
        }

        if ( ! this.termProducts ) {
            return recipe;
        }

        const settings = 'undefined' !== typeof wprm_admin_modal && wprm_admin_modal && wprm_admin_modal.settings ? wprm_admin_modal.settings : {};
        const byDefault = {
            ingredients_flat: !! settings.products_default_linked_ingredient_amount,
            equipment: !! settings.products_default_linked_equipment_amount,
        };

        let result = recipe;
        [ 'ingredients_flat', 'equipment' ].forEach( ( field ) => {
            if ( Array.isArray( result[ field ] ) ) {
                const rows = applyTermProducts( field, result[ field ], this.termProducts[ field ], byDefault[ field ] );

                if ( rows !== result[ field ] ) {
                    result = { ...result, [ field ]: rows };
                }
            }
        } );

        return result;
    }

    trimHistoryPast(historyPast) {
        if ( historyPast.length > this.historyMaxSteps ) {
            this.historyLimitReachedInUpdate = true;
            return historyPast.slice( historyPast.length - this.historyMaxSteps );
        }

        return historyPast;
    }

    trimHistoryUnreadable(historyUnreadable) {
        if ( historyUnreadable.length > this.historyMaxSteps ) {
            return historyUnreadable.slice( historyUnreadable.length - this.historyMaxSteps );
        }

        return historyUnreadable;
    }

    showHistoryLimitNotice() {
        if ( this.historyLimitNoticeTimer ) {
            clearTimeout( this.historyLimitNoticeTimer );
            this.historyLimitNoticeTimer = null;
        }

        this.setState({
            historyLimitNotice: `${ __wprm( 'Undo history limit reached' ) } (${ this.historyMaxSteps }). ${ __wprm( 'Oldest step removed.' ) }`,
            historyTruncated: true,
        });

        this.historyLimitNoticeTimer = setTimeout(() => {
            this.setState({
                historyLimitNotice: false,
            });
            this.historyLimitNoticeTimer = null;
        }, 4000 );
    }

    pushHistorySnapshot(historyPast, historyPastUnreadable, snapshot, unreadable = {}) {
        if ( ! snapshot ) {
            return { historyPast, historyPastUnreadable };
        }

        const cloned = this.cloneRecipe( snapshot );
        const clonedUnreadable = JSON.parse( JSON.stringify( unreadable || {} ) );
        const lastHistoryRecipe = historyPast.length ? historyPast[ historyPast.length - 1 ] : false;
        if ( ! lastHistoryRecipe || ! this.isRecipeEqual( lastHistoryRecipe, cloned ) ) {
            historyPast = historyPast.concat( [ cloned ] );
            historyPastUnreadable = historyPastUnreadable.concat( [ clonedUnreadable ] );
        }

        return {
            historyPast: this.trimHistoryPast( historyPast ),
            historyPastUnreadable: this.trimHistoryUnreadable( historyPastUnreadable ),
        };
    }

    commitPendingSnapshot(historyPast, historyPastUnreadable) {
        if ( this.historyPendingSnapshot ) {
            ( { historyPast, historyPastUnreadable } = this.pushHistorySnapshot(
                historyPast,
                historyPastUnreadable,
                this.historyPendingSnapshot,
                this.historyPendingUnreadable
            ) );
        }

        this.historyPendingSnapshot = false;
        this.historyPendingUnreadable = {};
        this.historyPendingKey = false;
        this.historyDebounceOpen = false;
        this.historyDebounceKey = false;

        return { historyPast, historyPastUnreadable };
    }

    recordHistoryBeforeChange(prevState, { mode = 'immediate', historyKey = false, historyBoundary = false, recipeChanged = false } = {}) {
        const prevPastUnreadable = prevState.historyPastUnreadable || [];
        const prevFutureUnreadable = prevState.historyFutureUnreadable || [];

        if ( ! prevState.recipe ) {
            return {
                historyPast: prevState.historyPast,
                historyFuture: prevState.historyFuture,
                historyPastUnreadable: prevPastUnreadable,
                historyFutureUnreadable: prevFutureUnreadable,
            };
        }

        let historyPast = prevState.historyPast;
        let historyPastUnreadable = prevPastUnreadable;

        // Leaving an unchanged text input closes no edit. In particular, focusing a
        // field after Undo and then clicking Redo must not discard the redo stack.
        if ( 'debounced' === mode && historyBoundary && ! recipeChanged && ! this.historyPendingSnapshot ) {
            return {
                historyPast,
                historyFuture: prevState.historyFuture,
                historyPastUnreadable,
                historyFutureUnreadable: prevFutureUnreadable,
            };
        }

        if ( 'debounced' === mode ) {
            const pendingKey = historyKey || '__default__';

            if ( historyBoundary ) {
                if ( this.historyPendingSnapshot ) {
                    ( { historyPast, historyPastUnreadable } = this.commitPendingSnapshot( historyPast, historyPastUnreadable ) );
                } else if ( recipeChanged ) {
                    ( { historyPast, historyPastUnreadable } = this.pushHistorySnapshot( historyPast, historyPastUnreadable, prevState.recipe, prevState.unreadable ) );
                }
            } else {
                const hasPendingSnapshot = !! this.historyPendingSnapshot;
                const samePendingKey = pendingKey === this.historyPendingKey;

                if ( hasPendingSnapshot && ! samePendingKey ) {
                    ( { historyPast, historyPastUnreadable } = this.commitPendingSnapshot( historyPast, historyPastUnreadable ) );
                }

                if ( ! this.historyPendingSnapshot ) {
                    this.historyPendingSnapshot = this.cloneRecipe(prevState.recipe);
                    this.historyPendingUnreadable = JSON.parse( JSON.stringify( prevState.unreadable || {} ) );
                    this.historyPendingKey = pendingKey;
                    this.historyDebounceOpen = true;
                    this.historyDebounceKey = pendingKey;
                }
            }
        } else {
            ( { historyPast, historyPastUnreadable } = this.commitPendingSnapshot( historyPast, historyPastUnreadable ) );
            ( { historyPast, historyPastUnreadable } = this.pushHistorySnapshot( historyPast, historyPastUnreadable, prevState.recipe, prevState.unreadable ) );
        }

        return {
            historyPast: this.trimHistoryPast( historyPast ),
            historyFuture: [],
            historyPastUnreadable: this.trimHistoryUnreadable( historyPastUnreadable ),
            historyFutureUnreadable: [],
        };
    }

    /**
     * A history snapshot with the current recipe id. A snapshot from before the first save
     * has none, and saving it again would create a second recipe.
     *
     * @param {Object} snapshot Recipe from history.
     * @param {Object} current  Current recipe.
     * @return {Object} Snapshot to restore.
     */
    keepRecipeId( snapshot, current ) {
        if ( current && current.id && snapshot.id !== current.id ) {
            return { ...snapshot, id: current.id };
        }

        return snapshot;
    }

    blurActiveElement() {
        if ( document && document.activeElement && 'function' === typeof document.activeElement.blur ) {
            document.activeElement.blur();
        }
    }

    /**
     * Go back or forward in the history.
     *
     * @param {Function} getSteps Gets the previous state and returns how many steps to take:
     *                            negative to undo, positive to redo.
     */
    moveInHistory( getSteps ) {
        if ( ! this.historyEnabled || this.isWaiting() ) {
            return;
        }

        // Typing that hasn't been published yet is the most recent change, and so is an open
        // Notes block source with changes: Undo takes that back, so Redo can bring it back.
        this.editSession.flush( { commitDrafts: true } );
        this.blurActiveElement();
        this.closeHistoryDebounceWindow();
        this.historyLimitReachedInUpdate = false;

        this.setState((prevState) => {
            const steps = prevState.recipe ? getSteps( prevState ) : 0;
            const undo = 0 > steps;
            // What is passed on the way, the nearest state last, and where it goes to.
            const from = undo ? prevState.historyPast : prevState.historyFuture;
            const to = undo ? prevState.historyFuture : prevState.historyPast;
            const fromUnreadable = undo ? ( prevState.historyPastUnreadable || [] ) : ( prevState.historyFutureUnreadable || [] );
            const toUnreadable = undo ? ( prevState.historyFutureUnreadable || [] ) : ( prevState.historyPastUnreadable || [] );
            const count = Math.min( Math.abs( steps ), from.length );

            if ( ! count ) {
                return null;
            }

            const index = from.length - count;
            const restoredRecipe = this.keepRecipeId( from[ index ], prevState.recipe );
            const restoredUnreadable = JSON.parse( JSON.stringify( fromUnreadable[ index ] || {} ) );
            const passed = this.trimHistoryPast( to.concat( [ this.cloneRecipe(prevState.recipe) ], from.slice( index + 1 ).reverse() ) );
            const passedUnreadable = this.trimHistoryUnreadable(
                toUnreadable.concat(
                    [ JSON.parse( JSON.stringify( prevState.unreadable || {} ) ) ],
                    fromUnreadable.slice( index + 1 ).reverse()
                )
            );

            return {
                // The products of terms aren't recipe history: rows keep the one saved last.
                recipe: this.withTermProducts( this.cloneRecipe(restoredRecipe) ),
                unreadable: restoredUnreadable,
                historyPast: undo ? from.slice( 0, index ) : passed,
                historyFuture: undo ? passed : from.slice( 0, index ),
                historyPastUnreadable: undo ? fromUnreadable.slice( 0, index ) : passedUnreadable,
                historyFutureUnreadable: undo ? passedUnreadable : fromUnreadable.slice( 0, index ),
                forceRerender: prevState.forceRerender + 1,
            };
        }, () => {
            if ( this.historyLimitReachedInUpdate ) {
                this.showHistoryLimitNotice();
            }
        });
    }

    onUndo() {
        this.moveInHistory( () => -1 );
    }

    onRedo() {
        this.moveInHistory( () => 1 );
    }

    /**
     * Go to a state picked in the History list, undoing or redoing every step up to it.
     *
     * @param {Object} snapshot The recipe to go to, as it is in the history. Looked up when
     *                          the history is read, so a list that is out of date does nothing.
     */
    onHistoryJump( snapshot ) {
        this.moveInHistory( ( prevState ) => {
            const past = prevState.historyPast.indexOf( snapshot );
            const future = prevState.historyFuture.indexOf( snapshot );

            if ( -1 < past ) {
                return past - prevState.historyPast.length;
            }

            return -1 < future ? prevState.historyFuture.length - future : 0;
        } );
    }


    /**
     * Scroll to a section or field and focus it.
     *
     * @param {string|Object} target Group id from before 20.0.0 (like 'media' or 'nutrition'),
     *                               a section id, or { section, field }. A new recipe without
     *                               a target starts on its name, with the ways to start
     *                               above it in view.
     */
    scrollToGroup( target ) {
        if ( ! target ) {
            if ( this.state.recipe && this.state.recipe.id ) {
                return;
            }
            target = { section: 'general', field: 'name', sectionTop: true };
        }

        if ( this.shell && ! this.state.loadingRecipe ) {
            this.shell.scrollToTarget( target );
        } else {
            this.pendingScrollTarget = target;
        }
    }

    onRecipeChange(fields, optionsOrForceRerender = false) {
        const options = this.normalizeOnRecipeChangeOptions(optionsOrForceRerender);

        // While "Update the facts" writes, the recipe waits for it: no edit, import or restore, and text
        // still in a field stays there. What the editor looks up by itself (display caches, parsed rows:
        // no history step) still arrives; the update only writes the nutrition and its calculation.
        if ( this.nutritionWriting && 'none' !== options.historyMode ) {
            return;
        }

        // Text typed in other fields before this change is older: record it first. A field
        // unregisters before publishing, so its own pending edit isn't collected twice.
        this.editSession.flush();

        this.historyLimitReachedInUpdate = false;

        if ( options.resetHistory ) {
            this.closeHistoryDebounceWindow();
        }

        if ( options.termProducts ) {
            this.rememberTermProducts( options.termProducts );
        }
        // A change function also gets what this change is for: the fields of a term note that are
        // newer than what the editor knew (an answer asked before another one arrives later).
        const changeContext = {};
        if ( options.termFields ) {
            changeContext.termFields = this.rememberTermFields( options.termFields );
        }

        this.setState((prevState) => {
            // Rows always have ids of their own, also when a change brings rows without (row-uids.js).
            // The custom times and the single custom time fields that imports set stay in step,
            // and every custom time has an id in the editor (time-text.js).
            // Rows that come in show the product saved to their term last, also an answer that
            // was asked for before it was saved and rows with the same name.
            const resolvedFields = this.withTermProducts( withNewCustomTimeUids( withCustomTimes( prevState.recipe, ensureRowUids( 'function' === typeof fields ? fields( prevState.recipe, changeContext ) : fields ) ) ) );

            if ( ! resolvedFields || 'object' !== typeof resolvedFields ) {
                if ( this.historyEnabled && options.historyBoundary && 'debounced' === options.historyMode ) {
                    return {
                        ...this.recordHistoryBeforeChange(prevState, {
                            mode: options.historyMode,
                            historyKey: options.historyKey,
                            historyBoundary: true,
                            recipeChanged: false,
                        }),
                    };
                }

                if ( options.forceRerender ) {
                    return {
                        forceRerender: prevState.forceRerender + 1,
                    };
                }

                return null;
            }

            const changedKeys = Object.keys( resolvedFields );
            const recipeChanged = changedKeys.some( ( key ) => (
                ! prevState.recipe
                || ! Object.prototype.hasOwnProperty.call( prevState.recipe, key )
                || ! this.isFieldEqual( key, prevState.recipe[ key ], resolvedFields[ key ] )
            ) );
            const nextRecipe = recipeChanged ? {
                ...prevState.recipe,
                ...resolvedFields,
            } : prevState.recipe;
            const shouldCommitDebouncedBoundary = this.historyEnabled
                && ! recipeChanged
                && options.historyBoundary
                && 'debounced' === options.historyMode;

            if ( ! recipeChanged && ! options.forceRerender && ! options.resetHistory && ! shouldCommitDebouncedBoundary ) {
                return null;
            }

            const historyState = ! this.historyEnabled
                ? {
                    historyPast: [],
                    historyFuture: [],
                    historyPastUnreadable: [],
                    historyFutureUnreadable: [],
                    historyLimitNotice: false,
                }
                : 'none' === options.historyMode && ! options.resetHistory
                ? {
                    historyPast: prevState.historyPast,
                    historyFuture: prevState.historyFuture,
                    historyPastUnreadable: prevState.historyPastUnreadable || [],
                    historyFutureUnreadable: prevState.historyFutureUnreadable || [],
                }
                : options.resetHistory
                ? {
                    historyPast: [],
                    historyFuture: [],
                    historyPastUnreadable: [],
                    historyFutureUnreadable: [],
                    historyTruncated: false,
                    historySaves: [],
                }
                : recipeChanged || shouldCommitDebouncedBoundary
                    ? this.recordHistoryBeforeChange(prevState, {
                        mode: options.historyMode,
                        historyKey: options.historyKey,
                        historyBoundary: options.historyBoundary,
                        recipeChanged,
                    })
                    : {
                        historyPast: prevState.historyPast,
                        historyFuture: prevState.historyFuture,
                        historyPastUnreadable: prevState.historyPastUnreadable || [],
                        historyFutureUnreadable: prevState.historyFutureUnreadable || [],
                    };

            // The same change to the recipe as it was opened. The change itself decides which
            // rows it applies to there, like only those that still have the name that was asked.
            let originalRecipe = prevState.originalRecipe;
            if ( options.asOpened && recipeChanged && 'function' === typeof fields && originalRecipe && 'object' === typeof originalRecipe ) {
                const openedFields = fields( originalRecipe, changeContext );

                if ( openedFields && 'object' === typeof openedFields ) {
                    originalRecipe = withoutDisplayCaches( { ...originalRecipe, ...openedFields } );
                }
            }

            return {
                recipe: nextRecipe,
                ...historyState,
                ...(options.forceRerender && { forceRerender: prevState.forceRerender + 1 }),
                ...( originalRecipe !== prevState.originalRecipe && { originalRecipe } ),
            };
        }, () => {
            if ( options.historyBoundary ) {
                this.closeHistoryDebounceWindow();
            }

            if ( this.historyLimitReachedInUpdate ) {
                this.showHistoryLimitNotice();
            }
        });
    }

    // Only the explicit Load action changes the recipe. A pending quick-entry line or
    // side editor is not part of an Undo snapshot and must survive a section remount.
    revisionBlocker = () => {
        if ( this.isWaiting() ) {
            return __wprm( 'Wait for saving to finish before loading a revision.' );
        }
        if ( this.state.recovery ) {
            return __wprm( 'Restore or discard the backup offered in the editor before loading a revision.' );
        }
        const session = this.editSession;
        if ( session.isComposing() || session.hasOpenEdits() || session.hasSideDrafts() || session.isSettling() || Object.keys( session.getDrafts() ).length ) {
            return __wprm( 'Finish your pending edits in the recipe before loading a revision.' );
        }
        return '';
    };

    loadRevision = ( fields ) => {
        const problem = this.revisionBlocker();
        if ( problem ) { return problem; }
        this.onRecipeChange( fields, {
            forceRerender: true,
            historyMode: 'immediate',
            historyBoundary: true,
            historyKey: 'revision',
        } );
    };

    onImportJSON(fields) {
        // If fields is an array, use the the first object.
        if ( Array.isArray( fields ) ) {
            fields = fields[0];
        }

        // Check if we now have a single recipe object.
        if ( typeof fields !== 'object' || fields === null || Array.isArray( fields ) ) {
            // Throw error if not an object.
            throw new Error('Invalid recipe object');
        }

        // Custom time fields without a list, like those of a backup from before 20.0.0, are all of
        // its custom times (time-text.js).
        fields = ensureRowUids( withImportedCustomTimes( normalizeImportedServings( fields ) ) );

        // Ignore ID and fields that might be coming from the JSON export feature.
        delete fields.id;
        delete fields.version;
        delete fields.parent;
        delete fields.user_ratings;
        // The nutrition calculation stays the recipe's own: imported values that differ from it count as typed in.
        delete fields.nutrition_calculation;

        this.onRecipeChange(fields, {
            forceRerender: true,
            historyMode: 'immediate',
            historyBoundary: true,
            historyKey: 'import:json',
        });
    }

    /**
     * The recipe was put in a post from "Where does this recipe go?": that changed it on the
     * site, so the editor takes the new version and parent post (WPRM_Api_Onboarding::place()).
     *
     * @param {Object} result { version, parentPost }.
     */
    onPlaced = ( result ) => {
        if ( ! result ) {
            return;
        }
        this.setState( ( state ) => ( {
            loadedVersion: result.version || state.loadedVersion,
            parentPost: result.parentPost || state.parentPost,
        } ) );
    };

    /**
     * "Save" of the onboarding's example recipe: it goes to the example post on the page
     * (args.example.onSave) and never to the site. Nothing is sent.
     *
     * @param {boolean} closeAfter Close the editor afterwards.
     * @return {Promise} Resolves to { saved, savedCurrent } like saveRecipe().
     */
    saveExample( closeAfter ) {
        this.blurActiveElement();

        return new Promise( ( resolve ) => {
            setTimeout( () => {
                this.editSession.flush();
                const recipe = this.state.recipe;
                this.props.args.example.onSave( outgoingRecipe( recipe ) );

                this.setState( {
                    originalRecipe: JSON.parse( JSON.stringify( withoutDisplayCaches( recipe ) ) ),
                    saveResult: 'ok',
                }, () => {
                    this.backup.clear( [ getBackupName( recipe.id, this.sessionId ) ] );
                    if ( closeAfter ) {
                        this.props.maybeCloseModal();
                    }
                    resolve( { saved: true, savedCurrent: true } );
                } );
            } );
        } );
    }

    /**
     * Save the recipe.
     *
     * @param {boolean} closeAfter    Close the modal when the save covers everything typed.
     * @param {Object}  options
     * @param {boolean} options.force Save without the version precondition ("Save anyway").
     * @return {Promise} Resolves to { saved, savedCurrent, conflict }: whether the site has the
     *                   recipe now and whether that includes every edit made while saving.
     */
    saveRecipe( closeAfter = false, { force = false } = {} ) {
        if ( this.isWaiting() ) {
            return Promise.resolve( { saved: false, savedCurrent: false } );
        }

        if ( this.props.args.example ) {
            return this.saveExample( closeAfter );
        }

        this.blurActiveElement();

        return new Promise( ( resolve ) => {
            setTimeout(() => {
                // Save what was typed last, also when blurring didn't publish it, and a Notes
                // block source still open with changes. The state callback below runs after the
                // published changes are applied.
                this.editSession.flush( { commitDrafts: true } );

                // Rows from quick entry fill in when the parser answers. Wait for that, three
                // seconds at most, so they are saved with their fields.
                if ( this.editSession.isSettling() ) {
                    this.setState( { savingChanges: true } );
                }

                this.editSession.settle().then( () => {
                    // Text typed while waiting is newer still.
                    this.editSession.flush( { commitDrafts: true } );

                    const savingTimeout = setTimeout(() => {
                        this.setState({
                            saveResult: 'waiting',
                        });
                    }, 5000 );

                    this.setState({
                        savingChanges: true,
                        saveResult: false,
                        saveErrorMessage: false,
                        saveFailure: false,
                        saveWarnings: [],
                    }, () => {
                        // The recipe as sent. Edits made while the request runs are newer than
                        // the response and must not be replaced by it.
                        const sentRecipe = this.state.recipe;
                        const sentBackupName = getBackupName( sentRecipe.id, this.sessionId );

                        // A saved recipe is only replaced if nobody changed it since it was loaded
                        // (plan 8.4), unless the user chose to save anyway.
                        // A failed save is shown in the save status, with Try again and Details,
                        // instead of the shared notice opening over the editor.
                        let saveFailure = false;
                        const saveOptions = {
                            onFailure: ( failure ) => {
                                saveFailure = failure;
                            },
                        };
                        if ( ! force && sentRecipe.id && this.state.loadedVersion ) {
                            saveOptions.expectedVersion = this.state.loadedVersion;
                            saveOptions.suppressErrorCodes = [ 'wprm_recipe_conflict' ];
                        }

                        // Nutrition facts and a stored calculation that an earlier save wrote and an
                        // undo took back are removed on the site too. Recipes loaded from the site and
                        // new ones have the calculation's field, empty without one
                        // (WPRMP_Nutrition_Calculation), so an undo goes back to that empty value.
                        const original = this.state.originalRecipe;
                        // Fields the site couldn't read and the editor didn't change stay as the site has them,
                        // and what exists in the editor only stays in the editor (editing/outgoing.js).
                        const sentData = outgoingRecipe( withoutUntouchedUnreadable( withUndoneValues( sentRecipe, original, this.written ), this.state.unreadable ) );
                        noteWritten( this.written, sentData, original );

                        Api.recipe.save( sentData, saveOptions ).then((data) => {
                            clearTimeout( savingTimeout );

                            // Text typed while the request ran, and still pending in a field, is
                            // an edit too: publish it before comparing with what was sent.
                            this.editSession.flush();
                            let savedCurrentRecipe = false;

                            if ( data && 'wprm_recipe_conflict' === data.suppressedErrorCode ) {
                                this.setState( {
                                    savingChanges: false,
                                    saveResult: 'conflict',
                                }, () => {
                                    confirmDialog( {
                                        title: __wprm( 'This recipe was changed somewhere else' ),
                                        message: __wprm( 'Someone or something changed this recipe after you opened it. Saving anyway replaces those changes with yours.' ),
                                        confirmLabel: __wprm( 'Save anyway' ),
                                    } ).then( ( confirmed ) => {
                                        if ( confirmed ) {
                                            this.saveRecipe( closeAfter, { force: true } ).then( resolve );
                                        } else {
                                            resolve( { saved: false, savedCurrent: false, conflict: true } );
                                        }
                                    } );
                                } );
                            } else if ( data && data.recipe && data.recipe_save_errors ) {
                                // Some fields could not be stored. Keep what was typed so it isn't lost, but use the
                                // saved recipe ID, so saving again updates the recipe instead of creating another one.
                                const { recipe: savedRecipe, version, parentPost } = splitVersion( data.recipe );
                                const savedUnreadable = snapshotUnreadable( savedRecipe, getUnreadableFields( savedRecipe ) );
                                this.setState((prevState) => ({
                                    recipe: {
                                        ...prevState.recipe,
                                        id: savedRecipe.id,
                                    },
                                    unreadable: {
                                        ...( prevState.unreadable || {} ),
                                        ...savedUnreadable,
                                    },
                                    loadedVersion: version,
                                    parentPost,
                                    originalRecipe: withoutDisplayCaches( savedRecipe ),
                                    savingChanges: false,
                                    saveResult: 'not_saved',
                                    saveErrorMessage: data.recipe_save_errors.message,
                                    saveWarnings: Array.isArray( data.wprm_save_warnings ) ? data.wprm_save_warnings : [],
                                }), () => {
                                    if ( 'function' === typeof this.props.args.saveCallback ) {
                                        this.props.args.saveCallback( savedRecipe );
                                    }
                                    // The backup stays: not everything reached the site.
                                    this.moveBackupToSavedId( sentBackupName );
                                    resolve( { saved: false, savedCurrent: false } );
                                });
                            } else if ( data && data.recipe ) {
                                const saved = splitVersion( data.recipe );
                                const { version, parentPost } = saved;
                                const savedUnreadable = snapshotUnreadable( saved.recipe, getUnreadableFields( saved.recipe ) );

                                // Terms that could not be saved, for example because of the database character set.
                                const saveWarnings = Array.isArray( data.wprm_save_warnings ) ? data.wprm_save_warnings : [];

                                this.setState((prevState) => {
                                    // A lookup can refresh a row's display cache during the save.
                                    // Only changes to the recipe itself need another save.
                                    const editedWhileSaving = prevState.recipe !== sentRecipe
                                        && ! this.isRecipeEqual( withoutDisplayCaches( prevState.recipe ), withoutDisplayCaches( sentRecipe ) );
                                    // The response may come from before a product was saved to a term.
                                    const recipe = this.withTermProducts( retainDisplayCaches( saved.recipe, prevState.recipe ) );
                                    savedCurrentRecipe = ! editedWhileSaving;

                                    // Keep edits made during the request, and with warnings what the
                                    // site didn't take: both still count as unsaved and stay backed up.
                                    const keepInput = editedWhileSaving || 0 < saveWarnings.length;

                                    return {
                                        recipe: keepInput ? { ...prevState.recipe, id: recipe.id } : recipe,
                                        unreadable: keepInput
                                            ? { ...( prevState.unreadable || {} ), ...savedUnreadable }
                                            : savedUnreadable,
                                        historySaves: keepInput || ! this.historyEnabled || this.isRecipeEqual( sentRecipe, recipe )
                                            ? prevState.historySaves
                                            : prevState.historySaves.concat( [ { sent: sentRecipe, saved: recipe } ] ).slice( -1 - this.historyMaxSteps ),
                                        loadedVersion: version,
                                        parentPost,
                                        originalRecipe: JSON.parse( JSON.stringify( withoutDisplayCaches( recipe ) ) ),
                                        nutritionBaseline: keepInput ? prevState.nutritionBaseline : getNutritionBaseline( recipe ),
                                        savingChanges: false,
                                        saveResult: saveWarnings.length ? 'warning' : 'ok',
                                        saveWarnings,
                                        forceRerender: keepInput ? prevState.forceRerender : prevState.forceRerender + 1,
                                    };
                                }, () => {
                                    if ( savedCurrentRecipe && ! saveWarnings.length ) {
                                        // The site has everything this backup held.
                                        this.backup.clear( [ sentBackupName, getBackupName( saved.recipe.id, this.sessionId ) ] );
                                    } else {
                                        this.moveBackupToSavedId( sentBackupName );
                                    }

                                    const complete = () => {
                                        if ( 'function' === typeof this.props.args.saveCallback ) {
                                            this.props.args.saveCallback( saved.recipe );
                                        }
                                        if ( closeAfter && savedCurrentRecipe && ! saveWarnings.length ) {
                                            this.props.maybeCloseModal();
                                        }
                                        resolve( { saved: true, savedCurrent: savedCurrentRecipe && ! saveWarnings.length } );
                                    };
                                    const setup = wprm_admin_modal.youtube_setup;
                                    if ( ! this.props.args.example && setup && setup.prompt && savedCurrentRecipe && ! saveWarnings.length && hasYouTube( saved.recipe ) ) {
                                        this.openYouTube( complete );
                                    } else {
                                        complete();
                                    }
                                });
                            } else {
                                this.setState({
                                    savingChanges: false,
                                    saveResult: data && 'wprm_recipe_locked' === data.suppressedErrorCode ? 'locked' : 'failed',
                                    saveFailure,
                                }, () => {
                                    // A failed request (also offline) resolves to false: keep what was typed on this device.
                                    if ( this.changesMade() ) {
                                        this.backup.flush( this.state.recipe );
                                    }
                                    resolve( { saved: false, savedCurrent: false } );
                                } );
                            }
                        }).catch( () => {
                            // The request didn't reach the site, like when offline: nothing was
                            // saved, and Save and closing must work again.
                            clearTimeout( savingTimeout );
                            this.editSession.flush();
                            this.setState( {
                                savingChanges: false,
                                saveResult: 'failed',
                            }, () => {
                                if ( this.changesMade() ) {
                                    this.backup.flush( this.state.recipe );
                                }
                                resolve( { saved: false, savedCurrent: false } );
                            } );
                        });
                    });
                } );
            }, 0);
        } );
    }

    /**
     * A new recipe that got its id keeps its unsaved changes backed up under the id: later
     * writes and clears use that name, so the backup of the new session must not stay behind.
     *
     * @param {string} previousName Backup name when the save was sent.
     */
    moveBackupToSavedId( previousName ) {
        if ( previousName === getBackupName( this.state.recipe.id, this.sessionId ) ) {
            return;
        }

        if ( ! this.hasUnsavedInput() || this.backup.flush( this.state.recipe ) ) {
            this.storage.remove( previousName );
        }
    }

    setUids( currentValues, valuesToAdd ) {
        // Give unique safe integer UIDs.
        const used = new Set();
        let maxSafeUid = -1;

        ( Array.isArray( currentValues ) ? currentValues : [] ).forEach( ( field ) => {
            if ( ! field || undefined === field.uid || null === field.uid || '' === field.uid ) {
                return;
            }
            const key = String( field.uid );
            used.add( key );
            if ( /^\d+$/.test( key ) ) {
                const parsed = Number( key );
                if ( Number.isSafeInteger( parsed ) && parsed < Number.MAX_SAFE_INTEGER && parsed > maxSafeUid ) {
                    maxSafeUid = parsed;
                }
            }
        } );

        let candidate = maxSafeUid + 1;
        let valuesWithUid = [];
        for ( let valueToAdd of valuesToAdd ) {
            while ( used.has( String( candidate ) ) ) {
                candidate = candidate < Number.MAX_SAFE_INTEGER ? candidate + 1 : 0;
            }
            valueToAdd.uid = candidate;
            used.add( String( candidate ) );
            candidate = candidate < Number.MAX_SAFE_INTEGER ? candidate + 1 : 0;
            valuesWithUid.push( valueToAdd );
        }

        return valuesWithUid;
    }

    /**
     * "Update the facts" in Checks starts or stops writing.
     *
     * @param {boolean} writing Whether it writes.
     */
    setNutritionWriting( writing ) {
        this.nutritionWriting = !! writing;
        this.setState( { nutritionWriting: !! writing } );
    }

    /**
     * Whether the editor waits for something it can't give up halfway: a save, or "Update the facts" in
     * Checks while it writes. Nothing saves, closes, leaves, undoes or redoes meanwhile, and while the facts
     * are written no change is taken either (onRecipeChange()).
     *
     * @return {boolean}
     */
    isWaiting() {
        return this.state.savingChanges || this.nutritionWriting;
    }

    /**
     * Whether leaving the page now would lose anything, for the browser's "Leave site?"
     * question (App.js): unsaved input, including text a field hasn't published yet, or a
     * save that's still running.
     *
     * @return {bool}
     */
    hasUnsavedChanges() {
        if ( this.isWaiting() || this.editSession.isComposing() ) {
            return true;
        }

        if ( this.state.loadingRecipe ) {
            return false;
        }

        // The page can't wait for the fields' publish delay. A Notes block source still open
        // with changes isn't in the recipe until it's committed, and leaving would lose it.
        this.getRecipeSnapshot();
        if ( this.editSession.hasOpenEdits() ) {
            return true;
        }

        return this.hasUnsavedInput() || this.editSession.hasSideDrafts();
    }

    allowCloseModal() {
        // Compare with what was typed last, not with what the fields published so far.
        return this.applyPendingEdits().then( () => {
            if ( this.isWaiting() ) {
                return false;
            }

            if ( ! this.hasUnsavedInput() ) {
                // Saved apart from the recipe, with its own Save: the recipe's Save didn't
                // cover it, so say what would be lost.
                if ( this.editSession.hasSideDrafts() ) {
                    return confirmDialog( {
                        title: __wprm( 'Links not saved yet' ),
                        message: __wprm( 'You changed a global ingredient link without saving it. Global links have their own Save, in Ingredients > Links, as they change every recipe that uses the ingredient.' ),
                        confirmLabel: __wprm( 'Close without saving the links' ),
                    } );
                }

                return true;
            }

            // Keep the backup up to date while the user decides.
            this.backup.flush( this.state.recipe );

            return confirmDialog( { message: __wprm( 'Are you sure you want to close without saving changes?' ) } );
        } );
    }

    /**
     * The close that allowCloseModal() agreed to happens (App.js). Closing without saving is a
     * choice to discard the changes, so their backup goes. Not before: when the windows change
     * while the question is open, the editor stays and so do its backup and its changes.
     */
    closeAllowed() {
        // Closing a read-only visit (including from Manage) must not discard a
        // recovery copy belonging to a different editing session.
        if ( this.hasUnsavedInput() ) {
            this.backup.clear();
        }
        this.left = true;
    }

    changesMade() {
        const currentRecipe = this.state.recipe;
        const originalRecipe = this.state.originalRecipe;

        if ( this.changesMadeCache
            && this.changesMadeCache.recipe === currentRecipe
            && this.changesMadeCache.originalRecipe === originalRecipe ) {
            return this.changesMadeCache.result;
        }

        // What was looked up for the editor, like global links, is not a change.
        // Nor are the editor's ids of custom times (time-text.js).
        const recipe = withoutCustomTimeUids( withoutDisplayCaches( currentRecipe ) );
        const original = withoutCustomTimeUids( originalRecipe );
        let result;

        if ( recipe === original ) {
            result = false;
        } else if ( typeof window.lodash !== 'undefined' ) {
            result = ! window.lodash.isEqual( recipe, original );
        } else {
            result = JSON.stringify( recipe ) !== JSON.stringify( original );
        }

        this.changesMadeCache = {
            recipe: currentRecipe,
            originalRecipe,
            result,
        };

        return result;
    }

    render() {
        return (
            <EditSessionContext.Provider value={ this.editSession }>
                <EditRecipe
                    onYouTubeSetup={ ! this.props.args.example && wprm_admin_modal.youtube_setup ? this.openYouTube : null }
                    youtubeDialog={ this.state.youtubeDialog }
                    onCloseModal={ this.props.maybeCloseModal }
                    changesMade={ this.changesMade() || this.state.hasPendingEdits }
                    hasPendingEdits={ this.state.hasPendingEdits }
                    savingChanges={ this.state.savingChanges }
                    nutritionWriting={ this.state.nutritionWriting }
                    onNutritionWriting={ this.setNutritionWriting }
                    saveResult={ this.state.saveResult }
                    saveErrorMessage={ this.state.saveErrorMessage }
                    saveFailure={ this.state.saveFailure }
                    saveWarnings={ this.state.saveWarnings }
                    loadingRecipe={ this.state.loadingRecipe }
                    recipe={ this.state.recipe }
                    onRecipeChange={ this.onRecipeChange }
                    onImportJSON={ this.onImportJSON }
                    omittedRevisionSections={ this.omittedRevisionSections }
                    loadRevision={ this.loadRevision }
                    revisionBlocker={ this.revisionBlocker }
                    saveRecipe={ this.saveRecipe }
                    forceRerender={ this.state.forceRerender }
                    openSecondaryModal={ this.props.openSecondaryModal }
                    setUids={ this.setUids }
                    scrollToGroup={ this.scrollToGroup }
                    historyEnabled={ this.historyEnabled }
                    canUndo={ this.state.historyPast.length > 0 }
                    canRedo={ this.state.historyFuture.length > 0 }
                    undoCount={ this.state.historyPast.length }
                    redoCount={ this.state.historyFuture.length }
                    onUndo={ this.onUndo }
                    onRedo={ this.onRedo }
                    historyPast={ this.state.historyPast }
                    historyFuture={ this.state.historyFuture }
                    historyTruncated={ this.state.historyTruncated }
                    historySaves={ this.state.historySaves }
                    savedRecipe={ this.state.originalRecipe }
                    onHistoryJump={ this.onHistoryJump }
                    historyLimitNotice={ this.state.historyLimitNotice }
                    applyPendingEdits={ this.applyPendingEdits }
                    registerShell={ this.registerShell }
                    args={ this.props.args }
                    parentPost={ this.state.parentPost }
                    onPlaced={ this.onPlaced }
                    backupStatus={ this.state.backupStatus }
                    recovery={ this.state.recovery }
                    onRestoreBackup={ this.restoreBackup }
                    onDiscardBackup={ this.discardBackup }
                    onOpenBackupAsNewRecipe={ this.openBackupAsNewRecipe }
                    nutritionBaseline={ this.state.nutritionBaseline }
                    onNutritionBaselineChange={ this.setNutritionBaseline }
                    confirmLeave={ this.confirmLeave }
                />
            </EditSessionContext.Provider>
        );
    }
}
