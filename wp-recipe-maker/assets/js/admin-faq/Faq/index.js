import React from 'react';
import { __wprm } from 'Shared/Translations';

import Advanced from './Advanced';
import GettingStarted from './GettingStarted';
import Troubleshooting from './Troubleshooting';
import { help } from '../help/shared';
import Accordion from '../General/Accordion';

const QuickTips = () => (
    <ul>
        <li>{ __wprm( 'Use the TAB key while entering ingredients or instructions to jump from field to field and create new lines.' ) }</li>
        <li>{ __wprm( 'While you write the summary, instructions or notes, the text toolbar under the recipe name has bold, lists, timers, temperatures and quick characters like ½ and °. Type / in the text for more characters.' ) }</li>
        <li>{ __wprm( 'When adding equipment or ingredient names, the editor suggests names you used before. Click one to keep things consistent.' ) }</li>
        {
            // Manage and the site's recipe index: for the people who use all of Help.
            help().full
            &&
            <>
                <li>{ __wprm( 'The Bulk Edit column on the Manage page changes many rows at once, and the columns at the top of that page can be turned on and off.' ) }</li>
                <li>{ __wprm( 'Give visitors an easy way to find recipes by course, cuisine, ingredient or calories by combining WP Recipe Maker with' ) } <a href="https://demo.wprecipemaker.com/recipe-index/" target="_blank" rel="noopener noreferrer">{ __wprm( 'WP Ultimate Post Grid' ) }</a>.</li>
            </>
        }
    </ul>
);

const Introduction = () => (
    <div className="wprm-faq-video-embed">
        <iframe
            src="https://www.loom.com/embed/9f268e92cc064be9a45580a46fc84084"
            title={ __wprm( 'Introduction to WP Recipe Maker video' ) }
            allow="fullscreen"
            allowFullScreen
        ></iframe>
    </div>
);

const Faq = () => (
    <section id="wprm-admin-faq-container" className="wprm-help-card-pad">
        <h2>{ __wprm( 'Getting started' ) }</h2>
        <GettingStarted />
        { help().full && <>
            <h2>{ __wprm( 'Advanced features' ) }</h2>
            <Advanced />
        </> }
        <h2>{ __wprm( 'Troubleshooting' ) }</h2>
        <Troubleshooting />
        <h2>{ __wprm( 'Tips and tutorials' ) }</h2>
        <Accordion items={ [
            { header: __wprm( 'Quick tips' ), content: <QuickTips /> },
            { header: __wprm( 'Introduction to WP Recipe Maker video' ), content: <Introduction /> },
        ] } />
    </section>
);

export default Faq;
