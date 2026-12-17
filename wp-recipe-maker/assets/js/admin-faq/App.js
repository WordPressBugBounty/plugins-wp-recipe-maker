import React, { useEffect, useRef, useState } from 'react';

import { __wprm } from 'Shared/Translations';
import Faq from './Faq';
import TaskQuestions from './help/Answers';
import Aside from './help/Aside';
import AuthorsGuide from './help/AuthorsGuide';
import DocumentationSearch from './help/DocumentationSearch';
import RolloutNotice from './help/RolloutNotice';
import SiteCheck from './help/SiteCheck';
import WhatsNew from './help/WhatsNew';
import { help } from './help/shared';

import '../../css/admin/onboarding/app.scss';
import '../../css/admin/help/help.scss';

/**
 * Help (mockups s-help and s-check; "FAQ & Support" before 20.0.0, same address and access
 * setting). What you want to do, answered for this site; the site check for manage_options;
 * support and ways to learn.
 *
 * Views by address: (none) Help, #/whats-new "What's new", #/authors the guide for
 * the authors on this site. #/task/<id> opens Help on a task.
 *
 * @return {JSX.Element} Page.
 */
const parseRoute = () => {
    const parts = window.location.hash.replace( /^#\/?/, '' ).split( '/' ).filter( Boolean );
    if ( 'whats-new' === parts[0] || 'authors' === parts[0] ) {
        return { view: parts[0] };
    }
    if ( 'task' === parts[0] && parts[1] ) {
        return { view: 'help', task: parts[1] };
    }
    return { view: 'help' };
};

const App = () => {
    const data = help();
    const [ route, setRoute ] = useState( parseRoute );
    // "Include my site details": one choice for every button that opens the support form.
    const [ include, setInclude ] = useState( true );
    // The site details: one value for Copy for support, what is sent along and the form.
    // Check again updates it.
    const [ siteDetails, setSiteDetails ] = useState( data.siteDetails );
    const heading = useRef( null );

    useEffect( () => {
        const onHash = () => setRoute( parseRoute() );
        window.addEventListener( 'hashchange', onHash );
        return () => window.removeEventListener( 'hashchange', onHash );
    }, [] );

    // Back on Help from another view: focus on its heading.
    const previous = useRef( route.view );
    useEffect( () => {
        if ( 'help' === route.view && 'help' !== previous.current && heading.current ) {
            heading.current.focus();
        }
        previous.current = route.view;
    }, [ route.view ] );

    const go = ( event, hash ) => {
        if ( event ) {
            event.preventDefault();
        }
        if ( hash ) {
            window.location.hash = hash;
        } else {
            window.history.pushState( null, '', window.location.pathname + window.location.search );
            window.dispatchEvent( new HashChangeEvent( 'hashchange' ) );
        }
        window.scrollTo( 0, 0 );
    };

    // The guide's own page (admin.php?page=wprm_authors_guide) for someone who cannot open Help:
    // back to Home only when the person can open it.
    if ( 'authors' === data.view ) {
        const back = data.can && data.can.home ? { label: __wprm( 'Home' ), url: data.urls.home } : null;
        return <AuthorsGuide back={ back } />;
    }
    if ( 'whats-new' === route.view ) {
        return <WhatsNew onBack={ () => go( null, '' ) } />;
    }
    if ( 'authors' === route.view ) {
        return <AuthorsGuide onBack={ () => go( null, '' ) } />;
    }

    return (
        <div className="wprm-help">
            <div className="wprm-help-header">
                <h1 ref={ heading } tabIndex="-1">{ __wprm( 'Help' ) }</h1>
            </div>
            <RolloutNotice />
            <DocumentationSearch />
            <div className="wprm-help-columns">
                <div className="wprm-help-main">
                    <TaskQuestions task={ route.task } />
                    <Faq />
                    <SiteCheck details={ siteDetails } onDetails={ setSiteDetails } />
                </div>
                <Aside go={ go } details={ siteDetails } include={ include } setInclude={ setInclude } />
            </div>
        </div>
    );
};

export default App;
