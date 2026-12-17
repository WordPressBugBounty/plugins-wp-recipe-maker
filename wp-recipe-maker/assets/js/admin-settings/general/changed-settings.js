/**
 * The settings a save on the Settings page sends: only the ones the person changed on this page,
 * clears included (an emptied field or an unticked toggle differs from what was loaded).
 *
 * Sending every field would write back what the page loaded, so an already-open Settings page
 * would undo what was saved elsewhere since, for example a template chosen in the Template Editor.
 *
 * @param {Object} saved   Settings as the page loaded or last saved them.
 * @param {Object} current Settings as they are on the page now.
 * @return {Object} Setting id => new value, for the settings that differ.
 */
export default function changedSettings( saved, current ) {
	const changed = {};
	Object.keys( current ).forEach( ( id ) => {
		if ( JSON.stringify( current[ id ] ) !== JSON.stringify( saved[ id ] ) ) {
			changed[ id ] = current[ id ];
		}
	} );
	return changed;
}
