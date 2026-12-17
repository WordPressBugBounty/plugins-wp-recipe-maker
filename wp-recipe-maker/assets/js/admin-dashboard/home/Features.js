import React, { useMemo, useState } from 'react';

import { __wprm } from 'Shared/Translations';

const fill = ( text, values ) => text.replace( /%([a-z]+)%/g, ( match, key ) => ( values.hasOwnProperty( key ) ? values[ key ] : match ) );

/**
 * "What WP Recipe Maker can do" (mockup c5c2): every feature from the registry
 * (WPRM_Onboarding_Features), grouped by what someone wants, with its state on this site and
 * one action. Paid features the site does not have show their plan in grey and a demo link.
 *
 * @param {Object} props
 * @param {Object} props.features { groups: { id: name }, features: list }.
 * @return {JSX.Element}
 */
const Features = ( { features } ) => {
    const [ search, setSearch ] = useState( '' );
    const [ filter, setFilter ] = useState( 'all' );
    const [ hidePlans, setHidePlans ] = useState( false );
    // A paid plan that includes every feature: nothing to hide.
    const complete = !! ( features.plan && features.plan.complete && features.plan.name );

    const stateLabels = {
        on: __wprm( 'On' ),
        off: __wprm( 'Off' ),
        not_used: __wprm( 'Not used yet' ),
        in_use: __wprm( 'In use' ),
    };

    const shown = useMemo( () => {
        const words = search.trim().toLowerCase();
        return features.features.filter( ( feature ) => {
            if ( hidePlans && ! feature.hasPlan ) {
                return false;
            }
            if ( 'site' === filter && ! [ 'on', 'in_use' ].includes( feature.state ) ) {
                return false;
            }
            if ( 'unused' === filter && ! [ 'off', 'not_used' ].includes( feature.state ) ) {
                return false;
            }
            return ! words || `${ feature.name } ${ feature.description }`.toLowerCase().includes( words );
        } );
    }, [ features, search, filter, hidePlans ] );

    const filters = [
        { id: 'all', label: __wprm( 'Everything' ) },
        { id: 'site', label: __wprm( 'On this site' ) },
        { id: 'unused', label: __wprm( 'Not used yet' ) },
    ];

    return (
        <div className="wprm-home-features">
            <div className="wprm-home-features-tools">
                <input
                    type="search"
                    className="wprm-home-features-search"
                    placeholder={ __wprm( 'Find a feature' ) }
                    aria-label={ __wprm( 'Find a feature' ) }
                    value={ search }
                    onChange={ ( event ) => setSearch( event.target.value ) }
                />
                <div className="wprm-home-segmented" role="group" aria-label={ __wprm( 'Show' ) }>
                    {
                        filters.map( ( option ) => (
                            <button
                                key={ option.id }
                                type="button"
                                aria-pressed={ filter === option.id }
                                onClick={ () => setFilter( option.id ) }
                            >{ option.label }</button>
                        ) )
                    }
                </div>
                {
                    complete && features.plan.licensed
                    &&
                    <span className="wprm-home-features-plan wprm-home-muted">{ fill( __wprm( 'Your plan: %plan%. Everything here is included.' ), { plan: features.plan.name } ) }</span>
                }
                {
                    complete && ! features.plan.licensed && features.plan.activateUrl
                    &&
                    <a className="wprm-home-features-plan" href={ features.plan.activateUrl }>{ fill( __wprm( 'Activate your %plan% licence to get its updates' ), { plan: features.plan.name } ) }</a>
                }
                {
                    ! complete
                    &&
                    <label className="wprm-home-features-hide">
                        <input type="checkbox" checked={ hidePlans } onChange={ ( event ) => setHidePlans( event.target.checked ) } />
                        { __wprm( 'Hide what my plan does not include' ) }
                    </label>
                }
            </div>
            <div className="wprm-home-features-groups" aria-live="polite">
                {
                    0 === shown.length
                    &&
                    <p>{ __wprm( 'No feature matches.' ) }</p>
                }
                {
                    Object.keys( features.groups ).map( ( group ) => {
                        const rows = shown.filter( ( feature ) => group === feature.group );
                        if ( ! rows.length ) {
                            return null;
                        }
                        return (
                            <section key={ group } className="wprm-home-features-group" aria-labelledby={ `wprm-home-features-${ group }` }>
                                <h2 id={ `wprm-home-features-${ group }` }>{ features.groups[ group ] }</h2>
                                <ul className="wprm-home-card wprm-home-features-list">
                                    {
                                        rows.map( ( feature ) => (
                                            <li key={ feature.id }>
                                                <span className="wprm-home-feature-text">
                                                    <strong>{ feature.name }</strong>
                                                    <span>{ feature.description }</span>
                                                </span>
                                                <span className={ `wprm-home-pill wprm-home-pill-${ feature.hasPlan ? feature.state : 'plan' }` }>
                                                    { feature.hasPlan ? stateLabels[ feature.state ] : feature.planName }
                                                </span>
                                                <span className="wprm-home-feature-action">
                                                    {
                                                        feature.action
                                                        &&
                                                        <a
                                                            href={ feature.action.url }
                                                            target={ feature.action.external ? '_blank' : undefined }
                                                            rel={ feature.action.external ? 'noopener noreferrer' : undefined }
                                                        >
                                                            { feature.action.label }
                                                            <span className="screen-reader-text">: { feature.name }</span>
                                                        </a>
                                                    }
                                                </span>
                                            </li>
                                        ) )
                                    }
                                </ul>
                            </section>
                        );
                    } )
                }
            </div>
        </div>
    );
};
export default Features;
