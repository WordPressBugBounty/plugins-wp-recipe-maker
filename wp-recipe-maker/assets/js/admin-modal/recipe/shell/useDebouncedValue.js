import { useEffect, useRef, useState } from 'react';

/**
 * A value that follows another one after a pause, for work that must not run per
 * keystroke: rail counts, group membership, has-content rules
 * (docs/plans/archive/20.0.0-recipe-modal.md, risk 1).
 *
 * @param {*}     value     Live value.
 * @param {int}   delay     Pause in milliseconds.
 * @param {Array} flushKeys Values that, when they change, make the debounced value follow
 *                          at once (opening a recipe, imports, Undo and Redo).
 * @return {*} Debounced value.
 */
const useDebouncedValue = ( value, delay, flushKeys = [] ) => {
    const [ debounced, setDebounced ] = useState( value );
    const flushKey = JSON.stringify( flushKeys );
    const lastFlushKey = useRef( flushKey );

    useEffect( () => {
        if ( lastFlushKey.current !== flushKey ) {
            lastFlushKey.current = flushKey;
            setDebounced( value );
            return undefined;
        }

        const timer = setTimeout( () => setDebounced( value ), delay );
        return () => clearTimeout( timer );
    }, [ value, flushKey ] );

    // Follow at once in the same render, so nothing renders from a stale value after a flush.
    return lastFlushKey.current !== flushKey ? value : debounced;
};

export default useDebouncedValue;
