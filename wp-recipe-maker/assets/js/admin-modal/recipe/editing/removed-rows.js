/**
 * What the steps keep of ingredient and equipment rows that go: deleted by hand, or replaced
 * by a pasted or imported list (import.js).
 */
import InlineIngredientsHelper from '../edit/RecipeInstructions/InlineIngredientsHelper';
import { syncSplitsInSteps } from '../split-ingredient/parts';

/**
 * The steps without a deleted ingredient, as deleting its row does: it leaves the steps'
 * lists of ingredients, its inline mentions are marked removed, and its parts' uses go.
 *
 * @param {Object} deleted      The deleted row.
 * @param {Array}  instructions The recipe's instruction rows.
 * @return {Array} The same array when nothing changed.
 */
export const withoutIngredientInSteps = ( deleted, instructions ) => {
    let workingInstructions = instructions;

    if ( deleted && Object.prototype.hasOwnProperty.call( deleted, 'uid' ) ) {
        const deletedUid = deleted.uid;
        let instructionsChanged = false;
        const mapped = instructions.map( ( instruction ) => {
            let next = instruction;

            if ( instruction && Array.isArray( instruction.ingredients ) && instruction.ingredients.includes( deletedUid ) ) {
                next = {
                    ...next,
                    ingredients: instruction.ingredients.filter( ( ingredient ) => ingredient !== deletedUid ),
                };
            }

            if ( instruction && 'instruction' === instruction.type && Object.prototype.hasOwnProperty.call( instruction, 'text' ) ) {
                const updatedText = InlineIngredientsHelper.updateInlineIngredientInText( deleted, instruction.text, true );
                if ( instruction.text !== updatedText ) {
                    next = {
                        ...next,
                        text: updatedText,
                        externalUpdate: Date.now(),
                    };
                }
            }

            if ( next !== instruction ) {
                instructionsChanged = true;
            }

            return next;
        } );

        if ( instructionsChanged ) {
            workingInstructions = mapped;
        }
    }

    return deleted
        ? syncSplitsInSteps( { ...deleted, splits: [] }, workingInstructions )
        : workingInstructions;
};

/**
 * The steps without equipment that was deleted, as deleting its row does: before a later row
 * can reuse its uid in the same editing session. Uids are compared as strings, consistently
 * with ensureRowUids() and association-labels.js.
 *
 * @param {Array} uids         Uids of the deleted rows.
 * @param {Array} instructions The recipe's instruction rows.
 * @return {Array} The same array when nothing changed.
 */
export const withoutEquipmentInSteps = ( uids, instructions ) => {
    const keys = uids.filter( ( uid ) => undefined !== uid && null !== uid && '' !== uid ).map( String );
    let changed = false;

    if ( ! keys.length ) {
        return instructions;
    }

    const next = instructions.map( ( instruction ) => {
        if ( ! Array.isArray( instruction.equipment ) || ! instruction.equipment.some( ( itemUid ) => keys.includes( String( itemUid ) ) ) ) {
            return instruction;
        }

        changed = true;
        return {
            ...instruction,
            equipment: instruction.equipment.filter( ( itemUid ) => ! keys.includes( String( itemUid ) ) ),
        };
    } );

    return changed ? next : instructions;
};
