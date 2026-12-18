import React, { useEffect, useMemo, useRef, useState } from 'react';

import Api from 'Shared/Api';
import { __wprm } from 'Shared/Translations';
import Thumbnail from '../../template-editor/app/home/Thumbnail';
import SiteFrame from '../home/SiteFrame';
import Screen from './Screen';

const fill = ( text, values ) => text.replace( /%([a-z]+)%/g, ( match, key ) => ( values.hasOwnProperty( key ) ? values[ key ] : match ) );

// Tiles shown before "See all": two rows, as in the mockup. Own templates come first.
const FIRST = 4;

/**
 * The WPRM Kitchen examples after a new answer, without losing one that was shown: an example the
 * answer leaves out keeps its place as its picture, unless the site installed it in the meantime
 * (then it is among the templates). Examples new in the answer come after the ones shown.
 *
 * @param {Object} before    The examples shown ({ designs, kitchen }), or nothing yet.
 * @param {Object} after     The new answer.
 * @param {Array}  templates The site's templates in the newest answer.
 * @return {Object}
 */
const keepShown = ( before, after, templates ) => {
    if ( ! after || ! after.designs ) {
        return before;
    }
    const shown = before && before.designs ? before.designs : [];
    const installed = ( templates || [] ).filter( ( template ) => template.kitchenId ).map( ( template ) => String( template.kitchenId ) );
    const fresh = {};
    after.designs.forEach( ( design ) => {
        fresh[ String( design.templateId ) ] = design;
    } );
    const designs = [];
    shown.forEach( ( design ) => {
        const id = String( design.templateId );
        if ( fresh[ id ] ) {
            designs.push( fresh[ id ] );
            delete fresh[ id ];
        } else if ( design.image && ! installed.includes( id ) ) {
            designs.push( { ...design, reference: '', followsAccent: false } );
        }
    } );
    after.designs.forEach( ( design ) => {
        if ( fresh[ String( design.templateId ) ] ) {
            designs.push( design );
        }
    } );
    return { ...after, designs };
};

/**
 * Address of the preview: the person's draft with the look laid over it
 * (WPRM_Onboarding_Look::maybe_preview_post()), or after "Not now" their recipe in the example's
 * neutral post. Nothing is applied by showing it.
 *
 * @param {Object} data What GET look answered.
 * @param {Object} look { template, accent, buttons }.
 * @param {number} recipeId The person's recipe.
 * @return {string}
 */
const previewAddress = ( data, look, recipeId ) => {
    if ( data.postUrl ) {
        const url = new URL( data.postUrl, window.location.href );
        url.searchParams.set( 'wprm_look', '1' );
        url.searchParams.set( 'wprm_look_template', look.template );
        url.searchParams.set( 'wprm_look_accent', look.accent );
        url.searchParams.set( 'wprm_look_buttons', look.buttons ? '1' : '0' );
        url.searchParams.set( 'wprm_look_nonce', data.nonce );
        return url.toString();
    }
    const url = new URL( data.exampleUrl, window.location.href );
    url.searchParams.set( 'template', look.template );
    url.searchParams.set( 'accent', look.accent );
    url.searchParams.set( 'buttons', look.buttons ? '1' : '0' );
    url.searchParams.set( 'recipe', recipeId );
    return url.toString();
};

/**
 * Step 3 of the guided start: the look (mockup c3b). The person's own draft, as readers will see
 * it, with the templates, colours and top-of-post buttons laid over it. "Use this look" writes
 * template, site style and buttons in one publication; "Finish later" writes nothing.
 *
 * @param {Object}   props
 * @param {Object}   props.home        Home's data.
 * @param {number}   props.recipeId    The person's recipe.
 * @param {number}   props.postId      Its post, 0 after "Not now".
 * @param {Function} props.onDone      After "Use this look".
 * @param {Function} props.onLater     "Finish later".
 * @return {JSX.Element}
 */
const sameLook = ( a, b ) => !! a && !! b && a.template === b.template && ( a.accent || '' ) === ( b.accent || '' ) && !! a.buttons === !! b.buttons;

const Look = ( { home, recipeId, postId, onDone, onLater } ) => {
    const [ data, setData ] = useState( null );
    const [ look, setLook ] = useState( null );
    const [ kitchenPick, setKitchenPick ] = useState( null );
    const [ device, setDevice ] = useState( 'desktop' );
    const [ showAll, setShowAll ] = useState( false );
    const [ applying, setApplying ] = useState( false );
    const [ error, setError ] = useState( '' );
    const [ unsure, setUnsure ] = useState( false );
    // A WPRM Kitchen design being added to the site before it is used: its name.
    const [ adding, setAdding ] = useState( '' );
    // The look "Use this look" last sent, for "Look again".
    const lastTarget = useRef( null );
    // The newest data and look, for what runs after the connect window.
    const dataRef = useRef( data );
    dataRef.current = data;
    const lookRef = useRef( look );
    lookRef.current = look;

    useEffect( () => {
        Api.onboarding.getLook( postId ).then( ( answer ) => {
            if ( ! answer ) {
                setError( __wprm( 'The look step could not be loaded. Try again later from Home.' ) );
                return;
            }
            const current = answer.current || {};
            // The Template Editor's pictures borrow the address of a template of the site for a
            // WPRM Kitchen design (addressSlug()); Home has no list of templates of its own.
            if ( ! window.wprm_admin_template ) {
                window.wprm_admin_template = { templates: ( answer.templates || [] ).map( ( template ) => ( { slug: template.slug, type: 'recipe', premium: false } ) ) };
            }
            setData( answer );
            setLook( {
                template: current.template,
                // The colour the site has, or the template's own: nothing is picked for the person.
                accent: current.accent || '',
                buttons: true,
            } );
            // Kitchen's catalog, asked again when its copy is old: the designs drawn live with this
            // recipe. Without an answer the copy (or the shipped pictures) stays.
            Api.onboarding.getLookDesigns().then( ( kitchen ) => {
                if ( kitchen && kitchen.designs ) {
                    setData( ( before ) => ( before ? { ...before, kitchen: keepShown( before.kitchen, kitchen, before.templates ) } : before ) );
                }
            } );
        } );
    }, [ postId ] );

    // What "Use this look" writes and the preview shows. A template that does not follow the
    // Template Editor's accent keeps its own colours: the site's stored accent stays as it was.
    const effective = useMemo( () => {
        if ( ! data || ! look ) {
            return null;
        }
        const template = ( data.templates || [] ).find( ( option ) => option.slug === look.template );
        if ( template && false === template.followsAccent ) {
            return { ...look, accent: data.current && data.current.accent ? data.current.accent : '' };
        }
        return look;
    }, [ data, look ] );

    // A WPRM Kitchen design from the catalog copy is drawn live in the same frame: the preview
    // takes its reference ("kitchen:<templateId>"). "Use this look" stays for templates of the site.
    const livePick = useMemo( () => {
        const designs = data && data.kitchen && data.kitchen.designs ? data.kitchen.designs : [];
        const design = kitchenPick ? designs.find( ( option ) => option.slug === kitchenPick ) : null;
        return design && design.reference ? design : null;
    }, [ data, kitchenPick ] );
    const previewLook = useMemo( () => {
        if ( ! effective || ! livePick ) {
            return effective;
        }
        return {
            ...effective,
            template: livePick.reference,
            accent: livePick.followsAccent ? look.accent : ( data.current && data.current.accent ? data.current.accent : '' ),
        };
    }, [ effective, livePick, look, data ] );

    const src = useMemo( () => ( data && previewLook ? previewAddress( data, previewLook, recipeId ) : '' ), [ data, previewLook, recipeId ] );

    // Read the site's look back and say only what that reading shows. "before" is the site's
    // refusal message, false when the site did not answer, null when the person looks again.
    const readBack = ( before ) => {
        const target = lastTarget.current || effective;
        setApplying( true );
        setError( '' );
        setUnsure( false );
        Api.onboarding.getLook( postId ).then( ( fresh ) => {
            setApplying( false );
            const opening = null === before ? '' : `${ before ? before : __wprm( 'Your site did not answer.' ) } `;
            if ( fresh && sameLook( fresh.current, target ) ) {
                onDone( { changed: true, look: fresh.current } );
            } else if ( fresh && sameLook( fresh.current, dataRef.current.current ) ) {
                setError( `${ opening }${ __wprm( 'We looked again: the template, the colour and the buttons are as they were. Try again.' ) }` );
            } else if ( fresh ) {
                setError( `${ opening }${ __wprm( 'We looked again: the look was changed somewhere else in the meantime. Open this step again to see it.' ) }` );
            } else {
                setError( `${ opening }${ __wprm( 'Whether the look was applied could not be confirmed.' ) }` );
                setUnsure( true );
            }
        } );
    };

    // "Use this look" with a template of the site.
    const apply = ( target ) => {
        lastTarget.current = target;
        setApplying( true );
        setError( '' );
        setUnsure( false );
        let refusal = false;
        Api.onboarding.applyLook( target, dataRef.current.current, {
            onFailure: ( failure ) => {
                if ( failure && ( 'http' === failure.kind || 'logged-out' === failure.kind ) ) {
                    refusal = failure.serverMessage ? failure.serverMessage : __wprm( 'This did not go through.' );
                }
            },
        } ).then( ( answer ) => {
            if ( answer ) {
                setApplying( false );
                onDone( answer );
                return;
            }
            // A refusal can come after part of a write (a storage error whose recovery is not
            // confirmed), and no answer says nothing at all: read the look back either way.
            readBack( refusal );
        } );
    };

    const use = () => {
        if ( applying || kitchenPick ) {
            return;
        }
        apply( effective );
    };

    // "Use this look" with a WPRM Kitchen design on a connected site: the design is added to the
    // site's templates now (not when it was only looked at), then used like any template of the
    // site, with the colour and buttons chosen here. Adding writes nothing else.
    const useDesign = ( design ) => {
        setApplying( true );
        setAdding( design.name );
        setError( '' );
        setUnsure( false );
        let failure = null;
        Api.onboarding.installLookDesign( design.templateId, {
            onFailure: ( description ) => {
                failure = description;
            },
        } ).then( ( answer ) => {
            setAdding( '' );
            if ( ! answer || ! answer.slug ) {
                setApplying( false );
                const reason = failure && failure.serverMessage ? `${ failure.serverMessage } ` : '';
                setError( `${ reason }${ fill( __wprm( '%name% was not added to your site, and nothing changed. Try again.' ), { name: design.name } ) }` );
                return;
            }
            const before = dataRef.current;
            const templates = answer.templates || before.templates;
            const installed = templates.find( ( template ) => template.slug === answer.slug );
            const chosen = lookRef.current;
            const target = {
                template: answer.slug,
                accent: installed && false === installed.followsAccent ? ( before.current && before.current.accent ? before.current.accent : '' ) : chosen.accent,
                buttons: chosen.buttons,
            };
            // From now on it is a template of the site, picked, and no longer a WPRM Kitchen example.
            if ( window.wprm_admin_template && window.wprm_admin_template.templates && ! window.wprm_admin_template.templates.find( ( template ) => template.slug === answer.slug ) ) {
                window.wprm_admin_template.templates.push( { slug: answer.slug, type: 'recipe', premium: false } );
            }
            setData( ( was ) => ( {
                ...was,
                templates,
                kitchen: was.kitchen ? {
                    ...was.kitchen,
                    designs: ( was.kitchen.designs || [] ).filter( ( option ) => String( option.templateId ) !== String( design.templateId ) ),
                    kitchen: { ...( was.kitchen.kitchen || {} ), connected: true },
                } : was.kitchen,
            } ) );
            setKitchenPick( null );
            setLook( ( was ) => ( { ...was, template: answer.slug, accent: target.accent } ) );
            apply( target );
        } );
    };

    // Not connected: "Connect to WPRM Kitchen" in a window over this step. Once connected the step
    // goes on by itself to adding and using the design, as the note above the button says.
    const connectFor = ( design ) => {
        if ( ! window.WPRM_Modal ) {
            return;
        }
        setError( '' );
        window.WPRM_Modal.open( 'kitchen-connect', {
            designName: design.name,
            entryPoint: 'onboarding',
            onConnected: () => {
                setData( ( was ) => ( was && was.kitchen ? { ...was, kitchen: { ...was.kitchen, kitchen: { ...( was.kitchen.kitchen || {} ), connected: true } } } : was ) );
                useDesign( design );
            },
        } );
    };

    const finishLater = (
        <button type="button" className="button-link" onClick={ onLater }>{ __wprm( 'Finish later' ) }</button>
    );

    if ( ! data || ! look ) {
        return (
            <Screen label={ __wprm( 'Choose the look' ) } step={ 3 } skipped={ postId ? [] : [ 2 ] } ready={ error ? 'failed' : 'loading' } right={ finishLater }>
                <div className="wprm-home-screen-loading">
                    <h1>{ __wprm( 'Choose the look' ) }</h1>
                    { error ? <p className="wprm-home-error" role="alert">{ error }</p> : <p>{ __wprm( 'Loading…' ) }</p> }
                </div>
            </Screen>
        );
    }

    const templates = data.templates || [];
    const designs = data.kitchen && data.kitchen.designs ? data.kitchen.designs : [];
    const kitchen = data.kitchen ? data.kitchen.kitchen : {};
    let listed = showAll ? templates : templates.slice( 0, FIRST );
    if ( ! showAll && look.template && ! listed.find( ( template ) => template.slug === look.template ) ) {
        // The chosen template always stays in view.
        const chosen = templates.find( ( template ) => template.slug === look.template );
        if ( chosen ) {
            listed = [ ...listed.slice( 0, FIRST - 1 ), chosen ];
        }
    }
    const listedDesigns = showAll ? designs : designs.slice( 0, Math.max( 0, FIRST - listed.length ) );
    const tileCount = templates.length + designs.length;
    const pickedDesign = kitchenPick ? designs.find( ( design ) => design.slug === kitchenPick ) : null;
    const colors = data.colors && data.colors.colors ? data.colors.colors : [];
    const pickedTemplate = templates.find( ( template ) => template.slug === look.template );
    // A design drawn live gets the colours when it follows the accent; a picture gets none.
    const followsAccent = pickedDesign ? !! ( livePick && livePick.followsAccent ) : ( ! pickedTemplate || false !== pickedTemplate.followsAccent );
    const showColors = followsAccent && ( ! pickedDesign || livePick );

    // The main button: a template of the site is used; a WPRM Kitchen design drawn live is added
    // and used (after connecting, when the site is not connected); one shown as a picture only
    // (WPRM Kitchen did not answer) cannot be added now.
    let mainLabel = __wprm( 'Use this look' );
    let mainAction = use;
    let mainDisabled = applying;
    let kitchenNote = '';
    if ( pickedDesign && ! livePick ) {
        mainDisabled = true;
        kitchenNote = fill( __wprm( '%name% is a free template from WPRM Kitchen. It cannot be added right now, because WPRM Kitchen did not answer. Try again later.' ), { name: pickedDesign.name } );
    } else if ( pickedDesign && ! kitchen.connected ) {
        mainLabel = __wprm( 'Connect to WPRM Kitchen' );
        mainAction = () => connectFor( pickedDesign );
        kitchenNote = fill( __wprm( '%name% is a free template from WPRM Kitchen. To use it, connect this site to WPRM Kitchen once. %name% is then added to your site and used right away, with your choices here.' ), { name: pickedDesign.name } );
    } else if ( pickedDesign ) {
        mainAction = () => useDesign( pickedDesign );
        kitchenNote = fill( __wprm( '%name% is a free template from WPRM Kitchen. Using it adds it to your site\'s templates.' ), { name: pickedDesign.name } );
    }
    let mainText = mainLabel;
    if ( adding ) {
        mainText = fill( __wprm( 'Adding %name%…' ), { name: adding } );
    } else if ( applying ) {
        mainText = __wprm( 'Working…' );
    }

    return (
        <Screen label={ __wprm( 'Choose the look' ) } step={ 3 } skipped={ postId ? [] : [ 2 ] } ready="ready" right={ finishLater }>
            <div className="wprm-home-look">
                <div className="wprm-home-look-preview">
                    <div className="wprm-home-look-preview-bar">
                        <div className="wprm-home-eyebrow">
                            {
                                pickedDesign
                                ? ( livePick ? __wprm( 'An example from WPRM Kitchen, with your recipe' ) : __wprm( 'An example from WPRM Kitchen' ) )
                                : ( data.postUrl ? __wprm( 'Your draft, as readers will see it' ) : __wprm( 'Your recipe in a post' ) )
                            }
                        </div>
                        {
                            ( ! pickedDesign || livePick )
                            &&
                            <div className="wprm-home-segmented" role="group" aria-label={ __wprm( 'Screen size' ) }>
                                <button type="button" aria-pressed={ 'desktop' === device } onClick={ () => setDevice( 'desktop' ) }>{ __wprm( 'Desktop' ) }</button>
                                <button type="button" aria-pressed={ 'phone' === device } onClick={ () => setDevice( 'phone' ) }>{ __wprm( 'Phone' ) }</button>
                            </div>
                        }
                    </div>
                    {
                        pickedDesign && ! livePick
                        ?
                        <div className="wprm-home-look-kitchen">
                            <p className="wprm-home-muted">{ fill( __wprm( 'A picture of %name% with a recipe of WPRM Kitchen, not your own.' ), { name: pickedDesign.name } ) }</p>
                            <img src={ pickedDesign.image } alt={ fill( __wprm( 'The %name% template' ), { name: pickedDesign.name } ) } />
                        </div>
                        :
                        <div className={ `wprm-home-look-frame wprm-home-look-frame-${ device }` }>
                            <SiteFrame
                                key={ device }
                                src={ src }
                                address={ data.postUrl ? data.postUrl.replace( /^https?:\/\//, '' ) : home.site.host }
                                title={ livePick ? fill( __wprm( 'Preview of your post with %name% from WPRM Kitchen' ), { name: livePick.name } ) : __wprm( 'Preview of your post with this look' ) }
                                width={ 'phone' === device ? 390 : 1100 }
                                height={ 'phone' === device ? 780 : 900 }
                            />
                        </div>
                    }
                </div>
                <div className="wprm-home-look-panel">
                    <div className="wprm-home-look-panel-body">
                        <h1>{ __wprm( 'Choose the look' ) }</h1>
                        <p className="wprm-home-muted">{ __wprm( 'Shown with your own recipe. Nothing here is final.' ) }</p>

                        <fieldset className="wprm-home-look-group">
                            <legend>{ __wprm( 'Template' ) }</legend>
                            <div className="wprm-home-look-templates">
                                {
                                    listed.map( ( template ) => {
                                        const picked = ! kitchenPick && template.slug === look.template;
                                        return (
                                            <label key={ template.slug } className={ `wprm-home-look-template${ picked ? ' wprm-home-look-template-picked' : '' }` }>
                                                <input
                                                    type="radio"
                                                    name="wprm-home-look-template"
                                                    className="screen-reader-text"
                                                    checked={ picked }
                                                    onChange={ () => {
                                                        setKitchenPick( null );
                                                        setLook( { ...look, template: template.slug } );
                                                    } }
                                                />
                                                <Thumbnail template={ template } place="recipe:food" recipeId={ recipeId } />
                                                <span>{ template.name }</span>
                                            </label>
                                        );
                                    } )
                                }
                                {
                                    listedDesigns.map( ( design ) => (
                                        <label key={ design.slug } className={ `wprm-home-look-template${ kitchenPick === design.slug ? ' wprm-home-look-template-picked' : '' }` }>
                                            <input
                                                type="radio"
                                                name="wprm-home-look-template"
                                                className="screen-reader-text"
                                                checked={ kitchenPick === design.slug }
                                                onChange={ () => setKitchenPick( design.slug ) }
                                            />
                                            <span className="wprm-home-look-kitchen-thumb">
                                                {
                                                    design.reference
                                                    ? <Thumbnail template={ { slug: design.reference, name: design.name, revision: design.release } } place="recipe:food" recipeId={ recipeId } fallback={ design.image } />
                                                    : <img src={ design.image } alt="" />
                                                }
                                            </span>
                                            <span className="wprm-home-look-template-name">
                                                <span>{ design.name }</span>
                                                <span className="wprm-home-pill wprm-home-pill-plan">{ __wprm( 'WPRM Kitchen' ) }</span>
                                            </span>
                                        </label>
                                    ) )
                                }
                            </div>
                            {
                                tileCount > FIRST
                                &&
                                <button type="button" className="button-link" aria-expanded={ showAll } onClick={ () => setShowAll( ! showAll ) }>
                                    { showAll ? __wprm( 'Show fewer' ) : fill( __wprm( 'See all %count% templates' ), { count: tileCount } ) }
                                </button>
                            }
                        </fieldset>

                        {
                            ! pickedDesign && ! followsAccent
                            &&
                            <fieldset className="wprm-home-look-group">
                                <legend>{ __wprm( 'Colour' ) }</legend>
                                <p className="wprm-home-muted wprm-home-look-own-colors">{ fill( __wprm( '%name% keeps its own colours. You can change them in the Template Editor.' ), { name: pickedTemplate.name } ) }</p>
                            </fieldset>
                        }
                        {
                            showColors
                            &&
                            <fieldset className="wprm-home-look-group">
                                <legend>{ __wprm( 'Colour' ) }</legend>
                                <div className="wprm-home-muted">{ data.colors && data.colors.fromTheme ? __wprm( 'From your theme' ) : __wprm( 'Your theme has no colours we can use. Some to choose from:' ) }</div>
                                <div className="wprm-home-look-colors">
                                    {
                                        colors.map( ( color ) => (
                                            <label key={ color.color } className="wprm-home-look-color" title={ color.name || color.color }>
                                                <input
                                                    type="radio"
                                                    name="wprm-home-look-color"
                                                    checked={ look.accent === color.color }
                                                    onChange={ () => setLook( { ...look, accent: color.color } ) }
                                                />
                                                <span style={ { background: color.color } } aria-hidden="true" />
                                                <span className="screen-reader-text">{ color.name || color.color }</span>
                                            </label>
                                        ) )
                                    }
                                    <label className="wprm-home-look-color-own">
                                        <input
                                            type="radio"
                                            name="wprm-home-look-color"
                                            checked={ '' === look.accent }
                                            onChange={ () => setLook( { ...look, accent: '' } ) }
                                        />
                                        { __wprm( 'The template\'s own' ) }
                                    </label>
                                </div>
                            </fieldset>
                        }

                        <fieldset className="wprm-home-look-group">
                            <legend>{ __wprm( 'At the top of the post' ) }</legend>
                            <label className="wprm-home-look-tick">
                                <input
                                    type="checkbox"
                                    checked={ look.buttons }
                                    onChange={ ( event ) => setLook( { ...look, buttons: event.target.checked } ) }
                                />
                                { data.buttonsLabel || __wprm( '"Jump to Recipe" and "Print Recipe" buttons' ) }
                            </label>
                            <p className="wprm-home-muted">{ __wprm( 'Added to every post with a recipe. You do not place them yourself.' ) }</p>
                        </fieldset>

                    </div>
                    <div className="wprm-home-look-footer">
                        { error && <p className="wprm-home-error" role="alert">{ error }</p> }
                        {
                            unsure
                            &&
                            <p><button type="button" className="button" onClick={ () => readBack( null ) } disabled={ applying }>{ __wprm( 'Look again' ) }</button></p>
                        }
                        {
                            kitchenNote
                            &&
                            <p className="wprm-home-look-kitchen-note">{ kitchenNote }</p>
                        }
                        <button type="button" className="button button-primary button-hero" onClick={ mainAction } disabled={ mainDisabled }>
                            { mainText }
                        </button>
                        <span className="wprm-home-muted">{ __wprm( 'Change it any time under Template Editor.' ) }</span>
                    </div>
                </div>
            </div>
        </Screen>
    );
};
export default Look;
