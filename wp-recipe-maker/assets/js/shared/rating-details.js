/**
 * JS equivalent of WPRM_Rating::get_formatted_rating() in PHP: the rating details text for a
 * rating, from the rating details settings. Used by the user ratings on the front end, and by the
 * Settings page preview with its unsaved values.
 *
 * @param {Object} rating   Rating with count, user (the visitor's own vote, 0 if none) and formattedAverage.
 * @param {Object} settings Settings with rating_details_zero, _one, _multiple, _user_voted and _user_not_voted.
 * @return {string} HTML of the details.
 */
export function getRatingDetailsText( rating, settings ) {
	let text = '';
	if ( 0 === rating.count ) {
		text = settings.rating_details_zero;
	} else if ( 1 === rating.count ) {
		text = settings.rating_details_one;
	} else {
		text = settings.rating_details_multiple;
	}

	if ( 0 < rating.user ) {
		const userVotedText = settings.rating_details_user_voted;
		text = text.replace( '%not_voted%', '' );
		text = text.replace( '%voted%', userVotedText );
	} else {
		const userNotVotedText = settings.rating_details_user_not_voted;
		text = text.replace( '%voted%', '' );
		text = text.replace( '%not_voted%', userNotVotedText );
	}

	// Replace placeholders.
	text = text.replace( '%average%', '<span class="wprm-recipe-rating-average">' + rating.formattedAverage + '</span>' );
	text = text.replace( '%votes%', '<span class="wprm-recipe-rating-count">' + rating.count + '</span>' );
	text = text.replace( '%user%', '<span class="wprm-recipe-rating-user">' + rating.user + '</span>' );

	return text.trim();
}
