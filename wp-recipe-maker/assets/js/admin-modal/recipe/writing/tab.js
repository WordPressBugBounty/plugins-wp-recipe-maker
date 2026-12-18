import { isEmptyRow } from '../editing/operations';
import { hasStepExtras, isTextRow } from './steps';

/**
 * Tab in a list's last row adds a row (docs/plans/archive/20.0.0-recipe-modal.md, section 10.3),
 * unless that row is still empty: then Tab moves on to the entry line and the links below
 * the list, so the keyboard can leave it. Text that is typed but not yet published to the
 * recipe counts, so it's read from the fields themselves.
 */

// Slate keeps text in `data-slate-string` leaves; an empty field only has a zero-width
// character and its placeholder.
const hasTypedText = ( element ) => !! element
    && Array.from( element.querySelectorAll( '[data-slate-string]' ) ).some( ( leaf ) => '' !== leaf.textContent.trim() );

/**
 * Whether Tab in the last ingredient or equipment row adds a row.
 *
 * @param {Object}  row     The row.
 * @param {Element} element The row's element, for text that isn't published yet.
 * @return {bool}
 */
export const tabAddsRow = ( row, element ) => {
    // The fields are authoritative for visible text: a pending edit can remove text as
    // well as add it. Keep counting the row's other data (links, conversions, products).
    const currentRow = element ? { ...row, amount: '', unit: '', name: '', notes: '' } : row;

    return ! isEmptyRow( currentRow ) || hasTypedText( element );
};

/**
 * Whether Tab in the last instruction row adds a step. Groups always do, like a step or tip
 * with text, a name, media or associations.
 *
 * @param {Object} row    Instruction, tip or group row.
 * @param {Object} editor The row's step editor, with isEmpty().
 * @return {bool}
 */
export const tabAddsStep = ( row, editor ) => ! isTextRow( row ) || ! editor || hasStepExtras( row ) || ! editor.isEmpty();
