import { createContext, useContext } from 'react';

/**
 * Everything the parts of the page share: the chapter map, values, actions and navigation.
 */
export const PageContext = createContext( null );

export const usePage = () => useContext( PageContext );
