import { createContext, useContext } from 'react';

/**
 * The open template for the editor's parts: { state, dispatch, content, doc, overview, opened,
 * apply( op, options ), change( content, options ), select( id ), sync, showCode( id ) }.
 */
const EditorContext = createContext( null );

export const useEditor = () => useContext( EditorContext );

export default EditorContext;
