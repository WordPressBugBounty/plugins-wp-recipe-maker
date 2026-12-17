import { __wprm } from './Translations';

// Messages for the print place keep their original wording; the other places
// do not print a recipe, so they say "continue" instead.
const printMessages = () => ( {
    unavailable: __wprm( 'Signup is currently unavailable. You can still print this recipe.' ),
    failed: __wprm( 'Could not save your signup. Please try again, or print without signing up.' ),
    unconfirmed: __wprm( 'Could not confirm your signup was saved. Please try again, or print without signing up.' ),
    reload: __wprm( 'The signup details have changed. Reload this page to review them, or print without signing up.' ),
} );
const continueMessages = () => ( {
    unavailable: __wprm( 'Signup is currently unavailable. You can still continue without signing up.' ),
    failed: __wprm( 'Could not save your signup. Please try again, or continue without signing up.' ),
    unconfirmed: __wprm( 'Could not confirm your signup was saved. Please try again, or continue without signing up.' ),
    reload: __wprm( 'The signup details have changed. Reload this page to review them, or continue without signing up.' ),
} );

// "Email me this recipe": nothing continues, so one calm message covers every refusal.
const emailRecipeMessages = () => ( {
    unavailable: __wprm( 'This recipe cannot be emailed right now. Please try again later.' ),
    failed: __wprm( 'The recipe could not be sent. Please try again.' ),
    unconfirmed: __wprm( 'The recipe could not be sent. Please try again.' ),
    reload: __wprm( 'This form has changed. Reload this page to review it.' ),
} );

/**
 * Places where the signup prompt can be shown, as the reader script needs them.
 *
 * The server has the same list (WPRM_Email_Collection::places()) with the
 * settings, labels and availability, and only sends readers the places that
 * ask on this site. A place missing here or there never prompts.
 *
 * - kind:      gate (asks before an action, which then continues: ask()) or
 *              request (the reader starts it from a button and asks for something:
 *              emailRecipe()). ask() never handles a request place.
 * - trigger:   the reader action the prompt is shown before.
 * - recipe:    whether a request names the recipe it was shown for.
 * - preparing: text for a tab reserved while the action continues.
 * - messages:  what to tell the reader when signing up does not work out.
 */
export const emailPlaces = {
    before_print: { kind: 'gate', trigger: 'print', recipe: true, preparing: () => __wprm( 'Preparing recipe print page' ), messages: printMessages },
    before_pdf_download: { kind: 'gate', trigger: 'pdf_download', recipe: true, preparing: () => __wprm( 'Preparing PDF download' ), messages: continueMessages },
    before_collection_print: { kind: 'gate', trigger: 'collection_print', recipe: false, preparing: () => __wprm( 'Preparing print page' ), messages: continueMessages },
    email_recipe: { kind: 'request', trigger: 'email_recipe', recipe: true, preparing: () => '', messages: emailRecipeMessages },
};
