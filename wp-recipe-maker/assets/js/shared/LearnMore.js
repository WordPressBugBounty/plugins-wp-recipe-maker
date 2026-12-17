import { confirmDialog } from './DialogRequest';
import { __wprm } from './Translations';

/**
 * Offer to open the page about a locked feature, after a click on its disabled button or icon.
 *
 * @param {boolean} ai Whether it is one of the AI features (Elite Bundle) instead of a paid version.
 */
export const offerToLearnMore = async ( ai = false ) => {
    const learn = await confirmDialog( ai ? {
        title: __wprm( 'AI features' ),
        message: __wprm( 'AI features are only available in the Elite Bundle during beta. Want to learn more?' ),
        confirmLabel: __wprm( 'Learn more' ),
        cancelLabel: __wprm( 'Not now' ),
    } : {
        title: __wprm( 'Part of a paid version' ),
        message: __wprm( 'This feature is part of a paid version of WP Recipe Maker. Want to learn more?' ),
        confirmLabel: __wprm( 'Learn more' ),
        cancelLabel: __wprm( 'Not now' ),
    } );

    if ( learn ) {
        window.open( ai ? 'https://help.bootstrapped.ventures/docs/wp-recipe-maker/ai-assistant/' : 'https://bootstrapped.ventures/wp-recipe-maker/get-the-plugin/', '_blank' );
    }
};
