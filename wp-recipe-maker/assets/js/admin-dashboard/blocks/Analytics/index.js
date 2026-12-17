import React, { Component, Fragment } from 'react';

import '../../../../css/admin/dashboard/analytics.scss';

import { __wprm } from 'Shared/Translations';
import Api from 'Shared/Api';

import EnableAnalytics from './EnableAnalytics';
import Charts from './Charts';

export default class Analytics extends Component {
    constructor(props) {
        super(props);

        this.state = {
            analyticsEnabled: wprm_admin_dashboard.settings.analytics_enabled,
        }
    }

    render() {
        return (
            <section className="wprm-home-card wprm-home-analytics">
                <div className="wprm-home-card-header">
                    <h2>{ this.state.analyticsEnabled ? __wprm( 'This week' ) : __wprm( 'Analytics' ) }</h2>
                    { wprm_admin_dashboard.settings.reports_url &&
                        <a className="wprm-home-card-header-action" href={ wprm_admin_dashboard.settings.reports_url }>{ __wprm( 'View reports' ) }</a> }
                </div>
                {                
                    this.state.analyticsEnabled
                    ?
                    <Fragment>
                        <Charts />
                    </Fragment>
                    :
                    <EnableAnalytics
                        onEnable={() => {
                            // Save setting, and show the charts once it is saved (a failed save shows its own notice).
                            Api.settings.save({
                                analytics_enabled: true,
                            }).then( ( result ) => {
                                if ( result ) {
                                    this.setState({
                                        analyticsEnabled: true,
                                    });
                                }
                            } );
                        }}
                    />
                }
            </section>
        );
    }
}