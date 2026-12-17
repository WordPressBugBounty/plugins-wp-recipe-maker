import React from 'react';

import { __wprm } from 'Shared/Translations';

import { editionName } from '../model/chapters';
import { conditionText } from '../model/dependencies';
import { formatValue } from '../model/values';
import { usePage } from './context';
import { ADDONS, URLS } from './data';
import Rows from './Compact';
import { controlDomId } from './Row';
import { getSectionPreview } from './previews';
import { getSectionCheck } from './AuthorCheck';
import { isCapabilitySetting } from './controls';
import LinkedText from './LinkedText';

/**
 * "User Ratings is on and …": what a waiting row or block waits for, said positively, with a
 * link to each setting it waits for.
 *
 * @param {Object} props
 * @param {Array}  props.unmet Dependencies that are not met.
 */
export const Condition = ( { unmet } ) => {
    const { details, openSetting } = usePage();
    return unmet.map( ( dependency, index ) => {
        const setting = details[ dependency.id ];
        const name = setting ? ( setting.name || dependency.id ) : dependency.id;
        const [ before, after ] = conditionText( dependency, setting, formatValue ).split( '%setting%' );
        return (
            <React.Fragment key={ `${ dependency.id }-${ index }` }>
                { 0 < index && ` ${ __wprm( 'and' ) } ` }
                { before }
                {
                    setting
                    ? <button type="button" className="button-link" onClick={ () => openSetting( dependency.id ) }>{ name }</button>
                    : name
                }
                { after }
            </React.Fragment>
        );
    } );
};

/**
 * "Available when User Ratings is on."
 */
export const WaitsFor = ( { unmet } ) => {
    const [ before, after ] = __wprm( 'Available when %condition%.' ).split( '%condition%' );
    return <>{ before }<Condition unmet={ unmet } />{ after }</>;
};

/**
 * "Part of Premium (User Ratings)": settings that only do something once a setting of a higher
 * edition is on (round 3). No link: nobody on this edition can switch it.
 *
 * @param {Object} props
 * @param {Object} props.lock  { edition, setting } from rowState().
 * @param {number} props.count How many settings, for the closed line of a block (0: no count).
 * @param {number} props.sections How many sections, for the summary of a run.
 */
export const LockText = ( { lock, count = 0, sections = 0 } ) => {
    const { details } = usePage();
    const feature = details[ lock.setting ] ? ( details[ lock.setting ].name || lock.setting ) : lock.setting;
    let text;
    if ( sections ) {
        text = __wprm( '%count% more settings in %sections% sections are part of %edition% (%feature%).' ).replace( '%sections%', sections );
    } else if ( count ) {
        text = 1 === count ? __wprm( '1 setting is part of %edition% (%feature%).' ) : __wprm( '%count% settings are part of %edition% (%feature%).' );
    } else {
        text = __wprm( 'Part of %edition% (%feature%).' );
    }
    return text.replace( '%count%', count ).replace( '%edition%', editionName( lock.edition ) ).replace( '%feature%', feature );
};

/**
 * A sentence with %condition% in it, the condition's settings as links.
 */
const WithCondition = ( { text, unmet } ) => {
    const [ before, after ] = text.split( '%condition%' );
    return <>{ before }<Condition unmet={ unmet } />{ after }</>;
};

const keptText = ( count ) => ( 1 === count ? __wprm( 'Your choice is kept.' ) : __wprm( 'Your choices are kept.' ) );

/**
 * What the line of a waiting block says (option A): closed, how many settings wait and for what;
 * open, that they have no effect until then. Choices made earlier are kept either way.
 *
 * @param {Object}  props
 * @param {Object}  props.block From chapterLayout().
 * @param {boolean} props.open  Whether its settings are shown.
 */
const WaitingText = ( { block, open } ) => {
    const { count, unmet, lock } = block;
    let text;
    if ( lock ) {
        text = <LockText lock={ lock } count={ open ? 0 : count } />;
    } else if ( open ) {
        text = <WithCondition text={ 1 === count ? __wprm( 'This setting has no effect until %condition%.' ) : __wprm( 'These settings have no effect until %condition%.' ) } unmet={ unmet } />;
    } else {
        text = <WithCondition text={ ( 1 === count ? __wprm( '1 setting is available when %condition%.' ) : __wprm( '%count% settings are available when %condition%.' ) ).replace( '%count%', count ) } unmet={ unmet } />;
    }
    return <>{ text } { keptText( count ) }</>;
};

const viewText = ( count ) => ( 1 === count ? __wprm( 'View 1 setting' ) : __wprm( 'View %count% settings' ).replace( '%count%', count ) );
const hideText = ( count ) => ( 1 === count ? __wprm( 'Hide it' ) : __wprm( 'Hide them' ) );

/**
 * Settings that wait for something this page cannot change right here (option A): one closed
 * line, the same for short and long groups, with a link to what they wait for and "View N
 * settings"; opened, the settings in one plain tinted panel with the line that says they have no
 * effect until then. Also how a hidden group a link points to is drawn.
 *
 * @param {Object}   props
 * @param {Object}   props.block    From chapterLayout().
 * @param {boolean}  props.open     Whether its settings are shown.
 * @param {Function} props.onToggle Show or hide them.
 * @param {boolean}  props.inRun    Part of a run of waiting sections: the run's summary said what for.
 * @param {Node}     props.children The rows, when open.
 */
const WaitingBlock = ( { block, open, onToggle, inRun = false, listId, children } ) => (
    <div className={ `wprm-sp-waiting${ open ? ' is-open' : '' }${ inRun ? ' is-in-run' : '' }${ block.lock ? ' is-locked' : '' }` }>
        <div className="wprm-sp-waiting-line">
            { ( ! inRun || open ) && <span><WaitingText block={ block } open={ open } /></span> }
            <button type="button" className="button-link wprm-sp-waiting-toggle" aria-expanded={ open } aria-controls={ listId } onClick={ onToggle }>
                { open ? hideText( block.count ) : viewText( block.count ) }
            </button>
        </div>
        <div id={ listId } hidden={ ! open } className="wprm-sp-waiting-rows">
            { open && children }
        </div>
    </div>
);

/**
 * The summary line where a run of waiting sections starts (mockup dormant-b): how many settings
 * in how many sections, what they cover, that earlier choices are kept, View all.
 *
 * @param {Object}   props
 * @param {Object}   props.run    From chapterLayout().
 * @param {boolean}  props.open   Whether all of them are open.
 * @param {Function} props.onToggle Open or hide all.
 */
export const RunSummary = ( { run, open, onToggle } ) => (
    <div className={ `wprm-sp-dormant${ run.lock ? ' is-locked' : '' }` } id={ `wprm-sp-run-${ run.id }` }>
        <div className="wprm-sp-dormant-text">
            <p className="wprm-sp-dormant-title">
                {
                    run.lock
                    ? <LockText lock={ run.lock } count={ run.count } sections={ run.sections.length } />
                    : <WithCondition text={ __wprm( '%count% more settings in %sections% sections are available when %condition%.' ).replace( '%count%', run.count ).replace( '%sections%', run.sections.length ) } unmet={ run.unmet } />
                }
            </p>
            <p className="wprm-sp-dormant-what">
                { run.sections.map( ( section ) => section.name ).filter( Boolean ).join( ' · ' ) }
                { '. ' }
                { __wprm( 'Choices you made earlier are kept.' ) }
            </p>
        </div>
        <button type="button" className="button-link wprm-sp-dormant-toggle" aria-expanded={ open } onClick={ onToggle }>
            { open ? __wprm( 'Hide them' ) : __wprm( 'View all %count% settings' ).replace( '%count%', run.count ) }
        </button>
    </div>
);

/**
 * Whether a section has anything to draw: settings that do not wait for a switch on this page,
 * a waiting line, a hidden group a link opened, a pointer, or (a section without settings) its
 * text and links.
 *
 * @param {Object}   section  Built section.
 * @param {Array}    blocks   From chapterLayout().
 * @param {Function} isOpen   Whether a block (by id) is open.
 * @return {boolean}
 */
export const sectionDrawn = ( section, blocks, isOpen ) => (
    blocks.some( ( block ) => 'hidden' !== block.type || isOpen( block ) )
    || 0 < section.pointers.length
    || ( ! blocks.length && ( 0 < section.links.length || !! section.description ) )
);

/**
 * A section of a chapter: a heading, its rows, and what waits (option A). Rows that wait for a
 * switch on this page are not drawn (their hint is under that switch), unless a link opened them.
 * In a run of waiting sections (chapterLayout) the section shows its heading and "View N
 * settings" only.
 *
 * @param {Object}   props
 * @param {Object}   props.section Built section.
 * @param {Object}   props.chapter Built chapter.
 * @param {Array}    props.blocks  From chapterLayout().
 * @param {Object}   props.run     Run of waiting sections this one is part of, or null.
 * @param {Object}   props.folds   { isOpen( key, containsTarget ), set( keys, open ) } from the chapter.
 * @param {Function} props.isOpen  Whether a block is open (folds, with the link's target).
 */
const Section = ( { section, chapter, blocks, run, folds, isOpen, introShown = false } ) => {
    const { values, route, built, navigate } = usePage();

    if ( ! sectionDrawn( section, blocks, isOpen ) ) {
        return null;
    }
    const target = route.setting;
    const preview = chapter.available && ! run ? getSectionPreview( section ) : null;
    // A check under the settings it is about (B3: where a recipe gets its author).
    const SectionCheck = chapter.available && ! run ? getSectionCheck( section ) : null;
    const paidSection = section.required && ! ADDONS[ section.required ] && chapter.available;
    // The structure's text asks for a capability name; these rows ask for roles instead (3.11).
    // Only for a section that is about capabilities (Backend Access), not one that has one too.
    const firstSetting = section.rows.find( ( row ) => 'setting' === row.kind );
    let description = firstSetting && isCapabilitySetting( firstSetting )
        ? __wprm( 'Who can open each part of WP Recipe Maker in the admin. Pick one of the standard WordPress roles, or "Custom capability…" for one a developer set up.' )
        : section.description;
    // Shown with the chapter's intro already (Chapter.js).
    const documentation = introShown ? '' : section.documentation;
    if ( introShown ) {
        description = '';
    }
    const runOpen = run && isOpen( { id: `run:${ section.id }`, rows: section.rows.map( ( row ) => ( { row } ) ) } );

    return (
        <section className={ `wprm-sp-section${ run ? ' is-dormant' : '' }` } id={ `wprm-sp-section-${ section.id }` } aria-labelledby={ section.name ? `wprm-sp-section-${ section.id }-title` : undefined } tabIndex={ -1 }>
            {
                ( section.name || description || documentation )
                && <div className="wprm-sp-section-head">
                    { section.name && <h3 id={ `wprm-sp-section-${ section.id }-title` }>{ section.name }{ paidSection && <span className="wprm-sp-tag wprm-sp-tag-quiet">{ editionName( section.required ) }</span> }</h3> }
                    { description && ! run && <p className="wprm-sp-section-description">{ 'string' === typeof description ? <LinkedText text={ description } section={ section } /> : description }</p> }
                    {
                        documentation && ! run
                        && <a className="wprm-sp-section-doc" href={ documentation } target="_blank" rel="noopener noreferrer">{ __wprm( 'Learn more' ) }</a>
                    }
                </div>
            }
            { preview && <preview.Component values={ values } row={ preview.row } /> }
            {
                blocks.map( ( block ) => {
                    const domKey = block.id.replace( /[^a-z0-9]+/gi, '-' );
                    if ( 'rows' === block.type ) {
                        return <Rows key={ block.id } items={ block.rows } target={ target } listKey={ domKey } editionShown={ paidSection ? section.required : false } />;
                    }
                    const key = run && 'waiting' === block.type ? `run:${ section.id }` : block.id;
                    const open = run && 'waiting' === block.type ? runOpen : isOpen( block );
                    if ( 'hidden' === block.type && ! open ) {
                        return null;
                    }
                    const listId = `wprm-sp-waiting-${ domKey }`;
                    return (
                        <WaitingBlock key={ block.id } block={ block } open={ open } inRun={ !! run && 'waiting' === block.type } listId={ listId } onToggle={ () => {
                            folds.set( [ key ], ! open );
                            // A group a link opened goes away with its "Hide them": focus moves to
                            // the control it waits for.
                            if ( 'hidden' === block.type && open ) {
                                window.setTimeout( () => {
                                    if ( document.activeElement && document.activeElement !== document.body ) {
                                        return;
                                    }
                                    const next = ( block.parent && document.getElementById( controlDomId( block.parent ) ) ) || document.getElementById( 'wprm-sp-chapter-title' );
                                    if ( next ) {
                                        next.focus( { preventScroll: true } );
                                    }
                                }, 0 );
                            }
                        } }>
                            <Rows items={ block.rows } target={ target } listKey={ listId } editionShown={ block.lock ? block.lock.edition : ( paidSection ? section.required : false ) } />
                        </WaitingBlock>
                    );
                } )
            }
            { SectionCheck && <SectionCheck /> }
            {
                section.pointers.map( ( pointer ) => built.chapters[ pointer.chapter ] && (
                    <p className="wprm-sp-pointer" key={ pointer.setting }>
                        { __wprm( '“%name%” moved to %chapter%.' ).replace( '%name%', pointer.name ).replace( '%chapter%', built.chapters[ pointer.chapter ].name ) }
                        { ' ' }
                        <button type="button" className="button-link" onClick={ () => navigate( { view: 'chapter', chapter: pointer.chapter, setting: pointer.setting } ) }>{ __wprm( 'Go there' ) }</button>
                    </p>
                ) )
            }
            {
                ( ! run || runOpen )
                && section.links.map( ( link ) => (
                    <p className="wprm-sp-pointer" key={ link.setting || link.url }>
                        { link.text }
                        { ' ' }
                        {
                            link.url
                            ? URLS[ link.url ] && <a href={ URLS[ link.url ] }>{ link.linkText }</a>
                            : <CrossLink setting={ link.setting } label={ link.linkText } />
                        }
                    </p>
                ) )
            }
        </section>
    );
};

const CrossLink = ( { setting, label = '' } ) => {
    const { openSetting, built } = usePage();
    if ( ! built.settingIndex[ setting ] ) {
        return null;
    }
    return <button type="button" className="button-link" onClick={ () => openSetting( setting ) }>{ label || __wprm( 'Go there' ) }</button>;
};

export default Section;
