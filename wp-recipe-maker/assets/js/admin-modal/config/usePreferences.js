import { useSyncExternalStore } from 'react';

import { getPreferences, subscribePreferences } from './preferences';

/**
 * The current recipe modal preferences, re-rendering when they change.
 *
 * @return {Object} Preferences.
 */
const usePreferences = () => useSyncExternalStore( subscribePreferences, getPreferences );

export default usePreferences;
