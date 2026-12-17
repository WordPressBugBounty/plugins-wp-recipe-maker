import React, { Component, Fragment } from 'react';

import '../../../css/admin/modal/taxonomy.scss';

import { __wprm } from 'Shared/Translations';
import { formatText } from 'Shared/placeholders';
import Api from 'Shared/Api';
import DialogContents from 'Modal/general/DialogContents';
import { confirmDialog } from 'Modal/general/Dialog';
import { FormField, FormFailure, focusFirstField, focusAfterFailure, toKey, toKeyWithHyphens, keyFromName } from 'Modal/general/DialogForm';

// The site keeps "wprm_" and the key, at most 32 characters for a taxonomy (register_taxonomy()).
const KEY_PREFIX = 'wprm_';
const KEY_MAX_LENGTH = 32 - KEY_PREFIX.length;

// Keys of the site's own taxonomies, without the prefix: always there, so they can't be used. With
// the keys it keeps for recipes, ingredients, units, equipment and the glossary, which the Manage
// page doesn't list as taxonomies.
const RESERVED_KEYS = [ 'recipe', 'course', 'cuisine', 'suitablefordiet', 'keyword', 'ingredient', 'ingredient_unit', 'equipment', 'glossary_term' ];

const listedTaxonomies = () => ( window.wprm_admin_manage && window.wprm_admin_manage.taxonomies ? window.wprm_admin_manage.taxonomies : {} );

/**
 * Whether a key belongs to one of the site's own taxonomies.
 *
 * @param {string} key Without the prefix.
 * @return {boolean}
 */
const isReserved = ( key ) => {
    if ( RESERVED_KEYS.includes( key ) ) {
        return true;
    }

    const listed = listedTaxonomies()[ `${ KEY_PREFIX }${ key }` ];
    return !! ( listed && listed.default );
};

/**
 * The name of a custom taxonomy that had this key when the page was loaded, or ''. Only a hint:
 * it may have been deleted since (the Manage page doesn't reload this list), so the site's answer
 * to the save decides.
 *
 * @param {string} key Without the prefix.
 * @return {string}
 */
const listedWithKey = ( key ) => {
    const listed = listedTaxonomies()[ `${ KEY_PREFIX }${ key }` ];
    return listed ? `${ listed.name || listed.singular_name || `${ KEY_PREFIX }${ key }` }` : '';
};

/**
 * A URL slug as the window sends it: as typed, without dashes at its start or end.
 *
 * @param {string} slug What is in the field.
 * @return {string}
 */
const cleanSlug = ( slug ) => toKey( slug, true ).replace( /^-+|-+$/g, '' );

/**
 * A recipe taxonomy (Manage > Your Custom Fields > Recipe Taxonomies), in the recipe editor's
 * dialog frame: a new one (Premium) or the names, order and archive pages of one the site has.
 *
 * args:
 * - taxonomy      The taxonomy to edit, as the Manage page lists it: { key (without wprm_),
 *                 singular_name, name, order, archive, slug, default }. Without it, a new one.
 * - saveCallback( taxonomy ) Called after a save, before the window closes.
 */
export default class Taxonomy extends Component {
    static dialogFrame = true;

    constructor(props) {
        super(props);

        const editing = props.args.hasOwnProperty( 'taxonomy' ) && !! props.args.taxonomy;
        const source = editing ? props.args.taxonomy : {};
        const taxonomy = {
            key: source.key ? `${ source.key }` : '',
            singular_name: source.singular_name ? `${ source.singular_name }` : '',
            name: source.name ? `${ source.name }` : '',
            order: source.order ? `${ source.order }` : '',
            archive: !! source.archive,
            // The site uses the key when there is no slug of its own.
            slug: source.slug && source.slug !== source.key ? `${ source.slug }` : '',
        };

        this.state = {
            editing,
            taxonomy,
            originalTaxonomy: { ...taxonomy },
            // The URL slug as the site has it. Sent and shown as it is until the slug itself is
            // changed: cleaning it up (like review--archive to review-archive) would move the
            // taxonomy's archive pages.
            storedSlug: taxonomy.slug,
            // The key follows the singular name until it's typed in itself.
            keyTyped: false,
            saving: false,
            // null: nothing failed. false: failed without details. Otherwise the failure.
            failure: null,
            // { message, field } for what has to be changed before saving.
            invalid: null,
        };

        this.saved = false;
        this.form = React.createRef();
        this.saveButton = React.createRef();

        this.submit = this.submit.bind(this);
        this.allowCloseModal = this.allowCloseModal.bind(this);
    }

    componentDidMount() {
        this.focusTimer = focusFirstField( () => this.form.current );
    }

    componentWillUnmount() {
        this.unmounted = true;
        clearTimeout( this.focusTimer );
    }

    change( fields ) {
        this.setState( ( state ) => ( {
            taxonomy: { ...state.taxonomy, ...fields },
            failure: null,
            // A problem goes once its field changes.
            invalid: state.invalid && Object.keys( fields ).includes( state.invalid.field ) ? null : state.invalid,
        } ) );
    }

    changesMade() {
        return JSON.stringify( this.state.taxonomy ) !== JSON.stringify( this.state.originalTaxonomy );
    }

    /**
     * Whether leaving the page would lose something, for App.js's question before leaving.
     *
     * @return {boolean}
     */
    hasUnsavedChanges() {
        return ! this.saved && ( this.state.saving || this.changesMade() );
    }

    /**
     * Called by App.js before the window closes: never while saving, and only after asking when
     * changes would be lost.
     *
     * @return {boolean|Promise<boolean>}
     */
    allowCloseModal() {
        if ( this.state.saving ) {
            return false;
        }

        if ( this.saved || ! this.changesMade() ) {
            return true;
        }

        return confirmDialog( { message: __wprm( 'Are you sure you want to close without saving changes?' ) } );
    }

    /**
     * What has to change before saving, or null.
     *
     * @return {Object|null} { message, field }
     */
    validate() {
        const { taxonomy, editing } = this.state;

        if ( ! taxonomy.singular_name.trim() ) {
            return { message: __wprm( 'Type a singular name, like “Course”.' ), field: 'singular_name' };
        }
        if ( ! taxonomy.name.trim() ) {
            return { message: __wprm( 'Type a plural name, like “Courses”.' ), field: 'name' };
        }
        if ( ! editing ) {
            if ( ! taxonomy.key ) {
                return { message: __wprm( 'Type a key, with lowercase letters, numbers, underscores or hyphens.' ), field: 'key' };
            }
            if ( isReserved( taxonomy.key ) ) {
                return { message: formatText( __wprm( 'The site has a taxonomy with the key %key% already. Try another one.' ), { key: `${ KEY_PREFIX }${ taxonomy.key }` } ), field: 'key' };
            }
        }
        if ( '' !== taxonomy.order.trim() && ! /^-?\d+$/.test( taxonomy.order.trim() ) ) {
            return { message: __wprm( 'The order is a whole number, like 10.' ), field: 'order' };
        }

        return null;
    }

    /**
     * The URL slug to send: the stored one while it wasn't changed, otherwise the typed one cleaned up.
     *
     * @return {string}
     */
    slugToSave() {
        const { taxonomy, storedSlug, editing } = this.state;

        if ( editing && taxonomy.slug === storedSlug ) {
            return storedSlug;
        }

        return cleanSlug( taxonomy.slug );
    }

    submit( event ) {
        if ( event ) {
            event.preventDefault();
        }

        if ( this.state.saving || ! this.changesMade() ) {
            return;
        }

        const invalid = this.validate();
        if ( invalid ) {
            this.setState( { invalid, failure: null }, () => focusAfterFailure( { container: this.form.current, field: invalid.field } ) );
            return;
        }

        const { taxonomy, editing } = this.state;
        const saved = {
            key: taxonomy.key,
            singular_name: taxonomy.singular_name.trim(),
            name: taxonomy.name.trim(),
            order: '' === taxonomy.order.trim() ? 0 : parseInt( taxonomy.order, 10 ),
            archive: taxonomy.archive,
            // Empty: the site uses the key.
            slug: this.slugToSave(),
        };
        let failure = false;

        this.focusBeforeSave = document.activeElement;
        this.setState( { saving: true, failure: null, invalid: null } );

        Api.customTaxonomy.save( editing, saved, { onFailure: ( description ) => { failure = description; } } ).then( ( result ) => {
            if ( this.unmounted ) {
                return;
            }

            if ( ! result ) {
                // The site answers false for a new taxonomy whose key is taken.
                const taken = ! failure && ! editing && false === result;
                this.setState( {
                    saving: false,
                    failure: taken ? null : ( failure || false ),
                    invalid: taken ? { message: __wprm( 'The site has a taxonomy with this key already. Try another one.' ), field: 'key' } : null,
                }, () => focusAfterFailure( { container: this.form.current, field: taken ? 'key' : false, before: this.focusBeforeSave, fallback: this.saveButton.current } ) );
                return;
            }

            this.saved = true;

            if ( 'function' === typeof this.props.args.saveCallback ) {
                // The row as the caller gave it (like `default` for the site's own taxonomies), with
                // what was saved and the slug the site uses: the key when no slug of its own is set.
                this.props.args.saveCallback( {
                    ...( editing ? this.props.args.taxonomy : {} ),
                    ...saved,
                    slug: saved.slug || saved.key,
                } );
            }

            this.setState( { saving: false }, () => this.props.maybeCloseModal() );
        } );
    }

    render() {
        const { taxonomy, originalTaxonomy, editing, saving, failure, invalid } = this.state;
        const id = this.props.titleId || 'wprm-admin-modal-taxonomy';
        const fieldError = ( field ) => invalid && invalid.field === field ? true : undefined;
        const key = taxonomy.key || keyFromName( taxonomy.singular_name );
        // Said while typing, before Save is tried. A key of the site's own taxonomies can't be
        // used; one a custom taxonomy had when the page loaded is only a warning (the save decides).
        const keyReserved = ! editing && !! taxonomy.key && isReserved( taxonomy.key );
        const keyListedBy = ! editing && !! taxonomy.key && ! keyReserved ? listedWithKey( taxonomy.key ) : '';
        const slug = this.slugToSave() || key;

        let title = __wprm( 'New taxonomy' );
        if ( editing ) {
            const name = originalTaxonomy.name.trim() || originalTaxonomy.singular_name.trim();
            title = name ? formatText( __wprm( 'Edit “%name%”' ), { name } ) : __wprm( 'Edit taxonomy' );
        }

        // Where an archive page is, with pretty permalinks: the site's permalink base (home URL
        // and the front of its permalink structure, like /blog/), the slug and a term.
        const archiveBase = window.wprm_admin && window.wprm_admin.taxonomy_archive_base ? `${ window.wprm_admin.taxonomy_archive_base }` : '';
        const archiveTrailingSlash = window.wprm_admin && window.wprm_admin.permalinks ? /\/$/.test( `${ window.wprm_admin.permalinks }` ) : true;

        return (
            <DialogContents
                titleId={ this.props.titleId }
                title={ title }
                onClose={ this.props.maybeCloseModal }
                busy={ saving }
                footer={
                    <Fragment>
                        <FormFailure invalid={ invalid } failure={ failure } onRetry={ () => this.submit() } />
                        <button type="button" className="button" onClick={ this.props.maybeCloseModal } disabled={ saving }>
                            { __wprm( 'Cancel' ) }
                        </button>
                        <button
                            ref={ this.saveButton }
                            type="submit"
                            form={ `${ id }-form` }
                            className="button button-primary"
                            disabled={ ! this.changesMade() || saving }
                        >
                            { saving ? __wprm( 'Saving…' ) : __wprm( 'Save' ) }
                        </button>
                    </Fragment>
                }
            >
                <form
                    ref={ this.form }
                    id={ `${ id }-form` }
                    className="wprm-dialog-form wprm-admin-modal-taxonomy-form"
                    onSubmit={ this.submit }
                    noValidate
                    // Nothing changes while the taxonomy is being saved.
                    inert={ saving ? '' : undefined }
                >
                    {
                        ! editing
                        &&
                        <p className="wprm-dialog-form-intro">{ __wprm( 'A new way to group your recipes, like courses or cuisines. Its terms are added in the recipe editor.' ) }</p>
                    }
                    <div className="wprm-dialog-form-fields">
                        <FormField
                            id={ `${ id }-singular_name` }
                            label={ __wprm( 'Singular name' ) }
                            hint={ editing ? <Fragment>{ __wprm( 'Key:' ) } <code>{ `${ KEY_PREFIX }${ taxonomy.key }` }</code></Fragment> : null }
                        >
                            { ( describedBy ) => (
                                <input
                                    id={ `${ id }-singular_name` }
                                    data-field="singular_name"
                                    type="text"
                                    placeholder={ __wprm( 'Like “Course”' ) }
                                    aria-invalid={ fieldError( 'singular_name' ) }
                                    aria-describedby={ describedBy }
                                    value={ taxonomy.singular_name }
                                    onChange={ ( event ) => {
                                        const singular_name = event.target.value;
                                        this.change( editing || this.state.keyTyped ? { singular_name } : { singular_name, key: keyFromName( singular_name ).substring( 0, KEY_MAX_LENGTH ) } );
                                    } }
                                />
                            ) }
                        </FormField>
                        <FormField id={ `${ id }-name` } label={ __wprm( 'Plural name' ) }>
                            { ( describedBy ) => (
                                <input
                                    id={ `${ id }-name` }
                                    data-field="name"
                                    type="text"
                                    placeholder={ __wprm( 'Like “Courses”' ) }
                                    aria-invalid={ fieldError( 'name' ) }
                                    aria-describedby={ describedBy }
                                    value={ taxonomy.name }
                                    onChange={ ( event ) => this.change( { name: event.target.value } ) }
                                />
                            ) }
                        </FormField>
                        {
                            ! editing
                            &&
                            <FormField
                                id={ `${ id }-key` }
                                label={ __wprm( 'Key' ) }
                                hint={
                                    `${
                                        keyReserved
                                        ? formatText( __wprm( 'The site has a taxonomy with the key %key% already. Try another one.' ), { key: `${ KEY_PREFIX }${ taxonomy.key }` } )
                                        : (
                                            keyListedBy
                                            ? formatText( __wprm( 'The taxonomy “%name%” had this key when this page was loaded. Saving checks whether it’s still in use.' ), { name: keyListedBy } )
                                            : __wprm( 'For shortcodes and templates. It can’t be changed later.' )
                                        )
                                    } ${ __wprm( 'Lowercase letters, numbers, underscores (_) and hyphens (-).' ) }`
                                }
                                hintIsError={ keyReserved }
                                wide
                            >
                                { ( describedBy ) => (
                                    <span className="wprm-dialog-form-prefixed">
                                        <span aria-hidden="true">{ KEY_PREFIX }</span>
                                        <input
                                            id={ `${ id }-key` }
                                            data-field="key"
                                            type="text"
                                            className="wprm-dialog-form-mono"
                                            spellCheck={ false }
                                            maxLength={ KEY_MAX_LENGTH }
                                            placeholder="course"
                                            aria-invalid={ fieldError( 'key' ) || ( keyReserved ? true : undefined ) }
                                            aria-describedby={ describedBy }
                                            value={ taxonomy.key }
                                            onChange={ ( event ) => {
                                                // Hyphens are kept as typed; the key suggested from the name uses underscores.
                                                const typed = toKeyWithHyphens( event.target.value ).substring( 0, KEY_MAX_LENGTH );
                                                this.setState( { keyTyped: '' !== typed } );
                                                this.change( { key: typed } );
                                            } }
                                        />
                                    </span>
                                ) }
                            </FormField>
                        }
                        <FormField
                            id={ `${ id }-order` }
                            label={ __wprm( 'Order' ) }
                            hint={ __wprm( 'Lower numbers come first in the recipe editor and on the Manage page.' ) }
                        >
                            { ( describedBy ) => (
                                <input
                                    id={ `${ id }-order` }
                                    data-field="order"
                                    type="text"
                                    inputMode="numeric"
                                    placeholder="0"
                                    aria-invalid={ fieldError( 'order' ) }
                                    aria-describedby={ describedBy }
                                    value={ taxonomy.order }
                                    onChange={ ( event ) => this.change( { order: event.target.value } ) }
                                />
                            ) }
                        </FormField>
                    </div>
                    <div className="wprm-admin-modal-taxonomy-archive">
                        <label className="wprm-dialog-form-switch">
                            <span className="wprm-recipe-editor-switch">
                                <input
                                    type="checkbox"
                                    role="switch"
                                    data-field="archive"
                                    checked={ taxonomy.archive }
                                    aria-labelledby={ `${ id }-archive-label` }
                                    aria-describedby={ `${ id }-archive-text` }
                                    onChange={ ( event ) => this.change( { archive: event.target.checked } ) }
                                />
                                <span className="wprm-recipe-editor-switch-track" aria-hidden="true"></span>
                            </span>
                            <span className="wprm-dialog-form-switch-text">
                                <strong id={ `${ id }-archive-label` }>{ __wprm( 'Archive pages' ) }</strong>
                                <span id={ `${ id }-archive-text` }>{ __wprm( 'A public page for each term, listing its recipes.' ) }</span>
                            </span>
                        </label>
                        {
                            taxonomy.archive
                            &&
                            <div className="wprm-dialog-form-nested">
                                <FormField
                                    id={ `${ id }-slug` }
                                    label={ __wprm( 'URL slug' ) }
                                    hint={
                                        archiveBase && slug
                                        ? <Fragment>{ __wprm( 'Like' ) } <code>{ `${ archiveBase }${ slug }/${ __wprm( 'term' ) }${ archiveTrailingSlash ? '/' : '' }` }</code></Fragment>
                                        : __wprm( 'Empty: the key is used.' )
                                    }
                                >
                                    { ( describedBy ) => (
                                        <input
                                            id={ `${ id }-slug` }
                                            data-field="slug"
                                            type="text"
                                            className="wprm-dialog-form-mono"
                                            spellCheck={ false }
                                            placeholder={ key || 'course' }
                                            aria-describedby={ describedBy }
                                            value={ taxonomy.slug }
                                            onChange={ ( event ) => this.change( { slug: toKey( event.target.value, true ) } ) }
                                        />
                                    ) }
                                </FormField>
                            </div>
                        }
                    </div>
                </form>
            </DialogContents>
        );
    }
}
