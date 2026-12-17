// Jump to section containers with dividers between items. The divider before the first item of a wrapped row
// gets hidden by marking that item, as CSS can't tell where a row starts when it doesn't start at the container edge.
// Shared by the public jump to section script and the Template Editor preview.
const dividersSelector = '.wprm-recipe-jump-to-section-dividers';
const wrappingSelector = `${ dividersSelector }:not(.wprm-recipe-jump-to-section-container-nowrap):not(.wprm-recipe-jump-to-section-container-scroll)`;
const rowStartClass = 'wprm-recipe-jump-to-section-row-start';

const updateDividers = ( container ) => {
	// Only wrapping containers have row starts, clear any left over from before a mode change.
	const wraps = container.isConnected && container.matches( wrappingSelector );
	let previous = false;

	for ( const item of container.children ) {
		if ( ! item.classList.contains( 'wprm-recipe-jump-to-section' ) ) {
			continue;
		}

		let rowStart = false;

		if ( wraps && 0 < item.getClientRects().length ) {
			// Items on the same row overlap vertically, an item on a new row starts below the previous one.
			const rect = item.getBoundingClientRect();
			rowStart = !! previous && rect.top >= previous.bottom - 0.5;
			previous = rect;
		}

		item.classList.toggle( rowStartClass, rowStart );
	}
};

const unwatchDividers = ( container ) => {
	if ( container.wprmDividersObserver ) {
		container.wprmDividersObserver.disconnect();
		delete container.wprmDividersObserver;
		delete container.wprmDividersItems;
	}

	for ( const item of container.children ) {
		item.classList.remove( rowStartClass );
	}
};

// Update now and whenever the container or one of its items changes size. Safe to call again after the items changed.
const watchDividers = ( container ) => {
	updateDividers( container );

	if ( 'undefined' === typeof window.ResizeObserver ) {
		return;
	}

	if ( ! container.wprmDividersObserver ) {
		container.wprmDividersObserver = new ResizeObserver( () => {
			// A removed container resizes to nothing, release it then.
			if ( container.isConnected ) {
				updateDividers( container );
			} else {
				unwatchDividers( container );
			}
		} );
		container.wprmDividersObserver.observe( container );
		container.wprmDividersItems = new Set();
	}

	const observer = container.wprmDividersObserver;
	const observed = container.wprmDividersItems;
	const items = new Set( container.children );

	for ( const item of observed ) {
		if ( ! items.has( item ) ) {
			observer.unobserve( item );
			observed.delete( item );
		}
	}
	for ( const item of items ) {
		if ( ! observed.has( item ) ) {
			observer.observe( item );
			observed.add( item );
		}
	}
};

export { dividersSelector, updateDividers, watchDividers, unwatchDividers };
