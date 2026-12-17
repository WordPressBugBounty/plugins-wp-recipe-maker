/**
 * The recipe as it leaves the editor: saved, previewed, copied or backed up on this device.
 * Every copy that leaves goes through here, so what exists in the editor only stays in it: the
 * ids of custom times (time-text.js). Rows of ingredients, instructions and equipment keep their
 * ids, which the site stores.
 */
import { withoutCustomTimeUids } from './time-text';

/**
 * The recipe without what exists in the editor only.
 *
 * @param {Object} recipe Recipe.
 * @return {Object} The same recipe when it has nothing to leave out, else a copy.
 */
export const outgoingRecipe = ( recipe ) => withoutCustomTimeUids( recipe );

/**
 * The recipe as JSON, for a preview or the clipboard.
 *
 * @param {Object} recipe Recipe.
 * @return {string}
 */
export const outgoingJSON = ( recipe ) => JSON.stringify( outgoingRecipe( recipe ) );
