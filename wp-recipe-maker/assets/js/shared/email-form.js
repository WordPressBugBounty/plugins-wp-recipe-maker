import { __wprm } from './Translations';
import '../../css/public/email-collection.scss';

let sequence = 0;
const element = ( tag, className, text ) => {
    const node = document.createElement( tag );
    if ( className ) node.className = className;
    if ( text ) node.textContent = text;
    return node;
};

export const safeEmailLink = ( value, allowEmail = false ) => {
    try {
        const url = new URL( value );
        return ( [ 'https:', 'http:' ].includes( url.protocol ) || ( allowEmail && 'mailto:' === url.protocol ) ) && ! url.username && ! url.password ? url.href : '';
    } catch ( error ) { return ''; }
};

// A single DOM renderer is used by the public prompt and the inert admin preview.
// Reader-facing copy is deliberately never interpreted as HTML.
// A place the reader starts (kind "request", like "Email me this recipe") has a
// newsletter checkbox that is never ticked in advance, no skip button, and a
// confirmation shown after sending (showDone).
export function createEmailForm( model, callbacks = {} ) {
    const copy = model.copy || {};
    const request = 'request' === model.kind;
    const appearance = model.appearance || {};
    const uid = `wprm-email-form-${ ++sequence }`;
    const root = element( 'div', 'wprm-email-form' );
    root.dataset.preset = appearance.preset || 'minimal';
    root.dataset.spacing = appearance.spacing || 'comfortable';
    root.dataset.corners = appearance.corners || 'rounded';
    root.dataset.border = appearance.border || 'thin';
    root.dataset.shadow = appearance.shadow || 'none';
    Object.entries( appearance.colors || {} ).forEach( ( [ key, value ] ) => {
        if ( /^[a-z_]+$/.test( key ) && /^#[a-f0-9]{3}([a-f0-9]{3})?$/i.test( value ) ) {
            root.style.setProperty( `--wprm-email-${ key.replace( /_/g, '-' ) }`, value );
        }
    } );
    [ 'heading', 'body' ].forEach( type => {
        const font = appearance.fonts && appearance.fonts[ type ];
        if ( font && font.family ) root.style.setProperty( `--wprm-email-font-${ type }`, font.family );
    } );
    if ( appearance.font_face_css ) {
        const fonts = element( 'style' );
        fonts.textContent = appearance.font_face_css;
        root.appendChild( fonts );
    }

    const close = element( 'button', 'wprm-email-close', '×' );
    close.type = 'button';
    close.setAttribute( 'aria-label', request ? __wprm( 'Close' ) : __wprm( 'Close signup form' ) );
    close.addEventListener( 'click', () => callbacks.onClose && callbacks.onClose() );
    root.appendChild( close );
    const heading = element( 'h2', 'wprm-email-heading', copy.heading );
    heading.id = `${ uid }-heading`;
    const description = element( 'p', 'wprm-email-description', copy.description );
    description.id = `${ uid }-description`;
    root.append( heading, description );

    const form = element( 'form', 'wprm-email-fields' );
    const label = element( 'label', 'wprm-email-label', copy.email_label );
    label.htmlFor = `${ uid }-email`;
    const email = element( 'input', 'wprm-email-input' );
    email.id = label.htmlFor;
    email.name = 'email';
    email.type = 'email';
    email.autocomplete = 'email';
    email.required = true;
    email.maxLength = 254;
    email.placeholder = copy.email_placeholder || '';
    email.autocapitalize = 'none';
    email.spellcheck = false;
    const trap = element( 'div', 'wprm-email-honeypot' );
    trap.setAttribute( 'aria-hidden', 'true' );
    const websiteLabel = element( 'label', '', __wprm( 'Leave this field empty' ) );
    const website = element( 'input' );
    website.name = 'website';
    website.tabIndex = -1;
    website.autocomplete = 'off';
    websiteLabel.appendChild( website );
    trap.appendChild( websiteLabel );
    const status = element( 'p', 'wprm-email-status' );
    status.id = `${ uid }-status`;
    status.setAttribute( 'role', 'status' );
    status.setAttribute( 'aria-live', 'polite' );
    email.setAttribute( 'aria-describedby', status.id );
    const submit = element( 'button', 'wprm-email-submit', copy.submit_label );
    submit.type = 'submit';
    const skip = element( 'button', 'wprm-email-skip', copy.skip_label );
    skip.type = 'button';
    skip.addEventListener( 'click', () => callbacks.onSkip && callbacks.onSkip() );
    // The checkbox label is the consent statement; the box always starts unticked.
    const consent = element( 'label', 'wprm-email-consent' );
    const subscribe = element( 'input' );
    subscribe.type = 'checkbox';
    subscribe.name = 'subscribe';
    subscribe.checked = false;
    consent.append( subscribe, element( 'span', '', copy.checkbox_label ) );
    if ( request ) form.append( label, email, consent, trap, status, submit );
    else form.append( label, email, trap, status, submit, skip );
    form.addEventListener( 'submit', event => {
        event.preventDefault();
        if ( callbacks.onSubmit ) callbacks.onSubmit( request ? { email: email.value, website: website.value, subscribe: subscribe.checked } : { email: email.value, website: website.value } );
    } );
    root.appendChild( form );
    // Optional short notice, then one compact row of links that wraps on narrow screens.
    const footer = element( 'div', 'wprm-email-privacy' );
    if ( copy.privacy_notice ) {
        footer.appendChild( element( 'p', 'wprm-email-notice', copy.privacy_notice ) );
    }
    const links = element( 'p', 'wprm-email-links' );
    const addLink = ( className, text, href ) => {
        const link = element( 'a', className, text );
        link.href = href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.appendChild( element( 'span', 'wprm-email-sr-only', ` (${ __wprm( 'opens in a new tab' ) })` ) );
        links.appendChild( link );
    };
    const privacyUrl = safeEmailLink( copy.privacy_url );
    if ( privacyUrl ) {
        addLink( 'wprm-email-privacy-link', copy.privacy_label || __wprm( 'Privacy policy' ), privacyUrl );
    }
    const contact = copy.withdrawal_contact;
    const contactUrl = contact ? safeEmailLink( contact.href, true ) : '';
    if ( contactUrl ) {
        addLink( 'wprm-email-withdrawal', copy.contact_label || __wprm( 'Contact us about your signup' ), contactUrl );
    }
    if ( links.childNodes.length ) {
        footer.appendChild( links );
    }
    root.appendChild( footer );
    if ( callbacks.preview ) {
        form.inert = true;
        email.disabled = submit.disabled = skip.disabled = close.disabled = subscribe.disabled = true;
        footer.querySelectorAll( 'a' ).forEach( link => {
            link.removeAttribute( 'href' );
            link.tabIndex = -1;
        } );
    }
    return {
        root, email, heading, description, status, subscribe,
        setBusy: busy => {
            submit.disabled = busy;
            email.readOnly = busy;
            subscribe.disabled = busy;
            form.setAttribute( 'aria-busy', busy ? 'true' : 'false' );
            submit.textContent = busy ? ( request ? __wprm( 'Sending…' ) : __wprm( 'Saving your signup…' ) ) : copy.submit_label;
        },
        // After sending: the confirmation and a button to close, which gets focus.
        showDone: text => {
            const done = element( 'p', 'wprm-email-done', text );
            done.setAttribute( 'role', 'status' );
            const closeDone = element( 'button', 'wprm-email-submit', __wprm( 'Close' ) );
            closeDone.type = 'button';
            closeDone.addEventListener( 'click', () => callbacks.onClose && callbacks.onClose() );
            form.replaceWith( done, closeDone );
            footer.remove();
            closeDone.focus();
            return closeDone;
        },
        setMessage: ( message, invalid = false ) => {
            status.textContent = message;
            email.setAttribute( 'aria-invalid', invalid ? 'true' : 'false' );
            if ( invalid ) email.focus();
        },
    };
}
