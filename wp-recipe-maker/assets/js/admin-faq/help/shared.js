import { __wprm } from 'Shared/Translations';

/**
 * Small helpers of the Help page (docs/plans/archive/20.0.0-onboarding.md, stage 2 D).
 */

// "%site%" in a translated text, filled in.
export const fill = ( text, values ) => text.replace( /%([a-z]+)%/g, ( match, key ) => ( Object.prototype.hasOwnProperty.call( values, key ) ? values[ key ] : match ) );

// The Help page's data (WPRM_Onboarding_Help::get_data()).
export const help = () => window.wprm_help || {};

// The editor this site uses: 'block', 'classic', 'elementor', 'divi' or 'other'.
export const siteEditor = () => {
    const editor = help().editor || {};
    return editor.builder ? editor.builder : ( editor.editor || 'block' );
};

export const editorNames = () => ( {
    block: __wprm( 'the block editor' ),
    classic: __wprm( 'the Classic editor' ),
    elementor: 'Elementor',
    divi: 'Divi',
    other: __wprm( 'a page builder' ),
} );

/**
 * Open the recipe editor here; after its first save, "Where does this recipe go?" puts it in a
 * new draft post or one of the person's posts (the same windows as Home).
 *
 * @param {Object} options { startFrom: 'paste' or undefined }.
 */
export const createRecipeHere = ( options = {} ) => {
    let first = true;
    window.WPRM_Modal.open( 'recipe', {
        startFrom: options.startFrom,
        saveCallback: ( saved ) => {
            if ( first && saved && saved.id ) {
                first = false;
                window.setTimeout( () => addToPost( { id: saved.id, name: saved.name, image_url: saved.image_url } ), 0 );
            }
        },
    } );
};

/**
 * "Where does this recipe go?" for a saved recipe.
 *
 * @param {Object} recipe { id, name, image_url }.
 */
export const addToPost = ( recipe ) => {
    const modal = window.WPRM_Modal;
    const args = {
        recipe,
        guided: false,
        onPlaced: () => {},
        onNotNow: () => {},
    };
    if ( modal.state && modal.state.modalIsOpen ) {
        modal.openSecondary( 'onboarding-place', args );
    } else {
        modal.open( 'onboarding-place', args );
    }
};

// Use the same plain text for Copy for support and the editable email draft.
export const siteDetailsText = ( details ) => Object.keys( details || {} ).map( ( key ) => `${ key }: ${ details[ key ] }` ).join( '\n' );

export const supportEmail = ( details ) => {
    const address = 'mailto:support@bootstrapped.ventures';
    if ( ! details ) return address;

    // Leave room for the question above the details. Mailto bodies use CRLF.
    const body = '\r\n\r\n---\r\n' + siteDetailsText( details ).replace( /\r?\n/g, '\r\n' );
    return address + '?body=' + encodeURIComponent( body );
};

// Beacon stores these attributes for the conversation. Replacing them with an
// empty object also clears an earlier selection if the widget is still open.
export const setSupportDetails = ( details ) => {
    if ( 'function' === typeof window.Beacon ) {
        window.Beacon( 'session-data', details ? { ...details } : {} );
    }
};

/**
 * The support form (Help Scout Beacon) of this page, with the site details when wanted.
 *
 * @param {Object|null} details   Site details (label => value).
 * @param {boolean}     included  Whether the person left "Include my site details" ticked.
 * @return {boolean} Whether the form opened.
 */
export const openSupport = ( details, included ) => {
    if ( 'function' !== typeof window.Beacon ) {
        return false;
    }
    if ( details ) {
        setSupportDetails( included ? details : null );
    }
    window.Beacon( 'open' );
    window.Beacon( 'navigate', '/ask/message/' );
    return true;
};
