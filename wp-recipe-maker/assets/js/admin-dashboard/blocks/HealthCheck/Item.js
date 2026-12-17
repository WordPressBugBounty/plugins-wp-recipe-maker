import React, { Component } from 'react';

export default class Item extends Component {
    constructor(props) {
        super(props);

        this.state = {
            open: false,
        }
    }

    render() {
        return (
            <div className="wprm-admin-dashboard-health-check-item">
                <button
                    type="button"
                    className="wprm-admin-dashboard-health-check-header"
                    aria-expanded={ this.state.open }
                    onClick={ () => {
                        this.setState({
                            open: ! this.state.open,
                        });
                    } }
                >
                    <span className={ 'dashicons dashicons-' + this.props.icon } aria-hidden="true" />
                    { this.props.header }
                    <span className={ 'dashicons dashicons-arrow-' + ( this.state.open ? 'up' : 'down' ) + '-alt2' } aria-hidden="true" />
                </button>
                {
                    this.state.open
                    &&
                    <div className="wprm-admin-dashboard-health-check-content">
                        { this.props.children }
                    </div>
                }
            </div>
        );
    }
}