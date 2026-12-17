import { createContext } from 'react';

/**
 * What rich text fields need for their "/" menu: { getCommands( fieldContext ), turnOnTool( id ) },
 * provided by the shell. Null outside the recipe editor, where fields have no menu.
 */
export const SlashCommandsContext = createContext( null );
