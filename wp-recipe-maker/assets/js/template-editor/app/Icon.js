import React from 'react';

// Line icons drawn on a 24px grid, 1.8px stroke, in currentColor.
const PATHS = {
	back: 'M15 18l-6-6 6-6',
	close: 'M6 6l12 12M18 6L6 18',
	undo: 'M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 010 11H11',
	redo: 'M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 000 11H13',
	history: 'M3 12a9 9 0 109-9 9.7 9.7 0 00-6.7 2.8L3 8M3 3v5h5M12 7v5l3 2',
	check: 'M20 6L9 17l-5-5',
	checks: 'M9 12l2 2 4-4M12 21a9 9 0 100-18 9 9 0 000 18z',
	code: 'M16 18l6-6-6-6M8 6l-6 6 6 6',
	sparkles: 'M12 3l1.9 5.8L20 10.7l-6.1 1.9L12 18.5l-1.9-5.9L4 10.7l6.1-1.9zM19 3v4M21 5h-4',
	pencil: 'M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z',
	up: 'M12 19V5M5 12l7-7 7 7',
	down: 'M12 5v14M19 12l-7 7-7-7',
	duplicate: 'M8 8h12v12H8zM4 16V4h12',
	trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6',
	plus: 'M12 5v14M5 12h14',
	// Move to…: a block and an arrow to another place.
	move: 'M4 4h9v6H4zM8 14v3a3 3 0 003 3h9M17 17l3 3-3 3',
	search: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3',
	layers: 'M12 2l10 5-10 5L2 7zM2 17l10 5 10-5M2 12l10 5 10-5',
	desktop: 'M3 4h18v12H3zM8 20h8M12 16v4',
	phone: 'M7 2h10v20H7zM11 18h2',
	print: 'M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2M6 14h12v8H6z',
	chevronDown: 'M6 9l6 6 6-6',
	chevronUp: 'M18 15l-6-6-6 6',
	chevronRight: 'M9 18l6-6-6-6',
	link: 'M10 13a5 5 0 007.5.5l3-3a5 5 0 00-7-7l-1.7 1.7M14 11a5 5 0 00-7.5-.5l-3 3a5 5 0 007 7l1.7-1.7',
	unlink: 'M18.8 13.4l1.7-1.7a5 5 0 00-7-7l-1.7 1.7M5.2 10.6l-1.7 1.7a5 5 0 007 7l1.7-1.7M8 2v3M2 8h3M16 22v-3M22 16h-3',
	eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 15a3 3 0 100-6 3 3 0 000 6z',
	box: 'M3 3h18v18H3z',
	spacer: 'M4 3h16M4 21h16M12 7v10M9 10l3-3 3 3M9 14l3 3 3-3',
	columns: 'M3 3h18v18H3zM12 3v18',
	text: 'M4 7V4h16v3M9 20h6M12 4v16',
	image: 'M3 3h18v18H3zM8.5 10a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM21 15l-5-5L5 21',
	person: 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z',
	star: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z',
	clock: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 6v6l4 2',
	pin: 'M12 17v5M5 17h14l-2-4V5h1V3H6v2h1v8z',
	list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
	chart: 'M12 20V10M18 20V4M6 20v-4',
	warning: 'M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0zM12 9v4M12 17h.01',
	info: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 16v-4M12 8h.01',
	lock: 'M5 11h14v11H5zM8 11V7a4 4 0 018 0v4',
	more: 'M12 13a1 1 0 100-2 1 1 0 000 2zM19 13a1 1 0 100-2 1 1 0 000 2zM5 13a1 1 0 100-2 1 1 0 000 2z',
	external: 'M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3',
	// Try it (round 8): a pointer with the lines of a click.
	pointer: 'M9.5 9.5l11 4.5-4.6 1.2-1.2 4.6zM14 4.1L12 6.2M5.1 8l-2.9-.8M6.2 12l-2 2M7.2 2.2L8 5.1',
	download: 'M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3',
	upload: 'M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12',
	palette: 'M12 22a10 10 0 110-20c5.5 0 10 4 10 9a5 5 0 01-5 5h-2a2 2 0 00-1 3.7A1.5 1.5 0 0112 22zM7.5 11h.01M10.5 7h.01M15.5 7h.01M17.5 11h.01',
	copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
	brush: 'M3 21c2.5 0 4.5-1.2 4.5-4a2.5 2.5 0 015 0M10 14l9.3-9.3a1.8 1.8 0 012.6 2.6L12.6 16.6',
	clipboard: 'M9 3h6v3H9zM9 4.5H6a1 1 0 00-1 1V20a1 1 0 001 1h12a1 1 0 001-1V5.5a1 1 0 00-1-1h-3M9 12h6M9 16h4',
	reset: 'M3 12a9 9 0 109-9 9.4 9.4 0 00-6.5 2.7L3 8M3 3v5h5',
	grip: 'M9 5h.01M9 12h.01M9 19h.01M15 5h.01M15 12h.01M15 19h.01',
	wrap: 'M3 3h18v18H3zM7 8h10v8H7z',
	unwrap: 'M3 3h4M17 3h4v4M21 17v4h-4M7 21H3v-4M3 7V3M7 8h10v8H7z',
	library: 'M4 19.5A2.5 2.5 0 016.5 17H20V2H6.5A2.5 2.5 0 004 4.5zM4 19.5A2.5 2.5 0 006.5 22H20v-5',
	// Side panels: a frame with the left or right column marked.
	panelLeft: 'M3 4h18v16H3zM9 4v16',
	panelRight: 'M3 4h18v16H3zM15 4v16',
	help: 'M12 22a10 10 0 100-20 10 10 0 000 20zM9.1 9a3 3 0 015.8 1c0 2-3 3-3 3M12 17h.01',
	feature: 'M13 2L3 14h9l-1 8 10-12h-9z',
	section: 'M3 3h18v7H3zM3 14h8v7H3zM15 14h6v7h-6z',
	field: 'M4 6h16M4 12h10M4 18h7',
	layout: 'M3 3h18v18H3zM3 9h18M9 21V9',
};

/**
 * An icon.
 *
 * @param {object} props { name, size, label (for screen readers; decorative without) }.
 * @return {JSX.Element} Icon.
 */
export default function Icon( { name, size = 16, label = '', className = '' } ) {
	const path = PATHS[ name ] || PATHS.box;
	return (
		<svg
			className={ `wprm-te-icon${ className ? ' ' + className : '' }` }
			width={ size }
			height={ size }
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.8"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden={ label ? undefined : true }
			role={ label ? 'img' : undefined }
			aria-label={ label || undefined }
			data-wprm-te-tip={ label || undefined }
			focusable="false"
		>
			<path d={ path } />
		</svg>
	);
}
