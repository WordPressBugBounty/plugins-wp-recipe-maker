window.WPRecipeMaker = typeof window.WPRecipeMaker === 'undefined' ? {} : window.WPRecipeMaker;

/**
 * Put a stand-in at window.WPRecipeMaker[ name ] for a feature the split bundle loads later.
 *
 * Each method of the stand-in loads the feature and then calls the same method of the real object, which the
 * feature's file puts in its place. Calls keep their order and the promise resolves with what the real method
 * returned. Nothing changes when the real object is already there.
 *
 * @param {string}   name     Key on window.WPRecipeMaker.
 * @param {Function} load     Loads the feature, resolves once its file ran.
 * @param {string[]} methods  Methods to forward.
 * @param {Object}   options  props: extra properties of the stand-in. fallback( method, args ): answer when the
 *                            feature could not be loaded.
 * @return {Object} The stand-in, or the real object when it was already there.
 */
export const createStandIn = ( name, load, methods, options = {} ) => {
	const existing = window.WPRecipeMaker[ name ];
	if ( existing && ! existing.isStandIn ) {
		return existing;
	}

	const standIn = { ...( options.props || {} ), isStandIn: true };

	methods.forEach( ( method ) => {
		standIn[ method ] = ( ...args ) => load().then( () => {
			const real = window.WPRecipeMaker[ name ];

			if ( real && real !== standIn && 'function' === typeof real[ method ] ) {
				return real[ method ]( ...args );
			}

			return options.fallback ? options.fallback( method, args ) : undefined;
		} );
	} );

	window.WPRecipeMaker[ name ] = standIn;
	return standIn;
};
