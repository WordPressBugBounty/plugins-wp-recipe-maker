/**
 * Equipment lines to fields, with the rules of text import: an amount at the start, then
 * notes after a comma or in parentheses, as the import_equipment_notes_identifier setting
 * says. Equipment has no server parser; text import and quick entry both use this.
 */

/**
 * The equipment parsing settings of this site.
 *
 * @return {Object} { notesIdentifier, removeIdentifier }.
 */
export const getEquipmentParseSettings = () => {
    const settings = 'undefined' !== typeof window && window.wprm_admin_modal && window.wprm_admin_modal.settings ? window.wprm_admin_modal.settings : {};

    return {
        notesIdentifier: settings.import_equipment_notes_identifier,
        removeIdentifier: !! settings.import_equipment_notes_remove_identifier,
    };
};

/**
 * Split an equipment line into its fields.
 *
 * @param {string} text                      Line, like "2 baking sheets, lined".
 * @param {Object} settings
 * @param {string} settings.notesIdentifier  'comma', 'parentheses', 'both' or anything else for none.
 * @param {bool}   settings.removeIdentifier Leave the comma or parentheses out of the notes.
 * @return {Object} { amount, name, notes }.
 */
export const parseEquipment = ( text, settings = getEquipmentParseSettings() ) => {
    const { notesIdentifier, removeIdentifier } = settings;
    let amount = '';
    let name = `${ text }`.trim();
    let notes = '';

    // An amount at the start, followed by a space.
    const amountMatch = name.match( /^(\d+\/\d+|\d+\.?\d*)\s/ );
    if ( amountMatch ) {
        amount = amountMatch[1];
        name = name.replace( amountMatch[0], '' );
    }

    const notesStart = [];

    if ( [ 'comma', 'both' ].includes( notesIdentifier ) && name.includes( ',' ) ) {
        notesStart.push( name.indexOf( ',' ) );
    }
    if ( [ 'parentheses', 'both' ].includes( notesIdentifier ) && /\(.*?\)/.test( name ) ) {
        notesStart.push( name.indexOf( '(' ) );
    }

    if ( notesStart.length ) {
        const start = Math.min( ...notesStart );
        const equipmentName = name.substring( 0, start ).trim();

        // Keep malformed input intact rather than ending up with an empty name.
        if ( equipmentName ) {
            notes = name.substring( start ).trim();

            if ( removeIdentifier ) {
                const identifier = notes[0];
                notes = notes.substring( 1 );
                if ( '(' === identifier ) {
                    notes = notes.replace( ')', '' );
                }
                notes = notes.trim();
            }

            name = equipmentName;
        }
    }

    return {
        amount,
        name,
        notes,
    };
};
