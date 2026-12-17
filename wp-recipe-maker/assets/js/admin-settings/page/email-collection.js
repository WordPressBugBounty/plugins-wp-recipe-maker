/**
 * Email Collection on the Settings page: the notes the old page showed under its rows, through
 * the row extras (extras.js). The readiness note under the main switch and the note under a place
 * that cannot ask on this site, both while the row is on (also as an unsaved change), as before;
 * a place note does not repeat the upgrade chapter's own note (Brecht, round 5).
 */
import React from 'react';

import EmailCollectionReadiness, { EmailCollectionPlaceNote } from '../EmailCollectionReadiness';
import { addRowExtra } from './extras';

const Readiness = ( { value } ) => ( value ? <EmailCollectionReadiness /> : null );
// In the read-only chapter under "With an upgrade" the chapter's note says it needs Premium once.
const PlaceNote = ( { row, value, inUpgradeChapter } ) => ( value ? <EmailCollectionPlaceNote placeId={ row.place } omit={ inUpgradeChapter ? [ 'premium_required' ] : [] } /> : null );

addRowExtra( { id: 'email_collection_enabled' }, Readiness );
addRowExtra( { key: 'place' }, PlaceNote );
