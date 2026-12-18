import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import '../../../../css/admin/modal/recipe/shell.scss';
import '../../../../css/admin/modal/recipe/layouts.scss';

import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import Api from 'Shared/Api';
import Loader from 'Shared/Loader';
import Notice from 'Modal/general/Notice';
import copy from 'copy-to-clipboard';

import { getModalConfig } from '../../config';
import { getModalStorage } from '../../config/storage';
import { dismissSharedNotice, getSharedNoticeKey } from '../../config/preferences';
import { getRecipeRegistry } from '../registry';
import { useQueueUi } from '../queue';
import PreviewPanel from '../preview/PreviewPanel';
import { createSessionId } from '../backup/backup';
import { normalizeImportedServings, withImportedLists } from '../editing/import';
import { withoutEquipmentInSteps, withoutIngredientInSteps } from '../editing/removed-rows';
import { outgoingJSON } from '../editing/outgoing';
import { withImportedCustomTimes } from '../editing/time-text';
import ChecksPanel from '../checks/ChecksPanel';
import useRecipeChecksState from '../checks/useRecipeChecksState';
import { getSiteCheckGroups } from '../checks/site-check-rows';
import { YouTubeContext, YouTubeSetup } from '../YouTubeSetup';
import SiteChecksDialog from '../checks/SiteChecksDialog';

import { focusTrigger, hasOpenLayer } from './layers';
import useDebouncedValue from './useDebouncedValue';
import useEditorViewport, { DOCKED_QUERY } from './useEditorViewport';
import useEditorPreferences from './useEditorPreferences';
import useEditorScroll from './useEditorScroll';
import TopBar from './TopBar';
import Rail from './Rail';
import Section from './Section';
import BottomBar from './BottomBar';
import SaveStatus, { SaveFailureMessage } from './SaveStatus';
import IdleToolbar from '../../fields/FieldRichText/Toolbar/IdleToolbar';
import PreferencesPanel from './PreferencesPanel';
import RecoveryBanner from './RecoveryBanner';
import RolloutLine from './RolloutLine';
import UnreadableFieldsBanner from './UnreadableFieldsBanner';
import SavedRevisions from './SavedRevisions';
import { getHistoryOptions } from './HistoryMenu';
import RestoreBackupDialog from './RestoreBackupDialog';
import DuplicateRecipeDialog from './DuplicateRecipeDialog';
import PasteRecipeDialog from '../paste-recipe/PasteRecipeDialog';
import SharedRecipeNotice, { SharedRecipeLabel, useSharedRecipeNoticeState, useSharedRecipeUsage } from './SharedRecipeNotice';
import UpgradePanel from './UpgradePanel';
import Sheet from './Sheet';
import { SlashCommandsContext } from '../writing/SlashContext';
import { getSlashCommands } from '../registry/commands';
import { SnippetManagerHost, SnippetsProvider, useSnippets } from '../snippets';

/**
 * The recipe editor (docs/plans/archive/20.0.0-recipe-modal.md, sections 4 to 6 as changed by
 * section 20, items 17 and 18, and docs/plans/archive/20.0.0-recipe-modal-phase-1.md, section 3.7).
 *
 * One sheet: every section the preferences don't hide sits in its place, at its own height.
 *
 * The Recipe component owns the recipe, history and saving; the shell coordinates layout,
 * preferences, scrolling, checks and panels while delegating state to focused hooks.
 */
const Shell = ( props ) => {
    const config = useMemo( () => getModalConfig(), [] );
    const snippets = useSnippets();
    const snippetsRef = useRef( snippets );
    snippetsRef.current = snippets;

    const contentContext = useMemo( () => ( {
        userId: config.userId,
        defaultLanguage: config.modal.multilingual ? config.modal.multilingual.default : false,
    } ), [ config ] );

    const propsRef = useRef( props );
    propsRef.current = props;

    // Whether this editor started a new recipe, and whether it is open in a post's editor.
    const startedNew = useRef( ! ( props.args && ( props.args.recipeId || ( props.args.recipe && props.args.recipe.id ) ) ) );
    const inPostEditor = document.body.classList.contains( 'post-php' ) || document.body.classList.contains( 'post-new-php' );

    // Stable editor callbacks for Section render contexts so non-recipe Recipe state changes
    // (hasPendingEdits, backupStatus, savingChanges, history) don't re-render sections.
    const sectionEditorProps = useMemo( () => ( {
        onRecipeChange: props.onRecipeChange,
        onImportJSON: props.onImportJSON,
        openSecondaryModal: props.openSecondaryModal,
        setUids: props.setUids,
        saveRecipe: props.saveRecipe,
        scrollToGroup: props.scrollToGroup,
        applyPendingEdits: props.applyPendingEdits,
        onCloseModal: props.onCloseModal,
        args: props.args,
    } ), [
        props.onRecipeChange,
        props.onImportJSON,
        props.openSecondaryModal,
        props.setUids,
        props.saveRecipe,
        props.scrollToGroup,
        props.applyPendingEdits,
        props.onCloseModal,
        props.args,
    ] );

    const { recipe } = props;
    const snapshot = useDebouncedValue( recipe, 400, [ props.forceRerender, props.loadingRecipe ] );
    const registry = useMemo( () => getRecipeRegistry( {
        recipe: snapshot,
        props: { ...propsRef.current, recipe: snapshot },
        config,
        contentContext,
    } ), [ snapshot, config, contentContext ] );
    const registryRef = useRef( registry );
    registryRef.current = registry;

    const [ notice, setNotice ] = useState( () => {
        if ( ! props.args.revisionCopy || recipe.id ) { return null; }
        if ( props.omittedRevisionSections.length ) {
            const { labels } = getHistoryOptions( config.modal );
            const sections = props.omittedRevisionSections.map( key => labels[ key ] ).join( ', ' );
            return {
                revisionCopy: true,
                type: 'warning',
                message: formatText( __wprm( 'The saved revision is incomplete. Review %sections% before saving the new recipe.' ), { sections } ),
            };
        }
        return {
            revisionCopy: true,
            type: 'info',
            message: __wprm( 'You’re creating a new recipe from a saved revision. The original recipe will remain unchanged.' ),
        };
    } );
    const editorNotice = notice && notice.revisionCopy && recipe.id ? null : notice;
    const [ preferencesOpen, setPreferencesOpen ] = useState( false );
    const [ upgradesOpenState, setUpgradesOpen ] = useState( false );
    const [ sectionsOpen, setSectionsOpen ] = useState( false );
    // Manage opens a specific revision after loading the current recipe and its save precondition.
    const [ revisionsOpen, setRevisionsOpen ] = useState( props.args.revisionId || false );
    const [ restoreOpen, setRestoreOpen ] = useState( false );
    // "Paste your recipe" ('paste') or "Import with AI" ('ai'), and "Duplicate a recipe" (plan 4.5).
    const [ pasteOpen, setPasteOpen ] = useState( null );
    // The text "Back to typing" kept in "Paste your recipe", for its next opening in this editor.
    const keptPaste = useRef( '' );
    const [ duplicateOpen, setDuplicateOpen ] = useState( false );

    const prefs = useEditorPreferences( {
        config,
        contentContext,
        registry,
        registryRef,
        snapshot,
        propsRef,
        preferencesOpen,
        historyEnabled: props.historyEnabled,
        setNotice,
    } );

    // "This recipe is shared": a notice under the toolbar, or once dismissed a label after the name.
    const sharedPostId = Number( props.args && props.args.usagePostId ) || 0;
    const sharedUsage = useSharedRecipeUsage( props.loadingRecipe ? 0 : recipe.id, sharedPostId );
    const shared = useSharedRecipeNoticeState( {
        usage: sharedUsage,
        dismissedCounts: prefs.preferences.shared,
        getKey: getSharedNoticeKey,
        onDismiss: dismissSharedNotice,
    } );

    // Checks and Preview share the right column. Which panel is open is
    // remembered on this device only (plan 6.3).
    const [ storedPanel, setRightPanelState ] = useState( () => {
        if ( props.args && props.args.showChecks ) {
            return 'checks';
        }
        const queue = props.args && props.args.queue;
        if ( queue && queue.showChecks ) {
            // A list that opens this recipe at the field of a check shows that field: where
            // the Checks panel would lie over the form, it stays closed.
            const overField = queue.atField && window.matchMedia && ! window.matchMedia( DOCKED_QUERY ).matches;
            return overField ? null : 'checks';
        }
        return getModalStorage().get( 'right-panel', null );
    } );
    // A panel switched off in Editor preferences counts as closed, also when it is remembered
    // as open or a queue asks for it.
    const rightPanel = ( 'checks' === storedPanel && ! prefs.checksShown ) || ( 'preview' === storedPanel && ! prefs.previewShown ) ? null : storedPanel;
    const [ previewSession ] = useState( () => ( { id: createSessionId() + createSessionId(), generation: 0 } ) );
    const setRightPanel = useCallback( ( panel ) => {
        setRightPanelState( panel );
        getModalStorage().set( 'right-panel', panel );
    }, [] );

    // Switched off while its panel is open, the panel counts as closed.
    const upgradesOpen = upgradesOpenState && prefs.upgradesShown;

    const scrollToTargetRef = useRef( null );

    // Ways to start a recipe (plan 4.5) and restoring a backup.
    const restoreBackup = useCallback( () => setRestoreOpen( true ), [] );

    // Throws when the data is no recipe: the dialog stays open and says so.
    const restoreFromBackup = useCallback( ( data ) => {
        propsRef.current.onImportJSON( data );
        setRestoreOpen( false );
        setNotice( { message: __wprm( 'The recipe has been imported.' ), type: 'success' } );

        // Opened from "Restore a backup" under the recipe's details, the import redraws that
        // link, so the dialog has nothing to give focus back to: go to the recipe's first field.
        window.requestAnimationFrame( () => {
            if ( document.activeElement === document.body && scrollToTargetRef.current ) {
                scrollToTargetRef.current( 'general' );
            }
        } );
    }, [] );

    // What "Paste your recipe" or "Import with AI" found goes in as one step, which one Undo takes back.
    // False when the recipe can't take it now, like while it loads or its nutrition facts are
    // written (the editor drops a change then): the dialog stays open with what it holds.
    const importFromText = useCallback( ( fields, kind ) => {
        if ( propsRef.current.loadingRecipe || propsRef.current.nutritionWriting ) {
            return false;
        }

        // A custom time found in the text replaces the recipe's custom times; none found leaves them (time-text.js).
        // A list that comes in replaces the recipe's, with rows and steps kept right (editing/import.js).
        const imported = withImportedCustomTimes( normalizeImportedServings( fields ), { emptyKeeps: true } );
        propsRef.current.onRecipeChange( ( current ) => withImportedLists( current, imported, { withoutIngredientInSteps, withoutEquipmentInSteps } ), {
            forceRerender: true,
            historyMode: 'immediate',
            historyBoundary: true,
            historyKey: `import:${ 'ai' === kind ? 'ai' : 'text' }`,
        } );
        setPasteOpen( null );

        if ( scrollToTargetRef.current ) {
            scrollToTargetRef.current( 'general', { focus: false } );
        }
        // The redrawn recipe has no link to give focus back to: go to its first field.
        window.requestAnimationFrame( () => {
            if ( document.activeElement === document.body && scrollToTargetRef.current ) {
                scrollToTargetRef.current( 'general' );
            }
        } );

        return true;
    }, [] );

    // The existing clone flow: the editor opens again on a copy of the picked recipe, without an id.
    const duplicateRecipe = useCallback( ( recipeId ) => {
        setDuplicateOpen( false );

        // Without the recipe this editor was opened with, like a draft from the AI Assistant:
        // the editor would open that again instead of the picked one.
        const { recipe: opened, revisionCopy, ...args } = propsRef.current.args || {}; // eslint-disable-line no-unused-vars
        window.WPRM_Modal.open( 'recipe', {
            ...args,
            recipeId,
            cloneRecipe: true,
            startFrom: null,
        }, true );
    }, [] );

    const startFrom = useCallback( ( kind ) => {
        if ( 'paste' === kind || 'ai' === kind ) {
            setPasteOpen( kind );
        } else if ( 'clone' === kind ) {
            setDuplicateOpen( true );
        } else if ( 'restore' === kind ) {
            restoreBackup();
        }
    }, [ restoreBackup ] );

    const leaveUpgrades = useCallback( () => setUpgradesOpen( false ), [] );

    const { contentRef, activeSection, scrollToTarget, revealField } = useEditorScroll( {
        registryRef,
        loadingRecipe: props.loadingRecipe,
        latches: prefs.latches,
        onLatchTarget: prefs.latchTarget,
        onChangeView: prefs.changeView,
        onStartFrom: startFrom,
        onLeaveUpgrades: leaveUpgrades,
    } );
    scrollToTargetRef.current = scrollToTarget;

    const { docked, narrow, phone, compact, layout, railLayout, contentNarrow } = useEditorViewport( contentRef );

    // Recipe forwards scrollToGroup() and the startFrom argument to the shell.
    useEffect( () => {
        if ( props.registerShell ) {
            props.registerShell( { scrollToTarget, startFrom } );
        }
        return () => {
            if ( props.registerShell ) {
                props.registerShell( null );
            }
        };
    }, [ scrollToTarget, startFrom ] );

    // The "/" menu of every rich text field (plan 10.4). One object for the whole session, so
    // providing it never re-renders the fields; it reads the current state when asked.
    const resolvedRef = useRef( prefs.resolved );
    resolvedRef.current = prefs.resolved;

    const slashCommands = useMemo( () => {
        const getRunContext = () => ( {
            snippets: snippetsRef.current,
            recipe: propsRef.current.recipe,
            onRecipeChange: propsRef.current.onRecipeChange,
            scrollToGroup: ( target ) => scrollToTarget( target ),
            openSecondaryModal: propsRef.current.openSecondaryModal,
        } );

        return {
            getRunContext,
            getCommands: ( fieldContext ) => {
                const toolLabels = {};
                registryRef.current.sections.forEach( ( section ) => section.tools.forEach( ( tool ) => {
                    toolLabels[ tool.id ] = tool.label;
                } ) );

                return getSlashCommands( {
                    ...getRunContext(),
                    ...fieldContext,
                    tools: resolvedRef.current.tools,
                    toolLabels,
                } );
            },
            turnOnTool: ( toolId ) => prefs.toggleTool( toolId, true ),
        };
    }, [ scrollToTarget, prefs.toggleTool ] );

    // Checks, cards, site checks and nutrition freshness guard.
    const checks = useRecipeChecksState( {
        recipe,
        snapshot,
        registry,
        resolved: prefs.resolved,
        config,
        checksShown: prefs.checksShown,
        loadingRecipe: props.loadingRecipe,
        savingChanges: props.savingChanges,
        onNutritionWriting: props.onNutritionWriting,
        nutritionBaseline: props.nutritionBaseline,
        onNutritionBaselineChange: props.onNutritionBaselineChange,
        onRecipeChange: props.onRecipeChange,
        openSecondaryModal: props.openSecondaryModal,
        rightPanel,
        setRightPanel,
        docked,
        setUpgradesOpen,
        scrollToTarget,
        setNotice,
    } );

    // Saving. Nutrition facts that may be out of date don't stop a save: Checks opens beside
    // the editor instead of a "save anyway?" dialog (plan section 20, item 26). A save that
    // leaves the recipe would close the editor with it, so the first press shows the card
    // and the next one saves.
    const save = () => {
        props.saveRecipe( false );
        checks.showNutritionCard( false );
    };

    // Like Save, only with changes: the close button closes an unchanged recipe.
    const saveAndClose = () => {
        if ( props.changesMade && ! checks.showNutritionCard( true ) ) {
            props.saveRecipe( true );
        }
    };

    const preview = () => props.applyPendingEdits( { commitDrafts: false } ).then( () => {
        setUpgradesOpen( false );
        setRightPanel( 'preview' );
    } );

    // The Preview button opens and closes the preview, like the Checks button.
    const togglePreview = () => {
        if ( 'preview' === rightPanel ) {
            setRightPanel( null );
        } else {
            preview();
        }
    };

    // Rendering.
    const hasUpload = recipe.video_id > 0;
    const hasVideo = hasUpload || ( ! hasUpload && ( -1 == recipe.video_id || recipe.video_embed ) );
    const typeLabels = { howto: __wprm( 'How-to Instructions' ), other: __wprm( 'Other (no metadata)' ) };

    const railEntries = useMemo( () => (
        // Sections switched off in the preferences that the recipe doesn't use are not listed.
        prefs.groups.main.map( ( section ) => ( {
            id: section.id,
            label: section.label,
            count: prefs.contentFlags.counts[ section.id ],
            empty: ! prefs.contentFlags.sections[ section.id ],
        } ) )
    ), [ prefs.groups, prefs.contentFlags ] );

    // "Update the facts" in Checks while it writes waits like a save (Recipe.isWaiting()).
    const recipeBusy = props.loadingRecipe || props.savingChanges || props.nutritionWriting || 'waiting' === props.saveResult;

    // At most one tip, never next to the recovery banner or a save problem (plan 7). It shows
    // as one line inside the section it is about (plan section 20, item 31).
    const saveProblem = [ 'failed', 'locked', 'conflict', 'not_saved', 'waiting' ].includes( props.saveResult );
    const tip = useMemo( () => {
        let found = null;

        if ( ! props.recovery && ! saveProblem && ! props.loadingRecipe ) {
            registry.sections.some( ( section ) => ( section.tips || [] ).some( ( candidate ) => {
                if ( ! prefs.dismissed.includes( `tip-${ candidate.id }` ) && candidate.when( snapshot ) ) {
                    found = { ...candidate, sectionId: section.id };
                    return true;
                }
                return false;
            } ) );
        }
        return found;
    }, [ registry, snapshot, prefs.dismissed, props.recovery, saveProblem, props.loadingRecipe ] );

    // A refresh queue replaces Save & Close with its own controls (plan section 11).
    const queueUi = useQueueUi( {
        queue: props.args && props.args.queue,
        args: props.args,
        changesMade: !! props.changesMade,
        blocked: recipeBusy,
        editor: {
            save: ( closeAfter = false ) => checks.showNutritionCard( true ) ? Promise.resolve( { saved: false } ) : propsRef.current.saveRecipe( closeAfter ),
            applyPendingEdits: () => propsRef.current.applyPendingEdits(),
            hasChanges: () => !! propsRef.current.changesMade,
            confirmLeave: () => propsRef.current.confirmLeave(),
            open: ( args ) => window.WPRM_Modal.open( 'recipe', args, true ),
            close: () => propsRef.current.onCloseModal(),
        },
    } );
    const busy = recipeBusy || !! ( queueUi && queueUi.busy );

    // Shortcuts (plan 8.5). Inner layers handle their own keys first; TinyMCE in Notes
    // forwards its keydown events here. Escape is react-modal's guarded close.
    const onKeyDown = ( event ) => {
        if ( event.defaultPrevented || ! ( event.metaKey || event.ctrlKey ) || event.altKey || 's' !== String( event.key ).toLowerCase() ) {
            return;
        }

        // The browser's own save dialog never opens; the editor's save waits for open layers.
        event.preventDefault();
        if ( busy || hasOpenLayer() ) {
            return;
        }

        if ( event.shiftKey ) {
            if ( queueUi && queueUi.runSecondary ) {
                queueUi.runSecondary();
            } else {
                saveAndClose();
            }
        } else if ( props.changesMade ) {
            save();
        }
    };

    // What the phone and compact bars keep in their "⋯" menu.
    // It keeps its place and label, so nothing in the bar moves on the first edit.
    const secondaryAction = ( queueUi && queueUi.secondaryAction ) || {
        label: __wprm( 'Save & Close' ),
        onClick: saveAndClose,
        disabled: ! props.changesMade,
    };
    const canViewRevisions = recipe.id && config.modal.can_view_revisions && ! props.args.example;
    const openRevisions = () => {
        props.applyPendingEdits( { commitDrafts: false } ).then( () => setRevisionsOpen( true ) );
    };
    // The "⋯" menu: what is set once or needed rarely. Pasting and importing are here for a
    // recipe that exists, to replace parts of it; a new recipe also has them in its strip
    // (edit/StartFrom.js), and the menu doesn't change when a recipe is saved. What changes the
    // recipe waits while it loads, saves or has its nutrition facts written.
    const menuActions = [
        { id: 'preferences', label: __wprm( 'Editor preferences' ), keepFocus: false, onSelect: () => setPreferencesOpen( true ) },
        { id: 'paste', label: __wprm( 'Paste your recipe' ), disabled: recipeBusy, keepFocus: false, onSelect: () => startFrom( 'paste' ) },
        config.aiAvailable && { id: 'ai', label: __wprm( 'Import with AI' ), disabled: recipeBusy, keepFocus: false, onSelect: () => startFrom( 'ai' ) },
        { id: 'restore', label: __wprm( 'Restore from backup' ), disabled: recipeBusy, keepFocus: false, onSelect: restoreBackup },
        { id: 'copy', label: __wprm( 'Copy recipe data' ), onSelect: () => setNotice(
            copy( outgoingJSON( propsRef.current.recipe ) )
                ? { message: __wprm( 'The recipe has been copied. Restore it with "Restore from backup" in the "⋯" menu.' ), type: 'success' }
                : { message: __wprm( 'Your browser did not let us copy the recipe. Try again, or try in another browser.' ), type: 'error' }
        ) },
        canViewRevisions && { id: 'revisions', label: __wprm( 'Saved revisions' ), disabled: busy, onSelect: openRevisions },
    ].filter( Boolean );
    // Phones and short screens also keep their saving, Preview and history actions in it.
    const moreActions = ! phone && ! compact ? menuActions : [
        queueUi && phone
            ? { id: 'save', label: __wprm( 'Save' ), disabled: busy || ! props.changesMade, keepFocus: false, onSelect: save }
            : ! React.isValidElement( secondaryAction ) && { id: 'secondary', label: secondaryAction.label, disabled: busy || secondaryAction.disabled, keepFocus: false, onSelect: secondaryAction.onClick },
        ...( queueUi ? queueUi.moreActions : [] ),
        prefs.previewShown && { id: 'preview', label: __wprm( 'Preview' ), disabled: busy, keepFocus: false, onSelect: preview },
        compact && prefs.historyShown && { id: 'undo', label: __wprm( 'Undo' ), disabled: busy || ! props.canUndo, onSelect: props.onUndo },
        compact && prefs.historyShown && { id: 'redo', label: __wprm( 'Redo' ), disabled: busy || ! props.canRedo, onSelect: props.onRedo },
        ...menuActions,
    ].filter( Boolean );

    // A recipe started in this editor outside a post (Home, Manage, the admin bar) and saved, but
    // in no post yet: one quiet line offers "Where does this recipe go?" (docs/plans/archive/20.0.0-onboarding.md,
    // 2.4). Never in a post's editor, where the recipe goes into that post, nor in the guided
    // start or the example, which ask themselves.
    const notInPost = startedNew.current
        && recipe && recipe.id && ! props.parentPost && ! props.changesMade
        && ! inPostEditor && ! ( props.args && ( props.args.example || props.args.onboarding ) )
        && wprm_admin.onboarding && false !== wprm_admin.onboarding.canCreatePosts;
    const addToPost = () => props.openSecondaryModal( 'onboarding-place', {
        recipe: { id: recipe.id, name: recipe.name, image_url: recipe.image_url },
        onPlaced: props.onPlaced,
    } );

    const saveStatus = {
        recipe,
        parentPost: props.parentPost,
        // The onboarding's example: nothing is saved on the site (docs/plans/archive/20.0.0-onboarding.md, 2.5).
        example: !! ( props.args && props.args.example ),
        // "Not in a post yet · Add to a post" for a new recipe saved outside a post.
        onAddToPost: notInPost ? addToPost : null,
        backupStatus: props.backupStatus,
        changesMade: props.changesMade,
        savingChanges: props.savingChanges,
        saveResult: props.saveResult,
        saveErrorMessage: props.saveErrorMessage,
        saveFailure: props.saveFailure,
        // "Try again" after a failed save: the same as Save.
        onRetrySave: busy ? null : save,
        saveWarnings: props.saveWarnings,
        historyLimitNotice: prefs.historyShown ? props.historyLimitNotice : false,
        onNotice: setNotice,
    };

    // Short screens have no save status line: a failed save is said in the editor's notice instead.
    // Kept the same object while nothing about it changes, so dismissing it holds.
    const compactSaveFailed = compact && 'failed' === props.saveResult && ! props.savingChanges;
    const saveFailureNotice = useMemo( () => ( compactSaveFailed ? {
        message: <SaveFailureMessage { ...saveStatus } />,
        type: 'error',
    } : null ), [ compactSaveFailed, props.saveFailure, props.changesMade, ( props.backupStatus || {} ).status, !! saveStatus.onRetrySave ] );

    const previewPanel = 'preview' === rightPanel && ! props.loadingRecipe ? <PreviewPanel
        recipe={ recipe }
        pendingEdits={ !! props.hasPendingEdits }
        session={ previewSession }
        applyPendingEdits={ props.applyPendingEdits }
        overlay={ ! docked }
        canWiden={ docked }
        onEditorKeyDown={ onKeyDown }
        onClose={ () => setRightPanel( null ) }
    /> : null;

    const railProps = {
        entries: railEntries,
        marked: checks.markedSections,
        upgrades: prefs.upgradesShown ? registry.upgrades : [],
        upgradesOpen,
        activeSection: upgradesOpen ? null : activeSection,
    };

    const editor = (
        <div className={ `wprm-recipe-editor wprm-recipe-editor-${ layout }${ compact ? ' wprm-recipe-editor-compact' : '' }${ contentNarrow ? ' wprm-recipe-editor-content-narrow' : '' }${ prefs.checksShown ? '' : ' wprm-recipe-editor-checks-off' }` } onKeyDown={ onKeyDown }>
            <TopBar
                title={ props.loadingRecipe ? __wprm( 'Loading Recipe...' ) : ( recipe.name || ( recipe.id ? formatText( __wprm( 'Recipe #%id%' ), { id: recipe.id } ) : __wprm( 'New recipe' ) ) ) }
                typeLabel={ typeLabels[ recipe.type ] }
                titleExtra={ <>
                    { queueUi ? queueUi.titleChip : null }
                    { sharedUsage && shared.collapsed && <SharedRecipeLabel ref={ shared.labelRef } usage={ sharedUsage } onOpen={ shared.reopen } /> }
                </> }
                status={ <SaveStatus { ...saveStatus } /> }
                history={ prefs.historyShown ? {
                    canUndo: props.canUndo,
                    canRedo: props.canRedo,
                    undoCount: props.undoCount,
                    redoCount: props.redoCount,
                    onUndo: props.onUndo,
                    onRedo: props.onRedo,
                    past: props.historyPast || [],
                    future: props.historyFuture || [],
                    recipe,
                    saved: props.savedRecipe,
                    saves: props.historySaves || [],
                    truncated: !! props.historyTruncated,
                    onJump: props.onHistoryJump,
                    onRevisions: canViewRevisions ? openRevisions : null,
                    disabled: busy,
                } : null }
                onPreview={ prefs.previewShown ? togglePreview : null }
                previewOpen={ 'preview' === rightPanel }
                extraActions={
                    prefs.checksShown
                    &&
                    <button
                        type="button"
                        className={ `button button-compact wprm-recipe-editor-quiet-button wprm-recipe-editor-checks-button${ 'checks' === rightPanel ? ' wprm-recipe-editor-quiet-button-open' : '' }` }
                        aria-expanded={ 'checks' === rightPanel }
                        onClick={ ( e ) => { focusTrigger( e ); checks.toggleChecks(); } }
                    >
                        { __wprm( 'Checks' ) }
                        {
                            0 < checks.badgeCount
                            &&
                            <span className="wprm-recipe-editor-badge" aria-label={ formatText( __wprm( '%count% to look at' ), { count: checks.badgeCount } ) }>{ checks.badgeCount }</span>
                        }
                    </button>
                }
                secondaryAction={ secondaryAction }
                onSave={ phone && queueUi ? queueUi.runSecondary : save }
                saveLabel={ phone && queueUi ? queueUi.secondaryAction.label : null }
                canSave={ phone && queueUi ? true : props.changesMade }
                busy={ busy }
                onClose={ props.onCloseModal }
                layout={ layout }
                compact={ compact }
                onOpenSections={ 'sheet' === railLayout ? () => setSectionsOpen( true ) : null }
                moreActions={ moreActions }
            />
            {
                // The text toolbar has one place on desktops (plan section 20, item 24). Tablets
                // and phones hide it until a text field has the cursor, and dock it at the bottom.
                ! narrow
                &&
                // Hidden, not removed: the fields' shortcuts work through it.
                <div className={ `wprm-recipe-editor-toolbar wprm-admin-modal-toolbar-below${ prefs.toolbarShown ? '' : ' wprm-recipe-editor-toolbar-off' }` }>
                    <div id="wprm-admin-modal-toolbar-container"></div>
                    <IdleToolbar />
                </div>
            }
            <RolloutLine />
            {
                sharedUsage && ! shared.collapsed
                &&
                <SharedRecipeNotice
                    // A fresh notice per recipe, and opened from the label with its posts listed.
                    key={ `${ sharedUsage.recipeId }-${ shared.reopened ? 'reopened' : 'shown' }` }
                    ref={ shared.noticeRef }
                    usage={ sharedUsage }
                    currentPostId={ sharedPostId }
                    premium={ !! config.addons.premium }
                    showPosts={ shared.reopened }
                    onDismiss={ shared.dismiss }
                />
            }
            { ! props.loadingRecipe && <UnreadableFieldsBanner recipe={ recipe } /> }
            {
                props.recovery && ! props.loadingRecipe
                &&
                <RecoveryBanner
                    recovery={ props.recovery }
                    isNewRecipe={ ! recipe.id }
                    onRestore={ props.onRestoreBackup }
                    onDiscard={ props.onDiscardBackup }
                    onOpenAsNew={ props.onOpenBackupAsNewRecipe }
                />
            }
            <div className="wprm-recipe-editor-body">
                {
                    // Switched off, the rail and the tablet's strip go; a Sections sheet stays.
                    'sheet' !== railLayout && prefs.railShown
                    &&
                    <Rail
                        { ...railProps }
                        layout={ railLayout }
                        onSelect={ ( sectionId ) => scrollToTarget( { section: sectionId }, { focus: false, smooth: true } ) }
                        onOpenUpgrades={ () => setUpgradesOpen( true ) }
                    />
                }
                <div className="wprm-recipe-editor-main">
                    <Notice { ...( queueUi && queueUi.notice ? queueUi.notice : ( saveFailureNotice || editorNotice ) ) } onDismiss={ queueUi && queueUi.notice ? queueUi.dismissNotice : () => setNotice( null ) } />
                    <div
                        className="wprm-admin-modal-content wprm-recipe-editor-content"
                        id="wprm-admin-modal-recipe-content"
                        ref={ contentRef }
                        // No edit while "Update the facts" writes: the fields wait for it.
                        inert={ props.nutritionWriting ? '' : undefined }
                        aria-busy={ props.nutritionWriting ? 'true' : undefined }
                    >
                        {
                            props.loadingRecipe
                            ?
                            <div className="wprm-recipe-editor-loading"><Loader /></div>
                            :
                            <form className="wprm-admin-modal-recipe-fields" onSubmit={ ( e ) => e.preventDefault() }>
                                {
                                    prefs.groups.main.map( ( section ) => {
                                        const meta = prefs.sectionMeta[ section.id ];

                                        return (
                                            <Section
                                                key={ `${ section.id }-${ props.forceRerender }` }
                                                section={ section }
                                                count={ prefs.contentFlags.counts[ section.id ] }
                                                views={ meta.views }
                                                view={ prefs.getView( section ) }
                                                onSectionViewChange={ prefs.changeView }
                                                tools={ meta.toolsList }
                                                toolsMap={ meta.toolsMap }
                                                fields={ meta.fieldsMap }
                                                onToggleTool={ prefs.toggleTool }
                                                onOpenRow={ prefs.openViewAtRow }
                                                tip={ tip && tip.sectionId === section.id ? tip : null }
                                                onDismissTip={ prefs.dismissTip }
                                                recipe={ recipe }
                                                editorProps={ section.usesCoreRender ? sectionEditorProps : props }
                                                config={ config }
                                                contentContext={ contentContext }
                                                hasVideo={ hasVideo }
                                                nutritionBaseline={ props.nutritionBaseline }
                                                onNutritionBaselineChange={ props.onNutritionBaselineChange }
                                                dismissed={ prefs.dismissed }
                                                dismiss={ prefs.dismiss }
                                                mentionUpgrades={ prefs.upgradesShown }
                                                revealField={ revealField }
                                                startFrom={ startFrom }
                                                separateFields={ prefs.separateFields }
                                            />
                                        );
                                    } )
                                }
                            </form>
                        }
                    </div>
                    {
                        upgradesOpen && 0 < registry.upgrades.length
                        &&
                        <UpgradePanel upgrades={ registry.upgrades } onClose={ () => setUpgradesOpen( false ) } />
                    }
                    { ! docked && ! phone && previewPanel }
                </div>
                { docked && previewPanel }
                {
                    'checks' === rightPanel && ! props.loadingRecipe
                    &&
                    <ChecksPanel
                        recipe={ recipe }
                        issues={ checks.issues }
                        notChecked={ checks.serverChecks.notChecked }
                        checked={ checks.serverChecks.checked }
                        notice={ checks.checksNotice }
                        siteName={ config.siteName }
                        liveUrl={ props.parentPost && 'publish' === props.parentPost.status ? props.parentPost.url : null }
                        overlay={ ! docked }
                        siteChecks={ { google: checks.siteChecks.google, items: checks.siteCheckItems, canChoose: checks.canChooseChecks } }
                        onFix={ checks.fixIssue }
                        onSetAside={ checks.setSiteCheckAside }
                        onChooseChecks={ () => checks.setSiteChecksOpen( true ) }
                        onClose={ () => setRightPanel( null ) }
                    />
                }
            </div>
            { phone && previewPanel }
            { queueUi && queueUi.summary }
            {
                // Tablets and phones: hidden until a text field has the cursor, then docked at the
                // bottom (above the keyboard, taking the place of the phone's bottom bar); "Done"
                // blurs the field (plan section 14). Hidden, not removed, when switched off so
                // keyboard shortcuts keep working.
                narrow
                &&
                <div className={ `wprm-recipe-editor-toolbar-phone${ prefs.toolbarShown ? '' : ' wprm-recipe-editor-toolbar-off' }` }>
                    <div id="wprm-admin-modal-toolbar-container"></div>
                    <button
                        type="button"
                        className="wprm-recipe-editor-toolbar-done"
                        // The field keeps the cursor until the press is done.
                        onMouseDown={ ( e ) => e.preventDefault() }
                        onClick={ () => {
                            if ( document.activeElement && document.activeElement.blur ) {
                                document.activeElement.blur();
                            }
                        } }
                    >{ __wprm( 'Done' ) }</button>
                </div>
            }
            {
                sectionsOpen && 'sheet' === railLayout
                &&
                <Sheet
                    id="sections"
                    title={ __wprm( 'Sections' ) }
                    initialFocus=".wprm-recipe-editor-rail-entry-active"
                    onClose={ () => setSectionsOpen( false ) }
                >
                    <Rail
                        { ...railProps }
                        layout="sheet"
                        onSelect={ ( sectionId ) => {
                            setSectionsOpen( false );
                            scrollToTarget( { section: sectionId }, { focus: false } );
                        } }
                        onOpenUpgrades={ () => {
                            setSectionsOpen( false );
                            setUpgradesOpen( true );
                        } }
                    />
                </Sheet>
            }
            {
                phone && ! compact
                &&
                <BottomBar
                    { ...saveStatus }
                    loadingRecipe={ props.loadingRecipe }
                    nutritionWriting={ props.nutritionWriting }
                    historyEnabled={ prefs.historyShown }
                    canUndo={ props.canUndo }
                    canRedo={ props.canRedo }
                    onUndo={ props.onUndo }
                    onRedo={ props.onRedo }
                    onOpenSections={ () => setSectionsOpen( true ) }
                    onSave={ queueUi ? queueUi.runSecondary : save }
                    saveLabel={ queueUi ? queueUi.secondaryAction.label : null }
                    canSave={ queueUi ? true : props.changesMade }
                    busy={ busy }
                    moreActions={ moreActions }
                />
            }
            {
                preferencesOpen
                &&
                <PreferencesPanel
                    items={ prefs.preferencesItems }
                    onClose={ () => setPreferencesOpen( false ) }
                    onSetPlacement={ prefs.setPlacement }
                    onToggleTool={ prefs.toggleTool }
                    onSetField={ prefs.setField }
                    editor={ {
                        toolbar: prefs.toolbarShown,
                        preview: prefs.previewShown,
                        // Without the site's history there is nothing to switch off.
                        history: props.historyEnabled ? prefs.historyChosen : null,
                        checks: prefs.checksShown,
                        rail: prefs.railShown,
                        // Not on a site that owns everything.
                        upgrades: 0 < registry.upgrades.length || ! config.addons.premium ? prefs.upgradesShown : null,
                    } }
                    onToggleEditor={ prefs.toggleEditor }
                    separateFields={ prefs.separateFields }
                    onSetSeparateFields={ prefs.setSeparateFields }
                    onShowEverything={ prefs.showEverything }
                    onReset={ prefs.reset }
                    canManageSiteDefaults={ config.canManageSiteDefaults && !! ( Api.modal && Api.modal.saveSiteDefaults ) }
                    siteDefaultSet={ prefs.siteDefaultSet }
                    onSaveSiteDefault={ prefs.saveSiteDefault }
                    onClearSiteDefault={ prefs.clearSiteDefault }
                />
            }
            {
                props.youtubeDialog && <YouTubeSetup { ...props.youtubeDialog } />
            }
            {
                checks.siteChecksOpen && checks.canChooseChecks
                &&
                <SiteChecksDialog
                    rows={ checks.siteCheckRows }
                    groups={ getSiteCheckGroups() }
                    settings={ checks.siteChecks }
                    onSave={ checks.saveSiteChecks }
                    onClose={ () => checks.setSiteChecksOpen( false ) }
                />
            }
            {
                pasteOpen
                &&
                <PasteRecipeDialog
                    mode={ pasteOpen }
                    recipe={ recipe }
                    initialText={ keptPaste.current }
                    onKeep={ ( kept ) => {
                        keptPaste.current = kept;
                    } }
                    onApply={ ( fields, kind ) => {
                        const result = importFromText( fields, kind );
                        if ( false !== result ) {
                            keptPaste.current = '';
                        }
                        return result;
                    } }
                    onClose={ () => setPasteOpen( null ) }
                />
            }
            {
                duplicateOpen
                &&
                <DuplicateRecipeDialog
                    replacesWork={ !! props.changesMade }
                    onDuplicate={ duplicateRecipe }
                    onClose={ () => setDuplicateOpen( false ) }
                />
            }
            {
                revisionsOpen && canViewRevisions && ! props.loadingRecipe &&
                <SavedRevisions
                    recipe={ recipe }
                    saved={ props.savedRecipe }
                    checkRows={ checks.siteCheckRows }
                    blocked={ props.revisionBlocker() }
                    initialId={ true === revisionsOpen ? 0 : Number( revisionsOpen ) }
                    dirty={ props.changesMade }
                    busy={ busy }
                    canUndo={ prefs.historyShown }
                    onClose={ () => setRevisionsOpen( false ) }
                    onLoad={ ( revision ) => {
                        const problem = props.loadRevision( revision.fields );
                        if ( problem ) {
                            return problem;
                        }
                        setRevisionsOpen( false );
                        setNotice( {
                            type: 'success',
                            message: formatText( __wprm( 'Loaded the revision from %date%. Review your changes before saving.' ), { date: revision.date } ),
                        } );
                    } }
                />
            }
            {
                restoreOpen
                &&
                <RestoreBackupDialog
                    onRestore={ restoreFromBackup }
                    onClose={ () => setRestoreOpen( false ) }
                />
            }
            <SnippetManagerHost />
        </div>
    );

    return (
        <SlashCommandsContext.Provider value={ slashCommands }>{ editor }</SlashCommandsContext.Provider>
    );
};
export default ( props ) => (
    <SnippetsProvider>
        <YouTubeContext.Provider value={ props.onYouTubeSetup }>
            <Shell { ...props } />
        </YouTubeContext.Provider>
    </SnippetsProvider>
);
