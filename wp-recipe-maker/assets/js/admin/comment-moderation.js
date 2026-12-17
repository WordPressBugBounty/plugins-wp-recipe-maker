import AjaxWrapper from 'Shared/AjaxWrapper';
import '../../css/admin/comment-moderation.scss';

// WordPress replaces rows after quick edits and inserts more as comments are moderated.
const list = document.querySelector( '#comments-form #the-comment-list' );
if ( list ) {
	// WordPress uses delete-comment for Spam, Trash, their inverses and Undo.
	// Wait for success before asking for the count in this view's post context.
	jQuery( document ).on( 'ajaxSuccess.wprmModeration', async ( event, xhr, settings ) => {
		if ( 'delete-comment' !== settings.action ) {
			return;
		}
		const params = new URLSearchParams( settings.data );
		const view = document.querySelector( '.subsubsub .wprm_flagged a' );
		const row = document.getElementById( settings.element );
		if ( ! view || params.has( 'delete' ) || ! row?.querySelector( '.wprm-comment-flag[aria-pressed="true"]' ) ) {
			return;
		}
		const result = await AjaxWrapper.call( 'wprm_moderate_comment', {
			comment_id: params.get( 'id' ),
			operation: 'count',
			post_id: view.dataset.postId,
		} );
		if ( result ) {
			view.querySelector( '.wprm-flagged-count' ).textContent = result.count;
		}
	} );

	list.addEventListener( 'click', onAction );
	list.addEventListener( 'keydown', ( event ) => {
		if ( 'Escape' === event.key && event.target.closest( '.wprm-comment-notes' ) ) {
			event.preventDefault();
			closeNotes( event.target.closest( 'tr' ) );
		}
	} );
	list.addEventListener( 'input', ( event ) => {
		const panel = event.target.closest( '.wprm-comment-notes' );
		if ( panel ) {
			panel.querySelector( '.wprm-comment-note-save' ).disabled = ! event.target.value.trim();
		}
	} );
}

function closeNotes( row ) {
	const toggle = row.querySelector( '.wprm-comment-notes-toggle' );
	row.querySelector( '.wprm-comment-notes' ).hidden = true;
	toggle.setAttribute( 'aria-expanded', 'false' );
	toggle.focus();
}

async function onAction( event ) {
	const button = event.target.closest( '.wprm-comment-actions button, .wprm-comment-notes button' );
	if ( ! button ) {
		return;
	}

	const row = button.closest( 'tr' );
	const actions = row.querySelector( '.column-wprm_rating > .wprm-comment-actions' );
	if ( ! actions || actions.hasAttribute( 'aria-busy' ) ) {
		return;
	}

	actions.setAttribute( 'aria-busy', 'true' );
	button.setAttribute( 'aria-disabled', 'true' );
	try {
		if ( button.classList.contains( 'wprm-comment-flag' ) ) {
			await toggleFlag( actions, button );
		} else if ( button.classList.contains( 'wprm-comment-note-save' ) ) {
			await showNotes( row, actions, true );
		} else if ( row.querySelector( '.wprm-comment-notes:not([hidden])' ) ) {
			closeNotes( row );
		} else {
			await showNotes( row, actions );
		}
	} finally {
		actions.removeAttribute( 'aria-busy' );
		button.removeAttribute( 'aria-disabled' );
	}
}

async function toggleFlag( actions, button ) {
	const view = document.querySelector( '.subsubsub .wprm_flagged a' );
	const result = await AjaxWrapper.call( 'wprm_moderate_comment', {
		comment_id: actions.dataset.commentId,
		operation: 'true' === button.getAttribute( 'aria-pressed' ) ? 'unflag' : 'flag',
		post_id: view ? view.dataset.postId : 0,
	} );
	if ( ! result ) {
		return;
	}
	button.setAttribute( 'aria-pressed', String( result.flagged ) );
	if ( view ) {
		view.querySelector( '.wprm-flagged-count' ).textContent = result.count;

		// Let WordPress refill the filtered page, but never discard an edit or a private draft.
		if ( ! result.flagged && view.classList.contains( 'current' ) && ! hasPendingEdits() ) {
			window.location.reload();
		}
	}
}

function hasPendingEdits() {
	// The current flag button is still busy until its handler returns.
	return list.querySelector( '#replyrow, input[name="delete_comments[]"]:checked' ) ||
		list.querySelectorAll( '.wprm-comment-actions[aria-busy]' ).length > 1 ||
		Array.from( list.querySelectorAll( '.wprm-comment-notes textarea' ) ).some( input => input.value ) ||
		Array.from( list.querySelectorAll( '.wprm-comment-ratings-container' ) ).some( stars => stars.dataset.originalRating !== stars.dataset.currentRating );
}

async function showNotes( row, actions, save = false ) {
	const toggle = actions.querySelector( '.wprm-comment-notes-toggle' );
	let panel = row.querySelector( '.wprm-comment-notes' );
	const input = panel && panel.querySelector( 'textarea' );
	const params = { comment_id: actions.dataset.commentId, operation: save ? 'add_note' : 'notes' };
	if ( save ) {
		params.note = input.value.trim();
		input.readOnly = true;
	}

	const result = await AjaxWrapper.call( 'wprm_moderate_comment', params );
	if ( save ) {
		input.readOnly = false;
	}
	if ( ! result || ! row.isConnected ) {
		return;
	}

	if ( ! panel ) {
		panel = document.createElement( 'div' );
		panel.id = 'wprm-comment-notes-' + params.comment_id;
		panel.className = 'wprm-comment-notes';
		row.querySelector( '.column-comment' ).appendChild( panel );
		toggle.setAttribute( 'aria-controls', panel.id );
	}

	// Never give this textarea a name: the comments list is a GET form.
	panel.innerHTML = result.html;
	actions.querySelector( '.wprm-comment-note-count' ).textContent = result.count || '';
	const textarea = panel.querySelector( 'textarea' );
	if ( input && ! save ) {
		textarea.value = input.value;
		panel.querySelector( '.wprm-comment-note-save' ).disabled = ! textarea.value.trim();
	}
	if ( ! save || ! panel.hidden ) {
		panel.hidden = false;
		toggle.setAttribute( 'aria-expanded', 'true' );
		textarea.focus();
	}
}
