/**
 * Properties of layout elements (container, column container, column) for the inspector, and
 * the source operations that change them: classes for choices, prefixed CSS variables in the
 * style attribute for free values. The property descriptions are in elements.js and
 * layout-surface.js, which read blocks.json.
 */
import Elements from './elements';

const prefixFor = ( layout ) => `--wprm-layout-${ layout }-`;

/**
 * The node in the shape the property descriptions read: class names and unprefixed style
 * declarations.
 *
 * @param {object} node Layout node.
 * @return {object} { id, classes, style }.
 */
function asElement( node ) {
	const prefix = prefixFor( node.layout );
	return {
		id: `wprm-layout-${ node.layout }`,
		classes: ( node.classes || [] ).map( ( entry ) => entry.name ),
		style: ( node.style || [] )
			.filter( ( declaration ) => declaration.property && declaration.property.startsWith( prefix ) )
			.map( ( declaration ) => `${ declaration.property.slice( prefix.length ) }: ${ String( declaration.value ).trim() }` ),
	};
}

/**
 * Properties of a layout node, in order, with values.
 *
 * @param {object} node Layout node.
 * @return {Array} Properties.
 */
export function layoutProperties( node ) {
	return Object.values( Elements.getProperties( asElement( node ) ) );
}

/**
 * Operations that set one property of a layout node.
 *
 * @param {object} node Layout node.
 * @param {string} id Property id.
 * @param {string} value New value.
 * @return {Array} Operations (empty when nothing changes).
 */
export function layoutChangeOps( node, id, value ) {
	const element = asElement( node );
	const property = Elements.getProperties( element )[ id ];
	if ( ! property ) {
		return [];
	}
	const ops = [];
	if ( property.classesToValue ) {
		const before = property.valueToClasses( property.value ).filter( ( name ) => element.classes.includes( name ) );
		// A hand-written class of this property that valueToClasses would not write back.
		const known = property.options ? Object.keys( property.options ).flatMap( ( option ) => property.valueToClasses( option ) ) : [];
		const stale = element.classes.filter( ( name ) => known.includes( name ) && ! before.includes( name ) );
		const after = property.valueToClasses( value );
		for ( const name of [ ...before, ...stale ] ) {
			if ( ! after.includes( name ) ) {
				ops.push( { type: 'removeClass', id: node.id, className: name } );
			}
		}
		for ( const name of after ) {
			if ( ! element.classes.includes( name ) ) {
				ops.push( { type: 'addClass', id: node.id, className: name } );
			}
		}
		return ops;
	}
	if ( property.valueToStyle ) {
		// The variable the front-end CSS reads: border-radius writes --wprm-layout-<element>-radius.
		const variable = prefixFor( node.layout ) + ( property.styleKey || id );
		const style = property.valueToStyle( value );
		if ( style.length ) {
			const written = style[ 0 ].slice( style[ 0 ].indexOf( ':' ) + 1 ).trim();
			ops.push( { type: 'setStyle', id: node.id, property: variable, value: written } );
		} else if ( ( node.style || [] ).some( ( declaration ) => declaration.property === variable ) ) {
			ops.push( { type: 'removeStyle', id: node.id, property: variable } );
		}
	}
	return ops;
}
