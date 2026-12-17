import React, { useCallback, useEffect, useRef, useState } from 'react';
import { previewRoundup } from './preview-api';
import RequestFailureInline from 'Shared/RequestFailureInline';
import { __wprm } from 'Shared/Translations';

export default function Preview( { item, listTemplate, onClose } ) {
    const list = Array.isArray( item );
    const hasShortcodes = list && item.some( row => row?.type === 'text' && /\[[\w-]+(?:\s|\])/.test( row.data?.text ) );
    const title = list ? __wprm( 'Roundup list preview' ) : __wprm( 'Roundup item preview' );
    const [ device, setDevice ] = useState( 'desktop' );
    const [ document, setDocument ] = useState( '' );
    const [ contentSize, setContentSize ] = useState( '680px' );
    const [ status, setStatus ] = useState( 'loading' );
    const [ failure, setFailure ] = useState( null );
    const [ previewTemplate, setPreviewTemplate ] = useState( '' );
    const [ actualTemplate, setActualTemplate ] = useState( null );
    const [ templates, setTemplates ] = useState( [] );
    const [ skipped, setSkipped ] = useState( 0 );
    const [ attempt, setAttempt ] = useState( 0 );
    const back = useRef();
    const frame = useRef();
    const sizeFrame = useCallback( () => {
        const element = frame.current;
        const doc = element && element.contentDocument;
        if ( ! doc || ! doc.body ) { return; }
        if ( device === 'phone' ) { element.style.width = '390px'; return; }

        // Resolve rem/em, CSS variables and calculations using frontend styles, not wp-admin's.
        // Start from the available space so relative widths do not depend on the last measurement.
        element.style.width = '100%';
        const probe = doc.createElement( 'div' );
        probe.style.cssText = 'all:initial;display:block;position:absolute;visibility:hidden;width:0;height:0;padding:0;border:0;margin:0;';
        probe.style.fontSize = doc.defaultView.getComputedStyle( doc.body ).fontSize;
        probe.style.minWidth = contentSize;
        doc.body.appendChild( probe );
        const width = probe.getBoundingClientRect().width;
        probe.remove();
        // Missing, invalid or unresolved CSS values measure zero and use the content-width fallback.
        element.style.width = `${ ( Number.isFinite( width ) && width > 0 ? width : 680 ) + 40 }px`;
    }, [ device, contentSize ] );
    useEffect( () => {
        if ( ! frame.current ) { return; }
        sizeFrame();
        const observer = new ResizeObserver( sizeFrame );
        observer.observe( frame.current.parentElement );
        return () => observer.disconnect();
    }, [ document, sizeFrame ] );
    useEffect( () => { back.current.focus(); }, [] );
    useEffect( () => {
        let active = true;
        let timer;
        setStatus( 'loading' );
        setDocument( '' );
        setFailure( null );
        // A failed request is shown in this panel's own status, next to its Try again button,
        // instead of the shared notice opening over it.
        let requestFailure = null;
        const requestOptions = { onFailure: description => { requestFailure = description; } };
        const timeout = new Promise( ( resolve, reject ) => { timer = setTimeout( () => reject( new Error( 'timeout' ) ), 25000 ); } );
        Promise.race( [ Promise.resolve().then( () => previewRoundup( item, listTemplate, previewTemplate, requestOptions ) ), timeout ] ).then( result => {
            if ( ! active ) { return; }
            if ( ! result || typeof result.document !== 'string' ) { throw new Error( 'preview' ); }
            setActualTemplate( result.actual_template || null );
            setTemplates( result.templates || [] );
            setSkipped( result.skipped || 0 );
            setContentSize( typeof result.content_size === 'string' ? result.content_size : '680px' );
            setDocument( result.empty ? '' : result.document );
            setStatus( result.empty ? 'empty' : 'ready' );
        } ).catch( () => { if ( active ) { setFailure( requestFailure ); setStatus( 'error' ); } } ).finally( () => clearTimeout( timer ) );
        return () => { active = false; clearTimeout( timer ); };
    }, [ attempt, previewTemplate ] );

    const escape = event => {
        if ( event.key === 'Escape' ) { event.preventDefault(); event.stopPropagation(); onClose(); }
    };
    const sourceLabel = actualTemplate && ( actualTemplate.source === 'list' ? __wprm( 'List template' ) : actualTemplate.source === 'item' ? __wprm( 'Item template' ) : __wprm( 'Site default' ) );
    return <section className="wprm-roundup-preview" aria-label={ title } onKeyDownCapture={ escape }>
        <div className="wprm-roundup-preview-toolbar">
            <button ref={ back } type="button" className="button button-compact" onClick={ onClose }>{ __wprm( 'Back to editing' ) }</button>
            <div role="group" aria-label={ __wprm( 'Preview width' ) }>
                { [ 'desktop', 'phone' ].map( width => <button key={ width } type="button" className="button button-compact" aria-pressed={ device === width } onClick={ () => setDevice( width ) }>{ width === 'desktop' ? __wprm( 'Desktop' ) : __wprm( 'Phone' ) }</button> ) }
            </div>
            { actualTemplate && <label className="wprm-roundup-preview-template">
                <span id="wprm-roundup-preview-template-label">{ __wprm( 'Preview template' ) }</span>
                <select aria-labelledby="wprm-roundup-preview-template-label" value={ previewTemplate } onChange={ event => setPreviewTemplate( event.target.value ) }>
                    <option value="">{ `${actualTemplate.name} (${sourceLabel})` }</option>
                    { templates.filter( template => template.slug !== actualTemplate.slug ).map( template => <option key={ template.slug } value={ template.slug }>{ template.name }</option> ) }
                </select>
            </label> }
            { status === 'error' && <button type="button" className="button button-compact" onClick={ () => setAttempt( attempt + 1 ) }>{ __wprm( 'Try again' ) }</button> }
        </div>
        { previewTemplate && actualTemplate && <p className="wprm-roundup-preview-template-notice" role="note">{ list ? __wprm( 'Preview only. This does not change the list template.' ) : __wprm( 'Preview only. This item will use %s.' ).replace( '%s', actualTemplate.name ) }</p> }
        <div role="status" className="wprm-roundup-preview-status">
            { status === 'ready' && skipped > 0 && <div>{ __wprm( 'Missing or invalid items were skipped in this preview.' ) }</div> }
            { status === 'ready' && hasShortcodes && <div>{ __wprm( 'Shortcodes in text blocks appear as plain text in this preview.' ) }</div> }
            { status === 'loading' && __wprm( 'Loading preview…' ) }
            { status === 'error' && <RequestFailureInline
                as="span"
                failure={ failure }
                lead={ __wprm( 'The preview could not be loaded: %reason%' ) }
                fallback={ __wprm( 'The preview could not be loaded. Please try again.' ) }
            /> }
            { status === 'empty' && ( Array.isArray( item )
                ? __wprm( 'There are no items to preview. Check that the items are published and a roundup template is available.' )
                : __wprm( 'This item produces no output. Check that it is published and a roundup template is available.' ) ) }
        </div>
        { document && <div className={ `wprm-roundup-preview-frame wprm-roundup-preview-frame-${ device }` }>
            <iframe ref={ frame } title={ title } srcDoc={ document } sandbox="allow-same-origin" onLoad={ event => {
                sizeFrame();
                // Keep navigation inside the editor and support Escape even while the frame has focus.
                const frameDocument = event.currentTarget.contentDocument;
                if ( frameDocument ) {
                    frameDocument.addEventListener( 'keydown', escape, true );
                    frameDocument.addEventListener( 'click', event => {
                        if ( event.target.closest( 'a' ) ) { event.preventDefault(); }
                    }, true );
                }
            } } />
        </div> }
    </section>;
}
