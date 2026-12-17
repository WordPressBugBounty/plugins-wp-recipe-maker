import Api from 'Shared/Api';
import { alertDialog } from 'Shared/DialogRequest';
import { __wprm } from 'Shared/Translations';
import { delegate } from 'tippy.js';
import { hideOnEscape, tooltipPopperOptions } from 'Shared/Tooltip';

import '../../css/admin/comments.scss';

// Quick Edit, Reply and the notes panel all insert controls after page load.
delegate( '#the-comment-list, #wprm-comment-rating', {
    target: '.wprm-comment-ratings-container input, .wprm-comment-flag, .wprm-comment-notes-toggle, .wprm-comment-notes-close',
    plugins: [ hideOnEscape ],
    popperOptions: tooltipPopperOptions,
    touch: false,
    duration: [ 120, 0 ],
    aria: { content: null, expanded: false },
    onShow( instance ) {
        const el = instance.reference;
        let label = el.dataset.wprmTooltip || el.getAttribute( 'aria-label' ) || el.alt;
        if ( el.type === 'radio' ) {
            const ratings = el.closest( 'fieldset' ).dataset;
            if ( el.value === '0' && el.checked ) {
                label = el.getAttribute( 'aria-label' );
            } else if ( el.value === '0' || el.checked ) {
                label = ratings.clearRating;
            } else {
                label = Number( ratings.originalRating ) > 0 ? el.dataset.changeRating : el.dataset.addRating;
            }
        } else if ( el.getAttribute( 'aria-pressed' ) === 'true' ) {
            label = el.dataset.unflag;
        }
        // Keep the stars visible when hovering over the actions beneath them.
        instance.setProps( {
            content: label,
            placement: el.closest( '.wprm-comment-actions' ) ? 'bottom' : 'top',
        } );
    },
} );

window.WPRecipeMaker = typeof window.WPRecipeMaker === "undefined" ? {} : window.WPRecipeMaker;

window.WPRecipeMaker.comments = {
    change: ( container ) => {
        const column = container.closest( '.column-wprm_rating' );
        const saveButton = column ? column.querySelector( '.wprm-rating-change-save' ) : false;

        if ( saveButton ) {
            const oldRating = parseInt( container.dataset.originalRating );
            const newRating = parseInt( container.dataset.currentRating );

            if ( oldRating === newRating ) {
                saveButton.style.display = 'none';
            } else {
                saveButton.style.display = 'block';
                saveButton.querySelector( '.wprm-rating-change' ).innerHTML = ' (' + oldRating + ' &rArr; ' + newRating + ')';
            }
        }
    },
    save: ( el ) => {
        const column = el.closest( '.column-wprm_rating' );
        const container = column ? column.querySelector( '.wprm-comment-ratings-container' ) : false;

        const commentId = parseInt( el.dataset.commentId );

        if ( container ) {
            const oldRating = parseInt( container.dataset.originalRating );
            const newRating = parseInt( container.dataset.currentRating );
            
            if ( commentId && oldRating !== newRating ) {
                Api.rating.updateComment( commentId, newRating ).then((data) => {
                    if ( data && data.hasOwnProperty( 'rating' ) ) {
                        container.dataset.originalRating = data.rating;
                        window.WPRecipeMaker.comments.change( container );
                        const review = column.closest( 'tr' )?.querySelector( '.wprm-comment-review-status' );
                        if ( review ) {
                            const rated = Number( data.rating ) > 0;
                            const status = rated ? review.dataset.ratedStatus : 'na';
                            review.className = 'wprm-comment-review-status wprm-comment-review-status-' + status;
                            review.textContent = rated ? review.dataset.ratedLabel : review.dataset.unratedLabel;
                        }
                    } else if ( data ) {
                        // A failed request (false) was already reported by the wrapper.
                        alertDialog( {
                            title: __wprm( 'Rating not saved' ),
                            message: __wprm( 'Couldn\'t save the rating. Reload the page and try again.' ),
                        } );
                    }
                });
            }
        }
    },
};
