/**
 * Two cards side by side (review: now and after publishing; conflict: mine and theirs). They
 * scroll together and open at the first place where they differ, so a change far down the card
 * can be compared as well as one at the top.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';

import { t } from '../../i18n';
import Canvas from '../canvas/Canvas';

const PREVIEW_WIDTH = 820;
const PREVIEW_SCALE = 0.5;

// Computed styles compared to find the first difference a reader would see: colors, borders and
// corners on every side, type, spacing, layout and effects. The element's size (the height only
// for elements without elements inside) and an image's address are compared too (look()).
const SIDES = [ 'Top', 'Right', 'Bottom', 'Left' ];
const STYLE_KEYS = [
	'color', 'backgroundColor', 'backgroundImage', 'opacity', 'boxShadow', 'visibility',
	...SIDES.flatMap( ( side ) => [ `border${ side }Color`, `border${ side }Width`, `border${ side }Style`, `padding${ side }`, `margin${ side }` ] ),
	'borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius',
	'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight', 'letterSpacing', 'textTransform', 'textDecorationLine', 'textAlign',
	'display', 'flexDirection', 'flexWrap', 'justifyContent', 'alignItems', 'gap', 'gridTemplateColumns', 'float', 'objectFit', 'listStyleType',
];

/**
 * The elements of a rendered card, in document order.
 *
 * @param {Window} win Frame window.
 * @return {Array} Elements.
 */
function cardElements( win ) {
	const root = win && win.document ? win.document.getElementById( 'wprm-template-canvas-content' ) : null;
	return root ? Array.from( root.querySelectorAll( '*' ) ) : [];
}

/**
 * Signature of an element as a reader sees it.
 *
 * @param {Window} win Frame window.
 * @param {Element} element Element.
 * @return {string} Signature.
 */
function look( win, element ) {
	const style = win.getComputedStyle( element );
	const own = Array.from( element.childNodes ).filter( ( node ) => 3 === node.nodeType ).map( ( node ) => node.textContent.trim() ).join( ' ' );
	const box = element.getBoundingClientRect();
	// A container's height follows what is in it: a taller block further down makes every block
	// around it taller too, so only the blocks without blocks inside compare their height.
	const height = element.children.length ? '' : Math.round( box.height );
	return [ element.tagName, own, element.getAttribute( 'src' ) || '', Math.round( box.width ), height, ...STYLE_KEYS.map( ( key ) => style[ key ] ) ].join( '|' );
}

/**
 * Whether the two cards were rendered from different markup or CSS, seen or not.
 *
 * @param {Window} a First frame.
 * @param {Window} b Second frame.
 * @return {boolean} Whether they differ.
 */
export function sourceDiffers( a, b ) {
	try {
		const part = ( win, id, key ) => {
			const element = win.document.getElementById( id );
			return element ? element[ key ] : '';
		};
		return part( a, 'wprm-template-canvas-content', 'innerHTML' ) !== part( b, 'wprm-template-canvas-content', 'innerHTML' ) ||
			part( a, 'wprm-template-canvas-css', 'textContent' ) !== part( b, 'wprm-template-canvas-css', 'textContent' );
	} catch ( e ) {
		return true;
	}
}

/**
 * Offset from the top of the card of the first element that looks different in the two cards.
 *
 * @param {Window} a First frame.
 * @param {Window} b Second frame.
 * @return {number|null} Offset in the second frame, or null when they look the same.
 */
export function firstDifference( a, b ) {
	try {
		const left = cardElements( a );
		const right = cardElements( b );
		const count = Math.max( left.length, right.length );
		for ( let i = 0; i < count; i++ ) {
			if ( ! left[ i ] || ! right[ i ] ) {
				const element = right[ i ] || right[ right.length - 1 ];
				return element ? element.getBoundingClientRect().top + b.scrollY : null;
			}
			if ( look( a, left[ i ] ) !== look( b, right[ i ] ) ) {
				return right[ i ].getBoundingClientRect().top + b.scrollY;
			}
		}
	} catch ( e ) {
		// Cards that cannot be read open at the top.
	}
	return null;
}

/**
 * The two cards.
 *
 * @param {object} props { cards: [ { title, ...canvas props } x2 ], note }.
 * @return {JSX.Element} Cards.
 */
export default function Compare( { cards } ) {
	const wins = useRef( [ null, null ] );
	// Where the app itself scrolled each card to: the scroll event that follows is not a reader's.
	const expected = useRef( [ null, null ] );
	// The cards open at the first difference, and stay there while pictures and fonts come in and
	// the cards grow; once the reader scrolls, only the note follows and no card is moved again.
	const reader = useRef( false );
	const placing = useRef( null );
	const observers = useRef( [] );
	const [ changedAt, setChangedAt ] = useState( null );
	const [ looked, setLooked ] = useState( false );
	const [ hidden, setHidden ] = useState( false );

	const scrollBoth = ( to ) => {
		wins.current.forEach( ( win, index ) => {
			if ( win && Math.abs( win.scrollY - to ) >= 1 ) {
				expected.current[ index ] = to;
				win.scrollTo( 0, to );
			}
		} );
	};

	const placed = useCallback( () => {
		const [ a, b ] = wins.current;
		if ( ! a || ! b ) {
			return;
		}
		const top = firstDifference( a, b );
		// Never "the same" when the markup or CSS differs: the change may only show with another
		// recipe or at another width.
		setHidden( null === top && sourceDiffers( a, b ) );
		setLooked( true );
		setChangedAt( top );
		if ( ! reader.current && null !== top ) {
			// Both at the same place: no further than the shorter card can go.
			const end = Math.min( ...[ a, b ].map( ( win ) => win.document.documentElement.scrollHeight - win.innerHeight ) );
			scrollBoth( Math.max( 0, Math.min( top - 40, end ) ) );
		}
	}, [] );

	// Another look a moment after the last change: a card loaded or grew.
	const schedule = () => {
		clearTimeout( placing.current );
		placing.current = setTimeout( placed, 300 );
	};

	useEffect( () => () => {
		clearTimeout( placing.current );
		observers.current.forEach( ( observer ) => observer.disconnect() );
		observers.current = [];
		wins.current = [ null, null ];
	}, [] );

	// Scrolling one card scrolls the other.
	const follow = ( index ) => ( win ) => {
		const previous = wins.current[ index ];
		wins.current[ index ] = win;
		if ( previous !== win ) {
			win.addEventListener( 'scroll', () => {
				const mine = expected.current[ index ];
				const end = win.document.documentElement.scrollHeight - win.innerHeight;
				if ( null !== mine && ( Math.abs( win.scrollY - mine ) < 1 || ( mine > win.scrollY && win.scrollY >= end - 1 ) ) ) {
					// The app's own scroll arrived (as far as this card goes).
					expected.current[ index ] = null;
					return;
				}
				expected.current[ index ] = null;
				reader.current = true;
				const other = wins.current[ 1 - index ];
				if ( other && Math.abs( other.scrollY - win.scrollY ) >= 1 ) {
					expected.current[ 1 - index ] = win.scrollY;
					other.scrollTo( 0, win.scrollY );
				}
			}, { passive: true } );
			if ( win.ResizeObserver && win.document.body ) {
				const observer = new win.ResizeObserver( schedule );
				observer.observe( win.document.body );
				observers.current.push( observer );
			}
		}
		schedule();
	};

	return (
		<div className="wprm-te-compare">
			<div className="wprm-te-review-previews">
				{ cards.map( ( { title, ...canvas }, index ) => (
					<figure className="wprm-te-review-preview" key={ index }>
						<figcaption>{ title }</figcaption>
						<div className="wprm-te-review-preview-box">
							<div className="wprm-te-review-preview-scale" style={ { width: PREVIEW_WIDTH, transform: `scale(${ PREVIEW_SCALE })` } }>
								<Canvas { ...canvas } width={ PREVIEW_WIDTH } editable={ false } frameLabel={ title } onRendered={ follow( index ) } />
							</div>
						</div>
					</figure>
				) ) }
			</div>
			<p className="wprm-te-compare-note wprm-te-muted">
				{ looked && null !== changedAt && t( 'Both cards start at the first difference. Scroll either card: they move together.' ) }
				{ looked && null === changedAt && hidden && t( 'The difference is not visible with this recipe at this width. Scroll either card: they move together.' ) }
				{ looked && null === changedAt && ! hidden && t( 'The two cards look the same. Scroll either card: they move together.' ) }
			</p>
		</div>
	);
}
