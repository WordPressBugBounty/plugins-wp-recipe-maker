import React, { useEffect, useMemo, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import { normalizeQueueIds, loadQueueRecipe, QUEUE_START } from './open';
import { getModalConfig } from '../../config';
import RowMenu from '../../general/RowMenu';
import Sheet from '../shell/Sheet';

/**
 * One queue visit. App.open remounts Recipe (and its edit session) on every transition;
 * only the id snapshot and the outcomes travel with the modal arguments. Reads happen
 * before the leave decision, so edits made while loading are included in that decision.
 */
export const useQueueUi = ( { queue, editor, args = {}, changesMade = false, blocked = false } ) => {
    const editorRef = useRef( editor );
    editorRef.current = editor;
    const progress = useRef( queue && queue.progress ? queue.progress : {} );
    const mounted = useRef( true );
    const navigating = useRef( false );
    const request = useRef( null );
    const [ busy, setBusy ] = useState( false );
    const finished = !! ( queue && queue.complete );
    const [ notice, setNotice ] = useState( () => queue && queue.skippedUnavailable ? { message: __wprm( 'Some recipes in this list were deleted or are no longer editable. They were skipped.' ), type: 'info' } : null );
    useEffect( () => () => {
        mounted.current = false;
        if ( request.current ) { request.current.abort(); }
    }, [] );

    const ids = useMemo( () => normalizeQueueIds( queue && queue.ids ), [ queue && queue.ids ] );
    if ( ! queue ) { return null; }
    if ( ! ids.length ) { return null; }
    const index = Math.max( 0, Math.min( ids.length - 1, Number( queue.index ) || 0 ) );

    const run = async ( saveFirst, direction = 1 ) => {
        if ( navigating.current ) { return; }
        navigating.current = true;
        setBusy( true );
        request.current = new AbortController();
        try {
            if ( saveFirst ) {
                const result = await editorRef.current.save( false );
                if ( ! result || ! result.savedCurrent ) { return; }
                // Saved, also when the user then stays to save a global link first.
                progress.current[ ids[ index ] ] = 'saved';
            }
            let nextIndex = index + direction;
            let nextRecipe = null;
            // A list filtered on checks opens each recipe at the first of those it is missing.
            let nextTarget = null;
            const skipped = [];
            while ( 0 <= nextIndex && nextIndex < ids.length ) {
                const next = await loadQueueRecipe( ids[ nextIndex ], request.current.signal, queue.checks );
                if ( ! mounted.current ) { return; }
                if ( ! next.unavailable ) {
                    nextRecipe = next.recipe;
                    nextTarget = next.target;
                    break;
                }
                skipped.push( ids[ nextIndex ] );
                nextIndex += direction;
            }
            if ( ! mounted.current ) { return; }
            if ( ! nextRecipe && 0 > direction ) {
                setNotice( { type: 'info', message: __wprm( 'There are no earlier editable recipes in this list.' ) } );
                return;
            }
            // Completion also gets a fresh Recipe/edit session. Read before the leave
            // decision so a final skip neither keeps drafts nor asks twice on closing.
            const completion = ! nextRecipe ? await loadQueueRecipe( ids[ index ], request.current.signal ) : null;
            if ( ! mounted.current ) { return; }
            await editorRef.current.applyPendingEdits();
            if ( saveFirst ) {
                // A new edit during Save or the following load never causes automatic Next.
                if ( editorRef.current.hasChanges() ) {
                    setNotice( { type: 'info', message: __wprm( 'You made more changes. Save again to move to the next recipe.' ) } );
                    return;
                }
            }
            // After a save only a draft the recipe's Save doesn't cover is left to ask about,
            // like a global link with its own Save.
            if ( ! await editorRef.current.confirmLeave() ) {
                return;
            }
            if ( ! mounted.current ) { return; }
            progress.current[ ids[ index ] ] = progress.current[ ids[ index ] ] || 'skipped';
            skipped.forEach( ( id ) => { progress.current[ id ] = 'skipped'; } );
            if ( nextRecipe ) {
                // Passing the loaded recipe preserves its version. A fresh Recipe instance
                // also prevents quick-entry drafts from following us into another recipe.
                const { recipe, recipeId, queue: oldQueue, ...rest } = args;
                editorRef.current.open( {
                    ...rest,
                    recipe: nextRecipe,
                    scrollToGroup: nextTarget || queue.start || QUEUE_START,
                    queue: { ...queue, ids, index: nextIndex, atField: !! ( nextTarget || queue.start ), progress: progress.current, skippedUnavailable: skipped.length },
                } );
            } else {
                const { recipe, recipeId, queue: oldQueue, ...rest } = args;
                editorRef.current.open( {
                    ...rest,
                    recipe: completion.recipe || JSON.parse( JSON.stringify( getModalConfig().modal.recipe ) ),
                    queue: { ...queue, ids, index, atField: false, progress: progress.current, complete: true },
                } );
            }
        } catch ( error ) {
            if ( mounted.current ) {
                setNotice( { type: 'error', message: __wprm( 'The next recipe could not be loaded. Your changes are still here. Try again.' ) } );
            }
        } finally {
            navigating.current = false;
            if ( mounted.current ) { setBusy( false ); }
        }
    };

    // The editor waiting for a save or for nutrition facts being written: nothing moves on meanwhile.
    return getQueueUi( { queue, ids, index, busy: busy || blocked, notice, finished, changesMade, progress: progress.current,
        dismissNotice: () => setNotice( null ),
        dismissSummary: () => editorRef.current.close(),
        // An unchanged recipe moves on without a save request.
        runSecondary: () => run( editorRef.current.hasChanges() ),
        next: () => run( false ),
        previous: () => run( false, -1 ),
        saveAndClose: () => editorRef.current.save( true ),
        close: () => editorRef.current.close(),
    } );
};

/**
 * The queue's main action: it saves first only when there is something to save.
 *
 * @param {boolean} changesMade Whether the recipe has unsaved changes.
 * @param {boolean} last        Whether this is the last recipe in the list.
 * @return {string}
 */
const secondaryLabel = ( changesMade, last ) => {
    if ( last ) {
        return changesMade ? __wprm( 'Save & finish' ) : __wprm( 'Finish' );
    }
    return changesMade ? __wprm( 'Save & next' ) : __wprm( 'Next' );
};

/** Plain secondary action also works in the phone and compact More menus. */
export const getQueueUi = ( state ) => {
    if ( ! state.queue ) { return null; }
    const { queue, ids, index, busy, changesMade, runSecondary, previous, next, close, saveAndClose } = state;
    const items = [
        // Leave the list and the editor's close button leave an unchanged recipe.
        { id: 'save-close', label: __wprm( 'Save & close' ), disabled: busy || ! changesMade, keepFocus: false, onSelect: saveAndClose },
        { id: 'next', label: __wprm( 'Next without saving' ), disabled: busy, keepFocus: false, onSelect: next },
        { id: 'previous', label: __wprm( 'Previous' ), disabled: busy || 0 === index, keepFocus: false, onSelect: previous },
        { id: 'leave', label: __wprm( 'Leave the list' ), disabled: busy, keepFocus: false, onSelect: close },
    ];
    const saved = Object.values( state.progress ).filter( ( outcome ) => 'saved' === outcome ).length;
    return {
        busy,
        notice: state.notice,
        dismissNotice: state.dismissNotice,
        titleChip: <RowMenu
            label={ __wprm( 'Recipe list' ) }
            buttonLabel={ formatText( __wprm( 'Recipe %number% of %total% in this list' ), { number: index + 1, total: ids.length } ) }
            buttonClassName="button button-compact wprm-recipe-editor-queue-chip"
            buttonContent={ formatText( __wprm( '%number% of %total%' ), { number: index + 1, total: ids.length } ) }
            items={ [ { id: 'context', heading: queue.label || __wprm( 'Recipes' ), items: [
                { id: 'left', label: formatText( __wprm( '%count% left' ), { count: ids.length - index - 1 } ), disabled: true },
                items[2], items[3],
            ] } ] }
        />,
        // The last recipe leads to the summary instead of another recipe.
        secondaryAction: { label: secondaryLabel( changesMade, index === ids.length - 1 ), onClick: runSecondary, disabled: busy, items },
        runSecondary,
        moreActions: items,
        summary: state.finished ? <Sheet id="queue-summary" title={ __wprm( 'List complete' ) } onClose={ state.dismissSummary }>
            <div className="wprm-recipe-editor-queue-summary">
                <p>{ formatText( __wprm( '%saved% saved, %skipped% skipped' ), { saved, skipped: ids.length - saved } ) }</p>
                <button type="button" className="button button-primary button-compact" onClick={ close }>{ __wprm( 'Back to Manage' ) }</button>
            </div>
        </Sheet> : null,
    };
};
