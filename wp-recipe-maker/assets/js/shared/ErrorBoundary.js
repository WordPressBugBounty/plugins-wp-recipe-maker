import React, { Component } from 'react';

import CrashNotice from './CrashNotice';

/**
 * Catches a crash in part of the interface (not a failed request: those resolve to false, see
 * RequestFailure.js) and shows CrashNotice in its place.
 *
 * @param {Object}   props
 * @param {string}   props.module   Which part of the interface, for the report.
 * @param {string}   props.title    Optional title instead of "This part of the page stopped working".
 * @param {string}   props.message  Optional text instead of "Reloading the page usually helps.".
 * @param {Function} props.workNote Optional: called after the crashed part is gone, returns the sentence
 *                                  about its unsaved work, or nothing when that can't be known.
 */
export default class ErrorBoundary extends Component {

    constructor(props) {
        super(props);

        this.state = {
            hasError: false,
            error: false,
            info: false,
            workNote: '',
        }
    }

    static getDerivedStateFromError( error ) {
        return { hasError: true, error };
    }

    componentDidCatch(error, info) {
        // The crashed part has unmounted by now, so it has had its chance to back up its work.
        let workNote = '';
        try {
            workNote = 'function' === typeof this.props.workNote ? this.props.workNote() || '' : '';
        } catch ( e ) {
            workNote = '';
        }

        this.setState({
            error,
            info,
            workNote,
        });
    }

    render() {
        if ( ! this.state.hasError ) {
            return this.props.children;
        }

        return (
            <CrashNotice
                error={ this.state.error }
                componentStack={ this.state.info ? this.state.info.componentStack : '' }
                module={ this.props.module }
                title={ this.props.title }
                message={ this.props.message }
                workNote={ this.state.workNote }
            />
        );
    }
}
