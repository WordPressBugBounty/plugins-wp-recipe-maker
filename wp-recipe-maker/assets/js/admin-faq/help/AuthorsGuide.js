import React, { useEffect, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';
import { editorNames, fill, help, siteEditor } from './shared';

/**
 * "Guide for the authors on this site": a page an owner can send to the people who write
 * recipes, written for this site (its name, its editor) and for what an author may do. It is
 * inside Help (#/authors) for people who can open Help. Its own address
 * (admin.php?page=wprm_authors_guide, the one the owner copies) leads there, and shows the guide
 * on its own page for everyone else who may create recipes.
 *
 * @param {Object}   props
 * @param {Function} props.onBack Back to Help, when shown inside Help.
 * @param {Object}   props.back   On its own page: { label, url } of the way back, or null.
 * @return {JSX.Element}
 */
const AuthorsGuide = ( { onBack, back } ) => {
    const data = help();
    const heading = useRef( null );
    const [ copied, setCopied ] = useState( false );
    const editor = siteEditor();
    const site = data.site && data.site.name ? data.site.name : '';
    // The guide's own address: it works for everyone who may create recipes.
    const address = data.urls.authorsGuidePage || data.urls.authorsGuide;

    useEffect( () => {
        if ( heading.current ) {
            heading.current.focus();
        }
    }, [] );

    const copy = () => {
        if ( navigator.clipboard ) {
            navigator.clipboard.writeText( address ).then( () => setCopied( true ), () => setCopied( false ) );
        }
    };

    const where = {
        block: __wprm( 'In the post, add the WPRM Recipe block where the recipe goes, and choose Create new recipe.' ),
        classic: __wprm( 'In the post, click the WP Recipe Maker button in the toolbar where the recipe goes, and choose Create new recipe.' ),
        elementor: __wprm( 'Create the recipe on the Manage page, then add the WPRM Recipe widget in Elementor and search for its name.' ),
        divi: __wprm( 'Create the recipe on the Manage page, then add the WPRM Recipe module in Divi with the recipe’s ID.' ),
        other: __wprm( 'Create the recipe on the Manage page, then type [wprm-recipe id="123"] in the page with the recipe’s ID.' ),
    };

    return (
        <div className="wprm-help wprm-help-page">
            <div className="wprm-help-header">
                {
                    ( onBack || back )
                    &&
                    <div>
                        {
                            onBack
                            ? <button type="button" className="button-link" onClick={ onBack }>{ __wprm( 'Help' ) }</button>
                            : <a href={ back.url }>{ back.label }</a>
                        }
                        <span aria-hidden="true"> / </span>
                    </div>
                }
                <h1 ref={ heading } tabIndex="-1">{ site ? fill( __wprm( 'Writing recipes on %site%' ), { site } ) : __wprm( 'Writing recipes on this site' ) }</h1>
            </div>
            {
                data.can && data.can.owner
                &&
                <div className="wprm-help-share">
                    <span>{ __wprm( 'Send this page to the people who write recipes here. They need to be logged in.' ) }</span>
                    <code>{ address }</code>
                    <button type="button" className="button button-small" onClick={ copy }>{ copied ? __wprm( 'Copied' ) : __wprm( 'Copy the address' ) }</button>
                </div>
            }
            <div className="wprm-help-card wprm-help-card-pad wprm-help-article">
                <section>
                    <h2>{ __wprm( 'Write the recipe in its post' ) }</h2>
                    <p>{ fill( __wprm( 'This site uses %editor%.' ), { editor: editorNames()[ editor ] } ) } { where[ editor ] }</p>
                    <p>{ __wprm( 'Already have the recipe in a document or an email? Choose "Paste your recipe" at the top of the recipe editor: it is sorted into ingredients and steps for you.' ) }</p>
                </section>
                <section>
                    <h2>{ __wprm( 'The look is already set' ) }</h2>
                    <p>{ __wprm( 'Your recipe gets the site’s recipe template by itself, as the people who manage the site set it up. There is nothing to choose.' ) }</p>
                </section>
                <section>
                    <h2>{ __wprm( 'Before you publish' ) }</h2>
                    <ul>
                        <li>{ __wprm( 'The checks next to the recipe list what Google requires: fill those in. The recommended ones help too.' ) }</li>
                        <li>{ __wprm( 'A recipe only shows in a post. One that is saved but in no post is not seen by readers or Google.' ) }</li>
                        <li>
                            {
                                data.site && data.site.adjustableServings
                                ? __wprm( 'Use amounts and units in the ingredients (2 cups flour), so readers can adjust the servings.' )
                                : __wprm( 'Write each ingredient the same way: amount, unit, then the name (2 cups flour). The list is clear for readers, and the same ingredient is recognised in every recipe.' )
                            }
                        </li>
                    </ul>
                </section>
                <section>
                    <h2>{ __wprm( 'Questions' ) }</h2>
                    <p>{ __wprm( 'Ask the people who manage this site first: they know how it is set up. The documentation covers the rest.' ) }</p>
                    <p>
                        <a href="https://help.bootstrapped.ventures/docs/wp-recipe-maker/getting-started/creating-a-recipe/" target="_blank" rel="noopener noreferrer">{ __wprm( 'Creating a recipe' ) }</a>
                        { ' · ' }
                        <a href="https://bootstrapped.ventures/wp-recipe-maker/videos/" target="_blank" rel="noopener noreferrer">{ __wprm( 'Videos' ) }</a>
                    </p>
                </section>
            </div>
        </div>
    );
};

export default AuthorsGuide;
