import { __wprm } from 'Shared/Translations';

jQuery( function( $ ) {
	// Keep the list within reach on phones. Only collapse optional tag mappings.
	const settings = $( '.wprm-import-settings' );
	if ( settings.length && ! settings.find( 'input, textarea, [required]' ).length ) {
		const wide = window.matchMedia( '(min-width: 1041px)' );
		const showSettings = () => settings.prop( 'open', wide.matches );
		showSettings();
		wide.addEventListener( 'change', showSettings );
	}

	// Each source has its own form, including when several await review.
	$( '.wprm-import-selection' ).each( function() {
		const form = $( this );
		const rows = form.find( 'input[name="recipes[]"]' );
		const all = form.find( '.wprm-import-all' );
		const clear = form.find( '.wprm-import-clear' );
		let last;

		function update() {
			const count = rows.filter( ':checked' ).length;
			all.prop( 'indeterminate', count > 0 && count < rows.length ).prop( 'checked', count > 0 && count === rows.length );
			form.find( '.wprm-import-count' ).text( __wprm( '%count% selected' ).replace( '%count%', count ) );
			form.find( '.wprm-import-bar' ).toggleClass( 'has-selection', count > 0 );
			form.find( '.wprm-import-bar :submit' ).prop( 'disabled', ! count );
			clear.prop( 'hidden', ! count );
		}

		all.on( 'change', function() {
			last = null;
			rows.prop( 'checked', this.checked );
			update();
		} );
		clear.on( 'click', () => all.prop( 'checked', false ).trigger( 'change' ).trigger( 'focus' ) );
		rows.on( 'click', function( event ) {
			if ( last && event.shiftKey ) {
				const start = rows.index( last );
				const end = rows.index( this );
				rows.slice( Math.min( start, end ), Math.max( start, end ) + 1 ).prop( 'checked', last.checked );
			}
			last = this;
			update();
		} );
		$( window ).on( 'pageshow', update );
		update();
	} );
} );
