import React, { useEffect, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';
import SiteFrame from '../home/SiteFrame';
import Screen from './Screen';
import { guardExample } from 'Shared/exampleGuard';

const FRAME = 'wprm-home-example-frame';

/**
 * "Look around with an example first" (mockup c6a): the plugin's demo recipe in an example post in
 * the site's theme. The real editor opens on it, and its changes show in the post. Nothing is
 * written on the site: the editor's Save goes to this screen (args.example), the guard refuses
 * every other request that could write, and the example post is drawn from what this screen
 * sends (WPRM_Onboarding_Example). Closing throws it away.
 *
 * @param {Object}   props
 * @param {Object}   props.home    Home's data.
 * @param {Function} props.onStart "Start my own recipe".
 * @param {Function} props.onClose Close the example.
 * @return {JSX.Element}
 */
const Example = ( { home, onStart, onClose } ) => {
    const form = useRef( null );
    const [ recipe, setRecipe ] = useState( null );
    const [ template, setTemplate ] = useState( '' );
    const [ choosing, setChoosing ] = useState( false );

    // Whether the example's editor is open: it closes with this screen, on every way out (Close,
    // Back, another route), so its in-memory session ends with it (admin-modal/config/storage.js).
    const editorOpen = useRef( false );

    // Guard while the example is open, also while its editor is.
    useEffect( () => {
        const stop = guardExample();

        return () => {
            if ( editorOpen.current && window.WPRM_Modal && window.WPRM_Modal.close ) {
                editorOpen.current = false;
                window.WPRM_Modal.close();
            }
            stop();
        };
    }, [] );

    // Draw the example post again with the changed recipe or template.
    useEffect( () => {
        if ( form.current && ( recipe || template ) ) {
            form.current.submit();
        }
    }, [ recipe, template ] );

    const action = template ? `${ home.exampleUrl }&template=${ encodeURIComponent( template ) }` : home.exampleUrl;

    const edit = () => {
        editorOpen.current = true;
        window.WPRM_Modal.open( 'recipe', {
            recipe: recipe ? { ...home.example, ...recipe } : home.example,
            example: {
                onSave: ( saved ) => setRecipe( saved ),
            },
            closeCallback: () => {
                editorOpen.current = false;
            },
        } );
    };

    // The editor closes when this screen goes (see above).
    const close = () => onClose();

    return (
        <Screen
            label={ __wprm( 'Example recipe post' ) }
            right={
                <>
                    <span className="wprm-home-pill wprm-home-pill-example">{ __wprm( 'Example · nothing is saved on your site' ) }</span>
                    <button type="button" className="button-link" onClick={ close }>{ __wprm( 'Close the example' ) }</button>
                </>
            }
        >
            <div className="wprm-home-example">
                <div className="wprm-home-example-preview">
                    <form ref={ form } method="post" action={ action } target={ FRAME } hidden>
                        <input type="hidden" name="wprm_example_recipe" value={ recipe ? JSON.stringify( recipe ) : '' } />
                    </form>
                    <SiteFrame
                        name={ FRAME }
                        src={ home.exampleUrl }
                        address={ __wprm( 'Example post' ) }
                        title={ __wprm( 'Example recipe post on your site' ) }
                        width={ 1100 }
                        height={ 1400 }
                    />
                </div>
                <div className="wprm-home-example-panel">
                    <h1>{ __wprm( 'An example recipe post' ) }</h1>
                    <p>{ __wprm( 'The post is the story. The recipe card sits inside it. Try the buttons: "Jump to Recipe" really jumps.' ) }</p>
                    <button type="button" className="wprm-home-example-action" onClick={ edit }>
                        <span className="wprm-home-choice-icon wprm-home-choice-icon-write" aria-hidden="true" />
                        <span>
                            <strong>{ __wprm( 'Edit the example recipe' ) }</strong>
                            <span>{ __wprm( 'Change "1 tsp salt" to "2 tsp", save, and see it here.' ) }</span>
                        </span>
                    </button>
                    <button type="button" className="wprm-home-example-action" aria-expanded={ choosing } onClick={ () => setChoosing( ! choosing ) }>
                        <span className="wprm-home-choice-icon wprm-home-choice-icon-look" aria-hidden="true" />
                        <span>
                            <strong>{ __wprm( 'Try another template' ) }</strong>
                            <span>{ __wprm( 'The same recipe in every template.' ) }</span>
                        </span>
                    </button>
                    {
                        choosing
                        &&
                        <div className="wprm-home-example-templates" role="group" aria-label={ __wprm( 'Templates' ) }>
                            {
                                home.exampleTemplates.map( ( option ) => (
                                    <button
                                        key={ option.slug }
                                        type="button"
                                        className="button button-compact"
                                        aria-pressed={ template === option.slug }
                                        onClick={ () => setTemplate( option.slug ) }
                                    >{ option.name }</button>
                                ) )
                            }
                        </div>
                    }
                    <button type="button" className="button button-primary button-hero" onClick={ () => {
                        if ( window.WPRM_Modal && window.WPRM_Modal.close ) {
                            window.WPRM_Modal.close();
                        }
                        onStart();
                    } }>{ __wprm( 'Start my own recipe' ) }</button>
                    <p className="wprm-home-muted">{ __wprm( 'Closing this throws the example away. No recipe, post or image is added to your site.' ) }</p>
                </div>
            </div>
        </Screen>
    );
};
export default Example;
